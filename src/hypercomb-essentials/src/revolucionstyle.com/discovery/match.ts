// revolucionstyle.com/discovery/match.ts
//
// SUGGESTIONS WITHOUT AN INVENTED CATALOG (W1-16, documentation/cigar-journal-master-plan.md).
//
// "What should I smoke, if tonight tastes of cedar and pepper and the evening
// is slow?" The answer is a list of cigars, and every cigar in it is one that
// somebody really wrote about: the engine is given entries (CT3) and answers
// the signatures of the cigar records those entries name (CT5), ranked by how
// much of what was asked their writers also said. A cigar nobody recorded is
// never suggested, because there is nothing here that could invent one (D-31).
// Whoever shows the list labels each cigar by its source (the catalog, W1-14;
// the picker, W2-10); this file never needs to know where an entry came from.
//
// It begins where the deleted discovery service ended
// (`git show 2ab1d957a^:src/hypercomb-essentials/src/revolucionstyle.com/discovery/discovery.service.ts`):
// the Jaccard index of two sets of flavours, |A ∩ B| / |A ∪ B|, and a
// threshold of 0.2. What changed:
//
//   · SETS BY ASPECT WORD. A question is any number of sets keyed by aspect
//     word, the way an entry keeps them (`aspects`): `{ flavour: [...],
//     moment: [...] }`. No word is spelled in this file; a word counts because
//     the question answers it, so `flavour`, `flavors` and any later word work
//     alike (vocabulary in data; D-29 is decided by the caller).
//
//   · VALUES JOIN BY THE FOLD. Two values are one when their keys are equal
//     (`valueKey`, journal/choices/choice-list.ts): a starter value's id, or
//     the fold of the text as typed. With a word's starter list, text an old
//     page holds ("Black pepper") meets the id it names (`black-pepper`).
//
//   · AN ENTRY SPEAKS ONLY TO WHAT IT ANSWERED. An entry's score is the
//     weighted mean of the index over the words both it and the question
//     answer. An entry that answers none of them is no evidence about its
//     cigar, for or against, and is left out. Both sets empty no longer
//     counts as a perfect match (the old service answered 1): nothing shared
//     suggests nothing.
//
//   · A CIGAR, NOT AN ENTRY, IS SUGGESTED. A writer's entries about one cigar
//     are averaged into that writer's word on it, and a cigar's score is the
//     mean of its writers' words, so one prolific writer is one voice. The
//     same entry heard from two hosts (one signature) counts once. An entry
//     with no writer is its own voice.
//
//   · THE ANSWER DEPENDS ONLY ON WHAT WAS SAID. Ties break by how many people
//     spoke, then how many entries, then the plain order of the signature;
//     every mean is summed in sorted order. The same entries in any order
//     give the same list, whichever host answered first.
//
// Stuffing does not pay: an entry naming every flavour has a large union and
// so a small index against any real question.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers,
// and it holds no user-visible text, so it owes no words.

import { isSignature } from '@hypercomb/core'
import { valueKey, type StarterList } from '../journal/choices/choice-list.js'

/** A cigar scoring below this is not suggested; the deleted service's figure. */
export const MATCH_THRESHOLD = 0.2

/** The sets asked about, keyed by aspect word, each value as an entry keeps it (an id or text as typed). */
export interface MatchQuery {
  readonly aspects: Readonly<Record<string, readonly string[]>>
}

/**
 * One entry as the engine reads it: a held journal document (CT3) fits, and
 * so does anything carrying the same fields. `sig` is the entry's own
 * signature, `cigar` the signature of its cigar record, `by` its writer's key.
 */
export interface MatchEntry {
  readonly sig?: string
  readonly cigar?: string
  readonly aspects?: Readonly<Record<string, readonly string[]>>
  readonly by?: string
}

export interface MatchOptions {
  /** A word's starter list, so old display text meets the id it names. */
  readonly lists?: Readonly<Record<string, StarterList | null | undefined>>
  /** How much a word counts; 1 when not given. A weight that is not a number above 0 drops the word. */
  readonly weights?: Readonly<Record<string, number>>
  /** The lowest score suggested; `MATCH_THRESHOLD` when not given. A cigar sharing nothing is never suggested. */
  readonly threshold?: number
  /** At most this many suggestions. */
  readonly limit?: number
  /** Cigar records never suggested: the one in hand, or ones already smoked. */
  readonly exclude?: Iterable<string>
}

/** One cigar suggested. */
export interface Suggestion {
  /** The cigar record's signature. */
  readonly cigar: string
  /** From 0 to 1: the mean of its writers' words on it. */
  readonly score: number
  /** Writers whose entries about it spoke to the question. */
  readonly people: number
  /** Entries about it that spoke to the question. */
  readonly entries: number
  /** What was asked that its writers also said, per word, as the question spelled it, in the question's order. */
  readonly because: Readonly<Record<string, readonly string[]>>
}

// ── sets ────────────────────────────────────────────────────────────────────

const hasOwn = (record: object | undefined, key: string): boolean => !!record && Object.hasOwn(record, key)

/** The keys of a word's values, each once; values that are nothing are dropped. */
const keysOf = (list: StarterList | null | undefined, values: unknown): Set<string> => {
  const keys = new Set<string>()
  if (!Array.isArray(values)) return keys
  for (const value of values) {
    const key = valueKey(list, value)
    if (key) keys.add(key)
  }
  return keys
}

const jaccard = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => {
  let shared = 0
  for (const key of a) if (b.has(key)) shared++
  const union = a.size + b.size - shared
  return union === 0 ? 0 : shared / union
}

/**
 * How alike two sets of values are, by the fold (or by a starter list's ids):
 * the Jaccard index, from 0 to 1. Two empty sets share nothing and score 0.
 */
export const setSimilarity = (a: readonly unknown[], b: readonly unknown[], list?: StarterList | null): number =>
  jaccard(keysOf(list, a), keysOf(list, b))

const plainOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** A mean that does not depend on the order its numbers came in. */
const mean = (numbers: readonly number[]): number => {
  const sorted = [...numbers].sort((a, b) => a - b)
  let sum = 0
  for (const n of sorted) sum += n
  return sorted.length ? sum / sorted.length : 0
}

// ── the question ────────────────────────────────────────────────────────────

interface AskedWord {
  readonly word: string
  readonly weight: number
  readonly list: StarterList | null | undefined
  readonly keys: ReadonlySet<string>
  /** key → the question's first spelling of it, in the question's order. */
  readonly spelled: ReadonlyMap<string, string>
}

const weightOf = (options: MatchOptions | undefined, word: string): number => {
  if (!hasOwn(options?.weights, word)) return 1
  const weight = options!.weights![word]
  return typeof weight === 'number' && Number.isFinite(weight) && weight > 0 ? weight : 0
}

/** The words a question asks, each with its weight and keys; a word with no values or no weight is not asked. */
const askedWords = (query: MatchQuery, options?: MatchOptions): AskedWord[] => {
  const asked: AskedWord[] = []
  const aspects = query?.aspects
  if (!aspects || typeof aspects !== 'object') return asked
  for (const word of Object.keys(aspects)) {
    const weight = weightOf(options, word)
    if (weight === 0) continue
    const list = hasOwn(options?.lists, word) ? options!.lists![word] : undefined
    const values = aspects[word]
    if (!Array.isArray(values)) continue
    const spelled = new Map<string, string>()
    for (const value of values) {
      const key = valueKey(list, value)
      if (key && !spelled.has(key)) spelled.set(key, value as string)
    }
    if (spelled.size) asked.push({ word, weight, list, keys: new Set(spelled.keys()), spelled })
  }
  return asked
}

interface Heard {
  readonly score: number
  /** key sets shared with the question, per asked word. */
  readonly shared: ReadonlyMap<string, ReadonlySet<string>>
}

const hear = (asked: readonly AskedWord[], entry: MatchEntry): Heard | null => {
  const aspects = entry?.aspects
  if (!aspects || typeof aspects !== 'object') return null
  let weighted = 0
  let weights = 0
  const shared = new Map<string, Set<string>>()
  for (const one of asked) {
    if (!hasOwn(aspects, one.word)) continue
    const keys = keysOf(one.list, aspects[one.word])
    if (!keys.size) continue
    weighted += one.weight * jaccard(one.keys, keys)
    weights += one.weight
    const both = new Set<string>()
    for (const key of one.keys) if (keys.has(key)) both.add(key)
    shared.set(one.word, both)
  }
  return weights === 0 ? null : { score: weighted / weights, shared }
}

/**
 * How well one entry answers a question, from 0 to 1, or null when it answers
 * none of the words asked (no evidence either way).
 */
export const matchEntry = (query: MatchQuery, entry: MatchEntry, options?: MatchOptions): number | null =>
  hear(askedWords(query, options), entry)?.score ?? null

/**
 * A question made of what an entry says under the given words: "more like this
 * one". Pass its cigar in `exclude` to leave it out of the answer.
 */
export const queryOfEntry = (entry: Pick<MatchEntry, 'aspects'>, words: readonly string[]): MatchQuery => {
  const aspects: Record<string, readonly string[]> = {}
  for (const word of words) {
    if (!hasOwn(entry?.aspects, word)) continue
    const values = entry.aspects![word]
    if (Array.isArray(values) && values.length) aspects[word] = [...values]
  }
  return { aspects }
}

// ── the answer ──────────────────────────────────────────────────────────────

interface CigarHeard {
  /** writer → their entries' scores. */
  readonly voices: Map<string, number[]>
  entries: number
  readonly shared: Map<string, Set<string>>
}

/**
 * The cigars the given entries name, ranked by how much of the question their
 * writers also said. Only cigar records some entry names are ever answered.
 * Best first; ties by people, then entries, then the signature's plain order.
 */
export function suggestCigars(query: MatchQuery, entries: Iterable<MatchEntry>, options?: MatchOptions): Suggestion[] {
  const asked = askedWords(query, options)
  if (!asked.length) return []
  const threshold = typeof options?.threshold === 'number' && Number.isFinite(options.threshold) ? options.threshold : MATCH_THRESHOLD
  const exclude = new Set<string>(options?.exclude ?? [])

  const byCigar = new Map<string, CigarHeard>()
  const seen = new Set<string>()
  let anonymous = 0
  for (const entry of entries ?? []) {
    const cigar = entry?.cigar
    if (!isSignature(cigar) || exclude.has(cigar)) continue
    if (isSignature(entry.sig)) {
      if (seen.has(entry.sig)) continue
      seen.add(entry.sig)
    }
    const heard = hear(asked, entry)
    if (!heard) continue
    // A writer is a key; an entry with none is its own voice, never merged with a keyed writer.
    const by = typeof entry.by === 'string' && entry.by ? `by:${entry.by}` : `entry:${anonymous++}`
    let one = byCigar.get(cigar)
    if (!one) byCigar.set(cigar, one = { voices: new Map(), entries: 0, shared: new Map() })
    let scores = one.voices.get(by)
    if (!scores) one.voices.set(by, scores = [])
    scores.push(heard.score)
    one.entries++
    for (const [word, keys] of heard.shared) {
      let held = one.shared.get(word)
      if (!held) one.shared.set(word, held = new Set())
      for (const key of keys) held.add(key)
    }
  }

  const out: Suggestion[] = []
  for (const [cigar, one] of byCigar) {
    const score = mean([...one.voices.values()].map(mean))
    if (!(score > 0) || score < threshold) continue
    const because: Record<string, readonly string[]> = {}
    for (const word of asked) {
      const held = one.shared.get(word.word)
      if (!held?.size) continue
      because[word.word] = Object.freeze([...word.spelled].filter(([key]) => held.has(key)).map(([, said]) => said))
    }
    out.push(Object.freeze({ cigar, score, people: one.voices.size, entries: one.entries, because: Object.freeze(because) }))
  }
  out.sort((a, b) => b.score - a.score || b.people - a.people || b.entries - a.entries || plainOrder(a.cigar, b.cigar))
  const limit = options?.limit
  return typeof limit === 'number' && Number.isFinite(limit) && limit >= 0 ? out.slice(0, Math.floor(limit)) : out
}
