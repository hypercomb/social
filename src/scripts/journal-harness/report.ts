// scripts/journal-harness/report.ts
//
// WHAT A RUN LEAVES BEHIND, and the sheets made from it.
//
// A run of the driver writes, under `/.tmp/journal-harness/<label>/`:
//
//   report.json                              what was captured and measured
//   <fixture>/<viewport>-<build>.png         the eight stills of a fixture,
//                                            byte for byte as the hook gave them
//   <fixture>/<viewport>-<build>.smoke-off.png   the same frame with the smoke
//                                            out of sight, where there is smoke
//   <fixture>.sheet.png                      the run's own contact sheet
//
// and a comparison of runs writes `/.tmp/journal-harness/sheets/<a>-vs-<b>/`.
// A run is written beside its label first and moved under it when it is
// whole (run-folder.ts).
//
// A still on disk is the canvas alone, clear where nothing is drawn. It is
// laid over the scene's ground (ground.ts) whenever it is measured or shown.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { contactSheet, type SheetCell, type SheetRow } from './contact-sheet.js'
import { ALL_FIXTURES, BUILDS, VIEWPORTS, type Build } from './fixtures.js'
import { paintGround } from './ground.js'
import {
  changedBox, legible, light, sceneCounts, smoke, staticCounts,
  type FrameBudget, type LegibleMeasure, type LightMeasure, type RelativeBudget, type SmokeMeasure, type StaticCounts,
} from './measures.js'
import { OUT, assertIgnored, labelDir } from './paths.js'
import { decodePng, encodePng } from './png.js'
import { clampBox, coverage, flatten, opaque, scaleBox, type Box, type Raster } from './raster.js'
import {
  BUDGETS, THRESHOLDS, budgetFor, judgeBudget, judgeLegible, judgeLight, judgeSmoke,
  type BudgetVerdict, type Verdict,
} from './rubric.js'
import { REPORT_FILE } from './run-folder.js'
import type { ArtifactTally, Boxes, OpenResult } from './wire.js'

export interface CaptureMeasures {
  /** The share of the still that is drawn on at all. */
  readonly coverage: number
  /** The ground was painted exactly as the browser paints it, or the still
   *  is opaque and no ground shows. */
  readonly groundExact: boolean
  readonly light: LightMeasure & { readonly verdict: Verdict }
  /** V2 on each artifact that is written on, inside its page. */
  readonly legible: Readonly<Record<string, LegibleMeasure & { readonly verdict: Verdict; readonly box: Box }>>
  /** V7, where the scene has smoke; the box is the one the smoke changes. */
  readonly smoke: (SmokeMeasure & { readonly verdict: Verdict; readonly box: Box }) | null
}

export interface CaptureCounts {
  readonly artifacts: readonly (StaticCounts & { readonly budget: BudgetVerdict })[]
  readonly scene: StaticCounts & { readonly budget: BudgetVerdict }
}

export interface CaptureRecord {
  readonly fixture: string
  readonly viewport: string
  readonly build: Build
  /** The scene came up, on the Pixi it should be on, and a still was taken. */
  readonly ok: boolean
  /** Everything that was wrong with this capture, in words. */
  readonly problems: readonly string[]
  /** The still, relative to the run's folder; null when none was taken. */
  readonly still: string | null
  /** The same frame with the scene's smoke out of sight; null when the scene
   *  has no smoke (nothing was hidden) or no still was taken. */
  readonly smokeOff: string | null
  /** How many nodes the smoke-off still left out: the ones the scene itself
   *  counts as smoke (`open.smokeIs` says the rule), and no others. 0: the
   *  scene has none. Null when no still was taken. */
  readonly smokeHidden: number | null
  /** Taken through `stage.debug.frame`: the only way a still is taken. False
   *  with a still only in a run from before the hook landed, whose still was
   *  read off the running canvas (marked `provisional` wherever it is shown). */
  readonly hook: boolean
  readonly at: number | null
  /** The content security policy the page was served under, if any. */
  readonly policy: string | null
  readonly open: OpenResult | null
  readonly boxes: Boxes | null
  readonly measures: CaptureMeasures | null
  readonly counts: CaptureCounts | null
  /** V12's numbers as this run saw them. Never a pass: see `lane`. */
  readonly frame: FrameBudget | null
  /**
   * Against the same capture of the baseline run, when one was named: ratios
   * and the frame counts they rest on. It carries no verdict. BENCH is passed
   * or failed only in the Integrator's bench lane (plan 5.3); here two runs
   * of the same code differ by more than its tenth.
   */
  readonly relative: RelativeBudget | null
  readonly errors: readonly string[]
  /** Requests that tried to leave 127.0.0.1, all refused. */
  readonly blocked: readonly string[]
  /** What the page's content security policy refused, the harness's own one
   *  question about eval included (wire.ts). */
  readonly violations: readonly string[]
}

export interface RunReport {
  readonly label: string
  readonly takenAt: string
  /** Scene time of every still, in seconds. */
  readonly at: number
  /**
   * Where the numbers were taken. `builder`: a headless browser on a shared
   * machine; frame times and make times are good only against a baseline
   * taken back to back in the same run of work. Only the Integrator's bench
   * lane produces figures V12 and BENCH may be passed on.
   */
  readonly lane: 'builder'
  readonly baseline: string | null
  readonly browser: string
  readonly renderer: string
  /** Every still came through the hook. */
  readonly hook: boolean
  readonly captures: readonly CaptureRecord[]
}

export const reportPath = (label: string): string => resolve(labelDir(label), REPORT_FILE)

export function readReport(label: string): RunReport {
  const path = reportPath(label)
  if (!existsSync(path)) throw new Error(`journal-harness: no run is labelled "${label}" (${path})`)
  return JSON.parse(readFileSync(path, 'utf8')) as RunReport
}

/** A still as it is seen: decoded and laid over the ground the page reported. */
export function seen(still: Raster, boxes: Boxes | null): { picture: Raster; exact: boolean } {
  const ground = paintGround(boxes?.ground ?? { color: '', image: 'none' }, still.width, still.height)
  return { picture: flatten(still, ground.raster), exact: ground.exact }
}

/**
 * Every measure a still gives: V1 on the whole frame, V2 inside each page,
 * and V7 where a smoke-off still of the same frame came with it. Pure.
 *
 * A page is where an artifact says it is written on, inside its own margins
 * (`stage.page`), so its box is measured as it stands: the first line sits at
 * its top edge and would be lost to any drawing-in.
 */
export function measured(still: Raster, smokeOff: Raster | null, boxes: Boxes): CaptureMeasures {
  const { picture, exact } = seen(still, boxes)
  const lit = light(picture, THRESHOLDS.light.darkUnder)
  const legibleIn: Record<string, LegibleMeasure & { verdict: Verdict; box: Box }> = {}
  for (const [name, page] of Object.entries(boxes.pages)) {
    const box = clampBox(picture, scaleBox(page, boxes.scale))
    if (!box.width || !box.height) continue
    const text = legible(picture, box)
    legibleIn[name] = { ...text, verdict: judgeLegible(text), box }
  }
  let plume: CaptureMeasures['smoke'] = null
  if (smokeOff) {
    const without = seen(smokeOff, boxes).picture
    const box = changedBox(picture, without)
    if (box) {
      const changed = smoke(picture, without, box)
      plume = { ...changed, verdict: judgeSmoke(changed), box }
    }
  }
  return {
    coverage: coverage(still),
    // A still with nothing clear in it hides its ground: any ground is exact.
    groundExact: exact || opaque(still),
    light: { ...lit, verdict: judgeLight(lit) },
    legible: legibleIn,
    smoke: plume,
  }
}

/** Each artifact, and the whole scene, against its budget. Make time is not
 *  judged here: it counts only on the bench machine. */
export function counted(tallies: readonly ArtifactTally[]): CaptureCounts {
  const scene = sceneCounts(tallies)
  return {
    artifacts: tallies.map(tally => {
      const counts = staticCounts(tally)
      return { ...counts, budget: judgeBudget(counts, budgetFor(tally.name)) }
    }),
    scene: { ...scene, budget: judgeBudget(scene, BUDGETS.scene) },
  }
}

const pct = (share: number): string => `${Math.round(share * 100)}%`

/** One line under a still on the sheet. */
export function noteFor(record: CaptureRecord | undefined): string {
  if (!record) return 'not captured'
  if (!record.ok || !record.measures) return record.problems[0] ?? 'failed'
  const m = record.measures
  // First, so it is never the part a narrow frame cuts.
  const parts = record.hook ? [] : ['provisional']
  parts.push(`L ${m.light.median.toFixed(3)}`, `dark ${pct(m.light.darkShare)}`)
  const text = Object.values(m.legible)[0]
  if (text) parts.push(`text ${text.ratio.toFixed(1)}:1`)
  if (m.smoke) parts.push(`smoke ${m.smoke.mean.toFixed(3)}`)
  return parts.join('  ')
}

function cellFor(dir: string, record: CaptureRecord | undefined): SheetCell {
  const note = noteFor(record)
  if (!record?.still) return { picture: null, note }
  const path = resolve(dir, record.still)
  if (!existsSync(path)) return { picture: null, note: 'still not on disk' }
  return { picture: seen(decodePng(new Uint8Array(readFileSync(path))), record.boxes).picture, note }
}

/**
 * The contact sheet of one fixture across runs: a row for each viewport on
 * each build, a column for each run. Two runs are before and after.
 *
 * A row is there when any of the runs tried that still, so a run of one
 * viewport makes a short sheet, and a still one run has and the other lacks
 * shows as missing beside it.
 *
 * `dirOf` says where a run's stills are: under its label, unless the run is
 * still being taken beside it.
 */
export function sheetOf(fixture: string, reports: readonly RunReport[], dirOf: (label: string) => string = labelDir): Raster {
  const rows: SheetRow[] = []
  for (const viewport of VIEWPORTS) {
    for (const build of BUILDS) {
      const records = reports.map(report =>
        report.captures.find(c => c.fixture === fixture && c.viewport === viewport.name && c.build === build))
      if (!records.some(Boolean)) continue
      rows.push({
        label: `${viewport.name}  ${build}`,
        cells: records.map((record, column) => cellFor(dirOf(reports[column]!.label), record)),
      })
    }
  }
  const says = ALL_FIXTURES.find(f => f.name === fixture)?.says ?? ''
  return contactSheet(rows, {
    title: `${fixture}: ${says}`,
    columns: reports.map(report => `${report.label} (at ${report.at}s${report.hook ? '' : ', provisional'})`),
  })
}

const fixturesIn = (reports: readonly RunReport[]): string[] =>
  ALL_FIXTURES.map(f => f.name).filter(name => reports.some(report => report.captures.some(c => c.fixture === name)))

/** A run's own sheets, one for each fixture it captured, beside its stills:
 *  in `dir`, the folder the run is in (under its label once it has landed).
 *  Answers the sheets' file names. */
export function writeRunSheets(report: RunReport, dir: string = labelDir(report.label)): string[] {
  assertIgnored(dir)
  return fixturesIn([report]).map(fixture => {
    const name = `${fixture}.sheet.png`
    writeFileSync(resolve(dir, name), encodePng(sheetOf(fixture, [report], () => dir)))
    return name
  })
}

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Runs side by side: one sheet a fixture, and a page that lists them. */
export function writeComparison(labels: readonly string[]): { dir: string; sheets: string[] } {
  const reports = labels.map(readReport)
  const dir = resolve(OUT, 'sheets', labels.join('-vs-'))
  assertIgnored(dir)
  mkdirSync(dir, { recursive: true })
  const fixtures = fixturesIn(reports)
  const sheets = fixtures.map(fixture => {
    const path = resolve(dir, `${fixture}.png`)
    writeFileSync(path, encodePng(sheetOf(fixture, reports)))
    return path
  })
  const rows = (fixture: string): string => VIEWPORTS.flatMap(viewport => BUILDS.map(build => {
    const cells = reports.map(report => {
      const record = report.captures.find(c => c.fixture === fixture && c.viewport === viewport.name && c.build === build)
      return `<td>${escapeHtml(noteFor(record))}</td>`
    }).join('')
    return `<tr><th>${viewport.name} ${build}</th>${cells}</tr>`
  })).join('\n')
  const html = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<title>journal harness: ${escapeHtml(labels.join(' vs '))}</title>`,
    '<style>body{font:14px/1.4 system-ui,sans-serif;margin:1.5rem;background:#e8e8e8;color:#1c1c1c}img{max-width:100%;display:block;margin:.5rem 0 2rem}table{border-collapse:collapse;margin:.5rem 0}td,th{border:1px solid #999;padding:.2rem .5rem;text-align:left;font-weight:normal}th{font-weight:600}</style>',
    '</head><body>',
    `<h1>${escapeHtml(labels.join(' vs '))}</h1>`,
    `<p>${reports.map(report => `${escapeHtml(report.label)}: taken ${escapeHtml(report.takenAt)}, at ${report.at}s, ${report.hook ? 'stills through the capture hook' : 'PROVISIONAL stills (no capture hook)'}, ${escapeHtml(report.renderer)}`).join('<br>')}</p>`,
    ...fixtures.map(fixture => [
      `<h2>${escapeHtml(fixture)}</h2>`,
      `<table><tr><th></th>${reports.map(report => `<th>${escapeHtml(report.label)}</th>`).join('')}</tr>\n${rows(fixture)}</table>`,
      `<img src="${fixture}.png" alt="${escapeHtml(fixture)}: ${escapeHtml(labels.join(' beside '))}">`,
    ].join('\n')),
    '</body></html>',
    '',
  ].join('\n')
  writeFileSync(resolve(dir, 'index.html'), html)
  return { dir, sheets }
}
