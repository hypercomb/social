// revolucionstyle.com/decor/settings/humidor-room/humidor-room.ts
//
// THE HUMIDOR ROOM (W3-03, plan 9.4): a walk-in humidor in warm light. The
// room is lined in light Spanish cedar, boards running up the screen at
// every size of the window; the journal lies on a pale cedar tasting table;
// a cedar cabinet runs along the table's front, a drawer in its middle bay
// and pigeonholes either side. It is a whole setting by the contract (CT1,
// kit/decor.ts `DecorSetting`): its light, its ground, its exposure, an
// anchor for every role and for the shelf, its look, its traits, the word
// and the name it is chosen by, and what it draws of itself (the boards,
// the table and the cabinet, humidor-scenery.ts).
//
// LIGHT, NOT DIM (art direction 1). A humidor is lit warm, never dark: the
// key is the look's window from where every key comes from (`KEY_FROM`), so
// the shadows the artifacts paint for themselves fall the way this room's
// light falls (V5); the fill opposite it is the look's warm lamp
// (`lightFill`), stronger than the daylight desk's, so the cedar glows
// rather than going brown; the rim is faint; the air is the desk's, the
// cool window sky (`lightRim`) over the page's ground (`ground`), which
// keeps the sheet paper under the warmer fill (a warm sky over the cedar's
// bounce was measured and turned the sheet cream: `HUMIDOR_LIGHT`). The
// room's warmth is its cedar and its fill. Each lamp names a colour of the
// look and holds none. The rig that hangs them is the light kit's
// (look/light.ts `SETTING_LIGHT_RIG`), as in every room that has no rig of
// its own.
//
// THE EXPOSURE is tuned on the blank sheet, as the daylight desk's was: the
// scroll standing at the surface anchor with nothing written on it, measured
// in the middle of its page. Paper stays paper in every setting (art
// direction 2.4): warmer than the desk's, never cream, and never darker than
// the sheet's floor where words are written (`SHEET_FLOOR`). The reading it
// was tuned on is `HUMIDOR_SHEET_READING` (humidor-room.fixtures.ts).
//
// THE LOOK is the base look with two colours warmed toward the cedar
// (`HUMIDOR_LOOK`), each mixed from the look's own by its own helper, no
// colour written: the ground's far stop (`groundFar`, the edge of the
// room's wash) a step toward the pale cedar, still holding every ink the
// rubric measures on it at 4.5:1 and more; and what the room's furniture
// gives back (`lightBounce`) toward the warm cedar. The room's own air
// takes its ground from `ground`, not from the bounce (see the light), so
// in the room these two colour the edge of the page's wash and the room's
// picture: the chooser draws a room from its look alone (settings/pick/
// setting-picture.ts `roomColours`, whose desk is the far ground mixed with
// the bounce), so the humidor room's card is its own, never the desk's. The
// plate, the ground and every ink stay as they are measured.
//
// THE COMPOSITION keeps jwize's (D-27, as Option A amends it,
// documentation/journal-traits-and-units.md section 5): the header in the
// middle, the small cigar immediately on its left with its smoke crossing
// the header, the sheet below, the pen and the STAMP set out on the right,
// because posting is the one act that must never be hunted for. Three
// holders (artifacts/box, artifacts/tray, artifacts/drawer: each its own
// word and tile, D-38): the seals in a box on the table's left, the cutter,
// the lighter, the ashtray and the glass in a tray on its right, and the
// rest (the band book, the wheel, the humidor, the moments, the ratings,
// the timepiece, the earlier sheets, the photo) in a drawer standing in the
// cabinet's middle bay: one press opens it, its things at full size. The
// room draws none of them and knows none by its word; it says only where a
// holder of each kind stands (`holds`: the places of the `prop` anchor, for
// a holder whose seats take seals, one whose seats take tools, and one that
// takes anything) and which roles wait in one (`held`). Who sits where is
// the layout's (scene/seams/layout.ts).
//
// THE PIGEONHOLES ARE THE SHELF. What no holder takes (a hive whose
// holders have not come, or more than the drawer holds) waits in the
// cabinet's pigeonholes, one to a hole, the two beside the drawer first.
// What more waits than there are holes is piled in the last, never outside
// the cabinet.
//
// DRAG IT OUT AND IT STAYS. A thing a hand takes out of its holder is set
// out at its own role's place (`setOut` names every role): a seal at the
// table's front edge under the sheet, the sheaf in the corner above the
// box, the photo in the corner above the pen.
//
// METRES, from the middle of the room: x to the right, y up, z toward the
// viewer (CT1). The header, the cigar and the sheet stand where the daylight
// desk stands them, so the composition V6 measures is the same picture; the
// table's places reach exactly as far right as left, so the header stands
// in the middle.

import {
  DECOR_ROLES,
  type DecorAnchor, type DecorAnchors, type DecorContext, type DecorLight, type DecorPoint, type DecorRole,
  type DecorScenery, type DecorSetting,
} from '../../kit/decor.js'
import { KEY_FROM, LOOK, MATERIAL_TINT, mix } from '../../look/journal-look.js'
import { makeHumidorScenery, HUMIDOR_CABINET, HUMIDOR_FLOOR, HUMIDOR_TABLE, cabinetHoles } from './humidor-scenery.js'
import { en as ENGLISH } from './words/words.json'

/** The word the setting is chosen by. */
export const HUMIDOR_ROOM_NAME = 'humidor-room'
/** The key its name is said by in other languages. */
export const HUMIDOR_ROOM_LABEL_KEY = 'journal.setting.humidor-room'

// ── the look ──────────────────────────────────────────────────────────

/** How far the ground's far stop is mixed toward the pale cedar, and what
 *  the room gives back toward the warm cedar. */
export const HUMIDOR_WARMTH = Object.freeze({ groundFar: 0.25, lightBounce: 0.7 })

/**
 * The humidor room's look over the base: the ground's far stop a step
 * toward the pale cedar, and the bounce from below toward the warm cedar,
 * each the look's own colours mixed by its own helper.
 */
export const HUMIDOR_LOOK = Object.freeze({
  groundFar: mix(LOOK.groundFar, MATERIAL_TINT.wood.pale, HUMIDOR_WARMTH.groundFar),
  lightBounce: mix(LOOK.lightBounce, MATERIAL_TINT.wood.honey, HUMIDOR_WARMTH.lightBounce),
})

// ── the light ─────────────────────────────────────────────────────────

/** A direction, as a point to shine from. */
const from = (x: number, y: number, z: number): DecorPoint => ({ x, y, z })

/**
 * The humidor room's lamps, by the look's names for their colours. The key
 * is the window (`lightKey`) from `KEY_FROM`; the fill is the warm lamp
 * (`lightFill`) from the lower right, stronger than the desk's; the rim
 * (`lightRim`) is faint and from behind. The air is the daylight desk's,
 * the cool window sky (`lightRim`) over the page's ground (`ground`): it
 * holds the sheet at paper under the stronger warm fill. (Measured, W3-03
 * fixer: the warm sky over the cedar's bounce, `lightSky` over
 * `lightBounce`, turned the blank sheet cream, warmth 40, and took it
 * under the sheet's floor, luminance 0.727.)
 */
export const HUMIDOR_LIGHT: DecorLight = Object.freeze({
  key: Object.freeze({ color: 'lightKey', intensity: 3.1, from: Object.freeze(from(KEY_FROM.x, KEY_FROM.y, KEY_FROM.z)) }),
  fill: Object.freeze({ color: 'lightFill', intensity: 0.75, from: Object.freeze(from(0.8, -0.35, 0.55)) }),
  rim: Object.freeze({ color: 'lightRim', intensity: 0.45, from: Object.freeze(from(0.35, 0.55, -0.75)) }),
  air: Object.freeze({ sky: 'lightRim', ground: 'ground', intensity: 0.55 }),
})

/** How bright the picture is developed: tuned on the blank sheet (see the
 *  head of this file, and `HUMIDOR_SHEET_READING`). */
export const HUMIDOR_EXPOSURE = 0.95

// ── where things stand ────────────────────────────────────────────────

function anchor(at: DecorPoint, room: { x: number; y: number }, step?: DecorPoint): DecorAnchor {
  return Object.freeze(step
    ? { at: Object.freeze(at), room: Object.freeze(room), step: Object.freeze(step) }
    : { at: Object.freeze(at), room: Object.freeze(room) })
}

/** The header in the middle; the cigar immediately on its left, on the line
 *  of its title, its lit end toward the words; the sheet below. Where the
 *  daylight desk stands them (daylight-desk.ts), so the cigar's room ends
 *  where the header draws the journal's own name. */
const HEADER = anchor(from(0, 0.175, 0), { x: 0.22, y: 0.05 })
const BESIDE_HEADER = anchor(from(-0.149, 0.172, 0), { x: 0.122, y: 0.045 })
const SURFACE = anchor(from(0, -0.05, 0), { x: 0.28, y: 0.3 })

/** The cabinet's openings: its middle bay, and its pigeonholes. */
const CABINET = cabinetHoles(HUMIDOR_CABINET)

/** The holders' places, as large as a holder made at its own size takes
 *  (the box of nine seals about 27 by 31 cm with its lid's room, the tray of
 *  four tools 35 by 25, the drawer shut 33 by 43 with the room it is pulled
 *  out into), so what each holds is drawn at about its own size: the box on
 *  the table left of the sheet, the tray on its right under the pen, the
 *  drawer in the cabinet's middle bay, its case filling the bay. The box and
 *  the tray reach exactly as far left as right. */
export const HUMIDOR_HOLDER_ROOM = Object.freeze({ x: 0.3, y: 0.3 })
const HOLDER_PLACES = Object.freeze([
  Object.freeze(from(-0.328, -0.03, 0)),
  Object.freeze(from(0.31, -0.1, 0)),
  CABINET.bayAt,
])
/** What each of the holders' places is for, by the role a holder's seats
 *  take first (layout.ts `holderKind`): seals, tools, and anything. */
export const HUMIDOR_HOLDS: readonly (DecorRole | null)[] = Object.freeze(['seal', 'tool', null])
/** The roles whose things wait in a holder, or in the pigeonholes, until a
 *  hand sets them out. */
export const HUMIDOR_HELD: readonly DecorRole[] = Object.freeze(['seal', 'prop', 'stack', 'frame'] as DecorRole[])
const HOLDERS: DecorAnchor = Object.freeze({
  at: HOLDER_PLACES[0]!,
  room: HUMIDOR_HOLDER_ROOM,
  places: HOLDER_PLACES,
})

/** The stamp right of the sheet's top corner at its own size (a card and a
 *  seal, 6.6 by 11.4 cm), wholly on the table; the pen beside it, over the
 *  tray, at its own length. */
const PRESS_OUT = anchor(from(0.215, 0.066, 0), { x: 0.07, y: 0.12 })
const TOOL_OUT = anchor(from(0.35, 0.066, 0), { x: 0.17, y: 0.1 })

/** The seals' own row, where a seal a hand takes out of the box goes: along
 *  the table's front edge under the sheet, a seal's room and its tag apart,
 *  each a finger's reach across at 1440 by 900. */
const SEAL_ROW = Object.freeze({ y: -0.236, seal: 0.042, pitch: 0.065, count: 6 })
const SEALS: DecorAnchor = (() => {
  const first = -((SEAL_ROW.count - 1) * SEAL_ROW.pitch) / 2
  const places = Array.from({ length: SEAL_ROW.count }, (_, index) => Object.freeze(from(first + index * SEAL_ROW.pitch, SEAL_ROW.y, 0)))
  return Object.freeze({
    at: places[0]!,
    room: Object.freeze({ x: SEAL_ROW.seal, y: SEAL_ROW.seal }),
    step: Object.freeze(from(SEAL_ROW.pitch, 0, 0)),
    places: Object.freeze(places),
  })
})()

/** The sheaf in the corner above the box; the photo in the corner above the pen. */
const STACK_OUT = anchor(from(-0.385, 0.17, 0), { x: 0.07, y: 0.07 }, from(0.004, -0.004, 0.0015))
const FRAME_OUT = anchor(from(0.43, 0.175, 0), { x: 0.05, y: 0.06 })

/** The shelf: the cabinet's pigeonholes, in the order they fill (beside the
 *  drawer first, the lower before the upper, then the outer ones), each as
 *  large as its hole less a finger's room. What more waits than there are
 *  holes is piled in the last hole, each a little nearer and in toward the
 *  drawer, never outside the cabinet: the camera is fitted to what stands,
 *  and a thing stepped out past the table would pull the header off the middle. */
export const HUMIDOR_PILE: DecorPoint = Object.freeze(from(-0.006, -0.004, 0.012))
const SHELF: DecorAnchor = Object.freeze({
  at: CABINET.places[0]!,
  room: CABINET.room,
  step: HUMIDOR_PILE,
  places: CABINET.places,
})

// ── the setting ───────────────────────────────────────────────────────

/** The humidor room: a setting by the contract, with the roles it sets out,
 *  what waits in a holder, and where the holders stand. */
export type HumidorRoomSetting = DecorSetting & {
  readonly setOut: readonly DecorRole[]
  readonly held: readonly DecorRole[]
  readonly holds: readonly (DecorRole | null)[]
}

export const humidorRoom: HumidorRoomSetting = Object.freeze({
  name: HUMIDOR_ROOM_NAME,
  label: ENGLISH[HUMIDOR_ROOM_LABEL_KEY],
  labelKey: HUMIDOR_ROOM_LABEL_KEY,
  light: HUMIDOR_LIGHT,
  ground: Object.freeze({ color: 'ground' as const }),
  exposure: HUMIDOR_EXPOSURE,
  anchors: Object.freeze({
    'header': HEADER,
    'beside-header': BESIDE_HEADER,
    'surface': SURFACE,
    'tool': TOOL_OUT,
    'seal': SEALS,
    'prop': HOLDERS,
    'stack': STACK_OUT,
    'press': PRESS_OUT,
    'frame': FRAME_OUT,
    'shelf': SHELF,
  }) as DecorAnchors,
  look: HUMIDOR_LOOK,
  traits: Object.freeze([] as string[]),
  setOut: Object.freeze([...DECOR_ROLES]),
  held: HUMIDOR_HELD,
  holds: HUMIDOR_HOLDS,
  /** The walk-in's boards, the tasting table and the cedar cabinet, lit as
   *  this room is lit. */
  make(context: DecorContext): DecorScenery {
    return makeHumidorScenery(context, { floor: HUMIDOR_FLOOR, table: HUMIDOR_TABLE, cabinet: HUMIDOR_CABINET, room: humidorRoom })
  },
})
