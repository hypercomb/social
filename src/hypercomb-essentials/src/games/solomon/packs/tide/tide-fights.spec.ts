// games/solomon/packs/tide/tide-fights.spec.ts
//
// The Tide Galleries as the pack ships them: the world member and its
// Beachcomber's set, the ten rooms and what each role carries, every room
// proven by its own route, the foes kept to the world's own cast, and
// Saltjaw fought in its grotto by a pinned input script. The script walks
// Wren to her stand, lays a stone into the eye stalks each time they peek
// out of the jar, and once Saltjaw is down walks on to the key and out of
// the door. The door stays shut and the key hidden until then.

import { describe, expect, it } from 'vitest'
import { SIM_DT, TILE } from '../../engine/constants.js'
import type { RoomEvent } from '../../engine/events.js'
import { stepRoom } from '../../engine/step.js'
import type { RoomWorld } from '../../engine/types.js'
import { castWand, targetCell } from '../../engine/wand.js'
import { createRoomWorld } from '../../engine/world.js'
import { fnvText, hex8 } from '../../places/golden-trace.test.js'
import { BUILT_IN_ROWS } from '../../parts/built-ins.js'
import { readMember, type FoeMember, type ItemMember, type TowerWorldMember } from '../../parts/content-members.js'
import { TOWER_ROOM_MEANING, TOWER_WORLD_MEANING } from '../../parts/content-words.js'
import { checkRoute } from '../../rooms/route-check.js'
import { readTowerRoom, type TowerAdmitted, type TowerRoom } from '../../rooms/tower-format.js'
import { TIDE_ROWS } from './tide.rows.js'

const STEPS = Math.round(1 / SIM_DT)
/** The step Saltjaw goes down on, and the step Wren walks out of the door. */
const DOWN_AT = 368
const WON_AT = 478
/** The chained hash of every step's state in the pinned fight (the
 *  golden-trace pattern): Wren, the room's state, the grid, the items and the
 *  Tower's own state (the tide and Saltjaw) folded in after each step. */
const FIGHT_HASH = '9cafb3fc'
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
}

/** The pinned script in Saltjaw's grotto, under the Tower's own rules. */
function fight(seconds = 60): Fight {
  const room = grotto()
  const world = createRoomWorld(room.level, { foeRules: 'tower', headBump: 'lift' })
  world.keepEvents = true
  const stand = room.level.tower!.marks.stands[0]!
  const standX = stand.col * TILE + TILE / 2
  const key = world.items.find(item => item.kind === 'key')!
  const events: RoomEvent[] = []
  let downAt = -1, wonAt = -1, early = false, hash = fnvText('')
  for (let i = 1; i <= seconds * STEPS && wonAt < 0; i++) {
    // To the stand, and still there; once Saltjaw is down, on to the key and the door.
    world.input.right = downAt < 0 ? world.player.x + world.player.w / 2 < standX - 2 : true
    world.events = []
    stepRoom(world, SIM_DT)
    if (downAt < 0) {
      world.facing = 1
      const target = targetCell(world)
      if (world.tower!.hurtCells.some(cell => cell.col === target.col && cell.row === target.row)) castWand(world)
    }
    hash = fnvText(JSON.stringify([world.player, world.facing, world.state, world.life, world.doorOpen, world.items, Array.from(world.grid), world.tower]), hash)
    events.push(...world.events)
    if (downAt < 0 && world.events.some(event => event.type === 'boss-down')) downAt = i
    if (downAt < 0 && (world.doorOpen || !key.hidden || key.taken)) early = true
    if (world.state === 'won') wonAt = i
  }
  return { world, events, downAt, wonAt, early, hash: hex8(hash) }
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

  it('the pinned script beats it with four crushes, the door shut until then, and walks out', () => {
    const f = fight()
    expect(f.events.filter(event => event.type === 'life-lost')).toEqual([])
    expect(f.early).toBe(false)
    const hits = f.events.flatMap(event => (event.type === 'boss-hit' ? [event.verb] : []))
    expect(hits).toEqual(['crush', 'crush', 'crush', 'crush'])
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
