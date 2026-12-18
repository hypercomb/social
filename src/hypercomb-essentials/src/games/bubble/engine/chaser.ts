// games/bubble/engine/chaser.ts
//
// THE SMOKE. A round left too long hurries; soon after, a puff of smoke
// drifts in from a top corner of the view and follows the nearest bee
// straight through blocks, a little faster all the time, anywhere in the
// round. Touching it costs a bee. It leaves when the round is cleared.

import {
  CHASER_ACCELERATION, CHASER_CORNER_INSET, CHASER_FADE_RATE, CHASER_LEAVE_DRIFT, CHASER_MAX_SPEED,
  CHASER_RADIUS, CHASER_SPEED, CHASER_TURN, LAP_SPEED_STEP, WORLD_WIDTH,
} from './constants.js'
import { boxCenterX, boxCenterY, distance } from './geometry.js'
import type { ChaserState, PlayerState, World } from './types.js'
import { emitEvent, nextEntityId } from './world.js'

function lapFactor(world: World): number {
  return 1 + LAP_SPEED_STEP * Math.max(0, world.lap - 1)
}

function nearestBee(world: World, x: number, y: number): PlayerState | null {
  let best: PlayerState | null = null
  let bestDistance = Infinity
  for (const player of world.players) {
    if (player.phase !== 'playing') continue
    const d = distance(x, y, boxCenterX(player.body), boxCenterY(player.body))
    if (d < bestDistance) { bestDistance = d; best = player }
  }
  return best
}

/** A puff of smoke in the top corner of the view farthest from the nearest bee. */
export function spawnChaser(world: World): ChaserState {
  const top = world.viewTop + CHASER_CORNER_INSET
  const corners = [
    { x: CHASER_CORNER_INSET, y: top },
    { x: WORLD_WIDTH - CHASER_CORNER_INSET, y: top },
  ]
  let start = corners[0]
  let farthest = -1
  for (const corner of corners) {
    const bee = nearestBee(world, corner.x, corner.y)
    const d = bee ? distance(corner.x, corner.y, boxCenterX(bee.body), boxCenterY(bee.body)) : Infinity
    if (d > farthest) { farthest = d; start = corner }
  }
  const chaser: ChaserState = {
    id: nextEntityId(world),
    x: start.x,
    y: start.y,
    vx: 0,
    vy: 0,
    age: 0,
    speed: CHASER_SPEED * lapFactor(world),
    presence: 0,
    leaving: false,
  }
  world.chasers.push(chaser)
  emitEvent(world, { type: 'chaser', x: start.x, y: start.y })
  return chaser
}

/** Each puff turns toward the nearest playing bee and speeds up, staying in
 *  the round; a puff that is leaving fades and drifts up until it is gone. */
export function updateChasers(world: World, dt: number): void {
  const top = CHASER_MAX_SPEED * lapFactor(world)
  for (const chaser of world.chasers) {
    chaser.age += dt
    if (chaser.leaving) {
      chaser.presence = Math.max(0, chaser.presence - dt * CHASER_FADE_RATE)
      chaser.y -= CHASER_LEAVE_DRIFT * dt
      continue
    }
    chaser.presence = Math.min(1, chaser.presence + dt * CHASER_FADE_RATE)
    chaser.speed = Math.min(top, chaser.speed + CHASER_ACCELERATION * dt)
    const bee = nearestBee(world, chaser.x, chaser.y)
    let wantX = 0
    let wantY = 0
    if (bee) {
      const dx = boxCenterX(bee.body) - chaser.x
      const dy = boxCenterY(bee.body) - chaser.y
      const length = Math.hypot(dx, dy)
      if (length > 0.5) { wantX = (dx / length) * chaser.speed; wantY = (dy / length) * chaser.speed }
    }
    const turn = Math.min(1, CHASER_TURN * dt)
    chaser.vx += (wantX - chaser.vx) * turn
    chaser.vy += (wantY - chaser.vy) * turn
    chaser.x = Math.min(WORLD_WIDTH - CHASER_RADIUS, Math.max(CHASER_RADIUS, chaser.x + chaser.vx * dt))
    chaser.y = Math.min(world.terrain.height - CHASER_RADIUS, Math.max(CHASER_RADIUS, chaser.y + chaser.vy * dt))
  }
  world.chasers = world.chasers.filter(chaser => !(chaser.leaving && chaser.presence <= 0))
}

/** The round is over: every puff fades away. */
export function dismissChasers(world: World): void {
  for (const chaser of world.chasers) chaser.leaving = true
}

/** Can this puff hurt a bee? Only once it has fully arrived and while it stays. */
export function chaserCanHurt(chaser: ChaserState): boolean {
  return !chaser.leaving && chaser.presence >= 1
}
