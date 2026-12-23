// revolucionstyle.com/decor/scene/reach/reach-words.ts
//
// WHAT THE REACH SAYS (CT8). Every word the keyboard and touch routes show or
// speak is a key under `journal.reach.`, written in this directory's fragment
// (words/words.json) in all fourteen locales, and asked for through
// `journalWord`, so where the words live is settled once, in journal/words.
//
// Where no language service is there at all (a spec, the harness page), the
// provider's answer would be the key itself. The reach says its English
// instead, read from the same fragment: nothing is written twice, and nobody
// hears `journal.reach.carry`.
//
// Only the fragment's English is imported, and by name, so the bundler keeps
// that one locale and drops the other thirteen.

import { journalWord } from '../../../journal/words/journal-words.js'
import { en as ENGLISH } from './words/words.json'

/** Every word the reach says, by its key. */
export type ReachWordKey = keyof typeof ENGLISH

/** A text's `{token}`s filled from the params given; a token with no param stays as written. */
const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/** The reach's word for a key, in the language the hive is speaking. */
export function reachWord(key: ReachWordKey, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  return said !== key ? said : fill(ENGLISH[key], params)
}

/** A word an artifact gives: in the hive's language where it states a key the
 *  hive knows, else as the artifact wrote it. */
export function reachSaid(key: string | undefined, written: string): string {
  if (!key) return written
  const word = journalWord(key)
  return word && word !== key ? word : written
}
