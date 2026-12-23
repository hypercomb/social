// games/bubble/engine/enemies.ts
//
// THE GARDEN PESTS. Eight kinds, each with its own ways (the full brief is
// src/documentation/bubblebee.md, "Pests"):
//
//   ant      walks; turns at walls; at an edge walks off or turns; jumps up
//            to a ledge when a bee is above
//   beetle   walks, never off an edge; seeing a bee on its level, aims, then
//            charges
//   hopper   waits on the ground, then hops toward the nearest bee
//   hornet   walks, never off an edge; seeing a bee on its level, aims, then
//            fires a stinger
//   wasp     flies on the diagonal, bouncing off every block and the screen
//   moth     flies level in a slow weave, drifting toward a bee's height
//   spider   drops on its silk, hangs, climbs back, crawls along, drops again
//   giant hornet  big and slow; hunts the nearest bee, turning toward it a
//            little at a time, sliding along solid blocks, passing ledges
//
// An active ground pest that lands on a trampoline bounces off it as high as
// its own jump and goes on the way it was walking; a stunned one lies on it.
// In a tall round each pest drops in from the top of its own screen-high
// band, and the round's own height (not the screen's) bounds every pest.
//
// A pest's life: 'entering' (drops in to its place during the intro) →
// 'active' → 'trapped' in a bubble (bubbles.ts owns the bubble; this file
// keeps the pest at its centre) → 'defeated' (thrown up, spinning, lands as a
// treat) — or it breaks free angry. Pollen 'stunned' it for a while.
//
// Ground pests move only through the terrain (moveX, moveY, wrap, edgeAhead,
// ledgeAbove), so they obey exactly the rules the bees do. The terrain checks
// a body's edges with a small inset; a body sliding past a block's corner can
// catch it by a unit or two, so every move here is followed by a check that
// keeps an active pest out of solid blocks.
//
// Choices the brief leaves open, settled here:
//   • An entering pest starts with its feet at the top edge of its band (the
//     screen, in a one-screen round: just out of sight) and drops straight
//     down to its home.
//   • A pest bounced off a trampoline is in the air like one that walked off
//     an edge ('fall'), so it drifts on the way it faces; a hopper keeps
//     hopping. Lap and anger never change the bounce's height.
//   • The giant hornet keeps its heading in vx, vy. With no bee to hunt it
//     flies straight and turns back off whatever stops it.
//   • An ant that chooses to walk off an edge remembers it in `actionTime`:
//     the seconds it takes to walk WALK_OFF_LENGTH (by then it is surely
//     over the edge), while it does not decide about an edge again. Turning,
//     or leaving the ground, forgets it.
//   • An ant reconsiders which way it faces each time its active phase's
//     phaseTime crosses a multiple of ANT_FACE_EVERY.
//   • An ant jumps straight up, so it comes down on the ledge it saw; it
//     walks on while falling.
//   • A pest with no bee to follow keeps the way it faces. A bee within half
//     a pest's width across counts as straight above or below: no turn.
//   • A defeated pest falls no faster than MAX_FALL_SPEED, bounces off the
//     side walls and the lid, and lands only where its whole body is clear of
//     solid. At DEFEAT_MAX_FLIGHT it is lifted straight up, a row at a time,
//     until it is clear, and lands there.
//   • A pest that breaks free, or wakes from a stun, inside a block (a
//     bubble's corners reach past its rim) moves to the nearest open spot.
//   • Angry and later laps speed up every pace a pest has: walking, the
//     beetle's charge, the spider's drop and climb. Hop and jump heights stay.
//   • A second pollen while a pest is still stunned stuns it again, in the
//     new chain.
//   • The 'defeat' event's score is what the bee won: 0 when no bee did.
//   • A shielded defeat reads the bee's wax shield the moment each pest is
//     beaten: a shield that runs out while its chain still bursts beats the
//     rest of that chain plainly.

import type { EnemyKind, Facing } from '../rounds/round-format.js'
import { GROUND_ENEMIES, JUMP_ROWS } from '../rounds/round-format.js'
import {
  ANGRY_SPEED_FACTOR, ANT_EDGE_DROP_CHANCE, ANT_FACE_EVERY, ANT_JUMP_COOLDOWN, BEETLE_AIM_TIME,
  BEETLE_CHARGE_SPEED, BEETLE_CHARGE_TIME, BEETLE_REST_TIME, BEETLE_SIGHT_TILES, DEFEAT_GRAVITY, DIFFICULTY,
  DEFEAT_LAND_AFTER, DEFEAT_LAUNCH_SPEED, DEFEAT_MAX_FLIGHT, DEFEAT_SPREAD_MAX, DEFEAT_SPREAD_MIN,
  ENEMY_HEIGHT, ENEMY_JUMP_SPEED, ENEMY_SPEED, ENEMY_WIDTH, ENTER_TIME, ESCAPE_HOP_SPEED, FOOT_INSET,
  GIANT_HORNET_HEIGHT, GIANT_HORNET_TURN, GIANT_HORNET_WIDTH, GRAVITY, HIGHER_ROWS, HOPPER_ANGRY_WAIT,
  HOPPER_BIG_HOP, HOPPER_SMALL_HOP, HOPPER_WAIT_MAX, HOPPER_WAIT_MIN, HORNET_AIM_TIME,
  HORNET_ANGRY_COOLDOWN, HORNET_FIRE_COOLDOWN, HORNET_SIGHT_TILES, LAP_SPEED_STEP, LEVEL_TOLERANCE,
  MAX_FALL_SPEED, MOTH_DRIFT_SPEED, MOTH_WAVE_AMPLITUDE, MOTH_WAVE_PERIOD, SPIDER_CLIMB_SPEED,
  SPIDER_CRAWL_MAX_TILES, SPIDER_CRAWL_MIN_TILES, SPIDER_DROP_SPEED, SPIDER_MAX_DROP_TILES, SPIDER_PAUSE,
  SPIDER_SIGHT_TILES, STIR_PACE_OF, STUN_TIME, TILE, TRAMPOLINE_PEST_SPEED, WALK_OFF_LENGTH, WORLD_HEIGHT, WORLD_WIDTH,
} from './constants.js'
import { approach, boxBottom, boxCenterX, boxCenterY, boxStandingAt, clamp, distance } from './geometry.js'
import { defeatScore, dropDefeatTreat, dropTrophy } from './items.js'
import { hasOpening, OPENING_CAP, OPENING_POINTS } from './pest-tactics.js'
import { fireStinger } from './projectiles.js'
import { addScore } from './scoring.js'
import type { Terrain, VerticalMove } from './terrain.js'
import type { BubbleState, Box, DefeatCause, EnemyAction, EnemyState, PlayerSlot, PlayerState, World } from './types.js'
import { countChainDefeat, emitEvent, nextEntityId, playerInSlot, trapHoldNow, trapTimeOf } from './world.js'

// ── numerical care, not tuning ───────────────────────────────────────────

/** Walkers move at most this far between edge checks, so an edge two units ahead is always seen in time. */
const STRIDE_STEP = 1
/** A body that caught a block's corner slips sideways at most this far to come free of it. */
const SLIP_LIMIT = FOOT_INSET + 1
/** How far around a pest to look for open space when it ends up inside a block. */
const FREE_SEARCH = 2 * TILE
/** The moth's height changes no faster than its weave and drift together. */
const MOTH_MAX_RISE = (MOTH_WAVE_AMPLITUDE * 2 * Math.PI) / MOTH_WAVE_PERIOD + MOTH_DRIFT_SPEED
/** Column lookups stay inside a body's own edges. */
const EPSILON = 0.001

type StrideEnd = 'wall' | 'edge' | 'done'
type Wakening = 'start' | 'resume' | 'escape'

// ── who the pest is and how fast it goes ────────────────────────────────

const isGroundKind = (kind: EnemyKind): boolean => GROUND_ENEMIES.includes(kind)

/** A pest's body: the giant hornet's is bigger than every other kind's. */
function bodySizeOf(kind: EnemyKind): { w: number; h: number } {
  return kind === 'giant-hornet' ? { w: GIANT_HORNET_WIDTH, h: GIANT_HORNET_HEIGHT } : { w: ENEMY_WIDTH, h: ENEMY_HEIGHT }
}

/** Where an entering pest's body starts: its feet at the top edge of the
 *  screen-high band its home is in (the screen's top in a one-screen round). */
function enteringTop(enemy: EnemyState): number {
  const feet = enemy.home.y + enemy.body.h
  const band = Math.max(0, Math.floor((feet - EPSILON) / WORLD_HEIGHT))
  return band * WORLD_HEIGHT - enemy.body.h
}

function speedFactor(world: World, enemy: EnemyState): number {
  const lap = 1 + LAP_SPEED_STEP * Math.max(0, world.lap - 1)
  return (enemy.angry ? ANGRY_SPEED_FACTOR : 1) * lap * DIFFICULTY[world.difficulty].pestPace * STIR_PACE_OF[world.stir]
}

/** A pest's wait between attacks at this level (a hornet's shots, a beetle's
 *  rest, an ant's jump); never its aim, which is its warning. */
export function pestWait(world: World, seconds: number): number {
  return seconds * DIFFICULTY[world.difficulty].pestTempo
}

/** A pest's speed now: its kind's ENEMY_SPEED, times ANGRY_SPEED_FACTOR when
 *  angry, times 1 + LAP_SPEED_STEP for each lap after the first, times the
 *  level's pestPace, times the stir's STIR_PACE_OF while a bee holds the thistle. */
export function enemySpeed(world: World, enemy: EnemyState): number {
  return ENEMY_SPEED[enemy.kind] * speedFactor(world, enemy)
}

const easeOut = (t: number): number => {
  const rest = 1 - clamp(t, 0, 1)
  return 1 - rest * rest * rest
}

// ── the bees, as a pest sees them ────────────────────────────────────────

/** The nearest bee whose phase is 'playing', or null: with none, a pest just wanders. */
function nearestBee(world: World, body: Box): PlayerState | null {
  let best: PlayerState | null = null
  let bestDistance = Infinity
  const x = boxCenterX(body)
  const y = boxCenterY(body)
  for (const player of world.players) {
    if (player.phase !== 'playing') continue
    const d = distance(x, y, boxCenterX(player.body), boxCenterY(player.body))
    if (d < bestDistance) { bestDistance = d; best = player }
  }
  return best
}

const onLevel = (bee: PlayerState, body: Box): boolean =>
  Math.abs(boxBottom(bee.body) - boxBottom(body)) <= LEVEL_TOLERANCE

/** How many rows above the pest's feet the bee's feet are. */
const rowsHigher = (bee: PlayerState, body: Box): number => (boxBottom(body) - boxBottom(bee.body)) / TILE

/** The way to face to look at `target`; the current way when it is straight above or below. */
function facingToward(body: Box, target: Box, current: Facing): Facing {
  const dx = boxCenterX(target) - boxCenterX(body)
  if (Math.abs(dx) <= body.w / 2) return current
  return dx < 0 ? -1 : 1
}

/** Is a playing bee on the pest's level, in front of it, within `tiles` (times
 *  the level's pestSight), with no solid block in between (looking along the
 *  row at the pest's middle)? */
function seesBeeAhead(world: World, enemy: EnemyState, sight: number): boolean {
  const tiles = sight * DIFFICULTY[world.difficulty].pestSight
  const terrain = world.terrain
  const x = boxCenterX(enemy.body)
  const row = terrain.rowOf(boxCenterY(enemy.body))
  for (const bee of world.players) {
    if (bee.phase !== 'playing' || !onLevel(bee, enemy.body)) continue
    const dx = boxCenterX(bee.body) - x
    if (dx * enemy.facing <= 0 || Math.abs(dx) > tiles * TILE) continue
    const from = terrain.columnOf(Math.min(x, x + dx))
    const to = terrain.columnOf(Math.max(x, x + dx))
    let clear = true
    for (let col = from; col <= to && clear; col++) if (terrain.isSolid(col, row)) clear = false
    if (clear) return true
  }
  return false
}

/** True on the phase's first step, then each time another `period` of it has passed. */
function onBeat(enemy: EnemyState, dt: number, period: number): boolean {
  const now = enemy.phaseTime - dt
  const before = now - dt
  return before < 0 || Math.floor(now / period) > Math.floor(before / period)
}

// ── keeping bodies out of solid blocks ──────────────────────────────────

/** Inside the side walls' outer edges, and between just above the lid and
 *  the wrap line below the round's floor (a falling body may be in either). */
const inRound = (terrain: Terrain, body: Box): boolean =>
  body.x >= 0 && body.x + body.w <= WORLD_WIDTH && body.y >= -body.h && body.y <= terrain.height

/** Move a body that is in a solid block (or out of the round) to the nearest
 *  open spot, looking up first. Left where it is when nothing is open nearby. */
function freeFromSolid(terrain: Terrain, body: Box): void {
  if (inRound(terrain, body) && !terrain.overlapsSolid(body)) return
  const x = body.x
  const y = body.y
  for (let reach = 1; reach <= FREE_SEARCH; reach++) {
    const offsets = [
      [0, -reach], [-reach, 0], [reach, 0], [0, reach],
      [-reach, -reach], [reach, -reach], [-reach, reach], [reach, reach],
    ]
    for (const [dx, dy] of offsets) {
      body.x = x + dx
      body.y = y + dy
      if (inRound(terrain, body) && !terrain.overlapsSolid(body)) return
    }
  }
  body.x = x
  body.y = y
}

/** terrain.moveX, but a body that was clear of solid stays clear: a move that
 *  would end inside a solid block (caught on an inset corner) is undone and
 *  counts as meeting a wall. True when it met a wall. */
function moveAcross(terrain: Terrain, body: Box, dx: number): boolean {
  const x = body.x
  const clear = !terrain.overlapsSolid(body)
  const hit = terrain.moveX(body, dx)
  if (clear && terrain.overlapsSolid(body)) { body.x = x; return true }
  return hit
}

/** terrain.moveY, but a body that was clear of solid stays clear. Its edge
 *  can slip past a block's corner the inset checks missed: it slides
 *  sideways off the corner, or, failing that, the move is undone (rising, as
 *  a bump; falling, as resting on the corner). */
function moveUpDown(terrain: Terrain, body: Box, dy: number): VerticalMove {
  const x = body.x
  const y = body.y
  const clear = !terrain.overlapsSolid(body)
  const move = terrain.moveY(body, dy)
  if (!clear || !terrain.overlapsSolid(body)) return move
  const caughtX = body.x
  for (let shift = 1; shift <= SLIP_LIMIT; shift++) {
    for (const side of [-1, 1]) {
      body.x = caughtX + side * shift
      if (!terrain.overlapsSolid(body)) return move
    }
  }
  body.x = x
  body.y = y
  return dy < 0 ? { landed: false, bumped: true } : { landed: true, bumped: false }
}

/** Gravity for a ground pest: it lands on blocks, bumps its head on solid
 *  ones, passes up through ledges, and wraps through floor pits. An active
 *  pest that lands on a trampoline (walking onto one lands it too) bounces
 *  off; a stunned one lies on it. */
function applyGravity(world: World, enemy: EnemyState, dt: number): VerticalMove {
  const terrain = world.terrain
  enemy.vy = Math.min(MAX_FALL_SPEED, enemy.vy + GRAVITY * dt)
  const move = moveUpDown(terrain, enemy.body, enemy.vy * dt)
  if (move.landed) {
    enemy.vy = 0
    enemy.grounded = true
    if (enemy.phase === 'active' && terrain.standsOnTrampoline(enemy.body)) bounceOffTrampoline(world, enemy)
  } else {
    enemy.grounded = false
    if (move.bumped && enemy.vy < 0) enemy.vy = 0
  }
  if (terrain.wrap(enemy.body)) enemy.grounded = false
  return move
}

/** Up off a trampoline as high as a pest's own jump, still facing the way it
 *  walked: in the air like a pest that walked off an edge, so it drifts on
 *  (a hopper keeps hopping). Emits 'trampoline' for no bee. */
function bounceOffTrampoline(world: World, enemy: EnemyState): void {
  enemy.vy = -TRAMPOLINE_PEST_SPEED
  enemy.grounded = false
  if (enemy.kind !== 'hopper') {
    enemy.action = 'fall'
    enemy.actionTime = 0
  }
  emitEvent(world, { type: 'trampoline', player: -1, x: boxCenterX(enemy.body), y: boxBottom(enemy.body) })
}

/** Walk up to `length` the way the pest faces, a unit at a time. Stops at a
 *  solid wall ('wall') and, when `careful`, before the front foot would leave
 *  the block ('edge'). `left` is the distance not walked. */
function stride(terrain: Terrain, enemy: EnemyState, length: number, careful: boolean): { end: StrideEnd; left: number } {
  let left = length
  for (;;) {
    if (careful && terrain.edgeAhead(enemy.body, enemy.facing)) return { end: 'edge', left }
    if (left <= 0) return { end: 'done', left: 0 }
    const part = Math.min(STRIDE_STEP, left)
    left -= part
    if (moveAcross(terrain, enemy.body, enemy.facing * part)) return { end: 'wall', left }
  }
}

function turnAround(enemy: EnemyState): void {
  enemy.facing = enemy.facing === 1 ? -1 : 1
  // An ant's remembered walk-off belonged to the edge it no longer faces.
  if (enemy.kind === 'ant' && enemy.action === 'walk') enemy.actionTime = 0
}

/** A ground pest in the air drifts forward at its speed, turning at walls. */
function driftForward(world: World, enemy: EnemyState, speed: number, dt: number): void {
  if (moveAcross(world.terrain, enemy.body, enemy.facing * speed * dt)) turnAround(enemy)
  enemy.vx = enemy.facing * speed
}

/** Walk the way it faces, never off an edge: turn at a wall or an edge. */
function patrol(world: World, enemy: EnemyState, speed: number, dt: number): void {
  const result = stride(world.terrain, enemy, speed * dt, true)
  if (result.end !== 'done') turnAround(enemy)
  enemy.vx = enemy.facing * speed
}

/** After its move and its gravity: a ground pest that has landed walks; one
 *  in the air falls (an ant's jump stays a jump until it lands). */
function settleGroundAction(enemy: EnemyState): void {
  if (enemy.grounded) {
    if (enemy.action === 'fall' || enemy.action === 'jump') { enemy.action = 'walk'; enemy.actionTime = 0 }
  } else if (enemy.action !== 'jump' && enemy.action !== 'fall') {
    enemy.action = 'fall'
    enemy.actionTime = 0
  }
}

// ── the ways of each kind ────────────────────────────────────────────────

function updateAnt(world: World, enemy: EnemyState, dt: number): void {
  const terrain = world.terrain
  const speed = enemySpeed(world, enemy)
  enemy.cooldown = Math.max(0, enemy.cooldown - dt)
  settleGroundAction(enemy)
  const bee = nearestBee(world, enemy.body)
  if (enemy.grounded && bee) {
    if (onLevel(bee, enemy.body) && onBeat(enemy, dt, ANT_FACE_EVERY)
      && facingToward(enemy.body, bee.body, enemy.facing) !== enemy.facing) {
      turnAround(enemy)
    }
    if (bee.grounded && rowsHigher(bee, enemy.body) >= HIGHER_ROWS && enemy.cooldown <= 0
      && terrain.ledgeAbove(enemy.body, JUMP_ROWS) !== null) {
      enemy.vy = -ENEMY_JUMP_SPEED
      enemy.grounded = false
      enemy.action = 'jump'
      enemy.actionTime = 0
      enemy.cooldown = pestWait(world, ANT_JUMP_COOLDOWN)
    }
  }
  if (enemy.action === 'jump') {
    enemy.vx = 0
  } else if (enemy.grounded) {
    walkAnt(world, enemy, speed, dt)
  } else {
    driftForward(world, enemy, speed, dt)
  }
  applyGravity(world, enemy, dt)
  settleGroundAction(enemy)
}

/** An ant's walk. At an edge it decides once: walk off (remembered in
 *  actionTime until it is over) or turn. At a wall it turns. */
function walkAnt(world: World, enemy: EnemyState, speed: number, dt: number): void {
  const terrain = world.terrain
  const committed = enemy.actionTime > 0
  if (committed) enemy.actionTime = Math.max(0, enemy.actionTime - dt)
  let result = stride(terrain, enemy, speed * dt, !committed)
  if (result.end === 'edge') {
    if (world.random.chance(ANT_EDGE_DROP_CHANCE)) {
      enemy.actionTime = WALK_OFF_LENGTH / speed
      result = stride(terrain, enemy, result.left, false)
    } else {
      turnAround(enemy)
    }
  }
  if (result.end === 'wall') turnAround(enemy)
  enemy.vx = enemy.facing * speed
}

function updateBeetle(world: World, enemy: EnemyState, dt: number): void {
  const factor = speedFactor(world, enemy)
  const speed = ENEMY_SPEED.beetle * factor
  settleGroundAction(enemy)
  switch (enemy.action) {
    case 'aim':
      enemy.vx = 0
      enemy.actionTime -= dt
      if (enemy.actionTime <= 0) { enemy.action = 'charge'; enemy.actionTime = BEETLE_CHARGE_TIME }
      break
    case 'charge': {
      const charge = BEETLE_CHARGE_SPEED * factor
      const result = stride(world.terrain, enemy, charge * dt, true)
      enemy.vx = enemy.facing * charge
      enemy.actionTime -= dt
      if (result.end !== 'done' || enemy.actionTime <= 0) {
        enemy.action = 'rest'
        enemy.actionTime = pestWait(world, BEETLE_REST_TIME)
        enemy.vx = 0
      }
      break
    }
    case 'rest':
      enemy.vx = 0
      enemy.actionTime -= dt
      if (enemy.actionTime <= 0) { enemy.action = 'walk'; enemy.actionTime = 0 }
      break
    case 'fall':
      driftForward(world, enemy, speed, dt)
      break
    default:
      enemy.action = 'walk'
      if (seesBeeAhead(world, enemy, BEETLE_SIGHT_TILES)) {
        enemy.action = 'aim'
        enemy.actionTime = BEETLE_AIM_TIME
        enemy.vx = 0
      } else {
        patrol(world, enemy, speed, dt)
      }
  }
  applyGravity(world, enemy, dt)
  settleGroundAction(enemy)
}

function updateHornet(world: World, enemy: EnemyState, dt: number): void {
  const speed = enemySpeed(world, enemy)
  enemy.cooldown = Math.max(0, enemy.cooldown - dt)
  settleGroundAction(enemy)
  switch (enemy.action) {
    case 'aim':
      enemy.vx = 0
      enemy.actionTime -= dt
      if (enemy.actionTime <= 0) {
        fireStinger(world, boxCenterX(enemy.body), boxCenterY(enemy.body), enemy.facing)
        enemy.cooldown = pestWait(world, enemy.angry ? HORNET_ANGRY_COOLDOWN : HORNET_FIRE_COOLDOWN)
        enemy.action = 'walk'
        enemy.actionTime = 0
      }
      break
    case 'fall':
      driftForward(world, enemy, speed, dt)
      break
    default:
      enemy.action = 'walk'
      if (enemy.cooldown <= 0 && seesBeeAhead(world, enemy, HORNET_SIGHT_TILES)) {
        enemy.action = 'aim'
        enemy.actionTime = HORNET_AIM_TIME
        enemy.vx = 0
      } else {
        patrol(world, enemy, speed, dt)
      }
  }
  applyGravity(world, enemy, dt)
  settleGroundAction(enemy)
}

function hopperWait(world: World, enemy: EnemyState): number {
  return world.random.range(HOPPER_WAIT_MIN, HOPPER_WAIT_MAX) * (enemy.angry ? HOPPER_ANGRY_WAIT : 1)
}

function updateHopper(world: World, enemy: EnemyState, dt: number): void {
  const speed = enemySpeed(world, enemy)
  if (enemy.grounded) {
    enemy.action = 'wait'
    enemy.vx = 0
    const bee = nearestBee(world, enemy.body)
    if (bee) enemy.facing = facingToward(enemy.body, bee.body, enemy.facing)
    enemy.actionTime -= dt
    if (enemy.actionTime <= 0) {
      const big = bee !== null && rowsHigher(bee, enemy.body) >= HIGHER_ROWS
      enemy.vy = -(big ? HOPPER_BIG_HOP : HOPPER_SMALL_HOP)
      enemy.grounded = false
      enemy.actionTime = 0
    }
  }
  if (!enemy.grounded) {
    enemy.action = 'hop'
    driftForward(world, enemy, speed, dt)
  }
  const airborne = !enemy.grounded
  applyGravity(world, enemy, dt)
  if (enemy.grounded && airborne) {
    enemy.action = 'wait'
    enemy.actionTime = hopperWait(world, enemy)
    enemy.vx = 0
  } else if (!enemy.grounded) {
    enemy.action = 'hop'
  }
}

/** Does a flier's move take it into a block it was not already in? (A pest
 *  that starts inside a ledge flies out of it freely, and never into solid.) */
function bumpsBlock(terrain: Terrain, body: Box, solidBefore: boolean, blockBefore: boolean): boolean {
  return (!solidBefore && terrain.overlapsSolid(body)) || (!blockBefore && terrain.overlapsBlock(body))
}

function updateWasp(world: World, enemy: EnemyState, dt: number): void {
  const terrain = world.terrain
  const body = enemy.body
  // On the diagonal at its speed: each axis carries speed / √2.
  const pace = enemySpeed(world, enemy) * Math.SQRT1_2
  enemy.vx = (enemy.vx < 0 || (enemy.vx === 0 && enemy.facing < 0) ? -1 : 1) * pace
  enemy.vy = (enemy.vy > 0 ? 1 : -1) * pace

  const x = body.x
  let solid = terrain.overlapsSolid(body)
  let block = terrain.overlapsBlock(body)
  body.x += enemy.vx * dt
  const outSide = (enemy.vx < 0 && body.x < 0) || (enemy.vx > 0 && body.x + body.w > WORLD_WIDTH)
  if (outSide || bumpsBlock(terrain, body, solid, block)) { body.x = x; enemy.vx = -enemy.vx }

  const y = body.y
  solid = terrain.overlapsSolid(body)
  block = terrain.overlapsBlock(body)
  body.y += enemy.vy * dt
  // The lid above and the round's bottom below, so it never falls through a pit.
  const outEnd = (enemy.vy < 0 && body.y < 0) || (enemy.vy > 0 && body.y + body.h > terrain.height)
  if (outEnd || bumpsBlock(terrain, body, solid, block)) { body.y = y; enemy.vy = -enemy.vy }

  enemy.facing = enemy.vx < 0 ? -1 : 1
}

/** Move a flier's body toward height `target` by at most `limit`, a unit at a
 *  time, stopping before it would enter a solid block. Ledges never stop it. */
function riseOrSink(terrain: Terrain, body: Box, target: number, limit: number): void {
  const clear = !terrain.overlapsSolid(body)
  let left = Math.min(limit, Math.abs(target - body.y))
  while (left > 0) {
    const part = Math.min(STRIDE_STEP, left)
    left -= part
    const y = body.y
    body.y = approach(body.y, target, part)
    if (clear && terrain.overlapsSolid(body)) { body.y = y; return }
  }
}

function updateMoth(world: World, enemy: EnemyState, dt: number): void {
  const terrain = world.terrain
  const body = enemy.body
  const speed = enemySpeed(world, enemy)

  // Level flight: solid blocks and the walls turn it; ledges do not.
  const x = body.x
  const solid = terrain.overlapsSolid(body)
  body.x += enemy.facing * speed * dt
  if (body.x < 0 || body.x + body.w > WORLD_WIDTH || (!solid && terrain.overlapsSolid(body))) {
    body.x = x
    turnAround(enemy)
  }
  enemy.vx = enemy.facing * speed

  // The anchor drifts toward the nearest bee's height, keeping the whole
  // weave in the round and the body (at the anchor) out of solid blocks.
  const bee = nearestBee(world, body)
  if (bee) {
    const want = clamp(boxCenterY(bee.body) - body.h / 2, MOTH_WAVE_AMPLITUDE, terrain.height - body.h - MOTH_WAVE_AMPLITUDE)
    const next = approach(enemy.anchor.y, want, MOTH_DRIFT_SPEED * dt)
    const inSolid = (top: number): boolean => terrain.overlapsSolid({ x: body.x, y: top, w: body.w, h: body.h })
    if (!inSolid(next) || inSolid(enemy.anchor.y)) enemy.anchor.y = next
  }
  enemy.anchor.x = boxCenterX(body)

  // The weave: wave is its phase in radians.
  enemy.wave = (enemy.wave + (2 * Math.PI * dt) / MOTH_WAVE_PERIOD) % (2 * Math.PI)
  const target = clamp(enemy.anchor.y + Math.sin(enemy.wave) * MOTH_WAVE_AMPLITUDE, 0, terrain.height - body.h)
  const y = body.y
  riseOrSink(terrain, body, target, MOTH_MAX_RISE * dt)
  enemy.vy = (body.y - y) / dt
}

/** The giant hornet's heading (radians, y down): the way vx, vy point, or the
 *  way it faces while it is still. */
function headingOf(enemy: EnemyState): number {
  if (enemy.vx === 0 && enemy.vy === 0) return enemy.facing < 0 ? Math.PI : 0
  return Math.atan2(enemy.vy, enemy.vx)
}

/** The turn from heading `from` to heading `to` the short way round. */
function turnBetween(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI)
  if (turn > Math.PI) return turn - 2 * Math.PI
  if (turn <= -Math.PI) return turn + 2 * Math.PI
  return turn
}

/** The giant hornet hunts the nearest playing bee: it turns toward it no
 *  faster than GIANT_HORNET_TURN and flies on at its speed. Each way moves on
 *  its own, so a solid block it meets stops only that way and it slides along
 *  it; ledges never stop it; the walls, the lid and the round's bottom keep it
 *  in. With no bee to hunt it turns back off whatever stops it. */
function updateGiantHornet(world: World, enemy: EnemyState, dt: number): void {
  const terrain = world.terrain
  const body = enemy.body
  const speed = enemySpeed(world, enemy)
  let heading = headingOf(enemy)
  const bee = nearestBee(world, body)
  if (bee) {
    const dx = boxCenterX(bee.body) - boxCenterX(body)
    const dy = boxCenterY(bee.body) - boxCenterY(body)
    const limit = GIANT_HORNET_TURN * dt
    if (Math.hypot(dx, dy) > EPSILON) heading += clamp(turnBetween(heading, Math.atan2(dy, dx)), -limit, limit)
  }
  enemy.vx = Math.cos(heading) * speed
  enemy.vy = Math.sin(heading) * speed

  const x = body.x
  let solid = terrain.overlapsSolid(body)
  body.x += enemy.vx * dt
  const outSide = (enemy.vx < 0 && body.x < 0) || (enemy.vx > 0 && body.x + body.w > WORLD_WIDTH)
  if (outSide || (!solid && terrain.overlapsSolid(body))) {
    body.x = x
    if (!bee) enemy.vx = -enemy.vx
  }

  const y = body.y
  solid = terrain.overlapsSolid(body)
  body.y += enemy.vy * dt
  const outEnd = (enemy.vy < 0 && body.y < 0) || (enemy.vy > 0 && body.y + body.h > terrain.height)
  if (outEnd || (!solid && terrain.overlapsSolid(body))) {
    body.y = y
    if (!bee) enemy.vy = -enemy.vy
  }

  // Straight up or down it keeps the way it faced.
  if (Math.abs(enemy.vx) > EPSILON) enemy.facing = enemy.vx < 0 ? -1 : 1
}

/** The top of the screen-high band a body's top is in (0 in a one-screen round). */
function bandTopOf(body: Box): number {
  return Math.floor(Math.max(0, body.y) / WORLD_HEIGHT) * WORLD_HEIGHT
}

/** The underside of the nearest block (solid or ledge) above a body, over the
 *  columns it covers, in its own band, or the top of that band. A tall round's
 *  spider never hangs from a screen above its own. */
function silkAnchorY(terrain: Terrain, body: Box): number {
  const left = terrain.columnOf(body.x + EPSILON)
  const right = terrain.columnOf(body.x + body.w - EPSILON)
  const top = bandTopOf(body)
  for (let row = terrain.rowOf(body.y) - 1; row >= terrain.rowOf(top); row--) {
    for (let col = left; col <= right; col++) if (terrain.isBlock(col, row)) return (row + 1) * TILE
  }
  return top
}

function spiderSeesBee(world: World, body: Box): boolean {
  return world.players.some(bee => bee.phase === 'playing' && onLevel(bee, body)
    && Math.abs(boxCenterX(bee.body) - boxCenterX(body)) <= SPIDER_SIGHT_TILES * DIFFICULTY[world.difficulty].pestSight * TILE)
}

/** Crawling along the anchor: never into a solid block or past a wall, and,
 *  under a block, never past the end of the underside the silk holds. */
function canCrawl(terrain: Terrain, enemy: EnemyState): boolean {
  const body = enemy.body
  if (body.x < 0 || body.x + body.w > WORLD_WIDTH || terrain.overlapsSolid(body)) return false
  // Silk from the top of its band hangs from no block: it may crawl anywhere along it.
  if (enemy.anchor.y <= bandTopOf(body)) return true
  return terrain.isBlock(terrain.columnOf(boxCenterX(body)), terrain.rowOf(enemy.anchor.y - EPSILON))
}

/** Back at its anchor: crawl SPIDER_CRAWL_MIN_TILES to SPIDER_CRAWL_MAX_TILES, toward the nearest bee if there is one. */
function startCrawl(world: World, enemy: EnemyState): void {
  const bee = nearestBee(world, enemy.body)
  if (bee) enemy.facing = facingToward(enemy.body, bee.body, enemy.facing)
  const tiles = world.random.integer(SPIDER_CRAWL_MIN_TILES, SPIDER_CRAWL_MAX_TILES)
  enemy.action = 'crawl'
  enemy.actionTime = (tiles * TILE) / enemySpeed(world, enemy)
}

function updateSpider(world: World, enemy: EnemyState, dt: number): void {
  const terrain = world.terrain
  const body = enemy.body
  const factor = speedFactor(world, enemy)
  const y = body.y
  enemy.vx = 0
  switch (enemy.action) {
    case 'drop': {
      const limit = enemy.anchor.y + SPIDER_MAX_DROP_TILES * TILE
      let stop = body.y >= limit - EPSILON
      if (!stop) {
        const move = moveUpDown(terrain, body, Math.min(SPIDER_DROP_SPEED * factor * dt, limit - body.y))
        stop = move.landed || body.y >= limit - EPSILON
      }
      if (boxBottom(body) >= terrain.height) { body.y = terrain.height - body.h; stop = true }
      if (stop || spiderSeesBee(world, body)) { enemy.action = 'hang'; enemy.actionTime = SPIDER_PAUSE }
      break
    }
    case 'hang':
      enemy.actionTime -= dt
      if (enemy.actionTime <= 0) { enemy.action = 'climb'; enemy.actionTime = 0 }
      break
    case 'climb': {
      const clear = !terrain.overlapsSolid(body)
      body.y = Math.max(enemy.anchor.y, body.y - SPIDER_CLIMB_SPEED * factor * dt)
      // A solid block in the way shortens the silk to here.
      if (clear && terrain.overlapsSolid(body)) { body.y = y; enemy.anchor.y = y }
      if (body.y <= enemy.anchor.y) startCrawl(world, enemy)
      break
    }
    case 'crawl': {
      const speed = enemySpeed(world, enemy)
      const x = body.x
      body.x += enemy.facing * speed * dt
      if (canCrawl(terrain, enemy)) {
        enemy.vx = enemy.facing * speed
      } else {
        body.x = x
        turnAround(enemy)
      }
      enemy.actionTime -= dt
      if (enemy.actionTime <= 0) { enemy.action = 'drop'; enemy.actionTime = 0 }
      break
    }
    default:
      enemy.action = 'drop'
      enemy.actionTime = 0
  }
  enemy.vy = (body.y - y) / dt
  enemy.anchor.x = boxCenterX(body)
}

function updateActive(world: World, enemy: EnemyState, dt: number): void {
  switch (enemy.kind) {
    case 'ant': updateAnt(world, enemy, dt); break
    case 'beetle': updateBeetle(world, enemy, dt); break
    case 'hopper': updateHopper(world, enemy, dt); break
    case 'hornet': updateHornet(world, enemy, dt); break
    case 'wasp': updateWasp(world, enemy, dt); break
    case 'moth': updateMoth(world, enemy, dt); break
    case 'spider': updateSpider(world, enemy, dt); break
    case 'giant-hornet': updateGiantHornet(world, enemy, dt); break
  }
}

// ── phases ───────────────────────────────────────────────────────────────

/** What a kind is doing when nothing else is going on (and what an entering one shows). */
function restingAction(kind: EnemyKind): EnemyAction {
  switch (kind) {
    case 'hopper': return 'wait'
    case 'wasp':
    case 'moth':
    case 'giant-hornet': return 'fly'
    case 'spider': return 'drop'
    default: return 'walk'
  }
}

/** The pest takes up its ways: having entered ('start'), waking from a stun
 *  ('resume'), or breaking out of a bubble ('escape', with a little hop). */
function activate(world: World, enemy: EnemyState, how: Wakening): void {
  const terrain = world.terrain
  enemy.phase = 'active'
  enemy.phaseTime = 0
  enemy.actionTime = 0
  enemy.bubbleId = 0
  enemy.stun = 0
  enemy.stunChain = 0
  freeFromSolid(terrain, enemy.body)
  if (isGroundKind(enemy.kind)) {
    enemy.vx = 0
    if (how === 'escape') {
      enemy.vy = -ESCAPE_HOP_SPEED
      enemy.grounded = false
    } else {
      if (how === 'start') enemy.vy = 0
      enemy.grounded = enemy.vy >= 0 && terrain.standsOnBlock(enemy.body)
    }
    if (enemy.kind === 'hopper') {
      enemy.action = enemy.grounded ? 'wait' : 'hop'
      if (enemy.grounded) enemy.actionTime = hopperWait(world, enemy)
    } else {
      enemy.action = enemy.grounded ? 'walk' : 'fall'
    }
    return
  }
  enemy.grounded = false
  switch (enemy.kind) {
    case 'wasp': {
      // It keeps the diagonal it was on; a new or stunned wasp takes off up and forward.
      const pace = enemySpeed(world, enemy) * Math.SQRT1_2
      enemy.vx = (enemy.vx === 0 ? enemy.facing : Math.sign(enemy.vx)) * pace
      enemy.vy = (enemy.vy > 0 ? 1 : -1) * pace
      enemy.action = 'fly'
      break
    }
    case 'moth':
      // A moth that broke free weaves around the height it broke free at.
      if (how === 'escape') { enemy.anchor.y = enemy.body.y; enemy.wave = 0 }
      enemy.vy = 0
      enemy.action = 'fly'
      break
    case 'giant-hornet':
      // It sets off the way it faces and turns toward its bee from there.
      enemy.vx = enemy.facing * enemySpeed(world, enemy)
      enemy.vy = 0
      enemy.action = 'fly'
      break
    default:
      // The spider. One that broke free spins new silk from the block above it.
      enemy.vy = 0
      if (how === 'escape') enemy.anchor.y = silkAnchorY(terrain, enemy.body)
      enemy.anchor.x = boxCenterX(enemy.body)
      enemy.action = how === 'start' ? 'drop' : 'climb'
  }
}

function updateEntering(world: World, enemy: EnemyState): void {
  const t = enemy.phaseTime / ENTER_TIME
  const from = enteringTop(enemy)
  enemy.body.x = enemy.home.x
  enemy.body.y = t >= 1 ? enemy.home.y : from + (enemy.home.y - from) * easeOut(t)
  if (t >= 1 && world.playTime > 0) activate(world, enemy, 'start')
}

/** A trapped pest rides at its bubble's centre; with its bubble gone, it is free. */
function followBubble(world: World, enemy: EnemyState): void {
  const bubble = world.bubbles.find(candidate => candidate.id === enemy.bubbleId)
  if (!bubble || bubble.cargo.type !== 'enemy' || bubble.cargo.enemyId !== enemy.id) {
    releaseEnemy(world, enemy)
    return
  }
  enemy.body.x = bubble.x - enemy.body.w / 2
  enemy.body.y = bubble.y - enemy.body.h / 2
  enemy.vx = 0
  enemy.vy = 0
}

function updateStunned(world: World, enemy: EnemyState, dt: number): void {
  enemy.stun -= dt
  enemy.vx = 0
  if (isGroundKind(enemy.kind)) applyGravity(world, enemy, dt)
  if (enemy.stun <= 0) activate(world, enemy, 'resume')
}

/** Lift a body straight up, a row at a time, until no solid block overlaps it. */
function liftClear(terrain: Terrain, body: Box): void {
  for (let guard = 0; guard <= terrain.rows && terrain.overlapsSolid(body); guard++) {
    const feetRow = Math.floor((boxBottom(body) - EPSILON) / TILE)
    body.y = feetRow * TILE - body.h
  }
  freeFromSolid(terrain, body)
}

function landAsTreat(world: World, enemy: EnemyState): true {
  enemy.vx = 0
  enemy.vy = 0
  if (enemy.defeatCause === 'pop') dropDefeatTreat(world, enemy)
  else dropTrophy(world, enemy, enemy.defeatedBy)
  return true
}

/** A defeated pest's flight. True once it has landed and turned into its treat. */
function updateDefeated(world: World, enemy: EnemyState, dt: number): boolean {
  const terrain = world.terrain
  const body = enemy.body
  enemy.vy = Math.min(MAX_FALL_SPEED, enemy.vy + DEFEAT_GRAVITY * dt)
  body.x += enemy.vx * dt
  if (body.x < TILE) { body.x = TILE; enemy.vx = Math.abs(enemy.vx) }
  else if (body.x + body.w > WORLD_WIDTH - TILE) { body.x = WORLD_WIDTH - TILE - body.w; enemy.vx = -Math.abs(enemy.vx) }
  enemy.facing = enemy.vx < 0 ? -1 : 1

  const dy = enemy.vy * dt
  if (enemy.phaseTime >= DEFEAT_LAND_AFTER && dy > 0) {
    const probe: Box = { ...body }
    if (terrain.moveY(probe, dy).landed && !terrain.overlapsSolid(probe)) {
      body.y = probe.y
      return landAsTreat(world, enemy)
    }
  }
  body.y += dy
  if (body.y < 0 && enemy.vy < 0) { body.y = 0; enemy.vy = 0 }
  terrain.wrap(body)
  if (enemy.phaseTime >= DEFEAT_MAX_FLIGHT) {
    liftClear(terrain, body)
    return landAsTreat(world, enemy)
  }
  return false
}

// ── the contract ─────────────────────────────────────────────────────────

export interface EnemyOptions {
  /** Spawned by the boss rather than placed on the map. Default false. */
  readonly minion?: boolean
  /** Drop in from above the screen (phase 'entering'). Default true; false starts it 'active'. */
  readonly entering?: boolean
}

/** A pest whose feet rest at (centerX, bottom) once it has arrived. Pushed
 *  into world.enemies and returned. Its home is that resting place; a
 *  spider's anchor is the underside of the nearest block above its home (or
 *  the top of the screen), a moth's is its home height. A giant hornet's body
 *  is GIANT_HORNET_WIDTH by GIANT_HORNET_HEIGHT; every other kind's is
 *  ENEMY_WIDTH by ENEMY_HEIGHT. An entering pest starts with its feet at the
 *  top of its home's screen-high band. */
export function createEnemy(
  world: World, kind: EnemyKind, centerX: number, bottom: number, facing: Facing, options: EnemyOptions = {},
): EnemyState {
  const size = bodySizeOf(kind)
  const rest = boxStandingAt(centerX, bottom, size.w, size.h)
  const entering = options.entering ?? true
  const enemy: EnemyState = {
    id: nextEntityId(world),
    kind,
    body: { x: rest.x, y: rest.y, w: rest.w, h: rest.h },
    vx: 0,
    vy: 0,
    facing,
    grounded: false,
    phase: 'entering',
    phaseTime: 0,
    action: restingAction(kind),
    actionTime: 0,
    angry: false,
    cooldown: 0,
    home: { x: rest.x, y: rest.y },
    // Spider: where its silk hangs from. Moth: the height (body top) it weaves
    // around. Other kinds keep their home's top centre here, unused.
    anchor: { x: centerX, y: kind === 'spider' ? silkAnchorY(world.terrain, rest) : rest.y },
    wave: 0,
    bubbleId: 0,
    chain: 0,
    defeatedBy: -1,
    shielded: false,
    stun: 0,
    stunChain: 0,
    minion: options.minion ?? false,
    powered: false,
    defeatCause: 'other',
  }
  if (entering) enemy.body.y = enteringTop(enemy)
  world.enemies.push(enemy)
  if (!entering) activate(world, enemy, 'start')
  return enemy
}

/** Every pest the round's map places (world.round.enemies, in reading
 *  order), entering. A placement stands in its cell: centre x = (col + 1) *
 *  TILE, feet at (row + 1) * TILE. */
export function spawnRoundEnemies(world: World): EnemyState[] {
  return [...world.round.enemies]
    .sort((a, b) => a.order - b.order)
    .map(placement => createEnemy(world, placement.kind, (placement.col + 1) * TILE, (placement.row + 1) * TILE, placement.facing))
}

/** One fixed step of every pest. Entering pests settle into place over
 *  ENTER_TIME and turn active once play has begun (world.playTime > 0).
 *  Active pests follow their kind's ways. Trapped pests sit at their bubble's
 *  centre (one whose bubble is gone is released). Stunned pests count down
 *  (ground pests still fall). Defeated pests fly, then land as a treat
 *  (items.dropDefeatTreat), or after a defeat without a pop as a trophy
 *  (items.dropTrophy), and leave world.enemies. */
export function updateEnemies(world: World, dt: number): void {
  if (!(dt > 0)) return
  const landed = new Set<EnemyState>()
  for (const enemy of [...world.enemies]) {
    enemy.phaseTime += dt
    switch (enemy.phase) {
      case 'entering': updateEntering(world, enemy); break
      case 'active': updateActive(world, enemy, dt); break
      case 'trapped': followBubble(world, enemy); break
      case 'stunned': updateStunned(world, enemy, dt); break
      case 'defeated': if (updateDefeated(world, enemy, dt)) landed.add(enemy); break
    }
  }
  if (landed.size) world.enemies = world.enemies.filter(enemy => !landed.has(enemy))
}

/** A shot bubble caught a pest: the pest rides the bubble, the bubble stops
 *  its shot and floats with the pest as its cargo. Emits 'trap'. A pest that
 *  cannot be caught, or a bubble that already carries something or is
 *  bursting, is left alone. */
export function trapEnemy(world: World, enemy: EnemyState, bubble: BubbleState): void {
  if (!enemyIsTrappable(enemy) || bubble.cargo.type !== 'empty' || bubble.phase === 'popping') return
  const timedShot = bubble.phase === 'shot' && hasOpening(enemy)
  bubble.cargo = { type: 'enemy', enemyId: enemy.id }
  bubble.phase = 'float'
  bubble.phaseTime = 0
  bubble.vx = 0
  bubble.vy = 0
  bubble.trapped = 0
  bubble.trapHold = trapHoldNow(world)
  bubble.escapeAt = trapTimeOf(world, enemy.kind, bubble.trapHold)
  enemy.timedCatch = timedShot
  enemy.phase = 'trapped'
  enemy.phaseTime = 0
  enemy.bubbleId = bubble.id
  enemy.stun = 0
  enemy.stunChain = 0
  enemy.vx = 0
  enemy.vy = 0
  enemy.grounded = false
  enemy.actionTime = 0
  enemy.body.x = bubble.x - enemy.body.w / 2
  enemy.body.y = bubble.y - enemy.body.h / 2
  emitEvent(world, { type: 'trap', kind: enemy.kind, player: bubble.owner, x: bubble.x, y: bubble.y })
}

/** A trapped pest broke free (the caller removes its bubble): it pops out
 *  angry with a little hop. Emits 'escape'. Only a trapped pest breaks free. */
export function releaseEnemy(world: World, enemy: EnemyState): void {
  if (enemy.phase !== 'trapped') return
  enemy.timedCatch = false
  enemy.angry = true
  activate(world, enemy, 'escape')
  emitEvent(world, { type: 'escape', kind: enemy.kind, x: boxCenterX(enemy.body), y: boxCenterY(enemy.body) })
}

/** Defeat a pest as one more link of pop chain `chainId`, for the bee `by`
 *  (-1: no bee). Counts the chain (world.countChainDefeat), scores
 *  defeatScore(place) to the bee, throws the pest up and away from `fromX`
 *  (its own centre's side; random when absent), emits 'defeat'. `cause`:
 *  'pop' when it was popped out of its bubble, so it lands as its treat;
 *  any other defeat lands as a trophy (§1.173). Returns its
 *  place in the chain. A pest already defeated is left alone (returns its place).
 *  A bee with its wax shield up at that moment beats it in a shielded defeat
 *  (enemy.shielded, and the event says so), however it beat it; a defeat
 *  for no bee never is. A `powered` defeat (a bee's, without a bubble pop)
 *  scores the level's poweredScore times over and lands a dearer treat. */
export function defeatEnemy(
  world: World, enemy: EnemyState, chainId: number, by: PlayerSlot | -1, fromX?: number, powered = false,
  cause: DefeatCause = 'other',
): number {
  if (enemy.phase === 'defeated') return enemy.chain
  const place = countChainDefeat(world, chainId)
  const x = boxCenterX(enemy.body)
  const y = boxCenterY(enemy.body)
  const base = by === -1 ? 0 : defeatScore(place)
  const boosted = powered && by !== -1
  const factor = boosted ? DIFFICULTY[world.difficulty].poweredScore : 1
  const bonus = by !== -1 && cause === 'pop' && enemy.phase === 'trapped' && enemy.timedCatch
    ? OPENING_POINTS * Math.min(place, OPENING_CAP) : 0
  const score = base * factor + bonus
  const shielded = by !== -1 && (playerInSlot(world, by)?.shield ?? 0) > 0
  const side: Facing = fromX === undefined || !Number.isFinite(fromX) || fromX === x
    ? world.random.facing()
    : x > fromX ? 1 : -1
  enemy.phase = 'defeated'
  enemy.phaseTime = 0
  enemy.chain = place
  enemy.defeatedBy = by
  enemy.shielded = shielded
  enemy.powered = boosted
  enemy.defeatCause = cause
  enemy.bubbleId = 0
  enemy.stun = 0
  enemy.stunChain = 0
  enemy.grounded = false
  enemy.action = 'fall'
  enemy.actionTime = 0
  enemy.facing = side
  enemy.vx = side * world.random.range(DEFEAT_SPREAD_MIN, DEFEAT_SPREAD_MAX)
  enemy.vy = -DEFEAT_LAUNCH_SPEED
  emitEvent(world, { type: 'defeat', kind: enemy.kind, chain: place, score, factor, player: by, shielded, x, y })
  if (by !== -1) addScore(world, by, score)
  return place
}

/** Pollen: every entering or active pest is stunned for STUN_TIME; a bee's
 *  touch defeats a stunned pest in chain `chainId`. Emits 'stun' once. (A
 *  pest still stunned from earlier pollen is stunned again, in the new chain.) */
export function stunEnemies(world: World, chainId: number): void {
  for (const enemy of world.enemies) {
    if (enemy.phase !== 'entering' && enemy.phase !== 'active' && enemy.phase !== 'stunned') continue
    enemy.phase = 'stunned'
    enemy.phaseTime = 0
    enemy.stun = STUN_TIME
    enemy.stunChain = chainId
    enemy.vx = 0
    if (!isGroundKind(enemy.kind)) enemy.vy = 0
  }
  emitEvent(world, { type: 'stun' })
}

/** The round hurried: every pest not yet defeated turns angry. */
export function enrageEnemies(world: World): void {
  for (const enemy of world.enemies) if (enemy.phase !== 'defeated') enemy.angry = true
}

/** Can this pest hurt a bee that touches it? Only an active one. */
export function enemyCanHurt(enemy: EnemyState): boolean {
  return enemy.phase === 'active'
}

/** Can a shot bubble catch this pest? Active and stunned pests only. */
export function enemyIsTrappable(enemy: EnemyState): boolean {
  return enemy.phase === 'active' || enemy.phase === 'stunned'
}
