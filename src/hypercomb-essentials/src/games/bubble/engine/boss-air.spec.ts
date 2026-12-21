// games/bubble/engine/boss-air.spec.ts
//
// The bosses of the air and the silk: the orb spider, the storm cloud and the
// giant Japanese hornet, each in a hand-made boss room. Their moves, their
// waits by level (bossWait, never a warning), the orb spider's wider fan and
// the hornet's volley at Extreme, and a soak of each fight on laps 1, 3 and 6.

import { describe, expect, it } from 'vitest'
import type { BossKind, RoundDefinition } from '../rounds/round-format.js'
import { arenaRound } from './arena.test.js'
import { japaneseHornetStage } from './boss-air.js'
import { bossDefeated, bossHazards, createBoss, damageBoss, updateBoss } from './boss.js'
import { blowBubble } from './bubbles.js'
import {
  DIFFICULTY, DIFFICULTY_EASE, ENTER_TIME, EXTREME_TEMPO, EXTREME_VOLLEY_EXTRA, GIANT_HORNET_HEIGHT, GIANT_HORNET_WIDTH,
  GUST_PUSH, JAPANESE_HORNET_CALL_EVERY, JAPANESE_HORNET_CALL_TIME, JAPANESE_HORNET_CLIMB_SPEED, JAPANESE_HORNET_DIVE_AIM, JAPANESE_HORNET_DIVE_EVERY,
  JAPANESE_HORNET_FAN, JAPANESE_HORNET_GUARDS_MAX, JAPANESE_HORNET_LOWEST, JAPANESE_HORNET_RALLY_TIME,
  JAPANESE_HORNET_SPEED, JAPANESE_HORNET_STAGES, JAPANESE_HORNET_STINGERS, JAPANESE_HORNET_STINGER_SPEED,
  JAPANESE_HORNET_VOLLEY_EVERY, JAPANESE_HORNET_VOLLEY_TIME, LEVEL_TOLERANCE, ORB_CLIMB_SPEED, ORB_CRAWL_SPEED,
  ORB_CRAWL_TIME, ORB_HANG_TIME, ORB_REST_TIME, ORB_WEB_FAN, ORB_WEB_SPEED, ORB_WEBS, RAIN_EVERY, STEP,
  STORM_CLOUD_BOB, STORM_CLOUD_BOLT_AIM, STORM_CLOUD_BOLT_EVERY, STORM_CLOUD_BOLT_TIME, STORM_CLOUD_BOLT_WIDTH,
  STORM_CLOUD_BUBBLE_DRIFT, STORM_CLOUD_CRUISE_Y, STORM_CLOUD_PUFF_EVERY, STORM_CLOUD_PUFF_TIME,
  STORM_CLOUD_RAIN_EVERY, STORM_CLOUD_RAIN_TIME, STORM_CLOUD_SPEED, TILE, WORLD_WIDTH,
} from './constants.js'
import { updateEnemies } from './enemies.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { resolveInteractions } from './interactions.js'
import { createPlayer, placePlayerAtStart, updatePlayer } from './player.js'
import { fireWeb, updateProjectiles } from './projectiles.js'
import { Random } from './random.js'
import type { BossAttack, BossState, Difficulty, PlayerState, ProjectileState, World } from './types.js'
import { DIFFICULTIES, IDLE_INPUT } from './types.js'
import { updateWeather } from './weather.js'
import { createWorld, giveWings } from './world.js'

const INNER = 30
const FLOOR_TOP = 25 * TILE

/** An inner row of 30 cells with `text` written in at inner column `at`. */
function row(at = 0, text = ''): string {
  const cells = [...'.'.repeat(INNER)]
  ;[...text].forEach((ch, i) => { cells[at + i] = ch })
  return cells.join('')
}

interface Fight {
  readonly world: World
  readonly boss: BossState
  readonly bee: PlayerState
}

/** A boss room with the boss's @ at (col, 4), the yellow bee on the floor,
 *  the boss built and settled to its rest, and play begun: it is active. */
function fight(kind: BossKind, options: {
  readonly difficulty?: Difficulty; readonly lap?: number; readonly seed?: number; readonly col?: number
  readonly rows?: Readonly<Record<number, string>>; readonly players?: 1 | 2
} = {}): Fight {
  const definition: RoundDefinition = arenaRound({ 4: row((options.col ?? 15) - 1, '@'), ...options.rows }, {
    id: 'air-boss', kind: 'boss', bossKind: kind, world: 'storm',
  })
  const players = Array.from({ length: options.players ?? 1 }, (_, slot) => createPlayer(slot as 0 | 1))
  const world = createWorld({
    index: 0, definition, lap: options.lap ?? 1, seed: options.seed ?? 3, players, difficulty: options.difficulty ?? 'normal',
  })
  for (const player of players) { placePlayerAtStart(world, player); player.heldJump = false; player.heldBlow = false }
  const boss = createBoss(world)
  for (let i = 0; i <= Math.ceil(ENTER_TIME / STEP) + 2 && boss.phase !== 'active'; i++) step(world)
  expect(boss.phase).toBe('active')
  world.events.length = 0
  return { world, boss, bee: players[0] }
}

/** One step of the room, as the game moves it (bees stand still unless moved). */
function step(world: World): void {
  world.time += STEP
  world.playTime += STEP
  updateEnemies(world, STEP)
  updateBoss(world, STEP)
  updateProjectiles(world, STEP)
  updateWeather(world, STEP)
}

/** Steps until `done`, at most `limit`; how many it took (Infinity when never). */
function stepUntil(world: World, done: () => boolean, limit = 3600): number {
  for (let i = 1; i <= limit; i++) {
    step(world)
    if (done()) return i
  }
  return Infinity
}

function said(world: World, attack: BossAttack): number {
  return world.events.filter(event => event.type === 'boss-attack' && event.attack === attack).length
}

/** Stand a bee with its feet at `feet`, centred on x, at rest. */
function standAt(bee: PlayerState, x: number, feet: number): void {
  bee.body.x = x - bee.body.w / 2
  bee.body.y = feet - bee.body.h
  bee.vx = 0
  bee.vy = 0
}

/** Each shot's heading from (x, y) less the heading to the bee's centre, in order. */
function fanned(shots: readonly ProjectileState[], x: number, y: number, bee: PlayerState): number[] {
  const aim = Math.atan2(boxCenterY(bee.body) - y, boxCenterX(bee.body) - x)
  return shots.map(shot => Math.atan2(shot.vy, shot.vx) - aim)
}

/** What `count` shots fanned `fan` apart around the aim should read. */
const fanOf = (count: number, fan: number): number[] => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * fan)

/** Waits by level are within a step of the level's tempo times Normal's. */
function scaledWithin(steps: number, normal: number, tempo: number): void {
  expect(Math.abs(steps - normal * tempo)).toBeLessThanOrEqual(1)
}

// ── the orb spider ───────────────────────────────────────────────────────

describe('the orb spider', () => {
  it('rests at the lid over its @ and crawls the lid toward the bee, its silk over its middle', () => {
    const { world, boss, bee } = fight('orb-spider')
    expect(boss.body.y).toBe(0)
    const startX = boss.body.x
    for (let i = 0; i < 30; i++) {
      step(world)
      expect(boss.body.y).toBe(0)
      expect(boss.anchor).toEqual({ x: boxCenterX(boss.body), y: 0 })
    }
    expect(boss.move).toBe('crawl')
    expect(startX - boss.body.x).toBeCloseTo(ORB_CRAWL_SPEED * 30 * STEP, 6)
    expect(boss.facing).toBe(boxCenterX(bee.body) < boxCenterX(boss.body) ? -1 : 1)
  })

  it('once over the bee it drops on its silk, stops level with the bee\'s feet, and spits ORB_WEBS webs fanned at it', () => {
    const { world, boss, bee } = fight('orb-spider')
    // The bee hangs in the air under the spider, 12 rows down.
    standAt(bee, boxCenterX(boss.body) + TILE / 2, 12 * TILE)
    const steps = stepUntil(world, () => said(world, 'spit') > 0, 600)
    expect(steps).toBeLessThan(Infinity)
    expect(said(world, 'drop')).toBe(1)
    const feet = boss.body.y + boss.body.h
    expect(feet).toBeGreaterThanOrEqual(12 * TILE - LEVEL_TOLERANCE)
    expect(feet).toBeLessThan(12 * TILE - LEVEL_TOLERANCE + TILE)
    expect(boss.move).toBe('hang')
    const webs = world.projectiles.filter(projectile => projectile.kind === 'web')
    expect(webs).toHaveLength(ORB_WEBS)
    // Launched from its middle this step, then moved one step.
    const x = boxCenterX(boss.body)
    const y = boxCenterY(boss.body)
    const from = webs.map(web => ({ ...web, body: { ...web.body, x: web.body.x - web.vx * STEP, y: web.body.y - web.vy * STEP } }))
    for (const web of from) expect([boxCenterX(web.body), boxCenterY(web.body)].map(v => Math.round(v * 1e6) / 1e6)).toEqual([x, y].map(v => Math.round(v * 1e6) / 1e6))
    fanned(webs, x, y, bee).forEach((angle, i) => expect(angle).toBeCloseTo(fanOf(ORB_WEBS, ORB_WEB_FAN)[i], 9))
    for (const web of webs) expect(Math.hypot(web.vx, web.vy)).toBeCloseTo(ORB_WEB_SPEED, 9)
  })

  it('lands on a block under it before the bee\'s level', () => {
    const { world, boss } = fight('orb-spider', { rows: { 10: row(0, '='.repeat(INNER)) } })
    stepUntil(world, () => said(world, 'spit') > 0, 900)
    expect(boss.body.y + boss.body.h).toBe(10 * TILE)
  })

  it('hangs ORB_HANG_TIME, climbs its silk to the lid at ORB_CLIMB_SPEED, rests, crawls, and drops again', () => {
    const { world, boss, bee } = fight('orb-spider')
    standAt(bee, boxCenterX(boss.body), 12 * TILE)
    stepUntil(world, () => said(world, 'spit') > 0, 600)
    const hang = stepUntil(world, () => boss.move === 'climb', 600)
    expect(Math.abs(hang - ORB_HANG_TIME / STEP)).toBeLessThanOrEqual(1)
    expect(said(world, 'climb')).toBe(1)
    const height = boss.body.y
    step(world)
    expect(height - boss.body.y).toBeCloseTo(ORB_CLIMB_SPEED * STEP, 6)
    stepUntil(world, () => boss.move === 'rest', 600)
    expect(boss.body.y).toBe(0)
    const rest = stepUntil(world, () => boss.move === 'crawl', 600)
    expect(Math.abs(rest - ORB_REST_TIME / STEP)).toBeLessThanOrEqual(1)
    expect(stepUntil(world, () => said(world, 'drop') === 2, 600)).toBeLessThan(Infinity)
  })

  it('at Extreme spits ORB_WEBS + EXTREME_VOLLEY_EXTRA webs, ORB_WEB_FAN apart, the middle at the bee, a quarter faster; ORB_WEBS at every other level', () => {
    for (const difficulty of DIFFICULTIES) {
      const { world, boss, bee } = fight('orb-spider', { difficulty })
      standAt(bee, boxCenterX(boss.body), 12 * TILE)
      stepUntil(world, () => said(world, 'spit') > 0, 600)
      const webs = world.projectiles.filter(projectile => projectile.kind === 'web')
      const count = difficulty === 'extreme' ? ORB_WEBS + EXTREME_VOLLEY_EXTRA : ORB_WEBS
      expect(webs, difficulty).toHaveLength(count)
      fanned(webs, boxCenterX(boss.body), boxCenterY(boss.body), bee)
        .forEach((angle, i) => expect(angle, difficulty).toBeCloseTo(fanOf(count, ORB_WEB_FAN)[i], 9))
      const speed = difficulty === 'extreme' ? ORB_WEB_SPEED * DIFFICULTY_EASE : ORB_WEB_SPEED
      for (const web of webs) expect(Math.hypot(web.vx, web.vy), difficulty).toBeCloseTo(speed, 9)
    }
  })

  it('crawls bossTempo times as long before its first drop at each level, and its drop takes as long', () => {
    /** With the bee far off along the floor: steps to the first drop, and the drop's own steps. */
    const timing = (difficulty: Difficulty): { wait: number; drop: number } => {
      const { world, boss, bee } = fight('orb-spider', { difficulty, col: 28 })
      standAt(bee, 2.5 * TILE, FLOOR_TOP)
      const wait = stepUntil(world, () => boss.move === 'drop')
      const drop = stepUntil(world, () => said(world, 'spit') > 0)
      return { wait, drop }
    }
    const normal = timing('normal')
    expect(Math.abs(normal.wait - ORB_CRAWL_TIME / STEP)).toBeLessThanOrEqual(1)
    for (const difficulty of DIFFICULTIES) {
      const level = timing(difficulty)
      scaledWithin(level.wait, normal.wait, DIFFICULTY[difficulty].bossTempo)
      expect(level.drop, difficulty).toBe(normal.drop)
    }
    scaledWithin(timing('extreme').wait, normal.wait, EXTREME_TEMPO)
  })

  it('rests bossTempo times ORB_REST_TIME at the lid at each level', () => {
    for (const difficulty of DIFFICULTIES) {
      const { world, boss, bee } = fight('orb-spider', { difficulty })
      standAt(bee, boxCenterX(boss.body), 12 * TILE)
      expect(stepUntil(world, () => boss.move === 'rest', 1200), difficulty).toBeLessThan(Infinity)
      const rest = stepUntil(world, () => boss.move === 'crawl', 1200)
      scaledWithin(rest, ORB_REST_TIME / STEP, DIFFICULTY[difficulty].bossTempo)
    }
  })
})

// ── the storm cloud ──────────────────────────────────────────────────────

describe('the storm cloud', () => {
  it('drifts at STORM_CLOUD_SPEED along its cruise line, bobbing, and turns at a wall', () => {
    const { world, boss } = fight('storm-cloud', { col: 27 })
    boss.cooldown = Infinity
    boss.facing = 1
    let turned = false
    for (let i = 0; i < 180; i++) {
      step(world)
      expect(Math.abs(boss.vx)).toBe(STORM_CLOUD_SPEED)
      expect(boss.body.x).toBeGreaterThanOrEqual(TILE)
      expect(boss.body.x + boss.body.w).toBeLessThanOrEqual(WORLD_WIDTH - TILE)
      turned ||= boss.facing < 0
    }
    expect(turned).toBe(true)
    // Settled on its line: no farther from it than the bob.
    expect(Math.abs(boss.body.y - STORM_CLOUD_CRUISE_Y)).toBeLessThanOrEqual(STORM_CLOUD_BOB + 1e-9)
    expect(boss.move).toBe('drift')
  })

  it('aims at the bee after STORM_CLOUD_BOLT_EVERY, then strikes a STORM_CLOUD_BOLT_WIDTH column from its bottom to the floor for STORM_CLOUD_BOLT_TIME', () => {
    const { world, boss, bee } = fight('storm-cloud')
    const aim = stepUntil(world, () => boss.move === 'aim')
    expect(Math.abs(aim - STORM_CLOUD_BOLT_EVERY / STEP)).toBeLessThanOrEqual(1)
    expect(said(world, 'aim')).toBe(1)
    expect(boss.target).toEqual({ x: boxCenterX(bee.body), y: boxCenterY(bee.body) })
    expect(boss.strike).toBeNull()
    const bolt = stepUntil(world, () => boss.move === 'bolt')
    expect(Math.abs(bolt - STORM_CLOUD_BOLT_AIM / STEP)).toBeLessThanOrEqual(1)
    expect(said(world, 'bolt')).toBe(1)
    const bottom = boss.body.y + boss.body.h
    expect(boss.strike).toEqual({ x: boxCenterX(bee.body) - STORM_CLOUD_BOLT_WIDTH / 2, y: bottom, w: STORM_CLOUD_BOLT_WIDTH, h: FLOOR_TOP - bottom })
    const ends = stepUntil(world, () => boss.strike === null)
    expect(Math.abs(ends - STORM_CLOUD_BOLT_TIME / STEP)).toBeLessThanOrEqual(1)
    expect(boss.move).toBe('drift')
    expect(boss.cooldown).toBeCloseTo(STORM_CLOUD_BOLT_EVERY, 9)
  })

  it('its bolt passes ledges and stops on the first solid block, and it hurts a bee in it', () => {
    const blocked = fight('storm-cloud', { rows: { 10: row(0, '='.repeat(INNER)), 18: row(0, '#'.repeat(INNER)) } })
    stepUntil(blocked.world, () => blocked.boss.move === 'bolt')
    const strike = blocked.boss.strike!
    expect(strike.y + strike.h).toBe(18 * TILE)

    const { world, boss, bee } = fight('storm-cloud', { players: 2 })
    const aside = world.players[1]
    standAt(aside, boxCenterX(bee.body) + STORM_CLOUD_BOLT_WIDTH * 2, FLOOR_TOP)
    standAt(bee, boxCenterX(bee.body), FLOOR_TOP)
    stepUntil(world, () => boss.move === 'aim')
    // The bee it aimed at stays in the column; the other stands beside it.
    const [struck, spared] = boss.target!.x === boxCenterX(bee.body) ? [bee, aside] : [aside, bee]
    stepUntil(world, () => boss.move === 'bolt')
    expect(bossHazards(boss).map(hazard => hazard.box)).toContain(boss.strike)
    resolveInteractions(world)
    expect(struck.phase).toBe('dying')
    expect(spared.phase).toBe('playing')
  })

  it('rains from under itself every RAIN_EVERY for STORM_CLOUD_RAIN_TIME, at half speed', () => {
    const { world, boss } = fight('storm-cloud')
    boss.cooldown = Infinity
    boss.spawnTimer = 0
    const seen = new Set<number>()
    step(world)
    expect(boss.move).toBe('rain')
    expect(said(world, 'rain')).toBe(1)
    expect(boss.spawnTimer).toBeCloseTo(STORM_CLOUD_RAIN_EVERY, 9)
    let steps = 0
    while (boss.move === 'rain' && steps++ < 600) {
      for (const drop of world.weather.drops) {
        if (seen.has(drop.id)) continue
        seen.add(drop.id)
        expect(drop.x).toBeGreaterThanOrEqual(boss.body.x - STORM_CLOUD_SPEED * STEP)
        expect(drop.x).toBeLessThanOrEqual(boss.body.x + boss.body.w + STORM_CLOUD_SPEED * STEP)
      }
      step(world)
      if (boss.move === 'rain') expect(Math.abs(boss.vx)).toBe(STORM_CLOUD_SPEED / 2)
    }
    expect(Math.abs(steps - STORM_CLOUD_RAIN_TIME / STEP)).toBeLessThanOrEqual(1)
    expect(Math.abs(seen.size - STORM_CLOUD_RAIN_TIME / RAIN_EVERY)).toBeLessThanOrEqual(1)
  })

  it('its rain never costs a life: a winged bee flying under it the whole time is knocked down, never hurt', () => {
    const { world, boss, bee } = fight('storm-cloud')
    boss.cooldown = Infinity
    boss.stormTimer = Infinity
    boss.spawnTimer = 0
    giveWings(bee)
    for (let i = 0; i < 4 / STEP; i++) {
      standAt(bee, boxCenterX(boss.body), 10 * TILE)
      bee.grounded = false
      updatePlayer(world, bee, { ...IDLE_INPUT, jump: true }, STEP)
      step(world)
      resolveInteractions(world)
    }
    expect(world.events.some(event => event.type === 'rain-hit')).toBe(true)
    expect([bee.phase, bee.lives]).toEqual(['playing', createPlayer(0).lives])
  })

  it('puffs a gust toward the bees, and while it blows carries every floating bubble not on a chain', () => {
    const { world, boss, bee } = fight('storm-cloud')
    boss.cooldown = Infinity
    boss.stormTimer = 0
    standAt(bee, boxCenterX(boss.body) + 6 * TILE, FLOOR_TOP)
    const free = blowBubble(world, bee)
    const chained = blowBubble(world, bee)
    for (const [bubble, x] of [[free, 100], [chained, 300]] as const) {
      Object.assign(bubble, { x, y: 12 * TILE, vx: 0, vy: 0, phase: 'float', rising: false })
    }
    chained.popDelay = 1
    step(world)
    expect(boss.move).toBe('puff')
    expect(said(world, 'puff')).toBe(1)
    expect(world.events).toContainEqual({ type: 'gust', phase: 'warn', direction: 1 })
    expect(boss.stormTimer).toBeCloseTo(STORM_CLOUD_PUFF_EVERY, 9)
    stepUntil(world, () => world.weather.gust === 'blow')
    const before = free.x
    step(world)
    expect(free.x - before).toBeCloseTo(GUST_PUSH * STORM_CLOUD_BUBBLE_DRIFT * STEP, 9)
    expect(chained.x).toBe(300)
    const puff = stepUntil(world, () => boss.move === 'drift')
    expect(puff).toBeLessThanOrEqual(Math.ceil(STORM_CLOUD_PUFF_TIME / STEP))
  })

  it('puffs toward the bees\' side of it: the other way when they are to its left', () => {
    const { world, boss, bee } = fight('storm-cloud')
    boss.cooldown = Infinity
    boss.stormTimer = 0
    standAt(bee, boxCenterX(boss.body) - 6 * TILE, FLOOR_TOP)
    step(world)
    expect(world.events).toContainEqual({ type: 'gust', phase: 'warn', direction: -1 })
  })

  it('aims bossTempo times as late at each level, its aim lasts as long, and its next bolt waits bossTempo times as long', () => {
    const timing = (difficulty: Difficulty): { wait: number; aim: number; cooldown: number } => {
      const { world, boss } = fight('storm-cloud', { difficulty })
      const wait = stepUntil(world, () => boss.move === 'aim')
      const aim = stepUntil(world, () => boss.move === 'bolt')
      stepUntil(world, () => boss.move === 'drift')
      return { wait, aim, cooldown: boss.cooldown }
    }
    const normal = timing('normal')
    for (const difficulty of DIFFICULTIES) {
      const level = timing(difficulty)
      scaledWithin(level.wait, normal.wait, DIFFICULTY[difficulty].bossTempo)
      expect(level.aim, difficulty).toBe(normal.aim)
      expect(level.cooldown, difficulty).toBeCloseTo(STORM_CLOUD_BOLT_EVERY * DIFFICULTY[difficulty].bossTempo, 9)
    }
  })

  it('waits bossTempo times STORM_CLOUD_PUFF_EVERY after a puff and STORM_CLOUD_RAIN_EVERY after rain starts, at each level', () => {
    for (const difficulty of DIFFICULTIES) {
      const tempo = DIFFICULTY[difficulty].bossTempo
      const puffed = fight('storm-cloud', { difficulty })
      puffed.boss.cooldown = Infinity
      puffed.boss.stormTimer = 0
      step(puffed.world)
      expect(puffed.boss.move, difficulty).toBe('puff')
      expect(puffed.boss.stormTimer, difficulty).toBeCloseTo(STORM_CLOUD_PUFF_EVERY * tempo, 9)
      const rained = fight('storm-cloud', { difficulty })
      rained.boss.cooldown = Infinity
      rained.boss.stormTimer = Infinity
      rained.boss.spawnTimer = 0
      step(rained.world)
      expect(rained.boss.move, difficulty).toBe('rain')
      expect(rained.boss.spawnTimer, difficulty).toBeCloseTo(STORM_CLOUD_RAIN_EVERY * tempo, 9)
    }
  })
})

// ── the giant Japanese hornet ────────────────────────────────────────────

/** Set the hornet to `stage` by its health, as though the rally were done. */
function staged(boss: BossState, stage: number): void {
  boss.hp = Math.ceil(boss.maxHp * (1 - (stage - 1) / JAPANESE_HORNET_STAGES)) - (stage > 1 ? 1 : 0)
  boss.stage = stage
}

describe('the giant Japanese hornet', () => {
  it('its stage is 1 + floor(JAPANESE_HORNET_STAGES × hurt), held to 1..JAPANESE_HORNET_STAGES', () => {
    const { boss } = fight('japanese-hornet')
    const at = (hp: number): number => { boss.hp = hp; return japaneseHornetStage(boss) }
    expect(boss.maxHp).toBe(60)
    expect([at(60), at(41), at(40), at(21), at(20), at(1), at(0)]).toEqual([1, 1, 2, 2, 3, 3, JAPANESE_HORNET_STAGES])
  })

  it('flies the diagonal at its speed, inside the walls, the lid and JAPANESE_HORNET_LOWEST', () => {
    const { world, boss } = fight('japanese-hornet')
    boss.cooldown = Infinity
    let lid = false
    let low = false
    for (let i = 0; i < 1200; i++) {
      step(world)
      expect(Math.hypot(boss.vx, boss.vy)).toBeCloseTo(JAPANESE_HORNET_SPEED, 9)
      expect(boss.body.x).toBeGreaterThanOrEqual(TILE)
      expect(boss.body.x + boss.body.w).toBeLessThanOrEqual(WORLD_WIDTH - TILE)
      expect(boss.body.y).toBeGreaterThanOrEqual(0)
      expect(boss.body.y + boss.body.h).toBeLessThanOrEqual(JAPANESE_HORNET_LOWEST)
      lid ||= boss.body.y === 0
      low ||= boss.body.y + boss.body.h === JAPANESE_HORNET_LOWEST
    }
    expect([lid, low]).toEqual([true, true])
  })

  it('rallies for JAPANESE_HORNET_RALLY_TIME each time its stage rises', () => {
    const { world, boss } = fight('japanese-hornet')
    boss.cooldown = Infinity
    boss.hp = 40
    step(world)
    expect([boss.move, boss.stage, said(world, 'rally')]).toEqual(['rally', 2, 1])
    const x = boss.body.x
    const rally = stepUntil(world, () => boss.move === 'fly')
    expect(Math.abs(rally - JAPANESE_HORNET_RALLY_TIME / STEP)).toBeLessThanOrEqual(1)
    expect(boss.body.x).toBe(x)
  })

  it('aims at the bee, slides over it, dives until its feet pass the bee\'s, climbs back to its lowest line and waits to dive again', () => {
    const { world, boss, bee } = fight('japanese-hornet', { rows: { 20: row(0, '='.repeat(INNER)) } })
    standAt(bee, 10 * TILE, 20 * TILE)
    const aim = stepUntil(world, () => boss.move === 'aim')
    expect(Math.abs(aim - JAPANESE_HORNET_DIVE_EVERY / STEP)).toBeLessThanOrEqual(1)
    expect(said(world, 'aim')).toBe(1)
    const before = Math.abs(boxCenterX(boss.body) - boxCenterX(bee.body))
    const dive = stepUntil(world, () => boss.move === 'dive')
    expect(Math.abs(dive - JAPANESE_HORNET_DIVE_AIM / STEP)).toBeLessThanOrEqual(1)
    expect(said(world, 'dive')).toBe(1)
    expect(Math.abs(boxCenterX(boss.body) - boxCenterX(bee.body))).toBeLessThan(Math.max(1, before))
    stepUntil(world, () => boss.move === 'climb')
    expect(boss.body.y + boss.body.h).toBeGreaterThanOrEqual(20 * TILE - 1e-9)
    expect(boss.body.y + boss.body.h).toBeLessThanOrEqual(20 * TILE)
    const low = boss.body.y
    step(world)
    expect(low - boss.body.y).toBeCloseTo(JAPANESE_HORNET_CLIMB_SPEED * STEP, 6)
    stepUntil(world, () => boss.move === 'fly')
    expect(boss.body.y + boss.body.h).toBeLessThanOrEqual(JAPANESE_HORNET_LOWEST)
    expect(boss.cooldown).toBeCloseTo(JAPANESE_HORNET_DIVE_EVERY, 9)
  })

  it('a dive that ends above its lowest line never moves it down: it flies on from there', () => {
    const { world, boss, bee } = fight('japanese-hornet', { rows: { 12: row(0, '='.repeat(INNER)) } })
    standAt(bee, 10 * TILE, 12 * TILE)
    stepUntil(world, () => boss.move === 'climb')
    const y = boss.body.y
    expect(y + boss.body.h).toBeLessThan(JAPANESE_HORNET_LOWEST)
    step(world)
    expect(boss.move).toBe('fly')
    expect(boss.body.y).toBe(y)
  })

  it('from stage 2 calls a giant-hornet guard after JAPANESE_HORNET_CALL_TIME, never more than JAPANESE_HORNET_GUARDS_MAX, and they are beaten at its death', () => {
    const { world, boss } = fight('japanese-hornet')
    boss.cooldown = Infinity
    staged(boss, 2)
    boss.spawnTimer = 0
    step(world)
    expect([boss.move, said(world, 'call')]).toEqual(['call', 1])
    const call = stepUntil(world, () => world.enemies.length === 1)
    expect(Math.abs(call - JAPANESE_HORNET_CALL_TIME / STEP)).toBeLessThanOrEqual(1)
    const guard = world.enemies[0]
    expect([guard.kind, guard.minion, guard.body.w, guard.body.h]).toEqual(['giant-hornet', true, GIANT_HORNET_WIDTH, GIANT_HORNET_HEIGHT])
    for (let i = 0; i < 60 / STEP; i++) {
      step(world)
      expect(world.enemies.filter(enemy => enemy.phase !== 'defeated').length).toBeLessThanOrEqual(JAPANESE_HORNET_GUARDS_MAX)
    }
    expect(world.enemies).toHaveLength(JAPANESE_HORNET_GUARDS_MAX)
    while (boss.hp > 0) damageBoss(world, 0, boxCenterX(boss.body), boxCenterY(boss.body))
    expect(world.enemies.every(enemy => enemy.phase === 'defeated')).toBe(true)
  })

  it('never calls in stage 1, and volleys only in stage 3', () => {
    const { world, boss } = fight('japanese-hornet')
    boss.cooldown = Infinity
    boss.spawnTimer = 0
    boss.stormTimer = 0
    for (let i = 0; i < 300; i++) step(world)
    expect([said(world, 'call'), said(world, 'volley')]).toEqual([0, 0])
    staged(boss, 2)
    boss.spawnTimer = Infinity
    for (let i = 0; i < 300; i++) step(world)
    expect(said(world, 'volley')).toBe(0)
  })

  it('in stage 3 its volley warns, then fires JAPANESE_HORNET_STINGERS stingers JAPANESE_HORNET_FAN apart at the bee as JAPANESE_HORNET_VOLLEY_TIME ends, at every level', () => {
    for (const difficulty of DIFFICULTIES) {
      const { world, boss, bee } = fight('japanese-hornet', { difficulty })
      boss.cooldown = Infinity
      staged(boss, JAPANESE_HORNET_STAGES)
      boss.spawnTimer = Infinity
      boss.stormTimer = 0
      step(world)
      expect([boss.move, said(world, 'volley')], difficulty).toEqual(['volley', 1])
      const stingers = (): ProjectileState[] => world.projectiles.filter(projectile => projectile.kind === 'stinger')
      const x = boss.body.x
      const fired = stepUntil(world, () => stingers().length > 0)
      expect(Math.abs(fired - JAPANESE_HORNET_VOLLEY_TIME / STEP), difficulty).toBeLessThanOrEqual(1)
      expect(boss.body.x, difficulty).toBe(x)
      const shots = stingers()
      expect(shots, difficulty).toHaveLength(JAPANESE_HORNET_STINGERS)
      expect(shots.every(shot => shot.owner === -1), difficulty).toBe(true)
      const speed = JAPANESE_HORNET_STINGER_SPEED * DIFFICULTY[difficulty].shotPace
      for (const shot of shots) expect(Math.hypot(shot.vx, shot.vy), difficulty).toBeCloseTo(speed, 9)
      // Fired from its middle on the step before.
      const from = { x: boxCenterX(boss.body), y: boxCenterY(boss.body) }
      fanned(shots, from.x, from.y, bee)
        .forEach((angle, i) => expect(angle, difficulty).toBeCloseTo(fanOf(JAPANESE_HORNET_STINGERS, JAPANESE_HORNET_FAN)[i], 9))
      expect(boss.move, difficulty).toBe('fly')
      expect(boss.stormTimer, difficulty).toBeCloseTo(JAPANESE_HORNET_VOLLEY_EVERY * DIFFICULTY[difficulty].bossTempo, 9)
    }
    expect(DIFFICULTY.extreme.shotPace).toBe(DIFFICULTY_EASE)
  })

  it('at Extreme its dive and volley waits are EXTREME_TEMPO of Normal\'s, its aim as long', () => {
    const timing = (difficulty: Difficulty): { wait: number; aim: number; cooldown: number } => {
      const { world, boss, bee } = fight('japanese-hornet', { difficulty })
      standAt(bee, 10 * TILE, FLOOR_TOP)
      const wait = stepUntil(world, () => boss.move === 'aim')
      const aim = stepUntil(world, () => boss.move === 'dive')
      stepUntil(world, () => boss.move === 'fly')
      return { wait, aim, cooldown: boss.cooldown }
    }
    const normal = timing('normal')
    for (const difficulty of DIFFICULTIES) {
      const level = timing(difficulty)
      scaledWithin(level.wait, normal.wait, DIFFICULTY[difficulty].bossTempo)
      expect(level.aim, difficulty).toBe(normal.aim)
      expect(level.cooldown, difficulty).toBeCloseTo(JAPANESE_HORNET_DIVE_EVERY * DIFFICULTY[difficulty].bossTempo, 9)
    }
    expect(DIFFICULTY.extreme.bossTempo).toBe(EXTREME_TEMPO)
    scaledWithin(timing('extreme').wait, normal.wait, EXTREME_TEMPO)
  })

  it('waits bossTempo times JAPANESE_HORNET_CALL_EVERY after a guard call, and when a call is refused at JAPANESE_HORNET_GUARDS_MAX, at each level', () => {
    for (const difficulty of DIFFICULTIES) {
      const tempo = DIFFICULTY[difficulty].bossTempo
      const { world, boss } = fight('japanese-hornet', { difficulty })
      boss.cooldown = Infinity
      staged(boss, 2)
      for (let guards = 1; guards <= JAPANESE_HORNET_GUARDS_MAX; guards++) {
        boss.spawnTimer = 0
        expect(stepUntil(world, () => world.enemies.length === guards, 600), difficulty).toBeLessThan(Infinity)
        expect(boss.move, difficulty).toBe('fly')
        expect(boss.spawnTimer, difficulty).toBeCloseTo(JAPANESE_HORNET_CALL_EVERY * tempo, 9)
      }
      boss.spawnTimer = 0
      step(world)
      expect([boss.move, said(world, 'call')], difficulty).toEqual(['fly', JAPANESE_HORNET_GUARDS_MAX])
      expect(world.enemies, difficulty).toHaveLength(JAPANESE_HORNET_GUARDS_MAX)
      expect(boss.spawnTimer, difficulty).toBeCloseTo(JAPANESE_HORNET_CALL_EVERY * tempo, 9)
    }
  })

  it('no enemy stinger or web outlives it', () => {
    const { world, boss, bee } = fight('japanese-hornet')
    boss.cooldown = Infinity
    staged(boss, JAPANESE_HORNET_STAGES)
    boss.spawnTimer = Infinity
    boss.stormTimer = 0
    stepUntil(world, () => world.projectiles.some(projectile => projectile.kind === 'stinger'))
    fireWeb(world, 100, 100, 10, 0)
    expect(world.projectiles.length).toBeGreaterThan(JAPANESE_HORNET_STINGERS)
    while (boss.hp > 0) damageBoss(world, 0, boxCenterX(boss.body), boxCenterY(boss.body))
    expect(world.projectiles.filter(projectile => projectile.kind === 'stinger' || projectile.kind === 'web')).toEqual([])
    expect(bee.phase).toBe('playing')
  })
})

// ── soaks ────────────────────────────────────────────────────────────────

describe('a soak of each fight', () => {
  /** Ledges to land on, and low solid blocks under the hornet's lowest line. */
  const ROOM = {
    9: row(0, '======........======........=='),
    14: row(2, '====....====....====....===='),
    21: row(3, '##..........##..........##'),
  }

  for (const kind of ['orb-spider', 'storm-cloud', 'japanese-hornet'] as const) {
    it(`${kind}: three seeds on laps 1, 3 and 6 with random hits stay finite, inside the walls, out of solid blocks, and end beaten`, () => {
      for (const seed of [1, 2, 3]) {
        for (const lap of [1, 3, 6]) {
          const { world, boss } = fight(kind, { seed, lap, rows: ROOM, players: 2 })
          const chance = new Random(seed * 31 + lap)
          let steps = 0
          while (!bossDefeated(world) && steps++ < 400 / STEP) {
            for (const player of world.players) {
              const input = { ...IDLE_INPUT, left: chance.next() < 0.3, right: chance.next() < 0.3, jump: chance.next() < 0.2 }
              updatePlayer(world, player, input, STEP)
            }
            step(world)
            if (boss.phase === 'active' && chance.next() < 0.04) damageBoss(world, 0, boxCenterX(boss.body), boxCenterY(boss.body))
            const where = `${kind} seed ${seed} lap ${lap} step ${steps}`
            for (const value of [boss.body.x, boss.body.y, boss.vx, boss.vy, boss.hp, boss.moveTime]) {
              expect(Number.isFinite(value), where).toBe(true)
            }
            expect(boss.body.x, where).toBeGreaterThanOrEqual(TILE)
            expect(boss.body.x + boss.body.w, where).toBeLessThanOrEqual(WORLD_WIDTH - TILE)
            if (boss.phase === 'active') expect(world.terrain.overlapsSolid(boss.body), where).toBe(false)
          }
          expect(bossDefeated(world), `${kind} seed ${seed} lap ${lap}`).toBe(true)
        }
      }
    }, 60_000)
  }
})
