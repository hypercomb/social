// games/bubble/engine/player.ts
//
// THE BEES. Crisp arcade movement: full speed at once, a fixed-height jump
// with a little forgiveness at edges (coyote time) and before landing (jump
// buffer), a steerable fall, and a bubble blown on each press of blow. A bee
// that is hurt tumbles for DEATH_TIME, then comes back at its start blinking
// and safe for a moment, or is out of the game.
//
// What a bee can do beyond that:
//   • High jump (every bee, a switch): jump held past HIGH_JUMP_DELAY lifts
//     it higher. A tap or a short press rises exactly as a tap always has.
//   • Shoe: run held goes RUN_SPEED_FACTOR faster, on the ground and in the air.
//   • Wings: jump held in the air flies up at FLY_SPEED, never above the lid,
//     until its single Wings tank runs out.
//   • Umbrella: jump held while falling glides down at GLIDE_FALL_SPEED.
//   • A perk taken again climbs a stage for the round (the tables' _OF reads).
//   • The reed pipe: the range key switches the shots' reach.
//   • A goal climb's royal jelly: its holder's blow press sets it down.
//   • Trampolines: a bee that lands or walks on one springs off it at once.
//   • Wind pushes a bee in the air sideways (weather.ts says how hard); rain
//     that hits a flying or gliding bee stops both for a while.
//   • An orb spider's web slows a bee to WEB_SLOW and keeps it out of the
//     air for WEB_TIME. It never costs a life.
//   • A lost life takes the perks and where they came from, except on a level
//     that keeps them (Easy); every stage and the compass go at every level.

import type { Facing } from '../rounds/round-format.js'
import {
  BLOW_BUFFER, BLOW_COOLDOWN, BLOW_POSE_TIME, CARRY_ARC, COYOTE_TIME, DEATH_TIME, DIFFICULTY, EXTRA_LIFE_FIRST,
  FLY_LIFT, FLY_SPEED, FLY_STRIDE_OF, GLIDE_FALL_OF, GRAVITY, HIGH_JUMP_DELAY, HIGH_JUMP_GRAVITY, HIGH_JUMP_TIME,
  JUMP_BUFFER, JUMP_SPEED, LETTER_WORD, MAX_FALL_SPEED, MINT_COOLDOWN_OF, NECTAR_SPEED_OF, PLAYER_HEIGHT,
  PLAYER_WIDTH, RESPAWN_INVULNERABLE, RUN_SPEED_OF, START_LIVES, TILE, TRAMPOLINE_HELD_SPEED, TRAMPOLINE_SPEED,
  WALK_SPEED, WEB_SLOW, WEB_TIME, WING_TIME, WORLD_WIDTH,
} from './constants.js'
import { blowBubble, hasBubbleRoom } from './bubbles.js'
import { approach, boxBottom, boxCenterX, boxCenterY, boxStandingAt } from './geometry.js'
import { cycleRange } from './reed.js'
import type { BeeSettings, PlayerInput, PlayerSlot, PlayerState, World } from './types.js'
import { defaultBeeSettings, noPowers, noSkills, plainPerkStages } from './types.js'
import { windPushOn } from './weather.js'
import { climbRespawnSpot, emitEvent, holdsJar, perkOn, perkStageOf } from './world.js'

/** A new bee, not yet placed: full lives, no score, no letters. `settings`
 *  is kept by reference: the game passes its own object for the slot. */
export function createPlayer(slot: PlayerSlot, settings: BeeSettings = defaultBeeSettings()): PlayerState {
  return {
    slot,
    body: { x: 0, y: 0, w: PLAYER_WIDTH, h: PLAYER_HEIGHT },
    vx: 0,
    vy: 0,
    facing: slot === 0 ? 1 : -1,
    grounded: false,
    coyote: 0,
    jumpBuffer: 0,
    phase: 'playing',
    phaseTime: 0,
    invulnerable: 0,
    shield: 0,
    blowCooldown: 0,
    blowBuffer: 0,
    blowPose: 0,
    heldJump: false,
    heldBlow: false,
    powers: noPowers(),
    settings,
    jumpHeld: -1,
    running: false,
    flying: false,
    gliding: false,
    rainStun: 0,
    score: 0,
    lives: START_LIVES,
    letters: [...LETTER_WORD].map(() => false),
    nextExtraLife: EXTRA_LIFE_FIRST,
    stride: 0,
    carry: null,
    skills: noSkills(),
    strideCounted: 0,
    perkQueue: [],
    webbed: 0,
    perkSources: {},
    shieldNext: null,
    shieldFrom: null,
    wing: 0,
    wingCapacity: WING_TIME,
    honeyScore: 0,
    perkStages: plainPerkStages(),
    compass: null,
    rangeStop: 0,
    heldRange: false,
    trophyStep: 0,
    flourishRest: 0,
  }
}

/** What lasts only for the round: every perk's stage drops to 1 and the
 *  waggle compass is gone. The perks themselves stay. */
export function endRoundPowers(player: PlayerState): void {
  player.perkStages = plainPerkStages()
  player.compass = null
}

/** A bee carrying a goal climb's royal jelly sets it down where it is. */
function dropJar(world: World, player: PlayerState): void {
  const jar = world.climb?.jar
  if (!jar || jar.holder !== player.slot) return
  jar.holder = -1
  jar.droppedBy = player.slot
  jar.vy = 0
  jar.body.x = boxCenterX(player.body) - jar.body.w / 2
  jar.body.y = boxBottom(player.body) - jar.body.h
  emitEvent(world, { type: 'climb', phase: 'drop', player: player.slot, x: boxCenterX(jar.body), y: boxCenterY(jar.body), count: 0 })
}

/** A bee doing nothing special this step: no held jump, not running, flying
 *  or gliding, and not stunned by rain or stuck in a web. */
function settleMoves(player: PlayerState): void {
  player.jumpHeld = -1
  player.running = false
  player.flying = false
  player.gliding = false
  player.rainStun = 0
  player.webbed = 0
}

/** A web stuck to the bee: WEB_TIME of slow walking with no flying or
 *  gliding, and 'web-hit' where it is. It never costs a life. */
export function webPlayer(world: World, player: PlayerState): void {
  player.webbed = WEB_TIME
  player.flying = false
  player.gliding = false
  emitEvent(world, { type: 'web-hit', player: player.slot, x: boxCenterX(player.body), y: boxCenterY(player.body) })
}

/** Stand a bee at its start in the round, at rest, facing into the screen,
 *  its remaining fuel. A held key does not fire on arrival: jump and blow need
 *  a fresh press. A bee that is out stays out. Its perks stay until it loses
 *  a life. Their stages and the compass last only for the round (§1.123). */
export function placePlayerAtStart(world: World, player: PlayerState): void {
  const start = world.round.starts[player.slot]
  const centerX = (start.col + 1) * TILE
  const body = boxStandingAt(centerX, (start.row + 1) * TILE, PLAYER_WIDTH, PLAYER_HEIGHT)
  player.body.x = body.x
  player.body.y = body.y
  player.body.w = body.w
  player.body.h = body.h
  player.vx = 0
  player.vy = 0
  player.facing = centerX < WORLD_WIDTH / 2 ? 1 : -1
  player.grounded = world.terrain.standsOnBlock(player.body)
  player.coyote = 0
  player.jumpBuffer = 0
  player.blowBuffer = 0
  player.blowPose = 0
  player.heldJump = true
  player.heldBlow = true
  player.carry = null
  settleMoves(player)
  endRoundPowers(player)
  if (player.phase !== 'out') {
    player.phase = 'playing'
    player.phaseTime = 0
  }
}

/** The bee's sideways speed now: nectar, a running shoe and flying wings
 *  multiply, each by its stage; a web slows it to WEB_SLOW. */
export function playerWalkSpeed(player: PlayerState): number {
  return WALK_SPEED * NECTAR_SPEED_OF[perkStageOf(player, 'nectar')]
    * (player.running ? RUN_SPEED_OF[perkStageOf(player, 'shoe')] : 1)
    * (player.flying ? FLY_STRIDE_OF[perkStageOf(player, 'wings')] : 1)
    * (player.webbed > 0 ? WEB_SLOW : 1)
}

/** Can anything hurt this bee right now? */
export function playerCanBeHurt(player: PlayerState): boolean {
  return player.phase === 'playing' && player.invulnerable <= 0 && player.shield <= 0
}

/** The bee was hurt: it loses a life and starts to tumble, setting down any
 *  royal jelly it carries. Its stages and compass end at every level; its
 *  perks and where they came from go too, unless the level keeps perks (Easy).
 *  The range stop is left as it is: without the reed it reads as Normal. */
export function killPlayer(world: World, player: PlayerState): void {
  if (!playerCanBeHurt(player)) return
  endRoundPowers(player)
  dropJar(world, player)
  player.phase = 'dying'
  player.phaseTime = 0
  player.lives = Math.max(0, player.lives - 1)
  player.vx = 0
  player.vy = 0
  player.shield = 0
  player.blowPose = 0
  if (!DIFFICULTY[world.difficulty].keepsPerks) {
    player.powers = noPowers()
    player.perkSources = {}
    player.wing = 0
  }
  settleMoves(player)
  emitEvent(world, { type: 'death', player: player.slot, x: boxCenterX(player.body), y: boxCenterY(player.body) })
}

/** A tumbling bee is done: back at its start if it has lives left (in a goal
 *  climb, near its last foothold, clear of the tide), otherwise out. */
export function finishDying(world: World, player: PlayerState): void {
  if (player.phase !== 'dying') return
  if (player.lives > 0) {
    placePlayerAtStart(world, player)
    if (world.climb) {
      const spot = climbRespawnSpot(world, player.slot)
      player.body.x = spot.x - player.body.w / 2
      player.body.y = spot.y - player.body.h
      player.grounded = world.terrain.standsOnBlock(player.body)
    }
    player.invulnerable = RESPAWN_INVULNERABLE
    emitEvent(world, { type: 'respawn', player: player.slot })
  } else {
    player.phase = 'out'
    player.phaseTime = 0
  }
}

/** Float a carried bee along its way to the next round; `progress` runs 0 to 1. */
export function carryPlayer(player: PlayerState, progress: number): void {
  const carry = player.carry
  if (!carry) return
  const t = Math.min(1, Math.max(0, progress))
  player.body.x = carry.fromX + (carry.toX - carry.fromX) * t
  player.body.y = carry.fromY + (carry.toY - carry.fromY) * t - Math.sin(t * Math.PI) * CARRY_ARC
}

/** Is a held jump in its lift now? Only after HIGH_JUMP_DELAY, so a tap or a
 *  short press rises exactly as a tap always has, and only for HIGH_JUMP_TIME. */
function lifted(player: PlayerState): boolean {
  return player.settings.switches['high-jump']
    && player.jumpHeld > HIGH_JUMP_DELAY
    && player.jumpHeld <= HIGH_JUMP_DELAY + HIGH_JUMP_TIME
}

/** This step's change of vertical speed. Jump held in the air flies with
 *  wings (never above the lid: a bee that came in over it after a pit falls
 *  back first; never with an empty tank, or holding the royal jelly) or, falling,
 *  glides with the umbrella; wings win. Rain that hit the bee, or a web,
 *  stops both until it runs out. Otherwise gravity pulls, more gently during
 *  a high jump's lift. 'fly' and 'glide' mark the step each begins. */
function moveVertically(world: World, player: PlayerState, input: PlayerInput, dt: number): void {
  const wasFlying = player.flying
  const wasGliding = player.gliding
  const holding = input.jump && !player.grounded && player.rainStun <= 0 && player.webbed <= 0
  player.flying = holding && player.wing > 0 && player.body.y >= 0 && player.vy >= -FLY_SPEED
    && perkOn(player, 'wings') && !holdsJar(world, player.slot)
  player.gliding = holding && !player.flying && player.vy > 0 && perkOn(player, 'umbrella')
  if (player.flying) player.vy = approach(player.vy, -FLY_SPEED, FLY_LIFT * dt)
  else if (player.gliding) player.vy = approach(player.vy, GLIDE_FALL_OF[perkStageOf(player, 'umbrella')], GRAVITY * dt)
  else player.vy = Math.min(MAX_FALL_SPEED, player.vy + (lifted(player) ? HIGH_JUMP_GRAVITY : GRAVITY) * dt)
  if (player.flying && !wasFlying) emitEvent(world, { type: 'fly', player: player.slot })
  if (player.gliding && !wasGliding) emitEvent(world, { type: 'glide', player: player.slot })
  tendWings(world, player, dt)
}

/** Spend fuel only during powered flight; an empty tank removes Wings. */
function tendWings(world: World, player: PlayerState, dt: number): void {
  if (!player.flying) return
  player.wing = Math.max(0, player.wing - dt / player.wingCapacity)
  if (player.wing > Number.EPSILON) return
  player.wing = 0
  player.flying = false
  player.powers.wings = false
  player.perkStages.wings = 1
  delete player.perkSources.wings
  emitEvent(world, { type: 'wing', player: player.slot })
}

/** A bee that comes down on a trampoline springs off it at once, higher with
 *  jump held. The bounce has no high-jump lift, and it ends a flight or a glide. */
function bounceOnTrampoline(world: World, player: PlayerState, input: PlayerInput): void {
  player.vy = -(input.jump ? TRAMPOLINE_HELD_SPEED : TRAMPOLINE_SPEED)
  player.grounded = false
  player.coyote = 0
  player.jumpHeld = -1
  player.flying = false
  player.gliding = false
  emitEvent(world, { type: 'trampoline', player: player.slot, x: boxCenterX(player.body), y: boxBottom(player.body) })
}

/** One fixed step of a bee under its controls. */
export function updatePlayer(world: World, player: PlayerState, input: PlayerInput, dt: number): void {
  player.phaseTime += dt
  if (player.phase === 'out' || player.phase === 'carried') return
  if (player.phase === 'dying') {
    if (player.phaseTime >= DEATH_TIME) finishDying(world, player)
    return
  }

  player.invulnerable = Math.max(0, player.invulnerable - dt)
  player.shield = Math.max(0, player.shield - dt)
  player.blowCooldown = Math.max(0, player.blowCooldown - dt)
  player.blowBuffer = Math.max(0, player.blowBuffer - dt)
  player.blowPose = Math.max(0, player.blowPose - dt)
  player.coyote = Math.max(0, player.coyote - dt)
  player.jumpBuffer = Math.max(0, player.jumpBuffer - dt)
  player.rainStun = Math.max(0, player.rainStun - dt)
  player.webbed = Math.max(0, player.webbed - dt)

  const jumpPressed = input.jump && !player.heldJump
  const blowPressed = input.blow && !player.heldBlow
  // From mint II a held blow repeats, only into free room.
  const blowRepeats = input.blow && player.heldBlow && perkStageOf(player, 'mint') >= 2 && hasBubbleRoom(world)
  const rangePressed = input.range === true && !player.heldRange
  player.heldJump = input.jump
  player.heldBlow = input.blow
  player.heldRange = input.range === true
  if (rangePressed) cycleRange(world, player)

  const terrain = world.terrain
  const direction = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  if (direction !== 0) player.facing = direction as Facing
  player.running = direction !== 0 && input.run === true && perkOn(player, 'shoe')
  player.vx = direction * playerWalkSpeed(player) + windPushOn(world, player)
  const blocked = terrain.moveX(player.body, player.vx * dt)
  if (player.grounded && direction !== 0 && !blocked) player.stride += Math.abs(player.vx * dt)

  if (jumpPressed) player.jumpBuffer = JUMP_BUFFER
  if (player.jumpBuffer > 0 && (player.grounded || player.coyote > 0)) {
    player.vy = -JUMP_SPEED
    player.grounded = false
    player.coyote = 0
    player.jumpBuffer = 0
    player.jumpHeld = 0
    emitEvent(world, { type: 'jump', player: player.slot })
  } else if (player.jumpHeld >= 0) {
    // The hold counts only while jump stays down on the way up.
    player.jumpHeld = input.jump && player.vy < 0 ? player.jumpHeld + dt : -1
  }

  const wasGrounded = player.grounded
  moveVertically(world, player, input, dt)
  const move = terrain.moveY(player.body, player.vy * dt)
  if (move.bumped) player.vy = 0
  if (move.landed && terrain.standsOnTrampoline(player.body)) {
    bounceOnTrampoline(world, player, input)
  } else if (move.landed) {
    player.vy = 0
    player.grounded = true
    player.flying = false
    player.gliding = false
  } else {
    player.grounded = false
    if (wasGrounded && player.vy >= 0) player.coyote = COYOTE_TIME
  }
  terrain.wrap(player.body)

  if (holdsJar(world, player.slot)) {
    // The jelly's holder blows no bubble: a press sets the jelly down.
    if (blowPressed) dropJar(world, player)
    return
  }
  if (blowPressed) player.blowBuffer = BLOW_BUFFER
  if ((player.blowBuffer > 0 || blowRepeats) && player.blowCooldown <= 0) {
    blowBubble(world, player, player.blowBuffer > 0)
    player.blowBuffer = 0
    player.blowCooldown = BLOW_COOLDOWN * MINT_COOLDOWN_OF[perkStageOf(player, 'mint')]
    player.blowPose = BLOW_POSE_TIME
  }
}
