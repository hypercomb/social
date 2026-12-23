// revolucionstyle.com/decor/artifacts/scroll/scroll-words.ts
//
// THE SCROLL'S WORDS, from its own fragment (words/words.json). Pure: what
// the participant's language says is handed in (the scene's `t`), and where
// nobody has a word, the fragment's English answers. Never the bare key.

import { en as ENGLISH } from './words/words.json'

/** Every key the scroll says. */
export const SCROLL_KEYS = {
  label: 'journal.scroll.label',
  hint: 'journal.scroll.hint',
  folio: 'journal.scroll.folio',
} as const

/** A word of the journal by its key, in the participant's language: the
 *  scene's `t` (kit/scene.ts). It answers the key itself when nobody has it. */
export type ScrollSay = (key: string, params?: Record<string, string | number>) => string

const fill = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, token: string) => (Object.hasOwn(params, token) ? String(params[token]) : whole)) : text

/** A key in the participant's language, else the scroll's own English. */
export function scrollWord(key: string, params?: Record<string, string | number>, say?: ScrollSay): string {
  const said = say?.(key, params)
  if (said && said !== key) return said
  const english = (ENGLISH as Record<string, string>)[key]
  return english === undefined ? key : fill(english, params)
}
