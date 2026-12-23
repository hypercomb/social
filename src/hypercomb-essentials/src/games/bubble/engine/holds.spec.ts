// games/bubble/engine/holds.spec.ts
//
// LONG HOLDS. A round's `hold` (or the plan's) multiplies the nap of every
// pest trapped in it, once, at the trap; the hushbell lifts the hold to
// HOLD_MOST and re-hushes the pests already asleep, never shortening a nap.
// A hold reaches a world only through a round's `hold`, the plan's laid hold
// (createWorld's `trapHold`) or `grantPassive`, never by assigning it.

import { describe, expect, it } from 'vitest'
import type { EnemyKind, RoundDefinition } from '../rounds/round-format.js'
import { ENEMY_KINDS, parseRound } from '../rounds/round-format.js'
import { MEADOW_ROUNDS } from '../rounds/meadow.js'
import { playedChecksOf, secondsToGather } from '../rounds/played.test.js'
import { arenaRound, arenaWorld, held } from './arena.test.js'
import { blowBubble, updateBubbles } from './bubbles.js'
import {
  BUBBLE_LIFE, ESCAPE_ALARM, ESCAPE_TIME, ESCAPE_WARN, GIANT_HORNET_ESCAPE_TIME, HOLD_MOST, HUSHBELL_HOLD, STEP, TILE,
} from './constants.js'
import { createEnemy, trapEnemy, updateEnemies } from './enemies.js'
import { grantPassive } from './passives.js'
import { updatePlayer } from './player.js'
import type { BubbleState, Difficulty, EnemyState, PlayerInput, PlayerState, World } from './types.js'
import { DIFFICULTIES, newRun } from './types.js'
import { createWorld, escapeTimeOf, escapeWarningAt, plainTrapTime, trapHoldNow, trapTimeOf } from './world.js'

/** An arena round with `hold` (none when undefined), in play at a level, with a run of its own. */
function holdWorld(hold?: number, difficulty: Difficulty = 'normal'): { world: World; bee: PlayerState } {
  const extra: Partial<RoundDefinition> = hold === undefined ? {} : { hold }
  const { world, players } = arenaWorld(arenaRound({}, extra), 1, 1, difficulty, newRun())
  world.playTime = 1
  return { world, bee: players[0] }
}

/** An active pest of `kind` on the arena floor at column `col`. */
function pestOf(world: World, kind: EnemyKind, col = 20): EnemyState {
  return createEnemy(world, kind, (col + 0.5) * TILE, (world.terrain.height / TILE - 1) * TILE, 1, { entering: false })
}

/** A pest of `kind` trapped in a bubble the bee blew. */
function trapped(world: World, bee: PlayerState, kind: EnemyKind = 'ant'): { pest: EnemyState; bubble: BubbleState } {
  const pest = pestOf(world, kind)
  const bubble = blowBubble(world, bee)
  trapEnemy(world, pest, bubble)
  expect(pest.phase).toBe('trapped')
  return { pest, bubble }
}

/** The steps of STEP the bubble loop takes for `trapped` to first reach `at`, counted from `from`. */
function stepsToReach(at: number, from = 0): number {
  let time = from
  let steps = 0
  while (!(time >= at)) {
    time += STEP
    steps++
  }
  return steps
}

/** Step the bubbles `steps` times. */
function stepBubbles(world: World, steps: number): void {
  for (let step = 0; step < steps; step++) updateBubbles(world, STEP)
}

describe('the default hold', () => {
  it('with no hold and no passive, every kind at every level naps its escapeTimeOf, at a hold of 1', () => {
    for (const difficulty of DIFFICULTIES) {
      for (const kind of ENEMY_KINDS) {
        const { world, bee } = holdWorld(undefined, difficulty)
        const { bubble } = trapped(world, bee, kind)
        expect(bubble.escapeAt, `${kind} ${difficulty}`).toBe(escapeTimeOf(kind, difficulty))
        expect(bubble.trapHold, `${kind} ${difficulty}`).toBe(1)
      }
    }
  })
})

describe('a round\'s hold', () => {
  it('multiplies the nap once, at the trap: 22.5 and 11.25 at Normal, 28.125 at Easy, 18 at Hard and Extreme', () => {
    const napAt = (difficulty: Difficulty, kind: EnemyKind): number => {
      const { world, bee } = holdWorld(2.5, difficulty)
      return trapped(world, bee, kind).bubble.escapeAt
    }
    expect(napAt('normal', 'ant')).toBe(22.5)
    expect(napAt('normal', 'giant-hornet')).toBe(11.25)
    expect(napAt('easy', 'ant')).toBeCloseTo(28.125)
    expect(napAt('hard', 'ant')).toBeCloseTo(18)
    expect(napAt('extreme', 'ant')).toBeCloseTo(18)
  })

  it('with a hushbell granted first, any hold naps at HOLD_MOST: 27, never 67.5', () => {
    for (const hold of [2.5, 1]) {
      const { world, bee } = holdWorld(hold)
      pestOf(world, 'ant', 5)
      grantPassive(world, 'hushbell', 3, 'bell', 0, 0, 0)
      const { bubble } = trapped(world, bee)
      expect(bubble.escapeAt, `hold ${hold}`).toBe(ESCAPE_TIME * HOLD_MOST)
      expect(bubble.escapeAt).toBe(27)
      expect(bubble.trapHold).toBe(HUSHBELL_HOLD)
    }
  })

  it('the re-hush: a pest 5 s into its 9 s takes the bell\'s hold and wakes on the step it first reaches 27', () => {
    const { world, bee } = holdWorld(1)
    const { pest, bubble } = trapped(world, bee)
    stepBubbles(world, stepsToReach(5))
    const into = bubble.trapped
    expect(into).toBeCloseTo(5, 1)
    expect(pest.phase).toBe('trapped')
    grantPassive(world, 'hushbell', 3, 'bell', 0, 0, 0)
    expect(bubble.trapHold).toBe(3)
    expect(bubble.escapeAt).toBe(27)
    expect(bubble.trapped).toBe(into)
    const left = stepsToReach(27, into)
    stepBubbles(world, left - 1)
    expect(pest.phase).toBe('trapped')
    stepBubbles(world, 1)
    expect(pest.phase).not.toBe('trapped')
  })

  it('in a hold 3 round a bell changes no bubble', () => {
    const { world, bee } = holdWorld(3)
    const { bubble } = trapped(world, bee)
    stepBubbles(world, 30)
    const before = structuredClone(world.bubbles)
    grantPassive(world, 'hushbell', 3, 'bell', 0, 0, 0)
    expect(world.bubbles).toEqual(before)
    expect(bubble.escapeAt).toBe(27)
  })

  it('the escape reads escapeAt: at hold 2.5 the pest wakes on the step it first reaches 22.5, not at 9', () => {
    const { world, bee } = holdWorld(2.5)
    const { pest } = trapped(world, bee)
    const steps = stepsToReach(22.5)
    stepBubbles(world, stepsToReach(ESCAPE_TIME) + 1)
    expect(pest.phase).toBe('trapped')
    stepBubbles(world, steps - stepsToReach(ESCAPE_TIME) - 2)
    expect(pest.phase).toBe('trapped')
    stepBubbles(world, 1)
    expect(pest.phase).not.toBe('trapped')
  })
})

describe('createWorld takes the hold', () => {
  const make = (hold: number | undefined, trapHold: number | undefined): World => createWorld({
    index: 0,
    definition: arenaRound({}, hold === undefined ? {} : { hold }),
    lap: 1,
    seed: 1,
    players: [],
    ...(trapHold === undefined ? {} : { trapHold }),
  })

  it('the round\'s own hold wins over the plan\'s; the plan\'s when the round has none; else 1', () => {
    expect(make(2.5, 2).trapHold).toBe(2.5)
    expect(make(undefined, 2).trapHold).toBe(2)
    expect(make(undefined, undefined).trapHold).toBe(1)
  })

  it('a round hold that is not a number from 1 to 3 is ignored', () => {
    for (const bad of [Number.NaN, 0.5, 4]) {
      expect(make(bad, 2).trapHold, String(bad)).toBe(2)
      expect(make(bad, undefined).trapHold, String(bad)).toBe(1)
    }
  })
})

describe('one formula for the nap', () => {
  it('trapTimeOf defaults to the hold now, and plainTrapTime is a plain kind\'s', () => {
    for (const hold of [undefined, 2, 2.5, 3]) {
      for (const difficulty of DIFFICULTIES) {
        const { world } = holdWorld(hold, difficulty)
        for (const kind of ENEMY_KINDS) expect(trapTimeOf(world, kind)).toBe(trapTimeOf(world, kind, trapHoldNow(world)))
        expect(plainTrapTime(world)).toBe(trapTimeOf(world, 'ant'))
        expect(plainTrapTime(world)).toBe(trapTimeOf(world, 'spider'))
      }
    }
  })
})

describe('empty bubbles', () => {
  it('an empty bubble in a hold 3 round with a bell still bursts at BUBBLE_LIFE', () => {
    const { world, bee } = holdWorld(3)
    pestOf(world, 'ant', 5)
    grantPassive(world, 'hushbell', 5, 'bell', 0, 0, 0)
    const bubble = blowBubble(world, bee)
    const steps = stepsToReach(BUBBLE_LIFE)
    stepBubbles(world, steps - 1)
    expect(bubble.phase).not.toBe('popping')
    stepBubbles(world, 1)
    expect(bubble.phase).toBe('popping')
  })
})

describe('Normal is bit-identical', () => {
  it('a round with no hold and the same round with hold 1 step 600 times to deep-equal states', () => {
    const run = (hold?: number) => {
      const { world, bee } = holdWorld(hold)
      for (const [kind, col] of [['hornet', 22], ['giant-hornet', 26]] as const) pestOf(world, kind, col)
      trapped(world, bee, 'ant')
      for (let step = 0; step < 600; step++) {
        const input: PlayerInput = held({ right: step % 120 < 60, left: step % 120 >= 60, jump: step % 50 === 0, blow: step % 40 === 0 })
        world.time += STEP
        world.playTime += STEP
        updatePlayer(world, bee, input, STEP)
        updateEnemies(world, STEP)
        updateBubbles(world, STEP)
      }
      return { players: world.players, enemies: world.enemies, bubbles: world.bubbles, events: world.events, next: world.random.next() }
    }
    const plain = run()
    expect(plain.events.some(event => event.type === 'escape')).toBe(true)
    expect(run(1)).toEqual(plain)
  })
})

describe('the played checks are hold-blind', () => {
  it('a round and the same round at hold 3 give the same checks, with the same outcomes', () => {
    const round = arenaRound({ 22: '....======............======..' })
    const options = { bubbles: 'reach' as const }
    /** Each check's title and what it says: 'passes', or its failure. */
    const outcomes = (definition: RoundDefinition) => playedChecksOf(definition, options).map(check => {
      try {
        check.run()
        return [check.title, check.timeout, 'passes']
      } catch (error) {
        return [check.title, check.timeout, String(error)]
      }
    })
    const plain = outcomes(round)
    expect(plain.length).toBeGreaterThan(0)
    expect(outcomes({ ...round, hold: 3 })).toEqual(plain)
    for (const [x, y] of [[100, 200], [300, 100], [250, 300]]) {
      expect(secondsToGather({ ...round, hold: 3 }, x, y)).toEqual(secondsToGather(round, x, y))
    }
  }, 120_000)
})

describe('escapeWarningAt', () => {
  it('keeps the share of a shorter nap, and the seconds before the end of a longer one', () => {
    for (const escape of [3.6, 4.5, 7.2, 9]) {
      expect(escapeWarningAt(ESCAPE_WARN, escape)).toBeCloseTo((ESCAPE_WARN * escape) / ESCAPE_TIME)
      expect(escapeWarningAt(ESCAPE_ALARM, escape)).toBeCloseTo((ESCAPE_ALARM * escape) / ESCAPE_TIME)
    }
    expect([escapeWarningAt(ESCAPE_WARN, 22.5), escapeWarningAt(ESCAPE_ALARM, 22.5)]).toEqual([19.5, 21.5])
    expect([escapeWarningAt(ESCAPE_WARN, 27), escapeWarningAt(ESCAPE_ALARM, 27)]).toEqual([24, 26])
    expect([escapeWarningAt(ESCAPE_WARN, 11.25), escapeWarningAt(ESCAPE_ALARM, 11.25)]).toEqual([8.25, 10.25])
    expect(escapeWarningAt(ESCAPE_WARN, GIANT_HORNET_ESCAPE_TIME)).toBe(ESCAPE_WARN / 2)
  })
})

describe('secondsToGather', () => {
  it('floats a pest start in meadow-1 home in finite seconds, to a point of the round', () => {
    const meadow = MEADOW_ROUNDS.find(round => round.id === 'meadow-1')
    if (!meadow) throw new Error('meadow-1 is missing')
    const start = parseRound(meadow).enemies[0]
    // A pest's marker is the cell of its feet; its middle is half a row above.
    const result = secondsToGather(meadow, (start.col + 1) * TILE, (start.row - 0.5) * TILE)
    expect(Number.isFinite(result.seconds)).toBe(true)
    expect(result.seconds).toBeGreaterThan(0)
    expect(result.point).toBe(0)
  })

  it('gives Infinity for a sealed pocket', () => {
    const pocket = arenaRound({
      10: '.........#####................',
      11: '.........#...#................',
      12: '.........#...#................',
      13: '.........#...#................',
      14: '.........#####................',
    })
    const result = secondsToGather(pocket, 12 * TILE, 12.5 * TILE)
    expect(result.seconds).toBe(Infinity)
    expect(result.point).toBe(0)
  })
})
