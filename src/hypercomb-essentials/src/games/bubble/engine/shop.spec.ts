// games/bubble/engine/shop.spec.ts
//
// The honey shop: each bee's cursor on the edges of its keys, buying from
// the one jar and every refusal, ready and the clock closing it, a tap, and
// what each bought item does.

import { describe, expect, it } from 'vitest'
import { arenaRound, arenaWorld, held } from './arena.test.js'
import type { CampaignPlan, PlannedWorld } from './campaign-plan.js'
import { INTRO_TIME, MAX_LIVES, SHOP_TIME, STEP, TRANSITION_TIME, WAX_SHIELD_TIME, WING_TIME } from './constants.js'
import { BubbleGame } from './game.js'
import type { ShopNext } from './shop.js'
import { openShop, shopBuy, shopReadout, stepShop } from './shop.js'
import type { GameEvent, ItemEffect, PlannedOffer, PlayerInput, SectionLayout, World } from './types.js'
import { IDLE_INPUT, newRun } from './types.js'

const offer = (id: string, effect: ItemEffect, price: number): PlannedOffer => ({
  item: { id, name: id, does: id, effect, look: effect, weight: 0 }, price,
})
const OFFERS: readonly PlannedOffer[] = [
  offer('nectar', 'nectar', 4), offer('wax-shield', 'wax-shield', 3), offer('extra-bee', 'extra-bee', 15),
  offer('keepsake-hint', 'keepsake-hint', 2),
]
const NEXT: ShopNext = { world: 'orchard-row', showable: true }

function shopWorld(honey = 50, bees: 1 | 2 = 2): World {
  return arenaWorld(arenaRound(), bees, 1, 'normal', newRun(honey)).world
}

function events(world: World): GameEvent[] {
  const taken = [...world.events]
  world.events.length = 0
  return taken
}

describe('the cursors', () => {
  it('move one offer on each fresh left or right, per bee, from the first offer to Leave and no farther', () => {
    const world = shopWorld()
    const shop = openShop(OFFERS, world.players, [])
    const step = (yellow: PlayerInput, blue: PlayerInput = IDLE_INPUT): void => { stepShop(world, shop, [yellow, blue], STEP) }
    step(held({ right: true }))
    step(held({ right: true }))
    expect(shop.cursor).toEqual([1, 0])
    step(IDLE_INPUT, held({ left: true }))
    expect(shop.cursor).toEqual([1, 0])
    for (let i = 0; i < OFFERS.length + 2; i++) {
      step(held({ right: true }))
      step(IDLE_INPUT)
    }
    expect(shop.cursor).toEqual([OFFERS.length, 0])
  })

  it('a key held as the shop opens is not a press', () => {
    const world = shopWorld()
    const shop = openShop(OFFERS, world.players, [held({ right: true, jump: true }), IDLE_INPUT])
    stepShop(world, shop, [held({ right: true, jump: true }), IDLE_INPUT], STEP)
    expect([shop.cursor, shop.ready]).toEqual([[0, 0], [false, false]])
    stepShop(world, shop, [IDLE_INPUT, IDLE_INPUT], STEP)
    stepShop(world, shop, [held({ right: true }), IDLE_INPUT], STEP)
    expect(shop.cursor).toEqual([1, 0])
  })
})

describe('ready and closing', () => {
  it('a fresh jump, or a blow on Leave, makes a bee ready; the shop closes when both are', () => {
    const world = shopWorld()
    const shop = openShop(OFFERS, world.players, [])
    expect(stepShop(world, shop, [held({ jump: true }), IDLE_INPUT], STEP)).toBe(false)
    shop.cursor[1] = OFFERS.length
    expect(stepShop(world, shop, [IDLE_INPUT, held({ blow: true })], STEP)).toBe(true)
    expect(shop.ready).toEqual([true, true])
  })

  it('a bee not in the game, or out since it opened, is ready, and the shop closes when its time is up', () => {
    const pair = shopWorld(50, 2)
    const both = openShop(OFFERS, pair.players, [])
    pair.players[1].phase = 'out'
    stepShop(pair, both, [], STEP)
    expect(both.ready).toEqual([false, true])
    const world = shopWorld(50, 1)
    const shop = openShop(OFFERS, world.players, [])
    expect(shop.ready).toEqual([false, true])
    let closed = false
    let steps = 0
    while (!closed) {
      closed = stepShop(world, shop, [], STEP)
      steps++
    }
    expect(Math.abs(steps - SHOP_TIME / STEP)).toBeLessThanOrEqual(1)
    expect(shopReadout(shop, world.run, world.players).timeLeft).toBeLessThan(STEP)
  })
})

describe('buying', () => {
  it('buys one full Wings tank and keeps its fuel when the shop closes', () => {
    const world = shopWorld(10, 1)
    const bee = world.players[0]
    const shop = openShop([offer('wings', 'wings', 7)], world.players, [])
    shopBuy(world, shop, bee)
    expect([world.run.honey, bee.powers.wings, bee.wing, bee.wingCapacity]).toEqual([3, true, 1, WING_TIME])
    expect(bee.perkSources.wings).toEqual({ how: 'shop', row: 'wings' })
    stepShop(world, shop, [held({ jump: true })], STEP)
    expect(bee.wing).toBe(1)
  })

  it('a blow buys the offer under the cursor: the jar pays, the perk is the bee\'s, and it is heard', () => {
    const world = shopWorld(10)
    const shop = openShop(OFFERS, world.players, [])
    stepShop(world, shop, [held({ blow: true }), IDLE_INPUT], STEP)
    const bee = world.players[0]
    expect([world.run.honey, world.run.honeySpent, bee.powers.nectar, bee.perkSources.nectar]).toEqual([6, 4, true, { how: 'shop', row: 'nectar' }])
    expect(shop.bought).toEqual([['nectar'], []])
    expect(events(world)).toEqual([{ type: 'buy', player: 0, item: 'nectar', effect: 'nectar', price: 4, jar: 6 }])
  })

  it('refuses what was bought this visit, a perk held or switched off, a full hive and a dear offer, changing nothing', () => {
    const world = shopWorld(20)
    const [yellow, blue] = world.players
    const shop = openShop(OFFERS, world.players, [])
    const refused = (slot: 0 | 1, index: number): GameEvent[] => {
      shop.cursor[slot] = index
      const before = world.run.honey
      shopBuy(world, shop, world.players[slot])
      expect(world.run.honey).toBe(before)
      return events(world)
    }
    shopBuy(world, shop, yellow)
    events(world)
    expect(refused(0, 0)).toEqual([{ type: 'buy-refused', player: 0, item: 'nectar' }])
    blue.powers.nectar = true
    expect(refused(1, 0)).toEqual([{ type: 'buy-refused', player: 1, item: 'nectar' }])
    blue.powers.nectar = false
    blue.settings.switches.nectar = false
    expect(refused(1, 0)).toHaveLength(1)
    blue.settings.switches.nectar = true
    blue.lives = MAX_LIVES
    expect(refused(1, 2)).toHaveLength(1)
    blue.lives = 1
    world.run.honey = 1
    expect(refused(1, 1)).toHaveLength(1)
    expect(shopReadout(shop, world.run, world.players).offers.map(view => view.state)).toEqual([
      ['bought', 'dear'], ['dear', 'dear'], ['dear', 'dear'], ['held', 'held'],
    ])
  })

  it('names each refusal by bee in the readout', () => {
    const world = shopWorld(20)
    const [yellow, blue] = world.players
    const shop = openShop(OFFERS, world.players, [], NEXT)
    yellow.powers.nectar = true
    blue.settings.switches.nectar = false
    yellow.shieldNext = { how: 'shop', row: 'wax-shield' }
    blue.lives = MAX_LIVES
    world.run.honey = 3
    expect(shopReadout(shop, world.run, world.players).offers.map(view => view.state)).toEqual([
      ['held', 'off'], ['held', 'open'], ['dear', 'full'], ['open', 'open'],
    ])
  })

  it('a keepsake map is held once either bee bought it this visit, or when the next world has nothing to show', () => {
    const world = shopWorld(20)
    const shop = openShop(OFFERS, world.players, [], NEXT)
    shop.cursor[0] = 3
    shopBuy(world, shop, world.players[0])
    expect(world.run.hint).toBe('orchard-row')
    expect(shopReadout(shop, world.run, world.players).offers[3].state).toEqual(['bought', 'held'])
    const bare = openShop(OFFERS, world.players, [], { world: 'orchard-row', showable: false })
    expect(shopReadout(bare, world.run, world.players).offers[3].state).toEqual(['held', 'held'])
    expect(shopReadout(openShop(OFFERS, world.players, []), world.run, world.players).offers[3].state).toEqual(['held', 'held'])
  })

  it('an extra bee is one more life now; a wax shield waits for the next round', () => {
    const world = shopWorld(40)
    const bee = world.players[0]
    const shop = openShop(OFFERS, world.players, [])
    const lives = bee.lives
    shop.cursor[0] = 2
    shopBuy(world, shop, bee)
    expect(bee.lives).toBe(lives + 1)
    shop.cursor[0] = 1
    shopBuy(world, shop, bee)
    expect([bee.shieldNext, bee.shield]).toEqual([{ how: 'shop', row: 'wax-shield' }, 0])
    expect(world.run.honey).toBe(40 - 15 - 3)
  })
})

describe('the shop in a game', () => {
  const LAYOUT: SectionLayout = {
    id: 'little', name: 'Little', slots: 2, fixed: [1, 2], tall: [], easy: [], hard: [],
    gate: null, challenge: null, wander: null, bonus: null, keepsakes: null, tasks: [],
  }
  const world = (index: number): PlannedWorld => ({
    id: `w${index}`, name: `World ${index}`, look: 'meadow', layout: LAYOUT,
    fixed: {
      1: { sig: `w${index}-1`, definition: arenaRound({}, { id: `w${index}-1` }) },
      2: { sig: `w${index}-2`, definition: arenaRound({}, { id: `w${index}-2` }) },
    },
    easy: [], hard: [], bonus: [], gem: null, boss: null, maze: null, keepsakes: null, keepsakeNames: null, ladder: null,
    offers: OFFERS, tasks: [],
  })
  const PLAN: CampaignPlan = { worlds: [world(0), world(1)], roaming: [], items: [] }

  function atTheShop(honey: number): BubbleGame {
    const game = new BubbleGame({ rounds: [arenaRound({}, { id: 'flat' })] })
    game.start(1, 1, { seed: 1, plan: PLAN, honey })
    for (let i = 0; game.state !== 'shop' && i < 60 * 30; i++) {
      if (game.state === 'playing') game.world.enemies = []
      game.step([])
    }
    expect([game.state, game.detour]).toEqual(['shop', 'shop'])
    return game
  }

  it('a tap moves a cursor, and a second tap there buys; a tap on Leave makes the bee ready', () => {
    const game = atTheShop(10)
    const at = (id: string): number => game.shop!.offers.findIndex(offered => offered.item.id === id)
    // Dealt by price: the map, the shield, the nectar, the extra bee.
    expect(game.shop!.offers.map(offered => offered.item.id)).toEqual(['keepsake-hint', 'wax-shield', 'nectar', 'extra-bee'])
    game.shopPick(0, at('nectar'))
    expect([game.honey, game.shop!.cursor[0]]).toEqual([10, at('nectar')])
    game.shopPick(0, at('nectar'))
    expect([game.honey, game.players[0].powers.nectar]).toEqual([6, true])
    game.shopPick(0, OFFERS.length)
    game.shopPick(0, OFFERS.length)
    expect(game.shop!.ready).toEqual([true, true])
    game.step([])
    expect(game.state).toBe('transition')
    expect(game.shop).toBeNull()
  })

  it('a wax shield bought goes up as the next world\'s first round begins', () => {
    const game = atTheShop(10)
    const shield = game.shop!.offers.findIndex(offered => offered.item.id === 'wax-shield')
    game.shopPick(0, shield)
    game.shopPick(0, shield)
    expect(game.players[0].shieldNext).toEqual({ how: 'shop', row: 'wax-shield' })
    game.shopReady(0)
    for (let i = 0; i < Math.ceil((TRANSITION_TIME + INTRO_TIME) / STEP) && game.state !== 'intro'; i++) game.step([])
    expect(game.world.definition.id).toBe('w1-1')
    expect([game.players[0].shield, game.players[0].shieldFrom, game.players[0].shieldNext]).toEqual([
      WAX_SHIELD_TIME, { how: 'shop', row: 'wax-shield' }, null,
    ])
  })
})
