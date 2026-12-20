// games/bubble/engine/currents.spec.ts
//
// Where a floating bubble is carried: a stream's way inside its rectangle;
// home to the gathering point near the top, settling as it arrives; along a
// block's underside to the nearest opening a bubble fits through; otherwise
// straight up. A tall round gathers its bubbles band by band.

import { describe, expect, it } from 'vitest'
import type { GridPoint, RoundDefinition } from '../rounds/round-format.js'
import { FLOOR_ROW, GATHER_BAND_TOP_ROW, MAX_ROUND_ROWS, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import { arenaRound, arenaWorld } from './arena.test.js'
import { blowBubble, updateBubbles } from './bubbles.js'
import {
  BUBBLE_LIFE, BUBBLE_RADIUS, FLOAT_RISE_SPEED, FLOAT_SLIDE_SPEED, GATHER_SPEED, MAX_FLOATING_BUBBLES, SLIDE_SCAN_TILES, STEP,
  STREAM_SPEED, TILE, WORLD_HEIGHT,
} from './constants.js'
import { bubbleCurrent, gatherPoint } from './currents.js'
import type { World } from './types.js'
import { createWorld } from './world.js'

/** A plain garden with a gathering point at (16, 3), changed by `build`. */
function worldWith(build: (grid: string[][]) => void = () => {}, extra: Partial<RoundDefinition> = {}): World {
  const grid: string[][] = Array.from({ length: ROUND_ROWS }, (_, row) =>
    Array.from({ length: ROUND_COLUMNS }, (_, col) => (col === 0 || col === ROUND_COLUMNS - 1 || row === FLOOR_ROW ? '#' : '.')))
  grid[FLOOR_ROW - 1][3] = '1'
  build(grid)
  const definition: RoundDefinition = {
    id: 'currents-1', name: 'Currents', world: 'pond', kind: 'normal',
    map: grid.map(line => line.join('')), gather: { col: 16, row: 3 }, ...extra,
  }
  return createWorld({ index: 0, definition, lap: 1, seed: 1, players: [] })
}

function run(grid: string[][], from: number, to: number, row: number, character: string): void {
  for (let col = from; col <= to; col++) grid[row][col] = character
}

const RISE = { vx: 0, vy: -FLOAT_RISE_SPEED }
/** A bubble whose top is one unit under a block in row 12 (underside y 208). */
const UNDER_ROW_12 = 13 * TILE + BUBBLE_RADIUS + 1

describe('gatherPoint', () => {
  it('is the centre of the gathering cell', () => {
    expect(gatherPoint(worldWith())).toEqual({ x: 16.5 * TILE, y: 3.5 * TILE })
  })
})

describe('bubbleCurrent: the plain rise', () => {
  it('rises straight up in open air', () => {
    expect(bubbleCurrent(worldWith(), 200, 300)).toEqual(RISE)
  })

  it('rises along a side wall it only touches', () => {
    expect(bubbleCurrent(worldWith(), TILE + BUBBLE_RADIUS, 300)).toEqual(RISE)
  })

  it('rises freely just below the gathering band', () => {
    const home = gatherPoint(worldWith())
    expect(bubbleCurrent(worldWith(), 100, home.y + TILE + 0.1)).toEqual(RISE)
  })
})

describe('bubbleCurrent: streams', () => {
  const stream = { col: 5, row: 10, width: 5, height: 5 } // x 80-160, y 160-240

  it('carries a bubble the stream\'s way anywhere inside its rectangle', () => {
    expect(bubbleCurrent(worldWith(undefined, { streams: [{ ...stream, direction: 'right' }] }), 100, 200)).toEqual({ vx: STREAM_SPEED, vy: 0 })
    expect(bubbleCurrent(worldWith(undefined, { streams: [{ ...stream, direction: 'left' }] }), 100, 200)).toEqual({ vx: -STREAM_SPEED, vy: 0 })
    expect(bubbleCurrent(worldWith(undefined, { streams: [{ ...stream, direction: 'up' }] }), 100, 200)).toEqual({ vx: 0, vy: -STREAM_SPEED })
    expect(bubbleCurrent(worldWith(undefined, { streams: [{ ...stream, direction: 'down' }] }), 100, 200)).toEqual({ vx: 0, vy: STREAM_SPEED })
  })

  it('includes the rectangle\'s top and left edges and leaves out its bottom and right', () => {
    const world = worldWith(undefined, { streams: [{ ...stream, direction: 'down' }] })
    const down = { vx: 0, vy: STREAM_SPEED }
    expect(bubbleCurrent(world, 80, 160)).toEqual(down)
    expect(bubbleCurrent(world, 159.9, 239.9)).toEqual(down)
    expect(bubbleCurrent(world, 160, 200)).toEqual(RISE)
    expect(bubbleCurrent(world, 100, 240)).toEqual(RISE)
    expect(bubbleCurrent(world, 79.9, 200)).toEqual(RISE)
  })

  it('wins over the gathering point and over a block above', () => {
    const atGather = worldWith(undefined, { streams: [{ col: 14, row: 2, width: 5, height: 3, direction: 'left' }] })
    expect(bubbleCurrent(atGather, gatherPoint(atGather).x + 20, gatherPoint(atGather).y)).toEqual({ vx: -STREAM_SPEED, vy: 0 })
    const underLedge = worldWith(grid => run(grid, 6, 20, 12, '='), { streams: [{ col: 6, row: 13, width: 4, height: 2, direction: 'down' }] })
    expect(bubbleCurrent(underLedge, 120, UNDER_ROW_12)).toEqual({ vx: 0, vy: STREAM_SPEED })
  })

  it('follows the first stream listed where two overlap', () => {
    const world = worldWith(undefined, {
      streams: [{ ...stream, direction: 'up' }, { ...stream, direction: 'left' }],
    })
    expect(bubbleCurrent(world, 100, 200)).toEqual({ vx: 0, vy: -STREAM_SPEED })
  })
})

describe('bubbleCurrent: gathering near the top', () => {
  const world = worldWith()
  const home = gatherPoint(world)

  it('homes in at the gathering speed from afar', () => {
    const current = bubbleCurrent(world, home.x + 100, home.y + 4)
    expect(Math.hypot(current.vx, current.vy)).toBeCloseTo(GATHER_SPEED)
    expect(current.vx).toBeLessThan(0)
    expect(current.vy).toBeLessThan(0)
  })

  it('slows as it arrives, so the cluster settles', () => {
    const current = bubbleCurrent(world, home.x + 8, home.y)
    expect(current.vx).toBeCloseTo(-GATHER_SPEED * 8 / (TILE * 2))
    expect(current.vy).toBeCloseTo(0)
  })

  it('stops within a unit of the point', () => {
    expect(bubbleCurrent(world, home.x + 0.5, home.y + 0.5)).toEqual({ vx: 0, vy: 0 })
  })

  it('draws a bubble above the point back down to it', () => {
    expect(bubbleCurrent(world, home.x, home.y - 30).vy).toBeGreaterThan(0)
  })

  it('takes over even under a block, inside the band', () => {
    // Gathering at (16, 5); a ledge in row 4 over columns 10-14; the bubble's
    // top one unit under it. Sliding would go left to the opening at 8-9; homing goes right.
    const blocked = worldWith(grid => run(grid, 10, 14, 4, '='), { gather: { col: 16, row: 5 } })
    const y = 5 * TILE + BUBBLE_RADIUS + 1
    expect(y).toBeLessThanOrEqual(gatherPoint(blocked).y + TILE)
    expect(bubbleCurrent(blocked, 12 * TILE, y).vx).toBeGreaterThan(0)
  })
})

describe('bubbleCurrent: sliding under a block', () => {
  // A block row at 12 from column 6 to 20 (x 96-336): openings at 4-5 and 21-22.
  for (const block of ['=', '#']) {
    const kind = block === '=' ? 'a ledge' : 'a solid block'

    it(`slides along ${kind} toward the nearer opening`, () => {
      const world = worldWith(grid => run(grid, 6, 20, 12, block))
      expect(bubbleCurrent(world, 150, UNDER_ROW_12)).toEqual({ vx: -FLOAT_SLIDE_SPEED, vy: 0 })
      expect(bubbleCurrent(world, 300, UNDER_ROW_12)).toEqual({ vx: FLOAT_SLIDE_SPEED, vy: 0 })
    })
  }

  it('passes up a one-tile hole for an opening a bubble fits through', () => {
    const world = worldWith(grid => {
      run(grid, 6, 20, 12, '=')
      grid[12][12] = '.'
    })
    // Centred under the hole, risen until its curve meets the hole's corners:
    // the hole is too narrow, so it slides on to the nearer two-tile opening.
    expect(bubbleCurrent(world, 12.5 * TILE, 218)).toEqual({ vx: -FLOAT_SLIDE_SPEED, vy: 0 })
  })

  it('slides to a two-tile opening and rises through it once centred', () => {
    const world = worldWith(grid => {
      run(grid, 6, 20, 12, '=')
      grid[12][12] = '.'
      grid[12][13] = '.'
    })
    expect(bubbleCurrent(world, 180, UNDER_ROW_12)).toEqual({ vx: FLOAT_SLIDE_SPEED, vy: 0 })
    expect(bubbleCurrent(world, 13 * TILE, UNDER_ROW_12)).toEqual(RISE)
  })

  it('breaks a tie toward the gathering point', () => {
    // A ledge over columns 10-13; a bubble under its middle is 48 units from each opening.
    const toRight = worldWith(grid => run(grid, 10, 13, 12, '='))
    expect(bubbleCurrent(toRight, 12 * TILE, UNDER_ROW_12)).toEqual({ vx: FLOAT_SLIDE_SPEED, vy: 0 })
    const toLeft = worldWith(grid => run(grid, 10, 13, 12, '='), { gather: { col: 3, row: 3 } })
    expect(bubbleCurrent(toLeft, 12 * TILE, UNDER_ROW_12)).toEqual({ vx: -FLOAT_SLIDE_SPEED, vy: 0 })
  })

  it('heads for the gathering point\'s side when there is no opening in reach', () => {
    const closed = worldWith(grid => run(grid, 1, 30, 12, '='))
    const home = gatherPoint(closed)
    expect(bubbleCurrent(closed, 100, UNDER_ROW_12)).toEqual({ vx: FLOAT_SLIDE_SPEED, vy: 0 })
    expect(bubbleCurrent(closed, 400, UNDER_ROW_12)).toEqual({ vx: -FLOAT_SLIDE_SPEED, vy: 0 })
    expect(bubbleCurrent(closed, home.x + 0.5, UNDER_ROW_12)).toEqual(RISE) // under the point: rise, the block holds it
  })

  it('looks no farther than SLIDE_SCAN_TILES for an opening', () => {
    // The only opening, columns 28-29, is more than the scan away from column 9.
    const far = worldWith(grid => {
      run(grid, 1, 30, 12, '=')
      grid[12][28] = '.'
      grid[12][29] = '.'
    }, { gather: { col: 2, row: 3 } })
    expect(28 - 9).toBeGreaterThan(SLIDE_SCAN_TILES)
    expect(bubbleCurrent(far, 9.5 * TILE, UNDER_ROW_12)).toEqual({ vx: -FLOAT_SLIDE_SPEED, vy: 0 }) // toward the point instead
  })

  it('only slides when the block is within a couple of units of the bubble\'s top', () => {
    const world = worldWith(grid => run(grid, 6, 20, 12, '='))
    expect(bubbleCurrent(world, 150, 13 * TILE + BUBBLE_RADIUS + 2.5)).toEqual(RISE)
  })
})

describe('a tall round, gathered band by band', () => {
  /** One point a band (26 rows each), top band first. */
  const GATHERS: readonly GridPoint[] = [{ col: 16, row: 3 }, { col: 8, row: 31 }, { col: 24, row: 57 }]
  const centreOf = (point: GridPoint) => ({ x: (point.col + 0.5) * TILE, y: (point.row + 0.5) * TILE })

  /** Three bands, one a point: a wave 1 tall round (MAX_ROUND_ROWS now allows four). */
  function tall(extra: Partial<RoundDefinition> = {}): World {
    const definition = arenaRound({}, { gather: GATHERS[0], gathers: GATHERS, ...extra }, ROUND_ROWS * 3)
    return createWorld({ index: 0, definition, lap: 1, seed: 1, players: [] })
  }

  it('sends a bubble to the point of the band it is in', () => {
    const world = tall()
    expect(gatherPoint(world)).toEqual(centreOf(GATHERS[0]))
    expect(gatherPoint(world, 0)).toEqual(centreOf(GATHERS[0]))
    expect(gatherPoint(world, WORLD_HEIGHT - 0.01)).toEqual(centreOf(GATHERS[0]))
    expect(gatherPoint(world, WORLD_HEIGHT)).toEqual(centreOf(GATHERS[1]))
    expect(gatherPoint(world, WORLD_HEIGHT * 2 - 0.01)).toEqual(centreOf(GATHERS[1]))
    expect(gatherPoint(world, WORLD_HEIGHT * 2)).toEqual(centreOf(GATHERS[2]))
    expect(gatherPoint(world, world.terrain.height)).toEqual(centreOf(GATHERS[2]))
    // Above the lid (a bubble a pit sent round): the top band's.
    expect(gatherPoint(world, -TILE)).toEqual(centreOf(GATHERS[0]))
  })

  it('homes a bubble in on the point of its own band: up from below it, down from above it', () => {
    const world = tall()
    const bottom = centreOf(GATHERS[2])
    const toward = bubbleCurrent(world, bottom.x - 100, bottom.y + 4)
    expect(Math.hypot(toward.vx, toward.vy)).toBeCloseTo(GATHER_SPEED)
    expect(toward.vx).toBeGreaterThan(0)
    expect(toward.vy).toBeLessThan(0)
    expect(bubbleCurrent(world, bottom.x, bottom.y + TILE + 0.1)).toEqual(RISE)
    // At the top of the middle band, above its point: drawn down to it, not up to the top band's.
    expect(bubbleCurrent(world, 200, WORLD_HEIGHT + 4).vy).toBeGreaterThan(0)
    expect(bubbleCurrent(world, centreOf(GATHERS[1]).x + 0.5, centreOf(GATHERS[1]).y + 0.5)).toEqual({ vx: 0, vy: 0 })
  })

  it('brings a bubble up from the floor to the point of the bottom band well within BUBBLE_LIFE', () => {
    const world = tall()
    const home = centreOf(GATHERS[2])
    let x = home.x - TILE
    let y = world.terrain.height - TILE * 2
    let time = 0
    while (Math.hypot(home.x - x, home.y - y) > TILE && time < BUBBLE_LIFE * 2) {
      const current = bubbleCurrent(world, x, y)
      x += current.vx * STEP
      y += current.vy * STEP
      time += STEP
    }
    expect(Math.hypot(home.x - x, home.y - y)).toBeLessThanOrEqual(TILE)
    expect(time).toBeLessThan(BUBBLE_LIFE)
    // The whole climb to the top band's point would outlast it.
    expect((world.terrain.height - TILE * 2 - centreOf(GATHERS[0]).y) / FLOAT_RISE_SPEED).toBeGreaterThan(BUBBLE_LIFE)
  })

  /** How many floating bubbles get into the band above when bees blow the
   *  most a round floats (MAX_FLOATING_BUBBLES, one every few steps, from
   *  across the band, `below` rows under the point) at a middle-band point
   *  at (col, row), the thistle on or off. */
  function spilled(col: number, row: number, thistle: boolean, below: number): number {
    const gathers = [GATHERS[0], { col, row }, GATHERS[2]]
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { gather: gathers[0], gathers }, MAX_ROUND_ROWS))
    bee.powers.thistle = thistle
    const over = new Set<number>()
    let blown = 0
    for (let step = 0; step < Math.ceil(BUBBLE_LIFE / STEP) + MAX_FLOATING_BUBBLES * 3; step++) {
      if (blown < MAX_FLOATING_BUBBLES && step % 3 === 0) {
        bee.body.x = TILE * (3 + ((blown * 7) % 24))
        bee.body.y = (row + below) * TILE
        bee.facing = blown % 2 ? 1 : -1
        bee.grounded = blown % 3 === 0
        blowBubble(world, bee)
        blown++
      }
      updateBubbles(world, STEP)
      for (const bubble of world.bubbles) if (bubble.y < WORLD_HEIGHT) over.add(bubble.id)
    }
    return over.size
  }

  it(`keeps a full cluster in its band when the point sits no higher than row ${GATHER_BAND_TOP_ROW} of the band`, () => {
    // The lid caps the top band's cluster; nothing caps a lower band's but its room below the band's top.
    const row = ROUND_ROWS + GATHER_BAND_TOP_ROW
    for (const col of [1, 2, 15, 29, 30]) {
      for (const thistle of [false, true]) {
        for (const below of [3, 8]) expect(spilled(col, row, thistle, below), `column ${col}, thistle ${thistle}, ${below} rows below`).toBe(0)
      }
    }
    // Higher in its band, a full cluster spills over the top into the band above.
    expect(spilled(15, ROUND_ROWS + 1, false, 3)).toBeGreaterThan(0)
  })

  it('uses the one gathering point of the round everywhere when it names no band points', () => {
    const world = tall({ gathers: undefined })
    for (const y of [0, WORLD_HEIGHT, WORLD_HEIGHT * 2 + TILE]) expect(gatherPoint(world, y), String(y)).toEqual(centreOf(GATHERS[0]))
  })

  it('uses the lowest point given below the last one, and the point of the round for a height that is not a number', () => {
    const world = tall({ gathers: GATHERS.slice(0, 2) })
    expect(gatherPoint(world, WORLD_HEIGHT * 2 + TILE)).toEqual(centreOf(GATHERS[1]))
    expect(gatherPoint(tall(), Number.NaN)).toEqual(centreOf(GATHERS[0]))
  })

  it('leaves a one-screen round as it was', () => {
    const world = worldWith()
    for (const y of [0, WORLD_HEIGHT / 2, WORLD_HEIGHT - 1]) expect(gatherPoint(world, y)).toEqual(gatherPoint(world))
  })
})
