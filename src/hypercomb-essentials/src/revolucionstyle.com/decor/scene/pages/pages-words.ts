// revolucionstyle.com/decor/scene/pages/pages-words.ts
//
// What the views at phone width say, in the hive's language; their own
// English where nobody has a word. The words the writing box already has
// (words/words.json beside it) are said by its keys, never written twice.

import { journalWord } from '../../../journal/words/journal-words.js'
import WRITING from '../writing/words/words.json'
import OWN from './words/words.json'

const ENGLISH: Readonly<Record<string, string>> = { ...OWN.en, ...WRITING.en }

const SHARED = {
  journal: 'journal.writing.called',
  add: 'journal.writing.rail',
  answers: 'journal.writing.offered',
  up: 'journal.writing.line-up',
  down: 'journal.writing.line-down',
  done: 'journal.writing.done',
} as const

type Own<K> = K extends `journal.pages.${infer W}` ? W : never
export type PagesWord = Own<keyof typeof OWN.en> | keyof typeof SHARED

/** What the chat asks about a part: its own question where there is one, else the part by name. */
export function pagesQuestion(name: string, part: string): string {
  const key = `journal.pages.question.${name}`
  const said = journalWord(key)
  return said !== key ? said : ENGLISH[key] ?? pagesWord('chat.ask', { part })
}

export function pagesWord(word: PagesWord, params?: Record<string, string | number>): string {
  const key = (SHARED as Record<string, string>)[word] ?? `journal.pages.${word}`
  const said = journalWord(key, params)
  if (said !== key) return said
  return (ENGLISH[key] ?? key)
    .replace(/\{([A-Za-z0-9_]+)\}/g, (all, name: string) => (params && name in params ? String(params[name]) : all))
}
