// revolucionstyle.com/wheel/flavor-data.ts
//
// THE FLAVOUR WHEEL'S ANSWERS, AS DATA (W1-15, CT6).
//
// The wheel offers sixty-three flavours in ten families. They are the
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

import { choiceGroupKey, choiceLabelKey, starterListOf, type StarterList } from '../journal/choices/choice-list.js'
import { journalWord } from '../journal/words/journal-words.js'
import { flavourHue, toNumber } from '../decor/look/journal-look.js'
import type { ValueId } from '../cigar/cigar-words.js'

/** The aspect word the wheel answers, and so the name of its shared list. */
export const FLAVOUR_WORD = 'flavour'

/** The wheel's starter list, as its data resource reads: family by family,
 *  in the order the wheel draws them. Ids never change once shipped. */
const STARTER = {
  kind: 'choice-list',
  word: FLAVOUR_WORD,
  values: [
    { id: 'soil', group: 'earth' },
    { id: 'leather', group: 'earth' },
    { id: 'mineral', group: 'earth' },
    { id: 'moss', group: 'earth' },
    { id: 'mushroom', group: 'earth' },
    { id: 'peat', group: 'earth' },

    { id: 'cedar', group: 'wood' },
    { id: 'oak', group: 'wood' },
    { id: 'hickory', group: 'wood' },
    { id: 'mesquite', group: 'wood' },
    { id: 'charred-wood', group: 'wood' },
    { id: 'sandalwood', group: 'wood' },

    { id: 'black-pepper', group: 'spice' },
    { id: 'white-pepper', group: 'spice' },
    { id: 'red-pepper', group: 'spice' },
    { id: 'cinnamon', group: 'spice' },
    { id: 'clove', group: 'spice' },
    { id: 'nutmeg', group: 'spice' },
    { id: 'anise', group: 'spice' },

    { id: 'caramel', group: 'sweet' },
    { id: 'honey', group: 'sweet' },
    { id: 'vanilla', group: 'sweet' },
    { id: 'molasses', group: 'sweet' },
    { id: 'maple', group: 'sweet' },
    { id: 'brown-sugar', group: 'sweet' },

    { id: 'espresso', group: 'coffee-chocolate' },
    { id: 'black-coffee', group: 'coffee-chocolate' },
    { id: 'dark-chocolate', group: 'coffee-chocolate' },
    { id: 'cocoa', group: 'coffee-chocolate' },
    { id: 'mocha', group: 'coffee-chocolate' },
    { id: 'roasted-bean', group: 'coffee-chocolate' },

    { id: 'butter', group: 'cream-bread' },
    { id: 'cream', group: 'cream-bread' },
    { id: 'toast', group: 'cream-bread' },
    { id: 'biscuit', group: 'cream-bread' },
    { id: 'brioche', group: 'cream-bread' },
    { id: 'malt', group: 'cream-bread' },

    { id: 'almond', group: 'nut' },
    { id: 'walnut', group: 'nut' },
    { id: 'cashew', group: 'nut' },
    { id: 'chestnut', group: 'nut' },
    { id: 'hazelnut', group: 'nut' },
    { id: 'peanut', group: 'nut' },
    { id: 'pistachio', group: 'nut' },

    { id: 'citrus', group: 'fruit' },
    { id: 'dried-fruit', group: 'fruit' },
    { id: 'berry', group: 'fruit' },
    { id: 'fig', group: 'fruit' },
    { id: 'stone-fruit', group: 'fruit' },
    { id: 'raisin', group: 'fruit' },
    { id: 'prune', group: 'fruit' },

    { id: 'grass', group: 'herbal-floral' },
    { id: 'hay', group: 'herbal-floral' },
    { id: 'tea', group: 'herbal-floral' },
    { id: 'lavender', group: 'herbal-floral' },
    { id: 'jasmine', group: 'herbal-floral' },
    { id: 'mint', group: 'herbal-floral' },

    { id: 'campfire', group: 'smoke-char' },
    { id: 'tobacco', group: 'smoke-char' },
    { id: 'ash', group: 'smoke-char' },
    { id: 'burnt-caramel', group: 'smoke-char' },
    { id: 'charcoal', group: 'smoke-char' },
    { id: 'incense', group: 'smoke-char' },
  ],
}

const checked = starterListOf(STARTER, FLAVOUR_WORD)
if (!checked) throw new Error('wheel/flavor-data.ts: the flavour starter list is not a sound choice list')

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
