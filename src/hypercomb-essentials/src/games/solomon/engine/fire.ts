// games/solomon/engine/fire.ts
//
// Embers the hero throws and the shots foes fire.

import { BRICK, CRACKED, EMPTY, WALL } from '../rooms/room-format.js'
import {
  FIRE_COOLDOWN, FIRE_DUCK_Y_RATIO, FIRE_FLASH_T, FIRE_LIFE, FIRE_R, FIRE_SPEED, FIRE_Y_RATIO, SHOT_LIFE,
  SHOT_SPEED, SMASH_SHOT_T, TILE,
} from './constants.js'
import { emitEvent } from './events.js'
import { roomWidth, setTile, solidAt, tileAt } from './terrain.js'
import type { Fireball, RoomWorld, Shot } from './types.js'
import { revealAt } from './wand.js'
import { killEnemy } from './world.js'

/** Throw the oldest ember on the roll, if any and the hand is ready. */
export function throwEmber(world: RoomWorld): void {
  if (world.state !== 'playing') return
  if (world.fireCooldown > 0 || world.ammo.length === 0) return
  const isSuper = world.ammo.shift() === true
  world.fireCooldown = FIRE_COOLDOWN
  const p = world.player
  const fy = (p.y + p.h) - TILE * (world.ducking ? FIRE_DUCK_Y_RATIO : FIRE_Y_RATIO)
  const fx = world.facing > 0 ? p.x + p.w : p.x - FIRE_R
  world.fireballs.push({ x: fx, y: fy, vx: world.facing * FIRE_SPEED, life: FIRE_LIFE, super: isSuper })
  emitEvent(world, { type: 'fire', super: isSuper })
  world.conjureFlash = FIRE_FLASH_T
}

export function updateFireballs(world: RoomWorld, dt: number): void {
  if (world.fireCooldown > 0) world.fireCooldown = Math.max(0, world.fireCooldown - dt)
  if (world.fireballs.length === 0) return
  const survive: Fireball[] = []
  for (const f of world.fireballs) {
    f.x += f.vx * dt
    f.life -= dt
    const col = Math.floor(f.x / TILE), row = Math.floor(f.y / TILE)
    if (f.life <= 0 || f.x < 0 || f.x > roomWidth(world) || solidAt(world, col, row)) continue
    let consumed = false
    for (const e of world.enemies) {
      if (!e.alive || e.kind === 'panel') continue
      if (f.x > e.x && f.x < e.x + e.w && f.y > e.y && f.y < e.y + e.h) {
        killEnemy(world, e, 'fire')
        if (!f.super) { consumed = true; break }
      }
    }
    if (!consumed) survive.push(f)
  }
  world.fireballs = survive
}

export function updateShots(world: RoomWorld, dt: number): void {
  if (world.shots.length === 0) return
  const survive: Shot[] = []
  for (const s of world.shots) {
    s.x += s.vx * dt
    s.life -= dt
    const col = Math.floor(s.x / TILE), row = Math.floor(s.y / TILE)
    if (s.life <= 0 || s.x < 0 || s.x > roomWidth(world)) continue
    const t = tileAt(world, col, row)
    if (t === WALL) continue
    if (t === BRICK || t === CRACKED) {
      setTile(world, col, row, EMPTY)
      revealAt(world, col, row)
      world.smashCell = { col, row }
      world.smashFlash = SMASH_SHOT_T
      emitEvent(world, { type: 'smash', cell: world.smashCell })
      continue
    }
    survive.push(s)
  }
  world.shots = survive
}

export function fireShot(world: RoomWorld, x: number, y: number, dir: 1 | -1): void {
  world.shots.push({ x, y, vx: dir * SHOT_SPEED, life: SHOT_LIFE })
  emitEvent(world, { type: 'shot', cell: { col: Math.floor(x / TILE), row: Math.floor(y / TILE) } })
}
