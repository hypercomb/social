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
//   · For the waiting list (D-52): the page a visitor gets and the layer its
//     package names, the site's line in publications.json, and the address a
//     loopback zone does not give. The index, the pool, its members and the
//     hidden list are the worker's own.
//   · The journal's entry form is handed to the leader's controls with the
//     hive above, where the drone (offer/journal-offer.drone.ts) hands it the
//     live one.
//
// EVERY MAKING ANSWERS 'ok' (W1-FIX; pinned by W1-12 while it did not). A
// history that wraps slot references in meta envelopes, as the live one does
// and this model does, names the ENVELOPE in a tile's slot, never the
// document. The making once compared that raw reference with the document's
// signature and answered `unlanded` for a tile that had landed, so its mark,
// title and announce were skipped. It now reads the slot by the bytes it
// reaches (journal/entry/journal-store.ts `slotNames`), and a brought entry's
// maker's row is kept in the tile's own commit. This spec records what every
// making answered (MAKING_ANSWERS_TODAY, its own case: 'ok' on every press,
// never set back), and the wall case asks for the making's own title on
// every row it made.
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
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { POST_SHELL_MARK_CONTENT, POST_SHELL_MARK_NAME, healLegacyLayer, isMetaEnvelope, metaPayloadOf, type MetaEnvelope } from '@hypercomb/core'

// A host on this machine gives a creation no address of its own (publish-results.ts `implicitUrl`), as a real zone
// does: its path stands in, for the one case (D-52) that asks which page the journal is on.
vi.mock('../../../sharing/publish-results.js', async load => ({
  ...await load<typeof import('../../../sharing/publish-results.js')>(),
  doorsOfIndex: (manifest: { roots: Record<string, string> }, zone: string) => Object.keys(manifest.roots).filter(key => !key.includes(':'))
    .map(key => ({ name: key, segments: key.split('/'), lineageKey: key, zone, address: `http://${zone}/${key}`, at: 0 })),
}))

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
/** What the hive's registry holds beside these, for the case that drives code taking no deps. */
const services = new Map<string, unknown>()
;(globalThis as { ioc?: unknown }).ioc = {
  register: () => undefined,
  whenReady: () => undefined,
  get: (key: string): unknown => {
    if (services.has(key)) return services.get(key)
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

// ── the making's answers ────────────────────────────────────────────────────

type Made = import('../entry/entry-create.js').EntryCreated
const answerOf = (made: Made): string => made.ok ? 'ok' : made.refusal

/**
 * What the making answers on each press of this run, in order: four new smokes
 * (ana, ben, ben, cleo), then ben's one bringing. Every one is 'ok': the
 * making reads its landed tile by the bytes the slot reaches through the
 * history's envelope (see the header). Never set one back.
 */
const MAKING_ANSWERS_TODAY: readonly string[] = ['ok', 'ok', 'ok', 'ok', 'ok']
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
  // DecorationService.setTitle's own answer when a title is written.
  title: async (route: readonly string[], text: string) => { who.hive.titles.set(pathOf(route), text); return 'set' },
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
  // The press makes the tile and says so: the making read its landed tile by the bytes the slot reaches.
  expect(answer, `${who.name}'s press makes a tile: ${JSON.stringify(made)}`).toBe('ok')
  if (!made.ok) throw new Error(`${who.name}'s press was refused: ${made.refusal}`)
  const route = [...made.segments]
  expect(who.hive.committed.slice(before), `${who.name}'s tile is made in one commit`).toEqual([route])
  const entry = await entryAt(who, route)
  expect(entry, `${who.name}'s tile names an entry`).not.toBeNull()
  expect(entry!.sig, `${who.name}'s tile names the entry the making answered`).toBe(made.sig)
  expect(made.marked && made.titled, `${who.name}'s tile wears its mark and its title`).toBe(true)
  const one: Pressed = { who, route, cigar, entry: entry!.sig, answer }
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

    // Each row's name is the title its press gave the tile: the cigar as that person wrote it.
    expect(pressed).toHaveLength(4)
    for (const card of wall.cards) {
      const one = pressed.find(each => each.entry === card.journal)
      expect(one, `the card "${card.name}" is one of the four presses`).toBeDefined()
      expect(one!.answer, `${one!.who.name}'s press answered ok`).toBe('ok')
      const title = one!.who.hive.titles.get(pathOf(one!.route))
      expect(title, `${one!.who.name}'s tile has its title`).toBeTruthy()
      expect(title!, `${one!.who.name}'s title says the cigar their way`).toContain(one!.cigar.brand)
      expect(card.name, `${one!.who.name}'s row carries the tile's title`).toBe(title)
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
    // The making kept the row in the tile's own commit: the tile was committed once, never a second time for its row.
    expect(ben.hive.committed.filter(route => pathOf(route) === pathOf(tile!)), 'one commit names the entry and the row').toHaveLength(1)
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

  it('a visitor\'s entry waits sealed for the owner, who alone reads it, and is published or declined (D-52)', async () => {
    m.pointer.forgetIndexMisses()
    const { deskSend } = await import('../desk/desk-send.js')
    const waiting = await import('../desk/desk-waiting.js')
    const { visitorEntries } = await import('../entry/visitor-entries.js')
    const { nip44 } = await import('nostr-tools')
    const { EffectBus, POST_CODE_EFFECT, parsePostCode } = await import('@hypercomb/core')
    const origin = hosts!.worker.origin

    // The page a visitor gets, as the opening checks it: a visitor shell whose package carries the post form's bee.
    const bee = 'b'.repeat(64)
    const layer = utf8.encode(JSON.stringify({ bees: [bee], docs: { bees: { [bee]: { wakesOn: [POST_CODE_EFFECT] } } } }))
    const page = `<!doctype html><meta name="${POST_SHELL_MARK_NAME}" content="${POST_SHELL_MARK_CONTENT}">`
      + `<script id="hc-install" type="application/json">${JSON.stringify({ text: `${sha(layer)}\n` })}</script>`
    const real = globalThis.fetch
    const carried: string[] = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.split('?')[0] === `${origin}/cigar-journal`) return new Response(page)
      if (url.split('?')[0] === `${origin}/${sha(layer)}`) return new Response(exact(layer))
      if (url.split('?')[0] === `${origin}/publications.json`) {
        return Response.json({ sites: [{ host: WORKER, publishers: [{ pubkey: ben.pubkey, primary: true }] }] })
      }
      const answer = await real(input, init)
      if (url.startsWith(origin)) carried.push(await answer.clone().text())
      return answer
    }) as typeof fetch
    const had = Object.getOwnPropertyDescriptor(globalThis, 'location')
    Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin, host: WORKER } })

    /** The owner's own tab: their hive in the registry, their key opening what is sealed to it. */
    const docs = new Map<string, ArrayBuffer>()
    const asOwner = async <T>(run: () => Promise<T>): Promise<T> => {
      services.set('@diamondcoreprocessor.com/NostrSigner', {
        ...signerOf(ben),
        nip44Decrypt: async (peer: string, payload: string) => nip44.decrypt(payload, nip44.getConversationKey(ben.secret, peer)),
        nip44Encrypt: async (peer: string, text: string) => nip44.encrypt(text, nip44.getConversationKey(ben.secret, peer)),
      })
      services.set('@hypercomb.social/Store', {
        ...ben.hive.store, openPool: async (meaning: string) => meaning, getPool: async (meaning: string) => meaning,
        getPoolDoc: async (pool: string) => docs.get(pool) ?? null, putPoolDoc: async (pool: string, bytes: ArrayBuffer) => { docs.set(pool, bytes); return sha(new Uint8Array(bytes)) },
      })
      services.set('@diamondcoreprocessor.com/HistoryService', ben.hive.history)
      services.set('@diamondcoreprocessor.com/LayerCommitter', ben.hive.committer)
      services.set('@diamondcoreprocessor.com/HostSyncService', new Proxy(hostSync as object, {
        get: (held, key) => {
          if (key === 'publicHostDomain') return () => WORKER
          const value = Reflect.get(held, key, held) as unknown
          return typeof value === 'function' ? value.bind(held) : value
        },
      }))
      try { return await as(ben, run) } finally { services.clear() }
    }

    /** The visitor's tab: the entries on their device, and no key of the owner's. */
    const written = new Map<string, { sig: string; journal: unknown; text: string }>()
    const write = async (name: string, text: string): Promise<string[]> => {
      const made = await m.document.makeJournalPost({ when: 1_798_000_000, words: { text }, aspects: { strength: ['Full'] }, salt: m.document.newJournalSalt() })
      if (!made.ok) throw new Error('not made')
      written.set(name, { sig: made.sig, journal: made.journal, text })
      return ['cigar-journal', name]
    }
    const asVisitor = async <T>(run: () => Promise<T>): Promise<T> => {
      services.set('@revolucionstyle.com/JournalStore', {
        read: async (at: readonly string[]) => {
          const one = written.get(at[at.length - 1]!)
          return one ? { from: 'journal', wordsHeld: true, ...one } : { from: 'none' }
        },
      })
      deskSend.forget()
      m.pointer.forgetIndexMisses()
      try { return await run() } finally { services.clear() }
    }

    try {
      expect(await asVisitor(() => deskSend.takes()), 'a site takes nothing until its owner says so').toBeNull()
      expect(await asOwner(() => waiting.readWaiting(JOURNAL)), 'nor can its owner before the journal is on a page').toMatchObject({ state: 'unpublished' })

      const rootLayer = await ben.hive.store.putResource(new Blob(['{"name":"cigar-journal"}']))
      expect((await as(ben, () => m.pointer.setHiveRoot(WORKER, 'cigar-journal', rootLayer))).ok).toBe(true)
      expect(await asOwner(() => waiting.readWaiting(JOURNAL))).toMatchObject({ state: 'off', page: `${origin}/cigar-journal` })
      expect(await asOwner(() => waiting.takeEntries(JOURNAL, 'Entries'))).toEqual({ ok: true })
      expect(await asOwner(() => waiting.readWaiting(JOURNAL))).toMatchObject({ state: 'open', entries: [], closed: 0 })

      // The site alone lets nobody send: the code is in the owner's link, and the host is told none of it in the open.
      expect(await asVisitor(() => deskSend.takes()), 'without the link').toBeNull()
      const { link } = await asOwner(() => waiting.readWaiting(JOURNAL))
      const code = parsePostCode(new URL(link).hash)!
      expect(link).toBe(`${origin}/cigar-journal#post=${code.record}~${code.nonce}`)
      expect(carried.join('\n')).not.toContain(code.nonce)
      EffectBus.emit(POST_CODE_EFFECT, { record: code.record, nonce: 'f'.repeat(32) })
      expect(await asVisitor(() => deskSend.takes()), 'with a link that was guessed').toBeNull()

      // By the link they find it, send two, and change the first.
      EffectBus.emit(POST_CODE_EFFECT, code)
      expect(await asVisitor(() => deskSend.takes())).toBe(WORKER)

      // The AI is its owner's to open by the link, and to close.
      expect(await asVisitor(() => deskSend.asks())).toBeNull()
      expect(await asOwner(() => waiting.letEntriesAsk(JOURNAL, true))).toEqual({ ok: true })
      expect(await asVisitor(() => deskSend.asks())).toMatchObject({ by: ben.pubkey })
      expect(await asOwner(() => waiting.letEntriesAsk(JOURNAL, false))).toEqual({ ok: true })
      expect(await asVisitor(() => deskSend.asks())).toBeNull()
      expect(await asOwner(() => waiting.letEntriesAsk(JOURNAL, true))).toEqual({ ok: true })
      const first = await write('first', 'A secret of cedar'), second = await write('second', 'Another, of leather')
      expect(await asVisitor(() => deskSend.send(first))).toBe('sent')
      expect(await asVisitor(() => deskSend.send(second))).toBe('sent')
      expect(visitorEntries.sent(first)!.signer, 'two entries by one person do not say so').not.toBe(visitorEntries.sent(second)!.signer)
      await write('first', 'A secret of cedar and cocoa')
      expect(await asVisitor(() => deskSend.standing(first, written.get('first')!.sig))).toBe('changed')
      await wait(1100)
      expect(await asVisitor(() => deskSend.send(first))).toBe('sent')
      expect(await asVisitor(() => deskSend.standing(first, written.get('first')!.sig))).toBe('waiting')

      // The owner reads both; nobody reads a word of them from the host.
      const read = await asOwner(() => waiting.readWaiting(JOURNAL))
      expect(read.closed).toBe(0)
      expect(read.entries.map(one => one.said.words?.text).sort()).toEqual(['A secret of cedar and cocoa', 'Another, of leather'])
      expect(carried.join('\n')).not.toMatch(/secret of cedar|leather|cocoa/i)

      // Cleo has a host too, and answers the link with its name. Ben asks that name before he follows, and it must say she publishes there.
      const { replyWithHost } = await import('../../../pools/waiting-host.js')
      const { finalizeEvent } = await import('nostr-tools/pure')
      const cleoSigns = { signEvent: async (event: { kind: number; created_at: number; tags: string[][]; content: string }) => finalizeEvent(event, cleo.secret) }
      expect(await replyWithHost(link, 'cleo.example', cleoSigns)).toBe('sent')
      expect(await replyWithHost(link, 'ana.example', cleoSigns), 'she may say any name').toBe('sent')
      expect(await replyWithHost(link.replace(code.nonce, 'f'.repeat(32)), 'cleo.example', cleoSigns), 'but not without the link').not.toBe('sent')
      expect(carried.join('\n')).not.toMatch(/cleo\.example/)
      const answered = await asOwner(() => waiting.readWaiting(JOURNAL))
      expect(answered.hosts.map(one => one.host).sort()).toEqual(['ana.example', 'cleo.example'])
      expect([answered.entries.length, answered.closed], 'a reply is no entry, and none that would not open').toEqual([2, 0])
      expect(answered.hosts.every(one => one.key === cleo.pubkey)).toBe(true)
      for (const one of answered.hosts) expect(await asOwner(() => waiting.leaveHost(JOURNAL, one))).toEqual({ ok: true })
      expect((await asOwner(() => waiting.readWaiting(JOURNAL))).hosts).toEqual([])

      // Declined: off the list, and back on it.
      const leather = read.entries.find(one => one.said.words?.text.includes('leather'))!
      expect(await asOwner(() => waiting.setWaiting(JOURNAL, leather.row, false))).toEqual({ ok: true })
      expect((await asOwner(() => waiting.readWaiting(JOURNAL))).entries).toHaveLength(1)
      expect(await asVisitor(() => deskSend.standing(second))).toBe('seen')
      expect(await asOwner(() => waiting.setWaiting(JOURNAL, leather.row, true))).toEqual({ ok: true })

      // Published: a post that fails leaves it waiting, the next press finishes it, and one tile holds it.
      const cedar = read.entries.find(one => one.said.words?.text.includes('cedar'))!
      const tiles = ben.hive.entryRoutes(JOURNAL).length
      const posts: string[] = []
      expect(await asOwner(() => waiting.publishWaiting(JOURNAL, cedar, 'A secret of cedar', async () => false, making(ben)))).toMatchObject({ ok: false, kept: true })
      expect((await asOwner(() => waiting.readWaiting(JOURNAL))).entries).toHaveLength(2)
      expect(await asOwner(() => waiting.publishWaiting(JOURNAL, cedar, 'A secret of cedar', async at => { posts.push(pathOf(at)); return true }, making(ben)))).toEqual({ ok: true })
      expect(ben.hive.entryRoutes(JOURNAL)).toHaveLength(tiles + 1)
      expect((await entryAt(ben, posts[0]!.split('/')))?.sig, 'under its writer\'s own signature').toBe(written.get('first')!.sig)
      expect((await asOwner(() => waiting.readWaiting(JOURNAL))).entries.map(one => one.said.words?.text)).toEqual(['Another, of leather'])

      // It cannot begin again over one that waits; the visitor takes that one back.
      expect((await asOwner(() => waiting.takeEntries(JOURNAL, 'Entries'))).ok).toBe(false)
      await wait(1100)
      expect(await asVisitor(() => deskSend.takeBack(second))).toBe('back')
      expect(visitorEntries.sent(second)).toBeUndefined()
      expect((await asOwner(() => waiting.readWaiting(JOURNAL))).entries).toEqual([])

      // Stopped, nothing more is sent; begun again, a new list takes the place of the old.
      expect(await asOwner(() => waiting.stopEntries(JOURNAL))).toEqual({ ok: true })
      expect(await asVisitor(() => deskSend.takes())).toBeNull()
      expect(await asVisitor(() => deskSend.send(second))).toBe('closed')
      expect(await asOwner(() => waiting.takeEntries(JOURNAL, 'Entries'))).toEqual({ ok: true })
      expect(await asVisitor(() => deskSend.send(second)), 'the old link opens no new list').toBe('unreached')
      const again = await asOwner(() => waiting.readWaiting(JOURNAL))
      EffectBus.emit(POST_CODE_EFFECT, parsePostCode(new URL(again.link).hash))
      expect(await asVisitor(() => deskSend.asks()), 'nor is the AI open by it until its owner says so').toBeNull()
      expect(await asVisitor(() => deskSend.send(second))).toBe('sent')
      expect((await asOwner(() => waiting.readWaiting(JOURNAL))).entries).toHaveLength(1)
    } finally {
      globalThis.fetch = real
      if (had) Object.defineProperty(globalThis, 'location', had)
      else delete (globalThis as { location?: unknown }).location
    }
  }, 120_000)

  it('in an envelope-wrapping history every making answers ok: four new smokes, then one bringing', () => {
    // The slot names the history's envelope; the making reads it by the bytes it reaches, so a tile that landed is
    // answered made (W1-FIX closed what W1-12 pinned as 'unlanded'). Never set an answer back.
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
