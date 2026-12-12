// games/solomon/parts/built-ins.spec.ts
//
// The game's own members: one foe for each engine foe kind and one item for
// each engine item kind, each a canonical text that reads, wearing the names
// the game shows and the look its painter draws by.

import { describe, expect, it } from 'vitest'
import { ENEMY_KINDS, ITEM_KINDS } from '../rooms/room-format.js'
import { BUILT_IN_SUPPLIER } from './built-in-supplier.js'
import { BUILT_IN_FOES, BUILT_IN_ITEMS, BUILT_IN_ROWS, BUILT_IN_TUNE_ROWS } from './built-ins.js'
import { TUNE_MEANING } from './content-words.js'
import { FOE_LOOK_WORDS, readMember, writeFoeMember, writeItemMember, type FoeMember, type ItemMember } from './content-members.js'

const FOE_NAMES: Readonly<Record<string, string>> = {
  goblin: 'Bramble imp', gargoil: 'Kiln face', dragon: 'Slag tortoise', saramandor: 'Flint hare', ghost: 'Murk',
  neul: 'Dusk owlet', sparkball: 'Fizz', demonhead: 'Echo', panel: 'Watch glyph',
}
/** The look word each foe kind is drawn by (art/foe-sprites.ts FOE_LOOKS). */
const FOE_LOOKS_BY_KIND: Readonly<Record<string, string>> = {
  goblin: 'bramble-imp', gargoil: 'kiln-face', dragon: 'slag-tortoise', saramandor: 'flint-hare', ghost: 'murk',
  neul: 'dusk-owlet', sparkball: 'fizz', demonhead: 'echo', panel: 'watch-glyph',
}
const ITEM_NAMES: Readonly<Record<string, string>> = {
  key: 'Key', jewel: 'Hex gem', treasure: 'Purse', bell: 'Chime', fairy: 'Wisp', jar: 'Ember jar', superjar: 'Brimming jar',
  scroll: 'Tinder roll', hourglass: 'Wax drop', hourglassHalf: 'Half drop', life: 'Spare candle', seal: 'Glyph',
  zodiac: 'Star chart', wings: 'Kite', pageTime: 'Sun dial', pageSpace: 'Moon dial', princess: 'the Keeper',
  stele: 'Stele', chest: 'Chest', barrier: 'Sealed stone',
}

describe('the built-in members', () => {
  it('has one foe for each engine foe kind, wearing its own behaviour at its shipped tuning', () => {
    expect(BUILT_IN_FOES.map(foe => foe.id).sort()).toEqual([...ENEMY_KINDS].sort())
    for (const foe of BUILT_IN_FOES) {
      expect(foe.name).toBe(FOE_NAMES[foe.id])
      expect([foe.behaviour, foe.look, foe.speed, foe.wake]).toEqual([foe.id, FOE_LOOKS_BY_KIND[foe.id], 1, 0])
    }
  })

  it('gives each foe the look word its portrait painter draws it by', () => {
    for (const foe of BUILT_IN_FOES) {
      expect(FOE_LOOK_WORDS.has(foe.look), foe.look).toBe(true)
      expect(foe.look).not.toBe(foe.id)
    }
  })

  it('ships the twelve built-in tunes, each a tune member with its own id', () => {
    expect(BUILT_IN_TUNE_ROWS).toHaveLength(12)
    const ids = new Set<string>()
    for (const row of BUILT_IN_TUNE_ROWS) {
      const reading = readMember(row)
      expect(reading.ok && reading.meaning).toBe(TUNE_MEANING)
      if (reading.ok) ids.add(reading.value.id)
    }
    expect(ids.size).toBe(12)
    expect(ids).toContain('wound-tight')
    expect(BUILT_IN_ROWS).toEqual(expect.arrayContaining([...BUILT_IN_TUNE_ROWS]))
  })

  it('has one item for each engine item kind, and the glint', () => {
    const ids = BUILT_IN_ITEMS.map(item => item.id)
    expect(ids.filter(id => id !== 'glint').sort()).toEqual([...ITEM_KINDS].sort())
    expect(ids).toContain('glint')
    for (const item of BUILT_IN_ITEMS) {
      if (item.id !== 'glint') expect(item.name).toBe(ITEM_NAMES[item.id])
      expect(item.look).toBe(item.id)
      expect(item.offer ?? item.charm).toBeUndefined()
    }
  })

  it('ships every member as the one text it reads back from', () => {
    expect(BUILT_IN_ROWS).toEqual([...BUILT_IN_FOES.map(writeFoeMember), ...BUILT_IN_ITEMS.map(writeItemMember), ...BUILT_IN_TUNE_ROWS])
    const read = BUILT_IN_ROWS.map(row => readMember(row))
    expect(read.filter(reading => !reading.ok)).toEqual([])
    const values = read.map(reading => (reading.ok ? reading.value : null))
    expect(values.slice(0, BUILT_IN_FOES.length)).toEqual(BUILT_IN_FOES as readonly FoeMember[])
    expect(values.slice(BUILT_IN_FOES.length, BUILT_IN_FOES.length + BUILT_IN_ITEMS.length)).toEqual(BUILT_IN_ITEMS as readonly ItemMember[])
    expect(new Set(BUILT_IN_ROWS).size).toBe(BUILT_IN_ROWS.length)
  })

  it('is what the built-in supplier hands over', async () => {
    expect(await BUILT_IN_SUPPLIER.load()).toBe(BUILT_IN_ROWS)
  })
})
