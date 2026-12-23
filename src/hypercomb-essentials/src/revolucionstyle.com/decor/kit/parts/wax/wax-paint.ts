// revolucionstyle.com/decor/kit/parts/wax/wax-paint.ts
//
// THE WAX MARK, PAINTED (W3-R05). One painter for every wax picture the
// journal shows on a canvas: the face of a seal and of the stamp's pressed
// wax, the stamp's brass die (the same marks, cut mirrored, in brass), the
// small wax on the back of the stamp's card, the tick on a chosen card. Cut
// from the seal's face painter (artifacts/seal/seal-decor.ts), the one the
// audit kept (documentation/journal-traits-and-units.md, 2.5).
//
// HOW IT IS LIT. The wax is lit from the upper left, where the look's key
// falls: its crown toward the key's light (never toward the paper, which is
// dark in the evening), its far edge toward the shadow. Wax is never one
// tone: a few soft clouds where it cooled unevenly (`set`); still soft
// (`fresh`), it has fewer, and the window shines on its crown.
//
// HOW THE DIE'S MARKS STAND. Each mark is drawn three times: a shade below
// and to the right of it (away from the key), a light edge above and to the
// left, then the mark itself. The rim and the beads are the wax's own colour
// lifted toward the light; the emblem is picked out in the plate, so it
// reads at shelf size (plate on the name red, the look's pairing for words
// on wax). On the die everything raised is the brass's bright.
//
// SPREAD, for a picture with no puddle under it (a page, a card's back): the
// wax runs past the die that pressed it, an uneven edge round a raised rim.
// In the room the puddle is a shape (wax-shape.ts), and the picture is only
// the die's face.
//
// EVERY COLOUR IS THE LOOK'S: the name red, its plate, its key light and its
// shadow, and the brass's material tints.

import type { Ctx2D } from '../../canvas-texture.js'
import { blankCanvas } from '../../canvas-texture.js'
import { ringNoise, seeded } from '../../lathe.js'
import { LOOK, MAP_DATA, MATERIAL_TINT, TYPE_FAMILY, deepen, mix, rgba, type Look } from '../../../look/journal-look.js'
import { hexagonPath } from '../hexagon.js'
import {
  WAX_DIE, WAX_FACE, WAX_HEXAGON, WAX_TICK_POINTS, waxEmblemOf, waxLetterSize, waxLetters, waxOf,
  type WaxDevice, type WaxMark,
} from './wax.js'

/** What the mark is pressed into: wax, or the brass of the die that presses it. */
export type WaxMedium = 'wax' | 'die'

export interface WaxPaintOptions {
  /** The look it is lit in. Default: the daylight look. */
  readonly look?: Look
  /** Wax (the default), or the brass die. */
  readonly as?: WaxMedium
  /** Cut mirrored, as a die carries its marks so the wax reads them true. */
  readonly mirrored?: boolean
  /** How its wax clouded and its puddle ran (`waxSeed`). Default 0. */
  readonly seed?: number
  /** Paint the puddle round the face: an uneven spread edge and a raised
   *  rim, for a picture with nothing under it. Default false: the die's
   *  face fills the circle. */
  readonly spread?: boolean
}

/** The colours a medium is painted in, from the look. */
interface Inks {
  readonly field: string
  readonly crown: string
  readonly edge: string
  readonly shade: string
  readonly light: string
  readonly ring: string
  readonly emblem: string
}

function inksOf(look: Look, as: WaxMedium): Inks {
  if (as === 'die') {
    const field = MATERIAL_TINT.brass.shade
    return {
      field, crown: mix(field, MATERIAL_TINT.brass.bright, 0.35), edge: deepen(field, 0.35, look),
      shade: deepen(field, 0.45, look), light: mix(MATERIAL_TINT.brass.bright, look.lightKey, 0.3),
      ring: MATERIAL_TINT.brass.bright, emblem: MATERIAL_TINT.brass.bright,
    }
  }
  const field = look.nameRed
  return {
    field, crown: mix(field, look.lightKey, 0.2), edge: deepen(field, 0.32, look),
    shade: deepen(field, 0.55, look), light: mix(field, look.lightKey, 0.45),
    ring: mix(field, look.lightKey, 0.3), emblem: look.plate,
  }
}

// ── the die's marks ───────────────────────────────────────────────────

/** Draw a device on the die's square of 100 (the brush already scaled to
 *  it). A part that cannot be drawn here (no Path2D) is left out, never half
 *  drawn. */
function drawDevice(ctx: Ctx2D, device: WaxDevice): void {
  const Path = (globalThis as { Path2D?: typeof Path2D }).Path2D
  for (const part of device) {
    if ('dot' in part) {
      const [x, y, r] = part.dot
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      continue
    }
    if (!Path) continue
    const shape = new Path(part.path)
    if (part.line) {
      ctx.lineWidth = part.line
      ctx.stroke(shape)
    } else ctx.fill(shape, 'evenodd')
  }
}

/** The rim's ring and the beads inside it. */
function drawRing(ctx: Ctx2D): void {
  ctx.lineWidth = WAX_DIE.rimLine
  ctx.beginPath()
  ctx.arc(50, 50, WAX_DIE.rim, 0, Math.PI * 2)
  ctx.stroke()
  for (let i = 0; i < WAX_DIE.count; i++) {
    const a = (i / WAX_DIE.count) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(50 + Math.cos(a) * WAX_DIE.beads, 50 + Math.sin(a) * WAX_DIE.beads, WAX_DIE.bead, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** The emblem the die carries (wax.ts `waxEmblemOf`). */
function drawEmblem(ctx: Ctx2D, mark: WaxMark): void {
  const emblem = waxEmblemOf(mark)
  if (emblem === 'none') return
  if (emblem === 'device') { drawDevice(ctx, waxOf(mark).device!); return }
  if (emblem === 'hexagon') {
    ctx.lineWidth = WAX_HEXAGON.line
    hexagonPath(ctx, 50, 50, WAX_HEXAGON.outer)
    ctx.stroke()
    hexagonPath(ctx, 50, 50, WAX_HEXAGON.inner)
    ctx.fill()
    return
  }
  if (emblem === 'tick') {
    ctx.lineWidth = WAX_TICK_POINTS.line
    ctx.beginPath()
    WAX_TICK_POINTS.at.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
    return
  }
  const letters = waxLetters(waxOf(mark).initials)
  const size = waxLetterSize(letters)
  ctx.font = `600 ${size}px ${TYPE_FAMILY.serif}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(letters, 50, 50 + size * 0.04)
}

/** What the die pressed, drawn in `ink` on whatever is under it, on a square
 *  `S` px across at (left, top): the ring and beads where it has them, and
 *  the emblem (or `only` one of the two). Called for the picture and for the
 *  relief alike, so the two cannot disagree. */
function dieMarks(
  ctx: Ctx2D, left: number, top: number, S: number, mark: WaxMark, ink: string,
  options: { readonly shift?: number; readonly only?: 'ring' | 'emblem'; readonly mirrored?: boolean } = {},
): void {
  const { shift = 0, only, mirrored = false } = options
  ctx.save()
  ctx.translate(left + shift, top + shift)
  ctx.scale(S / 100, S / 100)
  if (mirrored) {
    ctx.translate(100, 0)
    ctx.scale(-1, 1)
  }
  ctx.fillStyle = ink
  ctx.strokeStyle = ink
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (only !== 'emblem' && waxOf(mark).beads) drawRing(ctx)
  if (only !== 'ring') drawEmblem(ctx, mark)
  ctx.restore()
}

// ── the face ──────────────────────────────────────────────────────────

/** The die's face, `f` px from its middle at (x, y): the wax lit from the
 *  key, its clouds, the die's marks raised. Clipped to its circle, unless
 *  `bleed`, which lays the lit field over its whole square too. */
function paintDieFace(ctx: Ctx2D, x: number, y: number, f: number, mark: WaxMark, inks: Inks, look: Look, options: WaxPaintOptions & { readonly bleed?: boolean }): void {
  const fresh = waxOf(mark).pressed === 'fresh'
  const seed = options.seed ?? 0
  ctx.save()
  if (!options.bleed) {
    ctx.beginPath()
    ctx.arc(x, y, f, 0, Math.PI * 2)
    ctx.clip()
  }
  // Lit from the upper left, as the key falls.
  const lit = ctx.createRadialGradient?.(x - f * 0.38, y - f * 0.45, f * 0.08, x, y, f * 1.05)
  if (lit) {
    lit.addColorStop(0, inks.crown)
    lit.addColorStop(0.55, inks.field)
    lit.addColorStop(1, inks.edge)
    ctx.fillStyle = lit
  } else ctx.fillStyle = inks.field
  ctx.fillRect(x - f, y - f, f * 2, f * 2)
  // Never one tone: a few soft clouds where it cooled unevenly.
  if (options.as !== 'die') {
    const random = seeded(seed + 7)
    const clouds = fresh ? 4 : 9
    for (let i = 0; i < clouds; i++) {
      const cx = x - f + random() * f * 2, cy = y - f + random() * f * 2, r = f * 2 * (0.08 + random() * 0.16)
      const cloud = ctx.createRadialGradient?.(cx, cy, 0, cx, cy, r)
      if (!cloud) break
      cloud.addColorStop(0, rgba(random() < 0.5 ? deepen(inks.field, 0.2, look) : mix(inks.field, look.lightKey, 0.1), fresh ? 0.2 : 0.35))
      cloud.addColorStop(1, rgba(inks.field, 0))
      ctx.fillStyle = cloud
      ctx.fillRect(x - f, y - f, f * 2, f * 2)
    }
  }
  // The die's marks: shade, light edge, then the mark.
  const S = f * 2
  const step = Math.max(1, S * 0.008)
  const mirrored = !!options.mirrored
  const left = x - f, top = y - f
  dieMarks(ctx, left, top, S, mark, rgba(inks.shade, 0.75), { shift: step, mirrored })
  dieMarks(ctx, left, top, S, mark, rgba(inks.light, 0.7), { shift: -step, mirrored })
  dieMarks(ctx, left, top, S, mark, inks.ring, { only: 'ring', mirrored })
  dieMarks(ctx, left, top, S, mark, inks.emblem, { only: 'emblem', mirrored })
  // Still soft, the window shines on its crown.
  if (fresh) {
    const shine = ctx.createRadialGradient?.(x - f * 0.42, y - f * 0.5, 0, x - f * 0.42, y - f * 0.5, f * 0.36)
    if (shine) {
      shine.addColorStop(0, rgba(look.lightKey, 0.5))
      shine.addColorStop(1, rgba(look.lightKey, 0))
      ctx.fillStyle = shine
      ctx.fillRect(x - f, y - f, f * 2, f * 2)
    }
  }
  // The wax's own dark edge where it meets the rim.
  ctx.strokeStyle = rgba(deepen(inks.field, 0.5, look), 0.5)
  ctx.lineWidth = Math.max(1, S * 0.02)
  ctx.beginPath()
  ctx.arc(x, y, f - S * 0.012, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

/** The puddle's uneven edge, `r` px from (x, y) at the most, as it ran. */
export function waxSpreadEdge(x: number, y: number, r: number, seed: number, steps = 48): [number, number][] {
  const points: [number, number][] = []
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const reach = r * (0.94 + 0.06 * ringNoise(0.4, a, seed))
    points.push([x + Math.cos(a) * reach, y + Math.sin(a) * reach])
  }
  return points
}

/** The puddle round the face: its uneven edge, lit from the key, and the rim
 *  raised where the die met it. */
function paintSpread(ctx: Ctx2D, x: number, y: number, r: number, f: number, inks: Inks, seed: number): void {
  ctx.save()
  ctx.beginPath()
  waxSpreadEdge(x, y, r, seed).forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
  ctx.closePath()
  const lit = ctx.createRadialGradient?.(x - r * 0.36, y - r * 0.42, r * 0.06, x, y, r * 1.02)
  if (lit) {
    lit.addColorStop(0, inks.crown)
    lit.addColorStop(0.6, inks.field)
    lit.addColorStop(1, inks.edge)
    ctx.fillStyle = lit
  } else ctx.fillStyle = inks.field
  ctx.fill()
  // The rim: lit on the side toward the key, shaded on the side away.
  const rim = f + (r - f) * 0.3
  ctx.lineWidth = Math.max(1, (r - f) * 0.3)
  const nudge = Math.max(0.5, r * 0.015)
  ctx.strokeStyle = rgba(inks.shade, 0.4)
  ctx.beginPath()
  ctx.arc(x + nudge, y + nudge, rim, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = rgba(inks.light, 0.35)
  ctx.beginPath()
  ctx.arc(x - nudge, y - nudge, rim, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = inks.field
  ctx.lineWidth = Math.max(1, (r - f) * 0.26)
  ctx.beginPath()
  ctx.arc(x, y, rim, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

// ── the painter ───────────────────────────────────────────────────────

/**
 * Paint a wax mark in the circle `r` px around (x, y) of `ctx`, over what is
 * there. With `spread`, the circle holds the whole puddle and the die's face
 * is the middle of it (`WAX_FACE`); without, the face fills the circle.
 * Nothing is painted outside the circle. The brush is handed back as given.
 */
export function paintWax(ctx: Ctx2D, x: number, y: number, r: number, mark: WaxMark = {}, options: WaxPaintOptions = {}): void {
  if (!(r > 0)) return
  const look = options.look ?? LOOK
  const inks = inksOf(look, options.as ?? 'wax')
  if (options.spread) {
    paintSpread(ctx, x, y, r, r * WAX_FACE, inks, options.seed ?? 0)
    paintDieFace(ctx, x, y, r * WAX_FACE, mark, inks, look, options)
  } else paintDieFace(ctx, x, y, r, mark, inks, look, options)
}

/**
 * A square picture `S` px across of a wax mark, for a face in the room: the
 * die's face filling its circle. `edge: 'clip'` (the default) leaves the
 * corners clear, for a square face whose corners are cut away; `'bleed'`
 * lays the lit wax over them too, for a disc that shows the circle alone and
 * must find no clear pixel at its rim.
 */
export function paintWaxFace(ctx: Ctx2D, S: number, mark: WaxMark = {}, options: WaxPaintOptions & { readonly edge?: 'clip' | 'bleed' } = {}): void {
  const bleed = options.edge === 'bleed'
  const look = options.look ?? LOOK
  ctx.clearRect?.(0, 0, S, S)
  paintDieFace(ctx, S / 2, S / 2, bleed ? S / 2 : S / 2 - 1, mark, inksOf(look, options.as ?? 'wax'), look, { ...options, bleed, spread: false })
}

/**
 * The face's relief, 0 (the wax) to 1 (a raised mark), on a square `S`
 * across, softened at its edges so the marks have a bevel to catch the
 * light: what a normal map is made from. Null where a canvas cannot be read
 * back.
 */
export function paintWaxRelief(S: number, mark: WaxMark = {}, mirrored = false): Float32Array | null {
  let ctx: Ctx2D | null = null
  try { ctx = blankCanvas(S, S).ctx } catch { return null }
  if (!ctx) return null
  ctx.fillStyle = MAP_DATA.none
  ctx.fillRect(0, 0, S, S)
  ctx.filter = `blur(${Math.max(1, Math.round(S / 180))}px)`
  dieMarks(ctx, 0, 0, S, mark, MAP_DATA.full, { mirrored })
  ctx.filter = 'none'
  let pixels: Uint8ClampedArray
  try { pixels = ctx.getImageData(0, 0, S, S).data } catch { return null }
  const relief = new Float32Array(S * S)
  for (let i = 0; i < relief.length; i++) relief[i] = pixels[i * 4]! / 255
  return relief
}
