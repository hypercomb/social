// games/bubble/rounds/maze-format.spec.ts
//
// The hive maze text: neighbours, distance, the grammar, and the room a maze plays in.

import { describe, expect, it } from 'vitest'
import type { HexDirection, HexPoint, ParsedMaze } from './maze-format.js'
import {
  HEX_DIRECTIONS, MAZE_BACKDROP, MAZE_CLOCK_MAX, MAZE_CLOCK_MIN, MAZE_DOOR_SECONDS, MAZE_MAX_COLUMNS, MAZE_MAX_ROWS,
  MAZE_NAME_MAX, MAZE_PATH_MAX_SHARE, MAZE_PATH_MIN_SHARE, MAZE_STEP_SECONDS,
  hexDistance, hexKey, hexStep, mazeHexAt, mazeRoom, mazeShortestPath, parseMaze, validateMaze,
} from './maze-format.js'
import {
  MAZE_DOOR_TIME, MAZE_HEX_HEIGHT, MAZE_HEX_WIDTH, MAZE_ROW_STEP, MAZE_STEP_TIME, MAZE_TOP, WORLD_HEIGHT, WORLD_WIDTH,
} from '../engine/constants.js'
import { ROUND_COLUMNS, ROUND_ROWS, validateRound, type MazeDefinition } from './round-format.js'

const mazeOf = (map: string[]): MazeDefinition => ({ id: 'meadow-maze', name: 'Test Maze', world: 'meadow', map, clock: 40 })

describe('hex steps and distance', () => {
  it('steps to six neighbours, odd rows half a hex to the right', () => {
    const even = { col: 4, row: 2 }
    const odd = { col: 4, row: 3 }
    expect(HEX_DIRECTIONS.map(direction => hexStep(even, direction))).toEqual([
      { col: 5, row: 2 }, { col: 4, row: 3 }, { col: 3, row: 3 }, { col: 3, row: 2 }, { col: 3, row: 1 }, { col: 4, row: 1 },
    ])
    expect(HEX_DIRECTIONS.map(direction => hexStep(odd, direction))).toEqual([
      { col: 5, row: 3 }, { col: 5, row: 4 }, { col: 4, row: 4 }, { col: 3, row: 3 }, { col: 4, row: 2 }, { col: 5, row: 2 },
    ])
  })

  it('counts every neighbour one step away, and a straight line by its length', () => {
    for (const from of [{ col: 4, row: 2 }, { col: 4, row: 3 }]) {
      for (const direction of HEX_DIRECTIONS) expect(hexDistance(from, hexStep(from, direction))).toBe(1)
    }
    let at = { col: 2, row: 2 }
    for (let step = 0; step < 5; step++) at = hexStep(at, 'se')
    expect(hexDistance({ col: 2, row: 2 }, at)).toBe(5)
    expect(hexDistance({ col: 0, row: 0 }, { col: 6, row: 0 })).toBe(6)
    expect(hexKey(17, 3, 2)).toBe(37)
  })
})

describe('parseMaze', () => {
  it('reads floor, gaps, the start, the treasure, nectar and drifts, padding short rows', () => {
    const parsed = parseMaze(mazeOf(['@.*#', '.~ ', '..$..']))
    expect([parsed.columns, parsed.rows]).toEqual([5, 3])
    expect(parsed.hexes).toEqual([
      ['floor', 'floor', 'floor', 'none', 'none'],
      ['floor', 'drift', 'none', 'none', 'none'],
      ['floor', 'floor', 'floor', 'floor', 'floor'],
    ])
    expect([parsed.start, parsed.treasure]).toEqual([{ col: 0, row: 0 }, { col: 2, row: 2 }])
    expect(parsed.nectar).toEqual([{ col: 2, row: 0 }])
    expect(parsed.drifts).toEqual([{ col: 1, row: 1 }])
    expect(mazeHexAt(parsed, { col: 9, row: 9 })).toBe('none')
    expect(mazeHexAt(parsed, { col: -1, row: 0 })).toBe('none')
  })

  it('pairs two lower-case letters both ways, and an upper case with its pad one way', () => {
    const parsed = parseMaze(mazeOf(['@a..B', '.a.b.', '$.c..']))
    const key = (col: number, row: number): number => hexKey(parsed.columns, col, row)
    expect(parsed.doors.get(key(1, 0))).toEqual({ at: { col: 1, row: 0 }, letter: 'a', kind: 'two-way', to: { col: 1, row: 1 } })
    expect(parsed.doors.get(key(1, 1))?.to).toEqual({ col: 1, row: 0 })
    expect(parsed.doors.get(key(4, 0))).toEqual({ at: { col: 4, row: 0 }, letter: 'b', kind: 'one-way', to: { col: 3, row: 1 } })
    expect(parsed.pads).toEqual(new Map([[key(3, 1), 'b']]))
    expect([parsed.hexes[0][4], parsed.hexes[1][3]]).toEqual(['door', 'pad'])
    // A lone c is malformed: it reads as floor and sends nowhere.
    expect(parsed.hexes[2][2]).toBe('floor')
    expect(parsed.doors.has(key(2, 2))).toBe(false)
  })

  it('throws without exactly one start and one treasure', () => {
    expect(() => parseMaze(mazeOf(['..$']))).toThrow(/one start/)
    expect(() => parseMaze(mazeOf(['@@$']))).toThrow(/one start/)
    expect(() => parseMaze(mazeOf(['@..']))).toThrow(/one treasure/)
  })
})

describe('the room a maze plays in', () => {
  it('is a plain walled room with the yellow bee on its floor', () => {
    expect(MAZE_BACKDROP).toHaveLength(ROUND_ROWS)
    expect(MAZE_BACKDROP.every(line => line.length === ROUND_COLUMNS)).toBe(true)
    expect(MAZE_BACKDROP[ROUND_ROWS - 1]).toBe('#'.repeat(ROUND_COLUMNS))
    expect(MAZE_BACKDROP[ROUND_ROWS - 2][3]).toBe('1')
    expect(Object.isFrozen(MAZE_BACKDROP)).toBe(true)
  })

  it('carries its maze on a maze round', () => {
    const maze = mazeOf(['@.$'])
    const room = mazeRoom(maze)
    expect(room).toEqual({
      id: 'meadow-maze', name: 'Test Maze', world: 'meadow', kind: 'maze', map: MAZE_BACKDROP, gather: { col: 15, row: 4 }, maze,
    })
    // A maze round is not a kind a map tile may name.
    expect(validateRound(room)).toEqual(['meadow-maze: unknown kind maze'])
  })
})

describe('the maze and the engine agree', () => {
  it('fits the largest maze in the play area, and keeps the engine\'s step and door times', () => {
    // Odd rows sit half a hex right, so the widest row spans MAZE_MAX_COLUMNS + 0.5 hexes,
    // and one more column would not fit.
    expect((MAZE_MAX_COLUMNS + 0.5) * MAZE_HEX_WIDTH).toBeLessThanOrEqual(WORLD_WIDTH)
    expect(WORLD_WIDTH).toBeLessThan((MAZE_MAX_COLUMNS + 1.5) * MAZE_HEX_WIDTH)
    expect(MAZE_TOP + (MAZE_MAX_ROWS - 1) * MAZE_ROW_STEP + MAZE_HEX_HEIGHT).toBeLessThanOrEqual(WORLD_HEIGHT)
    expect(MAZE_STEP_SECONDS).toBe(MAZE_STEP_TIME)
    expect(MAZE_DOOR_SECONDS).toBe(MAZE_DOOR_TIME)
  })
})

// ── the validator ────────────────────────────────────────────────────────

/** A clean maze: twelve steps in a row, 2.4 s of a 20 s clock. */
const CLEAN: MazeDefinition = { id: 'meadow-maze', name: 'Clean Comb', world: 'meadow', map: ['@...........$'], clock: 20 }
const checked = (fields: Partial<MazeDefinition>): string[] => validateMaze({ ...CLEAN, ...fields })
const said = (...texts: string[]): string[] => texts.map(text => `meadow-maze: ${text}`)

/** The two mazes sketched with the design, as written. */
const CLOVER_COMB = ['..*...#...$', '.####.#.###', '...a#...#*.', '###.#####..', '*.......#.#', '.#######..#', '...*.#a...#', '####.#.####', '@....#..*..']
const PIP_CELLAR = ['b.*...#c..*$', '.####.#.###.', '...C..#.....', '#####.######', '...*.....a..', '.###########', '..b...*.....', '###########.', '...*....a...', '@.........*.']

describe('validateMaze', () => {
  it('passes a clean maze', () => {
    expect(validateMaze(CLEAN)).toEqual([])
    expect(MAZE_CLOCK_MIN * MAZE_PATH_MIN_SHARE).toBeLessThan(2.4)
  })

  it('names the id, the name, the world and the clock', () => {
    expect(checked({ id: 'meadow' })).toEqual(['meadow: the id must be a lower-case slug ending in -maze, like meadow-maze'])
    expect(checked({ name: '' })).toEqual(said(`the name must be 1 to ${MAZE_NAME_MAX} characters`))
    expect(checked({ name: 'x'.repeat(MAZE_NAME_MAX + 1) })).toEqual(said('the name must be 1 to 28 characters'))
    expect(checked({ name: 'x'.repeat(MAZE_NAME_MAX) })).toEqual([])
    expect(checked({ world: 'mars' as MazeDefinition['world'] })).toEqual(said('unknown world mars'))
    expect(checked({ clock: MAZE_CLOCK_MIN - 1 })).toEqual(said('the clock must be 20 to 90 seconds, not 19'))
    expect(checked({ clock: MAZE_CLOCK_MAX + 1 })).toEqual(said('the clock must be 20 to 90 seconds, not 91'))
    expect(checked({ clock: Number.NaN })).toEqual(said('the clock must be 20 to 90 seconds, not NaN'))
  })

  it('names a map too wide, too tall, empty or with a character outside the legend', () => {
    expect(checked({ map: [`@${'.'.repeat(MAZE_MAX_COLUMNS - 1)}$`] })).toEqual(said('row 0 is 18 hexes wide; the most is 17'))
    expect(checked({ map: [`@${'.'.repeat(MAZE_MAX_COLUMNS - 2)}$`] })).toEqual([])
    const tall = ['@...........$', ...Array.from({ length: MAZE_MAX_ROWS }, () => '.')]
    expect(checked({ map: tall })).toEqual(said('it needs 1 to 15 rows, not 16'))
    expect(checked({ map: tall.slice(0, MAZE_MAX_ROWS) })).toEqual([])
    expect(checked({ map: [] })).toEqual(said('it needs 1 to 15 rows, not 0', 'it needs exactly one start (@), not 0', 'it needs exactly one treasure ($), not 0'))
    expect(checked({ map: ['@...........$', 'x.?x'] })).toEqual(said("row 1 holds 'x', '?', not in the legend"))
  })

  it('names a missing or doubled start or treasure', () => {
    expect(checked({ map: ['............$'] })).toEqual(said('it needs exactly one start (@), not 0'))
    expect(checked({ map: ['@.....@.....$'] })).toEqual(said('it needs exactly one start (@), not 2'))
    expect(checked({ map: ['@............'] })).toEqual(said('it needs exactly one treasure ($), not 0'))
    expect(checked({ map: ['@.....$.....$'] })).toEqual(said('it needs exactly one treasure ($), not 2'))
  })

  it('names each letter that is neither a pair nor a door and its pad, and a drifting door alone', () => {
    expect(checked({ map: ['@a.a.a......$'] })).toEqual(said('letter a: 3 lower case, 0 upper case'))
    expect(checked({ map: ['@.b.........$'] })).toEqual(said('letter b: 1 lower case, 0 upper case'))
    expect(checked({ map: ['@.C.........$'] })).toEqual(said('letter c: 0 lower case, 1 upper case'))
    expect(checked({ map: ['@D.D........$'] })).toEqual(said('letter d: 0 lower case, 2 upper case'))
    expect(checked({ map: ['@E.ee.......$'] })).toEqual(said('letter e: 2 lower case, 1 upper case'))
    expect(checked({ map: ['@...........$', '.~'] })).toEqual(said('a drifting door (~) needs at least one other'))
    expect(checked({ map: ['@...........$', '.~.~'] })).toEqual([])
  })

  it('names nectar and a treasure out of reach, and a treasure only a drifting door reaches', () => {
    expect(checked({ map: ['@...........$', '  ', '*.'] })).toEqual(said('the nectar at (0, 2) cannot be reached'))
    expect(checked({ map: ['@...........', '  ', '$'] })).toEqual(said('the treasure at (0, 2) cannot be reached'))
    expect(checked({ map: ['@..~', '    ', '~.$'] })).toEqual(said('the treasure at (2, 2) cannot be reached'))
  })

  it('names a quickest way over half the clock, or under a tenth', () => {
    // A snake across the largest maze: every other row is a wall with one gap, at alternate ends.
    const snake = Array.from({ length: MAZE_MAX_ROWS }, (_, row) => {
      if (row === 0) return `@${'.'.repeat(MAZE_MAX_COLUMNS - 1)}`
      if (row === MAZE_MAX_ROWS - 1) return `${'.'.repeat(MAZE_MAX_COLUMNS - 1)}$`
      if (row % 2 === 0) return '.'.repeat(MAZE_MAX_COLUMNS)
      return row % 4 === 1 ? `${'#'.repeat(MAZE_MAX_COLUMNS - 1)}.` : `.${'#'.repeat(MAZE_MAX_COLUMNS - 1)}`
    })
    const path = mazeShortestPath(parseMaze({ ...CLEAN, map: snake }))
    expect(path!.seconds).toBeGreaterThan(MAZE_PATH_MAX_SHARE * CLEAN.clock)
    expect(checked({ map: snake })).toEqual(said(`the quickest way to the treasure takes ${Number(path!.seconds.toFixed(2))} s; it must take 2 to 10 s of the 20 s clock`))
    expect(checked({ map: snake, clock: MAZE_CLOCK_MAX })).toEqual([])
    expect(checked({ map: ['@.$'] })).toEqual(said('the quickest way to the treasure takes 0.4 s; it must take 2 to 10 s of the 20 s clock'))
    // Exactly a tenth still plays.
    expect(checked({ map: [`@${'.'.repeat(9)}$`] })).toEqual([])
  })

  it('refuses each soft-lock: a landing with no way off, and a bee that can never get back to the treasure', () => {
    // Three mazes the old rules passed: a one-way door, a drifting door and a pair, each into a sealed cell.
    for (const door of ['A', '~', 'b']) {
      const landing = door === 'A' ? 'a' : door
      const map = ['@..........$', '###.########', `###${door}########`, '############', `#${landing}#`]
      expect(checked({ map }), door).toEqual(said('the landing at (1, 4) has no way off', 'a bee at (1, 4) can never reach the treasure'))
    }
    // A pad whose only way off is a door back to the corridor is stuck by rule (b) alone.
    expect(checked({ map: ['@.c.........$', '###B#########', '#############', '#############', '#bC'] })).toEqual(
      said('the landing at (1, 4) has no way off'),
    )
    // A pocket with room to walk in, but no way out, is stuck by rule (a) alone.
    expect(checked({ map: ['@..........$', '###.########', '###A########', '############', '#a.'] })).toEqual(
      said('a bee at (1, 4) can never reach the treasure', 'a bee at (2, 4) can never reach the treasure'),
    )
  })

  it('passes the two sketched mazes', () => {
    expect(checked({ map: CLOVER_COMB, clock: 45 })).toEqual([])
    expect(checked({ id: 'orchard-maze', world: 'orchard', map: PIP_CELLAR, clock: 44 })).toEqual([])
  })
})

describe('mazeShortestPath', () => {
  /** Walk a route from the start: each way steps, and a sending door lands on its far end. */
  function walk(parsed: ParsedMaze, route: readonly HexDirection[]): HexPoint {
    let at: HexPoint = parsed.start
    for (const direction of route) {
      const next = hexStep(at, direction)
      expect(mazeHexAt(parsed, next)).not.toBe('none')
      expect(mazeHexAt(parsed, next)).not.toBe('drift')
      at = parsed.doors.get(hexKey(parsed.columns, next.col, next.row))?.to ?? next
    }
    return at
  }

  it('takes 32 steps and 2 doors through Clover Comb, and 19 steps and 2 doors through Pip Cellar', () => {
    const clover = parseMaze({ ...CLEAN, map: CLOVER_COMB, clock: 45 })
    const pip = parseMaze({ ...CLEAN, map: PIP_CELLAR, clock: 44 })
    const first = mazeShortestPath(clover)!
    const second = mazeShortestPath(pip)!
    expect([first.steps, first.doors, second.steps, second.doors]).toEqual([32, 2, 19, 2])
    expect(first.seconds).toBeCloseTo(32 * MAZE_STEP_SECONDS + 2 * MAZE_DOOR_SECONDS)
    expect(second.seconds).toBeCloseTo(19 * MAZE_STEP_SECONDS + 2 * MAZE_DOOR_SECONDS)
    for (const [parsed, path] of [[clover, first], [pip, second]] as const) {
      expect(path.route).toHaveLength(path.steps)
      expect(walk(parsed, path.route)).toEqual(parsed.treasure)
    }
  })

  it('takes a door when it is quicker, walks when it is not, and never a drifting door', () => {
    // Across the gap only the pair goes: a step onto a, then one from the far a.
    const pair = mazeShortestPath(parseMaze({ ...CLEAN, map: ['@a.......', '         ', '.......a$'] }))
    expect([pair?.steps, pair?.doors]).toEqual([2, 1])
    // Four steps round the door (0.8 s) beat three with it (1 s).
    const walking = mazeShortestPath(parseMaze({ ...CLEAN, map: ['@a.$', '....', '..a.'] }))
    expect([walking?.steps, walking?.doors, walking?.seconds]).toEqual([4, 0, 4 * MAZE_STEP_SECONDS])
    expect(mazeShortestPath(parseMaze({ ...CLEAN, map: ['@~....', '      ', '~....$'] }))).toBeNull()
  })
})
