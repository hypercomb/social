// revolucionstyle.com/decor/artifacts/lighter/lighter.fixtures.ts
//
// THE WAYS THE LIGHTER IS SHOWN, for conformance and for a contact sheet: as
// it comes (polished, its face cut in diamonds, a soft flame), and set
// otherwise, so every finish, every face and both flames are shown at least once.

import type { DecorFixture } from '../../kit/decor.js'
import type { LIGHTER_SCHEMA } from './lighter-decor.js'

export const lighterFixtures: readonly DecorFixture<typeof LIGHTER_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'satin brass, fine lines, a jet', props: { finish: 'satin', face: 'lines', flame: 'jet' } },
  { name: 'aged brass, a plain face', props: { finish: 'aged', face: 'plain' }, at: 0.5 },
]
