// games/solomon/engine/wand.ts
//
// The wand: lay or lift a stone in the cell the hero faces, uncover a secret,
// and the dowsing hum that says one sleeps nearby.

import { BRICK, CRACKED, EMPTY, WALL, type Cell } from '../rooms/room-format.js'
import { CAST_FLASH_T, RESONANCE_CELLS, RESONANCE_HOT_T, RESONANCE_WARM_T, REVEAL_POP_T, TILE } from './constants.js'
import { emitEvent } from './events.js'
import { inBounds, rectOverlapsCell, rectSolid, setTile, tileAt } from './terrain.js'
import type { RoomWorld } from './types.js'
import { killEnemy } from './world.js'

/** The cell the wand aims at: the column the hero faces, at body height
 *  standing or one row lower ducking. In the air, intent wins over position:
 *  while rising it aims one row above the takeoff row (jump and cast always
 *  reaches the stone overhead, even under a low ceiling), and it stays there
 *  through the top of the arc so the hang can never aim two rows up. Only
 *  after falling back below the takeoff row does it follow the feet again
 *  (the cast that saves a fall off a ledge). */
export function targetCell(world: RoomWorld): Cell {
  const footRow = Math.floor((world.player.y + world.player.h - 1) / TILE)
  const centerCol = Math.floor((world.player.x + world.player.w / 2) / TILE)
  let row: number
  if (world.onGround || world.ducking) row = footRow + (world.ducking ? 1 : 0)
  else if (world.player.vy < 0) row = world.groundRow - 1
  else row = Math.max(footRow, world.groundRow - 1)
  return { col: centerCol + world.facing, row }
}

export function castWand(world: RoomWorld): 'conjure' | 'dispel' | 'blocked' {
  if (world.state !== 'playing') return 'blocked'
  const { col, row } = targetCell(world)
  if (!inBounds(world, col, row)) return 'blocked'
  const t = tileAt(world, col, row)
  if (t === WALL) return 'blocked'
  if (t === BRICK || t === CRACKED) {
    setTile(world, col, row, EMPTY)
    if (!revealAt(world, col, row)) pingResonance(world, col, row)
    world.conjureFlash = CAST_FLASH_T
    emitEvent(world, { type: 'cast', cell: { col, row }, made: false })
    return 'dispel'
  }
  // A secret hides in an empty cell: the wand uncovers it instead of laying a
  // stone. (A deep secret stays asleep: the stone forms over it, and only
  // breaking that stone brings it to light.)
  if (revealSecret(world, col, row)) {
    world.conjureFlash = CAST_FLASH_T
    emitEvent(world, { type: 'secret', cell: { col, row }, deep: false })
    return 'conjure'
  }
  if (!ejectFromCell(world, col, row)) return 'blocked'
  setTile(world, col, row, BRICK)
  world.conjureFlash = CAST_FLASH_T
  pingResonance(world, col, row)
  emitEvent(world, { type: 'cast', cell: { col, row }, made: true })
  for (const e of world.enemies) {
    if (e.alive && e.kind !== 'panel' && rectOverlapsCell(e, col, row)) killEnemy(world, e, 'crush')
  }
  return 'conjure'
}

/** A stone laid where the hero stands pushes the hero out the back, if there
 *  is room. False when there is none. */
export function ejectFromCell(world: RoomWorld, col: number, row: number): boolean {
  const p = world.player
  if (!rectOverlapsCell(p, col, row)) return true
  const nx = world.facing > 0 ? col * TILE - p.w : (col + 1) * TILE
  if (rectSolid(world, nx, p.y, p.w, p.h)) return false
  p.x = nx
  p.vx = 0
  return true
}

/** Uncover hidden pickups in a broken stone's cell. A walled-in deep secret
 *  pays out as a found secret, not a plain reveal. True if anything came to light. */
export function revealAt(world: RoomWorld, col: number, row: number): boolean {
  let found = false
  for (const it of world.items) {
    if (!it.taken && it.hidden && it.col === col && it.row === row) {
      it.hidden = false
      it.reveal = REVEAL_POP_T
      found = true
      if (it.secret) emitEvent(world, { type: 'secret', cell: { col, row }, deep: !!it.deep })
      else emitEvent(world, { type: 'reveal', cell: { col, row }, deep: !!it.deep })
    }
  }
  return found
}

/** Uncover a secret (a hidden pickup in an empty cell) the wand aims at. Deep
 *  ones stay asleep here, so the cast walls them in. True if anything showed. */
export function revealSecret(world: RoomWorld, col: number, row: number): boolean {
  let found = false
  for (const it of world.items) {
    if (!it.taken && it.hidden && it.secret && !it.deep && it.col === col && it.row === row) { it.hidden = false; it.reveal = REVEAL_POP_T; found = true }
  }
  return found
}

/** The dowsing hum: a cast within two cells of a sleeping secret makes the
 *  wand ring, and within one it rings hot. It never names the cell. */
export function pingResonance(world: RoomWorld, col: number, row: number): void {
  let d = Infinity
  for (const it of world.items) {
    if (it.taken || !it.hidden || !it.secret) continue
    d = Math.min(d, Math.max(Math.abs(it.col - col), Math.abs(it.row - row)))
  }
  if (d > RESONANCE_CELLS) return
  emitEvent(world, { type: 'resonance', cell: { col, row }, hot: d <= 1 })
  world.resonanceHot = d <= 1
  world.resonanceT = d <= 1 ? RESONANCE_HOT_T : RESONANCE_WARM_T
}
