// revolucionstyle.com/decor/artifacts/moment/moment.fixtures.ts
//
// THE WAYS THE MOMENT IS SHOWN, for conformance and for a contact sheet: as
// it comes (white stock, gathered), standing spread, and cut from the warmer
// fibre stock. What is written on the cards is the entry's, never a
// fixture's: a fixture shows the cards, and cards with nothing told carry
// the invitation and wait for their words.

import type { DecorFixture } from '../../kit/decor.js'
import type { MOMENT_SCHEMA } from './moment-decor.js'

export const momentFixtures: readonly DecorFixture<typeof MOMENT_SCHEMA>[] = [
  { name: 'gathered' },
  { name: 'spread', props: { open: true }, at: 1 },
  { name: 'fibre', props: { paper: 'fibre' } },
  { name: 'fibre, spread', props: { paper: 'fibre', open: true }, at: 1 },
]
