// revolucionstyle.com/journal/entry/entry-name.ts
//
// WHAT A NEW SMOKE'S TILE IS CALLED (W1-28; owner decision D-4 in
// documentation/cigar-journal-master-plan.md).
//
// A tile's name is its address: the molecule `sign(name)` (documentation/
// hypergraph-molecule-lineage.md). Every word is a cross-host search address,
// so two people who smoked the same cigar on the same day must not mint the
// same molecule, or their entries would gather in one pool. An entry's name
// is therefore three parts, and is never changed once given:
//
//   <cigar>-<date>-<suffix>        padron-1964-anniversary-2026-12-09-3f9a1c
//
//   cigar   the cigar's slug: its brand, line and vitola as the cigar's record
//           folds them (cigar/cigar-record.ts), cut to fit. Left out when no
//           cigar is chosen yet: `2026-12-09-3f9a1c`.
//   date    the writer's own calendar day, YYYY-MM-DD.
//   suffix  the first six hex of the entry's FIRST signature (its first
//           document, which carries 16 random bytes of salt, so nobody else's
//           can share it), or of the writer's key when there is no document
//           yet. A signature is preferred: a key is the same for every entry
//           its writer makes, and it says who wrote the entry to anyone who
//           reads the name.
//
// The human title (`Padrón 1964 Anniversary, 9 Dec 2026`) is not the name. It
// is the tile's `title` decoration, in the writer's language
// (entry-create.ts), so the name never has to be a sentence.
//
// REFUSED NAMES. A name is refused, never mended, when it is
//   · a reserved pool word (`isReservedPoolWord`): the molecule would be a
//     system pool's own address;
//   · a trait word: a child named for a trait fills that trait
//     (decor/kit/decor.ts `decorWords`), so an entry so named would stand in
//     for the journal's cigar or its scroll;
//   · not its own spelling: what the hive would fold it to must be exactly it,
//     at most 64 long, letters and digits of any script joined by single
//     hyphens.
// The date makes the first two all but impossible; they are asked anyway, at
// the naming gesture, where the create path asks them (commands/create-cells.ts).
//
// Pure: no DOM, no IoC, no clock of its own. It exports and never registers.
// It says nothing to the participant: a refusal is a code from the list below.

import { CANON_ALPHABET, isReservedPoolWord, moleculeKey } from '@hypercomb/core'
import type { CigarRecordDocument } from '../../cigar/cigar-record.js'

export const ENTRY_NAME_LIMITS = Object.freeze({
  /** A tile name, in UTF-16 units: what the hive keeps of one (hypercomb-core cell.ts `normalizeCell`). */
  name: 64,
  /** The suffix: hex digits of a signature or a key. */
  suffix: 6,
  /** The date: YYYY-MM-DD. */
  date: 10,
  /** The cigar's slug: what the date, the suffix and their two hyphens leave. */
  slug: 64 - 10 - 6 - 2,
  /** The latest `when`: the last second of the year 9999 (journal-document.ts `JOURNAL_LIMITS.when`). */
  when: 253_402_300_799,
})

const L = ENTRY_NAME_LIMITS

/**
 * Every code a name is refused with. Data, not only a type: whoever puts a
 * refusal into words walks this list, so no code goes unsaid.
 */
export const ENTRY_NAME_REFUSALS = Object.freeze(['when', 'suffix', 'reserved', 'trait', 'spelling'] as const)
export type EntryNameRefusal = (typeof ENTRY_NAME_REFUSALS)[number]

export type EntryNamed =
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly refusal: EntryNameRefusal }

/** What a name is made of. */
export interface EntryNameParts {
  /** The cigar, as its record folds it. Absent while none is chosen. */
  readonly cigar?: Pick<CigarRecordDocument, 'brand' | 'line' | 'vitola'> | null
  /** The smoke's time, whole seconds since 1970 (journal-document.ts `when`). */
  readonly when: number
  /** The entry's first signature: its first document's. Preferred to `key`. */
  readonly sig?: string | null
  /** The writer's public key, 64 hex: the suffix when there is no signature. */
  readonly key?: string | null
}

const HEX64 = /^[0-9a-f]{64}$/i

/** A word as the hive folds a tile name, folded again until it holds still. */
const settled = (text: string): string => {
  let before = text
  let after = moleculeKey(before)
  for (let pass = 0; pass < 4 && after !== before; pass++) {
    before = after
    after = moleculeKey(before)
  }
  return after === moleculeKey(after) && CANON_ALPHABET.test(after) ? after : ''
}

/** Is this name its own spelling: what the hive folds it to, no longer than a name may be, with no hyphen doubled or at an edge? */
export const isEntryNameSpelled = (name: unknown): name is string =>
  typeof name === 'string'
  && name.length > 0
  && name.length <= L.name
  && moleculeKey(name) === name
  && CANON_ALPHABET.test(name)
  && !/--|^-|-$/.test(name)

/**
 * The cigar's slug: its brand, line and vitola, folded as a tile name folds,
 * cut at a word where it can be to `ENTRY_NAME_LIMITS.slug`. Empty for no
 * cigar, or for one with nothing that folds to a letter or a digit.
 */
export function cigarSlug(cigar?: EntryNameParts['cigar']): string {
  if (!cigar) return ''
  const words = [cigar.brand, cigar.line, cigar.vitola]
    .map(word => (typeof word === 'string' ? settled(word) : ''))
    .filter(Boolean)
  let slug = ''
  for (const word of words) {
    const next = slug ? `${slug}-${word}` : word
    if (next.length <= L.slug) { slug = next; continue }
    if (slug) break
    // One word longer than the slug alone: its first letters, by code point.
    for (const letter of Array.from(word)) {
      if (slug.length + letter.length > L.slug) break
      slug += letter
    }
    break
  }
  return slug.replace(/-+$/, '')
}

const pad = (value: number, width = 2): string => String(value).padStart(width, '0')

/** The writer's calendar day of a time in whole seconds, as YYYY-MM-DD; empty for a time the format does not hold. */
export function entryDate(when: number): string {
  if (!Number.isSafeInteger(when) || when < 0 || when > L.when) return ''
  const day = new Date(when * 1000)
  if (Number.isNaN(day.getTime())) return ''
  return `${pad(day.getFullYear(), 4)}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
}

/** The suffix a signature or a key gives: its first six hex, lowercase; empty for anything that is not 64 hex. */
export const entrySuffix = (source: unknown): string =>
  typeof source === 'string' && HEX64.test(source) ? source.slice(0, L.suffix).toLowerCase() : ''

/**
 * Why a name may not be an entry's, or null when it may. `traits` are the
 * words the journal asks for (the decoration registry's words); each is
 * compared as the hive folds a name.
 */
export function entryNameRefusal(name: string, traits: readonly string[] = []): EntryNameRefusal | null {
  if (!isEntryNameSpelled(name)) return 'spelling'
  if (isReservedPoolWord(name)) return 'reserved'
  const key = moleculeKey(name)
  if (traits.some(trait => typeof trait === 'string' && moleculeKey(trait) === key)) return 'trait'
  return null
}

/**
 * The name of a new entry's tile: the cigar's slug, the writer's day and a
 * suffix from the entry's first signature (else the writer's key), joined by
 * hyphens. Refused, never mended, for a time the format does not hold, for a
 * signature that is not one (or, with none, a key that is not one), and for a
 * name `entryNameRefusal` refuses.
 */
export function entryName(parts: EntryNameParts, traits: readonly string[] = []): EntryNamed {
  const date = entryDate(parts.when)
  if (!date) return { ok: false, refusal: 'when' }
  // A signature handed in is the source, and one that is not a signature is
  // refused rather than passed over for the key: the key would say who wrote it.
  const suffix = parts.sig != null ? entrySuffix(parts.sig) : entrySuffix(parts.key)
  if (!suffix) return { ok: false, refusal: 'suffix' }
  const name = [cigarSlug(parts.cigar), date, suffix].filter(Boolean).join('-')
  const refusal = entryNameRefusal(name, traits)
  return refusal ? { ok: false, refusal } : { ok: true, name }
}
