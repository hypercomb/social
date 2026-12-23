// scripts/journal-harness/composition.ts
//
// V6, AND THE TWO HALVES OF V7 THAT ARE NOT THE PLUME'S OWN DIFFERENCE,
// measured on a capture (milestone MS1; documentation/cigar-journal-master-plan.md
// 7.8). Pure: a capture's boxes, and a still where a contrast is read, in;
// numbers and a verdict out. No browser, no file.
//
// V6 Composition. "The header is centred. The cigar sits immediately to its
// left. Header, cigar and sheet lie in the central 60%. Nothing is clipped at
// any of the four viewports." Read off where the stage draws each artifact
// (`Boxes.artifacts`: its spot, its extent's shape), by the same reading the
// daylight desk's own capture kit took it (W1-19):
//
//   centred     the header's middle within 2% of the width of the surface's
//   beside      the cigar's middle lies left of the header's left edge, its
//               right edge comes no further than 6% of the width short of
//               that edge and runs no more than 5% under it, and it stands
//               level with the header (their boxes share some height)
//   central     the header and the sheet each lie wholly inside the middle
//               60% of the width; the cigar beside the header is exempt
//               (D-39, jwize 2026-12-11: "Exempt the header cigar") and is
//               held only to "beside" and "clipped"
//   clipped     no artifact's box leaves the surface
//
// A box is the artifact's extent, not its ink: a cigar's box is a little
// larger than the cigar, so "beside" and "clipped" are read generously by
// what is drawn and strictly by what the stage reserves. The words of the
// three artifacts are the journal's trait words, handed in (`COMPOSED`).
//
// V7's other halves. "The header under the plume stays at 3:1. No body text
// lies under the plume." The plume's box is the one the smoke-on and
// smoke-off stills differ in (measures.ts `changedBox`); the header's
// contrast is read on the smoke-on still where its box and the plume's meet,
// and the sheet's page (where body text goes) must not meet the plume at all.

import { legible, type LegibleMeasure } from './measures.js'
import { clampBox, scaleBox, type Box, type Raster } from './raster.js'
import type { Verdict } from './rubric.js'
import type { Boxes, CssBox } from './wire.js'

/** The readings V6 is held to, as fractions of the surface's width. */
export const COMPOSITION = {
  centredWithin: 0.02,
  /** The share of the width, about its middle, that is "central". */
  central: 0.6,
  /** How far short of the header's left edge the cigar may stop. */
  besideGapAtMost: 0.06,
  /** How far under the header's left edge the cigar may run. */
  besideOverlapAtMost: 0.05,
  /** A box this many CSS pixels over an edge is not counted as clipped. */
  slack: 0.5,
} as const

/** The header's contrast under the plume: WCAG's line for large text. */
export const HEADER_UNDER_PLUME_AT_LEAST = 3

/** Which artifacts are the header, the cigar beside it and the sheet: the
 *  journal's trait words. */
export interface Composed {
  readonly header: string
  readonly beside: string
  readonly sheet: string
}

export const COMPOSED: Composed = { header: 'header', beside: 'cigar', sheet: 'scroll' }

export interface CompositionMeasure {
  /** (header's middle - surface's middle) / width; null with no header. */
  readonly headerOffset: number | null
  /** (header's left edge - cigar's right edge) / width; below zero, the
   *  cigar runs under the header. Null without both. */
  readonly besideGap: number | null
  /** The cigar's middle is left of the header's left edge. */
  readonly besideLeft: boolean | null
  /** The cigar's box and the header's share some height. */
  readonly besideLevel: boolean | null
  /** Each of header and sheet: wholly inside the central share (the cigar
   *  beside the header is exempt, D-39). */
  readonly central: Readonly<Record<string, boolean>>
  /** Artifacts whose box leaves the surface. */
  readonly clipped: readonly string[]
  /** Of header, cigar and sheet, the ones the capture has no box for. */
  readonly missing: readonly string[]
  readonly verdict: Verdict
  /** Each reason it failed, in words. */
  readonly why: readonly string[]
}

const right = (box: CssBox): number => box.x + box.width
const bottom = (box: CssBox): number => box.y + box.height
const middleX = (box: CssBox): number => box.x + box.width / 2

/** V6 on a capture's boxes. */
export function composition(boxes: Boxes, composed: Composed = COMPOSED): CompositionMeasure {
  const { width, height } = boxes.surface
  const header = boxes.artifacts[composed.header]
  const beside = boxes.artifacts[composed.beside]
  const sheet = boxes.artifacts[composed.sheet]
  const missing = [composed.header, composed.beside, composed.sheet].filter(name => !boxes.artifacts[name])
  const why: string[] = []
  if (missing.length) why.push(`no box for ${missing.join(', ')}`)

  const headerOffset = header && width ? (middleX(header) - width / 2) / width : null
  if (headerOffset !== null && Math.abs(headerOffset) > COMPOSITION.centredWithin) {
    why.push(`header off centre by ${(headerOffset * 100).toFixed(1)}%`)
  }

  let besideGap: number | null = null, besideLeft: boolean | null = null, besideLevel: boolean | null = null
  if (header && beside && width) {
    besideGap = (header.x - right(beside)) / width
    besideLeft = middleX(beside) < header.x
    besideLevel = beside.y < bottom(header) && header.y < bottom(beside)
    if (!besideLeft) why.push('cigar not left of the header')
    else if (besideGap > COMPOSITION.besideGapAtMost) why.push(`cigar ${(besideGap * 100).toFixed(1)}% short of the header`)
    else if (besideGap < -COMPOSITION.besideOverlapAtMost) why.push(`cigar runs ${(-besideGap * 100).toFixed(1)}% under the header`)
    if (!besideLevel) why.push('cigar not level with the header')
  }

  const from = (width * (1 - COMPOSITION.central)) / 2, to = width - from
  const central: Record<string, boolean> = {}
  for (const name of [composed.header, composed.sheet]) {
    const box = boxes.artifacts[name]
    if (!box) continue
    central[name] = box.x >= from - COMPOSITION.slack && right(box) <= to + COMPOSITION.slack
  }
  const outside = Object.entries(central).filter(([, inside]) => !inside).map(([name]) => name)
  if (outside.length) why.push(`outside the central ${Math.round(COMPOSITION.central * 100)}%: ${outside.join(', ')}`)

  const clipped = Object.entries(boxes.artifacts)
    .filter(([, box]) => box.x < -COMPOSITION.slack || box.y < -COMPOSITION.slack
      || right(box) > width + COMPOSITION.slack || bottom(box) > height + COMPOSITION.slack)
    .map(([name]) => name)
  if (clipped.length) why.push(`clipped: ${clipped.join(', ')}`)

  return { headerOffset, besideGap, besideLeft, besideLevel, central, clipped, missing, verdict: why.length ? 'fail' : 'pass', why }
}

/** Two boxes' common part; null when they do not meet. */
export function meet(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y)
  const x1 = Math.min(a.x + a.width, b.x + b.width), y1 = Math.min(a.y + a.height, b.y + b.height)
  return x1 > x && y1 > y ? { x, y, width: x1 - x, height: y1 - y } : null
}

export interface PlumeReading {
  /** The header's contrast on the smoke-on still where it and the plume
   *  meet; null when they do not (the plume does not cross the header). */
  readonly headerUnder: (LegibleMeasure & { readonly verdict: Verdict; readonly box: Box }) | null
  /** The plume meets the sheet's page, where body text goes. */
  readonly bodyUnder: boolean
  /** The plume crosses the header at all. */
  readonly crossesHeader: boolean
  readonly verdict: Verdict
  readonly why: readonly string[]
}

/**
 * V7's other halves, on the smoke-on still as seen (laid over its ground), its
 * plume box (still pixels) and the capture's boxes (CSS pixels).
 */
export function underPlume(seenStill: Raster, plume: Box, boxes: Boxes, composed: Composed = COMPOSED): PlumeReading {
  const why: string[] = []
  const header = boxes.artifacts[composed.header]
  const under = header ? meet(clampBox(seenStill, scaleBox(header, boxes.scale)), plume) : null
  let headerUnder: PlumeReading['headerUnder'] = null
  if (under) {
    const box = clampBox(seenStill, under)
    if (box.width && box.height) {
      const text = legible(seenStill, box)
      const verdict: Verdict = text.ratio >= HEADER_UNDER_PLUME_AT_LEAST ? 'pass' : 'fail'
      if (verdict === 'fail') why.push(`header under the plume ${text.ratio.toFixed(2)}:1`)
      headerUnder = { ...text, verdict, box }
    }
  }
  const page = boxes.pages[composed.sheet]
  const bodyUnder = !!(page && meet(scaleBox(page, boxes.scale), plume))
  if (bodyUnder) why.push('body text under the plume')
  return { headerUnder, bodyUnder, crossesHeader: !!headerUnder, verdict: why.length ? 'fail' : 'pass', why }
}
