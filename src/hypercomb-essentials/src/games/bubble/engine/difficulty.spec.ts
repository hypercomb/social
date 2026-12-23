// games/bubble/engine/difficulty.spec.ts
//
// THE LEVEL CHANGES THE DANGER, NEVER THE GAME. Each read of the DIFFICULTY
// table is pinned at its site: a pest's pace, the hurry, the nap, the maze
// clock, a boss's health and waits; at Extreme the pests' waits and sight,
// the shots at the bees, the volleys, the specials and the powered defeat.
// Normal is the game with no level at all, and the moves a bee makes are the
// same at every level.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CAMPAIGN } from '../rounds/campaign.js'
import type { BossKind, EnemyKind, RoundDefinition } from '../rounds/round-format.js'
import { WORLD_IDS } from '../rounds/round-format.js'
import { arenaMaze, arenaRound, arenaWorld, held } from './arena.test.js'
import { createBoss } from './boss.js'
import { bossShots, bossWait } from './boss-kit.js'
import { blowBubble, popBubble, updateBubbles } from './bubbles.js'
import type { CampaignPlan, PlannedRound, PlannedWorld } from './campaign-plan.js'
import { layOutCampaign } from './campaign-plan.js'
import {
  ANT_JUMP_COOLDOWN, BEE_STINGER_SPEED, BEETLE_AIM_TIME, BEETLE_REST_TIME, BOSS_STORM_EVERY, DIFFICULTY, DIFFICULTY_EASE,
  ESCAPE_TIME, EXTREME_FIRST_SPECIAL, EXTREME_TEMPO, GIANT_HORNET_ESCAPE_TIME, HORNET_AIM_TIME, HORNET_ANGRY_COOLDOWN,
  HORNET_FIRE_COOLDOWN, HURRY_BASE, HURRY_FLOOR, HURRY_MAX, HURRY_PER_ENEMY, LAP_HURRY_STEP, PERK_STAGES, RANGE_STOPS,
  SPARK_SPEED, SPECIAL_EVERY, STEP, STINGER_SPEED, STIR_NAP_FLOOR, STIR_NAP_OF, TILE, WAX_SHIELD_TREAT_STEPS,
} from './constants.js'
import { createEnemy, enemySpeed, stunEnemies, trapEnemy, updateEnemies } from './enemies.js'
import { BubbleGame } from './game.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { resolveInteractions } from './interactions.js'
import { collectItem, defeatScore, dropDefeatTreat, treatForChain } from './items.js'
import { placeMazeBees, updateMaze } from './maze.js'
import { createPlayer, placePlayerAtStart, updatePlayer } from './player.js'
import { fireBeeStinger, firePollenBurst, fireSpark, fireStinger, fireWeb, releaseScales, startFlood, updateFloods, updateProjectiles } from './projectiles.js'
import type { Difficulty, EnemyState, ItemEffect, PlannedItem, PlayerInput, PlayerState, ProjectileKind, SectionLayout, World } from './types.js'
import { DIFFICULTIES, defaultBeeSettings, newRun } from './types.js'
import { createWorld, hurryTime, startChain, trapTimeOf } from './world.js'

const ENGINE = dirname(fileURLToPath(import.meta.url))

/** A normal arena with its bee, at a level. */
function levelWorld(difficulty: Difficulty, extra: Partial<RoundDefinition> = {}, lap = 1): { world: World; bee: PlayerState } {
  const { world, players } = arenaWorld(arenaRound({}, extra), 1, 1, difficulty)
  if (lap !== 1) (world as { lap: number }).lap = lap
  return { world, bee: players[0] }
}

/** An active pest standing on the floor at a column, facing `facing`. */
function pestOnFloor(world: World, kind: EnemyKind, col: number, facing: 1 | -1 = 1): EnemyState {
  const pest = createEnemy(world, kind, (col + 0.5) * TILE, (world.terrain.height / TILE - 1) * TILE, facing, { entering: false })
  world.playTime = 1
  return pest
}

/** Steps a pest alone until `done` holds (at most `most` steps), and returns the steps taken. */
function stepPestUntil(world: World, done: () => boolean, most = 600): number {
  for (let step = 1; step <= most; step++) {
    world.time += STEP
    updateEnemies(world, STEP)
    if (done()) return step
  }
  return Infinity
}

/** A bee stood still on the arena floor `tiles` tiles to the right of a column's centre. */
function beeAt(bee: PlayerState, col: number, tiles: number): void {
  bee.body.x = (col + 0.5 + tiles) * TILE - bee.body.w / 2
  bee.vx = 0
  bee.vy = 0
}

// ── the reads ────────────────────────────────────────────────────────────

describe('the pest\'s pace', () => {
  it('walks Hard\'s first lap as Normal\'s second, Extreme\'s as Normal\'s third, and Easy at four fifths', () => {
    for (const kind of ['ant', 'beetle', 'hornet', 'hopper'] as const) {
      const speedAt = (difficulty: Difficulty, lap: number): number => {
        const { world } = levelWorld(difficulty, {}, lap)
        return enemySpeed(world, pestOnFloor(world, kind, 10))
      }
      expect(speedAt('hard', 1), kind).toBe(speedAt('normal', 2))
      expect(speedAt('extreme', 1), kind).toBe(speedAt('normal', 3))
      expect(speedAt('easy', 1), kind).toBe(speedAt('normal', 1) * DIFFICULTY.easy.pestPace)
    }
  })
})

describe('the hurry', () => {
  const six = arenaRound({ 20: '.a.a.a.a.a.a..................' })

  it('gives a six-pest round 55, 44 and 35.2 s on lap 1, and Extreme 28.16 s', () => {
    expect(hurryTime(six, 6, 1, 'easy')).toBeCloseTo(55)
    expect(hurryTime(six, 6, 1, 'normal')).toBeCloseTo(44)
    expect(hurryTime(six, 6, 1, 'hard')).toBeCloseTo(35.2)
    expect(hurryTime(six, 6, 1, 'extreme')).toBeCloseTo(28.16)
  })

  it('is today\'s at Normal on every lap, and floors Hard from lap 3 and Extreme from lap 2', () => {
    const base = Math.min(HURRY_MAX, HURRY_BASE + HURRY_PER_ENEMY * 6)
    for (let lap = 1; lap <= 6; lap++) {
      expect(hurryTime(six, 6, lap, 'normal')).toBe(base * Math.max(HURRY_FLOOR, 1 - LAP_HURRY_STEP * (lap - 1)))
      expect(hurryTime(six, 6, lap)).toBe(hurryTime(six, 6, lap, 'normal'))
    }
    for (const lap of [3, 6]) expect(hurryTime(six, 6, lap, 'hard')).toBe(HURRY_FLOOR * base)
    for (let lap = 2; lap <= 6; lap++) expect(hurryTime(six, 6, lap, 'extreme')).toBe(HURRY_FLOOR * base)
  })
})

describe('the nap', () => {
  /** A pest of `kind` trapped in a fresh bubble at a level: its bubble's escapeAt. */
  function napOf(kind: EnemyKind, difficulty: Difficulty): number {
    const { world, bee } = levelWorld(difficulty)
    const pest = pestOnFloor(world, kind, 20)
    const bubble = blowBubble(world, bee)
    trapEnemy(world, pest, bubble)
    return bubble.escapeAt
  }

  it('keeps a trapped pest 11.25, 9 and 7.2 s, a giant hornet 5.625, 4.5 and 3.6 s', () => {
    expect([napOf('ant', 'easy'), napOf('ant', 'normal'), napOf('ant', 'hard')]).toEqual([11.25, 9, 7.2].map(at => expect.closeTo(at)))
    expect([napOf('giant-hornet', 'easy'), napOf('giant-hornet', 'normal'), napOf('giant-hornet', 'hard')])
      .toEqual([5.625, 4.5, 3.6].map(at => expect.closeTo(at)))
    expect(napOf('ant', 'normal')).toBe(ESCAPE_TIME)
    expect(napOf('giant-hornet', 'normal')).toBe(GIANT_HORNET_ESCAPE_TIME)
  })

  it('keeps Extreme\'s nap Hard\'s for every kind', () => {
    for (const kind of ['ant', 'beetle', 'hornet', 'hopper', 'moth', 'wasp', 'spider', 'giant-hornet'] as const) {
      expect(napOf(kind, 'extreme'), kind).toBe(napOf(kind, 'hard'))
    }
  })

  it('never stirs a nap at Extreme below the floor', () => {
    for (let stage = 1; stage <= PERK_STAGES; stage++) {
      const { world } = levelWorld('extreme')
      world.stir = stage
      for (const kind of ['ant', 'giant-hornet'] as const) {
        expect(trapTimeOf(world, kind, 1), `${kind} ${stage}`).toBeGreaterThanOrEqual(STIR_NAP_FLOOR)
        expect(trapTimeOf(world, kind, 1)).toBe(Math.max(STIR_NAP_FLOOR, trapTimeOf({ ...world, stir: 0 }, kind, 1) * STIR_NAP_OF[stage]))
      }
    }
  })
})

describe('the maze clock', () => {
  const MAP = ['.....', '.@..~', '.....', '..~.$', '~....']

  it('runs 56.25, 45 and 36 s, and Extreme as Hard', () => {
    const clock = (difficulty: Difficulty): number => arenaMaze(MAP, { clock: 45, difficulty }).maze.clock
    expect([clock('easy'), clock('normal'), clock('hard'), clock('extreme')]).toEqual([56.25, 45, 36, 36].map(at => expect.closeTo(at)))
  })

  it('plays the same maze at Extreme as at Hard, step for step', () => {
    const extreme = arenaMaze(MAP, { clock: 45, difficulty: 'extreme' })
    const hard = arenaMaze(MAP, { clock: 45, difficulty: 'hard' })
    const keys: Partial<PlayerInput>[] = [{ right: true }, {}, { jump: true }, {}, { left: true }, { blow: true }]
    for (let step = 0; step < 600; step++) {
      const input = held(keys[Math.floor(step / 7) % keys.length])
      for (const arena of [extreme, hard]) {
        arena.world.time += STEP
        updateMaze(arena.world, arena.players.map(() => input), STEP)
      }
    }
    const { difficulty: _extreme, ...restExtreme } = extreme.world
    const { difficulty: _hard, ...restHard } = hard.world
    expect(restExtreme).toEqual(restHard)
    expect(extreme.maze).toEqual(hard.maze)
  })
})

describe('bosses', () => {
  it('Easy\'s four-fifths health rounds up as a whole-number fifth would', () => {
    for (let health = 1; health <= 100_000; health++) {
      if (Math.ceil(health * DIFFICULTY.easy.bossHealth) !== Math.ceil(4 * health / 5)) {
        expect(health).toBe('rounded as four fifths')
      }
    }
  })

  it('waits ×1.25 on Easy, ×1 on Normal, ×0.8 on Hard and ×0.64 on Extreme, the moth\'s first storm too', () => {
    const factors: Readonly<Record<Difficulty, number>> = { easy: 1.25, normal: 1, hard: 0.8, extreme: 0.64 }
    const mothOn = (difficulty: Difficulty): number => {
      const { world } = arenaWorld(arenaRound({ 8: `${'.'.repeat(14)}@${'.'.repeat(15)}` }, { kind: 'boss', bossKind: 'wax-moth' as BossKind }), 1, 1, difficulty)
      return createBoss(world).stormTimer
    }
    for (const difficulty of DIFFICULTIES) {
      const { world } = levelWorld(difficulty)
      expect(bossWait(world, 4), difficulty).toBeCloseTo(4 * factors[difficulty])
      expect(mothOn(difficulty), difficulty).toBeCloseTo(BOSS_STORM_EVERY * factors[difficulty])
    }
    expect(mothOn('hard')).toBe(mothOn('normal') * DIFFICULTY.hard.bossTempo)
    expect(mothOn('extreme')).toBe(mothOn('normal') * EXTREME_TEMPO)
  })

  it('adds two shots to an Extreme volley of more than one, and none to a single shot', () => {
    for (const difficulty of DIFFICULTIES) {
      const { world } = levelWorld(difficulty)
      expect(bossShots(world, 3), difficulty).toBe(difficulty === 'extreme' ? 5 : 3)
      expect(bossShots(world, 1), difficulty).toBe(1)
    }
  })
})

describe('the task cards', () => {
  it('task-fit.ts names no level', () => {
    const text = readFileSync(join(ENGINE, 'task-fit.ts'), 'utf8')
    expect(text).not.toMatch(/DIFFICULTY|difficulty|\bExtreme\b|\bHard\b|\bEasy\b/)
  })
})

describe('the wing bar at the start', () => {
  it('preserves the same remaining fuel at a round start and in a maze', () => {
    const { world, bee } = levelWorld('normal')
    bee.wing = 0.3
    placePlayerAtStart(world, bee)
    expect(bee.wing).toBe(0.3)
    const maze = arenaMaze(['.....', '.@..~', '.....', '..~.$', '~....'])
    maze.players[0].wing = 0.3
    placeMazeBees(maze.world)
    expect(maze.players[0].wing).toBe(0.3)
  })
})

// ── Extreme's pests ──────────────────────────────────────────────────────

describe('pest waits at Extreme', () => {
  /** A hornet facing a bee 5 tiles off on the floor: its cooldown just after its shot, and the steps of its aim. */
  function hornetShot(difficulty: Difficulty, angry: boolean): { cooldown: number; aimSteps: number } {
    const { world, bee } = levelWorld(difficulty)
    const hornet = pestOnFloor(world, 'hornet', 8, 1)
    hornet.angry = angry
    beeAt(bee, 8, 5)
    const aimStart = stepPestUntil(world, () => hornet.action === 'aim')
    const fired = stepPestUntil(world, () => world.projectiles.length > 0)
    expect(aimStart).toBe(1)
    return { cooldown: hornet.cooldown, aimSteps: fired }
  }

  it('a hornet waits HORNET_FIRE_COOLDOWN × EXTREME_TEMPO between shots at Extreme, angry too, and aims as long', () => {
    const aim = hornetShot('normal', false).aimSteps
    for (const difficulty of DIFFICULTIES) {
      for (const angry of [false, true]) {
        const shot = hornetShot(difficulty, angry)
        const wait = angry ? HORNET_ANGRY_COOLDOWN : HORNET_FIRE_COOLDOWN
        expect(shot.cooldown, `${difficulty} angry ${angry}`).toBe(difficulty === 'extreme' ? wait * EXTREME_TEMPO : wait)
        expect(shot.aimSteps).toBe(aim)
      }
    }
    let left = HORNET_AIM_TIME
    let steps = 0
    while (left > 0) { left -= STEP; steps++ }
    expect(aim).toBe(steps)
  })

  it('a beetle rests shorter after a charge at Extreme, and aims as long', () => {
    for (const difficulty of DIFFICULTIES) {
      const { world, bee } = levelWorld(difficulty)
      const beetle = pestOnFloor(world, 'beetle', 8, 1)
      beeAt(bee, 8, 5)
      stepPestUntil(world, () => beetle.action === 'aim')
      expect(beetle.actionTime, difficulty).toBe(BEETLE_AIM_TIME)
      beetle.action = 'charge'
      beetle.actionTime = STEP / 2
      stepPestUntil(world, () => beetle.action === 'rest', 1)
      expect(beetle.actionTime, difficulty).toBe(BEETLE_REST_TIME * DIFFICULTY[difficulty].pestTempo)
    }
  })

  it('an ant waits shorter between jumps at Extreme', () => {
    for (const difficulty of DIFFICULTIES) {
      const { world, bee } = levelWorld(difficulty, { map: arenaRound({ 22: '==============================' }).map })
      const ant = pestOnFloor(world, 'ant', 10, 1)
      bee.body.y = 22 * TILE - bee.body.h
      bee.grounded = true
      beeAt(bee, 10, 0)
      expect(stepPestUntil(world, () => ant.action === 'jump', 120), difficulty).toBeLessThan(Infinity)
      expect(ant.cooldown, difficulty).toBe(ANT_JUMP_COOLDOWN * DIFFICULTY[difficulty].pestTempo)
    }
  })

  it('a hopper\'s waits are the same at every level on the same seed', () => {
    const waits = (difficulty: Difficulty): number[] => {
      const { world } = levelWorld(difficulty)
      const hopper = pestOnFloor(world, 'hopper', 12, 1)
      const seen = [hopper.actionTime]
      let wasGrounded = hopper.grounded
      for (let step = 0; step < 600 && seen.length < 4; step++) {
        updateEnemies(world, STEP)
        if (hopper.grounded && !wasGrounded) seen.push(hopper.actionTime)
        wasGrounded = hopper.grounded
      }
      return seen
    }
    const normal = waits('normal')
    expect(normal.length).toBeGreaterThan(1)
    for (const difficulty of DIFFICULTIES) expect(waits(difficulty), difficulty).toEqual(normal)
  })
})

describe('pest sight at Extreme', () => {
  it('a hornet sees a bee 14 tiles ahead at Extreme, not at Normal', () => {
    for (const difficulty of ['normal', 'extreme'] as const) {
      const { world, bee } = levelWorld(difficulty)
      const hornet = pestOnFloor(world, 'hornet', 4, 1)
      beeAt(bee, 4, 14)
      stepPestUntil(world, () => true, 1)
      expect(hornet.action === 'aim', difficulty).toBe(difficulty === 'extreme')
    }
  })

  it('a spider dropping past a bee on its level 3.5 tiles off stops to hang at Extreme, not at Normal', () => {
    for (const difficulty of ['normal', 'extreme'] as const) {
      const { world, bee } = levelWorld(difficulty)
      const spider = createEnemy(world, 'spider', 10.5 * TILE, 4 * TILE, 1, { entering: false })
      world.playTime = 1
      beeAt(bee, 10, 3.5)
      spider.action = 'drop'
      spider.body.y = bee.body.y + bee.body.h - spider.body.h - 4
      spider.anchor.y = spider.body.y - 2 * TILE
      stepPestUntil(world, () => true, 1)
      expect((spider.action as string) === 'hang', difficulty).toBe(difficulty === 'extreme')
    }
  })
})

describe('shots at the bees at Extreme', () => {
  /** The speed of each kind of shot launched at a level. */
  function speeds(difficulty: Difficulty): Readonly<Record<ProjectileKind, number>> {
    const { world } = levelWorld(difficulty)
    const speedOf = (projectile: { vx: number; vy: number }): number => Math.hypot(projectile.vx, projectile.vy)
    return {
      stinger: speedOf(fireStinger(world, 100, 100, 1)),
      scale: speedOf(releaseScales(world, 100, 100)[0]),
      web: speedOf(fireWeb(world, 100, 100, 120, 0)),
      spark: speedOf(fireSpark(world, 100, 100, SPARK_SPEED, 0, 0, 1)),
      'bee-stinger': speedOf(fireBeeStinger(world, 100, 100, 1, 0, 1)),
      pollen: speedOf(firePollenBurst(world, 100, 100, 0, 1)[0]),
    }
  }

  it('a pest\'s stinger, a scale and a web fly a quarter faster; a bee\'s stinger and a spark never change', () => {
    const normal = speeds('normal')
    const extreme = speeds('extreme')
    expect(extreme.stinger).toBe(STINGER_SPEED * DIFFICULTY_EASE)
    expect(extreme.scale).toBeCloseTo(normal.scale * 1.25)
    expect(extreme.web).toBeCloseTo(normal.web * 1.25)
    expect(extreme.spark).toBe(normal.spark)
    expect(extreme['bee-stinger']).toBe(BEE_STINGER_SPEED)
    for (const kind of Object.keys(normal) as ProjectileKind[]) {
      const pace = DIFFICULTY.extreme.shotPace
      expect(extreme[kind] === normal[kind], kind).toBe(pace === 1 || !(kind === 'stinger' || kind === 'scale' || kind === 'web'))
    }
  })
})

// ── the powered defeat ───────────────────────────────────────────────────

type Way = 'bee stinger' | 'spark' | 'flood' | 'stunned touch' | 'shield touch'
const WAYS: readonly Way[] = ['bee stinger', 'spark', 'flood', 'stunned touch', 'shield touch']

/** A pest beaten one of the five ways a bee beats a pest without a pop,
 *  through resolveInteractions, at a level: the pest, the bee, its event and
 *  the score the bee had before. */
function beatenBy(way: Way, difficulty: Difficulty): { pest: EnemyState; bee: PlayerState; world: World; scoreBefore: number } {
  const { world, bee } = levelWorld(difficulty)
  bee.invulnerable = 0
  const pest = pestOnFloor(world, 'ant', 16, 1)
  const scoreBefore = bee.score
  const x = boxCenterX(pest.body)
  const y = boxCenterY(pest.body)
  switch (way) {
    case 'bee stinger': fireBeeStinger(world, x, y, 1, 0, startChain(world)); break
    case 'spark': fireSpark(world, x, y, 0, 0, 0, startChain(world)); break
    case 'flood': {
      startFlood(world, x, y - TILE, 1, 0, startChain(world))
      for (let step = 0; step < 120 && pest.phase !== 'defeated'; step++) {
        updateFloods(world, STEP)
        resolveInteractions(world)
      }
      return { pest, bee, world, scoreBefore }
    }
    case 'stunned touch':
      stunEnemies(world, startChain(world))
      bee.body.x = pest.body.x
      bee.body.y = pest.body.y + pest.body.h - bee.body.h
      break
    case 'shield touch':
      bee.shield = 1
      bee.body.x = pest.body.x
      bee.body.y = pest.body.y + pest.body.h - bee.body.h
      break
  }
  resolveInteractions(world)
  return { pest, bee, world, scoreBefore }
}

describe('a powered defeat at Extreme', () => {
  it('doubles the points, says ×2, and lands a treat two rungs dearer, each of the five ways', () => {
    for (const way of WAYS) {
      const { pest, bee, world, scoreBefore } = beatenBy(way, 'extreme')
      expect(pest.phase, way).toBe('defeated')
      expect(pest.powered, way).toBe(true)
      const defeat = world.events.find(event => event.type === 'defeat')
      expect(defeat, way).toMatchObject({ factor: 2, score: defeatScore(pest.chain) * 2 })
      expect(bee.score - scoreBefore, way).toBeGreaterThanOrEqual(defeatScore(pest.chain) * 2)
      expect(bee.honeyScore, way).toBe(bee.score)
      const treat = dropDefeatTreat(world, pest)
      const rungs = way === 'shield touch' ? Math.max(WAX_SHIELD_TREAT_STEPS, DIFFICULTY.extreme.poweredSteps) : DIFFICULTY.extreme.poweredSteps
      expect(treat.treat, way).toBe(treatForChain(pest.chain + rungs))
      const before = [bee.score, bee.honeyScore]
      collectItem(world, bee, treat)
      expect([bee.score - before[0], bee.honeyScore - before[1]], way).toEqual([treat.value, treat.value])
    }
  })

  it('at Normal and Hard the same five pay as today, with factor 1', () => {
    for (const difficulty of ['normal', 'hard'] as const) {
      for (const way of WAYS) {
        const { pest, bee, world, scoreBefore } = beatenBy(way, difficulty)
        const defeat = world.events.find(event => event.type === 'defeat')
        expect(defeat, `${difficulty} ${way}`).toMatchObject({ factor: 1, score: defeatScore(pest.chain) })
        expect(bee.score - scoreBefore).toBeGreaterThanOrEqual(defeatScore(pest.chain))
        expect(bee.honeyScore).toBe(bee.score)
        const rungs = way === 'shield touch' ? WAX_SHIELD_TREAT_STEPS : 0
        expect(dropDefeatTreat(world, pest).treat).toBe(treatForChain(pest.chain + rungs))
      }
    }
  })

  it('a pop is never powered, a fanned bubble\'s or a shielded bee\'s either', () => {
    for (const shielded of [false, true]) {
      for (const fanned of [false, true]) {
        const { world, bee } = levelWorld('extreme')
        if (shielded) bee.shield = 1
        const pest = pestOnFloor(world, 'ant', 20)
        if (fanned) { bee.powers.thistle = true; bee.grounded = false }
        blowBubble(world, bee)
        const bubble = world.bubbles[world.bubbles.length - 1]
        expect(world.bubbles.length > 1).toBe(fanned)
        trapEnemy(world, pest, bubble)
        popBubble(world, bubble, startChain(world), 0)
        const defeat = world.events.find(event => event.type === 'defeat')
        expect(defeat, `shielded ${shielded} fanned ${fanned}`).toMatchObject({ factor: 1, score: defeatScore(1) })
        expect(pest.powered).toBe(false)
        expect(dropDefeatTreat(world, pest).treat).toBe(treatForChain(1 + (shielded ? WAX_SHIELD_TREAT_STEPS : 0)))
      }
    }
  })

  it('a bee stinger no bee shot scores nothing and is not powered', () => {
    const { world } = levelWorld('extreme')
    const pest = pestOnFloor(world, 'ant', 16)
    fireBeeStinger(world, boxCenterX(pest.body), boxCenterY(pest.body), 1, -1, startChain(world))
    resolveInteractions(world)
    expect(pest.phase).toBe('defeated')
    expect(pest.powered).toBe(false)
    expect(world.events.find(event => event.type === 'defeat')).toMatchObject({ factor: 1, score: 0 })
    expect(dropDefeatTreat(world, pest).treat).toBe(treatForChain(pest.chain))
  })

  it('a shielded powered defeat climbs two rungs, not four; a powered sixth place lands the top of the ladder', () => {
    const { world, bee } = levelWorld('extreme')
    const pest = pestOnFloor(world, 'ant', 16)
    bee.shield = 1
    bee.body.x = pest.body.x
    bee.body.y = pest.body.y + pest.body.h - bee.body.h
    resolveInteractions(world)
    expect([pest.shielded, pest.powered]).toEqual([true, true])
    expect(dropDefeatTreat(world, pest).treat).toBe(treatForChain(pest.chain + WAX_SHIELD_TREAT_STEPS))
    const sixth = pestOnFloor(world, 'ant', 24)
    sixth.phase = 'defeated'
    sixth.chain = 6
    sixth.powered = true
    expect(dropDefeatTreat(world, sixth).treat).toBe('golden-pollen')
  })
})

describe('specials at Extreme', () => {
  it('the first rises at half the shortened wait, and every later one at the shortened wait', () => {
    const { world } = levelWorld('extreme', { special: 'stinger' })
    expect(world.specialTimer).toBeCloseTo(SPECIAL_EVERY * EXTREME_TEMPO * EXTREME_FIRST_SPECIAL)
    expect(levelWorld('normal', { special: 'stinger' }).world.specialTimer).toBe(SPECIAL_EVERY)
    const game = new BubbleGame({ rounds: [arenaRound({ 10: '..........a...................' }, { special: 'stinger' })] })
    game.start(1, 0, { difficulty: 'extreme' })
    let reset = false
    for (let step = 0; step < 2000 && !reset; step++) {
      const before = game.world.specialTimer
      game.step([held()])
      if (game.state === 'playing' && game.world.specialTimer > before) {
        reset = true
        expect(game.world.specialTimer).toBeCloseTo(SPECIAL_EVERY * EXTREME_TEMPO)
      }
    }
    expect(reset).toBe(true)
  })
})

// ── Normal is bit-identical, and play is level-blind ─────────────────────

/** A fixed script of presses: hops, walks, blows. */
function scripted(step: number, slot: number): PlayerInput {
  const phase = Math.floor((step + slot * 37) / 60) % 4
  return held({
    left: phase === 1, right: phase === 3, jump: step % 45 < 2, blow: step % 50 === slot * 7,
  })
}

describe('Normal is the game with no level', () => {
  it('a world made with no level and one made at Normal step to the same state, pests, shots and stuns included', () => {
    const round = arenaRound({
      10: '....h...................a.....', 16: '...........######.............', 22: '..b..........g.........p......',
    })
    const make = (level: Difficulty | undefined): World => {
      const players = [createPlayer(0), createPlayer(1)]
      const world = createWorld({ index: 0, definition: round, lap: 1, seed: 7, players, ...(level ? { difficulty: level } : {}) })
      for (const player of players) placePlayerAtStart(world, player)
      for (const placement of world.round.enemies) {
        createEnemy(world, placement.kind, (placement.col + 1) * TILE, (placement.row + 1) * TILE, placement.facing)
      }
      return world
    }
    const plain = make(undefined)
    const normal = make('normal')
    for (let step = 0; step < 600; step++) {
      for (const world of [plain, normal]) {
        world.time += STEP
        world.playTime += STEP
        world.players.forEach((player, slot) => updatePlayer(world, player, scripted(step, slot), STEP))
        updateEnemies(world, STEP)
        updateBubbles(world, STEP)
        updateProjectiles(world, STEP)
        if (step === 100) stunEnemies(world, startChain(world))
        if (step === 200) fireSpark(world, 200, 300, SPARK_SPEED, 0, 0, startChain(world))
        resolveInteractions(world)
      }
    }
    expect(normal).toEqual(plain)
  })
})

/** The first normal round of each world, still air, two tap bees, at a level. */
function tapWorld(round: RoundDefinition, difficulty: Difficulty, setUp?: (players: PlayerState[]) => void): World {
  const { weather: _still, ...calm } = round
  const players = [0, 1].map(slot => {
    const settings = defaultBeeSettings()
    settings.switches['high-jump'] = false
    return createPlayer(slot as 0 | 1, settings)
  })
  setUp?.(players)
  const world = createWorld({ index: 0, definition: calm, lap: 1, seed: 1, players, difficulty, run: newRun() })
  for (const player of players) placePlayerAtStart(world, player)
  return world
}

/** 600 steps of the tap script with no pests: the bees and the bubbles, and whether a flight was heard. */
function tapPlay(world: World): { players: PlayerState[]; bubbles: unknown; flew: boolean } {
  let flew = false
  for (let step = 0; step < 600; step++) {
    world.time += STEP
    world.playTime += STEP
    world.players.forEach((player, slot) => updatePlayer(world, player, scripted(step, slot), STEP))
    updateBubbles(world, STEP)
    flew ||= world.events.some(event => event.type === 'fly' || event.type === 'wing')
    world.events = []
  }
  return { players: world.players, bubbles: world.bubbles, flew }
}

describe('play is level-blind', () => {
  const firstOfEach = WORLD_IDS
    .map(id => CAMPAIGN.find(round => round.world === id && round.kind === 'normal'))
    .filter((round): round is RoundDefinition => round !== undefined)

  it('a bee\'s moves and bubbles are the same at Normal, Hard and Extreme in every world, with no flight', () => {
    expect(firstOfEach.length).toBeGreaterThan(1)
    for (const round of [...firstOfEach, { ...firstOfEach[0], id: 'held-2', hold: 2 }]) {
      const normal = tapPlay(tapWorld(round, 'normal'))
      expect(normal.flew, round.id).toBe(false)
      expect(normal.players.every(player => player.wing === 0)).toBe(true)
      for (const level of ['hard', 'extreme'] as const) {
        const other = tapPlay(tapWorld(round, level))
        expect(other.players, `${round.id} ${level}`).toEqual(normal.players)
        expect(other.bubbles, `${round.id} ${level}`).toEqual(normal.bubbles)
      }
    }
  })

  it('a bee at stage III of clover, mint, thistle and wings with a compass plays the same at every level', () => {
    const raised = (players: PlayerState[]): void => {
      for (const player of players) {
        for (const perk of ['clover', 'mint', 'thistle', 'wings'] as const) {
          player.powers[perk] = true
          player.perkStages[perk] = PERK_STAGES
        }
        player.compass = 'compass-row'
      }
    }
    const empty = arenaRound({ 18: '.......######.................' })
    const normal = tapPlay(tapWorld(empty, 'normal', raised))
    for (const level of DIFFICULTIES) {
      const other = tapPlay(tapWorld(empty, level, raised))
      expect(other.players, level).toEqual(normal.players)
      expect(other.bubbles, level).toEqual(normal.bubbles)
    }
  })

  it('a bee holding the reed at Long plays the same at every level', () => {
    const reed = (players: PlayerState[]): void => {
      for (const player of players) {
        player.powers['reed-pipe'] = true
        player.rangeStop = RANGE_STOPS - 1
      }
    }
    const empty = arenaRound()
    const normal = tapPlay(tapWorld(empty, 'normal', reed))
    for (const level of DIFFICULTIES) {
      const other = tapPlay(tapWorld(empty, level, reed))
      expect(other.players, level).toEqual(normal.players)
      expect(other.bubbles, level).toEqual(normal.bubbles)
    }
  })

  it('one seed lays the same holds, bells, compasses and reeds whatever the level', () => {
    // layOutCampaign takes no level at all; the game passes the same laid round at every level.
    expect(layOutCampaign.length).toBe(3)
    const layout: SectionLayout = {
      id: 'standard', name: 'Standard', slots: 20, fixed: [], tall: [10],
      easy: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], hard: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
      gate: null, challenge: null, wander: null, bonus: null, keepsakes: null, tasks: [],
    }
    const planned = (id: string): PlannedRound => ({ sig: id, definition: arenaRound({ 12: '..........a...................' }, { id, special: 'stinger' }) })
    const world = (index: number): PlannedWorld => ({
      id: `w${index}`, name: `World ${index}`, look: 'meadow', layout, fixed: {},
      easy: [planned(`e${index}a`), planned(`e${index}b`)], hard: [planned(`h${index}a`), planned(`h${index}b`)],
      bonus: [], gem: null, boss: null, maze: null, keepsakes: null, keepsakeNames: null, ladder: null, offers: [], tasks: [],
    })
    const row = (effect: ItemEffect): PlannedItem => ({ id: effect, name: effect, does: '', effect, look: effect, weight: 0 })
    const plan: CampaignPlan = { worlds: [world(0), world(1), world(2)], roaming: [], items: ['hushbell', 'waggle-compass', 'reed-pipe'].map(effect => row(effect as ItemEffect)) }
    const laid = layOutCampaign(plan, 11, 1)
    const dealt = laid.findIndex(round => round.passive !== null)
    expect(dealt).toBeGreaterThanOrEqual(0)
    const compasses = laid.flatMap((round, index) => (round.compass ? [index] : []))
    const reeds = laid.flatMap((round, index) => (round.reed ? [index] : []))
    expect(compasses).toHaveLength(3)
    expect(reeds).toHaveLength(6)
    const indices = [0, dealt, ...compasses, ...reeds]
    const firstRooms = DIFFICULTIES.map(level => indices.map(index => {
      const game = new BubbleGame({ rounds: CAMPAIGN })
      game.start(1, index, { seed: 11, plan, difficulty: level })
      const { trapHold, passiveDue, compassDue, reedDue } = game.world
      return { trapHold, passiveDue, compassDue, reedDue, sig: game.world.definition.id }
    }))
    for (const rooms of firstRooms) expect(rooms).toEqual(firstRooms[1])
    for (const rooms of firstRooms) {
      expect(rooms[1].passiveDue).not.toBeNull()
      compasses.forEach((_, i) => expect(rooms[2 + i].compassDue).not.toBeNull())
      reeds.forEach((_, i) => expect(rooms[2 + compasses.length + i].reedDue).not.toBeNull())
    }
  })
})
