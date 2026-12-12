// games/solomon/solomon.queen.spec.ts
//
// The game's two words: /hexwright (with `tower` and `look`) and /solomon
// (kept as it was), both doors to one drone, both speaking as Hexwright, and both
// answering instead of opening while the game is switched off.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { HexwrightQueenBee, SolomonQueenBee } from './solomon.queen.js'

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

const hexwright = new HexwrightQueenBee()
const solomon = new SolomonQueenBee()

beforeEach(() => {
  held.clear()
  held.set('@diamondcoreprocessor.com/SolomonDrone', fakeDrone)
  fakeDrone.gameDormant = false
  fakeDrone.active = false
  calls.length = 0
  logs.length = 0
})

describe('/hexwright', () => {
  it('is its own word, beside /solomon, with tower and look among its options', () => {
    expect(hexwright.command).toBe('hexwright')
    expect(hexwright.descriptionKey).toBe('slash.hexwright')
    expect(hexwright.options).toEqual(['on', 'off', 'design', 'tower', 'look'])
    expect(hexwright.slashComplete('t')).toEqual(['tower'])
    expect(hexwright.slashComplete('l')).toEqual(['look'])
    expect(hexwright.slashComplete('')).toEqual(['on', 'off', 'design', 'tower', 'look'])
  })

  it('tower goes straight to the Tower', async () => {
    await hexwright.invoke('tower')
    expect(calls).toEqual(['tower'])
    expect(logs).toEqual(['Hexwright — the Tower'])
  })

  it('opens, closes, designs and toggles like /solomon', async () => {
    await hexwright.invoke('on')
    await hexwright.invoke('off')
    await hexwright.invoke('design')
    await hexwright.invoke('')
    expect(calls).toEqual(['open', 'close', 'design', 'toggle'])
    expect(logs).toEqual(['Hexwright — opened', 'Hexwright — closed', 'Hexwright — designer', 'Hexwright — opened'])
  })

  it('answers instead of opening while the game is switched off', async () => {
    fakeDrone.gameDormant = true
    await hexwright.invoke('tower')
    expect(calls).toEqual([])
    expect(logs).toEqual(['Hexwright is switched off — light it in Beehaviors'])
  })

  it('says so when the game is not here', async () => {
    held.clear()
    await hexwright.invoke('tower')
    expect(logs).toEqual(['Hexwright is unavailable'])
  })

  it('look asks the drone for the look view, without opening the game', async () => {
    await hexwright.invoke('look')
    expect(calls).toEqual(['look'])
    expect(logs).toEqual(['Hexwright — the look'])
  })

  it('look answers instead of opening while the game is switched off', async () => {
    fakeDrone.gameDormant = true
    await hexwright.invoke('look')
    expect(calls).toEqual([])
    expect(logs).toEqual(['Hexwright is switched off — light it in Beehaviors'])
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
    expect(logs).toEqual(['Hexwright — opened'])
  })

  it('opens the designer, speaking as Hexwright', async () => {
    await solomon.invoke('designer')
    expect(calls).toEqual(['design'])
    expect(logs).toEqual(['Hexwright — designer'])
  })

  it('answers instead of opening while the game is switched off', async () => {
    fakeDrone.gameDormant = true
    await solomon.invoke('on')
    expect(calls).toEqual([])
    expect(logs).toEqual(['Hexwright is switched off — light it in Beehaviors'])
  })
})

describe('what both words say', () => {
  it('never names the game by its launcher label', async () => {
    for (const queen of [hexwright, solomon]) {
      for (const word of ['on', 'off', 'design', 'tower', '']) await queen.invoke(word)
    }
    held.clear()
    await hexwright.invoke('')
    fakeDrone.gameDormant = true
    held.set('@diamondcoreprocessor.com/SolomonDrone', fakeDrone)
    await solomon.invoke('')
    const said = [...logs, hexwright.description, solomon.description, ...[hexwright, solomon].flatMap(q => q.examples?.map(e => e.result) ?? [])]
    expect(said.length).toBeGreaterThan(10)
    for (const line of said) expect(line).not.toMatch(/solomon/i)
  })
})

describe('the words in every catalog', () => {
  const CATALOGS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'hypercomb-shared', 'i18n')
  const LOCALES = ['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh']
  const KEYS = ['slash.hexwright', 'command-line.hexwright', 'slash.solomon', 'command-line.solomon', 'slash.story']
  const read = (locale: string): Record<string, string> => JSON.parse(readFileSync(join(CATALOGS, `${locale}.json`), 'utf8'))

  it('each of the 14 says Hexwright for both words and for the story word, and never the old title', () => {
    for (const locale of LOCALES) {
      const catalog = read(locale)
      for (const key of KEYS) {
        const value = catalog[key]
        expect(value, `${locale} ${key}`).toMatch(/Hexwright|ヘクスライト/)
        expect(value, `${locale} ${key}`).not.toMatch(/solomon|ソロモン|所罗门|솔로몬|соломон|سليمان|सोलोमन/i)
      }
    }
  })

  it("lists tower and look among /hexwright's options only", () => {
    for (const locale of LOCALES) {
      const catalog = read(locale)
      expect(catalog['slash.hexwright'], locale).toMatch(/on \| off \| design \| tower \| look$/)
      expect(catalog['slash.solomon'], locale).toMatch(/on \| off \| design[ （(]/)
      expect(catalog['slash.solomon'], locale).not.toMatch(/\| tower/)
      expect(catalog['slash.solomon'], locale).not.toMatch(/\| look/)
    }
  })
})
