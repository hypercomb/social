// games/bubble/engine/compass.spec.ts
//
// The waggle compass: a stinger bubble a holder pops fires a guided stinger
// at the nearest reachable pest ahead, behind, up and down, one a direction;
// with none in reach it fires the plain shot. The aim is a ghost of the very
// stinger, so a wall between hides the pest, and the aim and the hit are one.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition } from '../rounds/round-format.js'
import { ROUND_ROWS } from '../rounds/round-format.js'
import { arenaRound, arenaWorld } from './arena.test.js'
import { createBoss } from './boss.js'
import { blowBubble, popBubble, spawnLetterBubble, spawnRisingBubble } from './bubbles.js'
import { aimStingers, fireVolley, tendCompass } from './compass.js'
import {
  BEE_STINGER_SIZE, BEE_STINGER_SPEED, COMPASS_DELAY, COMPASS_TRACE_TIME, COMPASS_TURN_MOST, LETTER_CHAIN, MAX_SPECIAL_BUBBLES,
  POWER_UP_SCORE, STEP, TILE, WORLD_WIDTH,
} from './constants.js'
import { createEnemy, trapEnemy } from './enemies.js'
import { BubbleGame } from './game.js'
import { boxCenterX, boxCenterY, boxesOverlap } from './geometry.js'
import { resolveInteractions } from './interactions.js'
import { collectItem, spawnPowerUp } from './items.js'
import { fireBeeStinger, fireStingerToward, updateProjectiles } from './projectiles.js'
import { Random } from './random.js'
import type { BubbleState, Difficulty, EnemyState, GameEvent, PlannedItem, PlayerState, World } from './types.js'
import { createWorld, specialEvery } from './world.js'

/** An arena (an optional map and height), its bee stood at column `col` facing right, holding a compass. */
function compassWorld(
  rows: Record<number, string> = {}, extra: Partial<RoundDefinition> = {}, height = ROUND_ROWS, col = 15,
  difficulty: Difficulty = 'normal', playerCount: 1 | 2 = 1,
): { world: World; bee: PlayerState; players: PlayerState[] } {
  const { world, players } = arenaWorld(arenaRound(rows, extra, height), playerCount, 1, difficulty)
  const bee = players[0]
  bee.facing = 1
  bee.body.x = col * TILE
  bee.compass = 'compass'
  world.playTime = 1
  return { world, bee, players }
}

/** A still pest whose middle is `cols` columns and `rows` rows from the bee's middle. */
function pestFrom(world: World, bee: PlayerState, cols: number, rows: number): EnemyState {
  const pest = createEnemy(world, 'ant', 0, 0, 1, { entering: false })
  pest.body.x = boxCenterX(bee.body) + cols * TILE - pest.body.w / 2
  pest.body.y = boxCenterY(bee.body) + rows * TILE - pest.body.h / 2
  return pest
}

/** A pest asleep in a bubble whose middle is `cols` columns and `rows` rows from the bee's middle. */
function sleeperFrom(world: World, bee: PlayerState, cols: number, rows: number): { pest: EnemyState; bubble: BubbleState } {
  const pest = pestFrom(world, bee, cols, rows)
  const bubble = blowBubble(world, bee, false)
  trapEnemy(world, pest, bubble)
  bubble.x = boxCenterX(bee.body) + cols * TILE
  bubble.y = boxCenterY(bee.body) + rows * TILE
  pest.body.x = bubble.x - pest.body.w / 2
  pest.body.y = bubble.y - pest.body.h / 2
  return { pest, bubble }
}

/** A loose bubble with this cargo at `cols`, `rows` from the bee's middle. */
function bubbleFrom(world: World, bee: PlayerState, cols: number, rows: number, cargo: 'empty' | 'letter' | 'special'): BubbleState {
  const bubble = cargo === 'empty' ? blowBubble(world, bee, false)
    : cargo === 'letter' ? spawnLetterBubble(world) : spawnRisingBubble(world, { type: 'special', special: 'honey' })
  bubble.phase = 'float'
  bubble.rising = false
  bubble.vx = 0
  bubble.vy = 0
  bubble.x = boxCenterX(bee.body) + cols * TILE
  bubble.y = boxCenterY(bee.body) + rows * TILE
  return bubble
}

/** Projectiles and interactions only, the pests held still, for `steps` steps. */
function fly(world: World, steps: number): void {
  for (let step = 0; step < steps; step++) {
    updateProjectiles(world, STEP)
    resolveInteractions(world)
  }
}

describe('aimStingers', () => {
  it('aims ahead, behind and up, nearest first, one a direction, in that order', () => {
    const { world, bee } = compassWorld()
    const near = pestFrom(world, bee, 4, 0)
    pestFrom(world, bee, 8, 0)
    const behind = pestFrom(world, bee, -5, 0)
    const up = pestFrom(world, bee, 0, -4)
    const aims = aimStingers(world, bee)
    expect(aims.map(aim => [aim.dx, aim.dy, aim.enemyId])).toEqual([[1, 0, near.id], [-1, 0, behind.id], [0, -1, up.id]])
  })

  it('ahead turns with the bee: the order flips when it faces left', () => {
    const { world, bee } = compassWorld()
    const right = pestFrom(world, bee, 4, 0)
    const left = pestFrom(world, bee, -6, 0)
    expect(aimStingers(world, bee).map(aim => [aim.dx, aim.enemyId])).toEqual([[1, right.id], [-1, left.id]])
    bee.facing = -1
    expect(aimStingers(world, bee).map(aim => [aim.dx, aim.enemyId])).toEqual([[-1, left.id], [1, right.id]])
  })

  it('targets: active ahead, stunned behind and trapped above are aimed; entering below is not; defeated and the boss never', () => {
    const { world, bee } = compassWorld()
    const ahead = pestFrom(world, bee, 5, 0)
    const behind = pestFrom(world, bee, -5, 0)
    behind.phase = 'stunned'
    behind.stun = 5
    const { pest: above } = sleeperFrom(world, bee, 0, -5)
    bee.body.y -= 6 * TILE // room below the bee
    for (const pest of [ahead, behind]) pest.body.y -= 6 * TILE
    const sleeper = world.bubbles.find(bubble => bubble.cargo.type === 'enemy')
    if (sleeper) sleeper.y -= 6 * TILE
    above.body.y -= 6 * TILE
    const below = pestFrom(world, bee, 0, 4)
    below.phase = 'entering'
    const aims = aimStingers(world, bee)
    expect(aims.map(aim => [aim.dx, aim.dy, aim.enemyId])).toEqual([[1, 0, ahead.id], [-1, 0, behind.id], [0, -1, above.id]])
    expect(aims.some(aim => aim.enemyId === below.id)).toBe(false)
    const boss = compassWorld({}, { kind: 'boss', world: 'royal-chamber' })
    createBoss(boss.world)
    const dead = pestFrom(boss.world, boss.bee, 4, 0)
    dead.phase = 'defeated'
    expect(boss.world.boss).not.toBeNull()
    expect(aimStingers(boss.world, boss.bee)).toEqual([])
  })

  it('quadrants: 30° above level ahead is ahead; 60° is up; a pest exactly at the bee\'s middle is skipped', () => {
    const at = (degrees: number) => {
      const { world, bee } = compassWorld()
      const reach = 6
      const radians = (degrees * Math.PI) / 180
      const pest = pestFrom(world, bee, reach * Math.cos(radians), -reach * Math.sin(radians))
      return aimStingers(world, bee).map(aim => [aim.dx, aim.dy, aim.enemyId === pest.id])
    }
    expect(at(30)).toEqual([[1, 0, true]])
    expect(at(60)).toEqual([[0, -1, true]])
    const { world, bee } = compassWorld()
    pestFrom(world, bee, 0, 0)
    expect(aimStingers(world, bee)).toEqual([])
  })

  it('nearest by squared distance; at equal distance, the earlier in world.enemies', () => {
    const { world, bee } = compassWorld()
    bee.body.y = 12 * TILE
    pestFrom(world, bee, 7, 1)
    const nearer = pestFrom(world, bee, 5, -1)
    expect(aimStingers(world, bee).map(aim => aim.enemyId)).toEqual([nearer.id])
    const tie = compassWorld()
    tie.bee.body.y = 12 * TILE
    const first = pestFrom(tie.world, tie.bee, 5, 1)
    pestFrom(tie.world, tie.bee, 5, -1)
    expect(aimStingers(tie.world, tie.bee).map(aim => aim.enemyId)).toEqual([first.id])
  })

  it('in view: a pest beyond the view\'s rows in a 52-row round is never aimed at', () => {
    const tall = ROUND_ROWS * 2
    const { world, bee } = compassWorld({}, {}, tall)
    bee.body.y = 10 * TILE
    world.viewTop = 0
    const deep = pestFrom(world, bee, 0, 25)
    expect(boxCenterY(deep.body)).toBeGreaterThan(ROUND_ROWS * TILE)
    expect(aimStingers(world, bee)).toEqual([])
    const near = pestFrom(world, bee, 0, 8)
    expect(aimStingers(world, bee).map(aim => [aim.dy, aim.enemyId])).toEqual([[1, near.id]])
  })

  it('a wall between hides a pest', () => {
    const { world, bee } = compassWorld()
    const col = Math.floor((boxCenterX(bee.body) + 2 * TILE) / TILE)
    const row = Math.floor(boxCenterY(bee.body) / TILE)
    const map = arenaRound().map.map((line, index) => (index === row ? line.slice(0, col) + '#' + line.slice(col + 1) : line))
    const walled = arenaWorld(arenaRound(Object.fromEntries(map.map((line, index) => [index, line])))).world
    const shooter = walled.players[0]
    shooter.body.x = bee.body.x
    shooter.body.y = bee.body.y
    shooter.facing = 1
    pestFrom(walled, shooter, 5, 0)
    expect(aimStingers(walled, shooter)).toEqual([])
    pestFrom(world, bee, 5, 0)
    expect(aimStingers(world, bee)).toHaveLength(1)
  })

  it('pure: the world is unchanged, no entity id is taken, and the draw is a twin\'s', () => {
    const make = () => {
      const { world, bee } = compassWorld()
      pestFrom(world, bee, 4, 0)
      pestFrom(world, bee, 0, -5)
      sleeperFrom(world, bee, -6, 0)
      return { world, bee }
    }
    const { world, bee } = make()
    const twin = make().world
    const before = JSON.stringify({ enemies: world.enemies, bubbles: world.bubbles, projectiles: world.projectiles, players: world.players })
    const nextId = world.nextId
    expect(aimStingers(world, bee)).toHaveLength(3)
    expect(JSON.stringify({ enemies: world.enemies, bubbles: world.bubbles, projectiles: world.projectiles, players: world.players }))
      .toBe(before)
    expect(world.nextId).toBe(nextId)
    expect(world.events).toEqual(twin.events)
    expect(world.random.next()).toBe(twin.random.next())
  })
})

describe('the aim and the hit are one', () => {
  /** A seeded arena: ledges of blocks and still pests around a bee at column 15. Built again the same for each shot. */
  function layout(seed: number): { world: World; bee: PlayerState } {
    const random = new Random(seed)
    const rows: Record<number, string> = {}
    for (let i = 0; i < 4; i++) {
      const row = random.integer(4, 22)
      const from = random.integer(0, 24)
      const length = random.integer(2, 6)
      rows[row] = '.'.repeat(from) + '#'.repeat(length) + '.'.repeat(30 - from - length)
    }
    for (const row of Object.keys(rows).map(Number)) {
      // Keep the bee's own row and the rows beside it open.
      if (Math.abs(row - 14) <= 1) delete rows[row]
    }
    const { world, bee } = compassWorld(rows)
    bee.body.y = 14 * TILE - bee.body.h / 2
    const count = random.integer(2, 6)
    for (let i = 0; i < count; i++) {
      const pest = createEnemy(world, 'ant', 0, 0, 1, { entering: false })
      pest.body.x = random.integer(1, 29) * TILE + 1
      pest.body.y = random.integer(1, 23) * TILE + 1
      if (world.terrain.overlapsSolid(pest.body)) pest.phase = 'defeated'
    }
    return { world, bee }
  }

  /** Does a guided stinger from the bee along (dx, dy) at `target` touch it within COMPASS_TRACE_TIME, the pests held still? */
  function realReaches(seed: number, dx: -1 | 0 | 1, dy: -1 | 0 | 1, target: number): boolean {
    const { world, bee } = layout(seed)
    const pest = world.enemies.find(enemy => enemy.id === target)
    if (!pest) throw new Error('no such pest')
    const shot = fireStingerToward(world, boxCenterX(bee.body), boxCenterY(bee.body), dx, dy, bee.slot, 0, { enemyId: target, turned: 0 })
    for (let time = 0; time <= COMPASS_TRACE_TIME && world.projectiles.includes(shot); time += STEP) {
      updateProjectiles(world, STEP)
      if (boxesOverlap(shot.body, pest.body)) return true
    }
    return false
  }

  it('over 200 seeded layouts every aim is reached by the real stinger, and no pest a ghost missed is', () => {
    let aimed = 0
    let missed = 0
    for (let seed = 1; seed <= 200; seed++) {
      const { world, bee } = layout(seed)
      const aims = aimStingers(world, bee)
      for (const aim of aims) {
        expect(realReaches(seed, aim.dx, aim.dy, aim.enemyId), `seed ${seed}`).toBe(true)
        aimed++
      }
      // Every other live pest, tried along the way it lies: a ghost that missed it means the real stinger misses too.
      const x = boxCenterX(bee.body)
      const y = boxCenterY(bee.body)
      for (const pest of world.enemies) {
        if (pest.phase !== 'active' || aims.some(aim => aim.enemyId === pest.id)) continue
        const dx = boxCenterX(pest.body) - x
        const dy = boxCenterY(pest.body) - y
        if (dx === 0 && dy === 0) continue
        const way: [-1 | 0 | 1, -1 | 0 | 1] = Math.abs(dx) >= Math.abs(dy) ? [dx > 0 ? 1 : -1, 0] : [0, dy < 0 ? -1 : 1]
        const nearer = aims.find(aim => aim.dx === way[0] && aim.dy === way[1])
        if (nearer) continue
        if (realReaches(seed, way[0], way[1], pest.id)) {
          // Reachable but not aimed only when its own way's nearest choice was another pest: there is none here.
          expect.fail(`seed ${seed}: pest ${pest.id} is reached but was never aimed`)
        }
        missed++
      }
    }
    expect(aimed).toBeGreaterThan(100)
    expect(missed).toBeGreaterThan(10)
  }, 120_000)
})

describe('fireVolley', () => {
  it('fires one guided stinger an aim, in one chain, and says where', () => {
    const { world, bee } = compassWorld()
    pestFrom(world, bee, 4, 0)
    pestFrom(world, bee, 0, -4)
    fireVolley(world, bee, 9)
    expect(world.projectiles.map(shot => [shot.kind, shot.chainId, shot.owner, shot.aim !== null])).toEqual([
      ['bee-stinger', 9, 0, true], ['bee-stinger', 9, 0, true],
    ])
    expect(world.events.at(-1)).toMatchObject({ type: 'aimed-stingers', player: 0 })
  })

  it('with nothing in reach fires the plain shot the way the bee faces', () => {
    const { world, bee } = compassWorld()
    fireVolley(world, bee, 3)
    expect(world.projectiles).toHaveLength(1)
    expect(world.projectiles[0].vx * bee.facing).toBeGreaterThan(0)
    expect(world.events.some(event => event.type === 'aimed-stingers')).toBe(false)
  })
})

describe('a stinger bubble popped by a holder', () => {
  /** Pop a stinger bubble for `by` (-1: nobody) in a fresh chain. */
  function popStinger(world: World, by: 0 | 1 | -1): number {
    const bubble = spawnRisingBubble(world, { type: 'special', special: 'stinger' })
    bubble.rising = false
    const chain = 7
    world.events.length = 0
    popBubble(world, bubble, chain, by)
    return chain
  }

  it('the volley: shoot ahead, shoot up, then aimed-stingers with both aims, then special; both in the pop\'s chain', () => {
    const { world, bee } = compassWorld()
    const ahead = pestFrom(world, bee, 4, 0)
    const up = pestFrom(world, bee, 0, -4)
    const chain = popStinger(world, 0)
    const told = world.events.filter(event => ['shoot', 'aimed-stingers', 'special'].includes(event.type))
    expect(told.map(event => event.type)).toEqual(['shoot', 'shoot', 'aimed-stingers', 'special'])
    const volley = told[2] as Extract<GameEvent, { type: 'aimed-stingers' }>
    expect(volley.aims.map(aim => [aim.dx, aim.dy, aim.enemyId])).toEqual([[1, 0, ahead.id], [0, -1, up.id]])
    expect(world.projectiles.map(shot => shot.chainId)).toEqual([chain, chain])
  })

  it('the fallback: a holder with nothing aimed fires just what a bee without the compass does', () => {
    const run = (compass: boolean) => {
      const { world, bee } = compassWorld()
      if (!compass) bee.compass = null
      popStinger(world, 0)
      return { projectiles: world.projectiles, events: world.events }
    }
    expect(run(true)).toEqual(run(false))
  })

  it('whose compass: the other bee\'s does nothing for this bee\'s pop; a pop with no playing popper is today\'s', () => {
    const run = (yellow: boolean, blue: boolean, by: 0 | -1) => {
      const { world, players } = compassWorld({}, {}, ROUND_ROWS, 15, 'normal', 2)
      players[0].compass = yellow ? 'compass' : null
      players[1].compass = blue ? 'compass' : null
      pestFrom(world, players[0], 4, 0)
      pestFrom(world, players[1], -4, -3)
      popStinger(world, by)
      return { projectiles: world.projectiles.map(shot => ({ ...shot, id: 0 })), events: world.events, aimed: world.events.some(event => event.type === 'aimed-stingers') }
    }
    expect(run(false, true, 0)).toEqual(run(false, false, 0))
    expect(run(false, true, 0).aimed).toBe(false)
    expect(run(true, true, -1)).toEqual(run(false, false, -1))
    expect(run(true, false, 0).aimed).toBe(true)
  })
})

describe('the aimed stinger in flight', () => {
  it('the steer: it reaches a walking pest, never turns past COMPASS_TURN_MOST, keeps its speed, and flies straight once its pest is beaten', () => {
    const { world, bee } = compassWorld()
    const pest = pestFrom(world, bee, 9, -3)
    const [aim] = aimStingers(world, bee)
    expect(aim.enemyId).toBe(pest.id)
    const shot = fireStingerToward(world, boxCenterX(bee.body), boxCenterY(bee.body), aim.dx, aim.dy, bee.slot, 1, { enemyId: pest.id, turned: 0 })
    let reached = false
    for (let step = 0; step < 240 && !reached; step++) {
      pest.body.x -= 0.5 // it walks toward the bee
      updateProjectiles(world, STEP)
      expect(shot.aim?.turned ?? 0).toBeLessThanOrEqual(COMPASS_TURN_MOST)
      expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(BEE_STINGER_SPEED)
      reached = boxesOverlap(shot.body, pest.body)
    }
    expect(reached).toBe(true)
    // A pest behind the stinger asks for a half turn: it turns COMPASS_TURN_MOST and no more.
    const behind = pestFrom(world, bee, -8, 0)
    const back = fireStingerToward(world, boxCenterX(bee.body), boxCenterY(bee.body) - 4 * TILE, 1, 0, bee.slot, 1, { enemyId: behind.id, turned: 0 })
    for (let step = 0; step < 120 && world.projectiles.includes(back); step++) updateProjectiles(world, STEP)
    expect(back.aim?.turned).toBeCloseTo(COMPASS_TURN_MOST)
    expect(back.aim?.turned ?? Infinity).toBeLessThanOrEqual(COMPASS_TURN_MOST)
    expect(Math.abs(Math.atan2(back.vy, back.vx))).toBeCloseTo(COMPASS_TURN_MOST)
    pest.phase = 'defeated'
    const velocity = [shot.vx, shot.vy]
    pest.body.y -= 5 * TILE
    for (let step = 0; step < 10 && world.projectiles.includes(shot); step++) {
      updateProjectiles(world, STEP)
      expect([shot.vx, shot.vy]).toEqual(velocity)
    }
  })

  it('today\'s stinger: fireBeeStinger\'s projectile is the pinned literal, flying level at +0', () => {
    const { world } = compassWorld()
    const shot = fireBeeStinger(world, 100, 200, -1, 1, 4)
    expect(shot).toEqual({
      id: shot.id, kind: 'bee-stinger',
      body: { x: 100 - BEE_STINGER_SIZE / 2, y: 200 - BEE_STINGER_SIZE / 2, w: BEE_STINGER_SIZE, h: BEE_STINGER_SIZE },
      vx: -BEE_STINGER_SPEED, vy: 0, age: 0, owner: 1, chainId: 4, spent: false, aim: null,
    })
    expect(Object.is(shot.vy, 0)).toBe(true)
  })

  it('the view stop: an aimed stinger going up in a 52-row round is gone once wholly above the view; an unaimed one is not', () => {
    const run = (aimed: boolean): { gone: boolean; top: number } => {
      const { world, bee } = compassWorld({}, {}, ROUND_ROWS * 2)
      world.viewTop = ROUND_ROWS * TILE
      bee.body.y = (ROUND_ROWS + 14) * TILE
      const shot = fireStingerToward(world, boxCenterX(bee.body), boxCenterY(bee.body), 0, -1, 0, 1, aimed ? { enemyId: 999, turned: 0 } : null)
      let top = Infinity
      for (let step = 0; step < 600 && world.projectiles.includes(shot); step++) {
        updateProjectiles(world, STEP)
        if (world.projectiles.includes(shot)) top = Math.min(top, shot.body.y)
      }
      return { gone: !world.projectiles.includes(shot), top }
    }
    const aimed = run(true)
    expect(aimed.gone).toBe(true)
    expect(aimed.top + BEE_STINGER_SIZE).toBeGreaterThanOrEqual(ROUND_ROWS * TILE)
    expect(run(false).top).toBeLessThan(ROUND_ROWS * TILE - TILE)
  })

  it('the block point: going up it strikes at its top centre; sideways at its leading edge', () => {
    const { world, bee } = compassWorld({ 8: '..............######..........' })
    const up = fireStingerToward(world, boxCenterX(bee.body), boxCenterY(bee.body), 0, -1, 0, 1, { enemyId: 999, turned: 0 })
    fly(world, 200)
    const hitUp = world.events.find(event => event.type === 'stinger-hit')
    expect(hitUp).toMatchObject({ target: 'block', x: boxCenterX(up.body), y: up.body.y })
    const side = compassWorld({ 14: '.......................#......' })
    side.bee.body.y = 14 * TILE + TILE / 2 - side.bee.body.h / 2
    const across = fireStingerToward(side.world, boxCenterX(side.bee.body), boxCenterY(side.bee.body), 1, 0, 0, 1, { enemyId: 999, turned: 0 })
    fly(side.world, 200)
    expect(side.world.events.find(event => event.type === 'stinger-hit'))
      .toMatchObject({ target: 'block', x: across.body.x + across.body.w, y: boxCenterY(across.body) })
  })

  it('the block point going down: its bottom centre', () => {
    const { world } = compassWorld({ 12: '..............######..........' })
    const down = fireStingerToward(world, 15.5 * TILE, 4 * TILE, 0, 1, 0, 1, { enemyId: 999, turned: 0 })
    fly(world, 200)
    expect(world.events.find(event => event.type === 'stinger-hit'))
      .toMatchObject({ target: 'block', x: boxCenterX(down.body), y: down.body.y + down.body.h })
    expect(down.body.y + down.body.h).toBeLessThanOrEqual(12 * TILE + BEE_STINGER_SIZE)
  })

  it('against a pest an aimed stinger, up or sideways, strikes at the pest\'s middle, never its own leading edge', () => {
    for (const [dx, dy, cols, rows] of [[0, -1, 0, -6], [1, 0, 6, 0], [-1, 0, -6, 0]] as const) {
      const { world, bee } = compassWorld()
      const pest = pestFrom(world, bee, cols, rows)
      world.enemies.push(pest)
      const middle = { x: boxCenterX(pest.body), y: boxCenterY(pest.body) }
      fireStingerToward(world, boxCenterX(bee.body), boxCenterY(bee.body), dx, dy, 0, 1, { enemyId: pest.id, turned: 0 })
      fly(world, 120)
      // Sideways it flies on to the wall: that hit is a block's.
      const hits = world.events.filter(event => event.type === 'stinger-hit' && event.target === 'pest')
      expect(hits, `${dx},${dy}`).toEqual([{ type: 'stinger-hit', player: 0, target: 'pest', x: middle.x, y: middle.y }])
      expect(pest.phase).toBe('defeated')
    }
  })

  it('one chain: a volley that beats three pests gives places 1, 2 and 3, and a letter at LETTER_CHAIN', () => {
    const { world, bee } = compassWorld()
    pestFrom(world, bee, 4, 0)
    pestFrom(world, bee, -6, 0)
    pestFrom(world, bee, 0, -7)
    const letters = () => world.bubbles.filter(bubble => bubble.cargo.type === 'letter').length
    const before = letters()
    fireVolley(world, bee, 5)
    world.chains.set(5, 0)
    fly(world, 120)
    const defeats = world.events.filter(event => event.type === 'defeat') as Extract<GameEvent, { type: 'defeat' }>[]
    expect(defeats.map(event => event.chain)).toEqual([1, 2, 3])
    expect(LETTER_CHAIN).toBe(3)
    expect(letters()).toBe(before + 1)
  })

  it('the burst: an aimed stinger crossing three sleepers pops all three in its chain; empty, letter and special bubbles stay', () => {
    const run = (aimed: boolean) => {
      const { world, bee } = compassWorld({}, {}, ROUND_ROWS, 2)
      const empty = bubbleFrom(world, bee, 4, 0, 'empty')
      const letter = bubbleFrom(world, bee, 7, 0, 'letter')
      const special = bubbleFrom(world, bee, 10, 0, 'special')
      const sleepers = [14, 18, 22].map(cols => sleeperFrom(world, bee, cols, 0).bubble)
      const target = world.enemies.find(enemy => enemy.phase === 'trapped')
      world.chains.set(3, 0)
      fireStingerToward(world, boxCenterX(bee.body), boxCenterY(bee.body), 1, 0, 0, 3, aimed && target ? { enemyId: target.id, turned: 0 } : null)
      fly(world, 120)
      return { sleepers, others: [empty, letter, special] }
    }
    const aimed = run(true)
    for (const bubble of aimed.sleepers) expect([bubble.phase, bubble.chainId]).toEqual(['popping', 3])
    for (const bubble of aimed.others) expect(bubble.phase).not.toBe('popping')
    for (const bubble of run(false).sleepers) expect(bubble.phase).not.toBe('popping')
  })

  it('Extreme: an aimed stinger\'s own defeat has factor 2; a pest freed by its burst is a pop at factor 1', () => {
    const { world, bee } = compassWorld({}, {}, ROUND_ROWS, 15, 'extreme')
    const awake = pestFrom(world, bee, 5, 0)
    const { pest: asleep } = sleeperFrom(world, bee, -5, 0)
    world.chains.set(2, 0)
    fireStingerToward(world, boxCenterX(bee.body), boxCenterY(bee.body), 1, 0, 0, 2, { enemyId: awake.id, turned: 0 })
    fireStingerToward(world, boxCenterX(bee.body), boxCenterY(bee.body), -1, 0, 0, 2, { enemyId: asleep.id, turned: 0 })
    fly(world, 120)
    const defeats = world.events.filter(event => event.type === 'defeat') as Extract<GameEvent, { type: 'defeat' }>[]
    expect(defeats).toHaveLength(2)
    expect(defeats.map(event => event.factor).sort()).toEqual([1, 2])
    expect([awake.powered, asleep.powered]).toEqual([true, false])
  })
})

describe('the pickup', () => {
  const COMPASS_ROW: PlannedItem = {
    id: 'compass-row', name: 'Waggle compass', does: 'Guides stingers', effect: 'waggle-compass', look: 'waggle-compass', weight: 0,
  }

  it('takeCompass through collectItem: POWER_UP_SCORE, a collect, and the row id held', () => {
    const { world, bee } = compassWorld()
    bee.compass = null
    pestFrom(world, bee, 8, 0)
    const item = spawnPowerUp(world, { kind: 'waggle-compass', near: bee, row: COMPASS_ROW.id, source: 'dealt' })
    if (!item) throw new Error('no spot')
    world.events.length = 0
    collectItem(world, bee, item)
    expect(bee.score).toBe(POWER_UP_SCORE)
    expect(world.events.filter(event => event.type === 'collect')).toHaveLength(1)
    expect(bee.compass).toBe(COMPASS_ROW.id)
  })

  /** A BubbleGame in a room (stinger stream or not) played to 'playing', its bee handed a compass item. */
  function gameWithCompass(special: 'stinger' | 'honey' | undefined, before: (game: BubbleGame) => void = () => {}) {
    const game = new BubbleGame({ rounds: [arenaRound({ 4: '..........................a...' }, special ? { special } : {})] })
    game.start(1, 0)
    for (let step = 0; step < 2000 && game.state !== 'playing'; step++) game.step([{ left: false, right: false, jump: false, blow: false }])
    expect(game.state).toBe('playing')
    const world = game.world
    const bee = game.players[0]
    bee.body.x = 2 * TILE
    before(game)
    const item = spawnPowerUp(world, { kind: 'waggle-compass', near: bee, row: COMPASS_ROW.id, source: 'dealt' })
    if (!item) throw new Error('no spot')
    const score = bee.score
    collectItem(world, bee, item)
    const specials = () => world.bubbles.filter(bubble => bubble.cargo.type === 'special')
    const showing = specials().length
    game.step([{ left: false, right: false, jump: false, blow: false }])
    return { game, world, bee, scored: bee.score - score, risen: specials().slice(showing) }
  }

  it('in a stinger room a stinger bubble rises under the bee on the next step; then the timer runs from specialEvery', () => {
    const { world, bee, scored, risen } = gameWithCompass('stinger')
    expect(scored).toBe(POWER_UP_SCORE)
    expect(bee.compass).toBe(COMPASS_ROW.id)
    expect(risen).toHaveLength(1)
    const margin = TILE + 13 + 2
    expect(risen[0].x).toBe(Math.min(WORLD_WIDTH - margin, Math.max(margin, boxCenterX(bee.body))))
    expect(world.specialRiseX).toBeNull()
    expect(world.specialTimer).toBe(specialEvery(world.difficulty))
  })

  it('in a won round, or with a compass already held, it only scores; in a room with no stinger stream, no bubble', () => {
    const won = gameWithCompass('stinger', game => { for (const pest of game.world.enemies) pest.phase = 'defeated' })
    expect([won.scored, won.bee.compass, won.risen.length]).toEqual([POWER_UP_SCORE, null, 0])
    const holding = gameWithCompass('stinger', game => { game.players[0].compass = 'first' })
    expect([holding.scored, holding.bee.compass, holding.risen.length]).toEqual([POWER_UP_SCORE, 'first', 0])
    const honey = gameWithCompass('honey')
    expect([honey.bee.compass, honey.risen.length]).toEqual([COMPASS_ROW.id, 0])
    const plain = gameWithCompass(undefined)
    expect(plain.risen).toHaveLength(0)
    expect(MAX_SPECIAL_BUBBLES).toBeGreaterThan(0)
  })

  it('tendCompass pushes one compass growth on the step playTime first reaches COMPASS_DELAY, none before or after', () => {
    const world = createWorld({ index: 0, definition: arenaRound(), lap: 1, seed: 1, players: [], compass: COMPASS_ROW })
    let first = -1
    let steps = 0
    while (world.playTime < COMPASS_DELAY + 1) {
      world.playTime += STEP
      steps++
      const before = world.growths.length
      tendCompass(world)
      if (world.growths.length > before) {
        expect(first).toBe(-1)
        first = steps
        expect(world.playTime).toBeGreaterThanOrEqual(COMPASS_DELAY)
        expect(world.playTime - STEP).toBeLessThan(COMPASS_DELAY)
      }
    }
    expect(first).toBeGreaterThan(0)
    expect(world.growths).toEqual([{ kind: 'compass', row: COMPASS_ROW.id }])
  })
})
