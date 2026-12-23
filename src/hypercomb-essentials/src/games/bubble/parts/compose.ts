// games/bubble/parts/compose.ts
//
// THE COMPOSITION: every supplier's rows, read by the strict readers, made
// canonical, signed and deduped by signature into one catalog. A supplier
// that throws costs one refusal; the others still count. Pure but for the
// signing, which the caller hands over.
//
// A pack's and the built-in rows never change while their supplier lives, so
// their signed rows are kept by supplier object. The hive's are read afresh
// each time: a tile can be edited between two runs.

import { canonicalPartText, partIdOf, readPartText, type PartKind, type PartRow, type PartValue } from './parts-format.js'
import type { PartSupplier, SupplierContext } from './parts-key.js'

/** Where a row came from: the supplier, its standing, and the row's place in its list. */
export interface PartOrigin {
  readonly name: string
  readonly standing: PartSupplier['standing']
  readonly index: number
}

/** Every valid row with every supplier that gave it, and every refused text. */
export interface PartsCatalog {
  readonly rows: readonly { readonly row: PartRow; readonly from: readonly PartOrigin[] }[]
  readonly refused: readonly { readonly from: string; readonly problems: readonly string[] }[]
}

/** What a composition is handed: the supplier's context, and signing many texts at once. */
export interface ComposeContext extends SupplierContext {
  signMany(texts: readonly string[]): Promise<string[]>
}

/** One supplier's rows, signed, with each row's place in its list. */
interface SuppliedRows {
  readonly rows: readonly { readonly row: PartRow; readonly index: number }[]
  readonly refused: readonly (readonly string[])[]
}

/** Signed rows kept by supplier object, for the suppliers whose rows never change. */
const kept = new WeakMap<PartSupplier, SuppliedRows>()

/** Read, make canonical and sign one supplier's texts. */
async function supplied(supplier: PartSupplier, context: ComposeContext): Promise<SuppliedRows> {
  const keep = supplier.standing !== 'hive'
  const known = keep ? kept.get(supplier) : undefined
  if (known) return known
  const texts = await supplier.load(context)
  const read: { kind: PartKind; value: PartValue[PartKind]; text: string; index: number }[] = []
  const refused: (readonly string[])[] = []
  texts.forEach((text, index) => {
    const reading = readPartText(text)
    if (reading.kind === null || reading.value === null) refused.push(reading.problems)
    else read.push({ kind: reading.kind, value: reading.value, text: canonicalPartText(reading.kind, reading.value), index })
  })
  const sigs = await context.signMany(read.map(entry => entry.text))
  const rows = read.map((entry, at) => ({
    index: entry.index,
    row: { kind: entry.kind, sig: sigs[at], text: entry.text, id: partIdOf(entry.kind, entry.value), value: entry.value } as PartRow,
  }))
  const result: SuppliedRows = { rows, refused }
  if (keep) kept.set(supplier, result)
  return result
}

const bySig = (a: { readonly row: PartRow }, b: { readonly row: PartRow }): number =>
  a.row.sig < b.row.sig ? -1 : a.row.sig > b.row.sig ? 1 : 0

/** The catalog the suppliers make, rows in signature order. Never rejects. */
export async function composeParts(suppliers: readonly PartSupplier[], context: ComposeContext): Promise<PartsCatalog> {
  const found = new Map<string, { row: PartRow; from: PartOrigin[] }>()
  const refused: { from: string; problems: readonly string[] }[] = []
  for (const supplier of suppliers) {
    let rows: SuppliedRows
    try {
      rows = await supplied(supplier, context)
    } catch (error) {
      refused.push({ from: supplier.name, problems: [`${supplier.label}: its rows could not be read (${error instanceof Error ? error.message : String(error)})`] })
      continue
    }
    for (const problems of rows.refused) refused.push({ from: supplier.name, problems })
    for (const { row, index } of rows.rows) {
      const origin: PartOrigin = { name: supplier.name, standing: supplier.standing, index }
      const entry = found.get(row.sig)
      if (entry) entry.from.push(origin)
      else found.set(row.sig, { row, from: [origin] })
    }
  }
  return { rows: [...found.values()].sort(bySig), refused }
}
