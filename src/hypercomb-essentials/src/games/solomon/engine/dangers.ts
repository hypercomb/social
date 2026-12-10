// games/solomon/engine/dangers.ts
//
// The Tower's dangers: roots, crumble, water, dark and draught, one a world.
// Each hook answers as if there were no danger until the dangers are built,
// so every room plays exactly as it always has.

import type { Cell } from '../rooms/room-format.js'
import type { Body, RoomWorld } from './types.js'

/** Runs the room's danger for one step. Nothing without a danger. */
export function updateDangers(world: RoomWorld, dt: number): void {
  if (!world.tower?.danger || dt <= 0) return
}

/** How much water slows a body: 1 is not at all. */
export function waterFactor(_world: RoomWorld, _body: Body): number { return 1 }

/** Whether the hero's head is under water. */
export function headUnder(_world: RoomWorld): boolean { return false }

/** The draught's push on a body, in pixels a second; signed, 0 is none. */
export function gustPush(_world: RoomWorld, _body: Body): number { return 0 }

/** Lights a sconce an ember reached; true when one was lit. */
export function lightSconce(_world: RoomWorld, _cell: Cell): boolean { return false }

/** A body standing on crumbling stone starts it crumbling. */
export function standsOnCrumble(_world: RoomWorld, _body: Body): void {}
