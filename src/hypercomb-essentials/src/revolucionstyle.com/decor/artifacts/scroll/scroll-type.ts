// revolucionstyle.com/decor/artifacts/scroll/scroll-type.ts
//
// HOW THE SCROLL SETS ITS WORDS. Pure: no library, no page, no canvas. It is
// handed a measurer (the sheet's brush, or a stand-in in a spec) and answers
// every line the words take, page by page, with the ink each run of it is
// written in.
//
// The sheet paints exactly these lines, and the writing box (scene/writing)
// asks for the same lines through the page the scroll states (`typeset` on
// `DecorInstance.page`), scales them to the screen and shows them as it is
// typed in. One layout, from the journal's one text engine
// (kit/text-layout.ts): what is typed is what is painted.
//
// NOTHING IS LEFT OFF. A page holds `SHEET_PER_PAGE` lines; the words take as
// many pages as they need, and every character of them is on exactly one
// line of one page. A word too long for the measure is broken between two
// letters by the engine, never cut.
//
// THE HAND (owner decision D-6): the look's `hand` style, today's script
// faces with Source Serif 4 italic as the face that is always there. Its size
// is whatever puts one line of it on the sheet's ruling, so the hand is the
// look's proportions at the sheet's scale.
//
// THE INKS. The sheet is paper in every room, so it is written in the
// daylight inks, by name (journal-look `HUE_PAPER`): the first line is the
// cigar's name, in the name red; a line that opens `Part:` wears that part's
// word ink on the word and its colon (the same word, the same ink, whatever
// the word); the rest is the loud ink. An empty page's invitation is the
// plain ink, gone over with the same pen as the words: it stays quiet by
// its italic and its wording, not by a fainter ink, so it reads wherever the
// words would (a fainter ink lost a whole step of contrast to the thin
// strokes of a sheet seen small).
//
// THE PAGE IT IS TURNED TO (`SheetLeaves`): the words, the invitation, how
// they are set and which page shows, kept apart from the drawing so that
// what a writing box asks of the sheet (`write`, then `show`) can be proven
// against the sheet's own state.

import { layoutText, textFont, type TextDirection, type TextFont, type TextMeasurer } from '../../kit/text-layout.js'
import { LOOK, TYPE, TYPE_FAMILY, wordInk, type Hex } from '../../look/journal-look.js'

// ── the sheet's measure, in the pixels of its picture ────────────────

export const SHEET_PAGE_WIDE = 1024
export const SHEET_PAGE_TALL = 1176
export const SHEET_MARGIN_SIDE = 104
export const SHEET_MARGIN_TOP = 132
export const SHEET_MARGIN_BOTTOM = 124
/** From one baseline to the next: the sheet's ruling. */
export const SHEET_LINE = 74
/** How wide a line may run. */
export const SHEET_MEASURE = SHEET_PAGE_WIDE - SHEET_MARGIN_SIDE * 2
/** The room the words have on one page, top to bottom. */
export const SHEET_ROOM = SHEET_PAGE_TALL - SHEET_MARGIN_TOP - SHEET_MARGIN_BOTTOM
/** Whole lines one page holds. */
export const SHEET_PER_PAGE = Math.floor(SHEET_ROOM / SHEET_LINE + 1e-9)
/** The hand's letter size: one line of the look's hand on the ruling. */
export const SHEET_HAND_SIZE = SHEET_LINE / TYPE.hand.line
/** The sheet's pixels to the look's rem, so every style is drawn at the
 *  sheet's scale. */
export const SHEET_PX_PER_REM = SHEET_HAND_SIZE / TYPE.hand.size

/** The hand, as the engine measures it on the sheet. */
export const sheetHand = (): TextFont => textFont('hand', SHEET_PX_PER_REM)

// ── what a setting of the words is ────────────────────────────────────

/** A run of one line in one ink: where in the text it starts and ends. */
export interface SheetRun {
  readonly start: number
  readonly end: number
  readonly ink: Hex
}

/** One line, on its page. Every length is in the sheet's pixels, from the
 *  left edge of the measure. */
export interface SheetLine {
  /** Where in the text the line starts, and where the next one does (the
   *  spaces it ends on and the line break belong to this line). */
  readonly start: number
  readonly end: number
  /** What is painted: the text from `start`, without the spaces it ends on. */
  readonly text: string
  readonly page: number
  /** Which line of its page, from 0 at the top. */
  readonly row: number
  /** Where it starts from the measure's left edge, and how wide it is. */
  readonly inset: number
  readonly width: number
  readonly direction: TextDirection
  readonly paragraph: number
  /** Its inks, in the text's order, covering `text` end to end. */
  readonly runs: readonly SheetRun[]
}

/** The words set on the sheet. */
export interface SheetTypeset {
  /** What was set: the words, or where there are none, the invitation. */
  readonly text: string
  /** The lines are the invitation, not words. */
  readonly invitation: boolean
  readonly measure: number
  readonly line: number
  /** The hand's letter size and the room added after each letter. */
  readonly size: number
  readonly tracking: number
  /** The hand as a canvas takes it, and its parts as a page sets them. */
  readonly font: string
  readonly family: string
  readonly italic: boolean
  readonly weight: number
  readonly perPage: number
  readonly pages: number
  readonly lines: readonly SheetLine[]
  /** The paragraph that is the cigar's name, if the words have one. */
  readonly name: number | null
  /** How wide a run of the text is set, tracking included. */
  width(run: string): number
}

// ── setting ───────────────────────────────────────────────────────────

/** The ink an empty page's invitation is written in (see the head of this file). */
export const INVITATION_INK: Hex = LOOK.inkPlain

const HARD_BREAK = /\r\n|[\n\r\u{2028}\u{2029}]/gu
/** A line that opens with a word and a colon names a part. */
const PART = /^([^:：]{1,28})[:：]/u

const SEGMENTER = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined
/** How many letters a reader sees in a run (a conjunct or an emoji is one). */
export function sheetClusters(text: string): string[] {
  if (SEGMENTER) return Array.from(SEGMENTER.segment(text), part => part.segment)
  return text.match(/\r\n|(?:\P{M}|^\p{M})(?:\p{M}|‍\P{M}\p{M}*)*/gsu) ?? []
}

/** The text's paragraphs, as the engine counts them. */
function paragraphsOf(text: string): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = []
  let from = 0
  HARD_BREAK.lastIndex = 0
  for (;;) {
    const found = HARD_BREAK.exec(text)
    if (!found) break
    out.push({ from, to: found.index })
    from = found.index + found[0].length
  }
  out.push({ from, to: text.length })
  return out
}

/** Which ink each stretch of each paragraph is written in. */
function inksOf(text: string, invitation: boolean): { runs: SheetRun[][]; name: number | null } {
  const paragraphs = paragraphsOf(text)
  let name: number | null = null
  const runs = paragraphs.map(({ from, to }, index): SheetRun[] => {
    if (invitation) return [{ start: from, end: to, ink: INVITATION_INK }]
    const own = text.slice(from, to)
    if (name === null && /\S/u.test(own)) {
      name = index
      return [{ start: from, end: to, ink: LOOK.nameRed }]
    }
    const lead = own.length - own.trimStart().length
    const part = PART.exec(own.trimStart())
    if (!part) return [{ start: from, end: to, ink: LOOK.inkLoud }]
    const at = from + lead, through = at + part[0].length
    return [
      ...(lead ? [{ start: from, end: at, ink: LOOK.inkLoud }] : []),
      { start: at, end: through, ink: wordInk(part[1]!) },
      ...(through < to ? [{ start: through, end: to, ink: LOOK.inkLoud }] : []),
    ]
  })
  return { runs, name }
}

/**
 * Set `words` on the sheet; where there are none, `invitation`, faintly.
 * Every length is in the sheet's pixels; `measurer` measures in them.
 */
export function typesetSheet(words: string, invitation: string, measurer: TextMeasurer): SheetTypeset {
  const invited = !words && !!invitation
  const text = invited ? invitation : words
  const hand = sheetHand()
  const layout = layoutText(text, hand, SHEET_MEASURE, measurer)
  const tracking = layout.tracking
  const memo = new Map<string, number>()
  const width = (run: string): number => {
    if (!run) return 0
    let raw = memo.get(run)
    if (raw === undefined) memo.set(run, (raw = measurer.width(run, hand.font)))
    return raw + tracking * sheetClusters(run).length
  }
  const { runs, name } = inksOf(text, invited)
  const lines = layout.lines.map((line, index): SheetLine => {
    const from = line.start, to = line.start + line.text.length
    const own = (runs[line.paragraph] ?? [])
      .filter(run => run.end > from && run.start < to)
      .map(run => ({ start: Math.max(run.start, from), end: Math.min(run.end, to), ink: run.ink }))
    return {
      start: line.start,
      end: line.end,
      text: line.text,
      page: Math.floor(index / SHEET_PER_PAGE),
      row: index % SHEET_PER_PAGE,
      inset: line.inset,
      width: line.width,
      direction: line.direction,
      paragraph: line.paragraph,
      runs: own.length ? own : [{ start: from, end: to, ink: invited ? INVITATION_INK : LOOK.inkLoud }],
    }
  })
  const style = TYPE.hand
  return {
    text,
    invitation: invited,
    measure: SHEET_MEASURE,
    line: hand.line,
    size: style.size * SHEET_PX_PER_REM,
    tracking,
    font: hand.font,
    family: TYPE_FAMILY[style.family],
    italic: !!style.italic,
    weight: style.weight,
    perPage: SHEET_PER_PAGE,
    pages: Math.max(1, Math.ceil(lines.length / SHEET_PER_PAGE)),
    lines,
    name,
    width,
  }
}

// ── the page it is turned to ──────────────────────────────────────────

/**
 * What the sheet shows: its words, the invitation it says while it has
 * none, how they are set and the page it is turned to. Pure; the scroll
 * draws whatever this holds.
 *
 * The page is held to the pages there are when it is asked for (`show`),
 * and again whenever the words change (`write`), so a page asked for before
 * the words that fill it is not kept: whoever turns the sheet to a page of
 * new words writes them first.
 */
export class SheetLeaves {
  readonly #measurer: TextMeasurer
  #words = ''
  #invite = ''
  #set: SheetTypeset
  #shown = 0

  constructor(measurer: TextMeasurer) {
    this.#measurer = measurer
    this.#set = typesetSheet('', '', measurer)
  }

  /** The words as they are set now. */
  get set(): SheetTypeset {
    return this.#set
  }

  /** The page shown, from 0. */
  get shown(): number {
    return this.#shown
  }

  /** New words; `invitation` left out keeps the one there is. */
  write(words: string, invitation?: string): void {
    this.#words = words
    if (invitation !== undefined) this.#invite = invitation
    this.#reset()
  }

  /** Set the same words again: the hand has landed and measures otherwise. */
  again(): void {
    this.#reset()
  }

  /** Turn to a page, from 0, held to the pages there are. False when `at`
   *  is no page at all, or is the page already shown. */
  show(at: number): boolean {
    if (!Number.isFinite(at)) return false
    const next = Math.max(0, Math.min(this.#set.pages - 1, Math.floor(at)))
    if (next === this.#shown) return false
    this.#shown = next
    return true
  }

  #reset(): void {
    this.#set = typesetSheet(this.#words, this.#invite, this.#measurer)
    this.#shown = Math.min(this.#shown, this.#set.pages - 1)
  }
}
