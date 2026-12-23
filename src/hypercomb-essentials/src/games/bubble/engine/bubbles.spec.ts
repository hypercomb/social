// games/bubble/engine/bubbles.spec.ts

import { describe, expect, it } from 'vitest'
import { arenaRound, arenaWorld } from './arena.test.js'
import { blowBubble, floatingBubbleCount, popBubble, rewardChain, shoveBubble, spawnRisingBubble, updateBubbles } from './bubbles.js'
import {
  BEE_STINGER_SPEED, BOSS_SHOT_FACTOR, BUBBLE_LIFE, BUBBLE_RADIUS, CHAIN_DELAY, CLOVER_RANGE_FACTOR, ESCAPE_TIME, LETTER_LIFE,
  LETTER_SCORE, MAX_FLOATING_BUBBLES, MOUTH_HEIGHT, MOUTH_REACH, PLAYER_WIDTH, POP_SCORE, RISING_BUBBLE_SPEED, SHOT_DISTANCE_MAX,
  SHOT_DISTANCE_MIN, SHOT_SPEED, SHOT_TIME, STEP, THISTLE_FAN_ANGLE, TILE, WORLD_HEIGHT, WORLD_WIDTH,
} from './constants.js'
import { gatherPoint } from './currents.js'
import { createEnemy, trapEnemy } from './enemies.js'
import { boxCenterX, boxCenterY, distance } from './geometry.js'
import { defeatScore } from './items.js'
import { Random } from './random.js'
import type { BubbleState, EnemyState, PlayerState, World } from './types.js'
import { startChain, viewBottom } from './world.js'

const FLOOR_TOP = 25 * TILE

function run(world: World, steps: number): void {
  for (let i = 0; i < steps; i++) updateBubbles(world, STEP)
}

/** A floating bubble placed at (x, y). */
function floater(world: World, x: number, y: number): BubbleState {
  const bubble = blowBubble(world, world.players[0])
  bubble.x = x
  bubble.y = y
  bubble.vx = 0
  bubble.phase = 'float'
  bubble.phaseTime = 0
  return bubble
}

/** An ant caught in a floating bubble at (x, y). */
function trappedAnt(world: World, x: number, y: number): { ant: EnemyState; bubble: BubbleState } {
  const ant = createEnemy(world, 'ant', x, FLOOR_TOP, -1, { entering: false })
  const bubble = floater(world, x, y)
  trapEnemy(world, ant, bubble)
  expect(ant.phase).toBe('trapped')
  return { ant, bubble }
}

describe('a blown bubble', () => {
  it('shoots ahead of the bee, slows, and floats about four tiles on', () => {
    const { world, players: [bee] } = arenaWorld()
    const bubble = blowBubble(world, bee)
    const start = bubble.x
    expect(start).toBeGreaterThan(boxCenterX(bee.body))
    expect(bubble.phase).toBe('shot')
    expect(bubble.vx).toBe(SHOT_SPEED)
    expect(world.events).toContainEqual({ type: 'blow', player: 0 })
    run(world, Math.ceil(SHOT_TIME * 60) + 1)
    expect(bubble.phase).toBe('float')
    expect(bubble.x - start).toBeGreaterThan(3.5 * TILE)
    expect(bubble.x - start).toBeLessThan(4.2 * TILE)
  })

  it('stops at a wall and floats there', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 24: '...1....#.....................', 23: '........#.....................' }))
    const bubble = blowBubble(world, bee)
    run(world, 20)
    expect(bubble.phase).toBe('float')
    expect(bubble.x + BUBBLE_RADIUS).toBeLessThanOrEqual(9 * TILE + 0.001)
    expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)).toBe(false)
  })

  it('blown against a wall, appears at the bee instead of inside the wall', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 24: '...1.#........................', 23: '.....#........................' }))
    const bubble = blowBubble(world, bee)
    expect(bubble.x).toBe(boxCenterX(bee.body))
    expect(bubble.vx).toBe(0)
    expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)).toBe(false)
    run(world, Math.ceil(SHOT_TIME * 60) + 1)
    expect(bubble.phase).toBe('float')
  })

  it('blown by a bee pressed to a wall, clears the wall and floats away instead of climbing it', () => {
    for (const facing of [1, -1] as const) {
      const { world, players: [bee] } = arenaWorld()
      bee.facing = facing
      bee.body.x = facing === 1 ? 31 * TILE - PLAYER_WIDTH : TILE
      const bubble = blowBubble(world, bee)
      expect(Math.abs(bubble.vx)).toBe(0)
      expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS), `facing ${facing}`).toBe(false)
      expect(Math.abs(bubble.x - boxCenterX(bee.body))).toBeLessThanOrEqual(BUBBLE_RADIUS)
      for (let step = 0; step < 4 * 60; step++) {
        updateBubbles(world, STEP)
        expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS), `facing ${facing}, step ${step}`).toBe(false)
      }
    }
  })

  it('blown by a bee pressed to a wall low in a tall round, stays in its own screen', () => {
    const gathers = [{ col: 15, row: 3 }, { col: 15, row: 31 }, { col: 15, row: 57 }]
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { gathers }, 78))
    bee.facing = 1
    bee.body.x = 31 * TILE - PLAYER_WIDTH
    const bubble = blowBubble(world, bee)
    for (let step = 0; step < BUBBLE_LIFE * 60 - 1; step++) {
      updateBubbles(world, STEP)
      expect(bubble.y, `step ${step}`).toBeGreaterThan(2 * WORLD_HEIGHT)
    }
  })

  it('in the boss round flies faster and farther', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { kind: 'boss' }))
    const bubble = blowBubble(world, bee)
    expect(bubble.bossShot).toBe(true)
    expect(bubble.shotSpeed).toBeCloseTo(SHOT_SPEED * BOSS_SHOT_FACTOR)
    expect(bubble.shotTime).toBeCloseTo(SHOT_TIME * BOSS_SHOT_FACTOR)
  })

  it('clover carries it farther', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.powers.clover = true
    expect(blowBubble(world, bee).shotTime).toBeGreaterThan(SHOT_TIME)
  })

  it('never makes more than the most floating bubbles: the oldest empty one bursts', () => {
    const { world, players: [bee] } = arenaWorld()
    const first = blowBubble(world, bee)
    first.age = 5
    for (let i = 1; i < MAX_FLOATING_BUBBLES; i++) blowBubble(world, bee)
    expect(floatingBubbleCount(world)).toBe(MAX_FLOATING_BUBBLES)
    blowBubble(world, bee)
    expect(first.phase).toBe('popping')
    expect(floatingBubbleCount(world)).toBe(MAX_FLOATING_BUBBLES)
    expect(bee.score).toBe(0)
  })

  it('making room never bursts a bubble waiting on a chain, so the chain still reaches the pest past it', () => {
    const { world, players: [bee] } = arenaWorld()
    const link = BUBBLE_RADIUS * 2 + 1
    // A row: the bee touches A, W is the oldest empty bubble, and only W reaches the pest in P.
    const a = floater(world, 200, 300)
    const w = floater(world, 200 + link, 300)
    const { ant, bubble: p } = trappedAnt(world, 200 + 2 * link, 300)
    w.age = 10
    // Younger empty bubbles, well apart and far from the row, fill the screen.
    const fillers: BubbleState[] = []
    while (floatingBubbleCount(world) < MAX_FLOATING_BUBBLES) {
      const k = fillers.length
      fillers.push(floater(world, 60 + (k % 10) * 28, 60 + Math.floor(k / 10) * 28))
    }
    // A letter puts it one over, so the screen is still full once A bursts.
    const letter = spawnRisingBubble(world, { type: 'letter', letter: 0 })
    letter.rising = false
    letter.x = 450
    letter.y = 60
    expect(floatingBubbleCount(world)).toBe(MAX_FLOATING_BUBBLES + 1)

    const chain = startChain(world)
    popBubble(world, a, chain, 0)
    expect(w.popDelay).toBeGreaterThan(0)
    // The next step the bee blows, before W's turn.
    blowBubble(world, bee)
    expect(w.phase).toBe('float')
    expect(w.popDelay).toBeGreaterThan(0)
    expect(fillers[0].phase).toBe('popping')
    expect(floatingBubbleCount(world)).toBe(MAX_FLOATING_BUBBLES)

    run(world, 2 * Math.ceil(CHAIN_DELAY / STEP) + 2)
    expect(w.chainId).toBe(chain)
    expect(p.chainId).toBe(chain)
    expect(ant.phase).toBe('defeated')
    expect(bee.score).toBe(2 * POP_SCORE + defeatScore(1))
  })

  it('when every empty bubble is waiting on a chain, no room is made until the chain bursts it', () => {
    const { world, players: [bee] } = arenaWorld()
    const a = floater(world, 200, 300)
    const w = floater(world, 200 + BUBBLE_RADIUS * 2 + 1, 300)
    for (let k = 0; floatingBubbleCount(world) < MAX_FLOATING_BUBBLES + 1; k++) {
      const letter = spawnRisingBubble(world, { type: 'letter', letter: k % 5 })
      letter.rising = false
      letter.x = 60 + (k % 10) * 28
      letter.y = 60 + Math.floor(k / 10) * 28
    }
    const chain = startChain(world)
    popBubble(world, a, chain, 0)
    blowBubble(world, bee)
    expect(w.phase).toBe('float')
    expect(w.popDelay).toBeGreaterThan(0)
    expect(floatingBubbleCount(world)).toBe(MAX_FLOATING_BUBBLES + 1)
    run(world, Math.ceil(CHAIN_DELAY / STEP) + 1)
    expect(w.phase).toBe('popping')
    expect(w.chainId).toBe(chain)
    expect(floatingBubbleCount(world)).toBe(MAX_FLOATING_BUBBLES)
  })
})

describe('floating', () => {
  it('rises to the gathering point and the bubbles cluster there without stacking', () => {
    const { world } = arenaWorld()
    const bubbles = [100, 180, 260, 340, 420].map(x => floater(world, x, 160))
    run(world, 60 * 9)
    const home = gatherPoint(world)
    for (const bubble of bubbles) {
      expect(bubble.phase).toBe('float')
      expect(distance(bubble.x, bubble.y, home.x, home.y)).toBeLessThan(BUBBLE_RADIUS * 5)
    }
    for (let i = 0; i < bubbles.length; i++) {
      for (let j = i + 1; j < bubbles.length; j++) {
        expect(distance(bubbles[i].x, bubbles[i].y, bubbles[j].x, bubbles[j].y)).toBeGreaterThan(BUBBLE_RADIUS * 1.5)
      }
    }
  })

  it('slides out from under a block to the nearest opening', () => {
    const { world } = arenaWorld(arenaRound({ 10: '#########.......##############' }))
    const bubble = floater(world, 4 * TILE, 13 * TILE)
    run(world, 60 * 8)
    expect(bubble.y).toBeLessThan(10 * TILE)
    expect(bubble.x).toBeGreaterThan(10 * TILE)
  })

  it('follows a stream', () => {
    const { world } = arenaWorld(arenaRound({}, { streams: [{ col: 1, row: 10, width: 30, height: 6, direction: 'right' }] }))
    const bubble = floater(world, 5 * TILE, 13 * TILE)
    run(world, 60)
    expect(bubble.x).toBeGreaterThan(6 * TILE)
    expect(bubble.y).toBeCloseTo(13 * TILE, 0)
  })

  it('an empty bubble bursts by itself when it is old, for nothing', () => {
    const { world, players: [bee] } = arenaWorld()
    const bubble = floater(world, 200, 200)
    run(world, Math.floor(BUBBLE_LIFE * 60) - 2)
    expect(bubble.phase).toBe('float')
    run(world, 4)
    expect(bubble.phase).toBe('popping')
    expect(world.events).toContainEqual(expect.objectContaining({ type: 'pop', cargo: 'empty', chain: 0 }))
    expect(bee.score).toBe(0)
    run(world, 30)
    expect(world.bubbles).not.toContain(bubble)
  })

  it('a bubble caught in a block rises out of it', () => {
    const { world } = arenaWorld(arenaRound({ 12: '=============================='} ))
    const bubble = floater(world, 200, 12 * TILE + 8)
    run(world, 60)
    expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)).toBe(false)
    expect(bubble.y).toBeLessThan(12 * TILE)
  })
})

describe('a shove', () => {
  it('moves a floating bubble along x only, either way', () => {
    const { world } = arenaWorld()
    const bubble = floater(world, 200, 200)
    shoveBubble(world, bubble, 5)
    expect([bubble.x, bubble.y]).toEqual([205, 200])
    shoveBubble(world, bubble, -2)
    expect([bubble.x, bubble.y]).toEqual([203, 200])
  })

  it('stops at a block: a bubble against a wall stays, and can still be shoved away from it', () => {
    const { world } = arenaWorld(arenaRound({ 12: '..............#...............' }))
    // Resting against the right wall, and against the left side of a block.
    const atWall = floater(world, WORLD_WIDTH - TILE - BUBBLE_RADIUS, 200)
    const atBlock = floater(world, 15 * TILE - BUBBLE_RADIUS, 12 * TILE + TILE / 2)
    shoveBubble(world, atWall, 2)
    shoveBubble(world, atBlock, 2)
    expect(atWall.x).toBe(WORLD_WIDTH - TILE - BUBBLE_RADIUS)
    expect(atBlock.x).toBe(15 * TILE - BUBBLE_RADIUS)
    shoveBubble(world, atWall, -2)
    shoveBubble(world, atBlock, -2)
    expect(atWall.x).toBe(WORLD_WIDTH - TILE - BUBBLE_RADIUS - 2)
    expect(atBlock.x).toBe(15 * TILE - BUBBLE_RADIUS - 2)
    for (const bubble of [atWall, atBlock]) expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)).toBe(false)
  })
})

describe('popping', () => {
  it('a burst spreads to every touching bubble, one after another, in the same chain', () => {
    const { world, players: [bee] } = arenaWorld()
    const row = [200, 226, 252].map(x => floater(world, x, 240))
    const far = floater(world, 420, 240)
    const chain = startChain(world)
    popBubble(world, row[0], chain, 0)
    expect(row[1].phase).toBe('float')
    run(world, 12)
    for (const bubble of row) {
      expect(bubble.phase === 'popping' || !world.bubbles.includes(bubble)).toBe(true)
      expect(bubble.chainId).toBe(chain)
    }
    expect(far.phase).toBe('float')
    expect(bee.score).toBe(3 * POP_SCORE)
  })

  it('a letter popped by a bee is that bee\'s; a letter that floats away is lost', () => {
    const { world, players: [bee] } = arenaWorld()
    const letter = spawnRisingBubble(world, { type: 'letter', letter: 2 })
    popBubble(world, letter, startChain(world), 0)
    expect(bee.letters).toEqual([false, false, true, false, false])
    expect(bee.score).toBe(LETTER_SCORE)
    const lost = spawnRisingBubble(world, { type: 'letter', letter: 4 })
    run(world, Math.ceil(LETTER_LIFE * 60) + 2)
    expect(lost.phase === 'popping' || !world.bubbles.includes(lost)).toBe(true)
    expect(bee.letters[4]).toBe(false)
  })

  it('a stinger bubble makes its bee shoot its stinger; a honey bubble pours honey', () => {
    const { world } = arenaWorld()
    popBubble(world, spawnRisingBubble(world, { type: 'special', special: 'stinger' }), startChain(world), 0)
    expect(world.projectiles.map(projectile => projectile.kind)).toEqual(['bee-stinger'])
    popBubble(world, spawnRisingBubble(world, { type: 'special', special: 'honey' }), startChain(world), 0)
    expect(world.floods).toHaveLength(1)
  })

  it('a special that floats away is wasted', () => {
    const { world } = arenaWorld()
    const bubble = spawnRisingBubble(world, { type: 'special', special: 'stinger' })
    popBubble(world, bubble, 0, -1)
    expect(world.projectiles).toHaveLength(0)
  })

  it('a pest\'s bubble the chain has reached bursts in it, even a moment before the pest would break free', () => {
    const { world, players: [bee] } = arenaWorld()
    const { ant, bubble } = trappedAnt(world, 200, 200)
    bubble.trapped = ESCAPE_TIME - STEP * 1.5
    const touching = floater(world, 200 + BUBBLE_RADIUS * 2, 200)
    world.events.length = 0
    popBubble(world, touching, startChain(world), 0)
    expect(bubble.popDelay).toBeGreaterThan(0)
    run(world, Math.ceil(CHAIN_DELAY / STEP) + 1)
    expect(ant.phase).toBe('defeated')
    expect(world.events.map(event => event.type)).not.toContain('escape')
    expect(bee.score).toBe(POP_SCORE + defeatScore(1))
  })

  it('a bubble waiting on its chain neither bursts by itself nor moves before its turn', () => {
    const { world, players: [bee] } = arenaWorld()
    const letter = spawnRisingBubble(world, { type: 'letter', letter: 1 })
    letter.rising = false
    letter.x = 200
    letter.y = 200
    // Old enough to burst by itself, for nobody, this very step.
    letter.age = letter.life - STEP / 2
    const touching = floater(world, 200 + BUBBLE_RADIUS * 2, 200)
    // Overlapping the letter, so the two would push each other apart.
    floater(world, 200 - BUBBLE_RADIUS, 200)
    popBubble(world, touching, startChain(world), 0)
    expect(letter.popDelay).toBeGreaterThan(0)
    run(world, 1)
    expect(letter.phase).toBe('float')
    expect([letter.x, letter.y]).toEqual([200, 200])
    run(world, Math.ceil(CHAIN_DELAY / STEP))
    expect(letter.phase).toBe('popping')
    expect(letter.chainId).toBeGreaterThan(0)
    expect(bee.letters[1]).toBe(true)
  })
})

describe('a trapped pest', () => {
  it('breaks free after ESCAPE_TIME, angry, and its bubble is gone', () => {
    const { world } = arenaWorld()
    const { ant, bubble } = trappedAnt(world, 200, 200)
    world.events.length = 0
    const steps = Math.round(ESCAPE_TIME / STEP)
    run(world, steps - 2)
    expect(ant.phase).toBe('trapped')
    expect(world.bubbles).toContain(bubble)
    run(world, 4)
    expect(ant.phase).toBe('active')
    expect(ant.angry).toBe(true)
    expect(world.bubbles).not.toContain(bubble)
    expect(world.events.filter(event => event.type === 'escape')).toHaveLength(1)
  })
})

describe('rising bubbles', () => {
  it('come up through the floor and float once in open air', () => {
    const { world } = arenaWorld()
    const bubble = spawnRisingBubble(world, { type: 'letter', letter: 0 })
    expect(bubble.y).toBeGreaterThan(WORLD_HEIGHT)
    expect(bubble.rising).toBe(true)
    run(world, 150)
    expect(bubble.rising).toBe(false)
    expect(bubble.y).toBeLessThan(25 * TILE - BUBBLE_RADIUS + 0.001)
    expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)).toBe(false)
  })

  it('the third defeat in a chain sends up a letter, the others do not', () => {
    const { world } = arenaWorld()
    rewardChain(world, 2)
    rewardChain(world, 4)
    expect(world.bubbles).toHaveLength(0)
    rewardChain(world, 3)
    expect(world.bubbles).toHaveLength(1)
    expect(world.bubbles[0].cargo.type).toBe('letter')
  })
})

/** The bubbles still shooting, in the order they were blown. */
const shots = (world: World): BubbleState[] => world.bubbles.filter(bubble => bubble.phase === 'shot')

/** Run until the bubble stops shooting: how far it went along x. */
function shotTravel(world: World, bubble: BubbleState): number {
  const start = bubble.x
  for (let i = 0; i < 600 && bubble.phase === 'shot'; i++) updateBubbles(world, STEP)
  return bubble.x - start
}

/** A bee with the thistle on. */
function thistle(bee: PlayerState): PlayerState {
  bee.powers.thistle = true
  return bee
}

/** Fill the screen to MAX_FLOATING_BUBBLES with empty bubbles well apart, the first the oldest. */
function fillScreen(world: World): BubbleState[] {
  const fillers: BubbleState[] = []
  for (let k = 0; k < MAX_FLOATING_BUBBLES; k++) {
    const bubble = floater(world, 60 + (k % 10) * 28, 60 + Math.floor(k / 10) * 28)
    bubble.age = MAX_FLOATING_BUBBLES - k
    fillers.push(bubble)
  }
  return fillers
}

describe('the level shot', () => {
  it('is the bubble it always was', () => {
    const { world, players: [bee] } = arenaWorld()
    const bubble = blowBubble(world, bee)
    expect(bubble).toEqual({
      id: 1, x: boxCenterX(bee.body) + MOUTH_REACH, y: bee.body.y + bee.body.h * MOUTH_HEIGHT, vx: SHOT_SPEED, vy: 0,
      phase: 'shot', phaseTime: 0, age: 0, life: BUBBLE_LIFE, owner: 0, cargo: { type: 'empty' }, trapped: 0,
      escapeAt: ESCAPE_TIME, chainId: 0, poppedBy: -1, popDelay: 0, shotSpeed: SHOT_SPEED, shotTime: SHOT_TIME,
      shotAngle: 0, bossShot: false, squash: 0, rising: false, trapHold: 1,
    })
    expect(world.bubbles).toEqual([bubble])
    expect(world.events).toEqual([{ type: 'blow', player: 0 }])
  })

  it('moves exactly as it always has: x follows the plain slowing step by step, y and vy never change', () => {
    const { world, players: [bee] } = arenaWorld()
    const bubble = blowBubble(world, bee)
    const y = bubble.y
    let x = bubble.x
    let time = 0
    let steps = 0
    for (;;) {
      updateBubbles(world, STEP)
      time += STEP
      if (time >= SHOT_TIME) break
      x += 1 * SHOT_SPEED * Math.max(0, 1 - time / SHOT_TIME) * STEP
      steps++
      expect(bubble.x).toBe(x)
      expect(bubble.y).toBe(y)
      expect(bubble.vy).toBe(0)
    }
    expect(steps).toBe(21)
    expect(bubble.phase).toBe('float')
    expect(bubble.x).toBe(x)
  })
})

describe('the thistle', () => {
  it('on the ground blows a fan of three from one mouth point, level and two upward, with one blow', () => {
    const { world, players: [bee] } = arenaWorld()
    thistle(bee)
    expect(bee.grounded).toBe(true)
    const level = blowBubble(world, bee)
    expect(world.bubbles).toHaveLength(3)
    expect(world.bubbles[0]).toBe(level)
    expect(world.bubbles.map(bubble => bubble.shotAngle)).toEqual([0, THISTLE_FAN_ANGLE, 2 * THISTLE_FAN_ANGLE])
    for (const bubble of world.bubbles) {
      expect([bubble.x, bubble.y, bubble.shotSpeed, bubble.shotTime, bubble.owner, bubble.phase, bubble.cargo])
        .toEqual([level.x, level.y, SHOT_SPEED, SHOT_TIME, 0, 'shot', { type: 'empty' }])
      expect(bubble.vx).toBeCloseTo(SHOT_SPEED * Math.cos(bubble.shotAngle), 9)
      expect(bubble.vy).toBeCloseTo(-SHOT_SPEED * Math.sin(bubble.shotAngle), 9)
    }
    expect(level.vy).toBe(0)
    expect(new Set(world.bubbles.map(bubble => bubble.id)).size).toBe(3)
    expect(world.events).toEqual([{ type: 'blow', player: 0 }])
  })

  it('in the air blows level, up and down', () => {
    const { world, players: [bee] } = arenaWorld()
    thistle(bee)
    bee.body.y = 200
    bee.grounded = false
    blowBubble(world, bee)
    expect(world.bubbles.map(bubble => bubble.shotAngle)).toEqual([0, THISTLE_FAN_ANGLE, -THISTLE_FAN_ANGLE])
    expect(world.bubbles[2].vy).toBeGreaterThan(0)
  })

  it('opens the fan the way the bee faces', () => {
    const { world, players: [bee] } = arenaWorld()
    thistle(bee)
    bee.facing = -1
    bee.body.x = 300
    blowBubble(world, bee)
    for (const bubble of world.bubbles) expect(bubble.vx).toBeLessThan(0)
    run(world, 20)
    const [level, up, steep] = world.bubbles
    expect(level.x).toBeLessThan(300)
    expect(up.y).toBeLessThan(level.y)
    expect(steep.y).toBeLessThan(up.y)
  })

  it('sends each bubble the same distance along its own angle while they shoot', () => {
    const { world, players: [bee] } = arenaWorld()
    thistle(bee)
    const level = blowBubble(world, bee)
    const [x0, y0] = [level.x, level.y]
    run(world, 20)
    expect(shots(world)).toHaveLength(3)
    const gone = world.bubbles.map(bubble => distance(x0, y0, bubble.x, bubble.y))
    for (const bubble of world.bubbles) {
      expect(Math.atan2(y0 - bubble.y, bubble.x - x0)).toBeCloseTo(bubble.shotAngle, 9)
      expect(distance(x0, y0, bubble.x, bubble.y)).toBeCloseTo(gone[0], 9)
    }
    run(world, 3)
    expect(world.bubbles.every(bubble => bubble.phase === 'float')).toBe(true)
  })

  it('switched off, blows one bubble', () => {
    const { world, players: [bee] } = arenaWorld()
    thistle(bee).settings.switches.thistle = false
    blowBubble(world, bee)
    expect(world.bubbles).toHaveLength(1)
  })

  it('in the boss round blows only the level shot', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { kind: 'boss' }))
    thistle(bee)
    const bubble = blowBubble(world, bee)
    expect(world.bubbles).toEqual([bubble])
    expect(bubble.bossShot).toBe(true)
    expect(bubble.shotAngle).toBe(0)
  })

  it('against a wall blows a single bubble at the bee, and the generator is left alone', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 24: '...1.#........................', 23: '.....#........................' }))
    thistle(bee)
    const bubble = blowBubble(world, bee)
    expect(world.bubbles).toEqual([bubble])
    expect(bubble.x).toBe(boxCenterX(bee.body))
    expect(bubble.vx).toBe(0)
    run(world, 120)
    expect(world.random.next()).toBe(new Random(1).next())
  })

  it('near a wall, never blows two bubbles onto one point: at any gap the generator is left alone', () => {
    for (let gap = 14; gap <= 28; gap++) {
      const { world, players: [bee] } = arenaWorld(arenaRound({ 24: '.........#....................', 23: '.........#....................' }))
      thistle(bee)
      bee.facing = 1
      bee.body.x = 10 * TILE - gap - PLAYER_WIDTH
      blowBubble(world, bee)
      for (let step = 0; step < 120; step++) {
        updateBubbles(world, STEP)
        const floating = world.bubbles.filter(bubble => bubble.phase === 'float')
        for (let i = 0; i < floating.length; i++) {
          for (let j = i + 1; j < floating.length; j++) {
            expect(distance(floating[i].x, floating[i].y, floating[j].x, floating[j].y), `gap ${gap}, step ${step}`).toBeGreaterThan(0.01)
          }
        }
      }
      expect(world.random.next(), `gap ${gap}`).toBe(new Random(1).next())
    }
  })

  it('a fan bubble aimed down over a pit stops at the bottom of the round, never below it', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 25: '##..............................' }))
    thistle(bee)
    bee.powers.clover = true
    bee.settings.shotDistance = SHOT_DISTANCE_MAX
    bee.grounded = false
    bee.facing = 1
    bee.body.x = 3 * TILE
    bee.body.y = 380 - bee.body.h * MOUTH_HEIGHT
    blowBubble(world, bee)
    const down = world.bubbles.find(bubble => bubble.shotAngle < 0)
    expect(down).toBeDefined()
    let lowest = 0
    for (let step = 0; step < 3 * 60; step++) {
      updateBubbles(world, STEP)
      for (const bubble of world.bubbles) lowest = Math.max(lowest, bubble.y)
    }
    expect(lowest).toBeLessThanOrEqual(world.terrain.height - BUBBLE_RADIUS)
    expect(lowest).toBeGreaterThan(world.terrain.height - 2 * BUBBLE_RADIUS)
  })

  it('a fan bubble stops at a block and floats there while the level one flies on', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({ 21: '.....=========................' }))
    thistle(bee)
    const level = blowBubble(world, bee)
    const steep = world.bubbles[2]
    const start = steep.x
    for (let i = 0; i < 30 && steep.phase === 'shot'; i++) updateBubbles(world, STEP)
    expect(steep.phase).toBe('float')
    expect([steep.vx, steep.vy]).toEqual([0, 0])
    expect(level.phase).toBe('shot')
    expect(steep.x - start).toBeLessThan(level.x - start)
    expect(steep.x).toBeGreaterThan(6 * TILE)
    expect(steep.y).toBeGreaterThanOrEqual(22 * TILE + BUBBLE_RADIUS)
    expect(world.terrain.circleBlocked(steep.x, steep.y, BUBBLE_RADIUS)).toBe(false)
  })

  it('makes room for each bubble it adds: a full screen stays full, the three oldest burst', () => {
    const { world, players: [bee] } = arenaWorld()
    const fillers = fillScreen(world)
    thistle(bee)
    world.events.length = 0
    blowBubble(world, bee)
    expect(floatingBubbleCount(world)).toBe(MAX_FLOATING_BUBBLES)
    expect(fillers.slice(0, 3).map(bubble => bubble.phase)).toEqual(['popping', 'popping', 'popping'])
    expect(fillers.slice(3).every(bubble => bubble.phase === 'float')).toBe(true)
    expect(shots(world)).toHaveLength(3)
    expect(world.events.map(event => event.type)).toEqual(['pop', 'pop', 'pop', 'blow'])
    expect(bee.score).toBe(0)
  })

  it('blow after blow, never grows the screen past its limit', () => {
    const { world, players: [bee] } = arenaWorld()
    fillScreen(world)
    thistle(bee)
    for (let blow = 0; blow < 20; blow++) {
      blowBubble(world, bee)
      expect(floatingBubbleCount(world), `blow ${blow}`).toBeLessThanOrEqual(MAX_FLOATING_BUBBLES)
      run(world, 3)
    }
  })

  it('with nothing to burst, only the level bubble comes, and no bubble of the blow bursts another', () => {
    const { world, players: [bee] } = arenaWorld()
    for (let k = 0; floatingBubbleCount(world) < MAX_FLOATING_BUBBLES; k++) {
      const letter = spawnRisingBubble(world, { type: 'letter', letter: k % 5 })
      letter.rising = false
      letter.x = 60 + (k % 10) * 28
      letter.y = 60 + Math.floor(k / 10) * 28
    }
    thistle(bee)
    const level = blowBubble(world, bee)
    expect(level.phase).toBe('shot')
    expect(shots(world)).toEqual([level])
    expect(floatingBubbleCount(world)).toBe(MAX_FLOATING_BUBBLES + 1)
  })
})

describe('the bubble distance', () => {
  const travel = (setting: number, clover = false): { time: number; travel: number } => {
    const { world, players: [bee] } = arenaWorld()
    bee.settings.shotDistance = setting
    bee.powers.clover = clover
    const bubble = blowBubble(world, bee)
    return { time: bubble.shotTime, travel: shotTravel(world, bubble) }
  }

  it('carries a shot from half to double the plain distance, and three times with clover at the most', () => {
    const plain = travel(1)
    const cases = [[SHOT_DISTANCE_MIN, false, 0.5], [1, false, 1], [SHOT_DISTANCE_MAX, false, 2], [SHOT_DISTANCE_MAX, true, 2 * CLOVER_RANGE_FACTOR]] as const
    for (const [setting, clover, factor] of cases) {
      const shot = travel(setting, clover)
      expect(shot.time, `${setting} ${clover}`).toBeCloseTo(SHOT_TIME * factor, 12)
      // The shot slows evenly: it goes half its speed for its time, less under one step of travel.
      expect(SHOT_SPEED * shot.time / 2 - shot.travel).toBeGreaterThan(0)
      expect(SHOT_SPEED * shot.time / 2 - shot.travel).toBeLessThan(SHOT_SPEED * STEP)
      expect(Math.abs(shot.travel / plain.travel - factor)).toBeLessThan(factor * 0.06)
    }
  })

  it('holds a setting outside the slider to its ends, and reads one that is not a number as the plain distance', () => {
    expect(travel(SHOT_DISTANCE_MAX + 3, true)).toEqual(travel(SHOT_DISTANCE_MAX, true))
    expect(travel(0)).toEqual(travel(SHOT_DISTANCE_MIN))
    expect(travel(Number.NaN)).toEqual(travel(1))
  })

  it('reaches boss shots too', () => {
    const { world, players: [bee] } = arenaWorld(arenaRound({}, { kind: 'boss' }))
    bee.settings.shotDistance = SHOT_DISTANCE_MAX
    expect(blowBubble(world, bee).shotTime).toBeCloseTo(SHOT_TIME * SHOT_DISTANCE_MAX * BOSS_SHOT_FACTOR, 12)
  })
})

describe('in a tall round', () => {
  const TALL = 78
  const tall = (rows = {}): ReturnType<typeof arenaWorld> => arenaWorld(arenaRound(rows, {}, TALL))

  it('a bubble blown low keeps the height of the mouth: nothing holds it to one screen', () => {
    const { world, players: [bee] } = tall()
    expect(bee.body.y).toBeGreaterThan(WORLD_HEIGHT)
    const bubble = blowBubble(world, bee)
    expect(bubble.y).toBe(bee.body.y + bee.body.h * MOUTH_HEIGHT)
    expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)).toBe(false)
  })

  it('a bee below the bottom of the round blows just inside it, in one screen or three', () => {
    for (const { world, players: [bee] } of [arenaWorld(), tall()]) {
      bee.body.y = world.terrain.height + 5
      expect(blowBubble(world, bee).y).toBe(world.terrain.height - BUBBLE_RADIUS)
    }
  })

  it('a rising bubble comes in just below the view (in one screen, just below the floor, as always)', () => {
    expect(spawnRisingBubble(arenaWorld().world, { type: 'letter', letter: 0 }).y).toBe(WORLD_HEIGHT + BUBBLE_RADIUS)
    const { world } = tall()
    expect(spawnRisingBubble(world, { type: 'letter', letter: 0 }).y).toBe(WORLD_HEIGHT + BUBBLE_RADIUS)
    world.viewTop = 400
    expect(spawnRisingBubble(world, { type: 'letter', letter: 1 }).y).toBe(400 + WORLD_HEIGHT + BUBBLE_RADIUS)
    world.viewTop = world.terrain.height - WORLD_HEIGHT
    expect(spawnRisingBubble(world, { type: 'special', special: 'stinger' }).y).toBe(world.terrain.height + BUBBLE_RADIUS)
  })

  it('a rising bubble floats as soon as it is in open air inside the view', () => {
    const { world } = tall()
    world.viewTop = 400
    const bubble = spawnRisingBubble(world, { type: 'letter', letter: 0 })
    let steps = 0
    for (; bubble.rising && steps < 600; steps++) updateBubbles(world, STEP)
    expect(bubble.rising).toBe(false)
    expect(bubble.y).toBeLessThanOrEqual(viewBottom(world) - BUBBLE_RADIUS)
    expect(bubble.y).toBeGreaterThan(viewBottom(world) - BUBBLE_RADIUS - RISING_BUBBLE_SPEED * STEP - 1e-9)
    expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)).toBe(false)
  })

  it('a rising bubble that finds no open air in the view stops at its top, not the lid, and floats out', () => {
    const ledges: Record<number, string> = {}
    for (let row = 25; row <= 51; row++) ledges[row] = '='.repeat(30)
    const { world } = tall(ledges)
    world.viewTop = 400
    const bubble = spawnRisingBubble(world, { type: 'letter', letter: 0 })
    for (let steps = 0; bubble.rising && steps < 2000; steps++) updateBubbles(world, STEP)
    expect(bubble.rising).toBe(false)
    expect(bubble.y).toBeLessThanOrEqual(world.viewTop + BUBBLE_RADIUS)
    expect(bubble.y).toBeGreaterThan(world.viewTop + BUBBLE_RADIUS - RISING_BUBBLE_SPEED * STEP - 1e-9)
    run(world, 120)
    expect(world.terrain.circleBlocked(bubble.x, bubble.y, BUBBLE_RADIUS)).toBe(false)
    expect(bubble.y).toBeLessThan(world.viewTop)
  })
})

describe('the stinger bubble', () => {
  it('makes the bee that pops it shoot its own stinger from its middle, the way it faces, wherever the bubble is', () => {
    for (const facing of [1, -1] as const) {
      const { world, players: [bee] } = arenaWorld()
      bee.facing = facing
      const bubble = spawnRisingBubble(world, { type: 'special', special: 'stinger' })
      bubble.x = 400
      bubble.y = 100
      const chain = startChain(world)
      world.events.length = 0
      popBubble(world, bubble, chain, 0)
      const middle = { x: boxCenterX(bee.body), y: boxCenterY(bee.body) }
      expect(world.projectiles).toHaveLength(1)
      const [stinger] = world.projectiles
      expect(stinger).toMatchObject({ kind: 'bee-stinger', vx: facing * BEE_STINGER_SPEED, vy: 0, owner: 0, chainId: chain })
      expect(boxCenterX(stinger.body)).toBe(middle.x)
      expect(boxCenterY(stinger.body)).toBe(middle.y)
      expect(world.events).toContainEqual({ type: 'special', special: 'stinger', player: 0, ...middle })
      // The lightning is gone: no spark, and no spark special.
      expect(JSON.stringify(world.events)).not.toContain('spark')
    }
  })

  it('shoots the stinger of the bee whose chain reached it, links away from that bee', () => {
    const { world, players: [, blue] } = arenaWorld(arenaRound(), 2)
    blue.facing = -1
    const start = floater(world, 300, 150)
    const special = spawnRisingBubble(world, { type: 'special', special: 'stinger' })
    special.rising = false
    special.x = 300 + BUBBLE_RADIUS * 2
    special.y = 150
    const chain = startChain(world)
    popBubble(world, start, chain, 1)
    expect(world.projectiles).toHaveLength(0)
    run(world, Math.ceil(CHAIN_DELAY / STEP) + 1)
    expect(special.phase).toBe('popping')
    expect(world.projectiles).toHaveLength(1)
    expect(world.projectiles[0]).toMatchObject({ kind: 'bee-stinger', vx: -BEE_STINGER_SPEED, owner: 1, chainId: chain })
    expect(boxCenterX(world.projectiles[0].body)).toBeCloseTo(boxCenterX(blue.body), 9)
  })

  it('with no bee in play to shoot it, the bubble shoots it: the way its bee faces, or either way when nobody popped it', () => {
    const { world, players: [bee] } = arenaWorld()
    bee.phase = 'dying'
    bee.facing = -1
    const dying = spawnRisingBubble(world, { type: 'special', special: 'stinger' })
    dying.x = 300
    dying.y = 120
    popBubble(world, dying, startChain(world), 0)
    expect(world.projectiles[0]).toMatchObject({ kind: 'bee-stinger', vx: -BEE_STINGER_SPEED, owner: 0 })
    expect(boxCenterX(world.projectiles[0].body)).toBe(300)
    expect(boxCenterY(world.projectiles[0].body)).toBe(120)
    const ways = new Set<number>()
    for (let seed = 1; seed <= 12; seed++) {
      const { world: open } = arenaWorld(arenaRound(), 1, seed)
      const loose = spawnRisingBubble(open, { type: 'special', special: 'stinger' })
      loose.x = 200
      loose.y = 90
      open.events.length = 0
      popBubble(open, loose, startChain(open), -1)
      const [stinger] = open.projectiles
      expect(stinger).toMatchObject({ kind: 'bee-stinger', owner: -1 })
      expect(Math.abs(stinger.vx)).toBe(BEE_STINGER_SPEED)
      expect(boxCenterX(stinger.body)).toBe(200)
      expect(open.events).toContainEqual({ type: 'special', special: 'stinger', player: -1, x: 200, y: 90 })
      ways.add(stinger.vx)
    }
    expect(ways.size).toBe(2)
  })
})
