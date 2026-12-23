// revolucionstyle.com/decor/settings/humidor-room/humidor-room.fixtures.ts
//
// THE WAYS THE HUMIDOR ROOM IS SET OUT, for conformance and for a contact
// sheet (CT1 `DecorSettingFixture`): how many things stand at each anchor.
// What sits in a holder is not counted (it stands nowhere of its own); what
// waits in the cabinet's pigeonholes is counted on the shelf.
//
// AND THE SHEET IT WAS TUNED ON (`HUMIDOR_SHEET_READING`): what the blank
// sheet measured, lit by this room, in the stills the exposure was set
// from, and the bounds it is held to.

import type { DecorSettingFixture } from '../../kit/decor.js'

/** What waits in the drawer once the live roster has come with its
 *  holders (Milestone 2's twenty-two things, the box, the tray and the
 *  drawer): the band book, the wheel, the humidor, the moment deck, the
 *  ratings board, the timepiece, the sheaf and the photo. Nothing waits in
 *  the pigeonholes: the drawer holds twelve as it comes. */
export const HUMIDOR_ROSTER_IN_DRAWER = 8

/** What waits in the pigeonholes where no holder has come: the five seals,
 *  the ten props (the ashtray, the band book, the cutter, the wheel, the
 *  humidor, the lighter, the moment deck, the ratings board, the timepiece
 *  and the glass), the sheaf and the photo. */
export const HUMIDOR_ROSTER_UNHELD = 17

export const humidorRoomFixtures: readonly DecorSettingFixture[] = [
  // The room as it opens with the holders: header, cigar, sheet, the pen and
  // the stamp set out, the box and the tray on the table, the drawer in the
  // cabinet's bay; the pigeonholes empty.
  { name: 'composed', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'prop': 3 } },
  // The same with two seals a hand took out of the box: at the table's edge.
  { name: 'composed-out', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'prop': 3, 'seal': 2 } },
  // Everything set out by hand: every role at its own place.
  { name: 'set-out', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'seal': 6, 'prop': 3, 'stack': 3, 'press': 1, 'frame': 1 } },
  // More than the drawer holds: four wait in the pigeonholes beside it.
  { name: 'overflow', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'prop': 3, 'shelf': 4 } },
  // The whole roster where no holder has come: all of it waits in the pigeonholes.
  { name: 'unheld', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'press': 1, 'shelf': HUMIDOR_ROSTER_UNHELD } },
  // The page as it opens before anything is written: the header and the sheet.
  { name: 'first', standing: { 'header': 1, 'surface': 1 } },
  // Nothing chosen: the room alone.
  { name: 'empty', standing: {} },
]

/**
 * The blank sheet, lit by the humidor room: the scroll standing at the
 * surface anchor with nothing written on it, measured in the middle half of
 * its page on the stills the light was tuned on (W3-03 fixer, 2026-12-18:
 * the mean of the 8 stills of the blank sheet over the four viewports and
 * both builds). `luminance` is relative (0 to 1); `warmth` is red less
 * blue, at 8 bits. It must read as paper under a warm lamp: well over the
 * sheet's floor where words are written (journal-look.ts `SHEET_FLOOR`,
 * 0.744), short of white, warmer than the daylight desk measured the same
 * way (22.8) and short of cream (a first light, at 36, read as cream; at
 * 30 as tinted).
 */
export const HUMIDOR_SHEET_READING = Object.freeze({
  luminance: 0.894,
  warmth: 25.1,
  bounds: Object.freeze({
    luminance: Object.freeze({ least: 0.85, most: 0.97 }),
    warmth: Object.freeze({ least: 23, most: 30 }),
  }),
})
