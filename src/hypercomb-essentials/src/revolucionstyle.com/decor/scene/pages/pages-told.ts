// revolucionstyle.com/decor/scene/pages/pages-told.ts
//
// WHAT AN ENTRY TELLS THE THINGS THAT STAND OVER THE PAGES (D-54): the one
// map, word -> values, that the cigar and the glass read an entry by
// (kit/scene.ts `DecorDraft`), and the draft that is switched from one entry
// to the next as the strip is swiped.
//
// THE LINES WIN. What a part's line says is what the entry says of it, each
// answer by its id where any language the journal carries has a word for it,
// else as typed. What no line can say (the cigar's record, the marks) comes
// from the entry's own fields, and so does an answer no line gives. On the
// entry being WRITTEN a part the room knows is its line and nothing else: an
// answer taken out of the text is gone here too, though the entry still
// holds it until its next keep.
//
// TOLD IN THIRDS (D-55). An entry whose words carry headings says a part once
// for the whole smoke and again for each third (journal/thirds/page-thirds.ts).
// What stands over the pages then wears what is IN SIGHT: with the whole smoke
// in sight, the whole smoke's lines, and for a part only thirds tell, every
// answer they give; with a third in sight, the whole smoke's answers with that
// third's in their place, part by part. A part only OTHER thirds tell is not
// told at all there: it stands plain, never as another third's answer. The
// third in sight is told too, under `THIRD_WORD`, so the cigar can burn to it.
// An entry with no heading tells exactly what it told before thirds.
//
// Nothing here writes. The draft is lent to be read.

import { foldValue, isValueId } from '../../../cigar/cigar-words.js'
import { choiceLabelKey } from '../../../journal/choices/choice-list.js'
import { JOURNAL_BAND_WORD, JOURNAL_ENTRY_FIELDS } from '../../../journal/entry/journal-document.js'
import { minutesWithin } from '../../../journal/marks/burn-clock.js'
import { ratingDraftWord } from '../../../journal/marks/rating-marks.js'
import { THIRD_WORD, isThird, thirdBurnt, thirdsUnion, type Third } from '../../../journal/thirds/page-thirds.js'
import { journalKeysUnder, journalWord, journalWordsEverywhere } from '../../../journal/words/journal-words.js'
import { BURN_KEYS, TIMEPIECE_WORD } from '../../artifacts/timepiece/timepiece-words.js'
import type { DecorValue } from '../../kit/decor.js'
import type { DecorDraft } from '../../kit/scene.js'
import { pageThirds, type PageLine, type PagePart } from './pages-model.js'

/** What an entry says, by word. */
export type Told = ReadonlyMap<string, readonly DecorValue[]>

/** Nothing told: everything stands as it comes. */
export const UNTOLD: Told = new Map()

const { cigar: CIGAR, minutes: MINUTES } = JOURNAL_ENTRY_FIELDS
/** The entry's own second, whole: what is its alone (how its burn ran) is drawn from it. */
export const TOLD_WHEN = 'when'

/** What an entry holds in its own fields, by word: its answers, its marks,
 *  its minutes, its second, the band it wore, and its cigar, by its record or by the words it is written in. */
export function heldBy(said: {
  readonly cigar?: string | object
  readonly aspects?: Readonly<Record<string, readonly string[]>>
  readonly ratings?: Readonly<Record<string, number>>
  readonly minutes?: number
  readonly when?: number
  /** The band it wore: a picture, by signature (a words-only entry names none). */
  readonly band?: string
}): Told {
  const { cigar } = said
  return new Map<string, readonly DecorValue[]>([
    ...(typeof cigar === 'string' ? [[CIGAR, [cigar]] as const] : Object.entries(cigar ?? {})
      .flatMap(([word, text]) => typeof text === 'string' && text ? [[word, [text]] as const] : [])),
    ...Object.entries(said.aspects ?? {}),
    ...Object.entries(said.ratings ?? {}).map(([word, mark]) => [ratingDraftWord(word), [mark]] as const),
    ...(said.minutes ? [[MINUTES, [said.minutes]] as const] : []),
    ...(said.when ? [[TOLD_WHEN, [said.when]] as const] : []),
    ...(typeof said.band === 'string' && said.band ? [[JOURNAL_BAND_WORD, [said.band]] as const] : []),
  ])
}

// ── an answer, read back ──────────────────────────────────────────────

/** Each word's answers by what they are called in every language, folded. */
const labels = new Map<string, ReadonlyMap<string, string>>()

function labelsOf(word: string): ReadonlyMap<string, string> {
  const known = labels.get(word)
  if (known) return known
  const under = `journal.choice.${word}.`
  const out = new Map<string, string>()
  const ids = journalKeysUnder(under).map(key => key.slice(under.length)).filter(isValueId)
  for (const id of ids) out.set(id, id)
  for (const id of ids) {
    for (const way of journalWordsEverywhere(choiceLabelKey(word, id))) {
      const fold = foldValue(way)
      if (fold && !out.has(fold)) out.set(fold, id)
    }
  }
  // Asked before the journal's words are here, it is asked again.
  if (ids.length) labels.set(word, out)
  return out
}

/** An answer as an entry keeps it: its id, else the words as typed. */
export const answerOf = (word: string, answer: string): string => labelsOf(word).get(foldValue(answer)) ?? answer

/** A burn time read back from what a line calls it, in any language; null for none. */
export function minutesSaid(answer: string): number | null {
  if (/^\d+$/.test(answer.trim())) return minutesWithin(Number(answer))
  for (const key of [BURN_KEYS.both, BURN_KEYS.minutes, BURN_KEYS.hours]) {
    for (const way of journalWordsEverywhere(key)) {
      const holes: string[] = []
      const pattern = way.split(/\{(\w+)\}/).map((part, at) => {
        if (at % 2) { holes.push(part); return '(\\d+)' }
        return part.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*')
      }).join('\\s*')
      const found = new RegExp(`^${pattern}$`, 'i').exec(answer.trim())
      if (!found) continue
      const said = (hole: string): number => Number(found[holes.indexOf(hole) + 1] ?? 0) || 0
      return minutesWithin((holes.includes('hours') ? said('hours') * 60 : 0) + (holes.includes('minutes') ? said('minutes') : 0))
    }
  }
  return null
}

// ── the map ───────────────────────────────────────────────────────────

/** What lines say, by word: each answer by its id, a burn time as its minutes. */
function saidBy(lines: readonly PageLine[]): Map<string, DecorValue[]> {
  const said = new Map<string, DecorValue[]>()
  for (const line of lines) {
    if (line.kind !== 'part') continue
    const timed = line.name === TIMEPIECE_WORD
    const values = said.get(timed ? MINUTES : line.name) ?? []
    for (const answer of line.answers) {
      const value = timed ? minutesSaid(answer) : answerOf(line.name, answer)
      if (value !== null && !values.includes(value)) values.push(value)
    }
    if (values.length) said.set(timed ? MINUTES : line.name, values)
  }
  return said
}

/** What several thirds say of one word, together: each answer once, and one that comes in stops at the last third's. */
function together(word: string, told: readonly (readonly DecorValue[])[]): DecorValue[] {
  const texts = told.map(values => values.filter((value): value is string => typeof value === 'string'))
  const others = told.flat().filter(value => typeof value !== 'string')
  return [...thirdsUnion(word, texts), ...new Set(others)]
}

/**
 * What an entry says, by word: its page's lines over what it holds in its own
 * fields. `writing`: it is the one being written, so a part the room knows
 * and the page does not say is not said, and a page that no longer names its
 * cigar has none.
 *
 * `third` is what is in sight of an entry told in thirds: null, the whole
 * smoke (the whole smoke's lines, and every answer of a part only thirds
 * tell); a third, the whole smoke's answers with that third's in their place,
 * part by part, a part only other thirds tell left untold, and the third
 * itself told under `THIRD_WORD`. An entry with no heading says the same of
 * every part whichever is asked for: with no third asked for, exactly what it
 * said before there were thirds.
 */
export function toldOf(words: string, parts: readonly PagePart[], held: Told = UNTOLD, writing = false, third: Third = null): Told {
  const [whole, ...thirds] = pageThirds(words, parts)
  const lines = whole!.lines
  const out = new Map(held)
  // Its burn time is its minutes, said once.
  out.delete(TIMEPIECE_WORD)
  if (writing) {
    const named = lines.some(line => line.kind === 'name')
    for (const part of parts) if (!part.names || !named) out.delete(part.name === TIMEPIECE_WORD ? MINUTES : part.name)
    if (!named) out.delete(CIGAR)
  }
  const said = saidBy(lines)
  if (thirds.length) {
    const each = thirds.map(one => ({ third: one.third, said: saidBy(one.lines) }))
    const inSight = isThird(third) ? each.find(one => one.third === third)?.said ?? new Map<string, DecorValue[]>() : null
    for (const word of new Set(each.flatMap(one => [...one.said.keys()]))) {
      if (inSight) {
        // This third's answer in the whole smoke's place; one only other thirds give is nobody's here.
        const own = inSight.get(word)
        if (own) said.set(word, own)
        else if (!said.has(word)) out.delete(word)
      } else if (!said.has(word)) {
        said.set(word, together(word, each.flatMap(one => one.said.has(word) ? [one.said.get(word)!] : [])))
      }
    }
  }
  for (const [word, values] of said) out.set(word, values)
  if (isThird(third)) out.set(THIRD_WORD, [third])
  return out
}

/**
 * For the cigar over the pages, with a third in sight: what it wears (the
 * whole smoke's answers with that third's in their place, never another
 * third's) and how much of what can burn has burned by then. `burnt` null:
 * the whole smoke is in sight, and it burns by its minutes as it always did.
 */
export function wornInThird(
  words: string, parts: readonly PagePart[], held: Told = UNTOLD, writing = false, third: Third = null,
): { readonly third: Third; readonly wears: Told; readonly burnt: number | null } {
  const at = isThird(third) ? third : null
  return { third: at, wears: toldOf(words, parts, held, writing, at), burnt: thirdBurnt(at) }
}

/** What is told, in the hive's language, for whoever cannot see it: every
 *  answer by its name, the marks and what is only a signature left out. */
export function toldSaid(told: Told, minutes: (count: number) => string): string[] {
  const out: string[] = []
  for (const [word, values] of told) {
    if (word.includes(':')) continue
    for (const value of values) {
      if (word === MINUTES) { if (typeof value === 'number') out.push(minutes(value)); continue }
      if (typeof value !== 'string' || !value || /^[0-9a-f]{64}$/.test(value)) continue
      const key = isValueId(value) ? choiceLabelKey(word, value) : ''
      const label = key ? journalWord(key) : ''
      out.push(label && label !== key ? label : value)
    }
  }
  return [...new Set(out)]
}

// ── the draft that is lent ────────────────────────────────────────────

/** A draft that shows one entry after another. */
export interface ToldDraft extends DecorDraft {
  /** Show this entry. Whoever watches is told the words that changed, and only those. */
  show(told: Told): void
}

const same = (a: readonly DecorValue[] = [], b: readonly DecorValue[] = []): boolean =>
  a.length === b.length && a.every((value, at) => value === b[at])

export function toldDraft(): ToldDraft {
  let now: Told = UNTOLD
  const listeners = new Set<(word: string) => void>()
  return {
    read: word => [...(now.get(word) ?? [])],
    show(told) {
      const was = now
      now = new Map(told)
      for (const word of new Set([...was.keys(), ...now.keys()])) {
        if (same(was.get(word), now.get(word))) continue
        for (const listener of [...listeners]) {
          try { listener(word) } catch (error) { console.warn('[journal-pages] what stands over the pages could not follow the entry:', error) }
        }
      }
    },
    // It is read, never written: what a press here would tell the entry goes nowhere.
    add: () => {},
    remove: () => {},
    set: () => {},
    watch(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
