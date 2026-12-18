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
// THE COMPOSITION IS JWIZE'S (D-27; 2026-12-05 and 2026-12-06): the header
// centred, the small cigar immediately to its left with its smoke crossing
// the header, the sheet below, the page otherwise empty, and every other
// object waiting on a shelf at the edge until it is reached for.
//
// THE SHELF IS A BOX AT THE FOOT OF THE PAGE: an open cedar box, walled and
// lined with paper, lying along the bottom edge of the composition, and the
// fountain pen beside it in its own tray. Everything that waits lies in the
// box; the pen lies at full length at its own place beside it, because it is
// the tool the sheet is written with (plan section 2: "a sheet to write on
// with a fountain pen"), and because one anchor's room is one size for all
// it holds (CT1 `DecorAnchor.room`), so a pen kept in a row of seals could
// only ever be drawn seal-sized. The box is where the shelf is in BOTH
// arrangements: set out, things are taken out of it and stood at their own
// places; composed, they are in it.
//
// Two arrangements of the one setting are kept (`DESK_ARRANGEMENTS`):
//
//   composed   the default. The header, the cigar, the sheet, and the pen
//              beside the box are set out; everything else waits in the box.
//   set-out    the full desk: every object at its own place around the
//              sheet, the seals in a loose slanting line on the left, the
//              ashtray under them, the stamp, the earlier sheets and the
//              photo frame down the right, each a little off the line of
//              the others. What has no place of its own lies in the box.
//
// The light, the ground, the exposure, the look, the traits and the word are
// the same in both; which roles are set out is the arrangement's. What is
// not set out waits in the box (`deskStandings`), by the contract's own rule
// for what has no room (stage/stage-room.ts `stageStandings`). The places a
// role has when it is set out are the same in both arrangements, so setting
// something out of the box moves it to the same place either way.
//
// HOW MANY THE BOX HOLDS (W2-DESK, from Milestone 1: "the seal box reads as
// an icon toolbar"). What waits lies in ROWS, each a half step along from
// the one before it, the group in the middle of the box both ways, each a
// little off its line, as things tipped into a box lie (`shelfRows`, by the
// contract's named places, `DecorAnchor.places`). Each seal turns itself a
// little as it fell and wears a paper tag of its word under it (the seal's
// own, artifacts/seal/), so at full size a row is a seal, its tag and a
// tag's height of air, and the box is as deep as two of them. It holds
// `DESK_SHELF_HOLDS` so; when more wait (`daylightDeskArranged(name, {
// waiting })`), rows are added before anything is drawn smaller, laid for
// seals alone (a seal leaves its tag off where its neighbours lie too close
// for one, and shows it on a hover), as many rows as draw them largest, so
// nothing ever leaves the box, nothing lies over anything else, and what
// lies there is reached for at 44 px apart and more (W2-DESK fix round, from
// its judges: eighteen were drawn in two rows at half their size).
//
// WHEN NOTHING WAITS THE BOX IS SHUT (Milestone 1, layout B): its lid is
// down, so a set-out desk does not show an empty box. The box reads its own
// lid as the room changes (desk-scenery.ts): it lifts as something is
// carried toward the box and stays up while anything lies in it, and comes
// down when the box is empty. Where the camera does not take in the whole
// box (a phone, whose frame spots everything on the page), the box is not
// drawn at all, never a sliver of its rim at the edge.
//
// METRES. Every point is in metres from the middle of the room: x to the
// right, y up, z toward the viewer, as CT1 says. The sheet is about as wide
// as a writing pad (28 cm), the cigar about 12 cm, a seal 3 cm, the pen in
// its tray 16.5 cm across. The room is meant to be seen with the camera
// fitted to it (`DAYLIGHT_DESK_FRAMING`), so the picture is centred on the
// middle of what stands; both arrangements reach exactly as far right as the
// cigar reaches left, so the header stands in the middle (the spec measures
// it). The cigar's room ends where the header draws the journal's own name
// (W2-DESK: Milestone 1 measured the cigar 2.3 header sizes off the words),
// and the cigar lays its lit end beside the header's words itself, reading
// where the header is drawn (artifacts/cigar/, `DecorScene.headerSpan`).
//
// WHAT IT DRAWS OF ITSELF is the box (desk-scenery.ts): wood and paper, with
// a contact shadow under it that falls away from the key, as everything that
// rests has. That code is brought only when a room is made in this setting
// (`readyDaylightDesk`), so a hive that never opens the journal carries the
// record and nothing more. The setting cannot know what stands where or how
// each thing is shaped (a scenery is made with the libraries alone), so an
// artifact that rests paints its own contact shadow, as the pen and the
// sheet do.

import {
  DECOR_ROLES,
  type DecorAnchor, type DecorAnchors, type DecorContext, type DecorLight, type DecorPoint, type DecorRole,
  type DecorScenery, type DecorSetting, type DecorSettingRecord,
} from '../../kit/decor.js'
import { KEY_FROM } from '../../look/journal-look.js'
import type { DecorStageFraming } from '../../stage/decor-stage.js'
import { stageStandings, type StageArrival, type StageStanding } from '../../stage/stage-room.js'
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

// ── the box at the foot of the page ───────────────────────────────────

/**
 * Where the shelf is drawn: a box lying along x, its middle at `at` (`z` is
 * the top of its lining, what rests in it rests on), `length` along x and
 * `width` across, outside its walls; its walls `thickness` thick and
 * standing `wall` above the lining. `shut`, its lid is down: nothing waits
 * in it.
 */
export interface DeskTray {
  readonly at: DecorPoint
  readonly length: number
  readonly width: number
  readonly wall: number
  readonly thickness: number
  readonly shut?: boolean
}

/**
 * The box: from the cigar's left edge (-0.21) to 8 mm short of the pen's
 * tray, along the foot of the page, its middle level with the pen's. Its
 * lining lies where a seal's underside is when the seal stands at z = 0, so
 * what waits in it rests on it. Inside it is as deep as two rows of seals,
 * each with its tag under it and a tag's height of air under that, and as
 * three rows of seals drawn smaller and closer, when many wait (W2-DESK fix
 * round: it was as deep as two rows of seals and a tag, so a box fitted to
 * many could only shrink them along its length). Deeper, it and the pen
 * beside it stand 5 mm lower than they did, so the box stays clear of the
 * ashtray set out above its corner.
 */
export const DESK_BOX: DeskTray = Object.freeze({
  at: Object.freeze(from(-0.0865, -0.277, -0.004)),
  length: 0.247,
  width: 0.128,
  wall: 0.014,
  thickness: 0.007,
})

/** The floor of a box inside its walls, in metres: what lies in it lies here. */
export function trayInside(tray: DeskTray): { left: number; right: number; bottom: number; top: number } {
  const x = Math.max(0, tray.length / 2 - tray.thickness), y = Math.max(0, tray.width / 2 - tray.thickness)
  return { left: tray.at.x - x, right: tray.at.x + x, bottom: tray.at.y - y, top: tray.at.y + y }
}

/** How large one thing waiting in the box is drawn, at the most: a seal. */
export const SHELF_ROOM = 0.029
/** One of a seal's own units, in metres, where a seal is drawn at full size
 *  in the box (a seal is 2.2 of them across, artifacts/seal/). */
const SEAL_UNIT = SHELF_ROOM / 2.2
/** Along a row at full size, from one thing to the next, at the least: a
 *  seal's tag under it is wider than the seal (artifacts/seal/, `SEAL_TAG`,
 *  at most 3.6 of a seal's units, 4.7 cm here) and a few millimetres more. */
export const SHELF_PITCH_LEAST = 0.049
/** And at the most: a few in the box lie loosely, not a hand's width apart. */
const SHELF_PITCH_MOST = 0.056
/** How far below a seal's middle its tag reaches at full size, at the most
 *  (artifacts/seal/ `SEAL_TAG`: its top 0.8 of a unit down and 0.12 more,
 *  a line of the word and the wax over it, 1.11, the corner of the widest
 *  slip turned as far as a tag turns, and how far each lies off its row),
 *  and the air a tag's height keeps under it, in seal units; how far a
 *  seal's wax reaches above its middle. */
const TAG_REACH = 2.4
const TAG_AIR = 1.12
const WAX_REACH = 1.1
/** The same reaches in metres, at full size: below a seal's middle to its
 *  tag's foot, and above it to its wax. */
export const SHELF_TAG_REACH = TAG_REACH * SEAL_UNIT
export const SHELF_WAX_REACH = WAX_REACH * SEAL_UNIT
/** From the first row's middle to the next at full size: a seal's tag under
 *  it, a tag's height of air, and the next row's wax (W2-DESK fix round:
 *  the tags touched the row under them). */
export const SHELF_ROW_STEP = (TAG_REACH + TAG_AIR + WAX_REACH) * SEAL_UNIT
/** Fitted to more than it holds, a box's tags are left off (the seals tell
 *  for themselves, artifacts/seal/), so its rows are laid for seals alone:
 *  along a row, a seal and half of one; from row to row, a seal and four
 *  tenths, both of the room each is drawn at. */
const FITTED_PITCH = 1.5
const FITTED_ROW_STEP = 1.4
/** The room left between the rows and the box's walls. */
const SHELF_MARGIN = 0.003
/** How far each lies off its line, at the most, at full size: as it fell. */
const SHELF_NUDGE = Object.freeze({ x: 0.0008, y: 0.0006 })

/** The floor's room for rows inside a box, end to end and side to side. */
const rowLength = (tray: DeskTray): number => Math.max(0, tray.length - 2 * tray.thickness - 2 * SHELF_MARGIN)
const rowDepth = (tray: DeskTray): number => Math.max(0, tray.width - 2 * tray.thickness - 2 * SHELF_MARGIN)

/** How many lie in each of `rows` rows, `count` in them: the first rows
 *  take the odd ones. */
const rowCounts = (count: number, rows: number): number[] => {
  const across = Math.ceil(count / rows)
  return Array.from({ length: rows }, (_, row) => Math.max(0, Math.min(across, count - row * across)))
}

/** How many steps along a row the rows reach, each row after the first a
 *  half step along from the one before it. */
const rowSteps = (count: number, rows = 2): number => {
  const counts = rowCounts(count, rows)
  return Math.max(0, ...counts.map((n, row) => (n > 0 ? n - 1 + (row % 2 ? 0.5 : 0) : 0)))
}

/** How many a box holds in its two rows at full size. */
export const shelfHolds = (tray: DeskTray): number => {
  let count = 1
  while (rowSteps(count + 1) * SHELF_PITCH_LEAST + SHELF_ROOM <= rowLength(tray) + 1e-9) count++
  return count
}

/** How many the desk's box holds at full size: the eight seals and one more. */
export const DESK_SHELF_HOLDS = shelfHolds(DESK_BOX)

/** A small number from an index, -1 to 1, the same each time: how far a
 *  thing lies off its line. */
const nudge = (index: number, salt: number): number => {
  const s = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}

/** How a box lays `count` things fitted: in as many rows as draw them
 *  largest, along its length and across its depth alike, and how much
 *  smaller than their full size that is. */
function fittedRows(tray: DeskTray, count: number): { rows: number; scale: number } {
  let best = { rows: 2, scale: 0 }
  for (let rows = 2; rows <= Math.max(2, count); rows++) {
    const along = rowLength(tray) / ((rowSteps(count, rows) * FITTED_PITCH + 1) * SHELF_ROOM)
    const across = rowDepth(tray) / (((rows - 1) * FITTED_ROW_STEP + 1) * SHELF_ROOM)
    const scale = Math.min(1, along, across)
    if (scale > best.scale + 1e-9) best = { rows, scale }
    // More rows only ever make the depth the tighter of the two.
    if (across < along) break
  }
  return best
}

/**
 * The shelf's anchor for a box: `waiting` things laid in rows, each row
 * after the first a half step along, the first rows taking the odd ones,
 * the group in the middle of the box both ways, each a little off its line
 * (named places, read left to right along the first row, then the next).
 *
 * At full size (as many as it holds, `shelfHolds`) they lie in two rows,
 * each a seal's room, as loosely as the box allows, each row a seal, its
 * tag and a tag's height of air above the next. When more wait, ROWS ARE
 * ADDED BEFORE ANYTHING IS DRAWN SMALLER (W2-DESK fix round, from its
 * judges: eighteen in two rows were drawn at about half their size along
 * the box's length while its depth stood empty): they are laid for seals
 * alone, the tags left off, in as many rows as draw them largest, fitted
 * along the box's length and across its depth by whichever is the tighter.
 * Every one of them lies inside the box and none over another, however many
 * wait. What comes past the named places steps on along the last row.
 */
export function shelfRows(tray: DeskTray, waiting = 0): DecorAnchor {
  const count = Math.max(1, Math.floor(Number.isFinite(waiting) ? waiting : 0))
  const fits = count <= shelfHolds(tray)
  const { rows, scale } = fits ? { rows: 2, scale: 1 } : fittedRows(tray, count)
  const size = SHELF_ROOM * scale
  const steps = rowSteps(count, rows)
  const pitch = fits
    ? (steps > 0 ? Math.min(SHELF_PITCH_MOST, (rowLength(tray) - SHELF_ROOM) / steps) : 0)
    : FITTED_PITCH * size
  const counts = rowCounts(count, rows)
  const used = counts.filter(n => n > 0).length
  const rowStep = fits ? SHELF_ROW_STEP : FITTED_ROW_STEP * size
  // The group in the middle both ways: from the first row's wax to the last
  // row's tag (at full size) or wax (fitted).
  const above = (fits ? WAX_REACH * SEAL_UNIT : size / 2)
  const below = (fits ? TAG_REACH * SEAL_UNIT : size / 2)
  const top = tray.at.y + ((used - 1) * rowStep + below - above) / 2
  const first = tray.at.x - (steps * pitch) / 2
  const places: DecorPoint[] = []
  let index = 0
  counts.forEach((n, row) => {
    for (let along = 0; along < n; along++, index++) {
      places.push(Object.freeze(from(
        first + (along + (row % 2 ? 0.5 : 0)) * pitch + nudge(index, 1) * SHELF_NUDGE.x * scale,
        top - row * rowStep + nudge(index, 2) * SHELF_NUDGE.y * scale,
        0,
      )))
    }
  })
  return Object.freeze({
    at: places[0]!,
    room: Object.freeze({ x: size, y: size }),
    step: Object.freeze(from(pitch || size, 0, 0)),
    places: Object.freeze(places),
  })
}

// ── where things stand ────────────────────────────────────────────────

function anchor(at: DecorPoint, room: { x: number; y: number }, step?: DecorPoint): DecorAnchor {
  return Object.freeze(step
    ? { at: Object.freeze(at), room: Object.freeze(room), step: Object.freeze(step) }
    : { at: Object.freeze(at), room: Object.freeze(room) })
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

/** The pen in its tray, at full length, beside the box at the foot of the
 *  page: its right edge as far right as the cigar's left edge is left. Its
 *  room is the tray's own shape (the pen lies on a diagonal, its cap beside
 *  it), so the pen is drawn at nine tenths of its own size and more. */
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

/** Every place, the shelf's row in the box among them. */
function anchorsWith(shelf: DecorAnchor): DecorAnchors {
  return Object.freeze({
    'header': HEADER,
    'beside-header': BESIDE_HEADER,
    'surface': SURFACE,
    'tool': TOOL,
    'seal': SEALS,
    'prop': PROP,
    'stack': STACK,
    'press': PRESS,
    'frame': FRAME,
    'shelf': shelf,
  })
}

/** The arrangements kept for this setting, by name. */
export const DESK_ARRANGEMENT_NAMES = ['composed', 'set-out'] as const
export type DeskArrangementName = (typeof DESK_ARRANGEMENT_NAMES)[number]

/** One arrangement of the desk: what it is called, which roles it sets out,
 *  where each role and the shelf stand, and where the shelf is drawn. */
export interface DeskArrangement {
  readonly name: DeskArrangementName
  readonly label: string
  readonly labelKey: string
  /** The roles set out at their anchors. Everything else waits on the shelf. */
  readonly setOut: readonly DecorRole[]
  readonly anchors: DecorAnchors
  readonly tray: DeskTray
}

/** The composition: the header, the cigar, the sheet, and the pen beside the
 *  box; everything else waits in the box. The roles that wait keep their
 *  places all the same (the contract asks one for every role): where each is
 *  stood when it is set out. */
const COMPOSED: DeskArrangement = Object.freeze({
  name: 'composed',
  label: ENGLISH['journal.setting.daylight-desk.composed'],
  labelKey: 'journal.setting.daylight-desk.composed',
  setOut: Object.freeze(['header', 'beside-header', 'surface', 'tool'] as DecorRole[]),
  anchors: anchorsWith(shelfRows(DESK_BOX, DESK_SHELF_HOLDS)),
  tray: DESK_BOX,
})

/** The full desk: every role at its own place around the sheet; what has no
 *  place of its own (a second prop, a second tool) lies in the box. */
const SET_OUT: DeskArrangement = Object.freeze({
  name: 'set-out',
  label: ENGLISH['journal.setting.daylight-desk.set-out'],
  labelKey: 'journal.setting.daylight-desk.set-out',
  setOut: Object.freeze([...DECOR_ROLES]),
  anchors: anchorsWith(shelfRows(DESK_BOX, DESK_SHELF_HOLDS)),
  tray: DESK_BOX,
})

/** Both arrangements, by name. */
export const DESK_ARRANGEMENTS: Readonly<Record<DeskArrangementName, DeskArrangement>> = Object.freeze({
  'composed': COMPOSED,
  'set-out': SET_OUT,
})

/** The arrangement the journal opens in: jwize's composition (D-27). */
export const DESK_ARRANGEMENT_DEFAULT: DeskArrangementName = 'composed'

export const isDeskArrangement = (name: unknown): name is DeskArrangementName =>
  typeof name === 'string' && (DESK_ARRANGEMENT_NAMES as readonly string[]).includes(name)

// ── the setting ───────────────────────────────────────────────────────

/** The daylight desk in one of its arrangements: a setting by the contract,
 *  with what it sets out and which arrangement it is. */
export type DaylightDeskSetting = DecorSetting & {
  readonly arrangement: DeskArrangementName
  /** The roles set out at their anchors; everything else waits on the shelf
   *  (`deskStandings`). */
  readonly setOut: readonly DecorRole[]
  /** How many its box's two rows are laid for. */
  readonly waiting: number
  /** Its box's lid is down: nothing waits in it. */
  readonly shut: boolean
}

/** What the setting draws of itself, once its code is here. */
type SceneryMaker = (context: DecorContext, tray: DeskTray, room: DecorSettingRecord) => DecorScenery

let maker: SceneryMaker | null = null
let bringing: Promise<SceneryMaker> | null = null

/**
 * Bring what the desk draws of itself (desk-scenery.ts), once. A room made
 * after this has resolved draws its box from its first frame; whoever makes
 * a stage in this setting awaits it first. One that fails is forgotten, so
 * the next asking tries again; the room stands without its box meanwhile.
 */
export function readyDaylightDesk(): Promise<void> {
  bringing ??= import('./desk-scenery.js')
    .then(module => (maker = module.makeDeskScenery))
    .catch((error: unknown) => {
      bringing = null
      throw error
    })
  return bringing.then(() => undefined)
}

/** Whether what the desk draws of itself is here (`readyDaylightDesk`). */
export const daylightDeskReady = (): boolean => !!maker

/**
 * The scenery of one arrangement. With its code here it is made at once.
 * Asked before (a room made without awaiting `readyDaylightDesk`), it is an
 * empty node at once and the box is laid in it when the code arrives,
 * unless the room has been let go by then. It never makes a room wait.
 */
function deskMake(tray: DeskTray, room: () => DecorSettingRecord): (context: DecorContext) => DecorScenery {
  return context => {
    if (maker) return maker(context, tray, room())
    const node = new context.p3d.Container3D()
    let inner: DecorScenery | null = null
    let gone = false
    readyDaylightDesk().then(() => {
      if (gone || !maker) return
      inner = maker(context, tray, room())
      node.addChild(inner.node)
    }).catch((error: unknown) => { console.warn('[daylight-desk] the box could not be brought:', error) })
    return {
      node,
      update(seconds: number, time: number): void { inner?.update?.(seconds, time) },
      dispose(): void {
        if (gone) return
        gone = true
        try { inner?.dispose() } catch (error) { console.warn('[daylight-desk] the box did not let go cleanly:', error) }
        try { node.destroy({ children: true }) } catch { /* already gone */ }
      },
    }
  }
}

const arranged = new Map<string, DaylightDeskSetting>()

/** How a stage in the desk asks for it fitted to its cast. */
export interface DeskArrangedOptions {
  /** How many will wait in the box (`deskStandings`, counted at the shelf):
   *  its two rows are laid for that many, at full size up to
   *  `DESK_SHELF_HOLDS` and fitted past it. None, the box is shut. Left
   *  out, the rows are laid for `DESK_SHELF_HOLDS` and the box is open. */
  readonly waiting?: number
}

/**
 * The daylight desk in an arrangement (left out, the composition), with its
 * box's rows laid for how many wait, and its lid down when none do. The
 * same setting either way: one word, one light, one ground, one exposure,
 * one look. The same object is answered each time the same is asked for;
 * not told how many wait, and told the box's own count, it is the one
 * setting of that arrangement.
 */
export function daylightDeskArranged(name: DeskArrangementName = DESK_ARRANGEMENT_DEFAULT, options: DeskArrangedOptions = {}): DaylightDeskSetting {
  const known = isDeskArrangement(name) ? name : DESK_ARRANGEMENT_DEFAULT
  const told = Number.isFinite(Number(options.waiting)) && options.waiting !== undefined && options.waiting !== null
  const asked = told ? Math.max(0, Math.floor(Number(options.waiting))) : DESK_SHELF_HOLDS
  const shut = told && asked === 0
  const waiting = shut ? DESK_SHELF_HOLDS : asked
  const key = shut ? `${known}:shut` : `${known}:${waiting}`
  const kept = arranged.get(key)
  if (kept) return kept
  const arrangement = DESK_ARRANGEMENTS[known]
  const anchors = waiting === DESK_SHELF_HOLDS ? arrangement.anchors : anchorsWith(shelfRows(arrangement.tray, waiting))
  const tray: DeskTray = shut ? Object.freeze({ ...arrangement.tray, shut: true }) : arrangement.tray
  const setting: DaylightDeskSetting = Object.freeze({
    name: DAYLIGHT_DESK_NAME,
    label: ENGLISH[DAYLIGHT_DESK_LABEL_KEY],
    labelKey: DAYLIGHT_DESK_LABEL_KEY,
    light: DAYLIGHT_LIGHT,
    ground: Object.freeze({ color: 'ground' as const }),
    exposure: DAYLIGHT_EXPOSURE,
    anchors,
    // The daylight look is the base look: nothing is laid over it.
    look: Object.freeze({}),
    traits: Object.freeze([] as string[]),
    arrangement: known,
    setOut: arrangement.setOut,
    waiting,
    shut,
    make: deskMake(tray, () => setting),
  })
  arranged.set(key, setting)
  return setting
}

/** The default setting, in jwize's composition. */
export const daylightDesk: DaylightDeskSetting = daylightDeskArranged()

// ── who stands where ──────────────────────────────────────────────────

/**
 * Where each arrival stands in an arrangement: what the arrangement sets out
 * stands at its role's anchor by the contract's rule (the first in a role
 * keeps it, a stepped anchor takes a row, what has no room waits on the
 * shelf); everything else waits on the shelf, in the order it arrived. A
 * setting that names nothing set out sets out every role, as the contract's
 * rule alone does.
 */
export function deskStandings(
  arrivals: readonly StageArrival[],
  setting: { readonly anchors: Partial<DecorAnchors>; readonly setOut?: readonly DecorRole[] },
): Map<string, StageStanding> {
  const out = setting.setOut
  const waiting = (role: DecorRole | undefined): boolean => !!out && (!role || !out.includes(role))
  return stageStandings(arrivals.map(({ name, role }) => ({ name, role: waiting(role) ? undefined : role })), setting.anchors)
}

/** How many of these arrivals wait in the box in an arrangement: what a
 *  stage asks the desk to be fitted to (`daylightDeskArranged`). */
export function deskWaiting(arrivals: readonly StageArrival[], name: DeskArrangementName = DESK_ARRANGEMENT_DEFAULT): number {
  let count = 0
  for (const stand of deskStandings(arrivals, daylightDeskArranged(name)).values()) if (stand.anchor === 'shelf') count++
  return count
}
