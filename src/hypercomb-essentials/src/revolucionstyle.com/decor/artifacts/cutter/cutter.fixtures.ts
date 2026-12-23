// revolucionstyle.com/decor/artifacts/cutter/cutter.fixtures.ts
//
// THE WAYS THE CUTTER IS SHOWN, for conformance and for a contact sheet: as
// it comes (straight blades, walnut cheeks), and set otherwise, so both
// blades and all three cheeks are shown at least once. What it cut is not a
// prop: it is what the page says (the scene's draft), shown in the stills.

import type { DecorFixture } from '../../kit/decor.js'
import type { CUTTER_SCHEMA } from './cutter-decor.js'

export const cutterFixtures: readonly DecorFixture<typeof CUTTER_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'V-notched blades, leather cheeks', props: { blade: 'v-notch', cheeks: 'leather' } },
  { name: 'all brass', props: { cheeks: 'brass' } },
]
