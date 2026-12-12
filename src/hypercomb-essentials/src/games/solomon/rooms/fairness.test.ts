// games/solomon/rooms/fairness.test.ts
//
// Is a room fair with its foes in it? Four checks, each about the start or
// the proven route: foes start well away from the hero; standing still at the
// start for two seconds costs nothing but candle; the route, replayed with
// every foe held still, never walks into one; and the route replayed with the
// foes moving, which is reported (a tape does not dodge), never asserted.
// Out of the build; the Tower room specs use it.

import { createRoomWorld } from '../engine/world.js'
import type { RoomRules } from '../engine/types.js'
import type { LevelDef } from './room-format.js'
import { playTape, stepBits, type Replay, type Tape } from './solver.test.js'

/** No foe starts closer than this to the hero (cells, either axis). */
export const FOE_SPAWN_DISTANCE = 4
/** No rift sits closer than this. */
export const RIFT_SPAWN_DISTANCE = 3
/** Steps the hero must survive standing still at the start (2 s). */
export const SAFE_START_TICKS = 120

const chebyshev = (a: { col: number; row: number }, b: { col: number; row: number }): number =>
  Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row))

/** Foes and rifts that start too close to the hero, in words. */
export function spawnDistance(level: LevelDef): string[] {
  const problems: string[] = []
  for (const e of level.enemies) {
    const distance = chebyshev(e, level.player)
    if (distance < FOE_SPAWN_DISTANCE) problems.push(`a ${e.kind ?? 'goblin'} at ${e.col},${e.row} starts ${distance} cells from the hero`)
  }
  for (const m of level.mirrors) {
    const distance = chebyshev(m, level.player)
    if (distance < RIFT_SPAWN_DISTANCE) problems.push(`a rift at ${m.col},${m.row} sits ${distance} cells from the hero`)
  }
  return problems
}

/** Stand still at the start with the foes moving: true when no life is lost
 *  and the candle is the only thing that changed. */
export function safeStart(level: LevelDef, rules?: Partial<RoomRules>): boolean {
  const world = createRoomWorld(level, rules)
  const lives = world.lives
  let life = world.life
  for (let tick = 0; tick < SAFE_START_TICKS; tick++) {
    stepBits(world, 0)
    if (world.lives < lives || world.state !== 'playing' || world.life > life) return false
    life = world.life
  }
  return true
}

/** The route with every foe held still (contact still counts): the hero must
 *  live and win. */
export function routeClearance(level: LevelDef, tape: Tape, rules?: Partial<RoomRules>): Replay {
  return playTape(createRoomWorld(level, { ...rules, freezeFoes: true }), tape)
}

/** The route with the foes moving. Reported, never asserted. */
export function liveReplay(level: LevelDef, tape: Tape, rules?: Partial<RoomRules>): Replay {
  return playTape(createRoomWorld(level, rules), tape)
}
