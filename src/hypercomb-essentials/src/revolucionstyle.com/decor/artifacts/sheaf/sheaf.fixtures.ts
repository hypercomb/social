// revolucionstyle.com/decor/artifacts/sheaf/sheaf.fixtures.ts
//
// THE WAYS THE SHEAF IS SHOWN, for conformance and for a contact sheet: as it
// comes (the newest five on top, a brass eyelet), and set otherwise, so both
// orders, both pins, the fewest and the most sheets are shown at least once.
// Which sheets lie on it is the hive's: a fixture sets only how it is kept.

import type { DecorFixture } from '../../kit/decor.js'
import type { SHEAF_SCHEMA } from './sheaf-decor.js'

export const sheafFixtures: readonly DecorFixture<typeof SHEAF_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'oldest on top, a leather cord', props: { order: 'oldest', pin: 'leather' } },
  { name: 'one sheet shown', props: { shown: 1 } },
  { name: 'six sheets shown, a moment in', props: { shown: 6 }, at: 0.5 },
]
