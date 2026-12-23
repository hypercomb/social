import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { foldValue, isValueId, type ValueId } from '../cigar/cigar-words.js'
import { choiceGroupKey, choiceLabelKey, readValue, starterListOf } from '../journal/choices/choice-list.js'
import { fragmentProblems, paths, shippedLocales } from '../journal/words/assemble-words.mjs'
import { flavourHue, toNumber } from '../decor/look/journal-look.js'
import {
  FLAVOR_CATEGORIES, FLAVOR_INDEX, FLAVOUR_STARTER, FLAVOUR_WORD, TOTAL_FLAVORS,
  flavourFamilyLabel, flavourLabel,
} from './flavor-data.js'

// THE SIXTY-THREE FLAVOURS ARE DATA (W1-15).

type Fragment = Record<string, Record<string, string>>
const FRAGMENT = JSON.parse(readFileSync(join(__dirname, 'words', 'words.json'), 'utf8')) as Fragment
const LOCALES = shippedLocales(paths.catalogs)
const asId = (text: string): ValueId => text as ValueId

const values = FLAVOUR_STARTER.values
const families = [...new Set(values.map(value => value.group!))]
const valueKeys = values.map(value => choiceLabelKey(FLAVOUR_WORD, value.id))
const familyKeys = families.map(family => choiceGroupKey(FLAVOUR_WORD, family))

/** Answer journalWord from one locale of the fragment, as the module's words would. */
const speak = (locale: string | null): void => {
  const words = locale ? FRAGMENT[locale] : {}
  const i18n = { t: (key: string) => words[key] ?? key }
  ;(globalThis as { ioc?: unknown }).ioc = { get: (key: string) => (key === I18N_IOC_KEY ? i18n : undefined) }
}

afterEach(() => { delete (globalThis as { ioc?: unknown }).ioc })

describe('the flavour starter list', () => {
  it('is a sound choice list for the word flavour', () => {
    expect(FLAVOUR_WORD).toBe('flavour')
    expect(starterListOf(JSON.parse(JSON.stringify(FLAVOUR_STARTER)), 'flavour')).toEqual(FLAVOUR_STARTER)
  })

  it('carries sixty-three flavours in ten families, each with a stable id and a family', () => {
    expect(values).toHaveLength(63)
    expect(new Set(values.map(value => value.id)).size).toBe(63)
    expect(families).toEqual([
      'earth', 'wood', 'spice', 'sweet', 'coffee-chocolate',
      'cream-bread', 'nut', 'fruit', 'herbal-floral', 'smoke-char',
    ])
    for (const value of values) {
      expect(isValueId(value.id)).toBe(true)
      expect(isValueId(value.group)).toBe(true)
    }
  })

  it('keeps each family together, so the wheel draws them in one run', () => {
    const runs = values.map(value => value.group).filter((group, i, all) => group !== all[i - 1])
    expect(runs).toEqual(families)
  })

  it('holds no display text and no colour', () => {
    const text = JSON.stringify(FLAVOUR_STARTER)
    expect(text).not.toMatch(/label|color|colour|#[0-9a-f]{6}/i)
  })

  it('is the data resource beside the wheel, read whole: no flavour is named in code', () => {
    const resource = JSON.parse(readFileSync(join(__dirname, 'flavour-starter.json'), 'utf8')) as unknown
    expect(starterListOf(resource, 'flavour')).toEqual(FLAVOUR_STARTER)
    const source = readFileSync(join(__dirname, 'flavor-data.ts'), 'utf8')
    expect(source).toMatch(/from '\.\/flavour-starter\.json'/)
    // Not one id or family of the list is spelled in the code that reads it (its comments may name one as an example).
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    for (const id of [...values.map(value => value.id), ...families]) {
      expect(code, id).not.toMatch(new RegExp(`['"\`]${id}['"\`]`))
    }
  })
})

describe('the shape the wheel reads, derived from the list', () => {
  it('has the families and flavours in the list\'s order', () => {
    expect(FLAVOR_CATEGORIES.map(family => family.id)).toEqual(families)
    expect(FLAVOR_CATEGORIES.flatMap(family => family.flavors.map(flavour => flavour.id))).toEqual(values.map(value => value.id))
    expect(TOTAL_FLAVORS).toBe(63)
    expect(FLAVOR_INDEX.size).toBe(63)
    expect(FLAVOR_INDEX.get('black-pepper')?.category.id).toBe('spice')
  })

  it('colours each family with the look\'s hue for it', () => {
    for (const family of FLAVOR_CATEGORIES) expect(family.color).toBe(toNumber(flavourHue(family.id)))
  })

  it('names each flavour and family in the hive\'s current language, read each time', () => {
    const pepper = FLAVOR_INDEX.get('black-pepper')!
    speak('en')
    expect(pepper.note.label).toBe('Black Pepper')
    expect(pepper.category.label).toBe('Spice')
    speak('ja')
    expect(pepper.note.label).toBe('黒胡椒')
    expect(pepper.category.label).toBe('スパイス')
    speak('de')
    expect(flavourLabel('charred-wood')).toBe('Verkohltes Holz')
    expect(flavourFamilyLabel('coffee-chocolate')).toBe('Kaffee & Schokolade')
  })

  it('spells a name from its id when no language has a word for it', () => {
    speak(null)
    expect(flavourLabel('black-pepper')).toBe('Black pepper')
    expect(flavourFamilyLabel('coffee-chocolate')).toBe('Coffee chocolate')
    delete (globalThis as { ioc?: unknown }).ioc
    expect(flavourLabel('cocoa')).toBe('Cocoa')
  })
})

describe('the flavour names: parity in every locale (WORDS-PARITY)', () => {
  it('the fragment is complete and sound in all fourteen locales', () => {
    expect(LOCALES).toHaveLength(14)
    expect(fragmentProblems(FRAGMENT, LOCALES)).toEqual([])
  })

  it('names exactly every flavour and every family, nothing more', () => {
    expect(valueKeys.every(Boolean) && familyKeys.every(Boolean)).toBe(true)
    for (const locale of LOCALES) {
      expect(Object.keys(FRAGMENT[locale]).sort(), locale).toEqual([...familyKeys, ...valueKeys].sort())
    }
  })

  it('gives no two flavours, or two families, the same name in one locale', () => {
    for (const locale of LOCALES) {
      const flavourNames = valueKeys.map(key => FRAGMENT[locale][key])
      const familyNames = familyKeys.map(key => FRAGMENT[locale][key])
      // Every name in a locale must be told apart, or a picker offers two
      // buttons that say the same thing.
      expect(new Set(flavourNames).size, `${locale} flavours`).toBe(flavourNames.length)
      expect(new Set(familyNames).size, `${locale} families`).toBe(familyNames.length)
    }
  })

  it('translates, never copies the English: only loanwords stay as English writes them', () => {
    const en = FRAGMENT.en
    for (const locale of LOCALES.filter(locale => locale !== 'en')) {
      const same = Object.keys(en).filter(key => FRAGMENT[locale][key] === en[key])
      expect(same.length, `${locale} copies ${same.join(', ')}`).toBeLessThanOrEqual(6)
    }
  })

  it('keeps the English the wheel wrote before, and every old name reads as its id', () => {
    for (const value of values) {
      const english = FRAGMENT.en[choiceLabelKey(FLAVOUR_WORD, value.id)]
      expect(foldValue(english)).toBe(value.id)
      expect(readValue(FLAVOUR_STARTER, english)).toEqual({ id: value.id, group: value.group })
    }
    for (const family of families) expect(foldValue(FRAGMENT.en[choiceGroupKey(FLAVOUR_WORD, asId(family))])).toBe(family)
  })
})
