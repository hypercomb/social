// games/bubble/engine/terrain.spec.ts
//
// The blocks and how bodies move against them, pushed at the places a grid
// goes wrong: cell boundaries, the foot and row insets, ledges against
// solids, the lid, pits and wrap, long moves that could tunnel, and inputs
// that are not numbers at all. Then tall rounds (up to three screens, never
// wrapping) and trampolines (met like ledges, never a resting spot).

import { describe, expect, it } from 'vitest'
import type { CellKind, RoundDefinition } from '../rounds/round-format.js'
import { FLOOR_ROW, MAX_ROUND_ROWS, ROUND_COLUMNS, ROUND_ROWS, parseRound } from '../rounds/round-format.js'
import { BUBBLE_RADIUS, ENEMY_HEIGHT, ENEMY_WIDTH, FOOT_INSET, PLAYER_HEIGHT, PLAYER_WIDTH, TILE, WORLD_HEIGHT, WORLD_WIDTH } from './constants.js'
import { Terrain } from './terrain.js'
import type { Box } from './types.js'

type Cells = CellKind[][]

function air(): Cells {
  return Array.from({ length: ROUND_ROWS }, () => Array.from({ length: ROUND_COLUMNS }, (): CellKind => 'air'))
}

/** Side walls and a solid floor, like every real round. */
function walled(): Cells {
  const cells = air()
  for (let row = 0; row < ROUND_ROWS; row++) {
    cells[row][0] = 'solid'
    cells[row][ROUND_COLUMNS - 1] = 'solid'
  }
  for (let col = 0; col < ROUND_COLUMNS; col++) cells[FLOOR_ROW][col] = 'solid'
  return cells
}

function fill(cells: Cells, kind: CellKind, fromCol: number, toCol: number, fromRow: number, toRow = fromRow): Cells {
  for (let row = fromRow; row <= toRow; row++) {
    for (let col = fromCol; col <= toCol; col++) cells[row][col] = kind
  }
  return cells
}

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })

const FLOOR_TOP = FLOOR_ROW * TILE

// ── cells ────────────────────────────────────────────────────────────────

describe('Terrain cells', () => {
  it('needs 26 rows of 32 cells', () => {
    expect(() => new Terrain(air().slice(1))).toThrow(/26 rows of 32/)
    const narrow = air()
    narrow[3] = narrow[3].slice(1)
    expect(() => new Terrain(narrow)).toThrow(/26 rows of 32/)
  })

  it('reads the cells of a parsed round', () => {
    const map = Array.from({ length: ROUND_ROWS }, (_, row) =>
      row === FLOOR_ROW ? '#'.repeat(ROUND_COLUMNS) : `#${'.'.repeat(ROUND_COLUMNS - 2)}#`)
    map[12] = `#....==${'.'.repeat(ROUND_COLUMNS - 8)}#`
    const definition: RoundDefinition = { id: 'cells-1', name: 'Cells', world: 'meadow', kind: 'normal', map, gather: { col: 5, row: 5 } }
    const terrain = Terrain.of(parseRound(definition))
    expect(terrain.isLedge(5, 12)).toBe(true)
    expect(terrain.isLedge(6, 12)).toBe(true)
    expect(terrain.isBlock(7, 12)).toBe(false)
    expect(terrain.isSolid(0, 12)).toBe(true)
    expect(terrain.isSolid(9, FLOOR_ROW)).toBe(true)
    expect([terrain.columns, terrain.rows]).toEqual([ROUND_COLUMNS, ROUND_ROWS])
  })

  it('is solid past the side edges at every height, and air above the top and below the floor', () => {
    const terrain = new Terrain(air())
    for (const row of [-40, -1, 0, 12, FLOOR_ROW, ROUND_ROWS, 90]) {
      expect(terrain.cell(-1, row), `row ${row}`).toBe('solid')
      expect(terrain.cell(ROUND_COLUMNS, row), `row ${row}`).toBe('solid')
    }
    expect(terrain.cell(5, -1)).toBe('air')
    expect(terrain.cell(5, ROUND_ROWS)).toBe('air')
    expect(terrain.cell(-1, -1)).toBe('solid') // past the side wins over above the top
  })

  it('tells solids, ledges and air apart', () => {
    const terrain = new Terrain(fill(fill(air(), 'solid', 3, 3, 4), 'ledge', 4, 4, 4))
    expect([terrain.isSolid(3, 4), terrain.isLedge(3, 4), terrain.isBlock(3, 4)]).toEqual([true, false, true])
    expect([terrain.isSolid(4, 4), terrain.isLedge(4, 4), terrain.isBlock(4, 4)]).toEqual([false, true, true])
    expect([terrain.isSolid(5, 4), terrain.isLedge(5, 4), terrain.isBlock(5, 4)]).toEqual([false, false, false])
  })

  it('reads a NaN or fractional cell without throwing, so a body knocked to NaN cannot crash a step', () => {
    const terrain = new Terrain(fill(walled(), 'ledge', 2, 2, 5))
    expect(terrain.cell(Number.NaN, 5)).toBe('solid')
    expect(terrain.cell(2, Number.NaN)).toBe('air')
    expect(terrain.cell(2.7, 5.2)).toBe('ledge')
    const lost = (): Box => box(30, Number.NaN, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(() => terrain.moveY(lost(), -5)).not.toThrow()
    expect(() => terrain.moveY(lost(), 5)).not.toThrow()
    expect(() => terrain.moveX(lost(), 5)).not.toThrow()
    expect(() => terrain.edgeAhead(lost(), 1)).not.toThrow()
    expect(() => terrain.wallAhead(lost(), 1)).not.toThrow()
    expect(() => terrain.ledgeAbove(lost(), 4)).not.toThrow()
    expect(() => terrain.standsOnBlock(lost())).not.toThrow()
    expect(() => terrain.circleBlocked(30, Number.NaN, BUBBLE_RADIUS)).not.toThrow()
  })

  it('maps coordinates to cells by flooring, negatives included', () => {
    const terrain = new Terrain(air())
    expect(terrain.columnOf(0)).toBe(0)
    expect(terrain.columnOf(15.999)).toBe(0)
    expect(terrain.columnOf(16)).toBe(1)
    expect(terrain.columnOf(-0.001)).toBe(-1)
    expect(terrain.rowOf(-16)).toBe(-1)
    expect(terrain.rowOf(-16.5)).toBe(-2)
    expect(terrain.cellBox(3, 4)).toEqual({ x: 48, y: 64, w: TILE, h: TILE })
  })
})

describe('Terrain.footColumns', () => {
  const terrain = new Terrain(air())
  const at = (x: number): Box => box(x, 0, PLAYER_WIDTH, PLAYER_HEIGHT)

  it('insets the feet so a side overlapping a cell by FOOT_INSET or less never counts', () => {
    // Left foot exactly on column 1's edge; right side exactly FOOT_INSET into column 2.
    expect(terrain.footColumns(at(TILE - FOOT_INSET))).toEqual([1, 1])
    expect(terrain.footColumns(at(TILE - FOOT_INSET - 0.1))).toEqual([0, 1])
    expect(terrain.footColumns(at(TILE - FOOT_INSET + 0.1))).toEqual([1, 2])
    expect(terrain.footColumns(at(TILE))).toEqual([1, 2])
  })

  it('works left of the screen too', () => {
    expect(terrain.footColumns(at(-20))).toEqual([-2, -1])
  })
})

describe('Terrain.overlapsSolid and overlapsBlock', () => {
  // A solid at x 160-176, y 160-176, and a ledge at x 192-208 in the same row.
  const terrain = new Terrain(fill(fill(air(), 'solid', 10, 10, 10), 'ledge', 12, 12, 10))

  it('count a block the body overlaps, never one it only touches', () => {
    expect(terrain.overlapsSolid(box(144, 160, 16, 16))).toBe(false)
    expect(terrain.overlapsSolid(box(144.01, 160, 16, 16))).toBe(true)
    expect(terrain.overlapsSolid(box(160, 144, 16, 16))).toBe(false)
    expect(terrain.overlapsSolid(box(160, 144.01, 16, 16))).toBe(true)
    expect(terrain.overlapsSolid(box(176, 160, 16, 16))).toBe(false)
    expect(terrain.overlapsSolid(box(160, 176, 16, 16))).toBe(false)
  })

  it('tell a ledge from a solid', () => {
    expect(terrain.overlapsSolid(box(192, 160, 16, 16))).toBe(false)
    expect(terrain.overlapsBlock(box(192, 160, 16, 16))).toBe(true)
    expect(terrain.overlapsBlock(box(176, 160, 16, 16))).toBe(false)
  })

  it('find solid past the side edges and nothing above the top or below the floor', () => {
    expect(terrain.overlapsSolid(box(-4, 100, 16, 16))).toBe(true)
    expect(terrain.overlapsSolid(box(WORLD_WIDTH - 12, 100, 16, 16))).toBe(true)
    expect(terrain.overlapsBlock(box(100, -40, 16, 16))).toBe(false)
    expect(terrain.overlapsBlock(box(100, WORLD_HEIGHT + 10, 16, 16))).toBe(false)
  })
})

// ── moving sideways ──────────────────────────────────────────────────────

describe('Terrain.moveX', () => {
  it('does nothing for no move', () => {
    const body = box(100, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(new Terrain(walled()).moveX(body, 0)).toBe(false)
    expect(body.x).toBe(100)
  })

  it('moves freely through air', () => {
    const terrain = new Terrain(walled())
    const body = box(100, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(body, 37.5)).toBe(false)
    expect(body.x).toBeCloseTo(137.5)
    expect(terrain.moveX(body, -50)).toBe(false)
    expect(body.x).toBeCloseTo(87.5)
  })

  it('stops flush against a solid block on either side', () => {
    const terrain = new Terrain(fill(fill(walled(), 'solid', 9, 9, 6, 7), 'solid', 20, 20, 6, 7))
    const right = box(100, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(right, 30)).toBe(true)
    expect(right.x).toBe(9 * TILE - PLAYER_WIDTH)
    const left = box(360, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(left, -40)).toBe(true)
    expect(left.x).toBe(21 * TILE)
  })

  it('walks straight through a ledge', () => {
    const terrain = new Terrain(fill(walled(), 'ledge', 9, 9, 6, 7))
    const body = box(100, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(body, 60)).toBe(false)
    expect(body.x).toBeCloseTo(160)
  })

  it('never tunnels through a one-tile pillar, however far it moves in one call', () => {
    const terrain = new Terrain(fill(walled(), 'solid', 15, 15, 6, 7))
    const right = box(40, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(right, 400)).toBe(true)
    expect(right.x).toBe(15 * TILE - PLAYER_WIDTH)
    const left = box(440, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(left, -400)).toBe(true)
    expect(left.x).toBe(16 * TILE)
  })

  it('stops at the sides of the screen even where the map has no wall', () => {
    const terrain = new Terrain(air())
    const left = box(5, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(left, -100)).toBe(true)
    expect(left.x).toBe(0)
    const right = box(480, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(right, 100)).toBe(true)
    expect(right.x).toBe(WORLD_WIDTH - PLAYER_WIDTH)
  })

  it('walks along the floor it stands on', () => {
    const terrain = new Terrain(walled())
    const body = box(100, FLOOR_TOP - PLAYER_HEIGHT, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(body, 150)).toBe(false)
    expect(body.x).toBeCloseTo(250)
  })

  it('ignores a block reaching no more than a unit into the top or bottom of the body', () => {
    // Solid at row 5 (y 80-96) and row 8 (y 128-144), both in column 9.
    const terrain = new Terrain(fill(fill(walled(), 'solid', 9, 9, 5), 'solid', 9, 9, 8))
    expect(terrain.moveX(box(100, 95, PLAYER_WIDTH, PLAYER_HEIGHT), 40)).toBe(false)
    const higher = box(100, 94.9, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(higher, 40)).toBe(true)
    expect(higher.x).toBe(9 * TILE - PLAYER_WIDTH)
    expect(terrain.moveX(box(100, 103, PLAYER_WIDTH, PLAYER_HEIGHT), 40)).toBe(false)
    expect(terrain.moveX(box(100, 103.1, PLAYER_WIDTH, PLAYER_HEIGHT), 40)).toBe(true)
  })

  it('reports a wall it is already pressed against without moving', () => {
    const terrain = new Terrain(fill(walled(), 'solid', 9, 9, 6, 7))
    const body = box(9 * TILE - PLAYER_WIDTH, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(body, 1.5)).toBe(true)
    expect(body.x).toBe(9 * TILE - PLAYER_WIDTH)
    const other = box(10 * TILE, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveX(other, -1.5)).toBe(true)
    expect(other.x).toBe(10 * TILE)
  })

  it('refuses a move that is not a finite number instead of looping forever', () => {
    const terrain = new Terrain(walled())
    for (const dx of [Infinity, -Infinity, Number.NaN]) {
      const body = box(100, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
      expect(terrain.moveX(body, dx)).toBe(false)
      expect(body).toEqual(box(100, 100, PLAYER_WIDTH, PLAYER_HEIGHT))
    }
  })
})

// ── moving up and down ───────────────────────────────────────────────────

describe('Terrain.moveY', () => {
  it('does nothing for no move', () => {
    const body = box(100, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(new Terrain(walled()).moveY(body, 0)).toEqual({ landed: false, bumped: false })
    expect(body.y).toBe(100)
  })

  it('lands on the floor with its feet on the top', () => {
    const terrain = new Terrain(walled())
    const body = box(100, 300, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, 100)).toEqual({ landed: true, bumped: false })
    expect(body.y).toBe(FLOOR_TOP - PLAYER_HEIGHT)
  })

  it('lands on a ledge from above', () => {
    const terrain = new Terrain(fill(walled(), 'ledge', 5, 8, 20))
    const body = box(100, 200, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, 150)).toEqual({ landed: true, bumped: false })
    expect(body.y).toBe(20 * TILE - PLAYER_HEIGHT)
  })

  it('lands again where it stands when gravity pulls a standing body down', () => {
    const terrain = new Terrain(walled())
    const body = box(100, FLOOR_TOP - PLAYER_HEIGHT, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, 0.3)).toEqual({ landed: true, bumped: false })
    expect(body.y).toBe(FLOOR_TOP - PLAYER_HEIGHT)
  })

  it('still lands when float drift leaves the feet a hair below the top', () => {
    const terrain = new Terrain(walled())
    const body = box(100, FLOOR_TOP - PLAYER_HEIGHT + 1e-9, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, 0.3).landed).toBe(true)
    expect(body.y).toBe(FLOOR_TOP - PLAYER_HEIGHT)
  })

  it('never tunnels through a one-row ledge, however far it falls in one call', () => {
    const terrain = new Terrain(fill(walled(), 'ledge', 5, 8, 12))
    const body = box(100, 0, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, 380).landed).toBe(true)
    expect(body.y).toBe(12 * TILE - PLAYER_HEIGHT)
  })

  it('rises up through a ledge', () => {
    const terrain = new Terrain(fill(walled(), 'ledge', 5, 8, 20))
    const body = box(100, 330, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, -40)).toEqual({ landed: false, bumped: false })
    expect(body.y).toBeCloseTo(290)
  })

  it('bumps its head on a solid block and stops just under it', () => {
    const terrain = new Terrain(fill(walled(), 'solid', 5, 8, 10))
    const body = box(100, 180, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, -20)).toEqual({ landed: false, bumped: true })
    expect(body.y).toBe(11 * TILE)
  })

  it('never tunnels up through a one-row solid block, however far it rises in one call', () => {
    const terrain = new Terrain(fill(walled(), 'solid', 5, 8, 10))
    const body = box(100, 300, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, -300).bumped).toBe(true)
    expect(body.y).toBe(11 * TILE)
  })

  it('ignores a solid block a unit or less into the side of a rising head', () => {
    const terrain = new Terrain(fill(walled(), 'solid', 9, 9, 10))
    const brushing = box(9 * TILE - PLAYER_WIDTH + 1, 180, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(brushing, -20).bumped).toBe(false)
    const under = box(9 * TILE - PLAYER_WIDTH + 1.1, 180, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(under, -20).bumped).toBe(true)
  })

  it('stops at the lid', () => {
    const terrain = new Terrain(walled())
    const body = box(100, 5, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, -20)).toEqual({ landed: false, bumped: true })
    expect(body.y).toBe(0)
  })

  it('lets a body coming in above the top move on without bumping the lid', () => {
    const terrain = new Terrain(walled())
    const body = box(100, -20, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, -4)).toEqual({ landed: false, bumped: false })
    expect(body.y).toBe(-24)
    expect(terrain.moveY(body, 10)).toEqual({ landed: false, bumped: false })
    expect(body.y).toBe(-14)
  })

  it('needs a foot more than FOOT_INSET over a block to land on it', () => {
    const terrain = new Terrain(fill(walled(), 'ledge', 10, 10, 15))
    const barely = box(10 * TILE - PLAYER_WIDTH + FOOT_INSET, 150, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(barely, 100).landed).toBe(false)
    const enough = box(10 * TILE - PLAYER_WIDTH + FOOT_INSET + 0.5, 150, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(enough, 100).landed).toBe(true)
    expect(enough.y).toBe(15 * TILE - PLAYER_HEIGHT)
  })

  it('falls through a pit and on below the floor', () => {
    const terrain = new Terrain(fill(walled(), 'air', 8, 9, FLOOR_ROW))
    const body = box(133, 360, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.moveY(body, 80).landed).toBe(false)
    expect(body.y).toBe(440)
  })

  it('never pushes a rising body down into the ground when its side brushes a solid block', () => {
    // A pillar on the floor and a pest two units into its side (a corner can
    // leave a body there). A short hop "bumped" the pillar and moved the pest
    // eight units down into the floor; the next fall went through the floor.
    const terrain = new Terrain(fill(walled(), 'solid', 10, 10, 22, 24))
    const body = box(11 * TILE - 2, FLOOR_TOP - ENEMY_HEIGHT, ENEMY_WIDTH, ENEMY_HEIGHT)
    const start = body.y
    terrain.moveY(body, -5)
    expect(body.y).toBeLessThanOrEqual(start)
    expect(body.y + body.h).toBeLessThanOrEqual(FLOOR_TOP)
    let landed = false
    for (let i = 0; i < 20 && !landed; i++) landed = terrain.moveY(body, 3).landed
    expect(landed).toBe(true)
    expect(body.y).toBe(FLOOR_TOP - ENEMY_HEIGHT)
  })

  it('refuses a move that is not a finite number instead of looping forever', () => {
    const terrain = new Terrain(walled())
    for (const dy of [Infinity, -Infinity, Number.NaN]) {
      const body = box(100, 100, PLAYER_WIDTH, PLAYER_HEIGHT)
      expect(terrain.moveY(body, dy)).toEqual({ landed: false, bumped: false })
      expect(body).toEqual(box(100, 100, PLAYER_WIDTH, PLAYER_HEIGHT))
    }
  })
})

describe('Terrain.wrap', () => {
  const terrain = new Terrain(walled())

  it('leaves a body on the screen alone, even one whose top is on the bottom edge', () => {
    const body = box(100, WORLD_HEIGHT, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.wrap(body)).toBe(false)
    expect(body.y).toBe(WORLD_HEIGHT)
  })

  it('brings a body that fell out of a pit back in just above the top, still falling', () => {
    const body = box(100, WORLD_HEIGHT + 2.5, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.wrap(body)).toBe(true)
    expect(body.y).toBeCloseTo(2.5 - PLAYER_HEIGHT)
    expect(body.x).toBe(100)
  })

  it('carries a falling body through the pit and back onto the ground', () => {
    const pit = new Terrain(fill(fill(walled(), 'air', 8, 9, FLOOR_ROW), 'ledge', 7, 10, 6))
    const body = box(133, FLOOR_TOP - 40, PLAYER_WIDTH, PLAYER_HEIGHT)
    let wrapped = false
    let landed = false
    for (let i = 0; i < 200 && !landed; i++) {
      landed = pit.moveY(body, 3.5).landed
      wrapped = pit.wrap(body) || wrapped
    }
    expect(wrapped).toBe(true)
    expect(landed).toBe(true)
    expect(body.y).toBe(6 * TILE - PLAYER_HEIGHT)
  })
})

// ── what is around a body ────────────────────────────────────────────────

describe('Terrain.standsOnBlock', () => {
  const terrain = new Terrain(fill(fill(walled(), 'air', 8, 9, FLOOR_ROW), 'ledge', 20, 20, 15))
  const feetAt = (x: number, bottom: number): Box => box(x, bottom - PLAYER_HEIGHT, PLAYER_WIDTH, PLAYER_HEIGHT)

  it('stands within half a unit of a block top', () => {
    expect(terrain.standsOnBlock(feetAt(30, FLOOR_TOP))).toBe(true)
    expect(terrain.standsOnBlock(feetAt(30, FLOOR_TOP - 0.4))).toBe(true)
    expect(terrain.standsOnBlock(feetAt(30, FLOOR_TOP + 0.4))).toBe(true)
    expect(terrain.standsOnBlock(feetAt(30, FLOOR_TOP - 0.6))).toBe(false)
    expect(terrain.standsOnBlock(feetAt(30, FLOOR_TOP - 8))).toBe(false)
  })

  it('stands on a ledge, never over a pit or below the floor', () => {
    expect(terrain.standsOnBlock(feetAt(20 * TILE - 2, 15 * TILE))).toBe(true)
    expect(terrain.standsOnBlock(feetAt(133, FLOOR_TOP))).toBe(false)
    expect(terrain.standsOnBlock(feetAt(30, WORLD_HEIGHT))).toBe(false)
  })

  it('needs a foot more than FOOT_INSET over the block', () => {
    const edge = 21 * TILE // the ledge's right side
    expect(terrain.standsOnBlock(feetAt(edge - FOOT_INSET, 15 * TILE))).toBe(false)
    expect(terrain.standsOnBlock(feetAt(edge - FOOT_INSET - 0.5, 15 * TILE))).toBe(true)
  })
})

describe('Terrain.edgeAhead', () => {
  // A ledge at row 20 over columns 5-10: x 80-176, top 320.
  const terrain = new Terrain(fill(walled(), 'ledge', 5, 10, 20))
  const on = (x: number): Box => box(x, 20 * TILE - ENEMY_HEIGHT, ENEMY_WIDTH, ENEMY_HEIGHT)

  it('sees the end of a ledge a couple of units before the body reaches it, either way', () => {
    expect(terrain.edgeAhead(on(120), 1)).toBe(false)
    expect(terrain.edgeAhead(on(149.9), 1)).toBe(false)
    expect(terrain.edgeAhead(on(150), 1)).toBe(true)
    expect(terrain.edgeAhead(on(82), -1)).toBe(false)
    expect(terrain.edgeAhead(on(81.9), -1)).toBe(true)
  })

  it('calls a pit an edge but never a wall', () => {
    const floor = new Terrain(fill(walled(), 'air', 8, 9, FLOOR_ROW))
    const standing = (x: number): Box => box(x, FLOOR_TOP - ENEMY_HEIGHT, ENEMY_WIDTH, ENEMY_HEIGHT)
    expect(floor.edgeAhead(standing(WORLD_WIDTH - TILE - ENEMY_WIDTH), 1)).toBe(false)
    expect(floor.edgeAhead(standing(TILE), -1)).toBe(false)
    expect(floor.edgeAhead(standing(8 * TILE - ENEMY_WIDTH - 2), 1)).toBe(true)
    expect(floor.edgeAhead(standing(8 * TILE - ENEMY_WIDTH - 3), 1)).toBe(false)
  })
})

describe('Terrain.wallAhead', () => {
  // A solid pillar in column 10 and a ledge pillar in column 20, rows 22-24, on the floor.
  const terrain = new Terrain(fill(fill(walled(), 'solid', 10, 10, 22, 24), 'ledge', 20, 20, 22, 24))
  const on = (x: number): Box => box(x, FLOOR_TOP - ENEMY_HEIGHT, ENEMY_WIDTH, ENEMY_HEIGHT)

  it('sees a solid block one unit ahead, either way', () => {
    expect(terrain.wallAhead(on(10 * TILE - ENEMY_WIDTH - 1), 1)).toBe(true)
    expect(terrain.wallAhead(on(10 * TILE - ENEMY_WIDTH - 1.1), 1)).toBe(false)
    expect(terrain.wallAhead(on(11 * TILE + 0.9), -1)).toBe(true)
    expect(terrain.wallAhead(on(11 * TILE + 1), -1)).toBe(false)
  })

  it('never calls a ledge a wall', () => {
    expect(terrain.wallAhead(on(20 * TILE - ENEMY_WIDTH - 1), 1)).toBe(false)
  })

  it('ignores the floor under its feet and a block barely into its head', () => {
    expect(terrain.wallAhead(on(200), 1)).toBe(false)
    const ceiling = new Terrain(fill(walled(), 'solid', 10, 10, 22)) // y 352-368
    expect(ceiling.wallAhead(box(135, 366, ENEMY_WIDTH, ENEMY_HEIGHT), 1)).toBe(false)
    expect(ceiling.wallAhead(box(135, 365.5, ENEMY_WIDTH, ENEMY_HEIGHT), 1)).toBe(true)
  })
})

describe('Terrain.ledgeAbove', () => {
  // An ant on the floor at x 100: its feet cover columns 6 and 7.
  const standing = (): Box => box(100, FLOOR_TOP - ENEMY_HEIGHT, ENEMY_WIDTH, ENEMY_HEIGHT)
  const withCells = (...layers: [CellKind, number, number, number][]): Terrain => {
    const cells = walled()
    for (const [kind, from, to, row] of layers) fill(cells, kind, from, to, row)
    return new Terrain(cells)
  }

  it('counts the rows up to the nearest ledge over its feet, within the limit', () => {
    expect(withCells(['ledge', 6, 7, 23]).ledgeAbove(standing(), 4)).toBe(2)
    expect(withCells(['ledge', 6, 7, 21]).ledgeAbove(standing(), 4)).toBe(4)
    expect(withCells(['ledge', 6, 7, 20]).ledgeAbove(standing(), 4)).toBeNull()
    expect(withCells(['ledge', 6, 7, 20]).ledgeAbove(standing(), 5)).toBe(5)
    expect(withCells().ledgeAbove(standing(), 4)).toBeNull()
  })

  it('finds the nearer of two ledges, and one over a single foot', () => {
    expect(withCells(['ledge', 6, 7, 21], ['ledge', 6, 7, 23]).ledgeAbove(standing(), 4)).toBe(2)
    expect(withCells(['ledge', 7, 9, 22]).ledgeAbove(standing(), 4)).toBe(3)
    expect(withCells(['ledge', 8, 9, 22]).ledgeAbove(standing(), 4)).toBeNull() // beside its feet
  })

  it('gives up when a solid block is in the way, even beside a ledge in the same row', () => {
    expect(withCells(['solid', 6, 7, 23], ['ledge', 6, 7, 21]).ledgeAbove(standing(), 4)).toBeNull()
    expect(withCells(['ledge', 6, 6, 22], ['solid', 7, 7, 22]).ledgeAbove(standing(), 4)).toBeNull()
  })

  it('passes over a ledge with no room above it for a body to stand', () => {
    expect(withCells(['ledge', 6, 7, 23], ['solid', 6, 7, 22]).ledgeAbove(standing(), 4)).toBeNull()
    expect(withCells(['ledge', 6, 7, 23], ['solid', 6, 7, 21]).ledgeAbove(standing(), 4)).toBeNull()
    expect(withCells(['ledge', 6, 7, 23], ['solid', 6, 7, 20]).ledgeAbove(standing(), 4)).toBe(2)
  })

  it('never looks into the top row', () => {
    const terrain = withCells(['ledge', 6, 7, 2], ['ledge', 6, 7, 0])
    expect(terrain.ledgeAbove(box(100, 2 * TILE - ENEMY_HEIGHT, ENEMY_WIDTH, ENEMY_HEIGHT), 4)).toBeNull()
  })
})

// ── bubbles ──────────────────────────────────────────────────────────────

describe('Terrain.circleBlocked', () => {
  // A solid at x 160-176, y 160-176; a ledge at x 320-336 in the same row.
  const terrain = new Terrain(fill(fill(walled(), 'solid', 10, 10, 10), 'ledge', 20, 20, 10))
  const r = BUBBLE_RADIUS

  it('treats the top of the screen as a lid', () => {
    expect(terrain.circleBlocked(200, r - 0.1, r)).toBe(true)
    expect(terrain.circleBlocked(200, r, r)).toBe(false)
  })

  it('is stopped by a block it overlaps, not one it only touches', () => {
    expect(terrain.circleBlocked(160 - r, 168, r)).toBe(false)
    expect(terrain.circleBlocked(160 - r + 0.1, 168, r)).toBe(true)
    expect(terrain.circleBlocked(168, 176 + r, r)).toBe(false)
    expect(terrain.circleBlocked(168, 176 + r - 0.1, r)).toBe(true)
  })

  it('is stopped by a ledge as well', () => {
    expect(terrain.circleBlocked(328, 176 + r - 0.1, r)).toBe(true)
  })

  it('slips past a corner it does not reach', () => {
    const d = r / Math.SQRT2
    expect(terrain.circleBlocked(176 + d + 0.5, 176 + d + 0.5, r)).toBe(false)
    expect(terrain.circleBlocked(176 + d - 0.5, 176 + d - 0.5, r)).toBe(true)
  })

  it('is free in open air', () => {
    expect(terrain.circleBlocked(250, 250, r)).toBe(false)
  })
})

describe('Terrain.openingsInRow', () => {
  // Row 10 is a ledge from wall to wall but for gaps at 5-6 (two wide), 20 (one wide) and 24-26 (three wide).
  const cells = fill(walled(), 'ledge', 1, 30, 10)
  for (const col of [5, 6, 20, 24, 25, 26]) cells[10][col] = 'air'
  const terrain = new Terrain(cells)

  it('finds the nearest opening at least `width` wide on each side, as the x of its centre', () => {
    expect(terrain.openingsInRow(10, 15, 2, 12)).toEqual({ left: 6 * TILE, right: 25 * TILE })
  })

  it('finds a narrow opening only when it is wide enough', () => {
    expect(terrain.openingsInRow(10, 15, 1, 12)).toEqual({ left: 6.5 * TILE, right: 20.5 * TILE })
    expect(terrain.openingsInRow(10, 15, 3, 12)).toEqual({ left: null, right: 25.5 * TILE })
  })

  it('looks no farther than the limit', () => {
    expect(terrain.openingsInRow(10, 15, 2, 8)).toEqual({ left: null, right: null })
    expect(terrain.openingsInRow(10, 15, 2, 9)).toEqual({ left: 6 * TILE, right: 25 * TILE })
  })

  it('counts the column it starts from as part of an opening on either side', () => {
    expect(terrain.openingsInRow(10, 5, 2, 12)).toEqual({ left: null, right: 6 * TILE })
    expect(terrain.openingsInRow(10, 6, 2, 12)).toEqual({ left: 6 * TILE, right: null })
  })

  it('never counts a wall as part of an opening', () => {
    const open = new Terrain(walled())
    expect(open.openingsInRow(10, 1, 2, 12)).toEqual({ left: null, right: 2 * TILE })
    expect(open.openingsInRow(10, 30, 2, 12)).toEqual({ left: 30 * TILE, right: null })
  })

  it('finds nothing in a closed row', () => {
    const closed = new Terrain(fill(walled(), 'solid', 1, 30, 10))
    expect(closed.openingsInRow(10, 15, 2, 30)).toEqual({ left: null, right: null })
  })
})

describe('Terrain.restingSpots', () => {
  it('offers the whole floor between the walls on an empty screen', () => {
    const spots = new Terrain(walled()).restingSpots()
    expect(spots).toEqual(Array.from({ length: ROUND_COLUMNS - 2 }, (_, i) => ({ x: (i + 1.5) * TILE, y: FLOOR_TOP })))
  })

  it('needs air right above a block and no solid block two above', () => {
    const cells = walled()
    fill(cells, 'ledge', 5, 5, 20)
    fill(cells, 'ledge', 6, 6, 19, 20) // stacked: only the upper one
    fill(cells, 'ledge', 7, 7, 20)
    fill(cells, 'solid', 7, 7, 18)     // two above: not the ledge, but the solid's own top
    fill(cells, 'ledge', 8, 8, 20)
    fill(cells, 'ledge', 8, 8, 18)     // a ledge two above is no obstacle
    const spots = new Terrain(cells).restingSpots().filter(spot => spot.y < FLOOR_TOP)
    expect(spots).toEqual([
      { x: 7.5 * TILE, y: 18 * TILE },
      { x: 8.5 * TILE, y: 18 * TILE },
      { x: 6.5 * TILE, y: 19 * TILE },
      { x: 5.5 * TILE, y: 20 * TILE },
      { x: 8.5 * TILE, y: 20 * TILE },
    ])
  })

  it('never offers the first row below the top', () => {
    const spots = new Terrain(fill(fill(walled(), 'ledge', 5, 5, 1), 'ledge', 9, 9, 2)).restingSpots()
    expect(spots.filter(spot => spot.y < 3 * TILE)).toEqual([{ x: 9.5 * TILE, y: 2 * TILE }])
  })
})

// ── tall rounds ──────────────────────────────────────────────────────────

/** Side walls and a solid floor on the last of `rows` rows. */
function tallWalled(rows: number): Cells {
  const cells = Array.from({ length: rows }, () => Array.from({ length: ROUND_COLUMNS }, (): CellKind => 'air'))
  for (let row = 0; row < rows; row++) {
    cells[row][0] = 'solid'
    cells[row][ROUND_COLUMNS - 1] = 'solid'
  }
  for (let col = 0; col < ROUND_COLUMNS; col++) cells[rows - 1][col] = 'solid'
  return cells
}

describe('a tall round', () => {
  it('takes 26 to 78 rows and says how tall it is', () => {
    const one = new Terrain(walled())
    expect([one.rows, one.height, one.wraps]).toEqual([ROUND_ROWS, WORLD_HEIGHT, true])
    const tall = new Terrain(tallWalled(MAX_ROUND_ROWS))
    expect([tall.rows, tall.height, tall.wraps]).toEqual([MAX_ROUND_ROWS, MAX_ROUND_ROWS * TILE, false])
    expect(new Terrain(tallWalled(40)).rows).toBe(40)
  })

  it('refuses fewer than 26 rows and more than 78, each in its own words', () => {
    expect(() => new Terrain(tallWalled(25))).toThrow(/26 rows of 32/)
    expect(() => new Terrain(tallWalled(MAX_ROUND_ROWS + 1))).toThrow(/at most 104/)
  })

  it('reads every row down to its floor, and air below it', () => {
    const terrain = new Terrain(fill(tallWalled(78), 'ledge', 5, 6, 60))
    expect(terrain.isLedge(5, 60)).toBe(true)
    expect(terrain.isSolid(9, 77)).toBe(true)
    expect(terrain.cell(9, 78)).toBe('air')
  })

  it('lands a body on its floor, far below the first screen', () => {
    const terrain = new Terrain(tallWalled(78))
    const body = box(100, 70 * TILE, PLAYER_WIDTH, PLAYER_HEIGHT)
    let landed = false
    for (let i = 0; i < 100 && !landed; i++) landed = terrain.moveY(body, 3.5).landed
    expect(landed).toBe(true)
    expect(body.y).toBe(77 * TILE - PLAYER_HEIGHT)
    expect(terrain.standsOnBlock(body)).toBe(true)
  })

  it('never wraps, even a body below its bottom', () => {
    const terrain = new Terrain(tallWalled(78))
    const body = box(100, 78 * TILE + 5, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(terrain.wrap(body)).toBe(false)
    expect(body.y).toBe(78 * TILE + 5)
  })

  it('offers resting spots on every screen', () => {
    const spots = new Terrain(fill(tallWalled(78), 'ledge', 5, 5, 30)).restingSpots()
    expect(spots).toContainEqual({ x: 5.5 * TILE, y: 30 * TILE })
    expect(spots).toContainEqual({ x: 5.5 * TILE, y: 77 * TILE })
  })
})

// ── trampolines ──────────────────────────────────────────────────────────

describe('trampolines', () => {
  const terrain = new Terrain(fill(walled(), 'trampoline', 10, 11, 20))
  const feetAt = (x: number, bottom: number): Box => box(x, bottom - PLAYER_HEIGHT, PLAYER_WIDTH, PLAYER_HEIGHT)

  it('are blocks, but neither solid nor ledges', () => {
    expect([terrain.isTrampoline(10, 20), terrain.isBlock(10, 20), terrain.isSolid(10, 20), terrain.isLedge(10, 20)])
      .toEqual([true, true, false, false])
    expect(terrain.isTrampoline(12, 20)).toBe(false)
  })

  it('land a falling body on top, as a ledge does', () => {
    const body = feetAt(10 * TILE + 2, 20 * TILE - 10)
    expect(terrain.moveY(body, 20)).toEqual({ landed: true, bumped: false })
    expect(body.y + body.h).toBe(20 * TILE)
  })

  it('let a rising body up through, and a walking body across', () => {
    const rising = feetAt(10 * TILE + 2, 22 * TILE + 10)
    expect(terrain.moveY(rising, -30)).toEqual({ landed: false, bumped: false })
    expect(rising.y + rising.h).toBe(22 * TILE - 20)
    const walking = feetAt(8 * TILE, 21 * TILE)
    expect(terrain.moveX(walking, 3 * TILE)).toBe(false)
    expect(walking.x).toBe(11 * TILE)
  })

  it('tell a body standing on one, on either foot', () => {
    expect(terrain.standsOnTrampoline(feetAt(10 * TILE + 4, 20 * TILE))).toBe(true)
    expect(terrain.standsOnTrampoline(feetAt(10 * TILE - PLAYER_WIDTH + FOOT_INSET + 1, 20 * TILE))).toBe(true) // the right foot
    expect(terrain.standsOnTrampoline(feetAt(12 * TILE - FOOT_INSET - 1, 20 * TILE))).toBe(true) // the left foot
    expect(terrain.standsOnTrampoline(feetAt(14 * TILE, 20 * TILE))).toBe(false) // in the air beside it
    expect(terrain.standsOnTrampoline(feetAt(10 * TILE + 4, 20 * TILE - 2))).toBe(false) // just above it
    expect(terrain.standsOnTrampoline(feetAt(14 * TILE, FLOOR_TOP))).toBe(false) // on the floor
  })

  it('are never a resting spot', () => {
    expect(terrain.restingSpots().some(spot => spot.y === 20 * TILE)).toBe(false)
    const ledged = new Terrain(fill(walled(), 'ledge', 10, 11, 20)).restingSpots()
    expect(ledged.filter(spot => spot.y === 20 * TILE)).toHaveLength(2)
  })

  it('stop a bubble like any block', () => {
    expect(terrain.circleBlocked(10.5 * TILE, 20.5 * TILE, BUBBLE_RADIUS)).toBe(true)
  })
})
