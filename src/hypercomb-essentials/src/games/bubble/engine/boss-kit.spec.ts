// games/bubble/engine/boss-kit.spec.ts
//
// What every world boss is made of: its rage, the bee it goes for, falling
// and walking through the blocks, its rests on the ground and in the air,
// where a minion may appear, and the questions its moves ask about a bee.
// (bossWait and bossShots are pinned in difficulty.spec.ts.)

import { describe, expect, it } from 'vitest'
import type { BossKind } from '../rounds/round-format.js'
import { arenaRound } from './arena.test.js'
import type { ArenaRows } from './arena.test.js'
import { createBoss } from './boss.js'
import {
  airRest, bossRage, clearLineTo, facingToward, fallBoss, groundRest, minionSpotNear, nearestBee, onLevelWith, walkBoss,
} from './boss-kit.js'
import {
  BOSS_BOXES, BOSS_REST_Y, ENEMY_HEIGHT, ENEMY_WIDTH, LEVEL_TOLERANCE, PLAYER_HEIGHT, PLAYER_WIDTH, STEP, TILE,
  WORLD_BOSS_RAGE, WORLD_WIDTH,
} from './constants.js'
import { boxCenterX, boxStandingAt } from './geometry.js'
import { createPlayer, placePlayerAtStart } from './player.js'
import type { BossState, PlayerState, World } from './types.js'
import { createWorld } from './world.js'

const FLOOR = 25

function row(parts: Readonly<Record<number, string>> = {}, fill = '.'): string {
  const cells = Array.from({ length: 30 }, () => fill)
  for (const [at, text] of Object.entries(parts)) [...text].forEach((ch, i) => { cells[Number(at) - 1 + i] = ch })
  return cells.join('')
}

function room(kind: BossKind, rows: ArenaRows, bees: 1 | 2 = 1): { world: World; bees: PlayerState[]; boss: BossState } {
  const players = Array.from({ length: bees }, (_, slot) => createPlayer(slot as 0 | 1))
  const world = createWorld({ index: 0, definition: arenaRound(rows, { kind: 'boss', bossKind: kind }), lap: 1, seed: 2, players })
  for (const bee of players) placePlayerAtStart(world, bee)
  return { world, bees: players, boss: createBoss(world) }
}

function standAt(bee: PlayerState, col: number, onRow: number): void {
  bee.body = boxStandingAt(col * TILE + TILE / 2, onRow * TILE, PLAYER_WIDTH, PLAYER_HEIGHT)
}

/** Stand the boss with its middle over column `col`, its feet on top of row `onRow`. */
function placeBoss(boss: BossState, col: number, onRow: number): void {
  boss.body.x = col * TILE + TILE / 2 - boss.body.w / 2
  boss.body.y = onRow * TILE - boss.body.h
}

describe('bossRage', () => {
  it('is 1 at full health, 1 + WORLD_BOSS_RAGE at none, and halfway at half', () => {
    const { boss } = room('stag-beetle', { 20: row({ 5: '@' }) })
    expect(bossRage(boss)).toBe(1)
    boss.hp = boss.maxHp / 2
    expect(bossRage(boss)).toBeCloseTo(1 + WORLD_BOSS_RAGE / 2, 12)
    boss.hp = 0
    expect(bossRage(boss)).toBe(1 + WORLD_BOSS_RAGE)
  })
})

describe('nearestBee', () => {
  it('is the playing bee nearest a point; a bee not playing is passed over; none gives null', () => {
    const { world, bees } = room('stag-beetle', { 20: row({ 5: '@' }) }, 2)
    standAt(bees[0], 4, FLOOR)
    standAt(bees[1], 20, FLOOR)
    expect(nearestBee(world, 5 * TILE, FLOOR * TILE)?.slot).toBe(0)
    expect(nearestBee(world, 19 * TILE, FLOOR * TILE)?.slot).toBe(1)
    bees[1].phase = 'dying'
    expect(nearestBee(world, 19 * TILE, FLOOR * TILE)?.slot).toBe(0)
    bees[0].phase = 'out'
    expect(nearestBee(world, 19 * TILE, FLOOR * TILE)).toBeNull()
  })
})

describe('fallBoss', () => {
  it('falls onto a ledge, says so once, and stands there', () => {
    const { world, boss } = room('stag-beetle', { 20: row({ 5: '@' }), 18: row({ 2: '==========' }) })
    placeBoss(boss, 5, 10)
    boss.grounded = false
    boss.vy = 0
    let landings = 0
    for (let i = 0; i < 120; i++) if (fallBoss(world, boss, STEP)) landings++
    expect(landings).toBe(1)
    expect(boss.grounded).toBe(true)
    expect(boss.vy).toBe(0)
    expect(boss.body.y + boss.body.h).toBe(18 * TILE)
  })

  it('stops its head under a solid block', () => {
    const { world, boss } = room('stag-beetle', { 20: row({ 5: '@' }), 18: row({ 2: '##########' }) })
    placeBoss(boss, 5, FLOOR)
    boss.grounded = false
    boss.vy = -600
    for (let i = 0; i < 10; i++) fallBoss(world, boss, STEP)
    expect(boss.body.y).toBeGreaterThanOrEqual(19 * TILE)
  })
})

describe('a boss never sinks into a solid block by an edge', () => {
  it('falling past a block\'s corner, the edge the foot inset let over it slides off', () => {
    const { world, boss } = room('stag-beetle', { 20: row({ 5: '@' }), 24: row({ 15: '#' }) })
    boss.body.x = 15 * TILE + 2 - boss.body.w
    boss.body.y = 20 * TILE - boss.body.h
    boss.grounded = false
    boss.vy = 0
    for (let i = 0; i < 90; i++) {
      fallBoss(world, boss, STEP)
      expect(world.terrain.overlapsSolid(boss.body)).toBe(false)
    }
    expect(boss.grounded).toBe(true)
  })

  it('walking with its feet a little below a block\'s top, it stops before the block', () => {
    const { world, boss } = room('stag-beetle', { 20: row({ 5: '@' }), 24: row({ 15: '#' }) })
    boss.body.x = 15 * TILE - 1 - boss.body.w
    boss.body.y = 24 * TILE + 0.5 - boss.body.h
    const x = boss.body.x
    expect(walkBoss(world, boss, 300, STEP)).toBe(true)
    expect(boss.body.x).toBe(x)
    expect(world.terrain.overlapsSolid(boss.body)).toBe(false)
  })
})

describe('walkBoss', () => {
  it('stops at a side wall, kept inside it', () => {
    const { world, boss } = room('stag-beetle', { 20: row({ 5: '@' }) })
    placeBoss(boss, 3, FLOOR)
    expect(walkBoss(world, boss, -1000, STEP)).toBe(true)
    expect(boss.body.x).toBe(TILE)
    placeBoss(boss, 29, FLOOR)
    expect(walkBoss(world, boss, 1000, STEP)).toBe(true)
    expect(boss.body.x + boss.body.w).toBe(WORLD_WIDTH - TILE)
  })

  it('stops at a solid block, and walks freely through open air', () => {
    const { world, boss } = room('stag-beetle', { 20: row({ 5: '@' }), 24: row({ 15: '#' }) })
    placeBoss(boss, 10, FLOOR)
    const x = boss.body.x
    expect(walkBoss(world, boss, 60, STEP)).toBe(false)
    expect(boss.body.x).toBeCloseTo(x + 1, 12)
    for (let i = 0; i < 200 && !walkBoss(world, boss, 60, STEP); i++) { /* walk on */ }
    expect(boss.body.x + boss.body.w).toBe(15 * TILE)
  })
})

describe('what a boss asks about a bee', () => {
  it('onLevelWith: feet within LEVEL_TOLERANCE', () => {
    const { boss, bees } = room('stag-beetle', { 20: row({ 5: '@' }) })
    placeBoss(boss, 5, FLOOR)
    standAt(bees[0], 15, FLOOR)
    expect(onLevelWith(boss, bees[0])).toBe(true)
    bees[0].body.y -= LEVEL_TOLERANCE
    expect(onLevelWith(boss, bees[0])).toBe(true)
    bees[0].body.y -= 1
    expect(onLevelWith(boss, bees[0])).toBe(false)
  })

  it('facingToward: the bee on the side it faces', () => {
    const { boss, bees } = room('stag-beetle', { 20: row({ 5: '@' }) })
    placeBoss(boss, 10, FLOOR)
    standAt(bees[0], 20, FLOOR)
    boss.facing = 1
    expect(facingToward(boss, bees[0])).toBe(true)
    boss.facing = -1
    expect(facingToward(boss, bees[0])).toBe(false)
  })

  it('clearLineTo: no solid block along its foot row, though a ledge or a block above is fine', () => {
    const open = room('stag-beetle', { 20: row({ 5: '@' }), 22: row({ 12: '#' }), 24: row({ 14: '=' }) })
    placeBoss(open.boss, 5, FLOOR)
    standAt(open.bees[0], 20, FLOOR)
    expect(clearLineTo(open.world, open.boss, open.bees[0])).toBe(true)
    const shut = room('stag-beetle', { 20: row({ 5: '@' }), 24: row({ 12: '#' }) })
    placeBoss(shut.boss, 5, FLOOR)
    standAt(shut.bees[0], 20, FLOOR)
    expect(clearLineTo(shut.world, shut.boss, shut.bees[0])).toBe(false)
  })
})

describe('the rests', () => {
  it('groundRest: centred on the @ column, feet on the first block at or below the row under the @', () => {
    const box = BOSS_BOXES['stag-beetle']
    const ledge = room('stag-beetle', { 16: row({ 10: '@' }), 20: row({ 5: '==========' }) })
    expect(groundRest(ledge.world, box)).toEqual({ x: (10 + 1) * TILE - box.w / 2, y: 20 * TILE - box.h })
    const floor = room('stag-beetle', { 16: row({ 20: '@' }), 20: row({ 5: '==========' }) })
    expect(groundRest(floor.world, box)).toEqual({ x: (20 + 1) * TILE - box.w / 2, y: FLOOR * TILE - box.h })
  })

  it('groundRest keeps the boss inside the side walls', () => {
    const box = BOSS_BOXES.bullfrog
    const { world } = room('bullfrog', { 20: row({ 1: '@' }) })
    expect(groundRest(world, box).x).toBe(TILE)
    const right = room('bullfrog', { 20: row({ 30: '@' }) })
    expect(groundRest(right.world, box).x + box.w).toBe(WORLD_WIDTH - TILE)
  })

  it('airRest: centred on the @, clamped inside the walls, the lid and the lowest its bottom may go', () => {
    const box = BOSS_BOXES['storm-cloud']
    const middle = room('storm-cloud', { 8: row({ 15: '@' }) })
    expect(airRest(middle.world, box, FLOOR * TILE)).toEqual({ x: 16 * TILE - box.w / 2, y: 9 * TILE - box.h / 2 })
    const corner = room('storm-cloud', { 0: `#${row({ 1: '@' })}#` })
    expect(airRest(corner.world, box, FLOOR * TILE)).toEqual({ x: TILE, y: 0 })
    const low = room('storm-cloud', { 23: row({ 30: '@' }) })
    expect(airRest(low.world, box, 10 * TILE)).toEqual({ x: WORLD_WIDTH - TILE - box.w, y: 10 * TILE - box.h })
  })

  it('airRest with no @ rests at BOSS_REST_Y in the middle of the room', () => {
    const box = BOSS_BOXES['storm-cloud']
    const { world } = room('storm-cloud', {})
    expect(world.round.boss).toBeNull()
    expect(airRest(world, box, FLOOR * TILE)).toEqual({ x: WORLD_WIDTH / 2 - box.w / 2, y: BOSS_REST_Y - box.h / 2 })
  })
})

describe('minionSpotNear', () => {
  it('is within a search step of the boss\'s middle in open air', () => {
    const { world, boss } = room('stag-beetle', { 20: row({ 15: '@' }) })
    placeBoss(boss, 15, 15)
    const spot = minionSpotNear(world, boss, ENEMY_WIDTH, ENEMY_HEIGHT)
    if (!spot) throw new Error('no spot')
    expect(Math.abs(spot.centerX - boxCenterX(boss.body))).toBeLessThanOrEqual(TILE / 2)
    expect(Math.abs(spot.bottom - ENEMY_HEIGHT / 2 - (boss.body.y + boss.body.h / 2))).toBeLessThanOrEqual(TILE / 2)
  })

  it('finds the nearest spot clear of solid blocks when the boss is over one, and null when none is in reach', () => {
    const solid = '#'.repeat(30)
    const { world, boss } = room('stag-beetle', { 20: row({ 15: '@' }), 13: solid, 14: solid, 15: solid, 16: solid })
    placeBoss(boss, 15, 16)
    const spot = minionSpotNear(world, boss, ENEMY_WIDTH, ENEMY_HEIGHT)
    expect(spot).not.toBeNull()
    if (spot) {
      const box = { x: spot.centerX - ENEMY_WIDTH / 2, y: spot.bottom - ENEMY_HEIGHT, w: ENEMY_WIDTH, h: ENEMY_HEIGHT }
      expect(world.terrain.overlapsSolid(box)).toBe(false)
    }
    const shut = room('stag-beetle', { 20: row({ 15: '@' }), ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [8 + i, solid])) })
    placeBoss(shut.boss, 15, 16)
    expect(minionSpotNear(shut.world, shut.boss, ENEMY_WIDTH, ENEMY_HEIGHT)).toBeNull()
  })
})
