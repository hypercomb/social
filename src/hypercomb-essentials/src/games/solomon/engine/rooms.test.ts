// games/solomon/engine/rooms.test.ts
//
// The small rooms and stepping helpers the engine specs share. Out of the
// build and out of spec collection; the specs import it.

import { Engine } from './engine.js'
import { SIM_DT } from './constants.js'
import type { Enemy } from './types.js'
import { fromAscii } from '../rooms/room-format.js'

/** Advance the sim by `seconds` in exact SIM_DT steps (the overlay's contract). */
export function step(e: Engine, seconds: number): void {
  const n = Math.round(seconds / SIM_DT)
  for (let i = 0; i < n; i++) e.update(SIM_DT)
}

export function feet(e: Engine): number { return e.player.y + e.player.h }

// A flat run/jump room. Door parked in the top-left corner, out of every path.
export function flatRoom(): Engine {
  return new Engine(fromAscii('flat', [
    '####################',
    '#D.................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#.......P..........#',
    '####################',
  ]))
}

// A raised platform `tall` blocks high on the right; Wren starts on the floor.
export function platformRoom(tall: 2 | 3): Engine {
  const art = tall === 2 ? [
    '##################',
    '#D...............#',
    '#................#',
    '#................#',
    '#........#########',
    '#P.......#########',
    '##################',
  ] : [
    '##################',
    '#D...............#',
    '#................#',
    '#........#########',
    '#........#########',
    '#P.......#########',
    '##################',
  ]
  return new Engine(fromAscii(`platform${tall}`, art))
}

// A left-side ledge over a lower floor — walk right off the edge to fall.
export function ledgeRoom(): Engine {
  return new Engine(fromAscii('ledge', [
    '##############',
    '#D...........#',
    '#P...........#',
    '#####........#',
    '#............#',
    '#............#',
    '##############',
  ]))
}

/** Step until `pred` is true (or the time budget runs out). Returns seconds
 *  elapsed, or -1 on timeout. Samples AFTER each update. */
export function until(e: Engine, seconds: number, pred: () => boolean): number {
  const n = Math.round(seconds / SIM_DT)
  for (let i = 0; i < n; i++) { e.update(SIM_DT); if (pred()) return (i + 1) * SIM_DT }
  return -1
}

export function foe(e: Engine, kind: string): Enemy {
  const f = e.enemies.find(en => en.kind === kind)
  if (!f) throw new Error(`no ${kind} in room`)
  return f
}

// The flat 14-wide corridor the secret-mechanic tests share.
export function secretRoom(): ReturnType<typeof fromAscii> {
  return fromAscii('secret-room', [
    '##############',
    '#D...........#',
    '#............#',
    '#..P.........#',
    '##############',
  ])
}
