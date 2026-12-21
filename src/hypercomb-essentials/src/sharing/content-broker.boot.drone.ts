// sharing/content-broker.boot.drone.ts
//
// Content-addressed fetch with two transports:
//   1. HTTP-direct (preferred) — fetch from operator domains' HTTP
//      content endpoints. Used for ALL content types (layer, resource,
//      dependency). Self-domain + community-trusted + mesh-learned
//      domains, tried in trust order; first verified-bytes wins.
//   2. Mesh broker (layer-only fallback) — broadcast a sig request on
//      the Nostr mesh and let any peer who has the bytes respond.
//      Resources and dependencies do NOT use the mesh — they're heavy
//      bytes that belong on direct HTTPS, per the doctrine in
//      project_public_navigation_lineage_filter.md:
//        "Mesh transports LAYER SIGS ONLY — layers are tiny directories;
//         resources / deps / bees / blobs travel via direct HTTPS
//         fetches to the domains the mesh told you about."
//
// Why this exists: the swarm publish path (kind 30200 etc.) is
// LOCATION-keyed and depth-bounded (MAX_PUBLISH_DEPTH = 3 in
// swarm.drone.ts). When an adopter wants a LAYER the original
// publisher hasn't re-walked recently — or wants it from a peer
// who joined long after the publisher left — the location-keyed flow
// has nothing for them. The broker replaces "ask the one publisher"
// with "ask the swarm" for layer sigs. Resources/deps are served by
// the operator's own HTTP endpoint (jwize.com etc.) on signature URLs,
// learned via the `{ bytes, domains }` response primitive on layer
// fetches.
//
// Wire shape (layer-only on the mesh):
//
//   REQUEST  kind 20400, tags [['x', askChannel], ['d', sig], ['t', 'layer']]
//            content empty; the sig travels as a tag.
//            Asked on the ROOM's ask channel (see ASK_LABEL), heard by
//            every participant joined to the same room.
//            `t` field retained for forward compatibility but the
//            responder ignores any value other than 'layer'.
//
//   RESPONSE kind 30401 (parameterized-replaceable),
//            tags [['d', sig], ['t', 'layer'],
//                  ['expiration', secs],
//                  ['domain', wssOrHostUrl]?]
//            content base64 of bytes.
//            The ['domain', ...] tag is the optional address-graph
//            attribution — operators set hc:nostrmesh:self-domain in
//            localStorage to advertise themselves; clients leave it
//            empty. Receivers accumulate domains into
//            #knownDomainsBySig for future HTTP-direct queries.
//
//   CANCEL   kind 20402, tags [['d', sig], ['expiration', secs]]
//            Published by the asker once a sig is satisfied. Peers
//            preparing responses for the same sig abort before
//            committing bandwidth. Best-effort coordination.
//
// Content verification: the requester recomputes sha256 of the
// response bytes and compares to the requested sig. Mismatched bytes
// (malicious peer, transmission corruption) are discarded. Result is
// content-address-clean: a fetch never returns bytes that don't match
// the sig the caller asked for. Trust ordering in HTTP-direct adds
// a complementary protection — it bounds the TIME wasted on bad
// hosts before sig-verification rejects their bytes.
//
// Self-skip: requesters filter their own pubkey out of inbound events
// so we don't loop on our own broadcasts. Local-fanout events arrive
// without a pubkey (pre-sign) — also dropped.
//
// On dependency fetches: dependencies live in the sign('dependencies')
// POOL OF MEANING — a dir at the OPFS root named by sha256 of the
// UTF-8 'dependencies' bytes, the same derivation Store uses. Store
// doesn't expose a getDependencyBytes yet, so we address the pool
// directly (prefer Store's pre-opened handle, else derive); the legacy
// `__dependencies__` dir is a READ fallback only until its
// self-cleaning drain removes it. Layer/resource paths use the
// canonical Store APIs.

import { Drone, EffectBus, LEGACY_DIRECTORIES, isMetaEnvelope, KIND_FETCH_CANCEL, KIND_FETCH_REQUEST, KIND_FETCH_RESPONSE, registerPoolMeaning, roomPreimage, SWARM_LAYER_KIND } from '@hypercomb/core'
import { DEPENDENCY_DRAFTS_LISTING_HEAD, decorationClosureSigs, dependencyDraftsListingParts } from './decoration-closure.js'
import { adoptDescendantsOf } from './adopt-descendants.js'
import { firstAvailableHost } from './first-available-host.js'
import { isJoinedHere } from './membership.js'
import { PASSIVE_REPLICATION_KEY, passiveReplicationQueue } from './passive-replication-queue.js'
import { MESH_ANSWER_MAX_BYTES, visualArtifactSigs } from './visual-hosts.js'

const NOSTR_MESH_KEY = '@diamondcoreprocessor.com/NostrMeshDrone'
const NOSTR_SIGNER_KEY = '@diamondcoreprocessor.com/NostrSigner'
const STORE_KEY = '@hypercomb.social/Store'

// The namespace-free key @hypercomb/runtime knows this capability by. See the
// alias registration at the bottom of the file.
const RUNTIME_BROKER_KEY = '@ContentBrokerDrone'

/** Is this a `module:drafts` decoration record (sharing/site-drafts.ts)? Its
 *  parts are leaves to a walk. The kind is spelled here, not imported: the
 *  broker's boot lane takes no import from the site modules. */
const isDraftsRecord = (bytes: Uint8Array): boolean => {
  if (bytes.byteLength > 1_048_576 || bytes[0] !== 0x7b /* { */) return false
  try {
    const text = new TextDecoder().decode(bytes)
    if (!text.includes('module:drafts') && !text.includes('module:dependency-drafts')) return false
    // Bee drafts, and dependency drafts in a record of their own (site-drafts.ts).
    const kind = (JSON.parse(text) as { kind?: unknown })?.kind
    return kind === 'module:drafts' || kind === 'module:dependency-drafts'
  } catch { return false }
}

// KIND_FETCH_REQUEST (20400) — core nostr-kinds, the one vocabulary.
// Responses are PARAMETERIZED-REPLACEABLE (30000-39999 range). The
// relay enforces one stored event per (pubkey, kind, d-tag=sig), so
// each responder's bytes for a given sig live in the relay cache and
// survive across sessions. Newcomers subscribed to the sig get cached
// responses via REQ replay — no broadcast needed for the second-onward
// requester. The relay IS the cache; we don't have to coordinate.
//
// Coordination: see KIND_FETCH_CANCEL below. The asker publishes a
// cancel signal once it has verified bytes for a sig, and any other
// peer mid-preparation (between readLocal and publish) aborts. This
// implements the doctrine's "live shrinking broadcast" — first valid
// wins, others stand down, bandwidth converges to 1x per resource
// regardless of peer count.
// KIND_FETCH_RESPONSE (30401) — core nostr-kinds, the one vocabulary.

// Cancel signals — published by an asker once a sig has been resolved
// with verified bytes. Any peer currently preparing a response for that
// sig (between #readLocal and the publish call) checks the cancelled
// set before committing bandwidth and aborts if the sig is now done.
//
// The cancel event flows on the ask channel (same channel as requests) so
// every broker already subscribed there sees it without needing
// per-sig subscriptions. Short expiration — just long enough to outlast
// in-flight preparations.
// KIND_FETCH_CANCEL (20402) — core nostr-kinds, the one vocabulary.
const CANCEL_TTL_MS = 30_000  // 30s — enough to cover any reasonable readLocal duration

// A cancel from an asker a HOST served (its HTTP leg won the race) says only
// "stop preparing this one": no answer sits in the relay for a later asker to
// replay, so it holds back answers just long enough to cover the holders
// still standing down, never the full CANCEL_TTL_MS. Marked so a current
// holder can tell; an older one reads it as an ordinary cancel.
const HOST_CANCEL_TAG: string[] = ['via', 'host']
const HOST_CANCEL_TTL_MS = 5_000

// AS LONG AS ANYONE READS IT, AND NO LONGER. Every reader asks the relay for
// answers with since = now - 900 (the mesh's replay window), so an answer is
// useless after 15 minutes — and one kept for a day only filled the meeting
// point's store until it refused newcomers (RM-1 / SCALE-4). Content is
// sig-addressed and immutable; a later asker who misses the window just asks.
const RESPONSE_TTL_SECS = 900

// THE ASK CHANNEL IS THE ROOM'S (jwize 2026-10-07: "the signatures are the
// only thing that can be queried"; a scannable directory "would be making our
// private information public"). Every ask names what it wants in `d` — and a
// visuals ask names the room's own composed location — so whoever can hear
// the channel learns the room's addresses, then reads them. It used to be the
// one global word 'broker:fetch', which anyone on a relay could subscribe to.
// Now it is sign('broker:fetch\0room\0secret\0point'), derived like the
// lifecycle and presence channels (core roomPreimage — the meeting point is
// always part of the room, 2026-10-12): only the room's members can name it. A tab that is
// not joined to a room asks nothing over the mesh — its bytes come from hosts.
const ASK_LABEL = 'broker:fetch'
const ROOM_STORE_KEY = '@hypercomb.social/RoomStore'
const SECRET_STORE_KEY = '@hypercomb.social/SecretStore'

// DRAIN — builds before the room channel ask and listen on the WORD itself.
// While a joined tab is in a room it still LISTENS there, so an older build's
// ask is answered. It copies its OWN asks there — marked ROOM_COPY_TAG, which
// a current holder (it heard the room copy) skips — only while an older build
// has been heard asking in this room in the last OLDER_ASKER_TTL_MS. It used
// to copy every ask whenever the relays' cards said their reads were
// addressed, so that an older build holding a picture and never asking was
// still asked; that doubled every ask in every room for a case nobody could
// see, and a page of pictures spent the connection's whole frame budget on
// the copies (SCALE-3). An older build that asks anything is heard, and is
// asked from then on. Retire both with the last build that asks there.
const LEGACY_ASK_WORD = 'broker:fetch'
const ROOM_COPY_TAG: string[] = ['asked', 'room']
const OLDER_ASKER_TTL_MS = 10 * 60_000

// Hard ceiling for response bytes. Mirrors swarm.drone.ts
// MAX_RESOURCE_BYTES — at this size the base64-encoded content is
// ~340KB on the wire, which most relays accept without complaint. A
// requester that needs a larger blob should use the resource pipeline
// (out-of-band URL referencing the sig).
// ONE EVENT, ONE CHUNK. A relay event must fit max_message_length (our relay
// defaults to 512 KB) and base64 inflates by 4/3, so a single response event
// carries at most this many raw bytes. A tile picture minted before the
// 346x400 WebP chokepoint is routinely 500-700 KB (a measured `small.image`
// was 679,566 bytes), and the old single-event cap of 256 KB meant such a
// picture never crossed the mesh at all — the holder silently declined and
// the asker backed off for minutes. Larger bytes now travel as an ordered run
// of chunk events (['c', 'i/n']), each in its own parameterized-replaceable
// slot (d = '<sig>#i'), reassembled and sha256-gated as one by the asker.
const CHUNK_BYTES = 192 * 1024
// Largest resource a participant will serve or assemble over the mesh. Beyond
// this the durable tier (an HTTP host) is the path.
const MAX_RESPONSE_BYTES = MESH_ANSWER_MAX_BYTES
// A chunked run keeps the asker's clock alive while chunks keep arriving; this
// bounds the whole assembly regardless.
const MESH_ASSEMBLY_MAX_MS = 60_000

// How long fetchBySig waits for the first valid response. The relay
// fans the request to every subscriber within one round-trip; valid
// responders publish back within their own round-trip + a small
// local lookup. 2s is a comfortable cap for local-relay dev and
// public relays alike; raise via the optional `timeoutMs` arg when
// a caller knows their content is rare in the swarm.
const DEFAULT_TIMEOUT_MS = 2000

// Mesh wait for a sig a LIVE participant claims to hold. The 2s render default
// is a "probably nobody has this" budget; here somebody demonstrably does, and
// they may be serving a page's worth of sigs off disk at once. Waiting is
// strictly cheaper than the alternative the short deadline produced — a miss
// that parks the sig on the 60s-doubling ladder. Nothing blocks on this: the
// render path never awaits a fetch (show-cell's detached fillFromHost owns it).
const PEER_CLAIMED_MESH_TIMEOUT_MS = 10_000

// Response spreading (see #standDownDelayMs). One slot per rank; a slot must
// cover a full cancel round trip (asker receives → verifies → publishes the
// cancel → relay fans it out), or the next rank commits before it can hear
// the first one won. Rank 0 always waits 0. Capped at two slots so the worst
// wait (700ms) always fits inside the asker's 2s mesh window — see the tier
// note in #standDownDelayMs.
const STAND_DOWN_SLOT_MS = 350
const MAX_STAND_DOWN_SLOTS = 2

// An answer the relay already holds reaches a new asker by itself: the asker
// subscribes at x=sig (since now-900) before it asks, the relay replays the
// stored answer, and the asker cancels. A holder that knows an answer is
// stored stands down this long for that cancel — two cancel round trips —
// and answers only if none comes (the store dropped it, or never took it).
const REPLAY_GRACE_MS = 2 * STAND_DOWN_SLOT_MS

// How long a participant seen on the broadcast channel counts toward the crowd
// estimate. Long enough to span a page's fetch burst, short enough that a
// departed peer stops widening the window.
const ZONE_PEER_TTL_MS = 60_000

// Who holds a sig, as far as this tab knows: a live page that names it, or an
// asker whose cancel said it took it. A page re-announces well inside this.
const HOLDER_TTL_MS = 3 * 60_000
// A sig this tab's own page named (swarm:page-announced) — its author answers
// first. Re-announced on every refresh of the page while it stands there.
const OWN_ANNOUNCED_TTL_MS = 10 * 60_000
// Bound on every per-sig memory below (FIFO): a long session in a busy room
// must not grow them without limit.
const KNOWLEDGE_MAX = 4096
const HOLDERS_PER_SIG_MAX = 64

// ANSWERS ARE PACED (RM-2). The relay charges this connection's own beacon,
// page and asks to the same bucket (400, refilled 10/s) as its answers, so a
// sharer whose pictures are in demand could drain it and be marked away by
// their own room. At most ANSWER_RATE_PER_S answer events a second after a
// burst of ANSWER_BURST (one large picture goes at once); an answer that could
// only go out after ANSWER_MAX_WAIT_MS is not sent — the asker has stopped
// waiting by then, and asks again or reads a host.
const ANSWER_RATE_PER_S = 6
const ANSWER_BURST = 8
const ANSWER_MAX_WAIT_MS = 8_000

// AT MOST THIS MANY MESH ASKS OPEN AT ONCE (SCALE-3). Each is a REQ held up to
// PEER_CLAIMED_MESH_TIMEOUT_MS plus an ask; a page of pictures used to open
// them all together and spend the connection's frame budget in a second. The
// rest wait their turn, newest first (the page the participant is looking at),
// and a leg whose host answered while it waited never asks at all.
const MESH_LEGS_MAX = 16

const SWARM_DRONE_KEY = '@diamondcoreprocessor.com/SwarmDrone'
// SWARM_LAYER_KIND (30200) — core nostr-kinds, the one vocabulary.

/** Insert or refresh `key` in a bounded map, oldest dropped first. */
const remember = <V>(map: Map<string, V>, key: string, value: V, max = KNOWLEDGE_MAX): void => {
  map.delete(key)
  map.set(key, value)
  if (map.size <= max) return
  const oldest = map.keys().next().value
  if (oldest !== undefined) map.delete(oldest)
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

/** A cheap, deterministic, per-(sig, participant) ordering key. Not a hash
 *  anyone verifies — only an order every holder computes identically from
 *  facts they all have. FNV-1a over the two hex strings. */
const standDownScore = (sig: string, pubkey: string): number => {
  let h = 0x811c9dc5
  const s = sig + pubkey
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

// Bounds on deep resource descent. The walk follows signatures found inside
// fetched content, which may be peer-authored, so none of these limits may be
// derived from the content itself. Exceeding one is REPORTED, never silently
// obeyed — a dropped reference means the copy is not portable.
const DEEP_RESOURCE_LIMIT = 50_000
const DEEP_DEPTH_LIMIT = 64
/** Records larger than this are not parsed for further signatures. Guards the
 *  JSON.parse itself: a huge hostile record should cost a size check, not a
 *  full parse and a signature sweep over the result. */
const DEEP_RECORD_MAX_BYTES = 8 * 1024 * 1024

/**
 * A destination that wants content as it lands, and already holds some of it.
 *
 * Passing one turns a walk from "fetch everything, then let the caller copy"
 * into a write-through: each item is handed over the moment it verifies, so an
 * interrupted walk leaves everything it reached already saved. Content is
 * IMMUTABLE and named by its own hash, so `has` is a complete answer — a
 * signature the destination holds never needs fetching again.
 */
export interface MirrorSink {
  /** Byte size if the destination already holds this signature, else null. */
  has: (sig: string) => Promise<number | null>
  /** Read one back. Only ever called for something that peeked as a record. */
  read: (sig: string) => Promise<Uint8Array | null>
  /** The first `bytes` of a held item, for deciding whether a full read is
   *  worth it. A record is JSON and starts `{` or `[`; nothing else can name
   *  further content, so nothing else is worth reading. */
  peek: (sig: string, bytes: number) => Promise<Uint8Array | null>
  /** Take newly resolved bytes. Must be atomic per item. */
  write: (sig: string, bytes: Uint8Array) => Promise<void>
}

/**
 * A signature the walk could not resolve, and enough context to judge it.
 *
 * A COUNT of unresolved items is unactionable — "3 missing" reads as three
 * lost pictures. Naming them, with the record that referenced them and the key
 * it sat under, is what lets you see in seconds that `payload.targetSig` is a
 * LOCATION and was never content, while `visual.cover` is a picture that is
 * genuinely gone.
 *
 * This matters more than it sounds: `missing > 0` blocks both `passSucceeded`
 * and `complete`, so a single location signature in a payload means a hard copy
 * can NEVER report itself portable. Without the name, that is an unexplainable
 * permanent "incomplete".
 */
export interface UnresolvedRef {
  readonly sig: string
  /** The record that named it. */
  readonly from: string
  /** Key path within that record — `payload.targetSig`, `visual.cover`. */
  readonly at: string
}

/** How many to name before only counting. A hive with thousands genuinely
 *  missing has a different problem than a report can help with. */
const UNRESOLVED_NAMED_LIMIT = 50

/** Counters a mirrored walk reports back. */
interface MirrorStats {
  mirrored?: number
  alreadyMirrored?: number
  mirrorFailed?: number
  unresolved?: UnresolvedRef[]
}

/**
 * Hand one verified item to the destination.
 *
 * A write that fails is COUNTED, never swallowed: a backup that cannot say
 * which items it failed to save is the exact failure this whole path exists to
 * prevent. It does not throw, because the bytes are safely in the local store
 * either way and one bad file must not abort a walk of thousands.
 */
const mirrorOut = async (
  sig: string,
  bytes: Uint8Array,
  mirror: MirrorSink,
  stats: MirrorStats,
): Promise<void> => {
  try {
    await mirror.write(sig, bytes)
    stats.mirrored = (stats.mirrored ?? 0) + 1
  } catch {
    stats.mirrorFailed = (stats.mirrorFailed ?? 0) + 1
  }
}

// Hard cap on a single HTTP-direct probe. DEFAULT_TIMEOUT_MS bounds only
// the MESH wait; the HTTP cascade's fetches had no timeout at all, so one
// hung/unreachable host wedged every awaiting caller for the browser's
// connect timeout (tens of seconds). 3s comfortably covers a healthy
// host's 404 (~50-250ms observed) while bounding the pathological case.
const HTTP_PROBE_TIMEOUT_MS = 3000

// How long a FULL-CASCADE miss (HTTP tiers exhausted; for layers, mesh
// timed out too) suppresses re-dialing for that sig. Render passes ask
// for the same missing sigs on every synchronize — without this window
// each pass re-paid the whole cascade (for layers: up to the 2s mesh
// wait, serially per sig). Cleared early by new domain knowledge.
const FETCH_MISS_TTL_MS = 60_000
/** A miss beneath a live owner's tile (#noteFetchMiss): asked again soon. */
const OWNER_MISS_TTL_MS = 3_000

// A sig that keeps missing the FULL cascade backs off exponentially from
// FETCH_MISS_TTL_MS up to this ceiling. So a sig no reachable host has (never
// pushed anywhere, or an orphaned ref) goes QUIET instead of re-dialing — and
// re-logging a console 404 — on every synchronize forever. The egg still
// hatches the instant new domain knowledge arrives (#noteDomains / noteDomain)
// or the bytes turn up locally, both of which reset the backoff. Auto-healing
// when it can; silent and non-blocking when it can't.
const MAX_MISS_TTL_MS = 30 * 60_000

// DEEPER PAGES ON THE SHARER'S DEVICE (D1, deep:'owner'). A tile is takeable
// once its own atoms are on a host; the pages beneath it may still be only on
// the sharer's device while their upload runs. While the sharer announces the
// tile that way (within OWNER_TTL_MS), everything beneath it is asked of the
// mesh first — a host cannot have it yet, so its probes would only stand in
// front of the one participant who can answer. Each announcement re-opens
// the subtree's miss windows at most once per OWNER_REOPEN_MS, so a page that
// missed while the sharer was away is asked again when they are back, and at
// once when the tile flips to hosted (the upload finished).
const OWNER_TTL_MS = 3 * 60_000
const OWNER_REOPEN_MS = FETCH_MISS_TTL_MS
const OWNER_SUBTREE_MAX = 8192

// Beta shared byte mirrors — appended to the HTTP-direct fallback tier (Tier 3)
// whenever the shared LIVE relay is active (see #getFallbackDomains /
// #liveRelayActive). The hc:nostrmesh:use-live-relay flag points BYTE-resolution
// here (it once pointed the mesh at a default meeting point too; since
// 2026-10-11 there is no default host and the flag picks no relay), so the
// whole beta resolves end to end. Resources (website pages, images,
// game assets) have NO mesh fallback — without a guaranteed host a fresh viewer
// that never received the publisher's ['domain'] attribution simply 404s and
// the tile/page renders blank. These two sources are that guarantee, both on
// hypercomb.com — the public install's one name (jwize, 2026-10-05: "There
// should only be hypercomb.com on the public install"):
//   • hypercomb.com          — the PUBLIC content endpoint's zone ROOT
//                              (Blossom over R2, public-content-endpoint.md):
//                              `https://hypercomb.com/<sig>`, where
//                              published-public closures land.
//   • hypercomb.com/content  — the shipped package pool on the hypercomb.com
//                              origin, addressed by PATH, not a bare host
//                              (#domainToHost keeps a path):
//                              `https://hypercomb.com/content/<sig>`. It holds
//                              the package layers and dependencies the R2 heap
//                              lacks — 659 of 659 install:essentials sigs
//                              answered there, hash-checked (2026-10-11), where
//                              jwize.com used to be the only source.
// sha256 gates every fetched byte, so a source that 404s or serves wrong bytes
// is harmless — it only ever costs a 404 before the cascade moves on, never
// corruption.
const BETA_FALLBACK_DOMAINS = ['hypercomb.com', 'hypercomb.com/content'] as const

// The app shell. It answers every `/<sig>` with the page and sends no
// Access-Control-Allow-Origin to another origin, so a localhost hive that
// treated it as a content host paid a CORS error per signature and waited
// on that failure before the cascade could move on (localhost:4250, the
// guide pass that logged one blocked fetch per atom). Never a byte source.
const SHELL_HOSTS = new Set(['hypercomb.io', 'www.hypercomb.io'])

export type ContentType = 'layer' | 'resource' | 'dependency' | 'bee'

// Visuals-by-composedSig is the second flavor of fetch this drone
// handles. Unlike layer/resource/dependency (content-addressed by
// merkle hash), visuals are LOCATION-addressed — the sig is
// sha256(path + room + secret), what the swarm publishes events
// against on kind 30200. The broker serves the latest cached event
// per pubkey from any participant who's seen the location recently,
// so a peer whose original publisher has gone offline (NIP-40
// expiration past at the relay) is still reachable through anyone
// else in the swarm who saw their visuals. "Swarm memory" without
// any dedicated host role.
//
// Wire-shape difference from the content-addressed flavor:
//   - Response content is NOT verified against the sig hash (the
//     sig isn't a content hash; it's a location).
//   - Response content is a JSON array of the ORIGINAL kind-30200 events,
//     each as its publisher signed it (id, pubkey, created_at, kind, tags,
//     content, sig). The asker hands each one to the mesh's admission seam
//     (T2: verify at admission) exactly as if the relay had delivered it, so
//     a responder can carry a peer's word but never put words in a peer's
//     mouth. Before 2026-11-04 a responder sent the bare shape below
//     (pubkey, content, created_at, tags) and the asker attributed it on the
//     responder's say-so. An older responder still sends that shape (H3): the
//     asker keeps reading it, and takes from it only the responder's own
//     entry — the one key its signed answer can vouch for.
export interface CachedVisualsEntry {
  pubkey: string
  content: string  // The original kind-30200 event content (visuals JSON string).
  created_at: number
  tags: string[][]
  /** The original event's id, kind and signature — absent from an older
   *  responder's bare shape. */
  id?: string
  kind?: number
  sig?: string
}

interface NostrEventLike {
  id?: string
  pubkey?: string
  kind?: number
  tags?: string[][]
  content?: string
  created_at?: number
  sig?: string
}

interface MeshEvtLike {
  relay: string
  sig: string
  event: NostrEventLike
  payload: unknown
}

interface MeshSubLike { close: () => void }

interface MeshApi {
  publish: (kind: number, sig: string, payload: unknown, extraTags?: string[][]) => Promise<boolean>
  subscribe: (sig: string, cb: (e: MeshEvtLike) => void) => MeshSubLike
  ensureStartedForSig?: (sig: string) => void
  // Read cached non-expired events for a sig. Backed by the mesh's
  // own per-sig cache (itemsBySig, TTL-bounded by configureExpiry).
  // The broker uses this to serve 'visuals' requests without keeping
  // its own LRU — the mesh already does the work.
  getNonExpired?: (sig: string) => readonly { event: NostrEventLike }[]
  /** The relay this tab meets at, host[:port] — the room's meeting point. */
  swarmHost?: () => string
  /** The mesh's admission seam (T2), asked for an event that arrived INSIDE
   *  another: a late-join recovery answer carries peers' original signed
   *  layer events. `signed` true = the signature verified for the pubkey. */
  admit?: (evt: unknown) => { ok: boolean; signed?: boolean; reason?: string }
}

interface SignerApi {
  getPublicKeyHex: () => Promise<string | null>
}

interface StoreApi {
  opfsRoot?: FileSystemDirectoryHandle
  /** sign('dependencies') pool handle — Store pre-opens it at init. */
  dependencies?: FileSystemDirectoryHandle
  getResource?: (sig: string) => Promise<Blob | null>
  getResourceLocal?: (sig: string) => Promise<Blob | null>
  putResource?: (blob: Blob) => Promise<string>
  /** Exact bytes for a layer sig — a meta envelope stays an envelope. */
  getLayerLocalBytes?: (sig: string) => Promise<Uint8Array | null>
  getLayerBytes?: (sig: string) => Promise<Uint8Array | null>
  getLayerPoolBytes?: (sig: string) => Promise<Uint8Array | null>
  writeLayerBytes?: (sig: string, bytes: ArrayBuffer) => Promise<void>
  getDependencyBytes?: (sig: string) => Promise<Uint8Array | null>
  writeDependencyBytes?: (sig: string, bytes: Uint8Array) => Promise<void>
  getBeeBytes?: (sig: string) => Promise<Uint8Array | null>
  writeBeeBytes?: (sig: string, bytes: Uint8Array) => Promise<void>
}

// ── helpers ─────────────────────────────────────────────────────────

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let s = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)))
  }
  return btoa(s)
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  const view = new Uint8Array(hash)
  let hex = ''
  for (let i = 0; i < view.length; i++) hex += view[i].toString(16).padStart(2, '0')
  return hex
}

const SIG_RE = /^[0-9a-f]{64}$/
const verboseOn = (): boolean => { try { return localStorage.getItem('hc:verbose') === '1' } catch { return false } }

/** How long a first ask waits for the landing pack still in flight. The pack
 *  starts at page load, so it is normally there first; past this the ask goes
 *  loose and the pack is only a head start for later asks. */
const CARRIED_WAIT_MS = 1500

/** A member of the visitor's landing pack, or null. Reads the promise the
 *  visitor entry leaves on globalThis (`__hcCarriedContent`); a participant
 *  hive has none and pays one property read. */
let carriedPack: Map<string, Uint8Array> | null = null
let carriedWait: Promise<void> | null = null
const carriedContent = async (sig: string): Promise<Uint8Array | null> => {
  if (carriedPack) return carriedPack.get(sig) ?? null
  const pending = (globalThis as { __hcCarriedContent?: Promise<Map<string, Uint8Array>> }).__hcCarriedContent
  if (!pending) return null
  // One bounded wait shared by every early ask; the pack is kept once it lands.
  carriedWait ??= Promise.race([
    pending.then(map => { carriedPack = map }, () => { carriedPack = new Map() }),
    new Promise<void>(resolve => setTimeout(resolve, CARRIED_WAIT_MS)),
  ])
  await carriedWait
  // Set inside the race above; TypeScript still holds the narrowing from the
  // early return.
  const landed = carriedPack as Map<string, Uint8Array> | null
  return landed?.get(sig) ?? null
}

/** How many sibling layers an adopt walk fetches at once. Bounded so a wide
 *  tree cannot open hundreds of sockets; large enough that latency, not
 *  bandwidth, stops being what a visitor waits on. */
const ADOPT_WALK_CONCURRENCY = 8

/** Run `task` over `items` with at most `limit` in flight. Order-independent
 *  by contract — callers use it only where each task's effect is idempotent
 *  and commutative (content-addressed fetches, counters). */
const inBatches = async <T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>): Promise<void> => {
  if (items.length === 0) return
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = cursor++
      if (index >= items.length) return
      await task(items[index] as T)
    }
  })
  await Promise.all(workers)
}

// sign(meaning) → pool address, memoized, via the core POOL REGISTRY.
// Deriving the address REGISTERS the meaning, so anything that walks the
// OPFS root can tell this pool apart from a lineage sigbag (they share one
// flat namespace, and a bare-word meaning hashes to the same address as a
// same-named root tile). Never re-derive locally.
const poolSignature = (meaning: string): Promise<string> => registerPoolMeaning(meaning)

// ── drone ───────────────────────────────────────────────────────────

export class ContentBrokerDrone extends Drone {

  readonly namespace = 'diamondcoreprocessor.com'
  /** The boot lane: named in the root, loaded before the bee wave. */
  readonly lane = 'boot'
  override genotype = 'sharing'

  public override description =
    'Decentralised content-addressed fetch over the swarm. Any participant with the bytes can respond to a sig request; the requester verifies sha256 before accepting. Same primitive serves layer, resource, and dependency fetches.'

  public override effects = ['network'] as const

  protected override deps = {
    mesh: NOSTR_MESH_KEY,
    signer: NOSTR_SIGNER_KEY,
  }
  protected override listens: string[] = []
  protected override emits: string[] = ['broker:fetched', 'broker:outcome', 'adopt:progress', 'adopt:done', 'content:arrived']

  // The room's ask channel this tab listens on ('' = none), its subscription,
  // the drained word's, and the last derivation (room\0secret → channel).
  #askChannel = ''
  #askSub: MeshSubLike | null = null
  #legacyAskSub: MeshSubLike | null = null
  #askDerivation: { key: string; channel: Promise<string> } | null = null
  #askSyncGen = 0
  #askWired = false
  // Older builds heard asking on the drained word (unmarked) → last ms.
  #olderAskersSeenMs = new Map<string, number>()
  #myPubkey: string | null = null
  #initialized = false

  // Pending fetch promises, keyed by sig. Multiple concurrent fetches
  // for the same sig share ONE in-flight remote resolution — the whole
  // cascade (HTTP tiers + mesh fallback for layers), not just the mesh
  // leg. Registered BEFORE the cascade starts so N concurrent callers
  // for the same missing sig pay one cascade, not N. Cleaned up when
  // the fetch settles.
  #pendingFetches = new Map<string, Promise<Uint8Array | null>>()

  // Per-host URL-shape memo: once a host answers a real 200 (non-HTML
  // bytes) on the flat `/<sig>` shape or the legacy typed path, only
  // that shape is probed against the host for the rest of the session.
  // First contact still tries flat-then-legacy. Halves the 404 cost of
  // every subsequent miss against a known host.
  #hostPathShape = new Map<string, 'flat' | 'legacy'>()

  // Hosts that have answered 404 on the flat shape AND 404 on the legacy
  // typed shape in the same pass: they do not serve the legacy layout, so
  // the second probe is dead weight on every subsequent miss. Distinct from
  // #hostPathShape, which only ever latches on a SUCCESS and therefore never
  // fires for a host we keep missing against.
  #hostLegacyDead = new Set<string>()

  // A host that threw (CORS, network, the probe timeout) is down for a
  // cooldown. One failure covers every signature still in this burst and
  // the ones that follow; a host that answers, even with 404, is not down.
  // The cooldown doubles up to MAX_MISS_TTL_MS and clears when the host speaks.
  #hostUnreachableUntil = new Map<string, number>()
  #hostUnreachableBackoff = new Map<string, number>()
  // Hosts that have returned an HTTP response this session.
  #hostSpoke = new Set<string>()
  // The first in-flight contact with a host that has not spoken yet. Later
  // signatures wait on it, so a dead host cannot be asked once per signature
  // before anyone has seen it fail.
  #hostContact = new Map<string, { promise: Promise<void>; release: () => void }>()

  // An unattributed 404 says this signature is not on that host. It does not
  // say the next local miss is there either. Learned publishers stay quiet
  // for further unattributed asks (the cooldown doubles like a throw). A
  // signature that names the host is still asked. The public heap is not
  // quieted: the next unattributed signature might be there.
  #unattributedQuietUntil = new Map<string, number>()
  #unattributedQuietBackoff = new Map<string, number>()
  // One unattributed probe per host. The rest of a burst waits, and a 404
  // quiets the host before they start, so a page of local misses cannot
  // log one 404 per signature per publisher.
  #unattributedSlot = new Map<string, { promise: Promise<void>; release: () => void }>()

  // Full-cascade miss window per sig (egg semantics — see fetchBySig).
  // Cleared by new knowledge (#noteDomains / noteDomain) or lapse.
  #fetchMissUntil = new Map<string, number>()

  // Per-sig backoff: the LAST miss-window length granted, doubled on each
  // consecutive full-cascade miss (capped at MAX_MISS_TTL_MS). Persists across
  // lapses so repeated misses escalate; reset on a local hit or new knowledge.
  // This is the whole "stop re-dialing a dead sig" mechanism.
  #missBackoff = new Map<string, number>()

  // Sigs some LIVE participant claims to hold (notePeerLiveness). A claimed
  // sig is reachable over the mesh right now, so its resolution races the
  // mesh against HTTP instead of paying the cascade first.
  #peerClaimedSigs = new Set<string>()

  // Distinct participants seen on the broadcast channel → pubkey → last-seen
  // ms. The observed crowd size, used only to spread responses.
  #zonePeersSeenMs = new Map<string, number>()

  // Sigs already reported as too large for a mesh response — warn once, not
  // once per request.
  #oversizeReported = new Set<string>()

  // `${pubkey} ${sig}` claims already granted a miss-window clear. The
  // idempotence guard that keeps a heartbeat re-announce from becoming a
  // retry storm — see notePeerLiveness.
  #grantedPeerClaims = new Set<string>()

  static readonly #PEER_CLAIM_MAX = 8192

  // Same coalescing for visuals fetches — distinct map because the
  // return shape is different (CachedVisualsEntry[] vs Uint8Array).
  #pendingVisuals = new Map<string, Promise<readonly CachedVisualsEntry[] | null>>()

  // Per the response-primitive doctrine, every broker response carries
  // BOTH bytes (synchronous: hatch the egg now) AND domains (async:
  // accumulate the address graph for future direct queries). This map
  // is the receiver-side accumulator — each domain we've seen serve
  // a given sig gets recorded here. Future HTTP-direct fetch code
  // queries this map to know which domains to try directly without
  // re-broadcasting on the mesh.
  //
  // See: project_public_navigation_lineage_filter.md / "The response
  // primitive: { bytes, domains }".
  #knownDomainsBySig = new Map<string, Set<string>>()
  // The part of #knownDomainsBySig that only a HINT named (hintDomainsForSig):
  // hosts a read saw listing the sig. They steer its fetch, but the closure
  // attribution passes them on as hints too, never as hosts to learn.
  #hintedDomainsBySig = new Map<string, Set<string>>()
  // The same for #inferredDomainsBySig: a hint the closure passed on to a ref.
  #hintedInferredBySig = new Map<string, Set<string>>()

  // INFERRED hosts — the §21.14 presumption that a host serving a layer
  // serves its closure (#attributeClosure). A guess, not an attribution:
  // since 2026-10-07 a branch that wears its own publish domains keeps its
  // subtree there, not where its tile went. Asked only after the attributed
  // hosts (#knownDomainsBySig) have missed, so a sig whose publisher said
  // where it went is never first asked somewhere it is not.
  #inferredDomainsBySig = new Map<string, Set<string>>()

  // Session-scoped fetch sources — domains noted as places to HTTP-direct
  // fetch from, for THIS session, independent of the per-sig mesh-learned
  // map. Seeded by noteDomain() — e.g. the adopt handoff passes the
  // publisher's domain here so the installer (a fresh iframe context that
  // has observed no mesh responses) still knows where to fetch the adopted
  // content's resources from. This is a FETCH source, NOT a trust grant:
  // sha256 verification gates acceptance regardless, so noting a domain
  // can only ever speed up finding correct bytes, never accept wrong ones.
  //
  // PERSISTED at `hc:known-domains` (bounded) and re-seeded on construction:
  // without persistence every learned publisher host evaporated on reload, so
  // an adopted site whose resources hadn't streamed yet became permanently
  // unreachable (self/community/beta-mirror hosts were the only survivors).
  // Every learned host is ALSO posted to the service worker — the SW serves
  // the page's /@resource/<sig> DOM requests (images, stylesheets) and only
  // knows the domains the page tells it about.
  #sessionKnownDomains = new Set<string>()

  // Cancelled sigs — populated by inbound KIND_FETCH_CANCEL events.
  // Used by #handleFetchRequest to abort preparation when an asker has
  // already received valid bytes from another peer. Keyed by sig, value
  // is the local-time expiration (ms epoch). Stale entries are pruned
  // lazily before each check.
  #cancelledSigs = new Map<string, number>()

  // ── answering ──
  // Sigs this tab is answering right now: one answer per sig at a time.
  #answering = new Set<string>()
  // sig → when this tab last knew the relay holds an answer for it: it
  // published one, or a cancel said the bytes arrived over the mesh.
  #satisfiedAtMs = new Map<string, number>()
  // sig → participant → when its page last named the sig (announced) and when
  // its cancel said it took the bytes (took). See #standDownDelayMs.
  #holdersBySig = new Map<string, Map<string, { announced: number; took: number }>>()
  // sig → when this tab's own page last named it (#noteOwnPage).
  #ownAnnouncedMs = new Map<string, number>()
  // Answer pacing (GCRA): the theoretical send time of the next answer event.
  #answerTat = 0

  // ── asking ──
  // Mesh asks open now, and the ones waiting for a turn (newest last).
  #meshLegs = 0
  #meshLegWaiters: Array<() => void> = []

  // ── deep:'owner' ──
  // A tile whose deeper pages are only on its sharer's device → that sharer
  // and when they last said so (reopened: when its subtree's miss windows
  // were last re-opened). Every sig read beneath it → the tile, and the
  // layers already read for their references.
  #ownerRoots = new Map<string, { pubkey: string; seenMs: number; reopenedMs: number }>()
  #ownerSubtree = new Map<string, string>()
  #ownerScanned = new Map<string, true>()

  constructor() {
    super()
    // A published site's visitor needs its own key only to skip its own mesh
    // echoes, and deriving it (secp256k1 tables) held the boot lane ~150 ms
    // at ×4 before first paint (measured 2026-09-27) — so it waits for idle.
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
    if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true && ric) ric(() => { void this.#resolveMyPubkeyWithRetry(0) }, { timeout: 5_000 })
    else queueMicrotask(() => this.#resolveMyPubkeyWithRetry(0))
    queueMicrotask(() => this.#subscribeBroadcastWithRetry(0))
    // Re-seed learned publisher hosts from the persisted list so adopted
    // content keeps resolving across reloads (see #sessionKnownDomains).
    queueMicrotask(() => {
      const known: string[] = []
      for (const host of this.#loadPersistedHosts()) {
        if (this.#isShellHost(host)) continue
        this.#sessionKnownDomains.add(host)
        known.push(host)
      }
      // A host learned in an earlier session is never "learned" again, so
      // `domain:learned` does not fire for it after a reload. Say once, as
      // one sticky list, which hosts this participant already knows: a
      // listener that loads later still hears the whole list, where it
      // would only hear the last of many single emissions.
      if (known.length) {
        try { EffectBus.emit('domain:known', { hosts: known }) } catch { /* a listener threw — not ours */ }
      }
    })
  }

  protected override sense = () => true
  protected override heartbeat = async (): Promise<void> => {
    if (this.#initialized) return
    this.#initialized = true
  }

  // ─────────────────────────────────────────────────────────────────
  // Domain accumulation — the `{ bytes, domains }` response primitive
  // ─────────────────────────────────────────────────────────────────

  // Read the participant's host directly from localStorage. The single
  // key `hc:nostrmesh:self-domain` is the canonical "one place" — every
  // reader pulls from it. The runtime initializer pre-populates the key
  // with window.location.origin on first boot so this never returns ""
  // for any participant.
  #getSelfDomain = (): string => {
    try { return String(localStorage.getItem('hc:nostrmesh:self-domain') ?? '').trim() }
    catch { return '' }
  }

  /** This tab's swarm hosts while it is joined — where its own pages' bytes
   *  go (host-sync: publish domains, else the hosts pool, else a relay that
   *  hosts participants), the room's likeliest hosts after a sig's own
   *  advertised ones. Empty when host-sync is absent or names none. */
  #swarmHosts = (): string[] => {
    try {
      const hosts = (window.ioc?.get?.('@diamondcoreprocessor.com/HostSyncService') as { swarmHosts?: () => string[] } | undefined)?.swarmHosts?.()
      return Array.isArray(hosts) ? hosts.map(String) : []
    } catch { return [] }
  }

  /** True when the self-domain is nothing but this page's own origin: not a
   *  backup host (self-domain host sync off) and not a published site's own
   *  door (a read-only visitor reads its bytes there). */
  #selfIsOnlyTheOrigin = (selfDomain: string): boolean => {
    try {
      if (!selfDomain || this.#domainToHost(selfDomain).toLowerCase() !== location.host.toLowerCase()) return false
      if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true) return false
      const hostSync = window.ioc?.get?.('@diamondcoreprocessor.com/HostSyncService') as { isEnabled?: () => boolean } | undefined
      return hostSync?.isEnabled?.() !== true
    } catch { return false }
  }

  // ─────────────────────────────────────────────────────────────────
  // Community-trust gate — the binary in-community trust formula
  // ─────────────────────────────────────────────────────────────────
  //
  // The operator declares their trusted-community as a list of domain
  // strings in localStorage['hc:community:domains'] (JSON array).
  // Examples:
  //   '["alice.dev", "bob.io"]'              — endorsed by domain
  //   '["wss://alice.dev", "https://bob.io"] ' — same; scheme is stripped
  //
  // This list is THE trust signal. The doctrine in
  // project_public_navigation_lineage_filter.md says trust accrues via
  // the community graph; this implementation collapses that to its
  // simplest binary form: a domain is either in your community
  // (endorsed) or not. That's enough to:
  //   - protect HTTP-direct fetch ordering against adversarial mesh
  //     advertisements (community-trusted hosts are tried first)
  //   - try community hosts even when they haven't witnessed a given
  //     sig via the mesh (endorsement carries weight on its own)
  //
  // Future refinements (graph-distance, overlap-count, explicit-
  // endorsement) layer on top by re-ranking inside the community tier
  // without changing the binary in/out gate.
  #getCommunityDomains = (): Set<string> => {
    try {
      const raw = String(localStorage.getItem('hc:community:domains') ?? '').trim()
      if (!raw) return new Set<string>()
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return new Set<string>()
      const out = new Set<string>()
      for (const entry of parsed) {
        const host = this.#domainToHost(String(entry ?? ''))
        if (host) out.add(host)
      }
      return out
    } catch { return new Set<string>() }
  }

  // Tier 3 of the HTTP-direct cascade — last-resort byte mirrors, in priority
  // order:
  //
  //   (a) BETA shared mirrors (BETA_FALLBACK_DOMAINS — hypercomb.com's R2
  //       heap and its shipped package pool). Injected whenever the shared
  //       LIVE relay is active, so ONE flag (hc:nostrmesh:use-live-relay) steers
  //       both the mesh AND a guaranteed byte source. This is what lets a fresh
  //       viewer resolve a peer's website/resource sig even when no mesh
  //       ['domain'] attribution ever reached it — resources have no mesh
  //       fallback, so without a fallback host they'd silently 404. Gated
  //       by the flag alone: '0' opts fully out, anything else is ON on every
  //       origin, so a loopback dev page resolves what a deployed one does
  //       (the mesh no longer reads this flag — it seeds no relay). Per-client
  //       opt out with `/use-live-relay off`.
  //
  //   (b) Operator-configured extras — `hc:fallback-domains` (JSON array, same
  //       shape as hc:community:domains), appended after the beta mirrors.
  //
  // sha256 gates every fetched byte regardless of tier, so a wrong/unreachable
  // mirror only ever costs a 404 — never corruption. (Pre-beta this returned []
  // by default to keep a self-hosting operator from ever dialing central
  // storage; the beta mirrors are a deliberate ramp posture while the shared
  // relay rolls out, opt-out-able per client — revisit the default when
  // third-party operators federate.)
  #getFallbackDomains = (): string[] => {
    const out: string[] = []
    if (this.#liveRelayActive()) {
      for (const d of BETA_FALLBACK_DOMAINS) {
        const host = this.#domainToHost(d)
        if (host) out.push(host)
      }
    }
    try {
      const raw = String(localStorage.getItem('hc:fallback-domains') ?? '').trim()
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            const host = this.#domainToHost(String(entry ?? ''))
            if (host) out.push(host)
          }
        }
      }
    } catch { /* malformed list — the beta mirrors above still apply */ }
    return out
  }

  // True when the shared LIVE relay is active for this client — the single
  // condition that also seeds the beta byte mirrors above. Mirrors
  // NostrMeshDrone.loadRelays' seed policy verbatim so ONE flag governs both
  // transports (2026-10-12: one default, every origin):
  //   flag '0'  → opted fully out
  //   otherwise → on, a loopback dev page too — it meets at the shipped
  //               default like every install, so its bytes resolve there too
  #liveRelayActive = (): boolean => {
    let flag: string | null = null
    try { flag = localStorage.getItem('hc:nostrmesh:use-live-relay') } catch { /* private mode */ }
    return flag !== '0'
  }

  // Pull all `['domain', host]` tags out of an incoming response event.
  // The protocol's optional-domains-list half: any host that knows about
  // canonical hosts for this sig can include them here, and the receiver
  // accumulates the resulting address graph.
  #extractDomains = (evt: MeshEvtLike): string[] => {
    const tags = evt.event?.tags
    if (!Array.isArray(tags)) return []
    const out: string[] = []
    for (const t of tags) {
      if (!Array.isArray(t) || t.length < 2) continue
      if (String(t[0]) !== 'domain') continue
      const v = String(t[1] ?? '').trim()
      if (v) out.push(v)
    }
    return out
  }

  // Record a sig→domain mapping. Called whenever a response carrying
  // domain attributions arrives. Domains are deduped per-sig; the map
  // grows monotonically until the drone restarts.
  #noteDomains = (sig: string, domains: string[], inferred = false, durable = true): void => {
    if (!domains.length) return
    // Domain tags arrive in several equivalent forms (bare host, https://,
    // or wss://). Store the same fetch target only once so a re-announcement
    // with a different scheme cannot masquerade as new knowledge and reopen
    // a missing signature's backoff window.
    const normalizedDomains = domains
      .map(domain => this.#domainToHost(String(domain ?? '')))
      .filter(domain => domain && !this.#isShellHost(domain))
    if (!normalizedDomains.length) return
    const map = inferred ? this.#inferredDomainsBySig : this.#knownDomainsBySig
    const set = map.get(sig) ?? new Set<string>()
    const before = this.#fetchCandidateCount(sig)
    {
      const hints = inferred ? this.#hintedInferredBySig : this.#hintedDomainsBySig
      const hinted = hints.get(sig) ?? new Set<string>()
      for (const domain of normalizedDomains) {
        if (durable) hinted.delete(domain)
        else if (!set.has(domain)) hinted.add(domain)
      }
      if (hinted.size) hints.set(sig, hinted)
      else hints.delete(sig)
    }
    for (const domain of normalizedDomains) set.add(domain)
    map.set(sig, set)
    // Did we actually LEARN anything? Re-hearing a host we already had is not
    // new knowledge, and treating it as such is a retry storm: the closure
    // walk attributes every ref of every layer it reads, so a sig that no
    // host holds (a byteless identity, a superseded generation) had its miss
    // backoff cleared on each re-attribution, woke its consumers, missed
    // again, and went round — hundreds of requests for one dead sig in a
    // single tick, with the main thread pinned and the page never painting.
    const learnedSomething = this.#fetchCandidateCount(sig) > before
    // The HOST half of the knowledge is durable: persist + hand to the SW so
    // reloads and DOM-side /@resource/ fetches can still reach the publisher.
    // A HINT (hintDomainsForSig) is not: it steers this sig's fetch and is
    // never written to the persisted list.
    if (durable) for (const domain of normalizedDomains) this.#learnHost(domain)
    // New address knowledge for this sig — its egg may now hatch; lift
    // the miss window AND reset the backoff so the next ask re-dials
    // immediately (not on the backed-off schedule).
    if (!learnedSomething) return
    const wasMissing = this.#fetchMissUntil.delete(sig)
    this.#missBackoff.delete(sig)
    // Wake gated consumers: a sig that sat inside a miss window is worth
    // re-asking NOW that we know a host for it. Same announcement the
    // layer self-heal uses (Store.fetchLayerFromHost) — completeness
    // gates re-arm and the next read re-dials through the now-informed
    // cascade. Only fired when a window was actually cleared, so the
    // per-ref attribution fan-out (#attributeClosure) can't spam it.
    if (wasMissing) this.emitEffect('content:arrived', { sig, kind: 'layer' as const })
  }

  // ── durable host knowledge — persisted + shared with the service worker ──
  // localStorage key agreed with shared's sw-domains.ts readDomains() (the
  // same never-import, key-only contract as hc:feature-verified). Bounded,
  // most-recent-first. sha256 verification still gates every byte a listed
  // host serves, so this list can only ever speed up finding correct bytes.
  static readonly #KNOWN_HOSTS_KEY = 'hc:known-domains'
  static readonly #KNOWN_HOSTS_MAX = 24

  #loadPersistedHosts = (): string[] => {
    try {
      const raw = localStorage.getItem(ContentBrokerDrone.#KNOWN_HOSTS_KEY)
      const arr = raw ? JSON.parse(raw) : []
      return Array.isArray(arr)
        ? arr.map(d => this.#domainToHost(String(d ?? ''))).filter(Boolean)
        : []
    } catch { return [] }
  }

  /** Learn a publisher host: session set + persisted list + service worker.
   *  Idempotent per host; a no-op for hosts already known this session. */
  #learnHost = (raw: string): void => {
    const host = this.#domainToHost(raw)
    if (!host || this.#isShellHost(host) || this.#sessionKnownDomains.has(host)) return
    this.#sessionKnownDomains.add(host)
    try {
      const list = [host, ...this.#loadPersistedHosts().filter(h => h !== host)]
        .slice(0, ContentBrokerDrone.#KNOWN_HOSTS_MAX)
      localStorage.setItem(ContentBrokerDrone.#KNOWN_HOSTS_KEY, JSON.stringify(list))
    } catch { /* no storage — session-only, as before */ }
    this.#postDomainsToServiceWorker()
    // A NEWLY KNOWN DOMAIN MAY OFFER CONFIGURATION. Every host this
    // participant learns — self, community, mesh-attributed, adopt handoff —
    // passes through here exactly once, which makes it the one honest place
    // to say so. What that means is not this drone's business: sharing/
    // published-pools listens, asks the domain for the meanings anything has
    // claimed (llm:providers today), and verifies every byte it takes.
    try { EffectBus.emit('domain:learned', { host }) } catch { /* a listener threw — not ours */ }
  }

  /** Hand the full host list (self + community + learned) to the service
   *  worker — the SW serves the mounted page's /@resource/<sig> requests and
   *  has no localStorage of its own, so without this push it can only try
   *  self + community hosts and every adopted site's DOM assets 404 on a
   *  cold cache. Same message shape as shared's sw-domains.ts. */
  #postDomainsToServiceWorker = (): void => {
    try {
      if (!('serviceWorker' in navigator)) return
      const domains = [...new Set([
        this.#domainToHost(this.#getSelfDomain()),
        ...this.#getCommunityDomains(),
        ...this.#sessionKnownDomains,
      ].filter(domain => domain && !this.#isShellHost(domain)))]
      if (!domains.length) return
      const post = (target: ServiceWorker | null | undefined): void => {
        target?.postMessage({ type: 'hc:sw:domains', domains })
      }
      post(navigator.serviceWorker.controller)
      if (!navigator.serviceWorker.controller) {
        void navigator.serviceWorker.getRegistration().then(reg => post(reg?.active))
      }
    } catch { /* best-effort — the boot re-post covers the next load */ }
  }

  /** Every server this participant can ask for content, in trust order.
   * Exposed for derived-address reads such as fixed-name meaning pools, whose
   * index must be discovered before an ordinary signature fetch can begin. */
  public knownContentHosts = (): readonly string[] => [...new Set([
    this.#domainToHost(this.#getSelfDomain()),
    ...this.#getCommunityDomains(),
    ...this.#sessionKnownDomains,
    ...this.#loadPersistedHosts(),
  ].filter(domain => domain && !this.#isShellHost(domain)))]

  /** Record a full-cascade miss for `s` with exponential backoff: first miss
   *  suppresses re-dialing for FETCH_MISS_TTL_MS, each consecutive miss doubles
   *  the window up to MAX_MISS_TTL_MS. A sig no reachable host has stops
   *  re-dialing (and re-logging a 404) within a few passes; a transient miss
   *  still recovers quickly. Reset by a local hit or new domain knowledge. */
  #noteFetchMiss = (s: string): void => {
    const prev = this.#missBackoff.get(s)
    // BENEATH A LIVE OWNER (2026-10-12, adopt speed): the one participant who
    // holds it is in the room, so a miss is a slow answer, not an absence —
    // a take's second walk of the branch found every first-walk miss inside
    // a 60 s window and refused the branch ("nothing was folded"). Short
    // and flat while the owner is here; the usual ladder otherwise.
    if (this.#ownerHeld(s)) {
      this.#fetchMissUntil.set(s, Date.now() + OWNER_MISS_TTL_MS)
      return
    }
    const ttl = prev ? Math.min(prev * 2, MAX_MISS_TTL_MS) : FETCH_MISS_TTL_MS
    this.#missBackoff.set(s, ttl)
    this.#fetchMissUntil.set(s, Date.now() + ttl)
  }

  /** §21.14 — parse a verified layer's sig-array slots and attribute the
   *  serving host to every ref. The branch-closure hosting standard says
   *  the host of a root serves the root's whole closure, so one layer
   *  fetch teaches the address graph where the entire subtree lives.
   *  Best-effort: malformed JSON attributes nothing. */
  #attributeClosure = (bytes: Uint8Array, host: string, layerSig = ''): void => {
    // The serving host, then every host the layer's publisher named for it:
    // a page's event names where its offered branches' subtrees went too.
    // A host a read only HINTED for the layer goes on as a hint: the fetch
    // that gets its own bytes is what learns it.
    const named = layerSig ? [...(this.#knownDomainsBySig.get(layerSig) ?? [])] : []
    const hinted = layerSig ? this.#hintedDomainsBySig.get(layerSig) : undefined
    const hosts = [host, ...named.filter(domain => !hinted?.has(domain))]
    const hints = named.filter(domain => domain !== host && hinted?.has(domain))
    try {
      const layer = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
      if (!layer || typeof layer !== 'object') return
      for (const value of Object.values(layer)) {
        if (!Array.isArray(value)) continue
        for (const raw of value) {
          const ref = String(raw ?? '').trim().toLowerCase()
          if (!/^[a-f0-9]{64}$/.test(ref)) continue
          this.#noteDomains(ref, hosts, true)
          if (hints.length) this.#noteDomains(ref, hints, true, false)
        }
      }
    } catch { /* not a JSON layer — nothing to attribute */ }
  }

  // Map a domain advertisement (which may be wss://host, https://host,
  // or bare host) to a hostname suitable for building HTTPS URLs.
  // Strips scheme prefix, trims trailing slash, lowercases, and drops a
  // trailing dot on the name. Two spellings of one host must be one entry:
  // a case or dot variant used to look like new knowledge and reopen every
  // miss window for that signature.
  #domainToHost = (domain: string): string => {
    const raw = String(domain ?? '')
      .replace(/^wss?:\/\//i, '')
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '')
      .trim()
      .toLowerCase()
    if (!raw) return ''
    const slash = raw.indexOf('/')
    const head = slash === -1 ? raw : raw.slice(0, slash)
    const path = slash === -1 ? '' : raw.slice(slash)
    if (head.startsWith('[')) return `${head}${path}`
    const colon = head.lastIndexOf(':')
    const name = (colon === -1 ? head : head.slice(0, colon)).replace(/\.+$/, '')
    const port = colon === -1 ? '' : head.slice(colon)
    return name ? `${name}${port}${path}` : ''
  }

  /** The app shell (hypercomb.io) never serves a content byte. */
  #isShellHost = (host: string): boolean => {
    const head = String(host ?? '').split('/')[0] ?? ''
    const name = head.startsWith('[') ? head : head.replace(/:\d+$/, '')
    return SHELL_HOSTS.has(name)
  }

  #hostIsDown = (host: string): boolean => {
    const until = this.#hostUnreachableUntil.get(host) ?? 0
    if (!until) return false
    if (Date.now() >= until) {
      this.#hostUnreachableUntil.delete(host)
      return false
    }
    return true
  }

  /** True when this caller owns the first contact. Synchronous, so a burst
   *  of signatures has exactly one leader. */
  #claimHostContact = (host: string): boolean => {
    if (this.#hostSpoke.has(host) || this.#hostContact.has(host)) return false
    let release!: () => void
    const promise = new Promise<void>(resolve => { release = resolve })
    this.#hostContact.set(host, { promise, release })
    return true
  }

  #waitHostContact = (host: string, cancelled: AbortSignal): Promise<void> => {
    const contact = this.#hostContact.get(host)
    if (!contact || cancelled.aborted) return Promise.resolve()
    return new Promise(resolve => {
      const done = (): void => resolve()
      void contact.promise.then(done, done)
      cancelled.addEventListener('abort', done, { once: true })
    })
  }

  /** `true` the host answered. `false` it threw. `null` no verdict (the
   *  probe was cancelled because another host already won). */
  #settleHostContact = (host: string, verdict: true | false | null): void => {
    if (verdict === true) {
      this.#hostSpoke.add(host)
      this.#hostUnreachableUntil.delete(host)
      this.#hostUnreachableBackoff.delete(host)
    } else if (verdict === false && !this.#hostSpoke.has(host)) {
      const prev = this.#hostUnreachableBackoff.get(host) ?? 0
      const ttl = prev ? Math.min(prev * 2, MAX_MISS_TTL_MS) : FETCH_MISS_TTL_MS
      this.#hostUnreachableBackoff.set(host, ttl)
      this.#hostUnreachableUntil.set(host, Date.now() + ttl)
    }
    const contact = this.#hostContact.get(host)
    if (!contact) return
    this.#hostContact.delete(host)
    contact.release()
  }

  /** The public heap. A 404 here is per signature: the next one may be there. */
  #isBetaMirror = (host: string): boolean =>
    (BETA_FALLBACK_DOMAINS as readonly string[]).includes(host)

  #unattributedQuiet = (host: string): boolean => {
    if (this.#isBetaMirror(host)) return false
    const until = this.#unattributedQuietUntil.get(host) ?? 0
    if (!until) return false
    if (Date.now() >= until) {
      this.#unattributedQuietUntil.delete(host)
      return false
    }
    return true
  }

  #noteUnattributedMiss = (host: string): void => {
    if (!host || this.#isBetaMirror(host)) return
    const prev = this.#unattributedQuietBackoff.get(host) ?? 0
    const ttl = prev ? Math.min(prev * 2, MAX_MISS_TTL_MS) : FETCH_MISS_TTL_MS
    this.#unattributedQuietBackoff.set(host, ttl)
    this.#unattributedQuietUntil.set(host, Date.now() + ttl)
  }

  #clearUnattributedQuiet = (host: string): void => {
    this.#unattributedQuietUntil.delete(host)
    this.#unattributedQuietBackoff.delete(host)
  }

  #claimUnattributedSlot = (host: string): boolean => {
    if (this.#unattributedSlot.has(host)) return false
    let release!: () => void
    const promise = new Promise<void>(resolve => { release = resolve })
    this.#unattributedSlot.set(host, { promise, release })
    return true
  }

  #waitUnattributedSlot = (host: string, cancelled: AbortSignal): Promise<void> => {
    const slot = this.#unattributedSlot.get(host)
    if (!slot || cancelled.aborted) return Promise.resolve()
    return new Promise(resolve => {
      const done = (): void => resolve()
      void slot.promise.then(done, done)
      cancelled.addEventListener('abort', done, { once: true })
    })
  }

  #releaseUnattributedSlot = (host: string): void => {
    const slot = this.#unattributedSlot.get(host)
    if (!slot) return
    this.#unattributedSlot.delete(host)
    slot.release()
  }

  // Flat root sig-pool — ONE type-agnostic route. The typed dirs
  // (__layers__ / __resources__ / __dependencies__) are phased out: sigs pool
  // at the root of their scope (sigbag-structured), and the relay serves ANY
  // sig at /@resource/<sig>. `type` stays on the signature for the caller but
  // no longer maps to a directory — the bytes are content-addressed and
  // sha256-verified after fetch, so the route needs no type or extension.
  #httpPathForType = (sig: string, _type: ContentType): string => {
    return `/@resource/${sig}`
  }

  /** The door this read-only page was served from — the one host whose bytes
   *  a visitor takes as named (see the fetch loop). */
  #ownDoorOfVisitor = (host: string): boolean => {
    try {
      if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ !== true) return false
      return String(host).toLowerCase() === location.host.toLowerCase()
    } catch { return false }
  }

  // Verify bytes hash to the claimed sig. Defense against any host
  // (canonical or not) serving incorrect bytes for a given URL.
  #verifyBytes = async (bytes: Uint8Array, expectedSig: string): Promise<boolean> => {
    try {
      const actual = await sha256Hex(bytes)
      return actual === expectedSig
    } catch {
      return false
    }
  }

  // HTTP-direct fetch from learned domains + self-domain. Tries each
  // domain in sequence; first verified-bytes wins. Falls through to
  // null if all domains 404 or fail verification — the caller (fetchBySig)
  // then falls back to the mesh broker path.
  //
  // Per the layer-only-mesh / HTTP-for-everything-else doctrine, this
  // is the preferred path for resources/deps — they're heavy bytes
  // and shouldn't ride the mesh. Layers go HTTP too here when a
  // domain's known to host them; the doctrine just says they CAN go
  // mesh-only, not that they MUST. A working HTTP path is faster.
  //
  // Candidate ordering — the binary in-community trust formula:
  //   Tier 0  Self-domain        (you; instant on operator's own machine)
  //   Tier 1  Community-trusted  (operator-endorsed; tried whether or not
  //                               they've been mesh-witnessed for this sig
  //                               — endorsement carries weight on its own)
  //   Tier 2  Mesh-learned       (witnessed via prior response for this
  //                               sig but NOT in the operator's community)
  //
  // Within a tier, insertion order. This protects fetch latency against
  // adversarial mesh advertisements: a malicious peer flooding fake
  // `domain` tags into responses can only push their host into Tier 2,
  // never ahead of community-trusted hosts. sha256 verification of bytes
  // is the absolute backstop — wrong bytes are dropped regardless of
  // which tier they came from — but trust-ordering protects time and
  // bandwidth, which sig-verification alone cannot.
  /** Sigs already handed to the host-sync queue this session (dedupe —
   *  receipts make staging idempotent; this avoids re-resolving the
   *  service on every read). */
  #stagedToHost = new Set<string>()

  /** Read-triggered staging: bytes we hold locally are handed to
   *  HostSyncService so the participant's own host (self-domain) serves
   *  them — signed NIP-98 PUT, durable queue, read-back receipts. The
   *  app NEVER dials localhost or any host other than the configured
   *  self-domain; with host-sync disabled (the default) this is a no-op
   *  and witnessing tabs simply can't pull these bytes — functionality
   *  lost, not redirected. This is the swarm byte-path's PUSH half. */
  #stageToHost = (sig: string, type: ContentType, bytes: Uint8Array): void => {
    try {
      if (this.#stagedToHost.has(sig)) return
      const hostSync = window.ioc?.get?.('@diamondcoreprocessor.com/HostSyncService') as
        | { isEnabled?: () => boolean; enqueue?: (sig: string, kind: string, bytes: ArrayBuffer) => Promise<void> }
        | undefined
      if (!hostSync?.isEnabled?.() || !hostSync.enqueue) return
      this.#stagedToHost.add(sig)
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
      void hostSync.enqueue(sig, type, buffer)
        .catch(() => { this.#stagedToHost.delete(sig) })  // enqueue hiccup → retry on next read
    } catch { /* non-fatal */ }
  }

  /** Fire-and-forget per-host outcome mint (content-health.md §1).
   *  Pure observability at the existing failure/success points — consumed
   *  by ContentHealthDrone's in-memory ledger. Never gates or alters fetch
   *  behavior, backoff, miss windows, or return values. Mesh-path outcomes
   *  ride under the pseudo-host 'mesh'; local-store hits under 'local'. */
  #mintOutcome = (host: string, cls: 'ok' | 'not-found' | 'unreachable' | 'timeout' | 'mismatch'): void => {
    this.emitEffect('broker:outcome', { host, cls, at: Date.now() })
  }

  #fetchOverHttp = async (sig: string, type: ContentType): Promise<Uint8Array | null> => {
    const path = this.#httpPathForType(sig, type)
    if (!path) return null

    const ordered: string[] = []
    const seen = new Set<string>()
    const push = (raw: string): void => {
      const host = this.#domainToHost(raw)
      if (!host || seen.has(host) || this.#isShellHost(host) || this.#hostIsDown(host)) return
      seen.add(host)
      ordered.push(host)
    }

    // IN WAVES, each asked only when the one before missed — every extra
    // probe is a request against some host's daily cap, and a peer's tile is
    // fetched where it was put (documentation/swarm-host.md):
    //   1. ADVERTISED — the hosts this sig was attributed to: the publisher's
    //      ['domain', …] tags (where its bytes actually went, per page), mesh
    //      responses, a confirmed receipt;
    //   2. INFERRED — the hosts that served a layer holding it (§21.14);
    //   3. everyone else, in the tiers below.
    const waves: string[][] = [[], []]
    const claimed = new Set<string>()
    for (const [wave, map] of [[0, this.#knownDomainsBySig], [1, this.#inferredDomainsBySig]] as const) {
      for (const domain of map.get(sig) ?? []) {
        const host = this.#domainToHost(domain)
        if (!host || claimed.has(host) || this.#isShellHost(host) || this.#hostIsDown(host)) continue
        claimed.add(host)
        waves[wave]!.push(host)
      }
    }

    // Tier −1 — THIS TAB'S SWARM HOSTS, while it is joined: the room most
    // likely shares them (everyone's pool starts at the same host), and an
    // unattributed ref under a shared page lives with its page.
    if (isJoinedHere()) for (const host of this.#swarmHosts()) push(host)

    // Tier 0 — self-domain. There is NO localhost tier: the app only ever
    // dials real domains. The operator's own domain resolves locally anyway
    // when the tunnel terminates on this machine (e.g. jwize.com →
    // cloudflared → the local relay), so a localhost shortcut buys nothing
    // and costs the guarantee that local ports are never fetched directly.
    // THE ORIGIN IS THE SHELL, NOT A HOST: a self-domain that is only this
    // page's own origin (hypercomb.io seeds it so) answers every /<sig> with
    // the app page — skipped, unless the participant backs up to it
    // (self-domain host sync on) or this is a published site reading its own
    // door.
    const selfDomain = this.#getSelfDomain()
    if (!this.#selfIsOnlyTheOrigin(selfDomain)) push(selfDomain)

    // Tier 1 — community-trusted domains. Always included regardless
    // of whether they've witnessed this sig via the mesh: the operator
    // endorsed them, so they're worth a direct query.
    const community = this.#getCommunityDomains()
    for (const host of community) push(host)

    // (Tier 2 — mesh-learned domains — is asked first now, as Tier −2.)

    // Tier 2.5 — session-noted fetch sources (e.g. the publisher's domain
    // handed through the adopt flow). Tried before the public fallback so a
    // freshly-opened installer fetches adopted resources from the source
    // host rather than failing through to the CDN. sha256 still gates.
    for (const host of this.#sessionKnownDomains) push(host)

    // Tier 3 — operator-configured fallback hosts (hc:fallback-domains).
    // Empty unless the operator deliberately added extra mirrors — there
    // is no hard-coded public CDN. sha256 verification still gates
    // acceptance — a wrong-bytes fallback is rejected like any other tier.
    for (const host of this.#getFallbackDomains()) push(host)

    // Learned publishers that already 404'd an unattributed signature stay
    // out of this wave. Attributed and inferred waves above still ask them.
    waves.push(ordered.filter(host => !claimed.has(host) && !this.#unattributedQuiet(host)))
    if (waves.every(wave => wave.length === 0)) return null

    // Start at most three hosts in preference order; the first verified
    // response wins and cancels outstanding probes. A dead host must not
    // block a healthy publisher behind repeated multi-second timeouts.
    const probe = async (host: string, cancelled: AbortSignal, unattributed = false): Promise<Uint8Array | null> => {
      if (this.#isShellHost(host) || this.#hostIsDown(host)) return null
      if (unattributed && this.#unattributedQuiet(host)) return null
      // The first signature to touch a silent host is the leader. Everyone
      // else waits for that one contact: a CORS failure or a timeout then
      // silences the host for the cooldown, instead of one console error
      // and one stalled probe per signature. A 404 leaves the host up. It
      // quiets only further unattributed asks — see #noteUnattributedMiss.
      let leader = false
      while (!this.#hostSpoke.has(host) && !this.#hostIsDown(host) && !cancelled.aborted) {
        if (this.#claimHostContact(host)) { leader = true; break }
        await this.#waitHostContact(host, cancelled)
      }
      if (cancelled.aborted || this.#hostIsDown(host)) return null
      if (unattributed && this.#unattributedQuiet(host)) return null
      // One unattributed probe at a time. A burst of local misses waits
      // here, and the 404 quiets the host before the waiters ask.
      const holdSlot = unattributed && !this.#isBetaMirror(host)
      let slot = false
      if (holdSlot) {
        while (!cancelled.aborted) {
          if (this.#unattributedQuiet(host)) return null
          if (this.#claimUnattributedSlot(host)) { slot = true; break }
          await this.#waitUnattributedSlot(host, cancelled)
        }
        if (!slot || cancelled.aborted || this.#unattributedQuiet(host)) {
          if (slot) this.#releaseUnattributedSlot(host)
          return null
        }
      }
      let settled = false
      let sawResponse = false
      let threw = false
      let notFound = false
      const settle = (verdict: true | false | null): void => {
        if (!leader || settled) return
        settled = true
        this.#settleHostContact(host, verdict)
      }
      try {
      // Loopback hosts are served over plain http — the content-side analog
      // of the mesh's allow-loopback. Real domains always use https.
      const scheme = /^(localhost|127(?:\.\d+){3}|\[?::1\]?)(?::\d+)?$/i.test(host) ? 'http' : 'https'
      // Flat heap first — `/<sig>` is the canonical address (§21.10): one
      // bucket, no typed pools, no extensions; the consumer knows the type
      // and sha256 gates the bytes. The typed path is the legacy fallback
      // for static layouts that can't resolve flat (Azure blob, ng-serve
      // public/content), kept during the migration. Once a host has
      // answered real bytes on one shape (#hostPathShape memo), only that
      // shape is probed for the rest of the session — first contact still
      // tries flat-then-legacy.
      const shape = this.#hostPathShape.get(host)
      const flatPath = `/${sig}`
      // A host that has already 404'd on BOTH shapes has proven it does not
      // speak the legacy typed path. Every later miss against it probes flat
      // ONLY — otherwise a host that simply doesn't hold the sig re-pays the
      // second request forever (the shape memo below latches on a 200, and a
      // miss never produces one). Halves the request cost of every repeat
      // miss; on the Cloudflare content worker both shapes hit the identical
      // serveBlob, so the second probe could never have succeeded anyway.
      const tryPaths = shape === 'flat' ? [flatPath]
        : shape === 'legacy' ? [path]
        : this.#hostLegacyDead.has(host) ? [flatPath]
        : [flatPath, path]
      let flatMissed = false
      for (const tryPath of tryPaths) {
        if (cancelled.aborted) return null
        // The flat shape asks `?held` (2026-11-09): a host that knows the flag
        // answers a miss 204 instead of a 404 the console prints as a red
        // error; a hit is answered exactly as without it, and a host that
        // ignores the flag answers as before. A 204 reads as the 404 it means.
        const url = `${scheme}://${host}${tryPath}${tryPath === flatPath ? '?held' : ''}`
        // Bounded probe: a dead/hung host must cost at most
        // HTTP_PROBE_TIMEOUT_MS, never the browser's connect timeout —
        // callers on the render path await this cascade.
        const probeCtrl = new AbortController()
        const cancelProbe = (): void => probeCtrl.abort()
        cancelled.addEventListener('abort', cancelProbe, { once: true })
        const probeTimer = setTimeout(() => probeCtrl.abort(), HTTP_PROBE_TIMEOUT_MS)
        try {
          // `/<sig>` is IMMUTABLE by construction — the URL is the content
          // hash, so a cached response can only be the right bytes, and
          // sha256 re-gates them below regardless. Let the browser's HTTP
          // cache answer repeats (hosts serve `max-age=31536000, immutable`,
          // so this is a zero-network hit with no revalidation): `no-store`
          // was discarding a free cache tier and re-billing the origin for
          // bytes we had already downloaded. The legacy typed shape keeps
          // `no-store` — it is not guaranteed immutable on static layouts.
          const answered = await fetch(url, {
            cache: tryPath === flatPath ? 'default' : 'no-store',
            signal: probeCtrl.signal,
          })
          const res = answered.status === 204 ? new Response(null, { status: 404, statusText: 'not held' }) : answered
          sawResponse = true
          if (!res.ok) {
            if (tryPath === flatPath && res.status === 404) flatMissed = true
            if (tryPath === path && flatMissed && (res.status === 404 || res.status === 410)) this.#hostLegacyDead.add(host)
            // 404 = the host answered but doesn't have it; anything else
            // (5xx, 403, …) = the host isn't usefully reachable for bytes.
            // Hold the leader through a not-found so the other shape is
            // tried before anyone else starts the same miss.
            if (res.status === 404 || res.status === 410) notFound = true
            else settle(true)
            this.#mintOutcome(host, res.status === 404 || res.status === 410 ? 'not-found' : 'unreachable')
            continue
          }
          // SPA fallback guard: sig-addressed bytes are never text/html —
          // skip before hashing (an extension-less /<sig> on a dev-server
          // origin 200s with index.html). Health-wise this IS a not-found:
          // the host answered, it just doesn't serve this sig.
          if ((res.headers.get('content-type') || '').toLowerCase().includes('text/html')) {
            notFound = true
            this.#mintOutcome(host, 'not-found')
            continue
          }
          notFound = false
          settle(true)
          // Capability memo: this host serves real (non-HTML) bytes on this
          // URL shape — remember it and stop probing the other shape. Set
          // before verification: even mismatched bytes prove the shape.
          this.#hostPathShape.set(host, tryPath === flatPath ? 'flat' : 'legacy')
          const buf = await res.arrayBuffer()
          const bytes = new Uint8Array(buf)
          // A READ-ONLY VISITOR READING ITS OWN DOOR hashes nothing (jwize
          // 2026-09-25: "why do we verify, if we are running on their domain"
          // · "never hash on fetch"): the door that served this code hashed
          // every byte when it was uploaded, and a visitor keeps nothing, so
          // there is no store moment to hash at. Any other host is checked.
          if (!this.#ownDoorOfVisitor(host) && !await this.#verifyBytes(bytes, sig)) {
            this.#mintOutcome(host, 'mismatch')
            continue
          }
          if (cancelled.aborted) return null
          // Branch-closure attribution (§21.14): a host serving a LAYER is
          // presumed to serve the layer's entire closure — the standard is
          // "a branch merkle signature hosts all its contents". Every ref
          // in the layer learns this host as a first-try fetch source, so
          // resolving a branch collapses to ONE host instead of per-sig
          // discovery. sha256 still gates every byte; a non-conforming
          // host costs a 404 and the tier cascade takes over (the 1%).
          if (type === 'layer') this.#attributeClosure(bytes, host, sig)
          // WRITE-THROUGH: persist to the local Store so getLayerBySig, the
          // render path, and re-serving can resolve it. The mesh path persists
          // via #acceptResponseBytes; the HTTP path must too, or an HTTP-fetched
          // layer is returned but never lands in the pool (adopted content
          // silently fails to commit into the hive).
          await this.#persistLocal(sig, type, bytes)
          this.#mintOutcome(host, 'ok')
          return bytes
        } catch (err) {
          threw = true
          if (cancelled.aborted) return null
          // network error / CORS / cert issue / probe timeout — try next
          // path / host. Our own probe abort is the one distinguishable
          // timeout; everything else is opaque to fetch() → unreachable.
          this.#mintOutcome(host, (err as { name?: string } | null)?.name === 'AbortError' ? 'timeout' : 'unreachable')
          // Do not spend a second timeout on this host's legacy layout.
          // Other errors may be path-specific (for example CORS), so they
          // still get the compatibility fallback.
          if (probeCtrl.signal.aborted) break
          continue
        } finally {
          clearTimeout(probeTimer)
          cancelled.removeEventListener('abort', cancelProbe)
        }
      }
      return null
      } finally {
        // Record the miss before releasing waiters. A 404 observed before
        // a cancel still counts: this signature is not there.
        if (unattributed && notFound) this.#noteUnattributedMiss(host)
        if (sawResponse) settle(true)
        else if (threw && !cancelled.aborted) settle(false)
        else settle(null)
        if (slot) this.#releaseUnattributedSlot(host)
      }
    }
    for (let i = 0; i < waves.length; i++) {
      const wave = waves[i]
      if (!wave || wave.length === 0) continue
      const hit = await firstAvailableHost(wave, (host, signal) => probe(host, signal, i === waves.length - 1))
      if (hit) return hit
    }
    return null
  }

  // ─────────────────────────────────────────────────────────────────
  // Public API
  // ─────────────────────────────────────────────────────────────────

  /**
   * Return all known domains that have served a given sig. Future
   * HTTP-direct fetch code (per the layer-only-mesh / HTTP-for-everything-else
   * doctrine) uses this to pick which domains to GET resources from
   * without re-broadcasting on the mesh. Empty array if no responses
   * have been observed yet for this sig.
   */
  public getKnownDomains = (sig: string): string[] => {
    // A HINT is not a host that served the sig: callers read [0] as the
    // publisher's domain (the adopt fold learns it durably, the run gate
    // trusts it), so only the fetch cascade (#knownDomainsBySig) sees hints.
    const hinted = this.#hintedDomainsBySig.get(sig)
    const known = [...(this.#knownDomainsBySig.get(sig) ?? [])].filter(domain => !hinted?.has(domain))
    const hintedInferred = this.#hintedInferredBySig.get(sig)
    const inferred = [...(this.#inferredDomainsBySig.get(sig) ?? [])].filter(domain => !hintedInferred?.has(domain))
    if (!inferred.length) return known
    return [...new Set([...known, ...inferred])]
  }

  /** Every host a fetch of `sig` may ask, hints included: the measure of
   *  whether new address knowledge arrived (#noteDomains). */
  #fetchCandidateCount = (sig: string): number =>
    new Set([...(this.#knownDomainsBySig.get(sig) ?? []), ...(this.#inferredDomainsBySig.get(sig) ?? [])]).size

  /**
   * Note a domain as a session-scoped HTTP-direct fetch source. Used by the
   * adopt handoff: the publisher's domain (learned from the swarm at click
   * time) is noted here so a freshly-opened installer — which has observed
   * no mesh responses of its own — still knows where to fetch the adopted
   * content's resources from. A FETCH source, not a trust grant: sha256
   * verification gates acceptance, so this can only speed finding correct
   * bytes. Accepts a host or URL; normalises to a bare host. No-op on empty.
   */
  public noteDomain = (domain: string): void => {
    const host = this.#domainToHost(String(domain ?? ''))
    if (host && !this.#isShellHost(host)) {
      // The adopt handoff names this host again. Local misses that quieted
      // it must not hide the signatures that handoff is about to read.
      this.#clearUnattributedQuiet(host)
      const isNewFetchSource = !this.#sessionKnownDomains.has(host)
      this.#learnHost(host)   // session set + persisted list + service worker
      // A new session-wide fetch source can satisfy ANY pending egg —
      // clear all miss windows + backoff (rare event: adopt handoff, config).
      // Re-announcing an existing source is not new knowledge and must not
      // turn every unresolved signature into an immediate retry.
      if (isNewFetchSource) {
        this.#fetchMissUntil.clear()
        this.#missBackoff.clear()
      }
    }
  }

  /**
   * Record domain attributions for a specific sig — the public face of the
   * address graph's accumulate step. The swarm calls this when a peer's
   * layer event carries a ['domain', …] tag: each visual's layerSig gets
   * attributed to the publisher's advertised host, so an adopt-click can
   * answer getKnownDomains(layerSig) without waiting for a 30401 response.
   * Attribution only — fetch candidates land in Tier 2 and sha256 still
   * gates every byte.
   */
  public noteDomainsForSig = (sig: string, domains: string[]): void => {
    const clean = String(sig ?? '').trim().toLowerCase()
    if (!/^[a-f0-9]{64}$/.test(clean)) return
    this.#noteDomains(clean, Array.isArray(domains) ? domains : [])
  }

  /**
   * WHERE A READ SAW A SIGNATURE, FOR THIS PAGE ONLY (found-hosts.ts). The
   * same sig→host attribution as noteDomainsForSig, so a later fetch of this
   * sig asks there, but the hosts are NOT learned: nothing joins the
   * persisted `hc:known-domains` list (whose 24 places hold the hosts adopts
   * learned), the service worker or `domain:learned`. A model's explore or
   * pool read names dozens of hosts it merely listed; only a host that
   * actually serves bytes is learned, by the fetch that got them.
   */
  public hintDomainsForSig = (sig: string, domains: string[]): void => {
    const clean = String(sig ?? '').trim().toLowerCase()
    if (!/^[a-f0-9]{64}$/.test(clean)) return
    this.#noteDomains(clean, Array.isArray(domains) ? domains : [], false, false)
  }

  /**
   * A LIVE PARTICIPANT HOLDING BYTES IS NEW KNOWLEDGE. The address graph only
   * ever learned from HTTP attribution, so a peer who joined the zone WITH the
   * bytes — the commonest case, and one with no domain to advertise — cleared
   * nothing. Every sig that had already missed stayed on the exponential
   * ladder (60s doubling to 30 min) while the participant who could answer it
   * in one round trip sat right there. That is the whole "tiles trickle in for
   * minutes after someone connects" complaint.
   *
   * Granted ONCE per (pubkey, sig). This is the anti-storm discipline
   * #noteDomains learned the hard way: a re-announce is not new knowledge, and
   * clearing on every heartbeat re-armed consumers that missed again and went
   * round. One claimant buys one prompt retry; a SECOND participant claiming
   * the same sig buys another. Retries therefore scale with distinct claims,
   * never with heartbeats or participant count.
   *
   * Claims also mark the sig as live-peer-backed, which is what lets
   * #resolveRemote race the mesh instead of waiting out the HTTP cascade —
   * except the ones `page.hosted` names: a full entry's own atoms, which its
   * host already serves, are read from the host first and asked of the mesh
   * only after it misses.
   *
   * `page.owner` names the publisher's tiles whose DEEPER pages are only on
   * their device (deep:'owner'): everything read beneath them is asked of the
   * mesh first (#ownerHeld), and the subtree's miss windows re-open when the
   * publisher announces again (at most once per OWNER_REOPEN_MS) or the tile
   * flips to hosted. Leaving `page.owner` out says nothing about it.
   */
  public notePeerLiveness = (
    pubkey: string,
    sigs: readonly string[],
    page: { hosted?: readonly string[]; owner?: readonly string[] } = {},
  ): void => {
    const peer = String(pubkey ?? '').trim().toLowerCase()
    if (!/^[0-9a-f]{64}$/.test(peer)) return
    const clean = (list: unknown): string[] => (Array.isArray(list) ? list : [])
      .map(raw => String(raw ?? '').trim().toLowerCase())
      .filter(sig => SIG_RE.test(sig))
    const named = clean(sigs)
    const owner = Array.isArray(page?.owner) ? clean(page.owner) : null
    if (named.length === 0 && !owner) return
    const hosted = new Set(clean(page?.hosted))

    const woken: string[] = []
    for (const sig of named) {
      this.#noteHolder(sig, peer, 'announced')
      if (hosted.has(sig)) this.#peerClaimedSigs.delete(sig)
      else this.#rememberPeerClaim(this.#peerClaimedSigs, sig)

      const claim = `${peer} ${sig}`
      if (this.#grantedPeerClaims.has(claim)) continue
      this.#rememberPeerClaim(this.#grantedPeerClaims, claim)

      // Only a sig that actually sat in a window is worth waking. delete()
      // returning false means it was never missing, so nothing changed.
      const wasMissing = this.#fetchMissUntil.delete(sig)
      this.#missBackoff.delete(sig)
      if (wasMissing) woken.push(sig)
    }
    if (owner) woken.push(...this.#noteOwnerRoots(peer, named, owner))

    // ONE coalesced wake for the batch. content:arrived forces a full render
    // pass (show-cell #rearmResolveGates), and a joining peer announces a
    // whole page of tiles at once — emitting per sig would force a pass per
    // tile. The gates are re-armed once and the next pass re-asks for
    // everything through the now-informed cascade.
    if (woken.length > 0) {
      this.emitEffect('content:arrived', { sig: woken[0], kind: 'layer' as const })
    }
  }

  /** A publisher's deep:'owner' tiles, as its page names them now. Registers
   *  new ones; re-opens a known one's subtree (at most once per
   *  OWNER_REOPEN_MS — the sharer is back, or still here); and a tile this
   *  publisher names again WITHOUT the mark has finished uploading — its
   *  subtree goes back to the ordinary cascade, windows open. No request is
   *  made here: the windows only let the next read ask again. Returns the sigs
   *  whose window it opened. */
  #noteOwnerRoots = (peer: string, named: readonly string[], owner: readonly string[]): string[] => {
    const now = Date.now()
    const owned = new Set(owner)
    const reopen = new Set<string>()
    const hostedNow = new Set<string>()
    for (const root of owned) {
      const held = this.#ownerRoots.get(root)
      if (!held) {
        remember(this.#ownerRoots, root, { pubkey: peer, seenMs: now, reopenedMs: 0 })
        // A tile already taken is read locally, never through here — learn
        // what lies beneath it now, so its first deeper page asks the mesh.
        if (!this.#ownerScanned.has(root)) {
          void this.#readLocal(root, 'layer').then(bytes => { if (bytes) this.#learnOwnerSubtree(root, bytes) })
        }
        continue
      }
      held.pubkey = peer
      held.seenMs = now
      if (now - held.reopenedMs >= OWNER_REOPEN_MS) { held.reopenedMs = now; reopen.add(root) }
    }
    for (const root of named) {
      const held = this.#ownerRoots.get(root)
      if (!held || owned.has(root) || held.pubkey !== peer) continue
      this.#ownerRoots.delete(root)
      reopen.add(root)
      hostedNow.add(root)
    }
    if (reopen.size === 0) return []
    const opened: string[] = []
    const open = (sig: string): void => {
      if (this.#fetchMissUntil.delete(sig)) opened.push(sig)
      this.#missBackoff.delete(sig)
    }
    for (const root of reopen) open(root)
    for (const [sig, root] of this.#ownerSubtree) {
      if (!reopen.has(root)) continue
      open(sig)
      if (hostedNow.has(root)) this.#ownerSubtree.delete(sig)
    }
    return opened
  }

  /** Read a layer beneath a deep:'owner' tile for the sigs it names, so each
   *  of them is asked of the mesh first too. Once per layer. */
  #learnOwnerSubtree = (sig: string, bytes: Uint8Array): void => {
    const root = this.#ownerRoots.has(sig) ? sig : this.#ownerSubtree.get(sig)
    if (!root || this.#ownerScanned.has(sig) || bytes.byteLength > DEEP_RECORD_MAX_BYTES) return
    remember(this.#ownerScanned, sig, true, OWNER_SUBTREE_MAX)
    let parsed: unknown
    try { parsed = JSON.parse(new TextDecoder().decode(bytes)) } catch { return }
    const refs = new Set<string>()
    this.#collectSigs(parsed, refs)
    for (const ref of refs) {
      if (ref === sig || this.#ownerRoots.has(ref) || this.#ownerSubtree.has(ref)) continue
      remember(this.#ownerSubtree, ref, root, OWNER_SUBTREE_MAX)
    }
  }

  /** Beneath a tile whose sharer said, within OWNER_TTL_MS, that its deeper
   *  pages are only on their device. */
  #ownerHeld = (sig: string): boolean => {
    const root = this.#ownerSubtree.get(sig)
    const held = root ? this.#ownerRoots.get(root) : undefined
    return !!held && Date.now() - held.seenMs < OWNER_TTL_MS
  }

  /** Bounded FIFO insert — these sets are keyed by peer claims, so a long
   *  session in a busy zone must not grow them without limit. Oldest claims
   *  age out; re-hearing an aged-out claim simply grants one more retry. */
  #rememberPeerClaim = (set: Set<string>, key: string): void => {
    if (set.has(key)) return
    set.add(key)
    if (set.size <= ContentBrokerDrone.#PEER_CLAIM_MAX) return
    const oldest = set.values().next().value
    if (oldest !== undefined) set.delete(oldest)
  }

  /** Is some live participant claiming to hold this sig? Drives the parallel
   *  mesh race in #resolveRemote. */
  #isPeerClaimed = (sig: string): boolean => this.#peerClaimedSigs.has(sig)

  /**
   * Ask the swarm for content addressed by sig. Returns the verified
   * bytes when the first valid response arrives, or null on timeout /
   * no responder. Idempotent across concurrent callers for the same
   * sig — they share one in-flight request.
   *
   * Verification: the returned bytes are guaranteed to hash to `sig`
   * (sha256). Malicious or corrupted responses are discarded silently
   * and we keep waiting for a valid one (until timeout).
   *
   * Side effects on success — bytes are written to the local Store at
   * the canonical location for their type so future calls hit the
   * cache and the local participant can now serve the same sig to
   * future requesters.
   */
  public fetchBySig = async (
    sig: string,
    type: ContentType,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  ): Promise<Uint8Array | null> => {
    const s = String(sig ?? '').toLowerCase().trim()
    if (!SIG_RE.test(s)) return null

    // Coalesce concurrent fetches for the same sig — checked BEFORE the
    // miss window so a caller arriving mid-cascade joins the in-flight
    // resolution instead of getting a fast null off a stale miss record.
    const inFlight = this.#pendingFetches.get(s)
    if (inFlight) return inFlight

    // Fast path — already in local store.
    const local = await this.#readLocal(s, type)
    if (local) {
      // A tab that HAS the bytes (the author) stages them on its own host
      // so a witnessing tab can fetch them (the missing half of the swarm
      // byte-path — the mesh carries layer sigs only). Routed through
      // HostSyncService: signed, queued, receipted, self-domain only.
      this.#stageToHost(s, type, local)
      this.#missBackoff.delete(s)   // resolved — reset any prior backoff
      this.#mintOutcome('local', 'ok')
      if (type === 'layer') this.#learnOwnerSubtree(s, local)
      return local
    }

    // THE LANDING PACK (a visitor only — hypercomb-web setup/content-pack.ts):
    // the door's first view arrived as one transfer pack. A member is taken
    // like any fetched bytes — re-hashed against its name, then stored — so a
    // pack can only save round trips, never change what is read.
    const carried = await carriedContent(s)
    if (carried) {
      const accepted = await this.#acceptVerifiedBytes(s, type, carried)
      if (accepted) return accepted
    }

    // MISS WINDOW (egg semantics): a sig the full cascade could not
    // resolve recently answers null instantly instead of re-dialing
    // HTTP (and, for layers, the mesh's multi-second wait) — render
    // passes re-ask for the same missing sig on every synchronize, and
    // without this window each pass re-paid the entire cascade. The
    // window clears when new knowledge arrives (#noteDomains attribution,
    // noteDomain session source) or simply lapses — "not yet delivered",
    // never "failed".
    const missUntil = this.#fetchMissUntil.get(s)
    if (missUntil !== undefined) {
      if (Date.now() < missUntil) return null
      this.#fetchMissUntil.delete(s)
    }

    // Re-check after the async local read — a concurrent caller may have
    // registered the cascade while we were on the OPFS read.
    const raced = this.#pendingFetches.get(s)
    if (raced) return raced

    // Register the WHOLE remote resolution (HTTP cascade + mesh fallback)
    // BEFORE starting it, so every concurrent caller for this sig awaits
    // ONE cascade — previously only the mesh leg coalesced, and N callers
    // for the same missing sig each dialed the full HTTP tier walk.
    const fetchPromise = this.#resolveRemote(s, type, timeoutMs).then((bytes) => {
      if (bytes && type === 'layer') this.#learnOwnerSubtree(s, bytes)
      return bytes
    })
    this.#pendingFetches.set(s, fetchPromise)
    try { return await fetchPromise }
    finally { this.#pendingFetches.delete(s) }
  }

  /** The remote half of fetchBySig — HTTP-direct cascade, then the mesh
   *  fallback for layers. Runs coalesced under #pendingFetches; records
   *  a full-cascade miss (with backoff) when everything comes up empty. */
  #resolveRemote = async (s: string, type: ContentType, timeoutMs: number): Promise<Uint8Array | null> => {
    // BENEATH A deep:'owner' TILE → THE SHARER FIRST. Its upload is still
    // running, so a host cannot have this yet and its probes (up to
    // HTTP_PROBE_TIMEOUT_MS each) would only stand in front of the one
    // participant who can answer. A host is asked after the mesh misses: the
    // upload may have finished since the sharer last said so.
    if ((type === 'layer' || type === 'resource') && this.#ownerHeld(s)) {
      const fromSharer = await this.#fetchOverMesh(s, type, Math.max(timeoutMs, PEER_CLAIMED_MESH_TIMEOUT_MS))
      if (fromSharer) return fromSharer
      const fromHost = await this.#fetchOverHttp(s, type)
      if (fromHost) return fromHost
      this.#noteFetchMiss(s)
      return null
    }

    // LIVE PEER PRESENT → ASK BOTH AT ONCE. The serial cascade (HTTP fully,
    // then mesh) is right when the durable tier is the likely holder, and
    // exactly wrong in a swarm: the bytes are on a participant's disk one
    // round trip away, and the asker spent the HTTP tier walk — up to
    // HTTP_PROBE_TIMEOUT_MS per host against hosts that cannot have a live
    // peer's unpublished bytes — before it ever asked them. Race the two
    // legs and take whichever verifies first; both write through to the same
    // content-addressed slot, so a double win is idempotent.
    if ((type === 'layer' || type === 'resource') && this.#isPeerClaimed(s)) {
      const raced = await this.#raceHostAndMesh(s, type, timeoutMs)
      if (raced) return raced
      this.#noteFetchMiss(s)
      return null
    }

    // HTTP-direct path — try known domains' content endpoints first.
    // Per the layer-only-mesh doctrine, heavy bytes (resources, deps)
    // travel via HTTP exclusively; layers can fall back to mesh.
    // Self-domain + community + mesh-learned domains form the
    // candidate set (see #fetchOverHttp); first verified-bytes wins.
    const fromHttp = await this.#fetchOverHttp(s, type)
    if (fromHttp) return fromHttp

    // Mesh fallback for LAYERS and RESOURCES (Jaime's ruling, 2026-08-20:
    // "all resources must be resolvable at swarm joining time" — a live
    // peer's pictures must paint for the people in the zone with them,
    // host or no host). Layers are tiny ref directories; resources ride
    // the same request/response channel, sha256-verified end to end and
    // bounded by MAX_RESPONSE_BYTES on the serving side, so only what a
    // receiver actually asks for ever moves — this is the REQUEST-driven
    // ship path #publishResource's retirement note reserved, finally lit.
    // The HTTPS hosts remain the durability tier: a live-peer byte dies
    // with the peer's session; a hosted byte outlives it. DEPENDENCIES
    // and bees stay HTTP-only — code keeps the stricter path.
    if (type !== 'layer' && type !== 'resource') {
      this.#noteFetchMiss(s)
      return null
    }

    const bytes = await this.#fetchOverMesh(s, type, timeoutMs)
    if (!bytes) this.#noteFetchMiss(s)
    return bytes
  }

  /** Both legs at once, first verified bytes win. A leg that comes up empty
   *  never settles the race — only both failing does, so a 404-ing host
   *  cannot cancel a live peer who is still reading off disk. The mesh leg
   *  gets PEER_CLAIMED_MESH_TIMEOUT_MS rather than the render default: a
   *  participant answering a whole page of tiles at once is doing an OPFS read
   *  plus a base64 encode per sig, and the tail of that burst does not make a
   *  2s deadline — the sigs that missed it were the ones that then sat on the
   *  60s ladder, which is precisely the observed sparseness.
   *
   *  A HOST THAT WINS ENDS THE MESH LEG (SCALE-2): its subscription closes and
   *  the holders still standing down hear a cancel, instead of the leg holding
   *  its REQ open for the full mesh window and every copy that commits in it
   *  reaching this tab anyway. A leg still waiting for its turn never asks. */
  #raceHostAndMesh = async (
    s: string,
    type: ContentType,
    timeoutMs: number,
  ): Promise<Uint8Array | null> => {
    const meshTimeout = Math.max(timeoutMs, PEER_CLAIMED_MESH_TIMEOUT_MS)
    const meshLeg = new AbortController()
    const legs = [
      this.#fetchOverHttp(s, type).then((bytes) => { if (bytes) meshLeg.abort(); return bytes }),
      this.#fetchOverMesh(s, type, meshTimeout, meshLeg.signal),
    ]
    return new Promise<Uint8Array | null>((resolve) => {
      let settled = false
      let pending = legs.length
      for (const leg of legs) {
        void leg.then((bytes) => {
          if (settled) return
          if (bytes) { settled = true; resolve(bytes); return }
          if (--pending === 0) { settled = true; resolve(null) }
        }).catch(() => {
          if (settled) return
          if (--pending === 0) { settled = true; resolve(null) }
        })
      }
    })
  }

  /**
   * Epoch-ms until which `sig` is negative-cached by the broker's
   * exponential backoff (FETCH_MISS_TTL_MS doubling to MAX_MISS_TTL_MS),
   * or 0 when the sig is not in a miss window. Store consults this so
   * its own fixed negative cache never re-dials a cascade the broker
   * has backed off. Lapsed entries are pruned on read.
   */
  public missUntil = (sig: string): number => {
    const s = String(sig ?? '').toLowerCase().trim()
    const until = this.#fetchMissUntil.get(s)
    if (until === undefined) return 0
    if (Date.now() >= until) { this.#fetchMissUntil.delete(s); return 0 }
    return until
  }

  /**
   * Permit one explicit strict-operation retry now. Render misses retain their
   * exponential backoff; snapshot/export calls use this only after joining any
   * existing probe, because host attribution may have arrived after that probe
   * began. Verification is unchanged — `fetchBySig` still accepts bytes only
   * when their SHA-256 is the requested signature.
   */
  public allowFetchRetry = (sig: string): void => {
    const s = String(sig ?? '').toLowerCase().trim()
    if (!SIG_RE.test(s)) return
    this.#fetchMissUntil.delete(s)
    this.#missBackoff.delete(s)
  }

  /**
   * Fetch the cached visuals for a composedSig from any participant
   * in the swarm. Returns an array of per-pubkey visuals entries —
   * the requester feeds these into their own swarm peer cache so
   * show-cell renders them as if the original publishes had just
   * arrived. Returns null on timeout or no responder.
   *
   * Coalesced like fetchBySig: concurrent callers for the same
   * composedSig share one in-flight broadcast.
   *
   * Unlike layer/resource/dependency, no sha256 verification — the
   * sig isn't a content hash. Trust comes from swarm membership
   * (matching room+secret); content sanitisation happens at the
   * swarm cache injection point, not here.
   */
  public fetchVisualsAt = async (
    composedSig: string,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  ): Promise<readonly CachedVisualsEntry[] | null> => {
    const s = String(composedSig ?? '').toLowerCase().trim()
    if (!SIG_RE.test(s)) return null

    const inFlight = this.#pendingVisuals.get(s)
    if (inFlight) return inFlight

    const fetchPromise = this.#fetchVisualsOverMesh(s, timeoutMs)
    this.#pendingVisuals.set(s, fetchPromise)
    try { return await fetchPromise }
    finally { this.#pendingVisuals.delete(s) }
  }

  /**
   * Adopt a hive (or any subtree) by signature: recursively pull a root
   * layer's transitive closure into the local pool so it renders and
   * serves locally — the daisy-chain mirror (protocol-spec §21.8).
   *
   * This is NOT a bespoke walker — it reuses the existing layer-signature
   * cycle. `fetchBySig` fills each sig (local → HTTP-direct → mesh for
   * layers; HTTP-direct for resources), verifies it against its sha256,
   * and stores it. We expand each layer, recurse into its child layers,
   * and fetch its referenced resources. Once the bytes are in the pool an
   * adopted cell is indistinguishable from a locally-authored one — same
   * machinery, remote source. The root layer fills first (instantly
   * renderable); resources sprout in behind it.
   *
   * Classification from the layer shape:
   *   - children slot (cells / layers / children) → child LAYERS → recurse
   *   - bees slot → skipped: bees are package content the adopter already
   *     has from install (the broker has no 'bee' fetch type by design)
   *   - every other referenced sig → resource leaf → fetchBySig(_, 'resource')
   *
   * Idempotent + dedup via a visited set; fetchBySig's local fast-path
   * makes already-present sigs free. Emits `adopt:progress` as it fills
   * and `adopt:done` at the end (UI can sprout the cell as counts climb).
   * `quiet` keeps that interactive event lane untouched for background
   * materialization jobs that report their own aggregate progress.
   */
  public adopt = async (rootSig: string, opts: { layersOnly?: boolean; deepResources?: boolean; maxResources?: number; silent?: boolean; quiet?: boolean; mirror?: MirrorSink; maxDepth?: number } = {}): Promise<{ layers: number; leaves: number; failed: number; truncated: number; mirrored: number; alreadyMirrored: number; mirrorFailed: number; unresolved: UnresolvedRef[] }> => {
    const root = String(rootSig ?? '').toLowerCase().trim()
    const stats = { layers: 0, leaves: 0, failed: 0, truncated: 0, mirrored: 0, alreadyMirrored: 0, mirrorFailed: 0, unresolved: [] as UnresolvedRef[] }
    if (!SIG_RE.test(root)) return stats
    const visited = new Set<string>()

    // Announce the rootSig + every known source domain BEFORE the walk
    // starts, so DCP can open to that domain's installer section and
    // create a pending row in the same frame. The domains come from the
    // {bytes, domains} address graph we've accumulated from prior mesh
    // responses; if we have no domain attribution for the root yet we
    // emit an empty array and the UI falls back to trusted-domain
    // heuristics (e.g. the operator's self-domain, or "via swarm host").
    //
    // Multiple domains is the normal case — the address graph grows
    // monotonically as more peers attribute the same sig. Letting DCP
    // see the full list means it can pick its preferred mirror, show all
    // sources to the user, and fall back across them if any fail.
    const domains: string[] = this.getKnownDomains(root)
    if (!opts.quiet) this.emitEffect('adopt:meta', { rootSig: root, domains })

    // A TAKE FROM SOMEONE IN THE ROOM ASKS THEM FIRST (2026-10-12, adopt
    // speed — measured: every level of a take walked the HTTP hosts to a 404
    // before the mesh, with a 2 s window, and a 49-tile branch was refused).
    // When a participant's live page names this root, its subtree is read the
    // way a deep:'owner' subtree is: the mesh first with the owner window, a
    // miss retried in seconds. The taker decides this alone — nothing about
    // what anyone shares changes, and a host still answers when the mesh
    // does not.
    if (!this.#ownerRoots.has(root)) {
      const peer = this.#knownHolders(root, true)[0]
      if (peer) {
        remember(this.#ownerRoots, root, { pubkey: peer, seenMs: Date.now(), reopenedMs: 0 })
        if (!this.#ownerScanned.has(root)) {
          const local = await this.#readLocal(root, 'layer')
          if (local) this.#learnOwnerSubtree(root, local)
        }
      }
    }

    const asSigs = (v: unknown): string[] =>
      Array.isArray(v) ? v.map(x => String(x).toLowerCase().trim()).filter(s => SIG_RE.test(s)) : []

    // DEPTH. `maxDepth` stops the descent that many TILE levels below the
    // root (0 = the root alone). A META ENVELOPE is an edge, not a level: it
    // is stepped through at the depth of the tile that holds it. A layer past
    // the limit is neither fetched nor marked visited, so a later full walk
    // over the same visited set would still reach it.
    const maxDepth = typeof opts.maxDepth === 'number' && opts.maxDepth >= 0 ? opts.maxDepth : Infinity

    const walkLayer = async (sig: string, depth = 0): Promise<void> => {
      if (visited.has(sig)) return
      visited.add(sig)
      const started = Date.now()
      // A layer that never answers is the difference between "this hive is
      // still opening" and "this hive will never open", and only the walk can
      // tell them apart. Say so once, per sig, rather than leaving a caller
      // to guess from a spinner that never stops.
      const slow = setTimeout(() => {
        console.warn(`[adopt] still waiting on layer ${sig.slice(0, 12)} after 10s`)
      }, 10_000)
      let bytes: Uint8Array | null = null
      try { bytes = await this.fetchBySig(sig, 'layer') } // fill + verify + store
      finally { clearTimeout(slow) }
      if (!bytes) {
        stats.failed++
        console.warn(`[adopt] unresolved layer ${sig.slice(0, 12)} (${Date.now() - started}ms)`)
        return
      }
      // An ENVELOPE is an edge, not a tile: it is walked through, never
      // counted — the count is what a participant is told they are about to
      // take, and a branch of three read as six.
      let envelope = false
      try { envelope = isMetaEnvelope(JSON.parse(new TextDecoder().decode(bytes))) } catch { /* not JSON — not an envelope */ }
      if (!envelope) stats.layers++
      // Layers are never skipped on the destination's behalf: the walk has to
      // READ one to learn its children, and they are a handful of tiny JSONs
      // (the slim-mesh note below). Only the leaves are worth skipping, and
      // they are where all the bytes are.
      if (opts.mirror) await mirrorOut(sig, bytes, opts.mirror, stats)
      if (!opts.quiet) this.emitEffect('adopt:progress', { sig, ...stats })

      let parsed: Record<string, unknown>
      try { parsed = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown> }
      catch { return } // not a parseable layer — nothing to recurse

      // A child slot holds META ENVELOPES since the Life write boundary; the
      // walk steps through each to the layer it names (adopt-descendants.ts) —
      // stopping at the envelope localized a hive with none of its children.
      const children = [...adoptDescendantsOf(parsed).layers]
      const childSet = new Set(children)

      // Resource leaves — eagerly mirrored UNLESS `layersOnly`. Per the slim-
      // mesh design (resources STREAM on demand: memory→OPFS→host write-through
      // at render time), a fold/adopt that only needs membership pulls just the
      // LAYER closure — a handful of tiny layer JSONs — instead of the branch's
      // hundreds of images. Full adopt (the offline-mirror daisy-chain) still
      // pulls every resource. This is what kept a single content adopt from
      // fetching 350+ files into the hive.
      if (!opts.layersOnly) {
        const bees = new Set(asSigs(parsed['bees'])) // skip — installed package content
        // Every sig the layer references, recursively (covers resources
        // nested in cell properties), minus child layers and bees.
        const referenced = new Set<string>()
        const where = new Map<string, string>()
        this.#collectSigs(parsed, referenced, where)
        await this.#walkResources([...referenced], stats, visited, opts, childSet, bees, { from: sig, where })
      }

      // Siblings walk CONCURRENTLY, bounded. A serial descent costs one
      // network round trip per layer — on a published website that is the
      // whole difference between "opens" and "stares at the background":
      // several hundred layers × RTT, in series, before the first tile can
      // paint. Safe by construction: `visited` is checked and set
      // synchronously at entry (no interleaving can double-walk a sig),
      // fetchBySig already coalesces concurrent fetches for the same sig,
      // bytes are content-addressed and verified, and every stat is a
      // counter. The cap keeps a wide tree from opening hundreds of
      // sockets at once.
      const next = envelope ? depth : depth + 1
      if (next > maxDepth) return
      await inBatches(children, ADOPT_WALK_CONCURRENCY, child => walkLayer(child, next))
    }

    await walkLayer(root)
    // `silent` marks background walks (code inspection, panel downloads) —
    // the shells' adopt:done handlers switch the view to hexagons for a REAL
    // adopt landing, which must not fire for a walk the user never asked to
    // navigate for.
    if (!opts.quiet) this.emitEffect('adopt:done', { root, silent: opts.silent === true, ...stats })
    return stats
  }

  /**
   * Materialize a RESOURCE closure starting from `sigs`. Shared by adopt()'s
   * leaf phase and by callers that start from resource references rather than
   * a layer — pool records (threads, clipboard, manifests) name content that
   * no layer points at, so nothing else would ever pull it local.
   *
   * `deepResources` is what makes a closure whole. A layer is a CONTRACT: it
   * names content by signature. So do many resources — thread manifests hold
   * `contentSig`, install/instruction manifests and presets hold sigs too.
   * Without descent the walk fetches the contracts and stops, which reads as
   * success while the actual bytes stay remote. With it, any fetched resource
   * that parses as a JSON object is re-read for further signatures until the
   * closure is exhausted. Non-JSON bytes (images, binaries) are leaves.
   *
   * Off by default: interactive adopt is deliberately slim, and eager deep
   * pulls are exactly what once dragged 350+ files into a single adopt.
   */
  #walkResources = async (
    seeds: readonly string[],
    stats: { layers: number; leaves: number; failed: number; truncated?: number } & MirrorStats,
    visited: Set<string>,
    opts: { deepResources?: boolean; quiet?: boolean; maxResources?: number; mirror?: MirrorSink },
    skipChildren: ReadonlySet<string> = new Set(),
    skipBees: ReadonlySet<string> = new Set(),
    origin?: { from: string; where: Map<string, string> },
  ): Promise<void> => {
    /** Which record named which signature. Seeds are named by the layer that
     *  referenced them; anything enqueued deeper is named by the record it was
     *  found inside. */
    const namedBy = new Map<string, string>()
    /** Name a failure while there is still room to. */
    const noteUnresolved = (sig: string, from: string, at: string): void => {
      const list = (stats.unresolved ??= [])
      if (list.length >= UNRESOLVED_NAMED_LIMIT) return
      if (list.some(u => u.sig === sig)) return
      list.push({ sig, from, at })
    }
    // depth 0 = named by the layer; depth 1+ = reached through a record. The
    // default path expands depth 0 only, which is the established
    // single-level decoration hop, symmetric with the renderer.
    const queue: Array<{ sig: string; depth: number }> =
      seeds.map(sig => ({ sig, depth: 0 }))
    // Deep descent follows signatures found INSIDE fetched content, and that
    // content can be peer-authored. A hostile or corrupt record naming a huge
    // set of sigs would otherwise turn one backup into an unbounded fetch
    // storm — disk here, and an amplified request fan-out at whatever hosts
    // those sigs resolve against. Bytes are still signature-verified, so this
    // is not about poisoning; it is about being made to do unbounded work.
    const limit = Math.max(1, opts.maxResources ?? DEEP_RESOURCE_LIMIT)
    // Dedupe at PUSH, not just at pop: the same sig named a thousand times
    // would otherwise occupy a thousand queue slots before any of it is
    // recognised as already seen.
    const queued = new Set<string>(queue.map(q => q.sig))
    /** Parts of a `module:drafts` record: held, never descended through. */
    const partsOnly = new Set<string>()
    /** Key path a signature sat under, for anything reached below depth 0. */
    const atBy = new Map<string, string>()
    const enqueue = (sig: string, depth: number, from?: string, at?: string): void => {
      if (visited.has(sig) || queued.has(sig)) return
      if (from && !namedBy.has(sig)) namedBy.set(sig, from)
      if (at && !atBy.has(sig)) atBy.set(sig, at)
      if (queued.size >= limit || depth > DEEP_DEPTH_LIMIT) {
        // Never silently truncate — a dropped reference is content the
        // backup does not hold, and the caller must be able to report the
        // copy as incomplete rather than portable.
        stats.truncated = (stats.truncated ?? 0) + 1
        return
      }
      queued.add(sig)
      queue.push({ sig, depth })
    }

    while (queue.length > 0) {
      const { sig, depth } = queue.shift()!
      if (skipChildren.has(sig) || skipBees.has(sig) || visited.has(sig)) continue
      visited.add(sig)

      // ── Already saved? Then never fetch it. ───────────────────────────
      //
      // Content is immutable and named by the hash of its own bytes, so the
      // destination holding this name IS the complete answer — there is
      // nothing a fetch could add. This is the whole difference between a
      // backup that re-downloads the hive every pass and one that finishes
      // instantly when it is current.
      //
      // The bytes are still needed if the walk has to descend THROUGH this
      // item: a record names further content inside itself. But only a record
      // can do that, and a record is small — so anything bigger than the
      // record ceiling cannot descend and is skipped outright, unread. That
      // matters: reading every already-saved image back off disk on every
      // pass would make a current backup as expensive as a new one.
      const sink = opts.mirror
      let got: Uint8Array | null = null
      if (sink) {
        let size: number | null = null
        try { size = await sink.has(sig) } catch { size = null }
        if (size !== null) {
          stats.leaves++
          stats.alreadyMirrored = (stats.alreadyMirrored ?? 0) + 1
          if (size > DEEP_RECORD_MAX_BYTES) continue
          // ONE BYTE decides it. Only a record can name further content, and a
          // record is JSON — so `{` or `[` is the entire test. Without this the
          // walk read every already-saved item back IN FULL just to discover
          // most of them are images: on a real hive, 10,784 files of which
          // THREE exceed 1 MB, that is re-reading the whole backup to learn
          // nothing. A steady-state pass should cost a stat and a byte.
          let first: Uint8Array | null = null
          try { first = await sink.peek(sig, 1) } catch { first = null }
          const opener = first?.[0]
          // A dependency drafts listing (decoration-closure.ts) names parts too, and is read only as one.
          const listing = partsOnly.has(sig) && opener === DEPENDENCY_DRAFTS_LISTING_HEAD.charCodeAt(0)
          if (opener !== 0x7b /* { */ && opener !== 0x5b /* [ */ && !listing) continue
          try { got = await sink.read(sig) } catch { got = null }
          if (!got) continue
        }
      }

      if (!got) {
        got = await this.fetchBySig(sig, 'resource')
        if (!got) {
          stats.failed++
          noteUnresolved(
            sig,
            namedBy.get(sig) ?? origin?.from ?? '',
            // Depth 0 carries the real key path from the layer. Deeper items
            // were found inside a record, where the path is the record's own
            // shape rather than the layer's — saying so is more honest than
            // inventing a key.
            depth === 0
              ? (origin?.where.get(sig) ?? '')
              : (atBy.get(sig) ?? 'inside a record'),
          )
          continue
        }
        stats.leaves++
        // Write-through: saved the moment it verifies, not after the walk. An
        // interrupted pass therefore keeps everything it reached.
        if (sink) await mirrorOut(sig, got, sink, stats)
      }
      // Per-resource progress, not just per-layer: a one-layer branch with
      // many images otherwise sits silent for the whole resource phase — the
      // UI cue must climb as resources resolve.
      if (!opts.quiet) this.emitEffect('adopt:progress', { sig, ...stats })
      if (partsOnly.has(sig)) {
        // A `module:dependency-drafts` record names one part, its listing
        // (decoration-closure.ts); the parts listed in it are parts too —
        // held, never descended through — and come as a record's parts come.
        for (const n of dependencyDraftsListingParts(got)) { partsOnly.add(n); enqueue(n, depth + 1, sig) }
        continue
      }
      if (depth > 0 && !opts.deepResources) continue
      // A `module:drafts` record (sharing/site-drafts.ts) names its parts, and
      // they are leaves, as the publish closure carries them: a draft root names
      // the trunk it was made over and its folder layer the trunk's other
      // modules, none of which the card's host holds.
      const draftParts = isDraftsRecord(got)

      // Decoration-descent: a decoration record (e.g. a website page) is a
      // resource leaf to #collectSigs, but the content it points at — the
      // HTML body (payload.htmlSig) and every image/stylesheet that body
      // embeds — lives INSIDE the record, not in the layer. Pull it too so
      // the adopted site is self-contained, not a record that 404s its
      // assets. No-op for ordinary resources (decorationClosureSigs → []).
      for (const n of await decorationClosureSigs(got, s => this.fetchBySig(s, 'resource'))) {
        if (draftParts) partsOnly.add(n)
        enqueue(n, depth + 1, sig)
      }

      if (opts.deepResources) {
        // Carry the key path out of the record too: a thread manifest reaching
        // its message body through `turns.[0].contentSig` is exactly the case
        // where knowing the key separates lost content from an identifier.
        const nested = new Map<string, string>()
        for (const s of this.#recordSigs(got, nested)) {
          if (draftParts) partsOnly.add(s)
          enqueue(s, depth + 1, sig, nested.get(s))
        }
      }
    }
  }

  /**
   * Signatures named by a resource that is itself a record. Gated on the bytes
   * parsing as a JSON object so image and binary leaves are never scanned —
   * this must not blind-harvest 64-hex runs out of arbitrary content.
   */
  #recordSigs = (bytes: Uint8Array, where?: Map<string, string>): string[] => {
    if (bytes.byteLength > DEEP_RECORD_MAX_BYTES) return []
    let text: string
    try { text = new TextDecoder().decode(bytes).trim() } catch { return [] }
    if (!text.startsWith('{') && !text.startsWith('[')) return []
    let parsed: unknown
    try { parsed = JSON.parse(text) } catch { return [] }
    if (!parsed || typeof parsed !== 'object') return []
    const out = new Set<string>()
    this.#collectSigs(parsed, out, where)
    return [...out]
  }

  /**
   * Public entry for a resource-rooted closure — used by the portable backup
   * pass, which must reach content named by pool records as well as by layers.
   */
  public adoptResources = async (
    sigs: readonly string[],
    opts: { deepResources?: boolean; quiet?: boolean; maxResources?: number; mirror?: MirrorSink } = {},
  ): Promise<{ leaves: number; failed: number; truncated: number; mirrored: number; alreadyMirrored: number; mirrorFailed: number; unresolved: UnresolvedRef[] }> => {
    const stats = { layers: 0, leaves: 0, failed: 0, truncated: 0, mirrored: 0, alreadyMirrored: 0, mirrorFailed: 0, unresolved: [] as UnresolvedRef[] }
    const seeds = sigs.map(s => String(s ?? '').toLowerCase().trim()).filter(s => SIG_RE.test(s))
    if (seeds.length === 0) {
      return { leaves: 0, failed: 0, truncated: 0, mirrored: 0, alreadyMirrored: 0, mirrorFailed: 0, unresolved: [] }
    }
    await this.#walkResources(seeds, stats, new Set<string>(), opts)
    return {
      leaves: stats.leaves,
      failed: stats.failed,
      truncated: stats.truncated ?? 0,
      mirrored: stats.mirrored ?? 0,
      alreadyMirrored: stats.alreadyMirrored ?? 0,
      mirrorFailed: stats.mirrorFailed ?? 0,
      unresolved: stats.unresolved ?? [],
    }
  }

  /** Recursively collect every 64-hex signature reachable inside a value
   *  (strings, arrays, object values). Used by adopt() to find a layer's
   *  referenced resources wherever they sit, including nested in cell
   *  properties — not just top-level slots. */
  #collectSigs = (
    value: unknown,
    out: Set<string>,
    where?: Map<string, string>,
    path: readonly string[] = [],
  ): void => {
    if (typeof value === 'string') {
      const s = value.toLowerCase()
      if (SIG_RE.test(s)) {
        out.add(s)
        // First mention wins. The KEY is what tells a human whether an
        // unresolvable signature is lost content or was never content at all:
        // `visual.cover` is a picture, `payload.targetSig` is a LOCATION and
        // will never resolve no matter how many hosts are asked.
        if (where && !where.has(s)) where.set(s, path.join('.') || '(root)')
      }
      return
    }
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        this.#collectSigs(value[i], out, where, where ? [...path, `[${i}]`] : path)
      }
      return
    }
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        this.#collectSigs(v, out, where, where ? [...path, k] : path)
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────
  // Internals
  // ─────────────────────────────────────────────────────────────────

  #fetchOverMesh = async (sig: string, type: ContentType, timeoutMs: number, signal?: AbortSignal): Promise<Uint8Array | null> => {
    const mesh = this.#getMesh()
    if (!mesh) return null
    // Only a room is asked: out of one, there is nobody to hear (ASK_LABEL).
    const channel = await this.#roomAskChannel()
    if (!channel) return null
    // A turn among the open mesh asks (MESH_LEGS_MAX); a leg whose host
    // answered while it waited gives its turn up without asking.
    const release = await this.#meshLegTurn(signal)
    if (!release) return null
    if (signal?.aborted) { release(); return null }

    try {
      return await new Promise<Uint8Array | null>((resolve) => {
        let settled = false
        let sub: MeshSubLike | null = null
        // The race's host leg won: close this leg, and tell the holders still
        // standing down — for this ask only (HOST_CANCEL_TAG).
        const onHostWon = (): void => {
          if (settled) return
          if (timer !== null) clearTimeout(timer)
          cleanup()
          void this.#publishCancel(sig, true)
          resolve(null)
        }
        const cleanup = (): void => {
          if (settled) return
          settled = true
          signal?.removeEventListener('abort', onHostWon)
          release()
          try { sub?.close() } catch { /* ignore */ }
        }

        // Subscribe to responses on this sig's channel BEFORE publishing
        // the request — if the responder is fast (local fanout from a
        // co-resident broker, or sub-100ms relay round-trip) we don't
        // want to race past the EVENT and miss it.
        // Chunk runs in flight, per responder. A run completes when every index
        // 0..n-1 is present; the concatenation is then verified exactly like a
        // single-event response. Runs from different responders never mix.
        const runs = new Map<string, { n: number; parts: Map<number, Uint8Array>; bytes: number }>()
        const startedAt = Date.now()
        let timer: ReturnType<typeof setTimeout> | null = null
        const armTimer = (ms: number): void => {
          if (timer !== null) clearTimeout(timer)
          timer = setTimeout(() => {
            if (settled) return
            this.#mintOutcome('mesh', 'timeout')
            cleanup()
            resolve(null)
          }, Math.max(100, ms))
        }
        const accept = (bytes: Uint8Array, attributed: string[]): void => {
          void this.#acceptVerifiedBytes(sig, type, bytes).then((ok) => {
            // Bytes that failed verification do NOT resolve — keep waiting; some
            // other (honest) responder may still answer before the timeout. We
            // also don't cancel — other peers may still legitimately need to send.
            // A leg the host already won keeps the bytes (stored above) and
            // says nothing more.
            if (!ok || settled) return
            // Branch-closure attribution (§21.14) for MESH-fetched layers too —
            // the HTTP path already does this (#fetchOverHttp), and skipping it
            // here left every ref inside a mesh-delivered layer without a host,
            // so the branch's resources could never HTTP-resolve.
            if (type === 'layer') {
              for (const d of attributed) {
                const host = this.#domainToHost(d)
                if (host) this.#attributeClosure(ok, host, sig)
              }
            }
            // Cooperative-cancellable broadcast: signal that the sig
            // is satisfied so other in-flight preparers abort before
            // committing duplicate bandwidth. Fire-and-forget — we
            // don't await; the fetch itself resolves immediately.
            void this.#publishCancel(sig)
            if (timer !== null) clearTimeout(timer)
            cleanup()
            resolve(ok)
          })
        }

        sub = mesh.subscribe(sig, (evt) => {
          if (settled) return
          if (Number(evt.event?.kind) !== KIND_FETCH_RESPONSE) return
          const pubkey = String(evt.event?.pubkey ?? '').toLowerCase()
          if (!pubkey) return  // local fanout (our own publish), pre-sign — skip
          if (this.#myPubkey && pubkey === this.#myPubkey) return  // our own echo
          const typeTag = evt.event?.tags?.find(t => t[0] === 't')?.[1]
          if (typeTag !== type) return  // wrong content kind

          // Accumulate domain attributions regardless of whether the bytes
          // verify. The address graph is informational — a domain that
          // responded once for this sig is worth recording even if their
          // particular byte payload was malformed.
          const attributed = this.#extractDomains(evt)
          this.#noteDomains(sig, attributed)

          const b64 = String(evt.event?.content ?? '')
          if (!b64) return
          let part: Uint8Array
          try { part = base64ToBytes(b64) } catch { return }
          if (part.byteLength === 0 || part.byteLength > CHUNK_BYTES) return

          const chunkTag = evt.event?.tags?.find(t => t[0] === 'c')?.[1]
          if (!chunkTag) { accept(part, attributed); return }   // a single-event response

          const m = /^(\d+)\/(\d+)$/.exec(chunkTag)
          if (!m) return
          const i = Number(m[1]), n = Number(m[2])
          if (!(n >= 2 && i >= 0 && i < n) || (n - 1) * CHUNK_BYTES > MAX_RESPONSE_BYTES) return
          let run = runs.get(pubkey)
          if (!run || run.n !== n) { run = { n, parts: new Map(), bytes: 0 }; runs.set(pubkey, run) }
          if (run.parts.has(i)) return
          run.parts.set(i, part)
          run.bytes += part.byteLength
          if (run.bytes > MAX_RESPONSE_BYTES) { runs.delete(pubkey); return }
          // Progress keeps the clock alive — a large run must not lose to a
          // deadline sized for a single event — inside the hard assembly bound.
          armTimer(Math.min(Math.max(timeoutMs, 5_000), Math.max(100, MESH_ASSEMBLY_MAX_MS - (Date.now() - startedAt))))
          if (run.parts.size < n) return
          const whole = new Uint8Array(run.bytes)
          let at = 0
          for (let k = 0; k < n; k++) { const c = run.parts.get(k)!; whole.set(c, at); at += c.byteLength }
          runs.delete(pubkey)
          accept(whole, attributed)
        })

        signal?.addEventListener('abort', onHostWon, { once: true })

        // Ask the room.
        void this.#ask(channel, KIND_FETCH_REQUEST, [
          ['d', sig],
          ['t', type],
        ])

        // Timeout safety net.
        armTimer(timeoutMs)
      })
    } finally { release() }
  }

  /** Wait for a turn among the open mesh asks. Resolves the turn's release
   *  (call it exactly once — it is idempotent) or null when `signal` aborted
   *  first. The newest waiter goes next. */
  #meshLegTurn = (signal?: AbortSignal): Promise<(() => void) | null> => {
    const grant = (): (() => void) => {
      this.#meshLegs++
      let released = false
      return () => {
        if (released) return
        released = true
        this.#meshLegs--
        this.#meshLegWaiters.pop()?.()
      }
    }
    if (signal?.aborted) return Promise.resolve(null)
    if (this.#meshLegs < MESH_LEGS_MAX) return Promise.resolve(grant())
    return new Promise((resolve) => {
      const start = (): void => {
        signal?.removeEventListener('abort', drop)
        resolve(grant())
      }
      const drop = (): void => {
        const at = this.#meshLegWaiters.indexOf(start)
        if (at >= 0) this.#meshLegWaiters.splice(at, 1)
        resolve(null)
      }
      signal?.addEventListener('abort', drop, { once: true })
      this.#meshLegWaiters.push(start)
    })
  }

  #fetchVisualsOverMesh = async (composedSig: string, timeoutMs: number): Promise<readonly CachedVisualsEntry[] | null> => {
    const mesh = this.#getMesh()
    if (!mesh) return null
    const channel = await this.#roomAskChannel()
    if (!channel) return null

    return new Promise<readonly CachedVisualsEntry[] | null>((resolve) => {
      let settled = false
      const cleanup = (): void => {
        if (settled) return
        settled = true
        try { sub?.close() } catch { /* ignore */ }
      }

      // Subscribe to responses on the composedSig channel BEFORE
      // publishing the request — same fast-path concern as the
      // content-by-sig flow above.
      const sub: MeshSubLike = mesh.subscribe(composedSig, (evt) => {
        if (settled) return
        if (Number(evt.event?.kind) !== KIND_FETCH_RESPONSE) return
        const pubkey = String(evt.event?.pubkey ?? '').toLowerCase()
        if (!pubkey) return  // local fanout, pre-sign
        if (this.#myPubkey && pubkey === this.#myPubkey) return  // self-echo
        const typeTag = evt.event?.tags?.find(t => t[0] === 't')?.[1]
        if (typeTag !== 'visuals') return

        // Accumulate domain attributions from visuals responses too —
        // a peer who can serve visuals for this location is worth
        // remembering as a future address.
        this.#noteDomains(composedSig, this.#extractDomains(evt))

        const b64 = String(evt.event?.content ?? '')
        if (!b64) return
        try {
          const bytes = base64ToBytes(b64)
          const decoded = new TextDecoder().decode(bytes)
          const parsed = JSON.parse(decoded)
          if (!Array.isArray(parsed)) return
          // Each entry is a peer's ORIGINAL signed layer event: the mesh's
          // admission seam judges it exactly as it would at relay ingress
          // (T2 — one verification, one place). An entry that fails is a
          // responder's word about another key, and is not taken. An older
          // responder's bare shape (no sig, H3) carries nothing to judge, so
          // from it only the responder's OWN entry is taken: the 30401 that
          // carried it is that key's signed word, verified at the seam.
          const entries: CachedVisualsEntry[] = []
          let refused = 0
          for (const raw of parsed) {
            if (!raw || typeof raw !== 'object') continue
            const pk = String(raw.pubkey ?? '').toLowerCase()
            if (!/^[0-9a-f]{64}$/.test(pk)) continue
            const content = typeof raw.content === 'string' ? raw.content : ''
            const createdAt = Number(raw.created_at ?? 0)
            const tags = Array.isArray(raw.tags) ? raw.tags : []
            const sig = typeof raw.sig === 'string' ? raw.sig : ''
            if (sig) {
              const verdict = mesh.admit?.(raw)
              if (!verdict?.ok || !verdict.signed || Number(raw.kind) !== SWARM_LAYER_KIND) { refused++; continue }
              entries.push({ id: String(raw.id), pubkey: pk, kind: SWARM_LAYER_KIND, content, created_at: createdAt, tags, sig })
              continue
            }
            if (pk !== pubkey) { refused++; continue }
            entries.push({ pubkey: pk, content, created_at: createdAt, tags })
          }
          if (refused > 0 && verboseOn()) console.info(`[content-broker] recovery answer from ${pubkey.slice(0, 8)}: ${refused} carried entr${refused === 1 ? 'y' : 'ies'} not admitted`)
          if (entries.length === 0) return
          // Cooperative cancellation for visuals too — signal that this
          // composedSig has been resolved so other peers preparing
          // visuals responses can abort.
          void this.#publishCancel(composedSig)
          cleanup()
          resolve(entries)
        } catch { /* malformed — keep waiting for another responder */ }
      })

      // Ask the room.
      void this.#ask(channel, KIND_FETCH_REQUEST, [
        ['d', composedSig],
        ['t', 'visuals'],
      ])

      setTimeout(() => {
        if (settled) return
        cleanup()
        resolve(null)
      }, Math.max(100, timeoutMs))
    })
  }

  /**
   * Verify a response payload against the requested sig and, on
   * success, persist to the local Store at the canonical location for
   * its type. Returns the bytes (verified) on hit, null on mismatch.
   */
  #acceptResponseBytes = async (sig: string, type: ContentType, b64: string): Promise<Uint8Array | null> => {
    let bytes: Uint8Array
    try { bytes = base64ToBytes(b64) } catch { return null }
    return this.#acceptVerifiedBytes(sig, type, bytes)
  }

  /** Verify assembled bytes against `sig` and persist them. Returns the bytes
   *  on a hash match, null on mismatch or an out-of-bounds size. */
  #acceptVerifiedBytes = async (sig: string, type: ContentType, bytes: Uint8Array): Promise<Uint8Array | null> => {
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_RESPONSE_BYTES) return null

    const computed = await sha256Hex(bytes)
    if (computed !== sig) {
      console.warn('[content-broker] response sig mismatch — discarding', {
        requested: sig.slice(0, 12),
        actual: computed.slice(0, 12),
        type,
      })
      this.#mintOutcome('mesh', 'mismatch')
      return null
    }

    // Persist to local store so subsequent reads are cache hits and
    // we can serve this sig to future requesters.
    await this.#persistLocal(sig, type, bytes)

    this.emitEffect('broker:fetched', { sig, type, bytes: bytes.byteLength })
    this.#mintOutcome('mesh', 'ok')
    return bytes
  }


  /** Persist verified bytes to the local Store at the canonical location for
   *  their type, so subsequent reads (getLayerBySig, the render path, and
   *  re-serving to peers) are cache hits. Best-effort — on failure the caller
   *  still returns the bytes.
   *
   *  Shared by BOTH fetch paths: the mesh response (#acceptResponseBytes) AND
   *  the HTTP-direct path (#fetchOverHttp). The HTTP path historically skipped
   *  persistence, so an HTTP-fetched LAYER was returned (and counted as
   *  adopted) but never landed in the local layer store getLayerBySig reads
   *  (a flat-root sig file now; the legacy `__layers__` pool back then) — so
   *  adopted content silently failed to commit into the hive ("adopt allowed
   *  but not saved in solo"). The fetchBySig contract is "bytes are written
   *  to the local Store on success"; both paths honor it. */
  #persistLocal = async (sig: string, type: ContentType, bytes: Uint8Array): Promise<void> => {
    const store = this.#getStore()
    try {
      if (type === 'layer' && store?.writeLayerBytes) {
        await store.writeLayerBytes(sig, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
      } else if (type === 'resource' && store?.putResource) {
        await store.putResource(new Blob([bytes as BlobPart]))
      } else if (type === 'dependency') {
        if (store?.writeDependencyBytes) await store.writeDependencyBytes(sig, bytes)
        else await this.#writeDependencyBytes(sig, bytes)
      } else if (type === 'bee' && store?.writeBeeBytes) {
        await store.writeBeeBytes(sig, bytes)
      }
    } catch (err) {
      console.warn('[content-broker] persist failed (still returning bytes)', { sig: sig.slice(0, 12), type, err })
    }
  }

  /**
   * Read the local copy of a sig at the canonical location for its
   * type. Returns the bytes on hit, null when absent. Used both as
   * the fast-path in fetchBySig and as the responder's lookup when
   * handling inbound requests.
   */
  #readLocal = async (sig: string, type: ContentType): Promise<Uint8Array | null> => {
    const store = this.#getStore()
    if (!store) return null
    try {
      if (type === 'layer') {
        // THE BYTES A SIG NAMES, NEVER WHAT THEY POINT AT. A child slot holds
        // a META ENVELOPE; getLayerBytes follows it to the inner layer, so a
        // responder answering an envelope sig sent bytes that hash to the
        // inner layer instead — every asker discarded them as a mismatch,
        // and a branch adopt over the mesh resolved its root and not one
        // child (drive-swarm-adopt-branch: failed 3/3). The asker steps
        // through the envelope itself (adopt-descendants.ts).
        if (store.getLayerLocalBytes) return (await store.getLayerLocalBytes(sig)) ?? null
        if (store.getLayerBytes) return (await store.getLayerBytes(sig)) ?? null
        if (store.getLayerPoolBytes) return (await store.getLayerPoolBytes(sig)) ?? null
        return null
      }
      if (type === 'resource') {
        // Pure-local read ONLY — getResourceLocal never falls back to the
        // host. Calling getResource here would re-enter the broker
        // (getResource → #fetchResourceFromHost → fetchBySig → #readLocal)
        // and deadlock on the coalesced pending fetch.
        const blob = store.getResourceLocal ? await store.getResourceLocal(sig) : null
        if (!blob) return null
        return new Uint8Array(await blob.arrayBuffer())
      }
      if (type === 'dependency') {
        return store.getDependencyBytes
          ? await store.getDependencyBytes(sig)
          : await this.#readDependencyBytes(sig)
      }
      if (type === 'bee') {
        return store.getBeeBytes ? await store.getBeeBytes(sig) : null
      }
    } catch { /* fall through */ }
    return null
  }

  // Dependencies live in the sign('dependencies') pool at the OPFS
  // root. Store doesn't expose a typed accessor for them yet, so we
  // address the pool here — Store's pre-opened handle when available
  // (it auto-retargets with Store), else the derived pool address.
  // Read-only and write paths are kept local so a future
  // Store.getDependencyBytes refactor only needs to replace these
  // helpers.

  #dependencyPool = async (create: boolean): Promise<FileSystemDirectoryHandle | null> => {
    const store = this.#getStore()
    if (store?.dependencies) return store.dependencies
    const root = store?.opfsRoot
    if (!root) return null
    try {
      return await root.getDirectoryHandle(await poolSignature('dependencies'), { create })
    } catch { return null }
  }

  #readDependencyBytes = async (sig: string): Promise<Uint8Array | null> => {
    const pool = await this.#dependencyPool(false)
    if (pool) {
      try {
        const handle = await pool.getFileHandle(sig, { create: false })
        const file = await handle.getFile()
        return new Uint8Array(await file.arrayBuffer())
      } catch { /* pool miss — fall through to the legacy drain source */ }
    }
    // LEGACY read fallback (drain window only): `__dependencies__` is
    // opened WITHOUT create so the dir stays gone once Store's
    // self-cleaning absorb has drained and removed it.
    const root = this.#getStore()?.opfsRoot
    if (!root) return null
    try {
      const legacy = await root.getDirectoryHandle(LEGACY_DIRECTORIES.dependencies, { create: false })
      const handle = await legacy.getFileHandle(sig, { create: false })
      const file = await handle.getFile()
      return new Uint8Array(await file.arrayBuffer())
    } catch { return null }
  }

  #writeDependencyBytes = async (sig: string, bytes: Uint8Array): Promise<void> => {
    // Writes target the sign('dependencies') pool ONLY — never the
    // legacy dir (a legacy write would split-brain freshly fetched
    // bytes away from the pool the loaders read).
    const pool = await this.#dependencyPool(true)
    if (!pool) return
    try {
      const handle = await pool.getFileHandle(sig, { create: true })
      const w = await handle.createWritable()
      try { await w.write(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer) }
      finally { await w.close() }
    } catch { /* best-effort */ }
  }

  // ─────────────────────────────────────────────────────────────────
  // Responder path
  // ─────────────────────────────────────────────────────────────────

  /** Listen where this tab's room asks (#syncAskChannel), and follow every
   *  change of room, secret or membership. Runs once, at boot, as soon as
   *  the mesh is registered. */
  #subscribeBroadcastWithRetry = (attempts: number): void => {
    // The page is gone (a closed window, a test's torn-down document): nothing left to wait for.
    if (typeof window === 'undefined') return
    const mesh = this.#getMesh()
    if (!mesh?.subscribe) {
      if (attempts >= 50) return
      setTimeout(() => this.#subscribeBroadcastWithRetry(attempts + 1), 100)
      return
    }
    if (this.#askWired) return
    this.#askWired = true
    // A microtask later, so membership.ts has already taken the same effect.
    const resync = (): void => { queueMicrotask(() => void this.#syncAskChannel()) }
    EffectBus.on('mesh:public-changed', resync)
    EffectBus.on('mesh:room', resync)
    EffectBus.on('mesh:secret', resync)
    // Another meeting point is another room: its ask channel is another one.
    // A point can also move with no zone announcement (a relay list changed
    // under a joined tab — /domain): the mesh says its connection again, and
    // a tab that only SERVES (asks nothing itself) follows the room there.
    // A key comparison when nothing moved.
    EffectBus.on('mesh:zone', resync)
    EffectBus.on('mesh:connection', resync)
    const ioc = (window as { ioc?: { whenReady?: (k: string, cb: (v: unknown) => void) => void } }).ioc
    for (const key of [ROOM_STORE_KEY, SECRET_STORE_KEY]) {
      ioc?.whenReady?.(key, (store) => { (store as EventTarget | undefined)?.addEventListener?.('change', resync) })
    }
    // The page this tab stands on is in the room: what it names, this tab
    // answers first (#standDownDelayMs).
    EffectBus.on<{ segments?: unknown }>('swarm:page-announced', (p) => { void this.#noteOwnPage(p?.segments) })
    resync()
  }

  /** Remember the sigs this tab's own word for a page names — read back from
   *  the mesh's cache of what it published there, so nothing new is asked. */
  #noteOwnPage = async (segments: unknown): Promise<void> => {
    if (!Array.isArray(segments)) return
    const swarm = window.ioc?.get?.(SWARM_DRONE_KEY) as { composeSigForSegments?: (s: readonly string[]) => Promise<string> } | undefined
    let at = ''
    try { at = String(await swarm?.composeSigForSegments?.(segments.map(String)) ?? '') } catch { return }
    if (!SIG_RE.test(at)) return
    for (const item of this.#getMesh()?.getNonExpired?.(at) ?? []) {
      const event = item.event
      if (Number(event?.kind) !== SWARM_LAYER_KIND) continue
      // Unsigned (this tab's own fanout) or signed by this tab — never a peer's.
      const pubkey = String(event?.pubkey ?? '').toLowerCase()
      if (pubkey && pubkey !== this.#myPubkey) continue
      let visuals: unknown
      try { visuals = (JSON.parse(String(event?.content ?? '')) as { visuals?: unknown }).visuals } catch { continue }
      if (!Array.isArray(visuals)) continue
      const now = Date.now()
      const entries = visuals.filter((v): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v))
      for (const sig of visualArtifactSigs(entries)) remember(this.#ownAnnouncedMs, sig, now)
      return   // newest first: this is the page's current word
    }
  }

  #announcedHere = (sig: string): boolean => {
    const at = this.#ownAnnouncedMs.get(sig)
    return at !== undefined && Date.now() - at < OWN_ANNOUNCED_TTL_MS
  }

  /** A participant holds `sig`: its page names it, or its cancel said it took it. */
  #noteHolder = (sig: string, pubkey: string, how: 'announced' | 'took'): void => {
    if (this.#myPubkey && pubkey === this.#myPubkey) return
    let holders = this.#holdersBySig.get(sig)
    if (!holders) { holders = new Map(); remember(this.#holdersBySig, sig, holders) }
    const known = holders.get(pubkey) ?? { announced: 0, took: 0 }
    known[how] = Date.now()
    remember(holders, pubkey, known, HOLDERS_PER_SIG_MAX)
  }

  /** The other participants known to hold `sig` lately — only those whose
   *  page names it, when `announcedOnly`. */
  #knownHolders = (sig: string, announcedOnly: boolean): string[] => {
    const holders = this.#holdersBySig.get(sig)
    if (!holders) return []
    const cutoff = Date.now() - HOLDER_TTL_MS
    const out: string[] = []
    for (const [pubkey, known] of holders) {
      if (Math.max(known.announced, known.took) < cutoff) { holders.delete(pubkey); continue }
      if (announcedOnly ? known.announced >= cutoff : true) out.push(pubkey)
    }
    return out
  }

  /** This tab's room ask channel: sign('broker:fetch\0room\0secret\0point')
   *  while it is joined to a room, else ''. Derived once per room, secret and
   *  meeting point (the relay this tab dials — the mesh's swarmHost). */
  #roomAskChannel = (): Promise<string> => {
    if (!isJoinedHere()) return Promise.resolve('')
    const credential = (key: string): string => {
      try { return String((window.ioc?.get?.(key) as { value?: unknown } | undefined)?.value ?? '').trim() } catch { return '' }
    }
    const room = credential(ROOM_STORE_KEY)
    const secret = credential(SECRET_STORE_KEY)
    if (!room || !secret) return Promise.resolve('')
    const key = roomPreimage(room, secret, this.#getMesh()?.swarmHost?.() ?? '')
    // No host named: no room, so no ask channel (there is no default host).
    if (!key) return Promise.resolve('')
    if (this.#askDerivation?.key !== key) {
      // A room that moved under an ask (a relay list changed with no zone
      // announcement) is listened for where it is now, too.
      const moved = this.#askDerivation !== null
      this.#askDerivation = { key, channel: sha256Hex(new TextEncoder().encode(`${ASK_LABEL}\0${key}`)).catch(() => '') }
      if (moved) queueMicrotask(() => void this.#syncAskChannel())
    }
    return this.#askDerivation.channel
  }

  /** Point the ask subscriptions at this tab's room: its channel and, for
   *  the drain, the word. Out of a room, neither. The newest call wins. */
  #syncAskChannel = async (): Promise<void> => {
    const mesh = this.#getMesh()
    if (!mesh?.subscribe) return
    const gen = ++this.#askSyncGen
    const channel = await this.#roomAskChannel()
    if (gen !== this.#askSyncGen) return
    if (channel === this.#askChannel && (!channel || this.#askSub)) return
    try { this.#askSub?.close() } catch { /* already closed */ }
    this.#askSub = null
    this.#askChannel = channel
    if (!channel) {
      try { this.#legacyAskSub?.close() } catch { /* already closed */ }
      this.#legacyAskSub = null
      this.#olderAskersSeenMs.clear()
      return
    }
    this.#askSub = mesh.subscribe(channel, (evt) => void this.#handleBroadcast(evt))
    this.#legacyAskSub ??= mesh.subscribe(LEGACY_ASK_WORD, (evt) => this.#onLegacyAsk(evt))
  }

  /** An event on the drained word. A copy a current build ALSO sent on the
   *  room channel is skipped — it was heard there; anything else is an older
   *  build, remembered so this tab asks where that build listens. */
  #onLegacyAsk = (evt: MeshEvtLike): void => {
    const tags = evt.event?.tags ?? []
    if (tags.some(t => t[0] === ROOM_COPY_TAG[0] && t[1] === ROOM_COPY_TAG[1])) return
    const pubkey = String(evt.event?.pubkey ?? '').toLowerCase()
    if (/^[0-9a-f]{64}$/.test(pubkey) && pubkey !== this.#myPubkey) this.#olderAskersSeenMs.set(pubkey, Date.now())
    void this.#handleBroadcast(evt)
  }

  /** Has an older build asked on the drained word in this room lately? */
  #olderBuildsAsking = (): boolean => {
    const cutoff = Date.now() - OLDER_ASKER_TTL_MS
    for (const [pubkey, seen] of this.#olderAskersSeenMs) if (seen < cutoff) this.#olderAskersSeenMs.delete(pubkey)
    return this.#olderAskersSeenMs.size > 0
  }

  /** Ask the room on its channel — and on the drained word, marked, only
   *  while an older build has been heard asking there (see DRAIN). */
  #ask = (channel: string, kind: number, tags: string[][]): Promise<unknown> => {
    const mesh = this.#getMesh()
    if (!mesh?.publish) return Promise.resolve()
    const sent: Promise<unknown>[] = [mesh.publish(kind, channel, '', tags)]
    if (this.#olderBuildsAsking()) sent.push(mesh.publish(kind, LEGACY_ASK_WORD, '', [...tags, ROOM_COPY_TAG]))
    return Promise.all(sent)
  }

  // Dispatch inbound broadcast events by kind. Requests get handled
  // by #handleFetchRequest; cancel signals update #cancelledSigs so
  // any preparation-in-flight aborts before publishing duplicate bytes.
  #handleBroadcast = async (evt: MeshEvtLike): Promise<void> => {
    const kind = Number(evt.event?.kind)
    this.#noteZonePeer(evt)
    if (kind === KIND_FETCH_REQUEST) return void this.#handleFetchRequest(evt)
    if (kind === KIND_FETCH_CANCEL)  return void this.#handleFetchCancel(evt)
  }

  /** Crowd estimate, observed rather than configured. Every request and cancel
   *  on the broadcast channel is signed, so the distinct pubkeys seen there
   *  recently ARE the set of participants currently exchanging bytes. Used
   *  only to spread responses (#standDownDelayMs); never to gate anything. */
  #noteZonePeer = (evt: MeshEvtLike): void => {
    const pubkey = String(evt.event?.pubkey ?? '').trim().toLowerCase()
    if (!/^[0-9a-f]{64}$/.test(pubkey)) return
    if (this.#myPubkey && pubkey === this.#myPubkey) return
    this.#zonePeersSeenMs.set(pubkey, Date.now())
  }

  /**
   * How long THIS participant stands down before committing bytes for `sig`,
   * so P holders of the same bytes do not all publish a copy.
   *
   * The cooperative cancel already exists, but it is published only once the
   * ASKER has verified bytes — so any holder that reaches its publish inside
   * that round trip sends a full copy anyway. At two participants that is
   * harmless; at nine it was nine redundant multi-hundred-KB events per sig
   * (measured by drive-swarm-scale: every holder published, 9/9), which is
   * the bandwidth wall a large swarm hits.
   *
   * DETERMINISTIC, NOT RANDOM. A random wait inside a crowd-sized window was
   * tried first and converged nothing: the window (tens of ms) was shorter
   * than the cancel's own round trip (~250ms locally, more over the
   * internet), so everyone had already committed. Instead each holder ranks
   * itself among the participants it has seen on the broadcast channel by
   * mixing (sig, pubkey) into an ordering key, and waits rank × STAND_DOWN_SLOT_MS:
   *
   *   - rank 0 waits NOTHING, so the first copy is as fast as it ever was —
   *     responsiveness is untouched, whatever the crowd size;
   *   - every later rank waits at least one full cancel round trip, sees the
   *     cancel, and stands down. Two holders whose views of the crowd differ
   *     may both take rank 0 — that costs one extra copy, never a missing one.
   *
   * Alone (nobody else seen): rank 0, zero wait — a quiet swarm pays nothing.
   *
   * RANKED AMONG HOLDERS, NOT THE ROOM (SCALE-2). Ranking every member put a
   * sole holder in a crowd at rank ≥ 2 most of the time — the author of a
   * fresh picture waited 700 ms while everyone looked at an empty tile. So:
   *   - a sig this tab's own page names: its author answers first (ranked only
   *     among the other pages that name it — alone, at once);
   *   - a sig another live page names: that page's author answers first, this
   *     tab after both slots, only if no cancel came;
   *   - otherwise ranked among the participants known to hold it (a cancel
   *     says its sender took it), or, knowing none, among the room as before.
   */
  #standDownDelayMs = (sig: string, asker = ''): number => {
    if (!this.#myPubkey) return 0
    // THE ASKER IS NEVER A RIVAL (2026-10-12, adopt speed): it asked because
    // it does not hold the sig, so ranking against it only delayed the one
    // copy it waits for — 350–700 ms per answer in a two-person room, on
    // every step of a take.
    const others = (list: readonly string[]): string[] => list.filter(p => p !== asker)
    const announcers = others(this.#knownHolders(sig, true))
    if (this.#announcedHere(sig)) return this.#tierAmong(sig, announcers)
    if (announcers.length > 0) return MAX_STAND_DOWN_SLOTS * STAND_DOWN_SLOT_MS
    const holders = others(this.#knownHolders(sig, false))
    return this.#tierAmong(sig, holders.length > 0 ? holders : others(this.#zonePeers()))
  }

  /** This tab's stand-down tier among `others` for `sig`. */
  #tierAmong = (sig: string, others: readonly string[]): number => {
    if (others.length === 0 || !this.#myPubkey) return 0
    const mine = standDownScore(sig, this.#myPubkey)
    let rank = 0
    for (const p of others) if (standDownScore(sig, p) < mine) rank++
    // TIERS, NOT A LADDER. rank × slot stacked past the asker's own mesh
    // window in a crowd of nine (the sole holder ranked fifth waited 2s and
    // the asker had already given up — measured: cold fetches went from
    // ~200ms to null). Three tiers keep the worst wait at two slots: the
    // lowest-ranked holder answers at once, the next after one cancel round
    // trip, everyone else after two. Only if BOTH of the two lowest-ranked
    // participants are non-holders does the crowd publish together — a
    // bounded number of extra copies, never a missing answer.
    return Math.min(rank, MAX_STAND_DOWN_SLOTS) * STAND_DOWN_SLOT_MS
  }

  /** The other participants seen on the broadcast channel recently. */
  #zonePeers = (): string[] => {
    const cutoff = Date.now() - ZONE_PEER_TTL_MS
    for (const [pubkey, seen] of this.#zonePeersSeenMs) {
      if (seen < cutoff) this.#zonePeersSeenMs.delete(pubkey)
    }
    return [...this.#zonePeersSeenMs.keys()]
  }

  // Record a cancel signal. The sig tag identifies which fetch has
  // already been satisfied; any in-flight preparation for that sig
  // should now abort. Stored with a TTL so the entry self-cleans.
  #handleFetchCancel = (evt: MeshEvtLike): void => {
    const pubkey = String(evt.event?.pubkey ?? '').toLowerCase()
    if (!pubkey) return  // local fanout of our own publish — no need to act on it
    if (this.#myPubkey && pubkey === this.#myPubkey) return  // self-echo

    const sigTag = evt.event?.tags?.find(t => t[0] === 'd')?.[1]
    if (!sigTag || !SIG_RE.test(sigTag)) return

    const viaHost = (evt.event?.tags ?? []).some(t => t[0] === HOST_CANCEL_TAG[0] && t[1] === HOST_CANCEL_TAG[1])
    this.#noteCancelled(sigTag, viaHost)
    // Whoever cancels has the bytes now.
    this.#noteHolder(sigTag, pubkey, 'took')
  }

  /** A cancel for `sig`, heard or sent. Answers in preparation stand down
   *  either way. One that came over the mesh also means the relay holds an
   *  answer a later asker replays (#satisfiedAtMs); one a host satisfied
   *  holds answers back only while the holders of this ask stand down. */
  #noteCancelled = (sig: string, viaHost: boolean): void => {
    const until = Date.now() + (viaHost ? HOST_CANCEL_TTL_MS : CANCEL_TTL_MS)
    if ((this.#cancelledSigs.get(sig) ?? 0) < until) this.#cancelledSigs.set(sig, until)
    if (!viaHost) remember(this.#satisfiedAtMs, sig, Date.now())
    this.#pruneStaleCancellations()
  }

  // Lazy cleanup — called whenever we touch the cancelled set so
  // entries that have aged out don't linger forever. O(N) but the
  // set should stay small (only sigs currently being raced for).
  #pruneStaleCancellations = (): void => {
    const now = Date.now()
    for (const [sig, expiresAt] of this.#cancelledSigs) {
      if (expiresAt <= now) this.#cancelledSigs.delete(sig)
    }
  }

  // Is a sig currently in the "just-resolved, don't bother sending"
  // window? Called by #handleFetchRequest before committing to a
  // publish.
  #isCancelled = (sig: string): boolean => {
    this.#pruneStaleCancellations()
    const expiresAt = this.#cancelledSigs.get(sig)
    return expiresAt != null && expiresAt > Date.now()
  }

  // Asker-side: publish a cancel signal so any other peer currently
  // preparing a response for the same sig can abort before committing
  // bandwidth. Fire-and-forget — best-effort coordination, not a
  // correctness primitive (workers that miss the cancel just publish
  // an extra response, which the relay's parameterized-replaceable
  // semantics dedup at storage anyway).
  #publishCancel = async (sig: string, viaHost = false): Promise<void> => {
    const mesh = this.#getMesh()
    if (!mesh?.publish) return
    if (!SIG_RE.test(sig)) return

    // Also note locally so a self-fanout of the cancel (which would
    // skip the pubkey check in #handleFetchCancel) still has the
    // intended effect on subsequent #isCancelled checks.
    this.#noteCancelled(sig, viaHost)

    const channel = await this.#roomAskChannel()
    if (!channel) return

    const expirationSecs = Math.floor((Date.now() + CANCEL_TTL_MS) / 1000)
    try {
      await this.#ask(channel, KIND_FETCH_CANCEL, [
        ['d', sig],
        ['expiration', String(expirationSecs)],
        ...(viaHost ? [HOST_CANCEL_TAG] : []),
      ])
    } catch (err) {
      // best-effort; do nothing on failure — extra response events
      // are harmless under the parameterized-replaceable storage rules
      void err
    }
  }

  #handleFetchRequest = async (evt: MeshEvtLike): Promise<void> => {
    if (Number(evt.event?.kind) !== KIND_FETCH_REQUEST) return
    const pubkey = String(evt.event?.pubkey ?? '').toLowerCase()
    if (!pubkey) return  // local fanout of our own publish
    if (this.#myPubkey && pubkey === this.#myPubkey) return  // self-skip

    const sigTag = evt.event?.tags?.find(t => t[0] === 'd')?.[1]
    const typeTag = evt.event?.tags?.find(t => t[0] === 't')?.[1]
    if (!sigTag || !SIG_RE.test(sigTag)) return

    // Visuals path — fetch from the mesh's per-sig cache and serve
    // whatever kind-30200 events we have cached for this composedSig.
    // The mesh's TTL window (ttlMs in nostr-mesh.drone) bounds how
    // long a peer can serve as proxy for another peer's view.
    if (typeTag === 'visuals') {
      const flight = `visuals ${sigTag}`
      if (this.#answering.has(flight)) return
      this.#answering.add(flight)
      try { await this.#serveVisuals(sigTag) }
      finally { this.#answering.delete(flight) }
      return
    }

    // LAYERS and RESOURCES are servable (resources re-opened 2026-08-20 —
    // "all resources must be resolvable at swarm joining time": a live
    // peer serves their own pictures to the zone on request, bounded by
    // MAX_RESPONSE_BYTES below and sha256-gated by the asker; the HTTPS
    // hosts stay the durability tier). `t=dependency` remains ignored —
    // code bytes keep the stricter HTTP-only path.
    if (typeTag !== 'layer' && typeTag !== 'resource') return

    // Early cancel-check: if some other peer has already satisfied this
    // sig (we saw their cancel signal), skip the readLocal+publish
    // pipeline entirely. Saves a disk read and a publish round-trip.
    if (this.#isCancelled(sigTag)) return

    // ONE ANSWER PER SIG AT A TIME (SCALE-2). Every asker subscribes at
    // x=sig before it asks, so an answer already under way reaches each of
    // them: N people asking at once cost one copy delivered N times — not N
    // copies, each delivered to all N.
    if (this.#answering.has(sigTag)) return
    this.#answering.add(sigTag)
    try { await this.#answer(sigTag, typeTag, pubkey) }
    finally { this.#answering.delete(sigTag) }
  }

  /** Answer one ask for `sig` from the local copy, if this tab holds it.
   *  `asker` is the key that asked: never a rival in the stand-down ranking. */
  #answer = async (sigTag: string, typeTag: 'layer' | 'resource', asker = ''): Promise<void> => {
    const bytes = await this.#readLocal(sigTag, typeTag)
    if (!bytes) return  // we don't have it — silent no-op
    if (bytes.byteLength === 0) return
    if (bytes.byteLength > MAX_RESPONSE_BYTES) {
      // Beyond what a participant will push through a relay, even chunked.
      // Say so once per sig instead of going silent — a silent drop leaves the asker waiting out its whole
      // window and then backing off, with nothing anywhere naming the reason.
      // The durable tier (an HTTP host) is the path for bytes this large.
      // Not a broker:outcome: that ledger is per-host TRANSPORT health, and
      // our own file being large says nothing about whether the mesh works.
      if (!this.#oversizeReported.has(sigTag)) {
        this.#oversizeReported.add(sigTag)
        console.warn(
          `[content-broker] ${sigTag.slice(0, 12)}… is ${bytes.byteLength} bytes — over the ${MAX_RESPONSE_BYTES}-byte mesh limit; it can only be served by a host.`,
        )
      }
      return
    }

    // Re-check cancellation AFTER the readLocal await — a cancel may
    // have arrived during the async disk read. This is the window the
    // doctrine's "cooperative cancellable broadcast" closes; without
    // this check, every peer that races the readLocal commits bytes
    // even after the first responder has already resolved the sig.
    if (this.#isCancelled(sigTag)) return

    // Spread responses across the crowd, then look once more. This is where
    // the redundant copies are actually eliminated — see #standDownDelayMs.
    // An answer the relay already holds (#satisfiedAtMs, inside the readers'
    // replay window) reaches this asker on its own: stand down for its cancel
    // and answer only if none comes — the store dropped it, or never took it.
    const satisfiedAt = this.#satisfiedAtMs.get(sigTag)
    const replayable = satisfiedAt !== undefined && Date.now() - satisfiedAt < RESPONSE_TTL_SECS * 1000
    const standDown = Math.max(this.#standDownDelayMs(sigTag, asker), replayable ? REPLAY_GRACE_MS : 0)
    if (standDown > 0) {
      await sleep(standDown)
      if (this.#isCancelled(sigTag)) return
    }

    const mesh = this.#getMesh()
    if (!mesh?.publish) return
    const n = Math.ceil(bytes.byteLength / CHUNK_BYTES)
    const due = this.#answerSchedule(n)
    if (!due) return
    // Parameterized-replaceable: ['d', sig] makes the relay store
    // exactly one of these per (pubkey, kind, sig). Future requesters
    // for the same sig hit the cached event via REQ replay — they
    // don't even need to publish a request, the relay just delivers
    // what's already there. ['expiration', ...] lets the relay garbage-
    // collect after RESPONSE_TTL_SECS so the cache doesn't grow
    // unbounded.
    //
    // Bytes over CHUNK_BYTES go as an ordered run: chunk i of n carries
    // ['c', 'i/n'] and its own d-tag '<sig>#i', so every chunk keeps its own
    // relay slot (one d per event is how replaceability works) while the x
    // tag — the channel the asker subscribes on — stays the bare sig.
    const expirationSecs = Math.floor(Date.now() / 1000) + RESPONSE_TTL_SECS
    // Doctrine: response carries { bytes, domains }. Include our own
    // domain when set so requesters accumulate it into their address
    // graph for future direct queries. Operators publish via
    // localStorage['hc:nostrmesh:self-domain'] (e.g. 'wss://jwize.com');
    // regular peers leave it empty and emit domain-less responses.
    const selfDomain = this.#getSelfDomain()
    let sent = 0
    try {
      for (let i = 0; i < n; i++) {
        const wait = due[i]! - Date.now()
        if (wait > 0) await sleep(wait)
        // A cancel that lands mid-run (or while this answer waited its turn)
        // stops the rest of it — the asker has a full run from someone else.
        if ((i > 0 || wait > 0) && this.#isCancelled(sigTag)) return
        const slice = bytes.subarray(i * CHUNK_BYTES, Math.min(bytes.byteLength, (i + 1) * CHUNK_BYTES))
        const content = arrayBufferToBase64(slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength) as ArrayBuffer)
        const responseTags: string[][] = [
          ['d', n > 1 ? `${sigTag}#${i}` : sigTag],
          ['t', typeTag],
          ['expiration', String(expirationSecs)],
        ]
        if (n > 1) responseTags.push(['c', `${i}/${n}`])
        if (selfDomain) responseTags.push(['domain', selfDomain])
        try {
          if (!await mesh.publish(KIND_FETCH_RESPONSE, sigTag, content, responseTags)) return
        } catch (err) {
          console.warn('[content-broker] response publish failed', { sig: sigTag.slice(0, 12), chunk: `${i}/${n}`, err })
          return
        }
        sent++
      }
    } finally {
      // A run cut short (a cancel, a refused publish) gives back the turns it
      // reserved and never used — else every later answer from this tab,
      // a deep:'owner' page only this device holds among them, waits behind
      // phantom sends, or is not sent at all.
      if (sent < n) this.#answerRelease(n - sent)
    }
    // The relay holds it now: the next asker inside the replay window reads it
    // there (it subscribes before it asks), and this tab stands down for it.
    remember(this.#satisfiedAtMs, sigTag, Date.now())
  }

  /** When each of the next `n` answer events may go (ms epoch), paced at
   *  ANSWER_RATE_PER_S after a burst of ANSWER_BURST — or null, reserving
   *  nothing, when the first could only go after ANSWER_MAX_WAIT_MS. */
  #answerSchedule = (n: number): number[] | null => {
    const now = Date.now()
    const interval = 1000 / ANSWER_RATE_PER_S
    const tolerance = (ANSWER_BURST - 1) * interval
    let tat = Math.max(this.#answerTat, now)
    const due: number[] = []
    for (let i = 0; i < n; i++) {
      due.push(Math.max(now, tat - tolerance))
      tat += interval
    }
    if (due[0]! - now > ANSWER_MAX_WAIT_MS) return null
    this.#answerTat = tat
    return due
  }

  /** Give back `unused` answer turns a run reserved and did not send. */
  #answerRelease = (unused: number): void => {
    this.#answerTat = Math.max(Date.now(), this.#answerTat - unused * (1000 / ANSWER_RATE_PER_S))
  }

  /**
   * Serve a visuals broker request from the mesh's cached events.
   * Reads non-expired events at the composedSig, filters to kind-30200,
   * packages them into the CachedVisualsEntry[] wire shape, publishes
   * as a parameterized-replaceable response keyed on the sig.
   *
   * Silent no-op when we have nothing cached — keeps the swarm quiet
   * when only some peers can serve a given location.
   */
  #serveVisuals = async (composedSig: string): Promise<void> => {
    const mesh = this.#getMesh()
    if (!mesh?.getNonExpired || !mesh?.publish) return

    const cached = mesh.getNonExpired(composedSig)
    // Only the swarm's layer kind. Hide events (30202), resource events
    // (30201), and other kinds at this sig aren't part of the "what's
    // here" surface — they have their own broker types if needed later.
    const visualEvents = cached.filter(e => Number(e.event?.kind) === SWARM_LAYER_KIND)
    if (visualEvents.length === 0) return

    // Dedupe by pubkey, keeping the latest per peer. The relay's
    // parameterized-replaceable rules already enforce this on its
    // side, but our local cache (mesh.itemsBySig) keeps the full
    // multi-pubkey list — so we squash on the way out.
    const latestByPubkey = new Map<string, NostrEventLike>()
    for (const item of visualEvents) {
      const pk = String(item.event?.pubkey ?? '').toLowerCase()
      if (!pk) continue
      const prev = latestByPubkey.get(pk)
      if (!prev || Number(item.event?.created_at ?? 0) > Number(prev.created_at ?? 0)) {
        latestByPubkey.set(pk, item.event)
      }
    }

    // The original events, as their publishers signed them: the asker's
    // seam re-judges each one. An event the cache holds without a signature
    // (nothing admitted from a relay lacks one) is nobody's word to carry.
    const entries: CachedVisualsEntry[] = []
    for (const [pubkey, ev] of latestByPubkey) {
      const id = String(ev.id ?? '')
      const sig = String(ev.sig ?? '')
      if (!id || !sig) continue
      entries.push({
        id,
        pubkey,
        created_at: Number(ev.created_at ?? 0),
        kind: SWARM_LAYER_KIND,
        tags: Array.isArray(ev.tags) ? ev.tags : [],
        content: String(ev.content ?? ''),
        sig,
      })
    }
    if (entries.length === 0) return

    const packed = JSON.stringify(entries)
    const bytes = new TextEncoder().encode(packed)
    if (bytes.byteLength === 0 || bytes.byteLength > CHUNK_BYTES) return   // visuals are one event

    const content = arrayBufferToBase64(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
    const expirationSecs = Math.floor(Date.now() / 1000) + RESPONSE_TTL_SECS
    // Same { bytes, domains } shape on visuals responses — include our
    // own domain when set so requesters learn we serve this location.
    const selfDomain = this.#getSelfDomain()
    const visualsTags: string[][] = [
      ['d', composedSig],
      ['t', 'visuals'],
      ['expiration', String(expirationSecs)],
    ]
    if (selfDomain) visualsTags.push(['domain', selfDomain])
    const due = this.#answerSchedule(1)
    if (!due) return
    if (due[0]! > Date.now()) await sleep(due[0]! - Date.now())
    try {
      await mesh.publish(KIND_FETCH_RESPONSE, composedSig, content, visualsTags)
    } catch (err) {
      console.warn('[content-broker] visuals response publish failed', { sig: composedSig.slice(0, 12), err })
    }
  }

  // ─────────────────────────────────────────────────────────────────
  // Pubkey resolution (with retry — signer registration order race)
  // ─────────────────────────────────────────────────────────────────

  #resolveMyPubkeyWithRetry = async (attempts: number): Promise<void> => {
    if (this.#myPubkey) return
    // The page is gone (a closed window, a test's torn-down document): nothing left to wait for.
    if (typeof window === 'undefined') return
    const signer = this.#getSigner()
    if (signer?.getPublicKeyHex) {
      try {
        const pk = await signer.getPublicKeyHex()
        if (pk) { this.#myPubkey = pk.toLowerCase(); return }
      } catch { /* fall through */ }
    }
    if (attempts >= 100) return  // ~10s of retries
    setTimeout(() => { void this.#resolveMyPubkeyWithRetry(attempts + 1) }, 100)
  }

  // ─────────────────────────────────────────────────────────────────
  // IoC resolvers
  // ─────────────────────────────────────────────────────────────────

  #getMesh = (): MeshApi | undefined =>
    (window as { ioc?: { get: (k: string) => unknown } }).ioc?.get?.(NOSTR_MESH_KEY) as MeshApi | undefined

  #getSigner = (): SignerApi | undefined =>
    (window as { ioc?: { get: (k: string) => unknown } }).ioc?.get?.(NOSTR_SIGNER_KEY) as SignerApi | undefined

  #getStore = (): StoreApi | undefined =>
    (window as { ioc?: { get: (k: string) => unknown } }).ioc?.get?.(STORE_KEY) as StoreApi | undefined
}

// THE BEE WIRES (atomic-modules-plan.md): a dependency registers nothing;
// its owner bee registers it.
window.ioc.register(PASSIVE_REPLICATION_KEY, passiveReplicationQueue)

const _broker = new ContentBrokerDrone()
window.ioc.register('@diamondcoreprocessor.com/ContentBrokerDrone', _broker)
// RUNTIME CONTRACT KEY. @hypercomb/runtime is a standalone package that must
// not name an essentials namespace, so it resolves this capability as
// '@ContentBrokerDrone' — the same never-import, key-only contract the
// 'hc:known-domains' handoff uses. Store's host fetch (resources, layers,
// artifact meta, miss-window coordination) goes through that key, so without
// this alias every non-local byte read answers null and no image ever arrives.
// Aliasing one instance under a second key is an ioc.web no-op by design.
window.ioc.register(RUNTIME_BROKER_KEY, _broker)
