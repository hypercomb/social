// games/bubble/engine/currents.ts
//
// WHERE A FLOATING BUBBLE WANTS TO GO. Bubbles rise; under a block they slide
// toward the nearest opening wide enough to pass; near the top they collect at
// the round's gathering point; inside a stream they go the stream's way. A
// tall round is gathered band by band, one screen high each: a bubble collects
// at the point of the band it is in, so it never has a whole climb to rise.
// This is the wanted velocity only: bubbles.ts steers toward it and the
// terrain stops the bubble where it must.

import {
  BUBBLE_RADIUS, FLOAT_RISE_SPEED, FLOAT_SLIDE_SPEED, GATHER_SLOW_RADIUS, GATHER_SPEED, SLIDE_SCAN_TILES,
  STREAM_SPEED, TILE, WORLD_HEIGHT,
} from './constants.js'
import type { World } from './types.js'

export interface BubbleCurrent {
  readonly vx: number
  readonly vy: number
}

const STILL: BubbleCurrent = Object.freeze({ vx: 0, vy: 0 })

/** The centre, in world units, of the gathering point a bubble at height `y`
 *  goes to: in a tall round with `gathers`, the point of the band (one screen
 *  high) it is in; otherwise the round's one point. No `y`: the top band's. */
export function gatherPoint(world: World, y = 0): { x: number; y: number } {
  const definition = world.definition
  const points = definition.gathers
  const band = Math.floor(y / WORLD_HEIGHT)
  // A band below the last point given uses the lowest one; a height that is not a number, the round's own point.
  const gather = points?.length ? points[Math.min(points.length - 1, Math.max(0, band))] ?? definition.gather : definition.gather
  return { x: (gather.col + 0.5) * TILE, y: (gather.row + 0.5) * TILE }
}

/** The velocity a floating bubble centred at (x, y) is carried at. */
export function bubbleCurrent(world: World, x: number, y: number): BubbleCurrent {
  for (const stream of world.definition.streams ?? []) {
    const inside = x >= stream.col * TILE && x < (stream.col + stream.width) * TILE
      && y >= stream.row * TILE && y < (stream.row + stream.height) * TILE
    if (!inside) continue
    switch (stream.direction) {
      case 'up': return { vx: 0, vy: -STREAM_SPEED }
      case 'down': return { vx: 0, vy: STREAM_SPEED }
      case 'left': return { vx: -STREAM_SPEED, vy: 0 }
      case 'right': return { vx: STREAM_SPEED, vy: 0 }
    }
  }

  const terrain = world.terrain
  const home = gatherPoint(world, y)

  // Near the gathering height: home in, slowing as it arrives so the cluster settles.
  if (y <= home.y + TILE) {
    const dx = home.x - x
    const dy = home.y - y
    const length = Math.hypot(dx, dy)
    if (length < 1) return STILL
    const speed = GATHER_SPEED * Math.min(1, length / GATHER_SLOW_RADIUS)
    return { vx: (dx / length) * speed, vy: (dy / length) * speed }
  }

  // A block just above: slide toward the nearest opening it fits through.
  if (terrain.circleBlocked(x, y - 2, BUBBLE_RADIUS)) {
    const row = terrain.rowOf(y - BUBBLE_RADIUS - 2)
    const col = terrain.columnOf(x)
    const width = Math.ceil((BUBBLE_RADIUS * 2) / TILE)
    const { left, right } = terrain.openingsInRow(row, col, width, SLIDE_SCAN_TILES)
    let target: number
    if (left === null && right === null) target = home.x
    else if (left === null) target = right!
    else if (right === null) target = left
    else {
      const toLeft = x - left
      const toRight = right - x
      target = toLeft === toRight ? (home.x < x ? left : right) : toLeft < toRight ? left : right
    }
    const dx = target - x
    if (Math.abs(dx) < 1) return { vx: 0, vy: -FLOAT_RISE_SPEED }
    return { vx: Math.sign(dx) * FLOAT_SLIDE_SPEED, vy: 0 }
  }

  return { vx: 0, vy: -FLOAT_RISE_SPEED }
}
