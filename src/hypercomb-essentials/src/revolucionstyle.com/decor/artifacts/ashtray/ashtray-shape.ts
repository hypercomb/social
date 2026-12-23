// revolucionstyle.com/decor/artifacts/ashtray/ashtray-shape.ts
//
// THE ASHTRAY'S SHAPES, AND WHERE THINGS LIE IN IT, AS NUMBERS. No renderer
// and no colour: ashtray-decor.ts hands these arrays to the 3D library it is
// lent and paints them in the look.
//
// UNITS ARE CENTIMETRES, an ashtray's own size: a heavy round ashtray of a
// good desk, 16 across and 3.2 high, its wide flat rim cut with rests a
// cigar of any gauge lies in (the widest the cigar knows, a gordo of 60
// ring, is 2.4 across; a rest is 2.6), and a deep round bowl the ash falls
// into.
//
// THE DESK FRAME, as the pen has it: x right, y up the screen, z toward the
// viewer, out of the desk. The desk the ashtray stands on is z = 0 and its
// axis is z, so from the front the bowl is seen from above, as a desk is.
//
// HOW IT IS TURNED. The ashtray is a solid of revolution (the outline below,
// turned about z) with the rests cut across its rim. A rest is a round
// channel running straight across the rim toward the middle, as a rest is
// cut on a wheel: a cylinder of the rest's radius lying along the line from
// the middle, its bottom `REST.depth` below the rim. Where a rest crosses
// the rim, everything above `REST.zone` is pressed down so the rim's top
// follows the channel and nothing folds; below that line the ashtray is
// untouched. The columns of the turning are gathered close about each rest,
// so its round bottom is drawn round at every tier.
//
// HOW ITS PICTURE LIES ON IT. Round it, a picture runs by the angle (`u` is
// the angle over a whole turn, so a picture painted by angle lands where it
// was painted, at a rest as anywhere). Along the outline, each part has its
// own band of the picture (`ASHTRAY_BANDS`): the underside and foot, the
// outside wall, the rim, the bowl. So one picture glazes the whole ashtray,
// pooled where a glaze pools, and the bowl is shaded where a bowl is.

import { CIGAR_DEFAULT_VITOLA, CIGAR_VITOLAS, cigarLength, cigarRadius } from '../../../cigar/cigar-form.js'
import type { DecorSeat } from '../../kit/decor.js'
import { lathe, ringNoise, type LatheArrays } from '../../kit/lathe.js'
import type { Tier } from '../../look/journal-look.js'

/** The arrays of one shape, as the 3D library's geometry takes them. */
export type ShapeArrays = LatheArrays

export interface Point3 { readonly x: number; readonly y: number; readonly z: number }

// ── what it varies by ─────────────────────────────────────────────────

/** What it is made of: glazed ceramic in the house red or in cream, or heavy
 *  glass. (A stoneware body waits for a stoneware role in the look: until
 *  then a "stone" glaze would only be a darker cream.) */
export const ASHTRAY_MADE = Object.freeze(['red', 'cream', 'glass'] as const)
export type AshtrayMade = (typeof ASHTRAY_MADE)[number]

/** How many cigars it can rest at once: two rests facing each other, or four. */
export const ASHTRAY_RESTS = Object.freeze(['two', 'four'] as const)
export type AshtrayRests = (typeof ASHTRAY_RESTS)[number]

// ── its measures ──────────────────────────────────────────────────────

export const ASHTRAY = Object.freeze({
  /** Out to its widest, at the top of its wall. */
  radius: 8.05,
  /** From the desk to the top of its rim. */
  height: 3.2,
  /** Where the rim's top meets the bowl. */
  rimIn: 6.55,
  /** The bowl's lip, where its wall starts down. */
  lip: 6.1,
  /** The bowl's floor at its middle. */
  floor: 0.85,
  /** How far out the floor runs before it curves up into the wall. */
  floorOut: 4.6,
  /** How round the rim's two edges are turned. */
  round: 0.45,
})

/** A rest: how round its channel is (a gordo of 60 ring lies in it), and
 *  how deep below the rim its bottom is. Above `zone` the ashtray is pressed
 *  down where a rest crosses; below it, nothing moves. */
export const REST = Object.freeze({ radius: 1.3, depth: 1.25, zone: 1.45 })

/** Where its rests point, in radians round from +x (right), counter-
 *  clockwise. The first points to the lower left, toward the cigar beside
 *  the header and the writing hand's far side, so a cigar laid in it lies
 *  with its head out to the lower left and its lit foot over the bowl. */
export const REST_ANGLES: Readonly<Record<AshtrayRests, readonly number[]>> = Object.freeze({
  two: Object.freeze([(5 * Math.PI) / 4, Math.PI / 4]),
  four: Object.freeze([(5 * Math.PI) / 4, (7 * Math.PI) / 4, Math.PI / 4, (3 * Math.PI) / 4]),
})

/** How a turning is cut: columns round the whole, how many more are
 *  gathered across each rest, steps round each rounded edge, and how many
 *  columns round a piece of ash. */
export interface AshtraySegments { readonly around: number; readonly perRest: number; readonly arc: number; readonly ash: number }

/** How the turning is cut, by tier. */
export const ASHTRAY_SEGMENTS: Readonly<Record<Tier, AshtraySegments>> = Object.freeze({
  high: { around: 112, perRest: 14, arc: 4, ash: 20 },
  mid: { around: 84, perRest: 10, arc: 3, ash: 14 },
  low: { around: 56, perRest: 7, arc: 2, ash: 10 },
})

/** The little ashtrays shown beside it one press deeper, to choose its
 *  rests by: cut coarsely, at a fifth of its size. */
export const SAMPLE_SEGMENTS: AshtraySegments = Object.freeze({ around: 36, perRest: 4, arc: 1, ash: 6 })

/** The room it takes, centred on its node: its round, a little to spare,
 *  and height enough to be lifted in. It is the same whatever it holds. */
export const ASHTRAY_EXTENT = Object.freeze({ x: ASHTRAY.radius * 2 + 0.6, y: ASHTRAY.radius * 2 + 0.6, z: 6 })

// ── its outline ───────────────────────────────────────────────────────

/** One ring of the outline: how far out, and how high. */
export interface OutlineRing {
  readonly r: number
  readonly z: number
}

/** Which part of the ashtray a press lands on: what a press there changes,
 *  one press deeper. The foot is pressed as its side. */
export type AshtrayPart = 'body' | 'rim' | 'well'

/** The runs of the outline, each drawn as its own mesh and given its own
 *  band of the picture: the underside and the foot ring it stands on, the
 *  outside wall, the rim, and the bowl. */
export type AshtrayBand = 'foot' | 'body' | 'rim' | 'well'

/** Where along its picture each run lies (`v`, from..to). One picture
 *  glazes the whole ashtray; it is clamped along, and kept off its very
 *  ends, so the middle of the bowl never takes the underside's colour. */
export const ASHTRAY_BANDS: Readonly<Record<AshtrayBand, readonly [number, number]>> = Object.freeze({
  foot: Object.freeze([0.01, 0.2]) as readonly [number, number],
  body: Object.freeze([0.2, 0.38]) as readonly [number, number],
  rim: Object.freeze([0.38, 0.68]) as readonly [number, number],
  well: Object.freeze([0.68, 0.99]) as readonly [number, number],
})

const BAND_ORDER: readonly AshtrayBand[] = ['foot', 'body', 'rim', 'well']

/** A quarter round from `from` radians to `to` about a centre, in `steps`. */
function arc(cr: number, cz: number, radius: number, from: number, to: number, steps: number): OutlineRing[] {
  const out: OutlineRing[] = []
  for (let i = 1; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps
    out.push({ r: cr + radius * Math.cos(t), z: cz + radius * Math.sin(t) })
  }
  return out
}

/**
 * The outline, from the middle of its underside outward, up the outside,
 * over the rim and down into the bowl to the middle of its floor, with the
 * ring each run starts at. The underside is hollowed inside a foot ring, so
 * it stands on a ring, as a heavy ashtray does; its wall flares a little
 * toward the top; its rim is wide and flat, rounded at both edges.
 */
export function ashtrayOutline(steps: number): AshtrayOutline {
  const known = OUTLINES.get(steps)
  if (known) return known
  const made = outlineOf(steps)
  OUTLINES.set(steps, made)
  return made
}

/** The outline and the ring each run starts at, with how far along it each
 *  ring lies by drawn length. The same steps, the same outline: made once a
 *  page, and never changed (its rings are frozen). */
export interface AshtrayOutline {
  readonly rings: readonly OutlineRing[]
  readonly starts: Readonly<Record<AshtrayBand, number>>
  readonly along: Float32Array
}

const OUTLINES = new Map<number, AshtrayOutline>()

function outlineOf(steps: number): AshtrayOutline {
  const H = ASHTRAY.height
  const round = ASHTRAY.round
  // The underside, the ring it stands on, and the round up from the desk:
  // the heavy base.
  const foot: OutlineRing[] = [
    { r: 0, z: 0.22 }, { r: 3.2, z: 0.22 }, { r: 6.3, z: 0.22 },
    { r: 6.55, z: 0.08 }, { r: 6.75, z: 0 }, { r: 7.35, z: 0 },
    ...arc(7.35, round, round, -Math.PI / 2, 0, steps),
  ]
  const body: OutlineRing[] = [
    { r: 7.9, z: 1.6 }, { r: ASHTRAY.radius, z: H - round },
  ]
  const rim: OutlineRing[] = [
    ...arc(ASHTRAY.radius - round, H - round, round, 0, Math.PI / 2, steps),
    { r: (ASHTRAY.radius - round + ASHTRAY.rimIn) / 2, z: H },
    { r: ASHTRAY.rimIn, z: H },
    ...arc(ASHTRAY.rimIn, H - round, round, Math.PI / 2, Math.PI, steps),
  ]
  const well: OutlineRing[] = [
    { r: 5.8, z: 2.05 }, { r: 5.3, z: 1.45 }, { r: ASHTRAY.floorOut, z: 1.06 },
    { r: 3.6, z: 0.93 }, { r: 2.4, z: 0.875 }, { r: 1.2, z: 0.855 }, { r: 0, z: ASHTRAY.floor },
  ]
  const rings = Object.freeze([...foot, ...body, ...rim, ...well].map(ring => Object.freeze(ring)))
  return {
    rings,
    along: alongOf(rings),
    starts: {
      foot: 0,
      body: foot.length - 1,
      rim: foot.length + body.length - 1,
      well: foot.length + body.length + rim.length - 1,
    },
  }
}

/** The last ring of each run (each run's last ring is the next one's first). */
function endsOf(starts: Readonly<Record<AshtrayBand, number>>, count: number): Record<AshtrayBand, number> {
  return { foot: starts.body, body: starts.rim, rim: starts.well, well: count - 1 }
}

/** How far along the outline each ring lies, by drawn length. */
function alongOf(rings: readonly OutlineRing[]): Float32Array {
  const along = new Float32Array(rings.length)
  for (let i = 1; i < rings.length; i++) along[i] = along[i - 1]! + Math.hypot(rings[i]!.r - rings[i - 1]!.r, rings[i]!.z - rings[i - 1]!.z)
  return along
}

/** Each ring's `v`: its run's band, by drawn length within the run. */
function bandedV(rings: readonly OutlineRing[], starts: Readonly<Record<AshtrayBand, number>>): Float32Array {
  const along = alongOf(rings)
  const ends = endsOf(starts, rings.length)
  const v = new Float32Array(rings.length)
  for (const band of BAND_ORDER) {
    const [from, to] = ASHTRAY_BANDS[band]
    const a = along[starts[band]]!, b = along[ends[band]]!
    for (let i = starts[band]; i <= ends[band]; i++) v[i] = from + ((to - from) * (along[i]! - a)) / (b - a || 1)
  }
  return v
}

/** Where on the outline a point of a band's picture lies: its run, `t` of
 *  the way along it (by drawn length), as how far out and how high. */
export function outlineAt(band: AshtrayBand, t: number, steps = 4): OutlineRing {
  const { rings, starts, along } = ashtrayOutline(steps)
  const ends = endsOf(starts, rings.length)
  const a = along[starts[band]]!, b = along[ends[band]]!
  const want = a + (b - a) * Math.max(0, Math.min(1, t))
  for (let i = starts[band] + 1; i <= ends[band]; i++) {
    if (want <= along[i]! + 1e-9) {
      const s = (want - along[i - 1]!) / (along[i]! - along[i - 1]! || 1)
      const p = rings[i - 1]!, q = rings[i]!
      return { r: p.r + (q.r - p.r) * s, z: p.z + (q.z - p.z) * s }
    }
  }
  return rings[ends[band]]!
}

/** How high the bowl's floor is `r` out from the middle (r inside the floor). */
export function floorAt(r: number): number {
  const floor = FLOOR()
  const at = Math.max(0, Math.min(ASHTRAY.floorOut, r))
  for (let i = 1; i < floor.length; i++) {
    const a = floor[i - 1]!, b = floor[i]!
    if (at <= b.r) return a.z + ((b.z - a.z) * (at - a.r)) / (b.r - a.r || 1)
  }
  return floor[floor.length - 1]!.z
}

/** The floor's rings, from its middle out: made once. */
let floorRings: readonly OutlineRing[] | null = null
const FLOOR = (): readonly OutlineRing[] => {
  if (floorRings) return floorRings
  const { rings, starts } = ashtrayOutline(1)
  floorRings = rings.slice(starts.well).filter(ring => ring.r <= ASHTRAY.floorOut + 1e-9).sort((a, b) => a.r - b.r)
  return floorRings
}

// ── the rests ─────────────────────────────────────────────────────────

/** The height the rests cut the rim down to at a point, or the rim's own
 *  height where no rest crosses it. */
export function restCut(r: number, angle: number, rests: readonly number[]): number {
  const axis = ASHTRAY.height - REST.depth + REST.radius
  let cut = Infinity
  for (const rest of rests) {
    // Only the sine and cosine of the turn between them are asked, so it
    // needs no folding into -π..π.
    const turned = angle - rest
    if (Math.cos(turned) <= 0) continue
    const across = Math.abs(r * Math.sin(turned))
    if (across >= REST.radius) continue
    cut = Math.min(cut, axis - Math.sqrt(REST.radius * REST.radius - across * across))
  }
  return Math.min(ASHTRAY.height, cut)
}

/** Where a point of the outline lies once the rests are cut: pressed down
 *  above `REST.zone` so the rim's top follows the channel. */
export function cutHeight(r: number, z: number, angle: number, rests: readonly number[]): number {
  if (z <= REST.zone) return z
  const cut = restCut(r, angle, rests)
  if (cut >= ASHTRAY.height) return z
  return REST.zone + ((z - REST.zone) * (cut - REST.zone)) / (ASHTRAY.height - REST.zone)
}

/** The angles the turning is cut at: evenly round the whole, and gathered
 *  close across each rest, sorted, none two closer than a hair. */
export function columnAngles(rests: readonly number[], tier: Tier, segments: AshtraySegments = ASHTRAY_SEGMENTS[tier]): number[] {
  const { around, perRest } = segments
  const angles: number[] = []
  for (let i = 0; i < around; i++) angles.push((i / around) * Math.PI * 2)
  // Across a rest: the channel is `REST.radius` either side of its line,
  // which is widest in angle at the lip. A little past it each way.
  const half = Math.asin(Math.min(1, (REST.radius * 1.15) / ASHTRAY.lip))
  for (const rest of rests) {
    for (let i = 0; i <= perRest; i++) {
      const t = -1 + (2 * i) / perRest
      // Closer near the edges, where the channel turns up into the rim.
      const eased = Math.sign(t) * Math.sin((Math.abs(t) * Math.PI) / 2)
      angles.push(rest + eased * half)
    }
  }
  const folded = angles.map(a => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).sort((a, b) => a - b)
  const kept: number[] = []
  for (const a of folded) if (!kept.length || a - kept[kept.length - 1]! > 1e-3) kept.push(a)
  if (Math.PI * 2 - kept[kept.length - 1]! + kept[0]! < 1e-3) kept.pop()
  return kept
}

/** A run of rings turned about z with the rests cut, as one grid of
 *  vertices: positions, normals (out of the solid), `u` by angle and the
 *  given `v` of each ring. */
function turnRings(rings: readonly OutlineRing[], v: Float32Array, angles: readonly number[], rests: readonly number[], lift = 0): {
  readonly positions: Float32Array; readonly normals: Float32Array; readonly uvs: Float32Array; readonly cols: number; readonly around: number
} {
  const around = angles.length
  const cols = around + 1
  const count = rings.length
  const positions = new Float32Array(count * cols * 3)
  const uvs = new Float32Array(count * cols * 2)
  for (let i = 0; i < count; i++) {
    const ring = rings[i]!
    for (let j = 0; j < cols; j++) {
      const angle = angles[j % around]!
      const at = (i * cols + j) * 3
      positions[at] = ring.r * Math.cos(angle)
      positions[at + 1] = ring.r * Math.sin(angle)
      positions[at + 2] = (ring.r <= 0 ? ring.z : cutHeight(ring.r, ring.z, angle, rests)) + lift
      const uv = (i * cols + j) * 2
      // The seam column is a whole turn round.
      uvs[uv] = j === around ? 1 : angle / (Math.PI * 2)
      uvs[uv + 1] = v[i]!
    }
  }

  const normals = new Float32Array(count * cols * 3)
  const p = (i: number, j: number): number => (i * cols + ((j + around) % around)) * 3
  for (let i = 0; i < count; i++) {
    const before = Math.max(0, i - 1), after = Math.min(count - 1, i + 1)
    for (let j = 0; j < cols; j++) {
      const a = p(before, j), b = p(after, j), c = p(i, j - 1), d = p(i, j + 1)
      // Along the outline, and round it.
      const ix = positions[b]! - positions[a]!, iy = positions[b + 1]! - positions[a + 1]!, iz = positions[b + 2]! - positions[a + 2]!
      const ax = positions[d]! - positions[c]!, ay = positions[d + 1]! - positions[c + 1]!, az = positions[d + 2]! - positions[c + 2]!
      // round × along points out of the solid.
      let nx = ay * iz - az * iy
      let ny = az * ix - ax * iz
      let nz = ax * iy - ay * ix
      let length = Math.hypot(nx, ny, nz)
      if (length < 1e-9) {
        // A ring closed to a point: the middle of the underside faces down,
        // the middle of the floor up.
        nx = 0; ny = 0; nz = i === 0 ? -1 : 1; length = 1
      }
      const at = (i * cols + j) * 3
      normals[at] = nx / length
      normals[at + 1] = ny / length
      normals[at + 2] = nz / length
    }
  }
  return { positions, normals, uvs, cols, around }
}

/** The rings `from`..`to` of a turned grid, as the arrays of one mesh. */
function sliceGrid(grid: ReturnType<typeof turnRings>, from: number, to: number): ShapeArrays {
  const { cols, around } = grid
  const rings = to - from + 1
  const indices = new Uint32Array((rings - 1) * around * 6)
  let k = 0
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * cols + j
      const b = a + cols
      indices[k++] = a; indices[k++] = a + 1; indices[k++] = b
      indices[k++] = b; indices[k++] = a + 1; indices[k++] = b + 1
    }
  }
  return {
    positions: grid.positions.slice(from * cols * 3, (to + 1) * cols * 3),
    normals: grid.normals.slice(from * cols * 3, (to + 1) * cols * 3),
    uvs: grid.uvs.slice(from * cols * 2, (to + 1) * cols * 2),
    indices,
  }
}

/** The four runs of the turned ashtray, each the arrays of one mesh. */
export interface AshtrayBody {
  readonly foot: ShapeArrays
  readonly body: ShapeArrays
  readonly rim: ShapeArrays
  readonly well: ShapeArrays
}

/**
 * Turn the ashtray with its rests cut, as four meshes that meet without a
 * seam (their shared rings carry the same normal: normals are measured over
 * the whole outline, then the arrays are split).
 *
 * `u` runs once round by angle (the seam column doubled, so a picture
 * wraps), `v` along each run's own band (`ASHTRAY_BANDS`). Normals point out
 * of the solid: up on the rim and the floor, down under it, toward the
 * middle on the bowl's wall.
 */
export function turnAshtray(rests: readonly number[], tier: Tier, segments: AshtraySegments = ASHTRAY_SEGMENTS[tier]): AshtrayBody {
  const { rings, starts } = ashtrayOutline(segments.arc)
  const grid = turnRings(rings, bandedV(rings, starts), columnAngles(rests, tier, segments), rests)
  const ends = endsOf(starts, rings.length)
  return {
    foot: sliceGrid(grid, starts.foot, ends.foot),
    body: sliceGrid(grid, starts.body, ends.body),
    rim: sliceGrid(grid, starts.rim, ends.rim),
    well: sliceGrid(grid, starts.well, ends.well),
  }
}

/** The gilt line: where on the rim's outer round it is laid (radians round
 *  that edge, 0 facing out, π/2 facing up) and how far it stands proud. */
export const GILT_LINE = Object.freeze({ from: 0.5, to: 0.8, proud: 0.012 })

/**
 * A thin gilt line round the outer edge of the rim, laid on its round a
 * hair proud of the glaze, dipping with the rim through every rest, so it
 * reads as the one mark of the house on the ashtray.
 */
export function giltLine(rests: readonly number[], tier: Tier): ShapeArrays {
  const round = ASHTRAY.round
  const cr = ASHTRAY.radius - round, cz = ASHTRAY.height - round
  const steps = 3
  const rings: OutlineRing[] = []
  for (let i = 0; i < steps; i++) {
    const t = GILT_LINE.from + ((GILT_LINE.to - GILT_LINE.from) * i) / (steps - 1)
    rings.push({ r: cr + (round + GILT_LINE.proud) * Math.cos(t), z: cz + (round + GILT_LINE.proud) * Math.sin(t) })
  }
  const v = new Float32Array(rings.map((_, i) => i / (steps - 1)))
  const grid = turnRings(rings, v, columnAngles(rests, tier), rests)
  return sliceGrid(grid, 0, steps - 1)
}

/** The streak of the key on a glass rim's top: where round the rim it lies
 *  (radians from +x), how far out, and how wide at its widest. It lies where
 *  no rest is cut, at the far side, toward the key, near the inner edge, so
 *  the dark edge of the bowl's wall lies behind it. */
export const GLASS_STREAK = Object.freeze({ from: 1.08, to: 2.12, r: 6.75, width: 0.14, lift: 0.006 })

/**
 * A thin bright streak on the rim's flat top: a strip of the rim, a hair
 * above it, narrowing to nothing at both ends. Glass on a light desk reads
 * by its edge and by the one hard line of light along its top.
 */
export function glassStreak(steps = 24): ShapeArrays {
  const cols = steps + 1
  const positions = new Float32Array(cols * 2 * 3)
  const normals = new Float32Array(cols * 2 * 3)
  const uvs = new Float32Array(cols * 2 * 2)
  for (let j = 0; j < cols; j++) {
    const t = j / steps
    const angle = GLASS_STREAK.from + (GLASS_STREAK.to - GLASS_STREAK.from) * t
    const half = (GLASS_STREAK.width / 2) * Math.sin(Math.PI * t) ** 0.6
    for (let side = 0; side < 2; side++) {
      const r = GLASS_STREAK.r + (side ? half : -half)
      const at = (side * cols + j) * 3
      positions[at] = r * Math.cos(angle)
      positions[at + 1] = r * Math.sin(angle)
      positions[at + 2] = ASHTRAY.height + GLASS_STREAK.lift
      normals[at + 2] = 1
      const uv = (side * cols + j) * 2
      uvs[uv] = t
      uvs[uv + 1] = side
    }
  }
  const indices = new Uint32Array(steps * 6)
  let k = 0
  for (let j = 0; j < steps; j++) {
    const a = j, b = j + cols
    indices[k++] = a; indices[k++] = b; indices[k++] = a + 1
    indices[k++] = a + 1; indices[k++] = b; indices[k++] = b + 1
  }
  return { positions, normals, uvs, indices }
}

// ── the ash ───────────────────────────────────────────────────────────

/** How much ash a full ashtray holds, as pieces knocked off a cigar; how
 *  wide the bed of loose ash under them spreads at the most; how high it
 *  heaps (a dusting, never a heap); how much of a piece sinks into the bed;
 *  how flat a piece slumps as it lands (its height of its width). */
export const ASH = Object.freeze({ pieces: 5, bed: 3.9, bedMin: 1.6, mound: 0.1, sink: 0.3, squash: 0.74 })

/** How long a piece is, and how round: a length of a cigar's ash, as long
 *  as a smoker lets it grow, a little narrower than the cigar it fell from
 *  and slumped, so it lies long and low, never a barrel. */
export const ASH_PIECE = Object.freeze({ shortest: 2.9, longest: 3.8, thinnest: 0.6, thickest: 0.7 })

/** One piece of ash lying in the bowl: a length of the cigar's ash, its
 *  broken end at its own -x and its coal end, the cone it held into the
 *  coal, at +x. */
export interface AshPiece {
  readonly x: number
  readonly y: number
  readonly z: number
  /** Turned in the plane of the desk. */
  readonly turn: number
  /** Tipped a little, as it fell. */
  readonly tip: number
  readonly length: number
  readonly radius: number
  /** Which of the ash's two tones it reads as. */
  readonly pale: boolean
}

/** How many pieces lie in the bowl for an amount of ash (0 to 1). */
export const ashPieces = (amount: number): number =>
  amount <= 0 ? 0 : Math.max(1, Math.min(ASH.pieces, Math.round(amount * ASH.pieces)))

/** How wide the bed of loose ash lies for an amount (0 for none). */
export const ashBed = (amount: number): number =>
  amount <= 0 ? 0 : ASH.bedMin + (ASH.bed - ASH.bedMin) * Math.min(1, amount)

/** Where the five pieces of a full ashtray lie on its floor, flat, in the
 *  order they fall: the same every time, so a fuller ashtray only adds
 *  pieces to the ones there. Laid by hand, none over another, each end on
 *  the floor clear of the bowl's wall. The first fell off a cigar lying in
 *  the first rest, so it lies under the cigar's foot, turned across the
 *  rest as it rolled when it landed: never in line with the cigar, where it
 *  would read as more of it. */
const LAID: readonly { readonly x: number; readonly y: number; readonly turn: number; readonly length: number; readonly radius: number; readonly tip: number }[] = Object.freeze([
  { x: -1.75, y: -1.6, turn: REST_ANGLES.two[0]! - 0.85, length: 3.3, radius: 0.66, tip: 0.04 },
  { x: 2.7, y: -0.15, turn: 1.75, length: 3, radius: 0.64, tip: -0.05 },
  { x: -2.3, y: 1.6, turn: 1.95, length: 3.4, radius: 0.7, tip: 0.04 },
  { x: 1.1, y: 2.85, turn: 2.95, length: 3.1, radius: 0.62, tip: -0.03 },
  { x: 0.45, y: -3.15, turn: 0.12, length: 2.9, radius: 0.6, tip: 0.06 },
].map(piece => Object.freeze(piece)))

/**
 * Where the pieces lie for an amount of ash: the same amount, the same
 * pieces, every time, and more ash only adds pieces. The first falls under
 * the first rest's foot (where a cigar resting there drops its ash), the
 * rest about the bowl's floor, none over another, each slumped flat and
 * sunk a third of its height into the floor or the bed, as fallen ash
 * settles. `z` is its centre line's height once slumped (`ASH.squash`).
 */
export function ashLaid(amount: number): AshPiece[] {
  const n = ashPieces(amount)
  const bed = ashBed(amount)
  return LAID.slice(0, n).map((piece, i) => {
    const r = Math.hypot(piece.x, piece.y)
    const onBed = r < bed ? ASH.mound * Math.min(1, amount) * (1 - (r / bed) ** 2) : 0
    return {
      x: piece.x, y: piece.y,
      z: floorAt(r) + onBed + piece.radius * ASH.squash * (1 - ASH.sink),
      turn: piece.turn, tip: piece.tip,
      length: piece.length, radius: piece.radius,
      pale: i % 2 === 0,
    }
  })
}

/** Where along a piece's picture its broken end, its side and its coal
 *  cone lie (`v`, from..to). */
export const PIECE_BANDS = Object.freeze({
  broken: Object.freeze([0, 0.12]) as readonly [number, number],
  side: Object.freeze([0.12, 0.76]) as readonly [number, number],
  cone: Object.freeze([0.76, 1]) as readonly [number, number],
})

/** One piece's shape: a length of the cigar's ash along x, centred, round
 *  (it is slumped flat as it is laid, `ASH.squash`). At its -x end it broke
 *  from the ash before it: a ragged face, jagged round its edge, never
 *  stepped. Along it it is lumpy and uneven, as ash is, with no rings; at
 *  +x it narrows to the blunt, uneven cone it held into the coal. Its
 *  picture lies on it by `PIECE_BANDS`. */
export function ashPieceArrays(piece: Pick<AshPiece, 'length' | 'radius'>, around: number): ShapeArrays {
  const half = piece.length / 2
  const R = piece.radius
  const cone = Math.min(R * 1.25, piece.length * 0.45)
  const sideFrom = -half + 0.12, sideTo = half - cone
  const broken = [
    { x: -half + 0.1, r: 0 }, { x: -half + 0.02, r: R * 0.42 }, { x: -half, r: R * 0.8 }, { x: sideFrom, r: R },
  ]
  const side = Array.from({ length: 5 }, (_, k) => ({ x: sideFrom + ((sideTo - sideFrom) * (k + 1)) / 6, r: R }))
  // Its +x end: the cone it held into the coal.
  const end = [{ x: sideTo, r: R }, { x: half - cone * 0.6, r: R * 0.9 }, { x: half - cone * 0.3, r: R * 0.62 }, { x: half - 0.08, r: R * 0.24 }, { x: half, r: 0 }]
  const profile = [...broken, ...side, ...end]
  const seed = piece.length * 7.1
  const made = lathe(profile, around, (x, angle, radius) => {
    // Ragged round a broken edge: by the angle round it, so its face is
    // jagged, never terraced. Lumpy along it, slowly and deeply, as ash
    // crumbles, so no piece is ever a turned barrel.
    const fromBroken = x + half
    const ragged = fromBroken < 0.2 ? 0.2 * (1 - fromBroken / 0.2) * Math.abs(Math.sin(angle * 5 + seed) * 0.6 + Math.sin(angle * 9 + seed * 2.3) * 0.4) : 0
    const lumps = 0.13 * ringNoise(x * 0.45, angle * 0.7, seed) + 0.05 * ringNoise(x * 1.3, angle, seed + 5)
    return radius * (1 + lumps - ragged)
  })
  // Its picture by band: the broken face, the side, the cone, each by its
  // drawn length.
  const bands: readonly (readonly [number, number, readonly [number, number]])[] = [
    [0, broken.length - 1, PIECE_BANDS.broken],
    [broken.length - 1, broken.length + side.length, PIECE_BANDS.side],
    [broken.length + side.length, profile.length - 1, PIECE_BANDS.cone],
  ]
  const along = new Float32Array(profile.length)
  for (let i = 1; i < profile.length; i++) along[i] = along[i - 1]! + Math.hypot(profile[i]!.x - profile[i - 1]!.x, profile[i]!.r - profile[i - 1]!.r)
  const cols = Math.max(3, Math.floor(around)) + 1
  const uvs = new Float32Array(made.uvs)
  for (const [from, to, [v0, v1]] of bands) {
    for (let i = from; i <= to; i++) {
      const v = v0 + ((v1 - v0) * (along[i]! - along[from]!)) / (along[to]! - along[from]! || 1)
      for (let j = 0; j < cols; j++) uvs[(i * cols + j) * 2 + 1] = v
    }
  }
  return { ...made, uvs }
}

/** Smooth noise over the plane of the desk, in centimetres: levels from 0
 *  to 1, the same seed the same field, with no pole and no seam (a bed's
 *  picture and its height are read off it by where they are, never by an
 *  angle round a middle). */
export function planeNoise(seed: number): (x: number, y: number) => number {
  const hash = (i: number, j: number): number => {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(Math.round(seed * 1000), 2246822519)) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  const ease = (t: number): number => t * t * (3 - 2 * t)
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y)
    const fx = ease(x - i), fy = ease(y - j)
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1)
    const top = a + (b - a) * fx
    return top + (c + (d - c) * fx - top) * fy
  }
}

/** How far the bed reaches at an angle round, of its size: its edge
 *  wanders round in a few soft lobes, never a frill. */
export const bedReach = (angle: number): number => 1 + 0.1 * Math.sin(angle * 2 + 0.7) * Math.cos(angle * 3 + 1.9) + 0.05 * Math.sin(angle * 5 + 2.4)

/** How high the loose ash lies over the floor's own height at a point:
 *  a low dusting, highest at its middle, in soft little drifts, nothing at
 *  its edge. */
const BED_DRIFT = planeNoise(5.3)
function bedLift(x: number, y: number, bed: number, amount: number): number {
  const t = Math.min(1, Math.hypot(x, y) / (bed * bedReach(Math.atan2(y, x))))
  const fall = 1 - t * t
  const drifts = (BED_DRIFT(x * 1.4, y * 1.4) - 0.5) * 0.12 + (BED_DRIFT(x * 3.1 + 7, y * 3.1 + 3) - 0.5) * 0.05
  return 0.02 + Math.max(0, ASH.mound * Math.min(1, amount) + drifts) * fall
}

/** The bed of loose ash on the floor: a low dusting, wider and a little
 *  higher with more ash, in soft drifts, its edge in soft lobes, lying just
 *  over the floor. A disc of rings out from its middle, `around` round.
 *  Its picture lies on it flat, as seen from above (`bedPoint`): so it has
 *  no pole at its middle and no seam. */
export function ashBedArrays(amount: number, around: number): ShapeArrays | null {
  const bed = ashBed(amount)
  if (bed <= 0) return null
  const rings = 8
  const cols = Math.max(6, Math.floor(around))
  const count = 1 + rings * cols
  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const uvs = new Float32Array(count * 2)
  const height = (x: number, y: number): number => floorAt(Math.hypot(x, y)) + bedLift(x, y, bed, amount)
  const put = (k: number, x: number, y: number): void => {
    positions[k * 3] = x; positions[k * 3 + 1] = y; positions[k * 3 + 2] = height(x, y)
    // Its normal from how the height leans, a hair either way.
    const e = 0.02
    const gx = (height(x + e, y) - height(x - e, y)) / (2 * e), gy = (height(x, y + e) - height(x, y - e)) / (2 * e)
    const n = Math.hypot(gx, gy, 1)
    normals[k * 3] = -gx / n; normals[k * 3 + 1] = -gy / n; normals[k * 3 + 2] = 1 / n
    uvs[k * 2] = (x / (bed * BED_SPAN) + 1) / 2; uvs[k * 2 + 1] = (y / (bed * BED_SPAN) + 1) / 2
  }
  put(0, 0, 0)
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j < cols; j++) {
      const angle = (j / cols) * Math.PI * 2
      const r = bed * bedReach(angle) * (i / rings)
      put(1 + (i - 1) * cols + j, r * Math.cos(angle), r * Math.sin(angle))
    }
  }
  const indices = new Uint32Array((cols + (rings - 1) * cols * 2) * 3)
  let k = 0
  for (let j = 0; j < cols; j++) { indices[k++] = 0; indices[k++] = 1 + j; indices[k++] = 1 + ((j + 1) % cols) }
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < cols; j++) {
      const a = 1 + (i - 1) * cols + j, b = 1 + (i - 1) * cols + ((j + 1) % cols)
      const c = a + cols, d = b + cols
      indices[k++] = a; indices[k++] = c; indices[k++] = b
      indices[k++] = b; indices[k++] = c; indices[k++] = d
    }
  }
  return { positions, normals, uvs, indices }
}

/** How far the bed's picture reaches each way from its middle, of the
 *  bed's own size: past its furthest lobe, so no part of it reads the
 *  picture's edge. */
export const BED_SPAN = 1.2

/** A point of the bed's picture (`u` across, `v` up it, each 0 to 1) as a
 *  point on the desk about the bowl's middle: the picture lies flat over
 *  the bed, `BED_SPAN` of `bed` out each way from its middle. */
export function bedPoint(u: number, v: number, bed: number): { readonly x: number; readonly y: number } {
  return { x: (u * 2 - 1) * bed * BED_SPAN, y: (v * 2 - 1) * bed * BED_SPAN }
}

/** How near a point on the floor comes to a piece's centre line. */
export function nearPiece(x: number, y: number, piece: Pick<AshPiece, 'x' | 'y' | 'turn' | 'length'>): number {
  const dx = Math.cos(piece.turn) * piece.length / 2, dy = Math.sin(piece.turn) * piece.length / 2
  const x0 = piece.x - dx, y0 = piece.y - dy, vx = dx * 2, vy = dy * 2
  const t = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy || 1)))
  return Math.hypot(x - (x0 + vx * t), y - (y0 + vy * t))
}

/** A shape turned about x, stood up so it is turned about z instead
 *  (x → z, y → y, z → -x): the lathe's axis becomes the desk's upright. */
export function standUp(arrays: ShapeArrays): ShapeArrays {
  const positions = new Float32Array(arrays.positions.length)
  const normals = new Float32Array(arrays.normals.length)
  for (let k = 0; k < arrays.positions.length; k += 3) {
    positions[k] = -arrays.positions[k + 2]!
    positions[k + 1] = arrays.positions[k + 1]!
    positions[k + 2] = arrays.positions[k]!
    normals[k] = -arrays.normals[k + 2]!
    normals[k + 1] = arrays.normals[k + 1]!
    normals[k + 2] = arrays.normals[k]!
  }
  return { positions, normals, uvs: arrays.uvs, indices: arrays.indices }
}

// ── one press deeper: what it can be, laid out beside it ─────────────

/** One thing laid beside it one press deeper, to choose by: a glazed token
 *  for each thing it can be made of, a little ashtray for each set of rests. */
export interface AshtraySample {
  readonly field: 'made' | 'rests'
  readonly option: string
  /** Its middle on the desk, in the ashtray's own frame (the ashtray's
   *  middle at the origin). */
  readonly x: number
  readonly y: number
}

/** How large the choosing things are: a token's radius and thickness, the
 *  little ashtrays' scale, and how far below the ashtray's front edge their
 *  row lies. */
export const SAMPLE = Object.freeze({ token: 1.25, thick: 0.42, scale: 0.2, gap: 0.9 })

/** The row beside the ashtray one press deeper: the tokens to its left of
 *  middle, the little ashtrays to its right, in front of it. */
export function ashtraySamples(): AshtraySample[] {
  const y = -(ASHTRAY.radius + SAMPLE.gap + ASHTRAY.radius * SAMPLE.scale)
  return [
    ...ASHTRAY_MADE.map((option, i) => ({ field: 'made' as const, option, x: -6.9 + i * 2.9, y })),
    ...ASHTRAY_RESTS.map((option, i) => ({ field: 'rests' as const, option, x: 2.6 + i * 3.9, y })),
  ]
}

/** How far the ashtray is moved up its node one press deeper, so it and its
 *  row are centred together. */
export const DEPTH_SHIFT = SAMPLE.gap / 2 + ASHTRAY.radius * SAMPLE.scale

/** The room it takes one press deeper, the row of choices with it: from a
 *  little past the ashtray's far edge to a little past the row's near one. */
export const DEPTH_EXTENT = Object.freeze({
  x: ASHTRAY_EXTENT.x,
  y: 2 * (DEPTH_SHIFT + ASHTRAY.radius + 0.3),
  z: ASHTRAY_EXTENT.z,
})

/** A glazed token: a low disc, its top a little domed and its edge round. */
export function tokenArrays(around: number): ShapeArrays {
  const R = SAMPLE.token, T = SAMPLE.thick, e = 0.12
  const profile = [
    { x: 0.02, r: 0 }, { x: 0, r: R - e }, { x: e * 0.3, r: R - e * 0.3 }, { x: e, r: R },
    { x: T - e, r: R }, { x: T - e * 0.3, r: R - e * 0.3 }, { x: T, r: R - e }, { x: T + 0.05, r: R * 0.5 }, { x: T + 0.06, r: 0 },
  ]
  return standUp(lathe(profile, around))
}

// ── a cigar laid in a rest ────────────────────────────────────────────

/** How far past the bowl's lip a cigar laid in a rest reaches, so its lit
 *  foot is over the bowl and its ash falls in. */
export const FOOT_OVER = 2.4

/** Where a rest is: the bottom of its channel at the middle of the rim,
 *  and the way along the desk toward the bowl, in radians. */
export interface AshtrayRest {
  readonly at: Point3
  readonly toward: number
  /** How wide the channel is: a cigar this wide or narrower lies in it. */
  readonly width: number
}

/** How far out from the middle a rest's point is: the middle of the rim. */
const REST_OUT = (ASHTRAY.radius + ASHTRAY.lip) / 2

/** Its rests, in the desk frame (the ashtray's middle at the origin, the
 *  desk at z = 0). */
export function ashtrayRests(rests: AshtrayRests): AshtrayRest[] {
  return REST_ANGLES[rests].map(angle => ({
    at: { x: REST_OUT * Math.cos(angle), y: REST_OUT * Math.sin(angle), z: ASHTRAY.height - REST.depth },
    toward: angle + Math.PI,
    width: REST.radius * 2,
  }))
}

/**
 * Where a cigar of this length and radius, laid along its own x with its
 * lit foot at +x and centred on its node (as artifacts/cigar draws one),
 * lies in a rest: its middle, and how far it is turned in the desk's
 * plane. It lies in the bottom of the channel, its foot `FOOT_OVER` past
 * the lip over the bowl. Measured from the rest itself, so it holds in
 * whatever frame the rest was said in. Answers null for a cigar wider than
 * the rest.
 */
export function cigarInRest(rest: AshtrayRest, cigar: { readonly length: number; readonly radius: number }): { readonly x: number; readonly y: number; readonly z: number; readonly turn: number } | null {
  if (!(cigar.radius > 0) || cigar.radius * 2 > rest.width || !(cigar.length > 0)) return null
  // From the middle of the ashtray, outward along the rest.
  const out = rest.toward + Math.PI
  const middleX = rest.at.x - REST_OUT * Math.cos(out), middleY = rest.at.y - REST_OUT * Math.sin(out)
  const foot = ASHTRAY.lip - FOOT_OVER
  const middle = foot + cigar.length / 2
  return {
    x: middleX + middle * Math.cos(out),
    y: middleY + middle * Math.sin(out),
    z: rest.at.z + cigar.radius,
    turn: rest.toward,
  }
}

// ── a rest, said as a seat (contract v5) ──────────────────────────────

/** What a cigar's box takes beyond the cigar itself, as the cigar says it
 *  (artifacts/cigar/cigar-shapes.ts `CIGAR_ROOM_LIT`, `CIGAR_ROOM_ACROSS`):
 *  `past` its lit foot (half its lit room, the box being centred), and
 *  `across` over its gauge in the desk's plane, and `deep` over its gauge
 *  out of the desk. Written here as numbers because no artifact imports
 *  another; both artifacts' specs pin them to the same values. A rest holds
 *  its cigar at its own size (`trueSize`), and lays it on its underside,
 *  half its `deep` under its roll (W3-12F, owed 9). */
export const CIGAR_BOX = Object.freeze({ past: 0.5, across: 2.4, deep: 1.2 })

/** The cigar a rest is measured for: the cigar the journal draws when none
 *  is said. Every vitola lies in the same rest at its own size (its seat is
 *  `trueSize`): the gordo its own gauge, the lancero its own. */
const RESTED = CIGAR_DEFAULT_VITOLA

/** The room a rest gives a cigar: along it, twice the longest cigar the
 *  form has (a rest is open at both ends); across, a robusto's gauge and
 *  its box's room. Every cigar lies in it at its own size, lit or whole: the
 *  room says where a cigar reaches, never how large it is drawn. */
export const REST_ROOM = Object.freeze({
  x: 2 * Math.max(...CIGAR_VITOLAS.map(vitola => cigarLength(vitola))),
  y: 2 * cigarRadius(RESTED) + CIGAR_BOX.across,
})

/** Where the shadow on the desk under a cigar laid in a rest lies, measured
 *  for the cigar a rest is measured for (`RESTED`), in centimetres out from
 *  the ashtray's middle along the rest: its axis's height over the desk,
 *  how wide the shadow is across it, and the strip under the part out past
 *  the rim, no further than the shortest cigar burned down still reaches
 *  at its own size (a petit corona's leaf alone lies out past 12.6): every
 *  cigar laid in a rest is over all of it. */
export const RESTED_UNDER = Object.freeze({
  axis: ASHTRAY.height - REST.depth + cigarRadius(RESTED),
  across: 2 * cigarRadius(RESTED) * 0.85,
  desk: Object.freeze({ from: ASHTRAY.radius, to: ASHTRAY.radius + 4.4 }),
})

/** The name of a rest's seat: `rest-1`, `rest-2`, … in the order its rests
 *  are said. */
export const restSeatName = (index: number): string => `rest-${index + 1}`

/** A rest said as the contract's seat, in the frame the rest was said in:
 *  the cigar's foot end over the bowl, `FOOT_OVER` in from the lip as
 *  `cigarInRest` lays it (its box ends a little past it, `CIGAR_BOX.past`),
 *  at its own size (`trueSize`), lying on its underside in the bottom of the
 *  channel, its axis its own radius above it (taken by its underside, half
 *  its box's `deep` under its roll, so any gauge lies right), its length
 *  along the rest toward the bowl (`right`), its own up across the rest in
 *  the desk's plane (`up`), so its own z, the way it faces when it lies on
 *  a page, is out of the desk: its band's seal toward whoever looks down
 *  at it, its shadow under it. It takes a cigar and nothing else. */
export function restSeat(rest: AshtrayRest, index: number): DecorSeat {
  const out = rest.toward + Math.PI
  const middleX = rest.at.x - REST_OUT * Math.cos(out), middleY = rest.at.y - REST_OUT * Math.sin(out)
  const end = ASHTRAY.lip - FOOT_OVER - CIGAR_BOX.past
  return {
    name: restSeatName(index),
    at: { x: middleX + end * Math.cos(out), y: middleY + end * Math.sin(out), z: rest.at.z - CIGAR_BOX.deep / 2 },
    room: REST_ROOM,
    trueSize: true,
    right: { x: Math.cos(rest.toward), y: Math.sin(rest.toward), z: 0 },
    up: { x: -Math.sin(rest.toward), y: Math.cos(rest.toward), z: 0 },
    by: { x: 1, z: -1 },
    words: ['cigar'],
  }
}

/** How many triangles it draws at a tier, with an amount of ash; one press
 *  deeper (`depth`), with its row of choices too. */
export function ashtrayTriangles(rests: AshtrayRests, tier: Tier, amount: number, depth = false): number {
  const turned = turnAshtray(REST_ANGLES[rests], tier)
  const of = (arrays: ShapeArrays): number => arrays.indices.length / 3
  const around = ASHTRAY_SEGMENTS[tier].ash
  const pieces = ashLaid(amount).reduce((sum, piece) => sum + of(ashPieceArrays(piece, around)), 0)
  const bed = ashBedArrays(amount, around * 2)
  const gilt = of(giltLine(REST_ANGLES[rests], tier))
  let row = 0
  if (depth) {
    for (const option of ASHTRAY_RESTS) {
      const little = turnAshtray(REST_ANGLES[option], tier, SAMPLE_SEGMENTS)
      row += of(little.foot) + of(little.body) + of(little.rim) + of(little.well)
    }
    row += ASHTRAY_MADE.length * of(tokenArrays(SAMPLE_SEGMENTS.around))
  }
  return of(turned.foot) + of(turned.body) + of(turned.rim) + of(turned.well) + gilt + pieces + (bed ? of(bed) : 0) + row
}
