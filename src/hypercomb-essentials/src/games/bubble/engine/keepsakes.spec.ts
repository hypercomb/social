// games/bubble/engine/keepsakes.spec.ts
//
// A world's three keepsakes: which laid rounds may grow one (the layout's
// keepsake slots, never a held one, never a round too small for its trigger,
// never after the first lap), the trigger that sends its growth to wait its
// turn, where it grows, and the set's payout with the maze it owes.

import { describe, expect, it } from 'vitest'
import type { PlannedRound, PlannedWorld } from './campaign-plan.js'
import { arenaLaid, arenaPlan, arenaRound, arenaWorld } from './arena.test.js'
import {
  ITEM_SIZE, KEEPSAKE_DISTANCE, KEEPSAKE_SET_BONUS, KEEPSAKE_TRAPS, KEEPSAKE_VALUE_FIRST, KEEPSAKE_VALUE_STEP, START_LIVES,
} from './constants.js'
import { distance } from './geometry.js'
import { collectItem, growPending, spawnKeepsake } from './items.js'
import { isKeepsakeChanceInPlan, keepsakeChanceFor, keepsakeValue, watchKeepsake } from './keepsakes.js'
import { Random } from './random.js'
import { keepsakeKey } from './scoring.js'
import type { GameEvent, KeepsakeChance, KeepsakeKind, SectionLayout, World } from './types.js'
import { newRun } from './types.js'

const INNER = 30

/** A row of `pests` ants, two columns apart from column 8 of the inner row. */
function pestRow(pests: number): string {
  const cells = Array.from({ length: INNER }, () => '.')
  for (let i = 0; i < pests; i++) cells[8 + i * 2] = 'a'
  return cells.join('')
}

function roundWith(id: string, pests: number): PlannedRound {
  return { sig: id, definition: { ...arenaRound({ 24: pestRow(pests) }), id } }
}

const LAYOUT: SectionLayout = {
  id: 'standard', name: 'Standard', slots: 20, fixed: [], tall: [],
  easy: Array.from({ length: 10 }, (_, i) => i + 1), hard: Array.from({ length: 10 }, (_, i) => i + 11),
  gate: null, challenge: null, wander: null, bonus: null, keepsakes: [3, 8, 13], tasks: [],
}

const SET: readonly [KeepsakeKind, KeepsakeKind, KeepsakeKind] = ['buttercup-locket', 'grass-whistle', 'ladybird-button']

function plannedWorld(id: string, pests = 6, keepsakes: typeof SET | null = SET): PlannedWorld {
  const rounds = Array.from({ length: 4 }, (_, i) => roundWith(`${id}-${i}`, pests))
  return {
    id, name: id, look: 'meadow', layout: LAYOUT, fixed: {}, easy: rounds, hard: rounds, bonus: [], gem: null, boss: null, maze: null,
    keepsakes, keepsakeNames: keepsakes ? ['A', 'B', 'C'] : null, ladder: null, offers: [], tasks: [],
  }
}

describe('keepsakeChanceFor', () => {
  it('gives the layout\'s keepsake slots (3, 8, 13) their keepsake and trigger, and every other slot none', () => {
    const plan = arenaPlan(plannedWorld('meadow'), plannedWorld('orchard'))
    for (const laid of arenaLaid(plan)) {
      const world = plan.worlds[laid.world]
      const chance = keepsakeChanceFor(laid, world, newRun())
      const index = [3, 8, 13].indexOf(laid.slot)
      if (index < 0) {
        expect(chance, `slot ${laid.slot}`).toBeNull()
        continue
      }
      expect(chance, `slot ${laid.slot}`).toMatchObject({
        kind: SET[index], trigger: ['chain-2', 'traps', 'chain-3'][index], traps: 0, trapsNeeded: KEEPSAKE_TRAPS, grown: false,
        set: world.id, index, value: KEEPSAKE_VALUE_FIRST + KEEPSAKE_VALUE_STEP * laid.world,
      })
    }
  })

  it('gives none for a held keepsake, a world with no set, or a lap after the first', () => {
    const plan = arenaPlan(plannedWorld('meadow'), plannedWorld('bare', 6, null))
    const laid = arenaLaid(plan)
    const slot3 = laid.find(round => round.world === 0 && round.slot === 3)!
    const run = newRun()
    run.keepsakes.push(keepsakeKey('meadow', 0))
    expect(keepsakeChanceFor(slot3, plan.worlds[0], run)).toBeNull()
    expect(keepsakeChanceFor(slot3, plan.worlds[0], newRun(), 2)).toBeNull()
    expect(keepsakeChanceFor(slot3, plan.worlds[0], newRun(), 1)).not.toBeNull()
    for (const round of laid.filter(each => each.world === 1)) expect(keepsakeChanceFor(round, plan.worlds[1], newRun())).toBeNull()
  })

  it('caps the traps needed at the round\'s pests, and gives none to a round with fewer pests than its chain', () => {
    const at = (pests: number, slot: number): KeepsakeChance | null => {
      const plan = arenaPlan(plannedWorld('meadow', pests))
      const laid = arenaLaid(plan).find(round => round.slot === slot)!
      return keepsakeChanceFor(laid, plan.worlds[0], newRun())
    }
    expect(at(3, 8)?.trapsNeeded).toBe(3)
    expect(at(1, 8)?.trapsNeeded).toBe(1)
    expect(at(0, 8)).toBeNull()
    expect(at(2, 3)?.trigger).toBe('chain-2')
    expect(at(1, 3)).toBeNull()
    expect(at(3, 13)?.trigger).toBe('chain-3')
    expect(at(2, 13)).toBeNull()
  })

  it('is worth 2 000 in the first world and 1 000 more each world after', () => {
    expect([0, 1, 7].map(keepsakeValue)).toEqual([2000, 3000, 9000])
  })
})

/** A world in play holding the chance of slot `slot` of the meadow. */
function inPlay(slot: number, lap = 1): { world: World; chance: KeepsakeChance } {
  const plan = arenaPlan(plannedWorld('meadow'))
  const laid = arenaLaid(plan).find(round => round.slot === slot)!
  const chance = keepsakeChanceFor(laid, plan.worlds[0], newRun())!
  const { world } = arenaWorld(arenaRound({ 20: '......=====......=====......==' }), 1, 1)
  world.keepsake = chance
  if (lap > 1) Object.assign(world, { lap })
  return { world, chance }
}

const defeat = (chain: number, x = 100, y = 300): GameEvent =>
  ({ type: 'defeat', kind: 'ant', chain, score: 0, player: 0, shielded: false, factor: 1, x, y })
const trap = (): GameEvent => ({ type: 'trap', kind: 'ant', player: 0, x: 100, y: 300 })

describe('watchKeepsake', () => {
  it('sends the growth to wait its turn once, on a chain of two, near the bee that made it', () => {
    const { world, chance } = inPlay(3)
    world.events.push(defeat(1))
    watchKeepsake(world)
    expect(world.growths).toEqual([])
    world.events.push(defeat(2))
    watchKeepsake(world)
    const bee = world.players[0]
    expect(world.growths).toEqual([{ kind: 'keepsake', keepsake: SET[0], x: bee.body.x + bee.body.w / 2, y: bee.body.y + bee.body.h / 2 }])
    expect(chance.grown).toBe(true)
    world.events.push(defeat(2))
    watchKeepsake(world)
    expect(world.growths).toHaveLength(1)
  })

  it('waits for a chain of exactly three in a chain-3 round', () => {
    const { world } = inPlay(13)
    world.events.push(defeat(2))
    watchKeepsake(world)
    expect(world.growths).toEqual([])
    world.events.push(defeat(3))
    watchKeepsake(world)
    expect(world.growths.map(growth => growth.kind)).toEqual(['keepsake'])
  })

  it('counts traps one by one up to what it needs', () => {
    const { world, chance } = inPlay(8)
    for (let i = 1; i < KEEPSAKE_TRAPS; i++) {
      world.events.length = 0
      world.events.push(trap())
      watchKeepsake(world)
    }
    expect([chance.traps, world.growths.length]).toEqual([KEEPSAKE_TRAPS - 1, 0])
    world.events.length = 0
    world.events.push(trap())
    watchKeepsake(world)
    expect(world.growths).toHaveLength(1)
  })

  it('grows nothing on a lap after the first', () => {
    const { world } = inPlay(3, 2)
    world.events.push(defeat(2))
    watchKeepsake(world)
    expect(world.growths).toEqual([])
  })

  it('grows on the free spot whose distance from the bee is nearest KEEPSAKE_DISTANCE, inside the view, drawing nothing', () => {
    const { world } = inPlay(3)
    world.events.push(defeat(2))
    watchKeepsake(world)
    world.events.length = 0
    growPending(world)
    const growth = { x: world.players[0].body.x + world.players[0].body.w / 2, y: world.players[0].body.y + world.players[0].body.h / 2 }
    const item = world.items[0]
    expect(item).toMatchObject({ kind: 'keepsake', keepsake: SET[0], row: keepsakeKey('meadow', 0), value: KEEPSAKE_VALUE_FIRST, life: Infinity })
    const spots = world.terrain.restingSpots()
    const miss = (spot: { x: number; y: number }): number => Math.abs(distance(spot.x, spot.y, growth.x, growth.y) - KEEPSAKE_DISTANCE)
    const best = Math.min(...spots.map(miss))
    const spot = { x: item.body.x + ITEM_SIZE / 2, y: item.body.y + ITEM_SIZE }
    expect(miss(spot)).toBe(best)
    expect(spots.find(each => miss(each) === best)).toEqual(spot)
    expect(world.events).toEqual([{ type: 'keepsake-grow', keepsake: SET[0], x: spot.x, y: spot.y - ITEM_SIZE / 2 }])
    expect(world.random.next()).toBe(new Random(1).next())
  })
})

describe('a world\'s set', () => {
  /** Take the meadow's keepsake `index` in a world of its own, sharing `run`. */
  function take(index: number, world: World): GameEvent[] {
    const chance = { kind: SET[index], trigger: 'chain-2' as const, traps: 0, trapsNeeded: 1, grown: true, set: 'meadow', index, value: 2000 }
    expect(isKeepsakeChanceInPlan(chance)).toBe(true)
    world.keepsake = chance as KeepsakeChance
    world.events.length = 0
    const item = spawnKeepsake(world, SET[index], 200, 300)!
    world.events.length = 0
    collectItem(world, world.players[0], item)
    return world.events
  }

  it('is held keepsake by keepsake, and the third pays every bee an extra bee and the bonus, owing the maze', () => {
    const run = newRun()
    const { world, players } = arenaWorld(arenaRound(), 2, 1, 'normal', run)
    expect(take(0, world).map(event => event.type)).toEqual(['keepsake'])
    expect(take(1, world).map(event => event.type)).toEqual(['keepsake'])
    expect(run.keepsakes).toEqual(['meadow#0', 'meadow#1'])
    const scores = players.map(player => player.score)
    const events = take(2, world)
    expect(events.filter(event => event.type === 'keepsake-set')).toEqual([
      { type: 'keepsake-set', world: 'meadow', x: players[0].body.x + players[0].body.w / 2, y: players[0].body.y + players[0].body.h / 2 },
    ])
    // The set's extra bee, and the bonus reaching the first extra bee's score.
    expect(players.map(player => player.lives)).toEqual([START_LIVES + 2, START_LIVES + 2])
    expect(events.filter(event => event.type === 'extra-life')).toHaveLength(4)
    expect(players[1].score - scores[1]).toBe(KEEPSAKE_SET_BONUS)
    expect(players[0].score - scores[0]).toBe(KEEPSAKE_SET_BONUS + 2000)
    expect(run.mazeOwed).toBe('meadow')
  })

  it('owes no maze the bees have been in, and never pays twice', () => {
    const run = newRun()
    run.mazesEntered.push('meadow')
    const { world, players } = arenaWorld(arenaRound(), 1, 1, 'normal', run)
    for (const index of [0, 1, 2]) take(index, world)
    expect(run.mazeOwed).toBeNull()
    const lives = players[0].lives
    const events = take(2, world)
    expect(events.map(event => event.type)).toEqual(['keepsake'])
    expect(players[0].lives).toBe(lives)
    expect(run.keepsakes).toEqual(['meadow#0', 'meadow#1', 'meadow#2'])
  })

  it('a keepsake never fades, and one not in the plan is only scored', () => {
    const { world, players } = arenaWorld(arenaRound(), 1, 1)
    const item = spawnKeepsake(world, 'hive-bell', 200, 300)!
    expect([item.life, item.value, item.row]).toEqual([Infinity, KEEPSAKE_VALUE_FIRST, null])
    collectItem(world, players[0], item)
    expect(players[0].score).toBe(KEEPSAKE_VALUE_FIRST)
    expect(world.run.keepsakes).toEqual([])
  })
})
