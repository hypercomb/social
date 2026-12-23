// games/bubble/engine/projectiles.ts
//
// THINGS THAT FLY IN STRAIGHT LINES, AND THE HONEY FLOOD. Stingers (a
// hornet's) and scales (the boss's) hurt bees; a bee's own stinger (shot when
// it pops a stinger bubble), sparks (from the thunder flower) and the flood
// defeat pests. This file only moves them and ends them at walls; what they
// hit is interactions.ts's business.

import type { Facing } from '../rounds/round-format.js'
import {
  BEE_STINGER_SIZE, BEE_STINGER_SPEED, BOSS_SCALES, COMPASS_TURN, DIFFICULTY, SHOT_AT_BEES, COMPASS_TURN_MOST, FLOOD_FALL_SPEED, FLOOD_FLOW_SPEED, FLOOD_LENGTH, FLOOD_LIFE, FLOOD_SPACING,
  POLLEN_SHOTS, SCALE_FAN_JITTER, SCALE_FAN_SPAN, SCALE_FAN_START, SCALE_SIZE, SCALE_SPEED_MAX, SCALE_SPEED_MIN,
  SPARK_SIZE, SPARK_SPEED, STINGER_HEIGHT, STINGER_SPEED, STINGER_WIDTH, SWARM_SWEEP, TILE, WEB_SIZE, WORLD_WIDTH,
} from './constants.js'
import { boxCenterX, boxCenterY, clamp } from './geometry.js'
import type { Box, FloodState, PlayerSlot, ProjectileKind, ProjectileState, SwarmSweep, World } from './types.js'
import { emitEvent, nextEntityId, viewBottom } from './world.js'

/** Degrees to radians: a unit, not tuning. */
const RADIANS_PER_DEGREE = Math.PI / 180

/** A projectile into world.projectiles. One shot at bees flies at the level's shotPace. */
function launch(
  world: World, kind: ProjectileKind, centerX: number, centerY: number, width: number, height: number,
  vx: number, vy: number, owner: PlayerSlot | -1, chainId: number,
): ProjectileState {
  const pace = SHOT_AT_BEES[kind] ? DIFFICULTY[world.difficulty].shotPace : 1
  const projectile: ProjectileState = {
    id: nextEntityId(world),
    kind,
    body: { x: centerX - width / 2, y: centerY - height / 2, w: width, h: height },
    vx: vx * pace,
    vy: vy * pace,
    age: 0,
    owner,
    chainId,
    spent: false,
    aim: null,
  }
  world.projectiles.push(projectile)
  return projectile
}

/** A hornet's stinger: flies level, hurts a bee it touches, ends at a solid block. */
export function fireStinger(world: World, centerX: number, centerY: number, facing: Facing): ProjectileState {
  const stinger = launch(world, 'stinger', centerX, centerY, STINGER_WIDTH, STINGER_HEIGHT, facing * STINGER_SPEED, 0, -1, 0)
  emitEvent(world, { type: 'shoot', projectile: 'stinger', x: centerX, y: centerY })
  return stinger
}

/** A boss's stinger, flying at (vx, vy): hurts a bee it touches, ends at a solid block. */
export function fireEnemyStinger(world: World, x: number, y: number, vx: number, vy: number): ProjectileState {
  const stinger = launch(world, 'stinger', x, y, STINGER_WIDTH, STINGER_HEIGHT, vx, vy, -1, 0)
  emitEvent(world, { type: 'shoot', projectile: 'stinger', x, y })
  return stinger
}

/** An orb spider's web, flying at (vx, vy): it webs a bee it touches, and
 *  ends at a solid block or off the round. */
export function fireWeb(world: World, x: number, y: number, vx: number, vy: number): ProjectileState {
  return launch(world, 'web', x, y, WEB_SIZE, WEB_SIZE, vx, vy, -1, 0)
}

/** A bee stinger's body and velocity, set out from (x, y) along (dx, dy),
 *  as `launch` gives one: for the compass's ghost, with no entity id. */
export function stingerShape(x: number, y: number, dx: number, dy: number): { body: Box; vx: number; vy: number } {
  return {
    body: { x: x - BEE_STINGER_SIZE / 2, y: y - BEE_STINGER_SIZE / 2, w: BEE_STINGER_SIZE, h: BEE_STINGER_SIZE },
    vx: dx * BEE_STINGER_SPEED,
    vy: dy * BEE_STINGER_SPEED,
  }
}

/** A bee's own stinger setting out along (dx, dy), one of them 0. With
 *  `aim` it steers to that pest (the waggle compass); without, it flies straight. */
export function fireStingerToward(
  world: World, centerX: number, centerY: number, dx: number, dy: number, owner: PlayerSlot | -1, chainId: number,
  aim: { readonly enemyId: number; turned: number } | null,
): ProjectileState {
  const stinger = launch(world, 'bee-stinger', centerX, centerY, BEE_STINGER_SIZE, BEE_STINGER_SIZE,
    dx * BEE_STINGER_SPEED, dy * BEE_STINGER_SPEED, owner, chainId)
  stinger.aim = aim
  emitEvent(world, { type: 'shoot', projectile: 'bee-stinger', x: centerX, y: centerY })
  return stinger
}

/** A bee's own stinger, shot when it pops a stinger bubble: it flies level
 *  the way `facing` points, defeats every pest it crosses in the chain
 *  `chainId`, wounds the wax moth, and ends at a solid block. */
export function fireBeeStinger(
  world: World, centerX: number, centerY: number, facing: Facing, owner: PlayerSlot | -1, chainId: number,
): ProjectileState {
  return fireStingerToward(world, centerX, centerY, facing, 0, owner, chainId, null)
}

/** An aimed stinger turns toward its pest's centre by at most COMPASS_TURN a
 *  second, until it has turned COMPASS_TURN_MOST in all. Once its pest is
 *  gone it flies straight. Its velocity is rewritten only on a step that turns. */
function steer(world: World, projectile: ProjectileState, dt: number): void {
  const aim = projectile.aim
  if (!aim || aim.turned >= COMPASS_TURN_MOST) return
  const pest = world.enemies.find(enemy => enemy.id === aim.enemyId)
  if (!pest || pest.phase === 'defeated') return
  const heading = Math.atan2(projectile.vy, projectile.vx)
  const want = Math.atan2(boxCenterY(pest.body) - boxCenterY(projectile.body), boxCenterX(pest.body) - boxCenterX(projectile.body))
  let wanted = want - heading
  if (wanted > Math.PI) wanted -= 2 * Math.PI
  if (wanted < -Math.PI) wanted += 2 * Math.PI
  const most = Math.min(COMPASS_TURN * dt, COMPASS_TURN_MOST - aim.turned)
  const turn = clamp(wanted, -most, most)
  if (turn === 0) return
  aim.turned += Math.abs(turn)
  const speed = Math.hypot(projectile.vx, projectile.vy)
  projectile.vx = Math.cos(heading + turn) * speed
  projectile.vy = Math.sin(heading + turn) * speed
}

/** One step of a projectile: the steer, the move and the tests. 'gone' when
 *  it left the round (an aimed stinger also when it is wholly out of the
 *  view's rows), 'solid' when it met a solid block. Writes only the projectile. */
export function flyProjectile(world: World, projectile: ProjectileState, dt: number): 'flies' | 'gone' | 'solid' {
  steer(world, projectile, dt)
  projectile.age += dt
  projectile.body.x += projectile.vx * dt
  projectile.body.y += projectile.vy * dt
  const body = projectile.body
  if (body.x + body.w < 0 || body.x > WORLD_WIDTH || body.y + body.h < 0 || body.y > world.terrain.height) return 'gone'
  if (projectile.aim && (body.y + body.h < world.viewTop || body.y > viewBottom(world))) return 'gone'
  return world.terrain.overlapsSolid(body) ? 'solid' : 'flies'
}

/** Where a stinger strikes a block: its leading edge on the dominant axis. */
function strikePoint(projectile: ProjectileState): { x: number; y: number } {
  const body = projectile.body
  if (Math.abs(projectile.vx) >= Math.abs(projectile.vy)) {
    return { x: projectile.vx < 0 ? body.x : body.x + body.w, y: boxCenterY(body) }
  }
  return { x: boxCenterX(body), y: projectile.vy < 0 ? body.y : body.y + body.h }
}

/** A spark: defeats every pest it touches, in the chain `chainId`, and ends at a solid block. */
export function fireSpark(
  world: World, centerX: number, centerY: number, vx: number, vy: number, owner: PlayerSlot | -1, chainId: number,
): ProjectileState {
  const spark = launch(world, 'spark', centerX, centerY, SPARK_SIZE, SPARK_SIZE, vx, vy, owner, chainId)
  emitEvent(world, { type: 'shoot', projectile: 'spark', x: centerX, y: centerY })
  return spark
}

/** The pollen burst (a strike item): POLLEN_SHOTS shots from (centerX,
 *  centerY), one to each compass point starting straight ahead to the right,
 *  at SPARK_SPEED, for `owner` in the chain `chainId`. Each beats the first
 *  pest it meets (a non-pop defeat) and is spent there, or ends at a wall.
 *  Says 'shoot' once; the take itself says 'pollen-burst' (items.ts). */
export function firePollenBurst(
  world: World, centerX: number, centerY: number, owner: PlayerSlot, chainId: number,
): ProjectileState[] {
  const shots: ProjectileState[] = []
  for (let i = 0; i < POLLEN_SHOTS; i++) {
    const angle = (i / POLLEN_SHOTS) * Math.PI * 2
    shots.push(launch(world, 'pollen', centerX, centerY, SPARK_SIZE, SPARK_SIZE,
      Math.cos(angle) * SPARK_SPEED, Math.sin(angle) * SPARK_SPEED, owner, chainId))
  }
  emitEvent(world, { type: 'shoot', projectile: 'pollen', x: centerX, y: centerY })
  return shots
}

/** A swarm for bee `owner`, whose middle is at `takerX`, in the chain
 *  `chainId`: from the left edge when the bee is on the left half, else from
 *  the right edge. */
export function startSwarm(owner: PlayerSlot, takerX: number, chainId: number): SwarmSweep {
  const direction: Facing = takerX <= WORLD_WIDTH / 2 ? 1 : -1
  const start = direction === 1 ? 0 : WORLD_WIDTH
  return { owner, chainId, direction, start, x: start, from: start, age: 0, soaked: false, spent: false }
}

/** Move a swarm on by dt: its edge crosses WORLD_WIDTH in SWARM_SWEEP, and
 *  it is spent on the step it gets there. */
export function moveSwarm(swarm: SwarmSweep, dt: number): void {
  if (swarm.spent) return
  swarm.from = swarm.x
  swarm.age = Math.min(SWARM_SWEEP, swarm.age + dt)
  swarm.x = swarm.start + swarm.direction * WORLD_WIDTH * (swarm.age / SWARM_SWEEP)
  if (swarm.age >= SWARM_SWEEP) swarm.spent = true
}

/** The strip a swarm crossed on its last move, the full height of the view. */
export function swarmStrip(world: World, swarm: SwarmSweep): Box {
  const left = Math.min(swarm.from, swarm.x)
  return { x: left, y: world.viewTop, w: Math.abs(swarm.x - swarm.from), h: viewBottom(world) - world.viewTop }
}

/** The boss's storm: BOSS_SCALES scales fanned out below it (SCALE_FAN_START,
 *  SCALE_FAN_SPAN), each at its own speed. They fly straight and end at a
 *  solid block. */
export function releaseScales(world: World, centerX: number, centerY: number): ProjectileState[] {
  const scales: ProjectileState[] = []
  const count: number = BOSS_SCALES
  for (let i = 0; i < count; i++) {
    const spread = count === 1 ? 0.5 : i / (count - 1)
    const angle = (SCALE_FAN_START + SCALE_FAN_SPAN * spread) * RADIANS_PER_DEGREE
      + world.random.range(-SCALE_FAN_JITTER, SCALE_FAN_JITTER)
    const speed = world.random.range(SCALE_SPEED_MIN, SCALE_SPEED_MAX)
    scales.push(launch(world, 'scale', centerX, centerY, SCALE_SIZE, SCALE_SIZE,
      Math.cos(angle) * speed, Math.sin(angle) * speed, -1, 0))
  }
  emitEvent(world, { type: 'shoot', projectile: 'scale', x: centerX, y: centerY })
  return scales
}

/** Move every swarm, stinger, spark and scale; end those that meet a solid block or
 *  leave the round (in a tall round, not when they leave the view, unless
 *  aimed). Ledges never stop them. A bee's stinger that ends on a block says
 *  where it struck. */
export function updateProjectiles(world: World, dt: number): void {
  for (const swarm of world.swarms) moveSwarm(swarm, dt)
  for (const projectile of world.projectiles) {
    if (projectile.spent) continue
    const result = flyProjectile(world, projectile, dt)
    if (result === 'gone') projectile.spent = true
    else if (result === 'solid') {
      projectile.spent = true
      if (projectile.kind === 'bee-stinger') {
        const point = strikePoint(projectile)
        emitEvent(world, { type: 'stinger-hit', player: projectile.owner, target: 'block', x: point.x, y: point.y })
      }
    }
  }
  world.projectiles = world.projectiles.filter(projectile => !projectile.spent)
}

/** A honey flood, released at (centerX, centerY): it falls until it lands,
 *  then flows along the ground the way it faces, turning at walls and pouring
 *  off edges, until it drains away (FLOOD_LIFE) or pours into a pit. */
export function startFlood(
  world: World, centerX: number, centerY: number, facing: Facing, owner: PlayerSlot | -1, chainId: number,
): FloodState {
  const head = { x: Math.min(WORLD_WIDTH - TILE - 1, Math.max(TILE + 1, centerX)), y: centerY }
  const flood: FloodState = {
    id: nextEntityId(world),
    owner,
    chainId,
    direction: facing,
    head,
    falling: true,
    trail: [{ x: head.x, y: head.y }],
    age: 0,
    life: FLOOD_LIFE,
    spent: false,
  }
  world.floods.push(flood)
  emitEvent(world, { type: 'special', special: 'honey', player: owner, x: head.x, y: head.y })
  return flood
}

/** Move every flood. The head is the bottom centre of the leading honey: on
 *  the ground its y is the top of the block it flows over. It falls through
 *  every row of the round, and pours away out of its bottom. */
export function updateFloods(world: World, dt: number): void {
  const terrain = world.terrain
  for (const flood of world.floods) {
    if (flood.spent) continue
    flood.age += dt
    flood.life -= dt
    const head = flood.head
    if (flood.falling) {
      const before = head.y
      head.y += FLOOD_FALL_SPEED * dt
      const col = terrain.columnOf(head.x)
      for (let row = Math.max(0, Math.ceil(before / TILE)); row <= Math.floor(head.y / TILE) && row < terrain.rows; row++) {
        if (terrain.isBlock(col, row)) { head.y = row * TILE; flood.falling = false; break }
      }
      if (flood.falling && head.y > terrain.height) flood.spent = true
    } else {
      const nextX = head.x + flood.direction * FLOOD_FLOW_SPEED * dt
      const flowRow = terrain.rowOf(head.y - 1)
      if (terrain.isSolid(terrain.columnOf(nextX + flood.direction * 2), flowRow)) {
        flood.direction = (flood.direction === 1 ? -1 : 1)
      } else {
        head.x = nextX
        if (!terrain.isBlock(terrain.columnOf(head.x), terrain.rowOf(head.y + 1))) flood.falling = true
      }
    }
    const last = flood.trail[0]
    if (!last || Math.hypot(head.x - last.x, head.y - last.y) >= FLOOD_SPACING) {
      flood.trail.unshift({ x: head.x, y: head.y })
      if (flood.trail.length > FLOOD_LENGTH) flood.trail.length = FLOOD_LENGTH
    }
    if (flood.life <= 0) flood.spent = true
  }
  world.floods = world.floods.filter(flood => !flood.spent)
}
