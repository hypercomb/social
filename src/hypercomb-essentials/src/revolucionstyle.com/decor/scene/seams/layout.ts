// revolucionstyle.com/decor/scene/seams/layout.ts
//
// SEAM (CT11): each role to its place, the holders, and the shelf. Owner
// once its stage starts: W1-01; the room arranged with holders: W3-R10.
//
// Two ways to lay a scene out, as the stage's camera stands
// (stage/decor-stage.ts `DecorStageFraming`):
//
// THE PAGE (today's, and the stage's own unless a setting says otherwise):
// the journal's words centred on the page, and the artifact that stands
// beside the header (CT1 role `beside-header`), small, to their left as the
// journal's symbol (jwize, 2026-12-05); under the line, the rest take what
// is left, and what is carried about stands on a shelf down the right side,
// each with its name. Every artifact shares the one surface, so smoke is
// never cut off and crosses in front of the words. A lone artifact (a tile
// that IS a decoration) is left to fill the room.
//
// THE ROOM: each artifact stands at its role's anchor in the setting, by the
// rule of CT1 (stage/stage-room.ts `stageStandings`): the first in a role
// keeps the anchor, a row takes a row, and what has no room waits on the
// shelf. The stage says where on the surface each one falls, so a writing
// box or a name can be laid beside it, and the camera is fitted to the room.
//
// THE ROOM ARRANGED WITH HOLDERS (W3-R10; documentation/journal-traits-and-
// units.md section 5, Option A, which amends D-27). A HOLDER is whatever
// lends seats a guest can be stood in (kit/decor.ts `DecorSeat`: the box,
// the tray, the drawer, or any artifact a module adds that holds things); a
// seat that ASKS for its own guest (the humidor's cigars) lends none, so a
// thing whose seats all ask is a guest like any other. Nothing here knows a
// holder by its word. A room says two things for them, as data on its setting:
//   `held`   the roles whose things wait in a holder that takes them, until
//            a hand sets them out (the daylight desk: the seals, the props,
//            the stack and the frame);
//   `holds`  what each place of the holders' own anchor is for, by the role
//            a holder's seats take first (the desk: the seals' box on the
//            left, the tools' tray on the right, and the drawer, which takes
//            anything, under the sheet).
// What waits is SEATED by the stage's own rule (stage-room.ts
// `stageSeatings`, first come first seated), the seats that take only some
// things offered before those that take anything, so a seal finds the box
// and a cutter the tray before the drawer takes the rest. A guest keeps the
// seat it sits in while that seat still takes it, so nothing shuffles when
// one is taken out. What no holder takes waits on the shelf.
//
// DRAG IT OUT AND IT STAYS. A guest a hand carries out of its holder and
// lets go over the bare room is set out by the stage at its own role's
// anchor (`onSeated` says so); from then on it stands there, at every size
// of the window, until a hand puts it back in a holder. Which things a hand
// set out is KEPT ON THE JOURNAL'S OWN TILE: the `setting` tile, the one the
// room is chosen on, read and kept through that trait's one record and its
// one schema (settings/pick/setting-word.ts `SETTING_RECORD`; its field
// `out`, the words set out, beside `room`), so choosing a room keeps what a
// hand set out and a hand setting one out keeps the room (kit/settings/
// decor-settings.ts reads and keeps it, a new document and a commit, so undo
// comes free). There is no second schema: what the trait's schema does not
// name is not kept. A journal with no `setting` tile yet gets one when a
// hand sets a thing out, exactly as it does when the participant chooses a
// room (settings/pick/setting-choice.ts, "making the tile, on the press"):
// their own gesture, by the shell's own create commit, in the journal they
// stand in; then what was set out is kept on it. Where no tile can be made
// (no command line to take the create) it stands out while the scene does.
// Putting the last thing back makes no tile: there is nothing to keep.
//
// ONLY A HAND SETS A THING OUT. The stage also says a guest left its seat
// when nobody's hand moved it: its seat is gone (a holder offering fewer
// places, swapped for other code by its tile, D-38) or its holder did not
// come back after the context was lost. Such a guest is not kept as set out:
// it goes back into whatever holder takes it the next time the room is laid.
// The stage may say which it was (a fourth word, `hand` or `gone`); where it
// does not, a guest whose holder still stands and still offers the seat it
// sat in was taken out by a hand, and any other was not.
//
// ON A NARROW SURFACE (a phone, a tablet held upright) nothing is seated:
// no holder can be drawn there at a size what it holds can be read or
// pressed, so everything stands at a finger's size as the narrow seam lays
// it (narrow/narrow-plan.ts), and a guest that sat in the room stands on its
// own again (the stage's last word wins).
//
// A HOLDER WITH NOTHING TO HOLD IS SET ASIDE. A thing that holds things of a
// kind (its lent seats take a role, or anything: the box, the tray, the
// drawer; never the ashtray, whose rest takes one word, a cigar) has nothing
// to do in a room laid with no place for its kind (the full desk, the
// evening lounge) or on a narrow surface, where nothing is seated: an empty
// box standing on a shelf is a box to open and find nothing in. There it is
// set aside (`aside`), drawn nowhere and pressed nowhere, where the stage
// can set a thing aside (`DecorStage.aside`); a stage that cannot stands it
// on the shelf as before. In a room that keeps a place for its kind it
// stands even when every guest was taken out, so a hand can put one back.
//
// THE PRESS'S CARD IS BROUGHT NEAR TO BE READ. The thing that posts (the
// contract's `press` role: the stamp) stands at the size its place keeps
// for it, where the card it turns up says who can read the entry in words
// a few pixels high and offers its choices a few pixels across (Milestone
// 2: its card 28 px wide at 375, its choices under the reach pad; at 1440,
// words of 2 to 4 px). So while its card is up it is BROUGHT TOWARD THE
// READER by the stage's own `bring`, as the writing box brings the sheet:
// over the sheet, as wide as its card can be read and its choices pressed
// at (at least `NEAR_LEAST` px, never more than `NEAR_MOST` of the
// surface), kept whole on the surface; and sent home when its card is
// turned down, on Escape, and when the room is laid for another stage.
// Where it stands is not changed (the stage keeps it at its place for the
// keys and the reach layer), and a press on the card brought near is a
// press on the card. It is told by the press's own words on the bus
// (artifacts/stamp/stamp-press.ts: `open`, the card turned up; `shut`, the
// card turned down), said here as words, as the post seam says them
// (seams/post-press.ts), so the layout never loads an artifact's code
// (D-38); the thing is found by its role, never by its word.
//
// Laid out in two steps: `arrange` measures and says where everything goes,
// `show` puts it there. Between the two the narrow seam may rearrange it.
//
// A NAME BESIDE WHAT IT NAMES (what waits on the shelf) is laid only where
// it has room: never over another thing, never past the surface's edge
// (Milestone 2 at 1440: the names beside the box lay over each other and
// were cut), measured as the page sets it, not guessed. The shelf is named
// whole or not at all, so it never reads as a half-labelled menu. A thing
// that wears its own name is given none beside it: a seal carries its tag
// (artifacts/seal/), in its row and on the shelf alike, and a second name
// beside it only says the same word twice. It is said in the hive's
// language where the artifact gives a key for it (`labelKey`), and is the
// artifact's own label otherwise.
// Its colour and type are the look's (look/journal-look.ts), read through the
// variables the frame sets on the surface, so the names follow the setting.
// A name is a caption, so its ink is the quiet one. Where the frame has set
// no variables (the dim frame of 2026-12-08 sets none), it is the evening
// look's quiet ink, the dim frame's own, so a name is never left without one.

import { EffectBus } from '@hypercomb/core'
import { DECOR_SHELF, anchorHolds, type DecorAnchorName, type DecorRole, type DecorSeat } from '../../kit/decor.js'
import { decorSettings } from '../../kit/settings/decor-settings.js'
import { EVENING_LOOK, TYPE_FAMILY, lookVar, type Hex, type LookToken } from '../../look/journal-look.js'
import { SETTING_RECORD, SETTING_WORD } from '../../settings/pick/setting-word.js'
import type { DecorSpot, DecorStage } from '../../stage/decor-stage.js'
import { stageSeatings, type StageArrival, type StageSeatOffer, type StageSeating, type StageStanding } from '../../stage/stage-room.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { isNarrow } from '../narrow/narrow-plan.js'
import { layRows } from '../narrow/rows.js'
import { takeEscape } from '../reach/reach-escape.js'
import { sceneSheet } from '../scene-host.js'
import { journalDoorRefuses } from '../../../journal/door/door-reads.js'
import { sceneEntry } from './entry.js'

export type SceneSpot = DecorSpot

/** What the layout reads and writes: the surface, the header on it, the
 *  stage, and what the registry says of each artifact. A stage that says
 *  nothing of its framing reads the page; one that offers no seats has no
 *  holders. */
export interface SceneRoom {
  readonly host: HTMLElement
  readonly header: HTMLElement
  readonly stage: Pick<DecorStage, 'names' | 'shape' | 'portable' | 'spot'>
    & Partial<Pick<DecorStage, 'framing' | 'setting' | 'stand' | 'foresee' | 'seats' | 'seat' | 'seatOf' | 'spotOf' | 'onSeated' | 'bring' | 'set'>>
    & { aside?(name: string): void }
  /** Where an artifact belongs in a room. */
  roleOf(name: string): DecorRole | undefined
  /** What an artifact is called, and what a press on it does; each with the
   *  key it is said by in other languages, where it gives one. */
  named(name: string): { readonly label: string; readonly labelKey?: string; readonly hint?: string; readonly hintKey?: string } | undefined
}

/** Where one artifact goes, and where its name is shown beside it on the
 *  shelf when there is room for names. Stood in a room, also the anchor it
 *  stands at and its place in that anchor's row; seated, the holder and the
 *  seat it sits in (its spot is then where its holder falls). */
export interface ScenePlacement {
  readonly name: string
  readonly spot: SceneSpot
  readonly label?: { readonly x: number; readonly y: number; readonly size: number }
  readonly standing?: StageStanding
  readonly sits?: StageSeating
}

export interface SceneArrangement {
  /** The header's left edge. */
  readonly headerLeft: number
  /** Every artifact placed, in the order it is put down. */
  readonly placements: readonly ScenePlacement[]
  /** The shelf's names are this arrangement's: a name shown that it does not
   *  place is taken away. A lone artifact has no shelf and leaves them. */
  readonly shelved: boolean
  /** What is set aside, drawn nowhere and pressed nowhere: a holder with
   *  nothing to hold where it is laid (see the head). Placed nowhere. */
  readonly aside?: readonly string[]
}

export interface SceneLayout {
  /** Where everything goes on the surface as it measures now; nothing while
   *  it has no size. */
  arrange(room: SceneRoom): SceneArrangement | null
  /** Put everything where the arrangement says, keeping each artifact's spot
   *  in `spots` so a writing box or a panel can be laid beside it. */
  show(room: SceneRoom, arrangement: SceneArrangement, spots: Map<string, SceneSpot>): void
  /** Where each arrival goes in a room with holders (`RoomPlacesAsked`): the
   *  layout's whole rule, without a stage. */
  places(asked: RoomPlacesAsked): RoomPlaces
}

/** What a room says of its holders, beside its anchors (see the head). */
export interface RoomHolding {
  readonly held?: readonly DecorRole[]
  readonly holds?: readonly (DecorRole | null)[]
}

/** What the room's rule is asked with. */
export interface RoomPlacesAsked {
  readonly arrivals: readonly StageArrival[]
  readonly anchors: Partial<Record<DecorAnchorName, { readonly step?: unknown; readonly places?: readonly unknown[] }>>
  readonly holding: RoomHolding
  /** The seats each holder offers; none, it is no holder. */
  readonly seatsOf: (name: string) => readonly DecorSeat[]
  /** Where each already sits. */
  readonly sitting?: (name: string) => StageSeating | null
  /** What a hand set out. */
  readonly out?: ReadonlySet<string>
  /** Nothing is seated (a narrow surface). */
  readonly unseated?: boolean
  /** A thing can be set aside (the stage's `aside`): a holder with nothing
   *  to hold here is, and stands nowhere. Left out, it stands on the shelf. */
  readonly setsAside?: boolean
}

/** Where each goes: who stands where, who sits where, which are holders,
 *  and which are set aside. */
export interface RoomPlaces {
  readonly standings: Map<string, StageStanding>
  readonly seated: Map<string, StageSeating>
  readonly hosts: string[]
  readonly aside: string[]
}

/** Names are shown beside what they name only on a surface wider than this. */
const NAMES_FROM = 620
/** How wide a name is set, of its size, a letter, where the page cannot
 *  measure it (no layout engine): the look's serif in capitals, about 0.75
 *  to 0.8 of its size, and its letter spacing (`LAYOUT_CSS`, .14em), with
 *  room over. Where the page can, the name is measured as it is set. */
const NAME_LETTER = 0.95
/** The roles whose things wear their own name. */
const OWN_NAME: readonly DecorRole[] = ['seal']

/** Where a name goes beside what it names, and how large. */
const nameBeside = (spot: SceneSpot): NonNullable<ScenePlacement['label']> =>
  ({ x: spot.x + spot.width * 0.75, y: spot.y, size: Math.max(11, spot.width * 0.3) })

/** A word of the journal, or what was given where it has none. */
const said = (key: string | undefined, given: string): string => {
  if (!key) return given
  const word = journalWord(key)
  return word && word !== key ? word : given
}

// ── what a hand set out, kept on the journal's tile ───────────────────

/** The field of the journal's `setting` trait that says what a hand set
 *  out: the trait's one schema names it (settings/pick/setting-word.ts
 *  `SETTING_SCHEMA`), and it is read and kept through that record only. */
const OUT_FIELD = 'out'

/** Make the journal's `setting` tile where the participant stands, by the
 *  shell's own create commit: the one a room chosen takes (setting-choice.ts
 *  `createInHive`), brought only when a tile is to be made. */
const makeSettingTile = async (): Promise<boolean> =>
  (await import('../../../../commands/trait-read.js')).createTile(SETTING_WORD)

const WORD = /^[a-z0-9][a-z0-9.-]*$/i
/** The words a kept `out` field says, each once. */
const outWords = (text: unknown): string[] =>
  [...new Set(String(text ?? '').split(/\s+/).filter(word => WORD.test(word)))]

/** What a hand set out, by the journal's route; what has been read. */
const setOut = new Map<string, Set<string>>()
const reading = new Map<string, Promise<void>>()
/** Where each stage was last shown, so a keep read late can lay it again. */
const shown = new WeakMap<object, { room: SceneRoom; spots: Map<string, SceneSpot> }>()
/** Why a guest left its seat, where the stage says: a hand took it out, or
 *  its seat is gone. */
type LeftBy = 'hand' | 'gone'
/** What the stage says when a guest is seated or leaves its seat. */
type SeatedHeard = (guest: string, host: string | null, seat: string | null, by?: LeftBy) => void
/** The hand each stage is told of, so it is set once and never over another's. */
const heard = new WeakMap<object, SeatedHeard>()
/** Where each guest of a stage last sat, as the layout seated it or the
 *  stage said: what tells a hand's move from a seat that went. */
const satIn = new WeakMap<object, Map<string, StageSeating>>()
const satOf = (stage: object): Map<string, StageSeating> => {
  let sat = satIn.get(stage)
  if (!sat) satIn.set(stage, (sat = new Map()))
  return sat
}

const routeHere = (): string[] => {
  try { return sceneEntry.at() } catch { return [] }
}
const outAt = (route: readonly string[]): Set<string> => {
  const key = route.join('/')
  let out = setOut.get(key)
  if (!out) setOut.set(key, (out = new Set()))
  return out
}

/** Lay the room out again where a stage was last shown, on a surface wide
 *  enough to seat anything (a narrow one is the narrow seam's to lay). */
function layAgain(stage: object): void {
  const last = shown.get(stage)
  if (!last || !last.room.host.isConnected) return
  const again = sceneLayout.arrange(last.room)
  if (again && !isNarrow(last.room.host.clientWidth, last.room.host.clientHeight)) sceneLayout.show(last.room, again, last.spots)
}

/** Read what the journal keeps set out, once a journal; a read that changes
 *  it lays the room out again where it was shown. Never throws. */
function readOut(route: readonly string[], stage: object): void {
  const key = route.join('/')
  if (reading.has(key)) return
  reading.set(key, decorSettings.read(route, SETTING_RECORD).then(read => {
    const kept = outWords((read.props as Readonly<Record<string, unknown>>)[OUT_FIELD])
    const out = outAt(route)
    const same = kept.length === out.size && kept.every(word => out.has(word))
    if (same) return
    out.clear()
    for (const word of kept) out.add(word)
    layAgain(stage)
  }).catch(() => undefined))
}

/** Why a guest that sat at `was` left its seat: as the stage says, where it
 *  says; else a hand, where its holder still stands and still offers that
 *  seat (a hand lifted it out of a place that is still there), and a seat
 *  that went where not (a holder offering fewer places, swapped for other
 *  code, or not back after the context was lost). Not knowing where it sat,
 *  a hand: the stage says a guest left only when it sat. */
function leftBy(stage: SceneRoom['stage'], was: StageSeating | undefined, by: LeftBy | undefined): LeftBy {
  if (by === 'hand' || by === 'gone') return by
  if (!was) return 'hand'
  if (!stage.names.includes(was.host)) return 'gone'
  return (stage.seats?.(was.host) ?? []).some(seat => seat.name === was.seat) ? 'hand' : 'gone'
}

/** The keeps of each journal, one after another: two hands in a breath
 *  never make the tile twice, and the last word is the one kept. */
const keeping = new Map<string, Promise<void>>()

/** Keep what is set out on the journal's tile, beside the room it keeps: a
 *  hand set it out, so where the journal has no `setting` tile yet one is
 *  made, as a room chosen makes it, and it is kept there. Nothing is said;
 *  where no tile can be made it stands out while the scene does. */
function keepOut(route: readonly string[]): void {
  // A door reads only: a guest set out there is not kept, and no tile is made.
  if (journalDoorRefuses('keep')) return
  const key = route.join('/')
  const keepNow = async (): Promise<void> => {
    const words = [...outAt(route)].sort().join(' ')
    const kept = await decorSettings.keep(route, SETTING_RECORD, { [OUT_FIELD]: words })
    if (kept.kept || kept.why !== 'no-tile' || !words) return
    if (await makeSettingTile().catch(() => false)) await decorSettings.keep(route, SETTING_RECORD, { [OUT_FIELD]: words })
  }
  const next = (keeping.get(key) ?? Promise.resolve()).then(keepNow).catch(() => undefined)
  keeping.set(key, next)
}

// ── the press's card, brought near ─────────────────────────────────────

/** The press's own words on the bus (artifacts/stamp/stamp-press.ts). */
const PRESS_EFFECT = 'journal:stamp:press'
/** The least a press with its card up is drawn across, in CSS pixels: its
 *  card's words then 14 px and more, its choices a finger's reach. */
const NEAR_LEAST = 320
/** The most of the surface's width it is drawn across. */
const NEAR_MOST = 0.9
/** How far it is kept from the surface's edges, in CSS pixels. */
const NEAR_EDGE = 8

/** The room shown last, where it has a press: the one its card is brought near in. */
let live: SceneRoom | null = null
/** The press brought near, in which room, and how to stop taking Escape. */
let near: { readonly room: SceneRoom; readonly word: string; readonly letGo: () => void } | null = null
/** How to stop hearing the press: heard only while a room with one is shown,
 *  so a stamp anywhere else is never told it was heard by the layout. */
let unhear: (() => void) | null = null

/** Where the press is drawn while its card is up: over the sheet (the thing
 *  in the `surface` role), as wide as it reads, whole on the surface. */
function nearSpot(room: SceneRoom, word: string): SceneSpot | null {
  const width = room.host.clientWidth, height = room.host.clientHeight
  if (!width || !height) return null
  const sheet = room.stage.names.find(name => room.roleOf(name) === 'surface')
  const under = sheet ? room.stage.spotOf?.(sheet) ?? null : null
  const across = Math.min(width * NEAR_MOST, Math.max(NEAR_LEAST, (under?.width ?? 0) * 1.1))
  const shape = room.stage.shape(word)
  const tall = shape && shape.x > 0 ? across * (shape.y / shape.x) : across
  const fit = Math.min(1, (height - 2 * NEAR_EDGE) / Math.max(1, tall))
  const wide = across * fit, high = tall * fit
  const x = Math.min(width - NEAR_EDGE - wide / 2, Math.max(NEAR_EDGE + wide / 2, under?.x ?? width / 2))
  const y = Math.min(height - NEAR_EDGE - high / 2, Math.max(NEAR_EDGE + high / 2, under?.y ?? height / 2))
  return { x, y, width: wide }
}

/** Send the press home, where one was brought near. A room no longer on the
 *  page is let go without a word to its stage. */
function sendHome(): void {
  const was = near
  near = null
  if (!was) return
  was.letGo()
  if (!was.room.host.isConnected) return
  try { was.room.stage.bring?.(was.word, null) } catch { /* a stage let go has nothing to send home */ }
}

/** Bring the press of the room shown last near, its card up. */
function bringNear(): void {
  const room = live
  if (!room || !room.host.isConnected || typeof room.stage.bring !== 'function') return
  const word = room.stage.names.find(name => room.roleOf(name) === 'press')
  // Shown alone (its own depth, one press in), it already stands as large as
  // the surface lets it, its card up: nothing is brought near, so the first
  // Escape steps back to the room rather than sending home a card that never left.
  // Nor one in a room kept covered under a deeper level.
  if (room.stage.names.length <= 1 || room.host.inert) return
  const to = word ? nearSpot(room, word) : null
  if (!word || !to) return
  sendHome()
  room.stage.bring(word, to)
  // Escape sends it home before it steps back; once the room is off the
  // page, Escape is not this room's to take.
  const letGo = takeEscape(() => {
    if (near?.room.stage !== room.stage) return false
    const shown = near.room.host.isConnected && !near.room.host.inert
    sendHome()
    return shown
  })
  near = { room, word, letGo }
}

/** Hear the press's card turned up and down while `room` is shown, where it
 *  has a press; stop hearing it where the room shown has none. */
function hearPresses(room: SceneRoom): void {
  const hasPress = room.stage.names.some(name => room.roleOf(name) === 'press')
  if (!hasPress) {
    unhear?.()
    unhear = null
    live = null
    return
  }
  live = room
  if (unhear) return
  unhear = EffectBus.on<unknown>(PRESS_EFFECT, payload => {
    const kind = payload && typeof payload === 'object' ? (payload as { readonly kind?: unknown }).kind : undefined
    if (kind === 'open') bringNear()
    else if (kind === 'shut') sendHome()
  })
}

// ── the room ──────────────────────────────────────────────────────────

/** The seats a thing lends a guest: those that ask for no guest of their
 *  own (a seat that asks takes no other, kit/decor.ts `seatTakes`). */
const lends = (seats: readonly DecorSeat[]): DecorSeat[] => seats.filter(seat => !seat.asks)

/** What a holder is for: the first role its lent seats take, else the first
 *  word; null where they take anything; undefined where it lends no seat,
 *  and so is no holder. */
function holderKind(seats: readonly DecorSeat[]): string | null | undefined {
  const lent = lends(seats)
  if (!lent.length) return undefined
  for (const seat of lent) {
    if (seat.roles?.length) return seat.roles[0]!
    if (seat.words?.length) return seat.words[0]!
  }
  return null
}

/** Whether a thing holds things of a kind: some seat it lends takes a role,
 *  or anything (the box, the tray, the drawer), not one word alone (the
 *  ashtray's rest takes a cigar by its word, and is no holder). */
const holdsByKind = (seats: readonly DecorSeat[]): boolean =>
  lends(seats).some(seat => !!seat.roles?.length || !seat.words?.length)

/** The seats on offer, those that take only some things before those that
 *  take anything, in the order the holders came. */
function seatOffers(hosts: readonly string[], seatsOf: (host: string) => readonly DecorSeat[]): StageSeatOffer[] {
  const offers = hosts.flatMap(host => lends(seatsOf(host)).map(seat => ({ host, seat })))
  const some = (offer: StageSeatOffer): boolean => !!(offer.seat.words?.length || offer.seat.roles?.length)
  return [...offers.filter(some), ...offers.filter(offer => !some(offer))]
}

/**
 * A HOLDER FITS WHAT IT HOLDS (the closing pass). A holder whose props say
 * how many places it has (`places`, a number of its own schema: the box,
 * the tray, the drawer) is told, as a prop, how many guests are its own in
 * this room: a holder of a kind (its seats take some roles or words) as
 * many of the things that wait in a holder (the room's `held`) as its seats
 * take, and the holder that takes anything as many of those as no holder of
 * a kind takes. Things a hand set out still count, so each has a place
 * to be put back in. So the seals' box has a compartment for each seal and
 * no empty ones, and the drawer has a place (on its next page if it must)
 * for everything that waits, so nothing that waits is left on the shelf
 * under a loose caption. Nothing is imported: the holder is told by the
 * stage's own `set`, as its tile's settings would tell it, and the room is
 * the seam that knows how many there are. A holder already as large as that
 * is told nothing.
 */
function fitHolders(room: SceneRoom, arrivals: readonly StageArrival[], holding: RoomHolding): void {
  const { stage } = room
  if (typeof stage.set !== 'function' || typeof stage.seats !== 'function') return
  const kinds = holding.holds ?? []
  const held = holding.held ?? []
  const holders = arrivals.map(({ name }) => ({ name, kind: holderKind(stage.seats!(name)) }))
    .filter((one): one is { name: string; kind: string | null } => one.kind !== undefined && (kinds as readonly (string | null)[]).includes(one.kind))
  if (!holders.length) return
  const hosts = new Set(holders.map(one => one.name))
  const waiting = arrivals.filter(one => !hosts.has(one.name) && !!one.role && held.includes(one.role))
  /** Whether some seat a holder lends of a kind takes this one (by its role or its word). */
  const takes = (holder: string, one: StageArrival): boolean => lends(stage.seats!(holder))
    .some(seat => (!!one.role && !!seat.roles?.includes(one.role)) || !!seat.words?.includes(one.name))
  const kinded = holders.filter(one => one.kind !== null).map(one => one.name)
  for (const holder of holders) {
    const schema = (room.named(holder.name) as { readonly schema?: Record<string, { kind?: string; min?: number; max?: number }> } | undefined)?.schema
    const places = schema?.['places']
    if (places?.kind !== 'number') continue
    const count = holder.kind !== null
      ? waiting.filter(one => takes(holder.name, one)).length
      : waiting.filter(one => !kinded.some(other => takes(other, one))).length
    const want = Math.max(places.min ?? 1, Math.min(places.max ?? count, count))
    if (!want || lends(stage.seats(holder.name)).length === want) continue
    stage.set(holder.name, { places: want })
  }
}

/**
 * Where each arrival goes in a room with holders: the holders at the places
 * their room keeps for what they hold, what waits in a seat that takes it
 * (one that sits already keeping its seat while it still takes it), and the
 * rest by the contract's rule, what is held and was not seated on the shelf.
 * Pure: the layout's whole rule, without a stage.
 */
function roomPlaces(input: RoomPlacesAsked): RoomPlaces {
  const { arrivals, anchors, holding } = input
  const out = input.out ?? new Set<string>()
  // A holder is one whose lent seats are for a kind the room keeps a
  // holder's place for; a thing that merely offers a seat (the ashtray's
  // rest for a cigar) is a guest like any other, and so is one whose seats
  // all ask for their own guest (the humidor's cigars): it lends none.
  const kinds: readonly (string | null)[] = holding.holds ?? []
  const hosts = arrivals.filter(({ name }) => {
    const kind = holderKind(input.seatsOf(name))
    return kind !== undefined && kinds.includes(kind)
  }).map(({ name }) => name)
  const held = input.unseated ? [] : holding.held ?? []
  const waits = (one: StageArrival): boolean => !!one.role && held.includes(one.role) && !hosts.includes(one.name) && !out.has(one.name)

  // What waits, seated: a guest keeps the seat it is in while it takes it.
  const seated = new Map<string, StageSeating>()
  const offers = seatOffers(hosts, input.seatsOf)
  const guests = arrivals.filter(waits)
  const taken = new Set<string>()
  for (const guest of guests) {
    const now = input.sitting?.(guest.name)
    if (!now) continue
    const offer = offers.find(one => one.host === now.host && one.seat.name === now.seat)
    if (!offer || taken.has(`${now.host}\n${now.seat}`)) continue
    if (!stageSeatings([guest], [offer]).has(guest.name)) continue
    seated.set(guest.name, now)
    taken.add(`${now.host}\n${now.seat}`)
  }
  const free = offers.filter(offer => !taken.has(`${offer.host}\n${offer.seat.name}`))
  for (const [name, sits] of stageSeatings(guests.filter(guest => !seated.has(guest.name)), free)) seated.set(name, sits)

  // A holder with nothing to hold here is set aside, where it can be: one
  // whose kind the room keeps no place for, and on a narrow surface every
  // one. A holder at its place stands empty, so a hand can put one back.
  // Shown alone (its own level, one press in) it is what the level is for:
  // it stands at any width, never set aside (milestone MS3, N6: the box,
  // the tray and the drawer drew nothing at their own level on a phone).
  const alone = arrivals.length === 1
  const aside = input.setsAside && !alone
    ? arrivals.filter(({ name }) => holdsByKind(input.seatsOf(name)) && (input.unseated || !hosts.includes(name))).map(({ name }) => name)
    : []

  // Where the rest stand: the holders at their places first.
  const standings = new Map<string, StageStanding>()
  const used = new Map<DecorAnchorName, Set<number>>()
  const room = (anchor: DecorAnchorName): number => {
    const named = anchors[anchor]
    return named ? anchorHolds(named as Parameters<typeof anchorHolds>[0]) : 0
  }
  const stand = (name: string, anchor: DecorAnchorName, index: number): void => {
    standings.set(name, { anchor, index })
    let at = used.get(anchor)
    if (!at) used.set(anchor, (at = new Set()))
    at.add(index)
  }
  const firstFree = (anchor: DecorAnchorName): number | null => {
    const holds = room(anchor), at = used.get(anchor)
    for (let index = 0; index < holds && index <= (at?.size ?? 0); index++) if (!at?.has(index)) return index
    return null
  }
  const shelve = (name: string): void => {
    if (!anchors[DECOR_SHELF]) return
    stand(name, DECOR_SHELF, firstFree(DECOR_SHELF) ?? used.get(DECOR_SHELF)?.size ?? 0)
  }
  const holds = input.unseated ? [] : kinds
  for (const host of hosts) {
    const role = arrivals.find(one => one.name === host)?.role
    if (!role || !anchors[role] || !holds.length) continue
    const kind = holderKind(input.seatsOf(host))
    const at = used.get(role)
    const index = holds.findIndex((wanted, place) => wanted === kind && !at?.has(place) && place < room(role))
    if (index >= 0) stand(host, role, index)
  }
  for (const one of arrivals) {
    if (standings.has(one.name) || seated.has(one.name) || aside.includes(one.name)) continue
    if (waits(one) || !one.role || !anchors[one.role]) { shelve(one.name); continue }
    const index = firstFree(one.role)
    if (index === null) shelve(one.name)
    else stand(one.name, one.role, index)
  }
  return { standings, seated, hosts, aside }
}

/**
 * How wide a name is set on the surface at a size, measured as the page
 * sets it: a name laid out of sight in the surface, with the names' own
 * rule (`LAYOUT_CSS`: the look's serif, capitals, letter spacing), read and
 * taken away. Where the page lays nothing out (no layout engine), the
 * letters by `NAME_LETTER`.
 */
function nameWidth(host: HTMLElement, text: string, size: number): number {
  const guess = text.length * size * NAME_LETTER
  if (typeof document === 'undefined' || typeof host.appendChild !== 'function') return guess
  try {
    sceneSheet(host, 'layout', LAYOUT_CSS)
    const probe = document.createElement('div')
    probe.className = 'hc-journal-scene-aspect'
    probe.setAttribute('aria-hidden', 'true')
    probe.style.visibility = 'hidden'
    probe.style.left = '0px'
    probe.style.top = '0px'
    probe.style.fontSize = `${size}px`
    probe.textContent = text
    host.appendChild(probe)
    const wide = probe.getBoundingClientRect().width
    probe.remove()
    return wide > 0 ? wide : guess
  } catch {
    return guess
  }
}

/** Whether a name `wide` across laid at `at` would run into another placed
 *  thing that stands in its way (one whose middle is on the name's side),
 *  or past the surface's edge. */
function nameFits(wide: number, at: NonNullable<ScenePlacement['label']>, self: string, placed: readonly { name: string; box: { x0: number; x1: number; y0: number; y1: number } }[], width: number): boolean {
  const x1 = at.x + wide
  const y0 = at.y - at.size / 2, y1 = at.y + at.size / 2
  if (x1 > width - 4) return false
  return !placed.some(({ name, box }) => name !== self && (box.x0 + box.x1) / 2 >= at.x && at.x < box.x1 && box.x0 < x1 && y0 < box.y1 && box.y0 < y1)
}

/** THE ROOM: each artifact at its anchor or in a holder, where the stage
 *  says it falls. */
function inTheRoom(room: SceneRoom, width: number, height: number): SceneArrangement | null {
  const { header, stage } = room
  const setting = stage.setting as (NonNullable<SceneRoom['stage']['setting']> & RoomHolding) | undefined
  const foresee = stage.foresee
  if (!setting || !foresee) return null
  const route = 'onSeated' in stage ? routeHere() : null
  if (route) readOut(route, stage)
  const arrivals = stage.names.map(name => ({ name, role: room.roleOf(name) }))
  if (!isNarrow(width, height)) fitHolders(room, arrivals, setting)
  const { standings, seated, hosts, aside } = roomPlaces({
    arrivals,
    anchors: setting.anchors,
    holding: setting,
    seatsOf: name => stage.seats?.(name) ?? [],
    sitting: name => stage.seatOf?.(name) ?? null,
    out: route ? outAt(route) : undefined,
    unseated: isNarrow(width, height),
    setsAside: typeof stage.aside === 'function',
  })
  const falls = foresee.call(stage, standings)
  const named = width > NAMES_FROM
  const placements: ScenePlacement[] = []
  const later: ScenePlacement[] = []
  for (const [name, standing] of standings) {
    const spot = falls.get(name)
    if (!spot) continue
    // The holders are put down last: a narrow surface lays them last.
    ;(hosts.includes(name) ? later : placements).push({ name, spot, standing })
  }
  for (const [name, sits] of seated) {
    const spot = falls.get(sits.host)
    if (spot) later.push({ name, spot, sits })
  }
  const all = [...placements, ...later]
  // What waits on the shelf is named there, where every name has room; a
  // thing that wears its own name (a seal's tag) is given none.
  const boxes = all.filter(placed => !placed.sits).map(({ name, spot }) => {
    const shape = stage.shape(name)
    const tall = shape && shape.x > 0 ? spot.width * (shape.y / shape.x) : spot.width
    return { name, box: { x0: spot.x - spot.width / 2, x1: spot.x + spot.width / 2, y0: spot.y - tall / 2, y1: spot.y + tall / 2 } }
  })
  const shelf = named
    ? all.filter(placed => placed.standing?.anchor === DECOR_SHELF && !OWN_NAME.includes(room.roleOf(placed.name) as DecorRole))
    : []
  const labels = new Map<string, NonNullable<ScenePlacement['label']>>()
  for (const placed of shelf) {
    const at = nameBeside(placed.spot)
    const artifact = room.named(placed.name)
    const text = said(artifact?.labelKey, artifact?.label ?? placed.name)
    if (!nameFits(nameWidth(room.host, text, at.size), at, placed.name, boxes, width)) {
      // One name that has no room, and the shelf is named not at all.
      labels.clear()
      break
    }
    labels.set(placed.name, at)
  }
  const labelled = all.map(placed => {
    const at = labels.get(placed.name)
    return at ? { ...placed, label: at } : placed
  })
  return { headerLeft: Math.max(8, (width - header.offsetWidth) / 2), placements: labelled, shelved: true, ...(aside.length ? { aside } : {}) }
}

/** THE PAGE: today's spots. */
function onThePage(room: SceneRoom, width: number, height: number): SceneArrangement {
  const { header, stage } = room
  const names = stage.names
  if (names.length < 2) {
    const headerLeft = Math.max(8, (width - header.offsetWidth) / 2)
    // Alone, it fills the room; its spot is still known, so a writing box
    // can be laid over it.
    const only = names[0], shape = only ? stage.shape(only) : null
    const placements = only && shape
      ? [{ name: only, spot: { x: width / 2, y: height / 2, width: Math.min(width * 0.8, height * 0.8 * (shape.x / shape.y)) } }]
      : []
    return { headerLeft, placements, shelved: false }
  }

  const placements: ScenePlacement[] = []
  const under = header.offsetTop + header.offsetHeight
  // The header's companion is found by the role it stands in, never by its
  // word.
  const beside = names.find(name => room.roleOf(name) === 'beside-header')
  let headerLeft: number
  if (beside) {
    const size = Math.max(96, Math.min(230, width * 0.15))
    const gap = size * 0.16
    // The words sit in the middle of the page; the companion stands to
    // their left and does not push them off centre. Only a page too narrow
    // for both moves the words over.
    const words = Math.max(8 + size + gap, (width - header.offsetWidth) / 2)
    const left = words - gap - size
    headerLeft = words
    // Level with the words, not with the rule under them.
    placements.push({ name: beside, spot: { x: left + size / 2, y: header.offsetTop + header.offsetHeight * 0.4, width: size } })
  } else headerLeft = Math.max(8, (width - header.offsetWidth) / 2)

  // What is carried about stands on a SHELF down the right side, each with
  // its name beside it; whatever else came up shares the room that is left.
  const shelf = names.filter(name => name !== beside && stage.portable(name))
  const rest = names.filter(name => name !== beside && !stage.portable(name))
  const top = under + height * 0.035, bottom = height - height * 0.035
  const tall = Math.max(40, bottom - top)
  const seal = shelf.length ? Math.max(30, Math.min(58, (tall / shelf.length) * 0.8)) : 0
  // The shelf's width: the seal, and its name when there is room for names.
  const named = width > NAMES_FROM
  const shelfWide = shelf.length ? seal + (named ? seal * 2.6 : 0) + seal * 0.6 : 0
  const spare = width - shelfWide
  const column = spare / Math.max(1, rest.length)
  let edge = spare
  rest.forEach((name, index) => {
    const shape = stage.shape(name)
    if (!shape) return
    const wide = Math.min(column * 0.92, tall * (shape.x / shape.y))
    placements.push({ name, spot: { x: column * (index + 0.5), y: (top + bottom) / 2, width: wide } })
    if (index === rest.length - 1) edge = column * (index + 0.5) + wide / 2
  })
  // The shelf keeps close to what it is carried to, not out at the wall:
  // one to a row, by the one row arithmetic (narrow/rows.ts).
  const shelfX = Math.min(width - shelfWide + seal * 0.8, edge + seal * 1.1)
  const step = Math.min(seal * 1.5, tall / Math.max(1, shelf.length))
  const column1 = layRows({ count: shelf.length, thing: seal, pitch: step, across: seal, perRowMost: 1 })
  shelf.forEach((name, index) => {
    const y = (top + bottom) / 2 + (column1?.places[index]?.down ?? 0)
    const spot = { x: shelfX, y, width: seal }
    placements.push({ name, spot, ...(named ? { label: nameBeside(spot) } : {}) })
  })
  return { headerLeft, placements, shelved: true }
}

export const sceneLayout: SceneLayout = {
  places: roomPlaces,

  arrange(room) {
    const width = room.host.clientWidth, height = room.host.clientHeight
    if (!width || !height) return null
    return (room.stage.framing === 'room' ? inTheRoom(room, width, height) : null) ?? onThePage(room, width, height)
  },

  show(room, arrangement, spots) {
    const { host, header, stage } = room
    sceneSheet(host, 'layout', LAYOUT_CSS)
    spots.clear()
    shown.set(stage, { room, spots })
    header.style.left = `${arrangement.headerLeft}px`
    // Told when a hand takes a guest out of its holder, or puts it in one:
    // what it set out stays, and is kept on the journal's tile. Told that a
    // guest left a seat that went, it is not set out: the room is laid
    // again, and a holder that takes it takes it.
    if ('onSeated' in stage && (stage.onSeated === null || stage.onSeated === heard.get(stage))) {
      let hand = heard.get(stage)
      if (!hand) {
        const route = routeHere()
        const sat = satOf(stage)
        hand = (guest, holder, seat, by) => {
          const was = sat.get(guest)
          if (holder && seat) sat.set(guest, { host: holder, seat })
          else sat.delete(guest)
          const out = outAt(route)
          const before = out.has(guest)
          if (holder) out.delete(guest)
          else if (leftBy(stage, was, by) === 'hand') out.add(guest)
          else {
            // Not from inside the stage's own telling: once it has done.
            queueMicrotask(() => layAgain(stage))
            return
          }
          if (out.has(guest) !== before) keepOut(route)
        }
        heard.set(stage, hand)
      }
      stage.onSeated = hand
    }
    const sat = satOf(stage)
    const labels = new Set<string>()
    // Everything that stands first, then the guests, whose holders now stand.
    const order = [...arrangement.placements.filter(placed => !placed.sits), ...arrangement.placements.filter(placed => placed.sits)]
    for (const { name, spot, label: at, standing, sits } of order) {
      if (sits && stage.seat) {
        if (stage.seat(name, sits.host, sits.seat)) sat.set(name, sits)
        spots.set(name, stage.spotOf?.(name) ?? spot)
        continue
      }
      sat.delete(name)
      spots.set(name, spot)
      // Stood in a room, it stands at its anchor; on the page, on its spot.
      if (standing && stage.stand) stage.stand(name, standing.anchor, standing.index)
      else stage.spot(name, spot)
      if (!at) continue
      labels.add(name)
      let label = host.querySelector<HTMLElement>(`.hc-journal-scene-aspect[data-name="${name}"]`)
      if (!label) {
        label = document.createElement('div')
        label.className = 'hc-journal-scene-aspect'
        label.dataset['name'] = name
        const artifact = room.named(name)
        label.textContent = said(artifact?.labelKey, artifact?.label ?? name)
        if (artifact?.hint) label.title = said(artifact.hintKey, artifact.hint)
        host.appendChild(label)
      }
      label.style.left = `${at.x}px`
      label.style.top = `${at.y}px`
      label.style.fontSize = `${at.size}px`
    }
    // What is set aside is drawn nowhere and keeps no spot.
    for (const name of arrangement.aside ?? []) {
      if (typeof stage.aside !== 'function') break
      stage.aside(name)
      sat.delete(name)
      spots.delete(name)
    }
    // The press's card, up and brought near: on this stage, brought near
    // again where the surface now has room for it; a stage made since has
    // nothing near.
    if (near && near.room.stage !== stage) { near.letGo(); near = null }
    hearPresses(room)
    if (near) {
      near = { ...near, room }
      const to = nearSpot(room, near.word)
      if (to) stage.bring?.(near.word, to)
    }
    if (!arrangement.shelved) return
    for (const label of host.querySelectorAll<HTMLElement>('.hc-journal-scene-aspect')) {
      if (!labels.has(label.dataset['name'] ?? '')) label.remove()
    }
  },
}

/** A role's variable, and what it reads where the frame has set none. */
const lookVarOr = (token: LookToken, otherwise: Hex): string => lookVar(token).replace(/\)$/, `,${otherwise})`)

/** Each name on the shelf, dim beside what it names, in the look's quiet ink. */
const LAYOUT_CSS = `
#hc-journal-scene-host .hc-journal-scene-aspect{position:absolute;z-index:0;transform:translateY(-50%);color:${lookVarOr('inkQuiet', EVENING_LOOK.inkQuiet)};font-family:${TYPE_FAMILY.serif};letter-spacing:.14em;text-transform:uppercase;white-space:nowrap;pointer-events:none;opacity:.8}
`
