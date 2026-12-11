// games/solomon/engine/dangers.ts
//
// The Tower's dangers: roots, crumble, water, dark and draught, one a world.
// A room's danger starts the first time anything asks for it, runs on the
// world's clock (it stands still with the world in a Hush), and answers the
// hooks the hero, the foes, the embers and the candle ask. A room with no
// danger, and every room outside the Tower, answers as if there were none.

import type { Cell } from '../rooms/room-format.js'
import { TILE } from './constants.js'
import { holdCrumble, startCrumble, updateCrumble } from './danger-crumble.js'
import { lightCell, updateDark } from './danger-dark.js'
import { GUST_PX_S, LIGHT_TILES, WATER_SLOW_SHARE } from './danger-constants.js'
import { updateDraught } from './danger-draught.js'
import { updateRoots } from './danger-roots.js'
import { tideAt, updateWater } from './danger-water.js'
import { grounded } from './terrain.js'
import type { DangerState } from './tower-types.js'
import type { Body, Enemy, RoomWorld } from './types.js'

/** Foes the water never slows: they fly or drift. */
const FLOATERS = new Set(['ghost', 'neul', 'demonhead'])

/** The room's danger, started on first asking; null when the room has none.
 *  (A root bud that starts the room empty gets its stub on the first step.) */
export function dangerOf(world: RoomWorld): DangerState | null {
  const tower = world.tower
  if (!tower) return null
  if (tower.danger) return tower.danger
  const word = world.level.tower?.danger
  if (!word || word === 'none') return null
  const danger: DangerState = {
    word, t: 0, stubs: [], burnt: [], crumbling: [], laid: [], surface: world.rows, gust: 0, warn: false, lit: [],
  }
  tower.danger = danger
  if (word === 'crumble') danger.crumbling = startCrumble(world)
  if (word === 'water') danger.surface = tideAt(world, 0)
  if (word === 'dark') tower.light = LIGHT_TILES
  return danger
}

/** Runs the room's danger for one step. Nothing without a danger. */
export function updateDangers(world: RoomWorld, dt: number): void {
  const danger = dangerOf(world)
  if (!danger || !(dt >= 0)) return
  danger.t += dt
  switch (danger.word) {
    case 'roots': updateRoots(world, danger, dt); break
    case 'crumble': updateCrumble(world, danger, dt); break
    case 'water': updateWater(world, danger, dt); break
    case 'dark': updateDark(world, danger, dt); break
    case 'draught': updateDraught(world, danger, dt); break
  }
}

/** The water's top line in room pixels, or null when the room has no water. */
function waterLine(world: RoomWorld): number | null {
  const danger = dangerOf(world)
  return danger?.word === 'water' ? danger.surface * TILE : null
}

/** How much water slows a body: 1 is not at all. A body is in the water when
 *  its lowest edge is below the water's top. Flying and drifting foes are
 *  never slowed. */
export function waterFactor(world: RoomWorld, body: Body): number {
  const line = waterLine(world)
  if (line === null || body.y + body.h <= line) return 1
  if ('kind' in body && FLOATERS.has((body as Enemy).kind)) return 1
  return WATER_SLOW_SHARE
}

/** Whether the hero's head is under water: the candle burns faster then. */
export function headUnder(world: RoomWorld): boolean {
  const line = waterLine(world)
  return line !== null && world.player.y >= line
}

/** True when the body is off the ground: the hero by her own footing, anything else by the stone under it. */
function airborne(world: RoomWorld, body: Body): boolean {
  return body === world.player ? !world.onGround : !grounded(world, body)
}

/** The wind's push on a body, in pixels a second; signed, 0 is none. Only the
 *  hero and the owlets feel it, and only in the air. The room's draught and a
 *  boss's own wind add up. */
export function gustPush(world: RoomWorld, body: Body): number {
  if (!world.tower) return 0
  const danger = dangerOf(world)
  const boss = world.tower.boss
  const push = (danger?.word === 'draught' ? danger.gust * GUST_PX_S : 0) + (boss && !boss.down ? boss.wind : 0)
  if (push === 0) return 0
  if (body !== world.player && (body as Enemy).kind !== 'neul') return 0
  return airborne(world, body) ? push : 0
}

/** Lights a sconce an ember reached; true when one was lit. */
export function lightSconce(world: RoomWorld, cell: Cell): boolean {
  const danger = dangerOf(world)
  return !!danger && lightCell(world, danger, cell)
}

/** A body standing on crumbling stone starts it crumbling. */
export function standsOnCrumble(world: RoomWorld, body: Body): void {
  const danger = dangerOf(world)
  if (danger?.word === 'crumble') holdCrumble(world, danger, body)
}
