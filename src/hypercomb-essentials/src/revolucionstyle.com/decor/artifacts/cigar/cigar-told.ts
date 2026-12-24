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
//
// AN ANSWER AT ONE OF ITS STOPS (D-56, journal/choices/choice-tuning.json: a
// canoe caught early, one that ran right down). A stop's row says only what it
// changes of its answer's, and is read over it. An entry holds the answer and
// its stop; the two together are the stop, never the sum of both.
//
// NO TWO BURN ALIKE. `seed` is the entry's own whole second (the word `when`)
// with how it burned: the same entry burns the same on every device, and a
// stop moves nothing but how much. Nobody saying when, it is one seed for all.
//
// SEVERAL ANSWERS. Within one word, every answer pulls from the plain value
// and the furthest pull each way counts once: canoed and wavy is both,
// tight and loose meet in the middle. Between words the numbers that are
// times today's multiply, the others add.
//
// Pure. No scene, no renderer, nothing written.

import type { DecorValue } from '../../kit/decor.js'
import { foldValue } from '../../../cigar/cigar-words.js'
import { choiceGroupKey, choiceLabelKey, starterValueOf } from '../../../journal/choices/choice-list.js'
import { tunedAnswer } from '../../../journal/choices/choice-tuning.js'
import { RATINGS_DRAFT_PREFIX, markOf } from '../../../journal/marks/rating-marks.js'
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
  /** Where every tooth of its burn is: this entry's own. */
  readonly seed: number
  /** The maker's name, for its band; '' for the house's own. */
  readonly maker: string
}

/** When the entry was, in whole seconds, as its pages say it: what makes its burn its own. */
export const CIGAR_WHEN_WORD = 'when'
/** The seed of a burn nobody says the when of. */
const SEED = 1959

export const CIGAR_UNTOLD: CigarTold = Object.freeze({ ...PLAIN, cut: '', hues: Object.freeze([]), burnt: null, seed: SEED, maker: '' })

type Row = Readonly<Partial<Record<Amount, number>>> & { readonly cut?: string; readonly hue?: string; readonly like?: string }
type Rows = Readonly<Record<string, Row>>
const { kinds: KINDS, minutes: MINUTES, ...WORDS } = TABLE as unknown as
  { readonly kinds: Rows; readonly minutes: readonly (readonly [number, number])[] } & Record<string, Rows>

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

/** One number for a run of numbers and letters. */
function seedOf(...said: readonly unknown[]): number {
  let h = 0x811c9dc5
  for (const char of said.join('|')) h = Math.imul(h ^ char.codePointAt(0)!, 0x01000193)
  return (h ^ (h >>> 15)) >>> 0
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

/** How much has burned after so many minutes: along the table's points. */
function burntAfter(values: readonly DecorValue[]): number | null {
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
 * Everything the entry holds, as the cigar's numbers. `read` answers what is
 * held under a word; `rows` are the marks' rows it may be asked for; `maker`
 * is the maker already found (cigar-chosen.ts).
 */
export function cigarTold(read: (word: string) => readonly DecorValue[], rows: readonly string[] = [], maker = ''): CigarTold {
  const all = { ...PLAIN } as Record<Amount, number>
  let cut = ''
  let seed = SEED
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
    const said = ids.filter(id => tunedAnswer(word, id) !== id || !ids.some(other => other !== id && tunedAnswer(word, other) === id))
    if (word === 'burn' && (said.length || when !== undefined)) seed = seedOf(when ?? SEED, ...new Set(said.map(id => tunedAnswer(word, id) || id)))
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
  return Object.freeze({ ...all, cut: cut as CigarCut | '', hues: Object.freeze(hues), burnt: burntAfter(read('minutes')), seed, maker })
}

/** Whether a word of the entry is one of the marks. */
export const isMarkWord = (word: string): boolean => word.startsWith(RATINGS_DRAFT_PREFIX)
