// games/bubble/rounds/round-format.spec.ts
//
// The round format: parsing the map (tall maps and trampolines too), the
// kinds of round and pest, the spans a bee stands on, reachability,
// and every rule validateRound reports. Each rule is made to fire on a round
// broken in exactly that way, and the same round unbroken comes back clean.

import { describe, expect, it } from 'vitest'
import {
  BUBBLE_RADIUS, COYOTE_TIME, ENEMY_HEIGHT, ENEMY_WIDTH, FOOT_INSET, GIANT_HORNET_HEIGHT, GIANT_HORNET_WIDTH, GRAVITY,
  JUMP_SPEED, MAX_FALL_SPEED, MOUTH_REACH, PLAYER_WIDTH, SHOT_SPEED, SHOT_TIME, STEP, TILE, TRAMPOLINE_PEST_SPEED,
  TRAMPOLINE_SPEED, WALK_SPEED,
} from '../engine/constants.js'
import { createEnemy, updateEnemies } from '../engine/enemies.js'
import { boxesOverlap } from '../engine/geometry.js'
import { playedWorld } from './played.test.js'
import type { CellKind, GridPoint, RoundDefinition, Span } from './round-format.js'
import {
  BOSS_KINDS, CLIMB_KEYS_MIN, ENEMY_KINDS, ENEMY_MARKERS, FLOOR_ROW, GATHER_BAND_TOP_ROW, GOAL_KINDS, GROUND_ENEMIES, HOLD_RANGE_MAX,
  JUMP_ROWS, MAX_ROUND_ROWS, ROUND_COLUMNS, ROUND_KINDS, ROUND_ROWS, SHOT_REACH_COLUMNS, SPECIAL_KINDS, TRAMPOLINE_ROWS, WEATHER_KINDS,
  bandOfRow, cellKindOf, floorGaps, floorRowOf, hopOf, isTreatRoom, mirroredStart, parseRound, pestCellsOf, pestPassageOf, spanRoute,
  specialKindOf, standableSpans, unreachableSpans, validateRound,
} from './round-format.js'

// ── building rounds ──────────────────────────────────────────────────────

/** A blank garden: side walls, an open top row, a solid floor. */
function blank(): string[][] {
  return Array.from({ length: ROUND_ROWS }, (_, row) =>
    Array.from({ length: ROUND_COLUMNS }, (_, col) => (col === 0 || col === ROUND_COLUMNS - 1 || row === FLOOR_ROW ? '#' : '.')))
}

function put(grid: string[][], col: number, row: number, character: string): void {
  grid[row][col] = character
}

function run(grid: string[][], from: number, to: number, row: number, character: string): void {
  for (let col = from; col <= to; col++) grid[row][col] = character
}

function definitionOf(grid: string[][], extra: Partial<RoundDefinition> = {}): RoundDefinition {
  return {
    id: 'test-1',
    name: 'Test Round',
    world: 'meadow',
    kind: 'normal',
    map: grid.map(line => line.join('')),
    gather: { col: 16, row: 5 },
    ...extra,
  }
}

/** A staircase of ledges up to a gathering point, the bees on the floor, an ant between them. */
function goodGrid(): string[][] {
  const grid = blank()
  run(grid, 4, 11, 21, '=')
  run(grid, 12, 19, 17, '=')
  run(grid, 20, 27, 13, '=')
  run(grid, 12, 19, 9, '=')
  put(grid, 3, 24, '1')
  put(grid, 27, 24, '2')
  put(grid, 18, 24, 'A')
  return grid
}

/** The good round with its pest taken away (bonus rooms and the boss hold none). */
function emptyGrid(): string[][] {
  const grid = goodGrid()
  put(grid, 18, 24, '.')
  return grid
}

function bonusGrid(): string[][] {
  const grid = emptyGrid()
  run(grid, 4, 11, 22, '*')
  return grid
}

function bossGrid(): string[][] {
  const grid = emptyGrid()
  put(grid, 15, 4, '@')
  return grid
}

const problemsOf = (grid: string[][], extra: Partial<RoundDefinition> = {}): string[] => validateRound(definitionOf(grid, extra))

const spanKeys = (spans: readonly Span[]): string[] => spans.map(span => `${span.row}:${span.from}-${span.to}`)

// ── the legend and parsing ───────────────────────────────────────────────

describe('cellKindOf', () => {
  it('reads # as solid, = as ledge, ^ as trampoline, and everything else as air', () => {
    expect(cellKindOf('#')).toBe('solid')
    expect(cellKindOf('=')).toBe('ledge')
    expect(cellKindOf('^')).toBe('trampoline')
    for (const character of ['.', '1', '2', 'a', 'A', 'w', 'M', 'g', 'G', '*', '@']) expect(cellKindOf(character), character).toBe('air')
  })
})

describe('the kinds', () => {
  it('has gem rooms, which are treat rooms as bonus rooms are', () => {
    expect(ROUND_KINDS).toEqual(['normal', 'bonus', 'boss', 'gem'])
    expect(ROUND_KINDS.filter(isTreatRoom)).toEqual(['bonus', 'gem'])
  })

  it('has the giant hornet, marked g (G faces right, as every capital does), a flier', () => {
    expect(ENEMY_KINDS.at(-1)).toBe('giant-hornet')
    expect(ENEMY_MARKERS.g).toBe('giant-hornet')
    expect(GROUND_ENEMIES).not.toContain('giant-hornet')
  })

  it('has gusts and storms for weather', () => {
    expect(WEATHER_KINDS).toEqual(['gusts', 'storm'])
  })
})

describe('parseRound', () => {
  it('throws unless the map is 26 rows of 32 characters', () => {
    const grid = goodGrid()
    const rows = grid.map(line => line.join(''))
    expect(() => parseRound(definitionOf(grid, { map: rows.slice(1) }))).toThrow(/26 rows of 32/)
    expect(() => parseRound(definitionOf(grid, { map: [...rows.slice(0, 5), rows[5].slice(1), ...rows.slice(6)] }))).toThrow(/26 rows of 32/)
    expect(() => parseRound(definitionOf(grid, { map: [...rows.slice(0, 25), 7 as unknown as string] }))).toThrow(/26 rows of 32/)
    expect(() => parseRound(definitionOf(grid))).not.toThrow()
  })

  it('turns the map into cells, markers standing in air', () => {
    const parsed = parseRound(definitionOf(goodGrid()))
    expect(parsed.cells).toHaveLength(ROUND_ROWS)
    for (const row of parsed.cells) expect(row).toHaveLength(ROUND_COLUMNS)
    expect(parsed.cells[FLOOR_ROW][5]).toBe('solid')
    expect(parsed.cells[21][4]).toBe('ledge')
    expect(parsed.cells[21][3]).toBe('air')
    expect(parsed.cells[24][3]).toBe('air')   // the yellow bee's marker
    expect(parsed.cells[24][18]).toBe('air')  // the ant's marker
  })

  it('reads every pest letter, lower case facing left and upper case facing right, in reading order', () => {
    const grid = emptyGrid()
    const letters = 'abhkwmsABHKWMS'
    ;[...letters].forEach((letter, i) => put(grid, 1 + (i % 14) * 2, 2 + Math.floor(i / 14), letter))
    put(grid, 2, 1, 'k') // a row above the others: first in reading order
    const parsed = parseRound(definitionOf(grid))
    expect(parsed.enemies[0]).toEqual({ kind: 'hornet', col: 2, row: 1, facing: -1, order: 0 })
    expect(parsed.enemies.map(enemy => enemy.kind)).toEqual([
      'hornet',
      'ant', 'beetle', 'hopper', 'hornet', 'wasp', 'moth', 'spider',
      'ant', 'beetle', 'hopper', 'hornet', 'wasp', 'moth', 'spider',
    ])
    expect(parsed.enemies.slice(1, 8).every(enemy => enemy.facing === -1)).toBe(true)
    expect(parsed.enemies.slice(8).every(enemy => enemy.facing === 1)).toBe(true)
    expect(parsed.enemies.map(enemy => enemy.order)).toEqual(parsed.enemies.map((_, i) => i))
  })

  it('takes the first 1, 2 and @ it meets and collects every honey drop', () => {
    const grid = bonusGrid()
    put(grid, 9, 24, '1') // a second yellow bee, later in reading order
    put(grid, 20, 3, '@')
    put(grid, 22, 6, '@')
    const parsed = parseRound(definitionOf(grid, { kind: 'bonus' }))
    expect(parsed.starts[0]).toEqual({ col: 3, row: 24 })
    expect(parsed.starts[1]).toEqual({ col: 27, row: 24 })
    expect(parsed.boss).toEqual({ col: 20, row: 3 })
    expect(parsed.treats).toEqual([4, 5, 6, 7, 8, 9, 10, 11].map(col => ({ col, row: 22 })))
  })

  it('mirrors the yellow start for the blue bee when the map has no 2', () => {
    const grid = goodGrid()
    put(grid, 27, 24, '.')
    const parsed = parseRound(definitionOf(grid))
    expect(parsed.starts).toEqual([{ col: 3, row: 24 }, { col: 27, row: 24 }])
  })

  it('starts the yellow bee at column 2 above the floor when the map has no 1', () => {
    const grid = emptyGrid()
    put(grid, 3, 24, '.')
    put(grid, 27, 24, '.')
    const parsed = parseRound(definitionOf(grid))
    expect(parsed.starts).toEqual([{ col: 2, row: FLOOR_ROW - 1 }, { col: 28, row: FLOOR_ROW - 1 }])
  })

  it('has no boss and no treats on a plain map', () => {
    const parsed = parseRound(definitionOf(goodGrid()))
    expect(parsed.boss).toBeNull()
    expect(parsed.treats).toEqual([])
  })

  it('reads a trampoline and a giant hornet', () => {
    const grid = emptyGrid()
    run(grid, 6, 7, 20, '^')
    put(grid, 14, 6, 'g')
    put(grid, 18, 6, 'G')
    const parsed = parseRound(definitionOf(grid))
    expect([parsed.cells[20][6], parsed.cells[20][7], parsed.cells[20][8]]).toEqual(['trampoline', 'trampoline', 'air'])
    expect(parsed.enemies.map(enemy => [enemy.kind, enemy.facing])).toEqual([['giant-hornet', -1], ['giant-hornet', 1]])
  })

  it('reads a tall map of up to 78 rows, its floor on the last row', () => {
    const rows = goodGrid().map(line => line.join(''))
    const open = rows[1]
    const tall = [rows[0], ...Array.from({ length: MAX_ROUND_ROWS - ROUND_ROWS }, () => open), ...rows.slice(1)]
    const parsed = parseRound(definitionOf(goodGrid(), { map: tall }))
    expect(parsed.cells).toHaveLength(MAX_ROUND_ROWS)
    expect(floorRowOf(parsed.cells)).toBe(MAX_ROUND_ROWS - 1)
    expect(parsed.cells[MAX_ROUND_ROWS - 1][5]).toBe('solid')
    expect(parsed.starts[0]).toEqual({ col: 3, row: MAX_ROUND_ROWS - 2 })
    expect(standableSpans(parsed.cells).some(span => span.row === MAX_ROUND_ROWS - 1)).toBe(true)
    expect(floorGaps(parsed.cells)).toEqual([])
  })

  it('starts the yellow bee above the floor of a tall map with no 1', () => {
    const rows = emptyGrid().map(line => line.join('').replace(/[12]/g, '.'))
    const tall = [rows[0], ...Array.from({ length: 14 }, () => rows[1]), ...rows.slice(1)]
    expect(parseRound(definitionOf(emptyGrid(), { map: tall })).starts[0]).toEqual({ col: 2, row: tall.length - 2 })
  })

  it('refuses a map over 78 rows in its own words, and one under 26 as before', () => {
    const rows = goodGrid().map(line => line.join(''))
    const tooTall = [rows[0], ...Array.from({ length: MAX_ROUND_ROWS + 1 - ROUND_ROWS }, () => rows[1]), ...rows.slice(1)]
    expect(tooTall).toHaveLength(MAX_ROUND_ROWS + 1)
    expect(() => parseRound(definitionOf(goodGrid(), { map: tooTall }))).toThrow(/at most 104/)
    expect(() => parseRound(definitionOf(goodGrid(), { map: rows.slice(1) }))).toThrow(/26 rows of 32/)
  })
})

describe('mirroredStart', () => {
  it('reflects a start across the middle so the two bees stand at mirrored centres', () => {
    for (let col = 1; col <= 29; col++) {
      const mirror = mirroredStart({ col, row: 7 })
      expect(mirror.row).toBe(7)
      // A marker's centre is the line after its column: (col + 1) tiles.
      expect((col + 1) + (mirror.col + 1)).toBe(ROUND_COLUMNS)
      expect(mirroredStart(mirror)).toEqual({ col, row: 7 })
    }
    expect(mirroredStart({ col: 15, row: 3 })).toEqual({ col: 15, row: 3 }) // the middle is its own mirror
  })
})

// ── spans, pits and reach ────────────────────────────────────────────────

describe('standableSpans', () => {
  it('finds the floor between the walls and every ledge with room above it', () => {
    const spans = standableSpans(parseRound(definitionOf(goodGrid())).cells)
    expect(spanKeys(spans)).toEqual(['9:12-19', '13:20-27', '17:12-19', '21:4-11', '25:1-30'])
  })

  it('never counts a wall column, a cell with a solid block in either of the two rows above, or air', () => {
    const grid = blank()
    run(grid, 5, 10, 20, '=')
    put(grid, 6, 19, '#')  // directly above: not standable
    put(grid, 8, 18, '#')  // two rows above: not standable
    put(grid, 10, 18, '=') // a ledge two above is no obstacle
    const spans = standableSpans(parseRound(definitionOf(grid)).cells)
    expect(spanKeys(spans.filter(span => span.row === 20))).toEqual(['20:5-5', '20:7-7', '20:9-10'])
    // The solid blocks are spans themselves, and the floor under them stays whole (they sit high).
    expect(spanKeys(spans.filter(span => span.row === 19))).toEqual(['19:6-6'])
    expect(spanKeys(spans.filter(span => span.row === 18))).toEqual(['18:8-8', '18:10-10'])
    expect(spans.find(span => span.row === FLOOR_ROW)).toEqual({ row: FLOOR_ROW, from: 1, to: 30 })
  })

  it('splits the floor at a pit and under a solid pillar', () => {
    const grid = blank()
    run(grid, 8, 9, FLOOR_ROW, '.')
    run(grid, 20, 20, 23, '#')
    run(grid, 20, 20, 24, '#')
    const spans = standableSpans(parseRound(definitionOf(grid)).cells)
    expect(spanKeys(spans)).toEqual(['23:20-20', '25:1-7', '25:10-19', '25:21-30'])
  })

  it('counts a block in the second row, where the row two above is beyond the top', () => {
    const grid = blank()
    put(grid, 4, 1, '=')
    expect(spanKeys(standableSpans(parseRound(definitionOf(grid)).cells))).toContain('1:4-4')
  })
})

describe('floorGaps', () => {
  const gapsOf = (grid: string[][]): { from: number; to: number }[] => floorGaps(parseRound(definitionOf(grid)).cells)

  it('finds no pit in a whole floor', () => {
    expect(gapsOf(blank())).toEqual([])
  })

  it('finds each run of air in the floor, including pits against either wall', () => {
    const grid = blank()
    run(grid, 1, 2, FLOOR_ROW, '.')
    run(grid, 14, 16, FLOOR_ROW, '.')
    run(grid, 29, 30, FLOOR_ROW, '.')
    expect(gapsOf(grid)).toEqual([{ from: 1, to: 2 }, { from: 14, to: 16 }, { from: 29, to: 30 }])
  })

  it('treats a ledge in the floor as floor', () => {
    const grid = blank()
    run(grid, 10, 12, FLOOR_ROW, '=')
    expect(gapsOf(grid)).toEqual([])
  })
})

describe('unreachableSpans', () => {
  const unreachable = (grid: string[][]): string[] => spanKeys(unreachableSpans(parseRound(definitionOf(grid))))

  it('reaches a whole staircase of ledges four rows apart', () => {
    expect(unreachable(goodGrid())).toEqual([])
  })

  it('climbs four rows but never five', () => {
    const four = blank()
    put(four, 3, 24, '1')
    run(four, 3, 8, 21, '=')
    expect(unreachable(four)).toEqual([])

    const five = blank()
    put(five, 3, 24, '1')
    run(five, 3, 8, 20, '=')
    expect(unreachable(five)).toEqual(['20:3-8'])
  })

  it('climbs to a ledge up to two empty columns past the end it jumps from, not three', () => {
    // High up, so the only way onto the target is the jump from the start's ledge.
    const near = blank()
    put(near, 3, 9, '1')
    run(near, 1, 6, 10, '=')
    run(near, 8, 12, 7, '=') // one empty column between the two spans
    expect(unreachable(near)).toEqual([])

    const two = blank()
    put(two, 3, 9, '1')
    run(two, 1, 6, 10, '=')
    run(two, 9, 13, 7, '=') // two empty columns: the most a climbing jump carries
    expect(unreachable(two)).toEqual([])

    const far = blank()
    put(far, 3, 9, '1')
    run(far, 1, 6, 10, '=')
    run(far, 10, 14, 7, '=') // three empty columns between them
    expect(unreachable(far)).toEqual(['7:10-14'])
  })

  it('cannot jump up through a solid slab over its head', () => {
    const grid = blank()
    put(grid, 10, 24, '1')
    run(grid, 1, 30, 22, '#') // wall to wall: no side to climb it from
    run(grid, 8, 13, 19, '=')
    expect(unreachable(grid)).toEqual(['19:8-13', '22:1-30'])
  })

  it('climbs onto a solid step from beside it, as the terrain lets a bee do', () => {
    const grid = blank()
    put(grid, 3, 24, '1')
    put(grid, 5, 24, '2')
    run(grid, 10, 14, 24, '#') // a one-row bump in the floor
    expect(unreachable(grid)).toEqual([])
  })

  it('climbs a staircase of solid steps', () => {
    const grid = blank()
    put(grid, 3, 24, '1')
    put(grid, 5, 24, '2')
    run(grid, 10, 12, 24, '#')
    run(grid, 13, 15, 24, '#')
    run(grid, 13, 15, 23, '#')
    run(grid, 16, 18, 24, '#')
    run(grid, 16, 18, 23, '#')
    run(grid, 16, 18, 22, '#')
    run(grid, 19, 21, 18, '#') // a solid platform four rows above the top step
    expect(unreachable(grid)).toEqual([])
  })

  it('climbs onto a solid platform overhead by rising beside it', () => {
    const grid = blank()
    put(grid, 3, 24, '1')
    put(grid, 5, 24, '2')
    run(grid, 10, 20, 21, '#')
    expect(unreachable(grid)).toEqual([])
  })

  it('walks a level gap of three but not across a wall taller than a jump', () => {
    const low = blank()
    put(low, 3, 24, '1')
    put(low, 5, 24, '2')
    for (let row = 20; row <= 24; row++) put(low, 15, row, '#') // five tall: a wall
    // The wall's own top is a span; the floor beyond the wall is cut off.
    expect(unreachable(low)).toContain('25:16-30')

    const short = blank()
    put(short, 3, 24, '1')
    put(short, 5, 24, '2')
    for (let row = 21; row <= 24; row++) put(short, 15, row, '#') // four tall: a hop
    expect(unreachable(short)).toEqual([])
  })

  it('reaches the ledge a fall through a pit lands on, after coming in at the top', () => {
    const grid = blank()
    put(grid, 3, 24, '1')
    put(grid, 5, 24, '2')
    run(grid, 7, 10, 5, '=') // twenty rows up: no jump gets there
    expect(unreachable(grid)).toEqual(['5:7-10'])
    run(grid, 8, 9, FLOOR_ROW, '.') // a pit under it
    expect(unreachable(grid)).toEqual([])
  })

  it('marks everything unreachable when no start stands on a span', () => {
    const grid = blank()
    put(grid, 3, 10, '1') // in mid-air
    put(grid, 25, 10, '2')
    expect(unreachable(grid)).toEqual(['25:1-30'])
  })
})

// ── validateRound ────────────────────────────────────────────────────────

describe('validateRound: rounds that play', () => {
  it('passes a normal round, a bonus room and a final round', () => {
    expect(problemsOf(goodGrid())).toEqual([])
    expect(problemsOf(bonusGrid(), { kind: 'bonus' })).toEqual([])
    expect(problemsOf(bossGrid(), { kind: 'boss' })).toEqual([])
  })

  it('passes every optional setting at its limits', () => {
    expect(problemsOf(goodGrid(), {
      special: 'stinger',
      hurry: 10,
      streams: [{ col: 1, row: 0, width: 30, height: 25, direction: 'left' }],
    })).toEqual([])
    expect(problemsOf(goodGrid(), { hurry: 120, special: 'pollen' })).toEqual([])
    expect(problemsOf(goodGrid(), { name: 'x'.repeat(28) })).toEqual([])
  })

  it('accepts ten pests in a normal round', () => {
    const grid = goodGrid()
    for (let i = 0; i < 9; i++) put(grid, 6 + i * 2, 3, 'w') // wasps fly: no ground needed
    expect(parseRound(definitionOf(grid)).enemies).toHaveLength(10)
    expect(problemsOf(grid)).toEqual([])
  })
})

describe('validateRound: every rule fires', () => {
  const only = (grid: string[][], message: string, extra: Partial<RoundDefinition> = {}): void => {
    expect(problemsOf(grid, extra)).toEqual([`${extra.id ?? 'test-1'}: ${message}`])
  }

  it('refuses something that is not a round', () => {
    expect(validateRound(null as unknown as RoundDefinition)).toEqual(['round: not a round definition'])
    expect(validateRound('meadow-1' as unknown as RoundDefinition)).toEqual(['round: not a round definition'])
  })

  it('wants a slug id, a short name, a known world and a known kind', () => {
    only(goodGrid(), 'the id must be a lower-case slug like meadow-1', { id: 'Meadow 1' })
    only(goodGrid(), 'the name must be 1 to 28 characters', { name: '   ' })
    only(goodGrid(), 'the name must be 1 to 28 characters', { name: 'x'.repeat(29) })
    only(goodGrid(), 'unknown world moon', { world: 'moon' as RoundDefinition['world'] })
    only(goodGrid(), 'unknown kind secret', { kind: 'secret' as RoundDefinition['kind'] })
  })

  it('reports a bad header and a broken map together', () => {
    const grid = goodGrid()
    put(grid, 0, 12, '.')
    expect(problemsOf(grid, { id: 'Bad Id' })).toEqual([
      'Bad Id: the id must be a lower-case slug like meadow-1',
      'Bad Id: row 12 must start and end with a wall (#)',
    ])
  })

  it('wants 26 rows of 32 characters from the legend', () => {
    const rows = goodGrid().map(line => line.join(''))
    expect(validateRound(definitionOf(goodGrid(), { map: rows.slice(2) }))).toEqual(['test-1: the map needs 26 rows'])
    expect(validateRound(definitionOf(goodGrid(), { map: 'no' as unknown as string[] }))).toEqual(['test-1: the map needs 26 rows'])
    const short = [...rows]
    short[4] = short[4].slice(0, 31)
    expect(validateRound(definitionOf(goodGrid(), { map: short }))).toEqual(['test-1: row 4 needs 32 characters'])
    const odd = [...rows]
    odd[6] = odd[6].slice(0, 10) + 'x' + odd[6].slice(11)
    expect(validateRound(definitionOf(goodGrid(), { map: odd }))).toEqual(['test-1: row 6 has a character outside the legend'])
  })

  it('wants walls down both sides, an open top and a plain floor', () => {
    const noWall = goodGrid()
    put(noWall, 31, 10, '.')
    only(noWall, 'row 10 must start and end with a wall (#)')

    const closedTop = goodGrid()
    put(closedTop, 9, 0, '=')
    only(closedTop, 'the top row must be open air between the walls')

    const busyFloor = goodGrid()
    put(busyFloor, 22, FLOOR_ROW, '*')
    expect(problemsOf(busyFloor)).toContain('test-1: the floor row holds only #, = and . (pits)')
  })

  it('wants each pit two tiles wide with something above it to land on', () => {
    const narrow = goodGrid()
    put(narrow, 6, FLOOR_ROW, '.') // below the ledge at row 21
    only(narrow, 'the pit at column 6 is narrower than two tiles')

    const bottomless = goodGrid()
    run(bottomless, 29, 30, FLOOR_ROW, '.') // nothing in columns 29-30 above
    only(bottomless, 'the pit at column 29 has nothing above it to land on, so a fall never ends')
  })

  it('wants exactly one yellow bee and at most one blue bee', () => {
    const none = goodGrid()
    put(none, 3, 24, '.')
    expect(problemsOf(none)).toContain('test-1: the map needs exactly one 1 (the yellow bee)')

    const two = goodGrid()
    put(two, 6, 24, '1')
    only(two, 'the map needs exactly one 1 (the yellow bee)')

    const blues = goodGrid()
    put(blues, 25, 24, '2')
    only(blues, 'the map has more than one 2 (the blue bee)')
  })

  it('wants each bee clear of blocks and standing on one', () => {
    const buried = goodGrid()
    put(buried, 4, 23, '#') // over the yellow bee's head
    expect(problemsOf(buried)).toContain('test-1: the yellow bee starts inside a block or off the screen')

    const floating = goodGrid()
    put(floating, 27, 24, '.')
    put(floating, 27, 18, '2')
    only(floating, 'the blue bee must start standing on a block')

    const atWall = goodGrid()
    put(atWall, 27, 24, '.')
    put(atWall, 30, 24, '2') // its body would sit in the wall
    only(atWall, 'the blue bee starts inside a block or off the screen')
  })

  it('checks the mirrored blue start when the map has no 2', () => {
    const grid = goodGrid()
    put(grid, 27, 24, '.')
    run(grid, 26, 29, 23, '#') // a block where the mirrored start (column 27) would stand
    expect(problemsOf(grid)).toContain('test-1: the blue bee starts inside a block or off the screen')
  })

  it('counts pests by the kind of round', () => {
    only(emptyGrid(), 'a normal round holds 1 to 10 pests, not 0')

    const crowded = goodGrid()
    for (let i = 0; i < 10; i++) put(crowded, 6 + i * 2, 3, 'w')
    only(crowded, 'a normal round holds 1 to 10 pests, not 11')

    const busyBonus = bonusGrid()
    put(busyBonus, 3, 3, 'w')
    only(busyBonus, 'a bonus round holds no pests', { kind: 'bonus' })

    const busyBoss = bossGrid()
    put(busyBoss, 3, 3, 'w')
    only(busyBoss, 'a boss round holds no pests', { kind: 'boss' })
  })

  it('wants eight honey drops in a bonus room, eight gems in a gem room, and none in a boss room', () => {
    const sparse = bonusGrid()
    put(sparse, 4, 22, '.')
    only(sparse, 'a bonus room holds at least eight honey drops (*)', { kind: 'bonus' })
    only(sparse, 'a gem room holds at least eight gems (*)', { kind: 'gem' })

    const sweetBoss = bossGrid()
    put(sweetBoss, 8, 20, '*')
    only(sweetBoss, 'honey drops and gems (*) belong in bonus and gem rooms only', { kind: 'boss' })
  })

  it('reads one * in a normal round as its charm, and refuses a second (§1.190)', () => {
    const charmed = goodGrid()
    put(charmed, 8, 22, '*')
    expect(problemsOf(charmed)).toEqual([])
    const parsed = parseRound(definitionOf(charmed))
    expect(parsed.charm).toEqual({ col: 8, row: 22 })
    expect(parsed.treats).toEqual([])
    expect(parseRound(definitionOf(goodGrid())).charm).toBeNull()

    put(charmed, 12, 22, '*')
    only(charmed, 'a round holds at most one charm (*), not 2')
    // In a treat room every * is a drop, never a charm.
    const bonus = parseRound(definitionOf(bonusGrid(), { kind: 'bonus' }))
    expect(bonus.charm).toBeNull()
    expect(bonus.treats.length).toBe(8)
  })

  it('wants exactly one boss, in the final round only', () => {
    only(emptyGrid(), 'the final round needs exactly one @ (the boss)', { kind: 'boss' })

    const twin = bossGrid()
    put(twin, 6, 4, '@')
    only(twin, 'the final round needs exactly one @ (the boss)', { kind: 'boss' })

    const early = goodGrid()
    put(early, 15, 4, '@')
    only(early, 'only the final round holds the boss (@)')
  })

  it('wants each pest clear of blocks, and each ground pest standing on one', () => {
    const overLedge = goodGrid()
    put(overLedge, 3, 22, 'm') // its footprint takes in the ledge at (4, 21): a ledge is no obstacle
    expect(problemsOf(overLedge)).toEqual([])

    const inside = goodGrid()
    put(inside, 18, 24, '.')
    put(inside, 9, 3, 'w')
    put(inside, 10, 2, '#') // over the wasp's right half
    only(inside, 'the wasp at column 9, row 3 sits inside a block or off the screen')

    const edge = goodGrid()
    put(edge, 18, 24, '.')
    put(edge, 30, 10, 'm') // its body would reach into the wall
    only(edge, 'the moth at column 30, row 10 sits inside a block or off the screen')

    const flying = goodGrid()
    put(flying, 18, 24, '.')
    put(flying, 18, 15, 'b') // a beetle in mid-air
    only(flying, 'the beetle at column 18, row 15 must stand on a block')
  })

  it('lets a ground pest stand on the block under either half of its body', () => {
    const grid = goodGrid()
    put(grid, 18, 24, '.')
    put(grid, 11, 16, 'h') // column 11 is air at row 17; column 12 is the ledge
    expect(problemsOf(grid)).toEqual([])
  })

  it('reports a ground pest standing where no bee can reach', () => {
    const grid = goodGrid()
    run(grid, 26, 29, 5, '=') // an island five rows above anything a bee stands on
    put(grid, 27, 4, 'a')
    only(grid, 'the ant at column 27, row 4 stands where no bee can reach')
  })

  it('lets a flier start where no bee stands, so long as it can fly to one', () => {
    const grid = goodGrid()
    run(grid, 26, 29, 5, '=')
    put(grid, 27, 4, 'w')
    expect(problemsOf(grid)).toEqual([])
  })

  /** A room for the flier rules: a staircase of ledges up the left to the
   *  gathering point, the bees on the floor, and a hollow box of `wall` over
   *  rows 8-13, columns 20-25, far out of every bee's jump, with `pest` inside. */
  const boxed = (pest: string, wall: string): string[][] => {
    const grid = blank()
    for (const row of [21, 17, 13, 9]) run(grid, 3, 8, row, '=')
    put(grid, 4, 24, '1')
    put(grid, 27, 24, '2')
    run(grid, 20, 25, 8, wall)
    run(grid, 20, 25, 13, wall)
    for (let row = 9; row <= 12; row++) {
      put(grid, 20, row, wall)
      put(grid, 25, row, wall)
    }
    put(grid, 22, 11, pest)
    return grid
  }
  const room = { gather: { col: 6, row: 4 } }
  const shutIn = (kind: string, col: number, row: number): string => `the ${kind} at column ${col}, row ${row} is shut in where no bee can reach`

  it('reports a flier shut in a box of solid blocks, and not once the box is opened', () => {
    for (const [letter, kind] of [['w', 'wasp'], ['m', 'moth'], ['s', 'spider']]) {
      only(boxed(letter, '#'), shutIn(kind, 22, 11), room)
      const opened = boxed(letter, '#')
      run(opened, 21, 24, 13, '.') // no floor: it comes down into the room
      expect(problemsOf(opened, room), kind).toEqual([])
      const slit = boxed(letter, '#')
      put(slit, 20, 11, '.') // one row of the left wall: too narrow for a pest's body
      only(slit, shutIn(kind, 22, 11), room)
    }
  })

  it('shuts a wasp in with ledges, which it bounces off, but not a moth, which passes them', () => {
    only(boxed('w', '='), shutIn('wasp', 22, 11), room)
    expect(problemsOf(boxed('m', '='), room)).toEqual([])
  })

  it('reads a spider as it hangs: it lands on a ledge when it drops, and crawls only under the block its silk hangs from', () => {
    const ledges = boxed('s', '=')
    run(ledges, 20, 21, 8, '.') // the lid two columns short, so it never crawls out through the ledge wall into a shot
    only(ledges, shutIn('spider', 22, 11), room)
    const side = boxed('s', '#')
    put(side, 20, 11, '.') // a door in the left wall, below the height the spider crawls at, and no bee within a shot of it
    put(side, 20, 12, '.')
    only(side, shutIn('spider', 22, 11), room)
    const wide = boxed('s', '#')
    for (let row = 8; row <= 12; row++) put(wide, 20, row, '.') // the whole left wall gone and the lid two columns shorter:
    put(wide, 21, 8, '.') // it drops onto the box floor, out of every shot
    only(wide, shutIn('spider', 22, 11), room)
    run(wide, 16, 21, 8, '#') // the lid reaching out past it: it crawls out and drops to the floor
    expect(problemsOf(wide, room)).toEqual([])
    const under = boxed('s', '#')
    run(under, 21, 24, 13, '.') // no floor: it drops out of the box
    expect(problemsOf(under, room)).toEqual([])
  })

  /** The flier room with no box and a pit in its floor from `from` to `to`. */
  const pitted = (from: number, to: number): string[][] => {
    const grid = boxed('.', '.')
    run(grid, from, to, FLOOR_ROW, '.')
    return grid
  }
  /** A pit from column 12 out to the right wall, both bees on the floor left of it. */
  const pitToWall = (): string[][] => {
    const grid = pitted(12, ROUND_COLUMNS - 2)
    put(grid, 27, 24, '.')
    put(grid, 9, 24, '2')
    return grid
  }
  /** A spider at `col`, `row`, hanging from a block two wide two rows above it. */
  const hang = (grid: string[][], col: number, row: number): string[][] => {
    run(grid, col, col + 1, row - 2, '#')
    put(grid, col, row, 's')
    return grid
  }

  it('lets a spider over a wide pit out, as a bee at the edge of the pit catches it with a shot', () => {
    // The spider hangs over the pit's middle; its drop runs to the bottom of the screen.
    expect(problemsOf(hang(pitted(12, 19), 15, 16), room)).toEqual([])
    expect(problemsOf(hang(pitted(13, 18), 15, 16), room)).toEqual([])
  })

  /** A shelf the bees stand on (columns 1-11, top at row 16), a trench past
   *  its end down to the floor, and a platform beyond (columns 19-30, top at
   *  row 16) that no bee climbs to, with a spider at `col` sitting on it. */
  const shelf = (col: number): string[][] => {
    const grid = blank()
    for (let row = 16; row < FLOOR_ROW; row++) {
      run(grid, 1, 11, row, '#')
      run(grid, 19, ROUND_COLUMNS - 2, row, '#')
    }
    run(grid, 2, 6, 12, '=') // a ledge up toward the gathering point
    put(grid, 3, 15, '1')
    put(grid, 8, 15, '2')
    return hang(grid, col, 15)
  }
  const shelfRoom = { gather: { col: 4, row: 6 } }

  it('catches a spider with a shot from a running jump off the end of a span, SHOT_REACH_COLUMNS out', () => {
    // A spider crawls a column either side of its marker, so its nearest drop
    // is one column left of it: here the last column a shot from the shelf reaches.
    expect(problemsOf(shelf(12 + SHOT_REACH_COLUMNS), shelfRoom)).toEqual([])
    // The flier room's box with its whole left wall gone: the spider crawls to
    // the end of the lid and drops onto the box floor, where a bee that runs
    // off a stair, jumps and blows catches it.
    const open = boxed('s', '#')
    for (let row = 9; row <= 12; row++) put(open, 20, row, '.')
    expect(problemsOf(open, room)).toEqual([])
  })

  it('sweeps a shot as high as a bounce goes from a span that ends in a trampoline', () => {
    /** The bees on the floor, a ledge four rows up (columns 3-8) with `end`
     *  at its right end, a block standing on the floor past a trench (columns
     *  14-30, its top at row 14) that no bee climbs onto, a spider hanging on
     *  it at column 19, above every shot from a jump off the ledge, and
     *  stairs up the left wall to the gathering point. */
    const perch = (end: string): string[][] => {
      const grid = blank()
      put(grid, 3, 24, '1')
      put(grid, 10, 24, '2')
      run(grid, 3, 8, 21, '=')
      put(grid, 8, 21, end)
      for (let row = 14; row < FLOOR_ROW; row++) run(grid, 14, ROUND_COLUMNS - 2, row, '#')
      for (const step of [17, 13, 9]) run(grid, 1, 4, step, '=')
      return hang(grid, 19, 13)
    }
    const stairs = { gather: { col: 2, row: 5 } }
    // A bee bounces off the end, drifts past it and blows: the shot meets the spider.
    expect(problemsOf(perch('^'), stairs)).toEqual([])
    only(perch('='), shutIn('spider', 19, 13), stairs)
  })

  it('lets a shot into the room of a spider through an open side, never through a ledge', () => {
    const grid = boxed('s', '#')
    run(grid, 11, 16, 15, '=') // a ledge a bee drops to from the stairs, too far from the box to climb in
    put(grid, 20, 11, '.') // a door in the box's left wall, at the height of a jump from the ledge
    put(grid, 20, 12, '.')
    expect(problemsOf(grid, room)).toEqual([])
    put(grid, 20, 11, '=') // the door filled with ledges: a bee could pass them, a bubble cannot
    put(grid, 20, 12, '=')
    only(grid, shutIn('spider', 22, 11), room)
  })

  it('counts a bee falling into a pit over every column of it, below every shot', () => {
    /** A stub two rows tall at the pit's edge (a shot from the floor stops on
     *  it, a jump clears it) and a spider at `col` just over the pit's bottom. */
    const low = (col: number): string[][] => {
      const grid = pitToWall()
      put(grid, 13, 23, '#')
      put(grid, 13, 24, '#')
      return hang(grid, col, 24)
    }
    // A bee steers for as long as it falls, and comes back in at the top still
    // falling, so it can be over any column of the pit, out to the far wall.
    for (let col = 14; col <= ROUND_COLUMNS - 3; col++) expect(problemsOf(low(col), room), `column ${col}`).toEqual([])
  })

  it('counts a bee falling back in at the top over a pit, down to the first block it lands on', () => {
    /** A ledge at the top over columns 12-14, which is where a fall in at the
     *  top first lands, and a spider hanging over a ledge at row 12 that no
     *  bee climbs or drops to, out of every shot from the stairs. */
    const ledges = (grid: string[][]): string[][] => {
      run(grid, 12, 14, 3, '=')
      run(grid, 20, 25, 12, '=')
      return hang(grid, 22, 9)
    }
    // Over a pit, a bee falling in at the top steers onto the spider's ledge.
    expect(problemsOf(ledges(pitToWall()), room)).toEqual([])
    // Over a whole floor nothing falls in at the top.
    only(ledges(boxed('.', '.')), shutIn('spider', 22, 9), room)
  })

  it('lets a wasp that starts across a ledge through ledges, as it flies through one until it is clear of it', () => {
    const grid = boxed('.', '=')
    put(grid, 22, 13, 'w') // its body takes in the box's ledge floor at row 13
    expect(problemsOf(grid, room)).toEqual([])
  })

  it('lets a wasp that starts across a trampoline through, as across a ledge', () => {
    const grid = boxed('.', '=')
    put(grid, 22, 13, 'w')
    put(grid, 23, 13, '^') // under the right half of its body, the box's floor ledges either side
    expect(problemsOf(grid, room)).toEqual([])
  })

  it('lets a flier live in a box a bee can jump up into, and not once the box is closed underneath', () => {
    const grid = boxed('.', '.')
    run(grid, 20, 25, 17, '#') // a lid just above the top of a jump from the floor, walls down to row 20, open below
    for (let row = 18; row <= 20; row++) {
      put(grid, 20, row, '#')
      put(grid, 25, row, '#')
    }
    put(grid, 22, 19, 'w')
    expect(problemsOf(grid, room)).toEqual([])
    run(grid, 21, 24, 21, '#') // closed underneath: a jump from the floor stops at row 22
    only(grid, shutIn('wasp', 22, 19), room)
  })

  it('reads every pest as more than a tile across, as the flier flood assumes', () => {
    expect(ENEMY_WIDTH).toBeGreaterThan(TILE)
    expect(ENEMY_HEIGHT).toBeGreaterThan(TILE)
  })

  it('wants each honey drop within reach of a span a bee can reach', () => {
    // A '*' is itself air, so the "inside a block" rule cannot fire from a map;
    // reach is what a designer can get wrong.
    const reachable = bonusGrid()
    put(reachable, 16, 12, '*') // five rows above the span at row 17, inside its columns
    put(reachable, 9, 16, '*')  // three columns beyond the span at row 17
    expect(problemsOf(reachable, { kind: 'bonus' })).toEqual([])

    const wide = bonusGrid()
    put(wide, 8, 15, '*') // four columns beyond the span at 17, six rows above the ledge at 21
    only(wide, 'the honey drop at column 8, row 15 is out of every bee\'s reach', { kind: 'bonus' })

    const high = bonusGrid()
    put(high, 28, 2, '*') // seven rows above the nearest span
    only(high, 'the honey drop at column 28, row 2 is out of every bee\'s reach', { kind: 'bonus' })

    const island = bonusGrid()
    run(island, 26, 29, 5, '=') // near only to a span no bee reaches
    put(island, 27, 3, '*')
    only(island, 'the honey drop at column 27, row 3 is out of every bee\'s reach', { kind: 'bonus' })
  })

  it('wants a clear four-by-four space around the boss', () => {
    const cramped = bossGrid()
    put(cramped, 17, 6, '=') // the corner of its footprint: column 15 + 2, row 4 + 2
    expect(problemsOf(cramped, { kind: 'boss' })).toEqual([])  // a ledge is no obstacle

    const blocked = bossGrid()
    put(blocked, 17, 6, '#')
    only(blocked, 'the boss needs a clear four-by-four space around its @', { kind: 'boss' })

    const leftEdge = bossGrid()
    put(leftEdge, 14, 3, '#') // the opposite corner: column 15 - 1, row 4 - 1
    only(leftEdge, 'the boss needs a clear four-by-four space around its @', { kind: 'boss' })

    const outside = bossGrid()
    put(outside, 15, 4, '.')
    put(outside, 15, 0, '@') // its top row would be above the screen
    only(outside, 'the boss needs a clear four-by-four space around its @', { kind: 'boss' })

    const justInside = bossGrid()
    put(justInside, 18, 6, '#') // one column past its footprint
    put(justInside, 14, 7, '#') // one row below it
    expect(problemsOf(justInside, { kind: 'boss' })).toEqual([])
  })

  it('wants the gathering point near the top, in air, within reach of a span a bee can reach', () => {
    const bounds = 'the gathering point must sit in columns 1-30, rows 1-8'
    only(goodGrid(), bounds, { gather: { col: 0, row: 4 } })
    only(goodGrid(), bounds, { gather: { col: 31, row: 4 } })
    only(goodGrid(), bounds, { gather: { col: 16, row: 0 } })
    only(goodGrid(), bounds, { gather: { col: 16, row: 9 } })
    only(goodGrid(), bounds, { gather: { col: 16.5, row: 4 } })
    only(goodGrid(), bounds, { gather: undefined as unknown as RoundDefinition['gather'] })

    const solid = goodGrid()
    put(solid, 16, 5, '#')
    only(solid, 'the gathering point must be in air', { gather: { col: 16, row: 5 } })

    // Six rows above the span at row 9 is reachable; seven is not.
    expect(problemsOf(goodGrid(), { gather: { col: 16, row: 3 } })).toEqual([])
    const reach = 'the gathering point must be within a jump of somewhere a bee can stand, so its bubbles can be popped'
    only(goodGrid(), reach, { gather: { col: 16, row: 2 } })
    // Four columns beyond the span's ends is near enough; five is not.
    expect(problemsOf(goodGrid(), { gather: { col: 8, row: 4 } })).toEqual([])
    only(goodGrid(), reach, { gather: { col: 7, row: 4 } })
  })

  it('does not count a span no bee can reach toward the gathering point', () => {
    const grid = goodGrid()
    run(grid, 26, 29, 5, '=')
    only(grid, 'the gathering point must be within a jump of somewhere a bee can stand, so its bubbles can be popped', {
      gather: { col: 27, row: 2 },
    })
  })

  it('wants streams inside the walls and above the floor, going a known way', () => {
    only(goodGrid(), 'a stream has an unknown direction sideways', {
      streams: [{ col: 2, row: 2, width: 3, height: 3, direction: 'sideways' as 'up' }],
    })
    const inside = 'a stream must lie inside the walls, above the floor'
    only(goodGrid(), inside, { streams: [{ col: 0, row: 2, width: 3, height: 3, direction: 'up' }] })
    only(goodGrid(), inside, { streams: [{ col: 29, row: 2, width: 3, height: 3, direction: 'up' }] })
    only(goodGrid(), inside, { streams: [{ col: 2, row: 23, width: 3, height: 3, direction: 'up' }] })
    only(goodGrid(), inside, { streams: [{ col: 2, row: 2, width: 0, height: 3, direction: 'up' }] })
    only(goodGrid(), inside, { streams: [{ col: 2, row: 2, width: 2.5, height: 3, direction: 'up' }] })
    expect(problemsOf(goodGrid(), { streams: [{ col: 28, row: 22, width: 3, height: 3, direction: 'down' }] })).toEqual([])
  })

  it('wants a known special and a hurry of 10 to 120 seconds', () => {
    only(goodGrid(), 'unknown special lightning', { special: 'lightning' as RoundDefinition['special'] })
    only(goodGrid(), 'hurry must be 10 to 120 seconds', { hurry: 9.5 })
    only(goodGrid(), 'hurry must be 10 to 120 seconds', { hurry: 121 })
    only(goodGrid(), 'hurry must be 10 to 120 seconds', { hurry: Number.NaN })
  })

  it('still passes a round that says the stinger bubble\'s old word, spark, as it was written', () => {
    const round = definitionOf(goodGrid(), { special: 'spark' })
    expect(validateRound(round)).toEqual([])
    expect(round.special).toBe('spark')
  })
})

describe('specialKindOf', () => {
  it('reads each special as itself, the old spark as the stinger, and anything else as none', () => {
    for (const kind of SPECIAL_KINDS) expect(specialKindOf(kind)).toBe(kind)
    expect(SPECIAL_KINDS).toEqual(['honey', 'stinger', 'pollen'])
    expect(specialKindOf('spark')).toBe('stinger')
    for (const word of ['lightning', 'Spark', 'toString', 'constructor', '', undefined, null, 3]) {
      expect(specialKindOf(word), String(word)).toBeUndefined()
    }
  })
})

describe('the reach the spider check reads from the engine', () => {
  it('is how far a shot from a running jump goes past the end a bee leaves', () => {
    // The farthest a bee's centre hangs past the end of a span: its feet must
    // overlap the block by more than FOOT_INSET.
    const overhang = PLAYER_WIDTH / 2 - FOOT_INSET
    // It walks off, jumps as late as COYOTE_TIME allows, and goes out at
    // WALK_SPEED until it is back down at the height it left: up until
    // gravity stops it, then down, never faster than MAX_FALL_SPEED.
    const rise = JUMP_SPEED / GRAVITY
    const height = JUMP_SPEED ** 2 / (2 * GRAVITY)
    const speeding = MAX_FALL_SPEED / GRAVITY
    const fall = speeding + (height - MAX_FALL_SPEED ** 2 / (2 * GRAVITY)) / MAX_FALL_SPEED
    const drift = WALK_SPEED * (COYOTE_TIME + rise + fall)
    // From the mouth, a shot slows evenly to a float over SHOT_TIME, and it
    // catches a pest with its edge.
    const farthest = overhang + drift + MOUTH_REACH + SHOT_SPEED * SHOT_TIME / 2 + BUBBLE_RADIUS
    expect(SHOT_REACH_COLUMNS).toBe(Math.ceil(farthest / TILE))
  })
})

describe('the cells a parsed round hands the engine', () => {
  it('match the legend cell for cell', () => {
    const grid = goodGrid()
    const parsed = parseRound(definitionOf(grid))
    grid.forEach((line, row) => line.forEach((character, col) => {
      const expected: CellKind = cellKindOf(character)
      expect(parsed.cells[row][col]).toBe(expected)
    }))
  })
})

// ── trampolines ──────────────────────────────────────────────────────────

describe('the rows a jump and a bounce climb, read from the engine', () => {
  /** The highest the feet rise above where they left, stepped as the engine
   *  steps a bee: the speed is set, then each step gravity, then the move. */
  const apexOf = (speed: number): number => {
    let rise = 0
    for (let vy = -speed + GRAVITY * STEP; vy < 0; vy += GRAVITY * STEP) rise -= vy * STEP
    return rise
  }

  it('is four rows for a jump and six for a bounce off a trampoline, jump let go', () => {
    expect(apexOf(JUMP_SPEED)).toBeCloseTo(72.83, 2)
    expect(apexOf(TRAMPOLINE_SPEED)).toBeCloseTo(104.25, 2)
    expect(JUMP_ROWS).toBe(Math.floor(apexOf(JUMP_SPEED) / TILE))
    expect(TRAMPOLINE_ROWS).toBe(Math.floor(apexOf(TRAMPOLINE_SPEED) / TILE))
  })

  it('never sends a pest higher off a trampoline than a bee, so a bee follows wherever one lands', () => {
    expect(TRAMPOLINE_PEST_SPEED).toBeLessThanOrEqual(TRAMPOLINE_SPEED)
  })
})

describe('trampolines in a round', () => {
  const unreachable = (grid: string[][]): string[] => spanKeys(unreachableSpans(parseRound(definitionOf(grid))))

  /** The bees on the floor, a ledge four rows up (columns 3-8) with `end` at
   *  its right end, and a ledge `rows` rows above that one, just past the end. */
  const climb = (end: string, rows: number): string[][] => {
    const grid = blank()
    put(grid, 3, 24, '1')
    run(grid, 3, 8, 21, '=')
    put(grid, 8, 21, end)
    run(grid, 9, 14, 21 - rows, '=')
    return grid
  }

  it('counts a trampoline as part of the span it lies in', () => {
    const grid = goodGrid()
    put(grid, 7, 21, '^')
    expect(spanKeys(standableSpans(parseRound(definitionOf(grid)).cells))).toEqual(['9:12-19', '13:20-27', '17:12-19', '21:4-11', '25:1-30'])
  })

  it('reaches a ledge six rows above a trampoline, but not seven, and not six above a plain ledge', () => {
    expect(unreachable(climb('^', TRAMPOLINE_ROWS))).toEqual([])
    expect(unreachable(climb('^', TRAMPOLINE_ROWS + 1))).toEqual(['14:9-14'])
    expect(unreachable(climb('=', TRAMPOLINE_ROWS))).toEqual(['15:9-14'])
  })

  it('bounces a bee up from the trampoline columns only, two columns out as a jump goes', () => {
    const far = climb('=', TRAMPOLINE_ROWS)
    put(far, 6, 21, '^') // two columns short of the high ledge: still in reach
    expect(unreachable(far)).toEqual([])
    const farther = climb('=', TRAMPOLINE_ROWS)
    put(farther, 5, 21, '^') // three
    expect(unreachable(farther)).toEqual(['15:9-14'])
  })

  it('leaves a round whose trampoline is never needed as it was', () => {
    const grid = goodGrid()
    put(grid, 15, 17, '^')
    expect(problemsOf(grid)).toEqual([])
    expect(unreachable(grid)).toEqual(unreachable(goodGrid()))
  })
})

describe('trampoline rules in validateRound', () => {
  const only = (grid: string[][], message: string, extra: Partial<RoundDefinition> = {}): void => {
    expect(problemsOf(grid, extra)).toEqual([`test-1: ${message}`])
  }

  it('wants two rows of air above each trampoline, and none in the top row or the floor', () => {
    const lowRoof = goodGrid()
    run(lowRoof, 22, 23, 20, '^')
    put(lowRoof, 22, 18, '=') // a ledge two rows above one of the pair
    only(lowRoof, 'the trampoline at column 22, row 20 needs two rows of air above it to bounce into')

    const high = goodGrid()
    put(high, 9, 1, '^')
    only(high, 'the trampoline at column 9, row 1 needs two rows of air above it to bounce into')

    const top = goodGrid()
    put(top, 9, 0, '^')
    expect(problemsOf(top)).toEqual([
      'test-1: the top row must be open air between the walls',
      'test-1: the trampoline at column 9, row 0 needs two rows of air above it to bounce into',
    ])

    const floor = goodGrid()
    put(floor, 22, FLOOR_ROW, '^')
    only(floor, 'the floor row holds only #, = and . (pits)')
  })

  it('lets no bee and no ground pest start on a trampoline, where nothing rests', () => {
    const bee = goodGrid()
    put(bee, 3, 24, '.')
    put(bee, 4, 20, '1')
    put(bee, 5, 21, '^') // under the bee's right foot
    only(bee, 'the yellow bee must not start on a trampoline, where nothing rests')

    const ant = goodGrid()
    put(ant, 18, 24, '.')
    put(ant, 12, 16, 'a')
    put(ant, 13, 17, '^')
    only(ant, 'the ant at column 12, row 16 must not start on a trampoline, where nothing rests')
  })

  it('reaches a honey drop or a gem seven rows above a trampoline, three columns out, and no higher', () => {
    /** A gem room: a ledge four rows up with `end` at its right end, eight gems
     *  low over the floor, one more at `col`, `row`, and stairs up the right to
     *  the gathering point. */
    const room = (end: string, col: number, row: number): string[][] => {
      const grid = blank()
      put(grid, 3, 24, '1')
      run(grid, 3, 8, 21, '=')
      put(grid, 8, 21, end)
      run(grid, 12, 19, 22, '*')
      for (const step of [21, 17, 13, 9]) run(grid, 22, 29, step, '=')
      put(grid, col, row, '*')
      return grid
    }
    const gem = { kind: 'gem' as const, gather: { col: 25, row: 5 } }
    expect(problemsOf(room('^', 10, 21 - TRAMPOLINE_ROWS - 1), gem)).toEqual([])
    expect(problemsOf(room('^', 11, 21 - TRAMPOLINE_ROWS - 1), gem)).toEqual([])
    only(room('^', 12, 21 - TRAMPOLINE_ROWS - 1), 'the gem at column 12, row 14 is out of every bee\'s reach', gem)
    only(room('^', 10, 21 - TRAMPOLINE_ROWS - 2), 'the gem at column 10, row 13 is out of every bee\'s reach', gem)
    only(room('=', 10, 21 - TRAMPOLINE_ROWS - 1), 'the gem at column 10, row 14 is out of every bee\'s reach', gem)
    // A bonus room says honey drop.
    only(room('=', 10, 14), 'the honey drop at column 10, row 14 is out of every bee\'s reach', { ...gem, kind: 'bonus' })
  })

  it('lets a bee pop the gathering point eight rows above a trampoline', () => {
    const grid = blank()
    put(grid, 3, 24, '1')
    put(grid, 25, 24, 'a')
    for (const step of [21, 17, 13, 9]) run(grid, 22, 29, step, '=')
    const high = { gather: { col: 20, row: 1 } }
    only(grid, 'the gathering point must be within a jump of somewhere a bee can stand, so its bubbles can be popped', high)
    put(grid, 22, 9, '^')
    expect(problemsOf(grid, high)).toEqual([])
  })

  it('counts where a bounce carries a bee when a flier is shut in', () => {
    /** A cage of solid blocks over columns 18-25, rows 12-16, with a ledge for
     *  a floor that a wasp cannot pass, and a wasp in it: too high for a jump
     *  from the floor, and `under` on the two cells over the floor below it. */
    const cage = (under: string): string[][] => {
      const grid = blank()
      for (const step of [21, 17, 13, 9]) run(grid, 3, 8, step, '=')
      put(grid, 4, 24, '1')
      put(grid, 27, 24, '2')
      run(grid, 18, 25, 12, '#')
      for (let row = 13; row <= 16; row++) {
        put(grid, 18, row, '#')
        put(grid, 25, row, '#')
      }
      run(grid, 19, 24, 17, '=')
      put(grid, 21, 15, 'w')
      run(grid, 21, 22, 24, under)
      return grid
    }
    const room = { gather: { col: 6, row: 4 } }
    only(cage('.'), 'the wasp at column 21, row 15 is shut in where no bee can reach', room)
    expect(problemsOf(cage('^'), room)).toEqual([])
  })
})

// ── the giant hornet ─────────────────────────────────────────────────────

describe('the giant hornet in a round', () => {
  it('takes in as many cells as the engine makes its body, and the others two by two', () => {
    for (const kind of ENEMY_KINDS) {
      const width = kind === 'giant-hornet' ? GIANT_HORNET_WIDTH : ENEMY_WIDTH
      const height = kind === 'giant-hornet' ? GIANT_HORNET_HEIGHT : ENEMY_HEIGHT
      expect(pestCellsOf(kind), kind).toEqual({ columns: Math.ceil(width / TILE), rows: Math.ceil(height / TILE) })
    }
    expect(pestCellsOf('giant-hornet')).toEqual({ columns: 3, rows: 2 })
  })

  it('needs a row more to fly through a gap once it has moved, as a body two tiles high is then off the rows', () => {
    for (const kind of ENEMY_KINDS) {
      const width = kind === 'giant-hornet' ? GIANT_HORNET_WIDTH : ENEMY_WIDTH
      const height = kind === 'giant-hornet' ? GIANT_HORNET_HEIGHT : ENEMY_HEIGHT
      expect(pestPassageOf(kind), kind).toEqual({ columns: Math.floor(width / TILE) + 1, rows: Math.floor(height / TILE) + 1 })
    }
    expect(pestPassageOf('giant-hornet')).toEqual({ columns: 3, rows: 3 })
    expect(pestPassageOf('wasp')).toEqual(pestCellsOf('wasp'))
  })

  /** A box of solid blocks over columns 14-24, rows 3-11, whose one way out
   *  is a corridor `high` rows high along its floor, through its left wall
   *  and out to open air at column 7; stairs up the right to the gathering
   *  point, the bees on the floor at the far left (clear of the corridor's
   *  floor, which a hunter straight above a bee would hang on), a giant
   *  hornet in the box at column 19, row `row`. */
  const corridor = (high: number, row: number): string[][] => {
    const grid = blank()
    run(grid, 14, 24, 3, '#')
    run(grid, 14, 24, 11, '#')
    for (let wall = 3; wall <= 11; wall++) {
      put(grid, 14, wall, '#')
      put(grid, 24, wall, '#')
    }
    run(grid, 8, 14, 11, '#')
    run(grid, 8, 14, 10 - high, '#')
    for (let open = 11 - high; open <= 10; open++) run(grid, 8, 14, open, '.')
    for (const step of [21, 17, 13]) run(grid, 26, 30, step, '=')
    put(grid, 2, 24, '1')
    put(grid, 4, 24, '2')
    put(grid, 19, row, 'g')
    return grid
  }
  const steps = { gather: { col: 29, row: 8 } }
  /** Does the engine's giant hornet, hunting the bees at their starts from
   *  its marker, come to one of them within a minute? */
  const hornetMeetsBee = (grid: string[][]): boolean => {
    const round = definitionOf(grid, steps)
    const { world, players } = playedWorld(round)
    const [placement] = parseRound(round).enemies
    const hornet = createEnemy(world, placement.kind, (placement.col + 1) * TILE, (placement.row + 1) * TILE, placement.facing, { entering: false })
    for (let step = 0; step < 60 / STEP; step++) {
      updateEnemies(world, STEP)
      if (players.some(bee => boxesOverlap(bee.body, hornet.body))) return true
    }
    return false
  }

  it('is shut in behind a corridor two rows high once it has risen or fallen, and gets out of one three rows high', () => {
    expect(problemsOf(corridor(2, 5), steps)).toEqual(['test-1: the giant hornet at column 19, row 5 is shut in where no bee can reach'])
    expect(hornetMeetsBee(corridor(2, 5))).toBe(false)
    expect(problemsOf(corridor(3, 5), steps)).toEqual([])
    expect(hornetMeetsBee(corridor(3, 5))).toBe(true)
  })

  it('slides out along a corridor two rows high when it starts lined up with it', () => {
    expect(problemsOf(corridor(2, 10), steps)).toEqual([])
    expect(hornetMeetsBee(corridor(2, 10))).toBe(true)
  })

  it('starts clear of blocks across its whole body, which pokes a column past each side of a pair', () => {
    const grid = goodGrid()
    put(grid, 2, 5, 'g')
    expect(problemsOf(grid)).toEqual([])
    const wall = goodGrid()
    put(wall, 1, 5, 'g') // its left edge two units into the wall
    expect(problemsOf(wall)).toEqual(['test-1: the giant hornet at column 1, row 5 sits inside a block or off the screen'])
    const block = goodGrid()
    put(block, 14, 5, 'G')
    put(block, 16, 4, '#') // two columns right of its marker
    expect(problemsOf(block)).toEqual(['test-1: the giant hornet at column 14, row 5 sits inside a block or off the screen'])
  })

  /** A box of solid blocks over columns 20-25, rows 8-13, far out of every
   *  bee's jump, with a hole two columns wide in its floor and `pest` inside. */
  const holed = (pest: string): string[][] => {
    const grid = blank()
    for (const row of [21, 17, 13, 9]) run(grid, 3, 8, row, '=')
    put(grid, 4, 24, '1')
    put(grid, 27, 24, '2')
    run(grid, 20, 25, 8, '#')
    run(grid, 20, 25, 13, '#')
    for (let row = 9; row <= 12; row++) {
      put(grid, 20, row, '#')
      put(grid, 25, row, '#')
    }
    run(grid, 22, 23, 13, '.')
    put(grid, 22, 11, pest)
    return grid
  }
  const room = { gather: { col: 6, row: 4 } }

  it('flies like a moth, through ledges, but needs room for its wider body', () => {
    expect(problemsOf(holed('m'), room)).toEqual([])
    expect(problemsOf(holed('g'), room)).toEqual(['test-1: the giant hornet at column 22, row 11 is shut in where no bee can reach'])
    const wider = holed('g')
    put(wider, 21, 13, '.')
    expect(problemsOf(wider, room)).toEqual([])
    const ledged = holed('g')
    run(ledged, 21, 24, 13, '=') // its floor a ledge: a moth's way out, and the giant hornet's
    expect(problemsOf(ledged, room)).toEqual([])
  })
})

// ── gem rooms and weather ────────────────────────────────────────────────

describe('gem rooms and weather', () => {
  it('passes a gem room as it passes a bonus room: gems, no pests, one screen', () => {
    expect(problemsOf(bonusGrid(), { kind: 'gem' })).toEqual([])
    const busy = bonusGrid()
    put(busy, 3, 3, 'w')
    expect(problemsOf(busy, { kind: 'gem' })).toEqual(['test-1: a gem round holds no pests'])
  })

  it('knows gusts and storms, and nothing else', () => {
    expect(problemsOf(goodGrid(), { weather: 'gusts' })).toEqual([])
    expect(problemsOf(goodGrid(), { weather: 'storm' })).toEqual([])
    expect(problemsOf(goodGrid(), { weather: 'hail' as RoundDefinition['weather'] })).toEqual(['test-1: unknown weather hail'])
  })
})

// ── tall rounds ──────────────────────────────────────────────────────────

/** Wave 1's tallest round, three screens: the fixtures below were drawn for it. */
const TALL_ROWS = ROUND_ROWS * 3

/** A round `rows` rows high: a staircase of ledges four rows apart from the
 *  floor to the top, the bees and an ant on the floor. */
function tallGrid(rows: number = TALL_ROWS): string[][] {
  const grid = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: ROUND_COLUMNS }, (_, col) => (col === 0 || col === ROUND_COLUMNS - 1 || row === rows - 1 ? '#' : '.')))
  for (let row = rows - 5, step = 0; row >= 5; row -= 4, step++) run(grid, step % 2 ? 14 : 4, step % 2 ? 25 : 15, row, '=')
  put(grid, 3, rows - 2, '1')
  put(grid, 27, rows - 2, '2')
  put(grid, 18, rows - 2, 'A')
  return grid
}

/** A gathering point near the top of each screen (row 4 of the top one, the
 *  highest row a lower screen may use in each other), and a hurry. */
function tallSettings(rows: number = TALL_ROWS): Partial<RoundDefinition> {
  const gathers = Array.from({ length: Math.ceil(rows / ROUND_ROWS) }, (_, screen) =>
    ({ col: 16, row: screen * ROUND_ROWS + (screen ? GATHER_BAND_TOP_ROW : 4) }))
  return { gather: gathers[0], gathers, hurry: 90 }
}

describe('validateRound: tall rounds', () => {
  const tallProblems = (grid: string[][], extra: Partial<RoundDefinition> = {}): string[] =>
    problemsOf(grid, { ...tallSettings(grid.length), ...extra })
  const only = (grid: string[][], message: string, extra: Partial<RoundDefinition> = {}): void => {
    expect(tallProblems(grid, extra)).toEqual([`test-1: ${message}`])
  }

  it('passes a normal round of 78 rows, and of 52', () => {
    expect(tallProblems(tallGrid())).toEqual([])
    expect(tallProblems(tallGrid(52))).toEqual([])
  })

  it('wants at most 78 rows, and keeps its word for fewer than 26', () => {
    const rows = tallGrid(MAX_ROUND_ROWS).map(line => line.join(''))
    const tooTall = [rows[0], ...rows]
    expect(validateRound(definitionOf(tallGrid(), { ...tallSettings(), map: tooTall }))).toEqual(['test-1: the map needs at most 104 rows'])
    expect(validateRound(definitionOf(goodGrid(), { map: rows.slice(0, 25) }))).toEqual(['test-1: the map needs 26 rows'])
  })

  it('lets only a normal round be tall', () => {
    const empty = tallGrid()
    put(empty, 18, TALL_ROWS - 2, '.')
    const bonus = empty.map(line => [...line])
    run(bonus, 4, 11, TALL_ROWS - 3, '*')
    only(bonus, 'only a normal round may be taller than 26 rows', { kind: 'bonus' })
    only(bonus, 'only a normal round may be taller than 26 rows', { kind: 'gem' })
    const boss = empty.map(line => [...line])
    put(boss, 20, 70, '@')
    only(boss, 'only a normal round may be taller than 26 rows', { kind: 'boss' })
  })

  it('wants a solid floor, with no pits', () => {
    const pit = tallGrid()
    run(pit, 8, 9, TALL_ROWS - 1, '.') // under a ledge, two wide: a fine pit on one screen
    only(pit, 'the floor of a tall round is solid (#) from wall to wall: it has no pits')
    const ledge = tallGrid()
    run(ledge, 8, 9, TALL_ROWS - 1, '=')
    only(ledge, 'the floor of a tall round is solid (#) from wall to wall: it has no pits')
    // The floor is the last row, whatever the height: a trampoline there is read as one in the floor.
    const bouncy = tallGrid()
    put(bouncy, 22, TALL_ROWS - 1, '^')
    only(bouncy, 'the floor row holds only #, = and . (pits)')
  })

  it('starts the bees on the bottom screen', () => {
    const grid = tallGrid()
    put(grid, 3, TALL_ROWS - 2, '.')
    put(grid, 16, 4, '1') // on the top ledge
    only(grid, 'the yellow bee must start on the bottom screen of a tall round')
    put(grid, 16, 4, '.')
    put(grid, 6, TALL_ROWS - 6, '1') // on the lowest ledge, the bottom screen still
    expect(tallProblems(grid)).toEqual([])
  })

  it('wants a hurry of 60 to 120 seconds, given', () => {
    only(tallGrid(), 'a tall round needs a hurry of 60 to 120 seconds', { hurry: undefined })
    only(tallGrid(), 'a tall round needs a hurry of 60 to 120 seconds', { hurry: 59 })
    expect(tallProblems(tallGrid(), { hurry: 60 })).toEqual([])
    only(tallGrid(), 'hurry must be 10 to 120 seconds', { hurry: 121 })
  })

  it('wants a gathering point near the top of each screen, the first of them its gathering point', () => {
    const settings = tallSettings()
    const [top, middle, bottom] = settings.gathers!
    only(tallGrid(), 'a tall round needs gathers: a gathering point for each screen, top first', { gathers: undefined })
    only(tallGrid(), 'gathers holds a gathering point for each screen, top first: 3 for this map', { gathers: [top, middle] })
    only(tallGrid(), 'the first of gathers must be the gathering point (gather)', { gathers: [{ col: 15, row: 4 }, middle, bottom] })
    only(tallGrid(), 'the gathering point of screen 2 must sit in columns 1-30, rows 31-34', { gathers: [top, { col: 16, row: 35 }, bottom] })
    only(tallGrid(), 'the gathering point of screen 3 must sit in columns 1-30, rows 57-60', { gathers: [top, middle, { col: 31, row: 57 }] })
    only(tallGrid(), 'the gathering point of screen 3 must sit in columns 1-30, rows 57-60', { gathers: [top, middle, null as unknown as GridPoint] })
    only(tallGrid(), 'the gathering point of screen 2 must be in air', { gathers: [top, { col: 8, row: 33 }, bottom] })
    const reach = 'the gathering point of screen 3 must be within a jump of somewhere a bee can stand, so its bubbles can be popped'
    only(tallGrid(), reach, { gathers: [top, middle, { col: 30, row: 57 }] })
  })

  it('holds a lower screen\'s gathering point to rows 5-8 of its screen, clear of the screen above', () => {
    const [top, middle, bottom] = tallSettings().gathers!
    expect(middle.row).toBe(ROUND_ROWS + GATHER_BAND_TOP_ROW)
    expect(tallProblems(tallGrid())).toEqual([])
    // A row higher, a full cluster of bubbles would spill over into the screen above.
    only(tallGrid(), 'the gathering point of screen 2 must sit in columns 1-30, rows 31-34', { gathers: [top, { col: 16, row: 30 }, bottom] })
    only(tallGrid(), 'the gathering point of screen 3 must sit in columns 1-30, rows 57-60', { gathers: [top, middle, { col: 16, row: 53 }] })
  })

  it('says plainly when the map leaves its last screen no room for a gathering point above the floor', () => {
    only(tallGrid(27), 'a 27-row map leaves its last screen no room for a gathering point above the floor: give it 26 rows, or 33 or more')
    only(tallGrid(32), 'a 32-row map leaves its last screen no room for a gathering point above the floor: give it 26 rows, or 33 or more')
    expect(tallProblems(tallGrid(33))).toEqual([])
    only(tallGrid(58), 'a 58-row map leaves its last screen no room for a gathering point above the floor: give it 52 rows, or 59 or more')
    expect(tallProblems(tallGrid(59))).toEqual([])
    // Said once, with or without the screen's point.
    only(tallGrid(27), 'a 27-row map leaves its last screen no room for a gathering point above the floor: give it 26 rows, or 33 or more', {
      gathers: [{ col: 16, row: 4 }, { col: 16, row: 25 }],
    })
  })

  it('takes gathers on one screen too, when it holds just the gathering point', () => {
    expect(problemsOf(goodGrid(), { gathers: [{ col: 16, row: 5 }] })).toEqual([])
    expect(problemsOf(goodGrid(), { gathers: [{ col: 16, row: 5 }, { col: 16, row: 30 }] }))
      .toEqual(['test-1: gathers holds a gathering point for each screen, top first: 1 for this map'])
  })

  it('reads reach from the floor of a tall round: four rows up, never five', () => {
    const rows = TALL_ROWS
    const grid = Array.from({ length: rows }, (_, row) =>
      Array.from({ length: ROUND_COLUMNS }, (_, col) => (col === 0 || col === ROUND_COLUMNS - 1 || row === rows - 1 ? '#' : '.')))
    put(grid, 3, rows - 2, '1')
    run(grid, 3, 8, rows - 5, '=')
    run(grid, 3, 8, rows - 9, '=')
    run(grid, 3, 8, rows - 14, '=') // five rows above the last
    expect(spanKeys(unreachableSpans(parseRound(definitionOf(grid))))).toEqual([`${rows - 14}:3-8`])
  })

  /** A shaft two columns wide down the right side, walled in solid from row
   *  43 to row 69 and capped at row 43, open at the bottom: out of every
   *  jump and every shot, with `pest` hanging under its cap. */
  const shaft = (pest: string): string[][] => {
    const grid = tallGrid()
    for (let row = 43; row <= 69; row++) {
      put(grid, 27, row, '#')
      put(grid, 30, row, '#')
    }
    run(grid, 28, 29, 43, '#')
    put(grid, 28, 45, pest)
    return grid
  }

  it('lets a wasp and a spider come down a shaft to the bees, low in a tall round', () => {
    expect(tallProblems(shaft('w'))).toEqual([])
    expect(tallProblems(shaft('s'))).toEqual([])
  })

  it('takes a stream anywhere above the floor of a tall round', () => {
    expect(tallProblems(tallGrid(), { streams: [{ col: 2, row: 70, width: 3, height: 7, direction: 'up' }] })).toEqual([])
    only(tallGrid(), 'a stream must lie inside the walls, above the floor', {
      streams: [{ col: 2, row: 70, width: 3, height: 8, direction: 'up' }],
    })
  })
})

// ── wave 3: four screens, bosses, holds, goal climbs ─────────────────────

describe('the round format, wave 3', () => {
  it('lets a round climb four screens, and names its screens', () => {
    expect(MAX_ROUND_ROWS).toBe(104)
    expect([bandOfRow(0), bandOfRow(25), bandOfRow(26), bandOfRow(103)]).toEqual([0, 0, 1, 3])
    const four = definitionOf(tallGrid(MAX_ROUND_ROWS), tallSettings(MAX_ROUND_ROWS))
    expect(parseRound(four).cells).toHaveLength(104)
    expect(validateRound(four).filter(problem => /rows/.test(problem))).toEqual([])
  })

  it('names eight bosses and four goals, and leaves the maze out of the kinds a map may be', () => {
    expect(BOSS_KINDS).toHaveLength(8)
    expect(GOAL_KINDS).toEqual(['keys', 'levers', 'tide', 'carry'])
    expect(ROUND_KINDS).not.toContain('maze')
  })

  it('lets only a boss round name a boss, and only a known one', () => {
    expect(problemsOf(bossGrid(), { kind: 'boss', bossKind: 'mantis' })).toEqual([])
    expect(problemsOf(bossGrid(), { kind: 'boss', bossKind: 'heron' as never })).toEqual(['test-1: unknown boss heron'])
    expect(problemsOf(goodGrid(), { bossKind: 'mantis' })).toEqual(['test-1: only a boss round names a boss'])
  })

  it('holds a normal round\'s pests 1 to 3 times longer, and no other round\'s', () => {
    expect(HOLD_RANGE_MAX).toBe(3)
    expect(problemsOf(goodGrid(), { hold: 1 })).toEqual([])
    expect(problemsOf(goodGrid(), { hold: 2.5 })).toEqual([])
    expect(problemsOf(goodGrid(), { hold: 0.5 })).toEqual(['test-1: hold must be 1 to 3'])
    expect(problemsOf(goodGrid(), { hold: 4 })).toEqual(['test-1: hold must be 1 to 3'])
    expect(problemsOf(goodGrid(), { hold: Number.NaN })).toEqual(['test-1: hold must be 1 to 3'])
    expect(problemsOf(bonusGrid(), { kind: 'bonus', hold: 2 })).toEqual(['test-1: only a normal round holds its pests longer'])
  })

  it('reads a wax gate as a wall and the other goal marks as air', () => {
    expect(cellKindOf('%')).toBe('solid')
    for (const marker of ['D', '+', '!', 'J']) expect(cellKindOf(marker)).toBe('air')
  })
})

describe('goal climbs', () => {
  const ROWS = ROUND_ROWS * 2
  /** Two screens of staircase with the hive door on the top ledge (row 7, columns 4-15). */
  const climbGrid = (): string[][] => {
    const grid = tallGrid(ROWS)
    put(grid, 5, 6, 'D')
    return grid
  }
  const climbProblems = (grid: string[][], extra: Partial<RoundDefinition>): string[] =>
    problemsOf(grid, { ...tallSettings(ROWS), ...extra })
  const keysGrid = (): string[][] => {
    const grid = climbGrid()
    put(grid, 5, 46, '+')
    put(grid, 20, 42, '+')
    put(grid, 6, 38, '+')
    return grid
  }

  it('lays out a keys climb, and passes it with every key in reach', () => {
    const grid = keysGrid()
    const parsed = parseRound(definitionOf(grid, { goal: 'keys' }))
    expect(parsed.climb).toEqual({
      goal: 'keys', door: { col: 5, row: 6 }, keys: [{ col: 6, row: 38 }, { col: 20, row: 42 }, { col: 5, row: 46 }],
      levers: [], gates: [], jar: null,
    })
    expect(parseRound(definitionOf(grid)).climb).toBeNull()
    expect(climbProblems(grid, { goal: 'keys' })).toEqual([])
  })

  it('wants a goal only on a tall normal round, and a known goal', () => {
    expect(problemsOf(goodGrid(), { goal: 'keys' })).toEqual(['test-1: only a tall normal round has a goal'])
    expect(climbProblems(keysGrid(), { goal: 'race' as never })).toContain('test-1: unknown goal race')
  })

  it('wants one hive door in the top screen', () => {
    const low = keysGrid()
    put(low, 5, 6, '.')
    put(low, 20, 42 - 4, 'D')
    expect(climbProblems(low, { goal: 'keys' })).toEqual(['test-1: a goal climb needs one hive door (D), in its top screen'])
    expect(climbProblems(goodGridTall(), {})).toEqual(['test-1: D belongs only in a goal climb'])
  })

  it(`wants ${CLIMB_KEYS_MIN} to 6 pollen keys, each in reach`, () => {
    const few = keysGrid()
    put(few, 6, 38, '.')
    expect(climbProblems(few, { goal: 'keys' })).toEqual(['test-1: a keys climb needs 3 to 6 pollen keys (+)'])
    const high = keysGrid()
    put(high, 6, 38, '.')
    put(high, 20, 2, '+')
    expect(climbProblems(high, { goal: 'keys' })).toEqual(['test-1: the pollen key at row 2, column 20 cannot be reached'])
    expect(climbProblems(keysGrid(), { goal: 'carry' })).toContain('test-1: + belongs only in a keys climb')
  })

  it('reads a levers climb to a fixed point: a lever reached opens its screen\'s gates', () => {
    const grid = climbGrid()
    run(grid, 1, 30, 8, '%') // a wax ceiling under the door's ledge
    put(grid, 20, 10, '!') // on the ledge at row 11, under the ceiling
    expect(climbProblems(grid, { goal: 'levers' })).toEqual([])
    const shut = climbGrid()
    run(shut, 1, 30, 8, '%')
    put(shut, 8, 6, '!') // above the ceiling, beside the door
    expect(climbProblems(shut, { goal: 'levers' })).toEqual([
      'test-1: the lever at row 6, column 8 cannot be reached before its gates open',
      'test-1: the hive door cannot be reached',
      'test-1: the gathering point must be within a jump of somewhere a bee can stand, so its bubbles can be popped',
    ])
    const elsewhere = climbGrid()
    put(elsewhere, 15, 47, '%')
    put(elsewhere, 8, 6, '!')
    expect(climbProblems(elsewhere, { goal: 'levers' }))
      .toEqual(['test-1: a levers climb needs a wax gate (%), and a lever (!) in every screen with a gate'])
  })

  it('wants one royal jelly in the bottom screen, in reach, for a carry climb', () => {
    const grid = climbGrid()
    put(grid, 5, 46, 'J')
    expect(climbProblems(grid, { goal: 'carry' })).toEqual([])
    const high = climbGrid()
    put(high, 5, 22, 'J')
    expect(climbProblems(high, { goal: 'carry' })).toEqual(['test-1: a carry climb needs one royal jelly (J), in its bottom screen'])
  })

  it('lets a goal climb leave its hurry out', () => {
    expect(climbProblems(keysGrid(), { goal: 'keys', hurry: undefined })).toEqual([])
    expect(climbProblems(tallGrid(ROWS), { hurry: undefined })).toEqual(['test-1: a tall round needs a hurry of 60 to 120 seconds'])
  })

  /** A tall round with a stray door and no goal. */
  function goodGridTall(): string[][] {
    return climbGrid()
  }
})

describe('spanRoute and hopOf', () => {
  it('walks the staircase of the good round up, one hop at a time', () => {
    const cells = parseRound(definitionOf(goodGrid())).cells
    const spans = standableSpans(cells)
    const floor = spans.find(span => span.row === 25)!
    const top = spans.find(span => span.row === 9)!
    const route = spanRoute(cells, floor, top)!
    expect(spanKeys(route)).toEqual(['25:1-30', '21:4-11', '17:12-19', '13:20-27', '9:12-19'])
    expect(route[0]).toEqual(floor)
    expect(route[route.length - 1]).toEqual(top)
    for (let step = 1; step < route.length; step++) {
      const hop = hopOf(cells, route[step - 1], route[step])!
      expect(hop).not.toBeNull()
      expect(hop.rows > 0).toBe(route[step].row < route[step - 1].row)
    }
    expect(hopOf(cells, floor, top)).toBeNull()
    expect(hopOf(cells, top, floor)).toEqual({ ...top, rows: 0 })
  })

  it('finds no route to a span no bee reaches', () => {
    const grid = goodGrid()
    run(grid, 3, 8, 2, '=')
    const cells = parseRound(definitionOf(grid)).cells
    const spans = standableSpans(cells)
    expect(spanRoute(cells, spans.find(span => span.row === 25)!, spans.find(span => span.row === 2)!)).toBeNull()
  })
})
