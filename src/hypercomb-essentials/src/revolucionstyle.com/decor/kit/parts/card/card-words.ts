// revolucionstyle.com/decor/kit/parts/card/card-words.ts
//
// THE `card` TRAIT, AS DATA: its word, what its tile keeps, and the words it
// is said by. Pure: no library, no page, no store.
//
// A card standing in a room is a tile's own: the tile that fills the trait
// keeps, as its settings (kit/settings/decor-settings.ts), what is printed on
// the card, what is pencilled under it, the picture in its window (a
// signature, never the bytes), whether it has a back, whether it lies chosen,
// and how large it is. A card the tile keeps nothing for is a blank card.

import type { DecorPropsSchema } from '../../decor.js'
import { journalWord } from '../../../../journal/words/journal-words.js'
import { CARD_SIZES } from './card.js'
import { en as ENGLISH } from './words/words.json'

/** The trait's word. */
export const CARD_WORD = 'card'

/** What a card's tile keeps. */
export const CARD_SCHEMA = {
  /** Its printed words: a few, on one line, cut to fit. */
  title: { kind: 'text', default: '', max: 80, oneLine: true, cut: true },
  /** A line pencilled under them. */
  note: { kind: 'text', default: '', max: 160, cut: true },
  /** The picture in its window: a signature, or none. */
  picture: { kind: 'signature', default: '' },
  /** Whether it has a back to turn it over to. */
  back: { kind: 'flag', default: true },
  /** Whether it lies chosen: pressed in, framed in gilt, ticked in wax. */
  chosen: { kind: 'flag', default: false },
  /** How large it is: a card in a hand, in a small pile, or on a wall. */
  size: { kind: 'choice', default: 'full', options: CARD_SIZES },
} as const satisfies DecorPropsSchema

export type CardSchema = typeof CARD_SCHEMA

/** The keys the trait is said by (words/words.json). */
export const CARD_KEYS = Object.freeze({
  /** What a card is called. */
  label: 'journal.card.label',
  /** What a press on it does. */
  hint: 'journal.card.hint',
  /** Its act, face up: turn it over. */
  turn: 'journal.card.turn',
  /** Its act, turned over: turn it face up. */
  faceUp: 'journal.card.face-up',
} as const)

/** The English of a key, from this package's own fragment; the key where it
 *  has none. */
export const cardEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** A key in the participant's language: the journal's word where it has one,
 *  else this package's own English. */
export function cardWord(key: string): string {
  const said = journalWord(key)
  return said && said !== key ? said : cardEnglish(key)
}
