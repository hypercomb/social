// games/bubble/engine/maze.ts
//
// THE HIVE MAZE: a timed walk through a honeycomb to the treasure, with
// nectar on the way and doors that send a bee elsewhere. In a 'maze' room
// this runs in place of every other system. The bees walk hex to hex on
// their keys (maze-geometry.ts reads them); nothing here touches lives.
//
// Walkers step hex by hex in slot order, so when both bees reach the
// treasure on one step the yellow bee finds it. Bees may share a hex.

import type { Facing, WorldId } from '../rounds/round-format.js'
import { WORLD_IDS } from '../rounds/round-format.js'
import type { HexDirection, HexPoint } from '../rounds/maze-format.js'
import { hexDistance, hexKey, hexStep, mazeHexAt, parseMaze } from '../rounds/maze-format.js'
import {
  DIFFICULTY, MAZE_CLOCK_WARN, MAZE_DOOR_TIME, MAZE_NECTAR_SCORE, MAZE_SECOND_SCORE, MAZE_SIGHT, MAZE_STEP_TIME,
  MAZE_TREASURE_FIRST, MAZE_TREASURE_STEP, MAZE_TURN_SHARE,
} from './constants.js'
import { driftTarget, hexCenter, mazeDirectionOf, walkerCenter, walkerHex } from './maze-geometry.js'
import { addScore } from './scoring.js'
import type { MazeState, MazeWalker, PlayerInput, PlayerState, World } from './types.js'
import { IDLE_INPUT } from './types.js'
import { emitEvent, playerInSlot } from './world.js'

/** The maze of a 'maze' room: its clock (the maze's, times the level's
 *  mazeClock), a walker on the start for each bee not out, its nectar, and
 *  the hexes around the start seen. Sets world.maze, places the bees and
 *  returns it. */
export function createMaze(world: World): MazeState {
  const definition = world.definition.maze
  if (!definition) throw new Error(`Round ${world.definition.id} is not a maze`)
  const parsed = parseMaze(definition)
  const clock = definition.clock * DIFFICULTY[world.difficulty].mazeClock
  const size = parsed.columns * parsed.rows
  const nectar = Array.from({ length: size }, () => false)
  for (const point of parsed.nectar) nectar[hexKey(parsed.columns, point.col, point.row)] = true
  const walkers: MazeWalker[] = world.players
    .filter(player => player.phase !== 'out')
    .map(player => ({
      slot: player.slot,
      col: parsed.start.col,
      row: parsed.start.row,
      toCol: parsed.start.col,
      toRow: parsed.start.row,
      progress: 0,
      facing: 1,
      queued: null,
      wanted: null,
      waitRelease: true,
      doorTime: 0,
      doorCol: parsed.start.col,
      doorRow: parsed.start.row,
    }))
  const maze: MazeState = {
    parsed,
    clock,
    total: clock,
    time: 0,
    walkers,
    nectar,
    nectarTaken: 0,
    seen: Array.from({ length: size }, () => false),
    finder: -1,
    done: false,
    lastTick: 0,
  }
  markSeen(maze)
  world.maze = maze
  placeMazeBees(world)
  return maze
}

/** Every hex within MAZE_SIGHT of a walker is seen. */
function markSeen(maze: MazeState): void {
  const parsed = maze.parsed
  for (const walker of maze.walkers) {
    const at = walkerHex(walker)
    for (let row = 0; row < parsed.rows; row++) {
      for (let col = 0; col < parsed.columns; col++) {
        if (hexDistance(at, { col, row }) <= MAZE_SIGHT) maze.seen[hexKey(parsed.columns, col, row)] = true
      }
    }
  }
}

/** One step of the maze, in this order: the clock runs down, the walkers step
 *  in slot order (none once the maze is done), a tick sounds for each of the
 *  last whole seconds, and the time runs out if nothing ended the maze. Each
 *  bee is then drawn on its walker. Over, it only keeps the bees placed. */
export function updateMaze(world: World, inputs: readonly PlayerInput[], dt: number): void {
  const maze = world.maze
  if (!maze) return
  if (!maze.done) {
    maze.time += dt
    maze.clock = Math.max(0, maze.clock - dt)
    for (const walker of [...maze.walkers].sort((a, b) => a.slot - b.slot)) {
      if (maze.done) break
      const player = playerInSlot(world, walker.slot)
      if (!player || player.phase !== 'playing') continue
      stepWalker(world, maze, walker, player, inputs[walker.slot] ?? IDLE_INPUT, dt)
    }
    const whole = Math.ceil(maze.clock)
    if (maze.clock > 0 && whole <= MAZE_CLOCK_WARN && whole !== maze.lastTick) {
      maze.lastTick = whole
      emitEvent(world, { type: 'maze-tick', seconds: whole })
    }
    if (!maze.done && maze.clock <= 0) {
      maze.done = true
      emitEvent(world, { type: 'maze-clear', result: 'time', bonus: 0 })
    }
    markSeen(maze)
  }
  placeMazeBees(world)
}

/** Can a bee stand on (col, row)? Every hex but a gap can be walked onto. */
function walkable(maze: MazeState, point: HexPoint): boolean {
  return mazeHexAt(maze.parsed, point) !== 'none'
}

/** The facing a way gives: east-going ways face right, west-going left. */
function facingOf(direction: HexDirection): Facing {
  return direction === 'e' || direction === 'ne' || direction === 'se' ? 1 : -1
}

/** One walker's step. A press is fresh when it differs from last step's.
 *  In a door it counts down (the bee moves at the half-way point) and keeps a
 *  fresh press for after. Stepping, it moves on, turns on a fresh press made
 *  early enough, keeps a later one, and arrives near the end. Standing (also
 *  straight after arriving or leaving a door, so a held key glides), it sets
 *  off the queued way or the one held; a wall only turns it. Every pixel
 *  walked counts as stride already counted, so the maze never adds to 'walk'. */
function stepWalker(world: World, maze: MazeState, walker: MazeWalker, player: PlayerState, input: PlayerInput, dt: number): void {
  let wanted = mazeDirectionOf(input, walker.facing)
  if (walker.waitRelease) {
    if (wanted === null) walker.waitRelease = false
    wanted = null
  }
  const press = wanted !== null && wanted !== walker.wanted ? wanted : null
  walker.wanted = wanted
  if (walker.doorTime > 0) {
    walker.doorTime -= dt
    const ending = walker.doorTime <= dt / 2
    if (ending || walker.doorTime <= MAZE_DOOR_TIME / 2 + dt / 2) {
      walker.col = walker.toCol = walker.doorCol
      walker.row = walker.toRow = walker.doorRow
    }
    if (press) walker.queued = press
    if (!ending) return
    walker.doorTime = 0
  } else if (walker.col !== walker.toCol || walker.row !== walker.toRow) {
    const from = { col: walker.col, row: walker.row }
    const turn = press && walker.progress < MAZE_TURN_SHARE ? hexStep(from, press) : null
    if (press && turn && walkable(maze, turn)) {
      walker.toCol = turn.col
      walker.toRow = turn.row
      walker.facing = facingOf(press)
    } else if (press) {
      walker.queued = press
    }
    const before = walker.progress
    walker.progress += dt / MAZE_STEP_TIME
    const arrived = walker.progress >= 1 - dt / (MAZE_STEP_TIME * 2)
    const a = hexCenter(maze.parsed, from.col, from.row)
    const b = hexCenter(maze.parsed, walker.toCol, walker.toRow)
    const walked = (Math.min(1, walker.progress) - before) * Math.hypot(b.x - a.x, b.y - a.y)
    if (walked > 0) {
      player.stride += walked
      player.strideCounted += walked
    }
    if (!arrived) return
    walker.col = walker.toCol
    walker.row = walker.toRow
    walker.progress = 0
    arrive(world, maze, walker)
    if (maze.done || walker.doorTime > 0) return
  }
  const direction = walker.queued ?? wanted
  walker.queued = null
  if (direction === null) return
  walker.facing = facingOf(direction)
  const next = hexStep({ col: walker.col, row: walker.row }, direction)
  if (!walkable(maze, next)) return
  walker.toCol = next.col
  walker.toRow = next.row
  walker.progress = 0
}

/** A walker has stepped onto its hex: nectar pays, the treasure ends the
 *  maze, and a door (sending or drifting) starts taking it through. The far
 *  end of a door never fires, since nothing arrives there by walking. */
function arrive(world: World, maze: MazeState, walker: MazeWalker): void {
  const parsed = maze.parsed
  const at = { col: walker.col, row: walker.row }
  const key = hexKey(parsed.columns, at.col, at.row)
  const center = hexCenter(parsed, at.col, at.row)
  if (maze.nectar[key]) {
    maze.nectar[key] = false
    maze.nectarTaken += 1
    addScore(world, walker.slot, MAZE_NECTAR_SCORE)
    emitEvent(world, { type: 'maze-nectar', player: walker.slot, value: MAZE_NECTAR_SCORE, x: center.x, y: center.y })
    return
  }
  if (at.col === parsed.treasure.col && at.row === parsed.treasure.row) {
    if (maze.finder !== -1) return
    maze.finder = walker.slot
    maze.done = true
    const value = mazeTreasureScore(parsed.definition.world)
    const bonus = Math.floor(maze.clock) * MAZE_SECOND_SCORE
    addScore(world, walker.slot, value)
    for (const player of world.players) addScore(world, player.slot, bonus)
    emitEvent(world, { type: 'maze-treasure', player: walker.slot, value, x: center.x, y: center.y })
    emitEvent(world, { type: 'maze-clear', result: 'treasure', bonus })
    return
  }
  const door = parsed.doors.get(key)
  const drift = parsed.hexes[at.row][at.col] === 'drift' && parsed.drifts.length > 1
    ? driftTarget(parsed, parsed.drifts.findIndex(point => point.col === at.col && point.row === at.row), maze.time)
    : null
  const to = door ? door.to : drift
  if (!to) return
  walker.doorTime = MAZE_DOOR_TIME
  walker.doorCol = to.col
  walker.doorRow = to.row
  const landing = hexCenter(parsed, to.col, to.row)
  emitEvent(world, {
    type: 'maze-door', player: walker.slot, door: door ? door.kind : 'drift', x: center.x, y: center.y, toX: landing.x, toY: landing.y,
  })
}

/** Each walker's bee drawn where the walker is: its body centred there,
 *  facing its way and standing. */
export function placeMazeBees(world: World): void {
  const maze = world.maze
  if (!maze) return
  for (const walker of maze.walkers) {
    const player = playerInSlot(world, walker.slot)
    if (!player) continue
    const center = walkerCenter(maze.parsed, walker)
    player.body.x = center.x - player.body.w / 2
    player.body.y = center.y - player.body.h / 2
    player.facing = walker.facing
    player.grounded = true
  }
}

/** Is the maze over: the treasure found or the clock run out? */
export function mazeFinished(world: World): boolean {
  return world.maze?.done === true
}

/** What the treasure of a world's maze pays: more in each later world. */
export function mazeTreasureScore(worldId: WorldId): number {
  return MAZE_TREASURE_FIRST + MAZE_TREASURE_STEP * WORLD_IDS.indexOf(worldId)
}

