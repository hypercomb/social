// revolucionstyle.com/decor/artifacts/drawer/drawer-shape.ts
//
// THE DRAWER'S SHAPE, ITS PLACES AND ITS PAGES, AS NUMBERS. No renderer and
// no colour: drawer-decor.ts hands these arrays to the 3D library it is lent
// and paints them in the look.
//
// UNITS ARE CENTIMETRES. THE DESK FRAME, as the room has it: x right, y up
// the screen, z toward the viewer, out of the desk. Seen from above, as the
// room's camera sees the desk: a CASE of wood, whose top covers the drawer
// while it is shut, a moulded lip along the top's front edge, and the
// DRAWER, which slides out of the case toward the viewer's side (−y), its
// front a panel with a brass pull. On the case's top, behind its lip, a row
// of brass PAGE TABS where it has more than one page, and, behind them, its
// label: a card in a brass frame, only where the tile gives it one.
//
// THE CASE'S OWN FRAME, used below: its front face at y = 0, its back at
// `caseDepth`, its foot on the desk at z = 0. Shut, the drawer's floor runs
// from y = 0 back; pulled out, it has slid `pull` toward −y.
//
// ITS PLACES, AND ITS PAGES. Each place is a square of one size, made for a
// card, a wheel, a print, laid `rows` deep and as many across as it takes,
// never more than `across` (three as it comes: a drawer seen on a phone
// lays its things deep before it lays them small, W3-R09 fix round). What
// does not fit is on the next page: the drawer holds many, and pages when it
// must. Each page has its tab, as wide as a finger needs on a phone up to
// five pages, never wider than the case allows.

import type { LatheArrays } from '../../kit/lathe.js'

/** The arrays of one shape, as the 3D library's geometry takes them. */
export type ShapeArrays = LatheArrays

/** The most places a drawer is made with, the most rows, the most across. */
export const DRAWER_PLACES_MOST = 48
export const DRAWER_ROWS_MOST = 6
export const DRAWER_COLUMNS_MOST = 5
/** How many across, as it comes. */
export const DRAWER_ACROSS = 3

export const DRAWER = Object.freeze({
  /** One place, square: what lies in it is drawn as large as this allows. */
  cell: 9,
  /** Between one place's room and the next. */
  gap: 0.9,
  /** Room left round the places, inside the drawer's walls. */
  margin: 0.5,
  wall: 0.6,
  floor: 0.5,
  lining: 0.1,
  /** How high its walls stand over its floor's top. */
  tall: 3.4,
  /** Its front: as thick as this, as tall as this, as wide as the case,
   *  its top edges bevelled. */
  front: Object.freeze({ thick: 1, tall: 5.2, bevel: 0.25 }),
  /** The case round it: its sides, its top, its back, the room it leaves
   *  over the drawer's walls, and how far its top's edges are bevelled. */
  case: Object.freeze({ side: 1, top: 0.8, back: 1, clear: 0.4, slack: 0.2, bevel: 0.3 }),
  /** The moulded lip along the case top's front edge: how deep on the top,
   *  how far past the front, how proud of the top, and its bevel. */
  lip: Object.freeze({ deep: 1.1, over: 0.35, rise: 0.3, bevel: 0.3 }),
  /** The brass pull on its front: a bar on two posts. */
  pull: Object.freeze({ wide: 6, reach: 1.5, bar: 0.8, post: 0.7 }),
  /** The brass frame on the case's top that its label card sits in. */
  frame: Object.freeze({ wide: 12, tall: 4, rim: 0.4, rise: 0.12 }),
  /** The brass page tabs: as wide as this at the most and as deep (each a
   *  finger's press on a phone, 2.75rem, where the drawer is drawn three
   *  across on a 375 px screen), this far apart, this proud of the top and
   *  bevelled this much; where on the top their row starts, behind the lip;
   *  and the room kept between them and the label's frame. */
  tab: Object.freeze({ wide: 4.4, deep: 4.2, apart: 0.5, rise: 0.2, bevel: 0.12, from: 1.5, after: 0.8 }),
})

export const DRAWER_LINING_TOP = DRAWER.floor + DRAWER.lining
export const DRAWER_WALL_TOP = DRAWER.floor + DRAWER.tall
/** The case's top: its underside clears the drawer's walls. */
export const DRAWER_CASE_TOP = DRAWER_WALL_TOP + DRAWER.case.clear + DRAWER.case.top

/** How the drawer's places lie: how many across and deep, how many to a
 *  page and how many pages, its measures, and each place on its page. */
export interface DrawerLayout {
  readonly columns: number
  readonly rows: number
  readonly perPage: number
  readonly pages: number
  /** Inside its walls: across, and from its front back. */
  readonly inside: { readonly x: number; readonly y: number }
  /** The case, outside: across, and from its front face back. */
  readonly caseLength: number
  readonly caseDepth: number
  /** How far the drawer slides out: its whole inside. */
  readonly pull: number
  /** Each place: its page, and its middle from the middle of the drawer's inside. */
  readonly cells: readonly { readonly page: number; readonly x: number; readonly y: number }[]
}

const bounded = (value: number, least: number, most: number): number =>
  Math.max(least, Math.min(most, Math.round(Number.isFinite(value) ? value : least)))

export const drawerPlaces = (places: number): number => bounded(places, 1, DRAWER_PLACES_MOST)

// SHARED-PART DEBT (D-40): its rows, the last one centred, are laid as
// the box's and the tray's places lay theirs. Their one home is a
// centred-grid helper in the kit (asked of the kit's owner in W3-R09's
// integrator notes); when it lands, the three copies are deleted.
/** Lay `places` out `rows` deep, as many across as it takes up to `across`,
 *  the rest on later pages; each page's last row centred. */
export function drawerLayout(places: number, rows: number, across: number = DRAWER_ACROSS): DrawerLayout {
  const count = drawerPlaces(places)
  const deep = bounded(rows, 1, DRAWER_ROWS_MOST)
  const most = bounded(across, 1, DRAWER_COLUMNS_MOST)
  const columns = Math.max(1, Math.min(most, Math.ceil(count / deep)))
  const perPage = columns * Math.min(deep, Math.ceil(count / columns))
  const pageRows = perPage / columns
  const pages = Math.ceil(count / perPage)
  const cells: { page: number; x: number; y: number }[] = []
  for (let page = 0; page < pages; page++) {
    const onPage = Math.min(perPage, count - page * perPage)
    const used = Math.ceil(onPage / columns)
    for (let row = 0; row < used; row++) {
      const inRow = row < used - 1 ? columns : onPage - columns * (used - 1)
      for (let k = 0; k < inRow; k++) {
        cells.push({ page, x: (k - (inRow - 1) / 2) * DRAWER.cell, y: ((pageRows - 1) / 2 - row) * DRAWER.cell })
      }
    }
  }
  const inside = { x: columns * DRAWER.cell + 2 * DRAWER.margin, y: pageRows * DRAWER.cell + 2 * DRAWER.margin }
  const caseLength = inside.x + 2 * DRAWER.wall + 2 * DRAWER.case.side
  const caseDepth = inside.y + DRAWER.wall + DRAWER.case.slack + DRAWER.case.back
  return { columns, rows: pageRows, perPage, pages, inside, caseLength, caseDepth, pull: inside.y, cells }
}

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
 *  that no repeat is seen on a case's top (W3-R09 fix round: a picture every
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

// SHARED-PART DEBT (D-40): this slab maker is word for word the box's
// (box-shape.ts). An artifact may not import another, so its one home is
// the kit (kit/parts, asked of R02's owner in W3-R09's integrator notes);
// when it lands there, this copy and the box's are deleted.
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

/** The case, in its own frame: its two sides, its back and its top, its
 *  top's edges bevelled, and the moulded lip along its top's front edge.
 *  Open at its front, and at its foot, where the desk is. */
export function caseSlabs(layout: DrawerLayout): Slab[] {
  const a = layout.caseLength / 2, d = layout.caseDepth, s = DRAWER.case.side, top = DRAWER_CASE_TOP
  const { deep, over, rise, bevel } = DRAWER.lip
  return [
    { x0: -a, x1: -a + s, y0: 0, y1: d, z0: 0, z1: top, bevel: DRAWER.case.bevel },
    { x0: a - s, x1: a, y0: 0, y1: d, z0: 0, z1: top, bevel: DRAWER.case.bevel },
    { x0: -a + s, x1: a - s, y0: d - DRAWER.case.back, y1: d, z0: 0, z1: top },
    { x0: -a + s, x1: a - s, y0: 0, y1: d - DRAWER.case.back, z0: top - DRAWER.case.top, z1: top },
    { x0: -a - over / 2, x1: a + over / 2, y0: -over, y1: deep, z0: top - DRAWER.case.top, z1: top + rise, bevel },
  ]
}

/** The drawer, in the case's frame as it lies shut: its floor and walls (its
 *  wood), its lining, and its front, which reaches across the case's face. */
export function drawerSlabs(layout: DrawerLayout): { readonly body: readonly Slab[]; readonly lining: readonly Slab[]; readonly front: readonly Slab[] } {
  const w = DRAWER.wall, a = layout.inside.x / 2 + w, depth = layout.inside.y + w
  const body: Slab[] = [
    { x0: -a, x1: a, y0: 0, y1: depth, z0: 0, z1: DRAWER.floor },
    { x0: -a, x1: -a + w, y0: 0, y1: depth, z0: 0, z1: DRAWER_WALL_TOP },
    { x0: a - w, x1: a, y0: 0, y1: depth, z0: 0, z1: DRAWER_WALL_TOP },
    { x0: -a + w, x1: a - w, y0: depth - w, y1: depth, z0: 0, z1: DRAWER_WALL_TOP },
  ]
  const lining: Slab[] = [{ x0: -a + w, x1: a - w, y0: 0, y1: depth - w, z0: DRAWER.floor, z1: DRAWER_LINING_TOP }]
  const half = layout.caseLength / 2
  const front: Slab[] = [{ x0: -half, x1: half, y0: -DRAWER.front.thick, y1: 0, z0: 0, z1: DRAWER.front.tall, bevel: DRAWER.front.bevel }]
  return { body, lining, front }
}

/** The pull, in the case's frame as the drawer lies shut: a bar standing off
 *  the front on two posts, half way up it. */
export function pullSlabs(): Slab[] {
  const { wide, reach, bar, post } = DRAWER.pull
  const face = -DRAWER.front.thick, mid = DRAWER.front.tall / 2
  return [
    { x0: -wide / 2, x1: wide / 2, y0: face - reach, y1: face - reach + bar, z0: mid - bar / 2, z1: mid + bar / 2 },
    { x0: -wide / 2, x1: -wide / 2 + post, y0: face - reach + bar, y1: face, z0: mid - post / 2, z1: mid + post / 2 },
    { x0: wide / 2 - post, x1: wide / 2, y0: face - reach + bar, y1: face, z0: mid - post / 2, z1: mid + post / 2 },
  ]
}

/** How wide the case's top is between its sides, less a centimetre each side. */
const topRoom = (layout: DrawerLayout): number => layout.caseLength - 2 * DRAWER.case.side - 2

/** The page tabs on the case's top, behind its lip, one a page in a row
 *  across its middle, left to right: none where it has one page. Each as
 *  wide as the most it may be, or narrower where the case is too narrow for
 *  so many. */
export function tabSlabs(layout: DrawerLayout): Slab[] {
  if (layout.pages < 2) return []
  const { deep, apart, rise, bevel, from } = DRAWER.tab
  const wide = Math.min(DRAWER.tab.wide, (topRoom(layout) - (layout.pages - 1) * apart) / layout.pages)
  const row = layout.pages * wide + (layout.pages - 1) * apart
  return Array.from({ length: layout.pages }, (_, page) => {
    const x0 = -row / 2 + page * (wide + apart)
    return { x0, x1: x0 + wide, y0: from, y1: from + deep, z0: DRAWER_CASE_TOP, z1: DRAWER_CASE_TOP + rise, bevel }
  })
}

/** The label's frame on the case's top, behind its page tabs (or behind its
 *  lip, where it has none): four brass edges round a card. Its card's
 *  middle and size, for the picture laid in it. */
export function frameSlabs(layout: DrawerLayout): { readonly edges: Slab[]; readonly card: { readonly x: number; readonly y: number; readonly wide: number; readonly tall: number } } {
  const { tall, rim, rise } = DRAWER.frame
  const from = layout.pages > 1 ? DRAWER.tab.from + DRAWER.tab.deep + DRAWER.tab.after : DRAWER.tab.from
  const wide = Math.min(DRAWER.frame.wide, topRoom(layout))
  const y0 = from, y1 = from + tall, x = wide / 2, z0 = DRAWER_CASE_TOP, z1 = DRAWER_CASE_TOP + rise
  return {
    edges: [
      { x0: -x, x1: x, y0, y1: y0 + rim, z0, z1 },
      { x0: -x, x1: x, y0: y1 - rim, y1, z0, z1 },
      { x0: -x, x1: -x + rim, y0: y0 + rim, y1: y1 - rim, z0, z1 },
      { x0: x - rim, x1: x, y0: y0 + rim, y1: y1 - rim, z0, z1 },
    ],
    card: { x: 0, y: (y0 + y1) / 2, wide: wide - 2 * rim, tall: tall - 2 * rim },
  }
}
