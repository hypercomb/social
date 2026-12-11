// revolucionstyle.com/decor/scene/writing/writing-lines.ts
//
// THE LINES THE BOX SHOWS. Pure: no page, no library. Where the text goes,
// line by line and page by page, and where in it a point or a caret falls.
//
// An artifact that is written on says how it sets its words: the page it
// states may carry `typeset` (the scroll's does: artifacts/scroll/
// scroll-type.ts), and then the box shows exactly the lines the artifact will
// paint, scaled to the screen. A page that does not is set here, by the same
// engine (kit/text-layout.ts), in the look's hand at the box's own size.
// Either way the lines come from the one engine, and a word is never left
// off: what does not fit one page goes on to the next.

import { layoutText, type TextDirection, type TextMeasurer } from '../../kit/text-layout.js'
import { LOOK, TYPE, TYPE_FAMILY } from '../../look/journal-look.js'

/** A run of one line in one ink. */
export interface WritingRun {
  readonly start: number
  readonly end: number
  readonly ink: string
}

/** One line, on its page, in the lengths of whoever set it. */
export interface WritingLine {
  readonly start: number
  readonly end: number
  readonly text: string
  readonly page: number
  readonly row: number
  readonly inset: number
  readonly width: number
  readonly direction: TextDirection
  readonly runs: readonly WritingRun[]
}

/** The words set for the box: the shape the scroll's `typeset` answers. */
export interface WritingTypeset {
  readonly text: string
  readonly invitation: boolean
  readonly measure: number
  readonly line: number
  readonly size: number
  readonly tracking: number
  readonly family: string
  readonly italic: boolean
  readonly weight: number
  readonly perPage: number
  readonly pages: number
  readonly lines: readonly WritingLine[]
  width(run: string): number
}

/** The page an artifact states, with the way it sets its words where it
 *  has one, and the way to turn to a page of them. */
export interface WritingPage {
  readonly lines: number
  readonly spacing: number
  typeset?(words: string, invitation?: string): WritingTypeset
  show?(page: number): void
}

const SEGMENTER = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined
/** The text as the letters a reader sees. */
export function writingClusters(text: string): string[] {
  if (SEGMENTER) return Array.from(SEGMENTER.segment(text), part => part.segment)
  return text.match(/\r\n|(?:\P{M}|^\p{M})(?:\p{M}|‍\P{M}\p{M}*)*/gsu) ?? []
}

/**
 * Set the words for a page that does not say how it sets them: the look's
 * hand at the size of the box's line, the page's own letter spacing, as
 * many whole lines to a page as the page holds. Lengths are the box's px.
 */
export function deskTypeset(words: string, invitation: string, measure: number, line: number, page: Pick<WritingPage, 'lines' | 'spacing'>, measurer: TextMeasurer): WritingTypeset {
  const style = TYPE.hand
  const size = line / style.line
  const family = TYPE_FAMILY[style.family]
  const font = `${style.italic ? 'italic ' : ''}${style.weight} ${size}px ${family}`
  const invited = !words && !!invitation
  const text = invited ? invitation : words
  const layout = layoutText(text, { font, line, tracking: size * Math.max(0, page.spacing) }, Math.max(1, measure), measurer)
  const perPage = Math.max(1, Math.floor(page.lines + 1e-9))
  // An empty page's invitation is the plain ink, as the scroll writes it
  // (scroll-type.ts): quiet by its italic and its wording, not a fainter ink.
  const ink = invited ? LOOK.inkPlain : LOOK.inkLoud
  const lines = layout.lines.map((each, index): WritingLine => ({
    start: each.start,
    end: each.end,
    text: each.text,
    page: Math.floor(index / perPage),
    row: index % perPage,
    inset: each.inset,
    width: each.width,
    direction: each.direction,
    runs: [{ start: each.start, end: each.start + each.text.length, ink }],
  }))
  return {
    text, invitation: invited, measure, line, size, tracking: layout.tracking, family, italic: !!style.italic, weight: style.weight,
    perPage, pages: Math.max(1, Math.ceil(lines.length / perPage)), lines,
    width: run => (run ? measurer.width(run, font) + layout.tracking * writingClusters(run).length : 0),
  }
}

const BREAK_AT_END = /(?:\r\n|[\n\r\u{2028}\u{2029}])$/u

/** Where a line's own text stops: its end, less the line break it ends on. */
export function writingRowEnd(set: Pick<WritingTypeset, 'text'>, line: Pick<WritingLine, 'start' | 'end'>): number {
  const own = set.text.slice(line.start, line.end)
  const cut = BREAK_AT_END.exec(own)
  return line.end - (cut ? cut[0].length : 0)
}

/** The line a caret at `at` stands on: the last that starts at or before it,
 *  so a caret where a line wraps stands at the start of the next. */
export function writingLineAt(set: Pick<WritingTypeset, 'lines'>, at: number): number {
  const lines = set.lines
  let low = 0, high = lines.length - 1, found = 0
  while (low <= high) {
    const mid = (low + high) >> 1
    if (lines[mid]!.start <= at) { found = mid; low = mid + 1 } else high = mid - 1
  }
  return found
}

/** How far from the measure's left edge a caret at `at` on `line` stands. */
export function writingXOf(set: WritingTypeset, line: WritingLine, at: number): number {
  const before = set.width(set.text.slice(line.start, Math.max(line.start, Math.min(at, writingRowEnd(set, line)))))
  return line.direction === 'rtl' ? line.inset + line.width - before : line.inset + before
}

/** The place between two letters on `line` nearest to `x` (from the
 *  measure's left edge). */
export function writingOffsetAt(set: WritingTypeset, line: WritingLine, x: number): number {
  const stop = writingRowEnd(set, line)
  let best = line.start
  let bestApart = Infinity
  let at = line.start
  const try_ = (offset: number): void => {
    const apart = Math.abs(writingXOf(set, line, offset) - x)
    if (apart < bestApart) { bestApart = apart; best = offset }
  }
  try_(at)
  for (const cluster of writingClusters(set.text.slice(line.start, stop))) {
    at += cluster.length
    try_(at)
  }
  return best
}

/** A row's text cut where its inks change, where the selection starts and
 *  ends, and at `cut` (where the caret stands): each piece with its ink and
 *  whether it is selected. */
export function writingPieces(set: WritingTypeset, line: WritingLine, from: number, to: number, cut?: number): { readonly start: number; readonly end: number; readonly ink: string; readonly selected: boolean }[] {
  const stop = writingRowEnd(set, line)
  const cuts = new Set<number>([line.start, stop])
  for (const run of line.runs) { cuts.add(Math.max(line.start, Math.min(stop, run.start))); cuts.add(Math.max(line.start, Math.min(stop, run.end))) }
  if (from < to) { cuts.add(Math.max(line.start, Math.min(stop, from))); cuts.add(Math.max(line.start, Math.min(stop, to))) }
  if (cut !== undefined) cuts.add(Math.max(line.start, Math.min(stop, cut)))
  const sorted = [...cuts].sort((a, b) => a - b)
  const last = line.runs[line.runs.length - 1]?.ink ?? LOOK.inkLoud
  const out: { start: number; end: number; ink: string; selected: boolean }[] = []
  for (let i = 0; i + 1 < sorted.length; i++) {
    const start = sorted[i]!, end = sorted[i + 1]!
    if (end <= start) continue
    const ink = line.runs.find(run => run.start <= start && start < run.end)?.ink ?? last
    out.push({ start, end, ink, selected: from < to && start >= from && end <= to })
  }
  return out
}
