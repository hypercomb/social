// revolucionstyle.com/journal/choices/choice-list.ts
//
// AN ASPECT WORD, ITS ANSWERS, AND WHAT A VALUE IS.
//
// An aspect word (`vitola`, `flavour`, `strength`) is a trait the journal view
// asks for. Its artifact is found by the word in the registry
// (decor/decor.ts, resolve-by-word.spec.ts); nothing here or in the scene
// decides anything by which word it is. This file fixes the rest of what a
// word carries:
//
//   · THE LIST. A word's answers are one shared list, named by the word
//     (`choiceListName`). That name is what a need-list is offered and read
//     under (sharing/need-lists.ts: `list:<moleculeAddress(name)>`), and it is
//     the name of the trait tile, so `contribute` on that tile feeds the list.
//     The name is an ADDRESS, so it folds as a tile name does (`moleculeKey`),
//     not as a value does.
//
//   · THE STARTER. A word may ship a starter list as a data resource
//     (`StarterList`): values with stable ids, in the order they are offered.
//     It carries no display text; a value's label comes through the catalogs
//     (`choiceLabelKey`). So everything a label's key is made of is a machine
//     name, lowercase a to z, digits and single hyphens: the list's word, each
//     id, each group. The words assembler takes no other key
//     (journal/words/assemble-words.mjs), and a list that could not be given
//     its labels is not a starter list.
//
//       { "kind": "choice-list", "word": "strength", "values": [
//           { "id": "mild" },
//           { "id": "mild-medium", "was": ["Mild to medium"] } ] }
//
//       { "kind": "choice-list", "word": "flavour", "values": [
//           { "id": "black-pepper", "group": "spice" } ] }
//
//   · WHAT AN ENTRY KEEPS (`storedValue`). The id when the answer is a starter
//     value, otherwise the text as it was typed. Both are plain text: an id is
//     its own fold (cigar/cigar-words.ts), so no mark is needed to tell them
//     apart, and a reader holding no list still joins them correctly.
//
//   · A VALUE IS TEXT. A number, a flag or an object where a value should be
//     is nothing, to every function here alike: nothing is kept for it, it has
//     no key, and it reads as null.
//
//   · THE JOIN (`valueKey`, `joinValues`). Values meet across people by the
//     fold (`foldValue`): "Petit Corona" and "petit-corona" are one value.
//
//   · THE READER (`readValue`). A page written before this build holds English
//     display text. A text that folds to an id, or that a value lists under
//     `was`, reads as that id. Reading answers what the text IS and returns
//     nothing to write back: the page is never rewritten.
//
// Pure functions. No store, no network, no registration.

import { CANON_ALPHABET, isReservedPoolWord, moleculeKey } from '@hypercomb/core'
import { foldValue, isValueId, type ValueId } from '../../cigar/cigar-words.js'

// ── the words ─────────────────────────────────────────────────────────

/**
 * The aspect words this build knows, as vocabulary only: the ten the journal
 * view asks for today (decor/decor.ts `JOURNAL_TRAITS`), then `cut`, `light`
 * and `moment`. Being listed here makes nothing appear in the scene; a word
 * shows when an artifact is registered under it, and a word that is not
 * listed works the same way once one is.
 */
export const ASPECT_WORDS = [
  'cigar', 'scroll',
  'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing',
  'cut', 'light', 'moment',
] as const

export type AspectWord = (typeof ASPECT_WORDS)[number]

/**
 * The name of the shared list an aspect word's answers are kept in: the word
 * itself, folded as a tile name is into its molecule (`moleculeKey`), in any
 * script. Empty for a word that names no list: one that is not text, one that
 * is nothing, one whose fold is not letters, digits and hyphens or is not its
 * own fold, and one a tile may not be named (a reserved pool word), since the
 * trait tile of that name could never be made.
 */
export const choiceListName = (word: unknown): string => {
  if (typeof word !== 'string') return ''
  const name = moleculeKey(word)
  return name && CANON_ALPHABET.test(name) && moleculeKey(name) === name && !isReservedPoolWord(name) ? name : ''
}

// ── the starter resource ──────────────────────────────────────────────

export const CHOICE_LIST_KIND = 'choice-list'

/** One value a starter list ships. */
export interface StarterValue {
  readonly id: ValueId
  /** The family it is offered under, an id of its own; the family's label
   *  comes through the catalogs too (`choiceGroupKey`). */
  readonly group?: ValueId
  /** English display text a page written before this build may hold for this
   *  value. Needed only where folding that text does not already give the id. */
  readonly was?: readonly string[]
}

/** A word's starter list, as its data resource reads. Values are offered in
 *  the order written. */
export interface StarterList {
  readonly kind: typeof CHOICE_LIST_KIND
  readonly word: string
  readonly values: readonly StarterValue[]
}

const spaced = (text: unknown): string => (typeof text === 'string' ? text : '').trim().replace(/\s+/g, ' ')

/**
 * A starter list, checked field by field; null when it is not one. With
 * `word`, a list for any other word is null too.
 *
 * Whole or not at all: one malformed value refuses the list, so an id never
 * quietly leaves a list people have already answered from. It is refused too
 * when two of its values could be read from the same text (an id twice, or a
 * `was` that folds to another value), because then a page's text would have
 * no one reading.
 *
 * Its word, its ids and its groups are machine names (`isValueId`), because a
 * label's catalog key is made of them. `café` is a fine thing to type and a
 * fine community value; it is not an id.
 *
 * The answer is in the key order the resource is written in, so its JSON is
 * the resource's bytes.
 */
export const starterListOf = (raw: unknown, word?: string): StarterList | null => {
  const value = raw as Partial<Record<keyof StarterList, unknown>> | null
  if (!value || typeof value !== 'object' || value.kind !== CHOICE_LIST_KIND) return null
  const name = typeof value.word === 'string' ? value.word : ''
  if (!isValueId(name) || choiceListName(name) !== name) return null
  if (word !== undefined && choiceListName(word) !== name) return null
  if (!Array.isArray(value.values)) return null

  const values: StarterValue[] = []
  // fold → the id read from it. Ids are entered first, so a `was` can never
  // take a text that is another value's id.
  const readAs = new Map<string, ValueId>()
  for (const item of value.values as readonly unknown[]) {
    const entry = item as Partial<Record<keyof StarterValue, unknown>> | null
    if (!entry || typeof entry !== 'object') return null
    const { id, group } = entry
    if (!isValueId(id) || readAs.has(id)) return null
    if (group !== undefined && !isValueId(group)) return null
    if (entry.was !== undefined && !Array.isArray(entry.was)) return null
    const was = ((entry.was ?? []) as readonly unknown[]).map(spaced)
    if (was.some(label => !foldValue(label))) return null
    readAs.set(id, id)
    values.push({ id, ...(group !== undefined ? { group } : {}), ...(was.length ? { was } : {}) })
  }
  for (const entry of values) {
    for (const label of entry.was ?? []) {
      const fold = foldValue(label)
      const held = readAs.get(fold)
      if (held !== undefined && held !== entry.id) return null
      readAs.set(fold, entry.id)
    }
  }
  return { kind: CHOICE_LIST_KIND, word: name, values }
}

/** `journal.<part>.<list name>.<id>` when both are machine names, else empty:
 *  a catalog key takes nothing else. */
const labelKey = (part: string, word: unknown, id: unknown): string => {
  const name = choiceListName(word)
  return isValueId(name) && isValueId(id) ? `journal.${part}.${name}.${id}` : ''
}

/** The catalog key a starter value's label is kept under. Empty when the word
 *  names no list, or names one a catalog key cannot spell (a word outside a
 *  to z and digits can have a list, and has no starter labels). */
export const choiceLabelKey = (word: unknown, id: ValueId): string => labelKey('choice', word, id)

/** The catalog key a family's label is kept under. Empty as `choiceLabelKey` is. */
export const choiceGroupKey = (word: unknown, group: ValueId): string => labelKey('choice-group', word, group)

// ── what a value is ───────────────────────────────────────────────────

type Listed = StarterList | null | undefined

/** fold → the value read from it, built once per list. */
const readings = new WeakMap<StarterList, ReadonlyMap<string, StarterValue>>()

const readingsOf = (list: StarterList): ReadonlyMap<string, StarterValue> => {
  const known = readings.get(list)
  if (known) return known
  const made = new Map<string, StarterValue>()
  for (const value of list.values) if (!made.has(value.id)) made.set(value.id, value)
  for (const value of list.values) {
    for (const label of value.was ?? []) {
      const fold = foldValue(label)
      if (fold && !made.has(fold)) made.set(fold, value)
    }
  }
  readings.set(list, made)
  return made
}

/**
 * The starter value a text is, if it is one: the id itself, a spelling that
 * folds to the id, or display text the value lists under `was`. The same
 * answer for text typed now and text read from an old page.
 */
export const starterValueOf = (list: Listed, text: unknown): StarterValue | undefined => {
  if (!list) return undefined
  const fold = foldValue(text)
  return fold ? readingsOf(list).get(fold) : undefined
}

/**
 * What an entry keeps for an answer: the id when the answer is a starter
 * value, otherwise the text as typed (spacing collapsed, as a shared list
 * carries it). Empty for no answer.
 */
export const storedValue = (list: Listed, typed: unknown): string =>
  starterValueOf(list, typed)?.id ?? spaced(typed)

/**
 * The identity a stored value has across people: its id when it is a starter
 * value, otherwise its fold. Two entries hold the same value exactly when
 * their keys are equal. Empty for nothing.
 */
export const valueKey = (list: Listed, stored: unknown): string =>
  starterValueOf(list, stored)?.id ?? foldValue(stored)

/** What a reader makes of one stored value: a starter value, shown by its
 *  catalog label, or text shown as it was typed. */
export type ReadValue =
  | { readonly id: ValueId; readonly group?: ValueId }
  | { readonly text: string }

/**
 * Read one stored value. Text an old page holds reads as the id it names;
 * anything else reads as the text it is, untouched. Null for nothing. This
 * only answers; whatever held `stored` keeps holding exactly that.
 */
export const readValue = (list: Listed, stored: unknown): ReadValue | null => {
  const value = starterValueOf(list, stored)
  if (value) return value.group !== undefined ? { id: value.id, group: value.group } : { id: value.id }
  const text = typeof stored === 'string' ? stored : ''
  return foldValue(text) ? { text } : null
}

// ── joining what people said ──────────────────────────────────────────

/** One value one person said (a shared list's value and its publisher). */
export interface SaidValue {
  readonly text: string
  readonly by: string
}

/** One value after the join: everyone who said it, however they spelled it. */
export interface JoinedValue {
  /** Its identity (`valueKey`). */
  readonly key: string
  /** Set when it is a starter value; its label comes through the catalogs. */
  readonly id?: ValueId
  readonly group?: ValueId
  /** Set when it is a community value: the spelling most people typed. */
  readonly text?: string
  /** Who said it, each once, in plain order. */
  readonly by: readonly string[]
}

const plainOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Join what people said with the starter list, by the fold.
 *
 * Every starter value comes first, in the list's order, with whoever also
 * said it. Then each community value once: the ones more people said first,
 * ties in plain order of their keys. A community value shows the spelling
 * most people typed (ties to the plain-order first), so the answer depends
 * only on WHAT was said, never on which host answered first.
 */
export const joinValues = (list: Listed, said: readonly SaidValue[]): JoinedValue[] => {
  const people = new Map<string, Set<string>>()
  const spellings = new Map<string, Map<string, Set<string>>>()
  for (const one of said) {
    const text = spaced(one?.text)
    const key = valueKey(list, text)
    if (!key) continue
    const by = String(one?.by ?? '')
    let who = people.get(key)
    if (!who) people.set(key, who = new Set())
    who.add(by)
    let spelled = spellings.get(key)
    if (!spelled) spellings.set(key, spelled = new Map())
    let typed = spelled.get(text)
    if (!typed) spelled.set(text, typed = new Set())
    typed.add(by)
  }
  const byOf = (key: string): string[] => [...(people.get(key) ?? [])].sort(plainOrder)

  const out: JoinedValue[] = []
  const starter = new Set<string>()
  for (const value of list?.values ?? []) {
    if (starter.has(value.id)) continue
    starter.add(value.id)
    out.push({
      key: value.id, id: value.id,
      ...(value.group !== undefined ? { group: value.group } : {}),
      by: byOf(value.id),
    })
  }
  const community: JoinedValue[] = []
  for (const [key, spelled] of spellings) {
    if (starter.has(key)) continue
    const [text] = [...spelled.entries()]
      .sort((a, b) => b[1].size - a[1].size || plainOrder(a[0], b[0]))[0]
    community.push({ key, text, by: byOf(key) })
  }
  community.sort((a, b) => b.by.length - a.by.length || plainOrder(a.key, b.key))
  return [...out, ...community]
}
