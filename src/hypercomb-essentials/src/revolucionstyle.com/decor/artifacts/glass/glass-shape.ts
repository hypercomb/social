// revolucionstyle.com/decor/artifacts/glass/glass-shape.ts
//
// THE GLASS'S SHAPES, AS NUMBERS. Every glass is one outline turned on the
// lathe (kit/lathe.ts): up the outside from the middle of its underside,
// over a rounded lip, and down the inside to the middle of its floor, so its
// wall has a thickness and a heavy base where a real one has. The heavy base
// of a glass without a stem is also drawn as a solid of its own (`baseSlab`),
// so it shows as the weight it is; its lip carries a thin bead the light
// catches (`rimBead`). What it holds is the inside's outline from the floor
// up the wall to a level, open at the top; it is drawn again as that level
// rises (the pour), always hugging the wall. Its top is drawn apart, as a
// disc of one unit across with a meniscus round its edge (`SURFACE_DISC`,
// `MENISCUS`), laid at the level and stretched to the wall there
// (`liquidEdge`), so the top can be the drink seen from above while the
// side is the drink seen through the glass. An ice cube is a small box; a
// head of foam or crema a thin disc on the top.
//
// Units are centimetres. The lathe turns about its X axis; every shape here
// is turned so that axis stands up out of the desk (+z), the glass's base at
// z = 0. Pure: no library, no page.

import { lathe, type LatheArrays, type LatheRing } from '../../kit/lathe.js'
import type { Tier } from '../../look/journal-look.js'

// ── what it can be ────────────────────────────────────────────────────

/** The glasses it can be: a rocks tumbler, a whisky tulip, a balloon
 *  snifter, a wine glass on its stem, a pint, a tall highball and a short
 *  coffee glass. */
export const GLASS_VESSELS = ['tumbler', 'tulip', 'snifter', 'stem', 'pint', 'highball', 'cortado'] as const
export type GlassVessel = (typeof GLASS_VESSELS)[number]

/** The drinks it knows how to pour: every answer of the pairing's starter
 *  list (pairing-starter.json), by id. */
export const PAIRING_DRINKS = [
  'whiskey', 'bourbon', 'scotch', 'rum', 'cognac', 'wine', 'port', 'beer', 'coffee', 'espresso', 'tea', 'water', 'soda',
] as const
export type PairingDrink = (typeof PAIRING_DRINKS)[number]

export const isPairingDrink = (word: unknown): word is PairingDrink =>
  typeof word === 'string' && (PAIRING_DRINKS as readonly string[]).includes(word)

/** One point of an outline: how high above the desk, how far out. */
export interface Ring {
  readonly h: number
  readonly r: number
}

/** One glass, as its outline. */
export interface VesselShape {
  /** The outside, from the edge of its underside up to the outer edge of its rim. */
  readonly outside: readonly Ring[]
  /** The inside, from the inner edge of its rim down to the edge of its floor;
   *  its heights only ever fall. Its first point is as high as the rim. */
  readonly inside: readonly Ring[]
  /** Its outline is a curve through its points (a bowl), not straight runs. */
  readonly curved: boolean
}

const ring = (h: number, r: number): Ring => Object.freeze({ h, r })
const rings = (...points: readonly (readonly [number, number])[]): readonly Ring[] => Object.freeze(points.map(([h, r]) => ring(h, r)))

/** Each glass's outline, in centimetres, as a real one of its kind is made. */
export const VESSELS: Readonly<Record<GlassVessel, VesselShape>> = Object.freeze({
  // A heavy-based rocks glass, a little wider at its rim.
  tumbler: Object.freeze({
    outside: rings([0, 3.55], [0.18, 3.75], [1.4, 3.85], [8.6, 4.15]),
    inside: rings([8.6, 3.9], [1.75, 3.62], [1.45, 3.4], [1.4, 3.1]),
    curved: false,
  }),
  // A nosing glass: a short solid foot, a round bowl, a narrow chimney.
  tulip: Object.freeze({
    outside: rings([0, 2.55], [0.15, 2.7], [0.9, 2.6], [1.6, 1.5], [2.6, 1.55], [3.6, 2.4], [5.0, 3.2], [6.4, 3.25], [8.2, 2.55], [10.2, 2.05], [11.5, 2.2]),
    inside: rings([11.5, 2.0], [10.2, 1.87], [8.2, 2.37], [6.4, 3.07], [5.0, 3.02], [3.8, 2.2], [3.2, 1.2], [3.0, 0.5]),
    curved: true,
  }),
  // A balloon on a short stem, narrowing to its rim.
  snifter: Object.freeze({
    outside: rings([0, 3.5], [0.12, 3.6], [0.35, 3.3], [0.7, 0.55], [2.6, 0.5], [3.1, 1.2], [3.8, 2.8], [5.2, 4.3], [6.6, 4.45], [8.2, 3.9], [9.4, 3.1], [10.2, 2.85]),
    inside: rings([10.2, 2.65], [9.4, 2.92], [8.2, 3.72], [6.6, 4.27], [5.2, 4.12], [3.95, 2.6], [3.45, 1.1], [3.3, 0.4]),
    curved: true,
  }),
  // A wine glass: a broad foot, a long stem, a bowl that closes a little.
  stem: Object.freeze({
    outside: rings([0, 3.7], [0.12, 3.8], [0.3, 3.55], [0.7, 0.5], [8.0, 0.42], [8.6, 0.9], [9.6, 2.6], [11.2, 3.75], [13.5, 3.9], [16.5, 3.55], [19, 3.2]),
    inside: rings([19, 3.02], [16.5, 3.37], [13.5, 3.72], [11.2, 3.57], [9.8, 2.4], [9.1, 0.9], [8.9, 0.3]),
    curved: true,
  }),
  // A shaker pint, flaring evenly from its base.
  pint: Object.freeze({
    outside: rings([0, 2.85], [0.15, 3.0], [0.9, 3.05], [15, 4.4]),
    inside: rings([15, 4.2], [1.15, 2.88], [0.95, 2.7], [0.9, 2.5]),
    curved: false,
  }),
  // A tall straight glass.
  highball: Object.freeze({
    outside: rings([0, 2.95], [0.15, 3.12], [1.1, 3.15], [14, 3.35]),
    inside: rings([14, 3.15], [1.35, 2.97], [1.12, 2.8], [1.1, 2.6]),
    curved: false,
  }),
  // A short coffee glass with a flared heel.
  cortado: Object.freeze({
    outside: rings([0, 2.7], [0.15, 2.9], [1.0, 3.1], [1.6, 2.95], [9.0, 3.45]),
    inside: rings([9.0, 3.25], [1.9, 2.78], [1.65, 2.6], [1.6, 2.4]),
    curved: false,
  }),
})

/** What a drink is poured as: into which glass, how far up from the floor to
 *  the rim, with how much ice, with a head of foam or crema, and whether it
 *  is clear enough to see through. Its colours are the look's (glass-decor.ts
 *  `glassTones`). */
export interface Pour {
  readonly vessel: GlassVessel
  readonly fill: number
  readonly ice: number
  readonly head?: 'foam' | 'crema'
  readonly clear?: boolean
}

export const POURS: Readonly<Record<PairingDrink, Pour>> = Object.freeze({
  whiskey: { vessel: 'tumbler', fill: 0.34, ice: 1 },
  bourbon: { vessel: 'tumbler', fill: 0.38, ice: 1 },
  scotch: { vessel: 'tulip', fill: 0.3, ice: 0 },
  rum: { vessel: 'tumbler', fill: 0.3, ice: 0 },
  cognac: { vessel: 'snifter', fill: 0.22, ice: 0 },
  wine: { vessel: 'stem', fill: 0.3, ice: 0 },
  port: { vessel: 'tulip', fill: 0.34, ice: 0 },
  beer: { vessel: 'pint', fill: 0.86, ice: 0, head: 'foam' },
  coffee: { vessel: 'cortado', fill: 0.74, ice: 0 },
  espresso: { vessel: 'cortado', fill: 0.3, ice: 0, head: 'crema' },
  tea: { vessel: 'cortado', fill: 0.7, ice: 0 },
  // A cube in it, so a glass of water is never taken for an empty one.
  water: { vessel: 'highball', fill: 0.72, ice: 1, clear: true },
  soda: { vessel: 'highball', fill: 0.74, ice: 2 },
} satisfies Record<PairingDrink, Pour>)

/** The glass that stands empty, waiting for a pairing: the house's rocks glass. */
export const EMPTY_VESSEL: GlassVessel = 'tumbler'

// ── measures ──────────────────────────────────────────────────────────

/** How high its rim stands. */
export const heightOf = (shape: VesselShape): number => shape.outside[shape.outside.length - 1]!.h
/** Where its inside's floor is. */
export const floorOf = (shape: VesselShape): number => shape.inside[shape.inside.length - 1]!.h
/** How far out it reaches anywhere. */
export const widestOf = (shape: VesselShape): number => Math.max(...shape.outside.map(point => point.r))
/** How far out it stands on the desk: the widest of its foot. */
export const footOf = (shape: VesselShape): number => Math.max(...shape.outside.filter(point => point.h <= 0.4).map(point => point.r))

/** The room every glass is given across, whatever it is: a little more than
 *  the widest of them, so a narrow glass stands narrower in the same place. */
export const GLASS_ROOM = 10

/** How many steps around a glass is turned in, by the stage's tier. */
export const GLASS_SEGMENTS: Readonly<Record<Tier, number>> = Object.freeze({ high: 48, mid: 36, low: 24 })

/** How far inside the wall what it holds stands, so the two never touch. */
export const LIQUID_INSET = 0.05
/** How far above the floor what it holds starts. */
const LIQUID_LIFT = 0.02
/** The thinnest a smoothed outline may come to: a stem is never cut through. */
const THINNEST = 0.06

// ── outlines ──────────────────────────────────────────────────────────

const catmull = (a: number, b: number, c: number, d: number, t: number): number =>
  0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t)

/** A curve through the points: `steps` more between each two. */
export function smoothed(points: readonly Ring[], steps: number): Ring[] {
  if (points.length < 3 || steps < 1) return [...points]
  const out: Ring[] = []
  const last = points.length - 1
  for (let i = 0; i < last; i++) {
    const p0 = points[Math.max(0, i - 1)]!, p1 = points[i]!, p2 = points[i + 1]!, p3 = points[Math.min(last, i + 2)]!
    out.push(p1)
    for (let s = 1; s <= steps; s++) {
      const t = s / (steps + 1)
      out.push(ring(catmull(p0.h, p1.h, p2.h, p3.h, t), Math.max(THINNEST, catmull(p0.r, p1.r, p2.r, p3.r, t))))
    }
  }
  out.push(points[last]!)
  return out
}

/** The outside and the inside as they are turned: through their points,
 *  curved where the glass is a bowl. */
export function outlinesOf(shape: VesselShape): { readonly outside: readonly Ring[]; readonly inside: readonly Ring[] } {
  if (!shape.curved) return { outside: shape.outside, inside: shape.inside }
  return { outside: smoothed(shape.outside, 3), inside: smoothed(shape.inside, 3) }
}

/** How many points the lip is rounded with, between the outside and the inside. */
const LIP_STEPS = 5

/** The whole outline of the glass: up the outside from the middle of its
 *  underside, over its lip, and down the inside to the middle of its floor. */
export function glassOutline(shape: VesselShape): Ring[] {
  const { outside, inside } = outlinesOf(shape)
  const top = outside[outside.length - 1]!, mouth = inside[0]!
  const middle = (top.r + mouth.r) / 2, half = (top.r - mouth.r) / 2
  const lip: Ring[] = []
  for (let s = 1; s < LIP_STEPS; s++) {
    const angle = (s / LIP_STEPS) * Math.PI
    lip.push(ring(top.h + half * Math.sin(angle), middle + half * Math.cos(angle)))
  }
  return [ring(0, 0), ...outside, ...lip, ...inside, ring(floorOf(shape), 0)]
}

/** The inside from its floor up, each height higher than the last. */
function insideUp(shape: VesselShape): Ring[] {
  const up = [...outlinesOf(shape).inside].reverse()
  const out: Ring[] = []
  for (const point of up) if (!out.length || point.h > out[out.length - 1]!.h + 1e-6) out.push(point)
  return out
}

/** How far out the inside is at a height. */
export function insideAt(shape: VesselShape, h: number): number {
  const up = insideUp(shape)
  if (h <= up[0]!.h) return up[0]!.r
  for (let i = 1; i < up.length; i++) {
    const a = up[i - 1]!, b = up[i]!
    if (h <= b.h) return a.r + ((b.r - a.r) * (h - a.h)) / (b.h - a.h)
  }
  return up[up.length - 1]!.r
}

/** How high a fill stands: that share of the way from the floor to the rim. */
export const levelOf = (shape: VesselShape, fill: number): number =>
  floorOf(shape) + Math.max(0, Math.min(1, fill)) * (heightOf(shape) - floorOf(shape))

/** How far out what it holds reaches at a level: to the wall, a breath inside it. */
export const liquidEdge = (shape: VesselShape, level: number): number => Math.max(0, insideAt(shape, level) - LIQUID_INSET)

/**
 * What the glass holds, filled to `full`, as its outline: from the middle of
 * its underside, out along the floor, and up the wall to the edge of its
 * top. The top itself is drawn apart (`SURFACE_DISC`). Always the same
 * number of points, so drawn lower (`liquidAt`) it is the same shape with
 * its top brought down.
 */
export function liquidOutline(shape: VesselShape, full: number): Ring[] {
  const up = insideUp(shape)
  const bottom = up[0]!.h + LIQUID_LIFT
  const wall = up.filter(point => point.h > bottom && point.h < full).map(point => ring(point.h, Math.max(0, point.r - LIQUID_INSET)))
  return [ring(bottom, 0), ring(bottom, liquidEdge(shape, bottom)), ...wall, ring(full, liquidEdge(shape, full))]
}

/** The same outline with its top brought down to `level`: every point above
 *  it comes onto the top's edge, so it follows the wall at every level. */
export function liquidAt(shape: VesselShape, outline: readonly Ring[], level: number): Ring[] {
  const edge = liquidEdge(shape, level)
  return outline.map(point => (point.h > level ? ring(level, edge) : point))
}

/** The top of what it holds, one unit across and facing up: laid at the
 *  level and stretched to `liquidEdge` there. */
export const SURFACE_DISC: readonly Ring[] = Object.freeze([ring(0, 1), ring(0, 0)])

/** How high, in centimetres, the top climbs the wall where it meets it. */
export const MENISCUS_RISE = 0.09

/** The meniscus: where the top climbs the wall, its last few hundredths of a
 *  unit, facing up and in. Laid and stretched as the disc is. */
export const MENISCUS: readonly Ring[] = Object.freeze([ring(MENISCUS_RISE, 1), ring(MENISCUS_RISE * 0.3, 0.975), ring(0.004, 0.93)])

/** The heavy base of a glass without a stem, as a solid of its own inside its
 *  foot: from just above its underside to just under the inside's floor, a
 *  little in from the outside. None for a glass on a stem, whose foot is thin. */
export function baseSlab(shape: VesselShape): Ring[] | null {
  if (shape.curved) return null
  const floor = floorOf(shape)
  if (floor < 0.6) return null
  const low = 0.05, high = floor - 0.05
  const outside = (h: number): number => {
    const up = shape.outside
    for (let i = 1; i < up.length; i++) {
      const a = up[i - 1]!, b = up[i]!
      if (h <= b.h) return a.r + ((b.r - a.r) * (h - a.h)) / Math.max(1e-9, b.h - a.h)
    }
    return up[up.length - 1]!.r
  }
  const floorEdge = shape.inside[shape.inside.length - 1]!.r
  return [ring(low, 0), ring(low, outside(low) - 0.1), ring(high, Math.min(floorEdge, outside(high)) - 0.08), ring(high, 0)]
}

/** How far the bead stands off the lip. */
const BEAD_OFF = 0.02

/** A thin bead along the top of the lip, a hair above it: the line the light
 *  catches on a rim. From its outer side across to its inner side, so it
 *  faces up and out. */
export function rimBead(shape: VesselShape): Ring[] {
  const { outside, inside } = outlinesOf(shape)
  const top = outside[outside.length - 1]!, mouth = inside[0]!
  const middle = (top.r + mouth.r) / 2, half = (top.r - mouth.r) / 2 + BEAD_OFF
  const out: Ring[] = []
  for (let s = 0; s <= 4; s++) {
    const angle = Math.PI * (0.32 + (0.36 * s) / 4)
    out.push(ring(top.h + half * Math.sin(angle), middle + half * Math.cos(angle)))
  }
  return out
}

/** A head of foam or crema on the top: a thin disc, a little domed. */
export function headOutline(shape: VesselShape, level: number, depth: number): Ring[] {
  const under = Math.max(floorOf(shape) + 0.05, level - depth)
  const r = (h: number): number => Math.max(0, insideAt(shape, h) - LIQUID_INSET - 0.01)
  const rim = ring(level + 0.06, r(level))
  return [ring(under, 0), ring(under, r(under)), rim, rim, ring(level + 0.14, r(level) * 0.6), ring(level + 0.16, 0)]
}

// ── arrays ────────────────────────────────────────────────────────────

export interface ShapeArrays {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly uvs: Float32Array
  readonly indices: Uint32Array
}

/** Lathe axes to the desk's: the lathe's axis stands up out of the desk. */
function standUp(arrays: LatheArrays): ShapeArrays {
  const swap = (values: Float32Array): Float32Array => {
    const out = new Float32Array(values.length)
    for (let i = 0; i < values.length; i += 3) {
      out[i] = values[i + 1]!
      out[i + 1] = values[i + 2]!
      out[i + 2] = values[i]!
    }
    return out
  }
  return { positions: swap(arrays.positions), normals: swap(arrays.normals), uvs: arrays.uvs, indices: arrays.indices }
}

/** An outline turned on the lathe, standing on the desk. */
export function turned(outline: readonly Ring[], segments: number): ShapeArrays {
  const profile: LatheRing[] = outline.map(point => ({ x: point.h, r: point.r }))
  return standUp(lathe(profile, segments))
}

/** Only the positions of an outline turned, written into `into` (the same
 *  number of points as it was made with). */
export function turnInto(into: Float32Array, outline: readonly Ring[], segments: number): void {
  const made = turned(outline, segments).positions
  into.set(made.subarray(0, Math.min(made.length, into.length)))
}

/** A cube of ice: six faces, each its own four corners, facing out. */
export function iceCube(size: number): ShapeArrays {
  const half = size / 2
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = []
  const faces: readonly (readonly [readonly number[], readonly number[], readonly number[]])[] = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  ]
  for (const [n, u, v] of faces) {
    const base = positions.length / 3
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      positions.push((n[0]! + u[0]! * a + v[0]! * b) * half, (n[1]! + u[1]! * a + v[1]! * b) * half, (n[2]! + u[2]! * a + v[2]! * b) * half)
      normals.push(n[0]!, n[1]!, n[2]!)
      uvs.push((a + 1) / 2, (b + 1) / 2)
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}

/** How many triangles some arrays draw. */
export const triangles = (arrays: Pick<ShapeArrays, 'indices'>): number => arrays.indices.length / 3

/** Where the cubes float: on the top, a little apart, each turned its own way
 *  about the upright, and each tipped (`tip`, radians) so one face leans
 *  toward the light and stands proud of the top. */
export function icePlaces(shape: VesselShape, level: number, count: number, size: number): { x: number; y: number; z: number; turn: number; tip: number }[] {
  const room = Math.max(0, insideAt(shape, level) - LIQUID_INSET - size * 0.75)
  const out: { x: number; y: number; z: number; turn: number; tip: number }[] = []
  for (let i = 0; i < count; i++) {
    // On the near side of the top, clear of the window's glint toward the key.
    const angle = count > 1 ? -0.55 - i * 1.9 : -0.75
    const away = count > 1 ? room * 0.55 : room * 0.3
    out.push({ x: Math.cos(angle) * away, y: Math.sin(angle) * away, z: level - size * 0.12, turn: 0.5 + i * 0.9, tip: 0.3 + i * 0.08 })
  }
  return out
}
