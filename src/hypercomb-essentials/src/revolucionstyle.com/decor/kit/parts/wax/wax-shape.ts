// revolucionstyle.com/decor/kit/parts/wax/wax-shape.ts
//
// THE PUDDLE OF WAX, AS A SHAPE (W3-R05). What a wax mark stands in, in the
// room: the wax let fall on something and pressed. A soft back where it lies,
// a wide uneven edge where it spread, a rim raised where the die met it, and
// the recess the die's face left, which the face's picture (wax-paint.ts)
// is laid in. Cut from the seal's puddle (artifacts/seal/seal-decor.ts), the
// one the audit kept; the stamp's pressed wax is the same puddle, lower and
// wider in its face (documentation/journal-traits-and-units.md, 2.5).
//
// It lies on its back at z = 0 and faces the viewer (+z), as a flat quad
// does (kit/parts/flat-quad.ts), so whoever stands it needs no turn: the
// lathe's axis is laid along z here. Pure numbers: an artifact hands the
// arrays to whatever 3D library the frame lends it.

import { lathe, ringNoise, type LatheArrays, type LatheRing } from '../../lathe.js'
import { flatQuad } from '../flat-quad.js'
import { WAX_FACE } from './wax.js'

export interface WaxPuddleOptions {
  /** How far it spread from its middle, at the most. Default 1. */
  readonly radius?: number
  /** How thick it lies, back to rim. Default 0.28. */
  readonly thick?: number
  /** The die's face, as a part of `radius`. Default `WAX_FACE`. */
  readonly face?: number
  /** How finely it is turned. Default 40. */
  readonly turns?: number
  /** How its edge ran (`waxSeed`): no two puddles run the same. Default 0. */
  readonly seed?: number
  /** How far its edge wanders, as a part of where it is. Default 0.07. */
  readonly wander?: number
}

/** How far the rim's lip reaches, for a face of `face`: past the face, short
 *  of the spread edge below it. */
const lipOf = (face: number): number => face + (0.95 - face) * 0.6

/** Where the recess the die left lies, as a part of the puddle's thickness. */
const RECESS = 0.775
/** Where the face's picture is laid: a breath above the recess. */
const FACE_AT = 0.78

const settled = (options: WaxPuddleOptions): Required<WaxPuddleOptions> => ({
  radius: options.radius ?? 1,
  thick: options.thick ?? 0.28,
  face: Math.min(0.9, Math.max(0.3, options.face ?? WAX_FACE)),
  turns: options.turns ?? 40,
  seed: options.seed ?? 0,
  wander: options.wander ?? 0.07,
})

/**
 * The puddle's outline, turned about its axis: each ring's height above its
 * back (`x`, along the axis) and its reach (`r`), both in a puddle of
 * radius 1 and thickness `thick`, its face at `face`.
 */
export function waxPuddleProfile(options: WaxPuddleOptions = {}): LatheRing[] {
  const { thick: h, face: F } = settled(options)
  const lip = lipOf(F)
  return [
    { x: 0, r: 0 },
    { x: 0, r: 0.8 },
    { x: 0.2 * h, r: 0.97 },
    { x: 0.5 * h, r: 1 },
    { x: 0.8 * h, r: 0.95 },
    { x: h, r: lip },
    { x: h, r: F + 0.04 },
    { x: RECESS * h, r: F },
    { x: RECESS * h, r: 0 },
  ]
}

/** Lay a lathe's axis (x) along z, facing the viewer: the turn a seal used
 *  to be stood with (`rotation.y = -π/2`), done once in the numbers. */
function alongZ(arrays: LatheArrays): LatheArrays {
  const positions = new Float32Array(arrays.positions.length)
  const normals = new Float32Array(arrays.normals.length)
  for (let k = 0; k < positions.length; k += 3) {
    positions[k] = -arrays.positions[k + 2]!
    positions[k + 1] = arrays.positions[k + 1]!
    positions[k + 2] = arrays.positions[k]!
    normals[k] = -arrays.normals[k + 2]!
    normals[k + 1] = arrays.normals[k + 1]!
    normals[k + 2] = arrays.normals[k]!
  }
  return { ...arrays, positions, normals }
}

/** The puddle, its back at z = 0, facing the viewer: its spread edge wanders
 *  by its seed; the lip, the rim and the face's recess stay true, where the
 *  die met it, so the edge never runs inside the rim. */
export function waxPuddle(options: WaxPuddleOptions = {}): LatheArrays {
  const o = settled(options)
  const rings = waxPuddleProfile(o).map(ring => ({ x: ring.x, r: ring.r * o.radius }))
  const edge = (lipOf(o.face) + 0.005) * o.radius
  return alongZ(lathe(rings, o.turns, (x, angle, r) => r > edge ? r * (1 + ringNoise(x / Math.max(o.thick, 1e-6), angle, o.seed) * o.wander) : r))
}

/** How high above the puddle's back the face's picture lies. */
export const waxFaceHeight = (options: WaxPuddleOptions = {}): number => settled(options).thick * FACE_AT

/** How far the face reaches from the middle. */
export const waxFaceRadius = (options: WaxPuddleOptions = {}): number => {
  const o = settled(options)
  return o.face * o.radius
}

/** The square the face's picture is laid on, in the recess, facing the
 *  viewer. Its picture is cut to a circle (wax-paint.ts `paintWaxFace`). */
export function waxFace(options: WaxPuddleOptions = {}): LatheArrays {
  const side = waxFaceRadius(options) * 2
  return flatQuad(side, side, { at: [0, 0, waxFaceHeight(options)] })
}
