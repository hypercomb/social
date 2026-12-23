// revolucionstyle.com/decor/artifacts/ratings/ratings-shape.ts
//
// THE RATINGS BOARD'S SHAPE, AS NUMBERS. A pegging board of the kind a
// smoking room keeps for its games, made for marks: a walnut frame round a
// pale maple panel, one row for each thing a smoke is marked on, five holes
// in a row, each ringed in brass with its count of pips engraved under it,
// and a brass peg standing in each hole. A mark of four is the first four
// pegs of its row drawn up out of the board; the rest stand a touch proud of
// their rings, their heads waiting to be taken up.
//
// TWO FORMS, ONE BOARD. Drawn wide enough (a desk, a laptop), the board is
// WIDE: each row's name in a column at the panel's left, its five holes to
// the right of it. Drawn narrow (a phone, a small spot), it is TALL: each
// row's name written across the panel above its own five holes, so the holes
// span the whole panel and each is large enough for a finger (plan 7.7: a
// touch target is at least 2.75rem). Which form is drawn is decided by how
// wide the board is drawn on the page (`formFor`), never by a setting.
//
// Everything here is centimetres in the board's own frame: x to the right
// along the rows, y up the board (its far edge), z up out of its face toward
// the viewer. The board lies on what it rests on at z = 0, its face at
// `BOARD.thick`.
//
// Pure: no renderer, no page. The arrays go to whatever 3D library the
// frame lends (ratings-decor.ts), and a spec counts their triangles.

import { lathe, type LatheArrays, type LatheRing } from '../../kit/lathe.js'
import type { Tier } from '../../look/journal-look.js'

export type ShapeArrays = LatheArrays

export interface Point3 { readonly x: number; readonly y: number; readonly z: number }

/** How the board is laid out: names in a column at the left (`wide`), or
 *  each name above its own row of holes (`tall`). */
export type RatingsForm = 'wide' | 'tall'
export const RATINGS_FORMS: readonly RatingsForm[] = Object.freeze(['wide', 'tall'] as const)

/** The board's measures, in centimetres. */
export const BOARD = Object.freeze({
  /** From one hole to the next along a row; a row's height in the wide form. */
  cell: 2.2,
  /** The column the rows' names are written in, at the panel's left (wide). */
  label: 5.4,
  /** The strip above each row its name is written across (tall). */
  name: 0.95,
  /** How far above its cell's middle a hole sits, so its pips fit under it. */
  rise: 0.2,
  /** The walnut frame round the panel. */
  border: 0.9,
  /** The panel's margin inside the frame, left, right and at the top. */
  pad: 0.45,
  /** The panel's margin under the last row. */
  foot: 0.45,
  /** How thick the board is. */
  thick: 1.6,
  /** The bevel along the top edge. */
  chamfer: 0.22,
})

/** One hole: its width, and the brass ring round it. */
export const HOLE = Object.freeze({
  /** The hole itself, inside its ring. */
  radius: 0.36,
  /** The ring's outer edge. */
  ring: 0.5,
  /** How far the ring's lip stands above the face. */
  lip: 0.095,
})

/** The pips engraved under a hole: as many as the mark it sets. */
export const PIPS = Object.freeze({
  /** One pip's radius. */
  radius: 0.065,
  /** From one pip's middle to the next. */
  step: 0.21,
  /** From the hole's middle down to the pips' line. */
  below: 0.8,
})

/** A peg: how its head shows when it waits, and how far it is raised. */
export const PEG = Object.freeze({
  /** From the peg's foot (its origin) to the top of its head. */
  length: 1.1,
  /** How far the top of a waiting peg's head stands above the face: proud
   *  of the ring's lip, its dome showing, so each hole reads as a peg
   *  waiting to be taken up. */
  sunk: 0.15,
  /** How far a raised peg is drawn up out of its hole. */
  raise: 1.0,
  /** The head's widest. */
  head: 0.29,
})

/** The most marks one board is drawn with: a row for each, at most this many.
 *  An entry carries at most twelve rating words (journal-document.ts); a
 *  board holds the ones its form offers. */
export const MOST_ROWS = 12
/** The marks a row holds: one to five, as an entry keeps them. */
export const MARKS = 5

/** How far the board itself rises when it is under the pointer, and when it
 *  is held. Its own posture; the frame raises what it carries on its own. */
export const LIFT = Object.freeze({ hover: 0.35, carried: 0.9 })

/** Where everything on the face lies, for a board of `rows` rows. */
export interface BoardLayout {
  readonly form: RatingsForm
  readonly rows: number
  /** The whole board, outside its frame. */
  readonly width: number
  readonly depth: number
  /** The top face, inside the bevel: what the face picture covers. */
  readonly face: { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
  /** The pale panel inside the frame. */
  readonly panel: { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
  /** The middle of the hole for mark `column + 1` of row `row`. */
  hole(row: number, column: number): { readonly x: number; readonly y: number }
  /** The box a row's name is written in, and the line its middle is set on. */
  label(row: number): { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number; readonly middle: number }
  /** The top and bottom of row `row`, all of it (its name, its holes, its pips). */
  band(row: number): { readonly bottom: number; readonly top: number }
}

/** How many rows a board is drawn with: at least one, at most `MOST_ROWS`. */
export const rowsFor = (count: number): number =>
  Math.max(1, Math.min(MOST_ROWS, Math.floor(Number.isFinite(count) ? count : 1)))

/** How wide a board of a form is, outside its frame. */
export function boardWidth(form: RatingsForm): number {
  const { cell, label, border, pad } = BOARD
  return form === 'tall' ? 2 * border + 2 * pad + MARKS * cell : 2 * border + pad + label + MARKS * cell + pad
}

/** How tall one row is, in a form. */
const rowPitch = (form: RatingsForm): number => (form === 'tall' ? BOARD.name + BOARD.cell : BOARD.cell)

/** Where everything lies, centred on the board's middle. */
export function boardLayout(count: number, form: RatingsForm = 'wide'): BoardLayout {
  const rows = rowsFor(count)
  const { cell, label, border, pad, foot, chamfer, name, rise } = BOARD
  const pitch = rowPitch(form)
  const width = boardWidth(form)
  const depth = 2 * border + pad + rows * pitch + foot
  const panel = { left: -width / 2 + border, right: width / 2 - border, bottom: -depth / 2 + border, top: depth / 2 - border }
  const face = { left: -width / 2 + chamfer, right: width / 2 - chamfer, bottom: -depth / 2 + chamfer, top: depth / 2 - chamfer }
  const rowTop = (row: number): number => panel.top - pad - row * pitch
  const firstColumn = form === 'tall' ? panel.left + pad : panel.left + pad + label
  const holeY = (row: number): number => rowTop(row) - (form === 'tall' ? name : 0) - cell / 2 + rise
  return {
    form, rows, width, depth, face, panel,
    hole: (row, column) => ({ x: firstColumn + (column + 0.5) * cell, y: holeY(row) }),
    label: row => form === 'tall'
      ? { left: panel.left + pad, right: panel.right - pad, top: rowTop(row), bottom: rowTop(row) - name, middle: rowTop(row) - name / 2 }
      : { left: panel.left + pad, right: firstColumn - 0.15, top: rowTop(row), bottom: rowTop(row) - cell, middle: holeY(row) },
    band: row => ({ top: rowTop(row), bottom: rowTop(row) - pitch }),
  }
}

/** The room the board takes, and where its middle is, in its own frame:
 *  room above its face for raised pegs and for the lift it is held at. */
export function boardRoom(count: number, form: RatingsForm = 'wide'): { readonly centre: Point3; readonly extent: Point3 } {
  const layout = boardLayout(count, form)
  const high = BOARD.thick + PEG.sunk + PEG.raise + LIFT.carried
  return { centre: { x: 0, y: 0, z: high / 2 }, extent: { x: layout.width, y: layout.depth, z: high } }
}

// ── which form ────────────────────────────────────────────────────────

/** How far in a hole's cell is heard, from each side: the cells of two
 *  neighbouring holes never touch. */
export const HIT_INSET = 0.04

/** How many CSS pixels across a hole's cell (where a press on it is heard)
 *  is drawn, for a board of a form drawn `drawn` pixels wide. */
export const cellAcross = (form: RatingsForm, drawn: number): number =>
  (Math.max(0, Number.isFinite(drawn) ? drawn : 0) * (BOARD.cell - 2 * HIT_INSET)) / boardWidth(form)

/** The least a hole's cell may be drawn across for the wide form to be
 *  drawn, in CSS pixels: to take it, and to keep it. Both above 2.75rem
 *  (44 px), the least a touch target may be (plan 7.7); apart, so a board
 *  drawn at the edge does not change its form back and forth. */
export const WIDE_FORM_CELL = Object.freeze({ enter: 50, keep: 46 })

/** The least a touch target may be, in CSS pixels (2.75rem, plan 7.7). */
export const TOUCH_LEAST = 44

/**
 * Which form a board drawn `drawn` CSS pixels wide (the width of its spot,
 * whatever its form) takes, having been `was`: wide while a hole's cell is
 * drawn large enough to press in it, tall otherwise. The tall form is
 * narrower for the same marks, so in the same spot each cell is larger.
 * Nothing known of how it is drawn (0, absent), it stays as it was.
 */
export function formFor(drawn: number, was: RatingsForm): RatingsForm {
  if (!(Number.isFinite(drawn) && drawn > 0)) return was
  const wide = cellAcross('wide', drawn)
  return wide >= (was === 'wide' ? WIDE_FORM_CELL.keep : WIDE_FORM_CELL.enter) ? 'wide' : 'tall'
}

// ── arrays ────────────────────────────────────────────────────────────

/** How finely a turned part is made, by tier: segments round it. */
export const TURNS: Readonly<Record<Tier, { readonly peg: number; readonly ring: number }>> = Object.freeze({
  high: { peg: 18, ring: 20 },
  mid: { peg: 12, ring: 14 },
  low: { peg: 8, ring: 10 },
})

/** How many triangles the turned parts may take between them: what CT10
 *  allows one artifact, less the face, the frame, the shadows and room to spare. */
export const TURNED_BUDGET = 16_000

/** How finely a turned part is made for a board of `count` rows: the tier's,
 *  or coarser where so many holes at the tier's would pass the budget. */
export function turnsFor(tier: Tier, count: number): { readonly peg: number; readonly ring: number } {
  const holes = rowsFor(count) * MARKS
  const pegBands = PEG_PROFILE.length - 1, ringBands = RING_PROFILE.length - 1
  // Each segment of a band is two triangles; a ring has two segments more than a peg.
  const most = Math.floor((TURNED_BUDGET / holes - 2 * 2 * ringBands) / (2 * (pegBands + ringBands)))
  const peg = Math.max(6, Math.min(TURNS[tier].peg, most))
  return { peg, ring: Math.min(TURNS[tier].ring, peg + 2) }
}

/** A part turned about x, stood up about z: x becomes z, y becomes x, z
 *  becomes y. A turn of the axes, so what faced out still faces out. */
export function upright(arrays: ShapeArrays): ShapeArrays {
  const positions = new Float32Array(arrays.positions.length)
  const normals = new Float32Array(arrays.normals.length)
  for (let i = 0; i < arrays.positions.length; i += 3) {
    positions[i] = arrays.positions[i + 1]!; positions[i + 1] = arrays.positions[i + 2]!; positions[i + 2] = arrays.positions[i]!
    normals[i] = arrays.normals[i + 1]!; normals[i + 1] = arrays.normals[i + 2]!; normals[i + 2] = arrays.normals[i]!
  }
  return { positions, normals, uvs: arrays.uvs, indices: arrays.indices }
}

/** A peg's outline, foot to crown: a shaft into the board, a flared collar,
 *  a waist, and a domed head. */
export const PEG_PROFILE: readonly LatheRing[] = Object.freeze([
  { x: -0.02, r: 0 },
  { x: 0, r: 0.15 },
  { x: 0.5, r: 0.17 },
  { x: 0.56, r: 0.27 },
  { x: 0.62, r: 0.3 },
  { x: 0.67, r: 0.28 },
  { x: 0.72, r: 0.22 },
  { x: 0.78, r: 0.27 },
  { x: 0.88, r: PEG.head },
  { x: 0.98, r: 0.26 },
  { x: 1.05, r: 0.17 },
  { x: PEG.length, r: 0 },
])

/** The brass ring round a hole, as a section: up its outside, over its
 *  rounded lip and down its inside, so each side faces the way it should. */
export const RING_PROFILE: readonly LatheRing[] = Object.freeze([
  { x: -0.04, r: HOLE.ring },
  { x: 0.045, r: HOLE.ring },
  { x: 0.08, r: 0.47 },
  { x: HOLE.lip, r: 0.43 },
  { x: 0.08, r: 0.39 },
  { x: 0.045, r: HOLE.radius },
  { x: -0.04, r: HOLE.radius },
])

/**
 * THE FOCUS, AS THE LOOK DRAWS IT IN A SCENE (journal-look `focusLines`): a
 * gilt line down the middle of a wider plate one, so the gilt holds its
 * contrast on maple, on brass and in the evening alike. Round the hole a
 * pointer is over (`HALO`), and round the row a key is working (`FOCUS`).
 * Centimetres: the plate line, the gilt line, and how far inside its row the
 * row's ring runs.
 */
export const FOCUS_LINE = Object.freeze({ plate: 0.2, gilt: 0.075, inset: 0.08 })

/** The ring round a pointed hole: its middle line, just outside the brass ring. */
export const HALO_RADIUS = HOLE.ring + 0.2

/** A flat ring lying on the face, facing up, its middle line at `radius`. */
const ringProfile = (radius: number, line: number, z: number): readonly LatheRing[] =>
  Object.freeze([{ x: z, r: radius + line / 2 }, { x: z, r: radius - line / 2 }])

/** One peg, standing up, its foot at the origin. */
export const pegArrays = (tier: Tier, count = 4): ShapeArrays => upright(lathe(PEG_PROFILE, turnsFor(tier, count).peg))

/** The ring round a pointed hole, its middle at the origin, on the face: its
 *  plate line, and its gilt line a breath above it. */
export function haloArrays(tier: Tier, count = 4): { readonly plate: ShapeArrays; readonly gilt: ShapeArrays } {
  const segments = turnsFor(tier, count).ring + 6
  return {
    plate: upright(lathe(ringProfile(HALO_RADIUS, FOCUS_LINE.plate, 0.012), segments)),
    gilt: upright(lathe(ringProfile(HALO_RADIUS, FOCUS_LINE.gilt, 0.02), segments)),
  }
}

/** Several arrays as one. */
export function merged(parts: readonly ShapeArrays[]): ShapeArrays {
  const vertices = parts.reduce((sum, part) => sum + part.positions.length / 3, 0)
  const corners = parts.reduce((sum, part) => sum + part.indices.length, 0)
  const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3)
  const uvs = new Float32Array(vertices * 2), indices = new Uint32Array(corners)
  let v = 0, k = 0
  for (const part of parts) {
    positions.set(part.positions, v * 3)
    normals.set(part.normals, v * 3)
    uvs.set(part.uvs, v * 2)
    for (let i = 0; i < part.indices.length; i++) indices[k + i] = part.indices[i]! + v
    v += part.positions.length / 3
    k += part.indices.length
  }
  return { positions, normals, uvs, indices }
}

/** Arrays moved by a point. */
export function moved(arrays: ShapeArrays, by: Point3): ShapeArrays {
  const positions = new Float32Array(arrays.positions)
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] += by.x; positions[i + 1] += by.y; positions[i + 2] += by.z
  }
  return { ...arrays, positions }
}

/** Every hole's brass ring, on the face, as one shape. */
export function ringsArrays(count: number, tier: Tier, form: RatingsForm = 'wide'): ShapeArrays {
  const layout = boardLayout(count, form)
  const one = upright(lathe(RING_PROFILE, turnsFor(tier, count).ring))
  const parts: ShapeArrays[] = []
  for (let row = 0; row < layout.rows; row++) {
    for (let column = 0; column < MARKS; column++) {
      const at = layout.hole(row, column)
      parts.push(moved(one, { x: at.x, y: at.y, z: BOARD.thick }))
    }
  }
  return merged(parts)
}

type Quad = { readonly corners: readonly [Point3, Point3, Point3, Point3]; readonly normal: Point3; readonly uv?: readonly [number, number, number, number] }

/** Flat faces, each a quad with its own outward normal, as one shape. A quad
 *  is wound so it faces where its normal points, whatever order its corners
 *  were given in; its picture runs `u` along its first edge and `v` along
 *  its second, `perUnit` of the picture to a centimetre. */
function quads(faces: readonly Quad[], perUnit: number): ShapeArrays {
  const positions = new Float32Array(faces.length * 12), normals = new Float32Array(faces.length * 12)
  const uvs = new Float32Array(faces.length * 8), indices = new Uint32Array(faces.length * 6)
  faces.forEach((face, f) => {
    const [a, b, c, d] = face.corners
    const along = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), up = Math.hypot(d.x - a.x, d.y - a.y, d.z - a.z)
    const [u0, v0, u1, v1] = face.uv ?? [0, 0, along * perUnit, up * perUnit]
    const corners = [a, b, c, d], tex = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
    corners.forEach((corner, i) => {
      positions.set([corner.x, corner.y, corner.z], f * 12 + i * 3)
      normals.set([face.normal.x, face.normal.y, face.normal.z], f * 12 + i * 3)
      uvs.set(tex[i]!, f * 8 + i * 2)
    })
    // Which way a, b, c turns, against where the face looks.
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = c.x - a.x, wy = c.y - a.y, wz = c.z - a.z
    const facing = (uy * wz - uz * wy) * face.normal.x + (uz * wx - ux * wz) * face.normal.y + (ux * wy - uy * wx) * face.normal.z
    const base = f * 4
    indices.set(facing >= 0 ? [base, base + 1, base + 2, base, base + 2, base + 3] : [base, base + 2, base + 1, base, base + 3, base + 2], f * 6)
  })
  return { positions, normals, uvs, indices }
}

const unit = (x: number, y: number, z: number): Point3 => {
  const length = Math.hypot(x, y, z) || 1
  return { x: x / length, y: y / length, z: z / length }
}

/**
 * How the face picture is laid out, top to bottom: the top face first, then
 * a strip the frame's bevel and its sides are cut from, its grain along its
 * length. `v` is the picture's height, 0 at its top row, 1 at its bottom.
 */
export interface FacePicture {
  /** Where the top face ends. */
  readonly face: number
  /** The bevel's band. */
  readonly bevel: readonly [number, number]
  /** The sides' band. */
  readonly side: readonly [number, number]
  /** The picture's height, in centimetres of the board, for a width of the face. */
  readonly tall: number
}

/** The bevel's band and the sides' band, in centimetres of picture. */
const BEVEL_BAND = 0.36
const SIDE_BAND = BOARD.thick - BOARD.chamfer

/** How the face picture of a board is laid out. */
export function facePicture(count: number, form: RatingsForm = 'wide'): FacePicture {
  const { face } = boardLayout(count, form)
  const top = face.top - face.bottom
  const tall = top + BEVEL_BAND + SIDE_BAND
  return {
    face: top / tall,
    bevel: [top / tall, (top + BEVEL_BAND) / tall],
    side: [(top + BEVEL_BAND) / tall, 1],
    tall,
  }
}

/** The board's top face, inside the bevel: the top of the face picture spans
 *  it whole, its top row of pixels along the board's far edge. */
export function faceArrays(count: number, form: RatingsForm = 'wide'): ShapeArrays {
  const { face } = boardLayout(count, form)
  const picture = facePicture(count, form)
  const z = BOARD.thick
  return quads([{
    corners: [{ x: face.left, y: face.top, z }, { x: face.right, y: face.top, z }, { x: face.right, y: face.bottom, z }, { x: face.left, y: face.bottom, z }],
    normal: { x: 0, y: 0, z: 1 },
    uv: [0, 0, 1, picture.face],
  }], 1)
}

/** How far a side's normal is bent up toward what lights the room from
 *  above: a side facing the viewer then keeps a floor of light where the
 *  room has little from in front (the evening lounge), and the board's
 *  thickness stays legible. Its own shading only; it casts nothing. */
export const SIDE_LEAN = 0.55

/**
 * The bevel along the top edge and the four sides, down to what the board
 * rests on. Each is cut from the face picture's strip (`facePicture`), the
 * grain running along its length, so the frame's wood is the face's own:
 * one picture, one paint.
 */
export function frameArrays(count: number, form: RatingsForm = 'wide'): ShapeArrays {
  const { width, depth, face } = boardLayout(count, form)
  const picture = facePicture(count, form)
  const w = width / 2, d = depth / 2, top = BOARD.thick, shoulder = BOARD.thick - BOARD.chamfer
  const slope = BOARD.chamfer / Math.SQRT2
  const p = (x: number, y: number, z: number): Point3 => ({ x, y, z })
  const across = face.right - face.left
  // A length of the frame as a share of the picture's width, never more than all of it.
  const span = (length: number): number => Math.min(1, length / across)
  const [b0, b1] = picture.bevel, [s0, s1] = picture.side
  const bevel = (length: number, start: number): [number, number, number, number] => [start, b0, start + span(length), b1]
  const side = (length: number, start: number): [number, number, number, number] => [start, s0, start + span(length), s1]
  const lean = SIDE_LEAN
  return quads([
    // The bevel: from the face's edge down to each side's top.
    { corners: [p(face.left, face.top, top), p(face.right, face.top, top), p(w, d, shoulder), p(-w, d, shoulder)], normal: unit(0, slope, slope), uv: bevel(width, 0) },
    { corners: [p(face.right, face.bottom, top), p(face.left, face.bottom, top), p(-w, -d, shoulder), p(w, -d, shoulder)], normal: unit(0, -slope, slope), uv: bevel(width, 0) },
    { corners: [p(face.left, face.bottom, top), p(face.left, face.top, top), p(-w, d, shoulder), p(-w, -d, shoulder)], normal: unit(-slope, 0, slope), uv: bevel(depth, 0) },
    { corners: [p(face.right, face.top, top), p(face.right, face.bottom, top), p(w, -d, shoulder), p(w, d, shoulder)], normal: unit(slope, 0, slope), uv: bevel(depth, 1 - span(depth)) },
    // The sides, each leaning its light a little up.
    { corners: [p(-w, d, shoulder), p(w, d, shoulder), p(w, d, 0), p(-w, d, 0)], normal: unit(0, 1, lean), uv: side(width, 0) },
    { corners: [p(w, -d, shoulder), p(-w, -d, shoulder), p(-w, -d, 0), p(w, -d, 0)], normal: unit(0, -1, lean), uv: side(width, 0) },
    { corners: [p(-w, -d, shoulder), p(-w, d, shoulder), p(-w, d, 0), p(-w, -d, 0)], normal: unit(-1, 0, lean), uv: side(depth, 0) },
    { corners: [p(w, d, shoulder), p(w, -d, shoulder), p(w, -d, 0), p(w, d, 0)], normal: unit(1, 0, lean), uv: side(depth, 1 - span(depth)) },
  ], 1)
}

/**
 * Where a press on a hole is heard: a block the size of the hole's whole
 * cell, from inside the board to above a raised peg. A peg carries it, its
 * foot on the hole's middle, and the hole sits `BOARD.rise` above its cell's
 * middle, so the block reaches as far below the hole as its cell does. A
 * press anywhere in its cell lands on that peg, raised or waiting, and a
 * finger need not find the hole.
 */
export function cellArrays(): ShapeArrays {
  const half = BOARD.cell / 2 - HIT_INSET
  const low = -BOARD.rise - half, high = -BOARD.rise + half
  const bottom = 0, top = PEG.length + PEG.raise + 0.2
  const p = (x: number, y: number, z: number): Point3 => ({ x, y, z })
  return quads([
    { corners: [p(-half, high, top), p(half, high, top), p(half, low, top), p(-half, low, top)], normal: { x: 0, y: 0, z: 1 } },
    { corners: [p(-half, low, bottom), p(half, low, bottom), p(half, high, bottom), p(-half, high, bottom)], normal: { x: 0, y: 0, z: -1 } },
    { corners: [p(-half, high, top), p(-half, low, top), p(-half, low, bottom), p(-half, high, bottom)], normal: { x: -1, y: 0, z: 0 } },
    { corners: [p(half, low, top), p(half, high, top), p(half, high, bottom), p(half, low, bottom)], normal: { x: 1, y: 0, z: 0 } },
    { corners: [p(half, high, top), p(-half, high, top), p(-half, high, bottom), p(half, high, bottom)], normal: { x: 0, y: 1, z: 0 } },
    { corners: [p(-half, low, top), p(half, low, top), p(half, low, bottom), p(-half, low, bottom)], normal: { x: 0, y: -1, z: 0 } },
  ], 1)
}

/** A rectangle `width` by `height` round the origin, drawn as a line
 *  `line` wide lying `z` above the face, facing up. */
export function outlineArrays(width: number, height: number, line: number, z: number): ShapeArrays {
  const w = width / 2, h = height / 2, l = line / 2
  const p = (x: number, y: number): Point3 => ({ x, y, z })
  const up = { x: 0, y: 0, z: 1 }
  const bar = (x0: number, y0: number, x1: number, y1: number): Quad => ({ corners: [p(x0, y1), p(x1, y1), p(x1, y0), p(x0, y0)], normal: up })
  return quads([
    bar(-w - l, h - l, w + l, h + l),
    bar(-w - l, -h - l, w + l, -h + l),
    bar(-w - l, -h + l, -w + l, h - l),
    bar(w - l, -h + l, w + l, h - l),
  ], 1)
}

/** The ring round the row a key is working, its middle at the origin: the
 *  panel's width and the row's band, less `FOCUS_LINE.inset` all round; its
 *  plate line and its gilt line. */
export function focusArrays(form: RatingsForm = 'wide', count = 4): { readonly plate: ShapeArrays; readonly gilt: ShapeArrays } {
  const layout = boardLayout(count, form), band = layout.band(0)
  const width = layout.panel.right - layout.panel.left - 2 * FOCUS_LINE.inset
  const height = band.top - band.bottom - 2 * FOCUS_LINE.inset
  return { plate: outlineArrays(width, height, FOCUS_LINE.plate, 0.012), gilt: outlineArrays(width, height, FOCUS_LINE.gilt, 0.02) }
}

/** Where the ring round row `row` is centred. */
export function focusAt(layout: BoardLayout, row: number): { readonly x: number; readonly y: number } {
  const band = layout.band(row)
  return { x: (layout.panel.left + layout.panel.right) / 2, y: (band.top + band.bottom) / 2 }
}

/** Where a peg's foot is, at a height from 0 (waiting) to 1 (raised). */
export const pegFoot = (height: number): number => BOARD.thick + PEG.sunk - PEG.length + PEG.raise * height

/** Every shape the board is drawn with, at one tier, row count and form. */
export interface RatingsShapes {
  readonly face: ShapeArrays
  readonly frame: ShapeArrays
  readonly rings: ShapeArrays
  readonly peg: ShapeArrays
  readonly cell: ShapeArrays
  readonly halo: { readonly plate: ShapeArrays; readonly gilt: ShapeArrays }
  readonly focus: { readonly plate: ShapeArrays; readonly gilt: ShapeArrays }
}

export function ratingsShapes(count: number, tier: Tier, form: RatingsForm = 'wide'): RatingsShapes {
  return {
    face: faceArrays(count, form), frame: frameArrays(count, form), rings: ringsArrays(count, tier, form),
    peg: pegArrays(tier, count), cell: cellArrays(), halo: haloArrays(tier, count), focus: focusArrays(form, count),
  }
}

/** How many triangles the board draws, at most: every peg is the one peg
 *  shape drawn again, so it counts once a hole, and each casts its own
 *  shadow (one quad); the ring round a pointed hole and the ring round a
 *  worked row are drawn once each. The cells are heard, never drawn. */
export function triangles(shapes: RatingsShapes, count: number): number {
  const rows = rowsFor(count)
  const of = (arrays: ShapeArrays): number => arrays.indices.length / 3
  return of(shapes.face) + of(shapes.frame) + of(shapes.rings) + of(shapes.halo.plate) + of(shapes.halo.gilt) + of(shapes.focus.plate) + of(shapes.focus.gilt) + rows * MARKS * (of(shapes.peg) + 2)
}
