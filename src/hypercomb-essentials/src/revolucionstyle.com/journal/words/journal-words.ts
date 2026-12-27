// revolucionstyle.com/journal/words/journal-words.ts
//
// HOW THE JOURNAL SAYS A WORD (CT8). Every user-visible string in the journal
// is a key under `journal.`, written in its package's own fragment
// (`words/words.json`, see assemble-words.mjs for the convention) and read
// through `journalWord` here. No journal file calls the provider itself, so
// where the words live (owner decision D-18) is settled in this file and in
// the assembler, never in the hundred places that say something.
//
// A word is asked of the shell first and of the module second:
//
//   1. the shell's catalogs (namespace `app`). This is where a participant's
//      own overrides and a theme's words apply, so a word the shell knows can
//      be reworded to their liking.
//   2. the module's own words (namespace `revolucionstyle.com`), which
//      journal-words.drone.ts registers when the module loads. They answer on
//      a shell whose catalogs are older than the package it runs.
//
// The provider answers an unknown key with the key itself; so does this.
//
// WHAT ASKING THE SHELL FIRST COSTS. The language service remembers every key
// a non-English locale could not answer from the shell's catalogs, and
// `language missing` shows that list and, to a host the participant names,
// publishes it under their key. So on a shell whose catalogs do NOT carry a
// journal word (a shell older than the package, or every shell if D-18 ever
// settles on the module alone), step 1 records the word as one the locale
// lacks before step 2 answers it in that very locale: the journal would be
// reported as untranslated when it is translated. Where the catalogs carry
// the word, as they do today, nothing is recorded. Both halves are pinned in
// hypercomb-shared/i18n/journal-keys-parity.spec.ts.
//
// WHEN D-18 IS SETTLED, this function changes with DESTINATION in
// assemble-words.mjs (that spec fails until it does):
//
//   catalogs (the default)  only step 1 remains: `return i18n.t(key, params)`.
//   module                  step 2 comes first and the shell is asked only for
//                           a key the module does not know. Nothing is then
//                           recorded falsely, and a participant's override or
//                           a theme's word, which live under `app`, no longer
//                           reach a journal word.

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'

/** The namespace the module's own words are registered under. */
export const JOURNAL_WORDS_NAMESPACE = 'revolucionstyle.com'

/** Where the bee that carries the journal's words in every language stands
 *  (journal-words.drone.ts). Asked through the hive, never imported, so no
 *  reader carries every language in its own code. */
export const JOURNAL_WORDS_KEY = '@revolucionstyle.com/JournalWordsDrone'

type Ioc = { get?: <T>(key: string) => T | undefined }
const hiveIoc = (): Ioc | undefined => (globalThis as { ioc?: Ioc }).ioc

/** The journal's word for a key, in the language the hive is speaking. */
export const journalWord = (key: string, params?: Record<string, string | number>): string => {
  const i18n = hiveIoc()?.get?.<I18nProvider>(I18N_IOC_KEY)
  if (!i18n) return key
  const shell = i18n.t(key, params)
  return shell !== key ? shell : i18n.t(key, params, JOURNAL_WORDS_NAMESPACE)
}

/**
 * Every way the journal says a key: the hive's language first (with the
 * participant's own word for it, where they gave one), then the word in each
 * language the module carries. For reading back what was written in a
 * language the hive no longer speaks: a line opened "Stärke:" in a German
 * hive is still the strength's line once the hive speaks English (W3-12F).
 * Never the key itself; empty where nothing says it.
 */
export const journalWordsEverywhere = (key: string): string[] => {
  const words = hiveIoc()?.get?.<{ everyWay?(key: string): readonly string[] }>(JOURNAL_WORDS_KEY)
  const ways = [journalWord(key), ...(words?.everyWay?.(key) ?? [])]
  return [...new Set(ways.map(way => way.trim()).filter(way => way && way !== key))]
}

/** Every key the journal has a word for that begins this way: the answers a
 *  word offers, say, each by its id. Empty where nothing carries the words. */
export const journalKeysUnder = (prefix: string): readonly string[] =>
  hiveIoc()?.get?.<{ keysUnder?(prefix: string): readonly string[] }>(JOURNAL_WORDS_KEY)?.keysUnder?.(prefix) ?? []
