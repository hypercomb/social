// revolucionstyle.com/decor/artifacts/stamp/stamp-words.ts
//
// THE STAMP'S WORDS, AND NOTHING ELSE. Its fragment is words/words.json
// beside this file (CT8), in all fourteen locales; only the Words steward
// carries it into the catalogs.
//
//   journal.stamp.label / hint        what it is called; what a press does
//   journal.stamp.title               the card's question: who can read this
//   journal.stamp.reach.<reach>       the three reaches (D-30), and `public`,
//                                     what published is called where the
//                                     journal is also in a community
//   journal.stamp.said.<reach>        who can read it at that reach; `apart`
//                                     is the circle's while no room is joined
//   journal.stamp.others.one/other    how many others wrote about this cigar
//   journal.stamp.prompt/busy/taking  what a press does now
//   journal.stamp.ask.<step>          what to do now: `open` the card, `choose`
//                                     a reach, `take` a post back by its seal,
//                                     or press for `only` me to take it back
//   journal.stamp.posted/unposted     where the entry stands: posted at a
//                                     reach, or nowhere (only me)
//   journal.stamp.posted-published    posted to the published journal, said
//                                     alone (the reach is the posting)
//   journal.stamp.failed/unheard      a press that posted nothing, and why
//   journal.stamp.stays               a post stays until it is taken back
//   journal.stamp.chosen              said after the chosen reach, aloud
//   journal.stamp.wood.<wood>         its handle, as its tile's settings say it
//   journal.stamp.act.<act>           what a press does, by name (DecorAct)
//
// A word is asked of the scene first where there is one (its `t`), then of
// the journal's words (`journalWord`: the shell's catalogs, then the
// module's), and of this fragment's English when nobody has it yet.

import { journalWord } from '../../../journal/words/journal-words.js'
import type { StampReach, StampSay } from './stamp-press.js'
import { en as ENGLISH } from './words/words.json'

/** Every key the stamp says, but the card's (stamp-press.ts STAMP_CARD_KEYS). */
export const STAMP_KEYS = Object.freeze({
  label: 'journal.stamp.label',
  short: 'journal.stamp.short',
  hint: 'journal.stamp.hint',
  wood: (wood: string): string => `journal.stamp.wood.${wood}`,
  open: 'journal.stamp.act.open',
  close: 'journal.stamp.act.close',
  choose: (reach: StampReach): string => `journal.stamp.act.choose.${reach}`,
  post: 'journal.stamp.act.post',
  take: 'journal.stamp.act.take',
})

const english: Readonly<Record<string, string>> = ENGLISH

/** `{token}`s filled from `params`; a token with no value is left as it is. */
const fill = (text: string, params?: Readonly<Record<string, string | number>>): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : whole)) : text

/** The English of a key; with a count, its `.one` or `.other`, as the
 *  language service picks them. The key itself where the fragment lacks it. */
export const stampEnglish: StampSay = (key, params) => {
  const count = params?.['count']
  const plural = typeof count === 'number'
    ? (count === 1 && english[`${key}.one`] !== undefined ? english[`${key}.one`] : english[`${key}.other`])
    : undefined
  const text = plural ?? english[key]
  return text === undefined ? key : fill(text, params)
}

/** A key in the hive's language: the scene's word where it has one, then
 *  the journal's, then this fragment's English. Never a bare key. */
export function stampWord(key: string, params?: Readonly<Record<string, string | number>>, ask?: StampSay): string {
  const asked = (say: StampSay | undefined): string | undefined => {
    if (!say) return undefined
    try {
      const said = say(key, params)
      return typeof said === 'string' && said && said !== key ? said : undefined
    } catch {
      return undefined
    }
  }
  return asked(ask) ?? asked((k, p) => journalWord(k, p ? { ...p } : undefined)) ?? stampEnglish(key, params)
}
