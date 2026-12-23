// revolucionstyle.com/decor/artifacts/tray/tray.fixtures.ts
//
// THE WAYS THE TRAY IS SHOWN, for conformance and for a contact sheet: as it
// comes (four tool places of leather, taking the room's tools), and set
// otherwise, so every lining, every kind of place, a label, and the counts
// the contact sheet holds (3, 9 and 20) are each shown at least once. The
// pen's own tray is one pen place.

import type { DecorFixture } from '../../kit/decor.js'
import type { TRAY_SCHEMA } from './tray-decor.js'

export const trayFixtures: readonly DecorFixture<typeof TRAY_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'three places, cedar, labelled', props: { places: 3, lining: 'cedar', label: 'Tools' } },
  { name: 'nine places, paper', props: { places: 9, lining: 'paper' } },
  { name: 'twenty places, taking anything', props: { places: 20, takes: '' } },
  { name: 'the pen\'s own tray: one pen place', props: { places: 1, place: 'pen', takes: 'tool' } },
  { name: 'three pens side by side, labelled', props: { places: 3, place: 'pen', label: 'Pens' } },
]
