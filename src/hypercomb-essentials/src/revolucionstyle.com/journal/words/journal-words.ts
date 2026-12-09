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

/** The journal's word for a key, in the language the hive is speaking. */
export const journalWord = (key: string, params?: Record<string, string | number>): string => {
  const i18n = (globalThis as { ioc?: { get?: <T>(key: string) => T | undefined } }).ioc?.get?.<I18nProvider>(I18N_IOC_KEY)
  if (!i18n) return key
  const shell = i18n.t(key, params)
  return shell !== key ? shell : i18n.t(key, params, JOURNAL_WORDS_NAMESPACE)
}
