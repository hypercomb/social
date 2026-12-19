// revolucionstyle.com/decor/kit/picker-panel/picker-match.ts
//
// WHICH ANSWERS A SEARCH FINDS, AND WHEN TWO ANSWERS ARE ONE.
//
// The picker panel (picker-panel.ts) offers an aspect's answers and lets the
// participant search them or write their own. What counts as "the same
// answer" is CT6's rule, not the panel's: a starter value is its id, and
// anything else is the fold of its words (cigar/cigar-words.ts `foldValue`),
// so "Petit Corona", "petit-corona" and the starter id `petit-corona` are one
// answer wherever they come from (the list, the suggestions, what was typed).
//
// A search is folded the same way and found inside an answer's fold, its
// family's fold, or its id. "petit cor" finds "Petit Corona"; "spirits" finds
// every drink of the spirits family as well as anything called "Spirits".
//
// THE WHEEL'S ANSWERS ARE NEVER DEALT HERE. Flavours are chosen only in the
// flavour wheel (wheel/flavor-wheel.drone.ts and its service), with its own
// selection and families. `wheelFlavour` says whether an answer is one of the
// wheel's. Which LIST is the wheel's is never guessed from what it holds (a
// pairing's tiles may well be Espresso and Tea): the caller says so, by the
// aspect's identity (scene/seams/choices.ts), and only then does the panel
// leave the wheel's flavours out (picker-panel.ts `PickerAsk.wheel`).
//
// Pure functions. No DOM, no store, no registration.

import { foldValue, isValueId } from '../../../cigar/cigar-words.js'
import { FLAVOR_INDEX } from '../../../wheel/flavor-data.js'

/** One answer the panel can offer: what it reads as, the family it is listed
 *  under, its starter id when it has one, and a quiet line under it (where a
 *  suggestion came from, say). A `DecorChoice` is one already. */
export interface PickerItem {
  readonly label: string
  readonly group?: string
  readonly id?: string
  readonly note?: string
  /** A picture its card carries, in a window above its words: an image the
   *  page can lay (a URL), or null for a window the caller draws itself.
   *  Left out: no window (kit/parts/card/card.ts). */
  readonly picture?: string | null
}

const spaced = (text: unknown): string => (typeof text === 'string' ? text : '').trim().replace(/\s+/g, ' ')

/** What a typed answer is kept as: its words with the spacing collapsed, as a
 *  shared list carries it. Empty for nothing. */
export const typedText = (text: unknown): string => spaced(text)

/**
 * The identity of an answer: its id when it carries a starter id, otherwise
 * the fold of its words. Empty for an answer that says nothing.
 */
export const itemKey = (item: Pick<PickerItem, 'label' | 'id'>): string =>
  isValueId(item.id) ? item.id : foldValue(item.label)

/** The identity of something already said (a label, an id, typed words). */
export const saidKey = (said: unknown): string => foldValue(said)

/** Does a fold hold the search at the start of one of its words? */
const opens = (fold: string, wanted: string): boolean => fold.startsWith(wanted) || fold.includes(`-${wanted}`)

/**
 * Does the search find this answer? An empty search finds everything.
 * Anywhere in its words (so a word in a script written without spaces is
 * found too); at the start of a word of its family or its id, so "ce" finds
 * Cedar and Incense but not the whole Spice family.
 */
export function finds(item: PickerItem, search: string): boolean {
  const wanted = foldValue(search)
  if (!wanted) return true
  if (foldValue(item.label).includes(wanted)) return true
  if (item.group && opens(foldValue(item.group), wanted)) return true
  return isValueId(item.id) && opens(item.id, wanted)
}

/** The answer the search names exactly, if one does: the same identity, or
 *  the same words. */
export function named<T extends PickerItem>(items: readonly T[], search: string): T | undefined {
  const wanted = foldValue(search)
  if (!wanted) return undefined
  return items.find(item => itemKey(item) === wanted || foldValue(item.label) === wanted)
}

/**
 * What Enter in the search chooses: the answer the search names exactly,
 * else the first answer it finds, else the words as typed (when they may be
 * used). `null` when there is nothing to choose.
 */
export function enterChoice<T extends PickerItem>(
  found: readonly T[], search: string, typed: boolean,
): { readonly item: T } | { readonly typed: string } | null {
  const exact = named(found, search)
  if (exact) return { item: exact }
  if (found.length && foldValue(search)) return { item: found[0]! }
  const words = typedText(search)
  return typed && foldValue(words) ? { typed: words } : null
}

/** Whether the words typed are offered as an answer of their own: they say
 *  something, they may be used, and no answer is already named by them. */
export const offersTyped = (items: readonly PickerItem[], search: string, typed: boolean): boolean =>
  typed && !!foldValue(typedText(search)) && !named(items, search)

/** The wheel's family of an answer that is one of its flavours (by its id,
 *  else by the fold of its words), else undefined. */
export function wheelFlavour(item: Pick<PickerItem, 'label' | 'id'>): string | undefined {
  for (const key of [isValueId(item.id) ? item.id : '', foldValue(item.label)]) {
    const found = key ? FLAVOR_INDEX.get(key) : undefined
    if (found) return found.category.id
  }
  return undefined
}
