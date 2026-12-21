// revolucionstyle.com/decor/artifacts/moment/moment-words.ts
//
// THE MOMENT'S WORDS, AND NOTHING ELSE. Its fragment is words/words.json
// beside this file (CT8), in all fourteen locales; only the Words steward
// carries it into the catalogs.
//
//   journal.moment.label        what it is called in a sentence
//   journal.moment.hint         the question its drawer asks
//   journal.moment.part         the word the page's line opens with
//   journal.moment.open         what a press does while it is gathered
//   journal.moment.close        what a press does while it is spread
//   journal.moment.invite       the face card while nothing is told yet
//   journal.moment.tally        how many words are told (.one, .other)
//   journal.moment.more         how many more words there are than a card
//                               had room to write (.one, .other)
//   journal.moment.sentence.*   the grammar the sentence is composed in
//                               (moment-sentence.ts): each a template whose
//                               {placeholders} are the parts it joins
//
// The words it borrows are said by their own keys: the forty-one words of a
// moment and their six families are the experience package's
// (`journal.choice.moment.<id>`, `journal.choice-group.moment.<group>`,
// experience/words), and the heading for what others offered is the choices
// package's (`journal.choices.others`). None is written here again: a key
// belongs to one fragment.
//
// A word is asked of the journal's words first (`journalWord`: the shell's
// catalogs, then the module's own), and of the English of the fragment that
// owns it when nobody has it yet, so a shell older than the package reads.

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import { journalWord } from '../../../journal/words/journal-words.js'
import { en as EXPERIENCE_ENGLISH } from '../../../experience/words/words.json'
import { en as CHOICES_ENGLISH } from '../../../journal/choices/words/words.json'
import { en as ENGLISH } from './words/words.json'

/** Every key the moment says itself. */
export const MOMENT_KEYS = Object.freeze({
  label: 'journal.moment.label',
  hint: 'journal.moment.hint',
  part: 'journal.moment.part',
  open: 'journal.moment.open',
  close: 'journal.moment.close',
  invite: 'journal.moment.invite',
  tally: 'journal.moment.tally',
  more: 'journal.moment.more',
})

/** The keys of the grammar a moment's sentence is composed in, by the part
 *  of the sentence each one makes. */
export const MOMENT_SENTENCE_KEYS = Object.freeze({
  list: 'journal.moment.sentence.list',
  last: 'journal.moment.sentence.last',
  whenWhere: 'journal.moment.sentence.when-where',
  where: 'journal.moment.sentence.where',
  air: 'journal.moment.sentence.air',
  beside: 'journal.moment.sentence.beside',
  mood: 'journal.moment.sentence.mood',
  clause: 'journal.moment.sentence.clause',
  then: 'journal.moment.sentence.then',
  dash: 'journal.moment.sentence.dash',
  quote: 'journal.moment.sentence.quote',
})

/** What a word is filled with. */
export type MomentParams = Readonly<Record<string, string | number>>

/** Say a word: its key, and what fills its `{token}`s. */
export type MomentSay = (key: string, params?: MomentParams) => string

const english: Readonly<Record<string, string>> = { ...EXPERIENCE_ENGLISH, ...CHOICES_ENGLISH, ...ENGLISH }

/** `{token}`s filled from `params`; a token with no value is left as it is. */
const fill = (text: string, params?: MomentParams): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : whole)) : text

/** The English of a key, from the fragment that owns it; with a count, its
 *  `.one` or `.other`, as the language service picks them. The key where
 *  no fragment has it. */
export function momentEnglish(key: string, params?: MomentParams): string {
  const count = params?.['count']
  const plural = typeof count === 'number'
    ? (count === 1 && english[`${key}.one`] !== undefined ? english[`${key}.one`] : english[`${key}.other`])
    : undefined
  const text = plural ?? english[key]
  return text === undefined ? key : fill(text, params)
}

/** A key in the hive's language: the journal's word where someone has it,
 *  else the English of the fragment that owns it. */
export const momentWord: MomentSay = (key, params) => {
  const said = journalWord(key, params ? { ...params } : undefined)
  return said && said !== key ? said : momentEnglish(key, params)
}

/** The language the hive is speaking (its language service's), English
 *  where there is none: what the sentence is cased by. */
export function momentLocale(): string {
  const i18n = (globalThis as { ioc?: { get?: <T>(key: string) => T | undefined } }).ioc?.get?.<I18nProvider>(I18N_IOC_KEY)
  const locale = i18n?.locale
  return typeof locale === 'string' && locale.trim() ? locale.trim() : 'en'
}
