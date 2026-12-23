// games/bubble/engine/ladder.spec.ts
//
// The progressive points item: its growth pushed onto world.growths at
// LADDER_DELAY (the items lane grows it, on the farthest spot), the take, a
// lying item counted as taken when the round is won, and the climb a round
// leaves behind: one more, unchanged, or back to 0. Then, in a game, the climb
// carried round to round, the large item's value, and a warp and a continue
// that keep the climb. Nothing here draws from world.random.

import { describe, expect, it, vi } from 'vitest'
import { arenaPlan, arenaRound, arenaWorld } from './arena.test.js'
import type { PlannedRound, PlannedWorld } from './campaign-plan.js'
import { ITEM_SIZE, LADDER_DELAY, LADDER_LIFE, STEP, TILE } from './constants.js'
import { BubbleGame } from './game.js'
import { finishLadder, leaveLadder, noteLadderTaken, tickLadder } from './ladder.js'
import type { ItemState, LadderRow, LadderState, SectionLayout, World } from './types.js'
import { IDLE_INPUT } from './types.js'
import { nextEntityId } from './world.js'

function ladderOf(fields: Partial<LadderState> = {}): LadderState {
  return { row: 'meadow-ladder', look: 'clover-bun', value: 1000, step: 2, large: false, grown: false, taken: false, ...fields }
}

/** An arena world holding this ladder, in play, its events emptied. */
function withLadder(ladder: LadderState | null = ladderOf(), players: 1 | 2 = 1): World {
  const { world } = arenaWorld(arenaRound(), players)
  world.ladder = ladder
  world.events.length = 0
  return world
}

/** The ladder item lying on the floor at this column, as the items lane grows it. */
function ladderItem(world: World, col: number): ItemState {
  const ladder = world.ladder
  if (!ladder) throw new Error('no ladder')
  const floorTop = (world.round.cells.length - 1) * TILE
  return {
    id: nextEntityId(world), kind: 'treat', treat: ladder.look, power: null, keepsake: null, passive: null,
    row: ladder.row, source: 'ladder', large: ladder.large, value: ladder.value,
    body: { x: col * TILE, y: floorTop - ITEM_SIZE, w: ITEM_SIZE, h: ITEM_SIZE },
    vy: 0, grounded: true, age: 0, life: LADDER_LIFE, floating: false, shielded: false,
  }
}

const ladderEvents = (world: World) => world.events.filter(event => event.type === 'ladder')
const itemMiddle = (item: ItemState) => ({ x: item.body.x + item.body.w / 2, y: item.body.y + item.body.h / 2 })

describe('the growth', () => {
  it('is pushed onto growths once LADDER_DELAY of play has passed, and once only', () => {
    const world = withLadder()
    world.playTime = LADDER_DELAY - STEP
    tickLadder(world, STEP)
    expect(world.growths).toEqual([])
    world.playTime = LADDER_DELAY
    tickLadder(world, STEP)
    expect(world.growths).toEqual([{ kind: 'ladder' }])
    // Still waiting its turn: not pushed again.
    world.playTime += STEP
    tickLadder(world, STEP)
    expect(world.growths).toEqual([{ kind: 'ladder' }])
    // It grew: seen lying, the ladder has grown, and it is never pushed again,
    // not even once the item is gone.
    world.growths.length = 0
    world.items.push(ladderItem(world, 20))
    tickLadder(world, STEP)
    expect(world.ladder?.grown).toBe(true)
    world.items.length = 0
    for (let i = 0; i < 60; i++) tickLadder(world, STEP)
    expect(world.growths).toEqual([])
    expect(world.events).toEqual([])
  })

  it('is never pushed without a ladder, once taken, or outside a numbered round', () => {
    const none = withLadder(null)
    none.playTime = LADDER_DELAY
    tickLadder(none, STEP)
    expect(none.growths).toEqual([])
    const taken = withLadder(ladderOf({ taken: true }))
    taken.playTime = LADDER_DELAY
    tickLadder(taken, STEP)
    expect(taken.growths).toEqual([])
    const { world: bonus } = arenaWorld(arenaRound({}, { kind: 'bonus' }))
    bonus.ladder = ladderOf()
    bonus.playTime = LADDER_DELAY
    tickLadder(bonus, STEP)
    expect(bonus.growths).toEqual([])
  })
})

describe('the take', () => {
  it('a bee taking the ladder item notes it, and \'take\' sounds where it lay', () => {
    const world = withLadder()
    const item = ladderItem(world, 20)
    noteLadderTaken(world, item)
    expect(world.ladder).toMatchObject({ grown: true, taken: true })
    expect(ladderEvents(world)).toEqual([{ type: 'ladder', phase: 'take', step: 2, value: 1000, large: false, ...itemMiddle(item) }])
    noteLadderTaken(world, item)
    expect(ladderEvents(world)).toHaveLength(1)
  })

  it('any other item is not the ladder\'s', () => {
    const world = withLadder()
    noteLadderTaken(world, { ...ladderItem(world, 20), source: 'task' })
    noteLadderTaken(world, { ...ladderItem(world, 20), source: 'drop' })
    expect(world.ladder).toMatchObject({ grown: false, taken: false })
    expect(world.events).toEqual([])
  })
})

describe('a won round', () => {
  it('counts the item still lying as taken: its value goes to the nearest playing bee', () => {
    const world = withLadder(ladderOf(), 2)
    const item = ladderItem(world, 28)
    world.items.push(item)
    const before = world.players.map(player => player.score)
    finishLadder(world)
    expect(world.items).toEqual([])
    expect(world.ladder).toMatchObject({ grown: true, taken: true })
    // The blue bee starts on the right, nearer the item.
    expect(world.players[1].score - before[1]).toBe(1000)
    expect(world.players[0].score).toBe(before[0])
    expect(ladderEvents(world)).toEqual([{ type: 'ladder', phase: 'take', step: 2, value: 1000, large: false, ...itemMiddle(item) }])
  })

  it('a tie goes to slot 0', () => {
    const world = withLadder(ladderOf(), 2)
    const item = ladderItem(world, 20)
    world.items.push(item)
    const middle = itemMiddle(item)
    for (const [slot, side] of [[0, -1], [1, 1]] as const) {
      const body = world.players[slot].body
      body.x = middle.x + side * 3 * TILE - body.w / 2
      body.y = middle.y - body.h / 2
    }
    finishLadder(world)
    expect(world.players[0].score).toBe(1000)
    expect(world.players[1].score).toBe(0)
  })

  it('an item that never grew, or is gone, gives nothing', () => {
    const world = withLadder()
    finishLadder(world)
    expect(world.ladder).toMatchObject({ grown: false, taken: false })
    expect(world.events).toEqual([])
    expect(world.players[0].score).toBe(0)
  })
})

describe('leaving the round', () => {
  it('leaves the climb unchanged when the item never grew, its growth still waiting included', () => {
    const world = withLadder()
    expect(leaveLadder(world, 3)).toBe(3)
    world.growths.push({ kind: 'ladder' })
    expect(leaveLadder(world, 3)).toBe(3)
    expect(world.events).toEqual([])
    expect(leaveLadder(withLadder(null), 3)).toBe(3)
  })

  it('climbs one when the item was taken', () => {
    const world = withLadder()
    noteLadderTaken(world, ladderItem(world, 20))
    world.events.length = 0
    expect(leaveLadder(world, 3)).toBe(4)
    expect(world.events).toEqual([])
  })

  it('starts again at 0 when it grew and was missed, and \'miss\' sounds', () => {
    const world = withLadder(ladderOf({ grown: true }))
    expect(leaveLadder(world, 3)).toBe(0)
    expect(ladderEvents(world)).toMatchObject([{ type: 'ladder', phase: 'miss', step: 2, value: 1000, large: false }])
  })

  it('starts again at 0 after the large item, taken or missed', () => {
    const taken = withLadder(ladderOf({ large: true, grown: true, taken: true }))
    expect(leaveLadder(taken, 5)).toBe(0)
    expect(taken.events).toEqual([])
    const missed = withLadder(ladderOf({ large: true, grown: true }))
    expect(leaveLadder(missed, 5)).toBe(0)
    expect(ladderEvents(missed)).toMatchObject([{ phase: 'miss', large: true }])
  })

  it('an item that grew during the clear and still lies counts as taken', () => {
    const world = withLadder()
    const item = ladderItem(world, 20)
    world.items.push(item)
    expect(leaveLadder(world, 1)).toBe(2)
    expect(world.items).toEqual([])
    expect(world.players[0].score).toBe(1000)
    expect(ladderEvents(world)).toEqual([{ type: 'ladder', phase: 'take', step: 2, value: 1000, large: false, ...itemMiddle(item) }])
  })

  it('outside a numbered round the climb is untouched', () => {
    const { world } = arenaWorld(arenaRound({}, { kind: 'bonus' }))
    world.ladder = ladderOf({ grown: true })
    expect(leaveLadder(world, 4)).toBe(4)
    expect(world.events).toEqual([])
  })

  it('nothing is drawn from the round\'s random stream', () => {
    const world = withLadder(ladderOf(), 2)
    const next = vi.spyOn(world.random, 'next')
    world.playTime = LADDER_DELAY
    tickLadder(world, STEP)
    world.items.push(ladderItem(world, 20))
    tickLadder(world, STEP)
    finishLadder(world)
    leaveLadder(world, 2)
    const missed = withLadder(ladderOf({ grown: true }))
    const missedNext = vi.spyOn(missed.random, 'next')
    leaveLadder(missed, 2)
    expect(next).not.toHaveBeenCalled()
    expect(missedNext).not.toHaveBeenCalled()
  })
})

// ── in a game ────────────────────────────────────────────────────────────

const LADDER: LadderRow = {
  id: 'meadow-ladder',
  steps: [{ look: 'clover-bun', value: 1000 }, { look: 'clover-bun', value: 2000 }, { look: 'clover-bun', value: 3000 }],
  large: { look: 'meadow-hamper', base: 10000, perClimb: 1500 },
}

/** One world of `slots` empty arena rounds with the ladder: each round is won
 *  on its first step in play. */
function ladderPlan(slots: number) {
  const easy = Array.from({ length: slots }, (_, slot) => slot + 1)
  const layout: SectionLayout = {
    id: 'standard', name: 'Standard', slots, fixed: [], tall: [], easy, hard: [],
    gate: null, challenge: null, wander: null, bonus: null, keepsakes: null, tasks: [],
  }
  const round = (id: string): PlannedRound => ({ sig: id, definition: arenaRound({}, { id }) })
  const world: PlannedWorld = {
    id: 'w0', name: 'World 0', look: 'meadow', layout, fixed: {},
    easy: ['a', 'b', 'c', 'd'].map(id => round(`easy-${id}`)), hard: [], bonus: [],
    gem: null, boss: null, maze: null, keepsakes: null, keepsakeNames: null, ladder: LADDER, offers: [], tasks: [],
  }
  return arenaPlan(world)
}

/** Step until round `index`'s intro. */
function toIntroOf(game: BubbleGame, index: number): void {
  for (let i = 0; i < 2000 && !(game.state === 'intro' && game.roundIndex === index); i++) game.step([IDLE_INPUT])
  expect([game.state, game.roundIndex]).toEqual(['intro', index])
}

/** In the intro, lay the round's ladder item far from the yellow bee, as if it had grown. */
function layLadderItem(game: BubbleGame): void {
  game.world.items.push(ladderItem(game.world, 26))
}

describe('the climb in a game', () => {
  it('climbs a step a round while the item is taken, and the large item is worth base + perClimb × climb', () => {
    const game = new BubbleGame({ rounds: [arenaRound()] })
    game.start(1, 0, { seed: 3, plan: ladderPlan(4) })
    const seen: Array<[number, number, boolean]> = []
    for (let index = 0; index < 4; index++) {
      toIntroOf(game, index)
      const ladder = game.world.ladder
      if (!ladder) throw new Error('no ladder')
      seen.push([ladder.step, ladder.value, ladder.large])
      layLadderItem(game)
    }
    expect(seen).toEqual([[0, 1000, false], [1, 2000, false], [2, 3000, false], [3, 10000 + 1500 * 3, true]])
  })

  it('a missed item starts the climb again; a round where it never grew leaves it', () => {
    const game = new BubbleGame({ rounds: [arenaRound()] })
    game.start(1, 0, { seed: 3, plan: ladderPlan(6) })
    toIntroOf(game, 0)
    layLadderItem(game)
    toIntroOf(game, 1)
    layLadderItem(game)
    // Round 2: nothing grows (it is won before LADDER_DELAY).
    toIntroOf(game, 2)
    expect(game.world.ladder?.step).toBe(2)
    // Round 3: it grew and was gone before the win.
    toIntroOf(game, 3)
    expect(game.world.ladder?.step).toBe(2)
    const ladder = game.world.ladder
    if (ladder) ladder.grown = true
    toIntroOf(game, 4)
    expect(game.world.ladder?.step).toBe(0)
  })

  it('a warp keeps the climb: the rounds it skips change nothing', () => {
    const game = new BubbleGame({ rounds: [arenaRound()] })
    game.start(1, 0, { seed: 3, plan: ladderPlan(8) })
    toIntroOf(game, 0)
    layLadderItem(game)
    toIntroOf(game, 1)
    layLadderItem(game)
    // A dandelion cuts the round short and carries the bees two rounds on;
    // the item still lying counts as taken.
    game.world.warp = 2
    toIntroOf(game, 3)
    expect(game.world.ladder?.step).toBe(2)
  })

  it('a continue keeps the climb', () => {
    const game = new BubbleGame({ rounds: [arenaRound()] })
    game.start(1, 0, { seed: 3, plan: ladderPlan(6) })
    toIntroOf(game, 0)
    layLadderItem(game)
    toIntroOf(game, 1)
    expect(game.world.ladder?.step).toBe(1)
    game.players[0].phase = 'out'
    for (let i = 0; i < 2000 && game.state !== 'gameover'; i++) game.step([IDLE_INPUT])
    expect(game.state).toBe('gameover')
    expect(game.continueGame()).toBe(true)
    expect(game.roundIndex).toBe(1)
    expect(game.world.ladder?.step).toBe(1)
  })
})
