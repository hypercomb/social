// games/bubble/engine/view.spec.ts
//
// The view: a one-screen round is all on screen, whatever the bees do. A tall
// round shows one screen of itself, framed on the bees as it is laid out and
// following them after: a plain jump from a view just framed never scrolls
// it, a climb pulls it along at VIEW_FOLLOW, no bee comes within VIEW_MARGIN
// of an edge (the higher bee wins when two are too far apart), and it never
// shows past the round.

import { describe, expect, it } from 'vitest'
import { MAX_ROUND_ROWS } from '../rounds/round-format.js'
import type { ArenaRows } from './arena.test.js'
import { arenaRound, arenaWorld, held } from './arena.test.js'
import {
  FLY_SPEED, GRAVITY, MAX_FALL_SPEED, STEP, TILE, TRAMPOLINE_HELD_SPEED, VIEW_FOCUS, VIEW_FOLLOW, VIEW_MARGIN, VIEW_SLACK,
  WORLD_HEIGHT,
} from './constants.js'
import { boxBottom, boxCenterY } from './geometry.js'
import { updatePlayer } from './player.js'
import { Random } from './random.js'
import type { PlayerState, World } from './types.js'
import { frameView, updateView } from './view.js'
import { createWorld, viewBottom } from './world.js'

/** Floating-point room in a comparison of world units. */
const EPSILON = 1e-9

/** A 78-row arena; the yellow bee starts on the floor unless drawn. */
function tallRound(rows: ArenaRows = {}) {
  return arenaRound(rows, { gather: { col: 15, row: 3 } }, MAX_ROUND_ROWS)
}

/** How far the view of a world can move. */
function travelOf(world: World): number {
  return world.terrain.height - WORLD_HEIGHT
}

/** Where the view wants its top with the bees' middle at its focus. */
function wantedTop(bees: readonly PlayerState[]): number {
  return bees.reduce((sum, bee) => sum + boxCenterY(bee.body), 0) / bees.length - WORLD_HEIGHT * VIEW_FOCUS
}

/** A bee's distance inside the top and the bottom of the view. */
function margins(world: World, bee: PlayerState): { top: number; bottom: number } {
  return { top: bee.body.y - world.viewTop, bottom: viewBottom(world) - boxBottom(bee.body) }
}

/** True when the bee is VIEW_MARGIN inside both edges, or the view is held at the round's top or floor. */
function keptInside(world: World, bee: PlayerState): boolean {
  const { top, bottom } = margins(world, bee)
  const topHeld = world.viewTop <= 0
  const bottomHeld = world.viewTop >= travelOf(world)
  return (top >= VIEW_MARGIN - EPSILON || topHeld) && (bottom >= VIEW_MARGIN - EPSILON || bottomHeld)
}

describe('the view of a one-screen round', () => {
  it('is framed at the top, and shows the whole round', () => {
    const { world } = arenaWorld()
    world.viewTop = TILE * 3
    frameView(world)
    expect(world.viewTop).toBe(0)
    expect(viewBottom(world)).toBe(WORLD_HEIGHT)
  })

  it('never moves, wherever the bee goes', () => {
    const { world, players: [bee] } = arenaWorld()
    frameView(world)
    for (const y of [-TILE * 4, TILE * 2, WORLD_HEIGHT / 2, WORLD_HEIGHT - TILE]) {
      bee.body.y = y
      for (let i = 0; i < 60; i++) updateView(world, STEP)
      expect(world.viewTop, String(y)).toBe(0)
    }
  })

  it('ignores a step that is not a time', () => {
    const { world } = arenaWorld()
    for (const dt of [0, -STEP, Number.NaN]) {
      updateView(world, dt)
      expect(world.viewTop).toBe(0)
    }
  })
})

describe('the view of a tall round: framing', () => {
  it('puts a bee starting on the floor in the bottom screen', () => {
    const { world, players: [bee] } = arenaWorld(tallRound())
    frameView(world)
    expect(world.viewTop).toBe(travelOf(world))
    expect(viewBottom(world)).toBe(world.terrain.height)
    expect(bee.body.y).toBeGreaterThanOrEqual(world.viewTop)
  })

  it('centres a bee starting mid-round at the focus', () => {
    const { world, players: [bee] } = arenaWorld(tallRound({ 39: '...1..........................', 40: '==========....................' }))
    frameView(world)
    expect(world.viewTop).toBeCloseTo(wantedTop([bee]), 9)
    expect(world.viewTop).toBeGreaterThan(0)
    expect(world.viewTop).toBeLessThan(travelOf(world))
  })

  it('frames the middle of two bees', () => {
    const { world, players } = arenaWorld(tallRound(), 2)
    players[0].body.y = TILE * 30
    players[1].body.y = TILE * 36
    frameView(world)
    expect(world.viewTop).toBeCloseTo(wantedTop(players), 9)
  })

  it('shows the yellow bee\'s start when no bee is in play (the title screen)', () => {
    const definition = tallRound({ 39: '...1..........................', 40: '==========....................' })
    const world = createWorld({ index: 0, definition, lap: 1, seed: 1, players: [] })
    world.viewTop = 0
    frameView(world)
    expect(world.viewTop).toBeCloseTo(39.5 * TILE - WORLD_HEIGHT * VIEW_FOCUS, 9)
    const floored = createWorld({ index: 0, definition: tallRound(), lap: 1, seed: 1, players: [] })
    frameView(floored)
    expect(floored.viewTop).toBe(travelOf(floored))
  })

  it('falls back to the yellow bee\'s start for a bee that is not a number', () => {
    const { world, players: [bee] } = arenaWorld(tallRound())
    bee.body.y = Number.NaN
    frameView(world)
    expect(world.viewTop).toBe(travelOf(world))
  })
})

describe('the view of a tall round: following', () => {
  /** A bee standing on a ledge halfway up, the view framed on it. */
  function midway() {
    const arena = arenaWorld(tallRound({ 39: '...1..........................', 40: '==========....................' }))
    frameView(arena.world)
    return arena
  }

  it('does not move for a plain tap jump', () => {
    const { world, players: [bee] } = midway()
    const framed = world.viewTop
    let highest = bee.body.y
    for (let step = 0; step < 120; step++) {
      updatePlayer(world, bee, held({ jump: step === 0 }), STEP)
      updateView(world, STEP)
      highest = Math.min(highest, bee.body.y)
      expect(world.viewTop, `step ${step}`).toBe(framed)
    }
    // The bee did jump, and came down where it took off.
    expect(highest).toBeLessThan(TILE * 39 - TILE * 3)
    expect(bee.grounded).toBe(true)
  })

  it('does not move while the bees\' middle stays within VIEW_SLACK of its focus', () => {
    const { world, players: [bee] } = midway()
    const framed = world.viewTop
    const home = bee.body.y
    for (const shift of [-VIEW_SLACK + 0.01, VIEW_SLACK - 0.01, 0]) {
      bee.body.y = home + shift
      for (let i = 0; i < 30; i++) updateView(world, STEP)
      expect(world.viewTop, String(shift)).toBe(framed)
    }
  })

  it('is pulled up by a climb, closing VIEW_FOLLOW of the gap to the slack\'s edge each second', () => {
    const { world, players: [bee] } = midway()
    const before = world.viewTop
    bee.body.y -= VIEW_SLACK + TILE * 4
    updateView(world, STEP)
    const target = wantedTop([bee]) + VIEW_SLACK
    expect(world.viewTop).toBeCloseTo(before + (target - before) * VIEW_FOLLOW * STEP, 9)
    expect(world.viewTop).toBeLessThan(before)
    for (let i = 0; i < 60 * 5; i++) updateView(world, STEP)
    // It settles with the bee at the slack's upper edge: no further.
    expect(world.viewTop).toBeCloseTo(target, 6)
  })

  it('follows a fall down the same way', () => {
    const { world, players: [bee] } = midway()
    const before = world.viewTop
    bee.body.y += VIEW_SLACK + TILE * 2
    updateView(world, STEP)
    const target = wantedTop([bee]) - VIEW_SLACK
    expect(world.viewTop).toBeCloseTo(before + (target - before) * VIEW_FOLLOW * STEP, 9)
    expect(world.viewTop).toBeGreaterThan(before)
  })

  it('keeps every bee VIEW_MARGIN inside through a trampoline launch, a flight up the round and a long fall', () => {
    const { world, players: [bee] } = arenaWorld(tallRound())
    frameView(world)
    const floor = bee.body.y
    const check = (what: string): void => {
      updateView(world, STEP)
      expect(keptInside(world, bee), `${what} at y ${bee.body.y}, view ${world.viewTop}`).toBe(true)
    }
    // Launched off a trampoline with jump held, and down again.
    bee.body.y = TILE * 50
    frameView(world)
    const launch = bee.body.y
    let vy = -TRAMPOLINE_HELD_SPEED
    do {
      vy = Math.min(MAX_FALL_SPEED, vy + GRAVITY * STEP)
      bee.body.y += vy * STEP
      check('a trampoline launch')
    } while (bee.body.y < launch)
    // Wings, all the way up to the lid.
    bee.body.y = floor
    frameView(world)
    while (bee.body.y > 0) {
      bee.body.y = Math.max(0, bee.body.y - FLY_SPEED * STEP)
      check('a flight')
    }
    expect(world.viewTop).toBe(0)
    // A fall at full speed from the lid to the floor.
    while (bee.body.y < floor) {
      bee.body.y = Math.min(floor, bee.body.y + MAX_FALL_SPEED * STEP)
      check('a fall')
    }
    for (let i = 0; i < 60 * 3; i++) check('resting')
    expect(world.viewTop).toBe(travelOf(world))
  })

  it('shows a bee that comes back at its start at once, however far off it was', () => {
    const { world, players: [bee] } = arenaWorld(tallRound())
    const start = bee.body.y
    bee.body.y = TILE * 10
    frameView(world)
    expect(world.viewTop).toBeLessThan(TILE * 10)
    bee.body.y = start
    updateView(world, STEP)
    expect(keptInside(world, bee)).toBe(true)
    expect(boxBottom(bee.body)).toBeLessThanOrEqual(viewBottom(world))
    bee.body.y = TILE * 10
    updateView(world, STEP)
    expect(margins(world, bee).top).toBeCloseTo(VIEW_MARGIN, 9)
  })

  it('keeps the higher bee inside when two bees are too far apart for both', () => {
    const { world, players: [high, low] } = arenaWorld(tallRound(), 2)
    high.body.y = TILE * 20
    low.body.y = TILE * 70
    frameView(world)
    expect(margins(world, high).top).toBeCloseTo(VIEW_MARGIN, 9)
    expect(low.body.y).toBeGreaterThan(viewBottom(world))
    for (let i = 0; i < 60; i++) updateView(world, STEP)
    expect(margins(world, high).top).toBeCloseTo(VIEW_MARGIN, 9)
    // Swapped round: still the higher one.
    high.body.y = TILE * 70
    low.body.y = TILE * 20
    for (let i = 0; i < 60; i++) updateView(world, STEP)
    expect(margins(world, low).top).toBeCloseTo(VIEW_MARGIN, 9)
  })

  it('follows only the bees in play', () => {
    const { world, players: [yellow, blue] } = arenaWorld(tallRound(), 2)
    yellow.body.y = TILE * 40
    blue.body.y = TILE * 40
    frameView(world)
    const framed = world.viewTop
    for (const phase of ['dying', 'carried', 'out'] as const) {
      blue.phase = phase
      blue.body.y = TILE * 2
      for (let i = 0; i < 30; i++) updateView(world, STEP)
      expect(world.viewTop, phase).toBe(framed)
    }
    yellow.phase = 'dying'
    yellow.body.y = TILE * 2
    for (let i = 0; i < 30; i++) updateView(world, STEP)
    expect(world.viewTop).toBe(framed)
  })

  it('stays where it is when a bee is not a number', () => {
    const { world, players: [bee] } = midway()
    const framed = world.viewTop
    bee.body.y = Number.NaN
    updateView(world, STEP)
    expect(world.viewTop).toBe(framed)
  })

  it('never shows past the round\'s top or floor, wherever the bees are', () => {
    const { world, players } = arenaWorld(tallRound(), 2)
    const random = new Random(5)
    frameView(world)
    for (let i = 0; i < 2000; i++) {
      if (i % 40 === 0) for (const bee of players) bee.body.y = random.range(-TILE * 6, world.terrain.height + TILE * 6)
      updateView(world, STEP)
      expect(world.viewTop).toBeGreaterThanOrEqual(0)
      expect(world.viewTop).toBeLessThanOrEqual(travelOf(world))
    }
  })

  it('moves the same way for the same bees, every time', () => {
    const run = (): number[] => {
      const { world, players: [bee] } = arenaWorld(tallRound())
      frameView(world)
      const seen: number[] = []
      for (let i = 0; i < 600; i++) {
        bee.body.y = world.terrain.height / 2 + Math.sin(i * STEP) * world.terrain.height / 2
        updateView(world, STEP)
        seen.push(world.viewTop)
      }
      return seen
    }
    const first = run()
    expect(new Set(first).size).toBeGreaterThan(1)
    expect(run()).toEqual(first)
  })
})
