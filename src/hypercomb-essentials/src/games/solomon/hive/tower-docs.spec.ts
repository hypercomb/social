// games/solomon/hive/tower-docs.spec.ts
//
// The Tower's records are never written before they are read: a climb kept
// in a slot survives a late store, the best climb is merged by the higher
// score, the keepsakes by union, and a refused record is no climb.

import { describe, expect, it } from 'vitest'
import { drawTowerRun } from '../rooms/tower-draw.js'
import { fullAdmitted, withHexSigs } from '../rooms/tower-draw.fixtures.test.js'
import { NO_TOWER_RUN, newTowerRun, type TowerRunDoc } from '../places/tower-run.js'
import {
  BEST_MEANING, KEEPSAKES_MEANING, RUN_MEANING, TowerRecords, keepTowerBest, keepTowerKeepsakes, keepTowerRun, mergeTowerBest,
  mergeTowerKeepsakes, whenTowerDocRead, type TowerBest,
} from './tower-docs.js'
import { MemoryTowerStore, settle } from './tower-store.fixtures.test.js'

function aClimb(seed = 5): TowerRunDoc {
  return newTowerRun(seed, drawTowerRun(seed, withHexSigs(fullAdmitted())), 'none')!
}

const best = (score: number, runs: number, at = score): TowerBest => ({ version: 1, score, world: 2, slot: 3, seed: 9, runs, at })

describe('a climb kept in a save slot', () => {
  it('is not written before the slot has been read, and a late store keeps it', async () => {
    const store = new MemoryTowerStore()
    const kept = aClimb(5)
    store.put(RUN_MEANING, kept, 'slot-2')
    const records = new TowerRecords(store.whenStore)
    const doc = records.run(2)
    // Before the store answers: no climb shows, and a new one cannot be written over it.
    expect(doc.value).toEqual(NO_TOWER_RUN)
    expect(keepTowerRun(doc, aClimb(6))).toBe(false)
    store.open()
    await whenTowerDocRead(doc)
    expect(doc.value).toEqual(kept)
    await settle()
    expect(store.writes).toHaveLength(0)
    expect(store.holds(RUN_MEANING, 'slot-2')).toEqual(kept)
  })

  it('once read, a write lands in its own slot only', async () => {
    const store = new MemoryTowerStore()
    store.open()
    const records = new TowerRecords(store.whenStore)
    const doc = records.run(3)
    await whenTowerDocRead(doc)
    const climb = aClimb(7)
    expect(keepTowerRun(doc, climb)).toBe(true)
    await settle()
    expect(store.holds(RUN_MEANING, 'slot-3')).toEqual(climb)
    expect(store.holds(RUN_MEANING, 'slot-1')).toBeUndefined()
  })

  it('a record that cannot be read whole is no climb, and the next write replaces it', async () => {
    const store = new MemoryTowerStore()
    store.put(RUN_MEANING, { ...aClimb(5), extra: true }, 'slot-1')
    store.open()
    const doc = new TowerRecords(store.whenStore).run(1)
    await whenTowerDocRead(doc)
    expect(doc.value).toEqual(NO_TOWER_RUN)
    const climb = aClimb(8)
    keepTowerRun(doc, climb)
    await settle()
    expect(store.holds(RUN_MEANING, 'slot-1')).toEqual(climb)
  })

  it('a reset clears the slot at once, and the climb a late store held does not come back', async () => {
    const store = new MemoryTowerStore()
    store.put(RUN_MEANING, aClimb(5), 'slot-1')
    const records = new TowerRecords(store.whenStore)
    records.clearRun(1)
    store.open()
    await settle()
    expect(records.run(1).value).toEqual(NO_TOWER_RUN)
    expect(store.holds(RUN_MEANING, 'slot-1')).toEqual(NO_TOWER_RUN)
  })
})

describe('the best climb', () => {
  it('merges by the higher score and keeps the most climbs begun', () => {
    expect(mergeTowerBest(best(9000, 4), best(5000, 5))).toEqual({ ...best(9000, 4), runs: 5 })
    expect(mergeTowerBest(best(5000, 5), best(9000, 2))).toEqual({ ...best(9000, 2), runs: 5 })
  })

  it('waits for the stored best before it writes, and never lowers it', async () => {
    const store = new MemoryTowerStore()
    store.put(BEST_MEANING, best(12000, 3))
    const doc = new TowerRecords(store.whenStore).best()
    const written = keepTowerBest(doc, stored => ({ ...stored, score: 4000, runs: stored.runs + 1, at: 1 }))
    await settle()
    expect(store.writes).toHaveLength(0)
    store.open()
    await written
    await settle()
    expect(store.holds(BEST_MEANING)).toEqual({ ...best(12000, 3), runs: 4 })
  })

  it('writes nothing when nothing changes', async () => {
    const store = new MemoryTowerStore()
    store.put(BEST_MEANING, best(12000, 3))
    store.open()
    const doc = new TowerRecords(store.whenStore).best()
    await keepTowerBest(doc, () => best(100, 1))
    await settle()
    expect(store.writes).toHaveLength(0)
  })
})

describe('the keepsakes', () => {
  it('merge by union', () => {
    expect(mergeTowerKeepsakes({ version: 1, pieces: ['a', 'b'], sets: ['s'], looks: [] }, { version: 1, pieces: ['b', 'c'], sets: [], looks: ['coat'] }))
      .toEqual({ version: 1, pieces: ['a', 'b', 'c'], sets: ['s'], looks: ['coat'] })
  })

  it('a keepsake found before the collection is read joins it, never replaces it', async () => {
    const store = new MemoryTowerStore()
    store.put(KEEPSAKES_MEANING, { version: 1, pieces: ['old-one', 'old-two'], sets: ['old-set'], looks: ['old-look'] })
    const doc = new TowerRecords(store.whenStore).keepsakes()
    const written = keepTowerKeepsakes(doc, { pieces: ['new-one'] })
    await settle()
    expect(store.writes).toHaveLength(0)
    store.open()
    await written
    await settle()
    expect(store.holds(KEEPSAKES_MEANING)).toEqual({ version: 1, pieces: ['old-one', 'old-two', 'new-one'], sets: ['old-set'], looks: ['old-look'] })
  })
})
