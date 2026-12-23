// games/solomon/engine/danger-draught.ts
//
// The draught of the Lantern Crown. Each cycle is calm, then the dust stirs,
// then a gust blows: it pushes only bodies in the air, so the ground is
// always safe. Header `gust l | r | alt`: always left, always right, or
// turning each time (right first).

import { DANGER_EPSILON, GUST_CALM_S, GUST_PERIOD_S, GUST_WARN_S } from './danger-constants.js'
import { emitEvent } from './events.js'
import type { DangerState } from './tower-types.js'
import type { RoomWorld } from './types.js'

/** The way the gust of the cycle at `t` blows: -1 left, 1 right. */
export function gustWay(world: RoomWorld, t: number): -1 | 1 {
  const mode = world.level.tower?.gust ?? 'r'
  if (mode === 'l') return -1
  if (mode === 'r') return 1
  return Math.floor((t + DANGER_EPSILON) / GUST_PERIOD_S) % 2 === 0 ? 1 : -1
}

/** Runs the draught for one step: calm, the warning, the gust, and their news. */
export function updateDraught(world: RoomWorld, danger: DangerState, _dt: number): void {
  const p = danger.t - Math.floor((danger.t + DANGER_EPSILON) / GUST_PERIOD_S) * GUST_PERIOD_S
  const warn = p + DANGER_EPSILON >= GUST_CALM_S && p + DANGER_EPSILON < GUST_CALM_S + GUST_WARN_S
  const gust = p + DANGER_EPSILON >= GUST_CALM_S + GUST_WARN_S ? gustWay(world, danger.t) : 0
  if (warn && !danger.warn) emitEvent(world, { type: 'danger', danger: 'draught', phase: 'warn', cell: null })
  if (gust !== 0 && danger.gust === 0) emitEvent(world, { type: 'danger', danger: 'draught', phase: 'start', cell: null })
  if (gust === 0 && danger.gust !== 0) emitEvent(world, { type: 'danger', danger: 'draught', phase: 'end', cell: null })
  danger.warn = warn
  danger.gust = gust
}
