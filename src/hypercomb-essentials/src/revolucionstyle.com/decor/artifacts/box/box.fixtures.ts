// revolucionstyle.com/decor/artifacts/box/box.fixtures.ts
//
// THE WAYS THE BOX IS SHOWN, for conformance and for a contact sheet: as it
// comes (nine labelled places lined with paper, a lid that lifts off,
// taking the seals), and set otherwise, so every kind of place, every
// lining, every lid, rows asked for, a label, and the counts the contact
// sheet holds (3, 9 and 20) are each shown at least once. The long places
// are the humidor's (W3-R11): five cigars side by side, cedar, a hinged lid.

import type { DecorFixture } from '../../kit/decor.js'
import type { BOX_SCHEMA } from './box-decor.js'

export const boxFixtures: readonly DecorFixture<typeof BOX_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'three places, cedar, labelled', props: { places: 3, lining: 'cedar', label: 'Seals' } },
  { name: 'twenty places in four rows, leather, hinged lid', props: { places: 20, rows: 4, lining: 'leather', lid: 'swing' } },
  { name: 'open, square places, no lid, taking anything', props: { places: 12, place: 'square', lid: 'none', takes: '' } },
  { name: 'five cigars side by side, cedar, hinged lid', props: { places: 5, place: 'long', lining: 'cedar', lid: 'swing', takes: 'cigar' } },
]
