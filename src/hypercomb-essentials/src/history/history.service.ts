// core/history.service.ts
import { CHILD_SLOTS, EffectBus, LEGACY_DIRECTORIES, MARKER_CEILING, SignatureService, SignatureStore, classifyDirectoryEntry, hardDeleteVetoFor, healLegacyLayer, homeMoleculeKey, isMetaEnvelope, isPoolAddress, markerFileExists, markerName as markerNameOf, metaPayloadOf, packedStoreEnabled, poolAddresses, poolCreditsMemberNames, poolKindOfAddress, poolMeaningOf, rootMoleculeAddress, writeLayerMarker, type MetaEnvelope } from '@hypercomb/core'
import { lineageKey, rawLineageKey } from './lineage-key.js'
import { canonicalizeLayer } from './canonical-layer.js'
import { isBareLayer } from './child-sig-guard.js'
import { parseHeadIndex, buildFlushIndex } from './head-index.js'
import { chooseSealChildHandle } from './seal-preference.js'
import { listMarkerMetaRecords, readMarkerMetaRecord, writeMarkerMetaRecord, type MarkerMetaStore } from './marker-meta.js'
import {
  PRELOAD_CODE_DEPTH,
  faceDepthFor,
  facesOf,
  mergePreloadStamp,
  preloadPassCompleted,
  preloadStampSatisfies,
  readCodeDepth,
  reversePreloadPlan,
  takePreloadBreadthSlice,
  type FaceOwner,
  type PreloadDepthStamp,
} from './preload-policy.js'

export type HistoryOpType =
  // Cell lifecycle
  | 'add'
  | 'remove'
  | 'reorder'
  // Drone lifecycle
  | 'add-drone'
  | 'remove-drone'
  // Feature state (signature-addressed payloads)
  | 'instruction-state'
  | 'tag-state'
  | 'content-state'
  | 'layout-state'
  // Visibility markers
  | 'hide'
  | 'unhide'

export type HistoryOp = {
  op: HistoryOpType
  cell: string
  at: number
  groupId?: string
}

export type LayerState = {
  bees: string[]
  layers: string[]
  dependencies: string[]
  resources: string[]
}

// SHA-256 of canonical JSON: {"bees":[],"dependencies":[],"layers":[],"resources":[]}
export const EMPTY_LAYER_STATE_SIG = '892748ce914b902feb21d612f4652cc231b4455786683b23f9d82304ce061be1'
export const EMPTY_LAYER_STATE: Readonly<LayerState> = Object.freeze({ bees: [], layers: [], dependencies: [], resources: [] })

/**
 * Canonical layer. Always has a `name` (required, non-empty).
 * `children` is optional — present only when the layer has children.
 * The empty layer at `00000000` is just `{ name }`.
 *
 * Beyond `name` and `children`, the layer carries an OPEN SET of
 * slots contributed by registered subsystems (notes, tags,
 * instructions, future features) via LayerSlotRegistry. Each slot is
 * a single field at the top level of the layer JSON, keyed by the
 * slot's `slot` name. Slots returning undefined at read time are
 * omitted entirely (sparse layer shape — empty fields cost nothing).
 *
 * Layer sig = sha256 of the canonical layer bytes (the pooled JSON).
 * When ANY field changes (children, notes, tags, ...), bytes change,
 * sig changes, cascade propagates to the root. Undo restores the
 * layer's bytes → restores every slot at once. (The history marker is
 * a separate pointer record `{"layer":"<sig>"}` — see commitLayer.)
 *
 * SOURCE OF TRUTH for child names = the child layer's own `name`
 * field. To display children, fetch each child sig's layer from the
 * pool and read its name. To navigate, append the name to the current
 * path → resolve the target lineage sig → open its bag.
 */
export type LayerContent = {
  name: string
  children?: string[]
  /** Open slot bag — registered subsystems contribute fields here.
   *  See LayerSlotRegistry. Reads/writes use bracket access so this
   *  signature doesn't have to enumerate every possible slot. */
  [slot: string]: unknown
}

/** One exact live location head. Bounded readers keep the signatures private
 * and project only safe structural fields from `layer`. */
export type CurrentLayerRef = {
  readonly locationSig: string
  readonly layerSig: string
  readonly layer: LayerContent
}

/**
 * SHA-256 of the CANONICAL bytes of the empty layer: `{"name":""}`.
 *
 * Note the canonical form has NO `children` key — `canonicalizeLayer` drops
 * empty arrays (the sparse-layer invariant) and emits `name` first. This
 * constant previously read `a8a9aaac…`, the hash of `{"children":[],"name":""}`,
 * which is a shape the canonicalizer never produces; it disagreed with
 * `commitLayer` and was only harmless because nothing consumed it. Corrected
 * against the conformance vectors — see `documentation/protocol/conformance.md`
 * §4.
 */
export const EMPTY_LAYER_CONTENT_SIG = '1390696a77e5d6f4375e9b36450c26bb67e99662fcd31b71cecd8ceda332040e'

/** The empty layer as an OBJECT, carrying `children: []` as a read default
 *  (see layer-diff). Its canonical BYTES drop that empty array, so this does
 *  NOT hash to EMPTY_LAYER_CONTENT_SIG directly — canonicalize first. */
export const EMPTY_LAYER_CONTENT: Readonly<LayerContent> = Object.freeze({ name: '', children: [] })

/** Minimal Store surface the neighbourhood warm needs to hydrate a tile's own
 *  content signatures (slots + nested image) without a host round-trip. */
type StoreContentWarm = {
  getResourceLocal?: (sig: string) => Promise<Blob | null>
  /** Local only, following a meta envelope to its payload — a face's
   *  decoration record is read this way, never fetched from a host. */
  getResourceResolvedLocal?: (sig: string) => Promise<Blob | null>
  collectSignatures?: (value: unknown, out?: Set<string>) => Set<string>
}

/** A tile within the code radius, as the walk already read it: its face warms
 *  after the pass (HistoryService #warmFaceTail). */
type FaceCandidate = { readonly layer: LayerContent; readonly segments: readonly string[]; readonly score: number }

/** Root's display name. Used when the layer has no path segments. */
export const ROOT_NAME = '/'

/** Write then close, keeping the WRITE'S OWN ERROR: a failed write aborts the
 *  stream instead of `close()` throwing "Cannot close a ERRORED writable
 *  stream" over a full device's QuotaExceededError. */
const writeThenClose = async (writable: FileSystemWritableFileStream, data: FileSystemWriteChunkType): Promise<void> => {
  try {
    await writable.write(data)
    await writable.close()
  } catch (error) {
    try { await writable.abort() } catch { /* already errored */ }
    throw error
  }
}

/** Empty layer — content of `00000000` minted on bag's first touch.
 *  Only `name`; no `children` field at all. */
export const emptyLayer = (name: string): LayerContent => ({ name })

/**
 * One history entry. Just a pointer to a layer resource plus the timestamp
 * at which this entry was appended. Entries are the `NNNNNNNN` marker files
 * inside the lineage's sigbag (`<root>/<lineageSig>/`). Filenames carry no
 * semantic meaning beyond ordering — the max marker is the current head.
 */
export type LayerEntry = {
  layerSig: string
  at: number
}

/**
 * Marker file shape. A marker at `<root>/<lineageSig>/<NNNNNNNN>` (the
 * lineage sigbag at the OPFS root; legacy `__history__`/`__hive__`/
 * `hypercomb.io` bags are read-fallback drain sources) is a small JSON
 * record naming WHICH layer this revision points at, plus (optionally)
 * any supporting-data sigs attached to the same revision.
 *
 * Legacy markers contain the full layer JSON directly (the bytes
 * themselves were the layer). Readers detect this by parsing: if the
 * parsed object has a `.layer` field that looks like a sig, treat as
 * pointer record. Otherwise treat as legacy layer bytes (and hash the
 * bytes to derive the layer sig).
 */
export type MarkerRecord = {
  /** Sig of the layer bytes for this revision. Resolves through
   *  `store.getLayerBytes(sig)` to the canonical layer JSON. */
  layer: string
  /** Optional named supporting-data sig fields — decorations, context,
   *  receipts, future kinds. Each resolves through the appropriate pool.
   *  Versioning + undo + share-ability come automatically because the
   *  marker IS the revision. */
  [field: string]: unknown
}

const SIG_RE = /^[0-9a-f]{64}$/i

/** Run `work` over `items` with at most `limit` in flight. The bag walks
 *  below awaited one bag at a time — 293 bags took 5.1 s serially — and
 *  OPFS answers independent directories in parallel; unbounded would open
 *  every bag at once. A failed item rejects the whole run, as a serial
 *  loop would have thrown at that item. */
const forEachBounded = async <T>(
  items: Iterable<T>,
  limit: number,
  work: (item: T) => Promise<void>,
): Promise<void> => {
  const queue = [...items]
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < queue.length) await work(queue[next++]!)
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, queue.length)) }, worker))
}

/** Bags opened at once by the boot-time walks. */
const BAG_WALK_CONCURRENCY = 12
/** PRUNE'S DESTROY — the only removals that ask a never-deleting store (the
 *  desktop app's, the packed store) to delete for real; OPFS ignores the
 *  flag and deletes as it always has (removeContentSigs, removeLineageBag). */
const PRUNE_DESTROY = { destroy: true } as FileSystemRemoveOptions
const PRUNE_DESTROY_BAG = { recursive: true, destroy: true } as FileSystemRemoveOptions

/**
 * Extract the layer sig from a marker file's bytes. Handles both:
 *   1. Pointer records — JSON `{ "layer": "<sig>", ... }` — modern shape.
 *   2. Legacy layer bytes — the full layer JSON. Sig = hash(bytes).
 *
 * Returns `{ layerSig, isPointer, record? }`. `isPointer === false` means
 * the bytes ARE the layer (legacy); caller can opportunistically migrate
 * by writing those bytes to the layer pool.
 */
export async function extractLayerSigFromMarker(
  bytes: ArrayBuffer | Uint8Array,
): Promise<{ layerSig: string; isPointer: boolean; record?: MarkerRecord }> {
  const buf = bytes instanceof Uint8Array ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer : bytes
  // Try parse as pointer record first.
  try {
    const text = new TextDecoder().decode(buf)
    const trimmed = text.trim()
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed)
      const layerField = parsed?.layer
      if (typeof layerField === 'string' && SIG_RE.test(layerField)) {
        // Pointer-record shape. Also has `name` somewhere? No — `name`
        // belongs on the LAYER (which lives in the pool), not on the
        // marker. The marker only carries sigs into pools.
        // The presence of `.name` on a parsed marker means it's a legacy
        // layer JSON, not a pointer record. Distinguish by `.layer` field.
        return { layerSig: layerField, isPointer: true, record: parsed as MarkerRecord }
      }
    }
  } catch { /* fall through to legacy hash */ }
  // Legacy bytes — hash them to derive the layer sig.
  const sig = await SignatureService.sign(buf)
  return { layerSig: sig, isPointer: false }
}

export class HistoryService {

  // In-memory cache of full replay per lineage. A replay is a function of
  // the bag's marker set, so each entry carries the head it was read under
  // — the head layer sig and the marker it came from — and is served only
  // while both still hold. A commit, a peer's marker, an archive: any of
  // them moves the head and the entry simply stops matching. Nothing has
  // to remember to invalidate it (it never was invalidated, and served a
  // page's old op list for the rest of the session). Bounded, oldest out.
  readonly #replayCache = new Map<string, { head: string; stamp: string; ops: HistoryOp[] }>()
  static readonly #REPLAY_CACHE_CAP = 256

  /** The identity a replay of `signature` is a function of, or null while
   *  this tab has not resolved the lineage's head (then nothing is cached:
   *  a cache with no key would be the uninvalidated one again). */
  readonly #replayKey = (signature: string): { head: string; stamp: string } | null => {
    const head = this.#headSigFor(signature)
    if (!head) return null
    return { head, stamp: this.#headStamp.get(signature) ?? '' }
  }

  constructor() {
    // Warm-start. Restore the persisted per-lineage head index BEFORE the
    // first paint so currentLayerAt resolves heads from cache instead of
    // enumerating every history bag (the multi-second preloadAllBags
    // rebuild — measured 13.6s over 603 bags / 8006 markers). The full
    // scan still runs, but demoted to an idle reconciliation tail that
    // refreshes + re-persists the index. See #restoreHeadIndex /
    // #scheduleHeadPersist.
    // PACKED STORE: the cache is DELETED, not disabled-and-kept. It existed
    // for one reason — to dodge the bag enumeration — and over the packed
    // store a head is the max marker in a resident index, so there is
    // nothing left to cache. Keeping a second source of truth for a lookup
    // that is already instant is how the 2026-07-16 stale-head regression
    // happened; the cure is removal (see hypercomb-client
    // crates/store/src/lib.rs, "do not port the head index"). The stored
    // snapshot is dropped too — it is derived, wipe-safe, and a stale one
    // must never outlive the code that validated it.
    if (packedStoreEnabled()) {
      try { localStorage.removeItem(HistoryService.#HEAD_INDEX_KEY) } catch { /* unavailable */ }
    } else {
      this.#restoreHeadIndex()
      try {
        // Flush the latest head snapshot when the tab is hidden/closed so the
        // next boot starts warm even if the debounce timer hadn't fired.
        window.addEventListener('pagehide', this.#flushHeadIndex)
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') this.#flushHeadIndex()
        })
      } catch { /* non-DOM context — head persistence is a main-thread-only optimization */ }
    }
    try {
      // REAL-TIME SUPERSEDES PRELOADER: any navigation makes an in-flight
      // neighbourhood warm stale (it serves the location the user just LEFT).
      // Bump the generation; the walk and its content warms check it per node
      // and bail, so a warm never competes for OPFS with the render of the
      // location the user is actually entering.
      // ONE EXCEPTION — the navigation a DIVERT just asked for. `divertPreloadTo`
      // bumps the generation itself (killing the stale neighbourhood) and starts
      // warming the destination the participant is entering *this instant*; the
      // `navigate` event that same click fires milliseconds later would otherwise
      // supersede the warm that exists FOR it. Consume the exemption once, and
      // only while it is fresh — a divert whose navigation never happened (a
      // refused entry, a view takeover) must not shield the next real one.
      window.addEventListener('navigate', () => {
        if (this.#divertExemptUntil && performance.now() < this.#divertExemptUntil) {
          this.#divertExemptUntil = 0
          return
        }
        this.#preloadGeneration++
      })
    } catch { /* non-DOM context */ }
    // TWO TABS, ONE HIVE (owner decision D10: both keep writing). A meeting
    // link opens a second tab beside the hive that is already open; both share
    // one OPFS and each keeps its own in-memory heads. Every marker this tab
    // writes is announced to the others, which re-read that lineage's head
    // (one directory read) instead of building their next commit on a head
    // that is no longer the bag's max. A tab coming back into view checks its
    // current page the same way — a frozen tab can miss an announcement.
    // Reads only: no storage write, nothing added to connect or join.
    try {
      if (typeof BroadcastChannel === 'function') {
        const channel = new BroadcastChannel(HistoryService.#PEER_CHANNEL)
        ;(channel as { unref?: () => void }).unref?.()
        channel.onmessage = (event: MessageEvent) => this.#onPeerMarker(event?.data)
        this.#peerChannel = channel
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void this.#revalidateCurrentPage()
      })
    } catch { /* non-DOM context — a single writer has nobody to tell */ }
    // A layer that ARRIVES can answer a seal that refused for want of it. The
    // arrival is not a head change, so the epoch memo would keep the refusal
    // for the rest of the epoch — drop refusals (never successes) on arrival.
    EffectBus.on<{ kind?: string }>('content:arrived', payload => {
      if (payload?.kind && payload.kind !== 'layer') return
      for (const [locSig, memo] of this.#sealByEpoch) if (memo.sealedSig === null) this.#sealByEpoch.delete(locSig)
    })
    // SELF-CLEANING: when the legacy `__history__` pool (or a per-bag
    // `__temporary__` archive) still exists, drain it into the signed
    // locations and remove the orphaned dirs — automatically. Detached
    // and delayed so it never competes with first paint or the warmup
    // walk; `/consolidate-history` remains as a manual force-run of the
    // same pass. Idempotent and resumable — a partial pass finishes on
    // a later boot.
    setTimeout(() => { void this.#selfCleanLegacy() }, HistoryService.#SELF_CLEAN_DELAY_MS)
  }

  /** How long after construction the history self-clean waits — clear of
   *  first paint and the warmup walk. Slightly later than Store's content
   *  self-clean (20s) so the two drains don't contend for single-threaded
   *  OPFS. */
  static readonly #SELF_CLEAN_DELAY_MS = 30_000

  /** Detached drain pass: waits for Store, then (1) relocates + retires
   *  the legacy `__history__` pool via gcLegacyHistory, and (2) absorbs
   *  any per-bag `__temporary__` archives at the root into the
   *  sign('temporary') pool. Best-effort — never throws, never blocks a
   *  render; removal is gated on confirmed copies throughout. */
  readonly #selfCleanLegacy = async (): Promise<void> => {
    try {
      const store = get<{
        initialize?: () => Promise<void>
        hypercombRoot?: FileSystemDirectoryHandle
        history?: FileSystemDirectoryHandle
      }>('@hypercomb.social/Store')
      await store?.initialize?.()
      if (!store?.hypercombRoot) return  // OPFS unavailable — a later boot retries
      if (store.history) await this.gcLegacyHistory()
      await this.#absorbRootBagArchives()
    } catch { /* best-effort — resumed on a later boot */ }
  }

  /** Legacy `__history__` drain source (opened WITHOUT create by Store),
   *  or undefined once drained / for a fresh participant. Reads union it
   *  in via bag promotion; the self-cleaning drain (`gcLegacyHistory`)
   *  retires it. */
  private get historyRoot(): FileSystemDirectoryHandle | undefined {
    const store = get<{ history?: FileSystemDirectoryHandle }>('@hypercomb.social/Store')
    return store?.history
  }

  /** The user-content root — `store.hypercombRoot`, which IS the OPFS
   *  root. Lineage sigbags (`<lineageSig>/` of `NNNNNNNN` markers, max
   *  marker = current) live here as sig-named DIRS beside content sig
   *  FILES and sign(meaning) pool dirs; a lineage sig and a content sig
   *  never collide (different preimages). Every NEW bag and marker
   *  writes here — never to a legacy dir. */
  private get hiveRoot(): FileSystemDirectoryHandle {
    const store = get<{ hypercombRoot: FileSystemDirectoryHandle }>('@hypercomb.social/Store')
    return store!.hypercombRoot
  }

  /** Legacy bag sources, all optional (Store opens them WITHOUT create,
   *  so a drained dir stays gone): `__hive__/` (the brief-lived root
   *  rename), `hypercomb.io/` (pre-`__hive__`), `__history__/` (Phase-1).
   *  Store's content relocation drains the first two; `gcLegacyHistory`
   *  owns the third. Until every one is gone, reads UNION them. */
  readonly #legacyBagSources = (): (FileSystemDirectoryHandle | undefined)[] => {
    const store = get<{
      legacyHive?: FileSystemDirectoryHandle
      legacyHypercombIo?: FileSystemDirectoryHandle
      history?: FileSystemDirectoryHandle
    }>('@hypercomb.social/Store')
    return [store?.legacyHive, store?.legacyHypercombIo, store?.history]
  }

  /** Lineages whose root bag is confirmed union-complete for this session
   *  (every legacy copy merged in, or no legacy copy exists). */
  readonly #promotedBags = new Set<string>()
  readonly #promotePending = new Map<string, Promise<void>>()

  /** canonical lineage sig → OLD raw-key sig, populated by `sign` only when
   *  canonicalization changed the key. #promoteBag unions the old bag (a
   *  punctuation-named tile's pre-canonicalization history) into the new
   *  canonical bag. Empty for the common clean-name case. */
  readonly #rawAlias = new Map<string, string>()

  /** UNION-promote one lineage's bag to the root: copy every marker /
   *  record file that any legacy source (`__hive__`, `hypercomb.io/`,
   *  `__history__`) holds and the root bag lacks. The HIGHEST marker
   *  across sources wins by construction — the union only ADDS missing
   *  filenames, and on a same-name divergence the root's copy is kept
   *  (it is the live era; the content bytes both markers point at live
   *  at the root regardless). First-hit source selection is forbidden:
   *  a stale source must never time-travel the tree backwards. Legacy
   *  `__temporary__` archive subdirs absorb into the sign('temporary')
   *  pool instead of being copied — no underscore dir is ever created.
   *  Memoized per session and a cheap no-op once every legacy source is
   *  drained. */
  readonly #promoteBag = (lineageSig: string): Promise<void> => {
    if (this.#promotedBags.has(lineageSig)) return Promise.resolve()
    const pending = this.#promotePending.get(lineageSig)
    if (pending) return pending
    const promise = (async (): Promise<void> => {
      const store = get<{ hypercombRoot?: FileSystemDirectoryHandle }>('@hypercomb.social/Store')
      // Store not ready — do NOT memoize; the caller's root access throws
      // the same not-ready signal it always did, and a later touch retries.
      if (!store?.hypercombRoot) return
      try {
        const sources: FileSystemDirectoryHandle[] = []
        for (const src of this.#legacyBagSources()) {
          if (!src) continue
          try { sources.push(await src.getDirectoryHandle(lineageSig, { create: false })) } catch { /* not in this source */ }
        }
        // MIGRATION: before canonicalization this lineage's bag was named by
        // its raw-key sig. Union that bag in — from the root AND every legacy
        // source — so a punctuation-named tile keeps its committed history and
        // head layer (highest marker wins, same construction as legacy union).
        // Non-destructive: the raw bag is left in place as a read-drained
        // remnant; a later GC can remove verified copies. Absent for clean
        // names (no alias) — the common path is unchanged.
        const rawSig = this.#rawAlias.get(lineageSig)
        if (rawSig && rawSig !== lineageSig) {
          for (const src of [store.hypercombRoot as FileSystemDirectoryHandle, ...this.#legacyBagSources()]) {
            if (!src) continue
            try { sources.push(await src.getDirectoryHandle(rawSig, { create: false })) } catch { /* raw bag not in this source */ }
          }
        }
        if (sources.length > 0) {
          const root = await store.hypercombRoot.getDirectoryHandle(lineageSig, { create: true })
          for (const src of sources) await this.#copyBagInto(src, root)
        }
        this.#promotedBags.add(lineageSig)
      } catch { /* transient OPFS hiccup — retried on the next touch */ }
    })()
    this.#promotePending.set(lineageSig, promise)
    promise.finally(() => { this.#promotePending.delete(lineageSig) })
    return promise
  }

  /** The home molecule's bag address, memoized — the sig the empty path signs. */
  #homeSig: string | null = null
  readonly #homeLineageSig = async (): Promise<string> => {
    if (!this.#homeSig) this.#homeSig = await this.sign({ explorerSegments: () => [] })
    return this.#homeSig
  }

  /** DUAL POINTER for the root. The home page's bag is `sign('root-entries')`;
   *  the empty-content `sign('')` bag is what every earlier build reads as the
   *  root. Each marker committed to the home bag is copied, same name and same
   *  bytes, into the legacy bag, so both pointers advance to the SAME atom and
   *  an older build keeps a live root. Forward only, nothing removed; the
   *  legacy bag is still union-read into the home bag on every touch, so a
   *  marker an old build writes there is seen here too (highest wins). */
  readonly #mirrorHomeMarker = async (
    locationSig: string,
    markerName: string,
    bytes: ArrayBuffer,
  ): Promise<void> => {
    try {
      if (locationSig !== await this.#homeLineageSig()) return
      const legacySig = await rootMoleculeAddress()
      if (legacySig === locationSig) return
      const legacy = await this.getBag(legacySig)
      try { await legacy.getFileHandle(markerName, { create: false }); return } catch { /* absent — mirror it */ }
      const out = await legacy.getFileHandle(markerName, { create: true })
      const w = await out.createWritable()
      await writeThenClose(w, bytes)
    } catch { /* best-effort — the home bag is the truth; the mirror is a courtesy to older builds */ }
  }

  /** Resolve a lineage bag for WRITING. The root bag is the ONLY write
   *  destination; the union-promotion runs first so the NNNNNNNN sequence
   *  continues from the highest marker across every source (a fresh root
   *  bag must never restart at 00000001 while deeper markers sit in a
   *  legacy dir). Commits are serialized, so no two writers race the same
   *  bag, and promotion is idempotent. */
  private readonly getBag = async (signature: string): Promise<FileSystemDirectoryHandle> => {
    await this.#promoteBag(signature)
    try {
      return await this.hiveRoot.getDirectoryHandle(signature, { create: true })
    } catch (err) {
      // sha256('') addresses both the root lineage and zero-byte content.
      // Older Store.putResource versions could create the latter as a FILE,
      // permanently blocking the root history DIRECTORY and making every root
      // add/delete fail with TypeMismatchError. The colliding file is safely
      // recoverable: by definition its valid payload is exactly zero bytes.
      const rootSig = await SignatureService.sign(new ArrayBuffer(0))
      if (signature !== rootSig || !(err instanceof DOMException) || err.name !== 'TypeMismatchError') throw err
      const collision = await this.hiveRoot.getFileHandle(signature, { create: false })
      if ((await collision.getFile()).size !== 0) throw err
      await this.hiveRoot.removeEntry(signature)
      console.warn('[history] repaired empty-content file collision at the root lineage bag')
      return await this.hiveRoot.getDirectoryHandle(signature, { create: true })
    }
  }

  /** Resolve a lineage bag for READING. Union-promotes first (see
   *  `#promoteBag`) so the returned ROOT bag holds every marker from every
   *  source — highest marker wins — then opens it WITHOUT create. Throws
   *  (like getDirectoryHandle) when the bag is absent at the root and in
   *  every legacy source, so every existing try/catch read site keeps its
   *  cold-vs-authoritative-absence semantics. */
  private readonly bagForRead = async (lineageSig: string): Promise<FileSystemDirectoryHandle> => {
    await this.#promoteBag(lineageSig)
    return await this.hiveRoot.getDirectoryHandle(lineageSig, { create: false })
  }

  /** Copy one legacy bag's FILES into the root bag, skipping names already
   *  present (union — the root's copy wins on any same-name divergence;
   *  the max marker only grows). A legacy `__temporary__` archive subdir
   *  is absorbed into the sign('temporary') pool — and removed from the
   *  source once fully drained — instead of being copied, so no
   *  underscore dir is ever (re)created. Unknown subdirs are left
   *  untouched; their presence defers the source's GC. Best-effort per
   *  entry, idempotent, safe to re-run. */
  readonly #copyBagInto = async (
    src: FileSystemDirectoryHandle,
    dst: FileSystemDirectoryHandle,
  ): Promise<void> => {
    for await (const [name, handle] of (src as any).entries()) {
      if (handle.kind === 'directory') {
        if (name === HistoryService.#LEGACY_TEMPORARY_DIRECTORY) {
          await this.#absorbTemporaryDir(handle as FileSystemDirectoryHandle, src)
        }
        continue
      }
      try { await dst.getFileHandle(name, { create: false }); continue } catch { /* absent — copy it */ }
      try {
        const bytes = await (await (handle as FileSystemFileHandle).getFile()).arrayBuffer()
        const out = await dst.getFileHandle(name, { create: true })
        const w = await out.createWritable()
        await writeThenClose(w, bytes)
      } catch { /* best-effort per entry */ }
    }
  }

  /** Every lineage bag across the root and every legacy drain source,
   *  keyed by lineage sig and resolved to the ROOT bag — each name is
   *  union-promoted first, so the returned handle holds every marker from
   *  every source (highest marker wins). Only 64-hex DIRECTORIES count:
   *  content sig FILES are skipped, and so are the sign(meaning) POOL
   *  dirs that share the root (their addresses are derivable from the
   *  known meanings — see `#poolSigs`). */
  private readonly enumerateBags = async (): Promise<Map<string, FileSystemDirectoryHandle>> => {
    const pools = await this.#poolSigs()
    /** Addresses that are ALSO pools of meaning. Diagnostics only. */
    const poolLabelled = new Set<string>()
    const names = new Set<string>()
    const scan = async (root: FileSystemDirectoryHandle | undefined): Promise<void> => {
      if (!root) return
      try {
        for await (const [name, handle] of (root as any).entries()) {
          if (handle.kind !== 'directory') continue
          if (!HistoryService.#SIG_RE.test(name)) continue
          // NO REGISTRY SKIP. Skipping every registered pool address hid a
          // molecule sitting at a bare-word address from `sigsReferencedOutside`
          // — so prune saw NO references from it and removed content bytes that
          // were demonstrably live. And the skip was wrong in both directions:
          // the registry cannot enumerate an UNREGISTERED molecule, which was
          // then walked as an ordinary bag anyway.
          //
          // Markers are markers wherever they sit. Every reader here already
          // classifies per ENTRY, so a pool that happens to hold none simply
          // contributes nothing. `pools` survives only as a label for the log
          // line below.
          if (pools.has(name)) poolLabelled.add(name)   // label only, never a gate
          names.add(name)
        }
      } catch { /* root unreadable — skip */ }
    }
    await scan(this.hiveRoot)
    for (const src of this.#legacyBagSources()) await scan(src)
    const bags = new Map<string, FileSystemDirectoryHandle>()
    // Bounded, not serial: each name is its own directory, promoted and
    // opened independently of the others.
    await forEachBounded(names, BAG_WALK_CONCURRENCY, async (name) => {
      await this.#promoteBag(name)
      try { bags.set(name, await this.hiveRoot.getDirectoryHandle(name, { create: false })) } catch { /* vanished mid-scan — skip */ }
    })
    return bags
  }

  /** sign(meaning) pool addresses that share the OPFS root with lineage
   *  sigbags — excluded from bag enumeration: a pool dir is not a lineage.
   *
   *  Sourced from the core POOL REGISTRY, never a local list. The root is
   *  an untagged union of {bag, pool} and ANY module may mint a pool, so a
   *  hardcoded denylist here went stale the moment a new meaning appeared
   *  (it was missing 13 live ones — `registry`, `viewport`, `authored`,
   *  `substrate`, `push`, `host-push`, `host-receipts`, `overrides`,
   *  `translations`, `visual-optimization`, …), and every one of those was
   *  being walked as if it were a lineage bag. The registry is seeded with
   *  the full census AND self-extends: deriving a pool address registers
   *  it. NOT memoized here — the registry grows as modules address new
   *  pools, and a stale snapshot is how this class of bug returns. */
  readonly #poolSigs = (): Promise<ReadonlySet<string>> => poolAddresses()

  /** SELF-CLEANING drain of the legacy `__history__/` pool — the single
   *  destructive step on NEVER-WIPE history. Union-merges every remaining
   *  legacy bag into its root bag (idempotent; promote-on-touch has
   *  already moved the active ones), then verifies EVERY legacy entry is
   *  shadowed at the root — per FILE, not per directory — before removing
   *  `__history__`. Any unshadowed or unrecognised entry retains the
   *  folder for a later pass. Runs detached + delayed after boot (see the
   *  constructor) and stays manually invocable via `/consolidate-history`
   *  as a force-run. The `__hive__/` and `hypercomb.io/` content roots
   *  drain via Store's relocation, not here — but reads union all four
   *  sources until every one is gone. */
  public readonly gcLegacyHistory = async (): Promise<{ bags: number; copied: number; removed: boolean }> => {
    const legacyRoot = this.historyRoot
    if (!legacyRoot) return { bags: 0, copied: 0, removed: true }  // already drained (or fresh participant)
    let bags = 0
    let copied = 0
    let allShadowed = true
    try {
      for await (const [name, handle] of (legacyRoot as any).entries()) {
        if (handle.kind !== 'directory' || !HistoryService.#SIG_RE.test(name)) {
          // Not a lineage bag — not ours to move; its presence defers removal.
          allShadowed = false
          continue
        }
        bags++
        const rootBag = await this.hiveRoot.getDirectoryHandle(name, { create: true })
        await this.#copyBagInto(handle as FileSystemDirectoryHandle, rootBag)
        // Per-file gate: every legacy entry must be confirmed at the root
        // bag. Directory existence alone is NOT enough — a copy that died
        // mid-bag on an earlier run must not pass the gate.
        if (await HistoryService.#dirShadowed(handle as FileSystemDirectoryHandle, rootBag)) copied++
        else allShadowed = false
      }
    } catch (err) {
      console.warn('[history] gcLegacyHistory: scan/copy failed — legacy __history__ left in place', err)
      return { bags, copied, removed: false }
    }
    if (!allShadowed) {
      console.warn(`[history] gcLegacyHistory: ${copied}/${bags} bags shadowed — legacy __history__ retained for a later pass`)
      return { bags, copied, removed: false }
    }
    const store = get<{ opfsRoot?: FileSystemDirectoryHandle }>('@hypercomb.social/Store')
    if (!store?.opfsRoot) return { bags, copied, removed: false }
    try {
      await store.opfsRoot.removeEntry(HistoryService.#LEGACY_HISTORY_DIRECTORY, { recursive: true })
      console.log(`[history] gcLegacyHistory: ${bags} bags shadowed at the root — legacy __history__ removed`)
      return { bags, copied, removed: true }
    } catch (err) {
      console.warn('[history] gcLegacyHistory: removeEntry(__history__) failed — left in place', err)
      return { bags, copied, removed: false }
    }
  }

  /** True when every FILE in `src` exists in `dst` WITH THE SAME BYTES and
   *  `src` holds no leftover subdirs.
   *
   *  BYTES, NOT NAMES. The union copy never overwrites, so on a same-name
   *  divergence — a legacy `0003` pointing at one layer and the root's
   *  `0003` pointing at another — the legacy marker was never copied, the
   *  name test then called it shadowed, and `__history__` was removed with
   *  the only copy of that generation inside it. A marker that differs is
   *  NOT shadowed; its presence keeps the legacy folder for a later pass,
   *  which is the only safe answer on never-wipe history. */
  static readonly #dirShadowed = async (
    src: FileSystemDirectoryHandle,
    dst: FileSystemDirectoryHandle,
  ): Promise<boolean> => {
    try {
      for await (const [name, handle] of (src as any).entries()) {
        if (handle.kind !== 'file') return false  // `__temporary__` straggler or unknown subdir
        let mine: ArrayBuffer
        let theirs: ArrayBuffer
        try {
          mine = await (await (handle as FileSystemFileHandle).getFile()).arrayBuffer()
          theirs = await (await (await dst.getFileHandle(name, { create: false })).getFile()).arrayBuffer()
        } catch { return false }
        if (mine.byteLength !== theirs.byteLength) return false
        const a = new Uint8Array(mine), b = new Uint8Array(theirs)
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
      }
      return true
    } catch { return false }
  }

  // -------------------------------------------------
  // sign('temporary') pool — soft-deleted marker archive
  // -------------------------------------------------
  //
  // Archived markers are keyed by the layer sig they point at, so
  // identical archived states dedup GLOBALLY (one pool, not one archive
  // per bag). The address is derived by convention — sha256 of the
  // UTF-8 bytes of 'temporary' — so any tier computes it with no
  // registry. The legacy per-bag `__temporary__` subdirs are drain
  // sources: absorbed into this pool and removed by the self-clean.

  static readonly #TEMPORARY_MEANING = 'temporary'
  static readonly #LEGACY_TEMPORARY_DIRECTORY = LEGACY_DIRECTORIES.temporary
  static readonly #LEGACY_HISTORY_DIRECTORY = LEGACY_DIRECTORIES.history

  #temporaryPoolPromise: Promise<FileSystemDirectoryHandle | null> | null = null
  readonly #temporaryPool = async (): Promise<FileSystemDirectoryHandle | null> => {
    if (this.#temporaryPoolPromise) {
      const cached = await this.#temporaryPoolPromise
      if (cached) return cached
      this.#temporaryPoolPromise = null  // Store wasn't ready — retry
    }
    this.#temporaryPoolPromise = (async (): Promise<FileSystemDirectoryHandle | null> => {
      const store = get<{
        getPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
        hypercombRoot?: FileSystemDirectoryHandle
      }>('@hypercomb.social/Store')
      try {
        if (store?.getPool) return await store.getPool(HistoryService.#TEMPORARY_MEANING)
        // Store without getPool — derive the address by convention.
        if (!store?.hypercombRoot) return null
        const sig = await SignatureService.sign(
          new TextEncoder().encode(HistoryService.#TEMPORARY_MEANING).buffer as ArrayBuffer)
        return await store.hypercombRoot.getDirectoryHandle(sig, { create: true })
      } catch { return null }
    })()
    return this.#temporaryPoolPromise
  }

  /** Drain one legacy `__temporary__` archive dir into the
   *  sign('temporary') pool: copy→remove per record, then a NON-recursive
   *  removeEntry that only succeeds once the dir is empty — a straggler
   *  is never destroyed. Mirrors Store's legacy record-pool absorb. */
  readonly #absorbTemporaryDir = async (
    dir: FileSystemDirectoryHandle,
    parent: FileSystemDirectoryHandle,
  ): Promise<void> => {
    const pool = await this.#temporaryPool()
    if (!pool) return
    try {
      for await (const [name, handle] of (dir as any).entries()) {
        if (handle.kind !== 'file') continue
        try {
          let present = true
          try { await pool.getFileHandle(name, { create: false }) } catch { present = false }
          if (!present) {
            const bytes = await (await (handle as FileSystemFileHandle).getFile()).arrayBuffer()
            const out = await pool.getFileHandle(name, { create: true })
            const w = await out.createWritable()
            await writeThenClose(w, bytes)
          }
          await dir.removeEntry(name)
        } catch { /* straggler — absorbed on a later pass */ }
      }
      await parent.removeEntry(HistoryService.#LEGACY_TEMPORARY_DIRECTORY)
    } catch { /* not yet empty — retried on a later pass */ }
  }

  /** Sweep root lineage bags for legacy `__temporary__` archive subdirs
   *  and absorb each into the sign('temporary') pool. Pool dirs are
   *  excluded via `#poolSigs`; anything unrecognised is untouched. Part
   *  of the detached self-clean — never on a render path. */
  readonly #absorbRootBagArchives = async (): Promise<void> => {
    const root = this.hiveRoot
    if (!root) return
    const pools = await this.#poolSigs()
    try {
      for await (const [name, handle] of (root as any).entries()) {
        if (handle.kind !== 'directory') continue
        if (!HistoryService.#SIG_RE.test(name) || pools.has(name)) continue
        let archive: FileSystemDirectoryHandle
        try {
          archive = await (handle as FileSystemDirectoryHandle)
            .getDirectoryHandle(HistoryService.#LEGACY_TEMPORARY_DIRECTORY, { create: false })
        } catch { continue }
        await this.#absorbTemporaryDir(archive, handle as FileSystemDirectoryHandle)
      }
    } catch { /* root unreadable — a later boot retries */ }
  }

  /**
   * Sign a lineage path to get the history bag signature.
   *
   * The preimage is the CANONICAL lineage key (see lineage-key.ts) — the same
   * helper the swarm mesh sig and ShowCellDrone use, so every site that names
   * this bag agrees byte-for-byte. Canonicalization folds invisible name
   * variation (punctuation, hyphens, en-dashes, NBSPs, doubled spaces) so two
   * paths a human reads as the same place hash to the SAME bag.
   */
  public readonly sign = async (lineage: any): Promise<string> => {
    const domain = String(lineage?.domain?.() ?? 'hypercomb.io')
    const explorerSegmentsRaw = lineage?.explorerSegments?.()

    // The bag's identity = the lineage's ancestry, nothing else.
    //
    // Bag IS the location: you're already there. Domain is a display
    // namespace (not part of identity). Room (space) and secret are
    // mesh-layer concerns — they apply when sharing identity to peers,
    // not when naming the local bag. Including any of those here would
    // mean "the bag for this lineage moves when you switch room or
    // secret," which is wrong: the bag IS the data, the data doesn't
    // move because you changed your mesh credentials.
    //
    // Discard `domain` parameter (still extracted for backward-compat
    // of the call surface) — sig is purely path-derived.
    void domain
    // THE ROOT LOCATION IS THE HOME MOLECULE. The empty path signs the bag
    // of `root-entries` (core/molecule-address.ts), not `sign('')`: the home
    // page draws its tiles from one chosen pool, and everything else at the
    // OPFS root is simply in its own group. The legacy `sign('')` bag arrives
    // through the raw-alias bridge below — `rawLineageKey([])` is '' and the
    // key is not, so the old root bag unions into the home bag on first
    // touch (highest marker wins) — and `commitLayer` mirrors every root
    // marker back into it, so an older build keeps reading a live root.
    const key = lineageKey(explorerSegmentsRaw) || homeMoleculeKey()

    // use SignatureStore.signText() for memoization — same lineage = same sig
    const sigStore = get<SignatureStore>('@hypercomb/SignatureStore')
    const sig = sigStore
      ? await sigStore.signText(key)
      : await SignatureService.sign(new TextEncoder().encode(key).buffer as ArrayBuffer)

    // Reverse map for the parent-chain fallback: a location sig is a
    // one-way hash, so this is the only way `#parentCarriedChild` can
    // recover the path (and thus the parent) from a sig it is handed.
    if (!this.#segmentsBySig.has(sig)) {
      const segs = Array.isArray(explorerSegmentsRaw)
        ? explorerSegmentsRaw.map(s => String(s ?? '').trim()).filter(Boolean)
        : []
      this.#segmentsBySig.set(sig, segs)
    }

    // Migration bridge: if canonicalization CHANGED the key, the tile's
    // pre-canonicalization history lives in the bag under the OLD raw-key sig.
    // Remember that mapping so #promoteBag can union the old bag into this new
    // canonical one (keeping the tile's committed history + head layer). Bounded
    // to punctuation-bearing names and computed once per canonical sig. Clean
    // names (raw === key) set no alias and take the unchanged path.
    const raw = rawLineageKey(explorerSegmentsRaw)
    if (raw !== key && !this.#rawAlias.has(sig)) {
      try {
        const rawSig = sigStore
          ? await sigStore.signText(raw)
          : await SignatureService.sign(new TextEncoder().encode(raw).buffer as ArrayBuffer)
        if (rawSig && rawSig !== sig) this.#rawAlias.set(sig, rawSig)
      } catch { /* best-effort — a later sign() retries */ }
    }
    return sig
  }

  // `record()` — the legacy op-log WRITER — is deleted. It allocated
  // numeric NNNNNNNN filenames in the same bag namespace as the
  // committer's markers and historically raced them (see
  // history-recorder.drone.ts). The read side (`replay`/`head`) survives
  // as a drain over old bags; the committer is the sole bag writer.

  /**
   * Replay all operations in a bag, in order.
   * If upTo is provided, stop at that index (inclusive).
   */
  public readonly replay = async (signature: string, upTo?: number): Promise<HistoryOp[]> => {
    // cache-only fast path: a full replay is memoized under the head it was
    // read under, and served only while that is still the head.
    const key = upTo === undefined ? this.#replayKey(signature) : null
    if (key) {
      const cached = this.#replayCache.get(signature)
      if (cached && cached.head === key.head && cached.stamp === key.stamp) {
        this.#replayCache.delete(signature)
        this.#replayCache.set(signature, cached)
        return cached.ops
      }
    }

    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(signature)
    } catch {
      return []
    }

    const entries: { name: string; handle: FileSystemFileHandle }[] = []
    for await (const [name, handle] of bag.entries()) {
      if (handle.kind !== 'file') continue
      entries.push({ name, handle: handle as FileSystemFileHandle })
    }

    entries.sort((a, b) => a.name.localeCompare(b.name))

    const ops: HistoryOp[] = []
    for (const entry of entries) {
      // CLASSIFY BY NAME, THEN `Number` — never `parseInt` with an isNaN
      // reject. `parseInt('4d0f8a11…', 10)` returns the PREFIX 4, so a
      // digit-leading pool member was read as op index 4 and JSON.parsed as a
      // HistoryOp; with `upTo` set, one that parsed HIGH fired the break below
      // and truncated a bounded replay to zero ops. `Number` of the same name
      // is NaN — the check parseInt's prefix semantics was defeating.
      if (classifyDirectoryEntry(entry.name) !== 'marker') continue
      const index = Number(entry.name)
      if (isNaN(index)) continue
      if (upTo !== undefined && index > upTo) break

      try {
        const file = await entry.handle.getFile()
        const text = await file.text()
        const op = JSON.parse(text) as HistoryOp
        ops.push(op)
      } catch {
        // skip corrupted entries
      }
    }

    if (key) {
      this.#replayCache.delete(signature)
      this.#replayCache.set(signature, { ...key, ops })
      while (this.#replayCache.size > HistoryService.#REPLAY_CACHE_CAP) {
        const oldest = this.#replayCache.keys().next().value
        if (oldest === undefined) break
        this.#replayCache.delete(oldest)
      }
    }
    return ops
  }

  /**
   * List all lineage bags (root bags + legacy drain sources —
   * `__history__`/`__hive__`/`hypercomb.io` — deduped, union-promoted).
   */
  public readonly list = async (): Promise<{ signature: string; count: number }[]> => {
    const result: { signature: string; count: number }[] = []
    const bags = await this.enumerateBags()

    for (const [signature, handle] of bags) {
      let count = 0
      for await (const [name, child] of (handle as any).entries()) {
        // MARKERS ARE THE REVISIONS. Counting every file inflated the number
        // every history surface shows by the pool members that share a
        // bare-word address with this bag.
        if (classifyDirectoryEntry(name, child.kind === 'directory') === 'marker') count++
      }
      result.push({ signature, count })
    }

    return result
  }

  /**
   * Return the latest operation index and contents for a given bag.
   */
  public readonly head = async (signature: string): Promise<{ index: number; op: HistoryOp } | null> => {
    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(signature)
    } catch {
      return null
    }

    let maxName = ''
    let maxHandle: FileSystemFileHandle | null = null

    // The head memo: the stamped marker is the max unless the next name in
    // sequence exists, and both are targeted lookups. A probe that finds a
    // peer's newer marker (or cannot answer) falls back to the walk.
    const probed = await this.#probeStampedMax(bag, signature)
    if (probed && probed === this.#headStamp.get(signature)) {
      try {
        maxHandle = await bag.getFileHandle(probed, { create: false })
        maxName = probed
      } catch { maxHandle = null }
    }

    if (!maxHandle) {
      for await (const [name, handle] of bag.entries()) {
        if (handle.kind !== 'file') continue
        // A RAW STRING MAX DOES NOT MERELY TOLERATE MEMBERS, IT PREFERS THEM.
        // Markers read `000000NN`, and essentially every 64-hex name sorts above
        // them ('00abc' > '00000012'; '9abc' > '99999999'), so an unguarded max
        // read the head of the lineage out of a pool member 100% of the time
        // once one was present.
        if (classifyDirectoryEntry(name) !== 'marker') continue
        if (name > maxName) {
          maxName = name
          maxHandle = handle as FileSystemFileHandle
        }
      }
    }

    if (!maxHandle) return null

    try {
      const file = await maxHandle.getFile()
      const text = await file.text()
      const op = JSON.parse(text) as HistoryOp
      return { index: Number(maxName), op }
    } catch {
      return null
    }
  }

  // The `layer.json` block (`getLayer`/`putLayer`/`updateLayer`) is
  // deleted: it MUTATED a fixed-name file in place inside sigbags —
  // anti-model (new content = new signature) — and had no live callers.
  // Layer state lives as immutable sig-named snapshots (commitLayer).

  /** The children manifest for a layer OBJECT: canonicalize, sign (the
   *  round-trip invariant — re-signing canonical content reproduces the
   *  layer's own sig), read the sign('manifests') pool. The manifest
   *  INLINES each child's layer (complete-or-absent), so it resolves
   *  child NAMES even when the child layer bytes are cold locally —
   *  the same fast path the renderer trusts. Membership writers use it
   *  as the fallback in childNamesOfStrict before refusing a SET. */
  public readonly childrenManifestFor = async (
    layer: { name?: string; [k: string]: unknown },
  ): Promise<Array<{ sig: string; layer: { name?: string; [k: string]: unknown } }> | null> => {
    try {
      const canonical = HistoryService.canonicalizeLayer(layer as LayerContent)
      const bytes = new TextEncoder().encode(JSON.stringify(canonical))
      const layerSig = await SignatureService.sign(bytes.buffer as ArrayBuffer)
      const store = get<{
        readChildrenManifest?: (sig: string) => Promise<Array<{ sig: string; layer: { name?: string; [k: string]: unknown } }> | null>
      }>('@hypercomb.social/Store')
      return await store?.readChildrenManifest?.(layerSig) ?? null
    } catch { return null }
  }

  // -------------------------------------------------
  // layer snapshots — signature-addressed history entries
  // -------------------------------------------------
  //
  // A lineage's history bag is a sig-named dir at the OPFS root:
  //
  //   <root>/{sign(lineage)}/
  //     00000000           ← pointer-record marker (empty layer, auto-minted)
  //     00000001           ← marker for the first user-event commit
  //     ...
  //
  // Markers are pointer records `{"layer":"<sig>"}`; the layer bytes
  // they name live as sig files at the flat root (store.writeLayerBytes
  // / getLayerPoolBytes). Max marker = current head. Soft-deleted
  // markers pool into the sign('temporary') pool keyed by layer sig, so
  // identical archived states dedup to one entry globally.
  //
  // LEGACY (drain sources, read-fallback only): bags stranded in
  // `__history__/`, `__hive__/` or `hypercomb.io/` union-promote to the
  // root bag on first touch — highest marker wins; per-bag
  // `__temporary__` archives absorb into the sign('temporary') pool.
  // Pre-merkle bags whose marker bytes ARE the layer JSON migrate
  // opportunistically on read (see #opportunisticMigrateMarker).

  /**
   * Canonicalize a layer so byte-equal content produces byte-equal JSON.
   *
   * THE IMPLEMENTATION LIVES IN `canonical-layer.ts` — a pure module with no
   * browser/IoC dependency, so a second implementation's conformance vector
   * generator can import it directly. This static is a re-export kept for the
   * existing call sites; do not fork the logic back in here.
   */
  static readonly canonicalizeLayer = canonicalizeLayer<LayerContent>

  /** Promote legacy artifact signatures to deterministic typed incidences at
   *  the write boundary. Reads stay passive; the next ordinary layer write is
   *  what materializes the healed metadata records. */
  static readonly #canonicalArtifactReferences = async (
    layer: LayerContent,
  ): Promise<LayerContent> => {
    const store = get<{
      getResourceLocal?: (sig: string) => Promise<Blob | null>
      putResource?: (blob: Blob) => Promise<string>
    }>('@hypercomb.social/Store')
    if (!store?.getResourceLocal || !store.putResource) return layer

    const healed = await healLegacyLayer(layer, {
      sign: async bytes => SignatureService.sign(
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      ),
      readMeta: async (sig): Promise<MetaEnvelope | null> => {
        const blob = await store.getResourceLocal!(sig)
        if (!blob || blob.size > 64 * 1024) return null
        try {
          const parsed = JSON.parse(await blob.text())
          return isMetaEnvelope(parsed) ? parsed : null
        } catch { return null }
      },
      materialize: async record => {
        if (record.kind !== 'meta') return
        const exact = record.bytes.buffer.slice(
          record.bytes.byteOffset,
          record.bytes.byteOffset + record.bytes.byteLength,
        ) as ArrayBuffer
        const written = await store.putResource!(new Blob([exact], { type: 'application/json' }))
        if (written !== record.sig) {
          throw new Error(`[history] metadata write mismatch: expected ${record.sig}, got ${written}`)
        }
      },
    })
    if (healed.incompatible.length > 0) {
      throw new Error(`[history] invalid artifact references in: ${healed.incompatible.join(', ')}`)
    }
    return healed.layer as LayerContent
  }

  /**
   * Commit a complete layer snapshot for a lineage.
   *
   * Two writes per commit:
   *   1. layer bytes → sig-named file at the flat OPFS root
   *      (store.writeLayerBytes; layerSig = sha256 of the canonical
   *      layer JSON);
   *   2. a POINTER-RECORD marker — `{"layer":"<layerSig>"}` — appended
   *      to the lineage's root bag. The marker is META (names which layer
   *      this revision points at); the layer itself is root content. Bag:
   *
   *   <root>/{lineageSig}/00000000  ← marker for the empty layer (auto-minted on first touch)
   *   <root>/{lineageSig}/00000001  ← marker for the first user-event commit
   *   <root>/{lineageSig}/00000002
   *   ...
   *
   * Each NNNNNNNN file is a pointer record, NOT a layer; the highest
   * number is the current revision (history = the run, current = max).
   * The layer's identity is `layerSig`; parents reference each child's
   * current `layerSig` in their `children` array — the cascade walk
   * ancestors do upstream of every commit produces a new layer + marker
   * at each level, so the root lineage's latest layer sig IS the global
   * merkle root.
   *
   * (Legacy markers stored the full layer JSON inline; readers still
   *  handle both via `extractLayerSigFromMarker`, migrating on read.)
   *
   * commitLayer writes ONE marker for ONE lineage. Cascade is orchestrated
   * by the caller (LayerCommitter): walk leaf → root, calling commitLayer
   * at each level with that level's freshly-assembled layer (which
   * references its children's just-committed layer sigs).
   *
   * @returns the new layer's sig (sha256 of the canonical layer bytes) —
   *          also what the freshly-written marker points at.
   */
  public readonly commitLayer = async (
    locationSig: string,
    layer: LayerContent,
    /** The marker the caller's head was read from (`headMarkerOf` right
     *  after `latestMarkerSigFor`). When it is given and the head has moved
     *  since — another tab's marker arrived — the commit refuses with
     *  `StaleHeadError` instead of writing a layer built on the old head. */
    base?: { marker?: string | null },
  ): Promise<string> => {
    // PREVIEW GUARD: a location whose head is a preview seed must never
    // gain a real marker — the seed-materialization below would fold a
    // FOREIGN branch into the visitor's lineage without the adopt gesture.
    // LayerCommitter refuses user commits wholesale while a preview is
    // active; this is the safety net for any direct commitLayer caller.
    if (this.#previewSeeds.has(locationSig)) {
      throw new Error('[history] refusing to commit at a previewed location — adopt or dismiss the preview first')
    }
    const { sig: layerSig, bytes, layer: canonical } = await HistoryService.#signLayer(layer)

    // Dedup: if this sig matches the bag's current latest (real head or
    // this session's virtual seed), the layer is unchanged. Skip the
    // write — no meaningless markers; a virtual seed stays virtual.
    const lastSig = this.#headSigFor(locationSig)
    if (lastSig === layerSig) return layerSig

    // THE HEAD MOVED UNDER THIS COMMIT. Between the caller's read and this
    // write, this tab learned of a newer marker (another tab's, announced or
    // read cold). The layer was built on the old head; writing it would drop
    // that tab's change.
    const baseMarker = base?.marker || ''
    if (baseMarker && this.#headStamp.get(locationSig) !== baseMarker) {
      throw await this.#staleHead(locationSig, `head moved past ${baseMarker} during the commit`)
    }

    const bag = await this.getBag(locationSig)
    await this.#ensureEmptyMarker(bag, canonical.name, locationSig)

    // Materialize a pending VIRTUAL seed as a real marker FIRST, so the
    // bag's timeline reads empty → pasted state → this commit, and undo
    // of the first edit inside a pasted subtree lands on the pasted
    // state instead of an empty page. The seed's bytes are already
    // pool-resident (they are the parent-carried layer).
    const seeded = this.#seededHeadByLineage.get(locationSig)
    this.#seededHeadByLineage.delete(locationSig)
    /** The seed marker THIS commit wrote, if any — a bag max that is ours. */
    let seedWritten = ''
    if (seeded && seeded !== layerSig) {
      try {
        const seedList = this.#layerListCache.get(locationSig)
        const seedMarkerName = (seedList && seedList.length > 0)
          ? markerNameOf(HistoryService.#listMax(seedList) + 1)
          : await this.#nextMarkerName(bag, locationSig)
        // Null = past the 8-digit ceiling. Refuse rather than pad-and-hope:
        // a nine-digit name is written but invisible to every reader.
        if (!seedMarkerName) throw new Error('[history] seed marker is past the marker ceiling')
        const { bytes: seedBytes } = await writeLayerMarker(bag, seeded, seedMarkerName)
        seedWritten = seedMarkerName
        EffectBus.emit('history:marker-wrote', {
          lineageSig: locationSig,
          markerName: seedMarkerName,
          bytes: seedBytes.buffer as ArrayBuffer,
        })
        this.#announceMarker(locationSig, seedMarkerName)
        if (seedList) seedList.push({ layerSig: seeded, at: Date.now(), filename: seedMarkerName })
      } catch { /* best-effort — the commit below is still correct without it */ }
    }

    // Seedability can change with every commit (a parent gaining a rich
    // child makes that child's husk seedable) — drop the memo.
    this.#huskUnseedable.clear()

    // Pool write FIRST — the marker (about to be written) is a pointer
    // record referencing this sig. The pool entry must exist by the time
    // any reader resolves the marker, so we await it before the marker
    // write. Subsequent reads (this session or after reload) find the
    // bytes via store.getLayerPoolBytes(layerSig).
    const store = get<{
      writeLayerBytes?: (sig: string, b: ArrayBuffer) => Promise<void>
    }>('@hypercomb.social/Store')
    if (store?.writeLayerBytes) {
      await store.writeLayerBytes(layerSig, bytes.buffer as ArrayBuffer)
    }

    // Write marker as a POINTER RECORD: {"layer": "<sig>"}. The
    // layer bytes themselves live in the pool (written above). The
    // marker is the revision; supporting-data sigs (context, decorations,
    // receipts) can be added as additional fields without changing
    // anything else. Cursor traversal still works against marker
    // filenames (NNNNNNNN); each marker yields its layerSig via the
    // pointer record.
    // Marker name: when the in-memory marker list is warm its max
    // filename is the bag's max — sequence numbers only grow (flatten
    // archives below the first post-flatten commit, whose number
    // #nextMarkerName derived from live ∪ archive; deletions drop the
    // cache entirely). Cold cache → one O(markers) enumeration, after
    // which listLayers' next scan re-warms it.
    const knownList = this.#layerListCache.get(locationSig)
    const scanned = { liveMax: '' }
    const markerName = (knownList && knownList.length > 0)
      ? markerNameOf(HistoryService.#listMax(knownList) + 1)
      : await this.#nextMarkerName(bag, locationSig, scanned)
    if (!markerName) throw new Error(`[history] lineage ${locationSig.slice(0, 8)}… is at the marker ceiling; refusing to mint an out-of-range name`)
    // ANOTHER WRITER MOVED THIS BAG (a second tab of the same hive). The cold
    // name scan sees a max marker newer than the one this head was read from:
    // the layer above was built on a head that is no longer the bag's max, and
    // writing it would silently drop the other tab's change. Re-read the head
    // and hand the caller a stale-head refusal so it re-applies its change.
    const builtOn = baseMarker || this.#headStamp.get(locationSig)
    if (builtOn && scanned.liveMax && scanned.liveMax > builtOn && scanned.liveMax !== seedWritten) {
      throw await this.#staleHead(locationSig, `bag max ${scanned.liveMax} is past this tab's head ${builtOn}`)
    }
    let markerBytes: Uint8Array
    try {
      ({ bytes: markerBytes } = await writeLayerMarker(bag, layerSig, markerName))
    } catch (error) {
      // The warm path's max + 1 was taken by another writer. Never overwrite:
      // the marker is an immutable revision. Same refusal as above.
      if (!HistoryService.#isMarkerExists(error)) throw error
      throw await this.#staleHead(locationSig, `marker ${markerName} already exists`)
    }
    EffectBus.emit('history:marker-wrote', {
      lineageSig: locationSig,
      markerName,
      bytes: markerBytes.buffer as ArrayBuffer,
    })
    this.#announceMarker(locationSig, markerName)
    await this.#mirrorHomeMarker(locationSig, markerName, markerBytes.buffer as ArrayBuffer)

    // Keep the in-memory marker list coherent: the entry we just wrote
    // IS the bag's new tail. cursor.onNewLayer reads it via listLayers'
    // warm path instead of re-scanning the whole bag.
    if (knownList) knownList.push({ layerSig, at: Date.now(), filename: markerName })

    // The flat root is the only writer destination. No legacy mirror —
    // sig is hash(bytes), one root entry per sig, content-addressed and
    // never stale. The legacy `__optimized__`/`__layers__` dirs are
    // read-fallback drain sources only (resolved inside Store).

    // Children manifest: derived by ManifestOptimizerDrone during the
    // processor's optimize phase (idle, after synchronize). It queues
    // this layer's sig off the 'content:wrote' effect emitted below and
    // writes the complete-or-absent manifest into the sign('manifests')
    // pool keyed by this layer sig. The commit path mints truth only.

    // Hot-cache the just-written bytes so the cursor's next read does not
    // round-trip OPFS / re-hash — getLayerContent picks it up directly.
    const cacheMap = this.#markerBytesCache.get(locationSig)
      ?? (this.#markerBytesCache.set(locationSig, new Map()), this.#markerBytesCache.get(locationSig)!)
    cacheMap.set(layerSig, bytes.buffer as ArrayBuffer)

    // Preloader cache: map every sig we've touched to its bytes,
    // globally (not per-lineage). Lookup by sig anywhere in the
    // app: instant. Also remember the lineage's CURRENT sig so a
    // resolver can ask "what's the latest sig for /A/B?" without
    // re-reading the bag.
    this.#preloaderCache.set(layerSig, bytes.buffer as ArrayBuffer)
    this.#parsedLayerCache.set(layerSig, canonical)
    this.#setHead(locationSig, layerSig)
    this.#noteHeadDerived(locationSig, markerName)
    this.#scheduleHeadPersist()

    // Announce the commit. Subscribers pick it up through EffectBus; the
    // ones that SEND the bytes anywhere are behind a participant opt-in.
    // This emit is a notification, never itself an act of publishing
    // (documentation/write-conformance.md check 10).
    EffectBus.emit('content:wrote', { sig: layerSig, kind: 'layer' as const, bytes: bytes.buffer as ArrayBuffer })

    return layerSig
  }

  /**
   * Ensure `00000000` exists in the bag with the empty layer for this
   * lineage's name. Bag's first touch always plants this empty marker
   * so undo has a concrete pre-history landing spot and the bag is
   * never empty once visited.
   *
   * The empty marker's sig is also mirrored into the preloader cache
   * so callers that look it up by sig hit warm without re-reading the
   * file.
   */
  readonly #ensureEmptyMarker = (
    bag: FileSystemDirectoryHandle,
    name: string,
    locationSig?: string,
  ): Promise<void> => {
    // ONE PLANT PER BAG AT A TIME. The marker file exists, empty, from the
    // moment the first plant creates it until its bytes are closed. A second
    // first-read of the same bag used to see "it exists", return at once and
    // read those zero bytes as the bag's head (see #settledMarkerBytes): the
    // second caller now waits for the plant that is under way.
    if (!locationSig) return this.#plantEmptyMarker(bag, name, locationSig)
    const under = this.#plantsUnderWay.get(locationSig)
    if (under) return under
    const plant = this.#plantEmptyMarker(bag, name, locationSig)
      .finally(() => { this.#plantsUnderWay.delete(locationSig) })
    this.#plantsUnderWay.set(locationSig, plant)
    return plant
  }
  readonly #plantsUnderWay = new Map<string, Promise<void>>()

  /** How long a marker that reads as zero bytes is waited on, in steps. */
  static readonly #MARKER_SETTLE_MS = [4, 8, 16, 32, 64, 128, 256]

  /**
   * A MARKER'S BYTES, ONCE THEY ARE THERE. A marker file is created empty and
   * filled when its writer closes (core `writeLayerMarker`), so a reader in
   * that window — another call in this tab, another tab — reads zero bytes.
   * Zero bytes are not a marker: a pointer record and a legacy layer are both
   * JSON. Read as a legacy layer they hash to the signature of nothing, which
   * no store can hold (it is also the root lineage bag's address), and the
   * commit that asked linked that signature into the parent as the tile:
   * a child nobody can ever read, which then blocked every write that
   * re-lists its siblings. Wait for the write; if the file stays empty the
   * write was interrupted and the read REFUSES rather than invent a head.
   */
  readonly #settledMarkerBytes = async (
    handle: FileSystemFileHandle,
    lineageSig: string,
    markerName: string,
  ): Promise<ArrayBuffer> => {
    let bytes = await (await handle.getFile()).arrayBuffer()
    for (const wait of HistoryService.#MARKER_SETTLE_MS) {
      if (bytes.byteLength > 0) return bytes
      await new Promise<void>(resolve => setTimeout(resolve, wait))
      bytes = await (await handle.getFile()).arrayBuffer()
    }
    if (bytes.byteLength > 0) return bytes
    throw new Error(`[history] marker ${markerName} of ${lineageSig.slice(0, 8)} is empty — its write did not finish; nothing was read from it`)
  }

  static #zeroBytesSig: Promise<string> | null = null
  /** The signature of zero bytes. Derived, never written down. */
  static readonly #signatureOfNothing = (): Promise<string> =>
    (HistoryService.#zeroBytesSig ??= SignatureService.sign(new ArrayBuffer(0)))

  /**
   * IS THIS CHILD REFERENCE DEAD — a reference that names the signature of
   * zero bytes, directly or through its envelope? A layer is a JSON document,
   * so nothing anywhere can answer that signature with a layer: the reference
   * is not cold (bytes that have not arrived), it is unresolvable for good.
   * The race above wrote such references before it was closed; a strict
   * reader asks this before it calls an unreadable child a cold miss, so one
   * dead reference no longer freezes the page it sits on. The reference is
   * never removed here, and the tile it should have named is untouched in
   * its own bag.
   */
  public readonly isDeadLayerReference = async (sig: string): Promise<boolean> => {
    const reference = String(sig ?? '').toLowerCase()
    if (!HistoryService.#SIG_RE.test(reference)) return false
    const nothing = await HistoryService.#signatureOfNothing()
    if (reference === nothing) return true
    if (!this.#metaLayerTarget.has(reference)) {
      try { await this.#resolveLayerLocal(reference) } catch { return false }
    }
    return this.#metaLayerTarget.get(reference) === nothing
  }

  readonly #plantEmptyMarker = async (
    bag: FileSystemDirectoryHandle,
    name: string,
    locationSig?: string,
  ): Promise<void> => {
    let exists = true
    try { await bag.getFileHandle('00000000', { create: false }) } catch { exists = false }
    if (exists) return
    // Planting 00000000 changes the bag's marker set outside the
    // commitLayer append path — drop the in-memory marker list so the
    // next listLayers re-scans (the bag is brand-new here, so the
    // re-scan is O(1)).
    if (locationSig) this.#layerListCache.delete(locationSig)
    const empty = HistoryService.canonicalizeLayer(emptyLayer(name))
    const json = JSON.stringify(empty)
    const bytes = new TextEncoder().encode(json)
    const sig = await SignatureService.sign(bytes.buffer as ArrayBuffer)

    // Pool write FIRST — the 00000000 marker is a pointer to the empty
    // layer; the pool must hold its bytes when the marker becomes readable.
    const store = get<{
      writeLayerBytes?: (sig: string, b: ArrayBuffer) => Promise<void>
    }>('@hypercomb.social/Store')
    if (store?.writeLayerBytes) {
      await store.writeLayerBytes(sig, bytes.buffer as ArrayBuffer)
    }

    // Write the 00000000 marker as a POINTER RECORD pointing at the
    // empty layer's sig.
    // Two first reads of a new bag can both pass the existence check above
    // while the sign/store awaits run. writeLayerMarker refuses to replace a
    // marker; the empty layer is determined by the name, so a racer that got
    // here first wrote these same bytes and there is nothing left to do.
    let markerBytes: Uint8Array
    try { ({ bytes: markerBytes } = await writeLayerMarker(bag, sig, '00000000')) }
    catch (error) {
      let raced = true
      try { await bag.getFileHandle('00000000', { create: false }) } catch { raced = false }
      if (!raced) throw error
      return
    }
    if (locationSig) {
      EffectBus.emit('history:marker-wrote', {
        lineageSig: locationSig,
        markerName: '00000000',
        bytes: markerBytes.buffer as ArrayBuffer,
      })
    }

    // Mirror the LAYER bytes (not marker bytes) into the preloader cache
    // — sig→content lookups want the layer JSON, not the marker JSON.
    this.#preloaderCache.set(sig, bytes.buffer as ArrayBuffer)
    this.#parsedLayerCache.set(sig, empty)
  }

  /**
   * Return the sig of the lineage's CURRENT layer bytes.
   *
   * Source of truth: the lineage sigbag at `<root>/<lineageSig>/` (the
   * OPFS root; legacy `__history__`/`__hive__`/`hypercomb.io` bags are
   * read-fallback drain sources, union-promoted on touch). If it has
   * markers, return the latest marker's content sig. If it's empty (or
   * doesn't exist yet), MATERIALIZE the empty marker `00000000` on
   * disk for this name, then return the sig of those real bytes.
   *
   * No virtual / name-derived sigs. Every sig the cascade hands to a
   * parent is the hash of bytes that physically exist in the bag.
   * The only named primitive in the system is `<lineageSig>` itself —
   * the bag directory — and the marker filenames `NNNNNNNN`. Cell
   * names live INSIDE the marker JSON (`{name, children?}`), never as
   * folder names anywhere else.
   */
  public readonly latestMarkerSigFor = async (
    lineageSig: string,
    name: string,
  ): Promise<string> => {
    // Never let the commit chain read a restored-but-unvalidated head: a
    // stale prev-layer here gets minted BACK into the bag as a new marker
    // — the regression becomes permanent truth (2026-07-16). Validate
    // first; if the store root isn't ready the cold read below owns it.
    if (this.#headUnvalidated.has(lineageSig)) {
      try { await this.#validateRestoredHead(lineageSig) }
      catch { /* store root not ready — fall through to the bag read */ }
    }
    // Hot path: housekeeping invariant says #latestSigByLineage tracks
    // the bag's current head, kept in sync by commitLayer (and
    // invalidated by removeEntries / mergeEntries / promoteToHead).
    // If we've got an entry, AND its bytes are in the preloader, we
    // already know the answer — no OPFS work. A bare head still routes
    // through the husk check (see currentLayerAt — same fingerprint).
    const cached = this.#headSigFor(lineageSig)
    if (cached && this.#preloaderCache.has(cached)) {
      if (this.#seededHeadByLineage.get(lineageSig) === cached) return cached
      const parsed = this.#parsedLayerCache.get(cached)
      if (parsed && isBareLayer(parsed)) {
        const carried = await this.#maybeSeedOverHusk(lineageSig)
        if (carried) return carried.sig
      }
      return cached
    }

    // Read WITHOUT creating: an absent bag is a fact the parent-chain
    // fallback needs to see, not a directory to materialize.
    let bag: FileSystemDirectoryHandle | null = null
    try { bag = await this.bagForRead(lineageSig) } catch { bag = null }

    let latestName = ''
    if (bag) {
      // The packed store names the head from its index in one round trip;
      // listing every marker to find the highest was the bulk of the boot
      // warm-up's store traffic (2026-11-12). `undefined` = this backend
      // cannot say, so walk as before.
      const head = await (bag as { latestMarker?: () => Promise<{ name: string } | null | undefined> })
        .latestMarker?.()
      if (head !== undefined) {
        if (head && HistoryService.#MARKER_RE.test(head.name)) latestName = head.name
      } else {
        for await (const [entryName, handle] of (bag as any).entries()) {
          if (handle.kind !== 'file') continue
          if (!HistoryService.#MARKER_RE.test(entryName)) continue
          if (entryName > latestName) latestName = entryName
        }
      }
    }

    if (!latestName) {
      // No bag / no markers. Before minting a husk, ask the PARENT: a
      // pasted or adopted path carries its full layer in the parent's
      // children — seed the session's virtual head from it. The husk
      // mint remains ONLY for genuinely-new names (the create path
      // takes the minted empty sig as the new child's first layer).
      const cold: { cold?: boolean } = {}
      const carried = await this.#parentCarriedChild(lineageSig, cold)
      if (carried && !isBareLayer(carried.layer)) {
        this.#seedVirtualHead(lineageSig, carried.sig)
        return carried.sig
      }
      if (cold.cold) {
        // The parent chain was COLD — "couldn't see a carried child",
        // not "there is none". Minting the empty marker here turns a
        // transient miss into on-disk truth: the husk becomes the bag's
        // head, the next commit lands on top of it, and the cascade
        // re-points the parent at a childless head — the real subtree
        // silently unlinks ("tiles randomly disappear"). Answer with the
        // empty layer's sig WITHOUT planting a marker: the bytes are
        // pool-written (inert, content-addressed) so anything minted
        // against this sig stays resolvable, but the bag stays empty and
        // the next read re-asks the parent once it warms.
        const empty = HistoryService.canonicalizeLayer(emptyLayer(name))
        const { sig, bytes } = await HistoryService.#signLayer(empty)
        await HistoryService.#poolWriteLayer(sig, bytes)
        this.#preloaderCache.set(sig, bytes.buffer as ArrayBuffer)
        this.#parsedLayerCache.set(sig, empty)
        return sig
      }
      // Brand-new bag (authoritative: the parent chain resolved warm and
      // carries nothing under this name): materialize the empty marker on
      // disk so its sig is the hash of real file bytes, not a virtual
      // computation.
      bag = await this.getBag(lineageSig)
      await this.#ensureEmptyMarker(bag, name, lineageSig)
      latestName = '00000000'
    }

    const handle = await bag!.getFileHandle(latestName, { create: false })
    // THE SIG HANDED TO A PARENT IS THE HASH OF BYTES THAT EXIST: a marker
    // still being written is waited on, never read as an empty layer.
    const bytes = await this.#settledMarkerBytes(handle, lineageSig, latestName)
    // Extract layer sig — handles both modern pointer records and
    // legacy markers (where bytes ARE the layer JSON).
    const { layerSig, isPointer } = await extractLayerSigFromMarker(bytes)
    if (!isPointer) {
      // Legacy: marker bytes == layer bytes. Cache them, and put the
      // layer bytes at the root so sig reads find them. The marker itself
      // is never rewritten (see #opportunisticMigrateMarker).
      this.#preloaderCache.set(layerSig, bytes)
      this.#opportunisticMigrateMarker(layerSig, bytes, handle)
    }
    this.#setHead(lineageSig, layerSig)
    this.#noteHeadDerived(lineageSig, latestName)
    // Husk-only bag (max marker IS the genesis marker and it reads
    // bare): pre-seeding-era renders minted these for never-visited
    // children — prefer the parent-carried rich layer.
    if (latestName === '00000000') {
      const parsed = await this.getLayerBySig(layerSig)
      if (isBareLayer(parsed)) {
        const carried = await this.#maybeSeedOverHusk(lineageSig)
        if (carried) return carried.sig
      }
    }
    return layerSig
  }

  /**
   * A LEGACY MARKER IS READ, NEVER REWRITTEN. Markers written before the
   * pointer shape carry the layer JSON itself; `extractLayerSigFromMarker`
   * reads them forever. This used to schedule a marker REWRITE into the
   * pointer shape from the read path — a write nobody asked for, on a file
   * whose bytes other readers and replicas hold, from the one path that is
   * supposed to be pure (adjudication nit; data never heals). What remains
   * is the harmless half: the layer bytes the marker inlines are put at the
   * flat root so `getLayerBySig` finds them — a content write, addressed by
   * its own hash, idempotent, and refused by `writeLayerBytes` if the bytes
   * ever failed to match.
   */
  #opportunisticMigrateMarker = (
    layerSig: string,
    bytes: ArrayBuffer,
    _markerHandle: FileSystemFileHandle | null,
  ): void => {
    const store = get<{
      writeLayerBytes?: (sig: string, b: ArrayBuffer) => Promise<void>
    }>('@hypercomb.social/Store')
    if (!store?.writeLayerBytes) return
    const schedule: (cb: () => void) => void =
      typeof (window as any).requestIdleCallback === 'function'
        ? (cb) => (window as any).requestIdleCallback(cb, { timeout: 5_000 })
        : (cb) => setTimeout(cb, 0)
    schedule(async () => {
      try { await store.writeLayerBytes!(layerSig, bytes) } catch { /* best-effort cache fill */ }
    })
  }


  /**
   * Head = the chronologically latest marker. Returns null when the
   * location has no markers yet.
   */
  public readonly headLayer = async (
    locationSig: string,
  ): Promise<(LayerEntry & { index: number; filename: string }) | null> => {
    const all = await this.listLayers(locationSig)
    if (all.length === 0) return null
    return all[all.length - 1]
  }

  /**
   * The head marker in ONE read, for a reader that needs only the head — the
   * genome census, once per location per run (2026-11-12). `headLayer` goes
   * through `listLayers`, which on a cold bag reads EVERY marker in it to
   * return the last; the packed store names the newest marker from its index
   * instead (`latestMarker`, the worker's `dir_head`).
   *
   * Read-only: it never materializes an empty marker and never migrates a
   * legacy one. `undefined` = it cannot answer the way `headLayer` would —
   * a warm list (headLayer is free then), a store with no `latestMarker`, or
   * a newest marker that is not a canonical pointer record (listLayers would
   * skip it, so let it) — and the caller falls back to headLayer.
   */
  public readonly headMarker = async (
    locationSig: string,
  ): Promise<{ filename: string; layerSig: string; bytes: ArrayBuffer } | null | undefined> => {
    if (this.#layerListCache.has(locationSig)) return undefined
    let bag: FileSystemDirectoryHandle
    try { bag = await this.bagForRead(locationSig) } catch { return null }
    const latest = (bag as { latestMarker?: () => Promise<{ name: string; bytes: Uint8Array } | null | undefined> }).latestMarker
    if (!latest) return undefined
    const head = await latest.call(bag)
    if (head === undefined) return undefined
    if (head === null) return null
    if (!HistoryService.#MARKER_RE.test(head.name)) return undefined
    const bytes = head.bytes.slice().buffer as ArrayBuffer
    if (HistoryService.#SIG_RE.test(new TextDecoder().decode(bytes).trim())) return undefined
    const { layerSig, isPointer } = await extractLayerSigFromMarker(bytes)
    if (!isPointer || !HistoryService.#SIG_RE.test(layerSig)) return undefined
    return { filename: head.name, layerSig, bytes }
  }

  /**
   * Filename convention at the bag root:
   *   - 8-digit numeric (NNNNNNNN) → marker file
   *
   * The marker file's content IS the full layer JSON. The marker's
   * "sig" is sha256 of its bytes. Anything else in the bag is foreign
   * and gets quarantined.
   */
  static readonly #SIG_RE = /^[a-f0-9]{64}$/
  static readonly #MARKER_RE = /^\d{8}$/

  /**
   * List all marker entries for a lineage's bag, sorted by filename
   * (numeric ascending). The first element is the empty layer
   * (`00000000`); the last element is the current head.
   *
   * `layerSig` for each entry is sha256 of the marker file's bytes —
   * computed at read time from the file content (not stored anywhere).
   * Two markers with identical content have the same `layerSig`; the
   * filenames stay distinct (they're the per-event timeline).
   */
  /**
   * Cheap list of every marker file in the bag — names only, no bytes
   * read, no parse, no filter beyond the marker-name regex. The viewer
   * uses this as the source of truth for "what files exist right now"
   * and resolves content lazily through `readMarker` with a per-bag
   * per-filename cache. Returns empty array if the bag doesn't exist
   * yet.
   *
   * Marker contents are immutable (markers are append-only and content-
   * addressed at write), so a filename-keyed cache never needs
   * invalidation. Re-reading the directory listing on every render is
   * cheap (an OPFS dir enumeration is one syscall-ish, no I/O on the
   * files themselves) and guarantees the viewer reflects whatever is
   * currently on disk — no stale "X says total=N but only 1 row
   * rendered" desync.
   */
  public readonly listMarkerFilenames = async (
    locationSig: string,
  ): Promise<readonly string[]> => {
    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(locationSig)
    } catch {
      return []
    }
    const names: string[] = []
    for await (const [name, handle] of (bag as any).entries()) {
      if (handle.kind !== 'file') continue
      if (!HistoryService.#MARKER_RE.test(name)) continue
      names.push(name)
    }
    names.sort((a, b) => a.localeCompare(b))
    return names
  }

  /**
   * Has this location NEVER been written — no marker in its bag, no head
   * known? True only on a certain answer: a bag that could not be read, or a
   * remembered head whose bag is gone, is NOT an untouched location, so a
   * caller that skips a safety step on `true` never skips it on a doubt.
   * (`listMarkerFilenames` cannot say this: it answers `[]` for both.)
   */
  public readonly isUntouched = async (locationSig: string): Promise<boolean> => {
    if (this.#headSigFor(locationSig)) return false
    try {
      const bag = await this.bagForRead(locationSig)
      for await (const [name, handle] of (bag as any).entries()) {
        if (handle.kind === 'file' && HistoryService.#MARKER_RE.test(name)) return false
      }
      return true
    } catch (err) {
      // A legacy bag that failed to move across also reads as absent here; only a finished move makes absence certain.
      return this.#promotedBags.has(locationSig) && (err as { name?: string } | null)?.name === 'NotFoundError'
    }
  }

  /**
   * Read and parse one marker by filename. Returns the raw bytes, the
   * parsed JSON (or null on parse failure — caller decides how to
   * surface it), the file's lastModified timestamp, and the bytes' sig.
   * No filtering — even non-canonical files come back so the viewer
   * can display "something is here, here's what it looks like" instead
   * of silently dropping the row.
   */
  public readonly readMarker = async (
    locationSig: string,
    filename: string,
  ): Promise<{ bytes: ArrayBuffer; parsed: LayerContent | null; layerSig: string; at: number; rawText: string } | null> => {
    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(locationSig)
    } catch {
      return null
    }
    let handle: FileSystemFileHandle
    try {
      handle = await bag.getFileHandle(filename)
    } catch {
      return null
    }
    try {
      const file = await handle.getFile()
      const bytes = await file.arrayBuffer()
      const rawText = new TextDecoder().decode(bytes)

      // Extract the canonical layer sig from either marker shape.
      // Pointer record → sig is the value inside the marker; legacy
      // → sig is hash(bytes).
      const { layerSig, isPointer } = await extractLayerSigFromMarker(bytes)

      // Resolve the actual layer content for the viewer. Pointer markers
      // have their layer bytes in the pool — go through getLayerBySig
      // so the viewer sees `{name, children, ...}`, not `{layer:<sig>}`.
      // Legacy markers parse directly.
      let parsed: LayerContent | null = null
      if (isPointer) {
        parsed = await this.getLayerBySig(layerSig)
      } else {
        try {
          const obj = JSON.parse(rawText)
          if (obj && typeof obj === 'object' && typeof obj.name === 'string') {
            parsed = HistoryService.#hydrateLayer(obj as LayerContent)
            // Legacy marker surfaced via the viewer — migrate it so
            // subsequent reads route through the pool exclusively.
            this.#preloaderCache.set(layerSig, bytes)
            this.#opportunisticMigrateMarker(layerSig, bytes, handle)
          }
        } catch { /* leave parsed null; viewer surfaces raw */ }
      }
      return { bytes, parsed, layerSig, at: file.lastModified, rawText }
    } catch {
      return null
    }
  }

  public readonly listLayers = async (
    locationSig: string,
  ): Promise<Array<LayerEntry & { index: number; filename: string }>> => {
    // Warm path: the in-memory marker list is maintained by commitLayer
    // (append) and invalidated by every marker-deleting path. Returning
    // it here keeps cursor.onNewLayer — which runs after EVERY commit —
    // from re-reading the whole bag (O(history-depth) OPFS reads).
    const cachedList = this.#layerListCache.get(locationSig)
    if (cachedList) {
      return cachedList.map((entry, position) => ({ ...entry, index: position }))
    }

    // SKIP non-canonical entries; do NOT delete them. Auto-delete on
    // every read is destructive and not user-driven — a single bad
    // detection rule could erase real markers and lose history. To
    // explicitly purge non-canonical files, the user can run /flatten
    // which calls #quarantineNonLayerFiles via a dedicated path.
    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(locationSig)
    } catch {
      return []
    }

    const markers: Array<LayerEntry & { filename: string }> = []
    for await (const [name, handle] of (bag as any).entries()) {
      if (handle.kind !== 'file') continue
      if (!HistoryService.#MARKER_RE.test(name)) continue
      try {
        const file = await (handle as FileSystemFileHandle).getFile()
        const bytes = await file.arrayBuffer()
        // Drop pre-merkle bare-sig markers; `/flatten` is the only path
        // that purges them from disk.
        const text = new TextDecoder().decode(bytes)
        const trimmed = text.trim()
        if (HistoryService.#SIG_RE.test(trimmed)) continue
        // Canonical reader for marker bytes. In the new architecture
        // every marker is a pointer record `{layer:<sig>,…}` and the
        // layer JSON lives in the pool. Legacy inline-layer markers
        // `{name,children?,…}` are still readable; we migrate them on
        // first touch so subsequent reads route exclusively through
        // the pool. Anything else (op-JSON from the pre-layer recorder,
        // malformed files) is skipped — markers must resolve to a real
        // canonical layer to surface here.
        const { layerSig, isPointer } = await extractLayerSigFromMarker(bytes)
        if (!HistoryService.#SIG_RE.test(layerSig)) continue
        if (!isPointer) {
          // Validate that the inline bytes really are a layer (a string
          // `name` — may be '': the ROOT lineage's canonical layer signs
          // as empty). Op-JSON files left over from the pre-layer
          // recorder have no `name` and are filtered here.
          let parsed: Partial<LayerContent>
          try { parsed = JSON.parse(text) as Partial<LayerContent> } catch { continue }
          if (typeof parsed.name !== 'string') continue
          this.#preloaderCache.set(layerSig, bytes)
          this.#opportunisticMigrateMarker(layerSig, bytes, handle as FileSystemFileHandle)
        }
        markers.push({ layerSig, at: file.lastModified, filename: name })
      } catch { /* skip unreadable */ }
    }
    markers.sort((a, b) => a.filename.localeCompare(b.filename))
    // Populate the warm-path cache. commitLayer appends to this array
    // in place on every subsequent commit; deletion paths drop it.
    this.#layerListCache.set(locationSig, markers)
    return markers.map((entry, position) => ({ ...entry, index: position }))
  }

  /**
   * Allocate the next sequential marker name for this bag. Format is
   * 8-digit zero-padded starting at 00000001 — max live marker + 1.
   * The __temporary__ archive is a SIGNATURE pool now (sig-named, not
   * sequence-numbered), so there are no archived numbers to collide with;
   * the old archive scan is gone.
   */
  readonly #nextMarkerName = async (
    bag: FileSystemDirectoryHandle,
    locationSig?: string,
    /** Filled with the bag's live max marker NAME — what commitLayer compares
     *  against the marker its head was read from. */
    scanned?: { liveMax: string },
  ): Promise<string> => {
    let max = 0
    // THE HEAD MEMO FIRST. The marker this tab's head was read from is the
    // bag's max unless another tab has written since — and that tab's
    // marker is the NEXT name in sequence. Two targeted lookups answer
    // instead of a walk of the whole bag: the stamped marker is still there,
    // and the next name is absent (the memo holds) or present (a peer moved
    // the bag; `liveMax` carries that name and commitLayer refuses). Only a
    // lineage with no validated stamp walks the directory.
    const probed = locationSig ? await this.#probeStampedMax(bag, locationSig) : null
    if (probed) {
      max = Number(probed)
      if (scanned && probed > scanned.liveMax) scanned.liveMax = probed
    } else {
      for await (const [name, handle] of (bag as any).entries()) {
        if (handle.kind !== 'file') continue
        if (!HistoryService.#MARKER_RE.test(name)) continue
        const n = Number(name)
        if (!isNaN(n) && n > max) max = n
        if (scanned && name > scanned.liveMax) scanned.liveMax = name
      }
    }
    // ARCHIVING MUST NOT REWIND THE COUNTER. `archiveEntries` (/flatten,
    // the retired /collapse-history) moves markers out of the bag, so a LIVE-ONLY scan
    // restarts the sequence at 00000001 — and union resolution ("the highest
    // marker across sources wins") then resurrects the archived chain from
    // any replica. The high-water bucket is forward-only: it holds the
    // highest index this lineage has EVER minted, as a marker name, so the
    // fix adds no deletion and nothing that can be rewound.
    max = Math.max(max, await this.#archivedHighWater(locationSig))
    // The ceiling is inexpressible, not merely guarded: padStart(8) is a
    // no-op above 99999999, and #MARKER_RE rejects the nine-digit name it
    // produces — permanently, with no repair path short of renaming on disk.
    const next = markerNameOf(max + 1)
    if (next === null) {
      throw new Error(`[history] lineage is at the marker ceiling (${MARKER_CEILING}); refusing to mint an out-of-range name`)
    }
    return next
  }

  /** The max marker NAME of a warm, sorted marker list: `listLayers` sorts
   *  by filename before caching and `commitLayer` appends only names it has
   *  just minted above every existing one, so the tail IS the max — O(1)
   *  where a reduce over the list made every commit O(history depth). */
  static readonly #listMax = (list: ReadonlyArray<{ filename: string }>): number =>
    Number(list[list.length - 1]?.filename) || 0

  /** The bag's live max marker name by two targeted lookups from the
   *  lineage's head stamp, or null when the stamp cannot answer (no stamp,
   *  an unvalidated restored stamp, a stamped marker that is no longer in
   *  the bag, a probe that threw). When the next name in sequence EXISTS,
   *  that name is returned: it is at least the live max, and a commit built
   *  on the stamp must refuse either way. */
  readonly #probeStampedMax = async (
    bag: FileSystemDirectoryHandle,
    lineageSig: string,
  ): Promise<string | null> => {
    const stamp = this.#headStamp.get(lineageSig)
    if (!stamp || this.#headUnvalidated.has(lineageSig)) return null
    try {
      if (!(await markerFileExists(bag, stamp))) return null
      const next = markerNameOf(Number(stamp) + 1)
      if (next === null) return stamp
      return (await markerFileExists(bag, next)) ? next : stamp
    } catch { return null }
  }

  /** The highest marker index this lineage ever minted, remembered outside
   *  the bag so archiving cannot rewind the sequence. Read-only here; the
   *  write is in `archiveEntries`. */
  readonly #archivedHighWater = async (locationSig?: string): Promise<number> => {
    if (!locationSig) return 0
    const bucket = await this.#highWaterBucket(locationSig, false)
    if (!bucket) return 0
    let max = 0
    try {
      for await (const [name, handle] of (bucket as any).entries()) {
        if (classifyDirectoryEntry(name, handle?.kind === 'directory') !== 'marker') continue
        const n = Number(name)
        if (!isNaN(n) && n > max) max = n
      }
    } catch { return 0 }
    return max
  }

  /** `sign('history:high-water')/<locationSig>/` — a bucket holding exactly
   *  the marker names this lineage has retired. Colon-scoped, so the pool
   *  address can never collide with a tile name. */
  readonly #highWaterBucket = async (
    locationSig: string,
    create: boolean,
  ): Promise<FileSystemDirectoryHandle | null> => {
    if (!HistoryService.#SIG_RE.test(locationSig)) return null
    const store = get<{ getPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null> }>('@hypercomb.social/Store')
    if (!store?.getPool) return null
    try {
      const pool = await store.getPool(HistoryService.#HIGH_WATER_MEANING)
      if (!pool) return null
      return await pool.getDirectoryHandle(locationSig, { create })
    } catch { return null }
  }

  static readonly #HIGH_WATER_MEANING = 'history:high-water'

  /**
   * Resolve `layerSig` → parsed layer content.
   *
   * Canonical path: layer bytes are sig-named files at the OPFS root,
   * routed through {@link getLayerBySig} (Store resolves root-first with
   * legacy `__layers__`/`__optimized__` fallbacks). Pointer-record markers
   * carry only the sig; the bytes always come from that content read.
   *
   * Legacy fallback: pre-migration markers store the layer JSON inline
   * (bytes IS the layer). The cold scan below recovers those and
   * triggers an opportunistic migration so the next read hits the pool.
   *
   * Per-lineage hot cache (`#markerBytesCache`) is a write-through from
   * `commitLayer` — useful when a freshly committed layer is read back
   * in the same lineage; pointer-shape markers do not populate it.
   */
  public readonly getLayerContent = async (
    locationSig: string,
    layerSig: string,
  ): Promise<LayerContent | null> => {
    if (!HistoryService.#SIG_RE.test(layerSig)) return null

    // 0. Parsed-cache hit — bypass JSON.parse + #hydrateLayer entirely.
    //    Layers are content-addressed, so the parsed object is valid
    //    regardless of which bag the caller asked through.
    const parsedHit = this.#parsedLayerCache.get(layerSig)
    if (parsedHit) return parsedHit

    // 1. Hot bytes cache. listLayers populates this with LAYER bytes for
    //    legacy markers (where marker bytes ARE layer bytes); pointer
    //    markers don't get cached here under layerSig — they go through
    //    the pool path below.
    const cache = this.#markerBytesCache.get(locationSig)
    const cachedBytes = cache?.get(layerSig)
    if (cachedBytes) {
      try {
        const parsed = JSON.parse(new TextDecoder().decode(cachedBytes)) as Partial<LayerContent>
        // `name` may be '' — the ROOT lineage's canonical layer signs as empty.
        if (typeof parsed.name === 'string') {
          const hydrated = HistoryService.#hydrateLayer(parsed as LayerContent)
          this.#parsedLayerCache.set(layerSig, hydrated)
          return hydrated
        }
      } catch { /* fall through to pool / cold scan */ }
    }

    // 2. Content + preloader caches. Pointer-record markers stash layer
    //    bytes as sig-named files at the OPFS root; getLayerBySig handles
    //    that path plus parsed-/preloader-cache lookups.
    const fromPool = await this.getLayerBySig(layerSig)
    if (fromPool) return fromPool

    // 3. Cold scan — handles legacy bytes-in-marker bags whose layer
    //    bytes never made it into the pool. Use extractLayerSigFromMarker
    //    so we recognise either shape and don't match marker-hash
    //    against a pointer record's layer-hash by accident.
    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(locationSig)
    } catch { return null }

    const cacheMap = this.#markerBytesCache.get(locationSig)
      ?? (this.#markerBytesCache.set(locationSig, new Map()), this.#markerBytesCache.get(locationSig)!)

    for await (const [name, handle] of (bag as any).entries()) {
      if (handle.kind !== 'file') continue
      if (!HistoryService.#MARKER_RE.test(name)) continue
      try {
        const file = await (handle as FileSystemFileHandle).getFile()
        const fileBytes = await file.arrayBuffer()
        const { layerSig: extractedSig, isPointer } = await extractLayerSigFromMarker(fileBytes)
        if (extractedSig !== layerSig) continue
        if (isPointer) {
          // Pointer matched but pool didn't have the layer (getLayerBySig
          // tried already). Nothing more we can do.
          return null
        }
        // Legacy: marker bytes ARE layer bytes. Cache, parse, then
        // migrate the marker so future reads route through the pool.
        cacheMap.set(layerSig, fileBytes)
        this.#preloaderCache.set(layerSig, fileBytes)
        const parsed = JSON.parse(new TextDecoder().decode(fileBytes)) as Partial<LayerContent>
        if (typeof parsed.name !== 'string') return null
        const hydrated = HistoryService.#hydrateLayer(parsed as LayerContent)
        this.#parsedLayerCache.set(layerSig, hydrated)
        this.#opportunisticMigrateMarker(layerSig, fileBytes, handle as FileSystemFileHandle)
        return hydrated
      } catch { /* skip unreadable */ }
    }
    return null
  }

  /**
   * Pure projection from raw parsed JSON to a LayerContent. Defers to
   * `canonicalizeLayer` so the read-side filter (drop empty arrays /
   * empty objects / null / undefined) is mechanically identical to the
   * write-side filter — single source of truth, slot-agnostic, no
   * per-slot special cases. Reader output bytes are now also key-
   * sorted, which is harmless for readers and preserves the round-trip
   * invariant for any caller that re-signs the result.
   */
  static readonly #hydrateLayer = (parsed: Partial<LayerContent>): LayerContent =>
    HistoryService.canonicalizeLayer(parsed as LayerContent)

  // (lineageSig → layerSig → bytes) cache, populated by listLayers
  // and getLayerContent. Keeps undo/redo navigation off OPFS for
  // markers we've already touched in this session.
  readonly #markerBytesCache = new Map<string, Map<string, ArrayBuffer>>()

  /**
   * Preloader cache: every layer sig the system has minted, mapped
   * to its bytes. Populated by:
   *   - commitLayer (every cascade step writes here)
   *   - #ensureEmptyMarker (every freshly-minted 00000000 layer)
   *   - listLayers (every marker we read while walking a bag)
   * Lookup is O(1) by sig anywhere in the app — the renderer's
   * resolver, the cursor, anything that has a sig.
   */
  readonly #preloaderCache = new Map<string, ArrayBuffer>()

  /**
   * Parsed-layer cache: sig → already-decoded LayerContent. Layer bytes
   * are content-addressed and immutable, so once parsed the result is
   * valid forever. Without this, every getLayerBySig / getLayerContent
   * call re-runs JSON.parse + #hydrateLayer over the same bytes — hot
   * during render (resolveChildNames touches every child's layer per
   * frame) and cascade (layer-committer reads prev layers for every
   * ancestor on every commit).
   */
  readonly #parsedLayerCache = new Map<string, LayerContent>()

  /**
   * Per-lineage current-sig cache. Updated on every commit so
   * "what's the latest sig for /A/B?" doesn't have to re-walk the bag.
   */
  readonly #latestSigByLineage = new Map<string, string>()

  /** Every lineage this session knows a head for, as a snapshot. No disk I/O
   *  and never a scan: `preloadAllBags` fills it once per boot, so it can be
   *  empty early on. The recents census reads it to find bags no page lists. */
  public readonly knownHeads = (): ReadonlyMap<string, string> => new Map(this.#latestSigByLineage)

  // ── head provenance (restored vs session-derived) ────────────────────
  //
  // The persisted head index is a DERIVED CACHE whose key (lineageSig)
  // does not change when the source does (a new marker lands in the same
  // bag) — the optimize-phase doctrine's forbidden shape. Provenance makes
  // it safe: restored entries are HINTS that must pass a bag check before
  // any read or commit path may trust them, and only entries this session
  // actually derived may be flushed back. (2026-07-16: trusting restored
  // stale-yet-resolvable heads silently regressed ~100 fresh commits.)

  /** Lineages whose in-memory head was RESTORED from the persisted index
   *  and has not yet been checked against the bag this session. */
  readonly #headUnvalidated = new Set<string>()

  /** Lineages whose head this session DERIVED from the bag or COMMITTED —
   *  the only entries #flushHeadIndex may overwrite in the stored index. */
  readonly #headOwned = new Set<string>()

  /** Lineages whose head this session REMOVED (bag rewrite / archival) —
   *  deleted from the stored index on flush, until re-set. */
  readonly #headDropped = new Set<string>()

  /** Marker FILENAME each known head was derived from — the staleness
   *  stamp persisted beside the sig. Absent for legacy-format entries,
   *  which then validate by full re-derivation. */
  readonly #headStamp = new Map<string, string>()

  /**
   * TREE EPOCH — a monotonic counter bumped whenever any lineage's head
   * CHANGES (a commit, an adoption, a sync, a drop). It is the O(1)
   * answer to "could a tree-wide derivation have gone stale since I last
   * ran it?", and it exists because the answer was previously "recompute
   * and see": the swarm publish walk re-ran `sealSubtree` on EVERY
   * navigation, and a seal at the root re-walked the WHOLE hive — measured
   * 2,188 `getLayerBySig` resolutions plus a bag listing per node, on a
   * navigation that changed nothing. Navigation must never fund a
   * whole-hive walk.
   *
   * Derivations memoise `{ epoch, value }` and return the value untouched
   * while the epoch holds. Conservative by construction — any head change
   * anywhere invalidates every memo — which is correct, cheap, and
   * self-healing: the next derivation re-runs once and settles again.
   * Heads DISCOVERED by a warm (a lineage seen for the first time) bump it
   * too; that is a handful of bumps while the warm drains, not a per-
   * navigation walk.
   */
  #treeEpoch = 0
  public readonly treeEpoch = (): number => this.#treeEpoch

  /** Set a lineage head, bumping {@link treeEpoch} when the value actually
   *  moves. EVERY head write goes through here — a raw `.set` would leave
   *  seal/derivation memos trusting a stale tree. */
  readonly #setHead = (lineageSig: string, layerSig: string): void => {
    // LEARNING a head is not the tree CHANGING. Most writes here are pure
    // discovery — a warm or a bag read teaching us a head that was already on
    // disk — and treating those as changes made the epoch bump continuously
    // while any warm drained, invalidating every derivation it was meant to
    // protect (measured: the seal memo still re-walked 1,235 nodes on a return
    // to the root, because the warm had bumped the epoch underneath it). Only
    // a head that MOVES from a value we already knew is a change.
    const prev = this.#latestSigByLineage.get(lineageSig)
    if (prev !== undefined && prev !== layerSig) {
      this.#treeEpoch++
      EffectBus.emit('history:head-changed', { lineageSig, from: prev, to: layerSig, epoch: this.#treeEpoch })
    }
    this.#latestSigByLineage.set(lineageSig, layerSig)
  }

  /** Drop a lineage head, bumping {@link treeEpoch} when one was present. */
  readonly #dropHead = (lineageSig: string): void => {
    const previous = this.#latestSigByLineage.get(lineageSig)
    if (this.#latestSigByLineage.delete(lineageSig)) {
      this.#treeEpoch++
      EffectBus.emit('history:head-changed', { lineageSig, from: previous, to: null, epoch: this.#treeEpoch })
    }
  }

  /** This session now owns the lineage's head (derived / committed). */
  readonly #noteHeadDerived = (lineageSig: string, markerName?: string): void => {
    this.#headOwned.add(lineageSig)
    this.#headUnvalidated.delete(lineageSig)
    this.#headDropped.delete(lineageSig)
    if (markerName) this.#headStamp.set(lineageSig, markerName)
    else this.#headStamp.delete(lineageSig)
  }

  /** This session dropped the lineage's head. */
  readonly #noteHeadDropped = (lineageSig: string): void => {
    this.#headOwned.delete(lineageSig)
    this.#headUnvalidated.delete(lineageSig)
    this.#headStamp.delete(lineageSig)
    this.#headDropped.add(lineageSig)
  }

  /**
   * Reverse index: location sig → the RAW path segments it was signed
   * from (first-seen). A location sig is a one-way hash, so the
   * parent-chain fallback (`#parentCarriedChild`) needs this map to
   * recover "who is my parent". Populated by every sign() call — any
   * caller that resolves a location signed it moments before, so the
   * entry is always warm for the paths that matter.
   */
  readonly #segmentsBySig = new Map<string, readonly string[]>()

  /**
   * VIRTUAL heads: location sig → parent-carried layer sig, for paths
   * whose own bag is absent (or a husk-only auto-mint) but whose parent
   * lists a rich child layer — the pasted/adopted-not-yet-visited case.
   * Session-only and NEVER persisted or written to #latestSigByLineage:
   * the seed is a CACHE OF THE PARENT'S TRUTH and has exactly the
   * parent's lifetime. commitLayer materializes a pending seed as a real
   * marker on the first WRITE at the path (reads never touch the disk),
   * so the bag's timeline reads empty → pasted state → first edit and
   * undo of that edit lands on the pasted state.
   */
  readonly #seededHeadByLineage = new Map<string, string>()

  /**
   * parent location sig → the child locations seeded FROM its children
   * slot. A seed is only true while its parent still carries it, so any
   * commit at the parent drops every seed derived from it: cut the child
   * away and the ghost dies with the same marker that detached it.
   * Without this link a seed outlives its justification — and a tile
   * later created under the same name would inherit the detached
   * subtree's bytes as a marker in its fresh bag (one undo resurrects
   * it, defeating the create-reset guard in LayerCommitter).
   */
  readonly #seedsByParent = new Map<string, Set<string>>()

  /** Drop every seed derived from this parent's children slot. */
  readonly #dropSeedsUnder = (parentLoc: string): void => {
    const seeded = this.#seedsByParent.get(parentLoc)
    if (!seeded) return
    for (const childLoc of seeded) {
      this.#seededHeadByLineage.delete(childLoc)
      this.#huskUnseedable.delete(childLoc)
    }
    this.#seedsByParent.delete(parentLoc)
  }

  /** Locations checked for seed-over-husk and found unseedable, mapped to
   *  when that verdict EXPIRES. Real multi-marker history never expires
   *  (the bare head is truth — the user emptied the tile). A cold or
   *  ambiguous parent read is TRANSIENT: memoised only for a TTL, so one
   *  cold pass can't pin the auto-minted husk as the answer for the whole
   *  session (the "pasted/adopted subtree renders empty forever" bug). */
  readonly #huskUnseedable = new Map<string, number>()
  static readonly #HUSK_RETRY_TTL_MS = 30_000

  /** The effective head sig for a location: a real bag head first, the
   *  session's virtual seed otherwise. */
  readonly #headSigFor = (lineageSig: string): string | undefined =>
    this.#latestSigByLineage.get(lineageSig) ?? this.#seededHeadByLineage.get(lineageSig)

  /** The lineage's current head LAYER sig, WARM CACHE ONLY — no OPFS
   *  reads, no marker materialization (`latestMarkerSigFor` is the commit
   *  chain's materializing accessor; this one is safe from any read
   *  path). Null when this session hasn't resolved the head yet.
   *  Derived-cache KEY source (documentation/visuals-across-lineages.md):
   *  layer-sig-keyed records key on this, and a null means the caller
   *  falls back to its canonical path — never a wrong answer, only a
   *  cache miss. */
  public readonly warmHeadSigFor = (lineageSig: string): string | null =>
    this.#headSigFor(lineageSig) ?? null

  /** The marker FILENAME the lineage's current head was read from, or null
   *  (a virtual seed, a cold-minted husk, a legacy index entry). A writer
   *  passes it back to `commitLayer` as its base. */
  public readonly headMarkerOf = (lineageSig: string): string | null =>
    this.#headStamp.get(lineageSig) ?? null

  readonly #seedVirtualHead = (lineageSig: string, sig: string): void => {
    this.#seededHeadByLineage.set(lineageSig, sig)
    this.#lineageBySig.set(sig, lineageSig)
    // While a preview is active, every freshly-minted seed is (with
    // overwhelming likelihood) a descendant the visitor is browsing INTO —
    // claim it for the preview so dismissal drops it and commitLayer
    // refuses to materialize it. A false claim is harmless: seeds are
    // caches of parent truth, re-derived on demand after the drop.
    if (this.#previewSeeds.size > 0) this.#previewSeeds.add(lineageSig)
  }

  // ── PREVIEW heads — the "adopt for review" state ─────────────────────
  //
  // A preview is a virtual head seeded at a path the visitor does NOT own:
  // a statically-hosted branch resolved from a publisher-signed hive index
  // (sharing/hive-visit.boot.drone.ts). It rides the SAME session-only seed
  // machinery as pasted-subtree resolution — renders through the one real
  // render path, browsable, gone on refresh — with two extra guarantees:
  //   1. NOTHING persists: commitLayer refuses to materialize a preview
  //      seed into a marker (the guard below), and LayerCommitter refuses
  //      user gestures wholesale while a preview is active.
  //   2. Dismissal is total: dropPreviewHead() forgets every seed the
  //      preview minted, root and browsed-into descendants alike.

  /** Locations whose virtual heads belong to the active preview. Non-empty
   *  set == preview active. */
  readonly #previewSeeds = new Set<string>()

  /** Is an "adopt for review" preview currently active? LayerCommitter
   *  checks this before every user-gesture commit. */
  public get previewActive(): boolean { return this.#previewSeeds.size > 0 }

  /** Seed a preview head: render `layerSig` at `segments` without any
   *  lineage write. Refuses (null) when the location already has a real
   *  head this session — a preview must never shadow the visitor's own
   *  content. Returns the location sig on success. */
  public readonly seedPreviewHead = async (
    segments: readonly string[],
    layerSig: string,
  ): Promise<string | null> => {
    const loc = await this.sign({ explorerSegments: () => [...segments] })
    if (!loc) return null
    if (this.#latestSigByLineage.has(loc)) return null
    this.#previewSeeds.add(loc)
    this.#seedVirtualHead(loc, layerSig)
    return loc
  }

  /** End the preview: forget every seed it minted. Nothing was ever on
   *  disk, so forgetting IS the teardown. */
  public readonly dropPreviewHead = (): void => {
    for (const loc of this.#previewSeeds) {
      this.#seededHeadByLineage.delete(loc)
      this.#huskUnseedable.delete(loc)
    }
    this.#previewSeeds.clear()
  }

  /**
   * Resolve the child layer the PARENT carries for this location — the
   * merkle fallback for a path with no (real) bag of its own. Walks one
   * level up via the reverse segments map and reads the parent through
   * currentLayerAt (which itself falls back, so a whole pasted subtree
   * resolves recursively). Child match is manifest-first: one pool read
   * replaces a per-sibling byte scan.
   */
  readonly #parentCarriedChild = async (
    lineageSig: string,
    stats?: { cold?: boolean },
  ): Promise<{ sig: string; layer: LayerContent } | null> => {
    const segs = this.#segmentsBySig.get(lineageSig)
    // Reverse map cold: we can't even name the parent, so "no carried
    // child" is unknowable — flag cold so callers don't mint truth on it.
    // An EMPTY segs is the root, which genuinely has no parent.
    if (!segs) { if (stats) stats.cold = true; return null }
    if (segs.length === 0) return null
    const name = segs[segs.length - 1]
    const parentLoc = await this.sign({ explorerSegments: () => segs.slice(0, -1) })
    if (!parentLoc || parentLoc === lineageSig) return null
    const parentStats: { cold?: boolean } = {}
    const parent = await this.currentLayerAt(parentLoc, parentStats)
    // A cold-null parent (bytes not pooled yet / history root not ready)
    // says NOTHING about whether it carries this child.
    if (!parent) { if (parentStats.cold && stats) stats.cold = true; return null }
    const childSigs = Array.isArray(parent.children) ? parent.children : []
    if (childSigs.length === 0) return null
    const manifest = await this.childrenManifestFor(parent).catch(() => null)
    if (manifest) {
      const hit = manifest.find(e => e?.layer?.name === name)
      if (hit?.sig) {
        const sig = String(hit.sig)
        let layer = await this.getLayerBySig(sig)
        if (!layer && hit.layer?.name) {
          // The manifest INLINES the child layer — seed the parsed cache
          // so a bytes-cold child still resolves (and keeps resolving).
          this.seedParsedLayer(sig, hit.layer as Partial<LayerContent>)
          layer = await this.getLayerBySig(sig)
        }
        if (layer) return { sig, layer }
        // The parent DOES list this name but its layer wouldn't resolve —
        // definitively a transient byte miss, never an absence.
        if (stats) stats.cold = true
      }
    }
    let sawUnresolved = false
    for (const cs of childSigs) {
      const child = await this.getLayerBySig(String(cs))
      if (!child) { sawUnresolved = true; continue }
      if (child.name === name) return { sig: String(cs), layer: child }
    }
    // Some child sigs never resolved to bytes — one of them could be this
    // name. "Couldn't see", not "isn't there".
    if (sawUnresolved && stats) stats.cold = true
    return null
  }

  /**
   * A bare `{name}` head is only truth when the bag has real history
   * (the user emptied the tile). A single-marker bare head is the
   * auto-mint fingerprint — for those, prefer the parent-carried rich
   * child (pasted/adopted path rendered before this fallback existed).
   * Memoised per location; a later real commit clears nothing because
   * the head stops being bare.
   */
  readonly #maybeSeedOverHusk = async (
    lineageSig: string,
  ): Promise<{ sig: string; layer: LayerContent } | null> => {
    const seeded = this.#seededHeadByLineage.get(lineageSig)
    if (seeded) {
      const layer = await this.getLayerBySig(seeded)
      if (layer) return { sig: seeded, layer }
    }
    const unseedableUntil = this.#huskUnseedable.get(lineageSig)
    if (unseedableUntil !== undefined) {
      if (Date.now() < unseedableUntil) return null
      this.#huskUnseedable.delete(lineageSig)
    }
    const markers = this.#layerListCache.get(lineageSig) ?? await this.listLayers(lineageSig)
    if (markers.length > 1) { this.#huskUnseedable.set(lineageSig, Number.POSITIVE_INFINITY); return null }
    const cold: { cold?: boolean } = {}
    const carried = await this.#parentCarriedChild(lineageSig, cold)
    if (carried && !isBareLayer(carried.layer)) {
      this.#seedVirtualHead(lineageSig, carried.sig)
      return carried
    }
    // A cold parent chain is "couldn't see a carried child", not "there is
    // none" — expire the verdict so the husk un-pins once the bytes land.
    this.#huskUnseedable.set(
      lineageSig,
      cold.cold ? Date.now() + HistoryService.#HUSK_RETRY_TTL_MS : Number.POSITIVE_INFINITY,
    )
    return null
  }

  /**
   * Persisted snapshot of #latestSigByLineage. The map is a pure
   * derivation of on-disk state (each bag's max marker), but re-deriving
   * it from scratch means enumerating every bag × every marker — the
   * 13.6s preloadAllBags rebuild that ran on every reload. Caching the
   * derivation (canonical = the bag's max marker; cache = this localStorage
   * index) makes a warm boot a single localStorage read, so first paint
   * never waits on a bag scan. Same dual-store pattern as tile properties.
   * Participant-local (it's a cache, not part of the signed layer tree).
   */
  static readonly #HEAD_INDEX_KEY = 'hc:history:head-index'
  #headPersistTimer: ReturnType<typeof setTimeout> | null = null

  /** Load the persisted head index into #latestSigByLineage. Synchronous
   *  (localStorage) so it's ready before the first currentLayerAt.
   *
   *  Every restored entry lands UNVALIDATED: a stale head whose bytes still
   *  resolve (content-addressed bytes always resolve) is indistinguishable
   *  from a current one without consulting the bag, so read/commit paths
   *  route through #validateRestoredHead (a filename-only dir check against
   *  the entry's marker stamp) before trusting it. Unresolvable bytes were
   *  never the only staleness — see the 2026-07-16 regression. */
  readonly #restoreHeadIndex = (): void => {
    try {
      const parsed = parseHeadIndex(localStorage.getItem(HistoryService.#HEAD_INDEX_KEY))
      let n = 0
      for (const [lineageSig, entry] of Object.entries(parsed)) {
        this.#setHead(lineageSig, entry.s)
        if (entry.m) this.#headStamp.set(lineageSig, entry.m)
        this.#headUnvalidated.add(lineageSig)
        n++
      }
      if (n) console.log(`[preload] head index restored from cache: ${n} lineages (validated against the bag on first use)`)
    } catch { /* corrupt/unavailable cache — fall back to derivation, no harm */ }
  }

  /** Debounced persist. Cheap to call from every head mutation; coalesces
   *  bursts (a cascade touches many lineages) into one write. */
  readonly #scheduleHeadPersist = (): void => {
    if (packedStoreEnabled()) return // nothing to persist — see the constructor
    if (this.#headPersistTimer) return
    this.#headPersistTimer = setTimeout(this.#flushHeadIndex, 1500)
  }

  /** Write the head index now. Called by the debounce and on tab-hide so
   *  the next boot starts warm.
   *
   *  MERGE, never whole-map: only lineages this session derived from the
   *  bag or committed (#headOwned) overwrite the stored entries, and only
   *  lineages this session deleted (#headDropped) are removed. Entries
   *  merely restored from a previous session pass through byte-identical —
   *  a boot that loaded a stale snapshot can no longer re-persist it over
   *  lineages it never looked at (the regression's spreading step). */
  readonly #flushHeadIndex = (): void => {
    if (this.#headPersistTimer) { clearTimeout(this.#headPersistTimer); this.#headPersistTimer = null }
    if (packedStoreEnabled()) return
    try {
      const existing = parseHeadIndex(localStorage.getItem(HistoryService.#HEAD_INDEX_KEY))
      const next = buildFlushIndex(existing, this.#latestSigByLineage, this.#headStamp, this.#headOwned, this.#headDropped)
      localStorage.setItem(HistoryService.#HEAD_INDEX_KEY, JSON.stringify(next))
    } catch { /* quota / unavailable — non-fatal, only costs a cold next boot */ }
  }

  /**
   * Per-lineage marker list — the in-memory mirror of what listLayers
   * reads off disk. Without it, EVERY commit re-enumerated the bag and
   * re-read EVERY marker file (cursor.onNewLayer → listLayers), making
   * create cost O(history-depth) — measured at ~1.8s per create at
   * 2000 markers. The cache turns that into an O(1) append.
   *
   * Coherence contract (same as #latestSigByLineage): commitLayer
   * appends the entry it just wrote; every path that deletes or
   * archives markers (removeEntries, archiveEntries, quarantine,
   * refreshLineageCache, #ensureEmptyMarker's first-touch plant)
   * drops the lineage's entry so the next listLayers re-scans disk.
   * promoteToHead / mergeEntries route through commitLayer and need
   * no special handling. Opportunistic marker migration rewrites a
   * marker's SHAPE in place (same filename, same layerSig) so cached
   * entries stay valid.
   */
  readonly #layerListCache = new Map<string, Array<LayerEntry & { filename: string }>>()

  /**
   * Reverse index: marker sig → the lineage bag it lives in. Lets the
   * depth-bounded preload jump from a child-sig in a parent layer to
   * the child's bag in O(1) without enumerating bags. Populated by
   * every bag walk (#warmBag, listLayers cache fill, getLayerContent
   * cold-scan, commitLayer, latestMarkerSigFor).
   */
  readonly #lineageBySig = new Map<string, string>()

  /** Metadata incidence sig → its declared layer artifact. */
  readonly #metaLayerTarget = new Map<string, string>()

  /** Signatures whose own bytes were read and are NOT a layer incidence.
   *  Content-addressed, so the answer never changes; only a read that found
   *  bytes lands here, never a miss. */
  readonly #bareLayerSigs = new Set<string>()

  /** The bare LAYER signature behind a children-slot entry: the entry itself
   *  when it is a layer, or the artifact a metadata incidence declares.
   *  Bounded against a cyclic chain.
   *
   *  The map alone is NOT enough. `#resolveLayerLocal` records an incidence
   *  only when it reads the incidence's own bytes, and a parsed-cache hit
   *  reads none: the grid seeds that cache from a parent's children manifest
   *  keyed by the SLOT ENTRY (`seedParsedLayer`, show-cell's manifest hit),
   *  so in a tab that has drawn the parent the envelope resolves to its
   *  layer and is never recorded. A seal that trusted the map then tested the
   *  envelope sig for bag membership, called a merely stale child off-lineage
   *  and shipped the generation the parent named at its last commit
   *  (/protocol/simple, 2026-12-06: a reloaded tab sealed the pre-replant
   *  pages). So a map miss reads the entry's own bytes. An envelope whose
   *  bytes are not on this device still reads as itself (a miss is not
   *  remembered: the bytes may yet arrive), and such a tree could not ship
   *  that envelope anyway. */
  readonly #terminalLayerSig = async (sig: string): Promise<string> => {
    let current = sig
    const seen = new Set<string>()
    for (let hop = 0; hop < 8; hop++) {
      if (seen.has(current)) return current
      seen.add(current)
      const next = this.#metaLayerTarget.get(current) ?? await this.#incidenceLayerTarget(current)
      if (!next || next === current) return current
      current = next
    }
    return current
  }

  /** The layer a metadata incidence declares, read from the incidence's own
   *  bytes and recorded in `#metaLayerTarget`; null for a bare layer, any
   *  other envelope, or bytes not held here. */
  readonly #incidenceLayerTarget = async (sig: string): Promise<string | null> => {
    if (!HistoryService.#SIG_RE.test(sig) || this.#bareLayerSigs.has(sig)) return null
    let bytes: ArrayBuffer | Uint8Array | null = this.#preloaderCache.get(sig) ?? null
    if (!bytes) {
      const store = get<{
        getLayerPoolBytes?: (sig: string) => Promise<Uint8Array | null>
      }>('@hypercomb.social/Store')
      try { bytes = (await store?.getLayerPoolBytes?.(sig)) ?? null } catch { bytes = null }
    }
    if (!bytes) return null
    let parsed: unknown
    try { parsed = JSON.parse(new TextDecoder().decode(bytes)) } catch { parsed = null }
    const payload = isMetaEnvelope(parsed) ? metaPayloadOf(parsed) : null
    if (payload?.kind !== 'layer') {
      this.#bareLayerSigs.add(sig)
      return null
    }
    this.#metaLayerTarget.set(sig, payload.sig)
    return payload.sig
  }

  /**
   * Per-bag "fully warm" flag. Set when #warmBag has read every
   * marker file in the bag and populated #preloaderCache + reverse
   * map for each. Cleared on any destructive op (removeEntries,
   * promoteToHead). commitLayer keeps the flag set because it appends
   * one new marker whose sig+bytes it caches incrementally.
   */
  readonly #bagFullyCached = new Set<string>()

  /**
   * Preloader depth — how many levels of children to keep warm
   * outward from the current lineage. Configurable so callers can
   * trade memory for hit-rate. The cache itself is unbounded; depth
   * only bounds how aggressively we PROACTIVELY walk new bags.
   */
  public preloaderDepth = 3

  /**
   * Preloader API: get a layer's parsed content by its sig, from
   * anywhere. Cache hit is O(1); cache miss falls back to a bag scan
   * (which then preloads the bag for future hits).
   */
  /** Seed an already-parsed layer into the in-memory cache. Used by
   *  readers that obtained full layer JSON through a side channel (the
   *  children manifest inlines each child's layer) so the subsequent
   *  per-child getLayerBySig calls on the render path are O(1) hits
   *  instead of cold pool reads — and can never fall into the
   *  preloadAllBags join. No disk I/O; hydration only. */
  public readonly seedParsedLayer = (layerSig: string, layer: Partial<LayerContent>): void => {
    if (!HistoryService.#SIG_RE.test(layerSig)) return
    if (!layer || typeof layer !== 'object' || !layer.name) return
    if (this.#parsedLayerCache.has(layerSig)) return
    this.#parsedLayerCache.set(layerSig, HistoryService.#hydrateLayer(layer))
  }

  /**
   * Local-only layer resolution: parsed cache → preloader cache →
   * canonical layer pool. Returns null on miss WITHOUT triggering the
   * global preloadAllBags. This is the warm path: getLayerBySig adds the
   * cold-miss preload on top, while currentLayerAt's head-cache hit calls
   * this directly so a restored / stale head can never drag the 13s scan
   * back onto the first-paint path.
   */
  readonly #resolveLayerLocal = async (
    layerSig: string,
    active: ReadonlySet<string> = new Set(),
  ): Promise<LayerContent | null> => {
    if (!HistoryService.#SIG_RE.test(layerSig)) return null
    if (active.has(layerSig)) return null
    const nextActive = new Set(active).add(layerSig)
    const parsedHit = this.#parsedLayerCache.get(layerSig)
    if (parsedHit) return parsedHit
    const cached = this.#preloaderCache.get(layerSig)
    if (cached) {
      try {
        const parsed = JSON.parse(new TextDecoder().decode(cached)) as Partial<LayerContent>
        // typeof, not truthy: '' is a legal name (the ROOT lineage's
        // canonical layer signs as empty).
        if (typeof parsed.name === 'string') {
          const hydrated = HistoryService.#hydrateLayer(parsed)
          this.#parsedLayerCache.set(layerSig, hydrated)
          return hydrated
        }
        if (isMetaEnvelope(parsed)) {
          const payload = metaPayloadOf(parsed)!
          if (payload.kind === 'layer') {
            this.#metaLayerTarget.set(layerSig, payload.sig)
            const target = await this.#resolveLayerLocal(payload.sig, nextActive)
            if (target) this.#parsedLayerCache.set(layerSig, target)
            return target
          }
        }
      } catch { /* fall through to pool */ }
    }

    // Sig-direct lookup through Store's content read. Markers in the
    // lineage sigbags are revision-pointers; layer bytes live as sig-named
    // files at the OPFS root (legacy `__layers__`/`__optimized__` are
    // read-fallback drain sources). Content-addressed, no mirrors.
    const store = get<{
      getLayerPoolBytes?: (sig: string) => Promise<Uint8Array | null>
    }>('@hypercomb.social/Store')
    if (store?.getLayerPoolBytes) {
      const poolBytes = await store.getLayerPoolBytes(layerSig)
      if (poolBytes) {
        try {
          const parsed = JSON.parse(new TextDecoder().decode(poolBytes)) as Partial<LayerContent>
          if (typeof parsed.name === 'string') {
            const hydrated = HistoryService.#hydrateLayer(parsed)
            this.#parsedLayerCache.set(layerSig, hydrated)
            this.#preloaderCache.set(layerSig, poolBytes.buffer as ArrayBuffer)
            return hydrated
          }
          if (isMetaEnvelope(parsed)) {
            const payload = metaPayloadOf(parsed)!
            if (payload.kind === 'layer') {
              this.#metaLayerTarget.set(layerSig, payload.sig)
              this.#preloaderCache.set(layerSig, poolBytes.buffer as ArrayBuffer)
              const target = await this.#resolveLayerLocal(payload.sig, nextActive)
              if (target) this.#parsedLayerCache.set(layerSig, target)
              return target
            }
          }
        } catch { /* malformed pool file — fall through */ }
      }
    }
    return null
  }

  public readonly getLayerBySig = async (
    layerSig: string,
  ): Promise<LayerContent | null> => {
    if (!HistoryService.#SIG_RE.test(layerSig)) return null
    const local = await this.#resolveLayerLocal(layerSig)
    if (local) return local
    const store = get<{
      getLayerPoolBytes?: (sig: string) => Promise<Uint8Array | null>
      fetchLayerFromHost?: (sig: string) => Promise<Uint8Array | null>
    }>('@hypercomb.social/Store')

    // On-demand, content-addressed resolution — NEVER a brute-force scan.
    // #resolveLayerLocal already tried memory + a direct pool read; do ONE
    // more direct read by signature in case the bytes were written/relocated
    // by another reader since that check. A layer is found by its sig in O(1),
    // or it is a genuine miss. We do NOT fall back to preloadAllBags (a full-
    // hive enumeration) on a render hop: that turns one tile resolution into
    // an O(N) scan and drags the whole hive onto first paint. A genuine miss
    // returns null; the caller re-renders as the neighbourhood warms (the
    // manifest fast-path and the bounded passive warmer fill the cache), and
    // the full marker history is only ever read when working with history.
    if (store?.getLayerPoolBytes) {
      const bytes = await store.getLayerPoolBytes(layerSig)
      if (bytes) {
        try {
          const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<LayerContent>
          if (typeof parsed.name === 'string') {
            const hydrated = HistoryService.#hydrateLayer(parsed)
            this.#parsedLayerCache.set(layerSig, hydrated)
            this.#preloaderCache.set(layerSig, bytes.buffer as ArrayBuffer)
            return hydrated
          }
        } catch { /* malformed pool file */ }
      }
    }
    // Genuine local miss for a KNOWN sig — most often shared/adopted
    // content whose layer bytes never reached this device. Resources
    // self-heal through the host on a local miss; layers historically did
    // NOT, which left adopted subtrees permanently unresolvable (the
    // render gate exhausted and dropped their tiles). Kick the layer-side
    // heal DETACHED — never awaited here, so no render path waits on the
    // network. The Store coalesces callers, negative-caches misses for a
    // TTL, and announces arrival (`content:arrived`) so gated renders
    // retry. Inert when no broker/host is configured.
    void store?.fetchLayerFromHost?.(this.#metaLayerTarget.get(layerSig) ?? layerSig)
    return null
  }

  /**
   * Strict-operation layer resolution. Rendering deliberately returns on a
   * local miss and heals in the background; a snapshot/export must instead
   * know whether the complete closure exists before it claims success. Await
   * the same SHA-256-gated broker fetch once, then re-read from the local pool.
   * Bypass a render miss window here: a detached first-paint probe may have
   * happened before the broker learned the layer's host, and that negative
   * cache must not make an explicit snapshot fail for the next minute.
   * A BACKGROUND seal (`bypassMissWindow: false` — the swarm's publish walk)
   * keeps the window: it re-runs on its own, and clearing the window on every
   * walk re-asked every host for a missing layer about once a second.
   */
  readonly #resolveRequiredLayer = async (layerSig: string, bypassMissWindow = true): Promise<LayerContent | null> => {
    const local = await this.#resolveLayerLocal(layerSig)
    if (local) return local
    const store = get<{
      fetchLayerFromHost?: (
        sig: string,
        options?: { bypassMissWindow?: boolean },
      ) => Promise<Uint8Array | null>
    }>('@hypercomb.social/Store')
    const arrived = await store?.fetchLayerFromHost?.(layerSig, { bypassMissWindow })
    if (!arrived) return null
    return this.#resolveLayerLocal(layerSig)
  }

  /**
   * Resolve a location head for a strict operation without inheriting render's
   * deliberately lossy cold-read semantics. `currentLayerAt` may drop a stale
   * cache entry before returning `null`; re-read the actual latest marker so
   * its target signature is still available to the verified host resolver.
   * A marker-less adopted location still uses the parent-carried virtual head.
   */
  readonly #resolveRequiredHead = async (
    locationSig: string,
    bypassMissWindow = true,
  ): Promise<{ head: LayerContent; headSig: string | null } | null> => {
    let latest: { name: string; bag: FileSystemDirectoryHandle } | null
    try {
      latest = await this.#scanLatestMarker(locationSig)
    } catch {
      // Store registration precedes OPFS readiness. A strict user operation may
      // wait for that one-time initialization; render paths must never do so.
      try {
        await this.preloadAllBags()
        latest = await this.#scanLatestMarker(locationSig)
      } catch {
        return null
      }
    }

    if (!latest) {
      const head = await this.currentLayerAt(locationSig)
      if (!head) return null
      return { head, headSig: this.#headSigFor(locationSig) ?? null }
    }

    try {
      const fileHandle = await latest.bag.getFileHandle(latest.name, { create: false })
      const markerBytes = await (await fileHandle.getFile()).arrayBuffer()
      const { layerSig, isPointer } = await extractLayerSigFromMarker(markerBytes)
      if (!isPointer) this.#preloaderCache.set(layerSig, markerBytes)
      this.#setHead(locationSig, layerSig)
      this.#noteHeadDerived(locationSig, latest.name)
      this.#scheduleHeadPersist()
      const head = await this.#resolveRequiredLayer(layerSig, bypassMissWindow)
      return head ? { head, headSig: layerSig } : null
    } catch {
      return null
    }
  }

  /**
   * Read the current head layer at a location WITHOUT auto-minting an
   * empty marker if the bag doesn't exist. Used by readers that just
   * want the present state — UI consumers, slot-cache warmers, the
   * notes strip — and must NOT side-effect the disk for cells that were
   * never touched.
   *
   * Strategy: consult `#latestSigByLineage` first (kept current by every
   * commitLayer / latestMarkerSigFor path). On miss, trigger
   * `preloadAllBags` (idempotent, completes once per session) which fills
   * the lineage cache for every existing bag. Returns null when the
   * location truly has no committed marker.
   *
   * `stats.cold` (optional out-param) distinguishes the two null cases —
   * a distinction callers CANNOT make from the return value alone:
   *   cold=true  → TRANSIENT miss (history root not ready, or a head sig
   *                exists but its bytes aren't in the local pool yet).
   *                The caller should retry/re-render; caching this null
   *                as "no layer" poisons downstream state (the tile-index
   *                scramble was exactly this: a cold index read cached as
   *                "no index" → viewport score-fill → wrong slot forever).
   *   cold unset → AUTHORITATIVE absence: the bag genuinely has no
   *                committed marker. Safe to cache as empty.
   */
  public readonly currentLayerAt = async (
    locationSig: string,
    stats?: { cold?: boolean },
  ): Promise<LayerContent | null> => {
    if (!HistoryService.#SIG_RE.test(locationSig)) return null
    // A head restored from the persisted index is a HINT until checked
    // against the bag — never serve one unvalidated (stale-yet-resolvable
    // restored heads silently regressed fresh commits; 2026-07-16).
    if (this.#headUnvalidated.has(locationSig)) {
      try { await this.#validateRestoredHead(locationSig) }
      catch { if (stats) stats.cold = true; return null } // store root not ready — retry later
    }
    const cached = this.#headSigFor(locationSig)
    if (cached) {
      // Warm path. The head may have come from a previous session via the
      // restored head index — resolve it LOCALLY (parsed/preloader/pool),
      // never through getLayerBySig, whose cold-miss fallback would drag
      // the whole 13s preloadAllBags onto this first-paint hop.
      const hit = await this.#resolveLayerLocal(cached)
      if (hit) {
        // A bare {name} head on a husk-only bag is the auto-mint
        // fingerprint, not truth — prefer the parent-carried rich child
        // (the pasted/adopted-never-visited case). Memoised inside.
        if (isBareLayer(hit)) {
          const carried = await this.#maybeSeedOverHusk(locationSig)
          if (carried) return carried.layer
        }
        return hit
      }
      // Stale head (cross-session drift, or its bytes aren't in the pool):
      // drop it and re-derive from disk rather than returning a wrong null.
      this.#dropHead(locationSig)
      this.#seededHeadByLineage.delete(locationSig)
      this.#noteHeadDropped(locationSig)
      this.#scheduleHeadPersist()
    }
    // SINGLE-LINEAGE cold path — first paint must be linear in "this
    // layer + its tiles", never in tree size. Warm just THIS lineage's
    // head (one dir listing + one marker read). Do NOT kick the full
    // preloadAllBags here: on real data it's a multi-second tail that
    // would steal the main thread from this very first paint. The
    // idle-deferred reconciliation (runtime-initializer's requestIdleCallback)
    // owns the full pass. Fall back to it only when the history root isn't
    // ready yet (Store still initializing — preloadAllBags owns that poll).
    try {
      await this.#warmLineageHead(locationSig)
    } catch {
      // History root not ready yet (Store still initializing). Do NOT
      // brute-force preloadAllBags — return null and let the caller re-render
      // once the single-lineage head warm can run. COLD: this null says
      // nothing about whether the bag has a marker.
      if (stats) stats.cold = true
      return null
    }
    const refreshed = this.#latestSigByLineage.get(locationSig)
    // Warm succeeded and found no marker — the bag genuinely has none.
    // AUTHORITATIVE absence for the bag; before concluding "nothing
    // here", consult the PARENT's children — a pasted/adopted path has
    // no bag of its own yet, but the parent carries its full layer (the
    // merkle model IS the fallback). Seed a session-only virtual head so
    // every later read is warm; the first WRITE materializes it.
    if (!refreshed) {
      const carried = await this.#parentCarriedChild(locationSig)
      if (carried && !isBareLayer(carried.layer)) {
        this.#seedVirtualHead(locationSig, carried.sig)
        return carried.layer
      }
      return null
    }
    const layer = await this.getLayerBySig(refreshed)
    // A head sig EXISTS but its bytes didn't resolve (pool miss — sync
    // still landing, cross-session drift). COLD: retrying can succeed.
    if (!layer && stats) stats.cold = true
    // Husk-only bag (single auto-minted bare marker): not truth — see
    // the warm path above.
    if (layer && isBareLayer(layer)) {
      const carried = await this.#maybeSeedOverHusk(locationSig)
      if (carried) return carried.layer
    }
    return layer
  }

  // ── merkle SEAL for sharing (leaf-only-commit safe) ───────────────────
  // Consolidated-sig cache: locationSig → { key, sealedSig }. `key` folds the
  // location's live head sig + its children's sealed sigs, so any change at or
  // below a node invalidates exactly that node's entry.
  /**
   * Resolve the current layer together with the exact head signature that
   * supplied it, without minting a marker. Hypercomb history is per-page: a
   * parent's carried child signature may be old after a deep edit, so bounded
   * readers snapshot each visited LOCATION rather than treating the root as a
   * global Merkle head.
   *
   * The final local re-read couples the object to `layerSig`. Callers still
   * fence any multi-await traversal with {@link treeEpoch}.
   */
  public readonly currentLayerRefAt = async (
    locationSig: string,
    stats?: { cold?: boolean },
  ): Promise<CurrentLayerRef | null> => {
    const layer = await this.currentLayerAt(locationSig, stats)
    if (!layer) return null
    const canonical = HistoryService.canonicalizeLayer(layer)
    // A husk-only real head can be visually superseded by a parent-carried
    // virtual seed. Try both sources and choose the one that actually supplied
    // the object currentLayerAt returned, rather than blindly preferring the
    // real-head map as #headSigFor normally (and correctly) does for writes.
    const candidates = [
      this.#latestSigByLineage.get(locationSig),
      this.#seededHeadByLineage.get(locationSig),
    ].filter((sig, index, all): sig is string => !!sig && all.indexOf(sig) === index)
    for (const layerSig of candidates) {
      const exact = await this.#resolveLayerLocal(layerSig)
      if (exact && HistoryService.canonicalizeLayer(exact) === canonical) {
        return { locationSig, layerSig, layer: exact }
      }
    }
    if (stats) stats.cold = true
    return null
  }

  readonly #sealCache = new Map<string, { key: string; sealedSig: string }>()

  /** Seal results by location, stamped with the {@link treeEpoch} they were
   *  derived at. A seal is a pure function of the subtree's heads, so while
   *  the epoch holds the answer cannot have changed and the ENTIRE recursion
   *  is skipped — the difference between a navigation that costs O(1) and one
   *  that re-walks every descendant. `#sealCache` above still guards the
   *  re-hash/re-write of an individual node; this guards the walk itself. */
  readonly #sealByEpoch = new Map<string, {
    epoch: number
    sealedSig: string | null
    /** Why a memoised refusal refused — restored on a memo hit, so a caller
     *  reading `lastSealFailure` after a null still learns the reason. */
    failure?: HistoryService['lastSealFailure']
  }>()

  /** Exact reason the most recent seal refused. Snapshot surfaces this instead
   *  of collapsing structural corruption and a remote miss into "visit it". */
  public lastSealFailure: {
    path: string[]
    reason: 'invalid-location' | 'head-unresolvable' | 'child-unresolvable' | 'child-name-missing' | 'cycle'
    signature?: string
  } | null = null

  readonly #refuseSeal = (
    segments: readonly string[],
    reason: NonNullable<HistoryService['lastSealFailure']>['reason'],
    signature?: string,
  ): null => {
    if (!this.lastSealFailure) {
      this.lastSealFailure = { path: [...segments], reason, ...(signature ? { signature } : {}) }
      console.warn('[history] sealSubtree refused', this.lastSealFailure)
    }
    return null
  }

  /**
   * Seal a tile's subtree into a merkle-correct root sig for SHARING, WITHOUT
   * touching history. Under leaf-only commit (per-page history — the cascade is
   * stopped) a parent layer's `children` sigs are frozen at the parent's LAST
   * commit, so a descendant added since (a page added under a site) is invisible
   * to any consumer that walks the content-sig chain: broker.adopt,
   * flattenLayerTree, and the swarm publish handle. Local navigation is
   * unaffected — it resolves each location's LIVE head via currentLayerAt — so
   * the staleness only surfaces when the tree leaves this machine. Sharing the
   * raw child sig therefore ships a CHILDLESS snapshot: the adopter gets the
   * host tile and none of its pages ("adopted, but no tiles").
   *
   * sealSubtree re-runs the merkle cascade for `segments` from LIVE location
   * heads. Bottom-up, each internal node is re-signed with its children pointing
   * at their freshly-sealed sigs; the consolidated bytes are pool-written by sig
   * (store.writeLayerBytes) with NO marker, NO head advance, NO history entry —
   * leaf-only commit and the participant's history stay exactly as they are. The
   * sealed layers live in this pool and are served to peers over the mesh, so a
   * peer adopting the sealed root walks the whole subtree with the UNCHANGED
   * content-sig walk; nothing downstream of the publish handle changes.
   *
   * Returns the sealed root sig, or null when the subtree can't be fully
   * resolved right now (a cold / unpooled child) so the caller shares the live
   * sig rather than a lossy seal. Memoised per location by (headSig + children)
   * so an unchanged subtree re-seals in O(nodes) map hits with no re-hash /
   * re-write; `activeLayers` is a recursion-stack guard against corrupt content
   * cycles. It is deliberately NOT a global visited set: the same immutable
   * layer can be shared or accidentally repeated by siblings without being a
   * cycle, and treating that normal DAG shape as one made whole-hive snapshots
   * fail forever.
   */
  public readonly sealSubtree = async (
    segments: readonly string[],
    activeLayers: Set<string> = new Set(),
    /** `bypassMissWindow: false` marks a BACKGROUND seal (the swarm's publish
     *  walk, a status row): it trusts a refusal already derived at this
     *  epoch and lets the store's host-miss window stand. Explicit operations
     *  (snapshot, publish, paste) keep the default — they ask the hosts again
     *  and never inherit a background refusal. */
    options: { bypassMissWindow?: boolean } = {},
  ): Promise<string | null> => {
    if (activeLayers.size === 0) this.lastSealFailure = null
    const locSig = await this.sign({ explorerSegments: () => [...segments] })
    if (!locSig) return this.#refuseSeal(segments, 'invalid-location')
    const bypassMissWindow = options.bypassMissWindow !== false

    // EPOCH SHORT-CIRCUIT. A seal is a pure function of the subtree's live
    // heads, so while no head has moved the previous answer is still the
    // answer — return it WITHOUT the recursion. The publish walk re-seals on
    // every navigation; without this, walking back into a tile you just left
    // re-derived its whole subtree (and at the root, the whole hive) for a
    // result that could not have changed.
    const epochAtEntry = this.#treeEpoch
    const byEpoch = this.#sealByEpoch.get(locSig)
    if (byEpoch && byEpoch.epoch === epochAtEntry) {
      if (byEpoch.sealedSig !== null) return byEpoch.sealedSig
      // A REFUSAL IS AS PURE AS A SUCCESS while the epoch holds (and no layer
      // has arrived — arrival drops refusals, see the constructor). Not
      // memoising it is what let a background walk re-run a slow refusal
      // forever: each one re-asked the hosts for the missing layer, finished
      // past the walk's patience, and scheduled the next walk (BCL-6).
      if (!bypassMissWindow) {
        if (!this.lastSealFailure && byEpoch.failure) this.lastSealFailure = byEpoch.failure
        return null
      }
    }
    /** Stamp the derived answer — but only if the tree held still while we
     *  walked. A head that moved mid-walk means this result may already
     *  describe a superseded tree; leave it unmemoised so the next call
     *  re-derives. A refusal is stamped with its reason. */
    const remember = (sealedSig: string | null): string | null => {
      if (this.#treeEpoch === epochAtEntry) {
        this.#sealByEpoch.set(locSig, sealedSig === null
          ? { epoch: epochAtEntry, sealedSig, failure: this.lastSealFailure }
          : { epoch: epochAtEntry, sealedSig })
      }
      return sealedSig
    }

    let head = await this.currentLayerAt(locSig)
    let headSig = this.#headSigFor(locSig) ?? null
    if (!head) {
      const required = await this.#resolveRequiredHead(locSig, bypassMissWindow)
      if (!required) {
        return remember(this.#refuseSeal(segments, 'head-unresolvable', this.#headSigFor(locSig)))
      }
      head = required.head
      headSig = required.headSig
    }

    // Content cycles are detected by the resolved immutable layer signature,
    // not by location. Location sigs always grow with the path and therefore
    // cannot detect A -> A -> A; a global location set also falsely rejected a
    // repeated sibling. Keep only the current recursion stack.
    const activeIdentity = headSig ?? locSig
    if (activeLayers.has(activeIdentity)) {
      return this.#refuseSeal(segments, 'cycle', activeIdentity)
    }
    activeLayers.add(activeIdentity)

    try {

    // A location's DIRECT children are authoritative at its own head (adding,
    // removing or renaming a direct child re-commits THIS head). Seal each child
    // through its OWN live head — recursing by LOCATION, never by the possibly-
    // stale child sig, is what freshens grandchildren and deeper.
    //
    // EXCEPT when the two truths diverge off-lineage: pool re-mints
    // (clipboard/move/build via materializeLayer) commit a parent whose hint
    // names a child generation the child's bag never headed at. Recursing
    // into that bag re-derives the SUPERSEDED subtree byte-for-byte, and the
    // publish walk then broadcasts yesterday's tree forever (the 2026-07-18
    // stale-seal bug). chooseSealChildHandle arbitrates: hint present among
    // the child bag's markers → the location legitimately advanced past it →
    // keep the fresh seal; hint absent → the parent's committed truth names
    // an off-lineage generation → carry the hint wholesale.
    const childSigs = Array.isArray(head.children) ? head.children : []
    const sealedChildren: string[] = []
    for (const cs of childSigs) {
      const childSig = String(cs)
      const child = await this.#resolveRequiredLayer(childSig, bypassMissWindow)
      if (!child) return remember(this.#refuseSeal(segments, 'child-unresolvable', childSig))
      const name = (child?.name ?? '').trim()
      if (!name) return remember(this.#refuseSeal(segments, 'child-name-missing', childSig))
      const sealed = await this.sealSubtree([...segments, name], activeLayers, options)
      if (!sealed) return remember(null)
      // COMPARE LIKE WITH LIKE. The children slot may carry a metadata
      // INCIDENCE (`{meta:1, layer, relation}`) rather than the layer sig
      // itself, while a bag's markers are always bare layer sigs. Testing the
      // incidence sig for bag membership can never match, so every wrapped
      // child read as `hint-off-lineage` and the seal honoured a stale hint
      // FOREVER: a tile edited after its parent's last commit could not reach
      // any publish, and the site kept serving the picture it was already
      // serving (proven on /susan, 2026-08-29 — three tiles' new pictures were
      // invisible to publish until the branch was re-linked by hand).
      // A bare slot entry the location still seals to is unchanged: no read.
      // Otherwise unwrap by the incidence's OWN bytes when the map is silent —
      // #resolveRequiredLayer above may have answered from a parsed cache the
      // grid seeded under the envelope sig, which records nothing.
      if (sealed === childSig) { sealedChildren.push(childSig); continue }
      const terminalHint = await this.#terminalLayerSig(childSig)
      if (sealed === terminalHint) { sealedChildren.push(childSig); continue }
      const childLoc = await this.sign({ explorerSegments: () => [...segments, name] })
      const bag = childLoc ? await this.listLayers(childLoc) : []
      const decision = chooseSealChildHandle({
        hintSig: terminalHint,
        sealSig: sealed,
        bagSigs: bag.map(e => e.layerSig),
        hintBare: Object.entries(child).every(([slot, value]) => slot === 'name' || (Array.isArray(value) && value.length === 0)),
      })
      if (decision.reason === 'hint-off-lineage') {
        console.info(
          `[history] sealSubtree: off-lineage hint honored at /${[...segments, name].join('/')} ` +
          `(hint ${terminalHint.slice(0, 8)}, location seal ${sealed.slice(0, 8)})`,
        )
      }
      // Honouring the hint carries the ORIGINAL slot entry — dropping the
      // incidence would rewrite the tree the hint was chosen to preserve.
      sealedChildren.push(decision.reason === 'hint-off-lineage' ? childSig : decision.handle)
    }

    // Leaf: the head is already a correct merkle node. getLayerBySig ===
    // canonicalizeLayer (a round-trip invariant), so re-signing reproduces the
    // SAME sig — reuse the head sig when known, else materialise it.
    if (sealedChildren.length === 0) {
      if (headSig) return remember(headSig)
      const leaf = await HistoryService.#signLayer(head)
      await HistoryService.#poolWriteLayer(leaf.sig, leaf.bytes)
      return remember(leaf.sig)
    }

    // Internal node: rebuild with children → sealed sigs; memoise on the fold.
    const key = `${headSig ?? ''}|${sealedChildren.join(',')}`
    const memo = this.#sealCache.get(locSig)
    if (memo && memo.key === key) return remember(memo.sealedSig)
    const { sig, bytes } = await HistoryService.#signLayer({ ...head, children: sealedChildren })
    await HistoryService.#poolWriteLayer(sig, bytes)
    this.#sealCache.set(locSig, { key, sealedSig: sig })
    return remember(sig)
    } finally {
      activeLayers.delete(activeIdentity)
    }
  }

  /** Canonicalize → encode → sha256 a layer, exactly as commitLayer does, but
   *  WITHOUT committing it. Backs sealSubtree's node materialisation. */
  static readonly #signLayer = async (
    layer: LayerContent,
  ): Promise<{ sig: string; bytes: Uint8Array; layer: LayerContent }> => {
    const withMeta = HistoryService.#distinctMarks(await HistoryService.#canonicalArtifactReferences(layer))
    const canonical = HistoryService.canonicalizeLayer(withMeta)
    const bytes = new TextEncoder().encode(JSON.stringify(canonical))
    const sig = await SignatureService.sign(bytes.buffer as ArrayBuffer)
    return { sig, bytes, layer: canonical }
  }

  /** A mark worn twice is one mark. Healing re-mints a raw decoration record
   *  as its canonical twin, so a raw sig appended beside the canonical one
   *  already in the slot — which the committer's by-sig dedup cannot see as
   *  the same mark — heals into a DUPLICATE. They only compare equal after
   *  healing, so this is where the second copy goes. A layer that already
   *  wears a double sheds it on its next ordinary commit; nothing is rewritten. */
  static readonly #distinctMarks = (layer: LayerContent): LayerContent => {
    const marks = (layer as Record<string, unknown>)['decorations']
    if (!Array.isArray(marks)) return layer
    const distinct = [...new Set(marks)]
    return distinct.length === marks.length ? layer : { ...layer, decorations: distinct } as LayerContent
  }

  /** Pool-write layer bytes by sig (additive, content-addressed, dedup) with NO
   *  marker — the seal's only side effect. */
  static readonly #poolWriteLayer = async (sig: string, bytes: Uint8Array): Promise<void> => {
    const store = get<{ writeLayerBytes?: (s: string, b: ArrayBuffer) => Promise<void> }>('@hypercomb.social/Store')
    if (store?.writeLayerBytes) await store.writeLayerBytes(sig, bytes.buffer as ArrayBuffer)
  }

  /**
   * Materialize a layer object as pool bytes with NO marker and NO head
   * advance — canonicalize → sign → pool-write, exactly the seal's node
   * step. The sig-native re-mint primitive: paste-time index overrides
   * and nested-discard pruning derive a NEW layer from an existing one
   * and need only its sig to hand to a parent's children delta.
   */
  public readonly materializeLayer = async (layer: LayerContent): Promise<string> => {
    const { sig, bytes, layer: canonical } = await HistoryService.#signLayer(layer)
    await HistoryService.#poolWriteLayer(sig, bytes)
    this.#preloaderCache.set(sig, bytes.buffer as ArrayBuffer)
    this.#parsedLayerCache.set(sig, canonical)
    return sig
  }

  /**
   * The child NAMES directly under a location path — the SAME source of
   * truth the renderer uses (`currentLayerAt` → each child sig's own
   * `.name`), so a membership test here matches what actually paints as a
   * navigable tile. Returns `{ names, authoritative }`. `authoritative` is
   * false when the answer is uncertain — the location's head is cold, or a
   * child layer's bytes aren't pooled yet — so callers can refuse to act on
   * an incomplete read (never conclude "not a child" from a cold miss).
   */
  readonly #childNamesOf = async (
    segments: readonly string[],
  ): Promise<{ names: Set<string>; authoritative: boolean }> => {
    const names = new Set<string>()
    const locSig = await this.sign({ explorerSegments: () => [...segments] })
    if (!locSig) return { names, authoritative: false }
    const stats = { cold: false }
    const layer = await this.currentLayerAt(locSig, stats)
    if (!layer) {
      // No committed layer here. If the read was cold the absence is not
      // authoritative; otherwise the location genuinely has zero children.
      return { names, authoritative: !stats.cold }
    }
    const childSigs = Array.isArray(layer.children) ? layer.children : []
    let miss = false
    await Promise.all(childSigs.map(async (sig) => {
      const child = await this.getLayerBySig(sig)
      if (!child) { miss = true; return } // cold pool miss — set is incomplete
      const nm = (child.name ?? '').trim()
      if (nm) names.add(nm)
    }))
    return { names, authoritative: !miss }
  }

  /**
   * Walk a lineage path and return the DEEPEST prefix that is fully real —
   * every segment at depth ≥ 1 must be a genuine child of its parent. The
   * self-heal oracle: a too-early / double-click can append a segment for a
   * child that doesn't exist at the new level (e.g. `/a/b/c/c`); clamping to
   * this prefix repairs the address instead of letting it "run up" disjoint
   * phantom segments.
   *
   * Safety contract:
   *  - Segment[0] is treated as an always-valid root. Under variable roots a
   *    first segment can be a standalone tree root (a set, launcher, adopted
   *    domain) that is NOT a child of the empty root, so it must never be
   *    clamped away. Healing only ever trims phantom CHILDREN (depth ≥ 1).
   *  - `cold: true` is returned the moment resolution stops being
   *    authoritative (a cold head, an unpooled child). The walk stops there
   *    and the caller MUST NOT clamp on a cold result — a false clamp of a
   *    real-but-not-yet-warm location is worse than the phantom it heals.
   *  - Empty-but-real leaves and dir-less virtual sub-layers are preserved:
   *    they are real children of their parent, so they stay in the prefix.
   */
  public readonly deepestRealPrefix = async (
    segments: readonly string[],
  ): Promise<{ prefix: string[]; cold: boolean }> => {
    const path = segments.map((s) => String(s ?? '').trim()).filter(Boolean)
    if (path.length <= 1) return { prefix: [...path], cold: false }

    let validDepth = 1 // root (index 0) always kept
    let cold = false
    for (let i = 1; i < path.length; i++) {
      const parent = path.slice(0, i) // known-valid: we only continue while valid
      const { names, authoritative } = await this.#childNamesOf(parent)
      if (!authoritative) { cold = true; break } // uncertain — stop, don't trim below
      if (names.has(path[i])) { validDepth = i + 1; continue }
      break // path[i] is not a real child of `parent` → clamp here
    }
    return { prefix: path.slice(0, validDepth), cold }
  }

  /**
   * Warm ONE lineage's head into `#latestSigByLineage`: filename-only
   * enumeration to find the latest NNNN marker, then a single byte read —
   * the per-lineage analog of preloadAllBags' two-pass discipline. The
   * scan spans the ROOT bag and every legacy drain source WITHOUT the
   * promotion copy (first paint must never pay a whole-bag copy): the
   * HIGHEST marker across all sources wins, whichever dir holds it — a
   * stale source can never time-travel the head backwards. An absent bag
   * returns silently (the location truly has no committed marker, no
   * minting); a missing store root THROWS so the caller flags the null
   * as cold instead of authoritative absence.
   */
  readonly #warmLineageHead = async (lineageSig: string): Promise<void> => {
    const latest = await this.#scanLatestMarker(lineageSig)
    if (!latest) return
    try {
      const fileHandle = await latest.bag.getFileHandle(latest.name, { create: false })
      const bytes = await (await fileHandle.getFile()).arrayBuffer()
      const { layerSig, isPointer } = await extractLayerSigFromMarker(bytes)
      if (!isPointer) this.#preloaderCache.set(layerSig, bytes)
      this.#setHead(lineageSig, layerSig)
      this.#noteHeadDerived(lineageSig, latest.name)
      this.#scheduleHeadPersist()
    } catch { /* unreadable head — stay cold; the passive preload may resolve it */ }
  }

  /** Filename-only union scan across the root bag and every legacy drain
   *  source: the lineage's max marker name + the dir holding it. Null =
   *  no marker anywhere (authoritative absence). Throws when the store
   *  root isn't ready so callers can flag the read as cold. */
  readonly #scanLatestMarker = async (
    lineageSig: string,
  ): Promise<{ name: string; bag: FileSystemDirectoryHandle } | null> => {
    const root = this.hiveRoot
    if (!root) throw new Error('history: store not ready')
    let latestName = ''
    let latestBag: FileSystemDirectoryHandle | null = null
    const scan = async (source: FileSystemDirectoryHandle | undefined): Promise<void> => {
      if (!source) return
      let bag: FileSystemDirectoryHandle
      try { bag = await source.getDirectoryHandle(lineageSig, { create: false }) } catch { return }
      for await (const [name, handle] of (bag as any).entries()) {
        if (handle.kind !== 'file') continue
        if (!HistoryService.#MARKER_RE.test(name)) continue
        if (name > latestName) { latestName = name; latestBag = bag }
      }
    }
    await scan(root)
    for (const src of this.#legacyBagSources()) {
      try { await scan(src) } catch { /* source unreadable — union what we have */ }
    }
    return latestName && latestBag ? { name: latestName, bag: latestBag } : null
  }

  /** The root bag's max marker by targeted lookups from the head stamp: the
   *  stamped marker is still there, then forward one name at a time until
   *  the sequence ends (a peer's markers are the next names). Null when the
   *  stamp cannot answer — no stamp, unvalidated, the stamped marker gone,
   *  or a walk past its bound — and the caller takes the union scan. Reads
   *  the root bag only: every bag this tab holds was promoted on first
   *  touch, so the root carries the max of every source. */
  readonly #probeLatestMarker = async (
    lineageSig: string,
  ): Promise<{ name: string; bag: FileSystemDirectoryHandle } | null> => {
    const root = this.hiveRoot
    if (!root) throw new Error('history: store not ready')
    const stamp = this.#headStamp.get(lineageSig)
    if (!stamp || this.#headUnvalidated.has(lineageSig)) return null
    try {
      const bag = await root.getDirectoryHandle(lineageSig, { create: false })
      if (!(await markerFileExists(bag, stamp))) return null
      let latest = stamp
      for (let step = 0; ; step++) {
        const next = markerNameOf(Number(latest) + 1)
        if (next === null || !(await markerFileExists(bag, next))) return { name: latest, bag }
        if (step >= HistoryService.#PROBE_WALK) return null
        latest = next
      }
    } catch { return null }
  }

  /** How far a forward probe walks before a scan takes over. */
  static readonly #PROBE_WALK = 32

  /** A RESTORED head is a hint, not truth. Confirm the entry's stamped
   *  marker is still the bag's max (filename-only dir check — zero byte
   *  reads on the happy path); on mismatch, missing stamp (legacy entry),
   *  or a vanished bag, drop the hint and re-derive from the actual max
   *  marker. This is what stops a stale-yet-resolvable restored head from
   *  being served to readers or — worse — used as a commit's prev-layer
   *  (which mints the stale state back into the bag as new truth; the
   *  2026-07-16 regression). Throws when the store root isn't ready —
   *  callers treat the read as cold and retry. */
  readonly #validateRestoredHead = async (lineageSig: string): Promise<void> => {
    if (!this.#headUnvalidated.has(lineageSig)) return
    const latest = await this.#scanLatestMarker(lineageSig) // throws pre-root → caller flags cold
    if (!latest) {
      // No marker anywhere: the restored entry is a phantom on this
      // device (bag archived/removed). Drop it — the parent-carried
      // fallback owns pathless reads.
      this.#dropHead(lineageSig)
      this.#noteHeadDropped(lineageSig)
      return
    }
    const stamp = this.#headStamp.get(lineageSig)
    if (stamp && stamp === latest.name && this.#latestSigByLineage.has(lineageSig)) {
      // The stamped marker is still the bag's max. A filename match alone is
      // not enough: the same marker number can name different content when
      // the index and the store diverge (a restored OPFS folder under a
      // surviving localStorage, a second store with the same markers). Read
      // the one small pointer and compare the sig it names; any doubt
      // re-derives from the bag, never serves or commits the hint.
      let agrees = false
      try {
        const handle = await latest.bag.getFileHandle(latest.name, { create: false })
        const bytes = await (await handle.getFile()).arrayBuffer()
        const { layerSig } = await extractLayerSigFromMarker(bytes)
        agrees = layerSig === this.#latestSigByLineage.get(lineageSig)
      } catch { /* unreadable pointer — not confirmed, re-derive below */ }
      if (agrees) {
        this.#headUnvalidated.delete(lineageSig)
        this.#headOwned.add(lineageSig)
        this.#headDropped.delete(lineageSig)
        return
      }
    }
    // Stale (a newer marker landed after the last flush) or unstamped
    // legacy entry — never trust it. Re-derive from the max marker.
    this.#dropHead(lineageSig)
    this.#headUnvalidated.delete(lineageSig)
    await this.#warmLineageHead(lineageSig)
  }

  /**
   * Synchronous peek at the current head layer at a location. Returns
   * null on cache miss — caller must have already awaited
   * `preloadAllBags` (or some path that warmed `#latestSigByLineage` and
   * `#parsedLayerCache` for this location). For UI reads on hot paths
   * (notes strip per render), this avoids the round-trip through
   * Promise.then while the data is already in memory.
   */
  public readonly peekCurrentLayer = (
    locationSig: string,
  ): LayerContent | null => {
    if (!HistoryService.#SIG_RE.test(locationSig)) return null
    const sig = this.#latestSigByLineage.get(locationSig)
    if (!sig) return null
    return this.#parsedLayerCache.get(sig) ?? null
  }

  /**
   * Synchronous peek at a layer by its content sig. Returns null on
   * cache miss. Mirror of `getLayerBySig` for the parsed-cache hot path.
   */
  public readonly peekLayerBySig = (
    layerSig: string,
  ): LayerContent | null => {
    if (!HistoryService.#SIG_RE.test(layerSig)) return null
    return this.#parsedLayerCache.get(layerSig) ?? null
  }

  /**
   * Every layer sig the preloader has touched in this session. Used by
   * slot-aware subsystems (HiveParticipant.warmup) to walk the layer
   * universe looking for slot occurrences. After `preloadAllBags`, the
   * returned set covers every marker in every bag on disk.
   */
  public readonly allKnownLayerSigs = (): readonly string[] => {
    return [...this.#preloaderCache.keys()]
  }

  /** Number of lineages with a known head marker. A cheap O(1) change
   *  signal — it grows when a bag is adopted / synced / first-committed —
   *  so consumers (e.g. the substrate reconcile) can detect "the hive
   *  changed" and skip an expensive full-tree walk when it hasn't. */
  public readonly headIndexCount = (): number => this.#latestSigByLineage.size

  /**
   * One-shot session preload: walk every lineage sigbag (root bags plus
   * any legacy `__history__`/`__hive__`/`hypercomb.io` drain sources, via
   * enumerateBags), hash every NNNNNNNN marker, populate `#preloaderCache` and
   * `#latestSigByLineage`. After this runs, every sig anywhere in any
   * layer is resolvable in O(1) from the preloader — no cold walks
   * during render.
   *
   * Idempotent and cheap on subsequent calls (the in-flight promise is
   * shared, completed runs short-circuit).
   *
   * Housekeeping invariant:
   *   - For every lineage encountered, `#latestSigByLineage[lineageSig]`
   *     = sig of the bag's last NNNNNNNN.
   *   - For every marker hashed, `#preloaderCache[sig]` = its bytes.
   * commitLayer / latestMarkerSigFor / removeEntries / promoteToHead /
   * mergeEntries all maintain those invariants from the moment this
   * preload finishes.
   */
  #preloadAllBagsPromise: Promise<void> | null = null
  /**
   * Boot-time index: for every existing bag, identify the LATEST marker
   * (by filename, no byte read) and only read+sign THAT one. The cache
   * holds head sigs only — sufficient for rendering the current layer
   * tree. Historical sigs (undo / time-travel) are lazy on demand.
   *
   * Before this change, this method read+signed every marker in every
   * bag — for a tree with N bags × M markers each, that's N×M file reads
   * + SHA-256 ops on the main thread per session. Cold boot for a tree
   * of moderate size measured in tens of seconds; the page presented
   * "Install Hypercomb" but was wedged on this scan.
   *
   * After: one filename-enumeration per bag (no byte reads) + one
   * file read + sign per bag. O(bags + total markers stat-only)
   * vs the old O(bags × markers byte+sign).
   */
  public readonly preloadAllBags = async (): Promise<void> => {
    if (this.#preloadAllBagsPromise) return this.#preloadAllBagsPromise
    // Defensive root resolution: Store.initialize() is async, and any
    // caller that fires before it resolves (early swarm publish, boot-
    // time tile selection, show-cell's layer-driven children read on
    // first paint) would land here with `historyRoot` undefined.
    //
    // CRITICAL: do NOT return early on miss. show-cell now reads tile
    // membership EXCLUSIVELY from history.currentLayerAt → which calls
    // here. An early return leaves `#latestSigByLineage` empty forever
    // (nothing schedules a re-warm), so the canvas shows zero tiles
    // even after Store finishes initializing. Instead: AWAIT Store
    // becoming ready by polling Store.initialize() — once it resolves,
    // historyRoot is guaranteed defined (or `#opfsAvailable === false`,
    // in which case we bail with an empty cache, which is correct for
    // a session running without persistent storage).
    this.#preloadAllBagsPromise = (async () => {
      const rootStore = get<{
        hypercombRoot?: FileSystemDirectoryHandle
        initialize?: () => Promise<void>
        opfsAvailable?: boolean
      }>('@hypercomb.social/Store')

      // Wait for Store.initialize() to resolve. The promise is memoized
      // inside Store so multiple awaits share one boot. If Store isn't
      // even registered yet (race against module load order), poll
      // briefly and retry — bounded so we don't spin forever.
      let store = rootStore
      let polls = 0
      // Readiness keys off `hypercombRoot` (always create:true), NOT
      // `history` — the legacy `__history__` pool is now optional (Phase-2)
      // and absent for fresh participants / after gcLegacyHistory, but the
      // hive root is the OPFS-ready signal and the bag scan spans both pools.
      while ((!store?.initialize || !store?.hypercombRoot) && polls < 50) {
        if (store?.initialize) await store.initialize()
        if (store?.hypercombRoot) break
        await new Promise(r => setTimeout(r, 100))
        store = get<{
          hypercombRoot?: FileSystemDirectoryHandle
          initialize?: () => Promise<void>
          opfsAvailable?: boolean
        }>('@hypercomb.social/Store')
        polls++
      }
      const root = store?.hypercombRoot
      if (!root) {
        // OPFS unavailable for the whole session (Store gave up). Leave
        // the preloader cache empty — currentLayerAt returns null for
        // every location, which is correct for a no-persistence run.
        console.warn('[preload] preloadAllBags: Store never became ready; running with empty cache')
        return
      }

      const startMs = performance.now()
      let bagCount = 0
      let markerCount = 0
      let cachedCount = 0
      const previewSigs: string[] = []

      // Cooperative time-slicing. On real data this scan covers hundreds
      // of bags / thousands of markers (measured 5.1s over 293 bags) —
      // its dir enumerations, file reads, JSON parses and hashes are all
      // main-thread continuations, and run un-sliced they starve an
      // in-flight first render of the event loop. Yield whenever a slice
      // exceeds ~12ms so paint and input always interleave; wall-clock
      // grows slightly, responsiveness doesn't degrade at all.
      let sliceStart = performance.now()
      const yieldIfDue = async (): Promise<void> => {
        if (performance.now() - sliceStart < 12) return
        await new Promise<void>(r => setTimeout(r, 0))
        sliceStart = performance.now()
      }

      // Union of root bags (promoted) and every legacy drain source
      // (`__history__`/`__hive__`/`hypercomb.io`), deduped with highest
      // marker winning. `root` was only needed to gate on Store readiness
      // above; the scan itself spans every source.
      const bags = await this.enumerateBags()
      // Bounded concurrency across bags: the per-bag work is independent
      // (each sets its own lineage's head) and OPFS serves directories in
      // parallel; the slice yield still interleaves paint and input.
      await forEachBounded(bags, BAG_WALK_CONCURRENCY, async ([lineageSig, dirHandle]) => {
        await yieldIfDue()
        bagCount++
        const bag = dirHandle as FileSystemDirectoryHandle

        // Pass 1: filename-only enumeration to find the latest marker.
        // No bytes read, no signing. Sliced too — the ROOT bag gains a
        // marker on every change made anywhere, so a single bag can hold
        // thousands of entries.
        let latestName = ''
        for await (const [name, fileHandle] of (bag as any).entries()) {
          if (fileHandle.kind !== 'file') continue
          if (!HistoryService.#MARKER_RE.test(name)) continue
          markerCount++
          if (name > latestName) latestName = name
          if (markerCount % 200 === 0) await yieldIfDue()
        }
        if (!latestName) return

        // Pass 2: read latest marker, extract layer sig. Handles BOTH
        // pointer-record markers (modern) and legacy layer-byte markers
        // — extractLayerSigFromMarker tries pointer-shape first, falls
        // back to hashing bytes (which IS the layer sig in legacy data).
        try {
          const fileHandle = await bag.getFileHandle(latestName, { create: false })
          const file = await fileHandle.getFile()
          const bytes = await file.arrayBuffer()
          const { layerSig, isPointer } = await extractLayerSigFromMarker(bytes)
          if (!isPointer) {
            // Legacy: marker bytes == layer bytes. Cache them + actively
            // migrate the marker file to pointer-record shape, with bytes
            // landing in the canonical pool. After this drains the marker
            // is indistinguishable from a fresh commit.
            this.#preloaderCache.set(layerSig, bytes)
            this.#opportunisticMigrateMarker(layerSig, bytes, fileHandle)
          }
          this.#setHead(lineageSig, layerSig)
          this.#noteHeadDerived(lineageSig, latestName)
          cachedCount++
          if (previewSigs.length < 10) previewSigs.push(layerSig.slice(0, 12))
        } catch { /* skip unreadable */ }
      })

      // Reconciliation complete — persist the freshly-derived head index so
      // the NEXT boot warm-starts from it instead of re-running this scan.
      this.#flushHeadIndex()

      const elapsed = Math.round(performance.now() - startMs)
      console.log(
        `[preload] preloadAllBags done: ${cachedCount} heads cached / ${bagCount} bags scanned / ${markerCount} markers seen (${elapsed}ms). ` +
        `first sigs: [${previewSigs.join(', ')}${cachedCount > previewSigs.length ? ', …' : ''}]`
      )
    })()
    // Belt-and-braces: if the IIFE itself rejects (e.g. OPFS handle revoked
    // mid-walk), clear the cached promise so a later call can re-attempt.
    // Without this, one transient failure would poison every subsequent
    // currentLayerAt for the rest of the session.
    this.#preloadAllBagsPromise.catch(() => {
      this.#preloadAllBagsPromise = null
    })

    // Phase 2 — DETACHED but PROMPT: walk from the root layer to warm the
    // parsed cache for every reachable descendant. This used to be CHAINED
    // into the shared promise, so a single cold getLayerBySig miss on the
    // render path awaited the WHOLE serial tree walk — seconds on real
    // data. Awaiters of preloadAllBags() only need phase-1
    // (#latestSigByLineage heads); the walk is pure cache warming, and
    // "real-time supersedes preloader": it must never sit on an awaited
    // render hop. Scheduled once (memoized promise means this .then chain
    // attaches on first construction only).
    //
    // It is NOT idle-deferred. It used to wait behind requestIdleCallback
    // ({timeout: 8000}) ON TOP of phase-1's own 5s idle defer — so for the
    // first ~10-15s of a session the descendant parsed cache stayed cold,
    // and the user's first navigation into a big tile (many children) beat
    // the warm to the punch: resolveChildNames paid N cold pool reads
    // (0.5-1s), instant only on the SECOND visit. Phase-1 has already
    // completed by the time this .then fires (seconds in — first paint is
    // long done), so there is nothing left to protect by deferring. The
    // walk is now parallel + cooperatively sliced (preloadFromRoot yields
    // every ~12ms), so starting it eagerly cannot starve paint or input.
    void this.#preloadAllBagsPromise.then(() => {
      void (async () => {
        try {
          const rootLineageSig = await this.sign({ explorerSegments: () => [] })
          const rootHeadSig = await this.latestMarkerSigFor(rootLineageSig, '/')
          if (rootHeadSig) {
            // Tiles only: this walk is not where the participant stands, so
            // no face here is within their reach.
            await this.preloadFromRoot(rootHeadSig, undefined, [], -1)
          } else {
            console.log('[preload] preloadFromRoot skipped: no root head sig')
          }
        } catch (err) {
          console.warn('[preload] preloadFromRoot failed (non-fatal):', err)
        }
      })()
    })
    return this.#preloadAllBagsPromise
  }

  /**
   * Walk the layer tree from a root sig, fetching every descendant and
   * warming the cache. Two-path-strict discipline: every fetch routes
   * through {@link getLayerBySig}, which itself checks the cache first
   * and only falls back to a cold bag scan on miss. By the time this
   * returns, the render path can navigate to any reachable sub-layer
   * and hit the cache exclusively — no further walks.
   *
   * BREADTH-FIRST + BOUNDED-PARALLEL. The walk used to be a serial DFS:
   * one `await getLayerBySig` at a time, so on a tree of hundreds of
   * layers the warm took many seconds to reach any given branch — the
   * user routinely navigated into a big tile before the walk got there,
   * paying cold per-child pool reads on first visit. Each layer fetch is
   * an independent OPFS read; running them through a fixed worker pool
   * (level by level) warms the whole tree in a fraction of the wall-clock
   * while a ~12ms slice budget yields the main thread back to paint and
   * input between batches. Breadth-first so the SHALLOW tiles a user is
   * most likely to open next warm first.
   *
   * Logs progress every 50 layers so a long boot doesn't look frozen,
   * and emits a summary at the end with depth-binned counts.
   */
  // Bounded neighbourhood warm. The current layer is always first, followed
  // breadth-first by its immediate destinations. Usage only orders peers at
  // the same depth; it never lets a deep hot path outrank a cold sibling.
  static readonly #PRELOAD_MAX_DEPTH = 3
  // Cap total tiles per pass so a pathological neighbourhood cannot run away.
  static readonly #PRELOAD_NODE_BUDGET = 512
  // How far from the participant tile faces warm their code — see
  // preload-policy.ts. A browser may ask for 0 (off), 1 or 2 through
  // `hc:preload:code-depth`, read once; a plain input, so whatever decides
  // it later (a measurement, Jev) sets a number, not code.
  static readonly #PRELOAD_CODE_DEPTH = ((): number => {
    try { return readCodeDepth(globalThis.localStorage?.getItem('hc:preload:code-depth')) } catch { return PRELOAD_CODE_DEPTH }
  })()
  // Faces dealt with this session, by view and payload: a view's code is
  // loaded once and stays, and a face its view declined (a dormant game, a
  // hidden face) is not asked again. A warm that FAILED is forgotten, so a
  // later pass retries it.
  readonly #warmedFaces = new Set<string>()
  // At most this many tiles' faces per pass, nearest and most used first.
  static readonly #FACE_BUDGET = 64
  #beesDone = false
  #beesSeen: Promise<void> | null = null

  /**
   * THE FACES OF A PASS, WARMED AFTER ITS TILES. For each tile within the code
   * radius, read what it wears — its first-class slots, and its decoration
   * records through the store's local read (never fetched from a host; like
   * every local read it may queue the record for this hive's own host sync) —
   * and ask each view
   * that owns a face to load its code (`prefetch` on its registry
   * descriptor). One face per idle slot, the direction re-checked before each,
   * so a participant who moved on is never loaded for. Answers whether every
   * face within reach was dealt with: false when the participant moved, the
   * views were not registered yet, a warm failed, or the budget cut it short —
   * and then nothing is stamped, so the next pass tries again.
   */
  readonly #warmFaceTail = async (candidates: readonly FaceCandidate[], gen: number, rootSig: string): Promise<boolean> => {
    const startMs = performance.now()
    let warmed = 0
    // One line per tail, like the pass's own summary (quiet in production).
    const said = (outcome: string, answer: boolean): boolean => {
      console.log(`[preload] code warm: ${warmed} face${warmed === 1 ? '' : 's'} from ${rootSig.slice(0, 12)} in ${Math.round(performance.now() - startMs)}ms (${outcome})`)
      return answer
    }
    const settled = await this.#whenBeesSettled()
    if (this.#preloadGeneration !== gen) return said('SUPERSEDED by navigation', false)
    const owners = (get<{ all(): readonly FaceOwner[] }>('@diamondcoreprocessor.com/VisualBeeRegistry')?.all() ?? [])
      .filter(owner => owner.prefetch)
    if (!owners.length) return said(settled ? 'done: no view warms faces' : 'INCOMPLETE: views not registered yet', settled)
    const store = get<StoreContentWarm>('@hypercomb.social/Store')
    let done = candidates.length <= HistoryService.#FACE_BUDGET
    for (const candidate of [...candidates].sort((a, b) => b.score - a.score).slice(0, HistoryService.#FACE_BUDGET)) {
      if (this.#preloadGeneration !== gen) return said('SUPERSEDED by navigation', false)
      // What the tile wears NOW: its own head, not the layer its parent
      // recorded — that sig goes stale the moment the tile commits (a face
      // marked on it is exactly such a commit). Local reads, like the render's.
      let layer: LayerContent = candidate.layer
      try {
        const head = await this.currentLayerAt(await this.sign({ explorerSegments: () => candidate.segments }))
        if (head) layer = head
      } catch { /* the walked layer stands */ }
      if (this.#preloadGeneration !== gen) return said('SUPERSEDED by navigation', false)
      const records: { kind?: unknown; payload?: unknown }[] = []
      const decorations = (layer as { decorations?: unknown }).decorations
      for (const decoration of Array.isArray(decorations) ? decorations.map(String).filter(s => HistoryService.#SIG_RE.test(s)) : []) {
        try {
          const blob = await store?.getResourceResolvedLocal?.(decoration)
          if (blob && blob.size <= 32_768) records.push(JSON.parse(await blob.text()) as { kind?: unknown; payload?: unknown })
        } catch { /* not a record */ }
      }
      for (const face of facesOf(layer as unknown as Record<string, unknown>, records, owners)) {
        if (this.#warmedFaces.has(face.key)) continue
        await new Promise<void>(resolve => {
          const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback
          if (typeof ric === 'function') ric(() => resolve(), { timeout: 500 })
          else setTimeout(resolve, 200)
        })
        // The direction changed: this face is no longer on the path.
        if (this.#preloadGeneration !== gen) return said('SUPERSEDED by navigation', false)
        this.#warmedFaces.add(face.key)
        try {
          if (await face.owner.prefetch!({ payload: face.payload, segments: candidate.segments }) !== false) warmed++
        } catch {
          this.#warmedFaces.delete(face.key)
          done = false
        }
      }
    }
    return this.#preloadGeneration !== gen
      ? said('SUPERSEDED by navigation', false)
      : said(done ? 'done' : 'INCOMPLETE', done)
  }

  /** The views that own faces register in the background lane after first
   *  paint; the tail waits for them, up to a bound. True when they did settle.
   *  `on`, not `once`: the effect replays when it already fired. */
  readonly #whenBeesSettled = (): Promise<boolean> => {
    if (this.#beesDone) return Promise.resolve(true)
    this.#beesSeen ??= new Promise<void>(resolve => {
      EffectBus.on('loader:bees-done', () => { this.#beesDone = true; resolve() })
    })
    return Promise.race([
      this.#beesSeen.then(() => true),
      new Promise<boolean>(resolve => setTimeout(() => resolve(false), 10_000)),
    ])
  }
  public readonly preloadFromRoot = async (
    rootSig: string,
    maxDepth: number = HistoryService.#PRELOAD_MAX_DEPTH,
    // WHERE the walk starts, not just WHAT it starts from. Every node's path is
    // built by appending names to this, and a prepared view is only valid under
    // the path it was resolved at (`prepareView` keys its cells/viewport caches
    // by location and resolves each child's props from it). Defaulting to the
    // hive root was correct only when the warm started at the hive root — a warm
    // rooted anywhere else prepared views under the WRONG address, which
    // resolves incompletely and throws the work away. Callers that know the
    // path pass it; the sig-only callers (proximity roots) keep the old
    // behaviour.
    rootSegments: readonly string[] = [],
    // How deep tile FACES warm their code in this pass (preload-policy.ts
    // faceDepthFor): a tile at a depth up to this wears one more child, its
    // face, and warming it loads that view's lazy code. -1: tiles only.
    faceDepth: number = faceDepthFor(HistoryService.#PRELOAD_CODE_DEPTH),
    // Told, after the pass returns, whether every face within reach was dealt
    // with — the faces warm as a tail nobody waits on (#warmFaceTail).
    onFacesDone?: (done: boolean) => void,
    /** Parents within this same radius. Off when the caller is already the
     *  way-back pass, so a parent does not walk its own parents again. */
    includeAncestors = true,
  ): Promise<boolean> => {
    if (!HistoryService.#SIG_RE.test(rootSig)) return false
    const startMs = performance.now()
    const epochAtStart = this.#treeEpoch
    const visited = new Set<string>([rootSig])
    const depthHistogram = new Map<number, number>()
    let cacheHits = 0
    let walked = 0
    let incomplete = false

    // Cooperative slicing — yield whenever a slice exceeds ~12ms so an
    // in-flight render keeps the event loop.
    let sliceStart = performance.now()
    const yieldIfDue = async (): Promise<void> => {
      if (performance.now() - sliceStart < 12) return
      await new Promise<void>(r => setTimeout(r, 0))
      sliceStart = performance.now()
    }

    // Strict breadth-first, in the layer's own child order within each level.
    // The entered layer must actually finish warming before any child starts;
    // all immediate sibling destinations finish before a grandchild can begin.
    // The order is STRUCTURAL only: nothing about where the participant has
    // been or how long they stayed is recorded or consulted (no tracking —
    // jwize, 2026-10-03), so every node scores 0 and the slice keeps the
    // order the nodes were pushed in. The parent joins the first step,
    // behind the page you stand on. Each further parent is the next layer.
    const store = get<StoreContentWarm>('@hypercomb.social/Store')
    // Superseded-by-navigation check: captured now, compared per node. The
    // moment the user navigates again this walk is warming a STALE
    // neighbourhood — bail immediately rather than contend for OPFS with the
    // new location's render.
    const gen = this.#preloadGeneration
    let superseded = false

    // `segments` rides along so each warmed layer can also have its VIEW
    // prepared (child membership resolved + memoised under the layer's content
    // sig). That memo is what makes a click instant — bytes alone never were —
    // and because it is keyed by an immutable content sig it is valid GLOBALLY:
    // preparing a view anywhere prepares it everywhere, permanently.
    // `depth` is the queue order, one layer per phase. The parent shares
    // depth 0 with the page you stand on. Each further parent is the next
    // phase, and that phase does not start until this layer has finished.
    // `localDepth` is the depth within this expansion (the forward root, or one parent), so
    // a parent's tiles still count as near. `fromHere` is hops from the
    // participant; faces use it, because a parent in the first step is still
    // one hop up. `expandDepth` is how far THIS expansion still descends.
    type WarmNode = {
      sig: string
      depth: number
      localDepth: number
      fromHere: number
      score: number
      parentSegments: readonly string[]
      expandDepth: number
    }
    const startSegments = rootSegments.map(s => String(s ?? '').trim()).filter(Boolean)
    const frontier: WarmNode[] = [{
      sig: rootSig,
      depth: 0,
      localDepth: 0,
      fromHere: 0,
      score: 0,
      parentSegments: startSegments,
      expandDepth: maxDepth,
    }]
    const CONCURRENCY = 12
    // The tiles within the code radius, with what the walk already read of
    // them — their faces warm AFTER the pass (#warmFaceTail).
    const faces: FaceCandidate[] = []
    // THE SAME RADIUS, UPWARD, ONE LAYER PER PHASE. The parent is queued with
    // the page you stand on. The grandparent is the next phase, after this
    // layer finishes, and so on. Each parent expands through the tiles on
    // its page, and those tiles are the following phase. A leaf still
    // continues the loop until the parents are queued.
    const reversePlan = includeAncestors ? reversePreloadPlan(maxDepth, startSegments.length) : []
    const reverseStamp: { sig: string; depth: number }[] = []
    let reverseCursor = 0
    const seedReverseThrough = async (throughDistance: number): Promise<boolean> => {
      while (reverseCursor < reversePlan.length && reversePlan[reverseCursor].distance <= throughDistance) {
        if (this.#preloadGeneration !== gen) return false
        const step = reversePlan[reverseCursor++]
        const ancestorSegments = startSegments.slice(0, startSegments.length - step.levelsUp)
        try {
          const locationSig = await this.sign({ explorerSegments: () => ancestorSegments })
          if (this.#preloadGeneration !== gen) return false
          if (!locationSig) continue
          let headSig = this.#latestSigByLineage.get(locationSig)
          if (!headSig) {
            try { await this.#warmLineageHead(locationSig) } catch { /* stay cold */ }
            if (this.#preloadGeneration !== gen) return false
            headSig = this.#latestSigByLineage.get(locationSig)
          }
          if (!headSig || !HistoryService.#SIG_RE.test(headSig) || visited.has(headSig)) continue
          visited.add(headSig)
          frontier.push({
            sig: headSig,
            depth: step.distance,
            localDepth: 0,
            fromHere: step.levelsUp,
            score: 0,
            parentSegments: ancestorSegments,
            expandDepth: step.expandDepth,
          })
          reverseStamp.push({ sig: headSig, depth: step.expandDepth })
        } catch { /* a cold parent is correct, just slower */ }
      }
      return this.#preloadGeneration === gen
    }

    while (
      (frontier.length > 0 || reverseCursor < reversePlan.length)
      && walked < HistoryService.#PRELOAD_NODE_BUDGET
      && this.#preloadGeneration === gen
    ) {
      const nearest = frontier.reduce((min, node) => Math.min(min, node.depth), Number.POSITIVE_INFINITY)
      const through = frontier.length > 0 ? nearest : (reversePlan[reverseCursor]?.distance ?? 0)
      if (!(await seedReverseThrough(through))) { superseded = true; break }
      // A parent with no head must not end the walk while later parents remain.
      if (frontier.length === 0) {
        if (reverseCursor >= reversePlan.length) break
        continue
      }
      const slice = takePreloadBreadthSlice(frontier, CONCURRENCY)
      let cursor = 0
      const worker = async (): Promise<void> => {
        while (cursor < slice.length) {
          if (this.#preloadGeneration !== gen) { superseded = true; return }
          const node = slice[cursor++]
          const wasCached = this.#parsedLayerCache.has(node.sig) || this.#preloaderCache.has(node.sig)
          const layer = await this.getLayerBySig(node.sig)
          await yieldIfDue()
          if (!layer) { incomplete = true; continue }
          walked++
          depthHistogram.set(node.depth, (depthHistogram.get(node.depth) ?? 0) + 1)
          if (wasCached) cacheHits++
          if (walked % 50 === 0) {
            console.log(`[preload] breadth-first progress: ${walked} tiles warmed (depth ≤ ${node.depth})`)
          }
          // Warm this tile's OWN content (all slots + the nested image) so it
          // renders bright without a network hop, BEFORE descending to its
          // children. Fire-and-forget + localOnly (memory→OPFS, never host: a
          // background warm must not 404 on an absent/historical sig).
          // Depth-bounded to what INSTANT-CLICK needs: the CURRENT view (0),
          // its children (1 — this view's tiles), and grandchildren (2 — the
          // props+images that must paint the moment a child is clicked;
          // without them a first visit pays ~1.3-1.9s of OPFS image reads AT
          // CLICK TIME — measured). The same three levels count from a parent,
          // so the page going back is bright too. Deeper levels warm layer
          // BYTES only.
          // Safe at this volume ONLY because reads are side-effect-bounded:
          // the #stageToHost rate limiter keeps read-triggered staging to a
          // trickle (the earlier flood was staging's per-sig durable-queue
          // writes, not the reads themselves).
          if (node.localDepth <= 2 && this.#warmedTiles.get(node.sig) !== this.#treeEpoch) {
            // ONCE PER TILE PER TREE STATE. Neighbourhood warms overlap heavily
            // (every navigation warms a subtree that shares most of its nodes
            // with the last one), and re-warming an already-warm tile is pure
            // duplicate work: measured 89% of all resource reads were repeats,
            // 24,631 reads for 2,805 distinct sigs. The layer sig is content-
            // addressed and the epoch covers everything else, so a hit here is
            // proof the bytes are already resident.
            this.#warmedTiles.set(node.sig, this.#treeEpoch)
            // Dispatch order alone is not residency. Complete the current
            // depth's packs before allowing the frontier to descend.
            await this.#warmLayerPack(node.sig, layer, store, gen)
          }
          // PREPARE THE VIEW as well as the bytes. Warming content makes the
          // tiles able to appear; resolving this layer's child membership is
          // what makes opening it INSTANT (measured: ~160-190ms cold vs 4ms
          // prepared, with images decoded either way). Fire-and-forget, no-op
          // when already prepared, and globally reusable — the memo is keyed by
          // this layer's content sig, so the most-USED path down the hive gets
          // its views prepared first, and proximity is served by the visible
          // branches doing the same from the render side.
          // A localDepth of 0 IS that expansion's path (the forward root, or
          // a parent). Every other node is its parent's path plus its name.
          const ownSegments = node.localDepth === 0
            ? node.parentSegments
            : [...node.parentSegments, String(layer.name ?? '')].filter(Boolean)
          if (node.localDepth <= 2 && this.#preparedViews.get(node.sig) !== this.#treeEpoch) {
            // ONCE PER VIEW PER TREE STATE, and the guard sits OUTSIDE the
            // resolution: prepareView itself is a no-op when the memo holds,
            // but reaching it cost a sign() plus a latestMarkerSigFor() — a bag
            // read — for EVERY node of EVERY overlapping warm (measured 187
            // prepares and 208 marker lookups on a single return to the root).
            // Paying that to be told "already prepared" is the definition of
            // work that shouldn't happen twice.
            const renderer = get<{ prepareView?: (sig: string, segments: readonly string[]) => Promise<boolean> }>('@diamondcoreprocessor.com/ShowCellDrone')
            if (renderer?.prepareView) {
              // Under this location's OWN HEAD sig — the key the render pass
              // looks the memo up by. The sig the parent recorded for this
              // child goes stale the moment the child commits (per-page
              // history), and a memo keyed by it would never hit.
              this.#preparedViews.set(node.sig, this.#treeEpoch)
              try {
                const name = String(layer.name ?? '')
                const locSig = await this.sign({ explorerSegments: () => ownSegments })
                const head = ownSegments.length && name
                  ? await this.latestMarkerSigFor(locSig, name)
                  : node.sig
                // "Prepared" includes the exact view object consumed by first
                // paint. Join it before advancing depth; dispatch is not proof.
                const prepared = await renderer.prepareView!(head || node.sig, ownSegments)
                if (!prepared) {
                  incomplete = true
                  this.#preparedViews.delete(node.sig)
                }
              } catch {
                incomplete = true
                this.#preparedViews.delete(node.sig)
              }
            } else {
              incomplete = true
            }
          }
          // ITS FACE is one more child when it is within the code radius:
          // warming it loads the code opening this tile's view needs.
          if (node.fromHere <= faceDepth) faces.push({ layer, segments: ownSegments, score: node.score })
          // Enqueue children within this expansion's depth. A parent expands
          // through its tiles; the forward root expands through its own.
          if (node.localDepth + 1 < node.expandDepth) {
            const children = Array.isArray(layer.children) ? layer.children : []
            for (const childSig of children) {
              if (HistoryService.#SIG_RE.test(childSig) && !visited.has(childSig)) {
                visited.add(childSig)
                frontier.push({
                  sig: childSig,
                  depth: node.depth + 1,
                  localDepth: node.localDepth + 1,
                  fromHere: node.fromHere + 1,
                  score: node.score,
                  parentSegments: ownSegments,
                  expandDepth: node.expandDepth,
                })
              }
            }
          }
        }
      }
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, slice.length) }, () => worker()),
      )
    }
    const elapsed = Math.round(performance.now() - startMs)
    const depthSummary = [...depthHistogram.entries()]
      .sort(([a], [b]) => a - b)
      .map(([d, n]) => `d${d}:${n}`)
      .join(' ')
    const complete = preloadPassCompleted({
      frontierRemaining: frontier.length + (reversePlan.length - reverseCursor),
      incomplete,
      generationAtStart: gen,
      generationNow: this.#preloadGeneration,
      epochAtStart,
      epochNow: this.#treeEpoch,
    })
    const outcome = superseded || this.#preloadGeneration !== gen
      ? 'SUPERSEDED by navigation'
      : complete ? 'done' : 'INCOMPLETE'
    if (complete) {
      for (const ancestor of reverseStamp) {
        this.#warmedDepthByHead.set(
          ancestor.sig,
          mergePreloadStamp(this.#warmedDepthByHead.get(ancestor.sig), ancestor.depth, epochAtStart),
        )
      }
    }
    console.log(
      `[preload] preloadFromRoot ${outcome} ` +
      `(breadth-first): ${walked} tiles warmed from ${rootSig.slice(0, 12)} ` +
      `(${cacheHits} already cached, ${reverseStamp.length} parents) in ${elapsed}ms. depths: ${depthSummary}`
    )
    // THE FACES, AFTER THE TILES — and not awaited by whoever asked for the
    // tiles: the way back and the proximity warm never wait on code. The tail
    // still stops the moment the participant moves; it answers whether every
    // face within reach was dealt with, so a caller can stamp that apart.
    const facesDone = faceDepth < 0 || !faces.length
      ? Promise.resolve(true)
      : this.#preloadGeneration === gen ? this.#warmFaceTail(faces, gen, rootSig) : Promise.resolve(false)
    if (onFacesDone) void facesDone.then(onFacesDone, () => onFacesDone(false))
    return complete
  }

  /**
   * WARM A LAYER THE WAY IT PAINTS: read its pack. The layer's manifest is one
   * file holding the full array of what its tiles need to bind their visuals,
   * so warming a layer is TWO reads — the layer (already in hand here) and
   * this — regardless of how many tiles it holds. Reading it also hands every
   * inlined visual straight to the renderer's pack, so the images are resident
   * without a single per-image read.
   *
   * Only when the pack cannot answer — absent, or written before the visuals
   * moved into it — does this fall back to the old per-slot walk. That
   * fallback is NOT optional: nothing consumes a pack's `props`, so a layer
   * whose pack is names-only has its tile content warmed by the walk or not at
   * all (skipping it left every pre-existing layer in the hive cold).
   *
   * A WARM NEVER MINTS. Healing a thin pack means decoding and re-encoding the
   * source images — and this runs 12-wide over the boot neighbourhood, so
   * asking it to heal turned "warm the tiles you are about to look at" into a
   * whole-hive re-encode racing first paint. Minting is the optimize phase's
   * job (manifest-optimizer.drone), where it is budgeted and off the paint.
   */
  readonly #warmLayerPack = async (
    layerSig: string,
    layer: LayerContent,
    store: StoreContentWarm | undefined,
    gen: number,
  ): Promise<void> => {
    const readPack = (store as unknown as {
      readChildrenManifest?: (sig: string) => Promise<Array<Record<string, unknown>> | null>
    } | undefined)?.readChildrenManifest
    if (!readPack) { await this.#warmTileContent(layer, store, gen); return }
    // ABANDONED WORK IS NOT DONE WORK. The caller stamps `#warmedTiles` BEFORE
    // dispatching this (so overlapping warms don't pile up on the same tile),
    // which means a pass cut short by navigation would otherwise leave the tile
    // recorded as warmed at this epoch and never warmed again — an ORPHAN that
    // only fills whenever something unrelated happens to touch it. Un-stamp on
    // every bail so the next pass picks it up.
    const abandon = (): void => { this.#warmedTiles.delete(layerSig) }
    try {
      if (this.#preloadGeneration !== gen) { abandon(); return }
      const pack = await readPack(layerSig)
      if (!pack || pack.length === 0) { await this.#warmTileContent(layer, store, gen); return }
      const adopt = get<{ adoptPackedVisual?: (e: unknown) => void }>('@diamondcoreprocessor.com/ShowCellDrone')
      const adoptStatic = (adopt?.constructor as { adoptPackedVisual?: (e: unknown) => void } | undefined)
      let carriedVisuals = 0
      for (const entry of pack) {
        if (this.#preloadGeneration !== gen) { abandon(); return }
        adoptStatic?.adoptPackedVisual?.(entry)
        if ((entry as { visual?: unknown } | null)?.visual) carriedVisuals++
      }
      // The pack answered for none of its tiles — it predates the visuals
      // moving in. It carries `props` too, but nothing reads those, so
      // without the walk this layer's tiles have no warm content at all.
      if (carriedVisuals === 0) await this.#warmTileContent(layer, store, gen)
    } catch { await this.#warmTileContent(layer, store, gen) }
  }

  /** Warm a tile's OWN content signatures — every slot plus the image nested
   *  at `properties[0] → props.small.image` — into Store's resource cache so
   *  the tile renders bright without a network hop. Excludes `children` (those
   *  are layers, warmed by the walk itself). LocalOnly (memory→OPFS, never
   *  host) and fire-and-forget: a background warm must not 404 on an absent or
   *  historical sig, and real-time render is never gated on it. */
  #warmTileContent = async (layer: LayerContent, store: StoreContentWarm | undefined, gen?: number): Promise<void> => {
    const getLocal = store?.getResourceLocal
    const collect = store?.collectSignatures
    if (!getLocal || !collect) return
    const sigs = new Set<string>()
    for (const [key, val] of Object.entries(layer)) {
      if (key === 'name' || key === 'children') continue
      collect(val, sigs)
    }
    if (sigs.size === 0) return
    // SEQUENTIAL within the tile (detached from the walk — the walk runs ≤12
    // tiles concurrently, bounding total concurrent OPFS reads) and PARSE-
    // FREE: getResourceLocal warms the BYTES into the resource cache with no
    // host fetch and no JSON.parse. Only SMALL blobs (props-sized JSON) are
    // parsed to chase the nested image sig — the earlier version pushed
    // EVERY blob through store.resolve, which JSON.parses megabyte IMAGE
    // bytes on the main thread: at proximity-walk scale that stacked into a
    // 45s+ main-thread freeze. Never parse what you only need cached.
    for (const s of sigs) {
      // Stale the moment the user navigates again — stop contending.
      if (gen !== undefined && this.#preloadGeneration !== gen) return
      try {
        const blob = await getLocal(s)
        if (!blob || blob.size > 32768) continue
        const props = JSON.parse(await blob.text()) as
          { small?: { image?: unknown }; flat?: { small?: { image?: unknown } } } | null
        const img = props?.flat?.small?.image ?? props?.small?.image
        if (typeof img === 'string' && HistoryService.#SIG_RE.test(img)) {
          await getLocal(img)
        }
      } catch { /* not JSON / absent — any bytes read are warmed regardless */ }
    }
  }

  // Bounded NEIGHBOURHOOD pre-warm — the "passive warmer" the disabled boot
  // preload alludes to. 79c36e63 removed the whole-hive substrate walk that, as
  // a SIDE EFFECT, warmed the click targets — so the FIRST interaction at any
  // location was cold and show-cell's completeness gate held the canvas blank
  // until the current layer's children landed (project_boot_first_click_warming,
  // and the same gate behind the "post-adopt nothing shows" symptom). Restore
  // the warm WITHOUT the O(hive) cost: resolve THIS location's head, then
  // breadth-warm its bounded subtree (depth ≤ #PRELOAD_MAX_DEPTH) through the
  // cooperatively-sliced preloadFromRoot. Dedup on the head sig so back-to-back
  // fs-churn 'change' events at one location don't re-walk. Driven from
  // runtime-initializer on boot + every lineage 'change' (debounced + idle
  // there). Non-fatal: a cold render is correct, just slower.
  /** Greatest fully completed radius for each immutable head in this tree
   * epoch. A shallow ancestor warm must not satisfy a later depth-3 request. */
  readonly #warmedDepthByHead = new Map<string, PreloadDepthStamp>()
  /** Coalesce same-head requests without confusing in-flight work with
   * completed work. A deeper caller joins a shallow pass, then continues. */
  readonly #warmingDepthByHead = new Map<string, {
    depth: number
    generation: number
    epoch: number
    promise: Promise<void>
  }>()
  /** Layer sigs whose OWN content (slots + nested image) has been warmed, and
   *  the tree epoch it was warmed at. See the guard in preloadFromRoot. */
  readonly #warmedTiles = new Map<string, number>()
  /** Layer sigs whose VIEW preparation has been scheduled, and the tree epoch
   *  it was scheduled at. See the guard in preloadFromRoot. */
  readonly #preparedViews = new Map<string, number>()
  // Bumped on every `navigate` (constructor listener). Walks capture it at
  // start and abandon as soon as it moves — a superseded warm is dead weight.
  #preloadGeneration = 0
  /** The generation a warm must still match to be worth finishing. Callers
   *  that drive a SEQUENCE of warms (the proximity sweep) read this so they
   *  abandon the rest of the sequence the moment the participant moves —
   *  preloading is never allowed to outrank live navigation. */
  public readonly preloadGeneration = (): number => this.#preloadGeneration
  /** Deadline (performance.now) up to which ONE `navigate` event is allowed to
   *  pass without superseding the warm in flight — see `divertPreloadTo` and
   *  the constructor's navigate listener. 0 = no exemption pending. */
  #divertExemptUntil = 0
  /** How long a divert's exemption stays valid. Long enough for the click's own
   *  navigation to fire (same tick in practice), short enough that a divert
   *  whose navigation never happened cannot shield an unrelated one. */
  static readonly #DIVERT_EXEMPT_MS = 2000

  /**
   * FRONT OF THE LINE — a click outranks the queue.
   *
   * The preloader warms a neighbourhood in the background, and a tile whose
   * insides have not arrived yet renders shaded. The shade is INFORMATION, not
   * permission (Jaime 2026-07-28: "just because something is shaded doesn't
   * mean you can't click it and put it in at the front of the line" / "you
   * don't have to wait for the tile to light up to navigate to it"). So when
   * the participant enters a tile, the click does not wait for the warm to
   * reach it — it REDIRECTS the warm:
   *
   *  1. bump the generation, so whatever neighbourhood the walk was warming
   *     abandons immediately and stops contending for OPFS with the render
   *     that is about to run;
   *  2. exempt the click's own `navigate` event from bumping again, so the
   *     warm started here survives the navigation that caused it;
   *  3. warm the destination — and the parents within the same depth, each
   *     through the tiles on that page — by the same cooperatively-sliced walk.
   *
   * Fire-and-forget and entirely best-effort: preloading is an optimization,
   * so nothing here may block, slow, or fail a navigation. Entering an
   * unwarmed tile is always allowed; this only makes the wait the shortest
   * one available.
   */
  public readonly divertPreloadTo = (segments: readonly string[]): void => {
    const path = segments.map(s => String(s ?? '').trim()).filter(Boolean)
    this.#preloadGeneration++
    const gen = this.#preloadGeneration
    this.#divertExemptUntil = performance.now() + HistoryService.#DIVERT_EXEMPT_MS
    void (async () => {
      try {
        const locationSig = await this.sign({ explorerSegments: () => path })
        if (!locationSig) return
        if (this.#preloadGeneration !== gen) return
        // The neighbourhood is a ball, one layer per phase. The destination
        // and its parent are the first step. Each further parent, and the
        // tiles on a parent page, wait for that layer to finish.
        await this.preloadNeighbourhood(locationSig, HistoryService.#PRELOAD_MAX_DEPTH, path)
      } catch { /* opportunistic — a cold render is correct, just slower */ }
    })()
  }

  /**
   * WARM BACKWARD AS WELL AS FORWARD (Jaime 2026-07-28: "the preloader has to
   * preload in reverse to the preload depth as well as the forward vectors,
   * otherwise moving back nothing will be loaded").
   *
   * Half of navigation is BACK. The way out is not in the subtree you are
   * warming — arrive by a deep link, a reference portal, an adopt, or a
   * reload and the way home is cold. The neighbourhood walk folds this plan
   * into its own frontier when it has the path. This entry is the same plan
   * for a caller that starts from the path: `#PRELOAD_MAX_DEPTH` levels up,
   * and each of those pages through its tiles.
   *
   * Each ancestor is its own downward walk, deep enough to include the tiles
   * on that page (remainingAncestorPreloadDepth — a depth of 1 is the page
   * alone, and those tiles then load on the way back). Nearest first.
   * `includeAncestors` stays off here: this loop IS the reverse direction,
   * and the neighbourhood walk already folds the same plan into its frontier
   * when it is given the path.
   */
  public readonly preloadAncestors = async (
    segments: readonly string[],
    depth: number = HistoryService.#PRELOAD_MAX_DEPTH,
    /** The generation the caller read BEFORE its forward warm: a way back
     *  from somewhere the participant already left is not warmed. */
    gen: number = this.#preloadGeneration,
  ): Promise<void> => {
    const path = segments.map(s => String(s ?? '').trim()).filter(Boolean)
    for (const step of reversePreloadPlan(depth, path.length)) {
      // The participant moved on — the way back from a location they have
      // left is no longer the way back. Preloading never outranks live
      // navigation.
      if (this.#preloadGeneration !== gen) return
      const ancestor = path.slice(0, path.length - step.levelsUp)
      try {
        const locationSig = await this.sign({ explorerSegments: () => ancestor })
        if (!locationSig) continue
        await this.preloadNeighbourhood(
          locationSig,
          step.expandDepth,
          ancestor,
          // Faces spend the code radius going up too: the way back warms
          // only what is still within reach.
          step.levelsUp,
          false,
        )
      } catch { /* opportunistic — a cold render is correct, just slower */ }
    }
  }

  public readonly preloadNeighbourhood = async (
    locationSig: string,
    maxDepth: number = HistoryService.#PRELOAD_MAX_DEPTH,
    /** The path `locationSig` signs, when the caller knows it — see
     *  `preloadFromRoot`'s `rootSegments`. A sig cannot be un-hashed, so
     *  without this the walk can only assume the hive root. */
    segments: readonly string[] = [],
    /** How far this location is from where the participant stands: 0 here,
     *  1 an ancestor or a declared one-click destination. Faces spend it —
     *  preload-policy.ts faceDepthFor. */
    levelsAway = 0,
    /** When the path is known, the same radius also walks parents. The
     *  dedicated way-back pass passes false so the two do not recurse. */
    includeAncestors = true,
  ): Promise<void> => {
    const faceDepth = faceDepthFor(HistoryService.#PRELOAD_CODE_DEPTH, levelsAway)
    if (!HistoryService.#SIG_RE.test(locationSig)) return
    // Resolve (warming if needed) this location's head layer sig the SAME way
    // currentLayerAt does — #latestSigByLineage is the per-lineage head map.
    let headSig = this.#latestSigByLineage.get(locationSig)
    if (!headSig) {
      try { await this.#warmLineageHead(locationSig) } catch { return }
      headSig = this.#latestSigByLineage.get(locationSig)
    }
    if (!headSig) return
    // A pass that warmed fewer faces never answers for a deeper face request —
    // a shallow ancestor pass must not silence the current location's code.
    if (preloadStampSatisfies(this.#warmedDepthByHead.get(headSig), maxDepth, this.#treeEpoch, faceDepth)) return

    const genAtStart = this.#preloadGeneration
    const epochAtStart = this.#treeEpoch
    const existing = this.#warmingDepthByHead.get(headSig)
    if (existing && existing.generation === genAtStart && existing.epoch === epochAtStart) {
      await existing.promise
      if (this.#preloadGeneration !== genAtStart) return
      if (preloadStampSatisfies(this.#warmedDepthByHead.get(headSig), maxDepth, epochAtStart, faceDepth)) return
    }

    const run = (async (): Promise<void> => {
      // The faces finish after this pass returns; they earn their part of the
      // stamp only when the tiles did too and nothing moved in between.
      let tilesComplete = false
      const complete = await this.preloadFromRoot(headSig, maxDepth, segments, faceDepth, facesDone => {
        if (facesDone && tilesComplete && faceDepth >= 0 && this.#preloadGeneration === genAtStart && this.#treeEpoch === epochAtStart) {
          this.#warmedDepthByHead.set(
            headSig,
            mergePreloadStamp(this.#warmedDepthByHead.get(headSig), maxDepth, epochAtStart, faceDepth),
          )
        }
      }, includeAncestors)
      // Scheduled, capped, incomplete, superseded, or invalidated work never
      // earns a completion stamp. Its useful prefix remains cached, but a
      // later/deeper request is still allowed to finish the radius.
      if (complete && this.#preloadGeneration === genAtStart && this.#treeEpoch === epochAtStart) {
        tilesComplete = true
        this.#warmedDepthByHead.set(
          headSig,
          mergePreloadStamp(this.#warmedDepthByHead.get(headSig), maxDepth, epochAtStart),
        )
      }
    })()
    const record = { depth: maxDepth, generation: genAtStart, epoch: epochAtStart, promise: run }
    this.#warmingDepthByHead.set(headSig, record)
    try {
      await run
    } finally {
      if (this.#warmingDepthByHead.get(headSig) === record) this.#warmingDepthByHead.delete(headSig)
    }
  }

  /**
   * Per-lineage refresh: invalidate the cached latest for one lineage
   * and re-read its bag. Use after destructive ops on that lineage
   * (already invoked automatically by removeEntries/promoteToHead/
   * mergeEntries, but exposed for callers that mutate a bag directly).
   */
  public readonly refreshLineageCache = async (lineageSig: string): Promise<void> => {
    this.#dropHead(lineageSig)
    this.#seededHeadByLineage.delete(lineageSig)
    this.#huskUnseedable.delete(lineageSig)
    this.#noteHeadDropped(lineageSig)
    this.#layerListCache.delete(lineageSig)
    this.#scheduleHeadPersist()
    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(lineageSig)
    } catch { return }
    let latestName = ''
    let latestSig = ''
    for await (const [name, handle] of (bag as any).entries()) {
      if (handle.kind !== 'file') continue
      if (!HistoryService.#MARKER_RE.test(name)) continue
      try {
        const file = await (handle as FileSystemFileHandle).getFile()
        const bytes = await file.arrayBuffer()
        // extractLayerSigFromMarker yields the canonical LAYER sig for
        // either marker shape; the marker-bytes hash is the pointer's
        // hash, not the layer's, and would corrupt #latestSigByLineage.
        const { layerSig, isPointer } = await extractLayerSigFromMarker(bytes)
        if (!isPointer) this.#preloaderCache.set(layerSig, bytes)
        if (name > latestName) { latestName = name; latestSig = layerSig }
      } catch { /* skip */ }
    }
    if (latestSig) {
      this.#setHead(lineageSig, latestSig)
      this.#noteHeadDerived(lineageSig, latestName)
      this.#scheduleHeadPersist()
    }
  }

  // ── TWO TABS, ONE HIVE ───────────────────────────────────────────────
  //
  // Each tab keeps its own in-memory heads over one shared OPFS. A marker is
  // an immutable revision, so the bag itself never forks: the second writer
  // to a name is refused (`MarkerExistsError`). What used to go wrong was
  // everything around that refusal — the losing tab kept its stale head, so
  // every later add at that page failed the same way until a reload, and a
  // cold marker scan could even WIN the name and commit over the other tab's
  // change. Now: every marker write is announced to the other tabs, which
  // re-read that head; a commit that finds its head stale re-reads it and
  // refuses with `StaleHeadError`, which LayerCommitter answers by
  // re-applying the change onto the fresh head once.

  static readonly #PEER_CHANNEL = 'hc:history'
  #peerChannel: BroadcastChannel | null = null
  readonly #revalidating = new Map<string, Promise<void>>()
  readonly #revalidateAgain = new Set<string>()

  static readonly #isMarkerExists = (error: unknown): boolean => {
    const e = error as { name?: unknown; message?: unknown } | null
    // The message test covers a shell whose core predates the named error.
    return e?.name === 'MarkerExistsError' || /Location marker \d{8} already exists/.test(String(e?.message ?? ''))
  }

  /** Tell the other tabs of this hive that `lineageSig` gained `markerName`. */
  readonly #announceMarker = (lineageSig: string, markerName: string): void => {
    try { this.#peerChannel?.postMessage({ lineageSig, markerName }) } catch { /* channel closed */ }
  }

  /** Does this tab hold any state for the lineage that a peer write could
   *  have made stale? A lineage it never read is read from disk anyway. */
  readonly #holdsLineage = (lineageSig: string): boolean =>
    this.#latestSigByLineage.has(lineageSig)
    || this.#layerListCache.has(lineageSig)
    || this.#seededHeadByLineage.has(lineageSig)

  readonly #onPeerMarker = (data: unknown): void => {
    const { lineageSig, markerName } = (data ?? {}) as { lineageSig?: unknown; markerName?: unknown }
    if (typeof lineageSig !== 'string' || !HistoryService.#SIG_RE.test(lineageSig)) return
    if (typeof markerName !== 'string' || !HistoryService.#MARKER_RE.test(markerName)) return
    const stamp = this.#headStamp.get(lineageSig)
    if (stamp && stamp >= markerName) return
    if (!this.#holdsLineage(lineageSig)) return
    this.#peerRevalidate(lineageSig)
  }

  /** Re-read one lineage's head, coalesced: announcements that land while a
   *  read is running fold into one more read. A head that moved is announced
   *  on `history:head-external` (transient — a late subscriber must never
   *  replay another tab's old move). */
  readonly #peerRevalidate = (lineageSig: string): void => {
    if (this.#revalidating.has(lineageSig)) { this.#revalidateAgain.add(lineageSig); return }
    const run = (async (): Promise<void> => {
      do {
        this.#revalidateAgain.delete(lineageSig)
        const moved = await this.revalidateHead(lineageSig).catch(() => null)
        if (moved) EffectBus.emitTransient('history:head-external', { lineageSig, ...moved })
      } while (this.#revalidateAgain.has(lineageSig))
    })().finally(() => {
      this.#revalidating.delete(lineageSig)
      // An announcement that landed after the last pass: one more read.
      if (this.#revalidateAgain.delete(lineageSig)) this.#peerRevalidate(lineageSig)
    })
    this.#revalidating.set(lineageSig, run)
  }

  /** A tab coming back into view checks its CURRENT page with one directory
   *  read — an announcement can be missed while a tab is frozen. */
  readonly #revalidateCurrentPage = async (): Promise<void> => {
    try {
      const lineage = get<{ domain?: () => string; explorerSegments?: () => readonly string[] }>('@hypercomb.social/Lineage')
      const segments = lineage?.explorerSegments?.()
      if (!Array.isArray(segments)) return
      const locSig = await this.sign({ domain: lineage?.domain, explorerSegments: () => [...segments] })
      if (locSig && this.#holdsLineage(locSig)) this.#peerRevalidate(locSig)
    } catch { /* store not ready — the next read derives from the bag */ }
  }

  /**
   * ANOTHER WRITER MAY HAVE MOVED THIS BAG. One directory read answers whether
   * the bag's max marker is still the one this tab's head was read from; when
   * it is not, the head is re-read from that marker (one small file). Returns
   * the move — the head this tab had (real or seeded) and the bag's — or null
   * when nothing moved. Drops the lineage's marker list (it lacks the other
   * writer's entries) and any virtual seed (the bag now has a real head).
   */
  public readonly revalidateHead = async (
    lineageSig: string,
  ): Promise<{ from: string | null; to: string } | null> => {
    if (!HistoryService.#SIG_RE.test(lineageSig)) return null
    const latest = await this.#probeLatestMarker(lineageSig) ?? await this.#scanLatestMarker(lineageSig)
    if (!latest) return null
    const from = this.#headSigFor(lineageSig) ?? null
    const stamp = this.#headStamp.get(lineageSig)
    if (from && stamp === latest.name && !this.#headUnvalidated.has(lineageSig)) return null
    // A genesis-only bag under a virtual seed is the husk case
    // latestMarkerSigFor arbitrates; a peer never announces 00000000.
    if (latest.name === '00000000' && this.#seededHeadByLineage.has(lineageSig)) return null
    const file = await (await latest.bag.getFileHandle(latest.name, { create: false })).getFile()
    const bytes = await file.arrayBuffer()
    const { layerSig, isPointer } = await extractLayerSigFromMarker(bytes)
    if (!HistoryService.#SIG_RE.test(layerSig)) return null
    if (!isPointer) this.#preloaderCache.set(layerSig, bytes)
    this.#layerListCache.delete(lineageSig)
    this.#seededHeadByLineage.delete(lineageSig)
    this.#huskUnseedable.delete(lineageSig)
    this.#setHead(lineageSig, layerSig)
    this.#noteHeadDerived(lineageSig, latest.name)
    this.#scheduleHeadPersist()
    return from === layerSig ? null : { from, to: layerSig }
  }

  /** The commit-side half: the head this commit was built on is no longer
   *  the bag's max. Re-read it (announcing the move so the page reconciles)
   *  and return the refusal the commit throws. When the re-read itself fails,
   *  the head is left UNVALIDATED so the next read derives it from the bag. */
  readonly #staleHead = async (lineageSig: string, why: string): Promise<Error> => {
    this.#layerListCache.delete(lineageSig)
    try {
      const moved = await this.revalidateHead(lineageSig)
      if (moved) EffectBus.emitTransient('history:head-external', { lineageSig, ...moved })
    } catch {
      this.#headUnvalidated.add(lineageSig)
    }
    console.warn(`[history] another tab moved ${lineageSig.slice(0, 8)}… (${why}) — re-applying onto its head`)
    return Object.assign(
      new Error(`[history] stale head at ${lineageSig.slice(0, 8)}…: ${why}`),
      { name: 'StaleHeadError' },
    )
  }

  /**
   * One-time bag-pollution cleanup. The pre-refactor history-recorder
   * dual-emitted delta records into the bag root (sig-named files
   * with non-layer content) and numeric markers (legacy ops + DCP-
   * style markers). Both shapes live alongside legitimate layer
   * snapshots and would surface as fake rows in listLayers.
   *
   * Sniffing is the price of cleaning a polluted disk. Going forward,
   * the recorder no longer writes records into hypercomb.io bags, so
   * subsequent runs of this pass find nothing to do — the bag stays
   * well-formed and listLayers can keep its mechanical "filename
   * shape IS the type" rule.
   *
   * What gets removed:
   *   - marker-shaped file whose content is NOT a canonical marker
   *     (bare-sig pre-merkle shape, op-JSON, or unreadable)
   *
   * What NO LONGER gets removed (2026-09-02): 64-hex sig files. They are
   * indistinguishable from pool members and molecule succession atoms, and
   * every reader already ignores non-marker names, so leaving them is inert
   * where deleting them is irreversible.
   *
   * Files whose names don't match either shape are left alone for
   * manual triage.
   */
  /**
   * Purge non-canonical files from a bag.
   *
   * Canonical = NNNN file whose content is either a pointer record
   * `{"layer":"<sig>"}` (the modern shape every marker converges on)
   * or legacy inline layer JSON (a string `name` — which may be EMPTY:
   * the ROOT lineage's canonical layer signs as empty). Pre-merkle bags
   * (containing legacy sig-named pool pointers, op-JSON entries, etc.)
   * are dropped.
   *
   * USER-DRIVEN ONLY. listLayers no longer calls this — silently
   * deleting markers from a passive read path is destructive (a single
   * detection bug could erase real history). The only call site is
   * /flatten, which the user invokes deliberately.
   *
   * Idempotent: a clean bag is unchanged.
   *
   * REFUSES TO RUN ON A POOL ADDRESS. Pools of meaning share the flat root
   * with lineage bags, and a BARE-WORD meaning hashes to exactly the same
   * address as a same-named root tile (sign('clipboard') IS the bag of a
   * root tile called `clipboard`). In that case the directory holds the
   * pool's sig-named members AND this location's markers — and every pool
   * member reads as "non-canonical" here, so an unguarded pass would HARD
   * DELETE the user's entire clipboard/registry/viewport/... pool. A no-op
   * is always the right answer over destroying data we cannot restore
   * (this is a hard delete — unlike `archiveEntries`, nothing is kept).
   */
  public readonly purgeNonLayerFiles = async (
    locationSig: string,
  ): Promise<void> => this.#quarantineNonLayerFiles(locationSig)

  readonly #quarantineNonLayerFiles = async (
    locationSig: string,
  ): Promise<void> => {
    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(locationSig)
    } catch { return }

    // THE STRUCTURE DECIDES, NOT THE REGISTRY. The old early return asked
    // `isPoolAddress` — a DENYLIST, which by construction cannot see the
    // dangerous case: a molecule any participant mints by typing a word. Ask
    // the directory instead. Any member, any author bucket, any foreign name
    // and this address is shared with something this pass did not come for.
    // The registry lookup stays only to NAME the refusal.
    const shared = await hardDeleteVetoFor(bag)
    if (shared) {
      const meaning = await poolMeaningOf(locationSig)
      console.warn(
        `[history] refusing to purge ${locationSig.slice(0, 8)}… — it ${shared}` +
        `${meaning ? ` (it is also the sign('${meaning}') pool)` : ''}.`,
      )
      return
    }

    const drop: string[] = []
    for await (const [name, handle] of (bag as any).entries()) {
      if (handle.kind !== 'file') continue

      // NOT MARKER-SHAPED — a 64-hex file. This function used to drop these
      // as "pre-merkle pollution", and that is now unsafe: a sig-named file
      // inside a sig-named directory is INDISTINGUISHABLE from a pool member
      // or a molecule's succession atom. Both are 64-hex names whose content
      // is not a v2 layer JSON, so no content sniff can separate the junk
      // from somebody's data — and the registry check above cannot see a
      // molecule address, because any participant mints one by typing a word.
      //
      // Dropping them bought nothing anyway: every reader already filters by
      // marker shape (`listLayers`, `#scanLatestMarker`, `refreshLineageCache`
      // all skip non-marker names), so legacy pollution is inert where it
      // lies. Leave it — deleting is the only irreversible move available
      // here. See documentation/hypergraph-molecule-lineage.md.
      if (!HistoryService.#MARKER_RE.test(name)) continue

      // Marker-shaped: keep it only if its content is a canonical marker.
      try {
        const file = await (handle as FileSystemFileHandle).getFile()
        const text = (await file.text()).trim()
        // Bare-sig content is the pre-merkle marker shape; drop it.
        if (HistoryService.#SIG_RE.test(text)) { drop.push(name); continue }
        try {
          const parsed = JSON.parse(text)
          if (parsed && typeof parsed === 'object') {
            // Pointer record `{layer:<sig>}` — the modern shape every
            // marker converges on (commitLayer, #ensureEmptyMarker and
            // #opportunisticMigrateMarker all write it).
            if (typeof parsed.layer === 'string' && HistoryService.#SIG_RE.test(parsed.layer)) continue
            // Legacy inline layer JSON. `name` may be '' — the ROOT
            // lineage's canonical layer signs as empty, so a non-empty
            // keep-test here would erase real root history. Op-JSON
            // from the pre-layer recorder has no `name` and still drops.
            if (typeof parsed.name === 'string') continue
          }
        } catch { /* unparseable — drop */ }
      } catch { /* unreadable — drop */ }
      drop.push(name)
    }

    for (const name of drop) {
      try { await bag.removeEntry(name) } catch { /* already gone */ }
    }
    if (drop.length > 0) this.#layerListCache.delete(locationSig)
  }

  // -------------------------------------------------
  // marker promotion / delete / merge
  // -------------------------------------------------
  //
  // Direct CRUD on markers — append, delete. Sig content files are
  // touched only by commitLayer (writes a new sig file when content
  // is novel). promoteToHead appends a fresh marker pointing at the
  // existing sig (no content rewrite). removeEntries deletes markers,
  // not sig files (orphan sig files can be GC'd later).
  //
  //   promoteToHead(sig)        → append a new marker pointing at sig.
  //                                Result: that sig appears at head
  //                                without re-writing the content file.
  //
  //   removeEntries(markers[])  → bag.removeEntry(markerName) per item.
  //
  //   mergeEntries(markers[])   → cherry-pick: union all slot arrays
  //                                across selected layers, newest layer
  //                                wins on `name`, commit the merged
  //                                content as a fresh marker at head.
  //                                Source markers are preserved so the
  //                                user keeps the lineage trail.
  //
  //   projectMerge(markers[])   → same union as mergeEntries but no
  //                                write — returns the projected layer
  //                                content for preview.
  //
  // FIFO caveat (frozen debt): promoteToHead / mergeEntries commit
  // OUTSIDE the LayerCommitter chain — they address a one-way
  // locationSig, which cannot reach the committer's segments-based
  // API, and this primitive sits BELOW the committer in the dependency
  // direction. Both are invoked from the history viewer while the user
  // is inspecting a bag, not concurrently with create/paste traffic,
  // so the read-modify-write window is accepted. See the
  // children-bearing-commit ratchet in doctrine.spec.ts.

  /**
   * Bring a layer sig back to head by appending a fresh marker that
   * carries that layer's content. Resolves the sig to its canonical
   * layer JSON and routes through {@link commitLayer} so the new
   * marker is a canonical JSON marker (the only format
   * {@link listLayers} surfaces).
   *
   * Returns the resulting layer sig — which equals the input
   * `layerSig` whenever the content is byte-identical (the normal
   * case). If the sig matches the bag's current head, commitLayer's
   * dedup makes this a no-op (no spurious marker for "promote
   * already-head").
   *
   * Returns null when the sig cannot be resolved to a layer (dead
   * pointer; refuse to write a placeholder).
   */
  public readonly promoteToHead = async (
    locationSig: string,
    layerSig: string,
  ): Promise<string | null> => {
    if (!HistoryService.#SIG_RE.test(layerSig)) return null
    const layer = await this.getLayerBySig(layerSig)
    if (!layer) return null
    const head = await this.commitLayer(locationSig, layer)
    // The promoted layer can list tiles the live page dropped since. commitLayer
    // announces no membership delta, and the tile view's per-page cell cache and
    // slot state were built from the old head — without this the restored tiles
    // stay missing until a refresh or a navigation re-seeds them.
    if (head) EffectBus.emit('fs:changed', { segments: [] })
    return head
  }

  /**
   * Direct delete of marker files. Sig content files are NOT deleted
   * here (a sig may still be referenced by other markers); orphan-sig
   * GC is a separate sweep if/when needed.
   */
  public readonly removeEntries = async (
    locationSig: string,
    filenames: string[],
  ): Promise<number> => {
    if (filenames.length === 0) return 0
    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(locationSig)
    } catch { return 0 }

    let removed = 0
    for (const filename of filenames) {
      // ARBITRARY CALLER-SUPPLIED NAMES, HARD-DELETED. The sole caller passes
      // marker filenames, but nothing enforced it — and this bag's address may
      // be a molecule's. A marker is the only thing this primitive owns.
      if (classifyDirectoryEntry(filename) !== 'marker') {
        console.warn(`[history] refusing to remove "${filename}" from ${locationSig.slice(0, 8)}… — it is not a marker`)
        continue
      }
      try {
        await bag.removeEntry(filename)
        removed++
      } catch { /* already gone */ }
    }
    // Housekeeping: head MAY have changed (we don't bother checking
    // whether one of the deleted files was the head). Cheap to drop
    // the cached entry; next read repopulates from the bag's actual
    // last NNNNNNNN.
    if (removed > 0) {
      this.#dropHead(locationSig)
      this.#seededHeadByLineage.delete(locationSig)
      this.#huskUnseedable.delete(locationSig)
      this.#noteHeadDropped(locationSig)
      this.#layerListCache.delete(locationSig)
      this.#scheduleHeadPersist()
    }
    return removed
  }

  /**
   * Soft-delete into the sign('temporary') POOL at the OPFS root: each
   * archived marker is keyed by the layer sig it points at, so identical
   * archived states dedup to one entry — globally, across every bag. The
   * marker bytes are preserved under the sig key; restore = re-commit a
   * marker pointing at that sig. Markers whose sig can't be resolved fall
   * back to their positional filename. (The legacy per-bag `__temporary__`
   * subdirs are drain sources — absorbed into this pool by the self-clean,
   * never written again.)
   *
   * Its two callers — /collapse-history and /flatten (born /compact) — were
   * RETIRED 2026-09-04: archiving the middle of a history is the one act
   * that publishes less than the participant had. Kept, callerless, while
   * its hardening spec (archive-entries-guard.spec.ts) is in flight; it is
   * not a door any behaviour opens. These were the rare
   * paths that wipe non-head markers in bulk; everywhere else
   * (single-entry UI delete, mergeEntries) stays on the hard-delete
   * primitive `removeEntries`.
   */
  public readonly archiveEntries = async (
    locationSig: string,
    filenames: string[],
  ): Promise<number> => {
    if (filenames.length === 0) return 0
    let bag: FileSystemDirectoryHandle
    try {
      bag = await this.bagForRead(locationSig)
    } catch { return 0 }

    // Never delete a marker that hasn't been archived: no pool, no soft-delete.
    const archive = await this.#temporaryPool()
    if (!archive) return 0

    // FORWARD-ONLY HIGH WATER, WRITTEN BEFORE ANYTHING LEAVES. `#nextMarkerName`
    // scans LIVE markers, so archiving 00000000..NN would restart the sequence
    // at 00000001 — and union resolution ("the highest marker across sources
    // wins") then resurrects the archived chain from any replica, which is why
    // /flatten was not idempotent across devices. Remembering the ceiling
    // costs one empty marker file and deletes nothing.
    let peak = 0
    for (const filename of filenames) {
      if (classifyDirectoryEntry(filename) !== 'marker') continue
      const n = Number(filename)
      if (!isNaN(n) && n > peak) peak = n
    }
    if (peak > 0) {
      try {
        const bucket = await this.#highWaterBucket(locationSig, true)
        const name = markerNameOf(peak)
        if (bucket && name) await bucket.getFileHandle(name, { create: true })
      } catch { /* best-effort — a missed high water only skips numbers */ }
    }

    let archived = 0
    for (const filename of filenames) {
      // THE SAME GUARD ITS TWIN `removeEntries` CARRIES, for the same reason.
      // Arbitrary caller-supplied names, and the last step is a real
      // `removeEntry`: at `sign('clipboard')` — a bare word, so that bag's
      // address IS the clipboard pool's — an unguarded name would copy a pool
      // MEMBER into the archive and then delete it from the pool. "Soft" is no
      // defence: the pool is what the clipboard, the substrate reference set
      // and the backgrounds collection each read to know what they hold.
      if (classifyDirectoryEntry(filename) !== 'marker') {
        console.warn(`[history] refusing to archive "${filename}" from ${locationSig.slice(0, 8)}… — it is not a marker`)
        continue
      }
      try {
        const srcHandle = await bag.getFileHandle(filename, { create: false })
        const file = await srcHandle.getFile()
        const bytes = await file.arrayBuffer()
        // Pool key = the layer sig this marker points at (sign(MEANING)),
        // so identical archived states collapse to one file. Fall back to
        // the positional filename only if the sig can't be resolved.
        const { layerSig } = await extractLayerSigFromMarker(bytes)
        const poolName = HistoryService.#SIG_RE.test(layerSig) ? layerSig : filename
        // Dedup: only write if this meaning isn't already pooled.
        let pooled = true
        try { await archive.getFileHandle(poolName, { create: false }) } catch { pooled = false }
        if (!pooled) {
          const dstHandle = await archive.getFileHandle(poolName, { create: true })
          const writable = await dstHandle.createWritable()
          await writeThenClose(writable, bytes)
        }
        await bag.removeEntry(filename)
        archived++
      } catch { /* already gone or unreadable — skip */ }
    }
    if (archived > 0) {
      this.#dropHead(locationSig)
      this.#seededHeadByLineage.delete(locationSig)
      this.#huskUnseedable.delete(locationSig)
      this.#noteHeadDropped(locationSig)
      this.#layerListCache.delete(locationSig)
      this.#scheduleHeadPersist()
    }
    return archived
  }

  /**
   * Multi-select cherry-pick "merge into head". Reads every selected
   * marker's layer, computes the projected union (newest wins on
   * `name`, every other slot is the deduped union of all selected
   * layers' sig arrays), then commits the merged content as a fresh
   * marker at head. Source markers are preserved so the user keeps
   * the lineage trail visible.
   *
   * Single-selection callers are routed through {@link promoteToHead}
   * by the viewer; this path always merges N ≥ 2 layers' contents.
   */
  public readonly mergeEntries = async (
    locationSig: string,
    filenames: string[],
  ): Promise<string | null> => {
    const merged = await this.projectMerge(locationSig, filenames)
    if (!merged) return null
    return await this.commitLayer(locationSig, merged)
  }

  /**
   * Compute the projected merged layer for a set of selected markers
   * without committing. Used by the viewer's merge preview so the user
   * sees exactly what the new head would contain before they confirm.
   *
   * Merge rules:
   *  - `name` = newest selected layer's name (chronological by marker
   *    filename, which is monotonic per-bag).
   *  - Every other slot = deduplicated union of every selected layer's
   *    array values, preserving chronological order (oldest first).
   *    Non-array slot values are ignored.
   *  - Empty slots are dropped from the result — sparse-layer invariant.
   */
  public readonly projectMerge = async (
    locationSig: string,
    filenames: string[],
  ): Promise<LayerContent | null> => {
    if (filenames.length === 0) return null

    // Read each marker's parsed layer content in chronological order
    // (markers are 8-digit monotonic names, so filename sort gives the
    // timeline). Markers carry the layer JSON inline — readMarker
    // parses the bytes directly, so we don't need to resolve a sig.
    const ordered = [...filenames]
      .filter(name => HistoryService.#MARKER_RE.test(name))
      .sort((a, b) => a.localeCompare(b))
    if (ordered.length === 0) return null

    const layers: LayerContent[] = []
    for (const filename of ordered) {
      const m = await this.readMarker(locationSig, filename)
      if (m?.parsed) layers.push(m.parsed)
    }
    if (layers.length === 0) return null

    // Newest wins on name — last entry in the chronologically-sorted
    // list. Fall back to empty string if the newest layer somehow has
    // no name set (shouldn't happen for committed layers).
    const newestName = layers[layers.length - 1].name ?? ''

    // Union every other slot. Walk every layer in order and accumulate
    // sig arrays per slot, deduping by string equality. Inline values
    // (non-string array elements) pass through with JSON-keyed dedupe.
    const slotUnions = new Map<string, unknown[]>()
    const slotSeen = new Map<string, Set<string>>()
    for (const layer of layers) {
      for (const key of Object.keys(layer)) {
        if (key === 'name') continue
        const value = (layer as Record<string, unknown>)[key]
        if (!Array.isArray(value) || value.length === 0) continue
        let bucket = slotUnions.get(key)
        let seen = slotSeen.get(key)
        if (!bucket) {
          bucket = []
          seen = new Set<string>()
          slotUnions.set(key, bucket)
          slotSeen.set(key, seen)
        }
        for (const entry of value) {
          const dedupeKey = typeof entry === 'string' ? entry : JSON.stringify(entry)
          if (seen!.has(dedupeKey)) continue
          seen!.add(dedupeKey)
          bucket.push(entry)
        }
      }
    }

    const merged: LayerContent = { name: newestName }
    for (const [key, values] of slotUnions) {
      (merged as Record<string, unknown>)[key] = values
    }
    return merged
  }

  // -------------------------------------------------
  // marker labels + marks (participant timeline metadata)
  // -------------------------------------------------
  //
  // A marked / named history point is annotation on the MARKER, not the
  // layer: the marker record gains `label` / `marked` fields alongside
  // `layer`. The layer sig is unchanged (it's hashed from the layer
  // bytes in the pool, independent of the marker), so labeling a past
  // point does NOT cascade to root — and it travels with the bag when
  // history is shared/deployed. Marker bytes NEVER change: the annotation
  // is a record in the history:marker-meta pool keyed by the marker's layer
  // sig (marker-meta.ts); markers annotated before that pool existed still
  // carry their fields, and every reader unions the two (record wins).

  /**
   * Read the label/mark annotation on a single marker. Returns
   * `{ label, marked }` (both optional) or null if the marker is
   * missing / unparseable.
   */
  public readonly readMarkerMeta = async (
    locationSig: string,
    filename: string,
  ): Promise<{ label?: string; marked?: boolean } | null> => {
    const m = await this.readMarker(locationSig, filename)
    if (!m) return null
    const out: { label?: string; marked?: boolean } = {}
    // Legacy: fields written into the marker itself, before the pool.
    try {
      const parsed = JSON.parse(m.rawText)
      if (typeof parsed?.label === 'string') out.label = parsed.label
      if (typeof parsed?.marked === 'boolean') out.marked = parsed.marked
    } catch { /* a bare-sig marker carries nothing */ }
    // Current: the record, which wins where both speak.
    const record = await readMarkerMetaRecord(this.#metaStore(), m.layerSig)
    if (record) {
      if (typeof record.label === 'string') out.label = record.label
      if (typeof record.marked === 'boolean') out.marked = record.marked
    }
    return out
  }

  readonly #metaStore = (): MarkerMetaStore | undefined =>
    get<MarkerMetaStore>('@hypercomb.social/Store')

  /**
   * Set (or clear) a marker's label / mark / path. Writes the annotation as
   * the current `history:marker-meta` record for the marker's LAYER SIG —
   * the marker file itself is never touched. Passing `label: ''`,
   * `marked: false` or `path: []` clears that field. No-op when the marker
   * can't be read.
   */
  public readonly setMarkerMeta = async (
    locationSig: string,
    filename: string,
    meta: { label?: string; marked?: boolean; path?: readonly string[] },
  ): Promise<void> => {
    if (!HistoryService.#MARKER_RE.test(filename)) return
    const m = await this.readMarker(locationSig, filename)
    if (!m) return
    await writeMarkerMetaRecord(this.#metaStore(), { layer: m.layerSig, location: locationSig, marker: filename }, {
      label: meta.label,
      marked: meta.marked,
      path: meta.path === undefined ? undefined : [...meta.path],
    })
  }

  // -------------------------------------------------
  // prune — the ONE hard delete of user content
  // -------------------------------------------------
  //
  // Everything else in this service is additive: commits append, /remove
  // drops a sig from a list, /flatten archives. These three methods are the
  // only ones that destroy a participant's own tiles, and they exist for
  // exactly one caller (PruneService, reachable only from prune mode). Each
  // is written to refuse rather than guess.

  /**
   * Which of `candidates` are referenced ANYWHERE outside `locationSig`.
   *
   * Layers are content-addressed, so two tiles with byte-identical content
   * share one sig — an empty tile called `notes` under two different parents
   * IS one file. Deleting a sig because this location finished with it would
   * silently blank the other parent's live tile. So before anything is
   * removed, every candidate is checked against every OTHER bag: its markers
   * (a sig that is some revision's layer) and those layers' children (a sig
   * that is somebody's child).
   *
   * Membership-only, and it stops the moment every candidate is accounted
   * for — the common case (a handful of junk tiles nobody else references)
   * still walks the tree, but a shared sig is found early and cheaply.
   * Cooperative yields keep the tab responsive; this runs behind a confirm,
   * never on a render path.
   */
  public readonly sigsReferencedOutside = async (
    locationSig: string,
    candidates: readonly string[],
  ): Promise<Set<string>> => (await this.referencesOutside(locationSig, candidates)).found

  /**
   * The same walk, plus whether the answer may be ACTED ON destructively.
   *
   * `authoritative` is false when this client could not read everything it
   * needed to — an unreadable bag, an unreadable marker. A caller that is
   * about to delete bytes on the strength of "nobody references this" must
   * refuse on a non-authoritative answer: not-seen is not the same as
   * not-there, and the bytes are irreversible.
   *
   * NOTE THE LIMIT, STATED RATHER THAN IMPLIED: even an authoritative answer
   * is LOCAL. Under federation the same pool is served by other hosts, and
   * this walk cannot see their members. It is a floor on what is referenced,
   * never a proof of what is not.
   */
  public readonly referencesOutside = async (
    locationSig: string,
    candidates: readonly string[],
  ): Promise<{ found: Set<string>; authoritative: boolean }> => {
    const found = new Set<string>()
    let unreadable = 0
    const remaining = new Set(candidates.filter(s => HistoryService.#SIG_RE.test(s)))
    if (remaining.size === 0) return { found, authoritative: true }

    let sliceStart = performance.now()
    const yieldIfDue = async (): Promise<void> => {
      if (performance.now() - sliceStart < 12) return
      await new Promise<void>(r => setTimeout(r, 0))
      sliceStart = performance.now()
    }
    const hit = (sig: string): void => {
      if (!remaining.delete(sig)) return
      found.add(sig)
    }

    // EVERY REFERENCE, NOT JUST THE MARKERS. The walk used to filter to
    // `kind === 'file' && MARKER_RE`, which made two whole classes of live
    // reference invisible while the answer still called itself authoritative:
    //
    //   * A POOL MEMBER. Its BYTES may name content (a background record
    //     naming its picture, a comfy generation naming its image, a clipboard
    //     entry naming a copied visual), and its NAME may BE the content
    //     address — that is exactly what `SubstrateService.addReference`
    //     writes: an EMPTY file named by the image's signature, whose own
    //     comment says the image bytes "are never touched here". Nothing else
    //     on disk named that sig, so pruning the tile the picture came from
    //     deleted the collection's picture.
    //   * AN AUTHOR BUCKET. `sign(name)/<pubkey>/<claim>` is one directory
    //     level down, and `kind !== 'file'` skipped it whole — so every atom
    //     only ANOTHER PARTICIPANT references read as unreferenced to us.
    //
    // The packed collector already had this right ("Pool members are not
    // layers, but they may REFERENCE content ... their referents must
    // survive"). This is the OPFS path, and it is the one that destroys bytes.
    const scanText = (text: string): void => {
      for (const match of text.matchAll(/[0-9a-f]{64}/gi)) hit(match[0].toLowerCase())
    }

    /** Read one FILE and credit every reference in it. A `marker` additionally
     *  resolves the layer it points at and credits that layer's children. */
    const readFile = async (
      handle: FileSystemFileHandle,
      kind: 'marker' | 'member',
    ): Promise<void> => {
      const file = await handle.getFile()
      // A pool member is a record, never a payload; content atoms live at the
      // flat root, not inside a bag. A file too large to be either is not
      // something this walk can prove anything about, so it costs AUTHORITY
      // rather than being silently skipped.
      if (file.size > 4 * 1024 * 1024) { unreadable++; return }
      const bytes = await file.arrayBuffer()
      if (kind === 'member') {
        scanText(new TextDecoder().decode(bytes))
        return
      }
      const { layerSig } = await extractLayerSigFromMarker(bytes)
      hit(layerSig)
      // The revision's own children are references too — a sig this
      // location deleted may still be a live child three branches over.
      const layer = await this.getLayerBySig(layerSig).catch(() => null)
      if (!layer) return
      for (const slot of CHILD_SLOTS) {
        const value = (layer as Record<string, unknown>)[slot]
        if (!Array.isArray(value)) continue
        for (const child of value) hit(String(child))
      }
    }

    /** One sig-named directory, classified ENTRY BY ENTRY. `depth` bounds the
     *  recursion at the level the molecule shape uses; a deeper nest costs
     *  authority rather than being walked forever. */
    const walk = async (
      dir: FileSystemDirectoryHandle,
      depth: number,
      creditsNames = true,
    ): Promise<void> => {
      for await (const [name, handle] of (dir as any).entries()) {
        if (remaining.size === 0) return
        await yieldIfDue()
        const entryKind = classifyDirectoryEntry(name, handle?.kind === 'directory')
        try {
          if (entryKind === 'marker' && handle.kind === 'file') {
            await readFile(handle as FileSystemFileHandle, 'marker')
          } else if (entryKind === 'member' && handle.kind === 'file') {
            // The NAME first: under the molecule model a member IS an atom's
            // address, and an EMPTY member file names content by nothing else.
            //
            // EXCEPT IN A WIPE-SAFE POOL, where the member is named by the
            // SOURCE SIGNATURE IT DERIVES FROM — that is the whole of a derived
            // cache's invalidation rule — so crediting the name would keep a
            // layer alive purely because an accelerator had been minted for it,
            // and wiping the pool would change what the collector keeps.
            // `poolCreditsMemberNames` is the one place that rule lives.
            //
            // AND THE BYTES ARE NOT SCANNED EITHER. A derived record's bytes
            // name the layer signatures it was derived from (a children
            // manifest, a search record, a genome doc that enumerates every
            // sig in the hive). Scanning them pinned every layer an
            // accelerator had ever been minted for, so the pool changed what
            // the collector kept — the one thing a wipe-safe pool is defined
            // by never doing. A record nobody may depend on cannot be a
            // reference; it is skipped whole.
            if (!creditsNames) continue
            hit(name.toLowerCase())
            await readFile(handle as FileSystemFileHandle, 'member')
          } else if (handle.kind === 'directory') {
            if (depth <= 0) { unreadable++; continue }
            await walk(handle as FileSystemDirectoryHandle, depth - 1, creditsNames)
          }
          // A `foreign` FILE is credited nothing and costs nothing: it is not
          // a shape this hive writes, and a name that is neither a marker nor
          // a signature cannot be a content address.
        } catch {
          // Cannot prove anything from it — and that is exactly why the
          // answer stops being safe to delete on.
          unreadable++
        }
      }
    }

    let bags: Map<string, FileSystemDirectoryHandle>
    try { bags = await this.enumerateBags() } catch { return { found, authoritative: false } }
    for (const [lineageSig, dirHandle] of bags) {
      if (remaining.size === 0) break
      if (lineageSig === locationSig) continue
      // A DERIVED CACHE MAY NEVER CHANGE WHAT THE COLLECTOR KEEPS. Its members
      // are named by the signatures being decided about, so their NAMES are
      // not references. Undeclared is not wipe-safe: the default credits.
      const facts = await poolKindOfAddress(lineageSig).catch(() => undefined)
      try { await walk(dirHandle as FileSystemDirectoryHandle, 2, poolCreditsMemberNames(facts)) }
      catch { unreadable++ }
    }
    return { found, authoritative: unreadable === 0 }
  }

  /**
   * Hard-delete content bytes at the flat root: `<root>/<sig>`.
   *
   * FILES ONLY. A sig-named DIRECTORY at the root is a lineage sigbag or a
   * pool of meaning (the root is an untagged union of the three), and this
   * must never touch one — `removeLineageBag` is the deliberate door for a
   * bag, and a pool is never this method's business. Returns how many were
   * actually removed; an already-absent sig is not an error (a purge is
   * idempotent, and two revisions of one tile can name the same sig).
   */
  public readonly removeContentSigs = async (sigs: readonly string[]): Promise<number> => {
    let root: FileSystemDirectoryHandle
    try { root = this.hiveRoot } catch { return 0 }
    if (!root) return 0
    let removed = 0
    for (const raw of sigs) {
      const sig = String(raw ?? '').trim().toLowerCase()
      if (!HistoryService.#SIG_RE.test(sig)) continue
      try {
        // Probe as a FILE first. getFileHandle throws TypeMismatchError on a
        // directory, which is the guard: a bag or pool can never be reached
        // through this path even if its address landed in the list.
        await root.getFileHandle(sig, { create: false })
      } catch { continue }
      try {
        // `destroy`: the one removal a store that never deletes must honour
        // (native-filesystem.ts). OPFS ignores it and deletes as always.
        await root.removeEntry(sig, PRUNE_DESTROY)
        removed++
        this.#preloaderCache.delete(sig)
        this.#parsedLayerCache.delete(sig)
      } catch { /* raced with another writer — nothing left to do */ }
    }
    return removed
  }

  /**
   * Hard-delete a lineage sigbag — the deleted tile's own history, markers
   * and all.
   *
   * REFUSES A POOL ADDRESS, for the same reason `#quarantineNonLayerFiles`
   * does: a bare-word pool meaning hashes to the same address as a root tile
   * of that name, and a recursive remove there would take the participant's
   * whole clipboard/registry/computation pool with it. When in doubt, do
   * nothing and say so.
   *
   * AND REFUSES ANY SHARED DIRECTORY, registry or no registry. The pool check
   * below can only recognise meanings some module registered; the address that
   * actually matters under the molecule model is one no registry can ever
   * enumerate — `sign('people')` is an ordinary tile's bag AND the shared
   * molecule holding other participants' head buckets, minted by anyone who
   * types the word. So the structural guard runs too: THE ENTRY DECIDES. A
   * directory is removable only when every entry in it is a marker, i.e. only
   * when its whole content is the history this caller asked to delete.
   * See `hypercomb-core/src/core/directory-safety.ts`.
   */
  public readonly removeLineageBag = async (lineageSig: string): Promise<boolean> => {
    const sig = String(lineageSig ?? '').trim().toLowerCase()
    if (!HistoryService.#SIG_RE.test(sig)) return false
    if (await isPoolAddress(sig)) {
      const meaning = await poolMeaningOf(sig)
      console.warn(
        `[prune] refusing to remove bag ${sig.slice(0, 8)}… — it is the ` +
        `sign('${meaning}') pool sharing an address with this location.`,
      )
      return false
    }
    let root: FileSystemDirectoryHandle
    try { root = this.hiveRoot } catch { return false }
    if (!root) return false
    let bag: FileSystemDirectoryHandle
    try {
      bag = await root.getDirectoryHandle(sig, { create: false })
    } catch { return false }
    const veto = await hardDeleteVetoFor(bag as unknown as Parameters<typeof hardDeleteVetoFor>[0])
    if (veto) {
      console.warn(
        `[prune] refusing to remove bag ${sig.slice(0, 8)}… — it ${veto}. ` +
        'A directory is removable only when every entry in it is a marker.',
      )
      return false
    }
    try {
      await root.removeEntry(sig, PRUNE_DESTROY_BAG)
    } catch { return false }
    this.#layerListCache.delete(sig)
    this.#latestSigByLineage.delete(sig)
    return true
  }

  /**
   * Stamp a supporting-data sig onto an existing marker.
   *
   * A marker is the revision; a purge destroys bytes that past revisions
   * still name, so the transaction is not finished until history carries the
   * account of what happened. That account is a receipt resource, and this
   * attaches it — as a field on the marker's `history:marker-meta` record,
   * exactly as a ★ mark is. The marker file is never rewritten.
   */
  public readonly stampMarkerSig = async (
    locationSig: string,
    filename: string,
    field: string,
    sig: string,
  ): Promise<boolean> => {
    if (!HistoryService.#MARKER_RE.test(filename)) return false
    if (!HistoryService.#SIG_RE.test(sig)) return false
    const key = String(field ?? '').trim()
    // `layer` is the pointer itself; the address fields are the record's own.
    if (!key || key === 'layer' || key === 'location' || key === 'marker' || key === 'at') return false
    const m = await this.readMarker(locationSig, filename)
    if (!m) return false
    const written = await writeMarkerMetaRecord(
      this.#metaStore(), { layer: m.layerSig, location: locationSig, marker: filename }, { [key]: sig.toLowerCase() },
    )
    return written !== null
  }

  /**
   * Scan every bag for marked markers — the "marked places" list. Returns
   * one entry per marked marker with its location bag, filename, optional
   * label, and timestamp. Used by the viewer's marked-places view to jump
   * back to any point the user flagged, anywhere in the tree.
   */
  public readonly listMarkedPoints = async (): Promise<Array<{
    locationSig: string
    filename: string
    label: string | null
    path: string[] | null
    at: number
  }>> => {
    const out: Array<{ locationSig: string; filename: string; label: string | null; path: string[] | null; at: number }> = []
    // Current: the records. Keyed by layer sig, each remembers the bag and
    // marker it was made at, which is what a surface needs to jump there.
    const seen = new Set<string>()
    for (const record of await listMarkerMetaRecords(this.#metaStore())) {
      if (record.marked !== true) continue
      seen.add(`${record.location}/${record.marker}`)
      out.push({
        locationSig: record.location,
        filename: record.marker,
        label: typeof record.label === 'string' ? record.label : null,
        path: Array.isArray(record.path) ? record.path.map(s => String(s)) : null,
        at: Number(record.at) || 0,
      })
    }
    // Legacy: marks written into the marker itself before the pool existed.
    const bags = await this.enumerateBags()
    for (const [lineageSig, dirHandle] of bags) {
      const bag = dirHandle as FileSystemDirectoryHandle
      for await (const [name, handle] of (bag as any).entries()) {
        if (handle.kind !== 'file') continue
        if (!HistoryService.#MARKER_RE.test(name)) continue
        try {
          const file = await (handle as FileSystemFileHandle).getFile()
          const text = await file.text()
          if (!text.includes('"marked"')) continue
          const parsed = JSON.parse(text)
          if (parsed?.marked !== true) continue
          if (seen.has(`${lineageSig}/${name}`)) continue   // the record spoke
          out.push({
            locationSig: lineageSig,
            filename: name,
            label: typeof parsed.label === 'string' ? parsed.label : null,
            path: Array.isArray(parsed.path) ? parsed.path.map((s: unknown) => String(s)) : null,
            at: file.lastModified,
          })
        } catch { /* skip unreadable */ }
      }
    }
    out.sort((a, b) => b.at - a.at)
    return out
  }

}

// history/history.boot.drone.ts — the boot lane: the runtime and the shell read these before any other bee loads registers this (atomic-modules-plan.md): a dependency registers nothing.
