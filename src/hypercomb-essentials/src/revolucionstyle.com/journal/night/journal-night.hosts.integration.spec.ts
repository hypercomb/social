// @vitest-environment node
//
// revolucionstyle.com/journal/night/journal-night.hosts.integration.spec.ts
//
// A LOUNGE NIGHT WITH THREE POSTERS, ON REAL HOSTS (W3-08; plan 9.4). The
// night's flows run over real HTTP against the two fixture hosts
// (scripts/journal-fixtures), two origins on this machine:
//
//   WORKER  hypercomb-relay/blossom-worker/worker.js over node:http,
//           http://localhost:<port>, bound to the zone `localhost` with ben as
//           its publisher and ana and cleo as friends. It is the night's
//           host: a meeting and its list are a host's own people's to put on
//           its calendar, and only a worker-shaped host keeps one.
//   RELAY   hypercomb-relay/relay.js as a child, http://127.0.0.1:<port>. It
//           keeps no calendar. Here it is the other origin: a reader who asks
//           it for the night is told there is none.
//
// What it proves, in the plan's words: an evening is an event with a room and
// its code, and the entries posted that night gather under it. Ben announces
// the night (the worker lists it on its calendar and opens its list), people
// say they are coming through the calendar's own bee, ben opens the room, and
// THREE PEOPLE EACH POST A SMOKE WITH THEIR OWN KEY: ana and cleo with the
// fixture keys, and Dee from a phone with a key made in memory. The leader and
// a guest holding the code read all three under the night, joined by cigar. A
// reader without the code reads the meeting and not the smokes. Then the
// night is kept: the three come home as entry tiles and the kept record names
// them, so anyone reads which smokes were that night's.
//
// NO INJECTED KEYS. Everyone signs through the hive's own signer seam, one at
// a time (`as`). Nothing is told who posted: the room is read through the
// host's own listing.
//
// WHAT IS STOOD IN FOR, AND WHY (the same as journal/loop's spec):
//   · Each participant's hive (history, store, committer) is a model in
//     memory, in the live hive's shape (meta envelopes by core's own healer).
//   · The leader's page check (`page`, `postBee`): no visitor shell is built
//     here, so the page a phone would get is stood in for, mark included.
//   · The leader's record and nonce stores, and the code's window (there is
//     no screen here; what would be shown is recorded).
//   · The journal's entry form is handed to the leader's deps with the hive
//     above, where the offer drone hands it the live one.
//
// NOT PROVEN HERE: the public `calendar:events` listing. A host lists it only
// when its operator says so (`hosts list calendar:events`), which the fixture
// worker is not started with; the spec looks into the worker's own store to
// see that the meeting is kept under it.
//
// Loopback only. The hosts refuse any fetch that would leave this machine,
// and so does this spec's own `fetch`: every request the client code makes is
// checked, and the last case asks that none was turned away.
//
// Run from src/:  npx vitest run hypercomb-essentials/src/revolucionstyle.com/journal/night/journal-night.hosts.integration.spec.ts
// Ports: two the system is not using when the spec starts (the fixtures'
// `freePort`), so it runs in a full suite beside any seat's hosts. To pin
// them (seat W3-08 is relay 4492, worker 4692), set JOURNAL_NIGHT_RELAY_PORT /
// JOURNAL_NIGHT_WORKER_PORT.

import { createHash } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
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
interface WorkerFixtureHost extends FixtureHost {
  /** The worker's stand-in store, to look into. */
  readonly bindings: { readonly CONTENT: { head(key: string): Promise<unknown> } }
}
interface FixtureHosts { readonly relay: FixtureHost; readonly worker: WorkerFixtureHost; stop(): Promise<void> }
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
const RELAY_PORT_ASKED = Number(process.env['JOURNAL_NIGHT_RELAY_PORT']) || 0
const WORKER_PORT_ASKED = Number(process.env['JOURNAL_NIGHT_WORKER_PORT']) || 0

// ── this spec's own fence: the client code asks loopback, or it is turned away ──

const realFetch = globalThis.fetch
/** Every address the client code asked that is not on this machine: turned away, never sent. */
const turnedAway: string[] = []
/** How many requests were let through, so the fence is known to have been in the way. */
let letThrough = 0
const fencedFetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  let name = ''
  try { name = new URL(url).hostname } catch { /* not an address: turned away below */ }
  if (name !== 'localhost' && name !== '127.0.0.1') {
    turnedAway.push(url)
    throw new TypeError(`this spec asks loopback only: ${url}`)
  }
  letThrough++
  return realFetch(input, init)
}) as typeof fetch

// ── a participant's hive, in memory, in the live hive's shape ───────────────

/** Larger than this, a resource is never read as an envelope (the runtime Store's bound). */
const META_MAX = 64 * 1024

class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  readonly heap = new Map<string, Uint8Array>()
  readonly titles = new Map<string, string>()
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
    getLayerBySig: async (_sig: string): Promise<Record<string, unknown> | null> => null,
    commitLayer: async (): Promise<string> => { throw new Error('nothing here commits a layer directly') },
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

  /** The commit: every slot reference wrapped by core's own healer, as HistoryService.commitLayer wraps it. */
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

const RSVP_DRONE_KEY = '@diamondcoreprocessor.com/RsvpDrone'
let current: Actor | null = null
let hostSync: unknown = null
/** The calendar's own bee, kept when its file registers it. */
let rsvpDrone: unknown = null
;(globalThis as { ioc?: unknown }).ioc = {
  register: (key: string, value: unknown) => { if (key === RSVP_DRONE_KEY) rsvpDrone = value },
  whenReady: () => undefined,
  get: (key: string): unknown => {
    if (key === '@diamondcoreprocessor.com/NostrSigner') return current ? signerOf(current) : undefined
    if (key === '@hypercomb.social/Store') return current?.hive.store
    if (key === '@diamondcoreprocessor.com/HostSyncService') return hostSync
    if (key === RSVP_DRONE_KEY) return rsvpDrone ?? undefined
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
  event: typeof import('../../../calendar/event.js')
  entries: typeof import('../../../pools/open-entries.js')
  flows: typeof import('../../../pools/open-entries-flows.js')
  cigar: typeof import('../../cigar/cigar-record.js')
  document: typeof import('../entry/journal-document.js')
  row: typeof import('../entry/journal-row.js')
  form: typeof import('../offer/journal-form.js')
  keep: typeof import('../keep/journal-keep.js')
  post: typeof import('../post/journal-post-entry.js')
  night: typeof import('./journal-night.js')
  nightFlows: typeof import('./journal-night-flows.js')
}
let m: Modules

// ── the world ───────────────────────────────────────────────────────────────

/** The journal the night belongs to, and where its smokes come home. */
const JOURNAL = ['cigar-journal']
const NIGHT_TITLE = 'Friday at the lounge'
const NIGHT_WHERE = 'Casa de Humo, the back room'
/** One cigar, written two ways: the record folds them to one signature. */
const PADRON_ANA = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }
const PADRON_DEE = { brand: 'PADRÓN', line: '1964 anniversary', vitola: 'torpedo' }
/** Another, written by one poster only. */
const OLIVA = { brand: 'Oliva', line: 'Serie V Melanio', vitola: 'Figurado' }

let fixtures: FixtureLib
let hosts: FixtureHosts | null = null
let scratchDir = ''
let fixturesTmpBefore: string | undefined
let ana: Actor, ben: Actor, cleo: Actor, dee: Actor
let relayPort = 0
let workerPort = 0
let RELAY = ''
let WORKER = ''
let padron = ''
let oliva = ''

/** What the run learns as it goes: each case builds on the one before. */
let nightSig = ''
let nightRecord: import('../../../calendar/event.js').EventRecord | null = null
let roomLink = ''
let room: import('../../../pools/open-entries-flows.js').OpenedEntryPool | null = null
/** The three smokes posted, by who posted them: the entry's signature and the poster's key. */
const posted: { who: string; signer: string; entry: string; cigar: string }[] = []
/** What the code's window would have shown. */
const shown: { link: string; title: string; until: number; open: boolean }[] = []

/** The leader's own deps: what a tab's drone would hand the flows, with ben's hive behind them. */
const records: import('../../../pools/open-entries-flows.js').OpenedEntryPool[] = []
const nonces = new Map<string, string>()
let ticks = 0
const leaderDeps = (): import('./journal-night-flows.js').JournalNightDeps => {
  const visitorPage = `<!doctype html><meta name="${POST_SHELL_MARK_NAME}" content="${POST_SHELL_MARK_CONTENT}">`
    + `<script id="hc-install" type="application/json">${JSON.stringify({ text: `${'e'.repeat(64)}\n` })}</script>`
  const journalForm = {
    meaning: m.row.JOURNAL_ENTRY_MEANING,
    templates: m.form.journalFormTemplates,
    bring: (rows: Parameters<typeof m.keep.bringJournalPosts>[0], source: Parameters<typeof m.keep.bringJournalPosts>[1]) =>
      m.keep.bringJournalPosts(rows, source, {
        hive: ben.hive,
        held: ben.hive.held,
        standing: () => JOURNAL,
        now: () => Date.now() + (ticks += 1),
        create: {
          takenAt: ben.hive.takenAt,
          traits: () => ['cigar', 'scroll', 'flavour'],
          mark: async () => undefined,
          title: async (route: readonly string[], text: string) => { ben.hive.titles.set(pathOf(route), text); return 'set' },
          locale: () => 'en',
          readonly: () => false,
          announce: () => undefined,
        },
      }),
  }
  return {
    host: () => WORKER,
    held: ben.hive.held,
    forms: () => [journalForm],
    records: { read: async () => [...records], write: async pools => { records.splice(0, records.length, ...pools); return true } },
    nonces: { get: pool => nonces.get(pool) ?? '', set: (pool, nonce) => { nonces.set(pool, nonce); return true }, drop: pool => { nonces.delete(pool) } },
    page: async () => ({ status: 200, html: visitorPage }),
    postBee: async () => 'has' as const,
    sleep: ms => wait(Math.min(ms, 200)),
    showCode: (link, title, until, open) => { shown.push({ link, title, until, open }); return true },
  }
}
/** A device that holds no room's code: a guest's, or a reader's. */
const readerDeps = (): import('./journal-night-flows.js').JournalNightDeps => ({
  records: { read: async () => [], write: async () => true },
  nonces: { get: () => '', set: () => true, drop: () => undefined },
})

/** Post one smoke to the night's room as a phone does: holding only the code, with the poster's own key. */
async function postSmoke(who: Actor, name: string, cigar: typeof PADRON_ANA, lines: string): Promise<string> {
  const code = m.entries.entryCodeOf(roomLink)!
  const recordBytes = await m.entries.readEntryAtom(WORKER, code.record, m.entries.ENTRY_LIMITS.recordBytes)
  const record = await m.entries.parseEntryRecord(recordBytes!, code.record)
  expect(record.ok, `${name} reads the room's opening record as a stranger`).toBe(true)
  if (!record.ok) throw new Error('the opening record did not read')
  const formBytes = await m.entries.readEntryAtom(WORKER, record.record.template, m.form.JOURNAL_FORM_LIMITS.bytes)
  const form = await m.form.journalPostForm(record.record, formBytes)
  expect(form.ok, `${name}'s phone takes the code: it is for the journal, and its form reads`).toBe(true)
  if (!form.ok) throw new Error('the form did not read')
  const address = await m.entries.entryPoolAddress(code.record, code.nonce)
  const pool = await m.entries.entryPoolName(address, record.record.by, record.record.until)
  const path = { page: WORKER, address, by: record.record.by, until: record.record.until }
  const built = await m.post.journalPostEntry(form.form, { name, cigar, aspects: { flavour: 'cedar, cocoa' }, lines }, {
    when: Math.floor(Date.now() / 1000), salt: m.document.newJournalSalt(),
  })
  expect(built.ok, `${name}'s smoke is made: ${JSON.stringify(built)}`).toBe(true)
  if (!built.ok) throw new Error('the smoke was not made')
  const listing = await m.entries.readEntryListing(path)
  const sent = await m.flows.postEntryMember({
    path, pool, secretKey: who.secret, offset: m.entries.hostOffsetOf(listing, Date.now()),
    entry: { page: m.entries.newEntryPage(), name: built.name, title: built.title, content: built.content },
  })
  expect(sent, `${name} posts: ${JSON.stringify(sent)}`).toMatchObject({ ok: true, held: false })
  posted.push({ who: name, signer: who.pubkey, entry: built.sig, cigar: built.cigar ?? '' })
  return built.sig
}

beforeAll(async () => {
  fixtures = await loadFixtures()
  scratchDir = join(fixtures.paths.REPO_TMP, 'W3-08', `night-${process.pid}`)
  rmSync(scratchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  // The fixtures keep their keys and the worker's bundle under this spec's own scratch folder for as long as it runs.
  fixturesTmpBefore = process.env['JOURNAL_FIXTURES_TMP']
  process.env['JOURNAL_FIXTURES_TMP'] = scratchDir
  const keys = fixtures.keys.fixtureKeys().keys
  relayPort = RELAY_PORT_ASKED || await fixtures.hosts.freePort()
  workerPort = WORKER_PORT_ASKED || await fixtures.hosts.freePort()
  for (let draws = 0; workerPort === relayPort && !WORKER_PORT_ASKED && draws < 10; draws++) workerPort = await fixtures.hosts.freePort()
  hosts = await fixtures.hosts.startFixtureHosts({ relayPort, workerPort, keys, dir: join(scratchDir, 'run'), carryTtlMs: 500 })
  RELAY = hosts.relay.zone
  WORKER = hosts.worker.zone
  ana = actorOf(fixtures.keys.keyNamed(keys, 'ana'))
  ben = actorOf(fixtures.keys.keyNamed(keys, 'ben'))
  cleo = actorOf(fixtures.keys.keyNamed(keys, 'cleo'))
  // Dee is nobody's person: a phone with a key made in memory, as a phone page makes one.
  const phone = generateSecretKey()
  dee = { name: 'dee', secret: phone, pubkey: getPublicKey(phone), hive: new Hive() }

  // From here every request the client code makes is checked.
  globalThis.fetch = fencedFetch
  hostSync = (await import('../../../sharing/host-sync.service.js')).hostSyncService
  // The calendar's own bee: its file registers it, and the night's joining finds it where the hive would.
  await import('../../../calendar/rsvp.drone.js')
  m = {
    pointer: await import('../../../sharing/hive-pointer.js'),
    event: await import('../../../calendar/event.js'),
    entries: await import('../../../pools/open-entries.js'),
    flows: await import('../../../pools/open-entries-flows.js'),
    cigar: await import('../../cigar/cigar-record.js'),
    document: await import('../entry/journal-document.js'),
    row: await import('../entry/journal-row.js'),
    form: await import('../offer/journal-form.js'),
    keep: await import('../keep/journal-keep.js'),
    post: await import('../post/journal-post-entry.js'),
    night: await import('./journal-night.js'),
    nightFlows: await import('./journal-night-flows.js'),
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
  globalThis.fetch = realFetch
  if (fixturesTmpBefore === undefined) delete process.env['JOURNAL_FIXTURES_TMP']
  else process.env['JOURNAL_FIXTURES_TMP'] = fixturesTmpBefore
  if (scratchDir) rmSync(scratchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}, 60_000)

describe('a lounge night on real hosts: an evening with a room, its code, and three posters', () => {
  it('starts both hosts on loopback, on two origins, with the keys they were started with', () => {
    expect([hosts!.relay.port, hosts!.worker.port]).toEqual([relayPort, workerPort])
    expect(hosts!.relay.origin).toBe(`http://127.0.0.1:${hosts!.relay.port}`)
    expect(hosts!.worker.origin).toBe(`http://localhost:${hosts!.worker.port}`)
    expect(RELAY).not.toBe(WORKER)
    for (const who of [ana, ben, cleo]) expect(getPublicKey(who.secret), `${who.name}'s key is the fixture's`).toBe(who.pubkey)
    expect([ana.pubkey, ben.pubkey, cleo.pubkey], 'Dee is nobody the host knows').not.toContain(dee.pubkey)
  })

  it('ben announces the night: the meeting is on the host\'s calendar, its list is open, and his index names it a lounge night', async () => {
    m.pointer.forgetIndexMisses()
    // Tonight, the whole evening: the room will end tomorrow at noon, whenever this runs.
    const today = m.event.localDate()
    const ask = { host: WORKER, series: JOURNAL[0]!, title: NIGHT_TITLE, date: today, time: '00:00', ends: '23:59', where: NIGHT_WHERE }
    const made = await as(ben, () => m.nightFlows.announceNight(ask, leaderDeps()))
    expect(made.ok, `the night is announced: ${JSON.stringify(made)}`).toBe(true)
    if (!made.ok) return
    nightSig = made.event
    nightRecord = made.record
    // A machine on loopback is its own door: people join, and the room opens, at the worker itself.
    expect(made).toMatchObject({ host: WORKER, door: WORKER, already: false })
    expect(made.record).toMatchObject({ kind: 'event', title: NIGHT_TITLE, type: 'Lounge night', date: today, time: '00:00', ends: '23:59', where: NIGHT_WHERE, series: JOURNAL[0], host: WORKER })

    // A stranger reads the meeting from the host by its signature: the calendar's own record.
    const served = await m.entries.readEntryAtom(WORKER, nightSig, m.event.EVENT_MAX_BYTES)
    expect(served && sha(served), 'the host serves the record under its hash').toBe(nightSig)
    expect(m.event.parseEvent(new TextDecoder().decode(served!))).toEqual(made.record)

    // The worker took ben's word: the meeting is kept under its calendar, and the list of who is coming is open.
    // It notes an index after it has answered the write, so the look waits for it.
    const calendar = sha(utf8.encode(m.event.EVENTS_POOL))
    expect(await m.event.eventsPoolAddress(), 'the calendar\'s address is the hash of its meaning').toBe(calendar)
    const lists = sha(utf8.encode(m.event.RSVP_POOLS))
    const list = await m.event.rsvpPoolAddress(nightSig)
    await vi.waitFor(async () => {
      expect(await hosts!.worker.bindings.CONTENT.head(`${calendar}/${nightSig}`), 'the meeting is on the host\'s calendar').toBeTruthy()
      expect(await hosts!.worker.bindings.CONTENT.head(`${lists}/${list}`), 'its list is open').toBeTruthy()
    }, { timeout: 10_000, interval: 50 })

    // His signed index names it three ways, and the third makes it a lounge night with no room yet.
    const index = await m.pointer.fetchHiveIndex(WORKER, ben.pubkey, undefined, { fresh: true })
    expect(index.ok, 'ben\'s index reads').toBe(true)
    if (!index.ok) return
    expect(index.manifest.roots).toMatchObject({ [`event:${nightSig}`]: nightSig, [`rsvp:${nightSig}`]: nightSig, [m.night.nightIndexKey(nightSig)]: nightSig })
    expect(m.night.nightsOfRoots(index.manifest.roots)).toEqual([{ event: nightSig, listed: true, list: true, room: null, kept: null }])

    // Said again, it is the night already there: no second meeting.
    const again = await as(ben, () => m.nightFlows.announceNight(ask, leaderDeps()))
    expect(again).toMatchObject({ ok: true, event: nightSig, already: true })
  }, 90_000)

  it('people say they are coming through the calendar\'s own bee: two of the host\'s friends and a stranger', async () => {
    m.pointer.forgetIndexMisses()
    const join = (who: Actor, name: string, going: 'yes' | 'here') =>
      as(who, () => m.nightFlows.joinNight({ event: nightSig, door: nightRecord!.host, title: NIGHT_TITLE, name, going }, readerDeps()))
    const byAna = await join(ana, 'Ana', 'yes')
    expect(byAna, `ana is coming: ${JSON.stringify(byAna)}`).toMatchObject({ ok: true, going: 'yes', said: `Ana is coming to “${NIGHT_TITLE}”.` })
    expect(await join(dee, 'Dee', 'yes'), 'a stranger may say so too').toMatchObject({ ok: true, going: 'yes' })
    expect(await join(cleo, 'Cleo', 'yes')).toMatchObject({ ok: true })
    // A claim is dated to the second, and the newest stands: Cleo arrives a moment later.
    await wait(1_100)
    expect(await join(cleo, 'Cleo', 'here')).toMatchObject({ ok: true, going: 'here', said: `Cleo is here at “${NIGHT_TITLE}”.` })

    // Anyone reads the night by the leader's key: the meeting and who is coming. There is no room yet.
    const read = await as(ana, () => m.nightFlows.readNight({ host: WORKER, event: nightSig, by: ben.pubkey }, readerDeps()))
    expect(read.ok, `ana reads ben's night: ${JSON.stringify(read)}`).toBe(true)
    if (!read.ok) return
    expect(read.room).toBeNull()
    expect(new Set(read.gathering.coming.map(one => one.who))).toEqual(new Set(['Ana', 'Dee', 'Cleo']))
    expect(read.gathering.here.map(one => one.who)).toEqual(['Cleo'])
    expect(new Set(read.gathering.coming.map(one => one.signer)), 'each claim is its own signer\'s').toEqual(new Set([ana.pubkey, dee.pubkey, cleo.pubkey]))
    expect(read.gathering.posts).toEqual([])

    // The list of nights on the host says the same, in one read.
    const nights = await as(ben, () => m.nightFlows.readNights({ host: WORKER, counts: true }, leaderDeps()))
    expect(nights).toMatchObject({ ok: true, unread: 0, nights: [{ event: nightSig, coming: 3, room: null }] })
  }, 60_000)

  it('ben opens the night\'s room: an entry pool for journal posts at the night\'s door, and its code goes up', async () => {
    m.pointer.forgetIndexMisses()
    const opened = await as(ben, () => m.nightFlows.openNightRoom({ host: WORKER, event: nightSig }, leaderDeps()))
    expect(opened.ok, `the room opens: ${JSON.stringify(opened)}`).toBe(true)
    if (!opened.ok) return
    room = opened.room
    roomLink = opened.link
    // It ends the morning after the night, by the night's own hours.
    const ends = m.night.nightRoomUntil(m.night.nightSpan(nightRecord!), Math.floor(Date.now() / 1000))
    expect(ends.ok && ends.until).toBe(opened.room.until)
    expect(opened.room).toMatchObject({ host: WORKER, title: NIGHT_TITLE })
    expect(m.entries.entryPageUrl(opened.room.page), 'the room is at the night\'s door').toBe(`http://${WORKER}/`)
    expect(shown).toEqual([{ link: roomLink, title: NIGHT_TITLE, until: opened.room.until, open: true }])

    // The room is the pool's own public record, served to a stranger: for the journal, with the journal's form.
    const code = m.entries.entryCodeOf(roomLink)!
    expect(code.record).toBe(opened.room.record)
    const record = await m.entries.parseEntryRecord((await m.entries.readEntryAtom(WORKER, code.record, m.entries.ENTRY_LIMITS.recordBytes))!, code.record)
    expect(record.ok && record.record).toMatchObject({ meaning: m.row.JOURNAL_ENTRY_MEANING, title: NIGHT_TITLE, by: ben.pubkey, until: opened.room.until })

    // The index ties the three names: the night's key now names the room's record, which the pool's key names too.
    const index = await m.pointer.fetchHiveIndex(WORKER, ben.pubkey, undefined, { fresh: true })
    expect(index.ok && m.night.nightsOfRoots(index.manifest.roots)).toEqual([
      { event: nightSig, listed: true, list: true, room: { record: opened.room.record, pool: opened.room.pool, state: 'open' }, kept: null },
    ])

    // A second press opens nothing: the room is answered as it stands.
    const again = await as(ben, () => m.nightFlows.openNightRoom({ host: WORKER, event: nightSig }, leaderDeps()))
    expect(again).toMatchObject({ ok: true, already: true, link: roomLink, room: { pool: opened.room.pool } })
    expect(records, 'one room is remembered').toHaveLength(1)
  }, 120_000)

  it('three people post a smoke that night, each with their own key, holding only the code', async () => {
    const byAna = await postSmoke(ana, 'Ana', PADRON_ANA, 'Front table, first of the night. Cedar, then cocoa.')
    const byCleo = await postSmoke(cleo, 'Cleo', OLIVA, 'By the window. Pepper up front, leather after.')
    const byDee = await postSmoke(dee, 'Dee', PADRON_DEE, 'On the patio, by phone. The same stick as Ana, I think.')
    expect(new Set([byAna, byCleo, byDee]).size, 'three entries').toBe(3)
    expect(new Set(posted.map(one => one.signer)), 'three keys').toEqual(new Set([ana.pubkey, cleo.pubkey, dee.pubkey]))
    // Ana and Dee wrote one cigar two ways: the record folds them to one signature.
    expect(posted.map(one => one.cigar)).toEqual([padron, oliva, padron])
  }, 90_000)

  it('the leader reads the night: who came, and the three smokes gathered under it, joined by cigar', async () => {
    m.pointer.forgetIndexMisses()
    m.post.forgetRoomPosts()
    const read = await as(ben, () => m.nightFlows.readNight({ host: WORKER, event: nightSig }, leaderDeps()))
    expect(read.ok, `ben reads his night: ${JSON.stringify(read)}`).toBe(true)
    if (!read.ok) return
    expect(read.room).toMatchObject({ record: room!.record, pool: room!.pool, state: 'open', read: true, hostState: 'open', code: roomLink })
    const g = read.gathering
    expect(g.event).toBe(nightSig)
    expect(g.record.title).toBe(NIGHT_TITLE)
    expect(g.posters, 'three people posted').toBe(3)
    expect(g.posts).toHaveLength(3)
    expect(g.unread).toBe(0)
    expect(new Set(g.posts.map(post => post.signer))).toEqual(new Set([ana.pubkey, cleo.pubkey, dee.pubkey]))
    expect(new Set(g.posts.map(post => post.label))).toEqual(new Set(['Ana', 'Cleo', 'Dee']))
    expect(g.entries, 'the entries the night holds, by signature').toEqual(posted.map(one => one.entry).sort())
    // Joined by cigar: the Padrón two people smoked first, then the Oliva.
    expect(g.cigars.map(group => [group.cigar, group.posters, group.posts.length])).toEqual([[padron, 2, 2], [oliva, 1, 1]])
    expect(g.cigars[0]!.said.toLowerCase()).toContain('1964')
    expect(new Set(g.cigars[0]!.posts.map(post => post.label))).toEqual(new Set(['Ana', 'Dee']))
    // And the people: three said they were coming, one is here.
    expect(g.coming).toHaveLength(3)
    expect(g.here.map(one => one.who)).toEqual(['Cleo'])
    expect(read.said).toBe(`“${NIGHT_TITLE}”. Coming: 3. Here: 1. Smokes posted: 3, from people: 3.`)
  }, 60_000)

  it('a guest holding the code reads the same night; a reader without it reads the meeting and not the smokes', async () => {
    m.pointer.forgetIndexMisses()
    // Dee has only the link she scanned: the room, the night that names it, and everything under it.
    const byCode = await as(dee, () => m.nightFlows.readNightByCode(roomLink, readerDeps()))
    expect(byCode.ok, `dee reads the night from its code: ${JSON.stringify(byCode)}`).toBe(true)
    if (!byCode.ok) return
    expect(byCode).toMatchObject({ by: ben.pubkey, night: { event: nightSig } })
    expect(byCode.gathering.posters).toBe(3)
    expect(byCode.gathering.entries).toEqual(posted.map(one => one.entry).sort())
    expect(byCode.gathering.cigars.map(group => [group.cigar, group.posters])).toEqual([[padron, 2], [oliva, 1]])
    expect(byCode.gathering.coming).toHaveLength(3)

    // Ana names the leader's key and the night, and holds no code: the room is there, its smokes are not hers to read.
    const apart = await as(ana, () => m.nightFlows.readNight({ host: WORKER, event: nightSig, by: ben.pubkey }, readerDeps()))
    expect(apart).toMatchObject({ ok: true, room: { state: 'open', read: false, code: '', rows: [] }, kept: null })
    expect(apart.ok && apart.gathering.posts).toEqual([])
    expect(apart.ok && apart.gathering.coming).toHaveLength(3)

    // A code that names the room with another nonce reads nothing from it.
    const forged = m.entries.entryCodeLink(room!.page, room!.record, 'f'.repeat(32))
    expect(await as(dee, () => m.nightFlows.readNightByCode(forged, readerDeps()))).toMatchObject({ ok: true, room: { read: false }, gathering: { posts: [] } })

    // The other origin keeps no such night: asked there, a reader is told so.
    const elsewhere = await as(ana, () => m.nightFlows.readNight({ host: RELAY, event: nightSig, by: ben.pubkey }, readerDeps()))
    expect(elsewhere).toMatchObject({ ok: false, refusal: 'unknown' })
  }, 60_000)

  it('the night is kept: the three smokes come home as entry tiles, and a record on the host names them', async () => {
    m.pointer.forgetIndexMisses()
    const kept = await as(ben, () => m.nightFlows.keepNight({ host: WORKER, event: nightSig }, leaderDeps()))
    expect(kept.ok, `the night is kept: ${JSON.stringify(kept)}`).toBe(true)
    if (!kept.ok) return
    const entries = posted.map(one => one.entry).sort()
    expect(kept).toMatchObject({ event: nightSig, entries, brought: 3 })
    expect(kept.unbrought, 'every smoke came home').toBeUndefined()

    // Each is an entry tile in ben's journal, under its maker's own signature.
    const tiles = ben.hive.entryRoutes(JOURNAL)
    expect(tiles).toHaveLength(3)
    const home = tiles.map(route => ben.hive.reaches(ben.hive.layers.get(pathOf(route))?.[m.document.JOURNAL_SLOT])).sort()
    expect(home).toEqual(entries)

    // The kept record is on the host, reads strictly, and ben's index names it under the night.
    const bytes = await m.entries.readEntryAtom(WORKER, kept.kept, m.night.NIGHT_LIMITS.keptBytes)
    const record = await m.night.parseNightKept(bytes!, kept.kept)
    expect(record.ok && record.kept).toEqual({ event: nightSig, room: room!.record, entries })
    const index = await m.pointer.fetchHiveIndex(WORKER, ben.pubkey, undefined, { fresh: true })
    expect(index.ok && index.manifest.roots[m.night.nightKeptIndexKey(nightSig)]).toBe(kept.kept)

    // Anyone now reads which smokes were that night's, with no code: by the leader's key alone.
    m.pointer.forgetIndexMisses()
    const read = await as(ana, () => m.nightFlows.readNight({ host: WORKER, event: nightSig, by: ben.pubkey }, readerDeps()))
    expect(read).toMatchObject({ ok: true, kept: { sig: kept.kept, entries }, room: { read: false } })
    // So a wall's cards are joined to the night by the entry each names, never by a clock.
    const cards = [...tiles.map(route => ({ journal: ben.hive.reaches(ben.hive.layers.get(pathOf(route))?.[m.document.JOURNAL_SLOT])!, name: pathOf(route) })), { journal: 'a'.repeat(64), name: 'another night' }]
    expect(m.night.nightCards(cards, read.ok && read.kept ? read.kept.entries : [])).toHaveLength(3)

    // Kept again with nothing new, it is the same record and no smoke is brought twice.
    const again = await as(ben, () => m.nightFlows.keepNight({ host: WORKER, event: nightSig }, leaderDeps()))
    expect(again).toMatchObject({ ok: true, kept: kept.kept })
    expect(ben.hive.entryRoutes(JOURNAL), 'a second keeping makes no second tile').toHaveLength(3)
  }, 120_000)

  it('ben closes the room: it takes no more smokes, and the night still shows the three', async () => {
    m.pointer.forgetIndexMisses()
    const closed = await as(ben, () => m.nightFlows.closeNightRoom({ host: WORKER, event: nightSig }, leaderDeps()))
    expect(closed, `the room closes: ${JSON.stringify(closed)}`).toMatchObject({ ok: true })
    const index = await m.pointer.fetchHiveIndex(WORKER, ben.pubkey, undefined, { fresh: true })
    expect(index.ok && m.night.nightsOfRoots(index.manifest.roots)[0]!.room).toMatchObject({ record: room!.record, state: 'closed' })

    // A late post is the host's to refuse.
    const code = m.entries.entryCodeOf(roomLink)!
    const address = await m.entries.entryPoolAddress(code.record, code.nonce)
    const path = { page: WORKER, address, by: ben.pubkey, until: room!.until }
    const late = await m.post.journalPostEntry(
      (await m.form.journalPostForm({ meaning: m.row.JOURNAL_ENTRY_MEANING, template: (await m.form.journalFormTemplates())[0]!.sig }, (await m.form.journalFormTemplates())[0]!.bytes) as { ok: true; form: Parameters<typeof m.post.journalPostEntry>[0] }).form,
      { name: 'Late', cigar: OLIVA, aspects: {}, lines: 'After closing.' }, { when: Math.floor(Date.now() / 1000), salt: m.document.newJournalSalt() },
    )
    expect(late.ok).toBe(true)
    if (!late.ok) return
    const listing = await m.entries.readEntryListing(path)
    expect(listing.state, 'the host says the room is closed').toBe('closed')
    const sent = await m.flows.postEntryMember({
      path, pool: room!.pool, secretKey: generateSecretKey(), offset: m.entries.hostOffsetOf(listing, Date.now()),
      entry: { page: m.entries.newEntryPage(), name: late.name, title: late.title, content: late.content },
    })
    expect(sent.ok, `a closed room takes no post: ${JSON.stringify(sent)}`).toBe(false)

    // The night is unchanged by closing: the same three, and the code's window no longer says it takes smokes.
    m.post.forgetRoomPosts()
    const read = await as(ben, () => m.nightFlows.readNight({ host: WORKER, event: nightSig }, leaderDeps()))
    expect(read).toMatchObject({ ok: true, room: { state: 'closed', read: true }, gathering: { posters: 3 } })
    expect(read.ok && read.gathering.entries).toEqual(posted.map(one => one.entry).sort())
    const code2 = await as(ben, () => m.nightFlows.showNightCode({ host: WORKER, event: nightSig }, leaderDeps()))
    expect(code2).toMatchObject({ ok: true, link: roomLink })
    expect(shown[shown.length - 1]).toMatchObject({ link: roomLink, open: false })
  }, 90_000)

  it('nothing left loopback: not this spec\'s own requests, not either host; and both hosts stop and free their ports', async () => {
    expect(letThrough, 'the client code\'s requests went through this spec\'s fence').toBeGreaterThan(20)
    expect(turnedAway, 'the client code asked nothing beyond loopback').toEqual([])
    expect(hosts!.relay.refused, 'the relay fetched nothing beyond loopback').toEqual([])
    expect(hosts!.worker.refused, 'the worker fetched nothing beyond loopback').toEqual([])
    const stopping = hosts!
    hosts = null
    await expect(stopping.stop(), 'both stop, and both ports are free again').resolves.toBeUndefined()
  }, 60_000)
})
