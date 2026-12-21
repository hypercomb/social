// revolucionstyle.com/decor/settings/daylight-desk/daylight-desk.ts
//
// THE DAYLIGHT DESK (W1-19): the room the journal opens in, and the default
// setting (owner decision D-1: daylight; art direction section 1, "not
// dark"). It is a whole setting by the contract (CT1, kit/decor.ts
// `DecorSetting`): its light, its ground, its exposure, an anchor for every
// role and for the shelf, its look, its traits, and the word and name it is
// chosen by.
//
// THE LIGHT (plan 7.3, art direction 5). One key from the upper left, like a
// window, from exactly where the look says every key comes from (`KEY_FROM`),
// so the shadows the artifacts paint for themselves fall the way this room's
// light falls. A warm fill from the lower right, opposite it, low enough
// that the sheet stays paper and does not go cream. A faint rim from behind,
// which only grazes the edges of round things (the cigar, the pen) and
// separates them from the pale ground. The air is the window's cool sky
// above and the desk's own colour below. Every lamp names a colour of the look; none
// holds a colour. The rig that hangs them is the light kit's own
// (look/light.ts `SETTING_LIGHT_RIG`), which builds the room from whatever
// record it is handed and develops it straight, so exposure means the same
// in every setting.
//
// THE EXPOSURE is tuned on a measured pixel of the blank sheet: the sheet
// itself (the scroll, artifacts/scroll/), standing at the surface anchor with
// nothing written on it, lit by this rig and measured in the middle of its
// page, where the words go. It must read as paper: no darker than the ground
// it lies on and short of white, and warm as paper under a window is, never
// cream and never grey (the bounds the material-ball sheet's blank card is
// held to, W1-02). The reading it was tuned on is `DAYLIGHT_SHEET_READING`
// (daylight-desk.fixtures.ts).
//
// THE GROUND is the look's own (`ground`): the page behind everything. The
// frame paints it (scene/chrome/), the canvas is clear where nothing is
// drawn, and this setting overrides no colour of the daylight look.
//
// THE COMPOSITION IS JWIZE'S (D-27; 2026-12-05 and 2026-12-06), ARRANGED
// WITH HOLDERS (W3-R10; documentation/journal-traits-and-units.md section 5,
// Option A, which amends D-27): the header centred, the small cigar
// immediately to its left with its smoke crossing the header, the sheet
// below, the pen beside it, and the STAMP set out at its own place, because
// posting is the one act that must never be hunted for. Everything else
// waits in a HOLDER at a size it can be read and used at: the seals in a box
// on the left, the cutter, the lighter, the ashtray and the glass in a tray
// on the right under the pen, and everything else in a drawer under the
// sheet. The holders are artifacts of their own (artifacts/box, tray,
// drawer: each its own word, its own tile, replaceable by swapping the
// tile's code, D-38); the desk draws none of them and knows none by its
// word. It says only where a holder of each kind stands (`holds`: the
// places of the `prop` anchor, for a holder whose seats take seals, one
// whose seats take tools, and one whose seats take anything) and which
// roles wait in one (`held`). Who sits where is the layout's (scene/seams/
// layout.ts), by the stage's own rule for seats.
//
// DRAG IT OUT AND IT STAYS. A thing a hand takes out of its holder is set
// out at its own role's place, so the composed desk keeps a place for every
// role (its `setOut` names them all, so the room the stage is handed keeps
// every anchor): the seals' own row at the foot on the right, the sheaf in
// the corner above the box, the photo in the corner above the pen. A prop
// set out stands on the shelf: the holders take the prop's own anchor.
//
// THE SHELF is a band at the foot of the page on the left: what no holder
// takes waits there, in rows laid by the one row arithmetic (scene/narrow/
// rows.ts), as large as the band allows and never larger than a seal at
// twice its size. Where no holder has come (a hive whose holders' bees have
// not arrived), everything that would wait in one waits there, as it did in
// the desk's own box before the holders were broken out.
//
// Two arrangements of the one setting are kept (`DESK_ARRANGEMENTS`):
//
//   composed   the default, above.
//   set-out    the full desk: every object at its own place around the
//              sheet, the seals in a loose slanting line on the left, the
//              ashtray under them, the stamp, the earlier sheets and the
//              photo frame down the right, each a little off the line of
//              the others. What has no place of its own waits on the shelf.
//              Nothing waits in a holder; a holder is one more prop.
//
// The light, the ground, the exposure, the look, the traits and the word are
// the same in both; where each thing stands is the arrangement's.
//
// METRES. Every point is in metres from the middle of the room: x to the
// right, y up, z toward the viewer, as CT1 says. The sheet is about as wide
// as a writing pad (28 cm), the cigar about 12 cm, a seal 3 cm. A holder's
// place is as large as the holders are made at their own size (the box of
// nine seals about 27 by 30 cm with its lid's room), so what lies in them is
// drawn at its own size: a seal in the box 46 px across at 1440 by 900, and
// one a hand set out in the seals' row as much (the stills, .tmp/W3-R10). The
// room is meant to be seen with the camera fitted to it
// (`DAYLIGHT_DESK_FRAMING`), so the picture is centred on the middle of
// what stands; both arrangements reach exactly as far right as left, so the
// header stands in the middle (the spec measures it). The cigar's room ends
// where the header draws the journal's own name (W2-DESK: Milestone 1
// measured the cigar 2.3 header sizes off the words), and the cigar lays
// its lit end beside the header's words itself, reading where the header is
// drawn (artifacts/cigar/, `DecorScene.headerSpan`).
//
// IT DRAWS NOTHING OF ITSELF. The desk's own box is gone (W3-R09 broke it
// out as the box artifact); an artifact that rests paints its own contact
// shadow, as the pen, the sheet and the holders do.

import {
  DECOR_ROLES,
  type DecorAnchor, type DecorAnchors, type DecorLight, type DecorPoint, type DecorRole, type DecorSetting,
} from '../../kit/decor.js'
import { KEY_FROM } from '../../look/journal-look.js'
import { fitRows, layRows } from '../../scene/narrow/rows.js'
import type { DecorStageFraming } from '../../stage/decor-stage.js'
import type { StageArrival } from '../../stage/stage-room.js'
import { en as ENGLISH } from './words/words.json'

/** The word the setting is chosen by. */
export const DAYLIGHT_DESK_NAME = 'daylight-desk'
/** The key its name is said by in other languages. */
export const DAYLIGHT_DESK_LABEL_KEY = 'journal.setting.daylight-desk'

/** How the stage's camera stands in this room: fitted to what stands at an
 *  anchor, so the composition is the picture (stage/decor-stage.ts
 *  `DecorStageFraming`). */
export const DAYLIGHT_DESK_FRAMING: DecorStageFraming = 'room'

// ── the light ─────────────────────────────────────────────────────────

/** A direction, as a point to shine from. */
const from = (x: number, y: number, z: number): DecorPoint => ({ x, y, z })

/**
 * The daylight desk's lamps, by the look's names for their colours. The key
 * is the window (`lightKey`) from `KEY_FROM`; the fill is warm (`lightFill`)
 * from the lower right and well under the key; the rim (`lightRim`) is faint
 * and from behind. The air is the window's sky above (`lightRim`, cool) and
 * the desk's own colour bounced back below (`ground`): with the warm key
 * and the warm fill on top of it, a warmer bounce (`lightBounce`) took the
 * blank sheet past paper toward cream (W1-19 round 1: warmth 25 to 33
 * against at most 24), and a cool sky holds it at paper.
 */
export const DAYLIGHT_LIGHT: DecorLight = Object.freeze({
  key: Object.freeze({ color: 'lightKey', intensity: 3.1, from: Object.freeze(from(KEY_FROM.x, KEY_FROM.y, KEY_FROM.z)) }),
  fill: Object.freeze({ color: 'lightFill', intensity: 0.6, from: Object.freeze(from(0.8, -0.35, 0.55)) }),
  rim: Object.freeze({ color: 'lightRim', intensity: 0.55, from: Object.freeze(from(0.35, 0.55, -0.75)) }),
  air: Object.freeze({ sky: 'lightRim', ground: 'ground', intensity: 0.6 }),
})

/** How bright the picture is developed: tuned on the blank sheet (see the
 *  head of this file, and `DAYLIGHT_SHEET_READING`). */
export const DAYLIGHT_EXPOSURE = 0.95

// ── where things stand ────────────────────────────────────────────────

function anchor(at: DecorPoint, room: { x: number; y: number }, step?: DecorPoint): DecorAnchor {
  return Object.freeze(step
    ? { at: Object.freeze(at), room: Object.freeze(room), step: Object.freeze(step) }
    : { at: Object.freeze(at), room: Object.freeze(room) })
}

/** A small number from an index, -1 to 1, the same each time: how far a
 *  thing lies off its line. */
const nudge = (index: number, salt: number): number => {
  const s = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}

/** The header in the middle. The cigar lies immediately to its left, on the
 *  line of its title, its lit end (on the right) toward the words, so the
 *  smoke that drifts from it crosses them (cigar artifact, its still at four
 *  seconds: "the smoke has crossed"). The header's room is as wide as a long
 *  title may be drawn at full size; the cigar's room ends where the header
 *  draws the journal's own name (`JOURNAL_NAME_HALF`), so the two never
 *  stand over each other in the composition, and a longer title steps the
 *  cigar left with it (the cigar reads where the header is drawn). It is
 *  12.2 cm long: the default robusto at nine tenths of its own size and
 *  more, every longer vitola drawn within the same room. A cigar lying below
 *  the header's line was tried first (W1-19 round 1): its smoke drifted
 *  along under the rule and never met a letter. The sheet is below, with
 *  room between it and the header for the plume to thin out. */
const HEADER = anchor(from(0, 0.175, 0), { x: 0.22, y: 0.05 })
/** Half the width the header draws the journal's own name ("Cigar
 *  Journal", one line, no date) at in its room: 17 cm of its 22. */
export const JOURNAL_NAME_HALF = 0.0853
const BESIDE_HEADER = anchor(from(-0.149, 0.172, 0), { x: 0.122, y: 0.045 })
const SURFACE = anchor(from(0, -0.05, 0), { x: 0.28, y: 0.3 })

/** A shelf laid in a band of the room: `count` in rows, as large as the band
 *  allows and never larger than `SHELF_MOST`, by the one row arithmetic
 *  (scene/narrow/rows.ts), each a little off its line. */
export interface ShelfBand {
  readonly at: DecorPoint
  readonly across: number
  readonly tall: number
}
/** The largest a thing waiting on the shelf is drawn: a seal at twice its size. */
export const SHELF_MOST = 0.06
/** Between neighbours on the shelf, of a thing's size. */
const SHELF_APART = 0.35
/** How far each lies off its line at the most, of its size: as it was put down. */
const SHELF_NUDGE = 0.04

/** The shelf's anchor for a band, `waiting` laid in it (one at the least). */
export function shelfIn(band: ShelfBand, waiting = 1): DecorAnchor {
  const count = Math.max(1, Math.floor(Number.isFinite(waiting) ? waiting : 1))
  // Laid in the band less what each may lie off its line, so none leaves it.
  const loose = 1 + 2 * SHELF_NUDGE
  const laid = fitRows(count, { across: band.across / loose, tall: band.tall / loose }, SHELF_APART, SHELF_MOST)
  const size = laid?.thing ?? Math.min(SHELF_MOST, band.across, band.tall)
  const places = (laid?.places ?? [{ x: 0, down: 0 }]).map(({ x, down }, index) => Object.freeze(from(
    band.at.x + x + nudge(index, 1) * SHELF_NUDGE * size,
    band.at.y - down + nudge(index, 2) * SHELF_NUDGE * size,
    0,
  )))
  return Object.freeze({
    at: places[0]!,
    room: Object.freeze({ x: size, y: size }),
    step: Object.freeze(from(size * (1 + SHELF_APART), 0, 0)),
    places: Object.freeze(places),
  })
}

// ── the composition, arranged with holders (Option A) ────────────────

/** The holders' places, as their room keeps them: the seals' box on the
 *  left of the sheet, the tools' tray on the right under the pen, the drawer
 *  under the sheet. Each place is as large as a holder made at its own size
 *  takes (the box of nine seals, three by three, about 27 by 31 cm with its
 *  lid's room, drawn at 26 cm across, its seals at their own size; the tray
 *  of four tools, 35 by 25, drawn at 30; the drawer of two rows of three,
 *  33 by 44 with the room it is pulled out into, drawn at 22), so what each
 *  holds is drawn at about its own size; a holder made larger by its tile
 *  is drawn smaller to keep to its place. The box and the tray reach
 *  exactly as far left and right, so the header stays in the middle. */
export const HOLDER_ROOM = Object.freeze({ x: 0.3, y: 0.3 })
const HOLDER_PLACES = Object.freeze([
  Object.freeze(from(-0.328, -0.03, 0)),
  Object.freeze(from(0.31, -0.1, 0)),
  Object.freeze(from(0, -0.36, 0)),
])
/** What each of the holders' places is for, by the role a holder's seats
 *  take first: seals, tools, and anything (layout.ts `holderKind`). */
export const DESK_HOLDS: readonly (DecorRole | null)[] = Object.freeze(['seal', 'tool', null])
/** The roles whose things wait in a holder until a hand sets them out. */
export const DESK_HELD: readonly DecorRole[] = Object.freeze(['seal', 'prop', 'stack', 'frame'] as DecorRole[])
const HOLDERS: DecorAnchor = Object.freeze({
  at: HOLDER_PLACES[0]!,
  room: HOLDER_ROOM,
  places: HOLDER_PLACES,
})
/** The stamp, set out right of the sheet's top corner at its own size (a
 *  card and a seal, 6.6 by 11.4 cm), where the hand that wrote reaches it. */
const PRESS_OUT = anchor(from(0.215, 0.105, 0), { x: 0.07, y: 0.12 })
/** The pen beside the stamp, over the tray, at its own length. */
const TOOL_OUT = anchor(from(0.35, 0.095, 0), { x: 0.17, y: 0.1 })
/** The seals' own row, where a seal a hand takes out of the box goes: two
 *  rows of four at the foot on the right, each a finger's reach across at
 *  1440 by 900 (4.2 cm, about 46 px), a seal's room and its tag apart. */
const SEAL_ROW = Object.freeze({ at: from(0.31, -0.33, 0), across: 0.28, seal: 0.042, pitch: 0.065, rows: 0.07 })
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
/** The sheaf in the corner above the box; the photo in the corner above the pen. */
const STACK_OUT = anchor(from(-0.385, 0.17, 0), { x: 0.07, y: 0.07 }, from(0.004, -0.004, 0.0015))
const FRAME_OUT = anchor(from(0.43, 0.175, 0), { x: 0.05, y: 0.06 })
/** The shelf: a band at the foot on the left, under the box. */
const COMPOSED_SHELF: ShelfBand = Object.freeze({ at: from(-0.328, -0.36, 0), across: 0.26, tall: 0.2 })

// ── the full desk (set out) ───────────────────────────────────────────

/** The pen at full length at the foot of the page on the right: its right
 *  edge as far right as the cigar's left edge is left. */
const TOOL = anchor(from(0.1275, -0.277, 0), { x: 0.165, y: 0.12 })

/** The seals set out: a loose line down the left of the sheet, under the
 *  cigar, a seal's room and a few millimetres apart (named places). The line
 *  stands well clear of the sheet's rollers (Milestone 1: it came within
 *  about 45 px of the left finial at 1440): its nearest edge 4 cm from the
 *  sheet's room, a seal and more, and its far edge within a few millimetres
 *  of the cigar's, so the header stays in the middle. LAID BY HAND (W2-DESK
 *  fix round, from its judges: a straight column of seals at one pitch read
 *  as a toolbar): each lies 1 to 2 mm off the line, to one side and then the
 *  other, so the next is 2 to 4 mm across from it; the gaps between them
 *  are a little longer and shorter by turns (5 to 8%), the line's length
 *  the same; and each seal turns itself 8 to 12 degrees as it was laid
 *  (artifacts/seal/, `SEAL_LAID`). */
const SEAL_LINE = Object.freeze({ x: -0.1985, top: 0.118, down: -0.0353, count: 8, sway: 0.002, loose: 0.08 })
const sealLine = (): DecorPoint[] => {
  const places: DecorPoint[] = []
  let y = SEAL_LINE.top
  for (let index = 0; index < SEAL_LINE.count; index++) {
    const side = index % 2 ? 1 : -1
    places.push(Object.freeze(from(SEAL_LINE.x + side * SEAL_LINE.sway * (0.5 + 0.5 * Math.abs(nudge(index, 3))), y, 0)))
    // The gaps by pairs, the shorter first: each pair as long as two at the
    // line's own pitch, so the line ends where it would.
    const pair = Math.floor(index / 2)
    const by = SEAL_LINE.loose * (0.625 + 0.375 * Math.abs(nudge(pair, 4)))
    y += SEAL_LINE.down * (1 + (index % 2 ? by : -by))
  }
  return places
}
const SEALS: DecorAnchor = Object.freeze({
  at: Object.freeze(from(SEAL_LINE.x, SEAL_LINE.top, 0)),
  room: Object.freeze({ x: 0.03, y: 0.03 }),
  step: Object.freeze(from(0, SEAL_LINE.down, 0)),
  places: Object.freeze(sealLine()),
})
/** The ashtray or the glass under the seals; the stamp right of the header;
 *  the earlier sheets, fanned, and the photo frame down the right, each a
 *  little off the line of the others, and none further right than the pen. */
const PROP = anchor(from(-0.18, -0.178, 0), { x: 0.06, y: 0.06 })
const PRESS = anchor(from(0.18, 0.17, 0), { x: 0.05, y: 0.05 })
const STACK = anchor(from(0.172, 0.052, 0), { x: 0.06, y: 0.08 }, from(0.004, -0.004, 0.0015))
const FRAME = anchor(from(0.176, -0.125, 0), { x: 0.06, y: 0.08 })
/** The shelf: a band at the foot of the page, left of the pen, where the
 *  desk's own box lay. */
const SET_OUT_SHELF: ShelfBand = Object.freeze({ at: from(-0.0865, -0.277, 0), across: 0.227, tall: 0.108 })

/** The arrangements kept for this setting, by name. */
export const DESK_ARRANGEMENT_NAMES = ['composed', 'set-out'] as const
export type DeskArrangementName = (typeof DESK_ARRANGEMENT_NAMES)[number]

/** One arrangement of the desk: what it is called, which roles have a place
 *  in it, which wait in a holder, where each role and the shelf stand. */
export interface DeskArrangement {
  readonly name: DeskArrangementName
  readonly label: string
  readonly labelKey: string
  /** The roles with a place at their anchors. Everything else waits on the shelf. */
  readonly setOut: readonly DecorRole[]
  /** The roles whose things wait in a holder until a hand sets them out. */
  readonly held: readonly DecorRole[]
  /** What each place of the holders' own anchor is for. */
  readonly holds: readonly (DecorRole | null)[]
  /** Every anchor but the shelf's, and the band the shelf is laid in. */
  readonly places: Omit<DecorAnchors, 'shelf'>
  readonly shelf: ShelfBand
}

/** Jwize's composition, arranged with holders. */
const COMPOSED: DeskArrangement = Object.freeze({
  name: 'composed',
  label: ENGLISH['journal.setting.daylight-desk.composed'],
  labelKey: 'journal.setting.daylight-desk.composed',
  setOut: Object.freeze([...DECOR_ROLES]),
  held: DESK_HELD,
  holds: DESK_HOLDS,
  places: Object.freeze({
    'header': HEADER,
    'beside-header': BESIDE_HEADER,
    'surface': SURFACE,
    'tool': TOOL_OUT,
    'seal': sealRow(),
    'prop': HOLDERS,
    'stack': STACK_OUT,
    'press': PRESS_OUT,
    'frame': FRAME_OUT,
  }),
  shelf: COMPOSED_SHELF,
})

/** The full desk: every role at its own place around the sheet; what has no
 *  place of its own (a second prop, a second tool) waits on the shelf. */
const SET_OUT: DeskArrangement = Object.freeze({
  name: 'set-out',
  label: ENGLISH['journal.setting.daylight-desk.set-out'],
  labelKey: 'journal.setting.daylight-desk.set-out',
  setOut: Object.freeze([...DECOR_ROLES]),
  held: Object.freeze([] as DecorRole[]),
  holds: Object.freeze([] as DecorRole[]),
  places: Object.freeze({
    'header': HEADER,
    'beside-header': BESIDE_HEADER,
    'surface': SURFACE,
    'tool': TOOL,
    'seal': SEALS,
    'prop': PROP,
    'stack': STACK,
    'press': PRESS,
    'frame': FRAME,
  }),
  shelf: SET_OUT_SHELF,
})

/** Both arrangements, by name. */
export const DESK_ARRANGEMENTS: Readonly<Record<DeskArrangementName, DeskArrangement>> = Object.freeze({
  'composed': COMPOSED,
  'set-out': SET_OUT,
})

/** The arrangement the journal opens in: jwize's composition (D-27, as
 *  Option A amends it). */
export const DESK_ARRANGEMENT_DEFAULT: DeskArrangementName = 'composed'

export const isDeskArrangement = (name: unknown): name is DeskArrangementName =>
  typeof name === 'string' && (DESK_ARRANGEMENT_NAMES as readonly string[]).includes(name)

// ── the setting ───────────────────────────────────────────────────────

/** The daylight desk in one of its arrangements: a setting by the contract,
 *  with which arrangement it is, the roles with a place in it, what waits in
 *  a holder and where the holders stand, and how many its shelf is laid for. */
export type DaylightDeskSetting = DecorSetting & {
  readonly arrangement: DeskArrangementName
  readonly setOut: readonly DecorRole[]
  readonly held: readonly DecorRole[]
  readonly holds: readonly (DecorRole | null)[]
  /** How many the shelf's rows are laid for. */
  readonly waiting: number
}

/** How many the shelf is laid for when nobody says: the eight seals and one more. */
export const DESK_SHELF_LAID = 9

const arranged = new Map<string, DaylightDeskSetting>()

/** How a stage in the desk asks for it fitted to its cast. */
export interface DeskArrangedOptions {
  /** How many may wait on the shelf (`deskWaiting`): its rows are laid for
   *  that many. Left out, or none, for `DESK_SHELF_LAID`. */
  readonly waiting?: number
}

/**
 * The daylight desk in an arrangement (left out, the composition), with its
 * shelf's rows laid for how many may wait there. The same setting either
 * way: one word, one light, one ground, one exposure, one look. The same
 * object is answered each time the same is asked for.
 */
export function daylightDeskArranged(name: DeskArrangementName = DESK_ARRANGEMENT_DEFAULT, options: DeskArrangedOptions = {}): DaylightDeskSetting {
  const known = isDeskArrangement(name) ? name : DESK_ARRANGEMENT_DEFAULT
  const asked = Math.floor(Number(options.waiting))
  const waiting = Number.isFinite(asked) && asked > 0 ? asked : DESK_SHELF_LAID
  const key = `${known}:${waiting}`
  const kept = arranged.get(key)
  if (kept) return kept
  const arrangement = DESK_ARRANGEMENTS[known]
  const setting: DaylightDeskSetting = Object.freeze({
    name: DAYLIGHT_DESK_NAME,
    label: ENGLISH[DAYLIGHT_DESK_LABEL_KEY],
    labelKey: DAYLIGHT_DESK_LABEL_KEY,
    light: DAYLIGHT_LIGHT,
    ground: Object.freeze({ color: 'ground' as const }),
    exposure: DAYLIGHT_EXPOSURE,
    anchors: Object.freeze({ ...arrangement.places, shelf: shelfIn(arrangement.shelf, waiting) }) as DecorAnchors,
    // The daylight look is the base look: nothing is laid over it.
    look: Object.freeze({}),
    traits: Object.freeze([] as string[]),
    arrangement: known,
    setOut: arrangement.setOut,
    held: arrangement.held,
    holds: arrangement.holds,
    waiting,
  })
  arranged.set(key, setting)
  return setting
}

/** The default setting, in jwize's composition. */
export const daylightDesk: DaylightDeskSetting = daylightDeskArranged()

// ── who may wait ──────────────────────────────────────────────────────

/** How many of these arrivals may wait on the shelf in an arrangement, at
 *  the most: what waits in a holder (where no holder takes it, it waits on
 *  the shelf), and what its own anchor has no room for. What a stage asks
 *  the desk to be fitted to (`daylightDeskArranged`). */
export function deskWaiting(arrivals: readonly StageArrival[], name: DeskArrangementName = DESK_ARRANGEMENT_DEFAULT): number {
  const arrangement = DESK_ARRANGEMENTS[isDeskArrangement(name) ? name : DESK_ARRANGEMENT_DEFAULT]
  const room = new Map<DecorRole, number>()
  let count = 0
  for (const { role } of arrivals) {
    if (!role || arrangement.held.includes(role)) { count++; continue }
    const anchor = arrangement.places[role]
    const holds = anchor.places?.length ? anchor.places.length : anchor.step ? Infinity : 1
    const used = room.get(role) ?? 0
    if (used < holds) room.set(role, used + 1)
    else count++
  }
  return count
}
