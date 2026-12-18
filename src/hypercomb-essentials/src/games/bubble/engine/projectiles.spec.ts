// games/bubble/engine/projectiles.spec.ts
//
// Things that fly straight, and the honey flood. Stingers, sparks and scales
// move by their velocity, pass ledges, end at solid blocks and when they
// leave the screen. A flood falls until it lands, flows the way it faces,
// turns at walls, pours off edges, ends in a pit, drains away, and leaves a
// trail of points behind its head. In a tall round all of it carries on
// through the whole round, not just its first screen.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition } from '../rounds/round-format.js'
import { FLOOR_ROW, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import {
  BEE_STINGER_SIZE, BEE_STINGER_SPEED, BOSS_SCALES, DIFFICULTY_EASE, FLOOD_FALL_SPEED, FLOOD_FLOW_SPEED, FLOOD_LENGTH, FLOOD_LIFE,
  FLOOD_SPACING, POLLEN_SHOTS, SCALE_SIZE, SCALE_SPEED_MAX, SCALE_SPEED_MIN, SPARK_SIZE, SPARK_SPEED, STINGER_HEIGHT,
  STINGER_SPEED, STINGER_WIDTH, SWARM_SWEEP, TILE, WEB_SIZE, WORLD_HEIGHT, WORLD_WIDTH,
} from './constants.js'
import {
  fireBeeStinger, fireEnemyStinger, firePollenBurst, fireSpark, fireStinger, fireWeb, moveSwarm, releaseScales, startFlood, startSwarm,
  swarmStrip, updateFloods, updateProjectiles,
} from './projectiles.js'
import { Random } from './random.js'
import type { FloodState, ProjectileState, World } from './types.js'
import { createWorld } from './world.js'

type Grid = string[][]

const FLOOR_TOP = FLOOR_ROW * TILE
const STEP = 1 / 60

function worldOf(build: (grid: Grid) => void = () => {}, options: { seed?: number; empty?: boolean; rows?: number } = {}): World {
  const rows = options.rows ?? ROUND_ROWS
  const grid: Grid = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: ROUND_COLUMNS }, (_, col) =>
      (!options.empty && (col === 0 || col === ROUND_COLUMNS - 1 || row === rows - 1) ? '#' : '.')))
  build(grid)
  const definition: RoundDefinition = {
    id: 'flight-1', name: 'Flight', world: 'storm', kind: 'normal', map: grid.map(line => line.join('')), gather: { col: 16, row: 5 },
  }
  return createWorld({ index: 0, definition, lap: 1, seed: options.seed ?? 1, players: [] })
}

function fill(grid: Grid, character: string, fromCol: number, toCol: number, fromRow: number, toRow = fromRow): void {
  for (let row = fromRow; row <= toRow; row++) {
    for (let col = fromCol; col <= toCol; col++) grid[row][col] = character
  }
}

const centerX = (projectile: ProjectileState): number => projectile.body.x + projectile.body.w / 2
const centerY = (projectile: ProjectileState): number => projectile.body.y + projectile.body.h / 2

/** Step until the projectile is gone; returns the steps it lived and the last place it was seen. */
function flyOut(world: World, projectile: ProjectileState, limit = 600): { steps: number; last: { x: number; y: number; w: number; h: number } } {
  let last = { ...projectile.body }
  for (let steps = 1; steps <= limit; steps++) {
    updateProjectiles(world, STEP)
    if (!world.projectiles.includes(projectile)) return { steps, last }
    last = { ...projectile.body }
  }
  return { steps: Infinity, last }
}

/** Step a flood until `done` says so or it is gone. */
function flow(world: World, flood: FloodState, steps: number, done: (flood: FloodState) => boolean = () => false): number {
  for (let i = 1; i <= steps; i++) {
    updateFloods(world, STEP)
    if (!world.floods.includes(flood) || done(flood)) return i
  }
  return steps
}

// ── stingers, sparks and scales ──────────────────────────────────────────

describe('fireStinger', () => {
  it('flies level from the hornet\'s centre the way it faces, and says so', () => {
    const world = worldOf()
    const stinger = fireStinger(world, 200, 300, 1)
    expect(stinger).toEqual({
      id: 1, kind: 'stinger',
      body: { x: 200 - STINGER_WIDTH / 2, y: 300 - STINGER_HEIGHT / 2, w: STINGER_WIDTH, h: STINGER_HEIGHT },
      vx: STINGER_SPEED, vy: 0, age: 0, owner: -1, chainId: 0, spent: false, aim: null,
    })
    expect(fireStinger(world, 200, 300, -1).vx).toBe(-STINGER_SPEED)
    expect(world.projectiles).toHaveLength(2)
    expect(world.events[0]).toEqual({ type: 'shoot', projectile: 'stinger', x: 200, y: 300 })
  })
})

describe('fireSpark', () => {
  it('flies from its centre with the velocity, owner and chain it is given', () => {
    const world = worldOf()
    const spark = fireSpark(world, 150, 120, -40, 90, 1, 6)
    expect(spark).toEqual({
      id: 1, kind: 'spark',
      body: { x: 150 - SPARK_SIZE / 2, y: 120 - SPARK_SIZE / 2, w: SPARK_SIZE, h: SPARK_SIZE },
      vx: -40, vy: 90, age: 0, owner: 1, chainId: 6, spent: false, aim: null,
    })
    expect(world.events).toEqual([{ type: 'shoot', projectile: 'spark', x: 150, y: 120 }])
  })
})

describe('fireWeb', () => {
  it('flies straight from its centre at the velocity it is given, a WEB_SIZE ball for no bee', () => {
    const world = worldOf()
    const web = fireWeb(world, 160, 100, 30, 40)
    expect(web).toEqual({
      id: 1, kind: 'web',
      body: { x: 160 - WEB_SIZE / 2, y: 100 - WEB_SIZE / 2, w: WEB_SIZE, h: WEB_SIZE },
      vx: 30, vy: 40, age: 0, owner: -1, chainId: 0, spent: false, aim: null,
    })
    for (let i = 0; i < 10; i++) updateProjectiles(world, STEP)
    expect(centerX(web)).toBeCloseTo(160 + 30 * 10 * STEP, 9)
    expect(centerY(web)).toBeCloseTo(100 + 40 * 10 * STEP, 9)
  })

  it('is spent on a solid block, and once it leaves the round', () => {
    const blocked = worldOf(grid => fill(grid, '#', 20, 20, 5, 8))
    const web = fireWeb(blocked, 200, 100, 120, 0)
    const { steps, last } = flyOut(blocked, web)
    expect(steps).toBeLessThan(Infinity)
    expect(last.x + last.w).toBeLessThanOrEqual(20 * TILE)
    const open = worldOf(() => {}, { empty: true })
    const out = fireWeb(open, 200, 100, 0, -120)
    expect(flyOut(open, out).steps).toBeLessThan(Infinity)
    expect(out.spent).toBe(true)
    expect(open.projectiles).toHaveLength(0)
  })

  it('flies a quarter faster at Extreme, as every shot at bees does, as does a boss stinger', () => {
    const world = worldOf()
    const extreme = createWorld({ index: 0, definition: world.definition, lap: 1, seed: 1, players: [], difficulty: 'extreme' })
    expect(fireWeb(extreme, 160, 100, 100, 0).vx).toBe(100 * DIFFICULTY_EASE)
    expect(fireEnemyStinger(extreme, 160, 100, 0, 100).vy).toBe(100 * DIFFICULTY_EASE)
    expect(fireWeb(world, 160, 100, 100, 0).vx).toBe(100)
  })
})

describe('firePollenBurst', () => {
  it('sends POLLEN_SHOTS shots out from the bee to every compass point at SPARK_SPEED, for it and its chain', () => {
    const world = worldOf()
    const shots = firePollenBurst(world, 200, 150, 1, 7)
    expect(shots).toHaveLength(POLLEN_SHOTS)
    expect(world.projectiles).toEqual(shots)
    shots.forEach((shot, i) => {
      const angle = (i / POLLEN_SHOTS) * Math.PI * 2
      expect([centerX(shot), centerY(shot), shot.owner, shot.chainId]).toEqual([200, 150, 1, 7])
      expect(shot.vx).toBeCloseTo(Math.cos(angle) * SPARK_SPEED, 9)
      expect(shot.vy).toBeCloseTo(Math.sin(angle) * SPARK_SPEED, 9)
      expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(SPARK_SPEED, 9)
    })
    // The take says 'pollen-burst' (items.ts); the launch says only 'shoot'.
    expect(world.events).toEqual([{ type: 'shoot', projectile: 'pollen', x: 200, y: 150 }])
    for (const shot of shots) expect(shot.kind).toBe('pollen')
  })

  it('every shot ends at a wall', () => {
    const world = worldOf()
    const shots = firePollenBurst(world, 200, 150, 0, 1)
    for (let i = 0; i < 600 && world.projectiles.length > 0; i++) updateProjectiles(world, STEP)
    expect(world.projectiles).toHaveLength(0)
    expect(shots.every(shot => shot.spent)).toBe(true)
  })
})

describe('the swarm call\'s swarm', () => {
  it('sets out from the edge of the taker\'s half and its edge crosses WORLD_WIDTH in SWARM_SWEEP, then it is spent', () => {
    for (const [takerX, direction, start] of [[100, 1, 0], [WORLD_WIDTH / 2, 1, 0], [400, -1, WORLD_WIDTH]] as const) {
      const swarm = startSwarm(1, takerX, 5)
      expect(swarm).toEqual({ owner: 1, chainId: 5, direction, start, x: start, from: start, age: 0, soaked: false, spent: false })
      moveSwarm(swarm, STEP)
      expect(swarm.x - swarm.from).toBeCloseTo(direction * WORLD_WIDTH * STEP / SWARM_SWEEP, 9)
      let steps = 1
      while (!swarm.spent && steps < 600) { moveSwarm(swarm, STEP); steps++ }
      expect(Math.abs(steps - SWARM_SWEEP / STEP)).toBeLessThanOrEqual(1)
      expect(swarm.x).toBe(WORLD_WIDTH - start)
      const x = swarm.x
      moveSwarm(swarm, STEP)
      expect([swarm.x, swarm.age]).toEqual([x, SWARM_SWEEP])
    }
  })

  it('sweeps the strip it crossed on its last move, the full height of the view', () => {
    const world = worldOf(() => {}, { rows: ROUND_ROWS * 2 })
    world.viewTop = 3 * TILE
    const swarm = startSwarm(0, 400, 1)
    moveSwarm(swarm, STEP)
    const strip = swarmStrip(world, swarm)
    expect(strip.x).toBeCloseTo(swarm.x, 9)
    expect(strip.w).toBeCloseTo(WORLD_WIDTH * STEP / SWARM_SWEEP, 9)
    expect([strip.y, strip.h]).toEqual([3 * TILE, WORLD_HEIGHT])
  })
})

describe('fireBeeStinger', () => {
  it('flies level from where it is shot, the way the bee faces, as fast as a spark, for its bee and chain', () => {
    const world = worldOf()
    const stinger = fireBeeStinger(world, 150, 120, -1, 1, 6)
    expect(stinger).toEqual({
      id: 1, kind: 'bee-stinger',
      body: { x: 150 - BEE_STINGER_SIZE / 2, y: 120 - BEE_STINGER_SIZE / 2, w: BEE_STINGER_SIZE, h: BEE_STINGER_SIZE },
      vx: -BEE_STINGER_SPEED, vy: 0, age: 0, owner: 1, chainId: 6, spent: false, aim: null,
    })
    expect(fireBeeStinger(world, 150, 120, 1, -1, 2).vx).toBe(BEE_STINGER_SPEED)
    expect(world.events[0]).toEqual({ type: 'shoot', projectile: 'bee-stinger', x: 150, y: 120 })
    // It replaced the spark bubble's spark: the same speed and the same sweep.
    expect(BEE_STINGER_SPEED).toBe(SPARK_SPEED)
    expect(BEE_STINGER_SIZE).toBe(SPARK_SIZE)
  })
})

describe('releaseScales', () => {
  it('fans BOSS_SCALES scales across the lower half, each at its own speed, from the boss\'s centre', () => {
    const world = worldOf(undefined, { seed: 41 })
    const scales = releaseScales(world, 256, 120)
    expect(scales).toHaveLength(BOSS_SCALES)
    expect(world.projectiles).toEqual(scales)
    const random = new Random(41)
    scales.forEach((scale, i) => {
      const angle = (20 + 140 * (i / (BOSS_SCALES - 1))) * (Math.PI / 180) + random.range(-0.12, 0.12)
      const speed = random.range(SCALE_SPEED_MIN, SCALE_SPEED_MAX)
      expect(scale.vx).toBeCloseTo(Math.cos(angle) * speed)
      expect(scale.vy).toBeCloseTo(Math.sin(angle) * speed)
      expect(scale).toMatchObject({ kind: 'scale', owner: -1, chainId: 0, spent: false })
      expect(scale.body).toEqual({ x: 256 - SCALE_SIZE / 2, y: 120 - SCALE_SIZE / 2, w: SCALE_SIZE, h: SCALE_SIZE })
    })
    expect(world.events).toEqual([{ type: 'shoot', projectile: 'scale', x: 256, y: 120 }])
  })

  it('always throws every scale downward, fanned in order from right to left, within its speeds', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const scales = releaseScales(worldOf(undefined, { seed }), 256, 120)
      for (let i = 0; i < scales.length; i++) {
        const speed = Math.hypot(scales[i].vx, scales[i].vy)
        expect(scales[i].vy, `seed ${seed}`).toBeGreaterThan(0)
        expect(speed).toBeGreaterThanOrEqual(SCALE_SPEED_MIN - 1e-9)
        expect(speed).toBeLessThan(SCALE_SPEED_MAX)
        // Speeds differ, so it is the angles that run in order across the fan.
        if (i > 0) expect(Math.atan2(scales[i].vy, scales[i].vx), `seed ${seed}`).toBeGreaterThan(Math.atan2(scales[i - 1].vy, scales[i - 1].vx))
      }
    }
  })
})

describe('updateProjectiles', () => {
  it('moves each by its velocity and ages it', () => {
    const world = worldOf()
    const spark = fireSpark(world, 200, 200, 100, -50, 0, 1)
    updateProjectiles(world, 0.1)
    expect(centerX(spark)).toBeCloseTo(210)
    expect(centerY(spark)).toBeCloseTo(195)
    expect(spark.age).toBeCloseTo(0.1)
  })

  it('ends a stinger at the first solid block, never more than a step inside it', () => {
    const world = worldOf(grid => fill(grid, '#', 20, 20, 17, 19)) // x 320-336, y 272-320
    const stinger = fireStinger(world, 200, 300, 1)
    const { steps, last } = flyOut(world, stinger)
    expect(steps).toBeLessThan(Infinity)
    expect(last.x + last.w).toBeLessThanOrEqual(20 * TILE)
    expect(last.x + last.w).toBeGreaterThan(20 * TILE - STINGER_SPEED * STEP)
  })

  it('ends a bee\'s stinger at the first solid block and says where its point struck, either way it flies', () => {
    for (const facing of [1, -1] as const) {
      // A pillar on each side: x 320-336 and 64-80, y 272-320.
      const world = worldOf(grid => { fill(grid, '#', 20, 20, 17, 19); fill(grid, '#', 4, 4, 17, 19) })
      const stinger = fireBeeStinger(world, 200, 300, facing, 1, 3)
      world.events.length = 0
      const { steps } = flyOut(world, stinger)
      expect(steps).toBeLessThan(Infinity)
      const point = facing === 1 ? stinger.body.x + stinger.body.w : stinger.body.x
      expect(world.events).toEqual([{ type: 'stinger-hit', player: 1, target: 'block', x: point, y: 300 }])
      // The point is in the block's face, never more than a step's flight inside it.
      const face = facing === 1 ? 20 * TILE : 5 * TILE
      expect(Math.abs(point - face)).toBeLessThanOrEqual(BEE_STINGER_SPEED * STEP)
    }
  })

  it('strikes the side of the screen where the map has no wall (outside the walls is solid); a hornet\'s stinger and a spark end at a block unsaid', () => {
    const open = worldOf(undefined, { empty: true })
    flyOut(open, fireBeeStinger(open, 480, 200, 1, 0, 1))
    const [edge, ...more] = open.events.filter(event => event.type === 'stinger-hit')
    expect(more).toEqual([])
    expect(edge).toMatchObject({ type: 'stinger-hit', player: 0, target: 'block', y: 200 })
    expect(Math.abs((edge as { x: number }).x - WORLD_WIDTH)).toBeLessThanOrEqual(BEE_STINGER_SPEED * STEP)
    const walled = worldOf(grid => fill(grid, '#', 20, 20, 17, 19))
    flyOut(walled, fireStinger(walled, 200, 300, 1))
    flyOut(walled, fireSpark(walled, 200, 300, SPARK_SPEED, 0, 0, 1))
    expect(walled.events.filter(event => event.type === 'stinger-hit')).toEqual([])
  })

  it('flies straight through ledges', () => {
    const world = worldOf(grid => { fill(grid, '=', 20, 20, 17, 19); fill(grid, '=', 5, 12, 10) })
    const stinger = fireStinger(world, 200, 300, 1)
    const spark = fireSpark(world, 100, 100, 0, 280, 0, 1)
    for (let i = 0; i < 60; i++) updateProjectiles(world, STEP)
    expect(world.projectiles).toEqual([stinger, spark])
    expect(stinger.body.x).toBeGreaterThan(21 * TILE)
    expect(spark.body.y).toBeGreaterThan(11 * TILE)
  })

  it('ends a spark at the floor', () => {
    const world = worldOf()
    const spark = fireSpark(world, 100, 300, 0, 280, 0, 1)
    const { steps, last } = flyOut(world, spark)
    expect(steps).toBeLessThan(Infinity)
    expect(last.y + last.h).toBeLessThanOrEqual(FLOOR_TOP)
  })

  it('ends one that leaves the top of the screen only once it is wholly gone', () => {
    const world = worldOf()
    const spark = fireSpark(world, 100, 10, 0, -280, 0, 1)
    updateProjectiles(world, 0.02)
    expect(world.projectiles).toEqual([spark]) // still partly on the screen
    updateProjectiles(world, 0.08)
    expect(world.projectiles).toEqual([])
  })

  it('lets one fall out through a pit and ends it below the screen', () => {
    const world = worldOf(grid => fill(grid, '.', 8, 9, FLOOR_ROW))
    const spark = fireSpark(world, 144, 380, 0, 140, -1, 0)
    const { steps, last } = flyOut(world, spark)
    expect(steps).toBeLessThan(Infinity)
    expect(last.y).toBeGreaterThan(FLOOR_TOP)
    expect(last.y).toBeLessThanOrEqual(WORLD_HEIGHT)
  })

  it('ends one at the side of the screen even where the map has no wall', () => {
    const world = worldOf(undefined, { empty: true })
    const right = fireStinger(world, 480, 200, 1)
    const left = fireStinger(world, 30, 200, -1)
    const outRight = flyOut(world, right)
    expect(outRight.last.x + outRight.last.w).toBeLessThanOrEqual(WORLD_WIDTH)
    expect(world.projectiles).not.toContain(left)
  })

  it('drops one something else spent without moving it, and keeps the rest flying', () => {
    const world = worldOf()
    const spent = fireStinger(world, 200, 300, 1)
    const flying = fireStinger(world, 200, 200, 1)
    spent.spent = true
    updateProjectiles(world, 0.1)
    expect(world.projectiles).toEqual([flying])
    expect(spent.body.x).toBe(200 - STINGER_WIDTH / 2)
    expect(spent.age).toBe(0)
  })
})

// ── the honey flood ──────────────────────────────────────────────────────

describe('startFlood', () => {
  it('starts falling where it was released, facing its way, with a trail of one point', () => {
    const world = worldOf()
    const flood = startFlood(world, 200, 100, -1, 0, 3)
    expect(flood).toEqual({
      id: 1, owner: 0, chainId: 3, direction: -1, head: { x: 200, y: 100 }, falling: true,
      trail: [{ x: 200, y: 100 }], age: 0, life: FLOOD_LIFE, spent: false,
    })
    expect(flood.trail[0]).not.toBe(flood.head)
    expect(world.floods).toEqual([flood])
    expect(world.events).toEqual([{ type: 'special', special: 'honey', player: 0, x: 200, y: 100 }])
  })

  it('keeps its head off the side walls', () => {
    const world = worldOf()
    expect(startFlood(world, 0, 100, 1, 0, 1).head.x).toBe(TILE + 1)
    expect(startFlood(world, WORLD_WIDTH + 40, 100, 1, 0, 1).head.x).toBe(WORLD_WIDTH - TILE - 1)
  })
})

describe('updateFloods', () => {
  it('falls at FLOOD_FALL_SPEED and lands on the floor', () => {
    const world = worldOf()
    const flood = startFlood(world, 200, 100, 1, 0, 1)
    updateFloods(world, 0.1)
    expect(flood.head).toEqual({ x: 200, y: 100 + FLOOD_FALL_SPEED * 0.1 })
    expect(flood.falling).toBe(true)
    flow(world, flood, 200, f => !f.falling)
    expect(flood.falling).toBe(false)
    expect(flood.head.y).toBe(FLOOR_TOP)
  })

  it('lands on a ledge or a solid block, however long the step', () => {
    for (const block of ['=', '#']) {
      const world = worldOf(grid => fill(grid, block, 10, 14, 15)) // x 160-240, top 240
      const flood = startFlood(world, 200, 100, 1, 0, 1)
      updateFloods(world, 1) // a 200-unit fall in one step
      expect(flood.falling, block).toBe(false)
      expect(flood.head.y, block).toBe(15 * TILE)
    }
  })

  it('lands on a block whose top it was released exactly on', () => {
    const world = worldOf(grid => fill(grid, '=', 10, 14, 15))
    const flood = startFlood(world, 200, 15 * TILE, 1, 0, 1)
    updateFloods(world, STEP)
    expect(flood.falling).toBe(false)
    expect(flood.head.y).toBe(15 * TILE)
  })

  it('flows along the ground the way it faces', () => {
    const world = worldOf()
    const right = startFlood(world, 200, FLOOR_TOP, 1, 0, 1)
    const left = startFlood(world, 300, FLOOR_TOP, -1, 0, 1)
    updateFloods(world, STEP) // lands where it was released
    updateFloods(world, 0.1)
    expect(right.head).toEqual({ x: 200 + FLOOD_FLOW_SPEED * 0.1, y: FLOOR_TOP })
    expect(left.head).toEqual({ x: 300 - FLOOD_FLOW_SPEED * 0.1, y: FLOOR_TOP })
  })

  it('turns at the walls and never flows into them', () => {
    const world = worldOf()
    const flood = startFlood(world, 400, FLOOR_TOP, 1, 0, 1)
    let low = Infinity
    let high = -Infinity
    const turns: number[] = []
    for (let i = 0; i < 6.5 / STEP; i++) {
      const before = flood.direction
      updateFloods(world, STEP)
      low = Math.min(low, flood.head.x)
      high = Math.max(high, flood.head.x)
      if (flood.direction !== before) turns.push(flood.direction)
    }
    expect(turns).toEqual([-1, 1])
    expect(high).toBeLessThan(WORLD_WIDTH - TILE - 2 + 1e-9)
    expect(high).toBeGreaterThanOrEqual(WORLD_WIDTH - TILE - 2 - FLOOD_FLOW_SPEED * STEP)
    expect(low).toBeGreaterThan(TILE + 2 - 1e-9)
    expect(flood.head.y).toBe(FLOOR_TOP)
  })

  it('turns at a solid pillar but flows on through a ledge', () => {
    const pillar = worldOf(grid => fill(grid, '#', 20, 20, 23, 24))
    const stopped = startFlood(pillar, 280, FLOOR_TOP, 1, 0, 1)
    flow(pillar, stopped, 60)
    expect(stopped.direction).toBe(-1)
    const ledge = worldOf(grid => fill(grid, '=', 20, 20, 23, 24))
    const through = startFlood(ledge, 280, FLOOR_TOP, 1, 0, 1)
    flow(ledge, through, 60)
    expect(through.direction).toBe(1)
    expect(through.head.x).toBeGreaterThan(21 * TILE)
  })

  it('pours off the end of a ledge, lands below and keeps its way', () => {
    const world = worldOf(grid => fill(grid, '=', 5, 10, 20)) // x 80-176, top 320
    const flood = startFlood(world, 120, 250, 1, 0, 1)
    flow(world, flood, 120, f => !f.falling)
    expect(flood.head.y).toBe(20 * TILE)
    let poured = false
    flow(world, flood, 300, f => (poured ||= f.falling) && !f.falling)
    expect(poured).toBe(true)
    expect(flood.head.y).toBe(FLOOR_TOP)
    expect(flood.head.x).toBeGreaterThanOrEqual(11 * TILE) // it pours the moment its head clears the ledge
    expect(flood.direction).toBe(1)
  })

  it('pours off the left end too', () => {
    const world = worldOf(grid => fill(grid, '=', 5, 10, 20))
    const flood = startFlood(world, 120, 320, -1, 0, 1)
    let poured = false
    flow(world, flood, 300, f => (poured ||= f.falling) && !f.falling)
    expect(poured).toBe(true)
    expect(flood.head.y).toBe(FLOOR_TOP)
    expect(flood.head.x).toBeLessThan(5 * TILE)
    expect(flood.direction).toBe(-1)
  })

  it('ends when it pours into a pit', () => {
    const world = worldOf(grid => fill(grid, '.', 8, 9, FLOOR_ROW)) // x 128-160
    const flood = startFlood(world, 100, FLOOR_TOP, 1, 0, 1)
    const steps = flow(world, flood, 300)
    expect(world.floods).toEqual([])
    expect(steps * STEP).toBeLessThan(1) // 28 units to the pit, then 16 down: well under a second
    expect(flood.spent).toBe(true)
  })

  it('ends at once when released below the screen', () => {
    const world = worldOf(grid => fill(grid, '.', 8, 9, FLOOR_ROW))
    startFlood(world, 144, WORLD_HEIGHT + 4, 1, 0, 1)
    updateFloods(world, STEP)
    expect(world.floods).toEqual([])
  })

  it('drains away after FLOOD_LIFE', () => {
    const world = worldOf()
    const flood = startFlood(world, 200, 300, 1, 0, 1)
    for (let i = 0; i < 13; i++) updateFloods(world, 0.5)
    expect(world.floods).toEqual([flood])
    expect(flood.age).toBe(6.5)
    updateFloods(world, 0.5)
    expect(world.floods).toEqual([])
  })

  it('leaves a trail point every FLOOD_SPACING units, newest first, at most FLOOD_LENGTH of them', () => {
    const world = worldOf()
    const flood = startFlood(world, 150, 300, 1, 0, 1)
    flow(world, flood, 150)
    expect(flood.trail).toHaveLength(FLOOD_LENGTH)
    const first = flood.trail[0]
    expect(Math.hypot(flood.head.x - first.x, flood.head.y - first.y)).toBeLessThan(FLOOD_SPACING)
    for (let i = 1; i < flood.trail.length; i++) {
      const gap = Math.hypot(flood.trail[i - 1].x - flood.trail[i].x, flood.trail[i - 1].y - flood.trail[i].y)
      expect(gap).toBeGreaterThanOrEqual(FLOOD_SPACING - 1e-9)
      expect(gap).toBeLessThan(FLOOD_SPACING + FLOOD_FALL_SPEED * STEP)
      expect(flood.trail[i].x).toBeLessThanOrEqual(flood.trail[i - 1].x) // older points lie behind
    }
  })

  it('moves each flood on its own and drops only the spent', () => {
    const world = worldOf()
    const a = startFlood(world, 100, FLOOR_TOP, 1, 0, 1)
    const b = startFlood(world, 300, FLOOR_TOP, -1, 1, 2)
    b.spent = true
    updateFloods(world, 0.1)
    expect(world.floods).toEqual([a])
    expect(b.head.x).toBe(300)
  })
})

// ── a tall round ─────────────────────────────────────────────────────────

describe('in a tall round', () => {
  /** Three screens: a wave 1 tall round (MAX_ROUND_ROWS now allows four). */
  const TALL_ROWS = ROUND_ROWS * 3
  const TALL_HEIGHT = TALL_ROWS * TILE

  it('a stinger flies on below the first screen until it meets a block', () => {
    const world = worldOf(undefined, { rows: TALL_ROWS })
    const stinger = fireStinger(world, 100, 1000, 1)
    const { steps, last } = flyOut(world, stinger)
    expect(steps * STEP).toBeGreaterThan(2)
    expect(last.x + last.w).toBeGreaterThan(WORLD_WIDTH - 2 * TILE)
    expect(last.y).toBe(1000 - STINGER_HEIGHT / 2)
  })

  it('a spark falls through the whole round and ends only once it has left its bottom', () => {
    const world = worldOf(undefined, { empty: true, rows: TALL_ROWS })
    const spark = fireSpark(world, 256, 500, 0, 280, 0, 1)
    const { steps, last } = flyOut(world, spark)
    expect(steps).toBeLessThan(Infinity)
    expect(last.y).toBeGreaterThan(TALL_HEIGHT - SPARK_SIZE)
    expect(last.y).toBeLessThanOrEqual(TALL_HEIGHT)
  })

  it('a flood falls through every row and lands far below the first screen', () => {
    const world = worldOf(grid => fill(grid, '=', 10, 20, 60), { rows: TALL_ROWS })
    const flood = startFlood(world, 15 * TILE + 8, 20, 1, 0, 1)
    flow(world, flood, 600, f => !f.falling)
    expect(world.floods).toEqual([flood])
    expect(flood.falling).toBe(false)
    expect(flood.head.y).toBe(60 * TILE)
  })

  it('a flood with nothing under it pours out of the bottom of the round, not of the view', () => {
    const world = worldOf(undefined, { empty: true, rows: TALL_ROWS })
    const flood = startFlood(world, 256, 20, 1, 0, 1)
    let deepest = 0
    flow(world, flood, 600, f => { deepest = Math.max(deepest, f.head.y); return false })
    expect(world.floods).toEqual([])
    expect(deepest).toBeGreaterThan(TALL_HEIGHT - FLOOD_FALL_SPEED * STEP)
  })
})
