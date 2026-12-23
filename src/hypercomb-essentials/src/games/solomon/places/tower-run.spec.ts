// games/solomon/places/tower-run.spec.ts
//
// A kept climb is read strictly, and the rules that move it on: where the
// climb goes after a room, the wallet, charms earned and shown at the next
// room's start, the wax bonus, the shop, keepsake sets and held offers.

import { describe, expect, it } from 'vitest'
import { drawTowerRun, type TowerPlan } from '../rooms/tower-draw.js'
import { fullAdmitted, hexSig, withHexSigs } from '../rooms/tower-draw.fixtures.test.js'
import {
  GLINT_PICKUP_POINTS, GLINT_POINTS, KITE_WAX_FACTOR, SET_BONUS, SET_LIVES, WAX_BONUS_DIVISOR, WORLD_CLEAR_BONUS,
} from './tower-numbers.js'
import {
  NO_TOWER_RUN, afterTowerRoom, buyTowerOffer, clearTowerWorld, countTowerSkill, endTowerRun, findTowerGlint, findTowerPiece,
  firstTowerSlot, newTowerRun, nextTowerSlot, readTowerPlan, readTowerRunDoc, spendTowerHeld, startTowerRoom, towerClimbStart,
  towerHeldFor, towerWallet, towerWaxBonus, winTowerRoom, type TowerCharmRule, type TowerRoomResult, type TowerRunDoc, type TowerShopOffer,
} from './tower-run.js'

const plan = (): TowerPlan => drawTowerRun(5, withHexSigs(fullAdmitted()))
const climb = (): TowerRunDoc => newTowerRun(5, plan(), 'done')!

/** A plan with holes: storey 0 lacks slots 1 and 9, storey 1 is empty. */
function holedPlan(): TowerPlan {
  const base = plan()
  const storeys = base.storeys.map(storey => ({ ...storey, slots: [...storey.slots] }))
  storeys[0]!.slots[1] = null
  storeys[0]!.slots[9] = null
  storeys[1] = { world: '', slots: new Array(10).fill(null), vaultRoom: null, keepsakeRooms: [], shortBy: 10 }
  return { storeys, shop: base.shop }
}

const RULES: TowerCharmRule[] = [
  { id: 'thimble', effect: 'ember-start', counter: 'crush', count: 3 },
  { id: 'glove', effect: 'ward-once', counter: 'clean', count: 2 },
  { id: 'wick', effect: 'candle-slow', counter: 'wick', count: 1 },
]

const result = (over: Partial<TowerRoomResult> = {}): TowerRoomResult => ({
  score: 1000, lives: 3, wisps: 1, ammo: [false, true], ammoCap: 3, kit: ['tinder'], weapon: null, spell: null,
  life: 4000, lifeStart: 10000, hurt: true, kite: false, ...over,
})

const OFFER = (effect: TowerShopOffer['effect'], price: number, amount = 1): TowerShopOffer => ({ id: `offer-${effect}`, name: effect, effect, amount, price })

describe('reading a kept climb', () => {
  it('reads a fresh climb back whole, through JSON', () => {
    const run = climb()
    expect(readTowerRunDoc(JSON.parse(JSON.stringify(run)))).toEqual(run)
    expect(readTowerPlan(JSON.parse(JSON.stringify(run.plan)))).toEqual(run.plan)
  })

  it.each<[string, (raw: Record<string, unknown>) => void]>([
    ['a field it does not know', raw => { raw['extra'] = 1 }],
    ['a missing field', raw => { delete raw['score'] }],
    ['another version', raw => { raw['version'] = 2 }],
    ['a seed past 32 bits', raw => { raw['seed'] = 2 ** 32 }],
    ['a negative score', raw => { raw['score'] = -1 }],
    ['an unknown network word', raw => { raw['network'] = 'some' }],
    ['a phase past the storeys', raw => { raw['phase'] = { kind: 'room', world: 5, slot: 0 } }],
    ['a landing before the first storey', raw => { raw['phase'] = { kind: 'landing', world: 0 } }],
    ['more embers than the cap', raw => { raw['ammo'] = [true, true, true, true]; raw['ammoCap'] = 3 }],
    ['a charm with an unknown effect', raw => { raw['charms'] = [{ id: 'x', from: 'skill', effect: 'fly' }] }],
    ['a queued charm with an extra field', raw => { raw['queued'] = [{ id: 'x', from: 'skill', effect: 'drop-short', n: 1 }] }],
    ['a held offer with an unknown effect', raw => { raw['held'] = [{ offer: 'o', world: 0, effect: 'gold' }] }],
    ['a counter missing', raw => { raw['counters'] = { crush: 0, drop: 0, deep: 0, clean: 0 } }],
    ['four storeys of Vault flags', raw => { raw['vaultUsed'] = [false, false, false, false] }],
    ['a room named by a short word', raw => {
      const plan = raw['plan'] as { storeys: { slots: unknown[] }[] }
      plan.storeys[0]!.slots[0] = 'sig-w1-a1'
    }],
    ['a storey of nine slots', raw => {
      const plan = raw['plan'] as { storeys: { slots: unknown[] }[] }
      plan.storeys[0]!.slots.pop()
    }],
  ])('refuses %s', (_, spoil) => {
    const raw = JSON.parse(JSON.stringify(climb())) as Record<string, unknown>
    spoil(raw)
    expect(readTowerRunDoc(raw)).toBeNull()
  })

  it('refuses what is not a record, and the empty slot is not a climb', () => {
    expect(readTowerRunDoc(null)).toBeNull()
    expect(readTowerRunDoc([])).toBeNull()
    expect(readTowerRunDoc(NO_TOWER_RUN)).toBeNull()
  })
})

describe('where the climb goes', () => {
  it('starts at the first room with content, and steps over empty slots', () => {
    const holed = holedPlan()
    expect(towerClimbStart(holed)).toEqual({ kind: 'room', world: 0, slot: 0 })
    expect(firstTowerSlot(holed, 1)).toBeNull()
    expect(nextTowerSlot(holed, 0, 0)).toBe(2)
    expect(nextTowerSlot(holed, 0, 8)).toBeNull()
  })

  it('moves room by room, then to the landing of the next storey with rooms, then to the summit', () => {
    const holed = holedPlan()
    expect(afterTowerRoom(holed, 0, 0)).toEqual({ kind: 'room', world: 0, slot: 2 })
    expect(afterTowerRoom(holed, 0, 8)).toEqual({ kind: 'landing', world: 2 })
    expect(afterTowerRoom(holed, 4, 9)).toEqual({ kind: 'summit' })
  })

  it('a plan with no rooms at all cannot start a climb', () => {
    const empty: TowerPlan = {
      storeys: plan().storeys.map(() => ({ world: '', slots: new Array(10).fill(null), vaultRoom: null, keepsakeRooms: [], shortBy: 10 })),
      shop: [[], [], [], []],
    }
    expect(newTowerRun(1, empty, 'none')).toBeNull()
  })

  it('a fresh climb: three lives, three embers, nothing held, every flag down', () => {
    const run = climb()
    expect(run).toMatchObject({ active: true, seed: 5, network: 'done', phase: { kind: 'room', world: 0, slot: 0 }, lives: 3, score: 0 })
    expect(run.ammo).toEqual([false, false, false])
    expect(run.vaultUsed).toEqual([false, false, false, false, false])
    expect(endTowerRun(run).active).toBe(false)
  })
})

describe('the wallet and the finds', () => {
  it('is whole glints of score, plus glints found, less glints spent', () => {
    expect(towerWallet({ score: GLINT_POINTS * 2 + 1, glintsFound: 3, glintsSpent: 4 })).toBe(1)
    const found = findTowerGlint(climb())
    expect(found.glintsFound).toBe(1)
    expect(found.score).toBe(GLINT_PICKUP_POINTS)
  })

  it('a whole keepsake set gives a life and the set bonus, once', () => {
    const set = ['p1', 'p2', 'p3']
    let run = climb()
    run = findTowerPiece(run, 'p1', set).run
    run = findTowerPiece(run, 'p2', set).run
    const last = findTowerPiece(run, 'p3', set)
    expect(last.whole).toBe(true)
    expect(last.run.lives).toBe(run.lives + SET_LIVES)
    expect(last.run.score).toBe(run.score + SET_BONUS)
    expect(findTowerPiece(last.run, 'p3', set)).toEqual({ run: last.run, whole: false })
  })
})

describe('charms', () => {
  it('a counter that reaches its count queues the charm, once a climb', () => {
    let run = climb()
    run = countTowerSkill(run, 'crush', RULES).run
    run = countTowerSkill(run, 'crush', RULES).run
    const third = countTowerSkill(run, 'crush', RULES)
    expect(third.earned).toEqual([{ id: 'thimble', from: 'skill', effect: 'ember-start' }])
    expect(third.run.queued).toEqual(third.earned)
    expect(third.run.charms).toEqual([])
    expect(countTowerSkill(third.run, 'crush', RULES).earned).toEqual([])
  })

  it('queued charms join the climb at the next room start and are shown once', () => {
    const queued = countTowerSkill(countTowerSkill(climb(), 'clean', RULES).run, 'clean', RULES).run
    const started = startTowerRoom(queued)
    expect(started.shown.map(charm => charm.id)).toEqual(['glove'])
    expect(started.run.charms.map(charm => charm.id)).toEqual(['glove'])
    expect(started.run.queued).toEqual([])
    expect(startTowerRoom(started.run).shown).toEqual([])
    // Held already: never earned a second time.
    expect(countTowerSkill(started.run, 'clean', RULES).earned).toEqual([])
  })
})

describe('a won room', () => {
  it('the wax bonus is a quarter of the candle left, doubled by the kite', () => {
    expect(towerWaxBonus(4003, false)).toBe(Math.floor(4003 / WAX_BONUS_DIVISOR))
    expect(towerWaxBonus(4003, true)).toBe(Math.floor(4003 / WAX_BONUS_DIVISOR) * KITE_WAX_FACTOR)
    expect(towerWaxBonus(-5, true)).toBe(0)
  })

  it('takes the room\'s stats, adds the wax, and counts a clean room and a high candle', () => {
    const won = winTowerRoom(climb(), result({ hurt: false, life: 6000 }), RULES)
    expect(won.wax).toBe(1500)
    expect(won.run).toMatchObject({ score: 2500, lives: 3, wisps: 1, ammo: [false, true], kit: ['tinder'] })
    expect(won.run.counters.clean).toBe(1)
    expect(won.run.counters.wick).toBe(1)
    expect(won.earned.map(charm => charm.id)).toEqual(['wick'])
  })

  it('a hurt room with a low candle counts neither', () => {
    const won = winTowerRoom(climb(), result(), RULES)
    expect(won.run.counters.clean).toBe(0)
    expect(won.run.counters.wick).toBe(0)
  })

  it('the last room of a storey adds the world-clear bonus', () => {
    expect(clearTowerWorld(climb()).score).toBe(WORLD_CLEAR_BONUS)
  })
})

describe('the shop', () => {
  const rich = (): TowerRunDoc => ({ ...climb(), score: GLINT_POINTS * 6, ammo: [false] })

  it('refuses in words when the wallet is short', () => {
    expect(buyTowerOffer(climb(), 1, 0, OFFER('life', 4))).toEqual({ refused: 'That costs 4 glints. You have 0.' })
  })

  it('a life comes at once, and the plinth is then empty', () => {
    const bought = buyTowerOffer(rich(), 1, 0, OFFER('life', 4))
    if (!('run' in bought)) throw new Error('refused')
    expect(bought.run.lives).toBe(4)
    expect(towerWallet(bought.run)).toBe(2)
    expect(buyTowerOffer(bought.run, 1, 0, OFFER('life', 1))).toEqual({ refused: 'That plinth is empty now.' })
  })

  it('embers come at once, up to the cap', () => {
    const bought = buyTowerOffer(rich(), 1, 1, OFFER('embers', 2, 5))
    if (!('run' in bought)) throw new Error('refused')
    expect(bought.run.ammo).toEqual([false, false, false])
  })

  it('every other offer is held for its world; a ward and a wax drop hold in any world until spent', () => {
    let run = rich()
    for (const [plinth, effect] of [[0, 'slow-sand'], [1, 'ward'], [2, 'wax-drop']] as const) {
      const bought = buyTowerOffer(run, 2, plinth, OFFER(effect, 1))
      if (!('run' in bought)) throw new Error('refused')
      run = bought.run
    }
    expect(towerHeldFor(run, 2, 'slow-sand')).toBe(true)
    expect(towerHeldFor(run, 3, 'slow-sand')).toBe(false)
    expect(towerHeldFor(run, 4, 'ward')).toBe(true)
    expect(towerHeldFor(run, 4, 'wax-drop')).toBe(true)
    const spent = spendTowerHeld(run, 'ward')
    expect(towerHeldFor(spent, 4, 'ward')).toBe(false)
    expect(spent.held).toHaveLength(2)
    expect(spendTowerHeld(spent, 'ward')).toBe(spent)
  })
})

describe('the stand-in signatures', () => {
  it('are 64 hex characters', () => expect(hexSig('anything')).toMatch(/^[0-9a-f]{64}$/))
})
