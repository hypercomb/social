// revolucionstyle.com/journal/clips/clip-store.ts
//
// WHERE A CLIP IS KEPT, AND HOW IT IS READ BACK (D-55).
//
// A clip is three things held by signature: its media, a video's still (or a
// picture's small copy), and the record that names both (clip-record.ts).
// `keepClip` keeps all three and answers the record's signature, which is
// what an entry names. `readClip` reads a record back, `clipMedia` the media
// it names. A picture (D-63) is kept exactly as a video is: it says no length,
// and its still is its small copy.
//
// ── NOTHING LEAVES BEFORE PUBLISHING ────────────────────────────────────────
//
// A take is kept the moment recording stops, so an accidental one, and one
// replaced by "Record it again", are kept too. None of them may reach a host
// on that account. So every write here is made with `{ emit: false }`: the
// store keeps the bytes and announces nothing, and the one thing that sends
// what the store announces (sharing/host-sync.service.ts, behind the
// participant's backup) never hears of them. Only a publish sends a clip
// (journal/offer/journal-offer.ts): its record and still with the entry, its
// media after them (a picture's media with the entry, as pictures go).
//
// What was kept in this visit is also held in the page's memory, and read
// from there: the store reads nothing back for a take that was just made.
//
// A READ MUST NOT SEND IT EITHER. The store's own read hands what it reads to
// the participant's backup, a memory hit included (hypercomb-runtime
// store.ts `getResourceLocal`): showing a kept clip after a reload would send
// its record and still, and a press on Play the video itself, with nothing
// published. So a clip's parts are read WHERE THE STORE KEEPS THEM, each a
// file at its root under its own signature, and that read is told to nobody
// (`heldQuietly`). The journal's offer reads a clip's parts the same way
// (journal/offer/journal-offer.ts): working out an entry's row, which the
// stamp does whenever its card is turned up, sends nothing of a clip.
//
// ── A VISITOR'S CLIP STAYS ON THEIR DEVICE ──────────────────────────────────
//
// On a visitor's desk the store is the page's memory. The clip is written to
// the browser's own database as well (visitor-clips.ts), BEFORE its name is
// answered: no entry ever names a clip that is not held. It is read back from
// there when the page's memory no longer has it. It is never sent.
//
// ── SOMEBODY ELSE'S CLIP ────────────────────────────────────────────────────
//
// A clip this device does not hold is fetched only when asked for (a press),
// whole, from the hosts handed in, each asked directly at `/<signature>`: the
// shared content broker gives a host three seconds, and a video is not three
// seconds. The media is believed only when it is exactly as long as its
// record says and hashes to the name the record gives it, and it is then a
// Blob of the record's type, since no host says what the bytes are. What was
// fetched stays in the page's memory for the visit and is never written to
// the store: it is not ours.
//
// It registers nothing and nothing here runs at load.

import { SignatureService, isSignature } from '@hypercomb/core'
import { readBodyCapped } from '../../../pools/bounded-body.js'
import { fetchWithDeadline } from '../../../sharing/bounded-fetch.js'
import { originOf } from '../../../sharing/zone-door.js'
import { journalVisitorsDesk } from '../door/door-reads.js'
import LIMITS from './clips.json'
import { CLIP_RECORD_LIMITS, isClipType, makeClipRecord, parseClipRecord, type ClipRecord } from './clip-record.js'
import { visitorClips, type VisitorClip } from './visitor-clips.js'

/** Today's limits, which are data (clips.json), never more than the format admits. */
export const CLIP_LIMITS = Object.freeze({
  /** The largest clip a hive keeps: one that can be published. The most the mesh and a visitor's host carry. */
  publishedBytes: Math.min(LIMITS.published.bytes, CLIP_RECORD_LIMITS.bytes),
  /** The largest clip a visitor keeps on their own device, where it never travels. */
  deviceBytes: Math.min(LIMITS.device.bytes, CLIP_RECORD_LIMITS.bytes),
  /** How long a video is recorded for, in seconds. */
  videoSeconds: LIMITS.video.seconds,
  /** How long a voice note is recorded for, in seconds. */
  voiceSeconds: LIMITS.voice.seconds,
})

const STORE_KEY = '@hypercomb.social/Store'
/** What a host gets to send a clip: 15 seconds, and a second for every 100 KB of it. */
const FETCH_BASE_MS = 15_000
const FETCH_PER_100KB_MS = 1_000
/** A video's still, and a picture's small copy, is a picture: no larger than a picture is kept. */
const STILL_MAX_BYTES = 8 * 1_048_576

/** A store as far as reading what it holds without telling anyone. */
export interface QuietStore {
  /** Where the store keeps what it holds: one file to a signature (the hive's content root). */
  readonly hypercombRoot?: { getFileHandle(name: string, options?: { create?: boolean }): Promise<{ getFile(): Promise<Blob> }> } | null
  /** Bytes held on this device, exactly as named. Never a host. The hive's own hands them to the participant's backup. */
  getResourceLocal?(sig: string): Promise<Blob | null | undefined>
  getResourceResolvedLocal?(sig: string): Promise<Blob | null | undefined>
  getResource?(sig: string): Promise<Blob | null | undefined>
}

/** The store, as far as a clip asks of it. */
export interface ClipStore extends QuietStore {
  putResource(blob: Blob, options?: { emit?: boolean }): Promise<string>
}

/** What a clip is kept and read with. The hive's own stands in for any part left out. */
export interface ClipStoreDeps {
  readonly store?: ClipStore | null
  /** Is this a visitor's desk, where the store is the page's memory. */
  readonly visitor?: () => boolean
  /** The visitor's own database of clips. */
  readonly device?: Pick<typeof visitorClips, 'hold' | 'read'>
}

/** What is said of a clip to keep it: what the media is, how long it runs, and a video's still or a picture's small copy. */
export interface ClipToKeep {
  /** `video/mp4`, `audio/mp4`, `audio/mpeg`, `image/webp` … */
  readonly type: string
  /** Whole seconds, at least 1: a video's or a voice note's. A picture says none. */
  readonly seconds?: number
  /**
   * A video's picture, or a picture's small copy: the picture itself, kept
   * here as the media is (and announced to nothing), or the signature of one
   * the store already holds.
   */
  readonly still?: Blob | string
}

/** Why a clip was not kept. */
export type ClipUnkept =
  /** Nothing was recorded: the media is empty. */
  | 'empty'
  /** Larger than is kept here (`CLIP_LIMITS`). */
  | 'large'
  /** Not something a record can say: the type, the length (a picture given one, anything else given none) or the still. */
  | 'record'
  /** There is no room left on this device. */
  | 'room'
  /** The store is not there, or did not keep it under its own name. */
  | 'store'

export type ClipKept =
  | {
    readonly ok: true
    /** The record's signature: what an entry names. */
    readonly sig: string
    readonly record: ClipRecord
    /** Where it lasts: in the participant's hive, on a visitor's device, or only for this visit (the browser keeps no database). */
    readonly stays: 'hive' | 'device' | 'visit'
  }
  | { readonly ok: false; readonly why: ClipUnkept }

/** Why a clip's media could not be had. */
export type ClipUnread =
  /** No host asked holds it: it was never sent with the entry. Asking again changes nothing. */
  | 'absent'
  /** A host could not be reached, or did not send it in time. */
  | 'unreached'
  /** A host sent something else under its name: the wrong length, or bytes that do not hash to it. */
  | 'wrong'
  /** Whoever asked stopped asking. */
  | 'stopped'

export type ClipMediaRead =
  | { readonly ok: true; readonly blob: Blob }
  | { readonly ok: false; readonly why: ClipUnread }

export interface ClipReadOptions {
  /** The hosts to ask when this device does not hold it, each asked directly. Left out: the site this page was served by, on a visitor's desk; none anywhere else. */
  readonly hosts?: readonly string[]
  /** Stop asking: a press somewhere else, a page left. */
  readonly signal?: AbortSignal
  readonly deps?: ClipStoreDeps
}

// ── small things ────────────────────────────────────────────────────────────

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

const storeOf = (deps: ClipStoreDeps): ClipStore | null => {
  const store = deps.store === undefined ? live<ClipStore>(STORE_KEY) : deps.store
  return store && typeof store.putResource === 'function' ? store : null
}
const visitorOf = (deps: ClipStoreDeps): boolean => (deps.visitor ?? journalVisitorsDesk)()
const deviceOf = (deps: ClipStoreDeps): Pick<typeof visitorClips, 'hold' | 'read'> => deps.device ?? visitorClips

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const sign = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))
const bytesOf = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer())
const blobOf = (bytes: Uint8Array, type: string): Blob => new Blob([exact(bytes)], { type })

const fullDevice = (error: unknown): boolean => {
  const name = (error as { name?: string } | null)?.name
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED'
}

/** What this visit kept or fetched, by signature: a record's bytes, media, a still. Read before the store is. */
const records = new Map<string, ClipRecord>()
const blobs = new Map<string, Blob>()

/** The file the store keeps under a signature, at its root; null where it keeps none, undefined where the store has no root to ask. */
async function rootFile(store: QuietStore, sig: string): Promise<Blob | null | undefined> {
  const root = store.hypercombRoot
  if (!root || typeof root.getFileHandle !== 'function') return undefined
  try {
    const file = await (await root.getFileHandle(sig, { create: false })).getFile()
    // An empty file under a name is a write cut short, never what the name says.
    return file.size > 0 ? file : null
  } catch { return null }
}

/**
 * How many bytes this device holds under a signature, asked where the store
 * keeps them: nothing is read and nobody is told. Null where it holds none.
 * Never a host. Never throws.
 */
export async function heldQuietlySize(store: QuietStore | null | undefined, sig: string): Promise<number | null> {
  if (!store || !isSignature(sig)) return null
  const file = await rootFile(store, sig)
  if (file !== undefined) return file ? file.size : null
  return (await heldQuietly(store, sig))?.size ?? null
}

/**
 * The bytes this device holds under a signature, read where the store keeps
 * them and told to nobody: the store's own read hands what it reads to the
 * participant's backup, and a clip must not leave by being looked at. A store
 * with no root to read (a spec's, a harness's) has only its own read. Null
 * where it holds none. Never a host. Never throws.
 */
export async function heldQuietly(store: QuietStore | null | undefined, sig: string): Promise<Blob | null> {
  if (!store || !isSignature(sig)) return null
  try {
    const file = await rootFile(store, sig)
    // Copied out of the file: a Blob that still points into it goes stale when the store writes there again.
    if (file !== undefined) return file ? new Blob([await file.arrayBuffer()], { type: file.type }) : null
    const own = store.getResourceLocal ?? store.getResourceResolvedLocal ?? store.getResource
    return await own?.call(store, sig) ?? null
  } catch { return null }
}

/** Bytes this device holds under a signature. Never a host, and told to nobody. */
const heldLocal = (deps: ClipStoreDeps, sig: string): Promise<Blob | null> => heldQuietly(storeOf(deps), sig)

/** The hosts to ask: those handed in; else, on a visitor's desk, the site this page was served by. */
const hostsOf = (options: ClipReadOptions): string[] => {
  if (options.hosts) return [...new Set(options.hosts.map(host => String(host ?? '').trim()).filter(Boolean))]
  if (!visitorOf(options.deps ?? {})) return []
  try { return location.host ? [location.host] : [] } catch { return [] }
}

type Fetched = { readonly bytes: Uint8Array } | { readonly why: ClipUnread }

/**
 * Bytes named `sig`, exactly `size` long when a size is given (no longer than
 * `limit` otherwise), from the first of `hosts` that serves them: `/<sig>`,
 * then the older `/content/<sig>`. Believed only when they hash to the name.
 */
async function fromHosts(sig: string, hosts: readonly string[], limit: number, size: number | null, signal?: AbortSignal): Promise<Fetched> {
  let why: ClipUnread = 'absent'
  const timeoutMs = FETCH_BASE_MS + Math.ceil(limit / 102_400) * FETCH_PER_100KB_MS
  for (const host of hosts) {
    const origin = originOf(host)
    if (!origin) continue
    for (const path of [`/${sig}`, `/content/${sig}`]) {
      if (signal?.aborted) return { why: 'stopped' }
      try {
        const response = await fetchWithDeadline(`${origin}${path}`, { credentials: 'omit' }, { timeoutMs, ...(signal ? { signal } : {}) })
        // A page where bytes should be is a site's answer for every address: it does not hold the file.
        if (!response.ok || (response.headers?.get?.('content-type') ?? '').toLowerCase().includes('text/html')) {
          await response.body?.cancel().catch(() => undefined)
          if (response.status >= 500 || response.status === 429) why = 'unreached'
          continue
        }
        const bytes = await readBodyCapped(response, limit)
        if (bytes && (size === null || bytes.byteLength === size) && await sign(bytes) === sig) return { bytes }
        if (why === 'absent') why = 'wrong'
      } catch {
        if (signal?.aborted) return { why: 'stopped' }
        why = 'unreached'
      }
    }
  }
  return { why }
}

// ── keeping ─────────────────────────────────────────────────────────────────

/**
 * Keep a clip: its media, a video's still (a picture's small copy) and the
 * record that names them, each announced to nothing (`{ emit: false }`), the parts before the record.
 * On a visitor's desk the clip is written to their device as well, before
 * this answers. Says why when it was not kept. Never throws.
 */
export async function holdClip(clip: ClipToKeep, media: Blob, deps: ClipStoreDeps = {}): Promise<ClipKept> {
  try {
    const store = storeOf(deps)
    if (!store) return { ok: false, why: 'store' }
    const visitor = visitorOf(deps)
    if (!(media instanceof Blob) || media.size < 1) return { ok: false, why: 'empty' }
    if (media.size > (visitor ? CLIP_LIMITS.deviceBytes : CLIP_LIMITS.publishedBytes)) return { ok: false, why: 'large' }
    if (!isClipType(clip?.type)) return { ok: false, why: 'record' }

    // The media as a Blob of the type its record says: the same bytes, never a copy of them.
    const typed = media.type === clip.type ? media : new Blob([media], { type: clip.type })
    const mediaBytes = await bytesOf(media)
    const mediaSig = await sign(mediaBytes)
    const picture = clip.still instanceof Blob ? clip.still : null
    let stillSig: string | undefined
    let stillBytes: Uint8Array | undefined
    if (picture) {
      if (picture.size < 1 || picture.size > STILL_MAX_BYTES) return { ok: false, why: 'record' }
      stillBytes = await bytesOf(picture)
      stillSig = await sign(stillBytes)
    } else if (clip.still !== undefined) {
      if (!isSignature(clip.still)) return { ok: false, why: 'record' }
      stillSig = clip.still
    }

    const made = await makeClipRecord({
      type: clip.type,
      // Said only when given: a picture has no length, and the record refuses one that claims any.
      ...(clip.seconds !== undefined ? { seconds: clip.seconds } : {}),
      bytes: mediaBytes.byteLength, media: mediaSig,
      ...(stillSig !== undefined ? { still: stillSig } : {}),
    })
    if (!made.ok) return { ok: false, why: 'record' }

    // The parts before the record that names them, and nothing announced: only a publish sends a clip.
    const put = async (blob: Blob, sig: string): Promise<boolean> => await store.putResource(blob, { emit: false }) === sig
    if (!(await put(typed, mediaSig))) return { ok: false, why: 'store' }
    if (picture && stillSig && !(await put(picture, stillSig))) return { ok: false, why: 'store' }
    if (!(await put(blobOf(made.bytes, 'application/json'), made.sig))) return { ok: false, why: 'store' }

    let stays: 'hive' | 'device' | 'visit' = 'hive'
    if (visitor) {
      // A still named by signature is read from where it was kept, so the row is whole.
      const still = stillBytes ?? (stillSig ? await heldLocal(deps, stillSig).then(blob => blob ? bytesOf(blob) : undefined) : undefined)
      const row: VisitorClip = { sig: made.sig, record: made.bytes, media: mediaBytes, ...(still ? { still } : {}) }
      stays = await deviceOf(deps).hold(row) ? 'device' : 'visit'
    }

    records.set(made.sig, made.record)
    blobs.set(mediaSig, typed)
    if (picture && stillSig) blobs.set(stillSig, picture)
    return { ok: true, sig: made.sig, record: made.record, stays }
  } catch (error) {
    return { ok: false, why: fullDevice(error) ? 'room' : 'store' }
  }
}

/**
 * Keep a clip and answer the name an entry holds it by: its record's
 * signature. Null where it was not kept (`holdClip` says why). Never throws.
 */
export async function keepClip(clip: ClipToKeep, media: Blob, deps: ClipStoreDeps = {}): Promise<string | null> {
  const kept = await holdClip(clip, media, deps)
  return kept.ok ? kept.sig : null
}

// ── reading ─────────────────────────────────────────────────────────────────

/**
 * A clip's record, by the name an entry holds: from this visit's memory, this
 * device's store, a visitor's own database, then the hosts, in that order.
 * Believed only when its bytes hash to the name and read as a record. Null
 * where it could not be had. Never throws.
 */
export async function readClip(sig: string, hosts?: readonly string[], deps: ClipStoreDeps = {}): Promise<ClipRecord | null> {
  try {
    if (!isSignature(sig)) return null
    const had = records.get(sig)
    if (had) return had
    const read = async (bytes: Uint8Array | null | undefined): Promise<ClipRecord | null> => {
      if (!bytes || bytes.byteLength > CLIP_RECORD_LIMITS.recordBytes) return null
      const parsed = await parseClipRecord(bytes, sig)
      if (!parsed.ok) return null
      records.set(sig, parsed.record)
      return parsed.record
    }
    const local = await heldLocal(deps, sig)
    const here = local && local.size <= CLIP_RECORD_LIMITS.recordBytes ? await read(await bytesOf(local)) : null
    if (here) return here
    if (visitorOf(deps)) {
      const row = await deviceOf(deps).read(sig)
      const mine = row ? await read(row.record) : null
      if (mine) return mine
    }
    const fetched = await fromHosts(sig, hostsOf({ ...(hosts ? { hosts } : {}), deps }), CLIP_RECORD_LIMITS.recordBytes, null)
    return 'bytes' in fetched ? await read(fetched.bytes) : null
  } catch { return null }
}

/**
 * A blob this device holds under `sig`: this visit's memory, the store, then
 * the visitor's own row for the clip `of`. With a `size`, only bytes exactly
 * that long. With a `type`, a Blob of that type (the store forgets it).
 */
async function heldBlob(
  sig: string, of: string, part: (clip: VisitorClip) => Uint8Array | undefined,
  want: { readonly type: string | null; readonly size: number | null }, deps: ClipStoreDeps,
): Promise<Blob | null> {
  const had = blobs.get(sig)
  if (had) return had
  const typed = (blob: Blob): Blob => want.type === null || blob.type === want.type ? blob : new Blob([blob], { type: want.type })
  const local = await heldLocal(deps, sig)
  // Shorter or longer than its record says is not the media: a write cut short is never played as if whole.
  if (local && (want.size === null || local.size === want.size)) {
    // Kept for the visit: the next look reads nothing again.
    const blob = typed(local)
    blobs.set(sig, blob)
    return blob
  }
  if (!visitorOf(deps)) return null
  const row = await deviceOf(deps).read(of)
  const bytes = row ? part(row) : undefined
  if (!bytes?.byteLength || (want.size !== null && bytes.byteLength !== want.size)) return null
  const blob = blobOf(bytes, want.type ?? '')
  blobs.set(sig, blob)
  return blob
}

/**
 * A clip's media, whole, as a Blob of the record's type; or why not. Held
 * here, it is read from here. Otherwise it is fetched from the hosts, each
 * asked directly, and believed only when it is exactly as long as the record
 * says and hashes to the name the record gives it. Never throws.
 */
export async function clipMediaRead(record: ClipRecord, options: ClipReadOptions = {}): Promise<ClipMediaRead> {
  try {
    if (!record || !isSignature(record.media) || !isClipType(record.type)) return { ok: false, why: 'wrong' }
    const deps = options.deps ?? {}
    if (options.signal?.aborted) return { ok: false, why: 'stopped' }
    const held = await heldBlob(record.media, record.sig, row => row.media, { type: record.type, size: record.bytes }, deps)
    if (held) return { ok: true, blob: held }
    const fetched = await fromHosts(record.media, hostsOf(options), record.bytes, record.bytes, options.signal)
    if (!('bytes' in fetched)) return { ok: false, why: fetched.why }
    const blob = blobOf(fetched.bytes, record.type)
    blobs.set(record.media, blob)
    return { ok: true, blob }
  } catch { return { ok: false, why: 'unreached' } }
}

/** A clip's media as a Blob of the record's type, or null where it could not be had (`clipMediaRead` says why). Never throws. */
export async function clipMedia(record: ClipRecord, options: ClipReadOptions = {}): Promise<Blob | null> {
  const read = await clipMediaRead(record, options)
  return read.ok ? read.blob : null
}

/** A video's still or a picture's small copy, as a picture; null for a clip with none, or where it could not be had. Never throws. */
export async function clipStill(record: ClipRecord, options: ClipReadOptions = {}): Promise<Blob | null> {
  try {
    const still = record?.still
    if (!still || !isSignature(still)) return null
    const deps = options.deps ?? {}
    const held = await heldBlob(still, record.sig, row => row.still, { type: null, size: null }, deps)
    if (held) return held
    const fetched = await fromHosts(still, hostsOf(options), STILL_MAX_BYTES, null, options.signal)
    if (!('bytes' in fetched)) return null
    const blob = blobOf(fetched.bytes, '')
    blobs.set(still, blob)
    return blob
  } catch { return null }
}

/**
 * Let this visit's memory go of a clip: its record, its media and its still.
 * For a clip taken off once its undo has passed. What the store holds stays.
 */
export function forgetClip(sig: string): void {
  const record = records.get(sig)
  records.delete(sig)
  if (!record) return
  blobs.delete(record.media)
  if (record.still) blobs.delete(record.still)
}
