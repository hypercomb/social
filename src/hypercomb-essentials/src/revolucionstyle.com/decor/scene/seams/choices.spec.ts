// @vitest-environment node
//
// revolucionstyle.com/decor/scene/seams/choices.spec.ts
//
// POSTING TELLS THE TRUTH, AND A TYPED ANSWER REACHES OTHERS (W3-R21; the
// second contact sheet, "What fell short", items 1, 2 and 5).
//
// WHAT WAS WRONG. A first post often answered "failed, not posted", and three
// times in four the host held the entry all the same. The cause: the light of
// a tile is kept twice (presentation/tiles/tile-public.ts). Its read cache is
// written at once; its record in the `public:tiles` pool, which is what a
// Publish reads (pools/lit-tiles.ts), is written behind it and not waited
// for. The seam lit the tile and published at once, so the publish read a
// pool that did not hold the mark yet: `journal:entry` went with no row, the
// post was judged failed, the light was put back, and the publish that
// followed read the pool again, this time with the first mark landed and its
// removal still on its way, and left the row on the host. The counts a
// publish carried were 0 and then 1, and the journal said "not posted".
//
// WHAT THIS SPEC HOLDS, with the hive's own means over real HTTP on the two
// fixture hosts (scripts/journal-fixtures), two origins on this machine:
//   · twelve posts by three participants, each on a fresh hive whose pools
//     are as slow as OPFS is (a directory read is quicker than a write that
//     goes through a swap file, and than a removal): none answers wrong. The
//     answer of every press is compared with what a stranger reads from the
//     host, and each post is one publish that carried its row;
//   · a take leaves the host without the row, and says so;
//   · the card turned up and the post pressed straight after it, as the
//     stamp presses them: the namings the two begin run one after another,
//     so the post goes on one publish and the host holds the entry as it
//     stays;
//   · a name written on the sheet makes a cigar record on the entry, read as
//     the one path that chooses a cigar reads written words
//     (journal/choices/cigar-chooser.ts); the record is offered beside the
//     row, and a wall on the other origin joins the three writers by it;
//   · an answer typed by one participant is in the drawer of another, who
//     follows her host and reads it from the second origin with the hive's
//     own means; a starter value and a flavour are not offered.
// And, with stand-in means: the posting path, and the standing the card
// shows, decide by what the host holds; an entry's cigar is named one naming
// at a time; and the choices seam deals what others offered without holding
// the drawer, words asked one after another waiting one moment in all.
//
// WHAT IS STOOD IN FOR. Each participant's hive (history, store, committer)
// is the model journal/loop/journal-loop.hosts.integration.spec.ts uses, with
// two things added: pools that answer a turn of the event loop late, as OPFS
// does, and a browser's own storage per participant. The scene's stage and
// the stamp are not built: a press is said on the bus exactly as the stamp
// says it (artifacts/stamp/stamp-press.ts), and the sheet's words are kept
// through the journal's own store, as the draft keeps them.
//
// Loopback only: both hosts refuse any fetch that would leave this machine,
// and the last case checks that none was tried.
//
// Run from src/:  npx vitest run hypercomb-essentials/src/revolucionstyle.com/decor/scene/seams/choices.spec.ts
// Ports: two the system is not using when the spec starts (the fixtures'
// `freePort`). Scratch: <repo>/.tmp/W3-R21/, removed when the spec ends.

import { createHash } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { finalizeEvent } from 'nostr-tools/pure'
import { EffectBus, healLegacyLayer, isMetaEnvelope, metaPayloadOf, type MetaEnvelope } from '@hypercomb/core'
import type { DecorAspect, DecorChoice } from '../../kit/decor.js'
import type { SceneChoices, SceneChoicesIo } from './choices.js'
import type { PostPressIo, PostPressPublished, ScenePostPress } from './post-press.js'

// The seams and the services they ask reach for `window`: in a node environment the window is the global.
;(globalThis as { window?: unknown }).window ??= globalThis

const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const exact = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))
const pathOf = (segments: readonly string[]): string => segments.join('/')
const text = new TextDecoder()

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
}
const fixtureUrl = (file: string): string => new URL(`../../../../../../scripts/journal-fixtures/lib/${file}`, import.meta.url).href
const loadFixtures = async (): Promise<FixtureLib> => ({
  hosts: await import(/* @vite-ignore */ fixtureUrl('hosts.ts')),
  keys: await import(/* @vite-ignore */ fixtureUrl('keys.ts')),
  paths: await import(/* @vite-ignore */ fixtureUrl('paths.ts')),
})

// ── a pool as OPFS keeps one ────────────────────────────────────────────────

/** One turn of the event loop a call into the file system costs. */
const TURN_MS = 2
const turns = async (count: number): Promise<void> => { for (let turn = 0; turn < count; turn++) await wait(TURN_MS) }

/** What each call costs, in turns. A read is quicker than a write, which goes through a swap file and holds
 *  its bytes only once it is closed, and than a removal. */
interface PoolCost {
  readonly open: number
  readonly make: number
  readonly list: number
  readonly read: number
  readonly create: number
  readonly writable: number
  readonly write: number
  readonly close: number
  readonly remove: number
}
/** A removal slower than a directory read: the publish that follows putting a light out still reads the mark
 *  (the second contact sheet's "0 then 1"). */
const SLOW_REMOVAL: PoolCost = { open: 1, make: 2, list: 1, read: 1, create: 1, writable: 2, write: 1, close: 2, remove: 5 }
/** A directory read slower than a removal: the mark is gone before that publish reads (its "0, 0"). */
const SLOW_LISTING: PoolCost = { open: 1, make: 2, list: 4, read: 1, create: 1, writable: 2, write: 1, close: 2, remove: 1 }

const notFound = (): Error => Object.assign(new Error('A requested file or directory could not be found.'), { name: 'NotFoundError' })

/** A pool's directory: every call a turn or more away, a file made empty and holding its bytes once its writer closed. */
class PoolDir {
  readonly files = new Map<string, Uint8Array>()
  constructor(readonly cost: PoolCost) {}

  #handle(name: string) {
    return {
      kind: 'file' as const,
      name,
      getFile: async () => {
        await turns(this.cost.read)
        const bytes = this.files.get(name)
        if (!bytes) throw notFound()
        return { text: async (): Promise<string> => text.decode(bytes), arrayBuffer: async (): Promise<ArrayBuffer> => exact(bytes) }
      },
      createWritable: async () => {
        await turns(this.cost.writable)
        let pending: Uint8Array = new Uint8Array()
        return {
          write: async (data: ArrayBuffer | Uint8Array | Blob | string): Promise<void> => {
            await turns(this.cost.write)
            pending = typeof data === 'string' ? new TextEncoder().encode(data)
              : data instanceof Blob ? new Uint8Array(await data.arrayBuffer())
                : new Uint8Array(data instanceof Uint8Array ? exact(data) : data)
          },
          close: async (): Promise<void> => {
            await turns(this.cost.close)
            this.files.set(name, pending)
          },
        }
      },
    }
  }

  async getFileHandle(name: string, options?: { create?: boolean }) {
    await turns(this.cost.create)
    if (!this.files.has(name)) {
      if (!options?.create) throw notFound()
      this.files.set(name, new Uint8Array())
    }
    return this.#handle(name)
  }

  async removeEntry(name: string): Promise<void> {
    await turns(this.cost.remove)
    if (!this.files.delete(name)) throw notFound()
  }

  async *entries(): AsyncGenerator<[string, ReturnType<PoolDir['getFileHandle']> extends Promise<infer H> ? H : never]> {
    await turns(this.cost.list)
    for (const name of [...this.files.keys()]) yield [name, this.#handle(name)]
  }

  [Symbol.asyncIterator]() { return this.entries() }
}

/** A browser's own storage, as far as the lights read and write it. */
class TabStorage {
  readonly #held = new Map<string, string>()
  get length(): number { return this.#held.size }
  key(index: number): string | null { return [...this.#held.keys()][index] ?? null }
  getItem(key: string): string | null { return this.#held.get(key) ?? null }
  setItem(key: string, value: string): void { this.#held.set(key, String(value)) }
  removeItem(key: string): void { this.#held.delete(key) }
}

// ── a participant's hive, in memory, in the live hive's shape ───────────────

/** Larger than this, a resource is never read as an envelope (the runtime Store's bound). */
const META_MAX = 64 * 1024

class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  readonly heap = new Map<string, Uint8Array>()
  readonly titles = new Map<string, string>()
  readonly pools = new Map<string, PoolDir>()

  constructor(readonly cost: PoolCost) {}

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
    try { parsed = JSON.parse(text.decode(bytes)) } catch { return this.#blob(sig) }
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
      const parsed = bytes ? JSON.parse(text.decode(bytes)) as unknown : null
      if (isMetaEnvelope(parsed)) return metaPayloadOf(parsed)?.sig
    } catch { /* not an envelope */ }
    return last
  }

  /** Every slot reference wrapped by core's own healer, as HistoryService.commitLayer wraps it. */
  async #healed(slots: Record<string, unknown>): Promise<Record<string, unknown>> {
    const healed = await healLegacyLayer(slots, {
      sign: async bytes => sha(bytes),
      readMeta: async (sig): Promise<MetaEnvelope | null> => {
        const bytes = this.heap.get(sig)
        if (!bytes || bytes.byteLength > META_MAX) return null
        try { const parsed = JSON.parse(text.decode(bytes)) as unknown; return isMetaEnvelope(parsed) ? parsed : null } catch { return null }
      },
      materialize: async record => {
        if (record.kind !== 'meta') return
        if (sha(record.bytes) !== record.sig) throw new Error('metadata write mismatch')
        this.heap.set(record.sig, record.bytes)
      },
    })
    return healed.layer as Record<string, unknown>
  }

  readonly history = {
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => `at:${pathOf(lineage.explorerSegments())}`,
    currentLayerAt: async (location: string, _stats?: { cold?: boolean }): Promise<Record<string, unknown> | null> =>
      this.layers.get(location.slice('at:'.length)) ?? null,
    getLayerBySig: async (_sig: string): Promise<Record<string, unknown> | null> => null,
    commitLayer: async (): Promise<string> => { throw new Error('a publish never commits') },
  }

  readonly store = {
    initialize: async (): Promise<void> => undefined,
    putResource: async (blob: Blob, _options?: unknown): Promise<string> => {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const sig = sha(bytes)
      this.heap.set(sig, bytes)
      return sig
    },
    getResourceLocal: async (sig: string): Promise<Blob | null> => this.#blob(sig),
    getResourceResolvedLocal: async (sig: string): Promise<Blob | null> => this.#resolved(sig),
    getResource: async (sig: string): Promise<Blob | null> => this.#resolved(sig),
    /** A writer's pool: made when it is not there, which a fresh hive pays for on its first light. */
    getPool: async (meaning: string): Promise<PoolDir> => {
      await turns(this.cost.open)
      let pool = this.pools.get(meaning)
      if (!pool) {
        await turns(this.cost.make)
        pool = this.pools.get(meaning) ?? new PoolDir(this.cost)
        this.pools.set(meaning, pool)
      }
      return pool
    },
    /** A reader's pool: never made. */
    openPool: async (meaning: string): Promise<PoolDir | null> => {
      await turns(this.cost.open)
      return this.pools.get(meaning) ?? null
    },
  }

  readonly committer = {
    /** The making's commit: what the head holds stays and what it lacks is filled (an import's combine). */
    importTree: async (updates: { segments: readonly string[]; layer: { name?: string; [slot: string]: unknown } }[]): Promise<void> => {
      for (const update of updates) {
        const segments = [...update.segments]
        const path = pathOf(segments)
        const name = segments[segments.length - 1] ?? ''
        const { children: _children, ...slots } = update.layer
        const healed = await this.#healed({ ...slots, name })
        this.layers.set(path, { ...healed, ...(this.layers.get(path) ?? {}), name })
        const parent = segments.slice(0, -1)
        if (parent.length) {
          const above = this.layers.get(pathOf(parent)) ?? { name: parent[parent.length - 1] }
          const listed = (above['children'] as string[] | undefined) ?? []
          if (!listed.includes(name)) this.layers.set(pathOf(parent), { ...above, children: [...listed, name] })
        }
      }
    },
    /** A keep's commit: the slots named take the head's place, everything else on the tile stays. */
    update: async (segments: readonly string[], layer: { name?: string; [slot: string]: unknown }): Promise<string> => {
      const path = pathOf(segments)
      const name = segments[segments.length - 1] ?? ''
      const healed = await this.#healed({ ...layer, name })
      this.layers.set(path, { ...(this.layers.get(path) ?? {}), ...healed, name })
      return ''
    },
  }

  readonly takenAt = async (route: readonly string[]): Promise<boolean> => {
    const listed = (this.layers.get(pathOf(route.slice(0, -1)))?.['children'] as string[] | undefined) ?? []
    return listed.includes(route[route.length - 1] ?? '') || this.layers.has(pathOf(route))
  }
}

// ── the participants: one tab at a time, each with their own key, hive and browser storage ──

interface Actor {
  readonly name: string
  readonly secret: Uint8Array
  readonly pubkey: string
  readonly hive: Hive
  readonly storage: TabStorage
  /** The home host their pools are left on. */
  zone: string
  /** The journal's one store over their hive (journal/entry/journal-store.ts), as entry-slot.drone.ts binds it. */
  journal?: import('../../../journal/entry/journal-store.js').JournalStore
  /** The host service as their tab holds it: the real one, naming their own home host. */
  sync?: unknown
}

const actorOf = (key: FixtureKey, cost: PoolCost): Actor => ({
  name: key.name,
  secret: Uint8Array.from(Buffer.from(key.secret, 'hex')),
  pubkey: key.pubkey,
  hive: new Hive(cost),
  storage: new TabStorage(),
  zone: '',
})

const signerOf = (who: Actor) => ({
  getPublicKeyHex: async () => who.pubkey,
  knownPublicKeyHex: async () => who.pubkey,
  signEvent: async (evt: { kind: number; created_at: number; tags: string[][]; content: string }) => finalizeEvent(evt, who.secret) as unknown as Record<string, unknown>,
})

/** Whose tab it is. */
let current: Actor | null = null
const nowhere = new TabStorage()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => current?.storage ?? nowhere })

;(globalThis as { ioc?: unknown }).ioc = {
  register: () => undefined,
  whenReady: () => undefined,
  get: (key: string): unknown => {
    const who = current
    if (!who) return undefined
    if (key === '@diamondcoreprocessor.com/NostrSigner') return signerOf(who)
    if (key === '@hypercomb.social/Store') return who.hive.store
    if (key === '@diamondcoreprocessor.com/HistoryService') return who.hive.history
    if (key === '@diamondcoreprocessor.com/HostSyncService') return who.sync
    if (key === '@diamondcoreprocessor.com/DecorationService') return { titleOf: async (route: readonly string[]) => who.hive.titles.get(pathOf(route)) ?? '' }
    if (key === JOURNAL_STORE) return who.journal
    return undefined
  },
}

/** The key the journal's store is registered under (the spec holds it the same as journal-store.ts names it). */
const JOURNAL_STORE = '@revolucionstyle.com/JournalStore'

// ── the modules under test (imported after the window, the storage and the IoC are in place) ──

type Modules = {
  pointer: typeof import('../../../../sharing/hive-pointer.js')
  listing: typeof import('../../../../sharing/pool-listing.js')
  pool: typeof import('../../../../pools/offered-pool.js')
  contributions: typeof import('../../../../pools/pool-contributions.js')
  lights: typeof import('../../../../pools/lights-contract.js')
  cigar: typeof import('../../../cigar/cigar-record.js')
  cigarShared: typeof import('../../../cigar/shared/shared-offer.js')
  create: typeof import('../../../journal/entry/entry-create.js')
  document: typeof import('../../../journal/entry/journal-document.js')
  row: typeof import('../../../journal/entry/journal-row.js')
  store: typeof import('../../../journal/entry/journal-store.js')
  offer: typeof import('../../../journal/offer/journal-offer.js')
  wall: typeof import('../../../journal/wall/wall-read.js')
  shared: typeof import('../../../journal/choices/shared-choices.js')
  liveChoices: typeof import('../../../journal/choices/live-choices.js')
}
let m: Modules
let seam: ScenePostPress
let choices: SceneChoices

// ── the world ───────────────────────────────────────────────────────────────

const JOURNAL = ['cigar-journal']
const PRESS = 'journal:stamp:press'
const NEWS = 'journal:stamp:news'
const STAMP = 'stamp-w3-r21'
/** How long a press is waited for: longer than the stamp itself waits (twelve seconds), so a late answer is seen and judged. */
const PRESS_WAIT_MS = 30_000

/** One cigar, named on the sheet three ways: the record folds them to one signature. */
const NAMED = { ana: 'Padrón 1964 Anniversary', ben: 'padrón 1964 anniversary', cleo: 'PADRÓN 1964 ANNIVERSARY' } as const
/** Another, named by one participant only. */
const OTHER = 'Oliva Serie V Melanio'
/** The burn seal's starter values, by id, as its starter list ships them. */
const BURN_IDS = ['razor-even', 'even', 'a-little-wavy', 'canoed', 'needed-relighting'] as const
/** The burn seal's aspect as the registry would hand it: its part, and its starter answers with their ids. */
const burnAspect: DecorAspect = {
  part: 'Burn',
  choices: () => BURN_IDS.map(id => ({ id, label: `${id.charAt(0).toUpperCase()}${id.slice(1).replace(/-/g, ' ')}` })),
}

let fixtures: FixtureLib
let hosts: FixtureHosts | null = null
let scratchDir = ''
let fixturesTmpBefore: string | undefined
let ana: Actor, ben: Actor, cleo: Actor
let RELAY = ''
let WORKER = ''

/** What a press was answered with. */
interface Answer {
  readonly stamp?: string
  readonly seq?: number
  readonly posted?: 'published' | 'circle' | null
  readonly entry?: string | null
  readonly failed?: boolean
  readonly busy?: boolean
}

let presses = 0
/** Say a press on the bus as the stamp says it, and hear the news that ends it. */
function pressStamp(kind: 'open' | 'post' | 'take', reach: 'me' | 'circle' | 'published', entry: string | null): Promise<Answer> {
  const seq = ++presses
  return new Promise<Answer>((resolve, reject) => {
    let done = false
    let off: () => void = () => undefined
    const end = (): void => { done = true; clearTimeout(timer); queueMicrotask(() => off()) }
    const timer = setTimeout(() => { end(); reject(new Error(`press ${seq} (${kind} ${reach}) was not answered in ${PRESS_WAIT_MS} ms`)) }, PRESS_WAIT_MS)
    off = EffectBus.on<Answer>(NEWS, news => {
      if (done || !news || news.stamp !== STAMP || news.seq !== seq) return
      // `busy` says it is being carried out; a standing record, or a refusal, ends it.
      if (!('posted' in news) && news.failed !== true) return
      end()
      resolve(news)
    })
    EffectBus.emitTransient(PRESS, { stamp: STAMP, seq, kind, reach, entry })
  })
}

/** What a press started and left running (what it learns from the wall, the answers it offers) has landed. */
const quiet = async (): Promise<void> => {
  await seam.settled()
  await wait(40)
}

/** Sit down as one participant, in their own tab, with the scene standing at a tile ([] for none). */
async function sit(who: Actor, route: readonly string[] = []): Promise<void> {
  await quiet()
  current = who
  await seam.stand(route)
}

/** Every press is the participant's own, fresh and not answered before. */
let made = 0
const pressAt = (): number => Date.now() + (made += 1)

/** The making's own deps for a participant (journal/entry/entry-create.ts), nothing reaching for the live hive's decorations or bus. */
const making = (who: Actor) => ({
  hive: who.hive,
  takenAt: who.hive.takenAt,
  traits: () => ['cigar', 'scroll', 'flavour', 'burn'],
  mark: async () => undefined,
  title: async (route: readonly string[], said: string) => { who.hive.titles.set(pathOf(route), said); return 'set' as const },
  locale: () => 'en',
  readonly: () => false,
  announce: () => undefined,
  now: () => Date.now(),
})

/** The entry a tile holds, read by its bytes through the slot's envelope. */
async function entryAt(who: Actor, route: readonly string[]) {
  const sig = who.hive.reaches(who.hive.layers.get(pathOf(route))?.[m.document.JOURNAL_SLOT])
  const blob = sig ? await who.hive.store.getResourceResolvedLocal(sig) : null
  const parsed = blob ? await m.document.parseJournalDocument(new Uint8Array(await blob.arrayBuffer()), sig) : null
  return parsed?.ok ? parsed : null
}

/**
 * A new smoke, as the room makes one: `journal new` makes the entry tile naming no cigar (nothing in the room
 * chooses one yet), and what is written on the sheet is kept through the journal's own store, the first line the
 * cigar's name and the answers set down by seals as the draft keeps them.
 */
async function newSmoke(who: Actor, sheet: string, aspects?: Readonly<Record<string, readonly string[]>>): Promise<string[]> {
  // One tab at a time: whatever the last participant's press left running ends as theirs.
  await quiet()
  current = who
  const created = await m.create.createEntry({ press: { at: pressAt() }, journal: JOURNAL }, making(who))
  if (!created.ok) throw new Error(`${who.name}'s entry was not made: ${created.refusal}`)
  const route = [...created.segments]
  const read = await who.journal!.read(route)
  if (read.from !== 'journal') throw new Error(`${who.name}'s tile holds no entry`)
  expect(read.journal.cigar, 'a new smoke names no cigar').toBeUndefined()
  const kept = await who.journal!.keep(route, { fields: { ...read.journal, ...(aspects ? { aspects } : {}) }, text: sheet })
  expect(kept.ok, `${who.name}'s sheet is kept: ${JSON.stringify(kept)}`).toBe(true)
  return route
}

/**
 * A participant's rows of a pool, as a stranger reads them from that participant's home host: the keys the host
 * itself names, never told who offers. A member two keys offer is credited to one of them, so this is for rows
 * only one participant can offer (an entry's row); `listedBy` reads what one key lists.
 */
async function offeredBy(who: Actor, meaning: string): Promise<{ sig: string; bytes: Uint8Array }[]> {
  m.pointer.forgetIndexMisses()
  const members = await m.pool.readOfferedPool(who.zone, meaning, { io: { own: async () => null } })
  return members.filter(member => member.pubkey === who.pubkey)
}

/** The members the participant's own signed index lists for a pool on their home host, each read from the host. */
async function listedBy(who: Actor, meaning: string): Promise<string[]> {
  m.pointer.forgetIndexMisses()
  const members = await m.pool.readOfferedPool(who.zone, meaning, {
    io: { keysOf: async () => [who.pubkey], offerersOf: async () => [], own: async () => null },
  })
  return members.map(member => member.sig)
}

/** Whether the participant's home host offers a row naming the entry the tile holds now. */
async function hostHolds(who: Actor, route: readonly string[]): Promise<boolean> {
  const entry = await entryAt(who, route)
  for (const member of await offeredBy(who, m.row.JOURNAL_ENTRY_MEANING)) {
    const row = await m.row.parseJournalRow(member.bytes)
    if (row.ok && entry && row.row.journal === entry.sig) return true
  }
  return false
}

/** The `journal:entry` row count of each publish, in order, since `publishes` was last emptied. */
const publishes: number[] = []
let stopPublishes: () => void = () => undefined

beforeAll(async () => {
  fixtures = await loadFixtures()
  scratchDir = join(fixtures.paths.REPO_TMP, 'W3-R21', `truth-${process.pid}`)
  rmSync(scratchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  // The fixtures keep their keys and the worker's bundle under this spec's own scratch folder for as long as it runs.
  fixturesTmpBefore = process.env['JOURNAL_FIXTURES_TMP']
  process.env['JOURNAL_FIXTURES_TMP'] = scratchDir
  const keys = fixtures.keys.fixtureKeys().keys
  const relayPort = await fixtures.hosts.freePort()
  let workerPort = await fixtures.hosts.freePort()
  for (let draws = 0; workerPort === relayPort && draws < 10; draws++) workerPort = await fixtures.hosts.freePort()
  hosts = await fixtures.hosts.startFixtureHosts({ relayPort, workerPort, keys, dir: join(scratchDir, 'run'), carryTtlMs: 500 })
  RELAY = hosts.relay.zone
  WORKER = hosts.worker.zone

  m = {
    pointer: await import('../../../../sharing/hive-pointer.js'),
    listing: await import('../../../../sharing/pool-listing.js'),
    pool: await import('../../../../pools/offered-pool.js'),
    contributions: await import('../../../../pools/pool-contributions.js'),
    lights: await import('../../../../pools/lights-contract.js'),
    cigar: await import('../../../cigar/cigar-record.js'),
    cigarShared: await import('../../../cigar/shared/shared-offer.js'),
    create: await import('../../../journal/entry/entry-create.js'),
    document: await import('../../../journal/entry/journal-document.js'),
    row: await import('../../../journal/entry/journal-row.js'),
    store: await import('../../../journal/entry/journal-store.js'),
    offer: await import('../../../journal/offer/journal-offer.js'),
    wall: await import('../../../journal/wall/wall-read.js'),
    shared: await import('../../../journal/choices/shared-choices.js'),
    liveChoices: await import('../../../journal/choices/live-choices.js'),
  }
  // What the hive's own means bring when first asked: here before any press, so no press waits on a module.
  await import('../../../../presentation/tiles/tile-public.js')
  await import('../../../../pools/lit-tiles.js')
  await import('../../../../sharing/behavior-enablement.js')
  await import('../../../journal/circle/journal-circle.js')
  await import('../../../journal/wall/wall-view.js')
  await import('../../../../pools/pool-sources.js')
  await import('../../../journal/choices/offer/typed-offer.js')
  await import('../../../journal/choices/offer-choice.js')
  seam = (await import('./post-press.js')).scenePostPress
  choices = (await import('./choices.js')).sceneChoices

  // Ana's home host is the relay (she is its writer); Ben's and Cleo's the worker (its publisher and a friend).
  // Ana and Ben keep pools whose removal is the slow call, Cleo ones whose directory read is.
  ana = actorOf(fixtures.keys.keyNamed(keys, 'ana'), SLOW_REMOVAL)
  ben = actorOf(fixtures.keys.keyNamed(keys, 'ben'), SLOW_REMOVAL)
  cleo = actorOf(fixtures.keys.keyNamed(keys, 'cleo'), SLOW_LISTING)
  ana.zone = RELAY
  ben.zone = WORKER
  cleo.zone = WORKER
  const real = (await import('../../../../sharing/host-sync.service.js')).hostSyncService
  for (const who of [ana, ben, cleo]) {
    // The model's pool directories are not the browser's handles: the cast is for the types only.
    who.journal = new m.store.JournalStore({ history: who.hive.history, store: who.hive.store as never, committer: who.hive.committer })
    // The real service; only the home host it names is this participant's (the hosts window would have named it).
    who.sync = new Proxy(real, {
      get: (target, member) => member === 'publicHostDomain' || member === 'ownHostDomain' ? () => who.zone : Reflect.get(target, member),
    })
  }

  // The two contributions a lit entry feeds, handed in as their bees hand them in
  // (journal/offer/journal-offer.drone.ts, cigar/shared/cigar-shared.drone.ts).
  m.contributions.registerPoolContribution(m.offer.journalEntryContribution())
  m.contributions.registerPoolContribution(m.cigarShared.sharedCigarContribution())

  stopPublishes = EffectBus.on<{ pools?: readonly { meaning: string; count: number }[] } | undefined>(m.lights.LIGHTS_PUBLISHED, published => {
    if (!published?.pools) return
    publishes.push(published.pools.find(pool => pool.meaning === m.row.JOURNAL_ENTRY_MEANING)?.count ?? -1)
  })
}, 180_000)

afterAll(async () => {
  stopPublishes()
  try { await seam?.settled() } catch { /* nothing left running */ }
  seam?.using(null)
  choices?.using(null)
  current = null
  try { await hosts?.stop() } catch { /* the last case says why */ }
  if (fixturesTmpBefore === undefined) delete process.env['JOURNAL_FIXTURES_TMP']
  else process.env['JOURNAL_FIXTURES_TMP'] = fixturesTmpBefore
  if (scratchDir) rmSync(scratchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}, 60_000)

// ── the posting path, with stand-in means ───────────────────────────────────

/** Stand-in means for one entry: whether it is lit, what the host holds for it, and every call made. */
class Stood {
  lit = false
  /** What the host holds of the entry's row now; null where the host cannot be asked. */
  held: boolean | null = false
  readonly calls: string[] = []
  /** What a publish comes to: the journal pool's row count (null: the pool did not go), and what the host holds after it. */
  publish: (lit: boolean, nth: number) => { count: number | null; held: boolean | null } = lit => ({ count: lit ? 1 : 0, held: lit })
  #publishes = 0

  io(): PostPressIo {
    return {
      visitor: async () => false,
      lit: async () => this.lit,
      light: async (_route, on) => { this.calls.push(on ? 'light' : 'unlight'); this.lit = on; return true },
      publish: async (): Promise<PostPressPublished> => {
        this.calls.push(`publish:${this.lit ? 'lit' : 'unlit'}`)
        const said = this.publish(this.lit, ++this.#publishes)
        this.held = said.held
        return { ok: said.count !== null, pools: said.count === null ? [] : [{ meaning: 'journal:entry', count: said.count }] }
      },
      row: async () => ({ ok: true, sig: 'a'.repeat(64), journal: 'b'.repeat(64) }),
      circle: async () => ({ joined: false }),
      inCircle: async () => false,
      share: async () => false,
      wall: async () => ({ others: 0, pile: null }),
      holds: async () => this.held,
      nameCigar: async () => undefined,
      answers: async () => undefined,
    }
  }
}

describe('the posting path decides by what the host holds (stand-in means)', () => {
  let stood: Stood
  let entries = 0
  let route: string[]
  let key: string

  const standAt = async (): Promise<void> => {
    await quiet()
    current = null
    stood = new Stood()
    route = ['cigar-journal', `stood-${entries += 1}`]
    key = route.join('/')
    seam.using(stood.io())
    await seam.stand(route)
  }

  afterEach(async () => {
    await quiet()
    seam.using(null)
    await seam.stand([])
  })

  it('names the journal\'s store by the key the store registers under', () => {
    expect(JOURNAL_STORE).toBe(m.store.JOURNAL_STORE_KEY)
  })

  it('a post the host holds is published, on one publish', async () => {
    await standAt()
    const answer = await pressStamp('post', 'published', key)
    expect(answer).toMatchObject({ posted: 'published', entry: key })
    expect(answer.failed).toBeUndefined()
    expect(stood.calls).toEqual(['light', 'publish:lit'])
  })

  it('a publish that carried other entries\' rows and not this one is not a post: failed, and the light is put back', async () => {
    await standAt()
    // Two rows went, of two other lit entries; the host does not hold this entry's.
    stood.publish = () => ({ count: 2, held: false })
    const answer = await pressStamp('post', 'published', key)
    expect(answer).toMatchObject({ posted: null, failed: true })
    expect(stood.calls).toEqual(['light', 'publish:lit', 'unlight', 'publish:unlit'])
    expect(stood.lit).toBe(false)
  })

  it('the host holds the row though the publish counted none: the answer is what the host holds, published', async () => {
    await standAt()
    stood.publish = lit => ({ count: 0, held: lit })
    const answer = await pressStamp('post', 'published', key)
    expect(answer).toMatchObject({ posted: 'published' })
    expect(answer.failed).toBeUndefined()
    expect(stood.calls).toEqual(['light', 'publish:lit'])
    expect(stood.lit).toBe(true)
  })

  it('a row that reached the host while the light was being put back (0 rows, then 1) is answered published, and stays lit', async () => {
    await standAt()
    // The second contact sheet's sequence: the first publish carries no row, the one that puts the light back carries it.
    stood.publish = (_lit, nth) => nth === 1 ? { count: 0, held: false } : { count: 1, held: true }
    const answer = await pressStamp('post', 'published', key)
    expect(answer).toMatchObject({ posted: 'published' })
    expect(answer.failed).toBeUndefined()
    expect(stood.calls).toEqual(['light', 'publish:lit', 'unlight', 'publish:unlit', 'light'])
    expect(stood.lit).toBe(true)
  })

  it('where the host cannot be asked, the publish\'s own word stands', async () => {
    await standAt()
    stood.held = null
    stood.publish = lit => ({ count: lit ? 1 : 0, held: null })
    expect(await pressStamp('post', 'published', key)).toMatchObject({ posted: 'published' })
    expect(stood.calls).toEqual(['light', 'publish:lit'])

    await standAt()
    stood.held = null
    stood.publish = () => ({ count: 0, held: null })
    expect(await pressStamp('post', 'published', key)).toMatchObject({ posted: null, failed: true })
    expect(stood.calls).toEqual(['light', 'publish:lit', 'unlight', 'publish:unlit'])
  })

  it('a take leaves the host without the row and answers only me', async () => {
    await standAt()
    stood.lit = true
    stood.held = true
    await seam.stand(route)
    const answer = await pressStamp('take', 'published', key)
    expect(answer).toMatchObject({ posted: null })
    expect(answer.failed).toBeUndefined()
    expect(stood.calls).toEqual(['unlight', 'publish:unlit'])
  })

  it('a take the host did not follow answers failed, with the light back on: still published', async () => {
    await standAt()
    stood.lit = true
    stood.held = true
    await seam.stand(route)
    // Nothing went: the host holds the row as before.
    stood.publish = () => ({ count: null, held: true })
    const answer = await pressStamp('take', 'published', key)
    expect(answer).toMatchObject({ posted: 'published', failed: true })
    expect(stood.calls).toEqual(['unlight', 'publish:unlit', 'light'])
    expect(stood.lit).toBe(true)
  })

  it('an entry the host holds though its light is out (what the old race left) is taken off the host by a take', async () => {
    await standAt()
    stood.held = true
    const answer = await pressStamp('take', 'published', key)
    expect(answer).toMatchObject({ posted: null })
    expect(answer.failed).toBeUndefined()
    // Nothing to put out: what the lights say is published, and the row leaves.
    expect(stood.calls).toEqual(['publish:unlit'])
    expect(stood.held).toBe(false)
  })

  /** The standing record last said on the bus for an entry (the bus hands a new listener the last one at once). */
  const standing = (entry: string): Answer | undefined => {
    let last: Answer | undefined
    EffectBus.on<Answer>(NEWS, news => { last = news })()
    return last?.entry === entry ? last : undefined
  }

  it('the card turned up says published while the host holds the row of an entry whose light is out, until a take takes it off', async () => {
    await standAt()
    stood.held = true
    // Said at once, from what this device knows: the light is out.
    expect(await pressStamp('open', 'me', key)).toMatchObject({ posted: null, entry: key })
    await quiet()
    // Then the host is asked, and has the last word: "only you can read it" is not said over a row anyone can read.
    expect(standing(key)).toMatchObject({ posted: 'published', entry: key })
    expect(stood.calls, 'turning the card up lit and published nothing').toEqual([])
    const taken = await pressStamp('take', 'published', key)
    expect(taken).toMatchObject({ posted: null })
    expect(taken.failed).toBeUndefined()
    expect(stood.calls).toEqual(['publish:unlit'])
    await quiet()
    expect(standing(key)).toMatchObject({ posted: null })
  })

  it('a host that cannot say, or that lacks the newest row of a lit entry, never makes it less than published', async () => {
    await standAt()
    stood.lit = true
    // Edited since it was posted: the host holds an older row of it, which anyone can read.
    stood.held = false
    await seam.stand(route)
    expect(await pressStamp('open', 'me', key)).toMatchObject({ posted: 'published' })
    await quiet()
    expect(standing(key)).toMatchObject({ posted: 'published' })

    await standAt()
    stood.held = null
    expect(await pressStamp('open', 'me', key)).toMatchObject({ posted: null })
    await quiet()
    expect(standing(key)).toMatchObject({ posted: null })
  })

  it('one naming of an entry at a time: a post pressed straight after the card is turned up names after the card\'s naming has landed, then makes its row', async () => {
    await standAt()
    const means = stood.io()
    let underWay = 0
    let most = 0
    let namings = 0
    let namedAtPublish = -1
    seam.using({
      ...means,
      // A naming that takes a moment, as a keep through the journal's store does.
      nameCigar: async () => {
        most = Math.max(most, underWay += 1)
        await wait(60)
        underWay -= 1
        namings += 1
      },
      publish: async () => { namedAtPublish = namings; return means.publish() },
    })
    // The card turned up and the press straight behind it: the card's naming is under way when the post is carried.
    const [opened, posted] = await Promise.all([pressStamp('open', 'me', key), pressStamp('post', 'published', key)])
    expect(opened).toMatchObject({ posted: null, entry: key })
    expect(posted).toMatchObject({ posted: 'published', entry: key })
    expect(posted.failed).toBeUndefined()
    expect(namedAtPublish, 'the row was made and published once both namings had landed').toBe(2)
    await quiet()
    expect(most, 'never two namings of one entry side by side').toBe(1)
    expect(namings).toBe(2)
    expect(stood.calls).toEqual(['light', 'publish:lit'])
  })
})

// ── the choices seam, with stand-in means ───────────────────────────────────

describe('the drawer deals what others offered (stand-in means)', () => {
  const labelsOf = (dealt: readonly DecorChoice[]): string[] => dealt.map(choice => choice.label)
  const OWN = burnAspect.choices() as readonly DecorChoice[]

  afterEach(() => { choices.using(null) })

  it('after the aspect\'s own answers, each once: an answer someone typed that is a starter value is not dealt twice', async () => {
    const asked: unknown[] = []
    choices.using({
      hosts: async () => ['one.example', 'two.example'],
      read: async ask => {
        asked.push({ word: ask.word, hosts: [...ask.hosts], ids: ask.starter?.values.map(value => value.id) })
        return [{ label: 'Slow spiral', group: 'Offered by others' }, { label: 'razor EVEN' }, { label: 'Tunnelled' }, { label: 'slow  SPIRAL' }]
      },
    })
    const dealt = await choices.answers('burn', burnAspect, () => [])
    expect(labelsOf(dealt)).toEqual([...labelsOf(OWN), 'Slow spiral', 'Tunnelled'])
    expect(dealt.find(choice => choice.label === 'Slow spiral')).toEqual({ label: 'Slow spiral', group: 'Offered by others' })
    // Asked once, of the hosts the participant draws from, with the starter list the aspect's own ids make.
    expect(asked).toEqual([{ word: 'burn', hosts: ['one.example', 'two.example'], ids: [...BURN_IDS] }])
  })

  it('asks no host for the wheel\'s flavours, nor for the aspect that names the cigar', async () => {
    let reads = 0
    choices.using({ hosts: async () => ['one.example'], read: async () => { reads += 1; return [{ label: 'Smoked almond' }] } })
    expect(await choices.answers('flavour', { part: 'Flavour', choices: () => [] }, () => [])).toEqual([])
    expect(await choices.answers('humidor', { part: 'Cigar', names: true, choices: () => [{ label: 'Padrón 1964' }] }, () => [])).toEqual([{ label: 'Padrón 1964' }])
    expect(reads).toBe(0)
  })

  it('with no host to draw from, the answers are the aspect\'s own and nothing is read', async () => {
    let reads = 0
    choices.using({ hosts: async () => [], read: async () => { reads += 1; return [] } })
    expect(labelsOf(await choices.answers('burn', burnAspect, () => []))).toEqual(labelsOf(OWN))
    expect(reads).toBe(0)
  })

  it('hosts that never answer do not hold the drawer: it is dealt what was heard by then', async () => {
    choices.using({
      hosts: async () => ['slow.example'],
      wait: 60,
      read: ask => { ask.heard([{ label: 'Heard in time' }]); return new Promise<DecorChoice[]>(() => undefined) },
    })
    const started = Date.now()
    const dealt = await choices.answers('burn', burnAspect, () => [])
    expect(Date.now() - started).toBeLessThan(1_500)
    expect(labelsOf(dealt)).toEqual([...labelsOf(OWN), 'Heard in time'])
  })

  it('words asked one after another share one moment of hosts that never answer: a journal laid flat waits one moment in all, and a word asked after it waits for nothing', async () => {
    const MOMENT = 400
    const asked: string[] = []
    choices.using({
      hosts: async () => ['black-hole.example'],
      wait: MOMENT,
      read: ask => { asked.push(ask.word); return new Promise<DecorChoice[]>(() => undefined) },
    })
    // As the flat journal asks them (journal/flat/flat-journal-mount.ts): one word after another, each awaited.
    const started = performance.now()
    for (const word of ['burn', 'draw', 'cut']) {
      expect(labelsOf(await choices.answers(word, burnAspect, () => [])), word).toEqual(labelsOf(OWN))
    }
    const took = performance.now() - started
    expect(took, 'the first word waited its moment').toBeGreaterThanOrEqual(MOMENT - 25)
    expect(took, 'one moment in all, never one for each word').toBeLessThan(MOMENT * 2)
    // Each word's read was asked all the same, and goes on behind for the opening after.
    expect(asked).toEqual(['burn', 'draw', 'cut'])
    // The hosts were still reading when the moment was over: a word first asked now does not wait for them.
    const after = performance.now()
    expect(labelsOf(await choices.answers('pairing', burnAspect, () => []))).toEqual(labelsOf(OWN))
    expect(performance.now() - after, 'no second moment for hosts that never answered').toBeLessThan(MOMENT / 2)
    expect(asked).toEqual(['burn', 'draw', 'cut', 'pairing'])
  })

  it('hosts that answered within their moment are given another: a word first asked once it is over is still dealt what others offered', async () => {
    const MOMENT = 300
    choices.using({
      hosts: async () => ['quick.example'],
      wait: MOMENT,
      read: async ask => { await wait(20); return [{ label: `Offered for the ${ask.word}` }] },
    })
    expect(labelsOf(await choices.answers('burn', burnAspect, () => []))).toEqual([...labelsOf(OWN), 'Offered for the burn'])
    // A drawer opened later in the room, the first moment long over.
    await wait(MOMENT + 50)
    const started = performance.now()
    expect(labelsOf(await choices.answers('draw', burnAspect, () => []))).toEqual([...labelsOf(OWN), 'Offered for the draw'])
    expect(performance.now() - started, 'as long as the read, not the moment').toBeLessThan(MOMENT)
  })

  it('a read that fails leaves the aspect\'s own answers', async () => {
    choices.using({ hosts: async () => ['one.example'], read: async () => { throw new Error('the hosts are gone') } })
    expect(labelsOf(await choices.answers('burn', burnAspect, () => []))).toEqual(labelsOf(OWN))
  })

  it('shares the words of a published entry that are the participant\'s own: never a starter value, however spelled, nor a flavour', async () => {
    const offered: { host: string; word: string; typed: string }[] = []
    choices.using({
      hosts: async () => [],
      shipped: async () => null,
      offer: async ask => {
        offered.push({ host: ask.host, word: ask.word, typed: ask.typed })
        return { ok: true, value: ask.typed, host: ask.host, already: ask.typed === 'Tunnelled', values: [ask.typed] }
      },
    })
    // The burn drawer was opened: the answers the seal ships are known.
    await choices.answers('burn', burnAspect, () => [])
    const shared = await choices.share({
      burn: ['razor-even', 'Tunnelled', 'Slow  spiral', 'Razor EVEN'],
      flavour: ['Smoked almond'],
      // No drawer was opened for the draw and no artifact answers for it: an answer that reads as an id may be one it ships.
      draw: ['open', 'Snug at first'],
    }, ' Relay.Example ')
    expect(offered).toEqual([
      { host: 'relay.example', word: 'burn', typed: 'Tunnelled' },
      { host: 'relay.example', word: 'burn', typed: 'Slow spiral' },
      { host: 'relay.example', word: 'draw', typed: 'Snug at first' },
    ])
    expect(shared).toEqual([
      { word: 'burn', value: 'Tunnelled', ok: true, already: true },
      { word: 'burn', value: 'Slow spiral', ok: true, already: false },
      { word: 'draw', value: 'Snug at first', ok: true, already: false },
    ])
  })

  it('where no drawer was opened, the answers the word\'s artifact ships say what is the participant\'s own; with no host nothing is offered', async () => {
    const offered: string[] = []
    const asked: string[] = []
    choices.using({
      shipped: async word => { asked.push(word); return word === 'cut' ? [{ id: 'straight', label: 'Straight' }, { id: 'v-cut', label: 'V cut' }] : null },
      offer: async ask => { offered.push(ask.typed); return { ok: false, reason: 'failed', value: ask.typed, host: ask.host } },
    })
    expect(await choices.share({ cut: ['straight', 'V  Cut', 'bitten'] }, 'relay.example')).toEqual([{ word: 'cut', value: 'bitten', ok: false, reason: 'failed' }])
    expect(offered).toEqual(['bitten'])
    expect(asked).toEqual(['cut'])
    expect(await choices.share({ cut: ['bitten'] }, '')).toEqual([])
    expect(await choices.share(undefined, 'relay.example')).toEqual([])
    expect(offered).toEqual(['bitten'])
  })

  it('an offer that throws is answered failed, and the answers after it are still offered', async () => {
    const offered: string[] = []
    choices.using({
      shipped: async () => [],
      offer: async ask => {
        offered.push(ask.typed)
        if (ask.typed === 'First') throw new Error('the host went away')
        return { ok: true, value: ask.typed, host: ask.host, already: false, values: [ask.typed] }
      },
    })
    expect(await choices.share({ pairing: ['First', 'Second'] }, 'relay.example')).toEqual([
      { word: 'pairing', value: 'First', ok: false, reason: 'failed' },
      { word: 'pairing', value: 'Second', ok: true, already: false },
    ])
    expect(offered).toEqual(['First', 'Second'])
  })
})

// ── the same, on the two fixture hosts, with the hive's own means ───────────

/** One post, as it was pressed and as the host then stood. */
interface Posted {
  readonly who: Actor
  /** Which of the participant's posts it is, from one. */
  readonly nth: number
  readonly route: string[]
  readonly answer: Answer
  /** Whether the participant's home host offered the entry's row once the press was answered. */
  readonly held: boolean
  /** The `journal:entry` row count of every publish the press made. */
  readonly publishes: number[]
}

const told = (post: Posted): string =>
  `${post.who.name} #${post.nth}: answered ${post.answer.posted === 'published' ? 'published' : 'not posted'}${post.answer.failed ? ' (failed)' : ''}, `
  + `the host ${post.held ? 'holds' : 'does not hold'} it, publishes carried ${JSON.stringify(post.publishes)} rows`

describe('posting on the fixture hosts, with the hive\'s own means', () => {
  const posts: Posted[] = []
  let padron = ''
  let oliva = ''

  /** What each participant writes on the sheet of each smoke: the first line the cigar's name, where there is one. */
  const sheets = (who: Actor): { sheet: string; aspects?: Readonly<Record<string, readonly string[]>> }[] => who === ana
    ? [
        // Her own words for the burn, one of the seal's own answers beside them, and a flavour from the wheel.
        { sheet: `${NAMED.ana}\nBurn: Slow spiral, Razor even\nFlavour: Smoked almond`, aspects: { burn: ['Slow spiral', 'razor-even'], flavour: ['Smoked almond'] } },
        { sheet: `${OTHER}\nA long one after dinner.` },
        // No name on this sheet: its first line is a part.
        { sheet: 'Burn: Even', aspects: { burn: ['even'] } },
        { sheet: `${NAMED.ana}\nThe second of the box.` },
      ]
    : who === ben
      ? [
          { sheet: `${NAMED.ben}\nOn the porch.` },
          { sheet: 'Ashton VSG' },
          { sheet: 'My Father Le Bijou 1922\nDraw: Snug at first', aspects: { draw: ['Snug at first'] } },
          { sheet: 'Illusione Epernay' },
        ]
      : [
          { sheet: `${NAMED.cleo}\nWith coffee.` },
          { sheet: 'Tatuaje Havana VI' },
          { sheet: 'Crowned Heads Four Kicks' },
          { sheet: 'Warped La Colmena' },
        ]

  it('both hosts stand on this machine, on two origins', () => {
    expect(hosts, 'the fixture hosts started').not.toBeNull()
    expect(RELAY).toMatch(/^127\.0\.0\.1:\d+$/)
    expect(WORKER).toMatch(/^localhost:\d+$/)
    expect(hosts!.relay.port).not.toBe(hosts!.worker.port)
  })

  it('twelve posts by three participants, each on a hive that had posted nothing: none answers wrong, and each is one publish that carried its row', async () => {
    // Ana's drawer for the burn was opened before she wrote her own answer, as her room opened it.
    current = ana
    await choices.answers('burn', burnAspect, () => [])

    for (let round = 0; round < 4; round++) {
      for (const who of [ana, ben, cleo]) {
        const { sheet, aspects } = sheets(who)[round]!
        const route = await newSmoke(who, sheet, aspects)
        await sit(who, route)
        publishes.length = 0
        const answer = await pressStamp('post', 'published', pathOf(route))
        const sent = [...publishes]
        const held = await hostHolds(who, route)
        posts.push({ who, nth: round + 1, route, answer, held, publishes: sent })
      }
    }
    await quiet()

    expect(posts).toHaveLength(12)
    // THE UNIT: the answer of a press is what the host holds.
    expect(posts.filter(post => (post.answer.posted === 'published') !== post.held).map(told), 'an answer that differs from what the host holds').toEqual([])
    // And every one of them went: a first post to a host that takes it is posted.
    expect(posts.filter(post => post.answer.posted !== 'published' || post.answer.failed === true).map(told), 'a post that did not go').toEqual([])
    // One publish each, carrying every entry the participant has posted by then: never a publish without the row and another with it.
    expect(posts.map(post => post.publishes), posts.map(told).join('\n')).toEqual(posts.map(post => [post.nth]))
    // What a stranger reads from each home host: four rows by each participant, each naming an entry as its tile holds it.
    for (const who of [ana, ben, cleo]) {
      const rows = await offeredBy(who, m.row.JOURNAL_ENTRY_MEANING)
      expect(rows, `${who.name}'s rows on ${who.zone}`).toHaveLength(4)
      for (const post of posts.filter(one => one.who === who)) expect(await hostHolds(who, post.route), told(post)).toBe(true)
    }
    // The lights say the same: every one of the twelve is lit, in the tab's own storage and in the pool a Publish reads.
    for (const who of [ana, ben, cleo]) {
      current = who
      const { isCellPublic } = await import('../../../../presentation/tiles/tile-public.js')
      const { litTiles } = await import('../../../../pools/lit-tiles.js')
      const lit = (await litTiles()).map(tile => pathOf(tile.segments))
      for (const post of posts.filter(one => one.who === who)) {
        expect(isCellPublic(`/${post.route.slice(0, -1).join('/')}`, post.route.at(-1)!), told(post)).toBe(true)
        expect(lit, told(post)).toContain(pathOf(post.route))
      }
    }
  }, 300_000)

  it('a take leaves the host without the row and answers only me; posted again, the host holds it again', async () => {
    expect(posts, 'the twelve posts were made').toHaveLength(12)
    // Ben's pools are slow to remove a mark: a publish straight after the light is put out would still read it.
    const post = posts.filter(one => one.who === ben).at(-1)!
    await sit(ben, post.route)
    publishes.length = 0
    const taken = await pressStamp('take', 'published', pathOf(post.route))
    expect(taken, 'taken back').toMatchObject({ posted: null })
    expect(taken.failed).toBeUndefined()
    expect(await hostHolds(ben, post.route), 'the host no longer offers it').toBe(false)
    expect(publishes, 'one publish, without its row').toEqual([3])
    expect(await offeredBy(ben, m.row.JOURNAL_ENTRY_MEANING)).toHaveLength(3)

    publishes.length = 0
    const again = await pressStamp('post', 'published', pathOf(post.route))
    expect(again, 'posted again').toMatchObject({ posted: 'published' })
    expect(again.failed).toBeUndefined()
    expect(await hostHolds(ben, post.route)).toBe(true)
    expect(publishes).toEqual([4])
    await quiet()
  }, 120_000)

  it('a name written on the sheet makes a cigar record on the entry, offered beside its row; a wall on the other origin joins the three writers by it', async () => {
    expect(posts, 'the twelve posts were made').toHaveLength(12)
    const record = async (brand: string): Promise<string> => {
      const made = await m.cigar.makeCigarRecord({ brand })
      if (!made.ok) throw new Error(`cigar: ${JSON.stringify(made.refusal)}`)
      return made.sig
    }
    padron = await record(NAMED.ana)
    oliva = await record(OTHER)
    // One cigar, however its name was written.
    expect(await record(NAMED.ben)).toBe(padron)
    expect(await record(NAMED.cleo)).toBe(padron)

    const first = (who: Actor): Posted => posts.find(post => post.who === who && post.nth === 1)!
    for (const who of [ana, ben, cleo]) {
      const entry = await entryAt(who, first(who).route)
      expect(entry?.journal.cigar, `${who.name}'s entry names the cigar by its record`).toBe(padron)
      // The record is held beside the entry, and reads as the name written.
      const parsed = await m.cigar.parseCigarRecord(who.hive.heap.get(padron)!, padron)
      expect(parsed.ok && parsed.record.brand.normalize('NFC')).toBe('padrón-1964-anniversary')
      // The words on the sheet are the ones written: making the record changed nothing the participant wrote.
      current = who
      const written = await who.journal!.read(first(who).route)
      expect(written.from === 'journal' && written.text).toBe(sheets(who)[0]!.sheet)
      // And the host offers the record under the participant's own key, beside the row.
      expect(await listedBy(who, m.cigar.CIGAR_RECORD_MEANING), `${who.name}'s cigars on ${who.zone}`).toContain(padron)
    }
    // Ana's other cigar has its own record; a sheet with no name names no cigar, and is posted all the same.
    const byAna = (nth: number): Posted => posts.find(post => post.who === ana && post.nth === nth)!
    expect((await entryAt(ana, byAna(2).route))?.journal.cigar).toBe(oliva)
    expect((await entryAt(ana, byAna(3).route))?.journal.cigar).toBeUndefined()
    expect((await entryAt(ana, byAna(4).route))?.journal.cigar).toBe(padron)
    // The answers set down on the sheet are still the entry's.
    expect((await entryAt(ana, byAna(1).route))?.journal.aspects).toEqual({ burn: ['Slow spiral', 'razor-even'], flavour: ['Smoked almond'] })

    // Ben's wall, on the worker's origin, reading both: one pile for the cigar, three writers, two hosts.
    await quiet()
    current = ben
    m.pointer.forgetIndexMisses()
    const wall = await m.wall.readJournalWall({ zones: [WORKER, RELAY], posted: false }, { ownHost: () => WORKER, ownKey: () => ben.pubkey })
    const group = m.wall.wallGroups(wall.cards).find(one => one.cigar === padron)
    expect(group, 'the cigar has a pile on the wall').toBeDefined()
    expect([group!.writers, group!.hosts, group!.cards.length]).toEqual([3, 2, 4])
    expect(new Set(group!.cards.map(card => card.writer.key))).toEqual(new Set([ana.pubkey, ben.pubkey, cleo.pubkey]))
  }, 120_000)

  it('the name on the sheet is read as the one path reads written words: a name that names the entry\'s cigar keeps it, another name is followed, and a cigar chosen with more than a sheet can say is left as chosen', async () => {
    // Cleo's second smoke names "Tatuaje Havana VI": a record of the words alone, no maker being known.
    const post = posts.find(one => one.who === cleo && one.nth === 2)!
    current = cleo
    const before = await cleo.journal!.read(post.route)
    if (before.from !== 'journal') throw new Error('the entry cannot be read')
    const tatuaje = await m.cigar.makeCigarRecord({ brand: 'Tatuaje Havana VI' })
    expect(tatuaje.ok && before.journal.cigar === tatuaje.sig).toBe(true)

    const repost = async (text: string): Promise<void> => {
      await quiet()
      current = cleo
      const held = await cleo.journal!.read(post.route)
      if (held.from !== 'journal') throw new Error('the entry cannot be read')
      expect((await cleo.journal!.keep(post.route, { fields: held.journal, text })).ok).toBe(true)
      await sit(cleo, post.route)
      expect(await pressStamp('post', 'published', pathOf(post.route))).toMatchObject({ posted: 'published' })
    }
    // Posted again as it is: the name names the cigar the entry has, and nothing changes.
    await repost(before.text)
    expect((await entryAt(cleo, post.route))?.journal.cigar, 'the name names the cigar the entry has').toBe(tatuaje.ok && tatuaje.sig)

    // She corrects the name: the entry follows it, and the host holds the entry as it now reads.
    await repost('Tatuaje Havana VI Verocu\nThe name, corrected.')
    const verocu = await m.cigar.makeCigarRecord({ brand: 'Tatuaje Havana VI Verocu' })
    expect(verocu.ok && (await entryAt(cleo, post.route))?.journal.cigar === verocu.sig, 'the cigar follows the name').toBe(true)
    expect(await hostHolds(cleo, post.route), 'the host holds the entry as it now reads').toBe(true)
    expect(await listedBy(cleo, m.cigar.CIGAR_RECORD_MEANING), 'and offers its cigar').toContain(verocu.ok && verocu.sig)

    // A cigar chosen with its line and vitola, whose name is on the sheet: the name names it, and it stays.
    await quiet()
    current = cleo
    const chosen = await m.cigar.makeCigarRecord({ brand: 'Warped', line: 'La Colmena', vitola: 'Amado No. 44' })
    if (!chosen.ok) throw new Error(`cigar: ${JSON.stringify(chosen.refusal)}`)
    await cleo.hive.store.putResource(new Blob([exact(chosen.bytes)]))
    const fourth = posts.find(one => one.who === cleo && one.nth === 4)!
    const held = await cleo.journal!.read(fourth.route)
    if (held.from !== 'journal') throw new Error('the entry cannot be read')
    expect((await cleo.journal!.keep(fourth.route, { fields: { ...held.journal, cigar: chosen.sig } })).ok).toBe(true)
    await sit(cleo, fourth.route)
    expect(await pressStamp('post', 'published', pathOf(fourth.route))).toMatchObject({ posted: 'published' })
    expect((await entryAt(cleo, fourth.route))?.journal.cigar).toBe(chosen.sig)
    expect(await hostHolds(cleo, fourth.route)).toBe(true)

    // A cigar chosen with its wrapper (what no sheet's words say): a first line that names another stays a line.
    await quiet()
    current = cleo
    const wrapped = await m.cigar.makeCigarRecord({ brand: 'Crowned Heads', line: 'Four Kicks', wrapper: 'Ecuador Habano' })
    if (!wrapped.ok) throw new Error(`cigar: ${JSON.stringify(wrapped.refusal)}`)
    await cleo.hive.store.putResource(new Blob([exact(wrapped.bytes)]))
    const third = posts.find(one => one.who === cleo && one.nth === 3)!
    const was = await cleo.journal!.read(third.route)
    if (was.from !== 'journal') throw new Error('the entry cannot be read')
    expect((await cleo.journal!.keep(third.route, { fields: { ...was.journal, cigar: wrapped.sig }, text: 'A quiet one by the window' })).ok).toBe(true)
    await sit(cleo, third.route)
    expect(await pressStamp('post', 'published', pathOf(third.route))).toMatchObject({ posted: 'published' })
    expect((await entryAt(cleo, third.route))?.journal.cigar).toBe(wrapped.sig)
    expect(await hostHolds(cleo, third.route)).toBe(true)
    await quiet()
  }, 120_000)

  it('turning the card up makes the record too, and posts nothing', async () => {
    current = ben
    const route = await newSmoke(ben, 'Foundation The Tabernacle\nNot posted.')
    await sit(ben, route)
    publishes.length = 0
    const opened = await pressStamp('open', 'me', pathOf(route))
    expect(opened).toMatchObject({ posted: null, entry: pathOf(route) })
    await quiet()
    const made = await m.cigar.makeCigarRecord({ brand: 'Foundation The Tabernacle' })
    expect(made.ok && (await entryAt(ben, route))?.journal.cigar === made.sig, 'the entry names the cigar').toBe(true)
    expect(publishes, 'nothing was published').toEqual([])
    expect(await hostHolds(ben, route), 'and the host holds nothing of it').toBe(false)
    current = ben
    const { isCellPublic } = await import('../../../../presentation/tiles/tile-public.js')
    expect(isCellPublic(`/${route.slice(0, -1).join('/')}`, route.at(-1)!)).toBe(false)
  }, 60_000)

  it('words kept while the record was being made stay: the cigar is written onto the entry as it stands, never onto an older one', async () => {
    current = ben
    const route = await newSmoke(ben, 'Crowned Heads Mil Dias\nThe first third.')
    await sit(ben, route)
    // The card is turned up; the record is made behind the answer.
    expect(await pressStamp('open', 'me', pathOf(route))).toMatchObject({ posted: null, entry: pathOf(route) })
    // The pen is put down a moment later: the sheet is kept with more on it, as the draft keeps it.
    await wait(30)
    const before = await ben.journal!.read(route)
    if (before.from !== 'journal') throw new Error('the entry cannot be read')
    expect(before.journal.cigar, 'the record is not on the entry yet').toBeUndefined()
    const more = 'Crowned Heads Mil Dias\nThe first third.\nCedar, then pepper.'
    expect((await ben.journal!.keep(route, { fields: before.journal, text: more })).ok).toBe(true)
    await quiet()
    const after = await ben.journal!.read(route)
    if (after.from !== 'journal') throw new Error('the entry cannot be read')
    expect(after.text, 'the words kept meanwhile are the entry\'s words').toBe(more)
    const made = await m.cigar.makeCigarRecord({ brand: 'Crowned Heads Mil Dias' })
    expect(made.ok && after.journal.cigar === made.sig, 'and the entry names the cigar').toBe(true)
  }, 60_000)

  /**
   * The card turned up and the post pressed straight after it, as the stamp presses them, on a new smoke of Ana's
   * whose sheet names a cigar: no quiet between them, so the naming the card's turning up began is under way when
   * the post is carried. `slow`: that naming's keep arrives late, as a read and write through OPFS can, and lands
   * only once a publish has gone, or after a second: the post waits for it, and still goes within the stamp's wait.
   * (Two namings side by side that settle on the same cigar write once here: the store keeps no content it already
   * holds. What one naming at a time rules out, two that settle on different cigars, is held with stand-in means.)
   */
  const openThenPost = async (name: string, slow: boolean): Promise<void> => {
    expect(posts, 'the twelve posts were made').toHaveLength(12)
    const route = await newSmoke(ana, `${name}\nOpened and posted at once.`)
    await sit(ana, route)
    const before = (await offeredBy(ana, m.row.JOURNAL_ENTRY_MEANING)).length
    publishes.length = 0
    const journal = ana.journal!
    if (slow) {
      const keep = journal.keep.bind(journal)
      let first = true
      Object.defineProperty(journal, 'keep', {
        configurable: true,
        writable: true,
        value: async (...args: Parameters<typeof keep>) => {
          if (first) {
            first = false
            const until = Date.now() + 1_000
            while (!publishes.length && Date.now() < until) await wait(5)
          }
          return keep(...args)
        },
      })
    }
    try {
      const [opened, posted] = await Promise.all([
        pressStamp('open', 'me', pathOf(route)),
        pressStamp('post', 'published', pathOf(route)),
      ])
      const sent = [...publishes]
      expect(opened).toMatchObject({ posted: null, entry: pathOf(route) })
      expect(posted, 'posted').toMatchObject({ posted: 'published', entry: pathOf(route) })
      expect(posted.failed).toBeUndefined()
      expect(sent, 'one publish, carrying every row she has lit, this one with them').toEqual([before + 1])
      expect(await hostHolds(ana, route), 'the host holds the entry as the post left it').toBe(true)
      // Once everything the two presses began has landed, nothing changed the entry after its row was made.
      await quiet()
      expect(await hostHolds(ana, route), 'and as it stays').toBe(true)
      const made = await m.cigar.makeCigarRecord({ brand: name })
      expect(made.ok && (await entryAt(ana, route))?.journal.cigar === made.sig, 'the entry names the cigar on its sheet').toBe(true)
      expect(publishes, 'no publish after the press').toEqual([before + 1])
    } finally {
      delete (journal as { keep?: unknown }).keep
    }
  }

  it('the card turned up and the post pressed straight after, as the stamp presses them: published on one publish carrying the row, and the host holds the entry as it stays', async () => {
    await openThenPost('Arturo Fuente Hemingway Short Story', false)
  }, 60_000)

  it('the same, with the card\'s naming slow to land its keep: the post waits for it, and goes on one publish all the same', async () => {
    await openThenPost('Liga Privada No. 9', true)
  }, 60_000)

  it('an answer typed by one participant is in another\'s drawer, read from the second origin; a starter value and a flavour are not offered', async () => {
    expect(posts, 'the twelve posts were made').toHaveLength(12)
    await quiet()
    current = ben
    // Ben's tab is another browser. What Ana's own tab remembers is not his: when she first opened her drawer the
    // relay held nothing for the word, and a tab does not ask a host again for a while after such a miss
    // (sharing/pool-listing.ts, five minutes). In this spec every tab shares one memory, so it is emptied here.
    m.pointer.forgetIndexMisses()
    m.listing.forgetPoolMisses()
    const starter = { kind: 'choice-list' as const, word: 'burn', values: BURN_IDS.map(id => ({ id })) } as unknown as import('../../../journal/choices/choice-list.js').StarterList

    // What the relay, Ana's home host, holds for the word under her key: her own words, and nothing the seal ships.
    const onRelay = await m.shared.readSharedChoices({ word: 'burn', starter }, m.liveChoices.liveChoiceReadDeps([RELAY]))
    expect(onRelay.hosts, 'the relay answered').toMatchObject({ answered: 1, silent: 0 })
    expect(onRelay.values.filter(value => value.text !== undefined).map(value => [value.text, value.by])).toEqual([['Slow spiral', [ana.pubkey]]])
    expect(onRelay.values.filter(value => value.text === undefined).map(value => [value.id, value.by]), 'no starter value was offered as her words')
      .toEqual(BURN_IDS.map(id => [id, []]))
    // A flavour is the wheel's: none was offered, on either host.
    const flavours = await m.shared.readSharedChoices({ word: 'flavour', starter: null }, m.liveChoices.liveChoiceReadDeps([RELAY, WORKER]))
    expect(flavours.values).toEqual([])
    // Ben's own words for the draw are on HIS home host, the worker.
    const draws = await m.shared.readSharedChoices({ word: 'draw', starter: null }, m.liveChoices.liveChoiceReadDeps([WORKER]))
    expect(draws.values.map(value => [value.text, value.by])).toEqual([['Snug at first', [ben.pubkey]]])

    // Ben follows the relay, as the hosts window adds a host to the hosts he carries (sharing/community-hosts.ts).
    // His drawer, on the worker's origin, reads with the hive's own means: his home host and the hosts he follows,
    // as his wall reads them.
    const { addCommunityHost } = await import('../../../../sharing/community-hosts.js')
    expect(await addCommunityHost(RELAY), 'ben follows the relay').toBe(RELAY)
    choices.using(null)
    const dealt = await choices.answers('burn', burnAspect, () => [])
    expect(dealt.map(choice => choice.label)).toEqual([...(burnAspect.choices() as readonly DecorChoice[]).map(choice => choice.label), 'Slow spiral'])
    expect(dealt.at(-1)).toEqual({ label: 'Slow spiral' })
    // Cleo follows nobody: she draws from the worker alone, and is not dealt what only the relay holds.
    current = cleo
    m.pointer.forgetIndexMisses()
    m.listing.forgetPoolMisses()
    choices.using(null)
    expect((await choices.answers('burn', burnAspect, () => [])).map(choice => choice.label)).not.toContain('Slow spiral')
  }, 120_000)

  it('neither host was asked to leave this machine, and both stop', async () => {
    await quiet()
    expect(hosts!.relay.refused).toEqual([])
    expect(hosts!.worker.refused).toEqual([])
    const stopping = hosts!
    hosts = null
    await stopping.stop()
    await expect(fetch(`${stopping.relay.origin}/`, { signal: AbortSignal.timeout(2_000) })).rejects.toBeDefined()
    await expect(fetch(`${stopping.worker.origin}/`, { signal: AbortSignal.timeout(2_000) })).rejects.toBeDefined()
  }, 60_000)
})
