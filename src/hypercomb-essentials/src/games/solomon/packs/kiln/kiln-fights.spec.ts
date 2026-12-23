// games/solomon/packs/kiln/kiln-fights.spec.ts
//
// The Kiln Halls pack as it ships: the world reads with its keepsake set,
// every room reads strictly, keeps to the world's danger and foe cast, and is
// proven by its route; in the showcase and every tier B room the cracked
// stone falls away under Wren (never lifted by her wand) and gates the way:
// made sound, the route never wins. The bands climb: tier A takes 3-8 casts,
// tier B more casts and more steps than any tier A room, the showcase 5-12
// casts. Mother Kiln is beaten in her own hearth by a pinned input script
// that a player could press, with the door shut and the key hidden until she
// is down, and the room won afterwards.

import { describe, expect, it } from 'vitest'
import { SIM_DT, TILE } from '../../engine/constants.js'
import type { RoomEvent } from '../../engine/events.js'
import { stepRoom } from '../../engine/step.js'
import type { RoomRules, RoomWorld } from '../../engine/types.js'
import { castWand, targetCell } from '../../engine/wand.js'
import { createRoomWorld } from '../../engine/world.js'
import { BUILT_IN_ROWS } from '../../parts/built-ins.js'
import { readMember, type FoeMember, type TowerWorldMember } from '../../parts/content-members.js'
import { TOWER_ROOM_MEANING, TOWER_WORLD_MEANING } from '../../parts/content-words.js'
import type { EnemyKind } from '../../rooms/room-format.js'
import { ROUTE_BIT, checkRoute, replayRoute, stepRoute, towerRouteWorld } from '../../rooms/route-check.js'
import { readTowerRoom, type TowerAdmitted, type TowerRoom } from '../../rooms/tower-format.js'
import { KILN_ROWS } from './kiln.rows.js'

const STEPS = Math.round(1 / SIM_DT)
/** The foes of the Kiln Halls: kiln face, slag tortoise, flint hare, bramble imp, watch glyph. */
const KILN_CAST: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['gargoil', 'dragon', 'saramandor', 'goblin', 'panel'])
/** The step Mother Kiln goes down on, and the step the room is won on, under the pinned script. */
const DOWN_AT = 788
const WON_AT = 932
/** The Tower's own rules for a fight: its foes, the one-bump lift, the candle burning. */
const FIGHT_RULES: Partial<RoomRules> = { foeRules: 'tower', headBump: 'lift' }

const foes = new Map<string, FoeMember>()
for (const text of BUILT_IN_ROWS) {
  const reading = readMember(text)
  if (reading.ok && reading.meaning === 'solomon:foe') foes.set((reading.value as FoeMember).id, reading.value as FoeMember)
}
const ADMITTED: TowerAdmitted = { foe: id => foes.get(id) ?? null, item: () => null }

const worldTexts = KILN_ROWS.filter(text => text.startsWith(`${TOWER_WORLD_MEANING} `))
const rooms: TowerRoom[] = []
for (const text of KILN_ROWS.filter(row => row.startsWith(`${TOWER_ROOM_MEANING} `))) {
  const reading = readTowerRoom(text, ADMITTED)
  if (reading.ok) rooms.push(reading.room)
}
const hearth = (): TowerRoom => rooms.find(room => room.role === 'boss')!

/** What a room's own route does when replayed on the real engine (foes out,
 *  the crumbling stone running): its steps, its casts and the stones that fall
 *  away. A cracked stone lifted by the wand starts falling on the same step as
 *  the cast that names it: that is a lift, not a fall. */
function walkRoute(room: TowerRoom): { readonly ticks: number; readonly casts: number; readonly falls: number } {
  const w = towerRouteWorld(room)
  w.keepEvents = true
  let ticks = 0, casts = 0, falls = 0
  for (const [count, bits] of room.route) {
    if (bits & ROUTE_BIT.cast) casts++
    for (let i = 0; i < count && w.state === 'playing'; i++) {
      w.events = []
      stepRoute(w, i === 0 ? bits : bits & ~ROUTE_BIT.cast)
      ticks++
      const lifted = w.events.flatMap(event => (event.type === 'cast' ? [event.cell] : []))
      falls += w.events.filter(event => event.type === 'danger' && event.phase === 'start'
        && !lifted.some(cell => cell.col === event.cell?.col && cell.row === event.cell?.row)).length
    }
  }
  return { ticks, casts, falls }
}

interface Fight {
  readonly world: RoomWorld
  readonly events: RoomEvent[]
  readonly downAt: number
  readonly wonAt: number
  /** True when the door was open, or the key out or taken, before she was down. */
  readonly early: boolean
}

/** The pinned script. Walk west onto the step beside her door and stop; duck,
 *  and lay a stone the moment her door hangs open in front of Wren. Once she
 *  is down, stand up and walk east: down off the step, over the key and out. */
function fight(seconds = 60): Fight {
  const room = hearth()
  const w = createRoomWorld(room.level, FIGHT_RULES)
  w.keepEvents = true
  const stand = room.level.tower!.marks.stands[0]!
  const key = w.items.find(item => item.kind === 'key')!
  const events: RoomEvent[] = []
  let downAt = -1, wonAt = -1, early = false
  for (let i = 1; i <= seconds * STEPS && wonAt < 0; i++) {
    const centerCol = Math.floor((w.player.x + w.player.w / 2) / TILE)
    const onStand = centerCol === stand.col && w.onGround
    w.input.left = downAt < 0 && !onStand
    w.input.right = downAt >= 0
    w.input.down = downAt < 0 && onStand
    w.input.jump = false
    w.events = []
    stepRoom(w, SIM_DT)
    if (downAt < 0 && w.tower!.hurtCells.some(cell => cell.col === targetCell(w).col && cell.row === targetCell(w).row)) castWand(w)
    events.push(...w.events)
    if (downAt < 0 && w.events.some(event => event.type === 'boss-down')) downAt = i
    else if (downAt < 0 && (w.doorOpen || !key.hidden || key.taken)) early = true
    if (w.state === 'won') wonAt = i
  }
  return { world: w, events, downAt, wonAt, early }
}

describe('the Kiln Halls', () => {
  it('the world reads: storey 2, crumbling stone, the Potter\'s set and its scarf', () => {
    expect(worldTexts).toHaveLength(1)
    const reading = readMember(worldTexts[0]!)
    expect(reading.ok).toBe(true)
    const world = (reading as { value: TowerWorldMember }).value
    expect(world).toMatchObject({ id: 'kiln', name: 'Kiln Halls', storey: 2, look: 'kiln', danger: 'crumble', tune: 'fire-in-the-halls' })
    expect(world.set.id).toBe('potters-set')
    expect(world.set.pieces.map(piece => piece.name)).toEqual(['Glazed cup', 'Kiln cone', "Potter's rib"])
    expect(world.set.unlock).toEqual({ kind: 'look', id: 'kiln-red-scarf' })
  })

  it('every room reads strictly and is proven by its route', () => {
    expect(rooms.length + worldTexts.length).toBe(KILN_ROWS.length)
    for (const room of rooms) expect(checkRoute(room), room.id).toMatchObject({ ok: true })
    const ids = rooms.map(room => room.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('holds an opener, a showcase, a boss room, three tier A and four tier B pool rooms, ranked in order', () => {
    const roles = rooms.map(room => (room.role === 'pool' ? `pool-${room.tier}` : room.role)).sort()
    expect(roles).toEqual(['boss', 'opener', 'pool-a', 'pool-a', 'pool-a', 'pool-b', 'pool-b', 'pool-b', 'pool-b', 'showcase'])
    const ranks = (tier: 'a' | 'b'): number[] => rooms.filter(room => room.tier === tier).map(room => room.rank!)
    expect(ranks('a')).toEqual([1, 2, 3])
    expect(ranks('b')).toEqual([8, 9, 10, 11])
  })

  it('keeps to its world: crumbling stone in every room, the kiln look, its own foes and no rifts', () => {
    for (const room of rooms) {
      const tower = room.level.tower!
      expect(room.world, room.id).toBe('kiln')
      expect(tower.look, room.id).toBe('kiln')
      expect(tower.danger, room.id).toBe('crumble')
      expect(tower.marks.crumble.length, room.id).toBeGreaterThan(0)
      expect(room.level.mirrors, room.id).toEqual([])
      for (const enemy of room.level.enemies) expect(KILN_CAST.has(enemy.kind ?? 'goblin'), `${room.id} ${enemy.kind}`).toBe(true)
    }
  })

  it('the showcase and every tier B route cross crumbling stone that falls away, not lifted by the wand', () => {
    const crossing = rooms.filter(room => room.role === 'showcase' || room.tier === 'b')
    expect(crossing).toHaveLength(5)
    for (const room of crossing) expect(walkRoute(room).falls, room.id).toBeGreaterThan(0)
  })

  it('the showcase is gated by its danger: with the cracked stone made sound, its route never reaches the key', () => {
    const showcase = rooms.find(room => room.role === 'showcase')!
    const tower = showcase.level.tower!
    const sound: TowerRoom = { ...showcase, level: { ...showcase.level, tower: { ...tower, marks: { ...tower.marks, crumble: [] } } } }
    expect(checkRoute(showcase)).toMatchObject({ ok: true })
    const replay = replayRoute(towerRouteWorld(sound), sound.route)
    expect(replay.won).toBe(false)
    expect(replay.keyTick).toBe(-1)
  })

  it('every tier B room is gated by its danger: with its cracked stone made sound, its route never wins', () => {
    const tierB = rooms.filter(room => room.tier === 'b')
    expect(tierB).toHaveLength(4)
    for (const room of tierB) {
      const tower = room.level.tower!
      const sound: TowerRoom = { ...room, level: { ...room.level, tower: { ...tower, marks: { ...tower.marks, crumble: [] } } } }
      expect(replayRoute(towerRouteWorld(sound), sound.route).won, room.id).toBe(false)
    }
  })

  it('the bands climb: tier A takes 3-8 casts, tier B more casts and more steps than any tier A room, the showcase 5-12', () => {
    const tierA = rooms.filter(room => room.tier === 'a').map(walkRoute)
    const tierB = rooms.filter(room => room.tier === 'b').map(walkRoute)
    for (const a of tierA) expect(a.casts).toBeGreaterThanOrEqual(3)
    for (const a of tierA) expect(a.casts).toBeLessThanOrEqual(8)
    expect(Math.min(...tierB.map(b => b.casts))).toBeGreaterThan(Math.max(...tierA.map(a => a.casts)))
    expect(Math.min(...tierB.map(b => b.ticks))).toBeGreaterThan(Math.max(...tierA.map(a => a.ticks)))
    const showcase = walkRoute(rooms.find(room => room.role === 'showcase')!)
    expect(showcase.casts).toBeGreaterThanOrEqual(5)
    expect(showcase.casts).toBeLessThanOrEqual(12)
  })

  it('ranks follow the measured steps of each tier', () => {
    for (const tier of ['a', 'b'] as const) {
      const ranked = rooms.filter(room => room.tier === tier).sort((x, y) => x.rank! - y.rank!)
      const ticks = ranked.map(room => walkRoute(room).ticks)
      expect(ticks, tier).toEqual([...ticks].sort((x, y) => x - y))
    }
  })

  it('every pool room has a keepsake slot, a vault door and a find of its own', () => {
    for (const room of rooms.filter(r => r.role === 'pool')) {
      const marks = room.level.tower!.marks
      expect(marks.keepsake, room.id).not.toBeNull()
      expect(marks.vaultDoor, room.id).not.toBeNull()
      const finds = room.level.items.filter(item => item.hidden && !(item.col === marks.keepsake!.col && item.row === marks.keepsake!.row))
      expect(finds.length, room.id).toBeGreaterThan(0)
    }
  })
})

describe('Mother Kiln in her hearth, by the pinned script', () => {
  it('goes down to four stones in her door, with the door shut and the key hidden until then, and the room is won', () => {
    const f = fight()
    expect(f.events.filter(event => event.type === 'life-lost')).toEqual([])
    expect(f.early).toBe(false)
    const hits = f.events.flatMap(event => (event.type === 'boss-hit' ? [event.verb] : []))
    expect(hits).toEqual(['crush', 'crush', 'crush', 'crush'])
    expect(f.world.tower!.boss!.down).toBe(true)
    expect(f.downAt).toBe(DOWN_AT)
    expect(f.world.state).toBe('won')
    expect(f.wonAt).toBe(WON_AT)
  })

  it('the same script plays the same fight to the step', () => {
    const first = fight(), second = fight()
    expect([second.downAt, second.wonAt]).toEqual([first.downAt, first.wonAt])
  })

  it('standing still on the step without a stone, Mother Kiln is never hurt, Wren loses no life and the door stays shut', () => {
    const room = hearth()
    const w = createRoomWorld(room.level, FIGHT_RULES)
    w.keepEvents = true
    const stand = room.level.tower!.marks.stands[0]!
    for (let i = 0; i < 30 * STEPS; i++) {
      const onStand = Math.floor((w.player.x + w.player.w / 2) / TILE) === stand.col && w.onGround
      w.input.left = !onStand
      w.input.down = onStand
      w.events = []
      stepRoom(w, SIM_DT)
      expect(w.events.filter(event => event.type === 'boss-hit')).toEqual([])
      expect(w.events.filter(event => event.type === 'life-lost')).toEqual([])
      expect(w.doorOpen).toBe(false)
    }
    expect(w.tower!.boss!.hp).toBe(w.tower!.boss!.maxHp)
  })
})
