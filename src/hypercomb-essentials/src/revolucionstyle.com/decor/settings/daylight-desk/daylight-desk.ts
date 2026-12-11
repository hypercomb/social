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
// HOW MANY THE BOX HOLDS. At full size it holds `DESK_SHELF_HOLDS`, in one
// row along its middle, each a seal's size and a little apart. When more
// wait than that, the row is fitted to them (`shelfRow`, and
// `daylightDeskArranged(name, { waiting })`): each is drawn smaller and
// closer, so nothing ever leaves the box and nothing lies over anything else.
// The box is as deep as two rows; laying the whole roster at full size in
// two rows, each thing turned a little as it fell, needs places the contract
// cannot say yet (a stepped anchor is one straight line), and is asked for
// as a revision of it (CT1).
//
// METRES. Every point is in metres from the middle of the room: x to the
// right, y up, z toward the viewer, as CT1 says. The sheet is about as wide
// as a writing pad (28 cm), the cigar about 12 cm, a seal 3 cm, the pen in
// its tray 16.5 cm across. The room is meant to be seen with the camera
// fitted to it (`DAYLIGHT_DESK_FRAMING`), so the picture is centred on the
// middle of what stands; both arrangements reach exactly as far right as the
// cigar reaches left, so the header stands in the middle (the spec measures
// it).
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
 * Where the shelf is drawn: an open box lying along x, its middle at `at`
 * (`z` is the top of its lining, what rests in it rests on), `length` along
 * x and `width` across, outside its walls; its walls `thickness` thick and
 * standing `wall` above the lining.
 */
export interface DeskTray {
  readonly at: DecorPoint
  readonly length: number
  readonly width: number
  readonly wall: number
  readonly thickness: number
}

/**
 * The box: from the cigar's left edge (-0.237) to 8 mm short of the pen's
 * tray, along the foot of the page, its middle level with the pen's. Its
 * lining lies where a seal's underside is when the seal stands at z = 0, so
 * what waits in it rests on it. Inside it is as deep as two rows of seals.
 */
export const DESK_BOX: DeskTray = Object.freeze({
  at: Object.freeze(from(-0.0865, -0.272, -0.004)),
  length: 0.301,
  width: 0.075,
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
/** The room left between two things in the row, at full size. */
const SHELF_GAP = 0.002
/** The room left between the row's ends and the box's end walls. */
const SHELF_MARGIN = 0.003

/** The length of the row inside a box, end to end. */
const rowLength = (tray: DeskTray): number => Math.max(0, tray.length - 2 * tray.thickness - 2 * SHELF_MARGIN)

/** How many a box holds in its row at full size. */
export const shelfHolds = (tray: DeskTray): number =>
  Math.max(1, Math.floor((rowLength(tray) - SHELF_ROOM) / (SHELF_ROOM + SHELF_GAP) + 1e-9) + 1)

/** How many the desk's box holds at full size: the eight seals and one more. */
export const DESK_SHELF_HOLDS = shelfHolds(DESK_BOX)

/**
 * The shelf's anchor for a box: one row along its middle, left to right,
 * each a seal's size and a little apart. When more are `waiting` than it
 * holds at that size, the row is fitted to them: each smaller, the gaps in
 * proportion, the first and the last as far out as at full size. So every
 * one of them lies inside the box and none lies over another, however many
 * wait.
 */
export function shelfRow(tray: DeskTray, waiting = 0): DecorAnchor {
  const length = rowLength(tray)
  const count = Math.max(1, Math.floor(Number.isFinite(waiting) ? waiting : 0))
  const full = count <= shelfHolds(tray)
  // Fitted: count sizes and count - 1 gaps (in proportion) fill the row.
  const size = full ? SHELF_ROOM : length / (count + (count - 1) * (SHELF_GAP / SHELF_ROOM))
  const step = full ? SHELF_ROOM + SHELF_GAP : size * (1 + SHELF_GAP / SHELF_ROOM)
  const first = tray.at.x - length / 2 + size / 2
  return anchor(from(first, tray.at.y, 0), { x: size, y: size }, from(step, 0, 0))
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
 *  seconds: "the smoke has crossed"). Its room ends half a centimetre short
 *  of the header's, so the two never stand over each other, and is 12.2 cm
 *  long: the default robusto at nine tenths of its own size and more, every
 *  longer vitola drawn within the same room. A cigar lying below the
 *  header's line was tried first (W1-19 round 1): its smoke drifted along
 *  under the rule and never met a letter. The sheet is below, with room
 *  between it and the header for the plume to thin out. */
const HEADER = anchor(from(0, 0.175, 0), { x: 0.22, y: 0.05 })
const BESIDE_HEADER = anchor(from(-0.176, 0.172, 0), { x: 0.122, y: 0.045 })
const SURFACE = anchor(from(0, -0.05, 0), { x: 0.28, y: 0.3 })

/** The pen in its tray, at full length, beside the box at the foot of the
 *  page: its right edge as far right as the cigar's left edge is left. Its
 *  room is the tray's own shape (the pen lies on a diagonal, its cap beside
 *  it), so the pen is drawn at nine tenths of its own size and more. */
const TOOL = anchor(from(0.1545, -0.272, 0), { x: 0.165, y: 0.12 })

/** The places a role has when it is set out, the same in both arrangements:
 *  the seals in a slanting line left of the sheet, under the cigar, a
 *  seal's room and a few millimetres apart, each a little nearer the sheet
 *  than the last; the ashtray or the glass under them; the stamp right of
 *  the header; the earlier sheets, fanned, and the photo frame down the
 *  right, each a little off the line of the others. */
const SEALS = anchor(from(-0.205, 0.112, 0), { x: 0.03, y: 0.03 }, from(0.003, -0.034, 0))
const PROP = anchor(from(-0.19, -0.178, 0), { x: 0.06, y: 0.06 })
const PRESS = anchor(from(0.183, 0.17, 0), { x: 0.05, y: 0.05 })
const STACK = anchor(from(0.192, 0.052, 0), { x: 0.07, y: 0.09 }, from(0.004, -0.004, 0.0015))
const FRAME = anchor(from(0.186, -0.125, 0), { x: 0.07, y: 0.09 })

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
  anchors: anchorsWith(shelfRow(DESK_BOX)),
  tray: DESK_BOX,
})

/** The full desk: every role at its own place around the sheet; what has no
 *  place of its own (a second prop, a second tool) lies in the box. */
const SET_OUT: DeskArrangement = Object.freeze({
  name: 'set-out',
  label: ENGLISH['journal.setting.daylight-desk.set-out'],
  labelKey: 'journal.setting.daylight-desk.set-out',
  setOut: Object.freeze([...DECOR_ROLES]),
  anchors: anchorsWith(shelfRow(DESK_BOX)),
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
  /** How many its box's row is fitted to: `DESK_SHELF_HOLDS`, or more. */
  readonly waiting: number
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
  /** How many will wait in the box (`deskStandings`, counted at the shelf).
   *  Up to `DESK_SHELF_HOLDS` the row is at full size; past it, fitted. */
  readonly waiting?: number
}

/**
 * The daylight desk in an arrangement (left out, the composition), with its
 * box's row fitted to how many wait. The same setting either way: one word,
 * one light, one ground, one exposure, one look. The same object is
 * answered each time the same is asked for, and up to what the box holds at
 * full size, that is the one setting of that arrangement.
 */
export function daylightDeskArranged(name: DeskArrangementName = DESK_ARRANGEMENT_DEFAULT, options: DeskArrangedOptions = {}): DaylightDeskSetting {
  const known = isDeskArrangement(name) ? name : DESK_ARRANGEMENT_DEFAULT
  const asked = Math.floor(Number(options.waiting) || 0)
  const waiting = Math.max(DESK_SHELF_HOLDS, asked)
  const key = `${known}:${waiting}`
  const kept = arranged.get(key)
  if (kept) return kept
  const arrangement = DESK_ARRANGEMENTS[known]
  const anchors = waiting > DESK_SHELF_HOLDS ? anchorsWith(shelfRow(arrangement.tray, waiting)) : arrangement.anchors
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
    make: deskMake(arrangement.tray, () => setting),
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
