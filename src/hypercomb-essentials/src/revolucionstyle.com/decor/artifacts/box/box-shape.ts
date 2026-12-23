// revolucionstyle.com/decor/artifacts/box/box-shape.ts
//
// THE BOX'S SHAPE AND ITS PLACES, AS NUMBERS. No renderer and no colour:
// box-decor.ts hands these arrays to the 3D library it is lent and paints
// them in the look.
//
// UNITS ARE CENTIMETRES. THE DESK FRAME, as the room has it: x right, y up
// the screen, z toward the viewer, out of the desk. The box stands on the
// desk at z = 0: a floor, four walls round it, a lining laid on the floor,
// and low dividers between its places, as a cigar house's box of seals has.
// Its lid lies on its walls when it is shut.
//
// ITS PLACES. Every place of one box is of one kind (`BOX_CELLS`):
//   labelled  a square for a seal, with a band of lining under it where the
//             name it wears lies whole, inside its own place (W3-R09 fix
//             round: a seal's tag cut by its neighbours is clutter);
//   square    a square for a seal, a band or a cigar's end, filled;
//   long      a long place for a cigar, room for the longest and the
//             thickest the trade rolls at their own size (a lancero, 7.5 in;
//             a gordo, ring 60), as a cigar box lays them side by side.
// They are laid in rows: as many as the tile asks, or, asked for none, so
// the box is as near a square as the count allows. A last row that is not
// full is centred, with its own dividers, so the box reads as made for what
// it holds.
//
// Every solid part is a set of square slabs, made into one shape for each
// material, so a box of forty-eight places is still a handful of shapes. A
// slab may be BEVELLED along its top edges, so a lid and a wall's top catch
// the key as cut, solid wood does (W3-R09 fix round: flat planks read as
// clip art).

import type { LatheArrays } from '../../kit/lathe.js'

/** The arrays of one shape, as the 3D library's geometry takes them. */
export type ShapeArrays = LatheArrays

/** The most places a box is made with, and the most rows. */
export const BOX_PLACES_MOST = 48
export const BOX_ROWS_MOST = 8

/** The kinds of place a box is made with. */
export const BOX_PLACES = Object.freeze(['labelled', 'square', 'long'] as const)
export type BoxPlace = (typeof BOX_PLACES)[number]

export const BOX = Object.freeze({
  /** Between one place's room and the next. */
  gap: 0.7,
  /** Room left round the places, inside the walls. */
  margin: 0.35,
  wall: 0.7,
  floor: 0.5,
  lining: 0.12,
  /** How high its walls stand over the floor's top. */
  tall: 2.6,
  /** How far its walls' top edges are bevelled. */
  bevel: 0.16,
  divider: Object.freeze({ thick: 0.22, tall: 1 }),
  /** Its lid: how thick, how far it reaches past the walls all round, and
   *  how far its top edges are bevelled. */
  lid: Object.freeze({ thick: 0.6, over: 0.15, bevel: 0.3 }),
  /** The brass plate on the lid's front edge, a pull and a clasp: how wide,
   *  how deep on the lid, how thick, and how far past the lid's edge. */
  clasp: Object.freeze({ wide: 2.6, deep: 1.1, thick: 0.12, reach: 0.25 }),
  /** A hinged lid's two brass knuckles along the back: how wide each, where
   *  their middles are as a part of the half length, how far each reaches
   *  past the back, and how far they rise over the walls' top. */
  hinge: Object.freeze({ wide: 2.2, at: 0.55, reach: 0.4, rise: 0.36 }),
})

/** One kind of place: how large it is, and the room what lies in it is
 *  drawn in, at the top of the place (what is left under it is the band). */
export interface BoxCell {
  readonly x: number
  readonly y: number
  readonly room: { readonly x: number; readonly y: number }
}

/** The places, by kind (centimetres). A seal is 2.2 of its own units across
 *  and its tucked name tag reaches 1.64 of its width wide and, in two
 *  lines, 0.75 of it below it (seal-tag.ts); a labelled place keeps both
 *  inside it, and lays the next seal far enough off that the seal's own
 *  judgement lets the tag lie. A long place has room for a lancero's length
 *  and a gordo's ring, each with a centimetre round it. */
export const BOX_CELLS: Readonly<Record<BoxPlace, BoxCell>> = Object.freeze({
  labelled: Object.freeze({ x: 7.9, y: 8.8, room: Object.freeze({ x: 4.2, y: 4.2 }) }),
  square: Object.freeze({ x: 6.4, y: 6.4, room: Object.freeze({ x: 5.7, y: 5.7 }) }),
  long: Object.freeze({ x: 21, y: 5.6, room: Object.freeze({ x: 20.3, y: 4.9 }) }),
})

/** Where the lining's top is: what lies in the box lies on it. */
export const BOX_LINING_TOP = BOX.floor + BOX.lining
/** Where the walls' tops are: a shut lid lies on them. */
export const BOX_WALL_TOP = BOX.floor + BOX.tall

/** How the box's places lie: their kind and size, how many across and
 *  down, how large it is outside its walls, and the middle of each place
 *  from its own middle. */
export interface BoxLayout {
  readonly place: BoxPlace
  readonly cell: BoxCell
  readonly columns: number
  readonly rows: number
  readonly length: number
  readonly width: number
  /** Each place, its middle and its row, top row first. */
  readonly cells: readonly { readonly x: number; readonly y: number; readonly row: number }[]
}

const bounded = (value: number, least: number, most: number): number =>
  Math.max(least, Math.min(most, Math.round(Number.isFinite(value) ? value : least)))

/** A count of places, as the box is made with. */
export const boxPlaces = (places: number): number => bounded(places, 1, BOX_PLACES_MOST)

/** A kind of place, as the box is made with: an unknown word is labelled. */
export const boxPlace = (place: unknown): BoxPlace =>
  (BOX_PLACES as readonly unknown[]).includes(place) ? place as BoxPlace : 'labelled'

/** How many across lays `count` places of `cell` nearest a square box: the
 *  box's length over its width nearest one, the wider where two are as near. */
function squarest(count: number, cell: BoxCell): number {
  let best = 1, off = Infinity
  for (let columns = 1; columns <= count; columns++) {
    const down = Math.ceil(count / columns)
    const away = Math.abs(Math.log((columns * cell.x) / (down * cell.y)))
    if (away <= off + 1e-9) { best = columns; off = away }
  }
  return best
}

// SHARED-PART DEBT (D-40): its rows, the last one centred, are laid as
// the tray's and the drawer's places lay theirs. Their one home is a
// centred-grid helper in the kit (asked of the kit's owner in W3-R09's
// integrator notes); when it lands, the three copies are deleted.
/** Lay `places` of the kind `place` out in `rows` rows (0: as near a square
 *  box as the count allows), the last row centred. */
export function boxLayout(places: number, rows = 0, place: BoxPlace = 'square'): BoxLayout {
  const count = boxPlaces(places)
  const kind = boxPlace(place)
  const cell = BOX_CELLS[kind]
  const asked = bounded(rows, 0, BOX_ROWS_MOST)
  let columns: number, down: number
  if (asked > 0) {
    down = Math.min(asked, count)
    columns = Math.ceil(count / down)
    down = Math.ceil(count / columns)
  } else {
    columns = squarest(count, cell)
    down = Math.ceil(count / columns)
  }
  const cells: { x: number; y: number; row: number }[] = []
  for (let row = 0; row < down; row++) {
    const inRow = row < down - 1 ? columns : count - columns * (down - 1)
    for (let k = 0; k < inRow; k++) cells.push({ x: (k - (inRow - 1) / 2) * cell.x, y: ((down - 1) / 2 - row) * cell.y, row })
  }
  const edge = 2 * (BOX.margin + BOX.wall)
  return { place: kind, cell, columns, rows: down, length: columns * cell.x + edge, width: down * cell.y + edge, cells }
}

/** Where the room of a place is, from the place's middle: across its
 *  middle, at its top, the gap's half under its upper divider. */
export const boxRoomAt = (cell: BoxCell): { readonly x: number; readonly y: number } =>
  ({ x: 0, y: cell.y / 2 - BOX.gap / 2 - cell.room.y / 2 })

/** A square slab: from one corner to the other, its top edges bevelled
 *  `bevel` in, where it says so. */
export interface Slab {
  readonly x0: number; readonly x1: number
  readonly y0: number; readonly y1: number
  readonly z0: number; readonly z1: number
  readonly bevel?: number
}

/** How far, in centimetres, the wood's picture runs before it repeats:
 *  along the grain, and across it. Across, three rings to the centimetre,
 *  as a fine straight-grained cabinet wood shows them, so a large face
 *  reads as soft fine grain and not as banded planks; along, long enough
 *  that no repeat is seen on a lid (W3-R09 fix round: a picture every
 *  14 cm, then a ring a centimetre, read as coarse wavy planks beside the
 *  desk box's soft streaks). */
const PICTURE_ALONG = 18
const PICTURE_ACROSS = 2

/** How far a picture runs before it repeats, along x and across it. */
export interface SlabPicture { readonly along: number; readonly across: number }
/** Wood's: fine rings drawn out along the grain. */
export const WOOD_PICTURE: SlabPicture = Object.freeze({ along: PICTURE_ALONG, across: PICTURE_ACROSS })
/** Paper's and leather's: as far one way as the other, so nothing of them
 *  is drawn out. */
export const PLAIN_PICTURE: SlabPicture = Object.freeze({ along: 6, across: 6 })

// SHARED-PART DEBT (D-40): this slab maker is word for word the drawer's
// (drawer-shape.ts). An artifact may not import another, so its one home is
// the kit (kit/parts, asked of R02's owner in W3-R09's integrator notes);
// when it lands there, this copy and the drawer's are deleted.
/**
 * Slabs, as one shape: six faces each (ten where bevelled), wound
 * counter-clockwise as seen from outside, each face's picture laid flat
 * along it (a grain along x on the faces that run along x), repeating as
 * `picture` says.
 */
export function slabsArrays(slabs: readonly Slab[], picture: SlabPicture = WOOD_PICTURE): ShapeArrays {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = []
  const face = (corners: readonly (readonly [number, number, number])[], normal: readonly [number, number, number], u: 0 | 1 | 2, v: 0 | 1 | 2): void => {
    const base = positions.length / 3
    const length = Math.hypot(normal[0], normal[1], normal[2]) || 1
    for (const corner of corners) {
      positions.push(corner[0], corner[1], corner[2])
      normals.push(normal[0] / length, normal[1] / length, normal[2] / length)
      uvs.push(corner[u] / picture.along, corner[v] / picture.across)
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  for (const s of slabs) {
    if (!(s.x1 > s.x0 && s.y1 > s.y0 && s.z1 > s.z0)) continue
    const c = Math.max(0, Math.min(s.bevel ?? 0, (s.x1 - s.x0) / 2 - 1e-6, (s.y1 - s.y0) / 2 - 1e-6, s.z1 - s.z0 - 1e-6))
    const zb = s.z1 - c
    if (c > 0) {
      face([[s.x0 + c, s.y0 + c, s.z1], [s.x1 - c, s.y0 + c, s.z1], [s.x1 - c, s.y1 - c, s.z1], [s.x0 + c, s.y1 - c, s.z1]], [0, 0, 1], 0, 1)
      face([[s.x0, s.y0, zb], [s.x1, s.y0, zb], [s.x1 - c, s.y0 + c, s.z1], [s.x0 + c, s.y0 + c, s.z1]], [0, -1, 1], 0, 1)
      face([[s.x1, s.y1, zb], [s.x0, s.y1, zb], [s.x0 + c, s.y1 - c, s.z1], [s.x1 - c, s.y1 - c, s.z1]], [0, 1, 1], 0, 1)
      face([[s.x1, s.y0, zb], [s.x1, s.y1, zb], [s.x1 - c, s.y1 - c, s.z1], [s.x1 - c, s.y0 + c, s.z1]], [1, 0, 1], 1, 0)
      face([[s.x0, s.y1, zb], [s.x0, s.y0, zb], [s.x0 + c, s.y0 + c, s.z1], [s.x0 + c, s.y1 - c, s.z1]], [-1, 0, 1], 1, 0)
    } else {
      face([[s.x0, s.y0, s.z1], [s.x1, s.y0, s.z1], [s.x1, s.y1, s.z1], [s.x0, s.y1, s.z1]], [0, 0, 1], 0, 1)
    }
    face([[s.x0, s.y0, s.z0], [s.x0, s.y1, s.z0], [s.x1, s.y1, s.z0], [s.x1, s.y0, s.z0]], [0, 0, -1], 0, 1)
    face([[s.x1, s.y0, s.z0], [s.x1, s.y1, s.z0], [s.x1, s.y1, zb], [s.x1, s.y0, zb]], [1, 0, 0], 1, 2)
    face([[s.x0, s.y0, s.z0], [s.x0, s.y0, zb], [s.x0, s.y1, zb], [s.x0, s.y1, s.z0]], [-1, 0, 0], 1, 2)
    face([[s.x0, s.y1, s.z0], [s.x0, s.y1, zb], [s.x1, s.y1, zb], [s.x1, s.y1, s.z0]], [0, 1, 0], 0, 2)
    face([[s.x0, s.y0, s.z0], [s.x1, s.y0, s.z0], [s.x1, s.y0, zb], [s.x0, s.y0, zb]], [0, -1, 0], 0, 2)
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}

/** The box's slabs, by what each is made of and what a press on it means:
 *  its wood (floor, back and end walls), its front wall, its lining, and
 *  its dividers. Centred on its own middle, on the desk. */
export function boxSlabs(layout: BoxLayout): {
  readonly wood: readonly Slab[]; readonly front: readonly Slab[]; readonly lining: readonly Slab[]; readonly dividers: readonly Slab[]
} {
  const { length: L, width: W, cell } = layout
  const a = L / 2, b = W / 2, t = BOX.wall, bevel = BOX.bevel
  const wood: Slab[] = [
    { x0: -a, x1: a, y0: -b, y1: b, z0: 0, z1: BOX.floor },
    { x0: -a, x1: a, y0: b - t, y1: b, z0: 0, z1: BOX_WALL_TOP, bevel },
    { x0: -a, x1: -a + t, y0: -b + t, y1: b - t, z0: 0, z1: BOX_WALL_TOP, bevel },
    { x0: a - t, x1: a, y0: -b + t, y1: b - t, z0: 0, z1: BOX_WALL_TOP, bevel },
  ]
  const front: Slab[] = [{ x0: -a, x1: a, y0: -b, y1: -b + t, z0: 0, z1: BOX_WALL_TOP, bevel }]
  const lining: Slab[] = [{ x0: -a + t, x1: a - t, y0: -b + t, y1: b - t, z0: BOX.floor, z1: BOX_LINING_TOP }]
  const dividers: Slab[] = []
  const half = BOX.divider.thick / 2, z0 = BOX_LINING_TOP, z1 = BOX_LINING_TOP + BOX.divider.tall
  const inner = a - t
  for (let row = 1; row < layout.rows; row++) {
    const y = (layout.rows / 2 - row) * cell.y
    dividers.push({ x0: -inner, x1: inner, y0: y - half, y1: y + half, z0, z1 })
  }
  for (let row = 0; row < layout.rows; row++) {
    const cells = layout.cells.filter(one => one.row === row)
    for (let k = 1; k < cells.length; k++) {
      const x = (cells[k - 1]!.x + cells[k]!.x) / 2, y = cells[k]!.y
      dividers.push({ x0: x - half, x1: x + half, y0: y - cell.y / 2 + half, y1: y + cell.y / 2 - half, z0, z1 })
    }
  }
  return { wood, front, lining, dividers }
}

/** The lid, from its hinge along the back of the walls' tops: it reaches
 *  forward (−y) over the box and a little past the walls all round, its top
 *  edges bevelled. */
export function lidSlab(layout: BoxLayout): Slab {
  const o = BOX.lid.over
  return { x0: -layout.length / 2 - o, x1: layout.length / 2 + o, y0: -layout.width - 2 * o, y1: 0, z0: 0, z1: BOX.lid.thick, bevel: BOX.lid.bevel }
}

/** The brass plate on the lid's front edge, in the lid's frame: lying on its
 *  top and a little past its edge, so a shut box shows where it opens. */
export function claspSlab(layout: BoxLayout): Slab {
  const { wide, deep, thick, reach } = BOX.clasp
  const edge = -layout.width - 2 * BOX.lid.over
  return { x0: -wide / 2, x1: wide / 2, y0: edge - reach, y1: edge - reach + deep, z0: BOX.lid.thick - thick, z1: BOX.lid.thick + thick, bevel: thick / 2 }
}

/** A hinged lid's two knuckles, on the box along its back, standing a little
 *  over the walls' top and past the back, where the lid turns. */
export function hingeSlabs(layout: BoxLayout): Slab[] {
  const { wide, at, reach, rise } = BOX.hinge
  const back = layout.width / 2
  return [-1, 1].map(side => {
    const x = side * (layout.length / 2) * at
    return { x0: x - wide / 2, x1: x + wide / 2, y0: back - BOX.wall / 2, y1: back + BOX.lid.over + reach, z0: BOX_WALL_TOP - rise, z1: BOX_WALL_TOP + rise, bevel: rise / 2 }
  })
}
