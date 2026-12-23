// games/bubble/engine/terrain.ts
//
// THE SCREEN'S BLOCKS AND HOW BODIES MOVE AGAINST THEM. One rule set for
// every walker: bee, ant, beetle, hopper, hornet, a defeated pest falling, a
// treat dropping to the ground.
//
//   • Solid blocks (#) stop movement from every side. Beyond the grid's left
//     and right edges is solid too.
//   • Ledges (=) are stood on from above only: a body falling across a
//     ledge's top lands on it; a rising body passes up through it; nothing
//     ever bumps into a ledge sideways.
//   • Trampolines (^) are met like ledges. What lands on one bounces off it
//     (the systems that move each body decide how), so nothing rests there.
//   • The top of the round is a lid for anything rising. In a one-screen
//     round a body that falls out of a floor pit comes back in above the top
//     (wrap); a tall round has a whole floor and never wraps.
//
// Bubbles are circles, and every block stops them (circleBlocked).

import type { CellKind, ParsedRound } from '../rounds/round-format.js'
import { MAX_ROUND_ROWS, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import { FOOT_INSET, TILE } from './constants.js'
import { circleTouchesBox } from './geometry.js'
import type { Box } from './types.js'

const EPSILON = 0.001
/** Moves longer than this are split so nothing tunnels through a block. */
const MAX_MOVE = TILE / 2

export interface VerticalMove {
  /** It came down onto a block and now stands on it. */
  landed: boolean
  /** Its head hit a solid block or the lid. */
  bumped: boolean
}

export class Terrain {
  readonly columns = ROUND_COLUMNS
  /** 26 for one screen; up to 104 (four screens) for a tall round. */
  readonly rows: number
  /** The round's height in world units. */
  readonly height: number
  /** Only a one-screen round wraps a fall through a pit back in at the top. */
  readonly wraps: boolean
  readonly #cells: readonly (readonly CellKind[])[]

  constructor(cells: readonly (readonly CellKind[])[]) {
    if (cells.length > MAX_ROUND_ROWS) {
      throw new Error(`Terrain has ${cells.length} rows: a tall round has at most ${MAX_ROUND_ROWS}`)
    }
    if (cells.length < ROUND_ROWS || cells.some(row => row.length !== ROUND_COLUMNS)) {
      throw new Error(`Terrain needs ${ROUND_ROWS} rows of ${ROUND_COLUMNS} cells`)
    }
    this.#cells = cells
    this.rows = cells.length
    this.height = this.rows * TILE
    this.wraps = this.rows === ROUND_ROWS
  }

  static of(round: ParsedRound): Terrain {
    return new Terrain(round.cells)
  }

  // ── cells ──────────────────────────────────────────────────────────────

  /** Outside the side walls is solid; above the top and below the floor is air. */
  cell(col: number, row: number): CellKind {
    // Negated ranges so a NaN reads as outside the grid instead of indexing
    // a missing row and throwing mid-step; floored so a fractional cell reads
    // the cell it falls in.
    if (!(col >= 0 && col < ROUND_COLUMNS)) return 'solid'
    if (!(row >= 0 && row < this.rows)) return 'air'
    return this.#cells[Math.floor(row)][Math.floor(col)]
  }

  isSolid(col: number, row: number): boolean { return this.cell(col, row) === 'solid' }
  isLedge(col: number, row: number): boolean { return this.cell(col, row) === 'ledge' }
  isTrampoline(col: number, row: number): boolean { return this.cell(col, row) === 'trampoline' }
  isBlock(col: number, row: number): boolean { return this.cell(col, row) !== 'air' }

  columnOf(x: number): number { return Math.floor(x / TILE) }
  rowOf(y: number): number { return Math.floor(y / TILE) }

  cellBox(col: number, row: number): Box {
    return { x: col * TILE, y: row * TILE, w: TILE, h: TILE }
  }

  /** The columns a body's feet cover, inset so a corner never catches. */
  footColumns(body: Box): [number, number] {
    return [this.columnOf(body.x + FOOT_INSET), this.columnOf(body.x + body.w - FOOT_INSET - EPSILON)]
  }

  #bodyRows(body: Box, inset = 0): [number, number] {
    return [this.rowOf(body.y + inset + EPSILON), this.rowOf(body.y + body.h - inset - EPSILON)]
  }

  /** Does any solid block overlap the body? */
  overlapsSolid(body: Box): boolean {
    const [top, bottom] = this.#bodyRows(body)
    const left = this.columnOf(body.x + EPSILON)
    const right = this.columnOf(body.x + body.w - EPSILON)
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) if (this.isSolid(col, row)) return true
    }
    return false
  }

  /** Does any block, solid or ledge, overlap the body? (Fliers bounce off both.) */
  overlapsBlock(body: Box): boolean {
    const [top, bottom] = this.#bodyRows(body)
    const left = this.columnOf(body.x + EPSILON)
    const right = this.columnOf(body.x + body.w - EPSILON)
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) if (this.isBlock(col, row)) return true
    }
    return false
  }

  // ── moving bodies ──────────────────────────────────────────────────────

  /** Move a body sideways. Solid blocks stop it; ledges never do. True when it hit a wall. */
  moveX(body: Box, dx: number): boolean {
    // An infinite move would split into infinitely many steps and never return.
    if (dx === 0 || !Number.isFinite(dx)) return false
    const steps = Math.ceil(Math.abs(dx) / MAX_MOVE)
    const part = dx / steps
    for (let i = 0; i < steps; i++) {
      body.x += part
      const [top, bottom] = this.#bodyRows(body, 1)
      if (part > 0) {
        const col = this.columnOf(body.x + body.w - EPSILON)
        for (let row = top; row <= bottom; row++) {
          if (this.isSolid(col, row)) { body.x = col * TILE - body.w; return true }
        }
      } else {
        const col = this.columnOf(body.x)
        for (let row = top; row <= bottom; row++) {
          if (this.isSolid(col, row)) { body.x = (col + 1) * TILE; return true }
        }
      }
    }
    return false
  }

  /** Move a body up or down. Rising, a solid block or the lid stops its head;
   *  falling, it lands on the top of the first block (solid or ledge) its feet
   *  cross. A body standing on a block and pulled down by gravity lands again
   *  where it stands, which is how standing works. */
  moveY(body: Box, dy: number): VerticalMove {
    const result: VerticalMove = { landed: false, bumped: false }
    // An infinite move would split into infinitely many steps and never return.
    if (dy === 0 || !Number.isFinite(dy)) return result
    const steps = Math.ceil(Math.abs(dy) / MAX_MOVE)
    const part = dy / steps
    for (let i = 0; i < steps; i++) {
      if (part < 0) {
        const wasBelowLid = body.y >= 0
        const before = body.y
        body.y += part
        if (wasBelowLid && body.y < 0) { body.y = 0; result.bumped = true; return result }
        const row = this.rowOf(body.y + EPSILON)
        const left = this.columnOf(body.x + 1)
        const right = this.columnOf(body.x + body.w - 1 - EPSILON)
        for (let col = left; col <= right; col++) {
          if (this.isSolid(col, row)) {
            // A head already level with that solid cell (a body brushing a
            // pillar's side) stays put: the cell's underside lies below it,
            // and moving there would sink the feet into the ground.
            body.y = Math.min(before, (row + 1) * TILE)
            result.bumped = true
            return result
          }
        }
      } else {
        const before = body.y + body.h
        const after = before + part
        const [from, to] = this.footColumns(body)
        const first = Math.ceil((before - EPSILON) / TILE)
        const last = Math.floor(after / TILE)
        for (let row = first; row <= last; row++) {
          if (row < 0 || row >= this.rows) continue
          for (let col = from; col <= to; col++) {
            if (this.isBlock(col, row)) { body.y = row * TILE - body.h; result.landed = true; return result }
          }
        }
        body.y += part
      }
    }
    return result
  }

  /** A body that fell out of a floor pit comes back in above the top, still
   *  falling. True when it wrapped. A tall round never wraps. */
  wrap(body: Box): boolean {
    if (!this.wraps || body.y <= this.height) return false
    body.y -= this.height + body.h
    return true
  }

  // ── what is around a body ──────────────────────────────────────────────

  /** Is the body standing on a block right now? */
  standsOnBlock(body: Box): boolean {
    const row = this.#footRow(body)
    if (row === null) return false
    const [from, to] = this.footColumns(body)
    for (let col = from; col <= to; col++) if (this.isBlock(col, row)) return true
    return false
  }

  /** Is the body standing on a trampoline right now (either foot will do)? */
  standsOnTrampoline(body: Box): boolean {
    const row = this.#footRow(body)
    if (row === null) return false
    const [from, to] = this.footColumns(body)
    for (let col = from; col <= to; col++) if (this.isTrampoline(col, row)) return true
    return false
  }

  /** The row whose top the body's feet are on (within half a unit), if any. */
  #footRow(body: Box): number | null {
    const bottom = body.y + body.h
    const row = Math.round(bottom / TILE)
    if (Math.abs(row * TILE - bottom) > 0.5 || row < 0 || row >= this.rows) return null
    return row
  }

  /** Would a few more units of walking take the front foot off the edge? */
  edgeAhead(body: Box, facing: number): boolean {
    const row = Math.round((body.y + body.h) / TILE)
    const col = this.columnOf(facing > 0 ? body.x + body.w + 2 : body.x - 2)
    return !this.isBlock(col, row)
  }

  /** Is a solid block right in front of the body? */
  wallAhead(body: Box, facing: number): boolean {
    const col = this.columnOf(facing > 0 ? body.x + body.w + 1 : body.x - 1)
    const [top, bottom] = this.#bodyRows(body, 2)
    for (let row = top; row <= bottom; row++) if (this.isSolid(col, row)) return true
    return false
  }

  /** How many rows up the nearest ledge a standing body could jump onto is,
   *  looking at most `maxRows` up; null when there is none or a solid block
   *  is in the way. */
  ledgeAbove(body: Box, maxRows: number): number | null {
    const standing = Math.round((body.y + body.h) / TILE)
    const [from, to] = this.footColumns(body)
    for (let up = 1; up <= maxRows; up++) {
      const row = standing - up
      if (row < 1) return null
      let ledge = false
      for (let col = from; col <= to; col++) {
        if (this.isSolid(col, row)) return null
        // A body is more than a tile tall, so it needs both rows above the ledge.
        if (this.isLedge(col, row) && !this.isSolid(col, row - 1) && !this.isSolid(col, row - 2)) ledge = true
      }
      if (ledge) return up
    }
    return null
  }

  // ── bubbles ────────────────────────────────────────────────────────────

  /** Is a circle stopped by the lid or by any block (solid or ledge)? */
  circleBlocked(x: number, y: number, radius: number): boolean {
    if (y - radius < 0) return true
    const left = this.columnOf(x - radius)
    const right = this.columnOf(x + radius - EPSILON)
    const top = this.rowOf(y - radius)
    const bottom = this.rowOf(y + radius - EPSILON)
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        if (this.isBlock(col, row) && circleTouchesBox(x, y, radius, this.cellBox(col, row))) return true
      }
    }
    return false
  }

  /** The nearest opening at least `width` cells wide in `row` on each side of
   *  `col`, looking at most `limit` columns away: the x of the opening's
   *  centre, or null. The side walls are never part of an opening. */
  openingsInRow(row: number, col: number, width: number, limit: number): { left: number | null; right: number | null } {
    const open = (start: number): boolean => {
      if (start < 1 || start + width - 1 > ROUND_COLUMNS - 2) return false
      for (let c = start; c < start + width; c++) if (this.isBlock(c, row)) return false
      return true
    }
    let left: number | null = null
    let right: number | null = null
    for (let step = 0; step <= limit && (left === null || right === null); step++) {
      const leftStart = col - step - width + 1
      const rightStart = col + step
      if (left === null && open(leftStart)) left = (leftStart + width / 2) * TILE
      if (right === null && open(rightStart)) right = (rightStart + width / 2) * TILE
    }
    return { left, right }
  }

  /** Every place a one-tile item can rest: the top of a block with two free
   *  cells above it, between the walls. A trampoline is never one: nothing
   *  rests on it. x is the cell's centre, y its top. */
  restingSpots(): { x: number; y: number }[] {
    const spots: { x: number; y: number }[] = []
    for (let row = 2; row < this.rows; row++) {
      for (let col = 1; col < ROUND_COLUMNS - 1; col++) {
        if (this.isBlock(col, row) && !this.isTrampoline(col, row) && !this.isBlock(col, row - 1) && !this.isSolid(col, row - 2)) {
          spots.push({ x: (col + 0.5) * TILE, y: row * TILE })
        }
      }
    }
    return spots
  }
}
