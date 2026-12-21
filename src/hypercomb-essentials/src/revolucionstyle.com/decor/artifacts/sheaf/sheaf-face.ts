// revolucionstyle.com/decor/artifacts/sheaf/sheaf-face.ts
//
// WHAT IS WRITTEN ON AN EARLIER SHEET, AND HOW IT IS PAINTED. Each sheet of
// the sheaf shows its entry as a glance at an old page shows it: the day at
// the top, the cigar in the hand under it with a thin gilt rule, and the first
// lines of what was written. Nothing is cut silently: a sheet whose words go on
// ends its last line with the words' own "…" (journal.sheaf.more), and a sheet
// whose words this hive does not hold says so. Every line is set in an ink
// that reads as body text on the sheet (`inkLoud` or `inkPlain`): an earlier
// sheet is read small, so nothing on it is set in the quiet ink. The
// invitation on an empty sheaf is the one thing it says at rest, so it is set
// in the loud ink.
//
// THE FLOOR (art direction 2.5). Paper, never a dark plate: the sheet is the
// same paper the scroll is written on, painted as the scroll paints it (the
// paper's own tint with the kit's fibre laid over it twice, each lay turned
// off the square, at full strength), worn toward a deckled edge in the paper's
// edge tint by a soft fade with no line in it, and no word is ever set in the
// worn band or the pin's band. Every ink is a daylight ink of the base look,
// whatever the room's look: the paper is the same paper at night, as the
// scroll's is. Where the sheet is seen less well (a dim room, whose lamp
// lights the paper less than daylight does, or the low tier, whose sheets are
// painted at half the size), what is plain is written in the loud ink, so it
// still reads at 4.5:1 on the lit sheet.
//
// The layout is a pure function of the sheet, a measurer and the words, so a
// spec proves it with a stand-in measurer; the painter only lays it on.

import type { Ctx2D } from '../../kit/canvas-texture.js'
import { letters } from '../../kit/parts/letters.js'
import { fibreLays, paintPaperStock } from '../../kit/parts/paper-stock.js'
import type { HungTagSize } from '../../kit/parts/tag/tag-paint.js'
import { layoutText, textFont, type TextDirection, type TextFont, type TextMeasurer } from '../../kit/text-layout.js'
import { LOOK, MATERIAL_TINT, TYPE, carriesHues, rgba, shadow, type Look, type TypeStyle } from '../../look/journal-look.js'
import type { MaterialMaps } from '../../look/materials.js'
import { SHEAF_PIN_UP, SHEAF_SHEET, SHEAF_SLIP } from './sheaf-fan.js'
import type { SheafSheet } from './sheaf-source.js'
import { SHEAF_KEYS, type SheafParams } from './sheaf-words.js'

/** A sheet's face, in its own pixels: every length below is in these, and a
 *  smaller cell is the same face scaled. */
export const FACE = Object.freeze({ wide: 320, tall: Math.round((320 * SHEAF_SHEET.tall) / SHEAF_SHEET.wide) })
/** The worn band at the edge, where no word is set. */
export const FACE_MARGIN = 26
/** The foot of the sheet, where the pin goes through: no word below it. */
export const FACE_FOOT = Math.round(((SHEAF_PIN_UP * 2.2) / SHEAF_SHEET.tall) * FACE.tall)
/** How wide a line may be. */
export const FACE_MEASURE = FACE.wide - FACE_MARGIN * 2
/** One rem on the face, in its pixels. */
const PX_PER_REM = 18

/** The three hands a sheet is written in. */
const DAY: TypeStyle = TYPE.caption
const CIGAR: TypeStyle = { ...TYPE.hand, size: 1.05, line: 1.3 }
const WORDS: TypeStyle = { ...TYPE.hand, size: 0.92, line: 1.5, tracking: 0.03 }
/** At most this many lines of the cigar. */
const CIGAR_LINES = 2

/** How a word is said on a face. */
export type FaceSay = (key: string, params?: SheafParams) => string

/** One line on a face: what it says, where, in which hand and ink. */
export interface FaceLine {
  readonly text: string
  /** Its left edge, from the face's left, in the face's pixels. */
  readonly x: number
  /** Its baseline, from the face's top. */
  readonly baseline: number
  readonly width: number
  readonly direction: TextDirection
  readonly font: TextFont
  readonly ink: string
  readonly role: 'day' | 'cigar' | 'words' | 'note'
}

/** What a face shows. */
export interface FaceLayout {
  readonly lines: readonly FaceLine[]
  /** Where the gilt rule under the cigar lies, if there is one. */
  readonly rule: number | null
  /** The words go on past the last line shown. */
  readonly more: boolean
}

/** The marks a language's date carries to say which way its parts run. The
 *  day is set as one run of figures, so they are left out: drawn, they
 *  scatter the parts of a date written right to left. */
const DIRECTION_MARKS = /[\u061c\u200e\u200f]/g

/** The latest smoke a sheet names a day for, in whole seconds: the last
 *  second of the year 9999. An entry is the community's data; a time past
 *  this (or not a number) is no day at all, never a thrown error. */
export const FACE_WHEN_MAX = 253_402_300_799

/** Whether a smoke's time names a day a sheet can say. */
export const faceWhen = (when: number): boolean => Number.isFinite(when) && when > 0 && when <= FACE_WHEN_MAX

const twoDigits = (n: number): string => String(n).padStart(2, '0')

/** The day of a smoke as a machine reads it (`YYYY-MM-DD`), the same local
 *  day `faceDay` writes; empty where it names none. */
export function faceDatetime(when: number): string {
  if (!faceWhen(when)) return ''
  const day = new Date(when * 1000)
  return `${String(day.getFullYear()).padStart(4, '0')}-${twoDigits(day.getMonth() + 1)}-${twoDigits(day.getDate())}`
}

/** The day of a smoke, as the participant's language writes a date. */
export function faceDay(when: number, locale: string): string {
  if (!faceWhen(when)) return ''
  const day = new Date(when * 1000)
  let said: string
  try { said = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(day) } catch {
    said = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(day)
  }
  return said.replace(DIRECTION_MARKS, '')
}

/** How wide a run is set in a font, its letter spacing in. */
const setWidth = (text: string, font: TextFont, measurer: TextMeasurer): number =>
  measurer.width(text, font.font) + Math.max(0, font.tracking ?? 0) * letters(text).length

/** A line's words with the words' own "…" after them, shortened by whole
 *  letters until it fits the measure. */
export function moreLine(text: string, font: TextFont, measurer: TextMeasurer, say: FaceSay, measure = FACE_MEASURE): string {
  const kept = letters(text.replace(/\s+$/, ''))
  for (let keep = kept.length; keep >= 0; keep--) {
    const line = say(SHEAF_KEYS.more, { words: kept.slice(0, keep).join('').replace(/\s+$/, '') })
    if (keep === 0 || setWidth(line, font, measurer) <= measure) return line
  }
  return say(SHEAF_KEYS.more, { words: '' })
}

/** Where a line of `width` starts when it is set from its own start edge. */
const startOf = (width: number, direction: TextDirection): number =>
  FACE_MARGIN + (direction === 'rtl' ? Math.max(0, FACE_MEASURE - width) : 0)

/**
 * Lay out one face. `sheet` null is the one sheet of a sheaf with none yet:
 * its invitation, alone. Every line stays inside the measure and above the
 * foot; a cut is always shown.
 */
export function layoutFace(sheet: SheafSheet | null, measurer: TextMeasurer, say: FaceSay, locale: string): FaceLayout {
  const lines: FaceLine[] = []
  const floor = FACE.tall - FACE_FOOT
  let y = FACE_MARGIN + 6
  /** Set `text` in `style`, at most `most` lines and above the floor; answers whether it was cut. */
  const set = (text: string, style: TypeStyle, ink: string, role: FaceLine['role'], most: number): boolean => {
    const font = textFont(style, PX_PER_REM)
    const laid = layoutText(text, font, FACE_MEASURE, measurer).lines
    const room = Math.max(0, Math.min(most, Math.floor((floor - y) / font.line)))
    const shown = laid.slice(0, room)
    const cut = laid.length > shown.length
    shown.forEach((line, at) => {
      const last = at === shown.length - 1
      const said = cut && last ? moreLine(line.text, font, measurer, say) : line.text
      const width = said === line.text ? line.width : setWidth(said, font, measurer)
      lines.push({ text: said, x: startOf(width, line.direction), baseline: y + font.line * 0.78, width, direction: line.direction, font, ink, role })
      y += font.line
    })
    return cut
  }

  if (!sheet) {
    y = FACE.tall * 0.3
    set(say(SHEAF_KEYS.empty), WORDS, LOOK.inkLoud, 'note', 6)
    return { lines, rule: null, more: false }
  }

  const day = faceDay(sheet.when, locale)
  if (day) set(day, DAY, LOOK.inkPlain, 'day', 1)
  y += 4
  if (sheet.cigar) set(sheet.cigar, CIGAR, LOOK.inkLoud, 'cigar', CIGAR_LINES)
  else set(say(SHEAF_KEYS.unnamed), CIGAR, LOOK.inkPlain, 'cigar', CIGAR_LINES)
  const rule = y + 6
  y = rule + 12
  let more = false
  if (!sheet.wordsHeld) set(say(SHEAF_KEYS.unheld), WORDS, LOOK.inkPlain, 'note', 3)
  else if (!sheet.text.trim()) set(say(SHEAF_KEYS.blank), WORDS, LOOK.inkPlain, 'note', 3)
  else more = set(sheet.text.trim(), WORDS, LOOK.inkPlain, 'words', 99)
  return { lines, rule, more }
}

// ── painting ────────────────────────────────────────────────────────────────

/** The worn band at the edge: how far in it fades, and how deep it is at the edge itself. */
const WORN = Object.freeze({ wide: 18, deepest: 0.42 })
/** The deckle: how far inside the face's own edge the paper ends, and how far
 *  its edge wanders either way. The cell's border stays clear, so no sheet's
 *  paper bleeds into its neighbour's cell. */
const DECKLE = Object.freeze({ inset: 5, wander: 2.2, every: 9 })
/** How the kit's fibre is crossed on a face (kit/parts/paper-stock.ts): as the
 *  scroll lays it on its sheet, with fewer steps across, a face being smaller
 *  than the scroll's page, so a strand is as wide on it as on the scroll. */
const FACE_LAYS = fibreLays(1.2, 0.9)

/** A point's wander off a straight edge, the same for the same sheet. */
const wanderAt = (t: number, seed: number): number =>
  (Math.sin(t * 0.37 + seed * 1.3) * 0.55 + Math.sin(t * 1.13 + seed * 2.9) * 0.3 + Math.sin(t * 2.71 + seed * 0.7) * 0.15) * DECKLE.wander

/** The face's deckled outline, as a path. */
function deckledOutline(ctx: Ctx2D, W: number, H: number, seed: number): void {
  const i = DECKLE.inset
  ctx.beginPath()
  const run = (from: [number, number], to: [number, number], inward: [number, number], start: number): void => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const steps = Math.max(1, Math.round(length / DECKLE.every))
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      const w = wanderAt(start + k, seed)
      const x = from[0] + (to[0] - from[0]) * t + inward[0] * w
      const y = from[1] + (to[1] - from[1]) * t + inward[1] * w
      if (start === 0 && k === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
  }
  run([i, i], [W - i, i], [0, 1], 0)
  run([W - i, i], [W - i, H - i], [-1, 0], 100)
  run([W - i, H - i], [i, H - i], [0, -1], 200)
  run([i, H - i], [i, i], [1, 0], 300)
  ctx.closePath()
}

/** The paper: the kit's stock with its fibre crossed over it (each sheet's
 *  starting a little elsewhere on the picture), the worn edge fading in from
 *  its deckle, the pin's hole. Outside the deckle it is clear. */
function paintPaper(ctx: Ctx2D, maps: MaterialMaps | null, look: Look, seed: number): void {
  const W = FACE.wide, H = FACE.tall
  ctx.save()
  deckledOutline(ctx, W, H, seed)
  ctx.clip()
  paintPaperStock(ctx, W, H, { maps, lays: FACE_LAYS, seed })
  // The edge is worn: the paper's edge tint, deepest at the deckle, fading
  // inward with no line anywhere in it.
  const edges: readonly [number, number, number, number, number, number, number, number][] = [
    [0, 0, 0, WORN.wide, 0, 0, W, WORN.wide],
    [0, H, 0, H - WORN.wide, 0, H - WORN.wide, W, WORN.wide],
    [0, 0, WORN.wide, 0, 0, 0, WORN.wide, H],
    [W, 0, W - WORN.wide, 0, W - WORN.wide, 0, WORN.wide, H],
  ]
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
    const fade = ctx.createLinearGradient(x0, y0, x1, y1)
    fade.addColorStop(0, rgba(MATERIAL_TINT.paper.edge, WORN.deepest))
    fade.addColorStop(0.35, rgba(MATERIAL_TINT.paper.edge, WORN.deepest * 0.4))
    fade.addColorStop(1, rgba(MATERIAL_TINT.paper.edge, 0))
    ctx.fillStyle = fade
    ctx.fillRect(rx, ry, rw, rh)
  }
  // The pin's hole, a little above the middle of the foot.
  const holeY = H - (SHEAF_PIN_UP / SHEAF_SHEET.tall) * H
  ctx.fillStyle = shadow(0.42, look)
  ctx.beginPath()
  ctx.arc(W / 2, holeY, 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = rgba(MATERIAL_TINT.paper.edge, 0.9)
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
}

/**
 * Paint one face into the cell of an atlas: the paper, then every line laid
 * out for it. `layout` null paints bare paper (a sheet still being read).
 * `maps` is the kit's paper picture its fibre is laid from; null lays none.
 */
export function paintFace(
  ctx: Ctx2D, cell: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  layout: FaceLayout | null, maps: MaterialMaps | null, look: Look, seed: number, seenLess = false,
): void {
  ctx.save()
  ctx.beginPath()
  ctx.rect(cell.x, cell.y, cell.w, cell.h)
  ctx.clip()
  ctx.translate(cell.x, cell.y)
  ctx.scale(cell.w / FACE.wide, cell.h / FACE.tall)
  paintPaper(ctx, maps, look, seed)
  if (layout) {
    if (layout.rule !== null) {
      const rule = ctx.createLinearGradient(FACE_MARGIN, 0, FACE.wide - FACE_MARGIN, 0)
      rule.addColorStop(0, rgba(LOOK.hairline, 0.85))
      rule.addColorStop(1, rgba(LOOK.hairline, 0))
      ctx.strokeStyle = rule
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(FACE_MARGIN, layout.rule)
      ctx.lineTo(FACE.wide - FACE_MARGIN, layout.rule)
      ctx.stroke()
    }
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    // Seen less well (a dim room: a look whose own plate is dark; or the
    // low tier): what is plain on the sheet is written in the loud ink.
    const dim = seenLess || !carriesHues(look.plate)
    for (const line of layout.lines) {
      ctx.font = line.font.font
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${line.font.tracking ?? 0}px`
      ctx.direction = line.direction
      ctx.fillStyle = dim && line.ink === LOOK.inkPlain ? LOOK.inkLoud : line.ink
      ctx.fillText(line.text, line.x, line.baseline)
    }
  }
  ctx.restore()
}

// ── the slip ────────────────────────────────────────────────────────────────
//
// The slip hung on the pin is the kit's paper tag (kit/parts/tag/), hung from
// its top: its count large, what it counts under it, a punched hole where the
// pin's eyelet goes through. Laid out by `layoutHungTag` and painted by
// `paintHungTag`; only its size and where its hole is are the sheaf's.

/** The slip's size and its hole, in the sheaf's units. */
export const SLIP_SIZE: HungTagSize = Object.freeze({ wide: SHEAF_SLIP.wide, tall: SHEAF_SLIP.tall, hole: SHEAF_SLIP.hole })
/** Its picture's pixels to the sheaf's unit. */
export const SLIP_PX_PER_UNIT = 128
/** Its picture, in pixels. */
export const SLIP = Object.freeze({ wide: Math.round(SHEAF_SLIP.wide * SLIP_PX_PER_UNIT), tall: Math.round(SHEAF_SLIP.tall * SLIP_PX_PER_UNIT) })
