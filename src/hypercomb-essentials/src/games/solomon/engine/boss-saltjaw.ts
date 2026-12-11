// games/solomon/engine/boss-saltjaw.ts
//
// Saltjaw, the boss at the top of the Tide Galleries: a big crab living in a
// cracked clay jar, sitting on a stone shelf. The tide runs all through the
// fight. When the water covers its shell it fixes on the hero and swims at
// her, hangs, and does it again; when the tide turns it swims home to its
// shelf. In shallow water it snaps a claw at her when she comes close. Left
// high and dry it hides in its jar (nothing hurts it then), and peeks out
// with its eye stalks open. At half its hits it swims faster, and it aims,
// hangs and hides a shorter while (BOSS_PHASE2_RATE); its peek, the while its
// stalks are open, stays as long.

import { TILE } from './constants.js'
import {
  BOSS_PHASE2_RATE, SALTJAW_AIM_S, SALTJAW_ARRIVE, SALTJAW_HANG_S, SALTJAW_HIDE_S, SALTJAW_PEEK_S, SALTJAW_SNAP_REACH, SALTJAW_SNAP_REST_S,
  SALTJAW_SNAP_S, SALTJAW_SWIM, SALTJAW_SWIM_PHASE2, SALTJAW_SWIM_S,
} from './boss-constants.js'
import { DANGER_EPSILON } from './danger-constants.js'
import { tideFalling } from './danger-water.js'
import { dangerOf } from './dangers.js'
import type { BossKit, BossState } from './tower-types.js'
import type { RoomWorld } from './types.js'

/** The eye stalks: the cell above its front half. */
function eyeStalks(boss: BossState): { col: number; row: number } {
  const b = boss.body
  return { col: Math.floor((boss.facing > 0 ? b.x + b.w - 1 : b.x) / TILE), row: Math.floor(b.y / TILE) - 1 }
}

/** Swims toward a spot, its top never above the water. True when it is there. */
function swimTo(boss: BossState, x: number, y: number, line: number, speed: number, dt: number): boolean {
  const b = boss.body
  const ty = Math.max(y, line)
  const dx = x - b.x, dy = ty - b.y
  const dist = Math.hypot(dx, dy)
  if (dist <= SALTJAW_ARRIVE) { b.x = x; b.y = ty; return true }
  const step = Math.min(dist, speed * dt)
  b.x += (dx / dist) * step
  b.y += (dy / dist) * step
  if (Math.abs(dx) >= 1) boss.facing = dx > 0 ? 1 : -1
  return false
}

/** Runs Saltjaw for one step. */
export function updateSaltjaw(world: RoomWorld, boss: BossState, dt: number, kit: BossKit): void {
  const danger = dangerOf(world)
  const line = danger?.word === 'water' ? danger.surface * TILE : Infinity
  const b = boss.body, p = world.player
  const covered = line <= b.y
  const dry = line >= b.y + b.h
  const ebbing = !!danger && tideFalling(world, danger.t)
  const speed = boss.phase === 2 ? SALTJAW_SWIM_PHASE2 : SALTJAW_SWIM
  const rate = boss.phase === 2 ? BOSS_PHASE2_RATE : 1
  boss.t += dt
  if (boss.mode === 'start') { boss.mode = 'sit'; boss.t = 0 }

  // In the water: fix on her, swim at her, hang; home when the tide turns.
  if (boss.mode === 'aim' || boss.mode === 'swim' || boss.mode === 'hang' || boss.mode === 'home') {
    boss.flying = true
    if (ebbing && boss.mode !== 'home') { boss.mode = 'home'; boss.t = 0 }
    if (boss.mode === 'home') {
      if (swimTo(boss, boss.home.x, boss.home.y, -Infinity, speed, dt)) { boss.facing = boss.homeFacing; boss.mode = 'sit'; boss.t = 0 }
      return
    }
    if (boss.mode === 'aim') {
      if (Math.abs(p.x + p.w / 2 - (b.x + b.w / 2)) >= 1) boss.facing = p.x + p.w / 2 > b.x + b.w / 2 ? 1 : -1
      if (boss.t < SALTJAW_AIM_S * rate - DANGER_EPSILON) return
      boss.aimX = p.x + p.w / 2 - b.w / 2
      boss.aimY = p.y + p.h / 2 - b.h / 2
      boss.mode = 'swim'
      boss.t = 0
      return
    }
    if (boss.mode === 'swim') {
      if (swimTo(boss, boss.aimX, boss.aimY, line, speed, dt) || boss.t >= SALTJAW_SWIM_S - DANGER_EPSILON) { boss.mode = 'hang'; boss.t = 0 }
      return
    }
    if (boss.t >= SALTJAW_HANG_S * rate - DANGER_EPSILON) { boss.mode = 'aim'; boss.t = 0 }
    return
  }

  // On its shelf.
  boss.flying = false
  if (covered && !ebbing) { boss.mode = 'aim'; boss.t = 0; return }
  if (dry) {
    if (boss.mode !== 'hide' && boss.mode !== 'peek') { boss.mode = 'hide'; boss.t = 0 }
    if (boss.mode === 'hide') {
      boss.armoured = true
      if (boss.t >= SALTJAW_HIDE_S * rate - DANGER_EPSILON) { boss.mode = 'peek'; boss.t = 0 }
      return
    }
    boss.crushCell = boss.emberCell = eyeStalks(boss)
    if (boss.t >= SALTJAW_PEEK_S - DANGER_EPSILON) { boss.mode = 'hide'; boss.t = 0 }
    return
  }
  // Sitting in shallow water: the claw.
  if (boss.mode === 'hide' || boss.mode === 'peek') { boss.mode = 'sit'; boss.t = 0 }
  const front = boss.facing > 0 ? b.x + b.w : b.x - SALTJAW_SNAP_REACH
  const near = p.x < front + SALTJAW_SNAP_REACH && p.x + p.w > front && p.y < b.y + b.h && p.y + p.h > b.y
  if (boss.mode === 'sit') {
    if (Math.abs(p.x + p.w / 2 - (b.x + b.w / 2)) >= 1) boss.facing = p.x + p.w / 2 > b.x + b.w / 2 ? 1 : -1
    if (near) { boss.mode = 'raise'; boss.t = 0 }
    return
  }
  if (boss.mode === 'raise') {
    if (boss.t < SALTJAW_SNAP_S - DANGER_EPSILON) return
    if (near) kit.hurtHero()
    boss.mode = 'snapped'
    boss.t = 0
    return
  }
  if (boss.t >= SALTJAW_SNAP_REST_S - DANGER_EPSILON) { boss.mode = 'sit'; boss.t = 0 }
}
