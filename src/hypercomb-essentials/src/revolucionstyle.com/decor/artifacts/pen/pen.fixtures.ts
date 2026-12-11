// revolucionstyle.com/decor/artifacts/pen/pen.fixtures.ts
//
// THE WAYS THE PEN IS SHOWN, for conformance and for a contact sheet: as it
// comes (sepia, a medium nib, the cap beside it), and set otherwise, so every
// ink, every nib and both places for the cap are shown at least once.

import type { DecorFixture } from '../../kit/decor.js'
import type { PEN_SCHEMA } from './pen-decor.js'

export const penFixtures: readonly DecorFixture<typeof PEN_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'blue-black, fine nib, cap posted', props: { ink: 'blue-black', nib: 'fine', cap: 'posted' } },
  { name: 'oxblood, broad nib', props: { ink: 'oxblood', nib: 'broad' } },
  { name: 'forest green, stub nib, cap posted', props: { ink: 'forest', nib: 'stub', cap: 'posted' }, at: 0.5 },
]
