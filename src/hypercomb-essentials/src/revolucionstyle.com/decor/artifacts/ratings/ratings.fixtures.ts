// revolucionstyle.com/decor/artifacts/ratings/ratings.fixtures.ts
//
// The ratings board as a harness shows it (kit/decor.ts `DecorFixture`):
// as it comes, in walnut, and with a honey frame. The first is how it is
// shown when nobody says otherwise. A harness turns the scene's draft up
// for the marked pictures; the marks are the entry's, never a prop.

import type { DecorFixture } from '../../kit/decor.js'
import type { RATINGS_SCHEMA } from './ratings-decor.js'

export const ratingsFixtures: readonly DecorFixture<typeof RATINGS_SCHEMA>[] = Object.freeze([
  { name: 'as it comes', props: { wood: 'walnut' } },
  { name: 'honey frame', props: { wood: 'honey' }, at: 1 },
])
