// games/solomon/hive/save-slots.spec.ts
//
// Starting a save slot over clears its Tower climb too, and only its own;
// a reset that could not be written clears nothing.

import { describe, expect, it } from 'vitest'
import { drawTowerRun } from '../rooms/tower-draw.js'
import { fullAdmitted, withHexSigs } from '../rooms/tower-draw.fixtures.test.js'
import { NO_TOWER_RUN, newTowerRun } from '../places/tower-run.js'
import { SAVE_SLOTS_KEY, SaveSlotStore, type SaveSlotId, type SaveSlotStorage } from './save-slots.js'
import { RUN_MEANING, TowerRecords, whenTowerDocRead } from './tower-docs.js'
import { MemoryTowerStore, settle } from './tower-store.fixtures.test.js'

function memoryStorage(): SaveSlotStorage & { readonly map: Map<string, string>; failing: boolean } {
  const map = new Map<string, string>()
  return {
    map, failing: false,
    getItem(key) { return map.get(key) ?? null },
    setItem(key, value) {
      if (this.failing) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' })
      map.set(key, value)
    },
  }
}

describe('a save slot reset', () => {
  it('clears that slot\'s climb, and no other', async () => {
    const storage = memoryStorage()
    const cleared: SaveSlotId[] = []
    const slots = new SaveSlotStore<{ n: number }>(storage, () => 1, id => cleared.push(id))
    slots.select(2)
    slots.save({ n: 2 })
    expect(slots.reset(2)).toBe(true)
    expect(cleared).toEqual([2])
    expect(slots.read(2)).toBeNull()
    expect(storage.map.has(SAVE_SLOTS_KEY)).toBe(true)
    await settle()
  })

  it('writes an inactive climb to the slot\'s own record', async () => {
    const store = new MemoryTowerStore()
    const climb = newTowerRun(3, drawTowerRun(3, withHexSigs(fullAdmitted())), 'none')!
    store.put(RUN_MEANING, climb, 'slot-1')
    store.put(RUN_MEANING, climb, 'slot-3')
    store.open()
    const records = new TowerRecords(store.whenStore)
    await whenTowerDocRead(records.run(3))
    const slots = new SaveSlotStore<unknown>(memoryStorage(), () => 1, id => records.clearRun(id))
    slots.reset(3)
    await settle()
    expect(store.holds(RUN_MEANING, 'slot-3')).toEqual(NO_TOWER_RUN)
    expect(store.holds(RUN_MEANING, 'slot-1')).toEqual(climb)
  })

  it('a reset that could not be written clears nothing', () => {
    const storage = memoryStorage()
    const cleared: SaveSlotId[] = []
    const slots = new SaveSlotStore<{ n: number }>(storage, () => 1, id => cleared.push(id))
    slots.save({ n: 1 })
    storage.failing = true
    expect(slots.reset(1)).toBe(false)
    expect(cleared).toEqual([])
    expect(slots.reset(7)).toBe(false)
    expect(cleared).toEqual([])
  })
})
