// revolucionstyle.com/decor/kit/parts/tag/tag-paint.ts
//
// THE PAPER TAG, PAINTED (W3-R03): the tag of tag.ts as a picture for a flat
// quad (parts/flat-quad.ts) in the room. Before this file the seal's tag, the
// sheaf's slip and the humidor's cigar tag were three painters, each painting
// a slip of paper with words for a quad. They share this one.
//
// TWO WAYS A TAG IS LAID, one painter:
//
//   `paintTag`      a slip laid flat beside or under something, its words
//                   along it, its mark (a punched hole, a brass eyelet) at
//                   its leading end: a seal's name tucked under the wax, a
//                   tag standing on its own tile
//   `paintHungTag`  a tag hung from its top on a pin or a string, of a size
//                   it is given, its words large and its note under them,
//                   fitted to it: the sheaf's count on its pin
//
// A slip may lie partly under something (`cover`): where it does its edge is
// straight (it runs under) and no word is set there; its free corners are cut
// (or rounded) and its free edges a little rough.
//
// A WORD IS NEVER SMALLER THAN ITS TAG'S ONE SIZE on a slip: it is broken
// onto two lines (`tagLines`), and where it would be drawn under the look's
// smallest text (`drawn`), nothing is painted. A hung tag of a fixed size
// sets its words as large as fit, never under a floor it is given.
//
// THE PAPER IS ALWAYS PAPER (art direction 2.4): the stock is the kit's paper
// (`paperFall`, lit from the window at the upper left), the words in the
// daylight inks of the base look in every room; only the shadow is the
// room's. A tag printed for a flavour family wears its hue as a printed rule
// along its leading end, its words still in the loud ink, as the same tag on
// a page wears it (tag-page.ts): one tag, two forms. A chosen tag wears the
// gilt foil at its far end.
//
// Every colour is the look's. Nothing here registers or is run at load.

import { blankCanvas, type Ctx2D } from '../../canvas-texture.js'
import { seeded } from '../../lathe.js'
import { layoutText, textFont, type TextDirection, type TextMeasurer } from '../../text-layout.js'
import { paperFall, paintPaperStock } from '../paper-stock.js'
import {
  LOOK, MATERIAL_TINT, SMALLEST_TEXT_REM, TYPE, TYPE_FAMILY, flavourHue, rgba,
  type Look, type TypeName, type TypeStyle,
} from '../../../look/journal-look.js'
import { tagLines, tagOf, type TagDescription, type TagProps } from './tag.js'

const PAPER = MATERIAL_TINT.paper
const BRASS = MATERIAL_TINT.brass

/** The least a tag's word is shown at on the screen, in CSS pixels: the
 *  look's smallest text. Below it, no word is shown. */
export const TAG_FLOOR_PX = SMALLEST_TEXT_REM * 16

/** A slip's measure, in the units of whatever it is laid on (a seal is 2.2
 *  across). */
export interface TagMeasure {
  /** The words' one size. */
  readonly font: number
  /** A line, in the words' size, and the paper above and below the lines. */
  readonly line: number
  readonly rise: number
  /** The paper either side of the words. */
  readonly pad: number
  /** How far its free corners are cut (or how round they are). */
  readonly corner: number
  /** The note's size, as a part of the words'. */
  readonly note: number
  /** The radius of its hole or eyelet. */
  readonly mark: number
  /** The room its picture keeps round it for its own shadow: a little on the
   *  right and below (away from the key), a hair above and to the left. */
  readonly shadow: { readonly far: number; readonly near: number }
}

/** A tag laid on its own: the seal's measure (W2-DESK), which the room's
 *  other slips were cut to. */
export const TAG_MEASURE: TagMeasure = Object.freeze({
  font: 0.68, line: 1.05, rise: 0.04, pad: 0.16, corner: 0.12, note: 0.72, mark: 0.085,
  shadow: Object.freeze({ far: 0.14, near: 0.04 }),
})

/** What lies over a slip's edges, in its units: there the edge is straight
 *  and no word is set. */
export interface TagCover {
  readonly top?: number
  readonly left?: number
  readonly right?: number
}

/** How a slip is painted. */
export interface TagPaint {
  /** Canvas pixels to one unit. */
  readonly px: number
  readonly measure?: TagMeasure
  /** The widest it lies, if its words can be set so. */
  readonly most?: number
  readonly cover?: TagCover
  /** The type its words are set in. Default: the look's label type. */
  readonly type?: TypeName
  /** The seed its rough edge wanders by. */
  readonly seed?: number
  /** How many CSS pixels one unit is drawn across where it will lie, if that
   *  is known: a word that would be drawn under `TAG_FLOOR_PX` is not painted. */
  readonly drawn?: number
  /** Whether a tag with no words is painted (a blank tag, waiting to be
   *  written on). Default: no slip without its word. */
  readonly blank?: boolean
}

/** A slip's picture, and its measure. */
export interface TagPicture {
  readonly canvas: HTMLCanvasElement
  /** The picture's size in units, shadow room and all. */
  readonly width: number
  readonly height: number
  /** The slip alone, in units: across, and from its top to its foot. */
  readonly slip: number
  readonly tall: number
  /** The lines its words were set in, the size they were set at, and the
   *  note's lines. */
  readonly lines: readonly string[]
  readonly font: number
  readonly notes: readonly string[]
  /** From the slip's middle to the picture's middle (the shadow room). */
  readonly offset: { readonly x: number; readonly y: number }
}

/** A canvas font from a style at a size in px: weight, size, family, as the
 *  seal's tag always set it. */
const fontAt = (style: TypeStyle, size: number): string =>
  `${style.italic ? 'italic ' : ''}${style.weight} ${size.toFixed(1)}px ${TYPE_FAMILY[style.family]}`

const spaced = (ctx: Ctx2D, spacing: string): void => {
  ;(ctx as Ctx2D & { letterSpacing?: string }).letterSpacing = spacing
}

/** The ink its words are written in: the daylight look's loudest, a hued tag
 *  too (its hue is its printed rule), as on a page. */
const wordsInk = (_tag: TagProps): string => LOOK.inkLoud

/** The outline of a slip, from its top left, clockwise, in canvas pixels: its
 *  free corners cut or rounded, its free edges a little rough (a rounded tag
 *  too: only its corners are round, its edges are still paper), an edge
 *  something lies over straight. */
function slipPath(
  ctx: Ctx2D, box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  free: { readonly top: boolean; readonly left: boolean; readonly right: boolean },
  corner: number, round: boolean, seed: number, px: number,
): void {
  const { x: x0, y: y0, w, h } = box
  const random = seeded(seed * 7 + 3)
  const rough = (ax: number, ay: number, bx: number, by: number, wanders: boolean): void => {
    const steps = wanders ? Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / (0.11 * px))) : 1
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const jitter = wanders && i < steps ? (random() - 0.5) * 0.045 * px : 0
      // Across the edge: an edge along x wanders in y, one along y in x.
      const alongX = Math.abs(bx - ax) >= Math.abs(by - ay)
      ctx.lineTo(ax + (bx - ax) * t + (alongX ? 0 : jitter), ay + (by - ay) * t + (alongX ? jitter : 0))
    }
  }
  const tl = free.top && free.left ? corner : 0, tr = free.top && free.right ? corner : 0
  const br = free.right ? corner : 0, bl = free.left ? corner : 0
  const turn = (cx: number, cy: number, x: number, y: number, r: number): void => {
    if (round && r > 0) ctx.quadraticCurveTo(cx, cy, x, y)
    else ctx.lineTo(x, y)
  }
  ctx.beginPath()
  ctx.moveTo(x0 + tl, y0)
  rough(x0 + tl, y0, x0 + w - tr, y0, free.top)
  turn(x0 + w, y0, x0 + w, y0 + tr, tr)
  rough(x0 + w, y0 + tr, x0 + w, y0 + h - br, free.right)
  turn(x0 + w, y0 + h, x0 + w - br, y0 + h, br)
  rough(x0 + w - br, y0 + h, x0 + bl, y0 + h, true)
  turn(x0, y0 + h, x0, y0 + h - bl, bl)
  rough(x0, y0 + h - bl, x0, y0 + tl, free.left)
  turn(x0, y0, x0 + tl, y0, tl)
  ctx.closePath()
}

/** The paper inside a slip's outline: the kit's stock in the window's light,
 *  worn toward its edge; a family's printed rule; the foil of a chosen tag. */
function paintPaper(
  ctx: Ctx2D, box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  tag: TagProps, worn: number, lead: 'left' | 'top', px: number,
): void {
  const { x, y, w, h } = box
  ctx.save()
  ctx.clip()
  ctx.translate(x, y)
  // Lit from the upper left, deeper toward the lower right.
  const fall = paperFall(ctx.createLinearGradient(0, 0, w * 0.6, h), { deep: 0.6 })
  paintPaperStock(ctx, w, h, { tint: fall, worn })
  if (tag.hue) {
    // The family's printed rule along its leading end.
    ctx.fillStyle = rgba(flavourHue(tag.hue), 0.9)
    if (lead === 'left') ctx.fillRect(0, 0, Math.max(2, 0.05 * px), h)
    else ctx.fillRect(0, 0, w, Math.max(2, 0.05 * px))
  }
  if (tag.chosen) {
    // The gilt foil at its far end, cased in the loud ink.
    const foil = Math.max(3, 0.12 * px)
    ctx.fillStyle = BRASS.bright
    if (lead === 'left') ctx.fillRect(w - foil, 0, foil, h)
    else ctx.fillRect(0, h - foil, w, foil)
    ctx.fillStyle = rgba(LOOK.inkLoud, 0.85)
    const line = Math.max(1, 0.02 * px)
    if (lead === 'left') ctx.fillRect(w - foil - line, 0, line, h)
    else ctx.fillRect(0, h - foil - line, w, line)
  }
  ctx.restore()
}

/** A punched hole (the paper's ring round it, the dark of the hole) or a
 *  brass eyelet set through it, at `x`, `y`, radius `r`, in canvas pixels. */
function paintMark(ctx: Ctx2D, mark: TagProps['mark'], x: number, y: number, r: number, look: Pick<Look, 'shadow'>): void {
  if (mark === 'none') return
  ctx.save()
  if (mark === 'eyelet') {
    const ring = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.5)
    ring.addColorStop(0, BRASS.bright)
    ring.addColorStop(0.55, BRASS.base)
    ring.addColorStop(1, BRASS.shade)
    ctx.fillStyle = ring
    ctx.beginPath()
    ctx.arc(x, y, r * 1.45, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.fillStyle = rgba(PAPER.edge, 0.85)
    ctx.beginPath()
    ctx.arc(x, y, r * 1.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = rgba(look.shadow, 0.42)
  ctx.beginPath()
  ctx.arc(x, y, r * (mark === 'eyelet' ? 0.75 : 1), 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/**
 * Paint a slip for a tag, no wider than `most` if its words can be set so:
 * the kit's paper cut at its free corners and a little rough along its free
 * edges, a hairline edge, a soft shadow off its lower right, its mark at its
 * leading end, its words in the given type at the tag's one size, in the part
 * of the slip nothing lies over, on one line or two (`tagLines`), and its
 * note under them. Null where there is nothing to paint with, where there are
 * no words (unless a blank tag is asked for), and where it would be drawn too
 * small to read.
 */
export function paintTag(given: TagDescription, look: Look, options: TagPaint): TagPicture | null {
  const tag = tagOf(given)
  const { px, measure: m = TAG_MEASURE, most = 3.6, cover = {}, type = 'label', seed = 1, drawn, blank = false } = options
  const words = tag.words.trim()
  if (!words && !blank) return null
  if (drawn !== undefined && !(m.font * drawn >= TAG_FLOOR_PX)) return null
  const style: TypeStyle = TYPE[type]
  const font = m.font
  const wordsFont = fontAt(style, font * px)
  const spacing = `${((style.tracking ?? 0) * font * px).toFixed(2)}px`
  const noteStyle = TYPE.caption
  const noteFont = fontAt(noteStyle, font * m.note * px)
  const probe = blankCanvas(1, 1).ctx
  if (!probe) return null
  const wide = (text: string, set = wordsFont, gap = spacing): number => {
    probe.font = set
    spaced(probe, gap)
    return probe.measureText(text).width / px
  }
  const coverTop = cover.top ?? 0, coverLeft = cover.left ?? 0, coverRight = cover.right ?? 0
  const markRoom = tag.mark === 'none' ? 0 : 2 * m.mark * 1.6 + m.pad * 0.5
  // A chosen tag keeps room at its far end for its foil, so no word runs under it.
  const foilRoom = tag.chosen ? 0.16 : 0
  const room = most - 2 * m.pad - coverLeft - coverRight - markRoom - foilRoom
  const lines = words ? tagLines(words, text => wide(text), room) : []
  const notes = tag.note.trim() ? tagLines(tag.note, text => wide(text, noteFont, '0px'), room) : []
  const text = Math.max(0, ...lines.map(line => wide(line)), ...notes.map(line => wide(line, noteFont, '0px')))
  const lineTall = font * m.line
  const noteTall = font * m.note * m.line
  const tall = coverTop + Math.max(1, lines.length) * lineTall + notes.length * noteTall + 2 * m.rise
  const slip = Math.max(tall * 1.3, text + 2 * m.pad + coverLeft + coverRight + markRoom + foilRoom)
  const { far, near } = m.shadow
  const width = slip + far + near, height = tall + far + near
  const surface = blankCanvas(Math.ceil(width * px), Math.ceil(height * px))
  const ctx = surface.ctx
  if (!ctx) return null

  const box = { x: near * px, y: near * px, w: slip * px, h: tall * px }
  const free = { top: coverTop === 0, left: coverLeft === 0, right: coverRight === 0 }
  const round = tag.cut === 'round'
  const outline = (): void => slipPath(ctx, box, free, m.corner * px, round, seed, px)
  ctx.clearRect(0, 0, surface.canvas.width, surface.canvas.height)
  // The slip, with its shadow falling away from the key.
  ctx.save()
  ctx.shadowColor = rgba(look.shadow, 0.28)
  ctx.shadowBlur = 0.07 * px
  ctx.shadowOffsetX = 0.04 * px
  ctx.shadowOffsetY = 0.06 * px
  outline()
  ctx.fillStyle = PAPER.sheet
  ctx.fill()
  ctx.restore()
  outline()
  paintPaper(ctx, box, tag, 0.22, 'left', px)
  outline()
  ctx.strokeStyle = rgba(PAPER.edge, 0.9)
  ctx.lineWidth = Math.max(1, 0.022 * px)
  ctx.stroke()
  // Its mark, at its leading end, in the middle of what nothing lies over.
  const open = coverTop + (tall - coverTop) / 2
  if (tag.mark !== 'none') {
    paintMark(ctx, tag.mark, box.x + (coverLeft + m.pad * 0.6 + m.mark * 1.6) * px, box.y + open * px, m.mark * px, look)
  }
  // The words, in the part of the slip nothing lies over.
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const across = box.x + (coverLeft + markRoom + (slip - coverLeft - coverRight - markRoom - foilRoom) / 2) * px
  ctx.font = wordsFont
  spaced(ctx, spacing)
  ctx.fillStyle = wordsInk(tag)
  lines.forEach((line, i) => {
    ctx.fillText(line, across, box.y + (coverTop + m.rise + (i + 0.5) * lineTall) * px)
  })
  if (notes.length) {
    ctx.font = noteFont
    spaced(ctx, '0px')
    ctx.fillStyle = LOOK.inkPlain
    const below = coverTop + m.rise + Math.max(1, lines.length) * lineTall
    notes.forEach((line, i) => {
      ctx.fillText(line, across, box.y + (below + (i + 0.5) * noteTall) * px)
    })
  }
  return {
    canvas: surface.canvas, width, height, slip, tall, lines, font, notes,
    // The picture runs `near` before the slip and `far` after it, both ways
    // (and down the picture is down the slip).
    offset: { x: (far - near) / 2, y: -(far - near) / 2 },
  }
}

// ── hung from its top ─────────────────────────────────────────────────

/** A tag hung from its top: its size and where its hole is, in units. */
export interface HungTagSize {
  readonly wide: number
  readonly tall: number
  /** From its top to the middle of its hole. */
  readonly hole: number
}

/** How a hung tag's words are fitted, in units: the margin nothing is set
 *  in, the band its hole takes at its top, the words' largest and least
 *  size, the note's largest and its floor. */
export const HUNG_TAG = Object.freeze({
  margin: 0.156, band: 0.5625, hole: 0.094, ring: 0.07, corner: 0.11,
  words: 0.875, wordsLeast: 0.5, note: 0.5, noteFloor: 0.39,
})

/** What a hung tag says and where, in its picture's pixels: its words set
 *  large, and its note under them on one line or two. */
export interface HungTagLayout {
  readonly words: { readonly text: string; readonly font: string; readonly baseline: number; readonly px: number }
  readonly note: { readonly lines: readonly string[]; readonly font: string; readonly baselines: readonly number[]; readonly px: number; readonly tracking: number; readonly direction: TextDirection }
  /** The picture's size, in px. */
  readonly wide: number
  readonly tall: number
}

/**
 * Lay out a hung tag at `px` pixels to its unit: its words (a count, a short
 * word) in the number type, as large as fit across it; its note in the label
 * type, the largest size that sets it in two lines or fewer, never under its
 * floor. Every line inside the tag.
 */
export function layoutHungTag(words: string, note: string, measurer: TextMeasurer, px: number, size: HungTagSize): HungTagLayout {
  const W = Math.round(size.wide * px), H = Math.round(size.tall * px)
  const margin = HUNG_TAG.margin * px
  const room = W - margin * 2
  const least = HUNG_TAG.wordsLeast * px
  let wordsPx = HUNG_TAG.words * px
  const step = px / 32
  while (wordsPx > least && measurer.width(words, textFont(TYPE.number, wordsPx).font) > room) wordsPx -= step
  const wordsFont = textFont(TYPE.number, wordsPx)
  const wordsBaseline = HUNG_TAG.band * px + wordsPx * 0.9
  // The note: the largest size at which it is set in two lines or fewer.
  const floor = HUNG_TAG.noteFloor * px
  let notePx = HUNG_TAG.note * px
  const label = (at: number) => textFont(TYPE.label, at / TYPE.label.size)
  let laid = layoutText(note, label(notePx), room, measurer)
  while (laid.lines.length > 2 && notePx > floor) {
    notePx = Math.max(floor, notePx - px / 64)
    laid = layoutText(note, label(notePx), room, measurer)
  }
  const noteFont = label(notePx)
  const lines = laid.lines.slice(0, 2).map(line => line.text)
  const top = wordsBaseline + notePx * 0.55
  const left = H - margin - top
  const gap = Math.min(noteFont.line, lines.length > 1 ? left / 2 : left)
  const baselines = lines.map((_, at) => top + gap * (at + 0.8))
  return {
    words: { text: words, font: wordsFont.font, baseline: wordsBaseline, px: wordsPx },
    note: { lines, font: noteFont.font, baselines, px: notePx, tracking: laid.tracking, direction: laid.lines[0]?.direction ?? 'ltr' },
    wide: W, tall: H,
  }
}

/**
 * Paint a hung tag into `ctx`, from its origin, as `layout` lays it: the
 * kit's paper with rounded (or cut) corners, worn toward its edge, its hole
 * at its top (a punched hole with its paper ring, or a brass eyelet set
 * through it), its words in the loud ink and its note in the plain ink.
 */
export function paintHungTag(ctx: Ctx2D, layout: HungTagLayout, given: Partial<TagProps>, look: Pick<Look, 'shadow'>, size: HungTagSize): void {
  const tag = tagOf({ words: layout.words.text, ...given })
  const W = layout.wide, H = layout.tall
  const px = W / size.wide
  ctx.clearRect(0, 0, W, H)
  // Room for its rough edge to wander outward without leaving the picture.
  const inset = Math.max(1, px * 0.025)
  const box = { x: inset, y: inset, w: W - inset * 2, h: H - inset * 2 }
  slipPath(ctx, box, { top: true, left: true, right: true }, HUNG_TAG.corner * px, tag.cut === 'round', 1, px)
  paintPaper(ctx, box, tag, 0.5, 'top', px)
  slipPath(ctx, box, { top: true, left: true, right: true }, HUNG_TAG.corner * px, tag.cut === 'round', 1, px)
  // A light edge: the paper's own, never a drawn border.
  ctx.strokeStyle = rgba(PAPER.edge, 0.5)
  ctx.lineWidth = Math.max(1, px / 96)
  ctx.stroke()
  paintMark(ctx, tag.mark, W / 2, size.hole * px, HUNG_TAG.hole * px, look)
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  spaced(ctx, '0px')
  ctx.font = layout.words.font
  ctx.fillStyle = wordsInk(tag)
  ctx.fillText(layout.words.text, W / 2, layout.words.baseline)
  ctx.font = layout.note.font
  spaced(ctx, `${layout.note.tracking}px`)
  ;(ctx as Ctx2D & { direction?: string }).direction = layout.note.direction
  ctx.fillStyle = LOOK.inkPlain
  layout.note.lines.forEach((line, at) => ctx.fillText(line, W / 2, layout.note.baselines[at]!))
  ctx.restore()
}
