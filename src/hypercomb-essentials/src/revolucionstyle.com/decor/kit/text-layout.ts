// revolucionstyle.com/decor/kit/text-layout.ts
//
// ONE WAY TO MEASURE AND BREAK LINES.
//
// The words on the sheet are painted on a canvas; the box they are typed in
// is a page element laid over it. If each broke its own lines, what was typed
// would not be what is painted. So both ask here, with the same font and the
// same measure, and paint the lines they are given.
//
// The engine does not measure. It is handed a measurer (a canvas brush or an
// element in the page) and breaks lines by what that says, so the same text,
// font and measure break at the same places whichever caller asks, and a spec
// can fake the measurer in jsdom.
//
// The breaking is the part of Unicode's line breaking (UAX 14) that the
// journal's fourteen locales need:
// - words break at spaces; a space before closing punctuation (`Saveur :`)
//   and after opening punctuation (`« mot`) is no place to break;
// - Chinese and Japanese break between any two characters, except that no
//   line starts with closing punctuation, a small kana or a prolonged mark,
//   and no line ends with an opening bracket (kinsoku);
// - a quote (“ ” ‘ ’ " ') glues to both its neighbours, so it stays with
//   what it quotes, between ideographs too;
// - a picture shown as emoji breaks like an ideograph; a sign that shows as
//   text (© ® ™) glues to its word, so `Cohiba®` goes down whole;
// - Korean breaks at spaces, as Korean is set, not between syllables;
// - Devanagari never breaks inside a cluster (a conjunct is one), and a
//   danda never starts a line;
// - Arabic breaks at spaces; a paragraph whose first strong letter is
//   right-to-left is set from the right;
// - a word that is wider than the measure on a line of its own is broken
//   between two clusters, and no hyphen is added. An existing hyphen between
//   two letters is a place to break, and stays on the first line.
//
// Letter spacing (tracking) is the engine's to add, not the measurer's: the
// measurer measures with none, and the engine adds it after every cluster.
// A text that holds a joined script (Arabic, Devanagari, …) gets none at all,
// because spacing pulls joined letters apart; `TextLayout.tracking` says what
// was used, and both callers apply that same figure.

import { fontOf, TYPE, type TypeName, type TypeStyle } from '../look/journal-look.js'

// ── the font and the measurer ─────────────────────────────────────────

/** A font as the engine measures it. Every length is in the caller's own
 *  pixels: the sheet's picture, or the page. Lay out once, in one of them,
 *  and scale the result; laying out again at another size may break
 *  elsewhere. */
export interface TextFont {
  /** A CSS `font` value with its size in px, as a canvas takes it. */
  readonly font: string
  /** From one baseline to the next, in px. */
  readonly line: number
  /** Room added after each cluster, in px. Left out, none. */
  readonly tracking?: number
}

/** A style from the look, as a font measured in px. */
export function textFont(style: TypeName | TypeStyle, pxPerRem: number): TextFont {
  const s: TypeStyle = typeof style === 'string' ? TYPE[style] : style
  const size = s.size * pxPerRem
  return { font: fontOf(s, pxPerRem), line: size * s.line, tracking: (s.tracking ?? 0) * size }
}

/** How wide a run of text is set in a font, in px, with no letter spacing. */
export interface TextMeasurer {
  width(text: string, font: string): number
  /** Let go of anything the measurer put in the page. */
  dispose?(): void
}

/** As much of a canvas brush as measuring needs. */
export interface MeasuringContext {
  font: string
  letterSpacing?: string
  save(): void
  restore(): void
  measureText(text: string): { readonly width: number }
}

/** The painted sheet's measurer: the brush it paints with. The brush's own
 *  font and spacing are put back after each measure. */
export function canvasMeasurer(ctx: MeasuringContext): TextMeasurer {
  return {
    width(text, font) {
      ctx.save()
      try {
        ctx.font = font
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
        return ctx.measureText(text).width
      } finally {
        ctx.restore()
      }
    },
  }
}

/** The typing box's measurer: an unseen element in `doc`, set as the box is. */
export function domMeasurer(doc: Document = document): TextMeasurer {
  let probe: HTMLSpanElement | null = null
  let set = ''
  return {
    width(text, font) {
      if (!probe) {
        probe = doc.createElement('span')
        probe.setAttribute('aria-hidden', 'true')
        probe.style.cssText = 'position:absolute;left:-100000px;top:0;visibility:hidden;white-space:pre;letter-spacing:0;word-spacing:0;padding:0;border:0;margin:0'
        doc.body.appendChild(probe)
        set = ''
      }
      if (set !== font) probe.style.font = set = font
      probe.textContent = text
      return probe.getBoundingClientRect().width
    },
    dispose() {
      probe?.remove()
      probe = null
    },
  }
}

/** Wait for a webfont before laying out with it: a measure taken while the
 *  fallback stands in breaks elsewhere. True when the font is there. */
export async function fontReady(font: string, sample = 'a', fonts: FontFaceSet | undefined = globalThis.document?.fonts): Promise<boolean> {
  if (!fonts || typeof fonts.load !== 'function') return false
  try {
    await fonts.load(font, sample)
    return fonts.check(font, sample)
  } catch {
    return false
  }
}

// ── the layout ────────────────────────────────────────────────────────

export type TextDirection = 'ltr' | 'rtl'

export interface TextLine {
  /** What is painted: the line without the spaces it ends on. */
  readonly text: string
  /** Where in the source the line starts, and where the next one does (the
   *  spaces and the line break between them belong to this line). */
  readonly start: number
  readonly end: number
  /** The painted width in px, tracking included. */
  readonly width: number
  /** From the left edge of the measure to where the line starts when it is
   *  set from its own start edge: 0 left to right, the room left over right
   *  to left. Paint with `textAlign = 'left'` at `left + inset`. */
  readonly inset: number
  readonly direction: TextDirection
  /** Which paragraph (hard line) of the source it belongs to, from 0. */
  readonly paragraph: number
  /** The line ends inside a word too long for the measure. No hyphen. */
  readonly broken: boolean
}

export interface TextLayout {
  readonly lines: readonly TextLine[]
  /** The widest line, in px. */
  readonly width: number
  /** Every line, baseline to baseline, in px. */
  readonly height: number
  /** The letter spacing both callers apply, in px: the font's, or 0 when the
   *  text holds a joined script. */
  readonly tracking: number
  /** The text's own direction: its first strong letter's, else the
   *  fallback. */
  readonly direction: TextDirection
}

export interface TextLayoutOptions {
  /** A paragraph with no strong letter is set this way. Left out, ltr. */
  readonly direction?: TextDirection
}

/**
 * Break `text` into lines no wider than `measure` px, set in `font`.
 *
 * Every hard line break (`\n`, `\r\n`, `\r`, U+2028, U+2029) starts a
 * paragraph; an empty paragraph is an empty line. Nothing is dropped: the
 * lines' `start` and `end` cover the source end to end.
 */
export function layoutText(text: string, font: TextFont, measure: number, measurer: TextMeasurer, options: TextLayoutOptions = {}): TextLayout {
  const fallback = options.direction ?? 'ltr'
  const tracking = JOINED.test(text) ? 0 : Math.max(0, font.tracking ?? 0)
  const memo = new Map<string, number>()
  const set = (run: string): number => {
    if (!run) return 0
    let raw = memo.get(run)
    if (raw === undefined) memo.set(run, (raw = measurer.width(run, font.font)))
    return raw + tracking * clusters(run).length
  }

  const lines: TextLine[] = []
  const hard = /\r\n|[\n\r\u{2028}\u{2029}]/gu
  let from = 0
  let paragraph = 0
  for (;;) {
    const found = hard.exec(text)
    const to = found ? found.index : text.length
    const next = found ? to + found[0].length : text.length
    const direction = firstStrong(text.slice(from, to)) ?? fallback
    breakParagraph(text, from, to, next, measure, set, (line, start, end, width, broken) => {
      lines.push({ text: line, start, end, width, inset: direction === 'rtl' ? Math.max(0, measure - width) : 0, direction, paragraph, broken })
    })
    if (!found) break
    from = next
    paragraph++
  }

  return {
    lines,
    width: lines.reduce((widest, line) => Math.max(widest, line.width), 0),
    height: lines.length * font.line,
    tracking,
    direction: firstStrong(text) ?? fallback,
  }
}

// ── breaking one paragraph ────────────────────────────────────────────

/** One piece that is never broken except as a last resort: what is painted,
 *  and the spaces after it, which hang past the measure at a line's end. */
interface Piece {
  readonly start: number
  readonly ink: string
  readonly hang: string
}

type Emit = (text: string, start: number, end: number, width: number, broken: boolean) => void

function breakParagraph(text: string, from: number, to: number, next: number, measure: number, set: (run: string) => number, emit: Emit): void {
  const pieces = piecesOf(text.slice(from, to), from)
  if (!pieces.length) {
    emit('', from, next, 0, false)
    return
  }
  let line = ''
  let start = from
  let hang = ''
  let width = 0
  const close = (end: number, broken: boolean): void => {
    emit(line, start, end, width, broken)
    line = ''
    hang = ''
    width = 0
    start = end
  }
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]
    if (line) {
      const tried = line + hang + piece.ink
      const wide = set(tried)
      if (wide <= measure + EPSILON) {
        line = tried
        hang = piece.hang
        width = wide
        continue
      }
      close(piece.start, false)
    }
    // A line of its own: as much of the piece as fits, cluster by cluster,
    // and at least one cluster, so the text always moves on.
    let ink = piece.ink
    let at = piece.start
    let wide = set(ink)
    while (wide > measure + EPSILON) {
      const parts = clusters(ink)
      let take = 1
      let taken = set(parts[0])
      for (let n = 2; n < parts.length; n++) {
        const w = set(parts.slice(0, n).join(''))
        if (w > measure + EPSILON) break
        take = n
        taken = w
      }
      if (take >= parts.length) break
      // Even here a closing mark (” and ’ too) does not open the next line,
      // and an opening mark (“ and ‘ too) does not end this one, if fewer
      // clusters keep them with their words. A straight quote, which turns
      // neither way, keeps both its neighbours, and a sign after a word (the
      // ® of `Cohiba®`) does not open a line by itself.
      let fewer = take
      while (fewer > 1 && (opensNoLine(parts[fewer]) || kindOf(parts[fewer - 1]) === OPEN || LAST_RESORT_OPENERS.has(parts[fewer - 1]))) fewer--
      if (fewer < take) {
        take = fewer
        taken = set(parts.slice(0, take).join(''))
      }
      line = parts.slice(0, take).join('')
      width = taken
      at += line.length
      close(at, true)
      ink = parts.slice(take).join('')
      wide = set(ink)
    }
    line = ink
    hang = piece.hang
    width = wide
  }
  close(next, false)
}

/** The paragraph cut at every place a line may break. */
function piecesOf(paragraph: string, offset: number): Piece[] {
  const parts = clusters(paragraph)
  const kinds = parts.map(kindOf)
  const pieces: Piece[] = []
  let ink = ''
  let hang = ''
  let start = offset
  let at = offset
  for (let i = 0; i < parts.length; i++) {
    // Spaces at the very start of a paragraph are typed on purpose: kept and
    // measured, and no place to break. Spaces that are no place to break
    // either (`Saveur :`) are painted with the word.
    if (kinds[i] === SPACE && ink) hang += parts[i]
    else {
      ink += hang + parts[i]
      hang = ''
    }
    at += parts[i].length
    if (i + 1 < parts.length && breaksAfter(parts, kinds, i)) {
      pieces.push({ start, ink, hang })
      start = at
      ink = ''
      hang = ''
    }
  }
  if (ink || hang) pieces.push({ start, ink, hang })
  return pieces
}

/** May a line break between cluster `i` and the one after it? */
function breaksAfter(parts: readonly string[], kinds: readonly Kind[], i: number): boolean {
  const here = kinds[i], after = kinds[i + 1]
  if (after === SPACE || after === CLOSE) return false
  if (here === SPACE) {
    // Never after an opening mark, however many spaces follow it.
    let back = i
    while (back >= 0 && kinds[back] === SPACE) back--
    return back >= 0 && kinds[back] !== OPEN
  }
  if (here === OPEN) return false
  // A quote glues to both its neighbours, even between ideographs, so “
  // never ends a line and ” never starts one (UAX 14 LB19).
  if (QUOTES.has(parts[i]) || QUOTES.has(parts[i + 1])) return false
  // Either side wide (an ideograph, a kana, a fullwidth mark, an emoji): a break.
  if (isWide(parts[i]) || isWide(parts[i + 1])) return true
  if (here === DASH) {
    // A hyphen between two letters, or an em dash before anything but a
    // figure. The dash stays on the first line.
    return (after === LETTER && i > 0 && kinds[i - 1] === LETTER) || (parts[i] === '—' && after !== DIGIT)
  }
  // Anything else glued is one word.
  return false
}

// ── what a cluster is ─────────────────────────────────────────────────

const SPACE = 0, WIDE = 1, OPEN = 2, CLOSE = 3, DASH = 4, LETTER = 5, DIGIT = 6, OTHER = 7
type Kind = typeof SPACE | typeof WIDE | typeof OPEN | typeof CLOSE | typeof DASH | typeof LETTER | typeof DIGIT | typeof OTHER

/** Fit to the measure within floating-point noise. */
const EPSILON = 1e-6

/** Spaces a line may break after. No-break spaces (U+00A0, U+2007, U+202F)
 *  glue; a zero-width space is a break with nothing to see. */
const SPACES = /^[\t   -  - ​ 　]+$/u
/** Characters a line breaks before and after: Han, kana, Bopomofo, fullwidth
 *  forms, and pictures shown as emoji. Hangul is not among them. */
const WIDE_CHARS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Bopomofo}　-〿！-｠￠-￦\p{Emoji_Presentation}]/u
/** A pictograph that shows as text unless asked (©, ®, ™, ❤) is a letter-like
 *  sign that glues to its word (UAX 14 AL); it is a picture only with the
 *  emoji selector U+FE0F or inside a joined sequence. */
const PICTOGRAPH = /\p{Extended_Pictographic}/u
const AS_EMOJI = /[\u{FE0F}\u{200D}]/u
/** Is the cluster one a line may break on either side of? */
function isWide(cluster: string): boolean {
  return WIDE_CHARS.test(cluster) || (PICTOGRAPH.test(cluster) && AS_EMOJI.test(cluster))
}
/** Never at a line's start: closing marks, stops, small kana, prolonged and
 *  iteration marks, ellipses, dandas, the Arabic comma, semicolon and
 *  question mark. */
const CLOSERS = new Set([
  ...')]}»›!?:;,.%',
  '、', '。', '，', '．', '・', '：', '；', '？', '！', '〉', '》', '」', '』', '】', '〕', '〗', '〙', '〛', '〞', '〟', '）', '］', '｝', '｠',
  'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ', 'っ', 'ゃ', 'ゅ', 'ょ', 'ゎ', 'ゕ', 'ゖ',
  'ァ', 'ィ', 'ゥ', 'ェ', 'ォ', 'ッ', 'ャ', 'ュ', 'ョ', 'ヮ', 'ヵ', 'ヶ', 'ㇰ', 'ㇱ', 'ㇲ', 'ㇳ', 'ㇴ', 'ㇵ', 'ㇶ', 'ㇷ', 'ㇸ', 'ㇹ', 'ㇺ', 'ㇻ', 'ㇼ', 'ㇽ', 'ㇾ', 'ㇿ',
  'ー', '々', '〻', 'ゝ', 'ゞ', 'ヽ', 'ヾ', '…', '‥', '‼', '⁇', '⁈', '⁉',
  '।', '॥', '،', '؛', '؟', '۔',
])
/** Never at a line's end: opening marks. Quotes are in neither set: “
 *  opens in English and closes in German, so they are QUOTES instead. */
const OPENERS = new Set([
  ...'([{«‹',
  '〈', '《', '「', '『', '【', '〔', '〖', '〘', '〚', '〝', '（', '［', '｛', '｟', '„', '‚',
])
/** Curly and straight quotes: no break on either side of one, so a quote
 *  stays with what it quotes whichever way the language turns it. */
const QUOTES = new Set(['“', '”', '‘', '’', '"', "'"])
/** When a word too long for the measure must break, the quotes read as most
 *  of the 14 locales turn them: “ ‘ open, ” ’ close; straight ones do both. */
const LAST_RESORT_OPENERS = new Set(['“', '‘', '"', "'"])
const LAST_RESORT_CLOSERS = new Set(['”', '’', '"', "'"])
/** May this cluster not open a line, even inside a word too long for the
 *  measure? Closing marks, closing quotes, and signs (© ® ™ °) that are not
 *  pictures shown as emoji. */
function opensNoLine(cluster: string): boolean {
  const kind = kindOf(cluster)
  return kind === CLOSE || LAST_RESORT_CLOSERS.has(cluster) || (kind === OTHER && /^\p{So}/u.test(cluster))
}
/** Hyphens and dashes a line may break after. */
const DASHES = new Set(['-', '‐', '–', '—'])

function kindOf(cluster: string): Kind {
  if (SPACES.test(cluster)) return SPACE
  const first = cluster[0]
  if (CLOSERS.has(first)) return CLOSE
  if (OPENERS.has(first)) return OPEN
  if (DASHES.has(first)) return DASH
  if (isWide(cluster)) return WIDE
  if (/^\p{L}/u.test(cluster)) return LETTER
  if (/^\p{N}/u.test(cluster)) return DIGIT
  return OTHER
}

/** Scripts whose letters join, which letter spacing would pull apart. */
const JOINED = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Mongolian}\p{Script=Mandaic}\p{Script=Adlam}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}]/u
/** Right-to-left letters. Arabic digits are not letters, so not strong. */
const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}\p{Script=Adlam}]/u

/** The direction of the first strong letter, as Unicode's bidi rules find a
 *  paragraph's (P2, P3); none when there is no letter. */
function firstStrong(text: string): TextDirection | undefined {
  const letter = /\p{L}/u.exec(text)
  return letter ? (RTL.test(letter[0]) ? 'rtl' : 'ltr') : undefined
}

const SEGMENTER = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined

/** The text as clusters: what a reader takes for one character, a conjunct
 *  or an emoji sequence included. */
function clusters(text: string): string[] {
  if (SEGMENTER) return Array.from(SEGMENTER.segment(text), part => part.segment)
  return text.match(/\r\n|(?:\P{M}|^\p{M})(?:\p{M}|‍\P{M}\p{M}*)*/gsu) ?? []
}
