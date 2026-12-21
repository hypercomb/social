// games/bubble/engine/weather.spec.ts
//
// The weather: a round that names none stays calm, step after step. Gusts go
// round their cycle on the round's own generator and push bees in the air;
// a storm adds rain that knocks flying and gliding bees down, and never
// costs a life.

import { describe, expect, it } from 'vitest'
import type { WeatherKind } from '../rounds/round-format.js'
import { MAX_ROUND_ROWS, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import type { ArenaRows } from './arena.test.js'
import { arenaRound, arenaWorld, held } from './arena.test.js'
import {
  FLY_SPEED, GLIDE_FALL_SPEED, GUST_AIR_SHARE, GUST_EVERY, GUST_JITTER, GUST_PUSH, GUST_TIME, GUST_WARNING,
  RAIN_EVERY, RAIN_KNOCK, RAIN_SPEED, RAIN_STUN, START_LIVES, STEP, TILE,
} from './constants.js'
import { boxCenterX } from './geometry.js'
import { updatePlayer } from './player.js'
import { Random } from './random.js'
import type { GameEvent } from './types.js'
import { dropRain, startGust, updateWeather, windPushOn } from './weather.js'
import { viewBottom } from './world.js'

describe('a round without weather', () => {
  it('stays calm: no gusts, no drops and no push, for a minute of play', () => {
    const { world, players: [bee] } = arenaWorld()
    const before = structuredClone(world.weather)
    expect(before).toEqual({ kind: null, gust: 'calm', gustTime: GUST_EVERY, direction: 1, rainTimer: RAIN_EVERY, drops: [] })
    for (let i = 0; i < 3600; i++) {
      updatePlayer(world, bee, held({ jump: i % 90 === 0 }), STEP)
      updateWeather(world, STEP)
      expect(windPushOn(world, bee)).toBe(0)
    }
    expect(world.weather).toEqual(before)
    expect(world.events.some(event => event.type === 'gust' || event.type === 'rain-hit')).toBe(false)
  })

  it('draws nothing from the round\'s generator', () => {
    const { world } = arenaWorld(arenaRound(), 1, 9)
    for (let i = 0; i < 3600; i++) updateWeather(world, STEP)
    expect(world.random.next()).toBe(new Random(9).next())
  })
})

// ── gusts ────────────────────────────────────────────────────────────────

type GustEvent = Extract<GameEvent, { type: 'gust' }>

/** A world with this weather, stepped `seconds` by the weather alone: the gust events and the step each came on. */
function gustsOver(kind: WeatherKind, seconds: number, seed = 5): { step: number; event: GustEvent }[] {
  const { world } = arenaWorld(arenaRound({}, { weather: kind }), 1, seed)
  const seen: { step: number; event: GustEvent }[] = []
  for (let step = 1; step <= Math.round(seconds / STEP); step++) {
    updateWeather(world, STEP)
    for (const event of world.events) if (event.type === 'gust') seen.push({ step, event })
    world.events.length = 0
  }
  return seen
}

/** Within a step of the time it should take. */
const onTime = (steps: number, seconds: number): boolean => Math.abs(steps * STEP - seconds) <= STEP + 1e-9

describe('gusts', () => {
  it('warn after GUST_EVERY of calm, blow for GUST_TIME after GUST_WARNING, then calm again', () => {
    const seen = gustsOver('gusts', 600)
    expect(seen.length).toBeGreaterThan(3 * 40)
    seen.forEach(({ event }, i) => expect(event.phase).toBe(['warn', 'start', 'end'][i % 3]))
    expect(onTime(seen[0].step, GUST_EVERY)).toBe(true)
    for (let i = 1; i < seen.length; i++) {
      const gap = seen[i].step - seen[i - 1].step
      const phase = seen[i].event.phase
      if (phase === 'start') expect(onTime(gap, GUST_WARNING), `warning of ${gap} steps`).toBe(true)
      if (phase === 'end') expect(onTime(gap, GUST_TIME), `blow of ${gap} steps`).toBe(true)
      if (phase === 'warn') {
        expect(gap * STEP).toBeGreaterThanOrEqual(GUST_EVERY - STEP)
        expect(gap * STEP).toBeLessThanOrEqual(GUST_EVERY + GUST_JITTER + STEP)
      }
      // A gust blows the way its warning said, to the end.
      if (phase !== 'warn') expect(seen[i].event.direction).toBe(seen[i - 1].event.direction)
    }
  })

  it('take their way and their calm from the round\'s generator, so the same seed brings the same weather', () => {
    const seen = gustsOver('gusts', 600, 21)
    const random = new Random(21)
    let calm = GUST_EVERY
    let at = 0
    for (let i = 0; i < seen.length; i += 3) {
      const direction = random.facing()
      expect(seen[i].event.direction).toBe(direction)
      expect(onTime(seen[i].step - at, calm)).toBe(true)
      if (i + 2 < seen.length) {
        calm = GUST_EVERY + random.range(0, GUST_JITTER)
        at = seen[i + 2].step
      }
    }
    expect(gustsOver('gusts', 600, 21)).toEqual(seen)
    const ways = new Set(seen.map(({ event }) => event.direction))
    expect([...ways].sort()).toEqual([-1, 1])
  })

  it('blow in a storm too', () => {
    expect(gustsOver('storm', 30).map(({ event }) => event.phase).slice(0, 3)).toEqual(['warn', 'start', 'end'])
  })
})

describe('windPushOn', () => {
  it('pushes a flying or gliding bee at GUST_PUSH, any other bee in the air at GUST_AIR_SHARE of it, one on the ground not at all', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { weather: 'gusts' }))
    world.weather.gust = 'blow'
    world.weather.direction = -1
    expect(bee.grounded).toBe(true)
    expect(windPushOn(world, bee)).toBe(0)
    bee.grounded = false
    expect(windPushOn(world, bee)).toBe(-GUST_PUSH * GUST_AIR_SHARE)
    bee.flying = true
    expect(windPushOn(world, bee)).toBe(-GUST_PUSH)
    bee.flying = false
    bee.gliding = true
    expect(windPushOn(world, bee)).toBe(-GUST_PUSH)
    world.weather.direction = 1
    expect(windPushOn(world, bee)).toBe(GUST_PUSH)
    bee.phase = 'dying'
    expect(windPushOn(world, bee)).toBe(0)
  })

  it('pushes nothing while the air is calm or only warning', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { weather: 'gusts' }))
    bee.grounded = false
    bee.flying = true
    for (const gust of ['calm', 'warn'] as const) {
      world.weather.gust = gust
      expect(windPushOn(world, bee)).toBe(0)
    }
  })
})

// ── rain ─────────────────────────────────────────────────────────────────

/** A storm in an arena (a tall one when asked), its bee at its start. */
function storm(rows: ArenaRows = {}, height?: number, seed = 1): ReturnType<typeof arenaWorld> {
  return arenaWorld(arenaRound(rows, { weather: 'storm' }, height), 1, seed)
}

describe('rain', () => {
  it('never falls in a round of gusts alone', () => {
    const { world } = arenaWorld(arenaRound({}, { weather: 'gusts' }))
    for (let i = 0; i < 3600; i++) {
      updateWeather(world, STEP)
      expect(world.weather.drops).toEqual([])
    }
  })

  it('starts a drop at the top of the view, in a column inside the walls, every RAIN_EVERY', () => {
    const { world } = storm({}, MAX_ROUND_ROWS)
    world.viewTop = 600
    const starts: number[] = []
    let known = new Set<number>()
    for (let step = 1; step <= 600; step++) {
      updateWeather(world, STEP)
      for (const drop of world.weather.drops) {
        if (known.has(drop.id)) continue
        starts.push(step)
        expect(drop.y).toBe(world.viewTop)
        const col = drop.x / TILE - 0.5
        expect(Number.isInteger(col) && col >= 1 && col <= ROUND_COLUMNS - 2, `x ${drop.x}`).toBe(true)
      }
      known = new Set(world.weather.drops.map(drop => drop.id))
    }
    expect(onTime(starts[0], RAIN_EVERY)).toBe(true)
    for (let i = 1; i < starts.length; i++) expect(onTime(starts[i] - starts[i - 1], RAIN_EVERY)).toBe(true)
    expect(starts.length).toBeGreaterThanOrEqual(10 / RAIN_EVERY - 1)
    expect(starts.length).toBeLessThanOrEqual(10 / RAIN_EVERY)
  })

  it('falls at RAIN_SPEED and is gone on the first block it meets, or below the view', () => {
    // A ledge under the left half of the view; the right half is open down to the view's bottom.
    const { world } = storm({ 44: '='.repeat(15) + '.'.repeat(15) }, MAX_ROUND_ROWS, 4)
    world.viewTop = 600
    const ledgeTop = 44 * TILE
    const bottom = viewBottom(world)
    let pastTheLedge = false
    const last = new Map<number, number>()
    for (let step = 0; step < 600; step++) {
      updateWeather(world, STEP)
      for (const drop of world.weather.drops) {
        const before = last.get(drop.id)
        if (before !== undefined) expect(drop.y - before).toBeCloseTo(RAIN_SPEED * STEP)
        expect(drop.y).toBeLessThanOrEqual(bottom)
        if (drop.x < 16 * TILE) expect(drop.y).toBeLessThan(ledgeTop)
        else if (drop.y > ledgeTop) pastTheLedge = true
      }
      last.clear()
      for (const drop of world.weather.drops) last.set(drop.id, drop.y)
    }
    expect(pastTheLedge).toBe(true)
  })

  it('knocks a flying or gliding bee down and keeps it out of the air for RAIN_STUN, saying where', () => {
    for (const how of ['flying', 'gliding'] as const) {
      const { world, players: [bee] } = storm()
      bee.body.y = 200
      bee.grounded = false
      bee[how] = true
      bee.vy = how === 'flying' ? -FLY_SPEED : GLIDE_FALL_SPEED
      const x = boxCenterX(bee.body)
      world.weather.drops.push({ id: 999, x, y: bee.body.y - 2 })
      updateWeather(world, STEP)
      const y = bee.body.y - 2 + RAIN_SPEED * STEP
      expect(bee, how).toMatchObject({ vy: RAIN_KNOCK, rainStun: RAIN_STUN, flying: false, gliding: false })
      expect(world.events).toEqual([{ type: 'rain-hit', player: 0, x, y }])
      expect(world.weather.drops).toEqual([])
      expect(bee).toMatchObject({ phase: 'playing', lives: START_LIVES })
    }
  })

  it('never slows a bee already falling faster than RAIN_KNOCK', () => {
    const { world, players: [bee] } = storm()
    bee.body.y = 200
    bee.grounded = false
    bee.flying = true
    bee.vy = RAIN_KNOCK * 2
    world.weather.drops.push({ id: 999, x: boxCenterX(bee.body), y: bee.body.y - 2 })
    updateWeather(world, STEP)
    expect(bee.vy).toBe(RAIN_KNOCK * 2)
    expect(bee.rainStun).toBe(RAIN_STUN)
  })

  it('passes by a bee that walks or only jumps', () => {
    for (const grounded of [true, false]) {
      const { world, players: [bee] } = storm()
      bee.grounded = grounded
      bee.vy = grounded ? 0 : -200
      const drop = { id: 999, x: boxCenterX(bee.body), y: bee.body.y - 2 }
      world.weather.drops.push(drop)
      for (let i = 0; i < 4; i++) updateWeather(world, STEP)
      expect(world.weather.drops).toContain(drop)
      expect(drop.y).toBeGreaterThan(bee.body.y)
      expect(bee).toMatchObject({ rainStun: 0, vy: grounded ? 0 : -200 })
      expect(world.events.some(event => event.type === 'rain-hit')).toBe(false)
    }
  })

  it('never costs a life: a minute of storm on a bee that flies whenever it may', () => {
    const { world, players: [bee] } = storm({}, undefined, 3)
    bee.body.y = 200
    bee.grounded = false
    let hits = 0
    for (let i = 0; i < 3600; i++) {
      bee.rainStun = Math.max(0, bee.rainStun - STEP)
      bee.flying = bee.rainStun <= 0
      bee.vy = 0
      updateWeather(world, STEP)
      hits += world.events.filter(event => event.type === 'rain-hit').length
      world.events.length = 0
    }
    expect(hits).toBeGreaterThan(3)
    expect(hits).toBeLessThanOrEqual(Math.ceil(60 / RAIN_STUN))
    expect(bee).toMatchObject({ phase: 'playing', lives: START_LIVES })
  })

  it('the same seed and the same bees bring the same rain', () => {
    const run = (): unknown => {
      const { world, players: [bee] } = storm({}, undefined, 8)
      bee.body.y = 200
      bee.grounded = false
      bee.gliding = true
      const events: GameEvent[] = []
      for (let i = 0; i < 1800; i++) {
        updateWeather(world, STEP)
        events.push(...world.events)
        world.events.length = 0
      }
      return { weather: world.weather, events, bee: { vy: bee.vy, rainStun: bee.rainStun } }
    }
    expect(run()).toEqual(run())
  })
})

// ── weather a boss brings ────────────────────────────────────────────────

describe('startGust', () => {
  /** Steps a world by the weather alone for `seconds`: the gust events and the step each came on. */
  function stepGusts(world: ReturnType<typeof arenaWorld>['world'], seconds: number): { step: number; event: GustEvent }[] {
    const seen: { step: number; event: GustEvent }[] = []
    for (let step = 1; step <= Math.round(seconds / STEP); step++) {
      updateWeather(world, STEP)
      for (const event of world.events) if (event.type === 'gust') seen.push({ step, event })
      world.events.length = 0
    }
    return seen
  }

  it('in still air warns its way at once, blows for GUST_TIME after GUST_WARNING, ends, then stays calm', () => {
    const { world } = arenaWorld(arenaRound(), 1, 9)
    startGust(world, -1)
    expect(world.events).toEqual([{ type: 'gust', phase: 'warn', direction: -1 }])
    world.events.length = 0
    const seen = stepGusts(world, 120)
    expect(seen.map(({ event }) => event)).toEqual([
      { type: 'gust', phase: 'start', direction: -1 },
      { type: 'gust', phase: 'end', direction: -1 },
    ])
    expect(onTime(seen[0].step, GUST_WARNING)).toBe(true)
    expect(onTime(seen[1].step - seen[0].step, GUST_TIME)).toBe(true)
    expect(world.weather.gust).toBe('calm')
    // Still air draws nothing from the round's generator, before or after.
    expect(world.random.next()).toBe(new Random(9).next())
  })

  it('pushes a bee in the air while its gust blows, even in still air', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.grounded = false
    bee.flying = true
    startGust(world, 1)
    expect(windPushOn(world, bee)).toBe(0)
    stepGusts(world, GUST_WARNING + STEP)
    expect(world.weather.gust).toBe('blow')
    expect(windPushOn(world, bee)).toBe(GUST_PUSH)
  })

  it('is ignored unless the air is calm', () => {
    const { world } = arenaWorld()
    startGust(world, 1)
    stepGusts(world, GUST_WARNING / 2)
    const warning = structuredClone(world.weather)
    startGust(world, -1)
    expect(world.weather).toEqual(warning)
    expect(world.events).toEqual([])
    stepGusts(world, GUST_WARNING)
    expect(world.weather.gust).toBe('blow')
    startGust(world, -1)
    expect(world.weather.direction).toBe(1)
    expect(world.events).toEqual([])
  })

  it('in a round of gusts, ends its gust back into the round\'s own cycle', () => {
    const { world } = arenaWorld(arenaRound({}, { weather: 'gusts' }), 1, 5)
    startGust(world, 1)
    world.events.length = 0
    const seen = stepGusts(world, 120)
    expect(seen.slice(0, 2).map(({ event }) => event.phase)).toEqual(['start', 'end'])
    expect(seen.length).toBeGreaterThan(3)
    seen.slice(2).forEach(({ event }, i) => expect(event.phase).toBe(['warn', 'start', 'end'][i % 3]))
    const gap = (seen[2].step - seen[1].step) * STEP
    expect(gap).toBeGreaterThanOrEqual(GUST_EVERY - STEP)
    expect(gap).toBeLessThanOrEqual(GUST_EVERY + GUST_JITTER + STEP)
  })
})

describe('dropRain', () => {
  it('lets a drop fall in still air at RAIN_SPEED, until the first block it meets', () => {
    const { world } = arenaWorld()
    const x = 10.5 * TILE
    dropRain(world, x, 4 * TILE)
    expect(world.weather.drops).toEqual([{ id: expect.any(Number), x, y: 4 * TILE }])
    updateWeather(world, STEP)
    expect(world.weather.drops[0].y).toBeCloseTo(4 * TILE + RAIN_SPEED * STEP)
    let steps = 1
    while (world.weather.drops.length > 0 && steps < 600) {
      updateWeather(world, STEP)
      steps++
    }
    expect(world.weather.drops).toEqual([])
    // The floor row is the first block under an open arena.
    expect(4 * TILE + RAIN_SPEED * STEP * steps).toBeGreaterThanOrEqual((ROUND_ROWS - 2) * TILE)
    expect(4 * TILE + RAIN_SPEED * STEP * (steps - 1)).toBeLessThan((ROUND_ROWS - 1) * TILE)
  })

  it('knocks a flying bee down in still air, and never costs a life', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.body.y = 200
    bee.grounded = false
    bee.flying = true
    bee.vy = -FLY_SPEED
    const x = boxCenterX(bee.body)
    dropRain(world, x, bee.body.y - 2)
    updateWeather(world, STEP)
    expect(bee).toMatchObject({ vy: RAIN_KNOCK, rainStun: RAIN_STUN, flying: false, phase: 'playing', lives: START_LIVES })
    expect(world.events).toEqual([{ type: 'rain-hit', player: 0, x, y: bee.body.y - 2 + RAIN_SPEED * STEP }])
  })

  it('starts no rain of its own in still air', () => {
    const { world } = arenaWorld(arenaRound(), 1, 9)
    dropRain(world, 10.5 * TILE, 4 * TILE)
    for (let i = 0; i < 3600; i++) {
      updateWeather(world, STEP)
      expect(world.weather.drops.length).toBeLessThanOrEqual(1)
    }
    expect(world.weather.rainTimer).toBe(RAIN_EVERY)
    expect(world.random.next()).toBe(new Random(9).next())
  })
})
