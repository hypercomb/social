// games/bubble/engine/tasks.spec.ts
//
// A round's task: every word met and missed, the clock that runs only in
// play, the reward pushed onto world.growths (never grown here: the items
// lane grows it), the quiet miss, and no task outside a numbered round.

import { describe, expect, it, vi } from 'vitest'
import { arenaPlan, arenaRound, arenaWorld } from './arena.test.js'
import type { PlannedRound, PlannedTask, PlannedWorld } from './campaign-plan.js'
import { layOutCampaign } from './campaign-plan.js'
import { STEP, TILE } from './constants.js'
import { BubbleGame } from './game.js'
import { finishTask, watchTask } from './tasks.js'
import type { GameEvent, PlayerSlot, SectionLayout, TaskReward, TaskState, TaskWord, World } from './types.js'
import { IDLE_INPUT } from './types.js'

const REWARD: TaskReward = Object.freeze({ kind: 'item', item: 'meadow-clover', effect: 'clover' })

/** An open task as a round starts it: nothing counted, its clock full. */
function taskOf(word: TaskWord, fields: Partial<TaskState> = {}): TaskState {
  const seconds = fields.seconds ?? 30
  const timed = !['no-floor', 'few-blows', 'unhurt'].includes(word)
  return {
    row: 'meadow-task-1', word, count: 3, seconds, pest: null, reward: REWARD,
    progress: 0, clock: timed ? seconds : Infinity, state: 'open', floorArmed: [false, false], missedAt: null,
    ...fields,
  }
}

/** An arena world holding this task, its events emptied. */
function withTask(task: TaskState, players: 1 | 2 = 1): World {
  const { world } = arenaWorld(arenaRound(), players)
  world.task = task
  world.events.length = 0
  return world
}

/** One step in play: these events happened, then the task is watched. */
function stepWith(world: World, ...events: GameEvent[]): void {
  world.events.length = 0
  world.events.push(...events)
  watchTask(world, STEP)
}

const taskEvents = (world: World): GameEvent[] => world.events.filter(event => event.type === 'task')
const beeAt = (world: World, slot: PlayerSlot) => {
  const body = world.players[slot].body
  return { x: body.x + body.w / 2, y: body.y + body.h / 2 }
}

/** The event each counted word counts, from this bee. */
function countedEvent(word: TaskWord, player: PlayerSlot, chain = 1): GameEvent {
  const at = { x: 100, y: 100 }
  switch (word) {
    case 'chain':
      return { type: 'defeat', kind: 'ant', chain, score: 1000, player, shielded: false, factor: 1, ...at }
    case 'letters': return { type: 'letter', player, letter: 0 }
    case 'trap': return { type: 'trap', kind: 'ant', player, ...at }
    case 'treats': return { type: 'collect', player, item: 'berry', value: 500, source: 'drop', ...at }
    case 'bounces': return { type: 'bounce', player, ...at }
    case 'specials': return { type: 'special', special: 'stinger', player, ...at }
    default: throw new Error(`${word} is not counted by an event`)
  }
}

const COUNTED: readonly TaskWord[] = ['chain', 'letters', 'trap', 'treats', 'bounces', 'specials']

describe('a counted word', () => {
  it.each(COUNTED)('%s: met on its count, at the bee that made it, with the reward pushed onto growths', word => {
    const world = withTask(taskOf(word, { count: 3, pest: 'ant' }), 2)
    for (let i = 1; i < 3; i++) {
      stepWith(world, countedEvent(word, 1, i))
      expect(world.task?.state).toBe('open')
      expect(world.task?.progress).toBe(i)
    }
    expect(world.growths).toEqual([])
    stepWith(world, countedEvent(word, 1, 3))
    expect(world.task?.state).toBe('done')
    const { x, y } = beeAt(world, 1)
    expect(taskEvents(world)).toEqual([{ type: 'task', phase: 'done', word, player: 1, x, y }])
    expect(world.growths).toEqual([{ kind: 'reward', reward: REWARD, row: 'meadow-task-1', player: 1, x, y }])
    // Met once: more counts change nothing.
    stepWith(world, countedEvent(word, 0, 4))
    expect(world.growths).toHaveLength(1)
    expect(taskEvents(world)).toEqual([])
  })

  it.each(COUNTED)('%s: missed quietly when its clock runs out, and nothing grows', word => {
    const world = withTask(taskOf(word, { count: 3, seconds: 10, pest: 'ant' }))
    stepWith(world, countedEvent(word, 0, 2))
    const steps = Math.round(10 / STEP)
    for (let i = 1; i < steps - 1; i++) stepWith(world)
    expect(world.task?.state).toBe('open')
    stepWith(world)
    stepWith(world)
    expect(world.task?.state).toBe('missed')
    expect(world.task?.clock).toBe(0)
    expect(world.growths).toEqual([])
  })

  it('a chain counts its longest chain, not its defeats', () => {
    const world = withTask(taskOf('chain', { count: 3 }))
    for (let i = 0; i < 5; i++) stepWith(world, countedEvent('chain', 0, 1))
    expect(world.task?.state).toBe('open')
    stepWith(world, countedEvent('chain', 0, 2), countedEvent('chain', 0, 3))
    expect(world.task?.state).toBe('done')
  })

  it('a trap counts only its own pest', () => {
    const world = withTask(taskOf('trap', { count: 1, pest: 'wasp' }))
    stepWith(world, { type: 'trap', kind: 'ant', player: 0, x: 0, y: 0 })
    expect(world.task?.progress).toBe(0)
    stepWith(world, { type: 'trap', kind: 'wasp', player: 0, x: 0, y: 0 })
    expect(world.task?.state).toBe('done')
  })

  it('treats count only a pest\'s drop, never the ladder item, a reward or a power-up', () => {
    const world = withTask(taskOf('treats', { count: 1 }))
    for (const source of ['ladder', 'task', 'keepsake', 'tally', 'trophy', 'power-up'] as const) {
      stepWith(world, { type: 'collect', player: 0, item: 'berry', value: 500, source, x: 0, y: 0 })
    }
    expect(world.task?.progress).toBe(0)
    stepWith(world, countedEvent('treats', 0))
    expect(world.task?.state).toBe('done')
  })

  it('a pest beaten by no bee is met by the bee with the higher score', () => {
    const world = withTask(taskOf('chain', { count: 1 }), 2)
    world.players[1].score = 500
    stepWith(world, countedEvent('chain', -1 as PlayerSlot, 1))
    expect(taskEvents(world)[0]).toMatchObject({ phase: 'done', player: 1 })
  })

  it('a counted word still short when the round is won is missed, quietly', () => {
    const world = withTask(taskOf('bounces', { count: 3 }))
    stepWith(world, countedEvent('bounces', 0))
    world.events.length = 0
    finishTask(world)
    expect(world.task?.state).toBe('missed')
    expect(taskEvents(world)).toMatchObject([{ type: 'task', phase: 'missed', word: 'bounces', player: -1 }])
    expect(world.growths).toEqual([])
  })
})

describe('the clock', () => {
  it('runs down a step at a time only while the task is watched', () => {
    const world = withTask(taskOf('letters', { seconds: 30 }))
    for (let i = 0; i < 60; i++) stepWith(world)
    expect(world.task?.clock).toBeCloseTo(29, 9)
  })

  it('a word judged at the clear has no clock and is never missed on time', () => {
    for (const word of ['no-floor', 'few-blows', 'unhurt'] as const) {
      const world = withTask(taskOf(word, { count: 5 }))
      for (let i = 0; i < 3000; i++) stepWith(world)
      expect(world.task?.state).toBe('open')
      expect(world.task?.clock).toBe(Infinity)
    }
  })

  it('in a game, stands still in the intro and the clear, and runs in play', () => {
    const layout: SectionLayout = {
      id: 'standard', name: 'Standard', slots: 3, fixed: [], tall: [], easy: [1, 2, 3], hard: [],
      gate: null, challenge: null, wander: null, bonus: null, keepsakes: null, tasks: [1, 2, 3],
    }
    const round = (id: string): PlannedRound => ({ sig: id, definition: arenaRound({}, { id }) })
    const task: PlannedTask = {
      sig: 'task-sig', id: 'any-task-1', word: 'bounces', count: 3, seconds: 30, pest: null, reward: REWARD,
      world: 'any', tier: 'any',
    }
    const world: PlannedWorld = {
      id: 'w0', name: 'World 0', look: 'meadow', layout, fixed: {},
      easy: [round('easy-a'), round('easy-b'), round('easy-c')], hard: [], bonus: [],
      gem: null, boss: null, maze: null, keepsakes: null, keepsakeNames: null, ladder: null, offers: [], tasks: [task],
    }
    const plan = arenaPlan(world)
    let seed = 1
    while (!layOutCampaign(plan, seed, 1)[0].task) seed++
    const game = new BubbleGame({ rounds: [arenaRound()] })
    game.start(1, 0, { seed, plan })
    expect(game.world.task?.word).toBe('bounces')
    while (game.state === 'intro') {
      expect(game.world.task?.clock).toBe(30)
      game.step([IDLE_INPUT])
    }
    expect(game.state).toBe('playing')
    expect(game.world.task?.clock).toBe(30)
    game.step([IDLE_INPUT])
    // An empty arena is won on its first step in play: the clock ran that step only.
    expect(game.world.task?.clock).toBeCloseTo(30 - STEP, 9)
    expect(game.state).toBe('clear')
    for (let i = 0; i < 30; i++) game.step([IDLE_INPUT])
    expect(game.world.task?.clock).toBeCloseTo(30 - STEP, 9)
  })
})

describe('the words judged at the clear', () => {
  it('quick-clear: met at the win by the bee with the higher score, slot 0 on a tie', () => {
    const tie = withTask(taskOf('quick-clear', { seconds: 40 }), 2)
    stepWith(tie)
    finishTask(tie)
    expect(tie.task?.state).toBe('done')
    expect(tie.growths).toEqual([{ kind: 'reward', reward: REWARD, row: 'meadow-task-1', player: 0, ...beeAt(tie, 0) }])
    const ahead = withTask(taskOf('quick-clear', { seconds: 40 }), 2)
    ahead.players[1].score = 10
    finishTask(ahead)
    expect(ahead.growths).toMatchObject([{ kind: 'reward', player: 1 }])
  })

  it('quick-clear: missed once its time is up, and the win then gives nothing', () => {
    const world = withTask(taskOf('quick-clear', { seconds: 1 }))
    for (let i = 0; i < Math.round(1 / STEP) + 1; i++) stepWith(world)
    expect(world.task?.state).toBe('missed')
    world.events.length = 0
    finishTask(world)
    expect(world.task?.state).toBe('missed')
    expect(taskEvents(world)).toEqual([])
    expect(world.growths).toEqual([])
  })

  it('few-blows: blows up to the count are met at the win; one more misses it at that bee', () => {
    const met = withTask(taskOf('few-blows', { count: 3 }))
    for (let i = 0; i < 3; i++) stepWith(met, { type: 'blow', player: 0 })
    expect(met.task?.state).toBe('open')
    finishTask(met)
    expect(met.task?.state).toBe('done')
    const missed = withTask(taskOf('few-blows', { count: 3 }), 2)
    for (let i = 0; i < 3; i++) stepWith(missed, { type: 'blow', player: 0 })
    stepWith(missed, { type: 'blow', player: 1 })
    expect(missed.task?.state).toBe('missed')
    expect(taskEvents(missed)).toEqual([{ type: 'task', phase: 'missed', word: 'few-blows', player: 1, ...beeAt(missed, 1) }])
    finishTask(missed)
    expect(missed.growths).toEqual([])
  })

  it('unhurt: a lost life misses it; a round won without one meets it', () => {
    const hurt = withTask(taskOf('unhurt'))
    stepWith(hurt, { type: 'death', player: 0, x: 0, y: 0 })
    expect(hurt.task?.state).toBe('missed')
    finishTask(hurt)
    expect(hurt.growths).toEqual([])
    const whole = withTask(taskOf('unhurt'))
    for (let i = 0; i < 100; i++) stepWith(whole)
    finishTask(whole)
    expect(whole.task?.state).toBe('done')
    expect(whole.growths).toHaveLength(1)
  })
})

describe('no floor', () => {
  const floorTop = (world: World): number => (world.round.cells.length - 1) * TILE

  it('a bee waiting on its start does not miss it; leaving the floor and landing back does', () => {
    const world = withTask(taskOf('no-floor'))
    const bee = world.players[0]
    for (let i = 0; i < 300; i++) stepWith(world)
    expect(world.task?.state).toBe('open')
    expect(world.task?.floorArmed).toEqual([false, false])
    bee.grounded = false
    stepWith(world)
    expect(world.task?.floorArmed[0]).toBe(true)
    expect(world.task?.state).toBe('open')
    bee.grounded = true
    stepWith(world)
    expect(world.task?.state).toBe('missed')
    expect(taskEvents(world)).toEqual([{ type: 'task', phase: 'missed', word: 'no-floor', player: 0, ...beeAt(world, 0) }])
    expect(world.growths).toEqual([])
  })

  it('a bee standing on a ledge is armed and has not missed it; the win meets it', () => {
    const world = withTask(taskOf('no-floor'))
    const bee = world.players[0]
    expect(bee.body.y + bee.body.h).toBe(floorTop(world))
    bee.body.y -= 4 * TILE
    stepWith(world)
    expect(world.task?.floorArmed[0]).toBe(true)
    expect(world.task?.state).toBe('open')
    finishTask(world)
    expect(world.task?.state).toBe('done')
  })

  it('a tumbling bee is disarmed: back at its start on the floor, it has not missed it', () => {
    const world = withTask(taskOf('no-floor'))
    const bee = world.players[0]
    bee.grounded = false
    stepWith(world)
    bee.phase = 'dying'
    stepWith(world)
    expect(world.task?.floorArmed[0]).toBe(false)
    bee.phase = 'playing'
    bee.grounded = true
    stepWith(world)
    expect(world.task?.state).toBe('open')
  })
})

describe('where a task runs', () => {
  it('never outside a numbered round, even when one is set by hand', () => {
    const { world } = arenaWorld(arenaRound({}, { kind: 'bonus' }))
    world.task = taskOf('bounces', { count: 1 })
    world.events.length = 0
    stepWith(world, countedEvent('bounces', 0))
    finishTask(world)
    expect(world.task.state).toBe('open')
    expect(world.task.clock).toBe(30)
    expect(world.growths).toEqual([])
  })

  it('nothing is drawn from the round\'s random stream', () => {
    const world = withTask(taskOf('few-blows', { count: 1 }), 2)
    const next = vi.spyOn(world.random, 'next')
    stepWith(world, { type: 'blow', player: 0 })
    finishTask(world)
    const other = withTask(taskOf('quick-clear'), 2)
    const otherNext = vi.spyOn(other.random, 'next')
    stepWith(other)
    finishTask(other)
    expect(next).not.toHaveBeenCalled()
    expect(otherNext).not.toHaveBeenCalled()
  })
})
