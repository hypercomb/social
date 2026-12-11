// games/solomon/packs/loft/loft-fights.spec.ts
//
// The Clock Loft pack as it ships. Its world member reads strictly and
// carries the Clockmaker's set; its ten rooms fill the storey (an opener, a
// showcase of the dark, three tier A and four tier B pool rooms and the
// boss's cage), all dark, all inside the loft's own foe cast, each pool room
// with its finds, its keepsake slot and its vault door, and every route
// proven. The Mainspring's cage is played through, pinned to the step: Wren
// walks to the winding stool, lays a stone in the turning key each time it
// opens, and with the Mainspring down she takes the key and leaves by the
// door, on the candle she started with. Its other weak spot has its own
// stand: from the clockmaker's step before its dial an ember thrown while it
// unwinds strikes the dial, and the step is in reach of its hops.

import { describe, expect, it } from 'vitest'
import { SIM_DT, TILE } from '../../engine/constants.js'
import type { RoomEvent } from '../../engine/events.js'
import { throwEmber } from '../../engine/fire.js'
import { stepRoom } from '../../engine/step.js'
import type { RoomWorld } from '../../engine/types.js'
import { castWand, targetCell } from '../../engine/wand.js'
import { createRoomWorld } from '../../engine/world.js'
import { readMember, type TowerWorldMember } from '../../parts/content-members.js'
import { TOWER_ROOM_MEANING } from '../../parts/content-words.js'
import { ROUTE_BIT, TOWER_PROOF_RULES, checkRoute, stepRoute } from '../../rooms/route-check.js'
import type { Cell, EnemyKind } from '../../rooms/room-format.js'
import { readTowerRoom, type RouteSegment, type TowerRoom } from '../../rooms/tower-format.js'
import { LOFT_ROWS } from './loft.rows.js'

const STEPS_PER_SECOND = Math.round(1 / SIM_DT)
/** The loft's foes (ID 3.4): dusk owlets, watch glyphs, echoes, bramble imps and fizzes. */
const LOFT_CAST: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['neul', 'panel', 'demonhead', 'goblin', 'sparkball'])
/** The Mainspring's cage is lit by four sconces (ID 3.4). */
const CAGE_SCONCES = 4
/** The step the pinned fight puts the Mainspring down on, and the hits it takes. */
const DOWN_AT = 1417
const HITS_AT = [721, 781, 841, 1417]
/** The step an ember thrown from the dial step, the moment the Mainspring
 *  first unwinds, strikes its dial. */
const DIAL_HIT_AT = 728
/** The step its first hop lands on Wren when she waits on the dial step. */
const DIAL_CAUGHT_AT = 204
/** The fight's longest run before it is called lost. */
const FIGHT_SECONDS = 180
/** From the winding stool, once the Mainspring is down: to the key on the high beam, then the door. */
const WAY_OUT: readonly RouteSegment[] = [
  [4, 0], [31, 9], [20, 1], [24, 0], [31, 9], [20, 1], [13, 0], [31, 9], [9, 1], [7, 0], [29, 1], [7, 0], [1, 2], [4, 0],
  [31, 8], [1, 16], [12, 0], [5, 9], [26, 8], [45, 0],
]

const NO_FOES_OR_ITEMS = { foe: () => null, item: () => null }
const rooms: TowerRoom[] = []
const worlds: TowerWorldMember[] = []
for (const text of LOFT_ROWS) {
  if (text.startsWith(`${TOWER_ROOM_MEANING} `)) {
    const reading = readTowerRoom(text, NO_FOES_OR_ITEMS)
    if (reading.ok) rooms.push(reading.room)
  } else {
    const reading = readMember(text)
    if (reading.ok && reading.meaning === 'solomon:tower-world') worlds.push(reading.value as TowerWorldMember)
  }
}
const cage = rooms.find(room => room.role === 'boss')!
/** The winding stool behind its back, then the clockmaker's step before its dial. */
const [stool, dialStep] = cage.level.tower!.marks.stands as [Cell, Cell]

interface Fight {
  readonly world: RoomWorld
  /** The step boss-down came on, or -1. */
  readonly downAt: number
  /** The steps each hit landed on, with its verb. */
  readonly hits: { readonly at: number; readonly verb: string }[]
  readonly livesLost: number
  /** True when the door was ever open, or the key out, before the Mainspring was down. */
  readonly early: boolean
}

/** Walk left to the winding stool, face the Mainspring's back, and lay a
 *  stone the moment the turning key in front of her opens. */
function fightTheMainspring(): Fight {
  const world = createRoomWorld(cage.level, TOWER_PROOF_RULES)
  world.keepEvents = true
  const stand = stool
  const key = world.items.find(item => item.kind === 'key')!
  const lives = world.lives
  const hits: { at: number; verb: string }[] = []
  let downAt = -1
  let early = false
  for (let step = 1; step <= FIGHT_SECONDS * STEPS_PER_SECOND && downAt < 0; step++) {
    const onStool = Math.floor((world.player.x + world.player.w / 2) / TILE) === stand.col
    world.input.left = !onStool
    if (onStool) world.facing = -1
    world.events = []
    stepRoom(world, SIM_DT)
    const target = targetCell(world)
    if (onStool && world.tower!.hurtCells.some(cell => cell.col === target.col && cell.row === target.row)) castWand(world)
    for (const event of world.events as RoomEvent[]) {
      if (event.type === 'boss-hit') hits.push({ at: step, verb: event.verb })
      if (event.type === 'boss-down') downAt = step
    }
    if (downAt < 0 && (world.doorOpen || !key.hidden || key.taken)) early = true
  }
  return { world, downAt, hits, livesLost: lives - world.lives, early }
}

/** Put Wren on the dial step, facing the Mainspring. */
function onDialStep(world: RoomWorld): void {
  const p = world.player
  p.x = dialStep.col * TILE + (TILE - p.w) / 2
  p.y = (dialStep.row + 1) * TILE - p.h
  p.vx = 0
  p.vy = 0
  world.facing = 1
}

/** Play held inputs on a world, a cast pressed on its segment's first step. */
function play(world: RoomWorld, route: readonly RouteSegment[]): void {
  for (const [count, bits] of route) {
    for (let i = 0; i < count && world.state === 'playing'; i++) stepRoute(world, i === 0 ? bits : bits & ~ROUTE_BIT.cast)
  }
}

describe('the Clock Loft pack', () => {
  it('every text reads strictly: one world and ten rooms', () => {
    expect(worlds.length + rooms.length).toBe(LOFT_ROWS.length)
    expect(worlds).toHaveLength(1)
    expect(rooms).toHaveLength(10)
    const ids = [...worlds.map(world => world.id), ...rooms.map(room => room.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('the world is the fourth storey, dark, and carries the Clockmaker\'s set', () => {
    const world = worlds[0]!
    expect(world).toMatchObject({ id: 'loft', name: 'Clock Loft', storey: 4, look: 'loft', danger: 'dark', tune: 'wound-tight' })
    expect(world.set.id).toBe('clockmakers-set')
    expect(world.set.name).toBe('Clockmaker\'s set')
    expect(world.set.pieces.map(piece => piece.name)).toEqual(['Brass cog', 'Winding crank', 'Jeweller\'s loupe'])
    expect(world.set.unlock).toEqual({ kind: 'offer', id: 'offer-chime' })
  })

  it('fills the storey: an opener, a showcase, a boss, three tier A and four tier B pool rooms, ranked', () => {
    const role = (name: TowerRoom['role']): TowerRoom[] => rooms.filter(room => room.role === name)
    expect(role('opener')).toHaveLength(1)
    expect(role('showcase')).toHaveLength(1)
    expect(role('boss')).toHaveLength(1)
    const pool = role('pool')
    expect(pool.filter(room => room.tier === 'a').map(room => room.rank).sort()).toEqual([1, 2, 3])
    expect(pool.filter(room => room.tier === 'b').map(room => room.rank).sort()).toEqual([1, 2, 3, 4])
  })

  it('every room is the loft\'s: its look, its dark, lit by sconces, and only its own foes', () => {
    for (const room of rooms) {
      const tower = room.level.tower!
      expect(room.world, room.id).toBe('loft')
      expect(tower.look, room.id).toBe('loft')
      expect(tower.danger, room.id).toBe('dark')
      expect(tower.marks.sconces.length, room.id).toBeGreaterThan(0)
      for (const foe of room.level.enemies) expect(LOFT_CAST.has(foe.kind ?? 'goblin'), `${room.id} ${foe.kind}`).toBe(true)
      for (const rift of room.level.mirrors) expect(rift.kind, room.id).toBe('demonhead')
    }
    expect(cage.level.tower!.boss).toEqual({ word: 'mainspring', hp: 8 })
    expect(cage.level.tower!.marks.sconces).toHaveLength(CAGE_SCONCES)
    // An echo keeps the loft's cast whole.
    expect(rooms.some(room => room.level.enemies.some(foe => foe.kind === 'demonhead'))).toBe(true)
  })

  it('every pool room hides finds, a keepsake slot and a vault door', () => {
    const pool = rooms.filter(room => room.role === 'pool')
    expect(pool).toHaveLength(7)
    for (const room of pool) {
      const marks = room.level.tower!.marks
      expect(marks.keepsake, room.id).not.toBeNull()
      expect(marks.vaultDoor, room.id).not.toBeNull()
      const keepsake = marks.keepsake!
      const finds = room.level.items.filter(item => item.hidden && !(item.col === keepsake.col && item.row === keepsake.row))
      expect(finds.length, room.id).toBeGreaterThan(0)
    }
  })

  it('every room\'s route proves it', () => {
    expect(rooms).toHaveLength(10)
    for (const room of rooms) expect(checkRoute(room), room.id).toMatchObject({ ok: true })
  })
})

describe('the Mainspring\'s cage, played through', () => {
  it('the stone in its turning key puts it down, the door shut and the key hidden until then', () => {
    const fight = fightTheMainspring()
    expect(fight.livesLost).toBe(0)
    expect(fight.early).toBe(false)
    expect(fight.hits.map(hit => hit.verb)).toEqual(['crush', 'crush', 'crush', 'crush'])
    expect(fight.hits.map(hit => hit.at)).toEqual(HITS_AT)
    expect(fight.downAt).toBe(DOWN_AT)
    expect(fight.world.tower!.boss!.down).toBe(true)
    expect(fight.world.items.find(item => item.kind === 'key')!.hidden).toBe(false)
  })

  it('then she takes the key on the high beam and leaves by the door, on her first candle', () => {
    const fight = fightTheMainspring()
    play(fight.world, WAY_OUT)
    expect(fight.world.state).toBe('won')
    expect(fight.world.lives).toBe(createRoomWorld(cage.level, TOWER_PROOF_RULES).lives)
    expect(fight.world.life).toBeGreaterThan(0)
  })

  it('the cage stands Wren beside both weak spots: the stool behind its key, the step before its dial', () => {
    expect(cage.level.tower!.marks.stands).toEqual([stool, dialStep])
    expect(stool).toEqual({ col: 11, row: 8 })
    expect(dialStep).toEqual({ col: 7, row: 9 })
    // The ember for the dial lies in the room.
    expect(cage.level.items.filter(item => item.kind === 'jar' && !item.hidden).length).toBeGreaterThan(0)
  })

  it('from the dial step, an ember thrown while it unwinds strikes the dial', () => {
    const world = createRoomWorld(cage.level, TOWER_PROOF_RULES)
    world.keepEvents = true
    const lives = world.lives
    let placed = false
    let hit: { at: number; verb: string } | null = null
    for (let step = 1; step <= FIGHT_SECONDS * STEPS_PER_SECOND && !hit; step++) {
      const boss = world.tower!.boss
      if (!placed && boss?.mode === 'unwind') {
        placed = true
        onDialStep(world)
        world.ammo.push(false)
        expect(world.tower!.hurtCells).toContainEqual({ col: dialStep.col + 2, row: dialStep.row })
      }
      if (placed && world.ammo.length > 0) throwEmber(world)
      world.events = []
      stepRoom(world, SIM_DT)
      for (const event of world.events as RoomEvent[]) if (event.type === 'boss-hit') hit = { at: step, verb: event.verb }
    }
    expect(hit).toEqual({ at: DIAL_HIT_AT, verb: 'ember' })
    expect(world.lives).toBe(lives)
  })

  it('the dial step is in its reach: waiting there through its hops costs a candle', () => {
    const world = createRoomWorld(cage.level, TOWER_PROOF_RULES)
    world.keepEvents = true
    onDialStep(world)
    const lives = world.lives
    let caughtAt = -1
    for (let step = 1; step <= FIGHT_SECONDS * STEPS_PER_SECOND && caughtAt < 0; step++) {
      world.events = []
      stepRoom(world, SIM_DT)
      for (const event of world.events as RoomEvent[]) if (event.type === 'life-lost') caughtAt = step
    }
    expect(caughtAt).toBe(DIAL_CAUGHT_AT)
    expect(world.lives).toBe(lives - 1)
  })

  it('the same script plays the same fight to the step', () => {
    expect(fightTheMainspring().downAt).toBe(fightTheMainspring().downAt)
  })
})
