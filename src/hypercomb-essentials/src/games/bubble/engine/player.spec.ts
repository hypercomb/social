// games/bubble/engine/player.spec.ts

import { afterEach, describe, expect, it, vi } from 'vitest'
import { arenaRound, arenaWorld, held } from './arena.test.js'
import { JUMP_ROWS, ROUND_ROWS } from '../rounds/round-format.js'
import {
  BLOW_COOLDOWN, DEATH_TIME, FLY_SPEED, GLIDE_FALL_SPEED, GRAVITY, HIGH_JUMP_DELAY, HIGH_JUMP_GRAVITY, HIGH_JUMP_RISE, HIGH_JUMP_TIME,
  JUMP_SPEED, MAX_FALL_SPEED, MINT_COOLDOWN_FACTOR, NECTAR_SPEED_FACTOR, PERK_STAGES, RAIN_KNOCK, RAIN_STUN, RANGE_STOPS,
  RESPAWN_INVULNERABLE, RUN_SPEED_FACTOR, STEP, TILE, TRAMPOLINE_HELD_SPEED, TRAMPOLINE_SPEED, WALK_SPEED, WEB_SLOW,
  WEB_TIME, WING_TIME, WING_TIME_OF,
  WORLD_HEIGHT,
} from './constants.js'
import { createEnemy } from './enemies.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { shotRangeFactor } from './items.js'
import { grantPassive } from './passives.js'
import {
  carryPlayer, createPlayer, killPlayer, placePlayerAtStart, playerCanBeHurt, playerWalkSpeed, updatePlayer, webPlayer,
} from './player.js'
import type { Difficulty, GameEvent, PlayerInput, PlayerState, World } from './types.js'
import { defaultBeeSettings, noPowers, plainPerkStages } from './types.js'
import { giveWings, rangeStopOf } from './world.js'

// The wind's push is weather.ts's to work out; here it is whatever a spec
// sets, and still air (0) everywhere else.
const wind = vi.hoisted(() => ({ push: 0 }))
vi.mock('./weather.js', async importOriginal => ({
  ...await importOriginal<typeof import('./weather.js')>(),
  windPushOn: () => wind.push,
}))

const FLOOR_TOP = 25 * TILE

function feet(player: PlayerState): number {
  return player.body.y + player.body.h
}

function run(world: World, player: PlayerState, input: PlayerInput, steps: number): void {
  for (let i = 0; i < steps; i++) updatePlayer(world, player, input, STEP)
}

function count(world: World, type: GameEvent['type']): number {
  return world.events.filter(event => event.type === type).length
}

/** Long enough to rise as high as a held jump goes and land again. */
const JUMP_HOLD_STEPS = 120

/** Jump from where the bee stands, jump held for `hold` steps; how far the
 *  feet rose before the bee came down again. */
function jumpRise(world: World, player: PlayerState, hold: number): number {
  const ground = feet(player)
  let highest = ground
  for (let i = 0; i < JUMP_HOLD_STEPS; i++) {
    updatePlayer(world, player, held({ jump: i < hold }), STEP)
    highest = Math.min(highest, feet(player))
  }
  expect(feet(player)).toBe(ground)
  return ground - highest
}

/** Put the bee in the air with its feet at `feetY`, centred on x, still. */
function hangAt(player: PlayerState, x: number, feetY: number, vy = 0): void {
  player.body.x = x - player.body.w / 2
  player.body.y = feetY - player.body.h
  player.vx = 0
  player.vy = vy
  player.grounded = false
  player.coyote = 0
}

/** The change in vertical speed of each step of a jump from the floor, jump held for `hold` steps. */
function speedChanges(world: World, player: PlayerState, hold: number, steps: number): number[] {
  const changes: number[] = []
  let before = -JUMP_SPEED
  for (let i = 0; i < steps; i++) {
    updatePlayer(world, player, held({ jump: i < hold }), STEP)
    changes.push(player.vy - before)
    before = player.vy
  }
  return changes
}

/** A floor whose columns 10 to 12 are trampolines. */
const TRAMPOLINE_FLOOR = '##########^^^###################'
/** The middle of the trampolines. */
const TRAMPOLINE_X = 11.5 * TILE

describe('a bee at its start', () => {
  it('stands on the floor at its marker, facing into the screen', () => {
    const { players: [bee] } = arenaWorld()
    expect(boxCenterX(bee.body)).toBe(5 * TILE)
    expect(feet(bee)).toBe(FLOOR_TOP)
    expect(bee.grounded).toBe(true)
    expect(bee.facing).toBe(1)
    expect(bee.phase).toBe('playing')
  })

  it('the blue bee mirrors the yellow one and faces the other way', () => {
    const { players: [yellow, blue] } = arenaWorld(arenaRound(), 2)
    expect(boxCenterX(blue.body)).toBe(32 * TILE - boxCenterX(yellow.body))
    expect(blue.facing).toBe(-1)
  })
})

describe('walking', () => {
  it('moves at full speed at once and stays on the floor', () => {
    const { world, players: [bee] } = arenaWorld()
    const start = boxCenterX(bee.body)
    run(world, bee, held({ right: true }), 60)
    expect(boxCenterX(bee.body) - start).toBeCloseTo(WALK_SPEED, 3)
    expect(feet(bee)).toBe(FLOOR_TOP)
    expect(bee.stride).toBeGreaterThan(80)
  })

  it('turns to face the way it walks', () => {
    const { world, players: [bee] } = arenaWorld()
    run(world, bee, held({ left: true }), 1)
    expect(bee.facing).toBe(-1)
  })

  it('nectar makes it faster', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.nectar = true
    expect(playerWalkSpeed(bee)).toBeCloseTo(WALK_SPEED * NECTAR_SPEED_FACTOR)
    const start = boxCenterX(bee.body)
    run(world, bee, held({ right: true }), 60)
    expect(boxCenterX(bee.body) - start).toBeCloseTo(WALK_SPEED * NECTAR_SPEED_FACTOR, 3)
  })

  it('stops at a wall', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 24: '...1....#.....................' }))
    run(world, bee, held({ right: true }), 120)
    expect(bee.body.x + bee.body.w).toBeLessThanOrEqual(9 * TILE + 0.001)
    expect(bee.body.x + bee.body.w).toBeGreaterThan(9 * TILE - 1)
  })
})

describe('jumping', () => {
  it('with the high jump switched off, a held jump rises a fixed height — enough for a ledge four rows up, not five — and lands again', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.settings.switches['high-jump'] = false
    let highest = feet(bee)
    run(world, bee, held({ jump: true }), 1)
    expect(count(world, 'jump')).toBe(1)
    for (let i = 0; i < 90; i++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      highest = Math.min(highest, feet(bee))
    }
    const rise = FLOOR_TOP - highest
    expect(rise).toBeGreaterThan(JUMP_ROWS * TILE)
    expect(rise).toBeLessThan((JUMP_ROWS + 1) * TILE)
    expect(feet(bee)).toBe(FLOOR_TOP)
    expect(bee.grounded).toBe(true)
    // Held through the landing: no second jump without a fresh press.
    expect(count(world, 'jump')).toBe(1)
  })

  it('a tap, or a press of up to seven steps, rises exactly as high as a jump with the high jump switched off', () => {
    const off = arenaWorld()
    off.players[0].settings.switches['high-jump'] = false
    const plain = jumpRise(off.world, off.players[0], JUMP_HOLD_STEPS)
    expect(plain).toBeGreaterThan(JUMP_ROWS * TILE)
    expect(plain).toBeLessThan((JUMP_ROWS + 1) * TILE)
    for (const hold of [1, 2, 4, 7]) {
      const { world, players: [bee] } = arenaWorld()
      expect(jumpRise(world, bee, hold), `${hold} steps`).toBe(plain)
    }
  })

  it('a press just before landing jumps on landing', () => {
    const { world, players: [bee] } = arenaWorld()
    run(world, bee, held({ jump: true }), 1)
    run(world, bee, held(), 1)
    let pressed = false
    for (let i = 0; i < 120 && !pressed; i++) {
      const falling = bee.vy > 0 && FLOOR_TOP - feet(bee) < 10
      updatePlayer(world, bee, held({ jump: falling }), STEP)
      pressed = falling
    }
    expect(pressed).toBe(true)
    run(world, bee, held({ jump: true }), 6)
    expect(count(world, 'jump')).toBe(2)
    expect(feet(bee)).toBeLessThan(FLOOR_TOP)
  })

  it('a press just after walking off an edge still jumps', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({
      19: '...1..........................',
      20: '##########....................',
    }))
    expect(feet(bee)).toBe(20 * TILE)
    let steps = 0
    while (bee.grounded && steps++ < 300) updatePlayer(world, bee, held({ right: true }), STEP)
    expect(bee.grounded).toBe(false)
    run(world, bee, held({ right: true }), 2)
    updatePlayer(world, bee, held({ right: true, jump: true }), STEP)
    expect(count(world, 'jump')).toBe(1)
    expect(bee.vy).toBeLessThan(0)
  })

  it('passes up through a ledge and lands on top of it', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 21: '==============================' }))
    run(world, bee, held({ jump: true }), 1)
    run(world, bee, held(), 90)
    expect(feet(bee)).toBe(21 * TILE)
    expect(bee.grounded).toBe(true)
  })

  it('bumps its head on a solid block', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 22: '##############################' }))
    run(world, bee, held({ jump: true }), 1)
    let highest = feet(bee)
    for (let i = 0; i < 60; i++) {
      updatePlayer(world, bee, held(), STEP)
      highest = Math.min(highest, feet(bee))
    }
    expect(bee.body.y).toBeGreaterThanOrEqual(23 * TILE - 0.001)
    expect(highest - bee.body.h).toBeGreaterThanOrEqual(23 * TILE - 0.001)
  })

  it('falls through a gap in the floor and comes back in at the top', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 25: '##########....##################' }))
    let wrapped = false
    let previous = bee.body.y
    for (let i = 0; i < 400 && !wrapped; i++) {
      updatePlayer(world, bee, held({ right: true }), STEP)
      wrapped = previous > WORLD_HEIGHT - TILE && bee.body.y < TILE
      previous = bee.body.y
    }
    expect(wrapped).toBe(true)
  })
})

describe('blowing', () => {
  it('a press blows one bubble ahead of the bee; holding blows no more', () => {
    const { world, players: [bee] } = arenaWorld()
    run(world, bee, held({ blow: true }), 60)
    expect(world.bubbles).toHaveLength(1)
    const [bubble] = world.bubbles
    expect(bubble.x).toBeGreaterThan(boxCenterX(bee.body))
    expect(bubble.vx).toBeGreaterThan(0)
    expect(bubble.owner).toBe(0)
    expect(count(world, 'blow')).toBe(1)
  })

  it('presses come no faster than the cooldown; a press near its end is kept', () => {
    const { world, players: [bee] } = arenaWorld()
    const tap = (): void => {
      updatePlayer(world, bee, held({ blow: true }), STEP)
      updatePlayer(world, bee, held(), STEP)
    }
    tap()
    expect(world.bubbles).toHaveLength(1)
    // 0.1 s later: inside the cooldown and too early to be kept.
    run(world, bee, held(), 4)
    tap()
    run(world, bee, held(), 30)
    expect(world.bubbles).toHaveLength(1)
    // The cooldown is over: a press blows at once. A second press about
    // 0.05 s before the next cooldown ends is kept and fires when it does.
    tap()
    expect(world.bubbles).toHaveLength(2)
    run(world, bee, held(), Math.ceil((BLOW_COOLDOWN - 0.06) * 60) - 2)
    tap()
    expect(world.bubbles).toHaveLength(2)
    run(world, bee, held(), 10)
    expect(world.bubbles).toHaveLength(3)
  })

  it('mint shortens the cooldown', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.mint = true
    updatePlayer(world, bee, held({ blow: true }), STEP)
    expect(bee.blowCooldown).toBeCloseTo(BLOW_COOLDOWN * MINT_COOLDOWN_FACTOR)
  })
})

describe('being hurt', () => {
  it('a hurt bee loses a life, tumbles, and comes back at its start blinking', () => {
    const { world, players: [bee] } = arenaWorld()
    run(world, bee, held({ right: true }), 30)
    killPlayer(world, bee)
    expect(bee.phase).toBe('dying')
    expect(bee.lives).toBe(2)
    expect(count(world, 'death')).toBe(1)
    run(world, bee, held({ right: true }), Math.floor(DEATH_TIME * 60) - 1)
    expect(bee.phase).toBe('dying')
    run(world, bee, held(), 2)
    expect(bee.phase).toBe('playing')
    expect(boxCenterX(bee.body)).toBe(5 * TILE)
    expect(bee.invulnerable).toBeGreaterThan(RESPAWN_INVULNERABLE - 0.1)
    expect(count(world, 'respawn')).toBe(1)
    expect(playerCanBeHurt(bee)).toBe(false)
    killPlayer(world, bee)
    expect(bee.phase).toBe('playing')
    expect(bee.lives).toBe(2)
  })

  it('the last life ends with the bee out', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.lives = 1
    killPlayer(world, bee)
    run(world, bee, held(), Math.ceil(DEATH_TIME * 60) + 1)
    expect(bee.phase).toBe('out')
    expect(bee.lives).toBe(0)
    run(world, bee, held({ right: true, jump: true, blow: true }), 30)
    expect(world.bubbles).toHaveLength(0)
  })

  it('the wax shield keeps the bee safe and powers are lost with a life', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.shield = 3
    expect(playerCanBeHurt(bee)).toBe(false)
    killPlayer(world, bee)
    expect(bee.phase).toBe('playing')
    bee.shield = 0
    bee.powers = { nectar: true, shoe: true, wings: true, umbrella: true, clover: true, mint: true, thistle: true, rose: true, 'reed-pipe': true }
    killPlayer(world, bee)
    expect(bee.powers).toEqual(noPowers())
  })

  it('a hurt bee lets go of every move: no held jump, running, flying, gliding or rain stun', () => {
    const { world, players: [bee] } = arenaWorld()
    Object.assign(bee, { jumpHeld: 0.2, running: true, flying: true, gliding: true, rainStun: 1 })
    killPlayer(world, bee)
    expect([bee.jumpHeld, bee.running, bee.flying, bee.gliding, bee.rainStun]).toEqual([-1, false, false, false, 0])
  })
})

describe('the settings and perks of a bee', () => {
  it('starts with no perks, every switch on and the usual bubble distance', () => {
    const player = createPlayer(0)
    expect(player.powers).toEqual(noPowers())
    expect(player.settings).toEqual(defaultBeeSettings())
    expect(Object.values(player.settings.switches).every(Boolean)).toBe(true)
    expect(player.settings.shotDistance).toBe(1)
    expect([player.jumpHeld, player.running, player.flying, player.gliding, player.rainStun]).toEqual([-1, false, false, false, 0])
  })

  it('keeps the settings it is given, not a copy', () => {
    const settings = defaultBeeSettings()
    const player = createPlayer(1, settings)
    expect(player.settings).toBe(settings)
    settings.switches.nectar = false
    expect(player.settings.switches.nectar).toBe(false)
  })

  it('keeps its perks at a new start, and settles its moves', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.clover = true
    giveWings(bee)
    bee.jumpHeld = 0.2
    bee.running = true
    bee.flying = true
    bee.gliding = true
    bee.rainStun = 1
    placePlayerAtStart(world, bee)
    expect([bee.powers.clover, bee.powers.wings]).toEqual([true, true])
    expect([bee.jumpHeld, bee.running, bee.flying, bee.gliding, bee.rainStun]).toEqual([-1, false, false, false, 0])
  })

  it('walks at its usual pace with nectar switched off', () => {
    const { players: [bee] } = arenaWorld()
    bee.powers.nectar = true
    expect(playerWalkSpeed(bee)).toBe(WALK_SPEED * NECTAR_SPEED_FACTOR)
    bee.settings.switches.nectar = false
    expect(playerWalkSpeed(bee)).toBe(WALK_SPEED)
  })
})

describe('the high jump', () => {
  it('jump held all the way lifts a bee six rows (at least 96, under 112) and it lands again', () => {
    const { world, players: [bee] } = arenaWorld()
    const rise = jumpRise(world, bee, JUMP_HOLD_STEPS)
    expect(rise).toBeGreaterThanOrEqual(6 * TILE)
    expect(rise).toBeLessThan(7 * TILE)
    expect(bee.jumpHeld).toBe(-1)
  })

  it('the full held jump rises less than HIGH_JUMP_RISE, the hornet\'s floor', () => {
    const { world, players: [bee] } = arenaWorld()
    expect(jumpRise(world, bee, JUMP_HOLD_STEPS)).toBeLessThan(HIGH_JUMP_RISE)
  })

  it('a press of eight steps already rises higher than a tap', () => {
    const tap = arenaWorld()
    const press = arenaWorld()
    expect(jumpRise(press.world, press.players[0], 8)).toBeGreaterThan(jumpRise(tap.world, tap.players[0], 1))
  })

  it('the lift waits HIGH_JUMP_DELAY, then pulls at HIGH_JUMP_GRAVITY for HIGH_JUMP_TIME', () => {
    const { world, players: [bee] } = arenaWorld()
    const changes = speedChanges(world, bee, JUMP_HOLD_STEPS, 40)
    const liftedSteps = changes.flatMap((change, i) => Math.abs(change - HIGH_JUMP_GRAVITY * STEP) < 1e-9 ? [i] : [])
    expect(liftedSteps).toHaveLength(Math.round(HIGH_JUMP_TIME / STEP))
    // Steps 0..n-1 of the hold count n-1 steps of it; the first one past the delay lifts.
    expect(liftedSteps[0]).toBe(Math.floor(HIGH_JUMP_DELAY / STEP) + 1)
    for (let i = 0; i < liftedSteps[0]; i++) expect(changes[i]).toBeCloseTo(GRAVITY * STEP, 9)
  })

  it('letting go ends the lift that step', () => {
    const { world, players: [bee] } = arenaWorld()
    const changes = speedChanges(world, bee, 12, 14)
    expect(changes[11]).toBeCloseTo(HIGH_JUMP_GRAVITY * STEP, 9)
    expect(changes[12]).toBeCloseTo(GRAVITY * STEP, 9)
    expect(bee.jumpHeld).toBe(-1)
  })

  it('counts the hold from the take-off, only while jump stays down on the way up', () => {
    const { world, players: [bee] } = arenaWorld()
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(bee.jumpHeld).toBe(0)
    run(world, bee, held({ jump: true }), 3)
    expect(bee.jumpHeld).toBeCloseTo(3 * STEP, 9)
    updatePlayer(world, bee, held(), STEP)
    expect(bee.jumpHeld).toBe(-1)
    // Pressed again in the air it does not start over: only a take-off does.
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(bee.jumpHeld).toBe(-1)
  })
})

describe('running with the shoe', () => {
  it('run held with the shoe goes WALK_SPEED × RUN_SPEED_FACTOR', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.shoe = true
    const start = boxCenterX(bee.body)
    run(world, bee, held({ right: true, run: true }), 60)
    expect(bee.running).toBe(true)
    expect(boxCenterX(bee.body) - start).toBeCloseTo(WALK_SPEED * RUN_SPEED_FACTOR, 3)
    expect(feet(bee)).toBe(FLOOR_TOP)
  })

  it('nectar and the shoe multiply', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.shoe = true
    bee.powers.nectar = true
    updatePlayer(world, bee, held({ left: true, run: true }), STEP)
    expect(playerWalkSpeed(bee)).toBeCloseTo(WALK_SPEED * NECTAR_SPEED_FACTOR * RUN_SPEED_FACTOR)
    expect(bee.vx).toBeCloseTo(-WALK_SPEED * NECTAR_SPEED_FACTOR * RUN_SPEED_FACTOR)
  })

  it('it runs in the air too', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.shoe = true
    run(world, bee, held({ right: true, run: true, jump: true }), 10)
    expect(bee.grounded).toBe(false)
    expect(bee.running).toBe(true)
    expect(bee.vx).toBeCloseTo(WALK_SPEED * RUN_SPEED_FACTOR)
  })

  it('without the shoe, or with it switched off, run held walks', () => {
    const without = arenaWorld()
    updatePlayer(without.world, without.players[0], held({ right: true, run: true }), STEP)
    expect([without.players[0].running, without.players[0].vx]).toEqual([false, WALK_SPEED])

    const switchedOff = arenaWorld()
    switchedOff.players[0].powers.shoe = true
    switchedOff.players[0].settings.switches.shoe = false
    updatePlayer(switchedOff.world, switchedOff.players[0], held({ right: true, run: true }), STEP)
    expect([switchedOff.players[0].running, switchedOff.players[0].vx]).toEqual([false, WALK_SPEED])
  })

  it('a bee standing still with run held is not running', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.shoe = true
    updatePlayer(world, bee, held({ run: true }), STEP)
    expect(bee.running).toBe(false)
    expect(bee.vx).toBe(0)
  })

  it('the shoe is lost with a life', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.shoe = true
    killPlayer(world, bee)
    run(world, bee, held(), Math.ceil(DEATH_TIME / STEP) + 1)
    expect(bee.phase).toBe('playing')
    updatePlayer(world, bee, held({ right: true, run: true }), STEP)
    expect([bee.running, bee.vx]).toEqual([false, WALK_SPEED])
  })
})

describe('flying with wings', () => {
  it('a held jump climbs at FLY_SPEED once its rise has slowed to it, with one fly event', () => {
    const { world, players: [bee] } = arenaWorld()
    giveWings(bee)
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(bee.flying).toBe(false)
    let steps = 1
    while (!bee.flying && steps++ < 60) updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(bee.flying).toBe(true)
    expect(count(world, 'fly')).toBe(1)
    run(world, bee, held({ jump: true }), 20)
    const before = feet(bee)
    run(world, bee, held({ jump: true }), 60)
    expect(bee.vy).toBe(-FLY_SPEED)
    expect(before - feet(bee)).toBeCloseTo(FLY_SPEED, 6)
    expect(count(world, 'fly')).toBe(1)
  })

  it('a falling bee holding jump turns upward within 0.3 s', () => {
    const { world, players: [bee] } = arenaWorld()
    giveWings(bee)
    hangAt(bee, 200, 10 * TILE, MAX_FALL_SPEED)
    const turn = Math.round(0.3 / STEP)
    run(world, bee, held({ jump: true }), turn - 1)
    expect(bee.vy).toBeLessThan(0)
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(bee.vy).toBeCloseTo(-FLY_SPEED, 9)
    expect(bee.flying).toBe(true)
    expect(count(world, 'fly')).toBe(1)
  })

  it('the lid stops it, and it flies until its bar runs out', () => {
    // On a ledge at row 8, a full bar's climb passes the lid.
    const { world, players: [bee] } = arenaWorld(arenaRound({ 7: `${'.'.repeat(9)}1${'.'.repeat(20)}`, 8: `${'.'.repeat(6)}${'='.repeat(8)}${'.'.repeat(16)}` }))
    giveWings(bee)
    expect(feet(bee)).toBe(8 * TILE)
    let highest = bee.body.y
    let flewAt = -1
    let spentAt = -1
    for (let i = 0; i < 900; i++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.body.y, `step ${i}`).toBeGreaterThanOrEqual(0)
      highest = Math.min(highest, bee.body.y)
      if (flewAt < 0 && count(world, 'fly') === 1) flewAt = i
      if (spentAt < 0 && count(world, 'wing') === 1) spentAt = i
      if (spentAt >= 0) expect(bee.flying, `step ${i}`).toBe(false)
    }
    expect(highest).toBe(0)
    expect(count(world, 'fly')).toBe(1)
    expect(count(world, 'wing')).toBe(1)
    const flown = spentAt - flewAt + 1
    expect(flown).toBeGreaterThan(Math.ceil(WING_TIME / STEP) - 2)
    expect(flown).toBeLessThanOrEqual(Math.ceil(WING_TIME / STEP) + 1)
    expect(feet(bee)).toBe(8 * TILE)
    expect(bee.grounded).toBe(true)
    expect(bee.powers.wings).toBe(false)
  })

  it('each new hold in the air is a new flight', () => {
    const { world, players: [bee] } = arenaWorld()
    giveWings(bee)
    run(world, bee, held({ jump: true }), 60)
    run(world, bee, held(), 10)
    expect(bee.flying).toBe(false)
    run(world, bee, held({ jump: true }), 10)
    expect(bee.flying).toBe(true)
    expect(count(world, 'fly')).toBe(2)
  })

  it('a winged bee standing at a new start with jump still held does not fly until a fresh press', () => {
    const { world, players: [bee] } = arenaWorld()
    giveWings(bee)
    placePlayerAtStart(world, bee)
    for (let i = 0; i < 30; i++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect([bee.grounded, bee.flying], `step ${i}`).toEqual([true, false])
    }
    expect(count(world, 'fly')).toBe(0)
  })

  it('a flying bee that comes down onto the floor lands, and is no longer flying', () => {
    const { world, players: [bee] } = arenaWorld()
    giveWings(bee)
    hangAt(bee, 200, FLOOR_TOP - 1, MAX_FALL_SPEED)
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(count(world, 'fly')).toBe(1)
    expect([bee.grounded, bee.flying]).toEqual([true, false])
  })

  it('without wings, or with them switched off, a held jump does not fly', () => {
    for (const [power, switched] of [[false, true], [true, false]]) {
      const { world, players: [bee] } = arenaWorld()
      bee.powers.wings = power
      bee.settings.switches.wings = switched
      let flew = false
      for (let i = 0; i < JUMP_HOLD_STEPS; i++) {
        updatePlayer(world, bee, held({ jump: true }), STEP)
        flew ||= bee.flying
      }
      expect(flew).toBe(false)
      expect(bee.grounded).toBe(true)
      expect(count(world, 'fly')).toBe(0)
    }
  })

  it('a bee that fell through a pit and came in over the top falls back in before it can fly, then never flies over the lid', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 25: '##########....##################' }))
    giveWings(bee)
    let previous = bee.body.y
    let wrapped = false
    for (let i = 0; i < 400 && !wrapped; i++) {
      updatePlayer(world, bee, held({ right: true }), STEP)
      wrapped = previous > WORLD_HEIGHT - TILE && bee.body.y < 0
      previous = bee.body.y
    }
    expect(wrapped).toBe(true)
    let stepsAbove = 0
    while (bee.body.y < 0 && stepsAbove++ < 60) {
      const speed = bee.vy
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.flying).toBe(false)
      expect(bee.vy).toBeGreaterThanOrEqual(speed)
    }
    expect(bee.body.y).toBeGreaterThanOrEqual(0)
    for (let i = 0; i < 120; i++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.body.y).toBeGreaterThanOrEqual(0)
    }
    expect(bee.flying).toBe(true)
    expect(bee.body.y).toBe(0)
  })
})

describe('gliding with the umbrella', () => {
  it('a fall with jump held is no faster than GLIDE_FALL_SPEED, one glide event, and the landing ends it', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.umbrella = true
    hangAt(bee, 200, 6 * TILE)
    let fastest = 0
    for (let i = 0; i < 600 && !bee.grounded; i++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      fastest = Math.max(fastest, bee.vy)
      if (!bee.grounded && i > 0) expect(bee.gliding).toBe(true)
    }
    expect(bee.grounded).toBe(true)
    expect(fastest).toBe(GLIDE_FALL_SPEED)
    expect(bee.gliding).toBe(false)
    expect(count(world, 'glide')).toBe(1)
  })

  it('opened in a fast fall, it slows the fall by one gravity a step', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.umbrella = true
    hangAt(bee, 200, 6 * TILE, MAX_FALL_SPEED)
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(bee.vy).toBeCloseTo(MAX_FALL_SPEED - GRAVITY * STEP, 9)
  })

  it('does not open on the way up', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.umbrella = true
    for (let i = 0; i < 20; i++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.vy).toBeLessThan(0)
      expect(bee.gliding).toBe(false)
    }
  })

  it('wings switched on win; with wings switched off the bee glides', () => {
    const { world, players: [bee] } = arenaWorld()
    giveWings(bee)
    bee.powers.umbrella = true
    hangAt(bee, 200, 6 * TILE, 60)
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect([bee.flying, bee.gliding]).toEqual([true, false])
    bee.settings.switches.wings = false
    hangAt(bee, 200, 6 * TILE, 60)
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect([bee.flying, bee.gliding]).toEqual([false, true])
  })

  it('each opening is one glide; without the umbrella, or switched off, it falls at full speed', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.umbrella = true
    hangAt(bee, 200, 2 * TILE)
    run(world, bee, held({ jump: true }), 20)
    run(world, bee, held(), 5)
    expect(bee.gliding).toBe(false)
    run(world, bee, held({ jump: true }), 5)
    expect(count(world, 'glide')).toBe(2)

    for (const [power, switched] of [[false, true], [true, false]]) {
      const plain = arenaWorld()
      plain.players[0].powers.umbrella = power
      plain.players[0].settings.switches.umbrella = switched
      hangAt(plain.players[0], 200, 2 * TILE)
      run(plain.world, plain.players[0], held({ jump: true }), 40)
      expect(plain.players[0].vy).toBe(MAX_FALL_SPEED)
      expect(count(plain.world, 'glide')).toBe(0)
    }
  })
})

describe('trampolines', () => {
  /** Drop the bee onto the trampolines; the feet's rise from its first bounce to the top. */
  function bounceRise(jump: boolean, highJump = true): { rise: number; bee: PlayerState; world: World } {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 25: TRAMPOLINE_FLOOR }))
    bee.settings.switches['high-jump'] = highJump
    hangAt(bee, TRAMPOLINE_X, 18 * TILE)
    let steps = 0
    while (count(world, 'trampoline') === 0 && steps++ < 120) updatePlayer(world, bee, held({ jump }), STEP)
    expect(count(world, 'trampoline')).toBe(1)
    expect(bee.vy).toBe(jump ? -TRAMPOLINE_HELD_SPEED : -TRAMPOLINE_SPEED)
    expect(bee.jumpHeld).toBe(-1)
    const pad = feet(bee)
    expect(pad).toBe(FLOOR_TOP)
    let highest = pad
    while (count(world, 'trampoline') === 1 && steps++ < 300) {
      updatePlayer(world, bee, held({ jump }), STEP)
      highest = Math.min(highest, feet(bee))
    }
    return { rise: pad - highest, bee, world }
  }

  it('a bee landing on one springs off at TRAMPOLINE_SPEED and rises six rows, not seven', () => {
    const { rise } = bounceRise(false)
    expect(rise).toBeGreaterThan(6 * TILE)
    expect(rise).toBeLessThan(7 * TILE)
  })

  it('with jump held it springs off at TRAMPOLINE_HELD_SPEED and rises eight rows, not nine, with no high-jump lift', () => {
    const { rise } = bounceRise(true)
    expect(rise).toBeGreaterThan(8 * TILE)
    expect(rise).toBeLessThan(9 * TILE)
    expect(bounceRise(true, false).rise).toBe(rise)
  })

  it('a bee walking onto one bounces, with a trampoline event at its feet', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 25: TRAMPOLINE_FLOOR }))
    let steps = 0
    while (count(world, 'trampoline') === 0 && steps++ < 120) {
      expect(bee.grounded).toBe(true)
      updatePlayer(world, bee, held({ right: true }), STEP)
    }
    const bounce = world.events.find(event => event.type === 'trampoline')
    expect(bounce).toEqual({ type: 'trampoline', player: 0, x: boxCenterX(bee.body), y: FLOOR_TOP })
    expect(bee.vy).toBe(-TRAMPOLINE_SPEED)
    expect(bee.grounded).toBe(false)
    expect(count(world, 'jump')).toBe(0)
  })

  it('a bee never rests on one', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 25: TRAMPOLINE_FLOOR }))
    hangAt(bee, TRAMPOLINE_X, FLOOR_TOP)
    bee.grounded = true
    for (let i = 0; i < 300; i++) {
      updatePlayer(world, bee, held(), STEP)
      expect(bee.grounded && world.terrain.standsOnTrampoline(bee.body)).toBe(false)
    }
    expect(count(world, 'trampoline')).toBeGreaterThan(2)
  })

  it('a bounce at the top of a held high jump has no lift', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 25: TRAMPOLINE_FLOOR }))
    hangAt(bee, TRAMPOLINE_X, FLOOR_TOP, -1)
    bee.heldJump = true
    // As if jump had been held since a take-off, just short of the lift.
    bee.jumpHeld = HIGH_JUMP_DELAY - STEP / 2
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(count(world, 'trampoline')).toBe(1)
    expect(bee.jumpHeld).toBe(-1)
    for (let i = 0; i < 10; i++) {
      const before = bee.vy
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.vy - before, `step ${i}`).toBeCloseTo(GRAVITY * STEP, 9)
    }
  })

  it('a bounce ends a flight on the very step it springs', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 25: TRAMPOLINE_FLOOR }))
    giveWings(bee)
    hangAt(bee, TRAMPOLINE_X, FLOOR_TOP - 1, MAX_FALL_SPEED)
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(count(world, 'fly')).toBe(1)
    expect(count(world, 'trampoline')).toBe(1)
    expect([bee.flying, bee.vy]).toEqual([false, -TRAMPOLINE_HELD_SPEED])
  })

  it('a bounce ends a glide', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 25: TRAMPOLINE_FLOOR }))
    bee.powers.umbrella = true
    hangAt(bee, TRAMPOLINE_X, 20 * TILE)
    let steps = 0
    while (count(world, 'trampoline') === 0 && steps++ < 300) updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(count(world, 'glide')).toBe(1)
    expect([bee.gliding, bee.vy]).toEqual([false, -TRAMPOLINE_HELD_SPEED])
  })
})

describe('the wind and the rain', () => {
  afterEach(() => { wind.push = 0 })

  it('the push the weather gives adds to the sideways speed of the bee', () => {
    const { world, players: [bee] } = arenaWorld()
    hangAt(bee, 200, 6 * TILE)
    wind.push = 30
    const start = boxCenterX(bee.body)
    run(world, bee, held(), 10)
    expect(bee.vx).toBe(30)
    expect(boxCenterX(bee.body) - start).toBeCloseTo(30 * 10 * STEP, 9)
    updatePlayer(world, bee, held({ left: true }), STEP)
    expect(bee.vx).toBe(30 - WALK_SPEED)
  })

  it('rain that hit a bee keeps it from flying or gliding until the stun runs out', () => {
    for (const perk of ['wings', 'umbrella'] as const) {
      const { world, players: [bee] } = arenaWorld()
      if (perk === 'wings') giveWings(bee)
      else bee.powers.umbrella = true
      hangAt(bee, 200, 4 * TILE, RAIN_KNOCK)
      bee.rainStun = RAIN_STUN
      const stunned = Math.ceil(RAIN_STUN / STEP) - 1
      for (let i = 0; i < stunned; i++) {
        updatePlayer(world, bee, held({ jump: true }), STEP)
        expect([bee.flying, bee.gliding], `${perk} step ${i}`).toEqual([false, false])
      }
      expect(bee.rainStun).toBeGreaterThan(0)
      run(world, bee, held({ jump: true }), 2)
      expect(bee.rainStun).toBe(0)
      expect(perk === 'wings' ? bee.flying : bee.gliding).toBe(true)
    }
  })
})

describe('the wing bar', () => {
  const EMPTY_STEPS = Math.ceil(WING_TIME / STEP)

  /** A winged bee hung in the air at feet 24 rows down, holding jump until
   *  its bar runs out: the steps it flew (the spending step included). */
  function flyUntilSpent(world: World, bee: PlayerState, limit = 1000): number {
    giveWings(bee)
    hangAt(bee, 200, 24 * TILE)
    let steps = 0
    while (bee.powers.wings && steps < limit) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      steps++
    }
    return steps
  }

  it('a held flight empties on the derived step, at normal and at hard alike', () => {
    const counts: number[] = []
    for (const difficulty of ['normal', 'hard'] as const) {
      const { world, players: [bee] } = arenaWorld(arenaRound(), 1, 1, difficulty)
      const steps = flyUntilSpent(world, bee)
      expect(steps, difficulty).toBeGreaterThan(EMPTY_STEPS - 2)
      expect(steps, difficulty).toBeLessThanOrEqual(EMPTY_STEPS + 1)
      expect([bee.wing, bee.flying, count(world, 'wing')], difficulty).toEqual([0, false, 1])
      counts.push(steps)
    }
    expect(counts[1]).toBe(counts[0])
  })

  it('empty with jump held: it falls by gravity, and there is no new fly', () => {
    const { world, players: [bee] } = arenaWorld()
    flyUntilSpent(world, bee)
    for (let i = 0; i < 30; i++) {
      const before = bee.vy
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.vy, `step ${i}`).toBeCloseTo(Math.min(MAX_FALL_SPEED, before + GRAVITY * STEP), 9)
      expect(bee.flying).toBe(false)
    }
    expect(count(world, 'fly')).toBe(1)
  })

  it('with the umbrella: one glide once it is spent, and no flight in 600 held steps after', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.umbrella = true
    flyUntilSpent(world, bee)
    for (let i = 0; i < 600; i++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.flying, `step ${i}`).toBe(false)
    }
    expect(count(world, 'fly')).toBe(1)
    expect(count(world, 'glide')).toBe(1)
  })

  it('removes Wings at empty and keeps them gone after standing and entering another round', () => {
    const { world, players: [bee] } = arenaWorld()
    flyUntilSpent(world, bee)
    run(world, bee, held(), 180)
    expect(bee.grounded).toBe(true)
    placePlayerAtStart(world, bee)
    run(world, bee, held(), 1)
    run(world, bee, held({ jump: true }), 60)
    expect(count(world, 'fly')).toBe(1)
    expect(bee.wing).toBe(0)
    expect(bee.powers.wings).toBe(false)
    expect(bee.perkSources.wings).toBeUndefined()
  })

  it('holds partial fuel while idle and through a round start, including an upgraded tank', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.perkStages.wings = 2
    giveWings(bee)
    bee.wing = 0.5
    run(world, bee, held(), 300)
    placePlayerAtStart(world, bee)
    expect([bee.wing, bee.wingCapacity, bee.perkStages.wings]).toEqual([0.5, WING_TIME_OF[2], 1])
    hangAt(bee, 200, 6 * TILE)
    run(world, bee, held({ jump: true }), 20)
    expect(bee.wing).toBeCloseTo(0.5 - 20 * STEP / WING_TIME_OF[2])
  })

  it('only flight spends it: a held jump, a high jump, a glide and a trampoline bounce leave a full bar full', () => {
    const jump = arenaWorld()
    giveWings(jump.players[0])
    jump.players[0].settings.switches.wings = false
    jumpRise(jump.world, jump.players[0], JUMP_HOLD_STEPS)
    expect(jump.players[0].wing).toBe(1)

    const glide = arenaWorld()
    glide.players[0].powers = { ...noPowers(), wings: true, umbrella: true }
    giveWings(glide.players[0])
    glide.players[0].settings.switches.wings = false
    hangAt(glide.players[0], 200, 6 * TILE)
    run(glide.world, glide.players[0], held({ jump: true }), 60)
    expect(count(glide.world, 'glide')).toBe(1)
    expect(glide.players[0].wing).toBe(1)

    const bounce = arenaWorld(arenaRound({ 25: TRAMPOLINE_FLOOR }))
    giveWings(bounce.players[0])
    bounce.players[0].settings.switches.wings = false
    hangAt(bounce.players[0], TRAMPOLINE_X, 18 * TILE)
    run(bounce.world, bounce.players[0], held(), 120)
    expect(count(bounce.world, 'trampoline')).toBeGreaterThan(0)
    expect(bounce.players[0].wing).toBe(1)

    // The high jump's apex is the same on a low bar as on a full one.
    const rise = (wing: number): number => {
      const { world, players: [bee] } = arenaWorld()
      giveWings(bee)
      bee.settings.switches.wings = false
      bee.wing = wing
      return jumpRise(world, bee, JUMP_HOLD_STEPS)
    }
    expect(rise(0.3)).toBe(rise(1))
  })

  it('rain stun and a web keep a bee out of the air with jump held, and leave its bar as it was', () => {
    for (const stuck of ['rain', 'web'] as const) {
      const { world, players: [bee] } = arenaWorld()
      giveWings(bee)
      bee.wing = 0.6
      hangAt(bee, 200, 4 * TILE)
      if (stuck === 'rain') bee.rainStun = RAIN_STUN
      else webPlayer(world, bee)
      for (let i = 0; i < 20; i++) {
        updatePlayer(world, bee, held({ jump: true }), STEP)
        expect(bee.flying, `${stuck} step ${i}`).toBe(false)
      }
      expect(bee.wing, stuck).toBe(0.6)
      expect(count(world, 'fly'), stuck).toBe(0)
    }
  })

  it('two bees have a bar each: one flies 40 steps while the other\'s stays full', () => {
    const { world, players: [yellow, blue] } = arenaWorld(arenaRound(), 2)
    giveWings(yellow)
    giveWings(blue)
    hangAt(yellow, 100, 20 * TILE)
    hangAt(blue, 300, 6 * TILE)
    for (let i = 0; i < 40; i++) {
      updatePlayer(world, yellow, held({ jump: true }), STEP)
      updatePlayer(world, blue, held(), STEP)
    }
    expect(yellow.wing).toBeLessThan(1)
    expect(blue.wing).toBe(1)
  })

  it.each([1, 2, 3])('spends the entire Wings %i tank at its granted rate', stage => {
    const { world, players: [bee] } = arenaWorld()
    bee.perkStages.wings = stage
    const expected = Math.round(WING_TIME_OF[stage] / STEP)
    expect(Math.abs(flyUntilSpent(world, bee) - expected)).toBeLessThanOrEqual(1)
    expect([bee.wing, bee.powers.wings, bee.perkStages.wings]).toEqual([0, false, 1])
  })
})
describe('a web', () => {
  it('sticks for WEB_TIME, says web-hit where the bee is, and never costs a life', () => {
    const { world, players: [bee] } = arenaWorld()
    webPlayer(world, bee)
    expect(bee.webbed).toBe(WEB_TIME)
    expect(world.events).toContainEqual({ type: 'web-hit', player: 0, x: boxCenterX(bee.body), y: boxCenterY(bee.body) })
    expect([bee.phase, bee.lives]).toEqual(['playing', createPlayer(0).lives])
  })

  it('slows a walking bee to WEB_SLOW and keeps it out of the air, until WEB_TIME has passed', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers = { ...noPowers(), wings: true, umbrella: true }
    giveWings(bee)
    webPlayer(world, bee)
    updatePlayer(world, bee, held({ right: true }), STEP)
    expect(bee.vx).toBe(WALK_SPEED * WEB_SLOW)
    hangAt(bee, 200, 4 * TILE)
    const stuck = Math.ceil(WEB_TIME / STEP) - 2
    for (let i = 0; i < stuck; i++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect([bee.flying, bee.gliding], `step ${i}`).toEqual([false, false])
      if (bee.grounded) hangAt(bee, 200, 4 * TILE, bee.vy)
    }
    run(world, bee, held(), 4)
    expect(bee.webbed).toBe(0)
    updatePlayer(world, bee, held({ right: true }), STEP)
    expect(bee.vx).toBe(WALK_SPEED)
    hangAt(bee, 200, 4 * TILE)
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(bee.flying).toBe(true)
  })

  it('a lost life and a new start clear it', () => {
    const { world, players: [bee] } = arenaWorld()
    webPlayer(world, bee)
    killPlayer(world, bee)
    expect(bee.webbed).toBe(0)
    const fresh = arenaWorld()
    webPlayer(fresh.world, fresh.players[0])
    placePlayerAtStart(fresh.world, fresh.players[0])
    expect(fresh.players[0].webbed).toBe(0)
  })
})

describe('a lost life, by level', () => {
  /** A bee at `difficulty` holding every perk, clover at III, the compass, the reed at Long and a hushbell. */
  function loaded(difficulty: Difficulty): { world: World; bee: PlayerState } {
    const { world, players: [bee] } = arenaWorld(arenaRound(), 1, 1, difficulty)
    bee.powers = { nectar: true, shoe: true, wings: true, umbrella: true, clover: true, mint: true, thistle: true, rose: true, 'reed-pipe': true }
    bee.perkSources = { clover: { how: 'power-up', row: null }, wings: { how: 'skill', row: null } }
    bee.perkStages.clover = PERK_STAGES
    bee.compass = 'waggle-compass'
    bee.rangeStop = RANGE_STOPS - 1
    grantPassive(world, 'hushbell', 3, null, 0, 100, 100)
    return { world, bee }
  }

  it('at Easy keeps every perk at stage I, where it came from, and the reed at Long, but no compass', () => {
    const { world, bee } = loaded('easy')
    const powers = { ...bee.powers }
    const sources = { ...bee.perkSources }
    killPlayer(world, bee)
    expect(bee.phase).toBe('dying')
    expect(bee.powers).toEqual(powers)
    expect(bee.perkSources).toEqual(sources)
    expect(bee.perkStages).toEqual(plainPerkStages())
    expect(bee.compass).toBeNull()
    expect(rangeStopOf(bee)).toBe(RANGE_STOPS - 1)
    // The wings come back with the bee.
    run(world, bee, held(), Math.ceil(DEATH_TIME / STEP) + 1)
    expect([bee.phase, bee.powers.wings]).toEqual(['playing', true])
  })

  it('at Normal takes every perk and where it came from; its next shot is plain', () => {
    const { world, bee } = loaded('normal')
    killPlayer(world, bee)
    expect(bee.powers).toEqual(noPowers())
    expect(bee.perkSources).toEqual({})
    expect(bee.perkStages).toEqual(plainPerkStages())
    expect(bee.compass).toBeNull()
    expect(shotRangeFactor(bee)).toBe(1)
    run(world, bee, held(), Math.ceil(DEATH_TIME / STEP) + 1)
    expect([bee.phase, bee.powers.wings]).toEqual(['playing', false])
  })

  it('leaves the run\'s passives as they were while the perks go', () => {
    for (const difficulty of ['normal', 'easy'] as const) {
      const { world, bee } = loaded(difficulty)
      const passives = structuredClone(world.run!.passives)
      expect(passives).toHaveLength(1)
      killPlayer(world, bee)
      expect(world.run!.passives, difficulty).toEqual(passives)
    }
  })
})

describe('the royal jelly in a carry climb', () => {
  const CLIMB_ROWS = ROUND_ROWS * 3

  function carrying(): { world: World; bee: PlayerState } {
    const { world, players: [bee] } = arenaWorld(arenaRound({
      2: `${'.'.repeat(14)}D${'.'.repeat(15)}`,
      [CLIMB_ROWS - 2]: `${'.'.repeat(3)}1${'.'.repeat(6)}J${'.'.repeat(19)}`,
    }, { id: 'carry', goal: 'carry' }, CLIMB_ROWS))
    world.climb!.jar!.holder = 0
    giveWings(bee)
    return { world, bee }
  }

  it('a bee holding the royal jelly cannot fly, and flies again once it drops it', () => {
    const { world, bee } = carrying()
    hangAt(bee, 200, (CLIMB_ROWS - 10) * TILE)
    for (let i = 0; i < 20; i++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.flying, `step ${i}`).toBe(false)
    }
    updatePlayer(world, bee, held({ jump: true, blow: true }), STEP)
    expect(world.climb!.jar!.holder).toBe(-1)
    updatePlayer(world, bee, held({ jump: true }), STEP)
    expect(bee.flying).toBe(true)
  })

  it('a holder\'s blow press drops the jelly and blows nothing', () => {
    const { world, bee } = carrying()
    updatePlayer(world, bee, held({ blow: true }), STEP)
    expect(world.climb!.jar!.holder).toBe(-1)
    expect(world.bubbles).toHaveLength(0)
    expect(world.events.filter(event => event.type === 'climb' && event.phase === 'drop')).toHaveLength(1)
  })
})

describe('the same steps give the same bee', () => {
  it('the same inputs and settings, with the same switches changed at the same steps, end in the same state', () => {
    const play = (): { bee: PlayerState; events: GameEvent[] } => {
      const { world, players: [bee] } = arenaWorld(arenaRound({ 18: '======........======..........', 25: TRAMPOLINE_FLOOR }))
      bee.powers = { ...noPowers(), shoe: true, wings: true, umbrella: true }
      giveWings(bee)
      bee.settings.switches.wings = false
      for (let i = 0; i < 900; i++) {
        if (i === 300) bee.settings.switches.wings = true
        if (i === 600) bee.settings.switches['high-jump'] = false
        const turn = i % 240
        updatePlayer(world, bee, held({ right: turn < 100, left: turn >= 160, jump: i % 70 < 30, run: i % 50 < 25 }), STEP)
      }
      return { bee, events: world.events }
    }
    const first = play()
    expect(first.events.length).toBeGreaterThan(5)
    expect(play()).toEqual(first)
  })
})

describe('carried between rounds', () => {
  it('floats from where it was to its new start, arcing up on the way', () => {
    const { players: [bee] } = arenaWorld()
    bee.carry = { fromX: 10, fromY: 300, toX: 210, toY: 100 }
    carryPlayer(bee, 0)
    expect(bee.body.x).toBe(10)
    expect(bee.body.y).toBe(300)
    carryPlayer(bee, 0.5)
    expect(bee.body.x).toBe(110)
    expect(bee.body.y).toBeLessThan(200)
    carryPlayer(bee, 1)
    expect(bee.body.x).toBe(210)
    expect(bee.body.y).toBeCloseTo(100)
  })
})
