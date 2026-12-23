// revolucionstyle.com/decor/kit/parts/card/card.fixtures.ts
//
// THE WAYS THE CARD IS SHOWN, for conformance and for a contact sheet: blank
// as it comes, a card with words on it, chosen, in a hand and in a pile, with
// a window waiting for its picture, and with no back.

import type { DecorFixture } from '../../decor.js'
import type { CardSchema } from './card-words.js'

/** A signature no hive holds: the window waits, empty, for its picture. */
const UNHELD = 'c0ffee'.padEnd(64, '0')

export const cardFixtures: readonly DecorFixture<CardSchema>[] = [
  { name: 'as it comes: a blank card' },
  { name: 'words on it', props: { title: 'Padrón 1964 Anniversary', note: 'cedar, then cocoa; a long, even burn' } },
  { name: 'chosen', props: { title: 'Robusto', note: '5 by 50', chosen: true } },
  { name: 'in a hand', props: { title: 'Medium to full', size: 'hand' } },
  { name: 'in a small pile', props: { title: 'Saturday on the terrace', size: 'small' } },
  { name: 'a window waiting for its picture', props: { title: 'The evening lounge', picture: UNHELD } },
  { name: 'no back', props: { title: 'Only a face', back: false } },
]
