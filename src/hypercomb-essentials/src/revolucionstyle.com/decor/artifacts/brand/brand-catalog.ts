// revolucionstyle.com/decor/artifacts/brand/brand-catalog.ts
//
// THE CATALOG, AS FAR AS THE BAND BOOK ASKS OF IT. The band book ships no
// maker (D-25: no brand list ships). Every maker in it is the maker of a
// cigar the catalog heard (cigar/cigar-catalog.service.ts, registered by its
// bee under the key below): a cigar the participant wrote (their entries,
// their kept cigars: `mine`) or a row of the `cigars:record` table someone
// offered on a host they read (`shared`). It is asked by key, as every
// reader of it asks; the band book never reaches a store, and never
// registers anything.
//
// Where no catalog is registered (a bare stage, a still, a harness) the book
// holds one blank band: no maker is ever made up to fill it.

import type { CatalogCigar } from '../../../cigar/catalog-sources.js'

/** The key the catalog's bee registers it under. */
export const BRAND_CATALOG_KEY = '@revolucionstyle.com/CigarCatalogService'

/** The catalog, as far as the band book asks of it. */
export interface BrandCatalog {
  /** Read what was kept before; answers when it has. */
  load?(): Promise<void>
  /** Every cigar heard, one per signature, each with its sources. */
  cigars(query?: string): readonly CatalogCigar[]
  addEventListener?(type: 'change', listener: () => void): void
  removeEventListener?(type: 'change', listener: () => void): void
}

/** The hive's catalog, or null where none is registered. */
export function brandCatalog(): BrandCatalog | null {
  const ioc = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc
  let found: unknown
  try { found = ioc?.get?.(BRAND_CATALOG_KEY) } catch { found = undefined }
  return found && typeof (found as BrandCatalog).cigars === 'function' ? found as BrandCatalog : null
}

/** What the catalog holds this moment, without reading anything. Never throws. */
export function catalogHeld(catalog: BrandCatalog | null): CatalogCigar[] {
  if (!catalog) return []
  try { return [...catalog.cigars('')] } catch { return [] }
}

/** What the catalog holds, read first where it reads; nothing where it cannot
 *  say. Never rejects. */
export async function catalogNow(catalog: BrandCatalog | null): Promise<CatalogCigar[]> {
  if (!catalog) return []
  try { await catalog.load?.() } catch { /* what it holds already stands */ }
  return catalogHeld(catalog)
}
