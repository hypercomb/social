// revolucionstyle.com/decor/artifacts/cigar/cigar-told.ts
//
// WHAT THE ENTRY TELLS THE CIGAR, AS NUMBERS (D-54). Each answer of a smoke
// changes this one cigar: how it burned, how it was lit and cut, how it
// drew, how strong it was, what it tasted of, the moment, how long it lasted
// and the marks it was given.
//
// WHICH ANSWER DOES WHAT IS DATA: cigar-told.json, word -> answer -> plain
// numbers. This file reads it and turns everything an entry holds into one
// frozen record of numbers; the shapes, the paint and the smoke are drawn
// from that record and know no answer by name. An answer the table does not
// hold adds nothing.
//
//   burn       tooth nick step round  the burn line's own shape, and the char
//              run proud torn         along it (cigar-burn.ts says what each is)
//              char sear relit
//              crisp dead             how steady its thread of fire is, and how
//                                     much of the ember has gone out
//   light      soot flare             how far the char reaches and how wide the
//                                     fire opens, x today's
//              smudge patch toast     soot smeared on, one burnt side, a neat ring
//   draw       much wide              how many motes, how wide each, x today's
//   strength   thick dark deep        how dense and how dark the smoke is, how
//                                     deep the ember's colour
//              ember                  how brightly the ember answers, x today's
//   cut        cut                    how its head was cut
//   flavour    hue                    a tint of smoke, one for each family told
//   moment     like -> air warm dim   its own light: how much, cool to amber,
//                                     and how low the light it sits in
//   rating     gilt                   how the band's gold catches the light,
//                                     dulled under nought
//   minutes                           how much of what can burn has burned
//   burnt                             where in its smoke it is seen (`smoked`):
//                                     told by whoever shows one place of the
//                                     smoke's timeline, never by an answer;
//                                     the last of it is its nub, and a band
//                                     the burn has come near is off
//   wrapper    leaf                   the leaf of the set it wears (kit/parts/leaf)
//              rough shine tooth      over what that leaf's own maps say: added
//                                     to how rough it is, x how much of the light
//                                     it gives back, x how its grain stands near
//
// THE WRAPPER IS READ BY ITSELF (`wrap`), never laid among the numbers above:
// its `tooth` is the leaf's, the burn's is the line's. A wrapper said with one
// of its stops is that stop, as a burn is; with more than one wrapper said, the
// last. One nobody says is no leaf at all: the plain cigar, as it comes.
//
// AN ANSWER AT ONE OF ITS STOPS (D-56, journal/choices/choice-tuning.json: a
// canoe caught early, one that ran right down). A stop's row says only what it
// changes of its answer's, and is read over it. An entry holds the answer and
// its stop; the two together are the stop, never the sum of both.
//
// NO TWO BURN ALIKE. `seed` is the entry's own whole second (the word `when`)
// with how it burned: the same entry burns the same on every device, and a
// stop moves nothing but how much. Nobody saying when, it is one seed for all.
// The number is the entry's own seed (kit/entry-seed.ts), of its burn.
//
// NO TWO LEAVES LIE ALIKE. `wrap.seed` is the same entry's seed, of its
// wrapper: it turns the leaf round the roll, moves it along and winds it one
// way or the other (cigar-leaf.ts). A stop moves none of that.
//
// SEVERAL ANSWERS. Within one word, every answer pulls from the plain value
// and the furthest pull each way counts once: canoed and wavy is both,
// tight and loose meet in the middle. Between words the numbers that are
// times today's multiply, the others add.
//
// ONE PLACE OF THE SMOKE (jwize 2026-12-25: "all the properties and the
// visuals obviously should reflect any changes at that moment"). Whoever shows
// one place of the smoke's timeline tells, under the timeline's own word
// (journal/timeline `BURNT_WORD`), how much of what can burn had burned by
// then: a share of what the whole smoke burns (`smokes`, the timeline's own
// end: ALONG ITS TIMELINE THE WHOLE SMOKE IS THE WHOLE CIGAR, from the light
// to its nub, whatever its minutes; they say where a minutes heading lies and
// nothing of how far it burns). Here it is `smoked`, how far through its
// smoke the cigar is seen: 0 freshly lit, 1 its nub (`smoked.nub`).
// It is counted in a few steps (cigar-told.json `smoked`), so places near
// each other are one shape of the cigar. Nobody telling it, `smoked` is null
// and every number is the whole smoke's, as it always was.
//
// Pure. No scene, no renderer, nothing written.

import type { DecorValue } from '../../kit/decor.js'
import { entrySeed } from '../../kit/entry-seed.js'
import { foldValue } from '../../../cigar/cigar-words.js'
import { choiceGroupKey, choiceLabelKey, starterValueOf } from '../../../journal/choices/choice-list.js'
import { tunedAnswer } from '../../../journal/choices/choice-tuning.js'
import { RATINGS_DRAFT_PREFIX, markOf } from '../../../journal/marks/rating-marks.js'
import { BANDS_OFF_WORD, BURNT_WORD, POINT_BURNT_END } from '../../../journal/timeline/smoke-points.js'
import { journalWordsEverywhere } from '../../../journal/words/journal-words.js'
import { MOMENT_STARTER } from '../../../experience/moment-words.js'
import { FLAVOR_INDEX, flavourOf } from '../../../wheel/flavor-data.js'
import TABLE from './cigar-told.json'

/** How a head may be cut. */
export type CigarCut = 'straight' | 'v-cut' | 'punch' | 'pierce'

/** A cigar nobody has told anything about: today's, in every number. */
const PLAIN = {
  run: 0, proud: 0, step: 0, round: 0, torn: 0, relit: 0, crisp: 0, dead: 0,
  tooth: 1, nick: 1, char: 1, sear: 1,
  smudge: 0, patch: 0, toast: 0,
  dark: 0, deep: 0, air: 0, warm: 0, dim: 0, gilt: 0,
  soot: 1, flare: 1, much: 1, wide: 1, thick: 1, ember: 1,
}
type Amount = keyof typeof PLAIN
const AMOUNTS = Object.keys(PLAIN) as Amount[]

/** The most any of them comes to, however many answers pull one way. */
const LEAST: Partial<Record<Amount, number>> = { dark: -1, deep: -1, warm: -1, gilt: -1, soot: 0.3, much: 0.3, wide: 0.35, thick: 0.4, ember: 0.35 }
const MOST: Partial<Record<Amount, number>> = { soot: 3, run: 5, step: 0.9, relit: 3, tooth: 3, nick: 3, char: 2.5, sear: 3, flare: 1.8, much: 1.8, wide: 2.2, thick: 2, ember: 2 }

/** Everything an entry tells of the cigar, as numbers. */
export type CigarTold = Readonly<Record<Amount, number>> & {
  readonly cut: CigarCut | ''
  /** The flavour families told, each once, in the order told. */
  readonly hues: readonly string[]
  /** How much of what can burn has burned, 0 to 1; null where nobody says. */
  readonly burnt: number | null
  /** How far through its smoke it is seen, 0 (freshly lit) to 1 (the last of
   *  it, burned as far as `smokes` says), in whole steps; null where nobody
   *  shows one place of the smoke: the whole smoke. */
  readonly smoked: number | null
  /** Where in its smoke the entry says its band came off, counted as `smoked`
   *  is; null where it does not say, and a band is off once the burn is near. */
  readonly unbanded: number | null
  /** How much of what can burn the whole smoke burns, along its timeline:
   *  the timeline's own end (`CIGAR_SMOKES`), whatever its minutes. */
  readonly smokes: number
  /** Where every tooth of its burn is: this entry's own. */
  readonly seed: number
  /** The maker's name, for its band; '' for the house's own. */
  readonly maker: string
  /** The leaf it wears, as its wrapper is told; null where nobody says, and
   *  it is the plain cigar. */
  readonly wrap: CigarWrap | null
}

/** A wrapper as the cigar wears it: a leaf of the set, and how it takes the
 *  light over what that leaf's own maps say. */
export interface CigarWrap {
  /** The leaf's id in the set (kit/parts/leaf `leafOf`). */
  readonly leaf: string
  /** Added to how rough the leaf is. */
  readonly rough: number
  /** How much more of the light it gives back: 1 is the leaf's own. */
  readonly shine: number
  /** How strongly its grain stands when it is seen near: 1 is the leaf's own. */
  readonly tooth: number
  /** The wrapper answered, never its stop: what the leaf's seed is of. */
  readonly of: string
  /** How this entry's leaf lies on the roll: its own. */
  readonly seed: number
}

/** When the entry was, in whole seconds, as its pages say it: what makes its burn its own. */
export const CIGAR_WHEN_WORD = 'when'
/** The word a wrapper is told under. */
export const CIGAR_WRAPPER_WORD = 'wrapper'
/** The word one place of the smoke is told under: how much had burned by then (the timeline's own word). */
export const CIGAR_BURNT_WORD = BURNT_WORD
/** The word the place its band came off is told under, where the entry says (the timeline's own word). */
export const CIGAR_BANDS_OFF_WORD = BANDS_OFF_WORD

/** How much of what can burn a whole smoke burns, seen along its timeline: what a place of it is told as a share of (the timeline's own end), whatever its minutes. The one sum for whoever tells a place (pages-told-at.ts `burntEnd`) and for the cigar. */
export const CIGAR_SMOKES: number = POINT_BURNT_END

export const CIGAR_UNTOLD: CigarTold = Object.freeze({ ...PLAIN, cut: '', hues: Object.freeze([]), burnt: null, smoked: null, unbanded: null, smokes: CIGAR_SMOKES, seed: entrySeed(undefined), maker: '', wrap: null })

type Row = Readonly<Partial<Record<Amount, number>>> & {
  readonly cut?: string; readonly hue?: string; readonly like?: string
  readonly leaf?: string; readonly rough?: number; readonly shine?: number
}
type Rows = Readonly<Record<string, Row>>
const { kinds: KINDS, minutes: MINUTES, smoked: SMOKED, ...WORDS } = TABLE as unknown as
  { readonly kinds: Rows; readonly minutes: readonly (readonly [number, number])[]; readonly smoked: { readonly steps: number; readonly nub: { readonly least: number; readonly pastHead: number }; readonly bandsOff: { readonly near: number; readonly least: number } } } & Record<string, Rows>

/** In how many steps a place of the smoke is counted: places nearer than one are one shape of the cigar. */
export const CIGAR_SMOKED_STEPS: number = SMOKED.steps
/** The nub a smoke seen along its timeline ends at: the least leaf left from the head, in centimetres, and on a head that closes how far past where it begins to. */
export const CIGAR_NUB: { readonly least: number; readonly pastHead: number } = Object.freeze({ ...SMOKED.nub })
/** How near a band the burn line comes, in centimetres, before the band is off: a smoker slides it off before the heat reaches its glue (`near`). Where the entry says when its band came off, it is on until then, but never nearer the line than `least`. */
export const CIGAR_BANDS_OFF: { readonly near: number; readonly least: number } = Object.freeze({ ...SMOKED.bandsOff })

/** The entry's words this reads, but for the marks (`rating:<row>`). */
export const CIGAR_TOLD_WORDS: readonly string[] = Object.freeze(['burn', 'light', 'draw', 'strength', 'cut', 'flavour', 'moment', 'minutes'])

/** A row of the table for an answer, or undefined. */
export const rowOf = (word: string, id: string): Row | undefined => {
  const rows = WORDS[word]
  if (!rows || !Object.hasOwn(rows, id)) return undefined
  const { like, ...row } = rows[id]!
  const answer = tunedAnswer(word, id)
  if (answer && answer !== id) return { ...rowOf(word, answer), ...row }
  return like ? { ...row, ...KINDS[like] } : row
}

/** What was said under a word, each answer once: one said with one of its
 *  stops is that stop. */
const stopsOf = (word: string, ids: readonly string[]): string[] =>
  ids.filter(id => tunedAnswer(word, id) !== id || !ids.some(other => other !== id && tunedAnswer(word, other) === id))

/** Within what a wrapper's numbers may be. */
const WRAP_WITHIN = Object.freeze({ rough: [-0.5, 0.5], shine: [0.2, 3], tooth: [0, 3] } as const)

/**
 * A wrapper, or one of its stops, as the cigar wears it: its row of the
 * table. `when` is the entry's own second (the word `when`), for how its
 * leaf lies. Null for an id the table has no leaf for.
 */
export function cigarWrap(id: string, when?: DecorValue): CigarWrap | null {
  const row = rowOf(CIGAR_WRAPPER_WORD, id)
  if (!row?.leaf) return null
  const within = (n: number | undefined, plain: number, [least, most]: readonly [number, number]): number =>
    (typeof n === 'number' && Number.isFinite(n) ? Math.max(least, Math.min(most, n)) : plain)
  const of = tunedAnswer(CIGAR_WRAPPER_WORD, id) || id
  return Object.freeze({
    leaf: row.leaf,
    rough: within(row.rough, 0, WRAP_WITHIN.rough),
    shine: within(row.shine, 1, WRAP_WITHIN.shine),
    tooth: within(row.tooth, 1, WRAP_WITHIN.tooth),
    of,
    seed: entrySeed(when, of),
  })
}

/** The id of `ids` an answer names: the id itself, or its label in any
 *  language the journal speaks. */
function named(ids: Iterable<string>, answer: string, key: (id: string) => string): string {
  const fold = foldValue(answer)
  if (!fold) return ''
  const all = [...ids]
  if (all.includes(fold)) return fold
  return all.find(id => journalWordsEverywhere(key(id)).some(way => foldValue(way) === fold)) ?? ''
}

/** The row's id an answer stands for, however it was written. A flavour
 *  stands for its family; a family's own name does too. */
function readAnswer(word: string, answer: string): string {
  const label = (id: string): string => choiceLabelKey(word, id as never)
  if (word === 'flavour') {
    const family = flavourOf(answer).family
      || FLAVOR_INDEX.get(named(FLAVOR_INDEX.keys(), answer, label))?.category.id
      || named(Object.keys(WORDS[word]!), answer, id => choiceGroupKey(word, id as never))
    return family && rowOf(word, family) ? family : ''
  }
  const said = word === 'moment' ? starterValueOf(MOMENT_STARTER, answer)?.id ?? answer : answer
  return named(Object.keys(WORDS[word] ?? {}), said, label)
}

/** How much has burned after so many minutes (the last of `values`): along the table's points. Null where no time is told. */
export function burntAfter(values: readonly DecorValue[]): number | null {
  const minutes = Number(values.at(-1) ?? NaN)
  if (!(minutes > 0)) return null
  let [before, part] = MINUTES[0]!
  if (minutes <= before) return part
  for (const [at, then] of MINUTES) {
    if (minutes <= at) return at > before ? part + (then - part) * (minutes - before) / (at - before) : then
    ;[before, part] = [at, then]
  }
  return part
}

/**
 * How far through a smoke a cigar is, 0 to 1, where `now` of what can burn
 * has burned and the whole smoke burns `smokes` of it: in whole `steps`
 * (0: as it falls). A smoke too short to burn anything is at its last
 * wherever it is seen. Null where `now` is no number.
 */
export function smokedThrough(now: DecorValue | undefined, smokes: number, steps: number = CIGAR_SMOKED_STEPS): number | null {
  if (typeof now !== 'number' || !Number.isFinite(now)) return null
  const through = smokes > 0 ? Math.max(0, Math.min(1, now / smokes)) : 1
  return steps > 0 ? Math.round(through * steps) / steps : through
}

/**
 * Everything the entry holds, as the cigar's numbers. `read` answers what is
 * held under a word; `rows` are the marks' rows it may be asked for; `maker`
 * is the maker already found (cigar-chosen.ts).
 */
export function cigarTold(read: (word: string) => readonly DecorValue[], rows: readonly string[] = [], maker = ''): CigarTold {
  const all = { ...PLAIN } as Record<Amount, number>
  let cut = ''
  let seed = entrySeed(undefined)
  const when = read(CIGAR_WHEN_WORD).at(-1)
  const hues: string[] = []

  /** Lay one word's answers over what the others said. */
  const lay = (answers: readonly Row[]): void => {
    for (const amount of AMOUNTS) {
      const plain = PLAIN[amount]
      let low = plain, high = plain
      for (const row of answers) {
        const n = row[amount] ?? plain
        low = Math.min(low, n)
        high = Math.max(high, n)
      }
      const n = low + high - plain
      all[amount] = plain ? all[amount] * n : all[amount] + n
    }
  }

  for (const word of CIGAR_TOLD_WORDS) {
    const answers: Row[] = []
    const ids = read(word).flatMap(value => (typeof value === 'string' && word in WORDS && readAnswer(word, value)) || [])
    // An answer said with one of its stops is that stop.
    const said = stopsOf(word, ids)
    if (word === 'burn') seed = entrySeed(when, ...new Set(said.map(id => tunedAnswer(word, id) || id)))
    for (const id of said) {
      const row = rowOf(word, id)
      if (!row) continue
      answers.push(row)
      if (row.cut) cut = row.cut
      if (row.hue && !hues.includes(row.hue)) hues.push(row.hue)
    }
    lay(answers)
  }

  // The marks: as bright as their middle one, between two marks' gilt.
  const marks = rows.map(row => markOf(read(row))).filter(mark => mark > 0)
  if (marks.length) {
    const mark = marks.reduce((sum, one) => sum + one, 0) / marks.length
    const gilt = (at: number): number => rowOf('rating', String(at))?.gilt ?? 0
    const under = Math.floor(mark), over = Math.ceil(mark)
    all.gilt += gilt(under) + (gilt(over) - gilt(under)) * (mark - under)
  }

  for (const amount of AMOUNTS) {
    all[amount] = Math.max(LEAST[amount] ?? 0, Math.min(MOST[amount] ?? 1, all[amount]))
  }
  // The wrapper: the last one said, at its stop where one is said with it.
  const leaves = stopsOf(CIGAR_WRAPPER_WORD, read(CIGAR_WRAPPER_WORD).flatMap(value => (typeof value === 'string' && readAnswer(CIGAR_WRAPPER_WORD, value)) || []))
  const wrap = leaves.length ? cigarWrap(leaves.at(-1)!, when) : null
  // One place of its smoke, where one is shown: a share of the whole smoke, which along its timeline is the whole cigar whatever its minutes.
  const burnt = burntAfter(read('minutes')), smokes = CIGAR_SMOKES
  const smoked = smokedThrough(read(CIGAR_BURNT_WORD).at(-1), smokes)
  const unbanded = smoked === null ? null : smokedThrough(read(CIGAR_BANDS_OFF_WORD).at(-1), smokes)
  return Object.freeze({ ...all, cut: cut as CigarCut | '', hues: Object.freeze(hues), burnt, smoked, unbanded, smokes, seed, maker, wrap })
}

/** Whether a word of the entry is one of the marks. */
export const isMarkWord = (word: string): boolean => word.startsWith(RATINGS_DRAFT_PREFIX)
