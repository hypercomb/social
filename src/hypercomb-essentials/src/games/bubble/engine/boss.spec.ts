// games/bubble/engine/boss.spec.ts
//
// The wax moth: entering, flying, storms, minions, damage, dying and its
// rewards, in a hand-made boss round; then a soak of the whole fight.

import { describe, expect, it } from 'vitest'
import type { BossKind, RoundDefinition } from '../rounds/round-format.js'
import { BOSS_KINDS, FLOOR_ROW, validateRound } from '../rounds/round-format.js'
import {
  BOSS_DEFEAT_SCORE, BOSS_DYING_TIME, BOSS_FLASH, BOSS_HEIGHT, BOSS_HIT_SCORE, BOSS_HP, BOSS_HP_PER_LAP,
  BOSS_MAX_SPEED, BOSS_MINIONS_MAX, BOSS_SCALES, BOSS_SPAWN_EVERY, BOSS_SPEED, BOSS_STORM_EVERY,
  BOSS_TELEGRAPH, BOSS_WIDTH, BUBBLE_LIFE, MID_BOSS_HEALTH_SHARE, ENTER_TIME, ESCAPE_TIME, EXTRA_LIFE_FIRST, INTRO_TIME, PLAYER_HEIGHT,
  PLAYER_WIDTH, SHOT_SPEED, SHOT_TIME, START_LIVES, STEP, TILE, WORLD_HEIGHT, WORLD_WIDTH,
} from './constants.js'
import { bossCanHurt, bossDefeated, createBoss, damageBoss, updateBoss } from './boss.js'
import { trapEnemy, updateEnemies } from './enemies.js'
import { boxBottom, boxCenterX, boxCenterY, boxRight, boxStandingAt } from './geometry.js'
import { fireEnemyStinger, fireStinger, fireWeb, updateProjectiles } from './projectiles.js'
import { Random } from './random.js'
import type { BossAppearance, BossState, BubbleState, Difficulty, GameEvent, PlayerSlot, PlayerState, World } from './types.js'
import { DIFFICULTIES, defaultBeeSettings, noPowers, noSkills, plainPerkStages } from './types.js'
import { createWorld, nextEntityId } from './world.js'

// ── the round, bees and time ─────────────────────────────────────────────

/** A map row: walls at both ends, `fill` between, then `parts` written in at their columns. */
function line(parts: Readonly<Record<number, string>> = {}, fill = '.'): string {
  const cells = ['#', ...Array.from({ length: 30 }, () => fill), '#']
  for (const [at, text] of Object.entries(parts)) [...text].forEach((ch, i) => { cells[Number(at) + i] = ch })
  return cells.join('')
}

function room(rows: Readonly<Record<number, string>> = {}): string[] {
  return Array.from({ length: 26 }, (_, row) => rows[row] ?? (row === 25 ? line({}, '#') : line()))
}

const BOSS_ROUND = room({
  6: line({ 15: '@' }),
  13: line({ 5: '=======', 20: '=======' }),
  17: line({ 12: '========' }),
  21: line({ 3: '========', 21: '========' }),
  24: line({ 2: '1' }),
})

function definitionOf(map: readonly string[]): RoundDefinition {
  return { id: 'boss-test', name: 'Boss Test', world: 'royal-chamber', kind: 'boss', map, gather: { col: 15, row: 8 } }
}

/** A bee standing still in cell (col, row). */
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
    wing: 0, wingCapacity: 0, honeyScore: 0, perkStages: plainPerkStages(), compass: null, rangeStop: 0, heldRange: false, trophyStep: 0, flourishRest: 0,
  }
}

function makeWorld(options: { map?: readonly string[]; lap?: number; seed?: number; bees?: PlayerState[] } = {}): World {
  return createWorld({
    index: 0, definition: definitionOf(options.map ?? BOSS_ROUND), lap: options.lap ?? 1,
    seed: options.seed ?? 5, players: options.bees ?? [bee(0, 2, 24)],
  })
}

/** Steps of play: pests, the boss and projectiles (spent ones cleared, as the game does). */
function play(world: World, seconds: number, each?: () => void): void {
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps; i++) {
    world.time += STEP
    world.playTime += STEP
    updateEnemies(world, STEP)
    updateBoss(world, STEP)
    updateProjectiles(world, STEP)
    world.projectiles = world.projectiles.filter(projectile => !projectile.spent)
    each?.()
  }
}

/** Play until `done` holds; the seconds it took. */
function until(world: World, done: () => boolean, limit = 30): number {
  let elapsed = 0
  while (!done()) {
    if (elapsed > limit) throw new Error(`still waiting after ${limit} s`)
    play(world, STEP)
    elapsed += STEP
  }
  return elapsed
}

/** A boss in flight: created, entered through the intro, then one step of play. */
function flyingBoss(world: World): BossState {
  const boss = createBoss(world)
  for (let i = 0; i < Math.round(INTRO_TIME / STEP); i++) { world.time += STEP; updateBoss(world, STEP) }
  play(world, STEP)
  expect(boss.phase).toBe('flying')
  return boss
}

type EventOf<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>
const eventsOf = <T extends GameEvent['type']>(world: World, type: T): EventOf<T>[] =>
  world.events.filter((event): event is EventOf<T> => event.type === type)

const scales = (world: World) => world.projectiles.filter(projectile => projectile.kind === 'scale')
const minions = (world: World) => world.enemies.filter(enemy => enemy.minion && enemy.phase !== 'defeated')
const speedOf = (boss: BossState): number => Math.hypot(boss.vx, boss.vy)
/** The lowest top its body may have in flight: it bounces one tile above the floor. */
const LOWEST = (FLOOR_ROW - 1) * TILE - BOSS_HEIGHT

/** A plain check for hot loops: expect() per step over thousands of steps is slow. */
function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(what)
}

function hit(world: World, times: number, by: PlayerSlot | -1 = 0): void {
  const boss = world.boss
  for (let i = 0; i < times && boss; i++) damageBoss(world, by, boxCenterX(boss.body), boxCenterY(boss.body))
}

// ── tests ────────────────────────────────────────────────────────────────

describe('the boss round', () => {
  it('is a valid round', () => {
    expect(validateRound(definitionOf(BOSS_ROUND))).toEqual([])
  })
})

describe('createBoss', () => {
  it('makes the wax moth above the screen over its @, with health by lap', () => {
    const world = makeWorld()
    const boss = createBoss(world)
    expect(world.boss).toBe(boss)
    expect(boss).toMatchObject({ phase: 'entering', hp: BOSS_HP, maxHp: BOSS_HP, defeated: false, facing: 1, flash: 0 })
    expect(boss.body).toEqual({ x: 16 * TILE - BOSS_WIDTH / 2, y: -BOSS_HEIGHT, w: BOSS_WIDTH, h: BOSS_HEIGHT })
    expect(bossCanHurt(boss)).toBe(false)
    expect(bossDefeated(world)).toBe(false)
    const third = createBoss(makeWorld({ lap: 3 }))
    expect(third.hp).toBe(BOSS_HP + 2 * BOSS_HP_PER_LAP)
    expect(third.maxHp).toBe(third.hp)
  })

  it('faces the middle of the screen', () => {
    const map = room({ 6: line({ 25: '@' }), 24: line({ 2: '1' }) })
    expect(createBoss(makeWorld({ map })).facing).toBe(-1)
  })
})

describe('entering', () => {
  it('drops in to its @ over ENTER_TIME, harmless, and flies off downward toward the middle once play begins', () => {
    const world = makeWorld()
    const boss = createBoss(world)
    const restY = 7 * TILE - BOSS_HEIGHT / 2
    for (let i = 0; i < Math.round(ENTER_TIME / 2 / STEP); i++) { world.time += STEP; updateBoss(world, STEP) }
    expect(boss.body.y).toBeGreaterThan((restY - BOSS_HEIGHT) / 2)
    expect(boss.body.y).toBeLessThan(restY)
    expect(boss.body.x).toBe(16 * TILE - BOSS_WIDTH / 2)
    hit(world, 1)
    expect(boss.hp).toBe(BOSS_HP)
    for (let i = 0; i < Math.round(INTRO_TIME / STEP); i++) { world.time += STEP; updateBoss(world, STEP) }
    expect(boss.body.y).toBe(restY)
    expect(boss.phase).toBe('entering')
    play(world, STEP)
    expect(boss.phase).toBe('flying')
    expect(bossCanHurt(boss)).toBe(true)
    expect(boss.vx).toBeCloseTo(BOSS_SPEED * Math.SQRT1_2)
    expect(boss.vy).toBeCloseTo(BOSS_SPEED * Math.SQRT1_2)
  })

  it('an @ near the floor or a wall still leaves it inside its flight bounds', () => {
    const map = room({ 23: line({ 1: '@' }), 24: line({ 28: '1' }) })
    const world = makeWorld({ map })
    const boss = createBoss(world)
    for (let i = 0; i < Math.round(INTRO_TIME / STEP); i++) { world.time += STEP; updateBoss(world, STEP) }
    expect(boss.body.x).toBe(TILE)
    expect(boss.body.y).toBe(LOWEST)
  })
})

describe('flying', () => {
  it('flies on the diagonal over every block, bouncing off the walls, the lid and a tile above the floor', () => {
    const world = makeWorld()
    const boss = flyingBoss(world)
    let flipsX = 0
    let flipsY = 0
    let overBlock = false
    let lowest = 0
    let highest = WORLD_HEIGHT
    let { vx, vy } = boss
    const pace = BOSS_SPEED * Math.SQRT1_2
    // Its storms stop it now and then; keep them away to watch the flight alone.
    play(world, 40, () => {
      boss.stormTimer = BOSS_STORM_EVERY
      check(boss.body.x >= TILE && boxRight(boss.body) <= WORLD_WIDTH - TILE, `past a wall at x=${boss.body.x}`)
      check(boss.body.y >= 0 && boss.body.y <= LOWEST, `above the lid or too low at y=${boss.body.y}`)
      check(Math.abs(Math.abs(boss.vx) - pace) < 1e-6 && Math.abs(Math.abs(boss.vy) - pace) < 1e-6, 'off its diagonal pace')
      check(boss.facing === (boss.vx < 0 ? -1 : 1), 'facing away from its flight')
      if (Math.sign(boss.vx) !== Math.sign(vx)) flipsX++
      if (Math.sign(boss.vy) !== Math.sign(vy)) flipsY++
      if (world.terrain.overlapsBlock(boss.body)) overBlock = true
      lowest = Math.max(lowest, boss.body.y)
      highest = Math.min(highest, boss.body.y)
      vx = boss.vx
      vy = boss.vy
    })
    expect(flipsX).toBeGreaterThanOrEqual(2)
    expect(flipsY).toBeGreaterThanOrEqual(2)
    expect(overBlock).toBe(true)
    expect(lowest).toBe(LOWEST)
    expect(highest).toBe(0)
  })

  it('flies faster as its health falls, from BOSS_SPEED to BOSS_MAX_SPEED', () => {
    const world = makeWorld()
    const boss = flyingBoss(world)
    expect(speedOf(boss)).toBeCloseTo(BOSS_SPEED)
    hit(world, BOSS_HP / 2)
    play(world, STEP)
    expect(speedOf(boss)).toBeCloseTo((BOSS_SPEED + BOSS_MAX_SPEED) / 2)
    hit(world, BOSS_HP / 2 - 1)
    play(world, STEP)
    expect(speedOf(boss)).toBeCloseTo(BOSS_SPEED + (BOSS_MAX_SPEED - BOSS_SPEED) * (1 - 1 / BOSS_HP))
    expect(speedOf(boss)).toBeLessThan(BOSS_MAX_SPEED)
  })
})

describe('storms', () => {
  it('every BOSS_STORM_EVERY it stands still for BOSS_TELEGRAPH, then sheds its scales downward from its middle', () => {
    const world = makeWorld()
    const boss = flyingBoss(world)
    const flew = until(world, () => boss.phase === 'telegraph')
    expect(flew).toBeCloseTo(BOSS_STORM_EVERY - STEP, 1)
    expect(bossCanHurt(boss)).toBe(true)
    const still = { ...boss.body }
    const { vx, vy } = boss
    const shook = until(world, () => scales(world).length > 0)
    expect(shook).toBeCloseTo(BOSS_TELEGRAPH, 1)
    expect(boss.body).toEqual(still)
    expect(boss.phase).toBe('flying')
    expect(Math.sign(boss.vx)).toBe(Math.sign(vx))
    expect(Math.sign(boss.vy)).toBe(Math.sign(vy))
    expect(scales(world)).toHaveLength(BOSS_SCALES)
    for (const scale of scales(world)) {
      expect(scale.vy).toBeGreaterThan(0)
      expect(Math.abs(boxCenterX(scale.body) - boxCenterX(still))).toBeLessThan(TILE)
    }
    expect(eventsOf(world, 'boss-storm')).toEqual([{ type: 'boss-storm', x: boxCenterX(still), y: boxCenterY(still) }])
    expect(boss.stormTimer).toBeCloseTo(BOSS_STORM_EVERY)
  })

  it('storms come sooner as it weakens', () => {
    const gaps = (weaken: number): number => {
      const world = makeWorld()
      const boss = flyingBoss(world)
      hit(world, weaken)
      const storms: number[] = []
      let seen = 0
      play(world, 12, () => {
        const count = eventsOf(world, 'boss-storm').length
        if (count > seen) { seen = count; storms.push(world.playTime) }
      })
      expect(boss.phase).not.toBe('dying')
      return storms[1] - storms[0]
    }
    const full = gaps(0)
    const weak = gaps(BOSS_HP - 1)
    expect(full).toBeCloseTo(BOSS_STORM_EVERY + BOSS_TELEGRAPH, 1)
    const weakSpeed = BOSS_SPEED + (BOSS_MAX_SPEED - BOSS_SPEED) * (1 - 1 / BOSS_HP)
    expect(weak).toBeCloseTo((BOSS_STORM_EVERY * BOSS_SPEED) / weakSpeed + BOSS_TELEGRAPH, 1)
    expect(weak).toBeLessThan(full)
  })
})

describe('minions', () => {
  it('sends out a minion moth every BOSS_SPAWN_EVERY, never more than BOSS_MINIONS_MAX alive', () => {
    const world = makeWorld()
    const boss = flyingBoss(world)
    const first = until(world, () => minions(world).length > 0)
    expect(first).toBeCloseTo(BOSS_SPAWN_EVERY, 0)
    const [minion] = minions(world)
    expect(minion).toMatchObject({ kind: 'moth', minion: true, phase: 'active' })
    expect(Math.abs(boxCenterX(minion.body) - boxCenterX(boss.body))).toBeLessThanOrEqual(BOSS_WIDTH / 2 + TILE + 4)
    let most = 0
    play(world, BOSS_SPAWN_EVERY * (BOSS_MINIONS_MAX + 2), () => { most = Math.max(most, minions(world).length) })
    expect(most).toBe(BOSS_MINIONS_MAX)
    expect(world.enemies.filter(enemy => enemy.minion)).toHaveLength(BOSS_MINIONS_MAX)
  })

  it('a minion is an ordinary moth a bubble can catch', () => {
    const world = makeWorld()
    flyingBoss(world)
    until(world, () => minions(world).length > 0)
    const [minion] = minions(world)
    const bubble = bubbleAt(world, boxCenterX(minion.body), boxCenterY(minion.body))
    trapEnemy(world, minion, bubble)
    expect(minion.phase).toBe('trapped')
  })

  it('a minion appears clear of solid blocks even when the wax moth is over one', () => {
    const map = room({ 6: line({ 15: '@' }), 8: line({ 12: '########' }), 9: line({ 12: '########' }), 24: line({ 2: '1' }) })
    const world = makeWorld({ map })
    const boss = flyingBoss(world)
    boss.body.x = 16 * TILE - BOSS_WIDTH / 2
    boss.body.y = 8 * TILE + TILE - BOSS_HEIGHT / 2
    boss.spawnTimer = STEP / 2
    boss.stormTimer = BOSS_STORM_EVERY
    expect(world.terrain.overlapsSolid(boss.body)).toBe(true)
    updateBoss(world, STEP)
    const [minion] = minions(world)
    expect(minion).toBeDefined()
    expect(world.terrain.overlapsSolid(minion.body)).toBe(false)
  })
})

// ── damage, dying and rewards ────────────────────────────────────────────

function bubbleAt(world: World, x: number, y: number): BubbleState {
  const bubble: BubbleState = {
    id: nextEntityId(world), x, y, vx: SHOT_SPEED, vy: 0, phase: 'shot', phaseTime: 0, age: 0, life: BUBBLE_LIFE,
    owner: 0, cargo: { type: 'empty' }, trapped: 0, chainId: 0, poppedBy: -1, popDelay: 0,
    escapeAt: ESCAPE_TIME, shotSpeed: SHOT_SPEED, shotTime: SHOT_TIME, shotAngle: 0, bossShot: true, squash: 0, rising: false,
    trapHold: 1,
  }
  world.bubbles.push(bubble)
  return bubble
}

describe('damage', () => {
  it('a hit while flying costs one health, flashes, scores the bee and says so', () => {
    const bees = [bee(0, 2, 24)]
    const world = makeWorld({ bees })
    const boss = flyingBoss(world)
    damageBoss(world, 0, 250, 90)
    expect(boss.hp).toBe(BOSS_HP - 1)
    expect(boss.flash).toBe(BOSS_FLASH)
    expect(bees[0].score).toBe(BOSS_HIT_SCORE)
    expect(eventsOf(world, 'boss-hit')).toEqual([{ type: 'boss-hit', hp: BOSS_HP - 1, x: 250, y: 90 }])
    play(world, BOSS_FLASH + STEP)
    expect(boss.flash).toBe(0)
    damageBoss(world, -1, 250, 90)
    expect(boss.hp).toBe(BOSS_HP - 2)
    expect(bees[0].score).toBe(BOSS_HIT_SCORE)
  })

  it('counts while telegraphing, but not while entering, dying or beaten', () => {
    const world = makeWorld()
    const entering = createBoss(world)
    hit(world, 3)
    expect(entering.hp).toBe(BOSS_HP)
    const other = makeWorld()
    const boss = flyingBoss(other)
    until(other, () => boss.phase === 'telegraph')
    hit(other, 1)
    expect(boss.hp).toBe(BOSS_HP - 1)
    hit(other, BOSS_HP - 1)
    expect(boss.phase).toBe('dying')
    expect(bossCanHurt(boss)).toBe(false)
    const hits = eventsOf(other, 'boss-hit').length
    hit(other, 2)
    expect(eventsOf(other, 'boss-hit')).toHaveLength(hits)
    expect(boss.hp).toBe(0)
    play(other, BOSS_DYING_TIME + STEP)
    hit(other, 1)
    expect(eventsOf(other, 'boss-hit')).toHaveLength(hits)
  })
})

describe('dying and defeat', () => {
  it('at no health its minions are defeated for no bee, its scales vanish, and it falls to the floor', () => {
    const bees = [bee(0, 2, 24)]
    const world = makeWorld({ bees })
    const boss = flyingBoss(world)
    until(world, () => minions(world).length >= 2)
    const [caught, free] = minions(world)
    const bubble = bubbleAt(world, boxCenterX(caught.body), boxCenterY(caught.body))
    trapEnemy(world, caught, bubble)
    until(world, () => scales(world).length > 0)
    fireStinger(world, 100, 100, 1)
    const score = bees[0].score
    hit(world, BOSS_HP, -1)
    expect(boss).toMatchObject({ phase: 'dying', hp: 0, vx: 0 })
    expect(caught.phase).toBe('defeated')
    expect(free.phase).toBe('defeated')
    expect(caught.defeatedBy).toBe(-1)
    expect([caught.chain, free.chain].sort()).toEqual([1, 2])
    expect(bubble.cargo).toEqual({ type: 'empty' })
    expect(scales(world)).toHaveLength(0)
    expect(world.projectiles.filter(projectile => projectile.kind === 'stinger')).toHaveLength(1)
    expect(bees[0].score).toBe(score)
    expect(bossDefeated(world)).toBe(false)
    play(world, BOSS_DYING_TIME - 0.2)
    expect(boxBottom(boss.body)).toBe(FLOOR_ROW * TILE)
    expect(boss.defeated).toBe(false)
    expect(minions(world)).toHaveLength(0)
  })

  it('after BOSS_DYING_TIME it is beaten: every bee still in the game scores, and it leaves a crown cake', () => {
    const out = bee(1, 28, 24)
    out.phase = 'out'
    const bees = [bee(0, 2, 24), out]
    const world = makeWorld({ bees })
    const boss = flyingBoss(world)
    hit(world, BOSS_HP)
    const scored = bees[0].score
    const dying = until(world, () => boss.defeated)
    expect(dying).toBeCloseTo(BOSS_DYING_TIME, 1)
    expect(bossDefeated(world)).toBe(true)
    expect(world.boss).toBe(boss)
    expect(bossCanHurt(boss)).toBe(false)
    expect(bees[0].score - scored).toBe(BOSS_DEFEAT_SCORE)
    expect(out.score).toBe(0)
    expect(eventsOf(world, 'boss-defeated')).toEqual([{ type: 'boss-defeated', x: boxCenterX(boss.body), y: boxCenterY(boss.body) }])
    const cakes = world.items.filter(item => item.treat === 'crown-cake')
    expect(cakes).toHaveLength(1)
    expect(boxCenterX(cakes[0].body)).toBeCloseTo(boxCenterX(boss.body))
    expect(boxBottom(cakes[0].body)).toBe(FLOOR_ROW * TILE)
    const body = { ...boss.body }
    play(world, 2)
    expect(boss.body).toEqual(body)
    expect(eventsOf(world, 'boss-defeated')).toHaveLength(1)
    expect(world.items.filter(item => item.treat === 'crown-cake')).toHaveLength(1)
  })

  it('the crown cake is lifted clear of a solid block under the wax moth', () => {
    const map = room({ 6: line({ 15: '@' }), 23: line({ 14: '####' }), 24: line({ 2: '1', 14: '####' }) })
    const world = makeWorld({ map })
    const boss = flyingBoss(world)
    boss.body.x = 16 * TILE - BOSS_WIDTH / 2
    hit(world, BOSS_HP)
    until(world, () => boss.defeated)
    const [cake] = world.items.filter(item => item.treat === 'crown-cake')
    expect(world.terrain.overlapsSolid(cake.body)).toBe(false)
    expect(boxBottom(cake.body)).toBe(23 * TILE)
  })

  it('bossDefeated and bossCanHurt answer for a round with no boss', () => {
    const world = makeWorld({ map: room({ 24: line({ 2: '1' }) }) })
    expect(world.boss).toBeNull()
    expect(bossDefeated(world)).toBe(false)
    expect(bossCanHurt(null)).toBe(false)
    updateBoss(world, STEP)
    damageBoss(world, 0, 0, 0)
    expect(world.events).toHaveLength(0)
  })
})

// ── soak ─────────────────────────────────────────────────────────────────

describe('soak', () => {
  for (const lap of [1, 2]) {
    it(`a whole fight keeps the wax moth in its bounds and its minions out of the blocks (lap ${lap})`, () => {
      const world = makeWorld({ lap, seed: 40 + lap })
      const boss = flyingBoss(world)
      const aim = new Random(7 + lap)
      let storms = 0
      let step = 0
      const fail = (what: string): never => { throw new Error(`${what} at t=${world.playTime.toFixed(3)} (${boss.phase})`) }
      play(world, 120, () => {
        step++
        if (step % 45 === 0 && aim.chance(0.5)) hit(world, 1, 0)
        storms += eventsOf(world, 'boss-storm').length
        world.events.length = 0
        const { body } = boss
        if (![body.x, body.y, boss.vx, boss.vy].every(Number.isFinite)) fail('the wax moth is not finite')
        if (body.x < TILE || boxRight(body) > WORLD_WIDTH - TILE) fail('the wax moth is past a wall')
        if (body.y < 0 || boxBottom(body) > FLOOR_ROW * TILE) fail('the wax moth is above the lid or below the floor')
        if (minions(world).length > BOSS_MINIONS_MAX) fail('too many minions')
        for (const enemy of world.enemies) {
          const at = enemy.body
          if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) fail('a minion is not finite')
          if (at.x < 0 || boxRight(at) > WORLD_WIDTH || at.y < -at.h || at.y > WORLD_HEIGHT) fail('a minion left the screen')
          if (enemy.phase === 'active' && world.terrain.overlapsSolid(at)) fail('a minion is inside a solid block')
        }
      })
      expect(storms).toBeGreaterThan(5)
      expect(boss.hp).toBeLessThan(boss.maxHp)
      if (boss.hp > 0) {
        hit(world, boss.hp)
        until(world, () => boss.defeated)
      }
      expect(bossDefeated(world)).toBe(true)
      expect(world.items.filter(item => item.treat === 'crown-cake')).toHaveLength(1)
    })
  }
})

// ── every boss by level and lap (§1.65) ──────────────────────────────────

/** A boss of `kind` in the boss room, on `lap`, at `difficulty`. */
function kindWorld(kind: BossKind, lap: number, difficulty: Difficulty): World {
  return createWorld({
    index: 0, definition: { ...definitionOf(BOSS_ROUND), bossKind: kind }, lap, seed: 5, players: [bee(0, 2, 24)], difficulty,
  })
}

const healthOf = (kind: BossKind, lap: number, difficulty: Difficulty, appearance: BossAppearance): number =>
  createBoss(kindWorld(kind, lap, difficulty), appearance).maxHp

/** The rows of §1.65's table: the row's own health (null: BOSS_HP_OF), then
 *  lap 1 closer and wanderer at Easy and at Normal (Hard and Extreme the
 *  same), then lap 3's closer at Easy and at Normal. A wanderer of null is
 *  a row the table gives no wanderer. */
const TABLE: readonly {
  readonly kind: BossKind; readonly health: number | null
  readonly easy: readonly [number, number | null]; readonly normal: readonly [number, number | null]
  readonly lap3: readonly [number, number] | null
}[] = [
  { kind: 'stag-beetle', health: null, easy: [12, 6], normal: [14, 7], lap3: [20, 24] },
  { kind: 'caterpillar', health: null, easy: [13, 7], normal: [16, 8], lap3: [13, 16] },
  { kind: 'wax-moth', health: 18, easy: [15, 8], normal: [18, 9], lap3: [23, 28] },
  { kind: 'bullfrog', health: null, easy: [16, null], normal: [20, null], lap3: [24, 30] },
  { kind: 'mantis', health: null, easy: [18, null], normal: [22, null], lap3: [26, 32] },
  { kind: 'orb-spider', health: null, easy: [20, null], normal: [24, null], lap3: [28, 34] },
  { kind: 'storm-cloud', health: null, easy: [21, null], normal: [26, null], lap3: [29, 36] },
  { kind: 'japanese-hornet', health: null, easy: [48, null], normal: [60, null], lap3: [64, 80] },
  // Flat mode's wax moth: the moth with no row (BOSS_HP).
  { kind: 'wax-moth', health: null, easy: [32, null], normal: [40, null], lap3: null },
]

describe('every boss by level and lap', () => {
  it('the table covers every boss kind', () => {
    expect(new Set(TABLE.map(row => row.kind))).toEqual(new Set(BOSS_KINDS))
  })

  it('lap 1 and lap 3: Easy weaker, Normal, Hard and Extreme alike, closer and wanderer', () => {
    for (const row of TABLE) {
      const closer: BossAppearance = { health: row.health, wandering: false }
      const wanderer: BossAppearance = { health: row.health, wandering: true }
      const label = `${row.kind} (${row.health ?? 'no row'})`
      for (const difficulty of DIFFICULTIES) {
        const [full, wander] = difficulty === 'easy' ? row.easy : row.normal
        expect(healthOf(row.kind, 1, difficulty, closer), `${label} lap 1 ${difficulty}`).toBe(full)
        if (wander !== null) expect(healthOf(row.kind, 1, difficulty, wanderer), `${label} wanderer ${difficulty}`).toBe(wander)
        if (row.lap3) {
          expect(healthOf(row.kind, 3, difficulty, closer), `${label} lap 3 ${difficulty}`).toBe(difficulty === 'easy' ? row.lap3[0] : row.lap3[1])
        }
      }
    }
  })

  it('a wanderer takes MID_BOSS_HEALTH_SHARE of the level\'s full health, rounded up, at least 1', () => {
    for (const kind of BOSS_KINDS) {
      for (const lap of [1, 2, 3, 6]) {
        for (const difficulty of DIFFICULTIES) {
          for (const health of [null, 1, 18]) {
            const full = healthOf(kind, lap, difficulty, { health, wandering: false })
            const wander = healthOf(kind, lap, difficulty, { health, wandering: true })
            expect(wander, `${kind} ${health} lap ${lap} ${difficulty}`).toBe(Math.max(1, Math.ceil(full * MID_BOSS_HEALTH_SHARE)))
          }
        }
      }
    }
  })

  it('the moth row stays below the bullfrog at every level on laps 1 to 6', () => {
    for (const difficulty of DIFFICULTIES) {
      for (let lap = 1; lap <= 6; lap++) {
        for (const wandering of [false, true]) {
          const moth = healthOf('wax-moth', lap, difficulty, { health: 18, wandering })
          const frog = healthOf('bullfrog', lap, difficulty, { health: null, wandering })
          if (wandering) expect(moth, `wandering lap ${lap} ${difficulty}`).toBeLessThanOrEqual(frog)
          else expect(moth, `lap ${lap} ${difficulty}`).toBeLessThan(frog)
        }
      }
    }
  })

  it('no enemy stinger or web outlives a boss that is not the wax moth; the moth leaves them be', () => {
    for (const kind of BOSS_KINDS) {
      const world = kindWorld(kind, 1, 'normal')
      const boss = createBoss(world)
      for (let i = 0; !bossCanHurt(boss); i++) {
        check(i < 2000, `${kind} never came in`)
        world.time += STEP
        world.playTime += STEP
        updateBoss(world, STEP)
      }
      world.projectiles = world.projectiles.filter(projectile => projectile.kind === 'scale')
      fireEnemyStinger(world, 100, 100, 50, 0)
      fireWeb(world, 120, 100, 50, 0)
      const shots = structuredClone(world.projectiles.filter(projectile => projectile.kind === 'stinger' || projectile.kind === 'web'))
      expect(shots, kind).toHaveLength(2)
      while (boss.hp > 0) damageBoss(world, -1, 0, 0)
      const left = world.projectiles.filter(projectile => projectile.kind === 'stinger' || projectile.kind === 'web')
      if (kind === 'wax-moth') expect(left, kind).toEqual(shots)
      else expect(left, kind).toEqual([])
    }
  })
})
