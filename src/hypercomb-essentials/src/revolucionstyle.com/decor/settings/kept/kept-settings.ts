// revolucionstyle.com/decor/settings/kept/kept-settings.ts
//
// THE ROOMS A HIVE KEPT, AND THE TWO GESTURES THAT USE THEM (W3-01).
//
// KEEPING. Pressed in the room chooser, the card "Keep the room as it
// stands" takes the room as the journal shows it now (kept-setting.ts
// `keptFromRoom`: the room and arrangement it stands in, what its tile says
// a hand set out, and where the stage says each thing sits), with a picture
// of it as it stands, and keeps it as a member of `journal:setting`: the
// record and the picture as resources at the content root, each named by its
// own signature, and the table saying which records this hive keeps, in the
// one list document every table of members is kept in (pools/offered-pool.ts
// `{ meaning, members }`; the shape `recipe:setting` keeps its sets in),
// written as the participant's save so every list before it is kept (H2).
// The same arrangement kept twice is one room: the second keep answers the
// first and writes nothing. Kept, the journal stands laid as that room: its
// tile is told where each thing waits (as LAYING ONE below), so the chooser
// shows the kept room as the one chosen.
//
// OFFERING. Every kept room the scene could lay is dealt in the chooser as a
// card of its own, beside the rooms the registry holds: its picture in the
// card's window (the room as it was kept), and its name, the participant's
// own or "the daylight desk, as you laid it". A kept room is never a second
// kind of room: it is a room the registry holds, laid a way a hand laid it.
//
// LAYING ONE. Chosen, a kept room is laid on the journal's own `setting`
// tile through the room chooser's own keep (settings/pick/setting-choice.ts
// `keep`): its room, and beside it the arrangement, what is set out and where
// each thing waits (kept-setting.ts `keptFields`), one document and one
// commit, the tile made first where the journal has none, as choosing a room
// makes it. From then the tile is the journal's truth again: a hand that
// moves a thing changes the tile, never the kept room. The kept room stays as
// it was, for this journal or another.
//
// THE ROOM AS IT COMES AGAIN. While the journal is laid as a kept room, the
// card of the room it stands in comes up unchosen (the kept room's is the
// chosen one); pressed, it lays that room as its own rule lays it: nothing
// set out, nothing put anywhere by a hand (`plain`). A card that looks
// unchosen always does something.
//
// THE KEEP CARD IS ITS OWN THING, never a third room: a blank instant print,
// its window cream and empty but for a viewfinder's pencilled corners, dealt
// a little apart from the rooms like a card taken from the pack (`keptSheet`).
// Pressed, the print flashes as a shutter does while the room is kept; then
// the drawer stays out and the new kept room is dealt into it, its picture
// developing on a fresh card that slides in beside the rest and settles with
// its soft shadow (`dealt`). With reduced motion it simply appears. What
// was kept is said in the activity log and, for assistive tools, in the
// drawer's own polite voice.
//
// ON A NARROW SURFACE nothing is seated (the narrow rows lay everything in
// the open), so where the tile says a hand put each thing stands for where
// the stage would say: keeping the room on a phone never forgets what a
// hand put away on a desk.
//
// TAKING ONE OFF THE LIST hides it (H4): the record and its picture stay.
//
// Nothing here throws: a refusal is a sentence in the participant's
// language, said in the activity log. Nothing registers here: the setting
// seam brings this file when the chooser opens (scene/seams/setting.ts).

import { EffectBus, isSignature } from '@hypercomb/core'
import { CARD_CHOSEN, CARD_CLASS } from '../../kit/parts/card/card.js'
import { OFFERED_MAX_MEMBERS, offeredListBytes, offeredMembersOf } from '../../../../pools/offered-pool.js'
import { en as SETTINGS_ENGLISH } from '../../kit/settings/words/words.json'
import { decorSettings } from '../../kit/settings/decor-settings.js'
import { EASE, MOTION, SPACE, easeCss, elevation, rem, type Look } from '../../look/journal-look.js'
import { PictureUrls, holdPicture, type PictureStore } from '../../kit/pictures.js'
import { pngBytes } from '../../kit/still.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { settingChoice, type SettingKept } from '../pick/setting-choice.js'
import { SETTING_CHOOSER_CLASS, roomCardProperty, type SettingRoomCard } from '../pick/setting-chooser.js'
import { SETTING_RECORD, SETTING_WORD } from '../pick/setting-word.js'
import {
  KEPT_IN_FIELD, KEPT_OUT_FIELD, KEPT_SETTING_LIMITS, KEPT_SETTING_MEANING,
  keptFields, keptFromRoom, keptOutOf, keptSeatsOf, makeKeptSetting, parseKeptSetting, sameKeptArrangement,
  type KeptFields, type KeptSeat, type KeptSetting, type KeptSettingDocument,
} from './kept-setting.js'
import { en as ENGLISH } from './words/words.json'

/** As many rooms as one hive keeps: one page of a table, so the list is
 *  always one a host could offer whole. */
export const KEPT_SETTINGS_MAX = OFFERED_MAX_MEMBERS

/** The word of the card that keeps the room as it stands. Never a room's:
 *  a room's word is a setting's name, and no setting is called this. */
export const KEPT_KEEP_WORD = 'keep-the-room'

/** The keys a kept room is said by (words/words.json). */
export const KEPT_KEYS = Object.freeze({
  asLaid: 'journal.setting-kept.as-laid',
  asLaidCount: 'journal.setting-kept.as-laid-count',
  keep: 'journal.setting-kept.keep',
  kept: 'journal.setting-kept.kept',
  keptDrawer: 'journal.setting-kept.kept-drawer',
  keptHeld: 'journal.setting-kept.kept-held',
  already: 'journal.setting-kept.already',
  laid: 'journal.setting-kept.laid',
  plain: 'journal.setting-kept.plain',
  notKept: 'journal.setting-kept.not-kept',
  notLaid: 'journal.setting-kept.not-laid',
  notPlain: 'journal.setting-kept.not-plain',
  noStore: 'journal.setting-kept.reason.no-store',
  unreadable: 'journal.setting-kept.reason.unreadable',
  full: 'journal.setting-kept.reason.full',
  unwritten: 'journal.setting-kept.reason.unwritten',
  missing: 'journal.setting-kept.reason.missing',
} as const)

/** The moment of the room its picture is taken at, in seconds of scene
 *  time: everything has come in and settled. */
const PICTURE_AT = 6

/** The journal's mark, beside what is said in the activity log. */
const ICON = 'local_fire_department'
const STORE_KEY = '@hypercomb.social/Store'

// ── words ─────────────────────────────────────────────────────────────

const filled = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{([A-Za-z0-9_]+)\}/g, (all, token: string) => (token in params ? String(params[token]) : all)) : text

/** A key in the participant's language: the journal's word where it has
 *  one, else this package's English (or the settings reader's, for its
 *  keys). */
export function keptWord(key: string, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  if (said && said !== key) return said
  const english = (ENGLISH as Record<string, string>)[key] ?? (SETTINGS_ENGLISH as Record<string, string>)[key] ?? key
  return filled(english, params)
}

// ── the table, on this device ─────────────────────────────────────────

/** The store, as far as kept rooms use it. Every method optional: an older
 *  store, or none, is an answer. */
export interface KeptStore {
  getPool?(meaning: string): Promise<object | null>
  openPool?(meaning: string): Promise<object | null>
  getPoolDoc?(pool: object, subKey?: string): Promise<ArrayBuffer | null>
  putPoolDoc?(pool: object, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }): Promise<string | null>
  putResource?(blob: Blob): Promise<string>
  /** Bytes this device holds. Never asks a host. */
  getResourceLocal?(signature: string): Promise<Blob | null>
  /** Bytes by signature, here or from a host: how a picture is shown. */
  getResource?(signature: string): Promise<Blob | null>
}

/** The hive's store, through IoC. */
const hiveStore = (): KeptStore | undefined =>
  (globalThis as { ioc?: { get?<U>(key: string): U | undefined } }).ioc?.get?.<KeptStore>(STORE_KEY)

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** A blob's bytes; a FileReader where a blob has no `arrayBuffer`. */
const blobBytes = async (blob: Blob): Promise<Uint8Array> => {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer())
  return await new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.readAsArrayBuffer(blob)
  })
}

/** Why the table could not be read or changed. */
type KeptListProblem = 'no-store' | 'unreadable' | 'unwritten' | 'full'

/** Whether the pool holds a document at all, so a read that came back empty
 *  is a failed read and not an empty list. */
async function holdsDocument(pool: object): Promise<boolean> {
  const keys = (pool as { keys?(): AsyncIterable<string> }).keys
  if (typeof keys !== 'function') return false
  try {
    for await (const name of keys.call(pool)) if (isSignature(name)) return true
  } catch { return true }
  return false
}

/** The members as they stand; null where a list is there and does not read. */
async function membersIn(store: KeptStore, pool: object): Promise<string[] | null> {
  const bytes = await store.getPoolDoc?.(pool).catch(() => null) ?? null
  if (bytes) return offeredMembersOf(new Uint8Array(bytes), KEPT_SETTING_MEANING)
  return await holdsDocument(pool) ? null : []
}

/** One kept room, read from this device by its signature; null where it is
 *  not held here or is not a kept room. */
export async function readKeptSetting(store: KeptStore | undefined, sig: string): Promise<KeptSetting | null> {
  if (!isSignature(sig)) return null
  try {
    const blob = await store?.getResourceLocal?.(sig) ?? null
    if (!blob || blob.size > KEPT_SETTING_LIMITS.bytes) return null
    const parsed = await parseKeptSetting(await blobBytes(blob), sig)
    return parsed.ok ? parsed.setting : null
  } catch { return null }
}

/** The rooms this hive keeps, in the order they were kept, each read back by
 *  its signature (one that does not read is left out). Reads only this
 *  device and makes no pool. Never throws. */
export async function listKeptSettings(store: KeptStore | undefined = hiveStore()): Promise<{ readonly kept: readonly KeptSetting[]; readonly problem?: KeptListProblem }> {
  try {
    if (!store?.openPool || !store.getPoolDoc) return { kept: [], problem: 'no-store' }
    const pool = await store.openPool(KEPT_SETTING_MEANING).catch(() => null)
    if (!pool) return { kept: [] }
    const members = await membersIn(store, pool)
    if (!members) return { kept: [], problem: 'unreadable' }
    const kept: KeptSetting[] = []
    for (const sig of members) {
      const one = await readKeptSetting(store, sig)
      if (one) kept.push(one)
    }
    return { kept }
  } catch { return { kept: [], problem: 'unreadable' } }
}

// One change to the list at a time, each reading the list the one before wrote.
let changing: Promise<unknown> = Promise.resolve()
const inTurn = <T>(act: () => Promise<T>): Promise<T> => {
  const next = changing.then(act, act)
  changing = next.catch(() => undefined)
  return next
}

/** Change the list: read it, change it, write it as the participant's save. */
async function changeList(
  store: KeptStore | undefined,
  change: (members: readonly string[]) => readonly string[] | KeptListProblem | null,
): Promise<true | KeptListProblem> {
  if (!store?.getPool || !store.getPoolDoc || !store.putPoolDoc) return 'no-store'
  const pool = await store.getPool(KEPT_SETTING_MEANING).catch(() => null)
  if (!pool) return 'unwritten'
  const members = await membersIn(store, pool)
  if (!members) return 'unreadable'
  const next = change(members)
  if (next === null) return true
  if (typeof next === 'string') return next
  const written = await store.putPoolDoc(pool, exact(offeredListBytes(KEPT_SETTING_MEANING, next))).catch(() => null)
  return written ? true : 'unwritten'
}

/** What keeping a room came to. */
export type KeptKeep =
  | { readonly ok: true; readonly setting: KeptSetting; readonly added: boolean }
  | { readonly ok: false; readonly problem: KeptListProblem }

/**
 * Keep a room, as a record of its own and a member of the table. The same
 * arrangement already kept answers that one, untouched (`added` false).
 * `picture` is the signature of a picture of it already held here (see
 * `keptPicture`); the record names it. Never throws.
 */
export function keepKeptSetting(
  store: KeptStore | undefined,
  doc: KeptSettingDocument,
  picture?: string | null,
): Promise<KeptKeep> {
  return inTurn(async (): Promise<KeptKeep> => {
    try {
      if (!store?.putResource || !store.getPool || !store.putPoolDoc) return { ok: false, problem: 'no-store' }
      const listed = await listKeptSettings(store)
      if (listed.problem === 'unreadable') return { ok: false, problem: 'unreadable' }
      const same = listed.kept.find(one => sameKeptArrangement(one, doc))
      if (same) return { ok: true, setting: same, added: false }
      if (listed.kept.length >= KEPT_SETTINGS_MAX) return { ok: false, problem: 'full' }
      const made = await makeKeptSetting({ ...doc, ...(picture && isSignature(picture) ? { picture } : {}) })
      if (!made) return { ok: false, problem: 'unwritten' }
      const put = await store.putResource(new Blob([exact(made.bytes)], { type: 'application/json' })).catch(() => '')
      if (put !== made.setting.sig) return { ok: false, problem: 'unwritten' }
      const changed = await changeList(store, members =>
        members.includes(made.setting.sig) ? null
          : members.length >= KEPT_SETTINGS_MAX ? 'full'
            : [...members, made.setting.sig])
      return changed === true ? { ok: true, setting: made.setting, added: true } : { ok: false, problem: changed }
    } catch { return { ok: false, problem: 'unwritten' } }
  })
}

/** Take a kept room off the list. Hide first (H4): its record and picture
 *  stay. Never throws. */
export function forgetKeptSetting(store: KeptStore | undefined, sig: string): Promise<boolean> {
  return inTurn(async () => {
    try {
      if (!isSignature(sig)) return false
      return (await changeList(store, members => members.includes(sig) ? members.filter(one => one !== sig) : null)) === true
    } catch { return false }
  })
}

// ── the picture of the room as it stands ──────────────────────────────

/** A stage, as far as a kept room is taken from it. */
export interface KeptStage {
  readonly names: readonly string[]
  seatOf(name: string): { readonly host: string; readonly seat: string } | null
  readonly debug?: { frame(at?: number): string }
}

/**
 * The room as the stage shows it, held: one frame of it (the stage's own
 * `debug.frame`, the hook a still is taken with, kit/still.ts), kept as any
 * picture is kept (kit/pictures.ts `holdPicture`: drawn again, only what is
 * seen, as WebP where the engine writes it). Answers its signature; null
 * where the stage takes no frame or the picture cannot be held. A kept room
 * needs no picture: its card then shows its room's.
 */
export async function keptPicture(stage: KeptStage, store: KeptStore | undefined): Promise<string | null> {
  try {
    const bytes = pngBytes(stage.debug?.frame(PICTURE_AT) ?? '')
    if (!bytes || !store?.putResource) return null
    const held = await holdPicture(store as Required<Pick<KeptStore, 'putResource'>>, new Blob([exact(bytes)], { type: 'image/png' }))
    return held.ok ? held.sig : null
  } catch { return null }
}

// ── the chooser's cards, and the two gestures ─────────────────────────

/** A kept room, dealt in the chooser: a room card, its word the kept room's
 *  signature, its picture the room as it was kept. */
export interface KeptRoomCard extends SettingRoomCard {
  /** The room it is laid in. */
  readonly room: string
  /** The room as it was kept, as the page can lay it. Left out where it was
   *  kept with none (or it does not read): the card shows its room's. */
  readonly picture?: string
}

/** What keeping the room came to, and the sentence said of it. */
export type KeptHere = KeptKeep & { readonly said: string }

/** How the chooser sees the rooms a kept room is laid in. */
export interface KeptRoomsSeen {
  /** What a room is called, in the participant's language. */
  label(room: string): string
  /** A room's look. */
  look(room: string): Look
  /** Whether the scene can lay a kept room of this room now. */
  shows(room: string): boolean
}

/** Lay a room on a journal's tile, with fields beside it: the room
 *  chooser's own keep, which makes the tile where there is none and tells
 *  whoever watches. */
export type KeptChoose = (at: readonly string[], room: string, also?: KeptFields) => Promise<SettingKept>

/** The marks the chooser's cards and drawer wear (`keptSheet`). */
export const KEPT_MARKS = Object.freeze({
  /** On the drawer dealt again after a keep: it is already out. */
  again: 'keptAgain',
  /** On the kept room's card just kept: its picture develops, it slides in. */
  fresh: 'keptFresh',
  /** On the keep card while the room is being kept: the shutter. */
  keeping: 'keptKeeping',
} as const)

const attr = (mark: string): string => `data-${mark.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`

/** The sheet the kept rooms' cards wear in the chooser, mark on a surface. */
export const KEPT_SHEET = 'setting-kept'

/** How long a fresh print takes to develop, and to slide in and settle. */
const DEVELOP = MOTION.depth * 4
const ARRIVE_TIME = MOTION.depth * 2

/**
 * The keep card's face and the fresh card's arrival, as CSS. Every colour
 * is the room's look, read from the custom properties the chooser sets on
 * each card from it (settings/pick/setting-chooser.ts `roomCardProperty`).
 */
export function keptCss(): string {
  const P = `.${SETTING_CHOOSER_CLASS}`
  const CARD = `${P}-room`
  const KEEP = `${CARD}[data-room="${KEPT_KEEP_WORD}"]`
  const WINDOW = `.${CARD_CLASS}-window`
  const pencil = `var(${roomCardProperty('deskEdge')})`
  const print = `var(${roomCardProperty('sheet')})`
  const solid = `linear-gradient(${pencil},${pencil})`
  const inset = rem(SPACE.sm), arm = rem(SPACE.md), line = rem(SPACE.hair * 2), cross = rem(SPACE.sm)
  // A viewfinder's four corners, each two pencil strokes, and a small cross
  // at its middle: a print waiting to be taken, never a room.
  const marks: readonly (readonly [string, string])[] = [
    [`left ${inset} top ${inset}`, `${arm} ${line}`], [`left ${inset} top ${inset}`, `${line} ${arm}`],
    [`right ${inset} top ${inset}`, `${arm} ${line}`], [`right ${inset} top ${inset}`, `${line} ${arm}`],
    [`left ${inset} bottom ${inset}`, `${arm} ${line}`], [`left ${inset} bottom ${inset}`, `${line} ${arm}`],
    [`right ${inset} bottom ${inset}`, `${arm} ${line}`], [`right ${inset} bottom ${inset}`, `${line} ${arm}`],
    ['50% 50%', `${cross} ${line}`], ['50% 50%', `${line} ${cross}`],
  ]
  const arrive = easeCss(EASE.arrive)
  return [
    // Dealt a little apart from the rooms, like a blank card taken from the pack.
    `${KEEP}{margin-inline-start:${rem(SPACE.lg)}}`,
    // Its window: a cream print, pencilled round, empty but for its marks.
    `${KEEP} ${WINDOW}{border-style:dashed;border-color:${pencil};background-color:${print};`
      + `background-image:${marks.map(() => solid).join(',')};`
      + `background-position:${marks.map(([at]) => at).join(',')};`
      + `background-size:${marks.map(([, size]) => size).join(',')};background-repeat:no-repeat}`,
    // Pressed: the shutter, then the print exposing while the room is kept.
    `${KEEP}[${attr(KEPT_MARKS.keeping)}] ${WINDOW}{animation:hc-journal-kept-shutter ${MOTION.depth}ms ${arrive} both,hc-journal-kept-exposing ${MOTION.depth * 3}ms ease-in-out ${MOTION.depth}ms infinite alternate}`,
    // The drawer dealt again after a keep is already out: nothing comes in
    // again but the fresh print.
    `${P}[${attr(KEPT_MARKS.again)}],${P}[${attr(KEPT_MARKS.again)}] .hc-journal-picker-list,${P}[${attr(KEPT_MARKS.again)}] .hc-journal-picker-option{animation:none}`,
    // The fresh print slides in from the keep card and settles with its soft
    // shadow, its picture developing.
    `${P}[${attr(KEPT_MARKS.again)}] ${CARD}[${attr(KEPT_MARKS.fresh)}]{animation:hc-journal-kept-arrive ${ARRIVE_TIME}ms ${arrive} both}`,
    `${CARD}[${attr(KEPT_MARKS.fresh)}] ${WINDOW}{animation:hc-journal-kept-develop ${DEVELOP}ms ease-out both}`,
    `@keyframes hc-journal-kept-shutter{from{filter:brightness(2.2)}to{filter:none}}`,
    `@keyframes hc-journal-kept-exposing{from{filter:none}to{filter:brightness(1.35) sepia(0.35)}}`,
    `@keyframes hc-journal-kept-arrive{from{translate:${rem(SPACE.xxl * 2)} -${rem(SPACE.md)};rotate:7deg;box-shadow:${elevation('lifted')}}}`,
    `@keyframes hc-journal-kept-develop{from{filter:brightness(1.8) saturate(0.15) blur(${rem(SPACE.hair * 2)});opacity:0.35}55%{filter:brightness(1.15) saturate(0.8)}to{filter:none;opacity:1}}`,
    `@keyframes hc-journal-kept-appear{from{opacity:0}to{opacity:1}}`,
    // With reduced motion: no shutter, no slide; the print is simply there.
    `@media (prefers-reduced-motion:reduce){${KEEP}[${attr(KEPT_MARKS.keeping)}] ${WINDOW}{animation:none}`
      + `${P}[${attr(KEPT_MARKS.again)}] ${CARD}[${attr(KEPT_MARKS.fresh)}]{animation:hc-journal-kept-appear ${MOTION.state}ms linear both}`
      + `${CARD}[${attr(KEPT_MARKS.fresh)}] ${WINDOW}{animation:none}}`,
  ].join('\n')
}

/** Give the surface the kept rooms' sheet, once, after the chooser's (so
 *  the keep card's face has the last word). */
export function keptSheet(host: HTMLElement): void {
  if (host.querySelector(`style[data-journal-sheet="${KEPT_SHEET}"]`)) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = KEPT_SHEET
  style.textContent = keptCss()
  host.appendChild(style)
}

/** The arrangement a journal's `setting` tile keeps now. */
export interface KeptOnTile {
  readonly arrangement: string
  readonly out: readonly string[]
  readonly seats: readonly KeptSeat[]
}

export interface KeptSettingsDeps {
  readonly store?: () => KeptStore | undefined
  /** The arrangement the journal at `at` keeps on its tile. */
  readonly tile?: (at: readonly string[]) => Promise<KeptOnTile>
  readonly choose?: KeptChoose
  /** Say something in the activity log. */
  readonly say?: (message: string) => void
  /** The picture of the room as the stage shows it. */
  readonly picture?: (stage: KeptStage, store: KeptStore | undefined) => Promise<string | null>
}

/** The journal's `setting` tile, read through the one reader of tiles. */
async function tileInHive(at: readonly string[]): Promise<KeptOnTile> {
  try {
    const props = (await decorSettings.read(at, SETTING_RECORD)).props as Readonly<Record<string, unknown>>
    const arrangement = typeof props['arrangement'] === 'string' ? (props['arrangement'] as string).trim() : ''
    return { arrangement, out: keptOutOf(props[KEPT_OUT_FIELD]), seats: keptSeatsOf(props[KEPT_IN_FIELD]) }
  } catch {
    return { arrangement: '', out: [], seats: [] }
  }
}

/** What a reason is, in words. */
const reasonOf = (problem: KeptListProblem): string => {
  switch (problem) {
    case 'no-store': return keptWord(KEPT_KEYS.noStore)
    case 'unreadable': return keptWord(KEPT_KEYS.unreadable)
    case 'full': return keptWord(KEPT_KEYS.full, { max: KEPT_SETTINGS_MAX })
    default: return keptWord(KEPT_KEYS.unwritten)
  }
}

/** What a kept room is called: the participant's name for it, else its room
 *  "as you laid it", counted where the same room was kept unnamed before. */
export function keptLabel(kept: readonly KeptSetting[], one: KeptSetting, roomLabel: (room: string) => string): string {
  if (one.name) return one.name
  const unnamed = kept.filter(other => !other.name && other.room === one.room)
  const nth = unnamed.findIndex(other => other.sig === one.sig) + 1
  const room = roomLabel(one.room)
  return nth > 1 ? keptWord(KEPT_KEYS.asLaidCount, { room, count: nth }) : keptWord(KEPT_KEYS.asLaid, { room })
}

/**
 * THE KEPT ROOMS, AS THE CHOOSER USES THEM. One serves every scene. Nothing
 * here throws: a gesture that cannot be done says why in the activity log.
 */
export class KeptSettings {
  readonly #store: () => KeptStore | undefined
  readonly #tile: (at: readonly string[]) => Promise<KeptOnTile>
  readonly #choose: KeptChoose
  readonly #say: (message: string) => void
  readonly #picture: (stage: KeptStage, store: KeptStore | undefined) => Promise<string | null>
  /** The pictures on the cards dealt last: let go when the next are dealt. */
  #urls: PictureUrls | null = null

  constructor(deps: KeptSettingsDeps = {}) {
    this.#store = deps.store ?? hiveStore
    this.#tile = deps.tile ?? tileInHive
    // The room chooser's own keep, which takes the fields beside the room
    // once setting-choice.ts lays them on the tile (W3-01's integration).
    this.#choose = deps.choose ?? settingChoice.keep.bind(settingChoice)
    this.#say = deps.say ?? (message => EffectBus.emit('activity:log', { message, icon: ICON }))
    this.#picture = deps.picture ?? keptPicture
  }

  /** Whether a word the chooser deals is a kept room's (its signature). */
  isKept(word: string): boolean {
    return isSignature(word)
  }

  /** The rooms this hive keeps, in the order they were kept. */
  async list(): Promise<readonly KeptSetting[]> {
    return (await listKeptSettings(this.#store())).kept
  }

  /** Every kept room the scene can lay now, as a card for the chooser, in
   *  the order they were kept. */
  async cards(seen: KeptRoomsSeen): Promise<KeptRoomCard[]> {
    const store = this.#store()
    const kept = (await listKeptSettings(store)).kept
    // Each picture as the shell lays one on a page (presentation/tiles/
    // picture-urls.ts): its small copy where one is kept. The cards dealt
    // before are gone by now (one chooser at a time): their URLs are let go.
    this.#urls?.dispose()
    const urls = (this.#urls = new PictureUrls(() => store as PictureStore | undefined))
    const cards: KeptRoomCard[] = []
    for (const one of kept) {
      if (!seen.shows(one.room)) continue
      const picture = one.picture ? await urls.urlFor(one.picture, false).catch(() => null) : null
      cards.push({
        name: one.sig,
        room: one.room,
        label: keptLabel(kept, one, seen.label),
        look: seen.look(one.room),
        ...(picture ? { picture } : {}),
      })
    }
    return cards
  }

  /** The card that keeps the room as it stands: a blank print in the room's
   *  look, its window empty (`picture: null`) for the sheet to draw its
   *  face in (`keptSheet`), never the room's picture. */
  keepCard(look: Look): SettingRoomCard & { readonly picture: null } {
    return { name: KEPT_KEEP_WORD, label: keptWord(KEPT_KEYS.keep), look, picture: null }
  }

  /** The keep card pressed: its print flashes as a shutter does, then
   *  glows as it is exposed while the room is kept, and the drawer says it
   *  is busy. It is not marked chosen: keeping is an act, not a choice. */
  keeping(panel: HTMLElement): void {
    const card = panel.querySelector<HTMLElement>(`.${SETTING_CHOOSER_CLASS}-room[data-room="${KEPT_KEEP_WORD}"]`)
    if (card) {
      card.dataset[KEPT_MARKS.keeping] = ''
      // Keeping is an act, never a choice: the drawer marked the card chosen
      // as it marks any pressed card; the room chosen stays the one chosen.
      card.classList.remove(CARD_CHOSEN)
      card.setAttribute('aria-selected', 'false')
    }
    panel.setAttribute('aria-busy', 'true')
  }

  /**
   * The drawer dealt again after a keep: it is already out, so it does not
   * come in again; the kept room's card (`fresh`) develops and slides in;
   * and `said` is said in the drawer's polite voice for assistive tools.
   */
  dealt(panel: HTMLElement, fresh: string | null, said: string): void {
    panel.dataset[KEPT_MARKS.again] = ''
    const card = fresh ? panel.querySelector<HTMLElement>(`.${SETTING_CHOOSER_CLASS}-room[data-room="${fresh}"]`) : null
    if (card) card.dataset[KEPT_MARKS.fresh] = ''
    if (!said) return
    const voice = document.createElement('div')
    voice.className = 'hc-journal-picker-quiet'
    voice.setAttribute('role', 'status')
    voice.setAttribute('aria-live', 'polite')
    panel.appendChild(voice)
    // Said once the voice is in the page, so it is heard.
    setTimeout(() => { voice.textContent = said }, 0)
  }

  /** The card the chooser shows chosen: the kept room the journal's tile is
   *  laid as now, else the room it stands in. */
  async current(at: readonly string[], room: string): Promise<string> {
    try {
      const [tile, kept] = await Promise.all([this.#tile(at), this.list()])
      const now = { room, ...tile }
      return kept.find(one => sameKeptArrangement(one, now))?.sig ?? room
    } catch {
      return room
    }
  }

  /**
   * KEEP THE ROOM AS IT STANDS: the journal at `at` in `room`, as `stage`
   * shows it, with a picture of it. Says what came of it, and answers it.
   */
  async keepHere(at: readonly string[], room: string, stage: KeptStage, roomLabel: (room: string) => string = roomLabelOf): Promise<KeptHere> {
    const tile = await this.#tile(at)
    const doc = keptFromRoom({
      room,
      arrangement: tile.arrangement,
      out: tile.out,
      names: stage.names,
      seatOf: name => stage.seatOf(name),
      // What the stage seats nowhere now (a narrow surface seats nothing)
      // waits where the tile says a hand put it.
      held: tile.seats,
    })
    const store = this.#store()
    const already = (await listKeptSettings(store)).kept
    // A picture is taken only for a room not kept already: it is the one
    // part of keeping that draws.
    const picture = already.some(one => sameKeptArrangement(one, doc)) ? null : await this.#picture(stage, store).catch(() => null)
    const result = await keepKeptSetting(store, doc, picture)
    if (!result.ok) {
      const said = keptWord(KEPT_KEYS.notKept, { reason: reasonOf(result.problem) })
      this.#say(said)
      return { ...result, said }
    }
    // From now the journal stands laid as the room it kept: where each thing
    // waits is said on its tile too (the tile said only what a hand moved),
    // so the chooser shows the kept room chosen. Nothing moves: it is where
    // the room already has it. Where that cannot be written, the room is kept
    // all the same.
    if (!sameKeptArrangement({ room, ...tile }, result.setting)) await this.#choose(at, room, keptFields(result.setting)).catch(() => null)
    const all = (await listKeptSettings(store)).kept
    const name = keptLabel(all.some(other => other.sig === result.setting.sig) ? all : [result.setting], result.setting, roomLabel)
    // Kept, it says where it is chosen again: the room card, where it waits.
    const card = stage.seatOf(SETTING_WORD)
    const key = !result.added ? KEPT_KEYS.already : !card ? KEPT_KEYS.kept : card.host === 'drawer' ? KEPT_KEYS.keptDrawer : KEPT_KEYS.keptHeld
    const said = keptWord(key, { name })
    this.#say(said)
    return { ...result, said }
  }

  /**
   * LAY THE ROOM AS IT COMES: the room the journal stands in, as its own
   * rule lays it, with nothing a hand set out or put away kept on its tile.
   * The card of that room, pressed while the journal is laid as a kept room.
   * Says what came of it.
   */
  async plain(at: readonly string[], room: string, roomLabel: (room: string) => string = roomLabelOf): Promise<SettingKept | null> {
    const laid = await this.#choose(at, room, { [KEPT_OUT_FIELD]: '', [KEPT_IN_FIELD]: '' }).catch(() => null)
    if (laid?.saying) this.#say(keptWord(KEPT_KEYS.notPlain, { reason: keptWord(laid.saying.key, laid.saying.params) }))
    else if (laid?.kept) this.#say(keptWord(KEPT_KEYS.plain, { room: roomLabel(room) }))
    return laid
  }

  /**
   * LAY A KEPT ROOM on the journal at `at`: its room, arrangement, what is
   * set out and where each thing waits, kept on the journal's `setting` tile
   * by the room chooser's own keep. Says what came of it.
   */
  async choose(at: readonly string[], sig: string, roomLabel: (room: string) => string = roomLabelOf): Promise<SettingKept | null> {
    const store = this.#store()
    const one = await readKeptSetting(store, sig)
    if (!one) {
      this.#say(keptWord(KEPT_KEYS.notLaid, { reason: keptWord(KEPT_KEYS.missing) }))
      return null
    }
    const kept = await this.#choose(at, one.room, keptFields(one)).catch(() => null)
    const all = (await listKeptSettings(store)).kept
    const name = keptLabel(all.some(other => other.sig === one.sig) ? all : [one], one, roomLabel)
    if (kept?.saying) {
      this.#say(keptWord(KEPT_KEYS.notLaid, { reason: keptWord(kept.saying.key, kept.saying.params) }))
    } else if (kept?.kept) {
      this.#say(keptWord(KEPT_KEYS.laid, { name }))
    }
    return kept
  }
}

/** A room's word, as its label where nothing better is known. */
const roomLabelOf = (room: string): string => room

/** The one the setting seam asks. */
export const keptSettings = new KeptSettings()
