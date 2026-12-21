// revolucionstyle.com/decor/settings/humidor-room/humidor-scenery.ts
//
// WHAT THE HUMIDOR ROOM DRAWS OF ITSELF (CT1 `DecorScenery`): the walk-in's
// cedar boards, the tasting table, and the cedar cabinet. Furniture only. It
// holds nothing, knows no artifact and draws none: what stands in the
// cabinet stands there by the room's anchors (humidor-room.ts), each
// artifact drawn by its own code (D-38, D-40).
//
// THE ROOM IS LINED IN SPANISH CEDAR, AT EVERY SIZE OF THE WINDOW. Under
// everything lie the walk-in's boards, tongue and groove, running up the
// screen, each board its own shade of light cedar with its grain along it
// and a groove between it and the next. They reach far past every edge the
// camera can see, so a phone, a tablet and a wide screen all stand in the
// same room (the daylight desk stands in a cream page; this room never does).
//
// THE TASTING TABLE is pale cedar, its top laid in wide boards, framed in a
// band of the cabinet's warmer cedar with square, grained edges. It covers
// every place the composition lays a thing on, and every view a narrow
// screen has of the room (the narrow plan lays the page on it), so the
// middle stays as light as paper wants (V1) and the words over it keep the
// contrast they were measured at: the top is the look's pale wood brought
// toward the plate, never darker than the sheet's floor where words fall.
//
// THE CABINET runs along the table's front: Spanish cedar, square boards
// with their grain along them, a wide bay in its middle where a drawer
// stands (the room's place for its drawer, humidor-room.ts `holds`), and
// pigeonholes either side, two rows of two, where what no holder takes
// waits (the shelf). Each hole is a recess: its back lies in the shade of
// the boards round it, darkest under the top and the left, where the key
// from the upper left cannot reach (one soft shade per hole, its edges
// hidden behind the boards, never a stripe). The boards stand a little off
// the cabinet's back so no shade ever passes through one.
//
// SHADOWS ARE SOFT AND BROWN, AND COVER WHAT THEY ARE UNDER. The table and
// the cabinet each throw one shadow on the boards (`furnitureShadow`): the
// whole footprint at full strength, so no end of it is ever short of the
// piece, and a soft edge a hand's width wide round it, thrown the way this
// room's key throws every shadow (look/light.ts `LightRig.fall`), in the
// look's shadow colour, under the look's strongest.
//
// MADE OF THE LOOK'S OWN WOOD. The pictures are the materials kit's wood
// (look/materials.ts `paintMaterialMaps`, `makeMaterial`) laid into boards
// and mixed only with the look's own colours (`MATERIAL_TINT.wood`, the
// plate, the shadow) by its helpers; no colour is written here.
//
// BEHIND WHAT STANDS. An artifact's room is centred on where it stands
// (CT1 `extent`), so the back of a thing reaches some centimetres behind the
// plane its anchor is on. The furniture lies further back than any of that,
// each piece drawn as large as perspective makes a thing that far back look
// smaller, about the camera's foot, every step: so the table lies under the
// things on it, each hole is where the shelf anchor stands its thing, and
// the boards' grooves keep their pitch whatever the camera is fitted to.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorContext, DecorPoint, DecorScenery, DecorSettingRecord } from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import { flatQuad } from '../../kit/parts/flat-quad.js'
import { MAP_DATA, MATERIAL_TINT, lookWith, mix, toNumber, type Look } from '../../look/journal-look.js'
import { SHADOW_MASK_SIZE, SHADOW_STRONGEST, lightRig, paintShadowMask, type LightRig } from '../../look/light.js'
import { makeMaterial, mapBytes, paintMaterialMaps, type MadeMaterial } from '../../look/materials.js'
import { WORLD_PER_METRE } from '../../stage/stage-room.js'

type Pixi3D = typeof import('@pixi/3d')

// ── the plans, in metres from the middle of the room ─────────────────

/** The walk-in's boards: how far behind the anchors' plane they lie, how
 *  far each way they reach, and how wide one board is. */
export interface FloorPlan {
  readonly deep: number
  readonly reach: number
  readonly board: number
}

/** The tasting table: where its top reaches, how thick it is, the band of
 *  cedar round it, and how far behind the anchors' plane its top lies. */
export interface TablePlan {
  readonly x0: number; readonly x1: number
  readonly y0: number; readonly y1: number
  readonly thick: number
  readonly frame: number
  readonly deep: number
}

/** The cabinet: where it reaches, the inside width of its middle bay, how
 *  thick its boards are, how far they stand out from its back, how far
 *  behind the anchors' plane its back lies, and how much of a hole each
 *  way is left clear round what stands in it. */
export interface CabinetPlan {
  readonly x0: number; readonly x1: number
  readonly y0: number; readonly y1: number
  readonly bay: number
  readonly board: number
  readonly depth: number
  readonly deep: number
  readonly clear: number
}

/** The boards under everything: well behind every foot, reaching past
 *  every edge the camera sees at any size, a board a hand wide. */
export const HUMIDOR_FLOOR: FloorPlan = Object.freeze({ deep: 0.2, reach: 4, board: 0.09 })

/** The table under the composition: wider than the holders reach, from
 *  under the seals' row to past the header's line, so the header, the
 *  cigar and its plume, the sheet, the holders, the pen and the stamp all
 *  lie on it, and a narrow screen sees nothing but its top. */
export const HUMIDOR_TABLE: TablePlan = Object.freeze({ x0: -0.53, x1: 0.53, y0: -0.265, y1: 0.3, thick: 0.03, frame: 0.02, deep: 0.09 })

/** The cabinet along the table's front: as wide as the holders on the
 *  table reach, its bay wide and tall enough for the drawer shut (its case
 *  about 21.5 by 16 cm, drawn at the holders' room), its pigeonholes two
 *  rows of two either side. Low enough that a seal in the box on the table
 *  is still a finger's reach across at 1440 by 900 (the spec measures it). */
export const HUMIDOR_CABINET: CabinetPlan = Object.freeze({
  x0: -0.47, x1: 0.47, y0: -0.468, y1: -0.27, bay: 0.24, board: 0.016, depth: 0.035, deep: 0.08, clear: 0.008,
})

/** One opening of the cabinet, in metres. */
export interface Opening { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }

/** The cabinet's openings as the anchors use them: the bay's middle (the
 *  drawer's place), the pigeonholes' middles in the order they fill (the
 *  two beside the bay first, the lower before the upper, then the outer
 *  two), the room a thing has in a pigeonhole, and every opening. */
export interface CabinetHoles {
  readonly bay: Opening
  readonly bayAt: DecorPoint
  readonly places: readonly DecorPoint[]
  readonly room: { readonly x: number; readonly y: number }
  /** The pigeonholes, in the order they fill. */
  readonly holes: readonly Opening[]
}

/** How wide a pigeonhole is, and how tall. */
const holeSize = (plan: CabinetPlan): { wide: number; tall: number; inside: number } => {
  const inside = plan.y1 - plan.y0 - 2 * plan.board
  return {
    wide: (plan.x1 - plan.x0 - plan.bay - 6 * plan.board) / 4,
    tall: (inside - plan.board) / 2,
    inside,
  }
}

/** Where each column of the cabinet starts, left to right: two columns of
 *  pigeonholes, the bay, two more. */
const columnsOf = (plan: CabinetPlan): { x0: number; x1: number }[] => {
  const { wide } = holeSize(plan)
  const widths = [wide, wide, plan.bay, wide, wide]
  const out: { x0: number; x1: number }[] = []
  let x = plan.x0 + plan.board
  for (const width of widths) { out.push({ x0: x, x1: x + width }); x += width + plan.board }
  return out
}

export function cabinetHoles(plan: CabinetPlan): CabinetHoles {
  const { wide, tall } = holeSize(plan)
  const columns = columnsOf(plan)
  const bottom = plan.y0 + plan.board
  const lower = { y0: bottom, y1: bottom + tall }
  const upper = { y0: bottom + tall + plan.board, y1: bottom + 2 * tall + plan.board }
  // Beside the bay first (left, then right), lower before upper; then the outer two.
  const order: [number, typeof lower][] = [[1, lower], [3, lower], [1, upper], [3, upper], [0, lower], [4, lower], [0, upper], [4, upper]]
  const holes = order.map(([column, row]) => Object.freeze({ x0: columns[column]!.x0, x1: columns[column]!.x1, y0: row.y0, y1: row.y1 }))
  const bay = Object.freeze({ x0: columns[2]!.x0, x1: columns[2]!.x1, y0: bottom, y1: plan.y1 - plan.board })
  const middle = (o: Opening): DecorPoint => Object.freeze({ x: (o.x0 + o.x1) / 2, y: (o.y0 + o.y1) / 2, z: 0 })
  return Object.freeze({
    bay,
    bayAt: middle(bay),
    places: Object.freeze(holes.map(middle)),
    room: Object.freeze({ x: wide - 2 * plan.clear, y: tall - 2 * plan.clear }),
    holes: Object.freeze(holes),
  })
}

/** One board of the furniture, in metres: its middle, its length, how
 *  thick it is across the room (y) and how deep (z). A board that runs up
 *  the room (`upright`) is laid along x and turned, so its grain runs its
 *  length. */
export interface FurniturePiece {
  readonly of: 'table' | 'cabinet'
  readonly kind: 'frame' | 'back' | 'board'
  readonly x: number; readonly y: number; readonly z: number
  readonly long: number; readonly across: number; readonly tall: number
  readonly upright: boolean
}

/** How far the table's frame stands proud of its top. */
const FRAME_PROUD = 0.002

/** The table's frame: four square boards of cedar round its top, the long
 *  ones the whole width, the short ones between them. */
export function tablePieces(plan: TablePlan): FurniturePiece[] {
  const f = plan.frame
  const wide = plan.x1 - plan.x0, tall = plan.y1 - plan.y0
  const x = (plan.x0 + plan.x1) / 2, y = (plan.y0 + plan.y1) / 2
  const z = -plan.deep + FRAME_PROUD - plan.thick / 2
  return [
    { of: 'table', kind: 'frame', x, y: plan.y1 - f / 2, z, long: wide, across: f, tall: plan.thick, upright: false },
    { of: 'table', kind: 'frame', x, y: plan.y0 + f / 2, z, long: wide, across: f, tall: plan.thick, upright: false },
    { of: 'table', kind: 'frame', x: plan.x0 + f / 2, y, z, long: tall - 2 * f, across: f, tall: plan.thick, upright: true },
    { of: 'table', kind: 'frame', x: plan.x1 - f / 2, y, z, long: tall - 2 * f, across: f, tall: plan.thick, upright: true },
  ]
}

/** The table's top, inside its frame and a little under it, so no seam shows. */
export function tableTop(plan: TablePlan): { x: number; y: number; z: number; wide: number; tall: number } {
  const under = plan.frame / 2
  return {
    x: (plan.x0 + plan.x1) / 2, y: (plan.y0 + plan.y1) / 2, z: -plan.deep,
    wide: plan.x1 - plan.x0 - 2 * plan.frame + 2 * under, tall: plan.y1 - plan.y0 - 2 * plan.frame + 2 * under,
  }
}

/** How thick the cabinet's back is. */
const BACK_THICK = 0.006
/** How far in front of the cabinet's back every board starts, in metres:
 *  the holes' shade lies in the gap, on the back, and never passes through
 *  a board (where a flat thing passes through a board's side, the line
 *  they meet on is drawn in no fixed order). The gap is behind the boards. */
export const BOARD_OFF_BACK = 0.012
/** How far in front of the back each hole's shade lies. */
export const SHADE_OFF_BACK = 0.003
/** How far each hole's shade reaches in under the boards round it, as a
 *  part of a board: its edge is behind a board, never in the hole. */
const SHADE_UNDER = 0.6

/** The cabinet: its back, then every board, square, its grain along it:
 *  the bottom and the top the whole width, the sides between them, the
 *  four dividers the inside height, and a shelf across each pigeonhole
 *  column. No two boards overlap, so no two faces lie at one depth. */
export function cabinetPieces(plan: CabinetPlan): FurniturePiece[] {
  const { tall, inside } = holeSize(plan)
  const b = plan.board
  const boardTall = plan.depth - BOARD_OFF_BACK
  const z = -plan.deep + BOARD_OFF_BACK + boardTall / 2
  const pieces: FurniturePiece[] = [{
    of: 'cabinet', kind: 'back', x: (plan.x0 + plan.x1) / 2, y: (plan.y0 + plan.y1) / 2, z: -plan.deep - BACK_THICK / 2,
    long: plan.x1 - plan.x0, across: plan.y1 - plan.y0, tall: BACK_THICK, upright: false,
  }]
  const board = (x: number, y: number, long: number, upright: boolean): void => {
    pieces.push({ of: 'cabinet', kind: 'board', x, y, z, long, across: b, tall: boardTall, upright })
  }
  const width = plan.x1 - plan.x0, middleY = (plan.y0 + plan.y1) / 2
  board((plan.x0 + plan.x1) / 2, plan.y0 + b / 2, width, false)
  board((plan.x0 + plan.x1) / 2, plan.y1 - b / 2, width, false)
  board(plan.x0 + b / 2, middleY, inside, true)
  board(plan.x1 - b / 2, middleY, inside, true)
  const columns = columnsOf(plan)
  for (let column = 1; column < columns.length; column++) board(columns[column]!.x0 - b / 2, middleY, inside, true)
  const shelfY = plan.y0 + b + tall + b / 2
  for (const column of [0, 1, 3, 4]) board((columns[column]!.x0 + columns[column]!.x1) / 2, shelfY, columns[column]!.x1 - columns[column]!.x0, false)
  return pieces
}

/** Each opening's shade on the cabinet's back: over the opening and a
 *  little under the boards round it, a hair in front of the back. */
export function cabinetShades(plan: CabinetPlan): { x: number; y: number; z: number; wide: number; tall: number }[] {
  const holes = cabinetHoles(plan)
  const under = SHADE_UNDER * plan.board
  return [...holes.holes, holes.bay].map(o => ({
    x: (o.x0 + o.x1) / 2, y: (o.y0 + o.y1) / 2, z: -plan.deep + SHADE_OFF_BACK,
    wide: o.x1 - o.x0 + 2 * under, tall: o.y1 - o.y0 + 2 * under,
  }))
}

/** The furniture's reach in the room, in metres: the table and the cabinet. */
export function furnitureReach(plan: Pick<HumidorSceneryPlan, 'table' | 'cabinet'>): Opening {
  return {
    x0: Math.min(plan.table.x0, plan.cabinet.x0), x1: Math.max(plan.table.x1, plan.cabinet.x1),
    y0: Math.min(plan.table.y0, plan.cabinet.y0), y1: Math.max(plan.table.y1, plan.cabinet.y1),
  }
}

// ── the pictures, as numbers ─────────────────────────────────────────

/** Which of the look's woods each is made of (`MATERIAL_TINT.wood`): the
 *  table's top and the walk-in's boards pale, the cabinet and the table's
 *  frame the warm brown of Spanish cedar. */
export const TABLE_WOOD = 'pale'
export const CABINET_WOOD = 'honey'

/** How a surface of boards is painted (`paintBoards`): how many boards one
 *  picture holds; how far each board is mixed toward its own shade of
 *  cedar (`toward`, in turn, the warm cedar), and the whole lifted toward
 *  the plate (`lift`); how strong the grain reads against the board's own
 *  colour (`grain`, 1 the kit's wood as painted); how many of the wood's
 *  pictures one board runs across (`rings`: more, finer rings); and the
 *  groove between two boards, its width as a part of a board and how far it
 *  is mixed toward the look's shadow at its bottom. */
export interface BoardsRecipe {
  readonly boards: number
  readonly toward: readonly number[]
  readonly lift: number
  readonly grain: number
  readonly rings: number
  readonly groove: { readonly width: number; readonly deep: number }
}

/** The walk-in's boards: light cedar, each board its own shade a little
 *  toward the warm, tongue and groove with a clear groove between. Light
 *  enough that a wide screen, where they fill the sides, keeps its middle
 *  light (V1). */
export const FLOOR_RECIPE: BoardsRecipe = Object.freeze({
  boards: 4, toward: Object.freeze([0, 0.12, 0.05, 0.17]), lift: 0.42, grain: 0.6, rings: 1.4,
  groove: Object.freeze({ width: 0.03, deep: 0.42 }),
})
/** The table's top: pale cedar brought most of the way to the plate, as
 *  light as the page's ground where the plume and the header cross it (V7,
 *  V2), its grain painted clear (there is no relief: it is all the wood a
 *  narrow screen sees), its boards butted with a hairline. */
export const TABLE_RECIPE: BoardsRecipe = Object.freeze({
  boards: 3, toward: Object.freeze([0, 0.07, 0.03]), lift: 0.84, grain: 0.9, rings: 1.6,
  groove: Object.freeze({ width: 0.012, deep: 0.24 }),
})
/** How wide a board of the table's top is, in metres: wide enough that no groove
 *  crosses the band the header and its plume stand in on a narrow screen,
 *  where a dark line under the smoke hides it (V7, measured: a groove there
 *  took the plume under 0.04 at 768 by 1024). */
const TABLE_BOARD = 0.18
/** How far one picture runs along the grain, in metres. */
const PICTURE_ALONG = 0.9
/** How large each picture is painted, a side. */
export const HUMIDOR_PICTURE_SIZE = 256
/** How the oiled cedar takes the lamps: a soft, broad sheen. */
const SHEEN = Object.freeze({ shininess: 12, strength: 0.06 })

/** How far the cabinet's wood repeats on its back, and on a board: the
 *  rings a couple of centimetres apart, long enough along that no repeat is
 *  seen (W3-R09's measure for a fine straight-grained cabinet wood). */
export const GRAIN = Object.freeze({ along: 0.18, across: 0.02 })
/** How many times a picture repeats across a face this wide and this tall,
 *  its grain along its width. */
export const grainRepeat = (wide: number, tall: number): [number, number] =>
  [Math.max(1, Math.round(wide / GRAIN.along)), Math.max(1, Math.round(tall / GRAIN.across))]
/** A board's face is about as long as a pigeonhole is wide and no taller
 *  than a ring: the picture repeats this often across one. */
const BOARD_REPEAT: readonly [number, number] = [2, 1]

/** The seeds the woods are painted with: the same room each time. */
const FLOOR_SEED = 61
const TABLE_SEED = 23
const CABINET_SEED = 41

type Rgb = [number, number, number]
const rgbOf = (hex: string): Rgb => {
  const n = toNumber(hex)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t)
const smooth = (from: number, to: number, t: number): number => {
  const k = clamp01((t - from) / (to - from))
  return k * k * (3 - 2 * k)
}
/** A seeded run of numbers from 0 to 1: the same picture for the same seed. */
function seeded(seed: number): () => number {
  let s = (seed >>> 0) || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A picture as numbers: its colour (sRGB, opaque). */
export interface BoardsPicture {
  readonly size: number
  readonly albedo: Uint8Array
}

/**
 * Boards laid side by side, their grain along them: the materials kit's
 * wood in the pale cedar, each board cut from a different part of it and
 * across more or fewer of its rings (`rings`), its grain softened toward the
 * board's own colour (`grain`), mixed toward the warm cedar by its own
 * measure (`toward`) and the whole lifted toward the plate (`lift`); and a
 * groove between each board and the next, sunk and in the look's shadow at
 * its bottom. Every colour is the look's. The picture tiles both ways, as
 * the wood does.
 */
export function paintBoards(recipe: BoardsRecipe, look: Look, seed: number, size = HUMIDOR_PICTURE_SIZE): BoardsPicture {
  const wood = paintMaterialMaps('wood', { tint: TABLE_WOOD, size, seed })!
  const n = wood.size
  const { boards } = recipe
  const random = seeded(seed)
  const shift = Array.from({ length: boards }, () => [Math.floor(random() * n), Math.floor(random() * n)] as const)
  // The wood's own mean colour: the grain is softened toward it.
  const mean: Rgb = [0, 0, 0]
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) mean[c] += wood.albedo[i * 4 + c]! / (n * n)
  const warm = rgbOf(MATERIAL_TINT.wood.honey), plate = rgbOf(look.plate), groove = rgbOf(look.shadow)
  const grain = clamp01(recipe.grain), lift = clamp01(recipe.lift)
  const albedo = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    const across = ((y + 0.5) / n) * boards
    const board = Math.min(boards - 1, Math.floor(across)), within = across - board
    const edge = Math.min(within, 1 - within)
    const sunk = 1 - smooth(recipe.groove.width * 0.35, recipe.groove.width, edge)
    const [dx, dy] = shift[board]!
    const toward = clamp01(recipe.toward[board % recipe.toward.length] ?? 0)
    // Across the board, `rings` of the wood's pictures (it tiles, so any number does).
    const sy = Math.floor(dy + within * n * recipe.rings) % n
    for (let x = 0; x < n; x++) {
      const from = sy * n + ((x + dx) % n)
      const at = (y * n + x) * 4
      for (let c = 0; c < 3; c++) {
        let v = mean[c]! + (wood.albedo[from * 4 + c]! - mean[c]!) * grain
        v += (warm[c]! - v) * toward
        v += (plate[c]! - v) * lift
        albedo[at + c] = Math.round(v + (groove[c]! - v) * sunk * recipe.groove.deep)
      }
      albedo[at + 3] = 255
    }
  }
  return { size: n, albedo }
}

/** The walk-in's boards. */
export const paintFloor = (look: Look): BoardsPicture => paintBoards(FLOOR_RECIPE, look, FLOOR_SEED)

/** The table's top. */
export const paintTableTop = (look: Look): BoardsPicture => paintBoards(TABLE_RECIPE, look, TABLE_SEED)

/**
 * A hole's shade, as a mask: the back of a recess lit from the upper left,
 * darkest under the board above and the one on the left (where the key is
 * stopped), lighter toward the lower right, and never nothing (a recess is
 * always a little in shade). White where it covers, a tint that changes
 * nothing; how strong is its alpha. Its outer `under` each way lies behind
 * the boards. Numbers, not colour.
 */
export function paintRecessMask(size: number, under: { readonly x: number; readonly y: number }): Uint8Array {
  const out = new Uint8Array(size * size * 4)
  const full = toNumber(MAP_DATA.full)
  const r = (full >> 16) & 255, g = (full >> 8) & 255, b = full & 255
  const ux = clamp01(under.x), uy = clamp01(under.y)
  for (let y = 0; y < size; y++) {
    // From the opening's top (0) to its bottom (1), the part under the boards outside.
    const v = (((y + 0.5) / size) - uy) / Math.max(1e-6, 1 - 2 * uy)
    for (let x = 0; x < size; x++) {
      const u = (((x + 0.5) / size) - ux) / Math.max(1e-6, 1 - 2 * ux)
      const fromTop = 1 - smooth(0, 0.42, v), fromLeft = 1 - smooth(0, 0.3, u)
      const level = RECESS.ambient + (1 - RECESS.ambient) * Math.max(fromTop, fromLeft * 0.8)
      const at = (y * size + x) * 4
      out[at] = r; out[at + 1] = g; out[at + 2] = b
      out[at + 3] = Math.round(clamp01(level) * 255)
    }
  }
  return out
}

/** A hole's shade: how much of it is always there, and how strong at its
 *  darkest (no stronger than the strongest shadow the look paints). */
export const RECESS = Object.freeze({ ambient: 0.35, alpha: SHADOW_STRONGEST * 0.8 })

/**
 * The shadow a piece of furniture throws on the walk-in's boards: its whole
 * footprint at full strength (the solid middle under all of it, never
 * short of an end), a soft edge a few centimetres wide round it, thrown
 * the way the room's key throws everything (`LightRig.fall`) by how far the
 * piece stands off the boards. Its strength is under the look's strongest
 * (`SHADOW_STRONGEST`): the boards' own sky fills it. The kit's contact
 * shadow (`makeContactShadow`) softens in proportion to what it lies under,
 * which under a table a metre wide is a shade over the whole floor; this
 * keeps the edge a hand's width whatever the size, as the terrace's table
 * shadow does (settings/terrace/terrace-scenery.ts).
 */
export const FURNITURE_SHADOW = Object.freeze({ soft: 0.045, alpha: SHADOW_STRONGEST * 0.6 })

/** A furniture shadow's quad, in metres: as large as the footprint and its
 *  soft edge each way, moved where the key throws it, and the share of it
 *  that is full strength. */
export function furnitureShadow(rig: Pick<LightRig, 'fall'>, wide: number, tall: number, lift: number): { x: number; y: number; wide: number; tall: number; plateau: { x: number; y: number } } {
  const soft = FURNITURE_SHADOW.soft
  const fall = rig.fall(lift)
  const outWide = wide + 2 * soft, outTall = tall + 2 * soft
  return { x: fall.x, y: fall.y, wide: outWide, tall: outTall, plateau: { x: wide / outWide, y: tall / outTall } }
}

/** Pictures painted once for a look and kept: a picture is a pure function
 *  of the look, and a still makes a room of its own and asks again. */
interface Painted { readonly size: number; readonly albedo: Uint8Array }
const paintedFor = new Map<string, Painted>()
function painted(kind: 'floor' | 'table', look: Look): Painted {
  const key = `${kind}:${look.plate}:${look.shadow}`
  const kept = paintedFor.get(key)
  if (kept) return kept
  const picture = kind === 'floor' ? paintFloor(look) : paintTableTop(look)
  const made: Painted = Object.freeze({ size: picture.size, albedo: picture.albedo })
  paintedFor.set(key, made)
  return made
}

// ── made ──────────────────────────────────────────────────────────────

export interface HumidorSceneryPlan {
  readonly floor: FloorPlan
  readonly table: TablePlan
  readonly cabinet: CabinetPlan
  /** The room it stands in: its light throws the shadows, its look colours them. */
  readonly room: DecorSettingRecord
}

/** The furniture, made: a scenery, what it holds in memory (its pictures
 *  and its shadows' masks), and how many triangles it draws. */
export type HumidorScenery = DecorScenery & { readonly textureBytes: number; readonly triangles: number }

/** A picture as a texture: repeating, or (a mask) not. */
function pictureTexture(pixi: DecorContext['pixi'], bytes: Uint8Array, size: number, repeat: boolean): Texture {
  return new pixi.Texture({
    source: new pixi.BufferImageSource({
      resource: bytes, width: size, height: size, format: 'rgba8unorm',
      autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear',
      addressMode: repeat ? 'repeat' : 'clamp-to-edge',
    }),
  })
}

export function makeHumidorScenery(context: DecorContext, plan: HumidorSceneryPlan): HumidorScenery {
  const { pixi, p3d } = context
  const u = WORLD_PER_METRE
  const look = lookWith(plan.room.look)
  const node = new p3d.Container3D()
  node.label = 'humidor-room:furniture'
  node.eventMode = 'none'
  // Not drawn until a step has a camera to stand it by.
  node.visible = false
  /** Each part is drawn at the size the plane of the anchors would show
   *  it: its own group, scaled about the camera's foot. */
  const group = (label: string): P.Container3D => {
    const one = new p3d.Container3D()
    one.label = `humidor-room:${label}`
    one.eventMode = 'none'
    node.addChild(one)
    return one
  }
  // Nearest first: what stands in front hides what lies behind it before it
  // is coloured, so the boards are drawn only where they are seen.
  const cabinet = group('cabinet'), table = group('table'), floor = group('floor')
  const owned = new Owned()
  const made: MadeMaterial[] = []
  let textureBytes = 0
  let triangles = 0
  let gone = false
  const dispose = (): void => {
    if (gone) return
    gone = true
    try { owned.release(node) } catch { /* already gone */ }
    for (const material of made.splice(0)) { try { material.destroy() } catch { /* already gone */ } }
  }

  const mesh = (geometry: P.Geometry3D, material: P.BaseMaterial3D, parent: P.Container3D, label: string): P.Mesh3D => {
    const one = new p3d.Mesh3D({ geometry, material, parent, castShadow: false, receiveShadow: false })
    one.eventMode = 'none'
    one.label = `humidor-room:${label}`
    return one
  }
  /** A flat picture facing the viewer, `wide` by `tall` metres, repeated
   *  `repeat` times each way, under the room's lamps with a soft sheen. Its
   *  grooves and grain are painted, never a relief: these surfaces fill the
   *  screen, and a normal map on each cost a slow device a frame in two. */
  const surface = (picture: Painted, wide: number, tall: number, repeat: readonly [number, number], parent: P.Container3D, label: string): P.Mesh3D => {
    const albedo = owned.texture(pictureTexture(pixi, picture.albedo, picture.size, true))
    textureBytes += mapBytes(picture.size)
    const material = owned.thing(new p3d.PhongMaterial({
      baseColor: toNumber(MAP_DATA.full), baseColorTexture: albedo,
      uvTransform: new pixi.Matrix().scale(repeat[0], repeat[1]),
      specularColor: toNumber(MAP_DATA.full), shininess: SHEEN.shininess, specularStrength: SHEEN.strength,
    }))
    triangles += 2
    return mesh(owned.thing(new p3d.Geometry3D(flatQuad(wide * u, tall * u))), material, parent, label)
  }
  const wood = (tint: string, seed: number, repeat: readonly [number, number]): MadeMaterial => {
    const one = makeMaterial(context, 'wood', { tint, seed, repeat, plain: true })
    made.push(one)
    textureBytes += one.textureBytes
    return one
  }
  /** A piece's shadow on the boards (`furnitureShadow`): its own soft mask,
   *  in the look's shadow colour, unlit. */
  const rest = (rig: LightRig, parent: P.Container3D, at: { x: number; y: number; z: number }, wide: number, tall: number, lift: number, label: string): void => {
    const one = furnitureShadow(rig, wide, tall, lift)
    const size = SHADOW_MASK_SIZE.high
    const mask = owned.texture(pictureTexture(pixi, paintShadowMask(size, one.plateau, false), size, false))
    textureBytes += mapBytes(size)
    const material = owned.thing(new p3d.FlatMaterial({ baseColor: toNumber(look.shadow), baseColorTexture: mask, alphaMode: 'blend', alpha: FURNITURE_SHADOW.alpha, fog: false }))
    const quad = mesh(owned.thing(new p3d.Geometry3D(flatQuad(one.wide * u, one.tall * u))), material, parent, `${label}:shadow`)
    quad.position.set((at.x + one.x) * u, (at.y + one.y) * u, at.z * u)
    triangles += 2
  }

  try {
    const rig = lightRig(plan.room, look)
    const f = plan.floor, t = plan.table, c = plan.cabinet

    // The walk-in's boards, running up the screen, far past every edge.
    const boardsAcross = f.reach / (FLOOR_RECIPE.boards * f.board)
    const boards = surface(painted('floor', look), f.reach, f.reach, [f.reach / PICTURE_ALONG, boardsAcross], floor, 'floor')
    boards.position.set(0, ((t.y1 + c.y0) / 2) * u, -f.deep * u)
    boards.rotation.z = Math.PI / 2

    // The table and the cabinet rest on them, each its shadow under it.
    const onFloor = -f.deep + 0.001
    rest(rig, floor, { x: (t.x0 + t.x1) / 2, y: (t.y0 + t.y1) / 2, z: onFloor }, t.x1 - t.x0, t.y1 - t.y0, f.deep - t.deep, 'table')
    rest(rig, floor, { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2, z: onFloor + 0.001 }, c.x1 - c.x0, c.y1 - c.y0, f.deep - c.deep, 'cabinet')

    // The table's top, laid in boards along its length, and its frame.
    const top = tableTop(t)
    const laid = surface(painted('table', look), top.wide, top.tall, [top.wide / PICTURE_ALONG, top.tall / (TABLE_RECIPE.boards * TABLE_BOARD)], table, 'table:top')
    laid.position.set(top.x * u, top.y * u, top.z * u)
    const cedar = wood(CABINET_WOOD, CABINET_SEED, BOARD_REPEAT)
    const back = wood(CABINET_WOOD, CABINET_SEED + 1, grainRepeat(c.x1 - c.x0, c.y1 - c.y0))

    // Each hole's shade on the cabinet's back: one mask for them all.
    const shades = cabinetShades(c)
    const maskSize = SHADOW_MASK_SIZE.high
    const first = shades[0]!
    const mask = owned.texture(pictureTexture(pixi, paintRecessMask(maskSize, { x: (SHADE_UNDER * c.board) / first.wide, y: (SHADE_UNDER * c.board) / first.tall }), maskSize, false))
    textureBytes += mapBytes(maskSize)
    const shade = owned.thing(new p3d.FlatMaterial({ baseColor: toNumber(look.shadow), baseColorTexture: mask, alphaMode: 'blend', alpha: RECESS.alpha, fog: false }))
    shades.forEach((one, index) => {
      const quad = mesh(owned.thing(new p3d.Geometry3D(flatQuad(one.wide * u, one.tall * u))), shade, cabinet, `cabinet:shade:${index}`)
      quad.position.set(one.x * u, one.y * u, one.z * u)
      triangles += 2
    })

    for (const piece of [...tablePieces(t), ...cabinetPieces(c)]) {
      const material = piece.kind === 'back' ? back : cedar
      const geometry = owned.thing(new p3d.CubeGeometry({ width: piece.long * u, height: piece.across * u, depth: piece.tall * u }))
      triangles += 12
      const one = mesh(geometry, material.material, piece.of === 'table' ? table : cabinet, `${piece.of}:${piece.kind}`)
      one.position.set(piece.x * u, piece.y * u, piece.z * u)
      // A board laid along x is stood up when it runs up the room.
      if (piece.upright) one.rotation.z = Math.PI / 2
    }
  } catch (error) {
    dispose()
    throw error
  }

  return {
    node,
    textureBytes,
    triangles,
    update(): void {
      if (gone) return
      const camera = cameraOf(node, p3d)
      node.visible = !!camera
      if (!camera) return
      standAt(floor, camera, plan.floor.deep * u)
      standAt(table, camera, plan.table.deep * u)
      standAt(cabinet, camera, (plan.cabinet.deep - plan.cabinet.depth) * u)
    },
    dispose,
  }
}

/** The camera of the room a node hangs in. */
function cameraOf(node: P.Container3D, p3d: Pixi3D): P.Container3D | null {
  let root = node.parent as P.Container3D | null
  while (root?.parent) root = root.parent as P.Container3D
  if (!root || !p3d.Camera3D) return null
  return (root.children.find(child => child instanceof p3d.Camera3D) as P.Container3D | undefined) ?? null
}

/** Draw a group `deep` behind the anchors' plane as large as perspective
 *  makes it look smaller, about the camera's foot, so a point of its plan
 *  falls where the same point of the anchors' plane falls. */
function standAt(group: P.Container3D, camera: P.Container3D, deep: number): void {
  const away = camera.position.z
  const k = away > 0 ? (away + deep) / away : 1
  group.scale.set(k, k, 1)
  group.position.set(camera.position.x * (1 - k), camera.position.y * (1 - k), 0)
}
