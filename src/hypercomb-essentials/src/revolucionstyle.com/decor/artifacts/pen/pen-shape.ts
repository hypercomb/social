// revolucionstyle.com/decor/artifacts/pen/pen-shape.ts
//
// THE FOUNTAIN PEN'S SHAPES, AND WHERE THEY LIE, AS NUMBERS. No renderer and
// no colour: pen-decor.ts hands these arrays to the 3D library it is lent and
// paints them in the look.
//
// UNITS ARE CENTIMETRES, a pen's own size, so the proportions are a real
// pen's: 13.4 from the end knob to the nib's tip, 1.3 across the barrel, a
// cap of 6.4 that is a little wider than the barrel it slides over.
//
// THE PEN'S OWN FRAME. Built along +x, the end knob at 0 and the nib's tip at
// `PEN.length`; y across; z up, out of the desk, so the nib's face and its
// slit look at the viewer. The cap has its own frame: its crown at 0, its
// mouth at `CAP.length`, its clip on top (+z).
//
// THE DESK FRAME. x right, y up the screen, z toward the viewer, as the stage
// has it: a desk seen from above. The floor the pen lies on is z = 0. At rest
// the pen lies on a diagonal, its nib to the lower left (`REST_TURN`), so the
// key light, which comes from the upper left, runs a highlight the whole
// length of the barrel; the pen's middle is the desk's middle. Its cap lies
// beside it, to the lower right, or is posted on its end.
//
// THE POSES. A pose is where the pen's PIVOT (a point near the nib, where a
// hand would hold it to write) is on the desk, how far it is turned in the
// plane of the desk (`turn`), and how far its end is tipped up toward the
// viewer about the pivot (`tilt`). The meshes hang from two nodes, the outer
// one placed at the pivot and turned, the inner one tilted, so a point p of
// the pen is at `pivot + Rz(turn) * Ry(tilt) * (p - (PEN.pivot, 0, 0))`; the
// cap hangs the same way from its crown (`place`).

import { lathe, type LatheArrays, type LatheRing } from '../../kit/lathe.js'
import type { Tier } from '../../look/journal-look.js'

/** The arrays of one shape, as the 3D library's geometry takes them. */
export type ShapeArrays = LatheArrays

export interface Point3 { readonly x: number; readonly y: number; readonly z: number }

// ── what it varies by ─────────────────────────────────────────────────

/** What a pen can be filled with: the look's pen inks (MATERIAL_TINT.ink). */
export const PEN_INKS = Object.freeze(['sepia', 'blue-black', 'oxblood', 'forest'] as const)
export type PenInk = (typeof PEN_INKS)[number]

/** The nib's grade: how wide a line its tip lays down. */
export const PEN_NIBS = Object.freeze(['fine', 'medium', 'broad', 'stub'] as const)
export type PenNib = (typeof PEN_NIBS)[number]

/** Where the cap rests while the pen does: laid beside it, or posted on its end. */
export const PEN_CAPS = Object.freeze(['beside', 'posted'] as const)
export type PenCap = (typeof PEN_CAPS)[number]

// ── the pen's measures ────────────────────────────────────────────────

export const PEN = Object.freeze({
  /** From the end knob to the nib's tip. */
  length: 13.4,
  /** The barrel at its widest: how high its axis lies off the desk. */
  radius: 0.66,
  /** Its middle, which lies on the desk's middle at rest. */
  middle: 6.7,
  /** Where a hand holds it to write, just behind the nib. It turns and tips
   *  about here, so the nib stays over the page while the end rises. */
  pivot: 12.9,
})

export const CAP = Object.freeze({
  length: 6.4,
  /** At its widest, by the mouth. */
  radius: 0.755,
  /** Posted: where its crown stands along the pen, past the end knob. It
   *  goes on 2.9 deep, over the barrel's end. */
  posted: -3.5,
  /** Laid beside: where its crown lies along the pen, and how far to the
   *  pen's side (+y, to the lower right of it at rest) its axis lies. */
  along: 0.7,
  side: 1.95,
  /** How far its clip stands above it. */
  clip: 0.24,
  /** How high it rises on its way between beside and posted. */
  arc: 1.4,
})

/** The nib: where it comes out of the section, and how long it is. */
export const NIB = Object.freeze({ from: 10.45, length: 2.95 })

/** The nib's breather hole, along the nib as a part of its length, and its
 *  radius in cm; the slit runs from it to the tip. */
export const BREATHER = Object.freeze({ at: 0.36, radius: 0.075 })
export const SLIT = Object.freeze({ half: 0.012 })

/** How each grade ends: the half width of its tip, the bead of ink that
 *  hangs from it while it writes, and whether it is cut square (a stub). */
export const NIB_TIP: Readonly<Record<PenNib, { readonly half: number; readonly bead: number; readonly square: boolean }>> = Object.freeze({
  fine: { half: 0.026, bead: 0.045, square: false },
  medium: { half: 0.045, bead: 0.06, square: false },
  broad: { half: 0.08, bead: 0.08, square: false },
  stub: { half: 0.115, bead: 0.07, square: true },
})

/** How finely each tier turns and grids the shapes. */
export const PEN_SEGMENTS: Readonly<Record<Tier, { readonly around: number; readonly along: number; readonly across: number; readonly small: number }>> = Object.freeze({
  high: { around: 48, along: 30, across: 14, small: 16 },
  mid: { around: 36, along: 22, across: 12, small: 12 },
  low: { around: 24, along: 14, across: 8, small: 8 },
})

// ── outlines turned on the lathe ──────────────────────────────────────

const at = (x: number, r: number): LatheRing => ({ x, r })

/** The ink window: a band of the barrel set a little in under the lacquer,
 *  where the ink is seen through long slots of glass between gilt bars
 *  (pen-decor.ts paints it). It runs from `from` to `to` along the pen, at
 *  `radius`, and has `slots` slots round it, one of them facing up out of the
 *  desk (`facing`, a part of the way round, as the lathe's `u` runs). */
export const WINDOW = Object.freeze({ from: 6.5, to: 8.3, radius: 0.622, slots: 3, facing: 0.25 })

/** The end knob and the barrel up to the ink window. The knob is domed and
 *  meets the barrel under a gilt ring. */
export const BODY_REAR: readonly LatheRing[] = Object.freeze([
  at(0, 0), at(0.015, 0.16), at(0.05, 0.3), at(0.12, 0.42), at(0.24, 0.51), at(0.42, 0.565), at(0.7, 0.592), at(1.1, 0.6), at(1.44, 0.6),
  at(1.46, 0.586), at(1.63, 0.586), at(1.65, 0.618),
  at(2.4, 0.634), at(3.4, 0.648), at(4.6, 0.657), at(5.8, 0.659), at(WINDOW.from, 0.656),
])

/** The window's outline: stepped in from the barrel at each end. */
export const BODY_WINDOW: readonly LatheRing[] = Object.freeze([
  at(WINDOW.from, 0.656), at(WINDOW.from + 0.03, WINDOW.radius), at(WINDOW.to - 0.03, WINDOW.radius), at(WINDOW.to, 0.647),
])

/** The barrel after the window, the section the fingers hold, its lip, and
 *  its face, from which the nib and the feed come out. */
export const BODY_FRONT: readonly LatheRing[] = Object.freeze([
  at(WINDOW.to, 0.647), at(8.45, 0.646), at(8.66, 0.644), at(8.68, 0.62), at(8.88, 0.6), at(9.3, 0.588), at(9.8, 0.562), at(10.25, 0.528),
  at(10.55, 0.518), at(10.7, 0.53), at(10.8, 0.53), at(10.86, 0.505), at(10.9, 0.45), at(10.9, 0),
])

/** The gilt rings of the body, each standing a little proud of the lacquer
 *  either side of it: where the knob meets the barrel, where the barrel
 *  meets the section, and at the section's lip. */
export const BODY_RINGS: readonly (readonly LatheRing[])[] = Object.freeze([
  [at(1.43, 0.59), at(1.445, 0.63), at(1.645, 0.63), at(1.66, 0.6)],
  [at(8.64, 0.635), at(8.66, 0.662), at(8.87, 0.662), at(8.89, 0.592)],
  [at(10.68, 0.52), at(10.7, 0.542), at(10.85, 0.542), at(10.87, 0.495)],
])

/** The cap's shell: a flat crown (the mark is inlaid there), the body, the
 *  lip of its mouth, and a little of its inside. */
export const CAP_SHELL: readonly LatheRing[] = Object.freeze([
  at(0, 0), at(0, 0.36), at(0.03, 0.45), at(0.1, 0.56), at(0.22, 0.65), at(0.4, 0.7), at(0.7, 0.722), at(1.1, 0.728), at(2.2, 0.736),
  at(3.4, 0.744), at(4.6, 0.75), at(5.8, 0.754), at(6.3, 0.755), at(6.36, 0.742), at(6.4, 0.7), at(6.4, 0.672), at(5.4, 0.672),
])

/** The cap's gilt: the ring at the crown that holds the clip, the wide band,
 *  and a thin ring by the mouth. */
export const CAP_RINGS: readonly (readonly LatheRing[])[] = Object.freeze([
  [at(0.92, 0.715), at(0.94, 0.746), at(1.08, 0.746), at(1.1, 0.72)],
  [at(4.98, 0.74), at(5.0, 0.772), at(5.72, 0.772), at(5.74, 0.745)],
  [at(5.9, 0.745), at(5.92, 0.772), at(6.02, 0.772), at(6.04, 0.748)],
])

/** The feed under the nib, its axis a little below the pen's. */
export const FEED: readonly LatheRing[] = Object.freeze([
  at(10.8, 0.36), at(11.4, 0.34), at(12.0, 0.29), at(12.45, 0.22), at(12.68, 0.14), at(12.74, 0.06), at(12.75, 0),
])
export const FEED_DROP = 0.12

/** The outline's radius at `x`, read between its rings: where a part laid
 *  on a shape (the clip on the cap) sits. */
export function radiusAt(profile: readonly LatheRing[], x: number): number {
  let best = 0
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1]!, b = profile[i]!
    if (b.x <= a.x) continue
    if (x >= a.x && x <= b.x) return a.r + ((b.r - a.r) * (x - a.x)) / (b.x - a.x)
    if (x > b.x) best = b.r
  }
  return best
}

/** A ball turned on the lathe, its middle at the origin. */
function ballRings(radius: number, rings: number): LatheRing[] {
  return Array.from({ length: rings + 1 }, (_, k) => {
    const turn = (Math.PI * k) / rings
    return at(-radius * Math.cos(turn), k === 0 || k === rings ? 0 : radius * Math.sin(turn))
  })
}

/** The same arrays, moved. */
function moved(arrays: ShapeArrays, by: Point3): ShapeArrays {
  const positions = new Float32Array(arrays.positions)
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] += by.x; positions[i + 1] += by.y; positions[i + 2] += by.z
  }
  return { ...arrays, positions }
}

// ── the nib ───────────────────────────────────────────────────────────

/** Its shoulders run straight to here (a part of its length), then curve in to the tip. */
const SHOULDER = 0.2
/** Half its width at the shoulders, around the curve, in cm. */
const SHOULDER_HALF = 0.57

/** Half the nib's width around its curve, at `u` of its length (0 where it
 *  comes out of the section, 1 at the tip). */
export function nibHalf(u: number, nib: PenNib): number {
  const tip = NIB_TIP[nib]
  if (u <= SHOULDER) return SHOULDER_HALF
  const t = Math.min(1, (u - SHOULDER) / (1 - SHOULDER))
  // A stub keeps its width for the last tenth and is cut square there.
  const run = tip.square ? Math.min(1, t / 0.9) : t
  return tip.half + (SHOULDER_HALF - tip.half) * Math.cos((run * Math.PI) / 2) ** 0.8
}

/** How the nib curves round the feed at `u`, and how far its axis has
 *  dropped below the pen's: it narrows and bends down to the tip. */
const nibCurve = (u: number): number => 0.47 - 0.2 * u
const nibDrop = (u: number): number => -0.32 * u ** 1.6

/** A point of the nib: `u` along it, `v` across it from one edge (-1) to the other (1). */
export function nibPoint(u: number, v: number, nib: PenNib): Point3 {
  const curve = nibCurve(u)
  const turn = (v * nibHalf(u, nib)) / curve
  return { x: NIB.from + NIB.length * u, y: curve * Math.sin(turn), z: nibDrop(u) + curve * Math.cos(turn) }
}

/** Where the bead of ink hangs, under the tip, in the pen's frame. */
export function beadAt(nib: PenNib): Point3 {
  return { x: NIB.from + NIB.length - 0.02, y: 0, z: nibDrop(1) + nibCurve(1) - NIB_TIP[nib].bead * 0.7 }
}

const sub = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const cross = (a: Point3, b: Point3): Point3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })

/** The nib as a curved plate: `along` steps down its length, `across` steps
 *  over its width. Its face looks up out of the desk. `u` of its picture
 *  runs across it, `v` along it, as `paintNib` paints. */
export function nibArrays(nib: PenNib, along: number, across: number): ShapeArrays {
  const rows = along + 1, cols = across + 1
  const positions = new Float32Array(rows * cols * 3)
  const normals = new Float32Array(rows * cols * 3)
  const uvs = new Float32Array(rows * cols * 2)
  const indices = new Uint32Array(along * across * 6)
  const step = 1e-3
  for (let i = 0; i < rows; i++) {
    const u = i / along
    for (let j = 0; j < cols; j++) {
      const v = (j / across) * 2 - 1
      const p = nibPoint(u, v, nib)
      const k = i * cols + j
      positions[k * 3] = p.x; positions[k * 3 + 1] = p.y; positions[k * 3 + 2] = p.z
      const du = sub(nibPoint(Math.min(1, u + step), v, nib), nibPoint(Math.max(0, u - step), v, nib))
      const dv = sub(nibPoint(u, Math.min(1, v + step), nib), nibPoint(u, Math.max(-1, v - step), nib))
      const n = cross(du, dv)
      const length = Math.hypot(n.x, n.y, n.z) || 1
      normals[k * 3] = n.x / length; normals[k * 3 + 1] = n.y / length; normals[k * 3 + 2] = n.z / length
      uvs[k * 2] = (v + 1) / 2
      uvs[k * 2 + 1] = u
    }
  }
  let w = 0
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * cols + j, b = a + cols, c = b + 1, d = a + 1
      indices[w++] = a; indices[w++] = b; indices[w++] = c
      indices[w++] = a; indices[w++] = c; indices[w++] = d
    }
  }
  return { positions, normals, uvs, indices }
}

/** The colours a nib is painted from, as 0..255 channels, handed in by the
 *  artifact from the look. */
export interface NibInks {
  readonly face: readonly [number, number, number]
  readonly line: readonly [number, number, number]
  readonly deep: readonly [number, number, number]
}

/** The distance from a point to a hexagon's outline (flat top and bottom),
 *  `apothem` from its middle to each side; negative inside. */
function hexDistance(x: number, y: number, apothem: number): number {
  const kx = -0.8660254, ky = 0.5, kz = 0.5773503
  let px = Math.abs(x), py = Math.abs(y)
  const dot = Math.min(kx * px + ky * py, 0)
  px -= 2 * dot * kx; py -= 2 * dot * ky
  const clampX = Math.max(-kz * apothem, Math.min(kz * apothem, px))
  const dx = px - clampX, dy = py - apothem
  return Math.hypot(dx, dy) * Math.sign(dy)
}

/**
 * The nib's pictures, as numbers: its face (RGBA, the breather hole and the
 * slit cut out of it as clear), and its relief (0..1, 0.5 flat), `size` each
 * way. Measured in centimetres on the nib, so the hole is round and the
 * lines keep their width however the nib narrows:
 *
 *   an engraved border a little in from its edge, down to the hole;
 *   the Hypercomb hexagon on its shoulders;
 *   two scroll lines either side of the hole;
 *   the breather hole, with a raised rim; and the slit from it to the tip.
 */
export function paintNib(nib: PenNib, size: number, inks: NibInks): { albedo: Uint8Array; relief: Float32Array } {
  const albedo = new Uint8Array(size * size * 4)
  const relief = new Float32Array(size * size)
  const holeX = BREATHER.at * NIB.length
  for (let row = 0; row < size; row++) {
    const u = (row + 0.5) / size
    const half = nibHalf(u, nib)
    const x = NIB.length * u
    for (let column = 0; column < size; column++) {
      const v = ((column + 0.5) / size) * 2 - 1
      const y = v * half
      let tone: readonly [number, number, number] = inks.face
      let alpha = 255
      let rise = 0.5
      const edge = half - Math.abs(y)
      // The bevel at its edge, which catches the light differently.
      if (edge < 0.035) { tone = inks.line; rise = 0.5 - (0.035 - edge) * 6 }
      // The engraved border, from the shoulders to the hole.
      if (x > 0.35 && x < holeX && Math.abs(edge - 0.1) < 0.012) { tone = inks.line; rise = 0.3 }
      // The hexagon, on its shoulders.
      if (Math.abs(hexDistance(x - 0.62, y, 0.15)) < 0.013) { tone = inks.line; rise = 0.3 }
      // The scrolls either side of the hole.
      if (x > holeX - 0.35 && x < holeX + 0.6) {
        const curl = 0.2 + 0.05 * Math.sin((x - holeX) * 9)
        if (Math.abs(Math.abs(y) - curl) < 0.011) { tone = inks.line; rise = 0.32 }
      }
      // The breather hole and its rim.
      const fromHole = Math.hypot(x - holeX, y)
      if (fromHole < BREATHER.radius) alpha = 0
      else if (fromHole < BREATHER.radius + 0.028) { tone = inks.deep; rise = 0.66 }
      // The slit, from the hole to the tip, a shade darker either side.
      if (x > holeX) {
        if (Math.abs(y) < SLIT.half) alpha = 0
        else if (Math.abs(y) < SLIT.half + 0.016) { tone = inks.deep; rise = 0.42 }
      }
      const at = row * size + column
      albedo[at * 4] = tone[0]; albedo[at * 4 + 1] = tone[1]; albedo[at * 4 + 2] = tone[2]; albedo[at * 4 + 3] = alpha
      relief[at] = Math.max(0, Math.min(1, rise))
    }
  }
  return { albedo, relief }
}

// ── the clip, the crown's mark, the tray ──────────────────────────────

/** The clip's stations along the cap: where, how high above it, how wide. */
const CLIP_STATIONS = Object.freeze([
  { x: 0.86, lift: 0, half: 0.16 },
  { x: 1.0, lift: 0.05, half: 0.16 },
  { x: 1.25, lift: 0.11, half: 0.155 },
  { x: 1.7, lift: 0.14, half: 0.15 },
  { x: 2.6, lift: 0.15, half: 0.14 },
  { x: 3.5, lift: 0.145, half: 0.13 },
  { x: 4.2, lift: 0.13, half: 0.12 },
  { x: 4.55, lift: 0.1, half: 0.11 },
])
const CLIP_THICK = 0.06
/** The ball at the clip's end, where it touches the cap. */
const CLIP_BALL = Object.freeze({ x: 4.62, radius: 0.11 })

/** The clip: a strip along the top of the cap, its face and its two sides. */
export function clipArrays(): ShapeArrays {
  const n = CLIP_STATIONS.length
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = []
  const top = (k: number): number => radiusAt(CAP_SHELL, CLIP_STATIONS[k]!.x) + CLIP_STATIONS[k]!.lift + CLIP_THICK
  const push = (x: number, y: number, z: number, n3: Point3, u: number, v: number): number => {
    positions.push(x, y, z); normals.push(n3.x, n3.y, n3.z); uvs.push(u, v)
    return positions.length / 3 - 1
  }
  const run = CLIP_STATIONS[n - 1]!.x - CLIP_STATIONS[0]!.x
  // Its face.
  const face: [number, number][] = []
  for (let k = 0; k < n; k++) {
    const s = CLIP_STATIONS[k]!, before = CLIP_STATIONS[Math.max(0, k - 1)]!, after = CLIP_STATIONS[Math.min(n - 1, k + 1)]!
    const slope = (top(Math.min(n - 1, k + 1)) - top(Math.max(0, k - 1))) / (after.x - before.x || 1)
    const length = Math.hypot(slope, 1)
    const up = { x: -slope / length, y: 0, z: 1 / length }
    const v = (s.x - CLIP_STATIONS[0]!.x) / run
    face.push([push(s.x, -s.half, top(k), up, 0, v), push(s.x, s.half, top(k), up, 1, v)])
  }
  for (let k = 0; k < n - 1; k++) {
    const [a, d] = face[k]!, [b, c] = face[k + 1]!
    indices.push(a, b, c, a, c, d)
  }
  // Its sides.
  for (const side of [1, -1]) {
    const out = { x: 0, y: side, z: 0 }
    const edge: [number, number][] = []
    for (let k = 0; k < n; k++) {
      const s = CLIP_STATIONS[k]!
      const v = (s.x - CLIP_STATIONS[0]!.x) / run
      edge.push([push(s.x, side * s.half, top(k) - CLIP_THICK, out, 0, v), push(s.x, side * s.half, top(k), out, 0.1, v)])
    }
    for (let k = 0; k < n - 1; k++) {
      const [low, high] = edge[k]!, [nextLow, nextHigh] = edge[k + 1]!
      if (side > 0) indices.push(low, high, nextHigh, low, nextHigh, nextLow)
      else indices.push(low, nextHigh, high, low, nextLow, nextHigh)
    }
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}

/** The ball at the clip's end, in the cap's frame. */
export function clipBallArrays(rings: number, around: number): ShapeArrays {
  const z = radiusAt(CAP_SHELL, CLIP_BALL.x) + CLIP_BALL.radius * 0.55
  return moved(lathe(ballRings(CLIP_BALL.radius, rings), around), { x: CLIP_BALL.x, y: 0, z })
}

/** The Hypercomb mark, a gilt hexagon inlaid in the flat of the crown,
 *  facing out along the cap (-x). */
export function crownMarkArrays(radius = 0.27): ShapeArrays {
  const positions = [-0.004, 0, 0], normals = [-1, 0, 0], uvs = [0.5, 0.5], indices: number[] = []
  for (let k = 0; k < 6; k++) {
    const turn = (Math.PI / 3) * k
    positions.push(-0.004, -radius * Math.cos(turn), radius * Math.sin(turn))
    normals.push(-1, 0, 0)
    uvs.push(0.5 - 0.5 * Math.cos(turn), 0.5 + 0.5 * Math.sin(turn))
  }
  for (let k = 0; k < 6; k++) indices.push(0, 1 + k, 1 + ((k + 1) % 6))
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}

/** The tray the pen rests in at its place: a shallow leather dish with a
 *  rolled rim. The floor's top is the desk the pen lies on (z = 0). */
export const TRAY = Object.freeze({
  /** Room left round what it holds, inside the rim. */
  margin: 0.55,
  corner: 1.3,
  /** From the outside of the rim to where the floor starts. */
  rim: 0.4,
  /** How far the dish stands below the floor's top, and the rim above it. */
  below: 0.34,
  above: 0.4,
})

/** The rim's section, swept round the tray: `inward` from its outer edge, `z` up. */
const RIM: readonly { readonly inward: number; readonly z: number }[] = Object.freeze([
  { inward: 0, z: -TRAY.below }, { inward: 0, z: 0.22 }, { inward: 0.03, z: 0.34 }, { inward: 0.12, z: TRAY.above },
  { inward: 0.24, z: 0.37 }, { inward: 0.31, z: 0.26 }, { inward: 0.34, z: 0.06 }, { inward: TRAY.rim, z: 0 },
])

/** The tray's outline, round its corners counter-clockwise: each point with
 *  the way out of the tray there. */
function trayPath(length: number, width: number, arcs: number): { x: number; y: number; ox: number; oy: number }[] {
  const corner = Math.min(TRAY.corner, length / 2, width / 2)
  const cx = length / 2 - corner, cy = width / 2 - corner
  const centres = [[cx, cy], [-cx, cy], [-cx, -cy], [cx, -cy]] as const
  const path: { x: number; y: number; ox: number; oy: number }[] = []
  centres.forEach(([x, y], index) => {
    for (let k = 0; k <= arcs; k++) {
      const turn = (Math.PI / 2) * (index + k / arcs)
      path.push({ x: x + corner * Math.cos(turn), y: y + corner * Math.sin(turn), ox: Math.cos(turn), oy: Math.sin(turn) })
    }
  })
  path.push({ ...path[0]! })
  return path
}

/** The tray, `length` by `width` from the outside of its rim, centred on
 *  its own origin and lying along x: its rim, and its floor. The picture
 *  repeats every three centimetres. */
export function trayArrays(length: number, width: number, arcs: number): { readonly rim: ShapeArrays; readonly floor: ShapeArrays } {
  const path = trayPath(length, width, arcs)
  const rows = path.length, cols = RIM.length
  const point = (k: number, j: number): Point3 => {
    const p = path[k]!, r = RIM[j]!
    return { x: p.x - p.ox * r.inward, y: p.y - p.oy * r.inward, z: r.z }
  }
  const positions = new Float32Array(rows * cols * 3)
  const normals = new Float32Array(rows * cols * 3)
  const uvs = new Float32Array(rows * cols * 2)
  let around = 0
  for (let k = 0; k < rows; k++) {
    if (k > 0) around += Math.hypot(path[k]!.x - path[k - 1]!.x, path[k]!.y - path[k - 1]!.y)
    let down = 0
    for (let j = 0; j < cols; j++) {
      const p = point(k, j)
      if (j > 0) { const q = point(k, j - 1); down += Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) }
      const at = k * cols + j
      positions[at * 3] = p.x; positions[at * 3 + 1] = p.y; positions[at * 3 + 2] = p.z
      // The path is closed (its last point is its first): its neighbours wrap.
      const before = k === 0 ? rows - 2 : k - 1, after = k === rows - 1 ? 1 : k + 1
      const along = sub(point(after, j), point(before, j))
      const up = sub(point(k, Math.min(cols - 1, j + 1)), point(k, Math.max(0, j - 1)))
      const n = cross(along, up)
      const length3 = Math.hypot(n.x, n.y, n.z) || 1
      normals[at * 3] = n.x / length3; normals[at * 3 + 1] = n.y / length3; normals[at * 3 + 2] = n.z / length3
      uvs[at * 2] = around / 3
      uvs[at * 2 + 1] = down / 3
    }
  }
  const indices = new Uint32Array((rows - 1) * (cols - 1) * 6)
  let w = 0
  for (let k = 0; k < rows - 1; k++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = k * cols + j, b = a + cols, c = b + 1, d = a + 1
      indices[w++] = a; indices[w++] = b; indices[w++] = c
      indices[w++] = a; indices[w++] = c; indices[w++] = d
    }
  }
  // The floor: a fan from its middle to where the rim ends.
  const ring = path.slice(0, -1).map((_, k) => point(k, cols - 1))
  const floorPositions = new Float32Array((ring.length + 1) * 3)
  const floorNormals = new Float32Array((ring.length + 1) * 3)
  const floorUvs = new Float32Array((ring.length + 1) * 2)
  ring.forEach((p, k) => {
    floorPositions[(k + 1) * 3] = p.x; floorPositions[(k + 1) * 3 + 1] = p.y; floorPositions[(k + 1) * 3 + 2] = 0
    floorUvs[(k + 1) * 2] = p.x / 3; floorUvs[(k + 1) * 2 + 1] = p.y / 3
  })
  for (let k = 0; k <= ring.length; k++) floorNormals[k * 3 + 2] = 1
  const floorIndices = new Uint32Array(ring.length * 3)
  for (let k = 0; k < ring.length; k++) {
    floorIndices[k * 3] = 0; floorIndices[k * 3 + 1] = 1 + k; floorIndices[k * 3 + 2] = 1 + ((k + 1) % ring.length)
  }
  return {
    rim: { positions, normals, uvs, indices },
    floor: { positions: floorPositions, normals: floorNormals, uvs: floorUvs, indices: floorIndices },
  }
}

// ── every shape, for one nib and tier ─────────────────────────────────

export interface PenShapes {
  /** The pen, in its own frame. */
  readonly rear: ShapeArrays
  readonly window: ShapeArrays
  readonly front: ShapeArrays
  readonly bodyRings: readonly ShapeArrays[]
  readonly feed: ShapeArrays
  readonly nib: ShapeArrays
  /** A ball of radius 1, for the ink at the tip: placed at `beadAt` and sized there. */
  readonly bead: ShapeArrays
  /** The cap, in its own frame. */
  readonly cap: ShapeArrays
  readonly capRings: readonly ShapeArrays[]
  readonly clip: ShapeArrays
  readonly clipBall: ShapeArrays
  readonly crownMark: ShapeArrays
  /** The tray, in its own frame; none where the pen lies bare (the shelf). */
  readonly tray: { readonly rim: ShapeArrays; readonly floor: ShapeArrays } | null
}

export function penShapes(nib: PenNib, tier: Tier, trayed: boolean): PenShapes {
  const steps = PEN_SEGMENTS[tier]
  const footprint = trayFootprint()
  return {
    rear: lathe(BODY_REAR, steps.around),
    window: lathe(BODY_WINDOW, steps.around),
    front: lathe(BODY_FRONT, steps.around),
    bodyRings: BODY_RINGS.map(ring => lathe(ring, steps.around)),
    feed: moved(lathe(FEED, steps.small * 2), { x: 0, y: 0, z: -FEED_DROP }),
    nib: nibArrays(nib, steps.along, steps.across),
    bead: lathe(ballRings(1, Math.max(6, steps.small / 2)), steps.small),
    cap: lathe(CAP_SHELL, steps.around),
    capRings: CAP_RINGS.map(ring => lathe(ring, steps.around)),
    clip: clipArrays(),
    clipBall: clipBallArrays(Math.max(6, steps.small / 2), steps.small),
    crownMark: crownMarkArrays(),
    tray: trayed ? trayArrays(footprint.length, footprint.width, Math.max(3, steps.small / 2)) : null,
  }
}

/** Every triangle the shapes draw. */
export function triangles(shapes: PenShapes): number {
  const all: ShapeArrays[] = [
    shapes.rear, shapes.window, shapes.front, ...shapes.bodyRings, shapes.feed, shapes.nib, shapes.bead,
    shapes.cap, ...shapes.capRings, shapes.clip, shapes.clipBall, shapes.crownMark,
    ...(shapes.tray ? [shapes.tray.rim, shapes.tray.floor] : []),
  ]
  return all.reduce((sum, arrays) => sum + arrays.indices.length / 3, 0)
}

// ── where it lies ─────────────────────────────────────────────────────

/** Where the pivot is, how far the pen is turned in the desk's plane, how
 *  far its end is tipped up (see the head of this file). */
export interface PenPose {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly turn: number
  readonly tilt: number
}

/** At rest: the nib to the lower left, the barrel across the key light. */
export const REST_TURN = Math.PI + 0.49
/** Writing: turned steeper, as a right hand holds it over a page. */
export const WRITE_TURN = Math.PI + 0.9
/** Writing: its end tipped up toward the viewer, the nib down at the page. */
export const WRITE_TILT = 0.5
/** In the hand: how high it is raised off the desk. */
export const LIFT_HEIGHT = 2.2
/** In the hand: how far it turns on its way toward the writing hand, about
 *  its middle, which stays over where it lay. */
export const LIFT_TURN = 0.14
/** In the hand: its end tipped up a few degrees, as a hand holds it. */
export const LIFT_TILT = 0.1
/** Writing: how high the pivot is raised; the end rises much more. */
export const WRITE_HEIGHT = 0.7
/** A press that changes something: how high it hops before it settles. */
export const HOP_HEIGHT = 0.45

/** A point of a frame hung at `pose` (the pen's, about its pivot, or the
 *  cap's, about its crown), where it is on the desk. */
export function place(pose: PenPose, point: Point3, pivot = 0): Point3 {
  const lx = point.x - pivot, ly = point.y, lz = point.z
  const ct = Math.cos(pose.tilt), st = Math.sin(pose.tilt)
  const x1 = lx * ct + lz * st, z1 = -lx * st + lz * ct
  const cr = Math.cos(pose.turn), sr = Math.sin(pose.turn)
  return { x: pose.x + x1 * cr - ly * sr, y: pose.y + x1 * sr + ly * cr, z: pose.z + z1 }
}

/** A point of the pen at `pose`, on the desk. */
export const onDesk = (pose: PenPose, point: Point3): Point3 => place(pose, point, PEN.pivot)

/**
 * In its tray with its cap posted, the pen is longer than the tray (which is
 * made for the pen with its cap beside it, `trayFootprint`): the posted cap
 * reaches out over the rim at the pen's end, as a real pen's does, and the
 * pen lies tipped on that rim and on the gilt ring where its barrel meets
 * the section. Its pivot is then `z` above the floor and its end is tipped
 * up by `tilt`.
 */
export const RIM_REST: { readonly z: number; readonly tilt: number } = (() => {
  const ring = BODY_RINGS[1]!
  const front = { x: (ring[0]!.x + ring[ring.length - 1]!.x) / 2, r: Math.max(...ring.map(one => one.r)) }
  const top = RIM.reduce((high, one) => (one.z > high.z ? one : high))
  // Where the rim's top is along the pen, and how wide the posted cap is there.
  const over = -(TRAY.margin + TRAY.rim) + top.inward
  const under = radiusAt(CAP_SHELL, over - CAP.posted)
  const tilt = Math.asin((top.z + under - front.r) / (front.x - over))
  return Object.freeze({ tilt, z: front.r - (PEN.pivot - front.x) * Math.sin(tilt) })
})()

/**
 * The pen's pose: `lifted` in the hand (0..1), `writing` held to write
 * (0..1, with `lifted` at 1), `posted` how far its cap is posted (0..1: it
 * then lies on the cap, which is wider), a hop of `hop` centimetres, and
 * whether it lies in its tray (posted there, it lies tipped on the rim,
 * `RIM_REST`).
 *
 * In the hand and not writing, it is raised, turned a little toward the
 * writing hand and its end tipped up, about its middle, which stays over
 * where it lay. Held to write, its pivot stays where it lay, over the page.
 */
export function penPose(lifted: number, writing: number, posted: number, hop = 0, trayed = false): PenPose {
  const from = PEN.pivot - PEN.middle
  const onRim = trayed ? posted * (1 - lifted) : 0
  const flat = PEN.radius + posted * (CAP.radius - PEN.radius)
  const rest = flat + onRim * (RIM_REST.z - flat)
  const up = lifted * (1 - writing)
  // Where the pivot lies, and where it is in the hand: there the middle is
  // where it lay, the desk's middle.
  const lying = { x: Math.cos(REST_TURN) * from, y: Math.sin(REST_TURN) * from }
  const reach = from * Math.cos(LIFT_TILT)
  const held = { x: Math.cos(REST_TURN + LIFT_TURN) * reach, y: Math.sin(REST_TURN + LIFT_TURN) * reach }
  return {
    x: lying.x + up * (held.x - lying.x),
    y: lying.y + up * (held.y - lying.y),
    z: rest + up * LIFT_HEIGHT + writing * WRITE_HEIGHT + hop,
    turn: REST_TURN + up * LIFT_TURN + writing * (WRITE_TURN - REST_TURN),
    tilt: onRim * RIM_REST.tilt + up * LIFT_TILT + writing * WRITE_TILT,
  }
}

/** The cap laid beside the pen at rest: the pose of its crown. */
export function capBeside(): PenPose {
  const crown = onDesk(penPose(0, 0, 0), { x: CAP.along, y: CAP.side, z: CAP.radius - PEN.radius })
  return { ...crown, turn: REST_TURN, tilt: 0 }
}

/** The cap posted on the pen at `pen`: the pose of its crown. */
export function capPosted(pen: PenPose): PenPose {
  const crown = onDesk(pen, { x: CAP.posted, y: 0, z: 0 })
  return { ...crown, turn: pen.turn, tilt: pen.tilt }
}

/** The cap on its way from beside (0) to posted (1), lifted over the pen between. */
export function capPose(pen: PenPose, posted: number): PenPose {
  const from = capBeside(), to = capPosted(pen)
  const mix = (a: number, b: number): number => a + (b - a) * posted
  return {
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    z: mix(from.z, to.z) + Math.sin(Math.PI * posted) * CAP.arc,
    turn: mix(from.turn, to.turn),
    tilt: mix(from.tilt, to.tilt),
  }
}

/** The tray's footprint: its middle on the desk, its length along the pen,
 *  its width across it, and its turn. It is made for the pen as it comes,
 *  with its cap laid beside it, and holds the pair in its middle, the same
 *  room left all round. Posted, the cap reaches over its rim (`RIM_REST`):
 *  the tray is never made longer for it. */
export function trayFootprint(): { readonly centre: Point3; readonly length: number; readonly width: number; readonly turn: number } {
  const inside = TRAY.margin + TRAY.rim
  const from = -inside, to = PEN.length + inside
  const left = -PEN.radius - inside, right = CAP.side + CAP.radius + inside
  const centre = onDesk(penPose(0, 0, 0), { x: (from + to) / 2, y: (left + right) / 2, z: 0 })
  return { centre: { x: centre.x, y: centre.y, z: 0 }, length: to - from, width: right - left, turn: REST_TURN }
}

/** The room the pen takes, and where its middle is in the desk frame: the
 *  pen with its cap beside it and posted (so the room never changes when the
 *  cap moves), in its tray or bare. A little is left round it for its shadow. */
export function penRoom(trayed: boolean): { readonly centre: Point3; readonly extent: Point3 } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const take = (x: number, y: number, reach = 0): void => {
    minX = Math.min(minX, x - reach); maxX = Math.max(maxX, x + reach)
    minY = Math.min(minY, y - reach); maxY = Math.max(maxY, y + reach)
  }
  let top = 2 * CAP.radius + CAP.clip
  if (trayed) {
    const tray = trayFootprint()
    const cr = Math.cos(tray.turn), sr = Math.sin(tray.turn)
    for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
      const x = (a * tray.length) / 2, y = (b * tray.width) / 2
      take(tray.centre.x + x * cr - y * sr, tray.centre.y + x * sr + y * cr)
    }
    // Posted, the cap reaches over the rim, and its crown stands highest.
    const posted = capPosted(penPose(0, 0, 1, 0, true))
    for (const x of [0, CAP.length]) { const p = place(posted, { x, y: 0, z: 0 }); take(p.x, p.y, CAP.radius) }
    top = Math.max(top, place(posted, { x: CAP_RINGS[0]![0]!.x, y: 0, z: 0 }).z + CAP.radius + CAP.clip)
  } else {
    const rest = penPose(0, 0, 0)
    for (const x of [0, PEN.length]) { const p = onDesk(rest, { x, y: 0, z: 0 }); take(p.x, p.y, PEN.radius) }
    const beside = capBeside()
    for (const x of [0, CAP.length]) { const p = place(beside, { x, y: 0, z: 0 }); take(p.x, p.y, CAP.radius) }
    const posted = capPosted(penPose(0, 0, 1))
    const p = place(posted, { x: 0, y: 0, z: 0 }); take(p.x, p.y, CAP.radius)
  }
  const margin = 0.3
  const bottom = trayed ? -TRAY.below : 0
  return {
    centre: { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (bottom + top) / 2 },
    extent: { x: maxX - minX + 2 * margin, y: maxY - minY + 2 * margin, z: top - bottom },
  }
}
