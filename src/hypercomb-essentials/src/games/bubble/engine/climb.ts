import { ROUND_ROWS } from '../rounds/round-format.js'
import {
  CLIMB_DOOR_SCORE_PER_BAND, CLIMB_JAR_SCORE, CLIMB_KEY_SCORE, CLIMB_LEVER_SCORE,
  DIFFICULTY, GRAVITY, HURRY_FLOOR, LAP_HURRY_STEP, MAX_FALL_SPEED, TIDE_DELAY,
  TIDE_RISE, TIDE_STOP_ROWS, TIDE_WARN_ROWS, TILE,
} from './constants.js'
import { boxBottom, boxCenterX, boxCenterY, boxesOverlap } from './geometry.js'
import { killPlayer } from './player.js'
import { addScore } from './scoring.js'
import { Terrain } from './terrain.js'
import type { Box, ClimbPhase, ClimbState, PlayerSlot, World } from './types.js'
import { emitEvent } from './world.js'

function signal(
  world: World, phase: ClimbPhase, target: Box, player: PlayerSlot | -1 = -1, count = 0,
): void {
  emitEvent(world, { type: 'climb', phase, player, x: boxCenterX(target), y: boxCenterY(target), count })
}

function takeKeys(world: World, climb: ClimbState): void {
  for (const [index, key] of climb.keys.entries()) {
    if (climb.keysTaken[index]) continue
    const bee = world.players.find(player => player.phase === 'playing' && boxesOverlap(player.body, key))
    if (!bee) continue
    climb.keysTaken[index] = true
    addScore(world, bee.slot, CLIMB_KEY_SCORE)
    const taken = climb.keysTaken.filter(Boolean).length
    signal(world, 'key', key, bee.slot, taken)
    if (taken === climb.keys.length && !climb.doorOpen) {
      climb.doorOpen = true
      signal(world, 'open', climb.door, bee.slot, taken)
    }
  }
}

function pullLevers(world: World, climb: ClimbState): void {
  for (const [index, lever] of climb.levers.entries()) {
    if (climb.leversPulled[index]) continue
    const bee = world.players.find(player => player.phase === 'playing' && boxesOverlap(player.body, lever))
    if (!bee) continue
    climb.leversPulled[index] = true
    addScore(world, bee.slot, CLIMB_LEVER_SCORE)
    signal(world, 'lever', lever, bee.slot, climb.leversPulled.filter(Boolean).length)
    openBand(world, Math.floor(lever.y / TILE / ROUND_ROWS))
  }
}

function moveJar(world: World, climb: ClimbState, dt: number): void {
  const jar = climb.jar
  if (!jar || jar.home) return
  if (jar.holder !== -1) return

  jar.vy = Math.min(MAX_FALL_SPEED, jar.vy + GRAVITY * dt)
  if (world.terrain.moveY(jar.body, jar.vy * dt).landed) jar.vy = 0
  if (climb.goal === 'tide' && boxBottom(jar.body) > climb.tide) {
    jar.body.y = climb.tide - jar.body.h
    jar.vy = 0
  }

  const previous = world.players.find(player => player.slot === jar.droppedBy)
  if (!previous || previous.phase !== 'playing' || !boxesOverlap(previous.body, jar.body)) jar.droppedBy = -1
  // A deliberate drop stays down until that bee steps away. The other bee
  // can take it immediately, including while standing beside the first.
  const bee = world.players.find(player =>
    player.phase === 'playing' && player.slot !== jar.droppedBy && boxesOverlap(player.body, jar.body),
  )
  if (!bee) return
  jar.holder = bee.slot
  jar.droppedBy = -1
  signal(world, 'take', jar.body, bee.slot)
}

function riseTide(world: World, climb: ClimbState, dt: number): void {
  const risingFor = Math.min(dt, world.playTime - TIDE_DELAY)
  if (risingFor <= 0) return
  const before = climb.tide
  const stop = climb.door.y + TIDE_STOP_ROWS * TILE
  climb.tide = Math.max(stop, climb.tide - tidePace(world) * risingFor)
  const surface = { x: 0, y: climb.tide, w: world.terrain.columns * TILE, h: 0 }
  if (before === world.terrain.height && climb.tide < before) signal(world, 'tide', surface)

  let lowest = -Infinity
  for (const bee of world.players) {
    if (bee.phase !== 'playing') continue
    const feet = boxBottom(bee.body)
    lowest = Math.max(lowest, feet)
    if (feet > climb.tide && !world.flourish && world.flourishOut <= 0) killPlayer(world, bee)
  }
  const gap = climb.tide - lowest
  const warning = TIDE_WARN_ROWS * TILE
  if (!climb.tideWarned && gap <= warning) {
    climb.tideWarned = true
    signal(world, 'tide-near', surface)
  } else if (gap > warning * 2) climb.tideWarned = false

  world.enemies = world.enemies.filter(enemy => {
    if (boxBottom(enemy.body) <= climb.tide) return true
    const bubble = enemy.bubbleId && world.bubbles.find(entry => entry.id === enemy.bubbleId)
    if (bubble && bubble.cargo.type === 'enemy' && bubble.cargo.enemyId === enemy.id) bubble.cargo = { type: 'empty' }
    if (enemy.phase !== 'defeated') signal(world, 'wash', enemy.body)
    return false
  })
  world.items = world.items.filter(item => boxBottom(item.body) <= climb.tide)
}

function enterDoor(world: World, climb: ClimbState): void {
  if (!climb.doorOpen) return
  const bee = world.players.find(player => player.phase === 'playing' && boxesOverlap(player.body, climb.door)
    && (climb.goal !== 'carry' || climb.jar?.holder === player.slot))
  if (!bee) return

  climb.entered = bee.slot
  const points = CLIMB_DOOR_SCORE_PER_BAND * climb.bandsOpen.length
  for (const player of world.players) {
    if (player.phase === 'playing') addScore(world, player.slot, points)
  }
  if (climb.jar?.holder === bee.slot) {
    climb.jar.home = true
    climb.jar.holder = -1
    addScore(world, bee.slot, CLIMB_JAR_SCORE)
  }
  signal(world, 'enter', climb.door, bee.slot)
}

/** Advance the climb once, after movement and ordinary collisions. */
export function tendClimb(world: World, dt: number): void {
  const climb = world.climb
  if (!climb || climb.entered !== -1) return

  for (const bee of world.players) {
    if (bee.phase === 'playing' && bee.grounded) {
      climb.footholds[bee.slot] = { x: boxCenterX(bee.body), y: boxBottom(bee.body) }
    }
  }
  if (climb.goal === 'keys') takeKeys(world, climb)
  if (climb.goal === 'levers') pullLevers(world, climb)
  if (climb.jar) moveJar(world, climb, dt)
  if (climb.goal === 'tide') riseTide(world, climb, dt)
  enterDoor(world, climb)
}

/** Open every wax gate in one band and preserve the bands already opened. */
export function openBand(world: World, band: number): void {
  const climb = world.climb
  const layout = world.round.climb
  if (!climb || !layout || climb.bandsOpen[band] !== false) return

  climb.bandsOpen[band] = true
  climb.bandOpenedAt[band] = world.time
  const cells = world.round.cells.map(row => [...row])
  const opening = layout.gates.filter(gate => Math.floor(gate.row / ROUND_ROWS) === band)
  for (const gate of layout.gates) {
    if (climb.bandsOpen[Math.floor(gate.row / ROUND_ROWS)]) cells[gate.row][gate.col] = 'air'
  }
  world.terrain = new Terrain(cells)
  for (let index = 0; index < opening.length;) {
    const first = opening[index++]
    let nextCol = first.col + 1
    while (opening[index]?.row === first.row && opening[index].col === nextCol) {
      index++
      nextCol++
    }
    signal(world, 'gate', { x: first.col * TILE, y: first.row * TILE, w: (nextCol - first.col) * TILE, h: TILE })
  }
}

/** The tide follows the same difficulty and lap factors as the hurry. */
export function tidePace(world: World): number {
  const lapFactor = 1 - LAP_HURRY_STEP * Math.max(0, world.lap - 1)
  return TIDE_RISE / Math.max(HURRY_FLOOR, lapFactor * DIFFICULTY[world.difficulty].hurry)
}
