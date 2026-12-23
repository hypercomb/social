// games/bubble/engine/campaign-play.spec.ts
//
// EVERY ROUND PLAYS. Two wandering bees play each round of the shipped
// campaign, each gem room, and a tall arena round climbing three screens, for
// a while: nothing may throw, and nothing may leave the round or stop being a
// number, the view included. Lives are topped up so the bees keep playing.

import { describe, expect, it } from 'vitest'
import { CAMPAIGN } from '../rounds/campaign.js'
import { GEM_ROOMS } from '../rounds/gem-rooms.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { MAX_ROUND_ROWS } from '../rounds/round-format.js'
import { arenaRound } from './arena.test.js'
import { BUBBLE_RADIUS, MAX_LIVES, WORLD_HEIGHT, WORLD_WIDTH } from './constants.js'
import { BubbleGame } from './game.js'
import { Random } from './random.js'
import type { Box, PlayerInput, World } from './types.js'

const PLAY_SECONDS = 25
/** A round takes well under a second alone; a busy machine gets room to spare. */
const ROUND_TIMEOUT = 30_000

/** Ledges to climb, four rows apart, alternating sides. */
const LEDGES_MIDDLE = '........==========............'
const LEDGES_SIDES = '==========..........=========='

/** A tall arena round: three screens of ledges with a trampoline, pests on
 *  every screen (the giant hornet among them), a gathering point a band, and
 *  a storm. The bees start halfway up, so the view follows them about. */
function tallArena(): RoundDefinition {
  const rows: Record<number, string> = {}
  for (let row = 4, i = 0; row <= 72; row += 4, i++) rows[row] = i % 2 ? LEDGES_SIDES : LEDGES_MIDDLE
  rows[71] = '...a....................A.....'
  rows[72] = '========..^^......============'
  rows[51] = '..........k...................'
  rows[60] = '.............g................'
  rows[39] = '...a..........................'
  rows[33] = '....................w.........'
  rows[15] = '..........m...................'
  rows[3] = '..........A...................'
  rows[43] = '..........1...2...............'
  return arenaRound(rows, {
    id: 'tall-arena',
    name: 'The tall arena',
    gather: { col: 15, row: 2 },
    // A lower band's point no higher than row 5 of its band, so its cluster stays in it.
    gathers: [{ col: 15, row: 2 }, { col: 15, row: 31 }, { col: 15, row: 57 }],
    hurry: 10,
    weather: 'storm',
  }, MAX_ROUND_ROWS)
}

function finiteBox(box: Box): boolean {
  return [box.x, box.y, box.w, box.h].every(Number.isFinite)
}

/** Where everything may be: inside the round, give or take what is wrapping or entering. */
function problems(world: World): string[] {
  const found: string[] = []
  const height = world.terrain.height
  if (!Number.isFinite(world.viewTop) || world.viewTop < 0 || world.viewTop > Math.max(0, height - WORLD_HEIGHT)) {
    found.push(`the view is at ${world.viewTop}`)
  }
  for (const player of world.players) {
    if (!finiteBox(player.body)) found.push(`bee ${player.slot} is not a number`)
    if (player.body.x < -1 || player.body.x + player.body.w > WORLD_WIDTH + 1) found.push(`bee ${player.slot} left the sides at x ${player.body.x}`)
    if (player.body.y < -player.body.h * 2 || player.body.y > height + player.body.h) found.push(`bee ${player.slot} left at y ${player.body.y}`)
  }
  for (const bubble of world.bubbles) {
    if (!Number.isFinite(bubble.x) || !Number.isFinite(bubble.y)) found.push(`bubble ${bubble.id} is not a number`)
    if (bubble.x < 0 || bubble.x > WORLD_WIDTH) found.push(`bubble ${bubble.id} left the sides at x ${bubble.x}`)
    if (bubble.y < BUBBLE_RADIUS - 1 || bubble.y > height + BUBBLE_RADIUS * 2) found.push(`bubble ${bubble.id} left at y ${bubble.y}`)
  }
  for (const enemy of world.enemies) {
    if (!finiteBox(enemy.body)) found.push(`${enemy.kind} ${enemy.id} is not a number`)
    if (enemy.phase !== 'defeated' && (enemy.body.x < -1 || enemy.body.x + enemy.body.w > WORLD_WIDTH + 1)) {
      found.push(`${enemy.kind} ${enemy.id} left the sides at x ${enemy.body.x}`)
    }
    if (enemy.body.y > height + enemy.body.h) found.push(`${enemy.kind} ${enemy.id} fell out of the round at y ${enemy.body.y}`)
  }
  if (world.boss && !finiteBox(world.boss.body)) found.push('the wax moth is not a number')
  for (const item of world.items) if (!finiteBox(item.body)) found.push(`item ${item.id} is not a number`)
  for (const drop of world.weather.drops) if (!Number.isFinite(drop.x) || !Number.isFinite(drop.y)) found.push(`raindrop ${drop.id} is not a number`)
  return found
}

/** A bee that wanders: walks a while one way, jumps now and then, blows often. */
function wanderer(random: Random): () => PlayerInput {
  let direction = random.facing() as number
  let walk = 0
  let tick = 0
  return () => {
    tick++
    if (--walk <= 0) {
      direction = random.chance(0.15) ? 0 : random.facing()
      walk = random.integer(20, 90)
    }
    return {
      left: direction < 0,
      right: direction > 0,
      jump: tick % random.integer(20, 50) < 3,
      blow: tick % 9 < 2,
    }
  }
}

/** Two wanderers play round `index` of `rounds` until it is left; what went wrong, by time. */
function wander(rounds: readonly RoundDefinition[], index: number, seed: number): string[] {
  const found: string[] = []
  const game = new BubbleGame({ rounds, seed })
  // A bot that holds jump plays with tap physics: the high jump only adds reach.
  for (const slot of [0, 1] as const) game.setBeeSwitch(slot, 'high-jump', false)
  game.start(2, index)
  const id = game.world.definition.id
  const random = new Random(seed + 1)
  const bees = [wanderer(new Random(random.fork())), wanderer(new Random(random.fork()))]
  for (let step = 0; step < PLAY_SECONDS * 60 && found.length < 20; step++) {
    for (const player of game.players) if (player.phase !== 'out') player.lives = MAX_LIVES
    game.step(bees.map(bee => bee()))
    game.drainEvents()
    if (game.roundIndex !== index || game.world.definition.id !== id) break
    for (const problem of problems(game.world)) found.push(`${id} at ${(step / 60).toFixed(2)} s: ${problem}`)
  }
  return found
}

describe('the shipped campaign', () => {
  // One test a round, so a failure names its round and no test runs long
  // enough to brush the timeout on a busy machine.
  it.each(CAMPAIGN.map((round, index) => [round.id, index] as const))('%s plays without trouble', (_id, index) => {
    expect(wander(CAMPAIGN, index, 1000 + index)).toEqual([])
  }, ROUND_TIMEOUT)
})

describe('the gem rooms', () => {
  const rooms = Object.values(GEM_ROOMS).filter((room): room is RoundDefinition => !!room)

  it('are all gem rooms', () => {
    for (const room of rooms) expect(room.kind, room.id).toBe('gem')
  })

  // Played as a round of their own: the detour that leads to one is game.spec's.
  for (const [i, room] of rooms.entries()) {
    it(`${room.id} plays without trouble`, () => {
      expect(wander([room], 0, 2000 + i)).toEqual([])
    }, ROUND_TIMEOUT)
  }
})

describe('a tall round', () => {
  it('plays without trouble, its view inside the round', () => {
    expect(wander([tallArena()], 0, 3000)).toEqual([])
  }, ROUND_TIMEOUT)
})
