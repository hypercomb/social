// revolucionstyle.com/decor/artifacts/stamp/stamp.fixtures.ts
//
// THE WAYS THE STAMP IS SHOWN, for conformance and for a contact sheet: as
// it comes (walnut, the house's hexagon on its die), and in the honey and
// the pale woods with initials cut in the die. What its card says is the
// state of a press, never a prop: a fixture shows the stamp at rest, its
// card turned down, only me chosen (D-19).

import type { DecorFixture } from '../../kit/decor.js'
import type { STAMP_SCHEMA } from './stamp-decor.js'

export const stampFixtures: readonly DecorFixture<typeof STAMP_SCHEMA>[] = [
  { name: 'walnut' },
  { name: 'honey, initialled', props: { wood: 'honey', initials: 'JW' } },
  { name: 'pale, three initials', props: { wood: 'pale', initials: 'RSC' } },
]
