// revolucionstyle.com/journal/night/journal-night.ts
//
// A LOUNGE NIGHT (W3-08; the last row of the master plan's section 10, "Meet").
//
// An evening as a meeting with a room and its code, and the smokes posted that
// night gathered under it. Nothing here is a new protocol. A night is three
// things the hive already has, tied by one key in the leader's own signed index:
//
//   THE MEETING  a calendar record (calendar/event.ts `eventText`), on the
//                host as an atom, named `event:<E>` and `rsvp:<E>` in the
//                leader's index as the `event` word names any meeting. Its
//                `series` is the journal's tile, its `host` the door people
//                join at. Who is coming is that meeting's own list.
//   THE ROOM     an open entry pool for `journal:entry` (pools/open-entries.ts)
//                opened on a page at the night's door, with the journal's own
//                form (journal/offer/journal-form.ts). Its code is the night's
//                code: a phone that scans it posts a smoke and reads the room
//                back (journal/post). The pool IS the evening: what gathers
//                under a night is every readable row of its room, never a
//                window on a clock (journal/post/journal-post-entry.ts says
//                the same of "tonight").
//   THE TIE      `journal:night:<E>` in the leader's signed index. While the
//                night is only announced it names E itself; once the room is
//                open it names O, the room's opening record. The index already
//                names the room `entries:<H>` -> O, so E, O and H meet in one
//                signed map and no second document says so. Nothing here is a
//                secret: O and H are public names, and the room's address
//                still needs the code.
//   KEPT         after the night the leader keeps it: the room's smokes are
//                brought home as entry tiles (journal/keep), and one small
//                record lists the entries the room held, by signature. The
//                index names it `journal:night-kept:<E>`. A room is let go 30
//                days past its end; the kept record is what still says which
//                smokes were that night's, and it is how a wall card is joined
//                to its night: by the entry's signature, exactly.
//
// A new pool of meaning is not minted, no core export is added, and no tile is
// made: the night lives in the leader's index and on the host, like every
// meeting. A kept record names entries by signature only; an entry carries a
// salt (journal-document.ts), so the list tells a stranger nothing.
//
// Pure: no DOM, no network, no storage. It exports and never registers.

import { SignatureService } from '@hypercomb/core'
import { EVENT_MAX_BYTES, EVENT_TYPE_MAX, coming, eventText, hereNow, type EventRecord, type Rsvp } from '../../../calendar/event.js'
import { ENTRY_LIMITS, entryKeyOf, isEntryLine, latestEntryUntil } from '../../../pools/open-entries.js'
import { bareHost, isLoopbackHost, zoneDoor } from '../../../sharing/zone-door.js'
import { roomTonight, type RoomPost } from '../post/journal-post-entry.js'
import { cigarLine, type WallCard } from '../wall/wall-read.js'
import { journalWord } from '../words/journal-words.js'
import { en as ENGLISH } from './words/words.json'

const SIG = /^[0-9a-f]{64}$/
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/

// ── words ───────────────────────────────────────────────────────────────────

/** Every word this directory says, by its key. */
export type NightWordKey = keyof typeof ENGLISH

const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/** The night's word for a key, in the language the hive is speaking; its English from this directory's fragment otherwise. */
export function nightWord(key: NightWordKey, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  return said !== key ? said : fill(ENGLISH[key], params)
}

// ── the numbers ─────────────────────────────────────────────────────────────

export const NIGHT_LIMITS = Object.freeze({
  /** A night's name is also its room's title: one line, as a pool's title is. */
  title: ENTRY_LIMITS.title,
  /** Where it is: one line. */
  where: 160,
  /** A night that says when it starts and not when it ends runs this long. */
  hoursOpen: 6,
  /** The room takes smokes this long past the night's end: until the morning after. */
  graceSeconds: 12 * 3600,
  /** Entries one kept record lists: as many as a room lists. */
  entries: ENTRY_LIMITS.listed,
  /** A kept record, in bytes: 256 signatures and its three names, with room to spare. */
  keptBytes: 24 * 1024,
})

// ── the names in the leader's index ─────────────────────────────────────────

/** The key that makes a meeting a lounge night: it names E (announced) or O (its room's opening record). */
export const nightIndexKey = (event: string): string => `journal:night:${event}`
/** The key that names a night's kept record. */
export const nightKeptIndexKey = (event: string): string => `journal:night-kept:${event}`
/** The two keys the `event` word names a meeting by (calendar/event.queen.ts): on the calendar, and its list open. */
export const meetingIndexKeys = (event: string): { listed: string; list: string } =>
  ({ listed: `event:${event}`, list: `rsvp:${event}` })

const NIGHT_KEY = /^journal:night:([0-9a-f]{64})$/
const KEPT_KEY = /^journal:night-kept:([0-9a-f]{64})$/
const LISTED_KEY = /^event:([0-9a-f]{64})$/
const LIST_KEY = /^rsvp:([0-9a-f]{64})$/

/** A night's room, as the index alone says it. */
export interface NightRoomNamed {
  /** O: the room's opening record. */
  readonly record: string
  /** H: what the index names the pool by; '' once the room was recycled. */
  readonly pool: string
  /** Open, closed sooner or by the leader, or let go (its keys left the index). */
  readonly state: 'open' | 'closed' | 'gone'
}

/** One night a signed index names. */
export interface NightNamed {
  /** E: the meeting record's signature. */
  readonly event: string
  /** The index lists the meeting on the calendar. */
  readonly listed: boolean
  /** The index opens the meeting's list of who is coming. */
  readonly list: boolean
  /** Its room, or null while the night is only announced. */
  readonly room: NightRoomNamed | null
  /** K: its kept record, or null. */
  readonly kept: string | null
}

/**
 * Every lounge night an index's roots name, by the meeting's signature in
 * plain order. A room is placed by its opening record: the same O the index
 * names under `entries:<H>` (open) or `entries-closed:<H>` (closed wins).
 */
export function nightsOfRoots(roots: Readonly<Record<string, unknown>> | null | undefined): NightNamed[] {
  const named = new Map<string, string>()
  const kept = new Map<string, string>()
  const listed = new Set<string>()
  const lists = new Set<string>()
  const pools = new Map<string, { pool: string; state: 'open' | 'closed' }>()
  for (const [key, value] of Object.entries(roots ?? {})) {
    const sig = String(value ?? '').toLowerCase()
    if (!SIG.test(sig)) continue
    const night = NIGHT_KEY.exec(key)?.[1]
    if (night) { named.set(night, sig); continue }
    const keptOf = KEPT_KEY.exec(key)?.[1]
    if (keptOf) { kept.set(keptOf, sig); continue }
    const on = LISTED_KEY.exec(key)?.[1]
    if (on) { if (on === sig) listed.add(on); continue }
    const open = LIST_KEY.exec(key)?.[1]
    if (open) { lists.add(open); continue }
    const entry = entryKeyOf(key)
    if (!entry || entry.as === 'hidden') continue
    const held = pools.get(sig)
    if (!held || entry.as === 'closed') pools.set(sig, { pool: entry.pool, state: entry.as })
  }
  return [...named].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([event, value]): NightNamed => {
    const placed = value === event ? null : pools.get(value)
    return {
      event,
      listed: listed.has(event),
      list: lists.has(event),
      room: value === event ? null : { record: value, pool: placed?.pool ?? '', state: placed?.state ?? 'gone' },
      kept: kept.get(event) ?? null,
    }
  })
}

// ── the meeting a night is ──────────────────────────────────────────────────

/** What a leader says of a night. */
export interface NightAsk {
  readonly title: string
  /** The night's own day where it happens, YYYY-MM-DD. */
  readonly date: string
  /** HH:MM it starts, and HH:MM it ends (only with a start; an end before the start is past midnight). */
  readonly time?: string
  readonly ends?: string
  readonly where: string
  /** The journal's tile: its route name. */
  readonly series: string
  /** The door people join at, where its room opens. */
  readonly door: string
  /** What kind of meeting it is, in the leader's own words. */
  readonly type?: string
  /** The night this one corrects, by its signature. */
  readonly replaces?: string
}

export type NightAskRefusal = 'title' | 'date' | 'time' | 'where' | 'series' | 'door'

/** The fields `eventText` spells a meeting from. */
export type NightMeetingFields = Parameters<typeof eventText>[0]

export type NightMeeting =
  | { readonly ok: true; readonly fields: NightMeetingFields }
  | { readonly ok: false; readonly refusal: NightAskRefusal }

const oneLine = (text: unknown): string => String(text ?? '').replace(/\s+/g, ' ').trim()

/** A real day of the calendar, spelled YYYY-MM-DD. */
const isDate = (text: string): boolean => {
  const m = DATE.exec(text)
  if (!m) return false
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const made = new Date(Date.UTC(year, month - 1, day))
  return made.getUTCFullYear() === year && made.getUTCMonth() === month - 1 && made.getUTCDate() === day
}

/** HH:MM as the record spells it, or '' for anything else. `9:15` is `09:15`. */
const timeOf = (text: unknown): string => {
  const m = TIME.exec(String(text ?? '').trim())
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : ''
}

/**
 * The door a night of `series` is joined at on `host`, as the `event` word
 * places any meeting (calendar/event.queen.ts): the tile's own address there,
 * `<series>.<host>`, unless the host is already that. A machine on loopback
 * has no names in front of it, so there the host is its own door.
 */
export function nightDoor(series: string, host: string): string {
  const bare = bareHost(host)
  const tile = String(series ?? '').trim().toLowerCase()
  if (!bare || !tile || isLoopbackHost(bare) || bare.split('.')[0] === tile) return bare
  return `${tile}.${bare}`
}

/**
 * A night as the meeting it is: checked, then the fields the calendar spells
 * its record from. The name is one line a room can take as its title; an end
 * needs a start; the door is a host. It checks no clock.
 */
export function nightMeeting(ask: NightAsk): NightMeeting {
  const title = oneLine(ask?.title)
  if (!isEntryLine(title, NIGHT_LIMITS.title)) return { ok: false, refusal: 'title' }
  const date = String(ask?.date ?? '').trim()
  if (!isDate(date)) return { ok: false, refusal: 'date' }
  const said = { time: String(ask?.time ?? '').trim(), ends: String(ask?.ends ?? '').trim() }
  const time = timeOf(said.time)
  const ends = timeOf(said.ends)
  if ((said.time && !time) || (said.ends && !ends) || (ends && !time)) return { ok: false, refusal: 'time' }
  const where = oneLine(ask?.where)
  if (!isEntryLine(where, NIGHT_LIMITS.where)) return { ok: false, refusal: 'where' }
  const series = String(ask?.series ?? '').trim().toLowerCase()
  if (!series || /\s/.test(series) || series.length > 128) return { ok: false, refusal: 'series' }
  const door = bareHost(ask?.door)
  if (!door || /\s/.test(door)) return { ok: false, refusal: 'door' }
  const type = oneLine(ask?.type).slice(0, EVENT_TYPE_MAX).trim()
  const replaces = String(ask?.replaces ?? '').trim().toLowerCase()
  return {
    ok: true,
    fields: {
      title, ...(type ? { type } : {}), date, ...(time ? { time } : {}), ...(time && ends ? { ends } : {}),
      where, series, host: door, ...(SIG.test(replaces) ? { replaces } : {}),
    },
  }
}

/** Is this meeting small enough to be one (calendar/event.ts EVENT_MAX_BYTES)? */
export const fitsMeeting = (text: string): boolean => new TextEncoder().encode(text).byteLength <= EVENT_MAX_BYTES

// ── when a night is, and how long its room stays open ───────────────────────

/** Whole seconds of a day and a time of day. */
export type SecondsOf = (date: string, time: string) => number

/** A day and a time as this device's own clock places them: the leader is where the night is. */
export const deviceSeconds: SecondsOf = (date, time) => {
  const d = DATE.exec(date)
  const t = TIME.exec(time)
  if (!d || !t) return NaN
  return Math.floor(new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]), 0, 0).getTime() / 1000)
}

/**
 * The night's start and end, whole seconds. With a start and an end, an end
 * at or before the start is past midnight. With a start alone it runs
 * `hoursOpen`. With no time it is the whole day.
 */
export function nightSpan(record: Pick<EventRecord, 'date' | 'time' | 'ends'>, secondsOf: SecondsOf = deviceSeconds): { readonly start: number; readonly end: number } {
  const midnight = secondsOf(record.date, '00:00')
  if (!record.time) return { start: midnight, end: midnight + 86_400 }
  const start = secondsOf(record.date, record.time)
  if (!record.ends) return { start, end: start + NIGHT_LIMITS.hoursOpen * 3600 }
  const end = secondsOf(record.date, record.ends)
  return { start, end: end > start ? end : end + 86_400 }
}

export type NightRoomEnd =
  | { readonly ok: true; readonly until: number }
  /** The night and its morning after have passed. */
  | { readonly ok: false; readonly refusal: 'over' }
  /** A room runs 31 days at most: this one can open from `from`, whole seconds. */
  | { readonly ok: false; readonly refusal: 'early'; readonly from: number }
  | { readonly ok: false; readonly refusal: 'when' }

/**
 * When a night's room ends: the night's end and the morning after, kept
 * inside what a pool may run (pools/open-entries.ts `latestEntryUntil`, the one
 * place that cap is computed). A room is never opened for a night already
 * past, and not yet for one further off than a pool lasts.
 */
export function nightRoomUntil(span: { readonly start: number; readonly end: number }, nowSeconds: number): NightRoomEnd {
  if (!Number.isFinite(span?.start) || !Number.isFinite(span?.end) || !Number.isFinite(nowSeconds)) return { ok: false, refusal: 'when' }
  const until = Math.floor(span.end) + NIGHT_LIMITS.graceSeconds
  const now = Math.floor(nowSeconds)
  if (until <= now) return { ok: false, refusal: 'over' }
  if (until > latestEntryUntil(now)) {
    return { ok: false, refusal: 'early', from: until - (ENTRY_LIMITS.untilMaxSeconds - ENTRY_LIMITS.clockMarginSeconds) }
  }
  return { ok: true, until }
}

/** A night's day and hours as this device's language says them. */
export function nightWhenWords(record: Pick<EventRecord, 'date' | 'time' | 'ends'>, locale?: string): string {
  const plain = `${record.date}${record.time ? ` ${record.time}${record.ends ? `-${record.ends}` : ''}` : ''}`
  try {
    const d = DATE.exec(record.date)
    if (!d) return plain
    const day = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), 12, 0, 0, 0)
    const said = day.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })
    return said ? `${said}${record.time ? ` ${record.time}${record.ends ? `-${record.ends}` : ''}` : ''}` : plain
  } catch { return plain }
}

/** A night named by its signature or by its date among those read; with a `series`, that journal's night first. */
export function pickNight<T extends { readonly event: string; readonly record: Pick<EventRecord, 'date' | 'series'> }>(
  nights: readonly T[], ref: string, series = '',
): T | null {
  const wanted = String(ref ?? '').trim().toLowerCase()
  if (SIG.test(wanted)) return nights.find(night => night.event === wanted) ?? null
  if (!isDate(wanted)) return null
  const dated = nights.filter(night => night.record.date === wanted)
  return dated.find(night => night.record.series === series.trim().toLowerCase()) ?? dated[0] ?? null
}

// ── the kept record ─────────────────────────────────────────────────────────

/** The self-declaring key of a kept record; its value is the format version. */
export const NIGHT_KEPT_KEY = 'journal:night'

/** What a kept night says: the meeting, its room, and the entries the room held, each by signature. */
export interface NightKeptDocument {
  /** E. */
  readonly event: string
  /** O. */
  readonly room: string
  /** Entry documents, each once, in plain order. */
  readonly entries: readonly string[]
}

export type NightKeptRefusal = 'bytes' | 'json' | 'version' | 'field' | 'signature-field' | 'count' | 'order' | 'spelling' | 'signature'

export type ParsedNightKept =
  | { readonly ok: true; readonly kept: NightKeptDocument; readonly sig: string; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: NightKeptRefusal }

const KEPT_FIELDS: ReadonlySet<string> = new Set([NIGHT_KEPT_KEY, 'event', 'room', 'entries'])
const utf8 = new TextEncoder()

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const isBytes = (value: unknown): value is Uint8Array =>
  value instanceof Uint8Array || Object.prototype.toString.call(value) === '[object Uint8Array]'
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, at) => byte === b[at])
const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

/** The canonical bytes of a kept record: its key, the meeting, the room, the entries, in that order. It checks nothing. */
export const nightKeptBytes = (doc: NightKeptDocument): Uint8Array =>
  utf8.encode(JSON.stringify({ [NIGHT_KEPT_KEY]: 1, event: doc.event, room: doc.room, entries: [...doc.entries] }))

/**
 * Read a kept record from its bytes. Strict: at most 24 KB, the key and the
 * three names and nothing else, every one a signature, the entries each once
 * in plain order, and spelled exactly as `nightKeptBytes` spells it. Pass the
 * signature the index names and a mismatch is refused. Never throws.
 */
export async function parseNightKept(bytes: Uint8Array, expectedSig?: string): Promise<ParsedNightKept> {
  try {
    if (!isBytes(bytes) || bytes.byteLength > NIGHT_LIMITS.keptBytes) return { ok: false, refusal: 'bytes' }
    const sig = await SignatureService.sign(exact(bytes))
    if (expectedSig !== undefined && sig !== expectedSig) return { ok: false, refusal: 'signature' }
    let doc: unknown
    try { doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) } catch { return { ok: false, refusal: 'json' } }
    if (!isPlainObject(doc)) return { ok: false, refusal: 'json' }
    if (doc[NIGHT_KEPT_KEY] !== 1) return { ok: false, refusal: 'version' }
    for (const name of Object.keys(doc)) if (!KEPT_FIELDS.has(name)) return { ok: false, refusal: 'field' }
    const { event, room, entries } = doc
    if (typeof event !== 'string' || !SIG.test(event) || typeof room !== 'string' || !SIG.test(room)) return { ok: false, refusal: 'signature-field' }
    if (!Array.isArray(entries)) return { ok: false, refusal: 'field' }
    if (entries.length > NIGHT_LIMITS.entries) return { ok: false, refusal: 'count' }
    if (!entries.every((entry): entry is string => typeof entry === 'string' && SIG.test(entry))) return { ok: false, refusal: 'signature-field' }
    if (entries.some((entry, at) => at > 0 && entries[at - 1]! >= entry)) return { ok: false, refusal: 'order' }
    const kept: NightKeptDocument = Object.freeze({ event, room, entries: Object.freeze([...entries]) })
    if (!sameBytes(nightKeptBytes(kept), bytes)) return { ok: false, refusal: 'spelling' }
    return { ok: true, kept, sig, bytes }
  } catch { return { ok: false, refusal: 'bytes' } }
}

/** Make a kept record: the entries once each in plain order, checked as a reader would check it. Never throws. */
export async function makeNightKept(doc: NightKeptDocument): Promise<ParsedNightKept> {
  try {
    const entries = [...new Set((Array.isArray(doc?.entries) ? doc.entries : []).map(entry => String(entry ?? '').toLowerCase()))].sort()
    return await parseNightKept(nightKeptBytes({ event: String(doc?.event ?? ''), room: String(doc?.room ?? ''), entries }))
  } catch { return { ok: false, refusal: 'bytes' } }
}

// ── what gathers under a night ──────────────────────────────────────────────

/** The smokes of one cigar posted that night. */
export interface NightCigar {
  /** The cigar record's signature (CT5); '' for the smokes that name no cigar. */
  readonly cigar: string
  /** The cigar as its first poster wrote it. */
  readonly said: string
  /** Newest first. */
  readonly posts: readonly RoomPost[]
  /** People who posted it: the posters' keys, once each. */
  readonly posters: number
}

/** A night with everything under it. */
export interface NightGathering {
  /** E. */
  readonly event: string
  readonly record: EventRecord
  /** Who says they are coming, in the order they said so; a check-in counts. */
  readonly coming: readonly Rsvp[]
  /** Who has checked in. */
  readonly here: readonly Rsvp[]
  /** The room's smokes, newest first. */
  readonly posts: readonly RoomPost[]
  /** People who posted: the posters' keys, once each. */
  readonly posters: number
  /** The entries the room held, by signature, each once, in plain order: what a kept record lists. */
  readonly entries: readonly string[]
  /** The same smokes by cigar: the most people first, then the newest. */
  readonly cigars: readonly NightCigar[]
  /** Members of the room that are not journal posts: left out. */
  readonly unread: number
}

const newestFirst = (a: RoomPost, b: RoomPost): number => b.at - a.at || (a.member < b.member ? -1 : a.member > b.member ? 1 : 0)

/**
 * Gather a night: the meeting, its standing claims, and the room's posts as
 * they were read (journal/post/journal-post-entry.ts `readRoomPosts`). Posts
 * are joined by cigar through the one record signature, however each person
 * spelled it.
 */
export function gatherNight(night: {
  readonly event: string
  readonly record: EventRecord
  readonly rsvps?: readonly Rsvp[]
  readonly posts?: readonly RoomPost[]
  readonly unread?: number
}): NightGathering {
  const posts = roomTonight(night.posts ?? [])
  const groups = new Map<string, RoomPost[]>()
  for (const post of posts) {
    const cigar = post.cigarSig ?? ''
    const held = groups.get(cigar)
    if (held) held.push(post)
    else groups.set(cigar, [post])
  }
  const cigars = [...groups].map(([cigar, of]): NightCigar => {
    const first = [...of].reverse().find(post => post.cigar)
    return { cigar, said: first?.cigar ? cigarLine(first.cigar) : '', posts: of, posters: new Set(of.map(post => post.signer)).size }
  }).sort((a, b) => (a.cigar === '' ? 1 : 0) - (b.cigar === '' ? 1 : 0) || b.posters - a.posters || newestFirst(a.posts[0]!, b.posts[0]!))
  const standing = [...(night.rsvps ?? [])]
  return {
    event: night.event,
    record: night.record,
    coming: coming(standing),
    here: hereNow(standing),
    posts,
    posters: new Set(posts.map(post => post.signer)).size,
    entries: [...new Set(posts.map(post => post.sig))].sort(),
    cigars,
    unread: night.unread ?? 0,
  }
}

/**
 * The wall's cards that are a night's: those whose entry is one the night
 * holds, by signature. A smoke brought home keeps its maker's signature
 * (journal/keep), so a published card joins its night exactly, with no clock.
 */
export function nightCards<T extends Pick<WallCard, 'journal'>>(cards: readonly T[], entries: readonly string[]): T[] {
  const held = new Set(entries)
  return cards.filter(card => held.has(card.journal))
}

// ── a night said on the line ────────────────────────────────────────────────

/** What can be asked of a night. */
export const NIGHT_ACTS = ['announce', 'open', 'code', 'close', 'keep', 'coming', 'arrived', 'read', 'list'] as const
export type NightAct = (typeof NIGHT_ACTS)[number]

/** The verbs a line may begin with, each an act. A line that begins with a day announces; `replace` opens anew. */
const LINE_VERBS: Readonly<Record<string, NightAct>> = Object.freeze({
  open: 'open', replace: 'open', code: 'code', close: 'close', keep: 'keep', coming: 'coming', arrived: 'arrived', list: 'list',
})

/** A line about a night, read: which act, which night, who, on which host. */
export interface NightLine {
  readonly act: NightAct | ''
  /** A night by its date or signature. */
  readonly ref: string
  /** The name of who is coming. */
  readonly who: string
  readonly host: string
  /** `replace`: open the room though the page's last room still holds smokes. */
  readonly letGo: boolean
  /** An announcement's own words: the day, the hours, the place, the name, and the night it corrects. */
  readonly date: string
  readonly time: string
  readonly ends: string
  readonly where: string
  readonly title: string
  /** What kind of meeting, when the line says: `| <kind>` closes it. */
  readonly type: string
  readonly replaces: string
}

const NO_LINE: NightLine = Object.freeze({
  act: '', ref: '', who: '', host: '', letGo: false, date: '', time: '', ends: '', where: '', title: '', type: '', replaces: '',
})

/**
 * `<date> [<time>[-<ends>]] at <where> [: <title>]`, the calendar's own way of
 * saying a meeting. A COPY, OWED BACK: this pattern, the `on <host>` / `@<host>`
 * reading, `replaces <sig>` and the `|` cut below are calendar/event.queen.ts
 * `parseEventArgs`, which cannot be imported because its file registers a
 * queen when it is loaded. Once the calendar moves that reader to a file that
 * registers nothing, these go and the night imports it. Until then
 * journal-night-line.spec.ts holds the two to the same answer, line by line.
 */
const ANNOUNCED = /^(\d{4}-\d{2}-\d{2})(?:\s+(\d{1,2}:\d{2})(?:\s*[-\u2013]\s*(\d{1,2}:\d{2}))?)?\s+at\s+(.+?)(?:\s*:\s*(.+))?$/is

/**
 * Read a line said after `journal night`:
 *
 *   <date> [<time>[-<ends>]] at <where> [: <title>] [| <kind>] [replaces <sig>] on <host>     announce
 *   open | code | close | keep <date|sig> on <host>
 *   replace <date|sig> on <host>                    open, letting the page's last room go
 *   coming | arrived <date|sig> as <name> on <host>
 *   <date|sig> on <host>                            read the night
 *   list on <host>
 *
 * The host is said the way publish says it, `on <host>`; `@<host>` is read
 * too, as the `event` word reads it. There is no default host: a line that
 * names none reads nothing and signs nothing. A meeting is said the way the
 * `event` word takes one, so a leader learns one grammar, and it is read to
 * the same answer: the hours spelled `09:15`, the host as its zone. A time
 * that is not a time of day stays as said, and `nightMeeting` refuses it in
 * words.
 */
export function parseNightLine(line: string): NightLine {
  let rest = String(line ?? '').trim()
  let host = ''
  const on = /(?:^|\s)on\s+(\S+)\s*$/i.exec(rest)
  if (on) { host = zoneDoor(on[1]); rest = rest.slice(0, on.index).trim() }
  else {
    const at = rest.split(/\s+/).find(part => part.startsWith('@'))
    if (at) { host = zoneDoor(at.slice(1)); rest = rest.split(/\s+/).filter(part => part !== at).join(' ') }
  }
  let replaces = ''
  const corrected = /(?:^|\s)replaces\s+([0-9a-fA-F]{64})(?=\s|$)/i.exec(rest)
  if (corrected) {
    replaces = corrected[1]!.toLowerCase()
    rest = `${rest.slice(0, corrected.index)} ${rest.slice(corrected.index + corrected[0].length)}`.replace(/\s+/g, ' ').trim()
  }
  const none: NightLine = { ...NO_LINE, host }
  const words = rest.split(/\s+/).filter(Boolean)
  const first = (words[0] ?? '').toLowerCase()
  if (!first) return none
  const act = Object.hasOwn(LINE_VERBS, first) ? LINE_VERBS[first]! : ''
  if (act === 'list') return { ...none, act }
  if (act) {
    const ref = (words[1] ?? '').toLowerCase()
    const asAt = words.findIndex((word, at) => at > 1 && word.toLowerCase() === 'as')
    const who = asAt > 0 ? words.slice(asAt + 1).join(' ').trim() : ''
    return { ...none, act, ref, who, letGo: first === 'replace' }
  }
  if (words.length === 1 && (SIG.test(first) || DATE.test(first))) return { ...none, act: 'read', ref: first }
  const said = ANNOUNCED.exec(rest)
  if (!said) return none
  // `| <kind>` closes the line, after the name or, with none, after the place.
  const cut = (text: string): [string, string] => {
    const at = text.indexOf('|')
    return at < 0 ? [text, ''] : [text.slice(0, at).trim(), text.slice(at + 1).trim()]
  }
  let where = said[4]!.trim()
  let title = (said[5] ?? '').trim()
  let type = ''
  if (title) [title, type] = cut(title)
  else [where, type] = cut(where)
  const time = said[2] ? said[2].padStart(5, '0') : ''
  const ends = time && said[3] ? said[3].padStart(5, '0') : ''
  return { ...none, act: 'announce', date: said[1]!, time, ends, where, title, type, replaces }
}
