// sharing/hive-pointer.ts
//
// Client for the per-publisher hive index — the ONE mutable object in the
// static-hive protocol: a schnorr-signed nostr event (kind 30564, see
// hive-link.ts) whose content maps the publisher's public lineage keys to
// their current sealed head sigs. Served at `GET /hive/<pubkey>` by the
// public content endpoint (blossom-worker) and, in the own-domain future,
// by any static file at the same path.
//
// Trust never comes from the host: fetchHiveManifest re-verifies the
// event's schnorr signature against the PINNED pubkey (carried in the
// hive-link bundle), so a host can withhold an index but never substitute
// one. putHiveManifest signs with the participant's own NostrSigner and
// authenticates the HTTP write with a NIP-98 header — the same envelope
// HostSyncService uses for byte PUTs.

import { get, nip98Authorization, nip98Template, poolKindOfMeaning, registerPoolMeaning, SignatureService } from '@hypercomb/core'
import { verifyEvent } from 'nostr-tools/pure'
import { HIVE_INDEX_EVENT_KIND, HIVE_LINK_VERSION, carryRenamedRootsForward, legacyRootKey } from './hive-link.js'
import { isPoweredEntrance, readAddresses, readDoorsOf, readEntrances, type ZoneEntrance } from './zone-door.js'

/** The key-list client (whose index is mine, which keys an anchor lists). LAZY:
 *  this file is in the eager boot-lane closure, which may only shrink
 *  (doctrine.spec.ts), and a device that publishes for no anchor — every device
 *  until it takes an invite — never needs it on the boot path. */
const keyList = () => import('./key-list.client.js')

interface SignerLike {
  signEvent: (evt: { kind: number; created_at: number; tags: string[][]; content: string }) => Promise<Record<string, unknown>>
  getPublicKeyHex?: () => Promise<string | null>
}

export interface HiveManifest {
  /** lineageKey → current sealed head sig, exactly as published. */
  roots: Record<string, string>
  /** Seconds-epoch of the signed event — the monotonic freshness stamp. */
  createdAt: number
  /** Publisher pubkey the signature verified against — the ANCHOR the index
   *  stands for, which a key its list names may have signed for it. */
  pubkey: string
  /** The nostr event id of this index: the `prev` a key other than the anchor
   *  names when it replaces it. */
  eventId?: string
  /** lineageKey → the root domains that branch opens on. The host serves a
   *  branch only on a listed domain; an absent entry grants no door. This
   *  map, signed with the roots, is the per-domain on/off switch. */
  doors?: Record<string, string[]>
  /** `<label>.<zone>` → lineageKey: the creations given an OWN ADDRESS on a
   *  zone (zone-door.ts). Absent = every creation lives at its root path.
   *  Signed with the roots, so a host serves a subdomain only for the key its
   *  publisher named there. */
  addresses?: Record<string, string>
  /** `<host>` → the entrance an app address runs: the one previewed card
   *  page, the powers the participant turned on for it there, and whose page
   *  it follows (zone-door.ts). Only hosts this index binds to a lineage are
   *  kept. Absent = powers off everywhere, which is the default. */
  entrances?: Record<string, ZoneEntrance>
  /** Optional public declarations. Values are held as signed data here; the
   *  offering reader decides their meaning when that protocol is defined. */
  offerings?: Record<string, unknown>
  /** SEALED VERSIONS (documentation/sealed-audiences.md): per branch, the signatures of the envelopes that carry a
   *  private version's door secret to its audience, in the order a reader tries them. Carried through every write. */
  sealed?: Record<string, string[]>
  /** The verified event's complete content. A roots/doors rewrite must carry
   *  fields it does not interpret, or one ordinary publish erases them. */
  signedContent?: Record<string, unknown>
}

/** Why an index read produced no manifest. `fetchHiveManifest` collapses all
 *  of these to `null` (its callers only ever asked "did I get one?"), but the
 *  publish differential MUST tell them apart: an unreachable host is a quiet
 *  "unknown", while a signature that does not verify is a host actively
 *  serving something that is not the publisher's — the single most alarming
 *  condition in the protocol, and the one a status panel exists to surface.
 *
 *  - `unreachable` — network/CORS/DNS failure. Nothing asserted.
 *  - `http`        — the host answered, but not with 200 (404 = never published).
 *  - `malformed`   — 200 with unparseable JSON, wrong kind, or bad roots.
 *  - `forged`      — well-formed event whose schnorr signature does not verify
 *                    against the pinned pubkey, or whose pubkey is not ours. */
export type HiveIndexFailure = 'unreachable' | 'http' | 'malformed' | 'forged'

export type HiveIndexResult =
  | { ok: true; manifest: HiveManifest }
  | { ok: false; reason: HiveIndexFailure; status?: number }

const SIG_RE = /^[a-f0-9]{64}$/
// Lazy: this file is in the eager boot lane (doctrine.spec.ts), the helper is not.
const bounded = () => import('./bounded-fetch.js')
// Loopback hosts use plain http (content-side analog of allow-loopback);
// real domains use https. Same rule as HostSyncService / the invite queen.
// Any *.localhost name is loopback too (RFC 6761): a zone's content face on
// one machine is content.localhost.
const LOOPBACK_RE = /^((?:[a-z0-9-]+\.)*localhost|127(?:\.\d+){3}|\[?::1\]?)(?::\d+)?$/i
const NOSTR_SIGNER_KEY = '@diamondcoreprocessor.com/NostrSigner'

/** Where a publisher's signed index lives on a host: the member of the pool
 *  sign('hive:indexes') named by their key — addressed by signature only
 *  (jwize 2026-09-25: no named route). */
export async function hiveIndexUrl(host: string, pubkey: string): Promise<string> {
  const bare = host.replace(/^wss?:\/\//, '').replace(/^https?:\/\//, '').replace(/\/+$/, '').trim()
  const scheme = LOOPBACK_RE.test(bare) ? 'http' : 'https'
  const pool = await registerPoolMeaning('hive:indexes')
  return `${scheme}://${bare}/${pool}/${pubkey}`
}

/** NO INDEX HERE, REMEMBERED (2026-11-09: "we can't afford to ever have any
 *  errors popping up"). A host that keeps no copy of this key's index — the
 *  home relay at a domain's apex keeps none by design — answered every read
 *  the same, and the Publish sweep asked it again on every head change, each
 *  ask a red line in the console. The read now asks `?held`, so a host that
 *  knows the flag answers that miss with a quiet 204; and the miss, either
 *  spelling, is remembered for INDEX_ABSENT_QUIET_MS by its address. A read
 *  that finds an index, or a write that lands one, forgets it at once. The
 *  write lane's own read and the post-publish check pass `fresh`: they must
 *  see the host as it is. Pinned on globalThis like the lanes below. */
const INDEX_ABSENT_QUIET_MS = 5 * 60_000
const absentIndexes: Map<string, number> =
  ((globalThis as { __hypercombIndexAbsent?: Map<string, number> }).__hypercombIndexAbsent ??= new Map())

/** Forget every remembered miss — a test world's reset between cases. */
export const forgetIndexMisses = (): void => { absentIndexes.clear() }

/** Fetch + verify one host's copy of the publisher's hive index, REPORTING
 *  WHY it failed. Never throws.
 *
 *  The distinction matters because callers act on it differently: a publish
 *  MUST NOT rewrite the index off an `unreachable` read (doing so PUTs an
 *  index missing every branch it could not see — see publish-branch.ts), and
 *  a status surface must render `forged` loudly while rendering `unreachable`
 *  as silence. */
export async function fetchHiveIndex(
  host: string,
  pubkey: string,
  signal?: AbortSignal,
  options: { fresh?: boolean } = {},
): Promise<HiveIndexResult> {
  const key = String(pubkey ?? '').trim().toLowerCase()
  if (!SIG_RE.test(key)) return { ok: false, reason: 'malformed' }
  const url = await hiveIndexUrl(host, key)
  if (!options.fresh && (absentIndexes.get(url) ?? 0) > Date.now()) return { ok: false, reason: 'http', status: 404 }
  let res: Response
  try {
    // A host that never answers is `unreachable` after the deadline — the same
    // quiet "unknown" as a refused connection, never a stalled act.
    res = await (await bounded()).fetchWithDeadline(`${url}?held`, { cache: 'no-store' }, { signal })
  } catch { return { ok: false, reason: 'unreachable' } }
  // No index here: a quiet 204 from a host that knows `?held`, a 404 from one
  // that does not — one answer, remembered for a while (absentIndexes).
  if (res.status === 204 || res.status === 404) {
    absentIndexes.set(url, Date.now() + INDEX_ABSENT_QUIET_MS)
    return { ok: false, reason: 'http', status: 404 }
  }
  if (!res.ok) return { ok: false, reason: 'http', status: res.status }
  absentIndexes.delete(url)

  let evt: Record<string, unknown>
  // The deadline covers the body too: a host that stalls mid-answer is unreachable, not malformed.
  try { evt = await res.json() as Record<string, unknown> } catch (error) { return { ok: false, reason: (await bounded()).isDeadlineError(error) ? 'unreachable' : 'malformed' } }

  // An index another key signed stands only when this host's list for the
  // anchor names that key (key-list.client.ts), so the list is asked for only then.
  const signedBy = String(evt?.['pubkey'] ?? '').toLowerCase()
  const listed = SIG_RE.test(signedBy) && signedBy !== key ? await (await keyList()).listedKeys(host, key).catch(() => null) : undefined
  return hiveIndexOf(evt, key, listed)
}

/** A signed index event, verified against the pinned key: the same checks
 *  whether it was fetched from a host or carried by the page. `listed` is the
 *  keys the anchor's key list names, for an index a listed key signed FOR it. */
function hiveIndexOf(evt: Record<string, unknown>, key: string, listed?: ReadonlySet<string> | null): HiveIndexResult {
  if (Number(evt?.['kind']) !== HIVE_INDEX_EVENT_KIND) return { ok: false, reason: 'malformed' }
  // Wrong pubkey and bad signature are BOTH substitution, not corruption:
  // the host handed back an index that is not this publisher's. The one other
  // signer is a key the anchor's list names, on an event that says it is for
  // this anchor — the tag stops one event standing under another anchor that
  // also lists the key.
  const signer = String(evt?.['pubkey'] ?? '').toLowerCase()
  if (signer !== key) {
    const tags = Array.isArray(evt?.['tags']) ? evt['tags'] as unknown[] : []
    const forAnchor = tags.some(t => Array.isArray(t) && t[0] === 'anchor' && String(t[1] ?? '').toLowerCase() === key)
    if (!forAnchor || !listed?.has(signer)) return { ok: false, reason: 'forged' }
  }
  try { if (!verifyEvent(evt as never)) return { ok: false, reason: 'forged' } }
  catch { return { ok: false, reason: 'forged' } }

  let content: unknown
  try { content = JSON.parse(String(evt['content'] ?? '')) as unknown }
  catch { return { ok: false, reason: 'malformed' } }
  if (!content || typeof content !== 'object' || Array.isArray(content)) return { ok: false, reason: 'malformed' }
  const signedContent = content as Record<string, unknown>
  const rawRoots = signedContent['roots']
  if (!rawRoots || typeof rawRoots !== 'object' || Array.isArray(rawRoots)) return { ok: false, reason: 'malformed' }
  const roots: Record<string, string> = {}
  for (const [k, v] of Object.entries(rawRoots as Record<string, unknown>)) {
    const sig = String(v ?? '').trim().toLowerCase()
    if (!k.trim() || !SIG_RE.test(sig)) return { ok: false, reason: 'malformed' }
    roots[k] = sig
  }
  const rawOfferings = signedContent['offerings']
  if (rawOfferings !== undefined && (!rawOfferings || typeof rawOfferings !== 'object' || Array.isArray(rawOfferings))) {
    return { ok: false, reason: 'malformed' }
  }
  const addresses = readAddresses(signedContent['addresses'], roots)
  const doors = readDoors(signedContent['doors'], roots)
  const sealed = readSealed(signedContent['sealed'], roots)
  const entrances = readEntrances(signedContent['entrances'], { roots, addresses, doors })
  rememberRead(key, Number(evt['created_at'] ?? 0), signedContent)
  return { ok: true, manifest: {
    roots, createdAt: Number(evt['created_at'] ?? 0), pubkey: key,
    eventId: String(evt['id'] ?? '').toLowerCase(),
    doors,
    ...(Object.keys(addresses).length > 0 ? { addresses } : {}),
    ...(Object.keys(sealed).length > 0 ? { sealed } : {}),
    ...(Object.keys(entrances).length > 0 ? { entrances } : {}),
    ...(rawOfferings !== undefined ? { offerings: rawOfferings as Record<string, unknown> } : {}),
    signedContent,
  } }
}

/** The sealed map, leniently: per branch the envelope signatures, kept only for a branch the roots still name and only
 *  as well-formed signatures, at most 16 per branch. A malformed entry drops that entry, never the index. */
export function readSealed(raw: unknown, roots: Record<string, string>): Record<string, string[]> {
  const sealed: Record<string, string[]> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return sealed
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!(key in roots) || !Array.isArray(value)) continue
    const sigs = [...new Set(value.map(sig => String(sig ?? '').trim().toLowerCase()).filter(sig => SIG_RE.test(sig)))].slice(0, 16)
    if (sigs.length > 0) sealed[key] = sigs
  }
  return sealed
}

/** The signed doors map, leniently: a malformed entry drops that entry, so
 *  the host has no usable door claim for that branch. It does not discard
 *  the whole index. */
function readDoors(raw: unknown, roots: Record<string, string>): Record<string, string[]> {
  const doors: Record<string, string[]> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return doors
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(k in roots) || !Array.isArray(v)) continue
    doors[k] = [...new Set(v.map(z => String(z ?? '').trim().toLowerCase()).filter(Boolean))]
  }
  return doors
}

/** Fetch + verify one host's copy of the publisher's hive index. Returns
 *  null on any failure — unreachable host, bad JSON, wrong kind, wrong
 *  pubkey, bad signature, malformed roots. Never throws.
 *
 *  Kept as the simple predicate for callers that genuinely only need "did I
 *  get a verified index?"; anything that must act on WHY should call
 *  `fetchHiveIndex`. */
export async function fetchHiveManifest(host: string, pubkey: string): Promise<HiveManifest | null> {
  const result = await fetchHiveIndex(host, pubkey)
  return result.ok ? result.manifest : null
}

/** Ask the hosts (a few at once); the first verified index wins. The signature
 *  check makes order a matter of latency, never of trust. */
/** The signed index the page this code runs in carries (#hc-index, written by
 *  the door that served it), verified exactly as a fetched one — or null. An
 *  index a listed key signed for the publisher asks that door for the list. */
async function carriedHiveIndex(pubkey: string): Promise<HiveManifest | null> {
  try {
    const raw = typeof document === 'undefined' ? null : document.getElementById('hc-index')?.textContent
    if (!raw) return null
    const evt = JSON.parse(raw) as Record<string, unknown>
    const key = String(pubkey ?? '').trim().toLowerCase()
    const signedBy = String(evt?.['pubkey'] ?? '').toLowerCase()
    const door = typeof location === 'undefined' ? '' : location.host
    const listed = SIG_RE.test(signedBy) && signedBy !== key && door
      ? await (await keyList()).listedKeys(door, key).catch(() => null) : undefined
    const read = hiveIndexOf(evt, key, listed)
    return read.ok ? read.manifest : null
  } catch { return null }
}

export async function fetchHiveManifestFromAny(hosts: readonly string[], pubkey: string): Promise<HiveManifest | null> {
  // The door's page carries its publisher's signed index: verified against
  // the pinned key, it answers with no round trip; otherwise ask the hosts.
  const carried = await carriedHiveIndex(pubkey)
  if (carried) return carried
  // Zone roots only — the retired `content.<zone>` face serves the same heap
  // (zone-door.ts). Asked together, a few at a time: the first verified index
  // wins and a hung host costs its deadline, not the walk.
  const { firstBounded, HOST_CONCURRENCY } = await bounded()
  const { winner } = await firstBounded(
    readDoorsOf(hosts), HOST_CONCURRENCY,
    (host, signal) => fetchHiveIndex(host, pubkey, signal),
    result => result.ok,
    { hostOf: host => host },
  )
  return winner?.result.ok ? winner.result.manifest : null
}

export interface PutHiveResult {
  ok: boolean
  /** Own pubkey the index was written under ('' when signing failed). */
  pubkey: string
  /** SECONDS-epoch `created_at` of the event we signed — 0 when signing
   *  failed. Returned (not discarded) because it is the ONLY defence against
   *  a stale-but-authentic index: a schnorr check proves an index is the
   *  publisher's, never that it is the LATEST. A later read whose
   *  `created_at` is older than one we ourselves signed proves the host (or
   *  an edge in front of it) is serving a superseded index. */
  createdAt: number
  reason?: string
}

/** Sign and PUT the participant's own hive index to one host. `roots` is
 *  the COMPLETE public map (lineageKey → sealed head sig) — the index is
 *  replaceable, not mergeable, so callers merge before writing (see the
 *  /host queen). Never throws.
 *
 *  ONE WRITE AT A TIME PER HOST, AND NEVER OVER A NEWER INDEX (2026-10-15).
 *  Every writer reads the index, edits its copy, and hands the whole copy
 *  here — and a publish reads it minutes before it writes. Two of them in
 *  this tab (a page's switch and a group, two groups) each wrote back the
 *  list they read plus only their own entry: the later write dropped the
 *  earlier one's branch from the index, silently when they landed a second
 *  or more apart. So the write runs in the host's lane, and when the read it
 *  makes right before signing is NEWER than the one the caller started from
 *  (`replaces`), the caller's edits are re-applied on top of it (rebaseOnto)
 *  and its stamp moves past it. The lane closes the race in this tab; the
 *  rebase also absorbs a write from another device that landed earlier. */
export async function putHiveManifest(
  host: string,
  roots: Record<string, string>,
  doors: Record<string, string[]> = {},
  /** The `created_at` of the index this write replaces. The host refuses an
   *  index no newer than the one it holds (a rollback), and the stamp is in
   *  whole seconds, so two writes in one second — a sandbox stamped and
   *  promoted back to back — must still move forward. */
  replaces = 0,
  /** Verified signed content from the index being replaced. Uninterpreted
   *  fields (including optional offerings) survive this roots/doors edit. */
  previousContent?: Record<string, unknown>,
  options: PutHiveOptions = {},
): Promise<PutHiveResult> {
  const first = await inWriteLane(host, () => putHiveManifestNow(host, roots, doors, replaces, previousContent, options))
  // A SITE IS NOT A WRITE DOOR. The worker takes every write at the zone root
  // and refuses it on any site under one, with a 405 that says so ("published
  // Core hosts are read-only" / "the host door is read-only — write at the
  // zone root"). A caller that still names a site gets its index carried to
  // the zone root once, instead of a publish that fails at its last step.
  // A DEEP NAME (`knowledge.hyperdex.<zone>`) sits under another site, which
  // refuses the same way, so the write climbs one label at a time until a host
  // takes it or answers anything else. Each step is one label shorter, so it ends.
  let at = host
  let result = first
  for (;;) {
    const zone = result.ok ? '' : zoneRootAfterRefusal(at, result.reason)
    if (!zone) return result
    at = zone
    result = await inWriteLane(zone, () => putHiveManifestNow(zone, roots, doors, replaces, previousContent, options))
  }
}

/** The zone root a read-only refusal points to: the host less its first label,
 *  only for a 405 that says the host is read-only, never for a loopback host or
 *  a bare apex. '' when there is nowhere to carry the write. */
export function zoneRootAfterRefusal(host: string, reason: string | undefined): string {
  const said = String(reason ?? '')
  if (!/^host said 405\b/.test(said) || !/read-only/i.test(said)) return ''
  const bare = host.replace(/^wss?:\/\//, '').replace(/^https?:\/\//, '').replace(/\/+$/, '').trim().toLowerCase()
  if (!bare || LOOPBACK_RE.test(bare) || /:\d+$/.test(bare)) return ''
  const labels = bare.split('.').filter(Boolean)
  return labels.length >= 3 ? labels.slice(1).join('.') : ''
}

async function putHiveManifestNow(
  host: string,
  callerRoots: Record<string, string>,
  callerDoors: Record<string, string[]>,
  callerReplaces: number,
  callerPrevious: Record<string, unknown> | undefined,
  options: PutHiveOptions,
): Promise<PutHiveResult> {
  const signer = get<SignerLike>(NOSTR_SIGNER_KEY)
  if (!signer?.signEvent) return { ok: false, pubkey: '', createdAt: 0, reason: 'no signer' }
  let roots = callerRoots
  let doors = callerDoors
  let replaces = Number(callerReplaces) || 0
  let previousContent = callerPrevious

  // ONE FRESH READ, right before signing, inside this host's lane — nothing
  // else from this tab can land between it and the PUT below.
  const own = String((await signer.getPublicKeyHex?.().catch(() => null)) ?? '').toLowerCase()
  // The index this device writes is its ANCHOR's when it publishes for one
  // (key-list.client.ts): its own key signs, and the host takes it as the
  // anchor's. The host must hold the anchor's list first, so it is carried.
  const pubkeyNow = SIG_RE.test(own) ? (await (await keyList()).publisherKeyHex()) || own : ''
  if (SIG_RE.test(pubkeyNow) && pubkeyNow !== own) await (await keyList()).carryKeyChain(host).catch(() => null)
  const read = SIG_RE.test(pubkeyNow) ? await fetchHiveIndex(host, pubkeyNow, undefined, { fresh: true }).catch(() => null) : null
  // `['anchor', <anchor>]`, and `['prev', <the index being replaced>]` — so two
  // places publishing at once cannot drop each other's change. Empty when this
  // device is its own anchor, which writes exactly as it always did.
  const anchored = pubkeyNow !== own && SIG_RE.test(pubkeyNow)
    ? (await keyList()).anchoredTags(pubkeyNow, own, read?.ok ? read.manifest.eventId : undefined)
    : []

  // THE ENTRANCES ARE NEVER CARRIED FROM A STALE READ. Every other writer read
  // the index some time ago — a publish waits minutes for its bytes — and the
  // participant may have turned an address's powers off since. Carrying the
  // old map forward would silently turn them back on. So the fresh read's
  // entrances are the ones this write keeps. Only setEntrance changes them,
  // and says so (`setsEntrances`).
  const fresh = options.setsEntrances ? undefined : entrancesOf(read, replaces)

  // A ROOT THE CALLER COUNTED ON MOVED: nothing is signed; the caller reads again and applies its change to what is there.
  if (options.expectRoots) {
    const missing = !!read && !read.ok && read.reason === 'http' && read.status === 404
    if (!read?.ok && !missing) return { ok: false, pubkey: '', createdAt: 0, reason: ROOT_MOVED }
    for (const [key, expected] of Object.entries(options.expectRoots)) {
      const holds = read?.ok ? String(read.manifest.roots[key] ?? '').toLowerCase() || null : null
      if (holds !== (expected ? expected.toLowerCase() : null)) return { ok: false, pubkey: '', createdAt: 0, reason: ROOT_MOVED }
    }
  }

  // THE INDEX MOVED ON since the caller read it — re-apply its edits on top.
  if (read?.ok && read.manifest.createdAt > replaces) {
    const rebased = rebaseOnto(read.manifest, { roots, doors, previousContent }, rememberedRead(pubkeyNow, replaces))
    roots = rebased.roots
    doors = rebased.doors
    previousContent = rebased.previousContent
    replaces = read.manifest.createdAt
  }

  // THE SHARE NAMES (hive-link.ts): a root an older index holds under its old name (`stage:<word>`,
  // `staged:<zone>`) is named under the new one too, and the old name moves with the new one from then on. Nothing
  // is deleted; an index with no old names is signed as given.
  const noIndexYet = !!read && !read.ok && read.reason === 'http' && read.status === 404
  roots = carryRenamedRootsForward(roots, read?.ok ? read.manifest.roots : noIndexYet ? {} : undefined)

  let signed: Record<string, unknown>
  try {
    const content: Record<string, unknown> = { ...previousContent, v: HIVE_LINK_VERSION, roots }
    const nextDoors = signedDoors(roots, doors).doors
    if (nextDoors) content['doors'] = nextDoors
    else delete content['doors']
    // THE OWN ADDRESSES ride through every write exactly as the doors do —
    // carried from the index this one replaces, kept only for keys the roots
    // still name (an unpublished creation's addresses go with it), and
    // omitted when empty so an index without them is byte-identical to before.
    const nextAddresses = readAddresses(content['addresses'], roots)
    if (Object.keys(nextAddresses).length > 0) content['addresses'] = nextAddresses
    else delete content['addresses']
    // THE ENTRANCES ride through every write too — from the fresh read above
    // (or, when that read failed, the caller's), only valid entries kept, and
    // only for a host this write still BINDS (its own address, or a published
    // key's implicit label on a domain its doors open): unpublishing, closing
    // a door or moving an address drops the entrance with it. Omitted when
    // empty so an index without them stays byte-identical.
    // THE SEALED VERSIONS ride through every write exactly as the doors do — only for branches the roots still name
    // (unpublishing one takes its envelopes with it), omitted when empty so an index without them is byte-identical.
    // A writer that dropped this would withdraw every private version at once.
    const nextSealed = readSealed(content['sealed'], roots)
    if (Object.keys(nextSealed).length > 0) content['sealed'] = nextSealed
    else delete content['sealed']
    if (fresh !== undefined && fresh !== NO_INDEX) content['entrances'] = fresh ?? undefined
    const nextEntrances = readEntrances(content['entrances'], { roots, addresses: nextAddresses, doors: nextDoors ?? {} })
    // NO STALE COPY SIGNS POWERS. When the fresh read could not be trusted,
    // the caller's map is all there is — and it may predate a Turn off. Signed
    // with this later stamp it would turn those powers back on with no Turn
    // on, so a write carrying a powered entrance it could not read back is
    // refused whole: nothing is signed, nothing is raised, and nothing is
    // dropped behind the owner's back either. The caller tries again.
    if (fresh === undefined && !options.setsEntrances && Object.values(nextEntrances).some(isPoweredEntrance)) {
      return { ok: false, pubkey: '', createdAt: 0, reason: 'the index could not be read back to carry its entrances — nothing was signed' }
    }
    if (Object.keys(nextEntrances).length > 0) content['entrances'] = nextEntrances
    else delete content['entrances']
    // The retired landing picture (0ec3c2d15): an index signed with one
    // carries it inertly until this, its next write, drops it.
    delete content['landing']
    signed = await signer.signEvent({
      kind: HIVE_INDEX_EVENT_KIND,
      created_at: Math.max(Math.floor(Number(options.createdAt) || Date.now() / 1000), Math.floor(Number(replaces) || 0) + 1),
      tags: anchored,
      content: JSON.stringify(content),
    })
  } catch { return { ok: false, pubkey: '', createdAt: 0, reason: 'signing failed' } }
  const signerKey = String(signed?.['pubkey'] ?? '').toLowerCase()
  // Written under the ANCHOR when the index was signed for one.
  const pubkey = anchored.length > 0 && SIG_RE.test(signerKey) ? pubkeyNow : signerKey
  // Read the stamp back off the SIGNED event rather than our own clock: a
  // NIP-07 extension signs an event it composed, and the freshness compare is
  // only meaningful against the value the host will actually serve.
  const createdAt = Number(signed?.['created_at'] ?? 0) || 0
  if (!SIG_RE.test(pubkey)) return { ok: false, pubkey: '', createdAt, reason: 'signer returned no pubkey' }

  const url = await hiveIndexUrl(host, pubkey)
  // The header binds THIS body (its sha256 as the `payload` tag). A relay
  // refuses an index write without it (relay.js tryServeHiveIndex verifies
  // `payload: body`); the worker never asked, which is why an index signed
  // without it landed on every worker and never on a relay.
  const body = JSON.stringify(signed)
  const payload = await SignatureService.sign(new TextEncoder().encode(body).buffer as ArrayBuffer)
  const auth = await nip98Header(signer, url, 'PUT', payload, anchored.length > 0 ? [['anchor', pubkey]] : [])
  if (!auth) return { ok: false, pubkey, createdAt, reason: 'nip-98 signing failed' }

  try {
    const res = await (await bounded()).fetchWithDeadline(url, {
      method: 'PUT',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body,
    })
    if (!res.ok) return { ok: false, pubkey, createdAt, reason: `host said ${res.status}: ${res.headers.get('X-Reason') ?? ''}`.trim() }
    absentIndexes.delete(url)
    return { ok: true, pubkey, createdAt }
  } catch { return { ok: false, pubkey, createdAt, reason: 'host unreachable' } }
}

export interface PutHiveOptions {
  /** This write sets the entrances itself (setEntrance, the one writer):
   *  the caller's map is the truth, and the index is not read again. */
  setsEntrances?: boolean
  /** Sign at this stamp (seconds) rather than now — still at least one past
   *  the index it replaces. Turning a self-followed entrance on records the
   *  stamp of the very write that does it as `from.at`. */
  createdAt?: number
  /** COMPARE AND SWAP (jwize 2026-11-16: "just before updating you check the current head hasn't changed and you can
   *  then update safely"): the signature each named root must still hold (null: no such root) in the fresh read this
   *  write makes right before signing. When one moved, nothing is signed and the write answers ROOT_MOVED, so the
   *  caller reads again and applies its change to what is there now, instead of the rebase letting its copy win. */
  expectRoots?: Readonly<Record<string, string | null>>
}

/** The answer of a write whose expected root moved since the caller read it (PutHiveOptions.expectRoots). */
export const ROOT_MOVED = 'moved: another place changed this root since it was read'

/** The host answered that it holds NO index for this key (an honest 404):
 *  nothing there can be newer than the caller's copy, so that copy stands. */
const NO_INDEX = Symbol('no index')

/** The entrances the index holds NOW, read right before a write: the raw map,
 *  null when it holds none, NO_INDEX when the host holds no index at all, or
 *  undefined when the read cannot be trusted to be newer — then the caller's
 *  own copy stands, but only while it runs no powers (putHiveManifest refuses
 *  the write otherwise). Falling back is the lesser harm: dropping the map
 *  would forget every entrance on one failed read, and a read older than the
 *  index being replaced (a lagging edge) knows less than the caller does. */
function entrancesOf(read: HiveIndexResult | null, replaces: number): unknown | null | undefined | typeof NO_INDEX {
  if (read && !read.ok && read.reason === 'http' && read.status === 404) return NO_INDEX
  if (!read?.ok || read.manifest.createdAt < (Number(replaces) || 0)) return undefined
  return read.manifest.signedContent?.['entrances'] ?? null
}

/** THE WRITE LANES — one per host: a write waits for the one before it.
 *  PINNED ON globalThis like EffectBus: this module can be bundled into more
 *  than one namespace, and two copies of a lane are no lane at all. */
const writeLanes: Map<string, Promise<unknown>> =
  ((globalThis as { __hypercombIndexWriteLanes?: Map<string, Promise<unknown>> }).__hypercombIndexWriteLanes ??= new Map())

function inWriteLane<T>(host: string, task: () => Promise<T>): Promise<T> {
  const lane = String(host ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '')
  const run = (writeLanes.get(lane) ?? Promise.resolve()).then(task, task)
  const tail = run.then(() => undefined, () => undefined)
  writeLanes.set(lane, tail)
  void tail.then(() => { if (writeLanes.get(lane) === tail) writeLanes.delete(lane) })
  return run
}

/** VERIFIED READS, by `<pubkey>|<created_at>` — a stamp names one signed
 *  index. A write names the index it started from (`replaces`), so this is
 *  how the rebase tells an edit the caller made inside `previousContent`
 *  from a field it merely carried. Session memory, a handful of entries;
 *  pinned on globalThis for the same reason as the lanes. */
const readsByStamp: Map<string, Record<string, unknown>> =
  ((globalThis as { __hypercombIndexReads?: Map<string, Record<string, unknown>> }).__hypercombIndexReads ??= new Map())
const READS_KEPT = 32

function rememberRead(pubkey: string, createdAt: number, signedContent: Record<string, unknown>): void {
  if (!SIG_RE.test(pubkey) || !(createdAt > 0)) return
  const key = `${pubkey}|${createdAt}`
  readsByStamp.delete(key)
  readsByStamp.set(key, signedContent)
  while (readsByStamp.size > READS_KEPT) readsByStamp.delete(readsByStamp.keys().next().value!)
}

function rememberedRead(pubkey: string, createdAt: number): Record<string, unknown> | undefined {
  return readsByStamp.get(`${pubkey}|${createdAt}`)
}

const isPlainMap = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** One map's three-way merge: start from `now`, and apply every key the
 *  caller CHANGED relative to `base` — set, replaced or removed. A key the
 *  caller left as it found it takes whatever `now` holds. */
function rebaseMap<T>(base: Record<string, T>, mine: Record<string, T>, now: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = { ...now }
  for (const key of new Set([...Object.keys(base), ...Object.keys(mine)])) {
    if (sameJson(mine[key], base[key])) continue
    if (key in mine) out[key] = mine[key]
    else delete out[key]
  }
  return out
}

/** A caller's write, moved onto the index that is there NOW. Roots and doors
 *  are measured against the index it read — `previousContent` is that read
 *  for every caller, which edits roots and doors as arguments, never inside
 *  it. Every other field (addresses, offerings, what this build does not
 *  know) only when that exact read is remembered (`base`): an edit made
 *  inside `previousContent` is then told apart from a field merely carried,
 *  and an untouched field takes the newer index's value. Without it the
 *  caller's copy of those fields stands — the behaviour before the rebase. */
function rebaseOnto(
  now: HiveManifest,
  mine: { roots: Record<string, string>; doors: Record<string, string[]>; previousContent?: Record<string, unknown> },
  base: Record<string, unknown> | undefined,
): { roots: Record<string, string>; doors: Record<string, string[]>; previousContent?: Record<string, unknown> } {
  const prev = mine.previousContent ?? {}
  const baseRoots = (isPlainMap(base?.['roots']) ? base!['roots'] : isPlainMap(prev['roots']) ? prev['roots'] : {}) as Record<string, string>
  const baseDoors = readDoors(base ? base['doors'] : prev['doors'], baseRoots)
  const roots = rebaseMap(baseRoots, mine.roots, now.roots)
  const doors = rebaseMap(baseDoors, mine.doors, now.doors ?? {})
  if (!base) return { roots, doors, previousContent: mine.previousContent }
  const next: Record<string, unknown> = { ...(now.signedContent ?? {}) }
  for (const key of new Set([...Object.keys(base), ...Object.keys(prev)])) {
    if (key === 'v' || key === 'roots' || key === 'doors') continue
    if (sameJson(prev[key], base[key])) continue
    if (isPlainMap(prev[key]) && isPlainMap(base[key])) {
      next[key] = rebaseMap(base[key] as Record<string, unknown>, prev[key] as Record<string, unknown>,
        isPlainMap(next[key]) ? next[key] as Record<string, unknown> : {})
    } else if (prev[key] === undefined) delete next[key]
    else next[key] = prev[key]
  }
  return { roots, doors, previousContent: next }
}

/** The doors a write carries: only keys it also names as roots, and omitted
 *  entirely when empty so a doorless index stays byte-identical to before. */
function signedDoors(roots: Record<string, string>, doors: Record<string, string[]>): { doors?: Record<string, string[]> } {
  const kept: Record<string, string[]> = {}
  for (const [k, zones] of Object.entries(doors ?? {})) {
    if (k in roots && Array.isArray(zones)) kept[k] = [...zones]
  }
  return Object.keys(kept).length > 0 ? { doors: kept } : {}
}

export interface SetHiveRootResult {
  ok: boolean
  key: string
  sig: string
  host: string
  /** Publisher pubkey the write went out under ('' on refusal). */
  pubkey: string
  /** created_at of the signed index (freshness stamp; 0 on refusal). */
  createdAt: number
  /** Refusal reason, or 'unchanged' on the idempotent no-op. */
  reason?: string
  /** Keys that moved with this one in the same write (HIVE_ROOT_FOLLOWS). */
  followers?: string[]
}

/** Index keys that move with another while they name the same root: follower → leader. */
export const HIVE_ROOT_FOLLOWS: Readonly<Record<string, string>> = Object.freeze({
  'install:debugger': 'install:essentials',
})

/** The followers of `key` that name what `key` names now, moved to `sig` with it. */
const followersOf = (roots: Record<string, string>, key: string, sig: string): Record<string, string> => {
  const moved: Record<string, string> = {}
  const was = String(roots[key] ?? '').toLowerCase()
  if (!was) return moved
  for (const [follower, leader] of Object.entries(HIVE_ROOT_FOLLOWS)) {
    if (leader === key && String(roots[follower] ?? '').toLowerCase() === was) moved[follower] = sig
  }
  return moved
}

/** Collaborators, injectable for tests. Defaults are the live module. */
export type SetHiveRootDeps = {
  fetchIndex?: typeof fetchHiveIndex
  putManifest?: typeof putHiveManifest
  publicKey?: () => Promise<string | null>
}

/** Merge ONE root into the participant's OWN index on `host` — the
 *  fetch-verify-merge-PUT step of publishBranch, extracted for callers that
 *  set a root directly (install channels — install-by-replication.md steps
 *  2+6). Same safety rules, exactly:
 *
 *  - a 404 read is the ONLY sanctioned `{}` baseline (nothing published yet);
 *  - an unreachable, malformed, or forged read REFUSES the write — we cannot
 *    see what we would be overwriting, so we do not overwrite it;
 *  - the merge touches exactly one key, so a set can never resurrect or drop
 *    the publisher's other roots;
 *  - a root already at the requested sig no-ops without re-signing
 *    (`reason: 'unchanged'`) — a re-run deploy stamp costs nothing.
 *
 *  ONE KEY FOLLOWS ANOTHER: `install:debugger` (the package a managed site
 *  door runs, shim debugger-package.ts) moves with `install:essentials` in the
 *  same signed write while the two name the same package (jwize 2026-11-29:
 *  "Card follows essentials"). A debugger the publisher pointed elsewhere —
 *  a slim package from the Hosts desk — names another root and stays put. */
export async function setHiveRoot(
  host: string, key: string, sig: string, deps: SetHiveRootDeps = {},
  /** `expect`: the signature the caller read this root at (null: none). When it holds anything else now, nothing is
   *  signed and the answer is ROOT_MOVED (PutHiveOptions.expectRoots). Left out, the root is set whatever it holds. */
  options: { readonly expect?: string | null } = {},
): Promise<SetHiveRootResult> {
  const fetchIndex = deps.fetchIndex ?? fetchHiveIndex
  const putManifest = deps.putManifest ?? putHiveManifest
  const publicKey = deps.publicKey ?? (async () => (await keyList()).publisherKeyHex())

  const cleanKey = key.trim()
  const cleanSig = sig.trim().toLowerCase()
  const refuse = (reason: string): SetHiveRootResult =>
    ({ ok: false, key: cleanKey, sig: cleanSig, host, pubkey: '', createdAt: 0, reason })
  if (!cleanKey) return refuse('empty key')
  if (!SIG_RE.test(cleanSig)) return refuse('sig is not a 64-hex signature')

  const pubkey = String((await publicKey().catch(() => null)) ?? '').toLowerCase()
  if (!SIG_RE.test(pubkey)) return refuse('no signer')

  const read = await fetchIndex(host, pubkey)
  let existing: Record<string, string>
  if (read.ok) existing = read.manifest.roots
  else if (read.reason === 'http' && read.status === 404) existing = {}
  else return refuse(`index-unsafe: ${read.reason}`)
  // Carry every branch's doors through untouched — a root set must never
  // quietly reopen a branch on domains its publisher switched off.
  const doors = read.ok ? read.manifest.doors ?? {} : {}

  if (existing[cleanKey] === cleanSig) {
    return { ok: true, key: cleanKey, sig: cleanSig, host, pubkey, createdAt: read.ok ? read.manifest.createdAt : 0, reason: 'unchanged' }
  }
  const expecting = options.expect !== undefined
  const expected = options.expect ? options.expect.toLowerCase() : null
  if (expecting && (String(existing[cleanKey] ?? '').toLowerCase() || null) !== expected) return refuse(ROOT_MOVED)

  const followers = followersOf(existing, cleanKey, cleanSig)
  const args = [host, { ...existing, [cleanKey]: cleanSig, ...followers }, doors,
    read.ok ? read.manifest.createdAt : 0, read.ok ? read.manifest.signedContent : undefined] as const
  const put = expecting ? await putManifest(...args, { expectRoots: { [cleanKey]: expected } }) : await putManifest(...args)
  if (!put.ok) return refuse(put.reason ?? 'index write failed')
  const moved = Object.keys(followers)
  return { ok: true, key: cleanKey, sig: cleanSig, host, pubkey: put.pubkey, createdAt: put.createdAt, ...(moved.length ? { followers: moved } : {}) }
}

/** Take ONE root out of the participant's OWN index on `host` — the
 *  counterpart of `setHiveRoot`, under the same rules: only a verified read
 *  (or a 404) is a baseline, the merge touches exactly that key, and a key
 *  already absent no-ops (`reason: 'unchanged'`). The bytes the key named are
 *  not touched: a withdrawn root is unreachable, never deleted. */
export async function clearHiveRoot(host: string, key: string, deps: SetHiveRootDeps = {}): Promise<SetHiveRootResult> {
  const fetchIndex = deps.fetchIndex ?? fetchHiveIndex
  const putManifest = deps.putManifest ?? putHiveManifest
  const publicKey = deps.publicKey ?? (async () => (await keyList()).publisherKeyHex())
  const cleanKey = key.trim()
  const refuse = (reason: string): SetHiveRootResult => ({ ok: false, key: cleanKey, sig: '', host, pubkey: '', createdAt: 0, reason })
  if (!cleanKey) return refuse('empty key')
  const pubkey = String((await publicKey().catch(() => null)) ?? '').toLowerCase()
  if (!SIG_RE.test(pubkey)) return refuse('no signer')
  const read = await fetchIndex(host, pubkey)
  if (!read.ok && !(read.reason === 'http' && read.status === 404)) return refuse(`index-unsafe: ${read.reason}`)
  const existing = read.ok ? read.manifest.roots : {}
  // A renamed root goes under both its names: left under the old one, the next write would carry it forward again.
  const twin = legacyRootKey(cleanKey)
  if (!(cleanKey in existing) && !(twin && twin in existing)) return { ok: true, key: cleanKey, sig: '', host, pubkey, createdAt: read.ok ? read.manifest.createdAt : 0, reason: 'unchanged' }
  const { [cleanKey]: gone = twin ? existing[twin] : undefined, ...rest } = existing
  if (twin) delete rest[twin]
  const put = await putManifest(host, rest, read.ok ? read.manifest.doors ?? {} : {},
    read.ok ? read.manifest.createdAt : 0, read.ok ? read.manifest.signedContent : undefined)
  if (!put.ok) return refuse(put.reason ?? 'index write failed')
  return { ok: true, key: cleanKey, sig: String(gone), host, pubkey: put.pubkey, createdAt: put.createdAt }
}

/** Several roots changed by ONE index write (changeHiveRoots). */
export interface HiveRootsChange {
  /** Keys the write takes out. One already absent is no change. */
  readonly drop?: readonly string[]
  /** Keys the write names, each with the signature it holds afterwards. */
  readonly set?: Readonly<Record<string, string>>
  /** What the caller counted on: the signature a key must hold now (null: no such root), touched by this write or
   *  not. When one holds anything else nothing is signed and the answer is ROOT_MOVED. */
  readonly expect?: Readonly<Record<string, string | null>>
}

export interface ChangeHiveRootsResult {
  ok: boolean
  host: string
  /** Publisher pubkey the write went out under ('' on refusal). */
  pubkey: string
  /** created_at of the signed index (freshness stamp; 0 on refusal). */
  createdAt: number
  /** key → the signature it held, for each key this write took out. */
  dropped: Record<string, string>
  /** key → signature, for each key this write named or moved. */
  set: Record<string, string>
  /** Refusal reason, or 'unchanged' on the idempotent no-op. */
  reason?: string
}

/** Change SEVERAL roots of the participant's OWN index on `host` in ONE signed write. Some changes are only safe whole:
 *  closing an entry pool takes `entries:<H>` out and names `entries-closed:<H>`, and halfway is either a pool still
 *  open or a record no key reaches (documentation/open-entry-pools.md, "Ending, closing, recycling"). setHiveRoot and
 *  clearHiveRoot change one key a write, so two of them cannot do it. The same rules as those two, exactly:
 *
 *  - only a verified read, or a 404, is a baseline; an unreachable, malformed or forged read refuses the write;
 *  - the write touches exactly the named keys, so it never resurrects or drops another root;
 *  - an index already as asked no-ops without re-signing (`reason: 'unchanged'`);
 *  - every touched key rides `expectRoots` at the signature it was just read at, so when another place moved one
 *    before the write signs, nothing is signed and the answer is ROOT_MOVED. The caller reads again. */
export async function changeHiveRoots(host: string, change: HiveRootsChange, deps: SetHiveRootDeps = {}): Promise<ChangeHiveRootsResult> {
  const fetchIndex = deps.fetchIndex ?? fetchHiveIndex
  const putManifest = deps.putManifest ?? putHiveManifest
  const publicKey = deps.publicKey ?? (async () => (await keyList()).publisherKeyHex())
  const refuse = (reason: string): ChangeHiveRootsResult => ({ ok: false, host, pubkey: '', createdAt: 0, dropped: {}, set: {}, reason })

  const drops = [...new Set((change.drop ?? []).map(key => String(key ?? '').trim()))]
  const sets = Object.entries(change.set ?? {}).map(([key, sig]) => [key.trim(), String(sig ?? '').trim().toLowerCase()] as const)
  if (drops.some(key => !key) || sets.some(([key]) => !key)) return refuse('empty key')
  if (drops.length + sets.length === 0) return refuse('no key named')
  if (sets.some(([, sig]) => !SIG_RE.test(sig))) return refuse('sig is not a 64-hex signature')
  if (new Set(sets.map(([key]) => key)).size !== sets.length || sets.some(([key]) => drops.includes(key))) return refuse('a key is named twice')

  const pubkey = String((await publicKey().catch(() => null)) ?? '').toLowerCase()
  if (!SIG_RE.test(pubkey)) return refuse('no signer')

  const read = await fetchIndex(host, pubkey)
  if (!read.ok && !(read.reason === 'http' && read.status === 404)) return refuse(`index-unsafe: ${read.reason}`)
  const existing = read.ok ? read.manifest.roots : {}
  const held = (key: string): string | null => String(existing[key] ?? '').toLowerCase() || null

  const dropped: Record<string, string> = {}
  for (const key of drops) {
    const twin = legacyRootKey(key)
    if (key in existing) dropped[key] = existing[key]
    else if (twin && twin in existing) dropped[key] = existing[twin]
  }
  const named: Record<string, string> = {}
  for (const [key, sig] of sets) if (held(key) !== sig) named[key] = sig
  if (Object.keys(dropped).length + Object.keys(named).length === 0) {
    return { ok: true, host, pubkey, createdAt: read.ok ? read.manifest.createdAt : 0, dropped: {}, set: {}, reason: 'unchanged' }
  }

  const expectRoots: Record<string, string | null> = {}
  for (const [key, expected] of Object.entries(change.expect ?? {})) {
    const want = expected ? String(expected).trim().toLowerCase() : null
    if (held(key.trim()) !== want) return refuse(ROOT_MOVED)
    expectRoots[key.trim()] = want
  }
  // Every touched key, at what this read found: the write's own fresh read checks them once more, right before signing.
  for (const key of [...drops, ...sets.map(([key]) => key)]) expectRoots[key] = held(key)

  const next: Record<string, string> = { ...existing }
  for (const key of drops) {
    delete next[key]
    // A renamed root goes under both its names (clearHiveRoot).
    const twin = legacyRootKey(key)
    if (twin) delete next[twin]
  }
  for (const [key, sig] of sets) next[key] = sig
  const put = await putManifest(host, next, read.ok ? read.manifest.doors ?? {} : {},
    read.ok ? read.manifest.createdAt : 0, read.ok ? read.manifest.signedContent : undefined, { expectRoots })
  if (!put.ok) return refuse(put.reason ?? 'index write failed')
  return { ok: true, host, pubkey: put.pubkey, createdAt: put.createdAt, dropped, set: named }
}

/** The pool meanings the participant's signed index asks `host` to LIST past
 *  the host contract's floor (hypercomb-relay/host-listing.js). A host reads
 *  only its operators' indexes; anyone else's `listed` is inert there. */
export const listedOf = (content: Record<string, unknown> | undefined): string[] =>
  Array.isArray(content?.['listed'])
    ? [...new Set((content['listed'] as unknown[]).filter((m): m is string => typeof m === 'string'))]
    : []

export type SetHostListingResult =
  | { ok: true; listed: string[]; reason?: 'unchanged' }
  | { ok: false; reason: string }

/** Add (`on`) or withdraw one meaning in the participant's OWN index on `host`.
 *  Same safety as setHiveRoot: only a verified read or a 404 is a baseline,
 *  and every other field of the index is carried through untouched. */
export async function setHostListing(host: string, meaning: string, on: boolean, deps: SetHiveRootDeps = {}): Promise<SetHostListingResult> {
  const fetchIndex = deps.fetchIndex ?? fetchHiveIndex
  const putManifest = deps.putManifest ?? putHiveManifest
  const publicKey = deps.publicKey ?? (async () => (await keyList()).publisherKeyHex())
  const clean = meaning.trim()
  // A colon meaning can never address a history bag or a word's molecule pool.
  if (!clean.includes(':') || /\s/.test(clean) || clean.length > 160) return { ok: false, reason: 'a listed pool is a colon meaning, such as hypercomb:windows' }
  const facts = poolKindOfMeaning(clean)
  if (on && facts && !facts.replicates) return { ok: false, reason: `${clean} is declared ${facts.kind}, which never travels` }
  const pubkey = String((await publicKey().catch(() => null)) ?? '').toLowerCase()
  if (!SIG_RE.test(pubkey)) return { ok: false, reason: 'no signer' }
  const read = await fetchIndex(host, pubkey)
  if (!read.ok && !(read.reason === 'http' && read.status === 404)) return { ok: false, reason: `index-unsafe: ${read.reason}` }
  const previous = read.ok ? read.manifest.signedContent : undefined
  const listed = listedOf(previous)
  if (listed.includes(clean) === on) return { ok: true, listed, reason: 'unchanged' }
  const next = on ? [...listed, clean] : listed.filter(m => m !== clean)
  if (next.length > MAX_LISTED) return { ok: false, reason: `a host lists at most ${MAX_LISTED} declared pools` }
  const content: Record<string, unknown> = { ...previous, listed: next }
  if (!next.length) delete content['listed']
  const put = await putManifest(host, read.ok ? read.manifest.roots : {}, read.ok ? read.manifest.doors ?? {} : {},
    read.ok ? read.manifest.createdAt : 0, content)
  if (!put.ok) return { ok: false, reason: put.reason ?? 'index write failed' }
  return { ok: true, listed: next }
}

/** The cap a host applies (hypercomb-relay/host-listing.js MAX_LISTED). */
const MAX_LISTED = 32

/** A root the participant's OWN index names on `host`, verified, or null. */
export async function ownHiveRoot(host: string, key: string, deps: Pick<SetHiveRootDeps, 'fetchIndex' | 'publicKey'> = {}): Promise<string | null> {
  const fetchIndex = deps.fetchIndex ?? fetchHiveIndex
  const publicKey = deps.publicKey ?? (async () => (await keyList()).publisherKeyHex())
  const pubkey = String((await publicKey().catch(() => null)) ?? '').toLowerCase()
  if (!SIG_RE.test(pubkey)) return null
  const read = await fetchIndex(host, pubkey)
  const sig = read.ok ? String(read.manifest.roots[key.trim()] ?? '').toLowerCase() : ''
  return SIG_RE.test(sig) ? sig : null
}

/** NIP-98 Authorization header — same envelope HostSyncService signs for
 *  byte PUTs: a kind-27235 event binding method + url, base64'd. With
 *  `payload` (the sha256 hex of the exact body sent) it binds the body too,
 *  so a lifted header cannot carry another request. `extraTags` ride after
 *  those: `['anchor', <key>]` says the request acts AS that anchor, which a
 *  host honours only when the anchor's key list there names the signer
 *  (key-list.client.ts; becoming-a-host.md). */
export async function nip98Header(
  signer: SignerLike, url: string, method: string, payload?: string, extraTags: readonly string[][] = [],
): Promise<string | null> {
  try {
    return nip98Authorization(await signer.signEvent(nip98Template(url, method, Date.now() / 1000, payload, extraTags)))
  } catch { return null }
}

/** Name (or stop naming) the envelopes of a branch's private versions in the participant's OWN index on `host`, under
 *  the same rules as `setHiveRoot`: only a verified read is a baseline, the merge touches exactly that branch's entry,
 *  and an entry already as asked no-ops (`reason: 'unchanged'`). The branch must already be a root: a private version
 *  hangs off a published branch, and the index never names an envelope for a branch it does not publish. */
export async function setHiveSealed(host: string, key: string, envelopes: readonly string[], deps: SetHiveRootDeps = {}): Promise<SetHiveRootResult> {
  const fetchIndex = deps.fetchIndex ?? fetchHiveIndex
  const putManifest = deps.putManifest ?? putHiveManifest
  const publicKey = deps.publicKey ?? (async () => (await keyList()).publisherKeyHex())
  const cleanKey = key.trim()
  const sigs = [...new Set(envelopes.map(sig => String(sig ?? '').trim().toLowerCase()))]
  const refuse = (reason: string): SetHiveRootResult => ({ ok: false, key: cleanKey, sig: '', host, pubkey: '', createdAt: 0, reason })
  if (!cleanKey) return refuse('empty key')
  if (sigs.some(sig => !SIG_RE.test(sig)) || sigs.length > 16) return refuse('an envelope is not a 64-hex signature')
  const pubkey = String((await publicKey().catch(() => null)) ?? '').toLowerCase()
  if (!SIG_RE.test(pubkey)) return refuse('no signer')
  const read = await fetchIndex(host, pubkey)
  if (!read.ok) return refuse(read.reason === 'http' && read.status === 404 ? 'not-published' : `index-unsafe: ${read.reason}`)
  if (!(cleanKey in read.manifest.roots)) return refuse('not-published')
  const existing = readSealed(read.manifest.signedContent?.['sealed'], read.manifest.roots)
  if (sameJson(existing[cleanKey] ?? [], sigs)) {
    return { ok: true, key: cleanKey, sig: '', host, pubkey, createdAt: read.manifest.createdAt, reason: 'unchanged' }
  }
  const next = { ...existing }
  if (sigs.length > 0) next[cleanKey] = sigs
  else delete next[cleanKey]
  const content: Record<string, unknown> = { ...(read.manifest.signedContent ?? {}) }
  if (Object.keys(next).length > 0) content['sealed'] = next
  else delete content['sealed']
  const put = await putManifest(host, read.manifest.roots, read.manifest.doors ?? {}, read.manifest.createdAt, content)
  if (!put.ok) return refuse(put.reason ?? 'index write failed')
  return { ok: true, key: cleanKey, sig: '', host, pubkey: put.pubkey, createdAt: put.createdAt }
}
