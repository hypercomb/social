// revolucionstyle.com/journal/night/journal-night-line.spec.ts
//
// THE COPY, HELD TO ITS SOURCE (W3-08). journal-night.ts `parseNightLine`
// reads a meeting the way calendar/event.queen.ts `parseEventArgs` does, from a
// copy of its pattern, its host reading, its `replaces <sig>` and its `|` cut:
// the queen's file registers a queen when it is loaded, so the night cannot
// import it. This spec loads the queen the way calendar/event.spec.ts does and
// asks both readers the same lines. Once the calendar moves its reader to a
// file that registers nothing, the night imports it and this spec goes.

import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../sharing/hive-pointer.js', () => ({
  fetchHiveIndex: async () => ({ ok: false, reason: 'http', status: 404 }),
  setHiveRoot: async () => ({ ok: true }),
  nip98Header: async () => null,
}))

;(globalThis as unknown as { window: unknown }).window ??= globalThis
;(window as unknown as { ioc: unknown }).ioc ??= { register: () => void 0, get: () => undefined }

const { parseEventArgs } = await import('../../../calendar/event.queen.js')
const { parseNightLine } = await import('./journal-night.js')

const SIG = 'AB'.repeat(32)

/** Meetings as a leader says them: every shape the calendar's grammar takes. */
const ANNOUNCED: readonly string[] = [
  '2027-01-15 19:30-23:00 at Casa de Humo, back room: Friday at the lounge on lounge.example',
  '2027-01-15 at the lounge on https://Lounge.Example/',
  '2027-01-15 7:30 at the lounge: Friday | Tasting on lounge.example',
  '2027-01-15 7:30-23:00 at the lounge: Friday on lounge.example',
  '2027-01-15 9:15 \u2013 11:00 at the cafe @lounge.example',
  '2027-01-15 at Yaletown Galleria | Networking on lounge.example',
  '2027-01-15 at Yaletown Galleria : Hypercomb Night | Beginners on lounge.example',
  `2027-01-22 20:00 at the lounge replaces ${SIG} on lounge.example`,
  `2027-01-22 replaces ${SIG} 20:00 at the lounge on lounge.example`,
  '2027-01-22 20:00 at the lounge: a night with no host',
  '2027-01-22 25:99 at the lounge on lounge.example',
]

/** Lines that are no meeting to either reader. */
const NOT_A_MEETING: readonly string[] = [
  '',
  'on lounge.example',
  '2027-01-15 on lounge.example',
  'Friday at the lounge on lounge.example',
]

const meetingOf = (line: { date: string; time: string; ends: string; where: string; title: string; type: string; replaces: string; host: string }) => ({
  date: line.date, time: line.time, ends: line.ends, where: line.where, title: line.title, type: line.type, replaces: line.replaces, host: line.host,
})

describe('a night\'s line reads a meeting as the calendar\'s own `event` word reads it', () => {
  it.each(ANNOUNCED)('%s', said => {
    const event = parseEventArgs(said)
    const night = parseNightLine(said)
    expect(event.verb, 'the calendar reads a meeting').toBe('make')
    expect(night.act, 'the night reads an announcement').toBe('announce')
    expect(meetingOf(night)).toEqual(meetingOf(event))
  })

  it.each(NOT_A_MEETING)('neither reads a meeting from %j, and both read the same host', said => {
    const event = parseEventArgs(said)
    const night = parseNightLine(said)
    expect(event.verb === 'make').toBe(false)
    expect(night.act === 'announce').toBe(false)
    expect(night.host).toBe(event.host)
  })

  it('a night named by its day is read with the same host either way', () => {
    for (const said of ['open 2027-01-15 on lounge.example', 'coming 2027-01-15 as Dee @lounge.example', 'list on https://lounge.example/']) {
      const event = parseEventArgs(said)
      expect(parseNightLine(said).host, said).toBe(event.host)
    }
    expect(parseNightLine('coming 2027-01-15 as Dee Ray on lounge.example').who).toBe(parseEventArgs('join 2027-01-15 as Dee Ray on lounge.example').who)
  })
})
