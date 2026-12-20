// games/solomon/rooms/fairness.spec.ts
//
// The fairness checks: spawn distance, a safe start, and the route replays
// (with the foes held still, and moving).

import { describe, expect, it } from 'vitest'
import { fromAscii } from './room-format.js'
import { liveReplay, routeClearance, safeStart, spawnDistance } from './fairness.test.js'
import type { Tape } from './solver.test.js'

const ROOM = fromAscii('fair', [
  '##############',
  '#............#',
  '#............#',
  '#............#',
  '#P...K.....gD#',
  '##############',
])

/** Settle, then walk right until the door. */
const WALK_RIGHT: Tape = [[10, 0], [300, 2]]

describe('room fairness', () => {
  it('measures spawn distance by the larger axis', () => {
    expect(spawnDistance(ROOM)).toEqual([])
    const near = fromAscii('near', ['##########', '#........#', '#P..g...D#', '##########'])
    expect(spawnDistance(near)).toEqual(['a goblin at 4,2 starts 3 cells from the hero'])
    const rift = fromAscii('rift', ['##########', '#.M......#', '#P......D#', '##########'])
    expect(spawnDistance(rift)).toEqual(['a rift at 2,1 sits 1 cells from the hero'])
  })

  it('stands still safely at the start, and not beside a foe', () => {
    expect(safeStart(ROOM)).toBe(true)
    const close = fromAscii('close', ['##########', '#........#', '#P.g....D#', '##########'])
    expect(safeStart(close)).toBe(false)
  })

  it('replays a route that never meets a foe, frozen and live', () => {
    const quiet = fromAscii('quiet', ['##############', '#..........g.#', '#.........####', '#P...K......D#', '##############'])
    expect(routeClearance(quiet, WALK_RIGHT)).toMatchObject({ won: true, lifeLost: false })
    expect(liveReplay(ROOM, WALK_RIGHT).won || liveReplay(ROOM, WALK_RIGHT).lifeLost).toBe(true)
  })
})
