// revolucionstyle.com/decor/artifacts/seal/seals/humidor.ts
//
// THE HUMIDOR SEAL: which cigar this was, from the ones kept. Its decision
// names the entry, so it is written as the page's first line. Its die presses
// a humidor: a chest with its lid and its clasp.

import type { DecorChoice } from '../../../kit/decor.js'
import type { Cigar } from '../../../../journal/journal-entry.js'
import type { SealDevice, SealSpec } from '../seal-decor.js'
import { declareSeal } from '../seal-words.js'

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

const CHEST: SealDevice = [
  // The lid, rounded at its top corners.
  { path: 'M27 41 L73 41 L73 35 C73 32 71 29 67 29 L33 29 C29 29 27 32 27 35 Z' },
  // The box, with its clasp left as a gap.
  { path: 'M27 45 L73 45 L73 69 L27 69 Z M46.5 45 L53.5 45 L53.5 55 L46.5 55 Z' },
]

export const humidorSeal: SealSpec = declareSeal('humidor', { names: true, choices: keptCigars }, CHEST)
