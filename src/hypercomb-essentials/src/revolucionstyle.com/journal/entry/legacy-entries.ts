// revolucionstyle.com/journal/entry/legacy-entries.ts
//
// THE OLD JOURNAL'S RECORDS, READ ONLY WHEN ASKED (W1-03; D-35).
//
// Before the journal kept one smoke as one signed document on its own tile,
// the dark form (journal.service.ts) saved each entry as a JSON resource and
// listed their signatures, newest last, in one document in the participant's
// `journal:entries` pool (preferences/participant-document.ts); before that,
// in the `hc:journal-index` localStorage key.
//
// Those records are the participant's, and they are never brought into the
// journal on their own (D-35): they are read when the participant presses to
// look at them, and only then. This file is that reader. It opens the pool
// without creating it (reading never mints), reads each record, and answers
// what it says. It writes nothing, anywhere, ever: no record is rewritten,
// moved, re-indexed or deleted, and nothing here becomes an entry.
//
// Lenient where journal-document.ts is strict, because these bytes are the
// participant's own, written by an older build of this code: a field of the
// wrong type is left out of the reading, a mark of 0 (the old "not rated") is
// no mark. A record that is not an old entry at all (not JSON, not an object,
// no cigar, no time) is listed as unread, not guessed at. Bytes that do not
// hash to the signature they were listed under are unread too (S3).
//
// Pure: everything is handed in (`LegacyEntriesSource`). No DOM, no IoC, no
// localStorage: a caller that wants the retired key's list reads it and hands
// it in as `fallbackIndex`.

import { SignatureService, isSignature } from '@hypercomb/core'

/** The old list's pool. Seeded in core (pool-registry.ts, pool-kinds.ts) as a document pool; never `journal:entry`. */
export const LEGACY_ENTRIES_MEANING = 'journal:entries'
/** The localStorage key the list lived in before the pool. Named for a caller to read; never written. */
export const LEGACY_INDEX_STORAGE_KEY = 'hc:journal-index'

export const LEGACY_LIMITS = Object.freeze({
  /** Records listed: more are not read. */
  records: 10_000,
  /** One record, in bytes. */
  recordBytes: 256 * 1024,
  /** One field's text, in UTF-16 units. */
  text: 20_000,
  /** Items in one list (flavours, pairings, photos). */
  items: 256,
})

// ── what it is handed ───────────────────────────────────────────────────────

/** The Store, as far as reading asks of it: open a pool without making it, read its document, read a resource. */
export interface LegacyEntriesSource {
  openPool(meaning: string): Promise<FileSystemDirectoryHandle | null | undefined>
  getPoolDoc(pool: FileSystemDirectoryHandle, subKey?: string): Promise<ArrayBuffer | null | undefined>
  getResource(sig: string): Promise<Blob | null | undefined>
}

// ── what it answers ─────────────────────────────────────────────────────────

export interface LegacyCigar {
  readonly brand: string
  readonly line: string
  readonly name: string
  readonly vitola: string
  readonly wrapper: string
  readonly origin: string
  readonly strength: string
}

export interface LegacyPairing {
  readonly type: string
  readonly name: string
}

/** One old entry, as it reads. Text as it was typed; nothing translated or mapped. */
export interface LegacyEntry {
  readonly cigar: LegacyCigar
  /** When it was smoked, in milliseconds since 1970, as the old form kept it. */
  readonly smokedAt: number
  readonly minutes?: number
  /** Flavours chosen, in the order chosen. */
  readonly flavours: readonly string[]
  /** Marks set, by the old form's words (draw, burn, construction, flavor, overall). A mark not set is absent. */
  readonly ratings: Readonly<Record<string, number>>
  readonly notes: string
  readonly pairings: readonly LegacyPairing[]
  readonly occasion?: string
  /** Pictures, by signature. */
  readonly photos: readonly string[]
}

export interface LegacyEntryRead {
  /** The record's signature: what the old list named. */
  readonly sig: string
  readonly entry: LegacyEntry
}

export interface LegacyEntriesRead {
  /** Newest smoke first; the same time keeps the list's newer record first. */
  readonly entries: readonly LegacyEntryRead[]
  /** Listed records that could not be read: not held, not an old entry, or not the bytes they were listed under. */
  readonly unread: readonly string[]
}

export interface LegacyEntriesOptions {
  /** What the retired `hc:journal-index` key held, parsed, if the caller read it. Read when the pool holds no list. */
  readonly fallbackIndex?: unknown
}

// ── reading the list ────────────────────────────────────────────────────────

const decoder = new TextDecoder('utf-8')

/** The old list as it reads: signatures only, each once, in the order listed (newest last). Empty for anything else. */
export function legacyIndexOf(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (out.length >= LEGACY_LIMITS.records) break
    if (!isSignature(item) || seen.has(item)) continue
    seen.add(item)
    out.push(item)
  }
  return out
}

const parseJson = (bytes: ArrayBuffer | Uint8Array): unknown => {
  try { return JSON.parse(decoder.decode(bytes)) } catch { return null }
}

/**
 * The list of old records: the pool's document when it holds one, otherwise
 * `fallbackIndex`. Opening a pool that is not there answers nothing; it is
 * never made. Never throws.
 */
export async function readLegacyIndex(source: LegacyEntriesSource, options: LegacyEntriesOptions = {}): Promise<string[]> {
  try {
    const pool = await source.openPool(LEGACY_ENTRIES_MEANING)
    const bytes = pool ? await source.getPoolDoc(pool) : null
    if (bytes && bytes.byteLength > 0) {
      const raw = parseJson(bytes)
      // A list the pool holds is the list, even an empty one.
      if (Array.isArray(raw)) return legacyIndexOf(raw)
    }
  } catch { /* an unreadable pool: the fallback stands */ }
  return legacyIndexOf(options.fallbackIndex)
}

// ── reading one record ──────────────────────────────────────────────────────

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value.slice(0, LEGACY_LIMITS.text) : ''

const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, LEGACY_LIMITS.items).map(text) : []

/** The cigar as the old form kept it; null when there is none. */
function cigarOf(value: unknown): LegacyCigar | null {
  if (!isPlainObject(value)) return null
  return Object.freeze({
    brand: text(value['brand']),
    line: text(value['line']),
    name: text(value['name']),
    vitola: text(value['vitola']),
    wrapper: text(value['wrapper']),
    origin: text(value['origin']),
    strength: text(value['strength']),
  })
}

/** Marks by word: a number above 0 and at most 5. The old form's 0 was "not rated". */
function ratingsOf(value: unknown): Readonly<Record<string, number>> {
  const out: Record<string, number> = {}
  if (!isPlainObject(value)) return Object.freeze(out)
  for (const word of Object.keys(value).sort()) {
    const mark = value[word]
    if (typeof mark === 'number' && Number.isFinite(mark) && mark > 0 && mark <= 5) out[word] = mark
  }
  return Object.freeze(out)
}

function pairingsOf(value: unknown): readonly LegacyPairing[] {
  if (!Array.isArray(value)) return Object.freeze([])
  const out: LegacyPairing[] = []
  for (const item of value) {
    if (out.length >= LEGACY_LIMITS.items) break
    if (!isPlainObject(item)) continue
    const pairing = { type: text(item['type']), name: text(item['name']) }
    if (pairing.type || pairing.name) out.push(Object.freeze(pairing))
  }
  return Object.freeze(out)
}

/**
 * One old record as it reads, or null when it is not an old entry: an
 * object with a cigar and a time. Everything else in it is read as far as it
 * is the type the old form wrote, and left out where it is not.
 */
export function legacyEntryOf(raw: unknown): LegacyEntry | null {
  if (!isPlainObject(raw)) return null
  const cigar = cigarOf(raw['cigar'])
  const smokedAt = raw['smokedAt']
  if (!cigar || typeof smokedAt !== 'number' || !Number.isFinite(smokedAt) || smokedAt < 0) return null
  const minutes = raw['durationMinutes']
  const flavours = isPlainObject(raw['flavors']) ? texts(raw['flavors']['selected']) : []
  const occasion = text(raw['occasion'])
  const photos = Array.isArray(raw['photoSigs'])
    ? [...new Set(raw['photoSigs'].filter(isSignature))].slice(0, LEGACY_LIMITS.items)
    : []
  return Object.freeze({
    cigar,
    smokedAt,
    ...(typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0 ? { minutes } : {}),
    flavours: Object.freeze(flavours),
    ratings: ratingsOf(raw['ratings']),
    notes: text(raw['notes']),
    pairings: pairingsOf(raw['pairings']),
    ...(occasion.trim() ? { occasion } : {}),
    photos: Object.freeze(photos),
  })
}

/** A Blob's bytes, from a realm whose Blob may know only one of the two readers. */
async function bytesOf(blob: Blob): Promise<Uint8Array> {
  const reader = blob as { arrayBuffer?: () => Promise<ArrayBuffer>; text?: () => Promise<string> }
  if (typeof reader.arrayBuffer === 'function') return new Uint8Array(await reader.arrayBuffer.call(blob))
  if (typeof reader.text === 'function') return new TextEncoder().encode(await reader.text.call(blob))
  throw new Error('a resource that cannot be read')
}

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

async function readRecord(source: LegacyEntriesSource, sig: string): Promise<LegacyEntry | null> {
  try {
    const blob = await source.getResource(sig)
    if (!blob) return null
    const bytes = await bytesOf(blob)
    if (bytes.byteLength > LEGACY_LIMITS.recordBytes) return null
    if (await SignatureService.sign(exact(bytes)) !== sig) return null
    return legacyEntryOf(parseJson(bytes))
  } catch {
    return null
  }
}

/**
 * Every old record the participant's list names, as it reads, newest smoke
 * first. Asked for only when the participant presses to see them (D-35).
 * Writes nothing. Never throws.
 */
export async function readLegacyEntries(source: LegacyEntriesSource, options: LegacyEntriesOptions = {}): Promise<LegacyEntriesRead> {
  const index = await readLegacyIndex(source, options)
  const read = await Promise.all(index.map(async (sig, at) => ({ sig, at, entry: await readRecord(source, sig) })))
  const entries = read
    .filter((record): record is { sig: string; at: number; entry: LegacyEntry } => record.entry !== null)
    .sort((a, b) => b.entry.smokedAt - a.entry.smokedAt || b.at - a.at)
    .map(({ sig, entry }) => Object.freeze({ sig, entry }))
  const unread = read.filter(record => record.entry === null).map(record => record.sig)
  return Object.freeze({ entries: Object.freeze(entries), unread: Object.freeze(unread) })
}
