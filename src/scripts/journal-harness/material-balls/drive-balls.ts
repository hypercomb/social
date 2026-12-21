// scripts/journal-harness/material-balls/drive-balls.ts
//
// THE MATERIAL-BALL SHEET, TAKEN (W1-02's proof).
//
// Builds the two pages (bundle-balls.ts), serves them on 127.0.0.1:4267 (seat
// W1-02's port), and opens each as each device column (balls-fixture.ts
// `DEVICES`: with the float colour buffer, with it hidden before Pixi
// starts, every preset asked for plain, and the low tier) in a headless
// Chromium of Playwright's own with a fresh profile, at 1440x900. Every
// still is the stage's `debug.frame(at)`, at each of the fixture's times.
// Nothing leaves loopback: any other request is refused and reported.
//
// What it measures, on the first still of every run, and fails on:
//   - each sample held to its tint (`HELD_TO_TINT`): where it faces
//     straight out of the desk, as the blank card does, it is within
//     `TINT_TOLERANCE` of its own tint's luminance, and the leaf is nearer
//     habano than natural;
//   - the blank sheet: lit no darker than the ground and no brighter than
//     paper is, and warm (red over blue, as the plate and the ground are);
//   - the glass: its rim a line below the ground all round and below its
//     body on the shaded side, its glint brighter than the ground, and the
//     bar behind it plainly seen through it.
//
// What it writes, all under the ignored `/.tmp/W1-02/`:
//   balls-<build>-<device>-t<at>.png   each still as the stage gave it (clear
//                                       where nothing is drawn)
//   sheet-<build>-<device>-t<at>.png   the same laid over the setting's ground,
//                                       each sample named, with its road
//   glass-<build>-<device>.png          the glass ball close up, twice its size
//   material-balls-sheet.png           every still on one contact sheet
//   glass-closeup.png                  every glass close-up on one sheet
//   material-balls.json                what came up, the numbers, the measures
//
//   npx tsx scripts/journal-harness/material-balls/drive-balls.ts
//       [--no-build] [--headed] [--only <build>:<device>[,...]]
//
// Run from the monorepo root (src/). Exits 1 when any page went wrong.

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { contactSheet, drawText, textWidth, type SheetRow } from '../contact-sheet.js'
import { BUILDS, type Build } from '../fixtures.js'
import { parseCssColor } from '../ground.js'
import { luminanceOf, luminances, staticCounts } from '../measures.js'
import { assertIgnored } from '../paths.js'
import { decodePng, encodePng, pngFromDataUrl } from '../png.js'
import { blank, clampBox, flatten, resize, type Box, type Raster } from '../raster.js'
import { serveBundle } from '../serve.js'
import { STAGE_FOV } from '../../../hypercomb-essentials/src/revolucionstyle.com/decor/stage/stage-room.js'
import type { BallsOpen, SampleSeen } from './balls-entry.js'
import {
  BALLS_PORT, DEVICES, DEVICE_LABEL, GLASS_RIM_STEP, HELD_TO_TINT, LEAF_SHADES, SAMPLES, SHEET_LIT, SHEET_VIEWPORT, SHEET_WARMTH, STILL_TIMES,
  TINT_TOLERANCE, ballStill, tintLuminance, type Device,
} from './balls-fixture.js'
import { BALLS_BUNDLE, BALLS_OUT, ballsPage, writeBallBundles } from './bundle-balls.js'

const flag = (name: string): boolean => process.argv.includes(`--${name}`)
const valueOf = (name: string): string | undefined => {
  const at = process.argv.indexOf(`--${name}`)
  return at >= 0 ? process.argv[at + 1] : undefined
}

/** Where a sample is in a still, in its pixels: its box. */
function boxOf(sample: SampleSeen): Box {
  const width = sample.spot.width, height = width * (sample.extent.y / sample.extent.x)
  return { x: sample.spot.x - width / 2, y: sample.spot.y - height / 2, width, height }
}

const mean = (values: ArrayLike<number>): number => {
  let sum = 0
  for (let i = 0; i < values.length; i++) sum += values[i]!
  return values.length ? sum / values.length : 0
}

/** The mean red less the mean blue of a box, at 8 bits: how warm it is. */
function warmth(still: Raster, box: Box): number {
  const cut = clampBox(still, box)
  let red = 0, blue = 0, n = 0
  for (let y = cut.y; y < cut.y + cut.height; y++) {
    for (let x = cut.x; x < cut.x + cut.width; x++) {
      const i = (y * still.width + x) * 4
      red += still.data[i]!; blue += still.data[i + 2]!; n++
    }
  }
  return n ? (red - blue) / n : 0
}

/**
 * Where on a ball the surface faces straight out of the desk, toward z, as
 * the blank card does: the ball's front pole. The camera stands straight
 * out from the middle of the surface, so a ball away from the middle is seen
 * a little from the side, and the point that faces the viewer is not the one
 * the key lights as it lights the card. The pole is nearer the camera than
 * the ball's middle by its radius, so it is drawn a little further out from
 * the surface's middle: by k / (1 - k) of the way, where k is the radius
 * over the camera's focal length, both in pixels.
 */
export function poleOf(sample: SampleSeen, surface: { readonly width: number; readonly height: number } = SHEET_VIEWPORT): { x: number; y: number } {
  if (sample.extent.x !== sample.extent.y) return { x: sample.spot.x, y: sample.spot.y }
  const focal = surface.height / 2 / Math.tan((STAGE_FOV * Math.PI) / 360)
  const k = sample.spot.width / 2 / focal
  const out = k / (1 - k)
  return { x: sample.spot.x + (sample.spot.x - surface.width / 2) * out, y: sample.spot.y + (sample.spot.y - surface.height / 2) * out }
}

/** What one sample measures in one still, laid over its ground. */
export interface SampleMeasure {
  readonly name: string
  /** Mean luminance of the middle of the sample (a box half its size). */
  readonly middle: number
  /** Mean luminance where it faces straight out of the desk, lit as the
   *  blank card is (a box three tenths of its width about `poleOf`): what is
   *  held to its tint. */
  readonly face: number
  /** How warm that face is: mean red less mean blue, at 8 bits. */
  readonly warmth: number
  /** The brightest pixel's luminance, and where it is from the sample's
   *  middle as a part of its width: a highlight of the view stays put while
   *  the ball turns under it. */
  readonly peak: number
  readonly peakAt: { readonly x: number; readonly y: number }
}

export function measureSample(still: Raster, sample: SampleSeen): SampleMeasure {
  const box = boxOf(sample)
  const middleBox = { x: box.x + box.width / 4, y: box.y + box.height / 4, width: box.width / 2, height: box.height / 2 }
  const middle = luminances(still, middleBox)
  const pole = poleOf(sample, { width: still.width, height: still.height })
  const faceBox = { x: pole.x - box.width * 0.15, y: pole.y - box.width * 0.15, width: box.width * 0.3, height: box.width * 0.3 }
  const inner = { x: box.x + box.width * 0.1, y: box.y + box.height * 0.1, width: box.width * 0.8, height: box.height * 0.8 }
  const all = luminances(still, inner)
  const cut = clampBox(still, inner)
  const across = Math.max(1, cut.width)
  let peak = -1, at = 0
  // A ball is only its disc: the corners of its box are the ground.
  const round = sample.extent.x === sample.extent.y
  for (let i = 0; i < all.length; i++) {
    const dx = cut.x + (i % across) - sample.spot.x, dy = cut.y + Math.floor(i / across) - sample.spot.y
    if (round && Math.hypot(dx, dy) > box.width * 0.47) continue
    if (all[i]! > peak) { peak = all[i]!; at = i }
  }
  const px = cut.x + (at % across), py = cut.y + Math.floor(at / across)
  return {
    name: sample.name,
    middle: mean(middle),
    face: mean(luminances(still, faceBox)),
    warmth: warmth(still, faceBox),
    peak: Math.max(0, peak),
    peakAt: { x: (px - sample.spot.x) / box.width, y: (py - sample.spot.y) / box.width },
  }
}

/** The glass ball's own measures: its body, its rim on either side, its
 *  glint, and the bar seen through it. */
export interface GlassMeasure {
  /** Below the bar, face on. */
  readonly body: number
  /** The darkest ring of the edge on the side away from the key (lower right). */
  readonly rimShaded: number
  /** The darkest ring of the edge on the key's side (upper left). */
  readonly rimLit: number
  readonly peak: number
  /** The bar's luminance where it is seen through the glass. */
  readonly bar: number
  readonly ground: number
}

/** The mean luminance of a ring of the disc, `from` to `to` of its radius,
 *  within a quarter turn about a direction (in radians, y down). */
function ringMean(still: Raster, cx: number, cy: number, radius: number, from: number, to: number, toward: number): number {
  let sum = 0, n = 0
  const reach = Math.ceil(radius * to) + 1
  for (let y = Math.floor(cy - reach); y <= cy + reach; y++) {
    for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
      if (x < 0 || y < 0 || x >= still.width || y >= still.height) continue
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy
      const r = Math.hypot(dx, dy) / radius
      if (r < from || r >= to) continue
      let turn = Math.atan2(dy, dx) - toward
      turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      if (Math.abs(turn) > Math.PI / 8) continue
      const i = (y * still.width + x) * 4
      sum += luminanceOf(still.data[i]!, still.data[i + 1]!, still.data[i + 2]!)
      n++
    }
  }
  return n ? sum / n : NaN
}

/** The darkest of the edge's rings, a part of the radius wide each, between
 *  0.8 and 1.06 of the radius (the drawn edge may sit a pixel either side). */
function darkestRing(still: Raster, cx: number, cy: number, radius: number, toward: number): number {
  const step = 0.03
  let darkest = Infinity
  for (let from = 0.8; from < 1.06; from += step) {
    const ring = ringMean(still, cx, cy, radius, from, from + step, toward)
    if (Number.isFinite(ring)) darkest = Math.min(darkest, ring)
  }
  return darkest
}

export function measureGlass(still: Raster, sample: SampleSeen, ground: number, peak: number): GlassMeasure {
  const cx = sample.spot.x, cy = sample.spot.y, radius = sample.spot.width / 2
  const body = mean(luminances(still, { x: cx - radius * 0.15, y: cy + radius * 0.2, width: radius * 0.3, height: radius * 0.3 }))
  // The bar lies a quarter of the radius above the middle (balls-entry.ts).
  const bar = mean(luminances(still, { x: cx - radius * 0.5, y: cy - radius * 0.25 - 1, width: radius, height: 2 }))
  return {
    body,
    rimShaded: darkestRing(still, cx, cy, radius, Math.PI / 4),
    rimLit: darkestRing(still, cx, cy, radius, -3 * Math.PI / 4),
    peak,
    bar,
    ground,
  }
}

/** What a glass measure fails on, in words; nothing when it reads as glass. */
export function glassProblems(glass: GlassMeasure): string[] {
  const problems: string[] = []
  if (!(glass.rimShaded <= glass.body - GLASS_RIM_STEP)) problems.push(`its shaded rim ${glass.rimShaded.toFixed(3)} is not ${GLASS_RIM_STEP} below its body ${glass.body.toFixed(3)}`)
  if (!(glass.rimShaded <= glass.ground - GLASS_RIM_STEP)) problems.push(`its shaded rim ${glass.rimShaded.toFixed(3)} is not ${GLASS_RIM_STEP} below the ground ${glass.ground.toFixed(3)}`)
  if (!(glass.rimLit <= glass.ground - GLASS_RIM_STEP / 2)) problems.push(`its lit rim ${glass.rimLit.toFixed(3)} is no line against the ground ${glass.ground.toFixed(3)}`)
  if (!(glass.peak > glass.ground)) problems.push(`its glint ${glass.peak.toFixed(3)} is no brighter than the ground ${glass.ground.toFixed(3)}`)
  if (!(glass.bar <= glass.body - 0.3)) problems.push(`the bar behind it (${glass.bar.toFixed(3)}) does not show through its body (${glass.body.toFixed(3)})`)
  return problems
}

/** What the measures of one still fail on, in words. */
export function stillProblems(open: BallsOpen, measures: readonly SampleMeasure[], glass: GlassMeasure | null): string[] {
  const problems: string[] = []
  const of = (name: string): SampleMeasure | undefined => measures.find(m => m.name === name)
  for (const name of HELD_TO_TINT) {
    const seen = open.samples.find(s => s.name === name), measure = of(name)
    const sample = SAMPLES.find(s => s.name === name)
    if (!seen || !measure || !sample) { problems.push(`${name} was not measured`); continue }
    const tint = tintLuminance(sample, seen.tint)
    if (Math.abs(measure.face - tint) > TINT_TOLERANCE) {
      problems.push(`${name} facing out ${measure.face.toFixed(3)} is not within ${TINT_TOLERANCE} of its ${seen.tint} (${tint.toFixed(3)})`)
    }
  }
  const leaf = of('leaf'), leafSample = SAMPLES.find(s => s.name === 'leaf')
  if (leaf && leafSample) {
    const is = tintLuminance(leafSample, LEAF_SHADES.is), not = tintLuminance(leafSample, LEAF_SHADES.not)
    if (!(Math.abs(leaf.face - is) < Math.abs(leaf.face - not))) problems.push(`the ${LEAF_SHADES.is} leaf (${leaf.face.toFixed(3)}) reads nearer ${LEAF_SHADES.not}`)
  }
  const sheet = of('sheet')
  if (sheet) {
    if (sheet.middle < SHEET_LIT.least || sheet.middle > SHEET_LIT.most) {
      problems.push(`the sheet's lit middle ${sheet.middle.toFixed(3)} is outside ${SHEET_LIT.least.toFixed(3)}..${SHEET_LIT.most}`)
    }
    if (sheet.middle < open.sheetFloor) problems.push(`the sheet's lit middle ${sheet.middle.toFixed(3)} is below its floor ${open.sheetFloor.toFixed(3)}`)
    if (sheet.warmth < SHEET_WARMTH.least) problems.push(`the sheet is grey: red over blue only ${sheet.warmth.toFixed(1)}`)
    if (sheet.warmth > SHEET_WARMTH.most) problems.push(`the sheet is yellow: red over blue ${sheet.warmth.toFixed(1)}`)
  }
  if (glass) for (const problem of glassProblems(glass)) problems.push(`glass: ${problem}`)
  return problems
}

interface Taken {
  readonly build: Build
  readonly device: Device
  readonly open: BallsOpen | null
  readonly problems: string[]
  readonly stills: { at: number; file: string; sheet: string; measures: SampleMeasure[]; glass: GlassMeasure | null }[]
  readonly pictures: Map<number, Raster>
  closeup: Raster | null
}

const isEvalProbe = (text: string): boolean => /unsafe-eval|evaluate a string as JavaScript/i.test(text)

/** A box of a raster, as a raster of its own. */
function crop(raster: Raster, box: Box): Raster {
  const cut = clampBox(raster, box)
  const out = blank(cut.width, cut.height)
  for (let y = 0; y < cut.height; y++) {
    const from = ((cut.y + y) * raster.width + cut.x) * 4
    out.data.set(raster.data.subarray(from, from + cut.width * 4), y * cut.width * 4)
  }
  return out
}

async function take(browser: Browser, base: string, build: Build, device: Device): Promise<Taken> {
  const problems: string[] = []
  const errors: string[] = []
  const blocked: string[] = []
  const stills: Taken['stills'] = []
  const pictures = new Map<number, Raster>()
  let open: BallsOpen | null = null
  let closeup: Raster | null = null
  const context = await browser.newContext({ viewport: { width: SHEET_VIEWPORT.width, height: SHEET_VIEWPORT.height }, deviceScaleFactor: 1 })
  try {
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
    const response = await page.goto(`${base}/${ballsPage(build)}?device=${device}`, { waitUntil: 'load' })
    const policy = response?.headers()['content-security-policy'] ?? null
    await page.waitForFunction('!!window.MaterialBalls', null, { timeout: 30_000 })
    open = await page.evaluate('window.MaterialBalls.ready') as BallsOpen

    if (open.build !== build) problems.push(`the page says it is the ${open.build} build`)
    if (open.device !== device) problems.push(`the page says it is the ${open.device} device`)
    if (build === 'eval' && (open.noEvalTables || !open.evalAllowed || policy)) problems.push('the eval page is not a plain evaluating Pixi')
    if (build === 'noeval' && (!open.noEvalTables || open.evalAllowed || !policy)) problems.push('the no-eval page is not what a host serves')
    if (open.floatColourBuffer !== (device !== 'no-float')) problems.push(`the device should ${device !== 'no-float' ? 'have' : 'not have'} the float colour buffer`)
    if ((device === 'plain' || device === 'low') && open.samples.some(sample => sample.path !== 'plain')) problems.push(`a preset took its full road on the ${device} column`)
    if (!open.ok) problems.push(`the sheet did not come up: ${open.reason ?? 'no reason given'}`)
    else {
      const ground = parseCssColor(open.ground)
      if (!ground) problems.push(`the ground ${open.ground} could not be read`)
      const groundRgb: [number, number, number] = ground ? [ground[0], ground[1], ground[2]] : [0, 0, 0]
      const groundLuminance = luminanceOf(groundRgb[0], groundRgb[1], groundRgb[2])
      for (const at of STILL_TIMES) {
        const dataUrl = await page.evaluate(`window.MaterialBalls.still(${JSON.stringify(at)})`) as string
        const bytes = pngFromDataUrl(dataUrl)
        const file = ballStill(build, device, at)
        writeFileSync(resolve(BALLS_OUT, file), bytes)
        const laid = flatten(decodePng(bytes), groundRgb)
        const measures = open.samples.map(sample => measureSample(laid, sample))
        const glassSeen = open.samples.find(sample => sample.name === 'glass')
        const glass = glassSeen ? measureGlass(laid, glassSeen, groundLuminance, measures.find(m => m.name === 'glass')!.peak) : null
        if (at === STILL_TIMES[0]) {
          for (const problem of stillProblems(open, measures, glass)) problems.push(problem)
          if (glassSeen) {
            const reach = glassSeen.spot.width * 0.75
            const piece = crop(laid, { x: glassSeen.spot.x - reach, y: glassSeen.spot.y - reach, width: reach * 2, height: reach * 2 })
            closeup = resize(piece, piece.width * 2, piece.height * 2)
            writeFileSync(resolve(BALLS_OUT, `glass-${build}-${device}.png`), encodePng(closeup))
          }
        }
        // The labelled copy: each sample named under it, with its road.
        const named: Raster = { width: laid.width, height: laid.height, data: new Uint8Array(laid.data) }
        for (const sample of open.samples) {
          const words = `${sample.name} ${sample.path}`
          const box = boxOf(sample)
          drawText(named, words, sample.spot.x - textWidth(words, 2) / 2, box.y + box.height + 28, 2)
        }
        const sheet = file.replace(/^balls-/, 'sheet-')
        writeFileSync(resolve(BALLS_OUT, sheet), encodePng(named))
        pictures.set(at, named)
        stills.push({ at, file, sheet, measures, glass })
      }
    }
    const violations = await page.evaluate('window.MaterialBalls.violations()') as string[]
    const own = violations.findIndex(refused => /:\s*eval$/.test(refused))
    const others = violations.filter((_, index) => index !== own)
    if (others.length) problems.push(`the page's policy refused the sheet ${others.length} time(s): ${others[0]}`)
  } catch (error) {
    problems.push(`the capture failed: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`)
  } finally {
    await context.close()
  }
  if (errors.length) problems.push(`the page reported ${errors.length} error(s): ${errors[0]}`)
  if (blocked.length) problems.push(`${blocked.length} request(s) tried to leave loopback: ${blocked[0]}`)
  return { build, device, open, problems, stills, pictures, closeup }
}

/** The runs asked for: every build on every device, or those `--only` names. */
function runsAsked(): { build: Build; device: Device }[] {
  const all = BUILDS.flatMap(build => DEVICES.map(device => ({ build, device })))
  const only = valueOf('only')
  if (!only) return all
  const wanted = new Set(only.split(','))
  return all.filter(run => wanted.has(`${run.build}:${run.device}`))
}

async function main(): Promise<void> {
  assertIgnored(BALLS_OUT)
  mkdirSync(BALLS_OUT, { recursive: true })
  if (!flag('no-build')) {
    const bytes = await writeBallBundles()
    console.log(`bundles: eval ${(bytes.eval / 1e6).toFixed(1)} MB, noeval ${(bytes.noeval / 1e6).toFixed(1)} MB`)
  }
  const served = await serveBundle(BALLS_BUNDLE, BALLS_PORT)
  let browser: Browser | null = null
  const runs: Taken[] = []
  try {
    browser = await chromium.launch({ headless: !flag('headed') })
    console.log(`chromium ${browser.version()} on ${served.url}\n`)
    for (const { build, device } of runsAsked()) runs.push(await take(browser, served.url, build, device))
  } finally {
    await browser?.close()
    await served.close()
  }
  const whole = runs.length === BUILDS.length * DEVICES.length

  // One contact sheet: a row for each build and time, a column for each device.
  const rows: SheetRow[] = BUILDS.flatMap(build => STILL_TIMES.map(at => ({
    label: `${build} t=${at}s`,
    cells: DEVICES.map(device => {
      const run = runs.find(r => r.build === build && r.device === device)
      const paper = run?.stills.find(s => s.at === at)?.measures.find(m => m.name === 'sheet')
      const floor = run?.open?.sheetFloor ?? 0
      return {
        picture: run?.pictures.get(at) ?? null,
        note: run?.problems.length ? run.problems[0] : paper ? `sheet ${paper.middle.toFixed(3)} (floor ${floor.toFixed(3)}) warm ${paper.warmth.toFixed(0)}` : undefined,
      }
    }),
  })))
  const sheetFile = whole ? 'material-balls-sheet.png' : 'material-balls-sheet-partial.png'
  writeFileSync(resolve(BALLS_OUT, sheetFile), encodePng(contactSheet(rows, {
    title: 'W1-02 material balls: daylight studio, stage.debug.frame',
    columns: DEVICES.map(device => DEVICE_LABEL[device]),
    frame: { width: 560, height: 350 },
  })))
  const glassFile = whole ? 'glass-closeup.png' : 'glass-closeup-partial.png'
  writeFileSync(resolve(BALLS_OUT, glassFile), encodePng(contactSheet(BUILDS.map(build => ({
    label: `${build} t=${STILL_TIMES[0]}s, twice its size`,
    cells: DEVICES.map(device => {
      const run = runs.find(r => r.build === build && r.device === device)
      const glass = run?.stills[0]?.glass
      return {
        picture: run?.closeup ?? null,
        note: glass ? `body ${glass.body.toFixed(2)} rim ${glass.rimShaded.toFixed(2)}/${glass.rimLit.toFixed(2)} glint ${glass.peak.toFixed(2)} ground ${glass.ground.toFixed(2)}` : undefined,
      }
    }),
  })), {
    title: 'W1-02 glass close up: rim shaded/lit, glint, the bar behind',
    columns: DEVICES.map(device => DEVICE_LABEL[device]),
    frame: { width: 600, height: 600 },
  })))

  const report = {
    takenAt: new Date().toISOString(),
    viewport: SHEET_VIEWPORT.name,
    runs: runs.map(run => ({
      build: run.build,
      device: run.device,
      ok: !!run.open?.ok && !run.problems.length,
      problems: run.problems,
      renderer: run.open?.renderer,
      support: run.open?.support,
      sheetFloor: run.open?.sheetFloor,
      stageMs: run.open?.stageMs,
      samples: run.open?.samples.map(sample => ({
        name: sample.name, preset: sample.preset, tint: sample.tint, path: sample.path, uses: sample.uses,
        materialMegabytes: sample.materialBytes / (1024 * 1024),
        shadowMegabytes: sample.shadowBytes / (1024 * 1024),
        materialMs: sample.materialMs,
        counts: staticCounts(sample.tally),
      })),
      stills: run.stills.map(still => ({ at: still.at, file: still.file, sheet: still.sheet, measures: still.measures, glass: still.glass })),
    })),
  }
  writeFileSync(resolve(BALLS_OUT, whole ? 'material-balls.json' : 'material-balls-partial.json'), `${JSON.stringify(report, null, 1)}\n`)

  for (const run of report.runs) {
    console.log(`${run.ok ? '  ok  ' : ' FAIL '} ${run.build.padEnd(6)} ${run.device.padEnd(8)} ${run.problems.join('; ')}`)
    for (const sample of run.samples ?? []) {
      const at0 = run.stills.find(s => s.at === STILL_TIMES[0])?.measures.find(m => m.name === sample.name)
      const at1 = run.stills.find(s => s.at === STILL_TIMES[STILL_TIMES.length - 1])?.measures.find(m => m.name === sample.name)
      const seen = SAMPLES.find(s => s.name === sample.name)
      const tint = seen ? tintLuminance(seen, sample.tint) : NaN
      console.log(
        `        ${sample.name.padEnd(8)} ${sample.path.padEnd(5)} uses [${sample.uses.join(',')}]`.padEnd(52)
        + ` tex ${sample.counts.textureMegabytes.toFixed(3)} MB (material ${sample.materialMegabytes.toFixed(3)})`
        + ` make ${sample.materialMs.toFixed(1)} ms`
        + (at0 && at1 ? `  face ${at0.face.toFixed(3)} (tint ${tint.toFixed(3)}) middle ${at0.middle.toFixed(3)} warm ${at0.warmth.toFixed(0)}  peak ${at0.peak.toFixed(2)}@(${at0.peakAt.x.toFixed(2)},${at0.peakAt.y.toFixed(2)}) -> (${at1.peakAt.x.toFixed(2)},${at1.peakAt.y.toFixed(2)})` : ''),
      )
    }
    const glass = run.stills[0]?.glass
    if (glass) console.log(`        glass: body ${glass.body.toFixed(3)} rim shaded ${glass.rimShaded.toFixed(3)} lit ${glass.rimLit.toFixed(3)} glint ${glass.peak.toFixed(3)} bar ${glass.bar.toFixed(3)} ground ${glass.ground.toFixed(3)}`)
  }
  const where = BALLS_OUT.replace(/\\/g, '/')
  console.log(`\nstills, labelled sheets, ${sheetFile} and ${glassFile} in ${where}`)
  console.log('make times are this machine\'s, headless: read them as relative only.')
  if (report.runs.some(run => !run.ok)) process.exitCode = 1
}

if (process.argv[1] && /[\\/]drive-balls\.ts$/.test(process.argv[1])) {
  main().catch(error => {
    console.error(error instanceof Error ? error.stack ?? error.message : error)
    process.exit(1)
  })
}
