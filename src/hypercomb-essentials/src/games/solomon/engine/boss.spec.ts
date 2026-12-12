// games/solomon/engine/boss.spec.ts
//
// The Tower's five bosses, each on its fixture arena. A pinned input script
// (it stands on its stand cell, ducks when told, and lays a stone the moment
// the weak spot in front of it opens) beats each one with the door shut until
// the boss is down. Around that: a closed boss is never hurt, the three hurt
// verbs, mercy, phase 2, the prize kept hidden, the drop, and the boss's own
// clock.

import { describe, expect, it } from 'vitest'
import { BRICK, EMPTY, type BossWord, type Cell, type LevelDef } from '../rooms/room-format.js'
import { SIM_DT, TILE } from './constants.js'
import {
  BOSS_BOLT_HALF, BOSS_CRUSH_HIT, BOSS_DROP_HIT, BOSS_EMBER_HIT, BOSS_MERCY_S, BOSS_PHASE2_RATE, BOSS_REST_S, BOSS_SPARE_S,
  KILN_MOTHER_INHALE_S, MAINSPRING_DIM_S, MAINSPRING_DIM_TILES, SALTJAW_HIDE_S, TAPROOT_OPEN_S, TAPROOT_SPROUT_GAP_S, TAPROOT_WALK_S,
  WEATHERCOCK_GUST_S, WEATHERCOCK_TURN_S, WEATHERCOCK_WIND,
} from './boss-constants.js'
import { bossOf, hitBoss, updateBoss } from './boss.js'
import { gustPush } from './dangers.js'
import type { RoomEvent } from './events.js'
import { stepRoom } from './step.js'
import { setTile, tileAt } from './terrain.js'
import {
  BOSS_ARENAS, KILN_MOTHER_ARENA, MAINSPRING_ARENA, MAINSPRING_PIT_ARENA, SALTJAW_ARENA, TAPROOT_ARENA, WEATHERCOCK_ARENA, arena,
} from './tower-arenas.test.js'
import type { BossState } from './tower-types.js'
import type { Enemy, Fireball, RoomRules, RoomWorld } from './types.js'
import { castWand, targetCell } from './wand.js'
import { createRoomWorld, loseLife, makeEnemy } from './world.js'

const STEPS = Math.round(1 / SIM_DT)

function world(level: LevelDef, rules: Partial<RoomRules> = {}): RoomWorld {
  const w = createRoomWorld(level, { candleBurn: 0, ...rules })
  w.keepEvents = true
  return w
}

const sameCell = (a: Cell, b: Cell): boolean => a.col === b.col && a.row === b.row
const ember = (x: number, y: number, vx: number): Fireball => ({ x, y, vx, life: 1, super: false })

/** The step each pinned fight ends on: a change to the step order, the wand
 *  or the bosses' timing shows up here as a different step. */
const DOWN_AT: Readonly<Record<BossWord, number>> = {
  taproot: 658,
  'kiln-mother': 788,
  saltjaw: 368,
  mainspring: 1327,
  weathercock: 1836,
}

/** How each arena's script stands: facing the weak spot, ducked for Mother
 *  Kiln's door, ducking under the Weathercock's feathers. */
const SCRIPT: Readonly<Record<BossWord, { readonly duck: (w: RoomWorld) => boolean }>> = {
  taproot: { duck: () => false },
  'kiln-mother': { duck: () => true },
  saltjaw: { duck: () => false },
  mainspring: { duck: () => false },
  weathercock: { duck: w => (w.tower!.boss?.bolts ?? []).some(b => b.kind === 'feather') },
}

interface Fight {
  readonly world: RoomWorld
  readonly events: RoomEvent[]
  /** The step boss-down came on, or -1. */
  readonly downAt: number
  /** True when the door was ever open before the boss was down. */
  readonly doorEarly: boolean
  /** True when a prize (its key, the Keeper) was ever out or taken before the boss was down. */
  readonly prizeEarly: boolean
  /** The hits it took, by verb. */
  readonly hits: string[]
}

/** The pinned input script against one boss, for at most `seconds`. */
function fight(word: BossWord, seconds = 180): Fight {
  const w = world(BOSS_ARENAS[word])
  const events: RoomEvent[] = []
  let downAt = -1, doorEarly = false, prizeEarly = false
  const prizes = w.items.filter(it => it.kind === 'key' || it.kind === 'princess')
  for (let i = 1; i <= seconds * STEPS && downAt < 0; i++) {
    w.facing = 1
    w.input.down = SCRIPT[word].duck(w)
    w.events = []
    stepRoom(w, SIM_DT)
    // The script's one move: a stone the moment the spot in front of her opens.
    const target = targetCell(w)
    if (w.tower!.hurtCells.some(c => sameCell(c, target))) castWand(w)
    events.push(...w.events)
    if (w.events.some(e => e.type === 'boss-down')) downAt = i
    else {
      if (w.doorOpen) doorEarly = true
      if (prizes.some(it => !it.hidden || it.taken)) prizeEarly = true
    }
  }
  const hits = events.flatMap(e => (e.type === 'boss-hit' ? [e.verb] : []))
  return { world: w, events, downAt, doorEarly, prizeEarly, hits }
}

describe('each boss beaten by the pinned script on its arena', () => {
  for (const word of ['taproot', 'kiln-mother', 'saltjaw', 'mainspring', 'weathercock'] as const) {
    it(`${word}: down, the door shut until then, and the prize out`, () => {
      const f = fight(word)
      expect(f.events.filter(e => e.type === 'life-lost')).toEqual([])
      expect(f.downAt).toBeGreaterThan(0)
      expect(f.doorEarly).toBe(false)
      expect(f.prizeEarly).toBe(false)
      expect(f.world.doorOpen).toBe(false)
      const boss = f.world.tower!.boss!
      expect(boss.down).toBe(true)
      expect(boss.hp).toBe(0)
      expect(f.hits.every(verb => verb === 'crush')).toBe(true)
      expect(f.hits.length).toBe(Math.ceil(BOSS_ARENAS[word].tower!.boss!.hp / BOSS_CRUSH_HIT))
      // Its key (and in the Lantern Crown the Keeper) come out at boss-down.
      const prizes = f.world.items.filter(it => it.kind === 'key' || it.kind === 'princess')
      expect(prizes.length).toBe(word === 'weathercock' ? 2 : 1)
      expect(prizes.every(it => !it.hidden)).toBe(true)
      // The last hit beat it: boss-down comes after it, and nothing after.
      const order = f.events.flatMap(e => (e.type === 'boss-hit' || e.type === 'boss-down' ? [e.type] : []))
      expect(order[order.length - 1]).toBe('boss-down')
      expect(order.filter(type => type === 'boss-down').length).toBe(1)
      expect(f.world.tower!.hurtCells).toEqual([])
      // The fight's length: a few cycles, not a lucky step, and pinned to the step.
      expect(f.downAt).toBeGreaterThan(5 * STEPS)
      expect(f.downAt).toBeLessThan(150 * STEPS)
      expect(f.downAt).toBe(DOWN_AT[word])
    })
  }

  for (const word of ['taproot', 'kiln-mother', 'saltjaw', 'mainspring', 'weathercock'] as const) {
    it(`${word}: once down it lies still and harmless, its prize stays out, even after a life is lost`, () => {
      const f = fight(word)
      const w = f.world
      const boss = w.tower!.boss!
      const at = { x: boss.body.x, y: boss.body.y }
      const lives = w.lives
      const prizes = w.items.filter(it => it.kind === 'key' || it.kind === 'princess')
      w.events = []
      for (let i = 0; i < 2 * STEPS; i++) {
        // Wren stands in its body: it does nothing to her.
        w.player.x = boss.body.x
        w.player.y = boss.body.y + boss.body.h - w.player.h
        stepRoom(w, SIM_DT)
      }
      // A life lost some other way does not wake it or send it home.
      loseLife(w, 'candle')
      for (let i = 0; i < STEPS; i++) stepRoom(w, SIM_DT)
      expect(w.events.filter(e => e.type === 'life-lost').length).toBe(1)
      expect(w.lives).toBe(lives - 1)
      expect(w.events.some(e => e.type === 'boss-hit' || e.type === 'ward-used')).toBe(false)
      expect({ x: boss.body.x, y: boss.body.y }).toEqual(at)
      expect(boss.down).toBe(true)
      expect(boss.bolts).toEqual([])
      expect(w.tower!.hurtCells).toEqual([])
      expect(prizes.every(it => !it.hidden)).toBe(true)
    })
  }

  for (const word of ['taproot', 'kiln-mother', 'saltjaw', 'mainspring', 'weathercock'] as const) {
    it(`${word}: the same script plays the same fight to the step`, () => {
      expect(fight(word).downAt).toBe(fight(word).downAt)
    })
  }

  it('Wren on the key\'s cell before the boss is down: a broken stone uncovered it, yet she cannot take it and the door stays shut', () => {
    const w = world(TAPROOT_ARENA)
    const key = w.items.find(it => it.kind === 'key')!
    stepRoom(w, SIM_DT)
    for (let i = 0; i < STEPS; i++) {
      key.hidden = false
      w.player.x = key.col * TILE + (TILE - w.player.w) / 2
      w.player.y = (key.row + 1) * TILE - w.player.h
      stepRoom(w, SIM_DT)
      expect(key.taken).toBe(false)
      expect(w.doorOpen).toBe(false)
    }
    expect(w.tower!.boss!.down).toBe(false)
  })
})

describe('a closed boss is never hurt', () => {
  for (const word of ['taproot', 'kiln-mother', 'saltjaw', 'mainspring', 'weathercock'] as const) {
    it(`${word}: a stone and an ember on every cell, every step it is shut, do nothing`, () => {
      const w = world(BOSS_ARENAS[word])
      let tried = 0
      for (let i = 0; i < 40 * STEPS; i++) {
        stepRoom(w, SIM_DT)
        const boss = w.tower!.boss!
        if (w.tower!.hurtCells.length > 0) continue
        // Shut this step: aim at every cell of the room.
        for (let row = 0; row < w.rows; row++) {
          for (let col = 0; col < w.cols; col++) {
            if (hitBoss(w, { col, row }, 'crush') || hitBoss(w, { col, row }, 'ember')) throw new Error(`hurt while shut at ${col},${row}`)
          }
        }
        tried += 1
        expect(boss.hp).toBe(boss.maxHp)
      }
      expect(tried).toBeGreaterThan(STEPS)
    })
  }

  it('during its mercy the open spot takes nothing', () => {
    const w = world(TAPROOT_ARENA)
    const boss = openOn(w)
    const spot = boss.crushCell!
    expect(hitBoss(w, spot, 'crush')).toBe(true)
    expect(boss.mercy).toBe(BOSS_MERCY_S)
    expect(hitBoss(w, spot, 'crush')).toBe(false)
    expect(hitBoss(w, spot, 'ember')).toBe(false)
    expect(boss.hp).toBe(boss.maxHp - BOSS_CRUSH_HIT)
  })

  it('Saltjaw in its jar is shut, even with the stalks cell aimed at', () => {
    const w = world(SALTJAW_ARENA)
    stepRoom(w, SIM_DT)
    const boss = w.tower!.boss!
    expect(boss.mode).toBe('hide')
    expect(boss.armoured).toBe(true)
    expect(w.tower!.hurtCells).toEqual([])
    expect(hitBoss(w, { col: 8, row: 5 }, 'crush')).toBe(false)
  })
})

/** Steps until the boss shows its weak spot, and returns it. */
function openOn(w: RoomWorld, limit = 30): BossState {
  for (let i = 0; i < limit * STEPS; i++) {
    stepRoom(w, SIM_DT)
    if (w.tower!.hurtCells.length > 0) return w.tower!.boss!
  }
  throw new Error('it never opened')
}

describe('the three verbs', () => {
  it('an ember on the open heart-knot is one hit; a stone is two', () => {
    const w = world(TAPROOT_ARENA)
    const boss = openOn(w)
    const knot = boss.emberCell!
    expect(knot).toEqual(boss.crushCell)
    w.events = []
    w.fireballs.push(ember((knot.col + 0.5) * TILE, (knot.row + 0.5) * TILE, 0))
    updateBoss(w, SIM_DT)
    expect(boss.hp).toBe(boss.maxHp - BOSS_EMBER_HIT)
    expect(w.events).toContainEqual({ type: 'boss-hit', boss: 'taproot', verb: 'ember', left: boss.hp })
    expect(w.fireballs).toEqual([])
  })

  it('a stone the wand lays in the open spot is spent on it', () => {
    const w = world(TAPROOT_ARENA)
    const boss = openOn(w)
    const spot = boss.crushCell!
    w.facing = 1
    expect(targetCell(w)).toEqual(spot)
    expect(castWand(w)).toBe('conjure')
    stepRoom(w, SIM_DT)
    expect(boss.hp).toBe(boss.maxHp - BOSS_CRUSH_HIT)
    expect(tileAt(w, spot.col, spot.row)).toBe(EMPTY)
  })

  it('a stone that reaches the open spot by any way counts, and is spent', () => {
    const w = world(TAPROOT_ARENA)
    const boss = openOn(w)
    const spot = boss.crushCell!
    setTile(w, spot.col, spot.row, BRICK)
    stepRoom(w, SIM_DT)
    expect(boss.hp).toBe(boss.maxHp - BOSS_CRUSH_HIT)
    expect(tileAt(w, spot.col, spot.row)).toBe(EMPTY)
  })

  it('an ember on its shut body bounces off for nothing', () => {
    const w = world(TAPROOT_ARENA)
    stepRoom(w, SIM_DT)
    const boss = w.tower!.boss!
    const b = boss.body
    w.fireballs.push(ember(b.x + b.w / 2, b.y + b.h / 2, 0))
    updateBoss(w, SIM_DT)
    expect(w.fireballs).toEqual([])
    expect(boss.hp).toBe(boss.maxHp)
  })

  it('a drop: the stones of the well lifted from under the strutting Weathercock, it falls two tiles and takes three', () => {
    const w = world(WEATHERCOCK_ARENA)
    const boss = bossOf(w)!
    w.tower!.wards = 99
    let i = 0
    while (boss.mode !== 'strut' && i++ < 60 * STEPS) stepRoom(w, SIM_DT)
    expect(boss.mode).toBe('strut')
    expect(tileAt(w, 8, 8)).toBe(BRICK)
    setTile(w, 8, 8, EMPTY)
    setTile(w, 9, 8, EMPTY)
    let fell = false
    for (let s = 0; s < 2 * STEPS && !fell; s++) {
      w.events = []
      stepRoom(w, SIM_DT)
      fell = w.events.some(e => e.type === 'boss-hit' && e.verb === 'drop')
    }
    expect(fell).toBe(true)
    expect(boss.hp).toBe(boss.maxHp - BOSS_DROP_HIT)
    // It lies its while, then flies home: no footing to rebuild under a perch.
    for (let s = 0; s < (BOSS_REST_S + 1) * STEPS; s++) stepRoom(w, SIM_DT)
    expect(boss.body.y).toBeLessThan(boss.home.y + TILE)
  })
})

describe('drops by supports', () => {
  it('Mother Kiln stands while either plinth stone holds her; both lifted drop her', () => {
    const w = world(KILN_MOTHER_ARENA)
    stepRoom(w, SIM_DT)
    const boss = w.tower!.boss!
    expect(boss.footing).toEqual([{ col: 11, row: 9 }, { col: 11, row: 10 }])
    // The lower stone first: the upper one still holds her up.
    setTile(w, 11, 10, EMPTY)
    for (let i = 0; i < STEPS; i++) stepRoom(w, SIM_DT)
    expect(boss.body.y).toBe(boss.home.y)
    expect(boss.hp).toBe(boss.maxHp)
    setTile(w, 11, 9, EMPTY)
    let dropped = false
    for (let i = 0; i < 2 * STEPS && !dropped; i++) {
      w.events = []
      stepRoom(w, SIM_DT)
      dropped = w.events.some(e => e.type === 'boss-hit' && e.verb === 'drop')
    }
    expect(dropped).toBe(true)
    expect(boss.hp).toBe(boss.maxHp - BOSS_DROP_HIT)
    expect(boss.mode).toBe('fallen')
    // Lying there it is shut to stones and embers.
    expect(w.tower!.hurtCells).toEqual([])
    // It lies its while, then its plinth comes back and it is home.
    for (let i = 0; i < (BOSS_REST_S + 1) * STEPS; i++) stepRoom(w, SIM_DT)
    expect(boss.body.x).toBe(boss.home.x)
    expect(boss.body.y).toBe(boss.home.y)
    expect(tileAt(w, 11, 9)).toBe(BRICK)
    expect(tileAt(w, 11, 10)).toBe(BRICK)
  })

  it('Mother Kiln let down a stone at a time: the top stone first, then the one below, is one drop, then home with her plinth back', () => {
    const w = world(KILN_MOTHER_ARENA)
    stepRoom(w, SIM_DT)
    const boss = w.tower!.boss!
    const drops = (): number => events.filter(e => e.type === 'boss-hit' && e.verb === 'drop').length
    const events: RoomEvent[] = []
    const run = (steps: number): void => {
      for (let i = 0; i < steps; i++) { w.events = []; stepRoom(w, SIM_DT); events.push(...w.events) }
    }
    // The top stone first: she sinks a tile onto the lower one, no drop.
    setTile(w, 11, 9, EMPTY)
    run(2 * STEPS)
    expect(boss.body.y).toBe(boss.home.y + TILE)
    expect(boss.hp).toBe(boss.maxHp)
    expect(drops()).toBe(0)
    // Then the lower one: two tiles below home in all, one drop.
    setTile(w, 11, 10, EMPTY)
    run(2 * STEPS)
    expect(drops()).toBe(1)
    expect(boss.hp).toBe(boss.maxHp - BOSS_DROP_HIT)
    expect(boss.mode).toBe('fallen')
    // It lies its while, then its plinth comes back and it is home.
    run((BOSS_REST_S + 1) * STEPS)
    expect(drops()).toBe(1)
    expect(boss.body.x).toBe(boss.home.x)
    expect(boss.body.y).toBe(boss.home.y)
    expect(tileAt(w, 11, 9)).toBe(BRICK)
    expect(tileAt(w, 11, 10)).toBe(BRICK)
  })

  it('a life lost while Mother Kiln lies where she fell puts her plinth back: one lift is one drop, never two', () => {
    const w = world(KILN_MOTHER_ARENA)
    stepRoom(w, SIM_DT)
    const boss = w.tower!.boss!
    const events: RoomEvent[] = []
    const run = (steps: number): void => {
      for (let i = 0; i < steps; i++) { w.events = []; stepRoom(w, SIM_DT); events.push(...w.events) }
    }
    setTile(w, 11, 9, EMPTY)
    setTile(w, 11, 10, EMPTY)
    let fallen = false
    for (let i = 0; i < 2 * STEPS && !fallen; i++) { run(1); fallen = boss.mode === 'fallen' }
    expect(fallen).toBe(true)
    // Past her mercy, still lying there: Wren loses a life.
    run(Math.ceil((BOSS_MERCY_S + 0.25) * STEPS))
    expect(boss.rest).toBeGreaterThan(0)
    loseLife(w, 'foe')
    run(4 * STEPS)
    expect(events.filter(e => e.type === 'boss-hit' && e.verb === 'drop').length).toBe(1)
    expect(boss.hp).toBe(boss.maxHp - BOSS_DROP_HIT)
    expect(boss.body.x).toBe(boss.home.x)
    expect(boss.body.y).toBe(boss.home.y)
    expect(tileAt(w, 11, 9)).toBe(BRICK)
    expect(tileAt(w, 11, 10)).toBe(BRICK)
  })

  it('Old Taproot walking across the covered pit: the cover lifted from under it drops it, once', () => {
    const w = world(TAPROOT_ARENA)
    w.tower!.wards = 99
    // Wren waits beyond the pit, so it walks across the cover toward her.
    w.player.x = 13 * TILE + (TILE - w.player.w) / 2
    const boss = bossOf(w)!
    const events: RoomEvent[] = []
    let lifted = false
    for (let i = 0; i < 20 * STEPS && !events.some(e => e.type === 'boss-hit'); i++) {
      w.events = []
      stepRoom(w, SIM_DT)
      events.push(...w.events)
      const b = boss.body
      const first = Math.floor(b.x / TILE), last = Math.floor((b.x + b.w - 1) / TILE)
      // Wholly on the cover: the stones under it are lifted.
      if (!lifted && first >= 9 && last <= 11 && b.y + b.h === 8 * TILE) {
        for (let col = first; col <= last; col++) {
          expect(tileAt(w, col, 8)).toBe(BRICK)
          setTile(w, col, 8, EMPTY)
        }
        lifted = true
      }
    }
    expect(lifted).toBe(true)
    expect(events.filter(e => e.type === 'boss-hit').map(e => e.type === 'boss-hit' && e.verb)).toEqual(['drop'])
    expect(boss.hp).toBe(boss.maxHp - BOSS_DROP_HIT)
    expect(boss.mode).toBe('fallen')
    expect(boss.body.y + boss.body.h).toBe(11 * TILE)
  })

  it('the Mainspring: the patch it is about to land on lifted mid-hop, it falls into the pit and takes a drop', () => {
    const w = world(MAINSPRING_PIT_ARENA)
    w.tower!.wards = 99
    const boss = bossOf(w)!
    const events: RoomEvent[] = []
    let lifted = false
    for (let i = 0; i < 10 * STEPS && !events.some(e => e.type === 'boss-hit'); i++) {
      w.events = []
      stepRoom(w, SIM_DT)
      events.push(...w.events)
      // Coming down over the patch: the stones it would land on are lifted.
      const b = boss.body
      if (!lifted && boss.mode === 'hop' && b.vy > 0 && b.x >= 4 * TILE) {
        for (let col = 4; col <= 7; col++) setTile(w, col, 9, EMPTY)
        lifted = true
      }
    }
    expect(lifted).toBe(true)
    expect(events.filter(e => e.type === 'boss-hit').map(e => e.type === 'boss-hit' && e.verb)).toEqual(['drop'])
    expect(boss.hp).toBe(boss.maxHp - BOSS_DROP_HIT)
    expect(boss.body.y + boss.body.h).toBe(11 * TILE)
  })

  it('a drop of a tile is no drop', () => {
    const w = world(SALTJAW_ARENA)
    stepRoom(w, SIM_DT)
    const boss = w.tower!.boss!
    setTile(w, 8, 8, EMPTY)
    setTile(w, 9, 8, EMPTY)
    // Off its shelf it would fall three tiles to the floor: a stone a tile under it.
    setTile(w, 8, 9, BRICK)
    setTile(w, 9, 9, BRICK)
    for (let i = 0; i < 2 * STEPS; i++) stepRoom(w, SIM_DT)
    expect(boss.body.y).toBe(boss.home.y + TILE)
    expect(boss.hp).toBe(boss.maxHp)
  })
})

/** A flat floor: Old Taproot at one end, the hero at the other. */
const TAPROOT_RUN = arena('taproot run', [
  '################',
  '#..............#',
  '#.............D#',
  '#P...........X.#',
  '################',
], { look: 'cellar', danger: 'none', boss: { word: 'taproot', hp: 8 } })

describe('what each boss throws', () => {
  it('Old Taproot sends its root run toward her: it crushes a foe and passes over her cell', () => {
    const w = world(TAPROOT_RUN)
    stepRoom(w, SIM_DT)
    const boss = w.tower!.boss!
    boss.mode = 'plant'
    boss.t = 0
    boss.facing = -1
    boss.body.x = boss.home.x
    w.player.x = 10 * TILE + 4
    let imp: Enemy | null = null
    for (let i = 0; i < 2 * STEPS && boss.mode !== 'open'; i++) {
      stepRoom(w, SIM_DT)
      // The imp steps into the run's second cell just before it grows.
      if (boss.mode === 'sprout' && boss.t >= TAPROOT_SPROUT_GAP_S - 2 * SIM_DT && !imp) { imp = makeEnemy('goblin', 11, 3, 1); w.enemies.push(imp) }
    }
    expect(boss.mode).toBe('open')
    expect([tileAt(w, 12, 3), tileAt(w, 11, 3), tileAt(w, 10, 3), tileAt(w, 9, 3)]).toEqual([BRICK, BRICK, EMPTY, EMPTY])
    expect(imp!.alive).toBe(false)
    expect(w.lives).toBe(createRoomWorld(TAPROOT_ARENA).lives)
    // When its crown closes the run sinks back: its path along the floor is open again.
    for (let i = 0; i < (TAPROOT_OPEN_S + 0.5) * STEPS && boss.mode === 'open'; i++) stepRoom(w, SIM_DT)
    expect(boss.mode).toBe('walk')
    expect([tileAt(w, 12, 3), tileAt(w, 11, 3)]).toEqual([EMPTY, EMPTY])
    expect(boss.sprouted).toEqual([])
  })

  it('Old Taproot walks toward her again after its run: its own roots never wall it in, and its run never grows into its own body', () => {
    const w = world(TAPROOT_RUN)
    w.tower!.wards = 99
    const boss = bossOf(w)!
    let opened = 0, walkedAfter = false
    for (let i = 0; i < 40 * STEPS && !walkedAfter; i++) {
      const before = boss.mode, x = boss.body.x
      stepRoom(w, SIM_DT)
      if (before === 'open' && boss.mode === 'walk') opened += 1
      const b = boss.body
      for (const c of boss.sprouted) expect(b.x < (c.col + 1) * TILE && b.x + b.w > c.col * TILE && b.y < (c.row + 1) * TILE && b.y + b.h > c.row * TILE).toBe(false)
      if (opened >= 1 && boss.mode === 'walk' && boss.body.x !== x) walkedAfter = true
    }
    expect(opened).toBeGreaterThanOrEqual(1)
    expect(walkedAfter).toBe(true)
  })

  it('Mother Kiln breathes out three coals that roll along the floor from her door', () => {
    const w = world(KILN_MOTHER_ARENA)
    const kinds = new Set<string>()
    let most = 0, way = 0, low = 0
    for (let i = 0; i < 2 * STEPS; i++) {
      stepRoom(w, SIM_DT)
      const bolts = w.tower!.boss!.bolts
      most = Math.max(most, bolts.length)
      for (const bolt of bolts) { kinds.add(bolt.kind); way = Math.sign(bolt.vx); low = Math.max(low, bolt.y) }
    }
    expect([...kinds]).toEqual(['coal'])
    expect(most).toBeGreaterThanOrEqual(1)
    expect(way).toBe(-1)
    // Rolling on the floor of her door's row: its middle a bolt's half above the stone.
    expect(low).toBeCloseTo(9 * TILE - BOSS_BOLT_HALF, 0)
  })

  it('a Mainspring landing sends two sparks, one each way; in phase 2 it shortens her lantern', () => {
    const w = world(MAINSPRING_ARENA)
    const boss = bossOf(w)!
    boss.phase = 2
    let landed = false
    for (let i = 0; i < 5 * STEPS && !landed; i++) {
      const before = boss.mode
      stepRoom(w, SIM_DT)
      landed = before === 'hop' && boss.mode !== 'hop'
    }
    expect(landed).toBe(true)
    expect(boss.bolts.map(bolt => [bolt.kind, Math.sign(bolt.vx)])).toEqual([['spark', -1], ['spark', 1]])
    expect(boss.dim).toBeGreaterThan(0)
    expect(w.tower!.light).toBe(MAINSPRING_DIM_TILES)
    // The dimming lasts its while from the last landing.
    const dim = boss.dim
    expect(dim).toBeLessThanOrEqual(MAINSPRING_DIM_S)
    for (let i = 0; i < STEPS / 2; i++) stepRoom(w, SIM_DT)
    expect(boss.dim).toBeLessThan(dim)
  })

  it('the gust of the Weathercock pushes her only in the air, and its feathers fly at her head: standing, one finds her; ducked, none does', () => {
    const run = (duck: boolean): { wards: number; push: number } => {
      const w = world(WEATHERCOCK_ARENA)
      w.tower!.wards = 9
      let push = 0
      for (let i = 0; i < 4 * STEPS; i++) {
        w.input.down = duck
        stepRoom(w, SIM_DT)
        if (i === 2 * STEPS) {
          expect(gustPush(w, w.player)).toBe(0)
          w.onGround = false
          push = gustPush(w, w.player)
          w.onGround = true
        }
      }
      return { wards: 9 - w.tower!.wards, push }
    }
    const standing = run(false), ducked = run(true)
    expect(standing.wards).toBeGreaterThan(0)
    expect(ducked.wards).toBe(0)
    expect(standing.push).toBe(-WEATHERCOCK_WIND)
  })

  it('Saltjaw swims at her when the tide covers it, and goes home when the tide turns', () => {
    const w = world(SALTJAW_ARENA)
    w.tower!.wards = 99
    const boss = bossOf(w)!
    const seen = new Set<string>()
    for (let i = 0; i < 29 * STEPS; i++) { stepRoom(w, SIM_DT); seen.add(boss.mode) }
    expect(seen.has('swim')).toBe(true)
    for (let i = 0; i < 12 * STEPS; i++) stepRoom(w, SIM_DT)
    expect(boss.body.x).toBe(boss.home.x)
    expect(boss.body.y).toBe(boss.home.y)
    expect(['sit', 'raise', 'snapped', 'hide', 'peek']).toContain(boss.mode)
  })
})

describe('phase 2, the prize and the clock', () => {
  it('at half its hits a boss goes to phase 2 (Taproot walks a shorter while)', () => {
    const w = world(TAPROOT_ARENA)
    const boss = openOn(w)
    boss.hp = boss.maxHp / 2 + 1
    hitBoss(w, boss.crushCell!, 'crush')
    expect(boss.phase).toBe(2)
    // Its next walk is shorter.
    for (let i = 0; i < 3 * STEPS && boss.mode !== 'walk'; i++) stepRoom(w, SIM_DT)
    let walked = 0
    while (boss.mode === 'walk' && walked < 10 * STEPS) { stepRoom(w, SIM_DT); walked++ }
    expect(walked).toBeLessThan(TAPROOT_WALK_S * STEPS)
  })

  it('in phase 2 the Weathercock turns and gusts quicker; its crow stays as long', () => {
    const cycle = (phase: 1 | 2): { gustAt: number; crowAt: number; crowFor: number } => {
      const w = world(WEATHERCOCK_ARENA)
      w.tower!.wards = 99
      const boss = bossOf(w)!
      boss.phase = phase
      let gustAt = -1, crowAt = -1, crowFor = 0
      for (let i = 1; i <= 10 * STEPS; i++) {
        stepRoom(w, SIM_DT)
        if (gustAt < 0 && boss.mode === 'gust') gustAt = i
        if (crowAt < 0 && boss.mode === 'crow') crowAt = i
        if (boss.mode === 'crow') crowFor += 1
        else if (crowAt > 0) break
      }
      return { gustAt, crowAt, crowFor }
    }
    const one = cycle(1), two = cycle(2)
    expect(one.gustAt).toBeCloseTo(WEATHERCOCK_TURN_S * STEPS, -1)
    expect(two.gustAt).toBeCloseTo(WEATHERCOCK_TURN_S * BOSS_PHASE2_RATE * STEPS, -1)
    expect(one.crowAt - one.gustAt).toBeCloseTo(WEATHERCOCK_GUST_S * STEPS, -1)
    expect(two.crowAt - two.gustAt).toBeCloseTo(WEATHERCOCK_GUST_S * BOSS_PHASE2_RATE * STEPS, -1)
    expect(two.crowFor).toBe(one.crowFor)
  })

  it('in phase 2 Saltjaw hides in its jar a shorter while; its peek stays as long', () => {
    const cycle = (phase: 1 | 2): { peekAt: number; peekFor: number } => {
      const w = world(SALTJAW_ARENA)
      w.tower!.wards = 99
      const boss = bossOf(w)!
      boss.phase = phase
      let peekAt = -1, peekFor = 0
      for (let i = 1; i <= 6 * STEPS; i++) {
        stepRoom(w, SIM_DT)
        if (boss.mode === 'peek') { if (peekAt < 0) peekAt = i; peekFor += 1 } else if (peekAt > 0) break
      }
      return { peekAt, peekFor }
    }
    const one = cycle(1), two = cycle(2)
    expect(one.peekAt).toBeCloseTo(SALTJAW_HIDE_S * STEPS, -1)
    expect(two.peekAt).toBeCloseTo(SALTJAW_HIDE_S * BOSS_PHASE2_RATE * STEPS, -1)
    expect(two.peekFor).toBe(one.peekFor)
  })

  it('a stone broken over the key cell does not let the key out early', () => {
    const w = world(MAINSPRING_ARENA)
    const key = w.items.find(it => it.kind === 'key')!
    key.hidden = false
    stepRoom(w, SIM_DT)
    expect(key.hidden).toBe(true)
    expect(w.doorOpen).toBe(false)
  })

  it('a secret key is no prize: it is the room\'s own, never held back', () => {
    const level = { ...MAINSPRING_ARENA, items: MAINSPRING_ARENA.items.map(it => ({ ...it, secret: true })) }
    const w = world(level)
    w.items[0]!.hidden = false
    stepRoom(w, SIM_DT)
    expect(w.items[0]!.hidden).toBe(false)
  })

  it('runs on the world clock: still under freezeFoes, half speed under the moon dial', () => {
    const still = world(KILN_MOTHER_ARENA, { freezeFoes: true })
    for (let i = 0; i < 5 * STEPS; i++) stepRoom(still, SIM_DT)
    expect(still.tower!.boss!.mode).toBe('inhale')
    expect(still.tower!.boss!.t).toBe(0)
    const moon = world(KILN_MOTHER_ARENA)
    moon.tower!.moon = 100
    const plain = world(KILN_MOTHER_ARENA)
    for (let i = 0; i < KILN_MOTHER_INHALE_S * STEPS + 2; i++) { stepRoom(moon, SIM_DT); stepRoom(plain, SIM_DT) }
    expect(plain.tower!.boss!.mode).toBe('exhale')
    expect(moon.tower!.boss!.mode).toBe('inhale')
  })

  it('a banked ward takes its blow, and it spares her a while', () => {
    const w = world(TAPROOT_ARENA)
    stepRoom(w, SIM_DT)
    const boss = w.tower!.boss!
    w.tower!.wards = 1
    w.player.x = boss.body.x + 4
    w.player.y = boss.body.y + 4
    w.events = []
    updateBoss(w, SIM_DT)
    expect(w.tower!.wards).toBe(0)
    expect(w.events).toContainEqual({ type: 'ward-used' })
    expect(boss.spare).toBeCloseTo(BOSS_SPARE_S)
    const lives = w.lives
    updateBoss(w, SIM_DT)
    expect(w.lives).toBe(lives)
  })

  it('without a ward its touch costs her a life, and it starts its cycle again at home, hits kept', () => {
    const w = world(TAPROOT_ARENA)
    const boss = openOn(w)
    hitBoss(w, boss.crushCell!, 'crush')
    const hp = boss.hp
    for (let i = 0; i < STEPS; i++) stepRoom(w, SIM_DT)
    const lives = w.lives
    w.player.x = boss.body.x + 4
    w.player.y = boss.body.y + 4
    stepRoom(w, SIM_DT)
    expect(w.lives).toBe(lives - 1)
    expect(boss.hp).toBe(hp)
    expect(boss.body.x).toBe(boss.home.x)
    expect(boss.mode).toBe('start')
  })

  it('a room without a boss has none', () => {
    const w = world({ ...TAPROOT_ARENA, tower: { ...TAPROOT_ARENA.tower!, boss: undefined } })
    stepRoom(w, SIM_DT)
    expect(bossOf(w)).toBeNull()
    expect(hitBoss(w, { col: 3, row: 5 }, 'crush')).toBe(false)
  })
})
