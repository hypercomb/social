// games/solomon/rooms/route-check.ts
//
// Replays a Tower room's route on the real engine, foes removed and the
// danger on (the tide held at its top row): the proof the room can be
// cleared. A door room takes its key first, then walks out through the door,
// within its band's share of its candle. A boss room is replayed as it
// stands once its boss is down: the key shown at its spawn, then the door. A
// landing reaches its way out before its stair; the vault touches enough glint
// spots that any draw of lit ones holds the proof's glints,
// and reaches its exit in time. A room whose route fails is never drawn.
// Pure: the same text always replays the same way.

import { LIFE_DRAIN, SIM_DT } from '../engine/constants.js'
import { bossOf } from '../engine/boss.js'
import { stepRoom } from '../engine/step.js'
import { rectOverlapsCell } from '../engine/terrain.js'
import type { RoomRules, RoomWorld } from '../engine/types.js'
import { castWand } from '../engine/wand.js'
import { createRoomWorld } from '../engine/world.js'
import type { Cell, LevelDef } from './room-format.js'
import type { RouteSegment, TowerRoom } from './tower-format.js'
import { VAULT_GLINT_SPOTS, VAULT_SPOTS_LIT, validateTowerRoom } from './validate-room.js'

export type RouteCheck = { readonly ok: true; readonly ticks: number } | { readonly ok: false; readonly why: string }

/** A route's input bits. A cast is pressed once, on the first step of its segment. */
export const ROUTE_BIT = { left: 1, right: 2, down: 4, jump: 8, cast: 16 } as const
/** The share of a room's own candle its route may use, by the room's band. */
export const ROUTE_BANDS = { opener: 0.25, a: 0.45, showcase: 0.6, b: 0.6, boss: 0.6, landing: 0.6 } as const
/** The vault's proof: this many glints gathered, then the exit, within this many seconds. */
export const VAULT_PROOF_GLINTS = 8
/** The spots a vault route must touch so that every draw of lit spots still
 *  holds the proof's glints on the route: the unlit spots may all be ones it touched. */
export const VAULT_ROUTE_SPOTS = VAULT_GLINT_SPOTS - VAULT_SPOTS_LIT + VAULT_PROOF_GLINTS
export const VAULT_ROUTE_SECONDS = 25
/** The rules every Tower route is proven under: the Tower's foes (none are
 *  left), one bump lifts a laid stone, and the tide is held at its top. */
export const TOWER_PROOF_RULES: Readonly<Partial<RoomRules>> = Object.freeze({ foeRules: 'tower', headBump: 'lift', tidePinned: true })

/** One step of the real engine under one set of input bits. */
export function stepRoute(world: RoomWorld, bits: number): void {
  if (bits & ROUTE_BIT.cast) castWand(world)
  world.input.left = (bits & ROUTE_BIT.left) !== 0
  world.input.right = (bits & ROUTE_BIT.right) !== 0
  world.input.down = (bits & ROUTE_BIT.down) !== 0
  world.input.jump = (bits & ROUTE_BIT.jump) !== 0
  stepRoom(world, SIM_DT)
}

/** The world a route is proven in: the real room with its foes, rifts and
 *  shots taken out. Its danger, if it has one, still runs. */
export function routeWorld(level: LevelDef, rules?: Partial<RoomRules>): RoomWorld {
  const world = createRoomWorld(level, rules)
  world.enemies = []
  world.mirrors = []
  world.shots = []
  return world
}

/** The room as it stands when its boss is down: the boss beaten, and the key shown
 *  where it waited. */
export function bossDown(world: RoomWorld): void {
  const spawn = world.level.tower?.marks.keySpawn
  // Started by the engine's own hand, then beaten: a downed boss is still and
  // harmless, and a boss slot left empty would only be started again.
  const boss = bossOf(world)
  if (boss) {
    boss.down = true
    boss.bolts = []
    boss.wind = 0
    boss.dim = 0
    boss.crushCell = boss.emberCell = null
    boss.watch = null
  }
  if (world.tower) world.tower.hurtCells = []
  for (const item of world.items) {
    if (item.kind === 'key' && item.hidden && !item.secret && spawn && item.col === spawn.col && item.row === spawn.row) item.hidden = false
  }
}

/** The world a Tower room's route is replayed in, as its role asks. */
export function towerRouteWorld(room: TowerRoom, rules?: Partial<RoomRules>): RoomWorld {
  const world = routeWorld(room.level, { ...TOWER_PROOF_RULES, ...(room.role === 'vault' ? { candleOut: 'leave' } : {}), ...rules })
  if (room.role === 'boss') bossDown(world)
  return world
}

export interface RouteReplay {
  readonly won: boolean
  /** The step the key was taken on (the door opened), or -1. */
  readonly keyTick: number
  readonly ticks: number
  readonly lifeLost: boolean
  /** For each watched cell, the step the hero first touched it, or -1. */
  readonly touched: readonly number[]
}

/** Play a route on a world, stopping when the room is won or a life is
 *  lost, and note when the hero first touches each watched cell. */
export function replayRoute(world: RoomWorld, route: readonly RouteSegment[], watch: readonly Cell[] = []): RouteReplay {
  const lives = world.lives
  const touched = watch.map(() => -1)
  const doorWasOpen = world.doorOpen
  let ticks = 0
  let keyTick = -1
  const result = (won: boolean, lifeLost: boolean): RouteReplay => ({ won, keyTick, ticks, lifeLost, touched })
  for (const [count, bits] of route) {
    for (let i = 0; i < count; i++) {
      stepRoute(world, i === 0 ? bits : bits & ~ROUTE_BIT.cast)
      ticks++
      if (keyTick < 0 && !doorWasOpen && world.doorOpen) keyTick = ticks
      watch.forEach((cell, index) => {
        if (touched[index]! < 0 && rectOverlapsCell(world.player, cell.col, cell.row)) touched[index] = ticks
      })
      if (world.lives < lives) return result(false, true)
      if (world.state === 'won') return result(true, false)
      // A vault's way out (or a spent candle there) ends the room: nothing after it plays.
      if (world.state !== 'playing') return result(false, false)
    }
  }
  return result(false, false)
}

/** The share of its candle a room's route may use. */
export function routeShare(room: TowerRoom): number {
  if (room.role === 'pool') return room.tier === 'a' ? ROUTE_BANDS.a : ROUTE_BANDS.b
  if (room.role === 'vault') return 1
  return ROUTE_BANDS[room.role]
}

/** The most steps a room's route may take. */
export function routeTickLimit(room: TowerRoom): number {
  const candle = Math.floor(room.candle / LIFE_DRAIN * routeShare(room) / SIM_DT)
  return room.role === 'vault' ? Math.min(candle, Math.floor(VAULT_ROUTE_SECONDS / SIM_DT)) : candle
}

/** Replays the route: ok with the steps it took, or why it fails. */
export function checkRoute(room: TowerRoom): RouteCheck {
  const problems = validateTowerRoom(room)
  if (problems.length) return { ok: false, why: problems.length > 1 ? `${problems[0]} (and ${problems.length - 1} more)` : problems[0]! }
  if (!room.route.length) return { ok: false, why: 'the room has no route: it is unproven' }
  const limit = routeTickLimit(room)
  const marks = room.level.tower!.marks
  const world = towerRouteWorld(room)

  if (room.role === 'vault') {
    const replay = replayRoute(world, room.route, [marks.vaultExit!, ...marks.glints])
    const exit = replay.touched[0]!
    if (exit < 0) return { ok: false, why: replay.lifeLost ? 'the hero falls before the vault exit' : 'the route never reaches the vault exit' }
    const glints = replay.touched.slice(1).filter(tick => tick >= 0 && tick <= exit).length
    if (glints < VAULT_ROUTE_SPOTS) return { ok: false, why: `the route touches ${glints} glint spots before the exit, not ${VAULT_ROUTE_SPOTS}` }
    if (exit > limit) return { ok: false, why: `the route reaches the exit after ${exit} steps, past ${limit}` }
    return { ok: true, ticks: exit }
  }

  const way = room.role === 'landing' ? marks.exit! : null
  const replay = replayRoute(world, room.route, way ? [way] : [])
  if (replay.lifeLost) return { ok: false, why: `the hero loses a life after ${replay.ticks} steps` }
  if (!replay.won) return { ok: false, why: `the route ends after ${replay.ticks} steps without reaching the door` }
  if (way && replay.touched[0]! < 0) return { ok: false, why: 'the route climbs the stair without reaching the way out' }
  if (!way && replay.keyTick < 0) return { ok: false, why: 'the route reaches the door without the key' }
  if (replay.ticks > limit) return { ok: false, why: `the route takes ${replay.ticks} steps, past its band's ${limit}` }
  return { ok: true, ticks: replay.ticks }
}
