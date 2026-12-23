// games/bubble/engine/maze-gate.ts
//
// THE GLOWING GATE TO A WORLD'S HIVE MAZE. It opens during the clear of the
// right numbered round, stands on a resting spot away from the bees, and
// closes when its time is up or a bee goes in. Nothing here draws a random
// number: the spot is chosen by the bees' places alone.

import { HIT_INSET, MAZE_GATE_AWAY, MAZE_GATE_SIZE, MAZE_GATE_TIME } from './constants.js'
import { boxCenterX, boxCenterY, boxesOverlap, boxStandingAt, distance } from './geometry.js'
import type { Box, MazeGateState, World } from './types.js'
import { emitEvent, viewBottom } from './world.js'

/** The gate's box standing on a resting spot. */
function gateOn(spot: { x: number; y: number }): Box {
  return boxStandingAt(spot.x, spot.y, MAZE_GATE_SIZE, MAZE_GATE_SIZE)
}

/** Open the gate to `mazeWorld`'s maze and set it on the world. Its spot is a
 *  resting spot in view at least MAZE_GATE_AWAY from every playing bee, the
 *  one nearest the bees' middle; with none that far, the spot farthest from
 *  its nearest bee. Ties go to the first in reading order. Null with no spot. */
export function openMazeGate(world: World, mazeWorld: string): MazeGateState | null {
  const bottom = viewBottom(world)
  const spots = world.terrain.restingSpots().filter(spot => spot.y >= world.viewTop + MAZE_GATE_SIZE && spot.y <= bottom)
  if (!spots.length) return null
  const bees = world.players
    .filter(player => player.phase === 'playing')
    .map(player => ({ x: boxCenterX(player.body), y: boxCenterY(player.body) }))
  const centre = (spot: { x: number; y: number }): { x: number; y: number } => {
    const box = gateOn(spot)
    return { x: boxCenterX(box), y: boxCenterY(box) }
  }
  const nearestBee = (spot: { x: number; y: number }): number => {
    const at = centre(spot)
    return bees.reduce((nearest, bee) => Math.min(nearest, distance(at.x, at.y, bee.x, bee.y)), Infinity)
  }
  let chosen = spots[0]
  const away = spots.filter(spot => nearestBee(spot) >= MAZE_GATE_AWAY)
  if (away.length) {
    const middle = bees.length
      ? { x: bees.reduce((sum, bee) => sum + bee.x, 0) / bees.length, y: bees.reduce((sum, bee) => sum + bee.y, 0) / bees.length }
      : centre(away[0])
    let best = Infinity
    for (const spot of away) {
      const at = centre(spot)
      const gap = distance(at.x, at.y, middle.x, middle.y)
      if (gap < best) {
        best = gap
        chosen = spot
      }
    }
  } else {
    let best = -1
    for (const spot of spots) {
      const gap = nearestBee(spot)
      if (gap > best) {
        best = gap
        chosen = spot
      }
    }
  }
  const gate: MazeGateState = { world: mazeWorld, body: gateOn(chosen), timer: MAZE_GATE_TIME, takenBy: -1 }
  world.mazeGate = gate
  emitEvent(world, { type: 'maze-gate', phase: 'open', x: boxCenterX(gate.body), y: boxCenterY(gate.body) })
  return gate
}

/** Count the gate's time down; at 0 it closes. */
export function updateMazeGate(world: World, dt: number): void {
  const gate = world.mazeGate
  if (!gate) return
  gate.timer = Math.max(0, gate.timer - dt)
  if (gate.timer <= 0) closeMazeGate(world)
}

/** Has a playing bee gone into the gate? Then it is taken by that bee (the
 *  first in slot order) and heard. */
export function touchMazeGate(world: World): boolean {
  const gate = world.mazeGate
  if (!gate || gate.takenBy !== -1) return false
  const bee = [...world.players]
    .sort((a, b) => a.slot - b.slot)
    .find(player => player.phase === 'playing' && boxesOverlap(player.body, gate.body, HIT_INSET))
  if (!bee) return false
  gate.takenBy = bee.slot
  emitEvent(world, { type: 'maze-gate', phase: 'enter', x: boxCenterX(gate.body), y: boxCenterY(gate.body) })
  return true
}

/** Close the gate at once (its time is up, or a warp was kept during the clear). */
export function closeMazeGate(world: World): void {
  const gate = world.mazeGate
  if (!gate) return
  world.mazeGate = null
  emitEvent(world, { type: 'maze-gate', phase: 'close', x: boxCenterX(gate.body), y: boxCenterY(gate.body) })
}
