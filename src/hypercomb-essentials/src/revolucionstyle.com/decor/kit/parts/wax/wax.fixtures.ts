// revolucionstyle.com/decor/kit/parts/wax/wax.fixtures.ts
//
// THE WAYS THE WAX MARK IS SHOWN, for conformance and for a contact sheet:
// as it comes, the house's hexagon in set wax; the participant's initials,
// fresh; a chosen tick with no beads; the bare wax; three letters, set.

import type { DecorFixture } from '../../decor.js'
import type { WAX_SCHEMA } from './wax.js'

export const waxFixtures: readonly DecorFixture<typeof WAX_SCHEMA>[] = [
  { name: 'the house\'s hexagon' },
  { name: 'initials, fresh', props: { emblem: 'initials', initials: 'JW', pressed: 'fresh' } },
  { name: 'a chosen tick', props: { emblem: 'tick', beads: false } },
  { name: 'bare wax', props: { emblem: 'none', beads: false, pressed: 'fresh' } },
  { name: 'three letters', props: { emblem: 'initials', initials: 'RVC' } },
]
