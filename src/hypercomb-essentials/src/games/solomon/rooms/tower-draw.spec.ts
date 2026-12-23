// games/solomon/rooms/tower-draw.spec.ts
//
// The climb's draw: pinned for seeds 1 to 20, for a short pool and for a
// resume that draws one slot again; the same plan whatever order the content
// arrived in; tiers in rank order; no room twice; the shop's rules.

import { describe, expect, it } from 'vitest'
import {
  TOWER_BOSS_SLOT, TOWER_DRAW_ATTEMPTS, TOWER_OPENER_SLOT, TOWER_SHOP_OFFERS, TOWER_SHOWCASE_SLOT, STOREY_SLOTS, TOWER_TIER_A_SLOTS, TOWER_TIER_B_SLOTS, TOWER_LANDINGS, TOWER_STOREYS,
  drawTowerRun, isWholeTowerWorld, redrawSlot, towerSlotRole, keptVaultGlints, type AdmittedSet, type TowerPlan,
} from './tower-draw.js'
import { OFFERS, fullAdmitted, worldMember, worldRooms } from './tower-draw.fixtures.test.js'

/** FNV-1a over the plan's JSON, in hex: one short line per seed. */
function digest(plan: TowerPlan): string {
  let hash = 0x811c9dc5
  for (const char of JSON.stringify(plan)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 0x01000193) >>> 0 }
  return hash.toString(16).padStart(8, '0')
}

/** A storey as a person reads it: the world, then each slot without its `sig-<world>-` prefix. */
function readable(plan: TowerPlan): string[] {
  return plan.storeys.map(storey => {
    const prefix = storey.world.replace('sig-world-', 'sig-') + '-'
    const short = (sig: string | null): string => (sig === null ? '-' : sig.replace(prefix, ''))
    return `${storey.world.replace('sig-world-', '')}: ${storey.slots.map(short).join(' ')} | vault ${short(storey.vaultRoom)} | keepsakes ${storey.keepsakeRooms.map(short).join(' ')} | short ${storey.shortBy}`
  })
}

const SEED_DIGESTS: readonly string[] = [
  '5004abb9', 'b0c35ff4', '55a0555d', 'e5d0458e', 'e03f0abf',
  'b1255d72', '7c207fc2', 'c6b726e6', 'be07b5d6', '825e15ee',
  '1b9baa50', '03185392', '247c6232', '2fe19e60', '93bcfc9a',
  '683045ad', 'b43c80df', '8629b4ec', 'c977e357', 'db595794',
]

const SEED_ONE: readonly string[] = [
  'w1: opener-0 a2 a3 a5 showcase b1 b3 b4 b7 boss | vault b1 | keepsakes a5 b1 b4 | short 0',
  'x2: opener-0 a1 a2 a3 showcase b1 b2 b3 b4 boss | vault a1 | keepsakes a3 b3 b4 | short 0',
  'w3: opener-0 a3 a4 a6 showcase b2 b3 b4 b6 boss | vault b6 | keepsakes a4 b2 b3 | short 0',
  'w4: opener-0 a1 a3 a6 showcase b2 b5 b6 b7 boss | vault b2 | keepsakes b7 b6 a1 | short 0',
  'w5: opener-0 a1 a6 a7 showcase b2 b3 b5 b7 boss | vault a7 | keepsakes b3 a6 b2 | short 0',
]

describe('the draw, pinned', () => {
  it('draws seeds 1 to 20 exactly as pinned', () => {
    const admitted = fullAdmitted()
    const digests = Array.from({ length: 20 }, (_, index) => digest(drawTowerRun(index + 1, admitted)))
    expect(digests).toEqual(SEED_DIGESTS)
    expect(readable(drawTowerRun(1, admitted))).toEqual(SEED_ONE)
  })
})

/** A climb with only one world, on the first storey, with `a` and `b` pool rooms. */
function oneWorld(a: number, b: number): AdmittedSet {
  return { worlds: [{ sig: 'sig-world-w1', world: worldMember('w1', 1, 'cellar') }], rooms: worldRooms('w1', 'cellar', a, b), items: OFFERS }
}

describe('a short pool', () => {
  it('with tier A at 2 and tier B at 0, runs the fixed rooms and the two it has, and counts the rest short', () => {
    const plan = drawTowerRun(7, oneWorld(2, 0))
    expect(readable(plan)[0]).toBe('w1: opener-0 a1 a2 - showcase - - - - boss | vault a1 | keepsakes a2 a1 | short 5')
    // The other storeys have no world at all.
    for (const storey of plan.storeys.slice(1)) expect(storey).toEqual({ world: '', slots: new Array(STOREY_SLOTS).fill(null), vaultRoom: null, keepsakeRooms: [], shortBy: STOREY_SLOTS })
  })

  it('borrows across tiers before it shrinks: tier A takes tier B gentlest left over', () => {
    expect(readable(drawTowerRun(7, oneWorld(2, 6)))[0]).toBe('w1: opener-0 a1 a2 b3 showcase b1 b2 b5 b6 boss | vault a2 | keepsakes b2 a1 a2 | short 0')
  })

  it('tier B takes tier A hardest left over', () => {
    expect(readable(drawTowerRun(7, oneWorld(6, 2)))[0]).toBe('w1: opener-0 a4 a5 a6 showcase a2 a3 b1 b2 boss | vault a3 | keepsakes a5 a2 a3 | short 0')
  })

  it('a whole world is chosen over one with too few pool rooms', () => {
    const admitted: AdmittedSet = {
      worlds: [{ sig: 'sig-world-a', world: worldMember('a', 1, 'cellar') }, { sig: 'sig-world-b', world: worldMember('b', 1, 'kiln') }],
      rooms: [...worldRooms('a', 'cellar', 3, 3), ...worldRooms('b', 'kiln', 3, 4)],
      items: [],
    }
    expect(isWholeTowerWorld(admitted, admitted.worlds[0]!.world)).toBe(false)
    expect(isWholeTowerWorld(admitted, admitted.worlds[1]!.world)).toBe(true)
    for (let seed = 1; seed <= 20; seed++) expect(drawTowerRun(seed, admitted).storeys[0]!.world).toBe('sig-world-b')
  })
})

describe('a resume that cannot read one room', () => {
  it('draws only that slot again, from the same stream, never a room the climb already holds', () => {
    const admitted = fullAdmitted()
    const plan = drawTowerRun(1, admitted)
    const lost = plan.storeys[0]!.slots[2]!
    expect(lost).toBe('sig-w1-a3')
    const without: AdmittedSet = { ...admitted, rooms: admitted.rooms.filter(entry => entry.sig !== lost) }
    const again = redrawSlot(1, without, plan, 0, 2)
    expect(again).toBe('sig-w1-a7')
    const held = new Set(plan.storeys.flatMap(storey => storey.slots))
    expect(held.has(again)).toBe(false)
    // The same call always answers the same.
    expect(redrawSlot(1, without, plan, 0, 2)).toBe(again)
  })

  it('a lost fixed room is drawn again from its own role', () => {
    const admitted = fullAdmitted()
    const plan = drawTowerRun(4, admitted)
    const lost = plan.storeys[2]!.slots[TOWER_OPENER_SLOT]!
    const without: AdmittedSet = { ...admitted, rooms: admitted.rooms.filter(entry => entry.sig !== lost) }
    const again = redrawSlot(4, without, plan, 2, TOWER_OPENER_SLOT)
    expect(again).not.toBe(lost)
    expect(again).toMatch(/^sig-w3-opener-/)
  })

  it('with nothing left to draw, the slot is skipped', () => {
    const admitted = oneWorld(3, 4)
    const plan = drawTowerRun(2, admitted)
    const lost = plan.storeys[0]!.slots[TOWER_TIER_B_SLOTS[0]!]!
    const without: AdmittedSet = { ...admitted, rooms: admitted.rooms.filter(entry => entry.sig !== lost) }
    expect(redrawSlot(2, without, plan, 0, TOWER_TIER_B_SLOTS[0]!)).toBeNull()
  })
})

describe('the draw, its rules', () => {
  it('draws the same plan whatever order the content arrived in', () => {
    const admitted = fullAdmitted()
    const reversed: AdmittedSet = { worlds: [...admitted.worlds].reverse(), rooms: [...admitted.rooms].reverse(), items: [...admitted.items].reverse() }
    for (let seed = 1; seed <= 20; seed++) expect(drawTowerRun(seed, reversed)).toEqual(drawTowerRun(seed, admitted))
  })

  it('puts each tier in rank order, holds the fixed rooms in place and never draws a room twice', () => {
    const admitted = fullAdmitted()
    const rank = new Map(admitted.rooms.map(entry => [entry.sig, entry.room]))
    for (let seed = 1; seed <= 20; seed++) {
      const plan = drawTowerRun(seed, admitted)
      expect(plan.storeys).toHaveLength(TOWER_STOREYS)
      const all = plan.storeys.flatMap(storey => storey.slots).filter(Boolean)
      expect(new Set(all).size).toBe(all.length)
      for (const storey of plan.storeys) {
        expect(rank.get(storey.slots[TOWER_OPENER_SLOT]!)?.role).toBe('opener')
        expect(rank.get(storey.slots[TOWER_SHOWCASE_SLOT]!)?.role).toBe('showcase')
        expect(rank.get(storey.slots[TOWER_BOSS_SLOT]!)?.role).toBe('boss')
        for (const tier of [TOWER_TIER_A_SLOTS, TOWER_TIER_B_SLOTS]) {
          const ranks = tier.map(slot => rank.get(storey.slots[slot]!)!.rank!)
          expect(ranks).toEqual([...ranks].sort((a, b) => a - b))
        }
        expect(storey.keepsakeRooms).toHaveLength(3)
        const pool = [...TOWER_TIER_A_SLOTS, ...TOWER_TIER_B_SLOTS].map(slot => storey.slots[slot])
        for (const sig of [storey.vaultRoom, ...storey.keepsakeRooms]) expect(pool).toContain(sig)
      }
    }
  })

  it('knows each slot by its role', () => {
    expect(Array.from({ length: STOREY_SLOTS }, (_, slot) => towerSlotRole(slot)).join(' ')).toBe('opener a a a showcase b b b b boss')
  })

  it('skips a room that is not proven, and stops after the attempts are spent', () => {
    const admitted = oneWorld(7, 7)
    const refused = new Set(['sig-w1-a1', 'sig-w1-a2', 'sig-w1-a3'])
    const plan = drawTowerRun(3, admitted, { proven: sig => !refused.has(sig) })
    for (const sig of plan.storeys[0]!.slots) expect(refused.has(sig ?? '')).toBe(false)
    // Each room is asked once: seventeen rooms, seventeen questions.
    let asked = 0
    const none = drawTowerRun(3, admitted, { proven: () => { asked++; return false } })
    expect(none.storeys[0]!.slots.every(slot => slot === null)).toBe(true)
    expect(asked).toBe(17)
    // A large pool of refused rooms stops at the attempts.
    asked = 0
    drawTowerRun(3, oneWorld(20, 20), { proven: () => { asked++; return false } })
    expect(asked).toBe(TOWER_DRAW_ATTEMPTS)
  })

  it('stocks each landing with offers that are unlocked, never two Spare candles', () => {
    const admitted = fullAdmitted()
    const name = new Map(OFFERS.map(entry => [entry.sig, entry.item]))
    for (let seed = 1; seed <= 20; seed++) {
      const plan = drawTowerRun(seed, admitted)
      expect(plan.shop).toHaveLength(TOWER_LANDINGS)
      for (const shelf of plan.shop) {
        expect(shelf).toHaveLength(TOWER_SHOP_OFFERS)
        expect(new Set(shelf).size).toBe(shelf.length)
        expect(shelf.filter(sig => name.get(sig)?.offer?.effect === 'life').length).toBeLessThanOrEqual(1)
        for (const sig of shelf) expect(name.get(sig)?.offer?.unlockedBy).toBeNull()
      }
    }
    const unlocked = drawTowerRun(1, admitted, { sets: new Set(['set-w1', 'set-w3', 'set-w4']) })
    expect(unlocked.shop.flat().some(sig => name.get(sig)?.offer?.unlockedBy !== null)).toBe(true)
    expect(drawTowerRun(1, admitted).shop).toEqual([
      ['sig-offer-ward', 'sig-offer-embers', 'sig-offer-life'],
      ['sig-offer-ward', 'sig-offer-embers', 'sig-offer-wax-drop'],
      ['sig-offer-life', 'sig-offer-wax-drop', 'sig-offer-ward'],
      ['sig-offer-wax-drop', 'sig-offer-ward', 'sig-offer-embers'],
    ])
  })

  it('keeps the Vault glints the seed chooses, the same each time', () => {
    const kept = keptVaultGlints(9, 2, 16, 10)
    expect(kept).toHaveLength(10)
    expect(new Set(kept).size).toBe(10)
    expect(kept.every(index => index >= 0 && index < 16)).toBe(true)
    expect(keptVaultGlints(9, 2, 16, 10)).toEqual(kept)
    expect(keptVaultGlints(9, 2, 4, 10)).toEqual([0, 1, 2, 3])
  })
})
