// revolucionstyle.com/decor/settings/daylight-desk/daylight-desk.fixtures.ts
//
// THE WAYS THE DAYLIGHT DESK IS SET OUT, for conformance and for a contact
// sheet (CT1 `DecorSettingFixture`): how many things stand at each anchor.
// What an anchor has no room for is counted where it waits, on the shelf.
// Each holds in both arrangements; which one a fixture is drawn in is the
// arrangement's (daylight-desk.ts `DESK_ARRANGEMENTS`).
//
// AND THE SHEET IT WAS TUNED ON (`DAYLIGHT_SHEET_READING`): what the blank
// sheet measured, lit by this setting, in the stills the exposure was set
// from, and the bounds it is held to.

import type { DecorSettingFixture } from '../../kit/decor.js'

/** What waits in the box in jwize's composition once every artifact of the
 *  roster (plan section 8) has come: the eight seals, the ratings, the
 *  timepiece, the photo frame, the sheaf, the stamp, the ashtray, the glass,
 *  the cutter and the lighter. The pen lies beside the box at its own place. */
export const DESK_ROSTER_WAITING = 17

export const daylightDeskFixtures: readonly DecorSettingFixture[] = [
  // jwize's composition (D-27) as Wave 1 brings it: header, cigar, sheet,
  // the pen beside the box, and the eight seals in it.
  { name: 'composed', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'shelf': 8 } },
  // The same once the whole roster has come: everything else in the box.
  { name: 'composed-roster', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'shelf': DESK_ROSTER_WAITING } },
  // The full desk: one of everything, the eight seals, a few earlier sheets,
  // and what has no place of its own in the box.
  { name: 'set-out', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'seal': 8, 'prop': 1, 'stack': 3, 'press': 1, 'frame': 1, 'shelf': 3 } },
  // The page as it opens before anything is written: the header and the sheet.
  { name: 'first', standing: { 'header': 1, 'surface': 1 } },
  // Nothing chosen: the room alone.
  { name: 'empty', standing: {} },
]

/**
 * The blank sheet, lit by the daylight desk: the sheet itself (the scroll)
 * standing at the surface anchor with nothing written on it, measured in the
 * middle of its page on the stills the exposure was tuned on (W1-19,
 * 2026-12-09, round 2; the mean of 24 stills over every viewport, both
 * builds, both arrangements, with and without the float colour buffer: the
 * luminance ran 0.939 to 0.944, the warmth 20.6 to 21.4).
 * `luminance` is relative (0 to 1); `warmth` is red less blue, at 8 bits.
 * It must read as paper: no darker than the ground it lies on, short of
 * white, and as warm as paper under a window is (look/journal-look.ts
 * `luminance`; the bounds are the material-ball sheet's, W1-02).
 */
export const DAYLIGHT_SHEET_READING = Object.freeze({
  luminance: 0.942,
  warmth: 21,
  bounds: Object.freeze({
    luminance: Object.freeze({ least: 0.899, most: 0.97 }),
    warmth: Object.freeze({ least: 10, most: 24 }),
  }),
})
