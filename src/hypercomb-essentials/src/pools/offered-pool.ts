// pools/offered-pool.ts
//
// A POOL OF MEANING, OFFERED FROM YOUR OWN ROOT DOMAIN AND GATHERED FROM THE
// HOSTS YOU FOLLOW. The two halves of one row of the relational database
// (documentation/pools-as-relational-database.md, T9):
//
//   LEAVING  a participant sends their members to the host they named and
//            stamps ONE key in their own signed index there, `pool:<meaning>`,
//            with the signature of a list document `{ meaning, members }` (the
//            shape sharing/published-pools.ts reads and mail/template-pool.ts
//            writes; its newest page when it runs past one, below). The parts
//            go before the head that names them (T1). With no members the key
//            is cleared: a withdrawal, never a delete, so bytes already on a
//            host stay valid (H4, M3).
//   GATHERING a reader learns a followed host's publisher keys from its
//            ledger and from the host's listing of who offers the pool,
//            sign('pool:<meaning>') (its guests and tenants, whom no ledger
//            binds), reads each key's signed index, takes the key's list and
//            fetches every member from that same host. The table is the union
//            across hosts, one row per signature (M3, P1).
//
// A LIST THAT GROWS PAST ONE PAGE (W2-25). One list document names at most
// OFFERED_MAX_MEMBERS members: the bound every host that carries a pool and
// every older reader holds a list to. A longer list is left as PAGES, each a
// list document of its own, `{ meaning, members, older? }`: the page the key
// names holds the newest OFFERED_MAX_MEMBERS, and `older` names the page that
// holds the members before them, back to the first. The older pages are cut
// from the first member on, so a Publish that adds members changes only the
// page the key names and the older page that was not yet full, and adds pages
// after it: every full page keeps its bytes and its signature, and stays
// valid on every host that holds it (H4). A Publish keeps the order the list
// was left in (the key's own pages, read back through its own store), so a
// member already offered never moves to another page because the lit tiles
// were read in another order. A reader takes every key's newest page before
// any key's older one, and still credits a member to the first key, in key
// order, that offers it. An older reader, and a host that carries the pool,
// read the page the key names: the newest members, as many as one list ever
// named.
//
// A listing is never proof (M1, M2): the index is trusted by its signature,
// and the list and every member only when the bytes hash to the name they
// were asked by (S3, T2). Whom a hive reads is the caller's choice (T5); this
// file reads exactly the hosts it is handed and writes only to the one named.
// It knows nothing about what a member is. Every read is bounded in time,
// size and count (a body is let go the moment it runs past its size, never
// measured after it was held whole), and nothing here throws: a refusal is
// words, an unreachable host is an empty answer. Nothing registers here.

import { I18N_IOC_KEY, SignatureService, get, registerPoolMeaning, type I18nProvider } from '@hypercomb/core'
import { HOST_CONCURRENCY, fetchWithDeadline, mapBounded } from '../sharing/bounded-fetch.js'
import { clearHiveRoot, fetchHiveIndex, ownHiveRoot, setHiveRoot } from '../sharing/hive-pointer.js'
import { prepareAnchorHosts, publisherKeyHex } from '../sharing/key-list.client.js'
import { isPublishNode, originOf, zoneDoor } from '../sharing/zone-door.js'
import { readBodyCapped } from './bounded-body.js'

/** As many members as one list document names: one page of a list (sharing/published-pools.ts; the hosts' CARRY_MEMBERS). */
export const OFFERED_MAX_MEMBERS = 64
/** As many pages as one key's list runs to: the page its index names, then the older pages that one leads to. */
export const OFFERED_PAGES_MAX = 8
/** As many members as one key offers of one meaning on one host, across its pages. */
export const OFFERED_KEY_MAX_MEMBERS = OFFERED_PAGES_MAX * OFFERED_MAX_MEMBERS
/** As many members as one read takes from one host, across all its keys. */
export const OFFERED_HOST_MAX_MEMBERS = 512
/** Atoms one publish carries beside its members, what the members name: eight a member, as when a list was one page. */
export const OFFERED_CLOSURE_MAX = 8 * OFFERED_KEY_MAX_MEMBERS

const SIG = /^[a-f0-9]{64}$/
const LIST_MAX_BYTES = 64 * 1024
const MEMBER_MAX_BYTES = 256 * 1024
const LEDGER_MAX_BYTES = 1_000_000
/** A host's listing of who offers one pool: keys, one per line. */
const OFFERERS_MAX_BYTES = 64 * 1024
const NAME_MAX = 160
/** Publisher keys read on one host, the primary first, then its guests (grow, don't cap). */
export const OFFERED_KEYS_MAX = 32
/** Hosts one gathering asks. */
const HOSTS_MAX = 16
const HOST_TIMEOUT_MS = 6_000

const STORE_KEY = '@hypercomb.social/Store'
const HOST_SYNC_KEY = '@diamondcoreprocessor.com/HostSyncService'

const t = (key: string, fallback: string, params?: Record<string, string | number>): string => {
  let said: string | undefined
  try { said = get<I18nProvider>(I18N_IOC_KEY)?.t(key, params) } catch { said = undefined }
  const text = said && said !== key ? said : fallback
  return params ? text.replace(/\{(\w+)\}/g, (hole, name: string) => name in params ? String(params[name]) : hole) : text
}

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const signatureOf = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))

/** A pool meaning this file will offer or gather: `family:name`, no spaces (P4). */
const isOfferedMeaning = (meaning: unknown): meaning is string =>
  typeof meaning === 'string' && meaning.includes(':') && !/\s/.test(meaning) && meaning.length <= NAME_MAX

/** The key a publisher's signed index names an offered pool under. */
export const offeredRootKey = (meaning: string): string => `pool:${meaning}`

/** One page's canonical bytes: the meaning, the members once each in the order given, then the page before it when there is one. */
export const offeredPageBytes = (meaning: string, members: readonly string[], older?: string | null): Uint8Array =>
  new TextEncoder().encode(JSON.stringify(older
    ? { meaning, members: [...new Set(members)], older }
    : { meaning, members: [...new Set(members)] }))

/** The list document's canonical bytes: the meaning, then the members once each in the order given. One page, naming no other. */
export const offeredListBytes = (meaning: string, members: readonly string[]): Uint8Array =>
  offeredPageBytes(meaning, members)

/** One page of a list: its members, and the signature of the page before it (null for the first). */
export interface OfferedListPage {
  members: string[]
  older: string | null
}

/** A page of a list for `meaning`, its members once each, or null when the bytes are not such a page.
 *  An `older` that is no signature names no page: the page stands as an older reader reads it. */
export const offeredPageOf = (bytes: Uint8Array, meaning: string): OfferedListPage | null => {
  try {
    if (bytes.byteLength > LIST_MAX_BYTES) return null
    const doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null
    const page = doc as { meaning?: unknown; members?: unknown; older?: unknown }
    if (page.meaning !== meaning || !Array.isArray(page.members) || page.members.length > OFFERED_MAX_MEMBERS) return null
    if (!page.members.every(member => typeof member === 'string' && SIG.test(member))) return null
    const older = typeof page.older === 'string' && SIG.test(page.older) ? page.older : null
    return { members: [...new Set(page.members as string[])], older }
  } catch { return null }
}

/** The members a list document names for `meaning`, once each, or null when the bytes are not such a list. One page only. */
export const offeredMembersOf = (bytes: Uint8Array, meaning: string): string[] | null =>
  offeredPageOf(bytes, meaning)?.members ?? null

/** A page as it is kept and sent: its signature and its bytes. */
export interface OfferedPage {
  sig: string
  bytes: Uint8Array
}

/**
 * The pages a list of members is left as, in the order they are sent: the
 * first older page first, the page the key names last. Up to
 * OFFERED_MAX_MEMBERS members it is one page, the list document itself. Past
 * that, the page the key names holds the newest OFFERED_MAX_MEMBERS, and the
 * members before them are cut into pages from the first member on, each
 * naming the page before it, so adding members leaves every full older page
 * as it was. The caller bounds how many members there are.
 */
export async function offeredListPages(meaning: string, members: readonly string[]): Promise<OfferedPage[]> {
  const all = [...new Set(members)]
  const before = all.slice(0, Math.max(0, all.length - OFFERED_MAX_MEMBERS))
  const pages: OfferedPage[] = []
  let older: string | null = null
  for (let at = 0; at < before.length; at += OFFERED_MAX_MEMBERS) {
    const bytes = offeredPageBytes(meaning, before.slice(at, at + OFFERED_MAX_MEMBERS), older)
    older = await signatureOf(bytes)
    pages.push({ sig: older, bytes })
  }
  const newest = offeredPageBytes(meaning, all.slice(before.length), older)
  pages.push({ sig: await signatureOf(newest), bytes: newest })
  return pages
}

/**
 * The members a key's list names, the first first, read back page by page
 * from the page `head` through `bytesOf`, each page kept only when its bytes
 * hash to its name. An order half known is no order: [] unless every page,
 * at most OFFERED_PAGES_MAX, was read whole.
 */
const listOrder = async (head: string | null | undefined, meaning: string, bytesOf: (sig: string) => Promise<Uint8Array | null>): Promise<string[]> => {
  const pages: string[][] = []
  let at = String(head ?? '').toLowerCase()
  while (SIG.test(at)) {
    if (pages.length >= OFFERED_PAGES_MAX) return []
    const bytes = await bytesOf(at).catch(() => null)
    const page = bytes && await signatureOf(bytes) === at ? offeredPageOf(bytes, meaning) : null
    if (!page) return []
    pages.unshift(page.members)
    at = page.older ?? ''
  }
  return pages.flat()
}

// ── leaving ─────────────────────────────────────────────────────────────────

/** What a publish does its work with. Injectable, so a spec needs no network and no IoC. */
export interface OfferedPublishDeps {
  /** Keep bytes in this hive's store; answers the signature they were kept under. */
  put(bytes: Uint8Array): Promise<string>
  /** The bytes this hive holds under a signature, or null. */
  bytesOf(sig: string): Promise<Uint8Array | null>
  /** Send these atoms to the host, in order, each read through `bytesOf`. */
  publish(host: string, sigs: readonly string[], bytesOf: (sig: string) => Promise<Uint8Array | null>): Promise<{ ok: true } | { ok: false; error: string }>
  /** Name a signature under a key in the participant's own signed index on the host. */
  stamp(host: string, key: string, sig: string): Promise<{ ok: boolean; reason?: string }>
  /** Take a key out of the participant's own signed index on the host. */
  clear(host: string, key: string): Promise<{ ok: boolean; reason?: string }>
  /** What the participant's own signed index on the host names under a key now, or null. Left out, a list
   *  past one page is cut in the order given, and a Publish may move members to other pages. */
  current?(host: string, key: string): Promise<string | null>
}

export type OfferedPublishResult =
  | {
    ok: true; host: string; meaning: string; count: number
    /** The extras that did not go, or were not tried once two had failed: the next publish sends them. Absent when every one went. */
    left?: readonly string[]
    /** The files this hive could not send at all (`stays`) that the host does not hold either: no publish from here sends them. Absent when there is none. */
    stayed?: readonly string[]
  }
  | { ok: false; reason: string }

/** After this many extras failed, the rest wait for the next publish. */
export const OFFERED_EXTRAS_FAILURES = 2

/** The large files that go beside a list, and the ones that cannot go from here. */
export interface OfferedBeside {
  /** Files to send, one at a time. */
  readonly extras?: readonly string[]
  /** Files this hive cannot send (not held here whole, larger than a publish carries): the host is only asked whether it holds each. */
  readonly stays?: readonly string[]
  /** What was already sent with the list: never sent twice. */
  readonly already?: Iterable<string>
}

/** What became of the files beside a list: those a later publish sends (`left`), and those no publish from here can (`stayed`). */
export interface OfferedBesideResult { readonly left: string[]; readonly stayed: string[] }

type PublishStore = {
  putResource?(blob: Blob, options?: { emit?: boolean }): Promise<string>
  getResourceLocal?(sig: string): Promise<Blob | null>
  getResource?(sig: string): Promise<Blob | null>
}
type PublishSync = {
  publishAtoms?(host: string, sigs: readonly string[], bytesOf: (sig: string) => Promise<Uint8Array | null>):
    Promise<{ ok: true } | { ok: false; error: string }>
  publicHostDomain?(): string
  ownHostDomain?(): string
}

/** This hive's own services as publish deps: its store, its host service, its key. Null when either is not loaded. */
export const liveOfferedPublishDeps = (): OfferedPublishDeps | null => {
  const store = get<PublishStore>(STORE_KEY)
  const sync = get<PublishSync>(HOST_SYNC_KEY)
  const putResource = store?.putResource?.bind(store)
  const publishAtoms = sync?.publishAtoms?.bind(sync)
  if (!store || !putResource || !publishAtoms) return null
  return {
    put: bytes => putResource(new Blob([exact(bytes)], { type: 'application/json' }), { emit: false }),
    bytesOf: async sig => {
      const blob = await store.getResourceLocal?.(sig).catch(() => null) ?? await store.getResource?.(sig).catch(() => null) ?? null
      return blob ? new Uint8Array(await blob.arrayBuffer()) : null
    },
    // A device that publishes for an anchor uploads AS the anchor only to a host
    // seen holding the anchor's key list with this device on it (anchorTagFor).
    // The index write carries the list, but these atoms go up BEFORE it, so the
    // list is carried here first; without it the host meets a stranger's key and
    // refuses the upload. A no-op for a device that is its own anchor.
    publish: async (host, sigs, bytesOf) => {
      await prepareAnchorHosts([host]).catch(() => undefined)
      return publishAtoms(host, sigs, bytesOf)
    },
    stamp: (host, key, sig) => setHiveRoot(host, key, sig),
    clear: (host, key) => clearHiveRoot(host, key),
    current: (host, key) => ownHiveRoot(host, key),
  }
}

const sigsIn = (values: readonly string[]): string[] | null => {
  const out = new Set<string>()
  for (const value of values) {
    const sig = String(value ?? '').trim().toLowerCase()
    if (!SIG.test(sig)) return null
    out.add(sig)
  }
  return [...out]
}

const sigsOnce = (values: Iterable<string> | undefined): string[] =>
  [...new Set([...(values ?? [])].map(value => String(value ?? '').trim().toLowerCase()))].filter(sig => SIG.test(sig))

/**
 * Send the large files that go BESIDE a list (a video, a voice note), ONE
 * FILE AT A TIME, to a host whose list is already stamped: a file a reader
 * fetches only when asked must never hold back the list that names it, or
 * any other pool's. One that does not go stops nothing and is named in
 * `left`; once OFFERED_EXTRAS_FAILURES of them failed the rest are not tried,
 * and are named in `left` too: the next publish sends them.
 *
 * `stays` are files this hive cannot send at all (not held here whole, or
 * larger than a publish carries). Nothing of them is read or sent: the host
 * is asked whether it holds each (another device may have sent it), and one
 * it does not hold is named in `stayed`, so what was left behind is said and
 * never passed over in silence. They are never counted as failures.
 * Never throws.
 */
export async function sendOfferedExtras(host: string, beside: OfferedBeside, given?: OfferedPublishDeps): Promise<OfferedBesideResult> {
  const left: string[] = []
  const stayed: string[] = []
  const already = new Set(sigsOnce(beside.already))
  const extras = sigsOnce(beside.extras).filter(sig => !already.has(sig))
  const stays = sigsOnce(beside.stays).filter(sig => !already.has(sig) && !extras.includes(sig))
  if (!extras.length && !stays.length) return { left, stayed }
  try {
    const zone = zoneDoor(host)
    const deps = given ?? liveOfferedPublishDeps()
    if (!zone || !isPublishNode(zone) || !deps) return { left: extras, stayed: stays }
    let failures = 0
    for (const sig of extras) {
      if (failures >= OFFERED_EXTRAS_FAILURES) { left.push(sig); continue }
      const went = await deps.publish(zone, [sig], one => deps.bytesOf(one)).catch((): { ok: false } => ({ ok: false }))
      if (went.ok) continue
      failures++
      left.push(sig)
    }
    // Handed no bytes, the sender can only find the file already held there.
    for (const sig of stays) {
      const there = await deps.publish(zone, [sig], () => Promise.resolve(null)).catch((): { ok: false } => ({ ok: false }))
      if (!there.ok) stayed.push(sig)
    }
    return { left, stayed }
  } catch {
    // Nothing above throws once a file is on its way: what was not shown to have gone is said, never passed over.
    return { left: extras, stayed: stays }
  }
}

/**
 * Leave `members` in the pool `meaning` on `host`: every closure atom, every
 * member and the list's pages are sent, the first page first, and only then is
 * the root key stamped with the signature of the page holding the newest
 * members. Past one page, the order the key's list was left in is kept: what
 * it named stays where it was, what is new comes after. With no members the
 * key is cleared and nothing is sent. Never throws.
 *
 * `extras` are large files the members name and a reader fetches only when
 * asked (a video, a voice note), and `stays` the ones this hive cannot send.
 * They are dealt with AFTER THE LIST IS STAMPED (`sendOfferedExtras`): a
 * large file on a dropping line takes minutes, and the list is already
 * whole without it. A list that did not go, or a stamp that was refused,
 * sends none. With neither, nothing here is different in any way.
 */
export async function publishOfferedPool(
  host: string,
  meaning: string,
  members: readonly string[],
  options: { closure?: readonly string[]; extras?: readonly string[]; stays?: readonly string[]; deps?: OfferedPublishDeps } = {},
): Promise<OfferedPublishResult> {
  try {
    if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true) {
      return { ok: false, reason: t('offered.refuse.readonly', 'This visitor hive cannot publish.') }
    }
    if (!isOfferedMeaning(meaning)) {
      return { ok: false, reason: t('offered.refuse.meaning', 'A pool is named family:name, with a colon and no spaces.') }
    }
    const zone = zoneDoor(host)
    if (!zone || !isPublishNode(zone)) {
      return { ok: false, reason: t('offered.refuse.host', 'Name the host to publish to first.') }
    }
    const wanted = sigsIn(members)
    const closure = sigsIn(options.closure ?? [])
    if (!wanted || !closure) {
      return { ok: false, reason: t('offered.refuse.signature', 'A member of the pool is not a signature.') }
    }
    if (wanted.length > OFFERED_KEY_MAX_MEMBERS) {
      return { ok: false, reason: t('offered.refuse.members', 'A pool offers at most {max} members from one host.', { max: OFFERED_KEY_MAX_MEMBERS }) }
    }
    if (closure.length > OFFERED_CLOSURE_MAX) {
      return { ok: false, reason: t('offered.refuse.closure', 'These members name more than {max} other pieces.', { max: OFFERED_CLOSURE_MAX }) }
    }
    const deps = options.deps ?? liveOfferedPublishDeps()
    if (!deps) return { ok: false, reason: t('offered.refuse.unavailable', 'Host sync is unavailable.') }
    const key = offeredRootKey(meaning)

    if (wanted.length === 0) {
      const cleared = await deps.clear(zone, key)
      return cleared.ok
        ? { ok: true, host: zone, meaning, count: 0 }
        : { ok: false, reason: cleared.reason ?? t('offered.refuse.index', 'The signed index refused the change.') }
    }

    // Past one page, the order the list was left in: its own pages, read back from this hive. Without
    // them it is cut in the order given, which is only ever a page moved, never a member lost.
    let before: string[] = []
    if (wanted.length > OFFERED_MAX_MEMBERS && deps.current) {
      try { before = await listOrder(await deps.current(zone, key), meaning, sig => deps.bytesOf(sig)) } catch { before = [] }
    }
    const offered = new Set(wanted)
    const pages = await offeredListPages(meaning, [...before.filter(sig => offered.has(sig)), ...wanted])
    const paged = new Map(pages.map(page => [page.sig, page.bytes]))
    // The store signs what it kept; another answer is not this list (S3).
    for (const page of pages) {
      if (await deps.put(page.bytes) !== page.sig) {
        return { ok: false, reason: t('offered.refuse.kept', 'The list of members could not be kept here.') }
      }
    }
    // The parts before the head that names them: what the members name, the members, then the pages, the first first.
    const head = pages[pages.length - 1]!.sig
    const atoms = [...new Set([...closure, ...wanted])].filter(sig => !paged.has(sig))
    const sent = await deps.publish(zone, [...atoms, ...pages.map(page => page.sig)], sig => {
      const bytes = paged.get(sig)
      return bytes ? Promise.resolve(bytes) : deps.bytesOf(sig)
    })
    if (!sent.ok) return { ok: false, reason: sent.error }
    const stamped = await deps.stamp(zone, key, head)
    if (!stamped.ok) return { ok: false, reason: stamped.reason ?? t('offered.refuse.index', 'The signed index refused the change.') }
    // The list is on the host and named. What goes beside it follows, one file at a time. One that is not a signature names nothing.
    const { left, stayed } = options.extras?.length || options.stays?.length
      ? await sendOfferedExtras(zone, { ...(options.extras ? { extras: options.extras } : {}), ...(options.stays ? { stays: options.stays } : {}), already: [...atoms, ...paged.keys()] }, deps)
      : { left: [], stayed: [] }
    return { ok: true, host: zone, meaning, count: wanted.length, ...(left.length ? { left } : {}), ...(stayed.length ? { stayed } : {}) }
  } catch {
    return { ok: false, reason: t('offered.refuse.failed', 'The pool could not be published.') }
  }
}

/** An unreadable index must never become an empty pool during an edit. */
export async function freshOfferedHead(host: string, pubkey: string, meaning: string): Promise<string | null> {
  const read = await fetchHiveIndex(host, pubkey, undefined, { fresh: true })
  if (!read.ok) {
    if (read.reason === 'http' && read.status === 404) return null
    throw new Error('Could not verify the current hive index.')
  }
  return read.manifest.roots[offeredRootKey(meaning)] ?? null
}

/** Read all pages before changing one member. Leave existing member atoms
 * on the host and upload only new members and list pages. Recheck the
 * publisher and head before committing an edit after an asynchronous upload. */
export async function editOfferedPool(
  host: string, meaning: string, remove: readonly string[], add: readonly string[],
  head: () => Promise<string | null>, deps: OfferedPublishDeps, io: OfferedReadIo,
): Promise<OfferedPublishResult> {
  const before = await head()
  const held = before === null ? [] : await listOrder(before, meaning, async sig =>
    await deps.bytesOf(sig).catch(() => null) ?? await io.atom?.(host, sig, LIST_MAX_BYTES) ?? null)
  if (before !== null && !held.length) return { ok: false, reason: 'Could not verify every page of the current pool.' }
  const removed = new Set(remove)
  const members = [...new Set([...held.filter(sig => !removed.has(sig)), ...add])]
  if (held.length === members.length && held.every((sig, index) => members[index] === sig))
    return { ok: true, host, meaning, count: members.length }
  const unchanged = new Set(held)
  const conflict = { ok: false, reason: 'The hive changed during publishing. Retrying.' }
  return publishOfferedPool(host, meaning, members, { deps: {
    put: bytes => deps.put(bytes),
    bytesOf: sig => deps.bytesOf(sig),
    publish: async (zone, sigs, bytesOf) => await head() === before
      ? deps.publish(zone, sigs.filter(sig => !unchanged.has(sig)), bytesOf)
      : { ok: false, error: conflict.reason },
    stamp: async (zone, key, sig) => await head() === before ? deps.stamp(zone, key, sig) : conflict,
    clear: async (zone, key) => await head() === before ? deps.clear(zone, key) : conflict,
  } })
}

// ── gathering ───────────────────────────────────────────────────────────────

/** One member a host offered: where, under whose key, and its verified bytes. */
export interface OfferedMember {
  host: string
  pubkey: string
  sig: string
  bytes: Uint8Array
  /** The key is a guest on the host: only its listing of who offers the pool names it, no ledger does. */
  guest?: true
}

/** Who offered a member on one host: the first key there that did, and whether it is a guest. */
export interface OfferedBy { host: string; pubkey: string; guest?: true }

/** A member of the union across hosts: `host` is the first that offered it, `hosts` every one that
 *  did, and `offers` who offered it on each of them. */
export type OfferedMemberUnion = OfferedMember & { hosts: string[]; offers: OfferedBy[] }

/** What a read does its work with. Every part optional: the live one stands in for any left out. */
export interface OfferedReadIo {
  /** The publisher keys a host's ledger names for it, the primary first. */
  keysOf?(host: string): Promise<readonly string[]>
  /** The keys a host lists as offering the pool `meaning`, at sign('pool:<meaning>'). */
  offerersOf?(host: string, meaning: string): Promise<readonly string[]>
  /** One key's verified roots on a host, or null for none or not verified. */
  indexOf?(host: string, pubkey: string): Promise<Record<string, string> | null>
  /** The bytes a host serves under a signature, no larger than `limit`, or null. */
  atom?(host: string, sig: string, limit: number): Promise<Uint8Array | null>
  /** The participant's own named host and the key they publish under, or null. */
  own?(): Promise<{ host: string; pubkey: string } | null>
}

/** The publishers of the site that answers at `zone`, as its ledger names them: primary first. */
const ledgerKeys = (text: string, zone: string): string[] => {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return [] }
  const rows = Array.isArray(raw) ? raw : Array.isArray((raw as { sites?: unknown } | null)?.sites) ? (raw as { sites: unknown[] }).sites : []
  const keys: string[] = []
  for (const row of rows.slice(0, 500)) {
    if (!row || typeof row !== 'object') continue
    const site = row as Record<string, unknown>
    const doors = Array.isArray(site['hosts']) ? (site['hosts'] as unknown[]).slice(0, 24) : []
    const hosts = [site['host'], ...doors.map(door => (door as { host?: unknown } | null)?.host)]
      .map(host => typeof host === 'string' ? host.trim().toLowerCase() : '')
    if (!hosts.includes(zone)) continue
    const publishers = (Array.isArray(site['publishers']) ? site['publishers'] as unknown[] : []).slice(0, 16)
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
      .sort((a, b) => Number(b['primary'] === true) - Number(a['primary'] === true))
    for (const publisher of publishers) {
      const key = String(publisher['pubkey'] ?? '').toLowerCase()
      if (SIG.test(key) && !keys.includes(key)) keys.push(key)
    }
  }
  return keys
}

const liveKeysOf = async (host: string): Promise<readonly string[]> => {
  try {
    const ledger = await registerPoolMeaning('host:publications')
    const response = await fetchWithDeadline(`${originOf(host)}/${ledger}?held`, { cache: 'no-store' }, { timeoutMs: HOST_TIMEOUT_MS })
    if (!response.ok || response.status === 204) return []
    const bytes = await readBodyCapped(response, LEDGER_MAX_BYTES)
    return bytes ? ledgerKeys(new TextDecoder().decode(bytes), host) : []
  } catch { return [] }
}

/** The keys a host lists at sign('pool:<meaning>'): whose signed index there
 *  names the pool (documentation/pools-guests-and-follower-hosts-plan.md, A3).
 *  A host without the listing answers 204 or 404, and the ledger alone stands. */
const liveOfferersOf = async (host: string, meaning: string): Promise<readonly string[]> => {
  try {
    const address = await signatureOf(new TextEncoder().encode(offeredRootKey(meaning)))
    const response = await fetchWithDeadline(`${originOf(host)}/${address}/?held`, { cache: 'no-store' }, { timeoutMs: HOST_TIMEOUT_MS })
    if (!response.ok || response.status === 204) return []
    if ((response.headers?.get?.('content-type') ?? '').toLowerCase().includes('text/html')) return []
    const bytes = await readBodyCapped(response, OFFERERS_MAX_BYTES)
    if (!bytes) return []
    return new TextDecoder().decode(bytes).split('\n').map(line => line.trim().toLowerCase()).filter(key => SIG.test(key))
  } catch { return [] }
}

const liveIndexOf = async (host: string, pubkey: string): Promise<Record<string, string> | null> => {
  const read = await fetchHiveIndex(host, pubkey).catch(() => null)
  return read?.ok ? read.manifest.roots : null
}

/** `/<sig>`, then the legacy `/content/<sig>`: the first that serves bytes hashing to the name. */
const liveAtom = async (host: string, sig: string, limit: number): Promise<Uint8Array | null> => {
  for (const path of [`/${sig}`, `/content/${sig}`]) {
    try {
      const response = await fetchWithDeadline(`${originOf(host)}${path}`, {}, { timeoutMs: HOST_TIMEOUT_MS })
      if (!response.ok) continue
      const bytes = await readBodyCapped(response, limit)
      if (bytes?.byteLength && await signatureOf(bytes) === sig) return bytes
    } catch { /* the other spelling, then nothing */ }
  }
  return null
}

/** Only an explicit publishing action may request a new identity. */
export const offeredPublisher = async (known = true): Promise<{ host: string; pubkey: string } | null> => {
  // The public host when one is named, else the home domain the hosts window names.
  const sync = get<PublishSync>(HOST_SYNC_KEY)
  const host = zoneDoor(sync?.publicHostDomain?.() || sync?.ownHostDomain?.() || '')
  const pubkey = host ? await publisherKeyHex({ known }).catch(() => '') : ''
  return host && SIG.test(pubkey) ? { host, pubkey } : null
}

const liveOwn = () => offeredPublisher()

/** The live read functions, every one present: what a caller wraps (to read a
 *  ledger or an index once across many meanings) and hands back as `io`. */
export const liveOfferedReadIo = (): Required<OfferedReadIo> =>
  ({ keysOf: liveKeysOf, indexOf: liveIndexOf, atom: liveAtom, own: liveOwn, offerersOf: liveOfferersOf })

/**
 * The members one host offers of the pool `meaning`: its ledger's publisher
 * keys, then the keys it lists as offering the pool (its guests), and the
 * participant's own key on their own host, so their offer reads back before
 * the ledger lists them: at most OFFERED_KEYS_MAX keys. Each key's list, page
 * by page, every key's newest page before any key's older one; each page and
 * each member kept only when its bytes hash to its name. At most
 * OFFERED_PAGES_MAX pages (OFFERED_KEY_MAX_MEMBERS) from a key and
 * OFFERED_HOST_MAX_MEMBERS from the host, once each, the first key in that
 * order that offered one named beside it, whichever of its pages named it (a
 * guest never takes a member from a ledger key because the guest's page was
 * read first), marked `guest` when only the host's listing names that key.
 * Never throws.
 */
export async function readOfferedPool(
  host: string,
  meaning: string,
  options: { io?: OfferedReadIo; maxMemberBytes?: number } = {},
): Promise<OfferedMember[]> {
  try {
    const zone = zoneDoor(host)
    if (!zone || !isOfferedMeaning(meaning)) return []
    const io = options.io ?? {}
    const atom = io.atom ?? liveAtom
    const indexOf = io.indexOf ?? liveIndexOf
    const limit = Math.max(1, Math.floor(options.maxMemberBytes ?? MEMBER_MAX_BYTES))
    const verified = async (sig: string, max: number): Promise<Uint8Array | null> => {
      const bytes = await atom(zone, sig, max).catch(() => null)
      return bytes && bytes.byteLength <= max && await signatureOf(bytes) === sig ? bytes : null
    }

    const [ledger, offerers] = await Promise.all([
      (io.keysOf ?? liveKeysOf)(zone).catch(() => [] as readonly string[]),
      (io.offerersOf ?? liveOfferersOf)(zone, meaning).catch(() => [] as readonly string[]),
    ])
    const normal = (keys: readonly string[]): string[] =>
      keys.map(key => String(key ?? '').trim().toLowerCase()).filter(key => SIG.test(key))
    // The ledger's keys first (its primary leads), then the host's guests.
    const listed = [...new Set([...normal(ledger), ...normal(offerers)])].slice(0, OFFERED_KEYS_MAX)
    const own = await (io.own ?? liveOwn)().catch(() => null)
    const keys = [...new Set([...listed, ...normal(own && zoneDoor(own.host) === zone ? [own.pubkey] : [])])]

    // A guest: a key only the host's listing names, never its ledger, never the reader's own.
    const bound = new Set([...normal(ledger), ...normal(own && zoneDoor(own.host) === zone ? [own.pubkey] : [])])

    const key = offeredRootKey(meaning)
    // Every key's index at once, a few at a time; the pages are then taken in rounds, each round in key order.
    const indexes = await mapBounded(keys, HOST_CONCURRENCY, pubkey => indexOf(zone, pubkey).catch(() => null))
    const found = new Map<string, OfferedMember>()
    // Whom each member found is credited to: the key's place in key order, the ledger's keys before the guests.
    const rankOf = new Map<string, number>()
    const credit = (rank: number, sig: string, bytes: Uint8Array): void => {
      const pubkey = keys[rank]!
      found.set(sig, { host: zone, pubkey, sig, bytes, ...(bound.has(pubkey) ? {} : { guest: true }) })
      rankOf.set(sig, rank)
    }
    // Every key's newest page, in key order, then every key's page before that, and so on: a key with a long
    // list is read after every other key's newest members, never instead of them. Credit still goes by key
    // order, whatever page a member sits on: a member a guest's newest page names and a ledger key's older page
    // names is the ledger key's, though the guest's page was read first (its bytes are kept, never fetched
    // again). A page that cannot be read ends that key's list there; what was read of it stands.
    let reading = keys.map((_, rank) => ({ rank, page: String(indexes[rank]?.[key] ?? '').toLowerCase() }))
    for (let depth = 0; depth < OFFERED_PAGES_MAX && reading.length; depth++) {
      const next: { rank: number; page: string }[] = []
      for (const { rank, page: pageSig } of reading) {
        // Past the host's total a page brings no member, and is read only while a member found is credited
        // to a key after this one: what this key's older pages name may be its own. With none, its list ends.
        if (found.size >= OFFERED_HOST_MAX_MEMBERS && ![...rankOf.values()].some(held => held > rank)) continue
        if (!SIG.test(pageSig)) continue
        const bytes = await verified(pageSig, LIST_MAX_BYTES)
        const page = bytes ? offeredPageOf(bytes, meaning) : null
        if (!page) continue
        for (const sig of page.members) {
          const held = found.get(sig)
          if (held && (rankOf.get(sig) ?? rank) > rank) credit(rank, sig, held.bytes)
        }
        // Each key has its own budget (at most OFFERED_PAGES_MAX pages of OFFERED_MAX_MEMBERS), the host one total.
        const wanted = page.members.filter(sig => !found.has(sig)).slice(0, Math.max(0, OFFERED_HOST_MAX_MEMBERS - found.size))
        const fetched = await mapBounded(wanted, HOST_CONCURRENCY, sig => verified(sig, limit))
        wanted.forEach((sig, place) => {
          const bytes = fetched[place]
          if (bytes) credit(rank, sig, bytes)
        })
        if (page.older) next.push({ rank, page: page.older })
      }
      reading = next
    }
    return [...found.values()]
  } catch { return [] }
}

/**
 * The pool `meaning` as the union of what these hosts offer: at most sixteen
 * hosts, a few at once, one row per signature. A member keeps the first host
 * that offered it, in the order the hosts were given, and names them all,
 * with the key that offered it on each.
 */
export async function readOfferedPools(
  hosts: readonly string[],
  meaning: string,
  options: { io?: OfferedReadIo; maxMemberBytes?: number } = {},
): Promise<OfferedMemberUnion[]> {
  const zones = [...new Set(hosts.map(host => zoneDoor(host)).filter(Boolean))].slice(0, HOSTS_MAX)
  const answers = await mapBounded(zones, HOST_CONCURRENCY, zone => readOfferedPool(zone, meaning, options), { hostOf: zone => zone })
  const union = new Map<string, OfferedMemberUnion>()
  for (const members of answers) {
    for (const member of members ?? []) {
      const held = union.get(member.sig)
      const by: OfferedBy = { host: member.host, pubkey: member.pubkey, ...(member.guest ? { guest: true as const } : {}) }
      if (held) {
        if (!held.hosts.includes(member.host)) { held.hosts.push(member.host); held.offers.push(by) }
      } else union.set(member.sig, { ...member, hosts: [member.host], offers: [by] })
    }
  }
  return [...union.values()]
}
