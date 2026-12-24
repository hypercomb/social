// revolucionstyle.com/decor/scene/pages/pages-whole.ts
//
// AN ENTRY, WHOLE: everything one says, as a page to be read: the
// participant's own, somebody's, or one that waits for its owner.

import { journalWord, journalWordsEverywhere } from '../../../journal/words/journal-words.js'
import { choiceLabelKey } from '../../../journal/choices/choice-list.js'
import { RATING_MARKS } from '../../../journal/marks/rating-marks.js'
import type { JournalPostDocument } from '../../../journal/entry/journal-document.js'
import { RATINGS_WORD } from '../../artifacts/ratings/ratings-marks.js'
import { markSaid, rowName } from '../../artifacts/ratings/ratings-words.js'
import type { PagesKept } from './journal-pages.js'
import { pagesWord } from './pages-words.js'

export const marksOf = (marks: readonly { word: string; mark: number }[]): PagesKept['marks'] => marks.length ? {
  name: RATINGS_WORD,
  of: RATING_MARKS,
  rows: marks.map(({ word, mark }) => ({ called: rowName(word, journalWord), mark, said: markSaid(word, mark, journalWord) })),
} : null

const flat = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-_\s]+/g, ' ')

const everyWay = (key: string): string[] => key ? journalWordsEverywhere(key) : []
/** What a key says in the hive's language, else what was written. */
const inWords = (key: string, written: string): string => (key && journalWord(key) !== key && journalWord(key)) || written

/** Everything an entry says, as a page: an answer its words leave out is
 *  written under them, so nothing it holds goes unseen. */
export function pageOf(said: Omit<JournalPostDocument, 'salt'>, called = ''): { readonly title: string; readonly words: string; readonly marks: PagesKept['marks'] } {
  const text = said.words?.text ?? ''
  const cigar = said.cigar ? [said.cigar.brand, said.cigar.line, said.cigar.vitola, said.cigar.wrapper, said.cigar.origin].filter((word): word is string => !!word) : called ? called.split(' ') : []
  const has = flat(text), unsaid = (word: string): boolean => !has.includes(flat(word))
  const more = Object.entries(said.aspects ?? {}).flatMap(([word, answers]) => {
    // An answer is kept by its id and written by its name, in whatever language it was written in.
    const left = answers.filter(id => [id, ...everyWay(choiceLabelKey(word, id as never))].every(unsaid))
    return left.length ? [`${inWords(`journal.post.aspect.${word}`, word)}: ${left.map(id => inWords(choiceLabelKey(word, id as never), id)).join(', ')}`] : []
  })
  if (said.setting) more.push(said.setting)
  if (said.minutes && !new RegExp(`(?<!\\d)${said.minutes}(?!\\d)`).test(text)) more.push(pagesWord('waiting.minutes', { count: said.minutes }))
  const named = cigar.some(unsaid) ? cigar.join(' ') : ''
  const first = text.split('\n').find(line => line.trim())?.trim() || cigar.join(' ')
  return {
    title: Array.from(first).slice(0, 60).join(''),
    words: [text, [named, ...more].filter(Boolean).join('\n')].filter(Boolean).join('\n\n'),
    marks: marksOf(Object.entries(said.ratings ?? {}).map(([word, mark]) => ({ word, mark }))),
  }
}
