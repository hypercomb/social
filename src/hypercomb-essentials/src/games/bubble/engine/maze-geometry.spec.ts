// games/bubble/engine/maze-geometry.spec.ts
//
// Where things are in a hive maze: the hexes on screen, keys and taps as the
// six ways, a walker between hexes and through doors, drifting doors, and sight.

import { describe, expect, it } from 'vitest'
import type { HexDirection } from '../rounds/maze-format.js'
import { HEX_DIRECTIONS, MAZE_MAX_COLUMNS, MAZE_MAX_ROWS, hexStep, parseMaze } from '../rounds/maze-format.js'
import { arenaMaze } from './arena.test.js'
import {
  HEX_SECTOR, MAZE_DOOR_TIME, MAZE_DRIFT_PERIOD, MAZE_HEX_HEIGHT, MAZE_HEX_WIDTH, MAZE_SIGHT, MAZE_TAP_DEAD, MAZE_TOP,
  WORLD_HEIGHT, WORLD_WIDTH,
} from './constants.js'
import {
  directionToward, doorScale, driftTarget, hexCenter, inputForDirection, mazeDirectionOf, mazeLight, mazeOrigin, mazeTapInput,
  walkerCenter,
} from './maze-geometry.js'
import type { PlayerInput } from './types.js'

/** The largest maze there can be, every hex floor. */
const LARGEST = Array.from({ length: MAZE_MAX_ROWS }, (_, row) => {
  if (row === 0) return `@${'.'.repeat(MAZE_MAX_COLUMNS - 2)}$`
  return '.'.repeat(MAZE_MAX_COLUMNS)
})
const largest = parseMaze({ id: 'meadow-maze', name: 'Largest', world: 'meadow', map: LARGEST, clock: 40 })

const keys = (fields: Partial<PlayerInput>): PlayerInput => ({ left: false, right: false, jump: false, blow: false, ...fields })

describe('the hexes on screen', () => {
  it('every hex of the largest maze lies in the play area below MAZE_TOP, the map centred across it', () => {
    for (let row = 0; row < largest.rows; row++) {
      for (let col = 0; col < largest.columns; col++) {
        const center = hexCenter(largest, col, row)
        expect(center.x - MAZE_HEX_WIDTH / 2).toBeGreaterThanOrEqual(0)
        expect(center.x + MAZE_HEX_WIDTH / 2).toBeLessThanOrEqual(WORLD_WIDTH)
        expect(center.y - MAZE_HEX_HEIGHT / 2).toBeGreaterThanOrEqual(MAZE_TOP - 1e-9)
        expect(center.y + MAZE_HEX_HEIGHT / 2).toBeLessThanOrEqual(WORLD_HEIGHT + 1e-9)
      }
    }
    const origin = mazeOrigin(largest)
    const right = WORLD_WIDTH - (origin.x + (largest.columns + 0.5) * MAZE_HEX_WIDTH)
    expect(origin.x).toBeCloseTo(right)
  })

  it('each neighbour sits one hex across away, in the way it is named', () => {
    for (const from of [{ col: 6, row: 6 }, { col: 6, row: 7 }]) {
      const center = hexCenter(largest, from.col, from.row)
      for (const direction of HEX_DIRECTIONS) {
        const to = hexStep(from, direction)
        const there = hexCenter(largest, to.col, to.row)
        expect(Math.hypot(there.x - center.x, there.y - center.y), direction).toBeCloseTo(MAZE_HEX_WIDTH)
        expect(directionToward(there.x - center.x, there.y - center.y)).toBe(direction)
      }
    }
  })
})

describe('keys and taps as ways', () => {
  it('reads the keys by the table, for both facings', () => {
    const table: [Partial<PlayerInput>, HexDirection | null, HexDirection | null][] = [
      [{}, null, null],
      [{ right: true }, 'e', 'e'],
      [{ left: true }, 'w', 'w'],
      [{ left: true, right: true }, null, null],
      [{ jump: true }, 'ne', 'nw'],
      [{ jump: true, right: true }, 'ne', 'ne'],
      [{ jump: true, left: true }, 'nw', 'nw'],
      [{ jump: true, left: true, right: true }, 'ne', 'nw'],
      [{ blow: true }, 'se', 'sw'],
      [{ blow: true, right: true }, 'se', 'se'],
      [{ blow: true, left: true }, 'sw', 'sw'],
      [{ jump: true, blow: true }, 'ne', 'nw'],
      [{ jump: true, blow: true, left: true }, 'nw', 'nw'],
    ]
    for (const [pressed, facingRight, facingLeft] of table) {
      expect(mazeDirectionOf(keys(pressed), 1), JSON.stringify(pressed)).toBe(facingRight)
      expect(mazeDirectionOf(keys(pressed), -1), JSON.stringify(pressed)).toBe(facingLeft)
    }
  })

  it('inputForDirection is its inverse, whatever the facing', () => {
    for (const direction of HEX_DIRECTIONS) {
      for (const facing of [1, -1] as const) expect(mazeDirectionOf(inputForDirection(direction), facing)).toBe(direction)
    }
  })

  it('directionToward takes the six angles, and changes half way between two', () => {
    const toward = (degrees: number): HexDirection => directionToward(Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180))
    const sector = (HEX_SECTOR * 180) / Math.PI
    HEX_DIRECTIONS.forEach((direction, i) => {
      expect(toward(i * sector)).toBe(direction)
      expect(toward(i * sector + sector / 2 - 1)).toBe(direction)
      expect(toward(i * sector - sector / 2 + 1)).toBe(direction)
      expect(toward(i * sector + sector / 2 + 1)).toBe(HEX_DIRECTIONS[(i + 1) % HEX_DIRECTIONS.length])
    })
  })

  it('a tap beside the bee steps there, a far one steps toward it, one on its hex or with no maze is nothing', () => {
    const { world, maze } = arenaMaze(['.....', '.....', '..@..', '.....', '$....'])
    const start = maze.parsed.start
    for (const direction of HEX_DIRECTIONS) {
      const to = hexStep(start, direction)
      const there = hexCenter(maze.parsed, to.col, to.row)
      expect(mazeTapInput(world, 0, there.x, there.y), direction).toEqual(inputForDirection(direction))
    }
    const center = hexCenter(maze.parsed, start.col, start.row)
    expect(mazeTapInput(world, 0, center.x + MAZE_HEX_WIDTH * 5, center.y + 1)).toEqual(inputForDirection('e'))
    expect(mazeTapInput(world, 0, center.x - MAZE_HEX_WIDTH * 3, center.y - MAZE_HEX_WIDTH * 4)).toEqual(inputForDirection(directionToward(-3, -4)))
    expect(mazeTapInput(world, 0, center.x + MAZE_TAP_DEAD - 1, center.y)).toBeNull()
    expect(mazeTapInput(world, 0, center.x + MAZE_TAP_DEAD + 1, center.y)).toEqual(inputForDirection('e'))
    expect(mazeTapInput(world, 1, center.x + MAZE_HEX_WIDTH, center.y), 'no blue bee').toBeNull()
    world.maze = null
    expect(mazeTapInput(world, 0, center.x + MAZE_HEX_WIDTH, center.y)).toBeNull()
  })

  it('a tap reads from the hex the bee counts as on: past half a step, the one it is going to', () => {
    const { world, maze } = arenaMaze(['.....', '.....', '..@..', '.....', '$....'])
    const walker = maze.walkers[0]
    walker.toCol = walker.col + 1
    walker.progress = 0.6
    const next = hexCenter(maze.parsed, walker.toCol, walker.toRow)
    expect(mazeTapInput(world, 0, next.x, next.y)).toBeNull()
  })
})

describe('a walker between hexes', () => {
  it('is drawn along its step by its progress', () => {
    const { maze } = arenaMaze(['@....', '....$'])
    const walker = { ...maze.walkers[0], toCol: 1, toRow: 1 }
    const from = hexCenter(maze.parsed, 0, 0)
    const to = hexCenter(maze.parsed, 1, 1)
    for (const progress of [0, 0.25, 0.5, 1]) {
      const at = walkerCenter(maze.parsed, { ...walker, progress })
      expect(at.x).toBeCloseTo(from.x + (to.x - from.x) * progress)
      expect(at.y).toBeCloseTo(from.y + (to.y - from.y) * progress)
    }
  })

  it('shrinks through a door to nothing half way, then grows back', () => {
    const { maze } = arenaMaze(['@....', '....$'])
    const walker = maze.walkers[0]
    const scale = (doorTime: number): number => doorScale({ ...walker, doorTime })
    expect([scale(0), scale(MAZE_DOOR_TIME), scale(MAZE_DOOR_TIME / 2)]).toEqual([1, 1, 0])
    expect(scale(MAZE_DOOR_TIME / 4)).toBeCloseTo(0.5)
    expect(scale((MAZE_DOOR_TIME * 3) / 4)).toBeCloseTo(0.5)
  })
})

describe('drifting doors', () => {
  it('send to every other drift door in turn, a new one each MAZE_DRIFT_PERIOD, never themselves', () => {
    const { maze } = arenaMaze(['@~..~', '.....', '~...~', '....$'])
    const drifts = maze.parsed.drifts
    for (let index = 0; index < drifts.length; index++) {
      const order = Array.from({ length: drifts.length - 1 }, (_, p) => driftTarget(maze.parsed, index, p * MAZE_DRIFT_PERIOD))
      expect(new Set(order.map(point => `${point.col},${point.row}`)).size).toBe(drifts.length - 1)
      expect(order).not.toContainEqual(drifts[index])
      for (let p = 0; p < drifts.length * 2; p++) {
        const time = p * MAZE_DRIFT_PERIOD
        expect(driftTarget(maze.parsed, index, time + MAZE_DRIFT_PERIOD * 0.99)).toEqual(driftTarget(maze.parsed, index, time))
        expect(driftTarget(maze.parsed, index, time + MAZE_DRIFT_PERIOD)).not.toEqual(driftTarget(maze.parsed, index, time))
      }
    }
  })
})

describe('sight', () => {
  it('lights every hex of a maze that is not dark', () => {
    const { maze } = arenaMaze(['@........', '.........', '........$'])
    for (let col = 0; col < maze.parsed.columns; col++) expect(mazeLight(maze, col, 2)).toBe('lit')
  })

  it('in a dark maze lights what is near a bee, keeps what was seen, and leaves the rest dark', () => {
    const { maze } = arenaMaze(['@........', '.........', '........$'], { dark: true })
    expect(mazeLight(maze, MAZE_SIGHT, 0)).toBe('lit')
    expect(mazeLight(maze, MAZE_SIGHT + 1, 0)).toBe('dark')
    const walker = maze.walkers[0]
    walker.col = walker.toCol = 6
    expect(mazeLight(maze, 0, 0)).toBe('seen')
    expect(mazeLight(maze, 6 + MAZE_SIGHT, 0)).toBe('lit')
    expect(mazeLight(maze, MAZE_SIGHT + 1, 0)).toBe('dark')
  })
})
