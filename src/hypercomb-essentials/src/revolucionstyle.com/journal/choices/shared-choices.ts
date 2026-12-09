// revolucionstyle.com/journal/choices/shared-choices.ts
//
// CANNED ANSWERS THAT FLOW BACK: THE READER (W1-11, plan section 10 "Flow back").
//
// An aspect word's answers are one shared list named by the word
// (choice-list.ts `choiceListName`). Anyone who offers answers for that name
// files a list record in their OWN signed index on a host, under
// `list:<moleculeAddress(name)>` (sharing/need-lists.ts); the hosts keep only
// who did. `feedNeed` (sharing/need-feeds.ts) asks every host this hive can
// ask, reads each publisher's own index, follows it to the record by
// signature and re-validates it. This file takes what came back and joins it
// with the word's starter list by the fold (choice-list.ts `joinValues`), so
// "Petit Corona" said by one person and "petit-corona" by another are one
// answer, and an answer that IS a starter value is that value, shown by its
// catalog label.
//
// WHAT IS READ. Only offered lists (`via: 'offer'`) unless `tiles` is asked
// for. The `pictures:` pool feedNeed also asks carries the child names of any
// published tile that happens to share the word (a tile named `strength` in
// someone's hive, holding whatever they keep there); those are not answers
// anyone offered for the journal, so they stay out by default.
//
// WHAT IS NEVER DONE. Nothing is written, nothing is stored, nothing is kept
// between reads: a read is a fresh join of what the hosts say now. A host that
// does not answer is counted silent and adds nothing; a host's own listing is
// never believed, only each publisher's signed index (feedNeed).
//
// Pure apart from the reads handed in (`FeedDeps`); live-choices.ts gives the
// live ones. Exports; registers nothing.

import { feedNeed, type Feed, type FeedDeps, type FeedOptions } from '../../../sharing/need-feeds.js'
import type { DecorChoice } from '../../decor/kit/decor.js'
import { journalWord } from '../words/journal-words.js'
import {
  choiceGroupKey, choiceLabelKey, choiceListName, joinValues, starterListOf,
  type JoinedValue, type SaidValue, type StarterList,
} from './choice-list.js'

/** Community answers one read keeps, most-said first. A list is bounded where
 *  it is written (NEED_LIST_VALUES_MAX per publisher), but many publishers
 *  times many hosts is not, and a panel is for choosing, not for scrolling. */
export const COMMUNITY_CHOICES_MAX = 200

/** A character that has no place in an answer someone reads. */
const CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]/u

/** The hosts as one read heard them. */
export interface ChoiceHosts {
  /** Hosts that answered with a listing (possibly with nothing readable). */
  readonly answered: number
  /** Hosts that hold nothing for the word. */
  readonly empty: number
  /** Hosts that did not answer in time. */
  readonly silent: number
}

/** A word's answers: its starter values first, then what people offered. */
export interface SharedChoices {
  /** The aspect word as asked. */
  readonly word: string
  /** The shared list's name (`choiceListName`); empty when the word names none. */
  readonly list: string
  /** The join (`joinValues`): starter values in their order, each with whoever
   *  also offered it, then community values, most-said first. */
  readonly values: readonly JoinedValue[]
  readonly hosts: ChoiceHosts
}

/** What one read is asked. */
export interface SharedChoicesAsk {
  readonly word: string
  /** The word's starter list (`readStarterList`), when it ships one. A list
   *  for another word is ignored. */
  readonly starter?: StarterList | null
  /** Answers this participant already holds (from their own entries), said
   *  under their own key, so the join counts them like anyone's. */
  readonly own?: { readonly by: string; readonly texts: readonly string[] }
  /** Also read the child names of published tiles sharing the word. */
  readonly tiles?: boolean
  /** Hears the join so far each time a host answers. */
  readonly onChange?: (choices: SharedChoices) => void
}

const hostsOf = (feeds: readonly Feed[]): ChoiceHosts => ({
  answered: feeds.filter(feed => feed.state === 'answered').length,
  empty: feeds.filter(feed => feed.state === 'empty').length,
  silent: feeds.filter(feed => feed.state === 'silent').length,
})

/** What the feeds said, as the join takes it: offered values only unless
 *  `tiles`, and nothing that carries a control character. */
const saidOf = (feeds: readonly Feed[], tiles: boolean): SaidValue[] =>
  feeds.flatMap(feed => feed.values
    .filter(value => (tiles || value.via === 'offer') && !CONTROL.test(value.text))
    .map(value => ({ text: value.text, by: value.by })))

/**
 * Join what people said with the starter list, keeping every starter value
 * and at most COMMUNITY_CHOICES_MAX community values (the most-said ones,
 * which `joinValues` already puts first).
 */
export const joinChoices = (
  word: string,
  starter: StarterList | null | undefined,
  said: readonly SaidValue[],
  hosts: ChoiceHosts = { answered: 0, empty: 0, silent: 0 },
): SharedChoices => {
  const list = choiceListName(word)
  const own = starter && list && starter.word === list ? starter : null
  const joined = joinValues(own, said.filter(one => !CONTROL.test(String(one?.text ?? ''))))
  // joinValues puts every starter value first, and only a community value has text.
  const starterCount = joined.filter(value => value.text === undefined).length
  const values = [...joined.slice(0, starterCount), ...joined.slice(starterCount, starterCount + COMMUNITY_CHOICES_MAX)]
  return { word, list, values, hosts }
}

/**
 * Read a word's shared answers from every host, joined with its starter list.
 * A word that names no list (choice-list.ts) asks no host and answers with its
 * starter values alone, which for such a word are none.
 */
export async function readSharedChoices(
  ask: SharedChoicesAsk,
  deps: FeedDeps,
  options: FeedOptions = {},
): Promise<SharedChoices> {
  const { word, starter, own, tiles = false, onChange } = ask
  const mine: SaidValue[] = (own?.texts ?? []).map(text => ({ text, by: own!.by }))
  const list = choiceListName(word)
  if (!list) return joinChoices(word, starter, mine)
  const heard: Feed[] = []
  const feeds = await feedNeed(list, feed => {
    if (feed.state === 'asking' || !onChange) return
    heard.push(feed)
    onChange(joinChoices(word, starter, [...mine, ...saidOf(heard, tiles)], hostsOf(heard)))
  }, deps, options)
  return joinChoices(word, starter, [...mine, ...saidOf(feeds, tiles)], hostsOf(feeds))
}

/**
 * A word's starter list, read from its data resource by signature and checked
 * (choice-list.ts `starterListOf`); null when the resource cannot be read or
 * is not a starter list for this word.
 */
export async function readStarterList(
  sig: string,
  word: string,
  readJson: (sig: string) => Promise<Record<string, unknown> | null>,
): Promise<StarterList | null> {
  try { return starterListOf(await readJson(sig), word) } catch { return null }
}

/** How a word is said: the journal's own (`journalWord`), or one handed in. */
export type ChoiceSay = (key: string, params?: Record<string, string | number>) => string

/** A catalog word for `key`, or null when no catalog has one (the provider
 *  answers an unknown key with the key itself). */
const catalogWord = (key: string, say: ChoiceSay): string | null => {
  if (!key) return null
  const word = say(key)
  return word && word !== key ? word : null
}

/** An id as plain words, for a label no catalog carries yet: `mild-medium`
 *  reads `mild medium`. Never shown where a catalog word exists. */
const spelledId = (id: string): string => id.replace(/-/g, ' ')

/**
 * The joined answers as the choices panel takes them (kit/decor.ts
 * `DecorChoice`). A starter value carries its id and reads by its catalog
 * label, under its family's label when it has one. A community value reads as
 * the spelling most people typed and, when the list has starter values too,
 * is listed under the heading for answers other people offered.
 */
export const toDecorChoices = (choices: SharedChoices, say: ChoiceSay = journalWord): DecorChoice[] => {
  const { list } = choices
  const hasStarter = choices.values.some(value => value.text === undefined)
  const others = hasStarter ? catalogWord('journal.choices.others', say) ?? undefined : undefined
  return choices.values.map((value): DecorChoice => {
    if (value.id !== undefined && value.text === undefined) {
      const label = catalogWord(choiceLabelKey(list, value.id), say) ?? spelledId(value.id)
      const group = value.group !== undefined
        ? catalogWord(choiceGroupKey(list, value.group), say) ?? spelledId(value.group)
        : undefined
      return { label, id: value.id, ...(group !== undefined ? { group } : {}) }
    }
    return { label: value.text ?? value.key, ...(others !== undefined ? { group: others } : {}) }
  })
}
