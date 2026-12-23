// revolucionstyle.com/decor/artifacts/cutter/cutter-shape.ts
//
// THE CUTTER'S SHAPES, AND WHERE THEY LIE, AS NUMBERS. No renderer and no
// colour: cutter-decor.ts hands these arrays to the 3D library it is lent
// and paints them in the look.
//
// UNITS ARE CENTIMETRES, a pocket cutter's own size: a double guillotine
// 11.4 long with its blades open, its body 5 wide and 3.2 tall (room in it,
// beside the hole, for each blade's whole plate: squeezed, the two plates
// close the hole between them, as a real one does), a hole of 2.2 for the
// cigar's head (a sixty ring gauge goes through it), its finger loops 1.84
// across.
//
// THE FRAME. x right, y up the screen, z toward the viewer, as the stage has
// it: a desk seen from above, the floor the cutter lies on at z = 0. It lies
// flat, its body in the middle, one blade coming in from each side; the
// maker turns the whole of it in the desk's plane by `LIES_TURN`, as a thing
// set down lies, and its room (`CUTTER_EXTENT`) is the room it takes turned.
//
// WHAT IT IS MADE OF, AS SHAPES. Every part is a SLAB: an outline in the
// plane of the desk, raised by its thickness, its top edge chamfered so the
// brass catches the key light along it. A slab with a hole in it (the body
// and its cheeks around the cigar's hole, a finger loop around the finger)
// is two outlines sampled at the same angles about one middle, so its top is
// one strip from the rim in to the hole.
//
//   body     the housing: a block with softly rounded corners and the round
//            hole through it. The blades run inside it; only their edges
//            show, in the hole.
//   cheeks   the panels set into its top (walnut or leather), a rim of brass
//            left round them and round the hole. All brass, there are none.
//   blades   one from each side: a blade (straight, or notched in a V) that
//            runs in the body, tapering to the arm that comes out of it and
//            ends in a finger loop. The left one runs a little below the
//            right, so where the two cross in the middle neither shows
//            through the other. Squeezed, both arms come in and the two
//            edges cross a little past the middle.
//   cap      what was cut from the cigar, lying in the hole on the desk once
//            the page says how it was cut: a domed disc for a straight cut,
//            a wedge for a V, a small plug for a punch (lying cut face up:
//            the filler on top, the wrapper a thin rim round it). A pierce
//            takes nothing off. The leaf lies flat across each, its veins
//            running straight over the cap (`faceMapped`).

import { lathe, type LatheArrays, type LatheRing } from '../../kit/lathe.js'
import type { Tier } from '../../look/journal-look.js'

/** The arrays of one shape, as the 3D library's geometry takes them. */
export type ShapeArrays = LatheArrays

/** A point in the plane of the desk. */
export interface Point2 { readonly x: number; readonly y: number }

// ── what it varies by ─────────────────────────────────────────────────

/** Its blades' edges: straight across, or notched in a V that meets the
 *  other blade's V as a diamond. */
export const CUTTER_BLADES = Object.freeze(['straight', 'v-notch'] as const)
export type CutterBlade = (typeof CUTTER_BLADES)[number]

/** What is set into its body's top: a walnut panel, a leather one, or
 *  nothing, all brass. */
export const CUTTER_CHEEKS = Object.freeze(['walnut', 'leather', 'brass'] as const)
export type CutterCheeks = (typeof CUTTER_CHEEKS)[number]

/** The shapes a cut cap takes: what each cut leaves lying in the hole. */
export const CUTTER_CAPS = Object.freeze(['disc', 'wedge', 'plug'] as const)
export type CutterCap = (typeof CUTTER_CAPS)[number]

// ── its measures ──────────────────────────────────────────────────────

export const BODY = Object.freeze({
  /** Half its width and half its height, and the radius of its corners. */
  halfWidth: 2.52,
  halfHeight: 1.6,
  corner: 0.7,
  /** How thick it stands off the desk. */
  thick: 0.46,
  /** The chamfer along its top edges: wide enough that the key light runs
   *  a line of highlight along each one. */
  bevel: 0.12,
  /** The cigar's hole, through the middle. */
  hole: 1.1,
})

export const CHEEKS = Object.freeze({
  /** How far in from the body's edge the panel is set, all round. */
  inset: 0.2,
  /** How much wider than the hole the panel's own hole is, so a rim of
   *  brass shows round the hole. */
  rim: 0.16,
  /** How far the panel stands proud of the body's top. */
  thick: 0.06,
  bevel: 0.025,
})

export const BLADE = Object.freeze({
  /** Half the blade's height at its edge: wider than the hole, so an edge
   *  crosses the whole of it. */
  halfHeight: 1.16,
  /** How far back from its edge the blade keeps its full height (deeper
   *  than the hole is wide, so squeezed, each plate covers its half of the
   *  hole and the two read as two plates meeting, never as a cross), and
   *  where it has stepped down to its arm: inside the body while it stands
   *  open, so only the arm comes out of the body's side. */
  full: 1.16,
  taper: 1.22,
  /** Half the arm's height, and where along it the arm meets its loop. */
  arm: 0.46,
  armEnd: 3.03,
  /** The finger loop: where its middle is (back from the edge), its outer
   *  and inner radius, and how thick it lies on the desk. */
  loop: 3.6,
  loopOuter: 0.92,
  loopInner: 0.6,
  loopThick: 0.4,
  /** The chamfer round a loop's rims. */
  loopBevel: 0.1,
  /** How thick a blade is, how far above the desk each one runs (the
   *  left under the right), and the chamfer along its edges. */
  thick: 0.11,
  left: 0.16,
  right: 0.3,
  /** The chamfer along a blade's edges and its arm: wide, so a line of
   *  highlight runs along each arm and down each leading edge, and two
   *  blades crossed read as two plates. */
  bevel: 0.065,
  /** A V notch: how deep it is cut into the edge, and how wide it opens. */
  notch: 0.55,
  notchHalf: 0.8,
  /** Where each edge stands, from the hole's middle: open, just clear of the
   *  hole; squeezed, a little past the middle, so the two cross. */
  open: 1.16,
  shut: 0.06,
})

/** How it lies on the desk: turned in the desk's plane, its left loop to
 *  the lower left, as a thing is set down and not laid square. Its long
 *  side then runs across the key light, so a highlight runs along its arms,
 *  and it uses the diagonal of the room it is given, not only its width. */
export const LIES_TURN = 0.7

/** How far its outline reaches each way from its middle, turned by `turn`
 *  in the desk's plane: its loops (open) and its body, the farthest of each. */
export function reachTurned(turn: number): { readonly x: number; readonly y: number } {
  const c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn))
  const loop = BLADE.open + BLADE.loop
  const body = { w: BODY.halfWidth - BODY.corner, h: BODY.halfHeight - BODY.corner }
  return {
    x: Math.max(loop * c + BLADE.loopOuter, body.w * c + body.h * s + BODY.corner),
    y: Math.max(loop * s + BLADE.loopOuter, body.w * s + body.h * c + BODY.corner),
  }
}

/** The room it takes, centred on its node: blades open, loops and all, as
 *  it lies turned (`LIES_TURN`), with a little air round it. */
export const CUTTER_EXTENT = Object.freeze({
  x: 2 * reachTurned(LIES_TURN).x + 0.2,
  y: 2 * reachTurned(LIES_TURN).y + 0.2,
  z: BODY.thick + CHEEKS.thick + 0.1,
})

/** Where a cut cap lies in the hole, on the desk: a little below and right
 *  of the middle, turned a little, as one falls. */
export const CAP_LIES = Object.freeze({ x: 0.22, y: -0.18, turn: 0.42 })

/** How finely the round parts are drawn, by tier: points round the body and
 *  its hole, round a loop, and round a cap. */
export const ROUNDS: Readonly<Record<Tier, { readonly body: number; readonly loop: number; readonly cap: number }>> = Object.freeze({
  high: { body: 72, loop: 40, cap: 28 },
  mid: { body: 48, loop: 28, cap: 20 },
  low: { body: 32, loop: 18, cap: 12 },
})

// ── outlines ──────────────────────────────────────────────────────────

/** An outline in the plane of the desk, counter-clockwise seen from the
 *  viewer: its points, and each point's outward normal. A SHARP outline is
 *  a polygon whose sides are lit flat (a blade); a smooth one is a curve
 *  sampled finely (the body, a loop). */
export interface Outline {
  readonly points: readonly Point2[]
  readonly normals: readonly Point2[]
  readonly sharp: boolean
}

const unit = (x: number, y: number): Point2 => {
  const length = Math.hypot(x, y) || 1
  return { x: x / length, y: y / length }
}

/** How far a point is outside a rounded rectangle (negative inside). */
export function roundedRectDistance(x: number, y: number, halfWidth: number, halfHeight: number, corner: number): number {
  const qx = Math.abs(x) - (halfWidth - corner)
  const qy = Math.abs(y) - (halfHeight - corner)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner
}

/** A rounded rectangle about the middle, sampled at `count` even angles
 *  about the middle (so a hole sampled at the same angles pairs with it). */
export function roundedRect(halfWidth: number, halfHeight: number, corner: number, count: number): Outline {
  const points: Point2[] = []
  const normals: Point2[] = []
  const far = halfWidth + halfHeight
  const d = (x: number, y: number): number => roundedRectDistance(x, y, halfWidth, halfHeight, corner)
  for (let k = 0; k < count; k++) {
    const angle = (k / count) * Math.PI * 2
    const cx = Math.cos(angle), cy = Math.sin(angle)
    let low = 0, high = far
    for (let i = 0; i < 48; i++) {
      const mid = (low + high) / 2
      if (d(cx * mid, cy * mid) < 0) low = mid
      else high = mid
    }
    const t = (low + high) / 2
    const x = cx * t, y = cy * t
    const e = 1e-4
    points.push({ x, y })
    normals.push(unit(d(x + e, y) - d(x - e, y), d(x, y + e) - d(x, y - e)))
  }
  return { points, normals, sharp: false }
}

/** A circle about `(cx, cy)`, sampled at `count` even angles. Its normals
 *  point out of it. */
export function circle(radius: number, count: number, cx = 0, cy = 0): Outline {
  const points: Point2[] = []
  const normals: Point2[] = []
  for (let k = 0; k < count; k++) {
    const angle = (k / count) * Math.PI * 2
    points.push({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius })
    normals.push({ x: Math.cos(angle), y: Math.sin(angle) })
  }
  return { points, normals, sharp: false }
}

/** A polygon, counter-clockwise, its sides lit flat. Each point's normal is
 *  the mean of its two sides' (used only where its chamfer is inset). */
export function polygon(points: readonly Point2[]): Outline {
  const n = points.length
  const normals: Point2[] = []
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n]!, b = points[i]!, c = points[(i + 1) % n]!
    const before = unit(b.y - a.y, -(b.x - a.x))
    const after = unit(c.y - b.y, -(c.x - b.x))
    normals.push(unit(before.x + after.x, before.y + after.y))
  }
  return { points, normals, sharp: true }
}

/** Twice the signed area of an outline: positive when it runs counter-clockwise. */
export function signedArea(points: readonly Point2[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i + 1) % points.length]!
    sum += a.x * b.y - b.x * a.y
  }
  return sum
}

/**
 * The left blade's outline, its edge at x = 0 and the rest of it running
 * back to the left (-x): the blade at its full height, the taper to the
 * arm, the arm to where it meets its loop. Counter-clockwise. A notched
 * blade has its V cut into the middle of its edge.
 */
export function bladeOutline(blade: CutterBlade): Point2[] {
  const B = BLADE
  const edge: Point2[] = blade === 'v-notch'
    ? [{ x: 0, y: -B.halfHeight }, { x: 0, y: -B.notchHalf }, { x: -B.notch, y: 0 }, { x: 0, y: B.notchHalf }, { x: 0, y: B.halfHeight }]
    : [{ x: 0, y: -B.halfHeight }, { x: 0, y: B.halfHeight }]
  return [
    ...edge,
    { x: -B.full, y: B.halfHeight },
    { x: -B.taper, y: B.arm },
    { x: -B.armEnd, y: B.arm },
    { x: -B.armEnd, y: -B.arm },
    { x: -B.taper, y: -B.arm },
    { x: -B.full, y: -B.halfHeight },
  ]
}

/**
 * A polygon's inside as triangles, each a triple of its points' indices: ears
 * cut off one at a time, so any simple polygon is covered once and never
 * folded over, whatever its shape (a blade's steep shoulder and its V notch
 * leave no point every side faces). Counter-clockwise in, counter-clockwise out.
 */
export function earTriangles(points: readonly Point2[]): [number, number, number][] {
  const left = points.map((_, i) => i)
  const out: [number, number, number][] = []
  const cross = (a: Point2, b: Point2, c: Point2): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  const inside = (p: Point2, a: Point2, b: Point2, c: Point2): boolean =>
    cross(a, b, p) > 1e-12 && cross(b, c, p) > 1e-12 && cross(c, a, p) > 1e-12
  let guard = left.length * left.length
  while (left.length > 3 && guard-- > 0) {
    let cut = false
    for (let k = 0; k < left.length; k++) {
      const ia = left[(k + left.length - 1) % left.length]!, ib = left[k]!, ic = left[(k + 1) % left.length]!
      const a = points[ia]!, b = points[ib]!, c = points[ic]!
      if (cross(a, b, c) <= 1e-12) continue
      if (left.some(i => i !== ia && i !== ib && i !== ic && inside(points[i]!, a, b, c))) continue
      out.push([ia, ib, ic])
      left.splice(k, 1)
      cut = true
      break
    }
    if (!cut) throw new Error('a polygon that is not simple has no ears to cut')
  }
  if (left.length === 3) out.push([left[0]!, left[1]!, left[2]!])
  return out
}

/** The right blade's outline: the left one's, turned over left to right,
 *  and still counter-clockwise. */
export const mirrored = (points: readonly Point2[]): Point2[] => points.map(p => ({ x: -p.x, y: p.y })).reverse()

// ── building slabs ────────────────────────────────────────────────────

/** Gathers vertices and triangles, each triangle wound counter-clockwise
 *  seen from the side its normal points to. */
class Builder {
  readonly #positions: number[] = []
  readonly #normals: number[] = []
  readonly #uvs: number[] = []
  readonly #indices: number[] = []
  constructor(readonly span: number) {}

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u?: number, v?: number): number {
    const length = Math.hypot(nx, ny, nz) || 1
    this.#positions.push(x, y, z)
    this.#normals.push(nx / length, ny / length, nz / length)
    this.#uvs.push(u ?? x / this.span + 0.5, v ?? y / this.span + 0.5)
    return this.#positions.length / 3 - 1
  }

  /** One triangle, wound so its face looks the way its vertices' normals do. */
  triangle(a: number, b: number, c: number): void {
    const p = this.#positions, n = this.#normals
    const ax = p[b * 3]! - p[a * 3]!, ay = p[b * 3 + 1]! - p[a * 3 + 1]!, az = p[b * 3 + 2]! - p[a * 3 + 2]!
    const bx = p[c * 3]! - p[a * 3]!, by = p[c * 3 + 1]! - p[a * 3 + 1]!, bz = p[c * 3 + 2]! - p[a * 3 + 2]!
    const fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx
    const wx = n[a * 3]! + n[b * 3]! + n[c * 3]!, wy = n[a * 3 + 1]! + n[b * 3 + 1]! + n[c * 3 + 1]!, wz = n[a * 3 + 2]! + n[b * 3 + 2]! + n[c * 3 + 2]!
    if (fx * wx + fy * wy + fz * wz < 0) this.#indices.push(a, c, b)
    else this.#indices.push(a, b, c)
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.triangle(a, b, c)
    this.triangle(a, c, d)
  }

  arrays(): ShapeArrays {
    return {
      positions: new Float32Array(this.#positions),
      normals: new Float32Array(this.#normals),
      uvs: new Float32Array(this.#uvs),
      indices: new Uint32Array(this.#indices),
    }
  }
}

/** An outline moved in (positive `by`) or out along its normals; a sharp
 *  corner is mitred, so its sides move by `by` each. */
function inset(outline: Outline, by: number): Point2[] {
  const n = outline.points.length
  return outline.points.map((p, i) => {
    const normal = outline.normals[i]!
    if (!outline.sharp) return { x: p.x - normal.x * by, y: p.y - normal.y * by }
    const a = outline.points[(i + n - 1) % n]!
    const side = unit(p.y - a.y, -(p.x - a.x))
    const cos = Math.max(0.35, normal.x * side.x + normal.y * side.y)
    return { x: p.x - (normal.x * by) / cos, y: p.y - (normal.y * by) / cos }
  })
}

/**
 * The side of a slab along one outline: from `top` (the chamfer's inner
 * line, at `z1`) down the chamfer to the outline at `z1 - bevel`, then down
 * the wall to `z0`. `facing` is 1 where the slab is inside the outline (its
 * rim) and -1 where it is outside it (round a hole).
 */
function side(build: Builder, outline: Outline, top: readonly Point2[], z0: number, z1: number, bevel: number, facing: 1 | -1): void {
  const n = outline.points.length
  const zb = z1 - bevel
  const span = build.span
  // The wall's picture runs along the outline.
  const along: number[] = [0]
  for (let i = 1; i <= n; i++) {
    const a = outline.points[i - 1]!, b = outline.points[i % n]!
    along.push(along[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y))
  }
  const strip = (i: number, j: number, nx: number, ny: number, ni: Point2 | null, nj: Point2 | null): void => {
    const p = outline.points[i]!, q = outline.points[j]!
    const s = top[i]!, t = top[j]!
    const a = ni ?? { x: nx, y: ny }, b = nj ?? { x: nx, y: ny }
    const u0 = along[i]! / span, u1 = (j === 0 ? along[n]! : along[j]!) / span
    // The chamfer, half up and half out.
    const c0 = build.vertex(s.x, s.y, z1, a.x * facing, a.y * facing, 1, u0, z1 / span)
    const c1 = build.vertex(t.x, t.y, z1, b.x * facing, b.y * facing, 1, u1, z1 / span)
    const c2 = build.vertex(q.x, q.y, zb, b.x * facing, b.y * facing, 1, u1, zb / span)
    const c3 = build.vertex(p.x, p.y, zb, a.x * facing, a.y * facing, 1, u0, zb / span)
    build.quad(c0, c1, c2, c3)
    // The wall, straight down.
    const w0 = build.vertex(p.x, p.y, zb, a.x * facing, a.y * facing, 0, u0, zb / span)
    const w1 = build.vertex(q.x, q.y, zb, b.x * facing, b.y * facing, 0, u1, zb / span)
    const w2 = build.vertex(q.x, q.y, z0, b.x * facing, b.y * facing, 0, u1, z0 / span)
    const w3 = build.vertex(p.x, p.y, z0, a.x * facing, a.y * facing, 0, u0, z0 / span)
    build.quad(w0, w1, w2, w3)
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    if (outline.sharp) {
      // Each side lit flat: its own normal at both of its ends.
      const a = outline.points[i]!, b = outline.points[j]!
      const normal = unit(b.y - a.y, -(b.x - a.x))
      strip(i, j, normal.x, normal.y, null, null)
    } else {
      strip(i, j, 0, 0, outline.normals[i]!, outline.normals[j]!)
    }
  }
}

/**
 * A slab: `outline` raised from `z0` to `z1`, its top chamfered by `bevel`.
 * Its top is fanned from `fan`, a point every side faces, or with no `fan`
 * cut into ears (`earTriangles`), for an outline no point sees all of. It has no bottom:
 * it lies on what is under it.
 */
export function slab(outline: Outline, z0: number, z1: number, bevel: number, fan: Point2 | null, span = 10): ShapeArrays {
  const build = new Builder(span)
  const top = inset(outline, bevel)
  const ring = top.map(p => build.vertex(p.x, p.y, z1, 0, 0, 1))
  if (fan) {
    const middle = build.vertex(fan.x, fan.y, z1, 0, 0, 1)
    for (let i = 0; i < ring.length; i++) build.triangle(middle, ring[i]!, ring[(i + 1) % ring.length]!)
  } else {
    for (const [a, b, c] of earTriangles(top)) build.triangle(ring[a]!, ring[b]!, ring[c]!)
  }
  side(build, outline, top, z0, z1, bevel, 1)
  return build.arrays()
}

/**
 * A slab with a hole: between `rim` and `hole`, two outlines sampled at the
 * same angles about one middle (point i of each on one ray), raised from
 * `z0` to `z1`, chamfered along both edges. The hole's normals point into
 * the hole, away from the slab.
 */
export function ringSlab(rim: Outline, hole: Outline, z0: number, z1: number, bevel: number, span = 10): ShapeArrays {
  if (rim.points.length !== hole.points.length) throw new Error('a ring slab needs its rim and its hole sampled alike')
  const build = new Builder(span)
  const rimTop = inset(rim, bevel)
  const holeTop = inset(hole, bevel)
  const outer = rimTop.map(p => build.vertex(p.x, p.y, z1, 0, 0, 1))
  const inner = holeTop.map(p => build.vertex(p.x, p.y, z1, 0, 0, 1))
  const n = outer.length
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    build.quad(inner[i]!, outer[i]!, outer[j]!, inner[j]!)
  }
  side(build, rim, rimTop, z0, z1, bevel, 1)
  side(build, hole, holeTop, z0, z1, bevel, 1)
  return build.arrays()
}

/** A hole's outline: a circle whose normals point into it. */
export function holeOf(radius: number, count: number, cx = 0, cy = 0): Outline {
  const made = circle(radius, count, cx, cy)
  return { ...made, normals: made.normals.map(n => ({ x: -n.x, y: -n.y })) }
}

// ── the parts ─────────────────────────────────────────────────────────

/** The body: the rounded block with the cigar's hole through it. */
export function bodyShape(tier: Tier): ShapeArrays {
  const count = ROUNDS[tier].body
  const B = BODY
  return ringSlab(roundedRect(B.halfWidth, B.halfHeight, B.corner, count), holeOf(B.hole, count), 0, B.thick, B.bevel)
}

/** The cheeks: the panel set into the body's top, a rim of brass round it
 *  and round the hole. */
export function cheekShape(tier: Tier): ShapeArrays {
  const count = ROUNDS[tier].body
  const B = BODY, C = CHEEKS
  return ringSlab(
    roundedRect(B.halfWidth - C.inset, B.halfHeight - C.inset, B.corner - C.inset, count),
    holeOf(B.hole + C.rim, count),
    B.thick - 0.01, B.thick + C.thick, C.bevel,
  )
}

/** One blade and its arm, the left one (edge at x = 0, running to -x) or the
 *  right one (turned over), at the height it runs at. */
export function bladeShape(blade: CutterBlade, hand: 'left' | 'right'): ShapeArrays {
  const outline = bladeOutline(blade)
  const z0 = hand === 'left' ? BLADE.left : BLADE.right
  const points = hand === 'left' ? outline : mirrored(outline)
  return slab(polygon(points), z0, z0 + BLADE.thick, BLADE.bevel, null)
}

/** A finger loop, about its own middle, lying on the desk. */
export function loopShape(tier: Tier): ShapeArrays {
  const count = ROUNDS[tier].loop
  return ringSlab(circle(BLADE.loopOuter, count), holeOf(BLADE.loopInner, count), 0, BLADE.loopThick, BLADE.loopBevel)
}

/** Where a blade's edge stands, `closed` of the way from open (0) to
 *  squeezed (1): the left one's x; the right one stands at minus it. */
export const edgeAt = (closed: number): number => -BLADE.open + (BLADE.open + BLADE.shut) * Math.min(1, Math.max(0, closed))

// ── what was cut off ──────────────────────────────────────────────────

/** How high a cut cap stands off the desk at most: under the lower blade
 *  (`BLADE.left`), so a squeeze over it never passes through it. */
export const CAP_HIGH = 0.15

/** A cap cut straight across: a disc of leaf, domed where the cigar's head
 *  was, lying dome up. Turned about x; the maker stands it up. */
const DISC: readonly LatheRing[] = [
  { x: 0, r: 0 }, { x: 0, r: 0.62 }, { x: 0.05, r: 0.64 }, { x: 0.1, r: 0.57 }, { x: 0.14, r: 0.36 }, { x: 0.15, r: 0 },
]
/** A punch's plug, lying cut face up: its sides and its foot are the
 *  wrapper, a thin rim of it showing round the top, and its top is the cut
 *  it was punched out by, through the filler. */
const PLUG_SKIN: readonly LatheRing[] = [
  { x: 0, r: 0 }, { x: 0, r: 0.4 }, { x: 0.11, r: 0.4 }, { x: 0.15, r: 0.34 },
]
const PLUG_FACE: readonly LatheRing[] = [{ x: 0.15, r: 0.34 }, { x: 0.15, r: 0 }]
/** A V's wedge, fallen on its side: the cap's curve above, the V below. */
const WEDGE: readonly Point2[] = [
  { x: 0, y: -0.36 }, { x: 0.64, y: 0.18 }, { x: 0.5, y: 0.3 }, { x: 0.26, y: 0.38 }, { x: 0, y: 0.4 },
  { x: -0.26, y: 0.38 }, { x: -0.5, y: 0.3 }, { x: -0.64, y: 0.18 },
]

/** How much of the leaf's picture a cap's face covers, across: about one
 *  main vein and the fine ones beside it, as a cap cut from a wrapper shows. */
export const CAP_PICTURE = 2.2

/**
 * A turned shape's picture laid flat across its face, as a leaf lies across a
 * cigar's head: each point is painted where it stands in the plane the shape
 * is turned in (`y`, `z` of the lathe), so the leaf's veins run straight
 * across the cap. A lathe's own picture runs round the axis and gathers to
 * a point at the pole, where the veins meet in a cross like a stamped coin.
 */
export function faceMapped(arrays: ShapeArrays, span = CAP_PICTURE): ShapeArrays {
  const uvs = new Float32Array(arrays.uvs.length)
  for (let i = 0, k = 0; i < arrays.positions.length; i += 3, k += 2) {
    uvs[k] = arrays.positions[i + 1]! / span + 0.5
    uvs[k + 1] = arrays.positions[i + 2]! / span + 0.5
  }
  return { ...arrays, uvs }
}

/** What a part of a cap is made of: the wrapper's leaf, or the filler a
 *  punch cuts through. */
export type CapSkin = 'wrapper' | 'filler'

/** The shape of one cut cap, in its parts. A disc and a plug are turned
 *  about x (the maker stands them up, face to the viewer); a wedge lies as
 *  it is. Every part's picture lies flat across its face. */
export function capShape(cap: CutterCap, tier: Tier): { readonly parts: readonly { readonly arrays: ShapeArrays; readonly skin: CapSkin }[]; readonly turned: boolean } {
  const count = ROUNDS[tier].cap
  if (cap === 'wedge') return { parts: [{ arrays: slab(polygon(WEDGE), 0, CAP_HIGH, 0.03, { x: 0, y: 0.1 }, CAP_PICTURE), skin: 'wrapper' }], turned: false }
  if (cap === 'plug') {
    return {
      parts: [
        { arrays: faceMapped(lathe(PLUG_SKIN, count)), skin: 'wrapper' },
        { arrays: faceMapped(lathe(PLUG_FACE, count)), skin: 'filler' },
      ],
      turned: true,
    }
  }
  return { parts: [{ arrays: faceMapped(lathe(DISC, count)), skin: 'wrapper' }], turned: true }
}
