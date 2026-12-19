// revolucionstyle.com/decor/scene/writing/writing-lines.ts
//
// THE LINES THE BOX SHOWS. Pure: no page, no library. Where the text goes,
// line by line and page by page, and where in it a point or a caret falls.
//
// An artifact that is written on says how it sets its words: the page it
// states may carry `typeset` (contract version 4, kit/decor.ts `DecorPage`;
// the scroll's does: artifacts/scroll/scroll-type.ts), and then the box
// shows exactly the lines the artifact will paint, scaled to the screen.
// A page that does not is set here, by the same engine (kit/text-layout.ts),
// in the look's hand at the box's own size.
// Either way the lines come from the one engine, and a word is never left
// off: what does not fit one page goes on to the next.
//
// THE BOX SETS NO TYPE OF ITS OWN (W3-R19). The hand it sets in, and the
// font it is drawn in, are the look's, spelled once (kit/text-layout.ts
// `textFont`, journal-look `fontOf`); a run is counted in the letters a
// reader sees by the kit's one splitter (kit/parts/letters.ts); and a run
// of a line stands where the sheet's painter puts it (scroll-decor.ts
// `paintScrollPage`): after the runs before it, each as wide as the set
// says (`writingRunsAt`), so a word in its own ink starts on the box
// exactly where it starts on the sheet;
// and a letter a browser spaces otherwise than a canvas (an ideograph,
// kana, hangul) stands in a box of its own where the sheet paints it
// (`writingLetterBoxes`).

import type { DecorPage, DecorTypeset, DecorTypesetLine, DecorTypesetRun } from '../../kit/decor.js'
import { layoutText, textFont, type TextMeasurer } from '../../kit/text-layout.js'
import { letterCount, letters } from '../../kit/parts/letters.js'
import { LOOK, TYPE, TYPE_FAMILY, fontOf } from '../../look/journal-look.js'

/** A run of one line in one ink. */
export type WritingRun = DecorTypesetRun

/** One line, on its page, in the lengths of whoever set it. */
export type WritingLine = DecorTypesetLine

/** The words set for the box: the shape a page's `typeset` answers
 *  (kit/decor.ts `DecorTypeset`, contract version 4; the scroll's is one). */
export type WritingTypeset = DecorTypeset

/** The page an artifact states, with the way it sets its words where it
 *  has one, and the way to turn to a page of them (kit/decor.ts
 *  `DecorPage`). */
export type WritingPage = Pick<DecorPage, 'lines' | 'spacing' | 'typeset' | 'show'>

/**
 * Set the words for a page that does not say how it sets them: the look's
 * hand at the size of the box's line (`textFont`, the font every painted
 * surface takes its hand from), the page's own letter spacing, as many
 * whole lines to a page as the page holds. Lengths are the box's px.
 */
export function deskTypeset(words: string, invitation: string, measure: number, line: number, page: Pick<WritingPage, 'lines' | 'spacing'>, measurer: TextMeasurer): WritingTypeset {
  const style = TYPE.hand
  const size = line / style.line
  const hand = { ...textFont(style, size / style.size), line, tracking: size * Math.max(0, page.spacing) }
  const invited = !words && !!invitation
  const text = invited ? invitation : words
  const layout = layoutText(text, hand, Math.max(1, measure), measurer)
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
  const memo = new Map<string, number>()
  return {
    text, invitation: invited, measure, line, size, tracking: layout.tracking, family: TYPE_FAMILY[style.family], italic: !!style.italic, weight: style.weight,
    perPage, pages: Math.max(1, Math.ceil(lines.length / perPage)), lines,
    width: run => {
      if (!run) return 0
      let raw = memo.get(run)
      if (raw === undefined) memo.set(run, (raw = measurer.width(run, hand.font)))
      return raw + layout.tracking * letterCount(run)
    },
  }
}

/** The look's name for the family a set is written in; the hand where the
 *  set names a family the look does not have. */
function lookFamily(family: string): keyof typeof TYPE_FAMILY {
  return (Object.keys(TYPE_FAMILY) as (keyof typeof TYPE_FAMILY)[]).find(name => TYPE_FAMILY[name] === family) ?? 'hand'
}

/** The set's hand as the box draws it, at `scale` of the set's size: the
 *  look's own spelling of a font (`fontOf`), as the sheet's is, so at the
 *  sheet's own size it is the very font the sheet measured and painted in.
 *  The line height and a family the look does not have are the drawer's to
 *  add (they are not the hand's). */
export function writingFont(set: Pick<WritingTypeset, 'family' | 'size' | 'weight' | 'italic'>, scale: number): string {
  const size = set.size * scale
  return fontOf({ family: lookFamily(set.family), size, weight: set.weight as 400 | 500 | 600, line: 1, italic: set.italic }, 1)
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

/** One stretch of a line as the sheet lays it: where in the text it starts
 *  and ends, how far from the line's start edge it stands, and how wide it
 *  is, in the set's lengths. */
export interface WritingStretch {
  readonly start: number
  readonly end: number
  readonly from: number
  readonly width: number
}

/** Where a line's text is cut: its start, where its own text stops, and
 *  where each of its inks starts and ends between them. */
function runCuts(set: Pick<WritingTypeset, 'text'>, line: WritingLine): Set<number> {
  const stop = writingRowEnd(set, line)
  const cuts = new Set<number>([line.start, stop])
  for (const run of line.runs) {
    cuts.add(Math.max(line.start, Math.min(stop, run.start)))
    cuts.add(Math.max(line.start, Math.min(stop, run.end)))
  }
  return cuts
}

/**
 * A line's runs where the sheet's painter puts them (scroll-decor.ts
 * `paintScrollPage`): each run after the runs before it, as wide as the set
 * says it is, from the line's start edge; and after them, the spaces the
 * line hangs past its painted text. Not the line measured whole: a run in
 * its own ink starts where the painter starts it.
 */
export function writingRunsAt(set: Pick<WritingTypeset, 'text' | 'width'>, line: WritingLine): WritingStretch[] {
  const sorted = [...runCuts(set, line)].sort((a, b) => a - b)
  const out: WritingStretch[] = []
  let from = 0
  for (let i = 0; i + 1 < sorted.length; i++) {
    const start = sorted[i]!, end = sorted[i + 1]!
    if (end <= start) continue
    const width = set.width(set.text.slice(start, end))
    out.push({ start, end, from, width })
    from += width
  }
  return out
}

/** Letters that never join their neighbours and that a browser spaces
 *  otherwise than a canvas does: the ideographs, the kana, hangul, and their
 *  marks and full-width punctuation. A page kerns them where a canvas does
 *  not, so a line of them drifts from the painted one letter by letter. */
const UNJOINED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\u3000-\u303f\uff00-\uffef]/u

/** The full-width stops and marks among them. */
const STOP = /[\u3000-\u303f\uff00-\uffef]/u

/** One box the box draws a piece of a run in: where in the text, and how
 *  wide, in the set's lengths. */
export interface WritingLetterBox {
  readonly start: number
  readonly end: number
  readonly width: number
}

/**
 * The text from `from` to `to`, inside `stretch` (writingRunsAt), as the
 * boxes it is drawn in so that each letter stands where the sheet paints it:
 * every letter that never joins (`UNJOINED`) in a box of its own, the
 * letters between them together. A box starts where the canvas draws its
 * first letter when it draws the stretch whole: the stretch measured up to
 * the box's end, less the box's own width (so the pair it makes with the
 * letter before it is kerned as the canvas kerns it); it is as wide as it
 * takes to the next. Boxes are also cut at `from` and `to` wherever they
 * fall, so the pieces of a stretch lose no text between them. Null where
 * the stretch holds no such letter: the browser lays it out as the canvas
 * does, and it is drawn whole.
 */
export function writingLetterBoxes(set: Pick<WritingTypeset, 'text' | 'width'>, stretch: Pick<WritingStretch, 'start' | 'end'>, from: number, to: number): WritingLetterBox[] | null {
  const whole = set.text.slice(stretch.start, stretch.end)
  if (!UNJOINED.test(whole)) return null
  // The stretch cut into boxes; every box is also cut where the piece asked
  // for starts and ends, even inside a letter (a caret between a base and its
  // mark), so the pieces' boxes together always give back the stretch's text.
  const marks = new Set<number>([stretch.end])
  for (const edge of [from, to]) marks.add(Math.max(stretch.start, Math.min(stretch.end, edge)))
  let at = stretch.start
  let before: 'none' | 'alone' | 'joined' = 'none'
  for (const letter of letters(whole)) {
    const alone = UNJOINED.test(letter)
    // A full-width stop keeps to the letter before it: alone, a browser may
    // take it from another face than the one its neighbours are drawn in.
    const kept = alone && STOP.test(letter) && before === 'alone'
    if (before === 'none' || (alone ? !kept : before === 'alone')) marks.add(at)
    before = alone ? 'alone' : 'joined'
    at += letter.length
  }
  const cuts = [...marks].sort((a, b) => a - b)
  const past = (end: number): number => set.width(set.text.slice(stretch.start, end))
  const starts = cuts.slice(0, -1).map((start, i) => past(cuts[i + 1]!) - set.width(set.text.slice(start, cuts[i + 1]!)))
  const out: WritingLetterBox[] = []
  for (let i = 0; i < starts.length; i++) {
    const start = cuts[i]!, end = cuts[i + 1]!
    if (start < from || end > to) continue
    const next = i + 1 < starts.length ? starts[i + 1]! : past(stretch.end)
    out.push({ start, end, width: Math.max(0, next - starts[i]!) })
  }
  return out
}

/** How far from the measure's left edge a caret at `at` on `line` stands:
 *  in its run, from where the painter starts that run. */
export function writingXOf(set: WritingTypeset, line: WritingLine, at: number): number {
  const to = Math.max(line.start, Math.min(at, writingRowEnd(set, line)))
  const stretches = writingRunsAt(set, line)
  const holding = stretches.find(stretch => to < stretch.end) ?? stretches[stretches.length - 1]
  const before = holding ? holding.from + set.width(set.text.slice(holding.start, Math.max(holding.start, to))) : 0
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
  for (const letter of letters(set.text.slice(line.start, stop))) {
    at += letter.length
    try_(at)
  }
  return best
}

/** A row's text cut where its inks change, where the selection starts and
 *  ends, and at `cut` (where the caret stands): each piece with its ink and
 *  whether it is selected. */
export function writingPieces(set: WritingTypeset, line: WritingLine, from: number, to: number, cut?: number): { readonly start: number; readonly end: number; readonly ink: string; readonly selected: boolean }[] {
  const stop = writingRowEnd(set, line)
  const cuts = runCuts(set, line)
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
