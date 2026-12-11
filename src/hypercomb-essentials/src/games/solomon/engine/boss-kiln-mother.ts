// games/solomon/engine/boss-kiln-mother.ts
//
// Mother Kiln, the boss at the top of the Kiln Halls: a bottle kiln standing
// on a plinth of two stacked stones. She swells, then breathes out coals that
// roll along the floor; after a few breaths she vents, a quake that drops
// every crumbling stone at once, and her iron door hangs open. Embers only
// bounce off her clay, but an ember in her door while she breathes makes her
// vent at once. At half her hits she swells faster and vents sooner.

import { TILE } from './constants.js'
import {
  BOSS_BOLT_HALF, BOSS_BOLT_LIFE, KILN_MOTHER_COALS, KILN_MOTHER_COAL_GAP_S, KILN_MOTHER_COAL_SPEED, KILN_MOTHER_EXHALES,
  KILN_MOTHER_EXHALES_PHASE2, KILN_MOTHER_INHALE_PHASE2_S, KILN_MOTHER_INHALE_S, KILN_MOTHER_OPEN_S, KILN_MOTHER_VENT_S,
} from './boss-constants.js'
import { crumbleAll } from './danger-crumble.js'
import { DANGER_EPSILON } from './danger-constants.js'
import type { BossKit, BossState } from './tower-types.js'
import type { RoomWorld } from './types.js'

/** Her door: the front cell of her lowest row. */
function kilnDoor(boss: BossState): { col: number; row: number } {
  const b = boss.body
  return { col: Math.floor((boss.facing > 0 ? b.x + b.w - 1 : b.x) / TILE), row: Math.floor((b.y + b.h - 1) / TILE) }
}

/** An ember reached her while she breathes: she vents at once. It does her no harm. */
export function feedKilnMother(boss: BossState): void {
  if (boss.mode === 'inhale' || boss.mode === 'exhale') { boss.mode = 'vent'; boss.t = 0 }
}

/** Runs Mother Kiln for one step. */
export function updateKilnMother(world: RoomWorld, boss: BossState, dt: number, _kit: BossKit): void {
  boss.flying = false
  boss.facing = boss.homeFacing
  boss.t += dt
  if (boss.mode === 'start') { boss.mode = 'inhale'; boss.t = 0; boss.count = 0 }
  if (boss.mode === 'inhale') {
    const swell = boss.phase === 2 ? KILN_MOTHER_INHALE_PHASE2_S : KILN_MOTHER_INHALE_S
    if (boss.t >= swell - DANGER_EPSILON) { boss.mode = 'exhale'; boss.t = 0; boss.aimX = 0 }
    return
  }
  if (boss.mode === 'exhale') {
    // aimX counts the coals out so far this breath.
    while (boss.aimX < KILN_MOTHER_COALS && boss.t >= boss.aimX * KILN_MOTHER_COAL_GAP_S - DANGER_EPSILON) {
      const door = kilnDoor(boss)
      boss.bolts.push({
        x: (door.col + 0.5) * TILE, y: (door.row + 1) * TILE - BOSS_BOLT_HALF,
        vx: boss.facing * KILN_MOTHER_COAL_SPEED, vy: 0, life: BOSS_BOLT_LIFE, kind: 'coal',
      })
      boss.aimX += 1
    }
    if (boss.t < KILN_MOTHER_COALS * KILN_MOTHER_COAL_GAP_S - DANGER_EPSILON) return
    boss.count += 1
    const breaths = boss.phase === 2 ? KILN_MOTHER_EXHALES_PHASE2 : KILN_MOTHER_EXHALES
    boss.mode = boss.count >= breaths ? 'vent' : 'inhale'
    boss.t = 0
    return
  }
  if (boss.mode === 'vent') {
    if (boss.t < KILN_MOTHER_VENT_S - DANGER_EPSILON) return
    // The quake: every crumbling stone in the room falls away at once.
    const danger = world.tower?.danger
    if (danger?.word === 'crumble') crumbleAll(world, danger)
    boss.mode = 'open'
    boss.t = 0
    return
  }
  // 'open': her door hangs open; a stone laid in it chokes her.
  boss.crushCell = kilnDoor(boss)
  if (boss.t >= KILN_MOTHER_OPEN_S - DANGER_EPSILON) { boss.mode = 'inhale'; boss.t = 0; boss.count = 0 }
}
