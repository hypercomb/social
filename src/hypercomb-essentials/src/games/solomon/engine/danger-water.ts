// games/solomon/engine/danger-water.ts
//
// The tide of the Tide Galleries. Header `water <start> <top>`: the water
// rises a row at a time from `start` to `top`, holds, drains a row at a time,
// holds low, and turns again. Embers die in it and a fizz drowns in it. The
// solver and the route replay hold it at its top (`tidePinned`).

import { TILE, SQUASH_T } from './constants.js'
import {
  DANGER_EPSILON, WATER_DRAIN_S, WATER_HOLD_S, WATER_LOW_S, WATER_RISE_S, WATER_WARN_S,
} from './danger-constants.js'
import { emitEvent } from './events.js'
import type { DangerState } from './tower-types.js'
import type { RoomWorld } from './types.js'

/** One turn of the tide in seconds, and how many rows it climbs, for a room. */
export function tideCycle(world: RoomWorld): { period: number; rows: number } {
  const water = world.level.tower?.water
  const rows = water ? Math.max(0, water.start - water.top) : 0
  return { period: rows * WATER_RISE_S + WATER_HOLD_S + rows * WATER_DRAIN_S + WATER_LOW_S, rows }
}

/** The water's top row at `t` seconds: it fills that row and every row
 *  below. The tide moves a whole row at a time, so a row is water or it is
 *  not. The room's height when the room has no water header. */
export function tideAt(world: RoomWorld, t: number): number {
  const water = world.level.tower?.water
  if (!water) return world.rows
  if (world.rules.tidePinned) return water.top
  const { period, rows } = tideCycle(world)
  if (rows === 0) return water.top
  let p = t - Math.floor((t + DANGER_EPSILON) / period) * period
  if (p < rows * WATER_RISE_S) return water.start - Math.floor((p + DANGER_EPSILON) / WATER_RISE_S)
  p -= rows * WATER_RISE_S
  if (p < WATER_HOLD_S) return water.top
  p -= WATER_HOLD_S
  if (p < rows * WATER_DRAIN_S) return water.top + Math.floor((p + DANGER_EPSILON) / WATER_DRAIN_S)
  return water.start
}

/** True when the tide is going out or lying low: the Saltjaw heads home then. */
export function tideFalling(world: RoomWorld, t: number): boolean {
  const water = world.level.tower?.water
  if (!water || world.rules.tidePinned) return false
  const { period, rows } = tideCycle(world)
  const p = t - Math.floor((t + DANGER_EPSILON) / period) * period
  return p + DANGER_EPSILON >= rows * WATER_RISE_S + WATER_HOLD_S
}

/** True when `mark` seconds into the cycle falls inside (before, now]. */
function crossed(before: number, now: number, mark: number, period: number): boolean {
  const k = Math.floor((now - mark + DANGER_EPSILON) / period)
  const at = mark + k * period
  return at > before + DANGER_EPSILON && at <= now + DANGER_EPSILON
}

/** Runs the tide for one step: its height, its warnings, and what it puts out. */
export function updateWater(world: RoomWorld, danger: DangerState, dt: number): void {
  danger.surface = tideAt(world, danger.t)
  const water = world.level.tower?.water
  if (water && !world.rules.tidePinned && dt > 0) {
    const { period, rows } = tideCycle(world)
    if (rows > 0) {
      const before = danger.t - dt
      if (crossed(before, danger.t, period - WATER_WARN_S, period)) emitEvent(world, { type: 'danger', danger: 'water', phase: 'warn', cell: null })
      if (crossed(before, danger.t, 0, period)) emitEvent(world, { type: 'danger', danger: 'water', phase: 'start', cell: null })
      if (crossed(before, danger.t, rows * WATER_RISE_S + WATER_HOLD_S, period)) emitEvent(world, { type: 'danger', danger: 'water', phase: 'end', cell: null })
    }
  }
  const line = danger.surface * TILE
  // Embers go out in the water.
  if (world.fireballs.some(f => f.y >= line)) world.fireballs = world.fireballs.filter(f => f.y < line)
  // A fizz drowns: it is gone, and earns nothing.
  for (const e of world.enemies) {
    if (!e.alive || e.kind !== 'sparkball' || e.y + e.h <= line) continue
    e.alive = false
    e.squash = SQUASH_T
    emitEvent(world, { type: 'kill', cell: { col: Math.floor((e.x + e.w / 2) / TILE), row: Math.floor((e.y + e.h / 2) / TILE) }, cause: 'expire', kind: e.kind })
  }
}
