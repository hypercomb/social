// games/bubble/engine/stir.spec.ts
//
// THE STIR: the multi-shot's price. While a bee in play holds the thistle
// switched on, in a normal room, the pests walk faster (STIR_PACE_OF) and
// nap shorter in their bubbles (STIR_NAP_OF, floored at STIR_NAP_FLOOR).

import { describe, expect, it, vi } from 'vitest'
import { stirWords } from '../art/effects.js'
import { drawStirGlow } from '../art/enemy-sprites.js'
import { STIR_VIOLET } from '../art/palette.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { ENEMY_KINDS } from '../rounds/round-format.js'
import { arenaRound, arenaWorld } from './arena.test.js'
import { blowBubble, updateBubbles } from './bubbles.js'
import {
  BUBBLE_LIFE, CLEAR_TIME, ENEMY_SPEED, ESCAPE_TIME, GIANT_HORNET_ESCAPE_TIME, HOLD_LONG, HOLD_MIDDLE, HOLD_MOST, INTRO_TIME,
  SHOT_SPEED, SHOT_TIME, STEP, STIR_NAP_FLOOR, STIR_NAP_OF, STIR_PACE_OF, TRANSITION_TIME,
} from './constants.js'
import { createEnemy, enemySpeed, spawnRoundEnemies, trapEnemy } from './enemies.js'
import { BubbleGame } from './game.js'
import { collectItem, spawnPowerUp } from './items.js'
import { grantPassive } from './passives.js'
import type { BubbleState, GameEvent, PlayerState, World } from './types.js'
import { DIFFICULTIES, newRun } from './types.js'
import { escapeTimeOf, nextEntityId, stirStageOf, tendStir, trapHoldNow, trapTimeOf } from './world.js'

const thistle = (bee: PlayerState): PlayerState => {
  bee.powers.thistle = true
  return bee
}

const stirEvents = (world: World): Extract<GameEvent, { type: 'stir' }>[] =>
  world.events.filter((event): event is Extract<GameEvent, { type: 'stir' }> => event.type === 'stir')

function emptyBubble(world: World): BubbleState {
  const bubble: BubbleState = {
    id: nextEntityId(world), x: 200, y: 200, vx: SHOT_SPEED, vy: 0, phase: 'shot', phaseTime: 0, age: 0, life: BUBBLE_LIFE,
    owner: 0, cargo: { type: 'empty' }, trapped: 0, chainId: 0, poppedBy: -1, popDelay: 0,
    escapeAt: ESCAPE_TIME, shotSpeed: SHOT_SPEED, shotTime: SHOT_TIME, shotAngle: 0, bossShot: false, squash: 0, rising: false,
    trapHold: 1,
  }
  world.bubbles.push(bubble)
  return bubble
}

describe('the stir tables', () => {
  it('stage 0 is calm: pace and nap are exactly 1', () => {
    expect(Object.is(STIR_PACE_OF[0], 1)).toBe(true)
    expect(Object.is(STIR_NAP_OF[0], 1)).toBe(true)
  })
  it('every stage stirs more than the one before', () => {
    for (let stage = 1; stage < STIR_PACE_OF.length; stage++) {
      expect(STIR_PACE_OF[stage]).toBeGreaterThan(STIR_PACE_OF[stage - 1])
      expect(STIR_NAP_OF[stage]).toBeLessThan(STIR_NAP_OF[stage - 1])
    }
    expect(STIR_NAP_OF).toHaveLength(STIR_PACE_OF.length)
  })
  it("no stirred nap is shorter than Hard's giant hornet's, 3.6 s", () => {
    expect(STIR_NAP_FLOOR).toBe(3.6)
  })
})

describe('stirStageOf', () => {
  it('is 0 with no thistle', () => {
    const { world } = arenaWorld()
    expect(stirStageOf(world)).toBe(0)
  })
  it('is 1 while a playing bee holds the thistle switched on', () => {
    const { world, players: [bee] } = arenaWorld()
    thistle(bee)
    expect(stirStageOf(world)).toBe(1)
  })
  it('is 0 when the bee switches its thistle off', () => {
    const { world, players: [bee] } = arenaWorld()
    thistle(bee).settings.switches.thistle = false
    expect(stirStageOf(world)).toBe(0)
  })
  it('is 0 once the bee holding it is out of play', () => {
    for (const phase of ['dying', 'carried', 'out'] as const) {
      const { world, players: [bee] } = arenaWorld()
      thistle(bee).phase = phase
      expect(stirStageOf(world), phase).toBe(0)
    }
  })
  it('one bee holding it stirs the round for both', () => {
    const { world, players: [, blue] } = arenaWorld(arenaRound(), 2)
    thistle(blue)
    expect(stirStageOf(world)).toBe(1)
  })
  it('never stirs a bonus, gem or boss room', () => {
    const rooms: RoundDefinition[] = [
      arenaRound({ 18: '..*..*..*..*..*..*..*..*......' }, { kind: 'bonus' }),
      arenaRound({ 18: '..*..*..*..*..*..*..*..*......' }, { kind: 'gem' }),
      arenaRound({ 6: '..............@...............' }, { kind: 'boss' }),
    ]
    for (const room of rooms) {
      const { world, players: [bee] } = arenaWorld(room)
      thistle(bee)
      expect(stirStageOf(world), room.kind).toBe(0)
    }
  })
})

describe('tendStir', () => {
  it("takes the bees' stir and says so once, with where it came from", () => {
    const { world, players: [bee] } = arenaWorld()
    expect(world.stir).toBe(0)
    thistle(bee)
    tendStir(world)
    tendStir(world)
    expect(world.stir).toBe(1)
    expect(stirEvents(world)).toEqual([{ type: 'stir', stage: 1, from: 0 }])
    bee.powers.thistle = false
    tendStir(world)
    expect(world.stir).toBe(0)
    expect(stirEvents(world)).toEqual([{ type: 'stir', stage: 1, from: 0 }, { type: 'stir', stage: 0, from: 1 }])
  })
})

describe('a stirred round', () => {
  it('walks its pests STIR_PACE_OF faster', () => {
    const { world } = arenaWorld()
    const ant = createEnemy(world, 'ant', 200, 400, 1, { entering: false })
    expect(enemySpeed(world, ant)).toBe(ENEMY_SPEED.ant)
    world.stir = 1
    expect(enemySpeed(world, ant)).toBe(ENEMY_SPEED.ant * STIR_PACE_OF[1])
  })
  it('naps its trapped pests shorter, never below the floor', () => {
    const { world } = arenaWorld()
    expect(trapTimeOf(world, 'ant')).toBe(escapeTimeOf('ant'))
    world.stir = 1
    expect(trapTimeOf(world, 'ant')).toBe(ESCAPE_TIME * STIR_NAP_OF[1])
    expect(trapTimeOf(world, 'ant')).toBeCloseTo(7.65, 12)
    expect(trapTimeOf(world, 'giant-hornet')).toBe(Math.max(STIR_NAP_FLOOR, GIANT_HORNET_ESCAPE_TIME * STIR_NAP_OF[1]))
    world.stir = 3
    expect(trapTimeOf(world, 'giant-hornet')).toBe(STIR_NAP_FLOOR)
  })
  it('a pest trapped while stirred keeps its short nap after the stir ends', () => {
    const { world } = arenaWorld()
    world.stir = 1
    const ant = createEnemy(world, 'ant', 200, 400, 1, { entering: false })
    world.enemies.push(ant)
    const bubble = emptyBubble(world)
    trapEnemy(world, ant, bubble)
    world.stir = 0
    expect(bubble.escapeAt).toBe(ESCAPE_TIME * STIR_NAP_OF[1])
  })
})

describe('the stir in play', () => {
  const pen = arenaRound({
    20: '.................####.........',
    21: '.................#..#.........',
    22: '.................#..#.........',
    23: '.................#..#.........',
    24: '...1.............#a.#.........',
  }, { id: 'stirred', name: 'stirred' })

  it('a bee holding the thistle stirs the round from its first step of play, and the readout says so', () => {
    const game = new BubbleGame({ rounds: [pen, { ...pen, id: 'next' }], seed: 7 })
    game.start(1)
    thistle(game.players[0])
    const events: GameEvent[] = []
    for (let i = 0; i < Math.ceil(INTRO_TIME * 60) + 2; i++) {
      game.step([])
      events.push(...game.drainEvents())
    }
    expect(game.state).toBe('playing')
    expect(game.world.stir).toBe(1)
    expect(game.stir).toBe(1)
    expect(events.filter(event => event.type === 'stir')).toEqual([{ type: 'stir', stage: 1, from: 0 }])
  })

  it('a round arriving with the thistle still held starts stirred: one stir across both rounds, so one popup and one buzz', () => {
    const game = new BubbleGame({ rounds: [pen, { ...pen, id: 'next' }], seed: 7 })
    game.start(1)
    thistle(game.players[0])
    const events: GameEvent[] = []
    const play = (steps: number): void => {
      for (let i = 0; i < steps; i++) {
        game.step([])
        events.push(...game.drainEvents())
      }
    }
    play(Math.ceil(INTRO_TIME * 60) + 2)
    expect(game.world.stir).toBe(1)
    game.world.enemies = []
    play(Math.ceil((CLEAR_TIME + TRANSITION_TIME + INTRO_TIME) * 60) + 4)
    expect(game.roundIndex).toBe(1)
    expect(game.state).toBe('playing')
    expect(game.players[0].powers.thistle).toBe(true)
    expect(game.world.stir).toBe(1)
    expect(events.filter(event => event.type === 'round-start')).toHaveLength(2)
    // effects.ts pops 'Pests stir!' and sound-board.ts buzzes once per 'stir'.
    expect(events.filter(event => event.type === 'stir')).toEqual([{ type: 'stir', stage: 1, from: 0 }])
  })
})

describe("the stir's words", () => {
  it('says the pests stir, stir more, or calm', () => {
    expect(stirWords(1, 0)).toBe('Pests stir!')
    expect(stirWords(2, 1)).toBe('Pests stir more!')
    expect(stirWords(0, 1)).toBe('Pests calm')
  })
})

describe("the stir's rim", () => {
  const strokes = (draw: (ctx: CanvasRenderingContext2D) => void): string[] => {
    const seen: string[] = []
    const ctx = {
      strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      save() {}, restore() {}, beginPath() {}, ellipse() {},
      stroke() { seen.push(String(ctx.strokeStyle)) },
    }
    draw(ctx as unknown as CanvasRenderingContext2D)
    return seen
  }
  it('rings an active or stunned pest in STIR_VIOLET while stirred, and nothing else', () => {
    const { world } = arenaWorld()
    const ant = createEnemy(world, 'ant', 200, 400, 1, { entering: false })
    expect(strokes(ctx => drawStirGlow(ctx, ant, 1, 0))).toEqual([STIR_VIOLET])
    expect(strokes(ctx => drawStirGlow(ctx, ant, 0, 0))).toEqual([])
    ant.phase = 'trapped'
    expect(strokes(ctx => drawStirGlow(ctx, ant, 1, 0))).toEqual([])
  })
})

describe('the stir held off', () => {
  it("with no thistle held, every pest speed and nap is Object.is today's (a twin with the stir code patched out)", async () => {
    // The twin: the same engine modules, loaded afresh with the stir's tables
    // made neutral and its floor taken away, so its speeds and naps are the
    // formulas from before the stir.
    vi.resetModules()
    vi.doMock('./constants.js', async (importOriginal) => ({
      ...(await importOriginal<typeof import('./constants.js')>()),
      STIR_PACE_OF: Object.freeze([1, 1, 1, 1]),
      STIR_NAP_OF: Object.freeze([1, 1, 1, 1]),
      STIR_NAP_FLOOR: 0,
    }))
    const twinWorld = await import('./world.js')
    const twinEnemies = await import('./enemies.js')
    vi.doUnmock('./constants.js')
    vi.resetModules()
    expect(twinWorld.trapTimeOf).not.toBe(trapTimeOf)

    let compared = 0
    for (const difficulty of DIFFICULTIES) {
      for (const hold of [1, HOLD_MIDDLE, HOLD_LONG, HOLD_MOST]) {
        const { world, players: [bee] } = arenaWorld(arenaRound({}, { hold }), 1, 1, difficulty)
        bee.powers.thistle = false
        tendStir(world)
        expect(world.stir, `${difficulty} hold ${hold}`).toBe(0)
        for (const kind of ENEMY_KINDS) {
          // Every nap the function can give, an explicit hold under 1 included.
          for (const given of [0.5, 1, hold]) {
            const real = trapTimeOf(world, kind, given)
            const twin = twinWorld.trapTimeOf(world, kind, given)
            expect(Object.is(real, twin), `${difficulty} ${kind} hold ${given}: ${real} vs ${twin}`).toBe(true)
            compared++
          }
          expect(Object.is(trapTimeOf(world, kind), twinWorld.trapTimeOf(world, kind)), `${difficulty} ${kind}`).toBe(true)
          for (const angry of [false, true]) {
            const pest = createEnemy(world, kind, 200, 400, 1, { entering: false })
            pest.angry = angry
            const real = enemySpeed(world, pest)
            const twin = twinEnemies.enemySpeed(world, pest)
            expect(Object.is(real, twin), `${difficulty} ${kind} angry ${angry}: ${real} vs ${twin}`).toBe(true)
            compared++
          }
        }
      }
    }
    expect(compared).toBe(DIFFICULTIES.length * 4 * ENEMY_KINDS.length * 5)
  })
})

describe('the hushbell in a stirred round', () => {
  /** An arena in play at Normal with two pests (so trapping one never wins
   *  the round), a run, and the round's own hold. */
  function liveWorld(hold: number): { world: World; bee: PlayerState } {
    const { world, players: [bee] } = arenaWorld(
      arenaRound({ 20: '..........a.........a.........' }, { hold }), 1, 1, 'normal', newRun())
    world.enemies = spawnRoundEnemies(world)
    expect(world.enemies).toHaveLength(2)
    for (const pest of world.enemies) pest.phase = 'active'
    return { world, bee }
  }

  /** The bee takes the thistle three times: thistle III, through pickups. */
  function thistleThree(world: World, bee: PlayerState): void {
    for (let i = 0; i < 3; i++) {
      const item = spawnPowerUp(world, { kind: 'thistle', near: bee })
      if (!item) throw new Error('the arena had nowhere to grow a power-up')
      collectItem(world, bee, item)
    }
    expect(bee.perkStages.thistle).toBe(3)
    tendStir(world)
    expect(world.stir).toBe(3)
  }

  it('a grant while stirred never lowers a nap: 22.5 s is kept, and a 9 s nap still rises to 17.55', () => {
    // A pest trapped unstirred at HOLD_LONG naps 22.5 s.
    const long = liveWorld(HOLD_LONG)
    const pest = long.world.enemies[0]
    const bubble = blowBubble(long.world, long.bee)
    trapEnemy(long.world, pest, bubble)
    expect([bubble.trapHold, bubble.escapeAt]).toEqual([HOLD_LONG, 22.5])
    while (bubble.trapped < 20) updateBubbles(long.world, STEP)
    expect(pest.phase).toBe('trapped')
    // At 20 s a bee holds thistle III, and a grant raises the hold to 3.
    thistleThree(long.world, long.bee)
    grantPassive(long.world, 'hushbell', 3, 'bell', 0, 0, 0)
    expect(trapHoldNow(long.world)).toBe(HOLD_MOST)
    expect(bubble.trapHold).toBe(HOLD_MOST)
    expect(trapTimeOf(long.world, pest.kind, HOLD_MOST)).toBeCloseTo(17.55, 10)
    expect(bubble.escapeAt).toBe(22.5)
    updateBubbles(long.world, STEP)
    expect(long.world.bubbles).toContain(bubble)
    expect(bubble.cargo).toEqual({ type: 'enemy', enemyId: pest.id })
    expect(pest.phase).toBe('trapped')

    // A pest trapped unstirred at hold 1 naps 9 s; the same grant still raises it.
    const plain = liveWorld(1)
    const sleeper = plain.world.enemies[0]
    const held = blowBubble(plain.world, plain.bee)
    trapEnemy(plain.world, sleeper, held)
    expect([held.trapHold, held.escapeAt]).toEqual([1, ESCAPE_TIME])
    thistleThree(plain.world, plain.bee)
    grantPassive(plain.world, 'hushbell', 3, 'bell', 0, 0, 0)
    expect(held.trapHold).toBe(HOLD_MOST)
    expect(held.escapeAt).toBeCloseTo(17.55, 10)
    expect(held.escapeAt).toBe(trapTimeOf(plain.world, sleeper.kind, HOLD_MOST))
  })
})
