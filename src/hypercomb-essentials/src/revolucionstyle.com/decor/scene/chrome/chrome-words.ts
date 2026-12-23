// revolucionstyle.com/decor/scene/chrome/chrome-words.ts
//
// WHAT THE FRAME SAYS (CT8). Every word the frame shows is a key under
// `journal.chrome.`, written in this directory's fragment (words/words.json)
// in all fourteen locales, and asked for through `journalWord`, so where the
// words live is settled once, in journal/words.
//
// Where no language service is there at all (a spec, a page that starts the
// scene with no hive), the provider's answer would be the key itself. The
// frame says its English instead, read from the same fragment: nothing is
// written twice, and a participant never reads `journal.chrome.leave`.
//
// Only the fragment's English is imported, and by name: the bundler keeps
// that one locale and drops the other thirteen, so the module does not carry
// every language's words a second time beside the catalogs. Reading a
// fragment is not moving a word out of it (assemble-words.mjs): nothing here
// copies one.

import { journalWord } from '../../../journal/words/journal-words.js'
import { en as ENGLISH } from './words/words.json'

/** Every word the frame says, by its key. */
export type ChromeWordKey = keyof typeof ENGLISH

/** A text's `{token}`s filled from the params given; a token with no param stays as written. */
const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/** The frame's word for a key, in the language the hive is speaking. */
export function chromeWord(key: ChromeWordKey, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  return said !== key ? said : fill(ENGLISH[key], params)
}

/**
 * A text with one `{token}` in it, in the language the hive is speaking,
 * cut where the token stands: what comes before it and what after. The
 * frame shows a command the participant must type in its own type, so the
 * sentence around it is asked for with the token left in place.
 */
export function chromeWordAround(key: ChromeWordKey, token: string): readonly [string, string] {
  const marker = `{${token}}`
  const said = chromeWord(key, { [token]: marker })
  const at = said.indexOf(marker)
  return at < 0 ? [said, ''] : [said.slice(0, at), said.slice(at + marker.length)]
}
