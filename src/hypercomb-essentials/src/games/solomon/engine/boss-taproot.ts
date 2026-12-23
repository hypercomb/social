// games/solomon/engine/boss-taproot.ts
//
// Old Taproot, the boss at the top of the Root Cellars: a fat root bulb on
// short legs. It walks toward the hero (it cannot climb a step), plants
// itself, sends root stones up out of the floor in a line toward her, then
// lifts its crown and shows the heart-knot above it; when the crown closes
// the root stones sink back into the floor, so its own run never walls its
// path. At half its hits it walks a shorter while and its root run is longer.

import { BRICK, EMPTY } from '../rooms/room-format.js'
import { TILE } from './constants.js'
import {
  BOSS_PHASE2_RATE, TAPROOT_OPEN_S, TAPROOT_PLANT_S, TAPROOT_SPEED, TAPROOT_SPROUTS, TAPROOT_SPROUTS_PHASE2,
  TAPROOT_SPROUT_GAP_S, TAPROOT_WALK_S,
} from './boss-constants.js'
import { DANGER_EPSILON } from './danger-constants.js'
import { emitEvent } from './events.js'
import { grounded, inBounds, rectOverlapsCell, setTile, solidAt, tileAt } from './terrain.js'
import type { BossKit, BossState } from './tower-types.js'
import type { RoomWorld } from './types.js'
import { killEnemy } from './world.js'

/** The heart-knot: the cell above its front half. */
function heartKnot(boss: BossState): { col: number; row: number } {
  const b = boss.body
  return { col: Math.floor((boss.facing > 0 ? b.x + b.w - 1 : b.x) / TILE), row: Math.floor(b.y / TILE) - 1 }
}

/** One root stone of the run, `n` cells beyond its front, at its feet. False
 *  when stone or the room's edge ends the run. It never grows into the hero:
 *  that cell is passed over. A foe in the cell is crushed, as by her own stone. */
function sprout(world: RoomWorld, boss: BossState, n: number): boolean {
  const b = boss.body
  // The first whole cell clear of its body, even when it stopped between cells.
  const front = boss.facing > 0 ? Math.ceil((b.x + b.w) / TILE) : Math.floor(b.x / TILE) - 1
  const cell = { col: front + boss.facing * n, row: Math.floor((b.y + b.h - 1) / TILE) }
  if (!inBounds(world, cell.col, cell.row) || solidAt(world, cell.col, cell.row)) return false
  if (rectOverlapsCell(world.player, cell.col, cell.row)) return true
  for (const e of world.enemies) {
    if (e.alive && e.kind !== 'panel' && rectOverlapsCell(e, cell.col, cell.row)) killEnemy(world, e, 'crush')
  }
  setTile(world, cell.col, cell.row, BRICK)
  boss.sprouted.push(cell)
  emitEvent(world, { type: 'danger', danger: 'roots', phase: 'start', cell })
  return true
}

/** The last run's root stones sink back into the floor (each one still
 *  standing); its path along the floor is open again. */
export function sinkRoots(world: RoomWorld, boss: BossState): void {
  for (const cell of boss.sprouted) {
    if (tileAt(world, cell.col, cell.row) !== BRICK) continue
    setTile(world, cell.col, cell.row, EMPTY)
    emitEvent(world, { type: 'danger', danger: 'roots', phase: 'end', cell })
  }
  boss.sprouted = []
}

/** Runs Old Taproot for one step. */
export function updateTaproot(world: RoomWorld, boss: BossState, dt: number, kit: BossKit): void {
  boss.flying = false
  boss.t += dt
  if (boss.mode === 'start') { boss.mode = 'walk'; boss.t = 0 }
  if (boss.mode === 'walk') {
    const p = world.player, b = boss.body
    const toward = p.x + p.w / 2 - (b.x + b.w / 2)
    if (Math.abs(toward) >= TILE / 2) boss.facing = toward > 0 ? 1 : -1
    if (grounded(world, b) && Math.abs(toward) >= TILE / 2) kit.walk(boss.facing * TAPROOT_SPEED * dt)
    if (boss.t >= TAPROOT_WALK_S * (boss.phase === 2 ? BOSS_PHASE2_RATE : 1) - DANGER_EPSILON) { boss.mode = 'plant'; boss.t = 0 }
    return
  }
  if (boss.mode === 'plant') {
    if (boss.t >= TAPROOT_PLANT_S - DANGER_EPSILON) { boss.mode = 'sprout'; boss.t = 0; boss.count = 0 }
    return
  }
  if (boss.mode === 'sprout') {
    const run = boss.phase === 2 ? TAPROOT_SPROUTS_PHASE2 : TAPROOT_SPROUTS
    while (boss.count < run && boss.t >= boss.count * TAPROOT_SPROUT_GAP_S - DANGER_EPSILON) {
      boss.count = sprout(world, boss, boss.count) ? boss.count + 1 : run
    }
    if (boss.count >= run) { boss.mode = 'open'; boss.t = 0 }
    return
  }
  // 'open': the crown is up and the heart-knot shows.
  boss.crushCell = boss.emberCell = heartKnot(boss)
  if (boss.t >= TAPROOT_OPEN_S - DANGER_EPSILON) { sinkRoots(world, boss); boss.mode = 'walk'; boss.t = 0; boss.count = 0 }
}
