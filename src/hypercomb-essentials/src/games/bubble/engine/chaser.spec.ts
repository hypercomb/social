// games/bubble/engine/chaser.spec.ts
//
// The smoke: which top corner it puffs in from, how it homes on the nearest
// playing bee (straight through blocks), how it speeds up to its cap and
// faster on later laps, how it fades in before it can hurt, and how it
// fades out and drifts away when dismissed. In a tall round it puffs in at
// the top corners of the view and chases anywhere in the round.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition } from '../rounds/round-format.js'
import { FLOOR_ROW, MAX_ROUND_ROWS, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import {
  CHASER_ACCELERATION, CHASER_CORNER_INSET, CHASER_MAX_SPEED, CHASER_RADIUS, CHASER_SPEED, CHASER_TURN, EXTRA_LIFE_FIRST, LAP_SPEED_STEP,
  LETTER_WORD, PLAYER_HEIGHT, PLAYER_WIDTH, START_LIVES, TILE, WORLD_HEIGHT, WORLD_WIDTH,
} from './constants.js'
import { chaserCanHurt, dismissChasers, spawnChaser, updateChasers } from './chaser.js'
import type { ChaserState, PlayerSlot, PlayerState, World } from './types.js'
import { defaultBeeSettings, noPowers, noSkills, plainPerkStages } from './types.js'
import { createWorld } from './world.js'

type Grid = string[][]

const FLOOR_TOP = FLOOR_ROW * TILE
const STEP = 1 / 60
const LEFT = { x: TILE * 2.5, y: TILE * 2.5 }
const RIGHT = { x: WORLD_WIDTH - TILE * 2.5, y: TILE * 2.5 }

/** A bee whose centre is at (x, y). */
function bee(slot: PlayerSlot, x: number, y = FLOOR_TOP - PLAYER_HEIGHT / 2): PlayerState {
  return {
    slot,
    body: { x: x - PLAYER_WIDTH / 2, y: y - PLAYER_HEIGHT / 2, w: PLAYER_WIDTH, h: PLAYER_HEIGHT },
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

function worldOf(players: PlayerState[], options: { lap?: number; rows?: number; build?: (grid: Grid) => void } = {}): World {
  const rows = options.rows ?? ROUND_ROWS
  const grid: Grid = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: ROUND_COLUMNS }, (_, col) => (col === 0 || col === ROUND_COLUMNS - 1 || row === rows - 1 ? '#' : '.')))
  options.build?.(grid)
  const definition: RoundDefinition = {
    id: 'smoke-1', name: 'Smoke', world: 'night-garden', kind: 'normal', map: grid.map(line => line.join('')), gather: { col: 16, row: 5 },
  }
  return createWorld({ index: 0, definition, lap: options.lap ?? 1, seed: 1, players })
}

const center = (player: PlayerState): { x: number; y: number } =>
  ({ x: player.body.x + player.body.w / 2, y: player.body.y + player.body.h / 2 })

/** A puff already in the round at (x, y), fully arrived. */
function puff(world: World, x: number, y: number): ChaserState {
  const chaser = spawnChaser(world)
  chaser.x = x
  chaser.y = y
  chaser.presence = 1
  return chaser
}

describe('spawnChaser', () => {
  it('puffs in at the top corner farther from the bee', () => {
    expect(spawnChaser(worldOf([bee(0, 51)]))).toMatchObject(RIGHT)
    expect(spawnChaser(worldOf([bee(0, 461)]))).toMatchObject(LEFT)
  })

  it('judges each corner by the bee nearest to it', () => {
    // The right corner is far from the yellow bee but right next to the blue.
    const world = worldOf([bee(0, 51), bee(1, 451, 50)])
    expect(spawnChaser(world)).toMatchObject(LEFT)
  })

  it('counts only bees that are playing', () => {
    const dying = bee(0, 51)
    dying.phase = 'dying'
    expect(spawnChaser(worldOf([dying, bee(1, 311)]))).toMatchObject(LEFT)
    const counted = bee(0, 51)
    expect(spawnChaser(worldOf([counted, bee(1, 311)]))).toMatchObject(RIGHT)
  })

  it('takes the left corner when no bee is playing, or both corners are as far', () => {
    const out = bee(0, 451)
    out.phase = 'out'
    expect(spawnChaser(worldOf([out]))).toMatchObject(LEFT)
    expect(spawnChaser(worldOf([]))).toMatchObject(LEFT)
    expect(spawnChaser(worldOf([bee(0, WORLD_WIDTH / 2)]))).toMatchObject(LEFT)
  })

  it('starts still and unseen, at the chase speed, and says where', () => {
    const world = worldOf([bee(0, 51)])
    const chaser = spawnChaser(world)
    expect(chaser).toEqual({ id: 1, ...RIGHT, vx: 0, vy: 0, age: 0, speed: CHASER_SPEED, presence: 0, leaving: false })
    expect(world.chasers).toEqual([chaser])
    expect(world.events).toEqual([{ type: 'chaser', ...RIGHT }])
    expect(chaserCanHurt(chaser)).toBe(false)
  })

  it('starts faster on each later lap, never slower before the first', () => {
    expect(spawnChaser(worldOf([], { lap: 2 })).speed).toBeCloseTo(CHASER_SPEED * (1 + LAP_SPEED_STEP))
    expect(spawnChaser(worldOf([], { lap: 3 })).speed).toBeCloseTo(CHASER_SPEED * (1 + 2 * LAP_SPEED_STEP))
    expect(spawnChaser(worldOf([], { lap: 0 })).speed).toBe(CHASER_SPEED)
    expect(spawnChaser(worldOf([], { lap: -2 })).speed).toBe(CHASER_SPEED)
  })
})

describe('updateChasers', () => {
  it('fades in over half a second, and only then can hurt', () => {
    const world = worldOf([bee(0, 51)])
    const chaser = spawnChaser(world)
    updateChasers(world, 0.25)
    expect(chaser.presence).toBeCloseTo(0.5)
    expect(chaserCanHurt(chaser)).toBe(false)
    updateChasers(world, 0.25)
    expect(chaser.presence).toBe(1)
    expect(chaserCanHurt(chaser)).toBe(true)
    updateChasers(world, 1)
    expect(chaser.presence).toBe(1)
  })

  it('arrives in whole steps too', () => {
    const world = worldOf([bee(0, 51)])
    const chaser = spawnChaser(world)
    for (let i = 0; i < 31; i++) updateChasers(world, STEP)
    expect(chaserCanHurt(chaser)).toBe(true)
  })

  it('speeds up by CHASER_ACCELERATION a second, to CHASER_MAX_SPEED', () => {
    const world = worldOf([bee(0, 51)])
    const chaser = spawnChaser(world)
    updateChasers(world, 1)
    expect(chaser.speed).toBeCloseTo(CHASER_SPEED + CHASER_ACCELERATION)
    for (let i = 0; i < 40; i++) updateChasers(world, 1)
    expect(chaser.speed).toBe(CHASER_MAX_SPEED)
  })

  it('tops out faster on later laps', () => {
    const world = worldOf([bee(0, 51)], { lap: 3 })
    const chaser = spawnChaser(world)
    for (let i = 0; i < 60; i++) updateChasers(world, 1)
    expect(chaser.speed).toBeCloseTo(CHASER_MAX_SPEED * (1 + 2 * LAP_SPEED_STEP))
  })

  it('turns toward the bee a little each step', () => {
    const player = bee(0, 51)
    const world = worldOf([player])
    const chaser = spawnChaser(world) // at the right corner
    updateChasers(world, STEP)
    const speed = CHASER_SPEED + CHASER_ACCELERATION * STEP
    const dx = center(player).x - RIGHT.x
    const dy = center(player).y - RIGHT.y
    const length = Math.hypot(dx, dy)
    const turn = CHASER_TURN * STEP
    expect(chaser.vx).toBeCloseTo((dx / length) * speed * turn)
    expect(chaser.vy).toBeCloseTo((dy / length) * speed * turn)
    expect(chaser.x).toBeCloseTo(RIGHT.x + chaser.vx * STEP)
    expect(chaser.y).toBeCloseTo(RIGHT.y + chaser.vy * STEP)
  })

  it('flies straight at the bee through solid blocks', () => {
    const player = bee(0, 51)
    const world = worldOf([player], { build: grid => { for (let row = 4; row <= 20; row++) for (let col = 8; col <= 24; col++) grid[row][col] = '#' } })
    const chaser = puff(world, 400, 100)
    for (let i = 0; i < 4; i++) updateChasers(world, 0.5) // a step this long turns it fully at once
    const dx = center(player).x - 400
    const dy = center(player).y - 100
    const cross = (chaser.x - 400) * dy - (chaser.y - 100) * dx
    expect(Math.abs(cross) / Math.hypot(dx, dy)).toBeLessThan(1e-6) // still on the straight line
    expect(world.terrain.isSolid(world.terrain.columnOf(chaser.x), world.terrain.rowOf(chaser.y))).toBe(true)
  })

  it('follows whichever playing bee is nearest', () => {
    const yellow = bee(0, 51)
    const blue = bee(1, 461)
    const world = worldOf([yellow, blue])
    const chaser = puff(world, 420, 300)
    for (let i = 0; i < 600; i++) updateChasers(world, STEP)
    expect(Math.hypot(chaser.x - center(blue).x, chaser.y - center(blue).y)).toBeLessThan(4)
    blue.phase = 'dying'
    for (let i = 0; i < 60; i++) updateChasers(world, STEP)
    expect(chaser.vx).toBeLessThan(0) // off toward the yellow bee
  })

  it('settles on the bee it has caught instead of jittering', () => {
    const player = bee(0, 200, 200)
    const world = worldOf([player])
    const chaser = puff(world, 200.2, 200.2)
    chaser.vx = 3
    updateChasers(world, 0.5)
    expect(chaser.vx).toBe(0)
    expect(chaser.vy).toBe(0)
  })

  it('drifts to a stop when no bee is playing', () => {
    const player = bee(0, 51)
    player.phase = 'carried'
    const world = worldOf([player])
    const chaser = puff(world, 200, 200)
    chaser.vx = 30
    updateChasers(world, STEP)
    expect(chaser.vx).toBeCloseTo(30 * (1 - CHASER_TURN * STEP))
    for (let i = 0; i < 600; i++) updateChasers(world, STEP)
    expect(Math.abs(chaser.vx)).toBeLessThan(1e-3)
  })

  it('never leaves the screen while it chases', () => {
    const world = worldOf([])
    const corner = puff(world, 20, 20)
    corner.vx = -500
    corner.vy = -500
    const other = puff(world, WORLD_WIDTH - 20, WORLD_HEIGHT - 20)
    other.vx = 500
    other.vy = 500
    updateChasers(world, STEP)
    expect([corner.x, corner.y]).toEqual([CHASER_RADIUS, CHASER_RADIUS])
    expect([other.x, other.y]).toEqual([WORLD_WIDTH - CHASER_RADIUS, WORLD_HEIGHT - CHASER_RADIUS])
  })
})

describe('dismissChasers', () => {
  it('sends every puff away: it fades and drifts up, cannot hurt, and is gone', () => {
    const player = bee(0, 51)
    const world = worldOf([player])
    const a = puff(world, 300, 200)
    const b = puff(world, 100, 100)
    const speed = a.speed
    dismissChasers(world)
    expect([a.leaving, b.leaving]).toEqual([true, true])
    expect(chaserCanHurt(a)).toBe(false)
    updateChasers(world, 0.25)
    expect(a.presence).toBeCloseTo(0.5)
    expect(a.x).toBe(300) // it no longer chases
    expect(a.y).toBeCloseTo(200 - 20 * 0.25)
    expect(a.speed).toBe(speed)
    expect(a.age).toBeCloseTo(0.25)
    expect(world.chasers).toEqual([a, b])
    updateChasers(world, 0.25)
    expect(world.chasers).toEqual([])
  })

  it('takes a puff that had not fully arrived away sooner', () => {
    const world = worldOf([bee(0, 51)])
    const chaser = spawnChaser(world)
    updateChasers(world, 0.1)
    dismissChasers(world)
    updateChasers(world, 0.1)
    expect(world.chasers).toEqual([])
    expect(chaser.presence).toBe(0)
  })

  it('does nothing when there is no smoke', () => {
    const world = worldOf([])
    dismissChasers(world)
    updateChasers(world, STEP)
    expect(world.chasers).toEqual([])
  })
})

describe('the smoke in a tall round', () => {
  it('puffs in at the top corners of the view, wherever the view is', () => {
    const world = worldOf([bee(0, 51, 1000)], { rows: MAX_ROUND_ROWS })
    world.viewTop = 700
    const chaser = spawnChaser(world)
    const corner = { x: RIGHT.x, y: 700 + CHASER_CORNER_INSET }
    expect(chaser).toMatchObject(corner)
    expect(world.events).toEqual([{ type: 'chaser', ...corner }])
  })

  it('chases its bee down the whole round, and never out of its bottom', () => {
    const player = bee(0, 200, 1200)
    const world = worldOf([player], { rows: MAX_ROUND_ROWS })
    const chaser = puff(world, 200, 100)
    for (let i = 0; i < 60 * 40; i++) updateChasers(world, STEP)
    expect(Math.hypot(chaser.x - center(player).x, chaser.y - center(player).y)).toBeLessThan(4)
    const low = puff(world, 300, MAX_ROUND_ROWS * TILE - 20)
    low.vy = 500
    updateChasers(world, STEP)
    expect(low.y).toBe(MAX_ROUND_ROWS * TILE - CHASER_RADIUS)
  })
})
