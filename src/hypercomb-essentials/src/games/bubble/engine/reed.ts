// games/bubble/engine/reed.ts
//
// THE SHOT RANGE AND THE REED PIPE. A bee holding the reed pipe switches its
// shots between Normal, Medium and Long as it plays, one press a stop; with
// no reed a press only says so. It imports no system that imports it.

import { BOSS_SHOT_FACTOR, MOUTH_HEIGHT, MOUTH_REACH, SHOT_SPEED, SHOT_TIME } from './constants.js'
import { shotRangeFactor } from './items.js'
import type { PlayerState, World } from './types.js'
import { emitEvent, rangeStopOf, rangeUnlockedOf } from './world.js'

/** A press of the range control: the next unlocked range, Normal after Long.
 *  With nothing unlocked the stop stays Normal and the press is only told. */
export function cycleRange(world: World, player: PlayerState): void {
  const top = rangeUnlockedOf(player)
  if (top > 0) player.rangeStop = (rangeStopOf(player) + 1) % (top + 1)
  emitEvent(world, {
    type: 'range',
    player: player.slot,
    stop: rangeStopOf(player),
    unlocked: top > 0,
    reach: shotReachOf(world, player),
    facing: player.facing,
    x: player.body.x + player.body.w / 2 + player.facing * MOUTH_REACH,
    y: player.body.y + player.body.h * MOUTH_HEIGHT,
  })
}

/** How far a level shot now travels before it floats (units): SHOT_SPEED ×
 *  factor × SHOT_TIME × shotRangeFactor × factor / 2, factor the room's
 *  boss-shot factor (blowBubble scales both speed and time by it, so it
 *  enters squared). For the reach marker only. */
export function shotReachOf(world: World, player: PlayerState): number {
  const factor = world.definition.kind === 'boss' ? BOSS_SHOT_FACTOR : 1
  return (SHOT_SPEED * factor * SHOT_TIME * shotRangeFactor(player) * factor) / 2
}

/** In 'playing', push the dealt reed pipe's growth once REED_DELAY has passed. */
export function tendReed(world: World): void {
  const due = world.reedDue
  if (!due || due.pushed || world.playTime < due.at) return
  world.growths.push({ kind: 'reed', row: due.row })
  due.pushed = true
}
