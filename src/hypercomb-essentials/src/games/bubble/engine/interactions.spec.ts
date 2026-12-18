// games/bubble/engine/interactions.spec.ts

import { describe, expect, it } from 'vitest'
import { arenaRound, arenaWorld, held } from './arena.test.js'
import { createBoss, updateBoss } from './boss.js'
import { blowBubble, popBubble, spawnRisingBubble, updateBubbles } from './bubbles.js'
import { spawnChaser } from './chaser.js'
import {
  BEE_STINGER_SPEED, BOSS_HIT_SCORE, BOSS_WIDTH, BUBBLE_BOUNCE_SPEED, BUBBLE_RADIUS, BUBBLE_SHOVE_SPEED, BUBBLE_TOUCH_INSET, CHAIN_DELAY, ENTER_TIME,
  FLOAT_SLIDE_SPEED, FLY_SPEED, GATHER_SPEED, GRAVITY, HIGH_JUMP_DELAY, POP_SCORE, START_LIVES, STEP,
  STREAM_SPEED, SWARM_BOSS_SOAK, SWARM_SWEEP, TILE, TREAT_VALUES, TROPHY_LADDER, WALK_SPEED, WEB_TIME, WORLD_WIDTH,
} from './constants.js'
import { createEnemy, stunEnemies, trapEnemy, updateEnemies } from './enemies.js'
import { updatePlayer } from './player.js'
import { boxCenterX, boxCenterY, boxContainsPoint, circleTouchesBox } from './geometry.js'
import { resolveInteractions, sweepWithSwarm } from './interactions.js'
import { defeatScore, spawnPowerUp, spawnTreat } from './items.js'
import { fireBeeStinger, fireSpark, fireStinger, fireWeb, moveSwarm, startFlood, startSwarm, updateProjectiles } from './projectiles.js'
import type { BossState, BubbleState, EnemyState, PlayerInput, PlayerState, World } from './types.js'
import { IDLE_INPUT } from './types.js'
import { giveWings, startChain } from './world.js'

const resolve = resolveInteractions
const FLOOR_TOP = 25 * TILE

/** The final round with the wax moth in it, done entering and flying. */
function bossArena(): { world: World; bee: PlayerState; boss: BossState } {
  const { world, players: [bee] } = arenaWorld(arenaRound({ 6: '..............@...............' }, { kind: 'boss' }))
  const boss = createBoss(world)
  world.playTime = STEP
  for (let i = 0; i <= Math.ceil(ENTER_TIME / STEP) && boss.phase !== 'flying'; i++) updateBoss(world, STEP)
  expect(boss.phase).toBe('flying')
  return { world, bee, boss }
}

/** Three ants standing on one spot of the floor, every one of them in reach of whatever reaches one. */
function threeAnts(world: World, x: number): EnemyState[] {
  return [0, 1, 2].map(() => createEnemy(world, 'ant', x, FLOOR_TOP, -1, { entering: false }))
}

/** A floating bubble placed at (x, y). */
function floater(world: World, x: number, y: number): BubbleState {
  const bubble = blowBubble(world, world.players[0])
  bubble.x = x
  bubble.y = y
  bubble.vx = 0
  bubble.phase = 'float'
  return bubble
}

/** Put the bee's feet at `feet`, centred on x. */
function standAt(bee: PlayerState, x: number, feet: number): void {
  bee.body.x = x - bee.body.w / 2
  bee.body.y = feet - bee.body.h
}

describe('a bee and the bubbles', () => {
  it('a floating bubble whose middle is inside the bee bursts at once, in a new chain', () => {
    const { world, players: [bee] } = arenaWorld()
    const bubble = floater(world, boxCenterX(bee.body) + bee.body.w / 4, boxCenterY(bee.body))
    resolve(world)
    expect(bubble.phase).toBe('popping')
    expect(bubble.chainId).toBeGreaterThan(0)
    expect(bubble.poppedBy).toBe(0)
    expect(bee.score).toBe(POP_SCORE)
  })

  it('falling onto a bubble with jump held bounces off it, and the bubble stays', () => {
    const { world, players: [bee] } = arenaWorld()
    const bubble = floater(world, 200, 300)
    standAt(bee, 200, 294)
    bee.vy = 120
    bee.heldJump = true
    resolve(world)
    expect(bubble.phase).toBe('float')
    expect(bee.vy).toBe(-BUBBLE_BOUNCE_SPEED)
    expect(bubble.squash).toBe(1)
    expect(world.events).toContainEqual(expect.objectContaining({ type: 'bounce', player: 0 }))
  })

  it('falling onto a bubble without jump held bursts it', () => {
    const { world, players: [bee] } = arenaWorld()
    const bubble = floater(world, 200, 300)
    standAt(bee, 200, 294)
    bee.vy = 120
    bee.heldJump = false
    resolve(world)
    expect(bubble.phase).toBe('popping')
  })

  it('a bee on its way up slips past the side of a bubble without bursting it', () => {
    const { world, players: [bee] } = arenaWorld()
    // The bubble's middle is just outside the bee, its near side well inside.
    const bubble = floater(world, boxCenterX(bee.body) + bee.body.w / 2 + 4, boxCenterY(bee.body))
    const x = bubble.x
    bee.vy = -300
    resolve(world)
    expect(bubble.phase).toBe('float')
    expect(bubble.x).toBe(x)
    // Standing still, the same touch from the side pushes it away instead.
    bee.vy = 0
    resolve(world)
    expect(bubble.phase).toBe('float')
    expect(bubble.x).toBeCloseTo(x + BUBBLE_SHOVE_SPEED * STEP, 9)
  })

  it('a bee jumping up into a bubble rises through its lower half, and bursts it once its middle is inside the bee', () => {
    const { world, players: [bee] } = arenaWorld()
    const bubble = floater(world, 200, 300)
    bee.vy = -300
    // The bee's head is a few units into the bottom of the bubble.
    standAt(bee, 200, 300 + BUBBLE_RADIUS - 4 + bee.body.h)
    resolve(world)
    expect(bubble.phase).toBe('float')
    // Its head has risen past the bubble's middle.
    standAt(bee, 200, 300 - 2 + bee.body.h)
    resolve(world)
    expect(bubble.phase).toBe('popping')
    expect(bubble.poppedBy).toBe(0)
  })

  it('a bee that jumps up past a bubble comes out on top of it and, jump held, bounces on it', () => {
    const { world, players: [bee] } = arenaWorld()
    const startX = boxCenterX(bee.body)
    // A bubble hanging a little above the bee's head, overlapping its side.
    const bubble = floater(world, startX + bee.body.w / 2 + 6, bee.body.y - 6)
    const hold = (over: Partial<PlayerInput>): PlayerInput => ({ ...IDLE_INPUT, jump: true, ...over })
    let cleared = false
    let bounced = false
    for (let step = 0; step < 120 && !bounced; step++) {
      // Up beside the bubble first; once clear of its top, over onto it.
      const feet = bee.body.y + bee.body.h
      if (feet < bubble.y - BUBBLE_RADIUS) cleared = true
      updatePlayer(world, bee, hold({ right: cleared && boxCenterX(bee.body) < bubble.x }), STEP)
      world.events.length = 0
      resolve(world)
      expect(bubble.phase, `step ${step}`).toBe('float')
      bounced = bee.vy === -BUBBLE_BOUNCE_SPEED
    }
    expect(cleared).toBe(true)
    expect(bounced).toBe(true)
    expect(bubble.phase).toBe('float')
  })

  it('a gliding bee falling onto a bubble with jump held bounces off it, and the bubble stays', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.umbrella = true
    const bubble = floater(world, 200, 300)
    standAt(bee, 200, 300 - BUBBLE_RADIUS - 20)
    bee.grounded = false
    let glided = false
    let bounced = false
    for (let step = 0; step < 120 && !bounced; step++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      glided ||= bee.gliding
      resolve(world)
      bounced = bee.vy === -BUBBLE_BOUNCE_SPEED
    }
    expect(glided).toBe(true)
    expect(bounced).toBe(true)
    expect(bubble.phase).toBe('float')
    expect(world.events).toContainEqual(expect.objectContaining({ type: 'bounce', player: 0 }))
  })

  it('a bounce off a bubble has no high-jump lift', () => {
    const { world, players: [bee] } = arenaWorld()
    floater(world, 200, 300)
    standAt(bee, 200, 294)
    bee.grounded = false
    bee.vy = 120
    bee.heldJump = true
    // As if jump had been held since a take-off, just short of the lift.
    bee.jumpHeld = HIGH_JUMP_DELAY - STEP / 2
    resolve(world)
    expect(bee.vy).toBe(-BUBBLE_BOUNCE_SPEED)
    expect(bee.jumpHeld).toBe(-1)
    world.bubbles.length = 0
    for (let i = 0; i < 10; i++) {
      const before = bee.vy
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.vy - before, `step ${i}`).toBeCloseTo(GRAVITY * STEP, 9)
    }
  })

  it('a flying bee rising into a bubble slips through its lower half and bursts it once its middle is inside the bee', () => {
    const { world, players: [bee] } = arenaWorld()
    giveWings(bee)
    standAt(bee, 200, 20 * TILE)
    bee.grounded = false
    bee.vy = -FLY_SPEED
    bee.heldJump = true
    const bubble = floater(world, 200, bee.body.y - BUBBLE_RADIUS - 2)
    let touchedBeforeInside = false
    let burst = false
    for (let step = 0; step < 120 && !burst; step++) {
      updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.flying, `step ${step}`).toBe(true)
      const inside = boxContainsPoint(bee.body, bubble.x, bubble.y)
      touchedBeforeInside ||= !inside && circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS - BUBBLE_TOUCH_INSET, bee.body)
      resolve(world)
      burst = bubble.phase === 'popping'
      expect(burst, `step ${step}`).toBe(inside)
    }
    expect(touchedBeforeInside).toBe(true)
    expect(burst).toBe(true)
    expect(bubble.poppedBy).toBe(0)
  })

  it('everything one bee bursts in one touch is one chain', () => {
    const { world, players: [bee] } = arenaWorld()
    // Middles inside the bee at its opposite corners, too far apart to chain each other.
    const left = floater(world, bee.body.x + 1, bee.body.y + 1)
    const right = floater(world, bee.body.x + bee.body.w - 1, bee.body.y + bee.body.h - 1)
    resolve(world)
    expect(left.phase).toBe('popping')
    expect(right.phase).toBe('popping')
    expect(left.chainId).toBe(right.chainId)
  })

  it('a bubble still shooting, or rising through the floor, cannot be burst by touch', () => {
    const { world, players: [bee] } = arenaWorld()
    const shot = blowBubble(world, bee)
    shot.x = boxCenterX(bee.body) + 10
    const rising = spawnRisingBubble(world, { type: 'letter', letter: 1 })
    rising.x = boxCenterX(bee.body)
    rising.y = boxCenterY(bee.body)
    resolve(world)
    expect(shot.phase).toBe('shot')
    expect(rising.phase).toBe('float')
  })
})

describe('a bee pushing a bubble from the side', () => {
  /** How a push went: the step a bee first touched the bubble, the step it
   *  burst (-1: not within the limit), and how far it moved along x between. */
  interface Push {
    readonly touched: number
    readonly burst: number
    readonly moved: number
  }

  /** Step in the game's own order (the bees move, the bubbles move, then who
   *  touched what) until the bubble bursts or `limit` steps have passed. */
  function pushUntilBurst(world: World, bubble: BubbleState, inputs: readonly PlayerInput[], limit = 120): Push {
    let touched = -1
    let from = bubble.x
    for (let step = 0; step < limit; step++) {
      world.players.forEach((player, slot) => updatePlayer(world, player, inputs[slot] ?? IDLE_INPUT, STEP))
      updateBubbles(world, STEP)
      const touching = world.players.some(player => circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS - BUBBLE_TOUCH_INSET, player.body))
      if (touched < 0 && touching) {
        touched = step
        from = bubble.x
      }
      resolve(world)
      if (bubble.phase === 'popping') return { touched, burst: step, moved: bubble.x - from }
    }
    return { touched, burst: -1, moved: bubble.x - from }
  }

  /** From a bubble's middle to the side of a bee a few units short of touching it. */
  const SHORT_OF_REACH = BUBBLE_RADIUS - BUBBLE_TOUCH_INSET + 4

  interface WalkedInto {
    readonly world: World
    readonly bee: PlayerState
    readonly bubble: BubbleState
    readonly neighbour: BubbleState | null
    readonly push: Push
  }

  /** A bee on the floor, walking right (running, with the shoe on, when
   *  `run`), from a few units short of its reach into a floating bubble at
   *  `bubbleX` level with its middle; with `neighbour`, a second bubble
   *  touches the first on its far side. */
  function walkInto(bubbleX: number, { run = false, neighbour = false } = {}): WalkedInto {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.shoe = run
    standAt(bee, bubbleX - SHORT_OF_REACH - bee.body.w / 2, FLOOR_TOP)
    const bubble = floater(world, bubbleX, boxCenterY(bee.body))
    const beyond = neighbour ? floater(world, bubbleX + BUBBLE_RADIUS * 2, boxCenterY(bee.body)) : null
    const push = pushUntilBurst(world, bubble, [held({ right: true, run })])
    return { world, bee, bubble, neighbour: beyond, push }
  }

  /** A bubble resting against the arena's right wall. */
  const AGAINST_WALL = WORLD_WIDTH - TILE - BUBBLE_RADIUS

  it('a walking bee pushes it ahead more than a tile, then bursts it once its middle is inside the bee', () => {
    const { world, bee, bubble, push } = walkInto(200)
    expect(push.touched).toBeGreaterThanOrEqual(0)
    expect(push.burst - push.touched).toBeGreaterThanOrEqual(12)
    expect(push.moved).toBeGreaterThan(TILE)
    expect(boxContainsPoint(bee.body, bubble.x, bubble.y)).toBe(true)
    expect(bubble.poppedBy).toBe(0)
    expect(bubble.chainId).toBeGreaterThan(0)
    expect(bee.score).toBe(POP_SCORE)
    expect(world.events).toContainEqual(expect.objectContaining({ type: 'pop', cargo: 'empty' }))
  })

  it('a bubble pinned against a wall does not move, and bursts sooner than one in open air', () => {
    const open = walkInto(200).push
    const pinned = walkInto(AGAINST_WALL)
    expect(pinned.push.touched).toBeGreaterThanOrEqual(0)
    expect(pinned.push.burst).toBeGreaterThan(pinned.push.touched)
    expect(pinned.push.moved).toBeCloseTo(0, 9)
    expect(pinned.bubble.x).toBe(AGAINST_WALL)
    expect(pinned.push.burst - pinned.push.touched).toBeLessThan(open.burst - open.touched)
    expect(pinned.bubble.poppedBy).toBe(0)
  })

  it('a bubble pushed into another is held back by it, and bursts sooner than one alone, taking the other in its chain', () => {
    const alone = walkInto(200).push
    const { bubble, neighbour, push } = walkInto(200, { neighbour: true })
    expect(push.touched).toBeGreaterThanOrEqual(0)
    expect(push.burst).toBeGreaterThan(push.touched)
    expect(push.burst - push.touched).toBeLessThan(alone.burst - alone.touched)
    expect(push.moved).toBeLessThan(alone.moved)
    expect(bubble.poppedBy).toBe(0)
    expect(neighbour!.chainId).toBe(bubble.chainId)
  })

  it('a running bee bursts it sooner than a walking one, after a shorter push', () => {
    const walking = walkInto(200)
    const running = walkInto(200, { run: true })
    expect(running.bee.running).toBe(true)
    expect(walking.bee.running).toBe(false)
    expect(running.push.touched).toBeGreaterThanOrEqual(0)
    expect(running.push.burst).toBeGreaterThan(running.push.touched)
    expect(running.push.burst - running.push.touched).toBeLessThan(walking.push.burst - walking.push.touched)
    expect(running.push.moved).toBeLessThan(walking.push.moved)
    expect(running.bubble.poppedBy).toBe(0)
  })

  it('a bubble a current carries into a bee standing still bumps off it instead of bursting', () => {
    const stream = { col: 1, row: 20, width: 30, height: 5, direction: 'left' as const }
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { streams: [stream] }))
    standAt(bee, 200, FLOOR_TOP)
    const bubble = floater(world, 200 + 3 * TILE, boxCenterY(bee.body))
    let bumps = 0
    for (let step = 0; step < 180; step++) {
      updatePlayer(world, bee, IDLE_INPUT, STEP)
      updateBubbles(world, STEP)
      const x = bubble.x
      const touching = circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS - BUBBLE_TOUCH_INSET, bee.body)
      resolve(world)
      if (touching) {
        bumps++
        expect(bubble.x, `step ${step}`).toBeGreaterThan(x)
      }
      expect(bubble.phase, `step ${step}`).toBe('float')
    }
    expect(bumps).toBeGreaterThan(0)
    expect(bubble.x).toBeGreaterThan(bee.body.x + bee.body.w)
    expect(bee.score).toBe(0)
    // A push outruns every sideways current, not only this stream.
    expect(BUBBLE_SHOVE_SPEED).toBeGreaterThan(Math.max(STREAM_SPEED, FLOAT_SLIDE_SPEED, GATHER_SPEED))
  })

  it('a walking bee catches a bubble a current carries away from it, and bursts it within a second of the first touch', () => {
    const stream = { col: 1, row: 20, width: 30, height: 5, direction: 'right' as const }
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { streams: [stream] }))
    standAt(bee, 120, FLOOR_TOP)
    const bubble = floater(world, boxCenterX(bee.body) + SHORT_OF_REACH + bee.body.w / 2, boxCenterY(bee.body))
    const push = pushUntilBurst(world, bubble, [held({ right: true })], 240)
    expect(push.touched).toBeGreaterThanOrEqual(0)
    expect(push.burst).toBeGreaterThan(push.touched)
    expect((push.burst - push.touched) * STEP).toBeLessThan(1)
    expect(bubble.poppedBy).toBe(0)
    // The current alone carries it away slower than the bee walks.
    expect(STREAM_SPEED).toBeLessThan(WALK_SPEED)
  })

  it('two bees pushing it from both sides hold it still and burst it sooner than one bee', () => {
    const alone = walkInto(200).push
    const { world, players: [yellow, blue] } = arenaWorld(arenaRound(), 2)
    standAt(yellow, 200 - SHORT_OF_REACH - yellow.body.w / 2, FLOOR_TOP)
    standAt(blue, 200 + SHORT_OF_REACH + blue.body.w / 2, FLOOR_TOP)
    const bubble = floater(world, 200, boxCenterY(yellow.body))
    const push = pushUntilBurst(world, bubble, [held({ right: true }), held({ left: true })])
    expect(push.touched).toBeGreaterThanOrEqual(0)
    expect(push.burst).toBeGreaterThan(push.touched)
    expect(Math.abs(push.moved)).toBeLessThan(1)
    expect(push.burst - push.touched).toBeLessThan(alone.burst - alone.touched)
    expect([0, 1]).toContain(bubble.poppedBy)
  })

  it('a bubble a current carries into the back of a bee standing still bumps off behind it: away from its middle, not the way it faces', () => {
    const stream = { col: 1, row: 20, width: 30, height: 5, direction: 'right' as const }
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { streams: [stream] }))
    standAt(bee, 200, FLOOR_TOP)
    bee.facing = 1
    const bubble = floater(world, 200 - 3 * TILE, boxCenterY(bee.body))
    let bumps = 0
    for (let step = 0; step < 180; step++) {
      updatePlayer(world, bee, IDLE_INPUT, STEP)
      updateBubbles(world, STEP)
      const x = bubble.x
      const touching = circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS - BUBBLE_TOUCH_INSET, bee.body)
      resolve(world)
      if (touching) {
        bumps++
        expect(bubble.x, `step ${step}`).toBeLessThan(x)
      }
      expect(bubble.phase, `step ${step}`).toBe('float')
    }
    expect(bumps).toBeGreaterThan(0)
    expect(bee.facing).toBe(1)
    expect(bubble.x).toBeLessThan(bee.body.x)
    expect(bee.score).toBe(0)
  })

  it('a bee falling past a bubble level with its body pushes it aside, either side, and does not burst it', () => {
    for (const side of [-1, 1] as const) {
      const { world, players: [bee] } = arenaWorld()
      standAt(bee, 200, 300)
      bee.grounded = false
      bee.vy = 200
      const bubble = floater(world, boxCenterX(bee.body) + side * (bee.body.w / 2 + 4), boxCenterY(bee.body))
      const x = bubble.x
      resolve(world)
      expect(bubble.phase, `side ${side}`).toBe('float')
      expect(bubble.x, `side ${side}`).toBeCloseTo(x + side * BUBBLE_SHOVE_SPEED * STEP, 9)
      expect(bee.score, `side ${side}`).toBe(0)
    }
  })

  it('a walking bee pushes a bubble holding a trapped ant, the ant riding along, then bursts it and beats the ant in that chain', () => {
    const { world, players: [bee] } = arenaWorld()
    standAt(bee, 200 - SHORT_OF_REACH - bee.body.w / 2, FLOOR_TOP)
    const bubble = floater(world, 200, boxCenterY(bee.body))
    const ant = createEnemy(world, 'ant', 200, FLOOR_TOP, -1, { entering: false })
    trapEnemy(world, ant, bubble)
    let touched = -1
    let burst = -1
    let rodeTo = boxCenterX(ant.body)
    for (let step = 0; step < 120 && burst < 0; step++) {
      updatePlayer(world, bee, held({ right: true }), STEP)
      updateBubbles(world, STEP)
      updateEnemies(world, STEP)
      expect(boxCenterX(ant.body), `step ${step}`).toBeCloseTo(bubble.x, 9)
      rodeTo = boxCenterX(ant.body)
      if (touched < 0 && circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS - BUBBLE_TOUCH_INSET, bee.body)) touched = step
      resolve(world)
      if (bubble.phase === 'popping') burst = step
    }
    expect(touched).toBeGreaterThanOrEqual(0)
    expect(burst - touched).toBeGreaterThanOrEqual(12)
    expect(rodeTo - 200).toBeGreaterThan(TILE / 2)
    expect(bubble.poppedBy).toBe(0)
    expect(ant.phase).toBe('defeated')
    expect(world.events).toContainEqual(expect.objectContaining({ type: 'defeat', kind: 'ant', player: 0 }))
  })
})

describe('a bee and the items', () => {
  it('picks up a treat it touches', () => {
    const { world, players: [bee] } = arenaWorld()
    spawnTreat(world, 'berry', boxCenterX(bee.body), FLOOR_TOP)
    resolve(world)
    expect(world.items).toHaveLength(0)
    expect(bee.score).toBe(TREAT_VALUES.berry)
  })

  it('picks up a power-up it touches', () => {
    const { world, players: [bee] } = arenaWorld()
    const item = spawnPowerUp(world, { kind: 'nectar' })!
    item.body.x = bee.body.x
    item.body.y = bee.body.y
    resolve(world)
    expect(bee.powers.nectar).toBe(true)
  })
})

describe('a bee and the hazards', () => {
  it('a stinger hurts the bee; against the wax shield it is spent', () => {
    const hurt = arenaWorld()
    fireStinger(hurt.world, boxCenterX(hurt.players[0].body) + 6, boxCenterY(hurt.players[0].body), -1)
    resolve(hurt.world)
    expect(hurt.players[0].phase).toBe('dying')

    const shielded = arenaWorld()
    shielded.players[0].shield = 5
    fireStinger(shielded.world, boxCenterX(shielded.players[0].body) + 6, boxCenterY(shielded.players[0].body), -1)
    resolve(shielded.world)
    expect(shielded.players[0].phase).toBe('playing')
    expect(shielded.world.projectiles).toHaveLength(0)
  })

  it('a web webs the bee for WEB_TIME and says so, is spent, and never costs a life', () => {
    const { world, players: [bee] } = arenaWorld()
    const web = fireWeb(world, boxCenterX(bee.body) + 6, boxCenterY(bee.body), -60, 0)
    resolve(world)
    expect([bee.phase, bee.lives, bee.webbed]).toEqual(['playing', START_LIVES, WEB_TIME])
    expect(web.spent).toBe(true)
    expect(world.projectiles).toHaveLength(0)
    expect(world.events.filter(event => event.type === 'web-hit')).toEqual([
      { type: 'web-hit', player: 0, x: boxCenterX(bee.body), y: boxCenterY(bee.body) },
    ])
  })

  it('the wax shield spends a web; a bee that cannot be hurt lets it pass', () => {
    const shielded = arenaWorld()
    shielded.players[0].shield = 5
    fireWeb(shielded.world, boxCenterX(shielded.players[0].body) + 6, boxCenterY(shielded.players[0].body), -60, 0)
    resolve(shielded.world)
    expect(shielded.players[0].webbed).toBe(0)
    expect(shielded.world.projectiles).toHaveLength(0)

    const blinking = arenaWorld()
    blinking.players[0].invulnerable = 1
    const web = fireWeb(blinking.world, boxCenterX(blinking.players[0].body) + 6, boxCenterY(blinking.players[0].body), -60, 0)
    resolve(blinking.world)
    expect(blinking.players[0].webbed).toBe(0)
    expect(web.spent).toBe(false)
    expect(blinking.world.projectiles).toEqual([web])
    expect(blinking.world.events.filter(event => event.type === 'web-hit')).toHaveLength(0)
  })

  it('the smoke hurts only once it is fully there', () => {
    const { world, players: [bee] } = arenaWorld()
    const smoke = spawnChaser(world)
    smoke.x = boxCenterX(bee.body)
    smoke.y = boxCenterY(bee.body)
    resolve(world)
    expect(bee.phase).toBe('playing')
    smoke.presence = 1
    resolve(world)
    expect(bee.phase).toBe('dying')
  })
})

describe('the pests', () => {
  it('a shot bubble catches the pest it touches', () => {
    const { world, players: [bee] } = arenaWorld()
    const ant = createEnemy(world, 'ant', 200, FLOOR_TOP, -1, { entering: false })
    const bubble = blowBubble(world, bee)
    bubble.x = 190
    bubble.y = boxCenterY(ant.body)
    resolve(world)
    expect(ant.phase).toBe('trapped')
    expect(bubble.cargo).toEqual({ type: 'enemy', enemyId: ant.id })
    expect(world.events).toContainEqual(expect.objectContaining({ type: 'trap', kind: 'ant' }))
  })

  it('bursting a bubble with a pest inside defeats the pest', () => {
    const { world, players: [bee] } = arenaWorld()
    const ant = createEnemy(world, 'ant', 200, FLOOR_TOP, -1, { entering: false })
    const bubble = blowBubble(world, bee)
    bubble.x = 190
    bubble.y = boxCenterY(ant.body)
    resolve(world)
    popBubble(world, bubble, startChain(world), 0)
    expect(ant.phase).toBe('defeated')
    expect(bee.score).toBe(defeatScore(1))
  })

  it('an active pest hurts the bee it touches', () => {
    const { world, players: [bee] } = arenaWorld()
    createEnemy(world, 'ant', boxCenterX(bee.body) + 4, FLOOR_TOP, -1, { entering: false })
    resolve(world)
    expect(bee.phase).toBe('dying')
  })

  it('a stunned pest is defeated by the bee that touches it', () => {
    const { world, players: [bee] } = arenaWorld()
    const ant = createEnemy(world, 'ant', boxCenterX(bee.body) + 4, FLOOR_TOP, -1, { entering: false })
    stunEnemies(world, startChain(world))
    expect(ant.phase).toBe('stunned')
    resolve(world)
    expect(bee.phase).toBe('playing')
    expect(ant.phase).toBe('defeated')
  })

  it('a bee in the wax shield defeats the pests it touches', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.shield = 5
    const ant = createEnemy(world, 'ant', boxCenterX(bee.body) + 4, FLOOR_TOP, -1, { entering: false })
    resolve(world)
    expect(bee.phase).toBe('playing')
    expect(ant.phase).toBe('defeated')
  })

  it('sparks and honey sweep up pests', () => {
    const { world } = arenaWorld()
    const sparked = createEnemy(world, 'ant', 200, FLOOR_TOP, -1, { entering: false })
    const flooded = createEnemy(world, 'beetle', 400, FLOOR_TOP, -1, { entering: false })
    fireSpark(world, 200, boxCenterY(sparked.body), 0, 0, 0, startChain(world))
    startFlood(world, 400, FLOOR_TOP - 4, 1, 0, startChain(world))
    resolve(world)
    expect(sparked.phase).toBe('defeated')
    expect(flooded.phase).toBe('defeated')
  })

  it('pests a spark or a flood sweeps up count in the chain that released it', () => {
    const sweeps: Array<(world: World, x: number, chain: number) => void> = [
      (world, x, chain) => { fireSpark(world, x, FLOOR_TOP - 12, 0, 0, 0, chain) },
      (world, x, chain) => { startFlood(world, x, FLOOR_TOP - 4, 1, 0, chain) },
    ]
    for (const sweep of sweeps) {
      const { world, players: [bee] } = arenaWorld()
      const ants = threeAnts(world, 300)
      sweep(world, 300, startChain(world))
      resolve(world)
      expect(ants.map(ant => ant.phase)).toEqual(['defeated', 'defeated', 'defeated'])
      expect(ants.map(ant => ant.chain)).toEqual([1, 2, 3])
      expect(bee.score).toBe(defeatScore(1) + defeatScore(2) + defeatScore(3))
      // The third of a chain sends up a letter.
      expect(world.bubbles.filter(bubble => bubble.cargo.type === 'letter')).toHaveLength(1)
    }
  })
})

describe('a pest beaten in the wax shield', () => {
  /** Every way a bee beats a pest, each in a room of its own: what it did to the pest. */
  const WAYS: Readonly<Record<string, (world: World, bee: PlayerState) => EnemyState>> = {
    'touching it': (world, bee) => createEnemy(world, 'ant', boxCenterX(bee.body) + 4, FLOOR_TOP, -1, { entering: false }),
    'bursting its bubble': (world, bee) => {
      const ant = createEnemy(world, 'ant', 300, FLOOR_TOP, -1, { entering: false })
      const bubble = blowBubble(world, bee)
      bubble.x = 290
      bubble.y = boxCenterY(ant.body)
      resolve(world)
      expect(ant.phase).toBe('trapped')
      popBubble(world, bubble, startChain(world), bee.slot)
      return ant
    },
    'its stinger': (world, bee) => {
      const ant = createEnemy(world, 'ant', 300, FLOOR_TOP, -1, { entering: false })
      fireBeeStinger(world, 300, boxCenterY(ant.body), 1, bee.slot, startChain(world))
      return ant
    },
    'a thunder flower\'s spark': (world, bee) => {
      const ant = createEnemy(world, 'ant', 300, FLOOR_TOP, -1, { entering: false })
      fireSpark(world, 300, boxCenterY(ant.body), 0, 0, bee.slot, startChain(world))
      return ant
    },
    'its honey': (world, bee) => {
      const ant = createEnemy(world, 'ant', 300, FLOOR_TOP, -1, { entering: false })
      startFlood(world, 300, FLOOR_TOP - 4, 1, bee.slot, startChain(world))
      return ant
    },
    'touching it stunned': (world, bee) => {
      const ant = createEnemy(world, 'ant', boxCenterX(bee.body) + 4, FLOOR_TOP, -1, { entering: false })
      stunEnemies(world, startChain(world))
      return ant
    },
  }

  it('is a shielded defeat, and says so, whichever way the bee beat it', () => {
    for (const [way, beat] of Object.entries(WAYS)) {
      const { world, players: [bee] } = arenaWorld()
      bee.shield = 5
      const ant = beat(world, bee)
      resolve(world)
      expect(ant.phase, way).toBe('defeated')
      expect(ant.defeatedBy, way).toBe(0)
      expect(ant.shielded, way).toBe(true)
      expect(world.events.filter(event => event.type === 'defeat'), way).toMatchObject([{ player: 0, shielded: true }])
    }
  })

  it('is a plain defeat when the bee has no shield up, however it beat the pest', () => {
    for (const [way, beat] of Object.entries(WAYS)) {
      // Touching an active pest with no shield costs the bee its life: that is no defeat at all.
      if (way === 'touching it') continue
      const { world, players: [bee] } = arenaWorld()
      const ant = beat(world, bee)
      resolve(world)
      expect(ant.phase, way).toBe('defeated')
      expect(ant.shielded, way).toBe(false)
      expect(world.events.filter(event => event.type === 'defeat'), way).toMatchObject([{ player: 0, shielded: false }])
    }
  })

  it('is never shielded when no bee beat it, though a bee nearby has its shield up', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.shield = 5
    const sparked = createEnemy(world, 'ant', 300, FLOOR_TOP, -1, { entering: false })
    const flooded = createEnemy(world, 'beetle', 420, FLOOR_TOP, -1, { entering: false })
    fireSpark(world, 300, boxCenterY(sparked.body), 0, 0, -1, startChain(world))
    startFlood(world, 420, FLOOR_TOP - 4, 1, -1, startChain(world))
    resolve(world)
    expect([sparked.phase, flooded.phase]).toEqual(['defeated', 'defeated'])
    expect([sparked.shielded, flooded.shielded]).toEqual([false, false])
  })
})

describe('a bee\'s stinger', () => {
  /** Fly every projectile and resolve, step by step, until none is left. */
  function flyAll(world: World): void {
    for (let i = 0; i < 600 && world.projectiles.length; i++) {
      updateProjectiles(world, STEP)
      resolve(world)
    }
    expect(world.projectiles).toHaveLength(0)
  }

  it('popping a stinger bubble shoots it from the bee along the floor, beating every pest on its line in the pop\'s chain, to the wall', () => {
    for (const facing of [1, -1] as const) {
      const { world, players: [bee] } = arenaWorld()
      standAt(bee, 256, FLOOR_TOP)
      bee.facing = facing
      const ahead = [90, 150, 210].map(gap => createEnemy(world, 'ant', 256 + facing * gap, FLOOR_TOP, -1, { entering: false }))
      const behind = createEnemy(world, 'ant', 256 - facing * 120, FLOOR_TOP, -1, { entering: false })
      const above = createEnemy(world, 'wasp', 256 + facing * 150, FLOOR_TOP - 6 * TILE, -1, { entering: false })
      const bubble = spawnRisingBubble(world, { type: 'special', special: 'stinger' })
      bubble.rising = false
      bubble.x = 120
      bubble.y = 80
      const chain = startChain(world)
      popBubble(world, bubble, chain, 0)
      world.events.length = 0
      flyAll(world)
      expect(ahead.map(ant => ant.phase), `facing ${facing}`).toEqual(['defeated', 'defeated', 'defeated'])
      expect(ahead.map(ant => ant.chain)).toEqual([1, 2, 3])
      expect(world.chains.get(chain)).toBe(3)
      expect(behind.phase).toBe('active')
      expect(above.phase).toBe('active')
      expect(bee.phase).toBe('playing')
      expect(bee.score).toBe(defeatScore(1) + defeatScore(2) + defeatScore(3))
      // A small star for each pest it beat, then the thunk of the wall it ends in.
      const hits = world.events.filter(event => event.type === 'stinger-hit')
      expect(hits.map(hit => hit.target)).toEqual(['pest', 'pest', 'pest', 'block'])
      const wall = hits[3]
      expect(Math.abs(wall.x - (facing === 1 ? WORLD_WIDTH - TILE : TILE))).toBeLessThanOrEqual(BEE_STINGER_SPEED * STEP)
    }
  })

  it('never hurts a bee, not even the one it leaves', () => {
    const { world, players: [yellow, blue] } = arenaWorld(arenaRound(), 2)
    standAt(yellow, 200, FLOOR_TOP)
    standAt(blue, 260, FLOOR_TOP)
    fireBeeStinger(world, boxCenterX(yellow.body), boxCenterY(yellow.body), 1, 0, startChain(world))
    for (let i = 0; i < 20; i++) {
      updateProjectiles(world, STEP)
      resolve(world)
    }
    expect(yellow.phase).toBe('playing')
    expect(blue.phase).toBe('playing')
    expect(world.projectiles).toHaveLength(1)
  })
})

describe('the wax moth', () => {
  it('a bubble that reaches it bursts on it and wounds it', () => {
    const { world, bee, boss } = bossArena()
    const bubble = blowBubble(world, bee)
    expect(bubble.bossShot).toBe(true)
    bubble.x = boxCenterX(boss.body)
    bubble.y = boxCenterY(boss.body)
    resolve(world)
    expect(boss.hp).toBe(boss.maxHp - 1)
    expect(bubble.phase).toBe('popping')
    expect(world.events.filter(event => event.type === 'boss-hit')).toHaveLength(1)
    expect(bee.score).toBe(BOSS_HIT_SCORE)
  })

  it('a bubble waiting on a chain that reaches it wounds it and bursts in that chain, so the chain goes on', () => {
    const { world, bee, boss } = bossArena()
    const link = BUBBLE_RADIUS * 2 + 1
    // W just touches the moth's right side; A is one link left of W, P one link right, clear of the moth.
    const y = boxCenterY(boss.body)
    const w = floater(world, boss.body.x + boss.body.w + BUBBLE_RADIUS - 3, y)
    const a = floater(world, w.x - link, y)
    const p = floater(world, w.x + link, y)
    expect(w.bossShot && p.bossShot).toBe(true)
    const chain = startChain(world)
    popBubble(world, a, chain, 0)
    expect(w.popDelay).toBeGreaterThan(0)
    resolve(world)
    expect(boss.hp).toBe(boss.maxHp - 1)
    expect(w.phase).toBe('popping')
    expect(w.chainId).toBe(chain)
    expect(p.popDelay).toBeGreaterThan(0)
    for (let i = 0; i <= Math.ceil(CHAIN_DELAY / STEP); i++) updateBubbles(world, STEP)
    expect(p.phase).toBe('popping')
    expect(p.chainId).toBe(chain)
    expect(bee.score).toBe(BOSS_HIT_SCORE + 3 * POP_SCORE)
  })

  it('a spark that reaches it wounds it and is spent', () => {
    const { world, boss } = bossArena()
    fireSpark(world, boxCenterX(boss.body), boxCenterY(boss.body), 0, 0, 0, startChain(world))
    resolve(world)
    expect(boss.hp).toBe(boss.maxHp - 1)
    expect(world.projectiles).toHaveLength(0)
  })

  it('a bee\'s stinger that reaches it wounds it for that bee and is spent', () => {
    const { world, bee, boss } = bossArena()
    const before = bee.score
    fireBeeStinger(world, boxCenterX(boss.body) - BOSS_WIDTH, boxCenterY(boss.body), 1, 0, startChain(world))
    for (let i = 0; i < 60 && world.projectiles.length; i++) {
      updateProjectiles(world, STEP)
      resolve(world)
    }
    expect(boss.hp).toBe(boss.maxHp - 1)
    expect(world.projectiles).toHaveLength(0)
    expect(bee.score).toBe(before + BOSS_HIT_SCORE)
    expect(world.events.filter(event => event.type === 'boss-hit')).toHaveLength(1)
  })

  it('its body costs a bee it touches a life', () => {
    const { world, bee, boss } = bossArena()
    bee.body.x = boxCenterX(boss.body) - bee.body.w / 2
    bee.body.y = boxCenterY(boss.body) - bee.body.h / 2
    resolve(world)
    expect(bee.phase).toBe('dying')
    expect(bee.lives).toBe(START_LIVES - 1)
  })
})

describe('the swarm call\'s swarm', () => {
  /** Move a swarm across and sweep each step's strip until it is spent; how many steps it took. */
  function sweep(world: World, swarm: ReturnType<typeof startSwarm>): number {
    let steps = 0
    while (!swarm.spent && steps < 600) {
      moveSwarm(swarm, STEP)
      sweepWithSwarm(world, swarm)
      steps++
    }
    return steps
  }

  /** Three free ants on the floor and one asleep in a bubble, left to right. */
  function fourPests(world: World): { pests: EnemyState[]; bubble: BubbleState } {
    const pests = [120, 220, 320].map(x => createEnemy(world, 'ant', x, FLOOR_TOP, -1, { entering: false }))
    const bubble = floater(world, 420, 300)
    const sleeper = createEnemy(world, 'ant', 420, FLOOR_TOP, -1, { entering: false })
    trapEnemy(world, sleeper, bubble)
    expect(sleeper.phase).toBe('trapped')
    return { pests: [...pests, sleeper], bubble }
  }

  it('crosses from the taker\'s side in SWARM_SWEEP, beats every free and trapped pest it passes without a pop for the taker, and they pay acorn, hazelnut, rosehip, fig', () => {
    for (const side of [-1, 1] as const) {
      const { world, players: [bee] } = arenaWorld()
      standAt(bee, side === 1 ? 2.5 * TILE : WORLD_WIDTH - 2.5 * TILE, FLOOR_TOP)
      const { pests, bubble } = fourPests(world)
      world.events.length = 0
      const swarm = startSwarm(bee.slot, boxCenterX(bee.body), startChain(world))
      expect([swarm.direction, swarm.x], `side ${side}`).toEqual([side, side === 1 ? 0 : WORLD_WIDTH])
      const steps = sweep(world, swarm)
      expect(Math.abs(steps - SWARM_SWEEP / STEP), `side ${side}`).toBeLessThanOrEqual(1)
      expect(swarm.x, `side ${side}`).toBe(side === 1 ? WORLD_WIDTH : 0)
      for (const pest of pests) {
        expect([pest.phase, pest.defeatedBy, pest.powered, pest.defeatCause], `side ${side}`).toEqual(['defeated', 0, true, 'other'])
      }
      expect(bubble.cargo, `side ${side}`).toEqual({ type: 'empty' })
      const met = world.events.flatMap(event => event.type === 'defeat' ? [event.x] : [])
      expect(met, `side ${side}`).toEqual(side === 1 ? [120, 220, 320, 420] : [420, 320, 220, 120])
      for (let i = 0; i < 600 && world.enemies.length > 0; i++) updateEnemies(world, STEP)
      expect(world.enemies, `side ${side}`).toHaveLength(0)
      const paid = world.items.filter(item => item.source === 'trophy').map(item => item.treat!)
      expect([...paid].sort(), `side ${side}`).toEqual(['acorn', 'hazelnut', 'rosehip', 'fig'].sort())
      expect(TROPHY_LADDER.slice(0, 4)).toEqual(['acorn', 'hazelnut', 'rosehip', 'fig'])
      expect(bee.trophyStep, `side ${side}`).toBe(4)
    }
  })

  it('a wandering boss takes SWARM_BOSS_SOAK hits from one swarm, once; a boss that does not wander takes none', () => {
    for (const wandering of [true, false]) {
      const { world, bee, boss } = bossArena()
      boss.wandering = wandering
      const before = boss.hp
      expect(before).toBeGreaterThan(SWARM_BOSS_SOAK)
      world.events.length = 0
      const swarm = startSwarm(bee.slot, boxCenterX(bee.body), startChain(world))
      sweep(world, swarm)
      const hits = wandering ? SWARM_BOSS_SOAK : 0
      expect(boss.hp, `wandering ${wandering}`).toBe(before - hits)
      expect(world.events.filter(event => event.type === 'boss-hit'), `wandering ${wandering}`).toHaveLength(hits)
      expect(bee.score, `wandering ${wandering}`).toBe(hits * BOSS_HIT_SCORE)
    }
  })
})
