// revolucionstyle.com/decor/artifacts/tray/tray-shape.ts
//
// THE TRAY'S SHAPE AND ITS PLACES, AS NUMBERS. No renderer and no colour:
// tray-decor.ts hands these arrays to the 3D library it is lent and paints
// them in the look.
//
// It is the pen's tray, made its own artifact (W3-R09): the shallow dish
// with a rolled lip the pen once carried under itself (pen-shape.ts, until
// W3-R09), drawn here once and lent to whatever rests in it by seats.
//
// TWO KINDS OF PLACE (`TrayPlace`, W3-R09 fix round). A TOOL place is long
// enough for a pen with its cap beside it and half as wide, so a cutter, a
// lighter or an ashtray lies in it at a size a finger can press; its lip is
// the pen's tray's section two and a half times as large, as a tray of
// tools wants. A PEN place is what the pen's own tray was: as long as a pen
// lying straight with its cap beside it and no wider, its lip the pen
// tray's own section at its own size; pen places lie side by side in one
// column, as pens do in a pen tray, so a posted cap reaches out past the
// tray's end and over nothing.
//
// UNITS ARE CENTIMETRES. THE DESK FRAME, as the room has it: x right, y up
// the screen, z toward the viewer, out of the desk. The floor's top is
// z = 0, the dish stands `below` under it on the desk, and its lip rises
// `above` over it.
//
// ITS PLACES. Each place is a cell of one size, long enough for a pen with
// its cap beside it and half as wide, laid in a grid as near the tray's own
// proportion as the count allows. A last row that is not full is centred,
// so the tray reads as made for what it holds.

import type { LatheArrays } from '../../kit/lathe.js'

/** The arrays of one shape, as the 3D library's geometry takes them. */
export type ShapeArrays = LatheArrays

export interface Point3 { readonly x: number; readonly y: number; readonly z: number }

/** The most places a tray is made with. */
export const TRAY_PLACES_MOST = 24

/** The kinds of place a tray is made with: for tools, or for pens. */
export const TRAY_PLACE_KINDS = Object.freeze(['tool', 'pen'] as const)
export type TrayPlace = (typeof TRAY_PLACE_KINDS)[number]

/** A tray's place kind, from whatever was given: a tool place where it is none. */
export const trayPlace = (place: unknown): TrayPlace =>
  (TRAY_PLACE_KINDS as readonly unknown[]).includes(place) ? (place as TrayPlace) : 'tool'

/** The lip's section at its own size, swept round the tray: `inward` from
 *  its outer edge, `z` up. The pen's tray's (pen-shape.ts until W3-R09). */
const LIP_SECTION: readonly { readonly inward: number; readonly z: number }[] = Object.freeze([
  { inward: 0, z: -0.34 }, { inward: 0, z: 0.22 }, { inward: 0.03, z: 0.34 }, { inward: 0.12, z: 0.4 },
  { inward: 0.24, z: 0.37 }, { inward: 0.31, z: 0.26 }, { inward: 0.34, z: 0.06 }, { inward: 0.4, z: 0 },
])

/** One kind of tray's measures. */
export interface TrayMeasure {
  /** One place, and between one place's room and the next. */
  readonly cell: { readonly x: number; readonly y: number }
  readonly gap: number
  /** Room left round the places, inside the lip. */
  readonly margin: number
  readonly corner: number
  /** How much larger than its own size its lip's section is drawn. */
  readonly lip: number
  /** From the outside of the lip to where the floor starts; how far the
   *  dish stands below the floor's top, and the lip above it. */
  readonly rim: number
  readonly below: number
  readonly above: number
  /** The proportion its grid is laid toward; 0, one column. */
  readonly aspect: number
  /** How far its picture runs before it repeats, in centimetres. */
  readonly picture: number
}

const measure = (given: Omit<TrayMeasure, 'rim' | 'below' | 'above'>): TrayMeasure => Object.freeze({
  ...given,
  cell: Object.freeze({ ...given.cell }),
  rim: 0.4 * given.lip,
  below: 0.34 * given.lip,
  above: 0.4 * given.lip,
})

/** Each kind of place's tray. */
export const TRAY_MEASURES: Readonly<Record<TrayPlace, TrayMeasure>> = Object.freeze({
  /** As long as a pen, and deep enough that a cutter, a lighter or an
   *  ashtray lying in it is drawn at a size a finger can press on a phone,
   *  twenty to a tray (W3-R09 contact sheet); laid a little longer than wide. */
  tool: measure({ cell: { x: 15, y: 9.5 }, gap: 0.9, margin: 1.1, corner: 3, lip: 2.5, aspect: 1.4, picture: 4 }),
  /** A pen lying straight with its cap beside it, and the room it leaves
   *  for its shadow (pen-shape.ts `penRoom(…, true)`: 15.32 by 3.97), so it
   *  lies at its own size; round it as much as the pen's own tray left, at
   *  its own lip and its own grain. One column: pens lie side by side. */
  pen: measure({ cell: { x: 15.72, y: 4.37 }, gap: 0.4, margin: 0.05, corner: 1.3, lip: 1, aspect: 0, picture: 3 }),
})

/** The tool tray's measures, which a tray has as it comes. */
export const TRAY = TRAY_MEASURES.tool

/** The lip's section for a kind of tray. */
export const trayLip = (kind: TrayPlace): readonly { readonly inward: number; readonly z: number }[] =>
  LIP_SECTION.map(point => ({ inward: point.inward * TRAY_MEASURES[kind].lip, z: point.z * TRAY_MEASURES[kind].lip }))

/** The tool tray's lip, as it comes. */
export const TRAY_LIP = Object.freeze(trayLip('tool'))

/** How the tray's places lie: their kind, how many across and down, how
 *  large it is outside its lip, and the middle of each place from its own
 *  middle. */
export interface TrayLayout {
  readonly place: TrayPlace
  readonly columns: number
  readonly rows: number
  readonly length: number
  readonly width: number
  readonly cells: readonly { readonly x: number; readonly y: number }[]
}

/** A count of places, as the tray is made with: a whole number from 1 to the most. */
export const trayPlaces = (places: number): number =>
  Math.max(1, Math.min(TRAY_PLACES_MOST, Math.round(Number.isFinite(places) ? places : 1)))

// SHARED-PART DEBT (D-40): its rows, the last one centred, are laid as
// the box's and the drawer's places lay theirs. Their one home is a
// centred-grid helper in the kit (asked of the kit's owner in W3-R09's
// integrator notes); when it lands, the three copies are deleted.
/** Lay `places` of a kind out: the columns that bring the tray nearest its
 *  proportion (one, for pens), as many rows as that takes, the last centred. */
export function trayLayout(places: number, place: TrayPlace = 'tool'): TrayLayout {
  const count = trayPlaces(places)
  const kind = trayPlace(place)
  const { cell, aspect, margin, rim } = TRAY_MEASURES[kind]
  const columns = aspect > 0 ? Math.max(1, Math.min(count, Math.round(Math.sqrt((count * aspect * cell.y) / cell.x)))) : 1
  const rows = Math.ceil(count / columns)
  const edge = 2 * (margin + rim)
  const cells: { x: number; y: number }[] = []
  for (let row = 0; row < rows; row++) {
    const inRow = row < rows - 1 ? columns : count - columns * (rows - 1)
    for (let k = 0; k < inRow; k++) {
      cells.push({ x: (k - (inRow - 1) / 2) * cell.x, y: ((rows - 1) / 2 - row) * cell.y })
    }
  }
  return { place: kind, columns, rows, length: columns * cell.x + edge, width: rows * cell.y + edge, cells }
}

const sub = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const cross = (a: Point3, b: Point3): Point3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })

/** The tray's outline, round its corners counter-clockwise: each point with
 *  the way out of the tray there. */
function trayPath(length: number, width: number, arcs: number, kind: TrayPlace): { x: number; y: number; ox: number; oy: number }[] {
  const corner = Math.min(TRAY_MEASURES[kind].corner, length / 2, width / 2)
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


/**
 * The tray, `length` by `width` from the outside of its lip, centred on its
 * own origin and lying along x, made for places of a kind (its corner and
 * its lip are the kind's): its lip, and its floor.
 */
export function trayArrays(length: number, width: number, arcs: number, kind: TrayPlace = 'tool'): { readonly rim: ShapeArrays; readonly floor: ShapeArrays } {
  const path = trayPath(length, width, arcs, kind)
  const lip = trayLip(kind)
  const PICTURE_EVERY = TRAY_MEASURES[kind].picture
  const rows = path.length, cols = lip.length
  const point = (k: number, j: number): Point3 => {
    const p = path[k]!, r = lip[j]!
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
      uvs[at * 2] = around / PICTURE_EVERY
      uvs[at * 2 + 1] = down / PICTURE_EVERY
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
  // The floor: a fan from its middle to where the lip ends.
  const ring = path.slice(0, -1).map((_, k) => point(k, cols - 1))
  const floorPositions = new Float32Array((ring.length + 1) * 3)
  const floorNormals = new Float32Array((ring.length + 1) * 3)
  const floorUvs = new Float32Array((ring.length + 1) * 2)
  ring.forEach((p, k) => {
    floorPositions[(k + 1) * 3] = p.x; floorPositions[(k + 1) * 3 + 1] = p.y; floorPositions[(k + 1) * 3 + 2] = 0
    floorUvs[(k + 1) * 2] = p.x / PICTURE_EVERY; floorUvs[(k + 1) * 2 + 1] = p.y / PICTURE_EVERY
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
