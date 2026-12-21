// revolucionstyle.com/journal/post/journal-post-words.ts
//
// HOW THE PHONE POST PAGE SAYS A WORD (CT8). Every sentence the page shows is
// a key under `journal.post.` in this directory's fragment (words/words.json),
// read through `journalWord`, with this fragment's own English where no
// language service answers (a visitor door whose catalogs are older than the
// package): the rule offer/journal-form.ts `offerWord` keeps.
//
// Two kinds of key are made from data, never listed in code:
//
//   · an aspect's or a rating's label, `journal.post.aspect.<word>` and
//     `journal.post.rating.<word>`, for the words the form offers. A word the
//     fragment has no label for (a form may offer any journal word) is shown
//     as the word itself, spelled for reading: `cut-style` reads "Cut style".
//   · a refusal from the entry's own reader (`journal.refusal.<code>`,
//     `journal.cigar.refusal.<code>`), whose sentences belong to the entry and
//     cigar fragments. One that does not answer falls back to this page's own.
//
// Pure. It registers nothing.

import { journalWord } from '../words/journal-words.js'
import { en as ENGLISH } from './words/words.json'

/** Every word this page says, by its key. */
export type PostWordKey = keyof typeof ENGLISH

const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

const own = ENGLISH as Readonly<Record<string, string>>

/** The page's word for a key, in the language the hive is speaking; this fragment's English where none answers. */
export function postWord(key: PostWordKey, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  return said !== key ? said : fill(ENGLISH[key], params)
}

/** A machine word read aloud: `cut-style` is "Cut style". */
export const spelledWord = (word: string): string => {
  const words = String(word ?? '').replace(/-/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The label of an aspect or a rating word the form offers: its sentence when the fragment has one, else the word spelled. */
export function postLabel(kind: 'aspect' | 'rating', word: string): string {
  const key = `journal.post.${kind}.${word}`
  const said = journalWord(key)
  if (said !== key) return said
  return Object.hasOwn(own, key) ? own[key] as string : spelledWord(word)
}

/** A sentence another fragment owns (an entry's or a cigar's refusal), or `fallback` when no language service knows it. */
export function borrowedWord(key: string, params: Readonly<Record<string, string | number>>, fallback: string): string {
  const said = journalWord(key, { ...params })
  return said !== key ? said : fallback
}
