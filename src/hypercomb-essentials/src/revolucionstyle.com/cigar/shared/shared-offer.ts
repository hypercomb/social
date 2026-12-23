// revolucionstyle.com/cigar/shared/shared-offer.ts
//
// THE CIGARS YOU OFFER TO THE SHARED CATALOG (W2-23; CT5; T9 in
// documentation/pools-as-relational-database.md).
//
// The shared catalog is the table `cigars:record`: one row per cigar, the row
// being the cigar's record itself (cigar-record.ts), the same table on every
// host. A participant leaves rows in it the way every feature leaves rows in
// a pool: by a pool CONTRIBUTION that Publish asks (pools/pool-contributions.ts),
// the convention the journal's own entries already use
// (journal/offer/journal-offer.ts `journalEntryContribution`).
//
// WHICH CIGARS. The cigar each lit journal entry names, and nothing else. A
// lit route whose tile offers a journal row (journal-offer.ts
// `journalRowOfTile`) is an entry; its document names its cigar by signature,
// and the cigar is offered when this device holds the record's bytes and they
// are the record they claim to be. So a cigar is offered only because the
// participant lit an entry about it and pressed Publish: the same act, and the
// same moment, that offers the entry (D-19). A cigar kept in the catalog but
// written in no lit entry is not offered.
//
// The row needs nothing beside itself: a record is complete alone (A1), so the
// closure is empty, and every member is the record's own bytes, which the
// entry's contribution already holds and sends for its own closure.
//
// A TILE THAT COULD NOT BE READ IS NOT A TILE WITH NOTHING TO OFFER. When a
// lit entry's layer is known but not readable yet, `membersOf` throws, and
// Publish leaves the table as it is published.
//
// It registers nothing: cigar-shared.drone.ts hands the contribution in.

import type { PoolContribution } from '../../../pools/pool-contributions.js'
import { mapBounded } from '../../../sharing/bounded-fetch.js'
import { JOURNAL_LIMITS, parseJournalDocument } from '../../journal/entry/journal-document.js'
import { journalRowOfTile, type JournalOfferDeps, type OfferStore } from '../../journal/offer/journal-offer.js'
import { journalWord } from '../../journal/words/journal-words.js'
import { CIGAR_RECORD_LIMITS, CIGAR_RECORD_MEANING, parseCigarRecord } from '../cigar-record.js'

/** Lit tiles read at once. */
const ROUTES_AT_ONCE = 8
const STORE_KEY = '@hypercomb.social/Store'

/** The cigar a lit tile offers, or why none. `unread`: the tile itself could not be read. */
export type CigarOfTile =
  | { readonly ok: true; readonly sig: string }
  | { readonly ok: false; readonly unread?: true }

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

/** The bytes held here under a signature, never read whole when larger than `limit`. Never a host. */
const localBytes = async (deps: JournalOfferDeps, sig: string, limit: number): Promise<Uint8Array | null> => {
  const store = deps.store ?? live<OfferStore>(STORE_KEY)
  try {
    const blob = store?.getResourceResolvedLocal
      ? await store.getResourceResolvedLocal(sig)
      : await (store?.getResourceLocal ? store.getResourceLocal(sig) : store?.getResource?.(sig))
    if (!blob || blob.size > limit) return null
    return new Uint8Array(await blob.arrayBuffer())
  } catch { return null }
}

/**
 * The cigar the tile at `route` offers in `cigars:record`: the record its
 * journal entry names, when this device holds the record and it reads as
 * one. Worked out and written nowhere. Never throws.
 */
export async function cigarOfTile(route: readonly string[], deps: JournalOfferDeps = {}): Promise<CigarOfTile> {
  const row = await journalRowOfTile(route, deps)
  if (!row.ok) return row.unread ? { ok: false, unread: true } : { ok: false }
  try {
    const docBytes = await localBytes(deps, row.row.journal, JOURNAL_LIMITS.documentBytes)
    const doc = docBytes ? await parseJournalDocument(docBytes, row.row.journal) : null
    const cigar = doc?.ok ? doc.journal.cigar : undefined
    if (!cigar) return { ok: false }
    const bytes = await localBytes(deps, cigar, CIGAR_RECORD_LIMITS.bytes)
    const record = bytes ? await parseCigarRecord(bytes, cigar) : null
    return record?.ok ? { ok: true, sig: record.sig } : { ok: false }
  } catch { return { ok: false } }
}

/** The count's words, read when the bar draws them, so they are in the language spoken then. */
const COUNT_LABEL: PoolContribution['label'] = Object.freeze({
  key: 'journal.cigar.shared.count',
  get one(): string { return journalWord('journal.cigar.shared.count.one') },
  get other(): string { return journalWord('journal.cigar.shared.count.other') },
})

/**
 * What lit journal entries leave in `cigars:record` when the participant
 * publishes: the cigar each names, once each. Asking only works the members
 * out, so a preview writes nothing. When a lit tile could not be read the
 * members are not answered (it throws).
 */
export function sharedCigarContribution(deps: JournalOfferDeps = {}): PoolContribution {
  return {
    meaning: CIGAR_RECORD_MEANING,
    label: COUNT_LABEL,
    membersOf: async routes => {
      const found = await mapBounded(routes, ROUTES_AT_ONCE, route => cigarOfTile(route, deps))
      if (found.some(cigar => !cigar || (!cigar.ok && cigar.unread))) throw new Error('a lit tile could not be read')
      return [...new Set(found.filter((cigar): cigar is { ok: true; sig: string } => !!cigar?.ok).map(cigar => cigar.sig))]
    },
    // A record is complete alone: nothing else is needed beside it.
    closureOf: async () => [],
  }
}
