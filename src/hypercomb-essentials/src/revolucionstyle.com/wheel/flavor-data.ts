// revolucionstyle.com/wheel/flavor-data.ts
//
// THE FLAVOUR WHEEL'S ANSWERS, AS DATA (W1-15, CT6).
//
// The wheel offers sixty-three flavours in ten families, written in
// flavour-starter.json beside this file. They are the
// starter list of the aspect word `flavour` (journal/choices/choice-list.ts):
// a value per flavour, each with a stable id and the family it is offered
// under, in the order the wheel draws them. That list is ALL this file says
// about them. It carries no display text and no colour:
//
//   · a flavour's name, and a family's, comes through the catalogs under
//     `choiceLabelKey('flavour', id)` / `choiceGroupKey('flavour', family)`,
//     written in all fourteen locales in this directory's fragment
//     (words/words.json) and read through `journalWord`;
//   · a family's colour is the look's (decor/look/journal-look.ts
//     `flavourHue`), the one place a colour may live.
//
// Every English name the wheel used to write folds to its id ("Black Pepper"
// is `black-pepper`, "Coffee & Chocolate" is `coffee-chocolate`), so a page
// written before this build reads as the ids without any `was` (the spec
// holds that), and nothing is ever rewritten.
//
// `FLAVOR_CATEGORIES`, `FLAVOR_INDEX` and `TOTAL_FLAVORS` are the shape the
// wheel, the flavour seal and the entry's chips read today. They are DERIVED
// from the starter list: a label is a getter, so it speaks the hive's current
// language whenever it is read, and a colour is the family's hue.
//
// When the catalogs have no word for a key yet (a shell older than the
// package, or a spec with no language service), a name is spelled from its
// id: `black-pepper` reads "Black pepper". That is a reading of the machine
// name, never a second copy of the words.
//
// Data and pure derivations. Registers nothing.

import { choiceGroupKey, choiceLabelKey, starterListOf, valueKey, type StarterList } from '../journal/choices/choice-list.js'
import { journalWord } from '../journal/words/journal-words.js'
import { flavourHue, toNumber } from '../decor/look/journal-look.js'
import type { ValueId } from '../cigar/cigar-words.js'
import STARTER from './flavour-starter.json'

/** The aspect word the wheel answers, and so the name of its shared list. */
export const FLAVOUR_WORD = 'flavour'

const checked = starterListOf(STARTER, FLAVOUR_WORD)
if (!checked) throw new Error('wheel/flavour-starter.json is not a sound choice list')

/** The flavour starter list (CT6), checked by the same reader every list is. */
export const FLAVOUR_STARTER: StarterList = checked

// ── names ─────────────────────────────────────────────────────────────

/** A machine name read aloud: `black-pepper` → "Black pepper". */
const spelled = (id: string): string => {
  const words = id.replace(/-/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const said = (key: string, id: string): string => {
  if (!key) return spelled(id)
  const word = journalWord(key)
  return word && word !== key ? word : spelled(id)
}

/** A flavour's name in the hive's language. */
export const flavourLabel = (id: string): string => said(choiceLabelKey(FLAVOUR_WORD, id as ValueId), id)

/** A family's name in the hive's language. */
export const flavourFamilyLabel = (family: string): string => said(choiceGroupKey(FLAVOUR_WORD, family as ValueId), family)

// ── the shape the wheel reads ─────────────────────────────────────────

export type FlavorCategory = {
  readonly id: string
  /** The family's name, read in the hive's current language each time. */
  readonly label: string
  /** The family's hue from the look, as a number (0xRRGGBB). */
  readonly color: number
  readonly flavors: readonly FlavorNote[]
}

export type FlavorNote = {
  readonly id: string
  /** The flavour's name, read in the hive's current language each time. */
  readonly label: string
}

const note = (id: string): FlavorNote => ({ id, get label() { return flavourLabel(id) } })

const families = (): FlavorCategory[] => {
  const order: string[] = []
  const members = new Map<string, FlavorNote[]>()
  for (const value of FLAVOUR_STARTER.values) {
    const family = value.group ?? ''
    if (!members.has(family)) { order.push(family); members.set(family, []) }
    members.get(family)!.push(Object.freeze(note(value.id)))
  }
  return order.map(family => Object.freeze({
    id: family,
    get label() { return flavourFamilyLabel(family) },
    color: toNumber(flavourHue(family)),
    flavors: Object.freeze(members.get(family)!),
  }))
}

export const FLAVOR_CATEGORIES: readonly FlavorCategory[] = Object.freeze(families())

export const FLAVOR_INDEX = new Map<string, { category: FlavorCategory; note: FlavorNote }>()
for (const cat of FLAVOR_CATEGORIES) {
  for (const flavor of cat.flavors) {
    FLAVOR_INDEX.set(flavor.id, { category: cat, note: flavor })
  }
}

export const TOTAL_FLAVORS = FLAVOR_CATEGORIES.reduce((sum, c) => sum + c.flavors.length, 0)

// ── one list, one reading (W3-R16) ────────────────────────────────────

/** A flavour offered as an answer: its words, its family's, its id. */
export interface FlavourAnswer {
  readonly label: string
  readonly group: string
  readonly id: string
}

/**
 * The wheel's own list as a line of answers: every flavour by its id, under
 * its family, in the hive's language, read live. The ONE list anything that
 * offers flavour as answers deals (the flavour seal, the wheel's artifact,
 * the scene's answers seam through them): never a copy of its own.
 */
export const flavourAnswers = (): FlavourAnswer[] =>
  [...FLAVOR_INDEX.values()].map(({ category, note }) => ({ label: note.label, group: category.label, id: note.id }))

/** A stored flavour, as every page reads it. */
export interface FlavourRead {
  /** As the entry keeps it. */
  readonly stored: string
  /** The wheel's id for it, '' for words the wheel does not hold (written in by hand). */
  readonly id: string
  /** Its words in the hive's language; written words as written. */
  readonly label: string
  /** Its family's id, for its hue; '' for written words. */
  readonly family: string
}

/** A stored flavour as it reads, by the wheel's own key: one reading for the
 *  post page, the wall, the flat page and the wheel. */
export function flavourOf(stored: string): FlavourRead {
  const found = FLAVOR_INDEX.get(valueKey(FLAVOUR_STARTER, stored))
  return found
    ? { stored, id: found.note.id, label: found.note.label, family: found.category.id }
    : { stored, id: '', label: String(stored ?? '').trim(), family: '' }
}
