// scripts/journal-harness/flavour-wheel.click.mjs
//
// (Moved here from the flavour wheel artifact's folder, W3-12 F16: a probe
// is the harness's, never a file in a signed module's source tree.)
//
// THE FLAVOUR WHEEL, CLICKED FOR REAL (W2-13; MS1 W1-MS1.1 and W1-MS1.14).
//
// The journal harness's own page (scripts/journal-harness), with the wheel's
// bee and this artifact's bee in it, in Playwright's Chromium with a fresh
// profile, on loopback only. Every gesture is the browser's own: the mouse
// presses the flavour artifact in the room, the disc, the list, the rivet and
// the page off the disc; its wheel turns the disc; the keyboard turns it and
// sets it down. Nothing is called on the wheel to make it move.
//
// THE OWNER'S WHEEL INVARIANT, each a named check, each green or the run fails:
//
//   notch    the notch at three o'clock, with its selector station: the
//            station names the flavour under the notch, and a press just
//            inside the notch chooses that flavour.
//   list     one list, of the selected section (the family at the notch)
//            alone, in the wheel's order, and it follows the section.
//   toggle   the disc and the list choose through the one toggle: a flavour
//            chosen on the disc is ticked in the list, let go in the list it
//            leaves the disc, and each press is one call of the service's.
//   capture  no pointer capture on a press; a drag takes it once.
//   states   chosen, at the notch and under the pointer are three states a
//            reader sees apart (their tones measured in OKLab, on the page's
//            pixels and in its computed style, 8 apart at least, the chosen
//            tone under the pointer too), the foil is worn by the chosen
//            caps alone (none with nothing chosen), and the count is the
//            selection's, on the rivet, in words and on the disc.
//   spin     every tick of a scroll wheel turns one flavour, and the notch,
//            the station and the list follow on that tick.
//
// And around them: it rises with nothing laid over the room and a shadow no
// stronger than 0.12, it fits 375 wide with every word it writes at 13 px or
// more and every family's name written on the disc, its top never cut off
// and its station and tags in reach on a short phone (in German and Russian,
// the longest family at the notch), the index covers no name on the rim, a
// press on the outer end of a slice that stands out lands on that slice, it
// is set down by Escape (the room stays), by a press off it and by its
// rivet, the keys turn and choose, and less motion is honoured.
//
// The page has a stand-in for the hive's language service (the shell's own
// catalogs, with this package's and the wheel's fragments laid over them),
// in the locale the page's `?locale=` asks for, English where it asks none.
//
// Stills: the room through the harness (`stage.debug.frame`), the disc
// through its own face (`face.frame`). Page shots are diagnostics only and
// are named `.page.png`. Everything is written under the ignored
// <worktree>/.tmp/W2-13/click/.
//
//   npx tsx scripts/journal-harness/flavour-wheel.click.mjs
//   (from src/; port 4315 on 127.0.0.1; add --headed to watch)

import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(here, '../..')
const OUT = resolve(ROOT, '..', '.tmp', 'W2-13', 'click')
const BUNDLE = resolve(OUT, 'bundle')
const PORT = 4315
const VIEWPORTS = [{ width: 1440, height: 900 }, { width: 375, height: 812 }]
const STILL_AT = 4

const require = createRequire(resolve(ROOT, 'package.json'))
const { chromium } = require('playwright')
const esbuild = require('esbuild')

/** A TypeScript module, through tsx, whichever way it hands its exports. */
async function load(path, key) {
  const module = await import(pathToFileURL(resolve(ROOT, path)).href)
  return module.default && !(key in module) && key in module.default ? module.default : module
}

const harness = await load('scripts/journal-harness/bundle-journal.ts', 'startupModules')
const { serveBundle } = await load('scripts/journal-harness/serve.ts', 'serveBundle')
const { decodePng, encodePng, pngFromDataUrl } = await load('scripts/journal-harness/png.ts', 'decodePng')
const { flatten } = await load('scripts/journal-harness/raster.ts', 'flatten')
const { paintGround } = await load('scripts/journal-harness/ground.ts', 'paintGround')
const geometry = await load('hypercomb-essentials/src/revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel-geometry.ts', 'SLICES')
const journalLook = await load('hypercomb-essentials/src/revolucionstyle.com/decor/look/journal-look.ts', 'apart')
const { SLICES, FAMILIES, NOTCH_AT, VIEW, STEP, polar, turnFor } = geometry
const { apart } = journalLook
const { LIFT } = await load('hypercomb-essentials/src/revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel-face.ts', 'LIFT')
const { FOIL } = await load('hypercomb-essentials/src/revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel-tones.ts', 'FOIL')
/** The foil as the page's computed style writes a colour. */
const FOIL_RGB = `rgb(${[1, 3, 5].map(at => parseInt(FOIL.slice(at, at + 2), 16)).join(', ')})`

// ── the ignored folder, the bundle ────────────────────────────────────

function assertIgnored(path) {
  try { execFileSync('git', ['check-ignore', '-q', path], { cwd: ROOT }) } catch { throw new Error(`${path} is not ignored: refusing to write there`) }
}
assertIgnored(OUT)
mkdirSync(BUNDLE, { recursive: true })

/** The harness's `startup:<folder>`, as its own bundler resolves it. */
const startupBees = {
  name: 'w2-13-startup-bees',
  setup(build) {
    build.onResolve({ filter: /^startup:(.+)$/ }, args => ({ path: args.path, namespace: 'w2-13-startup' }))
    build.onResolve({ filter: /^w2-13:language$/ }, args => ({ path: args.path, namespace: 'w2-13-language' }))
    build.onLoad({ filter: /.*/, namespace: 'w2-13-language' }, () => ({ contents: LANGUAGE, loader: 'js', resolveDir: ROOT }))
    build.onLoad({ filter: /.*/, namespace: 'w2-13-startup' }, args => {
      const folder = /^startup:(.+)$/.exec(args.path)[1]
      const modules = harness.startupModules(readFileSync(harness.STARTUP_BARREL, 'utf8'), folder)
      if (!modules.length) throw new Error(`the startup barrel starts nothing under ${folder}`)
      return { contents: modules.map(path => `import ${JSON.stringify(path)}`).join('\n') + '\n', loader: 'js', resolveDir: resolve(ROOT, 'hypercomb-essentials', 'src') }
    })
  },
}

/** The hive's language service, stood in: the shell's catalogs for the
 *  locales the runs read, this package's and the wheel's fragments over them,
 *  in the locale `?locale=` asks for. It says when its language changes. */
const LANGUAGE = `
import en from './hypercomb-shared/i18n/en.json'
import de from './hypercomb-shared/i18n/de.json'
import ru from './hypercomb-shared/i18n/ru.json'
import wheel from './hypercomb-essentials/src/revolucionstyle.com/wheel/words/words.json'
import mine from './hypercomb-essentials/src/revolucionstyle.com/decor/artifacts/flavour-wheel/words/words.json'
const shell = { en, de, ru }
const catalogs = Object.fromEntries(Object.entries(shell).map(([locale, words]) => [locale, { ...words, ...(wheel[locale] ?? {}), ...(mine[locale] ?? {}) }]))
class Words extends EventTarget {
  locale = new URLSearchParams(location.search).get('locale') || 'en'
  t(key, params) {
    const words = catalogs[this.locale] ?? catalogs.en
    const count = params?.count
    const text = (typeof count === 'number' ? words[key + (count === 1 ? '.one' : '.other')] : undefined) ?? words[key]
    if (text === undefined) return key
    return params ? text.replace(/\\{(\\w+)\\}/g, (whole, name) => (name in params ? String(params[name]) : whole)) : text
  }
  registerTranslations() {}
  setLocale(locale) { this.locale = locale; this.dispatchEvent(new CustomEvent('change')) }
}
window.ioc.register('@hypercomb.social/I18n', new Words())
`

/** The harness's page, with the wheel's bee and this artifact's bee in it
 *  (the generated barrel does not list them yet), ahead of the scene. */
async function bundle() {
  const entry = [
    "import './hypercomb-runtime/src/ioc.web.js'",
    "import 'w2-13:language'",
    "import './hypercomb-essentials/src/revolucionstyle.com/wheel/flavor-wheel.drone.js'",
    "import './hypercomb-essentials/src/revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel.drone.js'",
    "import './scripts/journal-harness/scene-entry.js'",
  ].join('\n')
  const out = await esbuild.build({
    stdin: { contents: entry, resolveDir: ROOT, sourcefile: 'flavour-wheel-click-entry.ts', loader: 'ts' },
    absWorkingDir: ROOT, bundle: true, format: 'iife', platform: 'browser', target: 'es2022', write: false,
    legalComments: 'none', logLevel: 'silent',
    alias: { '@hypercomb/core': resolve(ROOT, 'hypercomb-core/src/index.ts') },
    define: { 'process.env.NODE_ENV': '"production"', JOURNAL_HARNESS_BUILD: '"eval"' },
    plugins: [startupBees],
  })
  let text = out.outputFiles[0].text
  for (const [from, to] of [
    ['https://www.gstatic.com/draco/versioned/decoders/1.5.7/', '/vendor/draco/'],
    ['https://cdn.jsdelivr.net/npm/pixi.js/transcoders/', '/vendor/transcoders/'],
  ]) text = text.split(from).join(to)
  const named = harness.THIRD_PARTIES.filter(host => text.includes(host))
  if (named.length) throw new Error(`the bundle names ${named.join(', ')}`)
  writeFileSync(resolve(BUNDLE, harness.PRE_SCRIPT), await harness.bundlePre())
  writeFileSync(resolve(BUNDLE, harness.scriptOf('eval')), text)
  writeFileSync(resolve(BUNDLE, harness.pageOf('eval')), harness.pageHtml('eval'))
  return text.length
}

// ── what the page is asked ────────────────────────────────────────────

const SERVICE = '@revolucionstyle.com/FlavorWheelService'
const WHEEL_BEE = '@revolucionstyle.com/FlavorWheelDrone'

/** Everything a check reads, at once, off the page. */
const read = page => page.evaluate(([SERVICE, WHEEL_BEE, FOIL_RGB]) => {
  const host = document.querySelector('.hc-flavour-wheel')
  const svg = host?.querySelector('svg.fw-svg')
  const face = window.ioc.get(WHEEL_BEE)?.face
  const box = svg?.getBoundingClientRect()
  const service = window.ioc.get(SERVICE)
  const notch = svg?.querySelector('.fw-slice.is-notch')
  const rotation = svg?.querySelector('.fw-rot')?.getAttribute('transform') ?? ''
  const scope = host?.querySelector('.fw-scope')?.getBoundingClientRect()
  return {
    up: !!host && host.style.display === 'flex',
    hostBackground: host ? getComputedStyle(host).backgroundColor : null,
    hostBackgroundImage: host ? getComputedStyle(host).backgroundImage : null,
    overflowX: host ? host.scrollWidth - host.clientWidth : 0,
    disc: box ? { left: box.left, top: box.top, width: box.width, height: box.height } : null,
    radii: face ? { ...face.radii } : null,
    foil: svg ? [...svg.querySelectorAll('*')].filter(element => getComputedStyle(element).fill === FOIL_RGB).length : -1,
    scroll: host ? { top: host.scrollTop, height: host.scrollHeight, client: host.clientHeight } : null,
    scope: scope ? { left: scope.left, top: scope.top, width: scope.width, height: scope.height } : null,
    turn: Number(/rotate\(([-\d.]+)/.exec(rotation)?.[1] ?? NaN),
    notch: Number(notch?.getAttribute('data-index') ?? -1),
    notchFlavour: notch?.getAttribute('data-flavour') ?? null,
    station: host?.querySelector('.fw-flavour')?.textContent ?? null,
    stationLabel: notch ? service.labelOf(notch.getAttribute('data-flavour')) : null,
    lists: host?.querySelectorAll('.fw-list').length ?? 0,
    tags: [...(host?.querySelectorAll('.fw-tag') ?? [])].map(tag => ({
      flavour: tag.dataset.flavour, checked: tag.querySelector('input').checked,
      chosen: tag.classList.contains('is-chosen'), notch: tag.classList.contains('is-notch'),
      fontPx: parseFloat(getComputedStyle(tag).fontSize),
    })),
    chosen: [...(svg?.querySelectorAll('.fw-slice.is-chosen') ?? [])].map(slice => slice.getAttribute('data-flavour')),
    hovered: [...(svg?.querySelectorAll('.fw-slice.is-hover') ?? [])].map(slice => slice.getAttribute('data-flavour')),
    hub: host?.querySelector('.fw-hub')?.textContent ?? null,
    total: host?.querySelector('.fw-total')?.textContent ?? null,
    calm: !!host?.querySelector('.fw-face.is-calm'),
    focused: document.activeElement === svg,
    selected: [...(service?.selected ?? [])],
    count: service?.count ?? -1,
    visible: !!service?.visible,
    captures: window.__wheelCaptures ?? 0,
    toggles: [...(window.__wheelToggles ?? [])],
    sceneUp: !!document.getElementById('hc-journal-scene-host'),
    shadows: [...(host?.querySelectorAll('style') ?? [])].map(style => style.textContent).join('\n'),
  }
}, [SERVICE, WHEEL_BEE, FOIL_RGB])

/** The layer scrolled back to its top, where the disc is. */
const toTop = page => page.evaluate(() => { const host = document.querySelector('.hc-flavour-wheel'); if (host) host.scrollTop = 0 })

/** Where a slice's middle (or any face point) is on the page now. */
const pageAt = (state, radius, angle) => {
  const at = polar(radius, angle)
  return { x: state.disc.left + (at.x * state.disc.width) / VIEW, y: state.disc.top + (at.y * state.disc.height) / VIEW }
}
const sliceMiddle = (state, index) => pageAt(state, (state.radii.family + state.radii.flavour) / 2, SLICES[index].middle + state.turn)
/** A point on a slice's wedge clear of its name: on its middle line, inside its inner edge (a name is
 *  written no further in than eight units past the families' ring), and out as far as the slice is lifted. */
const sliceClear = (state, index, lift = 0) => pageAt(state, state.radii.family + 6 + lift, SLICES[index].middle + state.turn)

const settle = (page, ms = 420) => page.waitForTimeout(ms)
/** Until the wheel is down (the room may be slow to draw in a headless browser, and its motion with it). */
const downAgain = page => page.waitForFunction(() => document.querySelector('.hc-flavour-wheel')?.style.display === 'none', null, { timeout: 5000 }).catch(() => undefined)
const frames = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

const hex = rgb => {
  const parts = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
  return `#${parts.map(n => Math.round(n).toString(16).padStart(2, '0')).join('')}`
}

/** The median colour of a small patch of a raster, as a hex string. */
function patch(raster, at, reach = 2) {
  const channels = [[], [], []]
  for (let y = Math.round(at.y) - reach; y <= Math.round(at.y) + reach; y++) {
    for (let x = Math.round(at.x) - reach; x <= Math.round(at.x) + reach; x++) {
      if (x < 0 || y < 0 || x >= raster.width || y >= raster.height) continue
      const i = (y * raster.width + x) * 4
      for (let c = 0; c < 3; c++) channels[c].push(raster.data[i + c])
    }
  }
  const middle = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0
  return `#${channels.map(values => middle(values).toString(16).padStart(2, '0')).join('')}`
}

/** The darkest pixel along a few points (an outline crossed by a short line), as a hex string. */
function darkest(raster, points) {
  let best = null, sum = Infinity
  for (const at of points) {
    const x = Math.round(at.x), y = Math.round(at.y)
    if (x < 0 || y < 0 || x >= raster.width || y >= raster.height) continue
    const i = (y * raster.width + x) * 4
    const here = raster.data[i] + raster.data[i + 1] + raster.data[i + 2]
    if (here < sum) { sum = here; best = [raster.data[i], raster.data[i + 1], raster.data[i + 2]] }
  }
  return best ? `#${best.map(n => n.toString(16).padStart(2, '0')).join('')}` : null
}

function crop(raster, box) {
  const x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y))
  const x1 = Math.min(raster.width, Math.ceil(box.x + box.width)), y1 = Math.min(raster.height, Math.ceil(box.y + box.height))
  const width = Math.max(1, x1 - x0), height = Math.max(1, y1 - y0)
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) data.set(raster.data.subarray(((y0 + y) * raster.width + x0) * 4, ((y0 + y) * raster.width + x1) * 4), y * width * 4)
  return { width, height, data }
}

// ── one run ───────────────────────────────────────────────────────────

const report = { port: PORT, started: new Date().toISOString(), runs: [], files: [] }
const save = (name, bytes) => { writeFileSync(resolve(OUT, name), bytes); report.files.push(name) }

async function run(browser, base, viewport, fixture, { full, calm, locale = 'en', family = null }) {
  const tag = `${fixture}-${viewport.width}x${viewport.height}${calm ? '-calm' : ''}${locale !== 'en' ? `-${locale}` : ''}${family ? `-${family}` : ''}`
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null
  if (only && tag !== only) return
  const record = { tag, fixture, viewport, calm, locale, family, checks: {}, measures: {}, errors: [], blocked: [] }
  report.runs.push(record)
  const check = (name, pass, saw) => {
    record.checks[name] = { pass: !!pass, saw }
    console.log(`${pass ? 'PASS' : 'FAIL'} ${tag} ${name}`)
  }
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: calm ? 'reduce' : 'no-preference' })
  await context.route('**/*', route => {
    const url = route.request().url()
    if (url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
    record.blocked.push(url)
    return route.abort()
  })
  // Every pointer capture taken inside the wheel's layer is counted, and every
  // call of the service's toggle (the one toggle) is written down.
  await context.addInitScript(([SERVICE]) => {
    const real = Element.prototype.setPointerCapture
    window.__wheelCaptures = 0
    window.__wheelTrail = []
    // First of every listener: each key as it arrives, and whether anyone had taken it by the bubble's end.
    window.addEventListener('keydown', event => { window.__wheelTrail.push(['key', Math.round(performance.now()), event.key]) }, true)
    window.addEventListener('keydown', event => { window.__wheelTrail.push(['key left', Math.round(performance.now()), event.key, event.defaultPrevented]) })
    Element.prototype.setPointerCapture = function (id) {
      if (this.closest?.('.hc-flavour-wheel')) window.__wheelCaptures++
      return real.call(this, id)
    }
    const spy = () => {
      const service = window.ioc?.get?.(SERVICE)
      if (!service) { setTimeout(spy, 20); return }
      const toggle = service.toggle.bind(service)
      window.__wheelToggles = []
      service.toggle = id => { window.__wheelToggles.push(id); return toggle(id) }
      // What opened and closed it, and from where: read when a check fails.
      for (const name of ['open', 'close']) {
        const real = service[name].bind(service)
        service[name] = (...args) => { window.__wheelTrail.push([name, Math.round(performance.now()), (new Error().stack ?? '').split('\n').slice(2, 6).join(' | ')]); return real(...args) }
      }
    }
    spy()
  }, [SERVICE])
  const page = await context.newPage()
  page.on('pageerror', error => record.errors.push(String(error)))
  page.on('console', message => { if (message.type() === 'error') record.errors.push(message.text()) })
  try {
    await page.goto(`${base}/${harness.pageOf('eval')}?fixture=${fixture}&locale=${locale}`, { waitUntil: 'load' })
    await page.waitForFunction('!!window.JournalHarness', null, { timeout: 30_000 })
    const open = await page.evaluate('window.JournalHarness.ready')
    record.open = { ok: open.ok, reason: open.reason, arrangement: open.arrangement ?? null, device: open.device ?? null }
    if (!open.ok) { check('scene', false, open); return }
    await settle(page, 1500)

    // The artifact: the flavour seal's word, answered by the wheel, as a prop.
    const who = await page.evaluate(() => {
      const registry = window.ioc.get('@revolucionstyle.com/DecorRegistry')
      const named = registry?.named('flavour')
      return { role: registry?.roleOf('flavour'), label: named?.label, superseded: registry?.superseded?.() ?? null }
    })
    check('artifact', who.role === 'prop' && (locale !== 'en' || who.label === 'the flavour wheel'), who)

    // The room, with the wheel in it: a still through the stage's own hook.
    const boxes = await page.evaluate('window.JournalHarness.boxes()')
    const still = await page.evaluate(`window.JournalHarness.still(${JSON.stringify({ at: STILL_AT })})`)
    const raster = decodePng(pngFromDataUrl(still.dataUrl))
    const ground = paintGround(boxes.ground, raster.width, raster.height)
    const room = flatten(raster, ground.raster)
    save(`room-${tag}.png`, encodePng(room))
    const where = boxes.artifacts.flavour
    record.measures.artifactBox = where ?? null
    if (where) {
      const s = boxes.scale
      const pad = where.width * 0.25
      save(`room-${tag}-wheel.png`, encodePng(crop(room, { x: (where.x - pad) * s, y: (where.y - pad) * s, width: (where.width + pad * 2) * s, height: (where.height + pad * 2) * s })))
    }
    const tally = (await page.evaluate('window.JournalHarness.tallies()')).find(each => each.name === 'flavour')
    if (tally) {
      const triangles = tally.meshes.reduce((sum, mesh) => sum + mesh.indices / 3, 0)
      const bytes = tally.textures.reduce((sum, t) => sum + t.width * t.height * 4 * (t.mipmapped ? 4 / 3 : 1), 0)
      record.measures.tally = { triangles, textureMB: Math.round((bytes / 1048576) * 100) / 100, makeMs: Math.round(tally.makeMs * 10) / 10, meshes: tally.meshes.length }
      check('budget', triangles < 20000 && bytes < 8 * 1048576 && tally.makeMs < 120, record.measures.tally)
    } else check('budget', false, 'the wheel was not tallied')
    if (!where) { check('press', false, 'the wheel has no box in the room'); return }

    // ── press the artifact: the wheel lifts out of the room ──
    const host = await page.evaluate(() => {
      const box = document.getElementById('hc-journal-scene-host').getBoundingClientRect()
      return { left: box.left, top: box.top }
    })
    const pressAt = { x: host.left + where.x + where.width / 2, y: host.top + where.y + where.height * 0.45 }
    const lift = async () => {
      await page.mouse.click(pressAt.x, pressAt.y)
      await page.waitForFunction(() => document.querySelector('.hc-flavour-wheel')?.style.display === 'flex'
        && !!document.querySelector('.hc-flavour-wheel svg.fw-svg'), null, { timeout: 8000 }).catch(() => undefined)
      await settle(page, 600)
      return read(page)
    }
    let state = await lift()
    const alphas = [...state.shadows.matchAll(/rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/g)].map(m => Number(m[1]))
    check('lifts', state.up && state.visible && /rgba\(0, 0, 0, 0\)|transparent/.test(state.hostBackground ?? '') && state.hostBackgroundImage === 'none'
      && alphas.length > 0 && Math.max(...alphas) <= 0.12, {
      up: state.up, visible: state.visible, background: state.hostBackground, heaviestShadow: Math.max(...alphas), focused: state.focused,
    })
    if (!state.up) return
    await page.screenshot({ path: resolve(OUT, `wheel-up-${tag}.page.png`) })
    report.files.push(`wheel-up-${tag}.page.png`)

    // It fits the screen, and writes every word at 13 px or more: every
    // family's name on the disc, and the rivet's word.
    const fitsNow = async () => {
      await toTop(page)
      const now = await read(page)
      const written = await page.evaluate(([WHEEL_BEE]) => {
        const face = window.ioc.get(WHEEL_BEE).face
        const svg = face.disc
        const scale = svg.getBoundingClientRect().width / 800
        const shown = [...svg.querySelectorAll('.fw-name, .fw-rim-name')].filter(text => getComputedStyle(text).display !== 'none')
        const sizes = shown.map(text => Number(text.getAttribute('font-size')) * scale)
        const families = new Set(shown.filter(text => text.classList.contains('fw-rim-name')).map(text => text.getAttribute('data-family')))
        const cue = document.querySelector('.hc-flavour-wheel .fw-hub-cue')
        return {
          written: face.written, families: families.size, smallest: sizes.length ? Math.round(Math.min(...sizes) * 100) / 100 : null, shown: sizes.length,
          cuePx: cue ? parseFloat(getComputedStyle(cue).fontSize) : 0, cue: cue?.textContent ?? null,
        }
      }, [WHEEL_BEE])
      // The top of the disc is never cut off; the station and its last tag are in reach by scrolling.
      const reach = await page.evaluate(() => {
        const host = document.querySelector('.hc-flavour-wheel')
        host.scrollTop = host.scrollHeight
        const items = [...host.querySelectorAll('.fw-list li, .fw-station')].map(element => element.getBoundingClientRect())
        const bottom = Math.max(...items.map(box => box.bottom))
        const top = Math.min(...items.map(box => box.top))
        host.scrollTop = 0
        return { bottom: Math.round(bottom), top: Math.round(top), height: host.clientHeight }
      })
      const across = now.disc.left >= 0 && now.disc.left + now.disc.width <= viewport.width + 0.5 && now.overflowX <= 0
      const down = now.disc.top >= -0.5 && reach.bottom <= reach.height + 0.5
      const read13 = now.tags.every(t => t.fontPx >= 13) && (written.smallest === null || written.smallest >= 13) && written.cuePx >= 13
      return {
        pass: across && down && read13 && written.families === FAMILIES.length,
        saw: { disc: now.disc, scope: now.scope, overflowX: now.overflowX, reach, ...written, smallestTagPx: Math.min(...now.tags.map(t => t.fontPx)), radii: now.radii },
      }
    }
    {
      const fit = await fitsNow()
      check('fits', fit.pass, fit.saw)
    }
    if (calm) check('calm', state.calm, { calm: state.calm })

    const discStill = async name => {
      const url = await page.evaluate(([WHEEL_BEE]) => window.ioc.get(WHEEL_BEE).face.frame(800), [WHEEL_BEE])
      if (url) save(name, pngFromDataUrl(url))
      return !!url
    }
    await discStill(`disc-open-${tag}.png`)

    if (!full && family) {
      // The family with the most flavours at the notch, its tags all out.
      const wanted = FAMILIES.find(each => each.id === family)
      const ring = pageAt(state, (state.radii.hub + state.radii.family) / 2 + 6, (wanted.start + wanted.end) / 2 + state.turn)
      await page.mouse.click(ring.x, ring.y)
      await settle(page)
      state = await read(page)
      const fit = await fitsNow()
      check('fits', fit.pass && FAMILIES[SLICES[state.notch].familyIndex].id === family, { ...fit.saw, atTheNotch: FAMILIES[SLICES[state.notch].familyIndex].id })
      await page.screenshot({ path: resolve(OUT, `wheel-family-${tag}.page.png`) })
      report.files.push(`wheel-family-${tag}.page.png`)
      await page.evaluate(() => { const host = document.querySelector('.hc-flavour-wheel'); host.scrollTop = host.scrollHeight })
      await page.screenshot({ path: resolve(OUT, `wheel-family-${tag}-scrolled.page.png`) })
      report.files.push(`wheel-family-${tag}-scrolled.page.png`)
      await toTop(page)
      await page.keyboard.press('Escape')
      await downAgain(page)
      return
    }

    if (!full) {
      // On the shelf: a press on the disc chooses, Escape sets it down.
      const index = state.notch
      const at = sliceMiddle(state, index)
      await page.mouse.click(at.x, at.y)
      await settle(page, 300)
      const after = await read(page)
      check('toggle', after.selected.includes(SLICES[index].id) && after.captures === 0, { chose: SLICES[index].id, selected: after.selected, captures: after.captures })
      await page.keyboard.press('Escape')
      await downAgain(page)
      const down = await read(page)
      check('escape', !down.up && !down.visible && down.sceneUp, { up: down.up, visible: down.visible, sceneUp: down.sceneUp })
      return
    }

    // ── notch ──
    {
      const pointer = await page.evaluate(() => {
        const box = document.querySelector('.hc-flavour-wheel .fw-notch-pointer').getBoundingClientRect()
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      })
      const middle = { x: state.disc.left + state.disc.width / 2, y: state.disc.top + state.disc.height / 2 }
      const threeOClock = pointer.x > middle.x + state.disc.width * 0.4 && Math.abs(pointer.y - middle.y) < state.disc.height * 0.03
      // The index covers none of the letters of the family's name at the notch
      // (nor any other's), wherever in its share of the rim the notch stands.
      const covers = async () => page.evaluate(() => {
        const host = document.querySelector('.hc-flavour-wheel')
        const pointer = host.querySelector('.fw-notch-pointer')
        const family = host.querySelector('.fw-slice.is-notch')?.getAttribute('data-family')
        // The index as drawn (its three corners on the page), and each letter's
        // whole cell (its em box, turned as the letter runs round the rim).
        const onPage = (element, points) => { const matrix = element.getScreenCTM(); return points.map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix)) }
        const index = onPage(pointer, [...pointer.getAttribute('d').matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]))
        const apartOn = (a, b) => [a, b].some(shape => shape.some((p, k) => {
          const q = shape[(k + 1) % shape.length]
          const nx = q.y - p.y, ny = p.x - q.x
          const span = points => points.map(point => point.x * nx + point.y * ny)
          const one = span(a), two = span(b)
          return Math.max(...one) <= Math.min(...two) || Math.max(...two) <= Math.min(...one)
        }))
        const texts = [...host.querySelectorAll('.fw-rim-name')].filter(text => getComputedStyle(text).display !== 'none')
        const hit = texts.filter(text => {
          const path = text.querySelector('textPath')
          const n = path?.getNumberOfChars?.() ?? 0
          for (let k = 0; k < n; k++) {
            // The cell, from the letter's start along the path by its advance,
            // and two thirds of an em either side of the path (the letters sit
            // centred on it), turned as the letter is.
            const start = path.getStartPositionOfChar(k)
            const turn = (path.getRotationOfChar(k) * Math.PI) / 180
            const along = { x: Math.cos(turn), y: Math.sin(turn) }, across = { x: -Math.sin(turn), y: Math.cos(turn) }
            const width = path.getSubStringLength(k, 1)
            const half = parseFloat(text.getAttribute('font-size')) * 0.67
            const cell = [[0, -half], [width, -half], [width, half], [0, half]].map(([a, c]) => [start.x + along.x * a + across.x * c, start.y + along.y * a + across.y * c])
            if (!apartOn(onPage(text, cell), index)) return true
          }
          return false
        }).map(text => text.textContent)
        const box = pointer.getBoundingClientRect()
        return { family, hit, index: { left: Math.round(box.left), top: Math.round(box.top), right: Math.round(box.right), bottom: Math.round(box.bottom) } }
      })
      await page.evaluate(() => document.querySelector('.hc-flavour-wheel svg.fw-svg').focus())
      const clear = []
      for (const by of [0, 2, 3, 2]) {
        for (let k = 0; k < by; k++) { await page.keyboard.press('ArrowDown') }
        await settle(page, 250)
        clear.push(await covers())
      }
      state = await read(page)
      // The name at the notch is written, larger and bolder, at 13 px or more.
      const notchName = await page.evaluate(() => {
        const svg = document.querySelector('.hc-flavour-wheel svg.fw-svg')
        const name = svg.querySelector('.fw-slice.is-notch .fw-name')
        const scale = svg.getBoundingClientRect().width / 800
        const neighbour = svg.querySelector('.fw-slice:not(.is-notch) .fw-name:not(.is-unwritten)')
        return {
          shown: getComputedStyle(name).display !== 'none', px: Math.round(Number(name.getAttribute('font-size')) * scale * 100) / 100,
          weight: getComputedStyle(name).fontWeight, neighbourWeight: neighbour ? getComputedStyle(neighbour).fontWeight : null,
        }
      })
      const notchNameReads = viewport.width < 768 || (notchName.shown && notchName.px >= 13 && Number(notchName.weight) > Number(notchName.neighbourWeight ?? 0))
      const inside = pageAt(state, state.radii.flavour - 24, NOTCH_AT)
      const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.fw-slice')?.getAttribute('data-index'), [inside.x, inside.y])
      const before = state.notchFlavour
      await page.mouse.click(inside.x, inside.y)
      await settle(page, 300)
      const after = await read(page)
      check('notch', threeOClock && state.station === state.stationLabel && Number(under) === state.notch && after.selected.includes(before)
        && clear.every(each => each.hit.length === 0) && notchNameReads, {
        pointer, middle, station: state.station, notchFlavour: before, underTheNotch: under, chosenByPressingIt: after.selected.includes(before),
        indexCovers: clear, notchName,
      })
      await page.mouse.click(inside.x, inside.y)
      await settle(page, 300)
      state = await read(page)
    }

    // ── lifted: a press on the outer end of the slice that stands out at the notch is that slice ──
    {
      const at = state.notch
      const turn = state.turn
      const end = pageAt(state, state.radii.flavour + LIFT.notch - 3, NOTCH_AT)
      const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.fw-slice')?.getAttribute('data-index') ?? null, [end.x, end.y])
      await page.mouse.click(end.x, end.y)
      await settle(page, 300)
      const after = await read(page)
      const chose = after.selected.includes(SLICES[at].id) && after.notch === at && Math.abs(after.turn - turn) < 0.01
      await page.mouse.click(end.x, end.y)
      await settle(page, 300)
      state = await read(page)
      check('lifted', Number(under) === at && chose && !state.selected.includes(SLICES[at].id), {
        notch: SLICES[at].id, drawnThere: under, chosen: chose, turnedBy: Math.round((after.turn - turn) * 100) / 100,
      })
    }

    // ── list ──
    const familyOf = index => FAMILIES[SLICES[index].familyIndex]
    const listRight = s => {
      const family = familyOf(s.notch)
      const want = SLICES.slice(family.first, family.first + family.count).map(slice => slice.id)
      return s.lists === 1 && JSON.stringify(s.tags.map(t => t.flavour)) === JSON.stringify(want)
        && JSON.stringify(s.tags.filter(t => t.notch).map(t => t.flavour)) === JSON.stringify([s.notchFlavour])
    }
    {
      const first = listRight(state)
      // A press on another family's ring brings that section to the notch, and its list.
      const to = FAMILIES[(SLICES[state.notch].familyIndex + 3) % FAMILIES.length]
      const ring = pageAt(state, (state.radii.hub + state.radii.family) / 2 + 6, (to.start + to.end) / 2 + state.turn)
      // With nothing chosen, nothing on the disc wears the foil.
      const bare = state.foil
      await page.mouse.click(ring.x, ring.y)
      await settle(page)
      const moved = await read(page)
      check('list', first && familyOf(moved.notch).id === to.id && listRight(moved) && moved.count === 0 && bare === 0 && moved.foil === 0, {
        lists: moved.lists, family: familyOf(moved.notch).id, asked: to.id, tags: moved.tags.map(t => t.flavour), foilWithNothingChosen: [bare, moved.foil],
      })
      state = moved
    }

    // ── toggle ──
    {
      const family = state.tags.map(t => t.flavour)
      const others = family.filter(id => id !== state.notchFlavour)
      const [a, b] = others
      const ia = SLICES.findIndex(s => s.id === a), ib = SLICES.findIndex(s => s.id === b)
      const toggles = state.toggles.length
      const onDisc = sliceMiddle(state, ia)
      await page.mouse.click(onDisc.x, onDisc.y)
      await settle(page, 300)
      const one = await read(page)
      const tagA = one.tags.find(t => t.flavour === a)
      const discThenList = one.selected.includes(a) && one.chosen.includes(a) && tagA.checked && tagA.chosen
      const tagBox = async id => page.evaluate(id => {
        const tag = document.querySelector(`.hc-flavour-wheel .fw-tag[data-flavour="${id}"]`)
        tag.scrollIntoView({ block: 'center' })
        const box = tag.getBoundingClientRect()
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      }, id)
      let at = await tagBox(a)
      await page.mouse.click(at.x, at.y)
      await settle(page, 300)
      const two = await read(page)
      const listThenDisc = !two.selected.includes(a) && !two.chosen.includes(a) && !two.tags.find(t => t.flavour === a).checked
      at = await tagBox(b)
      await page.mouse.click(at.x, at.y)
      await settle(page, 300)
      const three = await read(page)
      const listChoosesDisc = three.selected.includes(b) && three.chosen.includes(b)
      const calls = three.toggles.slice(toggles)
      check('toggle', discThenList && listThenDisc && listChoosesDisc && JSON.stringify(calls) === JSON.stringify([a, a, b]), {
        disc: a, list: b, calls, selected: three.selected, chosenOnDisc: three.chosen,
      })
      await toTop(page)
      state = await read(page)
      void ib
    }

    // ── capture ──
    {
      const pressesTookNone = state.captures === 0
      const before = await read(page)
      const from = pageAt(before, 250, 40)
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      for (const angle of [44, 52, 62, 74, 88, 100]) {
        const to = pageAt(before, 250, angle)
        await page.mouse.move(to.x, to.y, { steps: 2 })
      }
      const during = await read(page)
      await page.mouse.up()
      await settle(page)
      const after = await read(page)
      const square = Math.abs(((((after.turn - turnFor(after.notch)) % 360) + 540) % 360) - 180) < 0.05
      check('capture', pressesTookNone && during.captures === 1 && after.captures === 1 && Math.abs(during.turn - before.turn) > 20
        && JSON.stringify(after.selected) === JSON.stringify(before.selected) && square, {
        capturesAfterPresses: state.captures, capturesDuringDrag: during.captures, turnedBy: Math.round(during.turn - before.turn), settledSquare: square,
      })
      state = after
    }

    // ── states ──
    {
      // One family's flavours, so the tones compared are one hue's: one at
      // the notch, one chosen, one under the pointer, one as it comes.
      const ids = state.tags.map(t => t.flavour).filter(id => id !== state.notchFlavour)
      const chosen = ids.find(id => state.selected.includes(id)) ?? ids[0]
      const [hovered, plain] = ids.filter(id => id !== chosen && !state.selected.includes(id))
      if (!state.selected.includes(chosen)) {
        const at = sliceMiddle(state, SLICES.findIndex(s => s.id === chosen))
        await page.mouse.click(at.x, at.y)
        await settle(page, 300)
        state = await read(page)
      }
      const index = id => SLICES.findIndex(s => s.id === id)
      const hoverAt = sliceMiddle(state, index(hovered))
      await page.mouse.move(hoverAt.x, hoverAt.y)
      await settle(page, 350)
      state = await read(page)
      const worn = await page.evaluate(ids => ids.map(id => {
        const group = document.querySelector(`.hc-flavour-wheel .fw-slice[data-flavour="${id}"]`)
        const wedge = group.querySelector('.fw-wedge')
        const style = getComputedStyle(wedge)
        return { id, fill: style.fill, stroke: style.stroke, strokeWidth: parseFloat(style.strokeWidth), lift: group.style.transform, classes: [...group.classList].filter(c => c.startsWith('is-')) }
      }), [state.notchFlavour, chosen, hovered, plain])
      const [n, c, h, p] = worn
      await page.screenshot({ path: resolve(OUT, `states-${tag}.page.png`) })
      report.files.push(`states-${tag}.page.png`)
      await discStill(`disc-states-${tag}.png`)
      const shot = decodePng(readFileSync(resolve(OUT, `states-${tag}.page.png`)))
      const pixel = (id, lift = 0) => patch(shot, sliceClear(state, index(id), lift), 1)
      const seen = { notch: pixel(n.id, LIFT.notch), chosen: pixel(c.id, LIFT.chosen), hover: pixel(h.id), plain: pixel(p.id) }
      // The notch's own mark is its outline: crossed by a short line from inside its outer edge to the
      // edge's middle (never past it, where the families' band and its names lie).
      const edge = (id, lift) => darkest(shot, Array.from({ length: 14 }, (_, k) => pageAt(state, state.radii.flavour + lift - 5 + k * 0.5, SLICES[index(id)].middle + state.turn + STEP * 0.25)))
      seen.notchEdge = edge(n.id, LIFT.notch)
      seen.plainEdge = edge(p.id, 0)
      const style = { notch: hex(n.fill), chosen: hex(c.fill), hover: hex(h.fill), plain: hex(p.fill) }
      const gaps = {
        chosenFromPlain: apart(seen.chosen, seen.plain), hoverFromPlain: apart(seen.hover, seen.plain), chosenFromHover: apart(seen.chosen, seen.hover),
        styleChosenFromPlain: apart(style.chosen, style.plain), styleHoverFromPlain: apart(style.hover, style.plain),
        notchEdgeFromPlainEdge: seen.notchEdge && seen.plainEdge ? apart(seen.notchEdge, seen.plainEdge) : 0,
      }
      // At the notch: outlined in the loud ink, and lifted further out than chosen.
      const notchOwn = n.strokeWidth > p.strokeWidth && hex(n.stroke) !== hex(p.stroke) && !!n.lift && n.lift !== c.lift
      const threeStates = JSON.stringify(n.classes) === '["is-notch"]' && JSON.stringify(c.classes) === '["is-chosen"]' && JSON.stringify(h.classes) === '["is-hover"]' && p.classes.length === 0
      // The chosen flavour under the pointer: its tone stands apart from chosen too.
      const chosenAt = sliceMiddle(state, index(c.id))
      await page.mouse.move(chosenAt.x, chosenAt.y)
      await settle(page, 350)
      const chosenHover = await page.evaluate(id => {
        const group = document.querySelector(`.hc-flavour-wheel .fw-slice[data-flavour="${id}"]`)
        return { fill: getComputedStyle(group.querySelector('.fw-wedge')).fill, classes: [...group.classList].filter(name => name.startsWith('is-')) }
      }, c.id)
      await page.screenshot({ path: resolve(OUT, `states-chosen-hover-${tag}.page.png`) })
      report.files.push(`states-chosen-hover-${tag}.page.png`)
      const shotHover = decodePng(readFileSync(resolve(OUT, `states-chosen-hover-${tag}.page.png`)))
      seen.chosenHover = patch(shotHover, sliceClear(state, index(c.id), LIFT.chosen), 1)
      style.chosenHover = hex(chosenHover.fill)
      gaps.chosenHoverFromChosen = apart(seen.chosenHover, seen.chosen)
      gaps.styleChosenHoverFromChosen = apart(style.chosenHover, style.chosen)
      const seenApart = gaps.chosenFromPlain >= 15 && gaps.hoverFromPlain >= 8 && gaps.chosenFromHover >= 10 && gaps.styleChosenFromPlain >= 15
        && gaps.styleHoverFromPlain >= 8 && gaps.chosenHoverFromChosen >= 8 && gaps.styleChosenHoverFromChosen >= 8 && gaps.notchEdgeFromPlainEdge >= 20
        && JSON.stringify(chosenHover.classes) === '["is-chosen","is-hover"]'
      await page.mouse.move(2, 2)
      // The foil is worn by the chosen caps alone: one for each flavour chosen.
      const now = await read(page)
      const counted = now.count === now.selected.length && now.chosen.length === now.count && Number(now.hub) === now.count
        && (now.total ?? '').includes(String(now.count)) && now.foil === now.count
      check('states', threeStates && notchOwn && seenApart && counted, {
        classes: worn.map(l => [l.id, l.classes]), seen, style, gaps: Object.fromEntries(Object.entries(gaps).map(([k, v]) => [k, Math.round(v * 10) / 10])),
        notch: { stroke: n.stroke, width: n.strokeWidth, lift: n.lift }, chosenLift: c.lift, chosenHover: chosenHover.classes,
        count: now.count, onTheRivet: now.hub, inWords: now.total, onTheDisc: now.chosen.length, foil: now.foil,
      })
    }

    // ── spin ──
    {
      const centre = sliceMiddle(state, state.notch)
      await page.mouse.move(centre.x, centre.y)
      const ticks = []
      for (const [n, delta] of [[12, 100], [4, -100]]) {
        for (let i = 0; i < n; i++) {
          const before = await read(page)
          await page.mouse.wheel(0, delta)
          await frames(page)
          const after = await read(page)
          const want = (before.notch + Math.sign(delta) + SLICES.length) % SLICES.length
          ticks.push(after.notch === want && after.station === after.stationLabel && after.tags.some(t => t.flavour === after.notchFlavour && t.notch) && listRight(after))
        }
      }
      await settle(page)
      const rested = await read(page)
      const square = Math.abs(((((rested.turn - turnFor(rested.notch)) % 360) + 540) % 360) - 180) < 0.05
      check('spin', ticks.every(Boolean) && square, { ticks: ticks.length, answered: ticks.filter(Boolean).length, settledSquare: square, notch: rested.notchFlavour })
      state = rested
    }

    // ── the keys ──
    {
      await page.evaluate(() => document.querySelector('.hc-flavour-wheel svg.fw-svg').focus())
      const before = await read(page)
      await page.keyboard.press('ArrowDown')
      const down = await read(page)
      await page.keyboard.press('Space')
      await settle(page, 200)
      const chose = await read(page)
      check('keys', down.notch === (before.notch + 1) % SLICES.length && chose.selected.includes(down.notchFlavour) !== before.selected.includes(down.notchFlavour), {
        from: before.notchFlavour, to: down.notchFlavour, chosen: chose.selected.includes(down.notchFlavour),
      })
    }

    // ── set down: Escape (the room stays), a press off it, its rivet ──
    {
      await page.keyboard.press('Escape')
      await downAgain(page)
      const escaped = await read(page)
      const roomStill = await page.evaluate(() => { try { return !!window.JournalHarness.boxes() } catch { return false } })
      state = await lift()
      const off = { x: 6, y: viewport.height - 6 }
      const offHit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [off.x, off.y])
      await page.mouse.click(off.x, off.y)
      await downAgain(page)
      const pressedOff = await read(page)
      state = await lift()
      const hub = await page.evaluate(() => {
        const box = document.querySelector('.hc-flavour-wheel .fw-hub').getBoundingClientRect()
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      })
      await page.mouse.click(hub.x, hub.y)
      await downAgain(page)
      const rivet = await read(page)
      check('set down', !escaped.up && !escaped.visible && escaped.sceneUp && roomStill && !pressedOff.up && !pressedOff.visible && !rivet.up && !rivet.visible, {
        escape: { up: escaped.up, sceneUp: escaped.sceneUp, roomStill }, offDisc: { at: off, hit: offHit, up: pressedOff.up }, rivet: { up: rivet.up },
      })
    }
    record.trail = await page.evaluate(() => window.__wheelTrail ?? []).catch(() => null)
  } catch (error) {
    record.errors.push(String(error?.stack ?? error))
    check('ran', false, String(error))
  } finally {
    await context.close()
  }
}

// ── the run ───────────────────────────────────────────────────────────

let served = null
let browser = null
try {
  report.bundleBytes = await bundle()
  served = await serveBundle(BUNDLE, PORT)
  report.url = served.url
  if (!served.url.startsWith('http://127.0.0.1:')) throw new Error(`served on ${served.url}`)
  browser = await chromium.launch({
    headless: !process.argv.includes('--headed'),
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--no-first-run', '--no-default-browser-check'],
  })
  report.browser = `chromium ${browser.version()}`
  for (const viewport of VIEWPORTS) {
    // In the room (the full desk sets the prop out) every check; on the shelf
    // (the composed desk) it opens, chooses and goes.
    await run(browser, served.url, viewport, 'full-desk', { full: true, calm: false })
    await run(browser, served.url, viewport, 'default', { full: false, calm: false })
  }
  await run(browser, served.url, VIEWPORTS[1], 'full-desk', { full: false, calm: true })
  // On a phone, tall and short, in the languages with the longest names, the
  // families with the most flavours at the notch: nothing cut off, all in reach.
  for (const viewport of [VIEWPORTS[1], { width: 375, height: 667 }]) {
    await run(browser, served.url, viewport, 'default', { full: false, calm: false, locale: 'de', family: 'fruit' })
    await run(browser, served.url, viewport, 'default', { full: false, calm: false, locale: 'ru', family: 'nut' })
  }
} finally {
  await browser?.close()
  await served?.close()
  report.finished = new Date().toISOString()
  const failed = report.runs.flatMap(r => Object.entries(r.checks).filter(([, c]) => !c.pass).map(([name]) => `${r.tag} ${name}`))
  report.failed = failed
  writeFileSync(resolve(OUT, 'report.json'), JSON.stringify(report, null, 2))
  console.log(`\n${failed.length ? `FAILED: ${failed.join('; ')}` : 'every check green'}\nreport: ${resolve(OUT, 'report.json')}`)
  process.exitCode = failed.length ? 1 : 0
}
