// revolucionstyle.com/journal/kin/stats/journal-numbers-said.ts
//
// HOW THE NUMBERS ARE SAID (W3-06). A journal's numbers and favourites as
// lines a person reads: each line is a key of this package's own fragment
// (words/words.json, CT8) and what fills its holes. Whoever shows them (a
// card, the flat journal, a slip) puts each line through the journal's words
// (`journalWord(line.key, line.params)`) and draws it its own way; nothing
// here draws, and no surface needs words of its own to show a number.
//
// A NUMBER IS NEVER SHOWN AS A SIGNATURE. The record names a cigar and a kept
// room by signature and a starter answer by its id. What each is called comes
// from the caller (`NumbersNames`), who already resolves them for its own
// surface: the catalog for a cigar, the choice lists for an answer, the
// artifact's words for a rating. A cigar or kept room the caller has no name
// for is left out of the lines, never printed as hex; a word with no name is
// said as the word itself.
//
// Days and means are formatted here by the platform's own formats for the
// reader's locale, so no number format is a word of ours. That makes these
// lines a matter of where the reader stands, which is why none of this is in
// the record.
//
// Pure: no DOM, no storage, no IoC. It exports and never registers.

import { JOURNAL_LIMITS } from '../../entry/journal-document.js'
import { favouritesOf, meanMark, type JournalNumbers } from './journal-numbers.js'

/** Every key the numbers are said by. All of them are in words/words.json; a `count` in a line's params picks `.one` or `.other`. */
export const NUMBERS_KEYS = Object.freeze({
  title: 'journal.stats.title',
  none: 'journal.stats.none',
  entries: 'journal.stats.entries',
  since: 'journal.stats.since',
  cigars: 'journal.stats.cigars',
  burnedMinutes: 'journal.stats.burned.minutes',
  burnedHours: 'journal.stats.burned.hours',
  burnAverage: 'journal.stats.burn.average',
  burnLongest: 'journal.stats.burn.longest',
  rating: 'journal.stats.rating',
  written: 'journal.stats.written',
  photos: 'journal.stats.photos',
  unread: 'journal.stats.unread',
  favourites: 'journal.stats.favourites.title',
  favouriteCigars: 'journal.stats.favourites.cigars',
  favouriteAspect: 'journal.stats.favourites.aspect',
  favouriteSettings: 'journal.stats.favourites.settings',
  times: 'journal.stats.times',
} as const)

/** The keys said with a `count`, which the words carry as `.one` and `.other`. */
export const NUMBERS_COUNTED_KEYS: readonly string[] = Object.freeze([
  NUMBERS_KEYS.entries, NUMBERS_KEYS.cigars, NUMBERS_KEYS.written, NUMBERS_KEYS.photos, NUMBERS_KEYS.unread, NUMBERS_KEYS.times,
])

/** One line: a key of the journal's words, and what fills its holes. */
export interface NumbersLine {
  readonly key: string
  readonly params: Readonly<Record<string, string | number>>
}

/** What things are called, as the caller's own surface resolves them. Every part may be missing. */
export interface NumbersNames {
  /** The reader's language, for days and means. */
  readonly locale?: string
  /** The reader's time zone, for the day a journal began. The platform's own when absent. */
  readonly timeZone?: string
  /** A cigar by its record's signature; empty when it is not known here. */
  readonly cigar?: (signature: string) => string
  /** A rating word. */
  readonly rating?: (word: string) => string
  /** An aspect word. */
  readonly aspect?: (word: string) => string
  /** An answer under an aspect word, from what an entry stores. */
  readonly answer?: (word: string, stored: string) => string
  /** A room: a setting's word, or a kept setting's record by signature. */
  readonly setting?: (setting: string) => string
  /** How many favourites each list shows. */
  readonly top?: number
}

/** One list of favourites under its heading. */
export interface FavouriteSection {
  readonly of: 'cigars' | 'aspect' | 'settings'
  /** The aspect word, for `of: 'aspect'`. */
  readonly word?: string
  readonly heading: NumbersLine
  readonly lines: readonly NumbersLine[]
}

const SIG = /^[0-9a-f]{64}$/
const line = (key: string, params: Record<string, string | number> = {}): NumbersLine => Object.freeze({ key, params: Object.freeze(params) })

const named = (name: ((...args: string[]) => string) | undefined, fallback: string, ...args: string[]): string => {
  let said = ''
  try { said = name?.(...args) ?? '' } catch { said = '' }
  return typeof said === 'string' && said.trim() ? said.trim() : fallback
}

/** A formatter for the reader's locale; the platform's default where the locale is not one it knows. */
const inLocale = <T>(make: (locale?: string) => T, locale?: string): T => {
  try { return make(locale) } catch { return make(undefined) }
}

/**
 * A journal's numbers, as lines in the order a person reads them: how many
 * smokes and since when, how many cigars, the burn time, each rating's mean,
 * the sheets written and the pictures taken. A figure of nothing is not a
 * line. `unheld` is how many entries could not be reached (the answer's
 * `unheld`); with the numbers' own `refused` it is said last, or alone when
 * no entry could be read at all.
 */
export function numbersLines(numbers: JournalNumbers, names: NumbersNames = {}, unheld = 0): NumbersLine[] {
  const lines: NumbersLine[] = []
  const unread = numbers.refused + (Number.isSafeInteger(unheld) && unheld > 0 ? unheld : 0)
  if (numbers.entries === 0) {
    // An entry that could not be read is still an entry: "nothing yet" is said only of a journal that has none.
    lines.push(unread > 0 ? line(NUMBERS_KEYS.unread, { count: unread }) : line(NUMBERS_KEYS.none))
    return lines
  }
  lines.push(line(NUMBERS_KEYS.entries, { count: numbers.entries }))
  if (numbers.first !== undefined) {
    const day = inLocale(locale => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', ...(names.timeZone ? { timeZone: names.timeZone } : {}) }), names.locale)
    lines.push(line(NUMBERS_KEYS.since, { day: day.format(new Date(numbers.first * 1000)) }))
  }
  if (numbers.cigars.length) lines.push(line(NUMBERS_KEYS.cigars, { count: numbers.cigars.length }))

  const { timed, total, longest } = numbers.minutes
  if (timed > 0) {
    lines.push(total < 60
      ? line(NUMBERS_KEYS.burnedMinutes, { minutes: total })
      : line(NUMBERS_KEYS.burnedHours, { hours: Math.floor(total / 60), minutes: total % 60 }))
    lines.push(line(NUMBERS_KEYS.burnAverage, { minutes: Math.round(total / timed) }))
    // With one timed smoke the longest is the only one, and says nothing more.
    if (timed > 1) lines.push(line(NUMBERS_KEYS.burnLongest, { minutes: longest }))
  }

  const mean = inLocale(locale => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), names.locale)
  for (const rating of numbers.ratings) {
    const value = meanMark(rating)
    if (value === null) continue
    lines.push(line(NUMBERS_KEYS.rating, { part: named(names.rating, rating.word, rating.word), mean: mean.format(value), most: JOURNAL_LIMITS.rating }))
  }

  if (numbers.written > 0) lines.push(line(NUMBERS_KEYS.written, { count: numbers.written }))
  if (numbers.photos > 0) lines.push(line(NUMBERS_KEYS.photos, { count: numbers.photos }))
  if (unread > 0) lines.push(line(NUMBERS_KEYS.unread, { count: unread }))
  return lines
}

/**
 * A journal's favourites, as headed lists: the cigars returned to, then each
 * aspect's answers given most (in word order), then the rooms written in.
 * Each line says the thing and how often. A list with nothing a person can
 * be told is left out, so no heading stands over nothing.
 */
export function favouriteSections(numbers: JournalNumbers, names: NumbersNames = {}): FavouriteSection[] {
  const favourites = favouritesOf(numbers, names.top)
  const sections: FavouriteSection[] = []
  const times = (name: string, count: number): NumbersLine => line(NUMBERS_KEYS.times, { name, count })

  const cigars = favourites.cigars
    .map(cigar => ({ name: named(names.cigar, '', cigar.cigar), count: cigar.smoked }))
    .filter(cigar => cigar.name)
    .map(cigar => times(cigar.name, cigar.count))
  if (cigars.length) sections.push({ of: 'cigars', heading: line(NUMBERS_KEYS.favouriteCigars), lines: cigars })

  for (const aspect of favourites.aspects) {
    const answers = aspect.answers.map(answer => times(named(names.answer, answer.stored, aspect.word, answer.stored), answer.said))
    if (!answers.length) continue
    sections.push({
      of: 'aspect',
      word: aspect.word,
      heading: line(NUMBERS_KEYS.favouriteAspect, { part: named(names.aspect, aspect.word, aspect.word) }),
      lines: answers,
    })
  }

  const settings = favourites.settings
    // A kept room is a record's signature: said only when the caller knows its name.
    .map(setting => ({ name: named(names.setting, SIG.test(setting.setting) ? '' : setting.setting, setting.setting), count: setting.entries }))
    .filter(setting => setting.name)
    .map(setting => times(setting.name, setting.count))
  if (settings.length) sections.push({ of: 'settings', heading: line(NUMBERS_KEYS.favouriteSettings), lines: settings })

  return sections
}
