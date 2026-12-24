// PRIVACY AND FREEDOM OF REACH — the presentation, into the hive as ONE tile.
//
//   node scripts/bridge/_privacy-reach-publish.cjs [--dry]
//
// Same shape as _replication-presentation.cjs: the whole presentation is ONE
// self-contained page on ONE tile (start atomic; break a scene out only when it
// earns its own life). The page is built from the design canvas source by
// _privacy-reach/build.cjs, with every font and picture inlined from this repo,
// so it asks nothing of any host once loaded.
//
// This script FILES the page; it does not make it public. Sharing it on a door
// (hypercomb.com) is the owner's own act through the publish flow, where the
// consent dialog names the domains.
//
// IDEMPOTENT: the page is content-addressed, `replaceKind` keeps one page per
// cell, the note is gated on its first line, and the build record is free when
// nothing changed.

const WebSocket = require('ws')
const { build, TITLE } = require('./_privacy-reach/build.cjs')

const BRIDGE = process.env.BRIDGE_URL || 'ws://localhost:2401'
const DRY = process.argv.includes('--dry')

// A top-level tile, so the zone's wildcard serves it at reach.<zone> once it is
// shared; hypercomb.com's front page frames that address.
const BRANCH = []
const CELL = 'reach'
const PAGE_KIND = 'visual:website:page'

const NOTE = [
  'Privacy and freedom of reach — centralized, decentralized, Hypercomb.',
  '',
  'A three-scene interactive presentation. Centralized: one server, one point of attack; take it down and the message is gone. Decentralized: seize servers one by one and the message is still there, because when the network is durable, the message is durable. Hypercomb: what you write lands in your own store first and flows to the servers, and any node, a server or one place in a person\'s hive, can take a domain.',
  '',
  'One self-contained page, no outside requests. Source: scripts/bridge/_privacy-reach/ (Main.dc.html is the design canvas source; build.cjs makes the page; record.cjs makes the video). Keys: arrow down / space for the next scene, arrow up for the one before; #play walks the whole story.',
].join('\n')

// ── bridge ────────────────────────────────────────────────────────────

let counter = 0
function send(req) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BRIDGE, { maxPayload: 64 * 1024 * 1024 })
    const t = setTimeout(() => { try { ws.close() } catch {} ; reject(new Error('bridge timeout')) }, 45_000)
    ws.on('open', () => ws.send(JSON.stringify({ ...req, id: `reach-${Date.now()}-${++counter}` })))
    ws.on('message', raw => {
      clearTimeout(t)
      try { resolve(JSON.parse(String(raw))) } catch (e) { reject(e) }
      try { ws.close() } catch {}
    })
    ws.on('error', e => { clearTimeout(t); reject(e) })
  })
}

async function ask(req, attempts = 5) {
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await send(req)
      if (r.ok || r.error !== 'no renderer connected') return r
    } catch (e) { if (i === attempts - 1) throw e }
    await new Promise(r => setTimeout(r, 1500))
  }
  return { ok: false, error: 'renderer never connected' }
}

const log = (...a) => console.log(...a)

/**
 * Make sure `name` exists under `parent`, WITHOUT ever reading or rewriting
 * the parent's children slot.
 *
 * The obvious implementation — read the children, merge, `update` — is a trap
 * here. A parent's `children` holds LAYER signatures, and a layer sig is not
 * a resource: `get-resource` on one answers "resource not found". So the read
 * comes back empty on a perfectly healthy hive, the merge produces a list of
 * one, and `update` SETS the slot to that one, deleting every sibling. It
 * fails silently and positively, which is the worst way to fail.
 *
 * Two rules avoid it. Ask whether the CHILD PATH resolves, rather than
 * enumerating the parent — one cheap call, no name decoding. And create with
 * `add`, which the committer turns into an APPEND for the parent's slot and
 * which therefore cannot drop a sibling even if this read were wrong.
 */
async function ensureCell(parent, name) {
  const at = [...parent, name]
  const here = await ask({ op: 'layer-at', segments: at })
  if (here.ok) { log(`  = /${at.join('/')}`); return }
  if (DRY) { log(`  + /${at.join('/')} would be created`); return }
  const r = await ask({ op: 'add', segments: parent, cells: [name] })
  log(`  ${r.ok ? '+' : '!'} /${at.join('/')}${r.ok ? '' : ' ' + r.error}`)
  if (!r.ok) process.exit(1)
}

async function noteFirstLines(segments) {
  const res = await ask({ op: 'note-list', segments })
  const data = res.ok ? res.data : []
  const items = Array.isArray(data) ? data : (Array.isArray(data && data.notes) ? data.notes : [])
  return items.map(n => String((n && n.text) || '').split('\n')[0].trim())
}

async function ensureNote(segments, text) {
  const first = text.split('\n')[0].trim()
  const have = await noteFirstLines(segments)
  if (have.includes(first)) { log(`  = note on /${segments.join('/')}`); return }
  if (DRY) { log(`  + note on /${segments.join('/')} would be written`); return }
  const cell = segments[segments.length - 1]
  const r = await ask({ op: 'note-add', segments: segments.slice(0, -1), cell, text })
  log(`  ${r.ok ? '+' : '!'} note on /${segments.join('/')}${r.ok ? '' : ' ' + r.error}`)
}

// ── the pass ──────────────────────────────────────────────────────────

async function main() {
  const html = build()
  log(`${TITLE} -> /${[...BRANCH, CELL].join('/')}`)
  log(`  page ${(html.length / 1024).toFixed(1)} KB, self-contained`)
  if (DRY) log('  (dry run - nothing is written)')

  const probe = await ask({ op: 'layer-at', segments: [] })
  if (!probe.ok && /renderer/.test(probe.error || '')) {
    console.error(`\n[bridge] ${probe.error} - start the broker and attach a renderer, then re-run.`)
    process.exit(1)
  }

  log('\nbranch')
  await ensureCell(BRANCH, CELL)
  const segments = [...BRANCH, CELL]

  log('\npage')
  if (DRY) {
    log(`  + would put ${(html.length / 1024).toFixed(1)} KB and mark ${PAGE_KIND}`)
  } else {
    const put = await ask({ op: 'put-resource', text: html })
    if (!put.ok) { console.error(`  ! put-resource failed: ${put.error}`); process.exit(1) }
    log(`  + html ${put.data.sig} (${put.data.bytes} bytes)`)
    const dec = await ask({
      op: 'decoration-add', segments, appliesTo: segments, kind: PAGE_KIND,
      payload: { htmlSig: put.data.sig }, mark: 'persistent', replaceKind: true,
    })
    log(`  ${dec.ok ? '+' : '!'} ${PAGE_KIND} on /${segments.join('/')}${dec.ok ? '' : ' ' + dec.error}`)
    if (!dec.ok) process.exit(1)
  }

  log('\nnote')
  await ensureNote(segments, NOTE)

  log('\nseal')
  if (DRY) {
    log(`  + build-record on /${segments.join('/')} would be minted`)
  } else {
    const rev = await ask({ op: 'build-record', segments, label: 'privacy-and-freedom-of-reach build' })
    log(rev.ok
      ? `  + build revision "${rev.data.label}" seal=${rev.data.seal.slice(0, 12)}${rev.data.unchanged ? ' (unchanged)' : ''}`
      : `  ! build-record failed: ${rev.error}`)
    if (!rev.ok) process.exit(1)
  }
  log('\ndone.')
}

main().catch(e => { console.error(e); process.exit(1) })
