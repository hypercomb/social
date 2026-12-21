// revolucionstyle.com/decor/artifacts/ashtray/ashtray.fixtures.ts
//
// THE WAYS THE ASHTRAY IS SHOWN, for conformance and for a contact sheet: as
// it comes (the house red glaze, two rests, clean), and set otherwise, so
// both glazes and the glass, both sets of rests, and the bowl empty, part
// full and full are each shown at least once.

import type { DecorFixture } from '../../kit/decor.js'
import type { ASHTRAY_SCHEMA } from './ashtray-decor.js'

export const ashtrayFixtures: readonly DecorFixture<typeof ASHTRAY_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'in use: red, the ash of a smoke in it', props: { ash: 0.6 } },
  { name: 'cream glaze, four rests, full', props: { made: 'cream', rests: 'four', ash: 1 } },
  { name: 'red, four rests, a little ash', props: { rests: 'four', ash: 0.2 } },
  { name: 'heavy glass, four rests, some ash', props: { made: 'glass', rests: 'four', ash: 0.5 }, at: 0.5 },
]
