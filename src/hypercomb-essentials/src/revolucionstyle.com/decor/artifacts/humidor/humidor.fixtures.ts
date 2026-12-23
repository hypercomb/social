// revolucionstyle.com/decor/artifacts/humidor/humidor.fixtures.ts
//
// THE WAYS THE HUMIDOR IS SHOWN, for conformance and for a contact sheet:
// as it comes (walnut, shut), standing open with its chart in the light, and
// in the honey and the pale woods. What lies inside is the catalog's, never
// a fixture's: a fixture shows the chest, and a chest with nothing written
// into the catalog is empty.

import type { DecorFixture } from '../../kit/decor.js'
import type { HUMIDOR_SCHEMA } from './humidor-decor.js'

export const humidorFixtures: readonly DecorFixture<typeof HUMIDOR_SCHEMA>[] = [
  { name: 'shut' },
  { name: 'open', props: { open: true }, at: 1 },
  { name: 'honey', props: { wood: 'honey' } },
  { name: 'pale, open', props: { wood: 'pale', open: true }, at: 1 },
]
