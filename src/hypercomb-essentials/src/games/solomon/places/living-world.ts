// games/solomon/places/living-world.ts
//
// THE WORLD THAT KEEPS MOVING. A walked world is no longer a set of things
// that open once and sit there: it has a clock, weather, people with a temper
// and an aim who walk their day across the world and into the worlds inside
// it, places that grow through stages, finds that fill again, and secrets
// that open only when what they ask for holds.
//
// Everything here is CONTENT READ AS DATA. Four families, each a member left
// in a pool of meaning (parts/living-members.ts) and picked up by whichever
// world it names:
//
//   - a PERSON: who they are, what they want, and the stops of their day;
//   - a SECRET: where it is, what it asks for, who hints at it and when;
//   - a STAGE: one step of a place's growth, what it asks for and what it adds;
//   - a FIND: what a chest holds the next time, once something has changed.
//
// Nothing is kept that can be worked out. Where a person stands is a pure
// function of the clock; a place's stage is the steps whose needs hold; a
// secret found and a rumour heard are things the traveller KNOWS, so they
// travel between worlds with everything else known. This file has no DOM and
// no storage, and knows no world by name.

import { isWalkableTerrain, islandTerrainAt, type Island } from './island.js'
import type { TreasureKind } from './look-words.js'
import type { StoryWhen } from './story-when.js'

// ── the clock ───────────────────────────────────────────────────────────────

/** One hour of the world, in seconds of play. */
export const HOUR_SECONDS = 30
export const DAY_HOURS = 24
export const DAY_SECONDS = HOUR_SECONDS * DAY_HOURS
/** A new traveller arrives in the morning. */
export const CLOCK_START = 8 * HOUR_SECONDS

export const DAY_PHASES = ['dawn', 'day', 'dusk', 'night'] as const
export type DayPhase = typeof DAY_PHASES[number]
export const WEATHERS = ['clear', 'mist', 'rain'] as const
export type Weather = typeof WEATHERS[number]

const DAWN_HOUR = 5, DAY_HOUR = 7, DUSK_HOUR = 18, NIGHT_HOUR = 20
/** Weather holds for this many hours at a time. */
const WEATHER_HOURS = 3
/** The first hours of a journey are always clear. */
const FIRST_CLEAR_HOURS = 14
const MIST_FROM = 0.62, RAIN_FROM = 0.84

function mix(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12
  return (h >>> 0) / 0x100000000
}

export function phaseAt(hour: number): DayPhase {
  if (hour >= DAWN_HOUR && hour < DAY_HOUR) return 'dawn'
  if (hour >= DAY_HOUR && hour < DUSK_HOUR) return 'day'
  if (hour >= DUSK_HOUR && hour < NIGHT_HOUR) return 'dusk'
  return 'night'
}

/** The one clock every world of a journey reads. Seconds of play since the
 *  journey began; a world never keeps a time of its own. */
export class LivingClock {
  seconds = CLOCK_START
  advance(dt: number): void { if (Number.isFinite(dt) && dt > 0) this.seconds += dt }
  reset(seconds: unknown = CLOCK_START): void {
    this.seconds = typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0 ? seconds : CLOCK_START
  }
  /** 0 ≤ hour < 24, with its fraction. */
  get hour(): number { return (this.seconds % DAY_SECONDS) / HOUR_SECONDS }
  /** Whole days since the journey began. */
  get day(): number { return Math.floor(this.seconds / DAY_SECONDS) }
  get phase(): DayPhase { return phaseAt(this.hour) }
  get weather(): Weather {
    if (this.seconds - CLOCK_START < FIRST_CLEAR_HOURS * HOUR_SECONDS) return 'clear'
    const roll = mix(this.day + 11, Math.floor(this.hour / WEATHER_HOURS) + 3)
    return roll < MIST_FROM ? 'clear' : roll < RAIN_FROM ? 'mist' : 'rain'
  }
  /** How dark it is, 0 (noon) to 1 (deep night), eased across dawn and dusk. */
  get dark(): number {
    const hour = this.hour
    if (hour >= DAY_HOUR && hour < DUSK_HOUR) return 0
    if (hour >= DUSK_HOUR && hour < NIGHT_HOUR) return (hour - DUSK_HOUR) / (NIGHT_HOUR - DUSK_HOUR)
    if (hour >= DAWN_HOUR && hour < DAY_HOUR) return 1 - (hour - DAWN_HOUR) / (DAY_HOUR - DAWN_HOUR)
    return 1
  }
}

// ── the four families ───────────────────────────────────────────────────────

/** What something asks of the world before it happens. Every need in a list
 *  must hold. Data, never code. */
export type LivingNeed =
  | { readonly phase: readonly DayPhase[] }
  | { readonly weather: readonly Weather[] }
  /** A rumour heard: `<secret id>.<hint number>`. It holds once that secret is found, too. */
  | { readonly heard: string }
  /** A secret found, in any world. */
  | { readonly secret: string }
  /** A place grown at least this far: `<world>/<place>`. */
  | { readonly stage: string; readonly min: number }
  /** Whole days since the journey began. */
  | { readonly days: number }
  | { readonly story: StoryWhen }
  /** Asked of a search only: seconds stood still on the spot. */
  | { readonly still: number }
  /** Asked of a search only: this person (`<world>/<resident>`) is beside the spot. */
  | { readonly beside: string }
  /** Asked of a search only: these spots walked in order, without the needs' phase ending or the world being left for an hour. */
  | { readonly trail: readonly (readonly [number, number])[] }

export const ACTIVITIES = [
  'idle', 'walking', 'fishing', 'hunting', 'foraging', 'trading', 'mending', 'smithing', 'stargazing', 'patrolling',
  'gardening', 'carving', 'lamplighting', 'sleeping', 'sketching', 'digging', 'singing', 'watching', 'herding', 'praying',
] as const
export type Activity = typeof ACTIVITIES[number]

/** One stop of a person's day: from this hour they make for this spot, and do this there. */
export interface LivingStop {
  readonly hour: number
  readonly world: string
  readonly x: number
  readonly y: number
  readonly doing: Activity
  /** What they say about it, when asked there. */
  readonly says?: string
  /** Coming from another world: where they leave that one, and where they appear in this one. */
  readonly via?: readonly [number, number]
  readonly from?: readonly [number, number]
}

/** Someone with a day of their own. `who` is `<world>/<resident>`: a resident
 *  the world already has, or a newcomer this member brings. */
export interface LivingPerson {
  readonly id: string
  readonly who: string
  readonly name: string
  readonly role: string
  readonly color: string
  /** Their temper, in a few words. */
  readonly temper: string
  /** What they are after. */
  readonly wants: string
  /** What a newcomer says; a resident the world already has keeps their own lines too. */
  readonly lines: readonly string[]
  readonly stops: readonly LivingStop[]
}

export const SECRET_VERBS = ['search', 'dig', 'fish', 'listen', 'wait', 'call'] as const
export type SecretVerb = typeof SECRET_VERBS[number]
export type SecretTier = 1 | 2 | 3 | 4

/** Something a person lets slip, to whoever asks them while its needs hold. */
export interface LivingHint {
  /** `<world>/<resident>`. */
  readonly by: string
  readonly text: string
  readonly needs: readonly LivingNeed[]
}

export interface LivingSecret {
  readonly id: string
  readonly world: string
  readonly name: string
  /** 1 a local will point at it; 2 it wants the right hour or the right day;
   *  3 it wants something learned in another world; 4 it wants all of that at once. */
  readonly tier: SecretTier
  readonly x: number
  readonly y: number
  readonly reach: number
  readonly verb: SecretVerb
  readonly needs: readonly LivingNeed[]
  readonly hints: readonly LivingHint[]
  /** Said on the spot to someone who has heard of it, while a need is unmet. */
  readonly close: string
  readonly found: { readonly words: string; readonly items: readonly { readonly kind: TreasureKind; readonly name: string }[] }
  /** What people say once it is found. */
  readonly gossip: string
}

export const PROP_LOOKS = [
  'stall', 'lantern-post', 'banner', 'boat', 'well', 'bonfire', 'statue', 'flower-bed', 'crates', 'scaffold',
  'fish-rack', 'tent', 'standing-stone', 'cart', 'bell', 'beehive', 'signal-fire', 'bench',
] as const
export type PropLook = typeof PROP_LOOKS[number]
/** The most props one world stands up at once, however many its stages ask for. */
export const PROPS_MAX = 96
export interface LivingProp { readonly look: PropLook; readonly x: number; readonly y: number }

/** One step of a place's growth. A place stands at the highest step reached
 *  with every step below it. */
export interface LivingStage {
  readonly id: string
  readonly world: string
  /** A town of the world, or any word of the member's own. */
  readonly place: string
  readonly step: number
  readonly name: string
  readonly needs: readonly LivingNeed[]
  /** Said once, when it arrives. */
  readonly arrives: string
  readonly props: readonly LivingProp[]
  /** What people say from then on. */
  readonly lines: readonly { readonly by: string; readonly text: string }[]
}

/** What a chest holds the next time. A chest fills again, step by step, each
 *  time the next find's needs hold and the one before it has been taken. */
export interface LivingFind {
  readonly id: string
  readonly world: string
  readonly cache: string
  readonly step: number
  readonly needs: readonly LivingNeed[]
  readonly name: string
  readonly lore: string
  readonly items: readonly { readonly kind: TreasureKind; readonly name: string }[]
}

export interface LivingContent {
  readonly persons: readonly LivingPerson[]
  readonly secrets: readonly LivingSecret[]
  readonly stages: readonly LivingStage[]
  readonly finds: readonly LivingFind[]
}
export const EMPTY_LIVING: LivingContent = Object.freeze({ persons: [], secrets: [], stages: [], finds: [] })

/** What a secret is known as once found, and a rumour once heard. */
export const secretKey = (id: string): string => `secret:${id}`
export const rumourKey = (secret: string, hint: number): string => `rumour:${secret}.${hint}`

// ── walking a world ─────────────────────────────────────────────────────────

/** Cells a person covers in a second of play. */
export const PERSON_SPEED = 2.6
/** Someone bound for another world is gone from this one after this long, and there after it. */
export const CROSSING_SECONDS = HOUR_SECONDS
/** How far a stop may be moved to stand on ground. */
const SNAP_RADIUS = 8
const STEP_COST: Readonly<Record<string, number>> = { path: 1, plaza: 1, bridge: 1, grass: 1.7, sand: 2, hill: 2.6, rubble: 2, rune: 2, stone: 2 }

export interface LivingRoute {
  /** x0, y0, x1, y1, … cell centres. */
  readonly points: Float32Array
  /** The distance walked on reaching each point. */
  readonly along: Float32Array
  readonly length: number
}

/** Routes over one world's ground, found once and kept. */
export class LivingGround {
  readonly island: Island
  readonly #blocked: ReadonlySet<number>
  readonly #routes = new Map<string, LivingRoute>()
  readonly #snaps = new Map<string, { x: number; y: number }>()
  constructor(island: Island, blocked: Iterable<readonly [number, number]> = []) {
    this.island = island
    this.#blocked = new Set([...blocked].map(([col, row]) => row * island.cols + col))
  }

  walkable(col: number, row: number): boolean {
    const { cols, rows } = this.island
    if (col < 0 || row < 0 || col >= cols || row >= rows) return false
    return isWalkableTerrain(islandTerrainAt(this.island, col, row)) && !this.#blocked.has(row * cols + col)
  }

  /** The nearest cell centre that can be stood on, or the point itself when there is none near. */
  snap(x: number, y: number): { x: number; y: number } {
    const key = `${x},${y}`
    let spot = this.#snaps.get(key)
    if (!spot) this.#snaps.set(key, spot = this.#snap(x, y))
    return spot
  }

  #snap(x: number, y: number): { x: number; y: number } {
    const col = Math.floor(x), row = Math.floor(y)
    let best: { x: number; y: number } | null = null, bestDistance = Infinity
    for (let dy = -SNAP_RADIUS; dy <= SNAP_RADIUS; dy++) for (let dx = -SNAP_RADIUS; dx <= SNAP_RADIUS; dx++) {
      if (!this.walkable(col + dx, row + dy)) continue
      const cx = col + dx + 0.5, cy = row + dy + 0.5
      const distance = Math.hypot(cx - x, cy - y)
      if (distance < bestDistance) { best = { x: cx, y: cy }; bestDistance = distance }
    }
    return best ?? { x, y }
  }

  /** The way from one spot to another, keeping to roads where it can. A
   *  spot that cannot be reached is simply stood on. */
  route(fromX: number, fromY: number, toX: number, toY: number): LivingRoute {
    const from = this.snap(fromX, fromY), to = this.snap(toX, toY)
    const key = `${from.x},${from.y}>${to.x},${to.y}`
    let route = this.#routes.get(key)
    if (!route) this.#routes.set(key, route = this.#find(from, to))
    return route
  }

  #find(from: { x: number; y: number }, to: { x: number; y: number }): LivingRoute {
    const { cols, rows } = this.island
    const start = Math.floor(from.y) * cols + Math.floor(from.x), goal = Math.floor(to.y) * cols + Math.floor(to.x)
    const cells: number[] = []
    if (start !== goal && this.walkable(Math.floor(from.x), Math.floor(from.y)) && this.walkable(Math.floor(to.x), Math.floor(to.y))) {
      // Whole doubles: a cost rounded on the way into the table would look
      // like an improvement every time it was worked out again.
      const cost = new Float64Array(cols * rows).fill(Infinity)
      const came = new Int32Array(cols * rows).fill(-1)
      const done = new Uint8Array(cols * rows)
      const heap: number[] = [], priority = new Float64Array(cols * rows)
      const goalCol = goal % cols, goalRow = (goal - goalCol) / cols
      const push = (cell: number, value: number): void => {
        priority[cell] = value
        let at = heap.push(cell) - 1
        while (at > 0) {
          const parent = (at - 1) >> 1
          if (priority[heap[parent]!]! <= value) break
          heap[at] = heap[parent]!; at = parent
        }
        heap[at] = cell
      }
      const pop = (): number => {
        const top = heap[0]!, last = heap.pop()!
        if (heap.length) {
          let at = 0
          const value = priority[last]!
          for (;;) {
            let child = at * 2 + 1
            if (child >= heap.length) break
            if (child + 1 < heap.length && priority[heap[child + 1]!]! < priority[heap[child]!]!) child++
            if (priority[heap[child]!]! >= value) break
            heap[at] = heap[child]!; at = child
          }
          heap[at] = last
        }
        return top
      }
      cost[start] = 0
      push(start, 0)
      let reached = false
      while (heap.length) {
        const cell = pop()
        if (cell === goal) { reached = true; break }
        if (done[cell]) continue
        done[cell] = 1
        const col = cell % cols, row = (cell - col) / cols
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nc = col + dx, nr = row + dy
          if (!this.walkable(nc, nr)) continue
          const next = nr * cols + nc
          const stepped = cost[cell]! + (STEP_COST[islandTerrainAt(this.island, nc, nr)] ?? 2)
          if (stepped >= cost[next]!) continue
          cost[next] = stepped
          came[next] = cell
          push(next, stepped + Math.abs(nc - goalCol) + Math.abs(nr - goalRow))
        }
      }
      if (reached) for (let cell = goal; cell !== -1; cell = came[cell]!) cells.push(cell)
      cells.reverse()
    }
    if (!cells.length) cells.push(goal)
    const points = new Float32Array(cells.length * 2), along = new Float32Array(cells.length)
    let length = 0
    cells.forEach((cell, index) => {
      const col = cell % cols
      points[index * 2] = col + 0.5
      points[index * 2 + 1] = (cell - col) / cols + 0.5
      if (index) length += Math.hypot(points[index * 2]! - points[index * 2 - 2]!, points[index * 2 + 1]! - points[index * 2 - 1]!)
      along[index] = length
    })
    return { points, along, length }
  }
}

export type LivingFacing = 'up' | 'down' | 'left' | 'right'
/** Where a route has you after walking this far along it. */
export function routePoint(route: LivingRoute, walked: number): { x: number; y: number; facing: LivingFacing; arrived: boolean } {
  const last = route.along.length - 1
  if (walked >= route.length || last <= 0) {
    const lx = route.points[last * 2]!, ly = route.points[last * 2 + 1]!
    const px = last > 0 ? route.points[last * 2 - 2]! : lx, py = last > 0 ? route.points[last * 2 - 1]! : ly
    return { x: lx, y: ly, facing: facingOf(lx - px, ly - py), arrived: true }
  }
  let low = 0, high = last
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (route.along[middle]! <= walked) low = middle; else high = middle
  }
  const ax = route.points[low * 2]!, ay = route.points[low * 2 + 1]!, bx = route.points[high * 2]!, by = route.points[high * 2 + 1]!
  const span = route.along[high]! - route.along[low]! || 1
  const share = Math.max(0, Math.min(1, (walked - route.along[low]!) / span))
  return { x: ax + (bx - ax) * share, y: ay + (by - ay) * share, facing: facingOf(bx - ax, by - ay), arrived: false }
}
function facingOf(dx: number, dy: number): LivingFacing {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right'
  return dy < 0 ? 'up' : 'down'
}

// ── one world, alive ────────────────────────────────────────────────────────

/** What the living world asks of whoever holds the traveller's facts. */
export interface LivingFacts {
  knows(id: string): boolean
  holds(when: StoryWhen): boolean
}

/** Where someone is right now, in this world. */
export interface LivingPresence {
  /** `<world>/<resident>`. */
  readonly who: string
  readonly person: LivingPerson
  readonly here: boolean
  readonly x: number
  readonly y: number
  readonly facing: LivingFacing
  readonly doing: Activity
  readonly says: string
}

export type SearchOutcome =
  | { readonly kind: 'found'; readonly secret: LivingSecret }
  /** On the spot of something heard of, with a need unmet. */
  | { readonly kind: 'close'; readonly secret: LivingSecret }
  | { readonly kind: 'nothing' }

export interface LivingStanding { readonly place: string; readonly step: number; readonly stage: LivingStage | null }

interface LivingSearch { readonly secret: string; readonly still: number; readonly x: number; readonly y: number }
/** How far every growing place has come, worked out once for a whole question and only when a need asks. */
type Steps = () => ReadonlyMap<string, number>

const BESIDE_REACH = 5
const TRAIL_REACH = 1.6
const normalHour = (hour: number): number => ((hour % DAY_HOURS) + DAY_HOURS) % DAY_HOURS

/** The members of one world, read against the clock and the traveller's facts. */
export class LivingWorld {
  readonly world: string
  readonly clock: LivingClock
  readonly ground: LivingGround
  readonly #facts: LivingFacts
  #content: LivingContent = EMPTY_LIVING
  #persons: LivingPerson[] = []
  #secrets: LivingSecret[] = []
  #stages = new Map<string, LivingStage[]>()
  #finds = new Map<string, LivingFind[]>()
  /** How far along each trail the traveller is, by secret. */
  readonly #trail = new Map<string, number>()
  /** The clock when the trails were last walked. */
  #tracked = 0

  constructor(world: string, ground: LivingGround, clock: LivingClock, facts: LivingFacts, content: LivingContent = EMPTY_LIVING) {
    this.world = world
    this.ground = ground
    this.clock = clock
    this.#facts = facts
    this.setContent(content)
  }

  get content(): LivingContent { return this.#content }

  /** Where someone stands when it is not where the clock has them: held by a
   *  talk, or walking back from one. Set by whoever moves people; null means
   *  the clock's place. A `beside` need asks this first, so it agrees with
   *  what is drawn. */
  standing: ((who: string) => { readonly x: number; readonly y: number } | null) | null = null

  /** Takes a new member set: what a gather admitted. Nothing known is lost. */
  setContent(content: LivingContent): void {
    this.#content = content
    this.#persons = content.persons.filter(person => person.stops.length > 0 && person.stops.some(stop => stop.world === this.world))
      .map(person => ({ ...person, stops: [...person.stops].sort((a, b) => a.hour - b.hour) }))
    this.#secrets = content.secrets.filter(secret => secret.world === this.world)
    this.#stages = new Map()
    for (const stage of content.stages) {
      const key = `${stage.world}/${stage.place}`
      const list = this.#stages.get(key) ?? []
      list.push(stage)
      this.#stages.set(key, list)
    }
    for (const list of this.#stages.values()) list.sort((a, b) => a.step - b.step || (a.id < b.id ? -1 : 1))
    this.#finds = new Map()
    for (const find of content.finds) {
      if (find.world !== this.world) continue
      const list = this.#finds.get(find.cache) ?? []
      list.push(find)
      this.#finds.set(find.cache, list)
    }
    for (const list of this.#finds.values()) list.sort((a, b) => a.step - b.step || (a.id < b.id ? -1 : 1))
  }

  /** Everyone who is ever in this world, whether or not they are here now. */
  get persons(): readonly LivingPerson[] { return this.#persons }
  get secrets(): readonly LivingSecret[] { return this.#secrets }

  // ── people ──────────────────────────────────────────────────────────────

  /** Where a person is at this moment. Away in another world: `here` is false.
   *  Someone with further to go than walking allows hurries, and arrives as
   *  the next stop's hour begins: the next leg starts where this one ends, so
   *  nobody ever jumps. */
  presence(person: LivingPerson): LivingPresence {
    const stops = person.stops
    const hour = this.clock.hour
    let at = stops.length - 1
    for (let index = 0; index < stops.length; index++) if (stops[index]!.hour <= hour) at = index
    const stop = stops[at]!, before = stops[(at - 1 + stops.length) % stops.length]!
    const next = stops[(at + 1) % stops.length]!
    const elapsed = normalHour(hour - stop.hour) * HOUR_SECONDS, time = normalHour(next.hour - stop.hour) * HOUR_SECONDS
    const away = (doing: Activity = 'walking'): LivingPresence => ({ who: person.who, person, here: false, x: stop.x, y: stop.y, facing: 'down', doing, says: '' })
    const walk = (fromX: number, fromY: number, toX: number, toY: number, seconds: number, within: number, arriving: boolean): LivingPresence => {
      const route = this.ground.route(fromX, fromY, toX, toY)
      const speed = within > 0 ? Math.max(PERSON_SPEED, route.length / within) : PERSON_SPEED
      const point = routePoint(route, Math.max(0, seconds) * speed)
      const settled = point.arrived && arriving
      return { who: person.who, person, here: true, x: point.x, y: point.y, facing: point.facing, doing: settled ? stop.doing : 'walking', says: settled ? stop.says ?? '' : '' }
    }
    // One stop only, or the same spot: they are simply there.
    if (stops.length === 1) return stop.world === this.world ? walk(stop.x, stop.y, stop.x, stop.y, 0, 0, true) : away(stop.doing)
    if (before.world === stop.world) {
      if (stop.world !== this.world) return away()
      return walk(before.x, before.y, stop.x, stop.y, elapsed, time, true)
    }
    // Crossing between worlds: out of one by `via`, into the other at `from`.
    // A stop too short for a whole crossing is shared between the two halves.
    const crossing = Math.min(CROSSING_SECONDS, time / 2)
    if (before.world === this.world) {
      if (elapsed >= crossing) return away()
      const via = stop.via ?? [before.x, before.y]
      const route = this.ground.route(before.x, before.y, via[0], via[1])
      return elapsed * PERSON_SPEED >= route.length ? away() : walk(before.x, before.y, via[0], via[1], elapsed, crossing, false)
    }
    if (stop.world === this.world) {
      if (elapsed < crossing) return away()
      const from = stop.from ?? [stop.x, stop.y]
      return walk(from[0], from[1], stop.x, stop.y, elapsed - crossing, time - crossing, true)
    }
    return away()
  }

  presences(): LivingPresence[] { return this.#persons.map(person => this.presence(person)) }
  person(who: string): LivingPerson | undefined { return this.#persons.find(person => person.who === who) }

  // ── needs ───────────────────────────────────────────────────────────────

  /** Whether every need holds. `search` carries what only a search can answer. */
  holds(needs: readonly LivingNeed[], search?: LivingSearch): boolean { return this.#every(needs, search, this.#asked()) }

  #every(needs: readonly LivingNeed[], search: LivingSearch | undefined, steps: Steps): boolean {
    return needs.every(need => this.#holds(need, search, steps))
  }

  #holds(need: LivingNeed, search: LivingSearch | undefined, steps: Steps): boolean {
    if ('phase' in need) return need.phase.includes(this.clock.phase)
    if ('weather' in need) return need.weather.includes(this.clock.weather)
    // Nobody speaks of a secret once it is found, so finding it answers for every rumour of it.
    if ('heard' in need) return this.#facts.knows(`rumour:${need.heard}`) || this.#facts.knows(secretKey(need.heard.split('.')[0]!))
    if ('secret' in need) return this.#facts.knows(secretKey(need.secret))
    if ('stage' in need) return (steps().get(need.stage) ?? 0) >= need.min
    if ('days' in need) return this.clock.day >= need.days
    if ('story' in need) return this.#facts.holds(need.story)
    if ('still' in need) return !!search && search.still >= need.still
    if ('beside' in need) {
      if (!search) return false
      const person = this.person(need.beside)
      if (!person) return false
      const drawn = this.standing?.(need.beside) ?? null
      if (drawn) return Math.hypot(drawn.x - search.x, drawn.y - search.y) <= BESIDE_REACH
      const at = this.presence(person)
      return at.here && Math.hypot(at.x - search.x, at.y - search.y) <= BESIDE_REACH
    }
    if ('trail' in need) return !!search && this.#walked(search.secret) >= need.trail.length
    return false
  }

  // ── places that grow ────────────────────────────────────────────────────

  /** One question's own view of the standings: worked out at most once, and only if a need asks. */
  #asked(): Steps {
    let steps: ReadonlyMap<string, number> | undefined
    return () => steps ??= this.#steps()
  }

  /** How far every place has grown. Each pass looks at a place once, against
   *  the steps confirmed so far, and passes repeat while anything still grows.
   *  Places that ask for each other therefore end, the same in any order. */
  #steps(): ReadonlyMap<string, number> {
    const steps = new Map<string, number>()
    const sofar: Steps = () => steps
    let waiting = [...this.#stages]
    for (let grew = true; grew;) {
      grew = false
      waiting = waiting.filter(([key, stages]) => {
        for (const stage of stages) {
          const step = steps.get(key) ?? 0
          if (stage.step <= step) continue
          if (stage.step !== step + 1) return false
          // Another place may still grow and answer a stage need. Nothing else changes while we look.
          if (!this.#every(stage.needs.filter(need => 'stage' in need), undefined, sofar)) return true
          if (!this.#every(stage.needs.filter(need => !('stage' in need)), undefined, sofar)) return false
          steps.set(key, stage.step)
          grew = true
        }
        return false
      })
    }
    return steps
  }

  /** How far a place has grown: `<world>/<place>`. */
  step(key: string): number { return this.#steps().get(key) ?? 0 }

  /** Every growing place of this world, and where it stands. */
  standings(): LivingStanding[] {
    const out: LivingStanding[] = [], steps = this.#steps()
    for (const [key, stages] of this.#stages) {
      if (!key.startsWith(`${this.world}/`)) continue
      const step = steps.get(key) ?? 0
      out.push({ place: key.slice(this.world.length + 1), step, stage: stages.find(stage => stage.step === step) ?? null })
    }
    return out
  }

  /** Every stage this world has reached, lowest first. */
  reached(): LivingStage[] {
    const out: LivingStage[] = [], steps = this.#steps()
    for (const [key, stages] of this.#stages) {
      if (!key.startsWith(`${this.world}/`)) continue
      const step = steps.get(key) ?? 0
      const seen = new Set<number>()
      for (const stage of stages) if (stage.step <= step && !seen.has(stage.step)) { seen.add(stage.step); out.push(stage) }
    }
    return out
  }

  /** What stands on the ground: the first PROPS_MAX, in the order reached() gives. */
  props(): LivingProp[] { return this.reached().flatMap(stage => stage.props).slice(0, PROPS_MAX) }

  // ── what people say ─────────────────────────────────────────────────────

  /** The rumours someone would let slip right now: each `{ key, text }`. */
  rumours(who: string): { readonly key: string; readonly text: string; readonly secret: LivingSecret }[] {
    const out: { key: string; text: string; secret: LivingSecret }[] = [], steps = this.#asked()
    for (const secret of this.#content.secrets) {
      if (this.#facts.knows(secretKey(secret.id))) continue
      secret.hints.forEach((hint, index) => {
        if (hint.by === who && this.#every(hint.needs, undefined, steps)) out.push({ key: rumourKey(secret.id, index), text: hint.text, secret })
      })
    }
    return out
  }

  /** What people of this world say about a secret someone found here. Each
   *  secret is told by two of its world's people, always the same two, and
   *  never by someone who hinted at it or whom the gossip is about. */
  gossip(who: string, everyone: readonly string[]): { readonly key: string; readonly text: string }[] {
    const out: { key: string; text: string }[] = []
    const nameOf = (id: string): string => this.#content.persons.find(person => person.who === id)?.name
      ?? id.slice(id.indexOf('/') + 1).replace(/(^|-)([a-z])/g, (_, gap: string, letter: string) => (gap && ' ') + letter.toUpperCase())
    for (const secret of this.#secrets) {
      if (!secret.gossip || !this.#facts.knows(secretKey(secret.id))) continue
      const tellers = everyone.filter(id => id && !secret.hints.some(hint => hint.by === id) && !secret.gossip.includes(nameOf(id)))
      if (!tellers.includes(who)) continue
      let hash = 0
      for (const char of secret.id) hash = (hash * 31 + char.charCodeAt(0)) | 0
      const first = Math.abs(hash) % tellers.length, second = (first + 1 + Math.abs(hash >> 4) % Math.max(1, tellers.length - 1)) % tellers.length
      if (tellers[first] === who || tellers[second] === who) out.push({ key: `gossip:${secret.id}`, text: secret.gossip })
    }
    return out
  }

  /** What a reached stage gave someone to say. Keyed by the stage's seat: two members may share an id, never a seat. */
  stageLines(who: string): { readonly key: string; readonly text: string }[] {
    return this.reached().flatMap(stage => stage.lines.map((line, index) => ({ line, key: `stage:${stage.world}/${stage.place}#${stage.step}:${index}` })))
      .filter(({ line }) => line.by === who).map(({ line, key }) => ({ key, text: line.text }))
  }

  // ── secrets ─────────────────────────────────────────────────────────────

  found(secret: LivingSecret): boolean { return this.#facts.knows(secretKey(secret.id)) }
  /** Whether the traveller has heard anything of it. */
  rumoured(secret: LivingSecret): boolean { return secret.hints.some((_, index) => this.#facts.knows(rumourKey(secret.id, index))) }

  /** Walks the trails: called as the traveller moves. A trail is lost when
   *  the hour its secret asks for ends, or when this world went unwalked for
   *  more than an hour, since that end may have come and gone meanwhile. */
  track(x: number, y: number): void {
    if (this.#stale()) this.#trail.clear()
    this.#tracked = this.clock.seconds
    for (const secret of this.#secrets) {
      const trail = secret.needs.find((need): need is { trail: readonly (readonly [number, number])[] } => 'trail' in need)
      if (!trail) continue
      const timed = secret.needs.filter(need => 'phase' in need || 'weather' in need)
      if (!this.holds(timed)) { this.#trail.delete(secret.id); continue }
      const done = this.#trail.get(secret.id) ?? 0
      const next = trail.trail[done]
      if (next && Math.hypot(x - next[0], y - next[1]) <= TRAIL_REACH) this.#trail.set(secret.id, done + 1)
    }
  }
  #stale(): boolean { return this.clock.seconds - this.#tracked > HOUR_SECONDS }
  #walked(secret: string): number { return this.#stale() ? 0 : this.#trail.get(secret) ?? 0 }
  trailProgress(secret: LivingSecret): number { return this.#walked(secret.id) }

  /** Looks for whatever is hidden where the traveller stands. */
  search(x: number, y: number, still: number): SearchOutcome {
    let close: LivingSecret | null = null
    const steps = this.#asked()
    for (const secret of this.#secrets) {
      if (this.found(secret) || Math.hypot(x - secret.x, y - secret.y) > secret.reach) continue
      // Nothing anyone speaks of is stumbled on: a secret with rumours gives
      // itself up only to someone who has heard one of them.
      const heard = secret.hints.length === 0 || this.rumoured(secret)
      if (heard && this.#every(secret.needs, { secret: secret.id, still, x, y }, steps)) return { kind: 'found', secret }
      if (this.rumoured(secret)) close ??= secret
    }
    return close ? { kind: 'close', secret: close } : { kind: 'nothing' }
  }

  /** A heard-of secret whose every need but the search itself holds now: worth a glint. Never a tier 3 or 4. */
  glints(): LivingSecret[] {
    const steps = this.#asked()
    return this.#secrets.filter(secret => secret.tier <= 2 && !this.found(secret) && this.rumoured(secret)
      && this.#every(secret.needs.filter(need => !('still' in need) && !('beside' in need) && !('trail' in need)), undefined, steps))
  }

  // ── chests that fill again ──────────────────────────────────────────────

  /** What a chest holds now: the first find not yet taken whose needs hold
   *  and whose earlier finds were all taken. `taken` answers by find id. */
  find(cache: string, opened: boolean, taken: (id: string) => boolean): LivingFind | null {
    if (!opened) return null
    for (const find of this.#finds.get(cache) ?? []) {
      if (taken(find.id)) continue
      return this.holds(find.needs) ? find : null
    }
    return null
  }
}
