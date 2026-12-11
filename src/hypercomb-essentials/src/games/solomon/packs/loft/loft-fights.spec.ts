// games/solomon/packs/loft/loft-fights.spec.ts
//
// The Clock Loft pack as it ships. Its world member reads strictly and
// carries the Clockmaker's set; its ten rooms fill the storey (an opener, a
// showcase of the dark, three tier A and four tier B pool rooms and the
// boss's cage), all dark, all inside the loft's own foe cast, each pool room
// with its finds, its keepsake slot and its vault door, and every route
// proven. The Mainspring's cage is played through live from where Wren
// starts, pinned to the step, with each of its three ways to be hurt: she
// climbs to the bridge (an ember jar on the way), drops to the clockmaker's
// step while it unwinds and throws the ember at its dial, steps down into the
// dip before it and lifts the stone it sits on (a drop), then jumps the pit to
// the winding stool and, each time it unwinds, casts a stone into its turning
// key as she jumps (two crushes), keeping to the high beam between. With it
// down she takes the key and leaves by the door on the candle she started
// with. It can reach her where she starts and on every stand, and it never
// falls through its floor on its own.

import { describe, expect, it } from 'vitest'
import { SIM_DT, TILE } from '../../engine/constants.js'
import type { RoomEvent } from '../../engine/events.js'
import { throwEmber } from '../../engine/fire.js'
import { stepRoom } from '../../engine/step.js'
import { solidAt } from '../../engine/terrain.js'
import type { RoomWorld } from '../../engine/types.js'
import { targetCell } from '../../engine/wand.js'
import { createRoomWorld } from '../../engine/world.js'
import { readMember, type TowerWorldMember } from '../../parts/content-members.js'
import { TOWER_ROOM_MEANING } from '../../parts/content-words.js'
import { ROUTE_BIT, TOWER_PROOF_RULES, checkRoute, stepRoute } from '../../rooms/route-check.js'
import { BRICK, EMPTY, type Cell, type EnemyKind } from '../../rooms/room-format.js'
import { readTowerRoom, type RouteSegment, type TowerRoom } from '../../rooms/tower-format.js'
import { LOFT_ROWS } from './loft.rows.js'

const STEPS_PER_SECOND = Math.round(1 / SIM_DT)
/** The loft's foes (ID 3.4): dusk owlets, watch glyphs, echoes, bramble imps and fizzes. */
const LOFT_CAST: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['neul', 'panel', 'demonhead', 'goblin', 'sparkball'])
/** The Mainspring's cage is lit by four sconces (ID 3.4). */
const CAGE_SCONCES = 4
/** The fight's longest run before it is called lost. */
const FIGHT_SECONDS = 180
/** The hits the pinned fight lands (ID 3.4: 1 ember + 1 drop + 2 crushes = 8),
 *  the step each lands on and the hits it has left after. */
const HITS = [
  { at: 780, verb: 'ember', left: 7 },
  { at: 895, verb: 'drop', left: 4 },
  { at: 1740, verb: 'crush', left: 2 },
  { at: 1801, verb: 'crush', left: 0 },
]
const DOWN_AT = 1801
/** The step it first reaches Wren when she waits where she starts, and the
 *  step after her walk to the winding stool when she waits there. */
const START_CAUGHT_AT = 208
const STOOL_CAUGHT_AT = 181
/** The steps it reaches her on the clockmaker's step and in the dip, set there. */
const DIAL_CAUGHT_AT = 204
const DIP_CAUGHT_AT = 186
/** How long Wren is held at each cell for the floor check, and the unwinds it
 *  must reach in that time (it always gets home). */
const HOLD_SECONDS = 60
const HOLD_UNWINDS = 4
/** The cells Wren can stand in, in the cage. */
const STANDING_CELLS = 28
/** From the start up the right-hand beams to the bridge's left end, taking the jar on it. */
const TO_BRIDGE: readonly RouteSegment[] = [[4, 0], [27, 10], [4, 8], [6, 2], [8, 0], [27, 10], [4, 8], [10, 0], [21, 9], [23, 0], [65, 1], [10, 0]]
/** From the bridge's end down to the clockmaker's step, turned to face the dial. */
const TO_DIAL_STEP: readonly RouteSegment[] = [[24, 9], [30, 0], [1, 2], [2, 0]]
/** Crouched in the dip, facing it: lift the stone under it. */
const LIFT_ITS_FLOOR: readonly RouteSegment[] = [[3, 4], [1, 20], [30, 4]]
/** From the dip over the pit to the winding stool. */
const OVER_THE_PIT: readonly RouteSegment[] = [[30, 10], [16, 2]]
/** From the start to the winding stool. */
const TO_STOOL: readonly RouteSegment[] = [[4, 0], [13, 1], [4, 0]]
/** How near, in tiles, a walk comes to where it is going. */
const WALK_NEAR = 0.03
/** Where Wren's left edge stands, in tiles: in the dip, on the stool, on the high beam. */
const IN_THE_DIP = 8.02
const ON_THE_STOOL = 11.15
const ON_THE_BEAM = 13.15
/** The high beam's foot row. */
const BEAM_FOOT_ROW = 5
/** From the winding stool, once the Mainspring is down: to the key on the high beam, then the door. */
const WAY_OUT: readonly RouteSegment[] = [
  [36, 0], [31, 9], [20, 1], [19, 0], [31, 9], [20, 1], [8, 0], [5, 1], [7, 0], [1, 16], [4, 0], [28, 1], [7, 0], [9, 9],
  [22, 8], [33, 0], [42, 1],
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
/** The clockmaker's step before its dial, the winding stool behind its key,
 *  and the dip before it where its floor can be lifted. */
const [dialStep, stool, dip] = cage.level.tower!.marks.stands as [Cell, Cell, Cell]

interface Fight {
  readonly world: RoomWorld
  /** The step boss-down came on, or -1. */
  readonly downAt: number
  /** Each hit that landed: its step, its verb and the hits it left. */
  readonly hits: { readonly at: number; readonly verb: string; readonly left: number }[]
  readonly livesLost: number
  /** True when the door was ever open, or the key out, before the Mainspring was down. */
  readonly early: boolean
}

/** The pinned fight, from where Wren starts. Its waits read the Mainspring
 *  as a player reads it (it unwinds, it lies fallen, its mercy is over); its
 *  moves are held inputs. */
function fightTheMainspring(): Fight {
  const world = createRoomWorld(cage.level, TOWER_PROOF_RULES)
  world.keepEvents = true
  const key = world.items.find(item => item.kind === 'key')!
  const lives = world.lives
  const hits: { at: number; verb: string; left: number }[] = []
  const limit = FIGHT_SECONDS * STEPS_PER_SECOND
  let step = 0
  let downAt = -1
  let early = false
  const boss = () => world.tower!.boss!
  const left = () => world.player.x / TILE
  const footRow = () => Math.floor((world.player.y + world.player.h - 1) / TILE)
  const going = () => step < limit && downAt < 0 && world.state === 'playing'
  const one = (bits: number): void => {
    step++
    world.events = []
    stepRoute(world, bits)
    for (const event of world.events as RoomEvent[]) {
      if (event.type === 'boss-hit') hits.push({ at: step, verb: event.verb, left: event.left })
      if (event.type === 'boss-down') downAt = step
    }
    if (downAt < 0 && (world.doorOpen || !key.hidden || key.taken)) early = true
  }
  const play = (route: readonly RouteSegment[]): void => {
    for (const [count, bits] of route) for (let i = 0; i < count && going(); i++) one(i === 0 ? bits : bits & ~ROUTE_BIT.cast)
  }
  const until = (ready: () => boolean): void => { while (going() && !ready()) one(0) }
  const walkTo = (x: number): void => {
    while (going() && Math.abs(left() - x) > WALK_NEAR) one(left() > x ? ROUTE_BIT.left : ROUTE_BIT.right)
    until(() => world.onGround)
  }
  /** Up from the stool to the high beam, out of its reach. */
  const climb = (): void => {
    while (going() && !(world.onGround && footRow() === BEAM_FOOT_ROW)) one(ROUTE_BIT.right | ROUTE_BIT.jump)
    walkTo(ON_THE_BEAM)
  }
  /** On the stool while it unwinds: jump, and cast as she rises with the turning key in front of her. */
  const strike = (): void => {
    while (going() && (boss().mode === 'unwind' || !world.onGround)) {
      const aim = targetCell(world)
      const open = world.tower!.hurtCells
      if (world.onGround) one(open.length > 0 ? ROUTE_BIT.jump : 0)
      else if (world.player.vy < 0 && open.some(cell => cell.col === aim.col && cell.row === aim.row)) one(ROUTE_BIT.jump | ROUTE_BIT.cast)
      else one(ROUTE_BIT.jump)
    }
  }

  // Up to the bridge, the jar on the way; an ember at the dial while it unwinds.
  play(TO_BRIDGE)
  until(() => boss().mode === 'unwind')
  play(TO_DIAL_STEP)
  throwEmber(world)
  // Its mercy over, down into the dip and lift the stone it sits on.
  until(() => hits.length > 0 && boss().mercy === 0)
  walkTo(IN_THE_DIP)
  play(LIFT_ITS_FLOOR)
  // Over the pit to the stool, up to the beam, and a stone in its key each time it unwinds.
  play(OVER_THE_PIT)
  until(() => world.onGround)
  walkTo(ON_THE_STOOL)
  climb()
  while (going()) {
    until(() => boss().mode === 'unwind')
    walkTo(ON_THE_STOOL)
    strike()
    if (going()) climb()
  }
  return { world, downAt, hits, livesLost: lives - world.lives, early }
}

/** Steps a world with no input until it loses a life; the step and its cause, or null. */
function waitForHarm(world: RoomWorld): { at: number; cause: string } | null {
  for (let step = 1; step <= FIGHT_SECONDS * STEPS_PER_SECOND; step++) {
    world.events = []
    stepRoom(world, SIM_DT)
    for (const event of world.events as RoomEvent[]) if (event.type === 'life-lost') return { at: step, cause: event.cause }
  }
  return null
}

/** Put Wren at a cell, standing still. */
function standAt(world: RoomWorld, cell: Cell): void {
  const p = world.player
  p.x = cell.col * TILE + (TILE - p.w) / 2
  p.y = (cell.row + 1) * TILE - p.h
  p.vx = 0
  p.vy = 0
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
  it('an ember at its dial, a drop through its floor and two stones in its key put it down, the door shut until then', () => {
    const fight = fightTheMainspring()
    expect(fight.livesLost).toBe(0)
    expect(fight.early).toBe(false)
    expect(fight.hits).toEqual(HITS)
    expect(fight.downAt).toBe(DOWN_AT)
    expect(fight.world.tower!.boss!.down).toBe(true)
    expect(fight.world.items.find(item => item.kind === 'key')!.hidden).toBe(false)
  })

  it('the drop is the stone under it lifted while it sits at home: a hit of 3', () => {
    const fight = fightTheMainspring()
    const drop = fight.hits.findIndex(hit => hit.verb === 'drop')
    expect(fight.hits[drop - 1]!.left - fight.hits[drop]!.left).toBe(3)
    // It sits on one loose stone, beside the dip; the pit under it is two tiles deep.
    const tile = (col: number, row: number): number => cage.level.tiles[row * cage.level.cols + col]!
    expect(tile(dip.col + 1, dip.row + 1)).toBe(BRICK)
    for (const [col, row] of [[dip.col + 1, dip.row + 2], [dip.col + 2, dip.row + 1], [dip.col + 2, dip.row + 2]]) expect(tile(col!, row!)).toBe(EMPTY)
  })

  it('then she takes the key on the high beam and leaves by the door, on her first candle', () => {
    const fight = fightTheMainspring()
    play(fight.world, WAY_OUT)
    expect(fight.world.state).toBe('won')
    expect(fight.world.lives).toBe(createRoomWorld(cage.level, TOWER_PROOF_RULES).lives)
    expect(fight.world.life).toBeGreaterThan(0)
  })

  it('the cage stands Wren at each weak spot: the step before its dial, the stool behind its key, the dip before its floor', () => {
    expect(dialStep).toEqual({ col: 7, row: 7 })
    expect(stool).toEqual({ col: 11, row: 7 })
    expect(dip).toEqual({ col: 8, row: 8 })
    // The embers for the dial lie in the room.
    expect(cage.level.items.filter(item => item.kind === 'jar' && !item.hidden).length).toBeGreaterThan(0)
  })

  it('it reaches Wren where she starts and on the winding stool: waiting there costs a candle to it', () => {
    const start = createRoomWorld(cage.level, TOWER_PROOF_RULES)
    start.keepEvents = true
    expect(waitForHarm(start)).toEqual({ at: START_CAUGHT_AT, cause: 'foe' })
    const onStool = createRoomWorld(cage.level, TOWER_PROOF_RULES)
    onStool.keepEvents = true
    play(onStool, TO_STOOL)
    expect(Math.floor((onStool.player.x + onStool.player.w / 2) / TILE)).toBe(stool.col)
    expect(waitForHarm(onStool)).toEqual({ at: STOOL_CAUGHT_AT, cause: 'foe' })
  })

  it('the clockmaker\'s step and the dip are in its reach too', () => {
    for (const [cell, at] of [[dialStep, DIAL_CAUGHT_AT], [dip, DIP_CAUGHT_AT]] as const) {
      const world = createRoomWorld(cage.level, TOWER_PROOF_RULES)
      world.keepEvents = true
      standAt(world, cell)
      expect(waitForHarm(world), `${cell.col},${cell.row}`).toEqual({ at, cause: 'foe' })
    }
  })

  it('it never falls through its floor on its own, and always gets home to unwind', () => {
    const probe = createRoomWorld(cage.level, TOWER_PROOF_RULES)
    let cells = 0
    for (let row = 1; row < cage.level.rows - 1; row++) {
      for (let col = 1; col < cage.level.cols - 1; col++) {
        if (solidAt(probe, col, row) || !solidAt(probe, col, row + 1)) continue
        cells++
        // Wren held still on this cell, a ward for every touch so the fight runs on.
        const world = createRoomWorld(cage.level, { ...TOWER_PROOF_RULES, candleBurn: 0 })
        world.keepEvents = true
        world.tower!.wards = Number.MAX_SAFE_INTEGER
        let hits = 0
        let unwinds = 0
        let unwinding = false
        for (let step = 1; step <= HOLD_SECONDS * STEPS_PER_SECOND; step++) {
          standAt(world, { col, row })
          world.events = []
          stepRoom(world, SIM_DT)
          for (const event of world.events as RoomEvent[]) if (event.type === 'boss-hit') hits++
          const now = world.tower!.boss?.mode === 'unwind'
          if (now && !unwinding) unwinds++
          unwinding = now
        }
        expect(hits, `${col},${row}`).toBe(0)
        expect(unwinds, `${col},${row}`).toBeGreaterThanOrEqual(HOLD_UNWINDS)
      }
    }
    expect(cells).toBe(STANDING_CELLS)
  })

  it('the same script plays the same fight to the step', () => {
    expect(fightTheMainspring().hits).toEqual(fightTheMainspring().hits)
  })
})
