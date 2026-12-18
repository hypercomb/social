// games/bubble/engine/boss.ts
//
// THE BOSSES. A boss round brings one: the wax moth when it names none, or the
// world boss its `bossKind` names (bossKindOf). Every boss drops in from above
// the screen to its rest, plays once play has begun, and at no health dies,
// falls to the floor and leaves its prize. The full brief is
// src/documentation/bubblebee.md, "The bosses".
//
// THE WAX MOTH flies on the diagonal over everything, bouncing inside the
// screen, faster as it weakens. Every few seconds it stops, shudders (the
// telegraph) and sheds a fan of scales; now and then it sends out a minion
// moth. Its path is kept exactly as wave 1 played it (updateWaxMoth); only
// its waits go through the level (bossWait), which is ×1 at Normal.
//
// A WORLD BOSS plays in one phase, 'active', where its kind's step function
// (boss-ground.ts, boss-air.ts) runs its moves. A world boss rests on the
// ground under the @ (stag beetle, caterpillar, bullfrog, mantis), in the air
// around it (storm cloud, Japanese hornet), or hanging at the lid over it
// (orb spider).
//
// Choices the brief leaves open, settled here:
//   • It enters like a pest: from just above the screen, straight down to
//     its rest, easing out over ENTER_TIME. The wax moth then sets off on the
//     diagonal, downward, toward the screen's middle; a world boss turns
//     'active'. A caterpillar's segments come down with its head.
//   • During the moth's telegraph it stands still; vx and vy keep the
//     diagonal it resumes on.
//   • The moth's storms come sooner as it weakens, in step with its speed:
//     the wait is BOSS_STORM_EVERY × BOSS_SPEED / its speed now.
//   • A minion appears centred on the wax moth, or at the nearest open spot
//     around it when that is inside a solid block; with nowhere open it
//     tries again the next step. With BOSS_MINIONS_MAX alive (not yet
//     defeated), that spawn is skipped.
//   • At its death its minions are defeated in one new chain for no bee
//     (they still land), a bubble holding one lets it go, and every scale is
//     spent. A world boss also spends every stinger and web, its strike ends,
//     and a caterpillar sheds every segment left.
//   • Dying, it falls under gravity (no faster than MAX_FALL_SPEED) through
//     everything to the floor, and leaves its prize under its middle, lifted
//     clear of any solid block. world.boss stays, with `defeated` set.
//   • A boss pays BOSS_DEFEAT_SCORE_OF its kind and leaves BOSS_PRIZE_OF its
//     kind; a wandering boss pays MID_BOSS_HEALTH_SHARE of that and leaves a
//     golden comb.

import type { BossKind, RoundDefinition } from '../rounds/round-format.js'
import { FLOOR_ROW } from '../rounds/round-format.js'
import { bossWait, airRest, groundRest } from './boss-kit.js'
import { stepJapaneseHornet, stepOrbSpider, stepStormCloud } from './boss-air.js'
import { bullfrogFirstWait, layCaterpillar, shedSegment, stepBullfrog, stepCaterpillar, stepMantis, stepStagBeetle } from './boss-ground.js'
import {
  BOSS_BOXES, BOSS_DEFEAT_SCORE_OF, BOSS_DYING_TIME, BOSS_FLASH, BOSS_FLIGHT_FLOOR, BOSS_HEIGHT, BOSS_HIT_INSET,
  BOSS_HIT_SCORE, BOSS_HP_OF, BOSS_HP_PER_LAP, BOSS_MAX_SPEED, BOSS_MINION_REACH, BOSS_MINIONS_MAX, BOSS_PRIZE_OF,
  BOSS_REST_Y, BOSS_SPAWN_EVERY, BOSS_SPEED, BOSS_STORM_EVERY, BOSS_TELEGRAPH, BOSS_WIDTH, DIFFICULTY, ENEMY_HEIGHT,
  ENEMY_WIDTH, ENTER_TIME, GRAVITY, HIT_INSET, ITEM_SIZE, JAPANESE_HORNET_CALL_EVERY, JAPANESE_HORNET_DIVE_EVERY,
  JAPANESE_HORNET_LOWEST, JAPANESE_HORNET_VOLLEY_EVERY, MAX_FALL_SPEED, MID_BOSS_HEALTH_SHARE, STORM_CLOUD_BOLT_EVERY,
  STORM_CLOUD_LOWEST, STORM_CLOUD_PUFF_EVERY, STORM_CLOUD_RAIN_EVERY, TILE, WORLD_BOSS_HP_PER_LAP, WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants.js'
import { createEnemy, defeatEnemy } from './enemies.js'
import { boxCenterX, boxCenterY, clamp } from './geometry.js'
import { spawnTreat } from './items.js'
import { releaseScales } from './projectiles.js'
import { addScore } from './scoring.js'
import type {
  BossAppearance, BossHazard, BossMove, BossState, Box, PlayerSlot, ProjectileKind, World,
} from './types.js'
import { emitEvent, startChain } from './world.js'

/** Where a dying wax moth comes to rest: the top of the floor. */
const REST_FLOOR = FLOOR_ROW * TILE
/** The spacing of the spots tried for a minion. */
const MINION_SEARCH_STEP = TILE / 2
/** Row lookups stay inside a body's own edges. */
const EPSILON = 0.001

/** A world boss's step while active, by kind. */
const BOSS_STEPS: Readonly<Record<Exclude<BossKind, 'wax-moth'>, (world: World, boss: BossState, dt: number) => void>> = {
  'stag-beetle': stepStagBeetle,
  caterpillar: stepCaterpillar,
  bullfrog: stepBullfrog,
  mantis: stepMantis,
  'orb-spider': stepOrbSpider,
  'storm-cloud': stepStormCloud,
  'japanese-hornet': stepJapaneseHornet,
}

/** What each boss does first once it is active. */
const BOSS_FIRST_MOVE: Readonly<Record<BossKind, BossMove>> = {
  'wax-moth': 'fly',
  'stag-beetle': 'walk',
  caterpillar: 'crawl',
  bullfrog: 'wait',
  mantis: 'walk',
  'orb-spider': 'crawl',
  'storm-cloud': 'drift',
  'japanese-hornet': 'fly',
}

/** The shots a dying world boss takes with it (the moth takes only its scales). */
const SPENT_AT_DEATH: readonly ProjectileKind[] = ['scale', 'stinger', 'web']

const easeOut = (t: number): number => {
  const rest = 1 - clamp(t, 0, 1)
  return 1 - rest * rest * rest
}

/** The boss a round brings: its own, or the wax moth when it names none. */
export function bossKindOf(definition: RoundDefinition): BossKind {
  return definition.bossKind ?? 'wax-moth'
}

// ── the wax moth ─────────────────────────────────────────────────────────

/** Where the wax moth rests after entering: centred on the round's @ (the
 *  middle of the upper screen when the round has none), inside its flight bounds. */
function restingBody(world: World): Box {
  const at = world.round.boss
  const centerX = at ? (at.col + 1) * TILE : WORLD_WIDTH / 2
  const centerY = at ? (at.row + 1) * TILE : BOSS_REST_Y
  return {
    x: clamp(centerX - BOSS_WIDTH / 2, TILE, WORLD_WIDTH - TILE - BOSS_WIDTH),
    y: clamp(centerY - BOSS_HEIGHT / 2, 0, BOSS_FLIGHT_FLOOR - BOSS_HEIGHT),
    w: BOSS_WIDTH,
    h: BOSS_HEIGHT,
  }
}

/** Its speed now: BOSS_SPEED at full health, rising to BOSS_MAX_SPEED as its health falls. */
function bossSpeed(boss: BossState): number {
  const hurt = boss.maxHp > 0 ? clamp(1 - boss.hp / boss.maxHp, 0, 1) : 0
  return BOSS_SPEED + (BOSS_MAX_SPEED - BOSS_SPEED) * hurt
}

/** Seconds to its next storm: sooner as it weakens, in step with its speed, at the level's tempo. */
function stormWait(world: World, boss: BossState): number {
  return bossWait(world, (BOSS_STORM_EVERY * BOSS_SPEED) / bossSpeed(boss))
}

/** On the diagonal at its speed, over every block, bouncing off the side
 *  walls, the lid, and a line one tile above the floor. */
function fly(boss: BossState, dt: number): void {
  const pace = bossSpeed(boss) * Math.SQRT1_2
  boss.vx = (boss.vx < 0 ? -1 : 1) * pace
  boss.vy = (boss.vy < 0 ? -1 : 1) * pace
  const body = boss.body
  body.x += boss.vx * dt
  body.y += boss.vy * dt
  const right = WORLD_WIDTH - TILE - body.w
  const low = BOSS_FLIGHT_FLOOR - body.h
  if (body.x < TILE) { body.x = TILE; boss.vx = Math.abs(boss.vx) }
  else if (body.x > right) { body.x = right; boss.vx = -Math.abs(boss.vx) }
  if (body.y < 0) { body.y = 0; boss.vy = Math.abs(boss.vy) }
  else if (body.y > low) { body.y = low; boss.vy = -Math.abs(boss.vy) }
  boss.facing = boss.vx < 0 ? -1 : 1
}

const minionsAlive = (world: World): number =>
  world.enemies.filter(enemy => enemy.minion && enemy.phase !== 'defeated').length

/** Where a minion can appear: the spot nearest the wax moth's centre whose
 *  moth-sized box is on the screen, inside the walls and clear of solid
 *  blocks. Null when there is none. */
function minionSpot(world: World, boss: BossState): { centerX: number; bottom: number } | null {
  const terrain = world.terrain
  const x = boxCenterX(boss.body)
  const y = boxCenterY(boss.body)
  let best: { centerX: number; bottom: number } | null = null
  let bestDistance = Infinity
  for (let dy = -BOSS_MINION_REACH; dy <= BOSS_MINION_REACH; dy += MINION_SEARCH_STEP) {
    for (let dx = -BOSS_MINION_REACH; dx <= BOSS_MINION_REACH; dx += MINION_SEARCH_STEP) {
      const box: Box = { x: x + dx - ENEMY_WIDTH / 2, y: y + dy - ENEMY_HEIGHT / 2, w: ENEMY_WIDTH, h: ENEMY_HEIGHT }
      if (box.x < TILE || box.x + box.w > WORLD_WIDTH - TILE || box.y < 0 || box.y + box.h > WORLD_HEIGHT) continue
      if (terrain.overlapsSolid(box)) continue
      const away = dx * dx + dy * dy
      if (away < bestDistance) { bestDistance = away; best = { centerX: x + dx, bottom: box.y + box.h } }
    }
  }
  return best
}

function sendMinions(world: World, boss: BossState, dt: number): void {
  boss.spawnTimer -= dt
  if (boss.spawnTimer > 0) return
  if (minionsAlive(world) >= BOSS_MINIONS_MAX) { boss.spawnTimer = bossWait(world, BOSS_SPAWN_EVERY); return }
  const spot = minionSpot(world, boss)
  if (!spot) return
  createEnemy(world, 'moth', spot.centerX, spot.bottom, boss.facing, { minion: true, entering: false })
  boss.spawnTimer = bossWait(world, BOSS_SPAWN_EVERY)
}

/** The wax moth's entering, flying and telegraph, as wave 1 plays them. */
function updateWaxMoth(world: World, boss: BossState, dt: number): void {
  switch (boss.phase) {
    case 'entering': {
      const rest = restingBody(world)
      const t = boss.phaseTime / ENTER_TIME
      boss.body.x = rest.x
      boss.body.y = t >= 1 ? rest.y : -BOSS_HEIGHT + (rest.y + BOSS_HEIGHT) * easeOut(t)
      if (t >= 1 && world.playTime > 0) {
        boss.phase = 'flying'
        boss.phaseTime = 0
        const pace = bossSpeed(boss) * Math.SQRT1_2
        boss.vx = boss.facing * pace
        boss.vy = pace
      }
      break
    }
    case 'flying':
      fly(boss, dt)
      boss.stormTimer -= dt
      if (boss.stormTimer <= 0) { boss.phase = 'telegraph'; boss.phaseTime = 0 }
      sendMinions(world, boss, dt)
      break
    case 'telegraph':
      if (boss.phaseTime >= BOSS_TELEGRAPH) {
        const x = boxCenterX(boss.body)
        const y = boxCenterY(boss.body)
        releaseScales(world, x, y)
        emitEvent(world, { type: 'boss-storm', x, y })
        boss.stormTimer = stormWait(world, boss)
        boss.phase = 'flying'
        boss.phaseTime = 0
      }
      sendMinions(world, boss, dt)
      break
    case 'active':
    case 'dying':
      break
  }
}

// ── every world boss ─────────────────────────────────────────────────────

/** Where a world boss rests once it has entered (its top-left), and whether it stands there. */
function worldBossRest(world: World, boss: BossState): { x: number; y: number; ground: boolean } {
  const box = BOSS_BOXES[boss.kind]
  switch (boss.kind) {
    case 'stag-beetle':
    case 'caterpillar':
    case 'bullfrog':
    case 'mantis':
      return { ...groundRest(world, box), ground: true }
    case 'storm-cloud':
      return { ...airRest(world, box, STORM_CLOUD_LOWEST), ground: false }
    case 'japanese-hornet':
      return { ...airRest(world, box, JAPANESE_HORNET_LOWEST), ground: false }
    case 'orb-spider':
      // Its top at the lid, over the @.
      return { x: airRest(world, box, WORLD_HEIGHT).x, y: 0, ground: false }
    case 'wax-moth': {
      const rest = restingBody(world)
      return { x: rest.x, y: rest.y, ground: false }
    }
    default: {
      const unhandled: never = boss.kind
      throw new Error(`unknown boss ${String(unhandled)}`)
    }
  }
}

/** Move a boss and everything it carries (a caterpillar's segments and trail). */
function shiftBoss(boss: BossState, dx: number, dy: number): void {
  boss.body.x += dx
  boss.body.y += dy
  for (const part of boss.parts) { part.x += dx; part.y += dy }
  for (const point of boss.trail) { point.x += dx; point.y += dy }
}

/** A world boss settling to its rest over ENTER_TIME; once play has begun it turns 'active'. */
function enterWorldBoss(world: World, boss: BossState): void {
  const rest = worldBossRest(world, boss)
  const t = boss.phaseTime / ENTER_TIME
  const h = boss.body.h
  const y = t >= 1 ? rest.y : -h + (rest.y + h) * easeOut(t)
  shiftBoss(boss, rest.x - boss.body.x, y - boss.body.y)
  if (t >= 1 && world.playTime > 0) {
    boss.phase = 'active'
    boss.phaseTime = 0
    // The bullfrog sits before its first hop; every other boss decides at once.
    boss.moveTime = boss.kind === 'bullfrog' ? bullfrogFirstWait(world) : 0
    boss.grounded = rest.ground
  }
}

/** The floor a dying boss falls to: the top of the room's floor row. */
function restFloor(world: World): number {
  return world.terrain.wraps ? REST_FLOOR : (world.terrain.rows - 1) * TILE
}

/** At no health: its minions are defeated and its shots vanish (only its
 *  scales, for the wax moth); a world boss's strike ends, and a caterpillar
 *  sheds every segment left. */
function startDying(world: World, boss: BossState): void {
  boss.phase = 'dying'
  boss.phaseTime = 0
  boss.vx = 0
  boss.vy = 0
  const chainId = startChain(world)
  const x = boxCenterX(boss.body)
  for (const enemy of [...world.enemies]) {
    if (!enemy.minion || enemy.phase === 'defeated') continue
    const bubble = enemy.phase === 'trapped' ? world.bubbles.find(candidate => candidate.id === enemy.bubbleId) : undefined
    if (bubble && bubble.cargo.type === 'enemy' && bubble.cargo.enemyId === enemy.id) bubble.cargo = { type: 'empty' }
    defeatEnemy(world, enemy, chainId, -1, x)
  }
  if (boss.kind === 'wax-moth') {
    for (const projectile of world.projectiles) if (projectile.kind === 'scale') projectile.spent = true
    world.projectiles = world.projectiles.filter(projectile => projectile.kind !== 'scale')
    return
  }
  for (const projectile of world.projectiles) if (SPENT_AT_DEATH.includes(projectile.kind)) projectile.spent = true
  world.projectiles = world.projectiles.filter(projectile => !SPENT_AT_DEATH.includes(projectile.kind))
  boss.strike = null
  while (boss.parts.length > 0) shedSegment(world, boss)
}

/** Where the prize sits: under the boss's middle, lifted a row at a time out
 *  of any solid block (it then drops to the ground like any treat). */
function cakeSpot(world: World, x: number, bottom: number): { x: number; bottom: number } {
  const terrain = world.terrain
  const box: Box = { x: x - ITEM_SIZE / 2, y: bottom - ITEM_SIZE, w: ITEM_SIZE, h: ITEM_SIZE }
  for (let guard = 0; guard <= terrain.rows && terrain.overlapsSolid(box); guard++) {
    box.y = Math.floor((box.y + box.h - EPSILON) / TILE) * TILE - box.h
  }
  return { x, bottom: box.y + box.h }
}

/** Beaten: 'boss-defeated', its payout to every bee still in the game, and its prize. */
function finishDying(world: World, boss: BossState): void {
  boss.defeated = true
  boss.vy = 0
  const x = boxCenterX(boss.body)
  emitEvent(world, { type: 'boss-defeated', x, y: boxCenterY(boss.body) })
  const points = BOSS_DEFEAT_SCORE_OF[boss.kind] * (boss.wandering ? MID_BOSS_HEALTH_SHARE : 1)
  // addScore passes over a bee that is out of the game.
  for (const player of world.players) addScore(world, player.slot, points)
  const cake = cakeSpot(world, x, boss.body.y + boss.body.h)
  spawnTreat(world, boss.wandering ? 'golden-comb' : BOSS_PRIZE_OF[boss.kind], cake.x, cake.bottom)
}

/** Its health, by its kind, the lap, the level and whether it wanders: the
 *  appearance's health (or BOSS_HP_OF) plus its per-lap step, times the
 *  level's bossHealth rounded up, then a wanderer's share rounded up. */
function healthOf(world: World, kind: BossKind, appearance: BossAppearance): number {
  const base = appearance.health ?? BOSS_HP_OF[kind]
  const perLap = kind === 'japanese-hornet' || (kind === 'wax-moth' && appearance.health === null)
    ? BOSS_HP_PER_LAP
    : kind === 'caterpillar' ? 0 : WORLD_BOSS_HP_PER_LAP
  const full = Math.ceil((base + perLap * Math.max(0, world.lap - 1)) * DIFFICULTY[world.difficulty].bossHealth)
  return appearance.wandering ? Math.max(1, Math.ceil(full * MID_BOSS_HEALTH_SHARE)) : full
}

/** The boss of the round (bossKindOf) above the screen over its rest, with
 *  its health (healthOf), its first move and its timers at the level's tempo.
 *  The wax moth with no appearance is exactly wave 1's. Sets world.boss and
 *  returns it. */
export function createBoss(world: World, appearance: BossAppearance = { health: null, wandering: false }): BossState {
  const kind = bossKindOf(world.definition)
  const box = BOSS_BOXES[kind]
  const hp = healthOf(world, kind, appearance)
  const storm = kind === 'wax-moth' ? BOSS_STORM_EVERY
    : kind === 'storm-cloud' ? STORM_CLOUD_PUFF_EVERY
    : kind === 'japanese-hornet' ? JAPANESE_HORNET_VOLLEY_EVERY : Infinity
  const spawn = kind === 'wax-moth' ? BOSS_SPAWN_EVERY
    : kind === 'storm-cloud' ? STORM_CLOUD_RAIN_EVERY
    : kind === 'japanese-hornet' ? JAPANESE_HORNET_CALL_EVERY : Infinity
  const cooldown = kind === 'storm-cloud' ? STORM_CLOUD_BOLT_EVERY
    : kind === 'japanese-hornet' ? JAPANESE_HORNET_DIVE_EVERY : 0
  const boss: BossState = {
    kind,
    body: { x: 0, y: 0, w: box.w, h: box.h },
    vx: 0,
    vy: 0,
    hp,
    maxHp: hp,
    phase: 'entering',
    phaseTime: 0,
    stormTimer: bossWait(world, storm),
    spawnTimer: bossWait(world, spawn),
    flash: 0,
    facing: 1,
    defeated: false,
    move: BOSS_FIRST_MOVE[kind],
    moveTime: 0,
    cooldown: bossWait(world, cooldown),
    grounded: false,
    parts: [],
    trail: [],
    strike: null,
    anchor: { x: 0, y: 0 },
    target: { x: 0, y: 0 },
    stage: 1,
    wandering: appearance.wandering,
  }
  const rest = worldBossRest(world, boss)
  boss.body.x = rest.x
  boss.body.y = rest.y
  // The caterpillar faces 1 at creation (B2#13): its row promises room to
  // the LEFT of its @ only, so its trail is always laid that way.
  boss.facing = kind === 'caterpillar' ? 1 : rest.x + box.w / 2 <= WORLD_WIDTH / 2 ? 1 : -1
  if (kind === 'orb-spider') boss.anchor = { x: rest.x + box.w / 2, y: 0 }
  if (kind === 'caterpillar') layCaterpillar(boss)
  // Everything starts just above the screen, straight over its rest.
  shiftBoss(boss, 0, -box.h - rest.y)
  world.boss = boss
  return boss
}

/** One fixed step of the boss: entering (settles over ENTER_TIME, plays once
 *  play has begun), the wax moth's flight, telegraph, storms and minions, a
 *  world boss's moves (BOSS_STEPS), and dying (BOSS_DYING_TIME, then beaten:
 *  'boss-defeated', the payout to every bee still in the game, the prize). */
export function updateBoss(world: World, dt: number): void {
  const boss = world.boss
  if (!boss || boss.defeated || !(dt > 0)) return
  boss.phaseTime += dt
  boss.flash = Math.max(0, boss.flash - dt)
  if (boss.phase === 'dying') {
    boss.vx = 0
    boss.vy = Math.min(MAX_FALL_SPEED, boss.vy + GRAVITY * dt)
    const floor = restFloor(world) - boss.body.h
    boss.body.y += boss.vy * dt
    if (boss.body.y >= floor) { boss.body.y = floor; boss.vy = 0 }
    if (boss.phaseTime >= BOSS_DYING_TIME) finishDying(world, boss)
    return
  }
  if (boss.kind === 'wax-moth') {
    updateWaxMoth(world, boss, dt)
    return
  }
  if (boss.phase === 'entering') enterWorldBoss(world, boss)
  else if (boss.phase === 'active') BOSS_STEPS[boss.kind](world, boss, dt)
}

/** A boss shot, a spark or a bee's stinger burst on the boss at (x, y): one
 *  point of damage while it can be hurt (ignored otherwise). BOSS_HIT_SCORE to
 *  `by`, a white flash, 'boss-hit'. A caterpillar with health left sheds a
 *  segment. At no health it starts dying. */
export function damageBoss(world: World, by: PlayerSlot | -1, x: number, y: number): void {
  const boss = world.boss
  if (!boss || !bossCanHurt(boss)) return
  boss.hp = Math.max(0, boss.hp - 1)
  boss.flash = BOSS_FLASH
  emitEvent(world, { type: 'boss-hit', hp: boss.hp, x, y })
  if (by !== -1) addScore(world, by, BOSS_HIT_SCORE)
  if (boss.kind === 'caterpillar' && boss.hp > 0) shedSegment(world, boss)
  if (boss.hp <= 0) startDying(world, boss)
}

/** Has the boss been beaten and finished dying? */
export function bossDefeated(world: World): boolean {
  return world.boss !== null && world.boss.defeated
}

/** Can the boss hurt a bee, and be hurt? The wax moth while flying or
 *  telegraphing; a world boss while active. */
export function bossCanHurt(boss: BossState | null): boolean {
  return boss !== null && !boss.defeated && (boss.phase === 'flying' || boss.phase === 'telegraph' || boss.phase === 'active')
}

/** What a boss shot, a spark or a bee's stinger damages: its body, then its parts. */
export function bossTargets(boss: BossState): readonly Box[] {
  return [boss.body, ...boss.parts]
}

/** What hurts a bee that touches it, each with its own inset: the body
 *  (BOSS_HIT_INSET), each part (HIT_INSET) and a strike (none). */
export function bossHazards(boss: BossState): readonly BossHazard[] {
  const hazards: BossHazard[] = [{ box: boss.body, inset: BOSS_HIT_INSET }]
  for (const part of boss.parts) hazards.push({ box: part, inset: HIT_INSET })
  if (boss.strike) hazards.push({ box: boss.strike, inset: 0 })
  return hazards
}
