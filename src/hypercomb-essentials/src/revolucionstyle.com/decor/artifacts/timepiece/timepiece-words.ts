// revolucionstyle.com/decor/artifacts/timepiece/timepiece-words.ts
//
// THE TIMEPIECE'S WORDS, AND NOTHING ELSE: what it is called, what a press
// does, the line it writes on the sheet ("Burn time"), how a burn time reads
// ("1 h 15 min"), what each act is called, how each dial reads, and how it
// stands ("timing, 0:42 so far"), so whatever shows or announces it says so
// in the participant's language. Its own fragment is words/words.json (CT8).
//
// And the burn times it offers the sheet when nothing was timed: a STARTER
// LIST (burn-starter.json, CT6), values with stable ids that keep the number
// (`burn-75`), read through the same reader every list is (`starterListOf`).
// Each reads in words from its number (`burnWords`), so no label is kept
// per answer.
//
// Pure: no library, no page, no store. What a key says in the participant's
// language is handed in (the scene's `t`, kit/scene.ts).

import { starterListOf, type StarterList } from '../../../journal/choices/choice-list.js'
import STARTER from './burn-starter.json'
import { en as ENGLISH } from './words/words.json'
import { burnMinutesOf, readout, type TimepieceSpan } from './timepiece-clock.js'

/** The word the timepiece answers to: the aspect it carries, and its list. */
export const TIMEPIECE_WORD = 'timepiece'

/** The timepiece's starter list, checked; it throws when the resource is not
 *  one, or names an answer that is no burn time. */
export function burnStarter(raw: unknown = STARTER): StarterList {
  const list = starterListOf(raw, TIMEPIECE_WORD)
  if (!list || !list.values.length || list.values.some(value => !burnMinutesOf(value.id))) {
    throw new Error('the timepiece\'s starter list is not a sound list of burn times')
  }
  return list
}

/** The burn times offered when nothing was timed, in minutes, in the order
 *  the starter list offers them: what most smokes come to. Starting points
 *  only; the shared lists add what people wrote. */
export const BURN_STARTERS: readonly number[] = Object.freeze(burnStarter().values.map(value => burnMinutesOf(value.id)))

/** The keys the timepiece is named, explained and printed by. */
export const TIMEPIECE_KEYS = Object.freeze({
  label: 'journal.timepiece.label',
  hint: 'journal.timepiece.hint',
  /** The word its line on the sheet opens with. */
  part: 'journal.timepiece.part',
  /** The word printed on its face, under the burn time. */
  face: 'journal.timepiece.face',
} as const)

/** What a press on it does, by name (kit/decor.ts `DecorAct`). */
export const TIMEPIECE_ACTS = ['start', 'stop', 'reset', 'write'] as const
export type TimepieceActName = (typeof TIMEPIECE_ACTS)[number]

/** The key an act is called by: `journal.timepiece.act.start`. */
export const timepieceActKey = (act: TimepieceActName): string => `journal.timepiece.act.${act}`

/** The key a dial is described by: `journal.timepiece.span.hour`. */
export const timepieceSpanKey = (span: TimepieceSpan): string => `journal.timepiece.span.${span}`

/** The keys a burn time is said by, with `{hours}` and `{minutes}`. */
export const BURN_KEYS = Object.freeze({
  minutes: 'journal.timepiece.burn.minutes',
  hours: 'journal.timepiece.burn.hours',
  both: 'journal.timepiece.burn.both',
} as const)

/** The keys how it stands is said by, with `{time}`. */
export const STATE_KEYS = Object.freeze({
  zero: 'journal.timepiece.state.zero',
  running: 'journal.timepiece.state.running',
  stopped: 'journal.timepiece.state.stopped',
} as const)

/** A word of the journal by its key, with its holes filled: the scene's `t`.
 *  It answers the key itself when nobody has the word. */
export type TimepieceSay = (key: string, params?: Record<string, string | number>) => string

/** The English of a key, from the timepiece's own fragment; the key where it has none. */
export const timepieceEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** Fill `{token}` holes from `params`; a hole with nothing for it stays as written. */
const filled = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{(\w+)\}/g, (hole, token: string) => (Object.hasOwn(params, token) ? String(params[token]) : hole)) : text

/** A key in the participant's language: the scene's word where it has one,
 *  else the timepiece's own English, its holes filled either way. */
export function timepieceWord(key: string, say?: TimepieceSay, params?: Record<string, string | number>): string {
  const said = say?.(key, params)
  return said && said !== key ? said : filled(timepieceEnglish(key), params)
}

/** A burn time in words: `45 min`, `1 h`, `1 h 15 min`. */
export function burnWords(minutes: number, say?: TimepieceSay): string {
  const whole = Math.max(0, Math.round(Number.isFinite(minutes) ? minutes : 0))
  const hours = Math.floor(whole / 60), rest = whole % 60
  if (!hours) return timepieceWord(BURN_KEYS.minutes, say, { minutes: rest })
  if (!rest) return timepieceWord(BURN_KEYS.hours, say, { hours })
  return timepieceWord(BURN_KEYS.both, say, { hours, minutes: rest })
}

/** How it stands, in words, for whatever announces it: at nought, timing
 *  and how long so far, or stopped and at what. */
export function timepieceDescribed(state: { readonly running: boolean; readonly minutes: number }, say?: TimepieceSay): string {
  if (state.running) return timepieceWord(STATE_KEYS.running, say, { time: readout(state.minutes) })
  if (state.minutes <= 0) return timepieceWord(STATE_KEYS.zero, say)
  return timepieceWord(STATE_KEYS.stopped, say, { time: readout(state.minutes) })
}
