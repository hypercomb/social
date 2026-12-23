// games/bubble/engine/reed.spec.ts
//
// The range control and the reed pipe: a press cycles Normal, Medium, Long
// while the reed is held; with none it only says so and changes nothing.
// Long grows with the reed's stage; clover multiplies on top, never past
// SHOT_REACH_MOST. The reed is reached here only by a reed item taken through
// collectItem, and a stop only by presses (input.range) or the pickup.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition } from '../rounds/round-format.js'
import { arenaRound, arenaWorld, held } from './arena.test.js'
import { blowBubble, updateBubbles } from './bubbles.js'
import {
  BOSS_SHOT_FACTOR, CLOVER_RANGE_OF, PERK_STAGES, POWER_UP_SCORE, RANGE_STOP_OF, RANGE_STOPS, REED_DELAY, REED_LONG_OF,
  SHOT_DISTANCE_MAX, SHOT_DISTANCE_MIN, SHOT_DISTANCE_STEP, SHOT_REACH_MOST, SHOT_TIME, STEP, TILE,
} from './constants.js'
import { createEnemy } from './enemies.js'
import { collectItem, shotRangeFactor, spawnPowerUp } from './items.js'
import { endRoundPowers, killPlayer, updatePlayer } from './player.js'
import { tendReed, shotReachOf } from './reed.js'
import type { Difficulty, EnemyState, GameEvent, PlannedItem, PlayerInput, PlayerState, PowerUpKind, World } from './types.js'
import { createWorld, rangeStopOf } from './world.js'

const REED_ROW: PlannedItem = { id: 'reed-row', name: 'Reed pipe', does: 'Longer shots', effect: 'reed-pipe', look: 'reed-pipe', weight: 0 }

/** An arena in play at a level (a boss room when asked), its bee on the floor, a live pest far off. */
function beeWorld(
  difficulty: Difficulty = 'normal', extra: Partial<RoundDefinition> = {}, playerCount: 1 | 2 = 1,
): { world: World; bee: PlayerState; players: PlayerState[]; pest: EnemyState } {
  const { world, players } = arenaWorld(arenaRound({}, extra), playerCount, 1, difficulty)
  const pest = createEnemy(world, 'ant', 28 * TILE, (world.terrain.height / TILE - 1) * TILE, -1, { entering: false })
  world.playTime = 1
  for (const bee of players) bee.settings.shotDistance = 1
  return { world, bee: players[0], players, pest }
}

/** The bee takes `kind` from a power-up grown beside it, `times` times. */
function take(world: World, bee: PlayerState, kind: PowerUpKind, times = 1): void {
  for (let i = 0; i < times; i++) {
    const item = spawnPowerUp(world, { kind, near: bee, source: kind === 'reed-pipe' ? 'dealt' : 'power-up', row: kind === 'reed-pipe' ? REED_ROW.id : null })
    if (!item) throw new Error('the arena had nowhere to grow a power-up')
    collectItem(world, bee, item)
  }
}

/** One step of the bee with `keys` held. */
function step(world: World, bee: PlayerState, keys: Partial<PlayerInput> = {}): void {
  updatePlayer(world, bee, held(keys), STEP)
}

/** A press of the range key: down for a step, then up. */
function press(world: World, bee: PlayerState): void {
  step(world, bee, { range: true })
  step(world, bee)
}

/** Press the range key until the stop is `stop`. */
function turnTo(world: World, bee: PlayerState, stop: number): void {
  for (let i = 0; i < RANGE_STOPS && rangeStopOf(bee) !== stop; i++) press(world, bee)
  expect(rangeStopOf(bee)).toBe(stop)
}

/** Every value the slider gives, SHOT_DISTANCE_MIN to MAX by SHOT_DISTANCE_STEP, as the options write them (tenths). */
const PER_UNIT = Math.round(1 / SHOT_DISTANCE_STEP)
const SLIDER_VALUES: readonly number[] = Array.from(
  { length: Math.round((SHOT_DISTANCE_MAX - SHOT_DISTANCE_MIN) / SHOT_DISTANCE_STEP) + 1 },
  (_, index) => (Math.round(SHOT_DISTANCE_MIN * PER_UNIT) + index) / PER_UNIT,
)

const rangeEvents = (world: World) => world.events.filter(event => event.type === 'range') as Extract<GameEvent, { type: 'range' }>[]

describe('the shot range read', () => {
  it('with no reed it is today\'s for every slider value and clover stage; with the reed it follows the stop', () => {
    for (const distance of SLIDER_VALUES) {
      for (let clover = 0; clover <= PERK_STAGES; clover++) {
        const { world, bee } = beeWorld()
        bee.settings.shotDistance = distance
        if (clover) take(world, bee, 'clover', clover)
        const today = Math.min(SHOT_REACH_MOST, distance * CLOVER_RANGE_OF[clover])
        expect(Object.is(shotRangeFactor(bee), today), `${distance} clover ${clover}`).toBe(true)
        // Today's play: a plain product is never past the ceiling.
        if (distance === 1) expect(Object.is(shotRangeFactor(bee), distance * CLOVER_RANGE_OF[clover])).toBe(true)
        take(world, bee, 'reed-pipe')
        for (const stop of [0, 1, 2]) {
          turnTo(world, bee, stop)
          const expected = Math.min(SHOT_REACH_MOST, distance * CLOVER_RANGE_OF[clover] * [1, 1.5, 2][stop])
          expect(shotRangeFactor(bee), `${distance} clover ${clover} stop ${stop}`).toBeCloseTo(expected, 12)
          const bubble = blowBubble(world, bee)
          expect(bubble.shotTime).toBe(SHOT_TIME * shotRangeFactor(bee))
          world.bubbles = []
        }
      }
    }
  })

  it('the ceiling: the slider at 2 reads 5 at Long with clover III, and at Medium with clover II', () => {
    const { world, bee } = beeWorld()
    bee.settings.shotDistance = SHOT_DISTANCE_MAX
    take(world, bee, 'clover', 3)
    take(world, bee, 'reed-pipe')
    expect(shotRangeFactor(bee)).toBe(SHOT_REACH_MOST)
    expect(SHOT_REACH_MOST).toBe(5)
    const medium = beeWorld()
    medium.bee.settings.shotDistance = SHOT_DISTANCE_MAX
    take(medium.world, medium.bee, 'clover', 2)
    take(medium.world, medium.bee, 'reed-pipe')
    turnTo(medium.world, medium.bee, 1)
    expect(shotRangeFactor(medium.bee)).toBe(SHOT_REACH_MOST)
  })
})

describe('the reed pipe taken', () => {
  it('the gain: held, the score, one collect, and the stop set to Long', () => {
    const { world, bee } = beeWorld()
    world.events.length = 0
    take(world, bee, 'reed-pipe')
    expect(bee.powers['reed-pipe']).toBe(true)
    expect(bee.score).toBe(POWER_UP_SCORE)
    expect(world.events.filter(event => event.type === 'collect')).toHaveLength(1)
    expect(bee.rangeStop).toBe(2)
    expect(rangeStopOf(bee)).toBe(2)
  })

  it.todo('the gain writes perkSources[\'reed-pipe\'] \'dealt\' (lane C: perkSources is written on a gain, §1.118)')

  it('the repeat: turned to Normal first, a second reed scores, collects, stages to 2 and sets Long', () => {
    const { world, bee } = beeWorld()
    take(world, bee, 'reed-pipe')
    turnTo(world, bee, 0)
    world.events.length = 0
    take(world, bee, 'reed-pipe')
    expect(bee.score).toBe(2 * POWER_UP_SCORE)
    expect(world.events.filter(event => event.type === 'collect')).toHaveLength(1)
    expect(bee.perkStages['reed-pipe']).toBe(2)
    expect(rangeStopOf(bee)).toBe(2)
    expect(shotRangeFactor(bee)).toBe(REED_LONG_OF[2])
  })

  it('taken in a won round it is still gained', () => {
    const { world, bee, pest } = beeWorld()
    pest.phase = 'defeated'
    take(world, bee, 'reed-pipe')
    expect(bee.powers['reed-pipe']).toBe(true)
    expect(rangeStopOf(bee)).toBe(2)
  })
})

describe('the presses', () => {
  it('from Long: Normal, Medium, Long, Normal', () => {
    const { world, bee } = beeWorld()
    take(world, bee, 'reed-pipe')
    const stops: number[] = []
    for (let i = 0; i < 4; i++) {
      press(world, bee)
      stops.push(rangeStopOf(bee))
    }
    expect(stops).toEqual([0, 1, 2, 0])
    expect(rangeEvents(world).map(event => event.stop)).toEqual([0, 1, 2, 0])
  })

  it('the range key held for 60 steps cycles once', () => {
    const { world, bee } = beeWorld()
    take(world, bee, 'reed-pipe')
    for (let i = 0; i < 60; i++) step(world, bee, { range: true })
    expect(rangeEvents(world)).toHaveLength(1)
    expect(rangeStopOf(bee)).toBe(0)
  })

  it('without the reed each press says so, and changes nothing else: twin worlds stay deep-equal and draw alike', () => {
    const run = (pressing: boolean) => {
      const { world, bee } = beeWorld()
      for (let i = 0; i < 300; i++) {
        updatePlayer(world, bee, held({ right: i % 100 < 50, left: i % 100 >= 50, range: pressing && i % 30 === 0 }), STEP)
      }
      return { world, bee }
    }
    const pressed = run(true)
    const still = run(false)
    const said = rangeEvents(pressed.world)
    expect(said).toHaveLength(10)
    for (const event of said) expect([event.stop, event.unlocked]).toEqual([0, false])
    expect({ ...pressed.bee, heldRange: false }).toEqual({ ...still.bee, heldRange: false })
    expect(pressed.world.events.filter(event => event.type !== 'range')).toEqual(still.world.events)
    expect(pressed.world.bubbles).toEqual(still.world.bubbles)
    expect(pressed.world.random.next()).toBe(still.world.random.next())
  })

  it('two bees each press their own key, and one bee\'s stop never moves the other\'s', () => {
    const { world, players: [yellow, blue] } = beeWorld('normal', {}, 2)
    take(world, yellow, 'reed-pipe')
    take(world, blue, 'reed-pipe')
    press(world, yellow)
    expect([rangeStopOf(yellow), rangeStopOf(blue)]).toEqual([0, 2])
    updatePlayer(world, blue, held({ range: true }), STEP)
    updatePlayer(world, blue, held(), STEP)
    press(world, yellow)
    expect([rangeStopOf(yellow), rangeStopOf(blue)]).toEqual([1, 0])
  })

  it('a press and a blow in the same step both act', () => {
    const { world, bee } = beeWorld()
    take(world, bee, 'reed-pipe')
    world.events.length = 0
    step(world, bee, { range: true, blow: true })
    expect(rangeStopOf(bee)).toBe(0)
    expect(world.events.filter(event => event.type === 'blow')).toHaveLength(1)
    expect(world.bubbles.at(-1)?.shotTime).toBe(SHOT_TIME * RANGE_STOP_OF[0])
  })
})

describe('the range event', () => {
  /** Where a real level bubble blown now floats from, and how far it went. */
  function realShot(world: World, bee: PlayerState): { startX: number; startY: number; travel: number; slack: number } {
    const bubble = blowBubble(world, bee)
    const startX = bubble.x
    const startY = bubble.y
    for (let i = 0; i < 600 && bubble.phaseTime < bubble.shotTime; i++) updateBubbles(world, STEP)
    return { startX, startY, travel: Math.abs(bubble.x - startX), slack: bubble.shotSpeed * STEP }
  }

  it('says the new stop, the reach blowBubble gives in a plain and a boss room, and its mouth point', () => {
    const reaches: Record<string, number[]> = {}
    for (const [room, extra] of [['plain', {}], ['boss', { kind: 'boss', world: 'royal-chamber' }]] as const) {
      reaches[room] = []
      for (const stop of [0, 1, 2]) {
        const { world, bee } = beeWorld('normal', extra as Partial<RoundDefinition>)
        bee.body.x = 3 * TILE
        take(world, bee, 'reed-pipe')
        if (stop !== 0) turnTo(world, bee, (stop + RANGE_STOPS - 1) % RANGE_STOPS)
        world.events.length = 0
        press(world, bee)
        const [event] = rangeEvents(world)
        expect(event.stop).toBe(stop)
        expect(event.reach).toBe(shotReachOf(world, bee))
        const shot = realShot(world, bee)
        expect(Math.abs(event.reach - shot.travel), `${room} stop ${stop}`).toBeLessThanOrEqual(shot.slack)
        expect([event.x, event.y]).toEqual([shot.startX, shot.startY])
        reaches[room].push(event.reach)
      }
    }
    expect(reaches.plain[2]).toBeCloseTo(reaches.plain[0] * 2)
    for (const stop of [0, 1, 2]) expect(reaches.boss[stop]).toBeCloseTo(reaches.plain[stop] * BOSS_SHOT_FACTOR ** 2)
  })
})

describe('the reed and the rules', () => {
  it('switched off the shots are plain at Normal; switched back on, the chosen stop again', () => {
    const { world, bee } = beeWorld()
    take(world, bee, 'reed-pipe')
    turnTo(world, bee, 1)
    bee.settings.switches['reed-pipe'] = false
    expect(rangeStopOf(bee)).toBe(0)
    expect(shotRangeFactor(bee)).toBe(1)
    bee.settings.switches['reed-pipe'] = true
    expect(rangeStopOf(bee)).toBe(1)
    expect(shotRangeFactor(bee)).toBe(RANGE_STOP_OF[1])
  })

  it('a lost life at Normal takes the reed: the next shot is plain', () => {
    const { world, bee } = beeWorld()
    take(world, bee, 'reed-pipe')
    killPlayer(world, bee)
    expect(bee.powers['reed-pipe']).toBe(false)
    expect(rangeStopOf(bee)).toBe(0)
    expect(shotRangeFactor(bee)).toBe(1)
  })

  it.todo('a lost life at Easy keeps the reed and its stop (lane B: killPlayer reads keepsPerks, §1.73)')

  it('the round\'s end leaves the reed and its stop', () => {
    const { world, bee } = beeWorld()
    take(world, bee, 'reed-pipe')
    turnTo(world, bee, 1)
    endRoundPowers(bee)
    expect(bee.powers['reed-pipe']).toBe(true)
    expect(rangeStopOf(bee)).toBe(1)
  })
})

describe('tendReed', () => {
  it('pushes one reed growth on the step playTime first reaches REED_DELAY, none before or after', () => {
    const world = createWorld({ index: 0, definition: arenaRound(), lap: 1, seed: 1, players: [], reed: REED_ROW })
    let pushedAt = -1
    let steps = 0
    while (world.playTime < REED_DELAY + 1) {
      world.playTime += STEP
      steps++
      const before = world.growths.length
      tendReed(world)
      if (world.growths.length > before) {
        expect(pushedAt).toBe(-1)
        pushedAt = steps
        expect(world.playTime).toBeGreaterThanOrEqual(REED_DELAY)
        expect(world.playTime - STEP).toBeLessThan(REED_DELAY)
      }
    }
    expect(pushedAt).toBeGreaterThan(0)
    expect(world.growths).toEqual([{ kind: 'reed', row: REED_ROW.id }])
  })
})
