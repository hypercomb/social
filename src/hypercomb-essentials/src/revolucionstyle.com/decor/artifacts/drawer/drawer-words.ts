// revolucionstyle.com/decor/artifacts/drawer/drawer-words.ts
//
// THE DRAWER'S WORDS, AND NOTHING ELSE: what it is called, what it is, what
// a press on it does and how it turns its pages, so whatever shows or
// announces it says so in the participant's language. Its own fragment is
// words/words.json (CT8). What its label says is the participant's own,
// never a key.
//
// Pure: no library, no page, no store. What a key says in the participant's
// language is handed in (the scene's `t`, kit/scene.ts).

import { en as ENGLISH } from './words/words.json'

/** The keys the drawer is named and explained by, and what a press does. */
export const DRAWER_KEYS = Object.freeze({
  label: 'journal.drawer.label',
  hint: 'journal.drawer.hint',
  open: 'journal.drawer.open',
  shut: 'journal.drawer.shut',
  next: 'journal.drawer.next',
  previous: 'journal.drawer.previous',
} as const)

/** A word of the journal by its key: the scene's `t`. It answers the key
 *  itself when nobody has the word. */
export type DrawerSay = (key: string) => string

/** The English of a key, from the drawer's own fragment; the key where it has none. */
export const drawerEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** A key in the participant's language: the scene's word where it has one,
 *  else the drawer's own English. */
export function drawerWord(key: string, say?: DrawerSay): string {
  const said = say?.(key)
  return said && said !== key ? said : drawerEnglish(key)
}
