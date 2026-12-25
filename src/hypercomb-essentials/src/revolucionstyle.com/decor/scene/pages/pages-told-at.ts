// revolucionstyle.com/decor/scene/pages/pages-told-at.ts
//
// WHAT AN ENTRY TELLS AT ONE PLACE OF ITS SMOKE (jwize 2026-12-25: "all the
// properties and the visuals obviously should reflect any changes at that
// moment ... The three parts is just for convenience"). One pure function of
// the entry's words and a place `t` on the smoke's timeline (0 the light, 1
// the last of it; journal/timeline/smoke-points.ts), beside `toldOf`
// (pages-told.ts), which is not changed and still answers for the whole smoke.
//
//   - A VALUE CARRIES FORWARD. What a point tells of a part holds from where
//     that point starts until a later point tells that part again. Cedar told
//     in the first third is still the flavour in the second. (This gives way
//     to the thirds' older rule that a part only another third tells is not
//     told at all; `toldOf(..., third)` still answers by that older rule for
//     whoever asks it.)
//   - IN PLACE OF, NEVER JOINED. A point's answers stand in the place of what
//     was told before, part by part.
//   - BEFORE ANYTHING IS SAID a part only points tell is not told: what the
//     entry holds of it in its own fields is every point's answers together,
//     and belongs to no place.
//   - WITH NO PLACE ASKED FOR (`t` null) the answer is the whole smoke's. For
//     an entry with no heading, and for one told in thirds alone, that IS
//     `toldOf(..., null)`: today's, untouched. For one with any other point it
//     is the same rule with every point in a third's place: the whole smoke's
//     own lines, and for a part only points tell, every answer they give. An
//     entry with no heading tells the same at every place, but for how much
//     has burned (`BURNT_WORD`).
//
// Nothing here writes, and nothing is read but what is handed in (and the
// hive's words for a heading and an answer, as `toldOf` reads them).

import { tunedWhole } from '../../../journal/choices/choice-tuning.js'
import { JOURNAL_ENTRY_FIELDS } from '../../../journal/entry/journal-document.js'
import { thirdsUnion, type ThirdClips } from '../../../journal/thirds/page-thirds.js'
import {
  BANDS_OFF_WORD, BURNT_WORD, bandsOffAt, pointText, pointsOf, pointsSmoked, pointsTold, type SmokePoint,
} from '../../../journal/timeline/smoke-points.js'
import { CIGAR_SMOKES } from '../../artifacts/cigar/cigar-told.js'
import type { DecorValue } from '../../kit/decor.js'
import { pageLines, type PageLine, type PagePart } from './pages-model.js'
import { UNTOLD, toldOf, type Told } from './pages-told.js'

const { minutes: MINUTES } = JOURNAL_ENTRY_FIELDS

/** What an entry tells at one place of its smoke. */
export interface ToldAt {
  /** Every word as it stood then, how much had burned under `BURNT_WORD`, and where a heading says the band came off, how much had burned by then under `BANDS_OFF_WORD`. With no place asked for, the whole smoke's, with no burn told. */
  readonly told: Told
  /** Each word a point told, to the id of the point whose answer stands. */
  readonly since: ReadonlyMap<string, string>
  /** The words the point in view changed: told there, and not as they stood before it. */
  readonly changed: ReadonlySet<string>
  /** The id of the point in view: the last to start at or before the place. Null: none yet (the light), or no place asked for. */
  readonly inView: string | null
}

const NOTHING: ReadonlyMap<string, string> = new Map()
const NO_WORDS: ReadonlySet<string> = new Set()

/** What lines under a heading say, by word, as `toldOf` reads any line. (A blank first line: none of them is the cigar's name.) */
const saidUnder = (text: string, parts: readonly PagePart[]): Told => toldOf(`\n${text}`, parts, UNTOLD, false, null)

const same = (a: readonly DecorValue[] = [], b: readonly DecorValue[] = []): boolean =>
  a.length === b.length && a.every((value, at) => value === b[at])

/** A point's answers as they stand in a part's place: a stop with its answer, as an entry keeps it. */
const standing = (word: string, values: readonly DecorValue[]): readonly DecorValue[] => {
  const texts = values.filter((value): value is string => typeof value === 'string')
  return texts.length === values.length ? tunedWhole(word, texts) : [...values]
}

/**
 * How much has burned by the last of a smoke, whatever its minutes: the
 * cigar's own sum (artifacts/cigar/cigar-told.ts `CIGAR_SMOKES`, the
 * timeline's end). ALONG ITS TIMELINE THE WHOLE SMOKE IS THE WHOLE CIGAR,
 * from the light to its nub: an entry that tells its time and one that tells
 * none both run the whole of it, and the minutes say only where a minutes
 * heading lies.
 */
export const burntEnd = (_minutes: number | null = null): number => CIGAR_SMOKES

/** How much of what can burn has burned at a place of a smoke, 0 to 1: the place itself, as a share of `burntEnd`. */
export const burntAt = (t: number, minutes: number | null): number => Math.max(0, Math.min(1, t)) * burntEnd(minutes)

/** The burn time an entry tells, in minutes: handed in, else what it says or holds. */
const minutesOf = (total: number | null, told: Told): number | null => {
  if (typeof total === 'number' && Number.isFinite(total) && total > 0) return total
  const said = told.get(MINUTES)?.at(-1)
  return typeof said === 'number' && said > 0 ? said : null
}

/** What several points say of one word, together: each answer once, and one that comes in stops at the last point's. */
function together(word: string, told: readonly (readonly DecorValue[])[]): DecorValue[] {
  const texts = told.map(values => values.filter((value): value is string => typeof value === 'string'))
  return [...thirdsUnion(word, texts), ...new Set(told.flat().filter(value => typeof value !== 'string'))]
}

/** The whole smoke of an entry that has a point which is no third: its own lines over what it holds, and every answer of a part only points tell, in the order smoked. */
function toldWhole(words: string, parts: readonly PagePart[], held: Told, writing: boolean, points: readonly SmokePoint[]): Told {
  const whole = pointText(words, null)
  const out = new Map(toldOf(whole, parts, held, writing, null))
  const own = toldOf(whole, parts, UNTOLD, false, null)
  const each = [...new Set(pointsSmoked(points).map(point => point.id))].map(id => saidUnder(pointText(words, id), parts))
  for (const word of new Set(each.flatMap(said => [...said.keys()]))) {
    if (!own.has(word)) out.set(word, together(word, each.flatMap(said => said.has(word) ? [said.get(word)!] : [])))
  }
  return out
}

/**
 * What an entry says at a place of its smoke, by word.
 *
 * `t` null: the whole smoke, with nothing in view; for an entry with no
 * heading, or told in thirds alone, exactly `toldOf(words, parts, held,
 * writing)`. Otherwise, 0 (the light) to 1 (the last of it): the
 * whole smoke's lines over what the entry holds, then every point that has
 * started by then, in the order smoked (where each starts; of two that start
 * together the wider stretch first; then the order written), each putting its
 * answers in the place of what stood before. A third holds from the start of
 * its stretch. `total` is the entry's burn time in minutes (null: what its
 * words or its fields say, else the timeline's default), which places a
 * minutes heading and says how much has burned at the end.
 */
export function toldAt(
  words: string, parts: readonly PagePart[], held: Told = UNTOLD, writing = false, t: number | null = null, total: number | null = null,
): ToldAt {
  if (t === null || !Number.isFinite(t)) {
    const all = pointsOf(words, null)
    const told = all.some(point => point.third === null) ? toldWhole(words, parts, held, writing, all) : toldOf(words, parts, held, writing, null)
    return Object.freeze({ told, since: NOTHING, changed: NO_WORDS, inView: null })
  }
  const at = Math.max(0, Math.min(1, t))
  const whole = pointText(words, null)
  const state = new Map(toldOf(whole, parts, held, writing, null))
  const minutes = minutesOf(total, state)
  const points = pointsOf(words, minutes)
  if (points.length) {
    // What only points tell belongs to no place until one of them has told it.
    const own = toldOf(whole, parts, UNTOLD, false, null)
    for (const id of new Set(points.map(point => point.id))) {
      for (const word of saidUnder(pointText(words, id), parts).keys()) if (!own.has(word)) state.delete(word)
    }
  }
  const since = new Map<string, string>()
  const differs = new Map<string, Set<string>>()
  let inView: string | null = null
  const told = new Set<string>()
  for (const point of pointsSmoked(points.filter(one => one.from <= at))) {
    inView = point.id
    // The same heading twice reads as one point: its words are told once, where it is first met.
    if (told.has(point.id)) continue
    told.add(point.id)
    for (const [word, values] of saidUnder(pointText(words, point.id), parts)) {
      const now = standing(word, values)
      if (!same(state.get(word), now)) differs.set(point.id, (differs.get(point.id) ?? new Set()).add(word))
      state.set(word, now)
      since.set(word, point.id)
    }
  }
  state.set(BURNT_WORD, [burntAt(at, minutes)])
  // Where a heading says the band came off, that too, wherever the place is: what shows the cigar takes its band off there.
  const off = bandsOffAt(points)
  if (off !== null) state.set(BANDS_OFF_WORD, [burntAt(off, minutes)])
  return Object.freeze({ told: state, since, changed: inView !== null ? differs.get(inView) ?? NO_WORDS : NO_WORDS, inView })
}

/** One section of an entry, set to be read; `point` null: the whole smoke. */
export interface PagePoint {
  readonly point: SmokePoint | null
  readonly lines: PageLine[]
}

/**
 * The words set to be read, by point: the whole smoke's lines first (always
 * there, though it may hold none), then each point that has words under its
 * heading or a clip under its place (`clips`: the entry's own, by place), in
 * the order smoked, each with where it lies (`from`, `to`, `at`) and its
 * heading as written (`said`). A third is one of them, by its id. An entry
 * with no heading is its whole smoke and nothing after it, the very lines
 * `pageLines` gives. A heading nobody can place, a part nobody ships and an
 * answer nobody knows stay in the section they stand in, as written.
 */
export function pagePoints(words: string, parts: readonly PagePart[], total: number | null = null, clips?: ThirdClips): readonly PagePoint[] {
  return [
    { point: null, lines: pageLines(pointText(words, null), parts) },
    ...pointsTold(words, total, clips).map(point => ({ point, lines: pageLines(`\n${pointText(words, point.id)}`, parts) })),
  ]
}
