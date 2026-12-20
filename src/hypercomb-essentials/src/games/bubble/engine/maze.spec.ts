// games/bubble/engine/maze.spec.ts
//
// The hive maze in play: walking hex by hex, doors, nectar, the treasure,
// the clock and its one ending, two bees, and that the level only sets the clock.

import { describe, expect, it } from 'vitest'
import type { HexDirection, HexPoint } from '../rounds/maze-format.js'
import { HEX_DIRECTIONS, hexDistance, hexKey, hexStep, mazeShortestPath } from '../rounds/maze-format.js'
import type { Arena } from './arena.test.js'
import { arenaMaze } from './arena.test.js'
import {
  DIFFICULTY, MAZE_CLOCK_WARN, MAZE_DOOR_TIME, MAZE_DRIFT_PERIOD, MAZE_HEX_WIDTH, MAZE_NECTAR_SCORE, MAZE_SECOND_SCORE,
  MAZE_SIGHT, MAZE_STEP_TIME, MAZE_TURN_SHARE, STEP,
} from './constants.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { createMaze, mazeTreasureScore, updateMaze } from './maze.js'
import { driftTarget, hexCenter, inputForDirection } from './maze-geometry.js'
import type { GameEvent, MazeState, MazeWalker, PlayerInput, World } from './types.js'
import { IDLE_INPUT } from './types.js'

type MazeArena = Arena & { readonly maze: MazeState }

/** Frames a step and a door take. */
const STEP_FRAMES = Math.round(MAZE_STEP_TIME / STEP)
const DOOR_FRAMES = Math.round(MAZE_DOOR_TIME / STEP)

/** One maze step with these keys for each bee (yellow first); returns its events. */
function tick(world: World, ...keys: PlayerInput[]): GameEvent[] {
  world.events.length = 0
  updateMaze(world, keys.length > 0 ? keys : [IDLE_INPUT], STEP)
  return [...world.events]
}

/** `frames` steps holding the same keys; every event in them. */
function hold(world: World, frames: number, ...keys: PlayerInput[]): GameEvent[] {
  const events: GameEvent[] = []
  for (let frame = 0; frame < frames; frame++) events.push(...tick(world, ...keys))
  return events
}

/** A maze whose bees have let go of the keys they came in with. */
function ready(map: readonly string[], extra: Parameters<typeof arenaMaze>[1] = {}): MazeArena {
  const arena = arenaMaze(map, extra)
  const idle = arena.players.map(() => IDLE_INPUT)
  tick(arena.world, ...idle)
  return arena
}

const press = (direction: HexDirection): PlayerInput => inputForDirection(direction)
/** Tap a way for one frame, then wait long enough for any step and door to end. */
function tap(world: World, direction: HexDirection): GameEvent[] {
  return [...tick(world, press(direction)), ...hold(world, STEP_FRAMES + DOOR_FRAMES + STEP_FRAMES)]
}
const at = (walker: MazeWalker): HexPoint => ({ col: walker.col, row: walker.row })
const ofType = <T extends GameEvent['type']>(events: readonly GameEvent[], type: T): Extract<GameEvent, { type: T }>[] =>
  events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type)

/** Floor all round, the start in the middle of an even row; the treasure in a far corner. */
const OPEN_EVEN = ['.....', '.....', '..@..', '.....', '$....']
/** The same with the start on an odd row. */
const OPEN_ODD = ['.....', '..@..', '.....', '.....', '$....']
/** A long corridor, the treasure below its far end. */
const CORRIDOR = ['@............', '           #$']

describe('createMaze', () => {
  it('stands every bee in the game on the start, centred, with a clock of the maze\'s times the level\'s and no lap factor', () => {
    const { world, players, maze } = arenaMaze(OPEN_EVEN, { playerCount: 2, clock: 40 })
    const start = hexCenter(maze.parsed, maze.parsed.start.col, maze.parsed.start.row)
    for (const player of players) {
      expect(boxCenterX(player.body)).toBeCloseTo(start.x)
      expect(boxCenterY(player.body)).toBeCloseTo(start.y)
    }
    expect(maze.clock).toBe(40 * DIFFICULTY.normal.mazeClock)
    ;(world as { lap: number }).lap = 3
    expect(createMaze(world).clock).toBe(40 * DIFFICULTY.normal.mazeClock)
  })
})

describe('walking', () => {
  it('keys held when the maze began move nothing until they are let go', () => {
    const { world, maze } = arenaMaze(CORRIDOR)
    hold(world, STEP_FRAMES * 3, press('e'))
    expect(at(maze.walkers[0])).toEqual({ col: 0, row: 0 })
    expect(maze.walkers[0].toCol).toBe(0)
    tick(world)
    tap(world, 'e')
    expect(at(maze.walkers[0])).toEqual({ col: 1, row: 0 })
  })

  it('a held key glides hex by hex, one every MAZE_STEP_TIME; a one-frame tap steps once', () => {
    const { world, maze } = ready(CORRIDOR)
    const walker = maze.walkers[0]
    tick(world, press('e'))
    for (let hex = 1; hex <= 4; hex++) {
      hold(world, STEP_FRAMES - 1, press('e'))
      expect(walker.col, `one frame short of hex ${hex}`).toBe(hex - 1)
      tick(world, press('e'))
      expect(walker.col, `hex ${hex}`).toBe(hex)
      expect(walker.toCol, 'already setting off again').toBe(hex + 1)
    }
    hold(world, STEP_FRAMES * 3)
    expect(at(walker)).toEqual({ col: 5, row: 0 })
    tap(world, 'e')
    expect(at(walker)).toEqual({ col: 6, row: 0 })
  })

  it('arrives on the tick that ends the step, even when its shares add up a hair short of one', () => {
    const { world, maze } = ready(CORRIDOR)
    const dt = MAZE_STEP_TIME / 7
    let sum = 0
    for (let i = 0; i < 7; i++) sum += dt / MAZE_STEP_TIME
    expect(sum).toBeLessThan(1)
    updateMaze(world, [press('e')], dt)
    for (let i = 0; i < 7; i++) updateMaze(world, [IDLE_INPUT], dt)
    expect([maze.walkers[0].col, maze.walkers[0].toCol, maze.walkers[0].progress]).toEqual([1, 1, 0])
  })

  it('steps all six ways from an even row and from an odd row', () => {
    for (const map of [OPEN_EVEN, OPEN_ODD]) {
      for (const direction of HEX_DIRECTIONS) {
        const { world, maze } = ready(map)
        tap(world, direction)
        expect(at(maze.walkers[0]), `${map[1]} ${direction}`).toEqual(hexStep(maze.parsed.start, direction))
      }
    }
  })

  it('never enters a gap or leaves the map: a wall only turns the bee', () => {
    const { world, players, maze } = ready(['@ .', '...', '..$'])
    tap(world, 'e')
    expect([at(maze.walkers[0]), maze.walkers[0].facing, players[0].facing]).toEqual([{ col: 0, row: 0 }, 1, 1])
    tap(world, 'w')
    expect([at(maze.walkers[0]), maze.walkers[0].facing, players[0].facing]).toEqual([{ col: 0, row: 0 }, -1, -1])
    tap(world, 'nw')
    expect(at(maze.walkers[0])).toEqual({ col: 0, row: 0 })
  })

  it('a press later in a step is kept and taken when it ends', () => {
    const { world, maze } = ready(OPEN_EVEN)
    const walker = maze.walkers[0]
    tick(world, press('e'))
    while (walker.progress < MAZE_TURN_SHARE) tick(world)
    tick(world, press('se'))
    expect([walker.toCol, walker.toRow, walker.queued]).toEqual([3, 2, 'se'])
    hold(world, STEP_FRAMES * 3)
    expect(at(walker)).toEqual(hexStep(hexStep(maze.parsed.start, 'e'), 'se'))
  })

  it('a new way pressed early in a step turns the step, keeping its progress', () => {
    const { world, maze } = ready(OPEN_EVEN)
    const walker = maze.walkers[0]
    tick(world, press('e'))
    tick(world)
    const progress = walker.progress
    expect(progress).toBeGreaterThan(0)
    tick(world, press('se'))
    expect(walker.progress).toBeCloseTo(progress + STEP / MAZE_STEP_TIME)
    expect([walker.toCol, walker.toRow, walker.queued]).toEqual([...Object.values(hexStep(maze.parsed.start, 'se')), null])
    hold(world, STEP_FRAMES * 3)
    expect(at(walker)).toEqual(hexStep(maze.parsed.start, 'se'))
  })

  it('every pixel walked counts as stride already counted, so the walk skill never grows here', () => {
    const { world, players } = ready(CORRIDOR)
    const [stride, counted] = [players[0].stride, players[0].strideCounted]
    tick(world, press('e'))
    hold(world, STEP_FRAMES * 3, press('e'))
    hold(world, STEP_FRAMES)
    expect(players[0].stride - stride).toBeCloseTo(MAZE_HEX_WIDTH * 4)
    expect(players[0].strideCounted - counted).toBeCloseTo(MAZE_HEX_WIDTH * 4)
  })
})

describe('doors', () => {
  const PAIR = ['@a...', '.....', '...a.', '....$']

  it('a two-way door sends after MAZE_DOOR_TIME; its far end does not fire; stepping off and on sends back', () => {
    const { world, maze } = ready(PAIR)
    const walker = maze.walkers[0]
    tick(world, press('e'))
    const events = hold(world, STEP_FRAMES)
    const sent = ofType(events, 'maze-door')
    expect(sent).toHaveLength(1)
    const from = hexCenter(maze.parsed, 1, 0)
    const to = hexCenter(maze.parsed, 3, 2)
    expect(sent[0]).toEqual({ type: 'maze-door', player: 0, door: 'two-way', x: from.x, y: from.y, toX: to.x, toY: to.y })
    expect(walker.doorTime).toBe(MAZE_DOOR_TIME)
    hold(world, DOOR_FRAMES - 1)
    expect(walker.doorTime, 'one frame before the door ends').toBeGreaterThan(0)
    expect(ofType(tick(world), 'maze-door')).toEqual([])
    expect([walker.doorTime, at(walker)]).toEqual([0, { col: 3, row: 2 }])
    expect(ofType(hold(world, STEP_FRAMES * 2), 'maze-door'), 'the far end never fires on landing').toEqual([])
    tap(world, 'w')
    expect(at(walker)).toEqual({ col: 2, row: 2 })
    const back = ofType(tap(world, 'e'), 'maze-door')
    expect(back.map(event => [event.x, event.y, event.toX, event.toY])).toEqual([[to.x, to.y, from.x, from.y]])
    expect(at(walker)).toEqual({ col: 1, row: 0 })
  })

  it('moves the bee at the door\'s half-way point, where it is drawn smallest', () => {
    const { world, maze } = ready(PAIR)
    const walker = maze.walkers[0]
    tick(world, press('e'))
    hold(world, STEP_FRAMES)
    hold(world, DOOR_FRAMES / 2 - 1)
    expect(at(walker)).toEqual({ col: 1, row: 0 })
    tick(world)
    expect(at(walker)).toEqual({ col: 3, row: 2 })
  })

  it('a key held through a door walks on the frame the door ends', () => {
    const { world, maze } = ready(['@a......', '........', '...a....', '.......$'])
    const walker = maze.walkers[0]
    tick(world, press('e'))
    hold(world, STEP_FRAMES + DOOR_FRAMES - 1, press('e'))
    expect(walker.doorTime).toBeGreaterThan(0)
    tick(world, press('e'))
    expect([walker.doorTime, at(walker), walker.toCol]).toEqual([0, { col: 3, row: 2 }, 4])
  })

  it('a one-way door sends to its pad; the pad sends nowhere', () => {
    const { world, maze } = ready(['@A...', '.....', '...a.', '....$'])
    const walker = maze.walkers[0]
    const there = ofType(tap(world, 'e'), 'maze-door')
    expect(there.map(event => event.door)).toEqual(['one-way'])
    expect(at(walker)).toEqual({ col: 3, row: 2 })
    tap(world, 'w')
    expect(ofType(tap(world, 'e'), 'maze-door')).toEqual([])
    expect(at(walker)).toEqual({ col: 3, row: 2 })
  })

  it('a drifting door sends where driftTarget says at that moment', () => {
    const { world, maze } = ready(['@~..~', '.....', '~...~', '....$'])
    maze.time = MAZE_DRIFT_PERIOD * 2 - STEP * 3
    const walker = maze.walkers[0]
    tick(world, press('e'))
    let events: GameEvent[] = []
    for (let frame = 0; frame < STEP_FRAMES && events.length === 0; frame++) events = ofType(tick(world), 'maze-door')
    const target = driftTarget(maze.parsed, 0, maze.time)
    expect(maze.time).toBeGreaterThan(MAZE_DRIFT_PERIOD * 2)
    expect(target).not.toEqual(driftTarget(maze.parsed, 0, MAZE_DRIFT_PERIOD))
    const landing = hexCenter(maze.parsed, target.col, target.row)
    expect(events).toEqual([expect.objectContaining({ door: 'drift', toX: landing.x, toY: landing.y })])
    hold(world, DOOR_FRAMES)
    expect(at(walker)).toEqual(target)
  })
})

describe('nectar and the treasure', () => {
  it('nectar pays once', () => {
    const { world, players, maze } = ready(['@*..', '...$'])
    const before = players[0].score
    const center = hexCenter(maze.parsed, 1, 0)
    expect(ofType(tap(world, 'e'), 'maze-nectar')).toEqual([{ type: 'maze-nectar', player: 0, value: MAZE_NECTAR_SCORE, x: center.x, y: center.y }])
    expect([players[0].score - before, maze.nectarTaken]).toEqual([MAZE_NECTAR_SCORE, 1])
    tap(world, 'e')
    expect(ofType(tap(world, 'w'), 'maze-nectar')).toEqual([])
    expect([players[0].score - before, maze.nectarTaken]).toEqual([MAZE_NECTAR_SCORE, 1])
  })

  it('the treasure ends the maze at once: its value to the finder, each whole second left to every bee', () => {
    const { world, players, maze } = ready(['@$..', '....'], { playerCount: 2 })
    const scores = players.map(player => player.score)
    const events = tap(world, 'e')
    const seconds = Math.floor(maze.clock)
    const bonus = seconds * MAZE_SECOND_SCORE
    const value = mazeTreasureScore('meadow')
    const center = hexCenter(maze.parsed, 1, 0)
    expect(events.filter(event => event.type.startsWith('maze-'))).toEqual([
      { type: 'maze-treasure', player: 0, value, x: center.x, y: center.y },
      { type: 'maze-clear', result: 'treasure', bonus },
    ])
    expect(bonus).toBeGreaterThan(0)
    expect([maze.done, maze.finder]).toEqual([true, 0])
    expect(players.map((player, slot) => player.score - scores[slot])).toEqual([value + bonus, bonus])
    const clock = maze.clock
    expect(hold(world, STEP_FRAMES * 2, press('w'))).toEqual([])
    expect([maze.clock, at(maze.walkers[0])]).toEqual([clock, { col: 1, row: 0 }])
  })

  it('the treasure reached on the clock\'s last frame ends it once, as found', () => {
    const { world, maze } = ready(['@$..', '....'])
    maze.clock = (STEP_FRAMES + 0.5) * STEP
    const events = [...tick(world, press('e')), ...hold(world, STEP_FRAMES * 2)]
    expect(maze.clock).toBe(0)
    expect(ofType(events, 'maze-clear')).toEqual([{ type: 'maze-clear', result: 'treasure', bonus: 0 }])
    expect(maze.finder).toBe(0)
  })

  it('time running out ends it once, with no bonus', () => {
    const { world, maze } = ready(CORRIDOR)
    maze.clock = STEP * 3.5
    const events = hold(world, STEP_FRAMES)
    expect(ofType(events, 'maze-clear')).toEqual([{ type: 'maze-clear', result: 'time', bonus: 0 }])
    expect([maze.done, maze.finder, maze.clock]).toEqual([true, -1, 0])
  })

  it('ticks once a second for the last MAZE_CLOCK_WARN, the last at 1', () => {
    const { world, maze } = ready(CORRIDOR)
    maze.clock = MAZE_CLOCK_WARN + 2.5
    const events = hold(world, Math.ceil(maze.clock / STEP) + 10)
    expect(ofType(events, 'maze-tick').map(event => event.seconds)).toEqual(Array.from({ length: MAZE_CLOCK_WARN }, (_, i) => MAZE_CLOCK_WARN - i))
  })
})

describe('sight, two bees, lives and replay', () => {
  it('a dark maze marks seen every hex within MAZE_SIGHT of where a bee has been', () => {
    const map = ['@.......', '........', '........', '........', '.......$']
    const { world, maze } = ready(map, { dark: true })
    tick(world, press('e'))
    hold(world, STEP_FRAMES * 3 - 1, press('e'))
    hold(world, STEP_FRAMES)
    const been = [0, 1, 2, 3].map(col => ({ col, row: 0 }))
    for (let row = 0; row < maze.parsed.rows; row++) {
      for (let col = 0; col < maze.parsed.columns; col++) {
        const near = been.some(point => hexDistance(point, { col, row }) <= MAZE_SIGHT)
        expect(maze.seen[hexKey(maze.parsed.columns, col, row)], `${col},${row}`).toBe(near)
      }
    }
  })

  it('two bees walk on their own, may share a hex, and the yellow bee wins a tie for the treasure', () => {
    const { world, maze } = ready(['.@$..', '.....'], { playerCount: 2 })
    tap2(world, 'w', 'sw')
    expect(maze.walkers.map(at)).toEqual([{ col: 0, row: 0 }, { col: 0, row: 1 }])
    tap2(world, 'e', 'ne')
    expect(maze.walkers.map(at)).toEqual([{ col: 1, row: 0 }, { col: 1, row: 0 }])
    const events = [...tick(world, press('e'), press('e')), ...hold(world, STEP_FRAMES * 2, IDLE_INPUT, IDLE_INPUT)]
    expect(ofType(events, 'maze-treasure').map(event => event.player)).toEqual([0])
    expect(maze.finder).toBe(0)
    expect(at(maze.walkers[1]), 'the blue bee stops where the maze ended').not.toEqual({ col: 2, row: 0 })
  })

  it('never touches a life: a long random walk leaves every bee playing with its lives', () => {
    // The treasure is walled off, so only the clock ends it.
    const map = ['@.b..~...', '.#..#....', '..*.A.#.~', '#....a...', '..~...#.b', '....   ..', '     $   ']
    for (const seed of [3, 11]) {
      const { world, players, maze } = ready(map, { playerCount: 2, clock: 20 })
      const lives = players.map(player => player.lives)
      let state = seed
      const next = (): number => { state = (state * 1103515245 + 12345) % 2147483648; return state }
      let keys = [IDLE_INPUT, IDLE_INPUT]
      for (let frame = 0; frame < Math.ceil(maze.total / STEP) + 30; frame++) {
        if (frame % 5 === 0) keys = players.map(() => next() % 4 === 0 ? IDLE_INPUT : press(HEX_DIRECTIONS[next() % HEX_DIRECTIONS.length]))
        tick(world, ...keys)
        for (const walker of maze.walkers) {
          expect(maze.parsed.hexes[walker.row][walker.col], `seed ${seed} frame ${frame}`).not.toBe('none')
          expect(maze.parsed.hexes[walker.toRow][walker.toCol]).not.toBe('none')
        }
      }
      expect(maze.done).toBe(true)
      expect(players.map(player => [player.lives, player.phase])).toEqual(lives.map(count => [count, 'playing']))
    }
  })

  it('the same inputs give the same states', () => {
    const map = ['@.b..~...', '.#..#....', '..*.A.#.~', '#....a...', '..~...#.b', '........$']
    const play = (): MazeArena => {
      const arena = ready(map, { playerCount: 2 })
      for (let frame = 0; frame < 900; frame++) {
        const way = HEX_DIRECTIONS[Math.floor(frame / 9) % HEX_DIRECTIONS.length]
        tick(arena.world, frame % 13 < 4 ? press(way) : IDLE_INPUT, frame % 7 < 3 ? press(HEX_DIRECTIONS[(frame >> 4) % 6]) : IDLE_INPUT)
      }
      return arena
    }
    const [first, second] = [play(), play()]
    expect(first.maze).toEqual(second.maze)
    expect(first.players).toEqual(second.players)
  })
})

describe('the clock and the level', () => {
  it('a bot pressing the shortest route finds the treasure within 0 to 3 frames of its seconds', () => {
    const MEADOW = ['..*...#...$', '.####.#.###', '...a#...#*.', '###.#####..', '*.......#.#', '.#######..#', '...*.#a...#', '####.#.####', '@....#..*..']
    const { world, maze } = ready(MEADOW, { clock: 45 })
    const path = mazeShortestPath(maze.parsed)
    expect(path).not.toBeNull()
    const route = path!.route
    const walker = maze.walkers[0]
    // Hold the way of the step under way; late in it (or in a door) hold the next way, so it is queued.
    let started = 0
    let frames = 0
    while (!maze.done && frames < 60 * 60) {
      const early = (walker.col !== walker.toCol || walker.row !== walker.toRow) && walker.progress < MAZE_TURN_SHARE
      tick(world, press(early ? route[started - 1] : route[Math.min(started, route.length - 1)]))
      frames += 1
      if ((walker.col !== walker.toCol || walker.row !== walker.toRow) && walker.progress === 0) started += 1
    }
    expect(maze.finder).toBe(0)
    const slack = frames - path!.seconds / STEP
    expect(slack).toBeGreaterThanOrEqual(0)
    expect(slack).toBeLessThanOrEqual(3)
  })

  it('plays the same maze at Extreme as at Hard, step for step: the level reads only the clock', () => {
    const map = ['@.b..~...', '.#..#....', '..*.A.#.~', '#....a...', '..~...#.b', '........$']
    const extreme = ready(map, { clock: 45, difficulty: 'extreme' })
    const hard = ready(map, { clock: 45, difficulty: 'hard' })
    const walked = extreme.players[0].stride
    for (let frame = 0; frame < 600; frame++) {
      const keys = frame % 11 < 3 ? press(HEX_DIRECTIONS[Math.floor(frame / 11) % HEX_DIRECTIONS.length]) : IDLE_INPUT
      for (const arena of [extreme, hard]) tick(arena.world, keys)
    }
    const { difficulty: _extreme, ...restExtreme } = extreme.world
    const { difficulty: _hard, ...restHard } = hard.world
    expect(restExtreme).toEqual(restHard)
    expect(extreme.players[0].stride - walked, 'the bees walked').toBeGreaterThan(MAZE_HEX_WIDTH * 4)
  })
})

/** Both bees tap a way for one frame, then wait. */
function tap2(world: World, yellow: HexDirection, blue: HexDirection): void {
  tick(world, press(yellow), press(blue))
  hold(world, STEP_FRAMES * 2, IDLE_INPUT, IDLE_INPUT)
}
