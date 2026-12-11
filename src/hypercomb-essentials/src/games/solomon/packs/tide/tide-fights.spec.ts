// games/solomon/packs/tide/tide-fights.spec.ts
//
// The Tide Galleries as the pack ships them: the world member and its
// Beachcomber's set, the ten rooms and what each role carries, every room
// proven by its own route, the foes kept to the world's own cast, the
// showcase and every tier-B route taken through the water, and Saltjaw
// fought in its grotto by a pinned input script that meets the tide. The
// script walks Wren to her stand and lays a stone into the eye stalks each
// time they peek out of the jar while the water is low. When the tide comes
// in she lays a stone behind her and waits on it above the flood while
// Saltjaw swims at her; when the tide turns and Saltjaw is back on its
// shelf she drops to the floor, lifts the one stone under it, and it falls
// to the floor. Once it is down she walks on to the key and out of the door,
// which stays shut, the key hidden, until then.

import { describe, expect, it } from 'vitest'
import { SIM_DT, TILE } from '../../engine/constants.js'
import { WATER_RISE_S } from '../../engine/danger-constants.js'
import { waterFactor } from '../../engine/dangers.js'
import type { RoomEvent } from '../../engine/events.js'
import { stepRoom } from '../../engine/step.js'
import type { RoomWorld } from '../../engine/types.js'
import { castWand, targetCell } from '../../engine/wand.js'
import { createRoomWorld } from '../../engine/world.js'
import { fnvText, hex8 } from '../../places/golden-trace.test.js'
import { BUILT_IN_ROWS } from '../../parts/built-ins.js'
import { readMember, type FoeMember, type ItemMember, type TowerWorldMember } from '../../parts/content-members.js'
import { TOWER_ROOM_MEANING, TOWER_WORLD_MEANING } from '../../parts/content-words.js'
import { checkRoute, ROUTE_BANDS, ROUTE_BIT, routeWorld, stepRoute, TOWER_PROOF_RULES } from '../../rooms/route-check.js'
import { solveRoom } from '../../rooms/solver.test.js'
import { readTowerRoom, type TowerAdmitted, type TowerRoom } from '../../rooms/tower-format.js'
import { TIDE_ROWS } from './tide.rows.js'

const STEPS = Math.round(1 / SIM_DT)
/** The step Saltjaw goes down on, and the step Wren walks out of the door. */
const DOWN_AT = 1694
const WON_AT = 1853
/** The chained hash of every step's state in the pinned fight (the
 *  golden-trace pattern): Wren, the room's state, the grid, the items and the
 *  Tower's own state (the tide and Saltjaw) folded in after each step. */
const FIGHT_HASH = '78a15822'
/** The share of its steps the showcase and every tier-B route spend in the water. */
const WET_SHARE = 0.25
/** How long the showcase's two searches may take on a loaded machine. */
const SHOWCASE_SEARCH_MS = 400_000
/** How near a cell's middle, in tiles, a walk counts as there. */
const AT_CELL = 0.05
/** How long the script holds left, and the jump, to climb onto the stone it laid behind it. */
const CLIMB_LEFT_STEPS = 22
const CLIMB_JUMP_STEPS = 10
const CLIMB_STEPS = 30
/** The column Wren walks out to before she drops to the grotto floor, and the
 *  row her body must have reached for the floor to count. */
const DROP_OFF_COL = 4.5
const FLOOR_ROW = 8.5
/** The pool rooms a world ships in this wave, by tier. */
const TIER_A_ROOMS = 3
const TIER_B_ROOMS = 4
/** The kinds the Tide Galleries' foes may be (ID §3.3): murk, dusk owlet,
 *  fizz and kiln face. Echoes come only from an echo rift, never on their own. */
const TIDE_CAST: ReadonlySet<string> = new Set(['ghost', 'neul', 'sparkball', 'gargoil'])
/** TW §5.2: a tier-B room carries at least two foes. */
const TIER_B_FOES = 2

const foes = new Map<string, FoeMember>()
const items = new Map<string, ItemMember>()
for (const text of BUILT_IN_ROWS) {
  const reading = readMember(text)
  if (reading.ok && reading.meaning === 'solomon:foe') foes.set((reading.value as FoeMember).id, reading.value as FoeMember)
  if (reading.ok && reading.meaning === 'solomon:item') items.set((reading.value as ItemMember).id, reading.value as ItemMember)
}
const ADMITTED: TowerAdmitted = { foe: id => foes.get(id) ?? null, item: id => items.get(id) ?? null }

const worlds: TowerWorldMember[] = []
const rooms: TowerRoom[] = []
for (const text of TIDE_ROWS) {
  if (text.startsWith(`${TOWER_ROOM_MEANING} `)) {
    const reading = readTowerRoom(text, ADMITTED)
    if (reading.ok) rooms.push(reading.room)
  } else {
    const reading = readMember(text)
    if (reading.ok && reading.meaning === TOWER_WORLD_MEANING) worlds.push(reading.value as TowerWorldMember)
  }
}
const roomsOf = (role: TowerRoom['role'], tier: TowerRoom['tier'] = null): TowerRoom[] =>
  rooms.filter(room => room.role === role && room.tier === tier)
const grotto = (): TowerRoom => roomsOf('boss')[0]!

interface Fight {
  readonly world: RoomWorld
  readonly events: RoomEvent[]
  readonly downAt: number
  readonly wonAt: number
  /** The chained per-step state hash. */
  readonly hash: string
  /** True when the door was ever open, or the key out, before Saltjaw was down. */
  readonly early: boolean
  /** True when Saltjaw swam at Wren on the flood before it was down. */
  readonly swam: boolean
  /** The step the tide first turned (its 'end' event), or -1. */
  readonly turnedAt: number
  /** The step of each hit, in order. */
  readonly hitAt: number[]
}

type Step = 'stand' | 'crush' | 'climb' | 'perch' | 'down' | 'under' | 'lift' | 'out'

/** The pinned script in Saltjaw's grotto, under the Tower's own rules. */
function fight(seconds = 60): Fight {
  const room = grotto()
  const world = createRoomWorld(room.level, { foeRules: 'tower', headBump: 'lift' })
  world.keepEvents = true
  const water = room.level.tower!.water!
  const stand = room.level.tower!.marks.stands[0]!
  const key = world.items.find(item => item.kind === 'key')!
  const events: RoomEvent[] = []
  const hitAt: number[] = []
  let downAt = -1, wonAt = -1, turnedAt = -1, early = false, swam = false, hash = fnvText('')
  let step: Step = 'stand', climb = 0
  const open = (): boolean => {
    const target = targetCell(world)
    return world.tower!.hurtCells.some(cell => cell.col === target.col && cell.row === target.row)
  }
  for (let i = 1; i <= seconds * STEPS && wonAt < 0; i++) {
    const p = world.player
    const col = (p.x + p.w / 2) / TILE
    const boss = world.tower!.boss
    world.events = []
    world.input.left = world.input.right = world.input.down = world.input.jump = false
    // To the stand; a stone into the eye stalks at each peek while the water is low.
    if (step === 'stand') {
      if (col < stand.col + 0.5 - AT_CELL) world.input.right = true
      else step = 'crush'
    }
    if (step === 'crush') {
      world.facing = 1
      if (open()) castWand(world)
      if (world.tower!.danger!.surface < water.start) step = 'climb'
    }
    // The tide is coming in: a stone behind her, and up onto it, above the flood.
    if (step === 'climb') {
      world.facing = -1
      if (climb === 0) castWand(world)
      world.input.left = climb > 0 && climb < CLIMB_LEFT_STEPS
      world.input.jump = climb > 0 && climb < CLIMB_JUMP_STEPS
      if (++climb > CLIMB_STEPS) step = 'perch'
    }
    // Wait out the flood until the tide turns and Saltjaw is home on its shelf.
    if (step === 'perch' && turnedAt > 0 && boss && boss.mode === 'sit') step = 'down'
    if (step === 'down') {
      if (col > DROP_OFF_COL && p.y < FLOOR_ROW * TILE) world.input.left = true
      else if (p.y >= FLOOR_ROW * TILE && world.onGround) step = 'under'
    }
    if (step === 'under') {
      if (col < stand.col + 0.5 - AT_CELL) world.input.right = true
      else step = 'lift'
    }
    // Lift the one stone under it while it sits home on its shelf.
    if (step === 'lift' && boss && !boss.flying && boss.body.y === boss.home.y) {
      world.facing = 1
      castWand(world)
      step = 'out'
    }
    if (step === 'out' && downAt > 0) world.input.right = true

    stepRoom(world, SIM_DT)
    hash = fnvText(JSON.stringify([world.player, world.facing, world.state, world.life, world.doorOpen, world.items, Array.from(world.grid), world.tower]), hash)
    events.push(...world.events)
    for (const event of world.events) {
      if (event.type === 'boss-hit') hitAt.push(i)
      if (event.type === 'danger' && event.danger === 'water' && event.phase === 'end' && turnedAt < 0) turnedAt = i
    }
    if (downAt < 0 && world.tower!.boss?.mode === 'swim') swam = true
    if (downAt < 0 && world.events.some(event => event.type === 'boss-down')) downAt = i
    if (downAt < 0 && (world.doorOpen || !key.hidden || key.taken)) early = true
    if (world.state === 'won') wonAt = i
  }
  return { world, events, downAt, wonAt, early, swam, turnedAt, hitAt, hash: hex8(hash) }
}

/** A door room's route replayed as the proof replays it (foes out, the tide
 *  held at its top) on a level of its own: whether it wins, its steps, and
 *  how many of them Wren spends in the water. */
function wetSteps(room: TowerRoom, level = room.level): { readonly won: boolean; readonly ticks: number; readonly wet: number } {
  const world = routeWorld(level, TOWER_PROOF_RULES)
  let ticks = 0, wet = 0
  for (const [count, bits] of room.route) {
    for (let i = 0; i < count && world.state === 'playing'; i++) {
      stepRoute(world, i === 0 ? bits : bits & ~ROUTE_BIT.cast)
      ticks++
      if (waterFactor(world, world.player) < 1) wet++
    }
  }
  return { won: world.state === 'won', ticks, wet }
}

/** The same level with its danger and its tide taken out. */
function withoutWater(room: TowerRoom): TowerRoom['level'] {
  const { water: _water, ...tower } = room.level.tower!
  return { ...room.level, tower: { ...tower, danger: 'none' } }
}

describe('the Tide Galleries pack', () => {
  it('every text reads strictly: one world and its ten rooms, each id its own', () => {
    expect(worlds.length + rooms.length).toBe(TIDE_ROWS.length)
    expect(worlds).toHaveLength(1)
    expect(rooms).toHaveLength(3 + TIER_A_ROOMS + TIER_B_ROOMS)
    const ids = [...worlds.map(world => world.id), ...rooms.map(room => room.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('the world is the third storey, with its tide, its tune and the Beachcomber\'s set', () => {
    const world = worlds[0]!
    expect([world.id, world.name, world.storey, world.look, world.danger, world.tune]).toEqual(
      ['tide', 'Tide Galleries', 3, 'tide', 'water', 'glass-water'])
    expect(world.set.id).toBe('beachcombers-set')
    expect(world.set.name).toBe("Beachcomber's set")
    expect(world.set.pieces.map(piece => [piece.id, piece.name])).toEqual(
      [['sea-glass', 'Sea glass'], ['cork-float', 'Cork float'], ['whelk-horn', 'Whelk horn']])
    // The whole set unlocks the Damp Wick: the offer the Tower pack ties to this set.
    expect(world.set.unlock).toEqual({ kind: 'offer', id: 'offer-slow-sand' })
  })

  it('every room joins the world, wears its look and carries its tide', () => {
    for (const room of rooms) {
      expect(room.world, room.id).toBe('tide')
      const tower = room.level.tower!
      expect(tower.look, room.id).toBe('tide')
      expect(tower.danger, room.id).toBe('water')
      expect(tower.water, room.id).toBeDefined()
    }
  })

  it('one opener, one showcase, one boss, and the pool in two tiers ranked in order', () => {
    expect(roomsOf('opener')).toHaveLength(1)
    expect(roomsOf('showcase')).toHaveLength(1)
    expect(roomsOf('boss')).toHaveLength(1)
    const tierA = roomsOf('pool', 'a').map(room => room.rank!)
    const tierB = roomsOf('pool', 'b').map(room => room.rank!)
    expect(tierA).toHaveLength(TIER_A_ROOMS)
    expect(tierB).toHaveLength(TIER_B_ROOMS)
    expect(new Set([...tierA, ...tierB]).size).toBe(TIER_A_ROOMS + TIER_B_ROOMS)
    expect(Math.max(...tierA)).toBeLessThan(Math.min(...tierB))
  })

  it('every pool room holds a keepsake slot, a vault door and a find of its own', () => {
    for (const room of roomsOf('pool', 'a').concat(roomsOf('pool', 'b'))) {
      const marks = room.level.tower!.marks
      expect(marks.keepsake, room.id).not.toBeNull()
      expect(marks.vaultDoor, room.id).not.toBeNull()
      const keepsake = marks.keepsake!
      const finds = room.level.items.filter(item => item.hidden && !(item.col === keepsake.col && item.row === keepsake.row))
      expect(finds.length, room.id).toBeGreaterThan(0)
    }
  })

  it('every tier-B room carries at least two foes', () => {
    for (const room of roomsOf('pool', 'b')) expect(room.level.enemies.length, room.id).toBeGreaterThanOrEqual(TIER_B_FOES)
  })

  it('every tier-B route is longer than every tier-A route, and each tier ranks by its routes', () => {
    const ticks = (room: TowerRoom): number => {
      const check = checkRoute(room)
      return check.ok ? check.ticks : Number.NaN
    }
    const byRank = (tier: TowerRoom['tier']): TowerRoom[] => roomsOf('pool', tier).sort((one, two) => one.rank! - two.rank!)
    const tierA = byRank('a').map(ticks)
    const tierB = byRank('b').map(ticks)
    expect(Math.min(...tierB)).toBeGreaterThan(Math.max(...tierA))
    expect(tierA).toEqual([...tierA].sort((one, two) => one - two))
    expect(tierB).toEqual([...tierB].sort((one, two) => one - two))
  })

  it('every room is proven by the route it carries', () => {
    for (const room of rooms) expect(checkRoute(room), room.id).toMatchObject({ ok: true })
  })

  it('the showcase makes the tide its puzzle: dry, Wren climbs out with no stone laid; in the water she cannot', () => {
    const showcase = roomsOf('showcase')[0]!
    const wet = wetSteps(showcase)
    expect(wet.won).toBe(true)
    expect(wet.wet).toBeGreaterThanOrEqual(wet.ticks * WET_SHARE)
    // The solver, holding the tide at its top, finds no way out without a
    // stone laid; with the water taken out it finds one.
    const proof = { rules: TOWER_PROOF_RULES, maxEdits: 0, share: ROUTE_BANDS.showcase }
    expect(solveRoom(showcase.level, proof)).toMatchObject({ ok: false, unproven: 'every reachable rest was tried' })
    expect(solveRoom(withoutWater(showcase), proof)).toMatchObject({ ok: true })
  }, SHOWCASE_SEARCH_MS)

  it('every tier-B route goes through the water', () => {
    for (const room of roomsOf('pool', 'b')) {
      const wet = wetSteps(room)
      expect(wet.won, room.id).toBe(true)
      expect(wet.wet, room.id).toBeGreaterThanOrEqual(wet.ticks * WET_SHARE)
    }
  })

  it('the foes keep to the world\'s own cast', () => {
    for (const room of rooms) {
      for (const foe of room.level.enemies) expect(TIDE_CAST.has(foe.kind ?? 'goblin'), `${room.id} ${foe.kind}`).toBe(true)
      for (const rift of room.level.mirrors) expect(rift.kind ?? 'demonhead', room.id).toBe('demonhead')
    }
  })
})

describe('Saltjaw fought in its grotto', () => {
  it('the grotto names Saltjaw, a stand beside its eye stalks, and the key waiting hidden', () => {
    const room = grotto()
    const tower = room.level.tower!
    expect(tower.boss).toEqual({ word: 'saltjaw', hp: 8 })
    expect(tower.marks.stands.length).toBeGreaterThan(0)
    expect(tower.marks.keySpawn).not.toBeNull()
    expect(room.level.items.filter(item => item.kind === 'key').every(item => item.hidden)).toBe(true)
  })

  it('the pinned script meets the tide: three crushes at low water, the flood, then a drop off its one stone', () => {
    const f = fight()
    expect(f.events.filter(event => event.type === 'life-lost')).toEqual([])
    expect(f.early).toBe(false)
    const hits = f.events.flatMap(event => (event.type === 'boss-hit' ? [event.verb] : []))
    expect(hits).toEqual(['crush', 'crush', 'crush', 'drop'])
    // The crushes at low water leave it standing; the flood comes, Saltjaw
    // swims at her, and only after the tide turns does the drop finish it.
    expect(f.hitAt.slice(0, 3).every(at => at <= WATER_RISE_S * STEPS)).toBe(true)
    expect(f.swam).toBe(true)
    expect(f.turnedAt).toBeGreaterThan(0)
    expect(f.hitAt[3]!).toBeGreaterThan(f.turnedAt)
    expect(f.events.filter(event => event.type === 'boss-down')).toHaveLength(1)
    expect(f.world.tower!.boss!.down).toBe(true)
    expect(f.world.tower!.boss!.hp).toBe(0)
    expect(f.downAt).toBe(DOWN_AT)
    expect(f.wonAt).toBe(WON_AT)
    expect(f.hash).toBe(FIGHT_HASH)
    expect(f.world.state).toBe('won')
  })

  it('the same script plays the same fight to the step', () => {
    const one = fight()
    const two = fight()
    expect([one.downAt, one.wonAt, one.hash]).toEqual([two.downAt, two.wonAt, two.hash])
  })
})
