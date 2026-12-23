// revolucionstyle.com/decor/settings/terrace/terrace.fixtures.ts
//
// THE WAYS THE TERRACE IS SET OUT, for conformance and for a contact sheet
// (CT1 `DecorSettingFixture`): how many things stand at each anchor. What an
// anchor has no room for waits on the shelf.
//
// AND THE SHEET IT WAS TUNED ON (`TERRACE_SHEET_READING`): what the blank
// sheet measured, lying on the table in the terrace's light, in the stills
// the exposure was set from, and the bounds it is held to.

import type { DecorSettingFixture } from '../../kit/decor.js'

/** What waits on the shelf where no holder has come: the five seals, the
 *  ten props, the sheaf and the photo. The pen and the stamp stand at their
 *  own places. */
export const TERRACE_ROSTER_WAITING = 17

export const terraceFixtures: readonly DecorSettingFixture[] = [
  // Arranged with holders (Option A): header, cigar, sheet, the pen and the
  // stamp set out, the three holders at their places, everything else in them.
  { name: 'composed', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'prop': 3 } },
  // The same with two seals a hand took out of the box, at their own row,
  // and a sheet and the photo taken out of the drawer.
  { name: 'composed-out', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'prop': 3, 'seal': 2, 'stack': 1, 'frame': 1 } },
  // The whole roster where no holder has come: what would sit in one waits on the shelf.
  { name: 'composed-roster', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'shelf': TERRACE_ROSTER_WAITING } },
  // The page as it opens before anything is written: the header and the sheet.
  { name: 'first', standing: { 'header': 1, 'surface': 1 } },
  // Nothing chosen: the table alone.
  { name: 'empty', standing: {} },
]

/**
 * The blank sheet, lying on the terrace's table in its light: the scroll at
 * the surface anchor with nothing written on it, measured in the middle of
 * its page on the stills the exposure was tuned on. `luminance` is relative
 * (0 to 1); `warmth` is red less blue, at 8 bits. It must read as paper, as
 * it does in every setting: short of white, and as warm as paper in the
 * sun is, within the bounds the material-ball sheet set (W1-02).
 */
export const TERRACE_SHEET_READING = Object.freeze({
  luminance: 0.931,
  warmth: 22,
  bounds: Object.freeze({
    luminance: Object.freeze({ least: 0.899, most: 0.97 }),
    warmth: Object.freeze({ least: 10, most: 24 }),
  }),
})
