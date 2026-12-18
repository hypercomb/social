// @vitest-environment node
//
// revolucionstyle.com/journal/night/journal-night-flows.spec.ts
//
// WHAT A LEADER, A GUEST AND A READER DO WITH A LOUNGE NIGHT (W3-08), against
// a fake world: a signed index that changes one write at a time, a host that
// keeps atoms by signature and answers a room's listing from the index, a
// record and a nonce store in memory, a calendar list handed in. No network
// and no IoC. The pool's own open and close flows are the real ones
// (pools/open-entries-flows.ts); only what they reach for is stood in.
//
// The same night on the two real fixture hosts, with three posters, is in
// journal-night.hosts.integration.spec.ts beside this file.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { parseEvent, type Rsvp } from '../../../calendar/event.js'
import type { ListedEvent } from '../../../calendar/event-read.js'
import type { RsvpAsk, RsvpOutcome } from '../../../calendar/rsvp.drone.js'
import {
  ENTRY_LIMITS,
  entryCodeLink,
  entryCodeOf,
  entryIndexKeys,
  entryPoolAddress,
  entryPoolName,
  entryRecordBytes,
  parseEntryRecord,
  type EntryListing,
  type EntryPoolPath,
  type EntryPoolRead,
  type EntryRow,
} from '../../../pools/open-entries.js'
import { openedPoolsOf, openedRecordBytes, type OpenedEntryPool } from '../../../pools/open-entries-flows.js'
import type { EntryForm, EntryFormSource } from '../../../pools/open-entries-forms.js'
import { ROOT_MOVED, type ChangeHiveRootsResult, type HiveIndexResult, type HiveRootsChange } from '../../../sharing/hive-pointer.js'
import { JOURNAL_ENTRY_MEANING } from '../entry/journal-row.js'
import type { RoomPost } from '../post/journal-post-entry.js'
import {
  NIGHT_LIMITS,
  meetingIndexKeys,
  nightIndexKey,
  nightKeptIndexKey,
  nightWhenWords,
  nightsOfRoots,
  parseNightKept,
  type SecondsOf,
} from './journal-night.js'
import {
  NIGHT_REFUSALS,
  announceNight,
  closeNightRoom,
  joinNight,
  keepNight,
  openNightRoom,
  readNight,
  readNightByCode,
  readNights,
  resolveNight,
  showNightCode,
  type JournalNightDeps,
} from './journal-night-flows.js'

const here = dirname(fileURLToPath(import.meta.url))
const EN = (JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as { en: Record<string, string> }).en
const say = (key: string, params: Record<string, string | number> = {}): string =>
  EN[key]!.replace(/\{(\w+)\}/g, (hole, name: string) => (name in params ? String(params[name]) : hole))

const enc = new TextEncoder()
const sign = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
const hexOf = (ch: string, length = 64): string => ch.repeat(length)

/** The leader's key, and another person's. */
const LEADER = hexOf('5')
const HOST = 'lounge.example'
const SERIES = 'cigar-journal'
const DOOR = 'cigar-journal.lounge.example'
const PAGE = `https://${DOOR}`
const TEMPLATE_BYTES = enc.encode('{"journal:form":1,"parts":["cigar","lines"]}')
const VISITOR_PAGE = `<html><head><meta name="hypercomb-takes" content="post" /><script id="hc-install" type="application/json">${JSON.stringify({ text: `${hexOf('6')}\nmore` })}</script></head></html>`

/** A clock that reads a day and a time as UTC, so the spec says the same on any machine. */
const utc: SecondsOf = (date, time) => Math.floor(Date.parse(`${date}T${time.padStart(5, '0')}:00Z`) / 1000)
const NIGHT = { title: 'Friday at the lounge', date: '2027-01-15', time: '19:30', ends: '23:00', where: 'Casa de Humo, back room', series: SERIES, host: HOST }
/** Noon on the day of the night. */
const NOON = utc(NIGHT.date, '12:00')
const UNTIL = utc(NIGHT.date, NIGHT.ends) + NIGHT_LIMITS.graceSeconds

/** A row as a room's reader draws it. Its content says the entry and the cigar it stands for here. */
const row = (member: string, signer: string, entry: string, cigar = '', at = NOON): EntryRow => {
  const content = JSON.stringify({ entry: hexOf(entry), cigar: cigar ? hexOf(cigar) : '' })
  return { signer: hexOf(signer), label: `poster ${signer}`, title: `smoke ${member}`, page: hexOf('a'), at, content, member: hexOf(member), bytes: enc.encode(content) }
}
/** The rows read as posts, by what each row's content says: journal/post's reader stood in for. */
const postsOf = async (rows: readonly EntryRow[]): Promise<{ posts: RoomPost[]; unread: number }> => {
  const posts: RoomPost[] = []
  let unread = 0
  for (const one of rows) {
    let said: { entry?: string; cigar?: string }
    try { said = JSON.parse(one.content) as { entry?: string; cigar?: string } } catch { unread++; continue }
    if (!said.entry) { unread++; continue }
    posts.push({
      member: one.member, signer: one.signer, label: one.label, title: one.title, at: one.at, sig: said.entry,
      ...(said.cigar ? { cigar: { brand: 'padron', line: '1964-anniversary', vitola: 'torpedo' } as RoomPost['cigar'], cigarSig: said.cigar } : {}),
      aspects: {}, ratings: {},
    })
  }
  return { posts, unread }
}
const claim = (signer: string, going: Rsvp['going'], at: number): Rsvp =>
  ({ name: hexOf(signer), signer: hexOf(signer), event: '', who: `guest ${signer}`, going, at })

interface WorldOptions {
  /** This device only reads. */
  visitor?: boolean
  /** The leader's key ('' : none answers). */
  key?: string
  index?: 'down'
  /** The host refuses atoms, or takes them and does not serve them. */
  publish?: 'refused' | 'unserved'
  /** The host takes the index and never says a pool is open: it does not take pools. */
  pools?: 'unsaid'
}

/** An origin as a bare authority, so a page and its host compare: `https://a.example/x` is `a.example`. */
const bare = (origin: string): string => origin.replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0]!

/** The world a night runs in: one host, one leader's index on it, one device's hive. */
const world = async (options: WorldOptions = {}) => {
  let clock = NOON * 1000
  let nonceCount = 0
  const roots: Record<string, string> = {}
  /** What this device's hive holds, and what the host serves. */
  const hive = new Map<string, Uint8Array>()
  const served = new Map<string, Uint8Array>()
  const nonces = new Map<string, string>()
  let records: OpenedEntryPool[] = []
  const writes: HiveRootsChange[] = []
  /** Index writes still to fail, by a key they set: the write is refused once. */
  const failing = new Set<string>()
  const shown: { link: string; title: string; until: number; open: boolean }[] = []
  const rows: Record<string, EntryRow[]> = {}
  const rsvps: Record<string, Rsvp[]> = {}
  const asked: { rsvps: string[]; joins: RsvpAsk[] } = { rsvps: [], joins: [] }
  /**
   * WHERE each call was aimed, as it was given: the host or the page, never
   * folded. The fakes below answer the same whatever origin they are asked at
   * (one index, one store of atoms), so a call aimed at the wrong origin would
   * still be answered: this is what holds each call to its own origin.
   */
  const aimed = {
    publish: [] as string[], atom: [] as [string, string][], index: [] as string[], changeRoots: [] as string[],
    listing: [] as string[], readPool: [] as string[], page: [] as string[], calendar: [] as string[],
  }
  const forget = (): void => { for (const calls of Object.values(aimed)) calls.length = 0 }
  const home = new Set<string>()
  const brought: { rows: readonly EntryRow[]; source: EntryFormSource }[] = []
  let bringSays: { brought: number; reason?: string } | null = null
  let joinSays: RsvpOutcome | null = null

  const template = { sig: await sign(TEMPLATE_BYTES), name: 'Cigar journal', bytes: TEMPLATE_BYTES }
  const stateOf = async (path: EntryPoolPath): Promise<EntryListing['state']> => {
    if (options.pools === 'unsaid') return null
    const keys = entryIndexKeys(await entryPoolName(path.address, path.by, path.until))
    return roots[keys.closed] ? 'closed' : roots[keys.open] ? 'open' : null
  }
  /** The calendar the host serves: every meeting an index lists there (`event:<E>` -> E), read from what it serves. */
  const calendar = async (hosts: readonly string[]): Promise<ListedEvent[]> => {
    aimed.calendar.push(...hosts)
    const listed: ListedEvent[] = []
    for (const [key, value] of Object.entries(roots)) {
      const bytes = key === `event:${value}` ? served.get(value) : undefined
      const record = bytes ? parseEvent(new TextDecoder().decode(bytes)) : null
      if (record) listed.push({ sig: value, record, hosts })
    }
    return listed
  }
  const form: EntryForm = {
    meaning: JOURNAL_ENTRY_MEANING,
    templates: async () => [template],
    bring: async (given, source) => {
      brought.push({ rows: given, source })
      if (bringSays) return bringSays
      for (const one of given) home.add(await sign(enc.encode(one.content)))
      return { brought: given.length }
    },
  }
  const deps: JournalNightDeps = {
    host: () => HOST,
    publisherKey: async () => options.key ?? LEADER,
    now: () => clock,
    sleep: async ms => { clock += ms },
    newNonce: () => hexOf((9 - (nonceCount++ % 9)).toString(), 32),
    readonly: () => options.visitor === true,
    keep: async bytes => { const sig = await sign(bytes); hive.set(sig, bytes); return sig },
    bytesOf: async sig => hive.get(sig) ?? null,
    publish: async (host, sigs, bytesOf) => {
      aimed.publish.push(host)
      if (options.publish === 'refused') return { ok: false, error: 'not one of this host\'s people' }
      for (const sig of sigs) {
        const bytes = await bytesOf(sig)
        if (!bytes) return { ok: false, error: `no bytes for ${sig}` }
        if (options.publish !== 'unserved') served.set(sig, bytes)
      }
      return { ok: true }
    },
    atom: async (at, sig) => { aimed.atom.push([at, sig]); return served.get(sig) ?? null },
    index: async (host, pubkey): Promise<HiveIndexResult> => {
      aimed.index.push(host)
      if (options.index === 'down') return { ok: false, reason: 'unreachable' }
      if (pubkey !== LEADER || !Object.keys(roots).length) return { ok: false, reason: 'http', status: 404 }
      return { ok: true, manifest: { roots: { ...roots }, createdAt: 1, pubkey: LEADER } } as HiveIndexResult
    },
    changeRoots: async (host, change): Promise<ChangeHiveRootsResult> => {
      aimed.changeRoots.push(host)
      writes.push(change)
      const refusedKey = Object.keys(change.set ?? {}).find(key => failing.has(key))
      if (refusedKey) { failing.delete(refusedKey); return { ok: false, host: HOST, pubkey: '', createdAt: 0, dropped: {}, set: {}, reason: 'the host is busy' } }
      for (const [key, want] of Object.entries(change.expect ?? {})) {
        if ((roots[key] ?? null) !== want) return { ok: false, host: HOST, pubkey: '', createdAt: 0, dropped: {}, set: {}, reason: ROOT_MOVED }
      }
      for (const key of change.drop ?? []) delete roots[key]
      Object.assign(roots, change.set ?? {})
      return { ok: true, host: HOST, pubkey: LEADER, createdAt: 2, dropped: {}, set: { ...change.set } }
    },
    listing: async (path): Promise<EntryListing> => {
      aimed.listing.push(path.page)
      return { reached: true, status: 200, state: await stateOf(path), names: [], over: false, hidden: null, hostTime: Math.floor(clock / 1000), said: '' }
    },
    putMember: async () => ({ status: 201, said: 'member' }),
    page: async page => { aimed.page.push(page); return { status: 200, html: VISITOR_PAGE } },
    postBee: async () => 'has',
    keptLayers: async () => [],
    readPool: async (path, pool): Promise<EntryPoolRead> => {
      aimed.readPool.push(path.page)
      return {
        reached: true, state: await stateOf(path), rows: rows[pool] ?? [], over: false, offset: 0,
        hidden: { named: null, list: null }, said: '',
      }
    },
    held: async sig => home.has(sig),
    records: {
      read: async () => records,
      write: async pools => { records = openedPoolsOf(openedRecordBytes(pools)); return true },
    },
    nonces: {
      get: pool => nonces.get(pool) ?? '',
      set: (pool, nonce) => { nonces.set(pool, nonce); return true },
      drop: pool => { nonces.delete(pool) },
    },
    forms: () => [form],
    showCode: (link, title, until, open) => { shown.push({ link, title, until, open }); return true },
    rsvps: async (door, event) => { asked.rsvps.push(`${door} ${event}`); return rsvps[event] ?? [] },
    join: async ask => { asked.joins.push(ask); return joinSays ?? { ok: true, event: ask.event, pool: hexOf('4'), member: hexOf('3'), name: ask.name, going: ask.going ?? 'yes', host: ask.host ?? '' } },
    calendar,
    secondsOf: utc,
    templates: async () => [template],
    posts: postsOf,
  }

  /** Another journal pool on a page, as if this device had opened it from the pools bar. */
  const plant = async (title: string, page = PAGE, until = NOON + 3600): Promise<OpenedEntryPool> => {
    const bytes = entryRecordBytes({ meaning: JOURNAL_ENTRY_MEANING, title, template: template.sig, by: LEADER, until, page })
    const record = await sign(bytes)
    const nonce = hexOf('1', 32)
    const pool = await entryPoolName(await entryPoolAddress(record, nonce), LEADER, until)
    hive.set(record, bytes)
    served.set(record, bytes)
    roots[entryIndexKeys(pool).open] = record
    nonces.set(pool, nonce)
    const known: OpenedEntryPool = { record, pool, host: HOST, page, title, until }
    records = [...records, known]
    return known
  }
  /** A second device of the leader's: the same host and index, a hive of its own that holds no code. */
  const otherDevice = (): JournalNightDeps => {
    const own = new Map<string, Uint8Array>()
    return {
      ...deps,
      keep: async bytes => { const sig = await sign(bytes); own.set(sig, bytes); return sig },
      bytesOf: async sig => own.get(sig) ?? null,
      records: { read: async () => [], write: async () => true },
      nonces: { get: () => '', set: () => true, drop: () => undefined },
    }
  }
  const announce = async (night: Partial<typeof NIGHT> & { replaces?: string } = {}) => {
    const made = await announceNight({ ...NIGHT, ...night }, deps)
    if (!made.ok) throw new Error(`announce: ${JSON.stringify(made)}`)
    return made
  }
  return {
    deps, roots, hive, served, nonces, writes, failing, shown, rows, rsvps, asked, aimed, forget, home, brought, template, plant, otherDevice, announce,
    records: () => records,
    setClock: (seconds: number) => { clock = seconds * 1000 },
    bringSays: (says: { brought: number; reason?: string } | null) => { bringSays = says },
    joinSays: (says: RsvpOutcome | null) => { joinSays = says },
    poolKeys: () => Object.keys(roots).filter(key => key.startsWith('entries')),
  }
}
type World = Awaited<ReturnType<typeof world>>

/** Open a night's room, or throw with what was said. */
const open = async (w: World, event: string, more: { letGo?: boolean; page?: string } = {}) => {
  const opened = await openNightRoom({ host: HOST, event, ...more }, w.deps)
  if (!opened.ok) throw new Error(`open: ${JSON.stringify(opened)}`)
  return opened
}

describe('announcing a lounge night', () => {
  it('puts the meeting on the host and names it in ONE index write: on the calendar, its list open, and a lounge night', async () => {
    const w = await world()
    const made = await announceNight(NIGHT, w.deps)
    expect(made.ok, JSON.stringify(made)).toBe(true)
    if (!made.ok) return
    const E = made.event
    expect(made).toMatchObject({ host: HOST, door: DOOR, already: false })
    expect(made.record).toMatchObject({ kind: 'event', title: NIGHT.title, type: 'Lounge night', date: NIGHT.date, time: NIGHT.time, ends: NIGHT.ends, where: NIGHT.where, series: SERIES, host: DOOR, at: NOON * 1000 })
    // The record is the calendar's own: served by its signature, read back as a meeting.
    expect(await sign(w.served.get(E)!)).toBe(E)
    expect(parseEvent(new TextDecoder().decode(w.served.get(E)!))).toEqual(made.record)
    const keys = meetingIndexKeys(E)
    expect(w.writes).toEqual([{ set: { [keys.listed]: E, [keys.list]: E, [nightIndexKey(E)]: E } }])
    expect(nightsOfRoots(w.roots)).toEqual([{ event: E, listed: true, list: true, room: null, kept: null }])
    expect(made.said).toContain(NIGHT.title)
    expect(made.said).toContain(DOOR)
  })

  it('the same night said again is the night already there: nothing more is written', async () => {
    const w = await world()
    const first = await w.announce()
    w.setClock(NOON + 500)
    const again = await announceNight({ ...NIGHT, title: `  ${NIGHT.title} ` }, w.deps)
    expect(again).toMatchObject({ ok: true, event: first.event, already: true })
    expect(w.writes).toHaveLength(1)
    // Another night of the same journal stands beside it.
    const other = await announceNight({ ...NIGHT, date: '2027-01-22' }, w.deps)
    expect(other.ok && other.event !== first.event).toBe(true)
    expect(nightsOfRoots(w.roots)).toHaveLength(2)
  })

  it('reads every night an index names, however many: none is dropped by where its signature sorts', async () => {
    const w = await world()
    // Seventy nights, one a day: a weekly lounge passes sixty-four in fifteen months.
    const made: { event: string; date: string }[] = []
    for (let at = 0; at < 70; at++) {
      const date = new Date(Date.UTC(2027, 1, 1 + at)).toISOString().slice(0, 10)
      made.push({ event: (await w.announce({ date })).event, date })
    }
    expect(w.writes).toHaveLength(70)
    // The index names nights by signature. The one that sorts first there is the first a cut by that order would lose.
    const named = nightsOfRoots(w.roots)
    expect(named).toHaveLength(70)
    const lowest = made.find(one => one.event === named[0]!.event)!
    expect([...made].sort((a, b) => (a.event < b.event ? -1 : 1))[0]).toEqual(lowest)

    const read = await readNights({ host: HOST }, w.deps)
    expect(read.ok, JSON.stringify(read)).toBe(true)
    if (!read.ok) return
    expect(read.unread).toBe(0)
    expect(read.nights.map(night => night.record.date), 'all seventy, in the calendar\'s order, never the index\'s').toEqual(made.map(one => one.date))
    expect(read.nights.some(night => night.event === lowest.event)).toBe(true)
    // Named by its day, it is found: so its room can be opened, shown, closed and kept by its day.
    expect(await resolveNight({ host: HOST, ref: lowest.date, series: SERIES }, w.deps)).toMatchObject({ ok: true, event: lowest.event })
    // Said again, it is the night already there: no second meeting.
    expect(await announceNight({ ...NIGHT, date: lowest.date }, w.deps)).toMatchObject({ ok: true, event: lowest.event, already: true })
    expect(w.writes).toHaveLength(70)
    expect(nightsOfRoots(w.roots)).toHaveLength(70)

    // Only the doors of the nights a list shows are asked how many are coming.
    w.asked.rsvps.length = 0
    const counted = await readNights({ host: HOST, counts: 8 }, w.deps)
    expect(counted.ok && counted.nights.map(night => night.coming)).toEqual([...Array.from({ length: 8 }, () => 0), ...Array.from({ length: 62 }, () => undefined)])
    expect([...w.asked.rsvps].sort()).toEqual(made.slice(0, 8).map(one => `${DOOR} ${one.event}`).sort())
  }, 60_000)

  it('a correction stands in the old night\'s place: the night\'s key moves in the same write, and takes its room with it', async () => {
    const w = await world()
    const first = await w.announce()
    const room = await open(w, first.event)
    w.setClock(NOON + 60)
    const moved = await announceNight({ ...NIGHT, time: '20:00', replaces: first.event }, w.deps)
    expect(moved.ok, JSON.stringify(moved)).toBe(true)
    if (!moved.ok) return
    expect(moved.record).toMatchObject({ time: '20:00', replaces: first.event })
    expect(w.writes[w.writes.length - 1]).toEqual({
      set: { [`event:${moved.event}`]: moved.event, [`rsvp:${moved.event}`]: moved.event, [nightIndexKey(moved.event)]: room.room.record },
      drop: [nightIndexKey(first.event)],
    })
    const nights = nightsOfRoots(w.roots)
    expect(nights.map(night => night.event)).toEqual([moved.event])
    expect(nights[0]!.room).toEqual({ record: room.room.record, pool: room.room.pool, state: 'open' })
    expect(moved.said).toBe(say('journal.night.moved', { title: NIGHT.title, when: nightWhenWords(moved.record), door: DOOR }))
    // A correction of a night the index does not name is refused, and writes nothing.
    const before = w.writes.length
    expect(await announceNight({ ...NIGHT, replaces: hexOf('0') }, w.deps)).toMatchObject({ ok: false, refusal: 'unknown' })
    expect(w.writes).toHaveLength(before)
  })

  it('refuses in words, and changes nothing, when the night does not read or the host does not take it', async () => {
    const refusal = async (night: Partial<typeof NIGHT>, options: WorldOptions = {}) => {
      const w = await world(options)
      const made = await announceNight({ ...NIGHT, ...night }, w.deps)
      expect(Object.keys(w.roots), 'nothing is named').toEqual([])
      return made.ok ? { refusal: 'ok', reason: '' } : { refusal: made.refusal, reason: made.reason }
    }
    expect(await refusal({}, { visitor: true })).toEqual({ refusal: 'visitor', reason: say('journal.night.refusal.visitor') })
    expect(await refusal({ host: '' })).toEqual({ refusal: 'host', reason: say('journal.night.refusal.host') })
    expect(await refusal({}, { key: '' })).toEqual({ refusal: 'key', reason: say('journal.night.refusal.key') })
    expect(await refusal({ title: '' })).toEqual({ refusal: 'title', reason: say('journal.night.refusal.title', { max: NIGHT_LIMITS.title }) })
    expect(await refusal({ date: 'next friday' })).toEqual({ refusal: 'date', reason: say('journal.night.refusal.date') })
    expect(await refusal({ time: '', ends: '23:00' })).toEqual({ refusal: 'time', reason: say('journal.night.refusal.time') })
    expect(await refusal({ where: ' ' })).toEqual({ refusal: 'where', reason: say('journal.night.refusal.where', { max: NIGHT_LIMITS.where }) })
    expect(await refusal({ series: '' })).toEqual({ refusal: 'series', reason: say('journal.night.refusal.series') })
    expect(await refusal({}, { index: 'down' })).toEqual({ refusal: 'index', reason: say('journal.night.refusal.index', { host: HOST }) })
    expect(await refusal({}, { publish: 'refused' })).toEqual({ refusal: 'sent', reason: say('journal.night.refusal.sent', { host: HOST, said: 'not one of this host\'s people' }) })
    expect(await refusal({}, { publish: 'unserved' })).toEqual({ refusal: 'unserved', reason: say('journal.night.refusal.unserved', { host: HOST }) })
  })

  it('an index write the host does not take is said with the host\'s own words, and no night is named', async () => {
    const w = await world()
    const bytes = await announceNight(NIGHT, { ...w.deps, changeRoots: async () => ({ ok: false, host: HOST, pubkey: '', createdAt: 0, dropped: {}, set: {}, reason: 'rate limited' }) })
    expect(bytes).toEqual({ ok: false, refusal: 'named', reason: say('journal.night.refusal.named', { host: HOST, said: 'rate limited' }) })
    expect(nightsOfRoots(w.roots)).toEqual([])
    const silent = await announceNight(NIGHT, { ...w.deps, changeRoots: async () => { throw new Error('offline') } })
    expect(silent).toMatchObject({ ok: false, refusal: 'named', reason: say('journal.night.refusal.named', { host: HOST, said: say('journal.night.no-answer') }) })
  })

  it('every refusal it can answer is one of the listed ones', () => {
    expect(new Set(NIGHT_REFUSALS).size).toBe(NIGHT_REFUSALS.length)
    for (const refusal of ['visitor', 'host', 'key', 'unknown', 'early', 'over', 'unkept', 'holds', 'unlinked', 'no-room', 'no-code', 'code', 'apart', 'failed'] as const) {
      expect(NIGHT_REFUSALS).toContain(refusal)
    }
  })
})

describe('the night\'s room', () => {
  it('opens an entry pool for journal posts at the night\'s door, ending the morning after, and the night names it', async () => {
    const w = await world()
    const night = await w.announce()
    const opened = await openNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(opened.ok, JSON.stringify(opened)).toBe(true)
    if (!opened.ok) return
    expect(opened).toMatchObject({ event: night.event, already: false, shown: true })
    expect(opened.room).toMatchObject({ host: HOST, page: PAGE, title: NIGHT.title, until: UNTIL })
    // The room is the pool's own opening record: for the journal, with the journal's form, by the leader, on the page.
    const record = await parseEntryRecord(w.served.get(opened.room.record)!, opened.room.record)
    expect(record.ok && record.record).toEqual({ meaning: JOURNAL_ENTRY_MEANING, title: NIGHT.title, template: w.template.sig, by: LEADER, until: UNTIL, page: PAGE })
    expect(w.served.get(w.template.sig), 'the form is on the host for a phone to read').toEqual(TEMPLATE_BYTES)
    // The index names the pool as any pool is named, and the night's own key now names the room.
    expect(w.roots[entryIndexKeys(opened.room.pool).open]).toBe(opened.room.record)
    expect(w.roots[nightIndexKey(night.event)]).toBe(opened.room.record)
    expect(w.writes[w.writes.length - 1]).toEqual({ set: { [nightIndexKey(night.event)]: opened.room.record }, expect: { [nightIndexKey(night.event)]: night.event } })
    expect(nightsOfRoots(w.roots)[0]!.room).toEqual({ record: opened.room.record, pool: opened.room.pool, state: 'open' })
    // The code is the room's own, and it went up on the screen under the night's name.
    const code = entryCodeOf(opened.link)!
    expect(code.record).toBe(opened.room.record)
    expect(opened.link).toBe(entryCodeLink(PAGE, opened.room.record, w.nonces.get(opened.room.pool)!))
    expect(w.shown).toEqual([{ link: opened.link, title: NIGHT.title, until: UNTIL, open: true }])
    expect(opened.said).toContain(NIGHT.title)
    expect(w.records()).toEqual([opened.room])
  })

  it('an open room is answered as it stands: a second press opens nothing', async () => {
    const w = await world()
    const night = await w.announce()
    const first = await open(w, night.event)
    const writes = w.writes.length
    const again = await openNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(again).toMatchObject({ ok: true, already: true, link: first.link, room: first.room, said: say('journal.night.room.already', { title: NIGHT.title, page: PAGE }) })
    expect(w.writes).toHaveLength(writes)
    expect(w.poolKeys()).toEqual([entryIndexKeys(first.room.pool).open])
    expect(w.shown).toHaveLength(2)
    // On another of the leader's devices the room is still answered, without the code this device never held.
    const elsewhere = await openNightRoom({ host: HOST, event: night.event }, w.otherDevice())
    expect(elsewhere).toMatchObject({ ok: true, already: true, link: '', shown: false })
    expect(w.writes).toHaveLength(writes)
  })

  it('opens for no night already past, not yet for one further off than a pool lasts, and only at the night\'s door', async () => {
    const w = await world()
    const night = await w.announce()
    w.setClock(UNTIL)
    expect(await openNightRoom({ host: HOST, event: night.event }, w.deps)).toEqual({ ok: false, refusal: 'over', reason: say('journal.night.refusal.over', { title: NIGHT.title }) })
    w.setClock(NOON - 60 * 86_400)
    const early = await openNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(early).toMatchObject({ ok: false, refusal: 'early' })
    expect(!early.ok && early.reason).toContain(NIGHT.title)
    w.setClock(NOON)
    expect(await openNightRoom({ host: HOST, event: night.event, page: 'https://elsewhere.example' }, w.deps))
      .toEqual({ ok: false, refusal: 'page', reason: say('journal.night.refusal.page', { door: DOOR }) })
    expect(await openNightRoom({ host: HOST, event: hexOf('0') }, w.deps)).toMatchObject({ ok: false, refusal: 'unknown' })
    expect(await openNightRoom({ host: HOST, event: night.event }, { ...w.deps, readonly: () => true })).toMatchObject({ ok: false, refusal: 'visitor' })
    expect(await openNightRoom({ host: HOST, event: night.event }, { ...w.deps, templates: async () => [] })).toMatchObject({ ok: false, refusal: 'form' })
    expect(w.poolKeys(), 'no room was opened by any of them').toEqual([])
    // The pool's own refusal is carried as the pool said it.
    const bare = await openNightRoom({ host: HOST, event: night.event }, { ...w.deps, postBee: async () => 'lacks' })
    expect(bare).toMatchObject({ ok: false, refusal: 'room', whose: 'operator' })
    expect(!bare.ok && bare.reason.length).toBeGreaterThan(10)
  })

  it('a page has one pool: the page\'s last room goes only once its smokes are home, or the leader lets them go', async () => {
    const w = await world()
    const standing = await w.plant('The journal, open for posts')
    w.rows[standing.pool] = [row('1', 'a', '1'), row('2', 'b', '2')]
    const night = await w.announce()
    const holds = await openNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(holds).toEqual({ ok: false, refusal: 'holds', reason: say('journal.night.refusal.holds', { page: PAGE, count: 2, date: NIGHT.date, host: HOST }) })
    // The sentence carries the very line that lets them go.
    expect(!holds.ok && holds.reason).toContain(`journal night replace ${NIGHT.date} on ${HOST}`)
    expect(w.poolKeys()).toEqual([entryIndexKeys(standing.pool).open])
    // Brought home, it goes in the same index write that opens the night's room.
    for (const one of w.rows[standing.pool]!) w.home.add(await sign(enc.encode(one.content)))
    const opened = await open(w, night.event)
    expect(w.poolKeys()).toEqual([entryIndexKeys(opened.room.pool).open])
    const opening = w.writes.find(write => write.set?.[entryIndexKeys(opened.room.pool).open])!
    expect(opening.drop).toEqual(Object.values(entryIndexKeys(standing.pool)))

    // Letting them go is the leader's own word.
    const other = await world()
    const kept = await other.plant('The journal, open for posts')
    other.rows[kept.pool] = [row('1', 'a', '1')]
    const second = await other.announce()
    const replaced = await openNightRoom({ host: HOST, event: second.event, letGo: true }, other.deps)
    expect(replaced.ok, JSON.stringify(replaced)).toBe(true)
    expect(other.poolKeys()).toHaveLength(1)
  })

  it('the room of an earlier night goes only once that night is kept', async () => {
    const w = await world()
    const first = await w.announce()
    const room = await open(w, first.event)
    w.rows[room.room.pool] = [row('1', 'a', '1', 'c')]
    const next = await w.announce({ date: '2027-01-22' })
    w.setClock(utc('2027-01-22', '12:00'))
    const unkept = await openNightRoom({ host: HOST, event: next.event }, w.deps)
    expect(unkept).toEqual({ ok: false, refusal: 'unkept', reason: say('journal.night.refusal.unkept', { page: PAGE, earlier: NIGHT.date, date: '2027-01-22', host: HOST }) })
    // The sentence carries both lines: the one that keeps the earlier night, by ITS day, and the one that lets its smokes go.
    expect(!unkept.ok && unkept.reason).toContain(`journal night keep ${NIGHT.date} on ${HOST}`)
    expect(!unkept.ok && unkept.reason).toContain(`journal night replace 2027-01-22 on ${HOST}`)
    // Kept, its smokes are home and its record says what it held: the page is free for the next night.
    expect(await keepNight({ host: HOST, event: first.event }, w.deps)).toMatchObject({ ok: true, brought: 1 })
    const opened = await open(w, next.event)
    const nights = nightsOfRoots(w.roots)
    expect(nights.find(night => night.event === first.event)).toMatchObject({ room: { record: room.room.record, pool: '', state: 'gone' }, kept: expect.any(String) })
    expect(nights.find(night => night.event === next.event)!.room).toEqual({ record: opened.room.record, pool: opened.room.pool, state: 'open' })
    // The earlier night still says which smokes were its, from its kept record alone.
    const earlier = await readNight({ host: HOST, event: first.event }, w.deps)
    expect(earlier).toMatchObject({ ok: true, kept: { entries: [hexOf('1')] }, room: { state: 'gone', read: false } })
  })

  it('a room that opened and was not yet named is named by the next press, never opened twice', async () => {
    const w = await world()
    const night = await w.announce()
    w.failing.add(nightIndexKey(night.event))
    const first = await openNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(first).toEqual({ ok: false, refusal: 'unlinked', reason: say('journal.night.refusal.unlinked', { title: NIGHT.title, date: NIGHT.date, host: HOST }) })
    expect(!first.ok && first.reason).toContain(`journal night open ${NIGHT.date} on ${HOST}`)
    expect(w.poolKeys(), 'the room is open').toHaveLength(1)
    expect(w.roots[nightIndexKey(night.event)], 'and the night does not name it yet').toBe(night.event)
    expect(w.shown, 'no code is shown for a room the night does not name').toEqual([])
    const again = await openNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(again.ok, JSON.stringify(again)).toBe(true)
    if (!again.ok) return
    expect(w.poolKeys(), 'the same room, not a second one').toEqual([entryIndexKeys(again.room.pool).open])
    expect(w.roots[nightIndexKey(night.event)]).toBe(again.room.record)
    expect(entryCodeOf(again.link)?.record).toBe(again.room.record)
    expect(w.shown).toHaveLength(1)
  })

  it('a room the host never said was open is not adopted by the next press: no code goes up, and the night names no room', async () => {
    // The host takes the index and never says a pool is open. The pool's own flow names `entries:<H>` first and asks after.
    const w = await world({ pools: 'unsaid' })
    const night = await w.announce()
    const first = await openNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(first).toMatchObject({ ok: false, refusal: 'room', whose: 'operator' })
    expect(w.poolKeys(), 'the index names the pool the host never said was open').toHaveLength(1)
    // The second press finds this night's own pool on the page, as the index says it: open, the same name and end.
    const again = await openNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(again).toEqual({
      ok: false, refusal: 'room',
      reason: say('journal.night.refusal.room-unsaid', { page: PAGE, title: NIGHT.title, date: NIGHT.date, host: HOST }),
    })
    expect(!again.ok && again.reason).toContain(`journal night replace ${NIGHT.date} on ${HOST}`)
    expect(w.shown, 'no code for a room the host has not said is open').toEqual([])
    expect(w.roots[nightIndexKey(night.event)], 'and the night still names only itself').toBe(night.event)
    expect(w.writes.some(write => (write.set?.[nightIndexKey(night.event)] ?? night.event) !== night.event)).toBe(false)
    expect(w.poolKeys(), 'nothing more was opened').toHaveLength(1)
    // Another of the leader's devices cannot ask the host of it at all, and says which device can.
    expect(await openNightRoom({ host: HOST, event: night.event }, w.otherDevice()))
      .toEqual({ ok: false, refusal: 'no-code', reason: say('journal.night.refusal.no-code', { title: NIGHT.title }) })
    // The leader's own word lets that pool go and tries again; the host still says nothing, so still no code.
    expect(await openNightRoom({ host: HOST, event: night.event, letGo: true }, w.deps)).toMatchObject({ ok: false, refusal: 'room', whose: 'operator' })
    expect(w.shown).toEqual([])
    expect(w.roots[nightIndexKey(night.event)]).toBe(night.event)
  })

  it('an open room is answered as open only while it stands: past its end it is the night\'s over, and its code is not shown as taking smokes', async () => {
    const w = await world()
    const night = await w.announce()
    const first = await open(w, night.event)
    // The index goes on naming the room after its end; the host would say closed, then expired.
    w.setClock(UNTIL + 60)
    expect(nightsOfRoots(w.roots)[0]!.room?.state).toBe('open')
    const late = await openNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(late).toEqual({ ok: false, refusal: 'over', reason: say('journal.night.refusal.over', { title: NIGHT.title }) })
    expect(w.shown, 'only the first press put the code up').toEqual([{ link: first.link, title: NIGHT.title, until: UNTIL, open: true }])
    expect(w.poolKeys(), 'and nothing was opened over it').toEqual([entryIndexKeys(first.room.pool).open])

    // Before its end, a room the host says is closed while the index still says open is said closed, with no code.
    w.setClock(NOON)
    const closedByHost: EntryPoolRead = { reached: true, state: 'closed', rows: [], over: false, offset: 0, hidden: { named: null, list: null }, said: '' }
    expect(await openNightRoom({ host: HOST, event: night.event }, { ...w.deps, readPool: async () => closedByHost }))
      .toEqual({ ok: false, refusal: 'closed', reason: say('journal.night.room.closed', { title: NIGHT.title }) })
    expect(w.shown).toHaveLength(1)
    expect(NIGHT_REFUSALS).toContain('closed')
  })

  it('a corrected night carries a room that ends at the old hours: the next press opens one that ends with the night', async () => {
    const w = await world()
    const first = await w.announce()
    const old = await open(w, first.event)
    w.rows[old.room.pool] = [row('1', 'a', '1')]
    // The night moves a day later; the correction carries the room, which still ends the morning after the old day.
    const moved = await w.announce({ date: '2027-01-16', replaces: first.event })
    expect(nightsOfRoots(w.roots)[0]).toMatchObject({ event: moved.event, room: { record: old.room.record, state: 'open' } })
    const shown = w.shown.length
    // It is not answered as already open. It holds a smoke, so it goes only once the night is kept, as any night's room.
    const held = await openNightRoom({ host: HOST, event: moved.event }, w.deps)
    expect(held).toEqual({ ok: false, refusal: 'unkept', reason: say('journal.night.refusal.unkept', { page: PAGE, earlier: '2027-01-16', date: '2027-01-16', host: HOST }) })
    expect(w.shown).toHaveLength(shown)
    expect(await keepNight({ host: HOST, event: moved.event }, w.deps)).toMatchObject({ ok: true, brought: 1 })
    const again = await openNightRoom({ host: HOST, event: moved.event }, w.deps)
    expect(again.ok, JSON.stringify(again)).toBe(true)
    if (!again.ok) return
    expect(again).toMatchObject({ already: false, shown: true, room: { until: UNTIL + 86_400 } })
    expect(again.room.record).not.toBe(old.room.record)
    expect(w.roots[nightIndexKey(moved.event)]).toBe(again.room.record)
    expect(w.poolKeys(), 'the old room went in the write that opened the new one').toEqual([entryIndexKeys(again.room.pool).open])
    // Now it stands: the next press answers it as it is.
    expect(await openNightRoom({ host: HOST, event: moved.event }, w.deps)).toMatchObject({ ok: true, already: true, link: again.link })
    // What the old room held is still the night's, in its kept record.
    expect(await readNight({ host: HOST, event: moved.event }, w.deps)).toMatchObject({ ok: true, kept: { entries: [hexOf('1')] } })
  })

  it('shows the code again on the device that opened the room, and nowhere else', async () => {
    const w = await world()
    const night = await w.announce()
    const none = await showNightCode({ host: HOST, event: night.event }, w.deps)
    expect(none).toEqual({ ok: false, refusal: 'no-room', reason: say('journal.night.refusal.no-room', { title: NIGHT.title, date: NIGHT.date, host: HOST }) })
    expect(!none.ok && none.reason).toContain(`journal night open ${NIGHT.date} on ${HOST}`)
    const opened = await open(w, night.event)
    const shown = await showNightCode({ host: HOST, event: night.event }, w.deps)
    expect(shown).toEqual({ ok: true, said: say('journal.night.code.shown', { title: NIGHT.title }), link: opened.link, shown: true })
    expect(w.shown[w.shown.length - 1]).toEqual({ link: opened.link, title: NIGHT.title, until: UNTIL, open: true })
    expect(await showNightCode({ host: HOST, event: night.event }, w.otherDevice()))
      .toEqual({ ok: false, refusal: 'no-code', reason: say('journal.night.refusal.no-code', { title: NIGHT.title }) })
  })

  it('closes the room sooner; it still shows what was posted, and its code no longer says it takes smokes', async () => {
    const w = await world()
    const night = await w.announce()
    const opened = await open(w, night.event)
    w.rows[opened.room.pool] = [row('1', 'a', '1')]
    expect(await closeNightRoom({ host: HOST, event: night.event }, { ...w.deps, readonly: () => true })).toMatchObject({ ok: false, refusal: 'visitor' })
    const closed = await closeNightRoom({ host: HOST, event: night.event }, w.deps)
    expect(closed).toEqual({ ok: true, said: say('journal.night.room.closed', { title: NIGHT.title }) })
    expect(w.roots[entryIndexKeys(opened.room.pool).closed]).toBe(opened.room.record)
    expect(nightsOfRoots(w.roots)[0]!.room?.state).toBe('closed')
    const read = await readNight({ host: HOST, event: night.event }, w.deps)
    expect(read).toMatchObject({ ok: true, room: { state: 'closed', read: true }, gathering: { posters: 1 } })
    const writes = w.writes.length
    expect(await closeNightRoom({ host: HOST, event: night.event }, w.deps)).toMatchObject({ ok: true })
    expect(w.writes, 'closing a closed room writes nothing').toHaveLength(writes)
    await showNightCode({ host: HOST, event: night.event }, w.deps)
    expect(w.shown[w.shown.length - 1]).toMatchObject({ open: false })
  })
})

describe('a night with everything under it', () => {
  /** A night with a room and three people's smokes in it. */
  const lit = async () => {
    const w = await world()
    const night = await w.announce()
    const opened = await open(w, night.event)
    w.rows[opened.room.pool] = [
      row('1', 'a', '1', 'c', NOON + 100), row('2', 'b', '2', 'c', NOON + 200), row('3', 'd', '3', 'e', NOON + 300),
      { ...row('4', 'd', '4'), content: 'not a journal post' },
    ]
    w.rsvps[night.event] = [claim('a', 'here', 10), claim('b', 'yes', 20), claim('7', 'no', 30)]
    return { w, night, opened }
  }

  it('the leader reads who is coming and the room\'s smokes, joined by cigar', async () => {
    const { w, night, opened } = await lit()
    const read = await readNight({ host: HOST, event: night.event }, w.deps)
    expect(read.ok, JSON.stringify(read)).toBe(true)
    if (!read.ok) return
    expect(read).toMatchObject({ host: HOST, by: LEADER, kept: null })
    expect(read.room).toMatchObject({ record: opened.room.record, pool: opened.room.pool, state: 'open', page: PAGE, title: NIGHT.title, until: UNTIL, code: opened.link, read: true, hostState: 'open' })
    expect(w.asked.rsvps, 'the list is asked of the night\'s door').toEqual([`${DOOR} ${night.event}`])
    const g = read.gathering
    expect(g.coming.map(one => one.who)).toEqual(['guest a', 'guest b'])
    expect(g.here.map(one => one.who)).toEqual(['guest a'])
    expect(g.posts.map(post => post.sig)).toEqual([hexOf('3'), hexOf('2'), hexOf('1')])
    expect([g.posters, g.unread]).toEqual([3, 1])
    expect(g.entries).toEqual([hexOf('1'), hexOf('2'), hexOf('3')])
    expect(g.cigars.map(group => [group.cigar, group.posters])).toEqual([[hexOf('c'), 2], [hexOf('e'), 1]])
    expect(read.said).toBe(say('journal.night.gathered', { title: NIGHT.title, coming: 2, here: 1, posts: 3, posters: 3 }))
  })

  it('a reader without the room\'s code reads the meeting and the claims, never the smokes', async () => {
    const { w, night } = await lit()
    // Another device of the leader's, and a stranger who names the leader's key: neither holds the code.
    for (const deps of [w.otherDevice(), { ...w.otherDevice(), publisherKey: async () => hexOf('8') }]) {
      const read = await readNight({ host: HOST, event: night.event, by: LEADER }, deps)
      expect(read.ok, JSON.stringify(read)).toBe(true)
      if (!read.ok) continue
      expect(read.room).toMatchObject({ state: 'open', code: '', read: false, rows: [] })
      expect(read.gathering.coming).toHaveLength(2)
      expect(read.gathering.posts).toEqual([])
      expect(read.said).toBe(say('journal.night.gathered.apart', { title: NIGHT.title, coming: 2, here: 1 }))
    }
    // A stranger's own index names no such night: they read the meeting the host serves and who is coming, and
    // nothing of its room or what it kept, which are the leader's index to say.
    for (const key of [hexOf('8'), '']) {
      const apart = await readNight({ host: HOST, event: night.event }, { ...w.otherDevice(), publisherKey: async () => key })
      expect(apart, key).toMatchObject({ ok: true, by: '', room: null, kept: null, night: { event: night.event, room: null, kept: null } })
      expect(apart.ok && apart.gathering.record.title).toBe(NIGHT.title)
      expect(apart.ok && apart.gathering.coming).toHaveLength(2)
      expect(apart.ok && apart.gathering.posts).toEqual([])
    }
    // A signature the host serves no meeting under is no night, for anyone.
    expect(await readNight({ host: HOST, event: hexOf('0') }, { ...w.otherDevice(), publisherKey: async () => hexOf('8') }))
      .toEqual({ ok: false, refusal: 'unknown', reason: say('journal.night.refusal.unknown', { host: HOST }) })
    // A key that is said is the index that is read: one that names no such night is not helped by the host.
    expect(await readNight({ host: HOST, event: night.event, by: hexOf('8') }, w.deps)).toMatchObject({ ok: false, refusal: 'unknown' })
    expect(await readNight({ host: HOST, event: night.event, by: 'not a key' }, w.deps)).toMatchObject({ ok: false, refusal: 'key' })
  })

  it('a guest whose own index names no night finds it by its day on the calendar the host serves, and joins it', async () => {
    const w = await world()
    const night = await w.announce()
    const other = await w.announce({ date: '2027-01-22', title: 'Next week' })
    w.rsvps[night.event] = [claim('a', 'yes', 10)]
    // A guest in their own hive: a key of their own, an index that names nothing, a hive that holds nothing.
    const guest = { ...w.otherDevice(), publisherKey: async () => hexOf('8') }
    w.forget()
    const named = await resolveNight({ host: HOST, ref: NIGHT.date, series: SERIES }, guest)
    expect(named, JSON.stringify(named)).toMatchObject({ ok: true, host: HOST, event: night.event, record: { title: NIGHT.title, host: DOOR } })
    expect(w.aimed.calendar, 'the calendar asked is the host\'s own').toEqual([HOST])
    if (!named.ok) return
    const joined = await joinNight({ event: named.event, door: named.record.host, title: named.record.title, name: 'Dee' }, guest)
    expect(joined).toEqual({ ok: true, event: night.event, going: 'yes', member: hexOf('3'), said: say('journal.night.joined', { name: 'Dee', title: NIGHT.title }) })
    expect(w.asked.joins, 'the claim goes to the night\'s own door').toEqual([{ event: night.event, host: DOOR, name: 'Dee', going: 'yes' }])
    // The same day read is the meeting and who is coming.
    expect(await readNight({ host: HOST, event: named.event }, guest)).toMatchObject({ ok: true, by: '', room: null, gathering: { record: { date: NIGHT.date } } })
    // Another day is another night; a day nothing is listed on is none; a guest with no key at all is found the same.
    expect(await resolveNight({ host: HOST, ref: '2027-01-22' }, guest)).toMatchObject({ ok: true, event: other.event })
    expect(await resolveNight({ host: HOST, ref: '2027-03-03' }, guest))
      .toEqual({ ok: false, refusal: 'unknown', reason: say('journal.night.refusal.unknown', { host: HOST }) })
    expect(await resolveNight({ host: HOST, ref: NIGHT.date }, { ...guest, publisherKey: async () => '' })).toMatchObject({ ok: true, event: night.event })
    // With nothing on the calendar either, what the asker's own read said is what is said.
    expect(await resolveNight({ host: HOST, ref: NIGHT.date }, { ...guest, publisherKey: async () => '', calendar: async () => [] })).toMatchObject({ ok: false, refusal: 'key' })
    expect(await resolveNight({ host: HOST, ref: NIGHT.date }, { ...guest, calendar: async () => { throw new Error('offline') } })).toMatchObject({ ok: false, refusal: 'unknown' })
    // A key that is said is the index that is asked: the calendar does not stand in for it.
    w.forget()
    expect(await resolveNight({ host: HOST, ref: NIGHT.date, by: hexOf('8') }, guest)).toMatchObject({ ok: false, refusal: 'unknown' })
    // The leader's own index answers first: the calendar is not asked.
    expect(await resolveNight({ host: HOST, ref: NIGHT.date }, w.deps)).toMatchObject({ ok: true, event: night.event })
    expect(w.aimed.calendar).toEqual([])
    // A guest signs nothing but the claim: the index was never written.
    expect(w.writes).toHaveLength(2)
    // The room of a night found only on the calendar is not theirs to open.
    expect(await openNightRoom({ host: HOST, event: night.event }, guest)).toMatchObject({ ok: false, refusal: 'unknown' })
  })

  it('a guest handed the code reads the night from it: the room, the night that names it, and its smokes', async () => {
    const { w, night, opened } = await lit()
    const guest = { ...w.otherDevice(), publisherKey: async () => '' }
    const read = await readNightByCode(opened.link, guest)
    expect(read.ok, JSON.stringify(read)).toBe(true)
    if (!read.ok) return
    expect(read).toMatchObject({ host: DOOR, by: LEADER, night: { event: night.event } })
    expect(read.room).toMatchObject({ read: true, code: opened.link })
    expect(read.gathering.posters).toBe(3)
    expect(read.gathering.record.title).toBe(NIGHT.title)
    // A code with another nonce is another pool's: nothing is asked with it, and nothing is read.
    const forged = entryCodeLink(PAGE, opened.room.record, hexOf('f', 32))
    expect(await readNightByCode(forged, guest)).toMatchObject({ ok: true, room: { read: false, code: '' }, gathering: { posts: [] } })
  })

  it('a code that is not a night\'s is said so', async () => {
    const w = await world()
    const pool = await w.plant('The journal, open for posts')
    const link = entryCodeLink(PAGE, pool.record, w.nonces.get(pool.pool)!)
    expect(await readNightByCode(link, w.deps)).toEqual({ ok: false, refusal: 'apart', reason: say('journal.night.refusal.apart') })
    // A pool for something else is not a journal room at all.
    const bytes = entryRecordBytes({ meaning: 'recipe:entry', title: 'Soup night', template: w.template.sig, by: LEADER, until: UNTIL, page: PAGE })
    const record = await sign(bytes)
    w.served.set(record, bytes)
    expect(await readNightByCode(entryCodeLink(PAGE, record, hexOf('2', 32)), w.deps)).toEqual({ ok: false, refusal: 'code', reason: say('journal.night.refusal.code') })
    expect(await readNightByCode('https://lounge.example/#nothing', w.deps)).toMatchObject({ ok: false, refusal: 'code' })
    expect(await readNightByCode('', w.deps)).toMatchObject({ ok: false, refusal: 'code' })
  })

  it('lists the nights an index names, still to come first, with how many are coming', async () => {
    const w = await world()
    const past = await w.announce({ date: '2027-01-08', title: 'Last week' })
    const today = await w.announce()
    const later = await w.announce({ date: '2027-01-22', title: 'Next week' })
    w.rsvps[today.event] = [claim('a', 'yes', 1), claim('b', 'here', 2), claim('c', 'no', 3)]
    // A night whose record the host no longer serves is left out and counted.
    const lost = await w.announce({ date: '2027-02-01', title: 'Lost' })
    w.served.delete(lost.event)
    w.hive.delete(lost.event)
    const read = await readNights({ host: HOST, counts: true }, w.deps)
    expect(read.ok, JSON.stringify(read)).toBe(true)
    if (!read.ok) return
    expect(read.nights.map(night => [night.record.title, night.coming])).toEqual([[NIGHT.title, 2], ['Next week', 0], ['Last week', 0]])
    expect(read.unread).toBe(1)
    expect(read.by).toBe(LEADER)
    const uncounted = await readNights({ host: HOST }, w.deps)
    expect(uncounted.ok && uncounted.nights[0]!.coming, 'nobody is counted unless the count is asked for').toBeUndefined()
    expect(uncounted.ok && uncounted.nights.length).toBe(3)
    expect(await readNights({ host: '' }, w.deps)).toMatchObject({ ok: false, refusal: 'host' })
    expect(await readNights({ host: HOST }, { ...w.deps, index: async () => ({ ok: false, reason: 'unreachable' }) })).toMatchObject({ ok: false, refusal: 'index' })

    // A night is named by its day or its signature.
    expect(await resolveNight({ host: HOST, ref: '2027-01-22' }, w.deps)).toMatchObject({ ok: true, event: later.event })
    expect(await resolveNight({ host: HOST, ref: past.event.toUpperCase() }, w.deps)).toMatchObject({ ok: true, event: past.event, record: { title: 'Last week' } })
    expect(await resolveNight({ host: HOST, ref: '2027-03-03' }, w.deps)).toMatchObject({ ok: false, refusal: 'unknown' })
    expect(await resolveNight({ host: HOST, ref: hexOf('0') }, w.deps)).toMatchObject({ ok: false, refusal: 'unknown' })
  })
})

describe('keeping a night', () => {
  it('brings the room\'s smokes home through the journal\'s own form, and names a record of the entries it held', async () => {
    const w = await world()
    const night = await w.announce()
    const opened = await open(w, night.event)
    w.rows[opened.room.pool] = [row('1', 'a', '3', 'c'), row('2', 'b', '1', 'c'), row('3', 'd', '2')]
    const kept = await keepNight({ host: HOST, event: night.event }, w.deps)
    expect(kept.ok, JSON.stringify(kept)).toBe(true)
    if (!kept.ok) return
    expect(kept).toMatchObject({ event: night.event, entries: [hexOf('1'), hexOf('2'), hexOf('3')], brought: 3 })
    expect(kept.said).toBe(say('journal.night.kept', { title: NIGHT.title, count: 3, brought: 3 }))
    expect(w.brought).toEqual([{ rows: w.rows[opened.room.pool], source: { pool: opened.room.pool, page: PAGE, template: w.template.sig, title: NIGHT.title } }])
    // The record is on the host, reads strictly, and the index names it under the night.
    const read = await parseNightKept(w.served.get(kept.kept)!, kept.kept)
    expect(read.ok && read.kept).toEqual({ event: night.event, room: opened.room.record, entries: [hexOf('1'), hexOf('2'), hexOf('3')] })
    expect(w.roots[nightKeptIndexKey(night.event)]).toBe(kept.kept)
    expect(w.writes[w.writes.length - 1]).toEqual({ set: { [nightKeptIndexKey(night.event)]: kept.kept } })
    // Anyone who reads the night now reads what it held, with or without the code.
    expect(await readNight({ host: HOST, event: night.event, by: LEADER }, w.otherDevice())).toMatchObject({ ok: true, kept: { sig: kept.kept, entries: kept.entries } })
  })

  it('keeping again after more smokes arrived names a newer record that still lists the earlier ones', async () => {
    const w = await world()
    const night = await w.announce()
    const opened = await open(w, night.event)
    w.rows[opened.room.pool] = [row('1', 'a', '1')]
    const first = await keepNight({ host: HOST, event: night.event }, w.deps)
    w.rows[opened.room.pool] = [row('2', 'b', '2')]
    const second = await keepNight({ host: HOST, event: night.event }, w.deps)
    expect(first.ok && second.ok && second.kept !== first.kept).toBe(true)
    expect(second).toMatchObject({ entries: [hexOf('1'), hexOf('2')] })
    expect(w.roots[nightKeptIndexKey(night.event)]).toBe(second.ok ? second.kept : '')
    // The same night kept twice with nothing new is the same record.
    const third = await keepNight({ host: HOST, event: night.event }, w.deps)
    expect(third.ok && second.ok && third.kept).toBe(second.ok && second.kept)
  })

  it('keeps the record though not every smoke came home, and says what did not come', async () => {
    const w = await world()
    const night = await w.announce()
    const opened = await open(w, night.event)
    w.rows[opened.room.pool] = [row('1', 'a', '1'), row('2', 'b', '2')]
    w.bringSays({ brought: 1, reason: 'One entry names a cigar this hive could not read.' })
    const kept = await keepNight({ host: HOST, event: night.event }, w.deps)
    expect(kept).toMatchObject({ ok: true, brought: 1, entries: [hexOf('1'), hexOf('2')], unbrought: 'One entry names a cigar this hive could not read.' })
    expect(kept.ok && kept.said).toBe(say('journal.night.kept.partly', { title: NIGHT.title, count: 2, reason: 'One entry names a cigar this hive could not read.' }))
    // With no entry form loaded the smokes stay in the room; the record is kept all the same.
    const bare = await keepNight({ host: HOST, event: night.event }, { ...w.deps, forms: () => [] })
    expect(bare).toMatchObject({ ok: true, brought: 0, unbrought: say('journal.night.kept.no-form') })
  })

  it('needs the room and its code, and a visitor keeps nothing', async () => {
    const w = await world()
    const night = await w.announce()
    const none = await keepNight({ host: HOST, event: night.event }, w.deps)
    expect(none).toEqual({ ok: false, refusal: 'no-room', reason: say('journal.night.refusal.no-room', { title: NIGHT.title, date: NIGHT.date, host: HOST }) })
    await open(w, night.event)
    expect(await keepNight({ host: HOST, event: night.event }, w.otherDevice()))
      .toEqual({ ok: false, refusal: 'no-code', reason: say('journal.night.refusal.no-code', { title: NIGHT.title }) })
    expect(await keepNight({ host: HOST, event: night.event }, { ...w.deps, readonly: () => true })).toMatchObject({ ok: false, refusal: 'visitor' })
    expect(w.roots[nightKeptIndexKey(night.event)]).toBeUndefined()
    // A night nobody posted to is kept as an empty one, and nothing is asked of the form.
    const kept = await keepNight({ host: HOST, event: night.event }, w.deps)
    expect(kept).toMatchObject({ ok: true, entries: [], brought: 0 })
    expect(w.brought).toEqual([])
  })

  it('a device that holds the code and could not read the room says that, never that another device is needed', async () => {
    const w = await world()
    const night = await w.announce()
    const opened = await open(w, night.event)
    w.rows[opened.room.pool] = [row('1', 'a', '1')]
    const silent: EntryPoolRead = { reached: false, state: null, rows: [], over: false, offset: 0, hidden: { named: null, list: null }, said: '' }
    // The host did not answer: try again, on this device, with the line to say.
    const unreached = await keepNight({ host: HOST, event: night.event }, { ...w.deps, readPool: async () => silent })
    expect(unreached).toEqual({ ok: false, refusal: 'unread', reason: say('journal.night.refusal.room-unread', { title: NIGHT.title, date: NIGHT.date, host: HOST }) })
    expect(!unreached.ok && unreached.reason).toContain(`journal night keep ${NIGHT.date} on ${HOST}`)
    // It answered and said nothing of the pool: the same.
    expect(await keepNight({ host: HOST, event: night.event }, { ...w.deps, readPool: async () => ({ ...silent, reached: true }) })).toMatchObject({ ok: false, refusal: 'unread' })
    // The reader threw: the same.
    expect(await keepNight({ host: HOST, event: night.event }, { ...w.deps, readPool: async () => { throw new Error('offline') } })).toMatchObject({ ok: false, refusal: 'unread' })
    // Thirty days past its end the host has let it go.
    expect(await keepNight({ host: HOST, event: night.event }, { ...w.deps, readPool: async () => ({ ...silent, reached: true, state: 'expired' }) }))
      .toEqual({ ok: false, refusal: 'expired', reason: say('journal.night.refusal.expired', { title: NIGHT.title }) })
    // Only a device without the code is sent to the one that has it.
    expect(await keepNight({ host: HOST, event: night.event }, w.otherDevice())).toMatchObject({ ok: false, refusal: 'no-code' })
    expect(w.roots[nightKeptIndexKey(night.event)], 'none of them kept anything').toBeUndefined()
    expect(w.brought).toEqual([])
    expect(NIGHT_REFUSALS).toContain('expired')
  })
})

describe('where each call is aimed', () => {
  // The index is kept on HOST; the night's door, where its room opens and people join, is DOOR, and PAGE is a page
  // there. On loopback (the fixture hosts) they are one origin, so only this file tells them apart.
  it('the host for the index and the records, the page for the room\'s own bytes, the door for who is coming', async () => {
    const w = await world()
    const night = await w.announce()
    expect(w.aimed).toEqual({
      index: [HOST], publish: [HOST], atom: [[HOST, night.event]], changeRoots: [HOST],
      listing: [], readPool: [], page: [], calendar: [],
    })

    w.forget()
    const opened = await open(w, night.event)
    expect(new Set(w.aimed.index), 'every index read').toEqual(new Set([HOST]))
    expect(w.aimed.changeRoots, 'the pool\'s own write and the night\'s').toEqual([HOST, HOST])
    expect(w.aimed.publish, 'the room\'s record and its form').toEqual([HOST])
    // The record and the form are read back where a phone will read them: on the page, never on the host.
    expect(w.aimed.atom).toEqual([[PAGE, opened.room.record], [PAGE, w.template.sig]])
    expect(w.aimed.page).toEqual([PAGE])
    expect(new Set(w.aimed.listing), 'the host is asked whether the pool is open at the page').toEqual(new Set([PAGE]))

    w.rows[opened.room.pool] = [row('1', 'a', '1')]
    w.forget()
    const kept = await keepNight({ host: HOST, event: night.event }, w.deps)
    expect(kept.ok, JSON.stringify(kept)).toBe(true)
    if (!kept.ok) return
    expect(w.aimed.readPool, 'the room is read at its page').toEqual([PAGE])
    expect(w.aimed.publish, 'the kept record goes to the host').toEqual([HOST])
    expect(w.aimed.changeRoots).toEqual([HOST])
    expect(new Set(w.aimed.index)).toEqual(new Set([HOST]))
    expect(w.aimed.atom, 'this device holds every record it made: none is asked of a host').toEqual([])

    // Another of the leader's devices holds none of them: each is asked of the host the index is on.
    w.forget()
    w.asked.rsvps.length = 0
    expect(await readNight({ host: HOST, event: night.event }, w.otherDevice())).toMatchObject({ ok: true, kept: { sig: kept.kept } })
    expect(w.aimed.index).toEqual([HOST])
    expect(w.aimed.atom).toEqual([[HOST, night.event], [HOST, opened.room.record], [HOST, kept.kept]])
    expect(w.asked.rsvps, 'who is coming is asked of the night\'s door').toEqual([`${DOOR} ${night.event}`])
    expect(w.aimed.readPool, 'no code, so the room is not asked for').toEqual([])
    expect([w.aimed.publish, w.aimed.changeRoots]).toEqual([[], []])
  })

  it('a guest with the code asks the page and its own host for everything, and writes nothing', async () => {
    const w = await world()
    const night = await w.announce()
    const opened = await open(w, night.event)
    w.rows[opened.room.pool] = [row('1', 'a', '1')]
    const kept = await keepNight({ host: HOST, event: night.event }, w.deps)
    expect(kept.ok).toBe(true)
    if (!kept.ok) return
    w.forget()
    w.asked.rsvps.length = 0
    const read = await readNightByCode(opened.link, { ...w.otherDevice(), publisherKey: async () => '' })
    expect(read).toMatchObject({ ok: true, host: DOOR, room: { read: true }, kept: { sig: kept.kept } })
    // The opening record from the page the code opens, then the leader's index and every record from that page's host.
    expect(w.aimed.atom).toEqual([[PAGE, opened.room.record], [DOOR, night.event], [DOOR, opened.room.record], [DOOR, kept.kept]])
    expect(w.aimed.atom.map(([at]) => bare(at)), 'never the host the leader named: a guest was not told it').toEqual([DOOR, DOOR, DOOR, DOOR])
    expect(w.aimed.index).toEqual([DOOR])
    expect(w.aimed.readPool).toEqual([PAGE])
    expect(w.asked.rsvps).toEqual([`${DOOR} ${night.event}`])
    expect([w.aimed.publish, w.aimed.changeRoots, w.aimed.calendar]).toEqual([[], [], []])
  })
})

describe('saying you are coming', () => {
  it('is one claim through the calendar\'s own bee, to the night\'s door', async () => {
    const w = await world()
    const night = await w.announce()
    const joined = await joinNight({ event: night.event, door: night.door, title: NIGHT.title, name: ' Dee ' }, w.deps)
    expect(joined).toEqual({ ok: true, event: night.event, going: 'yes', member: hexOf('3'), said: say('journal.night.joined', { name: 'Dee', title: NIGHT.title }) })
    expect(w.asked.joins).toEqual([{ event: night.event, host: DOOR, name: 'Dee', going: 'yes' }])
    expect(await joinNight({ event: night.event, door: night.door, title: NIGHT.title, name: 'Dee', going: 'here' }, w.deps))
      .toMatchObject({ ok: true, going: 'here', said: say('journal.night.arrived', { name: 'Dee', title: NIGHT.title }) })
    expect(await joinNight({ event: night.event, door: night.door, title: NIGHT.title, name: 'Dee', going: 'no' }, w.deps))
      .toMatchObject({ ok: true, going: 'no', said: say('journal.night.declined', { name: 'Dee', title: NIGHT.title }) })
    // A visitor page may: it is the one write a stranger makes there.
    expect(await joinNight({ event: night.event, door: night.door, name: 'Guest' }, { ...w.deps, readonly: () => true })).toMatchObject({ ok: true })
  })

  it('refuses a claim with no name, and carries the door\'s own answer when it does not take one', async () => {
    const w = await world()
    const night = await w.announce()
    expect(await joinNight({ event: night.event, door: night.door, name: ' ' }, w.deps)).toMatchObject({ ok: false, refusal: 'name' })
    expect(await joinNight({ event: night.event, door: night.door, name: 'x'.repeat(49) }, w.deps)).toMatchObject({ ok: false, refusal: 'name' })
    expect(await joinNight({ event: 'friday', door: night.door, name: 'Dee' }, w.deps)).toMatchObject({ ok: false, refusal: 'unknown' })
    expect(w.asked.joins).toEqual([])
    w.joinSays({ ok: false, event: night.event, reason: 'no such pool here' })
    expect(await joinNight({ event: night.event, door: night.door, name: 'Dee' }, w.deps))
      .toEqual({ ok: false, refusal: 'join', reason: say('journal.night.refusal.join', { door: DOOR, said: 'no such pool here' }) })
  })
})
