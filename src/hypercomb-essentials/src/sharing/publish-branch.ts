// sharing/publish-branch.ts
//
// THE PUBLISH ROUTINE — one branch, from local head to a link anyone can
// open. The share-sheet gesture and the Publish panel drive the SAME sequence;
// there is exactly one implementation of "put a branch into the world", and
// it is this.
//
// The sequence is unchanged (seal → stage → availability gate →
// index → link), with two additions that make publishing safe to repeat and
// honest to report:
//
//   THE WIPE GUARD. The hive index is replaceable, not mergeable: every PUT
//   carries the complete map, so advancing one branch means rewriting all of
//   them. The original merge read the live index and fell back to `{}` on
//   failure — and `fetchHiveManifest` returns null for EVERY failure, so one
//   flaky GET published an index containing only the branch in hand, silently
//   unpublishing every other branch. `fetchHiveIndex` now reports WHY, and
//   this routine REFUSES to write unless it either verified the existing
//   index or was told 404 (nothing published yet). Refusing costs the
//   participant a retry; guessing costs them every link they have shared.
//
//   THE CONFIRMATION. A PUT that returns 200 proves the host accepted an
//   index, not that the world can see it. The routine re-reads the index with
//   `cache: 'no-store'`, requires the branch's head to be present, and probes
//   that the head bytes are actually served. Only then does it report
//   `confirmed`. A caller may render "published" on `unconfirmed`, but it must
//   not render "live".

import { EffectBus, SignatureService, get, mintMetaEnvelope } from '@hypercomb/core'
import {
  HIVE_LINK_KIND,
  HIVE_LINK_VERSION,
  encodeHiveLinkBundle,
  type HiveLinkBundle,
} from './hive-link.js'
import { fetchWithDeadline, firstBounded, HOST_CONCURRENCY } from './bounded-fetch.js'
import { fetchHiveIndex, fetchHiveManifestFromAny, nip98Header, putHiveManifest, type HiveManifest } from './hive-pointer.js'
import { pictureRootsOf } from './picture-pools.js'
import { imagePropsOf } from './peer-images.js'
import { prepareAnchorHosts, publisherKeyHex } from './key-list.client.js'
import {
  STAGE_LIVE,
  STAGE_PUBLISHED,
  STAGE_SHARED,
  advanceStage,
  listedClaimOf,
  listedRootKey,
  withdrawStage,
  type StageWord,
} from './stage-succession.js'
import { isReservedRootKey } from './hive-link.js'
import {
  ENTRANCES_MAX, ENTRANCE_POWERS, boundLineage, creationUrl, entranceHost, foldContentLabel, foldDnsLabel, isOwnAddressLabel, isPoweredEntrance, isPublishNode, ownAddressHost,
  addressHolder, ownAddressRefusal, ownLabelOn, readEntrance, topOpenIn, readEntrances, siteZoneOf, withOwnAddress, writeDoorsOf, zoneDoor, type ZoneEntrance, type ZoneEntranceFrom,
} from './zone-door.js'
import type { ModuleAssessmentRecord } from '../assistant/module-review.js'

/** The heads the index names under its branch keys — what a stage list may
 *  hold (deployment-stages.md R2: a list is reconciled against the index). */
const indexedHeads = (roots: Record<string, string>): Set<string> =>
  new Set(Object.entries(roots)
    .filter(([k, v]) => !isReservedRootKey(k) && SIG_RE.test(String(v ?? '').toLowerCase()))
    .map(([, v]) => String(v).toLowerCase()))

/** The indexed heads whose branch opens on at least one domain — the `live` list. */
const liveHeadsOf = (roots: Record<string, string>, doors: Record<string, readonly string[]>): Set<string> =>
  new Set(Object.entries(roots)
    .filter(([k, v]) => !isReservedRootKey(k) && SIG_RE.test(String(v ?? '').toLowerCase()) && (doors[k] ?? []).length > 0)
    .map(([, v]) => String(v).toLowerCase()))
import { lineageKey } from '../history/lineage-key.js'
import { hostsOfBranch, listCommunityHosts, setBranchHosts } from './community-hosts.js'
import { isBranchPublic, setBranchPublic } from '../presentation/tiles/tile-public.js'
import { knownRoots, latestByLineageKey, listPublishRecords, writePublishRecord, type PublishRecord } from './publish-heads.js'
import { recordPublishResult } from './publish-results.js'
import { wornKindsWithin, writePublishLights } from '../commands/publish-lights.js'
import { readGlobalOnKinds } from './behavior-enablement.js'
import { derivedArrival, derivedArrivalRecord } from './arrival-derive.js'
import { arrivalPointer } from './arrival-plan-publish.js'
import { inPublishLane } from './publish-lane.js'
import { nextDoors, type TurnOffScope } from './publish-turn-off.js'

const STORE_KEY = '@hypercomb.social/Store'
const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'
const HOST_SYNC_KEY = '@diamondcoreprocessor.com/HostSyncService'
const NOSTR_SIGNER_KEY = '@diamondcoreprocessor.com/NostrSigner'
const SELF_DOMAIN_KEY = 'hc:nostrmesh:self-domain'

const SIG_RE = /^[a-f0-9]{64}$/
const LOOPBACK_RE = /^(localhost|127(?:\.\d+){3}|\[?::1\]?)(?::\d+)?$/i
/** Availability wait: closure receipts normally land in seconds; a big
 *  first-time branch can take longer. Past the deadline the drain keeps
 *  retrying detached — publishing just declines to advance the pointer yet. */
const AVAILABILITY_DEADLINE_MS = 120_000
const AVAILABILITY_POLL_MS = 2_500
/** How long to keep re-reading the index for our own advance before calling
 *  it unconfirmed. Short on purpose: an edge that has not caught up in this
 *  window is reported as `unconfirmed`, and the panel re-checks on backoff. */
const CONFIRM_DEADLINE_MS = 20_000
const CONFIRM_POLL_MS = 2_000
/** The link bundle's own receipt wait — the bundle is a separate resource, and
 *  a green branch with a 404 link is still a broken share. */
const BUNDLE_RECEIPT_MS = 12_000

interface StoreLike {
  putResource: (b: Blob, options?: { emit?: boolean }) => Promise<string>
  getResourceLocal?: (sig: string) => Promise<Blob | null>
  /** Raw bytes asked of the hosts by signature (the broker's SHA-256-checked fetch). */
  fetchLayerFromHost?: (sig: string, options?: { bypassMissWindow?: boolean }) => Promise<Uint8Array | null>
}
/** What the picture walk found for one branch: its entries, and the layers or
 *  properties it could neither read here nor fetch by signature. */
export interface BranchPictures {
  roots: Record<string, string>
  unread: string[]
}
const hashesTo = async (bytes: Uint8Array, sig: string): Promise<boolean> => {
  if (bytes.byteLength === 0) return false
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  return (await SignatureService.sign(copy).catch(() => '')) === sig
}
/** What the picture walk may ask the hosts for, per branch: a count and one
 *  deadline over all of them. The walk waits on the act, so a branch whose
 *  closure never landed here costs a few seconds, never minutes; what the
 *  budget leaves is named in `unread` like any other miss. */
export interface PictureFetchBudget { fetches: number; ms: number }
export const PICTURE_FETCH_BUDGET: PictureFetchBudget = { fetches: 12, ms: 6_000 }
/** The picture entries a branch head offers (picture-pools.ts). Read from
 *  this hive's own store first; a layer or properties document that is not
 *  here is FETCHED BY SIGNATURE before the walk gives up on it (reach A6: a
 *  head whose properties never landed here published no picture, silently),
 *  every fetched byte re-hashed against its signature, within `budget`. What
 *  still cannot be read is named in `unread`, so the receipt can say which
 *  branch went without — a picture offer is a courtesy to readers, never a
 *  gate on the act. */
export const branchPictureRoots = async (head: string, budget: PictureFetchBudget = PICTURE_FETCH_BUDGET): Promise<BranchPictures> => {
  const store = get<StoreLike>(STORE_KEY)
  const unread = new Set<string>()
  if (!store?.getResourceLocal) return { roots: {}, unread: [] }
  const deadline = Date.now() + budget.ms
  let fetches = 0
  const fetchBounded = async (sig: string): Promise<Uint8Array | null> => {
    const left = deadline - Date.now()
    if (!store.fetchLayerFromHost || fetches >= budget.fetches || left <= 0) return null
    fetches++
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), left) })
    try {
      return await Promise.race([store.fetchLayerFromHost(sig, { bypassMissWindow: true }).catch(() => null), late])
    } finally { clearTimeout(timer) }
  }
  const readJson = async (sig: string): Promise<Record<string, unknown> | null> => {
    let text: string | null = null
    const blob = await store.getResourceLocal!(sig).catch(() => null)
    if (blob) text = await blob.text()
    else {
      const bytes = await fetchBounded(sig)
      if (bytes && await hashesTo(bytes, sig)) text = new TextDecoder().decode(bytes)
    }
    if (text === null) { unread.add(sig); return null }
    try { return JSON.parse(text) as Record<string, unknown> } catch { return null }
  }
  try {
    const roots = await pictureRootsOf(head, readJson, props => !!imagePropsOf(props))
    return { roots, unread: [...unread] }
  } catch { return { roots: {}, unread: [...unread] } }
}
interface HistoryLike {
  sealSubtree: (segments: readonly string[]) => Promise<string | null>
}
interface HostSyncLike {
  isEnabled?: () => boolean
  isPublicHostEnabled?: () => boolean
  publicHostDomain?: () => string
  /** Name the nodes THIS publish puts its bytes on (host-sync.service). */
  addPublishNodes?: (domains: readonly string[]) => void
  /** `page: false` — a publish is not a room offer: its bytes go to the
   *  nodes this act names (the marker rule), never to a joined tab's swarm
   *  hosts (host-sync.service markPublic). */
  markPublic?: (sig: string, kind?: string, closure?: boolean, page?: readonly string[] | null | false) => Promise<void>
  drain?: () => Promise<void>
  /** Sigs queued for the host and not yet receipted. */
  pending?: () => Promise<string[]>
  reDrain?: () => Promise<unknown>
  isClosureAvailable?: (sig: string, kind: string, closure: boolean) => Promise<boolean>
  /** Available on one of THESE hosts (the nodes this publish writes to). */
  isClosureAvailableOn?: (sig: string, kind: string, closure: boolean, domains: readonly string[]) => Promise<boolean>
  /** The same, with what it waits on: `ownerHeld` = those hosts will never
   *  take what they lack this session (host-sync closureVerdictOn). */
  closureVerdictOn?: (sig: string, kind: string, closure: boolean, domains: readonly string[]) => Promise<{
    ok: boolean
    ownerHeld: boolean
    blocking?: { host: string; state: string; reason: string; name?: string; bytes?: number }
  }>
  ensureReceipt?: (sig: string, timeoutMs?: number) => Promise<boolean>
  probeServed?: (host: string, sig: string) => Promise<'served' | 'absent' | 'unknown'>
  /** Publish these atoms to one host now, read back by hash (host-sync). */
  publishAtoms?: (host: string, sigs: readonly string[], bytesOf: (sig: string) => Promise<Uint8Array | null>) =>
    Promise<{ ok: true } | { ok: false; error: string }>
}
interface SignerLike { getPublicKeyHex?: () => Promise<string | null> }

export type PublishPhase =
  /** Waiting its turn in the publish lane (publish-lane.ts) behind another
   *  publish from this hive — nothing has been sealed yet. */
  | 'queued'
  | 'sealing' | 'staging' | 'waiting' | 'indexing' | 'linking' | 'confirming'

export interface PublishProgress {
  phase: PublishPhase
  /** Objects still queued for the host, when known. */
  pending?: number
  /** The files the host does not have yet (sigs), while they upload. */
  owed?: string[]
}

/** Why a publish stopped short. Each maps to one thing the participant can do. */
export type PublishFailure =
  | 'services'        // core services not ready
  | 'no-branch'       // called at the hive root
  | 'no-host'         // nowhere to put the bytes: no node named, none standing, or none answering
  | 'not-a-node'      // every host it names is an address no publish can upload to (`reason` names them)
  | 'seal-failed'     // a child is cold or unresolvable
  | 'no-signer'       // no key to sign the index with
  | 'not-available'   // closure not served at the deadline — or a node refused it (`refused`) — pointer NOT advanced
  | 'index-unsafe'    // could not verify the existing index — refused to rewrite it
  | 'index-split'     // visitors at `reason` read an index no host it writes to holds (indexHome)
  | 'index-failed'    // the PUT itself failed
  | 'bundle-failed'   // the link resource could not be minted

export type PublishResult =
  | {
      ok: true
      /** `confirmed` = re-read index names this head AND the bytes are served. */
      status: 'confirmed' | 'unconfirmed'
      sealed: string
      pubkey: string
      host: string
      lineageKey: string
      bundleSig: string
      /** The link bundle on this shell's origin — the adopt/invite link. */
      url: string
      /** WHERE THE CREATION LIVES — the share link: its own address on the
       *  primary domain when it has one, else that domain's root path
       *  (`https://<zone>/<path>`). */
      address: string
      /** The link bundle's own receipt landed inside the wait. */
      linkReceipted: boolean
      /** Index keys our ledger knows about that the live index does NOT carry
       *  — evidence of a previous wipe (or a publish from another device).
       *  Reported, never silently re-asserted: resurrecting a branch the
       *  participant deliberately unpublished would be its own kind of lie. */
      missingFromIndex: string[]
      /** The stage lists this act advanced (documentation/deployment-stages.md):
       *  `listed` = a new succession, its pointer in this index write;
       *  `unchanged` = the list already named this head; `refused` = no
       *  identity or signature — the publish stands, the pointer is absent. */
      stages: Partial<Record<StageWord, 'listed' | 'unchanged' | 'refused'>>
      /** Every advanced succession (and its envelopes) holds a receipt on the
       *  host — a stranger reading the pointer finds the atom. */
      stagesReceipted: boolean
      /** THE BRANCH LEFT WITHOUT A PICTURE ROOT: the picture walk could not
       *  read these layers or properties documents, here or by signature from
       *  the hosts, so a picture under them is offered to no reader. Absent
       *  when every document was read. */
      pictureGap?: { branch: string; unread: string[] }
    }
  | {
      ok: false
      failure: PublishFailure
      reason?: string
      sealed?: string
      /** `not-available` because the nodes REFUSED what they lack (TS-4) —
       *  not still uploading: the node, its state and its own words. */
      refused?: { host: string; state: string; reason: string }
    }

export interface PublishOptions {
  /** Re-verify receipts and re-share before waiting. The `markPublic` walk
   *  short-circuits on sigs it already marked THIS SESSION, so a plain retry
   *  after a failure does nothing; the resume/re-push paths need this. */
  forceReDrain?: boolean
  onProgress?: (p: PublishProgress) => void
  /** Stage lists to advance in the same act besides `published` —
   *  `share here` (the offering act) passes `['shared']`. */
  stages?: readonly StageWord[]
  /** MAKE AN EARLIER VERSION LIVE (the Versions list): publish this head as
   *  it is instead of sealing the tile now. Nothing is stamped into the tile
   *  and nothing is derived from it — the head already carries what it was
   *  published with. Its closure is staged again from this hive, because a
   *  head-only host may have let it go when the branch moved on. */
  head?: string
}

const normalizeHost = (raw: string): string =>
  String(raw ?? '').trim()
    .replace(/^wss?:\/\//i, '').replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '').toLowerCase()

const selfDomain = (): string => {
  try { return foldContentLabel(normalizeHost(localStorage.getItem(SELF_DOMAIN_KEY) ?? '')) } catch { return '' }
}

/** The nodes a branch is served from: its host marks (primary first) as
 *  zone ROOTS, else the participant's STANDING targets — never anything
 *  flipped on for the occasion, and never a host nobody named: a public host
 *  turned on with no host named is no node (jwize 2026-10-11, "make sure that
 *  there isn't a default host"). Every node is a write door, so every one is
 *  a zone root: the `content.<zone>` face is retired, and a stored one (an
 *  install from before the retirement) is read as its zone (zone-door.ts). */
export const nodesFor = async (segs: readonly string[], hostSync: HostSyncLike | undefined): Promise<string[]> => {
  let branchZones: string[] = []
  try { branchZones = await hostsOfBranch(segs) } catch { /* no marks — the standing targets remain */ }
  const self = selfDomain()
  const standing = [
    ...(hostSync?.isEnabled?.() && self ? [self] : []),
    ...(hostSync?.isPublicHostEnabled?.() ? [zoneDoor(hostSync.publicHostDomain?.() || '')] : []),
  ]
  const named = [...branchZones.map(zoneDoor), ...standing].filter(Boolean)
  // A SITE NAMED ALONE WRITES TO ITS ZONE TOO (jwize 2026-11-10: "it's just
  // hanging"). /presentation wore `presentation.hypercomb.com` and nothing
  // else: a site, which refuses every write (405). With no zone named beside
  // it nothing folded, the bytes went to `hypercomb.com` only because an
  // earlier publish had named it, and the gate asked about the site for its
  // whole two minutes. The zone is one of the hosts the participant carries:
  // a door under a carried host is a site on it.
  let carried: string[] = []
  try { carried = (await listCommunityHosts()).map(zoneDoor).filter(Boolean) } catch { /* no pool — only what was named folds */ }
  // A site named beside its zone writes to the zone (zone-door siteZoneOf).
  return writeDoorsOf(named.map(door => siteZoneOf(door, [...named, ...carried])))
}

/** THE DOORS A TURN-OFF READS THE INDEX THROUGH: the branch's nodes, then the
 *  domains it is leaving. The switch moves off the host marks before the write,
 *  so `nodesFor` no longer names a domain being turned off, and when that
 *  domain is the one holding the index every remaining door missed it: the
 *  write was refused as index-unsafe while visitors went on reading the same
 *  verified index there, and a retry could never recover, the mark being gone. */
export const indexDoors = (nodes: readonly string[], left: readonly string[] | undefined): string[] =>
  writeDoorsOf([...nodes, ...(left ?? []).map(z => zoneDoor(normalizeHost(z))).filter(door => door && isPublishNode(door))])

/** WHERE THE INDEX'S READERS READ IT, for `indexHome`. `readAt` is an
 *  address a stranger opens (`business-card.jwize.com`); `elsewhere` is every
 *  other door this key's index may be held at. */
export interface IndexReaders {
  readonly readAt?: string
  readonly elsewhere?: readonly string[]
}

/** The address a stranger reads this branch's index at: its own label on the
 *  first domain among the doors (`business-card.jwize.com`). '' for a
 *  loopback or ported door, or a name that is no address label. */
export const readerSiteOf = (segs: readonly string[], doors: readonly string[]): string => {
  const zone = doors.map(door => foldContentLabel(door)).find(door => door.includes('.') && !door.includes(':') && !LOOPBACK_RE.test(door)) ?? ''
  const label = foldDnsLabel(segs[0] ?? '')
  return zone && label && isOwnAddressLabel(label) ? `${label}.${zone}` : ''
}

/** THE READ SIDE OF `indexHome`: what a door's rows are published as is what a
 *  stranger reads at an address under it, never what the door itself holds.
 *  `jwize.com`'s relay serves an old one-branch copy of the index, so the
 *  Publish window, reading each row through its zone's apex, saw a branch the
 *  real index names as unpublished and switched its light back off the moment
 *  the publish that lit it had landed (cafe-society, 2026-11-15).
 *
 *  One address per door is enough — every site under a zone is served from one
 *  store — so this names, for each door, the first row behind it that has an
 *  address there. A door with no such row (loopback, a ported host, rows
 *  published from another device) is left out and read as itself. */
export const readerSitesByDoor = (
  rows: Iterable<readonly [string, readonly string[]]>,
  doorOf: (key: string) => string,
): Map<string, string> => {
  const sites = new Map<string, string>()
  for (const [key, segments] of rows) {
    const door = doorOf(key)
    if (!door || sites.has(door) || segments.length === 0) continue
    const site = readerSiteOf(segments, [door])
    if (site) sites.set(door, site)
  }
  return sites
}

/** The index a door's rows are read from: the one a stranger gets at
 *  `readerSite` when that verifies, else the door's own. */
export async function readDoorIndex(
  door: string,
  readerSite: string | undefined,
  pubkey: string,
  fetchIndex: typeof fetchHiveIndex = fetchHiveIndex,
): Promise<Awaited<ReturnType<typeof fetchHiveIndex>>> {
  return (await readDoorIndexAt(door, readerSite, pubkey, fetchIndex)).read
}

/** readDoorIndex, and the host it was read from (`at`): the reader site when that verified, else the door. The atoms
 *  the index names (a promotion, an arrival plan) are fetched there too: the door's apex can be another machine that
 *  never held them (jwize.com's relay answered every promotion 404 on 2026-11-16, so every row read as not optimized). */
export async function readDoorIndexAt(
  door: string,
  readerSite: string | undefined,
  pubkey: string,
  fetchIndex: typeof fetchHiveIndex = fetchHiveIndex,
): Promise<{ read: Awaited<ReturnType<typeof fetchHiveIndex>>; at: string }> {
  const [own, seen] = await Promise.all([
    fetchIndex(door, pubkey),
    readerSite && readerSite !== door ? fetchIndex(readerSite, pubkey) : Promise.resolve(null),
  ])
  return seen?.ok && readerSite ? { read: seen, at: readerSite } : { read: own, at: door }
}

/** Every other door this key's index may be held at: the hosts its publish
 *  ledger wrote it to, then the hosts the participant carries. */
export async function otherIndexDoors(pubkey: string): Promise<string[]> {
  const hosts: string[] = []
  try { for (const entry of await listPublishRecords()) if (entry.record.pubkey === pubkey && entry.record.host) hosts.push(entry.record.host) } catch { /* no ledger — the carried hosts remain */ }
  try { hosts.push(...await listCommunityHosts()) } catch { /* no pool — the ledger's hosts remain */ }
  return writeDoorsOf(hosts.map(zoneDoor).filter(isPublishNode))
}

/** The readers of a branch's index, for every writer of it. */
const readersOf = async (segs: readonly string[], doors: readonly string[], pubkey: string): Promise<IndexReaders> =>
  ({ readAt: readerSiteOf(segs, doors), elsewhere: await otherIndexDoors(pubkey) })

/** THE INDEX LIVES WHERE ITS READERS READ IT (2026-11-12). A zone's apex and
 *  its sites can be different machines: `jwize.com` is the home relay on the
 *  publisher's machine, while every `<name>.jwize.com` is served by the worker
 *  whose store is written at pluginthematrix.com. A publish through the apex
 *  read no index there, started an empty one, and signed a 6-branch index the
 *  sites never saw: they went on serving the old head under the 78-branch
 *  index, and the confirmation said the card answered at its address.
 *
 *  So the index a stranger gets at `readAt` decides. The door holding that
 *  same signed event is the home; when none of the doors holds it, the other
 *  doors are asked, and one that holds it joins the act. When nobody holds
 *  it, `split` says so and nothing is written. `null` when the readers say
 *  nothing (no `readAt`, or nothing verified there): the doors decide, as
 *  before. */
export async function indexHome(
  doors: readonly string[],
  pubkey: string,
  readers: IndexReaders,
  fetchIndex: typeof fetchHiveIndex = fetchHiveIndex,
): Promise<{ host: string; read: Awaited<ReturnType<typeof fetchHiveIndex>> } | { split: string } | null> {
  const readAt = String(readers.readAt ?? '')
  if (!readAt) return null
  const seen = await fetchIndex(readAt, pubkey)
  if (!seen.ok) return null
  const same = (read: Awaited<ReturnType<typeof fetchHiveIndex>> | undefined): boolean =>
    !!read?.ok && read.manifest.eventId === seen.manifest.eventId
  const ask = async (hosts: readonly string[]) => {
    const { winner } = await firstBounded(hosts, HOST_CONCURRENCY, (host, signal) => fetchIndex(host, pubkey, signal), same, { hostOf: host => host })
    return winner ? { host: winner.item, read: winner.result } : null
  }
  const found = await ask(doors) ?? await ask((readers.elsewhere ?? []).filter(host => !doors.includes(host)))
  return found ?? { split: readAt }
}

/** Walk the doors for the index. A verified index at ANY door wins: a door that
 *  answers 404 may simply be one that keeps no index (jwize.com's apex), and
 *  stopping there refused every door switch on a branch it led, while a first
 *  publish through it would start an empty index beside the real one. An
 *  honest 404 counts only when no door holds an index. A branch pointed at a
 *  zone whose DNS has not landed yet must still publish: the write lands in
 *  the same shared index through any live door, and the chosen address starts
 *  serving the moment its zone does. Only when NO door answers does the caller
 *  see the last failure. */
export async function resolveIndexDoor(
  doors: readonly string[],
  pubkey: string,
  fetchIndex: typeof fetchHiveIndex = fetchHiveIndex,
  readers: IndexReaders = {},
): Promise<{ host: string; read: Awaited<ReturnType<typeof fetchHiveIndex>>; split?: string }> {
  type Door = { host: string; read: Awaited<ReturnType<typeof fetchHiveIndex>> }
  const home = await indexHome(doors, pubkey, readers, fetchIndex)
  if (home && 'split' in home) return { host: '', read: { ok: false, reason: 'unreachable' }, split: home.split }
  if (home) return home
  // The doors are asked a few at a time, so one that never answers costs its
  // deadline and not the act; a verified index at any of them wins at once.
  const { winner, results } = await firstBounded(
    doors, HOST_CONCURRENCY, (host, signal) => fetchIndex(host, pubkey, signal), read => read.ok,
    { hostOf: host => host },
  )
  if (winner) return { host: winner.item, read: winner.result }
  let last: Door | null = null
  let absent: Door | null = null
  for (const [at, host] of doors.entries()) {
    const read = results[at]
    if (!read || read.ok) continue
    last = { host, read }
    if (read.reason === 'http' && read.status === 404) absent ??= last
  }
  return absent ?? last ??{ host: '', read: { ok: false, reason: 'unreachable' } as Awaited<ReturnType<typeof fetchHiveIndex>> }
}

/** Publish one branch and record the act. Never throws. */
async function publishBranchNow(
  segments: readonly string[],
  options: PublishOptions = {},
): Promise<PublishResult> {
  const report = (p: PublishProgress): void => { try { options.onProgress?.(p) } catch { /* caller's problem */ } }

  const store = get<StoreLike>(STORE_KEY)
  const history = get<HistoryLike>(HISTORY_KEY)
  const hostSync = get<HostSyncLike>(HOST_SYNC_KEY)
  const signer = get<SignerLike>(NOSTR_SIGNER_KEY)
  if (!store?.putResource || !history?.sealSubtree || !hostSync?.markPublic || !signer?.getPublicKeyHex) {
    return { ok: false, failure: 'services' }
  }

  const segs = segments.map(s => String(s ?? '').trim()).filter(Boolean)
  if (segs.length === 0) return { ok: false, failure: 'no-branch' }
  const name = segs[segs.length - 1] ?? ''
  const head = options.head === undefined ? null : String(options.head).trim().toLowerCase()
  if (head !== null && !SIG_RE.test(head)) return { ok: false, failure: 'seal-failed' }

  // 1. This IS the sanctioned public enumerator for the branch — the swarm
  //    walk (if ever on) agrees with the same mark.
  const parentLocation = '/' + segs.slice(0, -1).join('/')
  if (!isBranchPublic(parentLocation, name)) setBranchPublic(parentLocation, name, true)

  // 1b. WHERE THE BYTES GO: the branch's published nodes, THIS act. A publish
  //     is one act with two halves — put the bytes where the branch is served
  //     from, then advance the index — and both belong to this press. The
  //     nodes are the branch's own host marks (primary first) from the
  //     community pool, and when it wears none, the participant's STANDING
  //     targets (own host, public host) as they already are. Nothing is
  //     flipped on: this used to call `enablePublicHost()` unconditionally,
  //     even over an explicit opt-out — a standing rule set by a press that
  //     was about one branch (write-conformance check 10, adjudication).
  //     Available = the node's index door answers (a verified index or an
  //     honest 404). A node that is down is skipped for this publish and
  //     named in the result; with no node at all, the publish stops and says
  //     so — it never picks a host the participant did not.
  const pubkey = await publisherKeyHex()
  if (!SIG_RE.test(pubkey)) return { ok: false, failure: 'no-signer' }
  const named = await nodesFor(segs, hostSync)
  if (named.length === 0) return { ok: false, failure: 'no-host', reason: 'no node named' }
  // A host no publish can upload to — a LAN address with a port, which is
  // what Serve This Hive hands out — is refused HERE, by name. Left in, the
  // upload queue dropped it without a word, the availability wait ran out
  // its two minutes and said "still uploading" about bytes that were never
  // sent; and, named first beside a good host, it became the door the index
  // was written to while the bytes went to the other.
  const nodes = named.filter(isPublishNode)
  if (nodes.length === 0) return { ok: false, failure: 'not-a-node', reason: named.join(', ') }
  const answering: string[] = []
  const unreachable: string[] = []
  for (const door of nodes) {
    const read = await fetchHiveIndex(door, pubkey)
    // Answered = anything but a transport failure. A forged, malformed or
    // 5xx index is a node that IS there, and the wipe guard below must see
    // it as such (index-unsafe), never as an absent node.
    if (read.ok || read.reason !== 'unreachable') answering.push(door)
    else unreachable.push(door)
  }
  if (answering.length === 0) return { ok: false, failure: 'no-host', reason: `no node answered (${unreachable.join(', ')})` }
  // THE INDEX'S HOME TAKES THE BYTES TOO (indexHome). Found before anything
  // is uploaded: a home that is none of the branch's nodes joins them, so the
  // closure lands on the store its readers read and the gate waits on it; and
  // when no host holds what the readers read, nothing goes up at all.
  const readers = await readersOf(segs, nodes, pubkey)
  const home = await indexHome(answering, pubkey, readers)
  if (home && 'split' in home) return { ok: false, failure: 'index-split', reason: home.split }
  if (home && !answering.includes(home.host)) answering.push(home.host)
  // A device that publishes for an anchor has the host hold the anchor's list
  // before any byte goes up, so its uploads are the anchor's (a no-op otherwise).
  await prepareAnchorHosts(answering)
  hostSync.addPublishNodes?.(answering)

  // 2. THE LIGHTS TRAVEL WITH THE TREE. Stamp the branch root with the
  //    behaviours it is DRESSED IN, BEFORE sealing, so the mark is inside
  //    the closure it describes. A visitor's browser is a fresh install
  //    with no roster: without this it can only guess, and both guesses
  //    are wrong (nothing lit → shaded hexagons and default art;
  //    everything lit → not what the publisher arranged).
  //
  //    Dressed in — NOT the publisher's whole roster: the stamp is the
  //    intersection of the branch's own worn kinds (wornKindsWithin walks
  //    it) with the lights that are on. A legacy hive has ~every kind lit,
  //    and sealing that list dressed every publication in everything — a
  //    visitor's Beehaviors list arrived fully lit, drowning a new
  //    participant in switches for behaviours the site never used.
  //    Best-effort — a publication that cannot carry its lights is still a
  //    publication (census unreadable → the full on-list, the old
  //    behaviour, rather than an empty dressing over a live creation).
  const lit = head ? null : readGlobalOnKinds()
  if (lit) {
    let lights: string[] = [...lit]
    try {
      const worn = await wornKindsWithin(segs)
      if (worn) lights = [...worn].filter(k => lit.has(k))
    } catch { /* census is best-effort — fall back to the full on-list */ }
    try { await writePublishLights(segs, lights) }
    catch { /* the stamp is a courtesy to the reader, never a gate */ }
  }

  // 3. A merkle-coherent root from LIVE heads, else fail loud — never
  //    publish a lossy seal, and never auto-heal on the way (see step 6).
  report({ phase: 'sealing' })
  const sealed = head ?? await history.sealSubtree(segs)
  if (!sealed || !SIG_RE.test(sealed)) return { ok: false, failure: 'seal-failed' }

  // 4. Stage the sealed closure and start pushing.
  report({ phase: 'staging' })
  await hostSync.markPublic(sealed, 'layer', true, false)
  if (options.forceReDrain) void hostSync.reDrain?.()
  else void hostSync.drain?.()

  // 5. THE AVAILABILITY GATE — the index only ever names a served head.
  //    Served by the nodes THIS publish writes to: a joined participant's
  //    meeting host takes the closure first (it leads the drain), and its
  //    receipts say nothing about the node whose index is about to name the
  //    branch. So the question is asked of the answering nodes, and the
  //    progress counts only what they still owe.
  //
  //    A NODE THAT REFUSED IS NOT "STILL UPLOADING" (TS-4). A node that
  //    answered 403 (participants closed, not a writer), is full, or refused
  //    an atom too large for it, is paused by the drain for minutes: waiting
  //    out the deadline promised an upload that was never going to happen.
  //    The verdict on the nodes says so the moment the refusal lands — its
  //    `sync:state` wakes the wait — and the publish stops, naming the node
  //    and its own words. No request of its own: the drain's answer is read.
  report({ phase: 'waiting' })
  const nodeSet = new Set(answering.map(d => foldContentLabel(String(d).toLowerCase())))
  let pending = -1
  let wake: (() => void) | null = null
  const offSync = EffectBus.on<{ pending?: number; host?: string; status?: string }>('sync:state', p => {
    if (p?.host && !nodeSet.has(foldContentLabel(String(p.host).toLowerCase()))) return
    if (typeof p?.pending === 'number') pending = p.pending
    // A node's answer changed: look again now, not at the next poll.
    if (p?.status && p.status !== 'syncing') wake?.()
  })
  const verdictOnNodes = async (): Promise<{ ok: boolean; ownerHeld: boolean; blocking?: { host: string; state: string; reason: string } }> => {
    if (hostSync.closureVerdictOn) return await hostSync.closureVerdictOn(sealed, 'layer', true, answering)
    const ok = hostSync.isClosureAvailableOn
      ? (await hostSync.isClosureAvailableOn(sealed, 'layer', true, answering)) === true
      : (await hostSync.isClosureAvailable?.(sealed, 'layer', true)) === true
    return { ok, ownerHeld: false }
  }
  let available = false
  let refusal: { host: string; state: string; reason: string } | undefined
  const deadline = Date.now() + AVAILABILITY_DEADLINE_MS
  try {
    for (;;) {
      const verdict = await verdictOnNodes()
      available = verdict.ok
      if (available) break
      if (verdict.ownerHeld) { refusal = verdict.blocking ?? { host: answering[0] ?? '', state: 'refused', reason: '' }; break }
      if (Date.now() >= deadline) break
      const owed = await hostSync.pending?.().catch(() => undefined)
      report({ phase: 'waiting', ...(pending >= 0 ? { pending } : {}), ...(owed ? { owed } : {}) })
      await new Promise<void>(resolve => {
        const timer = setTimeout(() => { wake = null; resolve() }, AVAILABILITY_POLL_MS)
        wake = () => { clearTimeout(timer); wake = null; resolve() }
      })
    }
  } finally { offSync() }
  if (refusal) return { ok: false, failure: 'not-available', reason: `${refusal.host}: ${refusal.reason}`, refused: refusal, sealed }
  if (!available) return { ok: false, failure: 'not-available', sealed }

  // 6. Merge + sign + PUT the index — behind the wipe guard.
  report({ phase: 'indexing' })
  const key = lineageKey(segs)
  // The nodes that answered, primary first; the home its readers read
  // (indexHome), else the first that still answers, carries the write.
  const { host: indexHost, read, split } = await resolveIndexDoor(answering, pubkey, fetchHiveIndex, readers)
  if (split) return { ok: false, failure: 'index-split', reason: split, sealed }

  let existing: Record<string, string>
  if (read.ok) {
    existing = read.manifest.roots
  } else if (read.reason === 'http' && read.status === 404) {
    // Nothing published under this key yet — an empty map is the TRUTH here,
    // not a guess. This is the only sanctioned path to a `{}` baseline.
    existing = {}
  } else {
    // Unreachable, malformed, or forged. We cannot see what we would be
    // overwriting, so we do not overwrite it.
    return {
      ok: false,
      failure: 'index-unsafe',
      reason: read.reason,
      sealed,
    }
  }

  // What our own ledger says we published that the live index does not carry.
  // Surfaced, never auto-healed: re-asserting would resurrect anything the
  // participant deliberately took down.
  const ledger = await knownRoots(indexHost, pubkey)
  const missingFromIndex = Object.keys(ledger).filter(k => k !== key && !(k in existing))

  // THE DOORS: where this branch opens. The branch's own host marks when it
  // wears any (the panel's per-domain switches write those marks), else the
  // entry it already had — every other branch's doors ride through as-is.
  const doors = { ...(read.ok ? read.manifest.doors ?? {} : {}) }
  let marked: string[] = []
  try { marked = await hostsOfBranch(segs) } catch { /* no marks — keep what the index says */ }
  if (marked.length > 0) doors[key] = marked

  // THE STAGE LISTS (documentation/deployment-stages.md R2, R3). `published`
  // always; whatever else the act names (`join` names `shared`). Each list is
  // the author's next succession with THIS head as the member and the branch's
  // previous head dropped; its pointer `listed:<word>` rides THIS index write —
  // one signature, two pointers, never two facts. A refused signature does not
  // fail the publish: the pointer is simply absent and the result says so.
  // A list is RECONCILED against the index every time it is written: a head
  // no non-reserved key names any more (this branch's previous head, an
  // orphan a failed write left, a republished door) is dropped — so a stale
  // member never lingers and identity needs no field beyond the head.
  const nextRoots: Record<string, string> = { ...existing, [key]: sealed }
  const indexed = indexedHeads(nextRoots)
  const liveHeads = liveHeadsOf(nextRoots, doors)
  const opensHere = (doors[key] ?? []).length > 0
  const stageWords: StageWord[] = [STAGE_PUBLISHED]
  for (const word of options.stages ?? []) if (!stageWords.includes(word)) stageWords.push(word)
  if (opensHere && !stageWords.includes(STAGE_LIVE)) stageWords.push(STAGE_LIVE)
  const stages: Partial<Record<StageWord, 'listed' | 'unchanged' | 'refused'>> = {}
  const stageRoots: Record<string, string> = {}
  const stageAtoms: string[] = []
  for (const word of stageWords) {
    const keep = word === STAGE_LIVE ? (h: string) => liveHeads.has(h) : (h: string) => indexed.has(h)
    // The author key is the one this act signs with — never a cache some
    // other gesture may or may not have primed.
    // The readers' list is carried in (claimedStageHeads): the claim the
    // index this write replaces names.
    const claim = read.ok ? listedClaimOf(read.manifest.roots, word) : undefined
    const advanced = await advanceStage(word, { add: [sealed], keep, claim }, { pubkey })
    if (!advanced.ok) { stages[word] = 'refused'; continue }
    stages[word] = advanced.changed ? 'listed' : 'unchanged'
    // The pointer names the SIGNED CLAIM, not the bare list: a stranger GETs
    // it, verifies it against sign(word) and the pinned key
    // (acceptHeadClaim), and only then follows it to the list. An unchanged
    // list whose claim this replica cannot name yields no pointer.
    if (!SIG_RE.test(advanced.claim)) continue
    stageRoots[listedRootKey(word)] = advanced.claim
    // The claim, the succession and its envelopes travel with the closure: a
    // stranger who reads the pointer must find the atoms on the same host.
    for (const sig of [advanced.claim, advanced.head, ...advanced.envelopes]) {
      if (!stageAtoms.includes(sig)) stageAtoms.push(sig)
      await hostSync.markPublic(sig, 'resource', true, false)
    }
  }

  // THE ARRIVAL PLAN, derived where the index names none (arrival-derive.ts):
  // a branch that opens as a view declaring its arrival is published with
  // it, so a reader's first view loads that and nothing else. A plan made by
  // hand stays as it is. Its record travels like the stage atoms: a pointer a
  // stranger can read must find its atom on the host.
  const planRoots: Record<string, string> = {}
  const planKey = arrivalPointer(key)
  if (!existing[planKey] && !head) {
    const arrive = await derivedArrival(segs).catch(() => null)
    if (arrive) {
      try {
        const planSig = await store.putResource(new Blob([derivedArrivalRecord(arrive)], { type: 'application/json' }), { emit: false })
        if (SIG_RE.test(planSig)) {
          await hostSync.markPublic(planSig, 'resource', true, false)
          if (!stageAtoms.includes(planSig)) stageAtoms.push(planSig)
          planRoots[planKey] = planSig
        }
      } catch { /* the plan is a courtesy to the reader, never a gate on the publish */ }
    }
  }

  // THE PICTURES (pools-across-hosts.md, "What a host adds"): every pictured
  // tile in this branch is offered under its name — `pictures:<sign(name)>`
  // naming the tile's own layer, which is already in the closure on the host.
  // This write is the only place one is made, so a picture is public only
  // because its tile was published. An entry another publish made stays: a
  // name already offered for a layer is replaced only when THIS branch's
  // previous head offered it (descendant names repeat across branches, and
  // the walk reaches every descendant), so `explore hosting` keeps naming
  // the /hosting tile after /knowledge/hyperdex publishes its own `hosting`.
  // An entry stays only when the previous head's walk was WHOLE: a walk the
  // budget cut short proves nothing about whose an entry is, and keeping one
  // this branch made would keep it stale for good (the next head's walk names
  // the new layer, never the old one), so an undecided entry is replaced —
  // unless the index itself proves it another's: a layer some other entry of
  // the index names (another branch's head) is never this branch's to take.
  const pictureRoots: Record<string, string> = {}
  const pictures = await branchPictureRoots(sealed)
  const taken = Object.entries(pictures.roots).filter(([k, sig]) => existing[k] !== undefined && existing[k] !== sig)
  const previousHead = String(existing[key] ?? '').toLowerCase()
  const before: BranchPictures = taken.length && SIG_RE.test(previousHead) && previousHead !== sealed
    ? await branchPictureRoots(previousHead)
    : { roots: {}, unread: [] }
  const ownBefore = before.roots
  const undecided = before.unread.length > 0
  for (const [pictureKey, layerSig] of Object.entries(pictures.roots)) {
    if (existing[pictureKey] === layerSig) continue
    const held = existing[pictureKey]
    if (held !== undefined && held !== previousHead && ownBefore[pictureKey] !== held) {
      const another = Object.entries(existing).some(([k, v]) => k !== key && k !== pictureKey && String(v ?? '').toLowerCase() === String(held).toLowerCase())
      if (!undecided || another) continue
    }
    pictureRoots[pictureKey] = layerSig
  }

  const roots = { ...nextRoots, ...stageRoots, ...planRoots, ...pictureRoots }
  const put = await putHiveManifest(indexHost, roots, doors,
    read.ok ? read.manifest.createdAt : 0, read.ok ? read.manifest.signedContent : undefined)
  if (!put.ok) return { ok: false, failure: 'index-failed', reason: put.reason, sealed }

  // 7. The stable bearer link: segments + pubkey + hosts (+ the sealed head
  //    as a cold-index fallback hint). The hosts are the nodes this publish
  //    put its bytes on — nothing is advertised that did not take them.
  report({ phase: 'linking' })
  const hosts = [...answering]
  const bundle: HiveLinkBundle = {
    kind: HIVE_LINK_KIND,
    v: HIVE_LINK_VERSION,
    segments: [...segs],
    pubkey,
    hosts,
    rootSig: sealed,
    createdAt: Date.now(),
  }
  let bundleSig: string
  try { bundleSig = await store.putResource(encodeHiveLinkBundle(bundle)) }
  catch { return { ok: false, failure: 'bundle-failed', sealed } }
  await hostSync.markPublic(bundleSig, 'resource', true, false)
  const linkReceipted = (await hostSync.ensureReceipt?.(bundleSig, BUNDLE_RECEIPT_MS)) === true
  // The stage atoms share the link's budget, side by side: a pointer a
  // stranger can read must find its atom on the host.
  const stagesReceipted = (await Promise.all(
    stageAtoms.map(async sig => (await hostSync.ensureReceipt?.(sig, BUNDLE_RECEIPT_MS)) === true),
  )).every(Boolean)

  const linkHost = normalizeHost(window.location.host) || window.location.host
  const scheme = LOOPBACK_RE.test(linkHost) ? 'http' : 'https'
  const url = `${scheme}://${linkHost}/${bundleSig}`
  // The address a person shares: the branch's primary open domain, at its
  // own address there, else the host's implicit door when it opens one ('' —
  // none to share — for a cased top name or a nested place under a closed top).
  const primary = (doors[key] ?? [])[0] || answering[0] || ''
  const address = primary
    ? creationUrl(primary, segs, key, read.ok ? read.manifest.addresses : undefined, topOpenIn(roots, doors, primary))
    : ''

  // 8. Write the ledger record BEFORE confirming. The PUT already happened —
  //    if the tab closes during confirmation the act still has to be on
  //    record, or the next publish loses the freshness baseline and the wipe
  //    guard loses its evidence.
  const record: PublishRecord = {
    v: 1,
    segments: [...segs],
    lineageKey: key,
    host: indexHost,
    pubkey,
    at: Date.now(),
    indexCreatedAt: put.createdAt,
    bundleSig,
  }
  await writePublishRecord(sealed, record)

  // 9. Confirm: the world must be able to READ what we just wrote.
  report({ phase: 'confirming' })
  // At the address handed out too: "answers at" is said only of an address
  // whose readers are handed this head.
  let addressHost = ''
  try { addressHost = address ? new URL(address).host : '' } catch { /* no address — the index host alone */ }
  const confirmed = await confirmPublished(indexHost, pubkey, key, sealed, hostSync, addressHost || readers.readAt)
  const status = confirmed && stagesReceipted ? 'confirmed' : 'unconfirmed'

  // 10. The running list of results (publish-results.ts): what is open now,
  //     for the domain-link rule and anyone else who asks. Never blocks the
  //     act it records.
  void recordPublishResult({
    op: 'publish', at: Date.now(), segments: [...segs], lineageKey: key, host: indexHost, address, sealed, status,
    ...(primary ? { zone: primary, own: !!ownLabelOn(read.ok ? read.manifest.addresses : undefined, primary, key) } : {}),
  })

  return {
    ok: true,
    // A pointer a stranger can read must find its atoms: an unreceipted
    // stage list makes the publish `unconfirmed`, like an unnamed head.
    status,
    sealed,
    pubkey,
    host: indexHost,
    lineageKey: key,
    bundleSig,
    url,
    address,
    linkReceipted,
    missingFromIndex,
    stages,
    stagesReceipted,
    // Said, never dropped: a branch whose walk could not read a layer or its
    // properties here or from its hosts may wear a picture no reader finds.
    ...(pictures.unread.length ? { pictureGap: { branch: segs.join('/'), unread: pictures.unread } } : {}),
  }
}

/** Re-read the index (no-store) until it names our head, then prove the head
 *  bytes are actually served. Both halves are required: an index naming a head
 *  nobody serves is exactly the dead link the availability gate exists to
 *  prevent, and served bytes nobody is pointed at are invisible. */
export async function confirmPublished(
  host: string,
  pubkey: string,
  key: string,
  sealed: string,
  hostSync?: HostSyncLike,
  /** The address a stranger opens. When given, its readers must be handed
   *  the head as well: an index written where nobody reads it is not a
   *  publish (indexHome). An address that holds no index says nothing. */
  readAt?: string,
): Promise<boolean> {
  const sync = hostSync ?? get<HostSyncLike>(HOST_SYNC_KEY)
  const deadline = Date.now() + CONFIRM_DEADLINE_MS
  const names = (read: Awaited<ReturnType<typeof fetchHiveIndex>>): boolean => read.ok && read.manifest.roots[key] === sealed
  for (;;) {
    // Fresh: a miss remembered before this publish must not hide the index it just wrote.
    const read = await fetchHiveIndex(host, pubkey, undefined, { fresh: true })
    const seen = readAt && readAt !== host ? await fetchHiveIndex(readAt, pubkey, undefined, { fresh: true }) : null
    if (names(read) && (!seen?.ok || names(seen))) {
      // The index is caught up. Now the bytes.
      const served = await sync?.probeServed?.(host, sealed)
      // `unknown` (CORS, 5xx, breaker) is not a failure to confirm the index —
      // but it is not proof of service either, so it does not read confirmed.
      return served === 'served'
    }
    if (Date.now() >= deadline) return false
    await new Promise(r => setTimeout(r, CONFIRM_POLL_MS))
  }
}

/** Remove a branch from the published index. The counterpart to publishing,
 *  and the thing `setBranchPublic(..., false)` never did — un-marking a branch
 *  locally left its index entry standing, so the world kept being handed a
 *  head the participant thought they had withdrawn.
 *
 *  THE HONEST LIMIT, which callers MUST put in front of the participant: this
 *  is not deletion. The closure stays hosted (content-addressed bytes are
 *  never removed), and any link already shared carries `rootSig` as a cold
 *  fallback, so an old link keeps resolving. Removing the index entry stops
 *  the branch being ADVERTISED and stops it tracking future changes; it does
 *  not un-share what was shared. `left` names the domains a turn-off just took
 *  off the branch's host marks: each is withdrawn through its own host too
 *  (editLeftDoors), and `unreached` names any that did not answer. */
async function unpublishBranchNow(
  segments: readonly string[],
  left?: readonly string[],
): Promise<{ ok: true; removed: boolean; unreached?: string[] } | { ok: false; failure: PublishFailure; reason?: string }> {
  const signer = get<SignerLike>(NOSTR_SIGNER_KEY)
  if (!signer?.getPublicKeyHex) return { ok: false, failure: 'services' }
  const segs = segments.map(s => String(s ?? '').trim()).filter(Boolean)
  if (segs.length === 0) return { ok: false, failure: 'no-branch' }

  const pubkey = await publisherKeyHex()
  if (!SIG_RE.test(pubkey)) return { ok: false, failure: 'no-signer' }

  const key = lineageKey(segs)
  // Withdraw through the first of the branch's nodes that answers — the same
  // set publishing uses, against the same shared index — or, failing those,
  // through a domain it is leaving.
  const nodes = indexDoors(await nodesFor(segs, get<HostSyncLike>(HOST_SYNC_KEY)), left)
  if (nodes.length === 0) return { ok: false, failure: 'no-host', reason: 'no node named' }
  const { host: indexHost, read } = await resolveIndexDoor(nodes, pubkey, fetchHiveIndex, await readersOf(segs, nodes, pubkey))
  // The same guard as publishing, for the same reason: a rewrite we cannot
  // base on a verified read is a rewrite that drops everything we cannot see.
  // An index that does not name the key (withdrawn elsewhere, or never
  // written) still answers the participant: it is not published, and the
  // running list says so too, or its name keeps linking.
  // The domains it leaves are asked either way: a host of their own may still
  // hold it when this one never did.
  const alsoLeft = async (removed: boolean): Promise<{ ok: true; removed: boolean; unreached?: string[] }> => {
    const unreached = await editLeftDoors(left, indexHost, pubkey, withdrawKey(key))
    return unreached.length ? { ok: true, removed, unreached } : { ok: true, removed }
  }
  const already = (): Promise<{ ok: true; removed: boolean; unreached?: string[] }> => {
    void recordPublishResult({ op: 'unpublish', at: Date.now(), segments: [...segs], lineageKey: key, host: indexHost })
    return alsoLeft(false)
  }
  if (!read.ok) {
    if (read.reason === 'http' && read.status === 404) return already()
    return { ok: false, failure: 'index-unsafe', reason: read.reason }
  }
  if (!(key in read.manifest.roots)) return already()
  const roots = { ...read.manifest.roots }
  const head = String(roots[key] ?? '').toLowerCase()
  delete roots[key]
  // Its pictures go with it: an entry naming one of this branch's layers is
  // withdrawn in the same write, so no picture stays public after its tile.
  for (const [pictureKey, layerSig] of Object.entries((await branchPictureRoots(head)).roots)) {
    if (roots[pictureKey] === layerSig) delete roots[pictureKey]
  }
  const doors = { ...(read.manifest.doors ?? {}) }
  delete doors[key]
  // Its own addresses go with it: a host never names a creation the index
  // no longer publishes (putHiveManifest prunes the same way, for every writer).
  const content: Record<string, unknown> | undefined = read.manifest.signedContent
    ? { ...read.manifest.signedContent }
    : undefined
  if (content && read.manifest.addresses) {
    content['addresses'] = Object.fromEntries(Object.entries(read.manifest.addresses).filter(([, k]) => k !== key))
  }
  // The withdrawn head leaves every stage list — an unlink, never a forget:
  // the prior lists are one `prev` back and the bytes stay by signature. The
  // new pointers ride this same write (deployment-stages.md R4). A head another
  // still-published key shares stays listed: the lists are reconciled against
  // the index as it will be after this write.
  const hostSync = get<HostSyncLike>(HOST_SYNC_KEY)
  hostSync?.addPublishNodes?.(nodes)
  const indexed = indexedHeads(roots)
  const liveHeads = liveHeadsOf(roots, doors)
  Object.assign(roots, await withdrawFromStages(
    [STAGE_PUBLISHED, STAGE_SHARED, STAGE_LIVE],
    indexed.has(head) ? [] : [head],
    hostSync,
    pubkey,
    word => (word === STAGE_LIVE ? h => liveHeads.has(h) : h => indexed.has(h)),
    roots,
  ))

  const put = await putHiveManifest(indexHost, roots, doors,
    read.manifest.createdAt, content)
  if (!put.ok) return { ok: false, failure: 'index-failed', reason: put.reason }

  // Local mark follows the index, so the two cannot disagree afterwards.
  const parentLocation = '/' + segs.slice(0, -1).join('/')
  const name = segs[segs.length - 1] ?? ''
  if (isBranchPublic(parentLocation, name)) setBranchPublic(parentLocation, name, false)
  void recordPublishResult({ op: 'unpublish', at: Date.now(), segments: [...segs], lineageKey: key, host: indexHost, sealed: head })
  return alsoLeft(true)
}

/** Withdraw `heads` from each stage list; the changed pointers, keyed
 *  `listed:<word>`, for the caller's index write. A list that never named a
 *  head is untouched and yields no pointer. Refusals (no identity, no
 *  signature) yield nothing — the withdrawal of the index key stands alone. */
async function withdrawFromStages(
  words: readonly StageWord[],
  heads: readonly string[],
  hostSync: HostSyncLike | undefined,
  pubkey: string,
  keepFor: (word: StageWord) => (head: string) => boolean = () => () => true,
  /** The index's roots: its `listed:<word>` claims (`stage:<word>` in an older index) are the readers' lists. */
  claims: Record<string, string> = {},
): Promise<Record<string, string>> {
  const pointers: Record<string, string> = {}
  const gone = heads.filter(h => SIG_RE.test(h))
  for (const word of words) {
    const next = await withdrawStage(word, gone, { pubkey }, keepFor(word), listedClaimOf(claims, word))
    if (!next.ok || !next.changed || !SIG_RE.test(next.claim)) continue
    pointers[listedRootKey(word)] = next.claim
    for (const sig of [next.claim, next.head, ...next.envelopes]) await hostSync?.markPublic?.(sig, 'resource', true, false)
  }
  return pointers
}

/** One index edit, made on whichever index it is handed; null = that index
 *  already says it. */
type IndexEdit = (manifest: HiveManifest) =>
  { roots: Record<string, string>; doors: Record<string, string[]>; content?: Record<string, unknown> } | null

/** THE DOMAINS A TURN-OFF LEAVES. Their switch moved off the branch's host
 *  marks before the write, so `nodesFor` no longer names them, and the edit
 *  went through the hosts of the domains still on. A domain served by a host
 *  of its own would go on serving the old index — the branch still open there.
 *  So each one that answers gets the same edit made on ITS index, read and
 *  verified first like every rewrite (a host that answers with anything but a
 *  verified index or a 404 is not written, and is named back). Where every
 *  domain shares one index (one worker), that read already shows the edit and
 *  nothing more is written. Stage pointers on such a host are left as they
 *  are; its next publish reconciles them. Answers the doors it could not reach. */
async function editLeftDoors(left: readonly string[] | undefined, written: string, pubkey: string, edit: IndexEdit): Promise<string[]> {
  const done = foldContentLabel(written)
  // A site under the host just written is served from that host's store —
  // the edit is already there, and the site itself refuses writes.
  const doors = writeDoorsOf([done, ...(left ?? []).map(z => zoneDoor(normalizeHost(z))).filter(Boolean)])
    .filter(door => isPublishNode(door) && foldContentLabel(door) !== done)
  const unreached: string[] = []
  for (const door of doors) {
    const read = await fetchHiveIndex(door, pubkey)
    if (!read.ok) {
      if (!(read.reason === 'http' && read.status === 404)) unreached.push(door)
      continue
    }
    const next = edit(read.manifest)
    if (!next) continue
    const put = await putHiveManifest(door, next.roots, next.doors, read.manifest.createdAt,
      next.content ?? read.manifest.signedContent)
    if (!put.ok) unreached.push(door)
  }
  return unreached
}

/** The withdrawal of `key`, on any index: its root, doors and own addresses. */
const withdrawKey = (key: string): IndexEdit => (manifest) => {
  if (!(key in manifest.roots)) return null
  const roots = { ...manifest.roots }
  delete roots[key]
  const doors = { ...(manifest.doors ?? {}) }
  delete doors[key]
  const content = manifest.signedContent ? { ...manifest.signedContent } : undefined
  if (content && manifest.addresses) {
    content['addresses'] = Object.fromEntries(Object.entries(manifest.addresses).filter(([, k]) => k !== key))
  }
  return { roots, doors, content }
}

/** Set `key`'s doors to `wanted`, on any index that publishes it. */
const doorsOf = (key: string, wanted: readonly string[]): IndexEdit => (manifest) => {
  if (!(key in manifest.roots)) return null
  const current = manifest.doors?.[key]
  if (current && current.length === wanted.length && wanted.every(z => current.includes(z))) return null
  return { roots: manifest.roots, doors: { ...(manifest.doors ?? {}), [key]: [...wanted] } }
}


/** Say which domains an ALREADY-PUBLISHED branch opens on — the per-domain
 *  switch. One signed index rewrite, no seal and no upload: the bytes are
 *  already hosted, so turning a domain on or off is as fast as the index
 *  write. An empty set is a withdrawal (unpublishBranch). A branch not in the
 *  index yet has nothing to open — the caller publishes it instead. `left`
 *  names the domains this change turns off; each gets the edit through its
 *  own host as well (editLeftDoors), and `unreached` names any that did not
 *  answer. */
async function setBranchDoorsNow(
  segments: readonly string[],
  zones: readonly string[],
  left?: readonly string[],
): Promise<{ ok: true; removed?: boolean; unreached?: string[] } | { ok: false; failure: PublishFailure; reason?: string }> {
  const signer = get<SignerLike>(NOSTR_SIGNER_KEY)
  if (!signer?.getPublicKeyHex) return { ok: false, failure: 'services' }
  const segs = segments.map(s => String(s ?? '').trim()).filter(Boolean)
  if (segs.length === 0) return { ok: false, failure: 'no-branch' }
  const wanted = [...new Set(zones.map(z => normalizeHost(z)).filter(Boolean))]
  if (wanted.length === 0) {
    const out = await unpublishBranchNow(segs, left)
    return out.ok ? { ok: true, removed: out.removed, ...(out.unreached ? { unreached: out.unreached } : {}) } : out
  }

  const pubkey = await publisherKeyHex()
  if (!SIG_RE.test(pubkey)) return { ok: false, failure: 'no-signer' }
  const key = lineageKey(segs)
  const nodes = indexDoors(await nodesFor(segs, get<HostSyncLike>(HOST_SYNC_KEY)), left)
  if (nodes.length === 0) return { ok: false, failure: 'no-host', reason: 'no node named' }
  const { host: indexHost, read } = await resolveIndexDoor(nodes, pubkey, fetchHiveIndex, await readersOf(segs, nodes, pubkey))
  if (!read.ok) return { ok: false, failure: 'index-unsafe', reason: read.reason }
  if (!(key in read.manifest.roots)) return { ok: false, failure: 'no-branch', reason: 'not published yet' }

  const doors = { ...(read.manifest.doors ?? {}), [key]: wanted }
  // Opening a door is entering `live` (deployment-stages.md §2): the head the
  // index names joins the author's live list, its pointer in this same write.
  const roots = { ...read.manifest.roots }
  const head = String(roots[key] ?? '').toLowerCase()
  const hostSync = get<HostSyncLike>(HOST_SYNC_KEY)
  hostSync?.addPublishNodes?.(nodes)
  const liveHeads = liveHeadsOf(roots, doors)
  const live = await advanceStage(STAGE_LIVE, { add: [head], keep: h => liveHeads.has(h), claim: listedClaimOf(roots, STAGE_LIVE) }, { pubkey })
  if (live.ok && live.changed && SIG_RE.test(live.claim)) {
    roots[listedRootKey(STAGE_LIVE)] = live.claim
    for (const sig of [live.claim, live.head, ...live.envelopes]) await hostSync?.markPublic?.(sig, 'resource', true, false)
  }
  const put = await putHiveManifest(indexHost, roots, doors,
    read.manifest.createdAt, read.manifest.signedContent)
  if (!put.ok) return { ok: false, failure: 'index-failed', reason: put.reason }
  // Where it opens changed, so the running list learns its new door.
  recordMovedDoor(segs, key, indexHost, wanted[0] ?? '', read.manifest.addresses, head)
  const unreached = await editLeftDoors(left, indexHost, pubkey, doorsOf(key, wanted))
  return unreached.length ? { ok: true, unreached } : { ok: true }
}

/** The sealed head of a branch, as a publish would name it, with nothing marked public, staged or uploaded: what a
 *  private copy is made from (private-keep.ts). It lives here because this file already rides the recursive seal; it
 *  leaves with publish when the flat head map lands (doctrine.spec.ts, the sealSubtree ratchet). */
export async function sealedHeadOf(segments: readonly string[]): Promise<string | null> {
  const segs = segments.map(s => String(s ?? '').trim()).filter(Boolean)
  const history = get<HistoryLike>(HISTORY_KEY)
  if (segs.length === 0 || !history?.sealSubtree) return null
  const sealed = await history.sealSubtree(segs).catch(() => null)
  return sealed && SIG_RE.test(sealed) ? sealed : null
}

/** A creation whose doors or own address changed without a publish: one
 *  more result, so the list's last word on it is where it opens now. */
function recordMovedDoor(
  segs: readonly string[],
  key: string,
  indexHost: string,
  primary: string,
  addresses: Record<string, string> | undefined,
  head: string,
): void {
  if (!primary) return
  void recordPublishResult({
    op: 'publish', at: Date.now(), segments: [...segs], lineageKey: key, host: indexHost,
    address: creationUrl(primary, segs, key, addresses), zone: primary, own: !!ownLabelOn(addresses, primary, key),
    ...(SIG_RE.test(head) ? { sealed: head } : {}),
  })
}

/** Why an own address could not be set. */
export type OwnAddressFailure = PublishFailure | 'not-a-label' | 'reserved' | 'not-published' | 'taken'

/** GIVE A CREATION ITS OWN ADDRESS on one zone — `https://<label>.<zone>` —
 *  or, with `label` null, take it away so the creation lives at its root path
 *  again (`https://<zone>/<path>`, the default). One signed index rewrite in
 *  the same shape every publish makes: the `addresses` map rides beside the
 *  roots and doors, and every other field is carried through. A label that is
 *  not a DNS label, or is reserved (`content`, `try-*`), is refused before
 *  anything is signed. A branch the index does not name has nothing to
 *  address yet — the caller publishes it first.
 *
 *  One address names one tree. When another tree already answers at the
 *  address, this refuses with `taken` (the holder's lineage key is the
 *  `reason`) unless `replace` says the participant chose this tree over it. */
async function setBranchAddressNow(
  segments: readonly string[],
  zone: string,
  label: string | null,
  options: { replace?: boolean } = {},
): Promise<{ ok: true; host: string } | { ok: false; failure: OwnAddressFailure; reason?: string }> {
  const signer = get<SignerLike>(NOSTR_SIGNER_KEY)
  if (!signer?.getPublicKeyHex) return { ok: false, failure: 'services' }
  const segs = segments.map(s => String(s ?? '').trim()).filter(Boolean)
  if (segs.length === 0) return { ok: false, failure: 'no-branch' }
  const z = foldContentLabel(zone)
  if (!z || LOOPBACK_RE.test(z)) return { ok: false, failure: 'no-host', reason: 'not a zone' }
  if (label !== null) {
    const refusal = ownAddressRefusal(label)
    if (refusal) return { ok: false, failure: refusal }
  }

  const pubkey = await publisherKeyHex()
  if (!SIG_RE.test(pubkey)) return { ok: false, failure: 'no-signer' }
  const key = lineageKey(segs)
  const nodes = await nodesFor(segs, get<HostSyncLike>(HOST_SYNC_KEY))
  if (nodes.length === 0) return { ok: false, failure: 'no-host', reason: 'no node named' }
  const { host: indexHost, read } = await resolveIndexDoor(nodes, pubkey, fetchHiveIndex, await readersOf(segs, nodes, pubkey))
  if (!read.ok) return { ok: false, failure: 'index-unsafe', reason: read.reason }
  if (!(key in read.manifest.roots)) return { ok: false, failure: 'not-published' }

  if (label !== null && !options.replace) {
    const holder = addressHolder(read.manifest.addresses, z, label)
    if (holder && holder !== key) return { ok: false, failure: 'taken', reason: holder }
  }
  const addresses = withOwnAddress(read.manifest.addresses, z, key, label)
  const put = await putHiveManifest(indexHost, read.manifest.roots, read.manifest.doors ?? {},
    read.manifest.createdAt, { ...read.manifest.signedContent, addresses })
  if (!put.ok) return { ok: false, failure: 'index-failed', reason: put.reason }
  recordMovedDoor(segs, key, indexHost, (read.manifest.doors?.[key] ?? [])[0] || z, addresses,
    String(read.manifest.roots[key] ?? '').toLowerCase())
  return { ok: true, host: label ? ownAddressHost(label, z) || `${label}.${z}` : z }
}

/** Why an address's entrance could not be changed — each its own word for the
 *  participant (`publish.entrance.failure.<code>`); `reason` is for logs.
 *  `root` = the host is a domain's root, whose front door runs no powers;
 *  `no-address` = the index binds no creation to the host, so nothing runs
 *  there; `powers-unasked` = the write would leave powers on without a Turn
 *  on. */
export type ZoneEntranceFailure =
  | 'services' | 'no-host' | 'no-signer' | 'index-unsafe' | 'index-failed'
  | 'not-available' | 'scent-failed' | 'root' | 'no-address' | 'no-page' | 'too-many' | 'powers-unasked'

/** WHAT THE PARTICIPANT ASKED — never a whole entry. The intent is applied to
 *  the entrance as the index holds it at the moment of writing, so no cached
 *  copy can raise or drop powers it did not mean to touch. */
export type ZoneEntranceIntent =
  /** Run `page` (previewed) with all three powers; follow `from` for updates. */
  | { kind: 'on'; page: string; from?: ZoneEntranceFrom }
  /** Keep serving the page, with no powers. */
  | { kind: 'off' }
  /** Forget the entrance (the host keeps the last page it served sealed). */
  | { kind: 'forget' }

export type ZoneEntranceResult =
  | { ok: true; host: string; entrance: ZoneEntrance | null; reason?: 'unchanged'; assessed?: string }
  | { ok: false; failure: ZoneEntranceFailure; reason?: string }

/** The participant's own review scent for a card page they turned on: the
 *  module-assessment shape (assistant/module-review.ts) with the card door
 *  as its sandbox, so the community reads it beside any other assessment. */
export const CARD_DOOR_SANDBOX = 'card-door'

/** The entrance an intent leaves, from what the index holds now. Pure; the
 *  shape only — whether the host is bound is the index's own question. */
export function applyEntranceIntent(before: ZoneEntrance | null, intent: ZoneEntranceIntent): ZoneEntrance | null {
  switch (intent.kind) {
    case 'on': {
      const from = intent.from ?? before?.from
      return readEntrance({ page: intent.page, powers: [...ENTRANCE_POWERS], ...(from ? { from } : {}) })
    }
    case 'off': return before ? readEntrance({ ...before, powers: [] }) : null
    case 'forget': return null
  }
}

/** Where setEntrance reads and signs. */
export interface SetEntranceOptions {
  /** The doors the caller read this index through (the Publish panel passes
   *  its row's door) — zone roots the participant writes to, asked before the
   *  standing targets. */
  doors?: readonly string[]
}

/** Walk the doors for the VERIFIED index. Unlike resolveIndexDoor, an honest
 *  404 at one door is not the answer while a later door holds the index: a
 *  domain's apex may be another host altogether (jwize.com's is the home
 *  relay, which keeps no copy of this index), and reading "no index" there
 *  would refuse a Turn on and report a Turn off that signed nothing.
 *  `nothing` only when EVERY door answered 404. */
async function verifiedIndexDoor(
  doors: readonly string[],
  pubkey: string,
): Promise<{ host: string; read: Awaited<ReturnType<typeof fetchHiveIndex>>; nothing: boolean }> {
  const { winner, results } = await firstBounded(
    doors, HOST_CONCURRENCY, (host, signal) => fetchHiveIndex(host, pubkey, signal), read => read.ok,
    { hostOf: host => host },
  )
  if (winner) return { host: winner.item, read: winner.result, nothing: false }
  let failed: { host: string; read: Awaited<ReturnType<typeof fetchHiveIndex>> } | null = null
  let missing: { host: string; read: Awaited<ReturnType<typeof fetchHiveIndex>> } | null = null
  for (const [at, host] of doors.entries()) {
    const read = results[at]
    if (!read || read.ok) continue
    if (read.reason === 'http' && read.status === 404) missing ??= { host, read }
    else failed ??= { host, read }
  }
  if (failed) return { ...failed, nothing: false }
  if (missing) return { ...missing, nothing: true }
  return { host: '', read: { ok: false, reason: 'unreachable' } as Awaited<ReturnType<typeof fetchHiveIndex>>, nothing: false }
}

/** THE PARTICIPANT TURNS AN ADDRESS'S POWERS ON, OR OFF — the one writer of
 *  the signed `entrances[host]` (documentation/using-a-creation.md, "Powers
 *  are off by default, and the participant turns them on"). The Hyperdex app
 *  runs at its own address (`business-card.<zone>`), never at a domain's
 *  root: the root is a plain front door. Never remote: the bridge has no
 *  intent for it, because a review is not a single tap.
 *
 *  It reads the index through the participant's own write doors — the doors
 *  the caller read it through, then the standing targets; never the domain
 *  the address merely sits under, which may be a different host that keeps
 *  no copy of this index — applies the INTENT to the entrance it holds now,
 *  and signs at the door that held it — one read-modify-write:
 *  - `on` sets the page and all three powers, and in the SAME signed write
 *    records the participant's own review scent for the page as
 *    `roots['assess:<page>']`. Only `on` needs the host bound to a creation
 *    (`boundLineage`), never a domain's root, and the page held on the host.
 *  - `off` keeps the page and sets no powers: the host keeps serving it, so
 *    cards visitors already kept stay unreadable to any other code there.
 *  - `forget` removes the entry; the panel asks first.
 *
 *  HARD GUARD: no write leaves powers on unless the intent is `on`, or the
 *  entrance already ran that same page with its powers on.
 *
 *  Refuses, before anything is signed, an index it cannot read (the wipe
 *  guard) — and an index no door holds: Off and Forget then have nothing they
 *  could truthfully report as done. */
async function setEntranceNow(
  host: string,
  intent: ZoneEntranceIntent,
  options: SetEntranceOptions = {},
): Promise<ZoneEntranceResult> {
  const signer = get<SignerLike>(NOSTR_SIGNER_KEY)
  const hostSync = get<HostSyncLike>(HOST_SYNC_KEY)
  if (!signer?.getPublicKeyHex) return { ok: false, failure: 'services' }
  const h = entranceHost(String(host ?? '').toLowerCase())
  if (!h) return { ok: false, failure: 'no-host', reason: 'not an address' }
  if (intent.kind === 'on' && !SIG_RE.test(String(intent.page ?? '').toLowerCase())) return { ok: false, failure: 'no-page' }

  const pubkey = await publisherKeyHex()
  if (!SIG_RE.test(pubkey)) return { ok: false, failure: 'no-signer' }
  // THE PARTICIPANT'S OWN WRITE DOORS carry the read and the write: the doors
  // the caller read the index through, then the standing targets — the same
  // shared index every one of them fronts.
  const standing = await nodesFor([], hostSync)
  const nodes = [...new Set([...(options.doors ?? []).map(zoneDoor), ...standing].filter(Boolean))]
  if (nodes.length === 0) return { ok: false, failure: 'index-unsafe', reason: 'no door to read the index through' }
  hostSync?.addPublishNodes?.(nodes)
  const found = await verifiedIndexDoor(nodes, pubkey)
  if (!found.read.ok) {
    // Nothing anywhere binds the host, so there is nothing to turn on; and an
    // Off or a Forget that found no index must never report success.
    if (intent.kind === 'on' && found.nothing) return { ok: false, failure: 'no-address', reason: 'no index at any door' }
    return { ok: false, failure: 'index-unsafe', reason: found.nothing ? 'no index at any door' : found.read.reason }
  }
  const indexHost = found.host
  const manifest = found.read.manifest
  const held = manifest.entrances ?? {}
  const before = held[h] ?? null

  // A DOMAIN'S ROOT IS A PLAIN FRONT DOOR on every device: nothing may run
  // with powers there — a write door, a domain any creation's doors name, or
  // a bare two-label domain. And a creation must live at the address for a
  // page to run there. Turning powers off and forgetting are always allowed:
  // an entrance whose address went away must still be possible to switch off.
  if (intent.kind === 'on') {
    const roots = new Set([...nodes, ...Object.values(manifest.doors ?? {}).flat().map(z => zoneDoor(z))])
    if (roots.has(h) || h.split('.').length === 2) return { ok: false, failure: 'root' }
    if (!boundLineage(manifest, h)) return { ok: false, failure: 'no-address' }
  }

  const next = applyEntranceIntent(before, intent.kind === 'on' ? { ...intent, page: intent.page.toLowerCase() } : intent)
  if (isPoweredEntrance(next) && intent.kind !== 'on' && !(isPoweredEntrance(before) && before?.page === next?.page)) {
    return { ok: false, failure: 'powers-unasked' }
  }
  const same = (a: ZoneEntrance | null, b: ZoneEntrance | null): boolean => {
    // What was followed is recorded at turn-on, never asked for: compare who.
    const strip = (e: ZoneEntrance | null) => e?.from ? { ...e, from: { pubkey: e.from.pubkey, lineage: e.from.lineage } } : e
    return JSON.stringify(strip(a)) === JSON.stringify(strip(b))
  }
  if (same(before, next)) return { ok: true, host: h, entrance: before, reason: 'unchanged' }
  if (next && !before && Object.keys(held).length >= ENTRANCES_MAX) {
    return { ok: false, failure: 'too-many', reason: `a host keeps at most ${ENTRANCES_MAX} entrances` }
  }

  // THE PAGE MUST BE HELD before powers run it — asked only when this write
  // turns a page's powers on. Off and Forget never wait on a receipt.
  const page = next?.page ?? ''
  const raising = !!next && isPoweredEntrance(next) && (page !== before?.page || !isPoweredEntrance(before))
  if (raising) {
    const ok = hostSync?.isClosureAvailableOn
      ? (await hostSync.isClosureAvailableOn(page, 'resource', false, [indexHost])) === true
      : (await hostSync?.isClosureAvailable?.(page, 'resource', false)) === true
    if (!ok) return { ok: false, failure: 'not-available', reason: 'the page is not held on the host yet' }
  }

  // WHAT WAS FOLLOWED AT TURN-ON: the followed index's stamp and the followed
  // lineage's head. Following yourself, the stamp is that of this very write
  // and the head is the one your index names now; another publisher's are
  // taken from the notice that offered the page, or read from their index.
  let createdAt: number | undefined
  if (intent.kind === 'on' && next?.from) {
    const replaces = manifest.createdAt ?? 0
    const { pubkey: followedKey, lineage } = next.from
    let at: number
    let head = ''
    if (followedKey === pubkey) {
      at = Math.max(Math.floor(Date.now() / 1000), replaces + 1)
      createdAt = at
      head = String(manifest.roots[lineage] ?? '')
    } else if (Number.isSafeInteger(intent.from?.at) && SIG_RE.test(String(intent.from?.head ?? ''))) {
      at = intent.from!.at!
      head = intent.from!.head!
    } else {
      const followed = await fetchHiveManifestFromAny([indexHost, ...nodes], followedKey).catch(() => null)
      at = followed?.createdAt || Math.floor(Date.now() / 1000)
      head = String(followed?.roots[lineage] ?? '')
    }
    head = head.toLowerCase()
    next.from = { pubkey: followedKey, lineage, at, ...(SIG_RE.test(head) ? { head } : {}) }
  }

  const roots = { ...manifest.roots }
  let assessed: string | undefined
  const scentKey = `assess:${page}`
  if (raising && !roots[scentKey]) {
    const scent = await cardDoorScent(page, h, indexHost, hostSync)
    if ('error' in scent) return { ok: false, failure: 'scent-failed', reason: scent.error }
    roots[scentKey] = scent.sig
    assessed = scent.sig
  }

  const entrances: Record<string, ZoneEntrance> = { ...held }
  if (next) entrances[h] = next
  else delete entrances[h]
  const put = await putHiveManifest(indexHost, roots, manifest.doors ?? {},
    manifest.createdAt ?? 0, { ...(manifest.signedContent ?? {}), entrances },
    { setsEntrances: true, ...(createdAt ? { createdAt } : {}) })
  if (!put.ok) return { ok: false, failure: 'index-failed', reason: put.reason }
  // What the write signed, after its own normalisation: an entry on a host
  // the index no longer binds is dropped there, never kept here.
  const written = next ? readEntrances({ [h]: next }, manifest)[h] ?? null : null
  return { ok: true, host: h, entrance: written, ...(assessed ? { assessed } : {}) }
}

/** Mint and publish the participant's review scent for page `page`: a note
 *  (wrapped in its relation envelope, as module-review's putHop does) and the
 *  assessment record, sent to the host now and read back by hash. The index
 *  pointer `assess:<page>` is the caller's, in its own signed write. */
async function cardDoorScent(
  page: string, address: string, host: string, hostSync: HostSyncLike | undefined,
): Promise<{ sig: string } | { error: string }> {
  const store = get<StoreLike>(STORE_KEY)
  if (!store?.putResource || !hostSync?.publishAtoms) return { error: 'the review scent cannot be published from here' }
  const held = new Map<string, Uint8Array>()
  const put = async (text: string, type: string): Promise<string> => {
    const bytes = new TextEncoder().encode(text)
    const sig = await store.putResource(new Blob([bytes], { type }), { emit: false })
    held.set(sig, bytes)
    return sig
  }
  try {
    const noteText = await put(`Previewed and turned on for ${address}.`, 'text/plain; charset=utf-8')
    const note = await put(JSON.stringify(mintMetaEnvelope({ resource: noteText, relation: 'note' })), 'application/json')
    const record: ModuleAssessmentRecord = {
      kind: 'module-assessment', sandbox: CARD_DOOR_SANDBOX, root: page, change: null, verdict: 'accept', note, at: Date.now(),
    }
    const sig = await put(JSON.stringify(record), 'application/json')
    const sent = await hostSync.publishAtoms(host, [noteText, note, sig], async s => held.get(s) ?? null)
    return sent.ok ? { sig } : { error: sent.error }
  } catch { return { error: 'the review scent could not be written' } }
}

// ── SECURE DELETE — remove a switched-off place from my hosts ──────────────
//
// (documentation/remove-from-my-hosts.md.) Everyday visibility is the domain
// switch; this is the rare, deliberate act after it: the place is already off
// everywhere, and now the hosts should stop HOLDING what only it used.
//
//   candidates = every sig reachable from every version this place published
//   keep       = every sig reachable from every head the signed index still
//                names — and if any open head cannot be walked completely,
//                NOTHING is removed (an incomplete keep-set could delete
//                something an open place needs)
//   forget     = candidates − keep, sent to each host's POST /forget
//
// Each host guards again: the cloud deletes only bytes this key alone claims
// (and never an open head); a relay never forgets what its packages need.
// Deleting is the host forgetting — anyone who already holds the bytes keeps
// them, and this hive's own copy is untouched.

export type SecureDeleteFailure = 'services' | 'no-branch' | 'no-signer' | 'no-host' | 'index-unsafe' | 'still-open' | 'nothing-published' | 'keep-incomplete'

export type SecureDeleteResult =
  | { ok: true; asked: number; removed: number; kept: number; hosts: { host: string; removed: number; kept: number; error?: string }[] }
  | { ok: false; failure: SecureDeleteFailure; reason?: string }

interface ClosureWalker {
  closureSigs?: (sig: string, kind?: 'layer') => Promise<{ sigs: Set<string>; complete: boolean }>
}
interface SigningSigner extends SignerLike {
  signEvent?: (evt: { kind: number; created_at: number; tags: string[][]; content: string }) => Promise<Record<string, unknown>>
}

async function secureDeleteBranchNow(segments: readonly string[]): Promise<SecureDeleteResult> {
  const signer = get<SigningSigner>(NOSTR_SIGNER_KEY)
  const hostSync = get<HostSyncLike & ClosureWalker>(HOST_SYNC_KEY)
  if (!signer?.getPublicKeyHex || !signer.signEvent || !hostSync?.closureSigs) return { ok: false, failure: 'services' }
  const segs = segments.map(s => String(s ?? '').trim()).filter(Boolean)
  if (segs.length === 0) return { ok: false, failure: 'no-branch' }
  const pubkey = await publisherKeyHex()
  if (!SIG_RE.test(pubkey)) return { ok: false, failure: 'no-signer' }
  const key = lineageKey(segs)

  // Hide first: a place any domain still shows is not deletable.
  const nodes = await nodesFor(segs, hostSync)
  if (nodes.length === 0) return { ok: false, failure: 'no-host', reason: 'no node named' }
  const { read } = await resolveIndexDoor(nodes, pubkey, fetchHiveIndex, await readersOf(segs, nodes, pubkey))
  let roots: Record<string, string> = {}
  if (read.ok) roots = read.manifest.roots
  else if (!(read.reason === 'http' && read.status === 404)) return { ok: false, failure: 'index-unsafe', reason: read.reason }
  if (key in roots) return { ok: false, failure: 'still-open' }

  const versions = (await listPublishRecords())
    .filter(e => e.record.lineageKey === key && e.record.pubkey === pubkey)
    .map(e => e.sealed)
  if (versions.length === 0) return { ok: false, failure: 'nothing-published' }

  const keep = new Set<string>()
  for (const [rootKey, head] of Object.entries(roots)) {
    const walk = await hostSync.closureSigs(head, 'layer')
    for (const s of walk.sigs) keep.add(s)
    // An open PLACE we cannot finish walking (published from another device,
    // a cold child) stops the whole act: its bytes would look unused. A
    // system root (install:<name>, vocabulary:…) keeps what it reaches here
    // and the host guards the rest — relays keep every package closure.
    if (!walk.complete && !rootKey.includes(':')) return { ok: false, failure: 'keep-incomplete', reason: rootKey }
  }
  const forget = new Set<string>()
  for (const version of versions) {
    for (const s of (await hostSync.closureSigs(version, 'layer')).sigs) if (!keep.has(s)) forget.add(s)
  }

  const sigs = [...forget]
  const hosts: { host: string; removed: number; kept: number; error?: string }[] = []
  for (const door of nodes) {
    const bare = normalizeHost(door)
    const url = `${LOOPBACK_RE.test(bare) ? 'http' : 'https'}://${bare}/forget`
    let removed = 0, kept = 0, error: string | undefined
    for (let i = 0; i < sigs.length && !error; i += 1000) {
      const auth = await nip98Header(signer as Parameters<typeof nip98Header>[0], url, 'POST')
      if (!auth) { error = 'signing failed'; break }
      try {
        const res = await fetchWithDeadline(url, {
          method: 'POST',
          headers: { Authorization: auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ sigs: sigs.slice(i, i + 1000) }),
        })
        if (!res.ok) { error = `host said ${res.status}`; break }
        const out = await res.json() as { removed?: string[]; kept?: Record<string, string> }
        removed += out.removed?.length ?? 0
        kept += Object.keys(out.kept ?? {}).length
      } catch { error = 'host unreachable' }
    }
    hosts.push({ host: bare, removed, kept, ...(error ? { error } : {}) })
  }
  return {
    ok: true,
    asked: sigs.length,
    removed: hosts.reduce((n, h) => n + h.removed, 0),
    kept: hosts.reduce((n, h) => n + h.kept, 0),
    hosts,
  }
}

export type TurnOffFailure = PublishFailure | 'not-yours' | 'moved' | 'opens-everywhere'

export type TurnOffResult =
  | { ok: true; host: string; doors: string[]; head: string; unchanged: boolean; written: boolean
      /** The doors the verified index named before — where the row truly opened. */
      was: string[] }
  | { ok: false; failure: TurnOffFailure; reason?: string }

export interface TurnOffOptions {
  /** The key that signed the row: refused unless it is this hive's. */
  pubkey: string
  /** The head the row showed: refused when the index has moved on. */
  expectHead: string
  /** Answer what WOULD be written, and write nothing — the confirm sheet asks
   *  with the exact result in hand. */
  dryRun?: boolean
}

/** TURN A PUBLISH OFF — on one domain (`here`) or every domain — WITHOUT
 *  withdrawing it (jwize 2026-10-24: reversible; unpublishing is its own act).
 *  `roots[key]` stays and only `doors[key]` moves, so turning a domain back
 *  on (setBranchDoors) needs no new seal. It never goes through
 *  unpublishBranchNow, which deletes the root.
 *
 *  THE LINK NEVER CHOOSES A DOOR. The request comes from a link anyone can
 *  make, so its zone is only ever the domain to take OUT: the index is read
 *  and written through the participant's own write doors (the branch's marks,
 *  then the standing targets — nodesFor), at the first that holds it (the wipe
 *  guard). `here` on a key whose index names no doors (open everywhere) is
 *  refused: no list is guessed. Refuses a key this hive does not hold — asked
 *  without minting one — and a head the index has moved past. A written
 *  turn-off is recorded, and the branch's host marks drop the closed domain in
 *  their own order, so its next publish does not open it again. */
async function setHiveDoorsNow(
  zone: string,
  key: string,
  scope: TurnOffScope,
  options: TurnOffOptions,
): Promise<TurnOffResult> {
  const signer = get<SignerLike & { knownPublicKeyHex?: () => Promise<string | null> }>(NOSTR_SIGNER_KEY)
  if (!signer?.getPublicKeyHex) return { ok: false, failure: 'services' }
  const lineage = String(key ?? '').trim()
  if (!lineage || isReservedRootKey(lineage)) return { ok: false, failure: 'no-branch' }
  const door = zoneDoor(normalizeHost(zone))
  if (!door || LOOPBACK_RE.test(door)) return { ok: false, failure: 'no-host', reason: 'not a domain' }
  // The key this hive HAS; an extension is asked (it may prompt), a stored key is never minted.
  const extension = !!(globalThis as { nostr?: { getPublicKey?: unknown } }).nostr?.getPublicKey
  // The key whose index it is: the anchor this device publishes for, else its own.
  const pubkey = await publisherKeyHex({ known: !extension })
  if (!SIG_RE.test(pubkey)) return { ok: false, failure: 'no-signer' }
  if (pubkey !== String(options.pubkey ?? '').toLowerCase()) return { ok: false, failure: 'not-yours' }

  const hostSync = get<HostSyncLike>(HOST_SYNC_KEY)
  const segments = (await latestByLineageKey(pubkey)).get(lineage)?.record.segments ?? []
  const nodes = await nodesFor(segments, hostSync)
  if (nodes.length === 0) return { ok: false, failure: 'no-host', reason: 'no write door of your own' }
  const found = await verifiedIndexDoor(nodes, pubkey)
  if (!found.read.ok) {
    return { ok: false, failure: 'index-unsafe', reason: found.nothing ? 'no index at any door' : found.read.reason }
  }
  const manifest = found.read.manifest
  const head = String(manifest.roots[lineage] ?? '').toLowerCase()
  if (!SIG_RE.test(head)) return { ok: false, failure: 'no-branch', reason: 'not published' }
  if (head !== String(options.expectHead ?? '').toLowerCase()) return { ok: false, failure: 'moved', reason: head }

  const listed = manifest.doors?.[lineage]
  const next = nextDoors(listed, undefined, door, scope)
  if (!next) return { ok: false, failure: 'opens-everywhere' }
  const was = [...(listed ?? [])]
  const unchanged = !!listed && listed.length === next.length && listed.every((entry, i) => entry === next[i])
  if (unchanged || options.dryRun) return { ok: true, host: found.host, doors: next, head, unchanged, written: false, was }

  const roots = { ...manifest.roots }
  const doors = { ...(manifest.doors ?? {}), [lineage]: next }
  hostSync?.addPublishNodes?.([found.host])
  // Closed everywhere is out of `live`, still in `published`: the index names it.
  const liveHeads = liveHeadsOf(roots, doors)
  Object.assign(roots, await withdrawFromStages([STAGE_LIVE], liveHeads.has(head) ? [] : [head], hostSync, pubkey,
    () => h => liveHeads.has(h), roots))
  const put = await putHiveManifest(found.host, roots, doors, manifest.createdAt, manifest.signedContent)
  if (!put.ok) return { ok: false, failure: 'index-failed', reason: put.reason }

  if (segments.length) {
    // The running list learns where it opens now (nowhere is a withdrawal).
    if (next.length) recordMovedDoor(segments, lineage, found.host, next[0]!, manifest.addresses, head)
    else void recordPublishResult({ op: 'unpublish', at: Date.now(), segments: [...segments], lineageKey: lineage, host: found.host, sealed: head })
    // The marks drop the closed domain in their own order — never minted.
    try {
      const marks = await hostsOfBranch(segments)
      if (marks.length) await setBranchHosts(segments, marks.filter(mark => next.includes(zoneDoor(mark))))
    } catch { /* the index is the truth; the marks are this hive's memory of it */ }
  }
  return { ok: true, host: found.host, doors: next, head, unchanged: false, written: true, was }
}

// ── THE LANE (publish-lane.ts) ─────────────────────────────────────────────
//
// Every act above that publishes or re-signs the index, as the rest of the
// hive calls it: queued behind any other one from this hive, so no two ever
// run side by side — a panel press, picked apps, a strip group and a word
// alike. The bodies (`…Now`) stay unqueued for each other.

/** Publish one branch and record the act — in its turn. Never throws. A
 *  publish that has to wait says so first (`queued`). */
export function publishBranch(...args: Parameters<typeof publishBranchNow>): ReturnType<typeof publishBranchNow> {
  const onProgress = args[1]?.onProgress
  return inPublishLane(() => publishBranchNow(...args), () => onProgress?.({ phase: 'queued' })).then(result => {
    // A REPUBLISH OPTIMIZES ITSELF: a creation live in your community has its new head promoted there, behind the
    // publish and never holding it (promote.ts repromoteInCommunity). Outside the lane: the index write rebases.
    if (result.ok) void repromoteAfter(result.lineageKey, args[0], result.sealed)
    return result
  })
}

/** Re-promote a just-published branch where it is live in this key's community; a refusal is said, never thrown. */
async function repromoteAfter(lineage: string, segments: readonly string[], head: string): Promise<void> {
  try {
    const { repromoteInCommunity } = await import('./promote.js')
    for (const { zone, result } of await repromoteInCommunity(lineage, segments, head)) {
      if (!result.ok) EffectBus.emit('activity:log', { message: `${lineage} could not be optimized for ${zone}'s community: ${result.reason}` })
    }
  } catch { /* the publish already stands */ }
}

/** Withdraw a branch from the index — in its turn. */
export function unpublishBranch(...args: Parameters<typeof unpublishBranchNow>): ReturnType<typeof unpublishBranchNow> {
  return inPublishLane(() => unpublishBranchNow(...args))
}

/** Open a published branch on exactly these domains — in its turn. */
export function setBranchDoors(...args: Parameters<typeof setBranchDoorsNow>): ReturnType<typeof setBranchDoorsNow> {
  return inPublishLane(() => setBranchDoorsNow(...args))
}

/** Give a published branch its own address on a domain — in its turn. */
export function setBranchAddress(...args: Parameters<typeof setBranchAddressNow>): ReturnType<typeof setBranchAddressNow> {
  return inPublishLane(() => setBranchAddressNow(...args))
}

/** Change an address's entrance — in its turn. */
export function setEntrance(...args: Parameters<typeof setEntranceNow>): ReturnType<typeof setEntranceNow> {
  return inPublishLane(() => setEntranceNow(...args))
}

/** Withdraw a branch and forget its bytes from its hosts — in its turn. */
export function secureDeleteBranch(...args: Parameters<typeof secureDeleteBranchNow>): ReturnType<typeof secureDeleteBranchNow> {
  return inPublishLane(() => secureDeleteBranchNow(...args))
}

/** Turn a publish off on one domain or every domain, keeping it published — in its turn. */
export function setHiveDoors(...args: Parameters<typeof setHiveDoorsNow>): ReturnType<typeof setHiveDoorsNow> {
  return inPublishLane(() => setHiveDoorsNow(...args))
}
