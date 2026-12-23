// revolucionstyle.com/decor/settings/kept/kept-setting.ts
//
// A ROOM AS YOU LAID IT, KEPT (W3-01; documentation/cigar-journal-master-
// plan.md section 9.4, and journal-traits-and-units.md section 6: "an
// arrangement now keeps which holder each thing is in").
//
// A journal stands in a room (settings/pick/), and in that room a hand lays
// things out: it takes a seal out of its box and stands it at its own place,
// it moves a cutter from the tray into the drawer (W3-R10, scene/seams/
// layout.ts). What the hand did is kept on the journal's own `setting` tile,
// beside the room. A KEPT ROOM is that, lifted off the one journal and kept
// as a record of its own, so it can be chosen again, for this journal or any
// other: the room it was laid in, the arrangement of that room it stood in,
// what a hand set out, and which holder (and which place in it) each thing
// waits in.
//
// THE RECORD is one JSON document with one signature, a member of the table
// `journal:setting` (core pool-registry.ts; a SET, members named by their own
// signature, kept and offered like `recipe:setting`):
//
//   { "journal:setting": 1, room, arrangement, out, in, name?, picture? }
//
//   room         the room's word: a setting the registry holds (`daylight-
//                desk`); a word it does not hold opens the daylight desk, as
//                a journal's own choice does
//   arrangement  which of the room's arrangements it was laid in (`composed`,
//                `set-out`); '' where the room keeps one
//   out          the words of what a hand set out of its holders, each once,
//                in order
//   in           where each thing waits: [thing, holder, place], one row a
//                thing, in order of the thing's word
//   name         the participant's own words for it, where they gave some
//   picture      the room as it stood when it was kept, by signature: the
//                card it is offered on in the chooser shows it
//
// Everything is a WORD (an artifact's name, a seat's name: kit/decor.ts) or
// a signature. Nothing names a tile, a route or a position on a screen, so a
// kept room laid in another journal, on another screen, is the same room.
//
// STRICT. A record may come from someone else's hive: the reader refuses
// what the format does not say, with a code, and never mends; the bytes must
// be spelled exactly as `keptSettingBytes` spells them, so one arrangement
// is one signature.
//
// ON THE TILE the same arrangement is said in two text fields of the
// journal's `setting` trait (settings/pick/setting-word.ts SETTING_SCHEMA):
// `out`, the words apart by spaces, and `in`, `thing:holder:place` apart by
// spaces. The two spellings are here, once, for the layout that keeps them
// and for the chooser that lays a kept room back onto a tile.
//
// THE TILE'S LIMITS ARE THE RECORD'S. A kept room is laid back onto a tile,
// and a tile refuses a field that runs past its schema's `max` (kit/decor.ts
// 'range'), so a record the tile could only lay in part would be a room laid
// half. The reader refuses such a record outright (`arrangement`, `out`,
// `in`), by the numbers the tile's schema says (settings/pick/setting-
// word.ts SETTING_SCHEMA), read from it here and never written twice.
//
// Pure: no DOM, no store, no IoC. It exports and never registers.

import { SignatureService, isSignature } from '@hypercomb/core'
import { SETTING_SCHEMA } from '../pick/setting-word.js'

/** The table a kept room is a member of. Its address is derived by the store, never spelled here. */
export const KEPT_SETTING_MEANING = 'journal:setting'
/** The self-declaring key of a kept room; its value is the format version. */
export const KEPT_SETTING_KEY = 'journal:setting'

export const KEPT_SETTING_LIMITS = Object.freeze({
  /** A record, in bytes. */
  bytes: 4 * 1024,
  /** A word: an artifact's, a seat's, a room's, an arrangement's. */
  word: 64,
  /** The things set out, and the things in a holder, each. */
  things: 64,
  /** The participant's name for it. */
  name: 80,
})

/** The fields of the `setting` trait the arrangement is kept in on a tile. */
export const KEPT_OUT_FIELD = 'out'
export const KEPT_IN_FIELD = 'in'

/** How long the tile lets a field run (its schema's `max`); where the
 *  schema has no such field yet, the record's own limits are all there is. */
const tileMax = (field: string): number => {
  const max = (SETTING_SCHEMA as Readonly<Record<string, { readonly max?: number } | undefined>>)[field]?.max
  return typeof max === 'number' && max > 0 ? max : Number.POSITIVE_INFINITY
}

/** The longest each field a kept room lays on a tile may be, as the tile's
 *  schema says it: a record past one is refused, never laid in part. */
export const KEPT_TILE_LIMITS = Object.freeze({
  arrangement: tileMax('arrangement'),
  [KEPT_OUT_FIELD]: tileMax(KEPT_OUT_FIELD),
  [KEPT_IN_FIELD]: tileMax(KEPT_IN_FIELD),
} as const)

const L = KEPT_SETTING_LIMITS

/** Where one thing waits: in which holder, in which of its places. */
export interface KeptSeat {
  readonly guest: string
  readonly holder: string
  readonly seat: string
}

/** A kept room as it is written. */
export interface KeptSettingDocument {
  readonly room: string
  readonly arrangement: string
  readonly out: readonly string[]
  readonly seats: readonly KeptSeat[]
  readonly name?: string
  readonly picture?: string
}

/** A kept room as it is read back: with the signature it is kept under. */
export interface KeptSetting extends KeptSettingDocument {
  readonly sig: string
}

/** Why bytes are not a kept room. */
export type KeptRefusal =
  | 'size' | 'json' | 'version' | 'unknownField' | 'room' | 'arrangement' | 'out' | 'in' | 'name' | 'picture' | 'spelling' | 'signature'

export type KeptParsed =
  | { readonly ok: true; readonly setting: KeptSetting }
  | { readonly ok: false; readonly refusal: KeptRefusal }

// ── the rules ──────────────────────────────────────────────────────────

/** A word as the decoration kit says one: what artifacts, seats and rooms
 *  are called (scene/seams/layout.ts reads `out` by the same rule). */
const WORD = /^[a-z0-9][a-z0-9.-]*$/i
export const isKeptWord = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= L.word && WORD.test(value)

const CONTROL = /[\u0000-\u001f\u007f]/
const BIDI = /[‪-‮⁦-⁩]/
/** The participant's name for a kept room: one line, not blank, short. */
export const isKeptName = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim() && value === value.trim() && value.length <= L.name && !CONTROL.test(value) && !BIDI.test(value)

const KEYS: ReadonlySet<string> = new Set([KEPT_SETTING_KEY, 'room', 'arrangement', 'out', 'in', 'name', 'picture'])

const byWord = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
const seatOrder = (a: KeptSeat, b: KeptSeat): number => byWord(a.guest, b.guest) || byWord(a.holder, b.holder) || byWord(a.seat, b.seat)

/** The things set out, each once, in order. */
const outOf = (words: Iterable<string>): string[] => [...new Set([...words].filter(isKeptWord))].sort(byWord)

/**
 * Where things wait, in order: a thing in one place, a place holding one
 * thing (the first said keeps it), nothing set out sitting anywhere, nothing
 * sitting in itself.
 */
function seatsOf(seats: Iterable<KeptSeat>, out: ReadonlySet<string> = new Set()): KeptSeat[] {
  const guests = new Set<string>(), places = new Set<string>()
  const kept: KeptSeat[] = []
  for (const one of seats) {
    if (!isKeptWord(one.guest) || !isKeptWord(one.holder) || !isKeptWord(one.seat)) continue
    if (one.guest === one.holder || out.has(one.guest) || guests.has(one.guest)) continue
    const place = `${one.holder}\n${one.seat}`
    if (places.has(place)) continue
    guests.add(one.guest)
    places.add(place)
    kept.push(Object.freeze({ guest: one.guest, holder: one.holder, seat: one.seat }))
  }
  return kept.sort(seatOrder)
}

/** A document said in its one spelling: what was given, put in order, each
 *  thing once. Words that are not words are left out. */
export function keptSettingDocument(given: {
  readonly room: string
  readonly arrangement?: string
  readonly out?: Iterable<string>
  readonly seats?: Iterable<KeptSeat>
  readonly name?: string
  readonly picture?: string | null
}): KeptSettingDocument {
  const out = outOf(given.out ?? [])
  const name = typeof given.name === 'string' ? given.name.trim() : ''
  return Object.freeze({
    room: given.room,
    arrangement: given.arrangement ?? '',
    out: Object.freeze(out),
    seats: Object.freeze(seatsOf(given.seats ?? [], new Set(out))),
    ...(name ? { name } : {}),
    ...(given.picture ? { picture: given.picture } : {}),
  })
}

/** The record's canonical bytes. */
export function keptSettingBytes(doc: KeptSettingDocument): Uint8Array {
  const record: Record<string, unknown> = {
    [KEPT_SETTING_KEY]: 1,
    room: doc.room,
    arrangement: doc.arrangement,
    out: [...doc.out],
    in: doc.seats.map(one => [one.guest, one.holder, one.seat]),
  }
  if (doc.name !== undefined) record['name'] = doc.name
  if (doc.picture !== undefined) record['picture'] = doc.picture
  return new TextEncoder().encode(JSON.stringify(record))
}

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, at) => byte === b[at])
const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

/** The document an object says, or why it says none. */
function readDocument(raw: Record<string, unknown>): KeptSettingDocument | KeptRefusal {
  if (raw[KEPT_SETTING_KEY] !== 1) return 'version'
  for (const key of Object.keys(raw)) if (!KEYS.has(key)) return 'unknownField'
  const { room, arrangement, out, name, picture } = raw
  if (!isKeptWord(room)) return 'room'
  if (arrangement !== '' && !isKeptWord(arrangement)) return 'arrangement'
  if (!Array.isArray(out) || out.length > L.things || !out.every(isKeptWord)) return 'out'
  const rows = raw['in']
  if (!Array.isArray(rows) || rows.length > L.things) return 'in'
  const seats: KeptSeat[] = []
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 3 || !row.every(isKeptWord)) return 'in'
    seats.push({ guest: row[0] as string, holder: row[1] as string, seat: row[2] as string })
  }
  if (name !== undefined && !isKeptName(name)) return 'name'
  if (picture !== undefined && !isSignature(picture)) return 'picture'
  const doc = keptSettingDocument({ room, arrangement: arrangement as string, out: out as string[], seats, name: name as string | undefined, picture: picture as string | undefined })
  // What the tile could not take whole is no record: never a room laid in part.
  if (doc.arrangement.length > KEPT_TILE_LIMITS.arrangement) return 'arrangement'
  if (keptOutText(doc.out).length > KEPT_TILE_LIMITS.out) return 'out'
  if (keptSeatsText(doc.seats).length > KEPT_TILE_LIMITS.in) return 'in'
  return doc
}

/**
 * Read a kept room back from its bytes: the record it says and the
 * signature it is kept under, or why it is none. Where `expected` is given,
 * the bytes must hash to it. Never throws.
 */
export async function parseKeptSetting(bytes: Uint8Array, expected?: string): Promise<KeptParsed> {
  if (bytes.byteLength > L.bytes) return { ok: false, refusal: 'size' }
  let raw: unknown
  try { raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) } catch { return { ok: false, refusal: 'json' } }
  if (!isPlainObject(raw)) return { ok: false, refusal: 'json' }
  const doc = readDocument(raw)
  if (typeof doc === 'string') return { ok: false, refusal: doc }
  // One arrangement, one spelling: anything else would be another signature.
  if (!sameBytes(keptSettingBytes(doc), bytes)) return { ok: false, refusal: 'spelling' }
  const sig = await SignatureService.sign(exact(bytes))
  if (expected !== undefined && sig !== expected) return { ok: false, refusal: 'signature' }
  return { ok: true, setting: Object.freeze({ ...doc, sig }) }
}

/** A document, made: its bytes and the signature they hash to; null where it
 *  says what no record may (a room that is no word, too many things, too
 *  many bytes). */
export async function makeKeptSetting(doc: KeptSettingDocument): Promise<{ readonly setting: KeptSetting; readonly bytes: Uint8Array } | null> {
  const bytes = keptSettingBytes(doc)
  const parsed = await parseKeptSetting(bytes)
  return parsed.ok ? { setting: parsed.setting, bytes } : null
}

/** Whether two records lay the room the same: the same room in the same
 *  arrangement, the same things out, each thing in the same place. Their
 *  names and pictures are not the room. */
export function sameKeptArrangement(a: KeptSettingDocument, b: KeptSettingDocument): boolean {
  const x = keptSettingDocument(a), y = keptSettingDocument(b)
  return x.room === y.room && x.arrangement === y.arrangement
    && x.out.join(' ') === y.out.join(' ')
    && keptSeatsText(x.seats) === keptSeatsText(y.seats)
}

// ── how a tile says it ────────────────────────────────────────────────

/** The `out` field: the words set out, apart by spaces, in order. */
export const keptOutText = (words: Iterable<string>): string => outOf(words).join(' ')

/** The words an `out` field says, each once. */
export const keptOutOf = (text: unknown): string[] => outOf(String(text ?? '').split(/\s+/))

/** The `in` field: `thing:holder:place`, apart by spaces, in order. */
export const keptSeatsText = (seats: Iterable<KeptSeat>): string =>
  seatsOf(seats).map(one => `${one.guest}:${one.holder}:${one.seat}`).join(' ')

/** Where an `in` field says each thing waits. What does not read is left out. */
export function keptSeatsOf(text: unknown): KeptSeat[] {
  const seats: KeptSeat[] = []
  for (const token of String(text ?? '').split(/\s+/)) {
    const [guest, holder, seat, more] = token.split(':')
    if (more !== undefined || guest === undefined || holder === undefined || seat === undefined) continue
    seats.push({ guest, holder, seat })
  }
  return seatsOf(seats)
}

// ── what the room shows, as a record ──────────────────────────────────

/** What a kept room is taken from: the room and arrangement the journal
 *  stands in, what its tile says a hand set out, and what stands now and
 *  where each thing sits (the stage's `names` and `seatOf`). */
export interface KeptFromRoom {
  readonly room: string
  readonly arrangement?: string
  readonly out?: Iterable<string>
  readonly names: readonly string[]
  seatOf(name: string): { readonly host: string; readonly seat: string } | null
  /** Where the journal's tile says each thing waits (its `in`): kept for
   *  every thing the stage seats nowhere now. A narrow surface seats
   *  nothing (its rows lay everything in the open, scene/seams/layout.ts),
   *  and what a hand put away on a wide one must not be lost by keeping the
   *  room on a phone. */
  readonly held?: Iterable<KeptSeat>
  readonly name?: string
  readonly picture?: string | null
}

/** The room as it stands, as a record: everything that sits in a holder,
 *  where it sits; everything a hand set out; and, for what the stage seats
 *  nowhere now, where the tile says it waits. The stage says first. */
export function keptFromRoom(from: KeptFromRoom): KeptSettingDocument {
  const out = new Set(outOf(from.out ?? []))
  const seats: KeptSeat[] = []
  const seated = new Set<string>()
  for (const name of from.names) {
    if (out.has(name)) continue
    const sits = from.seatOf(name)
    if (!sits) continue
    seats.push({ guest: name, holder: sits.host, seat: sits.seat })
    seated.add(name)
  }
  for (const one of from.held ?? []) if (!seated.has(one.guest) && !out.has(one.guest)) seats.push(one)
  return keptSettingDocument({ room: from.room, arrangement: from.arrangement, out, seats, name: from.name, picture: from.picture })
}

/** What a tile is given when a kept room is laid on it: the arrangement and
 *  the two text fields, beside its room. */
export interface KeptFields {
  readonly arrangement?: string
  readonly out?: string
  readonly in?: string
}

/** The fields a kept room lays on a journal's `setting` tile. */
export const keptFields = (doc: KeptSettingDocument): KeptFields => ({
  arrangement: doc.arrangement,
  [KEPT_OUT_FIELD]: keptOutText(doc.out),
  [KEPT_IN_FIELD]: keptSeatsText(doc.seats),
})
