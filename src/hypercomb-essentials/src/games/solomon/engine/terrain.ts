// games/solomon/engine/terrain.ts
//
// The room's grid: what stands in a cell, and how a box meets the stone.

import { BRICK, CRACKED, EMPTY, WALL } from '../rooms/room-format.js'
import { TILE } from './constants.js'
import type { Body, RoomWorld } from './types.js'

/** The room's width in pixels. */
export function roomWidth(world: RoomWorld): number { return world.cols * TILE }

/** The room's height in pixels. */
export function roomHeight(world: RoomWorld): number { return world.rows * TILE }

export function inBounds(world: RoomWorld, col: number, row: number): boolean {
  return col >= 0 && col < world.cols && row >= 0 && row < world.rows
}

/** Outside the room is stone, except below an open bottom cell of a room with
 *  pits, which falls away forever. */
export function tileAt(world: RoomWorld, col: number, row: number): number {
  if (!inBounds(world, col, row)) {
    const below = world.level.pits && row >= world.rows && col >= 0 && col < world.cols
    return below && world.grid[(world.rows - 1) * world.cols + col] === EMPTY ? EMPTY : WALL
  }
  return world.grid[row * world.cols + col]!
}

export function setTile(world: RoomWorld, col: number, row: number, code: number): void {
  if (inBounds(world, col, row)) world.grid[row * world.cols + col] = code
}

export function solidAt(world: RoomWorld, col: number, row: number): boolean {
  const t = tileAt(world, col, row)
  return t === WALL || t === BRICK || t === CRACKED
}

/** A stone the wand or a head bump can clear (not the permanent kind). */
export function breakableAt(world: RoomWorld, col: number, row: number): boolean {
  const t = tileAt(world, col, row)
  return t === BRICK || t === CRACKED
}

export function rectSolid(world: RoomWorld, x: number, y: number, w: number, h: number): boolean {
  const c0 = Math.floor(x / TILE)
  const c1 = Math.floor((x + w - 1) / TILE)
  const r0 = Math.floor(y / TILE)
  const r1 = Math.floor((y + h - 1) / TILE)
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++)
      if (solidAt(world, c, r)) return true
  return false
}

export function rectOverlapsCell(b: Body, col: number, row: number): boolean {
  const cx = col * TILE, cy = row * TILE
  return b.x < cx + TILE && b.x + b.w > cx && b.y < cy + TILE && b.y + b.h > cy
}

/** Something solid one pixel under the box. */
export function grounded(world: RoomWorld, e: Body): boolean { return rectSolid(world, e.x, e.y + 1, e.w, e.h) }

/** A plain vertical move in half-tile slices that stops at stone. */
export function moveYSimple(world: RoomWorld, b: Body, dy: number): void {
  if (dy === 0) return
  const step = Math.sign(dy)
  let remaining = Math.abs(dy)
  while (remaining > 0) {
    const move = Math.min(remaining, TILE / 2)
    remaining -= move
    const ny = b.y + step * move
    if (!rectSolid(world, b.x, ny, b.w, b.h)) { b.y = ny; continue }
    b.vy = 0
    break
  }
}

/** Step `v` toward `target` by at most `maxDelta` (never past it). */
export function moveToward(v: number, target: number, maxDelta: number): number {
  if (v < target) return Math.min(v + maxDelta, target)
  if (v > target) return Math.max(v - maxDelta, target)
  return v
}
