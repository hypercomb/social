// games/solomon/packs/crown/crown-fights.spec.ts
//
// The Lantern Crown as a climb reads it: the world member and its
// Lamplighter's set, and the ten rooms a storey asks for (an opener, a
// showcase of the draught, three tier A and four tier B pool rooms, and the
// Weathercock's perch), each proven by its route and kept to the crown's own
// danger and foes. Then the Weathercock fought on its perch by a pinned input
// script under the Tower's rules, the candle burning: Wren climbs to the
// left stand, ducks its feathers and lays a stone in its comb each time it
// crows; the door stays shut and the key and the Keeper stay hidden until it
// falls, and reaching the Keeper wins the climb. Its comb opens on whichever
// side it faces, so the perch has a stand on each side, each reached by a
// pinned walk, and the fight is won from the right stand too.

import { describe, expect, it } from 'vitest'
import { WEATHERCOCK_W } from '../../engine/boss-constants.js'
import { SIM_DT, TILE } from '../../engine/constants.js'
import type { RoomEvent } from '../../engine/events.js'
import { TOWER_EMBER_CAP, WISPS_PER_LIFE_TOWER } from '../../engine/rules-constants.js'
import { stepRoom } from '../../engine/step.js'
import type { RoomRules, RoomWorld } from '../../engine/types.js'
import { castWand, targetCell } from '../../engine/wand.js'
import { createRoomWorld } from '../../engine/world.js'
import { BUILT_IN_ROWS } from '../../parts/built-ins.js'
import { readMember, type FoeMember, type TowerWorldMember } from '../../parts/content-members.js'
import { TOWER_ROOM_MEANING, TOWER_WORLD_MEANING } from '../../parts/content-words.js'
import { checkRoute, ROUTE_BIT, stepRoute, towerRouteWorld } from '../../rooms/route-check.js'
import { readTowerRoom, type TowerAdmitted, type TowerRoom } from '../../rooms/tower-format.js'
import { CROWN_ROWS } from './crown.rows.js'

const STEPS = Math.round(1 / SIM_DT)
/** A pool room's vault door stands at least this many cells from the start, either way. */
const VAULT_DOOR_APART = 3

/** The rules a Tower room is played under (the climb's own, the candle burning). */
const PLAY_RULES: Readonly<Partial<RoomRules>> = {
  foeRules: 'tower', headBump: 'lift', wispsPerLife: WISPS_PER_LIFE_TOWER, emberCap: TOWER_EMBER_CAP,
}

/** The foes of the crown's cast that a room can hold: slag tortoises, dusk
 *  owlets, murks and watch glyphs. */
const CROWN_FOES: ReadonlySet<string> = new Set(['dragon', 'neul', 'ghost', 'panel'])

const foes = new Map<string, FoeMember>()
for (const text of BUILT_IN_ROWS) {
  const reading = readMember(text)
  if (reading.ok && reading.meaning === 'solomon:foe') foes.set((reading.value as FoeMember).id, reading.value as FoeMember)
}
const ADMITTED: TowerAdmitted = { foe: id => foes.get(id) ?? null, item: () => null }

const worlds: TowerWorldMember[] = []
const rooms: TowerRoom[] = []
const refused: string[] = []
for (const text of CROWN_ROWS) {
  if (text.startsWith(`${TOWER_ROOM_MEANING} `)) {
    const reading = readTowerRoom(text, ADMITTED)
    if (reading.ok) rooms.push(reading.room)
    else refused.push(`${text.split('\n')[1]}: ${reading.code} at line ${reading.line}`)
  } else {
    const reading = readMember(text)
    if (reading.ok && reading.meaning === TOWER_WORLD_MEANING) worlds.push(reading.value as TowerWorldMember)
    else refused.push(`${text.split('\n')[1]}: not a world`)
  }
}
const perch = (): TowerRoom => rooms.find(room => room.role === 'boss')!

describe('the Lantern Crown pack', () => {
  it('every text reads strictly: one world and ten rooms, each id its own', () => {
    expect(refused).toEqual([])
    expect(worlds).toHaveLength(1)
    expect(rooms).toHaveLength(10)
    const ids = rooms.map(room => room.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('the world stands on the top storey with the draught and the Lamplighter\'s set', () => {
    const world = worlds[0]!
    expect([world.id, world.name, world.storey, world.look, world.danger, world.tune]).toEqual(['crown', 'Lantern Crown', 5, 'crown', 'draught', 'light-the-crown'])
    expect(world.set.id).toBe('lamplighters-set')
    expect(world.set.name).toBe("Lamplighter's set")
    expect(world.set.pieces.map(piece => [piece.id, piece.name])).toEqual([
      ['wick-spool', 'Wick spool'], ['brass-snuffer', 'Brass snuffer'], ['flint-striker', 'Flint striker'],
    ])
    expect(world.set.unlock).toEqual({ kind: 'look', id: 'brass-buckled-coat' })
  })

  it('holds what a storey asks for: an opener, a showcase, three tier A, four tier B and the boss', () => {
    const count = (role: string, tier: string | null = null): number => rooms.filter(room => room.role === role && room.tier === tier).length
    expect([count('opener'), count('showcase'), count('pool', 'a'), count('pool', 'b'), count('boss')]).toEqual([1, 1, 3, 4, 1])
    for (const tier of ['a', 'b'] as const) {
      const ranks = rooms.filter(room => room.tier === tier).map(room => room.rank).sort((a, b) => a! - b!)
      expect(ranks).toEqual(Array.from({ length: ranks.length }, (_, index) => index + 1))
    }
  })

  it('every room wears the crown: its world, its look, the draught, and only the crown\'s foes', () => {
    for (const room of rooms) {
      const tower = room.level.tower!
      expect([room.world, tower.look, tower.danger], room.id).toEqual(['crown', 'crown', 'draught'])
      expect(['l', 'r', 'alt'], room.id).toContain(tower.gust)
      for (const enemy of room.level.enemies) expect(CROWN_FOES.has(enemy.kind ?? 'goblin'), `${room.id} ${enemy.kind}`).toBe(true)
    }
    // The opener and every pool room have at least one foe in them.
    for (const room of rooms.filter(room => room.role === 'opener' || room.role === 'pool')) expect(room.level.enemies.length, room.id).toBeGreaterThan(0)
  })

  it('every pool room hides its finds: a keepsake slot, a vault door, and one find more', () => {
    for (const room of rooms.filter(room => room.role === 'pool')) {
      const marks = room.level.tower!.marks
      expect(marks.keepsake, room.id).not.toBeNull()
      expect(marks.vaultDoor, room.id).not.toBeNull()
      const slot = marks.keepsake!
      const finds = room.level.items.filter(item => item.hidden && item.kind !== 'key' && !(item.col === slot.col && item.row === slot.row))
      expect(finds.length, room.id).toBeGreaterThan(0)
    }
  })

  it('no pool room keeps its vault door beside the start, where a first cast would find it', () => {
    for (const room of rooms.filter(room => room.role === 'pool')) {
      const door = room.level.tower!.marks.vaultDoor!, start = room.level.player
      const apart = Math.max(Math.abs(door.col - start.col), Math.abs(door.row - start.row))
      expect(apart, room.id).toBeGreaterThanOrEqual(VAULT_DOOR_APART)
    }
  })

  it('every room is proven by the route it carries', () => {
    const problems = rooms.flatMap(room => {
      const check = checkRoute(room)
      return check.ok ? [] : [`${room.id}: ${check.why}`]
    })
    expect(problems).toEqual([])
  })

  it('the perch names the Weathercock, and keeps its key and the Keeper hidden', () => {
    const room = perch()
    expect(room.level.tower!.boss).toEqual({ word: 'weathercock', hp: 10 })
    const prizes = room.level.items.filter(item => item.kind === 'key' || item.kind === 'princess')
    expect(prizes.map(item => item.kind).sort()).toEqual(['key', 'princess'])
    expect(prizes.every(item => item.hidden && !item.secret)).toBe(true)
    // Its comb opens in front of whichever side it faces; a stand waits beside each.
    const home = room.level.tower!.marks.boss!, width = WEATHERCOCK_W / TILE
    const combs = [{ col: home.col - 1, row: home.row }, { col: home.col + width, row: home.row }]
    expect(room.level.tower!.marks.stands).toEqual([{ col: combs[0]!.col - 1, row: home.row }, { col: combs[1]!.col + 1, row: home.row }])
  })

  it('Wren can walk to each stand and come to rest in it, from the start', () => {
    const room = perch()
    const stands = room.level.tower!.marks.stands
    expect(STAND_WALKS).toHaveLength(stands.length)
    STAND_WALKS.forEach((walk, index) => {
      const world = towerRouteWorld(room)
      const lives = world.lives
      for (const [count, bits] of walk) for (let i = 0; i < count; i++) stepRoute(world, i === 0 ? bits : bits & ~ROUTE_BIT.cast)
      expect(world.lives).toBe(lives)
      expect(world.onGround && Math.abs(world.player.vx) < 1, `stand ${index}`).toBe(true)
      expect(cellOf(world)).toEqual(stands[index])
    })
  })
})

/** A walk from the start to each stand, found by the room solver and pinned:
 *  to the left one up the stair, to the right one along the floor and up the
 *  steps by the door. */
const STAND_WALKS: readonly (readonly (readonly [ticks: number, bits: number])[])[] = [
  [[4, 0], [31, 10], [9, 2], [7, 0], [31, 10], [9, 2], [7, 0], [15, 2], [4, 0]],
  [
    [4, 0], [31, 10], [9, 2], [7, 0], [31, 10], [9, 2], [7, 0], [31, 10], [20, 2], [32, 0], [28, 2], [7, 0],
    [21, 10], [6, 2], [20, 0], [13, 2], [7, 0], [31, 9], [2, 1], [8, 0],
  ],
]

/** The climb from the start to the stand: up the stair, then along the ledge. */
const CLIMB: readonly (readonly [ticks: number, bits: number])[] = [
  [12, ROUTE_BIT.right | ROUTE_BIT.jump], [1, 0],
  [30, ROUTE_BIT.right | ROUTE_BIT.jump], [1, 0],
  [30, ROUTE_BIT.right | ROUTE_BIT.jump], [1, 0],
  [30, ROUTE_BIT.right | ROUTE_BIT.jump], [1, 0],
  [28, ROUTE_BIT.right], [10, 0],
]
/** The step the pinned fight brings the Weathercock down on, and the step
 *  Wren reaches the Keeper on: a change to the arena, the step order, the
 *  wand or the boss's timing shows up here as a different step. */
const DOWN_AT = 1866
const WON_AT = 1942
/** The same for the fight from the right stand, Wren set down in it facing the comb. */
const DOWN_AT_RIGHT = 856
const WON_AT_RIGHT = 952
/** The longest the fight may run before it is called lost. */
const FIGHT_SECONDS = 180
/** Wren walks to the Keeper in at most this long. */
const WALK_SECONDS = 20

interface Fight {
  readonly world: RoomWorld
  readonly events: RoomEvent[]
  /** The step boss-down came on, or -1; the step the climb was won on, or -1. */
  readonly downAt: number
  readonly wonAt: number
  /** The cell she stood in when the fight began. */
  readonly stood: { readonly col: number; readonly row: number }
  /** True when the door was ever open, or a prize out or taken, before boss-down. */
  readonly doorEarly: boolean
  readonly prizeEarly: boolean
}

const cellOf = (world: RoomWorld): { col: number; row: number } => ({
  col: Math.floor((world.player.x + world.player.w / 2) / TILE),
  row: Math.floor((world.player.y + world.player.h - 1) / TILE),
})

/** Which stand the fight is fought from: the left one, climbed to from the
 *  start, or the right one, Wren set down in it facing the comb (the walk
 *  there is pinned on its own, with the boss down). */
type FightFrom = 'left' | 'right'

/** The pinned fight on the perch, start to finish. */
function fight(from: FightFrom = 'left'): Fight {
  const room = perch()
  const world = createRoomWorld(room.level, PLAY_RULES)
  world.keepEvents = true
  const events: RoomEvent[] = []
  const prizes = world.items.filter(item => item.kind === 'key' || item.kind === 'princess')
  let tick = 0, downAt = -1, wonAt = -1, doorEarly = false, prizeEarly = false
  const watch = (): void => {
    events.push(...world.events)
    if (world.events.some(event => event.type === 'boss-down') && downAt < 0) downAt = tick
    if (downAt < 0) {
      if (world.doorOpen) doorEarly = true
      if (prizes.some(item => !item.hidden || item.taken)) prizeEarly = true
    }
    if (world.state === 'won' && wonAt < 0) wonAt = tick
    world.events = []
  }
  if (from === 'left') {
    for (const [count, bits] of CLIMB) {
      for (let i = 0; i < count; i++) { stepRoute(world, i === 0 ? bits : bits & ~ROUTE_BIT.cast); tick++; watch() }
    }
  } else {
    const stand = room.level.tower!.marks.stands[1]!
    world.player.x = stand.col * TILE + (TILE - world.player.w) / 2
    world.player.y = stand.row * TILE + TILE - world.player.h
    world.facing = -1
  }
  const stood = cellOf(world)
  // On the stand: duck while its feathers fly, and lay a stone the moment its comb opens in front of her.
  for (let i = 0; i < FIGHT_SECONDS * STEPS && downAt < 0; i++) {
    world.input.left = world.input.right = world.input.jump = false
    world.input.down = (world.tower!.boss?.bolts ?? []).some(bolt => bolt.kind === 'feather')
    stepRoom(world, SIM_DT)
    tick++
    const target = targetCell(world)
    if (world.tower!.hurtCells.some(cell => cell.col === target.col && cell.row === target.row)) castWand(world)
    watch()
  }
  // Then off the ledge to the floor, and along it to the Keeper: from the
  // left stand right off its end and back along the floor, from the right
  // stand left over the comb and down.
  const floor = room.level.tower!.marks.keySpawn!.row
  for (let i = 0; i < WALK_SECONDS * STEPS && world.state === 'playing'; i++) {
    const row = cellOf(world).row
    world.input.down = false
    world.input.right = from === 'left' && row < floor && world.onGround
    world.input.left = from === 'right' || row >= floor
    stepRoom(world, SIM_DT)
    tick++
    watch()
  }
  return { world, events, downAt, wonAt, stood, doorEarly, prizeEarly }
}

describe('the Weathercock fought on its perch', () => {
  it('Wren climbs to the stand, brings it down with five crushes, and reaches the Keeper', () => {
    const f = fight()
    const room = perch()
    expect(f.stood).toEqual(room.level.tower!.marks.stands[0])
    expect(f.events.filter(event => event.type === 'life-lost')).toEqual([])
    expect(f.doorEarly).toBe(false)
    expect(f.prizeEarly).toBe(false)
    const hits = f.events.flatMap(event => (event.type === 'boss-hit' ? [event.verb] : []))
    expect(hits).toEqual(['crush', 'crush', 'crush', 'crush', 'crush'])
    expect(f.events.filter(event => event.type === 'boss-down')).toEqual([{ type: 'boss-down', boss: 'weathercock' }])
    expect(f.world.tower!.boss!.down).toBe(true)
    // Its key and the Keeper come out when it falls; the Keeper ends the climb.
    expect(f.world.items.filter(item => item.kind === 'key').every(item => !item.hidden)).toBe(true)
    expect(f.world.items.find(item => item.kind === 'princess')!.taken).toBe(true)
    expect(f.world.state).toBe('won')
    // The candle still burns when she gets there.
    expect(f.world.life).toBeGreaterThan(0)
    expect(f.downAt).toBe(DOWN_AT)
    expect(f.wonAt).toBe(WON_AT)
  })

  it('the same script plays the same fight to the step', () => {
    const first = fight(), second = fight()
    expect([second.downAt, second.wonAt]).toEqual([first.downAt, first.wonAt])
  })

  it('from the right stand its comb opens toward her too: five crushes, no life lost, and the Keeper', () => {
    const f = fight('right')
    const room = perch()
    expect(f.stood).toEqual(room.level.tower!.marks.stands[1])
    expect(f.events.filter(event => event.type === 'life-lost')).toEqual([])
    expect(f.doorEarly).toBe(false)
    expect(f.prizeEarly).toBe(false)
    const hits = f.events.flatMap(event => (event.type === 'boss-hit' ? [event.verb] : []))
    expect(hits).toEqual(['crush', 'crush', 'crush', 'crush', 'crush'])
    expect(f.world.tower!.boss!.down).toBe(true)
    expect(f.world.items.find(item => item.kind === 'princess')!.taken).toBe(true)
    expect(f.world.state).toBe('won')
    expect(f.downAt).toBe(DOWN_AT_RIGHT)
    expect(f.wonAt).toBe(WON_AT_RIGHT)
  })
})
