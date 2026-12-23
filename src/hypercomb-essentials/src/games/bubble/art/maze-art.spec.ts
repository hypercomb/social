// games/bubble/art/maze-art.spec.ts

import { describe, expect, it } from 'vitest'
import { arenaMaze } from '../engine/arena.test.js'
import { MAZE_DOOR_TIME, MAZE_GATE_SIZE, MAZE_GATE_TIME, MAZE_HEX_RADIUS } from '../engine/constants.js'
import { driftTarget, hexCenter } from '../engine/maze-geometry.js'
import type { MazeGateState, PlayerState, World } from '../engine/types.js'
import { MAZE_LETTERS } from '../rounds/maze-format.js'
import { drawMazeBees, drawMazeGate, drawMazeRoom, driftColour, MAZE_DOOR_COLOURS, mazeDoorColour } from './maze-art.js'
import { recordingCanvas } from './scene-kit.test.js'
import type { RecordingContext } from './scene-kit.test.js'

/** Draw a maze room and check the canvas is left as it was found. */
function room(world: World, time = 1.3): RecordingContext {
  const { recording } = recordingCanvas()
  drawMazeRoom(recording.ctx, world, time)
  expect(recording.depth).toBe(0)
  expect(recording.underflow).toBe(false)
  expect(recording.invalidColors).toEqual([])
  expect(recording.effectsAsked).toEqual([])
  return recording
}

/** Every colour a fill or stroke was set to. */
function colours(recording: RecordingContext): Set<string> {
  const seen = new Set<string>()
  for (const call of recording.calls) {
    if (call.name === '=fillStyle' || call.name === '=strokeStyle') seen.add(String(call.args[0]))
  }
  return seen
}

/** The paths drawn round a point: a hex whose first corner (its top) sits right above it. */
function hexDrawnAt(recording: RecordingContext, x: number, y: number): boolean {
  return recording.named('moveTo').some(call => Math.abs(Number(call.args[0]) - x) < 1e-6 && Math.abs(Number(call.args[1]) - y) < MAZE_HEX_RADIUS + 1e-6 && Number(call.args[1]) < y)
}

// Floor, a two-way pair (a), a one-way door (B) and its pad (b), two drift doors, nectar, the start and the treasure.
const EVERY_KIND = [
  '@.a..*',
  '.B~...',
  '..a.b.',
  '.~..$.',
]

describe('a maze room', () => {
  it('draws every kind of hex, with the doors in their letters\' colours', () => {
    const { world, maze } = arenaMaze(EVERY_KIND)
    expect(maze.parsed.doors.size).toBe(3)
    expect(maze.parsed.pads.size).toBe(1)
    expect(maze.parsed.drifts.length).toBe(2)
    const recording = room(world)
    const seen = colours(recording)
    expect(seen.has(MAZE_DOOR_COLOURS.a)).toBe(true)
    expect(seen.has(MAZE_DOOR_COLOURS.b)).toBe(true)
    expect(seen.has(driftColour(1.3, 0))).toBe(true)
    // Every hex of the map has its outline drawn.
    for (let row = 0; row < maze.parsed.rows; row++) {
      for (let col = 0; col < maze.parsed.columns; col++) {
        if (maze.parsed.hexes[row][col] === 'none') continue
        const center = hexCenter(maze.parsed, col, row)
        expect(hexDrawnAt(recording, center.x, center.y), `${col},${row}`).toBe(true)
      }
    }
  })

  it('gives each of the eight letters a colour of its own', () => {
    const all = [...MAZE_LETTERS].map(letter => mazeDoorColour(letter))
    expect(new Set(all).size).toBe(MAZE_LETTERS.length)
    expect(mazeDoorColour('C')).toBe(mazeDoorColour('c'))
  })

  it('points a one-way door\'s chevron at its pad', () => {
    const { world, maze } = arenaMaze(EVERY_KIND)
    const recording = room(world)
    const door = [...maze.parsed.doors.values()].find(candidate => candidate.kind === 'one-way')!
    const from = hexCenter(maze.parsed, door.at.col, door.at.row)
    const to = hexCenter(maze.parsed, door.to.col, door.to.row)
    const rotations = recording.named('rotate').map(call => Number(call.args[0]))
    expect(rotations.some(angle => Math.abs(angle - Math.atan2(to.y - from.y, to.x - from.x)) < 1e-9)).toBe(true)
  })

  it('shimmers a drifting door, cycles its hue, and pulses the hex it leads to now', () => {
    const { world, maze } = arenaMaze(EVERY_KIND)
    expect(driftColour(0, 0)).not.toBe(driftColour(2, 0))
    maze.time = 0
    const target = driftTarget(maze.parsed, 0, maze.time)
    const center = hexCenter(maze.parsed, target.col, target.row)
    const recording = room(world, 0.4)
    // The pulse is a ring a little inside the target hex, in the door's hue.
    const pulse = recording.named('moveTo').some(call => Math.abs(Number(call.args[0]) - center.x) < 1e-6
      && Math.abs(Number(call.args[1]) - (center.y - (MAZE_HEX_RADIUS - 3))) < 1e-6)
    expect(pulse).toBe(true)
    expect(colours(recording).has(driftColour(0.4, 0))).toBe(true)
    // The shimmer band changes with time.
    const at = (time: number): string => JSON.stringify(room(world, time).calls.filter(call => call.name === 'lineTo'))
    expect(at(0.1)).not.toBe(at(0.6))
  })

  it('draws the nectar and the Sun Cell until they are taken', () => {
    const { world, maze } = arenaMaze(EVERY_KIND)
    const amber = (recording: RecordingContext): number => recording.named('=fillStyle').filter(call => call.args[0] === '#ff9f1a').length
    const sunCell = (recording: RecordingContext): number => recording.named('=fillStyle').filter(call => call.args[0] === '#ffd640').length
    expect(amber(room(world))).toBe(1)
    expect(sunCell(room(world))).toBe(1)
    maze.nectar.fill(false)
    maze.finder = 0
    expect(amber(room(world))).toBe(0)
    expect(sunCell(room(world))).toBe(0)
  })

  it('draws a dark maze\'s unseen hexes plain, its seen ones washed, and the nectar out of sight not at all', () => {
    const map = ['@.......*.$']
    const lit = arenaMaze(map)
    const dark = arenaMaze(map, { dark: true })
    const plain = room(lit.world)
    const shaded = room(dark.world)
    const darkFills = shaded.named('=fillStyle').filter(call => call.args[0] === '#140b04').length
    // Out of sight: the nectar and the Sun Cell, and every hex past the bee's sight.
    expect(darkFills).toBeGreaterThan(0)
    expect(plain.named('=fillStyle').filter(call => call.args[0] === '#140b04').length).toBe(0)
    expect(shaded.named('=fillStyle').filter(call => call.args[0] === '#ff9f1a').length).toBe(0)
    expect(plain.named('=fillStyle').filter(call => call.args[0] === '#ff9f1a').length).toBe(1)
    // A hex seen before and now out of sight is drawn, then washed.
    dark.maze.seen.fill(true)
    const remembered = room(dark.world)
    expect(remembered.named('=fillStyle').filter(call => call.args[0] === '#140b04').length).toBe(0)
    expect(remembered.named('=fillStyle').filter(call => call.args[0] === 'rgba(12, 7, 2, 0.55)').length).toBeGreaterThan(0)
    expect(remembered.named('=fillStyle').filter(call => call.args[0] === '#ff9f1a').length).toBe(1)
  })
})

describe('the bees in a maze', () => {
  /** Draw the bees, noting the scale each was drawn at. */
  function bees(world: World, players: readonly PlayerState[]): { scales: number[]; recording: RecordingContext } {
    const { recording } = recordingCanvas()
    const scales: number[] = []
    drawMazeBees(recording.ctx, world, players, 1, () => {
      const last = recording.named('scale').at(-1)
      scales.push(Number(last?.args[0] ?? 1))
    })
    expect(recording.depth).toBe(0)
    return { scales, recording }
  }

  it('draws a bee whole on its hex, and shrunk inside a door', () => {
    const { world, maze, players } = arenaMaze(EVERY_KIND)
    expect(bees(world, players).scales).toEqual([1])
    const walker = maze.walkers[0]
    walker.doorTime = MAZE_DOOR_TIME * 0.75
    const { scales, recording } = bees(world, players)
    expect(scales[0]).toBeCloseTo(0.5, 9)
    // With a swirl round it.
    expect(recording.named('arc').length).toBeGreaterThan(0)
  })

  it('stands two bees on one hex a little apart', () => {
    const { world, players } = arenaMaze(EVERY_KIND, { playerCount: 2 })
    const { recording } = bees(world, players)
    const shifts = recording.named('translate').filter((_, i) => i % 2 === 0).map(call => Number(call.args[0]))
    expect(shifts).toHaveLength(2)
    expect(Math.abs(shifts[1] - shifts[0] - 4)).toBeLessThan(1e-9)
  })
})

describe('the maze gate', () => {
  const gate = (timer: number): MazeGateState => ({ world: 'meadow', body: { x: 200, y: 300, w: MAZE_GATE_SIZE, h: MAZE_GATE_SIZE }, timer, takenBy: -1 })

  /** How far round its ring reaches, 0..1; 0 when no ring is drawn. */
  function ring(state: MazeGateState): number {
    const { recording } = recordingCanvas()
    drawMazeGate(recording.ctx, state, 2)
    expect(recording.depth).toBe(0)
    expect(recording.invalidColors).toEqual([])
    const arc = recording.named('arc').find(call => call.args[2] === MAZE_GATE_SIZE / 2 + 5)
    return arc ? (Number(arc.args[4]) + Math.PI / 2) / (Math.PI * 2) : 0
  }

  it('empties its ring as its time runs out', () => {
    expect(ring(gate(MAZE_GATE_TIME))).toBeCloseTo(1, 9)
    expect(ring(gate(MAZE_GATE_TIME / 2))).toBeCloseTo(0.5, 9)
    expect(ring(gate(0))).toBe(0)
  })
})
