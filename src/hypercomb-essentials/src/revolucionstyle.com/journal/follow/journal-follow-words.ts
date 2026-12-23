// revolucionstyle.com/journal/follow/journal-follow-words.ts
//
// HOW RECOMMEND AND FOLLOW ARE SAID (CT8). Every sentence is a key under
// `journal.follow.` in this directory's fragment (words/words.json), read
// through `journalWord`, with this fragment's own English where no language
// service answers (the rule journal/flat/flat-journal-words.ts keeps).
//
// A WORD'S SENTENCES ARE FOUND BY ITS NAME: `journal.follow.<word>.<form>`.
// Nothing here switches on a word, so an interest added to the vocabulary
// (journal-interest.ts) is said by adding its keys and nothing else.
//
// ONLY A KEY THAT EXISTS IS ASKED FOR. The language service remembers every
// key a locale could not answer and shows that list to the community as words
// still to translate (`language missing`). So which form a word has is read
// from this fragment's own keys, never found out by asking the service for a
// key that may not be there: a key nobody can ever fill is never reported.
//
// WHO IS NAMED. Only someone the reader follows is ever named or counted.
// A stranger is one sentence that says so, never a number
// (documentation/pheromones.md, the sybil rule).
//
// Pure. It registers nothing.

import { journalWord } from '../words/journal-words.js'
import { en as ENGLISH } from './words/words.json'
import type { InterestSaid, JournalInterestWord } from './journal-interest.js'
import type { InterestRefusal } from './journal-interest-keep.js'

/** How a word is said: the journal's own, or one handed in by a spec. */
export type FollowSay = (key: string, params?: Record<string, string | number>) => string

const own = ENGLISH as Readonly<Record<string, string>>

const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/** This fragment's English for a key, its plural chosen by `count` as the language service chooses it. */
export function followEnglish(key: string, params?: Record<string, string | number>): string {
  const count = params?.['count']
  const plural = typeof count === 'number' ? own[`${key}.${count === 1 ? 'one' : 'other'}`] : undefined
  const text = plural ?? own[key]
  return text === undefined ? key : fill(text, params)
}

/** The word for a key, in the language the hive is speaking; this fragment's English where none answers. */
export const followWord: FollowSay = (key, params) => {
  const said = journalWord(key, params)
  return said !== key ? said : followEnglish(key, params)
}

const named = (who: string | undefined): string => String(who ?? '').trim()

/**
 * A sentence about a writer: the named form when a name is known, the unnamed
 * one when it is not. A word said about no one (an entry) has no unnamed form,
 * and its one sentence stands: which it is is read from this fragment's own
 * keys, so the language service is never asked for a key that does not exist.
 */
const about = (say: FollowSay, stem: string, who: string | undefined): string => {
  const name = named(who)
  if (name) return say(stem, { who: name })
  return say(own[`${stem}Unnamed`] !== undefined ? `${stem}Unnamed` : stem)
}

/** What the gesture is called: "Recommend this entry", "Follow Ana"; its opposite when the word already stands. */
export const interestAct = (word: JournalInterestWord, standing: boolean, who?: string, say: FollowSay = followWord): string =>
  about(say, `journal.follow.${word}.${standing ? 'actOff' : 'act'}`, who)

/** What is said back once it is done. */
export const interestDone = (word: JournalInterestWord, on: boolean, who?: string, say: FollowSay = followWord): string =>
  about(say, `journal.follow.${word}.${on ? 'said' : 'saidOff'}`, who)

/** Why nothing was said. The participant's own entry or key has the word's own sentence; the rest are shared. */
export const interestRefused = (word: JournalInterestWord, refusal: InterestRefusal, say: FollowSay = followWord): string =>
  refusal === 'own' ? say(`journal.follow.${word}.refuseOwn`) : say(`journal.follow.refuse.${refusal}`)

/**
 * How a word stands on one thing, in one line, or '' when nobody says it.
 *
 *   said     from `interestSaid` (journal-interest.ts)
 *   nameOf   a followed key's name as the reader knows it, '' for none
 *   who      for a word said about a writer, that writer's name
 *
 * The reader first, then the first named person they follow, then how many
 * more they follow. With nobody the reader follows, a stranger's is one line
 * that says it is a stranger's.
 */
export function interestLine(
  word: JournalInterestWord,
  said: InterestSaid,
  nameOf: (key: string) => string = () => '',
  who?: string,
  say: FollowSay = followWord,
): string {
  const stem = `journal.follow.${word}`
  const names = said.by.map(key => named(nameOf(key))).filter(Boolean)
  const first = names[0]
  const others = said.by.length - (first ? 1 : 0)
  if (said.you) {
    if (!said.by.length) return about(say, `${stem}.you`, who)
    if (first && others === 0) return say(`${stem}.youName`, { name: first })
    return say(`${stem}.youMore`, { count: said.by.length })
  }
  if (said.by.length) {
    if (first && others === 0) return say(`${stem}.name`, { name: first })
    if (first) return say(`${stem}.nameMore`, { name: first, count: others })
    return say(`${stem}.count`, { count: said.by.length })
  }
  return said.whisper ? say(`${stem}.whisper`) : ''
}

/** The three sentences of reading a writer's host: the ask, the gesture, and what is said once it is read. */
export const hostAsk = (zone: string, say: FollowSay = followWord): string => say('journal.follow.host.ask', { zone })
export const hostAct = (zone: string, say: FollowSay = followWord): string => say('journal.follow.host.read', { zone })
export const hostDone = (zone: string, say: FollowSay = followWord): string => say('journal.follow.host.reading', { zone })
