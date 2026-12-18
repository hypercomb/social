// games/bubble/parts/pack-checks.test.ts
//
// The pack specs' describe blocks: each part of a pack is checked by the
// content checks, the played checks and the float home, under the name an
// agent runs alone (`-t "<world> <part>"`). A part not drawn yet is skipped
// with that word. The boss rooms are also played (two wandering bees, a
// scripted hitter, and the soaks at Hard and Extreme), and so are the mazes
// (the route bot, at Normal and Hard, and a random walker). Not a test
// itself: vitest collects only *.spec.ts.

import { describe, expect, it } from 'vitest'
import { bossCanHurt, createBoss, damageBoss, updateBoss } from '../engine/boss.js'
import { updateBubbles } from '../engine/bubbles.js'
import { trapHoldAt } from '../engine/campaign-plan.js'
import { updateChasers } from '../engine/chaser.js'
import {
  BOSS_DEFEAT_SCORE_OF, BOSS_PRIZE_OF, DIFFICULTY, HOLD_MIDDLE, HOLD_REACH, LETTER_CHAIN, MAZE_TURN_SHARE, MID_BOSS_HEALTH_SHARE, STEP, TILE,
} from '../engine/constants.js'
import { updateEnemies } from '../engine/enemies.js'
import { resolveInteractions } from '../engine/interactions.js'
import { updateItems } from '../engine/items.js'
import { createMaze, updateMaze } from '../engine/maze.js'
import { inputForDirection, walkerHex } from '../engine/maze-geometry.js'
import { createPlayer, placePlayerAtStart, updatePlayer } from '../engine/player.js'
import { updateFloods, updateProjectiles } from '../engine/projectiles.js'
import { Random } from '../engine/random.js'
import type { BossState, Difficulty, KeepsakeSetRow, MazeState, PlayerInput, PlayerSlot, PlayerState, World } from '../engine/types.js'
import { IDLE_INPUT } from '../engine/types.js'
import { updateWeather } from '../engine/weather.js'
import { createWorld, escapeTimeOf } from '../engine/world.js'
import { checkClimb as playClimb } from '../rounds/climb-play.test.js'
import { HEX_DIRECTIONS, MAZE_PATH_MAX_SHARE, mazeHexAt, mazeRoom, mazeShortestPath } from '../rounds/maze-format.js'
import { checkPlayed, secondsToGather, type PlayedAllowance } from '../rounds/played.test.js'
import { WORLD_IDS, parseRound, type RoundDefinition, type WorldId } from '../rounds/round-format.js'
import { STANDARD_SECTION } from './built-in.js'
import {
  CLIMB_ROWS, checkBossRoom, checkFixed, checkKeepsakeSet, checkLadder, checkMazeSource, checkPools, checkShop, checkTasks, insideWalls,
  isReused, repeatedMaps,
} from './content-check.js'
import type { BossRoomSource, MazeSource, OfferRow, TaskRow, WorldPackSource } from './parts-format.js'

/** What a part's describe block says when it has nothing yet. */
export const NOT_DRAWN = 'not drawn yet'

/** A round's float home at its default hold: how many of its pests fit, and
 *  the most that share one gathering point. */
export interface FloatHome {
  readonly id: string
  readonly hold: number
  readonly pests: number
  readonly shared: number
  readonly seconds: readonly number[]
  /** Each pest's gathering point, as `col,row` (the round's `gathers` entry, or `gather`). */
  readonly points: readonly string[]
}

/** Float every pest home from its middle at its start; a pest fits when its
 *  seconds are at most hold × its escape time − HOLD_REACH. */
export function floatHome(round: RoundDefinition, hold: number): FloatHome {
  const parsed = parseRound(round)
  const byPoint = new Map<number, number>()
  const seconds: number[] = []
  const points: string[] = []
  const gathers = round.gathers?.length ? round.gathers : [round.gather]
  for (const enemy of parsed.enemies) {
    // A pest's marker is the cell of its feet; its middle is half a row above.
    const float = secondsToGather(round, (enemy.col + 1) * TILE, (enemy.row - 0.5) * TILE)
    seconds.push(Math.round(float.seconds * 10) / 10)
    const point = gathers[float.point] ?? round.gather
    points.push(`${point.col},${point.row}`)
    if (float.seconds <= hold * escapeTimeOf(enemy.kind) - HOLD_REACH) byPoint.set(float.point, (byPoint.get(float.point) ?? 0) + 1)
  }
  return { id: round.id, hold, pests: parsed.enemies.length, shared: Math.max(0, ...byPoint.values()), seconds, points }
}

/** Does this float home meet the rule: at least min(LETTER_CHAIN, pests) share a point? */
export const floatsHome = (float: FloatHome): boolean => float.shared >= Math.min(LETTER_CHAIN, float.pests)

/** The float home rule over rounds at a hold; a reused wave 1 map that fails
 *  is listed in `exempt`, never counted as a fault. */
export function floatHomeFaults(rounds: readonly RoundDefinition[], hold: number): { faults: string[]; exempt: FloatHome[] } {
  const faults: string[] = []
  const exempt: FloatHome[] = []
  if (hold < HOLD_MIDDLE) return { faults, exempt }
  for (const round of rounds) {
    const float = floatHome(round, hold)
    if (floatsHome(float)) continue
    if (isReused(round)) exempt.push(float)
    else faults.push(`${round.id}: ${float.shared} pests float home together at hold ${hold}; it needs ${Math.min(LETTER_CHAIN, float.pests)} (points ${float.points.join(' / ')}; seconds ${float.seconds.join(', ')})`)
  }
  return { faults, exempt }
}

const worldIndexOf = (world: string): number => WORLD_IDS.indexOf(world as WorldId)
const holdAt = (world: string, slot: number): number => trapHoldAt(worldIndexOf(world), slot, STANDARD_SECTION)

/** A part's test, or its skip when nothing is drawn. */
const drawnOr = (drawn: boolean, title: string, run: () => void): void => {
  if (drawn) it(title, run)
  else it.skip(NOT_DRAWN, () => undefined)
}

/** A world pack's pool faults that belong to one tier's block: its own
 *  rounds' faults (a map drawn twice is named by its later id, so a pool
 *  round repeating a fixed, bonus or gem map lands here), its pool's size, and
 *  every fault of the world's pools as a whole (the pad share). */
export function tierFaults(world: WorldId, pack: WorldPackSource, tier: 'easy' | 'hard'): string[] {
  const other = tier === 'easy' ? 'hard' : 'easy'
  const all = [
    ...checkPools(world, pack.easy, pack.hard),
    ...repeatedMaps([...Object.values(pack.fixed), ...pack.bonus, ...(pack.gem ? [pack.gem] : []), ...pack.easy, ...pack.hard]),
  ].filter((fault, index, faults) => faults.indexOf(fault) === index)
  return all.filter(fault => pack[tier].some(round => fault.startsWith(`${round.id}:`))
    || (fault.startsWith(`${world}:`) && !fault.includes(`${other} pool`)))
}

/** The describe blocks of one world pack: fixed, easy and hard. */
export function describeWorldPack(world: WorldId, pack: WorldPackSource, allow: Readonly<Record<string, PlayedAllowance>> = {}): void {
  const fixed = Object.values(pack.fixed)
  describe(`${world} fixed`, () => {
    drawnOr(fixed.length > 0, 'keeps the fixed slots\' rules', () => expect(checkFixed(world, pack)).toEqual([]))
    drawnOr(fixed.length > 0, 'pests float home before they wake', () => {
      const faults = Object.entries(pack.fixed).flatMap(([slot, round]) => floatHomeFaults([round], holdAt(world, Number(slot))).faults)
      expect(faults).toEqual([])
    })
    drawnOr(fixed.length > 0, 'slot 5 sends stinger bubbles', () => expect(pack.fixed[5]?.special).toBe('stinger'))
    for (const slot of Object.keys(CLIMB_ROWS).map(Number)) {
      const climb = pack.fixed[slot]
      drawnOr(Boolean(climb), `slot ${slot} is a goal climb the bot finishes`, () => expect(playClimb(climb)).toEqual([]))
    }
    // A climb is played by checkClimb; checkPlayed takes the one-screen slots.
    const screens = Object.entries(pack.fixed).filter(([slot]) => CLIMB_ROWS[Number(slot)] === undefined).map(([, round]) => round)
    if (screens.length) checkPlayed(screens, { bubbles: 'gathers', allow })
  })
  for (const tier of ['easy', 'hard'] as const) {
    const rounds = pack[tier]
    describe(`${world} ${tier}`, () => {
      drawnOr(rounds.length > 0, `keeps the ${tier} pool's rules`, () => {
        expect(tierFaults(world, pack, tier)).toEqual([])
      })
      drawnOr(rounds.length > 0, 'pests float home before they wake', () => {
        expect(floatHomeFaults(rounds, holdAt(world, STANDARD_SECTION[tier][0])).faults).toEqual([])
      })
      if (rounds.length) checkPlayed(rounds, { bubbles: 'gathers', allow })
    })
  }
  if (pack.ladder) {
    describe(`${world} ladder`, () => it('climbs as the world\'s place grows it', () => expect(checkLadder(pack.ladder!, worldIndexOf(world))).toEqual([])))
  }
}

// ── boss rooms in play ──────────────────────────────────────────────────

/** Seconds of a boss-room soak, and the seeds and laps the Normal soak plays. */
export const SOAK_SECONDS = 40
export const SOAK_SEEDS: readonly number[] = Object.freeze([1, 2])
export const SOAK_LAPS: readonly number[] = Object.freeze([1, 3])
/** The longest a scripted hitter may take to beat a boss. */
const HITTER_SECONDS = 180
/** The hitter lands a hit this often while the boss can be hurt. */
const HITTER_EVERY = 0.5

/** A boss room in play: its world, its two bees at their starts with every
 *  key up, and its boss (its row's health; a wanderer at its share). */
export function bossRoomWorld(
  source: BossRoomSource, options: { lap?: number; seed?: number; difficulty?: Difficulty; wandering?: boolean } = {},
): { world: World; players: PlayerState[]; boss: BossState } {
  const players = [createPlayer(0), createPlayer(1)]
  const index = Math.max(0, WORLD_IDS.indexOf(source.world as WorldId))
  const world = createWorld({
    index, definition: source.room, lap: options.lap ?? 1, seed: options.seed ?? 1, players, difficulty: options.difficulty ?? 'normal',
  })
  for (const player of players) {
    placePlayerAtStart(world, player)
    player.heldJump = false
    player.heldBlow = false
  }
  const boss = createBoss(world, { health: source.health ?? null, wandering: options.wandering ?? false })
  return { world, players, boss }
}

/** What a boss's defeat gave: the points each bee was paid, and the treats it left. */
export interface BossPayout {
  readonly paid: readonly number[]
  readonly prizes: readonly string[]
}

/** One step of a boss room, every system in the game's order, then the
 *  touches. Returns the defeat's payout when the boss was beaten in this
 *  step (null otherwise). */
export function stepBossRoom(world: World, players: readonly PlayerState[], inputs: readonly PlayerInput[]): BossPayout | null {
  world.time += STEP
  world.playTime += STEP
  for (const player of players) updatePlayer(world, player, inputs[player.slot] ?? IDLE_INPUT, STEP)
  updateBubbles(world, STEP)
  updateEnemies(world, STEP)
  const was = world.boss?.defeated ?? true
  const before = players.map(player => player.score)
  const items = new Set(world.items)
  if (world.boss) updateBoss(world, STEP)
  const paid = !was && world.boss?.defeated
    ? {
      paid: players.map((player, slot) => player.score - before[slot]),
      prizes: world.items.filter(item => !items.has(item) && item.treat !== null).map(item => item.treat as string),
    }
    : null
  updateProjectiles(world, STEP)
  updateFloods(world, STEP)
  updateItems(world, STEP)
  updateChasers(world, STEP)
  updateWeather(world, STEP)
  resolveInteractions(world)
  world.events.length = 0
  return paid
}

/** A wandering bee: it picks a way, a jump and a blow at random, and holds
 *  them for a while. */
function wanderer(random: Random): () => PlayerInput {
  let intent: PlayerInput = IDLE_INPUT
  let left = 0
  let frame = 0
  return () => {
    if (left-- <= 0) {
      const way = random.integer(0, 2)
      intent = { ...IDLE_INPUT, left: way === 0, right: way === 2, jump: random.chance(0.4), blow: random.chance(0.5) }
      left = random.integer(10, 60)
    }
    // A held key counts once: let go every other step so a blow or a jump repeats.
    const press = frame++ % 2 === 0
    return { ...intent, jump: intent.jump && press, blow: intent.blow && press }
  }
}

const finite = (...values: readonly number[]): boolean => values.every(Number.isFinite)

/** The boss's numbers, and the bees': what is not finite or out of the walls, in words. */
function roomFaults(world: World, players: readonly PlayerState[], boss: BossState): string[] {
  const faults: string[] = []
  const { body } = boss
  if (!finite(body.x, body.y, body.w, body.h, boss.vx, boss.vy, boss.hp, boss.moveTime, boss.cooldown, boss.phaseTime)) faults.push('its numbers are not finite')
  if (boss.parts.some(part => !finite(part.x, part.y)) || boss.trail.some(point => !finite(point.x, point.y))) faults.push('a part is not finite')
  if (boss.strike && !finite(boss.strike.x, boss.strike.w)) faults.push('its strike is not finite')
  if (!boss.defeated && boss.phase !== 'entering' && !insideWalls(body)) faults.push(`it is outside the walls (x ${body.x.toFixed(1)})`)
  for (const player of players) if (!finite(player.body.x, player.body.y, player.vx, player.vy, player.score)) faults.push(`bee ${player.slot + 1}'s numbers are not finite`)
  if (world.projectiles.some(projectile => !finite(projectile.body.x, projectile.body.y, projectile.vx, projectile.vy))) faults.push('a shot is not finite')
  return faults
}

/** What may change a soak's room after each step, in the soak and while the
 *  boss is beaten: a spec forces a fault through it. */
export type SoakTamper = (world: World, boss: BossState) => void

/** Two wandering bees in the room for SOAK_SECONDS on this lap, seed and
 *  level, keeping every number finite and the boss inside the walls; then
 *  the boss is beaten, and no enemy stinger or web outlives it. Its faults,
 *  each naming the room, the level, the lap and the seed (none: it passes). */
export function bossSoak(
  source: BossRoomSource, options: { lap: number; seed: number; difficulty?: Difficulty; tamper?: SoakTamper },
): string[] {
  const difficulty = options.difficulty ?? 'normal'
  const { world, players, boss } = bossRoomWorld(source, { lap: options.lap, seed: options.seed, difficulty })
  const random = new Random(options.seed * 7919 + options.lap)
  const bees = players.map(() => wanderer(random))
  const where = `${source.room.id} at ${difficulty}, lap ${options.lap}, seed ${options.seed}`
  for (let step = 0; step * STEP < SOAK_SECONDS; step++) {
    for (const player of players) player.lives = Math.max(player.lives, 3)
    stepBossRoom(world, players, bees.map(bee => bee()))
    options.tamper?.(world, boss)
    const faults = roomFaults(world, players, boss)
    if (faults.length) return faults.map(fault => `${where}: ${fault} at ${world.playTime.toFixed(2)} s`)
  }
  for (let guard = 0; !boss.defeated && guard * STEP < HITTER_SECONDS; guard++) {
    if (bossCanHurt(boss)) damageBoss(world, -1, boss.body.x + boss.body.w / 2, boss.body.y + boss.body.h / 2)
    stepBossRoom(world, players, [IDLE_INPUT, IDLE_INPUT])
    options.tamper?.(world, boss)
  }
  if (!boss.defeated) return [`${where}: the boss is never beaten`]
  const outlive = world.projectiles.filter(projectile => projectile.kind === 'stinger' || projectile.kind === 'web')
  return outlive.length ? [`${where}: ${outlive.length} enemy stingers or webs outlive the boss`] : []
}

/** A scripted hitter: both bees stay at their starts unhurt while bee 1 lands
 *  a hit every HITTER_EVERY seconds the boss can be hurt. It beats the boss
 *  as a closer and as a wanderer at Normal, and each defeat pays both bees
 *  BOSS_DEFEAT_SCORE_OF its kind (a wanderer MID_BOSS_HEALTH_SHARE of it)
 *  and leaves its prize (a wanderer a golden comb). */
export function bossHitter(source: BossRoomSource, tamper?: SoakTamper): string[] {
  const faults: string[] = []
  for (const wandering of [false, true]) {
    const { world, players, boss } = bossRoomWorld(source, { wandering })
    const as = `${source.room.id} as ${wandering ? 'a wanderer' : 'the closer'}`
    let payout: BossPayout | null = null
    let wait = 0
    for (let step = 0; !boss.defeated && step * STEP < HITTER_SECONDS; step++) {
      for (const player of players) player.invulnerable = HITTER_SECONDS
      wait -= STEP
      if (wait <= 0 && bossCanHurt(boss)) {
        damageBoss(world, players[0].slot as PlayerSlot, boss.body.x + boss.body.w / 2, boss.body.y + boss.body.h / 2)
        wait = HITTER_EVERY
      }
      tamper?.(world, boss)
      payout = stepBossRoom(world, players, [IDLE_INPUT, IDLE_INPUT]) ?? payout
    }
    if (!boss.defeated || !payout) { faults.push(`${as}: the hitter never beats it`); continue }
    const points = Math.round(BOSS_DEFEAT_SCORE_OF[boss.kind] * (wandering ? MID_BOSS_HEALTH_SHARE : 1))
    if (payout.paid.some(score => score !== points)) faults.push(`${as}: the defeat pays ${payout.paid.join(' and ')}; it pays ${points} each`)
    const prize = wandering ? 'golden-comb' : BOSS_PRIZE_OF[boss.kind]
    if (payout.prizes.join(' ') !== prize) faults.push(`${as}: the defeat leaves ${payout.prizes.join(', ') || 'nothing'}; it leaves one ${prize}`)
  }
  return faults
}

/** The boss rooms' describe blocks, one per world: the room's rules, two
 *  wandering bees on 2 seeds × laps 1 and 3, the hitter, and the soaks at
 *  Hard and Extreme (lap 3, the first seed). */
export function describeBossRooms(rooms: readonly BossRoomSource[]): void {
  for (const world of WORLD_IDS) {
    const room = rooms.find(entry => entry.world === world)
    describe(`${world} boss`, () => {
      drawnOr(Boolean(room), 'keeps the boss room\'s rules', () => expect(checkBossRoom(room!)).toEqual([]))
      drawnOr(Boolean(room), `two wandering bees for ${SOAK_SECONDS} s on 2 seeds × laps 1 and 3 keep it finite and inside the walls`, () => {
        expect(SOAK_SEEDS.flatMap(seed => SOAK_LAPS.flatMap(lap => bossSoak(room!, { lap, seed })))).toEqual([])
      })
      drawnOr(Boolean(room), 'a scripted hitter beats it as closer and as wanderer, paid and prized by kind', () => expect(bossHitter(room!)).toEqual([]))
      drawnOr(Boolean(room), 'at Hard: the soak on lap 3 keeps it inside the walls, and no stinger outlives it', () => {
        expect(bossSoak(room!, { lap: 3, seed: SOAK_SEEDS[0], difficulty: 'hard' })).toEqual([])
      })
      drawnOr(Boolean(room), 'at Extreme: the soak on lap 3 keeps it inside the walls, and no stinger or web outlives it', () => {
        expect(bossSoak(room!, { lap: 3, seed: SOAK_SEEDS[0], difficulty: 'extreme' })).toEqual([])
      })
    })
  }
}

// ── mazes in play ───────────────────────────────────────────────────────

/** A maze in play on a lap at a level, its one bee on the start having let
 *  go of the keys it came in with. */
export function mazeWorld(source: MazeSource, options: { lap?: number; seed?: number; difficulty?: Difficulty } = {}): { world: World; player: PlayerState; maze: MazeState } {
  const player = createPlayer(0)
  const index = Math.max(0, WORLD_IDS.indexOf(source.world as WorldId))
  const world = createWorld({
    index, definition: mazeRoom(source.maze), lap: options.lap ?? 1, seed: options.seed ?? 1, players: [player], difficulty: options.difficulty ?? 'normal',
  })
  placePlayerAtStart(world, player)
  player.heldJump = false
  player.heldBlow = false
  const maze = createMaze(world)
  updateMaze(world, [IDLE_INPUT], STEP)
  return { world, player, maze }
}

/** The route bot: it presses the shortest route (the way of the step under
 *  way; late in it, or in a door, the next way, so it is queued). Its frames
 *  to the treasure, or null when it never gets there. */
function routeFrames(world: World, maze: MazeState): number | null {
  const path = mazeShortestPath(maze.parsed)
  if (!path) return null
  const route = path.route
  const walker = maze.walkers[0]
  let started = 0
  let frames = 0
  while (!maze.done && frames * STEP < maze.total + 1) {
    const moving = walker.col !== walker.toCol || walker.row !== walker.toRow
    const early = moving && walker.progress < MAZE_TURN_SHARE
    world.events.length = 0
    updateMaze(world, [inputForDirection(early ? route[started - 1] : route[Math.min(started, route.length - 1)])], STEP)
    frames += 1
    if ((walker.col !== walker.toCol || walker.row !== walker.toRow) && walker.progress === 0) started += 1
  }
  return maze.finder === 0 ? frames : null
}

/** The route bot on laps 1 and 3 at Normal: it finds the treasure within
 *  MAZE_PATH_MAX_SHARE of the clock, 0 to 3 frames after the shortest path's seconds. */
export function mazeRouteFaults(source: MazeSource): string[] {
  const faults: string[] = []
  for (const lap of SOAK_LAPS) {
    const { world, maze } = mazeWorld(source, { lap })
    const path = mazeShortestPath(maze.parsed)
    const frames = routeFrames(world, maze)
    const where = `${source.maze.id} on lap ${lap}`
    if (!path || frames === null) { faults.push(`${where}: the route bot never finds the treasure`); continue }
    if (frames * STEP > MAZE_PATH_MAX_SHARE * maze.total) faults.push(`${where}: the route bot takes ${(frames * STEP).toFixed(2)} s, over ${MAZE_PATH_MAX_SHARE} of the clock`)
    const slack = frames - Math.round(path.seconds / STEP)
    if (slack < 0 || slack > 3) faults.push(`${where}: the route bot takes ${frames} frames; the shortest path's seconds are ${Math.round(path.seconds / STEP)} frames`)
  }
  return faults
}

/** The route bot in a maze world made at 'hard' on lap 1: that world's clock
 *  is the maze's times the level's mazeClock (asserted once, never
 *  multiplied again), and the bot finds the treasure inside it. */
export function mazeHardFaults(source: MazeSource): string[] {
  const { world, maze } = mazeWorld(source, { lap: 1, difficulty: 'hard' })
  const faults: string[] = []
  const want = source.maze.clock * DIFFICULTY.hard.mazeClock
  if (maze.total !== want) faults.push(`${source.maze.id} at hard: its clock is ${maze.total}; it is ${want}`)
  if (routeFrames(world, maze) === null) faults.push(`${source.maze.id} at hard: the route bot never finds the treasure inside ${maze.total} s`)
  return faults
}

/** Frames a random walker plays. */
const WALKER_FRAMES = 1800

/** A random walker on a seed: it taps random ways, and it never leaves the
 *  map (every hex it is on or going to is a hex of the maze) or changes a life. */
export function mazeWalkerFaults(source: MazeSource, seed: number, tamper?: (world: World, maze: MazeState) => void): string[] {
  const { world, player, maze } = mazeWorld(source, { seed })
  const random = new Random(seed)
  const lives = player.lives
  const walker = maze.walkers[0]
  for (let frame = 0; frame < WALKER_FRAMES; frame++) {
    const input = random.chance(0.3) ? inputForDirection(HEX_DIRECTIONS[random.integer(0, HEX_DIRECTIONS.length - 1)]) : IDLE_INPUT
    world.events.length = 0
    updateMaze(world, [input], STEP)
    tamper?.(world, maze)
    const at = walkerHex(walker)
    for (const hex of [at, { col: walker.toCol, row: walker.toRow }]) {
      if (mazeHexAt(maze.parsed, hex) === 'none') return [`${source.maze.id}, seed ${seed}: the walker left the map at ${hex.col},${hex.row} on frame ${frame}`]
    }
    if (!finite(player.body.x, player.body.y)) return [`${source.maze.id}, seed ${seed}: the bee's numbers are not finite on frame ${frame}`]
    if (player.lives !== lives) return [`${source.maze.id}, seed ${seed}: a life changed on frame ${frame}`]
  }
  return []
}

/** The mazes' describe blocks, one per world: the maze's rules, the route
 *  bot on laps 1 and 3 and at Hard, and a random walker on 2 seeds. */
export function describeMazes(mazes: readonly MazeSource[]): void {
  for (const world of WORLD_IDS) {
    const maze = mazes.find(entry => entry.world === world)
    describe(`${world} maze`, () => {
      drawnOr(Boolean(maze), 'keeps the maze\'s rules', () => expect(checkMazeSource(maze!)).toEqual([]))
      drawnOr(Boolean(maze), 'the route bot finds the treasure on laps 1 and 3 within 0 to 3 frames of its seconds', () => expect(mazeRouteFaults(maze!)).toEqual([]))
      drawnOr(Boolean(maze), 'at Hard: the route bot finds the treasure inside that world\'s own clock', () => expect(mazeHardFaults(maze!)).toEqual([]))
      drawnOr(Boolean(maze), 'a random walker on 2 seeds never leaves the map or changes a life', () => {
        expect(SOAK_SEEDS.flatMap(seed => mazeWalkerFaults(maze!, seed))).toEqual([])
      })
    })
  }
}

/** The keepsake sets' describe blocks, one per world. */
export function describeKeepsakes(sets: readonly { world: string; set: KeepsakeSetRow }[]): void {
  for (const world of WORLD_IDS) {
    const set = sets.find(entry => entry.world === world)
    describe(`${world} keepsakes`, () => drawnOr(Boolean(set), 'are the world\'s three, each named', () => expect(checkKeepsakeSet(set!.set)).toEqual([])))
  }
}

/** The shared rows' describe blocks: the tasks and the shop. */
export function describeShared(tasks: readonly TaskRow[], offers: readonly OfferRow[]): void {
  describe('shared tasks', () => drawnOr(tasks.length > 0, 'keep the task rules', () => expect(checkTasks(tasks, null)).toEqual([])))
  describe('shared shop', () => drawnOr(offers.length > 0, 'sell every item at its price', () => expect(checkShop(offers)).toEqual([])))
}
