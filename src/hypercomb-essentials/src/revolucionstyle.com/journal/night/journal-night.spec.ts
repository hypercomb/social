// @vitest-environment node
//
// revolucionstyle.com/journal/night/journal-night.spec.ts
//
// A LOUNGE NIGHT'S RULES (W3-08): what an index says of a night, the meeting a
// night is, when its room ends, the kept record, what gathers under it, and
// the line. Pure: no host, no IoC. The flows against a fake host are in
// journal-night-flows.spec.ts, and a night with three posters on the real
// fixture hosts is in journal-night.hosts.integration.spec.ts.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { eventText, parseEvent, type EventRecord, type Rsvp } from '../../../calendar/event.js'
import { ENTRY_LIMITS, entryIndexKeys, latestEntryUntil } from '../../../pools/open-entries.js'
import type { RoomPost } from '../post/journal-post-entry.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../words/assemble-words.mjs'
import {
  NIGHT_ACTS,
  NIGHT_KEPT_KEY,
  NIGHT_LIMITS,
  fitsMeeting,
  gatherNight,
  makeNightKept,
  meetingIndexKeys,
  nightCards,
  nightDoor,
  nightIndexKey,
  nightKeptBytes,
  nightKeptIndexKey,
  nightMeeting,
  nightRoomUntil,
  nightSpan,
  nightWhenWords,
  nightWord,
  nightsOfRoots,
  parseNightKept,
  parseNightLine,
  pickNight,
  type SecondsOf,
} from './journal-night.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words
const EN = FRAGMENT['en'] as Record<string, string>

const enc = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
/** A signature made of one letter: a name, never a real hash. */
const sig = (letter: string): string => letter.repeat(64)

/** A clock that reads a day and a time as UTC, so the spec says the same on any machine. */
const utc: SecondsOf = (date, time) => Math.floor(Date.parse(`${date}T${time.padStart(5, '0')}:00Z`) / 1000)

const NIGHT = { title: 'Friday at the lounge', date: '2027-01-15', time: '19:30', ends: '23:00', where: 'Casa de Humo, back room', series: 'cigar-journal', door: 'cigar-journal.lounge.example' }
const recordOf = (fields: Partial<EventRecord> = {}): EventRecord =>
  parseEvent(eventText({ title: NIGHT.title, date: NIGHT.date, time: NIGHT.time, ends: NIGHT.ends, where: NIGHT.where, series: NIGHT.series, host: NIGHT.door, at: 1, ...fields }))!

describe('the night\'s words', () => {
  it('are journal keys in all fourteen locales, each with the English placeholders', () => {
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(FRAGMENT, locales)).toEqual([])
    expect(Object.keys(EN).every(key => key.startsWith('journal.night.'))).toBe(true)
  })

  it('every key the code says is in the fragment, and every key in the fragment is said', () => {
    const sources = readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts') && name !== 'index.ts')
    expect(sources.sort()).toEqual(['journal-night-flows.ts', 'journal-night.drone.ts', 'journal-night.ts'])
    const said = new Set<string>()
    for (const name of sources) {
      for (const match of readFileSync(join(here, name), 'utf8').matchAll(/'(journal\.night\.[a-z0-9.-]+)'/g)) said.add(match[1]!)
    }
    // The index keys are spelled with a colon, never a dot: no word is mistaken for one.
    expect([...said].filter(key => !(key in EN)), 'said and not in the fragment').toEqual([])
    expect(Object.keys(EN).filter(key => !said.has(key)), 'in the fragment and never said').toEqual([])
  })

  it('no sentence, in any locale, tells a person to type a line the command line cannot carry to the bee', () => {
    // journal-night.drone.ts: `journal night ...` does not reach the bee until the line is wired
    // (a merge condition for the first surface that asks `journal:night`). Until then every
    // sentence says what to do as a surface does it.
    const taught = Object.entries(FRAGMENT).flatMap(([locale, words]) =>
      Object.entries(words as Record<string, string>)
        .filter(([, text]) => /journal night|\bon example\.com|\bon <|\bopen\|/.test(text))
        .map(([key]) => `${locale} ${key}`))
    expect(taught).toEqual([])
  })

  it('a word is its English with its params filled when no language service is loaded', () => {
    expect(nightWord('journal.night.joined', { name: 'Ana', title: 'Friday' })).toBe('Ana is coming to “Friday”.')
    expect(nightWord('journal.night.type')).toBe('Lounge night')
  })
})

describe('what an index says of a night', () => {
  const E = sig('e'), E2 = sig('f'), O = sig('a'), O2 = sig('b'), H = sig('c'), H2 = sig('d'), K = sig('9')

  it('names a night by one key: the meeting itself while announced, the room\'s opening record once open', () => {
    expect(nightIndexKey(E)).toBe(`journal:night:${E}`)
    expect(nightKeptIndexKey(E)).toBe(`journal:night-kept:${E}`)
    expect(meetingIndexKeys(E)).toEqual({ listed: `event:${E}`, list: `rsvp:${E}` })
    const announced = nightsOfRoots({ [`event:${E}`]: E, [`rsvp:${E}`]: E, [nightIndexKey(E)]: E })
    expect(announced).toEqual([{ event: E, listed: true, list: true, room: null, kept: null }])
  })

  it('places the room through the pool key that names the same opening record; closed wins; a recycled room is gone', () => {
    const keys = entryIndexKeys(H)
    const open = nightsOfRoots({ [nightIndexKey(E)]: O, [keys.open]: O, [`rsvp:${E}`]: E })
    expect(open).toEqual([{ event: E, listed: false, list: true, room: { record: O, pool: H, state: 'open' }, kept: null }])
    const closed = nightsOfRoots({ [keys.open]: O, [keys.closed]: O, [nightIndexKey(E)]: O })
    expect(closed[0]!.room).toEqual({ record: O, pool: H, state: 'closed' })
    const hidden = nightsOfRoots({ [keys.hidden]: O, [nightIndexKey(E)]: O })
    expect(hidden[0]!.room, 'a hidden key places nothing').toEqual({ record: O, pool: '', state: 'gone' })
    const gone = nightsOfRoots({ [nightIndexKey(E)]: O, [nightKeptIndexKey(E)]: K })
    expect(gone).toEqual([{ event: E, listed: false, list: false, room: { record: O, pool: '', state: 'gone' }, kept: K }])
  })

  it('reads several nights in plain order, each with its own room, and nothing from a key that is not one', () => {
    const roots = {
      [nightIndexKey(E2)]: O2, [entryIndexKeys(H2).open]: O2,
      [nightIndexKey(E)]: O, [entryIndexKeys(H).open]: O,
      'journal:night:short': E, [`journal:night:${E}x`]: E, [nightIndexKey(sig('1'))]: 'not a signature',
      [`event:${E}`]: E2, 'pool:journal:entry': sig('7'), profile: sig('8'),
    }
    const nights = nightsOfRoots(roots)
    expect(nights.map(night => [night.event, night.room?.pool, night.listed])).toEqual([[E, H, false], [E2, H2, false]])
    expect(nightsOfRoots(null)).toEqual([])
    expect(nightsOfRoots({})).toEqual([])
  })
})

describe('the meeting a night is', () => {
  it('is the calendar\'s own record: the fields its text is spelled from', () => {
    const made = nightMeeting({ ...NIGHT, title: '  Friday   at the lounge ', time: '7:05', ends: '23:00', type: 'Lounge night' })
    expect(made).toEqual({ ok: true, fields: { title: 'Friday at the lounge', type: 'Lounge night', date: NIGHT.date, time: '07:05', ends: '23:00', where: NIGHT.where, series: NIGHT.series, host: NIGHT.door } })
    if (!made.ok) return
    const text = eventText({ ...made.fields, at: 5 })
    expect(fitsMeeting(text)).toBe(true)
    expect(parseEvent(text)).toMatchObject({ kind: 'event', title: 'Friday at the lounge', type: 'Lounge night', time: '07:05', host: NIGHT.door, series: NIGHT.series })
  })

  it('carries the night it corrects, and a whole day needs no hours', () => {
    const made = nightMeeting({ title: 'Open day', date: '2027-02-28', where: 'The lounge', series: 'Cigar-Journal', door: 'https://Lounge.Example/', replaces: sig('E').toUpperCase() })
    expect(made).toEqual({ ok: true, fields: { title: 'Open day', date: '2027-02-28', where: 'The lounge', series: 'cigar-journal', host: 'lounge.example', replaces: sig('e') } })
  })

  it('refuses what does not read, by what is wrong', () => {
    const refusal = (ask: Partial<typeof NIGHT>) => {
      const made = nightMeeting({ ...NIGHT, ...ask })
      return made.ok ? 'ok' : made.refusal
    }
    expect(refusal({ title: '' })).toBe('title')
    expect(refusal({ title: 'x'.repeat(NIGHT_LIMITS.title + 1) })).toBe('title')
    expect(refusal({ date: '2027-02-30' })).toBe('date')
    expect(refusal({ date: '15-01-2027' })).toBe('date')
    expect(refusal({ time: '25:00' })).toBe('time')
    expect(refusal({ time: '', ends: '23:00' }), 'an end needs a start').toBe('time')
    expect(refusal({ ends: 'late' })).toBe('time')
    expect(refusal({ where: '' })).toBe('where')
    expect(refusal({ where: 'y'.repeat(NIGHT_LIMITS.where + 1) })).toBe('where')
    expect(refusal({ series: '' })).toBe('series')
    expect(refusal({ series: 'two words' })).toBe('series')
    expect(refusal({ door: '' })).toBe('door')
  })

  it('places the door as the event word does: the tile\'s own address on the host; a machine on loopback is its own door', () => {
    expect(nightDoor('cigar-journal', 'lounge.example')).toBe('cigar-journal.lounge.example')
    expect(nightDoor('cigar-journal', 'cigar-journal.lounge.example')).toBe('cigar-journal.lounge.example')
    expect(nightDoor('Cigar-Journal', 'https://lounge.example/')).toBe('cigar-journal.lounge.example')
    expect(nightDoor('cigar-journal', 'localhost:4692')).toBe('localhost:4692')
    expect(nightDoor('cigar-journal', '127.0.0.1:4492')).toBe('127.0.0.1:4492')
    expect(nightDoor('', 'lounge.example')).toBe('lounge.example')
  })
})

describe('when a night is, and how long its room stays open', () => {
  const start = utc('2027-01-15', '19:30')

  it('runs from its start to its end; past midnight when the end is not later; six hours when no end is said; the whole day with no hours', () => {
    expect(nightSpan({ date: '2027-01-15', time: '19:30', ends: '23:00' }, utc)).toEqual({ start, end: utc('2027-01-15', '23:00') })
    expect(nightSpan({ date: '2027-01-15', time: '19:30', ends: '01:30' }, utc)).toEqual({ start, end: utc('2027-01-16', '01:30') })
    expect(nightSpan({ date: '2027-01-15', time: '19:30' }, utc)).toEqual({ start, end: start + NIGHT_LIMITS.hoursOpen * 3600 })
    expect(nightSpan({ date: '2027-01-15' }, utc)).toEqual({ start: utc('2027-01-15', '00:00'), end: utc('2027-01-16', '00:00') })
  })

  it('the room ends the morning after, opens for no night already past, and not yet for one further off than a pool lasts', () => {
    const span = nightSpan({ date: '2027-01-15', time: '19:30', ends: '23:00' }, utc)
    const until = span.end + NIGHT_LIMITS.graceSeconds
    expect(nightRoomUntil(span, start - 3600)).toEqual({ ok: true, until })
    expect(nightRoomUntil(span, until - 1), 'the morning after still opens it').toEqual({ ok: true, until })
    expect(nightRoomUntil(span, until)).toEqual({ ok: false, refusal: 'over' })
    const far = start - 40 * 86_400
    expect(until > latestEntryUntil(far)).toBe(true)
    const early = nightRoomUntil(span, far)
    expect(early).toEqual({ ok: false, refusal: 'early', from: until - (ENTRY_LIMITS.untilMaxSeconds - ENTRY_LIMITS.clockMarginSeconds) })
    // From the moment it names, the room opens, and its end is inside what a pool may run.
    if (!early.ok && early.refusal === 'early') {
      expect(nightRoomUntil(span, early.from)).toEqual({ ok: true, until })
      expect(until <= latestEntryUntil(early.from)).toBe(true)
    }
    expect(nightRoomUntil({ start: NaN, end: NaN }, start)).toEqual({ ok: false, refusal: 'when' })
  })

  it('says a night\'s day and hours, and falls back to the record\'s own spelling', () => {
    expect(nightWhenWords({ date: '2027-01-15', time: '19:30', ends: '23:00' }, 'en-US')).toBe('Fri, Jan 15 19:30-23:00')
    expect(nightWhenWords({ date: '2027-01-15' }, 'en-US')).toBe('Fri, Jan 15')
    expect(nightWhenWords({ date: 'someday', time: '19:30' })).toBe('someday 19:30')
  })
})

describe('the kept record', () => {
  const E = sig('e'), O = sig('a')

  it('lists the entries the room held, each once, in plain order, and reads back by its signature', async () => {
    const made = await makeNightKept({ event: E, room: O, entries: [sig('3'), sig('1'), sig('3'), sig('2').toUpperCase()] })
    expect(made.ok).toBe(true)
    if (!made.ok) return
    expect(made.kept).toEqual({ event: E, room: O, entries: [sig('1'), sig('2'), sig('3')] })
    expect(made.sig).toBe(await sha(made.bytes))
    expect(JSON.parse(new TextDecoder().decode(made.bytes))).toEqual({ [NIGHT_KEPT_KEY]: 1, event: E, room: O, entries: [sig('1'), sig('2'), sig('3')] })
    expect(await parseNightKept(made.bytes, made.sig)).toMatchObject({ ok: true, sig: made.sig, kept: made.kept })
    // The same night kept again with the same entries is the same record.
    const again = await makeNightKept({ event: E, room: O, entries: [sig('2'), sig('3'), sig('1')] })
    expect(again.ok && again.sig).toBe(made.sig)
    // A night nobody posted to is kept all the same.
    expect(await makeNightKept({ event: E, room: O, entries: [] })).toMatchObject({ ok: true, kept: { entries: [] } })
  })

  it('refuses anything that is not exactly a kept record', async () => {
    const refusal = async (doc: unknown, expected?: string): Promise<string> => {
      const read = await parseNightKept(typeof doc === 'string' ? enc.encode(doc) : enc.encode(JSON.stringify(doc)), expected)
      return read.ok ? 'ok' : read.refusal
    }
    const good = { [NIGHT_KEPT_KEY]: 1, event: E, room: O, entries: [sig('1'), sig('2')] }
    expect(await refusal(good)).toBe('ok')
    expect(await refusal(good, sig('0'))).toBe('signature')
    expect(await refusal('not json')).toBe('json')
    expect(await refusal([good])).toBe('json')
    expect(await refusal({ ...good, [NIGHT_KEPT_KEY]: 2 })).toBe('version')
    expect(await refusal({ ...good, extra: true })).toBe('field')
    expect(await refusal({ ...good, event: 'E' })).toBe('signature-field')
    expect(await refusal({ ...good, room: sig('A') })).toBe('signature-field')
    expect(await refusal({ ...good, entries: 'none' })).toBe('field')
    expect(await refusal({ ...good, entries: [sig('1'), 'x'] })).toBe('signature-field')
    expect(await refusal({ ...good, entries: [sig('2'), sig('1')] })).toBe('order')
    expect(await refusal({ ...good, entries: [sig('1'), sig('1')] })).toBe('order')
    expect(await refusal({ event: E, [NIGHT_KEPT_KEY]: 1, room: O, entries: [] }), 'the names in another order are another spelling').toBe('spelling')
    expect(await refusal(JSON.stringify(good, null, 1))).toBe('spelling')
    const many = Array.from({ length: NIGHT_LIMITS.entries + 1 }, (_, at) => at.toString(16).padStart(64, '0'))
    expect(await refusal({ ...good, entries: many })).toBe('count')
    expect((await parseNightKept(new Uint8Array(NIGHT_LIMITS.keptBytes + 1))).ok).toBe(false)
    expect((await parseNightKept('text' as unknown as Uint8Array)).ok).toBe(false)
    // A full night fits the bound.
    const full = await makeNightKept({ event: E, room: O, entries: many.slice(0, NIGHT_LIMITS.entries) })
    expect(full.ok && full.bytes.byteLength <= NIGHT_LIMITS.keptBytes).toBe(true)
    expect(nightKeptBytes({ event: E, room: O, entries: [] }).byteLength).toBeLessThan(200)
  })
})

describe('what gathers under a night', () => {
  const PADRON = { brand: 'padron', line: '1964-anniversary', vitola: 'torpedo' }
  const post = (member: string, signer: string, at: number, entry: string, cigarSig?: string): RoomPost => ({
    member: sig(member), signer: sig(signer), label: `poster ${signer}`, title: `smoke ${member}`, at, sig: sig(entry),
    ...(cigarSig ? { cigar: PADRON as RoomPost['cigar'], cigarSig: sig(cigarSig) } : {}), aspects: {}, ratings: {},
  })
  const claim = (signer: string, going: Rsvp['going'], at: number): Rsvp =>
    ({ name: sig(signer), signer: sig(signer), event: sig('e'), who: `guest ${signer}`, going, at })

  it('holds who is coming, who is here, and the room\'s smokes joined by cigar, the most people first', () => {
    const gathered = gatherNight({
      event: sig('e'), record: recordOf(),
      rsvps: [claim('1', 'yes', 10), claim('2', 'here', 20), claim('3', 'no', 30)],
      posts: [post('1', 'a', 100, '1', 'c'), post('2', 'b', 300, '2', 'c'), post('3', 'a', 200, '3', 'd'), post('4', 'c', 50, '4'), post('5', 'b', 400, '5', 'c')],
      unread: 2,
    })
    expect(gathered.coming.map(one => one.who)).toEqual(['guest 1', 'guest 2'])
    expect(gathered.here.map(one => one.who)).toEqual(['guest 2'])
    expect(gathered.posts.map(one => one.at), 'newest first').toEqual([400, 300, 200, 100, 50])
    expect(gathered.posters, 'three keys posted').toBe(3)
    expect(gathered.entries).toEqual([sig('1'), sig('2'), sig('3'), sig('4'), sig('5')])
    expect(gathered.unread).toBe(2)
    expect(gathered.cigars.map(group => [group.cigar, group.posts.length, group.posters])).toEqual([[sig('c'), 3, 2], [sig('d'), 1, 1], ['', 1, 1]])
    expect(gathered.cigars[0]!.said, 'the cigar as it was written').toBe('padron 1964 anniversary torpedo')
    expect(gathered.cigars[2]!.said).toBe('')
  })

  it('a night nobody has posted to yet still gathers, and the same entry posted twice is held once', () => {
    const empty = gatherNight({ event: sig('e'), record: recordOf() })
    expect(empty).toMatchObject({ coming: [], here: [], posts: [], posters: 0, entries: [], cigars: [], unread: 0 })
    const twice = gatherNight({ event: sig('e'), record: recordOf(), posts: [post('1', 'a', 1, '7'), post('2', 'a', 2, '7')] })
    expect(twice.entries).toEqual([sig('7')])
    expect(twice.posts).toHaveLength(2)
  })

  it('joins a wall\'s cards to the night by the entry\'s own signature, never by a clock', () => {
    const cards = [{ journal: sig('1'), name: 'one' }, { journal: sig('8'), name: 'another night' }, { journal: sig('3'), name: 'three' }]
    expect(nightCards(cards, [sig('3'), sig('1')]).map(card => card.name)).toEqual(['one', 'three'])
    expect(nightCards(cards, [])).toEqual([])
  })

  it('picks a night by its signature or its day, that journal\'s night first', () => {
    const nights = [
      { event: sig('1'), record: recordOf({ series: 'other-journal' }) },
      { event: sig('2'), record: recordOf() },
      { event: sig('3'), record: recordOf({ date: '2027-01-22' }) },
    ]
    expect(pickNight(nights, sig('3'))?.event).toBe(sig('3'))
    expect(pickNight(nights, sig('3').toUpperCase())?.event).toBe(sig('3'))
    expect(pickNight(nights, '2027-01-15')?.event, 'the first of that day').toBe(sig('1'))
    expect(pickNight(nights, '2027-01-15', 'cigar-journal')?.event).toBe(sig('2'))
    expect(pickNight(nights, '2027-01-22', 'cigar-journal')?.event).toBe(sig('3'))
    expect(pickNight(nights, '2027-03-01')).toBeNull()
    expect(pickNight(nights, sig('9'))).toBeNull()
    expect(pickNight(nights, 'friday')).toBeNull()
  })
})

describe('a night said on the line', () => {
  it('a line that begins with a day announces, in the calendar\'s own grammar', () => {
    expect(parseNightLine('2027-01-15 19:30-23:00 at Casa de Humo, back room: Friday at the lounge on lounge.example')).toMatchObject({
      act: 'announce', date: '2027-01-15', time: '19:30', ends: '23:00', where: 'Casa de Humo, back room', title: 'Friday at the lounge', type: '', host: 'lounge.example', replaces: '',
    })
    expect(parseNightLine('2027-01-15 at the lounge on https://Lounge.Example/')).toMatchObject({ act: 'announce', time: '', ends: '', where: 'the lounge', title: '', host: 'lounge.example' })
    expect(parseNightLine('2027-01-15 7:30 at the lounge: Friday | Tasting on lounge.example')).toMatchObject({ act: 'announce', time: '07:30', title: 'Friday', type: 'Tasting' })
    expect(parseNightLine(`2027-01-22 20:00 at the lounge replaces ${sig('E').toUpperCase()} on lounge.example`)).toMatchObject({ act: 'announce', date: '2027-01-22', where: 'the lounge', replaces: sig('e') })
    // The line reads the same meeting the calendar's own record takes.
    const line = parseNightLine('2027-01-15 7:30-23:00 at the lounge: Friday on lounge.example')
    const made = nightMeeting({ title: line.title, date: line.date, time: line.time, ends: line.ends, where: line.where, series: 'cigar-journal', door: nightDoor('cigar-journal', line.host) })
    expect(made).toMatchObject({ ok: true, fields: { time: '07:30', ends: '23:00', host: 'cigar-journal.lounge.example' } })
  })

  it('reads each act, the night it is about, who is coming, and the host', () => {
    expect(parseNightLine('open 2027-01-15 on lounge.example')).toMatchObject({ act: 'open', ref: '2027-01-15', host: 'lounge.example', letGo: false })
    expect(parseNightLine('replace 2027-01-15 on lounge.example')).toMatchObject({ act: 'open', ref: '2027-01-15', letGo: true })
    expect(parseNightLine(`code ${sig('E')} on lounge.example`)).toMatchObject({ act: 'code', ref: sig('e') })
    expect(parseNightLine('close 2027-01-15 on lounge.example')).toMatchObject({ act: 'close', ref: '2027-01-15' })
    expect(parseNightLine('keep 2027-01-15 on lounge.example')).toMatchObject({ act: 'keep', ref: '2027-01-15' })
    expect(parseNightLine('coming 2027-01-15 as Dee Dee on lounge.example')).toMatchObject({ act: 'coming', ref: '2027-01-15', who: 'Dee Dee', host: 'lounge.example' })
    expect(parseNightLine('arrived 2027-01-15 as Dee on lounge.example')).toMatchObject({ act: 'arrived', who: 'Dee' })
    expect(parseNightLine('LIST on lounge.example')).toMatchObject({ act: 'list', host: 'lounge.example' })
    expect(parseNightLine('2027-01-15 on lounge.example')).toMatchObject({ act: 'read', ref: '2027-01-15' })
    expect(parseNightLine(`${sig('e')} on lounge.example`)).toMatchObject({ act: 'read', ref: sig('e') })
  })

  it('has no default host, and a line that says nothing is no act', () => {
    expect(parseNightLine('list')).toMatchObject({ act: 'list', host: '' })
    expect(parseNightLine('')).toMatchObject({ act: '', host: '' })
    expect(parseNightLine('on lounge.example')).toMatchObject({ act: '', host: 'lounge.example' })
    expect(parseNightLine('tonight at the lounge on lounge.example')).toMatchObject({ act: '' })
    expect(parseNightLine(undefined as unknown as string)).toMatchObject({ act: '' })
    // Every act a line can say is one the bee answers.
    for (const act of ['open', 'code', 'close', 'keep', 'coming', 'arrived', 'list']) expect(NIGHT_ACTS).toContain(parseNightLine(`${act} x on h.example`).act)
  })
})
