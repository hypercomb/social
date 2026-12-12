// games/solomon/rooms/solver.test.ts
//
// The room solver: it proves a room can be cleared by driving the REAL engine
// (the same `stepRoom` the game runs) with the foes, rifts and shots taken
// out. It searches rest states in the order of ticks spent, plus a distance
// estimate counted GREED times, plus EDIT_TICKS for each stone laid or
// lifted: it leans toward the goal and tries plain walking before rebuilding
// the room, so a route is found fast but is not always the shortest. Every
// route is a tape of held inputs, a certificate that any replay on the real
// engine accepts. Out of the build and out of spec collection: these numbers
// are test policy, not game tuning.
//
// Goals: the key then the door; a rest whose wand aims at a cell (a keepsake
// slot, a vault door); a rest standing in a cell (a boss room's stands); a
// touch. `solveTowerRoom` proves a Tower room as its role asks: a landing
// reaches its way out and then its stair; the vault is a greedy chain, the
// nearest glint each time, until enough are gathered, then its exit; a boss
// room is solved with its boss down. In a room with a timed danger the state
// key carries the danger's phase and its pending timers.

import { CANDLE_SECONDS, LIFE_FULL, MOVE_SPEED, PLAYER_W, SIM_DT, TILE } from '../engine/constants.js'
import { Random } from '../engine/random.js'
import { tileAt } from '../engine/terrain.js'
import type { RoomRules, RoomWorld } from '../engine/types.js'
import { targetCell } from '../engine/wand.js'
import { WALL, type Cell, type DangerWord, type LevelDef } from './room-format.js'
import {
  ROUTE_BANDS, ROUTE_BIT, VAULT_ROUTE_SPOTS, replayRoute, routeTickLimit, routeWorld, stepRoute, towerRouteWorld,
} from './route-check.js'
import type { TowerRoom } from './tower-format.js'

// ── policy ─────────────────────────────────────────────────────────────────

/** A rest position is the hero's x rounded to this many pixels. */
export const REST_STEP = 6
/** Idle steps on the ground, standing still, before a state counts as a rest. */
export const SETTLE_TICKS = 4
/** No single action may run longer than this (a fall into a pit never ends). */
export const FALL_LIMIT = 600
/** A directional jump lets go of the direction after this many steps. */
export const SWITCH_FRAMES = [0, 4, 8, 12, 16, 20, 26, 32, 40, 50] as const
/** A walk covers this many rest steps without stopping. */
export const WALK_STEPS = [1, 2, 4, 8] as const
/** Terrain edits (casts that changed a cell) allowed before the key, and again after it. */
export const MAX_EDITS = 8
/** Rest states expanded before a room is called unproven. */
export const NODE_BUDGET = 25_000
/** Wall time before a room is called unproven, in milliseconds. */
export const SOLVE_TIMEOUT = 120_000
/** The common period of every danger, in steps (6 s). */
export const DANGER_PERIOD_TICKS = 360
/** A danger's clock is read in slices this long, in steps. */
export const PHASE_TICKS = 30
/** A falling cast waits for this downward speed (px/s). */
const FALL_CAST_VY = 60
/** The search leans toward the goal: the distance estimate counts this many
 *  times over. A route is a certificate, so it need not be the shortest. */
export const GREED = 4
/** Each terrain edit counts as this many steps in the search order, so the
 *  search tries the plain walk before it rebuilds the room. */
export const EDIT_TICKS = 15
/** The shares of a room's own candle a route may use, by kind of room. */
export const BANDS = ROUTE_BANDS
/** The tape's input bits. A cast is pressed once, on the first step of its segment. */
export const TAPE_BIT = ROUTE_BIT
/** The dangers whose clock matters to a route: the state key carries their phase.
 *  The dark changes nothing a route walks. */
export const TIMED_DANGERS: ReadonlySet<DangerWord> = new Set<DangerWord>(['roots', 'crumble', 'water', 'draught'])

const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193

// ── tapes ──────────────────────────────────────────────────────────────────

/** A run-length tape of held inputs: `[steps, bits]`. */
export type Tape = readonly (readonly [ticks: number, bits: number])[]

/** One step of the real engine under one set of bits: the route check's own step. */
export const stepBits = stepRoute

/** Steps as a tape: a cast always starts its own segment. */
export function toTape(steps: readonly number[]): [number, number][] {
  const tape: [number, number][] = []
  for (const bits of steps) {
    const last = tape[tape.length - 1]
    if (last && !(bits & TAPE_BIT.cast) && last[1] === bits) last[0]++
    else tape.push([1, bits])
  }
  return tape
}

/** The world a proof runs in: the real room with its foes, rifts and shots
 *  taken out. Its danger, if it has one, still runs. */
export const proofWorld = routeWorld

export interface Replay {
  readonly won: boolean
  /** The step the key was taken on (the door opened), or -1. */
  readonly keyTick: number
  readonly ticks: number
  readonly lifeLost: boolean
}

/** Play a tape on a world, stopping when the room is won or a life is lost. */
export function playTape(world: RoomWorld, tape: Tape): Replay {
  const { won, keyTick, ticks, lifeLost } = replayRoute(world, tape)
  return { won, keyTick, ticks, lifeLost }
}

// ── the world copy ─────────────────────────────────────────────────────────

/** A deep copy of plain data: objects, arrays, typed arrays, sets and maps,
 *  with shared references kept shared (a close fight's foe is one of the
 *  room's foes). */
function copyData(value: unknown, seen: Map<object, unknown>): unknown {
  if (value === null || typeof value !== 'object') return value
  const known = seen.get(value)
  if (known !== undefined) return known
  if (ArrayBuffer.isView(value)) {
    const copy = (value as Uint8Array).slice()
    seen.set(value, copy)
    return copy
  }
  if (Array.isArray(value)) {
    const copy: unknown[] = []
    seen.set(value, copy)
    for (const item of value) copy.push(copyData(item, seen))
    return copy
  }
  if (value instanceof Set) {
    const copy = new Set<unknown>()
    seen.set(value, copy)
    for (const item of value) copy.add(copyData(item, seen))
    return copy
  }
  if (value instanceof Map) {
    const copy = new Map<unknown, unknown>()
    seen.set(value, copy)
    for (const [key, item] of value) copy.set(copyData(key, seen), copyData(item, seen))
    return copy
  }
  if (Object.getPrototypeOf(value) !== Object.prototype) throw new Error('cloneWorld: the world holds a class instance it cannot copy')
  const copy: Record<string, unknown> = {}
  seen.set(value, copy)
  for (const key of Object.keys(value)) copy[key] = copyData((value as Record<string, unknown>)[key], seen)
  return copy
}

/** A deep copy of a world. The level and the rules are frozen data and are
 *  shared; the generator is rebuilt from its state; the event queue starts empty. */
export function cloneWorld(world: RoomWorld): RoomWorld {
  const seen = new Map<object, unknown>([[world.level, world.level], [world.rules, world.rules]])
  const copy = {} as Record<string, unknown>
  for (const key of Object.keys(world) as (keyof RoomWorld)[]) {
    if (key === 'random') copy[key] = Random.fromState(world.random.state)
    else if (key === 'events') copy[key] = []
    else copy[key] = copyData(world[key], seen)
  }
  return copy as unknown as RoomWorld
}

// ── goals and keys ─────────────────────────────────────────────────────────

/** What a proof must reach. `door`: take the key, then walk through the
 *  door. `reach-cell`: come to rest with the wand aimed at the cell. `stand`:
 *  come to rest standing in the cell. `touch`: the hero's body overlaps the cell. */
export type Goal =
  | { readonly kind: 'door' }
  | { readonly kind: 'reach-cell'; readonly cell: Cell }
  | { readonly kind: 'stand'; readonly cell: Cell }
  | { readonly kind: 'touch'; readonly cell: Cell }

export interface SolveOptions {
  readonly goal?: Goal
  /** Share of the room's own candle the route may use (default `BANDS.b`). */
  readonly share?: number
  /** The most steps the route may take; overrides `share`. */
  readonly limit?: number
  /** The steps already taken before this search starts (a chain's later leg). */
  readonly startTick?: number
  readonly rules?: Partial<RoomRules>
  readonly maxEdits?: number
  readonly nodeBudget?: number
  readonly timeoutMs?: number
  /** True when the room has a timed danger: the state key then carries the
   *  danger's phase. Unsaid, a room's own danger decides (`TIMED_DANGERS`). */
  readonly timed?: boolean
  /** The danger's pending timers (roots, crumbles), already rounded to
   *  `PHASE_TICKS`, as one number. Unsaid, `dangerTimers` in a timed room. */
  readonly timers?: (world: RoomWorld) => number
  /** A clock read in milliseconds (the spec passes `performance.now`). */
  readonly now?: () => number
}

export type Solution =
  | { readonly ok: true; readonly tape: Tape; readonly ticks: number; readonly nodes: number; readonly stepped: number; readonly end: RoomWorld }
  | { readonly ok: false; readonly unproven: string; readonly nodes: number; readonly stepped: number }

function terrainHash(world: RoomWorld): number {
  let hash = FNV_OFFSET
  for (let i = 0; i < world.grid.length; i++) hash = Math.imul(hash ^ world.grid[i]!, FNV_PRIME) >>> 0
  return hash
}

/** One danger clock slice in seconds: pending timers are rounded to it. */
const PHASE_SECONDS = PHASE_TICKS * SIM_DT
/** The danger's own running clock: its phase is already in the key. */
const DANGER_CLOCK = 't'

/** The danger's pending timers as one number: every number in its running
 *  state rounded to a phase slice, folded with FNV, the danger's own clock
 *  left out (the phase carries it). 0 in a room with no danger. */
export function dangerTimers(world: RoomWorld): number {
  const danger = world.tower?.danger
  if (!danger) return 0
  let hash = FNV_OFFSET
  const mix = (value: number): void => { hash = Math.imul(hash ^ (value | 0), FNV_PRIME) >>> 0 }
  const fold = (value: unknown, top: boolean): void => {
    if (typeof value === 'number') mix(Number.isFinite(value) ? Math.round(value / PHASE_SECONDS) : -1)
    else if (typeof value === 'boolean') mix(value ? 1 : 2)
    else if (typeof value === 'string') for (let i = 0; i < value.length; i++) mix(value.charCodeAt(i))
    else if (Array.isArray(value)) { mix(value.length); for (const item of value) fold(item, false) }
    else if (value && typeof value === 'object') {
      for (const key of Object.keys(value).sort()) {
        if (top && key === DANGER_CLOCK) continue
        for (let i = 0; i < key.length; i++) mix(key.charCodeAt(i))
        fold((value as Record<string, unknown>)[key], false)
      }
    }
  }
  fold(danger, true)
  return hash
}

/** Whether a world's danger runs on a clock a route must respect. Water held
 *  at its top row (`tidePinned`, as every proof holds it) never changes, so
 *  its phase would only split one state into twelve. */
export function timedWorld(world: RoomWorld): boolean {
  const danger = world.level.tower?.danger
  if (danger === 'water' && world.rules.tidePinned) return false
  return !!danger && danger !== 'none' && TIMED_DANGERS.has(danger)
}

/** The state key of a rest: where the hero stands, which way she faces, the
 *  terrain, whether the key is taken, and the danger's phase and timers. */
export function stateKey(world: RoomWorld, tick: number, options: Pick<SolveOptions, 'timed' | 'timers'> = {}): string {
  const restX = Math.round(world.player.x / REST_STEP)
  const row = Math.floor((world.player.y + world.player.h) / TILE)
  const timed = options.timed ?? timedWorld(world)
  const phase = timed ? Math.floor((tick % DANGER_PERIOD_TICKS) / PHASE_TICKS) : 0
  const timers = options.timers ? options.timers(world) : timed ? dangerTimers(world) : 0
  return `${restX},${row},${world.facing},${terrainHash(world)},${world.doorOpen ? 1 : 0},${phase},${timers}`
}

const centerX = (world: RoomWorld): number => world.player.x + world.player.w / 2
const cellX = (cell: Cell): number => cell.col * TILE + TILE / 2
/** Pixels a step covers at full pace. */
const PACE = MOVE_SPEED * SIM_DT
/** How far apart two centres are when the hero first touches a cell. */
const TOUCH = (PLAYER_W + TILE) / 2

/** A lower bound on the steps left: horizontal distance at full pace, less
 *  the reach of a touch, leg by leg. */
function estimate(world: RoomWorld, goal: Goal): number {
  const leg = (from: number, to: number, reach: number): number => Math.max(0, Math.abs(from - to) - reach)
  const x = centerX(world)
  if (goal.kind === 'door') {
    const door = cellX(world.level.door)
    if (world.doorOpen) return leg(x, door, TOUCH) / PACE
    const keys = world.items.filter(i => i.kind === 'key' && !i.taken)
    if (!keys.length) return leg(x, door, TOUCH) / PACE
    let best = Infinity
    for (const key of keys) best = Math.min(best, leg(x, cellX(key), TOUCH) + leg(cellX(key), door, TILE))
    return best / PACE
  }
  // A wand aims one column beyond the hero's own.
  return leg(x, cellX(goal.cell), goal.kind === 'reach-cell' ? TILE * 2 : goal.kind === 'stand' ? 0 : TOUCH) / PACE
}

function reached(world: RoomWorld, goal: Goal): boolean {
  if (goal.kind === 'door') return world.state === 'won'
  if (goal.kind === 'reach-cell') {
    const aim = targetCell(world)
    return aim.col === goal.cell.col && aim.row === goal.cell.row
  }
  if (goal.kind === 'stand') {
    const footRow = Math.floor((world.player.y + world.player.h - 1) / TILE)
    return footRow === goal.cell.row && Math.floor(centerX(world) / TILE) === goal.cell.col
  }
  const p = world.player
  return p.x < (goal.cell.col + 1) * TILE && p.x + p.w > goal.cell.col * TILE
    && p.y < (goal.cell.row + 1) * TILE && p.y + p.h > goal.cell.row * TILE
}

// ── actions ────────────────────────────────────────────────────────────────

/** One action: the bits for each step until it returns null, then a settle. */
type Driver = (world: RoomWorld, tick: number) => number | null

const dirBit = (dir: 1 | -1): number => (dir < 0 ? TAPE_BIT.left : TAPE_BIT.right)

function walk(dir: 1 | -1, steps: number): Driver {
  let from = NaN
  return (world, tick) => {
    const rest = Math.round(world.player.x / REST_STEP)
    if (tick === 0) from = rest
    if (Math.abs(rest - from) >= steps || tick > steps * REST_STEP * 4) return null
    return dirBit(dir)
  }
}

function turn(dir: 1 | -1): Driver {
  return (world, tick) => (tick === 0 && world.facing !== dir ? dirBit(dir) : null)
}

/** A jump held through its rise; the direction lets go after `hold` steps. */
function jump(dir: 1 | -1 | 0, hold: number): Driver {
  let left = false
  return (world, tick) => {
    if (tick > 0 && !world.onGround) left = true
    if (left && world.onGround) return null
    const rising = tick === 0 || world.player.vy < 0
    return (rising ? TAPE_BIT.jump : 0) | (dir !== 0 && tick <= hold ? dirBit(dir) : 0)
  }
}

type CastMoment = 'standing' | 'crouched' | 'rising' | 'apex' | 'falling'

/** A cast at one moment of a straight jump (or on the ground). */
function cast(moment: CastMoment): Driver {
  let done = false
  let left = false
  return (world, tick) => {
    if (moment === 'standing') return tick === 0 ? TAPE_BIT.cast : null
    if (moment === 'crouched') {
      if (tick === 0) return TAPE_BIT.down
      if (!done && world.ducking) { done = true; return TAPE_BIT.down | TAPE_BIT.cast }
      return null
    }
    if (tick > 0 && !world.onGround) left = true
    if (left && world.onGround) return null
    const rising = tick === 0 || world.player.vy < 0
    let bits = rising ? TAPE_BIT.jump : 0
    if (!done && left) {
      const now = moment === 'rising' || (moment === 'apex' && world.player.vy >= 0)
        || (moment === 'falling' && world.player.vy > FALL_CAST_VY)
      if (now) { done = true; bits |= TAPE_BIT.cast }
    }
    return bits
  }
}

function actions(): Driver[] {
  const list: Driver[] = []
  for (const dir of [1, -1] as const) {
    for (const steps of WALK_STEPS) list.push(walk(dir, steps))
    list.push(turn(dir))
    for (const hold of SWITCH_FRAMES) list.push(jump(dir, hold))
  }
  list.push(jump(0, 0))
  for (const moment of ['standing', 'crouched', 'rising', 'apex', 'falling'] as const) list.push(cast(moment))
  return list
}

interface Outcome {
  readonly world: RoomWorld
  readonly steps: number[]
  readonly edited: boolean
  readonly goal: boolean
}

const atRest = (world: RoomWorld): boolean =>
  world.onGround && Math.abs(world.player.vx) < 1 && !world.ducking

/** Run one action from a rest to the next rest. Null when it dies, runs too
 *  long, or casts where no cast can land. */
function runAction(start: RoomWorld, driver: Driver, goal: Goal, counter: { stepped: number }): Outcome | null {
  const world = cloneWorld(start)
  const lives = world.lives
  const steps: number[] = []
  let edited = false
  let active = true
  let still = 0
  for (let tick = 0; tick < FALL_LIMIT; tick++) {
    let bits = 0
    if (active) {
      const next = driver(world, tick)
      if (next === null) active = false
      else bits = next
    }
    if (!active && tick === 0) return null
    if (bits & TAPE_BIT.cast) {
      const aim = targetCell(world)
      if (aim.col < 0 || aim.row < 0 || aim.col >= world.cols || aim.row >= world.rows) return null
      const before = tileAt(world, aim.col, aim.row)
      if (before === WALL) return null
      stepBits(world, bits)
      if (tileAt(world, aim.col, aim.row) !== before) edited = true
    } else {
      stepBits(world, bits)
    }
    counter.stepped++
    steps.push(bits)
    if (world.lives < lives) return null
    const restGoal = goal.kind === 'reach-cell' || goal.kind === 'stand'
    if (reached(world, goal) && (!restGoal || (!active && atRest(world)))) {
      return { world, steps, edited, goal: true }
    }
    // Any other end of the room (a vault's way out, a spent candle) ends the action unproven.
    if (world.state !== 'playing' && world.state !== 'won') return null
    if (world.state === 'won') return null
    if (!active) {
      still = atRest(world) ? still + 1 : 0
      if (still >= SETTLE_TICKS) return { world, steps, edited, goal: false }
    }
  }
  return null
}

// ── the search ─────────────────────────────────────────────────────────────

interface SearchNode {
  readonly world: RoomWorld
  readonly cost: number
  readonly score: number
  /** Edits in this phase (the key resets it). */
  readonly edits: number
  /** Edits in the whole route, for the search order. */
  readonly made: number
  readonly parent: SearchNode | null
  readonly steps: readonly number[]
}

/** A binary heap ordered by score, then by cost (deeper first). */
class Frontier {
  #items: SearchNode[] = []
  get size(): number { return this.#items.length }
  #less(a: SearchNode, b: SearchNode): boolean { return a.score < b.score || (a.score === b.score && a.cost > b.cost) }
  push(node: SearchNode): void {
    const items = this.#items
    items.push(node)
    let i = items.length - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (!this.#less(items[i]!, items[up]!)) break
      ;[items[i], items[up]] = [items[up]!, items[i]!]
      i = up
    }
  }
  pop(): SearchNode | undefined {
    const items = this.#items
    const top = items[0]
    const last = items.pop()
    if (items.length && last) {
      items[0] = last
      let i = 0
      for (;;) {
        const l = i * 2 + 1, r = l + 1
        let m = i
        if (l < items.length && this.#less(items[l]!, items[m]!)) m = l
        if (r < items.length && this.#less(items[r]!, items[m]!)) m = r
        if (m === i) break
        ;[items[i], items[m]] = [items[m]!, items[i]!]
        i = m
      }
    }
    return top
  }
}

function tapeOf(node: SearchNode): Tape {
  const chunks: (readonly number[])[] = []
  for (let n: SearchNode | null = node; n; n = n.parent) chunks.push(n.steps)
  return toTape(chunks.reverse().flat())
}

/** The most steps a route may take: its share of the room's own candle at burn 1. */
export function routeLimit(level: LevelDef, share: number): number {
  const candle = (level.lifeStart ?? LIFE_FULL) / LIFE_FULL * CANDLE_SECONDS
  return Math.floor(candle * share / SIM_DT)
}

/** Prove a room, or say why it is unproven. */
export function solveRoom(level: LevelDef, options: SolveOptions = {}): Solution {
  return solveFrom(proofWorld(level, options.rules), options)
}

/** Prove a goal from a world as it stands (it is not changed): settle the
 *  hero, then search. The world's foes are whatever it holds. */
export function solveFrom(start: RoomWorld, options: SolveOptions = {}): Solution {
  const goal = options.goal ?? { kind: 'door' }
  const level = start.level
  const limit = options.limit ?? routeLimit(level, options.share ?? BANDS.b)
  const startTick = options.startTick ?? 0
  const maxEdits = options.maxEdits ?? MAX_EDITS
  const budget = options.nodeBudget ?? NODE_BUDGET
  const timeout = options.timeoutMs ?? SOLVE_TIMEOUT
  const now = options.now ?? ((): number => 0)
  const started = now()
  const counter = { stepped: 0 }

  // Settle the start: the hero begins just above her start cell.
  const world = cloneWorld(start)
  const steps: number[] = []
  let still = 0
  for (let tick = 0; tick < FALL_LIMIT && still < SETTLE_TICKS; tick++) {
    stepBits(world, 0)
    counter.stepped++
    steps.push(0)
    still = atRest(world) ? still + 1 : 0
  }
  if (still < SETTLE_TICKS) return { ok: false, unproven: 'the hero never comes to rest at the start', nodes: 0, stepped: counter.stepped }

  const root: SearchNode = {
    world, cost: steps.length, edits: 0, made: 0, parent: null, steps, score: steps.length + GREED * estimate(world, goal),
  }
  if (reached(world, goal)) return { ok: true, tape: tapeOf(root), ticks: root.cost, nodes: 0, stepped: counter.stepped, end: world }

  const keyOf = (node: { world: RoomWorld; cost: number }): string => stateKey(node.world, startTick + node.cost, options)
  const frontier = new Frontier()
  const best = new Map<string, number>()
  frontier.push(root)
  best.set(keyOf(root), root.cost)
  let nodes = 0
  while (frontier.size) {
    const node = frontier.pop()!
    if ((best.get(keyOf(node)) ?? Infinity) < node.cost) continue
    if (++nodes > budget) return { ok: false, unproven: `node budget (${budget}) spent`, nodes, stepped: counter.stepped }
    if (now() - started > timeout) return { ok: false, unproven: `timed out after ${timeout} ms`, nodes, stepped: counter.stepped }
    for (const driver of actions()) {
      const out = runAction(node.world, driver, goal, counter)
      if (!out) continue
      const cost = node.cost + out.steps.length
      if (cost > limit) continue
      const keyNow = out.world.doorOpen && !node.world.doorOpen
      const edits = keyNow ? 0 : node.edits + (out.edited ? 1 : 0)
      if (edits > maxEdits) continue
      const made = node.made + (out.edited ? 1 : 0)
      const child: SearchNode = {
        world: out.world, cost, edits, made, parent: node, steps: out.steps,
        score: cost + GREED * estimate(out.world, goal) + EDIT_TICKS * made,
      }
      if (out.goal) return { ok: true, tape: tapeOf(child), ticks: cost, nodes, stepped: counter.stepped, end: out.world }
      const key = keyOf(child)
      if ((best.get(key) ?? Infinity) <= cost) continue
      best.set(key, cost)
      frontier.push(child)
    }
  }
  return { ok: false, unproven: 'every reachable rest was tried', nodes, stepped: counter.stepped }
}

// ── Tower rooms ────────────────────────────────────────────────────────────

/** A cell a Tower room must let the hero reach, besides its route. */
export interface Reach {
  readonly what: string
  readonly cell: Cell
  readonly ok: boolean
  readonly why?: string
}

export type TowerSolution =
  | { readonly ok: true; readonly route: Tape; readonly ticks: number; readonly nodes: number; readonly stepped: number; readonly reaches: readonly Reach[] }
  | { readonly ok: false; readonly unproven: string; readonly nodes: number; readonly stepped: number; readonly reaches: readonly Reach[] }

type SolveBudget = Pick<SolveOptions, 'nodeBudget' | 'timeoutMs' | 'now' | 'maxEdits'>

/** Legs solved one after another from where the last one ended. */
class Chain {
  readonly #room: TowerRoom
  readonly #budget: SolveBudget
  readonly #limit: number
  #world: RoomWorld
  #steps: number[] = []
  nodes = 0
  stepped = 0

  constructor(room: TowerRoom, budget: SolveBudget) {
    this.#room = room
    this.#budget = budget
    this.#limit = routeTickLimit(room)
    this.#world = towerRouteWorld(room)
  }

  get ticks(): number { return this.#steps.length }
  get tape(): Tape { return toTape(this.#steps) }
  get world(): RoomWorld { return this.#world }

  /** Solve one more leg; true when it was proven and joined the chain. */
  leg(goal: Goal): Solution {
    const solution = solveFrom(this.#world, { ...this.#budget, goal, limit: this.#limit - this.ticks, startTick: this.ticks })
    this.nodes += solution.nodes
    this.stepped += solution.stepped
    if (solution.ok) {
      for (const [count, bits] of solution.tape) {
        for (let i = 0; i < count; i++) this.#steps.push(i === 0 ? bits : bits & ~TAPE_BIT.cast)
      }
      this.#world = solution.end
    }
    return solution
  }

  /** The cells the chain's route has touched so far, replayed afresh. */
  touched(cells: readonly Cell[]): boolean[] {
    const replay = replayRoute(towerRouteWorld(this.#room), this.tape, cells)
    return replay.touched.map(tick => tick >= 0)
  }
}

const distance = (world: RoomWorld, cell: Cell): number =>
  Math.abs(centerX(world) - cellX(cell)) + Math.abs(world.player.y + world.player.h / 2 - (cell.row * TILE + TILE / 2))

/** Search for one more cell from the room's start, and say whether it was found. */
function reachFrom(room: TowerRoom, what: string, cell: Cell, goal: Goal, budget: SolveBudget, counter: { nodes: number; stepped: number }): Reach {
  const solution = solveFrom(towerRouteWorld(room), { ...budget, goal, limit: routeTickLimit(room) })
  counter.nodes += solution.nodes
  counter.stepped += solution.stepped
  return solution.ok ? { what, cell, ok: true } : { what, cell, ok: false, why: solution.unproven }
}

/** Prove a Tower room as its role asks, and find the route its text carries.
 *  Pool rooms also prove their keepsake slot and vault door can be cast at,
 *  and boss rooms that every stand can be stood in; each of those searches
 *  is reported in `reaches`, and a room any of them fails is unproven (they
 *  are authoring proofs: the text carries only the route). */
export function solveTowerRoom(room: TowerRoom, budget: SolveBudget = {}): TowerSolution {
  const marks = room.level.tower?.marks
  if (!marks) return { ok: false, unproven: 'the room has no tower words', nodes: 0, stepped: 0, reaches: [] }
  const counter = { nodes: 0, stepped: 0 }
  const reaches: Reach[] = []
  if (room.role === 'pool') {
    if (marks.keepsake) reaches.push(reachFrom(room, 'keepsake', marks.keepsake, { kind: 'reach-cell', cell: marks.keepsake }, budget, counter))
    if (marks.vaultDoor) reaches.push(reachFrom(room, 'vault-door', marks.vaultDoor, { kind: 'reach-cell', cell: marks.vaultDoor }, budget, counter))
  }
  if (room.role === 'boss') {
    for (const stand of marks.stands) reaches.push(reachFrom(room, 'stand', stand, { kind: 'stand', cell: stand }, budget, counter))
  }

  const chain = new Chain(room, budget)
  const fail = (unproven: string): TowerSolution =>
    ({ ok: false, unproven, nodes: chain.nodes + counter.nodes, stepped: chain.stepped + counter.stepped, reaches })
  const unreached = reaches.find(reach => !reach.ok)
  if (unreached) return fail(`the ${unreached.what} at ${unreached.cell.col},${unreached.cell.row} cannot be reached: ${unreached.why ?? 'no search found it'}`)
  const done = (): TowerSolution =>
    ({ ok: true, route: chain.tape, ticks: chain.ticks, nodes: chain.nodes + counter.nodes, stepped: chain.stepped + counter.stepped, reaches })

  if (room.role === 'landing') {
    const exit = chain.leg({ kind: 'touch', cell: marks.exit! })
    if (!exit.ok) return fail(`the way out: ${exit.unproven}`)
    const stair = chain.leg({ kind: 'door' })
    return stair.ok ? done() : fail(`the stair: ${stair.unproven}`)
  }
  if (room.role === 'vault') {
    const glints = marks.glints
    for (;;) {
      const touched = chain.touched(glints)
      if (touched.filter(Boolean).length >= VAULT_ROUTE_SPOTS) break
      const left = glints.filter((_, index) => !touched[index]).sort((a, b) => distance(chain.world, a) - distance(chain.world, b))
      let gathered = false
      for (const glint of left) {
        if (chain.leg({ kind: 'touch', cell: glint }).ok) { gathered = true; break }
      }
      if (!gathered) return fail(`only ${touched.filter(Boolean).length} glint spots can be touched in time, not ${VAULT_ROUTE_SPOTS}`)
    }
    const exit = chain.leg({ kind: 'touch', cell: marks.vaultExit! })
    return exit.ok ? done() : fail(`the vault exit: ${exit.unproven}`)
  }
  const route = chain.leg({ kind: 'door' })
  return route.ok ? done() : fail(route.unproven)
}
