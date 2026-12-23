// revolucionstyle.com/decor/artifacts/cutter/cutter-shadow.ts
//
// THE CUTTER'S SHADOW ON THE DESK, TOUCHING: the cutter's own shape, never
// its box (rubric V5).
//
// The kit's contact shadow (look/light.ts `makeContactShadow`) is cast from
// a rectangle or an oval. A cutter is neither: its body has the cigar's hole
// through it, where the desk must show lit, and each arm ends in a finger
// loop with a hole of its own. And its arms move: squeezed, both come in. So
// it is cast here from FOOTPRINTS, each a distance from its outline
// (negative inside), the way the kit casts its own: the same two layers (a
// tight core moved a little away from the key, a wider penumbra trailing
// after it), at the same strengths and offsets (`contactShadowLayers`), in
// the look's shadow colour (`look.shadow`), unlit, laid on the desk. Only the
// mask's shape is the cutter's.
//
//   body     the housing with its hole: a ring, so the desk shows lit through
//            the hole and only the body's own crescent of shadow falls in it,
//            on the side away from the key
//   arm      one per side, in that arm's own frame: the arm from the body's
//            side out, and its finger loop as a ring, one footprint, so the
//            two never lie over each other. The maker moves it with its arm.
//
// Each footprint casts once, so no two of its shadows lie over each other
// where they show: the arm's starts at the body's side, where the body
// covers the join.
//
// The mask is numbers (`paintFootprintMask`); `makeFootprintShadow` makes the
// quads from what the 3D library lends. No colour is named here: the mask is
// the look's "changes nothing" white, the colour is the look's shadow.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import { MAP_DATA, toNumber, type Look, type Tier } from '../../look/journal-look.js'
import { contactShadowLayers, type ContactShadowLayer } from '../../look/light.js'
import { BLADE, BODY, roundedRectDistance } from './cutter-shape.js'

type Pixi3D = typeof import('@pixi/3d')
type PixiLib = typeof import('pixi.js')

/** A shape on the desk a shadow is cast from: how far a point is outside
 *  it (negative inside), and how far it reaches from its middle each way. */
export interface Footprint {
  /** What it is the footprint of: the same name is the same shape, so its
   *  painted masks are kept and painted once (`maskOf`). */
  readonly name: string
  readonly distance: (x: number, y: number) => number
  /** Its middle, in the frame it is laid in. */
  readonly middle: { readonly x: number; readonly y: number }
  /** How far it reaches from its middle, each way. */
  readonly half: { readonly x: number; readonly y: number }
}

/** How far inside the edges a footprint is drawn: a shadow is cast from
 *  a little inside what casts it, so it never shows past a straight edge. */
export const FOOT_IN = 0.1

/** The body's footprint: its rounded block, less the cigar's hole. */
export function bodyFootprint(): Footprint {
  const B = BODY
  const hw = B.halfWidth - FOOT_IN, hh = B.halfHeight - FOOT_IN, corner = B.corner - FOOT_IN
  const hole = B.hole + FOOT_IN
  return {
    name: 'body',
    distance: (x, y) => Math.max(roundedRectDistance(x, y, hw, hh, corner), hole - Math.hypot(x, y)),
    middle: { x: 0, y: 0 },
    half: { x: hw, y: hh },
  }
}

/** Where an arm's shadow starts, back from its blade's edge: at the body's
 *  side while it stands open, so the body covers where the two shadows meet. */
export const ARM_FROM = BODY.halfWidth - BLADE.open - FOOT_IN

/**
 * One arm's footprint, in that arm's own frame (its blade's edge at x = 0):
 * the arm from the body's side to its loop, and the loop as a ring round its
 * finger hole, one shape. The left arm runs to -x; the right is it turned over.
 */
export function armFootprint(hand: 'left' | 'right'): Footprint {
  const B = BLADE
  const sign = hand === 'left' ? -1 : 1
  const from = ARM_FROM, to = B.loop - B.loopInner - FOOT_IN
  const outer = B.loopOuter - FOOT_IN, inner = B.loopInner + FOOT_IN
  const halfArm = B.arm - FOOT_IN
  const middleX = (from + B.loop + outer) / 2
  const halfX = (B.loop + outer - from) / 2
  return {
    name: `arm:${hand}`,
    distance: (x, y) => {
      const along = x * sign
      // The arm, a straight bar from the body's side to inside its loop.
      const bar = Math.max(Math.abs(along - (from + to) / 2) - (to - from) / 2, Math.abs(y) - halfArm)
      const round = Math.hypot(along - B.loop, y)
      const ring = Math.max(round - outer, inner - round)
      return Math.min(bar, ring)
    },
    middle: { x: sign * middleX, y: 0 },
    half: { x: halfX, y: outer },
  }
}

/** How fine a footprint's mask is, along its longer side, by tier: the
 *  core's (it draws the hole's edge); the penumbra, softer, is half as fine. */
export const FOOT_MASK_SIZE: Readonly<Record<Tier, number>> = Object.freeze({ high: 128, mid: 64, low: 32 })

/** Masks already painted, by footprint and size: pure numbers derived from
 *  the shape alone, so every cutter (and a still's second cast) shares the
 *  painting and makes only its own textures from them. Bounded by the few
 *  footprints, layers and tiers there are. */
const PAINTED = new Map<string, Uint8Array>()

/** A footprint's mask, painted once (`paintFootprintMask`). Its textures
 *  are made from it and never write to it. */
export function maskOf(foot: Footprint, width: number, depth: number, soft: number, columns: number, rows: number): Uint8Array {
  const key = [foot.name, width.toFixed(4), depth.toFixed(4), soft.toFixed(4), columns, rows].join('|')
  const known = PAINTED.get(key)
  if (known) return known
  const painted = paintFootprintMask(foot, width, depth, soft, columns, rows)
  PAINTED.set(key, painted)
  return painted
}

/** The next power of two at or above `n`, at least 4. */
const pow2 = (n: number): number => Math.max(4, 2 ** Math.ceil(Math.log2(Math.max(1, n))))

/**
 * A footprint's soft mask over a box `width` by `depth` about its middle:
 * full where it is more than `soft` inside, falling smoothly to nothing
 * `soft` outside its edge. The look's "changes nothing" white, so the
 * shadow's colour is all the colour there is. Numbers only.
 */
export function paintFootprintMask(
  foot: Footprint, width: number, depth: number, soft: number, columns: number, rows: number,
): Uint8Array {
  const out = new Uint8Array(columns * rows * 4)
  const full = toNumber(MAP_DATA.full)
  const r = (full >> 16) & 255, g = (full >> 8) & 255, b = full & 255
  const s = Math.max(1e-3, soft)
  for (let row = 0; row < rows; row++) {
    // The texture's first row is its top: the desk's +y.
    const y = foot.middle.y + (0.5 - (row + 0.5) / rows) * depth
    for (let column = 0; column < columns; column++) {
      const x = foot.middle.x + ((column + 0.5) / columns - 0.5) * width
      const t = Math.min(1, Math.max(0, (foot.distance(x, y) + s) / (2 * s)))
      const fade = 1 - t * t * (3 - 2 * t)
      const at = (row * columns + column) * 4
      out[at] = r; out[at + 1] = g; out[at + 2] = b
      out[at + 3] = Math.round(fade * fade * 255)
    }
  }
  return out
}

/** How soft each of the kit's two layers is cast, at least, and how much of
 *  the softness the kit gives a box of the same size the core keeps: a
 *  little tighter than the box's, since it is cast from the shape itself and
 *  not from a box shrunk inside it. The penumbra keeps all of the box's. */
const CORE_SOFT = 0.09
const CORE_OF_KIT = 0.7
const PENUMBRA_SOFT = 0.3

/** A footprint's shadow, made: a node to lay on the desk under what casts it. */
export interface FootprintShadow {
  readonly node: P.Container3D
  readonly layers: readonly ContactShadowLayer[]
  /** Its masks' memory, with a third more for their smaller copies. */
  readonly textureBytes: number
  /** Release it all. A second call does nothing. */
  destroy(): void
}

/**
 * Cast a footprint's touching shadow, as the kit casts a box's: the kit's
 * own layers (where each lies and how strong), each a quad in the look's
 * shadow colour through a mask of the footprint's own shape.
 */
export function makeFootprintShadow(
  lent: { readonly pixi: PixiLib; readonly p3d: Pixi3D },
  rig: { readonly fall: (height: number) => { readonly x: number; readonly y: number }; readonly look: Pick<Look, 'shadow'> },
  foot: Footprint,
  options: { readonly lift: number; readonly tier?: Tier },
): FootprintShadow {
  const { pixi, p3d } = lent
  const tier: Tier = options.tier === 'low' || options.tier === 'mid' ? options.tier : 'high'
  const layers = contactShadowLayers(rig, { width: foot.half.x * 2, depth: foot.half.y * 2, lift: options.lift, level: 'contact', round: false, tier })
  const node = new p3d.Container3D()
  const things: { destroy(): void }[] = []
  const masks: Texture[] = []
  let bytes = 0
  const shade = toNumber(rig.look.shadow)
  layers.forEach((layer, index) => {
    if (layer.alpha <= 0) return
    // How far the kit's layer spreads round a box of this size (its layer
    // less the box's plateau): the core is the footprint softened by most of
    // that, the penumbra spreads round it as far as the kit's spreads.
    const spread = (layer.width - foot.half.x * 2 * (index === 0 ? 0.72 : 0.8)) / 2
    const soft = index === 0 ? Math.max(CORE_SOFT, spread * CORE_OF_KIT) : Math.max(PENUMBRA_SOFT, spread)
    const width = foot.half.x * 2 + soft * 2 + 0.1, depth = foot.half.y * 2 + soft * 2 + 0.1
    const long = index === 0 ? FOOT_MASK_SIZE[tier] : FOOT_MASK_SIZE[tier] / 2
    const columns = width >= depth ? long : pow2((long * width) / depth)
    const rows = depth > width ? long : pow2((long * depth) / width)
    const mask: Texture = new pixi.Texture({
      source: new pixi.BufferImageSource({
        resource: maskOf(foot, width, depth, soft, columns, rows),
        width: columns,
        height: rows,
        format: 'rgba8unorm',
        autoGenerateMipmaps: true,
        scaleMode: 'linear',
        mipmapFilter: 'linear',
        addressMode: 'clamp-to-edge',
      }),
    })
    masks.push(mask)
    bytes += Math.round(columns * rows * 4 * (4 / 3))
    const geometry = new p3d.PlaneGeometry({ width, height: depth })
    const material = new p3d.FlatMaterial({ baseColor: shade, baseColorTexture: mask, alphaMode: 'blend', alpha: layer.alpha, fog: false })
    things.push(geometry, material)
    const quad = new p3d.Mesh3D({ geometry, material, parent: node, castShadow: false, receiveShadow: false })
    quad.eventMode = 'none'
    // Where the kit lays this layer, from under the footprint's middle; the
    // later layer a hair in front, so the two are drawn in a fixed order.
    quad.position.set(foot.middle.x + layer.x, foot.middle.y + layer.y, index * 1e-3)
  })
  let gone = false
  return {
    node,
    layers,
    textureBytes: bytes,
    destroy(): void {
      if (gone) return
      gone = true
      try { node.destroy({ children: true }) } catch { /* already gone */ }
      for (const thing of things) { try { thing.destroy() } catch { /* already gone */ } }
      for (const mask of masks) { try { mask.destroy(true) } catch { /* already gone */ } }
    },
  }
}
