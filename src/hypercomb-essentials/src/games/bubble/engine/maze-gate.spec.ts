// games/bubble/engine/maze-gate.spec.ts
//
// The glowing gate to a world's hive maze: where it stands, how long it
// stays open, and which bee goes in.

import { describe, expect, it } from 'vitest'
import { ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import { arenaRound, arenaWorld } from './arena.test.js'
import { MAZE_GATE_SIZE, MAZE_GATE_TIME, STEP, TILE } from './constants.js'
import { closeMazeGate, openMazeGate, touchMazeGate, updateMazeGate } from './maze-gate.js'
import type { GameEvent, PlayerState, World } from './types.js'

const FLOOR = ROUND_ROWS - 1

/** A room whose floor has blocks only in `columns`: those are its resting spots. */
function room(columns: readonly number[], bees: 1 | 2 = 1): World {
  let floor = ''
  for (let col = 0; col < ROUND_COLUMNS; col++) floor += col === 0 || col === ROUND_COLUMNS - 1 || columns.includes(col) ? '#' : '.'
  return arenaWorld(arenaRound({ [FLOOR]: floor }), bees).world
}

/** Stand a bee with its middle over column `col`, on the floor. */
function standAt(bee: PlayerState, col: number): void {
  bee.body.x = (col + 0.5) * TILE - bee.body.w / 2
  bee.body.y = FLOOR * TILE - bee.body.h
}

/** The column a gate stands on. */
const columnOf = (world: World): number => Math.floor((world.mazeGate!.body.x + MAZE_GATE_SIZE / 2) / TILE)

function gateEvents(world: World): string[] {
  return world.events
    .filter((event): event is Extract<GameEvent, { type: 'maze-gate' }> => event.type === 'maze-gate')
    .map(event => event.phase)
}

describe('where the gate opens', () => {
  it('on the far-enough spot nearest the bees\' middle, standing on it, heard as it opens', () => {
    const world = room([2, 15, 25], 2)
    standAt(world.players[0], 3)
    standAt(world.players[1], 27)
    const gate = openMazeGate(world, 'meadow')!
    expect(world.mazeGate).toBe(gate)
    expect(columnOf(world)).toBe(15)
    expect(gate.body).toEqual({ x: 15.5 * TILE - MAZE_GATE_SIZE / 2, y: FLOOR * TILE - MAZE_GATE_SIZE, w: MAZE_GATE_SIZE, h: MAZE_GATE_SIZE })
    expect([gate.world, gate.timer, gate.takenBy]).toEqual(['meadow', MAZE_GATE_TIME, -1])
    expect(gateEvents(world)).toEqual(['open'])
  })

  it('never on a spot too near a bee, even the one nearest the middle; a bee out of the game does not count', () => {
    const world = room([5, 9, 20], 2)
    standAt(world.players[0], 9)
    standAt(world.players[1], 9)
    openMazeGate(world, 'meadow')
    expect(columnOf(world)).toBe(5)
    const alone = room([5, 9, 20], 2)
    standAt(alone.players[0], 20)
    standAt(alone.players[1], 9)
    alone.players[1].phase = 'out'
    openMazeGate(alone, 'meadow')
    expect(columnOf(alone)).toBe(9)
  })

  it('with every spot near a bee, on the one farthest from its nearest bee, the first in reading order on a tie', () => {
    const world = room([9, 10, 11])
    standAt(world.players[0], 11)
    openMazeGate(world, 'meadow')
    expect(columnOf(world)).toBe(9)
    const tie = room([9, 10, 11])
    standAt(tie.players[0], 10)
    openMazeGate(tie, 'meadow')
    expect(columnOf(tie)).toBe(9)
  })

  it('no spot in the room: no gate; one spot, even beside the bee: the gate', () => {
    const world = room([])
    expect(openMazeGate(world, 'meadow')).toBeNull()
    expect([world.mazeGate, gateEvents(world)]).toEqual([null, []])
    const one = room([4])
    standAt(one.players[0], 4)
    expect(openMazeGate(one, 'meadow')).not.toBeNull()
    expect(columnOf(one)).toBe(4)
  })
})

describe('the gate\'s time', () => {
  it('counts down and closes at 0, heard as it closes', () => {
    const world = room([2, 15, 25])
    openMazeGate(world, 'meadow')
    updateMazeGate(world, MAZE_GATE_TIME - STEP)
    expect(world.mazeGate!.timer).toBeCloseTo(STEP)
    updateMazeGate(world, STEP)
    expect(world.mazeGate).toBeNull()
    expect(gateEvents(world)).toEqual(['open', 'close'])
  })

  it('closes at once when asked, and closing no gate is heard as nothing', () => {
    const world = room([2, 15, 25])
    closeMazeGate(world)
    expect(gateEvents(world)).toEqual([])
    openMazeGate(world, 'meadow')
    closeMazeGate(world)
    expect([world.mazeGate, gateEvents(world)]).toEqual([null, ['open', 'close']])
  })
})

describe('going in', () => {
  it('either bee takes it by touching it; with both in, the yellow bee; once taken it is not taken again', () => {
    const world = room([2, 15, 25], 2)
    const [yellow, blue] = world.players
    standAt(yellow, 3)
    standAt(blue, 27)
    openMazeGate(world, 'meadow')
    expect(touchMazeGate(world)).toBe(false)
    standAt(blue, 15)
    expect(touchMazeGate(world)).toBe(true)
    expect(world.mazeGate!.takenBy).toBe(1)
    expect(touchMazeGate(world)).toBe(false)
    expect(gateEvents(world)).toEqual(['open', 'enter'])

    const both = room([2, 15, 25], 2)
    standAt(both.players[0], 3)
    standAt(both.players[1], 27)
    openMazeGate(both, 'meadow')
    standAt(both.players[0], 15)
    standAt(both.players[1], 15)
    touchMazeGate(both)
    expect(both.mazeGate!.takenBy).toBe(0)
  })

  it('a bee that is not playing does not take it', () => {
    const world = room([2, 15, 25])
    const bee = world.players[0]
    standAt(bee, 3)
    openMazeGate(world, 'meadow')
    standAt(bee, 15)
    bee.phase = 'dying'
    expect(touchMazeGate(world)).toBe(false)
    expect(world.mazeGate!.takenBy).toBe(-1)
  })
})
