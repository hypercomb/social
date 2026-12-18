// games/solomon/engine/fire.ts
//
// Embers the hero throws and the shots foes fire.

import { BRICK, CRACKED, EMPTY, WALL } from '../rooms/room-format.js'
import { hitBoss } from './boss.js'
import {
  FIRE_COOLDOWN, FIRE_DUCK_Y_RATIO, FIRE_FLASH_T, FIRE_LIFE, FIRE_R, FIRE_SPEED, FIRE_Y_RATIO, GRAVITY, MAX_FALL,
  SHOT_BOX, SHOT_LIFE, SHOT_SPEED, SMASH_SHOT_T, TILE,
} from './constants.js'
import { lightSconce, waterFactor } from './dangers.js'
import { emitEvent } from './events.js'
import { COAL_BURN_T, SLAG_COOL_T, SLAG_HALF } from './rules-constants.js'
import { rectOverlapsCell, roomHeight, roomWidth, setTile, solidAt, tileAt } from './terrain.js'
import type { Fireball, RoomWorld, Shot } from './types.js'
import { revealAt } from './wand.js'
import { killEnemy } from './world.js'

/** The Tower's foe shots. A coal is lobbed and burns where it lands; a slag
 *  ball rolls along the floor, falls off ledges and cools into a stone where
 *  it stops; a spark and a grit fly straight. None of them breaks a stone. */
export type TowerShotKind = 'coal' | 'slag' | 'spark' | 'grit'
export interface TowerShotState {
  kind: TowerShotKind
  vy: number
  /** Seconds a coal still burns once landed, or a ball has stood still. */
  rest: number
}
export type TowerShot = Shot & { towerShot?: TowerShotState }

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
  world.castLift = false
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
    if (world.tower && emberSpent(world, f, col, row)) continue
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

/** An ember in a Tower room dies in water, lights a sconce it reaches, or is
 *  spent on a boss's open weak spot. True when it is gone. */
function emberSpent(world: RoomWorld, f: Fireball, col: number, row: number): boolean {
  if (waterFactor(world, { x: f.x - FIRE_R, y: f.y - FIRE_R, w: FIRE_R * 2, h: FIRE_R * 2, vx: f.vx, vy: 0 }) < 1) return true
  const cell = { col, row }
  if (lightSconce(world, cell)) return true
  return !!world.tower?.boss && hitBoss(world, cell, 'ember')
}

/** Foe shots fly. With `freezeFoes` they hang where they are. */
export function updateShots(world: RoomWorld, dt: number): void {
  if (world.shots.length === 0 || world.rules.freezeFoes) return
  const survive: Shot[] = []
  for (const s of world.shots) {
    const tower = (s as TowerShot).towerShot
    if (tower) { if (stepTowerShot(world, s, tower, dt)) survive.push(s); continue }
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

/** A Tower foe's shot leaves: `vx` and `vy` are its own speeds. */
export function fireTowerShot(world: RoomWorld, kind: TowerShotKind, x: number, y: number, vx: number, vy: number, life: number): TowerShot {
  const shot: TowerShot = { x, y, vx, life, towerShot: { kind, vy, rest: 0 } }
  world.shots.push(shot)
  emitEvent(world, { type: 'shot', cell: { col: Math.floor(x / TILE), row: Math.floor(y / TILE) } })
  return shot
}

/** One step of a Tower shot. False when it is gone. */
function stepTowerShot(world: RoomWorld, s: Shot, tower: TowerShotState, dt: number): boolean {
  if (tower.kind === 'slag') return rollSlag(world, s, tower, dt)
  if (tower.kind === 'coal') {
    if (tower.rest > 0) { tower.rest -= dt; return tower.rest > 0 }
    tower.vy = Math.min(tower.vy + GRAVITY * dt, MAX_FALL)
    const y0 = s.y
    s.x += s.vx * dt
    s.y += tower.vy * dt
    s.life -= dt
    if (s.life <= 0 || s.x < 0 || s.x > roomWidth(world) || s.y > roomHeight(world)) return false
    const col = Math.floor(s.x / TILE), row = Math.floor(s.y / TILE)
    if (!solidAt(world, col, row)) return true
    // Coming down onto stone it lands and burns there; into a wall or a ceiling it is gone.
    if (tower.vy <= 0 || solidAt(world, col, Math.floor(y0 / TILE))) return false
    s.y = row * TILE - SHOT_BOX
    s.vx = 0
    tower.vy = 0
    tower.rest = COAL_BURN_T
    return true
  }
  s.x += s.vx * dt
  s.life -= dt
  if (s.life <= 0 || s.x < 0 || s.x > roomWidth(world)) return false
  return !solidAt(world, Math.floor(s.x / TILE), Math.floor(s.y / TILE))
}

/** A slag ball rolls until stone stops it, falls where the floor ends, and
 *  once it has stood still long enough cools into a stone in its cell (it
 *  waits while a body is in the way). */
function rollSlag(world: RoomWorld, s: Shot, tower: TowerShotState, dt: number): boolean {
  if (s.vx !== 0) {
    const nx = s.x + s.vx * dt
    const lead = nx + Math.sign(s.vx) * SLAG_HALF
    if (solidAt(world, Math.floor(lead / TILE), Math.floor(s.y / TILE))) s.vx = 0
    else s.x = nx
    s.life -= dt
  }
  tower.vy = Math.min(tower.vy + GRAVITY * dt, MAX_FALL)
  const ny = s.y + tower.vy * dt
  const footRow = Math.floor((ny + SLAG_HALF) / TILE)
  if (solidAt(world, Math.floor(s.x / TILE), footRow)) { s.y = footRow * TILE - SLAG_HALF; tower.vy = 0 } else s.y = ny
  if (s.life <= 0 || s.y > roomHeight(world)) return false
  if (s.vx !== 0 || tower.vy !== 0) return true
  tower.rest += dt
  if (tower.rest < SLAG_COOL_T) return true
  const col = Math.floor(s.x / TILE), row = Math.floor(s.y / TILE)
  if (tileAt(world, col, row) !== EMPTY) return false
  if (rectOverlapsCell(world.player, col, row) || world.enemies.some(e => e.alive && rectOverlapsCell(e, col, row))) return true
  setTile(world, col, row, BRICK)
  return false
}
