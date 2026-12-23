// games/solomon/engine/danger-dark.ts
//
// The dark of the Clock Loft. Her lantern lights a few tiles around her and
// an ember lights a sconce for the rest of the room. The engine keeps only
// the light and the sconces; the art hides what lies outside them, and the
// solver ignores the dark.

import type { Cell } from '../rooms/room-format.js'
import { TILE } from './constants.js'
import { LIGHT_TILES } from './danger-constants.js'
import { emitEvent } from './events.js'
import type { DangerState } from './tower-types.js'
import type { RoomWorld } from './types.js'

/** Lights the sconce in this cell if there is one and it is still dark. True when it was lit now. */
export function lightCell(world: RoomWorld, danger: DangerState, cell: Cell): boolean {
  const sconce = world.level.tower?.marks.sconces.find(c => c.col === cell.col && c.row === cell.row)
  if (!sconce || danger.lit.some(c => c.col === cell.col && c.row === cell.row)) return false
  danger.lit.push(sconce)
  emitEvent(world, { type: 'sconce', cell: sconce })
  return true
}

/** Runs the dark for one step: the lantern's reach, and embers reaching sconces.
 *  An ember lights the sconce it is in or is about to strike (a sconce on a
 *  wall stops it), and is spent on it. */
export function updateDark(world: RoomWorld, danger: DangerState, dt: number): void {
  if (world.tower) world.tower.light = LIGHT_TILES
  if (world.fireballs.length === 0) return
  world.fireballs = world.fireballs.filter(f => {
    const row = Math.floor(f.y / TILE)
    if (lightCell(world, danger, { col: Math.floor(f.x / TILE), row })) return false
    return !lightCell(world, danger, { col: Math.floor((f.x + f.vx * dt) / TILE), row })
  })
}
