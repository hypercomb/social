// scripts/journal-harness/drive-journal.ts
//
// THE DRIVER: every fixture, at every viewport, on both Pixis (CT10).
//
// It builds the two bundles, serves them on 127.0.0.1:4352, opens each page in
// a headless Chromium of Playwright's own with a fresh profile, and for each
// one asks the page's harness for a still (through `stage.debug.frame`), the
// same frame with the scene's smoke out of sight, where things are, what each
// artifact weighs and how the frames are coming. The stills are written as
// they came; the measures are taken here, in Node (measures.ts).
//
//   npx tsx scripts/journal-harness/drive-journal.ts --label now
//       [--fixture default,written,sheet,no-float]   which fixtures (all)
//       [--viewport 375x812,768x1024,1440x900,1920x1080]   which viewports (all)
//       [--build eval,noeval]   which Pixis (both)
//       [--at 4]                scene time of every still, in seconds
//       [--bench 2]             seconds of frames to time for each page; 0 skips
//       [--baseline before]     set frame times against that run's, as ratios
//       [--replace]             let this run take the place of the one its
//                               label holds (refused without it)
//       [--no-build]            serve the bundles already built
//       [--headed]              show the browser
//
// Every still is `stage.debug.frame(at)`. A stage without that hook gives no
// still, and the capture is reported as gone wrong.
//
// THE RUN IS SIGNED FOR. When it is whole it writes `manifest.sha256` beside
// its report: every file of the run and its SHA-256, in the shape
// `sha256sum -c` reads. `same.ts` sets two runs' stills side by side by it.
//
// Run from the monorepo root (src/).
//
// A RUN NEVER COSTS AN EARLIER ONE (run-folder.ts). A label that holds a run
// is refused unless `--replace` is given, before anything is built. The run
// is taken in `<label>.partial`, which is made only once the bundles are
// built, the port is bound and the browser is up, and it is moved under its
// label when it is whole. A run that replaces another must also be sound: if
// any of its captures went wrong the earlier run is kept, and the new one is
// left beside it in `.partial` to be read.
//
// It exits 1 when any capture went wrong (the scene did not come up, the page
// was on the wrong Pixi, a request tried to leave loopback, the page threw,
// the artifacts' weights could not be read). A rubric line that fails is not
// that: it is what the run measured.
//
// Precedent: scripts/drive-darts-house.cjs.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { pageOf, writeBundles } from './bundle-journal.js'
import { ALL_FIXTURES, BUILDS, FIXTURES, VIEWPORTS, stillPath, type Build, type Fixture, type Viewport } from './fixtures.js'
import { countsUnread, frameBudget, relativeBudget } from './measures.js'
import { OUT, assertIgnored, labelDir } from './paths.js'
import { decodePng, pngFromDataUrl } from './png.js'
import { counted, measured, readReport, writeRunSheets, type CaptureRecord, type RunReport } from './report.js'
import { MANIFEST_FILE, writeManifest } from './manifest.js'
import { REPORT_FILE, claimRun, landRun, openPartial, partialOf } from './run-folder.js'
import { serveBundle } from './serve.js'
import type { ArtifactTally, BenchRaw, Boxes, OpenResult, StillResult } from './wire.js'

/** The scroll hangs open and the smoke has its plume by now. At the first
 *  frame the sheet is still rolled. */
const DEFAULT_AT = 4

function flag(name: string): string | true | undefined {
  const at = process.argv.findIndex(arg => arg === `--${name}` || arg.startsWith(`--${name}=`))
  if (at < 0) return undefined
  const hit = process.argv[at]!
  if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1)
  const next = process.argv[at + 1]
  return next !== undefined && !next.startsWith('--') ? next : true
}

/** A comma list from the command line, held to the names that exist. Left
 *  out, every one of `all`; a name may be any of `named` (the milestone's
 *  fixtures are asked for by name only). */
function chosen<T extends { name: string }>(what: string, all: readonly T[], named: readonly T[] = all): T[] {
  const asked = flag(what)
  if (typeof asked !== 'string') return [...all]
  return asked.split(',').map(name => {
    const found = named.find(item => item.name === name.trim())
    if (!found) throw new Error(`journal-harness: no ${what} is named "${name}" (${named.map(item => item.name).join(', ')})`)
    return found
  })
}

/** The page reports a refused `new Function` when the harness itself asks
 *  whether eval is allowed. That one refusal is the answer, not an error. */
const isEvalProbe = (text: string): boolean => /unsafe-eval|evaluate a string as JavaScript/i.test(text)

async function capture(
  browser: Browser, base: string, dir: string,
  fixture: Fixture, viewport: Viewport, build: Build,
  at: number, benchSeconds: number, baseline: RunReport | null,
): Promise<CaptureRecord> {
  const problems: string[] = []
  const errors: string[] = []
  const blocked: string[] = []
  let violations: string[] = []
  let open: OpenResult | null = null
  let boxes: Boxes | null = null
  let policy: string | null = null
  let still: StillResult | null = null
  let stillFile: string | null = null
  let smokeOffFile: string | null = null
  let smokeHidden: number | null = null
  let measures: CaptureRecord['measures'] = null
  let counts: CaptureRecord['counts'] = null
  let frame: CaptureRecord['frame'] = null
  let relative: CaptureRecord['relative'] = null

  // A fresh context: no storage, no cache, nothing carried from the last page.
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 })
  try {
    // Nothing leaves loopback. A request anywhere else is refused and reported.
    await context.route('**/*', route => {
      const url = route.request().url()
      if (url.startsWith(`${base}/`) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
      blocked.push(url)
      return route.abort()
    })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(String(error)))
    page.on('console', message => {
      if (message.type() === 'error' && !isEvalProbe(message.text())) errors.push(message.text())
    })
    const address = `${base}/${pageOf(build)}?fixture=${encodeURIComponent(fixture.name)}`
    const response = await page.goto(address, { waitUntil: 'load' })
    policy = response?.headers()['content-security-policy'] ?? null
    await page.waitForFunction('!!window.JournalHarness', null, { timeout: 30_000 })
    open = await page.evaluate('window.JournalHarness.ready') as OpenResult

    // The page must be on the Pixi it claims, under the policy that goes with it.
    if (open.build !== build) problems.push(`the page says it is the ${open.build} build`)
    // A fixture that asks for an arrangement of the room is a still of that
    // arrangement, or no still of it at all.
    if (open.ok && fixture.arrangement && open.arrangement !== fixture.arrangement) {
      problems.push(`the stage was not handed the arrangement "${fixture.arrangement}" (it was handed ${open.arrangement ?? 'the scene\'s own room'})`)
    }
    // A fixture that names a room is a still of that room, or no still of it.
    if (open.ok && fixture.room && open.room !== fixture.room) {
      problems.push(`the journal was not stood in the room "${fixture.room}" (its stage was made in ${open.room ?? 'no room'})`)
    }
    if (build === 'eval' && (open.noEvalTables || !open.evalAllowed || policy)) {
      problems.push('the eval page is not a plain evaluating Pixi (no-eval tables, a policy, or eval refused)')
    }
    if (build === 'noeval' && (!open.noEvalTables || open.evalAllowed || !policy)) {
      problems.push('the no-eval page is not what a host serves (no tables, no policy, or eval allowed)')
    }
    const wantsFloat = fixture.floatColourBuffer !== false
    if (open.floatColourBuffer !== wantsFloat) {
      problems.push(wantsFloat
        ? 'this browser has no float colour buffer, so every fixture is the no-float fixture here'
        : 'the float colour buffer was not hidden before Pixi started')
    }

    if (!open.ok) problems.push(`the scene did not come up: ${open.reason ?? 'no reason given'}`)
    else if (!open.hook) problems.push('the stage has no capture hook (stage.debug.frame), so no still was taken')
    else {
      still = await page.evaluate(`window.JournalHarness.still(${JSON.stringify({ at })})`) as StillResult
      const bytes = pngFromDataUrl(still.dataUrl)
      stillFile = stillPath(fixture.name, viewport.name, build)
      mkdirSync(dirname(resolve(dir, stillFile)), { recursive: true })
      writeFileSync(resolve(dir, stillFile), bytes)
      boxes = await page.evaluate('window.JournalHarness.boxes()') as Boxes

      // The same frame with the smoke out of sight, when the scene has any:
      // only what the scene says is smoke (`open.smokeIs`), and the count of
      // what was left out goes into the record.
      const off = await page.evaluate(`window.JournalHarness.still(${JSON.stringify({ at, smoke: false })})`) as StillResult
      smokeHidden = off.hidden
      let offBytes: Uint8Array | null = null
      if (off.hidden > 0) {
        offBytes = pngFromDataUrl(off.dataUrl)
        smokeOffFile = stillPath(fixture.name, viewport.name, build, 'smoke-off')
        writeFileSync(resolve(dir, smokeOffFile), offBytes)
      }

      measures = measured(decodePng(bytes), offBytes ? decodePng(offBytes) : null, boxes)
      if (measures.coverage === 0) problems.push('the still is blank: nothing was drawn on the canvas')
      if (!measures.groundExact) problems.push('the ground behind the canvas is not one this harness paints exactly; V1 is approximate')

      // What each artifact weighs. Read off the library's fields from outside
      // (scene-walk.ts): a scene that came up and weighs nothing was not read,
      // and a budget must not pass on that.
      const tallies = await page.evaluate('window.JournalHarness.tallies()') as ArtifactTally[]
      counts = counted(tallies)
      for (const sign of countsUnread(tallies)) problems.push(`the artifacts' weights were not read (has the 3D library renamed a field?): ${sign}`)

      if (benchSeconds > 0) {
        const raw = await page.evaluate(`window.JournalHarness.bench(${benchSeconds})`) as BenchRaw
        frame = frameBudget(raw.frameMs, open.firstLitMs)
        // A ratio and the frames it rests on; never a verdict here: BENCH is
        // passed or failed only in the Integrator's bench lane (plan 5.3).
        const before = baseline?.captures.find(c => c.fixture === fixture.name && c.viewport === viewport.name && c.build === build)?.frame
        if (before) relative = relativeBudget(frame, before)
      }
    }

    // The harness asks once whether a string may run as code; under the
    // visitor policy that is one refusal of eval. Anything more is the scene
    // (or its Pixi) asking for what a host does not allow.
    violations = await page.evaluate('window.JournalHarness.violations()') as string[]
    const own = violations.findIndex(refused => /:\s*eval$/.test(refused))
    const scenes = violations.filter((_, index) => index !== own)
    if (scenes.length) problems.push(`the page's policy refused the scene ${scenes.length} time${scenes.length === 1 ? '' : 's'}: ${scenes[0]}`)
  } catch (error) {
    problems.push(`the capture failed: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`)
  } finally {
    await context.close()
  }
  if (errors.length) problems.push(`the page reported ${errors.length} error${errors.length === 1 ? '' : 's'}: ${errors[0]}`)
  if (blocked.length) problems.push(`${blocked.length} request${blocked.length === 1 ? '' : 's'} tried to leave loopback: ${blocked[0]}`)

  return {
    fixture: fixture.name, viewport: viewport.name, build,
    ok: !!still && !problems.length,
    problems,
    still: stillFile, smokeOff: smokeOffFile, smokeHidden,
    hook: !!still, at: still?.at ?? null,
    policy, open, boxes, measures, counts, frame, relative, errors, blocked, violations,
  }
}

function line(record: CaptureRecord): string {
  const head = `${record.ok ? '  ok  ' : ' FAIL '} ${record.fixture.padEnd(9)} ${record.viewport.padEnd(9)} ${record.build.padEnd(6)}`
  if (!record.measures) return `${head} ${record.problems[0] ?? ''}`
  const m = record.measures
  const text = Object.values(m.legible)[0]
  const parts = [
    `V1 ${m.light.median.toFixed(3)} dark ${(m.light.darkShare * 100).toFixed(0)}% ${m.light.verdict}`,
    text ? `V2 ${text.ratio.toFixed(1)}:1 ${text.verdict}` : 'V2 -',
    m.smoke ? `V7 ${m.smoke.mean.toFixed(3)} ${m.smoke.verdict}` : 'V7 -',
    record.frame
      ? `p95 ${record.frame.p95FrameMs.toFixed(0)}ms${record.relative ? ` x${record.relative.p95FrameMs.toFixed(2)} of ${record.relative.frames}/${record.relative.baselineFrames} frames` : ''}`
      : '',
    record.smokeHidden ? `smoke-off hid ${record.smokeHidden}` : '',
    record.problems.length ? `(${record.problems.join('; ')})` : '',
  ]
  return `${head} ${parts.filter(Boolean).join('  ')}`
}

async function main(): Promise<void> {
  const label = String(flag('label') ?? 'run')
  const dir = labelDir(label)
  const fixtures = chosen('fixture', FIXTURES, ALL_FIXTURES)
  const viewports = chosen('viewport', VIEWPORTS)
  const builds = chosen('build', BUILDS.map(name => ({ name }))).map(item => item.name)
  const at = Number(flag('at') ?? DEFAULT_AT)
  const benchSeconds = Number(flag('bench') ?? 2)
  if (!Number.isFinite(at) || at < 0 || !Number.isFinite(benchSeconds) || benchSeconds < 0) throw new Error('journal-harness: --at and --bench take seconds')
  const baselineLabel = flag('baseline')
  const baseline = typeof baselineLabel === 'string' ? readReport(baselineLabel) : null

  assertIgnored(OUT)
  assertIgnored(partialOf(dir))
  // Before any work: a label that holds a run is not given up unasked.
  claimRun(dir, label, !!flag('replace'))
  if (!flag('no-build')) {
    const built = await writeBundles()
    console.log(`bundles: eval ${(built.bytes.eval / 1e6).toFixed(1)} MB, noeval ${(built.bytes.noeval / 1e6).toFixed(1)} MB`)
  }

  const served = await serveBundle()
  let browser: Browser | null = null
  const captures: CaptureRecord[] = []
  let version = ''
  let partial = ''
  try {
    // Playwright's own Chromium, with the fresh profile it makes for a launch.
    browser = await chromium.launch({ headless: !flag('headed') })
    version = `chromium ${browser.version()}`
    // Built, bound and launched: only now is anything written for the run,
    // and beside its label, not in it.
    partial = openPartial(dir)
    console.log(`${version} on ${served.url}; stills at ${at}s; ${fixtures.length * viewports.length * builds.length} captures\n`)
    for (const fixture of fixtures) {
      for (const viewport of viewports) {
        for (const build of builds) {
          const record = await capture(browser, served.url, partial, fixture, viewport, build, at, benchSeconds, baseline)
          captures.push(record)
          console.log(line(record))
        }
      }
    }
  } finally {
    await browser?.close()
    await served.close()
  }

  const taken = captures.filter(c => c.still)
  const report: RunReport = {
    label,
    takenAt: new Date().toISOString(),
    at,
    lane: 'builder',
    baseline: baseline?.label ?? null,
    browser: version,
    renderer: captures.find(c => c.open)?.open?.renderer ?? 'unknown',
    hook: taken.length > 0 && taken.every(c => c.hook),
    captures,
  }
  writeFileSync(resolve(partial, REPORT_FILE), `${JSON.stringify(report, null, 1)}\n`)
  const sheets = writeRunSheets(report, partial)
  writeManifest(partial)

  // Whole: move it under its label. A run that went wrong does not take the
  // place of one already there.
  const failed = captures.filter(c => !c.ok)
  const landed = landRun(dir, !failed.length)
  const where = landed.dir.replace(/\\/g, '/')

  console.log(`\n${taken.length} stills through stage.debug.frame; ${failed.length} failed`)
  console.log(`renderer: ${report.renderer}`)
  const smokeIs = captures.find(c => c.open)?.open?.smokeIs
  if (smokeIs) console.log(`smoke-off stills leave out only the scene's smoke: ${smokeIs}`)
  console.log('frame and make times are this machine\'s, headless: read them only as ratios against a baseline (--baseline), never as V12 or BENCH.')
  if (!landed.underLabel) {
    console.log(`\nTHIS RUN DID NOT REPLACE "${label}": ${failed.length} capture${failed.length === 1 ? '' : 's'} went wrong, so the earlier run was kept.`)
    console.log(`This run is beside it, to be read: ${where}`)
  } else if (landed.replaced) {
    console.log(`\nthis run replaced the earlier "${label}" (--replace)`)
  }
  console.log(`report: ${where}/${REPORT_FILE}`)
  console.log(`manifest: ${where}/${MANIFEST_FILE}`)
  for (const sheet of sheets) console.log(`sheet:  ${where}/${sheet}`)
  if (failed.length) process.exitCode = 1
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
