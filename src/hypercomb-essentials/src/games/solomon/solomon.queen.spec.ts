// games/solomon/solomon.queen.spec.ts
//
// The game's two words: /solomons-kingdom (with `tower` and `look`) and /solomon
// (kept as it was), both doors to one drone, both speaking as Solomon's Kingdom, and both
// answering instead of opening while the game is switched off.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { SolomonsKingdomQueenBee, SolomonQueenBee } from './solomon.queen.js'

const held = new Map<string, unknown>()
;(window as unknown as { ioc: unknown }).ioc = { get: (key: string) => held.get(key) }

const calls: string[] = []
const fakeDrone = {
  gameDormant: false,
  active: false,
  open() { calls.push('open'); this.active = true },
  close() { calls.push('close'); this.active = false },
  openDesigner() { calls.push('design') },
  openTower() { calls.push('tower') },
  async openLook() { calls.push('look') },
  toggle() { calls.push('toggle'); this.active = !this.active; return this.active },
}

const logs: string[] = []
EffectBus.on<{ message: string }>('activity:log', payload => { if (payload) logs.push(payload.message) })

const solomonsKingdom = new SolomonsKingdomQueenBee()
const solomon = new SolomonQueenBee()

beforeEach(() => {
  held.clear()
  held.set('@diamondcoreprocessor.com/SolomonDrone', fakeDrone)
  fakeDrone.gameDormant = false
  fakeDrone.active = false
  calls.length = 0
  logs.length = 0
})

describe('/solomons-kingdom', () => {
  it('is its own word, beside /solomon, with tower and look among its options', () => {
    expect(solomonsKingdom.command).toBe('solomons-kingdom')
    expect(solomonsKingdom.descriptionKey).toBe('slash.solomons-kingdom')
    expect(solomonsKingdom.options).toEqual(['on', 'off', 'design', 'tower', 'look'])
    expect(solomonsKingdom.slashComplete('t')).toEqual(['tower'])
    expect(solomonsKingdom.slashComplete('l')).toEqual(['look'])
    expect(solomonsKingdom.slashComplete('')).toEqual(['on', 'off', 'design', 'tower', 'look'])
  })

  it('tower goes straight to the Tower', async () => {
    await solomonsKingdom.invoke('tower')
    expect(calls).toEqual(['tower'])
    expect(logs).toEqual(["Solomon's Kingdom — the Tower"])
  })

  it('opens, closes, designs and toggles like /solomon', async () => {
    await solomonsKingdom.invoke('on')
    await solomonsKingdom.invoke('off')
    await solomonsKingdom.invoke('design')
    await solomonsKingdom.invoke('')
    expect(calls).toEqual(['open', 'close', 'design', 'toggle'])
    expect(logs).toEqual(["Solomon's Kingdom — opened", "Solomon's Kingdom — closed", "Solomon's Kingdom — designer", "Solomon's Kingdom — opened"])
  })

  it('answers instead of opening while the game is switched off', async () => {
    fakeDrone.gameDormant = true
    await solomonsKingdom.invoke('tower')
    expect(calls).toEqual([])
    expect(logs).toEqual(["Solomon's Kingdom is switched off — light it in Beehaviors"])
  })

  it('says so when the game is not here', async () => {
    held.clear()
    await solomonsKingdom.invoke('tower')
    expect(logs).toEqual(["Solomon's Kingdom is unavailable"])
  })

  it('look asks the drone for the look view, without opening the game', async () => {
    await solomonsKingdom.invoke('look')
    expect(calls).toEqual(['look'])
    expect(logs).toEqual(["Solomon's Kingdom — the look"])
  })

  it('look answers instead of opening while the game is switched off', async () => {
    fakeDrone.gameDormant = true
    await solomonsKingdom.invoke('look')
    expect(calls).toEqual([])
    expect(logs).toEqual(["Solomon's Kingdom is switched off — light it in Beehaviors"])
  })
})

describe('/solomon, the first word, kept', () => {
  it('keeps its own options: no tower, no look', () => {
    expect(solomon.command).toBe('solomon')
    expect(solomon.descriptionKey).toBe('slash.solomon')
    expect(solomon.options).toEqual(['on', 'off', 'design'])
    expect(solomon.slashComplete('t')).toEqual([])
    expect(solomon.slashComplete('l')).toEqual([])
  })

  it('toggles on any other word, as it always did, tower included', async () => {
    await solomon.invoke('tower')
    expect(calls).toEqual(['toggle'])
    expect(logs).toEqual(["Solomon's Kingdom — opened"])
  })

  it('opens the designer, speaking as Solomon\'s Kingdom', async () => {
    await solomon.invoke('designer')
    expect(calls).toEqual(['design'])
    expect(logs).toEqual(["Solomon's Kingdom — designer"])
  })

  it('answers instead of opening while the game is switched off', async () => {
    fakeDrone.gameDormant = true
    await solomon.invoke('on')
    expect(calls).toEqual([])
    expect(logs).toEqual(["Solomon's Kingdom is switched off — light it in Beehaviors"])
  })
})

describe('what both words say', () => {
  it('uses the shared game title in responses', async () => {
    for (const queen of [solomonsKingdom, solomon]) {
      for (const word of ['on', 'off', 'design', 'tower', '']) await queen.invoke(word)
    }
    held.clear()
    await solomonsKingdom.invoke('')
    fakeDrone.gameDormant = true
    held.set('@diamondcoreprocessor.com/SolomonDrone', fakeDrone)
    await solomon.invoke('')
    const said = [...logs, solomonsKingdom.description, solomon.description]
    expect(said.length).toBeGreaterThan(10)
    for (const line of said) expect(line).toContain("Solomon's Kingdom")
    expect(solomonsKingdom.examples[0]?.input).toBe('/solomons-kingdom tower')
  })
})

describe('the words in every catalog', () => {
  const CATALOGS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'hypercomb-shared', 'i18n')
  const LOCALES = ['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh']
  const KEYS = ['slash.solomons-kingdom', 'command-line.solomons-kingdom', 'slash.solomon', 'command-line.solomon', 'slash.story']
  const read = (locale: string): Record<string, string> => JSON.parse(readFileSync(join(CATALOGS, `${locale}.json`), 'utf8'))

  it("each of the 14 names Solomon's Kingdom for both words and for the story word", () => {
    for (const locale of LOCALES) {
      const catalog = read(locale)
      for (const key of KEYS) {
        const value = catalog[key]
        expect(value, `${locale} ${key}`).toContain("Solomon's Kingdom")
      }
    }
  })

  it("lists tower and look among /solomons-kingdom's options only", () => {
    for (const locale of LOCALES) {
      const catalog = read(locale)
      expect(catalog['slash.solomons-kingdom'], locale).toMatch(/on \| off \| design \| tower \| look$/)
      expect(catalog['slash.solomon'], locale).toMatch(/on \| off \| design[ （(]/)
      expect(catalog['slash.solomon'], locale).not.toMatch(/\| tower/)
      expect(catalog['slash.solomon'], locale).not.toMatch(/\| look/)
    }
  })
})
