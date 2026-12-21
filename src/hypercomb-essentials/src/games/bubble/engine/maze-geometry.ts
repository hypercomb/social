// games/bubble/engine/maze-geometry.ts
//
// WHERE THINGS ARE IN A HIVE MAZE. Pointy-top hexes, odd rows half a hex to
// the right, the whole map centred in the play area below MAZE_TOP. How keys
// and taps turn into one of the six ways, how far a walker is along its step
// or through a door, where a drifting door sends a bee now, and what a dark
// maze shows. Plain arithmetic: no state is changed here.

import type { Facing } from '../rounds/round-format.js'
import type { HexDirection, HexPoint, ParsedMaze } from '../rounds/maze-format.js'
import { HEX_DIRECTIONS, hexDistance, hexKey } from '../rounds/maze-format.js'
import {
  HEX_SECTOR, MAZE_DOOR_TIME, MAZE_DRIFT_PERIOD, MAZE_HEX_HEIGHT, MAZE_HEX_RADIUS, MAZE_HEX_WIDTH, MAZE_ROW_STEP,
  MAZE_SIGHT, MAZE_TAP_DEAD, MAZE_TOP, WORLD_HEIGHT, WORLD_WIDTH,
} from './constants.js'
import type { MazeState, MazeWalker, PlayerInput, PlayerSlot, World } from './types.js'

/** The top-left of the map: centred in the play area below MAZE_TOP. */
export function mazeOrigin(parsed: ParsedMaze): { x: number; y: number } {
  return {
    x: (WORLD_WIDTH - (parsed.columns + 0.5) * MAZE_HEX_WIDTH) / 2,
    y: MAZE_TOP + (WORLD_HEIGHT - MAZE_TOP - ((parsed.rows - 1) * MAZE_ROW_STEP + MAZE_HEX_HEIGHT)) / 2,
  }
}

/** The centre of hex (col, row). */
export function hexCenter(parsed: ParsedMaze, col: number, row: number): { x: number; y: number } {
  const origin = mazeOrigin(parsed)
  return {
    x: origin.x + (col + (row % 2) / 2 + 0.5) * MAZE_HEX_WIDTH,
    y: origin.y + MAZE_HEX_RADIUS + row * MAZE_ROW_STEP,
  }
}

/** The way a bee's keys ask: left or right alone go west or east; jump goes
 *  up (north-east or north-west by the keys, or by its facing), blow goes
 *  down likewise, and jump wins over blow. Null when nothing is pressed. */
export function mazeDirectionOf(input: PlayerInput, facing: Facing): HexDirection | null {
  const h = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  const side = h !== 0 ? h : facing
  if (input.jump) return side > 0 ? 'ne' : 'nw'
  if (input.blow) return side > 0 ? 'se' : 'sw'
  if (h > 0) return 'e'
  if (h < 0) return 'w'
  return null
}

/** The keys that ask for a way: mazeDirectionOf's inverse. */
export function inputForDirection(direction: HexDirection): PlayerInput {
  switch (direction) {
    case 'e': return { left: false, right: true, jump: false, blow: false }
    case 'w': return { left: true, right: false, jump: false, blow: false }
    case 'ne': return { left: false, right: true, jump: true, blow: false }
    case 'nw': return { left: true, right: false, jump: true, blow: false }
    case 'se': return { left: false, right: true, jump: false, blow: true }
    case 'sw': return { left: true, right: false, jump: false, blow: true }
    default: {
      const unhandled: never = direction
      throw new Error(`unknown hex direction ${String(unhandled)}`)
    }
  }
}

/** The one of the six ways nearest the angle of (dx, dy), y down. */
export function directionToward(dx: number, dy: number): HexDirection {
  const n = HEX_DIRECTIONS.length
  return HEX_DIRECTIONS[((Math.round(Math.atan2(dy, dx) / HEX_SECTOR) % n) + n) % n]
}

/** The hex a walker counts as on: where it set out from until half way, then where it is going. */
export function walkerHex(walker: MazeWalker): HexPoint {
  return walker.progress < 0.5 ? { col: walker.col, row: walker.row } : { col: walker.toCol, row: walker.toRow }
}

/** Where a walker is drawn: between its two hexes' centres, by its progress. */
export function walkerCenter(parsed: ParsedMaze, walker: MazeWalker): { x: number; y: number } {
  const from = hexCenter(parsed, walker.col, walker.row)
  const to = hexCenter(parsed, walker.toCol, walker.toRow)
  return { x: from.x + (to.x - from.x) * walker.progress, y: from.y + (to.y - from.y) * walker.progress }
}

/** How big a walker is drawn: 1 outside a door; inside one it shrinks to
 *  nothing at the half-way point, then grows back. */
export function doorScale(walker: MazeWalker): number {
  if (!(walker.doorTime > 0)) return 1
  const half = MAZE_DOOR_TIME / 2
  return Math.abs(walker.doorTime - half) / half
}

/** Where drifting door `index` sends a bee at `time`: every other drift door
 *  in turn, a new one each MAZE_DRIFT_PERIOD, never itself. */
export function driftTarget(parsed: ParsedMaze, index: number, time: number): HexPoint {
  const k = parsed.drifts.length
  const p = Math.floor(time / MAZE_DRIFT_PERIOD)
  return parsed.drifts[(index + 1 + (p % (k - 1))) % k]
}

/** How a hex shows: every hex is lit in a maze that is not dark; in a dark
 *  one a hex within MAZE_SIGHT of a walker is lit, one seen before is
 *  'seen', and the rest are dark. */
export function mazeLight(maze: MazeState, col: number, row: number): 'lit' | 'seen' | 'dark' {
  if (!maze.parsed.definition.dark) return 'lit'
  const point = { col, row }
  if (maze.walkers.some(walker => hexDistance(walkerHex(walker), point) <= MAZE_SIGHT)) return 'lit'
  return maze.seen[hexKey(maze.parsed.columns, col, row)] ? 'seen' : 'dark'
}

/** A tap at (x, y) for bee `slot`, as keys: a step toward it from the
 *  bee's hex. A tap within MAZE_TAP_DEAD of that hex's centre, no maze, or
 *  no such walker: null. */
export function mazeTapInput(world: World, slot: PlayerSlot, x: number, y: number): PlayerInput | null {
  const maze = world.maze
  const walker = maze?.walkers.find(candidate => candidate.slot === slot)
  if (!maze || !walker) return null
  const at = walkerHex(walker)
  const center = hexCenter(maze.parsed, at.col, at.row)
  if (Math.hypot(x - center.x, y - center.y) < MAZE_TAP_DEAD) return null
  return inputForDirection(directionToward(x - center.x, y - center.y))
}
