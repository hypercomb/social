// games/bubble/rounds/played.spec.ts
//
// The played checks themselves (played.test.ts): a bounce off a trampoline
// is a move of its own, a trampoline a bee cannot leave is found, a gem room
// is checked for its gems, and a tall round is checked down its whole height,
// each screen against its own gathering point, in still air with a tap bee.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition } from './round-format.js'
import { ROUND_COLUMNS, ROUND_ROWS } from './round-format.js'
import { PLAYED_TIMEOUT, playedChecksOf, playedWorld, type PlayedCheck } from './played.test.js'

const SURFACES = 'a bee can walk, jump or drop to every surface it could stand on'
const EVERYWHERE = 'from either start a bee can get everywhere, and back again'
const GATHER = 'a bee can touch the gathering point, so its bubbles can be popped'
const FLOATS = 'a bubble let go anywhere in the open floats to the gathering point'
const REACH = 'a bubble let go anywhere in the open gathers or comes within reach, and never stops out of reach'

/** A map `rows` high: walls, a solid floor, the bees on it, and `paint`. */
function mapOf(rows: number, paint: (cells: string[][]) => void): string[] {
  const cells: string[][] = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: ROUND_COLUMNS }, (_, col) => (col === 0 || col === ROUND_COLUMNS - 1 || row === rows - 1 ? '#' : '.')))
  cells[rows - 2][3] = '1'
  cells[rows - 2][27] = '2'
  paint(cells)
  return cells.map(row => row.join(''))
}
const run = (cells: string[][], from: number, to: number, row: number, cell: string): void => {
  for (let col = from; col <= to; col++) cells[row][col] = cell
}
const roundOf = (id: string, map: string[], extra: Partial<RoundDefinition> = {}): RoundDefinition =>
  ({ id: `test-played-${id}`, name: 'Played', world: 'meadow', kind: 'normal', map, gather: { col: 6, row: 17 }, ...extra })
const checkOf = (round: RoundDefinition, title: string, bubbles: 'gathers' | 'reach' = 'gathers'): PlayedCheck => {
  const found = playedChecksOf(round, { bubbles }).find(check => check.title === title)
  if (!found) throw new Error(`${round.id} has no check "${title}"`)
  return found
}
/** What a check found wrong: the list its failing assertion was handed, or
 *  null when it passed. */
const foundBy = (check: PlayedCheck): unknown => {
  try {
    check.run()
  } catch (error) {
    return (error as { actual?: unknown }).actual ?? error
  }
  return null
}

describe('played checks: trampolines', () => {
  /** A ledge four rows up (columns 4-11) with a trampoline at its right end
   *  (columns 12-13), and a ledge at `row` just past it: six rows above the
   *  trampoline is a bounce, seven is out of reach. */
  const bounceUp = (row: number): RoundDefinition => roundOf(`bounce-${row}`, mapOf(ROUND_ROWS, cells => {
    run(cells, 4, 11, 21, '=')
    run(cells, 12, 13, 21, '^')
    run(cells, 14, 18, row, '=')
  }))

  it('takes a bee up a bounce to a ledge six rows above the trampoline, and back down', () => {
    const round = bounceUp(15)
    expect(() => checkOf(round, SURFACES).run()).not.toThrow()
    expect(() => checkOf(round, EVERYWHERE).run()).not.toThrow()
  }, PLAYED_TIMEOUT)

  it('finds no way up to a ledge seven rows above it', () => {
    expect(() => checkOf(bounceUp(14), SURFACES).run()).toThrow(/row 14, columns 14-18/)
  }, PLAYED_TIMEOUT)

  it('names a trampoline at the bottom of a well, which a bee bounces in for ever', () => {
    // Stairs up the left to a ledge at row 13, the top of a well's left wall a
    // row below its end, and the well: columns 10-11, walls from row 14 to 20,
    // and a trampoline under them that bounces a bee six rows, not seven.
    // The floor runs on under the well.
    const round = roundOf('well', mapOf(ROUND_ROWS, cells => {
      run(cells, 2, 7, 21, '=')
      run(cells, 2, 7, 17, '=')
      run(cells, 2, 8, 13, '=')
      for (let row = 14; row <= 20; row++) {
        cells[row][9] = '#'
        cells[row][12] = '#'
      }
      run(cells, 10, 11, 21, '^')
    }))
    const lost = foundBy(checkOf(round, EVERYWHERE)) as string[]
    expect(lost.length).toBeGreaterThan(0)
    expect(lost.every(place => /^the trampoline at row 21, column 1[01]$/.test(place)), lost.join('; ')).toBe(true)
  }, PLAYED_TIMEOUT)
})

describe('played checks: treat rooms', () => {
  /** Eight treats low over the floor, and one more at `high` when given. */
  const treatRoom = (kind: RoundDefinition['kind'], high?: { col: number; row: number }): RoundDefinition =>
    roundOf(`${kind}-${high ? 'high' : 'low'}`, mapOf(ROUND_ROWS, cells => {
      run(cells, 6, 13, 23, '*')
      if (high) cells[high.row][high.col] = '*'
    }), { kind })

  it('checks every gem in a gem room and every honey drop in a bonus room, and none elsewhere', () => {
    const titles = (round: RoundDefinition): string[] => playedChecksOf(round, { bubbles: 'gathers' }).map(check => check.title)
    expect(titles(treatRoom('gem'))).toContain('a bee can touch every gem')
    expect(titles(treatRoom('gem'))).not.toContain('a bee can touch every honey drop')
    expect(titles(treatRoom('bonus'))).toContain('a bee can touch every honey drop')
    const normal = titles(roundOf('plain', mapOf(ROUND_ROWS, () => undefined)))
    expect(normal.filter(title => title.startsWith('a bee can touch every'))).toEqual([])
  })

  it('says which gem no bee can touch', () => {
    expect(() => checkOf(treatRoom('gem'), 'a bee can touch every gem').run()).not.toThrow()
    expect(() => checkOf(treatRoom('gem', { col: 20, row: 5 }), 'a bee can touch every gem').run()).toThrow(/20,5/)
  }, PLAYED_TIMEOUT)
})

describe('played checks: tall rounds', () => {
  const tallSettings = { gather: { col: 16, row: 4 }, gathers: [{ col: 16, row: 4 }, { col: 16, row: 30 }], hurry: 90 }

  it('gives a tall round time for each screen, and always checks its bubbles for reach', () => {
    const tall = roundOf('tall-time', mapOf(52, () => undefined), tallSettings)
    const checks = playedChecksOf(tall, { bubbles: 'gathers' })
    expect(checks.map(check => check.title)).toContain(REACH)
    expect(checks.map(check => check.title)).not.toContain(FLOATS)
    expect(checks.every(check => check.timeout === PLAYED_TIMEOUT * 2)).toBe(true)
    const one = playedChecksOf(roundOf('one-time', mapOf(ROUND_ROWS, () => undefined)), { bubbles: 'gathers' })
    expect(one.map(check => check.title)).toContain(FLOATS)
    expect(one.every(check => check.timeout === PLAYED_TIMEOUT)).toBe(true)
  })

  it('wants a bee to touch every screen\'s gathering point', () => {
    // The bees on a ledge near the top, the second screen's point sealed in a box.
    const map = mapOf(52, cells => {
      cells[50][3] = '.'
      cells[50][27] = '.'
      run(cells, 10, 20, 8, '=')
      cells[7][11] = '1'
      cells[7][19] = '2'
      for (let row = 28; row <= 32; row++) run(cells, 14, 18, row, row === 28 || row === 32 ? '#' : '.')
      for (let row = 29; row <= 31; row++) {
        cells[row][14] = '#'
        cells[row][18] = '#'
      }
    })
    expect(foundBy(checkOf(roundOf('tall-gathers', map, tallSettings), GATHER))).toEqual(['16,30'])
  }, PLAYED_TIMEOUT * 2)

  it('lets go a bubble on every row of a tall round, and finds the ones stopped out of reach on the second screen', () => {
    // A cup hung open side down at rows 38-44, right of the second screen's
    // gathering point: bubbles let go in it rise into it and stop, far above
    // any jump from the floor, and so do those beside it that home in level
    // with the point and meet its outer wall. The points sit mid-screen, so
    // every other bubble gathers within its life.
    const map = mapOf(52, cells => {
      run(cells, 20, 27, 38, '#')
      for (let row = 39; row <= 44; row++) {
        cells[row][20] = '#'
        cells[row][27] = '#'
      }
    })
    const settings = { gather: { col: 16, row: 12 }, gathers: [{ col: 16, row: 12 }, { col: 16, row: 38 }], hurry: 90 }
    const lost = foundBy(checkOf(roundOf('tall-cup', map, settings), REACH)) as string[]
    const startOf = (cell: string): { col: number; row: number } => {
      const [col, row] = cell.split(' ')[0].split(',').map(Number)
      return { col, row }
    }
    expect(lost.map(startOf)).toContainEqual({ col: 23, row: 42 })
    expect(lost.filter(cell => startOf(cell).row < ROUND_ROWS || startOf(cell).col < 21)).toEqual([])
  }, PLAYED_TIMEOUT * 2)
})

describe('the world the played checks play', () => {
  it('is in still air, with bees that only tap jump', () => {
    const { world, players } = playedWorld(roundOf('storm', mapOf(ROUND_ROWS, () => undefined), { weather: 'storm' }))
    expect(world.weather.kind).toBeNull()
    expect(world.definition.weather).toBeUndefined()
    expect(players.map(player => player.settings.switches['high-jump'])).toEqual([false, false])
  })
})
