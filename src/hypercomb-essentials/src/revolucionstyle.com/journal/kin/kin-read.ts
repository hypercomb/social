// revolucionstyle.com/journal/kin/kin-read.ts
//
// KINDRED AND PAIRINGS, WORKED OUT HERE (W3-07, documentation/cigar-journal-master-plan.md
// 9.4 and 10, "Find your kind").
//
// Two answers, both from what the wall already holds (journal/wall/wall-read.ts)
// and both worked out on this device. Nothing is sent anywhere to compute
// them, nothing is kept, and nothing here reads a byte: the smokes are handed
// in (kin-entries.ts reads them).
//
//   KINDRED   the people whose smokes share yours: the cigars you both smoked
//             (one cigar is one record signature, CT5), and the answers you
//             both gave under the words that make people kin (`kin.json`,
//             today flavour and moment). Each person's smokes are gathered
//             into one set per word and set beside yours through the match
//             engine (discovery/match.ts `matchEntry`): the weighted Jaccard
//             index over the words both of you answered, so a person who
//             answered nothing you did is no evidence either way, and a
//             person who named every flavour there is gains little by it.
//             Below the engine's threshold nobody is kin.
//
//   PAIRINGS  what people had with a cigar: the answers under the pairing
//             word (the glass's), joined across people by the fold as every
//             shared list is (journal/choices/choice-list.ts `joinValues`),
//             counted by people and by entries. And the other way: with one
//             drink, which cigars people smoked, ranked by the match engine
//             (`suggestCigars`), so only cigars someone really recorded are
//             ever named (D-31).
//
// WHO IS YOU. Your side is handed in (`KinSelf`): your journal's numbers
// (journal/kin/stats/), your own rows on the wall, or the entry in hand in
// the room, joined. Every smoke you wrote (`you`: kin-entries.ts sets it only
// when the wall's `you` node names the smoke's writer, never because your
// host merely carries someone else's row), and every smoke by one of your
// keys, is left out of the people: you are never your own kin.
//
// THE ANSWER DEPENDS ONLY ON WHAT WAS SAID. Every order breaks its ties down
// to plain signature order, so the same smokes in any order, from any host
// first, give the same people and the same pairings.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never
// registers, and it holds no user-visible text, so it owes no words.

import { isSignature } from '@hypercomb/core'
import { MATCH_THRESHOLD, matchEntry, suggestCigars, type MatchEntry, type Suggestion } from '../../discovery/match.js'
import { joinValues, valueKey, type StarterList } from '../choices/choice-list.js'
import { foldValue } from '../../cigar/cigar-words.js'
import type { WallWriter } from '../wall/wall-read.js'
import KIN from './kin.json'

// ── the vocabulary, from data ───────────────────────────────────────────────

/** A count from the data file, or the fallback when it is not a whole number above 0. */
const most = (value: unknown, fallback: number): number =>
  Number.isSafeInteger(value) && (value as number) > 0 ? value as number : fallback

/**
 * The words, as kin.json names them, each folded as an aspect word is
 * compared: the pseudo-word the cigar is asked under, the words that make
 * people kin, and the word a pairing is answered under.
 */
export const KIN_WORDS = Object.freeze({
  cigar: foldValue(KIN.cigar),
  kindred: Object.freeze([...new Set(KIN.kindred.map(word => foldValue(word)).filter(Boolean))]),
  pairing: foldValue(KIN.pairing),
})

/** How much each word counts toward being kin, by folded word. */
export const KIN_WEIGHTS: Readonly<Record<string, number>> = Object.freeze(Object.fromEntries(
  Object.entries(KIN.weights).map(([word, weight]) => [foldValue(word), weight]),
))

/**
 * How many of each the board shows at the most, and how many of the newest
 * smokes have their entry document read when the wall's card does not carry
 * its answers (kin-entries.ts): the rest stand on what their card says.
 */
export const KIN_MOST = Object.freeze({
  people: most(KIN.most.people, 8),
  cigars: most(KIN.most.cigars, 4),
  pairings: most(KIN.most.pairings, 6),
  alsoSmoked: most(KIN.most.alsoSmoked, 4),
  documents: most(KIN.most.documents, 64),
})

// ── shapes ──────────────────────────────────────────────────────────────────

/** Answers by aspect word, as an entry keeps them. */
export type KinAspects = Readonly<Record<string, readonly string[]>>

/** One smoke on the wall, as kindred and pairings read it. */
export interface KinSmoke {
  /** The row's signature: one smoke heard from two hosts is one smoke. */
  readonly sig: string
  /** The cigar record's signature; '' when it names none. */
  readonly cigar: string
  /** The writer's key; '' when the wall knows none. */
  readonly by: string
  readonly writer?: WallWriter
  /** The hosts that offered it. */
  readonly hosts?: readonly string[]
  /** The smoke's time, whole seconds. */
  readonly when?: number
  /** The reader wrote it: the wall's `you` node names its writer (kin-entries.ts `kinSmokeOf`). */
  readonly you?: boolean
  /** What it answered, by aspect word folded (`kinAspects`). */
  readonly aspects: KinAspects
}

/** Your side: what you smoked and what you said, and the keys you write under. */
export interface KinSelf {
  /** Cigar record signatures. */
  readonly cigars: readonly string[]
  /** Your answers, by aspect word. */
  readonly aspects: KinAspects
  /** Keys that are yours: their smokes are never kin. */
  readonly keys?: readonly string[]
}

/** One person whose smokes share yours. */
export interface Kindred {
  /** Their key. */
  readonly key: string
  /** How the wall names them, from their newest smoke that says. */
  readonly writer?: WallWriter
  /** The hosts their smokes came from, once each, in plain order. */
  readonly hosts: readonly string[]
  /** From 0 to 1: the match engine's word on how alike your smokes and theirs are. */
  readonly score: number
  /** Their smokes on the wall. */
  readonly entries: number
  /** Their newest smoke, whole seconds. */
  readonly last?: number
  /** The cigars you both smoked, in your order. */
  readonly cigars: readonly string[]
  /** What you both said, per kin word, as you keep it, in your order. Words with nothing shared are left out. */
  readonly because: KinAspects
}

/** One answer people gave under the pairing word. */
export interface KinPairing {
  /** Its identity (`valueKey`). */
  readonly key: string
  /** How an entry keeps it: a starter id, else the spelling most people typed. */
  readonly stored: string
  /** True when it is a starter value: its label comes through the catalogs. */
  readonly starter?: true
  /** People who had it with the cigar. */
  readonly people: number
  /** Smokes that say so. */
  readonly entries: number
}

/** One cigar's pairings. */
export interface CigarPairings {
  readonly cigar: string
  readonly pairings: readonly KinPairing[]
  /** People who said what they had with it. */
  readonly people: number
}

/** What a derivation may be told. */
export interface KinOptions {
  /** A word's starter list, by folded word: an old page's text meets the id it names. */
  readonly lists?: Readonly<Record<string, StarterList | null | undefined>>
  /** How much a word counts; `KIN_WEIGHTS` where not given. */
  readonly weights?: Readonly<Record<string, number>>
  /** The least score that is kin; the match engine's threshold where not given. */
  readonly threshold?: number
  /** At most this many. */
  readonly limit?: number
}

// ── small helpers ───────────────────────────────────────────────────────────

const plainOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
const hasOwn = (record: object | undefined, key: string): boolean => !!record && Object.hasOwn(record, key)
const texts = (values: unknown): string[] => (Array.isArray(values) ? values.filter((one): one is string => typeof one === 'string' && !!one.trim()) : [])
const limited = <T>(list: T[], limit: number | undefined): T[] =>
  typeof limit === 'number' && Number.isFinite(limit) && limit >= 0 ? list.slice(0, Math.floor(limit)) : list

/**
 * Answers by aspect word with every word folded as words are compared, so an
 * entry that spelled its word `Flavour` answers `flavour`. Two spellings of
 * one word are joined, in the order met; anything that is not text is dropped.
 */
export function kinAspects(aspects: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  if (!aspects || typeof aspects !== 'object') return out
  for (const [word, values] of Object.entries(aspects as Record<string, unknown>)) {
    const folded = foldValue(word)
    const said = texts(values)
    if (!folded || !said.length) continue
    out[folded] = [...(out[folded] ?? []), ...said]
  }
  return out
}

/** The values of `mine` whose keys are among `theirs`, each once, in `mine`'s order. */
const sharedOf = (list: StarterList | null | undefined, mine: readonly string[], theirs: ReadonlySet<string>): string[] => {
  const out: string[] = []
  const seen = new Set<string>()
  for (const value of mine) {
    const key = valueKey(list, value)
    if (!key || seen.has(key) || !theirs.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out
}

const keysOf = (list: StarterList | null | undefined, values: readonly string[]): Set<string> => {
  const keys = new Set<string>()
  for (const value of values) { const key = valueKey(list, value); if (key) keys.add(key) }
  return keys
}

// ── your side ───────────────────────────────────────────────────────────────

/** Your side, as nothing: no cigar, no answers, no keys. */
export const NO_SELF: KinSelf = Object.freeze({ cigars: Object.freeze([]), aspects: Object.freeze({}), keys: Object.freeze([]) })

/** Your side made of an entry: the one in hand in the room, or any one. */
export function kinSelfOfEntry(entry: { readonly cigar?: string | undefined; readonly aspects?: unknown } | undefined): KinSelf {
  const cigar = entry?.cigar
  return { cigars: isSignature(cigar) ? [cigar] : [], aspects: kinAspects(entry?.aspects), keys: [] }
}

/** Your side made of your own smokes on the wall: the ones it marks as yours. */
export function kinSelfOfSmokes(smokes: readonly KinSmoke[]): KinSelf {
  const mine = smokes.filter(smoke => smoke.you)
  return joinSelves(...mine.map(smoke => ({ cigars: smoke.cigar ? [smoke.cigar] : [], aspects: smoke.aspects, keys: smoke.by ? [smoke.by] : [] })))
}

/** The numbers W3-06 keeps of a journal, as far as your side needs them. */
export interface KinNumbers {
  readonly cigars: readonly { readonly cigar: string }[]
  readonly aspects: readonly { readonly word: string; readonly answers: readonly { readonly stored: string }[] }[]
}

/** Your side made of your journal's numbers (journal/kin/stats/): every cigar you smoked and every answer you gave, favourites first. */
export function kinSelfOfNumbers(numbers: KinNumbers | null | undefined): KinSelf {
  if (!numbers) return NO_SELF
  const aspects: Record<string, string[]> = {}
  for (const aspect of numbers.aspects ?? []) {
    const word = foldValue(aspect?.word)
    const said = texts((aspect?.answers ?? []).map(answer => answer?.stored))
    if (word && said.length) aspects[word] = [...(aspects[word] ?? []), ...said]
  }
  return { cigars: (numbers.cigars ?? []).map(one => one?.cigar).filter(isSignature), aspects, keys: [] }
}

/** Several sides as one: every cigar, answer and key once each, in the order first met. */
export function joinSelves(...selves: readonly (KinSelf | null | undefined)[]): KinSelf {
  const cigars: string[] = []
  const aspects: Record<string, string[]> = {}
  const keys: string[] = []
  for (const self of selves) {
    if (!self) continue
    for (const cigar of self.cigars ?? []) if (isSignature(cigar) && !cigars.includes(cigar)) cigars.push(cigar)
    for (const [word, values] of Object.entries(kinAspects(self.aspects))) {
      const held = aspects[word] ?? (aspects[word] = [])
      for (const value of values) if (!held.some(one => foldValue(one) === foldValue(value))) held.push(value)
    }
    for (const key of self.keys ?? []) if (key && !keys.includes(key)) keys.push(key)
  }
  return { cigars, aspects, keys }
}

/** True when your side has anything a person could share with it. */
export function selfSays(self: KinSelf): boolean {
  if (self.cigars.some(isSignature)) return true
  return KIN_WORDS.kindred.some(word => texts(self.aspects?.[word]).length > 0)
}

// ── kindred ─────────────────────────────────────────────────────────────────

interface Gathered {
  readonly key: string
  readonly cigars: Set<string>
  readonly aspects: Map<string, string[]>
  readonly hosts: Set<string>
  readonly sigs: Set<string>
  writer?: WallWriter
  last?: number
}

/**
 * The people whose smokes share yours, most alike first. A person is a
 * writer's key; a smoke with no key is nobody's and is left out, and so is
 * every smoke the wall marks as yours or that is by one of your keys. Each
 * person's smokes are one set per word; you and they are set side by side
 * through the match engine (`matchEntry`) over the cigar and the kin words,
 * and a person below the threshold is not kin. Ties: more shared, then more
 * smokes, then the newest, then the key's plain order.
 */
export function kindredOf(self: KinSelf, smokes: readonly KinSmoke[], options: KinOptions = {}): Kindred[] {
  const words = KIN_WORDS.kindred
  const lists = options.lists ?? {}
  const listOf = (word: string): StarterList | null | undefined => (hasOwn(lists, word) ? lists[word] : undefined)
  const mine: Record<string, string[]> = {}
  const cigars = self.cigars.filter(isSignature)
  if (cigars.length) mine[KIN_WORDS.cigar] = [...new Set(cigars)]
  const selfAspects = kinAspects(self.aspects)
  for (const word of words) if (selfAspects[word]?.length) mine[word] = selfAspects[word]!
  if (!Object.keys(mine).length) return []

  const yours = new Set((self.keys ?? []).filter(Boolean))
  for (const smoke of smokes) if (smoke?.you && smoke.by) yours.add(smoke.by)

  const people = new Map<string, Gathered>()
  for (const smoke of smokes ?? []) {
    if (!smoke?.by || smoke.you || yours.has(smoke.by)) continue
    let one = people.get(smoke.by)
    if (!one) people.set(smoke.by, one = { key: smoke.by, cigars: new Set(), aspects: new Map(), hosts: new Set(), sigs: new Set() })
    if (smoke.sig) {
      if (one.sigs.has(smoke.sig)) continue
      one.sigs.add(smoke.sig)
    }
    if (isSignature(smoke.cigar)) one.cigars.add(smoke.cigar)
    for (const word of words) {
      const said = texts(smoke.aspects?.[word])
      if (said.length) one.aspects.set(word, [...(one.aspects.get(word) ?? []), ...said])
    }
    for (const host of smoke.hosts ?? []) if (host) one.hosts.add(host)
    const when = Number.isSafeInteger(smoke.when) ? smoke.when as number : undefined
    // The newest smoke that names its writer names them; a nameless one never replaces a name.
    const named = !!(smoke.writer?.name || smoke.writer?.typed)
    if (smoke.writer && (!one.writer || (named && (!(one.writer.name || one.writer.typed) || (when ?? -1) >= (one.last ?? -1))))) one.writer = smoke.writer
    if (when !== undefined && (one.last === undefined || when > one.last)) one.last = when
  }

  const weights = { ...KIN_WEIGHTS, ...options.weights }
  const threshold = typeof options.threshold === 'number' && Number.isFinite(options.threshold) ? options.threshold : MATCH_THRESHOLD
  const matchLists = Object.fromEntries(words.map(word => [word, listOf(word)]))
  const query = { aspects: mine }
  const out: (Kindred & { readonly shared: number })[] = []
  for (const one of people.values()) {
    const theirs: Record<string, string[]> = {}
    if (one.cigars.size) theirs[KIN_WORDS.cigar] = [...one.cigars]
    for (const [word, values] of one.aspects) theirs[word] = values
    const score = matchEntry(query, { aspects: theirs }, { lists: matchLists, weights })
    if (score === null || !(score > 0) || score < threshold) continue
    const sharedCigars = cigars.filter(cigar => one.cigars.has(cigar))
    const because: Record<string, readonly string[]> = {}
    let shared = sharedCigars.length
    for (const word of words) {
      const both = sharedOf(listOf(word), mine[word] ?? [], keysOf(listOf(word), theirs[word] ?? []))
      if (both.length) { because[word] = Object.freeze(both); shared += both.length }
    }
    out.push({
      key: one.key,
      ...(one.writer ? { writer: one.writer } : {}),
      hosts: [...one.hosts].sort(plainOrder),
      score,
      entries: one.sigs.size || 1,
      ...(one.last !== undefined ? { last: one.last } : {}),
      cigars: sharedCigars,
      because: Object.freeze(because),
      shared,
    })
  }
  out.sort((a, b) => b.score - a.score || b.shared - a.shared || b.entries - a.entries || (b.last ?? -1) - (a.last ?? -1) || plainOrder(a.key, b.key))
  return limited(out.map(({ shared: _shared, ...kin }) => Object.freeze(kin)), options.limit)
}

// ── pairings ────────────────────────────────────────────────────────────────

/** The smokes once each by signature, in the order met. */
const onceEach = (smokes: readonly KinSmoke[]): KinSmoke[] => {
  const seen = new Set<string>()
  return (smokes ?? []).filter(smoke => {
    if (!smoke) return false
    if (!smoke.sig) return true
    if (seen.has(smoke.sig)) return false
    seen.add(smoke.sig)
    return true
  })
}

/** Who a smoke is by, for counting people: its key, or itself when it has none. */
const voiceOf = (smoke: KinSmoke): string => (smoke.by ? `by:${smoke.by}` : `entry:${smoke.sig}`)

/**
 * What people had with one cigar, most people first, then most smokes, then
 * the key's plain order. Joined across people by the fold (`joinValues`), so
 * "Rum" and "rum" are one pairing, and a starter id is that id. Only what
 * someone said is listed.
 */
export function pairingsOf(cigar: string, smokes: readonly KinSmoke[], options: Pick<KinOptions, 'lists' | 'limit'> = {}): KinPairing[] {
  if (!isSignature(cigar)) return []
  const word = KIN_WORDS.pairing
  const list = hasOwn(options.lists, word) ? options.lists![word] : undefined
  const said: { text: string; by: string }[] = []
  const entries = new Map<string, number>()
  for (const smoke of onceEach(smokes)) {
    if (smoke.cigar !== cigar) continue
    const keys = new Set<string>()
    for (const text of texts(smoke.aspects?.[word])) {
      said.push({ text, by: voiceOf(smoke) })
      const key = valueKey(list, text)
      if (key) keys.add(key)
    }
    for (const key of keys) entries.set(key, (entries.get(key) ?? 0) + 1)
  }
  const out: KinPairing[] = joinValues(list, said)
    .filter(value => value.by.length > 0)
    .map(value => {
      const starter = value.id !== undefined && value.text === undefined
      return Object.freeze({
        key: value.key,
        stored: starter ? value.id! : value.text ?? value.key,
        ...(starter ? { starter: true as const } : {}),
        people: value.by.length,
        entries: entries.get(value.key) ?? value.by.length,
      })
    })
  out.sort((a, b) => b.people - a.people || b.entries - a.entries || plainOrder(a.key, b.key))
  return limited(out, options.limit)
}

/**
 * The cigars on the wall with something said of what was had with them, each
 * with its pairings: the cigars in `first` (yours, or the one in hand) first
 * and in that order, then those more people paired, then plain order.
 */
export function wallPairings(
  smokes: readonly KinSmoke[],
  options: Pick<KinOptions, 'lists' | 'limit'> & { readonly first?: readonly string[]; readonly pairings?: number } = {},
): CigarPairings[] {
  const word = KIN_WORDS.pairing
  const cigars = new Set<string>()
  for (const smoke of onceEach(smokes)) if (isSignature(smoke.cigar) && texts(smoke.aspects?.[word]).length) cigars.add(smoke.cigar)
  const first = (options.first ?? []).filter(isSignature)
  const rank = (cigar: string): number => { const at = first.indexOf(cigar); return at < 0 ? first.length : at }
  const out: CigarPairings[] = [...cigars].map(cigar => {
    const people = new Set(onceEach(smokes).filter(smoke => smoke.cigar === cigar && texts(smoke.aspects?.[word]).length).map(voiceOf)).size
    return Object.freeze({ cigar, pairings: pairingsOf(cigar, smokes, { ...(options.lists ? { lists: options.lists } : {}), ...(options.pairings ? { limit: options.pairings } : {}) }), people })
  }).filter(one => one.pairings.length > 0)
  out.sort((a, b) => rank(a.cigar) - rank(b.cigar) || b.people - a.people || plainOrder(a.cigar, b.cigar))
  return limited(out, options.limit)
}

/**
 * With one pairing, the cigars people smoked: ranked by the match engine
 * over the pairing word alone (`suggestCigars`), so a cigar is named only
 * because someone recorded it with that drink. `exclude`: cigars not to name
 * (the one in hand).
 */
export function cigarsWithPairing(
  stored: string,
  smokes: readonly KinSmoke[],
  options: Pick<KinOptions, 'lists' | 'limit'> & { readonly exclude?: Iterable<string> } = {},
): Suggestion[] {
  const word = KIN_WORDS.pairing
  if (!foldValue(stored)) return []
  const list = hasOwn(options.lists, word) ? options.lists![word] : undefined
  const entries: MatchEntry[] = onceEach(smokes)
    .filter(smoke => isSignature(smoke.cigar) && texts(smoke.aspects?.[word]).length)
    .map(smoke => ({ sig: smoke.sig, cigar: smoke.cigar, ...(smoke.by ? { by: smoke.by } : {}), aspects: { [word]: texts(smoke.aspects[word]) } }))
  return suggestCigars({ aspects: { [word]: [stored] } }, entries, {
    lists: { [word]: list },
    ...(options.exclude ? { exclude: options.exclude } : {}),
    ...(options.limit !== undefined ? { limit: options.limit } : {}),
  })
}
