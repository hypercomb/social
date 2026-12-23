// revolucionstyle.com/decor/settings/terrace/terrace.ts
//
// THE AFTERNOON TERRACE (W3-02): a low teak table with a pale travertine
// top, the edge of a tree's shade across it, out on a terrace of clay tiles
// in the late afternoon. A setting by the contract (CT1): its word, its
// light, its ground, its exposure, an anchor for every role and its shelf,
// and what it draws of itself (`make`: the table, the shade and the tiles,
// terrace-scenery.ts).
//
// LIGHT FROM THE SETTING ONLY. The sun is the key, from where the look says
// every key comes from (`KEY_FROM`, low in the upper left, so every shadow
// on the screen, the stage's and the page's, falls the same way). The open
// sky fills the other side cool, a warm glow rims from behind, and the air
// is the sky's above and the stone's bounce below, stronger than a room's:
// outdoors the sky lights everything a little.
//
// ARRANGED AS THE DESK IS (W3-R10, Option A): the header in the middle, the
// cigar immediately on its left, the sheet under them, the pen and the stamp
// set out on the right, and the three holders (W3-R09: the box, the tray
// and the drawer) at their places, the seals in the box, the tools in the
// tray and everything else in the drawer. The table is low and wide, so the
// holders stand a little further out than on the desk; they stand no
// further apart up and down, so a seal in the box is still a finger's reach
// across at 1440 by 900, and the stone runs on past the screen's top and
// bottom. Every
// role keeps a place of its own, so a thing a hand takes out of a holder
// has somewhere to stand.
//
// It imports no other artifact and no other setting (D-38): its places are
// its own numbers, laid with the scene's own rows (scene/narrow/rows.ts).

import {
  DECOR_ROLES,
  type DecorAnchor, type DecorAnchors, type DecorContext, type DecorLight, type DecorPoint, type DecorRole,
  type DecorScenery, type DecorSetting,
} from '../../kit/decor.js'
import { KEY_FROM } from '../../look/journal-look.js'
import { fitRows, layRows } from '../../scene/narrow/rows.js'
import { makeTerraceScenery } from './terrace-scenery.js'
import { en as ENGLISH } from './words/words.json'

/** The setting's word: what the journal keeps when it stands here. */
export const TERRACE_NAME = 'terrace'
/** Its name, through the journal's words. */
export const TERRACE_LABEL_KEY = 'journal.setting.terrace'

const from = (x: number, y: number, z: number): DecorPoint => ({ x, y, z })

// ── the light ─────────────────────────────────────────────────────────

/**
 * The late-afternoon sun from the upper left, where every key comes from; the
 * open sky filling the other side, cool and well under it; the low sun's
 * glow along the far edges, faint; and the soft light of the sky itself,
 * the sky's colour above and the stone's warm bounce below.
 */
export const TERRACE_LIGHT: DecorLight = Object.freeze({
  key: Object.freeze({ color: 'lightKey', intensity: 3, from: Object.freeze(from(KEY_FROM.x, KEY_FROM.y, KEY_FROM.z)) }),
  fill: Object.freeze({ color: 'lightRim', intensity: 0.55, from: Object.freeze(from(0.8, -0.35, 0.55)) }),
  rim: Object.freeze({ color: 'lightFill', intensity: 0.45, from: Object.freeze(from(0.35, 0.55, -0.75)) }),
  air: Object.freeze({ sky: 'lightRim', ground: 'lightBounce', intensity: 0.65 }),
})

/** The exposure, tuned on the blank sheet lying on the table
 *  (terrace.fixtures.ts `TERRACE_SHEET_READING`). */
export const TERRACE_EXPOSURE = 0.95

// ── the places ────────────────────────────────────────────────────────
//
// In metres, the middle of the table's working area at the origin, x to the
// right and y up the screen.

function anchor(at: DecorPoint, room: { x: number; y: number }, step?: DecorPoint): DecorAnchor {
  return Object.freeze(step
    ? { at: Object.freeze(at), room: Object.freeze(room), step: Object.freeze(step) }
    : { at: Object.freeze(at), room: Object.freeze(room) })
}

/** A small fixed wobble, from -1 to 1, so things laid by hand are not on a
 *  ruled grid. The same each time. */
const nudge = (index: number, salt: number): number => {
  const s = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}

/** The header, in the middle at the head of the table. */
const HEADER = anchor(from(0, 0.175, 0), { x: 0.22, y: 0.05 })
/** Half the width the header's words are drawn at (its 17 by 5 at its room). */
export const TERRACE_NAME_HALF = 0.085
/** The cigar, immediately on the header's left, on the line of its words. */
const BESIDE_HEADER = anchor(from(-0.149, 0.172, 0), { x: 0.122, y: 0.045 })
/** The sheet, in the middle under them. */
const SURFACE = anchor(from(0, -0.05, 0), { x: 0.28, y: 0.3 })
/** The stamp, on the right of the sheet, where the hand that wrote reaches it. */
const PRESS = anchor(from(0.222, 0.105, 0), { x: 0.07, y: 0.12 })
/** The pen, beyond the stamp. */
const TOOL = anchor(from(0.365, 0.095, 0), { x: 0.17, y: 0.1 })

/** The room a holder is drawn in, and where each stands: the box on the
 *  sheet's left, the tray on its right under the pen and the stamp, the
 *  drawer under the sheet. */
export const TERRACE_HOLDER_ROOM = Object.freeze({ x: 0.3, y: 0.3 })
const HOLDER_PLACES = Object.freeze([
  Object.freeze(from(-0.345, -0.03, 0)),
  Object.freeze(from(0.327, -0.1, 0)),
  Object.freeze(from(0, -0.36, 0)),
])
/** What kind of holder stands at each of those places: one that takes
 *  seals, one that takes tools, one that takes anything. */
export const TERRACE_HOLDS: readonly (DecorRole | null)[] = Object.freeze(['seal', 'tool', null])
/** The roles that wait in a holder until a hand takes them out. */
export const TERRACE_HELD: readonly DecorRole[] = Object.freeze(['seal', 'prop', 'stack', 'frame'] as DecorRole[])
const HOLDERS: DecorAnchor = Object.freeze({
  at: HOLDER_PLACES[0]!,
  room: TERRACE_HOLDER_ROOM,
  places: HOLDER_PLACES,
})

/** Where a seal a hand took out of the box is set: a short row of four at
 *  the table's foot on the right, two rows of them, under the tray. */
const SEAL_ROW = Object.freeze({ at: from(0.327, -0.33, 0), across: 0.28, seal: 0.042, pitch: 0.065, rows: 0.07 })
const sealRow = (): DecorAnchor => {
  const laid = layRows({ count: 8, thing: SEAL_ROW.seal, pitch: SEAL_ROW.pitch, rowPitch: SEAL_ROW.rows, across: SEAL_ROW.across, perRowMost: 4 })!
  const places = laid.places.map(({ x, down }, index) =>
    Object.freeze(from(SEAL_ROW.at.x + x + nudge(index, 3) * 0.002, SEAL_ROW.at.y - down, 0)))
  return Object.freeze({
    at: places[0]!,
    room: Object.freeze({ x: SEAL_ROW.seal, y: SEAL_ROW.seal }),
    step: Object.freeze(from(SEAL_ROW.pitch, 0, 0)),
    places: Object.freeze(places),
  })
}
/** Earlier sheets taken out, in a loose pile at the head of the table on the left. */
const STACK = anchor(from(-0.4, 0.17, 0), { x: 0.07, y: 0.07 }, from(0.004, -0.004, 0.0015))
/** A photograph taken out, at the head of the table on the right. */
const FRAME = anchor(from(0.445, 0.175, 0), { x: 0.05, y: 0.06 })

// ── the shelf ─────────────────────────────────────────────────────────

/** The band at the table's foot on the left where what has no place waits,
 *  under the box. */
const SHELF_BAND = Object.freeze({ at: from(-0.345, -0.36, 0), across: 0.26, tall: 0.2 })
/** How large a waiting thing is drawn at the most: a seal at twice its size. */
export const TERRACE_SHELF_MOST = 0.06
/** The gap between two waiting things, as a part of one. */
const SHELF_APART = 0.35
/** How far each is set off its row, as a part of one. */
const SHELF_NUDGE = 0.04
/** How many the shelf is laid for: the whole roster where no holder has
 *  come (twenty-two things, the header, the cigar, the sheet, the pen and
 *  the stamp at their own places, seventeen waiting). Where the holders
 *  have come, nothing waits there. The setting is handed to the stage as it
 *  is (settings/pick/setting-rooms.ts), so it is laid for the most. */
export const TERRACE_SHELF_LAID = 17

/** The shelf's rows, laid inside its band for `waiting` things: as large as
 *  the band allows them, rows added before anything is drawn smaller, and
 *  each a little off its row. */
function shelfFor(waiting: number): DecorAnchor {
  const count = Math.max(1, Math.floor(waiting))
  const loose = 1 + 2 * SHELF_NUDGE
  const laid = fitRows(count, { across: SHELF_BAND.across / loose, tall: SHELF_BAND.tall / loose }, SHELF_APART, TERRACE_SHELF_MOST)
  const size = laid?.thing ?? Math.min(TERRACE_SHELF_MOST, SHELF_BAND.across, SHELF_BAND.tall)
  const places = (laid?.places ?? [{ x: 0, down: 0 }]).map(({ x, down }, index) => Object.freeze(from(
    SHELF_BAND.at.x + x + nudge(index, 1) * SHELF_NUDGE * size,
    SHELF_BAND.at.y - down + nudge(index, 2) * SHELF_NUDGE * size,
    0,
  )))
  return Object.freeze({
    at: places[0]!,
    room: Object.freeze({ x: size, y: size }),
    step: Object.freeze(from(size * (1 + SHELF_APART), 0, 0)),
    places: Object.freeze(places),
  })
}

// ── the setting ───────────────────────────────────────────────────────

/** The terrace: a setting by the contract, with the roles that have a place
 *  on it, what waits in a holder and what kind of holder stands where (the
 *  scene's layout reads these, scene/seams/layout.ts). */
export type TerraceSetting = DecorSetting & {
  readonly setOut: readonly DecorRole[]
  readonly held: readonly DecorRole[]
  readonly holds: readonly (DecorRole | null)[]
}

export const terrace: TerraceSetting = Object.freeze({
  name: TERRACE_NAME,
  label: ENGLISH[TERRACE_LABEL_KEY],
  labelKey: TERRACE_LABEL_KEY,
  light: TERRACE_LIGHT,
  ground: Object.freeze({ color: 'ground' as const }),
  exposure: TERRACE_EXPOSURE,
  anchors: Object.freeze({
    'header': HEADER,
    'beside-header': BESIDE_HEADER,
    'surface': SURFACE,
    'tool': TOOL,
    'seal': sealRow(),
    'prop': HOLDERS,
    'stack': STACK,
    'press': PRESS,
    'frame': FRAME,
    'shelf': shelfFor(TERRACE_SHELF_LAID),
  }) as DecorAnchors,
  // The day's own look: nothing is laid over it, so the room's frame and
  // every artifact in it are painted as on the desk, and the chooser may
  // show it whether or not the scene lends a look.
  look: Object.freeze({}),
  traits: Object.freeze([] as string[]),
  setOut: Object.freeze([...DECOR_ROLES]),
  held: TERRACE_HELD,
  holds: TERRACE_HOLDS,
  // The table and the paving, made when a room is made here.
  make: (context: DecorContext): DecorScenery => makeTerraceScenery(context, terrace),
})
