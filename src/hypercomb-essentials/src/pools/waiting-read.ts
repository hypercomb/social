// pools/waiting-read.ts
//
// The waiting list a publisher's index names, read as anyone reads it: the
// desk, the pool's public record, and where the pool stands. The visitor who
// sends and the owner who decides both begin here (pools/waiting-seal.ts says
// what the shapes are).

import { fetchHiveIndex, type HiveManifest } from '../sharing/hive-pointer.js'
import {
  ENTRY_LIMITS, entryIndexKeys, entryPoolAddress, entryPoolName, parseEntryRecord, readEntryAtom,
  type EntryOpeningRecord, type EntryPoolPath,
} from './open-entries.js'
import { WAITING_DESK_BYTES, parseWaitingDesk, type WaitingDesk, type WaitingKind } from './waiting-seal.js'

export interface WaitingFound {
  readonly desk: WaitingDesk
  readonly record: EntryOpeningRecord
  /** Where the pool is read and posted, at the page asked. */
  readonly path: EntryPoolPath
  /** The name the owner's index opens it under. */
  readonly pool: string
  /** The nonce it was found by: the desk's own, or the one the link or the owner's key gave. */
  readonly nonce: string
  /** Whether the owner lets whoever holds the link use the host's AI. */
  readonly ai: boolean
}

/** `manifest` null: the index could not be read. `found` null: it names no desk, or none that reads. `shut`: it names one whose code this reader does not have. */
export interface WaitingDeskRead { readonly shut?: true; readonly manifest: Pick<HiveManifest, 'roots' | 'doors' | 'addresses' | 'createdAt'> | null; readonly found: WaitingFound | null }

/**
 * `root`: the key of the publisher's index that names the desk. `page`: the
 * origin the atoms and the pool are asked at; the record's own page where
 * left out. `nonceOf`: the code of a list only a link opens, '' where the
 * reader has none.
 */
export async function readWaitingDesk(kind: WaitingKind, root: string, host: string, by: string, page?: string, nonceOf?: (desk: WaitingDesk) => Promise<string> | string): Promise<WaitingDeskRead> {
  const read = await fetchHiveIndex(host, by, undefined, { fresh: true })
  if (!read.ok) return { manifest: read.reason === 'http' && read.status === 404 ? { roots: {}, createdAt: 0 } : null, found: null }
  const { manifest } = read
  const sig = manifest.roots[root]
  const from = page ?? host
  const desk = sig ? await parseWaitingDesk(kind, await readEntryAtom(from, sig, WAITING_DESK_BYTES), sig) : null
  const nonce = desk ? desk.nonce || await nonceOf?.(desk) || '' : ''
  if (desk && !nonce) return { manifest, found: null, shut: true }
  const bytes = desk && await readEntryAtom(from, desk.record, ENTRY_LIMITS.recordBytes)
  const opening = desk && bytes ? await parseEntryRecord(bytes, desk.record) : null
  if (!desk || !opening?.ok) return { manifest, found: null }
  const { record } = opening
  const at = page ?? record.page
  if (record.by !== by || record.meaning !== kind.meaning || !at) return { manifest, found: null }
  const address = await entryPoolAddress(desk.record, nonce)
  const pool = await entryPoolName(address, by, record.until)
  return {
    manifest,
    found: { desk, record, path: { page: at, address, by, until: record.until }, pool, nonce, ai: Object.hasOwn(manifest.roots, entryIndexKeys(pool).ai) },
  }
}
