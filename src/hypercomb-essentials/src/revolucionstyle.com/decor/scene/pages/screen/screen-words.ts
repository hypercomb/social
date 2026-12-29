// revolucionstyle.com/decor/scene/pages/screen/screen-words.ts
//
// WHAT THE JOURNAL SCREEN SAYS, in the hive's language; its own English where
// nobody has a word. Three sentences are its own (words/words.json beside
// this file: where one is among the entries, the reader's own entry of this
// cigar, the whole smoke's heading). Every other one the journal already has,
// and is said by its key, never written twice: which key says what is data
// (screen-rules.json `said`). The bar's three kinds that are clips are said
// by the clips' own words (../clips/words/words.json), which are read here
// for their English too.

import { journalWord } from '../../../../journal/words/journal-words.js'
import { isThird } from '../../../../journal/thirds/page-thirds.js'
import THIRDS from '../../../../journal/thirds/words/words.json'
import { pointSaid } from '../../../../journal/timeline/smoke-points.js'
import TIMELINE_DATA from '../../../../journal/timeline/timeline.json'
import TIMELINE from '../../../../journal/timeline/words/words.json'
import CLIPS from '../clips/words/words.json'
import PAGES from '../words/words.json'
import RULES from './screen-rules.json'
import OWN from './words/words.json'

const ENGLISH: Readonly<Record<string, string>> = { ...THIRDS.en, ...TIMELINE.en, ...PAGES.en, ...CLIPS.en, ...OWN.en }

export type ScreenWord = Exclude<keyof typeof RULES.said, 'third'>

/** What a key says; the key itself where nothing says it. */
export function screenKeySaid(key: string, params?: Readonly<Record<string, string | number>>): string {
  const said = journalWord(key, params as Record<string, string | number> | undefined)
  if (said !== key) return said
  return (ENGLISH[key] ?? key)
    .replace(/\{([A-Za-z0-9_]+)\}/g, (all, name: string) => (params && name in params ? String(params[name]) : all))
}

/** One of the screen's sentences. */
export const screenWord = (word: ScreenWord, params?: Readonly<Record<string, string | number>>): string =>
  screenKeySaid(RULES.said[word], params)

/** A third's heading, by its id; the id itself where nobody has a word for it. */
export function thirdSaid(third: string): string {
  const key = `${RULES.said.third}${third}`
  const said = screenKeySaid(key)
  return said === key ? third : said
}

const JOINS: readonly string[] = TIMELINE_DATA.joins
const MEASURES = TIMELINE_DATA.measures

/**
 * A point's heading, as the screen says it. A third is said as the screen
 * says a third. A smoker's own word with its measure ("The band came off,
 * 60%") is shown as written: nobody has another word for it. Any other (a
 * named point, a measure by itself) is said in the hive's language, so
 * "25 min" written in one language is read in another.
 */
export function pointHeading(point: { readonly id: string; readonly said?: string | null }): string {
  if (isThird(point.id)) return thirdSaid(point.id)
  const written = point.said?.trim() ?? ''
  if (written && JOINS.some(join => written.includes(join))) return written
  return pointSaid(point.id) ?? (written || point.id)
}

/**
 * A place of the smoke that is on no point, as it is said: in minutes where
 * the entry's burn time is known (`minutes`), of `total`; else in percent.
 */
export function placeSaid(t: number, how: { readonly minutes?: number | null; readonly total?: number } = {}): string {
  const at = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0))
  const known = typeof how.minutes === 'number' && how.minutes > 0
  const of = typeof how.total === 'number' && how.total > 0 ? how.total : how.minutes ?? 0
  const id = known && of > 0 ? `${MEASURES.minutes.id}${Math.round(at * of)}` : `${MEASURES.percent.id}${Math.round(at * 100)}`
  return pointSaid(id) ?? ''
}

/**
 * How many letters of their own size a line of the words holds at the most, in a language: a hand is wide, an upright
 * face narrower, and a script whose letters join narrower still. No line is over 66 letters in any of them.
 */
export function proseMeasure(language: string): number {
  const own = (RULES.measure.of as Readonly<Record<string, number>>)[language.toLowerCase().split('-')[0]!]
  return own ?? (uprightHand(language) ? RULES.measure.upright : RULES.measure.hand)
}

/** Whether a language's hand is never slanted by machine: it is set upright, in the reading face. */
export const uprightHand = (language: string): boolean => RULES.upright.includes(language.toLowerCase().split('-')[0]!)
