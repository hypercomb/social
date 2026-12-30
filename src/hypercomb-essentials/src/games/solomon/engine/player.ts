// games/solomon/engine/player.ts
//
// The hero's body: running, jumping, ducking, bumping stones overhead. The
// hero's clock never slows, whatever the close fight does to the world.

import { BRICK, CRACKED, EMPTY } from '../rooms/room-format.js'
import {
  ACCEL_AIR, ACCEL_GROUND, ANIM_SKID_MIN, ANIM_WALK_MIN, APEX_BAND, APEX_GRAVITY, COYOTE_TIME, CROUCH_SPEED,
  DECEL_AIR, DECEL_GROUND, DUCK_H, FERN_BOOT_JUMP_SHARE, JUMP_BUFFER, JUMP_CUT, JUMP_V, LAND_FLASH_T, MAX_FALL, MOVE_SPEED,
  PLAYER_GRAVITY, PLAYER_H, SKID_ACCEL, SMASH_HEAD_SOFT_T, SMASH_HEAD_T, STEP_UP, TILE,
} from './constants.js'
import { gustPush, standsOnCrumble, waterFactor } from './dangers.js'
import { emitEvent } from './events.js'
import { WADE_JUMP_SHARE } from './rules-constants.js'
import { moveToward, rectSolid, roomHeight, setTile, tileAt } from './terrain.js'
import type { Body, PlayerAnim, RoomWorld } from './types.js'
import { revealAt, stirRifts } from './wand.js'
import { loseLife, towerRules } from './world.js'

/** A jump press: the buffer turns it into a takeoff on the next step the hero
 *  stands (or still has coyote time). */
export function pressJump(world: RoomWorld): void {
  if (world.state !== 'playing') return
  world.jumpBuffer = JUMP_BUFFER
}

export function updatePlayer(world: RoomWorld, dt: number): void {
  const p = world.player
  if (world.input.down && world.onGround && !world.ducking) engageDuck(world)
  else if (!world.input.down && world.ducking) tryStand(world)

  // A press arms the buffer; a release while still rising cuts the arc short.
  if (world.input.jump && !world.jumpHeldPrev) world.jumpBuffer = JUMP_BUFFER
  if (!world.input.jump && world.jumpHeldPrev && world.jumpActive && p.vy < 0) {
    p.vy *= JUMP_CUT
    world.jumpActive = false
  }
  world.jumpHeldPrev = world.input.jump

  // In a Tower room water slows her stride and shortens her jump.
  const wade = world.tower ? waterFactor(world, p) : 1

  // Takeoff before the coyote time runs down: a press on its last step still flies.
  if (world.jumpBuffer > 0 && (world.onGround || world.coyote > 0) && !world.ducking) {
    const floor = tileAt(world, Math.floor((p.x + p.w / 2) / TILE), Math.floor((p.y + p.h + 1) / TILE))
    const spring = world.onGround && (floor === BRICK || floor === CRACKED)
      && world.items.some(i => i.taken && i.relic === 'spring')
    p.vy = -JUMP_V * (wade < 1 ? WADE_JUMP_SHARE : 1) * (spring ? FERN_BOOT_JUMP_SHARE : 1)
    world.onGround = false
    world.coyote = 0
    world.jumpBuffer = 0
    world.jumpActive = true
    emitEvent(world, { type: 'jump' })
  }

  if (world.onGround) { world.coyote = COYOTE_TIME; world.jumpActive = false }
  else world.coyote = Math.max(0, world.coyote - dt)
  if (world.jumpBuffer > 0) world.jumpBuffer = Math.max(0, world.jumpBuffer - dt)
  if (world.landFlash > 0) world.landFlash = Math.max(0, world.landFlash - dt)

  const held = (world.input.left ? -1 : 0) + (world.input.right ? 1 : 0)
  if (held !== 0) world.facing = held as 1 | -1
  world.walking = held !== 0
  // Momentum: speed up toward the held pace, skid hard on a reversal, coast
  // down when nothing is held (a little more carry in the air).
  let target = held * (world.ducking ? CROUCH_SPEED : MOVE_SPEED)
  if (wade < 1) target *= wade
  const reversing = target !== 0 && Math.abs(p.vx) > 1 && Math.sign(target) !== Math.sign(p.vx)
  const rate = reversing ? (world.onGround ? SKID_ACCEL : ACCEL_AIR)
    : target !== 0 ? (world.onGround ? ACCEL_GROUND : ACCEL_AIR)
      : (world.onGround ? DECEL_GROUND : DECEL_AIR)
  p.vx = moveToward(p.vx, target, rate * dt)
  // The hang at the top of the arc is what makes a stone laid underneath land.
  const g = !world.onGround && Math.abs(p.vy) < APEX_BAND ? PLAYER_GRAVITY * APEX_GRAVITY : PLAYER_GRAVITY
  p.vy = Math.min(p.vy + g * dt, MAX_FALL)

  const wasGround = world.onGround
  const vyBefore = p.vy
  moveX(world, p, p.vx * dt)
  // A gust pushes her only while she is in the air.
  if (world.tower && !world.onGround) moveX(world, p, gustPush(world, p) * dt)
  moveYPlayer(world, p, p.vy * dt)
  if (!wasGround && world.onGround) {
    world.landFlash = LAND_FLASH_T; world.landVy = vyBefore
    emitEvent(world, { type: 'land', vy: vyBefore })
  }
  if (world.onGround) world.groundRow = Math.floor((p.y + p.h - 1) / TILE)
  if (world.tower && world.onGround) standsOnCrumble(world, p)

  world.playerAnim = animState(world, reversing)

  if (p.y > roomHeight(world) + TILE) loseLife(world, 'fall')
}

export function animState(world: RoomWorld, reversing: boolean): PlayerAnim {
  const p = world.player
  if (world.ducking) return Math.abs(p.vx) > ANIM_WALK_MIN ? 'duckWalk' : 'duck'
  if (!world.onGround) return p.vy < -APEX_BAND ? 'jump' : Math.abs(p.vy) <= APEX_BAND ? 'apex' : 'fall'
  if (world.landFlash > 0) return 'land'
  if (reversing && Math.abs(p.vx) > ANIM_SKID_MIN) return 'skid'
  return Math.abs(p.vx) > ANIM_WALK_MIN ? 'run' : 'idle'
}

export function engageDuck(world: RoomWorld): void {
  const p = world.player
  const footY = p.y + p.h
  p.h = DUCK_H
  p.y = footY - DUCK_H
  world.ducking = true
}

export function tryStand(world: RoomWorld): void {
  const p = world.player
  const footY = p.y + p.h
  const ny = footY - PLAYER_H
  if (rectSolid(world, p.x, ny, p.w, PLAYER_H)) return
  p.y = ny
  p.h = PLAYER_H
  world.ducking = false
}

export function moveX(world: RoomWorld, p: Body, dx: number): void {
  if (dx === 0) return
  const step = Math.sign(dx)
  let remaining = Math.abs(dx)
  while (remaining > 0) {
    const move = Math.min(remaining, TILE / 2)
    remaining -= move
    const nx = p.x + step * move
    if (!rectSolid(world, nx, p.y, p.w, p.h)) { p.x = nx; continue }
    if (world.onGround) {
      let lifted = false
      for (let lift = 2; lift <= STEP_UP; lift += 2) {
        if (!rectSolid(world, nx, p.y - lift, p.w, p.h)) { p.y -= lift; p.x = nx; lifted = true; break }
      }
      if (lifted) continue
    }
    p.vx = 0
    break
  }
}

export function moveYPlayer(world: RoomWorld, p: Body, dy: number): void {
  if (dy === 0) { groundCheck(world, p); return }
  const step = Math.sign(dy)
  let remaining = Math.abs(dy)
  world.onGround = false
  while (remaining > 0) {
    const move = Math.min(remaining, TILE / 2)
    remaining -= move
    const ny = p.y + step * move
    if (!rectSolid(world, p.x, ny, p.w, p.h)) { p.y = ny; continue }
    if (step < 0 && headButt(world, p, ny)) { p.y = ny; continue }
    // Snap flush to the tile edge: a landing puts the feet exactly on the
    // surface, so standing is immediate and jumps stay crisp.
    if (step > 0) {
      const row = Math.floor((ny + p.h - 1) / TILE)
      p.y = Math.max(p.y, row * TILE - p.h)
      world.onGround = true
    } else {
      const row = Math.floor(ny / TILE)
      p.y = Math.min(p.y, (row + 1) * TILE)
    }
    p.vy = 0
    break
  }
  if (step > 0 && !world.onGround) groundCheck(world, p)
}

/** A bump from below cracks a whole stone and breaks a cracked one. Under
 *  `headBump: 'lift'` one bump lifts any stone, whole or cracked. True when
 *  the way up is now clear. */
export function headButt(world: RoomWorld, p: Body, ny: number): boolean {
  const headRow = Math.floor(ny / TILE)
  const c0 = Math.floor(p.x / TILE)
  const c1 = Math.floor((p.x + p.w - 1) / TILE)
  const lift = world.rules.headBump === 'lift'
  let broke = false
  let cracked = false
  for (let c = c0; c <= c1; c++) {
    const t = tileAt(world, c, headRow)
    if (t === BRICK && !lift) { setTile(world, c, headRow, CRACKED); cracked = true }
    else if (t === CRACKED || t === BRICK) {
      setTile(world, c, headRow, EMPTY)
      revealAt(world, c, headRow)
      world.smashCell = { col: c, row: headRow }
      emitEvent(world, { type: 'smash', cell: world.smashCell })
      if (towerRules(world)) stirRifts(world, c, headRow)
      broke = true
    }
  }
  if (broke) world.smashFlash = SMASH_HEAD_T
  else if (cracked) world.smashFlash = SMASH_HEAD_SOFT_T
  if (!broke && !cracked) return false
  return !rectSolid(world, p.x, ny, p.w, p.h)
}

export function groundCheck(world: RoomWorld, p: Body): void {
  world.onGround = rectSolid(world, p.x, p.y + 1, p.w, p.h)
  if (!world.onGround) return
  // Rest flush on the surface (the probe allows a sub-pixel hover; the ground
  // row is floor((y+h)/TILE) whenever the probe hits).
  const fy = Math.floor((p.y + p.h) / TILE) * TILE - p.h
  if (fy !== p.y && !rectSolid(world, p.x, fy, p.w, p.h)) p.y = fy
  // Standing means no downward speed: otherwise sub-pixel sinking lets gravity
  // build vy between snaps, and walking off a ledge would launch with whatever
  // was left, depending on where along the tile the hero stood.
  if (p.vy > 0) p.vy = 0
}
