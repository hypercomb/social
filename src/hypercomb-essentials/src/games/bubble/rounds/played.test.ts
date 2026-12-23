// games/bubble/rounds/played.test.ts
//
// ROUNDS, PLAYED: the world specs' checks that put the engine's own bee and
// bubbles into a round. Not a test itself: vitest collects only *.spec.ts,
// and the build leaves *.test.ts out of the package.
//
// validateRound reads a map by rules of thumb. checkPlayed registers, for each
// round it is given, checks that a later edit to a map cannot leave a surface
// no bee can get to or climb back out of, a pest or a honey drop out of reach,
// a gathering point nobody can pop, or a bubble that stops where nobody can
// pop it. A round that breaks one of these on purpose names it in a
// PlayedAllowance. The brief's placement rules that validateRound leaves out
// are here too, as lists of what breaks them.
//
// The bee is a tap bee (no high jump) in still air: a round must be playable
// without the high jump and without a helping gust. A bounce off a trampoline
// is a place of its own in the bee's map of moves, launched from like a jump,
// so a trampoline at the bottom of a well a bee cannot leave is found. A tall
// round is checked down its whole height, each screen against its own
// gathering point, always in 'reach' mode, with time to match its height.

import { describe, expect, it } from 'vitest'
import { blowBubble, updateBubbles } from '../engine/bubbles.js'
import { BUBBLE_LIFE, BUBBLE_RADIUS, BUBBLE_TOUCH_INSET, FOOT_INSET, ITEM_SIZE, STEP, TILE } from '../engine/constants.js'
import { boxesOverlap, circleTouchesBox } from '../engine/geometry.js'
import { gatherPoint } from '../engine/currents.js'
import { createPlayer, placePlayerAtStart, updatePlayer } from '../engine/player.js'
import type { BubbleState, Box, PlayerSlot, PlayerState, World } from '../engine/types.js'
import { defaultBeeSettings } from '../engine/types.js'
import { createWorld } from '../engine/world.js'
import type { GridPoint, RoundDefinition, Span } from './round-format.js'
import { GROUND_ENEMIES, ROUND_COLUMNS, ROUND_ROWS, isTreatRoom, parseRound, standableSpans } from './round-format.js'

/** Each one-screen round's checks run a bee through tens of thousands of
 *  moves; a tall round gets this much for each screen of its height. */
export const PLAYED_TIMEOUT = 60_000

/** The brief's safe start: a pest at least this many columns from a bee's
 *  start, or at least START_CLEAR_ROWS above it. */
const START_CLEAR_COLUMNS = 6
const START_CLEAR_ROWS = 3
/** Places a bee comes to rest are told apart this many units at a time. */
const REST_STEP = 6
/** Frames into a jump or a fall at which the bee turns to a second direction. */
const SWITCH_FRAMES = [0, 4, 8, 12, 16, 20, 26, 32, 40, 50]
/** A fall that has not landed after this many frames never will. */
const FALL_LIMIT = 600
/** A bee bursts a bubble whose centre comes this close to its body, as in interactions.ts. */
const POP_RADIUS = BUBBLE_RADIUS - BUBBLE_TOUCH_INSET
/** A bubble this close to the gathering point when its life ends has gathered. */
const GATHERED = TILE * 2.5
/** A floating bubble this close to the gathering point has arrived. */
const ARRIVED = TILE * 1.5
/** Long enough for the slowest honest float; a bubble still out after this is stuck. */
const FLOAT_LIMIT = 40
/** A drifting bubble is checked against the bees' reach every this many steps. */
const REACH_EVERY = 15
/** A bubble that moved less than this in its last second has stopped. */
const STOPPED = 1

/** A round's deliberate exceptions to the played checks. Each must still be
 *  needed: an allowance for a surface a bee now stands on fails. */
export interface PlayedAllowance {
  /** Surfaces a bee reaches only by bouncing on bubbles, as the round intends.
   *  The surfaces check leaves them out, and a bee standing on one can pop
   *  the bubbles that stop beside it. */
  readonly bounceOnly?: readonly Span[]
  /** Surfaces nobody is meant to stand on, such as the top of a one-cell
   *  post with nothing on it. The surfaces check leaves them out. */
  readonly unstood?: readonly Span[]
}

export interface PlayedOptions {
  /** Where a bubble let go anywhere in the open must end up. 'gathers': at
   *  the gathering point. 'reach': at the gathering point or within a bee's
   *  reach, and never stopped out of it, for rounds whose currents hold
   *  bubbles away from the gathering point on purpose. A tall round is
   *  always checked in 'reach'. */
  readonly bubbles: 'gathers' | 'reach'
  /** Allowances by round id. */
  readonly allow?: Readonly<Record<string, PlayedAllowance>>
}

/** Where a bee rests: its body's left edge and top. A bounce is a place too:
 *  where the bee is as it leaves a trampoline, and the speed it leaves at. */
interface Rest {
  readonly x: number
  readonly y: number
  readonly bounce?: number
}

interface Play {
  readonly rests: ReadonlyMap<string, Rest>
  /** From each resting place, the resting places one walk, jump or fall leads to. */
  readonly moves: ReadonlyMap<string, ReadonlySet<string>>
  /** The top of the bee's body at the height of a straight jump from each resting place. */
  readonly apex: ReadonlyMap<string, number>
  readonly starts: readonly string[]
  /** One flag per gathering point, top first. */
  readonly touchedGathers: readonly boolean[]
  readonly touchedDrops: readonly boolean[]
}

const BEE = createPlayer(0).body
const restKey = (x: number, y: number): string => `${Math.round(x / REST_STEP)}:${Math.round(y)}`
/** A round's gathering points, top first: one for each screen of a tall round. */
const gatherPointsOf = (round: RoundDefinition): readonly GridPoint[] =>
  round.gathers?.length ? round.gathers : [round.gather]
const centreOf = (point: GridPoint): { x: number; y: number } => ({ x: (point.col + 0.5) * TILE, y: (point.row + 0.5) * TILE })
/** Where a resting or bouncing bee's feet are, in words. */
const placeOf = (rest: Rest): string => {
  const where = `row ${Math.round((rest.y + BEE.h) / TILE)}, column ${Math.floor((rest.x + BEE.w / 2) / TILE)}`
  return rest.bounce === undefined ? where : `the trampoline at ${where}`
}
const spanName = (span: Span): string => `row ${span.row}, columns ${span.from}-${span.to}`
/** Is this a round taller than one screen? */
const isTall = (round: RoundDefinition): boolean => round.map.length > ROUND_ROWS

/** A bee with the high jump switched off: every check holds for a bee that only taps jump. */
function tapBee(slot: PlayerSlot): PlayerState {
  const settings = defaultBeeSettings()
  settings.switches['high-jump'] = false
  return createPlayer(slot, settings)
}

/** The world the checks play: the round in still air, with two tap bees at
 *  their starts. */
export function playedWorld(round: RoundDefinition): { world: World; players: PlayerState[] } {
  const { weather: _still, ...calm } = round
  const players = [tapBee(0), tapBee(1)]
  const world = createWorld({ index: 0, definition: calm, lap: 1, seed: 1, players })
  for (const player of players) placePlayerAtStart(world, player)
  return { world, players }
}

/** Everywhere the engine's bee can get to from the starts. From each place it
 *  rests it walks a step each way (off an edge, it steers the fall every way a
 *  jump can), and it jumps holding one direction and then, after each of
 *  SWITCH_FRAMES, another. A move that comes down on a trampoline ends at the
 *  bounce, and the bounce is launched from as a jump is. Bouncing on bubbles
 *  is left out: every place must be reachable without one. */
function explore(round: RoundDefinition): Play {
  const { world, players } = playedWorld(round)
  const gathers = gatherPointsOf(round).map(centreOf)
  const drops: Box[] = world.round.treats.map(drop => ({
    x: (drop.col + 0.5) * TILE - ITEM_SIZE / 2, y: (drop.row + 0.5) * TILE - ITEM_SIZE / 2, w: ITEM_SIZE, h: ITEM_SIZE,
  }))
  const touchedDrops = drops.map(() => false)
  const touchedGathers = gathers.map(() => false)

  const rests = new Map<string, Rest>()
  const moves = new Map<string, Set<string>>()
  const apex = new Map<string, number>()
  const queue: string[] = []
  let from: string | null = null
  const arrive = (key: string, place: Rest): void => {
    if (from !== null) {
      const next = moves.get(from) ?? new Set<string>()
      next.add(key)
      moves.set(from, next)
    }
    if (rests.has(key)) return
    rests.set(key, place)
    queue.push(key)
  }
  const restAt = (x: number, y: number): void => arrive(restKey(x, y), { x, y })
  const bounceAt = (x: number, y: number, speed: number): void => arrive(`^${restKey(x, y)}`, { x, y, bounce: speed })
  for (const player of players) restAt(player.body.x, player.body.y)
  const starts = players.map(player => restKey(player.body.x, player.body.y))

  const bee = tapBee(0)
  /** The bee at a place with nothing held: standing there, or just bounced off it. */
  const settle = (place: Rest): void => {
    bee.body.x = place.x
    bee.body.y = place.y
    bee.vx = 0
    bee.vy = place.bounce ?? 0
    bee.grounded = place.bounce === undefined
    bee.coyote = 0
    bee.jumpBuffer = 0
    bee.jumpHeld = -1
    bee.heldJump = false
    bee.heldBlow = true
    bee.running = false
    bee.flying = false
    bee.gliding = false
    bee.rainStun = 0
  }
  /** One step of the bee. True when it bounced off a trampoline. */
  const step = (direction: number, jump: boolean): boolean => {
    world.events.length = 0
    updatePlayer(world, bee, { left: direction < 0, right: direction > 0, jump, blow: false }, STEP)
    gathers.forEach((gather, i) => { if (circleTouchesBox(gather.x, gather.y, POP_RADIUS, bee.body)) touchedGathers[i] = true })
    drops.forEach((drop, i) => { if (boxesOverlap(bee.body, drop)) touchedDrops[i] = true })
    return world.events.some(event => event.type === 'trampoline' && event.player === bee.slot)
  }
  /** In the air: steer `first` until frame `switchAt`, then `then`, until the
   *  bee lands or bounces. Returns the highest the top of its body reached. */
  const fly = (first: number, switchAt: number, then: number, frame: number): number => {
    let top = bee.body.y
    for (let at = frame; at < FALL_LIMIT; at++) {
      const bounced = step(at < switchAt ? first : then, false)
      top = Math.min(top, bee.body.y)
      if (bounced) {
        bounceAt(bee.body.x, bee.body.y, bee.vy)
        break
      }
      if (bee.grounded) {
        restAt(bee.body.x, bee.body.y)
        break
      }
    }
    return top
  }

  while (queue.length) {
    const key = queue.shift()!
    const place = rests.get(key)!
    from = key
    // Off a trampoline the bee is already rising: it steers as in a jump, and walks nowhere.
    if (place.bounce !== undefined) {
      for (const first of [-1, 0, 1]) {
        for (const then of [-1, 0, 1]) {
          for (const switchAt of first === then ? [0] : SWITCH_FRAMES) {
            settle(place)
            const top = fly(first, switchAt, then, 0)
            if (first === 0 && then === 0) apex.set(key, top)
          }
        }
      }
      continue
    }
    for (const direction of [-1, 1]) {
      settle(place)
      let walked = 0
      for (let frame = 0; frame < 60; frame++) {
        const before = bee.body.x
        const bounced = step(direction, false)
        walked += Math.abs(bee.body.x - before)
        if (bounced) {
          bounceAt(bee.body.x, bee.body.y, bee.vy)
          break
        }
        if (!bee.grounded) {
          const air = { x: bee.body.x, y: bee.body.y, vx: bee.vx, vy: bee.vy, coyote: bee.coyote }
          for (const then of [-1, 0, 1]) {
            for (const switchAt of SWITCH_FRAMES) {
              bee.body.x = air.x
              bee.body.y = air.y
              bee.vx = air.vx
              bee.vy = air.vy
              bee.coyote = air.coyote
              bee.grounded = false
              bee.jumpBuffer = 0
              fly(direction, switchAt, then, 0)
            }
          }
          break
        }
        if (walked >= REST_STEP || bee.body.x === before) {
          restAt(bee.body.x, bee.body.y)
          break
        }
      }
    }
    for (const first of [-1, 0, 1]) {
      for (const then of [-1, 0, 1]) {
        for (const switchAt of first === then ? [0] : SWITCH_FRAMES) {
          settle(place)
          if (step(switchAt > 0 ? first : then, true)) {
            bounceAt(bee.body.x, bee.body.y, bee.vy)
            continue
          }
          const lifted = bee.body.y
          if (bee.grounded) {
            restAt(bee.body.x, bee.body.y)
            continue
          }
          const top = Math.min(lifted, fly(first, switchAt, then, 1))
          if (first === 0 && then === 0) apex.set(key, top)
        }
      }
    }
  }
  return { rests, moves, apex, starts, touchedGathers, touchedDrops }
}

const plays = new Map<string, Play>()
function playOf(round: RoundDefinition): Play {
  let result = plays.get(round.id)
  if (!result) {
    result = explore(round)
    plays.set(round.id, result)
  }
  return result
}

/** Did the bee rest with its feet on this span? */
function restsOn(result: Play, span: Span): boolean {
  for (const rest of result.rests.values()) {
    if (Math.round(rest.y + BEE.h) !== span.row * TILE) continue
    const left = Math.floor((rest.x + FOOT_INSET) / TILE)
    const right = Math.floor((rest.x + BEE.w - FOOT_INSET - 0.001) / TILE)
    if (right >= span.from && left <= span.to) return true
  }
  return false
}

/** A block top with a ledge lying right on it: a bee lands on the ledge, so
 *  nothing ever stands on the top below. */
function underLedge(round: RoundDefinition, span: Span): boolean {
  const cells = parseRound(round).cells
  for (let col = span.from; col <= span.to; col++) if (cells[span.row - 1][col] !== 'ledge') return false
  return true
}

/** Resting places cut off from the yellow bee's start: it cannot get there, or
 *  cannot get back. Either bee starts again at its own start after a fall, so
 *  every place must join up with every other, not just with one of the two. */
function cutOff(result: Play): string[] {
  const start = result.starts[0]
  const ahead = new Set([start])
  const queue = [start]
  while (queue.length) {
    for (const to of result.moves.get(queue.shift()!) ?? []) {
      if (ahead.has(to)) continue
      ahead.add(to)
      queue.push(to)
    }
  }
  const back = new Set([start])
  let grew = true
  while (grew) {
    grew = false
    for (const [key, next] of result.moves) {
      if (back.has(key)) continue
      for (const to of next) {
        if (back.has(to)) {
          back.add(key)
          grew = true
          break
        }
      }
    }
  }
  const lost = new Set<string>()
  for (const [key, rest] of result.rests) if (!ahead.has(key) || !back.has(key)) lost.add(placeOf(rest))
  return [...lost]
}

/** Every space a bee's body covers standing anywhere it can rest, or at the
 *  top of a straight jump from there. */
function reachZones(result: Play): Box[] {
  const zones: Box[] = []
  for (const [key, rest] of result.rests) {
    const top = result.apex.get(key) ?? rest.y
    zones.push({ x: rest.x, y: top, w: BEE.w, h: rest.y + BEE.h - top })
  }
  return zones
}

/** The space a bee's body covers standing on a surface it reaches only by
 *  bouncing: anywhere along it, out to where one foot is still on an end. */
function bounceZones(allowance: PlayedAllowance): Box[] {
  const overhang = BEE.w - FOOT_INSET
  return (allowance.bounceOnly ?? []).map(span => ({
    x: span.from * TILE - overhang, y: span.row * TILE - BEE.h, w: (span.to - span.from + 1) * TILE + overhang * 2, h: BEE.h,
  }))
}

const touches = (zones: readonly Box[], bubble: BubbleState): boolean =>
  zones.some(zone => circleTouchesBox(bubble.x, bubble.y, POP_RADIUS, zone))

/** A bubble floating free at the centre of a cell, the only one on the
 *  screen, or null when the cell has no room for it. A bubble's centre never
 *  rises above its own radius, so the top row has none. */
function looseBubble(world: World, bee: PlayerState, col: number, row: number): BubbleState | null {
  return heldOpenBubble(world, bee, (col + 0.5) * TILE, (row + 0.5) * TILE)
}

/** A bubble floating free with its centre at (x, y), the only one on the
 *  screen and never bursting by age, or null when there is no room for it there. */
function heldOpenBubble(world: World, bee: PlayerState, x: number, y: number): BubbleState | null {
  if (y < BUBBLE_RADIUS || world.terrain.circleBlocked(x, y, BUBBLE_RADIUS)) return null
  world.bubbles = []
  const bubble = blowBubble(world, bee)
  world.events.length = 0
  bubble.x = x
  bubble.y = y
  bubble.vx = 0
  bubble.vy = 0
  bubble.phase = 'float'
  bubble.phaseTime = 0
  bubble.age = 0
  bubble.life = Infinity
  return bubble
}

/** Float a bubble until it reaches the gathering point it is going to (in a
 *  tall round, its screen's). False when it is still out after FLOAT_LIMIT seconds. */
function floatsToGather(world: World, bubble: BubbleState): boolean {
  for (let time = 0; time < FLOAT_LIMIT; time += STEP) {
    updateBubbles(world, STEP)
    const gather = gatherPoint(world, bubble.y)
    if (Math.hypot(bubble.x - gather.x, bubble.y - gather.y) <= ARRIVED) return true
  }
  return false
}

/** The gathering point a bubble at height y floats to: its index in the
 *  round's `gathers` (0 when the round has only `gather`). */
function gatherIndexAt(round: RoundDefinition, y: number): number {
  const points = round.gathers
  if (!points?.length) return 0
  return Math.min(points.length - 1, Math.max(0, Math.floor(y / (ROUND_ROWS * TILE))))
}

/** Float a held-open bubble from (x, y), as floatsToGather does: the seconds
 *  it takes to reach the gathering point it is going to, and that point's
 *  index (Infinity seconds when it is still out after FLOAT_LIMIT, or when
 *  there is no room for a bubble there). */
export function secondsToGather(round: RoundDefinition, x: number, y: number): { seconds: number; point: number } {
  const { world, players } = playedWorld(round)
  const bubble = heldOpenBubble(world, players[0], x, y)
  if (!bubble) return { seconds: Infinity, point: gatherIndexAt(round, y) }
  for (let time = 0; time < FLOAT_LIMIT; time += STEP) {
    updateBubbles(world, STEP)
    const gather = gatherPoint(world, bubble.y)
    if (Math.hypot(bubble.x - gather.x, bubble.y - gather.y) <= ARRIVED) {
      return { seconds: time + STEP, point: gatherIndexAt(round, bubble.y) }
    }
  }
  return { seconds: Infinity, point: gatherIndexAt(round, bubble.y) }
}

interface Drift {
  readonly gathered: boolean
  /** A bee could touch it at some moment after its first second. */
  readonly reached: boolean
  /** It stopped for its last second where no bee can touch it, away from the gathering point. */
  readonly strandedOutOfReach: boolean
  /** The cell it ended in. */
  readonly to: string
}

/** Float a bubble for a bubble's whole life. */
function drift(world: World, zones: readonly Box[], bubble: BubbleState): Drift {
  const touchable = (): boolean => touches(zones, bubble)
  const steps = Math.floor(BUBBLE_LIFE / STEP)
  const lastSecond = steps - Math.round(1 / STEP)
  let reached = false
  let anchor = { x: bubble.x, y: bubble.y }
  let wandered = 0
  for (let n = 1; n <= steps; n++) {
    updateBubbles(world, STEP)
    if (!reached && n * STEP >= 1 && n % REACH_EVERY === 0 && touchable()) reached = true
    if (n === lastSecond) anchor = { x: bubble.x, y: bubble.y }
    if (n > lastSecond) wandered = Math.max(wandered, Math.hypot(bubble.x - anchor.x, bubble.y - anchor.y))
  }
  const home = gatherPoint(world, bubble.y)
  const gathered = Math.hypot(bubble.x - home.x, bubble.y - home.y) <= GATHERED
  return {
    gathered,
    reached,
    strandedOutOfReach: wandered < STOPPED && !gathered && !touchable(),
    to: `${Math.floor(bubble.x / TILE)},${Math.floor(bubble.y / TILE)}`,
  }
}

/** One played check of one round: what it says, how to run it, how long it may take. */
export interface PlayedCheck {
  readonly title: string
  readonly run: () => void
  readonly timeout: number
}

/** The played checks for one round. */
export function playedChecksOf(round: RoundDefinition, options: PlayedOptions): PlayedCheck[] {
  const allowance = options.allow?.[round.id] ?? {}
  const rows = round.map.length
  const timeout = PLAYED_TIMEOUT * Math.max(1, rows / ROUND_ROWS)
  const checks: PlayedCheck[] = []
  const check = (title: string, run: () => void): void => { checks.push({ title, run, timeout }) }

  check('a bee can walk, jump or drop to every surface it could stand on', () => {
    const result = playOf(round)
    const spans = standableSpans(parseRound(round).cells)
    const allowed = new Set([...(allowance.bounceOnly ?? []), ...(allowance.unstood ?? [])].map(spanName))
    for (const name of allowed) {
      const span = spans.find(other => spanName(other) === name)
      expect(span, `the allowance for ${name} names no surface of the round`).toBeDefined()
      if (span) expect(restsOn(result, span), `a bee stands on ${name} now: drop its allowance`).toBe(false)
    }
    const lost = spans.filter(span => !restsOn(result, span) && !underLedge(round, span) && !allowed.has(spanName(span))).map(spanName)
    expect(lost).toEqual([])
  })

  check('from either start a bee can get everywhere, and back again', () => {
    expect(cutOff(playOf(round))).toEqual([])
  })

  check('a bee can get to every pest that walks', () => {
    const result = playOf(round)
    const parsed = parseRound(round)
    const spans = standableSpans(parsed.cells)
    for (const enemy of parsed.enemies.filter(candidate => GROUND_ENEMIES.includes(candidate.kind))) {
      const span = spans.find(candidate => candidate.row === enemy.row + 1 && candidate.from <= enemy.col + 1 && candidate.to >= enemy.col)
      expect(!!span && restsOn(result, span), `${enemy.kind} at ${enemy.col},${enemy.row}`).toBe(true)
    }
  })

  check('a bee can touch the gathering point, so its bubbles can be popped', () => {
    const touched = playOf(round).touchedGathers
    const missed = gatherPointsOf(round).filter((_, i) => !touched[i]).map(point => `${point.col},${point.row}`)
    expect(missed).toEqual([])
  })

  if (isTreatRoom(round.kind)) {
    check(`a bee can touch every ${round.kind === 'gem' ? 'gem' : 'honey drop'}`, () => {
      const result = playOf(round)
      const missed = parseRound(round).treats.filter((_, i) => !result.touchedDrops[i]).map(drop => `${drop.col},${drop.row}`)
      expect(missed).toEqual([])
    })
  }

  if (options.bubbles === 'gathers' && !isTall(round)) {
    check('a bubble let go anywhere in the open floats to the gathering point', () => {
      const { world, players } = playedWorld(round)
      const bounced = bounceZones(allowance)
      const stuck: string[] = []
      for (let row = 0; row < rows; row++) {
        for (let col = 1; col < ROUND_COLUMNS - 1; col++) {
          const bubble = looseBubble(world, players[0], col, row)
          if (bubble && !floatsToGather(world, bubble) && !touches(bounced, bubble)) stuck.push(`${col},${row}`)
        }
      }
      expect(stuck).toEqual([])
    })
  } else {
    check('a bubble let go anywhere in the open gathers or comes within reach, and never stops out of reach', () => {
      const zones = [...reachZones(playOf(round)), ...bounceZones(allowance)]
      const { world, players } = playedWorld(round)
      const lost: string[] = []
      const stranded: string[] = []
      for (let row = 0; row < rows; row++) {
        for (let col = 1; col < ROUND_COLUMNS - 1; col++) {
          const bubble = looseBubble(world, players[0], col, row)
          if (!bubble) continue
          const result = drift(world, zones, bubble)
          if (!result.gathered && !result.reached) lost.push(`${col},${row} -> ${result.to}`)
          if (result.strandedOutOfReach) stranded.push(`${col},${row} -> ${result.to}`)
        }
      }
      expect(lost).toEqual([])
      expect(stranded).toEqual([])
    })
  }
  return checks
}

/** Register the played checks for every round in `rounds`. */
export function checkPlayed(rounds: readonly RoundDefinition[], options: PlayedOptions): void {
  for (const round of rounds) {
    describe(`${round.id}, played`, () => {
      for (const check of playedChecksOf(round, options)) it(check.title, check.run, check.timeout)
    })
  }
}

/** Pests that start within START_CLEAR_COLUMNS of a bee's start and not
 *  START_CLEAR_ROWS above it, in words. */
export function pestsBesideAStart(round: RoundDefinition): string[] {
  const parsed = parseRound(round)
  const found: string[] = []
  for (const enemy of parsed.enemies) {
    for (const start of parsed.starts) {
      if (Math.abs(enemy.col - start.col) < START_CLEAR_COLUMNS && start.row - enemy.row < START_CLEAR_ROWS) {
        found.push(`${round.id}: ${enemy.kind} at ${enemy.col},${enemy.row} beside the start at ${start.col},${start.row}`)
      }
    }
  }
  return found
}

/** Spiders that do not start right under a block, where their silk hangs from. */
export function unhungSpiders(round: RoundDefinition): string[] {
  const parsed = parseRound(round)
  return parsed.enemies
    .filter(enemy => enemy.kind === 'spider')
    .filter(spider => {
      const above = parsed.cells[spider.row - 2]
      return !above || (above[spider.col] === 'air' && above[spider.col + 1] === 'air')
    })
    .map(spider => `${round.id}: spider at ${spider.col},${spider.row}`)
}
