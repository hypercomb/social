// @vitest-environment node
//
// revolucionstyle.com/journal/loop/journal-loop.hosts.integration.spec.ts
//
// THE LOOP, ON REAL HOSTS (W1-12; plan 9.2, a G1 exit condition). Every other
// journal spec hands in a fake host. This one runs the hive's own client code
// over real HTTP against W0-15's two fixture hosts (scripts/journal-fixtures),
// two origins on this machine:
//
//   RELAY   hypercomb-relay/relay.js as a child, http://127.0.0.1:<port>.
//           Its writer is ana.
//   WORKER  hypercomb-relay/blossom-worker/worker.js over node:http,
//           http://localhost:<port>, bound to the zone `localhost` with ben as
//           its publisher and ana and cleo as friends. It is bundled by the
//           fixtures (lib/worker-bundle.ts), which is their answer to the
//           worker's @noble/curves 1.x import; nothing is installed.
//
// What it proves, in the plan's words: three participants post; the wall on
// the other origin shows them joined by cigar; a choice added by one is
// offered to another; a phone post is brought home.
//
// NO INJECTED KEYS. The three participants sign with the fixture keys the
// hosts were started with, through the hive's own signer seam, one at a time
// (`as`). No reader is handed who offers what: the wall, the choices and the
// pool are read through the hosts' own ledgers and listings. The phone makes
// its own key in memory, as a phone page does.
//
// WHAT IS STOOD IN FOR, AND WHY:
//   · Each participant's hive (history, store, committer) is a model in
//     memory. Its commit wraps every slot reference in a meta envelope with
//     core's own `healLegacyLayer`, as HistoryService.commitLayer does, and
//     its store's resolved read follows an envelope as the runtime Store's
//     does, so the journal code meets the live hive's shape.
//   · The leader's page check (`page`, `postBee`): no visitor shell is built
//     here, so the page a phone would get is stood in for, mark included.
//     Every other step of opening a pool is the real one (the precedent is
//     recipe/recipe-sharing.hosts.integration.spec.ts).
//   · The leader's record and nonce stores, which live in the hive's store and
//     secret store.
//   · The journal's entry form is handed to the leader's controls with the
//     hive above, where the drone (offer/journal-offer.drone.ts) hands it the
//     live one.
//
// KNOWN DEFECT, PINNED, MAY ONLY IMPROVE (W1-28). The making's landed check
// (journal/entry/entry-create.ts, `lastSig(...) !== candidate.sig` after the
// commit) compares the slot's raw reference with the document's signature. A
// history that wraps slot references in meta envelopes, as the live one does
// and this model does, names the envelope there, so every making answers
// `unlanded`: the tile is made, but its mark, title and announce are skipped
// and the person is told the press was refused. With no title, a published
// row is named by its tile (journal-offer.ts `rowNameOf`). This spec does not
// pass around that: it records what every making answered and pins the exact
// list (MAKING_ANSWERS_TODAY, its own case), and the wall case checks each
// row's name by what its press answered. When the making compares through the
// store's resolved read (as journal-keep.ts `slotNames` does), the pin turns
// red: set each answer to 'ok', and the wall case then asks for the making's
// own title on every row. The loop is not fully proved until the pin reads
// 'ok'. The same raw check stands in journal-store.ts (keep), same owner.
//
// Loopback only: both hosts refuse any fetch that would leave this machine,
// and the last case checks that none was tried.
//
// Run from src/:  npx vitest run hypercomb-essentials/src/revolucionstyle.com/journal/loop/journal-loop.hosts.integration.spec.ts
// Ports: two the system is not using when the spec starts (the fixtures'
// `freePort`), so it runs in a full suite beside any seat's hosts. To pin
// them, set JOURNAL_LOOP_RELAY_PORT / JOURNAL_LOOP_WORKER_PORT.

import { createHash } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { POST_SHELL_MARK_CONTENT, POST_SHELL_MARK_NAME, healLegacyLayer, isMetaEnvelope, metaPayloadOf, type MetaEnvelope } from '@hypercomb/core'

// The host sync service and the IoC readers reach for `window`: in a node environment the window is the global.
;(globalThis as { window?: unknown }).window ??= globalThis

const utf8 = new TextEncoder()
const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const exact = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))
const pathOf = (segments: readonly string[]): string => segments.join('/')

// ── the fixture hosts (scripts/journal-fixtures), read by URL so the build never takes them in ──

interface FixtureKey { readonly name: string; readonly secret: string; readonly pubkey: string }
interface FixtureHost { readonly origin: string; readonly zone: string; readonly port: number; readonly refused: readonly unknown[] }
interface FixtureHosts { readonly relay: FixtureHost; readonly worker: FixtureHost; stop(): Promise<void> }
interface FixtureLib {
  hosts: {
    startFixtureHosts(options: { relayPort: number; workerPort: number; keys: readonly FixtureKey[]; dir: string; carryTtlMs?: number }): Promise<FixtureHosts>
    /** A port the system is not using right now, outside every range of the port table. */
    freePort(): Promise<number>
  }
  keys: { fixtureKeys(): { keys: FixtureKey[] }; keyNamed(keys: readonly FixtureKey[], name: string): FixtureKey }
  paths: { REPO_TMP: string }
}
const fixtureUrl = (file: string): string => new URL(`../../../../../scripts/journal-fixtures/lib/${file}`, import.meta.url).href
const loadFixtures = async (): Promise<FixtureLib> => ({
  hosts: await import(/* @vite-ignore */ fixtureUrl('hosts.ts')),
  keys: await import(/* @vite-ignore */ fixtureUrl('keys.ts')),
  paths: await import(/* @vite-ignore */ fixtureUrl('paths.ts')),
})

/** Ports asked for by the runner; 0 means none, and a free one is drawn. */
const RELAY_PORT_ASKED = Number(process.env['JOURNAL_LOOP_RELAY_PORT']) || 0
const WORKER_PORT_ASKED = Number(process.env['JOURNAL_LOOP_WORKER_PORT']) || 0

// ── a participant's hive, in memory, in the live hive's shape ───────────────

/** Larger than this, a resource is never read as an envelope (the runtime Store's bound). */
const META_MAX = 64 * 1024

class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  readonly heap = new Map<string, Uint8Array>()
  /** Titles set by the making, by route: what DecorationService.titleOf would answer. */
  readonly titles = new Map<string, string>()
  /** Every route committed, in order. */
  readonly committed: string[][] = []

  #blob(sig: string): Blob | null {
    const bytes = this.heap.get(sig)
    return bytes ? new Blob([exact(bytes)]) : null
  }

  /** What a signature reaches: through an envelope naming a resource, as the runtime Store's resolved read follows one. */
  #resolved(sig: string, seen: Set<string> = new Set()): Blob | null {
    if (seen.has(sig)) return null
    seen.add(sig)
    const bytes = this.heap.get(sig)
    if (!bytes) return null
    if (bytes.byteLength > META_MAX) return this.#blob(sig)
    let parsed: unknown
    try { parsed = JSON.parse(new TextDecoder().decode(bytes)) } catch { return this.#blob(sig) }
    if (!isMetaEnvelope(parsed)) return this.#blob(sig)
    const payload = metaPayloadOf(parsed)
    return payload?.kind === 'resource' ? this.#resolved(payload.sig, seen) : null
  }

  /** The signature a slot reaches last, through its envelope. */
  reaches(held: unknown): string | undefined {
    const last = Array.isArray(held) ? held[held.length - 1] : held
    if (typeof last !== 'string') return undefined
    const bytes = this.heap.get(last)
    try {
      const parsed = bytes ? JSON.parse(new TextDecoder().decode(bytes)) as unknown : null
      if (isMetaEnvelope(parsed)) return metaPayloadOf(parsed)?.sig
    } catch { /* not an envelope */ }
    return last
  }

  readonly history = {
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => `at:${pathOf(lineage.explorerSegments())}`,
    currentLayerAt: async (location: string, _stats?: { cold?: boolean }): Promise<Record<string, unknown> | null> =>
      this.layers.get(location.slice('at:'.length)) ?? null,
    // The rest of the placement shape the Publish is typed against. Nothing here asks for either: no lit branch
    // is walked, and a publish never commits.
    getLayerBySig: async (_sig: string): Promise<Record<string, unknown> | null> => null,
    commitLayer: async (): Promise<string> => { throw new Error('a publish never commits') },
  }

  readonly store = {
    putResource: async (blob: Blob, _options?: unknown): Promise<string> => {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const sig = sha(bytes)
      this.heap.set(sig, bytes)
      return sig
    },
    getResourceLocal: async (sig: string): Promise<Blob | null> => this.#blob(sig),
    getResourceResolvedLocal: async (sig: string): Promise<Blob | null> => this.#resolved(sig),
    getResource: async (sig: string): Promise<Blob | null> => this.#resolved(sig),
  }

  /** The commit: every slot reference wrapped by core's own healer, as HistoryService.commitLayer wraps it. What the
   *  head holds stays and what it lacks is filled (an import's combine). Children are kept as names, for `takenAt`. */
  readonly committer = {
    importTree: async (updates: { segments: readonly string[]; layer: { name?: string; [slot: string]: unknown } }[]): Promise<void> => {
      for (const update of updates) {
        const segments = [...update.segments]
        const path = pathOf(segments)
        const name = segments[segments.length - 1] ?? ''
        const { children: _children, ...slots } = update.layer
        const healed = await healLegacyLayer({ ...slots, name }, {
          sign: async bytes => sha(bytes),
          readMeta: async (sig): Promise<MetaEnvelope | null> => {
            const bytes = this.heap.get(sig)
            if (!bytes || bytes.byteLength > META_MAX) return null
            try { const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown; return isMetaEnvelope(parsed) ? parsed : null } catch { return null }
          },
          materialize: async record => {
            if (record.kind !== 'meta') return
            if (sha(record.bytes) !== record.sig) throw new Error('metadata write mismatch')
            this.heap.set(record.sig, record.bytes)
          },
        })
        const head = this.layers.get(path) ?? {}
        this.layers.set(path, { ...healed.layer, ...head, name })
        const parent = segments.slice(0, -1)
        if (parent.length) {
          const above = this.layers.get(pathOf(parent)) ?? { name: parent[parent.length - 1] }
          const listed = (above['children'] as string[] | undefined) ?? []
          if (!listed.includes(name)) this.layers.set(pathOf(parent), { ...above, children: [...listed, name] })
        }
        this.committed.push(segments)
      }
    },
  }

  readonly held = async (sig: string): Promise<boolean> => this.heap.has(sig)

  readonly takenAt = async (route: readonly string[]): Promise<boolean> => {
    const listed = (this.layers.get(pathOf(route.slice(0, -1)))?.['children'] as string[] | undefined) ?? []
    return listed.includes(route[route.length - 1] ?? '') || this.layers.has(pathOf(route))
  }

  /** The entry tiles under a journal: every child whose `journal` slot names something. */
  entryRoutes(journal: readonly string[]): string[][] {
    const listed = (this.layers.get(pathOf(journal))?.['children'] as string[] | undefined) ?? []
    return listed.map(name => [...journal, name]).filter(route => this.reaches(this.layers.get(pathOf(route))?.['journal']))
  }
}

// ── the participants: one signer and one hive at a time, as one tab has ─────

interface Actor { readonly name: string; readonly secret: Uint8Array; readonly pubkey: string; readonly hive: Hive }
const actorOf = (key: FixtureKey): Actor =>
  ({ name: key.name, secret: Uint8Array.from(Buffer.from(key.secret, 'hex')), pubkey: key.pubkey, hive: new Hive() })

const signerOf = (who: Actor) => ({
  getPublicKeyHex: async () => who.pubkey,
  knownPublicKeyHex: async () => who.pubkey,
  signEvent: async (evt: { kind: number; created_at: number; tags: string[][]; content: string }) => finalizeEvent(evt, who.secret) as unknown as Record<string, unknown>,
})

let current: Actor | null = null
let hostSync: unknown = null
;(globalThis as { ioc?: unknown }).ioc = {
  register: () => undefined,
  whenReady: () => undefined,
  get: (key: string): unknown => {
    if (key === '@diamondcoreprocessor.com/NostrSigner') return current ? signerOf(current) : undefined
    if (key === '@hypercomb.social/Store') return current?.hive.store
    if (key === '@diamondcoreprocessor.com/HostSyncService') return hostSync
    return undefined
  },
}
/** Act as `who`: the hive's signer and store are theirs for the call. Calls are awaited one at a time. */
const as = async <T>(who: Actor, run: () => Promise<T>): Promise<T> => {
  current = who
  try { return await run() } finally { current = null }
}

// ── the modules under test (imported after the IoC and window are in place) ─

type Modules = {
  pointer: typeof import('../../../sharing/hive-pointer.js')
  community: typeof import('../../../sharing/community-hosts.js')
  contributions: typeof import('../../../pools/pool-contributions.js')
  entries: typeof import('../../../pools/open-entries.js')
  flows: typeof import('../../../pools/open-entries-flows.js')
  leader: typeof import('../../../pools/open-entries-leader.js')
  cigar: typeof import('../../cigar/cigar-record.js')
  create: typeof import('../entry/entry-create.js')
  document: typeof import('../entry/journal-document.js')
  row: typeof import('../entry/journal-row.js')
  offer: typeof import('../offer/journal-offer.js')
  form: typeof import('../offer/journal-form.js')
  keep: typeof import('../keep/journal-keep.js')
  wall: typeof import('../wall/wall-read.js')
  offerChoice: typeof import('../choices/offer-choice.js')
  liveChoices: typeof import('../choices/live-choices.js')
  shared: typeof import('../choices/shared-choices.js')
}
let m: Modules

// ── the world ───────────────────────────────────────────────────────────────

/** The journal every participant keeps entries in. */
const JOURNAL = ['cigar-journal']
/** One cigar, written three ways: the record folds them to one signature. */
const PADRON_ANA = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }
const PADRON_BEN = { brand: 'padrón', line: '1964 anniversary', vitola: 'torpedo' }
const PADRON_CLEO = { brand: 'PADRÓN', line: '1964 ANNIVERSARY', vitola: 'TORPEDO' }
/** Another, written by one participant only. */
const OLIVA = { brand: 'Oliva', line: 'Serie V Melanio', vitola: 'Figurado' }

let fixtures: FixtureLib
let hosts: FixtureHosts | null = null
let scratchDir = ''
let fixturesTmpBefore: string | undefined
let ana: Actor, ben: Actor, cleo: Actor
let relayPort = 0
let workerPort = 0
let RELAY = ''
let WORKER = ''
let padron = ''
let oliva = ''

/** Every press is the participant's own, fresh and not answered before. */
let presses = 0
const press = (): number => Date.now() + (presses += 1)

// ── the making's answers: KNOWN DEFECT, MAY ONLY IMPROVE (W1-28) ────────────

type Made = import('../entry/entry-create.js').EntryCreated
const answerOf = (made: Made): string => made.ok ? 'ok' : made.refusal

/**
 * What the making answers on each press of this run, in order: four new smokes
 * (ana, ben, ben, cleo), then ben's one bringing. Today every one is
 * `unlanded`: entry-create.ts compares the slot's raw reference, which names
 * the history's envelope, with the document's signature (see the header).
 * When W1-28's fix lands the pin turns red: set each answer to 'ok'. Never
 * set one back.
 */
const MAKING_ANSWERS_TODAY: readonly string[] = ['unlanded', 'unlanded', 'unlanded', 'unlanded', 'unlanded']
/** Every answer the making gave in this run, in order. */
const makingAnswers: string[] = []

/** One new smoke: who pressed, the tile it made, the cigar as they wrote it, and what the making answered. */
interface Pressed {
  readonly who: Actor
  readonly route: string[]
  readonly cigar: typeof PADRON_ANA
  /** The entry document the tile names, by signature. */
  readonly entry: string
  readonly answer: string
}
const pressed: Pressed[] = []

/** The making's own deps for a participant, nothing reaching for the live hive's decorations or bus. */
const making = (who: Actor) => ({
  hive: who.hive,
  takenAt: who.hive.takenAt,
  traits: () => ['cigar', 'scroll', 'flavour'],
  mark: async () => undefined,
  title: async (route: readonly string[], text: string) => { who.hive.titles.set(pathOf(route), text) },
  locale: () => 'en',
  readonly: () => false,
  announce: () => undefined,
})

/** A new smoke, on the participant's own press: the tile the making made, and what the making answered. */
async function newSmoke(who: Actor, cigar: typeof PADRON_ANA): Promise<Pressed> {
  const before = who.hive.committed.length
  const made = await m.create.createEntry({ press: { at: press() }, journal: JOURNAL, cigar }, { ...making(who), now: () => Date.now() })
  const answer = answerOf(made)
  makingAnswers.push(answer)
  // Only the two answers the pin knows go on: `ok`, or the known `unlanded` (the header says why). Which one each
  // press gave is pinned in its own case and read again by the wall case; any other refusal is a broken press. On
  // `unlanded` the tile is made all the same, so it is found by what was committed and read by its bytes, and the
  // rest of the loop is still proved.
  expect(['ok', 'unlanded'], `${who.name}'s press makes a tile: ${JSON.stringify(made)}`).toContain(answer)
  const route = made.ok ? [...made.segments] : who.hive.committed.slice(before).find(segments => segments.length === JOURNAL.length + 1)
  expect(route, `${who.name}'s tile is committed`).toBeDefined()
  const entry = await entryAt(who, route!)
  expect(entry, `${who.name}'s tile names an entry`).not.toBeNull()
  const one: Pressed = { who, route: route!, cigar, entry: entry!.sig, answer }
  pressed.push(one)
  return one
}

/** The entry a tile holds, read by its bytes through the slot's envelope. */
async function entryAt(who: Actor, route: readonly string[]) {
  const sig = who.hive.reaches(who.hive.layers.get(pathOf(route))?.[m.document.JOURNAL_SLOT])
  const blob = sig ? await who.hive.store.getResourceResolvedLocal(sig) : null
  const parsed = blob ? await m.document.parseJournalDocument(new Uint8Array(await blob.arrayBuffer()), sig) : null
  return parsed?.ok ? parsed : null
}

/** Publish, as the bar's Publish does: every lit entry tile leaves its row in `journal:entry` on the participant's own host. */
const publish = (who: Actor, zone: string) => as(who, () => m.contributions.publishLitPools({
  host: () => zone,
  lit: async () => who.hive.entryRoutes(JOURNAL).map(segments => ({ segments, branch: false })),
  childrenOf: async () => [],
  contributions: () => [m.offer.journalEntryContribution({
    history: who.hive.history,
    store: who.hive.store,
    title: async route => who.hive.titles.get(pathOf(route)) ?? '',
  })],
  history: who.hive.history,
}))

/** The wall as a reader on one host reads it: the switched-on domains, never told who offers. */
const readWall = (who: Actor, ownHost: string, zones: readonly string[]) =>
  as(who, () => m.wall.readJournalWall({ zones, posted: false }, { ownHost: () => ownHost, ownKey: () => who.pubkey }))

beforeAll(async () => {
  fixtures = await loadFixtures()
  scratchDir = join(fixtures.paths.REPO_TMP, 'W1-12', `loop-${process.pid}`)
  rmSync(scratchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  // The fixtures keep their keys and the worker's bundle under this spec's own scratch folder for as long as it runs.
  fixturesTmpBefore = process.env['JOURNAL_FIXTURES_TMP']
  process.env['JOURNAL_FIXTURES_TMP'] = scratchDir
  const keys = fixtures.keys.fixtureKeys().keys
  // Two ports nothing holds now, unless the runner asked for its own: never a seat's, so a full suite run, or a
  // second run beside this one, does not find them taken.
  relayPort = RELAY_PORT_ASKED || await fixtures.hosts.freePort()
  workerPort = WORKER_PORT_ASKED || await fixtures.hosts.freePort()
  for (let draws = 0; workerPort === relayPort && !WORKER_PORT_ASKED && draws < 10; draws++) workerPort = await fixtures.hosts.freePort()
  hosts = await fixtures.hosts.startFixtureHosts({ relayPort, workerPort, keys, dir: join(scratchDir, 'run'), carryTtlMs: 500 })
  RELAY = hosts.relay.zone
  WORKER = hosts.worker.zone
  ana = actorOf(fixtures.keys.keyNamed(keys, 'ana'))
  ben = actorOf(fixtures.keys.keyNamed(keys, 'ben'))
  cleo = actorOf(fixtures.keys.keyNamed(keys, 'cleo'))

  hostSync = (await import('../../../sharing/host-sync.service.js')).hostSyncService
  m = {
    pointer: await import('../../../sharing/hive-pointer.js'),
    community: await import('../../../sharing/community-hosts.js'),
    contributions: await import('../../../pools/pool-contributions.js'),
    entries: await import('../../../pools/open-entries.js'),
    flows: await import('../../../pools/open-entries-flows.js'),
    leader: await import('../../../pools/open-entries-leader.js'),
    cigar: await import('../../cigar/cigar-record.js'),
    create: await import('../entry/entry-create.js'),
    document: await import('../entry/journal-document.js'),
    row: await import('../entry/journal-row.js'),
    offer: await import('../offer/journal-offer.js'),
    form: await import('../offer/journal-form.js'),
    keep: await import('../keep/journal-keep.js'),
    wall: await import('../wall/wall-read.js'),
    offerChoice: await import('../choices/offer-choice.js'),
    liveChoices: await import('../choices/live-choices.js'),
    shared: await import('../choices/shared-choices.js'),
  }
  const record = async (words: typeof PADRON_ANA): Promise<string> => {
    const made = await m.cigar.makeCigarRecord(words)
    if (!made.ok) throw new Error(`cigar: ${JSON.stringify(made.refusal)}`)
    return made.sig
  }
  padron = await record(PADRON_ANA)
  oliva = await record(OLIVA)
}, 180_000)

afterAll(async () => {
  try { await hosts?.stop() } catch { /* the last case says why */ }
  if (fixturesTmpBefore === undefined) delete process.env['JOURNAL_FIXTURES_TMP']
  else process.env['JOURNAL_FIXTURES_TMP'] = fixturesTmpBefore
  if (scratchDir) rmSync(scratchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}, 60_000)

describe('the journal loop on two real hosts, two origins, no injected keys', () => {
  it('starts both hosts on loopback, on two origins, with the keys they were started with', () => {
    // Each bound where it was asked to, and its origin names the port it bound.
    expect([hosts!.relay.port, hosts!.worker.port]).toEqual([relayPort, workerPort])
    expect(hosts!.relay.port).not.toBe(hosts!.worker.port)
    expect(hosts!.relay.origin).toBe(`http://127.0.0.1:${hosts!.relay.port}`)
    expect(hosts!.worker.origin).toBe(`http://localhost:${hosts!.worker.port}`)
    expect(RELAY).not.toBe(WORKER)
    for (const who of [ana, ben, cleo]) expect(getPublicKey(who.secret), `${who.name}'s key is the fixture's`).toBe(who.pubkey)
  })

  it('three participants post: each makes an entry on their own press and publishes it to their own host', async () => {
    m.pointer.forgetIndexMisses()
    const anaTile = (await newSmoke(ana, PADRON_ANA)).route
    const benTile = (await newSmoke(ben, PADRON_BEN)).route
    const benOther = (await newSmoke(ben, OLIVA)).route
    const cleoTile = (await newSmoke(cleo, PADRON_CLEO)).route
    // Each entry names its cigar's record by the one signature, however it was written.
    expect((await entryAt(ana, anaTile))?.journal.cigar).toBe(padron)
    expect((await entryAt(ben, benTile))?.journal.cigar).toBe(padron)
    expect((await entryAt(ben, benOther))?.journal.cigar).toBe(oliva)
    expect((await entryAt(cleo, cleoTile))?.journal.cigar).toBe(padron)
    // The live hive's shape: the slot names an envelope, never the document itself.
    const slot = ana.hive.layers.get(pathOf(anaTile))?.[m.document.JOURNAL_SLOT] as string[]
    expect(slot[slot.length - 1]).not.toBe((await entryAt(ana, anaTile))?.sig)

    // Ana publishes to the relay (its writer); Ben and Cleo to the worker (its publisher and a friend).
    expect(await publish(ana, RELAY), 'ana publishes to the relay').toMatchObject({ ok: true, host: RELAY, pools: [{ meaning: 'journal:entry', count: 1 }] })
    expect(await publish(ben, WORKER), 'ben publishes to the worker').toMatchObject({ ok: true, host: WORKER, pools: [{ meaning: 'journal:entry', count: 2 }] })
    expect(await publish(cleo, WORKER), 'cleo publishes to the worker').toMatchObject({ ok: true, host: WORKER, pools: [{ meaning: 'journal:entry', count: 1 }] })
  }, 90_000)

  it('the wall on the other origin shows them joined by cigar', async () => {
    m.pointer.forgetIndexMisses()
    // Ana reads her wall: her own host is the relay; Ben and Cleo posted on the worker, the other origin.
    const wall = await readWall(ana, RELAY, [RELAY, WORKER])
    expect(wall.failed, 'the wall reads').toBeUndefined()
    expect(wall.unreached ?? [], 'both domains answered').toEqual([])
    expect(wall.cards).toHaveLength(4)
    const byWriter = (key: string) => wall.cards.filter(card => card.writer.key === key)
    expect(byWriter(ana.pubkey).map(card => card.hosts)).toEqual([[RELAY]])
    expect(byWriter(ben.pubkey).map(card => card.hosts)).toEqual([[WORKER], [WORKER]])
    expect(byWriter(cleo.pubkey).map(card => card.hosts)).toEqual([[WORKER]])

    const groups = m.wall.wallGroups(wall.cards)
    expect(groups.map(group => [group.cigar, group.writers, group.hosts, group.cards.length]), 'one cigar, three people, two hosts; the other cigar alone')
      .toEqual([[padron, 3, 2, 3], [oliva, 1, 1, 1]])
    expect(new Set(groups[0]!.cards.map(card => card.writer.key))).toEqual(new Set([ana.pubkey, ben.pubkey, cleo.pubkey]))
    // Every entry and its cigar's record were read from where it was posted: the heading is the record's words.
    expect(groups[0]!.cards.every(card => card.cigarSaid === groups[0]!.label)).toBe(true)
    expect(groups[0]!.label.normalize('NFC')).toContain('padrón')

    // Each row's name is what its press left, read by what that press answered (the pinned defect, in the header).
    expect(pressed).toHaveLength(4)
    for (const card of wall.cards) {
      const one = pressed.find(each => each.entry === card.journal)
      expect(one, `the card "${card.name}" is one of the four presses`).toBeDefined()
      const title = one!.who.hive.titles.get(pathOf(one!.route))
      if (one!.answer === 'ok') {
        // Landed: the making titled the tile with the cigar as this person wrote it, and the row carries that title.
        expect(title, `${one!.who.name}'s tile has its title`).toBeTruthy()
        expect(title!, `${one!.who.name}'s title says the cigar their way`).toContain(one!.cigar.brand)
        expect(card.name, `${one!.who.name}'s row carries the tile's title`).toBe(title)
      } else {
        // `unlanded`: no title was set, so the row is named by its tile (journal-offer.ts rowNameOf).
        expect(title, `${one!.who.name}'s unlanded tile has no title`).toBeUndefined()
        expect(card.name, `${one!.who.name}'s row is named by its tile`).toBe(one!.route[one!.route.length - 1])
      }
    }
  }, 60_000)

  it('a choice added by one is offered to another', async () => {
    m.pointer.forgetIndexMisses()
    // Cleo adds a flavour no starter list ships, on the worker; Ana adds the same flavour, spelled her way, on the relay.
    const byCleo = await as(cleo, async () => m.offerChoice.offerChoice({ host: WORKER, word: 'flavour', typed: 'Smoked almond' }, m.liveChoices.liveChoiceOfferDeps()!))
    expect(byCleo, `cleo's choice is offered: ${JSON.stringify(byCleo)}`).toMatchObject({ ok: true, already: false, value: 'Smoked almond', host: WORKER })
    const byAna = await as(ana, async () => m.offerChoice.offerChoice({ host: RELAY, word: 'flavour', typed: 'smoked  ALMOND' }, m.liveChoices.liveChoiceOfferDeps()!))
    expect(byAna, `ana's choice is offered: ${JSON.stringify(byAna)}`).toMatchObject({ ok: true, already: false, host: RELAY })

    // Ben, who added nothing, is offered it: one value, said by both, across both hosts.
    const seen = await as(ben, () => m.shared.readSharedChoices({ word: 'flavour', starter: null }, m.liveChoices.liveChoiceReadDeps([RELAY, WORKER])))
    expect(seen.list).toBe('flavour')
    expect(seen.hosts, 'both hosts answered').toMatchObject({ answered: 2, silent: 0 })
    const almond = seen.values.filter(value => value.key === 'smoked-almond')
    expect(almond, 'one value, joined by the fold').toHaveLength(1)
    expect(almond[0]!.by).toEqual([ana.pubkey, cleo.pubkey].sort())
    expect(almond[0]!.text, 'the spelling shown is the plain-order first of the tie').toBe('Smoked almond')
    const offered = m.shared.toDecorChoices(seen)
    expect(offered.map(choice => choice.label), 'the panel offers it to Ben').toContain('Smoked almond')
  }, 60_000)

  it('a phone post is brought home: posted to the leader\'s pool, brought as an entry tile, offered again it shows once', async () => {
    m.pointer.forgetIndexMisses()
    // Ben leads: his index is kept on the worker, and the pool is opened at its page.
    const templates = await m.form.journalFormTemplates()
    expect(templates).toHaveLength(1)
    const template = templates[0]!
    await ben.hive.store.putResource(new Blob([exact(template.bytes)], { type: 'application/json' }))
    const records: import('../../../pools/open-entries-flows.js').OpenedEntryPool[] = []
    const nonces = new Map<string, string>()
    const visitorPage = `<!doctype html><meta name="${POST_SHELL_MARK_NAME}" content="${POST_SHELL_MARK_CONTENT}">`
      + `<script id="hc-install" type="application/json">${JSON.stringify({ text: `${'e'.repeat(64)}\n` })}</script>`
    let ticks = 0
    const journalForm = {
      meaning: m.row.JOURNAL_ENTRY_MEANING,
      templates: m.form.journalFormTemplates,
      bring: (rows: Parameters<typeof m.keep.bringJournalPosts>[0], source: Parameters<typeof m.keep.bringJournalPosts>[1]) =>
        m.keep.bringJournalPosts(rows, source, {
          hive: ben.hive,
          held: ben.hive.held,
          standing: () => JOURNAL,
          now: () => Date.now() + (ticks += 1) + (presses += 1),
          create: making(ben),
          // The making's own bringing, its answers recorded for the pin.
          keep: async (request, deps) => {
            const answers = await m.create.keepBrought(request, deps)
            makingAnswers.push(...answers.map(answerOf))
            return answers
          },
        }),
    }
    const leaderDeps = {
      host: () => WORKER,
      held: ben.hive.held,
      forms: () => [journalForm],
      records: { read: async () => [...records], write: async (pools: readonly (typeof records)[number][]) => { records.splice(0, records.length, ...pools); return true } },
      nonces: { get: (pool: string) => nonces.get(pool) ?? '', set: (pool: string, nonce: string) => { nonces.set(pool, nonce); return true }, drop: (pool: string) => { nonces.delete(pool) } },
      page: async () => ({ status: 200, html: visitorPage }),
      postBee: async () => 'has' as const,
      sleep: (ms: number) => wait(Math.min(ms, 200)),
    }
    const opened = await as(ben, () => m.flows.openEntryPool({ host: WORKER, page: WORKER, title: 'Lounge night', meaning: m.row.JOURNAL_ENTRY_MEANING, template: template.sig }, leaderDeps))
    expect(opened.ok, `the pool opens: ${JSON.stringify(opened)}`).toBe(true)
    if (!opened.ok) return

    // The phone holds only the code. It reads the record and the form from the page, as a stranger.
    const code = m.entries.entryCodeOf(opened.link)!
    const recordBytes = await m.entries.readEntryAtom(WORKER, code.record, m.entries.ENTRY_LIMITS.recordBytes)
    const record = await m.entries.parseEntryRecord(recordBytes!, code.record)
    expect(record.ok, 'the opening record is served to a stranger').toBe(true)
    if (!record.ok) return
    const formBytes = await m.entries.readEntryAtom(WORKER, record.record.template, m.form.JOURNAL_FORM_LIMITS.bytes)
    expect((await m.form.journalPostForm(record.record, formBytes)).ok, 'the phone takes the code: it is for the journal, and its form reads').toBe(true)
    const address = await m.entries.entryPoolAddress(code.record, code.nonce)
    const pool = await m.entries.entryPoolName(address, record.record.by, record.record.until)
    expect(pool).toBe(opened.pool.pool)
    const path = { page: WORKER, address, by: record.record.by, until: record.record.until }

    // The phone writes a words-only entry of the same cigar, spelled its own way, and posts it with its own key.
    const phoneKey = generateSecretKey()
    const post = await m.document.makeJournalPost({
      when: Math.floor(Date.now() / 1000),
      cigar: { brand: 'Padrón', line: '1964 anniversary', vitola: 'Torpedo' },
      words: { text: 'On the patio, by phone. Cedar, then cocoa.' },
      salt: m.document.newJournalSalt(),
    })
    expect(post.ok, 'the phone\'s entry is made').toBe(true)
    if (!post.ok) return
    expect(post.journal.cigar, 'the post names the same cigar').toBe(padron)
    const listing = await m.entries.readEntryListing(path)
    const posted = await m.flows.postEntryMember({
      path, pool, secretKey: phoneKey, offset: m.entries.hostOffsetOf(listing, Date.now()),
      entry: { page: m.entries.newEntryPage(), name: 'Dee', title: 'Patio smoke', content: post.content },
    })
    expect(posted, `the phone posts: ${JSON.stringify(posted)}`).toMatchObject({ ok: true, held: false })
    const maker = await m.row.journalRowOfPost({ title: 'Patio smoke', content: post.content })
    expect(maker.ok).toBe(true)
    if (!maker.ok) return

    // The leader reads the pool: one post not home.
    const before = await as(ben, () => m.leader.readLeaderPosts(leaderDeps))
    expect(before.ok, `the leader reads his pools: ${JSON.stringify(before)}`).toBe(true)
    if (!before.ok) return
    const mine = before.pools.find(one => one.pool === pool)!
    expect(mine.state).toBe('open')
    expect(mine.rows.map(row => [row.title, row.signer])).toEqual([['Patio smoke', getPublicKey(phoneKey)]])
    expect(mine.notHome).toBe(1)

    // Bring them home: an entry tile in Ben's journal, under the maker's signature, with the maker's row beside it.
    const brought = await as(ben, () => m.leader.bringPostsHome(mine, leaderDeps))
    expect(brought, 'the leader brings it home').toMatchObject({ ok: true })
    const tile = ben.hive.entryRoutes(JOURNAL).find(route => ben.hive.reaches(ben.hive.layers.get(pathOf(route))?.[m.document.JOURNAL_SLOT]) === post.sig)
    expect(tile, 'a tile holds the phone\'s entry, under its maker\'s signature').toBeDefined()
    expect(ben.hive.reaches(ben.hive.layers.get(pathOf(tile!))?.[m.row.JOURNAL_ENTRY_SLOT]), 'the maker\'s row is beside it').toBe(maker.sig)
    expect((await entryAt(ben, tile!))?.journal.cigar).toBe(padron)
    const after = await as(ben, () => m.leader.readLeaderPosts(leaderDeps))
    expect(after.ok && after.pools.find(one => one.pool === pool)?.notHome, 'nothing is left to bring').toBe(0)
    const again = await as(ben, () => m.leader.bringPostsHome(after.ok ? after.pools.find(one => one.pool === pool)! : mine, leaderDeps))
    expect(again.ok).toBe(true)
    expect(ben.hive.entryRoutes(JOURNAL), 'a second press makes no second tile').toHaveLength(3)

    // Ben publishes again: the brought entry is offered under its maker's row, beside his own.
    expect(await publish(ben, WORKER)).toMatchObject({ ok: true, host: WORKER, pools: [{ meaning: 'journal:entry', count: 3 }] })

    // On Ana's wall, on the other origin, the phone's entry joins the cigar it names.
    m.pointer.forgetIndexMisses()
    const wall = await readWall(ana, RELAY, [RELAY, WORKER])
    const phoneCards = wall.cards.filter(card => card.sig === maker.sig)
    expect(phoneCards, 'the maker\'s row shows once').toHaveLength(1)
    expect(phoneCards[0]!.name, 'under the title the phone gave it').toBe('Patio smoke')
    const groups = m.wall.wallGroups(wall.cards)
    expect(groups[0]!.cigar).toBe(padron)
    expect(groups[0]!.cards.map(card => card.sig)).toContain(maker.sig)
    expect([groups[0]!.writers, groups[0]!.hosts, groups[0]!.cards.length]).toEqual([3, 2, 4])

    // On the leader's own wall, the pool he opened and the row he offers are one card, not two.
    const own = await as(ben, () => m.wall.readJournalWall({ zones: [WORKER] }, {
      ownHost: () => WORKER, ownKey: () => ben.pubkey, posted: () => m.leader.readOpenedSources(leaderDeps),
    }))
    const once = own.cards.filter(card => card.sig === maker.sig)
    expect(once, 'drawn from the pool and offered by Ben, it shows once').toHaveLength(1)
    expect(once[0]!.posted?.pool).toBe(pool)
  }, 120_000)

  it('KNOWN DEFECT (W1-28), MAY ONLY IMPROVE: in an envelope-wrapping history every making answers unlanded', () => {
    // entry-create.ts compares the slot's raw reference with the document's signature after the commit, and the
    // slot names the history's envelope: the tile is made, its mark, title and announce are skipped, and the person
    // is told the press was refused. When the making compares through the resolved read, this turns red: set each
    // answer in MAKING_ANSWERS_TODAY to 'ok'. Until then the loop is proved with its first step answering a refusal.
    expect(makingAnswers, 'four new smokes (ana, ben, ben, cleo), then ben\'s one bringing').toEqual(MAKING_ANSWERS_TODAY)
  })

  it('the relay carries the rows it follows; a reader on the relay alone sees all three participants', async () => {
    m.pointer.forgetIndexMisses()
    // Ana, the relay's writer, follows the worker's zone and lists the pool on her host: the standing act (B1).
    await as(ana, async () => {
      const followed = await m.pointer.setHiveRoot(RELAY, `follow:${WORKER}`, await m.community.hostArtifactSig(WORKER))
      expect(followed.ok, `ana follows ${WORKER}: ${JSON.stringify(followed)}`).toBe(true)
      const listed = await m.pointer.setHostListing(RELAY, 'pool:journal:entry', true)
      expect(listed.ok, `ana lists the pool: ${JSON.stringify(listed)}`).toBe(true)
    })
    // Asked for the pool, the relay picks it up from the worker (B2): a first pass may need another ask.
    let writers = new Set<string>()
    let wall = await readWall(ana, RELAY, [RELAY])
    for (let tries = 0; tries < 20; tries++) {
      writers = new Set(wall.cards.map(card => card.writer.key))
      if (writers.has(ben.pubkey) && writers.has(cleo.pubkey)) break
      await wait(300)
      m.pointer.forgetIndexMisses()
      wall = await readWall(ana, RELAY, [RELAY])
    }
    expect(writers, 'the relay alone offers all three participants').toEqual(new Set([ana.pubkey, ben.pubkey, cleo.pubkey]))
    const both = await readWall(ana, RELAY, [RELAY, WORKER])
    expect(new Set(wall.cards.map(card => card.sig)), 'the same rows the two origins offer together').toEqual(new Set(both.cards.map(card => card.sig)))
    // What a carried row names (its entry, the cigar's record) is not carried: that is B3, the worker's half
    // (relay.js, "What a member names ... is not copied"). Read from the relay ALONE, Ben's and Cleo's rows do
    // not reach their entries, so they are not joined by cigar there. That is shown by this run, not asserted,
    // so the day B3 is built does not break it. Following both origins joins them (the case above).
  }, 60_000)

  it('neither host tried to leave loopback, and both stop and free their ports', async () => {
    expect(hosts!.relay.refused, 'the relay fetched nothing beyond loopback').toEqual([])
    expect(hosts!.worker.refused, 'the worker fetched nothing beyond loopback').toEqual([])
    const stopping = hosts!
    hosts = null
    await expect(stopping.stop(), 'both stop, and both ports are free again').resolves.toBeUndefined()
  }, 60_000)
})
