// revolucionstyle.com/decor/artifacts/glass/glass.fixtures.ts
//
// THE WAYS THE GLASS IS SHOWN, for conformance and for a contact sheet: as it
// comes (an empty rocks glass, waiting for the pairing), every drink of the
// pairing's list poured in the glass it is served in, and two glasses chosen
// on the tile to stand whatever is poured. Every glass is shown at least once.

import type { DecorFixture } from '../../kit/decor.js'
import type { GLASS_SCHEMA } from './glass-decor.js'

export const glassFixtures: readonly DecorFixture<typeof GLASS_SCHEMA>[] = [
  { name: 'as it comes: empty, waiting' },
  { name: 'whiskey on a cube', props: { drink: 'whiskey' } },
  { name: 'bourbon on a cube', props: { drink: 'bourbon' } },
  { name: 'scotch in a nosing glass', props: { drink: 'scotch' } },
  { name: 'rum, neat', props: { drink: 'rum' } },
  { name: 'cognac in a snifter', props: { drink: 'cognac' } },
  { name: 'red wine', props: { drink: 'wine' } },
  { name: 'port', props: { drink: 'port' } },
  { name: 'a pint of beer', props: { drink: 'beer' } },
  { name: 'coffee, black', props: { drink: 'coffee' } },
  { name: 'espresso under its crema', props: { drink: 'espresso' } },
  { name: 'tea', props: { drink: 'tea' } },
  { name: 'water, on a cube', props: { drink: 'water' } },
  { name: 'soda on ice', props: { drink: 'soda' } },
  { name: 'an empty wine glass, chosen', props: { vessel: 'stem' } },
  { name: 'whiskey in a highball, chosen', props: { drink: 'whiskey', vessel: 'highball' } },
]
