// scripts/journal-harness/letters-and-shadows.ts
//
// WHAT V2'S CONTRAST LINE DOES NOT SAY, AND V5'S FOOT, measured on a still
// for milestone MS1's sheet (documentation/cigar-journal-master-plan.md 7.8).
// Pure: rasters and boxes in, numbers out. No browser, no file. Nothing here
// changes a frozen rubric line: these are readings set beside them.
//
// LETTERS. V2 measures contrast only, so a sheet written too small to read
// still passes it. `letters` reads, inside a box of writing, how many lines
// there are, their x-height (the band of each line where most of its ink
// lies), the distance from one line to the next, and the tallest letters from
// their tops to the baseline. Two sizes follow from those, by the look's own
// numbers (decor/look/journal-look.ts):
//
//   the sheet's hand   its size is its line pitch over `TYPE.hand.line`,
//                      exactly as the sheet sets it (scroll-type.ts:
//                      SHEET_HAND_SIZE = SHEET_LINE / TYPE.hand.line)
//   the header         its size is about its tallest letters over
//                      `TALL_LETTER_SHARE`: a serif's capitals and ascenders
//                      stand about seven tenths of its size
//
// and each is held to the look's own floors: nothing is written smaller than
// `SMALLEST_TEXT_REM`, and only text `LARGE_TEXT_REM` and up is large text,
// which may hold 3:1 where other text needs 4.5:1. A rem is the browser's
// 16 px.
//
// FOOT. V5 asks for "a contact shadow under every resting object". The
// stage's canvas is clear where nothing is drawn, and a shadow is drawn into
// it as a part-clear dark: so under an object's lowest opaque pixel, column by
// column, the still either darkens the ground it is laid over or leaves it as
// it was. `foot` says by how much, and of what colour the shadow is (V5's
// "no black shadow"). A foot that lands on another opaque object (a seal in
// its box) is not read: it is said to rest on something.
//
// INK. Where an artifact's own opaque pixels start and stop inside its box
// (`inkBox`): the box is the stage's reservation, the ink is what is seen.

import { contrastRatio, luminanceOf, luminances } from './measures.js'
import { clampBox, type Box, type Raster } from './raster.js'

/**
 * The look's numbers these readings are held by, copied from
 * `decor/look/journal-look.ts` as rubric.ts copies the plan's: only
 * scene-entry.ts may import journal source (bundle-journal.spec.ts, "the
 * carve moves files"). When the look changes one, change it here.
 */
export const LOOK = {
  /** `TYPE.hand.line`: the hand's line height, as a multiple of its size. */
  handLine: 1.95,
  /** `SMALLEST_TEXT_REM`: "Nothing is written smaller than this." */
  smallestTextRem: 0.8125,
  /** `LARGE_TEXT_REM`: text this size and up is large text. */
  largeTextRem: 1.5,
} as const

/** The browser's rem, in CSS pixels: the look sizes its type in rem. */
export const REM_PX = 16
/** The look's floor: nothing is written smaller. */
export const SMALLEST_TEXT_PX = LOOK.smallestTextRem * REM_PX
/** Text this size and up is large text. */
export const LARGE_TEXT_PX = LOOK.largeTextRem * REM_PX
/** A serif's capitals and ascenders, as a share of its size: about 0.7 (Source
 *  Serif 4's capitals are 0.67 of its size, Georgia's 0.69, their ascenders a
 *  little more). The header's size is read through it, so it is "about". */
export const TALL_LETTER_SHARE = 0.7

/** A row is a core row of its line when it holds at least this share of the
 *  line's fullest row: the x-height band, not the ascenders and descenders. */
const CORE_SHARE = 0.5
/** Two core runs are one line unless the rows between them fall under this
 *  share of the fullest row (the middle of an "o" dips; the air between two
 *  lines empties). */
const VALLEY_SHARE = 0.15
/** A line whose x-band is under this share of the box's fullest x-band is a
 *  rule or an ornament (the header's rule under its title), not writing. */
const RULE_SHARE = 0.4
/** Ink and ground closer than this, as a WCAG ratio, are not read: grain,
 *  shading, or writing too faint to measure (the dark scene's empty sheet,
 *  whose invitation stands 1.28 to 1.47 to 1 from its paper). */
const WRITING_AT_LEAST = 1.5

export interface LetterReading {
  /** Lines of writing found in the box. */
  readonly lines: number
  /** The median x-height, in still pixels; null with no line. */
  readonly xHeight: number | null
  /** The median distance between two lines' x-bands, in still pixels; null
   *  with fewer than two lines. */
  readonly pitch: number | null
  /** The tallest letters of any line, from their tops to the baseline, in
   *  still pixels; null with no line. */
  readonly tallest: number | null
  readonly polarity: 'dark-on-light' | 'light-on-dark'
}

/** Lines, x-height, pitch and the tallest letters of the writing in a box. */
export function letters(still: Raster, box: Box, inkShare = 0.02): LetterReading {
  const cut = clampBox(still, box)
  const none: LetterReading = { lines: 0, xHeight: null, pitch: null, tallest: null, polarity: 'dark-on-light' }
  if (!cut.width || !cut.height) return none
  const lum = luminances(still, cut)
  const ordered = Float64Array.from(lum).sort()
  const n = ordered.length
  const ground = ordered[Math.floor((n - 1) / 2)]!
  const tail = Math.max(1, Math.round(n * inkShare))
  let dark = 0, bright = 0
  for (let i = 0; i < tail; i++) { dark += ordered[i]!; bright += ordered[n - 1 - i]! }
  dark /= tail
  bright /= tail
  const darkOnLight = ground - dark >= bright - ground
  const ink = darkOnLight ? dark : bright
  const polarity = darkOnLight ? 'dark-on-light' : 'light-on-dark'
  // Grain, shading or the faintest writing: nothing to measure.
  if (contrastRatio(ink, ground) < WRITING_AT_LEAST) return { ...none, polarity }
  const mid = (ground + ink) / 2
  const inked = darkOnLight ? (l: number) => l < mid : (l: number) => l > mid

  const rows = new Array<number>(cut.height).fill(0)
  for (let y = 0; y < cut.height; y++) {
    let count = 0
    for (let x = 0; x < cut.width; x++) if (inked(lum[y * cut.width + x]!)) count++
    rows[y] = count
  }

  interface Line { top: number; first: number; last: number }
  const found: Line[] = []
  let y = 0
  while (y < rows.length) {
    if (!rows[y]) { y++; continue }
    const top = y
    while (y < rows.length && rows[y]) y++
    const band = rows.slice(top, y)
    const peak = Math.max(...band)
    const core = peak * CORE_SHARE, valley = peak * VALLEY_SHARE
    // The core runs of the band, joined where the rows between stay full.
    const runs: { first: number; last: number }[] = []
    for (let i = 0; i < band.length; i++) {
      if (band[i]! < core) continue
      let j = i
      while (j + 1 < band.length && band[j + 1]! >= core) j++
      const last = runs[runs.length - 1]
      if (last && Math.min(...band.slice(last.last + 1, i)) >= valley) last.last = j
      else runs.push({ first: i, last: j })
      i = j
    }
    runs.forEach((run, index) => {
      // A line's letters rise from the band's top, or from the low point
      // between it and the line above in the same band.
      let lineTop = 0
      if (index) {
        const from = runs[index - 1]!.last + 1
        const between = band.slice(from, run.first)
        lineTop = from + between.indexOf(Math.min(...between))
      }
      // A run one row tall is a rule or a flourish, not a line of letters.
      if (run.last > run.first) found.push({ top: top + lineTop, first: top + run.first, last: top + run.last })
    })
  }
  // A rule or an ornament under a line of letters is thinner than the
  // letters' own x-band: it is not a line of writing.
  const fullest = Math.max(0, ...found.map(line => line.last - line.first + 1))
  const writing = found.filter(line => line.last - line.first + 1 >= fullest * RULE_SHARE)
  if (!writing.length) return { ...none, polarity }

  const median = (values: number[]): number => {
    const sorted = [...values].sort((a, b) => a - b)
    const half = Math.floor(sorted.length / 2)
    return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2
  }
  const centres = writing.map(line => (line.first + line.last) / 2)
  const steps = centres.slice(1).map((centre, index) => centre - centres[index]!)
  return {
    lines: writing.length,
    xHeight: median(writing.map(line => line.last - line.first + 1)),
    pitch: steps.length ? median(steps) : null,
    tallest: Math.max(...writing.map(line => line.last - line.top + 1)),
    polarity,
  }
}

/** The sheet's hand, in CSS pixels: its line pitch over the look's line
 *  height for the hand. Null without a pitch. */
export const handSize = (reading: LetterReading, scale = 1): number | null =>
  reading.pitch === null ? null : reading.pitch / scale / LOOK.handLine

/** The header's size, about, in CSS pixels: its tallest letters over
 *  `TALL_LETTER_SHARE`. Null with no letters. */
export const headerSize = (reading: LetterReading, scale = 1): number | null =>
  reading.tallest === null ? null : reading.tallest / scale / TALL_LETTER_SHARE

/** Which contrast line text of this size is held to: large text 3:1 only at
 *  `LARGE_TEXT_PX` and up. Unknown size is held as body text. */
export const textClass = (sizePx: number | null): 'large' | 'body' =>
  sizePx !== null && sizePx >= LARGE_TEXT_PX ? 'large' : 'body'

export interface FootReading {
  /** The mean share by which the ground under the object's foot is darkened,
   *  0 (untouched) to 1 (black). */
  readonly drop: number
  /** How many pixels under the foot were read on open ground. */
  readonly read: number
  /** The share of the pixels under the foot that are another opaque object. */
  readonly onObject: number
  /** The shadow's own colour where it is drawn part-clear, as `#rrggbb`;
   *  null where nothing was drawn under the foot. */
  readonly tint: string | null
}

const hex = (value: number): string => Math.round(value).toString(16).padStart(2, '0')

/**
 * The ground under an object's foot. `raw` is the still as the hook gave it
 * (with its alpha), `seenStill` the same laid over its ground, `ground` the
 * ground alone. Under every column of the box that has an opaque pixel, the
 * pixels from `gap` below the lowest one, `reach` deep (by default a tenth of
 * the box's height, at least 3), are read. The outer tenth of the columns on
 * each side is left out: a foot is under the middle of a thing, not its tips.
 * Null when the box holds nothing opaque.
 */
export function foot(raw: Raster, seenStill: Raster, ground: Raster, box: Box, options: { reach?: number; gap?: number; opaqueAt?: number } = {}): FootReading | null {
  const cut = clampBox(raw, box)
  if (!cut.width || !cut.height) return null
  const opaqueAt = options.opaqueAt ?? 250
  const gap = options.gap ?? 2
  const reach = options.reach ?? Math.max(3, Math.round(cut.height / 10))
  const alpha = (x: number, y: number): number => raw.data[(y * raw.width + x) * 4 + 3]!
  const feet: { x: number; y: number }[] = []
  for (let x = cut.x; x < cut.x + cut.width; x++) {
    for (let y = cut.y + cut.height - 1; y >= cut.y; y--) {
      if (alpha(x, y) >= opaqueAt) { feet.push({ x, y }); break }
    }
  }
  if (!feet.length) return null
  const trim = Math.floor(feet.length / 10)
  const kept = feet.slice(trim, feet.length - trim)
  let drop = 0, read = 0, onObject = 0, total = 0
  let r = 0, g = 0, b = 0, tinted = 0
  for (const { x, y: lowest } of kept) {
    for (let y = lowest + gap; y < Math.min(raw.height, lowest + gap + reach); y++) {
      total++
      const i = (y * raw.width + x) * 4
      const a = raw.data[i + 3]!
      if (a >= opaqueAt) { onObject++; continue }
      const under = luminanceOf(ground.data[i]!, ground.data[i + 1]!, ground.data[i + 2]!)
      const seen = luminanceOf(seenStill.data[i]!, seenStill.data[i + 1]!, seenStill.data[i + 2]!)
      drop += under > 0 ? Math.max(0, 1 - seen / under) : 0
      read++
      if (a > 0) { r += raw.data[i]! * a; g += raw.data[i + 1]! * a; b += raw.data[i + 2]! * a; tinted += a }
    }
  }
  return {
    drop: read ? drop / read : 0,
    read,
    onObject: total ? onObject / total : 0,
    tint: tinted ? `#${hex(r / tinted)}${hex(g / tinted)}${hex(b / tinted)}` : null,
  }
}

/** A foot is read as casting a contact shadow when the ground under it is
 *  darkened by at least this share. MS1's reading, beside V5, not V5. */
export const SHADOW_SEEN_AT = 0.02

/** The box of an artifact's own opaque pixels inside its box; null when there
 *  are none. */
export function inkBox(raw: Raster, box: Box, opaqueAt = 200): Box | null {
  const cut = clampBox(raw, box)
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1
  for (let y = cut.y; y < cut.y + cut.height; y++) {
    for (let x = cut.x; x < cut.x + cut.width; x++) {
      if (raw.data[(y * raw.width + x) * 4 + 3]! < opaqueAt) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }
}
