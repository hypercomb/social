// revolucionstyle.com/decor/artifacts/seal/seals/humidor.ts
//
// THE HUMIDOR SEAL: which cigar this was. Its decision names the entry, so it
// is written as the page's first line. Its die presses a humidor: a chest
// with its lid and its clasp.
//
// IT IS THE SMALL WAY IN, AND IT KEEPS NO LIST OF ITS OWN (W3-R13). The
// humidor (artifacts/humidor) takes this seal's word wherever it can be
// brought, and the seal stands again where it cannot. Either way the cigars
// offered are the same ones: this seal asks the one path every surface
// chooses a cigar by (journal/choices/cigar-chooser.ts: the catalog's cigars
// as cards, each by its record's signature, and the house's examples while
// nobody has written one), so a card dealt here is the card the humidor
// deals. The path is brought only when the seal's answers are asked for,
// never when the seal is made; no other artifact is imported.

import type { DecorChoice } from '../../../kit/decor.js'
import type { SealDevice, SealSpec } from '../seal-decor.js'
import { declareSeal } from '../seal-words.js'

/** The cigars there are to choose among, as the one path deals them. */
const offeredCigars = async (): Promise<DecorChoice[]> =>
  (await import('../../../../journal/choices/cigar-chooser.js')).cigarChooser().choices()

const CHEST: SealDevice = [
  // The lid, rounded at its top corners.
  { path: 'M27 41 L73 41 L73 35 C73 32 71 29 67 29 L33 29 C29 29 27 32 27 35 Z' },
  // The box, with its clasp left as a gap.
  { path: 'M27 45 L73 45 L73 69 L27 69 Z M46.5 45 L53.5 45 L53.5 55 L46.5 55 Z' },
]

export const humidorSeal: SealSpec = declareSeal('humidor', { names: true, choices: offeredCigars }, CHEST)
