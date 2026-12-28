// revolucionstyle.com/journal/clips/clip-record.ts
//
// A CLIP IS ITS OWN SIGNED RECORD (D-55; the design's section 1).
//
// A video, a voice note or a picture of a smoke is media: bytes held by their
// signature. What an entry names is not the media but this record, one JSON
// document with one signature (I1):
//
//   { "journal-clip": 1, type, seconds?, bytes, media, still? }
//
//   type     what the media is, as a browser plays or shows it: `video/mp4`,
//            `audio/mp4`, `audio/mpeg`, `image/webp` ... The store keeps
//            bytes and forgets what they were, so the record says it. No list
//            of codecs: any `video/...`, `audio/...` or `image/...` is a
//            clip, and a device that cannot play one says so when it is
//            pressed.
//   seconds  how long it runs, whole seconds. A video and a voice note say
//            it; a picture has no length and never says it.
//   bytes    how large the media is. A reader checks what it fetched against
//            it before it believes it (clip-store.ts `clipMedia`).
//   media    the media, by signature
//   still    a video's: one picture of it, by signature, shown until it is
//            pressed. A picture's: its small copy, shown where the picture
//            itself would be too much to fetch. Never the media itself, and
//            never on a voice note.
//
// A PICTURE'S RECORD (D-63) is the same record with an `image/...` type: no
// `seconds` (one that says a length is refused, never mended), and its
// `still` is its small copy. A video's and a voice note's records are spelled
// exactly as they were before pictures: their signatures do not move.
//
// The entry names the record under a place in the smoke (journal/entry/
// journal-document.ts `clips`). The record is small and travels with the
// entry as a picture's name does; the media is fetched only when someone
// presses it.
//
// ── THE FORMAT'S LIMIT IS NOT TODAY'S LIMIT ─────────────────────────────────
//
// The record admits media up to 100 MiB: the most a common edge lets through
// to a host at all (sharing/host-sync.service.ts `EDGE_BODY_MAX_BYTES`). What
// is KEPT today is smaller, and is data (clips.json): 8 MiB for a clip that
// will be published, the most the mesh and a visitor's host carry. A limit
// written into a signed format is a limit every reader already shipped holds
// to for good, so the format states only the one no host can exceed, and the
// day's limit can move without a single clip being refused by an older build.
//
// ── STRICT ──────────────────────────────────────────────────────────────────
//
// As journal-cover.ts: a record may arrive from a stranger's host. The reader
// refuses what the format does not say, with a code, and never mends; the
// bytes must be spelled exactly as `clipRecordBytes` spells them, keys in the
// one order above. A refusal here is a code for the caller: what a person is
// told when a clip cannot be kept or played is the clip sheet's to say.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers.

import { isSignature } from '@hypercomb/core'
import { openJournalJson } from '../entry/journal-document.js'

/** The self-declaring key of a clip record; its value is the format version. */
export const CLIP_RECORD_KEY = 'journal-clip'

export const CLIP_RECORD_LIMITS = Object.freeze({
  /** A clip record, in bytes: two signatures, a type and at most two numbers. */
  recordBytes: 1024,
  /** How long a video or a voice note may run, in seconds: ten minutes. */
  seconds: 600,
  /** The largest media the format admits, in bytes: 100 MiB. What is kept today is less (clips.json). */
  bytes: 100 * 1_048_576,
})

const L = CLIP_RECORD_LIMITS

/** What the media is, as a browser plays or shows it: `video/…`, `audio/…` or `image/…`, lowercase, no parameters. */
const TYPE = /^(video|audio|image)\/[a-z0-9.+-]{1,40}$/

// ── types ───────────────────────────────────────────────────────────────────

/** The record as it is kept. `clipRecordBytes` writes it; `parseClipRecord` reads it back. */
export interface ClipRecordDocument {
  /** What the media is: `video/mp4`, `audio/mp4`, `audio/mpeg`, `image/webp` … */
  readonly type: string
  /** How long a video or a voice note runs, whole seconds, at least 1. A picture has none. */
  readonly seconds?: number
  /** How large the media is, in bytes. */
  readonly bytes: number
  /** The media, by signature. */
  readonly media: string
  /** A video's picture, or a picture's small copy, by signature. */
  readonly still?: string
}

export interface ClipRecord extends ClipRecordDocument {
  /** sha256 of the canonical bytes: what an entry names. */
  readonly sig: string
}

/** Every code a clip record is refused with. Data: whoever needs to say one walks it. */
export const CLIP_REFUSAL_CODES = Object.freeze([
  'notBytes', 'tooLarge', 'notUtf8', 'notJson', 'notObject', 'sigMismatch',
  'version', 'unknownField', 'type', 'seconds', 'bytes', 'notSignature', 'still', 'spelling', 'unread',
] as const)

export type ClipRefusalCode = (typeof CLIP_REFUSAL_CODES)[number]

export interface ClipRefusal {
  readonly code: ClipRefusalCode
  /** What the refusal is about: a field name, a limit. Never prose. */
  readonly params: Readonly<Record<string, string | number>>
}

export type ParsedClipRecord =
  | { readonly ok: true; readonly record: ClipRecord; readonly sig: string }
  | { readonly ok: false; readonly refusal: ClipRefusal }

/** A clip record made: what was read back, its signature, and the bytes that hash to it. */
export type MadeClipRecord =
  | { readonly ok: true; readonly record: ClipRecord; readonly sig: string; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: ClipRefusal }

// ── the rules ───────────────────────────────────────────────────────────────

const utf8 = new TextEncoder()
const RECORD_KEYS: ReadonlySet<string> = new Set([CLIP_RECORD_KEY, 'type', 'seconds', 'bytes', 'media', 'still'])

const refusal = (code: ClipRefusalCode, params: Readonly<Record<string, string | number>> = {}): ClipRefusal =>
  Object.freeze({ code, params: Object.freeze({ ...params }) })

const short = (value: string, max = 40): string => (value.length > max ? `${value.slice(0, max)}…` : value)
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.byteLength === b.byteLength && a.every((byte, at) => byte === b[at])

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

const whole = (value: unknown, least: number, most: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= least && value <= most

/** Is this what a clip's media may be called: `video/…`, `audio/…` or `image/…`, lowercase, nothing after it. */
export const isClipType = (value: unknown): value is string => typeof value === 'string' && TYPE.test(value)

/** Is the clip a video (it may carry a still), going by its type. */
export const isVideoClip = (record: Pick<ClipRecordDocument, 'type'>): boolean => String(record?.type ?? '').startsWith('video/')

/** Is the clip a picture (no length; its still is its small copy), going by its type. */
export const isPictureClip = (record: Pick<ClipRecordDocument, 'type'>): boolean => String(record?.type ?? '').startsWith('image/')

/** The record an object says, or why it says none. */
function readRecord(doc: Record<string, unknown>): ClipRecordDocument | ClipRefusal {
  // Said first: bytes that do not declare themselves a clip are not one, whatever else they hold.
  if (doc[CLIP_RECORD_KEY] !== 1) return refusal('version', { key: CLIP_RECORD_KEY })
  for (const name of Object.keys(doc)) if (!RECORD_KEYS.has(name)) return refusal('unknownField', { key: short(name) })
  const type = doc['type']
  if (!isClipType(type)) return refusal('type', { field: 'type' })
  const picture = type.startsWith('image/')
  const seconds = doc['seconds']
  // A picture has no length: one that says any is refused, never mended. A video and a voice note must say theirs.
  if (picture ? seconds !== undefined : !whole(seconds, 1, L.seconds)) return refusal('seconds', { field: 'seconds', max: L.seconds })
  const bytes = doc['bytes']
  if (!whole(bytes, 1, L.bytes)) return refusal('bytes', { field: 'bytes', max: L.bytes })
  const media = doc['media']
  if (!isSignature(media)) return refusal('notSignature', { field: 'media' })
  const still = doc['still']
  if (still !== undefined) {
    if (!isSignature(still)) return refusal('notSignature', { field: 'still' })
    // A picture OF a video, or a picture's small copy: sound has nothing to show, and the media is never its own picture.
    if (!(picture || type.startsWith('video/')) || still === media) return refusal('still', { field: 'still' })
  }
  return Object.freeze({
    type,
    ...(typeof seconds === 'number' ? { seconds } : {}),
    bytes,
    media,
    ...(still !== undefined ? { still } : {}),
  })
}

const refused = (read: ClipRecordDocument | ClipRefusal): read is ClipRefusal => 'code' in read

/** A journal artifact's door (journal-document.ts `openJournalJson`), its refusal said as a clip's. */
const opened = async (bytes: Uint8Array, expectedSig?: string): Promise<
  { ok: true; doc: Record<string, unknown>; sig: string } | { ok: false; refusal: ClipRefusal }
> => {
  const open = await openJournalJson(bytes, L.recordBytes, expectedSig)
  if (open.ok) return open
  const code = (CLIP_REFUSAL_CODES as readonly string[]).includes(open.refusal.code) ? open.refusal.code as ClipRefusalCode : 'unread'
  return { ok: false, refusal: refusal(code, open.refusal.params) }
}

// ── writing ─────────────────────────────────────────────────────────────────

/**
 * The canonical bytes of a clip record: its fields in the one order, no
 * whitespace, the length left out when there is none (a picture) and the
 * still left out when there is none. The same media said the same way is one
 * record (I1). It checks nothing; `parseClipRecord` does.
 */
export function clipRecordBytes(doc: ClipRecordDocument): Uint8Array {
  return utf8.encode(JSON.stringify({
    [CLIP_RECORD_KEY]: 1,
    type: doc.type,
    ...(doc.seconds !== undefined ? { seconds: doc.seconds } : {}),
    bytes: doc.bytes,
    media: doc.media,
    ...(doc.still !== undefined ? { still: doc.still } : {}),
  }))
}

/**
 * Make a clip record: checked as a reader would check it, then spelled.
 * Answers the record, its signature and the bytes that hash to it. A type
 * that is no media type, a length or size out of range, a reference that is
 * not a signature, a length on a picture, a still on a voice note or a field
 * the format does not say is refused with its code, never mended. A `ClipRecord` that was read may be
 * handed back; its `sig` is not content. Never throws.
 */
export async function makeClipRecord(doc: ClipRecordDocument): Promise<MadeClipRecord> {
  try {
    if (!isPlainObject(doc)) return { ok: false, refusal: refusal('notObject') }
    const content: Record<string, unknown> = { [CLIP_RECORD_KEY]: 1, ...doc }
    delete content['sig']
    const read = readRecord(content)
    if (refused(read)) return { ok: false, refusal: read }
    const bytes = clipRecordBytes(read)
    // The reader's own door: the size, and the hash the record is named by.
    const open = await opened(bytes)
    if (!open.ok) return open
    return { ok: true, record: Object.freeze({ ...read, sig: open.sig }), sig: open.sig, bytes }
  } catch { return { ok: false, refusal: refusal('unread') } }
}

// ── reading ─────────────────────────────────────────────────────────────────

/**
 * Read a clip record from its bytes. Strict: at most 1,024 bytes, the
 * self-declaring key and the fields above and nothing else, spelled exactly
 * as `clipRecordBytes` spells it. Pass the signature the bytes were held
 * under and a mismatch is refused too (S3). Never throws.
 */
export async function parseClipRecord(bytes: Uint8Array, expectedSig?: string): Promise<ParsedClipRecord> {
  try {
    const open = await opened(bytes, expectedSig)
    if (!open.ok) return open
    const read = readRecord(open.doc)
    if (refused(read)) return { ok: false, refusal: read }
    if (!sameBytes(clipRecordBytes(read), bytes)) return { ok: false, refusal: refusal('spelling') }
    return { ok: true, record: Object.freeze({ ...read, sig: open.sig }), sig: open.sig }
  } catch { return { ok: false, refusal: refusal('unread') } }
}

/** Every signature a clip record names: its media, and a video's still or a picture's small copy. */
export function clipSignatures(record: ClipRecordDocument): string[] {
  return [record.media, ...(record.still !== undefined ? [record.still] : [])].filter(isSignature)
}
