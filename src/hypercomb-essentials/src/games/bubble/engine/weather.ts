// games/bubble/engine/weather.ts
//
// WIND AND RAIN. A round may name its weather (RoundDefinition.weather): gusts
// that push bees in the air sideways, or a storm, gusts and rain that knocks
// a flying or gliding bee down. Weather never costs a life. A round without
// weather stays calm: no gusts, no drops. The game moves the weather once at
// the end of every step of play; the bees ask windPushOn how hard it pushes.
//
// The gusts go round a cycle drawn from the round's generator: calm for
// GUST_EVERY plus up to GUST_JITTER seconds (just GUST_EVERY the first time,
// so laying a round out draws nothing), a warning of GUST_WARNING while the
// leaves stir, then a blow of GUST_TIME the way picked at the warning. At
// most one phase ends in a step, and it hands its leftover time on.
//
// Rain falls in a storm only. A drop starts at the top of the view in a
// random column every RAIN_EVERY seconds and falls at RAIN_SPEED. It is gone
// on the first block it meets or once it is below the view. A drop that meets
// a flying or gliding bee knocks it down and keeps it out of the air for
// RAIN_STUN; it passes every other bee by.
//
// A boss may bring weather to a still room: startGust begins one gust from
// calm, and dropRain lets a drop fall where it says. Those run like the
// round's own: a started gust warns, blows and ends, and still air then stays
// calm; drops already falling keep falling whatever the round's weather.

import { ROUND_COLUMNS } from '../rounds/round-format.js'
import {
  GUST_AIR_SHARE, GUST_EVERY, GUST_JITTER, GUST_PUSH, GUST_TIME, GUST_WARNING,
  RAIN_EVERY, RAIN_KNOCK, RAIN_SPEED, RAIN_STUN, TILE,
} from './constants.js'
import { boxContainsPoint } from './geometry.js'
import type { Facing } from '../rounds/round-format.js'
import type { PlayerState, RainDrop, World } from './types.js'
import { emitEvent, nextEntityId, viewBottom } from './world.js'

/** One fixed step of the round's wind and rain. A round without weather
 *  changes nothing unless a gust was started or drops are falling; a step that
 *  is not a time changes nothing. */
export function updateWeather(world: World, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return
  const weather = world.weather
  if (weather.kind !== null || weather.gust !== 'calm') updateGusts(world, dt)
  if (weather.drops.length > 0) moveDrops(world, dt)
  if (weather.kind === 'storm') startDrops(world, dt)
}

/** A boss starts a gust its way: a warning, then a blow, as the round's own.
 *  Only from calm; a gust already warning or blowing is left as it is. */
export function startGust(world: World, direction: Facing): void {
  const weather = world.weather
  if (weather.gust !== 'calm') return
  weather.gust = 'warn'
  weather.gustTime = GUST_WARNING
  weather.direction = direction
  emitEvent(world, { type: 'gust', phase: 'warn', direction })
}

/** A boss lets one drop fall from (x, y). It falls and knocks down as rain does. */
export function dropRain(world: World, x: number, y: number): void {
  world.weather.drops.push({ id: nextEntityId(world), x, y })
}

/** The sideways speed the wind adds to a bee this step: while a gust blows,
 *  GUST_PUSH its way for a bee flying or gliding, GUST_AIR_SHARE of that for
 *  any other bee in the air, and nothing for a bee on the ground. */
export function windPushOn(world: World, player: PlayerState): number {
  const weather = world.weather
  if (weather.gust !== 'blow' || player.phase !== 'playing' || player.grounded) return 0
  return weather.direction * GUST_PUSH * (player.flying || player.gliding ? 1 : GUST_AIR_SHARE)
}

/** Calm, warn, blow, calm again. Emits 'gust' as each phase begins. */
function updateGusts(world: World, dt: number): void {
  const weather = world.weather
  weather.gustTime -= dt
  if (weather.gustTime > 0) return
  switch (weather.gust) {
    case 'calm':
      weather.gust = 'warn'
      weather.gustTime += GUST_WARNING
      weather.direction = world.random.facing()
      emitEvent(world, { type: 'gust', phase: 'warn', direction: weather.direction })
      break
    case 'warn':
      weather.gust = 'blow'
      weather.gustTime += GUST_TIME
      emitEvent(world, { type: 'gust', phase: 'start', direction: weather.direction })
      break
    case 'blow':
      weather.gust = 'calm'
      // Still air stays calm after a started gust, and draws nothing.
      weather.gustTime = weather.kind === null ? Infinity : weather.gustTime + GUST_EVERY + world.random.range(0, GUST_JITTER)
      emitEvent(world, { type: 'gust', phase: 'end', direction: weather.direction })
      break
  }
}

/** Every drop falls; one that meets a bee in the air or a block, or leaves the view, is gone. */
function moveDrops(world: World, dt: number): void {
  const weather = world.weather
  const terrain = world.terrain
  const bottom = viewBottom(world)
  const falling: RainDrop[] = []
  for (const drop of weather.drops) {
    drop.y += RAIN_SPEED * dt
    const bee = world.players.find(player => player.phase === 'playing' && (player.flying || player.gliding)
      && boxContainsPoint(player.body, drop.x, drop.y))
    if (bee) knockDown(world, bee, drop.x, drop.y)
    else if (drop.y <= bottom && !terrain.isBlock(terrain.columnOf(drop.x), terrain.rowOf(drop.y))) falling.push(drop)
  }
  weather.drops = falling
}

/** In a storm, when it is time, a new drop starts at the top of the view. */
function startDrops(world: World, dt: number): void {
  const weather = world.weather
  weather.rainTimer -= dt
  if (weather.rainTimer > 0) return
  weather.rainTimer += RAIN_EVERY
  const col = world.random.integer(1, ROUND_COLUMNS - 2)
  weather.drops.push({ id: nextEntityId(world), x: (col + 0.5) * TILE, y: world.viewTop })
}

/** A drop hit a bee in the air: down it goes, at least at RAIN_KNOCK, and it
 *  cannot fly or glide for RAIN_STUN. Emits 'rain-hit' where it hit. */
function knockDown(world: World, bee: PlayerState, x: number, y: number): void {
  bee.vy = Math.max(bee.vy, RAIN_KNOCK)
  bee.rainStun = RAIN_STUN
  bee.flying = false
  bee.gliding = false
  emitEvent(world, { type: 'rain-hit', player: bee.slot, x, y })
}
