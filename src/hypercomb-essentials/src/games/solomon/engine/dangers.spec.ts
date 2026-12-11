// games/solomon/engine/dangers.spec.ts
//
// The Tower's five dangers, each on its fixture room, step by step: when each
// warns, starts and ends, and what it does to the hero, the foes and the
// embers.

import { describe, expect, it } from 'vitest'
import { BRICK, EMPTY } from '../rooms/room-format.js'
import { SIM_DT, TILE } from './constants.js'
import {
  CRUMBLE_GONE_S, CRUMBLE_HOLD_S, GUST_BLOW_S, GUST_CALM_S, GUST_PERIOD_S, GUST_PX_S, GUST_WARN_S, LIGHT_TILES,
  ROOT_REGROW_S, ROOT_WARN_S, WATER_DRAIN_S, WATER_HOLD_S, WATER_LOW_S, WATER_RISE_S, WATER_SLOW_SHARE, WATER_WARN_S,
} from './danger-constants.js'
import { crumbleAll } from './danger-crumble.js'
import { tideAt, tideCycle, tideFalling } from './danger-water.js'
import { dangerOf, gustPush, headUnder, lightSconce, standsOnCrumble, updateDangers, waterFactor } from './dangers.js'
import type { RoomEvent } from './events.js'
import { stepRoom } from './step.js'
import { solidAt, tileAt } from './terrain.js'
import { CRUMBLE_ROOM, DARK_ROOM, DRAUGHT_ROOM, ROOTS_ROOM, WATER_ROOM, arena } from './tower-arenas.test.js'
import type { Fireball, RoomRules, RoomWorld } from './types.js'
import { createRoomWorld, makeEnemy } from './world.js'

/** An ember at a spot, flying at `vx`. */
const ember = (x: number, y: number, vx: number): Fireball => ({ x, y, vx, life: 1, super: false })

/** Steps in a second. */
const STEPS = Math.round(1 / SIM_DT)

function world(level: Parameters<typeof createRoomWorld>[0], rules: Partial<RoomRules> = {}): RoomWorld {
  const w = createRoomWorld(level, { candleBurn: 0, ...rules })
  w.keepEvents = true
  return w
}

/** Steps only the danger, `n` steps, keeping the news each step gave. */
function dangerSteps(w: RoomWorld, n: number): RoomEvent[][] {
  const out: RoomEvent[][] = []
  for (let i = 0; i < n; i++) {
    w.events = []
    updateDangers(w, SIM_DT)
    out.push(w.events.filter(e => e.type === 'danger' || e.type === 'kill' || e.type === 'sconce'))
  }
  return out
}

/** The step numbers (1-based) on which a danger event of this phase came. */
function stepsOf(news: RoomEvent[][], phase: 'warn' | 'start' | 'end'): number[] {
  return news.flatMap((events, i) => (events.some(e => e.type === 'danger' && e.phase === phase) ? [i + 1] : []))
}

describe('a room without a danger', () => {
  it('answers every hook as if there were none', () => {
    const w = world(arena('plain', ['######', '#P..D#', '######'], { look: 'kiln', danger: 'none' }))
    expect(dangerOf(w)).toBeNull()
    expect(waterFactor(w, w.player)).toBe(1)
    expect(headUnder(w)).toBe(false)
    w.onGround = false
    expect(gustPush(w, w.player)).toBe(0)
    expect(lightSconce(w, { col: 1, row: 1 })).toBe(false)
    updateDangers(w, SIM_DT)
    expect(w.tower!.danger).toBeNull()
  })
})

describe('roots', () => {
  const ROOT = { col: 5, row: 10 }

  it('a lifted root stone warns at 3 s and grows back at 4 s, tick by tick', () => {
    const w = world(ROOTS_ROOM)
    expect(dangerOf(w)!.stubs).toEqual([])
    w.grid[ROOT.row * w.cols + ROOT.col] = EMPTY
    const news = dangerSteps(w, 5 * STEPS)
    // The step that finds the stone gone starts the stub; it ages from the next.
    expect(stepsOf(news, 'warn')).toEqual([ROOT_WARN_S * STEPS + 1])
    expect(stepsOf(news, 'start')).toEqual([ROOT_REGROW_S * STEPS + 1])
    expect(tileAt(w, ROOT.col, ROOT.row)).toBe(BRICK)
    expect(dangerOf(w)!.stubs).toEqual([])
  })

  it('waits while the hero stands in the cell, and grows the step she leaves', () => {
    const w = world(ROOTS_ROOM)
    w.grid[ROOT.row * w.cols + ROOT.col] = EMPTY
    w.player.x = ROOT.col * TILE + 4
    const news = dangerSteps(w, 6 * STEPS)
    expect(stepsOf(news, 'start')).toEqual([])
    expect(tileAt(w, ROOT.col, ROOT.row)).toBe(EMPTY)
    w.player.x = ROOT.col * TILE + TILE
    const after = dangerSteps(w, 1)
    expect(stepsOf(after, 'start')).toEqual([1])
    expect(tileAt(w, ROOT.col, ROOT.row)).toBe(BRICK)
  })

  it('crushes a foe in the cell, and the crush is hers', () => {
    const w = world(ROOTS_ROOM)
    w.grid[ROOT.row * w.cols + ROOT.col] = EMPTY
    const imp = makeEnemy('goblin', ROOT.col, ROOT.row, 1)
    w.enemies = [imp]
    const score = w.score
    dangerSteps(w, ROOT_REGROW_S * STEPS)
    expect(imp.alive).toBe(true)
    const news = dangerSteps(w, 1)
    expect(imp.alive).toBe(false)
    expect(news[0]).toContainEqual(expect.objectContaining({ type: 'kill', cause: 'crush', kind: 'goblin' }))
    expect(w.score).toBeGreaterThan(score)
  })

  it('an ember on the stub burns it and the stone never grows back', () => {
    const w = world(ROOTS_ROOM)
    w.grid[ROOT.row * w.cols + ROOT.col] = EMPTY
    dangerSteps(w, 1)
    w.fireballs.push(ember((ROOT.col + 0.5) * TILE, (ROOT.row + 0.5) * TILE, 0))
    const news = dangerSteps(w, 1)
    expect(stepsOf(news, 'end')).toEqual([1])
    expect(w.fireballs).toEqual([])
    expect(stepsOf(dangerSteps(w, 10 * STEPS), 'start')).toEqual([])
    expect(tileAt(w, ROOT.col, ROOT.row)).toBe(EMPTY)
  })

  it('a stone she lays back in the stub cell ends the stub', () => {
    const w = world(ROOTS_ROOM)
    w.grid[ROOT.row * w.cols + ROOT.col] = EMPTY
    dangerSteps(w, STEPS)
    w.grid[ROOT.row * w.cols + ROOT.col] = BRICK
    dangerSteps(w, 1)
    expect(dangerOf(w)!.stubs).toEqual([])
  })
})

describe('crumble', () => {
  const UNDER = { col: 3, row: 8 }
  const FAR = { col: 11, row: 8 }

  /** The hero standing on the crumble stone under her. */
  function standing(): RoomWorld {
    const w = world(CRUMBLE_ROOM)
    w.player.x = UNDER.col * TILE + 2
    w.player.y = UNDER.row * TILE - w.player.h
    w.onGround = true
    return w
  }

  it('a stone she stands on shakes for 1 s, falls away, and comes back 5 s later', () => {
    const w = standing()
    const news = dangerSteps(w, 2 * STEPS)
    // It is held the first step and falls when the hold is up.
    expect(stepsOf(news, 'warn')).toEqual([1])
    expect(stepsOf(news, 'start')).toEqual([CRUMBLE_HOLD_S * STEPS + 1])
    expect(tileAt(w, UNDER.col, UNDER.row)).toBe(EMPTY)
    // The far stone was never stood on.
    expect(tileAt(w, FAR.col, FAR.row)).toBe(BRICK)
    w.onGround = false
    w.player.y = 2 * TILE
    const back = dangerSteps(w, (CRUMBLE_GONE_S + 1) * STEPS)
    const gone = back.findIndex(events => events.some(e => e.type === 'danger' && e.phase === 'end')) + 1
    expect(gone).toBeGreaterThan((CRUMBLE_GONE_S - CRUMBLE_HOLD_S - 1) * STEPS)
    expect(gone).toBeLessThanOrEqual(CRUMBLE_GONE_S * STEPS + 1)
    expect(tileAt(w, UNDER.col, UNDER.row)).toBe(BRICK)
  })

  it('standing on a held stone every step keeps its one hold: it warns once and falls on time', () => {
    const w = standing()
    const news: RoomEvent[][] = []
    for (let i = 0; i < 2 * STEPS; i++) {
      w.events = []
      // The hero's and the foes' own steps ask on every grounded step, more than once.
      standsOnCrumble(w, w.player)
      standsOnCrumble(w, w.player)
      updateDangers(w, SIM_DT)
      news.push(w.events.filter(e => e.type === 'danger'))
    }
    // Held before the danger's own step, its hold runs from that same step: exactly 1 s.
    expect(stepsOf(news, 'warn')).toEqual([1])
    expect(stepsOf(news, 'start')).toEqual([CRUMBLE_HOLD_S * STEPS])
  })

  it('a stone she lays in a gone crumble cell is hers, and never crumbles', () => {
    const w = standing()
    dangerSteps(w, CRUMBLE_HOLD_S * STEPS + 1)
    expect(tileAt(w, UNDER.col, UNDER.row)).toBe(EMPTY)
    w.grid[UNDER.row * w.cols + UNDER.col] = BRICK
    dangerSteps(w, 1)
    const danger = dangerOf(w)!
    expect(danger.laid).toContainEqual(UNDER)
    expect(danger.crumbling.some(s => s.cell.col === UNDER.col && s.cell.row === UNDER.row)).toBe(false)
    // Stood on, and even shaken by the quake, it stays.
    w.onGround = true
    dangerSteps(w, 3 * STEPS)
    crumbleAll(w, danger)
    dangerSteps(w, 3 * STEPS)
    expect(tileAt(w, UNDER.col, UNDER.row)).toBe(BRICK)
  })

  it('never takes a stone she laid where no crumble stone stood', () => {
    const w = world(CRUMBLE_ROOM)
    w.grid[8 * w.cols + 6] = BRICK
    w.player.x = 6 * TILE + 2
    w.player.y = 8 * TILE - w.player.h
    w.onGround = true
    const news = dangerSteps(w, 4 * STEPS)
    expect(stepsOf(news, 'start')).toEqual([])
    expect(tileAt(w, 6, 8)).toBe(BRICK)
  })

  it('a gone stone does not come back on a body standing in its cell', () => {
    const w = standing()
    dangerSteps(w, CRUMBLE_HOLD_S * STEPS + 1)
    w.onGround = false
    w.player.y = UNDER.row * TILE
    dangerSteps(w, (CRUMBLE_GONE_S + 1) * STEPS)
    expect(tileAt(w, UNDER.col, UNDER.row)).toBe(EMPTY)
    w.player.y = 2 * TILE
    dangerSteps(w, 1)
    expect(tileAt(w, UNDER.col, UNDER.row)).toBe(BRICK)
  })

  it('the quake drops every crumble stone at once', () => {
    const w = world(CRUMBLE_ROOM)
    crumbleAll(w, dangerOf(w)!)
    expect(tileAt(w, UNDER.col, UNDER.row)).toBe(EMPTY)
    expect(tileAt(w, FAR.col, FAR.row)).toBe(EMPTY)
  })
})

describe('water', () => {
  it('rises a row each 6 s, holds, drains a row each 3 s, lies low, tick by tick', () => {
    const w = world(WATER_ROOM)
    const { period, rows } = tideCycle(w)
    expect(rows).toBe(2)
    expect(period).toBe(2 * WATER_RISE_S + WATER_HOLD_S + 2 * WATER_DRAIN_S + WATER_LOW_S)
    const at = (seconds: number): number => tideAt(w, seconds)
    expect([at(0), at(WATER_RISE_S - SIM_DT), at(WATER_RISE_S), at(2 * WATER_RISE_S), at(2 * WATER_RISE_S + WATER_HOLD_S - SIM_DT)])
      .toEqual([10, 10, 9, 8, 8])
    const drain = 2 * WATER_RISE_S + WATER_HOLD_S
    expect([at(drain), at(drain + WATER_DRAIN_S), at(drain + 2 * WATER_DRAIN_S), at(period - SIM_DT), at(period)]).toEqual([8, 9, 10, 10, 10])
    expect(tideFalling(w, drain - SIM_DT)).toBe(false)
    expect(tideFalling(w, drain)).toBe(true)
    // Its news: the turn at the drain, the warning 1 s before a new tide, and the tide.
    const news = dangerSteps(w, (period + 1) * STEPS)
    expect(stepsOf(news, 'end')).toEqual([drain * STEPS])
    expect(stepsOf(news, 'warn')).toEqual([(period - WATER_WARN_S) * STEPS])
    expect(stepsOf(news, 'start')).toEqual([period * STEPS])
  })

  it('the solver holds it at its top', () => {
    const w = world(WATER_ROOM, { tidePinned: true })
    expect(dangerOf(w)!.surface).toBe(8)
    expect(stepsOf(dangerSteps(w, 30 * STEPS), 'start')).toEqual([])
    expect(dangerOf(w)!.surface).toBe(8)
  })

  it('slows a body standing in it, but never a floater, and drowns her candle', () => {
    const w = world(WATER_ROOM)
    expect(waterFactor(w, w.player)).toBe(WATER_SLOW_SHARE)
    expect(headUnder(w)).toBe(true)
    w.player.y = 10 * TILE - w.player.h
    expect(waterFactor(w, w.player)).toBe(1)
    expect(headUnder(w)).toBe(false)
    const owlet = makeEnemy('neul', 3, 10, 1)
    expect(waterFactor(w, owlet)).toBe(1)
    const imp = makeEnemy('goblin', 3, 10, 1)
    expect(waterFactor(w, imp)).toBe(WATER_SLOW_SHARE)
  })

  it('she walks slower in it, by the whole room step', () => {
    const walk = (danger: 'water' | 'none'): number => {
      const w = world({ ...WATER_ROOM, tower: { ...WATER_ROOM.tower!, danger } }, { tidePinned: true })
      // On the floor of the room, with the water (pinned at its top) over her.
      const x = w.player.x
      w.input.right = true
      for (let i = 0; i < STEPS; i++) stepRoom(w, SIM_DT)
      return w.player.x - x
    }
    const dry = walk('none'), wet = walk('water')
    expect(wet).toBeGreaterThan(0)
    expect(wet).toBeLessThan(dry * (WATER_SLOW_SHARE + 0.05))
  })

  it('puts out an ember and drowns a fizz, which earns nothing', () => {
    const w = world(WATER_ROOM)
    w.fireballs.push(ember(5 * TILE, 10 * TILE + 4, 0))
    w.fireballs.push(ember(5 * TILE, 6 * TILE, 0))
    const fizz = w.enemies.find(e => e.kind === 'sparkball')!
    expect(fizz.alive).toBe(true)
    const score = w.score
    dangerSteps(w, 1)
    expect(w.fireballs.length).toBe(1)
    expect(fizz.alive).toBe(true)
    fizz.y = 10 * TILE
    const news = dangerSteps(w, 1)
    expect(fizz.alive).toBe(false)
    expect(news[0]).toContainEqual(expect.objectContaining({ type: 'kill', cause: 'expire', kind: 'sparkball' }))
    expect(w.score).toBe(score)
  })
})

describe('dark', () => {
  const SCONCE = { col: 8, row: 10 }

  it('her lantern reaches 3 tiles; an ember lights a sconce once', () => {
    const w = world(DARK_ROOM)
    dangerSteps(w, 1)
    expect(w.tower!.light).toBe(LIGHT_TILES)
    w.fireballs.push(ember((SCONCE.col + 0.5) * TILE, (SCONCE.row + 0.5) * TILE, 0))
    const news = dangerSteps(w, 1)
    expect(news[0]).toContainEqual({ type: 'sconce', cell: SCONCE })
    expect(dangerOf(w)!.lit).toContainEqual(SCONCE)
    expect(w.fireballs).toEqual([])
    expect(lightSconce(w, SCONCE)).toBe(false)
  })

  it('an ember flying at a sconce in a wall lights it', () => {
    const w = world(DARK_ROOM)
    dangerOf(w)
    const wallSconce = { col: 0, row: 10 }
    w.level.tower!.marks.sconces.push(wallSconce)
    expect(solidAt(w, 0, 10)).toBe(true)
    w.fireballs.push(ember(TILE + 2, 10.5 * TILE, -320))
    const news = dangerSteps(w, 1)
    expect(news[0]).toContainEqual({ type: 'sconce', cell: wallSconce })
  })

  it('an ember that misses every sconce flies on', () => {
    const w = world(DARK_ROOM)
    w.fireballs.push(ember(4.5 * TILE, 10.5 * TILE, 0))
    dangerSteps(w, 1)
    expect(w.fireballs.length).toBe(1)
    expect(dangerOf(w)!.lit).toEqual([])
  })
})

describe('draught', () => {
  it('calm 3 s, warning 1 s, a gust 2 s, turning each cycle, tick by tick', () => {
    const w = world(DRAUGHT_ROOM)
    const news = dangerSteps(w, 2 * GUST_PERIOD_S * STEPS)
    expect(stepsOf(news, 'warn')).toEqual([GUST_CALM_S * STEPS, (GUST_PERIOD_S + GUST_CALM_S) * STEPS])
    expect(stepsOf(news, 'start')).toEqual([(GUST_CALM_S + GUST_WARN_S) * STEPS, (GUST_PERIOD_S + GUST_CALM_S + GUST_WARN_S) * STEPS])
    expect(stepsOf(news, 'end')).toEqual([GUST_PERIOD_S * STEPS, 2 * GUST_PERIOD_S * STEPS])
    expect(GUST_CALM_S + GUST_WARN_S + GUST_BLOW_S).toBe(GUST_PERIOD_S)
  })

  it('the alternating gust blows right first, then left', () => {
    const w = world(DRAUGHT_ROOM)
    dangerSteps(w, (GUST_CALM_S + GUST_WARN_S) * STEPS)
    expect(dangerOf(w)!.gust).toBe(1)
    dangerSteps(w, GUST_PERIOD_S * STEPS)
    expect(dangerOf(w)!.gust).toBe(-1)
  })

  it('pushes only bodies in the air: her in a jump and the owlet, never on the ground', () => {
    const w = world(DRAUGHT_ROOM)
    dangerSteps(w, (GUST_CALM_S + GUST_WARN_S) * STEPS)
    w.onGround = true
    expect(gustPush(w, w.player)).toBe(0)
    w.onGround = false
    expect(gustPush(w, w.player)).toBe(GUST_PX_S)
    const owlet = w.enemies.find(e => e.kind === 'neul')!
    expect(gustPush(w, owlet)).toBe(GUST_PX_S)
    const imp = w.enemies.find(e => e.kind === 'goblin')!
    expect(gustPush(w, imp)).toBe(0)
    imp.y -= 3 * TILE
    expect(gustPush(w, imp)).toBe(0)
  })

  it('carries her sideways in a jump while the gust blows', () => {
    const drift = (gusting: boolean): number => {
      const w = world(DRAUGHT_ROOM)
      for (let i = 0; i < (gusting ? GUST_CALM_S + GUST_WARN_S : 1) * STEPS; i++) stepRoom(w, SIM_DT)
      const x = w.player.x
      w.input.jump = true
      for (let i = 0; i < STEPS / 2; i++) stepRoom(w, SIM_DT)
      return w.player.x - x
    }
    expect(drift(false)).toBe(0)
    expect(drift(true)).toBeGreaterThan(TILE / 2)
  })
})
