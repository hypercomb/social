// revolucionstyle.com/decor/scene/pages/clips/clips-words.ts
//
// What a clip's sheet and a clip on the page say, in the hive's language;
// their own English where nobody has a word. The sentences are in
// words/words.json beside this file. A word the pages, the writing box or
// the picture frame already have is said by its key there, never written
// twice.

import { journalWord } from '../../../../journal/words/journal-words.js'
import PICTURE from '../../../artifacts/photo/words/words.json'
import WRITING from '../../writing/words/words.json'
import PAGES from '../words/words.json'
import OWN from './words/words.json'

const ENGLISH: Readonly<Record<string, string>> = { ...PICTURE.en, ...WRITING.en, ...PAGES.en, ...OWN.en }

const SHARED = {
  'undo': 'journal.pages.undo',
  'retry': 'journal.pages.again',
  'busy': 'journal.pages.waiting.busy',
  'done': 'journal.writing.done',
  'picture.large': 'journal.photo.refused.tooLarge',
  'picture.kind': 'journal.photo.refused.notPicture',
  'picture.unreadable': 'journal.photo.refused.unreadable',
  'picture.room': 'journal.photo.refused.noStore',
} as const

type Own<K> = K extends `journal.clips.${infer W}` ? W : never
export type ClipWord = Own<keyof typeof OWN.en> | keyof typeof SHARED

/** One of the clips' sentences, in the hive's language. */
export function clipWord(word: ClipWord, params?: Record<string, string | number>): string {
  const key = (SHARED as Record<string, string>)[word] ?? `journal.clips.${word}`
  const said = journalWord(key, params)
  if (said !== key) return said
  return (ENGLISH[key] ?? key)
    .replace(/\{([A-Za-z0-9_]+)\}/g, (all, name: string) => (params && name in params ? String(params[name]) : all))
}
