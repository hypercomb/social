// games/solomon/rooms/reach.test.ts
//
// The cheap reach check that runs before the solver: a walk over the room's
// cells, never the engine. It is generous on purpose (it may call a room
// reachable that the solver later cannot clear, never the other way round),
// so a room it refuses is not worth a solver run. Out of the build.

import { BRICK, CRACKED, EMPTY, WALL, type Cell, type LevelDef } from './room-format.js'

/** How high a jump reaches, in cells (a full jump rises about 2.25 tiles). */
export const JUMP_ROWS = 2
/** How far across a jump carries, in cells. */
export const JUMP_COLS = 3

export interface ReachOptions {
  /** The wand may lay a stone in any empty cell (stairs anywhere there is room). */
  readonly lay?: boolean
  /** The wand may lift any brick (a brick is open space). */
  readonly lift?: boolean
}

export interface Reach {
  /** Every cell the hero's body can stand in, as `row * cols + col`. */
  readonly stands: ReadonlySet<number>
  /** Every cell the hero's body can touch: where she stands and what a jump passes. */
  readonly touches: ReadonlySet<number>
  readonly key: boolean
  readonly door: boolean
}

/** Where the hero can go in a room, with or without the wand. */
export function reachOf(level: LevelDef, options: ReachOptions = {}): Reach {
  const { cols, rows } = level
  const tile = (col: number, row: number): number =>
    col >= 0 && row >= 0 && col < cols && row < rows ? level.tiles[row * cols + col]! : WALL
  const open = (col: number, row: number): boolean => {
    const t = tile(col, row)
    return t === EMPTY || (!!options.lift && (t === BRICK || t === CRACKED))
  }
  // Ground under a cell: stone, or (laying) any cell a stone could be laid in.
  const ground = (col: number, row: number): boolean => {
    if (row + 1 >= rows) return false
    const below = tile(col, row + 1)
    return below !== EMPTY || (!!options.lay && open(col, row + 1))
  }
  const stands = new Set<number>()
  const touches = new Set<number>()
  const queue: Cell[] = []
  const land = (col: number, row: number): void => {
    // Fall from (col, row) to the first cell with ground under it.
    let r = row
    while (open(col, r) && !ground(col, r) && r + 1 < rows && open(col, r + 1)) { touches.add(r * cols + col); r++ }
    if (!open(col, r) || !ground(col, r)) return
    touches.add(r * cols + col)
    const index = r * cols + col
    if (stands.has(index)) return
    stands.add(index)
    queue.push({ col, row: r })
  }
  land(level.player.col, level.player.row)
  while (queue.length) {
    const { col, row } = queue.pop()!
    for (const dc of [-1, 1]) if (open(col + dc, row)) land(col + dc, row)
    // A jump: straight up through open cells, then across.
    let top = row
    while (top > row - JUMP_ROWS && open(col, top - 1)) { top--; touches.add(top * cols + col) }
    for (let r = top; r <= row; r++) {
      for (const way of [-1, 1]) {
        // Across at this height until stone stops the jump.
        for (let step = 1; step <= JUMP_COLS && open(col + way * step, r); step++) {
          touches.add(r * cols + col + way * step)
          land(col + way * step, r)
        }
      }
    }
  }
  const touched = (cell: Cell): boolean => touches.has(cell.row * cols + cell.col)
  const keys = level.items.filter(i => i.kind === 'key')
  return {
    stands, touches,
    key: keys.length > 0 && keys.every(key => touched(key) && (!key.hidden || key.secret || !!options.lift)),
    door: touched(level.door),
  }
}
