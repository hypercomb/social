// @vitest-environment node
// scripts/journal-fixtures/seed-run.browser.spec.ts
//
// The seeding, carried out for real in Playwright's own Chromium, against the
// STAND-IN shell (lib/stand-in-shell.ts): a fresh profile under the scratch
// root, everything through the fence, each step waited for, the page loaded
// again, the same profile seeded a second time, a second fresh profile. Then
// the journal in the shape the carve gives it (plan 5.1): the view and the
// queen asleep until they are wanted.
//
// It proves the seeding's machinery. It proves nothing about the real shell.
//
// It starts a browser, so it runs only when asked:
//   JOURNAL_FIXTURES_BROWSER=1 npx vitest run scripts/journal-fixtures/seed-run.browser.spec.ts

import { existsSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ENTRIES, JOURNAL_TRAITS_TODAY, entryTileName } from './fixture.js'
import { seedOrigin } from './lib/seed-plan.js'
import { profileExists, seedHive, type SeedResult } from './lib/seed-run.js'
import { specScratch, type SpecScratch } from './lib/spec-scratch.js'
import { STAND_IN_STRAYS, startStandInShell, type StandInJournal, type StandInShell } from './lib/stand-in-shell.js'

const asked = process.env['JOURNAL_FIXTURES_BROWSER'] === '1'

/** What the stand-in says when a line comes back to its command line after it was run. */
const twice = (result: SeedResult): string[] => result.steps.flatMap(step => step.heard).filter(line => line.includes('ran a line twice'))

describe.skipIf(!asked)('the seeding, in a real browser, against the stand-in shell', () => {
  let own: SpecScratch
  let shell: StandInShell
  // ANOTHER SERVER ON THE SHELL'S OWN ADDRESS, on a port the system handed out. It stands for
  // jwize's hive on 4250 or the machine relay on 7777: the same host as the shell, a different
  // port. The page asks it for a picture and a socket; the fence must refuse both, and it must
  // never see a single connection.
  let neighbour: Server
  let neighbourPort = 0
  let neighbourHits = 0
  // A hive that declares one trait more than today's ten: the seeding must use the hive's list.
  const traits = [...JOURNAL_TRAITS_TODAY, 'cut']
  const seed = (on: StandInShell, profile: string, bootTimeoutMs = 60_000): Promise<SeedResult> =>
    seedHive({ origin: seedOrigin(on.origin), profileDir: join(own.dir, 'profiles', profile), bootTimeoutMs, stepTimeoutMs: 15_000 })
  const run = (profile: string): Promise<SeedResult> => seed(shell, profile)
  /** A stand-in of its own, with the journal loaded as asked, stopped when `use` is done. */
  const withShell = async <T>(journal: StandInJournal, use: (on: StandInShell) => Promise<T>): Promise<T> => {
    const on = await startStandInShell({ traits, strays: [], journal })
    try { return await use(on) } finally { await on.stop() }
  }

  beforeAll(async () => {
    own = specScratch('seed-run')
    neighbour = createServer((_req, res) => { neighbourHits++; res.writeHead(200); res.end('the neighbour') })
    neighbour.on('connection', () => { neighbourHits++ })
    neighbourPort = await new Promise<number>(resolve => neighbour.listen(0, '127.0.0.1', () => resolve((neighbour.address() as AddressInfo).port)))
    shell = await startStandInShell({
      traits,
      strays: [...STAND_IN_STRAYS, `http://127.0.0.1:${neighbourPort}/stray.png`, `ws://127.0.0.1:${neighbourPort}/socket`],
    })
  })
  afterAll(async () => {
    await shell?.stop()
    await new Promise<void>(resolve => { if (!neighbour) { resolve(); return } neighbour.close(() => resolve()); neighbour.closeAllConnections() })
    own?.done()
  })

  let first: SeedResult

  it('fills a fresh profile with the journal, its trait children and the entries', async () => {
    first = await run('a')
    expect(first.problems).toEqual([])
    expect(first.ok).toBe(true)
    expect(first.traitsFrom).toBe('the hive')
    expect(first.viewWas).toBe('awake')
    expect(first.traits).toEqual(traits)
    const done = first.steps.filter(step => step.outcome === 'said' || step.outcome === 'kept').map(step => step.step)
    expect(first.steps.filter(step => step.outcome === 'walked').map(step => step.step)).toEqual(['/go /cigar-journal', '/go /'])
    expect(first.steps.filter(step => step.outcome === 'looked')).toEqual([])
    expect(done).toContain('/create cigar-journal')
    expect(done).toContain('/journal here')
    expect(done).toContain('/create cut')
    expect(done).toContain('words on /cigar-journal/scroll')
    for (const entry of ENTRIES) expect(done).toContain(`/create ${entryTileName(entry)}`)
    // The hive answered the journal word; what it said was heard.
    expect(first.steps.find(step => step.step === '/journal here')?.heard).toEqual(['This tile opens as a journal scene now'])
    // The stand-in's command line is mounted again after every line, on a bus that replays what
    // was left on it: no line came back to it. Every line was sent as a command, not kept.
    expect(twice(first)).toEqual([])
    // What the profile holds after the page was loaded again is what was seeded.
    expect(first.fingerprintAfterReload).toBe(first.fingerprint)
    expect(profileExists(join(own.dir, 'profiles', 'a'))).toBe(true)
  }, 180_000)

  it('reached the one origin and nothing else', () => {
    expect(first.passed.requests).toBeGreaterThan(0)
    // The page asked for two other origins; each was answered by the fence, on this machine.
    // (So is whatever the browser asks for on its own account; that is listed in the result too.)
    const refused = first.refused.map(one => `${one.how} ${one.target}`)
    expect(refused).toContain('request http://127.0.0.2:49151')
    expect(refused).toContain('tunnel 127.0.0.2:49151')
    // The same address as the shell, another port: refused too, and never reached.
    expect(refused).toContain(`request http://127.0.0.1:${neighbourPort}`)
    expect(refused).toContain(`tunnel 127.0.0.1:${neighbourPort}`)
    expect(neighbourHits).toBe(0)
    for (const one of first.refused) expect(one.target).not.toContain(`:${shell.port}`)
    // The stand-in itself was only ever asked for its one page (and what a browser asks of any site).
    expect(shell.requests.filter(line => line === 'GET /').length).toBeGreaterThanOrEqual(2)
  })

  it('says and keeps nothing the second time on the same profile', async () => {
    const again = await run('a')
    expect(again.ok).toBe(true)
    expect(again.acts).toBe(0)
    expect(again.walks).toBe(0)
    expect(again.steps.every(step => step.outcome === 'already' || step.outcome === 'not needed')).toBe(true)
    expect(again.fingerprint).toBe(first.fingerprint)
  }, 180_000)

  it('gives a second fresh profile the same hive', async () => {
    const second = await run('b')
    expect(second.ok).toBe(true)
    expect(second.acts).toBe(first.acts)
    expect(second.fingerprint).toBe(first.fingerprint)
    // Three seedings, three page loads each way: the neighbour was never reached.
    expect(neighbourHits).toBe(0)
  }, 180_000)

  it('seeds a journal that sleeps until it is wanted, as the carve leaves it (plan 5.1)', async () => {
    await withShell('asleep', async asleep => {
      // The word is only listed by the loader and wakes when `/journal here` is said; the view is
      // known only once the loader has woken it. Nothing more is said than on the awake shell.
      const fresh = await seed(asleep, 'asleep')
      expect(fresh.problems).toEqual([])
      expect(fresh.ok).toBe(true)
      expect(fresh.viewWas).toBe('woken by the loader')
      expect(fresh.traitsFrom).toBe('the hive')
      expect(fresh.traits).toEqual(traits)
      expect(fresh.steps.filter(step => step.outcome === 'looked')).toEqual([])
      expect(fresh.acts).toBe(first.acts)
      expect(fresh.fingerprint).toBe(first.fingerprint)
      expect(fresh.fingerprintAfterReload).toBe(fresh.fingerprint)
      expect(twice(fresh)).toEqual([])
      // Seeded again, after a load in which the word and the view are asleep again: nothing said.
      const again = await seed(asleep, 'asleep')
      expect(again.ok).toBe(true)
      expect(again.acts).toBe(0)
      expect(again.walks).toBe(0)
      expect(again.steps.every(step => step.outcome === 'already' || step.outcome === 'not needed')).toBe(true)
      expect(again.fingerprint).toBe(first.fingerprint)
    })
  }, 240_000)

  it('enters the view and leaves it when the loader cannot wake it, and changes nothing by it', async () => {
    await withShell('asleep-enter', async asleep => {
      const fresh = await seed(asleep, 'asleep-enter')
      expect(fresh.problems).toEqual([])
      expect(fresh.viewWas).toBe('entered')
      expect(fresh.traits).toEqual(traits)
      // Entered and left once to learn the traits, and once more after the reload to read them.
      expect(fresh.steps.filter(step => step.outcome === 'looked').map(step => step.step)).toEqual(['/journal', '/journal off', '/journal', '/journal off'])
      expect(fresh.acts).toBe(first.acts)
      expect(fresh.fingerprint).toBe(first.fingerprint)
      expect(fresh.fingerprintAfterReload).toBe(fresh.fingerprint)
      expect(twice(fresh)).toEqual([])
    })
  }, 240_000)

  it('names what is missing, and seeds nothing, on a shell that does not bring the journal', async () => {
    // The shell is up; the journal's page slot and word are not.
    await withShell('absent', async bare => {
      await expect(seed(bare, 'bare', 4000)).rejects.toThrow(/missing: pageSlot, journalWord;.*does not load revolucionstyle\.com's journal/)
      expect(bare.requests.filter(line => line === 'GET /').length).toBe(1)
    })
  }, 60_000)

  it('keeps a profile only under the scratch root', async () => {
    await expect(seedHive({ origin: seedOrigin(shell.origin), profileDir: join(process.cwd(), 'a-profile-in-the-tree') })).rejects.toThrow(/only under the ignored scratch root/)
    expect(existsSync(join(process.cwd(), 'a-profile-in-the-tree'))).toBe(false)
  })
})
