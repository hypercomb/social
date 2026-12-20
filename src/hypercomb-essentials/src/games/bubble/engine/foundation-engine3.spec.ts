// games/bubble/engine/foundation-engine3.spec.ts
//
// The wave 3 foundation's engine pieces: every boss made by its kind, lap,
// level and appearance; what a beaten boss pays; the boss's hazards and its
// one hit per shot; webs, powered defeats and the level's shot pace; the
// maze's geometry and its making; the game's new readout and call sites; and
// the arena's plan helpers.

import { describe, expect, it } from 'vitest'
import type { BossKind, RoundDefinition } from '../rounds/round-format.js'
import { BOSS_KINDS, ROUND_ROWS } from '../rounds/round-format.js'
import { HEX_DIRECTIONS } from '../rounds/maze-format.js'
import { arenaLaid, arenaMaze, arenaPlan, arenaRound, arenaWorld } from './arena.test.js'
import { bossHazards, bossTargets, createBoss, damageBoss, updateBoss } from './boss.js'
import { bossShots, bossWait } from './boss-kit.js'
import { layCaterpillar } from './boss-ground.js'
import type { PlannedRound, PlannedWorld } from './campaign-plan.js'
import { layOutCampaign, trapHoldAt } from './campaign-plan.js'
import {
  BOSS_BOXES, BOSS_DEFEAT_SCORE_OF, BOSS_DYING_TIME, BOSS_HIT_INSET, BOSS_HIT_SCORE, BOSS_HP, BOSS_HP_OF,
  BOSS_HP_PER_LAP, BOSS_SPAWN_EVERY, BOSS_STORM_EVERY, CATERPILLAR_SPACING, CLEAR_TIME, DIFFICULTY, ENTER_TIME, FLOURISH_HOLD,
  HIT_INSET, INTRO_TIME, MAZE_DOOR_TIME, MAZE_DRIFT_PERIOD, MID_BOSS_HEALTH_SHARE, STEP, STINGER_HEIGHT, STINGER_WIDTH,
  TILE, WEB_SIZE, WEB_TIME, WORLD_BOSS_HP_PER_LAP,
} from './constants.js'
import { spawnRisingBubble } from './bubbles.js'
import { createEnemy, trapEnemy } from './enemies.js'
import { BubbleGame } from './game.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { resolveInteractions } from './interactions.js'
import { createMaze, placeMazeBees } from './maze.js'
import {
  directionToward, doorScale, driftTarget, hexCenter, inputForDirection, mazeDirectionOf, mazeTapInput, walkerCenter,
} from './maze-geometry.js'
import { fireBeeStinger, fireEnemyStinger, fireSpark, fireWeb } from './projectiles.js'
import type { BossAppearance, Difficulty, MazeWalker, PlayerState, SectionLayout, World } from './types.js'
import { DIFFICULTIES, newRun } from './types.js'
import { startChain } from './world.js'

// ── bosses ───────────────────────────────────────────────────────────────

/** A boss room for `kind`, its @ in the middle of the upper room. */
function bossRoom(kind: BossKind): RoundDefinition {
  return arenaRound({ 8: `${'.'.repeat(14)}@${'.'.repeat(15)}` }, { kind: 'boss', bossKind: kind })
}

function bossWorld(kind: BossKind, options: { lap?: number; difficulty?: Difficulty } = {}): World {
  const { world } = arenaWorld(bossRoom(kind), 1, 1, options.difficulty ?? 'normal')
  if (options.lap !== undefined) (world as { lap: number }).lap = options.lap
  return world
}

/** Play the boss in until it can be hurt. */
function enter(world: World): void {
  for (let i = 0; i < Math.ceil(ENTER_TIME / STEP) + 1; i++) {
    world.time += STEP
    world.playTime += STEP
    updateBoss(world, STEP)
  }
}

const expectedHealth = (kind: BossKind, lap: number, difficulty: Difficulty, appearance: BossAppearance): number => {
  const base = appearance.health ?? BOSS_HP_OF[kind]
  const perLap = kind === 'japanese-hornet' || (kind === 'wax-moth' && appearance.health === null)
    ? BOSS_HP_PER_LAP : kind === 'caterpillar' ? 0 : WORLD_BOSS_HP_PER_LAP
  const full = Math.ceil((base + perLap * (lap - 1)) * DIFFICULTY[difficulty].bossHealth)
  return appearance.wandering ? Math.max(1, Math.ceil(full * MID_BOSS_HEALTH_SHARE)) : full
}

describe('createBoss', () => {
  it('makes the round\'s boss with its health by kind, lap, level and appearance', () => {
    for (const kind of BOSS_KINDS) {
      for (const lap of [1, 3]) {
        for (const difficulty of DIFFICULTIES) {
          for (const appearance of [{ health: null, wandering: false }, { health: 30, wandering: true }] as const) {
            const world = bossWorld(kind, { lap, difficulty })
            const boss = createBoss(world, appearance)
            const hp = expectedHealth(kind, lap, difficulty, appearance)
            expect([boss.kind, boss.hp, boss.maxHp], `${kind} lap ${lap} ${difficulty}`).toEqual([kind, hp, hp])
            expect(boss.wandering).toBe(appearance.wandering)
            expect(world.boss).toBe(boss)
          }
        }
      }
    }
  })

  it('the wax moth with no appearance is wave 1\'s: its health, its waits, its first move', () => {
    const world = bossWorld('wax-moth', { lap: 2 })
    const boss = createBoss(world)
    expect([boss.hp, boss.stormTimer, boss.spawnTimer, boss.move, boss.stage]).toEqual([BOSS_HP + BOSS_HP_PER_LAP, BOSS_STORM_EVERY, BOSS_SPAWN_EVERY, 'fly', 1])
  })

  it('the moth\'s waits go through the level\'s boss tempo', () => {
    for (const difficulty of DIFFICULTIES) {
      const boss = createBoss(bossWorld('wax-moth', { difficulty }))
      expect(boss.stormTimer).toBeCloseTo(BOSS_STORM_EVERY * DIFFICULTY[difficulty].bossTempo)
      expect(boss.spawnTimer).toBeCloseTo(BOSS_SPAWN_EVERY * DIFFICULTY[difficulty].bossTempo)
    }
  })

  it('every boss starts above the screen with its own box, and a world boss turns active at its rest', () => {
    for (const kind of BOSS_KINDS) {
      const world = bossWorld(kind)
      const boss = createBoss(world)
      expect([boss.body.w, boss.body.h]).toEqual([BOSS_BOXES[kind].w, BOSS_BOXES[kind].h])
      expect(boss.body.y + boss.body.h).toBeLessThanOrEqual(0)
      enter(world)
      expect(boss.phase).toBe(kind === 'wax-moth' ? 'flying' : 'active')
      expect(boss.body.y).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('the caterpillar', () => {
  it('is laid with hp − 1 segments behind its head, and a hit sheds the last with a berry', () => {
    const world = bossWorld('caterpillar')
    const boss = createBoss(world)
    expect(boss.parts).toHaveLength(boss.hp - 1)
    expect(boss.trail).toHaveLength(boss.hp - 1)
    expect(Math.abs(boss.trail[1].x - boss.trail[0].x)).toBeCloseTo(CATERPILLAR_SPACING)
    enter(world)
    const before = boss.parts.length
    world.events.length = 0
    damageBoss(world, 0, 0, 0)
    expect(boss.parts).toHaveLength(before - 1)
    expect(world.events.map(event => event.type)).toEqual(expect.arrayContaining(['boss-hit', 'boss-shed']))
    expect(world.items.some(item => item.treat === 'berry')).toBe(true)
  })

  it('layCaterpillar lays the body away from the way it faces', () => {
    const world = bossWorld('caterpillar')
    const boss = createBoss(world)
    boss.facing = -1
    layCaterpillar(boss)
    expect(boss.trail[0].x).toBeGreaterThan(boxCenterX(boss.body))
  })
})

/** A world boss made, entered, and a bee in play. */
function activeBoss(kind: BossKind, appearance?: BossAppearance): { world: World; bee: PlayerState } {
  const { world, players } = arenaWorld(bossRoom(kind))
  createBoss(world, appearance)
  enter(world)
  return { world, bee: players[0] }
}

/** Beat the boss outright and let it die. */
function beat(world: World): void {
  const boss = world.boss!
  while (boss.hp > 0) damageBoss(world, -1, 0, 0)
  for (let i = 0; i < Math.ceil(BOSS_DYING_TIME / STEP) + 1; i++) updateBoss(world, STEP)
  expect(boss.defeated).toBe(true)
}

describe('a beaten boss', () => {
  it('pays its kind\'s score to every bee and leaves its prize', () => {
    for (const kind of ['stag-beetle', 'japanese-hornet', 'storm-cloud'] as const) {
      const { world, bee } = activeBoss(kind)
      beat(world)
      expect(bee.score).toBe(BOSS_DEFEAT_SCORE_OF[kind])
      expect(world.items.map(item => item.treat)).toContain(kind === 'japanese-hornet' ? 'crown-cake' : 'golden-comb')
    }
  })

  it('a wandering boss pays its share and leaves a golden comb', () => {
    const { world, bee } = activeBoss('japanese-hornet', { health: null, wandering: true })
    beat(world)
    expect(bee.score).toBe(BOSS_DEFEAT_SCORE_OF['japanese-hornet'] * MID_BOSS_HEALTH_SHARE)
    expect(world.items.map(item => item.treat)).toEqual(['golden-comb'])
  })

  it('a world boss takes its stingers and webs with it, and a caterpillar its segments', () => {
    const { world } = activeBoss('caterpillar')
    fireEnemyStinger(world, 100, 100, 50, 0)
    fireWeb(world, 120, 100, 50, 0)
    world.boss!.strike = { x: 0, y: 0, w: 4, h: 4 }
    while (world.boss!.hp > 0) damageBoss(world, -1, 0, 0)
    expect(world.projectiles).toEqual([])
    expect(world.boss!.parts).toEqual([])
    expect(world.boss!.strike).toBeNull()
  })
})

describe('the boss\'s hazards and targets', () => {
  it('the body with BOSS_HIT_INSET, each part with HIT_INSET, a strike with none', () => {
    const { world } = activeBoss('caterpillar')
    const boss = world.boss!
    boss.strike = { x: 10, y: 10, w: 8, h: 8 }
    const hazards = bossHazards(boss)
    expect(hazards[0]).toEqual({ box: boss.body, inset: BOSS_HIT_INSET })
    expect(hazards.slice(1, -1).every(hazard => hazard.inset === HIT_INSET)).toBe(true)
    expect(hazards.at(-1)).toEqual({ box: boss.strike, inset: 0 })
    expect(bossTargets(boss)).toEqual([boss.body, ...boss.parts])
  })

  it('a bee touching a segment or the strike is hurt', () => {
    for (const what of ['part', 'strike'] as const) {
      const { world, bee } = activeBoss('caterpillar')
      const boss = world.boss!
      const box = what === 'part' ? boss.parts[0] : (boss.strike = { x: 200, y: 200, w: 16, h: 16 })
      bee.body.x = boxCenterX(box) - bee.body.w / 2
      bee.body.y = boxCenterY(box) - bee.body.h / 2
      bee.invulnerable = 0
      resolveInteractions(world)
      expect(bee.phase, what).toBe('dying')
    }
  })

  it('a spark touching the head and a segment at once costs one health', () => {
    const { world } = activeBoss('caterpillar')
    const boss = world.boss!
    const part = boss.parts[0]
    const x = (boxCenterX(boss.body) + boxCenterX(part)) / 2
    const spark = fireSpark(world, x, boxCenterY(boss.body), 0, 0, 0, startChain(world))
    spark.body.x = Math.min(boss.body.x, part.x)
    spark.body.w = Math.max(boss.body.x + boss.body.w, part.x + part.w) - spark.body.x
    spark.body.h = boss.body.h
    spark.body.y = boss.body.y
    const hp = boss.hp
    resolveInteractions(world)
    expect(boss.hp).toBe(hp - 1)
    expect(world.events.filter(event => event.type === 'boss-hit')).toHaveLength(1)
    expect(world.players[0].score).toBe(BOSS_HIT_SCORE)
  })
})

describe('shots', () => {
  it('a web never kills a bee: it webs it and is spent (§1.58)', () => {
    const { world, players } = arenaWorld()
    const bee = players[0]
    bee.invulnerable = 0
    const web = fireWeb(world, boxCenterX(bee.body), boxCenterY(bee.body), 0, 0)
    resolveInteractions(world)
    expect(bee.phase).toBe('playing')
    expect(bee.webbed).toBe(WEB_TIME)
    expect(web.spent).toBe(true)
    expect(world.projectiles).not.toContain(web)
    expect([web.kind, web.body.w, web.body.h, web.owner, web.chainId]).toEqual(['web', WEB_SIZE, WEB_SIZE, -1, 0])
  })

  it('a boss stinger hurts a bee as a pest\'s does', () => {
    const { world, players } = arenaWorld()
    const bee = players[0]
    bee.invulnerable = 0
    const stinger = fireEnemyStinger(world, boxCenterX(bee.body), boxCenterY(bee.body), 10, 0)
    expect([stinger.body.w, stinger.body.h]).toEqual([STINGER_WIDTH, STINGER_HEIGHT])
    resolveInteractions(world)
    expect(bee.phase).toBe('dying')
  })

  it('shots at the bees fly at the level\'s shotPace; a bee\'s own never change', () => {
    for (const difficulty of DIFFICULTIES) {
      const { world } = arenaWorld(arenaRound(), 1, 1, difficulty)
      const pace = DIFFICULTY[difficulty].shotPace
      expect(fireWeb(world, 100, 100, 120, -40)).toMatchObject({ vx: 120 * pace, vy: -40 * pace })
      expect(fireEnemyStinger(world, 100, 100, 140, 0).vx).toBe(140 * pace)
      expect(fireSpark(world, 100, 100, 60, 0, 0, 1).vx).toBe(60)
      expect(fireBeeStinger(world, 100, 100, 1, 0, 1).vx).toBe(fireBeeStinger(arenaWorld().world, 100, 100, 1, 0, 1).vx)
    }
  })

  it('a pest a bee\'s spark beats is a powered defeat', () => {
    const { world } = arenaWorld()
    const pest = createEnemy(world, 'ant', 200, 400, 1, { entering: false })
    fireSpark(world, boxCenterX(pest.body), boxCenterY(pest.body), 0, 0, 0, startChain(world))
    resolveInteractions(world)
    expect(pest.phase).toBe('defeated')
    expect(pest.powered).toBe(true)
  })

  it('an aimed bee stinger bursts a sleeping pest\'s bubble it touches; an unaimed one does not', () => {
    for (const aimed of [true, false]) {
      const { world } = arenaWorld()
      const pest = createEnemy(world, 'ant', 200, 400, 1, { entering: false })
      const bubble = spawnRisingBubble(world, { type: 'empty' }, 100)
      trapEnemy(world, pest, bubble)
      bubble.rising = false
      bubble.y = 200
      const stinger = fireBeeStinger(world, bubble.x, bubble.y, 1, 0, startChain(world))
      if (aimed) stinger.aim = { enemyId: pest.id, turned: 0 }
      resolveInteractions(world)
      expect(bubble.phase === 'popping', `aimed ${aimed}`).toBe(aimed)
      expect(pest.phase === 'defeated').toBe(aimed)
    }
  })
})

describe('the level\'s boss reads', () => {
  it('bossWait scales a wait by bossTempo; bossShots adds bossVolley to a volley only', () => {
    for (const difficulty of DIFFICULTIES) {
      const { world } = arenaWorld(arenaRound(), 1, 1, difficulty)
      expect(bossWait(world, 4)).toBeCloseTo(4 * DIFFICULTY[difficulty].bossTempo)
      expect(bossShots(world, 1)).toBe(1)
      expect(bossShots(world, 3)).toBe(3 + DIFFICULTY[difficulty].bossVolley)
    }
  })
})

// ── the maze ─────────────────────────────────────────────────────────────

const MAP = [
  '.....',
  '.@..~',
  '.....',
  '..~.$',
  '~....',
]

describe('maze geometry', () => {
  it('keys and directions are each other\'s inverse', () => {
    for (const direction of HEX_DIRECTIONS) {
      for (const facing of [1, -1] as const) expect(mazeDirectionOf(inputForDirection(direction), facing)).toBe(direction)
    }
    expect(mazeDirectionOf({ left: false, right: false, jump: true, blow: false }, -1)).toBe('nw')
    expect(mazeDirectionOf({ left: false, right: false, jump: false, blow: true }, 1)).toBe('se')
    expect(mazeDirectionOf({ left: false, right: false, jump: true, blow: true }, 1)).toBe('ne')
    expect(mazeDirectionOf({ left: true, right: true, jump: false, blow: false }, 1)).toBeNull()
  })

  it('directionToward picks the nearest of the six ways', () => {
    HEX_DIRECTIONS.forEach((direction, i) => {
      const angle = (i * Math.PI) / 3
      expect(directionToward(Math.cos(angle), Math.sin(angle))).toBe(direction)
    })
  })

  it('a drifting door sends to every other drift door in turn, never itself', () => {
    const { maze } = arenaMaze(MAP)
    for (let index = 0; index < maze.parsed.drifts.length; index++) {
      const seen = new Set<string>()
      for (let p = 0; p < 6; p++) {
        const target = driftTarget(maze.parsed, index, p * MAZE_DRIFT_PERIOD)
        expect(target).not.toEqual(maze.parsed.drifts[index])
        seen.add(`${target.col},${target.row}`)
      }
      expect(seen.size).toBe(maze.parsed.drifts.length - 1)
    }
  })

  it('a walker shrinks through a door and lerps along a step', () => {
    const { maze } = arenaMaze(MAP)
    const walker: MazeWalker = { ...maze.walkers[0], toCol: maze.walkers[0].col + 1, progress: 0.5 }
    const from = hexCenter(maze.parsed, walker.col, walker.row)
    const to = hexCenter(maze.parsed, walker.toCol, walker.toRow)
    expect(walkerCenter(maze.parsed, walker).x).toBeCloseTo((from.x + to.x) / 2)
    expect([0, MAZE_DOOR_TIME / 2, MAZE_DOOR_TIME].map(doorTime => doorScale({ ...walker, doorTime }))).toEqual([1, 0, 1])
  })

  it('a tap on the bee\'s own hex is nothing; one beside it steps there', () => {
    const { world, maze } = arenaMaze(MAP)
    const at = hexCenter(maze.parsed, maze.parsed.start.col, maze.parsed.start.row)
    expect(mazeTapInput(world, 0, at.x, at.y)).toBeNull()
    const east = hexCenter(maze.parsed, maze.parsed.start.col + 1, maze.parsed.start.row)
    expect(mazeTapInput(world, 0, east.x, east.y)).toEqual(inputForDirection('e'))
    expect(mazeTapInput(world, 1, east.x, east.y)).toBeNull()
  })
})

describe('createMaze', () => {
  it('its clock is the maze\'s times the level\'s mazeClock', () => {
    for (const difficulty of DIFFICULTIES) {
      const { maze } = arenaMaze(MAP, { clock: 45, difficulty })
      expect(maze.clock).toBeCloseTo(45 * DIFFICULTY[difficulty].mazeClock)
      expect(maze.total).toBe(maze.clock)
    }
  })

  it('puts a walker for each bee on the start, preserving the bee’s fuel', () => {
    const { world, players, maze } = arenaMaze(MAP, { playerCount: 2 })
    expect(maze.walkers.map(walker => [walker.slot, walker.col, walker.row, walker.waitRelease])).toEqual([
      [0, maze.parsed.start.col, maze.parsed.start.row, true], [1, maze.parsed.start.col, maze.parsed.start.row, true],
    ])
    const start = hexCenter(maze.parsed, maze.parsed.start.col, maze.parsed.start.row)
    expect(boxCenterX(players[0].body)).toBeCloseTo(start.x)
    players[1].wing = 0.3
    placeMazeBees(world)
    expect(players[1].wing).toBe(0.3)
    expect(world.maze).toBe(maze)
    expect(createMaze(world).walkers).toHaveLength(2)
  })
})

// ── the game ─────────────────────────────────────────────────────────────

const ROUNDS: RoundDefinition[] = [arenaRound({}, { id: 'one' }), arenaRound({}, { id: 'two' })]

describe('the game\'s readout', () => {
  it('names the run\'s honey, seed and level, and the stubs\' answers', () => {
    const game = new BubbleGame({ rounds: ROUNDS })
    game.start(1, 0, { seed: 77, honey: 4, difficulty: 'hard' })
    expect([game.honey, game.seed, game.difficulty, game.world.difficulty]).toEqual([4, 77, 'hard', 'hard'])
    expect([game.detour, game.shop, game.slot, game.lastBoss, game.trapHoldNote, game.climb]).toEqual([null, null, null, null, null, null])
    // Hard counts its continues in each world (§1.68).
    expect(game.continuesLeft).toBe(DIFFICULTY.hard.continues)
    expect([game.charm, game.keepsakeSlots]).toEqual([null, null])
    expect(game.passives).toEqual([])
    expect(game.clearLength).toBe(CLEAR_TIME)
  })

  it('chooseDifficulty applies a level on the title screen only', () => {
    const game = new BubbleGame({ rounds: ROUNDS })
    expect(game.chooseDifficulty('extreme')).toBe(true)
    expect(game.difficulty).toBe('extreme')
    expect(game.chooseDifficulty('nope' as Difficulty)).toBe(false)
    game.start(1)
    expect(game.world.difficulty).toBe('extreme')
    expect(game.chooseDifficulty('easy')).toBe(false)
    expect(game.difficulty).toBe('extreme')
  })

  it('a carry climb\'s jar reads waiting on its cell, held when carried, dropped when let fall elsewhere, home at the end', () => {
    const height = ROUND_ROWS * 2
    const climbRound = arenaRound({
      2: `${'.'.repeat(14)}D${'.'.repeat(15)}`,
      [height - 2]: `${'.'.repeat(3)}1${'.'.repeat(6)}J${'.'.repeat(19)}`,
    }, { id: 'carry', goal: 'carry' }, height)
    const game = new BubbleGame({ rounds: [climbRound] })
    game.start(1)
    const jar = game.world.climb!.jar!
    expect(game.climb?.jar).toBe('waiting')
    jar.holder = 0
    expect(game.climb?.jar).toBe('held')
    jar.holder = -1
    const body = jar.body as { x: number; y: number }
    const [x, y] = [body.x, body.y]
    body.y = y + TILE * 2
    expect(game.climb?.jar).toBe('waiting')
    body.y = y - TILE * 6
    expect(game.climb?.jar).toBe('dropped')
    body.y = y
    body.x = x + TILE * 3
    expect(game.climb?.jar).toBe('dropped')
    jar.home = true
    expect(game.climb?.jar).toBe('home')
  })

  it('a transition says it does not rise', () => {
    const game = new BubbleGame({ rounds: ROUNDS })
    game.start(1)
    for (let i = 0; i < 20000 && game.state !== 'transition'; i++) {
      if (game.state === 'playing') game.world.enemies.length = 0
      game.step([])
    }
    expect(game.transition?.rise).toBe(false)
  })

  it('a maze room runs only the maze: the bees stand on its hexes', () => {
    const { maze } = arenaMaze(MAP)
    const room = { ...arenaRound(), ...maze.parsed.definition, kind: 'maze' as const, maze: maze.parsed.definition }
    const game = new BubbleGame({ rounds: [{ ...room, map: arenaRound().map }] })
    game.start(1)
    expect(game.world.maze).not.toBeNull()
    for (let i = 0; i < Math.ceil(INTRO_TIME / STEP) + 10; i++) game.step([{ left: false, right: true, jump: false, blow: false }])
    expect(game.state).toBe('playing')
    const walker = game.world.maze!.walkers[0]
    expect(boxCenterX(game.players[0].body)).toBeCloseTo(walkerCenter(game.world.maze!.parsed, walker).x)
    expect(game.players[0].grounded).toBe(true)
  })
})

// ── the flourish's hold ──────────────────────────────────────────────────

describe('a flourish\'s hold (§1.194)', () => {
  const IDLE = { left: false, right: false, jump: false, blow: false }
  const HOLD_STEPS = Math.round(FLOURISH_HOLD / STEP)

  /** A round with a moth flying far from the bee, played in and settled. */
  function settled(): BubbleGame {
    const game = new BubbleGame({ rounds: [arenaRound({ 6: `${'.'.repeat(24)}m${'.'.repeat(5)}` }, { id: 'moth' })] })
    game.start(1)
    for (let i = 0; i < 20000 && game.state !== 'playing'; i++) game.step([])
    for (let i = 0; i < 30; i++) game.step([IDLE])
    game.drainEvents()
    expect(game.state).toBe('playing')
    expect(game.players[0].grounded).toBe(true)
    return game
  }

  const snapshot = (game: BubbleGame) => structuredClone({
    enemies: game.world.enemies, time: game.world.time, playTime: game.world.playTime, hurry: game.world.hurry,
    bubbles: game.world.bubbles, items: game.world.items, players: game.players, readout: [game.state, game.transition],
  })

  it('holds the pests, the clocks and both bees still, then lets go on its own', () => {
    const game = settled()
    const before = snapshot(game)
    game.world.flourish = { player: 0, kind: 'thunder-flower', left: FLOURISH_HOLD }
    for (let i = 0; i < HOLD_STEPS; i++) game.step([{ left: false, right: true, jump: false, blow: false }])
    expect(game.world.flourish).toBeNull()
    expect(snapshot(game)).toStrictEqual(before)
    expect(game.drainEvents()).toEqual([])
    // The world it held moves again on the next step.
    game.step([IDLE])
    expect(game.world.time).toBeGreaterThan(before.time)
    expect(game.world.enemies).not.toStrictEqual(before.enemies)
  })

  it('a jump pressed and let go during the hold fires on the first step after it', () => {
    const game = settled()
    game.world.flourish = { player: 0, kind: 'perk-stage', left: FLOURISH_HOLD }
    const pressed = { ...IDLE, jump: true }
    for (let i = 0; i < HOLD_STEPS; i++) game.step([i === 3 ? pressed : IDLE])
    expect(game.world.flourish).toBeNull()
    expect(game.drainEvents().filter(event => event.type === 'jump')).toEqual([])
    expect(game.players[0].grounded).toBe(true)
    game.step([IDLE])
    expect(game.drainEvents().filter(event => event.type === 'jump')).toEqual([{ type: 'jump', player: 0 }])
    expect(game.players[0].grounded).toBe(false)
  })
})

// ── the arena ────────────────────────────────────────────────────────────

describe('the arena\'s plan helpers', () => {
  const LAYOUT: SectionLayout = {
    id: 'standard', name: 'Standard', slots: 6, fixed: [6], tall: [4],
    easy: [1, 2, 3], hard: [4, 5], gate: null, challenge: null, wander: null, bonus: null, keepsakes: [2, 3, 5], tasks: [],
  }
  const round = (id: string): PlannedRound => ({ sig: id, definition: arenaRound({}, { id }) })
  const worldOf = (index: number): PlannedWorld => ({
    id: `w${index}`, name: `World ${index}`, look: 'meadow', layout: LAYOUT,
    fixed: { 6: round(`fixed-${index}`) }, easy: [round(`easy-${index}`)], hard: [round(`hard-${index}`)], bonus: [],
    gem: null, boss: null, maze: null, keepsakes: null, keepsakeNames: null, ladder: null, offers: [], tasks: [],
  })

  it('arenaLaid lays every slot with trapHoldAt\'s hold and nothing dealt', () => {
    const plan = arenaPlan(worldOf(0), worldOf(1))
    const laid = arenaLaid(plan)
    expect(laid).toHaveLength(12)
    for (const entry of laid) {
      expect(entry.trapHold).toBe(trapHoldAt(entry.world, entry.slot, LAYOUT))
      expect([entry.passive, entry.compass, entry.reed, entry.task]).toEqual([null, null, null, null])
    }
    expect(laid.map(entry => entry.keepsake).slice(0, 6)).toEqual([-1, 0, 1, -1, 2, -1])
    expect(laid[5].tier).toBe('fixed')
  })

  it('game.slot names the laid round\'s place in plan mode and is null in flat mode', () => {
    const plan = arenaPlan(worldOf(0), worldOf(1))
    const laid = layOutCampaign(plan, 5, 1)
    const game = new BubbleGame({ rounds: ROUNDS })
    game.start(1, 0, { seed: 5 })
    expect(game.slot).toBeNull()
    for (const index of [0, 3, 7]) {
      game.start(1, index, { seed: 5, plan })
      const entry = laid[index]
      expect(game.slot).toEqual({
        world: `w${entry.world}`, worldName: `World ${entry.world}`, slot: entry.slot, slots: 6, tier: entry.tier,
      })
    }
  })

  it('arenaWorld takes a level and a run', () => {
    const run = newRun(9)
    const { world } = arenaWorld(arenaRound(), 1, 1, 'extreme', run)
    expect(world.difficulty).toBe('extreme')
    expect(world.run).toBe(run)
    expect(arenaWorld().world.difficulty).toBe('normal')
  })
})
