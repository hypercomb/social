import { describe, expect, it } from 'vitest'
import { takeItem } from './items.js'
import { createRoomWorld } from './world.js'
import { arena } from './tower-arenas.test.js'
import type { Item } from './types.js'

const room = arena('Charms', ['######', '#P..D#', '######'], { look: 'cellar', danger: 'none' })
const pickup = (kind: Item['kind']): Item => ({ kind, row: 1, col: 2, taken: false, reveal: 0 })
const bonuses = { keyMoon: true, gemSun: true, purseEmber: true }

describe('Tower pickup charms', () => {
  it('opens the door and refreshes each dial independently without stacking or shortening a full dial', () => {
    const w = createRoomWorld(room, { ...bonuses, foeRules: 'tower' })
    w.doorOpen = false
    takeItem(w, pickup('key'))
    expect(w.doorOpen).toBe(true)
    expect(w.tower).toMatchObject({ moon: 4, sun: 0 })
    const score = w.score
    takeItem(w, { ...pickup('jewel'), value: 5000 })
    expect(w.score).toBe(score + 5000)
    expect(w.tower).toMatchObject({ moon: 4, sun: 3 })
    takeItem(w, pickup('jewel'))
    expect(w.tower!.sun).toBe(3)
    w.tower!.moon = 7
    w.tower!.sun = 6
    takeItem(w, pickup('key'))
    takeItem(w, pickup('jewel'))
    expect(w.tower).toMatchObject({ moon: 7, sun: 6 })
  })

  it('banks a brimming ember once per purse while space lasts and always pays the score', () => {
    const w = createRoomWorld(room, { ...bonuses, foeRules: 'tower' })
    w.ammoCap = 1
    for (let i = 0; i < 2; i++) takeItem(w, { ...pickup('treasure'), value: 2000 })
    expect(w.ammo).toEqual([true])
    expect(w.score).toBe(4000)
  })

  it('keeps ordinary pickups unchanged without charms or outside Tower rules', () => {
    for (const w of [createRoomWorld(room, { foeRules: 'tower' }), createRoomWorld(room, bonuses)]) {
      takeItem(w, pickup('key'))
      takeItem(w, pickup('jewel'))
      takeItem(w, pickup('treasure'))
      expect(w.tower).toMatchObject({ moon: 0, sun: 0 })
      expect(w.ammo).toEqual([])
    }
  })
})
