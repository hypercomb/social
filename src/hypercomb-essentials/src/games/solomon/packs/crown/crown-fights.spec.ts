// games/solomon/packs/crown/crown-fights.spec.ts
//
// The Lantern Crown as a climb reads it: the world member and its
// Lamplighter's set, and the ten rooms a storey asks for (an opener, a
// showcase of the draught, three tier A and four tier B pool rooms, and the
// Weathercock's perch), each proven by its route and kept to the crown's own
// danger and foes. The showcase's decks, and the bell cage's pillar, lie
// farther out than a calm jump carries her: the stored routes cross on the
// gusts and fail in still air, though a calm player can still bridge each
// gap with stones. Tier A routes are shorter than every tier B route, and
// every tier B route rides the wind. Then the Weathercock fought on its perch by pinned
// input scripts under the Tower's rules, the candle burning: Wren climbs to
// the left stand, ducks its feathers and lays a stone in its comb each time
// it crows; the door stays shut and the key and the Keeper stay hidden until
// it falls, and reaching the Keeper wins the climb. Its comb opens on
// whichever side it faces, so the perch has a stand on each side, and the
// fight is won from the right stand too, walked to while it lives. And its
// drop: she lifts the well cover from under it while it struts, and it falls in.

import { describe, expect, it } from 'vitest'
import { BOSS_DROP_HIT, WEATHERCOCK_W } from '../../engine/boss-constants.js'
import { SIM_DT, TILE } from '../../engine/constants.js'
import type { RoomEvent } from '../../engine/events.js'
import { TOWER_EMBER_CAP, WISPS_PER_LIFE_TOWER } from '../../engine/rules-constants.js'
import { stepRoom } from '../../engine/step.js'
import { solidAt } from '../../engine/terrain.js'
import type { RoomInput, RoomRules, RoomWorld } from '../../engine/types.js'
import { castWand, targetCell } from '../../engine/wand.js'
import { createRoomWorld } from '../../engine/world.js'
import { BUILT_IN_ROWS } from '../../parts/built-ins.js'
import { readMember, type FoeMember, type TowerWorldMember } from '../../parts/content-members.js'
import { TOWER_ROOM_MEANING, TOWER_WORLD_MEANING } from '../../parts/content-words.js'
import { checkRoute, replayRoute, ROUTE_BIT, stepRoute, towerRouteWorld } from '../../rooms/route-check.js'
import { solveFrom } from '../../rooms/solver.test.js'
import { readTowerRoom, type TowerAdmitted, type TowerRoom } from '../../rooms/tower-format.js'
import { CROWN_ROWS } from './crown.rows.js'

const STEPS = Math.round(1 / SIM_DT)
/** A pool room's vault door stands at least this many cells from the start, either way. */
const VAULT_DOOR_APART = 3
/** The gust crossings: for each room, the first cell past its gap, where a jump across lands
 *  (the showcase's far deck, the top of the bell cage's pillar). */
const GUST_CROSSINGS: readonly { readonly id: string; readonly far: { readonly col: number; readonly row: number } }[] = [
  { id: 'crown-weather-deck', far: { col: 10, row: 6 } },
  { id: 'crown-bell-cage', far: { col: 10, row: 4 } },
]
/** Stones a calm player lays to bridge a gust crossing, at the most. */
const BRIDGE_STONES = 2
/** Every showcase and tier B route is in the air while a gust blows for at least this many steps. */
const GUST_RIDE_STEPS = 40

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
const showcase = (): TowerRoom => rooms.find(room => room.role === 'showcase')!

/** The room with its draught taken away: the same stone, still air. */
const calm = (room: TowerRoom): TowerRoom => ({ ...room, level: { ...room.level, tower: { ...room.level.tower!, danger: 'none' } } })

/** A route replayed in the proof world: its steps, and the steps she spent in the air while a gust blew. */
function walkRoute(room: TowerRoom): { readonly ticks: number; readonly ridden: number; readonly won: boolean } {
  const world = towerRouteWorld(room)
  let ticks = 0, ridden = 0
  for (const [count, bits] of room.route) {
    for (let i = 0; i < count && world.state === 'playing'; i++) {
      stepRoute(world, i === 0 ? bits : bits & ~ROUTE_BIT.cast)
      ticks++
      if (!world.onGround && (world.tower!.danger?.gust ?? 0) !== 0) ridden++
    }
  }
  return { ticks, ridden, won: world.state === 'won' }
}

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

  it('every pool room\'s vault door can be cast at from a rest beside it that is not the room\'s door', () => {
    for (const room of rooms.filter(room => room.role === 'pool')) {
      const world = towerRouteWorld(room)
      const door = room.level.tower!.marks.vaultDoor!, exit = room.level.door
      const rests = [door.col - 1, door.col + 1].filter(col =>
        !(col === exit.col && door.row === exit.row) && !solidAt(world, col, door.row) && solidAt(world, col, door.row + 1))
      expect(rests.length, room.id).toBeGreaterThan(0)
    }
  })

  // A hang guard, not a budget: "every reachable rest was tried" is an
  // exhaustive search, 36 s alone on a 20-core desktop (2026-12-11), past
  // the suite's 20 s default and slower on a four-core CI runner.
  it('the showcase and the bell cage: the stored routes cross on the gusts, and no calm jump reaches across, though stones can bridge it', { timeout: 180_000 }, () => {
    expect(GUST_CROSSINGS.map(crossing => crossing.id)).toContain(showcase().id)
    for (const { id, far } of GUST_CROSSINGS) {
      const room = rooms.find(room => room.id === id)!
      // The route crosses on the gusts: with still air the same steps never win.
      expect(replayRoute(towerRouteWorld(calm(room)), room.route).won, id).toBe(false)
      // With no stone laid, the far side is out of reach in still air, every rest tried, and within reach on a gust.
      const goal = { kind: 'stand', cell: far } as const
      const still = solveFrom(towerRouteWorld(calm(room)), { goal, maxEdits: 0 })
      expect(still.ok ? '' : still.unproven, id).toBe('every reachable rest was tried')
      expect(solveFrom(towerRouteWorld(room), { goal, maxEdits: 0 }).ok, id).toBe(true)
      // The draught is the route's way over, not the only one: in still air a few stones bridge the gap.
      expect(solveFrom(towerRouteWorld(calm(room)), { goal, maxEdits: BRIDGE_STONES }).ok, id).toBe(true)
    }
  })

  it('tier A routes are all shorter than tier B routes, ranks follow route length, and every tier B route rides the wind', () => {
    const walked = new Map(rooms.map(room => [room.id, walkRoute(room)]))
    const steps = (tier: 'a' | 'b'): number[] =>
      rooms.filter(room => room.tier === tier).sort((a, b) => a.rank! - b.rank!).map(room => walked.get(room.id)!.ticks)
    const a = steps('a'), b = steps('b')
    expect(Math.max(...a)).toBeLessThan(Math.min(...b))
    for (const list of [a, b]) expect(list).toEqual([...list].sort((x, y) => x - y))
    for (const room of rooms.filter(room => room.tier === 'b' || room.role === 'showcase')) {
      expect(walked.get(room.id)!.won, room.id).toBe(true)
      expect(walked.get(room.id)!.ridden, room.id).toBeGreaterThanOrEqual(GUST_RIDE_STEPS)
    }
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
/** The same for the fight from the right stand, walked to while it lives. */
const DOWN_AT_RIGHT = 1769
const WON_AT_RIGHT = 1866
/** The step the scripted drop lands it in the well on. */
const DROP_AT = 1075
/** The longest the fight may run before it is called lost. */
const FIGHT_SECONDS = 180
/** Wren walks to the Keeper in at most this long. */
const WALK_SECONDS = 20
/** No leg of a scripted walk takes longer than this. */
const LEG_SECONDS = 30
/** Off the left stand she lets go two pixels short of its end and drifts over it. */
const STEP_OFF_X = 7 * TILE - 2
/** A hop holds jump this many steps, and lasts at least this many. */
const HOP_JUMP_STEPS = 20
const HOP_STEPS = 25
/** A hop steers until her middle is this close to the cell's middle. */
const HOP_SLACK = 4
/** The steps by the door, from the floor up toward the right stand: each a cell she can stand in. */
const STEPS_BY_THE_DOOR = [{ col: 11, row: 7 }, { col: 12, row: 6 }, { col: 13, row: 5 }]
/** On the way to the right stand she walks the floor until her middle is two pixels into column 10, under the first step. */
const RIGHT_WALK_X = 10 * TILE + 2
/** The drop waits for its crow after this many earlier ones (its third). */
const DROP_ON_CROW = 2
/** Stepping back in for the cover's middle stone, she stops when her front edge is this close to it… */
const COVER_EDGE_SLACK = 2
/** …or her middle is this far into the cell before it. */
const COVER_MIDDLE_SLACK = 4

const cellOf = (world: RoomWorld): { col: number; row: number } => ({
  col: Math.floor((world.player.x + world.player.w / 2) / TILE),
  row: Math.floor((world.player.y + world.player.h - 1) / TILE),
})
const middle = (world: RoomWorld): number => world.player.x + world.player.w / 2
const crowing = (world: RoomWorld): boolean => world.tower!.boss?.mode === 'crow'
const feathersFlying = (world: RoomWorld): boolean => (world.tower!.boss?.bolts ?? []).some(bolt => bolt.kind === 'feather')

/** The perch played step by step under the climb's rules, its news gathered. */
class Play {
  readonly world: RoomWorld
  readonly events: RoomEvent[] = []
  readonly #prizes: RoomWorld['items']
  tick = 0
  /** The step boss-down came on, or -1; the step the climb was won on, or -1. */
  downAt = -1
  wonAt = -1
  /** True when the door was ever open, or a prize out or taken, before boss-down. */
  doorEarly = false
  prizeEarly = false

  constructor() {
    this.world = createRoomWorld(perch().level, PLAY_RULES)
    this.world.keepEvents = true
    this.#prizes = this.world.items.filter(item => item.kind === 'key' || item.kind === 'princess')
  }

  /** One step of a pinned tape. */
  press(bits: number): void {
    stepRoute(this.world, bits)
    this.#after()
  }

  /** One step holding these inputs; `then` runs after the step, before its news is read. */
  hold(input: Partial<RoomInput>, then?: () => void): void {
    const held = this.world.input
    held.left = !!input.left
    held.right = !!input.right
    held.jump = !!input.jump
    held.down = !!input.down
    stepRoom(this.world, SIM_DT)
    then?.()
    this.#after()
  }

  /** Holds what `input` says each step until `done`; false when it never came. */
  until(input: (world: RoomWorld) => Partial<RoomInput>, done: (world: RoomWorld) => boolean): boolean {
    const lives = this.world.lives
    for (let i = 0; i < LEG_SECONDS * STEPS; i++) {
      if (done(this.world)) return true
      if (this.world.state !== 'playing' || this.world.lives < lives) return false
      this.hold(input(this.world))
    }
    return false
  }

  /** Ducks, then casts at the cell in front of her feet. */
  liftUnderfoot(): { cell: { col: number; row: number }; cast: string } {
    expect(this.until(() => ({ down: true }), world => world.ducking)).toBe(true)
    this.world.input.down = true
    return { cell: targetCell(this.world), cast: castWand(this.world) }
  }

  #after(): void {
    const world = this.world
    this.tick++
    this.events.push(...world.events)
    if (world.events.some(event => event.type === 'boss-down') && this.downAt < 0) this.downAt = this.tick
    if (this.downAt < 0) {
      if (world.doorOpen) this.doorEarly = true
      if (this.#prizes.some(item => !item.hidden || item.taken)) this.prizeEarly = true
    }
    if (world.state === 'won' && this.wonAt < 0) this.wonAt = this.tick
    world.events = []
  }
}

/** Up the stair to the left stand. */
function climb(play: Play): void {
  for (const [count, bits] of CLIMB) for (let i = 0; i < count; i++) play.press(i === 0 ? bits : bits & ~ROUTE_BIT.cast)
}

/** From the left stand down beside it to the floor, and along the floor
 *  until her middle reaches `x`. On the stand she ducks its feathers;
 *  falling, she holds left against the stand's side, as the wind would carry
 *  her into the boss; on the floor she walks only while it crows, and ducks
 *  the rest of the time, as it sheds its feathers right over her head. */
function downToFloor(play: Play, x: number): void {
  expect(play.until(world => (feathersFlying(world) ? { down: true } : world.player.x < STEP_OFF_X ? { right: true } : {}), world => !world.onGround)).toBe(true)
  expect(play.until(() => ({ left: true }), world => world.onGround)).toBe(true)
  expect(play.until(world => (crowing(world) && !feathersFlying(world) ? { right: true } : { down: true }), world => middle(world) >= x)).toBe(true)
}

/** A hop to a cell one storey up: jump, and steer for the cell's middle
 *  (against the wind too) until she stands there. */
function hopTo(play: Play, cell: { col: number; row: number }): void {
  const aim = cell.col * TILE + TILE / 2
  let step = 0
  const steer = (world: RoomWorld): Partial<RoomInput> =>
    ({ left: middle(world) > aim + HOP_SLACK, right: middle(world) < aim - HOP_SLACK, jump: step++ < HOP_JUMP_STEPS })
  expect(play.until(steer, world => step > HOP_STEPS && world.onGround && Math.abs(middle(world) - aim) <= HOP_SLACK)).toBe(true)
  expect(cellOf(play.world)).toEqual(cell)
}

/** Which stand the fight is fought from: the left one, climbed to from the
 *  start, or the right one, walked to while it lives: down beside the left
 *  stand to the floor, then up the steps by the door. */
type FightFrom = 'left' | 'right'

/** The pinned fight on the perch, start to finish. */
function fight(from: FightFrom = 'left'): Play & { readonly stood: { col: number; row: number } } {
  const room = perch()
  const play = new Play()
  const world = play.world
  climb(play)
  if (from === 'right') {
    downToFloor(play, RIGHT_WALK_X)
    for (const step of STEPS_BY_THE_DOOR) hopTo(play, step)
    hopTo(play, room.level.tower!.marks.stands[1]!)
  }
  const stood = cellOf(world)
  // On the stand: duck while its feathers fly, and lay a stone the moment its comb opens in front of her.
  for (let i = 0; i < FIGHT_SECONDS * STEPS && play.downAt < 0 && world.state === 'playing'; i++) {
    play.hold({ down: feathersFlying(world) }, () => {
      const target = targetCell(world)
      if (world.tower!.hurtCells.some(cell => cell.col === target.col && cell.row === target.row)) castWand(world)
    })
  }
  // Then off the ledge to the floor, and along it to the Keeper: from the
  // left stand right off its end and back along the floor, from the right
  // stand left over the comb and down.
  const floor = room.level.tower!.marks.keySpawn!.row
  for (let i = 0; i < WALK_SECONDS * STEPS && world.state === 'playing'; i++) {
    const row = cellOf(world).row
    play.hold({ right: from === 'left' && row < floor && world.onGround, left: from === 'right' || row >= floor })
  }
  return Object.assign(play, { stood })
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

  it('walked to the right stand while it lives, its comb opens toward her too: five crushes, no life lost, and the Keeper', () => {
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

  it('its drop: she lifts the well cover from under it as it struts, and it falls into the well', () => {
    const play = new Play()
    const world = play.world
    const home = perch().level.tower!.marks.boss!
    const well = { left: home.col, row: home.row + 5 }
    climb(play)
    downToFloor(play, (well.left + 1) * TILE)
    // The far stone of the cover first, from the floor under the perch.
    expect(play.liftUnderfoot()).toEqual({ cell: { col: well.left + 2, row: well.row }, cast: 'dispel' })
    // Ducked under its feathers until it crows the third time; then back out of its way before it flies down.
    expect(play.until(() => ({ down: true }), w => w.tower!.boss!.count === DROP_ON_CROW && w.tower!.boss!.mode === 'crow')).toBe(true)
    expect(play.until(() => ({ left: true }), w => middle(w) < well.left * TILE - TILE / 2)).toBe(true)
    // It lands on the cover and struts away from her to the wall, and spreads its wings on the middle stone.
    expect(play.until(() => ({}), w => w.tower!.boss!.mode === 'spread')).toBe(true)
    expect(play.until(() => ({ right: true }), w => w.player.x + w.player.w >= (well.left + 1) * TILE - COVER_EDGE_SLACK || middle(w) >= well.left * TILE + COVER_MIDDLE_SLACK)).toBe(true)
    expect(play.liftUnderfoot()).toEqual({ cell: { col: well.left + 1, row: well.row }, cast: 'dispel' })
    expect(play.until(() => ({}), w => w.tower!.boss!.mode === 'fallen')).toBe(true)
    const boss = world.tower!.boss!
    expect(play.events.filter(event => event.type === 'life-lost')).toEqual([])
    expect(play.events.filter(event => event.type === 'boss-hit')).toEqual([
      { type: 'boss-hit', boss: 'weathercock', verb: 'drop', left: perch().level.tower!.boss!.hp - BOSS_DROP_HIT },
    ])
    expect(boss.down).toBe(false)
    // It lies in the well, its feet on the floor below the cover.
    expect(Math.floor((boss.body.y + boss.body.h - 1) / TILE)).toBe(well.row + 1)
    expect(play.tick).toBe(DROP_AT)
  })
})
