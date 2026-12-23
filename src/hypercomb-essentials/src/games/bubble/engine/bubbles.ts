// games/bubble/engine/bubbles.ts
//
// THE BUBBLES. A bee blows one; it shoots forward, slows, and floats on the
// currents. A shot bubble catches the first pest it touches (interactions.ts
// decides the touch; this file keeps the bubble). A bee's touch bursts a
// floating bubble (one touched from the side is pushed a little way first)
// and opens a pop chain: every bubble within reach of a bursting one bursts
// a moment later in the same chain, and each pest freed in the chain is
// defeated. Bubbles also rise in from below the view carrying a letter of
// HONEY or a special. A bee with the thistle on blows a fan: three, and more
// at its higher stages.

import type { Facing } from '../rounds/round-format.js'
import {
  RAY_ANGLE, BOSS_SHOT_FACTOR, BUBBLE_LIFE, BUBBLE_PUSH, BUBBLE_RADIUS, CHAIN_DELAY, CHAIN_REACH, ESCAPE_TIME,
  BUBBLE_SQUASH_RECOVERY, FLOAT_RISE_SPEED, FLOAT_STEER, LETTER_CHAIN, LETTER_LIFE, LETTER_WORD, MAX_FLOATING_BUBBLES,
  MINT_SHOT_PACE_OF, MOUTH_HEIGHT, MOUTH_REACH, POP_SCORE, POP_TIME, RISING_BUBBLE_SPEED, SHOT_SPEED, SHOT_TIME,
  SPECIAL_LIFE, STEP, THISTLE_FAN_ANGLE, THISTLE_FAN_OF, THISTLE_FAN_REACH_OF, TILE, UNSTICK_REACH, WORLD_WIDTH,
} from './constants.js'
import { fireVolley } from './compass.js'
import { bubbleCurrent } from './currents.js'
import { defeatEnemy, releaseEnemy, stunEnemies } from './enemies.js'
import { boxCenterX, boxCenterY, clamp, distance } from './geometry.js'
import { shotRangeFactor } from './items.js'
import { CHAIN_RAYS } from './pest-tactics.js'
import { fireBeeStinger, startFlood } from './projectiles.js'
import { addScore, collectLetter } from './scoring.js'
import type { Terrain } from './terrain.js'
import type { BubbleCargo, BubbleState, PlayerSlot, PlayerState, World } from './types.js'
import { emitEvent, nextEntityId, perkOn, perkStageOf, playerInSlot, viewBottom } from './world.js'

const EMPTY: BubbleCargo = Object.freeze({ type: 'empty' })
/** A stuck bubble looks for room this many units further out each ring. */
const UNSTICK_STEP = 2
/** ... in this many directions around it. */
const UNSTICK_DIRECTIONS = 8
/** Two bubbles closer than this sit on one point: push them apart at random. */
const EPSILON = 0.001

/** Bubbles that are not bursting. */
export function floatingBubbleCount(world: World): number {
  let count = 0
  for (const bubble of world.bubbles) if (bubble.phase !== 'popping') count++
  return count
}

/** Where a blow starts: the mouth point, the speed and how long the shot lasts. */
interface ShotStart {
  readonly x: number
  readonly y: number
  readonly speed: number
  readonly time: number
  readonly bossShot: boolean
}

/** A bee blows a bubble ahead of it. With the thistle on it blows a fan from
 *  the same mouth point: level and upward on the ground; level, then up and
 *  down by turns in the air; THISTLE_FAN_OF more at its stage, each reaching
 *  THISTLE_FAN_REACH_OF of the level one. Mint's stage blows it out faster
 *  and slows it sooner, as far in all. A press makes room: when the screen
 *  already holds MAX_FLOATING_BUBBLES, the oldest empty one not waiting on a
 *  chain bursts, for the level bubble and the first two of the fan; a fan
 *  bubble past them is blown only into free room. A blow that makes no room
 *  (`makesRoom` false: a held repeat) blows the level bubble alone. The level
 *  bubble comes even when no room can be made (the screen stays over until
 *  some burst); a fan bubble does not, nor one a block would stop on its
 *  first step. Against a wall a single bubble appears at the bee, clear of
 *  the wall, and stays put for its shot time, catching only what is already
 *  there. In the boss round every bubble is a boss shot, faster and farther,
 *  and the thistle blows only the level one. Returns the level bubble. */
export function blowBubble(world: World, player: PlayerState, makesRoom = true): BubbleState {
  if (makesRoom) makeRoom(world, [])
  const terrain = world.terrain
  const bossShot = world.definition.kind === 'boss'
  const factor = bossShot ? BOSS_SHOT_FACTOR : 1
  const pace = MINT_SHOT_PACE_OF[perkStageOf(player, 'mint')]
  const centerX = boxCenterX(player.body)
  // A bee wrapping through the top or bottom of the round blows its bubble just inside it.
  const y = clamp(player.body.y + player.body.h * MOUTH_HEIGHT, BUBBLE_RADIUS, terrain.height - BUBBLE_RADIUS)
  let x = centerX + player.facing * MOUTH_REACH
  let speed = SHOT_SPEED * factor * pace
  const againstWall = terrain.circleBlocked(x, y, BUBBLE_RADIUS - 1)
  if (againstWall) {
    x = clearOfWall(terrain, centerX, y, -player.facing)
    speed = 0
  }
  const start: ShotStart = { x, y, speed, time: SHOT_TIME * shotRangeFactor(player) * factor / pace, bossShot }
  const level = shotBubble(world, player, start, 0)
  if (makesRoom && !againstWall && !bossShot && perkOn(player, 'thistle')) {
    const stage = perkStageOf(player, 'thistle')
    const fanStart: ShotStart = { ...start, time: start.time * THISTLE_FAN_REACH_OF[stage] }
    const fan = fanAngles(player, stage)
    const blown = [level]
    for (let k = 0; k < fan.length; k++) {
      if (fanStopsAtOnce(terrain, player, fanStart, fan[k])) continue
      const room = k < THISTLE_FAN_OF[1] ? makeRoom(world, blown) : hasBubbleRoom(world)
      if (!room) break
      blown.push(shotBubble(world, player, fanStart, fan[k]))
    }
  }
  emitEvent(world, { type: 'blow', player: player.slot })
  return level
}

/** A bee pressed to a wall is narrower than a bubble, so a bubble at its
 *  middle would touch the wall: it moves back from the wall, by at most its
 *  radius, until it clears it. Born touching a block it would be caught in
 *  it and climb the wall for its whole life instead of floating. */
function clearOfWall(terrain: Terrain, x: number, y: number, away: number): number {
  for (let back = 0; back <= BUBBLE_RADIUS; back++) {
    if (!terrain.circleBlocked(x + away * back, y, BUBBLE_RADIUS)) return x + away * back
  }
  return x
}

/** The thistle's fan past the level bubble: THISTLE_FAN_OF[stage] of them,
 *  each THISTLE_FAN_ANGLE further. From the ground all upward, never at or
 *  past straight up; in the air up and down by turns. Stage 1 is [0.3, 0.6]
 *  on the ground and [0.3, -0.3] in the air, as it always was. */
function fanAngles(player: PlayerState, stage: number): readonly number[] {
  const angles: number[] = []
  for (let k = 1; k <= THISTLE_FAN_OF[stage]; k++) {
    const angle = player.grounded
      ? k * THISTLE_FAN_ANGLE
      : Math.ceil(k / 2) * THISTLE_FAN_ANGLE * (k % 2 === 1 ? 1 : -1)
    if (angle < Math.PI / 2) angles.push(angle)
  }
  return angles
}

/** Is there room for one more bubble under MAX_FLOATING_BUBBLES? */
export function hasBubbleRoom(world: World): boolean {
  return floatingBubbleCount(world) < MAX_FLOATING_BUBBLES
}

/** Would a block stop a fan bubble on its very first step? It would float on
 *  the mouth point with the others, and they would be pushed apart at random. */
function fanStopsAtOnce(terrain: Terrain, player: PlayerState, start: ShotStart, angle: number): boolean {
  const speed = start.speed * Math.max(0, 1 - STEP / start.time)
  const x = start.x + player.facing * speed * Math.cos(angle) * STEP
  const y = start.y - speed * Math.sin(angle) * STEP
  return shotStopsAt(terrain, x, y)
}

/** A fan bubble stops at any block, and at the round's bottom edge: it never
 *  leaves the round through a pit. */
function shotStopsAt(terrain: Terrain, x: number, y: number): boolean {
  return y + BUBBLE_RADIUS > terrain.height || terrain.circleBlocked(x, y, BUBBLE_RADIUS)
}

/** When the screen is full, burst the oldest empty bubble that is not waiting
 *  on a chain and is not one of `blown` (this blow's own). True when one more
 *  bubble now fits under MAX_FLOATING_BUBBLES. */
function makeRoom(world: World, blown: readonly BubbleState[]): boolean {
  if (floatingBubbleCount(world) < MAX_FLOATING_BUBBLES) return true
  // A bubble waiting on a chain is never the one: bursting it outside the
  // chain would stop the chain there. It bursts in its chain within
  // CHAIN_DELAY, so when every empty bubble is waiting no room is made.
  let oldest: BubbleState | null = null
  for (const bubble of world.bubbles) {
    if (bubble.phase === 'popping' || bubble.popDelay > 0 || bubble.cargo.type !== 'empty' || blown.includes(bubble)) continue
    if (!oldest || bubble.age > oldest.age) oldest = bubble
  }
  if (!oldest) return false
  popBubble(world, oldest, 0, -1)
  return floatingBubbleCount(world) < MAX_FLOATING_BUBBLES
}

/** One shot bubble leaving the mouth at `angle` radians above level along the bee's facing. */
function shotBubble(world: World, player: PlayerState, start: ShotStart, angle: number): BubbleState {
  const bubble: BubbleState = {
    id: nextEntityId(world),
    x: start.x,
    y: start.y,
    vx: angle === 0 ? player.facing * start.speed : player.facing * start.speed * Math.cos(angle),
    vy: angle === 0 ? 0 : -start.speed * Math.sin(angle),
    phase: 'shot',
    phaseTime: 0,
    age: 0,
    life: BUBBLE_LIFE,
    owner: player.slot,
    cargo: EMPTY,
    trapped: 0,
    escapeAt: ESCAPE_TIME,
    chainId: 0,
    poppedBy: -1,
    popDelay: 0,
    shotSpeed: start.speed,
    shotTime: start.time,
    shotAngle: angle,
    bossShot: start.bossShot,
    squash: 0,
    rising: false,
    trapHold: 1,
  }
  world.bubbles.push(bubble)
  return bubble
}

/** A bubble rising in from below the view with a letter or a special. It
 *  passes through every block until it reaches open air in the view, then
 *  floats. Given `x`, it rises there (held inside the margin) and draws
 *  nothing for it; otherwise its x is drawn. */
export function spawnRisingBubble(world: World, cargo: BubbleCargo, x?: number): BubbleState {
  const margin = TILE + BUBBLE_RADIUS + 2
  const bubble: BubbleState = {
    id: nextEntityId(world),
    x: x === undefined ? world.random.range(margin, WORLD_WIDTH - margin) : clamp(x, margin, WORLD_WIDTH - margin),
    y: viewBottom(world) + BUBBLE_RADIUS,
    vx: 0,
    vy: -RISING_BUBBLE_SPEED,
    phase: 'float',
    phaseTime: 0,
    age: 0,
    life: cargo.type === 'letter' ? LETTER_LIFE : SPECIAL_LIFE,
    owner: -1,
    cargo,
    trapped: 0,
    escapeAt: ESCAPE_TIME,
    chainId: 0,
    poppedBy: -1,
    popDelay: 0,
    shotSpeed: 0,
    shotTime: 0,
    shotAngle: 0,
    bossShot: false,
    squash: 0,
    rising: true,
    trapHold: 1,
  }
  world.bubbles.push(bubble)
  return bubble
}

/** A letter bubble, preferring a letter some bee in the game still lacks. */
export function spawnLetterBubble(world: World): BubbleState {
  const missing: number[] = []
  for (let letter = 0; letter < LETTER_WORD.length; letter++) {
    if (world.players.some(player => player.phase !== 'out' && !player.letters[letter])) missing.push(letter)
  }
  const letter = missing.length ? world.random.pick(missing) : world.random.integer(0, LETTER_WORD.length - 1)
  return spawnRisingBubble(world, { type: 'letter', letter })
}

/** A chain just reached its `place`th defeat: the third sends up a letter. */
export function rewardChain(world: World, place: number): void {
  if (place === LETTER_CHAIN) spawnLetterBubble(world)
}

/** Burst a bubble in chain `chainId` (0: no chain) for the bee `by` (-1: nobody).
 *  In a chain its neighbours burst a moment later, the pest inside is
 *  defeated, an empty bubble scores POP_SCORE, a letter goes to the bee and a
 *  special is released. A bubble that bursts by itself (no chain) frees its
 *  pest, loses its letter and wastes its special. */
export function popBubble(world: World, bubble: BubbleState, chainId: number, by: PlayerSlot | -1): void {
  if (bubble.phase === 'popping') return
  bubble.phase = 'popping'
  bubble.phaseTime = 0
  bubble.chainId = chainId
  bubble.poppedBy = by
  bubble.popDelay = 0
  bubble.vx = 0
  bubble.vy = 0
  const cargo = bubble.cargo
  emitEvent(world, { type: 'pop', cargo: cargo.type, chain: chainId, player: by, x: bubble.x, y: bubble.y })
  if (chainId > 0) scheduleNeighbours(world, bubble)
  const popper = by === -1 ? undefined : playerInSlot(world, by)
  switch (cargo.type) {
    case 'empty':
      if (chainId > 0 && by !== -1) addScore(world, by, POP_SCORE)
      break
    case 'enemy': {
      const enemy = world.enemies.find(candidate => candidate.id === cargo.enemyId)
      if (!enemy || enemy.phase !== 'trapped') break
      if (chainId > 0) {
        const place = defeatEnemy(world, enemy, chainId, by, popper ? boxCenterX(popper.body) : bubble.x, false, 'pop')
        rewardChain(world, place)
      } else {
        releaseEnemy(world, enemy)
      }
      break
    }
    case 'letter':
      if (chainId > 0 && by !== -1) collectLetter(world, by, cargo.letter)
      break
    case 'special':
      if (chainId > 0) releaseSpecial(world, bubble, chainId, by, popper)
      break
  }
}

/** A special bubble burst in a chain for `by`. Honey pours and pollen blows
 *  from the bubble. A stinger bubble makes the popping bee shoot its own
 *  stinger from its middle the way it faces, wherever the chain reached the
 *  bubble (a bee holding the waggle compass fires its guided volley); with no
 *  bee in play to shoot it, the bubble shoots it, the way the popping bee
 *  faces, or either way at random when no bee popped it. */
function releaseSpecial(world: World, bubble: BubbleState, chainId: number, by: PlayerSlot | -1, popper: PlayerState | undefined): void {
  if (bubble.cargo.type !== 'special') return
  const facing: Facing = popper?.facing ?? world.random.facing()
  switch (bubble.cargo.special) {
    case 'stinger': {
      const shooter = popper?.phase === 'playing' ? popper : undefined
      const x = shooter ? boxCenterX(shooter.body) : bubble.x
      const y = shooter ? boxCenterY(shooter.body) : bubble.y
      if (shooter?.compass) fireVolley(world, shooter, chainId)
      else fireBeeStinger(world, x, y, facing, by, chainId)
      emitEvent(world, { type: 'special', special: 'stinger', player: by, x, y })
      break
    }
    case 'honey':
      startFlood(world, bubble.x, bubble.y, facing, by, chainId)
      break
    case 'pollen':
      stunEnemies(world, chainId)
      emitEvent(world, { type: 'special', special: 'pollen', player: by, x: bubble.x, y: bubble.y })
      break
  }
}

/** Every whole bubble within reach of a bursting one bursts after CHAIN_DELAY in the same chain. */
function scheduleNeighbours(world: World, source: BubbleState): void {
  const reach = BUBBLE_RADIUS * 2 + CHAIN_REACH
  const cargo = source.cargo
  const pest = cargo.type === 'enemy' ? world.enemies.find(e => e.id === cargo.enemyId) : undefined
  const rays = pest?.timedCatch ? CHAIN_RAYS[pest.kind] : undefined
  for (const bubble of world.bubbles) {
    if (bubble === source || bubble.phase === 'popping' || bubble.rising || bubble.popDelay > 0) continue
    if (distance(source.x, source.y, bubble.x, bubble.y) > reach) {
      if (!rays) continue
      const dx = bubble.x - source.x
      const dy = bubble.y - source.y
      if (!rays.some(i => {
        const x = Math.cos(i * RAY_ANGLE)
        const y = Math.sin(i * RAY_ANGLE)
        const along = dx * x + dy * y
        return along > 0 && along <= reach * 2 && Math.abs(dx * y - dy * x) <= BUBBLE_RADIUS
      })) continue
    }
    bubble.chainId = source.chainId
    bubble.poppedBy = source.poppedBy
    bubble.popDelay = CHAIN_DELAY
  }
}

/** One fixed step of every bubble: chained bursts, escapes, old age, then
 *  movement. A bubble a chain has reached only waits for its turn: it cannot
 *  break open, burst by itself or drift away first. */
export function updateBubbles(world: World, dt: number): void {
  for (const bubble of [...world.bubbles]) {
    bubble.age += dt
    bubble.phaseTime += dt
    bubble.squash = Math.max(0, bubble.squash - dt * BUBBLE_SQUASH_RECOVERY)
    if (bubble.phase === 'popping') continue
    if (bubble.popDelay > 0) {
      bubble.popDelay -= dt
      if (bubble.popDelay <= 0) popBubble(world, bubble, bubble.chainId, bubble.poppedBy)
      continue
    }
    if (bubble.cargo.type === 'enemy') {
      bubble.trapped += dt
      if (bubble.trapped >= bubble.escapeAt) {
        escape(world, bubble)
        continue
      }
    } else if (bubble.age >= bubble.life) {
      popBubble(world, bubble, 0, -1)
      continue
    }
    if (bubble.rising) moveRising(world, bubble, dt)
    else if (bubble.phase === 'shot') moveShot(world, bubble, dt)
    else moveFloat(world, bubble, dt)
  }
  separate(world)
  world.bubbles = world.bubbles.filter(bubble => !(bubble.phase === 'popping' && bubble.phaseTime >= POP_TIME))
}

/** The pest inside broke free: the bubble is gone and the pest comes out angry. */
function escape(world: World, bubble: BubbleState): void {
  world.bubbles = world.bubbles.filter(candidate => candidate !== bubble)
  if (bubble.cargo.type !== 'enemy') return
  const enemyId = bubble.cargo.enemyId
  const enemy = world.enemies.find(candidate => candidate.id === enemyId)
  if (enemy && enemy.phase === 'trapped') releaseEnemy(world, enemy)
}

function toFloat(bubble: BubbleState): void {
  bubble.phase = 'float'
  bubble.phaseTime = 0
}

/** A shot slows evenly to a float over its shot time, and stops at a block.
 *  A fan bubble does the same along its angle. */
function moveShot(world: World, bubble: BubbleState, dt: number): void {
  if (bubble.phaseTime >= bubble.shotTime) {
    toFloat(bubble)
    return
  }
  const direction = bubble.vx < 0 ? -1 : 1
  if (bubble.shotAngle !== 0) {
    moveAngledShot(world, bubble, direction, dt)
    return
  }
  bubble.vx = direction * bubble.shotSpeed * Math.max(0, 1 - bubble.phaseTime / bubble.shotTime)
  const nextX = bubble.x + bubble.vx * dt
  if (world.terrain.circleBlocked(nextX, bubble.y, BUBBLE_RADIUS)) {
    bubble.vx = 0
    toFloat(bubble)
    return
  }
  bubble.x = nextX
}

/** A fan bubble slows like a level shot along its own angle; any block in its way ends the shot. */
function moveAngledShot(world: World, bubble: BubbleState, direction: number, dt: number): void {
  const speed = bubble.shotSpeed * Math.max(0, 1 - bubble.phaseTime / bubble.shotTime)
  bubble.vx = direction * speed * Math.cos(bubble.shotAngle)
  bubble.vy = -speed * Math.sin(bubble.shotAngle)
  const nextX = bubble.x + bubble.vx * dt
  const nextY = bubble.y + bubble.vy * dt
  if (shotStopsAt(world.terrain, nextX, nextY)) {
    bubble.vx = 0
    bubble.vy = 0
    toFloat(bubble)
    return
  }
  bubble.x = nextX
  bubble.y = nextY
}

/** Rising in from below the view: through everything, until it is in open
 *  air in the view (or at the view's top, where a floater leaves any block). */
function moveRising(world: World, bubble: BubbleState, dt: number): void {
  bubble.y -= RISING_BUBBLE_SPEED * dt
  const onScreen = bubble.y <= viewBottom(world) - BUBBLE_RADIUS
  if ((onScreen && !world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)) || bubble.y <= world.viewTop + BUBBLE_RADIUS) {
    bubble.rising = false
    bubble.vy = -FLOAT_RISE_SPEED
  }
}

/** Steer toward the current, one axis at a time so a block stops only the axis it blocks. */
function moveFloat(world: World, bubble: BubbleState, dt: number): void {
  const terrain = world.terrain
  if (bubble.y < BUBBLE_RADIUS) bubble.y = BUBBLE_RADIUS
  // A bubble caught inside a block (blown while a bee passed up through a
  // ledge) rises straight out of it before anything else; one already at the
  // top moves to the nearest open place.
  if (terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)) {
    bubble.vx = 0
    bubble.vy = -FLOAT_RISE_SPEED
    if (bubble.y > BUBBLE_RADIUS) {
      bubble.y = Math.max(BUBBLE_RADIUS, bubble.y - FLOAT_RISE_SPEED * dt)
    } else {
      const open = nearestOpening(world, bubble.x, bubble.y)
      if (open) {
        bubble.x = open.x
        bubble.y = open.y
      }
    }
    return
  }
  const want = bubbleCurrent(world, bubble.x, bubble.y)
  const steer = Math.min(1, FLOAT_STEER * dt)
  bubble.vx += (want.vx - bubble.vx) * steer
  bubble.vy += (want.vy - bubble.vy) * steer
  const nextX = bubble.x + bubble.vx * dt
  if (terrain.circleBlocked(nextX, bubble.y, BUBBLE_RADIUS)) bubble.vx = 0
  else bubble.x = nextX
  const nextY = bubble.y + bubble.vy * dt
  if (terrain.circleBlocked(bubble.x, nextY, BUBBLE_RADIUS)) bubble.vy = 0
  else bubble.y = nextY
}

/** The nearest place within UNSTICK_REACH where a bubble fits, searching
 *  outward ring by ring, straight down first. */
function nearestOpening(world: World, x: number, y: number): { x: number; y: number } | null {
  for (let reach = UNSTICK_STEP; reach <= UNSTICK_REACH; reach += UNSTICK_STEP) {
    for (let turn = 0; turn < UNSTICK_DIRECTIONS; turn++) {
      const angle = Math.PI / 2 + (turn * 2 * Math.PI) / UNSTICK_DIRECTIONS
      const candidateX = x + Math.cos(angle) * reach
      const candidateY = y + Math.sin(angle) * reach
      if (candidateY < BUBBLE_RADIUS) continue
      if (!world.terrain.circleBlocked(candidateX, candidateY, BUBBLE_RADIUS)) return { x: candidateX, y: candidateY }
    }
  }
  return null
}

/** Floating bubbles push each other apart, so a gathering clusters instead of
 *  stacking. One waiting on its chain stays where the chain found it. */
function separate(world: World): void {
  const floating = world.bubbles.filter(bubble => bubble.phase === 'float' && !bubble.rising && !(bubble.popDelay > 0))
  const touching = BUBBLE_RADIUS * 2
  for (let i = 0; i < floating.length; i++) {
    for (let j = i + 1; j < floating.length; j++) {
      const a = floating[i]
      const b = floating[j]
      let dx = b.x - a.x
      let dy = b.y - a.y
      let gap = Math.hypot(dx, dy)
      if (gap >= touching) continue
      if (gap < EPSILON) {
        dx = world.random.range(-1, 1)
        dy = world.random.range(-1, 1)
        gap = Math.hypot(dx, dy) || 1
      }
      const push = ((touching - gap) * BUBBLE_PUSH) / 2
      shift(world, a, (-dx / gap) * push, (-dy / gap) * push)
      shift(world, b, (dx / gap) * push, (dy / gap) * push)
    }
  }
}

/** A bee touching a floating bubble from the side pushes it `dx` along x;
 *  a block in the way stops it, and the bee catches it up. */
export function shoveBubble(world: World, bubble: BubbleState, dx: number): void {
  shift(world, bubble, dx, 0)
}

/** Move a bubble by (dx, dy), each axis only where no block is in the way. */
function shift(world: World, bubble: BubbleState, dx: number, dy: number): void {
  const terrain = world.terrain
  if (!terrain.circleBlocked(bubble.x + dx, bubble.y, BUBBLE_RADIUS)) bubble.x += dx
  if (!terrain.circleBlocked(bubble.x, bubble.y + dy, BUBBLE_RADIUS)) bubble.y += dy
}
