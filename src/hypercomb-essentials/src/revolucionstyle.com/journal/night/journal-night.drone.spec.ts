// @vitest-environment node
//
// revolucionstyle.com/journal/night/journal-night.drone.spec.ts
//
// THE NIGHT'S ONE BEE (W3-08): it answers `journal:night`, each ask once, from
// a surface's structured ask or from the line's words, and says what the flow
// answered. The flows are handed in, so this file proves the bee's own part:
// which flow an ask reaches, with what, and what is said back. What the flows
// do is in journal-night-flows.spec.ts.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const registered = vi.hoisted(() => {
  const registered = new Map<string, unknown>()
  const g = globalThis as { window?: unknown; ioc?: unknown }
  g.window ??= globalThis
  g.ioc = {
    register: (key: string, value: unknown) => { registered.set(key, value) },
    get: () => undefined,
    whenReady: () => undefined,
    onRegister: () => () => undefined,
  }
  return registered
})

import { EffectBus } from '@hypercomb/core'
import { parseEvent, eventText } from '../../../calendar/event.js'
import { NIGHT_ACTS } from './journal-night.js'
import { JournalNightDrone, type NightAnswered, type NightAsked } from './journal-night.drone.js'
import type { JournalNightDeps } from './journal-night-flows.js'

type Flows = typeof import('./journal-night-flows.js')

const hexOf = (ch: string): string => ch.repeat(64)
const E = hexOf('e')
const HOST = 'lounge.example'
const DOOR = 'cigar-journal.lounge.example'
const RECORD = parseEvent(eventText({ title: 'Friday at the lounge', date: '2027-01-15', time: '19:30', where: 'the lounge', series: 'cigar-journal', host: DOOR, at: 1 }))!

/** Flows that record what they were asked and answer as told. */
const fakeFlows = () => {
  const calls: { flow: string; input: unknown; deps: unknown }[] = []
  const answers: Record<string, unknown> = {}
  const flow = (name: string, fallback: unknown) => async (input: unknown, deps: unknown) => {
    calls.push({ flow: name, input, deps })
    return answers[name] ?? fallback
  }
  const flows = {
    announceNight: flow('announceNight', { ok: true, event: E, record: RECORD, host: HOST, door: DOOR, already: false, said: 'announced' }),
    readNights: flow('readNights', { ok: true, host: HOST, by: hexOf('5'), nights: [], unread: 0 }),
    resolveNight: flow('resolveNight', { ok: true, host: HOST, event: E, record: RECORD }),
    openNightRoom: flow('openNightRoom', { ok: true, said: 'opened' }),
    showNightCode: flow('showNightCode', { ok: true, said: 'shown', link: 'https://x.example/#post=1', shown: true }),
    closeNightRoom: flow('closeNightRoom', { ok: true, said: 'closed' }),
    keepNight: flow('keepNight', { ok: true, said: 'kept' }),
    joinNight: flow('joinNight', { ok: true, said: 'joined' }),
    readNight: flow('readNight', { ok: true, said: 'gathered' }),
    readNightByCode: flow('readNightByCode', { ok: true, said: 'gathered by code' }),
  } as unknown as Flows
  return { flows, calls, answers }
}

const droneWith = (fake = fakeFlows()) => {
  const drone = new JournalNightDrone()
  const deps: JournalNightDeps = { host: () => HOST }
  drone.flows = async () => fake.flows
  drone.flowDeps = deps
  return { drone, deps, ...fake }
}

let at = 1_000
const fresh = (): number => (at += 1)

beforeEach(() => { EffectBus.clear() })

describe('the lounge night\'s bee', () => {
  it('registers itself, sleeps until a night is asked for, and declares what it hears and says', () => {
    const own = registered.get('@revolucionstyle.com/JournalNightDrone')
    expect(own).toBeInstanceOf(JournalNightDrone)
    // Core registers its own stores as it loads; of the journal's, this file registers the one bee and nothing else.
    expect([...registered.keys()].filter(key => !key.startsWith('@hypercomb.social/'))).toEqual(['@revolucionstyle.com/JournalNightDrone'])
    const drone = own as JournalNightDrone
    expect(drone.namespace).toBe('revolucionstyle.com')
    expect(drone.genotype).toBe('journal')
    expect(drone.wakesOn).toEqual(['journal:night'])
  })

  it('answers an ask said on the bus once, with the ask\'s own moment, and says the sentence in the activity log', async () => {
    const { calls } = droneWith()
    const answered: NightAnswered[] = []
    const logged: { message: string; icon: string }[] = []
    EffectBus.on<NightAnswered>('journal:night:answered', one => { answered.push(one) })
    EffectBus.on<{ message: string; icon: string }>('activity:log', one => { logged.push(one) })
    const ask: NightAsked = { at: fresh(), act: 'read', host: HOST, event: E }
    EffectBus.emit('journal:night', ask)
    await vi.waitFor(() => expect(answered).toHaveLength(1))
    expect(answered[0]).toMatchObject({ at: ask.at, act: 'read', ok: true, said: 'gathered' })
    expect(logged).toEqual([{ message: 'gathered', icon: 'local_fire_department' }])
    // The replay that would wake a later subscriber is the same ask: it is not answered twice.
    EffectBus.emit('journal:night', ask)
    EffectBus.emit('journal:night', { ...ask })
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(answered).toHaveLength(1)
    expect(calls.filter(call => call.flow === 'readNight')).toHaveLength(1)
    // An ask with no moment of its own is not an ask.
    EffectBus.emit('journal:night', { act: 'read', host: HOST, event: E })
    EffectBus.emit('journal:night', undefined)
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(answered).toHaveLength(1)
  })

  it('announces from the line, in the journal the line was said in, and hands the flows the deps it was given', async () => {
    const { drone, calls, deps } = droneWith()
    const said = await drone.answer({ word: 'night', segments: ['lounge', 'Cigar-Journal'], rest: '2027-01-15 19:30-23:00 at Casa de Humo: Friday at the lounge on lounge.example', at: fresh() })
    expect(said).toMatchObject({ act: 'announce', ok: true, said: 'announced' })
    expect(calls).toEqual([{
      flow: 'announceNight',
      input: { host: HOST, series: 'cigar-journal', title: 'Friday at the lounge', date: '2027-01-15', where: 'Casa de Humo', time: '19:30', ends: '23:00' },
      deps,
    }])
    // With no name said, the night is called what the journal calls a lounge night.
    const plain = droneWith()
    await plain.drone.answer({ word: 'night', segments: ['cigar-journal'], rest: `2027-01-22 at the lounge replaces ${E} on lounge.example`, at: fresh() })
    expect(plain.calls[0]!.input).toEqual({ host: HOST, series: 'cigar-journal', title: 'Lounge night', date: '2027-01-22', where: 'the lounge', replaces: E })
  })

  it('reaches each flow with the night the line names, by its day or its signature', async () => {
    const line = async (rest: string, segments = ['cigar-journal']) => {
      const one = droneWith()
      const answered = await one.drone.answer({ word: 'night', segments, rest, at: fresh() })
      return { answered, calls: one.calls.map(call => [call.flow, call.input]) }
    }
    const named = ['resolveNight', { host: HOST, ref: '2027-01-15', series: 'cigar-journal' }]
    expect((await line('open 2027-01-15 on lounge.example')).calls).toEqual([named, ['openNightRoom', { host: HOST, event: E }]])
    expect((await line('replace 2027-01-15 on lounge.example')).calls).toEqual([named, ['openNightRoom', { host: HOST, event: E, letGo: true }]])
    expect((await line('code 2027-01-15 on lounge.example')).calls).toEqual([named, ['showNightCode', { host: HOST, event: E }]])
    expect((await line('close 2027-01-15 on lounge.example')).calls).toEqual([named, ['closeNightRoom', { host: HOST, event: E }]])
    expect((await line('keep 2027-01-15 on lounge.example')).calls).toEqual([named, ['keepNight', { host: HOST, event: E }]])
    expect((await line('2027-01-15 on lounge.example')).calls).toEqual([named, ['readNight', { host: HOST, event: E }]])
    expect((await line(`${E} on lounge.example`)).calls[0]).toEqual(['resolveNight', { host: HOST, ref: E, series: 'cigar-journal' }])
    // A claim goes to the night's own door, under the night's own name.
    expect((await line('coming 2027-01-15 as Dee Dee on lounge.example')).calls[1])
      .toEqual(['joinNight', { event: E, door: DOOR, title: 'Friday at the lounge', name: 'Dee Dee', going: 'yes' }])
    expect((await line('arrived 2027-01-15 as Dee on lounge.example')).calls[1])
      .toEqual(['joinNight', { event: E, door: DOOR, title: 'Friday at the lounge', name: 'Dee', going: 'here' }])
  })

  it('a surface asks with a structured ask: every act is answered, and a guest reads a night from its code', async () => {
    const one = droneWith()
    expect(await one.drone.answer({ at: fresh(), act: 'read', link: 'https://cigar-journal.lounge.example/#post=x' })).toMatchObject({ ok: true, said: 'gathered by code' })
    expect(one.calls.map(call => [call.flow, call.input])).toEqual([['readNightByCode', 'https://cigar-journal.lounge.example/#post=x']])
    const two = droneWith()
    await two.drone.answer({ at: fresh(), act: 'coming', host: HOST, event: E, name: 'Dee', going: 'no', by: hexOf('5') })
    expect(two.calls.map(call => [call.flow, call.input])).toEqual([
      ['resolveNight', { host: HOST, ref: E, series: '', by: hexOf('5') }],
      ['joinNight', { event: E, door: DOOR, title: 'Friday at the lounge', name: 'Dee', going: 'no' }],
    ])
    const three = droneWith()
    await three.drone.answer({ at: fresh(), act: 'open', host: HOST, event: E, page: `https://${DOOR}/tonight`, letGo: true })
    expect(three.calls[1]).toMatchObject({ flow: 'openNightRoom', input: { host: HOST, event: E, page: `https://${DOOR}/tonight`, letGo: true } })
    const four = droneWith()
    await four.drone.answer({ at: fresh(), act: 'announce', host: HOST, night: { title: 'Open day', date: '2027-02-28', where: 'The lounge', series: 'cigar-journal', door: DOOR, type: 'Tasting' } })
    expect(four.calls[0]!.input).toEqual({ host: HOST, series: 'cigar-journal', title: 'Open day', date: '2027-02-28', where: 'The lounge', type: 'Tasting', door: DOOR })
    for (const act of NIGHT_ACTS) {
      const each = droneWith()
      const answered = await each.drone.answer({ at: fresh(), act, host: HOST, event: E, name: 'Dee', night: { title: 'A night', date: '2027-01-15', where: 'here', series: 'cigar-journal' } })
      expect(answered, act).toMatchObject({ act, ok: true })
      expect(answered.said, act).toBeTruthy()
    }
  })

  it('lists the nights in one sentence, and says so when there are none', async () => {
    const one = droneWith()
    expect(await one.drone.answer({ word: 'night', segments: [], rest: 'list on lounge.example', at: fresh() }))
      .toMatchObject({ act: 'list', ok: true, said: 'No lounge nights are named on lounge.example.' })
    expect(one.calls.map(call => [call.flow, call.input])).toEqual([['readNights', { host: HOST, counts: 8 }]])
    const two = droneWith()
    two.answers['readNights'] = {
      ok: true, host: HOST, by: hexOf('5'), unread: 0,
      nights: [{ event: E, record: RECORD, coming: 4 }, { event: hexOf('f'), record: { ...RECORD, title: 'Next week', date: '2027-01-22' } }],
    }
    const listed = await two.drone.answer({ at: fresh(), act: 'list', host: HOST })
    expect(listed.said).toBe('Lounge nights on lounge.example (2): “Friday at the lounge” on 2027-01-15, coming: 4. “Next week” on 2027-01-22, coming: 0.')
    expect(listed.result).toBe(two.answers['readNights'])
  })

  it('says a refusal as the flow said it, asks nothing without a host, and never throws', async () => {
    const one = droneWith()
    one.answers['resolveNight'] = { ok: false, refusal: 'unknown', reason: 'No such lounge night is named on lounge.example.' }
    expect(await one.drone.answer({ word: 'night', segments: ['cigar-journal'], rest: 'open 2027-03-03 on lounge.example', at: fresh() }))
      .toMatchObject({ act: 'open', ok: false, said: 'No such lounge night is named on lounge.example.' })
    expect(one.calls.map(call => call.flow), 'nothing is opened for a night that is not named').toEqual(['resolveNight'])

    const two = droneWith()
    two.answers['openNightRoom'] = { ok: false, refusal: 'holds', reason: 'the page holds smokes' }
    expect(await two.drone.answer({ at: fresh(), act: 'open', host: HOST, event: E })).toMatchObject({ ok: false, said: 'the page holds smokes', result: two.answers['openNightRoom'] })

    // There is no default host: a line that names none reads nothing and signs nothing.
    const three = droneWith()
    expect(await three.drone.answer({ word: 'night', segments: ['cigar-journal'], rest: 'open 2027-01-15', at: fresh() }))
      .toMatchObject({ act: 'open', ok: false, said: 'Name the host the night is kept on, such as yourdomain.com.' })
    expect(await three.drone.answer({ word: 'night', segments: ['cigar-journal'], rest: 'tonight, somewhere', at: fresh() })).toMatchObject({ act: '', ok: false })
    expect(await three.drone.answer({ at: fresh() })).toMatchObject({ act: '', ok: false })
    expect(three.calls).toEqual([])

    const four = droneWith()
    four.drone.flows = async () => { throw new Error('the flows did not load') }
    expect(await four.drone.answer({ at: fresh(), act: 'read', host: HOST, event: E })).toMatchObject({ act: 'read', ok: false })
    const five = droneWith()
    ;(five.flows as unknown as Record<string, unknown>)['keepNight'] = async () => { throw new Error('boom') }
    expect((await five.drone.answer({ at: fresh(), act: 'keep', host: HOST, event: E })).ok).toBe(false)
  })
})

describe('the build lets the bee sleep', () => {
  it('until `journal:night` is said: the build reads its wake effect as written, and nothing in its directory reaches for it', async () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const classifier = pathToFileURL(join(here, '..', '..', '..', '..', 'scripts', 'passive-queen.ts')).href
    type Verdict = { sleeps: boolean; why?: string; wakesOn?: string[] }
    type Judge = (file: string, source: string, others: ReadonlyMap<string, string>) => Verdict
    // Loaded at run time: the build's own classifier lives outside this package's rootDir.
    const { effectSleeper } = await import(/* @vite-ignore */ classifier) as { effectSleeper: Judge }
    const own = 'journal-night.drone.ts'
    const others = new Map(readdirSync(here)
      .filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts') && name !== own && name !== 'index.ts') // index.ts: the generator's barrel, when it has run
      .map(name => [`revolucionstyle.com/journal/night/${name}`, readFileSync(join(here, name), 'utf8')] as const))
    expect(others.size, 'the night\'s rules and flows are read beside it').toBe(2)
    const verdict = effectSleeper(`revolucionstyle.com/journal/night/${own}`, readFileSync(join(here, own), 'utf8'), others)
    expect(verdict).toEqual({ sleeps: true, wakesOn: ['journal:night'] })
  }, 60_000)   // the classifier is loaded inside the test, slow on a busy machine
})
