// games/bubble/engine/boss-air.ts
//
// THE BOSSES OF THE AIR AND THE SILK: the orb spider (night garden), the
// storm cloud (storm) and the giant Japanese hornet (royal chamber, the final
// boss). Each step function runs only while its boss is 'active', and none
// feels gravity. `move` is what it is doing and `moveTime` the seconds left
// in a timed move (0 on the first step means: start the move now).
//
// Every wait before an attack or a minion call goes through bossWait, so the
// level sets how often they come; a warning (the spider's drop, the cloud's
// aim, the hornet's aim, call, rally and volley) is never scaled.
//
// THE ORB SPIDER crawls the lid toward the nearest bee, drops on its silk to
// that bee's level (or onto a block, or to the floor), spits a fan of webs at
// it (bossShots: a wider fan at Extreme), hangs, climbs back and rests.
//
// THE STORM CLOUD drifts along the top, bobbing, turning at the walls. In
// turn it puffs a gust toward the bees (the gust also carries the floating
// bubbles into its path), rains on them from under itself, and aims a bolt:
// a pale column first, then a strike from its bottom to the first solid
// block below.
//
// THE GIANT JAPANESE HORNET flies the diagonal above a floor bee's highest
// jump, growing fiercer in three stages as it is hurt (a rally marks each).
// It aims and dives straight down at a bee, climbs back, calls giant-hornet
// guards from stage 2, and in stage 3 curls for a volley of stingers that
// leave as the curl ends.

import {
  GIANT_HORNET_HEIGHT, GIANT_HORNET_WIDTH, GUST_PUSH, JAPANESE_HORNET_CALL_EVERY, JAPANESE_HORNET_CALL_TIME,
  JAPANESE_HORNET_CLIMB_SPEED, JAPANESE_HORNET_DIVE_AIM, JAPANESE_HORNET_DIVE_EVERY, JAPANESE_HORNET_DIVE_SPEED,
  JAPANESE_HORNET_FAN, JAPANESE_HORNET_GUARDS_MAX, JAPANESE_HORNET_LOWEST, JAPANESE_HORNET_RALLY_TIME,
  JAPANESE_HORNET_SPEED, JAPANESE_HORNET_STAGES, JAPANESE_HORNET_STINGERS, JAPANESE_HORNET_STINGER_SPEED,
  JAPANESE_HORNET_VOLLEY_EVERY, JAPANESE_HORNET_VOLLEY_TIME, LEVEL_TOLERANCE, ORB_CLIMB_SPEED, ORB_CRAWL_SPEED,
  ORB_CRAWL_TIME, ORB_DROP_SPEED, ORB_HANG_TIME, ORB_REST_TIME, ORB_WEB_FAN, ORB_WEB_SPEED, ORB_WEBS, PLAYER_HEIGHT,
  RAIN_EVERY, STORM_CLOUD_BOB, STORM_CLOUD_BOB_PERIOD, STORM_CLOUD_BOLT_AIM, STORM_CLOUD_BOLT_EVERY,
  STORM_CLOUD_BOLT_TIME, STORM_CLOUD_BOLT_WIDTH, STORM_CLOUD_BUBBLE_DRIFT, STORM_CLOUD_CRUISE_Y,
  STORM_CLOUD_PUFF_EVERY, STORM_CLOUD_PUFF_TIME, STORM_CLOUD_RAIN_EVERY, STORM_CLOUD_RAIN_TIME, STORM_CLOUD_SPEED,
  TILE, WORLD_WIDTH,
} from './constants.js'
import type { Facing } from '../rounds/round-format.js'
import { announceAttack, bossRage, bossShots, bossWait, minionSpotNear, nearestBee } from './boss-kit.js'
import { shoveBubble } from './bubbles.js'
import { createEnemy } from './enemies.js'
import { approach, boxCenterX, boxCenterY, clamp } from './geometry.js'
import { fireEnemyStinger, fireWeb } from './projectiles.js'
import type { BossMove, BossState, PlayerState, World } from './types.js'
import { dropRain, startGust } from './weather.js'

/** Start a move: its name and the seconds it lasts (0 for one that ends on its own). */
function begin(boss: BossState, move: BossMove, seconds = 0): void {
  boss.move = move
  boss.moveTime = seconds
}

/** The x a boss's left edge may take: inside the side walls. */
function insideWalls(boss: BossState, x: number): number {
  return clamp(x, TILE, WORLD_WIDTH - TILE - boss.body.w)
}

/** The top of the room's floor row: the lowest a boss's bottom ever goes. */
function floorTop(world: World): number {
  return (world.terrain.rows - 1) * TILE
}

/** Shots fanned `fan` apart around the line from (x, y) to the bee's centre
 *  (straight down with no bee), at `speed`, each through `fire`. */
function fanAt(
  bee: PlayerState | null, x: number, y: number, count: number, fan: number, speed: number,
  fire: (vx: number, vy: number) => void,
): void {
  const aim = bee ? Math.atan2(boxCenterY(bee.body) - y, boxCenterX(bee.body) - x) : Math.PI / 2
  for (let i = 0; i < count; i++) {
    const angle = aim + (i - (count - 1) / 2) * fan
    fire(Math.cos(angle) * speed, Math.sin(angle) * speed)
  }
}

// ── the orb spider ───────────────────────────────────────────────────────

/** The orb spider: crawls along the lid, drops to a bee's level on its silk,
 *  spits a fan of webs, and climbs back. */
export function stepOrbSpider(world: World, boss: BossState, dt: number): void {
  const body = boss.body
  const rage = bossRage(boss)
  const bee = nearestBee(world, boxCenterX(body), boxCenterY(body))
  switch (boss.move) {
    case 'crawl': {
      if (boss.moveTime <= 0) boss.moveTime = bossWait(world, ORB_CRAWL_TIME)
      body.y = 0
      if (bee) {
        const want = insideWalls(boss, boxCenterX(bee.body) - body.w / 2)
        body.x = approach(body.x, want, ORB_CRAWL_SPEED * rage * dt)
        if (want !== body.x) boss.facing = want > body.x ? 1 : -1
      }
      boss.anchor = { x: boxCenterX(body), y: 0 }
      boss.moveTime -= dt
      const over = !!bee && Math.abs(boxCenterX(bee.body) - boxCenterX(body)) <= TILE
      if (boss.moveTime <= 0 || over) {
        begin(boss, 'drop')
        if (bee) boss.target = { x: boxCenterX(bee.body), y: boxCenterY(bee.body) }
        announceAttack(world, boss, 'drop')
      }
      return
    }
    case 'drop': {
      const move = world.terrain.moveY(body, ORB_DROP_SPEED * rage * dt)
      const floor = floorTop(world)
      if (body.y + body.h > floor) body.y = floor - body.h
      const level = !!bee && body.y + body.h >= bee.body.y + bee.body.h - LEVEL_TOLERANCE
      if (move.landed || level || body.y + body.h >= floor) {
        begin(boss, 'hang', ORB_HANG_TIME)
        announceAttack(world, boss, 'spit')
        const x = boxCenterX(body)
        const y = boxCenterY(body)
        fanAt(bee, x, y, bossShots(world, ORB_WEBS), ORB_WEB_FAN, ORB_WEB_SPEED, (vx, vy) => { fireWeb(world, x, y, vx, vy) })
      }
      return
    }
    case 'hang':
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        begin(boss, 'climb')
        announceAttack(world, boss, 'climb')
      }
      return
    case 'climb':
      // Back up its own silk, the way it came down.
      body.y = Math.max(0, body.y - ORB_CLIMB_SPEED * dt)
      if (body.y <= 0) begin(boss, 'rest', bossWait(world, ORB_REST_TIME))
      return
    case 'rest':
      boss.moveTime -= dt
      if (boss.moveTime <= 0) begin(boss, 'crawl', bossWait(world, ORB_CRAWL_TIME))
      return
    default:
      begin(boss, 'crawl', bossWait(world, ORB_CRAWL_TIME))
  }
}

// ── the storm cloud ──────────────────────────────────────────────────────

/** The way toward the bees in play: the side of their mean x; `facing` on a tie or with none. */
function towardBees(world: World, x: number, facing: Facing): Facing {
  const bees = world.players.filter(player => player.phase === 'playing')
  if (bees.length === 0) return facing
  const mean = bees.reduce((sum, player) => sum + boxCenterX(player.body), 0) / bees.length
  return mean > x ? 1 : mean < x ? -1 : facing
}

/** Its cruising line with the bob, approached at its speed (it never jumps there). */
function bob(boss: BossState, dt: number): void {
  const line = STORM_CLOUD_CRUISE_Y + STORM_CLOUD_BOB * Math.sin(2 * Math.PI * boss.phaseTime / STORM_CLOUD_BOB_PERIOD)
  boss.body.y = approach(boss.body.y, line, STORM_CLOUD_SPEED * dt)
}

/** Drift sideways at `pace`, turning at the walls. */
function drift(boss: BossState, pace: number, dt: number): void {
  const body = boss.body
  const x = body.x + boss.facing * pace * dt
  body.x = insideWalls(boss, x)
  if (body.x !== x) boss.facing = boss.facing === 1 ? -1 : 1
  boss.vx = boss.facing * pace
}

/** The bolt's column: STORM_CLOUD_BOLT_WIDTH wide on x, from the cloud's
 *  bottom down to the top of the first solid block (or the floor). */
function boltColumn(world: World, boss: BossState, x: number): { x: number; y: number; w: number; h: number } {
  const terrain = world.terrain
  const top = boss.body.y + boss.body.h
  const col = terrain.columnOf(x)
  let bottom = floorTop(world)
  for (let row = Math.max(0, Math.ceil(top / TILE)); row < terrain.rows; row++) {
    if (terrain.isSolid(col, row)) { bottom = row * TILE; break }
  }
  return { x: x - STORM_CLOUD_BOLT_WIDTH / 2, y: top, w: STORM_CLOUD_BOLT_WIDTH, h: Math.max(0, bottom - top) }
}

/** The storm cloud: drifts and bobs, puffs a gust, rains, and aims a bolt. */
export function stepStormCloud(world: World, boss: BossState, dt: number): void {
  const body = boss.body
  const rage = bossRage(boss)
  bob(boss, dt)
  switch (boss.move) {
    case 'drift': {
      drift(boss, STORM_CLOUD_SPEED * rage, dt)
      boss.stormTimer -= dt
      boss.spawnTimer -= dt
      boss.cooldown -= dt
      const bee = nearestBee(world, boxCenterX(body), boxCenterY(body))
      if (boss.stormTimer <= 0) {
        begin(boss, 'puff', STORM_CLOUD_PUFF_TIME)
        boss.vx = 0
        boss.stormTimer = bossWait(world, STORM_CLOUD_PUFF_EVERY)
        announceAttack(world, boss, 'puff')
        startGust(world, towardBees(world, boxCenterX(body), boss.facing))
      } else if (boss.spawnTimer <= 0) {
        begin(boss, 'rain', STORM_CLOUD_RAIN_TIME)
        boss.spawnTimer = bossWait(world, STORM_CLOUD_RAIN_EVERY)
        announceAttack(world, boss, 'rain')
        rainUnder(world, boss)
      } else if (boss.cooldown <= 0 && bee) {
        begin(boss, 'aim', STORM_CLOUD_BOLT_AIM)
        boss.vx = 0
        boss.target = { x: boxCenterX(bee.body), y: boxCenterY(bee.body) }
        announceAttack(world, boss, 'aim')
      }
      return
    }
    case 'puff': {
      // Its gust carries every floating bubble not on a chain into its path.
      const weather = world.weather
      if (weather.gust === 'blow') {
        const dx = weather.direction * GUST_PUSH * STORM_CLOUD_BUBBLE_DRIFT * dt
        for (const bubble of world.bubbles) {
          if (bubble.phase === 'float' && !bubble.rising && bubble.popDelay === 0) shoveBubble(world, bubble, dx)
        }
      }
      boss.moveTime -= dt
      if (boss.moveTime <= 0) begin(boss, 'drift')
      return
    }
    case 'rain': {
      drift(boss, STORM_CLOUD_SPEED * rage / 2, dt)
      const before = Math.floor((STORM_CLOUD_RAIN_TIME - boss.moveTime) / RAIN_EVERY)
      boss.moveTime -= dt
      const after = Math.floor((STORM_CLOUD_RAIN_TIME - Math.max(0, boss.moveTime)) / RAIN_EVERY)
      if (after > before && boss.moveTime > 0) rainUnder(world, boss)
      if (boss.moveTime <= 0) begin(boss, 'drift')
      return
    }
    case 'aim':
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        begin(boss, 'bolt', STORM_CLOUD_BOLT_TIME)
        boss.strike = boltColumn(world, boss, boss.target.x)
        announceAttack(world, boss, 'bolt')
      }
      return
    case 'bolt':
      boss.strike = boltColumn(world, boss, boss.target.x)
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        boss.strike = null
        boss.cooldown = bossWait(world, STORM_CLOUD_BOLT_EVERY)
        begin(boss, 'drift')
      }
      return
    default:
      begin(boss, 'drift')
  }
}

/** One drop from under the cloud, at an x drawn within its width. */
function rainUnder(world: World, boss: BossState): void {
  const body = boss.body
  dropRain(world, body.x + world.random.range(0, body.w), body.y + body.h)
}

// ── the giant Japanese hornet ────────────────────────────────────────────

/** Its stage by how hurt it is: 1 + floor(JAPANESE_HORNET_STAGES × hurt), held to 1..JAPANESE_HORNET_STAGES. */
export function japaneseHornetStage(boss: BossState): number {
  const hurt = boss.maxHp > 0 ? clamp(1 - boss.hp / boss.maxHp, 0, 1) : 0
  return clamp(1 + Math.floor(JAPANESE_HORNET_STAGES * hurt), 1, JAPANESE_HORNET_STAGES)
}

/** The diagonal at its speed, bouncing off the walls, the lid and its lowest line. */
function flyDiagonal(boss: BossState, pace: number, dt: number): void {
  const body = boss.body
  const step = pace * Math.SQRT1_2
  boss.vx = (boss.vx < 0 || (boss.vx === 0 && boss.facing < 0) ? -1 : 1) * step
  boss.vy = (boss.vy < 0 ? -1 : 1) * step
  body.x += boss.vx * dt
  body.y += boss.vy * dt
  const right = WORLD_WIDTH - TILE - body.w
  const low = JAPANESE_HORNET_LOWEST - body.h
  if (body.x < TILE) { body.x = TILE; boss.vx = Math.abs(boss.vx) }
  else if (body.x > right) { body.x = right; boss.vx = -Math.abs(boss.vx) }
  if (body.y < 0) { body.y = 0; boss.vy = Math.abs(boss.vy) }
  else if (body.y > low) { body.y = low; boss.vy = -Math.abs(boss.vy) }
  boss.facing = boss.vx < 0 ? -1 : 1
}

const guardsAlive = (world: World): number =>
  world.enemies.filter(enemy => enemy.minion && enemy.kind === 'giant-hornet' && enemy.phase !== 'defeated').length

/** The giant Japanese hornet: flies the diagonal, dives at a bee, calls its
 *  guards from stage 2 and fires a volley in stage 3. */
export function stepJapaneseHornet(world: World, boss: BossState, dt: number): void {
  const body = boss.body
  const rage = bossRage(boss)
  const bee = nearestBee(world, boxCenterX(body), boxCenterY(body))
  switch (boss.move) {
    case 'fly': {
      const stage = japaneseHornetStage(boss)
      if (stage > boss.stage) {
        boss.stage = stage
        begin(boss, 'rally', JAPANESE_HORNET_RALLY_TIME)
        announceAttack(world, boss, 'rally')
        return
      }
      flyDiagonal(boss, JAPANESE_HORNET_SPEED * rage, dt)
      boss.cooldown -= dt
      if (boss.stage >= 2) boss.spawnTimer -= dt
      if (boss.stage >= JAPANESE_HORNET_STAGES) boss.stormTimer -= dt
      if (boss.stage >= JAPANESE_HORNET_STAGES && boss.stormTimer <= 0) {
        begin(boss, 'volley', JAPANESE_HORNET_VOLLEY_TIME)
        announceAttack(world, boss, 'volley')
      } else if (boss.stage >= 2 && boss.spawnTimer <= 0) {
        if (guardsAlive(world) >= JAPANESE_HORNET_GUARDS_MAX) boss.spawnTimer = bossWait(world, JAPANESE_HORNET_CALL_EVERY)
        else {
          begin(boss, 'call', JAPANESE_HORNET_CALL_TIME)
          announceAttack(world, boss, 'call')
        }
      } else if (boss.cooldown <= 0 && bee) {
        begin(boss, 'aim', JAPANESE_HORNET_DIVE_AIM)
        boss.target = { x: boxCenterX(bee.body), y: boxCenterY(bee.body) }
        announceAttack(world, boss, 'aim')
      }
      return
    }
    case 'rally':
      boss.moveTime -= dt
      if (boss.moveTime <= 0) begin(boss, 'fly')
      return
    case 'volley':
      // The hover, the curl and the announce are its warning; the stingers
      // leave as it ends, at every level.
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        const x = boxCenterX(body)
        const y = boxCenterY(body)
        fanAt(bee, x, y, JAPANESE_HORNET_STINGERS, JAPANESE_HORNET_FAN, JAPANESE_HORNET_STINGER_SPEED,
          (vx, vy) => { fireEnemyStinger(world, x, y, vx, vy) })
        boss.stormTimer = bossWait(world, JAPANESE_HORNET_VOLLEY_EVERY)
        begin(boss, 'fly')
      }
      return
    case 'call': {
      boss.moveTime -= dt
      if (boss.moveTime > 0) return
      const spot = minionSpotNear(world, boss, GIANT_HORNET_WIDTH, GIANT_HORNET_HEIGHT)
      // With nowhere open it tries again the next step.
      if (!spot) return
      createEnemy(world, 'giant-hornet', spot.centerX, spot.bottom, boss.facing, { minion: true, entering: false })
      boss.spawnTimer = bossWait(world, JAPANESE_HORNET_CALL_EVERY)
      begin(boss, 'fly')
      return
    }
    case 'aim': {
      if (bee) boss.target = { x: boxCenterX(bee.body), y: boxCenterY(bee.body) }
      const want = insideWalls(boss, boss.target.x - body.w / 2)
      body.x = approach(body.x, want, JAPANESE_HORNET_SPEED * rage * dt)
      boss.moveTime -= dt
      if (boss.moveTime <= 0) {
        begin(boss, 'dive')
        boss.vx = 0
        boss.vy = JAPANESE_HORNET_DIVE_SPEED * rage
        announceAttack(world, boss, 'dive')
      }
      return
    }
    case 'dive': {
      const move = world.terrain.moveY(body, JAPANESE_HORNET_DIVE_SPEED * rage * dt)
      const floor = floorTop(world)
      if (body.y + body.h > floor) body.y = floor - body.h
      const past = body.y + body.h >= boss.target.y + PLAYER_HEIGHT / 2
      if (move.landed || past || body.y + body.h >= floor) {
        begin(boss, 'climb')
        boss.vy = -JAPANESE_HORNET_CLIMB_SPEED
      }
      return
    }
    case 'climb':
      // Straight back up the way it dived, never lower than it is.
      if (body.y + body.h > JAPANESE_HORNET_LOWEST) {
        body.y = Math.max(JAPANESE_HORNET_LOWEST - body.h, body.y - JAPANESE_HORNET_CLIMB_SPEED * dt)
      }
      if (body.y + body.h <= JAPANESE_HORNET_LOWEST) {
        boss.cooldown = bossWait(world, JAPANESE_HORNET_DIVE_EVERY)
        begin(boss, 'fly')
      }
      return
    default:
      begin(boss, 'fly')
  }
}
