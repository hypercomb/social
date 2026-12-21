// games/bubble/engine/enemies.spec.ts
//
// The pests, kind by kind and phase by phase, in small hand-made rooms; then a
// soak of whole rounds holding every kind.

import { describe, expect, it } from 'vitest'
import type { EnemyKind, Facing, RoundDefinition, RoundKind } from '../rounds/round-format.js'
import { JUMP_ROWS, ROUND_ROWS, validateRound } from '../rounds/round-format.js'
import {
  ANGRY_SPEED_FACTOR, ANT_EDGE_DROP_CHANCE, ANT_JUMP_COOLDOWN, BEETLE_AIM_TIME, BEETLE_CHARGE_SPEED,
  BEETLE_CHARGE_TIME, BEETLE_REST_TIME, BUBBLE_LIFE, DEFEAT_LAUNCH_SPEED, DEFEAT_MAX_FLIGHT,
  DEFEAT_SCORES, DEFEAT_SPREAD_MAX, DEFEAT_SPREAD_MIN, ENEMY_HEIGHT, ENEMY_SPEED, ENEMY_WIDTH, ENTER_TIME,
  ESCAPE_TIME, EXTRA_LIFE_FIRST, GIANT_HORNET_ESCAPE_TIME, GIANT_HORNET_HEIGHT, GIANT_HORNET_SPEED,
  GIANT_HORNET_TURN, GIANT_HORNET_WIDTH, GRAVITY, HOPPER_BIG_HOP, HOPPER_SMALL_HOP, HOPPER_WAIT_MAX,
  HOPPER_WAIT_MIN, HORNET_AIM_TIME, HORNET_ANGRY_COOLDOWN, HORNET_FIRE_COOLDOWN, INTRO_TIME, LAP_SPEED_STEP,
  MOTH_DRIFT_SPEED, MOTH_WAVE_AMPLITUDE, MOTH_WAVE_PERIOD, PLAYER_HEIGHT, PLAYER_WIDTH, SHOT_SPEED,
  SHOT_TIME, SPIDER_CLIMB_SPEED, SPIDER_CRAWL_MAX_TILES, SPIDER_CRAWL_MIN_TILES, SPIDER_DROP_SPEED,
  SPIDER_MAX_DROP_TILES, SPIDER_PAUSE, START_LIVES, STEP, STINGER_SPEED, STUN_TIME, TILE,
  TRAMPOLINE_PEST_SPEED, WALK_SPEED, WORLD_HEIGHT, WORLD_WIDTH,
} from './constants.js'
import { updateBubbles } from './bubbles.js'
import * as enemiesModule from './enemies.js'
import {
  createEnemy, defeatEnemy, enemyCanHurt, enemyIsTrappable, enemySpeed, enrageEnemies,
  releaseEnemy, spawnRoundEnemies, stunEnemies, trapEnemy, updateEnemies,
} from './enemies.js'
import { boxBottom, boxCenterX, boxCenterY, boxRight, boxStandingAt } from './geometry.js'
import { TREAT_LADDER, defeatScore, treatForChain } from './items.js'
import { updateProjectiles } from './projectiles.js'
import { Random } from './random.js'
import type { BubbleState, EnemyState, GameEvent, PlayerSlot, PlayerState, World } from './types.js'
import { defaultBeeSettings, noPowers, noSkills, plainPerkStages } from './types.js'
import { createWorld, nextEntityId, startChain } from './world.js'

// ── rooms, bees and time ─────────────────────────────────────────────────

/** A map row: walls at both ends, `fill` between, then `parts` written in at their columns. */
function line(parts: Readonly<Record<number, string>> = {}, fill = '.'): string {
  const cells = ['#', ...Array.from({ length: 30 }, () => fill), '#']
  for (const [at, text] of Object.entries(parts)) [...text].forEach((ch, i) => { cells[Number(at) + i] = ch })
  const row = cells.join('')
  if (row.length !== 32 || row[31] !== '#') throw new Error(`a test row runs past the wall: ${row}`)
  return row
}

/** An open room with a full floor; `rows` replaces rows by index. */
function room(rows: Readonly<Record<number, string>> = {}): string[] {
  return Array.from({ length: 26 }, (_, row) => rows[row] ?? (row === 25 ? line({}, '#') : line()))
}

/** A tall open room, three screens high (a wave 1 tall round; MAX_ROUND_ROWS
 *  now allows four), with a full floor; `rows` replaces rows by index. */
function tallRoom(rows: Readonly<Record<number, string>> = {}): string[] {
  const height = ROUND_ROWS * 3
  const last = height - 1
  return Array.from({ length: height }, (_, row) => rows[row] ?? (row === last ? line({}, '#') : line()))
}

interface Setup {
  readonly lap?: number
  readonly seed?: number
  readonly bees?: PlayerState[]
  readonly kind?: RoundKind
  readonly gather?: { col: number; row: number }
}

function definitionOf(map: readonly string[], setup: Setup = {}, id = 'pest-test'): RoundDefinition {
  return { id, name: 'Pest Test', world: 'meadow', kind: setup.kind ?? 'normal', map, gather: setup.gather ?? { col: 15, row: 4 } }
}

function makeWorld(map: readonly string[], setup: Setup = {}): World {
  return createWorld({ index: 0, definition: definitionOf(map, setup), lap: setup.lap ?? 1, seed: setup.seed ?? 11, players: setup.bees ?? [] })
}

/** A bee standing still in cell (col, row), as the map's start markers place one. */
function bee(slot: PlayerSlot, col: number, row: number): PlayerState {
  return {
    slot,
    body: boxStandingAt((col + 1) * TILE, (row + 1) * TILE, PLAYER_WIDTH, PLAYER_HEIGHT),
    vx: 0, vy: 0, facing: 1, grounded: true, coyote: 0, jumpBuffer: 0,
    phase: 'playing', phaseTime: 0, invulnerable: 0, shield: 0,
    blowCooldown: 0, blowBuffer: 0, blowPose: 0, heldJump: false, heldBlow: false,
    powers: noPowers(), settings: defaultBeeSettings(), jumpHeld: -1, running: false, flying: false, gliding: false, rainStun: 0,
    score: 0, lives: START_LIVES, letters: [false, false, false, false, false],
    nextExtraLife: EXTRA_LIFE_FIRST, stride: 0, carry: null,
    skills: noSkills(), strideCounted: 0, perkQueue: [], webbed: 0, perkSources: {}, shieldNext: null, shieldFrom: null,
    wing: 0, wingCapacity: 0, honeyScore: 0, perkStages: plainPerkStages(), compass: null, rangeStop: 0, heldRange: false,
    trophyStep: 0, flourishRest: 0,
  }
}

/** An active pest standing in cell (col, row), as a map marker places one. */
function pest(world: World, kind: EnemyKind, col: number, row: number, facing: Facing = 1): EnemyState {
  return createEnemy(world, kind, (col + 1) * TILE, (row + 1) * TILE, facing, { entering: false })
}

/** Steps of play (the clock and the play clock both run), pests only. */
function play(world: World, seconds: number, each?: (time: number) => void): void {
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps; i++) {
    world.time += STEP
    world.playTime += STEP
    updateEnemies(world, STEP)
    each?.(world.playTime)
  }
}

/** Steps of the round's intro: the clock runs, play has not begun. */
function intro(world: World, seconds: number): void {
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps; i++) {
    world.time += STEP
    updateEnemies(world, STEP)
  }
}

/** Play until `done` holds; the seconds it took. */
function until(world: World, done: () => boolean, limit = 10): number {
  let elapsed = 0
  while (!done()) {
    if (elapsed > limit) throw new Error(`still waiting after ${limit} s`)
    play(world, STEP)
    elapsed += STEP
  }
  return elapsed
}

/** A bubble with its centre at (x, y), owned by the yellow bee. */
function bubbleAt(world: World, x: number, y: number, phase: BubbleState['phase'] = 'shot'): BubbleState {
  const bubble: BubbleState = {
    id: nextEntityId(world), x, y, vx: SHOT_SPEED, vy: 0, phase, phaseTime: 0, age: 0, life: BUBBLE_LIFE,
    owner: 0, cargo: { type: 'empty' }, trapped: 0, chainId: 0, poppedBy: -1, popDelay: 0,
    escapeAt: ESCAPE_TIME, shotSpeed: SHOT_SPEED, shotTime: SHOT_TIME, shotAngle: 0, bossShot: false, squash: 0, rising: false,
    trapHold: 1,
  }
  world.bubbles.push(bubble)
  return bubble
}

const feetOf = (enemy: EnemyState): number => boxBottom(enemy.body)

/** A plain check for hot loops: expect() per step over thousands of steps is slow. */
function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(what)
}

// ── the contract ─────────────────────────────────────────────────────────

describe('the contract', () => {
  it('exports exactly these, and no pest count the game never asks for', () => {
    expect(Object.keys(enemiesModule).sort()).toEqual([
      'createEnemy', 'defeatEnemy', 'enemyCanHurt', 'enemyIsTrappable', 'enemySpeed', 'enrageEnemies',
      'pestWait', 'releaseEnemy', 'spawnRoundEnemies', 'stunEnemies', 'trapEnemy', 'updateEnemies',
    ])
  })
})

// ── making pests ─────────────────────────────────────────────────────────

describe('making pests', () => {
  it('createEnemy keeps the resting top-left as home and enters from just above the screen', () => {
    const world = makeWorld(room())
    const ant = createEnemy(world, 'ant', 100, 400, -1)
    expect(world.enemies).toEqual([ant])
    expect(ant.home).toEqual({ x: 100 - ENEMY_WIDTH / 2, y: 400 - ENEMY_HEIGHT })
    expect(ant.body).toEqual({ x: ant.home.x, y: -ENEMY_HEIGHT, w: ENEMY_WIDTH, h: ENEMY_HEIGHT })
    expect(ant).toMatchObject({ phase: 'entering', facing: -1, bubbleId: 0, chain: 0, defeatedBy: -1, stun: 0, minion: false, angry: false })
    const other = createEnemy(world, 'ant', 200, 400, 1)
    expect(other.id).not.toBe(ant.id)
  })

  it('a minion that does not enter is active at once, standing where it was put', () => {
    const world = makeWorld(room())
    const moth = createEnemy(world, 'moth', 256, 200, 1, { minion: true, entering: false })
    expect(moth).toMatchObject({ phase: 'active', minion: true, action: 'fly' })
    expect(moth.body.y).toBe(200 - ENEMY_HEIGHT)
    expect(moth.anchor.y).toBe(moth.home.y)
  })

  it('spawnRoundEnemies stands every marker in its cell, in reading order, facing by its case', () => {
    const map = room({ 6: line({ 5: 'w' }), 12: line({ 12: 'K' }), 13: line({ 10: '========' }), 24: line({ 2: '1', 20: 'a' }) })
    const world = makeWorld(map)
    const pests = spawnRoundEnemies(world)
    expect(pests.map(p => p.kind)).toEqual(['wasp', 'hornet', 'ant'])
    expect(pests.map(p => p.facing)).toEqual([-1, 1, -1])
    expect(pests.every(p => p.phase === 'entering')).toBe(true)
    const hornet = pests[1]
    expect(hornet.home).toEqual({ x: 13 * TILE - ENEMY_WIDTH / 2, y: 13 * TILE - ENEMY_HEIGHT })
    expect(world.enemies).toEqual(pests)
  })

  it('a spider hangs from the underside of the nearest block above it, or from the top of the screen', () => {
    const world = makeWorld(room({ 3: line({ 20: '===' }), 8: line({ 14: '####' }) }))
    expect(pest(world, 'spider', 15, 12).anchor.y).toBe(9 * TILE)
    expect(pest(world, 'spider', 20, 10).anchor.y).toBe(4 * TILE)
    expect(pest(world, 'spider', 4, 5).anchor.y).toBe(0)
  })
})

describe('entering', () => {
  it('drops in over ENTER_TIME with an ease-out, harmless, and turns active once play has begun', () => {
    const world = makeWorld(room({ 24: line({ 2: '1', 20: 'a' }) }))
    const [ant] = spawnRoundEnemies(world)
    expect(ant.body.y).toBe(-ENEMY_HEIGHT)
    expect(enemyCanHurt(ant)).toBe(false)
    expect(enemyIsTrappable(ant)).toBe(false)
    intro(world, ENTER_TIME / 2)
    const linearHalfway = (ant.home.y - ENEMY_HEIGHT) / 2
    expect(ant.body.y).toBeGreaterThan(linearHalfway)
    expect(ant.body.y).toBeLessThan(ant.home.y)
    expect(ant.body.x).toBe(ant.home.x)
    intro(world, ENTER_TIME)
    expect(ant.body.y).toBe(ant.home.y)
    expect(ant.phase).toBe('entering')
    expect(enemyCanHurt(ant)).toBe(false)
    play(world, STEP)
    expect(ant.phase).toBe('active')
    expect(enemyCanHurt(ant)).toBe(true)
    expect(enemyIsTrappable(ant)).toBe(true)
  })

  it('a pest still settling when play begins finishes settling first', () => {
    const world = makeWorld(room())
    const ant = createEnemy(world, 'ant', 200, 400, 1)
    play(world, ENTER_TIME / 2)
    expect(ant.phase).toBe('entering')
    play(world, ENTER_TIME / 2 + STEP)
    expect(ant.phase).toBe('active')
  })
})

describe('speed', () => {
  it('enemySpeed is the kind\'s speed, times the angry factor, times a step for each later lap', () => {
    const first = makeWorld(room())
    const ant = pest(first, 'ant', 10, 24)
    expect(enemySpeed(first, ant)).toBe(ENEMY_SPEED.ant)
    ant.angry = true
    expect(enemySpeed(first, ant)).toBeCloseTo(ENEMY_SPEED.ant * ANGRY_SPEED_FACTOR)
    const third = makeWorld(room(), { lap: 3 })
    const beetle = pest(third, 'beetle', 10, 24)
    expect(enemySpeed(third, beetle)).toBeCloseTo(ENEMY_SPEED.beetle * (1 + 2 * LAP_SPEED_STEP))
    beetle.angry = true
    expect(enemySpeed(third, beetle)).toBeCloseTo(ENEMY_SPEED.beetle * (1 + 2 * LAP_SPEED_STEP) * ANGRY_SPEED_FACTOR)
  })

  it('a pest covers ground at that speed: plain, angry and on a later lap', () => {
    for (const [lap, angry] of [[1, false], [1, true], [2, false]] as const) {
      const world = makeWorld(room(), { lap })
      const ant = pest(world, 'ant', 5, 24, 1)
      ant.angry = angry
      const x = ant.body.x
      play(world, 1)
      expect(ant.body.x - x).toBeCloseTo(enemySpeed(world, ant), 0)
    }
  })
})

// ── the ant ──────────────────────────────────────────────────────────────

describe('ant', () => {
  const LEDGE_ROOM = room({ 15: line({ 10: '===========' }) })

  it('walks and turns at a wall', () => {
    const world = makeWorld(room())
    const ant = pest(world, 'ant', 25, 24, 1)
    play(world, 0.5)
    expect(ant.facing).toBe(1)
    play(world, 1.5)
    expect(ant.facing).toBe(-1)
    expect(boxRight(ant.body)).toBeLessThanOrEqual(WORLD_WIDTH - TILE)
    expect(ant.grounded).toBe(true)
  })

  it('at an edge walks off with ANT_EDGE_DROP_CHANCE, deciding once for that edge', () => {
    const world = makeWorld(LEDGE_ROOM)
    let rolls = 0
    world.random.chance = (probability: number): boolean => {
      rolls++
      expect(probability).toBe(ANT_EDGE_DROP_CHANCE)
      return true
    }
    const ant = pest(world, 'ant', 18, 14, 1)
    let turned = false
    play(world, 3, () => { if (ant.facing !== 1 && feetOf(ant) <= 15 * TILE) turned = true })
    expect(rolls).toBe(1)
    expect(turned).toBe(false)
    expect(feetOf(ant)).toBe(25 * TILE)
    expect(ant.grounded).toBe(true)
  })

  it('otherwise turns at the edge and stays on its ledge', () => {
    const world = makeWorld(LEDGE_ROOM)
    let rolls = 0
    world.random.chance = (): boolean => { rolls++; return false }
    const ant = pest(world, 'ant', 18, 14, 1)
    play(world, 2)
    expect(rolls).toBe(1)
    expect(ant.facing).toBe(-1)
    expect(feetOf(ant)).toBe(15 * TILE)
    play(world, 6)
    expect(rolls).toBeGreaterThanOrEqual(2)
    expect(feetOf(ant)).toBe(15 * TILE)
  })

  it('jumps straight up onto a ledge toward a bee standing two or more rows higher', () => {
    const bees = [bee(0, 18, 20)]
    const world = makeWorld(room({ 21: line({ 8: '=============' }) }), { bees })
    const ant = pest(world, 'ant', 12, 24, 1)
    const x = ant.body.x
    play(world, STEP)
    expect(ant.action).toBe('jump')
    expect(ant.cooldown).toBeCloseTo(ANT_JUMP_COOLDOWN)
    expect(ant.vy).toBeLessThan(0)
    play(world, 0.3)
    expect(ant.body.x).toBe(x)
    play(world, 0.7)
    expect(feetOf(ant)).toBe(21 * TILE)
    expect(ant.grounded).toBe(true)
    expect(ant.action).toBe('walk')
  })

  it('jumps at most every ANT_JUMP_COOLDOWN seconds', () => {
    // A staircase of ledges four rows apart up to the bee: it lands long before
    // the cooldown runs out, so each next jump waits for the cooldown alone.
    const stair = line({ 1: '='.repeat(30) })
    const bees = [bee(0, 15, 8)]
    const world = makeWorld(room({ 9: stair, 13: stair, 17: stair, 21: stair }), { bees })
    const ant = pest(world, 'ant', 12, 24, 1)
    const jumps: number[] = []
    let before = ant.action
    play(world, 6, time => {
      if (ant.action === 'jump' && before !== 'jump') jumps.push(time)
      before = ant.action
    })
    expect(jumps.length).toBe(4)
    expect(feetOf(ant)).toBe(9 * TILE)
    for (let i = 1; i < jumps.length; i++) {
      expect(jumps[i] - jumps[i - 1]).toBeGreaterThanOrEqual(ANT_JUMP_COOLDOWN - 1e-6)
      expect(jumps[i] - jumps[i - 1]).toBeLessThanOrEqual(ANT_JUMP_COOLDOWN + 2 * STEP)
    }
  })

  it('does not jump for a bee only one row higher, or one that is in the air', () => {
    const low = [bee(0, 18, 23)]
    const world = makeWorld(room({ 21: line({ 8: '=============' }), 24: line({ 17: '####' }) }), { bees: low })
    const ant = pest(world, 'ant', 12, 24, 1)
    play(world, STEP)
    expect(ant.action).not.toBe('jump')
    const flying = bee(0, 18, 20)
    flying.grounded = false
    const other = makeWorld(room({ 21: line({ 8: '=============' }) }), { bees: [flying] })
    const ant2 = pest(other, 'ant', 12, 24, 1)
    play(other, STEP)
    expect(ant2.action).not.toBe('jump')
  })

  it('on a bee\'s level turns to face it, deciding again at most every half second', () => {
    const bees = [bee(0, 5, 24)]
    const world = makeWorld(room(), { bees })
    const ant = pest(world, 'ant', 15, 24, 1)
    play(world, STEP)
    expect(ant.facing).toBe(-1)
    bees[0].body.x = 26 * TILE - PLAYER_WIDTH / 2
    const turnedAfter = until(world, () => ant.facing === 1, 2)
    expect(turnedAfter).toBeGreaterThanOrEqual(0.5 - 1e-6)
    expect(turnedAfter).toBeLessThanOrEqual(0.5 + STEP + 1e-6)
  })

  it('with no bee in play, wanders the way it faces', () => {
    const resting = bee(0, 5, 24)
    resting.phase = 'dying'
    const world = makeWorld(room(), { bees: [resting] })
    const ant = pest(world, 'ant', 15, 24, 1)
    play(world, 0.6)
    expect(ant.facing).toBe(1)
  })
})

// ── the beetle ───────────────────────────────────────────────────────────

describe('beetle', () => {
  it('aims, charges at its charge speed, rests, then walks on', () => {
    const bees = [bee(0, 12, 24)]
    const world = makeWorld(room(), { bees })
    const beetle = pest(world, 'beetle', 4, 24, 1)
    const x = beetle.body.x
    play(world, STEP)
    expect(beetle.action).toBe('aim')
    expect(beetle.vx).toBe(0)
    const aimed = until(world, () => beetle.action === 'charge')
    expect(aimed).toBeCloseTo(BEETLE_AIM_TIME, 1)
    expect(beetle.body.x).toBe(x)
    const from = beetle.body.x
    play(world, 0.5)
    expect(beetle.body.x - from).toBeCloseTo(BEETLE_CHARGE_SPEED * 0.5, 0)
    expect(beetle.vx).toBe(BEETLE_CHARGE_SPEED)
    const charged = until(world, () => beetle.action === 'rest') + 0.5
    expect(charged).toBeCloseTo(BEETLE_CHARGE_TIME, 1)
    const resting = beetle.body.x
    const rested = until(world, () => beetle.action === 'walk')
    expect(rested).toBeCloseTo(BEETLE_REST_TIME, 1)
    expect(beetle.body.x).toBe(resting)
  })

  it('charges faster when angry', () => {
    const world = makeWorld(room(), { bees: [bee(0, 20, 24)] })
    const beetle = pest(world, 'beetle', 4, 24, 1)
    beetle.angry = true
    until(world, () => beetle.action === 'charge')
    const from = beetle.body.x
    play(world, 0.5)
    expect(beetle.body.x - from).toBeCloseTo(BEETLE_CHARGE_SPEED * ANGRY_SPEED_FACTOR * 0.5, 0)
  })

  it('a charge stops at a wall', () => {
    const world = makeWorld(room(), { bees: [bee(0, 28, 24)] })
    const beetle = pest(world, 'beetle', 22, 24, 1)
    until(world, () => beetle.action === 'charge')
    const stopped = until(world, () => beetle.action === 'rest')
    expect(stopped).toBeLessThan(BEETLE_CHARGE_TIME / 2)
    expect(boxRight(beetle.body)).toBe(WORLD_WIDTH - TILE)
  })

  it('never charges or walks off an edge', () => {
    const bees = [bee(0, 9, 14)]
    const world = makeWorld(room({ 15: line({ 5: '================' }) }), { bees })
    const beetle = pest(world, 'beetle', 13, 14, -1)
    const actions = new Set<string>()
    play(world, 12, () => {
      actions.add(beetle.action)
      expect(feetOf(beetle)).toBe(15 * TILE)
      expect(beetle.grounded).toBe(true)
    })
    expect([...actions]).toEqual(expect.arrayContaining(['aim', 'charge', 'rest', 'walk']))
  })

  it('does not aim at a bee behind it, off its level, or behind a solid block', () => {
    const behind = makeWorld(room(), { bees: [bee(0, 4, 24)] })
    const one = pest(behind, 'beetle', 12, 24, 1)
    play(behind, STEP)
    expect(one.action).toBe('walk')
    const above = makeWorld(room({ 21: line({ 1: '='.repeat(30) }) }), { bees: [bee(0, 20, 20)] })
    const two = pest(above, 'beetle', 12, 24, 1)
    play(above, STEP)
    expect(two.action).toBe('walk')
    const walled = makeWorld(room({ 24: line({ 16: '#' }) }), { bees: [bee(0, 20, 24)] })
    const three = pest(walled, 'beetle', 12, 24, 1)
    play(walled, STEP)
    expect(three.action).toBe('walk')
  })
})

// ── the hornet ───────────────────────────────────────────────────────────

describe('hornet', () => {
  const stingers = (world: World) => world.projectiles.filter(projectile => projectile.kind === 'stinger')

  it('aims, then fires a stinger from its middle, then waits out its cooldown before aiming again', () => {
    const world = makeWorld(room(), { bees: [bee(0, 14, 24)] })
    const hornet = pest(world, 'hornet', 2, 24, 1)
    play(world, STEP)
    expect(hornet.action).toBe('aim')
    expect(stingers(world)).toHaveLength(0)
    const fired: number[] = []
    let seen = 0
    play(world, 3.5, time => {
      if (stingers(world).length > seen) { seen = stingers(world).length; fired.push(time) }
    })
    expect(fired).toHaveLength(2)
    expect(fired[0]).toBeCloseTo(HORNET_AIM_TIME, 1)
    expect(fired[1] - fired[0]).toBeGreaterThanOrEqual(HORNET_FIRE_COOLDOWN + HORNET_AIM_TIME - 1e-6)
    expect(fired[1] - fired[0]).toBeLessThanOrEqual(HORNET_FIRE_COOLDOWN + HORNET_AIM_TIME + 2 * STEP)
    const [first] = stingers(world)
    expect(first.vx).toBe(STINGER_SPEED)
    expect(first.owner).toBe(-1)
    expect(world.events.some(event => event.type === 'shoot' && event.projectile === 'stinger')).toBe(true)
  })

  it('fires sooner again when angry', () => {
    const world = makeWorld(room(), { bees: [bee(0, 14, 24)] })
    const hornet = pest(world, 'hornet', 2, 24, 1)
    hornet.angry = true
    const fired: number[] = []
    let seen = 0
    play(world, 2.5, time => {
      if (stingers(world).length > seen) { seen = stingers(world).length; fired.push(time) }
    })
    expect(fired).toHaveLength(2)
    expect(fired[1] - fired[0]).toBeLessThanOrEqual(HORNET_ANGRY_COOLDOWN + HORNET_AIM_TIME + 2 * STEP)
  })

  it('a stinger flies the way the hornet faced', () => {
    const world = makeWorld(room(), { bees: [bee(0, 4, 24)] })
    const hornet = pest(world, 'hornet', 14, 24, -1)
    until(world, () => stingers(world).length > 0)
    const [stinger] = stingers(world)
    expect(stinger.vx).toBe(-STINGER_SPEED)
    expect(boxCenterX(stinger.body)).toBeCloseTo(boxCenterX(hornet.body), 3)
    expect(boxCenterY(stinger.body)).toBeCloseTo(boxCenterY(hornet.body), 3)
    const x = stinger.body.x
    updateProjectiles(world, STEP)
    expect(stinger.body.x).toBeLessThan(x)
  })

  it('holds its fire for a bee off its level', () => {
    const world = makeWorld(room({ 21: line({ 1: '='.repeat(30) }) }), { bees: [bee(0, 14, 20)] })
    pest(world, 'hornet', 4, 24, 1)
    play(world, 5)
    expect(stingers(world)).toHaveLength(0)
  })
})

// ── the hopper ───────────────────────────────────────────────────────────

describe('hopper', () => {
  /** The heights of its hops (feet before minus highest feet) and the waits between them. */
  function hops(world: World, hopper: EnemyState, seconds: number): { heights: number[]; waits: number[] } {
    const heights: number[] = []
    const waits: number[] = []
    let ground = feetOf(hopper)
    let top = ground
    let landedAt = 0
    let wasGrounded = hopper.grounded
    play(world, seconds, time => {
      if (wasGrounded && !hopper.grounded) { if (landedAt > 0) waits.push(time - landedAt); top = feetOf(hopper) }
      if (!hopper.grounded) top = Math.min(top, feetOf(hopper))
      if (!wasGrounded && hopper.grounded) { heights.push(ground - top); landedAt = time; ground = feetOf(hopper) }
      wasGrounded = hopper.grounded
    })
    return { heights, waits }
  }

  it('waits on the ground between hops, a wait from HOPPER_WAIT_MIN to HOPPER_WAIT_MAX', () => {
    const world = makeWorld(room(), { bees: [bee(0, 15, 24)] })
    const hopper = pest(world, 'hopper', 4, 24, 1)
    expect(hopper.action).toBe('wait')
    expect(hopper.actionTime).toBeGreaterThanOrEqual(HOPPER_WAIT_MIN)
    expect(hopper.actionTime).toBeLessThanOrEqual(HOPPER_WAIT_MAX)
    const { waits } = hops(world, hopper, 6)
    expect(waits.length).toBeGreaterThanOrEqual(3)
    for (const wait of waits) {
      expect(wait).toBeGreaterThanOrEqual(HOPPER_WAIT_MIN - STEP)
      expect(wait).toBeLessThanOrEqual(HOPPER_WAIT_MAX + 2 * STEP)
    }
  })

  it('hops small toward a bee on its level, drifting forward at its speed', () => {
    const world = makeWorld(room(), { bees: [bee(0, 20, 24)] })
    const hopper = pest(world, 'hopper', 4, 24, -1)
    play(world, STEP)
    expect(hopper.facing).toBe(1)
    const x = hopper.body.x
    const { heights } = hops(world, hopper, 3)
    const small = HOPPER_SMALL_HOP ** 2 / (2 * GRAVITY)
    for (const height of heights) {
      expect(height).toBeGreaterThan(small - 6)
      expect(height).toBeLessThanOrEqual(small + 1)
    }
    expect(hopper.body.x).toBeGreaterThan(x)
  })

  it('hops big when the bee stands two or more rows higher', () => {
    const world = makeWorld(room({ 21: line({ 18: '======' }) }), { bees: [bee(0, 20, 20)] })
    const hopper = pest(world, 'hopper', 15, 24, 1)
    const { heights } = hops(world, hopper, 3)
    const big = HOPPER_BIG_HOP ** 2 / (2 * GRAVITY)
    expect(heights.length).toBeGreaterThanOrEqual(1)
    expect(heights[0]).toBeGreaterThan(big - 8)
    expect(heights[0]).toBeLessThanOrEqual(big + 1)
  })

  it('waits half as long when angry', () => {
    const world = makeWorld(room(), { bees: [bee(0, 15, 24)] })
    const hopper = pest(world, 'hopper', 4, 24, 1)
    hopper.angry = true
    const { waits } = hops(world, hopper, 5)
    expect(waits.length).toBeGreaterThanOrEqual(3)
    for (const wait of waits) expect(wait).toBeLessThanOrEqual(HOPPER_WAIT_MAX / 2 + 2 * STEP)
  })
})

// ── the wasp ─────────────────────────────────────────────────────────────

describe('wasp', () => {
  it('flies on the diagonal at its speed, bouncing off walls, the lid and the floor', () => {
    const world = makeWorld(room())
    const wasp = pest(world, 'wasp', 15, 12, 1)
    const pace = ENEMY_SPEED.wasp * Math.SQRT1_2
    let flipsX = 0
    let flipsY = 0
    let vx = wasp.vx
    let vy = wasp.vy
    expect(vx).toBeCloseTo(pace)
    expect(vy).toBeCloseTo(-pace)
    play(world, 20, () => {
      check(Math.abs(Math.abs(wasp.vx) - pace) < 1e-6 && Math.abs(Math.abs(wasp.vy) - pace) < 1e-6, 'off its diagonal pace')
      check(!world.terrain.overlapsBlock(wasp.body), `in a block at ${wasp.body.x},${wasp.body.y}`)
      check(wasp.body.y >= 0, 'above the lid')
      check(wasp.facing === (wasp.vx < 0 ? -1 : 1), 'facing away from its flight')
      if (Math.sign(wasp.vx) !== Math.sign(vx)) flipsX++
      if (Math.sign(wasp.vy) !== Math.sign(vy)) flipsY++
      vx = wasp.vx
      vy = wasp.vy
    })
    expect(flipsX).toBeGreaterThanOrEqual(2)
    expect(flipsY).toBeGreaterThanOrEqual(2)
  })

  it('bounces off the underside of a ledge', () => {
    const world = makeWorld(room({ 10: line({ 1: '='.repeat(30) }) }))
    const wasp = pest(world, 'wasp', 15, 13, 1)
    play(world, 1)
    expect(wasp.vy).toBeGreaterThan(0)
    expect(wasp.body.y).toBeGreaterThanOrEqual(11 * TILE)
  })

  it('bounces off the bottom of the screen over an open pit instead of falling through', () => {
    const world = makeWorld(room({ 25: line() }))
    const wasp = pest(world, 'wasp', 15, 23, 1)
    wasp.vy = 1
    let rose = false
    play(world, 2, () => {
      expect(boxBottom(wasp.body)).toBeLessThanOrEqual(WORLD_HEIGHT)
      if (wasp.vy < 0) rose = true
    })
    expect(rose).toBe(true)
  })
})

// ── the moth ─────────────────────────────────────────────────────────────

describe('moth', () => {
  it('flies level, turning at the walls, weaving around its anchor', () => {
    const resting = bee(0, 4, 24)
    resting.phase = 'dying'
    const world = makeWorld(room(), { bees: [resting] })
    const moth = pest(world, 'moth', 26, 12, 1)
    const anchor = moth.anchor.y
    let turned = false
    let steps = 0
    play(world, 6, () => {
      steps++
      const wave = (2 * Math.PI * steps * STEP) / MOTH_WAVE_PERIOD
      expect(moth.body.y).toBeCloseTo(anchor + Math.sin(wave) * MOTH_WAVE_AMPLITUDE, 3)
      expect(Math.abs(moth.vx)).toBeCloseTo(ENEMY_SPEED.moth)
      if (moth.facing === -1) turned = true
    })
    expect(turned).toBe(true)
    expect(moth.anchor.y).toBe(anchor)
  })

  it('drifts its anchor toward the nearest bee\'s height, slowly', () => {
    const bees = [bee(0, 4, 24)]
    const world = makeWorld(room(), { bees })
    const moth = pest(world, 'moth', 15, 6, 1)
    const anchor = moth.anchor.y
    play(world, 2)
    expect(moth.anchor.y - anchor).toBeCloseTo(MOTH_DRIFT_SPEED * 2, 0)
    play(world, 60)
    expect(moth.anchor.y).toBe(WORLD_HEIGHT - ENEMY_HEIGHT - MOTH_WAVE_AMPLITUDE)
    expect(boxBottom(moth.body)).toBeLessThanOrEqual(WORLD_HEIGHT)
  })

  it('turns at a solid block and passes ledges', () => {
    const world = makeWorld(room({ 11: line({ 20: '#' }), 12: line({ 20: '#' }), 13: line({ 20: '#' }), 10: line({ 10: '======' }) }))
    const moth = pest(world, 'moth', 15, 12, 1)
    play(world, 4, () => expect(world.terrain.overlapsSolid(moth.body)).toBe(false))
    expect(moth.facing).toBe(-1)
  })
})

// ── the spider ───────────────────────────────────────────────────────────

describe('spider', () => {
  it('drops on its silk, hangs, climbs back, crawls along the underside, then drops again', () => {
    const resting = bee(0, 4, 24)
    resting.phase = 'dying'
    const world = makeWorld(room({ 5: line({ 5: '='.repeat(21) }) }), { bees: [resting] })
    const spider = pest(world, 'spider', 15, 7, 1)
    expect(spider.anchor.y).toBe(6 * TILE)
    expect(spider.action).toBe('drop')
    play(world, 0.5)
    expect(spider.vy).toBeCloseTo(SPIDER_DROP_SPEED)
    until(world, () => spider.action === 'hang')
    expect(spider.body.y).toBeCloseTo(spider.anchor.y + SPIDER_MAX_DROP_TILES * TILE, 3)
    const hung = until(world, () => spider.action === 'climb')
    expect(hung).toBeCloseTo(SPIDER_PAUSE, 1)
    play(world, 0.5)
    expect(spider.vy).toBeCloseTo(-SPIDER_CLIMB_SPEED)
    until(world, () => spider.action === 'crawl')
    expect(spider.body.y).toBe(spider.anchor.y)
    const x = spider.body.x
    until(world, () => spider.action === 'drop')
    const crawled = Math.abs(spider.body.x - x)
    expect(crawled).toBeGreaterThanOrEqual(SPIDER_CRAWL_MIN_TILES * TILE - 1)
    expect(crawled).toBeLessThanOrEqual(SPIDER_CRAWL_MAX_TILES * TILE + 1)
    const col = world.terrain.columnOf(boxCenterX(spider.body))
    expect(col).toBeGreaterThanOrEqual(5)
    expect(col).toBeLessThanOrEqual(25)
  })

  it('stops dropping where it lands on a block', () => {
    const world = makeWorld(room({ 10: line({ 10: '==========' }) }))
    const spider = pest(world, 'spider', 15, 5, 1)
    expect(spider.anchor.y).toBe(0)
    until(world, () => spider.action === 'hang')
    expect(feetOf(spider)).toBe(10 * TILE)
  })

  it('stops dropping level with a bee within a few tiles', () => {
    const world = makeWorld(room({ 10: line({ 1: '========' }) }), { bees: [bee(0, 8, 9)] })
    const spider = pest(world, 'spider', 11, 2, 1)
    until(world, () => spider.action === 'hang')
    expect(Math.abs(feetOf(spider) - 10 * TILE)).toBeLessThanOrEqual(TILE / 2)
    expect(feetOf(spider)).toBeLessThan(10 * TILE)
  })

  it('never crawls past the end of the block its silk hangs from', () => {
    const world = makeWorld(room({ 5: line({ 13: '====' }) }))
    const spider = pest(world, 'spider', 14, 7, 1)
    play(world, 30, () => {
      if (spider.action === 'crawl') {
        const col = world.terrain.columnOf(boxCenterX(spider.body))
        expect(col).toBeGreaterThanOrEqual(13)
        expect(col).toBeLessThanOrEqual(16)
      }
    })
  })
})

// ── trapped and set free ─────────────────────────────────────────────────

type EventOf<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>
const eventsOf = <T extends GameEvent['type']>(world: World, type: T): EventOf<T>[] =>
  world.events.filter((event): event is EventOf<T> => event.type === type)

describe('trapping', () => {
  it('a shot bubble catches an active pest: the pest rides at its centre and the bubble floats with it', () => {
    const world = makeWorld(room())
    const ant = pest(world, 'ant', 10, 24, 1)
    const bubble = bubbleAt(world, 170, 390)
    trapEnemy(world, ant, bubble)
    expect(ant).toMatchObject({ phase: 'trapped', bubbleId: bubble.id, vx: 0, vy: 0 })
    expect(boxCenterX(ant.body)).toBe(170)
    expect(boxCenterY(ant.body)).toBe(390)
    expect(bubble).toMatchObject({ phase: 'float', vx: 0, vy: 0, trapped: 0, cargo: { type: 'enemy', enemyId: ant.id } })
    expect(eventsOf(world, 'trap')).toEqual([{ type: 'trap', kind: 'ant', player: 0, x: 170, y: 390 }])
    expect(enemyCanHurt(ant)).toBe(false)
    expect(enemyIsTrappable(ant)).toBe(false)
    bubble.x = 300
    bubble.y = 120
    play(world, STEP)
    expect(boxCenterX(ant.body)).toBe(300)
    expect(boxCenterY(ant.body)).toBe(120)
    expect(ant.phase).toBe('trapped')
  })

  it('a stunned pest can be caught too, and leaves its stun behind', () => {
    const world = makeWorld(room())
    const moth = pest(world, 'moth', 10, 12, 1)
    stunEnemies(world, startChain(world))
    trapEnemy(world, moth, bubbleAt(world, 180, 180))
    expect(moth).toMatchObject({ phase: 'trapped', stun: 0, stunChain: 0 })
  })

  it('leaves alone a pest still entering, one already caught or defeated, a full bubble and a bursting one', () => {
    const world = makeWorld(room())
    const entering = createEnemy(world, 'ant', 100, 400, 1)
    const caught = pest(world, 'ant', 10, 24, 1)
    const defeated = pest(world, 'ant', 20, 24, 1)
    const free = pest(world, 'beetle', 25, 24, 1)
    const holder = bubbleAt(world, 170, 390)
    trapEnemy(world, caught, holder)
    defeatEnemy(world, defeated, 0, -1, 0)
    const empty = bubbleAt(world, 100, 100)
    trapEnemy(world, entering, empty)
    trapEnemy(world, caught, empty)
    trapEnemy(world, defeated, empty)
    expect(empty.cargo).toEqual({ type: 'empty' })
    expect(caught.bubbleId).toBe(holder.id)
    trapEnemy(world, free, holder)
    expect(free.phase).toBe('active')
    const bursting = bubbleAt(world, 300, 300, 'popping')
    trapEnemy(world, free, bursting)
    expect(free.phase).toBe('active')
    expect(bursting.cargo).toEqual({ type: 'empty' })
    expect(eventsOf(world, 'trap')).toHaveLength(1)
  })

  it('releaseEnemy lets a caught pest break out angry with a little hop; it lands and goes on', () => {
    const world = makeWorld(room())
    const ant = pest(world, 'ant', 10, 24, 1)
    trapEnemy(world, ant, bubbleAt(world, 170, 380))
    releaseEnemy(world, ant)
    expect(ant).toMatchObject({ phase: 'active', angry: true, bubbleId: 0, grounded: false })
    expect(ant.vy).toBeLessThan(0)
    expect(eventsOf(world, 'escape')).toEqual([{ type: 'escape', kind: 'ant', x: 170, y: 380 }])
    expect(enemyCanHurt(ant)).toBe(true)
    play(world, 1)
    expect(ant.grounded).toBe(true)
    expect(feetOf(ant)).toBe(25 * TILE)
  })

  it('only a caught pest breaks out', () => {
    const world = makeWorld(room())
    const ant = pest(world, 'ant', 10, 24, 1)
    releaseEnemy(world, ant)
    expect(ant.angry).toBe(false)
    expect(eventsOf(world, 'escape')).toHaveLength(0)
  })

  it('a caught pest whose bubble is gone breaks free on the next step', () => {
    const world = makeWorld(room())
    const ant = pest(world, 'ant', 10, 24, 1)
    const bubble = bubbleAt(world, 170, 300)
    trapEnemy(world, ant, bubble)
    world.bubbles = []
    play(world, STEP)
    expect(ant).toMatchObject({ phase: 'active', angry: true })
    expect(eventsOf(world, 'escape')).toHaveLength(1)
  })

  it('a pest let out inside a block is pushed clear of it', () => {
    const world = makeWorld(room({ 12: line({ 10: '####' }), 13: line({ 10: '####' }) }))
    for (const kind of ['ant', 'wasp', 'moth', 'spider'] as const) {
      const enemy = pest(world, kind, 5, 24, 1)
      trapEnemy(world, enemy, bubbleAt(world, 11 * TILE + 4, 13 * TILE))
      expect(world.terrain.overlapsSolid(enemy.body)).toBe(true)
      releaseEnemy(world, enemy)
      expect(world.terrain.overlapsSolid(enemy.body)).toBe(false)
    }
    const wall = pest(world, 'beetle', 5, 24, 1)
    trapEnemy(world, wall, bubbleAt(world, 6, 200))
    releaseEnemy(world, wall)
    expect(world.terrain.overlapsSolid(wall.body)).toBe(false)
  })

  it('a moth weaves around the height it broke free at; a spider spins new silk from the block above', () => {
    const world = makeWorld(room({ 4: line({ 18: '======' }) }))
    const moth = pest(world, 'moth', 5, 20, 1)
    trapEnemy(world, moth, bubbleAt(world, 200, 100))
    releaseEnemy(world, moth)
    expect(moth.anchor.y).toBe(100 - ENEMY_HEIGHT / 2)
    const spider = pest(world, 'spider', 5, 20, 1)
    trapEnemy(world, spider, bubbleAt(world, 20 * TILE, 160))
    releaseEnemy(world, spider)
    expect(spider.anchor.y).toBe(5 * TILE)
    expect(spider.action).toBe('climb')
    until(world, () => spider.action === 'crawl')
    expect(spider.body.y).toBe(5 * TILE)
  })
})

// ── defeat ───────────────────────────────────────────────────────────────

describe('defeat', () => {
  it('scores up the ladder along one chain, to the cap, for the bee that set it off', () => {
    const bees = [bee(0, 2, 24)]
    const world = makeWorld(room(), { bees })
    const pests = Array.from({ length: 8 }, (_, i) => pest(world, 'ant', 4 + 3 * i, 24, 1))
    const chain = startChain(world)
    const places = pests.map(enemy => defeatEnemy(world, enemy, chain, 0, 0))
    expect(places).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    const scores = eventsOf(world, 'defeat').map(event => event.score)
    expect(scores).toEqual([...DEFEAT_SCORES, DEFEAT_SCORES[DEFEAT_SCORES.length - 1]])
    expect(scores).toEqual(places.map(defeatScore))
    expect(bees[0].score).toBe(scores.reduce((sum, score) => sum + score, 0))
    expect(pests.map(enemy => enemy.chain)).toEqual(places)
    expect(pests.every(enemy => enemy.defeatedBy === 0 && enemy.phase === 'defeated')).toBe(true)
    expect(eventsOf(world, 'defeat')[0]).toMatchObject({ kind: 'ant', chain: 1, player: 0 })
  })

  it('a separate chain starts from the bottom of the ladder again; chain 0 is a chain of one', () => {
    const world = makeWorld(room(), { bees: [bee(0, 2, 24)] })
    const a = pest(world, 'ant', 5, 24, 1)
    const b = pest(world, 'ant', 10, 24, 1)
    const c = pest(world, 'ant', 15, 24, 1)
    const d = pest(world, 'ant', 20, 24, 1)
    expect(defeatEnemy(world, a, startChain(world), 0)).toBe(1)
    expect(defeatEnemy(world, b, startChain(world), 0)).toBe(1)
    expect(defeatEnemy(world, c, 0, 0)).toBe(1)
    expect(defeatEnemy(world, d, 0, 0)).toBe(1)
  })

  it('a defeat for no bee scores nothing, and a pest is only defeated once', () => {
    const bees = [bee(0, 2, 24)]
    const world = makeWorld(room(), { bees })
    const ant = pest(world, 'ant', 10, 24, 1)
    const chain = startChain(world)
    expect(defeatEnemy(world, ant, chain, -1, 0)).toBe(1)
    expect(eventsOf(world, 'defeat')).toMatchObject([{ score: 0, player: -1 }])
    expect(bees[0].score).toBe(0)
    expect(defeatEnemy(world, ant, chain, 0, 0)).toBe(1)
    expect(eventsOf(world, 'defeat')).toHaveLength(1)
    expect(bees[0].score).toBe(0)
    expect(world.chains.get(chain)).toBe(1)
  })

  it('throws the pest up and away from where the blow came from', () => {
    const world = makeWorld(room())
    const right = pest(world, 'ant', 10, 24, -1)
    defeatEnemy(world, right, 0, -1, boxCenterX(right.body) - 30)
    expect(right.vx).toBeGreaterThanOrEqual(DEFEAT_SPREAD_MIN)
    expect(right.vx).toBeLessThanOrEqual(DEFEAT_SPREAD_MAX)
    expect(right.vy).toBe(-DEFEAT_LAUNCH_SPEED)
    expect(right.facing).toBe(1)
    const left = pest(world, 'ant', 20, 24, 1)
    defeatEnemy(world, left, 0, -1, boxCenterX(left.body) + 30)
    expect(left.vx).toBeLessThanOrEqual(-DEFEAT_SPREAD_MIN)
    expect(left.vx).toBeGreaterThanOrEqual(-DEFEAT_SPREAD_MAX)
    const sides = new Set<number>()
    for (let i = 0; i < 40; i++) {
      const enemy = pest(world, 'wasp', 15, 12, 1)
      defeatEnemy(world, enemy, 0, -1)
      expect(Math.abs(enemy.vx)).toBeGreaterThanOrEqual(DEFEAT_SPREAD_MIN)
      sides.add(Math.sign(enemy.vx))
    }
    expect(sides).toEqual(new Set([-1, 1]))
  })

  it('lands as the chain\'s treat and leaves the pests', () => {
    const world = makeWorld(room(), { bees: [bee(0, 2, 24)] })
    const chain = startChain(world)
    const pests = [pest(world, 'ant', 8, 24, 1), pest(world, 'moth', 15, 10, 1), pest(world, 'spider', 22, 6, 1)]
    // Popped out of their bubbles: a pop lands the chain's treat (a non-pop defeat lands a trophy, §1.173).
    for (const enemy of pests) defeatEnemy(world, enemy, chain, 0, boxCenterX(enemy.body) - 1, false, 'pop')
    let gone = 0
    play(world, DEFEAT_MAX_FLIGHT + 2 * STEP, () => {
      for (const enemy of world.enemies) {
        expect(enemy.body.x).toBeGreaterThanOrEqual(TILE)
        expect(boxRight(enemy.body)).toBeLessThanOrEqual(WORLD_WIDTH - TILE)
        expect(enemy.body.y).toBeGreaterThanOrEqual(0)
      }
      gone = Math.max(gone, pests.length - world.enemies.length)
    })
    expect(world.enemies).toHaveLength(0)
    expect(gone).toBe(3)
    expect(world.items.map(item => item.treat).sort()).toEqual([treatForChain(1), treatForChain(2), treatForChain(3)].sort())
    for (const item of world.items) expect(world.terrain.overlapsSolid(item.body)).toBe(false)
  })

  it('lands on the floor after a short flight, not inside it', () => {
    const world = makeWorld(room())
    const ant = pest(world, 'ant', 10, 24, 1)
    defeatEnemy(world, ant, 0, -1, 0)
    const flight = until(world, () => world.enemies.length === 0, DEFEAT_MAX_FLIGHT + 1)
    expect(flight).toBeLessThan(DEFEAT_MAX_FLIGHT)
    const [treat] = world.items
    expect(treat.treat).toBe(treatForChain(1))
    expect(boxBottom(treat.body)).toBe(25 * TILE)
  })

  it('one buried in blocks at the end of its flight is lifted out to land', () => {
    const solid = Array.from({ length: 26 }, (_, row) => row < 2 ? line() : line({}, '#'))
    const world = makeWorld(solid)
    const ant = pest(world, 'ant', 10, 1, 1)
    defeatEnemy(world, ant, 0, -1, 0)
    ant.body.y = 300
    ant.vy = 0
    ant.phaseTime = DEFEAT_MAX_FLIGHT - STEP / 2
    play(world, STEP)
    expect(world.enemies).toHaveLength(0)
    expect(world.items).toHaveLength(1)
    expect(world.terrain.overlapsSolid(world.items[0].body)).toBe(false)
    expect(boxBottom(world.items[0].body)).toBe(2 * TILE)
  })

  it('a bee with its wax shield up beats a pest in a shielded defeat, and says so; a bee without one beats it plainly', () => {
    const bees = [bee(0, 2, 24), bee(1, 28, 24)]
    bees[0].shield = 5
    const world = makeWorld(room(), { bees })
    const mine = pest(world, 'ant', 8, 24, 1)
    const theirs = pest(world, 'hopper', 20, 24, 1)
    expect([mine.shielded, theirs.shielded]).toEqual([false, false])
    defeatEnemy(world, mine, startChain(world), 0, 0)
    defeatEnemy(world, theirs, startChain(world), 1, 0)
    expect([mine.shielded, theirs.shielded]).toEqual([true, false])
    expect(eventsOf(world, 'defeat').map(event => [event.kind, event.player, event.shielded])).toEqual([['ant', 0, true], ['hopper', 1, false]])
    // A shield does not change what the defeat scores.
    expect(eventsOf(world, 'defeat').map(event => event.score)).toEqual([defeatScore(1), defeatScore(1)])
  })

  it('a defeat for no bee is never shielded, whatever shields are up', () => {
    const bees = [bee(0, 2, 24), bee(1, 28, 24)]
    for (const one of bees) one.shield = 5
    const world = makeWorld(room(), { bees })
    const ant = pest(world, 'ant', 10, 24, 1)
    defeatEnemy(world, ant, startChain(world), -1, 0)
    expect(ant.shielded).toBe(false)
    expect(eventsOf(world, 'defeat')).toMatchObject([{ player: -1, shielded: false }])
  })

  it('reads the shield as each pest is beaten: once it has run out, the rest of the chain is beaten plainly', () => {
    const bees = [bee(0, 2, 24)]
    bees[0].shield = 0.01
    const world = makeWorld(room(), { bees })
    const chain = startChain(world)
    const first = pest(world, 'ant', 8, 24, 1)
    const second = pest(world, 'ant', 16, 24, 1)
    defeatEnemy(world, first, chain, 0, 0)
    bees[0].shield = 0
    defeatEnemy(world, second, chain, 0, 0)
    expect([first.shielded, second.shielded]).toEqual([true, false])
    expect([first.chain, second.chain]).toEqual([1, 2])
  })

  it('a lone pest beaten in the wax shield lands as TREAT_LADDER[2], a honeycomb, where a plain one lands as a berry', () => {
    const landed = (shield: number): { treat: string | null; shielded: boolean; heard: boolean } => {
      const bees = [bee(0, 2, 24)]
      bees[0].shield = shield
      const world = makeWorld(room(), { bees })
      const ant = pest(world, 'ant', 10, 24, 1)
      // A pop in the wax shield: the shield's raise is a pop's (§1.174).
      defeatEnemy(world, ant, startChain(world), 0, 0, false, 'pop')
      until(world, () => world.enemies.length === 0, DEFEAT_MAX_FLIGHT + 1)
      const treats = world.items.filter(item => item.kind === 'treat')
      expect(treats).toHaveLength(1)
      const [heard] = eventsOf(world, 'treat')
      return { treat: treats[0].treat, shielded: treats[0].shielded, heard: heard.shielded }
    }
    expect(TREAT_LADDER[2]).toBe('honeycomb')
    expect(landed(5)).toEqual({ treat: TREAT_LADDER[2], shielded: true, heard: true })
    expect(landed(0)).toEqual({ treat: 'berry', shielded: false, heard: false })
  })
})

// ── pollen ───────────────────────────────────────────────────────────────

describe('stun', () => {
  it('stuns every active and entering pest for STUN_TIME in one chain, then they wake', () => {
    const world = makeWorld(room())
    const ant = pest(world, 'ant', 5, 24, 1)
    const wasp = pest(world, 'wasp', 15, 10, 1)
    const entering = createEnemy(world, 'hopper', 250, 400, 1)
    const caught = pest(world, 'beetle', 20, 24, 1)
    trapEnemy(world, caught, bubbleAt(world, 300, 300))
    const fallen = pest(world, 'hornet', 25, 24, 1)
    defeatEnemy(world, fallen, 0, -1, 0)
    const chain = startChain(world)
    stunEnemies(world, chain)
    for (const enemy of [ant, wasp, entering]) {
      expect(enemy).toMatchObject({ phase: 'stunned', stun: STUN_TIME, stunChain: chain })
      expect(enemyCanHurt(enemy)).toBe(false)
      expect(enemyIsTrappable(enemy)).toBe(true)
    }
    expect(caught.phase).toBe('trapped')
    expect(fallen.phase).toBe('defeated')
    expect(eventsOf(world, 'stun')).toHaveLength(1)
    const antAt = { ...ant.body }
    const waspAt = { ...wasp.body }
    play(world, STUN_TIME - 0.1)
    expect(ant.body).toEqual(antAt)
    expect(wasp.body).toEqual(waspAt)
    expect(ant.phase).toBe('stunned')
    expect(entering.phase).toBe('stunned')
    expect(feetOf(entering)).toBe(25 * TILE)
    play(world, 0.1 + STEP)
    for (const enemy of [ant, wasp, entering]) {
      expect(enemy).toMatchObject({ phase: 'active', stun: 0, stunChain: 0, angry: false })
    }
  })

  it('a stunned ground pest in the air keeps falling', () => {
    const world = makeWorld(room())
    const ant = pest(world, 'ant', 10, 24, 1)
    ant.body.y = 200
    ant.grounded = false
    stunEnemies(world, startChain(world))
    play(world, 2)
    expect(ant.phase).toBe('stunned')
    expect(feetOf(ant)).toBe(25 * TILE)
  })

  it('bees touching stunned pests defeat them along the stun\'s chain', () => {
    const world = makeWorld(room(), { bees: [bee(0, 2, 24)] })
    const pests = [pest(world, 'ant', 5, 24, 1), pest(world, 'beetle', 10, 24, 1), pest(world, 'moth', 15, 10, 1)]
    stunEnemies(world, startChain(world))
    const places = pests.map(enemy => defeatEnemy(world, enemy, enemy.stunChain, 0, 0))
    expect(places).toEqual([1, 2, 3])
  })

  it('a second pollen stuns again, in its own chain, for the full time', () => {
    const world = makeWorld(room())
    const ant = pest(world, 'ant', 10, 24, 1)
    stunEnemies(world, startChain(world))
    play(world, 3)
    const second = startChain(world)
    stunEnemies(world, second)
    expect(ant).toMatchObject({ stun: STUN_TIME, stunChain: second })
    play(world, STUN_TIME - 0.5)
    expect(ant.phase).toBe('stunned')
  })
})

// ── hurry, laps and pits ─────────────────────────────────────────────────

describe('angry pests and laps', () => {
  it('enrageEnemies turns every pest not yet defeated angry', () => {
    const world = makeWorld(room())
    const entering = createEnemy(world, 'ant', 100, 400, 1)
    const active = pest(world, 'wasp', 15, 10, 1)
    const caught = pest(world, 'beetle', 20, 24, 1)
    trapEnemy(world, caught, bubbleAt(world, 300, 300))
    const stunned = pest(world, 'moth', 5, 10, 1)
    const fallen = pest(world, 'hornet', 25, 24, 1)
    defeatEnemy(world, fallen, 0, -1, 0)
    stunEnemies(world, startChain(world))
    enrageEnemies(world)
    expect([entering, active, caught, stunned].every(enemy => enemy.angry)).toBe(true)
    expect(fallen.angry).toBe(false)
  })

  it('every kind moves faster when angry and on later laps', () => {
    const pace = (kind: EnemyKind, lap: number, angry: boolean): number => {
      const world = makeWorld(room(), { lap })
      const enemy = pest(world, kind, 15, 12, 1)
      enemy.angry = angry
      play(world, STEP)
      return Math.hypot(enemy.vx, enemy.vy)
    }
    for (const kind of ['wasp', 'moth'] as const) {
      expect(pace(kind, 1, true)).toBeGreaterThan(pace(kind, 1, false))
      expect(pace(kind, 3, false)).toBeGreaterThan(pace(kind, 1, false))
    }
    const world = makeWorld(room({ 5: line({ 10: '==========' }) }), { lap: 2 })
    const spider = pest(world, 'spider', 15, 7, 1)
    play(world, 0.5)
    expect(spider.vy).toBeCloseTo(SPIDER_DROP_SPEED * (1 + LAP_SPEED_STEP))
  })
})

describe('pits', () => {
  it('a pest that walks into a floor pit falls out of the bottom and comes back in at the top', () => {
    const world = makeWorld(room({ 5: line({ 10: '============' }), 25: line({ 12: '........' }, '#') }))
    world.random.chance = (): boolean => true
    const ant = pest(world, 'ant', 8, 24, 1)
    let wrapped = false
    let lastY = ant.body.y
    until(world, () => {
      expect(ant.body.y).toBeGreaterThanOrEqual(-ENEMY_HEIGHT)
      expect(ant.body.y).toBeLessThanOrEqual(WORLD_HEIGHT)
      if (ant.body.y < lastY - WORLD_HEIGHT / 2) wrapped = true
      lastY = ant.body.y
      return wrapped && ant.grounded
    })
    expect(feetOf(ant)).toBe(5 * TILE)
  })

  it('a flier never falls through a pit', () => {
    const world = makeWorld(room({ 25: line() }))
    const moth = pest(world, 'moth', 15, 23, 1)
    const wasp = pest(world, 'wasp', 5, 23, 1)
    wasp.vy = 1
    play(world, 20, () => {
      for (const enemy of [moth, wasp]) expect(boxBottom(enemy.body)).toBeLessThanOrEqual(WORLD_HEIGHT)
    })
  })
})

// ── soak ─────────────────────────────────────────────────────────────────

/** Three rounds that between them hold every kind on ledges, solid
 *  platforms, pillars and floor pits. */
const SOAK_ROUNDS: readonly { readonly map: readonly string[]; readonly gather: { col: number; row: number } }[] = [
  {
    gather: { col: 15, row: 4 },
    map: room({
      6: line({ 4: 'w' }),
      9: line({ 12: '========' }),
      11: line({ 15: 's' }),
      12: line({ 7: 'h', 23: 'K' }),
      13: line({ 4: '========', 20: '========' }),
      15: line({ 26: 'M' }),
      17: line({ 12: '========' }),
      20: line({ 5: 'a', 24: 'B' }),
      21: line({ 3: '========', 21: '========' }),
      24: line({ 26: '1', 28: '2' }),
      25: line({ 14: '....' }, '#'),
    }),
  },
  {
    gather: { col: 6, row: 7 },
    map: room({
      6: line({ 6: 'w' }),
      9: line({ 13: '######' }),
      11: line({ 15: 's' }),
      13: line({ 3: '=======', 22: '=======' }),
      15: line({ 15: 'm' }),
      16: line({ 24: '1' }),
      17: line({ 2: '=========', 21: '=========' }),
      20: line({ 12: 'a', 18: 'A' }),
      21: line({ 12: '========' }),
      23: line({ 9: '##' }),
      24: line({ 6: 'h', 9: '##', 14: 'K', 18: 'B', 27: '2' }),
      25: line({ 3: '..', 23: '..' }, '#'),
    }),
  },
  {
    gather: { col: 8, row: 7 },
    map: room({
      2: line({ 4: 's', 26: 'S' }),
      6: line({ 15: '##' }),
      7: line({ 15: '##' }),
      8: line({ 15: '##' }),
      9: line({ 12: 'm', 15: '##', 18: 'M' }),
      10: line({ 15: '##' }),
      11: line({ 15: '##' }),
      12: line({ 15: '##' }),
      13: line({ 5: '=======', 20: '=======' }),
      15: line({ 8: 'w', 22: 'W' }),
      17: line({ 12: '========' }),
      20: line({ 5: 'h', 24: 'H' }),
      21: line({ 3: '========', 21: '========' }),
      24: line({ 2: '1', 12: 'a', 20: 'k' }),
      25: line({ 14: '..' }, '#'),
    }),
  },
]

/** A round's world with its bees standing still at their starts and its pests entered. */
function soakWorld(index: number, lap: number, seed: number): World {
  const round = SOAK_ROUNDS[index]
  const parsed = makeWorld(round.map, { gather: round.gather })
  const bees = parsed.round.starts.map((start, slot) => bee(slot as PlayerSlot, start.col, start.row))
  const world = makeWorld(round.map, { gather: round.gather, lap, seed, bees })
  spawnRoundEnemies(world)
  intro(world, INTRO_TIME)
  return world
}

/** The soak's invariants, checked for every pest after every step. */
function checkPests(world: World): void {
  for (const enemy of world.enemies) {
    const { body } = enemy
    const where = `${enemy.kind} ${enemy.id} (${enemy.phase}/${enemy.action}) at ${body.x.toFixed(2)},${body.y.toFixed(2)} t=${world.playTime.toFixed(3)}`
    for (const value of [body.x, body.y, enemy.vx, enemy.vy, enemy.anchor.x, enemy.anchor.y]) {
      if (!Number.isFinite(value)) throw new Error(`not finite: ${where}`)
    }
    if (body.x < 0 || body.x + body.w > WORLD_WIDTH) throw new Error(`off the side of the screen: ${where}`)
    if (body.y < -body.h || body.y > WORLD_HEIGHT) throw new Error(`off the top or bottom of the screen: ${where}`)
    if (enemy.phase === 'active' && world.terrain.overlapsSolid(body)) throw new Error(`inside a solid block: ${where}`)
  }
}

/** Steps of play for the soak: pests and projectiles, spent projectiles cleared as the game would. */
function soak(world: World, seconds: number, each?: (step: number) => void): void {
  const steps = Math.round(seconds / STEP)
  for (let step = 0; step < steps; step++) {
    world.time += STEP
    world.playTime += STEP
    updateEnemies(world, STEP)
    updateProjectiles(world, STEP)
    world.projectiles = world.projectiles.filter(projectile => !projectile.spent)
    world.events.length = 0
    each?.(step)
    checkPests(world)
  }
}

describe('soak', () => {
  it('the soak rounds are valid rounds', () => {
    SOAK_ROUNDS.forEach((round, index) => {
      expect(validateRound(definitionOf(round.map, { gather: round.gather }, `soak-${index}`))).toEqual([])
    })
    const kinds = new Set(SOAK_ROUNDS.flatMap(round => makeWorld(round.map, { gather: round.gather }).round.enemies.map(e => e.kind)))
    expect([...kinds].sort()).toEqual(['ant', 'beetle', 'hopper', 'hornet', 'moth', 'spider', 'wasp'])
  })

  for (const [lap, angry] of [[1, false], [3, true]] as const) {
    it(`every kind keeps to the screen and out of solid blocks for a minute (lap ${lap}${angry ? ', angry' : ''})`, () => {
      // What each kind got up to, so the soak is known to have exercised its ways.
      const seen = new Map<EnemyKind, Set<string>>()
      let wraps = 0
      SOAK_ROUNDS.forEach((_, index) => {
        const world = soakWorld(index, lap, 100 + index)
        const count = world.enemies.length
        if (angry) enrageEnemies(world)
        checkPests(world)
        const heights = new Map(world.enemies.map(enemy => [enemy, enemy.body.y]))
        soak(world, 60, () => {
          for (const enemy of world.enemies) {
            if (!seen.has(enemy.kind)) seen.set(enemy.kind, new Set())
            seen.get(enemy.kind)?.add(enemy.action)
            if (enemy.body.y < (heights.get(enemy) ?? 0) - WORLD_HEIGHT / 2) wraps++
            heights.set(enemy, enemy.body.y)
          }
        })
        expect(world.enemies).toHaveLength(count)
        expect(world.enemies.every(enemy => enemy.phase === 'active')).toBe(true)
      })
      expect(wraps).toBeGreaterThan(0)
      const ways: Readonly<Record<EnemyKind, readonly string[]>> = {
        ant: ['walk', 'fall', 'jump'], beetle: ['walk', 'aim', 'charge', 'rest'], hopper: ['wait', 'hop'],
        hornet: ['walk', 'aim'], wasp: ['fly'], moth: ['fly'], spider: ['drop', 'hang', 'climb', 'crawl'],
        'giant-hornet': [],
      }
      for (const [kind, actions] of Object.entries(ways)) expect([...(seen.get(kind as EnemyKind) ?? [])]).toEqual(expect.arrayContaining([...actions]))
    })
  }

  it('and through a minute of pollen, bubbles, breakouts and defeats', () => {
    SOAK_ROUNDS.forEach((_, index) => {
      const world = soakWorld(index, 2, 200 + index)
      const chaos = new Random(300 + index)
      const held = new Map<BubbleState, number>()
      const count = world.enemies.length
      let defeats = 0
      soak(world, 60, step => {
        for (const [bubble, until] of held) {
          if (step >= until) { world.bubbles = world.bubbles.filter(other => other !== bubble); held.delete(bubble) }
        }
        // Nothing new in the last five seconds, so every flight lands and every pest is free by the end.
        if (step % 30 !== 0 || step > 3300) return
        const roll = chaos.next()
        const pests = world.enemies.filter(enemyIsTrappable)
        if (roll < 0.1) {
          stunEnemies(world, startChain(world))
        } else if (roll < 0.5 && pests.length) {
          const enemy = chaos.pick(pests)
          const bubble = bubbleAt(world, boxCenterX(enemy.body), boxCenterY(enemy.body))
          trapEnemy(world, enemy, bubble)
          held.set(bubble, step + chaos.integer(20, 120))
        } else if (roll < 0.55 && pests.length) {
          const enemy = chaos.pick(pests)
          defeatEnemy(world, enemy, enemy.phase === 'stunned' ? enemy.stunChain : 0, 0, boxCenterX(enemy.body) + chaos.range(-20, 20))
          defeats++
        }
      })
      expect(defeats).toBeGreaterThan(0)
      expect(world.enemies.length).toBe(count - defeats)
      expect(world.items.filter(item => item.kind === 'treat')).toHaveLength(defeats)
      expect(world.enemies.every(enemy => enemy.phase === 'active')).toBe(true)
    })
  })
})

// ── trampolines ──────────────────────────────────────────────────────────

/** A room whose floor holds trampolines in columns `from` to `from + count - 1`. */
const trampolineRoom = (from: number, count: number): string[] => room({ 25: line({ [from]: '^'.repeat(count) }, '#') })

const bouncesOf = (world: World): EventOf<'trampoline'>[] => eventsOf(world, 'trampoline')

describe('trampolines', () => {
  it('an ant walking onto one bounces as high as its own jump, keeps its way and lands again past it', () => {
    const world = makeWorld(trampolineRoom(15, 1))
    const ant = pest(world, 'ant', 10, 24, 1)
    until(world, () => bouncesOf(world).length > 0)
    expect(bouncesOf(world)).toEqual([{ type: 'trampoline', player: -1, x: boxCenterX(ant.body), y: 25 * TILE }])
    expect(ant).toMatchObject({ vy: -TRAMPOLINE_PEST_SPEED, grounded: false, action: 'fall', facing: 1 })
    const from = ant.body.x
    let top = feetOf(ant)
    until(world, () => { top = Math.min(top, feetOf(ant)); return ant.grounded })
    // As high as a pest's jump: JUMP_ROWS rows, not one more.
    expect(25 * TILE - top).toBeGreaterThan(JUMP_ROWS * TILE)
    expect(25 * TILE - top).toBeLessThan((JUMP_ROWS + 1) * TILE)
    expect(bouncesOf(world)).toHaveLength(1)
    expect(ant).toMatchObject({ facing: 1, action: 'walk' })
    expect(feetOf(ant)).toBe(25 * TILE)
    expect(ant.body.x).toBeGreaterThan(from)
    expect(world.terrain.standsOnTrampoline(ant.body)).toBe(false)
  })

  it('a pest falling onto one bounces too: every ground kind, the hopper still hopping', () => {
    for (const kind of ['ant', 'beetle', 'hornet', 'hopper'] as const) {
      const world = makeWorld(trampolineRoom(12, 7))
      const enemy = pest(world, kind, 15, 20, -1)
      expect(enemy.grounded).toBe(false)
      until(world, () => bouncesOf(world).length > 0)
      expect(enemy.vy, kind).toBe(-TRAMPOLINE_PEST_SPEED)
      expect(enemy.grounded, kind).toBe(false)
      expect(enemy.action, kind).toBe(kind === 'hopper' ? 'hop' : 'fall')
      expect(enemy.facing, kind).toBe(-1)
      expect(bouncesOf(world)[0], kind).toMatchObject({ player: -1, y: 25 * TILE })
    }
  })

  it('bounces no higher when the pest is angry or on a later lap', () => {
    const world = makeWorld(trampolineRoom(12, 7), { lap: 3 })
    const ant = pest(world, 'ant', 15, 20, 1)
    ant.angry = true
    until(world, () => bouncesOf(world).length > 0)
    expect(ant.vy).toBe(-TRAMPOLINE_PEST_SPEED)
  })

  it('a stunned pest lies on one, and bounces once it wakes', () => {
    const world = makeWorld(trampolineRoom(12, 7))
    const ant = pest(world, 'ant', 15, 20, 1)
    stunEnemies(world, startChain(world))
    play(world, 1)
    expect(ant).toMatchObject({ phase: 'stunned', grounded: true, vy: 0 })
    expect(feetOf(ant)).toBe(25 * TILE)
    expect(world.terrain.standsOnTrampoline(ant.body)).toBe(true)
    expect(bouncesOf(world)).toEqual([])
    until(world, () => ant.phase === 'active')
    until(world, () => bouncesOf(world).length > 0, 1)
    expect(ant.vy).toBe(-TRAMPOLINE_PEST_SPEED)
  })
})

// ── tall rounds ──────────────────────────────────────────────────────────

describe('a tall round', () => {
  it('each pest drops in from the top of its own screen-high band', () => {
    const world = makeWorld(tallRoom())
    const high = createEnemy(world, 'ant', 100, 26 * TILE, 1)
    const middle = createEnemy(world, 'ant', 100, 27 * TILE, 1)
    const low = createEnemy(world, 'ant', 100, 77 * TILE, 1)
    const giant = createEnemy(world, 'giant-hornet', 300, 60 * TILE, 1)
    expect(high.body.y).toBe(-ENEMY_HEIGHT)
    expect(middle.body.y).toBe(WORLD_HEIGHT - ENEMY_HEIGHT)
    expect(low.body.y).toBe(2 * WORLD_HEIGHT - ENEMY_HEIGHT)
    expect(giant.body.y).toBe(2 * WORLD_HEIGHT - GIANT_HORNET_HEIGHT)
    intro(world, ENTER_TIME / 2)
    expect(low.body.y).toBeGreaterThan(2 * WORLD_HEIGHT - ENEMY_HEIGHT)
    expect(low.body.y).toBeLessThan(low.home.y)
    intro(world, ENTER_TIME)
    for (const enemy of [high, middle, low, giant]) expect(enemy.body.y).toBe(enemy.home.y)
  })

  it('a pest far below the first screen is in the round: let out inside a block there, it is pushed clear', () => {
    const world = makeWorld(tallRoom({ 60: line({ 10: '####' }), 61: line({ 10: '####' }) }))
    for (const kind of ['ant', 'wasp', 'moth', 'spider', 'giant-hornet'] as const) {
      const enemy = pest(world, kind, 5, 76, 1)
      trapEnemy(world, enemy, bubbleAt(world, 11 * TILE + 4, 61 * TILE))
      expect(world.terrain.overlapsSolid(enemy.body)).toBe(true)
      releaseEnemy(world, enemy)
      expect(world.terrain.overlapsSolid(enemy.body), kind).toBe(false)
      expect(enemy.body.y, kind).toBeGreaterThan(2 * WORLD_HEIGHT)
    }
  })

  it('a wasp roams the whole round and turns at its real floor', () => {
    const world = makeWorld(tallRoom())
    const wasp = pest(world, 'wasp', 15, 70, 1)
    wasp.vy = 1
    const floor = world.terrain.height - TILE
    let lowest = 0
    let highest = Infinity
    play(world, 40, () => {
      check(boxBottom(wasp.body) <= floor && wasp.body.y >= 0, `out of the round at ${wasp.body.y}`)
      lowest = Math.max(lowest, boxBottom(wasp.body))
      highest = Math.min(highest, wasp.body.y)
    })
    expect(lowest).toBeGreaterThan(floor - 2)
    expect(highest).toBeLessThan(WORLD_HEIGHT)
  })

  it('a moth drifts toward a bee far down the round, keeping its weave above the floor', () => {
    const world = makeWorld(tallRoom(), { bees: [bee(0, 4, 76)] })
    const moth = pest(world, 'moth', 15, 40, 1)
    play(world, 60)
    expect(moth.anchor.y).toBe(world.terrain.height - ENEMY_HEIGHT - MOTH_WAVE_AMPLITUDE)
    expect(boxBottom(moth.body)).toBeLessThanOrEqual(world.terrain.height)
  })

  it('a spider drops its whole silk below the first screen', () => {
    const resting = bee(0, 4, 76)
    resting.phase = 'dying'
    const world = makeWorld(tallRoom({ 30: line({ 5: '='.repeat(21) }) }), { bees: [resting] })
    const spider = pest(world, 'spider', 15, 32, 1)
    expect(spider.anchor.y).toBe(31 * TILE)
    until(world, () => spider.action === 'hang')
    expect(spider.body.y).toBeCloseTo(spider.anchor.y + SPIDER_MAX_DROP_TILES * TILE, 3)
  })

  it('a spider hangs from a block on its own screen, or from its screen\'s top, never from a screen above', () => {
    // A block on the top screen over column 15, and one on the second over column 3.
    const world = makeWorld(tallRoom({ 20: line({ 14: '####' }), 30: line({ 2: '====' }) }))
    expect(pest(world, 'spider', 15, 12).anchor.y).toBe(0)
    expect(pest(world, 'spider', 15, 24).anchor.y).toBe(21 * TILE)
    expect(pest(world, 'spider', 15, 40).anchor.y).toBe(WORLD_HEIGHT)
    expect(pest(world, 'spider', 3, 40).anchor.y).toBe(31 * TILE)
    // Set free low in the round with nothing above it on its screen: new silk from that screen's top.
    const freed = pest(world, 'spider', 15, 70, 1)
    trapEnemy(world, freed, bubbleAt(world, 16 * TILE, 60 * TILE))
    releaseEnemy(world, freed)
    expect(freed.anchor.y).toBe(2 * WORLD_HEIGHT)
  })

  it('a spider whose silk hangs from its screen\'s top climbs back to there and crawls along it', () => {
    const world = makeWorld(tallRoom({ 20: line({ 14: '####' }) }))
    const spider = pest(world, 'spider', 15, 40, 1)
    let highest = Infinity
    until(world, () => spider.action === 'crawl')
    expect(spider.body.y).toBe(WORLD_HEIGHT)
    const x = spider.body.x
    until(world, () => {
      highest = Math.min(highest, spider.body.y)
      return spider.action === 'drop'
    })
    expect(Math.abs(spider.body.x - x)).toBeGreaterThanOrEqual(SPIDER_CRAWL_MIN_TILES * TILE - 1)
    play(world, 20, () => { highest = Math.min(highest, spider.body.y) })
    expect(highest).toBe(WORLD_HEIGHT)
  })
})

// ── the giant hornet ─────────────────────────────────────────────────────

const giantDistance = (giant: EnemyState, target: PlayerState): number =>
  Math.hypot(boxCenterX(target.body) - boxCenterX(giant.body), boxCenterY(target.body) - boxCenterY(giant.body))

/** The turn between two headings, the short way round. */
function headingTurn(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI)
  return turn > Math.PI ? turn - 2 * Math.PI : turn <= -Math.PI ? turn + 2 * Math.PI : turn
}

describe('giant hornet', () => {
  it('is bigger than any other pest, stands in its cell like one, and faces by its letter', () => {
    const world = makeWorld(room({ 10: line({ 5: 'g', 20: 'G' }) }))
    const [left, right] = spawnRoundEnemies(world)
    expect([left.kind, right.kind]).toEqual(['giant-hornet', 'giant-hornet'])
    expect([left.facing, right.facing]).toEqual([-1, 1])
    expect(left.home).toEqual({ x: 6 * TILE - GIANT_HORNET_WIDTH / 2, y: 11 * TILE - GIANT_HORNET_HEIGHT })
    expect(left.body).toEqual({ x: left.home.x, y: -GIANT_HORNET_HEIGHT, w: GIANT_HORNET_WIDTH, h: GIANT_HORNET_HEIGHT })
    expect(left.action).toBe('fly')
    expect(GIANT_HORNET_WIDTH).toBeGreaterThan(ENEMY_WIDTH)
    expect(GIANT_HORNET_HEIGHT).toBeGreaterThan(ENEMY_HEIGHT)
    expect(pest(world, 'ant', 10, 24).body).toMatchObject({ w: ENEMY_WIDTH, h: ENEMY_HEIGHT })
  })

  it('hunts the nearest playing bee at its own speed, slower than a bee walks', () => {
    const target = bee(0, 4, 24)
    const world = makeWorld(room(), { bees: [target] })
    const giant = pest(world, 'giant-hornet', 25, 8, -1)
    expect(GIANT_HORNET_SPEED).toBeLessThan(WALK_SPEED)
    const start = giantDistance(giant, target)
    play(world, STEP)
    expect(Math.hypot(giant.vx, giant.vy)).toBeCloseTo(GIANT_HORNET_SPEED)
    play(world, 2)
    expect(giantDistance(giant, target)).toBeLessThan(start - GIANT_HORNET_SPEED)
    until(world, () => giantDistance(giant, target) < TILE, 15)
  })

  it('turns toward its bee no faster than GIANT_HORNET_TURN', () => {
    const world = makeWorld(room(), { bees: [bee(0, 25, 12)] })
    const giant = pest(world, 'giant-hornet', 5, 13, -1)
    const toBee = (): number => Math.atan2(
      boxCenterY(world.players[0].body) - boxCenterY(giant.body), boxCenterX(world.players[0].body) - boxCenterX(giant.body))
    let heading = Math.PI
    play(world, 1, () => {
      const now = Math.atan2(giant.vy, giant.vx)
      check(Math.abs(headingTurn(heading, now)) <= GIANT_HORNET_TURN * STEP + 1e-9, `turned ${headingTurn(heading, now)} in a step`)
      heading = now
    })
    // Turned away from its bee, it needs about π / GIANT_HORNET_TURN seconds to face it.
    expect(Math.abs(headingTurn(heading, toBee()))).toBeGreaterThan(0.5)
    play(world, 1.5)
    expect(Math.abs(headingTurn(Math.atan2(giant.vy, giant.vx), toBee()))).toBeLessThan(0.05)
  })

  it('hunts faster when angry and on later laps', () => {
    const pace = (lap: number, angry: boolean): number => {
      const world = makeWorld(room(), { lap, bees: [bee(0, 4, 24)] })
      const giant = pest(world, 'giant-hornet', 15, 12, 1)
      giant.angry = angry
      play(world, STEP)
      return Math.hypot(giant.vx, giant.vy)
    }
    expect(pace(1, false)).toBeCloseTo(GIANT_HORNET_SPEED)
    expect(pace(1, true)).toBeCloseTo(GIANT_HORNET_SPEED * ANGRY_SPEED_FACTOR)
    expect(pace(3, false)).toBeCloseTo(GIANT_HORNET_SPEED * (1 + 2 * LAP_SPEED_STEP))
  })

  it('slides along a solid block between it and its bee, never into it, and flies through ledges', () => {
    const target = bee(0, 26, 24)
    const map = room({ 12: line({ 1: '#'.repeat(20) }), 18: line({}, '=') })
    const world = makeWorld(map, { bees: [target] })
    const giant = pest(world, 'giant-hornet', 8, 11, 1)
    let slid = false
    until(world, () => {
      check(!world.terrain.overlapsSolid(giant.body), `inside a solid block at ${giant.body.x},${giant.body.y}`)
      if (boxBottom(giant.body) === 12 * TILE && giant.body.x > 9 * TILE) slid = true
      return giantDistance(giant, target) < TILE
    }, 20)
    expect(slid).toBe(true)
    expect(giant.body.y).toBeGreaterThan(18 * TILE)
  })

  it('with no bee to hunt flies straight on and turns back off the walls', () => {
    const resting = bee(0, 4, 24)
    resting.phase = 'dying'
    const world = makeWorld(room(), { bees: [resting] })
    const giant = pest(world, 'giant-hornet', 15, 12, 1)
    const y = giant.body.y
    play(world, STEP)
    expect(giant.vx).toBeCloseTo(GIANT_HORNET_SPEED)
    let turned = false
    play(world, 10, () => {
      if (giant.facing === -1) turned = true
      check(giant.body.x >= 0 && giant.body.x + giant.body.w <= WORLD_WIDTH, 'through a wall')
    })
    expect(turned).toBe(true)
    expect(giant.body.y).toBe(y)
  })

  it('keeps inside the round: the walls, the lid and a tall round\'s floor', () => {
    const world = makeWorld(tallRoom(), { bees: [bee(0, 4, 76)] })
    const giant = pest(world, 'giant-hornet', 20, 10, 1)
    play(world, 40, () => {
      const { body } = giant
      check(body.x >= 0 && body.x + body.w <= WORLD_WIDTH && body.y >= 0 && boxBottom(body) <= world.terrain.height
        && !world.terrain.overlapsSolid(body), `out of the round at ${body.x},${body.y}`)
    })
    expect(giant.body.y).toBeGreaterThan(2 * WORLD_HEIGHT)
  })

  it('breaks out of its bubble in GIANT_HORNET_ESCAPE_TIME, half the time any other pest takes, and hunts on angry', () => {
    const world = makeWorld(room())
    const giant = pest(world, 'giant-hornet', 10, 12, 1)
    const ant = pest(world, 'ant', 20, 24, 1)
    const giantBubble = bubbleAt(world, 180, 200)
    const antBubble = bubbleAt(world, 340, 200)
    trapEnemy(world, giant, giantBubble)
    trapEnemy(world, ant, antBubble)
    expect(giantBubble.escapeAt).toBe(GIANT_HORNET_ESCAPE_TIME)
    expect(antBubble.escapeAt).toBe(ESCAPE_TIME)
    expect(GIANT_HORNET_ESCAPE_TIME).toBe(ESCAPE_TIME / 2)
    let held = 0
    while (giant.phase === 'trapped' && held < ESCAPE_TIME) {
      updateBubbles(world, STEP)
      updateEnemies(world, STEP)
      held += STEP
    }
    expect(held).toBeCloseTo(GIANT_HORNET_ESCAPE_TIME, 1)
    expect(giant).toMatchObject({ phase: 'active', angry: true, action: 'fly' })
    expect(Math.hypot(giant.vx, giant.vy)).toBeCloseTo(GIANT_HORNET_SPEED * ANGRY_SPEED_FACTOR)
    expect(ant.phase).toBe('trapped')
  })

  it('hangs still while stunned, then hunts again', () => {
    const target = bee(0, 4, 24)
    const world = makeWorld(room(), { bees: [target] })
    const giant = pest(world, 'giant-hornet', 25, 8, 1)
    play(world, 1)
    stunEnemies(world, startChain(world))
    const at = { ...giant.body }
    play(world, STUN_TIME / 2)
    expect(giant.body).toEqual(at)
    until(world, () => giant.phase === 'active')
    const before = giantDistance(giant, target)
    play(world, 2)
    expect(Math.hypot(giant.vx, giant.vy)).toBeCloseTo(GIANT_HORNET_SPEED)
    expect(giantDistance(giant, target)).toBeLessThan(before)
  })

  it('keeps to the round and out of solid blocks through a minute of hunting two bees', () => {
    const map = room({
      6: line({ 5: 'g', 24: 'G' }),
      9: line({ 12: '######' }),
      13: line({ 3: '=======', 20: '=======' }),
      16: line({ 14: 'g' }),
      17: line({ 2: '#########', 21: '#########' }),
      24: line({ 2: '1', 27: '2' }),
    })
    for (const [lap, angry] of [[1, false], [3, true]] as const) {
      const parsed = makeWorld(map)
      const bees = parsed.round.starts.map((start, slot) => bee(slot as PlayerSlot, start.col, start.row))
      const world = makeWorld(map, { lap, bees })
      spawnRoundEnemies(world)
      intro(world, INTRO_TIME)
      if (angry) enrageEnemies(world)
      soak(world, 60)
      expect(world.enemies.map(enemy => enemy.kind)).toEqual(['giant-hornet', 'giant-hornet', 'giant-hornet'])
      expect(world.enemies.every(enemy => enemy.phase === 'active' && enemy.action === 'fly')).toBe(true)
    }
  })
})
