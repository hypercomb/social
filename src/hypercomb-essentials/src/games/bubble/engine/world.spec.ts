// games/bubble/engine/world.spec.ts
//
// One round as data: what createWorld lays out for each kind of round, the
// hurry clock for every kind and lap, and the helpers every system shares
// (ids, pop chains, events, the bee in a slot, perks, the view, breakouts).

import { describe, expect, it } from 'vitest'
import type { RoundDefinition, RoundKind } from '../rounds/round-format.js'
import { FLOOR_ROW, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import { arenaRound } from './arena.test.js'
import {
  BONUS_TIME, CHASER_DELAY, CLIMB_HURRY_PER_BAND, TIDE_CLEAR_ROWS, ESCAPE_TIME, EXTRA_LIFE_FIRST, GEM_ROOM_TIME, GIANT_HORNET_ESCAPE_TIME, GUST_EVERY,
  HURRY_BASE, HURRY_FLOOR, HURRY_MAX, HURRY_PER_ENEMY, LAP_HURRY_STEP, LETTER_EVERY, LETTER_WORD, PLAYER_HEIGHT,
  PLAYER_WIDTH, RAIN_EVERY, SPECIAL_EVERY, START_LIVES, TILE, WORLD_HEIGHT,
} from './constants.js'
import { Random } from './random.js'
import { Terrain } from './terrain.js'
import type { PlannedItem, PlayerSlot, PlayerState } from './types.js'
import { PERK_KINDS, defaultBeeSettings, newRun, noPowers, noSkills, plainPerkStages } from './types.js'
import {
  climbRespawnSpot, countChainDefeat, createWorld, emitEvent, escapeTimeOf, holdsJar, hurryTime, nextEntityId, perkOn,
  playerInSlot, roundIsWon, startChain, treatRoomTime, viewBottom,
} from './world.js'

interface Fill {
  readonly pests?: number
  readonly treats?: number
  readonly boss?: boolean
}

/** A plain garden of the given kind, with pests, honey drops or the boss along row 10. */
function definitionOf(kind: RoundKind, fill: Fill = {}, extra: Partial<RoundDefinition> = {}): RoundDefinition {
  const map = Array.from({ length: ROUND_ROWS }, (_, row) =>
    row === FLOOR_ROW ? '#'.repeat(ROUND_COLUMNS) : `#${'.'.repeat(ROUND_COLUMNS - 2)}#`)
  const markers = [
    ...Array.from({ length: fill.pests ?? 0 }, () => 'w'),
    ...Array.from({ length: fill.treats ?? 0 }, () => '*'),
    ...(fill.boss ? ['@'] : []),
  ]
  const row = [...map[10]]
  markers.forEach((marker, i) => { row[1 + i] = marker })
  map[10] = row.join('')
  const line = [...map[FLOOR_ROW - 1]]
  line[3] = '1'
  map[FLOOR_ROW - 1] = line.join('')
  return { id: `${kind}-1`, name: 'World Test', world: 'meadow', kind, map, gather: { col: 16, row: 5 }, ...extra }
}

function bee(slot: PlayerSlot): PlayerState {
  return {
    slot,
    body: { x: 40 + slot * 200, y: FLOOR_ROW * 16 - PLAYER_HEIGHT, w: PLAYER_WIDTH, h: PLAYER_HEIGHT },
    vx: 0, vy: 0, facing: 1, grounded: true, coyote: 0, jumpBuffer: 0,
    phase: 'playing', phaseTime: 0, invulnerable: 0, shield: 0,
    blowCooldown: 0, blowBuffer: 0, blowPose: 0, heldJump: false, heldBlow: false,
    powers: noPowers(), settings: defaultBeeSettings(), jumpHeld: -1, running: false, flying: false, gliding: false, rainStun: 0,
    score: 0, lives: START_LIVES, letters: [...LETTER_WORD].map(() => false), nextExtraLife: EXTRA_LIFE_FIRST,
    stride: 0, carry: null,
    skills: noSkills(), strideCounted: 0, perkQueue: [], webbed: 0, perkSources: {}, shieldNext: null, shieldFrom: null,
    wing: 0, wingCapacity: 0, honeyScore: 0, perkStages: plainPerkStages(), compass: null, rangeStop: 0, heldRange: false, trophyStep: 0, flourishRest: 0,
  }
}

const worldOf = (definition: RoundDefinition, lap = 1, players: PlayerState[] = [bee(0)]): ReturnType<typeof createWorld> =>
  createWorld({ index: 4, definition, lap, seed: 1234, players })

describe('hurryTime', () => {
  it('gives a normal round its base time plus a little per pest, up to the cap', () => {
    expect(hurryTime(definitionOf('normal'), 0, 1)).toBe(HURRY_BASE)
    expect(hurryTime(definitionOf('normal'), 5, 1)).toBe(HURRY_BASE + 5 * HURRY_PER_ENEMY)
    const atCap = (HURRY_MAX - HURRY_BASE) / HURRY_PER_ENEMY
    expect(hurryTime(definitionOf('normal'), atCap, 1)).toBe(HURRY_MAX)
    expect(hurryTime(definitionOf('normal'), atCap + 6, 1)).toBe(HURRY_MAX)
  })

  it('takes the round\'s own hurry over the pest count', () => {
    expect(hurryTime(definitionOf('normal', {}, { hurry: 45 }), 3, 1)).toBe(45)
    expect(hurryTime(definitionOf('normal', {}, { hurry: 110 }), 3, 1)).toBe(110) // its own time is not capped
  })

  it('hurries sooner each lap, never below the floor', () => {
    const plain = definitionOf('normal')
    const base = HURRY_BASE + 4 * HURRY_PER_ENEMY
    expect(hurryTime(plain, 4, 2)).toBeCloseTo(base * (1 - LAP_HURRY_STEP))
    expect(hurryTime(plain, 4, 3)).toBeCloseTo(base * (1 - 2 * LAP_HURRY_STEP))
    expect(hurryTime(plain, 4, 4)).toBeCloseTo(base * HURRY_FLOOR)
    expect(hurryTime(plain, 4, 20)).toBeCloseTo(base * HURRY_FLOOR)
    expect(hurryTime(definitionOf('normal', {}, { hurry: 40 }), 4, 2)).toBeCloseTo(40 * (1 - LAP_HURRY_STEP))
  })

  it('never speeds a lap before the first up or down', () => {
    expect(hurryTime(definitionOf('normal'), 2, 0)).toBe(HURRY_BASE + 2 * HURRY_PER_ENEMY)
    expect(hurryTime(definitionOf('normal'), 2, -3)).toBe(HURRY_BASE + 2 * HURRY_PER_ENEMY)
  })

  it('never hurries a bonus room or the boss, on any lap', () => {
    for (const lap of [1, 2, 5]) {
      expect(hurryTime(definitionOf('bonus'), 0, lap)).toBe(Infinity)
      expect(hurryTime(definitionOf('boss'), 0, lap)).toBe(Infinity)
      expect(hurryTime(definitionOf('boss', {}, { hurry: 30 }), 0, lap)).toBe(Infinity)
    }
  })
})

describe('createWorld', () => {
  it('lays out a normal round with its clocks running and nothing in it yet', () => {
    const players = [bee(0), bee(1)]
    const definition = definitionOf('normal', { pests: 4 })
    const world = createWorld({ index: 7, definition, lap: 2, seed: 99, players })
    expect(world.index).toBe(7)
    expect(world.definition).toBe(definition)
    expect(world.round.definition).toBe(definition)
    expect(world.round.enemies).toHaveLength(4)
    expect(world.terrain).toBeInstanceOf(Terrain)
    expect(world.terrain.isSolid(0, 3)).toBe(true)
    expect(world.lap).toBe(2)
    expect(world.random).toBeInstanceOf(Random)
    expect(world.players).toBe(players)
    for (const list of [world.enemies, world.bubbles, world.projectiles, world.floods, world.items, world.chasers, world.events]) {
      expect(list).toEqual([])
    }
    expect(world.boss).toBeNull()
    expect([world.time, world.playTime]).toEqual([0, 0])
    const at = hurryTime(definition, 4, 2)
    expect(world.hurry).toEqual({ at, triggered: false, nextChaser: at + CHASER_DELAY })
    expect(world.bonus).toBeNull()
    expect(world.letterTimer).toBe(LETTER_EVERY)
    expect(world.specialTimer).toBe(Infinity)
    expect(world.powerUpDone).toBe(false)
    expect(world.chains.size).toBe(0)
    expect([world.nextChainId, world.nextId, world.warp, world.wordComplete]).toEqual([1, 1, 0, false])
    expect(world.viewTop).toBe(0)
    expect(world.weather).toEqual({ kind: null, gust: 'calm', gustTime: GUST_EVERY, direction: 1, rainTimer: RAIN_EVERY, drops: [] })
  })

  it('takes the weather of the round, calm to begin with', () => {
    expect(worldOf(definitionOf('normal', { pests: 1 }, { weather: 'gusts' })).weather.kind).toBe('gusts')
    const storm = worldOf(definitionOf('normal', { pests: 1 }, { weather: 'storm' })).weather
    expect([storm.kind, storm.gust, storm.drops]).toEqual(['storm', 'calm', []])
  })

  it('gives a gem room a shorter clock than a bonus room, and no hurry, letters, specials or power-up', () => {
    expect(treatRoomTime('bonus')).toBe(BONUS_TIME)
    expect(treatRoomTime('gem')).toBe(GEM_ROOM_TIME)
    expect(GEM_ROOM_TIME).toBeLessThan(BONUS_TIME)
    const world = worldOf(definitionOf('gem', { treats: 6 }))
    expect(world.bonus).toEqual({ timer: GEM_ROOM_TIME, total: 6, collected: 0 })
    expect([world.hurry.at, world.letterTimer, world.specialTimer, world.powerUpDone]).toEqual([Infinity, Infinity, Infinity, true])
  })

  it('starts the special clock only when a normal round names a special', () => {
    expect(worldOf(definitionOf('normal', { pests: 1 }, { special: 'honey' })).specialTimer).toBe(SPECIAL_EVERY)
    expect(worldOf(definitionOf('bonus', { treats: 8 }, { special: 'honey' })).specialTimer).toBe(Infinity)
  })

  it('gives a bonus room its clock and drop count, and no hurry, letters, specials or power-up', () => {
    const world = worldOf(definitionOf('bonus', { treats: 9 }))
    expect(world.bonus).toEqual({ timer: BONUS_TIME, total: 9, collected: 0 })
    expect(world.hurry.at).toBe(Infinity)
    expect(world.hurry.nextChaser).toBe(Infinity)
    expect(world.letterTimer).toBe(Infinity)
    expect(world.specialTimer).toBe(Infinity)
    expect(world.powerUpDone).toBe(true)
  })

  it('gives the boss round no bonus clock, hurry, letters, specials or power-up', () => {
    const world = worldOf(definitionOf('boss', { boss: true }))
    expect(world.bonus).toBeNull()
    expect(world.round.boss).toEqual({ col: 1, row: 10 })
    expect(world.hurry.at).toBe(Infinity)
    expect(world.letterTimer).toBe(Infinity)
    expect(world.specialTimer).toBe(Infinity)
    expect(world.powerUpDone).toBe(true)
    expect(world.boss).toBeNull() // the game puts the boss in
  })

  it('seeds the round\'s generator from the seed it is given', () => {
    const definition = definitionOf('normal', { pests: 1 })
    const first = (seed: number): number[] => {
      const world = createWorld({ index: 0, definition, lap: 1, seed, players: [] })
      return [world.random.next(), world.random.next()]
    }
    expect(first(5)).toEqual(first(5))
    expect(first(5)).not.toEqual(first(6))
    const reference = new Random(5)
    expect(first(5)).toEqual([reference.next(), reference.next()])
  })

  it('refuses a map that is not 26 rows of 32', () => {
    const definition = definitionOf('normal', { pests: 1 })
    expect(() => worldOf({ ...definition, map: definition.map.slice(1) })).toThrow()
  })

  it('allows a warp from a round laid out on its own, and keeps what the game says otherwise', () => {
    const definition = definitionOf('normal', { pests: 1 })
    expect(createWorld({ index: 0, definition, lap: 1, seed: 1, players: [] }).warpAllowed).toBe(true)
    expect(createWorld({ index: 0, definition, lap: 1, seed: 1, players: [], warpAllowed: true }).warpAllowed).toBe(true)
    expect(createWorld({ index: 0, definition, lap: 1, seed: 1, players: [], warpAllowed: false }).warpAllowed).toBe(false)
  })
})

describe('ids, chains, events and slots', () => {
  it('numbers new things one after another', () => {
    const world = worldOf(definitionOf('normal', { pests: 1 }))
    expect([nextEntityId(world), nextEntityId(world), nextEntityId(world)]).toEqual([1, 2, 3])
    expect(world.nextId).toBe(4)
  })

  it('opens chains numbered from 1, each starting at no defeats', () => {
    const world = worldOf(definitionOf('normal', { pests: 1 }))
    expect(startChain(world)).toBe(1)
    expect(startChain(world)).toBe(2)
    expect([...world.chains]).toEqual([[1, 0], [2, 0]])
  })

  it('counts each chain\'s defeats on their own', () => {
    const world = worldOf(definitionOf('normal', { pests: 1 }))
    const a = startChain(world)
    const b = startChain(world)
    expect([countChainDefeat(world, a), countChainDefeat(world, a), countChainDefeat(world, b), countChainDefeat(world, a)])
      .toEqual([1, 2, 1, 3])
    expect(world.chains.get(a)).toBe(3)
    expect(world.chains.get(b)).toBe(1)
  })

  it('counts chain 0 (no chain) as a chain of one, every time, without recording it', () => {
    const world = worldOf(definitionOf('normal', { pests: 1 }))
    expect([countChainDefeat(world, 0), countChainDefeat(world, 0), countChainDefeat(world, -1)]).toEqual([1, 1, 1])
    expect(world.chains.size).toBe(0)
  })

  it('counts a chain it never opened from one', () => {
    const world = worldOf(definitionOf('normal', { pests: 1 }))
    expect([countChainDefeat(world, 40), countChainDefeat(world, 40)]).toEqual([1, 2])
  })

  it('keeps events in the order they happened', () => {
    const world = worldOf(definitionOf('normal', { pests: 1 }))
    emitEvent(world, { type: 'hurry' })
    emitEvent(world, { type: 'blow', player: 0 })
    expect(world.events).toEqual([{ type: 'hurry' }, { type: 'blow', player: 0 }])
  })

  it('finds the bee in a slot, whatever order the bees are kept in', () => {
    const yellow = bee(0)
    const blue = bee(1)
    const world = worldOf(definitionOf('normal', { pests: 1 }), 1, [blue, yellow])
    expect(playerInSlot(world, 0)).toBe(yellow)
    expect(playerInSlot(world, 1)).toBe(blue)
    const alone = worldOf(definitionOf('normal', { pests: 1 }), 1, [yellow])
    expect(playerInSlot(alone, 1)).toBeUndefined()
    expect(playerInSlot(alone, 2)).toBeUndefined()
  })
})

describe('perks, the view and breakouts', () => {
  it('counts a perk only while the bee holds it and its switch is on', () => {
    for (const perk of PERK_KINDS) {
      const player = bee(0)
      expect(perkOn(player, perk), perk).toBe(false)
      player.powers[perk] = true
      expect(perkOn(player, perk), perk).toBe(true)
      player.settings.switches[perk] = false
      expect(perkOn(player, perk), perk).toBe(false)
    }
  })

  it('shows one screen from the top of the view, never past the bottom of the round', () => {
    const world = worldOf(definitionOf('normal', { pests: 1 }))
    expect(viewBottom(world)).toBe(WORLD_HEIGHT)
    world.viewTop = TILE * 4
    expect(viewBottom(world)).toBe(WORLD_HEIGHT)
  })

  it('shows the screen the top of the view is on in a tall round', () => {
    const one = definitionOf('normal', { pests: 1 })
    const tall = [...one.map.slice(0, 1), ...Array.from({ length: 26 }, () => one.map[1]), ...one.map.slice(1)]
    const world = worldOf({ ...one, map: tall })
    expect(world.terrain.height).toBe(52 * TILE)
    expect(viewBottom(world)).toBe(WORLD_HEIGHT)
    world.viewTop = TILE * 10
    expect(viewBottom(world)).toBe(TILE * 10 + WORLD_HEIGHT)
    world.viewTop = TILE * 40
    expect(viewBottom(world)).toBe(52 * TILE)
  })

  it('lets a giant hornet break out sooner than any other pest', () => {
    expect(escapeTimeOf('giant-hornet')).toBe(GIANT_HORNET_ESCAPE_TIME)
    expect(GIANT_HORNET_ESCAPE_TIME).toBeLessThan(ESCAPE_TIME)
    for (const kind of ['ant', 'beetle', 'hopper', 'hornet', 'wasp', 'moth', 'spider'] as const) expect(escapeTimeOf(kind), kind).toBe(ESCAPE_TIME)
  })
})

// -- goal climbs (section 1.158 to 1.169) ----------------------------------

const CLIMB_ROWS = ROUND_ROWS * 3

/** A three-band climb: the door at the top (col 15, row 2), a pollen key at
 *  row 30, one-block footholds at (10, 20), (10, 40) and (25, 40). */
function climbRound(extra: Partial<RoundDefinition> = { goal: 'keys' }): RoundDefinition {
  return arenaRound({
    2: `${'.'.repeat(14)}D${'.'.repeat(15)}`,
    20: `${'.'.repeat(9)}#${'.'.repeat(20)}`,
    30: `${'.'.repeat(5)}+${'.'.repeat(24)}`,
    40: `${'.'.repeat(9)}#${'.'.repeat(14)}#${'.'.repeat(5)}`,
  }, { id: 'climb', ...extra }, CLIMB_ROWS)
}

const cell = (col: number, row: number) => ({ x: col * TILE, y: row * TILE, w: TILE, h: TILE })

describe('a goal climb', () => {
  it('createWorld builds climb from a goal round, and null otherwise', () => {
    const world = worldOf(climbRound())
    expect(world.climb).toEqual({
      goal: 'keys', door: cell(15, 2), doorOpen: false, keys: [cell(6, 30)], keysTaken: [false], levers: [], leversPulled: [],
      bandsOpen: [false, false, false], bandOpenedAt: [null, null, null], tide: CLIMB_ROWS * TILE, jar: null, footholds: [null, null], entered: -1, tideWarned: false,
    })
    // The same map with no goal, a one-screen round with a goal, and a tall
    // treat room with a goal: no climb.
    expect(worldOf(climbRound({})).climb).toBeNull()
    expect(worldOf(arenaRound({ 2: `${'.'.repeat(14)}D${'.'.repeat(15)}` }, { goal: 'keys' })).climb).toBeNull()
    expect(worldOf(climbRound({ goal: 'keys', kind: 'bonus' })).climb).toBeNull()
    expect(worldOf(definitionOf('normal')).climb).toBeNull()
  })

  it('roundIsWon reads entered in a climb, never the pest count', () => {
    const climb = worldOf(climbRound())
    expect(climb.enemies).toEqual([])
    expect(roundIsWon(climb)).toBe(false)
    climb.climb!.entered = 1
    expect(roundIsWon(climb)).toBe(true)
    // A plain round with no pest left is won.
    expect(roundIsWon(worldOf(climbRound({})))).toBe(true)
  })

  it('climbRespawnSpot picks the resting spot nearest the foothold, never within TIDE_CLEAR_ROWS above the tide', () => {
    const world = worldOf(climbRound(), 1, [bee(0), bee(1)])
    const climb = world.climb!
    const start = (slot: 0 | 1) => ({ x: (world.round.starts[slot].col + 1) * TILE, y: (world.round.starts[slot].row + 1) * TILE })
    // No foothold yet: the bee's start (its cell is col 4, so its feet are at x 80).
    expect(climbRespawnSpot(world, 0)).toEqual(start(0))
    expect(start(0)).toEqual({ x: 5 * TILE, y: (CLIMB_ROWS - 1) * TILE })
    climb.footholds[0] = { x: 200, y: 630 }
    expect(climbRespawnSpot(world, 0)).toEqual({ x: 10.5 * TILE, y: 40 * TILE })
    // The blue bee has no foothold of its own.
    expect(climbRespawnSpot(world, 1)).toEqual(start(1))
    // The tide exactly TIDE_CLEAR_ROWS under the row-40 spots keeps them...
    climb.tide = 40 * TILE + TIDE_CLEAR_ROWS * TILE
    expect(climbRespawnSpot(world, 0)).toEqual({ x: 10.5 * TILE, y: 40 * TILE })
    // ...a hair higher, both are too near it: the next spot up.
    climb.tide -= 1
    expect(climbRespawnSpot(world, 0)).toEqual({ x: 10.5 * TILE, y: 20 * TILE })
    // Over every spot: the start.
    climb.tide = 0
    expect(climbRespawnSpot(world, 0)).toEqual(start(0))
  })

  it('hurryTime gives a 3-band climb CLIMB_HURRY_PER_BAND * 3 at Normal, whatever its pests', () => {
    for (const pests of [0, 5, 40]) {
      expect(hurryTime(climbRound(), pests, 1, 'normal')).toBe(CLIMB_HURRY_PER_BAND * 3)
      expect(hurryTime(climbRound({}), pests, 1, 'normal')).toBe(Math.min(HURRY_MAX, HURRY_BASE + HURRY_PER_ENEMY * pests))
    }
    expect(hurryTime(climbRound({ goal: 'keys', hurry: 70 }), 0, 1, 'normal')).toBe(70)
  })

  it('holdsJar: only the bee carrying the royal jelly, only in a carry climb', () => {
    const carry = worldOf(arenaRound({
      2: `${'.'.repeat(14)}D${'.'.repeat(15)}`,
      [CLIMB_ROWS - 2]: `${'.'.repeat(3)}1${'.'.repeat(6)}J${'.'.repeat(19)}`,
    }, { id: 'carry', goal: 'carry' }, CLIMB_ROWS), 1, [bee(0), bee(1)])
    const jar = carry.climb!.jar!
    expect([holdsJar(carry, 0), holdsJar(carry, 1)]).toEqual([false, false])
    jar.holder = 1
    expect([holdsJar(carry, 0), holdsJar(carry, 1)]).toEqual([false, true])
    jar.holder = 0
    expect([holdsJar(carry, 0), holdsJar(carry, 1)]).toEqual([true, false])
    const keys = worldOf(climbRound())
    expect([holdsJar(keys, 0), holdsJar(keys, 1), holdsJar(worldOf(definitionOf('normal')), 0)]).toEqual([false, false, false])
  })
})

describe('createWorld\'s wave 3 defaults', () => {
  it('a round laid out on its own: a new run, no task, ladder, growths, items, keepsake, maze, stir, climb or deals', () => {
    const world = worldOf(definitionOf('normal', { pests: 2 }))
    expect(world.run).toEqual(newRun())
    expect([world.task, world.ladder, world.keepsake, world.maze, world.mazeGate, world.climb, world.flourish])
      .toEqual([null, null, null, null, null, null, null])
    expect([world.growths, world.items]).toEqual([[], []])
    expect([world.growable, world.passiveDue, world.compassDue, world.reedDue, world.specialRiseX]).toEqual([null, null, null, null, null])
    expect([world.stir, world.trapHold, world.difficulty]).toEqual([0, 1, 'normal'])
  })

  it('keeps the run and the growable rows it is given, by identity', () => {
    const run = newRun()
    const growable: readonly PlannedItem[] = [{ id: 'shoe', name: 'Shoe', does: '', effect: 'shoe', look: 'shoe', weight: 1 }]
    const world = createWorld({ index: 0, definition: definitionOf('normal'), lap: 1, seed: 1, players: [bee(0)], run, growable })
    expect(world.run).toBe(run)
    expect(world.growable).toBe(growable)
  })
})
