// revolucionstyle.com/decor/artifacts/drawer/drawer.fixtures.ts
//
// THE WAYS THE DRAWER IS SHOWN, for conformance and for a contact sheet: as
// it comes (twelve places two rows deep and three across, shut, taking
// anything, no label), and set otherwise, so a label, pulled out, more than
// one page, five across, a page other than the first, and the counts the
// contact sheet holds (3, 9 and 20) are each shown at least once.

import type { DecorFixture } from '../../kit/decor.js'
import type { DRAWER_SCHEMA } from './drawer-decor.js'

export const drawerFixtures: readonly DecorFixture<typeof DRAWER_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'three places, pulled out, labelled', props: { places: 3, rows: 1, open: true, label: 'Moments' } },
  { name: 'nine places, three rows deep, pulled out', props: { places: 9, rows: 3, open: true } },
  { name: 'twenty places on four pages, labelled', props: { places: 20, rows: 2, label: 'Things kept', open: true, takes: 'card band photo' } },
  { name: 'twenty places five across, at its second page', props: { places: 20, rows: 2, across: 5, open: true, leaf: 1 } },
]
