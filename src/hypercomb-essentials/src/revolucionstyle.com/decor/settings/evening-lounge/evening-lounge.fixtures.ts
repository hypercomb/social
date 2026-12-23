// revolucionstyle.com/decor/settings/evening-lounge/evening-lounge.fixtures.ts
//
// THE WAYS THE EVENING LOUNGE IS SET OUT, for conformance and for a contact
// sheet (CT1 `DecorSettingFixture`): how many things stand at each anchor.
// What an anchor has no room for is counted where it waits, on the shelf.

import type { DecorSettingFixture } from '../../kit/decor.js'

export const eveningLoungeFixtures: readonly DecorSettingFixture[] = [
  // The page as it opens today: the cigar beside the header, the sheet, the
  // eight seals in their column.
  { name: 'today', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'seal': 8 } },
  // jwize's composition (D-27): header, cigar, sheet; every other object
  // waits on the shelf until it is dragged out.
  { name: 'composed', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'shelf': 8 } },
  // The lounge set out: one of everything, a few seals, a stack of sheets,
  // and what is left over on the shelf.
  { name: 'set-out', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'seal': 3, 'prop': 1, 'stack': 3, 'press': 1, 'frame': 1, 'shelf': 4 } },
  // Nothing written yet and nothing chosen: the room alone.
  { name: 'empty', standing: {} },
]
