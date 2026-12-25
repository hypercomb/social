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

/** How another app laid on these pages says a word: undefined, the journal's own is said. */
export type PagesVoice = (key: string, params?: Record<string, string | number>) => string | undefined

// ANOTHER APP ON THE SAME PAGES (celebration/). The pages are one artifact
// used in more than one place; what differs is the things a page can say and
// a few of the words around them. While that app's pages are up it is asked
// first, by the journal's own key. One voice at a time: the pages take the
// whole surface, so two apps are never read together.
let voice: PagesVoice | null = null

/** Speak for the pages until the answer is called. A later voice is not taken down by an earlier one's leaving. */
export function pagesVoice(next: PagesVoice): () => void {
  voice = next
  return () => { if (voice === next) voice = null }
}

const voiced = (key: string, params?: Record<string, string | number>): string | undefined => {
  try { return voice?.(key, params) } catch { return undefined }
}

/** What the chat asks about a part: its own question where there is one, else the part by name. */
export function pagesQuestion(name: string, part: string): string {
  const key = `journal.pages.question.${name}`
  const own = voiced(key, { part })
  if (own !== undefined) return own
  const said = journalWord(key)
  return said !== key ? said : ENGLISH[key] ?? pagesWord('chat.ask', { part })
}

export function pagesWord(word: PagesWord, params?: Record<string, string | number>): string {
  const key = (SHARED as Record<string, string>)[word] ?? `journal.pages.${word}`
  const own = voiced(key, params)
  if (own !== undefined) return own
  const said = journalWord(key, params)
  if (said !== key) return said
  return (ENGLISH[key] ?? key)
    .replace(/\{([A-Za-z0-9_]+)\}/g, (all, name: string) => (params && name in params ? String(params[name]) : all))
}
