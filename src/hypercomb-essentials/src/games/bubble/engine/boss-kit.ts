// games/bubble/engine/boss-kit.ts
//
// WHAT EVERY WORLD BOSS IS MADE OF: how angry it is, who it goes for, how it
// falls and walks, where it rests, where a minion may appear, and how it
// says an attack is coming. The level's two boss reads live here too:
// bossWait (every cooldown and minion call, never a warning) and bossShots
// (a volley of more than one). The wax moth keeps its own private copies in
// boss.ts, so its path cannot drift.

import {
  BODY_EPSILON, BOSS_REST_Y, DIFFICULTY, FOOT_INSET, GRAVITY, LEVEL_TOLERANCE, MAX_FALL_SPEED, TILE, WORLD_BOSS_RAGE, WORLD_WIDTH,
} from './constants.js'
import { boxCenterX, boxCenterY, clamp } from './geometry.js'
import type { BossAttack, BossState, Box, PlayerState, World } from './types.js'
import { emitEvent } from './world.js'

/** How much faster a hurt boss goes: 1 at full health, 1 + WORLD_BOSS_RAGE at none. */
export function bossRage(boss: BossState): number {
  const hurt = boss.maxHp > 0 ? clamp(1 - boss.hp / boss.maxHp, 0, 1) : 0
  return 1 + WORLD_BOSS_RAGE * hurt
}

/** The playing bee whose centre is nearest (x, y); null when no bee is playing. */
export function nearestBee(world: World, x: number, y: number): PlayerState | null {
  let best: PlayerState | null = null
  let bestDistance = Infinity
  for (const player of world.players) {
    if (player.phase !== 'playing') continue
    const away = Math.hypot(boxCenterX(player.body) - x, boxCenterY(player.body) - y)
    if (away < bestDistance) { bestDistance = away; best = player }
  }
  return best
}

/** terrain.moveY, but a body that was clear of solid stays clear, as a pest's
 *  does: an edge the foot inset let past a block's corner slides off it
 *  sideways, or, failing that, the move is undone (rising, as a bump;
 *  falling, as resting on the corner). */
function moveBossY(world: World, body: Box, dy: number): { landed: boolean; bumped: boolean } {
  const terrain = world.terrain
  const x = body.x
  const y = body.y
  const clear = !terrain.overlapsSolid(body)
  const move = terrain.moveY(body, dy)
  if (!clear || !terrain.overlapsSolid(body)) return move
  const caughtX = body.x
  for (let shift = 1; shift <= FOOT_INSET + 1; shift++) {
    for (const side of [-1, 1]) {
      body.x = caughtX + side * shift
      if (!terrain.overlapsSolid(body)) return move
    }
  }
  body.x = x
  body.y = y
  return dy < 0 ? { landed: false, bumped: true } : { landed: true, bumped: false }
}

/** Gravity, no faster than MAX_FALL_SPEED, through the blocks: it lands on
 *  them, its head stops under a solid one, and it never sinks into one by
 *  an edge. True when it came down onto a block this step (it was not
 *  standing before). */
export function fallBoss(world: World, boss: BossState, dt: number): boolean {
  const wasGrounded = boss.grounded
  boss.vy = Math.min(MAX_FALL_SPEED, boss.vy + GRAVITY * dt)
  const move = moveBossY(world, boss.body, boss.vy * dt)
  boss.grounded = move.landed
  if (move.landed || move.bumped) boss.vy = 0
  return move.landed && !wasGrounded
}

/** Walk sideways at vx, through ledges, stopped by solid blocks and kept
 *  inside the side walls. A body clear of solid stays clear: a block the
 *  row inset missed (feet a little below its top, in the air) stops it
 *  where it was. True when it was stopped. */
export function walkBoss(world: World, boss: BossState, vx: number, dt: number): boolean {
  const body = boss.body
  const x = body.x
  const clear = !world.terrain.overlapsSolid(body)
  let stopped = world.terrain.moveX(body, vx * dt)
  if (clear && world.terrain.overlapsSolid(body)) { body.x = x; stopped = true }
  const right = WORLD_WIDTH - TILE - body.w
  if (body.x < TILE) { body.x = TILE; stopped = true }
  else if (body.x > right) { body.x = right; stopped = true }
  return stopped
}

/** Are the boss's feet and the bee's within LEVEL_TOLERANCE? */
export function onLevelWith(boss: BossState, player: PlayerState): boolean {
  return Math.abs(boss.body.y + boss.body.h - (player.body.y + player.body.h)) <= LEVEL_TOLERANCE
}

/** Is the bee on the side the boss faces? */
export function facingToward(boss: BossState, player: PlayerState): boolean {
  const dx = boxCenterX(player.body) - boxCenterX(boss.body)
  return boss.facing > 0 ? dx >= 0 : dx <= 0
}

/** No solid block between the boss and the bee along the boss's foot row
 *  (the row its feet stand in), as the beetle looks. */
export function clearLineTo(world: World, boss: BossState, player: PlayerState): boolean {
  const terrain = world.terrain
  const row = terrain.rowOf(boss.body.y + boss.body.h - BODY_EPSILON)
  const from = terrain.columnOf(boxCenterX(boss.body))
  const to = terrain.columnOf(boxCenterX(player.body))
  const step = to >= from ? 1 : -1
  for (let col = from; col !== to + step; col += step) {
    if (terrain.isSolid(col, row)) return false
  }
  return true
}

/** The centre x of the round's @ (the middle of the room when it has none). */
function atCenterX(world: World): number {
  const at = world.round.boss
  return at ? (at.col + 1) * TILE : WORLD_WIDTH / 2
}

/** Where a ground boss stands once it has entered (its top-left): centred on
 *  the @ column, inside the side walls, its feet on the first block at or
 *  below the @'s row + 1 under its foot columns (the room's floor when there
 *  is none). */
export function groundRest(world: World, box: { readonly w: number; readonly h: number }): { x: number; y: number } {
  const terrain = world.terrain
  const x = clamp(atCenterX(world) - box.w / 2, TILE, WORLD_WIDTH - TILE - box.w)
  const at = world.round.boss
  const probe: Box = { x, y: 0, w: box.w, h: box.h }
  const [from, to] = terrain.footColumns(probe)
  const first = at ? at.row + 1 : 0
  for (let row = Math.max(0, first); row < terrain.rows; row++) {
    for (let col = from; col <= to; col++) {
      if (terrain.isBlock(col, row)) return { x, y: row * TILE - box.h }
    }
  }
  return { x, y: terrain.height - TILE - box.h }
}

/** Where a flying boss rests once it has entered (its top-left): centred on
 *  the @ (the middle of the upper room when it has none), inside the side
 *  walls, the lid, and `lowest`, the lowest its bottom goes. */
export function airRest(world: World, box: { readonly w: number; readonly h: number }, lowest: number): { x: number; y: number } {
  const at = world.round.boss
  const centerY = at ? (at.row + 1) * TILE : BOSS_REST_Y
  return {
    x: clamp(atCenterX(world) - box.w / 2, TILE, WORLD_WIDTH - TILE - box.w),
    y: clamp(centerY - box.h / 2, 0, lowest - box.h),
  }
}

/** Where a w × h minion can appear: the spot nearest the boss's centre whose
 *  box is in the room, inside the walls and clear of solid blocks, searched
 *  out to half the boss's width plus a tile. Null when there is none. */
export function minionSpotNear(world: World, boss: BossState, w: number, h: number): { centerX: number; bottom: number } | null {
  const terrain = world.terrain
  const x = boxCenterX(boss.body)
  const y = boxCenterY(boss.body)
  const reach = boss.body.w / 2 + TILE
  const step = TILE / 2
  let best: { centerX: number; bottom: number } | null = null
  let bestDistance = Infinity
  for (let dy = -reach; dy <= reach; dy += step) {
    for (let dx = -reach; dx <= reach; dx += step) {
      const box: Box = { x: x + dx - w / 2, y: y + dy - h / 2, w, h }
      if (box.x < TILE || box.x + box.w > WORLD_WIDTH - TILE || box.y < 0 || box.y + box.h > terrain.height) continue
      if (terrain.overlapsSolid(box)) continue
      const away = dx * dx + dy * dy
      if (away < bestDistance) { bestDistance = away; best = { centerX: x + dx, bottom: box.y + box.h } }
    }
  }
  return best
}

/** Say an attack is coming (or has begun): 'boss-attack' at the boss's centre. */
export function announceAttack(world: World, boss: BossState, attack: BossAttack): void {
  emitEvent(world, { type: 'boss-attack', boss: boss.kind, attack, x: boxCenterX(boss.body), y: boxCenterY(boss.body) })
}

/** A boss's wait before an attack or a minion call, at the level: its bossTempo
 *  times the seconds. Never a warning. A random wait is scaled after its draw. */
export function bossWait(world: World, seconds: number): number {
  return seconds * DIFFICULTY[world.difficulty].bossTempo
}

/** Shots in a boss's volley: a volley of more than one gains the level's
 *  bossVolley; a single aimed shot never becomes a fan. */
export function bossShots(world: World, count: number): number {
  return count > 1 ? count + DIFFICULTY[world.difficulty].bossVolley : count
}
