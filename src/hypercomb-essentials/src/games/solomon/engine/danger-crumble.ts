// games/solomon/engine/danger-crumble.ts
//
// The crumbling stone of the Kiln Halls. A crumble stone holds a moment after
// a body lands on it (shaking toward the end), falls away, and forms again a
// while later, waiting while anything stands in its cell. Foes set it off as
// the hero does. A stone the hero lays herself is hers and never crumbles.

import { BRICK, EMPTY, type Cell } from '../rooms/room-format.js'
import { TILE } from './constants.js'
import { CRUMBLE_GONE_S, CRUMBLE_HOLD_S, DANGER_EPSILON } from './danger-constants.js'
import { emitEvent } from './events.js'
import { rectOverlapsCell, setTile, solidAt } from './terrain.js'
import type { CrumbleStone, DangerState } from './tower-types.js'
import type { Body, RoomWorld } from './types.js'

/** The room's crumble stones as they stand at its start. */
export function startCrumble(world: RoomWorld): CrumbleStone[] {
  return (world.level.tower?.marks.crumble ?? []).map(cell => (
    solidAt(world, cell.col, cell.row) ? { cell, held: false, t: 0 } : { cell, held: false, t: 0, gone: CRUMBLE_GONE_S }
  ))
}

/** True when the body's feet rest on top of the cell. */
function standsOn(body: Body, cell: Cell): boolean {
  const top = cell.row * TILE
  return Math.abs(body.y + body.h - top) <= 1 && body.x < (cell.col + 1) * TILE && body.x + body.w > cell.col * TILE
}

/** Something stands in the cell: the hero, a live foe or the boss. */
function occupied(world: RoomWorld, cell: Cell): boolean {
  if (rectOverlapsCell(world.player, cell.col, cell.row)) return true
  if (world.enemies.some(e => e.alive && rectOverlapsCell(e, cell.col, cell.row))) return true
  const boss = world.tower?.boss
  return !!boss && !boss.down && rectOverlapsCell(boss.body, cell.col, cell.row)
}

/** Starts the hold of any standing stone this body has just landed on. */
export function holdCrumble(world: RoomWorld, danger: DangerState, body: Body): void {
  for (const stone of danger.crumbling) {
    if (stone.held || stone.gone !== undefined || !standsOn(body, stone.cell)) continue
    stone.held = true
    stone.t = 0
    emitEvent(world, { type: 'danger', danger: 'crumble', phase: 'warn', cell: stone.cell })
  }
}

/** Every standing crumble stone falls away at once (Mother Kiln's quake). */
export function crumbleAll(world: RoomWorld, danger: DangerState): void {
  for (const stone of danger.crumbling) if (stone.gone === undefined) fallAway(world, stone)
}

function fallAway(world: RoomWorld, stone: CrumbleStone): void {
  setTile(world, stone.cell.col, stone.cell.row, EMPTY)
  stone.held = false
  stone.t = 0
  stone.gone = CRUMBLE_GONE_S
  emitEvent(world, { type: 'danger', danger: 'crumble', phase: 'start', cell: stone.cell })
}

/** Runs the crumbling stone for one step: holds run down, gone stones come
 *  back, then any body standing on a stone starts its hold (from the next step). */
export function updateCrumble(world: RoomWorld, danger: DangerState, dt: number): void {
  for (let i = danger.crumbling.length - 1; i >= 0; i--) {
    const stone = danger.crumbling[i]!
    const { col, row } = stone.cell
    if (stone.gone === undefined) {
      // A standing stone that is no longer there (lifted, smashed) is gone, and comes back in time.
      if (!solidAt(world, col, row)) { fallAway(world, stone); continue }
      if (!stone.held) continue
      stone.t += dt
      if (stone.t >= CRUMBLE_HOLD_S - DANGER_EPSILON) fallAway(world, stone)
      continue
    }
    // A stone the hero laid in the empty cell is hers: it leaves the crumbling for good.
    if (solidAt(world, col, row)) {
      danger.crumbling.splice(i, 1)
      danger.laid.push(stone.cell)
      continue
    }
    stone.gone = Math.max(0, stone.gone - dt)
    if (stone.gone > DANGER_EPSILON || occupied(world, stone.cell)) continue
    setTile(world, col, row, BRICK)
    delete stone.gone
    emitEvent(world, { type: 'danger', danger: 'crumble', phase: 'end', cell: stone.cell })
  }
  const boss = world.tower?.boss
  const bodies: Body[] = [...(world.onGround ? [world.player] : []), ...world.enemies.filter(e => e.alive)]
  if (boss && !boss.down) bodies.push(boss.body)
  for (const body of bodies) holdCrumble(world, danger, body)
}
