// games/bubble/look/look.words.spec.ts

import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { TASK_CARDS } from '../engine/task-fit.js'
import { TASK_WORDS } from '../engine/types.js'
import { LOOK_WORDS } from './look.words.js'

const here = dirname(fileURLToPath(import.meta.url))
const SHARED_I18N = join(here, '..', '..', '..', '..', '..', 'hypercomb-shared', 'i18n')
const PLACEHOLDER = /\{[a-z]+\}/g

/** The host's plural rule (runtime i18n.service.ts): `.one` at 1, else `.other`, then the count filled in. */
function say(locale: string, key: string, count: number): string {
  const words = LOOK_WORDS[locale]
  const text = (count === 1 ? words[`${key}.one`] : undefined) ?? words[`${key}.other`] ?? words[key]
  return text.replace('{count}', String(count))
}

describe('LOOK_WORDS', () => {
  it('carries the same 14 locales as the host catalogs', () => {
    const catalogs = readdirSync(SHARED_I18N).filter(name => /^[a-z]{2}\.json$/.test(name)).map(name => name.slice(0, 2))
    expect(Object.keys(LOOK_WORDS).sort()).toEqual(catalogs.sort())
    expect(catalogs).toHaveLength(14)
  })

  it('gives every locale every English key, none empty, with the same placeholders', () => {
    const english = LOOK_WORDS.en
    for (const [locale, words] of Object.entries(LOOK_WORDS)) {
      expect(Object.keys(words).sort(), locale).toEqual(Object.keys(english).sort())
      for (const [key, text] of Object.entries(words)) {
        expect(text.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
        expect((text.match(PLACEHOLDER) ?? []).sort(), `${locale} ${key}`).toEqual((english[key].match(PLACEHOLDER) ?? []).sort())
      }
    }
  })

  it('names the slot tiers "Warm-up pool" and "Main pool", never easy or hard', () => {
    expect(LOOK_WORDS.en['look.tier.easy']).toBe('Warm-up pool')
    expect(LOOK_WORDS.en['look.tier.hard']).toBe('Main pool')
    expect(Object.values(LOOK_WORDS.en).filter(text => /easy pool|hard pool/i.test(text))).toEqual([])
  })

  it('says an off pack is off on this hive and where to switch it on', () => {
    expect(LOOK_WORDS.en['look.off-here']).toBe('Off on this hive')
    expect(LOOK_WORDS.en['look.desk']).toBe('Switch it on the hosts desk')
  })

  it('counts the hushbell stalks: "1 round", "3 rounds", "5 rounds", and it is never sold', () => {
    expect([1, 3, 5].map(count => say('en', 'look.rounds', count))).toEqual(['1 round', '3 rounds', '5 rounds'])
    expect(LOOK_WORDS.en['look.hushbell.note']).toBe('Grows now and then in a round. Never sold.')
  })

  it('carries the compass, reed, stage and stir lines', () => {
    expect(LOOK_WORDS.en['look.compass.note']).toBe('Dealt once in each world, in a round with stinger bubbles. Never sold.')
    expect(LOOK_WORDS.en['look.reed.note']).toBe('Dealt twice in each world. Never sold. Kept until you lose a bee.')
    expect(LOOK_WORDS.en['look.perk.stages']).toBe('Taken again in a round: II, then III')
    expect(LOOK_WORDS.en['look.thistle.stir']).toBe('Pests stir while a bee holds it.')
  })

  it('names a card for each climb goal', () => {
    expect(['keys', 'levers', 'tide', 'carry'].map(goal => LOOK_WORDS.en[`look.goal.${goal}`])).toEqual(
      ['Pollen keys', 'Levers and gates', 'Honey tide', 'Royal jelly'],
    )
  })

  it('carries every task card, its English the game\'s own TASK_CARDS', () => {
    for (const word of TASK_WORDS) expect(LOOK_WORDS.en[`look.task.${word}`], word).toBe(TASK_CARDS[word])
  })

  it('names the bonus and gem rooms a round may be placed in', () => {
    expect([LOOK_WORDS.en['look.at.bonus'], LOOK_WORDS.en['look.at.gem']]).toEqual(['Bonus room', 'Gem room'])
  })
})
