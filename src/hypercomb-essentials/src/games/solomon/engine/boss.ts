// games/solomon/engine/boss.ts
//
// The Tower's bosses, one at the top of each world. Each hook answers as if
// there were no boss until the bosses are built.

import type { Cell } from '../rooms/room-format.js'
import type { RoomWorld } from './types.js'

/** Runs the room's boss for one step. Nothing without a boss. */
export function updateBoss(world: RoomWorld, dt: number): void {
  if (!world.tower?.boss || dt <= 0) return
}

/** An ember or a crushing stone reached this cell; true when it hurt the boss. */
export function hitBoss(_world: RoomWorld, _cell: Cell, _verb: 'ember' | 'crush'): boolean { return false }
