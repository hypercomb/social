// revolucionstyle.com/decor/artifacts/humidor/humidor-catalog.ts
//
// THE CATALOG, AS FAR AS THE HUMIDOR ASKS OF IT. The humidor holds no cigar
// of its own: what is in it is the catalog's (cigar/cigar-catalog.service.ts,
// registered by its bee under the key below), the union of the cigars the
// participant wrote and the cigars others offered, each wearing its sources.
// It is asked by key, as every reader of it asks; the humidor never reaches
// a store, and never registers anything.
//
// Where no catalog is registered (a bare stage, a still, a harness) the
// humidor is empty: no cigar is ever made up to fill it.

import type { CatalogCigar } from '../../../cigar/catalog-sources.js'
import type { CigarWords, MadeCigarRecord } from '../../../cigar/cigar-record.js'

/** The key the catalog's bee registers it under. */
export const HUMIDOR_CATALOG_KEY = '@revolucionstyle.com/CigarCatalogService'

/** The catalog, as far as the humidor asks of it. */
export interface HumidorCatalog {
  /** Read what was kept before; answers when it has. */
  load?(): Promise<void>
  /** Every cigar heard, one per signature, each with its sources. */
  cigars(query?: string): readonly CatalogCigar[]
  /** Keep a cigar the participant has just written: its record, and theirs. */
  keep?(written: CigarWords): Promise<MadeCigarRecord>
  addEventListener?(type: 'change', listener: () => void): void
  removeEventListener?(type: 'change', listener: () => void): void
}

/** The hive's catalog, or null where none is registered. */
export function humidorCatalog(): HumidorCatalog | null {
  const ioc = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc
  let found: unknown
  try { found = ioc?.get?.(HUMIDOR_CATALOG_KEY) } catch { found = undefined }
  return found && typeof (found as HumidorCatalog).cigars === 'function' ? found as HumidorCatalog : null
}

/** What the catalog holds now, read first where it reads; nothing where it
 *  cannot say. Never rejects. */
export async function catalogNow(catalog: HumidorCatalog | null): Promise<CatalogCigar[]> {
  if (!catalog) return []
  try { await catalog.load?.() } catch { /* what it holds already stands */ }
  return catalogHeld(catalog)
}

/** What the catalog holds this moment, without reading anything. */
export function catalogHeld(catalog: HumidorCatalog | null): CatalogCigar[] {
  if (!catalog) return []
  try { return [...catalog.cigars('')] } catch { return [] }
}
