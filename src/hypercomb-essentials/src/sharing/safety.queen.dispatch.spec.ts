// sharing/safety.queen.dispatch.spec.ts — A CLAIM LINE RUNS `safety` AND
// NOTHING ELSE.
//
// A claim line carries words that are behaviours in their own right:
// `template` is one of the things a claim can be about and is also a queen,
// and how something was checked is the claimer's own prose ("read it, then
// publish the website"). The command line runs every behaviour word on a
// line, so a sub-word of a queen must not be one (src/CLAUDE.md) — unless the
// queen keeps her arguments verbatim (`QueenBee.rawArgs`), which is how
// `models request …`, `derive` and `module` keep theirs. `safety` says so.
// This spec holds the three things that makes true:
//   - the census answers rawArgs for `safety`, so the command line hands the
//     whole line to her (shared ui/command-line/raw-args.spec.ts guards every
//     door that asks, and that such a line names one verb);
//   - she is never asleep when the first line arrives, so no stand-in answers
//     for her;
//   - executed, the line signs one claim and invokes no other word.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { passiveQueen } from '../../scripts/passive-queen'

const signed: { host: string; input: Record<string, unknown> }[] = []

vi.mock('./hive-pointer.js', () => ({
  fetchHiveIndex: async () => ({ ok: false, reason: 'http', status: 404 }),
  setHiveRoot: async () => ({ ok: true }),
}))
vi.mock('./network-hosts.js', () => ({ networkHosts: async () => [] }))
vi.mock('./community-hosts.js', () => ({ listCommunityHosts: async () => [], listZoneBindings: async () => [] }))
vi.mock('./publish-branch.js', () => ({ nodesFor: async () => [] }))
vi.mock('./safety-claim.js', async importOriginal => ({
  ...await importOriginal<typeof import('./safety-claim.js')>(),
  signSafetyClaim: async (host: string, input: Record<string, unknown>) => {
    signed.push({ host, input })
    return { ok: true, sig: 'f'.repeat(64), record: { kind: 'safety-claim', subject: input['subject'], as: input['as'], verdict: input['verdict'], level: 'sealed', powers: [], checked: 'c'.repeat(64), at: 1 } }
  },
}))

const held = new Map<string, unknown>()
const listeners: ((key: string, value: unknown) => void)[] = []
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { held.set(key, value); for (const listener of listeners) listener(key, value) },
  get: (key: string) => held.get(key),
  list: () => [...held.keys()],
  whenReady: () => void 0,
  onRegister: (listener: (key: string, value: unknown) => void) => { listeners.push(listener) },
}
const ioc = (window as unknown as { ioc: { register(key: string, value: unknown): void; get(key: string): unknown } }).ioc

await import('../commands/slash-behaviour.drone.js')
type Drone = InstanceType<typeof import('../commands/slash-behaviour.drone.js').SlashBehaviourDrone>
const drone = ioc.get('@diamondcoreprocessor.com/SlashBehaviourDrone') as Drone

/** Another behaviour on the hive, and every time it was run. */
const other = (command: string): string[] => {
  const invoked: string[] = []
  ioc.register(`@test/${command}`, { command, description: `the ${command} word`, invoke: (args: string) => { invoked.push(args) } })
  return invoked
}
const template = other('template')
const publish = other('publish')
const website = other('website')

await import('./safety.queen.js')

const SUBJECT = 'a'.repeat(64)
const here = dirname(fileURLToPath(import.meta.url))

beforeEach(() => { signed.length = 0; template.length = 0; publish.length = 0; website.length = 0 })

describe('a safety claim line', () => {
  it('belongs to `safety` whole: the census says she keeps her arguments verbatim', () => {
    expect(drone.has('template')).toBe(true)
    expect(drone.rawArgs('safety')).toBe(true)
    expect(drone.entries().find(entry => entry.name === 'safety')).toMatchObject({ rawArgs: true })
  })

  it('is never answered by a stand-in: a queen that keeps her arguments does not sleep', () => {
    const source = readFileSync(join(here, 'safety.queen.ts'), 'utf8')
    expect(passiveQueen('sharing/safety.queen.ts', source, new Map())).toEqual({ passive: false, why: 'takes her arguments verbatim' })
  })

  it('about a template signs one claim and does not run `template`', async () => {
    await drone.execute('safety', `claim ${SUBJECT} template safe sealed read every script by hand on example.com`)
    expect(signed).toHaveLength(1)
    expect(signed[0]).toMatchObject({ host: 'example.com', input: { subject: SUBJECT, as: 'template', verdict: 'safe', level: 'sealed', how: 'read every script by hand' } })
    expect(template).toEqual([])
  })

  it('keeps how it was checked as the claimer said it, whatever behaviour words it names', async () => {
    await drone.execute('safety', `claim ${SUBJECT} page unsafe read it: the template tries to publish the website on example.com`)
    expect(signed).toHaveLength(1)
    expect(signed[0]!.input['how']).toBe('read it: the template tries to publish the website')
    expect([template, publish, website]).toEqual([[], [], []])
  })
})
