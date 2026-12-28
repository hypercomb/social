// revolucionstyle.com/decor/scene/pages/screen/screen-look.ts
//
// THE INKS OF THE JOURNAL SCREEN, by the job each does. They are the
// journal's own roles (look/journal-look.ts): the hand's ink, the plain ink
// of dates and ways, the name's red, the gilt of the line under what is read,
// the three word inks a title wears. Two things are the screen's: the sheet
// it lies on, in each look, and the three title inks on the evening sheet,
// where the day's cannot be read. Those are data (screen-look.json), read as
// a setting's overrides are: a role and a colour, nothing else.
//
// No colour is written in this file or in any other of the screen's.

import { EVENING_LOOK, LOOK, WORD_INKS, rgba, wordInk, type Hex } from '../../../look/journal-look.js'
import SHEET from './screen-look.json'

export interface ScreenInks {
  /** The one sheet everything lies on. */
  readonly ground: Hex
  /** The hand: answers and the person's own words. */
  readonly words: Hex
  /** Dates, the writer, the ways, a third's heading. */
  readonly plain: Hex
  readonly quiet: Hex
  /** The cigar's name. */
  readonly name: Hex
  /** The line under what is read, and the focus ring. */
  readonly gilt: Hex
  /** The three inks a title wears. */
  readonly titles: readonly [Hex, Hex, Hex]
  /** The one primary act, and the words on it. */
  readonly fill: Hex
  readonly onFill: Hex
  /** The hairline over the ways, and the strength stroke: the plain and the hand's ink, thinned. */
  readonly hair: string
  readonly stroke: string
}

const hex = (value: string): Hex => value as Hex

/** The inks of a look: daylight, or the evening. */
export function screenInks(evening = false): ScreenInks {
  const look = evening ? { ...LOOK, ...EVENING_LOOK } : LOOK
  const sheet = evening ? SHEET.evening : SHEET.day
  const titles = evening ? SHEET.evening.titles.map(hex) : [...WORD_INKS]
  return {
    ground: hex(sheet.ground), words: look.inkLoud, plain: look.inkPlain, quiet: look.inkQuiet, name: look.nameRed, gilt: look.gilt,
    titles: [titles[0]!, titles[1]!, titles[2]!], fill: LOOK.accentFill, onFill: LOOK.accentInk,
    hair: rgba(evening ? look.gilt : look.inkPlain, 0.24), stroke: rgba(look.inkLoud, 0.88),
  }
}

/** Which of the three title inks a word wears: the journal's own choice for it (`wordInk`). */
export const titleSlot = (word: string): number => Math.max(0, WORD_INKS.indexOf(wordInk(word)))

/** The inks as CSS custom properties, for the screen's root. */
export function screenInkVars(inks: ScreenInks): Record<string, string> {
  return {
    '--hcs-ground': inks.ground, '--hcs-words': inks.words, '--hcs-plain': inks.plain, '--hcs-quiet': inks.quiet,
    '--hcs-name': inks.name, '--hcs-gilt': inks.gilt, '--hcs-fill': inks.fill, '--hcs-on-fill': inks.onFill,
    '--hcs-hair': inks.hair, '--hcs-stroke': inks.stroke,
    '--hcs-title-0': inks.titles[0], '--hcs-title-1': inks.titles[1], '--hcs-title-2': inks.titles[2],
  }
}

/** Every ink that is read as text, for proving each against the sheet. */
export const screenTextInks = (inks: ScreenInks): readonly Hex[] => [inks.words, inks.plain, inks.quiet, inks.name, ...inks.titles]
