// revolucionstyle.com/decor/artifacts/seal/seals/humidor.ts
//
// THE HUMIDOR SEAL: which cigar this was, from the ones kept. Its decision
// names the entry, so it is written as the page's first line.

import type { DecorChoice } from '../../../kit/decor.js'
import type { Cigar } from '../../../../journal/journal-entry.js'
import type { SealSpec } from '../seal-decor.js'

/** The cigars the participant has kept (cigar/cigar-catalog.service.ts),
 *  listed by maker. With none kept, the name is written by hand. */
async function keptCigars(): Promise<DecorChoice[]> {
  type Catalog = { load(): Promise<void>; search(query: string): Cigar[] }
  const catalog = (window as { ioc?: { get?: (key: string) => Catalog | undefined } }).ioc
    ?.get?.('@revolucionstyle.com/CigarCatalogService')
  if (!catalog) return []
  await catalog.load().catch(() => undefined)
  return catalog.search('')
    .map(cigar => ({
      label: [cigar.brand, cigar.line, cigar.name].map(word => word?.trim()).filter(Boolean).join(' '),
      group: cigar.brand?.trim() || undefined,
    }))
    .filter(choice => choice.label)
    .sort((a, b) => a.label.localeCompare(b.label))
}

export const humidorSeal: SealSpec = {
  name: 'humidor', label: 'Cigar', hint: 'Which cigar this was, from the ones you have kept.',
  wax: '#8f1d1d', deep: '#4f0c0c',
  aspect: { part: 'Cigar', names: true, choices: keptCigars },
}
