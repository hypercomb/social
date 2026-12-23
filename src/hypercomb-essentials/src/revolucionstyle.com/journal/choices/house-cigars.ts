// revolucionstyle.com/journal/choices/house-cigars.ts
//
// THE HOUSE'S OWN EXAMPLE CIGARS (W3-R13).
//
// A journal nobody has written a cigar into has nothing to choose among, and
// a first entry could then name no cigar at all (Milestone 2, step 2). So the
// house lays out a few of its own: the cigar on the desk already wears the
// house's two bands (D-7), and these are that cigar in four of its shapes
// and leaves. They are data (house-cigars.json beside this file), never code.
//
// WHAT THEY ARE NOT. They are not stock, not a brand list and not a catalog
// source (D-16, D-25, D-31): no maker but the house is named, nothing is for
// sale, and the catalog (cigar/catalog-sources.ts) still holds only what
// someone wrote or offered. A card dealt from here says it is the house's
// example, in so many words. They are offered only while the catalog holds no
// cigar anyone else wrote or offered (cigar-chooser.ts decides), and never
// where there is no catalog at all: a bare stage is not filled with them.
//
// WHAT CHOOSING ONE DOES. Each is a real cigar record (CT5), made from its
// words the way any written cigar is, so it has the signature the same words
// have everywhere. Chosen, it is kept through the catalog like any cigar (its
// bytes held, the entry naming its signature), and it goes on saying that it
// is the house's example on every card it is dealt on, in this hive and in
// any hive it is offered to: it is known by its signature, and nobody wrote
// it (cigar-offer.ts `cameFrom`).
//
// The records are made once, when first asked for (a signature is a hash,
// and hashing waits). Pure otherwise: no store, no IoC, no registration.

import type { CatalogCigar } from '../../cigar/catalog-sources.js'
import { makeCigarRecord, type CigarRecord, type CigarWords } from '../../cigar/cigar-record.js'
import HOUSE from './house-cigars.json'

/** One of the house's examples: its record, and the words that make it. */
export interface HouseCigar {
  readonly sig: string
  readonly record: CigarRecord
  /** The words it is kept by when chosen: they make exactly this record. */
  readonly words: CigarWords
}

/** The house's examples as their data file writes them. */
export const HOUSE_CIGAR_WORDS: readonly CigarWords[] = Object.freeze(
  (HOUSE.cigars as readonly CigarWords[]).map(words => Object.freeze({ ...words })),
)

let made: Promise<readonly HouseCigar[]> | null = null

/** The house's examples as records, in the file's order, each once. Words
 *  that make no record are left out, never bent into one. */
export function houseCigars(): Promise<readonly HouseCigar[]> {
  return made ??= (async () => {
    const out: HouseCigar[] = []
    for (const words of HOUSE_CIGAR_WORDS) {
      const record = await makeCigarRecord(words)
      if (record.ok && !out.some(one => one.sig === record.sig)) out.push(Object.freeze({ sig: record.sig, record: record.record, words }))
    }
    return Object.freeze(out)
  })()
}

/**
 * A house example as the offer deals it: its record, and only its maker as
 * written, so its vitola and its leaf are said in the page's language. It
 * wears no source: nobody wrote or offered it.
 */
export const houseOffered = (cigar: HouseCigar): CatalogCigar => Object.freeze({
  sig: cigar.sig,
  record: cigar.record,
  written: Object.freeze({ brand: cigar.words.brand }),
  sources: Object.freeze([]),
  hosts: Object.freeze([]),
})
