// games/bubble/packs/pack-checks.spec.ts
//
// The pack specs' own checks, proved: the float home passes the fixture
// world and a round whose pests reach the gathering point in their nap, and
// fails one whose pests wake first or float to two points; a reused wave 1
// map is listed and never failed; each pool block keeps the world's pool
// faults and a map repeated from a fixed slot; the boss-room soaks, the
// hitter and the maze bots pass a fixture and fail a broken one; and a part
// not drawn yet is skipped by that word.

import { describe, expect, it } from 'vitest'
import { HOLD_MIDDLE, HOLD_REACH, LETTER_CHAIN, STEP } from '../engine/constants.js'
import { arenaRound } from '../engine/arena.test.js'
import { trapHoldAt } from '../engine/campaign-plan.js'
import type { ProjectileState } from '../engine/types.js'
import { escapeTimeOf } from '../engine/world.js'
import { CAMPAIGN } from '../rounds/campaign.js'
import { BOSS_KINDS, ROUND_ROWS, WORLD_IDS, validateRound } from '../rounds/round-format.js'
import { STANDARD_SECTION } from '../parts/built-in.js'
import {
  NOT_DRAWN, bossHitter, bossSoak, floatHome, floatHomeFaults, floatsHome, mazeHardFaults, mazeRouteFaults, mazeWalkerFaults, tierFaults,
} from '../parts/pack-checks.test.js'
import { FIXTURE_FIXED, FIXTURE_MAZE, FIXTURE_PACK, bossRoomFixture, putCell } from '../parts/parts-fixture.test.js'

/** Ledges every four rows up to the gathering point, open in the middle so
 *  a bubble rises straight home. */
const LEDGE = `${'='.repeat(10)}${'.'.repeat(10)}${'='.repeat(10)}`
const LEDGES = { 9: LEDGE, 13: LEDGE, 17: LEDGE, 21: LEDGE }
/** Three ants on the floor: their bubbles rise home well inside their nap. */
const ANTS = arenaRound({ ...LEDGES, 24: `${'.'.repeat(10)}a..a..a${'.'.repeat(13)}` }, { id: 'meadow-ants', gather: { col: 14, row: 5 } })
/** A two-screen meadow round: two ants on each screen, each pair floating to
 *  its own screen's point, so no three share one. */
const SPLIT_ROWS: Record<number, string> = {}
for (let row = 2 * ROUND_ROWS - 5; row > 2; row -= 4) SPLIT_ROWS[row] = LEDGE
SPLIT_ROWS[2 * ROUND_ROWS - 2] = `${'.'.repeat(11)}a..a${'.'.repeat(15)}`
SPLIT_ROWS[22] = `..a..a${'.'.repeat(24)}`
const SPLIT = arenaRound(SPLIT_ROWS, {
  id: 'meadow-split', hurry: 90, gather: { col: 14, row: 5 }, gathers: [{ col: 14, row: 5 }, { col: 14, row: ROUND_ROWS + 6 }],
}, 2 * ROUND_ROWS)
/** Three giant hornets: their nap is too short at the middle hold to float home. */
const HORNETS = arenaRound({ ...LEDGES, 15: `${'.'.repeat(6)}g${'.'.repeat(8)}g${'.'.repeat(8)}g${'.'.repeat(5)}` }, { id: 'meadow-hornets', gather: { col: 14, row: 5 } })

describe('the float home', () => {
  it('the fixtures read clean', () => {
    expect(validateRound(ANTS)).toEqual([])
    expect(validateRound(HORNETS)).toEqual([])
    expect(validateRound(SPLIT)).toEqual([])
  })

  it('passes the fixture world, slot by slot and tier by tier, at the holds of the standard section', () => {
    const hold = (slot: number): number => trapHoldAt(WORLD_IDS.indexOf('orchard'), slot, STANDARD_SECTION)
    expect(hold(1)).toBeGreaterThanOrEqual(HOLD_MIDDLE)
    const faults = [
      ...Object.entries(FIXTURE_FIXED.fixed).flatMap(([slot, round]) => floatHomeFaults([round], hold(Number(slot))).faults),
      ...floatHomeFaults(FIXTURE_PACK.easy, hold(STANDARD_SECTION.easy[0])).faults,
      ...floatHomeFaults(FIXTURE_PACK.hard, hold(STANDARD_SECTION.hard[0])).faults,
    ]
    expect(faults).toEqual([])
  })

  it('fails a meadow round whose pests float to two different points, naming the round, the points and the seconds', () => {
    const float = floatHome(SPLIT, HOLD_MIDDLE)
    expect(float.points).toEqual(['14,5', '14,5', `14,${ROUND_ROWS + 6}`, `14,${ROUND_ROWS + 6}`])
    expect(float.shared).toBe(2)
    const { faults } = floatHomeFaults([SPLIT], HOLD_MIDDLE)
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatch(new RegExp(`^meadow-split: 2 pests float home together at hold 2; it needs 3 \\(points 14,5 / 14,5 / 14,${ROUND_ROWS + 6} / 14,${ROUND_ROWS + 6}; seconds [\\d.]+(, [\\d.]+){3}\\)$`))
  })

  it('passes a round whose pests float to one point inside hold × escape time − reach', () => {
    const float = floatHome(ANTS, HOLD_MIDDLE)
    expect(float.pests).toBe(3)
    for (const seconds of float.seconds) expect(seconds).toBeLessThanOrEqual(HOLD_MIDDLE * escapeTimeOf('ant') - HOLD_REACH)
    expect(float.shared).toBe(Math.min(LETTER_CHAIN, 3))
    expect(floatsHome(float)).toBe(true)
    expect(floatHomeFaults([ANTS], HOLD_MIDDLE)).toEqual({ faults: [], exempt: [] })
  })

  it('fails a new round whose pests wake before they float home, naming it and its seconds', () => {
    const float = floatHome(HORNETS, HOLD_MIDDLE)
    expect(floatsHome(float)).toBe(false)
    const { faults } = floatHomeFaults([HORNETS], HOLD_MIDDLE)
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatch(/^meadow-hornets: \d pests float home together at hold 2; it needs 3 \(points 14,5 \/ 14,5 \/ 14,5; seconds /)
  })

  it('asks nothing below the middle hold', () => {
    expect(floatHomeFaults([HORNETS], HOLD_MIDDLE - 1)).toEqual({ faults: [], exempt: [] })
  })

  it('lists a reused wave 1 map that fails, never failing it', () => {
    const reused = CAMPAIGN.filter(round => round.kind === 'normal' && round.map.length === 26)
    const { faults, exempt } = floatHomeFaults(reused, HOLD_MIDDLE)
    expect(faults).toEqual([])
    for (const float of exempt) expect(reused.some(round => round.id === float.id)).toBe(true)
  })

  it('names a part not drawn yet', () => {
    expect(NOT_DRAWN).toBe('not drawn yet')
  })
})

describe('the pool blocks', () => {
  it('pass the fixture world', () => {
    expect(tierFaults('orchard', FIXTURE_PACK, 'easy')).toEqual([])
    expect(tierFaults('orchard', FIXTURE_PACK, 'hard')).toEqual([])
  })

  it('keep the pad share, a fault of the world\'s pools as a whole, in both tiers', () => {
    const pad = (round: typeof FIXTURE_PACK.easy[number]): typeof round => putCell(round, 24, ROUND_ROWS - 2, '^')
    const padded = { ...FIXTURE_PACK, easy: FIXTURE_PACK.easy.map(pad), hard: [...FIXTURE_PACK.hard.slice(0, 2).map(pad), ...FIXTURE_PACK.hard.slice(2)] }
    const share = 'orchard: 16 pool rounds carry a trampoline; at most one in 2 may'
    expect(tierFaults('orchard', padded, 'easy')).toEqual([share])
    expect(tierFaults('orchard', padded, 'hard')).toEqual([share])
  })

  it('keep a pool\'s size in its own tier only', () => {
    const short = { ...FIXTURE_PACK, easy: FIXTURE_PACK.easy.slice(1) }
    expect(tierFaults('orchard', short, 'easy')).toEqual(['orchard: the easy pool holds 14 rounds; it has 13'])
    expect(tierFaults('orchard', short, 'hard')).toEqual([])
  })

  it('name a pool round that repeats a fixed slot\'s map', () => {
    const copied = { ...FIXTURE_PACK, easy: [{ ...FIXTURE_PACK.easy[0], map: FIXTURE_FIXED.fixed[1].map }, ...FIXTURE_PACK.easy.slice(1)] }
    expect(tierFaults('orchard', copied, 'easy')).toEqual(['orchard-easy-0: its map is orchard-1\'s'])
    expect(tierFaults('orchard', copied, 'hard')).toEqual([])
  })
})

describe('the boss rooms in play', () => {
  const rooms = BOSS_KINDS.map((kind, index) => bossRoomFixture(WORLD_IDS[index], kind))

  it('two wandering bees for 40 s on 2 seeds × laps 1 and 3 keep every boss finite and inside the walls', () => {
    for (const room of rooms) for (const seed of [1, 2]) for (const lap of [1, 3]) expect(bossSoak(room, { lap, seed }), room.room.bossKind).toEqual([])
  }, 60_000)

  it('a scripted hitter beats every boss as closer and as wanderer, paid and prized by kind', () => {
    for (const room of rooms) expect(bossHitter(room), room.room.bossKind).toEqual([])
  }, 60_000)

  it('names a boss the hitter never beats', () => {
    const tough = { ...rooms[1], health: 100_000 }
    expect(bossHitter(tough)).toEqual(['meadow-boss as the closer: the hitter never beats it', 'meadow-boss as a wanderer: the hitter never beats it'].map(fault => fault.replace('meadow', WORLD_IDS[1])))
  }, 60_000)

  it('names a defeat that pays or leaves the wrong thing', () => {
    // The wax moth beaten as the closer but paid and prized as a wanderer.
    const halved = bossHitter(rooms[0], (_, boss) => { if (boss.phase === 'dying') boss.wandering = true })
    expect(halved).toEqual([
      'meadow-boss as the closer: the defeat pays 25000 and 25000; it pays 50000 each',
      'meadow-boss as the closer: the defeat leaves golden-comb; it leaves one crown-cake',
    ])
  }, 60_000)

  it('at Hard and at Extreme: the soak on lap 3 passes every boss', () => {
    for (const room of rooms) {
      expect(bossSoak(room, { lap: 3, seed: 1, difficulty: 'hard' }), room.room.bossKind).toEqual([])
      expect(bossSoak(room, { lap: 3, seed: 1, difficulty: 'extreme' }), room.room.bossKind).toEqual([])
    }
  }, 60_000)

  it('at Extreme: fails a boss forced outside the walls, naming the room, the level, the lap and the seed', () => {
    const faults = bossSoak(rooms[1], { lap: 3, seed: 1, difficulty: 'extreme', tamper: (_, boss) => { if (boss.phase === 'active') boss.body.x = -40 } })
    expect(faults).toHaveLength(1)
    expect(faults[0]).toMatch(/^orchard-boss at extreme, lap 3, seed 1: it is outside the walls \(x -40\.0\) at [\d.]+ s$/)
  })

  it('at Hard: fails an enemy stinger that outlives the boss', () => {
    const stinger = (id: number): ProjectileState => ({
      id, kind: 'stinger', body: { x: 200, y: 100, w: 6, h: 6 }, vx: 0, vy: 0, age: 0, life: 99, owner: -1, chainId: 0, spent: false, aim: null,
    } as unknown as ProjectileState)
    const faults = bossSoak(rooms[7], {
      lap: 3, seed: 1, difficulty: 'hard',
      tamper: (world, boss) => { if (boss.defeated && !world.projectiles.length) world.projectiles.push(stinger(9999)) },
    })
    expect(faults).toEqual(['royal-chamber-boss at hard, lap 3, seed 1: 1 enemy stingers or webs outlive the boss'])
  })
})

describe('the mazes in play', () => {
  it('the route bot finds the fixture maze\'s treasure on laps 1 and 3, and at Hard inside that world\'s clock', () => {
    expect(mazeRouteFaults(FIXTURE_MAZE)).toEqual([])
    expect(mazeHardFaults(FIXTURE_MAZE)).toEqual([])
  })

  it('fails a clock the route takes over half of, and a Hard clock the route cannot beat', () => {
    expect(mazeRouteFaults({ ...FIXTURE_MAZE, maze: { ...FIXTURE_MAZE.maze, clock: 10 } })).toEqual([
      'meadow-maze on lap 1: the route bot takes 7.22 s, over 0.5 of the clock', 'meadow-maze on lap 3: the route bot takes 7.22 s, over 0.5 of the clock',
    ])
    expect(mazeHardFaults({ ...FIXTURE_MAZE, maze: { ...FIXTURE_MAZE.maze, clock: 8 } })).toEqual(['meadow-maze at hard: the route bot never finds the treasure inside 6.4 s'])
  })

  it('a random walker on 2 seeds never leaves the map or changes a life; forced out, or a life taken, it fails', () => {
    expect([1, 2].flatMap(seed => mazeWalkerFaults(FIXTURE_MAZE, seed))).toEqual([])
    expect(mazeWalkerFaults(FIXTURE_MAZE, 1, (_, maze) => { maze.walkers[0].toCol = -3 })).toEqual(['meadow-maze, seed 1: the walker left the map at -3,8 on frame 0'])
    expect(mazeWalkerFaults(FIXTURE_MAZE, 1, (world, maze) => { if (maze.time > 10 * STEP) world.players[0].lives -= 1 })[0]).toMatch(/^meadow-maze, seed 1: a life changed on frame \d+$/)
  })
})
