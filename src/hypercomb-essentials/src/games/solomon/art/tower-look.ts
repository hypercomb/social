// games/solomon/art/tower-look.ts
//
// How the Tower's worlds look: each world's stone, and its danger drawn over
// the room (water, the dark, gusts, roots, crumbling stone). Until they are
// drawn, a world wears the default stone and a danger draws nothing.

import type { RoomWorld } from '../engine/types.js'
import type { WorldLook } from '../rooms/room-format.js'
import { themePal, type RoomPalette } from './palette.js'

/** Draws the room's danger over the room. */
export function drawDanger(_ctx: CanvasRenderingContext2D, _world: RoomWorld, _time: number): void {}

/** A world's stone. */
export function towerPalette(_look: WorldLook): RoomPalette {
  return themePal(undefined)
}
