// games/bubble/engine/game.spec.ts

import { describe, expect, it } from 'vitest'
import { CAMPAIGN } from '../rounds/campaign.js'
import { GEM_ROOMS } from '../rounds/gem-rooms.js'
import type { BossKind, MazeDefinition, RoundDefinition } from '../rounds/round-format.js'
import { MAX_ROUND_ROWS, ROUND_ROWS, WORLD_IDS } from '../rounds/round-format.js'
import { arenaMap, arenaRound, held } from './arena.test.js'
import { bossCanHurt, damageBoss } from './boss.js'
import type { CampaignPlan, PlannedBoss, PlannedRound, PlannedWorld } from './campaign-plan.js'
import { layOutCampaign } from './campaign-plan.js'
import {
  BONUS_PERFECT_SCORE, BONUS_TIME, CLEAR_TIME, CLIMB_DOOR_SCORE_PER_BAND, CONTINUE_TIME, DEATH_TIME, DIFFICULTY, ENDING_TIME, ESCAPE_TIME,
  GEM_PERFECT_SCORE, GEM_ROOM_TIME, HOLD_LONG, HOLD_MOST, HUSHBELL_DELAY, INTRO_TIME, LETTER_EVERY, LUCKY_SECRETS, MAX_CHASERS, MAX_SPECIAL_BUBBLES,
  MAZE_GATE_TIME, MID_BOSS_HEALTH_SHARE, NO_CONTINUE_HOLD, PASSIVE_TRAP_HOLDS, POWER_UP_DELAY, POWER_UP_WEIGHTS,
  SHOT_DISTANCE_MAX, SHOT_DISTANCE_MIN, SPECIAL_EVERY, START_LIVES, STEP, TILE, TRANSITION_TIME, WARP_ROUNDS,
  WAX_SHIELD_ITEM_SHARE, WORLD_HEIGHT,
} from './constants.js'
import type { GemRooms } from './game.js'
import { BubbleGame, DETOUR_ORDER } from './game.js'
import { grantPassive } from './passives.js'
import { boxCenterX, boxCenterY, distance } from './geometry.js'
import { createEnemy, defeatEnemy } from './enemies.js'
import { collectItem, dropDefeatTreat, spawnPowerUp, spawnTreat } from './items.js'
import { killPlayer } from './player.js'
import { collectLetter, keepsakeKey } from './scoring.js'
import type {
  BeeSwitch, DrawnPowerUp, GameEvent, ItemEffect, PlannedItem, PlayerInput, PlayerSlot, PowerUpKind, SectionLayout,
} from './types.js'
import { BEE_SWITCHES, defaultBeeSettings, DIFFICULTIES, plainPerkStages } from './types.js'
import { startChain, viewBottom } from './world.js'

const seconds = (time: number): number => Math.ceil(time * 60) + 1

/** One pest, shut in a pen of its own at the right, so the bee is never hurt. */
const PENNED: Readonly<Record<number, string>> = {
  20: '.................####.........',
  21: '.................#..#.........',
  22: '.................#..#.........',
  23: '.................#..#.........',
  24: '...1.............#a.#.........',
}

function normal(id: string, extra: Partial<RoundDefinition> = {}): RoundDefinition {
  return arenaRound(PENNED, { id, name: id, ...extra })
}

const BONUS = arenaRound({ 18: '..*..*..*..*..*..*..*..*......' }, { id: 'bonus', name: 'bonus', kind: 'bonus' })
const BOSS = arenaRound({ 6: '..............@...............' }, { id: 'boss', name: 'boss', kind: 'boss' })
const GEM = arenaRound({ 18: '...*....*....*....*....*......' }, { id: 'gem', name: 'gem', kind: 'gem' })

/** normal, bonus, normal, boss */
const SHORT = [normal('first'), BONUS, normal('third'), BOSS]
/** five normal rounds and the boss */
const LONG = [normal('n1'), normal('n2'), normal('n3'), normal('n4'), normal('n5'), BOSS]

function play(game: BubbleGame, steps: number, inputs: PlayerInput[] = []): GameEvent[] {
  const events: GameEvent[] = []
  for (let i = 0; i < steps; i++) {
    game.step(inputs)
    events.push(...game.drainEvents())
  }
  return events
}

function types(events: GameEvent[]): string[] {
  return events.map(event => event.type)
}

function playing(rounds: RoundDefinition[], at = 0, players: 1 | 2 = 1, seed = 7): BubbleGame {
  const game = new BubbleGame({ rounds, seed })
  game.start(players, at)
  play(game, seconds(INTRO_TIME))
  expect(game.state).toBe('playing')
  return game
}

function ids(rounds: readonly RoundDefinition[]): string[] {
  return rounds.map(round => round.id)
}

/** Win the round being played and float on until the next one's banner. */
function clearAndFloatOn(game: BubbleGame): void {
  game.world.enemies = []
  play(game, 1)
  expect(game.state).toBe('clear')
  play(game, seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
  expect(game.state).toBe('intro')
}

/** The only bee loses its last life: game over. */
function loseTheGame(game: BubbleGame): void {
  const bee = game.players[0]
  bee.lives = 1
  bee.invulnerable = 0
  killPlayer(game.world, bee)
  play(game, seconds(DEATH_TIME))
  expect(game.state).toBe('gameover')
}

/** Wound the wax moth until it dies, then play until its round is cleared. */
function beatTheMoth(game: BubbleGame): void {
  const boss = game.world.boss!
  let steps = 0
  while (!bossCanHurt(boss) && steps++ < 60 * 5) play(game, 1)
  for (let hit = 0; hit < boss.maxHp; hit++) damageBoss(game.world, 0, 200, 100)
  expect(boss.hp).toBe(0)
  steps = 0
  while (game.state === 'playing' && steps++ < 60 * 10) play(game, 1)
  expect(game.state).toBe('clear')
}

/** No bee can be hurt or run out of lives: the round plays on as long as a test needs. */
function keepAlive(game: BubbleGame): void {
  for (const bee of game.players) {
    bee.invulnerable = 1
    bee.lives = START_LIVES
  }
}

describe('the title screen', () => {
  it('shows round one with its pests and no bees, and makes no sound', () => {
    const game = new BubbleGame({ rounds: SHORT })
    expect(game.state).toBe('ready')
    expect(game.players).toHaveLength(0)
    expect(game.world.enemies.length).toBeGreaterThan(0)
    expect(play(game, 120)).toEqual([])
  })

  it('refuses an empty campaign', () => {
    expect(() => new BubbleGame({ rounds: [] })).toThrow()
  })
})

describe('a round', () => {
  it('starts with its banner, then play', () => {
    const game = new BubbleGame({ rounds: SHORT })
    game.start(1)
    expect(game.state).toBe('intro')
    expect(types(game.drainEvents())).toContain('round-start')
    expect(game.players).toHaveLength(1)
    play(game, seconds(INTRO_TIME))
    expect(game.state).toBe('playing')
  })

  it('is cleared when its last pest is gone, then the bees float on to the next', () => {
    const game = playing(SHORT)
    game.world.enemies = []
    const events = play(game, 1)
    expect(game.state).toBe('clear')
    expect(types(events)).toContain('round-clear')
    play(game, seconds(CLEAR_TIME))
    expect(game.state).toBe('transition')
    expect(game.transition?.from.index).toBe(0)
    expect(game.transition?.to.index).toBe(1)
    expect(game.players[0].phase).toBe('carried')
    play(game, seconds(TRANSITION_TIME))
    expect(game.state).toBe('intro')
    expect(game.roundIndex).toBe(1)
    expect(game.players[0].phase).toBe('playing')
  })

  it('the same seed and the same keys play the same game', () => {
    const script = (step: number): PlayerInput[] => [held({
      right: step % 180 < 90,
      left: step % 180 >= 90,
      jump: step % 47 === 0,
      blow: step % 23 === 0,
    })]
    const run = (): string => {
      const game = new BubbleGame({ rounds: SHORT, seed: 99 })
      game.start(1)
      const log: string[] = []
      for (let i = 0; i < 1500; i++) {
        game.step(script(i))
        for (const event of game.drainEvents()) log.push(JSON.stringify(event))
      }
      const bee = game.players[0]
      log.push(`${bee.score} ${bee.body.x.toFixed(6)} ${bee.body.y.toFixed(6)} ${game.world.bubbles.length}`)
      return log.join('\n')
    }
    expect(run()).toBe(run())
  })

  it('...over a whole long round too: hurry, the smoke, letters and specials', () => {
    const script = (step: number): PlayerInput[] => [held({
      right: step % 240 < 120,
      left: step % 240 >= 120,
      jump: step % 53 === 0,
      blow: step % 19 === 0,
    })]
    const run = (): string => {
      // Seed 5: wave 3's draws (POWER_UP_CHANCE 0.95, the families) moved
      // seed 99's run off its letters; this one reaches all four again.
      const game = new BubbleGame({ rounds: [normal('long', { hurry: 10, special: 'stinger' }), BOSS], seed: 5 })
      game.start(1)
      const log: string[] = []
      for (let i = 0; i < 60 * 70; i++) {
        for (const bee of game.players) bee.lives = START_LIVES
        game.step(script(i))
        for (const event of game.drainEvents()) log.push(JSON.stringify(event))
        if (i % 30) continue
        const world = game.world
        const at = (x: number, y: number): string => `${x.toFixed(4)},${y.toFixed(4)}`
        log.push([
          game.state,
          ...world.bubbles.map(bubble => `${at(bubble.x, bubble.y)} ${JSON.stringify(bubble.cargo)}`),
          ...world.enemies.map(enemy => `${at(enemy.body.x, enemy.body.y)} ${enemy.phase} ${enemy.angry}`),
          ...world.chasers.map(chaser => at(chaser.x, chaser.y)),
          ...world.items.map(item => `${at(item.body.x, item.body.y)} ${item.power ?? item.treat}`),
          ...game.players.map(bee => `${at(bee.body.x, bee.body.y)} ${bee.score}`),
        ].join(' | '))
      }
      return log.join('\n')
    }
    const first = run()
    // The round reached everything a stray Math.random could hide in.
    for (const sign of ['"type":"hurry"', '"type":"chaser"', '{"type":"letter"', '{"type":"special"']) {
      expect(first).toContain(sign)
    }
    expect(run()).toBe(first)
  })
})

describe('losing', () => {
  it('when every bee is out the game is over; a continue replays the round with fresh bees', () => {
    const game = playing(SHORT)
    const bee = game.players[0]
    bee.score = 1234
    bee.lives = 1
    killPlayer(game.world, bee)
    const events = play(game, seconds(DEATH_TIME))
    expect(game.state).toBe('gameover')
    expect(types(events)).toContain('game-over')
    expect(game.continueTime).toBeGreaterThan(CONTINUE_TIME - 0.1)
    expect(game.continueGame()).toBe(true)
    expect(game.state).toBe('intro')
    expect(game.roundIndex).toBe(0)
    expect(game.players[0].lives).toBe(START_LIVES)
    expect(game.players[0].score).toBe(0)
  })

  it('too late to continue', () => {
    const game = playing(SHORT)
    const bee = game.players[0]
    bee.lives = 1
    killPlayer(game.world, bee)
    play(game, seconds(DEATH_TIME) + seconds(CONTINUE_TIME))
    expect(game.state).toBe('gameover')
    expect(game.continueGame()).toBe(false)
  })

  it('one bee out of two plays on', () => {
    const game = playing(SHORT, 0, 2)
    const [yellow] = game.players
    yellow.lives = 1
    killPlayer(game.world, yellow)
    play(game, seconds(DEATH_TIME))
    expect(yellow.phase).toBe('out')
    expect(game.state).toBe('playing')
  })
})

describe('the bonus room', () => {
  it('every drop collected scores the perfect bonus and ends the room', () => {
    const game = playing(SHORT, 1)
    const bee = game.players[0]
    const drops = game.world.items.filter(item => item.floating)
    expect(drops).toHaveLength(8)
    expect(game.world.bonus?.total).toBe(8)
    for (const drop of drops) collectItem(game.world, bee, drop)
    const events = play(game, 1)
    expect(types(events)).toContain('bonus-perfect')
    expect(bee.score).toBeGreaterThanOrEqual(BONUS_PERFECT_SCORE)
    expect(game.state).toBe('clear')
  })

  it('ends when its clock runs out', () => {
    const game = playing(SHORT, 1)
    play(game, seconds(BONUS_TIME))
    expect(game.state).toBe('clear')
    expect(game.world.items.filter(item => item.floating)).toHaveLength(0)
  })
})

describe('a gem room', () => {
  const ROUNDS = [normal('first'), GEM, normal('third'), BOSS]

  it('every gem collected scores the perfect bonus of a gem room and ends the room', () => {
    const game = playing(ROUNDS, 1)
    const bee = game.players[0]
    const drops = game.world.items.filter(item => item.floating)
    expect(drops).toHaveLength(5)
    expect(game.world.bonus).toEqual({ timer: GEM_ROOM_TIME, total: 5, collected: 0 })
    for (const drop of drops) collectItem(game.world, bee, drop)
    const events = play(game, 1)
    expect(events).toContainEqual({ type: 'bonus-perfect', score: GEM_PERFECT_SCORE })
    expect(bee.score).toBeGreaterThanOrEqual(GEM_PERFECT_SCORE)
    expect(game.state).toBe('clear')
  })

  it('ends when its shorter clock runs out', () => {
    const game = playing(ROUNDS, 1)
    play(game, Math.floor(GEM_ROOM_TIME * 60) - 2)
    expect(game.state).toBe('playing')
    play(game, 4)
    expect(game.state).toBe('clear')
  })
})

describe('the settings of each bee', () => {
  it('start with every switch on and the usual bubble distance', () => {
    const game = new BubbleGame({ rounds: SHORT, seed: 7 })
    expect(game.beeSettings(0)).toEqual(defaultBeeSettings())
    expect(game.beeSettings(1)).toEqual(defaultBeeSettings())
    expect(game.beeSettings(0)).not.toBe(game.beeSettings(1))
  })

  it('are the very settings the bee in play reads, so a change counts from the next step', () => {
    const game = playing(SHORT, 0, 2)
    expect(game.players[0].settings).toBe(game.beeSettings(0))
    expect(game.players[1].settings).toBe(game.beeSettings(1))
    game.setBeeSwitch(1, 'clover', false)
    expect(game.players[1].settings.switches.clover).toBe(false)
    expect(game.players[0].settings.switches.clover).toBe(true)
  })

  it('switch any of the high jump and the perks, and nothing else', () => {
    const game = new BubbleGame({ rounds: SHORT, seed: 7 })
    for (const key of BEE_SWITCHES) {
      game.setBeeSwitch(0, key, false)
      expect(game.beeSettings(0).switches[key], key).toBe(false)
      game.setBeeSwitch(0, key, true)
      expect(game.beeSettings(0).switches[key], key).toBe(true)
    }
    game.setBeeSwitch(0, 'toString' as BeeSwitch, false)
    expect(Object.keys(game.beeSettings(0).switches)).toEqual([...BEE_SWITCHES])
  })

  it('keep the bubble distance within its limits, and ignore what is not a number', () => {
    const game = new BubbleGame({ rounds: SHORT, seed: 7 })
    game.setShotDistance(0, 1.5)
    expect(game.beeSettings(0).shotDistance).toBe(1.5)
    game.setShotDistance(0, 99)
    expect(game.beeSettings(0).shotDistance).toBe(SHOT_DISTANCE_MAX)
    game.setShotDistance(0, 0)
    expect(game.beeSettings(0).shotDistance).toBe(SHOT_DISTANCE_MIN)
    game.setShotDistance(0, Number.NaN)
    game.setShotDistance(0, Infinity)
    expect(game.beeSettings(0).shotDistance).toBe(SHOT_DISTANCE_MIN)
    expect(game.beeSettings(1).shotDistance).toBe(1)
  })

  it('last through a new game and a continue', () => {
    const game = new BubbleGame({ rounds: LONG, seed: 7 })
    game.setBeeSwitch(0, 'high-jump', false)
    game.setShotDistance(0, 1.2)
    game.start(1)
    play(game, seconds(INTRO_TIME))
    expect(game.players[0].settings.switches['high-jump']).toBe(false)
    loseTheGame(game)
    expect(game.continueGame()).toBe(true)
    expect(game.players[0].settings).toBe(game.beeSettings(0))
    expect([game.beeSettings(0).switches['high-jump'], game.beeSettings(0).shotDistance]).toEqual([false, 1.2])
    game.start(1)
    expect(game.players[0].settings).toBe(game.beeSettings(0))
    expect(game.beeSettings(0).shotDistance).toBe(1.2)
  })
})

describe('perks between rounds', () => {
  it('a bee keeps its perks into the next round, and loses them with a life', () => {
    const game = playing(LONG)
    const bee = game.players[0]
    bee.powers.clover = true
    bee.powers.umbrella = true
    clearAndFloatOn(game)
    play(game, seconds(INTRO_TIME))
    expect(game.roundIndex).toBe(1)
    expect([bee.powers.clover, bee.powers.umbrella]).toEqual([true, true])
    bee.invulnerable = 0
    killPlayer(game.world, bee)
    expect([bee.powers.clover, bee.powers.umbrella]).toEqual([false, false])
  })
})

describe('skipping ahead', () => {
  it('a completed word clears the round at once', () => {
    const game = playing(SHORT)
    game.world.wordComplete = true
    play(game, 1)
    expect(game.state).toBe('clear')
    expect(game.world.enemies.filter(enemy => enemy.phase !== 'defeated')).toHaveLength(0)
  })

  it('a dandelion carries the bees three rounds on', () => {
    const game = playing(LONG)
    game.world.warp = 3
    const events = play(game, 1)
    expect(types(events)).toContain('warp')
    play(game, seconds(CLEAR_TIME))
    expect(game.transition?.to.index).toBe(3)
  })

  it('never past the wax moth', () => {
    const game = playing(LONG, 3)
    game.world.warp = 3
    play(game, 1)
    expect(game.state).toBe('playing')
    expect(game.world.warp).toBe(0)
  })

  it('each round knows whether a dandelion picked up there would be kept, the rounds floated on to as well', () => {
    // From the third round on, a warp would reach the wax moth.
    const allowed = [true, true, false, false, false, false]
    expect(new BubbleGame({ rounds: LONG }).world.warpAllowed).toBe(true)
    expect(new BubbleGame({ rounds: [normal('n1'), BOSS] }).world.warpAllowed).toBe(false)
    for (let at = 0; at < LONG.length; at++) {
      const game = playing(LONG, at)
      expect(game.world.warpAllowed, `round ${at}`).toBe(allowed[at])
      game.world.warp = 3
      expect(types(play(game, 1)).includes('warp'), `round ${at}`).toBe(allowed[at])
    }
    const game = playing(LONG)
    for (const at of [1, 2, 3]) {
      clearAndFloatOn(game)
      expect(game.roundIndex).toBe(at)
      expect(game.world.warpAllowed, `round ${at}`).toBe(allowed[at])
      play(game, seconds(INTRO_TIME))
    }
  })

  it('a dandelion picked up after the round is won still carries the bees on', () => {
    const game = playing(LONG)
    game.world.enemies = []
    play(game, 1)
    expect(game.state).toBe('clear')
    collectItem(game.world, game.players[0], spawnPowerUp(game.world, { kind: 'dandelion' })!)
    expect(types(play(game, 1))).toContain('warp')
    expect(game.world.warp).toBe(0)
    play(game, seconds(CLEAR_TIME))
    expect(game.transition?.to.index).toBe(3)
  })

  it('...and, picked up then, still never past the wax moth', () => {
    const game = playing(LONG, 3)
    game.world.enemies = []
    play(game, 1)
    collectItem(game.world, game.players[0], spawnPowerUp(game.world, { kind: 'dandelion' })!)
    expect(types(play(game, 1))).not.toContain('warp')
    expect(game.world.warp).toBe(0)
    play(game, seconds(CLEAR_TIME))
    expect(game.transition?.to.index).toBe(4)
  })

  it('a word completed in the bonus room or the final round gives its bee but ends nothing', () => {
    for (const at of [1, 3]) {
      const game = playing(SHORT, at)
      const bee = game.players[0]
      bee.letters = [true, true, true, true, false]
      collectLetter(game.world, 0, 4)
      const events = types(play(game, 1))
      expect(events).toContain('word')
      expect(events).not.toContain('round-clear')
      expect(bee.lives).toBe(START_LIVES + 1)
      expect(game.world.wordComplete).toBe(false)
      play(game, 60)
      expect(game.state).toBe('playing')
      if (at === 3) expect(game.world.boss?.defeated).toBe(false)
    }
  })
})

describe('a pest beaten in the wax shield, near the wax moth', () => {
  /** The bee beats a pest with its wax shield up; count the power-ups `n` of
   *  that pest's drops would grow in the round in play. */
  function shieldedDrops(game: BubbleGame, n: number): Map<PowerUpKind, number> {
    const world = game.world
    const [bee] = game.players
    bee.shield = 5
    const pest = createEnemy(world, 'ant', 200, 24 * TILE, 1, { entering: false })
    defeatEnemy(world, pest, startChain(world), bee.slot)
    expect(pest.shielded).toBe(true)
    world.enemies = world.enemies.filter(enemy => enemy !== pest)
    const counts = new Map<PowerUpKind, number>()
    for (let i = 0; i < n; i++) {
      world.items = []
      world.events = []
      dropDefeatTreat(world, pest)
      for (const item of world.items) if (item.kind === 'power') counts.set(item.power!, (counts.get(item.power!) ?? 0) + 1)
    }
    world.items = []
    world.events = []
    return counts
  }

  const total = (counts: Map<PowerUpKind, number>): number => [...counts.values()].reduce((sum, count) => sum + count, 0)

  it('never drops a dandelion where a warp would reach the wax moth: it could carry no one on', () => {
    const n = 8000
    const counts = shieldedDrops(playing(LONG, 3), n)
    expect(Math.abs(total(counts) / n - WAX_SHIELD_ITEM_SHARE)).toBeLessThan(0.02)
    expect(counts.has('dandelion')).toBe(false)
    expect(counts.has('wax-shield')).toBe(false)
  })

  it('drops one at its weight\'s share where a warp is allowed', () => {
    const counts = shieldedDrops(playing(LONG), 8000)
    const weights = (Object.keys(POWER_UP_WEIGHTS) as DrawnPowerUp[]).filter(kind => kind !== 'wax-shield')
    const share = POWER_UP_WEIGHTS.dandelion / weights.reduce((sum, kind) => sum + POWER_UP_WEIGHTS[kind], 0)
    expect(Math.abs((counts.get('dandelion') ?? 0) / total(counts) - share)).toBeLessThan(0.02)
  })

  it('follows a list from the hive that brings the wax moth within reach', () => {
    const game = playing(LONG)
    game.useRounds([normal('n1'), normal('n2'), BOSS])
    const counts = shieldedDrops(game, 8000)
    expect(total(counts)).toBeGreaterThan(0)
    expect(counts.has('dandelion')).toBe(false)
  })

  it('drops none once a warp is kept in the round, as warps do not add up; the round landed on may again', () => {
    const rounds = [...['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'].map(id => normal(id)), BOSS]
    const game = playing(rounds)
    game.world.warp = 3
    expect(types(play(game, 1))).toContain('warp')
    expect(game.world.warpAllowed).toBe(false)
    // A second dandelion taken now would carry no one: none grows.
    game.world.warp = 3
    expect(types(play(game, 1))).not.toContain('warp')
    const counts = shieldedDrops(game, 8000)
    expect(total(counts)).toBeGreaterThan(0)
    expect(counts.has('dandelion')).toBe(false)
    // A list from the hive arriving now does not bring it back.
    game.useRounds([...rounds])
    expect(game.world.warpAllowed).toBe(false)
    play(game, seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
    expect(game.roundIndex).toBe(3)
    expect(game.world.warpAllowed).toBe(true)
  })
})

describe('the end of the campaign', () => {
  it('beating the wax moth ends the lap; the next lap starts from round one', () => {
    const game = playing(SHORT, 3)
    expect(game.world.boss).not.toBeNull()
    beatTheMoth(game)
    const events = play(game, seconds(CLEAR_TIME))
    expect(game.state).toBe('ending')
    expect(types(events)).toContain('ending')
    play(game, seconds(ENDING_TIME))
    expect(game.state).toBe('intro')
    expect(game.lap).toBe(2)
    expect(game.roundIndex).toBe(0)
  })

  it('a bee that loses its last life as the last round ends stays out on the next lap', () => {
    // The wax moth's round, and a campaign whose last round is a normal one.
    for (const rounds of [SHORT, [normal('only')]]) {
      const game = playing(rounds, rounds.length - 1)
      if (game.world.boss) beatTheMoth(game)
      else game.world.enemies = []
      for (let i = 0; i < 60 * 10 && (game.state !== 'clear' || game.stateTime < CLEAR_TIME - DEATH_TIME / 2); i++) {
        play(game, 1)
      }
      expect(game.state).toBe('clear')
      const bee = game.players[0]
      bee.lives = 1
      bee.invulnerable = 0
      killPlayer(game.world, bee)
      expect(bee.phase).toBe('dying')
      play(game, seconds(DEATH_TIME / 2))
      expect(game.state).toBe('ending')
      expect(bee.phase).toBe('out')
      play(game, seconds(ENDING_TIME))
      expect(game.lap).toBe(2)
      expect(bee.phase).toBe('out')
      expect(bee.lives).toBe(0)
    }
  })
})

describe('rounds from the hive, arriving after the game began', () => {
  /** n1 n3 n4 n5 boss: one round tile was skipped. */
  const SKIPPING = LONG.filter(round => round.id !== 'n2')
  /** A short campaign of the hive's own, without the rounds in play. */
  const MINE = [normal('h1'), normal('h2'), BOSS]

  it('on the title screen they are the campaign at once', () => {
    const game = new BubbleGame({ rounds: SHORT })
    game.useRounds(LONG)
    expect(ids(game.rounds)).toEqual(ids(LONG))
    expect(game.world.definition.id).toBe('n1')
    game.start(1)
    expect(game.world.definition.id).toBe('n1')
  })

  it('with a round skipped, the round after the one in play is the next in the new list', () => {
    const game = new BubbleGame({ rounds: LONG, seed: 7 })
    game.start(1, 3)
    play(game, 1)
    game.useRounds(SKIPPING)
    expect(ids(game.rounds)).toEqual(ids(SKIPPING))
    expect(game.roundIndex).toBe(2)
    play(game, seconds(INTRO_TIME))
    clearAndFloatOn(game)
    expect(game.world.definition.id).toBe('n5')
    expect(game.roundIndex).toBe(3)
  })

  it('with a round skipped, a continue replays the round that was lost', () => {
    const game = playing(LONG, 3)
    loseTheGame(game)
    game.useRounds(SKIPPING)
    expect(game.continueGame()).toBe(true)
    expect(game.world.definition.id).toBe('n4')
    expect(game.roundIndex).toBe(2)
  })

  it('arriving while the bees float to the next round, they follow the round arriving', () => {
    const game = playing(LONG)
    game.world.enemies = []
    play(game, 1)
    play(game, seconds(CLEAR_TIME))
    expect(game.state).toBe('transition')
    game.useRounds(LONG.slice(1))
    const events = play(game, seconds(TRANSITION_TIME))
    expect(events).toContainEqual({ type: 'round-start', index: 0 })
    expect(game.roundIndex).toBe(0)
    play(game, seconds(INTRO_TIME))
    clearAndFloatOn(game)
    expect(game.world.definition.id).toBe('n3')
  })

  it('a dandelion reads the new list for the wax moth', () => {
    const ahead = [normal('n4'), normal('a'), normal('b'), normal('c'), BOSS]
    const game = playing(LONG, 3)
    game.useRounds(ahead)
    game.world.warp = 3
    expect(types(play(game, 1))).toContain('warp')
    play(game, seconds(CLEAR_TIME))
    expect(game.transition?.to.definition.id).toBe('c')
  })

  it('the round in play learns at once whether the new list lets a dandelion carry the bees on', () => {
    const game = playing(LONG)
    expect(game.world.warpAllowed).toBe(true)
    game.useRounds([normal('n1'), normal('n2'), BOSS])
    expect(game.world.warpAllowed).toBe(false)
    const further = playing(LONG, 3)
    expect(further.world.warpAllowed).toBe(false)
    further.useRounds([normal('n4'), normal('a'), normal('b'), normal('c'), BOSS])
    expect(further.world.warpAllowed).toBe(true)
  })

  it('a list arriving after a dandelion was taken still never carries the bees past the wax moth', () => {
    const game = playing(LONG)
    game.world.warp = 3
    expect(types(play(game, 1))).toContain('warp')
    game.useRounds([normal('n1'), normal('n2'), BOSS])
    play(game, seconds(CLEAR_TIME))
    expect(game.state).toBe('transition')
    expect(game.transition?.to.definition.id).toBe('n2')
  })

  it('a list without the round in play waits: the game plays on from the old one until it starts again', () => {
    const game = playing(LONG, 3)
    game.useRounds(MINE)
    expect(ids(game.rounds)).toEqual(ids(LONG))
    clearAndFloatOn(game)
    expect(game.world.definition.id).toBe('n5')
    play(game, seconds(INTRO_TIME))
    loseTheGame(game)
    expect(game.continueGame()).toBe(true)
    expect(game.world.definition.id).toBe('n5')
    game.start(1, 1)
    expect(ids(game.rounds)).toEqual(ids(MINE))
    expect(game.world.definition.id).toBe('h2')
    expect(game.roundIndex).toBe(1)
  })

  it('the game restarts on the new list during the banner of the round it opened at', () => {
    const found = new BubbleGame({ rounds: LONG, seed: 7 })
    found.start(1, 3)
    play(found, 1)
    found.useRounds(SKIPPING)
    found.start(1, 2)
    expect(found.state).toBe('intro')
    expect(found.world.definition.id).toBe('n4')

    const waiting = new BubbleGame({ rounds: LONG, seed: 7 })
    waiting.start(1, 3)
    play(waiting, 1)
    waiting.useRounds(MINE)
    waiting.start(1, 0)
    expect(waiting.state).toBe('intro')
    expect(waiting.world.definition.id).toBe('h1')
  })

  it('a restart while a longer list waits counts its rounds in that list, not the one in play', () => {
    const longer = [normal('h1'), normal('h2'), normal('h3'), normal('h4'), normal('h5'), BOSS]
    const game = playing(SHORT)
    game.useRounds(longer)
    expect(game.rounds.length).toBe(SHORT.length)
    game.start(1, 4)
    expect(game.world.definition.id).toBe('h5')
    expect(game.roundIndex).toBe(4)
    game.start(1, 99)
    expect(game.world.definition.id).toBe('boss')
    expect(game.roundIndex).toBe(longer.length - 1)
  })

  it('a list arriving during the ending, without the wax moth\'s round, is the next lap', () => {
    const game = playing(SHORT, 3)
    beatTheMoth(game)
    play(game, seconds(CLEAR_TIME))
    expect(game.state).toBe('ending')
    game.useRounds([normal('fresh')])
    play(game, seconds(ENDING_TIME))
    expect(game.lap).toBe(2)
    expect(game.world.definition.id).toBe('fresh')
    expect(ids(game.rounds)).toEqual(['fresh'])
  })
})

describe('the round\'s timers', () => {
  /** A normal round that hurries after ten seconds and names a special. */
  const SLOW = [normal('slow', { hurry: 10, special: 'pollen' }), BOSS]

  /** Play `time` seconds of a round with the bees kept alive, calling `each` after every step. */
  function hold(game: BubbleGame, time: number, each: (events: GameEvent[]) => void = () => undefined): void {
    for (let i = 0; i < seconds(time); i++) {
      keepAlive(game)
      game.step([])
      each(game.drainEvents())
    }
    expect(game.state).toBe('playing')
  }

  it('a round taking too long hurries, and then the smoke comes', () => {
    const game = playing([normal('slow', { hurry: 10 }), BOSS])
    const events = play(game, seconds(10))
    expect(types(events)).toContain('hurry')
    play(game, seconds(12))
    expect(game.world.chasers.length).toBeGreaterThan(0)
  })

  it('when the round hurries every pest still standing turns angry', () => {
    const game = playing(SLOW)
    expect(game.world.enemies.some(enemy => enemy.angry)).toBe(false)
    let hurried = false
    hold(game, 10.5, events => { hurried ||= types(events).includes('hurry') })
    expect(hurried).toBe(true)
    const standing = game.world.enemies.filter(enemy => enemy.phase !== 'defeated')
    expect(standing.length).toBeGreaterThan(0)
    expect(standing.every(enemy => enemy.angry)).toBe(true)
  })

  it('the smoke comes puff after puff, never more than MAX_CHASERS at once', () => {
    const game = playing(SLOW)
    let most = 0
    hold(game, 100, () => {
      most = Math.max(most, game.world.chasers.filter(chaser => !chaser.leaving).length)
    })
    expect(most).toBe(MAX_CHASERS)
  })

  it('letter bubbles rise now and then, at most one each LETTER_EVERY', () => {
    const game = playing(SLOW)
    const seen = new Set<number>()
    hold(game, LETTER_EVERY * 4 + 1, () => {
      for (const bubble of game.world.bubbles) if (bubble.cargo.type === 'letter') seen.add(bubble.id)
    })
    expect(seen.size).toBeGreaterThan(0)
    expect(seen.size).toBeLessThanOrEqual(4)
  })

  it('the round\'s special rises now and then, never more than MAX_SPECIAL_BUBBLES showing', () => {
    const game = playing(SLOW)
    let most = 0
    hold(game, SPECIAL_EVERY * (MAX_SPECIAL_BUBBLES + 2), () => {
      const specials = game.world.bubbles.filter(bubble => bubble.cargo.type === 'special' && bubble.phase !== 'popping')
      // Kept from bursting by age, so they pile up against the limit.
      for (const bubble of specials) bubble.life = Infinity
      most = Math.max(most, specials.length)
    })
    expect(most).toBe(MAX_SPECIAL_BUBBLES)
  })

  it('a round that still says the old spark sends up stinger bubbles, and popping one shoots the bee\'s stinger, never a spark', () => {
    const game = playing([normal('old', { hurry: 60, special: 'spark' }), BOSS])
    const heard: GameEvent[] = []
    hold(game, SPECIAL_EVERY + 1, events => { heard.push(...events) })
    const special = game.world.bubbles.find(bubble => bubble.cargo.type === 'special')
    expect(special?.cargo).toEqual({ type: 'special', special: 'stinger' })
    // The round itself is left as it was written.
    expect(game.world.definition.special).toBe('spark')
    const [bee] = game.players
    special!.rising = false
    special!.x = boxCenterX(bee.body)
    special!.y = boxCenterY(bee.body)
    hold(game, 0.1, events => { heard.push(...events) })
    expect(special!.phase).toBe('popping')
    expect(heard).toContainEqual({ type: 'special', special: 'stinger', player: 0, x: expect.any(Number), y: expect.any(Number) })
    expect(heard.some(event => event.type === 'shoot' && event.projectile === 'bee-stinger')).toBe(true)
    // The old special: 'spark' event never comes.
    const specials = heard.filter(event => event.type === 'special').map(event => JSON.stringify(event))
    expect(specials.length).toBeGreaterThan(0)
    for (const special of specials) expect(special).not.toContain('spark')
  })

  it('a power-up grows at most once a round, and not before POWER_UP_DELAY', () => {
    const grown: number[] = []
    for (let seed = 1; seed <= 6; seed++) {
      const game = playing(SLOW, 0, 1, seed)
      let count = 0
      hold(game, POWER_UP_DELAY * 3, events => {
        if (!types(events).includes('power-up')) return
        count += types(events).filter(type => type === 'power-up').length
        expect(game.world.playTime).toBeGreaterThanOrEqual(POWER_UP_DELAY)
      })
      grown.push(count)
    }
    expect(grown.every(count => count <= 1)).toBe(true)
    expect(grown).toContain(1)
  })
})

describe('trampolines in play', () => {
  it('bounce the bee that walks onto one, a pest that falls on one and a treat dropped on one, each heard', () => {
    // Three pads in the floor: under the bee's walk (columns 6-7), under the
    // pest (13-18) and under the treat (24-25).
    const round = arenaRound({ 25: '#####^^#####^^^^^^#####^^#####' }, { id: 'pads', name: 'pads' })
    const game = playing([round])
    game.world.enemies = [createEnemy(game.world, 'ant', 16 * TILE, 22 * TILE, -1, { entering: false })]
    expect(game.world.enemies[0].phase).toBe('active')
    spawnTreat(game.world, 'berry', 25 * TILE, 18 * TILE)
    const bounces: GameEvent[] = []
    for (let i = 0; i < seconds(3); i++) {
      game.players[0].invulnerable = 1
      game.step([held({ right: i < seconds(0.6) })])
      bounces.push(...game.drainEvents().filter(event => event.type === 'trampoline'))
    }
    const at = (event: GameEvent): number => Math.floor((event as { x: number }).x / TILE)
    const on = (cols: readonly number[], from: number, to: number): boolean => cols.some(col => col >= from && col <= to)
    // The bee's bounces are its own, on the first pad (by where its middle is).
    const bee = bounces.filter(event => event.type === 'trampoline' && event.player === 0).map(at)
    expect(bee.length).toBeGreaterThan(0)
    expect(bee.every(col => col >= 5 && col <= 8)).toBe(true)
    // The pest's and the treat's are no bee's.
    const nobody = bounces.filter(event => event.type === 'trampoline' && event.player === -1).map(at)
    expect(on(nobody, 13, 18)).toBe(true)
    expect(on(nobody, 24, 25)).toBe(true)
  })
})

describe('the options in a replay', () => {
  it('the same seed, the same keys and the same options changed at the same steps play the same game', () => {
    const script = (step: number): PlayerInput[] => [0, 1].map(slot => held({
      right: (step + slot * 60) % 180 < 90,
      left: (step + slot * 60) % 180 >= 90,
      jump: step % (41 + slot * 6) === 0,
      blow: step % (19 + slot * 4) === 0,
    }))
    const run = (): string => {
      const game = new BubbleGame({ rounds: SHORT, seed: 99 })
      game.start(2)
      const log: string[] = []
      for (let i = 0; i < 1500; i++) {
        if (i === 200) game.setBeeSwitch(0, 'high-jump', false)
        if (i === 400) game.setShotDistance(1, 1.7)
        if (i === 700) game.setBeeSwitch(1, 'clover', false)
        if (i === 900) game.setShotDistance(0, SHOT_DISTANCE_MIN)
        for (const bee of game.players) bee.lives = START_LIVES
        game.step(script(i))
        for (const event of game.drainEvents()) log.push(JSON.stringify(event))
      }
      for (const bee of game.players) {
        log.push(`${bee.score} ${bee.body.x.toFixed(6)} ${bee.body.y.toFixed(6)} ${JSON.stringify(bee.settings)}`)
      }
      log.push(`${game.world.bubbles.length} ${game.world.viewTop}`)
      return log.join('\n')
    }
    const first = run()
    expect(first).toContain('"high-jump":false')
    expect(run()).toBe(first)
  })
})

// ── the gem rooms and the lucky scores ──────────────────────────────────

const MEADOW_GEM: RoundDefinition = { ...GEM, id: 'meadow-gem', name: 'meadow gem' }
const ORCHARD_GEM: RoundDefinition = { ...GEM, id: 'orchard-gem', name: 'orchard gem', world: 'orchard' }
const GEM_ROOMS_HERE: GemRooms = { meadow: MEADOW_GEM, orchard: ORCHARD_GEM }
const FINAL: RoundDefinition = { ...BOSS, world: 'royal-chamber' }
const orchard = (id: string): RoundDefinition => normal(id, { world: 'orchard' })
/** Two worlds of two rounds each, and the wax moth. */
const TOUR = [normal('m1'), normal('m2'), orchard('o1'), orchard('o2'), FINAL]

function touring(rounds: RoundDefinition[] = TOUR, at = 0, gemRooms: GemRooms = GEM_ROOMS_HERE, players: 1 | 2 = 1): BubbleGame {
  const game = new BubbleGame({ rounds, seed: 7, gemRooms })
  game.start(players, at)
  return game
}

/** From a round's banner (or its play): win it at once and float on to the
 *  next round's banner. A treat room is won by collecting everything in it. */
function goOn(game: BubbleGame): GameEvent[] {
  const events: GameEvent[] = []
  if (game.state === 'intro') events.push(...play(game, seconds(INTRO_TIME)))
  expect(game.state).toBe('playing')
  if (game.world.bonus) {
    for (const drop of game.world.items.filter(item => item.floating)) collectItem(game.world, game.players[0], drop)
  } else {
    game.world.enemies = []
  }
  events.push(...play(game, 1))
  expect(game.state).toBe('clear')
  events.push(...play(game, seconds(CLEAR_TIME) + seconds(TRANSITION_TIME)))
  return events
}

/** The bee in a slot loses one life (it has more) and comes back. */
function loseALife(game: BubbleGame, slot: PlayerSlot = 0): void {
  if (game.state === 'intro') play(game, seconds(INTRO_TIME))
  const bee = game.players[slot]
  bee.invulnerable = 0
  bee.lives = START_LIVES
  killPlayer(game.world, bee)
  play(game, seconds(DEATH_TIME))
  expect(bee.phase).toBe('playing')
}

const idOf = (game: BubbleGame): string => game.world.definition.id
/** A whole shipped world is a few thousand steps; a busy machine gets room to spare. */
const WORLD_TOUR_TIMEOUT = 30_000

describe('the gem room of a world played without a life lost', () => {
  it('opens on the way out of the world, then the game goes on to the next world', () => {
    const game = touring()
    goOn(game)
    expect([idOf(game), game.roundIndex]).toEqual(['m2', 1])
    const into = goOn(game)
    expect(idOf(game)).toBe('meadow-gem')
    expect(game.world.definition.kind).toBe('gem')
    // Not a place in the campaign: the bees are still after round m2.
    expect(game.roundIndex).toBe(1)
    expect(ids(game.rounds)).toEqual(ids(TOUR))
    expect(into).toContainEqual({ type: 'transition', from: 1, to: 1 })
    expect(into).toContainEqual({ type: 'round-start', index: 1 })
    expect(game.world.bonus).toEqual({ timer: GEM_ROOM_TIME, total: 5, collected: 0 })
    const out = goOn(game)
    expect(out).toContainEqual({ type: 'bonus-perfect', score: GEM_PERFECT_SCORE })
    expect([idOf(game), game.roundIndex]).toEqual(['o1', 2])
    // The next world, played clean too, opens its own.
    goOn(game)
    goOn(game)
    expect(idOf(game)).toBe('orchard-gem')
    goOn(game)
    expect([idOf(game), game.roundIndex]).toEqual([FINAL.id, 4])
  })

  it('stays shut after one life lost anywhere in the world, by either bee', () => {
    for (const [round, slot] of [[0, 0], [1, 1]] as const) {
      const game = touring(TOUR, 0, GEM_ROOMS_HERE, 2)
      if (round === 1) goOn(game)
      loseALife(game, slot)
      if (round === 0) goOn(game)
      goOn(game)
      expect(idOf(game), `a life lost in round ${round}`).toBe('o1')
    }
  })

  it('stays shut after a life lost on the very step the bees float off', () => {
    const game = touring()
    goOn(game)
    play(game, seconds(INTRO_TIME))
    game.world.enemies = []
    play(game, 1)
    expect(game.state).toBe('clear')
    while (game.stateTime + STEP < CLEAR_TIME) play(game, 1)
    const bee = game.players[0]
    bee.invulnerable = 0
    killPlayer(game.world, bee)
    expect(types(play(game, 1))).toContain('death')
    expect(game.state).toBe('transition')
    expect(idOf(game)).toBe('o1')
  })

  it('stays shut when the game began partway through the world', () => {
    const game = touring(TOUR, 1)
    goOn(game)
    expect(idOf(game)).toBe('o1')
  })

  it('stays shut after a continue, even one at the world\'s first round', () => {
    const game = touring()
    play(game, seconds(INTRO_TIME))
    loseTheGame(game)
    expect(game.continueGame()).toBe(true)
    expect(idOf(game)).toBe('m1')
    goOn(game)
    goOn(game)
    expect(idOf(game)).toBe('o1')
  })

  it('is skipped by a warp from the world\'s last round: the bees go on past it', () => {
    const rounds = [normal('m1'), normal('m2'), orchard('o1'), orchard('o2'), orchard('o3'), orchard('o4'), FINAL]
    const game = touring(rounds)
    goOn(game)
    expect(idOf(game)).toBe('m2')
    play(game, seconds(INTRO_TIME))
    // The meadow is clean, and m2 is its last round.
    game.world.warp = 3
    const events = play(game, 1 + seconds(CLEAR_TIME))
    expect(types(events)).toContain('warp')
    expect(events).toContainEqual({ type: 'transition', from: 1, to: 4 })
    expect(game.transition?.to.definition.id).toBe('o3')
    play(game, seconds(TRANSITION_TIME))
    expect([idOf(game), game.roundIndex]).toEqual(['o3', 4])
  })

  it('opens for a warp that lands on a world\'s first round, never one landing in it', () => {
    const rounds = [normal('m1'), normal('m2'), normal('m3'), orchard('o1'), orchard('o2'), FINAL]
    const game = touring(rounds)
    play(game, seconds(INTRO_TIME))
    game.world.warp = 3
    expect(types(play(game, 1))).toContain('warp')
    play(game, seconds(CLEAR_TIME))
    expect(game.transition?.to.definition.id).toBe('o1')
    play(game, seconds(TRANSITION_TIME))
    expect(game.roundIndex).toBe(3)
    goOn(game)
    goOn(game)
    expect(idOf(game)).toBe('orchard-gem')
  })

  it('opens again on the next lap, for a world played clean from its first round', () => {
    // Begun at the wax moth: the only world entered at its first round on this lap is its own.
    const game = touring(TOUR, TOUR.length - 1)
    play(game, seconds(INTRO_TIME))
    keepAlive(game)
    beatTheMoth(game)
    play(game, seconds(CLEAR_TIME))
    expect(game.state).toBe('ending')
    play(game, seconds(ENDING_TIME))
    expect([game.lap, idOf(game)]).toEqual([2, 'm1'])
    goOn(game)
    goOn(game)
    expect([idOf(game), game.roundIndex]).toEqual(['meadow-gem', 1])
  })

  it('comes after the world\'s bonus room, the last round of the world', () => {
    const game = touring([normal('m1'), normal('m2'), BONUS, orchard('o1'), FINAL])
    goOn(game)
    goOn(game)
    expect(idOf(game)).toBe('bonus')
    goOn(game)
    expect(idOf(game)).toBe('meadow-gem')
    goOn(game)
    expect([idOf(game), game.roundIndex]).toEqual(['o1', 3])
  })

  it('after the last round of a campaign without the wax moth, leads on to the ending', () => {
    const game = touring([normal('m1'), normal('m2')])
    goOn(game)
    goOn(game)
    expect(idOf(game)).toBe('meadow-gem')
    play(game, seconds(INTRO_TIME))
    for (const drop of game.world.items.filter(item => item.floating)) collectItem(game.world, game.players[0], drop)
    play(game, 1 + seconds(CLEAR_TIME))
    expect(game.state).toBe('ending')
  })

  it('is opened by the built-in gem rooms when no others are given', () => {
    const game = new BubbleGame({ rounds: TOUR, seed: 7 })
    game.start(1)
    goOn(game)
    goOn(game)
    expect(idOf(game)).toBe('meadow-gem')
  })

  // The shipped campaign and the shipped rooms together: every world but the
  // one that ends in the wax moth, played clean from its first round, ends in
  // its own room (after its bonus room, its tall round or its storm), then
  // goes on to the next world's first round.
  const notTheLast = WORLD_IDS.filter(world => CAMPAIGN.filter(round => round.world === world).at(-1)?.kind !== 'boss')
  it.each(notTheLast.map(world => [world] as const))(
    'the shipped %s ends in its own gem room, then the next world begins', world => {
      const first = CAMPAIGN.findIndex(round => round.world === world)
      const next = CAMPAIGN.findIndex((round, index) => index > first && round.world !== world)
      const game = new BubbleGame({ rounds: CAMPAIGN, seed: 7 })
      game.start(1, first)
      const seen = [idOf(game)]
      while (game.roundIndex < next && seen.length <= next - first + 1) {
        goOn(game)
        seen.push(idOf(game))
      }
      expect(seen).toEqual([...ids(CAMPAIGN.slice(first, next)), `${world}-gem`, CAMPAIGN[next].id])
      expect(game.roundIndex).toBe(next)
    }, WORLD_TOUR_TIMEOUT)

  it('keeps the bees\' place when rounds from the hive arrive during it', () => {
    const game = touring()
    goOn(game)
    goOn(game)
    expect(idOf(game)).toBe('meadow-gem')
    const hive = [normal('m1'), normal('m2'), orchard('o0'), orchard('o1'), FINAL]
    game.useRounds(hive)
    expect(ids(game.rounds)).toEqual(ids(hive))
    expect(game.roundIndex).toBe(1)
    goOn(game)
    expect([idOf(game), game.roundIndex]).toEqual(['o0', 2])
  })

  it('...and a list without the round the bees came from waits, as for any round', () => {
    const game = touring()
    goOn(game)
    goOn(game)
    game.useRounds([normal('h1'), FINAL])
    expect(ids(game.rounds)).toEqual(ids(TOUR))
    goOn(game)
    expect(idOf(game)).toBe('o1')
  })
})

describe('lucky scores', () => {
  it('a bee leaving a normal round with alike tens and hundreds finds a power-up of that secret beside it as the next round begins', () => {
    const game = playing(LONG)
    const bee = game.players[0]
    bee.score = 12_110
    const events = goOn(game)
    const lucky = events.find(event => event.type === 'lucky')
    expect(lucky).toEqual({ type: 'lucky', player: 0, secret: 'shoe', x: boxCenterX(bee.body), y: boxCenterY(bee.body) })
    // After the round's banner is announced, so the banner does not sweep its sparkle away.
    expect(types(events).indexOf('round-start')).toBeLessThan(types(events).indexOf('lucky'))
    const shoes = game.world.items.filter(item => item.power === 'shoe')
    expect(shoes).toHaveLength(1)
    const [shoe] = shoes
    expect(distance(boxCenterX(shoe.body), boxCenterY(shoe.body), boxCenterX(bee.body), boxCenterY(bee.body))).toBeLessThan(TILE * 3)
  })

  it('every digit from 1 to 8 grows its own power-up', () => {
    for (let digit = 1; digit <= 8; digit++) {
      const game = playing(LONG)
      game.players[0].score = digit * 110
      const events = goOn(game)
      const secret = LUCKY_SECRETS[digit]
      expect(events.filter(event => event.type === 'lucky'), String(digit)).toEqual([expect.objectContaining({ secret })])
      expect(game.world.items.map(item => item.power), String(digit)).toEqual([secret])
    }
  })

  it('a score whose tens and hundreds differ, or are both 0, brings nothing', () => {
    for (const score of [0, 1000, 120, 12_340, 909]) {
      const game = playing(LONG)
      game.players[0].score = score
      const events = goOn(game)
      expect(types(events), String(score)).not.toContain('lucky')
      expect(game.world.items, String(score)).toEqual([])
    }
  })

  it('each of two bees finds its own secret', () => {
    const game = touring(TOUR, 0, GEM_ROOMS_HERE, 2)
    play(game, seconds(INTRO_TIME))
    const [yellow, blue] = game.players
    yellow.score = 330
    blue.score = 1_770
    const lucky = goOn(game).filter(event => event.type === 'lucky')
    expect(lucky).toEqual([
      { type: 'lucky', player: 0, secret: 'umbrella', x: boxCenterX(yellow.body), y: boxCenterY(yellow.body) },
      { type: 'lucky', player: 1, secret: 'mint', x: boxCenterX(blue.body), y: boxCenterY(blue.body) },
    ])
    expect(game.world.items.map(item => item.power)).toEqual(['umbrella', 'mint'])
  })

  it('a gem key (…990) opens the world\'s gem room at its end, even with a life lost', () => {
    const game = touring()
    loseALife(game)
    game.players[0].score = 990
    const events = goOn(game)
    expect(events.filter(event => event.type === 'lucky')).toEqual([expect.objectContaining({ secret: 'gem-key', player: 0 })])
    expect(game.world.items).toEqual([])
    goOn(game)
    expect(idOf(game)).toBe('meadow-gem')
    goOn(game)
    expect(idOf(game)).toBe('o1')
  })

  it('a gem key is for the world of the round it is found at, and one a world is enough', () => {
    const game = touring(TOUR, 0, GEM_ROOMS_HERE, 2)
    goOn(game)
    loseALife(game)
    for (const bee of game.players) bee.score = 1_990
    const events = goOn(game)
    // Found at o1: meadow's room stays shut, and only one key is given.
    expect(idOf(game)).toBe('o1')
    expect(events.filter(event => event.type === 'lucky')).toEqual([expect.objectContaining({ secret: 'gem-key', player: 0 })])
    loseALife(game, 1)
    goOn(game)
    goOn(game)
    expect(idOf(game)).toBe('orchard-gem')
  })

  it('a gem key is not found in a world without a gem room', () => {
    const game = touring(TOUR, 0, { orchard: ORCHARD_GEM })
    play(game, seconds(INTRO_TIME))
    game.players[0].score = 990
    // Found at m2, in the meadow, which has none here.
    expect(types(goOn(game))).not.toContain('lucky')
    expect(idOf(game)).toBe('m2')
  })

  it('a key not used in its world is gone in the next', () => {
    const rounds = [
      normal('m1'), normal('m2'), normal('m3'), orchard('o1'), orchard('o2'), normal('m4'), normal('m5'), FINAL,
    ]
    const game = touring(rounds)
    loseALife(game)
    const bee = game.players[0]
    bee.score = 990
    expect(types(goOn(game))).toContain('lucky')
    // A dandelion carries the bees past the end of the meadow: the key stays behind.
    play(game, seconds(INTRO_TIME))
    bee.score = 0
    game.world.warp = 2
    play(game, 1 + seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
    expect(idOf(game)).toBe('o1')
    loseALife(game)
    goOn(game)
    goOn(game)
    // The meadow again, with a life lost there: the old key opens nothing.
    expect(idOf(game)).toBe('m4')
    loseALife(game)
    goOn(game)
    goOn(game)
    expect(idOf(game)).toBe(FINAL.id)
  })

  it('nothing is earned in a treat room, and a secret earned before one waits through it', () => {
    const game = touring([normal('m1'), BONUS, orchard('o1'), FINAL], 0, {})
    play(game, seconds(INTRO_TIME))
    const bee = game.players[0]
    bee.score = 220
    expect(types(goOn(game))).not.toContain('lucky')
    expect(idOf(game)).toBe('bonus')
    play(game, seconds(INTRO_TIME))
    bee.score = 330
    play(game, seconds(BONUS_TIME))
    expect(game.state).toBe('clear')
    const events = play(game, seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
    expect(idOf(game)).toBe('o1')
    expect(events.filter(event => event.type === 'lucky')).toEqual([expect.objectContaining({ secret: 'wings' })])
  })

  it('a new game forgets a secret still waiting', () => {
    const game = touring([normal('m1'), BONUS, orchard('o1'), FINAL], 0, {})
    play(game, seconds(INTRO_TIME))
    game.players[0].score = 220
    goOn(game)
    expect(idOf(game)).toBe('bonus')
    game.start(1, 2)
    expect(types(game.drainEvents())).not.toContain('lucky')
  })

  it('a continue forgets a secret still waiting and a gem key held', () => {
    // A secret waiting through the bonus room when the game is lost there.
    const waiting = touring([normal('m1'), BONUS, orchard('o1'), FINAL], 0, {})
    play(waiting, seconds(INTRO_TIME))
    waiting.players[0].score = 220
    goOn(waiting)
    expect(idOf(waiting)).toBe('bonus')
    play(waiting, seconds(INTRO_TIME))
    loseTheGame(waiting)
    expect(waiting.continueGame()).toBe(true)
    expect(types(goOn(waiting))).not.toContain('lucky')
    expect(idOf(waiting)).toBe('o1')

    // A gem key found at m2, and the game lost there.
    const keyed = touring()
    play(keyed, seconds(INTRO_TIME))
    keyed.players[0].score = 990
    expect(goOn(keyed).filter(event => event.type === 'lucky')).toEqual([expect.objectContaining({ secret: 'gem-key' })])
    play(keyed, seconds(INTRO_TIME))
    loseTheGame(keyed)
    expect(keyed.continueGame()).toBe(true)
    goOn(keyed)
    expect(idOf(keyed)).toBe('o1')
  })

  it('a secret whose power-up has nowhere to grow gives nothing and no sparkle', () => {
    // A floor of trampolines, and nothing else to stand on: no resting spot anywhere.
    const bare = arenaRound({ 25: '^'.repeat(30) }, { id: 'bare', name: 'bare' })
    const game = touring([normal('m1'), bare, FINAL], 0, {})
    play(game, seconds(INTRO_TIME))
    game.players[0].score = 110
    const events = goOn(game)
    expect(idOf(game)).toBe('bare')
    expect(types(events)).toContain('round-start')
    expect(types(events)).not.toContain('lucky')
    expect(game.world.items).toEqual([])
  })
})

describe('tall rounds between rounds', () => {
  /** The pen drawn on the bottom screen of a 78-row round. */
  const TALL: RoundDefinition = arenaRound(
    Object.fromEntries(Object.entries(PENNED).map(([row, line]) => [Number(row) + MAX_ROUND_ROWS - ROUND_ROWS, line])),
    { id: 'tall', name: 'tall', gathers: [{ col: 15, row: 3 }, { col: 15, row: 31 }, { col: 15, row: 57 }] },
    MAX_ROUND_ROWS,
  )

  it('a bee floats into a tall round from where it showed on screen, and lands at its start on the bottom screen', () => {
    const game = playing([normal('first'), TALL, BOSS])
    const bee = game.players[0]
    game.world.enemies = []
    play(game, 1)
    const leavingY = bee.body.y
    play(game, seconds(CLEAR_TIME))
    expect(game.state).toBe('transition')
    const to = game.world
    expect(to.viewTop).toBe(to.terrain.height - WORLD_HEIGHT)
    // The carry is kept in the tall round's own units: it starts on screen where the bee was.
    expect(bee.carry?.fromY).toBeCloseTo(leavingY + to.viewTop, 9)
    play(game, seconds(TRANSITION_TIME))
    expect(game.state).toBe('intro')
    expect(bee.body.y).toBeGreaterThanOrEqual(to.viewTop)
    expect(bee.body.y + bee.body.h).toBeLessThanOrEqual(viewBottom(to))
    expect(bee.body.y + bee.body.h).toBe((MAX_ROUND_ROWS - 1) * TILE)
  })

  it('a bee floats out of a tall round from where it showed on screen', () => {
    const game = playing([TALL, normal('next'), BOSS])
    const bee = game.players[0]
    const from = game.world
    expect(from.viewTop).toBe(from.terrain.height - WORLD_HEIGHT)
    from.enemies = []
    play(game, 1)
    const leavingY = bee.body.y
    play(game, seconds(CLEAR_TIME))
    expect(game.transition?.from).toBe(from)
    expect(bee.carry?.fromY).toBeCloseTo(leavingY - from.viewTop, 9)
    expect(bee.carry!.fromY).toBeLessThan(WORLD_HEIGHT)
  })

  it('the view follows a bee in play and stays put on the banner', () => {
    const game = new BubbleGame({ rounds: [TALL, BOSS], seed: 7 })
    game.start(1)
    const framed = game.world.viewTop
    play(game, seconds(INTRO_TIME) - 2)
    expect(game.world.viewTop).toBe(framed)
    play(game, 2)
    expect(game.state).toBe('playing')
    const bee = game.players[0]
    keepAlive(game)
    bee.body.y = TILE * 30
    play(game, 1)
    expect(game.world.viewTop).toBeLessThan(framed)
  })
})

// ── plan mode: the stops, the shop, the level (lane E) ──────────────────

/** A little section: slot 1 and 4 fixed, slot 2 easy (its clear opens the
 *  maze gate), slot 3 hard (a wanderer, then the bonus room, after it). */
const LITTLE: SectionLayout = {
  id: 'little', name: 'Little', slots: 4, fixed: [1, 4], tall: [], easy: [2], hard: [3],
  gate: 2, challenge: null, wander: 3, bonus: 3, keepsakes: null, tasks: [],
}
const PLAIN: SectionLayout = { ...LITTLE, gate: null, wander: null, bonus: null }

const emptyRound = (id: string, extra: Partial<RoundDefinition> = {}): RoundDefinition => arenaRound({}, { id, name: id, ...extra })
const plannedRound = (definition: RoundDefinition): PlannedRound => ({ sig: definition.id, definition })
const bossRoom = (id: string, bossKind: BossKind): RoundDefinition =>
  arenaRound({ 8: `${'.'.repeat(14)}@${'.'.repeat(15)}` }, { id, name: id, kind: 'boss', bossKind })
const PLAN_MAZE: MazeDefinition = { id: 'meadow-maze', name: 'Clean Comb', world: 'meadow', map: ['@...........$'], clock: 20 }
const plannedItem = (id: string, effect: ItemEffect): PlannedItem => ({ id, name: id, does: id, effect, look: effect, weight: 0 })
const ROAMER: PlannedBoss = { sig: 'roamer', room: bossRoom('roamer', 'wax-moth'), class: 'intermittent', health: 18, closes: 0 }

function planWorld(index: number, extra: Partial<PlannedWorld> = {}): PlannedWorld {
  const w = `w${index}`
  return {
    id: w, name: `World ${index}`, look: 'meadow', layout: LITTLE,
    fixed: { 1: plannedRound(emptyRound(`${w}-1`)), 4: plannedRound(emptyRound(`${w}-4`)) },
    easy: [plannedRound(emptyRound(`${w}-easy`))], hard: [plannedRound(emptyRound(`${w}-hard`))],
    bonus: [plannedRound({ ...BONUS, id: `${w}-bonus` })], gem: plannedRound({ ...GEM, id: `${w}-gem` }),
    boss: { sig: `${w}-boss`, room: bossRoom(`${w}-boss`, 'wax-moth'), class: 'main', health: null, closes: index },
    maze: PLAN_MAZE, keepsakes: null, keepsakeNames: null, ladder: null,
    offers: [{ item: plannedItem('nectar', 'nectar'), price: 1 }], tasks: [], ...extra,
  }
}

/** Two worlds and a roaming moth, on a seed whose first world meets it. */
function twoWorlds(extra: Partial<CampaignPlan> = {}): { plan: CampaignPlan; seed: number } {
  const plan: CampaignPlan = { worlds: [planWorld(0), planWorld(1)], roaming: [ROAMER], items: [], ...extra }
  for (let seed = 1; seed < 200; seed++) {
    if (layOutCampaign(plan, seed, 1).some(laid => laid.world === 0 && laid.wander)) return { plan, seed }
  }
  throw new Error('no seed meets the wanderer')
}

/** Where the bees are: the detour (or 'round') and the anchor's world and slot. */
function where(game: BubbleGame): string {
  if (game.state === 'ending') return 'ending'
  return `${game.detour ?? 'round'} ${game.slot?.world}:${game.slot?.slot}`
}

/** Win the room in play however it is won. */
function finishRoom(game: BubbleGame): void {
  const world = game.world
  keepAlive(game)
  switch (world.definition.kind) {
    case 'normal':
      world.enemies = []
      if (world.climb) world.climb.entered = 0
      break
    case 'bonus':
    case 'gem':
      world.bonus!.timer = 0
      break
    case 'boss': {
      const boss = world.boss!
      let steps = 0
      while (!bossCanHurt(boss) && steps++ < 60 * 8) play(game, 1)
      for (let hit = 0; hit < boss.maxHp; hit++) damageBoss(world, 0, 200, 100)
      break
    }
    case 'maze':
      world.maze!.done = true
      break
    default:
      throw new Error(`no way to win ${world.definition.kind}`)
  }
}

/** Play on to the next stop: out of the shop when it is open, through the
 *  ending, else win the room in play and float on. `intoGate`: a bee walks
 *  into a maze gate that opens. Stops at a new room's banner, the shop or the ending. */
function advance(game: BubbleGame, intoGate = false): void {
  const start = game.state
  const room = game.world
  if (start === 'shop') game.shopReady(0)
  else if (start !== 'ending') {
    while (game.state === 'intro') play(game, 1)
    finishRoom(game)
  }
  for (let i = 0; i < 60 * 60; i++) {
    const gate = game.world.mazeGate
    if (intoGate && gate && game.state === 'clear') {
      const bee = game.players[0]
      bee.body.x = gate.body.x
      bee.body.y = gate.body.y + gate.body.h - bee.body.h
    }
    play(game, 1)
    if (game.state === 'intro' && game.world !== room) return
    if ((game.state === 'shop' || game.state === 'ending') && game.state !== start) return
  }
  throw new Error(`stuck at ${where(game)}`)
}

/** Every stop of a run until `count` stops are seen. */
function walk(game: BubbleGame, count: number, intoGate = false): string[] {
  const seen = [where(game)]
  while (seen.length < count) {
    advance(game, intoGate)
    seen.push(where(game))
  }
  return seen
}

describe('the stops of a planned run', () => {
  it('DETOUR_ORDER is maze, wander, bonus, boss, gem, shop', () => {
    expect(DETOUR_ORDER).toEqual(['maze', 'wander', 'bonus', 'boss', 'gem', 'shop'])
  })

  it('slot 2\'s gate → the maze → slot 3 → the wanderer → the bonus room → slot 4 → boss → gem → shop → the next world; the last world → boss → gem → the ending → its shop → lap 2', () => {
    const { plan, seed } = twoWorlds()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 0, { seed, plan })
    expect(walk(game, 21, true)).toEqual([
      'round w0:1', 'round w0:2', 'maze w0:2', 'round w0:3', 'wander w0:3', 'bonus w0:3', 'round w0:4',
      'boss w0:4', 'gem w0:4', 'shop w0:4', 'round w1:1', 'round w1:2', 'maze w1:2', 'round w1:3', 'bonus w1:3',
      'round w1:4', 'boss w1:4', 'gem w1:4', 'ending', 'shop w1:4', 'round w0:1',
    ])
    expect(game.lap).toBe(2)
    expect(game.world.definition.id).toBe('w0-1')
  }, 30000)

  it('the anchor stays put through every detour, the readout names it, and the run notes the maze and the last boss', () => {
    const { plan, seed } = twoWorlds()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 0, { seed, plan })
    walk(game, 3, true)
    expect([game.detour, game.roundIndex, game.world.definition.kind]).toEqual(['maze', 1, 'maze'])
    expect(game.world.run.mazesEntered).toEqual(['w0'])
    walk(game, 3)
    expect([game.detour, game.roundIndex, game.world.definition.id, game.lastBoss]).toEqual(['wander', 2, 'roamer', 'wax-moth'])
    expect([game.world.boss!.wandering, game.world.boss!.maxHp]).toEqual([true, Math.max(1, Math.ceil(18 * MID_BOSS_HEALTH_SHARE))])
    walk(game, 2)
    expect([game.detour, game.roundIndex]).toEqual(['bonus', 2])
    walk(game, 2)
    expect(game.detour).toBeNull()
    expect(game.roundIndex).toBe(3)
  }, 30000)

  it('an untaken gate makes the clear wait MAZE_GATE_TIME, then closes, and no maze follows', () => {
    const { plan, seed } = twoWorlds()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 1, { seed, plan })
    play(game, seconds(INTRO_TIME))
    game.world.enemies = []
    const events = play(game, 1)
    expect(game.state).toBe('clear')
    expect(game.world.mazeGate).not.toBeNull()
    expect(game.clearLength).toBe(MAZE_GATE_TIME)
    expect(events.filter(event => event.type === 'maze-gate').map(event => (event as { phase: string }).phase)).toEqual(['open'])
    const later = play(game, seconds(CLEAR_TIME))
    expect(game.state).toBe('clear')
    later.push(...play(game, seconds(MAZE_GATE_TIME - CLEAR_TIME)), ...play(game, seconds(TRANSITION_TIME)))
    expect(later.some(event => event.type === 'maze-gate' && event.phase === 'close')).toBe(true)
    expect(where(game)).toBe('round w0:3')
  }, 20000)

  it('a gate opens only at the gate slot (or for a maze owed), never after a warp, and a word cut still opens it', () => {
    const { plan, seed } = twoWorlds()
    const at = (index: number, win: (game: BubbleGame) => void, gate = LITTLE.gate): BubbleGame => {
      const game = new BubbleGame({ rounds: [normal('flat')] })
      const worlds = [planWorld(0, { layout: { ...LITTLE, gate } }), plan.worlds[1]]
      game.start(1, index, { seed, plan: { ...plan, worlds } })
      play(game, seconds(INTRO_TIME))
      win(game)
      play(game, 1)
      expect(game.state).toBe('clear')
      return game
    }
    expect(at(0, game => { game.world.enemies = [] }).world.mazeGate).toBeNull()
    expect(at(1, game => { game.world.enemies = [] }).world.mazeGate).not.toBeNull()
    expect(at(1, game => { game.world.wordComplete = true }).world.mazeGate).not.toBeNull()
    // At slot 1 a warp is kept (1 + WARP_ROUNDS fits the section's 4 slots).
    expect(at(0, game => { game.world.enemies = [] }, 1).world.mazeGate).not.toBeNull()
    expect(at(0, game => { game.world.warp = WARP_ROUNDS }, 1).world.mazeGate).toBeNull()
    const owed = new BubbleGame({ rounds: [normal('flat')] })
    owed.start(1, 0, { seed, plan })
    owed.world.run.mazeOwed = 'w0'
    play(owed, seconds(INTRO_TIME))
    owed.world.enemies = []
    play(owed, 1)
    expect(owed.world.mazeGate).not.toBeNull()
    expect(owed.world.run.mazeOwed).toBeNull()
  })

  it('a maze owed is kept while no gate opens, and dropped on arriving in another world', () => {
    const { plan, seed } = twoWorlds({ worlds: [planWorld(0, { maze: null }), planWorld(1)] })
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 2, { seed, plan })
    game.world.run.mazeOwed = 'w0'
    walk(game, 2)
    expect(game.world.run.mazeOwed).toBe('w0')
    while (game.slot?.world !== 'w1') advance(game)
    expect(game.world.run.mazeOwed).toBeNull()
  }, 20000)

  it('a dandelion carries the bees only while WARP_ROUNDS more slots are left in the world, past every detour', () => {
    const plan: CampaignPlan = { worlds: [planWorld(0, { layout: { ...LITTLE, slots: 4 } }), planWorld(1)], roaming: [], items: [] }
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 0, { seed: 3, plan })
    expect(game.world.warpAllowed).toBe(1 + WARP_ROUNDS <= 4)
    play(game, seconds(INTRO_TIME))
    game.world.warp = WARP_ROUNDS
    play(game, 1)
    play(game, seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
    expect(where(game)).toBe('round w0:4')
    expect(game.world.warpAllowed).toBe(false)
    game.start(1, 1, { seed: 3, plan })
    expect(game.world.warpAllowed).toBe(false)
  })

  it('every world exit opens the shop, the last after the ending: 8 shops from round 1 to lap 2\'s slot 1', () => {
    const worlds = Array.from({ length: 8 }, (_, index) => planWorld(index, {
      layout: PLAIN, boss: null, gem: null, maze: null, bonus: [],
    }))
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 0, { seed: 5, plan: { worlds, roaming: [], items: [] } })
    let shops = 0
    while (!(game.lap === 2 && game.state === 'intro')) {
      advance(game)
      if (game.state === 'shop') shops++
    }
    expect(shops).toBe(8)
    expect(where(game)).toBe('round w0:1')
  }, 60000)

  it('a tall round going straight on to the wanderer rises; one going on to the bonus room does not', () => {
    const tall = emptyRound('tall', { map: arenaMap({}, ROUND_ROWS * 2) })
    const { plan, seed } = twoWorlds()
    const worlds = [planWorld(0, { hard: [plannedRound(tall)] }), plan.worlds[1]]
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 2, { seed, plan: { ...plan, worlds } })
    while (game.state === 'intro') play(game, 1)
    finishRoom(game)
    while (game.state !== 'transition') play(game, 1)
    expect([game.detour, game.transition!.rise]).toEqual(['wander', true])
    play(game, seconds(TRANSITION_TIME))
    advance(game)
    expect(game.detour).toBe('bonus')
    game.world.bonus!.timer = 0
    while (game.state !== 'transition') play(game, 1)
    expect(game.transition!.rise).toBe(false)
  }, 20000)

  it('the ending names the last boss fought this lap; a new start forgets it, and flat mode has none', () => {
    const { plan, seed } = twoWorlds()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 7, { seed, plan })
    while (game.state !== 'ending') advance(game)
    expect(game.lastBoss).toBe('wax-moth')
    // The ending's shop, then lap 2: no boss fought this lap yet.
    advance(game)
    expect(game.state).toBe('shop')
    advance(game)
    expect([where(game), game.lap, game.lastBoss]).toEqual(['round w0:1', 2, null])
    game.start(1, 0, { seed, plan })
    expect(game.lastBoss).toBeNull()
    const flat = playing(SHORT, 3)
    beatTheMoth(flat)
    play(flat, seconds(CLEAR_TIME))
    expect([flat.state, flat.lastBoss]).toEqual(['ending', null])
  }, 20000)
})

describe('continues in a planned run', () => {
  it('a game over in the wanderer\'s room continues there at the same appearance; past a beaten boss, at the next stop', () => {
    const { plan, seed } = twoWorlds()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 2, { seed, plan, difficulty: 'hard' })
    walk(game, 2)
    expect(game.detour).toBe('wander')
    const hp = game.world.boss!.maxHp
    play(game, seconds(INTRO_TIME))
    loseTheGame(game)
    expect(game.continueGame()).toBe(true)
    expect([game.detour, game.roundIndex, game.world.definition.id, game.world.boss!.maxHp]).toEqual(['wander', 2, 'roamer', hp])
    expect(hp).toBe(Math.max(1, Math.ceil(Math.ceil(18 * DIFFICULTY.hard.bossHealth) * MID_BOSS_HEALTH_SHARE)))
    // Beaten, then every bee lost before the room is left: on to the bonus room.
    const boss = game.world.boss!
    play(game, seconds(INTRO_TIME))
    let steps = 0
    while (!bossCanHurt(boss) && steps++ < 60 * 8) play(game, 1)
    for (let hit = 0; hit < boss.maxHp; hit++) damageBoss(game.world, 0, 200, 100)
    steps = 0
    while (game.state === 'playing' && steps++ < 60 * 10) play(game, 1)
    expect([game.state, boss.defeated]).toEqual(['clear', true])
    loseTheGame(game)
    expect(game.continueGame()).toBe(true)
    expect(game.detour).toBe('bonus')
  }, 20000)

  it('at Hard the final boss is as strong on the second entry as on the first', () => {
    const worlds = [planWorld(0, { boss: { sig: 'hornet', room: bossRoom('hornet', 'japanese-hornet'), class: 'main', health: null, closes: 0 } })]
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 3, { seed: 2, plan: { worlds, roaming: [], items: [] }, difficulty: 'hard' })
    advance(game)
    expect(game.detour).toBe('boss')
    const first = game.world.boss!.maxHp
    play(game, seconds(INTRO_TIME))
    loseTheGame(game)
    game.continueGame()
    expect([game.detour, game.world.boss!.maxHp]).toEqual(['boss', first])
  }, 20000)

  it('a game over in any other detour continues at the anchor, with no detour', () => {
    const { plan, seed } = twoWorlds()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 2, { seed, plan })
    walk(game, 3)
    expect(game.detour).toBe('bonus')
    play(game, seconds(INTRO_TIME))
    for (const bee of game.players) bee.phase = 'out'
    play(game, 1)
    expect(game.state).toBe('gameover')
    expect(game.continueGame()).toBe(true)
    expect([game.detour, game.roundIndex, game.world.definition]).toEqual([null, 2, game.rounds[2]])
  }, 20000)

  it('a room\'s stream is its own: a maze taken and a continue on the way change nothing at a later slot', () => {
    const { plan, seed } = twoWorlds()
    const plain = new BubbleGame({ rounds: [normal('flat')] })
    plain.start(1, 1, { seed, plan })
    const detoured = new BubbleGame({ rounds: [normal('flat')] })
    detoured.start(1, 1, { seed, plan })
    play(detoured, seconds(INTRO_TIME))
    loseTheGame(detoured)
    detoured.continueGame()
    advance(detoured, true)
    expect(detoured.detour).toBe('maze')
    advance(detoured)
    advance(plain)
    expect([where(plain), where(detoured)]).toEqual(['round w0:3', 'round w0:3'])
    expect(detoured.world.random.next()).toBe(plain.world.random.next())
  }, 20000)
})

describe('the level in the game', () => {
  const ROUNDS_TWO_WORLDS = [normal('m1', { world: 'meadow' }), normal('m2', { world: 'meadow' }), normal('o1', { world: 'orchard' }), BOSS]

  it('each bee starts and continues with the level\'s lives, and the level\'s continues (Easy and Normal: no end)', () => {
    for (const difficulty of DIFFICULTIES) {
      const game = new BubbleGame({ rounds: ROUNDS_TWO_WORLDS })
      game.start(2, 0, { difficulty })
      expect(game.continuesLeft).toBe(DIFFICULTY[difficulty].continues)
      expect(game.players.map(bee => bee.lives)).toEqual([DIFFICULTY[difficulty].lives, DIFFICULTY[difficulty].lives])
      play(game, seconds(INTRO_TIME))
      for (const bee of game.players) bee.phase = 'out'
      play(game, 1)
      expect(game.state).toBe('gameover')
      expect(game.continueGame()).toBe(true)
      expect(game.players.map(bee => bee.lives)).toEqual([DIFFICULTY[difficulty].lives, DIFFICULTY[difficulty].lives])
      expect(game.difficulty).toBe(difficulty)
      expect(game.continuesLeft).toBe(DIFFICULTY[difficulty].continues - 1)
    }
  })

  it('at Hard and Extreme: three continues in a world, then the hold and no continue; the next world refills them', () => {
    for (const difficulty of ['hard', 'extreme'] as const) {
      const game = new BubbleGame({ rounds: ROUNDS_TWO_WORLDS })
      game.start(1, 0, { difficulty })
      expect(game.continuesLeft).toBe(DIFFICULTY[difficulty].continues)
      play(game, seconds(INTRO_TIME))
      for (let left = DIFFICULTY[difficulty].continues; left > 0; left--) {
        loseTheGame(game)
        expect(game.continueTime).toBe(CONTINUE_TIME)
        expect(game.continueGame()).toBe(true)
        expect(game.continuesLeft).toBe(left - 1)
        play(game, seconds(INTRO_TIME))
      }
      loseTheGame(game)
      expect(game.continueTime).toBe(NO_CONTINUE_HOLD)
      expect(game.continueGame()).toBe(false)
      expect(game.continuesLeft).toBe(0)
      const next = new BubbleGame({ rounds: ROUNDS_TWO_WORLDS })
      next.start(1, 1, { difficulty })
      play(next, seconds(INTRO_TIME))
      loseTheGame(next)
      next.continueGame()
      expect(next.continuesLeft).toBe(DIFFICULTY[difficulty].continues - 1)
      play(next, seconds(INTRO_TIME))
      clearAndFloatOn(next)
      expect(next.world.definition.id).toBe('o1')
      expect(next.continuesLeft).toBe(DIFFICULTY[difficulty].continues)
    }
  }, 20000)

  it('the level is chosen only on the title or a finished game over, which first returns to the title', () => {
    const game = new BubbleGame({ rounds: ROUNDS_TWO_WORLDS })
    expect(game.chooseDifficulty('normal')).toBe(true)
    expect(game.chooseDifficulty('extreme')).toBe(true)
    game.start(1, 0, { difficulty: 'hard' })
    expect([game.state, game.chooseDifficulty('easy')]).toEqual(['intro', false])
    play(game, seconds(INTRO_TIME))
    expect([game.state, game.chooseDifficulty('easy')]).toEqual(['playing', false])
    loseTheGame(game)
    expect(game.chooseDifficulty('easy')).toBe(false)
    expect(game.difficulty).toBe('hard')
    play(game, seconds(CONTINUE_TIME))
    expect(game.continueTime).toBe(0)
    expect(game.chooseDifficulty('normal')).toBe(true)
    expect([game.state, game.players.length, game.difficulty]).toEqual(['ready', 0, 'normal'])
    // Hard's hold: refused until it ends, then the title.
    game.start(1, 0, { difficulty: 'hard' })
    play(game, seconds(INTRO_TIME))
    for (let i = 0; i < DIFFICULTY.hard.continues; i++) {
      loseTheGame(game)
      game.continueGame()
      play(game, seconds(INTRO_TIME))
    }
    loseTheGame(game)
    expect(game.chooseDifficulty('easy')).toBe(false)
    play(game, seconds(NO_CONTINUE_HOLD))
    expect(game.chooseDifficulty('hard')).toBe(true)
    expect([game.state, game.players.length]).toEqual(['ready', 0])
  }, 20000)

  it('the shop refuses a level change', () => {
    const plan: CampaignPlan = { worlds: [planWorld(0, { layout: PLAIN, boss: null, gem: null, maze: null }), planWorld(1)], roaming: [], items: [] }
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 3, { seed: 1, plan })
    advance(game)
    expect([game.state, game.chooseDifficulty('easy')]).toEqual(['shop', false])
  })

  it('run.difficulty wins over the chosen level; a continue keeps the level and the honey in progress', () => {
    const game = new BubbleGame({ rounds: ROUNDS_TWO_WORLDS })
    expect(game.chooseDifficulty('easy')).toBe(true)
    expect(game.difficulty).toBe('easy')
    game.start(1, 0, { difficulty: 'hard' })
    expect([game.difficulty, game.world.difficulty, game.continuesLeft]).toEqual(['hard', 'hard', DIFFICULTY.hard.continues])
    play(game, seconds(INTRO_TIME))
    game.players[0].honeyScore = 45000
    loseTheGame(game)
    game.continueGame()
    expect([game.difficulty, game.world.difficulty, game.players[0].honeyScore]).toEqual(['hard', 'hard', 45000])
  })

  it('in plan mode, a seed started after the title plays the same first room as a fresh game on that seed', () => {
    const { plan, seed } = twoWorlds()
    const fresh = new BubbleGame({ rounds: [normal('flat')] })
    fresh.start(1, 0, { seed, plan })
    const again = new BubbleGame({ rounds: [normal('flat')] })
    again.start(1, 0, { seed: seed + 1, plan })
    play(again, seconds(INTRO_TIME))
    loseTheGame(again)
    play(again, seconds(CONTINUE_TIME))
    again.chooseDifficulty('normal')
    again.start(1, 0, { seed, plan })
    expect(again.world.definition).toBe(fresh.world.definition)
    expect(again.world.random.next()).toBe(fresh.world.random.next())
  })
})

describe('the title backdrop', () => {
  it('showTitleRound rebuilds it on the title, and a finished game over returns to it', () => {
    const game = new BubbleGame({ rounds: SHORT })
    const title = normal('title')
    game.showTitleRound(title)
    expect(game.world.definition).toBe(title)
    game.showTitleRound(null)
    expect(game.world.definition).toBe(SHORT[0])
    game.start(1)
    game.showTitleRound(title)
    expect(game.world.definition).toBe(SHORT[0])
    play(game, seconds(INTRO_TIME))
    loseTheGame(game)
    play(game, seconds(CONTINUE_TIME))
    game.chooseDifficulty('normal')
    expect(game.world.definition).toBe(title)
  })

  it('during a plan run, rounds from the hive wait for the title and the laid rounds play on', () => {
    const { plan, seed } = twoWorlds()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 0, { seed, plan })
    const laid = game.rounds
    const hive = [normal('hive')]
    game.useRounds(hive)
    expect(game.rounds).toBe(laid)
    play(game, seconds(INTRO_TIME))
    loseTheGame(game)
    play(game, seconds(CONTINUE_TIME))
    game.chooseDifficulty('normal')
    expect(game.world.definition.id).toBe('hive')
    game.start(1)
    expect(ids(game.rounds)).toEqual(['hive'])
  })
})

describe('the trap hold note', () => {
  it('says the run\'s first long nap, then only a changed hold; never in a treat room', () => {
    const rounds = [
      normal('a', { hold: HOLD_MOST }), normal('b', { hold: HOLD_MOST }), normal('c', { hold: HOLD_LONG }),
      normal('d'), BONUS, normal('e', { hold: HOLD_LONG }), BOSS,
    ]
    const game = new BubbleGame({ rounds })
    game.start(1)
    const notes: (string | null)[] = [game.trapHoldNote]
    for (let i = 0; i < 5; i++) {
      if (game.world.definition.kind === 'bonus') {
        play(game, seconds(INTRO_TIME))
        game.world.bonus!.timer = 0
        play(game, 1 + seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
      } else {
        while (game.state === 'intro') play(game, 1)
        clearAndFloatOn(game)
      }
      notes.push(game.trapHoldNote)
    }
    const nap = (hold: number): number => Math.floor(ESCAPE_TIME * hold)
    expect(notes).toEqual([
      `Sleepy pests: ${nap(HOLD_MOST)} s to gather a chain`, null, `Sleepy pests: ${nap(HOLD_LONG)} s in a bubble`, null, null,
      `Sleepy pests: ${nap(HOLD_LONG)} s in a bubble`,
    ])
  })

  it('with a bell held, says it at every numbered round, to its last; never in a treat room', () => {
    const rounds = [normal('a'), normal('b'), BONUS, normal('c'), normal('d'), BOSS]
    const game = playing(rounds)
    grantPassive(game.world, 'hushbell', 3, null, 0, 0, 0)
    expect(game.passives[0].fresh).toBe(false)
    const notes: (string | null)[] = []
    for (let i = 0; i < 4; i++) {
      if (game.world.definition.kind === 'bonus') {
        play(game, seconds(INTRO_TIME))
        game.world.bonus!.timer = 0
        play(game, 1 + seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
      } else {
        while (game.state === 'intro') play(game, 1)
        clearAndFloatOn(game)
      }
      notes.push(game.trapHoldNote)
    }
    const nap = Math.floor(ESCAPE_TIME * Math.min(HOLD_MOST, PASSIVE_TRAP_HOLDS.hushbell))
    expect(notes).toEqual([`Hushbell: ${nap} s naps, 1 more round`, null, `Hushbell: ${nap} s naps, last round`, null])
  })
})

describe('passives through the rooms of a planned run', () => {
  it('a bell counts only numbered rounds: a detour leaves it as it was, and holds 1', () => {
    const { plan, seed } = twoWorlds()
    const worlds = [planWorld(0, { hard: [plannedRound(normal('w0-hard'))] }), plan.worlds[1]]
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 2, { seed, plan: { ...plan, worlds } })
    while (game.state === 'intro') play(game, 1)
    grantPassive(game.world, 'hushbell', 5, null, 0, 0, 0)
    advance(game)
    expect(game.detour).toBe('wander')
    expect(game.world.trapHold).toBe(1)
    expect(game.passives[0].roundsLeft).toBe(4)
    advance(game)
    expect(game.detour).toBe('bonus')
    advance(game)
    expect([game.detour, game.passives[0].roundsLeft]).toEqual([null, 4])
    advance(game)
    expect(game.passives[0].roundsLeft).toBe(3)
  }, 20000)

  it('a bell is not counted in the maze: as it was on entering and leaving, one lower after slot 3; no hold note there', () => {
    const { plan, seed } = twoWorlds()
    const worlds = [planWorld(0, { easy: [plannedRound(normal('w0-easy'))] }), plan.worlds[1]]
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, LITTLE.gate! - 1, { seed, plan: { ...plan, worlds } })
    while (game.state === 'intro') play(game, 1)
    grantPassive(game.world, 'hushbell', 5, null, 0, 0, 0)
    advance(game, true)
    expect([where(game), game.passives[0].roundsLeft, game.trapHoldNote]).toEqual(['maze w0:2', 4, null])
    advance(game)
    expect([where(game), game.passives[0].roundsLeft]).toEqual(['round w0:3', 4])
    advance(game)
    expect(game.passives[0].roundsLeft).toBe(3)
  }, 20000)

  it('a bell is not counted in the boss, gem room or shop: as it was into the next world, one lower after its slot 1; no hold note in the gem room', () => {
    const { plan, seed } = twoWorlds()
    // From slot 1, so the world is clean and its gem room is due after the boss.
    const fixed = { 1: plannedRound(emptyRound('w0-1')), 4: plannedRound(normal('w0-4')) }
    const worlds = [planWorld(0, { fixed }), plan.worlds[1]]
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 0, { seed, plan: { ...plan, worlds } })
    while (where(game) !== 'round w0:4') advance(game)
    while (game.state === 'intro') play(game, 1)
    grantPassive(game.world, 'hushbell', 5, null, 0, 0, 0)
    const seen: [string, number][] = []
    for (let i = 0; i < 5; i++) {
      advance(game)
      seen.push([where(game), game.passives[0].roundsLeft])
      if (game.detour === 'gem') expect(game.trapHoldNote).toBeNull()
    }
    expect(seen).toEqual([['boss w0:4', 4], ['gem w0:4', 4], ['shop w0:4', 4], ['round w1:1', 4], ['round w1:2', 3]])
  }, 30000)

  it('no hold note in a maze or gem room with no bell held either', () => {
    const { plan, seed } = twoWorlds()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 0, { seed, plan })
    walk(game, 3, true)
    expect([where(game), game.trapHoldNote]).toEqual(['maze w0:2', null])
    while (game.detour !== 'gem') advance(game)
    expect(game.trapHoldNote).toBeNull()
  }, 30000)

})

describe('round-long powers and dealt items around the detours', () => {
  it('a detour room is passed no compass, reed or dealt bell; the campaign room before it is', () => {
    const stingers = emptyRound('w0-hard', { special: 'stinger' })
    const { plan, seed } = twoWorlds()
    const items = [plannedItem('compass', 'waggle-compass'), plannedItem('reed', 'reed-pipe')]
    const worlds = [planWorld(0, { hard: [plannedRound(stingers)] }), plan.worlds[1]]
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 2, { seed, plan: { ...plan, worlds, items } })
    expect([game.world.compassDue !== null, game.world.reedDue !== null]).toEqual([true, true])
    advance(game)
    expect(game.detour).toBe('wander')
    expect([game.world.compassDue, game.world.reedDue, game.world.passiveDue]).toEqual([null, null, null])
    advance(game)
    expect(game.detour).toBe('bonus')
    expect([game.world.compassDue, game.world.reedDue]).toEqual([null, null])
  }, 20000)

  it('a bee at clover III with a compass leaves for the shop plain; a reed at Medium stays at Medium into the next world', () => {
    const plan: CampaignPlan = { worlds: [planWorld(0, { layout: PLAIN, boss: null, gem: null, maze: null }), planWorld(1)], roaming: [], items: [] }
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 3, { seed: 1, plan })
    const bee = game.players[0]
    bee.perkStages.clover = 3
    bee.compass = 'compass'
    bee.powers['reed-pipe'] = true
    bee.rangeStop = 1
    advance(game)
    expect(game.state).toBe('shop')
    expect([game.players[0].perkStages, game.players[0].compass, game.players[0].rangeStop]).toEqual([plainPerkStages(), null, 1])
    advance(game)
    expect([where(game), game.players[0].rangeStop]).toEqual(['round w1:1', 1])
  })

  it('a bee at clover III with a compass leaves the last world\'s last room for the ending plain', () => {
    const last = planWorld(0, { layout: PLAIN, boss: null, gem: null, maze: null })
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 3, { seed: 1, plan: { worlds: [last], roaming: [], items: [] } })
    const bee = game.players[0]
    bee.perkStages.clover = 3
    bee.compass = 'compass'
    advance(game)
    expect(game.state).toBe('ending')
    expect([game.players[0].perkStages, game.players[0].compass]).toEqual([plainPerkStages(), null])
  })
})

// -- goal climbs in the game (section 1.166) ---------------------------------

const CLIMB_HEIGHT = ROUND_ROWS * 3

/** A three-band keys climb: the hive door at the top, one pollen key, and a
 *  penned pest beside the bees' start at the bottom. */
function climbRound(id = 'climb'): RoundDefinition {
  const bottom = CLIMB_HEIGHT - 2
  return arenaRound({
    2: `${'.'.repeat(14)}D${'.'.repeat(15)}`,
    30: `${'.'.repeat(5)}+${'.'.repeat(24)}`,
    [bottom - 4]: '.................####.........',
    [bottom - 3]: '.................#..#.........',
    [bottom - 2]: '.................#..#.........',
    [bottom - 1]: '.................#..#.........',
    [bottom]: '...1.............#a.#.........',
  }, { id, name: id, goal: 'keys' }, CLIMB_HEIGHT)
}

describe('a goal climb in the game', () => {
  it('a goal climb with every pest beaten is still playing; a bee in the door wins it', () => {
    const game = playing([climbRound(), ...LONG])
    keepAlive(game)
    expect(game.world.climb).not.toBeNull()
    game.world.enemies = []
    play(game, 1)
    expect(game.state).toBe('playing')
    game.world.climb!.entered = 0
    play(game, 1)
    expect(game.state).toBe('clear')
  })

  it('entering the door wins the round and pays both bees', () => {
    const game = playing([climbRound(), ...LONG], 0, 2)
    keepAlive(game)
    const climb = game.world.climb!
    const scores = game.players.map(bee => bee.score)
    climb.doorOpen = true
    const blue = game.players[1]
    blue.body.x = climb.door.x
    blue.body.y = climb.door.y + climb.door.h - blue.body.h
    play(game, 1)
    expect([climb.entered, game.state]).toEqual([1, 'clear'])
    // The pest still standing vanishes, as in a round cut short.
    expect(game.world.enemies.filter(enemy => enemy.phase !== 'defeated')).toEqual([])
    expect(game.players.map((bee, slot) => bee.score - scores[slot])).toEqual([
      CLIMB_DOOR_SCORE_PER_BAND * 3, CLIMB_DOOR_SCORE_PER_BAND * 3,
    ])
  })

  it('a completed word in a goal climb does not cut it short', () => {
    const game = playing([climbRound(), ...LONG])
    keepAlive(game)
    game.world.wordComplete = true
    play(game, 1)
    expect([game.state, game.world.enemies.length]).toEqual(['playing', 1])
  })

  it('no dandelion grows in a goal climb, nor after a list from the hive arrives in one', () => {
    const plain = playing([normal('n0'), ...LONG])
    expect(plain.world.warpAllowed).toBe(true)
    const game = playing([climbRound(), ...LONG])
    expect(game.world.warpAllowed).toBe(false)
    game.useRounds([climbRound(), ...LONG])
    expect(game.world.warpAllowed).toBe(false)
  })

  it('the readout carries stir and climb', () => {
    const game = playing([climbRound(), ...LONG])
    expect(game.climb).toEqual(expect.objectContaining({ goal: 'keys', keys: [0, 1], levers: [0, 0], doorOpen: false }))
    game.world.stir = 2
    expect(game.stir).toBe(2)
    game.world.climb!.keysTaken[0] = true
    expect(game.climb!.keys).toEqual([1, 1])
    const flat = playing(LONG)
    expect([flat.climb, flat.stir]).toEqual([null, 0])
  })
})

// -- the hushbell through the flow (sections 1.103 to 1.111) ------------------

/** The 'count' and 'expire' of passives among events, as words. */
function counts(events: GameEvent[]): string[] {
  return events.flatMap(event => event.type === 'passive' && event.phase !== 'gain'
    ? [event.phase === 'count' ? `count ${event.roundsLeft}` : event.phase]
    : [])
}

/** Win the numbered round in play and float on to the next banner; its events. */
function winAndGoOn(game: BubbleGame): GameEvent[] {
  while (game.state === 'intro') play(game, 1)
  keepAlive(game)
  game.world.enemies = []
  const events = play(game, 1 + seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
  expect(game.state).toBe('intro')
  return events
}

/** A three-section plan with a bell to deal (only the third section's naps
 *  are short enough for one), its drawn rounds penned pests; and the index
 *  the bell is dealt at. */
function bellPlan(): { plan: CampaignPlan; dealt: number } {
  const worlds = [0, 1, 2].map(index => planWorld(index, {
    layout: PLAIN, boss: null, gem: null, maze: null,
    easy: [plannedRound(normal(`w${index}-easy`))], hard: [plannedRound(normal(`w${index}-hard`))],
  }))
  const plan: CampaignPlan = { worlds, roaming: [], items: [plannedItem('bell', 'hushbell')] }
  for (const dealt of [9, 10]) {
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, dealt, { seed: 1, plan })
    if (game.world.passiveDue) return { plan, dealt }
  }
  throw new Error('no bell dealt')
}

describe('the hushbell through the flow', () => {
  it('a dusk bell granted in slot 3 with pests alive counts 2, then 1, then expires on leaving slots 3, 4 and 5', () => {
    const game = playing(LONG, 2)
    grantPassive(game.world, 'hushbell', 3, null, 0, 0, 0)
    expect(game.passives[0].fresh).toBe(false)
    const heard = [winAndGoOn(game), winAndGoOn(game), winAndGoOn(game)].map(counts)
    expect(heard).toEqual([['count 2'], ['count 1'], ['expire']])
    expect(game.passives).toEqual([])
  })

  it('a bell taken in the clear is not ticked by that round\'s leave; the next round\'s leave ticks it', () => {
    const game = playing(LONG)
    keepAlive(game)
    game.world.enemies = []
    play(game, 1)
    expect(game.state).toBe('clear')
    grantPassive(game.world, 'hushbell', 3, null, 0, 0, 0)
    expect(game.passives[0].fresh).toBe(true)
    const first = play(game, seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
    expect([counts(first), game.passives[0].roundsLeft, game.passives[0].fresh]).toEqual([[], 3, false])
    expect(counts(winAndGoOn(game))).toEqual(['count 2'])
  })

  it('a lost life, and a game over with a continue, leave roundsLeft unchanged', () => {
    const game = playing(LONG, 1)
    grantPassive(game.world, 'hushbell', 5, null, 0, 0, 0)
    loseALife(game)
    expect(game.passives.map(passive => passive.roundsLeft)).toEqual([5])
    loseTheGame(game)
    expect(game.continueGame()).toBe(true)
    play(game, seconds(INTRO_TIME))
    expect(game.passives.map(passive => passive.roundsLeft)).toEqual([5])
  })

  it('a continue after the dealt bell grew grows none; a continue before HUSHBELL_DELAY grows it again', () => {
    const { plan, dealt } = bellPlan()
    const grown = new BubbleGame({ rounds: [normal('flat')] })
    grown.start(1, dealt, { seed: 1, plan })
    play(grown, seconds(INTRO_TIME))
    keepAlive(grown)
    play(grown, seconds(HUSHBELL_DELAY))
    expect(grown.world.passiveDue?.pushed).toBe(true)
    loseTheGame(grown)
    expect(grown.continueGame()).toBe(true)
    expect([grown.roundIndex, grown.world.passiveDue]).toEqual([dealt, null])

    const early = new BubbleGame({ rounds: [normal('flat')] })
    early.start(1, dealt, { seed: 1, plan })
    play(early, seconds(INTRO_TIME))
    expect(early.world.passiveDue?.pushed).toBe(false)
    for (const bee of early.players) bee.phase = 'out'
    play(early, 1)
    expect(early.state).toBe('gameover')
    expect(early.continueGame()).toBe(true)
    expect(early.world.passiveDue).toEqual(expect.objectContaining({ pushed: false }))
    play(early, seconds(INTRO_TIME) + seconds(HUSHBELL_DELAY))
    expect(early.world.passiveDue?.pushed).toBe(true)
  })

  it('a warp out of a round takes one round, never WARP_ROUNDS + 1', () => {
    const game = playing(LONG)
    grantPassive(game.world, 'hushbell', 5, null, 0, 0, 0)
    game.world.warp = WARP_ROUNDS
    const events = play(game, 1 + seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
    expect([game.state, game.roundIndex]).toEqual(['intro', WARP_ROUNDS])
    expect([counts(events), game.passives[0].roundsLeft]).toEqual([['count 4'], 4])
  })

  it('the lap turn keeps the bell; back at the title, start() holds none and the same seed\'s bell grows again', () => {
    const { plan, dealt } = bellPlan()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, dealt, { seed: 1, plan })
    play(game, seconds(INTRO_TIME))
    keepAlive(game)
    play(game, seconds(HUSHBELL_DELAY))
    expect(game.world.passiveDue?.pushed).toBe(true)
    grantPassive(game.world, 'hushbell', 5, null, 0, 0, 0)
    while (game.state !== 'ending') advance(game)
    advance(game)
    expect(game.state).toBe('shop')
    advance(game)
    expect([where(game), game.lap, game.passives.map(passive => passive.kind)]).toEqual(['round w0:1', 2, ['hushbell']])
    // A game over left to run out goes back to the title; then a new run on the same seed.
    play(game, seconds(INTRO_TIME))
    loseTheGame(game)
    play(game, seconds(CONTINUE_TIME))
    game.chooseDifficulty('normal')
    expect(game.state).toBe('ready')
    game.start(1, dealt, { seed: 1, plan })
    expect(game.passives).toEqual([])
    expect(game.world.passiveDue).toEqual(expect.objectContaining({ pushed: false }))
  }, 20000)

  it('...and a bell grown in a run\'s first room grows again after the title on the same lap', () => {
    const { plan, dealt } = bellPlan()
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, dealt, { seed: 1, plan })
    play(game, seconds(INTRO_TIME))
    keepAlive(game)
    play(game, seconds(HUSHBELL_DELAY))
    expect(game.world.passiveDue?.pushed).toBe(true)
    loseTheGame(game)
    play(game, seconds(CONTINUE_TIME))
    game.chooseDifficulty('normal')
    game.start(1, dealt, { seed: 1, plan })
    expect(game.world.passiveDue).toEqual(expect.objectContaining({ pushed: false }))
  })
})

// -- the flow's own rules, each pinned (B2#6, sections 1.3, 1.7, 1.8) ----------

describe('the flow\'s rules', () => {
  it('a warp kept during the clear shuts the open gate on that very step, even with a bee on it: the warp wins', () => {
    const { plan, seed } = twoWorlds()
    const worlds = [planWorld(0, { layout: { ...LITTLE, gate: 1 } }), plan.worlds[1]]
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 0, { seed, plan: { ...plan, worlds } })
    play(game, seconds(INTRO_TIME))
    keepAlive(game)
    game.world.enemies = []
    play(game, 1)
    const gate = game.world.mazeGate!
    expect([game.state, gate !== null]).toEqual(['clear', true])
    const bee = game.players[0]
    bee.body.x = gate.body.x
    bee.body.y = gate.body.y + gate.body.h - bee.body.h
    game.world.warp = WARP_ROUNDS
    const events = play(game, 1)
    expect(events.flatMap(event => event.type === 'maze-gate' ? [event.phase] : [])).toEqual(['close'])
    expect(game.world.mazeGate).toBeNull()
    play(game, seconds(CLEAR_TIME) + seconds(TRANSITION_TIME))
    expect([where(game), game.world.run.mazesEntered]).toEqual([`round w0:${1 + WARP_ROUNDS}`, []])
  })

  it('a continue clears perkSources, the perk queue, shieldFrom and the web, and keeps the shield paid for', () => {
    const game = playing(SHORT, 1)
    expect(game.world.definition.kind).toBe('bonus')
    loseTheGame(game)
    const bee = game.players[0]
    bee.perkSources = { nectar: { how: 'power-up', row: null } }
    bee.perkQueue.push('shoe')
    bee.shieldFrom = { how: 'power-up', row: null }
    bee.webbed = 2
    bee.shieldNext = { how: 'shop', row: 'wax-shield' }
    expect(game.continueGame()).toBe(true)
    // A treat room raises no bought shield: it waits for the next numbered round.
    expect([bee.perkSources, bee.perkQueue, bee.shieldFrom, bee.webbed, bee.shieldNext]).toEqual([
      {}, [], null, 0, { how: 'shop', row: 'wax-shield' },
    ])
  })

  it('a maze owed stays owed when the clear room has no resting spot in view for its gate', () => {
    const springs = arenaRound({ [ROUND_ROWS - 1]: '^'.repeat(30) }, { id: 'w0-1', name: 'w0-1' })
    const fixed = { 1: plannedRound(springs), 4: plannedRound(emptyRound('w0-4')) }
    const { plan, seed } = twoWorlds({ worlds: [planWorld(0, { fixed }), planWorld(1)] })
    const game = new BubbleGame({ rounds: [normal('flat')] })
    game.start(1, 0, { seed, plan })
    game.world.run.mazeOwed = 'w0'
    expect(game.world.terrain.restingSpots()).toEqual([])
    play(game, seconds(INTRO_TIME) + 1)
    expect([game.state, game.world.mazeGate, game.world.run.mazeOwed]).toEqual(['clear', null, 'w0'])
  })

  it('a flat run on a seed plays the same first room whatever rooms were made before it', () => {
    const fresh = new BubbleGame({ rounds: LONG })
    fresh.start(1, 0, { seed: 11 })
    const used = new BubbleGame({ rounds: LONG })
    used.useRounds(LONG)
    used.start(1, 0, { seed: 4 })
    play(used, seconds(INTRO_TIME))
    loseTheGame(used)
    used.continueGame()
    used.start(1, 0, { seed: 11 })
    expect(used.world.random.next()).toBe(fresh.world.random.next())
  })

  it('the keepsake map: open on lap 1 while the next world has a keepsake to grow; bought, it names that world; held after the ending or with the set held', () => {
    const offers = [{ item: plannedItem('map', 'keepsake-hint'), price: 1 }]
    const keeping = (index: number): PlannedWorld => planWorld(index, {
      layout: { ...PLAIN, keepsakes: [3, 2, 4] }, boss: null, gem: null, maze: null, offers,
      easy: [plannedRound(normal(`w${index}-easy`))],
      keepsakes: ['buttercup-locket', 'grass-whistle', 'ladybird-button'], keepsakeNames: ['a', 'b', 'c'],
    })
    const plan: CampaignPlan = { worlds: [keeping(0), keeping(1)], roaming: [], items: [] }
    const atShop = (at: number, before: (game: BubbleGame) => void = () => {}): BubbleGame => {
      const game = new BubbleGame({ rounds: [normal('flat')] })
      game.start(1, at, { seed: 1, plan, honey: 10 })
      before(game)
      while (game.state !== 'shop') advance(game)
      return game
    }
    const open = atShop(3)
    expect(open.shop!.offers[0].state[0]).toBe('open')
    open.shopPick(0, 0)
    open.shopPick(0, 0)
    expect([open.world.run.hint, open.honey]).toEqual(['w1', 9])
    const setHeld = atShop(3, game => { game.world.run.keepsakes.push(keepsakeKey('w1', 1)) })
    expect(setHeld.shop!.offers[0].state[0]).toBe('held')
    const afterEnding = atShop(7)
    expect(afterEnding.shop!.offers[0].state[0]).toBe('held')
  }, 20000)
})
