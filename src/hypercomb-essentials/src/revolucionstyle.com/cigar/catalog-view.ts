// revolucionstyle.com/cigar/catalog-view.ts
//
// THE CATALOG, AS FAR AS ANYTHING THAT CHOOSES A CIGAR ASKS OF IT (W3-R13).
//
// ONE SHIM. Whatever offers cigars to choose among (the humidor, the band
// book, the humidor's seal, the flat page, a page that comes later) reads
// the hive's catalog through this file and no other. It holds no cigar of
// its own: what is in the catalog is the catalog's
// (cigar-catalog.service.ts, registered by its bee under the key below), the
// union of the cigars the participant wrote and the cigars others offered,
// each wearing its sources. It is asked by key, at the moment of use, so a
// catalog that arrives late is still found; nothing here reaches a store's
// pools, and nothing here registers.
//
// It takes the place of three copies of itself: the humidor's
// (decor/artifacts/humidor/humidor-catalog.ts), the band book's
// (decor/artifacts/brand/brand-catalog.ts) and the flat page's own
// (journal/flat/flat-journal-mount.ts, removed with this file).
//
//   cigarCatalog      the hive's catalog, or null where none is registered
//                     (a bare stage, a still, a harness): nothing is ever
//                     made up to fill it
//   catalogHeld       what it holds this moment, without reading anything
//   catalogNow        the same, read first where it reads; never rejects
//   wantSharedCigars  say a chooser is opening, so the cigars others offered
//                     on the hosts the participant reads are gathered into
//                     the catalog (cigar/shared/cigar-shared.drone.ts hears
//                     `cigars:shared-wanted`; it asks only the sources that
//                     are on). Never waited for: what is gathered is in the
//                     catalog the next time it is read, and the catalog says
//                     `change` when it lands
//   keepCigar         keep a cigar the participant chose or wrote: the
//                     catalog's own `keep` (its record made, its bytes held
//                     under its signature, the cigar theirs from now on);
//                     where no catalog can keep, the record is made here and
//                     its bytes handed to `hold`, so an entry naming it can
//                     still be read back
//   recordWords       words that make exactly the record a cigar is, so its
//                     bytes are never held under another signature
//   hearOwnCigars     hand the catalog the cigars the participant's own
//                     entries name, so the cigars they wrote before are
//                     theirs to choose again after the catalog was made
//                     anew (it keeps what is theirs in memory only, and is
//                     rebuilt from the entries: cigar-catalog.service.ts
//                     `hearEntries`)
//   unfoldedWord      a record's folded word as words. The one place it is
//                     written: the offer (journal/choices/cigar-offer.ts)
//                     says it from here

import { EffectBus } from '@hypercomb/core'
import type { CatalogCigar } from './catalog-sources.js'
import { cigarRecordRefusal, makeCigarRecord, type CigarWords, type MadeCigarRecord } from './cigar-record.js'

/** The key the catalog's bee registers it under (cigar-catalog.drone.ts). */
export const CIGAR_CATALOG_KEY = '@revolucionstyle.com/CigarCatalogService'

/** The effect the shared catalog's bee gathers on (cigar/shared/
 *  cigar-shared.drone.ts `CIGARS_SHARED_WANTED`). Said by its name here, so
 *  asking never loads the bee. */
export const CIGARS_WANTED = 'cigars:shared-wanted'

/** How long one asking stands before a chooser opening asks the hosts again. */
export const CIGARS_WANTED_EVERY_MS = 60_000

/** The catalog, as far as a chooser asks of it. Only `cigars` is required:
 *  a stand-in that cannot read, keep or say it changed is still a catalog. */
export interface CatalogView {
  /** Read what was kept before; answers when it has. */
  load?(): Promise<void>
  /** Every cigar heard, one per signature, each with its sources. */
  cigars(query?: string): readonly CatalogCigar[]
  /** Keep a cigar the participant has just written: its record, and theirs. */
  keep?(written: CigarWords): Promise<MadeCigarRecord>
  /** Hear the participant's own entries: the cigar each names is theirs.
   *  Answers how many were read. */
  hearEntries?(entries: readonly OwnCigarEntry[]): Promise<number>
  addEventListener?(type: 'change', listener: () => void): void
  removeEventListener?(type: 'change', listener: () => void): void
}

/** One of the participant's own entries, as far as the catalog hears it: the
 *  signature of the cigar record it names. */
export interface OwnCigarEntry {
  readonly cigar?: string
}

/** The hive's catalog, or null where none is registered. */
export function cigarCatalog(): CatalogView | null {
  const ioc = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc
  let found: unknown
  try { found = ioc?.get?.(CIGAR_CATALOG_KEY) } catch { found = undefined }
  return found && typeof (found as CatalogView).cigars === 'function' ? found as CatalogView : null
}

/** What the catalog holds this moment, without reading anything. Never throws. */
export function catalogHeld(catalog: CatalogView | null | undefined): CatalogCigar[] {
  if (!catalog) return []
  try { return [...catalog.cigars('')] } catch { return [] }
}

/** What the catalog holds, read first where it reads; nothing where it
 *  cannot say. Never rejects. */
export async function catalogNow(catalog: CatalogView | null | undefined): Promise<CatalogCigar[]> {
  if (!catalog) return []
  try { await catalog.load?.() } catch { /* what it holds already stands */ }
  return catalogHeld(catalog)
}

let wantedAt = Number.NEGATIVE_INFINITY

/**
 * Say a chooser is opening: the cigars others offered are gathered into the
 * catalog from the sources that are on. Asked once in a while, however many
 * choosers open (`CIGARS_WANTED_EVERY_MS`); answers whether it asked. The
 * ask is a command, so it is not replayed to whoever listens later.
 */
export function wantSharedCigars(now: number = Date.now()): boolean {
  if (now - wantedAt < CIGARS_WANTED_EVERY_MS) return false
  wantedAt = now
  try { EffectBus.emitTransient(CIGARS_WANTED, { at: now }) } catch { return false }
  return true
}

/**
 * Hand the catalog the participant's own entries, so the cigars they name
 * are theirs in it. Answers how many it read; 0 where it cannot hear, or
 * nothing names a cigar. Never rejects.
 */
export async function hearOwnCigars(catalog: CatalogView | null | undefined, entries: Iterable<OwnCigarEntry>): Promise<number> {
  if (!catalog?.hearEntries) return 0
  try {
    const naming = [...entries].filter(entry => typeof entry?.cigar === 'string' && !!entry.cigar)
    return naming.length ? await catalog.hearEntries(naming) : 0
  } catch {
    return 0
  }
}

/** A record's folded word as words: hyphens to spaces, each word begun with
 *  its capital, as a maker's name is written. */
export const unfoldedWord = (fold: string | undefined): string =>
  (fold ?? '').split('-').filter(Boolean).map(word => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(' ')

/** A record's own words: its folds, unfolded. */
const unfoldedWords = (cigar: Pick<CatalogCigar, 'record'>): CigarWords => {
  const say = (fold: string | undefined): string | undefined => unfoldedWord(fold) || undefined
  const { brand, line, vitola, wrapper, origin } = cigar.record
  return Object.fromEntries(Object.entries({ brand: say(brand), line: say(line), vitola: say(vitola), wrapper: say(wrapper), origin: say(origin) })
    .filter(([, value]) => value !== undefined)) as unknown as CigarWords
}

/**
 * Words that make exactly the record `cigar` is: as someone wrote them where
 * the catalog heard them so, else its folds unfolded, else its folds as they
 * are (which always make it). Each is made and its signature compared before
 * it is answered: a cigar's bytes are never held under another signature.
 */
export async function recordWords(cigar: Pick<CatalogCigar, 'sig' | 'record' | 'written'>): Promise<CigarWords | null> {
  const { brand, line, vitola, wrapper, origin } = cigar.record
  const folds = Object.fromEntries(Object.entries({ brand, line, vitola, wrapper, origin }).filter(([, value]) => value !== undefined)) as unknown as CigarWords
  for (const words of [cigar.written, unfoldedWords(cigar), folds]) {
    if (!words) continue
    const made = await makeCigarRecord(words)
    if (made.ok && made.sig === cigar.sig) return words
  }
  return null
}

/**
 * Keep a cigar as its record: through the catalog where it keeps (its bytes
 * held under its signature, the cigar the participant's from now on); where
 * no catalog can, made here and its bytes handed to `hold`. Answers the
 * record, or why the words make none. Never rejects.
 */
export async function keepCigar(
  catalog: CatalogView | null | undefined,
  written: CigarWords,
  hold?: (bytes: Uint8Array) => Promise<unknown>,
): Promise<MadeCigarRecord> {
  try {
    if (catalog?.keep) return await catalog.keep(written)
    const made = await makeCigarRecord(written)
    if (made.ok && hold) await hold(made.bytes)
    return made
  } catch {
    return { ok: false, refusal: cigarRecordRefusal('unread') }
  }
}
