// revolucionstyle.com/journal/flat/flat-journal-words.ts
//
// HOW THE FLAT JOURNAL SAYS A WORD (CT8). Every sentence the page shows is a
// key under `journal.flat.` in this directory's fragment (words/words.json),
// read through `journalWord`, with this fragment's own English where no
// language service answers (a door whose catalogs are older than the
// package): the rule offer/journal-form.ts `offerWord` and
// post/journal-post-words.ts `postWord` keep.
//
// A word another fragment owns (the journal's name, a rating's label, a
// cigar source, an entry's refusal) is BORROWED: asked by its own key, with a
// fallback said here, never copied into this fragment (a key belongs to one
// fragment).
//
// Pure. It registers nothing.

import { journalWord } from '../words/journal-words.js'
import { en as ENGLISH } from './words/words.json'

/** Every word this page says, by its key (plural keys by their stem). */
export type FlatWordKey = keyof typeof ENGLISH | FlatPluralKey
/** The keys said with a count: `<stem>.one` and `<stem>.other` in the fragment. */
export type FlatPluralKey = 'journal.flat.minutes.count' | 'journal.flat.photos.count'

/** How a word is said: the journal's own, or one handed in by a spec. */
export type FlatSay = (key: string, params?: Record<string, string | number>) => string

const own = ENGLISH as Readonly<Record<string, string>>

const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/** This fragment's English for a key, its plural chosen by `count` as the language service chooses it. */
export function flatEnglish(key: string, params?: Record<string, string | number>): string {
  const count = params?.['count']
  const plural = typeof count === 'number' ? own[`${key}.${count === 1 ? 'one' : 'other'}`] : undefined
  const text = plural ?? own[key]
  return text === undefined ? key : fill(text, params)
}

/** The page's word for a key, in the language the hive is speaking; this fragment's English where none answers. */
export const flatWord: FlatSay = (key, params) => {
  const said = journalWord(key, params)
  return said !== key ? said : flatEnglish(key, params)
}

/** A machine word read aloud: `cut-style` is "Cut style". */
export const spelled = (word: string): string => {
  const words = String(word ?? '').replace(/[-_]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** A word another fragment owns, or `fallback` when no language service knows it. */
export function borrowed(say: FlatSay, key: string, fallback: string, params?: Record<string, string | number>): string {
  const said = say(key, params)
  return said && said !== key ? said : fallback
}
