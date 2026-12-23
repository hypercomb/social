// revolucionstyle.com/decor/artifacts/ratings/ratings-face.ts
//
// THE BOARD'S FACE, PAINTED: what is printed and inlaid on its top, and the
// wood of its frame, as one picture (ratings-shape.ts `facePicture`).
//
//   - the FRAME, mitred at the corners, its grain running along each side,
//     in the board's own wood (walnut or honey), with a little ray fleck;
//   - the PANEL inside it, pale maple, grain along the rows, set in with a
//     dark seam and a line of brass stringing;
//   - each HOLE, bored, a dark warm hollow, its far wall a shade lighter
//     where the window reaches into it;
//   - under each hole its PIPS, engraved: one to five, the mark a peg in
//     that hole sets. A game board counts in pips, never in a header row;
//   - each row's NAME, engraved and inked: in the panel's left column (the
//     wide form), or across the panel above its own holes (the tall form);
//   - below the top, a STRIP the frame's bevel and sides are cut from, its
//     grain along its length: the frame is the face's own wood.
//
// THE PAINT IS THE BOARD'S OWN; THE WOOD IS THE KIT'S. The wood is the
// look's wood tints and its grain is the wood material's own picture
// (look/materials.ts `paintMaterialMaps('wood')`, the rings and pores every
// wooden thing in the room is made of), laid along each piece as the piece's
// grain runs (`woodMaps`, `layGrain`). The ink is the base look's loud and
// plain inks: a board printed in daylight ink stays so in
// the evening lounge, where only its lamps are dimmer. Inked on the pale
// panel, the loud ink holds about 9:1 and the plain about 5.4:1.
//
// NOTHING IS CUT OFF. A row's name that does not fit at full size is set
// smaller, then over two lines, then drawn narrower, and never clipped (art
// direction, V10). Right-to-left words are set from the right edge.

import { MATERIAL_TINT, TYPE_FAMILY, deepen, rgba as withAlpha, soften, type Hex, type Tier } from '../../look/journal-look.js'
import { MATERIAL_MAP_SIZE, paintMaterialMaps, type MaterialMaps } from '../../look/materials.js'
import { seeded } from '../../kit/lathe.js'
import type { Ctx2D } from '../../kit/canvas-texture.js'
import { paperTile } from '../../kit/parts/paper-stock.js'
import { HOLE, MARKS, PIPS, type BoardLayout, type FacePicture } from './ratings-shape.js'

/** How many pixels of picture a centimetre of the board is painted with, by
 *  tier: sharper than the board is drawn on a desk at 1440 wide (about 43
 *  px a centimetre at its largest), and the same for either form. */
export const FACE_DENSITY = Object.freeze({ high: 54, mid: 34, low: 20 } as const)

/** How the wood's picture is laid: one picture is `along` centimetres
 *  along the grain and `across` across it (its six rings, so a ring every
 *  five millimetres, as a quartered board shows them), and how strongly
 *  it shows over the piece's own tint: fully on the frame, which is the
 *  wood; less on the pale panel, whose grain is quiet and which must never
 *  read past the pale wood (V4). */
export const GRAIN = Object.freeze({ along: 7, across: 3, frame: 1, panel: 0.32 })

/** The woods the board is cut from. */
export type BoardWood = 'pale' | 'honey' | 'walnut'

/** The wood's pictures already painted, by wood, size and seed: pure numbers
 *  from the kit's wood recipe, so every board (and a still's second cast)
 *  shares the painting. Bounded by the three woods, three tiers and the few
 *  seeds a board is cut with. */
const PAINTED_WOOD = new Map<string, MaterialMaps | null>()

/** The wood material's own picture for a board's piece, painted once. */
export function woodMaps(wood: BoardWood, tier: Tier, seed: number): MaterialMaps | null {
  const size = MATERIAL_MAP_SIZE[tier]
  const key = `${wood}|${size}|${seed}`
  if (!PAINTED_WOOD.has(key)) PAINTED_WOOD.set(key, paintMaterialMaps('wood', { tint: wood, size, seed }))
  return PAINTED_WOOD.get(key) ?? null
}

/** How much deeper the panel is painted than the look's pale wood, so that,
 *  lit by the room's key, fill and sky together, it reads as the pale wood
 *  and never past it (V4). */
export const PANEL_DEPTH = 0.1

/** How each row's name is set, as a share of a centimetre of the board: its
 *  size, and the least it is set at before it is broken or pressed. */
export const NAME_SIZE = Object.freeze({
  wide: { px: 0.66, least: 0.46 },
  tall: { px: 0.64, least: 0.46 },
})

/** What the face is painted with. */
export interface FacePaint {
  readonly layout: BoardLayout
  readonly picture: FacePicture
  /** Each row's name, in order. */
  readonly names: readonly string[]
  /** Which board of its kind: the same seed draws the same grain. */
  readonly seed: number
  /** The frame's wood tint. */
  readonly frameWood: Hex
  /** The wood's pictures (`woodMaps`): the frame's and the pale panel's.
   *  Left out (a spec, a page with no canvas), each piece is its tint alone. */
  readonly grain?: { readonly frame: MaterialMaps | null; readonly panel: MaterialMaps | null }
  /** The inks: the base look's, never a room's. */
  readonly inkLoud: Hex
  readonly inkPlain: Hex
}

/** How much lighter than the maple an engraving's lit lip is painted: a
 *  breath, so the key light that brings the panel to the maple's own value
 *  never lifts the lip to white (the lip was 0.65 and clipped at 255). */
export const ENGRAVE_LIGHT = 0.2

/** The face's colours, all from the look's tints. */
export function faceTones(paint: Pick<FacePaint, 'frameWood' | 'inkLoud' | 'inkPlain'>) {
  const pale = MATERIAL_TINT.wood.pale
  const panel = deepen(pale, PANEL_DEPTH)
  return {
    panel,
    frame: paint.frameWood,
    side: deepen(paint.frameWood, 0.06),
    arris: soften(paint.frameWood, 0.3),
    seam: deepen(pale, 0.62),
    stringing: MATERIAL_TINT.brass.base,
    rule: deepen(pale, 0.28),
    holeDeep: deepen(pale, 0.95),
    holeWall: deepen(pale, 0.82),
    holeLit: deepen(pale, 0.58),
    engraveLight: soften(pale, ENGRAVE_LIGHT),
    inkLoud: paint.inkLoud,
    inkPlain: paint.inkPlain,
  }
}

/** Right-to-left words start here. */
const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/

interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/**
 * Lay the wood's picture over what is already filled with its tint, its
 * grain along x (or up the board where `up`): the kit's one wood, turned to
 * run as the piece runs, `GRAIN.along` by `GRAIN.across` centimetres a
 * picture, showing by `strength`. Each piece starts at its own place on the
 * picture (`seed`), so two pieces never show one board. Inside whatever is
 * clipped. With no picture, nothing is laid: the tint stands.
 */
function layGrain(ctx: Ctx2D, box: Box, maps: MaterialMaps | null | undefined, perCm: number, up: boolean, seed: number, strength: number): void {
  const tile = paperTile(maps)
  if (!tile || strength <= 0 || typeof ctx.createPattern !== 'function' || typeof DOMMatrix !== 'function') return
  const pattern = ctx.createPattern(tile, 'repeat')
  if (!pattern?.setTransform) return
  const S = tile.width
  const along = (GRAIN.along * perCm) / S, across = (GRAIN.across * perCm) / S
  const shift = ((seed * 0.618) % 1) * S
  // The picture's rings run along its x; along the board, or turned up it.
  const turn = up ? new DOMMatrix([0, along, -across, 0, box.x, box.y]) : new DOMMatrix([along, 0, 0, across, box.x, box.y])
  pattern.setTransform(turn.translate(shift, shift * 0.37))
  ctx.save()
  ctx.globalAlpha = Math.min(1, strength)
  ctx.fillStyle = pattern
  ctx.fillRect(box.x, box.y, box.w, box.h)
  ctx.restore()
}

/** The ray fleck of a quartered board: short, faint, lighter flakes across
 *  the grain, scattered thin. */
function fleck(ctx: Ctx2D, box: Box, tint: Hex, perCm: number, up: boolean, seed: number): void {
  const random = seeded(seed * 7 + 3)
  const count = Math.round((box.w * box.h) / (perCm * perCm) * 0.9)
  ctx.save()
  ctx.lineCap = 'round'
  for (let i = 0; i < count; i++) {
    const x = box.x + random() * box.w, y = box.y + random() * box.h
    const long = perCm * (0.05 + random() * 0.12)
    ctx.strokeStyle = withAlpha(soften(tint, 0.22), 0.1 + random() * 0.1)
    ctx.lineWidth = Math.max(0.6, perCm * 0.018)
    ctx.beginPath()
    if (up) { ctx.moveTo(x - long / 2, y); ctx.lineTo(x + long / 2, y) } else { ctx.moveTo(x, y - long / 2); ctx.lineTo(x, y + long / 2) }
    ctx.stroke()
  }
  ctx.restore()
}

/** A CSS font in pixels, for a canvas. */
const font = (family: keyof typeof TYPE_FAMILY, weight: number, px: number): string =>
  `${weight} ${Math.round(px * 100) / 100}px ${TYPE_FAMILY[family]}`

/** How words are set to fit a width: their size, their lines, and how much
 *  narrower than drawn they are pressed (1: not at all). */
export interface FittedWords {
  readonly px: number
  readonly lines: readonly string[]
  readonly squeeze: number
}

/**
 * Fit words into `width` by `height` pixels: at `px` if they fit; smaller,
 * down to `least`; then over two lines, broken at the space nearest their
 * middle; then pressed narrower, down to seven tenths; and at last smaller
 * still. Never cut. `measure` answers a line's width at a size.
 */
export function fitWords(words: string, width: number, height: number, px: number, least: number, measure: (line: string, px: number) => number): FittedWords {
  const fits = (lines: readonly string[], size: number): boolean =>
    lines.every(line => measure(line, size) <= width) && lines.length * size * 1.12 <= height
  const one = [words]
  for (let size = px; size >= least - 1e-6; size *= 0.94) if (fits(one, size)) return { px: size, lines: one, squeeze: 1 }
  const spaces = [...words.matchAll(/\s/g)].map(match => match.index ?? 0)
  if (spaces.length) {
    const at = spaces.reduce((best, index) => (Math.abs(index - words.length / 2) < Math.abs(best - words.length / 2) ? index : best))
    const two = [words.slice(0, at).trim(), words.slice(at + 1).trim()]
    for (let size = px; size >= least - 1e-6; size *= 0.94) if (fits(two, size)) return { px: size, lines: two, squeeze: 1 }
  }
  const widest = measure(words, least)
  const squeeze = widest > 0 ? width / widest : 1
  if (squeeze >= 0.7 && least * 1.12 <= height) return { px: least, lines: one, squeeze: Math.min(1, squeeze) }
  // Smaller still, at seven tenths' width: it is written whole, however small.
  let size = least
  while (size > 2 && measure(words, size) * 0.7 > width) size *= 0.94
  return { px: size, lines: one, squeeze: 0.7 }
}

/** Write words engraved: a lit edge under and right of each stroke, where
 *  the window catches the cut, then the ink. */
function engrave(ctx: Ctx2D, fitted: FittedWords, x: number, middle: number, rtl: boolean, family: keyof typeof TYPE_FAMILY, weight: number, ink: Hex, light: Hex): void {
  ctx.save()
  ctx.font = font(family, weight, fitted.px)
  ctx.textBaseline = 'middle'
  ctx.direction = rtl ? 'rtl' : 'ltr'
  ctx.textAlign = rtl ? 'right' : 'left'
  const step = fitted.px * 1.12
  const first = middle - ((fitted.lines.length - 1) * step) / 2
  const offset = Math.max(0.6, fitted.px * 0.05)
  fitted.lines.forEach((line, index) => {
    const y = first + index * step
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(fitted.squeeze, 1)
    ctx.fillStyle = light
    ctx.fillText(line, offset, offset)
    ctx.fillStyle = ink
    ctx.fillText(line, 0, 0)
    ctx.restore()
  })
  ctx.restore()
}

/** A dot engraved: its lit lower edge, then the ink. */
function pip(ctx: Ctx2D, x: number, y: number, radius: number, ink: Hex, light: Hex): void {
  const offset = Math.max(0.5, radius * 0.3)
  ctx.fillStyle = light
  ctx.beginPath(); ctx.arc(x + offset, y + offset, radius, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = ink
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill()
}

/**
 * Paint the face onto `ctx`, `width` by `height` pixels: the board's top
 * inside its bevel over the top share of it (`picture.face`), and the
 * frame's strip under that. Answers how each row's name was set, so a spec
 * or a harness can see that nothing was cut.
 */
export function paintFace(ctx: Ctx2D, width: number, height: number, paint: FacePaint): readonly FittedWords[] {
  const { layout, picture } = paint
  const tones = faceTones(paint)
  const face = layout.face
  const faceHigh = height * picture.face
  const perCm = width / (face.right - face.left)
  const perCmY = faceHigh / (face.top - face.bottom)
  const px = (x: number): number => (x - face.left) * perCm
  const py = (y: number): number => (face.top - y) * perCmY
  const panel = { left: px(layout.panel.left), right: px(layout.panel.right), top: py(layout.panel.top), bottom: py(layout.panel.bottom) }

  ctx.save()
  ctx.clearRect(0, 0, width, height)

  // The frame: mitred, its grain along each side, a little fleck.
  ctx.fillStyle = tones.frame
  ctx.fillRect(0, 0, width, faceHigh)
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0, 0); ctx.lineTo(width, 0); ctx.lineTo(panel.right, panel.top); ctx.lineTo(panel.left, panel.top); ctx.closePath()
  ctx.moveTo(0, faceHigh); ctx.lineTo(width, faceHigh); ctx.lineTo(panel.right, panel.bottom); ctx.lineTo(panel.left, panel.bottom); ctx.closePath()
  ctx.clip()
  layGrain(ctx, { x: 0, y: 0, w: width, h: faceHigh }, paint.grain?.frame, perCm, false, paint.seed, GRAIN.frame)
  fleck(ctx, { x: 0, y: 0, w: width, h: faceHigh }, tones.frame, perCm, false, paint.seed)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  for (const [outer, inner] of [[0, panel.left], [width, panel.right]] as const) {
    ctx.moveTo(outer, 0); ctx.lineTo(inner, panel.top); ctx.lineTo(inner, panel.bottom); ctx.lineTo(outer, faceHigh); ctx.closePath()
  }
  ctx.clip()
  layGrain(ctx, { x: 0, y: 0, w: width, h: faceHigh }, paint.grain?.frame, perCm, true, paint.seed + 1, GRAIN.frame)
  fleck(ctx, { x: 0, y: 0, w: width, h: faceHigh }, tones.frame, perCm, true, paint.seed + 1)
  ctx.restore()
  // The mitres themselves: a hairline of shadow where the two pieces meet.
  ctx.strokeStyle = withAlpha(deepen(tones.frame, 0.5), 0.55)
  ctx.lineWidth = Math.max(1, perCm * 0.025)
  for (const [x0, y0, x1, y1] of [[0, 0, panel.left, panel.top], [width, 0, panel.right, panel.top], [0, faceHigh, panel.left, panel.bottom], [width, faceHigh, panel.right, panel.bottom]] as const) {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke()
  }

  // The panel, its grain along the rows, set in with a seam and stringing.
  ctx.fillStyle = tones.panel
  ctx.fillRect(panel.left, panel.top, panel.right - panel.left, panel.bottom - panel.top)
  ctx.save()
  ctx.beginPath()
  ctx.rect(panel.left, panel.top, panel.right - panel.left, panel.bottom - panel.top)
  ctx.clip()
  layGrain(ctx, { x: panel.left, y: panel.top, w: panel.right - panel.left, h: panel.bottom - panel.top }, paint.grain?.panel, perCm, false, paint.seed + 2, GRAIN.panel)
  ctx.restore()
  // Its light: the window's side a shade brighter, the far corner a shade deeper.
  const wash = ctx.createLinearGradient(panel.left, panel.top, panel.right, panel.bottom)
  wash.addColorStop(0, withAlpha(soften(tones.panel, 0.8), 0.1))
  wash.addColorStop(1, withAlpha(deepen(tones.panel, 0.5), 0.1))
  ctx.fillStyle = wash
  ctx.fillRect(panel.left, panel.top, panel.right - panel.left, panel.bottom - panel.top)
  ctx.strokeStyle = tones.seam
  ctx.lineWidth = Math.max(1, perCm * 0.07)
  ctx.strokeRect(panel.left, panel.top, panel.right - panel.left, panel.bottom - panel.top)
  const inset = perCm * 0.16
  ctx.strokeStyle = tones.stringing
  ctx.lineWidth = Math.max(1, perCm * 0.05)
  ctx.strokeRect(panel.left + inset, panel.top + inset, panel.right - panel.left - 2 * inset, panel.bottom - panel.top - 2 * inset)

  // The rules between the rows.
  ctx.strokeStyle = withAlpha(tones.rule, 0.5)
  ctx.lineWidth = Math.max(1, perCm * 0.025)
  const ruleLeft = panel.left + inset * 2, ruleRight = panel.right - inset * 2
  for (let row = 1; row < layout.rows; row++) {
    const y = py(layout.band(row).top)
    ctx.beginPath(); ctx.moveTo(ruleLeft, y); ctx.lineTo(ruleRight, y); ctx.stroke()
  }

  // The holes: bored, a dark warm hollow, the far wall a shade lighter (the
  // window is upper left, so the wall it reaches is the lower right one).
  // Under each, its pips: as many as the mark it sets.
  const radius = HOLE.radius * perCm * 1.04
  const pipRadius = Math.max(0.8, PIPS.radius * perCm)
  for (let row = 0; row < layout.rows; row++) {
    for (let column = 0; column < MARKS; column++) {
      const at = layout.hole(row, column)
      const x = px(at.x), y = py(at.y)
      const bore = ctx.createRadialGradient(x - radius * 0.22, y - radius * 0.22, radius * 0.1, x, y, radius)
      bore.addColorStop(0, tones.holeDeep)
      bore.addColorStop(0.72, tones.holeWall)
      bore.addColorStop(1, tones.holeLit)
      ctx.fillStyle = bore
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill()
      const count = column + 1
      const pipY = py(at.y - PIPS.below)
      for (let k = 0; k < count; k++) {
        const pipX = px(at.x + (k - (count - 1) / 2) * PIPS.step)
        pip(ctx, pipX, pipY, pipRadius, tones.inkPlain, tones.engraveLight)
      }
    }
  }

  // Each row's name.
  const measure = (family: keyof typeof TYPE_FAMILY, weight: number) => (line: string, size: number): number => {
    ctx.font = font(family, weight, size)
    return ctx.measureText(line).width
  }
  const size = NAME_SIZE[layout.form]
  const fittedNames: FittedWords[] = []
  for (let row = 0; row < layout.rows; row++) {
    const box = layout.label(row)
    const name = paint.names[row] ?? ''
    const rtl = RTL.test(name)
    const room = layout.form === 'tall' ? (box.top - box.bottom) * perCmY : (box.top - box.bottom) * perCmY * 0.62
    const fitted = fitWords(name, (box.right - box.left) * perCm, room, perCm * size.px, perCm * size.least, measure('serif', 600))
    fittedNames.push(fitted)
    engrave(ctx, fitted, rtl ? px(box.right) : px(box.left), py(box.middle), rtl, 'serif', 600, tones.inkLoud, tones.engraveLight)
  }

  // The frame's strip: the bevel's band, then the sides' band, the grain
  // along both, every line of it darker than the wood.
  const [b0, b1] = picture.bevel, [s0] = picture.side
  const bevel = { x: 0, y: b0 * height, w: width, h: (b1 - b0) * height }
  const side = { x: 0, y: s0 * height, w: width, h: height - s0 * height }
  ctx.fillStyle = tones.frame
  ctx.fillRect(bevel.x, bevel.y, bevel.w, bevel.h)
  layGrain(ctx, bevel, paint.grain?.frame, perCm, false, paint.seed + 3, GRAIN.frame)
  ctx.fillStyle = tones.side
  ctx.fillRect(side.x, side.y, side.w, side.h)
  ctx.save()
  ctx.beginPath(); ctx.rect(side.x, side.y, side.w, side.h); ctx.clip()
  layGrain(ctx, side, paint.grain?.frame, perCm, false, paint.seed + 4, GRAIN.frame)
  // The side is the same wood, a shade deeper, turned from the window.
  ctx.fillStyle = withAlpha(tones.side, 0.5)
  ctx.fillRect(side.x, side.y, side.w, side.h)
  ctx.restore()
  // The arris under the bevel catches the light: a fine lighter line.
  ctx.fillStyle = withAlpha(tones.arris, 0.55)
  ctx.fillRect(side.x, side.y, side.w, Math.max(1, perCm * 0.05))
  // Where it meets what it rests on, the wood goes into its own shadow.
  const foot = ctx.createLinearGradient(0, height - perCm * 0.3, 0, height)
  foot.addColorStop(0, withAlpha(deepen(tones.side, 0.5), 0))
  foot.addColorStop(1, withAlpha(deepen(tones.side, 0.5), 0.45))
  ctx.fillStyle = foot
  ctx.fillRect(side.x, height - perCm * 0.3, side.w, perCm * 0.3)

  ctx.restore()
  return fittedNames
}
