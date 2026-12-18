// revolucionstyle.com/decor/artifacts/lighter/lighter-shape.ts
//
// THE LIGHTER'S SHAPES AND PICTURES, AS NUMBERS.
//
// A pocket lighter of brass, a real one's size, in centimetres (one unit is a
// centimetre, as the cigar's): a case and a lid with rounded corners and
// softly rounded edges, a hinge knuckle where they meet on the right, and,
// under the lid, the insert's neck, a chimney pierced with two rows of holes,
// the flint wheel and the wick. It lies on its back on the desk, its face to
// the viewer, its top up the picture, as the cigar lies with its smoke going
// up the picture. The lid swings open in the plane of its face, about the
// hinge, and stands up on the right of the chimney; the flame rises from the
// wick, up the picture.
//
// Pure numbers: no library, no page. The maker (lighter-decor.ts) hands these
// arrays to whatever 3D library the frame lends it. Colours are mixed from
// the look's tints (look/journal-look.ts) and written as bytes; no colour is
// named here.

import { BURN_TINT, MATERIAL_TINT, deepen, mix, toNumber, type Hex, type Look } from '../../look/journal-look.js'

/** The arrays a shape is made of (the same as kit/lathe.ts hands over). */
export interface ShapeArrays {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly uvs: Float32Array
  readonly indices: Uint32Array
}

// ── its measure ───────────────────────────────────────────────────────

/** The lighter, in centimetres: as wide as a pocket lighter, its case and
 *  its lid, the hair between them, how thick it lies, how round its edges
 *  are, and how round its outer corners and its seam corners. */
export const LIGHTER = Object.freeze({
  width: 3.8,
  case: 3.6,
  lid: 1.45,
  seam: 0.02,
  depth: 1.3,
  bevel: 0.2,
  corner: 0.5,
  square: 0.08,
})

/** Where the lid turns: the top right corner of the case, a knuckle there. */
export const HINGE = Object.freeze({ x: LIGHTER.width / 2, y: LIGHTER.case, radius: 0.12, length: LIGHTER.depth * 0.6 })

/** How far the lid swings open about the hinge, in radians (it turns the
 *  way the clock does, and stands up on the right of the chimney). */
export const LID_OPEN = -1.75

/** The insert's neck, standing a little proud of the case where the lid closes on it. */
export const NECK = Object.freeze({ inset: 0.14, below: 0.05, above: 0.1, depthInset: 0.11 })

/** The chimney on the neck: where it stands, how tall, and its holes. */
export const CHIMNEY = Object.freeze({
  left: -1.5,
  right: 0.4,
  bottom: LIGHTER.case + NECK.above,
  top: LIGHTER.case + 1.25,
  back: 0.2,
  front: LIGHTER.depth - 0.2,
  holes: Object.freeze({ rows: 2, columns: 4, radius: 0.11 }),
})

/** The middle of the chimney, across: where the wick stands. */
export const CHIMNEY_MIDDLE = (CHIMNEY.left + CHIMNEY.right) / 2

/** The two ears the chimney's front and back walls reach out into on its
 *  right, where the wheel is held: how thick each plate is, how far above
 *  the wheel's middle they come (they hold it by its middle, its knurl
 *  standing clear above them), and how round their top is. */
export const EAR = Object.freeze({ thick: 0.035, above: 0.05, round: 0.2 })

/** The flint wheel: its middle, its size, how thick. Its axis runs toward
 *  the viewer, so its face is seen round, its knurled rim at its edge. It
 *  sits between the chimney's ears, just right of its wall, on a rivet. */
export const WHEEL = Object.freeze({
  x: CHIMNEY.right + 0.32 + 0.06,
  y: LIGHTER.case + 0.62,
  radius: 0.32,
  thickness: CHIMNEY.front - CHIMNEY.back - 2 * EAR.thick - 0.04,
  ridges: 24,
})

/** The rivet the wheel turns on: through both ears, a small domed head on the front one. */
export const RIVET = Object.freeze({ radius: 0.055, head: 0.1, dome: 0.05 })

/** The ears' outline, in the face's plane: from just inside the chimney's
 *  right wall out past the wheel's middle, and from the chimney's foot up
 *  to just above the wheel's middle, rounded at the top on the right. */
export const earOutline = (): SlabOutline => ({
  x0: CHIMNEY.right - 0.04,
  y0: CHIMNEY.bottom,
  x1: WHEEL.x + WHEEL.radius * 0.78,
  y1: WHEEL.y + EAR.above,
  round: [0.02, 0.02, EAR.round, 0.02],
})

/** The wick: where it stands in the chimney, how high it reaches. */
export const WICK = Object.freeze({ x: CHIMNEY_MIDDLE, bottom: CHIMNEY.bottom, top: LIGHTER.case + 0.5, radius: 0.07 })

/** The two flames a lighter may give: a soft one, broad and slow, and a jet,
 *  narrow and quick: how long, how wide (its radius), how far up its hot
 *  core reaches (a part of its length), and how much it flickers. */
export const LIGHTER_FLAMES = ['soft', 'jet'] as const
export type LighterFlame = (typeof LIGHTER_FLAMES)[number]
export const FLAME: Readonly<Record<LighterFlame, { readonly length: number; readonly radius: number; readonly core: number; readonly flicker: number }>> = Object.freeze({
  soft: Object.freeze({ length: 3.2, radius: 0.5, core: 0.55, flicker: 1 }),
  jet: Object.freeze({ length: 2.6, radius: 0.2, core: 0.75, flicker: 0.35 }),
})

/** Where a flame stands: just above the wick's tip. */
export const FLAME_FOOT = Object.freeze({ x: WICK.x, y: WICK.top - 0.05, z: LIGHTER.depth / 2 })

/** Its three finishes, as the brass tints of the look name them. */
export const LIGHTER_FINISHES = ['polished', 'satin', 'aged'] as const
export type LighterFinish = (typeof LIGHTER_FINISHES)[number]
export const FINISH_TINT: Readonly<Record<LighterFinish, keyof typeof MATERIAL_TINT.brass>> = Object.freeze({
  polished: 'bright',
  satin: 'base',
  aged: 'shade',
})
/** How rough each finish is, as a metal map holds it: on the face's pattern,
 *  and on its polished panel. */
export const FINISH_ROUGH: Readonly<Record<LighterFinish, { readonly face: number; readonly panel: number }>> = Object.freeze({
  polished: Object.freeze({ face: 0.26, panel: 0.12 }),
  satin: Object.freeze({ face: 0.44, panel: 0.26 }),
  aged: Object.freeze({ face: 0.4, panel: 0.3 }),
})

/** How much each finish has been carried: a patina darkening its cuts and
 *  lying unevenly over its face, and its edges and corners worn back to
 *  bright metal where a pocket and a hand rub it. Polished is new. */
export const FINISH_AGE: Readonly<Record<LighterFinish, number>> = Object.freeze({ polished: 0, satin: 0.25, aged: 1 })

/** What is cut into its face: a field of small diamonds, fine lines, or nothing. */
export const LIGHTER_FACES = ['diamond', 'lines', 'plain'] as const
export type LighterFace = (typeof LIGHTER_FACES)[number]

/** The polished panel on the case's face, where the hexagon is engraved,
 *  in centimetres from the case's bottom middle. It lies wholly below the
 *  band the lid wears (`lidBand`), so the lid's face is pattern only. */
export const PANEL = Object.freeze({ y: 1.32, halfWide: 1.02, halfTall: 0.6, round: 0.24, rim: 0.05, mark: 0.4, groove: 0.036 })

/** How far up the case's face the lid's face is taken from: its top band. */
export const lidBand = (): number => LIGHTER.case - LIGHTER.lid

// ── the room it takes ─────────────────────────────────────────────────

/** A point turned about the hinge by `angle`. */
export function aboutHinge(x: number, y: number, angle: number): { x: number; y: number } {
  const dx = x - HINGE.x, dy = y - HINGE.y
  const c = Math.cos(angle), s = Math.sin(angle)
  return { x: HINGE.x + dx * c - dy * s, y: HINGE.y + dx * s + dy * c }
}

/** The lid's four corners, closed, in the case's frame. */
const lidCorners = (): { x: number; y: number }[] => {
  const bottom = LIGHTER.case + LIGHTER.seam, top = bottom + LIGHTER.lid, half = LIGHTER.width / 2
  return [{ x: -half, y: bottom }, { x: half, y: bottom }, { x: half, y: top }, { x: -half, y: top }]
}

/**
 * Everything it can take, closed, open, burning and in the hand: the case,
 * the lid at every angle it passes through, the tallest flame. The frame is
 * told this room once and never has to fit the lighter again when its lid
 * swings or its flame rises, as the pen's room holds its posted cap.
 */
export function lighterEnvelope(): { readonly min: { x: number; y: number }; readonly max: { x: number; y: number } } {
  const half = LIGHTER.width / 2
  let x0: number = -half, x1: number = half, y0 = 0, y1: number = LIGHTER.case
  for (let step = 0; step <= 16; step++) {
    const angle = (LID_OPEN * step) / 16
    for (const corner of lidCorners()) {
      const at = aboutHinge(corner.x, corner.y, angle)
      x0 = Math.min(x0, at.x); x1 = Math.max(x1, at.x); y0 = Math.min(y0, at.y); y1 = Math.max(y1, at.y)
    }
  }
  const tallest = Math.max(...LIGHTER_FLAMES.map(flame => FLAME[flame].length))
  y1 = Math.max(y1, FLAME_FOOT.y + tallest * FLICKER_REACH)
  return { min: { x: x0, y: y0 }, max: { x: x1, y: y1 } }
}

/** A flame reaches at most this much past its length when it flickers. */
export const FLICKER_REACH = 1.08

/** How far it may be lifted off the desk, in the hand, toward the viewer. */
export const LIFT_MOST = 0.9

/**
 * How far the whole lighter moves to its left as its lid opens (as a
 * lighter flipped open in the hand turns a little toward its chimney), in
 * centimetres, with its lid full open; part of the way at part of the swing.
 * It is what centres it: shut, the case stands in the middle of its room;
 * open, the case and its lid together do. So the closed lighter, its state
 * almost all the time, never sits off to one side of its place.
 */
export const OPEN_SLIDE: number = (() => {
  const box = lighterEnvelope()
  return (box.min.x + box.max.x) / 2
})()

/** Where it has moved over to, `open` of the way open (0 shut, 1 open). */
export const slideAt = (open: number): number => -OPEN_SLIDE * Math.max(0, Math.min(1, open))

/** The room it takes, and where its middle is in its own frame: centred
 *  across on the case (it slides as it opens, `slideAt`, so its open lid
 *  stays in the room), and from the desk up to the tallest flame. */
export function lighterRoom(): { readonly centre: { x: number; y: number; z: number }; readonly extent: { x: number; y: number; z: number } } {
  const box = lighterEnvelope()
  const half = LIGHTER.width / 2
  let reach = half
  for (let step = 0; step <= 32; step++) {
    const open = step / 32
    const slide = slideAt(open)
    reach = Math.max(reach, Math.abs(slide - half), Math.abs(slide + half))
    for (const corner of lidCorners()) reach = Math.max(reach, Math.abs(aboutHinge(corner.x, corner.y, LID_OPEN * open).x + slide))
  }
  return {
    centre: { x: 0, y: (box.min.y + box.max.y) / 2, z: LIGHTER.depth / 2 },
    extent: { x: 2 * reach, y: box.max.y - box.min.y, z: LIGHTER.depth + LIFT_MOST },
  }
}

// ── a rounded slab ────────────────────────────────────────────────────

/** A slab's outline: its box and how round each corner is, from its bottom
 *  left round the way the clock does not go (bottom left, bottom right, top
 *  right, top left). */
export interface SlabOutline {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
  readonly round: readonly [number, number, number, number]
}

/** Steps round each corner, and through each edge's roundness at the back
 *  (which lies on the desk) and at the front (which is seen). */
export const SLAB_STEPS: { readonly corner: number; readonly back: number; readonly front: number } = Object.freeze({ corner: 6, back: 2, front: 4 })

/** The outline taken in by `inset` all round: its points and the way each faces. */
function outlineAt(outline: SlabOutline, inset: number, steps: number): { x: number; y: number; nx: number; ny: number }[] {
  const { x0, y0, x1, y1 } = outline
  const centres = [
    { cx: 1, cy: 1, from: Math.PI },
    { cx: -1, cy: 1, from: Math.PI * 1.5 },
    { cx: -1, cy: -1, from: 0 },
    { cx: 1, cy: -1, from: Math.PI * 0.5 },
  ]
  const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const
  const out: { x: number; y: number; nx: number; ny: number }[] = []
  centres.forEach((corner, index) => {
    const round = outline.round[index]!
    const r = Math.max(0, round - inset)
    const reach = inset + r
    const [px, py] = corners[index]!
    const cx = px + corner.cx * reach, cy = py + corner.cy * reach
    for (let k = 0; k <= steps; k++) {
      const angle = corner.from + (Math.PI / 2) * (k / steps)
      const nx = Math.cos(angle), ny = Math.sin(angle)
      out.push({ x: cx + nx * r, y: cy + ny * r, nx, ny })
    }
  })
  return out
}

/**
 * A slab lying on the desk: `outline` in its face, `depth` thick from the
 * desk (z 0) toward the viewer, its edge rounded by `bevel` all round. Two
 * shapes: its EDGE (the rounded rim and the back that lies on the desk), and
 * its FACE (the front, seen), whose picture is laid by `uvOf` so a face can
 * wear any part of a picture.
 */
export function slabArrays(
  outline: SlabOutline,
  depth: number,
  bevel: number,
  uvOf: (x: number, y: number) => readonly [number, number],
  steps = SLAB_STEPS,
): { readonly edge: ShapeArrays; readonly face: ShapeArrays } {
  const b = Math.max(0, Math.min(bevel, depth / 2, (outline.x1 - outline.x0) / 2, (outline.y1 - outline.y0) / 2))
  // The rings of its rim, from the desk round to the face: each an inset, a
  // depth, and how far round the edge it faces (0 the desk, π the viewer).
  const rings: { inset: number; z: number; turn: number }[] = []
  for (let k = 0; k <= steps.back; k++) {
    const turn = (Math.PI / 2) * (k / steps.back)
    rings.push({ inset: b * (1 - Math.sin(turn)), z: b * (1 - Math.cos(turn)), turn })
  }
  for (let k = 0; k <= steps.front; k++) {
    const turn = Math.PI / 2 + (Math.PI / 2) * (k / steps.front)
    rings.push({ inset: b * (1 - Math.sin(turn)), z: depth - b - b * Math.cos(turn), turn })
  }
  const loops = rings.map(ring => outlineAt(outline, ring.inset, steps.corner))
  const around = loops[0]!.length

  // The edge: every ring, then the back.
  const edgeCount = rings.length * around + around + 1
  const positions = new Float32Array(edgeCount * 3)
  const normals = new Float32Array(edgeCount * 3)
  const uvs = new Float32Array(edgeCount * 2)
  const indices: number[] = []
  let v = 0
  rings.forEach((ring, i) => {
    const sin = Math.sin(ring.turn), cos = Math.cos(ring.turn)
    loops[i]!.forEach((point, j) => {
      positions.set([point.x, point.y, ring.z], v * 3)
      normals.set([point.nx * sin, point.ny * sin, -cos], v * 3)
      uvs.set([j / around, i / (rings.length - 1)], v * 2)
      v++
    })
  })
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * around + j, b2 = i * around + ((j + 1) % around)
      const c = a + around, d = b2 + around
      indices.push(a, b2, c, b2, d, c)
    }
  }
  // The back, on the desk, facing it.
  const backStart = v
  const middle = { x: (outline.x0 + outline.x1) / 2, y: (outline.y0 + outline.y1) / 2 }
  for (const point of loops[0]!) {
    positions.set([point.x, point.y, 0], v * 3)
    normals.set([0, 0, -1], v * 3)
    uvs.set([0.5, 0.5], v * 2)
    v++
  }
  positions.set([middle.x, middle.y, 0], v * 3)
  normals.set([0, 0, -1], v * 3)
  uvs.set([0.5, 0.5], v * 2)
  const backMiddle = v
  for (let j = 0; j < around; j++) indices.push(backMiddle, backStart + ((j + 1) % around), backStart + j)

  // The face: the last ring, flat, toward the viewer.
  const front = loops[loops.length - 1]!
  const facePositions = new Float32Array((around + 1) * 3)
  const faceNormals = new Float32Array((around + 1) * 3)
  const faceUvs = new Float32Array((around + 1) * 2)
  const faceIndices: number[] = []
  front.forEach((point, j) => {
    facePositions.set([point.x, point.y, depth], j * 3)
    faceNormals.set([0, 0, 1], j * 3)
    faceUvs.set(uvOf(point.x, point.y), j * 2)
  })
  facePositions.set([middle.x, middle.y, depth], around * 3)
  faceNormals.set([0, 0, 1], around * 3)
  faceUvs.set(uvOf(middle.x, middle.y), around * 2)
  for (let j = 0; j < around; j++) faceIndices.push(around, j, (j + 1) % around)

  return {
    edge: { positions, normals, uvs, indices: Uint32Array.from(indices) },
    face: { positions: facePositions, normals: faceNormals, uvs: faceUvs, indices: Uint32Array.from(faceIndices) },
  }
}

// ── a flat card, for the chimney's walls ──────────────────────────────

/** A flat rectangle facing +z, `width` by `height`, centred on its middle,
 *  its picture laid once across it. */
export function cardArrays(width: number, height: number): ShapeArrays {
  const w = width / 2, h = height / 2
  return {
    positions: Float32Array.from([-w, -h, 0, w, -h, 0, w, h, 0, -w, h, 0]),
    normals: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: Float32Array.from([0, 1, 1, 1, 1, 0, 0, 0]),
    indices: Uint32Array.from([0, 1, 2, 0, 2, 3]),
  }
}

// ── turned shapes ─────────────────────────────────────────────────────

/** The flint wheel's outline, turned about its own axis: a knurled rim
 *  between two small flanges, closed at both ends. */
export function wheelProfile(): { x: number; r: number }[] {
  const half = WHEEL.thickness / 2, r = WHEEL.radius
  return [
    { x: -half, r: 0 }, { x: -half, r: r * 0.62 }, { x: -half, r: r * 0.92 }, { x: -half * 0.78, r },
    { x: half * 0.78, r }, { x: half, r: r * 0.92 }, { x: half, r: r * 0.62 }, { x: half, r: 0 },
  ]
}

/** How far a ridge of the knurl stands out, as a part of the wheel's radius. */
export const KNURL = 0.07

/** How many triangles a shape draws. */
export const triangles = (arrays: Pick<ShapeArrays, 'indices'>): number => arrays.indices.length / 3

// ── pictures, as numbers ──────────────────────────────────────────────

const channels = (hex: string): [number, number, number] => {
  const n = toNumber(hex)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const blend = (a: readonly number[], b: readonly number[], t: number): number[] =>
  a.map((value, k) => Math.round(value + (b[k]! - value) * Math.max(0, Math.min(1, t))))
const fract = (value: number): number => value - Math.floor(value)
const smooth = (edge0: number, edge1: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/** How far a point is inside (negative) or outside a rounded box. */
function roundedBox(x: number, y: number, halfWide: number, halfTall: number, round: number): number {
  const qx = Math.abs(x) - (halfWide - round), qy = Math.abs(y) - (halfTall - round)
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0)
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - round
}

/** How far a point is from the outline of a hexagon with a flat top. */
function hexagonLine(x: number, y: number, radius: number): number {
  const ax = Math.abs(x), ay = Math.abs(y)
  // A regular hexagon, points left and right: its flat edges at |y| = r·√3/2.
  const inside = Math.max(ay, ax * Math.sqrt(3) / 2 + ay / 2) - radius * Math.sqrt(3) / 2
  return Math.abs(inside)
}

/** The tints the face is painted in, for a finish, from the look's brass. */
export function faceTones(look: Pick<Look, 'shadow'>, finish: LighterFinish) {
  // Aged brass is the satin brass gone most of the way to the gilt: dark
  // enough for its patina, light enough that its worn edges and its cuts
  // still read against it.
  const base = finish === 'aged' ? mix(MATERIAL_TINT.brass.base, MATERIAL_TINT.brass.shade, 0.6) : MATERIAL_TINT.brass[FINISH_TINT[finish]]
  return {
    base,
    /** Its rounded edges: rubbed brighter the longer it has been carried. */
    edge: mix(base, MATERIAL_TINT.brass.bright, 0.55 * FINISH_AGE[finish]),
    high: mix(base, MATERIAL_TINT.brass.bright, 0.55),
    low: deepen(mix(base, MATERIAL_TINT.brass.shade, 0.6), 0.18, look),
    cut: deepen(MATERIAL_TINT.brass.shade, 0.42, look),
    /** Where it is worn back to bright metal. */
    worn: mix(base, MATERIAL_TINT.brass.bright, 0.85),
    /** The insert's brass (its chimney, its ears, its wheel): a shade under
     *  the case's, and the same metal. */
    insert: mix(base, MATERIAL_TINT.brass.shade, 0.08),
  }
}

/** A slow, uneven wash across the face, 0 to 1: where a patina lies
 *  heavier. Two crossed waves of each way's own (`across` from x, `down`
 *  from y, each worked out once a column or a row), so a face is washed
 *  without a sine for each point of it. */
const patinaAcross = (x: number): readonly [number, number] => [Math.sin(x * 1.9 + 0.4), Math.sin(x * 4.3 + 2.1)]
const patinaDown = (y: number): readonly [number, number] => [Math.sin(y * 2.6 + 1.3), Math.cos(y * 3.1 - 0.5)]
const patina = (across: readonly [number, number], down: readonly [number, number]): number =>
  Math.max(0, Math.min(1, 0.5 + 0.42 * (across[0] * down[0] + 0.45 * across[1] * down[1])))

/** The case's face as numbers, `size` square: its colour (RGBA), its relief
 *  (0 to 1, 0.5 flat), and its metal map (glTF's: roughness in green, metal
 *  in blue). Row 0 is the face's top. The face's pattern covers it, the
 *  polished panel lies in its lower middle with the hexagon engraved in it,
 *  and the band the lid's face is taken from (`lidBand`) is pattern only. */
export function paintFace(
  size: number,
  face: LighterFace,
  finish: LighterFinish,
  look: Pick<Look, 'shadow'>,
): { readonly albedo: Uint8Array; readonly relief: Float32Array; readonly metal: Uint8Array } {
  const albedo = new Uint8Array(size * size * 4)
  const relief = new Float32Array(size * size)
  const metal = new Uint8Array(size * size * 4)
  const tones = faceTones(look, finish)
  const base = channels(tones.base), high = channels(tones.high), low = channels(tones.low), cut = channels(tones.cut), worn = channels(tones.worn)
  const rough = FINISH_ROUGH[finish]
  const age = FINISH_AGE[finish]
  const half = LIGHTER.width / 2
  const across = LIGHTER.width / size, down = LIGHTER.case / size
  // The pattern's size, in centimetres: a diamond's diagonal, a line's pitch.
  const diamond = 0.3, pitch = 0.11
  const columns = age > 0 ? Array.from({ length: size }, (_, column) => patinaAcross(-half + (column + 0.5) * across)) : []
  for (let row = 0; row < size; row++) {
    const y = LIGHTER.case - (row + 0.5) * down
    const rowWave = age > 0 ? patinaDown(y) : null
    for (let column = 0; column < size; column++) {
      const x = -LIGHTER.width / 2 + (column + 0.5) * across
      // The field: 0.5 flat, toward 1 a facet's crest, toward 0 a cut.
      let h = 0.5
      if (face === 'diamond') {
        const a = fract((x + y) / diamond) - 0.5, c = fract((x - y) / diamond) - 0.5
        h = 1 - Math.max(Math.abs(a), Math.abs(c)) * 2
      } else if (face === 'lines') {
        h = 0.5 + 0.5 * Math.cos((2 * Math.PI * x) / pitch)
      }
      let roughness = rough.face
      // The panel: polished flat inside, a raised rim round it, the hexagon cut in.
      const inPanel = roundedBox(x, y - PANEL.y, PANEL.halfWide, PANEL.halfTall, PANEL.round)
      let engraved = 0
      if (inPanel < PANEL.rim) {
        const rim = 1 - smooth(0, PANEL.rim, Math.abs(inPanel - PANEL.rim / 2) * 2)
        const inside = 1 - smooth(-0.01, 0.01, inPanel)
        h = h * (1 - inside) + 0.5 * inside
        h = Math.max(h, 0.5 + 0.45 * rim)
        roughness = rough.face + (rough.panel - rough.face) * inside
        engraved = inside * (1 - smooth(PANEL.groove * 0.5, PANEL.groove, hexagonLine(x, y - PANEL.y, PANEL.mark)))
        h -= engraved * 0.45
      }
      const at = row * size + column
      relief[at] = h
      // Toward the crest's tone above flat, the cut's below; the engraving darker still.
      const toward = h >= 0.5 ? high : low
      const t = Math.min(1, h >= 0.5 ? (h - 0.5) * 1.1 : (0.5 - h) * 1.3)
      const e = Math.min(1, engraved)
      // Carried (`FINISH_AGE`): a patina settles in the cuts and lies
      // unevenly over the face, and the edges and corners (and a pattern's
      // crests) are rubbed back to bright metal, smoother there.
      let rubbed = 0, lying = 0
      if (rowWave) {
        const edge = Math.min(half - Math.abs(x), y, LIGHTER.case - y)
        const corner = Math.hypot(Math.max(0, Math.abs(x) - (half - LIGHTER.corner)), Math.max(0, Math.abs(y - LIGHTER.case / 2) - (LIGHTER.case / 2 - LIGHTER.corner)))
        rubbed = age * Math.min(1, (1 - smooth(0, 0.42, edge)) * 0.75 + smooth(0, LIGHTER.corner, corner) * 0.5 + smooth(0.72, 0.95, h) * 0.45)
        lying = patina(columns[column]!, rowWave)
      }
      const settled = age * Math.min(1, 0.5 * lying + Math.max(0, 0.5 - h) * 0.9) * (1 - rubbed)
      for (let k = 0; k < 3; k++) {
        const tone = base[k]! + (toward[k]! - base[k]!) * t
        const aged = tone + (cut[k]! - tone) * settled
        const bright = aged + (worn[k]! - aged) * rubbed
        albedo[at * 4 + k] = Math.round(bright + (cut[k]! - bright) * e)
      }
      albedo[at * 4 + 3] = 255
      roughness += age * (0.12 * lying - 0.14 * rubbed)
      metal[at * 4 + 1] = Math.round(Math.max(0, Math.min(1, roughness + engraved * 0.3)) * 255)
      metal[at * 4 + 2] = 255
      metal[at * 4 + 3] = 255
    }
  }
  return { albedo, relief, metal }
}

/** The chimney's wall as numbers, `width` by `height`: brass, pierced with
 *  its holes (clear), each with a darker lip; its folded edges catch the
 *  light (brighter at its sides and along its top), as the case's rounded
 *  edges do. Row 0 is the wall's top. */
export function paintChimney(width: number, height: number, finish: LighterFinish, look: Pick<Look, 'shadow' | 'plate'>): Uint8Array {
  const out = new Uint8Array(width * height * 4)
  const tones = faceTones(look, finish)
  const plain = channels(tones.insert), lip = channels(tones.low), sheen = channels(mix(MATERIAL_TINT.brass.bright, look.plate, 0.45))
  const wide = CHIMNEY.right - CHIMNEY.left, tall = CHIMNEY.top - CHIMNEY.bottom
  const { rows, columns, radius } = CHIMNEY.holes
  for (let row = 0; row < height; row++) {
    const y = tall * (1 - (row + 0.5) / height)
    for (let column = 0; column < width; column++) {
      const x = wide * ((column + 0.5) / width)
      // The holes stand in the wall's upper part, where the wind is kept off.
      const gx = ((x / wide) * columns) % 1, gy = (y - tall * 0.3) / (tall * 0.62)
      const hx = (gx - 0.5) * (wide / columns)
      const rowAt = Math.floor(gy * rows)
      const hy = (gy * rows - rowAt - 0.5) * (tall * 0.62 / rows)
      const distance = rowAt >= 0 && rowAt < rows ? Math.hypot(hx, hy) : Infinity
      const at = (row * width + column) * 4
      if (distance < radius) {
        out[at] = lip[0]!; out[at + 1] = lip[1]!; out[at + 2] = lip[2]!; out[at + 3] = 0
        continue
      }
      // Its folds: a bright line down each side and along the top, the light
      // from above and the left falling a little warmer toward the top.
      const side = Math.min(x, wide - x) / wide, top = (tall - y) / tall
      const fold = Math.max(1 - smooth(0, 0.07, side), 0.8 * (1 - smooth(0, 0.1, top)))
      // The window's reflection running down it, a little in from its left.
      const streak = 0.55 * Math.exp(-(((x / wide - 0.24) / 0.07) ** 2))
      const lit = Math.min(1, 0.25 * (y / tall) + 0.7 * fold + streak)
      const foot = 0.25 * (1 - smooth(0, 0.25, y / tall))
      const rim = 1 - smooth(radius, radius * 1.45, distance)
      for (let k = 0; k < 3; k++) {
        const wall = plain[k]! + (sheen[k]! - plain[k]!) * lit
        const footed = wall + (lip[k]! - wall) * foot
        out[at + k] = Math.round(footed + (lip[k]! - footed) * rim)
      }
      out[at + 3] = 255
    }
  }
  return out
}

/** The card a flame is drawn on, in centimetres: as tall as the flame, and
 *  half again as wide as it is on each side, for its soft edge and its halo. */
export const flameCard = (flame: LighterFlame): { readonly width: number; readonly height: number } =>
  ({ width: FLAME[flame].radius * 3, height: FLAME[flame].length })

/** How wide a flame is (as a part of its radius) a part `t` of the way up
 *  it: round at the foot, fullest a quarter of the way up, drawn to a point. */
const flameWidth = (t: number): number => (t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t ** 0.55) ** 0.9 * (1 - 0.1 * t))

/** A flame's picture, `width` by `height`, row 0 at its tip: an outer veil,
 *  a hot core in its lower part, and a faint halo, every edge soft. A soft
 *  flame is warm, its foot cooler; a jet is cool at its heart, as the
 *  room's rim light is, and warm only at its tip. */
export function paintFlame(width: number, height: number, flame: LighterFlame, look: Pick<Look, 'lightRim'>): Uint8Array {
  const out = new Uint8Array(width * height * 4)
  const hot = BURN_TINT.ember.hot, glow = BURN_TINT.ember.glow, deep = BURN_TINT.ember.deep
  const cool: Hex = mix(look.lightRim, hot, 0.3)
  const jet = flame === 'jet'
  const foot = channels(jet ? cool : mix(cool, hot, 0.5))
  const body = channels(jet ? mix(cool, hot, 0.35) : hot)
  const tip = channels(jet ? hot : mix(glow, deep, 0.3))
  const heart = channels(jet ? mix(look.lightRim, cool, 0.4) : mix(hot, cool, 0.35))
  const halo = channels(glow)
  const core = FLAME[flame].core
  for (let row = 0; row < height; row++) {
    const t = 1 - (row + 0.5) / height
    const veilTone = t < 0.3 ? blend(foot, body, t / 0.3) : blend(body, tip, (t - 0.3) / 0.7)
    const reach = flameWidth(t)
    const tc = t / core
    const coreReach = tc < 1 ? 0.5 * flameWidth(tc) : 0
    const rises = smooth(0, 0.06, t) * (1 - smooth(0.78, 1, t))
    const coreRises = smooth(0, 0.1, tc) * (1 - smooth(0.65, 1, tc))
    const haloRises = smooth(0, 0.25, t) * (1 - smooth(0.45, 1, t))
    for (let column = 0; column < width; column++) {
      const u = Math.abs(((column + 0.5) / width) * 3 - 1.5)
      const veil = reach > 1e-3 ? (1 - smooth(0.45, 1.12, u / reach)) * rises : 0
      const hotCore = coreReach > 1e-3 ? (1 - smooth(0.25, 1, u / coreReach)) * coreRises : 0
      const faint = 0.16 * Math.exp(-((u / 1.1) ** 2)) * haloRises
      const alpha = 1 - (1 - veil) * (1 - hotCore) * (1 - faint)
      const weight = veil + 2 * hotCore + faint
      const at = (row * width + column) * 4
      for (let k = 0; k < 3; k++) {
        out[at + k] = weight > 1e-4 ? Math.round((veilTone[k]! * veil + heart[k]! * 2 * hotCore + halo[k]! * faint) / weight) : halo[k]!
      }
      out[at + 3] = Math.round(Math.min(1, alpha) * 255)
    }
  }
  return out
}
