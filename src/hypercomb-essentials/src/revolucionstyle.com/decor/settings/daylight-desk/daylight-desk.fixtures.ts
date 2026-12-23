// revolucionstyle.com/decor/settings/daylight-desk/daylight-desk.fixtures.ts
//
// THE WAYS THE DAYLIGHT DESK IS SET OUT, for conformance and for a contact
// sheet (CT1 `DecorSettingFixture`): how many things stand at each anchor.
// What an anchor has no room for is counted where it waits, on the shelf;
// what sits in a holder is not counted (it stands nowhere of its own). A
// fixture is drawn in the arrangement its name begins with: the composition
// (`composed`, arranged with holders) or the full desk (`set-out`); the
// page as it opens, and the empty room, in either (daylight-desk.ts
// `DESK_ARRANGEMENTS`, `deskFixtureArrangement`).
//
// AND THE SHEET IT WAS TUNED ON (`DAYLIGHT_SHEET_READING`): what the blank
// sheet measured, lit by this setting, in the stills the exposure was set
// from, and the bounds it is held to.

import type { DecorSettingFixture } from '../../kit/decor.js'

/** What waits on the shelf in jwize's composition once the live roster has
 *  come (Milestone 2: twenty-two things) and no holder has (a hive whose
 *  holders' bees have not arrived): the five seals, the ten props (the
 *  ashtray, the band book, the cutter, the wheel, the humidor, the lighter,
 *  the moment deck, the ratings board, the timepiece and the glass), the
 *  sheaf and the photo. The pen and the stamp stand at their own places. */
export const DESK_ROSTER_WAITING = 17

/** The arrangement a fixture is drawn in, by its name. */
export const deskFixtureArrangement = (name: string): 'composed' | 'set-out' => (name.startsWith('set-out') ? 'set-out' : 'composed')

export const daylightDeskFixtures: readonly DecorSettingFixture[] = [
  // jwize's composition arranged with holders (Option A): header, cigar,
  // sheet, the pen and the stamp set out, and the three holders at their
  // places; everything else sits in them, so nothing waits on the shelf.
  { name: 'composed', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'prop': 3 } },
  // The same with two seals a hand took out of the box: at their own row.
  { name: 'composed-out', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'prop': 3, 'seal': 2 } },
  // The whole roster where no holder has come: what would sit in one waits on the shelf.
  { name: 'composed-roster', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'shelf': DESK_ROSTER_WAITING } },
  // The full desk: one of everything, the eight seals, a few earlier sheets,
  // and what has no place of its own on the shelf.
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
