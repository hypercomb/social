// revolucionstyle.com/experience/moment-words.spec.ts
//
// The moment vocabulary (W1-13), held to what it says: the starter resource
// is the forty-one words in six groups the site planted, in the same order;
// it reads as a sound CT6 starter list with stable ids; every word and group
// has its label in all fourteen locales of this package's fragment and nothing
// more; and storing and reading a moment answer is the CT6 rule.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { I18N_IOC_KEY } from '@hypercomb/core'
import { isValueId, type ValueId } from '../cigar/cigar-words.js'
import { ASPECT_WORDS, CHOICE_LIST_KIND, choiceListName, starterListOf } from '../journal/choices/choice-list.js'
import { fragmentProblems, paths, shippedLocales } from '../journal/words/assemble-words.mjs'
import {
  MOMENT_STARTER, MOMENT_WORD, momentGroupLabel, momentGroups, momentLabel, readMoment, storedMoment,
} from './moment-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const read = (path: string): string => readFileSync(path, 'utf8')
const STARTER_RAW = JSON.parse(read(join(here, 'moment-starter.json')))
const FRAGMENT = JSON.parse(read(join(here, 'words', 'words.json'))) as Record<string, Record<string, string>>

/** The `experience` branch of the site's planting script, as groups of leaf
 *  names, read from the script's text (the script is never run). */
const planted = (): Array<{ group: string, ids: string[] }> => {
  const script = read(join(here, '..', '..', '..', '..', 'scripts', 'intel-build-revolucion.ts'))
  const start = script.indexOf("name: 'experience'")
  const end = script.indexOf("name: 'cigars'", start)
  expect(start).toBeGreaterThan(-1)
  expect(end).toBeGreaterThan(start)
  const branch = script.slice(start, end)
  const groups: Array<{ group: string, ids: string[] }> = []
  for (const match of branch.matchAll(/\{\s*name:\s*'([^']+)'[^{}]*?children:\s*leaf\(\[([^\]]*)\]\)/g)) {
    groups.push({ group: match[1], ids: [...match[2].matchAll(/'([^']+)'/g)].map(m => m[1]) })
  }
  return groups
}

describe('the moment starter resource', () => {
  it('is the forty-one words in six groups the site planted, in its order', () => {
    const site = planted()
    expect(site).toHaveLength(6)
    expect(site.flatMap(g => g.ids)).toHaveLength(41)
    const ours = momentGroups().map(g => ({ group: g.id as string, ids: g.choices.map(c => c.id as string) }))
    expect(ours).toEqual(site)
  })

  it('reads as a sound starter list for the aspect word moment, whole', () => {
    expect(ASPECT_WORDS).toContain(MOMENT_WORD)
    expect(choiceListName(MOMENT_WORD)).toBe(MOMENT_WORD)
    expect(STARTER_RAW.kind).toBe(CHOICE_LIST_KIND)
    expect(starterListOf(STARTER_RAW, MOMENT_WORD)).toEqual(STARTER_RAW)
    expect(MOMENT_STARTER.values).toHaveLength(41)
  })

  it('gives every word a stable id and a group, each a machine name, ids unique', () => {
    const ids = MOMENT_STARTER.values.map(v => v.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const value of MOMENT_STARTER.values) {
      expect(isValueId(value.id)).toBe(true)
      expect(value.group).toBeDefined()
      expect(isValueId(value.group)).toBe(true)
    }
  })

  it('carries no display text', () => {
    for (const value of STARTER_RAW.values) expect(Object.keys(value).sort()).toEqual(['group', 'id'])
  })
})

describe('the moment words in every locale', () => {
  const locales = shippedLocales(paths.catalogs)
  const wanted = [
    ...momentGroups().map(g => g.labelKey),
    ...MOMENT_STARTER.values.map(v => `journal.choice.moment.${v.id}`),
  ]

  it('is a sound fragment over the fourteen locales the shell ships', () => {
    expect(locales).toHaveLength(14)
    expect(Object.keys(FRAGMENT).sort()).toEqual([...locales].sort())
    expect(fragmentProblems(FRAGMENT, locales)).toEqual([])
  })

  it('labels exactly the six groups and forty-one words, nothing more', () => {
    expect(wanted).toHaveLength(47)
    for (const key of wanted) expect(key).not.toBe('')
    for (const locale of locales) expect(Object.keys(FRAGMENT[locale]).sort()).toEqual([...wanted].sort())
  })

  it('is translated, not English copied, in every language that is not English', () => {
    for (const locale of locales) {
      if (locale === 'en') continue
      const same = wanted.filter(key => FRAGMENT[locale][key] === FRAGMENT.en[key])
      // A loanword a language really uses (Espresso, Rum, Scotch) may match;
      // a locale that matches English on most words was not translated.
      expect(same.length, `${locale}: ${same.join(', ')}`).toBeLessThanOrEqual(6)
    }
  })

  it('gives the picker its keys through the catalog convention', () => {
    const [weather] = momentGroups()
    expect(weather.labelKey).toBe('journal.choice-group.moment.weather')
    expect(weather.choices[0].labelKey).toBe('journal.choice.moment.sunny')
  })
})

describe('a moment answer', () => {
  it('stores the id for a starter word however it was spelled, and the text otherwise', () => {
    expect(storedMoment('Golden hour')).toBe('golden-hour')
    expect(storedMoment('golden-hour')).toBe('golden-hour')
    expect(storedMoment('  Close   Friends ')).toBe('close-friends')
    expect(storedMoment('  a quiet   harbour ')).toBe('a quiet harbour')
    expect(storedMoment(undefined)).toBe('')
  })

  it('reads an old page\'s English label as the id, with its group, and leaves the text alone', () => {
    const stored = 'Hot Chocolate'
    expect(readMoment(stored)).toEqual({ id: 'hot-chocolate', group: 'drinks' })
    expect(stored).toBe('Hot Chocolate')
    expect(readMoment('a quiet harbour')).toEqual({ text: 'a quiet harbour' })
    expect(readMoment(42)).toBeNull()
  })
})

describe('a moment label', () => {
  const holder = globalThis as { ioc?: unknown }
  const before = holder.ioc
  afterEach(() => { holder.ioc = before })

  it('comes through the language service by its key', () => {
    const asked: string[] = []
    holder.ioc = {
      get: (key: string) => key === I18N_IOC_KEY
        ? { t: (k: string) => { asked.push(k); return FRAGMENT.ja[k] ?? k } }
        : undefined,
    }
    expect(momentLabel('rooftop' as ValueId)).toBe('屋上')
    expect(momentGroupLabel('mood' as ValueId)).toBe('気分')
    expect(asked).toEqual(['journal.choice.moment.rooftop', 'journal.choice-group.moment.mood'])
  })
})
