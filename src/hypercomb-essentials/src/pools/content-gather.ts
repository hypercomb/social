// pools/content-gather.ts
//
// One gather for a game's content, by family of meaning: the members a game
// ships, the participant's own, and those offered by the hosts a hive
// follows, each read strictly, verified by signature, deduplicated and kept
// in order. `first` reads this hive alone and never the network; `full` adds
// what the hosts offer. It knows no game: a family says how its members read.
//
// The answer is a pure function of the member set, whatever the host order,
// the timing or which source answered first:
//   1. one row per signature; its source is the first of shipped, own,
//      offered, and `hosts` names every host that offered it;
//   2. every member is read, and its closure atoms fetched and hashed again;
//      a member that does not read is refused whole, with one code;
//   3. members switched off are set aside;
//   4. two members claiming one id: the earlier source keeps it, then the
//      lower signature; the other is refused `id-taken`;
//   5. members and refusals are sorted by signature.

import { EffectBus, SignatureService } from '@hypercomb/core'
import { SOURCES_CHANGED, type SourcesState } from './lights-contract.js'
import { liveOfferedReadIo, readOfferedPools, type OfferedReadIo } from './offered-pool.js'
import { followedZones, readSourcesOff, sourcesState } from './pool-sources.js'

export interface ContentFamily<T> {
  /** 'family:name'. */
  readonly meaning: string
  /** The most bytes a member may have. */
  readonly maxBytes: number
  /** The most bytes one closure atom may have; the member's limit when absent. */
  readonly atomMaxBytes?: number
  /** Reads a member strictly. `source` is where the member came from, for a rule that depends on it. */
  read(bytes: Uint8Array, source: ContentSource): { ok: true; value: T; closure: readonly string[] } | { ok: false; code: string }
  /** With the closure atoms in hand: the finished value, and any atoms it names in turn. */
  complete?(value: T, atoms: ReadonlyMap<string, Uint8Array>): { ok: true; value: T; more?: readonly string[] } | { ok: false; code: string }
  /** For id collisions between members. */
  idOf?(value: T): string | null
}

export type ContentSource = 'shipped' | 'own' | 'offered'

export interface ContentMember<T> {
  readonly sig: string
  readonly value: T
  readonly source: ContentSource
  readonly hosts: readonly string[]
  /** The member's bytes, verified against its signature. */
  readonly bytes: Uint8Array
}
export interface ContentRefusal { readonly sig: string; readonly source: ContentSource; readonly host: string | null; readonly code: string }
export interface ContentAnswer<T> {
  readonly meaning: string
  readonly members: readonly ContentMember<T>[]
  /** Members that read but are switched off: never used, listed so a view can show them. */
  readonly off: readonly ContentMember<T>[]
  readonly refused: readonly ContentRefusal[]
  readonly network: 'none' | 'partial' | 'done'
}

/** What the gather reads the participant's own members through. */
export interface ContentStore {
  /** The signatures of the participant's own members of a meaning. */
  openPool(meaning: string): Promise<readonly string[]>
  getResourceLocal(sig: string): Promise<Uint8Array | null>
}

export interface ContentGatherInput {
  /** The members the game ships, as bytes; signed here. */
  readonly shipped: readonly Uint8Array[]
  readonly zones: readonly string[]
  /** Member signatures switched off. */
  readonly off: ReadonlySet<string>
  /** How hosts are read; one memoized io (`memoizedOfferedReadIo`) serves many meanings. */
  readonly io?: OfferedReadIo
  readonly store?: ContentStore
}

/** Members kept per meaning after the union: every shipped and own one, then
 *  the offered ones, lowest signature first, until the union holds this many. */
const MEMBERS_MAX = 256
/** Closure atoms one member may name, and how deep they may name more. */
const CLOSURE_ATOMS_MAX = 4
const CLOSURE_DEPTH_MAX = 2
/** How long `first` waits for the participant's own members. */
const OWN_WAIT_MS = 1_000
const SIG = /^[a-f0-9]{64}$/
const SOURCE_RANK: Readonly<Record<ContentSource, number>> = { shipped: 0, own: 1, offered: 2 }

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const signatureOf = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))
const bySig = (a: { sig: string }, b: { sig: string }): number => (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0)

// ── where from ──────────────────────────────────────────────────────────────

export interface ContentZonesDeps {
  /** The last state the domain shelf announced, or null when it has announced none. */
  readonly announced?: () => SourcesState | null
  readonly followed?: () => Promise<readonly string[]>
  readonly off?: () => Promise<readonly string[]>
}

/** The shelf's last announcement: the bus replays it to a new listener at once, or not at all. */
const lastAnnounced = (): SourcesState | null => {
  const seen: { state: SourcesState | null } = { state: null }
  EffectBus.on<SourcesState>(SOURCES_CHANGED, state => { seen.state = state })()
  return seen.state
}

/**
 * The hosts content is read from: the hive's own shelf. The zones it last
 * announced when it has; else the hosts this hive follows, less those
 * switched off. Never throws.
 */
export async function contentZones(deps: ContentZonesDeps = {}): Promise<readonly string[]> {
  try {
    const announced = (deps.announced ?? lastAnnounced)()
    if (announced && Array.isArray(announced.zones)) return [...announced.zones]
    const [all, off] = await Promise.all([(deps.followed ?? (() => followedZones()))(), (deps.off ?? (() => readSourcesOff()))()])
    return sourcesState(all, off, '').zones
  } catch { return [] }
}

/** One io for a whole gather: each host's ledger, each key's index and the
 *  participant's own host are read once, however many meanings ask. */
export function memoizedOfferedReadIo(base: OfferedReadIo = {}): Required<OfferedReadIo> {
  const live = liveOfferedReadIo()
  const keysOf = base.keysOf ?? live.keysOf
  const indexOf = base.indexOf ?? live.indexOf
  const own = base.own ?? live.own
  const offerersOf = base.offerersOf ?? live.offerersOf
  const keys = new Map<string, Promise<readonly string[]>>()
  const indexes = new Map<string, Promise<Record<string, string> | null>>()
  const offerers = new Map<string, Promise<readonly string[]>>()
  let owned: Promise<{ host: string; pubkey: string } | null> | null = null
  return {
    keysOf: host => {
      let held = keys.get(host)
      if (!held) { held = keysOf(host); keys.set(host, held) }
      return held
    },
    indexOf: (host, pubkey) => {
      const key = `${host} ${pubkey}`
      let held = indexes.get(key)
      if (!held) { held = indexOf(host, pubkey); indexes.set(key, held) }
      return held
    },
    atom: base.atom ?? live.atom,
    own: () => (owned ??= own()),
    offerersOf: (host, meaning) => {
      const key = `${host} ${meaning}`
      let held = offerers.get(key)
      if (!held) { held = offerersOf(host, meaning); offerers.set(key, held) }
      return held
    },
  }
}

// ── the gather ──────────────────────────────────────────────────────────────

interface Candidate { readonly sig: string; readonly bytes: Uint8Array; readonly source: ContentSource; readonly hosts: string[] }

const shippedCandidates = async (shipped: readonly Uint8Array[]): Promise<Candidate[]> =>
  Promise.all(shipped.map(async bytes => ({ sig: await signatureOf(bytes), bytes, source: 'shipped' as const, hosts: [] })))

/** The participant's own members: kept only when the bytes hash to the name they are listed under. */
async function ownCandidates(meaning: string, store: ContentStore | undefined): Promise<{ found: Candidate[]; refused: ContentRefusal[] }> {
  const found: Candidate[] = []
  const refused: ContentRefusal[] = []
  if (!store) return { found, refused }
  const listed = await store.openPool(meaning).catch(() => [] as readonly string[])
  const sigs = [...new Set(listed.map(sig => String(sig ?? '').toLowerCase()).filter(sig => SIG.test(sig)))].slice(0, MEMBERS_MAX)
  for (const sig of sigs) {
    const bytes = await store.getResourceLocal(sig).catch(() => null)
    if (bytes && await signatureOf(bytes) === sig) found.push({ sig, bytes, source: 'own', hosts: [] })
    else refused.push({ sig, source: 'own', host: null, code: 'bad-signature' })
  }
  return { found, refused }
}

/** Resolves after `ms` with `fallback` unless the promise answers first. */
const within = <T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> => new Promise(resolve => {
  const timer = setTimeout(() => resolve(fallback), ms)
  promise.then(value => { clearTimeout(timer); resolve(value) }, () => { clearTimeout(timer); resolve(fallback) })
})

/** One row per signature: the first source kept, every offering host named in order. */
function unionOf(groups: readonly (readonly Candidate[])[]): Candidate[] {
  const union = new Map<string, Candidate>()
  for (const group of groups) {
    for (const candidate of group) {
      const held = union.get(candidate.sig)
      if (!held) { union.set(candidate.sig, { ...candidate, hosts: [...candidate.hosts] }); continue }
      for (const host of candidate.hosts) if (!held.hosts.includes(host)) held.hosts.push(host)
    }
  }
  // Hosts in a fixed order, so the answer never depends on which host was asked first.
  for (const row of union.values()) row.hosts.sort()
  const rows = [...union.values()].sort(bySig)
  const kept = rows.filter(row => row.source !== 'offered')
  const offered = rows.filter(row => row.source === 'offered').slice(0, Math.max(0, MEMBERS_MAX - kept.length))
  return [...kept, ...offered].sort(bySig)
}

interface Context {
  readonly io: OfferedReadIo | null
  readonly store: ContentStore | undefined
}

/** One atom: from the hosts that offered the member, in order, then the store; only bytes that hash to the name. */
async function atomFor(sig: string, candidate: Candidate, context: Context, limit: number): Promise<Uint8Array | null> {
  const fits = async (bytes: Uint8Array | null): Promise<boolean> =>
    !!bytes && bytes.byteLength <= limit && await signatureOf(bytes) === sig
  if (context.io?.atom) {
    for (const host of candidate.hosts) {
      const bytes = await context.io.atom(host, sig, limit).catch(() => null)
      if (await fits(bytes)) return bytes
    }
  }
  const held = context.store ? await context.store.getResourceLocal(sig).catch(() => null) : null
  return await fits(held) ? held : null
}

/** Fetches a member's closure and lets the family finish it: at most four atoms, two levels deep. */
async function closeOver<T>(family: ContentFamily<T>, value: T, closure: readonly string[], candidate: Candidate, context: Context):
  Promise<{ ok: true; value: T } | { ok: false; code: string }> {
  const limit = family.atomMaxBytes ?? family.maxBytes
  const atoms = new Map<string, Uint8Array>()
  let wanted = [...new Set(closure)]
  let current = value
  for (let depth = 0; depth < CLOSURE_DEPTH_MAX && wanted.length > 0; depth++) {
    if (atoms.size + wanted.length > CLOSURE_ATOMS_MAX) return { ok: false, code: 'closure-refused' }
    for (const sig of wanted) {
      const bytes = SIG.test(sig) ? await atomFor(sig, candidate, context, limit) : null
      if (!bytes) return { ok: false, code: 'closure-missing' }
      atoms.set(sig, bytes)
    }
    if (!family.complete) return { ok: true, value: current }
    let done: ReturnType<NonNullable<ContentFamily<T>['complete']>>
    try { done = family.complete(current, atoms) } catch { done = { ok: false, code: 'bad-text' } }
    if (!done.ok) return done
    current = done.value
    wanted = [...new Set(done.more ?? [])].filter(sig => !atoms.has(sig))
  }
  return wanted.length > 0 ? { ok: false, code: 'closure-refused' } : { ok: true, value: current }
}

async function admit<T>(
  family: ContentFamily<T>,
  candidates: readonly Candidate[],
  early: readonly ContentRefusal[],
  off: ReadonlySet<string>,
  context: Context,
  network: ContentAnswer<T>['network'],
): Promise<ContentAnswer<T>> {
  const refused: ContentRefusal[] = [...early]
  const refuse = (candidate: Candidate, code: string): void => {
    refused.push({ sig: candidate.sig, source: candidate.source, host: candidate.hosts[0] ?? null, code })
  }
  const read: ContentMember<T>[] = []
  for (const candidate of candidates) {
    if (candidate.bytes.byteLength > family.maxBytes) { refuse(candidate, 'too-large'); continue }
    let reading: ReturnType<ContentFamily<T>['read']>
    try { reading = family.read(candidate.bytes, candidate.source) } catch { reading = { ok: false, code: 'bad-text' } }
    if (!reading.ok) { refuse(candidate, reading.code); continue }
    const closed = reading.closure.length > 0
      ? await closeOver(family, reading.value, reading.closure, candidate, context)
      : { ok: true as const, value: reading.value }
    if (!closed.ok) { refuse(candidate, closed.code); continue }
    read.push({ sig: candidate.sig, value: closed.value, source: candidate.source, hosts: candidate.hosts, bytes: candidate.bytes })
  }

  // Every member that read claims its id, switched off or not: a member set
  // aside keeps its id, so nothing ever stands in for it.
  const claims = [...read].sort((a, b) => SOURCE_RANK[a.source] - SOURCE_RANK[b.source] || bySig(a, b))
  const claimed = new Set<string>()
  const members: ContentMember<T>[] = []
  const setAside: ContentMember<T>[] = []
  for (const member of claims) {
    let id: string | null
    try { id = family.idOf?.(member.value) ?? null } catch {
      refused.push({ sig: member.sig, source: member.source, host: member.hosts[0] ?? null, code: 'bad-text' })
      continue
    }
    if (id !== null) {
      if (claimed.has(id)) { refused.push({ sig: member.sig, source: member.source, host: member.hosts[0] ?? null, code: 'id-taken' }); continue }
      claimed.add(id)
    }
    if (off.has(member.sig)) setAside.push(member)
    else members.push(member)
  }
  return {
    meaning: family.meaning,
    members: members.sort(bySig),
    off: setAside.sort(bySig),
    refused: refused.sort(bySig),
    network,
  }
}

/**
 * Gathers one family. `first`: the shipped members and the participant's own
 * (waiting at most a second for the store), never the network. `full`: those
 * and every member the zones offer, waiting for the store however long it
 * takes, so it never says done without the participant's own. Each starts
 * when first asked for, so a caller that wants only one pays for only one.
 * Neither throws: a family whose `read`, `complete` or `idOf` throws refuses
 * that one member.
 */
export function gatherContent<T>(family: ContentFamily<T>, input: ContentGatherInput): {
  readonly first: Promise<ContentAnswer<T>>
  readonly full: Promise<ContentAnswer<T>>
} {
  // Each answer is worked out the first time it is asked for, and only once.
  let shippedRead: Promise<Candidate[]> | null = null
  let ownRead: ReturnType<typeof ownCandidates> | null = null
  let first: Promise<ContentAnswer<T>> | null = null
  let full: Promise<ContentAnswer<T>> | null = null
  const shipped = (): Promise<Candidate[]> => (shippedRead ??= shippedCandidates(input.shipped))
  const own = (): ReturnType<typeof ownCandidates> => (ownRead ??= ownCandidates(family.meaning, input.store))
  const local: Context = { io: null, store: input.store }

  const answerFirst = async (): Promise<ContentAnswer<T>> => {
    const mine = await within(own(), OWN_WAIT_MS, { found: [], refused: [] })
    return admit(family, unionOf([await shipped(), mine.found]), mine.refused, input.off, local, 'none')
  }

  /** The participant's own members, however long the store takes. */
  const allOwn = (): ReturnType<typeof ownCandidates> => own().catch(() => ({ found: [], refused: [] }))

  const answerFull = async (): Promise<ContentAnswer<T>> => {
    const zones = [...input.zones]
    if (zones.length === 0) {
      const mine = await allOwn()
      return admit(family, unionOf([await shipped(), mine.found]), mine.refused, input.off, local, 'none')
    }
    const io = input.io ?? memoizedOfferedReadIo()
    const offered = await readOfferedPools(zones, family.meaning, { io, maxMemberBytes: family.maxBytes })
    const mine = await allOwn()
    const fromHosts: Candidate[] = offered.map(member => ({ sig: member.sig, bytes: member.bytes, source: 'offered' as const, hosts: [...member.hosts] }))
    return admit(family, unionOf([await shipped(), mine.found, fromHosts]), mine.refused, input.off, { io, store: input.store }, 'done')
  }

  return {
    get first() { return (first ??= answerFirst()) },
    get full() { return (full ??= answerFull()) },
  }
}
