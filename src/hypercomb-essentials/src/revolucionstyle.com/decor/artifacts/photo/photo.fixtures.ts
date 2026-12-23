// revolucionstyle.com/decor/artifacts/photo/photo.fixtures.ts
//
// THE WAYS THE PHOTO FRAME IS SHOWN, for conformance and for a contact
// sheet: as it comes (walnut, a paper mat, turned to suit the picture), and
// set otherwise, so every moulding, both ways with the mat, and every way up
// are shown at least once. The picture is the entry's, never a prop: with no
// entry the frame shows the card that invites one.

import type { DecorFixture } from '../../kit/decor.js'
import type { PHOTO_SCHEMA } from './photo-decor.js'

export const photoFixtures: readonly DecorFixture<typeof PHOTO_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'honey wood, upright', props: { moulding: 'honey', shape: 'portrait' } },
  { name: 'pale wood, no mat, on its side', props: { moulding: 'pale', mat: false, shape: 'landscape' } },
  { name: 'gilt, on its side', props: { moulding: 'gilt', shape: 'landscape' }, at: 0.5 },
]
