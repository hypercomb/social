// scripts/journal-harness/rubric.ts
//
// THE RUBRIC AND THE BUDGETS, AS DATA. The lines judges score stills against
// (documentation/cigar-journal-master-plan.md 7.8) and the budgets (CT10,
// section 6). The plan is the authority for the words; this file is where
// the numbers live so the harness, the sheet and a judge read the same ones.
//
// FROZEN AT GATE G1 (2026-12-11). The thresholds were tuned once on the pilot
// stills and the budgets replaced once by the measured figures; both are
// frozen now. A later change is the Kit steward's, with its reason, and is
// never made to let a run pass. Each number below carries the figures it was
// frozen from. Where they were measured:
//
//   - `g1-before`: the whole journal as Stage 1B integrated it, every pilot
//     in, 32 captures (four fixtures, four viewports, two Pixi builds), on
//     the builder lane (SwiftShader software GL), 2026-12-11;
//   - the pilots' own final runs: the cigar's (W1-21, every vitola), the
//     seals' (W1-23), the pen's (W1-24), the header's (W1-25), the reach
//     pass's (W1-26), the desk's (W1-19), the lounge's (W1-20), the sheet's
//     (W1-22) and the scene seam's (W1-27).
//
// Texture memory and triangles are the same on any machine. Times are not:
// the builder lane's are relative, and the make and frame limits count only
// in the bench lane, which has not timed them yet.
//
// Three kinds of line. `measure`: this harness measures it and gives a
// verdict. `judge`: a visual judge decides on the stills. `bench`: the
// numbers count only in the Integrator's bench lane; a builder's run reports
// them against a baseline and never as a pass.

import type { FrameBudget, LegibleMeasure, LightMeasure, RelativeBudget, SmokeMeasure, StaticCounts } from './measures.js'

/** The plan's thresholds, kept as they were: on the pilot stills each one
 *  parts the room the plan asked for from the one it replaced, and moving
 *  one toward the measured figures would only make a line a pilot happens
 *  to clear today. */
export const THRESHOLDS = {
  /** V1: the default setting's frame. Measured at G1: median 0.849 to 0.890
   *  over the 32 captures (0.847 to 0.899 in the pilots' daylight runs),
   *  dark share 0.7% at most (3.6% in the reach pass's stills). Today's dim
   *  room, the "before" sheet: 0.004 with 93% dark. */
  light: { medianAtLeast: 0.55, darkShareAtMost: 0.08, darkUnder: 0.05 },
  /** V2: WCAG contrast, measured on the still. Measured at G1: the header's
   *  title 13.6 to 1 and date 10.2 to 1 (W1-25), the sheet's body 6.0 to
   *  7.3 to 1 (W1-22). WCAG's own lines, not the pilots'. */
  legible: { body: 4.5, large: 3 },
  /** V7: the luminance difference inside the plume's box. Measured at G1:
   *  0.045 to 0.047 over the 24 captures with smoke, 0.043 to 0.072 in the
   *  cigar's daylight runs; the header under the plume 3.45 to 4.96 to 1.
   *  The floor is kept although the default plume sits just above it: it
   *  is "the smoke is seen", and lowering it would pass a fainter plume. */
  smoke: { atLeast: 0.04, atMost: 0.18 },
  /** V12: in the bench lane at 1440x900, smoke running; the low tier at
   *  375x812. Not tunable on the builder lane: there, at G1, 6 to 20 fps,
   *  95th percentile 50 to 183 ms, first lit 1.7 to 5.1 s, all software GL. */
  frame: { medianFpsAtLeast: 55, p95FrameMsAtMost: 22, firstLitMsAtMost: 1500, lowTierFpsAtLeast: 30 },
  /** BENCH (plan 5.3): 95th-percentile frame time against the wave baseline. */
  bench: { p95WorseByAtMost: 1.1 },
} as const

export interface Budget {
  readonly textureMegabytes: number
  readonly triangles: number
  readonly makeMs: number
}

/**
 * CT10's budgets, frozen at G1 from the measured figures. A starting figure
 * every pilot came in under stands as it was: a budget is the ceiling for
 * whatever joins its class later (the ratings, the timepiece, the photo
 * frame, the sheaf, the stamp and four props join the default room in wave
 * 2, plan section 8), so it is not cut down to the size of the first few.
 * The one figure a pilot measured past rises to that figure:
 *
 *   - ANY ONE ARTIFACT. Textures 10 MB, raised from 8: the sheet (the
 *     scroll, W1-22) measures 9.83 MB, 9.50 where the float colour buffer is
 *     missing, a page at reading resolution. Every other artifact is far
 *     under: the pen 1.74 to 2.10 MB, each seal 0.75 MB, the header 0.14 MB.
 *     Triangles 20,000: the sheet 17,737, the pen 8,680, a seal 650.
 *   - THE CIGAR. 16 MB and 40,000 triangles stand: the robusto the room
 *     shows measures 8.45 MB and 35,440, the largest vitola (churchill)
 *     10.53 MB, the belicoso close up 36,208; the cigar before the pilot was
 *     27.33 MB and 65,952.
 *   - THE WHOLE DEFAULT SCENE. 48 MB and 150,000 triangles stand: 26.53 MB
 *     and 67,059 with every pilot in (25.83 MB on the fallback lighting).
 *
 * Make times stand as the plan set them, for the bench machine. The builder
 * lane's, relative only: the cigar's median make 119 ms (its first make up
 * to 245 ms), the sheet's 341 ms, the pen's 92 ms, a seal's 44 to 55 ms, the
 * header's 12 ms; the whole scene 617 to 1,079 ms. The scene's make time is
 * "within the 1.5 s first frame", so it carries V12's first-lit limit.
 */
export const BUDGETS = {
  artifact: { textureMegabytes: 10, triangles: 20_000, makeMs: 120 },
  cigar: { textureMegabytes: 16, triangles: 40_000, makeMs: 250 },
  scene: { textureMegabytes: 48, triangles: 150_000, makeMs: THRESHOLDS.frame.firstLitMsAtMost },
} as const satisfies Record<string, Budget>

/** The word of the one artifact with a budget of its own. */
export const CIGAR = 'cigar'

export type Verdict = 'pass' | 'fail'
export type LineBy = 'measure' | 'judge' | 'bench'

export interface RubricLine {
  readonly id: string
  readonly name: string
  readonly passesWhen: string
  readonly by: LineBy
}

export const RUBRIC: readonly RubricLine[] = [
  { id: 'V1', name: 'Light', by: 'measure', passesWhen: 'Median frame luminance at least 0.55 in the default setting; no more than 8% of pixels below 0.05.' },
  { id: 'V2', name: 'Legible', by: 'measure', passesWhen: 'Body text at least 4.5:1 and large text 3:1, measured on the still.' },
  { id: 'V3', name: 'Palette', by: 'judge', passesWhen: 'No colour literal outside the look file; no off-palette colour seen.' },
  { id: 'V4', name: 'Material truth', by: 'judge', passesWhen: 'Each material reads as what it is at normal size, on both Pixi builds.' },
  { id: 'V5', name: 'Light and shadow', by: 'judge', passesWhen: 'One key direction; a contact shadow under every resting object; no black shadow.' },
  { id: 'V6', name: 'Composition', by: 'judge', passesWhen: 'Header centred, cigar immediately to its left; header, cigar and sheet in the central 60%; nothing clipped at any of the four viewports.' },
  { id: 'V7', name: 'Smoke', by: 'measure', passesWhen: 'Inside the plume\'s box the smoke-on and smoke-off stills differ in luminance by 0.04 to 0.18; the header under the plume stays at 3:1; no body text under the plume.' },
  { id: 'V8', name: 'Clear to use', by: 'judge', passesWhen: 'Every draggable shows it at rest; hover and press show within 130 ms; drop targets light.' },
  { id: 'V9', name: 'Depth', by: 'judge', passesWhen: 'One press in, one press back to the same view; two levels at most.' },
  { id: 'V10', name: 'Words', by: 'judge', passesWhen: 'Nothing silently cut; the longest locale fits.' },
  { id: 'V11', name: 'Reach', by: 'judge', passesWhen: 'Complete by keyboard alone and by touch alone; reduced motion honoured; 375 wide complete.' },
  { id: 'V12', name: 'Frame budget', by: 'bench', passesWhen: 'Bench lane, 1440x900: median 55 fps or better, 95th percentile 22 ms or less with smoke, first lit frame within 1.5 s warm; the low tier holds 30 at 375x812.' },
]

const verdict = (ok: boolean): Verdict => (ok ? 'pass' : 'fail')

/** V1. Stated for the default setting; the dark scene of today fails it, which
 *  is what the "before" sheet records. */
export const judgeLight = (m: LightMeasure): Verdict =>
  verdict(m.median >= THRESHOLDS.light.medianAtLeast && m.darkShare <= THRESHOLDS.light.darkShareAtMost)

/** V2, for body text or for large text. */
export const judgeLegible = (m: LegibleMeasure, size: 'body' | 'large' = 'body'): Verdict =>
  verdict(m.ratio >= THRESHOLDS.legible[size])

/** V7's measured half: the difference inside the plume's box. The header's
 *  contrast under the plume and "no body text under it" stay with the judge
 *  until the header is drawn in the 3D pass. */
export const judgeSmoke = (m: SmokeMeasure): Verdict =>
  verdict(m.mean >= THRESHOLDS.smoke.atLeast && m.mean <= THRESHOLDS.smoke.atMost)

/** V12 against its absolute limits. Only the bench lane may call a run on
 *  this; a builder's harness run reports its frame times as ratios to a
 *  baseline (measures.ts `relativeBudget`) and calls nothing on them. */
export const judgeFrame = (m: FrameBudget): Verdict =>
  verdict(
    m.medianFps >= THRESHOLDS.frame.medianFpsAtLeast
    && m.p95FrameMs <= THRESHOLDS.frame.p95FrameMsAtMost
    && m.firstLitMs !== null && m.firstLitMs <= THRESHOLDS.frame.firstLitMsAtMost,
  )

/** BENCH: no more than 10% worse than the baseline taken in the same place.
 *  For the Integrator's bench lane only (plan 5.3): the driver never calls
 *  it, since a builder's few dozen frames on software GL move the 95th
 *  percentile by more than the tenth this allows between two runs of the
 *  same code. */
export const judgeBench = (m: RelativeBudget): Verdict =>
  verdict(m.p95FrameMs <= THRESHOLDS.bench.p95WorseByAtMost)

export interface BudgetVerdict {
  readonly name: string
  readonly verdict: Verdict
  /** Which figures are over, in words. */
  readonly over: readonly string[]
}

/** One artifact (or the whole scene) against its budget. `makeMs` counts only
 *  where it was measured on the bench machine; pass `timed: false` elsewhere. */
export function judgeBudget(counts: StaticCounts, budget: Budget, timed = false): BudgetVerdict {
  const over: string[] = []
  if (counts.textureMegabytes > budget.textureMegabytes) over.push(`textures ${counts.textureMegabytes.toFixed(1)} MB over ${budget.textureMegabytes}`)
  if (counts.triangles > budget.triangles) over.push(`triangles ${counts.triangles} over ${budget.triangles}`)
  if (timed && counts.makeMs > budget.makeMs) over.push(`make ${counts.makeMs.toFixed(0)} ms over ${budget.makeMs}`)
  return { name: counts.name, verdict: verdict(!over.length), over }
}

/** The budget an artifact is held to, by its word. */
export const budgetFor = (word: string): Budget =>
  word === 'scene' ? BUDGETS.scene : word === CIGAR ? BUDGETS.cigar : BUDGETS.artifact
