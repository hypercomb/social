// games/solomon/engine/boss-weathercock.ts
//
// The Weathercock, the last boss, at the top of the Lantern Crown: a tin
// weather-vane cockerel perched high on its spindle. It creaks round to face
// the hero and blows a gust her way, shedding tin feathers that sail along
// her row at head height (she ducks under them); then it crows, its comb
// lowered and open. Every few turns it flies down and struts along the
// floor, then spreads its wings and flies back up. At half its hits it
// turns and gusts quicker (BOSS_PHASE2_RATE) and its gusts blow harder; its
// crow, the while its comb is open, stays as long.

import { TILE } from './constants.js'
import {
  WEATHERCOCK_CROW_S, WEATHERCOCK_FEATHERS, WEATHERCOCK_FEATHER_GAP_S, WEATHERCOCK_FEATHER_LIFT, WEATHERCOCK_FEATHER_SPEED,
  WEATHERCOCK_FLY_SPEED, WEATHERCOCK_GUST_S, WEATHERCOCK_RISE_S, WEATHERCOCK_STRUT_EVERY, WEATHERCOCK_STRUT_SPEED,
  WEATHERCOCK_STRUT_TILES, WEATHERCOCK_TURN_S, WEATHERCOCK_WIND, WEATHERCOCK_WIND_PHASE2, BOSS_BOLT_LIFE, BOSS_PHASE2_RATE,
} from './boss-constants.js'
import { DANGER_EPSILON } from './danger-constants.js'
import type { BossKit, BossState } from './tower-types.js'
import type { RoomWorld } from './types.js'

/** Its comb: the cell just in front of its lower half. */
function comb(boss: BossState): { col: number; row: number } {
  const b = boss.body
  const front = Math.floor((boss.facing > 0 ? b.x + b.w - 1 : b.x) / TILE)
  return { col: front + boss.facing, row: Math.floor((b.y + b.h - 1) / TILE) }
}

/** Turns to face her. */
function faceHero(world: RoomWorld, boss: BossState): void {
  const p = world.player, b = boss.body
  const toward = p.x + p.w / 2 - (b.x + b.w / 2)
  if (Math.abs(toward) >= 1) boss.facing = toward > 0 ? 1 : -1
}

/** Runs the Weathercock for one step. It is on the wing except while it
 *  struts and spreads its wings on the floor. */
export function updateWeathercock(world: RoomWorld, boss: BossState, dt: number, kit: BossKit): void {
  stepWeathercock(world, boss, dt, kit)
  boss.flying = boss.mode !== 'strut' && boss.mode !== 'spread'
}

function stepWeathercock(world: RoomWorld, boss: BossState, dt: number, kit: BossKit): void {
  const b = boss.body, p = world.player
  const rate = boss.phase === 2 ? BOSS_PHASE2_RATE : 1
  const before = boss.t
  boss.t += dt
  if (boss.mode === 'start') { boss.mode = 'turn'; boss.t = 0; boss.count = 0 }
  if (boss.mode === 'turn') {
    faceHero(world, boss)
    if (boss.t >= WEATHERCOCK_TURN_S * rate - DANGER_EPSILON) { boss.mode = 'gust'; boss.t = 0 }
    else return
  }
  if (boss.mode === 'gust') {
    boss.wind = boss.facing * (boss.phase === 2 ? WEATHERCOCK_WIND_PHASE2 : WEATHERCOCK_WIND)
    // Its tin feathers, one this often, along her row at head height.
    for (let n = 0; n < WEATHERCOCK_FEATHERS; n++) {
      const at = n * WEATHERCOCK_FEATHER_GAP_S
      const shed = boss.t === 0 ? n === 0 : before < at - DANGER_EPSILON && boss.t >= at - DANGER_EPSILON
      if (!shed) continue
      boss.bolts.push({
        x: b.x + b.w / 2, y: Math.floor((p.y + p.h - 1) / TILE) * TILE + WEATHERCOCK_FEATHER_LIFT,
        vx: boss.facing * WEATHERCOCK_FEATHER_SPEED, vy: 0, life: BOSS_BOLT_LIFE, kind: 'feather',
      })
    }
    if (boss.t < WEATHERCOCK_GUST_S * rate - DANGER_EPSILON) return
    boss.wind = 0
    boss.mode = 'crow'
    boss.t = 0
  }
  if (boss.mode === 'crow') {
    boss.crushCell = boss.emberCell = comb(boss)
    if (boss.t < WEATHERCOCK_CROW_S - DANGER_EPSILON) return
    boss.count += 1
    boss.mode = boss.count % WEATHERCOCK_STRUT_EVERY === 0 ? 'descend' : 'turn'
    boss.t = 0
    return
  }
  if (boss.mode === 'descend') {
    // Down onto the floor below its perch, then a strut toward her.
    if (!kit.moveY(WEATHERCOCK_FLY_SPEED * dt)) return
    boss.mode = 'strut'
    boss.t = 0
    boss.aimX = b.x + boss.facing * WEATHERCOCK_STRUT_TILES * TILE
    return
  }
  if (boss.mode === 'strut') {
    const left = boss.aimX - b.x
    const stepped = Math.abs(left) > DANGER_EPSILON && kit.walk(Math.sign(left) * Math.min(Math.abs(left), WEATHERCOCK_STRUT_SPEED * dt))
    if (!stepped) { boss.mode = 'spread'; boss.t = 0 }
    return
  }
  if (boss.mode === 'spread') {
    if (boss.t >= WEATHERCOCK_RISE_S - DANGER_EPSILON) { boss.mode = 'rise'; boss.t = 0 }
    return
  }
  // 'rise': it flies up to the top of the room, across, and down onto its
  // perch, so it never flies through her on its way home.
  const step = WEATHERCOCK_FLY_SPEED * dt
  const high = Math.min(boss.home.y, TILE)
  if (b.x !== boss.home.x && b.y > high) { b.y = Math.max(high, b.y - step); return }
  if (b.x !== boss.home.x) {
    const dx = boss.home.x - b.x
    b.x = Math.abs(dx) <= step ? boss.home.x : b.x + Math.sign(dx) * step
    return
  }
  b.y = Math.min(boss.home.y, b.y + step)
  if (b.y === boss.home.y) { boss.mode = 'turn'; boss.t = 0 }
}
