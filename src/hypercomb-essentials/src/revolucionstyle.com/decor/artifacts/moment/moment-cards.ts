// revolucionstyle.com/decor/artifacts/moment/moment-cards.ts
//
// THE MOMENT'S CARDS: their shape, and what is written on them. No library:
// the shapes are arrays a lent library is handed, and the writing is done
// with a canvas brush handed in, so a spec can check both.
//
// SEVEN CARDS. In front, the MOMENT CARD: the sentence the entry's moment
// composes (moment-sentence.ts), in the hand, the words that were told in
// the moment's ink and the glue between them in the loud ink, under the
// part's word in small capitals and a gilt rule. Behind it, one card for each
// of the six families, each a little higher than the one in front of it,
// so the top of every card shows like the tab of an index card: the
// family's heading, and the words told in it, in the hand. Read from the
// top: weather, time, setting, company, mood, drinks, and the sentence.
//
// A CARD is paper stock with gilt edges and round corners. Its face is cut
// in bands from its foot to its top, so the picture on it can be laid
// unevenly: the moment card's face shows its whole picture; a family card's
// shows its picture's top band (the tab) at the paper's own scale over the
// tab, and stretches the plain paper at the picture's foot over the rest,
// which is under the cards in front and never read.
//
// THE GILT IS PAINTED, at the very edge of every face, where the picture's
// own smaller copies soften it however small the card is drawn. A card is a
// sixteenth of a centimetre thick: an edge cut as a band of metal of that
// depth is narrower than a pixel from every side a card is seen from, and
// broke into dashes on screen (W2-12 review, V4).
//
// NOTHING IS CUT SHORT IN SILENCE (V10, plan 7.7). A word is never broken: a
// tab writes the whole words that fit and then how many more there are, and
// spread, it takes the second line its card then shows; the sentence is
// written whole, in a smaller hand when it is long, and only past the
// smallest hand does it end on whole words and how many more. What the
// cards painted is said in full for the page's mirror (moment-decor.ts
// `spoken`).
//
// EVERY COLOUR IS THE LOOK'S. The cards are paper in every room, so they are
// written in the daylight inks, by name, as the sheet is (scroll-type.ts);
// only their shadow is the room's.

import { canvasMeasurer, layoutText, textFont, type TextLayout, type TextMeasurer } from '../../kit/text-layout.js'
import type { Ctx2D } from '../../kit/canvas-texture.js'
import { seeded } from '../../kit/lathe.js'
// The look's own `rgba`, by the name the other artifacts use for it.
import { LOOK, MATERIAL_TINT, TYPE, fontOf, rgba as withAlpha, wordInk, type Hex, type Tier } from '../../look/journal-look.js'
import type { MomentRun, MomentSentence } from './moment-sentence.js'

// ── the card, in centimetres ──────────────────────────────────────────

/** One card: a postcard's proportions, in centimetres. */
export const MOMENT_CARD = Object.freeze({ wide: 12, tall: 7.6, thick: 0.06, corner: 0.45 })

/** How far each family card stands above the one in front of it: gathered,
 *  spread, and held in the hand. */
export const MOMENT_STRIP = Object.freeze({ gathered: 0.95, spread: 1.35, held: 0.7 })

/** How far apart the cards lie, front to back. */
export const MOMENT_LAYER = 0.1

/** How many families stand behind the moment card. */
export const MOMENT_FAMILY_CARDS = 6

/** The paper the cards may be cut from: the look's paper tints. */
export const MOMENT_PAPERS = Object.freeze(['sheet', 'fibre'] as const)
export type MomentPaper = (typeof MOMENT_PAPERS)[number]

/** How tall the band of a family card's picture that is its tab is, in
 *  centimetres: as much as the cards ever show of it, and a little more. */
export const MOMENT_TAB = 1.625

/** The pictures' sizes, by tier: the moment card's, and a family card's
 *  (its tab, and the plain paper at its foot). */
export const MOMENT_PICTURE: Readonly<Record<Tier, { readonly wide: number; readonly face: number; readonly tab: number; readonly foot: number }>> = Object.freeze({
  high: { wide: 768, face: 486, tab: 104, foot: 24 },
  mid: { wide: 512, face: 324, tab: 69, foot: 16 },
  low: { wide: 384, face: 243, tab: 52, foot: 12 },
})

/** A shape, as a lent library takes it. */
export interface CardArrays {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly uvs: Float32Array
  readonly indices: Uint32Array
}

/** Half the card's width at height `y` from its middle, where its corners
 *  round it. */
export function halfWidthAt(y: number, card = MOMENT_CARD): number {
  const { wide, tall, corner } = card
  const into = Math.abs(y) - (tall / 2 - corner)
  if (into <= 0) return wide / 2
  const c = Math.min(corner, into)
  return wide / 2 - corner + Math.sqrt(Math.max(0, corner * corner - c * c))
}

/** The heights a face is cut at, from its foot to its top: along its
 *  corners, and at every height asked for. */
export function cardLevels(segments: number, extra: readonly number[] = [], card = MOMENT_CARD): number[] {
  const { tall, corner } = card
  const levels = new Set<number>([-tall / 2, tall / 2])
  const steps = Math.max(1, Math.round(segments))
  for (let i = 0; i <= steps; i++) {
    const rise = corner * Math.sin((i / steps) * (Math.PI / 2))
    levels.add(+(tall / 2 - corner + rise).toFixed(6))
    levels.add(+(-(tall / 2 - corner + rise)).toFixed(6))
  }
  for (const y of extra) if (y > -tall / 2 && y < tall / 2) levels.add(+y.toFixed(6))
  return [...levels].sort((a, b) => a - b)
}

/** Where on its picture a height of the face is: the moment card's whole
 *  picture, or a family card's tab over its tab and its foot under the rest. */
export type CardPictureAt = (y: number) => number

/** The moment card's picture, laid evenly over the whole face. */
export const wholePicture = (card = MOMENT_CARD): CardPictureAt => y => (card.tall / 2 - y) / card.tall

/** A family card's picture: its top `tab / (tab + foot)` over the tab
 *  (`MOMENT_TAB` of the face), the rest over everything below it. */
export function tabPicture(tier: Tier, card = MOMENT_CARD): CardPictureAt {
  const size = MOMENT_PICTURE[tier]
  const split = size.tab / (size.tab + size.foot)
  const top = card.tall / 2
  return y => {
    const down = top - y
    if (down <= MOMENT_TAB) return (down / MOMENT_TAB) * split
    return split + ((down - MOMENT_TAB) / (card.tall - MOMENT_TAB)) * (1 - split)
  }
}

/** One face of a card: its top (`side` 1, facing the viewer, the picture
 *  laid on it by `pictureAt`) or its underside (`side` -1). */
export function cardFace(side: 1 | -1, segments: number, pictureAt: CardPictureAt = wholePicture(), extra: readonly number[] = [], card = MOMENT_CARD): CardArrays {
  const levels = cardLevels(segments, extra, card)
  const z = (side * card.thick) / 2
  const positions = new Float32Array(levels.length * 2 * 3)
  const normals = new Float32Array(levels.length * 2 * 3)
  const uvs = new Float32Array(levels.length * 2 * 2)
  levels.forEach((y, i) => {
    const half = halfWidthAt(y, card)
    const v = Math.min(1, Math.max(0, pictureAt(y)))
    for (const [k, x] of [[0, -half], [1, half]] as const) {
      const at = i * 2 + k
      positions.set([x, y, z], at * 3)
      normals.set([0, 0, side], at * 3)
      uvs.set([(x + card.wide / 2) / card.wide, v], at * 2)
    }
  })
  const indices = new Uint32Array((levels.length - 1) * 6)
  for (let i = 0; i < levels.length - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3
    // Counter-clockwise seen from the side it faces.
    indices.set(side === 1 ? [a, b, d, a, d, c] : [a, d, b, a, c, d], i * 6)
  }
  return { positions, normals, uvs, indices }
}

// ── what is written on them ───────────────────────────────────────────

/** The moment card's words, said in the hive's language. */
export interface MomentFaceWords {
  /** The part's word: the card's heading, and what decides its ink. */
  readonly part: string
  readonly sentence: MomentSentence
  /** What it says while nothing is told. */
  readonly invite: string
  /** How many words were told, as a caption. */
  readonly tally: string
  /** Small letters made capitals, in the hive's language. */
  readonly locale: string
  /** How many more words there are than were written (`journal.moment.more`). */
  readonly more: (count: number) => string
}

/** A family card's words. */
export interface MomentTabWords {
  readonly label: string
  /** The words told in it, each whole; none for none. */
  readonly words: readonly string[]
  /** Words joined as a list, in the language's own commas. */
  readonly join: (words: readonly string[]) => string
  /** How many more words there are than were written (`journal.moment.more`). */
  readonly more: (count: number) => string
  readonly part: string
  readonly locale: string
  /** How many lines of it show: one while the cards lie gathered, two
   *  while they stand spread and each card shows more of itself. */
  readonly lines: 1 | 2
}

/** How large the sentence may be written, and how small: the hand's letter
 *  size, in centimetres, and the step it is made smaller by to fit. */
const HAND_LARGEST = 0.56
const HAND_SMALLEST = 0.3
const HAND_STEP = 0.02

/** Where the moment card's parts go, in centimetres from its top left. The
 *  tally is plain, upright, in the loud ink and gone over with the pen: a
 *  caption's italic in the quiet ink read at under 4:1 once the card was
 *  drawn small (W2-12 review, V2), and the plain ink's thin serifs still
 *  only 3.5:1 on a phone (measured, W2-12 fix). */
const FACE = Object.freeze({ side: 0.75, heading: 1.02, rule: 1.3, top: 1.62, bottom: 1.12, tally: 0.52, headingSize: 0.36, tallySize: 0.42 })
/** How wide the pen goes over printed letters (a heading, the tally), as a
 *  part of their letter size: enough to keep a thin stroke whole when the
 *  card is drawn small, not so much it reads as bold. */
const PRINT_PEN = 0.03
/** Where a family card's tab's parts go, in centimetres from its top left:
 *  the first line's baseline, and the second's, which shows only while the
 *  cards stand spread (`MOMENT_STRIP.spread` of the tab shows then, less
 *  where a card is fanned up against the one behind it: the second line
 *  sits well inside that, in a hand no larger than `twoLines`). */
const TAB = Object.freeze({ side: 0.6, baseline: 0.62, second: 1.0, labelSize: 0.36, gap: 0.38, handLargest: 0.44, twoLines: 0.38, handSmallest: 0.34 })
/** How wide the pen goes over the hand, as a part of its letter size: the
 *  hand is gone over in ink, as the sheet's is, so its thin strokes hold
 *  their ink when the card is drawn small. */
const PEN = 0.045
/** What sets how many more there are apart from the words before it: an
 *  em space. A plain space, and then an en space, in the hand drawn at a
 *  phone's size left the count against the last word (W2-12, ru: no sign
 *  of its own opens it, as `+` opens the English). */
const COUNT_GAP = '\u2003'
/** How wide the gilt is at the very edge of a face, in centimetres. */
const GILT_RIM = 0.07

const SEGMENTER = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined
/** How many letters a reader sees in a run. */
const clusterCount = (text: string): number => (SEGMENTER ? [...SEGMENTER.segment(text)].length : [...text].length)

/** A paragraph whose first letter is of a right-to-left script. Named by
 *  script, not by a range of code points: a range typed as letters is
 *  normalised by an editor (U+FB1D decomposes), and once spanned the
 *  quotation marks, so every quoted English sentence read as Arabic. */
const RIGHT_TO_LEFT = /^[^\p{L}]*[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}\p{Script=Adlam}\p{Script=Hanifi_Rohingya}]/u

/** Whether a paragraph is written right to left: its first letter is. */
export const isRightToLeft = (text: string): boolean => RIGHT_TO_LEFT.test(text)

/** Scripts whose letters join: written with no room added between them, as
 *  the text layout sets them (kit/text-layout.ts). */
const JOINED = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Mongolian}\p{Script=Mandaic}\p{Script=Adlam}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}]/u

/** Small letters made capitals, where the language has them. */
const capitals = (text: string, locale: string): string => {
  try { return text.toLocaleUpperCase(locale) } catch { return text.toUpperCase() }
}

/** The hand's style at a letter size in pixels. */
const handAt = (px: number): { font: string; line: number; tracking: number; px: number } => {
  const set = textFont('hand', px / TYPE.hand.size)
  return { font: set.font, line: set.line, tracking: set.tracking ?? 0, px }
}

/**
 * The hand measured once and scaled: each run of text is measured at one
 * size (`px`) and its width scaled to the size asked for. A run's width
 * grows with its letter size (hinting aside), and a canvas meets every size
 * of a face as a font of its own, which costs dearly the first time: fitting
 * a sentence by steps would meet a dozen.
 */
function scaledHand(measurer: TextMeasurer, px: number): { readonly measurer: TextMeasurer; at(size: number): void } {
  const reference = handAt(px).font
  const widths = new Map<string, number>()
  let scale = 1
  return {
    at(size: number): void { scale = size / px },
    measurer: {
      width(text: string): number {
        let width = widths.get(text)
        if (width === undefined) { width = measurer.width(text, reference); widths.set(text, width) }
        return width * scale
      },
    },
  }
}

/** The sentence fitted to the room the card has for it: the largest hand
 *  whose lines all fit, down to the smallest. Pure, given a measurer. */
export interface FittedHand {
  readonly size: number
  readonly font: string
  readonly line: number
  readonly tracking: number
  readonly layout: TextLayout
  /** How many of its lines are written. */
  readonly shown: number
  /** Some of it was left off for want of room. */
  readonly cut: boolean
}

export function fitHand(text: string, measurer: TextMeasurer, measure: number, room: number, unit: number, largest = HAND_LARGEST, smallest = HAND_SMALLEST): FittedHand {
  let size = largest
  const sized = scaledHand(measurer, largest * unit)
  for (;;) {
    const hand = handAt(size * unit)
    sized.at(size * unit)
    const layout = layoutText(text, { font: hand.font, line: hand.line, tracking: hand.tracking }, measure, sized.measurer)
    const fits = Math.max(1, Math.floor((room + 1e-6) / hand.line))
    if (layout.lines.length <= fits || size - HAND_STEP < smallest - 1e-9) {
      const shown = Math.min(layout.lines.length, fits)
      return { size: size * unit, font: hand.font, line: hand.line, tracking: layout.tracking, layout, shown, cut: shown < layout.lines.length }
    }
    size -= HAND_STEP
  }
}

/** The runs of a sentence up to a place in its text. */
const runsUpTo = (runs: readonly MomentRun[], end: number): MomentRun[] => {
  const out: MomentRun[] = []
  let at = 0
  for (const run of runs) {
    if (at >= end) break
    out.push(at + run.text.length <= end ? run : { text: run.text.slice(0, end - at), word: run.word })
    at += run.text.length
  }
  return out
}

/** A sentence too long for the card, even in the smallest hand: written up to
 *  the end of a told word, and then how many more words there are. */
export interface CutSentence {
  readonly fitted: FittedHand
  readonly runs: readonly MomentRun[]
  /** How many told words were left off. */
  readonly left: number
}

/**
 * The sentence as the card writes it: whole, in the largest hand it fits in;
 * where it does not fit even in the smallest, the most told words that fit
 * with the count of the rest after them. Never a word broken. Pure, given a
 * measurer.
 */
export function fitSentence(runs: readonly MomentRun[], more: (count: number) => string, measurer: TextMeasurer, measure: number, room: number, unit: number): CutSentence {
  const text = runs.map(run => run.text).join('')
  const whole = fitHand(text, measurer, measure, room, unit)
  if (!whole.cut) return { fitted: whole, runs, left: 0 }
  // Where each told word ends, in the sentence's text.
  const ends: number[] = []
  let at = 0
  for (const run of runs) { at += run.text.length; if (run.word) ends.push(at) }
  const told = ends.length
  const tried = (kept: number): CutSentence => {
    const cut = runsUpTo(runs, kept ? ends[kept - 1]! : 0)
    const tail: MomentRun = { text: `${kept ? COUNT_GAP : ''}${more(told - kept)}`, word: false }
    const all = [...cut, tail]
    return { fitted: fitHand(all.map(run => run.text).join(''), measurer, measure, room, unit, HAND_SMALLEST, HAND_SMALLEST), runs: all, left: told - kept }
  }
  // The most words that fit, found by halves.
  let lo = 0, hi = told - 1
  let best = tried(0)
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const one = tried(mid)
    if (!one.fitted.cut) { best = one; lo = mid + 1 } else hi = mid - 1
  }
  return best
}

/** The language's comma, as its list joins two words (`a, b` gives `,`;
 *  `a、b` gives `、`): what a tab's line ends on when another follows. */
export function listComma(join: (words: readonly string[]) => string): string {
  const two = join(['\u0001', '\u0002'])
  const from = two.indexOf('\u0001'), to = two.indexOf('\u0002')
  return from >= 0 && to > from ? two.slice(from + 1, to).trimEnd() : ','
}

/** One line of a tab: its words, whole, and what follows them (the
 *  language's comma where another line follows, how many more there are
 *  where it is the last and some did not fit, else nothing). */
export interface TabLine {
  readonly words: string
  readonly after: string
}

/** The lines a tab writes its words on, and how many words it left off. */
export interface TabLines {
  readonly lines: readonly TabLine[]
  readonly left: number
}

/**
 * A family's words laid on a tab's lines, whole: as many as fit on each
 * line, a line that is followed by another ending on the language's comma,
 * and the last line ending in how many more there are, where some do not
 * fit. A single word wider than a line is still written whole (drawn
 * narrower to it where it is painted), never broken. `wide` says how wide
 * a run of text is set. Pure.
 */
export function tabLines(
  words: readonly string[],
  join: (words: readonly string[]) => string,
  more: (count: number) => string,
  rooms: readonly number[],
  wide: (text: string) => number,
): TabLines {
  const comma = listComma(join)
  const lines: TabLine[] = []
  let from = 0
  for (let row = 0; row < rooms.length && from < words.length; row++) {
    const room = rooms[row]!
    const last = row === rooms.length - 1
    let take = 0
    for (let n = words.length - from; n >= 1; n--) {
      const rest = words.length - from - n
      const ending = rest === 0 ? '' : last ? `${COUNT_GAP}${more(rest)}` : comma
      if (wide(join(words.slice(from, from + n)) + ending) <= room) { take = n; break }
    }
    if (!take) {
      // Not one more word fits beside the count: a later line says only
      // how many more there are; the first line writes its first word whole.
      if (row > 0) { lines.push({ words: '', after: more(words.length - from) }); return { lines, left: words.length - from } }
      take = 1
    }
    const rest = words.length - from - take
    lines.push({ words: join(words.slice(from, from + take)), after: rest === 0 ? '' : last ? `${COUNT_GAP}${more(rest)}` : comma })
    from += take
  }
  return { lines, left: words.length - from }
}

/** Paper: the stock's own tint, a faint fall-off to its edge, and, where
 *  the picture is large enough to show them, a few fibres. */
function paintPaper(ctx: Ctx2D, width: number, height: number, paper: Hex, seed: number, fibres: boolean): void {
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, width, height)
  const glow = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.3, width / 2, height / 2, Math.max(width, height) * 0.75)
  glow.addColorStop(0, withAlpha(MATERIAL_TINT.paper.fibre, 0))
  glow.addColorStop(1, withAlpha(MATERIAL_TINT.paper.edge, 0.22))
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  if (!fibres) return
  const random = seeded(seed)
  ctx.fillStyle = withAlpha(MATERIAL_TINT.paper.edge, 0.16)
  const count = Math.round((width * height) / 900)
  for (let i = 0; i < count; i++) {
    const x = random() * width, y = random() * height
    ctx.fillRect(x, y, 1 + random() * 2.4, 0.6 + random() * 0.6)
  }
}

/** Plain paper over a whole picture: what a card shows for the moment
 *  before its words are written on it. */
export function paintBlankCard(ctx: Ctx2D, width: number, height: number, paper: Hex): void {
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, width, height)
}

/** A rounded outline traced on the brush. */
function roundedPath(ctx: Ctx2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.arcTo(x + width, y, x + width, y + r, r)
  ctx.lineTo(x + width, y + height - r)
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r)
  ctx.lineTo(x + r, y + height)
  ctx.arcTo(x, y + height, x, y + height - r, r)
  ctx.lineTo(x, y + r)
  ctx.arcTo(x, y, x + r, y, r)
  ctx.closePath()
}

/** The gilt along a face's very edge, a hair inside the outline the face is
 *  cut to: the brass's own tint, and its shade along the outer side. */
function paintGilt(ctx: Ctx2D, width: number, height: number, unit: number, card: typeof MOMENT_CARD, open: 'all' | 'foot'): void {
  const rim = Math.max(1.5, GILT_RIM * unit)
  const r = card.corner * unit
  ctx.save()
  ctx.lineWidth = rim
  ctx.strokeStyle = MATERIAL_TINT.brass.base
  if (open === 'all') roundedPath(ctx, rim / 2, rim / 2, width - rim, height - rim, r - rim / 2)
  else {
    // A tab: across the top, round its corners, down both sides to the foot.
    const x0 = rim / 2, x1 = width - rim / 2, y0 = rim / 2, rr = r - rim / 2
    ctx.beginPath()
    ctx.moveTo(x0, height)
    ctx.lineTo(x0, y0 + rr)
    ctx.arcTo(x0, y0, x0 + rr, y0, rr)
    ctx.lineTo(x1 - rr, y0)
    ctx.arcTo(x1, y0, x1, y0 + rr, rr)
    ctx.lineTo(x1, height)
  }
  ctx.stroke()
  ctx.lineWidth = Math.max(1, rim * 0.35)
  ctx.strokeStyle = MATERIAL_TINT.brass.shade
  ctx.stroke()
  ctx.restore()
}

/** Small capitals: a heading in the look's label style, its tracking added
 *  after every letter. Answers how wide it was set. */
function paintHeading(ctx: Ctx2D, text: string, x: number, baseline: number, px: number, ink: Hex, right: boolean): number {
  const style = TYPE.label
  ctx.save()
  ctx.font = fontOf(style, px / style.size)
  const tracking = JOINED.test(text) ? 0 : (style.tracking ?? 0) * px
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${tracking}px`
  ctx.fillStyle = ink
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(0.5, px * PRINT_PEN)
  ctx.lineJoin = 'round'
  ctx.textBaseline = 'alphabetic'
  ctx.direction = right ? 'rtl' : 'ltr'
  ctx.textAlign = right ? 'right' : 'left'
  ctx.fillText(text, x, baseline)
  ctx.strokeText(text, x, baseline)
  ctx.restore()
  return canvasMeasurer(ctx).width(text, fontOf(style, px / style.size)) + tracking * clusterCount(text)
}

/** Each stretch of a line in its ink, from the line's own start edge, gone
 *  over with the pen. `squeeze` is the most a line may be set across: one
 *  wider is drawn narrower to it, never cut. */
function paintLine(
  ctx: Ctx2D,
  pieces: readonly { readonly text: string; readonly ink: Hex }[],
  left: number,
  width: number,
  baseline: number,
  set: { readonly font: string; readonly tracking: number; readonly px: number },
  rtl: boolean,
  measurer: TextMeasurer,
  squeeze = Infinity,
): void {
  const tracking = pieces.some(piece => JOINED.test(piece.text)) ? 0 : set.tracking
  const wides = pieces.map(piece => (piece.text ? measurer.width(piece.text, set.font) + tracking * clusterCount(piece.text) : 0))
  const total = wides.reduce((sum, one) => sum + one, 0)
  const narrow = total > squeeze && squeeze > 0 ? squeeze / total : 1
  ctx.save()
  ctx.font = set.font
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${tracking}px`
  ctx.textBaseline = 'alphabetic'
  ctx.direction = rtl ? 'rtl' : 'ltr'
  ctx.textAlign = rtl ? 'right' : 'left'
  ctx.lineWidth = Math.max(0.6, set.px * PEN)
  ctx.lineJoin = 'round'
  const start = rtl ? left + width : left
  ctx.translate(start, baseline)
  if (narrow < 1) ctx.scale(narrow, 1)
  let x = 0
  pieces.forEach((piece, i) => {
    if (!piece.text) return
    ctx.fillStyle = piece.ink
    ctx.fillText(piece.text, x, 0)
    ctx.strokeStyle = piece.ink
    ctx.strokeText(piece.text, x, 0)
    x += rtl ? -wides[i]! : wides[i]!
  })
  ctx.restore()
}

/** The inked stretches of a run list between two places in its text. */
function piecesBetween(runs: readonly MomentRun[], from: number, to: number, word: Hex, glue: Hex): { text: string; ink: Hex }[] {
  const out: { text: string; ink: Hex }[] = []
  let at = 0
  for (const run of runs) {
    const start = at, end = at + run.text.length
    at = end
    const a = Math.max(start, from), b = Math.min(end, to)
    if (a < b) out.push({ text: run.text.slice(a - start, b - start), ink: run.word ? word : glue })
  }
  return out
}

/** How the moment card was written: the sentence as it was fitted (null for
 *  the invitation), and how many told words it left off. */
export interface PaintedFace {
  readonly fitted: FittedHand | null
  readonly left: number
}

/**
 * THE MOMENT CARD, written: its paper, its gilt edge, its heading over a
 * gilt rule, the sentence in the hand (the words in the moment's ink), and
 * how many words were told. With nothing told, the invitation in the plain
 * ink instead.
 */
export function paintMomentFace(ctx: Ctx2D, width: number, height: number, words: MomentFaceWords, paper: Hex, card = MOMENT_CARD): PaintedFace {
  const unit = width / card.wide
  const measurer = canvasMeasurer(ctx)
  paintPaper(ctx, width, height, paper, 7, width >= 512)
  paintGilt(ctx, width, height, unit, card, 'all')
  ctx.save()
  ctx.strokeStyle = LOOK.hairline
  ctx.lineWidth = Math.max(1, 0.03 * unit)
  roundedPath(ctx, 0.2 * unit, 0.2 * unit, width - 0.4 * unit, height - 0.4 * unit, (card.corner - 0.16) * unit)
  ctx.stroke()
  ctx.restore()

  const ink = wordInk(words.part)
  const side = FACE.side * unit
  const measure = width - side * 2
  const rtl = RIGHT_TO_LEFT.test(words.sentence.text || words.invite) || RIGHT_TO_LEFT.test(words.part)
  const start = rtl ? width - side : side
  // The heading, and the gilt rule under it.
  paintHeading(ctx, capitals(words.part, words.locale), start, FACE.heading * unit, FACE.headingSize * unit, ink, rtl)
  ctx.save()
  ctx.strokeStyle = LOOK.hairline
  ctx.lineWidth = Math.max(1, 0.025 * unit)
  ctx.beginPath()
  ctx.moveTo(side, FACE.rule * unit)
  ctx.lineTo(width - side, FACE.rule * unit)
  ctx.stroke()
  ctx.restore()

  const top = FACE.top * unit
  const room = height - top - FACE.bottom * unit
  const told = words.sentence.count > 0 && words.sentence.text.length > 0
  let runs: readonly MomentRun[]
  let fitted: FittedHand
  let left = 0
  if (told) {
    const cut = fitSentence(words.sentence.runs, words.more, measurer, measure, room, unit)
    ;({ runs, fitted, left } = cut)
  } else {
    runs = [{ text: words.invite, word: false }]
    fitted = fitHand(words.invite, measurer, measure, room, unit, 0.46, 0.3)
  }
  // The first baseline sits a little over three quarters of a line down.
  const sit = fitted.line * 0.72
  const hand = { font: fitted.font, tracking: fitted.tracking, px: fitted.size }
  fitted.layout.lines.slice(0, fitted.shown).forEach((line, row) => {
    const pieces = piecesBetween(runs, line.start, line.start + line.text.length, ink, told ? LOOK.inkLoud : LOOK.inkPlain)
    paintLine(ctx, pieces, side + line.inset, line.width, top + sit + row * fitted.line, hand, line.direction === 'rtl', measurer, measure)
  })
  if (told && words.tally) {
    ctx.save()
    const body = TYPE.body
    const px = FACE.tallySize * unit
    ctx.font = fontOf(body, px / body.size)
    ctx.fillStyle = LOOK.inkLoud
    ctx.strokeStyle = LOOK.inkLoud
    ctx.lineWidth = Math.max(0.5, px * PRINT_PEN)
    ctx.lineJoin = 'round'
    ctx.textBaseline = 'alphabetic'
    ctx.direction = rtl ? 'rtl' : 'ltr'
    ctx.textAlign = rtl ? 'right' : 'left'
    ctx.fillText(words.tally, start, height - FACE.tally * unit, measure)
    ctx.strokeText(words.tally, start, height - FACE.tally * unit, measure)
    ctx.restore()
  }
  return { fitted: told ? fitted : null, left }
}

/** How a tab was written: its lines, and how many words it left off. */
export type PaintedTab = TabLines

/**
 * A FAMILY CARD'S TAB, written: the top `tab` rows of the picture hold its
 * heading in small capitals and the words told in it in the hand, on the
 * card's paper inside its gilt edge; the rows under it are plain paper,
 * edged down both sides. A family nothing was told in shows a dotted line
 * where its words would go. Its words are whole on one line, or on two
 * while the cards stand spread, the last ending in how many more there are
 * when they do not all fit.
 */
export function paintMomentTab(ctx: Ctx2D, width: number, height: number, tab: number, words: MomentTabWords, paper: Hex, seed: number, card = MOMENT_CARD): PaintedTab {
  const unit = width / card.wide
  const measurer = canvasMeasurer(ctx)
  paintPaper(ctx, width, tab, paper, seed, width >= 512)
  ctx.fillStyle = paper
  ctx.fillRect(0, tab, width, height - tab)
  paintGilt(ctx, width, height, unit, card, 'foot')

  const ink = wordInk(words.part)
  const said = words.join(words.words)
  const rtl = RIGHT_TO_LEFT.test(words.label) || RIGHT_TO_LEFT.test(said)
  const side = TAB.side * unit
  const baseline = TAB.baseline * unit
  const headed = paintHeading(ctx, capitals(words.label, words.locale), rtl ? width - side : side, baseline, TAB.labelSize * unit, LOOK.inkPlain, rtl)
  const from = side + headed + TAB.gap * unit
  const room = Math.max(unit, width - side - from)
  if (!words.words.length) {
    ctx.save()
    ctx.strokeStyle = LOOK.hairline
    ctx.lineWidth = Math.max(1, 0.025 * unit)
    if ('setLineDash' in ctx) ctx.setLineDash([0.06 * unit, 0.12 * unit])
    ctx.beginPath()
    const y = baseline + 0.04 * unit
    ctx.moveTo(rtl ? width - from : from, y)
    ctx.lineTo(rtl ? side : width - side, y)
    ctx.stroke()
    ctx.restore()
    return { lines: [], left: 0 }
  }
  // The second line, while it shows, runs the card's whole width.
  const rooms = words.lines === 2 ? [room, width - side * 2] : [room]
  let size = words.lines === 2 ? TAB.twoLines : TAB.handLargest
  const sized = scaledHand(measurer, size * unit)
  let hand = handAt(size * unit)
  const tracking = (text: string): number => (JOINED.test(text) ? 0 : hand.tracking)
  const wide = (text: string): number => sized.measurer.width(text, hand.font) + tracking(text) * clusterCount(text)
  const over = (laid: TabLines): boolean =>
    laid.left > 0 || laid.lines.some((line, row) => wide(line.words + line.after) > rooms[row]! + 1e-6)
  let laid = tabLines(words.words, words.join, words.more, rooms, wide)
  while (over(laid) && size - HAND_STEP >= TAB.handSmallest - 1e-9) {
    size -= HAND_STEP
    hand = handAt(size * unit)
    sized.at(size * unit)
    laid = tabLines(words.words, words.join, words.more, rooms, wide)
  }
  const set = { font: hand.font, tracking: hand.tracking, px: hand.px }
  laid.lines.forEach((line, row) => {
    const at = row === 0 ? from : side
    const across = rooms[row]!
    const shown = Math.min(across, wide(line.words + line.after))
    // The words and their comma in the moment's ink; how many more there
    // are in the loud ink, after them.
    const counted = row === laid.lines.length - 1 && laid.left > 0
    const pieces = counted
      ? [{ text: line.words, ink }, { text: line.after, ink: LOOK.inkLoud }]
      : [{ text: line.words + line.after, ink }]
    paintLine(ctx, pieces, rtl ? width - at - shown : at, shown, row === 0 ? baseline : TAB.second * unit, set, rtl, measurer, across)
  })
  return laid
}
