// @vitest-environment node
//
// revolucionstyle.com/journal/circle/journal-circle.hosts.integration.spec.ts
//
// A ROOM CIRCLE ON THE FIXTURE HOSTS (W2-21; plan 9.3: "a row shared to a room
// is read by a holder of the room's secret and by no one else"). The hive's own
// client code over real HTTP against W0-15's two fixture hosts
// (scripts/journal-fixtures), two origins on this machine:
//
//   RELAY   hypercomb-relay/relay.js as a child, http://127.0.0.1:<port>.
//           Its writer (operator) is ana; any other key may upload only while
//           it is live on the relay's socket, so cleo, who never speaks there,
//           is a key the relay does not keep.
//   WORKER  hypercomb-relay/blossom-worker/worker.js over node:http,
//           http://localhost:<port>, zone `localhost`, ben its publisher, ana
//           and cleo its friends. A stranger's key is not admitted.
//
// Each is asked as a ROOM'S HOST: the meeting point a joined tab dials. The
// room's address carries its secret (pools/room-entries.ts), so the proof is
// what each reader is able to name:
//
//   · a holder of the secret reads the entry, joined by its cigar, with its
//     entry document and the cigar's record fetched from the room's host;
//   · a wrong secret, another room, another host, no secret, a tab joined to
//     nothing: nothing;
//   · a stranger reading the public `journal:entry` table on the same host,
//     where the same participant PUBLISHED another smoke, sees that one and
//     never the circle's: the two reaches are two addresses;
//   · what the host holds names the row and a page, never the room, its
//     secret, the tile's route or its title;
//   · a key the host does not keep is told so in the journal's words, and
//     nothing of it reaches the room;
//   · taking an entry back hides it from every reader; the host deletes
//     nothing.
//
// NO INJECTED HOSTS OR KEYS. Every byte goes over HTTP through room-entries'
// own live functions, signed by the fixture keys the hosts were started with.
// What IS stood in for: each participant's hive (history, store, committer)
// is a model in memory in the live hive's shape (the same one as
// journal/loop/journal-loop.hosts.integration.spec.ts), and the room this tab
// is joined to (the shell's room and secret stores) is handed in.
//
// Loopback only: both hosts refuse any fetch that would leave this machine,
// and the last case checks that none was tried.
//
// Run from src/:
//   npx vitest run hypercomb-essentials/src/revolucionstyle.com/journal/circle/journal-circle.hosts.integration.spec.ts
// Ports: this seat's (W2-21 in scripts/journal-fixtures/ports.json) when they
// are free, otherwise two the system is not using; JOURNAL_CIRCLE_RELAY_PORT /
// JOURNAL_CIRCLE_WORKER_PORT pin them.

import { createHash, randomBytes } from 'node:crypto'
import { rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { healLegacyLayer, isMetaEnvelope, metaPayloadOf, type MetaEnvelope } from '@hypercomb/core'

// The host sync service and the IoC readers reach for `window`: in a node environment the window is the global.
;(globalThis as { window?: unknown }).window ??= globalThis

const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const exact = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const pathOf = (segments: readonly string[]): string => segments.join('/')

// ── the fixture hosts (scripts/journal-fixtures), read by URL so the build never takes them in ──

interface FixtureKey { readonly name: string; readonly secret: string; readonly pubkey: string }
interface FixtureHost { readonly origin: string; readonly zone: string; readonly port: number; readonly refused: readonly unknown[] }
interface FixtureHosts { readonly relay: FixtureHost; readonly worker: FixtureHost; stop(): Promise<void> }
interface FixtureLib {
  hosts: {
    startFixtureHosts(options: { relayPort: number; workerPort: number; keys: readonly FixtureKey[]; dir: string; carryTtlMs?: number }): Promise<FixtureHosts>
    freePort(): Promise<number>
  }
  keys: { fixtureKeys(): { keys: FixtureKey[] }; keyNamed(keys: readonly FixtureKey[], name: string): FixtureKey }
  paths: { REPO_TMP: string }
  ports: { portsOfSeat(seat: string): { readonly relay: number; readonly worker: number } }
}
const fixtureUrl = (file: string): string => new URL(`../../../../../scripts/journal-fixtures/lib/${file}`, import.meta.url).href
const loadFixtures = async (): Promise<FixtureLib> => ({
  hosts: await import(/* @vite-ignore */ fixtureUrl('hosts.ts')),
  keys: await import(/* @vite-ignore */ fixtureUrl('keys.ts')),
  paths: await import(/* @vite-ignore */ fixtureUrl('paths.ts')),
  ports: await import(/* @vite-ignore */ fixtureUrl('ports.ts')),
})

const SEAT = 'W2-21'
const RELAY_PORT_ASKED = Number(process.env['JOURNAL_CIRCLE_RELAY_PORT']) || 0
const WORKER_PORT_ASKED = Number(process.env['JOURNAL_CIRCLE_WORKER_PORT']) || 0

/** Can a port be bound on loopback right now? */
const bindable = (port: number): Promise<boolean> => new Promise(resolve => {
  const server = createServer()
  server.once('error', () => resolve(false))
  server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)))
})

// ── a participant's hive, in memory, in the live hive's shape ───────────────

/** Larger than this, a resource is never read as an envelope (the runtime Store's bound). */
const META_MAX = 64 * 1024

class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  readonly heap = new Map<string, Uint8Array>()
  /** Titles set by the making, by route: what DecorationService.titleOf would answer. */
  readonly titles = new Map<string, string>()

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

  readonly history = {
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => `at:${pathOf(lineage.explorerSegments())}`,
    currentLayerAt: async (location: string, _stats?: { cold?: boolean }): Promise<Record<string, unknown> | null> =>
      this.layers.get(location.slice('at:'.length)) ?? null,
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
      }
    },
  }

  readonly takenAt = async (route: readonly string[]): Promise<boolean> => {
    const listed = (this.layers.get(pathOf(route.slice(0, -1)))?.['children'] as string[] | undefined) ?? []
    return listed.includes(route[route.length - 1] ?? '') || this.layers.has(pathOf(route))
  }
}

// ── the participants: one signer and one hive at a time, as one tab has ─────

interface Actor { readonly name: string; readonly label: string; readonly secret: Uint8Array; readonly pubkey: string; readonly hive: Hive }
const actorOf = (name: string, secretHex: string, label: string): Actor => {
  const secret = Uint8Array.from(Buffer.from(secretHex, 'hex'))
  return { name, label, secret, pubkey: getPublicKey(secret), hive: new Hive() }
}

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
  circle: typeof import('./journal-circle.js')
  room: typeof import('../../../pools/room-entries.js')
  pointer: typeof import('../../../sharing/hive-pointer.js')
  contributions: typeof import('../../../pools/pool-contributions.js')
  create: typeof import('../entry/entry-create.js')
  offer: typeof import('../offer/journal-offer.js')
  wall: typeof import('../wall/wall-read.js')
  cigar: typeof import('../../cigar/cigar-record.js')
}
let m: Modules

// ── the world ───────────────────────────────────────────────────────────────

const JOURNAL = ['cigar-journal']
const ROOM = 'thursday-lounge'
/** The room's secret: drawn fresh for every run, as a room's leader draws one. */
const SECRET = randomBytes(12).toString('hex')
const PADRON_ANA = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }
const PADRON_CLEO = { brand: 'PADRÓN', line: '1964 ANNIVERSARY', vitola: 'TORPEDO' }
const OLIVA = { brand: 'Oliva', line: 'Serie V Melanio', vitola: 'Figurado' }

let fixtures: FixtureLib
let hosts: FixtureHosts | null = null
let scratchDir = ''
let fixturesTmpBefore: string | undefined
let ana: Actor, ben: Actor, cleo: Actor, dov: Actor
let relayPort = 0
let workerPort = 0
let RELAY = ''
let WORKER = ''
let padron = ''

/** Ana's smoke for the room, made on her press, and the row the circle sent for it on the relay. */
let circleSmoke: { route: string[]; entry: string } = { route: [], entry: '' }
let circleRow = ''

/** Every press is the participant's own, fresh and not answered before. */
let presses = 0
const press = (): number => Date.now() + (presses += 1)

/** The making's own deps for a participant, nothing reaching for the live hive's decorations or bus. */
const making = (who: Actor) => ({
  hive: who.hive,
  takenAt: who.hive.takenAt,
  traits: () => ['cigar', 'scroll', 'flavour'],
  mark: async () => undefined,
  title: async (route: readonly string[], text: string) => { who.hive.titles.set(pathOf(route), text); return 'set' },
  locale: () => 'en',
  readonly: () => false,
  announce: () => undefined,
})

/** A new smoke, on the participant's own press: the tile the making made and the entry it names. */
async function newSmoke(who: Actor, cigar: typeof PADRON_ANA): Promise<{ route: string[]; entry: string }> {
  const made = await m.create.createEntry({ press: { at: press() }, journal: JOURNAL, cigar }, { ...making(who), now: () => Date.now() })
  if (!made.ok) throw new Error(`${who.name}'s press was refused: ${made.refusal}`)
  return { route: [...made.segments], entry: made.sig }
}

/** How a participant reads their own tiles: their history, store and titles. */
const offerDeps = (who: Actor) => ({
  history: who.hive.history,
  store: who.hive.store,
  title: async (route: readonly string[]) => who.hive.titles.get(pathOf(route)) ?? '',
})

/** The room as a participant's tab stands in it: joined to `room` on `host`, holding `secret`. Every host call is live. */
const roomOf = (who: Actor, host: string, options: { room?: string; secret?: string; joined?: boolean } = {}) => ({
  joined: () => options.joined ?? true,
  room: () => options.room ?? ROOM,
  secret: () => options.secret ?? SECRET,
  host: () => host,
  signer: () => signerOf(who),
  myName: () => who.label,
})

const circleDeps = (who: Actor, host: string, options: { room?: string; secret?: string; joined?: boolean } = {}) => ({
  offer: offerDeps(who),
  room: roomOf(who, host, options),
  readonly: () => false,
})

const share = (who: Actor, route: readonly string[], host: string) => as(who, () => m.circle.shareEntryWithCircle(route, circleDeps(who, host)))
const readCircle = (who: Actor, host: string, options: { room?: string; secret?: string; joined?: boolean } = {}) =>
  as(who, () => m.circle.readJournalCircle(circleDeps(who, host, options)))

/** Publish, as the bar's Publish does: the given lit entry tiles leave their rows in `journal:entry` on the participant's own host. */
const publish = (who: Actor, zone: string, lit: readonly string[][]) => as(who, () => m.contributions.publishLitPools({
  host: () => zone,
  lit: async () => lit.map(segments => ({ segments, branch: false })),
  childrenOf: async () => [],
  contributions: () => [m.offer.journalEntryContribution(offerDeps(who))],
  history: who.hive.history,
}))

/** The members kept at an address, as anyone who names it is answered. */
const listed = async (origin: string, address: string): Promise<{ status: number; names: string[] }> => {
  const response = await fetch(`${origin}/${address}/`, { cache: 'no-store' })
  const text = response.status === 200 ? await response.text() : ''
  return { status: response.status, names: text.split('\n').map(line => line.trim()).filter(Boolean) }
}

beforeAll(async () => {
  fixtures = await loadFixtures()
  scratchDir = join(fixtures.paths.REPO_TMP, SEAT, `circle-${process.pid}`)
  rmSync(scratchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  // The fixtures keep their keys and the worker's bundle under this spec's own scratch folder for as long as it runs.
  fixturesTmpBefore = process.env['JOURNAL_FIXTURES_TMP']
  process.env['JOURNAL_FIXTURES_TMP'] = scratchDir
  const keys = fixtures.keys.fixtureKeys().keys
  // This seat's ports when nothing holds them; otherwise two the system is not using, never another seat's.
  const seat = fixtures.ports.portsOfSeat(SEAT)
  const seatFree = await bindable(seat.relay) && await bindable(seat.worker)
  relayPort = RELAY_PORT_ASKED || (seatFree ? seat.relay : await fixtures.hosts.freePort())
  workerPort = WORKER_PORT_ASKED || (seatFree ? seat.worker : await fixtures.hosts.freePort())
  for (let draws = 0; workerPort === relayPort && !WORKER_PORT_ASKED && draws < 10; draws++) workerPort = await fixtures.hosts.freePort()
  hosts = await fixtures.hosts.startFixtureHosts({ relayPort, workerPort, keys, dir: join(scratchDir, 'run'), carryTtlMs: 500 })
  RELAY = hosts.relay.zone
  WORKER = hosts.worker.zone
  const key = (name: string) => fixtures.keys.keyNamed(keys, name)
  ana = actorOf('ana', key('ana').secret, 'Ana')
  ben = actorOf('ben', key('ben').secret, 'Ben')
  cleo = actorOf('cleo', key('cleo').secret, 'Cleo')
  // Dov: a key neither host has ever heard of.
  dov = actorOf('dov', Buffer.from(generateSecretKey()).toString('hex'), 'Dov')

  hostSync = (await import('../../../sharing/host-sync.service.js')).hostSyncService
  m = {
    circle: await import('./journal-circle.js'),
    room: await import('../../../pools/room-entries.js'),
    pointer: await import('../../../sharing/hive-pointer.js'),
    contributions: await import('../../../pools/pool-contributions.js'),
    create: await import('../entry/entry-create.js'),
    offer: await import('../offer/journal-offer.js'),
    wall: await import('../wall/wall-read.js'),
    cigar: await import('../../cigar/cigar-record.js'),
  }
  const record = await m.cigar.makeCigarRecord(PADRON_ANA)
  if (!record.ok) throw new Error('the cigar record')
  padron = record.sig
}, 180_000)

afterAll(async () => {
  try { await hosts?.stop() } catch { /* the last case says why */ }
  if (fixturesTmpBefore === undefined) delete process.env['JOURNAL_FIXTURES_TMP']
  else process.env['JOURNAL_FIXTURES_TMP'] = fixturesTmpBefore
  if (scratchDir) rmSync(scratchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}, 60_000)

describe('a room circle on the two fixture hosts', () => {
  it('starts both hosts on loopback, on two origins, with the keys they were started with', () => {
    expect([hosts!.relay.port, hosts!.worker.port]).toEqual([relayPort, workerPort])
    expect(hosts!.relay.origin).toBe(`http://127.0.0.1:${relayPort}`)
    expect(hosts!.worker.origin).toBe(`http://localhost:${workerPort}`)
    expect(RELAY).not.toBe(WORKER)
  })

  it('on the relay: Ana shares a smoke with the room, and Ben, who holds its secret, reads it joined by its cigar', async () => {
    circleSmoke = await newSmoke(ana, PADRON_ANA)
    const shared = await share(ana, circleSmoke.route, RELAY)
    expect(shared, JSON.stringify(shared)).toMatchObject({ ok: true, host: RELAY, room: ROOM })
    if (!shared.ok) throw new Error('not shared')
    circleRow = shared.row

    const read = await readCircle(ben, RELAY)
    expect(read).toMatchObject({ joined: true, room: ROOM, host: RELAY, strangers: 0 })
    expect(read.cards).toHaveLength(1)
    const card = read.cards[0]!
    expect(card.sig).toBe(circleRow)
    expect(card.journal, 'the row names Ana\'s entry').toBe(circleSmoke.entry)
    expect(card.name, 'under the title her press gave it').toBe(ana.hive.titles.get(pathOf(circleSmoke.route)))
    expect(card.cigar, 'its entry was fetched from the room\'s host and names the cigar\'s record').toBe(padron)
    expect(card.cigarSaid).toBeTruthy()
    expect(card.writer).toEqual({ key: ana.pubkey, host: RELAY, typed: 'Ana' })
    expect(card.circle.you).toBeUndefined()
    expect(m.wall.wallGroups(read.cards).map(group => [group.cigar, group.writers])).toEqual([[padron, 1]])

    const own = await readCircle(ana, RELAY)
    expect(own.cards.map(one => [one.sig, one.circle.you])).toEqual([[circleRow, true]])
  }, 60_000)

  it('no one without the room\'s secret reads it: a wrong secret, another room, no secret, another host, a tab joined to nothing', async () => {
    const nobody: [string, Actor, string, { room?: string; secret?: string; joined?: boolean }][] = [
      ['a wrong secret', cleo, RELAY, { secret: randomBytes(12).toString('hex') }],
      ['another room', cleo, RELAY, { room: 'friday-lounge' }],
      ['no secret', dov, RELAY, { secret: '' }],
      ['the right room and secret on another host', ben, WORKER, {}],
      ['a tab joined to nothing', ben, RELAY, { joined: false }],
    ]
    for (const [what, who, host, options] of nobody) {
      expect((await readCircle(who, host, options)).cards, what).toEqual([])
    }
    // The journal's rows are kept under journal:entry alone: the same room asked for recipes holds none.
    const recipes = await as(ben, () => m.room.readRoomEntries('recipe:entry', roomOf(ben, RELAY)))
    expect(recipes).toEqual([])
  }, 60_000)

  it('what the relay holds says nothing in the clear: one member naming the row and a page, never the room, its secret, the route or the title', async () => {
    const origin = hosts!.relay.origin
    const address = await m.room.roomEntriesAddress('journal:entry', ROOM, SECRET, RELAY)
    const held = await listed(origin, address)
    expect(held).toMatchObject({ status: 200 })
    expect(held.names).toHaveLength(1)
    const member = await (await fetch(`${origin}/${address}/${held.names[0]}`)).text()
    const tags = (JSON.parse(member) as { tags: string[][] }).tags
    expect(tags.find(tag => tag[0] === 'head')?.[1]).toBe(circleRow)
    expect(tags.find(tag => tag[0] === 'page')?.[1]).toBe(await as(ana, () => m.circle.journalCirclePage(circleSmoke.route, circleDeps(ana, RELAY))))
    const title = ana.hive.titles.get(pathOf(circleSmoke.route)) ?? ''
    for (const hidden of [ROOM, SECRET, ...circleSmoke.route, title]) expect(member, `the member does not say ${hidden}`).not.toContain(hidden)
    // The address a wrong secret names holds nothing at all.
    const guessed = await m.room.roomEntriesAddress('journal:entry', ROOM, 'not-the-secret', RELAY)
    expect((await listed(origin, guessed)).names).toEqual([])
  }, 30_000)

  it('published and circle are two reaches: a stranger reading the relay\'s public journal:entry sees Ana\'s published smoke, never her circle\'s', async () => {
    const outward = await newSmoke(ana, OLIVA)
    const published = await publish(ana, RELAY, [outward.route])
    expect(published, JSON.stringify(published)).toMatchObject({ ok: true, host: RELAY, pools: [{ meaning: 'journal:entry', count: 1 }] })
    const outwardRow = await m.offer.journalRowOfTile(outward.route, offerDeps(ana))
    if (!outwardRow.ok) throw new Error('the published row')

    m.pointer.forgetIndexMisses()
    const wall = await as(dov, () => m.wall.readJournalWall({ zones: [RELAY], posted: false }, { ownHost: () => '', ownKey: () => dov.pubkey }))
    expect(wall.failed).toBeUndefined()
    expect(wall.cards.map(card => card.sig), 'the public table holds the published smoke and only it').toEqual([outwardRow.sig])
    expect(wall.cards.map(card => card.sig)).not.toContain(circleRow)

    // And the room holds the circle's smoke only: publishing never shares into a room.
    expect((await readCircle(ben, RELAY)).cards.map(card => card.sig)).toEqual([circleRow])
  }, 90_000)

  it('a key the relay does not keep is told so in the journal\'s words, and nothing of it reaches the room', async () => {
    const smoke = await newSmoke(cleo, PADRON_CLEO)
    const shared = await share(cleo, smoke.route, RELAY)
    expect(shared, JSON.stringify(shared)).toMatchObject({ ok: false, refusal: 'kept', live: true })
    expect(shared.ok ? '' : shared.reason).toContain(RELAY)
    expect((await readCircle(ben, RELAY)).cards.map(card => card.sig)).toEqual([circleRow])
  }, 60_000)

  it('on the worker: Ana and Cleo, two of its own people, share with the room; Ben, its own publisher, reads nothing without the secret; a stranger\'s key is refused', async () => {
    expect(await share(ana, circleSmoke.route, WORKER)).toMatchObject({ ok: true, host: WORKER, room: ROOM, row: circleRow })
    const cleoSmoke = await newSmoke(cleo, PADRON_CLEO)
    const cleoShared = await share(cleo, cleoSmoke.route, WORKER)
    expect(cleoShared, JSON.stringify(cleoShared)).toMatchObject({ ok: true, host: WORKER })

    const read = await readCircle(cleo, WORKER)
    expect(new Set(read.cards.map(card => card.writer.key))).toEqual(new Set([ana.pubkey, cleo.pubkey]))
    // Two people, one cigar however it was written: the circle groups as the wall does.
    expect(m.wall.wallGroups(read.cards).map(group => [group.cigar, group.writers, group.cards.length])).toEqual([[padron, 2, 2]])

    expect((await readCircle(ben, WORKER, { secret: randomBytes(12).toString('hex') })).cards, 'the publisher with a wrong secret').toEqual([])
    expect((await readCircle(ben, WORKER, { joined: false })).cards, 'the publisher in no room').toEqual([])

    const stranger = await newSmoke(dov, OLIVA)
    const refused = await share(dov, stranger.route, WORKER)
    expect(refused, JSON.stringify(refused)).toMatchObject({ ok: false, refusal: 'kept', live: true })
    expect((await readCircle(cleo, WORKER)).cards).toHaveLength(2)
  }, 90_000)

  it('taking it back: the holder no longer reads it, and the host deleted nothing', async () => {
    const address = await m.room.roomEntriesAddress('journal:entry', ROOM, SECRET, RELAY)
    expect((await listed(hosts!.relay.origin, address)).names).toHaveLength(1)
    const taken = await as(ana, () => m.circle.takeEntryFromCircle(circleSmoke.route, circleDeps(ana, RELAY)))
    expect(taken, JSON.stringify(taken)).toMatchObject({ ok: true, host: RELAY, room: ROOM })
    expect((await readCircle(ben, RELAY)).cards, 'gone for the holder').toEqual([])
    expect((await readCircle(ana, RELAY)).cards, 'gone for its maker too').toEqual([])
    expect((await listed(hosts!.relay.origin, address)).names, 'the share and the take-back are both kept').toHaveLength(2)
    // The worker's room is another room: there the entry still stands until Ana takes it back there.
    expect((await readCircle(cleo, WORKER)).cards.map(card => card.writer.key)).toContain(ana.pubkey)
  }, 60_000)

  it('neither host tried to leave loopback, and both stop and free their ports', async () => {
    expect(hosts!.relay.refused, 'the relay fetched nothing beyond loopback').toEqual([])
    expect(hosts!.worker.refused, 'the worker fetched nothing beyond loopback').toEqual([])
    const stopping = hosts!
    hosts = null
    await stopping.stop()
    expect(await bindable(relayPort)).toBe(true)
    expect(await bindable(workerPort)).toBe(true)
  }, 60_000)
})
