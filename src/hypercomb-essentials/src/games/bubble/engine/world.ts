// games/bubble/engine/world.ts
//
// ONE ROUND IN PLAY, AS DATA. createWorld lays a round out (its blocks, its
// generator, its timers) with the given bees and nothing else: the game
// (game.ts) puts the pests, the boss and the bonus drops in, because those
// systems sit above this file. The helpers below are the only way a system
// emits an event, numbers a new thing, or counts a pop chain.

import type { ClimbLayout, EnemyKind, GridPoint, RoundDefinition, RoundKind } from '../rounds/round-format.js'
import { HOLD_RANGE_MAX, isTreatRoom, parseRound, ROUND_ROWS, specialKindOf } from '../rounds/round-format.js'
import type { PlannedPassive } from './campaign-plan.js'
import {
  BONUS_TIME, CHASER_DELAY, CLIMB_HURRY_PER_BAND, COMPASS_DELAY, DIFFICULTY, ESCAPE_TIME, GEM_ROOM_TIME,
  GIANT_HORNET_ESCAPE_TIME, GUST_EVERY, HOLD_MOST, HURRY_BASE, HURRY_FLOOR, HURRY_MAX, HURRY_PER_ENEMY, HUSHBELL_DELAY,
  ITEM_SIZE, LAP_HURRY_STEP, LETTER_EVERY, PASSIVE_TRAP_HOLDS, PERK_STAGES, RAIN_EVERY, RANGE_STOP_OF, RANGE_STOPS,
  REED_DELAY, REED_LONG_OF, SPECIAL_EVERY, STIR_NAP_FLOOR, STIR_NAP_OF, TIDE_CLEAR_ROWS, TILE, WING_TIME_OF, WORLD_HEIGHT,
} from './constants.js'
import { Random } from './random.js'
import { Terrain } from './terrain.js'
import type {
  Box, ClimbState, Difficulty, EnemyState, GameEvent, ItemState, PerkKind, PlannedItem, PlayerSlot, PlayerState, RunState,
  StagedPerk, World,
} from './types.js'
import { isStagedPerk, newRun } from './types.js'

export interface WorldOptions {
  /** The round's place in the campaign. */
  readonly index: number
  readonly definition: RoundDefinition
  /** 1 on the first time through the campaign. */
  readonly lap: number
  /** Seeds this round's generator. */
  readonly seed: number
  /** The bees, carried over from the round before. The game places them. */
  readonly players: PlayerState[]
  /** Would a dandelion here carry the bees ahead? Only the game knows the
   *  campaign; a round laid out on its own allows it. */
  readonly warpAllowed?: boolean
  /** The run this round belongs to; a round laid out on its own gets a new one. */
  readonly run?: RunState
  /** The plan's growable items; absent or null: POWER_UP_WEIGHTS. */
  readonly growable?: readonly PlannedItem[] | null
  readonly difficulty?: Difficulty
  /** The plan's trap hold for this round; a round's own `hold` wins over it. */
  readonly trapHold?: number
  /** A passive the plan dealt to this round, waiting to grow. */
  readonly passive?: PlannedPassive | null
  /** A waggle compass the plan dealt to this round. */
  readonly compass?: PlannedItem | null
  /** A reed pipe the plan dealt to this round. */
  readonly reed?: PlannedItem | null
}

/** Is this a goal climb: a tall normal round with a goal? */
function isGoalClimb(definition: RoundDefinition): boolean {
  return definition.kind === 'normal' && definition.goal !== undefined && definition.map.length > ROUND_ROWS
}

/** Seconds of play before a round hurries: the round's own `hurry`, or
 *  HURRY_BASE plus HURRY_PER_ENEMY a pest (at most HURRY_MAX); a goal climb's
 *  is CLIMB_HURRY_PER_BAND a screen. Each lap after the first hurries
 *  LAP_HURRY_STEP sooner, times the level's hurry, never below HURRY_FLOOR of
 *  it. Treat rooms (bonus and gem) and the boss never hurry. */
export function hurryTime(definition: RoundDefinition, enemyCount: number, lap: number, difficulty: Difficulty = 'normal'): number {
  if (definition.kind !== 'normal') return Infinity
  const climbBase = CLIMB_HURRY_PER_BAND * Math.ceil(definition.map.length / ROUND_ROWS)
  const base = definition.hurry ?? (isGoalClimb(definition) ? climbBase : Math.min(HURRY_MAX, HURRY_BASE + HURRY_PER_ENEMY * enemyCount))
  const factor = Math.max(HURRY_FLOOR, (1 - LAP_HURRY_STEP * Math.max(0, lap - 1)) * DIFFICULTY[difficulty].hurry)
  return base * factor
}

/** Seconds between a round's special bubbles at this level. */
export function specialEvery(difficulty: Difficulty = 'normal'): number {
  return SPECIAL_EVERY * DIFFICULTY[difficulty].specialWait
}

/** A round's own hold when it is a number from 1 to HOLD_RANGE_MAX, else the plan's, else 1. */
function trapHoldFor(definition: RoundDefinition, planned: number | undefined): number {
  const own = definition.hold
  if (typeof own === 'number' && Number.isFinite(own) && own >= 1 && own <= HOLD_RANGE_MAX) return own
  return planned ?? 1
}

/** An actor box filling a cell. */
function cellBox(point: GridPoint): Box {
  return { x: point.col * TILE, y: point.row * TILE, w: TILE, h: TILE }
}

/** A goal climb's state at its start: every key and lever waiting, every
 *  gate shut, the tide under the floor, the jelly at its cell. */
function createClimb(layout: ClimbLayout, rows: number): ClimbState {
  const bands = Math.ceil(rows / ROUND_ROWS)
  const jar = layout.jar
  return {
    goal: layout.goal,
    door: cellBox(layout.door),
    doorOpen: layout.goal !== 'keys',
    keys: layout.keys.map(cellBox),
    keysTaken: layout.keys.map(() => false),
    levers: layout.levers.map(cellBox),
    leversPulled: layout.levers.map(() => false),
    bandsOpen: Array.from({ length: bands }, () => false),
    bandOpenedAt: Array.from({ length: bands }, () => null),
    tide: rows * TILE,
    jar: jar
      ? {
        body: { x: (jar.col + 0.5) * TILE - ITEM_SIZE / 2, y: (jar.row + 1) * TILE - ITEM_SIZE, w: ITEM_SIZE, h: ITEM_SIZE },
        vy: 0,
        holder: -1,
        droppedBy: -1,
        home: false,
      }
      : null,
    footholds: [null, null],
    entered: -1,
    tideWarned: false,
  }
}

/** Seconds a treat room's clock runs: a gem room's is shorter than a bonus room's. */
export function treatRoomTime(kind: RoundKind): number {
  return kind === 'gem' ? GEM_ROOM_TIME : BONUS_TIME
}

export function createWorld(options: WorldOptions): World {
  const round = parseRound(options.definition)
  const difficulty = options.difficulty ?? 'normal'
  const at = hurryTime(options.definition, round.enemies.length, options.lap, difficulty)
  const kind = options.definition.kind
  const normal = kind === 'normal'
  const passive = options.passive ?? null
  const compass = options.compass ?? null
  const reed = options.reed ?? null
  return {
    index: options.index,
    definition: options.definition,
    round,
    terrain: Terrain.of(round),
    lap: options.lap,
    random: new Random(options.seed),
    viewTop: 0,
    weather: {
      kind: options.definition.weather ?? null,
      gust: 'calm',
      gustTime: GUST_EVERY,
      direction: 1,
      rainTimer: RAIN_EVERY,
      drops: [],
    },
    players: options.players,
    enemies: [],
    bubbles: [],
    projectiles: [],
    floods: [],
    items: [],
    chasers: [],
    boss: null,
    time: 0,
    playTime: 0,
    hurry: { at, triggered: false, nextChaser: at + CHASER_DELAY },
    bonus: isTreatRoom(kind)
      ? { timer: treatRoomTime(kind), total: round.treats.length, collected: 0 }
      : null,
    letterTimer: normal ? LETTER_EVERY : Infinity,
    specialTimer: normal && options.definition.special ? specialEvery(difficulty) * DIFFICULTY[difficulty].specialFirst : Infinity,
    powerUpDone: !normal,
    chains: new Map(),
    nextChainId: 1,
    nextId: 1,
    warpAllowed: options.warpAllowed ?? true,
    warp: 0,
    wordComplete: false,
    stir: 0,
    run: options.run ?? newRun(),
    keepsake: null,
    mazeGate: null,
    maze: null,
    task: null,
    ladder: null,
    growths: [],
    growable: options.growable ?? null,
    difficulty,
    trapHold: trapHoldFor(options.definition, options.trapHold),
    passiveDue: passive
      ? { kind: passive.kind, row: passive.item.id, rounds: passive.rounds, at: HUSHBELL_DELAY, pushed: false }
      : null,
    compassDue: compass ? { row: compass.id, at: COMPASS_DELAY, pushed: false } : null,
    specialRiseX: null,
    reedDue: reed ? { row: reed.id, at: REED_DELAY, pushed: false } : null,
    climb: normal && round.climb && round.cells.length > ROUND_ROWS ? createClimb(round.climb, round.cells.length) : null,
    flourish: null,
    flourishOut: 0,
    flourishHolds: true,
    topTrophyFlourished: false,
    swarms: [],
    charm: null,
    events: [],
  }
}

/** Record that something happened this step, for the sound and the art. */
export function emitEvent(world: World, event: GameEvent): void {
  world.events.push(event)
}

/** A fresh id for a bubble, pest, item, projectile, flood or puff of smoke. */
export function nextEntityId(world: World): number {
  return world.nextId++
}

/** Open a new pop chain and return its id (never 0). */
export function startChain(world: World): number {
  const id = world.nextChainId++
  world.chains.set(id, 0)
  return id
}

/** Count one more defeat in a chain and return its place in it: 1 for the
 *  first. Chain 0 (no chain) is always a chain of one. */
export function countChainDefeat(world: World, chainId: number): number {
  if (chainId <= 0) return 1
  const place = (world.chains.get(chainId) ?? 0) + 1
  world.chains.set(chainId, place)
  return place
}

/** The bee in a slot, if it is in the game. */
export function playerInSlot(world: World, slot: number): PlayerState | undefined {
  return world.players.find(player => player.slot === slot)
}

/** Does the bee hold this perk with its switch on? */
export function perkOn(player: PlayerState, perk: PerkKind): boolean {
  return player.powers[perk] && player.settings.switches[perk]
}

/** The bottom of the part of the round on screen, in world units. */
export function viewBottom(world: World): number {
  return Math.min(world.terrain.height, world.viewTop + WORLD_HEIGHT)
}

/** Seconds a pest of this kind stays trapped at a plain hold, at this level. */
export function escapeTimeOf(kind: EnemyKind, difficulty: Difficulty = 'normal'): number {
  return (kind === 'giant-hornet' ? GIANT_HORNET_ESCAPE_TIME : ESCAPE_TIME) * DIFFICULTY[difficulty].escape
}

/** What the held passives multiply a trap hold by: the product of
 *  PASSIVE_TRAP_HOLDS over run.passives; 1 with none, or with no run. */
export function passiveTrapHold(run: RunState | null | undefined): number {
  let hold = 1
  for (const passive of run?.passives ?? []) hold *= PASSIVE_TRAP_HOLDS[passive.kind]
  return hold
}

/** The hold a pest trapped now gets: the round's, times the passives',
 *  never past HOLD_MOST. */
export function trapHoldNow(world: World): number {
  return Math.min(HOLD_MOST, world.trapHold * passiveTrapHold(world.run))
}

/** Seconds a pest of this kind naps in the bubble that traps it now, with
 *  `hold`: its escapeTimeOf at the level times the hold, cut by the stir of
 *  the moment (STIR_NAP_OF) and never below STIR_NAP_FLOOR. Made once, at
 *  the trap: a pest trapped while the round is stirred keeps its short nap. */
export function trapTimeOf(world: World, kind: EnemyKind, hold: number = trapHoldNow(world)): number {
  const time = escapeTimeOf(kind, world.difficulty) * hold
  return world.stir > 0 ? Math.max(STIR_NAP_FLOOR, time * STIR_NAP_OF[world.stir]) : time
}

/** Seconds a plain pest (any kind but the giant hornet) sleeps if trapped now. */
export function plainTrapTime(world: World): number {
  return trapTimeOf(world, 'ant')
}

/** When a warning that comes `at` seconds into a plain pest's ESCAPE_TIME comes
 *  for a pest that breaks out after `escape`: the same share of a shorter
 *  hold, but the same seconds before the end of a longer one. */
export function escapeWarningAt(at: number, escape: number): number {
  return Math.max((at * escape) / ESCAPE_TIME, escape - (ESCAPE_TIME - at))
}

/** A perk's stage now: 0 when it is not held or switched off. */
export function perkStageOf(player: PlayerState, perk: StagedPerk): number {
  return perkOn(player, perk) ? player.perkStages[perk] : 0
}

/** The farthest range a bee may use now: Long while it holds the reed pipe switched on, else Normal. */
export function rangeUnlockedOf(player: PlayerState): number {
  return perkOn(player, 'reed-pipe') ? RANGE_STOPS - 1 : 0
}

/** The range a bee's shots use now: its chosen stop, held to what is unlocked. */
export function rangeStopOf(player: PlayerState): number {
  return Math.min(player.rangeStop, rangeUnlockedOf(player))
}

/** The range's factor on the plain shot: the stop's, with Long lengthened by the reed's stage. */
export function rangeFactorOf(player: PlayerState): number {
  const stop = rangeStopOf(player)
  return stop === RANGE_STOPS - 1 ? REED_LONG_OF[perkStageOf(player, 'reed-pipe')] : RANGE_STOP_OF[stop]
}

/** Can a bee's stinger, a spark or a flood still beat this pest? 'active' or 'stunned'. */
export function pestSweepable(enemy: EnemyState): boolean {
  return enemy.phase === 'active' || enemy.phase === 'stunned'
}

/** Can the compass aim at this pest? Sweepable, or asleep in a bubble. */
export function pestAimable(enemy: EnemyState): boolean {
  return pestSweepable(enemy) || enemy.phase === 'trapped'
}

/** Does this room send up stinger bubbles? Specials rise only in normal rooms. */
export function hasStingerStream(world: World): boolean {
  return world.definition.kind === 'normal' && specialKindOf(world.definition.special) === 'stinger'
}

/** A normal round that is won: its clear, or its last pest still falling; in
 *  a goal climb, a bee has entered the door. */
export function roundIsWon(world: World): boolean {
  if (world.definition.kind !== 'normal') return false
  return world.climb ? world.climb.entered >= 0 : world.enemies.every(enemy => enemy.phase === 'defeated')
}

/** The stage a pickup of this item would raise a playing bee's perk to: the
 *  highest next stage among the bees holding it below PERK_STAGES. 0 for any
 *  other item, and in a won round. */
export function wouldStageOf(world: World, item: ItemState): number {
  const power = item.power
  if (item.kind !== 'power' || power === null || !isStagedPerk(power) || roundIsWon(world)) return 0
  let stage = 0
  for (const player of world.players) {
    if (player.phase !== 'playing' || !player.powers[power]) continue
    const now = player.perkStages[power]
    if (now < PERK_STAGES) stage = Math.max(stage, now + 1)
  }
  return stage
}

/** Grant a fresh Wings tank at the stage of this pickup or purchase. */
export function giveWings(player: PlayerState): void {
  player.powers.wings = true
  player.wing = 1
  player.wingCapacity = WING_TIME_OF[player.perkStages.wings]
}

/** Does the bee in this slot carry a goal climb's royal jelly? */
export function holdsJar(world: World, slot: PlayerSlot): boolean {
  return world.climb?.jar?.holder === slot
}

/** Where a bee in a goal climb comes back to life, as its feet's point: the
 *  resting spot nearest its last foothold that is not within TIDE_CLEAR_ROWS
 *  above the tide; with no foothold or no such spot, its start. */
export function climbRespawnSpot(world: World, slot: PlayerSlot): { x: number; y: number } {
  const start = world.round.starts[slot]
  const fallback = { x: (start.col + 1) * TILE, y: (start.row + 1) * TILE }
  const climb = world.climb
  const foothold = climb?.footholds[slot]
  if (!climb || !foothold) return fallback
  const highest = climb.tide - TIDE_CLEAR_ROWS * TILE
  let best: { x: number; y: number } | null = null
  let bestGap = Infinity
  for (const spot of world.terrain.restingSpots()) {
    if (spot.y > highest) continue
    const gap = Math.hypot(spot.x - foothold.x, spot.y - foothold.y)
    if (gap < bestGap) { best = spot; bestGap = gap }
  }
  return best ?? fallback
}

/** The multi-shot's price. The highest thistle stage a bee in play holds
 *  switched on, in a normal room; else 0. Boss, bonus and gem rooms are never
 *  stirred (the boss round blows only the level bubble). One bee's thistle
 *  stirs the round for both. */
export function stirStageOf(world: World): number {
  if (world.definition.kind !== 'normal') return 0
  let stage = 0
  for (const player of world.players) {
    if (player.phase === 'playing') stage = Math.max(stage, perkStageOf(player, 'thistle'))
  }
  return stage
}

/** In 'playing', before the bees move: the world takes the stir of the bees
 *  in play, and emits 'stir' when it changes. It ends the step the multi-shot
 *  ends: the thistle lost with a life, switched off, or the bee out. */
export function tendStir(world: World): void {
  const stage = stirStageOf(world)
  if (stage === world.stir) return
  const from = world.stir
  world.stir = stage
  emitEvent(world, { type: 'stir', stage, from })
}
