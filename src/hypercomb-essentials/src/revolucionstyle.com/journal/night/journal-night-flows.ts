// revolucionstyle.com/journal/night/journal-night-flows.ts
//
// WHAT A LEADER, A GUEST AND A READER DO WITH A LOUNGE NIGHT (W3-08). The
// rules are journal-night.ts; this file runs them against the hive and a host,
// through what the hive already has and nothing of its own:
//
//   ANNOUNCE   the meeting's record to the host as an atom, read back as a
//              stranger would, then ONE index write naming it `event:<E>`,
//              `rsvp:<E>` (the calendar's two names, calendar/event.queen.ts)
//              and `journal:night:<E>` -> E. A correction is a newer record
//              that names the old one; the night's key, and its room, move to
//              the new record in the same write.
//   OPEN       the night's room: the client's own open flow for an entry pool
//              (pools/open-entries-flows.ts `openEntryPool`), with the
//              journal's form and the night's own end, on a page at the
//              night's door. Then one index write moves `journal:night:<E>`
//              from E to O. A page has one pool: the page's last room is
//              replaced only when its smokes are home, or the leader says to
//              let them go. The code is the room's, shown through the room's
//              own window (sharing/room-qr.view.ts).
//   READ       a night with everything under it: who is coming (the meeting's
//              own list), and the room's smokes when the reader can name the
//              room: the leader's device holds its code, a guest was handed
//              it. Anyone else reads the meeting, the claims and, once the
//              night is kept, the entries it held by signature. A guest's own
//              index names nobody else's night: named by its day, a night is
//              then found on the calendar the host serves, as the `event`
//              word finds any meeting, and read as the meeting it is.
//   KEEP       after the night: the room's smokes brought home through the
//              journal's own entry form (journal/keep, as the pools bar's
//              "Bring them" does), and the kept record named in the index.
//   JOIN       a claim through the calendar's own bee (calendar/rsvp.drone.ts).
//
// OUTWARD. Opening a room and showing its code to real people is the owner's
// act (the master plan's OA-14). Every flow here writes only on the leader's
// own press, to the host the press names; a visitor hive is refused every
// write but its own claim.
//
// Every refusal is a sentence in the journal's words, except a host's or the
// pool's own answer, which is carried as it was said. Nothing here throws,
// nothing registers: the night's bee (journal-night.drone.ts) loads it when a
// night is asked for.

import { ENTRY_NONCE_STORE_IOC_KEY, SignatureService, entryNonceStore } from '@hypercomb/core'
import {
  EVENT_MAX_BYTES,
  RSVP_NAME_MAX,
  coming,
  eventSignature,
  eventText,
  localDate,
  orderEvents,
  parseEvent,
  type EventRecord,
  type Going,
  type Rsvp,
} from '../../../calendar/event.js'
import { readEvents, readRsvps, type ListedEvent } from '../../../calendar/event-read.js'
import type { RsvpAsk, RsvpOutcome } from '../../../calendar/rsvp.drone.js'
import { liveOfferedPublishDeps } from '../../../pools/offered-pool.js'
import {
  ENTRY_LIMITS,
  entryCodeLink,
  entryCodeOf,
  entryPageUrl,
  entryPoolAddress,
  entryPoolName,
  isOfferablePage,
  parseEntryRecord,
  readEntryAtom,
  readEntryPool,
  type EntryOpeningRecord,
  type EntryPoolPath,
  type EntryPoolState,
  type EntryRow,
} from '../../../pools/open-entries.js'
import {
  closeEntryPool,
  openEntryPool,
  type EntryFixer,
  type EntryNonceIo,
  type OpenedEntryPool,
} from '../../../pools/open-entries-flows.js'
import { entryForms, type EntryFormTemplate } from '../../../pools/open-entries-forms.js'
import { entryEndWords, leaderPoolOfPage, readLeaderPosts, type EntryLeaderDeps, type LeaderPool } from '../../../pools/open-entries-leader.js'
import { isPublishedVisitorShell } from '../../../sharing/behavior-enablement.js'
import { HOST_CONCURRENCY, mapBounded } from '../../../sharing/bounded-fetch.js'
import { changeHiveRoots, fetchHiveIndex, type ChangeHiveRootsResult, type HiveIndexResult, type HiveRootsChange } from '../../../sharing/hive-pointer.js'
import { publisherKeyHex } from '../../../sharing/key-list.client.js'
import { showRoomQr } from '../../../sharing/room-qr.view.js'
import { bareHost, originOf, zoneDoor } from '../../../sharing/zone-door.js'
import { JOURNAL_ENTRY_MEANING } from '../entry/journal-row.js'
import { journalFormTemplates, takesJournalPosts } from '../offer/journal-form.js'
import { readRoomPosts, type RoomPost } from '../post/journal-post-entry.js'
import {
  NIGHT_LIMITS,
  deviceSeconds,
  fitsMeeting,
  gatherNight,
  makeNightKept,
  meetingIndexKeys,
  nightDoor,
  nightIndexKey,
  nightKeptIndexKey,
  nightMeeting,
  nightRoomUntil,
  nightSpan,
  nightWhenWords,
  nightWord,
  nightsOfRoots,
  parseNightKept,
  pickNight,
  type NightAsk,
  type NightAskRefusal,
  type NightGathering,
  type NightNamed,
  type NightWordKey,
  type SecondsOf,
} from './journal-night.js'

const SIG = /^[0-9a-f]{64}$/
const DAY = /^\d{4}-\d{2}-\d{2}$/
const RSVP_DRONE_KEY = '@diamondcoreprocessor.com/RsvpDrone'

const utf8 = new TextEncoder()
const isSig = (value: unknown): value is string => typeof value === 'string' && SIG.test(value)
const oneLine = (value: unknown, max = 160): string => String(value ?? '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max)
const signatureOf = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

// ── what the flows reach for ────────────────────────────────────────────────

/** Every external a night touches: the leader's side of an entry pool, and the calendar's. Each optional: the live one stands in. */
export interface JournalNightDeps extends EntryLeaderDeps {
  /** Who says they are coming, as the meeting's door lists them (calendar/event-read.ts). */
  rsvps?(door: string, event: string): Promise<Rsvp[]>
  /** Say you are coming, or here: the calendar's own bee (calendar/rsvp.drone.ts). */
  join?(ask: RsvpAsk): Promise<RsvpOutcome>
  /** The meetings these hosts list on the calendar they serve (calendar/event-read.ts): where a guest finds a night by its day. */
  calendar?(hosts: readonly string[]): Promise<readonly ListedEvent[]>
  /** Whole seconds of a day and a time, where the night is. */
  secondsOf?: SecondsOf
  /** What a phone is asked to fill (journal/offer/journal-form.ts). */
  templates?(): Promise<readonly EntryFormTemplate[]>
  /** A room's rows read as posts (journal/post/journal-post-entry.ts). */
  posts?(rows: readonly EntryRow[]): Promise<{ readonly posts: readonly RoomPost[]; readonly unread: number }>
}

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

const liveReadonly = (): boolean => {
  if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true) return true
  try { return isPublishedVisitorShell() } catch { return false }
}

const liveNonces = (): EntryNonceIo => live<EntryNonceIo>(ENTRY_NONCE_STORE_IOC_KEY) ?? entryNonceStore

/** The deps as the flows run them: what the caller gave, the hive's own for the rest, resolved when called. */
const nightLive = (deps: JournalNightDeps = {}) => {
  const publishing = (): ReturnType<typeof liveOfferedPublishDeps> => liveOfferedPublishDeps()
  return {
    publisherKey: deps.publisherKey ?? (() => publisherKeyHex()),
    now: deps.now ?? Date.now,
    readonly: deps.readonly ?? liveReadonly,
    keep: deps.keep ?? (async (bytes: Uint8Array): Promise<string> => {
      const store = publishing()
      if (!store) throw new Error('no store')
      return store.put(bytes)
    }),
    bytesOf: deps.bytesOf ?? (async (sig: string): Promise<Uint8Array | null> => publishing()?.bytesOf(sig) ?? null),
    publish: deps.publish ?? (async (
      host: string, sigs: readonly string[], bytesOf: (sig: string) => Promise<Uint8Array | null>,
    ): Promise<{ ok: true } | { ok: false; error: string }> => publishing()?.publish(host, sigs, bytesOf) ?? { ok: false, error: '' }),
    atom: deps.atom ?? ((page: string, sig: string, limit: number) => readEntryAtom(page, sig, limit)),
    index: deps.index ?? ((host: string, pubkey: string) => fetchHiveIndex(host, pubkey, undefined, { fresh: true })),
    changeRoots: deps.changeRoots ?? ((host: string, change: HiveRootsChange) => changeHiveRoots(host, change)),
    nonces: deps.nonces ?? liveNonces(),
    readPool: deps.readPool ?? ((path: EntryPoolPath, pool: string) => readEntryPool(path, pool)),
    forms: deps.forms ?? entryForms,
    rsvps: deps.rsvps ?? readRsvps,
    join: deps.join ?? (async (ask: RsvpAsk): Promise<RsvpOutcome> => {
      const bee = live<{ join?(ask: RsvpAsk): Promise<RsvpOutcome> }>(RSVP_DRONE_KEY)
      if (!bee?.join) return { ok: false, event: ask.event, reason: '' }
      return bee.join(ask)
    }),
    calendar: deps.calendar ?? readEvents,
    secondsOf: deps.secondsOf ?? deviceSeconds,
    templates: deps.templates ?? journalFormTemplates,
    posts: deps.posts ?? readRoomPosts,
    showCode: deps.showCode ?? ((link: string, title: string, until: number, open: boolean): boolean => showRoomQr(link, {
      title: nightWord('journal.night.code.title', { title }),
      // A closed room's code still opens the page, which shows the night: it never says it takes smokes.
      note: open
        ? nightWord('journal.night.code.note', { link, end: entryEndWords(until) })
        : nightWord('journal.night.code.note-closed', { link }),
      copy: nightWord('journal.night.code.copy'),
      copied: nightWord('journal.night.code.copied'),
      close: nightWord('journal.night.code.close'),
    }, () => navigator.clipboard?.writeText(link))),
  }
}
type Live = ReturnType<typeof nightLive>

// ── refusals ────────────────────────────────────────────────────────────────

/** Why a night was not changed or read. */
export const NIGHT_REFUSALS = Object.freeze([
  /** This hive only reads. */
  'visitor',
  /** No host was named, or it is not one. */
  'host',
  /** No key answered to sign the index with. */
  'key',
  /** The night as said does not read: its name, day, hours, place, journal or door. */
  'title', 'date', 'time', 'where', 'series', 'door',
  /** The record could not be kept in this hive, the host did not take it, or does not serve it yet. */
  'stored', 'sent', 'unserved',
  /** The signed index could not be read, or did not take the change. */
  'index', 'named',
  /** The index names no such night, or its record does not read. */
  'unknown', 'unread',
  /** The room cannot open yet, or the night is over. */
  'early', 'over',
  /** The night's room takes no more smokes: the host says it is closed, or let go 30 days past its end. */
  'closed', 'expired',
  /** The page is not one at the night's door that takes posts. */
  'page',
  /** The page's last room is a night's, and that night is not kept. */
  'unkept',
  /** The page's last room still holds smokes not brought home. */
  'holds',
  /** The journal's form could not be made. */
  'form',
  /** The entry pool's own flow said no: `reason` is its sentence. */
  'room',
  /** The room is open and the index does not name it under the night yet. */
  'unlinked',
  /** The night has no room, or this device does not hold its code. */
  'no-room', 'no-code',
  /** The link is not a journal room's code, or no night names the room. */
  'code', 'apart',
  /** No name was said, or the door did not take the claim. */
  'name', 'join',
  /** Nothing else fits. */
  'failed',
] as const)
export type NightRefusal = (typeof NIGHT_REFUSALS)[number]

export interface NightRefused {
  readonly ok: false
  readonly refusal: NightRefusal
  /** A sentence a person reads. */
  readonly reason: string
  /** Whose it is to fix, when the entry pool's flow said. */
  readonly whose?: EntryFixer
}

const refuse = (refusal: NightRefusal, key: NightWordKey, params?: Record<string, string | number>): NightRefused =>
  ({ ok: false, refusal, reason: nightWord(key, params) })

/** The entry pool's own refusal, carried as it was said. */
const roomRefusal = (said: { readonly reason: string; readonly whose?: EntryFixer }): NightRefused =>
  ({ ok: false, refusal: 'room', reason: said.reason, ...(said.whose ? { whose: said.whose } : {}) })

const ASK_REFUSALS: Readonly<Record<NightAskRefusal, () => NightRefused>> = Object.freeze({
  title: () => refuse('title', 'journal.night.refusal.title', { max: NIGHT_LIMITS.title }),
  date: () => refuse('date', 'journal.night.refusal.date'),
  time: () => refuse('time', 'journal.night.refusal.time'),
  where: () => refuse('where', 'journal.night.refusal.where', { max: NIGHT_LIMITS.where }),
  series: () => refuse('series', 'journal.night.refusal.series'),
  door: () => refuse('door', 'journal.night.refusal.door'),
})

/** What a host said, as one line, or the journal's words for no answer at all. */
const saidOr = (said: unknown): string => oneLine(said) || nightWord('journal.night.no-answer')

const unwritten = (host: string): ChangeHiveRootsResult => ({ ok: false, host, pubkey: '', createdAt: 0, dropped: {}, set: {}, reason: '' })

// ── reading the index and the records ───────────────────────────────────────

/** A key's index roots on `host`: a verified read, or {} for a host that holds none yet; null when unsafe. */
const rootsOf = async (io: Live, host: string, pubkey: string): Promise<Record<string, string> | null> => {
  const read = await io.index(host, pubkey).catch((): HiveIndexResult => ({ ok: false, reason: 'unreachable' }))
  if (read.ok) return read.manifest.roots
  return read.reason === 'http' && read.status === 404 ? {} : null
}

/** Bytes by their signature: from this hive when it holds them, else as the host serves them; either way by their hash. */
const atomOf = async (io: Live, at: string, sig: string, limit: number): Promise<Uint8Array | null> => {
  if (!isSig(sig)) return null
  const held = await io.bytesOf(sig).catch(() => null)
  // A store answers what it holds under the name; the name is checked all the same.
  if (held && held.byteLength <= limit && await signatureOf(held) === sig) return held
  return io.atom(at, sig, limit).catch(() => null)
}

/** A night's meeting record, or null when it does not read as one. */
const meetingOf = async (io: Live, host: string, event: string): Promise<EventRecord | null> => {
  const bytes = await atomOf(io, host, event, EVENT_MAX_BYTES)
  if (!bytes) return null
  try { return parseEvent(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) } catch { return null }
}

/**
 * The meeting each named night is, in the order given; null where a record
 * does not read. EVERY night is read, never the first so many: an index names
 * its nights by signature, so a cut made before the records are read drops
 * nights by their hash, a coming night as soon as a past one. The leader's own
 * records are in the hive; what must be asked of the host is asked a few at a
 * time (sharing/bounded-fetch.ts).
 */
const meetingsOf = async (io: Live, host: string, nights: readonly NightNamed[]): Promise<(EventRecord | null)[]> =>
  (await mapBounded(nights, HOST_CONCURRENCY, night => meetingOf(io, host, night.event))).map(record => record ?? null)

/** A room's opening record O, read strictly; null when it does not read. */
const openingOf = async (io: Live, at: string, record: string): Promise<EntryOpeningRecord | null> => {
  const bytes = await atomOf(io, at, record, ENTRY_LIMITS.recordBytes)
  const parsed = bytes ? await parseEntryRecord(bytes, record) : null
  return parsed?.ok ? parsed.record : null
}

/** The key asked for, else this device's publisher key; '' when neither is one. */
const keyOf = async (io: Live, by?: string): Promise<string> => {
  const said = String(by ?? '').trim().toLowerCase()
  if (said) return isSig(said) ? said : ''
  const own = String(await io.publisherKey().catch(() => '') ?? '').toLowerCase()
  return isSig(own) ? own : ''
}

// ── announcing ──────────────────────────────────────────────────────────────

/** A night to announce. `door` left out is the journal's own address on the host (journal-night.ts `nightDoor`). */
export interface AnnounceNightInput extends Omit<NightAsk, 'door'> {
  /** The host the leader's index is kept on. */
  readonly host: string
  readonly door?: string
}

export type NightAnnounced =
  | {
    readonly ok: true
    /** E. */
    readonly event: string
    readonly record: EventRecord
    readonly host: string
    /** Where people join, and where its room opens. */
    readonly door: string
    /** The index already named this very night: nothing was written. */
    readonly already: boolean
    readonly said: string
  }
  | NightRefused

/** Is a record the night these fields say, whenever it was written? */
const sameNight = (a: EventRecord, b: { title: string; date: string; time?: string; ends?: string; where: string; series: string; host: string }): boolean =>
  a.title === b.title && a.date === b.date && (a.time ?? '') === (b.time ?? '') && (a.ends ?? '') === (b.ends ?? '')
  && a.where === b.where && a.series === b.series && a.host === b.host

/**
 * Put a lounge night on the calendar the host serves, and open its list. The
 * meeting's kind is the journal's own word for a lounge night in the leader's
 * language, unless one is said. Announcing the same night again changes
 * nothing. With `replaces`, the new record stands in the old one's place and
 * takes its room with it. Asked only from the leader's own press. Never throws.
 */
export async function announceNight(input: AnnounceNightInput, deps: JournalNightDeps = {}): Promise<NightAnnounced> {
  try {
    const io = nightLive(deps)
    if (io.readonly()) return refuse('visitor', 'journal.night.refusal.visitor')
    const host = zoneDoor(input?.host)
    if (!originOf(host)) return refuse('host', 'journal.night.refusal.host')
    const series = String(input?.series ?? '').trim().toLowerCase()
    const door = bareHost(input?.door) || nightDoor(series, host)
    const meeting = nightMeeting({ ...input, series, door, type: input.type ?? nightWord('journal.night.type') })
    if (!meeting.ok) return ASK_REFUSALS[meeting.refusal]()
    const fields = meeting.fields
    const by = await keyOf(io)
    if (!by) return refuse('key', 'journal.night.refusal.key')
    const roots = await rootsOf(io, host, by)
    if (!roots) return refuse('index', 'journal.night.refusal.index', { host })
    const named = nightsOfRoots(roots)
    const old = fields.replaces ? named.find(night => night.event === fields.replaces) : undefined
    if (fields.replaces && !old) return refuse('unknown', 'journal.night.refusal.unknown', { host })
    const when = nightWhenWords(fields)

    // The same night said again is the night already there: a second press never makes a second meeting.
    // Every night the index names is looked at, however many there are.
    if (!old) {
      const records = await meetingsOf(io, host, named)
      const at = records.findIndex(record => !!record && sameNight(record, fields))
      const record = at < 0 ? null : records[at]
      if (record) {
        return {
          ok: true, event: named[at]!.event, record, host, door, already: true,
          said: nightWord('journal.night.announced', { title: record.title, when, door }),
        }
      }
    }

    const text = eventText({ ...fields, at: io.now() })
    const record = fitsMeeting(text) ? parseEvent(text) : null
    if (!record) return ASK_REFUSALS.title()
    const bytes = utf8.encode(text)
    const event = await eventSignature(text)
    if (await io.keep(bytes).catch(() => '') !== event) return refuse('stored', 'journal.night.refusal.stored')
    const sent = await io.publish(host, [event], sig => (sig === event ? Promise.resolve(bytes) : io.bytesOf(sig)))
      .catch((): { ok: false; error: string } => ({ ok: false, error: '' }))
    if (!sent.ok) return refuse('sent', 'journal.night.refusal.sent', { host, said: saidOr(sent.error) })
    if (!await io.atom(host, event, EVENT_MAX_BYTES).catch(() => null)) return refuse('unserved', 'journal.night.refusal.unserved', { host })

    const keys = meetingIndexKeys(event)
    const written = await io.changeRoots(host, {
      // The night's own key names the meeting until its room opens; a correction keeps the room it had.
      set: { [keys.listed]: event, [keys.list]: event, [nightIndexKey(event)]: old?.room ? old.room.record : event },
      ...(old ? { drop: [nightIndexKey(old.event)] } : {}),
    }).catch(() => unwritten(host))
    if (!written.ok) return refuse('named', 'journal.night.refusal.named', { host, said: saidOr(written.reason) })
    return {
      ok: true, event, record, host, door, already: false,
      said: nightWord(old ? 'journal.night.moved' : 'journal.night.announced', { title: record.title, when, door }),
    }
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}

// ── the calendar of nights ──────────────────────────────────────────────────

/** A night an index names, with the meeting it is. */
export interface NightListed extends NightNamed {
  readonly record: EventRecord
  /** How many say they are coming, when it was asked for. */
  readonly coming?: number
}

export type NightsRead =
  | {
    readonly ok: true
    readonly host: string
    /** Whose index was read. */
    readonly by: string
    /** Still to come soonest first, then what has been, most recent first (the calendar's own order). */
    readonly nights: readonly NightListed[]
    /** Nights the index names whose record did not read: left out. */
    readonly unread: number
  }
  | NightRefused

/**
 * The lounge nights a signed index names on `host`: the leader's own, or the
 * key `by` (a door's publisher). Every one of them, each record believed only
 * by its hash, in the calendar's order; a caller that shows a list cuts the
 * list it shows, never the read. With `counts`, each night's door is asked
 * how many are coming: every night for `true`, or the first so many in the
 * order returned (the ones a list shows). Writes nothing. Never throws.
 */
export async function readNights(
  input: { readonly host: string; readonly by?: string; readonly counts?: boolean | number },
  deps: JournalNightDeps = {},
): Promise<NightsRead> {
  try {
    const io = nightLive(deps)
    const host = zoneDoor(input?.host)
    if (!originOf(host)) return refuse('host', 'journal.night.refusal.host')
    const by = await keyOf(io, input?.by)
    if (!by) return refuse('key', 'journal.night.refusal.key')
    const roots = await rootsOf(io, host, by)
    if (!roots) return refuse('index', 'journal.night.refusal.index', { host })
    const named = nightsOfRoots(roots)
    const records = await meetingsOf(io, host, named)
    const read: NightListed[] = []
    named.forEach((night, at) => {
      const record = records[at]
      if (record) read.push({ ...night, record })
    })
    const { upcoming, past } = orderEvents(read, localDate(new Date(io.now())))
    const ordered = [...upcoming, ...past]
    const asked = input?.counts === true ? ordered.length : Math.max(0, Math.floor(Number(input?.counts) || 0))
    const counted = await mapBounded(ordered.slice(0, asked), HOST_CONCURRENCY, async night =>
      (night.list ? coming(await io.rsvps(night.record.host, night.event).catch(() => [] as Rsvp[])).length : undefined))
    const nights = ordered.map((night, at): NightListed => (counted[at] !== undefined ? { ...night, coming: counted[at] } : night))
    return { ok: true, host, by, nights, unread: named.length - read.length }
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}

// ── a night with everything under it ────────────────────────────────────────

/** A night's room as it was read. */
export interface NightRoomRead {
  /** O and H. */
  readonly record: string
  readonly pool: string
  /** What the index says. */
  readonly state: 'open' | 'closed' | 'gone'
  /** The page its code opens. */
  readonly page: string
  readonly title: string
  /** Its end, whole seconds; 0 when its opening record did not read. */
  readonly until: number
  /** The room's code, '' when this reader does not hold it. */
  readonly code: string
  /** The room's smokes were read: this reader could name the room, and its host answered. */
  readonly read: boolean
  /** What the host said of it when it was asked. */
  readonly hostState?: EntryPoolState
  /** The rows as read: what keeping brings home. */
  readonly rows: readonly EntryRow[]
}

export type NightRead =
  | {
    readonly ok: true
    readonly host: string
    /** Whose night it is: the key whose index names it; '' when no index names it for this reader and the
     *  meeting was read from the host alone (its room and what it kept are then unknown, never absent). */
    readonly by: string
    readonly night: NightNamed
    readonly gathering: NightGathering
    /** Null while the night is only announced. */
    readonly room: NightRoomRead | null
    /** The entries the kept record lists, by signature; null when the night is not kept. */
    readonly kept: { readonly sig: string; readonly entries: readonly string[] } | null
    readonly said: string
  }
  | NightRefused

type NightReadOk = Extract<NightRead, { readonly ok: true }>

/** The room's path, when `nonce` names this very pool; null otherwise (another pool's nonce is never asked with). */
const pathOf = async (
  room: { readonly record: string; readonly pool: string }, opening: EntryOpeningRecord, page: string, nonce: string,
): Promise<EntryPoolPath | null> => {
  const address = nonce ? await entryPoolAddress(room.record, nonce) : ''
  if (!address || await entryPoolName(address, opening.by, opening.until) !== room.pool) return null
  return { page, address, by: opening.by, until: opening.until }
}

/** Everything under one named night, as far as this reader can name it. `nonce` is a guest's code; a leader's is
 *  held. `read` is the meeting when the caller has it already. */
async function gather(io: Live, host: string, by: string, night: NightNamed, nonce = '', read?: EventRecord): Promise<NightRead> {
  const record = read ?? await meetingOf(io, host, night.event)
  if (!record) return refuse('unread', 'journal.night.refusal.unread')
  const rsvps = night.list ? await io.rsvps(record.host, night.event).catch(() => [] as Rsvp[]) : []

  let room: NightRoomRead | null = null
  let posts: readonly RoomPost[] = []
  let unread = 0
  if (night.room) {
    const opening = await openingOf(io, host, night.room.record)
    const page = opening?.page ?? originOf(record.host)
    const held = nonce || (night.room.pool ? io.nonces.get(night.room.pool) : '')
    const path = opening && night.room.pool && held ? await pathOf(night.room, opening, page, held) : null
    const drawn = path ? await io.readPool(path, night.room.pool).catch(() => null) : null
    const drew = !!drawn?.reached && !drawn.why && (drawn.state === 'open' || drawn.state === 'closed')
    if (drew && drawn) {
      const said = await io.posts(drawn.rows)
      posts = said.posts
      unread = said.unread
    }
    room = {
      record: night.room.record, pool: night.room.pool, state: night.room.state,
      page, title: opening?.title ?? record.title, until: opening?.until ?? 0,
      code: path ? entryCodeLink(page, night.room.record, held) : '',
      read: drew, ...(drawn ? { hostState: drawn.state } : {}), rows: drew && drawn ? drawn.rows : [],
    }
  }

  let kept: { sig: string; entries: readonly string[] } | null = null
  if (night.kept) {
    const bytes = await atomOf(io, host, night.kept, NIGHT_LIMITS.keptBytes)
    const parsed = bytes ? await parseNightKept(bytes, night.kept) : null
    // A kept record is this night's only when it says so itself.
    if (parsed?.ok && parsed.kept.event === night.event) kept = { sig: parsed.sig, entries: parsed.kept.entries }
  }

  const gathering = gatherNight({ event: night.event, record, rsvps, posts, unread })
  const counts = { title: record.title, coming: gathering.coming.length, here: gathering.here.length }
  const said = room?.read
    ? nightWord('journal.night.gathered', { ...counts, posts: gathering.posts.length, posters: gathering.posters })
    : nightWord('journal.night.gathered.apart', counts)
  return { ok: true, host, by, night, gathering, room, kept, said }
}

/**
 * Read one night from the index that names it on `host`: the reader's own, or
 * the key `by`. The room's smokes are read when this device holds the room's
 * code (it opened the room); otherwise the night reads with its claims and,
 * once kept, the entries it held.
 *
 * A GUEST'S OWN INDEX NAMES NOBODY ELSE'S NIGHT. When no `by` is said and the
 * reader's index does not name the night (or the reader has no key at all),
 * the meeting itself is read from the host by its signature, believed by its
 * hash, with who is coming: what anyone may read of a meeting. Its room and
 * what it kept are the leader's index to say, so they read as null and `by`
 * is ''; ask with the leader's key for those. Writes nothing. Never throws.
 */
export async function readNight(
  input: { readonly host: string; readonly event: string; readonly by?: string },
  deps: JournalNightDeps = {},
): Promise<NightRead> {
  try {
    const io = nightLive(deps)
    const host = zoneDoor(input?.host)
    if (!originOf(host)) return refuse('host', 'journal.night.refusal.host')
    const said = String(input?.by ?? '').trim()
    const by = await keyOf(io, said)
    // A key that was said and is not one is refused. A reader with no key of their own still reads what the host serves.
    if (said && !by) return refuse('key', 'journal.night.refusal.key')
    const roots = by ? await rootsOf(io, host, by) : {}
    if (!roots) return refuse('index', 'journal.night.refusal.index', { host })
    const event = String(input?.event ?? '').trim().toLowerCase()
    const night = nightsOfRoots(roots).find(one => one.event === event)
    if (night) return await gather(io, host, by, night)
    const meeting = !said && isSig(event) ? await meetingOf(io, host, event) : null
    if (!meeting) return refuse('unknown', 'journal.night.refusal.unknown', { host })
    // The list is taken as open: the meeting's door is asked, and answers nobody when it is not.
    return await gather(io, host, '', { event, listed: false, list: true, room: null, kept: null }, '', meeting)
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}

/**
 * Read a night from its room's code, as a guest who was handed it: the
 * opening record from the page, checked to be a journal room's; the leader's
 * index from the page's own host, for the night that names the room; then the
 * night with its smokes. A code no night names is a journal room and not a
 * night: refused as `apart`. Writes nothing. Never throws.
 */
export async function readNightByCode(link: string, deps: JournalNightDeps = {}): Promise<NightRead> {
  try {
    const io = nightLive(deps)
    const code = entryCodeOf(link)
    const page = entryPageUrl(String(link ?? '').trim())
    if (!code || !page) return refuse('code', 'journal.night.refusal.code')
    const bytes = await io.atom(page, code.record, ENTRY_LIMITS.recordBytes).catch(() => null)
    const opening = bytes ? await parseEntryRecord(bytes, code.record) : null
    if (!opening?.ok || !takesJournalPosts(opening.record)) return refuse('code', 'journal.night.refusal.code')
    const host = bareHost(page)
    const by = opening.record.by
    const roots = await rootsOf(io, host, by)
    if (!roots) return refuse('index', 'journal.night.refusal.index', { host })
    const night = nightsOfRoots(roots).find(one => one.room?.record === code.record)
    if (!night) return refuse('apart', 'journal.night.refusal.apart')
    return await gather(io, host, by, night, code.nonce)
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}

// ── the room ────────────────────────────────────────────────────────────────

export interface OpenNightRoomInput {
  /** The host the leader's index is kept on. */
  readonly host: string
  /** E. */
  readonly event: string
  /** The page the code opens: one at the night's door. The door itself when left out. */
  readonly page?: string
  /** Open though the page's last room still holds smokes not brought home: they are let go with it. */
  readonly letGo?: boolean
}

export type NightRoomOpened =
  | {
    readonly ok: true
    readonly event: string
    readonly record: EventRecord
    readonly room: OpenedEntryPool
    /** The room's code; '' when this device did not open it. */
    readonly link: string
    /** The room was open already: nothing was opened. */
    readonly already: boolean
    /** The code went up on the screen. */
    readonly shown: boolean
    readonly said: string
  }
  | NightRefused

/** The pool a leader's read found, as the open flow takes the one it replaces; undefined when nothing places it. */
const openedOf = (last: LeaderPool, host: string): OpenedEntryPool | undefined =>
  last.known ?? (last.page && last.until ? { record: last.record, pool: last.pool, host, page: last.page, title: last.title, until: last.until } : undefined)

/**
 * Open a night's room: an entry pool for journal posts on a page at the
 * night's door, ending the morning after the night, and the night's own key
 * moved to name it.
 *
 * AN OPEN ROOM IS ANSWERED AS IT STANDS, WHILE IT STANDS: the index names it
 * open, the host has not said closed or expired, its end has not passed, and
 * it ends when this night's room ends. The index goes on naming a room after
 * its end, so the index's word alone is never the answer: a room past its end
 * is the night's `over`, a room the host closed is said closed, and a room
 * carried by a corrected night that ends at the old hours is opened anew as
 * any page's last room is replaced.
 *
 * The page's last room is replaced in the same index write that opens this
 * one, but only once its smokes are home and, when it was a night's room,
 * that night is kept, unless `letGo` says so.
 *
 * A room that opened and was not yet named (the second write did not land) is
 * named by the next press, never opened twice, and ONLY WHEN THE HOST ITSELF
 * SAYS IT IS OPEN. The pool's flow names a pool in the index before the host
 * proves it (pools/open-entries-flows.ts, steps 4 and 5), so a pool the index
 * names open is not yet a room: one the host has not said open is never
 * adopted, its code never shown, the night's key never moved to it.
 *
 * Asked only from the leader's own press. Never throws.
 */
export async function openNightRoom(input: OpenNightRoomInput, deps: JournalNightDeps = {}): Promise<NightRoomOpened> {
  try {
    const io = nightLive(deps)
    if (io.readonly()) return refuse('visitor', 'journal.night.refusal.visitor')
    const host = zoneDoor(input?.host)
    if (!originOf(host)) return refuse('host', 'journal.night.refusal.host')
    const by = await keyOf(io)
    if (!by) return refuse('key', 'journal.night.refusal.key')
    const roots = await rootsOf(io, host, by)
    if (!roots) return refuse('index', 'journal.night.refusal.index', { host })
    const event = String(input?.event ?? '').trim().toLowerCase()
    const nights = nightsOfRoots(roots)
    const night = nights.find(one => one.event === event)
    if (!night) return refuse('unknown', 'journal.night.refusal.unknown', { host })
    const record = await meetingOf(io, host, event)
    if (!record) return refuse('unread', 'journal.night.refusal.unread')
    const title = record.title
    const page = String(input.page ?? '').trim() || originOf(record.host)
    if (!originOf(page) || bareHost(page) !== record.host || !isOfferablePage(page)) {
      return refuse('page', 'journal.night.refusal.page', { door: record.host })
    }

    const posts = await readLeaderPosts({ ...deps, host: () => host })
    if (!posts.ok) return roomRefusal(posts)

    const now = Math.floor(io.now() / 1000)
    const ends = nightRoomUntil(nightSpan(record, io.secondsOf), now)
    /** What a sentence that says the line to type next is filled with. */
    const typed = { date: record.date, host }

    // An open room is answered as it stands, while it stands.
    const named = night.room
    if (named?.state === 'open') {
      const standing = posts.pools.find(one => one.pool === named.pool)
      const known = standing ? openedOf(standing, host) : undefined
      if (standing && known) {
        const taking = standing.hostState !== 'closed' && standing.hostState !== 'expired' && known.until > now
        // A corrected night carries the room it had: it is this night's room only while it ends when this night's does.
        const own = ends.ok && known.until === ends.until
        if (taking && (own || !ends.ok)) {
          const shown = standing.code ? io.showCode(standing.code, title, known.until, true) : false
          return {
            ok: true, event, record, room: known, link: standing.code, already: true, shown,
            said: nightWord('journal.night.room.already', { title, page: known.page }),
          }
        }
        // The host closed it though the index still says open: said, and nothing is opened over it.
        if (!taking && own) return refuse('closed', 'journal.night.room.closed', { title })
        // Otherwise it is past its end (the refusal below says so), or it ends at the old hours: opened anew below.
      }
    }

    if (!ends.ok) {
      if (ends.refusal === 'early') return refuse('early', 'journal.night.refusal.early', { title, from: entryEndWords(ends.from) })
      return ends.refusal === 'over' ? refuse('over', 'journal.night.refusal.over', { title }) : refuse('unread', 'journal.night.refusal.unread')
    }

    // A page has one pool. The page's last room is this night's own (opened, not yet named), or it is replaced.
    const last = leaderPoolOfPage(posts.pools, page)
    const lastNight = last ? nights.find(one => one.room?.record === last.record) : undefined
    // This night's own room, opened by an earlier press that did not finish: the same title and end, and no night names it.
    const mine = !!last && !lastNight && last.state === 'open' && last.title === title && last.until === ends.until
    // It is adopted only when the host itself said open: `state` is the index's word, written before the host proved anything.
    const own = last && mine && last.hostState === 'open' ? openedOf(last, host) : undefined
    let room: OpenedEntryPool
    let link: string
    if (own && last) {
      room = own
      link = last.code
    } else {
      if (last && mine && !input.letGo) {
        // The earlier press was refused by the pool's own flow and that still stands: nothing is named and no code goes up.
        if (!last.code) return refuse('no-code', 'journal.night.refusal.no-code', { title })
        return { ok: false, refusal: 'room', reason: nightWord('journal.night.refusal.room-unsaid', { page, title, ...typed }) }
      }
      if (last && !input.letGo) {
        // A night's room goes only once the night is kept: the kept record is what still says which smokes were its.
        if (lastNight && !lastNight.kept && last.entries !== 0) {
          // The line names that night by its day, or by its signature when its record does not read.
          const earlier = (await meetingOf(io, host, lastNight.event))?.date ?? lastNight.event
          return refuse('unkept', 'journal.night.refusal.unkept', { page, earlier, ...typed })
        }
        if (last.notHome === null) return refuse('holds', 'journal.night.refusal.holds-unread', { page, ...typed })
        if (last.notHome !== 0) return refuse('holds', 'journal.night.refusal.holds', { page, count: last.notHome, ...typed })
      }
      const template = (await io.templates().catch(() => [] as readonly EntryFormTemplate[]))[0]
      if (!template) return refuse('form', 'journal.night.refusal.form')
      const replaces = last ? openedOf(last, host) : undefined
      const opened = await openEntryPool({
        host, page, title, meaning: JOURNAL_ENTRY_MEANING, template: template.sig, until: ends.until,
        ...(replaces ? { replaces } : {}),
      }, { ...deps, bytesOf: sig => (sig === template.sig ? Promise.resolve(template.bytes) : io.bytesOf(sig)) })
      if (!opened.ok) return roomRefusal(opened)
      room = opened.pool
      link = opened.link
    }

    // The night names its room: from the meeting itself, or from the room it had before.
    const key = nightIndexKey(event)
    const written = await io.changeRoots(host, { set: { [key]: room.record }, expect: { [key]: named?.record ?? event } })
      .catch(() => unwritten(host))
    if (!written.ok) return refuse('unlinked', 'journal.night.refusal.unlinked', { title, ...typed })
    const shown = link ? io.showCode(link, title, room.until, true) : false
    return {
      ok: true, event, record, room, link, already: false, shown,
      said: nightWord('journal.night.room.opened', { title, page: room.page, end: entryEndWords(room.until) }),
    }
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}

export type NightSaid = { readonly ok: true; readonly said: string } | NightRefused

/** A night of the leader's own with a room, read for an act on the room; or the refusal. */
async function ownRoomOf(io: Live, input: { readonly host: string; readonly event: string }): Promise<
  { readonly ok: true; readonly host: string; readonly read: NightReadOk; readonly room: NightRoomRead } | NightRefused
> {
  const host = zoneDoor(input?.host)
  if (!originOf(host)) return refuse('host', 'journal.night.refusal.host')
  const by = await keyOf(io)
  if (!by) return refuse('key', 'journal.night.refusal.key')
  const roots = await rootsOf(io, host, by)
  if (!roots) return refuse('index', 'journal.night.refusal.index', { host })
  const event = String(input?.event ?? '').trim().toLowerCase()
  const night = nightsOfRoots(roots).find(one => one.event === event)
  if (!night) return refuse('unknown', 'journal.night.refusal.unknown', { host })
  const read = await gather(io, host, by, night)
  if (!read.ok) return read
  if (!read.room || read.room.state === 'gone') {
    return refuse('no-room', 'journal.night.refusal.no-room', { title: read.gathering.record.title, date: read.gathering.record.date, host })
  }
  return { ok: true, host, read, room: read.room }
}

export type NightCodeShown = { readonly ok: true; readonly said: string; readonly link: string; readonly shown: boolean } | NightRefused

/** Put a night's code back on the screen. Only the device that opened the room holds it. Never throws. */
export async function showNightCode(input: { readonly host: string; readonly event: string }, deps: JournalNightDeps = {}): Promise<NightCodeShown> {
  try {
    const io = nightLive(deps)
    const own = await ownRoomOf(io, input)
    if (!own.ok) return own
    const title = own.read.gathering.record.title
    if (!own.room.code) return refuse('no-code', 'journal.night.refusal.no-code', { title })
    const open = own.room.state === 'open' && own.room.hostState !== 'closed' && own.room.hostState !== 'expired'
      && own.room.until > Math.floor(io.now() / 1000)
    const shown = io.showCode(own.room.code, title, own.room.until, open)
    return { ok: true, said: nightWord('journal.night.code.shown', { title }), link: own.room.code, shown }
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}

/** Close a night's room sooner than its end. It still shows what was posted. Asked only from the leader's own press. Never throws. */
export async function closeNightRoom(input: { readonly host: string; readonly event: string }, deps: JournalNightDeps = {}): Promise<NightSaid> {
  try {
    const io = nightLive(deps)
    if (io.readonly()) return refuse('visitor', 'journal.night.refusal.visitor')
    const own = await ownRoomOf(io, input)
    if (!own.ok) return own
    const title = own.read.gathering.record.title
    if (own.room.state === 'closed') return { ok: true, said: nightWord('journal.night.room.closed', { title }) }
    const done = await closeEntryPool({
      pool: own.room.pool, record: own.room.record, host: own.host,
      page: own.room.page, ...(own.room.until ? { until: own.room.until } : {}), title: own.room.title,
    }, deps)
    if (!done.ok) return roomRefusal(done)
    return { ok: true, said: nightWord(done.proved ? 'journal.night.room.closed' : 'journal.night.room.closed-unproved', { title }) }
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}

// ── keeping ─────────────────────────────────────────────────────────────────

export type NightKept =
  | {
    readonly ok: true
    readonly event: string
    /** K: the kept record's signature. */
    readonly kept: string
    /** The entries the night holds, by signature. */
    readonly entries: readonly string[]
    /** Smokes brought home by this press. */
    readonly brought: number
    /** Why some did not come home, in words; absent when all did. */
    readonly unbrought?: string
    readonly said: string
  }
  | NightRefused

/**
 * Keep a night: the room's smokes brought home as entry tiles through the
 * journal's own entry form, and the kept record (the entries the room held,
 * by signature) put on the host and named in the index. The record is kept
 * whether or not every smoke came home: it says what the night held, and the
 * sentence says what did not come. Keeping again after more smokes arrived
 * names a newer record, which lists what the earlier one listed as well.
 * Needs the room's code, so it is done on the device that opened the room. A
 * device that holds the code and could not read the room says that, never
 * that another device is needed: the room did not answer just now, or the
 * host let it go 30 days past its end. Asked only from the leader's own
 * press. Never throws.
 */
export async function keepNight(input: { readonly host: string; readonly event: string }, deps: JournalNightDeps = {}): Promise<NightKept> {
  try {
    const io = nightLive(deps)
    if (io.readonly()) return refuse('visitor', 'journal.night.refusal.visitor')
    const own = await ownRoomOf(io, input)
    if (!own.ok) return own
    const { host, room, read } = own
    const title = read.gathering.record.title
    if (!room.read) {
      if (!room.code) return refuse('no-code', 'journal.night.refusal.no-code', { title })
      if (room.hostState === 'expired') return refuse('expired', 'journal.night.refusal.expired', { title })
      return refuse('unread', 'journal.night.refusal.room-unread', { title, date: read.gathering.record.date, host })
    }

    let brought = 0
    let unbrought = ''
    if (room.rows.length) {
      const opening = await openingOf(io, host, room.record)
      const form = io.forms().find(one => one.meaning === JOURNAL_ENTRY_MEANING)
      const bring = form?.bring?.bind(form)
      if (!bring || !opening) unbrought = nightWord('journal.night.kept.no-form')
      else {
        const done = await bring(room.rows, { pool: room.pool, page: room.page, template: opening.template, title: room.title })
          .catch((): { brought: number; reason?: string } => ({ brought: 0, reason: nightWord('journal.night.kept.no-form') }))
        brought = done.brought
        unbrought = done.reason ?? ''
      }
    }

    // What an earlier keeping of this night listed stays listed: a night whose room was opened again keeps both.
    const entries = new Set(read.gathering.entries)
    for (const before of read.kept?.entries ?? []) if (entries.size < NIGHT_LIMITS.entries) entries.add(before)
    const made = await makeNightKept({ event: read.night.event, room: room.record, entries: [...entries] })
    if (!made.ok) return refuse('failed', 'journal.night.refusal.failed')
    if (await io.keep(made.bytes).catch(() => '') !== made.sig) return refuse('stored', 'journal.night.refusal.stored')
    const sent = await io.publish(host, [made.sig], sig => (sig === made.sig ? Promise.resolve(made.bytes) : io.bytesOf(sig)))
      .catch((): { ok: false; error: string } => ({ ok: false, error: '' }))
    if (!sent.ok) return refuse('sent', 'journal.night.refusal.sent', { host, said: saidOr(sent.error) })
    const written = await io.changeRoots(host, { set: { [nightKeptIndexKey(read.night.event)]: made.sig } }).catch(() => unwritten(host))
    if (!written.ok) return refuse('named', 'journal.night.refusal.named', { host, said: saidOr(written.reason) })
    const count = made.kept.entries.length
    return {
      ok: true, event: read.night.event, kept: made.sig, entries: made.kept.entries, brought,
      ...(unbrought ? { unbrought } : {}),
      said: unbrought
        ? nightWord('journal.night.kept.partly', { title, count, reason: unbrought })
        : nightWord('journal.night.kept', { title, count, brought }),
    }
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}

// ── joining ─────────────────────────────────────────────────────────────────

export type NightJoined =
  | {
    readonly ok: true
    readonly event: string
    readonly going: Going
    /** The claim's own hash: the receipt. */
    readonly member: string
    readonly said: string
  }
  | NightRefused

/**
 * Say you are coming to a night, that you are here, or that you are not
 * coming after all: one signed claim through the calendar's own bee, to the
 * night's door. A guest on a visitor page may: it is the one write a stranger
 * makes there. Never throws.
 */
export async function joinNight(
  input: { readonly event: string; readonly door: string; readonly title?: string; readonly name: string; readonly going?: Going },
  deps: JournalNightDeps = {},
): Promise<NightJoined> {
  try {
    const io = nightLive(deps)
    const event = String(input?.event ?? '').trim().toLowerCase()
    const door = bareHost(input?.door)
    if (!isSig(event) || !door) return refuse('unknown', 'journal.night.refusal.unknown', { host: door })
    const name = String(input?.name ?? '').trim()
    if (!name || name.length > RSVP_NAME_MAX) return refuse('name', 'journal.night.refusal.name', { max: RSVP_NAME_MAX })
    const going: Going = input.going === 'here' ? 'here' : input.going === 'no' ? 'no' : 'yes'
    const outcome = await io.join({ event, host: door, name, going }).catch((): RsvpOutcome => ({ ok: false, event, reason: '' }))
    if (!outcome.ok) return refuse('join', 'journal.night.refusal.join', { door, said: saidOr(outcome.reason) })
    const title = oneLine(input.title, NIGHT_LIMITS.title) || door
    const key: NightWordKey = going === 'here' ? 'journal.night.arrived' : going === 'no' ? 'journal.night.declined' : 'journal.night.joined'
    return { ok: true, event, going, member: outcome.member, said: nightWord(key, { name, title }) }
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}

// ── a night named by its day ────────────────────────────────────────────────

export type NightResolved =
  | { readonly ok: true; readonly host: string; readonly event: string; readonly record: EventRecord }
  | NightRefused

/**
 * The night a person means: by its signature, read from the host and believed
 * by its hash, or by its day among the nights an index names there (the
 * asker's own, or the key `by`), that journal's night first.
 *
 * A guest's own index names nobody else's night, so when no `by` is said and
 * the asker's index names no night on that day (or could not be read, or no
 * key answered), the day is looked for on the calendar the host serves, as
 * the `event` word's own `join <date>` finds a meeting (calendar/
 * event-read.ts): the same record, believed by its hash. A night found only
 * there is one to read or to say you are coming to; opening, closing and
 * keeping read the leader's own index again and refuse what it does not name.
 * Writes nothing. Never throws.
 */
export async function resolveNight(
  input: { readonly host: string; readonly ref: string; readonly series?: string; readonly by?: string },
  deps: JournalNightDeps = {},
): Promise<NightResolved> {
  try {
    const io = nightLive(deps)
    const host = zoneDoor(input?.host)
    if (!originOf(host)) return refuse('host', 'journal.night.refusal.host')
    const ref = String(input?.ref ?? '').trim().toLowerCase()
    if (isSig(ref)) {
      const record = await meetingOf(io, host, ref)
      return record ? { ok: true, host, event: ref, record } : refuse('unknown', 'journal.night.refusal.unknown', { host })
    }
    const series = input.series ?? ''
    const read = await readNights({ host, ...(input.by ? { by: input.by } : {}) }, deps)
    const own = read.ok ? pickNight(read.nights, ref, series) : null
    if (own) return { ok: true, host, event: own.event, record: own.record }
    if (!input.by && DAY.test(ref)) {
      const listed = await io.calendar([host]).catch((): readonly ListedEvent[] => [])
      const found = pickNight(listed.map(one => ({ event: one.sig, record: one.record })), ref, series)
      if (found) return { ok: true, host, event: found.event, record: found.record }
    }
    // What the index read said is what is said: that it could not be read, or that it names no such night.
    return read.ok ? refuse('unknown', 'journal.night.refusal.unknown', { host }) : read
  } catch {
    return refuse('failed', 'journal.night.refusal.failed')
  }
}
