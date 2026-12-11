// games/solomon/engine/boss-mainspring.ts
//
// The Mainspring, the boss at the top of the Clock Loft: a coiled spring in
// a brass cage with a clock dial on its front and a winding key on its back.
// Its dial hand sweeps round (the warning anyone can read, even in the dark),
// and at the top of the sweep it hops at where the hero stood a moment
// before; each landing sends two sparks along the floor. After a few hops it
// hops home and unwinds: its key turns, open to a stone, and its dial to an
// ember. At half its hits its sweep is quicker and each landing shortens her
// lantern for a while.

import { TILE } from './constants.js'
import {
  BOSS_BOLT_HALF, MAINSPRING_AIM_LAG_S, MAINSPRING_DIM_S, MAINSPRING_HOME_NEAR, MAINSPRING_HOPS, MAINSPRING_HOP_REACH,
  MAINSPRING_HOP_TIME, MAINSPRING_HOP_VY, MAINSPRING_SPARK_LIFE, MAINSPRING_SPARK_SPEED, MAINSPRING_SWEEP_PHASE2_S,
  MAINSPRING_SWEEP_S, MAINSPRING_UNWIND_S,
} from './boss-constants.js'
import { DANGER_EPSILON } from './danger-constants.js'
import { grounded } from './terrain.js'
import type { BossKit, BossState } from './tower-types.js'
import type { RoomWorld } from './types.js'

/** Its winding key: the cell above its back. */
function windingKey(boss: BossState): { col: number; row: number } {
  const b = boss.body
  return { col: Math.floor((boss.facing > 0 ? b.x : b.x + b.w - 1) / TILE), row: Math.floor(b.y / TILE) - 1 }
}

/** Its dial: the front cell of its top row. */
function dialFace(boss: BossState): { col: number; row: number } {
  const b = boss.body
  return { col: Math.floor((boss.facing > 0 ? b.x + b.w - 1 : b.x) / TILE), row: Math.floor(b.y / TILE) }
}

/** Springs into a hop toward `x` (its left edge), as far as a hop reaches. */
function hopToward(boss: BossState, x: number): void {
  const dx = Math.max(-MAINSPRING_HOP_REACH, Math.min(MAINSPRING_HOP_REACH, x - boss.body.x))
  if (Math.abs(dx) >= 1) boss.facing = dx > 0 ? 1 : -1
  boss.body.vx = dx / MAINSPRING_HOP_TIME
  boss.body.vy = -MAINSPRING_HOP_VY
  boss.mode = 'hop'
  boss.t = 0
}

/** Runs the Mainspring for one step. */
export function updateMainspring(world: RoomWorld, boss: BossState, dt: number, _kit: BossKit): void {
  const b = boss.body, p = world.player
  boss.flying = false
  const before = boss.t
  boss.t += dt
  if (boss.mode === 'start') { boss.mode = 'sweep'; boss.t = 0; boss.count = 0; boss.aimX = b.x }
  if (boss.mode === 'sweep') {
    const sweep = boss.phase === 2 ? MAINSPRING_SWEEP_PHASE2_S : MAINSPRING_SWEEP_S
    // It takes aim at where she stands a moment before it hops.
    const aimAt = sweep - MAINSPRING_AIM_LAG_S
    if (before < aimAt - DANGER_EPSILON && boss.t >= aimAt - DANGER_EPSILON) boss.aimX = p.x + p.w / 2 - b.w / 2
    if (boss.t >= sweep - DANGER_EPSILON) hopToward(boss, boss.aimX)
    return
  }
  if (boss.mode === 'hop') {
    if (b.vy === 0 && grounded(world, b)) {
      // Landed: two sparks run along the floor, one each way.
      b.vx = 0
      const y = b.y + b.h - BOSS_BOLT_HALF
      for (const way of [-1, 1]) {
        boss.bolts.push({ x: b.x + b.w / 2, y, vx: way * MAINSPRING_SPARK_SPEED, vy: 0, life: MAINSPRING_SPARK_LIFE, kind: 'spark' })
      }
      if (boss.phase === 2) boss.dim = MAINSPRING_DIM_S
      boss.count += 1
      boss.mode = boss.count >= MAINSPRING_HOPS ? 'return' : 'sweep'
      boss.t = 0
      if (boss.mode !== 'return') return
    } else return
  }
  if (boss.mode === 'return') {
    // Hops home, as many hops as it takes, then turns to face the room.
    if (Math.abs(boss.home.x - b.x) > MAINSPRING_HOME_NEAR) { hopToward(boss, boss.home.x); boss.count = MAINSPRING_HOPS; return }
    b.x = boss.home.x
    boss.facing = boss.homeFacing
    boss.mode = 'unwind'
    boss.t = 0
  }
  // 'unwind': it sits and its key turns.
  boss.crushCell = windingKey(boss)
  boss.emberCell = dialFace(boss)
  if (boss.t >= MAINSPRING_UNWIND_S - DANGER_EPSILON) { boss.mode = 'sweep'; boss.t = 0; boss.count = 0 }
}
