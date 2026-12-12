// games/solomon/packs/cellar/cellar-fights.spec.ts
//
// The Root Cellars pack as shipped: its world member reads with the
// Gardener's set, its ten rooms fill every slot a world needs, each stays
// inside the cellars' danger and foe cast with as many foes as its band asks,
// each tier is ranked by its measured route, and every pool room carries its
// keepsake slot, its vault door and a find of its own. The roots are on the
// way: the opener and every tier B route lift a root stone, and the
// showcase's route lifts two and needs the first to grow back. Old Taproot
// is fought in its own hollow by a pinned script: Wren walks to her stump,
// lays a stone into the heart-knot each time the crown lifts, and once the
// boss is down a pinned tape takes her to the key and out through the door;
// its root runs grow toward her on the way. The pit under the hollow's floor
// is wider than the boss, and a second pinned tape drops it there: Wren lifts
// the cover's stones with her own casts while it walks onto them.

import { describe, expect, it } from 'vitest'
import { BOSS_DROP_HIT } from '../../engine/boss-constants.js'
import { SIM_DT, TILE } from '../../engine/constants.js'
import type { RoomEvent } from '../../engine/events.js'
import { TOWER_EMBER_CAP, WISPS_PER_LIFE_TOWER } from '../../engine/rules-constants.js'
import { stepRoom } from '../../engine/step.js'
import type { RoomRules, RoomWorld } from '../../engine/types.js'
import { castWand, targetCell } from '../../engine/wand.js'
import { createRoomWorld } from '../../engine/world.js'
import { BUILT_IN_ROWS } from '../../parts/built-ins.js'
import { readMember, type FoeMember, type TowerWorldMember } from '../../parts/content-members.js'
import { EMPTY, type Cell } from '../../rooms/room-format.js'
import { ROUTE_BIT, replayRoute, stepRoute, towerRouteWorld } from '../../rooms/route-check.js'
import { readTowerRoom, type TowerAdmitted, type TowerRoom } from '../../rooms/tower-format.js'
import { CELLAR_ROWS } from './cellar.rows.js'

/** The rules every Tower room plays by (the runtime's own). */
const PLAY_RULES: Partial<RoomRules> = { foeRules: 'tower', headBump: 'lift', wispsPerLife: WISPS_PER_LIFE_TOWER, emberCap: TOWER_EMBER_CAP }
/** The foes and rifts of the Root Cellars (bramble imp, murk, fizz, flint hare; the hare warren). */
const CELLAR_FOES: ReadonlySet<string> = new Set(['goblin', 'ghost', 'sparkball', 'saramandor'])
const CELLAR_RIFTS: ReadonlySet<string> = new Set(['saramandor'])
/** TW §5.2: how many foes each band carries, `[least, most]`, the boss not counted. */
const FOE_BANDS: Readonly<Record<string, readonly [number, number]>> = {
  opener: [1, 2], 'pool-a': [1, 3], showcase: [1, 3], 'pool-b': [2, 5], boss: [0, 2],
}
const STEPS = Math.round(1 / SIM_DT)
/** The step the pinned fight puts Old Taproot down on. */
const DOWN_AT = 686
/** The pinned tape from where the fight leaves Wren to the door: `[steps, bits]`. */
const OUT_TAPE: readonly (readonly [number, number])[] = [
  [4, 0], [31, 9], [10, 1], [34, 0], [31, 9], [20, 1], [13, 0], [29, 1], [7, 0], [14, 1], [7, 0], [1, 16], [4, 0], [4, 1], [6, 0], [1, 10], [20, 8],
]
/** The step the whole playthrough walks out through the door on. */
const WON_AT = 922
/** The pinned drop, `[steps, bits]` from the room's start: Wren waits on her
 *  ledge until the boss parks under it, jumps over it to the floor, lays a
 *  stone over the pit's left edge (6,6), lifts the cover's right stone (8,8),
 *  steps back under her stone and, ducking, lifts the middle one (7,8) as the
 *  boss walks onto it. */
const DROP_TAPE: readonly (readonly [number, number])[] = [
  [21, 1], [221, 0], [17, 1], [72, 9], [12, 1], [1, 8], [1, 16], [30, 0], [1, 2], [1, 4], [1, 20], [26, 1], [1, 2], [55, 4], [1, 20], [28, 4],
]

const foes = new Map<string, FoeMember>()
for (const text of BUILT_IN_ROWS) {
  const reading = readMember(text)
  if (reading.ok && reading.meaning === 'solomon:foe') foes.set((reading.value as FoeMember).id, reading.value as FoeMember)
}
const ADMITTED: TowerAdmitted = { foe: id => foes.get(id) ?? null, item: () => null }

const worlds: TowerWorldMember[] = []
const rooms: TowerRoom[] = []
for (const text of CELLAR_ROWS) {
  if (text.startsWith('solomon:tower-room 1\n')) {
    const reading = readTowerRoom(text, ADMITTED)
    if (reading.ok) rooms.push(reading.room)
  } else {
    const reading = readMember(text)
    if (reading.ok && reading.meaning === 'solomon:tower-world') worlds.push(reading.value as TowerWorldMember)
  }
}
const roomOf = (role: TowerRoom['role']): TowerRoom => rooms.find(room => room.role === role)!
const sameCell = (a: Cell, b: Cell): boolean => a.col === b.col && a.row === b.row

describe('the Root Cellars pack', () => {
  it('every text reads strictly, and every id is its own', () => {
    expect(worlds.length + rooms.length).toBe(CELLAR_ROWS.length)
    const ids = [...worlds.map(world => world.id), ...rooms.map(room => room.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('the world member is the first storey, with the Gardener\'s set and its unlock', () => {
    expect(worlds).toHaveLength(1)
    const world = worlds[0]!
    expect(world).toMatchObject({ id: 'cellar', name: 'Root Cellars', storey: 1, look: 'cellar', danger: 'roots', tune: 'under-the-roots' })
    expect(world.set.id).toBe('gardeners-set')
    expect(world.set.pieces.map(piece => piece.name)).toEqual(['Copper trowel', 'Seed tin', 'Twine ball'])
    expect(world.set.unlock).toEqual({ kind: 'offer', id: 'offer-key-finder' })
  })

  it('fills every slot of a world: an opener, a showcase, a boss, three tier A and four tier B pool rooms', () => {
    expect(rooms).toHaveLength(10)
    const count = (role: TowerRoom['role'], tier: 'a' | 'b' | null = null): number =>
      rooms.filter(room => room.role === role && room.tier === tier).length
    expect([count('opener'), count('showcase'), count('boss'), count('pool', 'a'), count('pool', 'b')]).toEqual([1, 1, 1, 3, 4])
    const ranks = rooms.filter(room => room.role === 'pool').map(room => room.rank)
    expect(new Set(ranks).size).toBe(ranks.length)
  })

  it('every room is a cellar: its world, its look, its roots, and only its own foes', () => {
    for (const room of rooms) {
      const tower = room.level.tower!
      expect([room.world, tower.look, tower.danger], room.id).toEqual(['cellar', 'cellar', 'roots'])
      expect(tower.marks.rootBuds.length, room.id).toBeGreaterThan(0)
      for (const enemy of room.level.enemies) expect(CELLAR_FOES.has(enemy.kind ?? 'goblin'), `${room.id} ${enemy.kind}`).toBe(true)
      for (const mirror of room.level.mirrors) expect(CELLAR_RIFTS.has(mirror.kind ?? 'demonhead'), room.id).toBe(true)
    }
    expect(roomOf('boss').level.tower!.boss).toEqual({ word: 'taproot', hp: 8 })
  })

  it('every room carries the foes its band asks for (TW §5.2)', () => {
    for (const room of rooms) {
      const band = FOE_BANDS[room.role === 'pool' ? `pool-${room.tier}` : room.role]!
      const count = room.level.enemies.length
      expect(count >= band[0] && count <= band[1], `${room.id} carries ${count} foes, its band is ${band[0]}-${band[1]}`).toBe(true)
    }
  })

  it('ranks each tier by its measured route, the quickest room first (TW §5.2)', () => {
    for (const tier of ['a', 'b'] as const) {
      const pool = rooms.filter(room => room.role === 'pool' && room.tier === tier).sort((a, b) => a.rank! - b.rank!)
      const steps = pool.map(room => room.route.reduce((sum, [count]) => sum + count, 0))
      expect(steps, `tier ${tier}`).toEqual([...steps].sort((a, b) => a - b))
    }
  })

  it('every pool room has its keepsake slot, its vault door and a find of its own', () => {
    for (const room of rooms.filter(r => r.role === 'pool')) {
      const marks = room.level.tower!.marks
      expect(marks.keepsake, room.id).not.toBeNull()
      expect(marks.vaultDoor, room.id).not.toBeNull()
      const keepsake = marks.keepsake!
      const finds = room.level.items.filter(item => (item.hidden || item.secret) && !sameCell(item, keepsake))
      expect(finds.length, room.id).toBeGreaterThan(0)
    }
  })
})

/** The root stones a room's route lifts before the room is won, as `col,row`. */
function liftedBuds(room: TowerRoom): Set<string> {
  const w = towerRouteWorld(room)
  const lifted = new Set<string>()
  for (const [count, bits] of room.route) {
    for (let i = 0; i < count && w.state === 'playing'; i++) {
      stepRoute(w, i === 0 ? bits : bits & ~ROUTE_BIT.cast)
      for (const bud of room.level.tower!.marks.rootBuds) {
        if (w.grid[bud.row * room.level.cols + bud.col] === EMPTY) lifted.add(`${bud.col},${bud.row}`)
      }
    }
  }
  expect(w.state, room.id).toBe('won')
  return lifted
}

describe('the roots on the way', () => {
  it('the opener and every tier B route lift a root stone', () => {
    for (const room of rooms.filter(r => r.role === 'opener' || (r.role === 'pool' && r.tier === 'b'))) {
      expect(liftedBuds(room).size, room.id).toBeGreaterThan(0)
    }
  })

  it('the showcase route lifts two root stones', () => {
    expect(liftedBuds(roomOf('showcase')).size).toBeGreaterThanOrEqual(2)
  })

  it('the showcase route needs a root stone to grow back: without the regrowth it fails', () => {
    const room = roomOf('showcase')
    expect(replayRoute(towerRouteWorld(room), room.route).won).toBe(true)
    const tower = room.level.tower!
    const level = { ...room.level, tower: { ...tower, marks: { ...tower.marks, rootBuds: [] } } }
    expect(replayRoute(towerRouteWorld({ ...room, level }), room.route).won).toBe(false)
  })
})

interface Playthrough {
  readonly world: RoomWorld
  readonly downAt: number
  readonly wonAt: number
  readonly hits: string[]
  readonly lifeLost: boolean
  /** True when the door was ever open, or the key out, before the boss was down. */
  readonly early: boolean
  /** True when a root run grew a stone during the fight. */
  readonly roots: boolean
}

/** The pinned fight in Taproot's Hollow, then the pinned tape out. */
function playthrough(): Playthrough {
  const room = roomOf('boss')
  const w = createRoomWorld(room.level, PLAY_RULES)
  w.keepEvents = true
  const stump = room.level.tower!.marks.stands.find(cell => cell.col > room.level.cols / 2)!
  const key = w.items.find(item => item.kind === 'key')!
  const events: RoomEvent[] = []
  let downAt = -1, early = false, step = 0
  const centre = (): number => Math.floor((w.player.x + w.player.w / 2) / TILE)
  // The fight: walk left onto the stump, then lay a stone the moment the knot in front of her opens.
  while (downAt < 0 && step < 100 * STEPS) {
    w.input.left = centre() > stump.col
    w.events = []
    stepRoom(w, SIM_DT)
    step++
    const target = targetCell(w)
    if (w.tower!.hurtCells.some(cell => sameCell(cell, target))) castWand(w)
    events.push(...w.events)
    if (w.events.some(event => event.type === 'boss-down')) downAt = step
    else if (w.doorOpen || !key.hidden) early = true
  }
  w.input.left = false
  // Out: to the key, then through the door.
  let wonAt = -1
  for (const [ticks, bits] of OUT_TAPE) {
    for (let i = 0; i < ticks && wonAt < 0; i++) {
      w.events = []
      stepRoute(w, i === 0 ? bits : bits & ~ROUTE_BIT.cast)
      step++
      events.push(...w.events)
      if (w.state === 'won') wonAt = step
    }
  }
  const hits = events.flatMap(event => (event.type === 'boss-hit' ? [event.verb] : []))
  const roots = events.some(event => event.type === 'danger' && event.danger === 'roots' && event.phase === 'start')
  return { world: w, downAt, wonAt, hits, lifeLost: events.some(event => event.type === 'life-lost'), early, roots }
}

describe('Old Taproot, fought in its hollow', () => {
  it('goes down to four crushes into its heart-knot, with the door shut until then, and Wren walks out', () => {
    const run = playthrough()
    expect(run.lifeLost).toBe(false)
    expect(run.early).toBe(false)
    expect(run.hits).toEqual(['crush', 'crush', 'crush', 'crush'])
    expect(run.roots).toBe(true)
    expect(run.world.tower!.boss!.down).toBe(true)
    expect(run.downAt).toBe(DOWN_AT)
    expect(run.wonAt).toBe(WON_AT)
    expect(run.world.state).toBe('won')
    // Long enough to be a fight, short enough to leave most of the candle.
    expect(run.downAt).toBeGreaterThan(5 * STEPS)
    expect(run.world.life).toBeGreaterThan(roomOf('boss').candle / 2)
  })

  it('plays the same to the step every time', () => {
    const first = playthrough(), second = playthrough()
    expect([second.downAt, second.wonAt]).toEqual([first.downAt, first.wonAt])
  })

  it('drops into the pit when Wren lifts its cover with her own casts, by a pinned tape', () => {
    const room = roomOf('boss')
    const run = dropRun(DROP_TAPE)
    const { boss, floorRow } = run
    // The cover: the floor's stones with open pit cells under them, wider than the boss.
    const cover = run.start.filter(cell => cell.row === floorRow)
    expect(cover.length).toBeGreaterThan(boss.body.w / TILE)
    expect(run.hits).toEqual(['drop'])
    expect(run.lifeLost).toBe(false)
    expect(run.roots).toBe(true)
    // Only her casts touched the cover: both stones under the boss went to her wand.
    expect(run.lifted).toEqual(['8,8', '7,8'])
    expect(cover.map(cell => `${cell.col},${cell.row}`)).toEqual(expect.arrayContaining(run.lifted))
    expect(boss.hp).toBe(boss.maxHp - BOSS_DROP_HIT)
    expect(boss.mode).toBe('fallen')
    expect(boss.body.y + boss.body.h).toBeGreaterThan(floorRow * TILE)
    expect(room.level.tower!.boss!.word).toBe('taproot')
  })

  it('stays on its floor when the same tape runs without her casts', () => {
    const run = dropRun(DROP_TAPE.map(([steps, bits]) => [steps, bits & ~ROUTE_BIT.cast] as const))
    expect(run.hits).not.toContain('drop')
    expect(run.boss.mode).not.toBe('fallen')
  })
})

interface DropRun {
  readonly boss: NonNullable<NonNullable<RoomWorld['tower']>['boss']>
  readonly floorRow: number
  /** The floor's stones over open pit cells, as the room starts. */
  readonly start: Cell[]
  readonly hits: string[]
  /** The stones her wand lifted, in order, as `col,row`. */
  readonly lifted: string[]
  readonly lifeLost: boolean
  /** True when its root run grew a stone on the way. */
  readonly roots: boolean
}

/** Plays a tape from the start of Taproot's Hollow by input alone, until the boss is first hurt. */
function dropRun(tape: readonly (readonly [number, number])[]): DropRun {
  const room = roomOf('boss')
  const cols = room.level.cols
  const w = createRoomWorld(room.level, PLAY_RULES)
  w.keepEvents = true
  const hits: string[] = [], lifted: string[] = []
  const start: Cell[] = []
  let lifeLost = false, roots = false, floorRow = -1
  for (const [steps, bits] of tape) {
    for (let i = 0; i < steps && hits.length === 0; i++) {
      w.events = []
      stepRoute(w, i === 0 ? bits : bits & ~ROUTE_BIT.cast)
      if (floorRow < 0) {
        const body = w.tower!.boss!.body
        floorRow = Math.floor((body.y + body.h) / TILE)
        for (let col = 0; col < cols; col++) {
          if (w.grid[floorRow * cols + col] !== EMPTY && w.grid[(floorRow + 1) * cols + col] === EMPTY) start.push({ col, row: floorRow })
        }
      }
      for (const event of w.events) {
        if (event.type === 'boss-hit') hits.push(event.verb)
        if (event.type === 'life-lost') lifeLost = true
        if (event.type === 'danger' && event.danger === 'roots' && event.phase === 'start') roots = true
        if (event.type === 'cast' && !event.made) lifted.push(`${event.cell.col},${event.cell.row}`)
      }
    }
  }
  return { boss: w.tower!.boss!, floorRow, start, hits, lifted, lifeLost, roots }
}
