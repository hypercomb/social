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
import { blankCanvas } from '../../kit/canvas-texture.js'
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

/** The day of a smoke, as the participant's language writes a date. */
export function faceDay(when: number, locale: string): string {
  if (!(when > 0)) return ''
  const day = new Date(when * 1000)
  let said: string
  try { said = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(day) } catch {
    said = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(day)
  }
  return said.replace(DIRECTION_MARKS, '')
}

const clustersOf = (text: string): string[] => {
  const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter
  return Segmenter ? Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(text), part => part.segment) : Array.from(text)
}

/** How wide a run is set in a font, its letter spacing in. */
const setWidth = (text: string, font: TextFont, measurer: TextMeasurer): number =>
  measurer.width(text, font.font) + Math.max(0, font.tracking ?? 0) * clustersOf(text).length

/** A line's words with the words' own "…" after them, shortened by whole
 *  letters until it fits the measure. */
export function moreLine(text: string, font: TextFont, measurer: TextMeasurer, say: FaceSay, measure = FACE_MEASURE): string {
  const letters = clustersOf(text.replace(/\s+$/, ''))
  for (let keep = letters.length; keep >= 0; keep--) {
    const line = say(SHEAF_KEYS.more, { words: letters.slice(0, keep).join('').replace(/\s+$/, '') })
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

/**
 * How the kit's fibre is laid on a face, as the scroll lays it on its sheet:
 * twice, each lay turned off the square by a step of whole pictures (`step`:
 * so many across, so many down, which keeps it tiling) and shrunk so that
 * `tiles` such steps cross the face, the second showing through the first by
 * its `weight`. A face is smaller than the scroll's page, so fewer steps
 * cross it, and a strand is as wide on it as on the scroll.
 */
const FIBRE_LAYS = [
  { step: [2, 1], tiles: 1.2, weight: 1 },
  { step: [3, -1], tiles: 0.9, weight: 0.45 },
] as const

/** The fibre to lay over a face: one pattern of the kit's paper picture for
 *  each lay; null where none can be made. */
export interface FaceFibre {
  readonly size: number
  readonly lays: readonly { readonly pattern: CanvasPattern; readonly step: readonly [number, number]; readonly tiles: number; readonly weight: number }[]
}

/** The fibre to lay over a face, from the kit's paper picture; null where none can be made. */
export function fibrePattern(ctx: Ctx2D, maps: MaterialMaps | null): FaceFibre | null {
  if (!maps || typeof ImageData !== 'function' || typeof DOMMatrix !== 'function') return null
  try {
    const tile = blankCanvas(maps.size, maps.size)
    tile.ctx.putImageData(new ImageData(Uint8ClampedArray.from(maps.albedo), maps.size, maps.size), 0, 0)
    const lays = FIBRE_LAYS.flatMap(lay => {
      const pattern = ctx.createPattern(tile.canvas, 'repeat')
      return pattern?.setTransform ? [{ pattern, step: lay.step, tiles: lay.tiles, weight: lay.weight }] : []
    })
    return lays.length ? { size: maps.size, lays } : null
  } catch { return null }
}

/** The worn band at the edge: how far in it fades, and how deep it is at the edge itself. */
const WORN = Object.freeze({ wide: 18, deepest: 0.42 })
/** The deckle: how far inside the face's own edge the paper ends, and how far
 *  its edge wanders either way. The cell's border stays clear, so no sheet's
 *  paper bleeds into its neighbour's cell. */
const DECKLE = Object.freeze({ inset: 5, wander: 2.2, every: 9 })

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

/** The paper: its tint, the fibre laid over it, the worn edge fading in from
 *  its deckle, the pin's hole. Outside the deckle it is clear. */
function paintPaper(ctx: Ctx2D, fibre: FaceFibre | null, look: Look, seed: number): void {
  const W = FACE.wide, H = FACE.tall
  ctx.save()
  deckledOutline(ctx, W, H, seed)
  ctx.clip()
  ctx.fillStyle = MATERIAL_TINT.paper.sheet
  ctx.fillRect(0, 0, W, H)
  if (fibre) {
    const S = fibre.size
    for (const lay of fibre.lays) {
      // The face's pixels to the picture's, as the scroll lays them; each
      // sheet's fibre starts a little elsewhere on the picture.
      const [a, b] = lay.step
      const k = S * lay.tiles
      const shift = [(seed * 37) % S, (seed * 71) % S]
      lay.pattern.setTransform(new DOMMatrix([(k * a) / W, (k * b) / W, (-k * b) / H, (k * a) / H, shift[0]!, shift[1]!]).inverse())
      ctx.globalAlpha = lay.weight
      ctx.fillStyle = lay.pattern
      ctx.fillRect(0, 0, W, H)
    }
    ctx.globalAlpha = 1
  }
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
 */
export function paintFace(
  ctx: Ctx2D, cell: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  layout: FaceLayout | null, fibre: FaceFibre | null, look: Look, seed: number, seenLess = false,
): void {
  ctx.save()
  ctx.beginPath()
  ctx.rect(cell.x, cell.y, cell.w, cell.h)
  ctx.clip()
  ctx.translate(cell.x, cell.y)
  ctx.scale(cell.w / FACE.wide, cell.h / FACE.tall)
  paintPaper(ctx, fibre, look, seed)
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

/** The slip hung on the pin, in its picture's pixels: as wide and tall as
 *  `SHEAF_SLIP` in the artifact's units, at this many to the unit. */
export const SLIP_PX_PER_UNIT = 128
export const TAG = Object.freeze({ wide: Math.round(SHEAF_SLIP.wide * SLIP_PX_PER_UNIT), tall: Math.round(SHEAF_SLIP.tall * SLIP_PX_PER_UNIT) })
/** Where the hole is, and how large; the band above the count is the hole's. */
const SLIP_HOLE = Object.freeze({ y: SHEAF_SLIP.hole * SLIP_PX_PER_UNIT, r: 12, band: 72 })
/** The slip's margin, where nothing is written. */
const SLIP_MARGIN = 20
/** The count: as large as this, smaller only where it is wide. */
const SLIP_COUNT_PX = 112
/** The words under the count: as large as this, two lines at the most, and
 *  never smaller than the floor (which is still more than 0.8125rem wherever
 *  the sheaf is drawn to be read). */
const SLIP_WORDS_PX = 64
const SLIP_WORDS_FLOOR = 50

/** What the slip says and where: the count, set large, and under it what it
 *  counts, on one line or two. */
export interface SlipLayout {
  readonly count: { readonly text: string; readonly font: string; readonly baseline: number; readonly px: number }
  readonly words: { readonly lines: readonly string[]; readonly font: string; readonly baselines: readonly number[]; readonly px: number; readonly tracking: number; readonly direction: TextDirection }
}

/** Lay out the slip: the count and what it counts, every line inside it. */
export function layoutSlip(count: string, words: string, measurer: TextMeasurer): SlipLayout {
  const room = TAG.wide - SLIP_MARGIN * 2
  let countPx = SLIP_COUNT_PX
  while (countPx > SLIP_WORDS_PX && measurer.width(count, textFont(TYPE.number, countPx).font) > room) countPx -= 4
  const countFont = textFont(TYPE.number, countPx)
  const countBaseline = SLIP_HOLE.band + countPx * 0.9
  // What it counts: the largest size at which it is set in two lines or fewer.
  let px = SLIP_WORDS_PX
  let laid = layoutText(words, textFont(TYPE.label, px / TYPE.label.size), room, measurer)
  while (laid.lines.length > 2 && px > SLIP_WORDS_FLOOR) {
    px -= 2
    laid = layoutText(words, textFont(TYPE.label, px / TYPE.label.size), room, measurer)
  }
  const wordsFont = textFont(TYPE.label, px / TYPE.label.size)
  const lines = laid.lines.slice(0, 2).map(line => line.text)
  const top = countBaseline + px * 0.55
  const left = TAG.tall - SLIP_MARGIN - top
  const step = Math.min(wordsFont.line, lines.length > 1 ? left / 2 : left)
  const baselines = lines.map((_, at) => top + step * (at + 0.8))
  return {
    count: { text: count, font: countFont.font, baseline: countBaseline, px: countPx },
    words: { lines, font: wordsFont.font, baselines, px, tracking: laid.tracking, direction: laid.lines[0]?.direction ?? 'ltr' },
  }
}

/** Paint the slip: paper, its hole (the eyelet goes through it), the count in
 *  the loud ink and what it counts in the plain ink under it. */
export function paintTag(ctx: Ctx2D, slip: SlipLayout, look: Look): void {
  const W = TAG.wide, H = TAG.tall
  ctx.clearRect(0, 0, W, H)
  ctx.save()
  const r = 14
  ctx.beginPath()
  ctx.moveTo(r, 2); ctx.lineTo(W - r, 2); ctx.quadraticCurveTo(W - 2, 2, W - 2, r)
  ctx.lineTo(W - 2, H - r); ctx.quadraticCurveTo(W - 2, H - 2, W - r, H - 2)
  ctx.lineTo(r, H - 2); ctx.quadraticCurveTo(2, H - 2, 2, H - r)
  ctx.lineTo(2, r); ctx.quadraticCurveTo(2, 2, r, 2)
  ctx.closePath()
  ctx.clip()
  ctx.fillStyle = MATERIAL_TINT.paper.sheet
  ctx.fillRect(0, 0, W, H)
  const fade = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.hypot(W, H) / 2)
  fade.addColorStop(0, rgba(MATERIAL_TINT.paper.edge, 0))
  fade.addColorStop(1, rgba(MATERIAL_TINT.paper.edge, 0.5))
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, W, H)
  // The hole, with the paper ring a tag is punched with.
  ctx.fillStyle = rgba(MATERIAL_TINT.paper.edge, 0.85)
  ctx.beginPath()
  ctx.arc(W / 2, SLIP_HOLE.y, SLIP_HOLE.r + 9, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = shadow(0.4, look)
  ctx.beginPath()
  ctx.arc(W / 2, SLIP_HOLE.y, SLIP_HOLE.r, 0, Math.PI * 2)
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
  ctx.font = slip.count.font
  ctx.fillStyle = LOOK.inkLoud
  ctx.fillText(slip.count.text, W / 2, slip.count.baseline)
  ctx.font = slip.words.font
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${slip.words.tracking}px`
  ctx.direction = slip.words.direction
  ctx.fillStyle = LOOK.inkPlain
  slip.words.lines.forEach((line, at) => ctx.fillText(line, W / 2, slip.words.baselines[at]!))
  ctx.restore()
}
