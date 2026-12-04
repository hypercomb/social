#!/usr/bin/env node
// drive-mail-template-offers — proves A HOST'S MAIL TEMPLATES REACH A HIVE
// (documentation/mail-templates.md, "Example templates").
//
//   node scripts/drive-mail-template-offers.cjs [--url http://localhost:4250]
//        [--host relay.pluginthematrix.io] [--out <dir>] [--engine chrome]
//
// The host must already offer templates (`npm run offer:mail-templates` in
// essentials). In a FRESH browser context (its own storage: never a hive
// someone is using):
//   1. the hive learns the host (`domain:learned`, what the content broker
//      emits for every host it comes to know), and the probe holds what the
//      host lists under `mail:template`
//   2. /offers shows the host's templates by name, and nothing is kept yet
//   3. a press on "Place these" keeps them: the hive's own `mail:template`
//      list (the one the composer's "Use a template" reads) names exactly the
//      host's members, and each one's bytes are held
//
// Screenshots go to --out (default: a new folder in the OS temp directory).

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { chromium } = require('playwright')

function arg(name, fallback) {
  const hit = process.argv.find(a => a === `--${name}` || a.startsWith(`--${name}=`))
  if (!hit) return fallback
  if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1)
  const next = process.argv[process.argv.indexOf(hit) + 1]
  return next && !next.startsWith('--') ? next : true
}

const results = []
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail })
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? ' — ' + detail : ''))
}

/** The mail:template pool's address, derived the way every client derives it. */
const poolAddress = (meaning) => require('node:crypto').createHash('sha256').update(meaning, 'utf8').digest('hex')

async function main() {
  const url = String(arg('url', 'http://localhost:4250'))
  const host = String(arg('host', 'relay.pluginthematrix.io'))
  const out = path.resolve(String(arg('out', fs.mkdtempSync(path.join(os.tmpdir(), 'drive-mail-template-offers-')))))
  fs.mkdirSync(out, { recursive: true })
  const origin = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? `http://${host}` : `https://${host}`
  const meaning = 'mail:template'

  // What the host lists, read the way the probe reads it.
  const listed = await fetch(`${origin}/${poolAddress(meaning)}`).then(r => (r.ok ? r.json() : null)).catch(() => null)
  const hostMembers = Array.isArray(listed?.members) ? listed.members : []
  check(`${host} lists ${meaning}`, hostMembers.length > 0, `${hostMembers.length} member(s)`)
  if (!hostMembers.length) process.exit(1)

  const channel = String(arg('engine', 'chrome'))
  const browser = await chromium.launch({ headless: true, ...(channel === 'chromium' ? {} : { channel }) })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  const shot = async (n) => { await page.screenshot({ path: path.join(out, n + '.png') }) }
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))

  try {
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForTimeout(9000)
    const startEmpty = page.getByText('Start empty', { exact: true })
    if (await startEmpty.count()) { await startEmpty.first().click(); await page.waitForTimeout(2500) }

    // ── 1. the hive learns the host ──────────────────────────────────────
    await page.evaluate(() => {
      const bus = window.__hypercombEffectBus
      window.__offered = []
      bus.on('published-pools:offered', (payload) => { window.__offered.push(payload) })
    })
    await page.evaluate(h => window.__hypercombEffectBus.emit('domain:learned', { host: h }), host)
    let offered = null
    for (let i = 0; i < 40 && !offered; i++) {
      await page.waitForTimeout(500)
      offered = await page.evaluate(m => (window.__offered || []).find(o => o.meaning === m) || null, meaning)
    }
    check('the probe holds the host\'s templates as an offer', offered && offered.count === hostMembers.length,
      offered ? `${offered.count} from ${offered.origin}` : 'nothing offered')

    const keptBefore = await page.evaluate(readPool, meaning)
    check('nothing is kept before the press', keptBefore.length === 0, `${keptBefore.length} kept`)

    // ── 2. /offers shows them by name ────────────────────────────────────
    await page.keyboard.press('Escape')
    await page.locator('.command-input, input.shell-input, [role="combobox"]').first().fill('/offers')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(2000)
    const group = page.locator('.hc-offers-group', { hasText: meaning }).first()
    const rows = await group.locator('.hc-offers-row').allInnerTexts().catch(() => [])
    check('/offers lists each template by its name', rows.length === hostMembers.length, rows.join(' · '))
    await shot('01-offers')

    // ── 3. the press keeps them ──────────────────────────────────────────
    await group.locator('.hc-offers-do.is-place').click()
    let kept = []
    for (let i = 0; i < 20 && kept.length < hostMembers.length; i++) {
      await page.waitForTimeout(500)
      kept = await page.evaluate(readPool, meaning)
    }
    check('the hive\'s own template list names exactly the host\'s members',
      JSON.stringify([...kept].sort()) === JSON.stringify([...hostMembers].sort()), `${kept.length} kept`)
    const held = await page.evaluate(async (sigs) => {
      const store = window.ioc.get('@hypercomb.social/Store')
      const names = []
      for (const sig of sigs) {
        const held = await store.getResource(sig).catch(() => null)
        const text = !held ? '' : typeof held.text === 'function' ? await held.text() : new TextDecoder().decode(held)
        try { names.push(JSON.parse(text).name) } catch { names.push(null) }
      }
      return names
    }, kept)
    check('each kept template\'s bytes are held in the hive', held.every(Boolean), held.join(' · '))
    await page.waitForTimeout(800)
    await shot('02-placed')

    const fatal = errors.filter(e => !/favicon|net::|Failed to load resource/i.test(e))
    check('no page errors', fatal.length === 0, fatal.slice(0, 2).join(' | '))
  } finally {
    await browser.close()
  }

  const failed = results.filter(r => !r.ok)
  console.log(`\n  ${results.length - failed.length}/${results.length} checks passed; screenshots in ${out}`)
  process.exit(failed.length ? 1 : 0)
}

/** The hive's own list for a meaning, read as template-pool.ts reads it (in the page). */
async function readPool(meaning) {
  const store = window.ioc.get('@hypercomb.social/Store')
  const pool = await store.openPool(meaning).catch(() => null)
  if (!pool) return []
  const bytes = await store.getPoolDoc(pool).catch(() => null)
  if (!bytes) return []
  try { return JSON.parse(new TextDecoder().decode(bytes)).members || [] } catch { return [] }
}

main().catch(e => { console.error(e); process.exit(1) })
