// games/bubble/engine/boss-ground.ts
//
// THE GROUND BOSSES: the stag beetle (meadow), the caterpillar (orchard), the
// bullfrog (pond) and the praying mantis (greenhouse). Each step function
// runs only while its boss is 'active'. Each first falls (fallBoss), then
// plays its move, at its speeds times bossRage, so a hurt boss is quicker.
//
// The level reaches these bosses only through bossWait: every wait between
// attacks (a cooldown, a rest after an attack, the frog's sit between hops)
// is scaled by it. A warning never is: the stag's aim, the frog's swelling
// throat and the mantis's raised claws last as long at every level. The
// stag's daze after hitting a wall is the bees' moment, not a wait it chose,
// so it is not scaled either. None of the four fires a volley, so none
// counts bossShots.

import {
  BODY_EPSILON, CATERPILLAR_CLIMB_COOLDOWN, CATERPILLAR_CLIMB_SPEED, CATERPILLAR_SEGMENT, CATERPILLAR_SPACING,
  CATERPILLAR_SPEED, CATERPILLAR_TURN_EVERY, FROG_BIG_HOP, FROG_HOP_DRIFT, FROG_SMALL_HOP, FROG_TONGUE_AIM,
  FROG_TONGUE_COOLDOWN, FROG_TONGUE_HEIGHT, FROG_TONGUE_REACH, FROG_TONGUE_TIME, FROG_WAIT_TIME, HIGHER_ROWS,
  LEVEL_TOLERANCE, MANTIS_LEAP_COOLDOWN, MANTIS_LEAP_DRIFT, MANTIS_LEAP_RANGE, MANTIS_LEAP_SPEED, MANTIS_REST_TIME,
  MANTIS_SLASH_AIM, MANTIS_SLASH_REACH, MANTIS_SLASH_TIME, MANTIS_WALK_SPEED, STAG_AIM_TIME, STAG_CHARGE_SPEED,
  STAG_CHARGE_TIME, STAG_DAZE_TIME, STAG_HOP_COOLDOWN, STAG_HOP_ROWS, STAG_HOP_SPEED, STAG_REST_TIME, STAG_SIGHT_TILES,
  STAG_WALK_SPEED, TILE,
} from './constants.js'
import { JUMP_ROWS } from '../rounds/round-format.js'
import {
  announceAttack, bossRage, bossWait, clearLineTo, facingToward, fallBoss, nearestBee, onLevelWith, walkBoss,
} from './boss-kit.js'
import { boxCenterX, boxCenterY, boxesOverlap } from './geometry.js'
import { spawnTreat } from './items.js'
import type { BossState, Box, PlayerState, World } from './types.js'
import { emitEvent } from './world.js'

// ── shared moves ─────────────────────────────────────────────────────────

/** Turn to face the bee (a bee straight above or below leaves it as it is). */
function faceBee(boss: BossState, bee: PlayerState): void {
  const dx = boxCenterX(bee.body) - boxCenterX(boss.body)
  if (dx !== 0) boss.facing = dx < 0 ? -1 : 1
}

/** Is the bee at least HIGHER_ROWS rows above the boss's feet? */
function beeIsHigher(boss: BossState, bee: PlayerState): boolean {
  return boss.body.y + boss.body.h - (bee.body.y + bee.body.h) >= HIGHER_ROWS * TILE
}

/** Are the bee's feet below the boss's, past LEVEL_TOLERANCE? */
function beeIsLower(boss: BossState, bee: PlayerState): boolean {
  return bee.body.y + bee.body.h - (boss.body.y + boss.body.h) > LEVEL_TOLERANCE
}

const turn = (boss: BossState): void => { boss.facing = boss.facing > 0 ? -1 : 1 }

/** Leave the current move for `move`, `seconds` long. */
function begin(boss: BossState, move: BossState['move'], seconds: number): void {
  boss.move = move
  boss.moveTime = seconds
}

/** Up off the ground at `speed`: it has left its block. */
function rise(boss: BossState, speed: number): void {
  boss.vy = -speed
  boss.grounded = false
}

// ── the stag beetle ──────────────────────────────────────────────────────

/** Is the bee one the stag can see to charge: on its level, in front, within
 *  STAG_SIGHT_TILES, and nothing solid between them? */
function stagSees(world: World, boss: BossState, bee: PlayerState): boolean {
  return onLevelWith(boss, bee) && facingToward(boss, bee)
    && Math.abs(boxCenterX(bee.body) - boxCenterX(boss.body)) <= STAG_SIGHT_TILES * TILE
    && clearLineTo(world, boss, bee)
}

/** The stag beetle: walks at the bees, charges along its row, hops to a ledge. */
export function stepStagBeetle(world: World, boss: BossState, dt: number): void {
  const landed = fallBoss(world, boss, dt)
  boss.cooldown = Math.max(0, boss.cooldown - dt)
  const rage = bossRage(boss)
  const bee = nearestBee(world, boxCenterX(boss.body), boxCenterY(boss.body))
  switch (boss.move) {
    case 'aim':
      boss.vx = 0
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        begin(boss, 'charge', STAG_CHARGE_TIME)
        announceAttack(world, boss, 'charge')
      }
      break
    case 'charge': {
      const speed = STAG_CHARGE_SPEED * rage
      boss.moveTime -= dt
      if (boss.grounded && world.terrain.edgeAhead(boss.body, boss.facing)) {
        boss.vx = 0
        begin(boss, 'rest', bossWait(world, STAG_REST_TIME))
        break
      }
      boss.vx = boss.facing * speed
      if (walkBoss(world, boss, boss.vx, dt)) {
        // Into a wall: dazed, the bees' moment.
        boss.vx = 0
        begin(boss, 'rest', STAG_DAZE_TIME)
      } else if (boss.moveTime <= 0) {
        boss.vx = 0
        begin(boss, 'rest', bossWait(world, STAG_REST_TIME))
      }
      break
    }
    case 'rest':
      boss.vx = 0
      boss.moveTime -= dt
      if (boss.moveTime <= 0) begin(boss, 'walk', 0)
      break
    case 'hop':
      boss.vx = boss.facing * STAG_WALK_SPEED * rage
      walkBoss(world, boss, boss.vx, dt)
      if (landed) begin(boss, 'walk', 0)
      break
    default: {
      boss.move = 'walk'
      if (bee) faceBee(boss, bee)
      if (bee && boss.grounded && stagSees(world, boss, bee)) {
        boss.vx = 0
        begin(boss, 'aim', STAG_AIM_TIME)
        break
      }
      if (bee && boss.grounded && boss.cooldown <= 0 && beeIsHigher(boss, bee)
        && world.terrain.ledgeAbove(boss.body, STAG_HOP_ROWS) !== null) {
        begin(boss, 'hop', 0)
        rise(boss, STAG_HOP_SPEED)
        boss.cooldown = bossWait(world, STAG_HOP_COOLDOWN)
        announceAttack(world, boss, 'hop')
        break
      }
      // It walks off edges freely, following a lower bee down.
      boss.vx = boss.facing * STAG_WALK_SPEED * rage
      if (walkBoss(world, boss, boss.vx, dt)) turn(boss)
    }
  }
}

// ── the caterpillar ──────────────────────────────────────────────────────

/** Its body follows the head: a new trail point each CATERPILLAR_SPACING the
 *  head moves from the newest one, as many points as parts (hp − 1), and a
 *  CATERPILLAR_SEGMENT box centred on each. */
function followHead(boss: BossState): void {
  const x = boxCenterX(boss.body)
  const y = boxCenterY(boss.body)
  const keep = Math.max(0, boss.hp - 1)
  if (keep === 0) { boss.trail.length = 0; boss.parts.length = 0; return }
  if (boss.trail.length === 0) boss.trail.push({ x, y })
  for (;;) {
    const newest = boss.trail[0]
    const away = Math.hypot(x - newest.x, y - newest.y)
    if (away < CATERPILLAR_SPACING) break
    const share = CATERPILLAR_SPACING / away
    boss.trail.unshift({ x: newest.x + (x - newest.x) * share, y: newest.y + (y - newest.y) * share })
  }
  if (boss.trail.length > keep) boss.trail.length = keep
  boss.parts.length = boss.trail.length
  for (let i = 0; i < boss.trail.length; i++) {
    const point = boss.trail[i]
    boss.parts[i] = segmentAt(point.x, point.y)
  }
}

/** The caterpillar: crawls toward a bee on its level, climbs to a ledge, its
 *  segments following the head's trail. */
export function stepCaterpillar(world: World, boss: BossState, dt: number): void {
  const landed = fallBoss(world, boss, dt)
  boss.cooldown = Math.max(0, boss.cooldown - dt)
  const rage = bossRage(boss)
  const bee = nearestBee(world, boxCenterX(boss.body), boxCenterY(boss.body))
  switch (boss.move) {
    case 'climb':
      boss.vx = 0
      if (landed) begin(boss, 'crawl', 0)
      break
    default: {
      boss.move = 'crawl'
      boss.moveTime = Math.max(0, boss.moveTime - dt)
      // On a bee's level it turns toward it, deciding again at most every CATERPILLAR_TURN_EVERY.
      if (bee && onLevelWith(boss, bee) && boss.moveTime <= 0) {
        faceBee(boss, bee)
        boss.moveTime = CATERPILLAR_TURN_EVERY
      }
      if (bee && boss.grounded && boss.cooldown <= 0 && beeIsHigher(boss, bee)
        && world.terrain.ledgeAbove(boss.body, JUMP_ROWS) !== null) {
        boss.vx = 0
        begin(boss, 'climb', 0)
        rise(boss, CATERPILLAR_CLIMB_SPEED)
        boss.cooldown = bossWait(world, CATERPILLAR_CLIMB_COOLDOWN)
        announceAttack(world, boss, 'climb')
        break
      }
      // At an edge it drops off toward a lower bee, and turns back otherwise.
      if (boss.grounded && world.terrain.edgeAhead(boss.body, boss.facing) && !(bee && beeIsLower(boss, bee))) turn(boss)
      boss.vx = boss.facing * CATERPILLAR_SPEED * rage
      if (walkBoss(world, boss, boss.vx, dt)) turn(boss)
    }
  }
  followHead(boss)
}

// ── the bullfrog ─────────────────────────────────────────────────────────

/** The x of the frog's mouth: the front edge of its body. */
function mouthX(boss: BossState): number {
  return boss.facing > 0 ? boss.body.x + boss.body.w : boss.body.x
}

/** The tongue's box at `length` out of the mouth, cut at the first solid
 *  column in the rows it crosses; null when nothing is out. */
function tongueBox(world: World, boss: BossState, length: number): Box | null {
  const terrain = world.terrain
  const y = boss.body.y + boss.body.h * 0.5 - FROG_TONGUE_HEIGHT / 2
  const top = terrain.rowOf(y)
  const bottom = terrain.rowOf(y + FROG_TONGUE_HEIGHT - BODY_EPSILON)
  const from = mouthX(boss)
  let reach = length
  const first = terrain.columnOf(boss.facing > 0 ? from : from - BODY_EPSILON)
  const last = terrain.columnOf(boss.facing > 0 ? from + length : from - length)
  for (let col = first; boss.facing > 0 ? col <= last : col >= last; col += boss.facing) {
    let solid = false
    for (let row = top; row <= bottom; row++) if (terrain.isSolid(col, row)) solid = true
    if (!solid) continue
    reach = Math.min(reach, boss.facing > 0 ? col * TILE - from : from - (col + 1) * TILE)
    break
  }
  if (!(reach > 0)) return null
  return { x: boss.facing > 0 ? from : from - reach, y, w: reach, h: FROG_TONGUE_HEIGHT }
}

/** Can the frog lash this bee: on its level, in front, within FROG_TONGUE_REACH
 *  of its mouth, and nothing solid between them? */
function frogReaches(world: World, boss: BossState, bee: PlayerState): boolean {
  return onLevelWith(boss, bee) && facingToward(boss, bee)
    && Math.abs(boxCenterX(bee.body) - mouthX(boss)) <= FROG_TONGUE_REACH
    && clearLineTo(world, boss, bee)
}

/** The bullfrog: waits, hops, and lashes its tongue along its row. */
export function stepBullfrog(world: World, boss: BossState, dt: number): void {
  const landed = fallBoss(world, boss, dt)
  boss.cooldown = Math.max(0, boss.cooldown - dt)
  const rage = bossRage(boss)
  const bee = nearestBee(world, boxCenterX(boss.body), boxCenterY(boss.body))
  switch (boss.move) {
    case 'hop':
      if (walkBoss(world, boss, boss.vx, dt)) { boss.vx = -boss.vx; turn(boss) }
      if (landed) {
        boss.vx = 0
        begin(boss, 'wait', bossWait(world, FROG_WAIT_TIME))
      }
      break
    case 'aim':
      boss.vx = 0
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        begin(boss, 'tongue', FROG_TONGUE_TIME)
        announceAttack(world, boss, 'tongue')
      }
      break
    case 'tongue': {
      boss.vx = 0
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        boss.strike = null
        boss.cooldown = bossWait(world, FROG_TONGUE_COOLDOWN)
        begin(boss, 'wait', bossWait(world, FROG_WAIT_TIME))
        break
      }
      const t = 1 - boss.moveTime / FROG_TONGUE_TIME
      boss.strike = tongueBox(world, boss, FROG_TONGUE_REACH * Math.sin(Math.PI * t))
      break
    }
    default: {
      boss.move = 'wait'
      boss.vx = 0
      if (!boss.grounded) break
      if (bee) faceBee(boss, bee)
      if (bee && boss.cooldown <= 0 && frogReaches(world, boss, bee)) {
        begin(boss, 'aim', FROG_TONGUE_AIM)
        break
      }
      // A hurt frog sits for less time.
      boss.moveTime -= dt * rage
      if (boss.moveTime > 0) break
      begin(boss, 'hop', 0)
      rise(boss, bee && beeIsHigher(boss, bee) ? FROG_BIG_HOP : FROG_SMALL_HOP)
      boss.vx = boss.facing * FROG_HOP_DRIFT * rage
      announceAttack(world, boss, 'hop')
    }
  }
}

/** How long a bullfrog sits before its first hop, at the level. */
export function bullfrogFirstWait(world: World): number {
  return bossWait(world, FROG_WAIT_TIME)
}

// ── the praying mantis ───────────────────────────────────────────────────

/** Where its slash cuts: MANTIS_SLASH_REACH in front of it, from a tile above
 *  its head down to its feet. */
export function slashZone(boss: BossState): Box {
  const body = boss.body
  const top = body.y - TILE
  return {
    x: boss.facing > 0 ? body.x + body.w : body.x - MANTIS_SLASH_REACH,
    y: top,
    w: MANTIS_SLASH_REACH,
    h: body.y + body.h - top,
  }
}

/** The praying mantis: walks, leaps at a bee, and slashes in front of it. */
export function stepMantis(world: World, boss: BossState, dt: number): void {
  const landed = fallBoss(world, boss, dt)
  boss.cooldown = Math.max(0, boss.cooldown - dt)
  const rage = bossRage(boss)
  const bee = nearestBee(world, boxCenterX(boss.body), boxCenterY(boss.body))
  switch (boss.move) {
    case 'leap':
      if (walkBoss(world, boss, boss.vx, dt)) boss.vx = 0
      if (landed) { boss.vx = 0; begin(boss, 'walk', 0) }
      break
    case 'aim':
      boss.vx = 0
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        begin(boss, 'slash', MANTIS_SLASH_TIME)
        boss.strike = slashZone(boss)
        announceAttack(world, boss, 'slash')
      }
      break
    case 'slash':
      boss.vx = 0
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        boss.strike = null
        begin(boss, 'rest', bossWait(world, MANTIS_REST_TIME))
      } else {
        boss.strike = slashZone(boss)
      }
      break
    case 'rest':
      boss.vx = 0
      boss.moveTime -= dt
      if (boss.moveTime <= 0) begin(boss, 'walk', 0)
      break
    default: {
      boss.move = 'walk'
      if (bee) faceBee(boss, bee)
      const zone = slashZone(boss)
      if (world.players.some(player => player.phase === 'playing' && boxesOverlap(player.body, zone))) {
        boss.vx = 0
        begin(boss, 'aim', MANTIS_SLASH_AIM)
        break
      }
      const dx = bee ? Math.abs(boxCenterX(bee.body) - boxCenterX(boss.body)) : 0
      if (bee && boss.grounded && boss.cooldown <= 0 && dx > MANTIS_SLASH_REACH && dx <= MANTIS_LEAP_RANGE) {
        begin(boss, 'leap', 0)
        rise(boss, MANTIS_LEAP_SPEED)
        boss.vx = boss.facing * MANTIS_LEAP_DRIFT
        boss.cooldown = bossWait(world, MANTIS_LEAP_COOLDOWN)
        announceAttack(world, boss, 'leap')
        break
      }
      // It never walks off an edge: with a bee to face it waits there for a
      // leap, and with none it turns.
      if (boss.grounded && world.terrain.edgeAhead(boss.body, boss.facing)) {
        boss.vx = 0
        if (!bee) turn(boss)
        break
      }
      boss.vx = boss.facing * MANTIS_WALK_SPEED * rage
      if (walkBoss(world, boss, boss.vx, dt)) { boss.vx = 0; if (!bee) turn(boss) }
    }
  }
}

// ── the caterpillar's body ───────────────────────────────────────────────

/** A caterpillar's body as it is made: hp − 1 trail points laid straight
 *  behind the head (away from its facing), CATERPILLAR_SPACING apart at the
 *  head's height, nearest first, and a CATERPILLAR_SEGMENT box centred on each. */
export function layCaterpillar(boss: BossState): void {
  const x = boxCenterX(boss.body)
  const y = boxCenterY(boss.body)
  boss.trail.length = 0
  boss.parts.length = 0
  for (let i = 1; i < boss.hp; i++) {
    const point = { x: x - boss.facing * CATERPILLAR_SPACING * i, y }
    boss.trail.push(point)
    boss.parts.push(segmentAt(point.x, point.y))
  }
}

/** A hit caterpillar sheds its last segment: that part and its trail point
 *  go, 'boss-shed' is said there, and a berry falls where it was. */
export function shedSegment(world: World, boss: BossState): void {
  const part = boss.parts.pop()
  boss.trail.pop()
  if (!part) return
  const x = boxCenterX(part)
  emitEvent(world, { type: 'boss-shed', x, y: boxCenterY(part) })
  spawnTreat(world, 'berry', x, part.y + part.h)
}

/** A segment's box centred on (x, y). */
function segmentAt(x: number, y: number): { x: number; y: number; w: number; h: number } {
  return { x: x - CATERPILLAR_SEGMENT / 2, y: y - CATERPILLAR_SEGMENT / 2, w: CATERPILLAR_SEGMENT, h: CATERPILLAR_SEGMENT }
}
