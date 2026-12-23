// revolucionstyle.com/cigar/catalog-sources.ts
//
// WHERE A CIGAR IN THE CATALOG CAME FROM (W1-14, documentation/cigar-journal-master-plan.md).
//
// The catalog is the cigars a participant can pick from. It holds no cigar of
// its own: every one in it was HEARD from a source, and says which.
//
//   mine    a cigar the participant wrote: named by one of their entries
//           (CT3, its `cigar` signature), kept by the old form
//           (`cigars:catalog`), or written by them just now
//   shared  a row of the `cigars:record` table (CT5) someone offered on a
//           host the participant reads, with the hosts it came from
//
// One cigar is one signature (CT5), so the same cigar heard from both is ONE
// entry in the catalog wearing both labels: what you wrote, and what others
// offered. The labels are the closed list below. There is no "stock", no
// "featured" and no starter list: no brand list ships (D-25), the site's
// starter humidor is marked invented and is never a source (D-31), and a
// hearing under any other label is dropped. So a catalog nobody has written
// into is empty, and one you have written into never is.
//
// A source is HEARD, never fetched here. Whom a hive reads is the caller's
// choice (T5): a shared row arrives already read from the hosts its caller
// chose, and is trusted only when its bytes hash to its name (S3). Every
// record is read by the strict reader of cigar-record.ts; nothing is mended.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers.

import type { Cigar } from '../journal/journal-entry.js'
import { cigarWordsOf } from './cigar.js'
import {
  CIGAR_RECORD_FIELDS,
  makeCigarRecord,
  parseCigarRecord,
  type CigarRecord,
  type CigarWords,
} from './cigar-record.js'
import { foldValue } from './cigar-words.js'

/** Every label a cigar in the catalog can wear, in the order they are shown. Frozen; nothing else is a source. */
export const CATALOG_SOURCES = Object.freeze(['mine', 'shared'] as const)
export type CatalogSource = (typeof CATALOG_SOURCES)[number]

export const isCatalogSource = (value: unknown): value is CatalogSource =>
  typeof value === 'string' && (CATALOG_SOURCES as readonly string[]).includes(value)

/** The i18n key of a source's label (cigar/words/words.json). */
export const catalogSourceKey = (source: CatalogSource): string => `journal.cigar.source.${source}`

/** One cigar heard once, from one source. */
export interface HeardCigar {
  readonly sig: string
  readonly record: CigarRecord
  /** The words as someone wrote them, when the source carried them. A record holds only their fold. */
  readonly written?: CigarWords
  readonly source: CatalogSource
  /** Where a shared record was offered. */
  readonly hosts?: readonly string[]
}

/** One cigar in the catalog: the record, every source it was heard from, and where it was offered. */
export interface CatalogCigar {
  readonly sig: string
  readonly record: CigarRecord
  readonly written?: CigarWords
  /** At least one, in the order of `CATALOG_SOURCES`. */
  readonly sources: readonly CatalogSource[]
  /** Every host a shared hearing named, once each, in code-unit order. Empty for a cigar only you wrote. */
  readonly hosts: readonly string[]
}

/** A row of the `cigars:record` table as a reader of offered pools hands it over (pools/offered-pool.ts `OfferedMemberUnion`). */
export interface SharedCigarRow {
  readonly sig: string
  readonly bytes: Uint8Array
  readonly host?: string
  readonly hosts?: readonly string[]
}

/** The bytes held under a signature, or null. */
export type ReadRecordBytes = (sig: string) => Promise<Uint8Array | null>

const SIG = /^[0-9a-f]{64}$/

// ── hearing ─────────────────────────────────────────────────────────────────

/**
 * The cigars the old form kept, as records: each made from its words
 * (`cigarWordsOf`) the way a phone's inline cigar is (CT5), so it names the
 * signature the same cigar has everywhere. A kept cigar that makes no record
 * (no brand, or a word that is no word) is left out, never bent into one.
 */
export async function cigarsOfKept(cigars: readonly Partial<Cigar>[]): Promise<HeardCigar[]> {
  const heard: HeardCigar[] = []
  for (const cigar of cigars) {
    const written = cigarWordsOf(cigar)
    if (!written) continue
    const made = await makeCigarRecord(written)
    if (made.ok) heard.push({ sig: made.sig, record: made.record, written, source: 'mine' })
  }
  return heard
}

/**
 * The cigars the participant's own entries name (CT3 `cigar`, a record's
 * signature), each read from the bytes held under it and kept only when they
 * are a record and hash to that signature. An entry naming no cigar, a cigar
 * whose bytes are not here, and bytes that are not its record are left out.
 * Once each.
 */
export async function cigarsOfEntries(entries: readonly { readonly cigar?: string }[], read: ReadRecordBytes): Promise<HeardCigar[]> {
  const sigs = [...new Set(entries.map(entry => entry?.cigar).filter((sig): sig is string => typeof sig === 'string' && SIG.test(sig)))]
  const found = await Promise.all(sigs.map(async (sig): Promise<HeardCigar | null> => {
    let bytes: Uint8Array | null
    try { bytes = await read(sig) } catch { return null }
    if (!bytes) return null
    const parsed = await parseCigarRecord(bytes, sig)
    return parsed.ok ? { sig, record: parsed.record, source: 'mine' } : null
  }))
  return found.filter((cigar): cigar is HeardCigar => cigar !== null)
}

/**
 * The rows of the `cigars:record` table someone offered: each read strictly
 * under the signature it was offered by (a salted, misspelled or mismatched
 * row is refused), labelled shared, with every host that offered it in a row
 * that was read (once each, in code-unit order, whatever order the rows came
 * in). Once each.
 */
export async function cigarsOfRows(rows: readonly SharedCigarRow[]): Promise<HeardCigar[]> {
  const heard = new Map<string, { record: CigarRecord; hosts: Set<string> }>()
  for (const row of rows) {
    if (!row || typeof row.sig !== 'string' || !SIG.test(row.sig)) continue
    const parsed = await parseCigarRecord(row.bytes, row.sig)
    if (!parsed.ok) continue
    let held = heard.get(row.sig)
    if (!held) heard.set(row.sig, held = { record: parsed.record, hosts: new Set() })
    for (const host of [row.host, ...(row.hosts ?? [])]) if (typeof host === 'string' && host) held.hosts.add(host)
  }
  return [...heard].map(([sig, { record, hosts }]): HeardCigar =>
    ({ sig, record, source: 'shared', hosts: [...hosts].sort(byUnits) }))
}

// ── the catalog ─────────────────────────────────────────────────────────────

/** A record's words in its one order, joined: what the catalog sorts and searches by. */
const spelledOut = (record: CigarRecord): string =>
  CIGAR_RECORD_FIELDS.map(field => record[field] ?? '').join('-')

/** A code-unit comparison, so the catalog's order is the same in every locale. */
const byUnits = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Written words as one string, field by field in the record's order: what picks between two spellings. */
const writtenKey = (written: CigarWords): string =>
  JSON.stringify(CIGAR_RECORD_FIELDS.map(field => written[field] ?? null))

const sourceRank = (source: CatalogSource): number => CATALOG_SOURCES.indexOf(source)

/**
 * Every hearing as one catalog: one entry per signature, wearing every source
 * it was heard from (in the order of `CATALOG_SOURCES`) and every host that
 * offered it (once each, in code-unit order). The written words are yours
 * before anyone's; between two spellings from the same source, the one that
 * sorts first by code unit, field by field. A hearing under a label that is
 * not a source is dropped. Sorted by the record's words, then its signature.
 * Nothing depends on the order the hearings arrived in, so the same hearings
 * make the same catalog in any order (hosts answer in whatever order they do).
 */
export function mergeCatalog(heard: readonly HeardCigar[]): CatalogCigar[] {
  const merged = new Map<string, { sig: string; record: CigarRecord; written?: CigarWords; writtenBy?: CatalogSource; sources: Set<CatalogSource>; hosts: Set<string> }>()
  for (const cigar of heard) {
    if (!cigar || !isCatalogSource(cigar.source) || !SIG.test(cigar.sig) || cigar.record?.sig !== cigar.sig) continue
    let held = merged.get(cigar.sig)
    if (!held) merged.set(cigar.sig, held = { sig: cigar.sig, record: cigar.record, sources: new Set(), hosts: new Set() })
    held.sources.add(cigar.source)
    if (cigar.written && (!held.written || !held.writtenBy
      || (sourceRank(cigar.source) - sourceRank(held.writtenBy) || byUnits(writtenKey(cigar.written), writtenKey(held.written))) < 0)) {
      held.written = cigar.written
      held.writtenBy = cigar.source
    }
    for (const host of cigar.hosts ?? []) if (typeof host === 'string' && host) held.hosts.add(host)
  }
  return [...merged.values()]
    .map(({ sig, record, written, sources, hosts }): CatalogCigar => Object.freeze({
      sig, record,
      ...(written ? { written } : {}),
      sources: Object.freeze(CATALOG_SOURCES.filter(source => sources.has(source))),
      hosts: Object.freeze([...hosts].sort(byUnits)),
    }))
    .sort((a, b) => byUnits(spelledOut(a.record), spelledOut(b.record)) || byUnits(a.sig, b.sig))
}

/**
 * The cigars a query names: those whose words, folded and in order, hold the
 * query folded (so "Petit Corona" finds "petit-corona", and "Padron 1964"
 * finds a Padron of the line 1964), or whose written words hold it as typed.
 * An empty query names every cigar.
 */
export function matchCatalog(catalog: readonly CatalogCigar[], query: string): CatalogCigar[] {
  const folded = foldValue(query)
  if (!folded) return [...catalog]
  const typed = query.trim().toLowerCase()
  return catalog.filter(cigar =>
    spelledOut(cigar.record).includes(folded)
    || (!!cigar.written && CIGAR_RECORD_FIELDS.map(field => cigar.written?.[field] ?? '').join(' ').toLowerCase().includes(typed)))
}

/** The cigars wearing a source. */
export const catalogFrom = (catalog: readonly CatalogCigar[], source: CatalogSource): CatalogCigar[] =>
  catalog.filter(cigar => cigar.sources.includes(source))
