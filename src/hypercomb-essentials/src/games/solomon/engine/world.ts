// games/solomon/engine/world.ts
//
// Making a room's world, starting it over, losing a life, killing a foe.

import { BRICK, CRACKED, EMPTY, WALL, type Cell, type EnemyKind, type LevelDef } from '../rooms/room-format.js'
import {
  DEMONHEAD_TTL, DHEAD_DRIFT_T, FINGERPRINT_RADIX, FOE_FIRST_FIRE_CD, FOE_TUNING, GUARD, HURT_FLASH_T, LIFE_DRAIN, LIFE_FULL, MAX_AMMO,
  MIRROR_FIRST_CD, PANEL_FIRE_CD, PLAYER_H, PLAYER_W, SPARK_VY_RATIO, SQUASH_CRUSH_T, SQUASH_T, START_LIVES, TILE,
} from './constants.js'
import { headUnder } from './dangers.js'
import { emitEvent } from './events.js'
import { Random } from './random.js'
import { ECHO_DELAY, ECHO_TTL, GLYPH_SHUT_T, HEAD_UNDER_BURN, WARREN_INTERVAL } from './rules-constants.js'
import { setTile, tileAt } from './terrain.js'
import {
  CLASSIC_RULES, type Enemy, type KillCause, type LifeLostCause, type Mirror, type RoomRules, type RoomWorld, type TowerState,
} from './types.js'

/** What a foe in a Tower room carries beside every foe's fields. Tower rooms
 *  are never saved, so none of this is ever written to a save. */
export interface TowerFoeState {
  /** Its clock runs at this share (the foe part's speed; 1 is as shipped). */
  scale: number
  /** Seconds it still sleeps before it first moves. */
  wake: number
  /** A dive's start, its end and its whole length in seconds (the owlet); for
   *  an echo, `fromX`/`fromY` is the point of the hero's path it replays from. */
  fromX: number; fromY: number; toX: number; toY: number; span: number
  /** Where an echo stepped out, and how far into the hero's path it has replayed. */
  originX: number; originY: number; bornAt: number; replay: number
}
export type TowerEnemy = Enemy & { towerFoe?: TowerFoeState }

/** What a rift in a Tower room carries: a stone laid or lifted nearby is
 *  waiting to open it (an echo rift), or a stone on its hole seals it (a warren). */
export interface TowerRiftState { stirred: boolean; opening: number; seal: number }
export type TowerMirror = Mirror & { towerRift?: TowerRiftState }

/** The hero's path (her centre, by the world's clock), kept only while a
 *  Tower room has an echo to replay it. */
export interface HeroTrail { at: number; points: { at: number; x: number; y: number }[] }
export type TowerStateWithTrail = TowerState & { heroTrail?: HeroTrail }

/** Where the hero was at a time on the trail: the last point at or before
 *  it, or the first point when the time is older than the trail. */
export function trailAt(trail: HeroTrail, at: number): { x: number; y: number } | null {
  const points = trail.points
  if (!points.length) return null
  let low = 0, high = points.length - 1
  if (points[0]!.at >= at) return points[0]!
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (points[middle]!.at <= at) low = middle
    else high = middle - 1
  }
  return points[low]!
}

/** A foe's Tower state, made if it was pushed without one. */
export function towerFoeOf(world: RoomWorld, e: Enemy): TowerFoeState {
  const foe = e as TowerEnemy
  return foe.towerFoe ?? makeTowerFoe(world, e, -1).towerFoe!
}

/** The Tower's own rules are on, and the room has its Tower state. */
export function towerRules(world: RoomWorld): world is RoomWorld & { tower: TowerState } {
  return world.rules.foeRules === 'tower' && world.tower !== null
}

// The room key is an FNV-1a hash of the room's authored shape, written in hex.
const FNV_OFFSET = 2166136261
const FNV_PRIME = 16777619

/** A fresh world for a level, started as a brand-new game. */
export function createRoomWorld(level: LevelDef, rules?: Partial<RoomRules>): RoomWorld {
  const roomRules: RoomRules = Object.freeze({ ...CLASSIC_RULES, ...rules })
  const world: RoomWorld = {
    level,
    cols: level.cols,
    rows: level.rows,
    grid: new Uint8Array(level.cols * level.rows),
    player: { x: 0, y: 0, w: PLAYER_W, h: PLAYER_H, vx: 0, vy: 0 },
    facing: 1,
    onGround: false,
    walking: false,
    ducking: false,
    enemies: [],
    items: [],
    fairies: [],
    fireballs: [],
    shots: [],
    mirrors: [],
    ammo: [],
    ammoCap: MAX_AMMO,
    fairyCount: 0,
    doorOpen: false,
    sealCount: 0,
    zodiacHeld: false,
    wingsHeld: false,
    pageTime: false,
    pageSpace: false,
    life: LIFE_FULL,
    lives: START_LIVES,
    score: 0,
    state: 'playing',
    conjureFlash: 0,
    castLift: false,
    hurtFlash: 0,
    smashFlash: 0,
    smashCell: null,
    fireFlash: 0,
    pickupFlash: 0,
    pickupCell: null,
    playerAnim: 'idle',
    jumpFlash: 0,
    landFlash: 0,
    landVy: 0,
    coyote: 0,
    jumpBuffer: 0,
    killFlash: 0,
    killCell: null,
    killCause: 'fire',
    shotFlash: 0,
    shotCell: null,
    spawnFlash: 0,
    spawnCell: null,
    secretFlash: 0,
    secretCell: null,
    revealFlash: 0,
    revealCell: null,
    resonanceFlash: 0,
    resonanceCell: null,
    resonanceT: 0,
    resonanceHot: false,
    kit: [],
    weapon: null,
    spell: null,
    hushEnabled: true,
    battle: null,
    mercy: 0,
    hushRest: 0,
    strikeCd: 0,
    spellCd: 0,
    wardT: 0,
    stillT: 0,
    holdT: 0,
    sling: null,
    hushFlash: 0,
    hushCell: null,
    duelFlash: 0,
    hushEnd: null,
    strikeFlash: 0,
    staggerFlash: 0,
    staggerCell: null,
    parryFlash: 0,
    wardFlash: 0,
    emberFlash: 0,
    emberCell: null,
    batFlash: 0,
    clangFlash: 0,
    catchFlash: 0,
    gotFlash: 0,
    gotId: null,
    gotKind: null,
    hurtCount: 0,
    input: { left: false, right: false, down: false, jump: false },
    fireCooldown: 0,
    collectedSeals: new Set<string>(),
    jumpHeldPrev: false,
    jumpActive: false,
    groundRow: 0,
    rules: roomRules,
    random: new Random(roomRules.seed),
    events: [],
    keepEvents: false,
    tower: null,
  }
  loadRoom(world, level)
  return world
}

/** A Tower room's state at its start: no danger or boss running yet, each
 *  foe at the speed its part gives it (as shipped when it names none). */
function towerState(level: LevelDef, rules: RoomRules): TowerState {
  const parts = level.tower?.foes ?? []
  return {
    danger: null, boss: null, hurtCells: [], light: 0, wards: rules.wardCharges,
    sun: 0, moon: 0, vaultOpen: false,
    foeScale: level.enemies.map((_, index) => parts.find(part => part.index === index)?.speed ?? 1),
  }
}

/** A Tower foe's own state at its spawn: `index` is its place in the level's
 *  foes, or -1 for one a rift let out (as shipped, awake at once). */
export function towerFoeState(world: RoomWorld, index: number): TowerFoeState {
  const part = index >= 0 ? world.level.tower?.foes.find(foe => foe.index === index) : undefined
  return {
    scale: index >= 0 ? world.tower?.foeScale[index] ?? 1 : 1, wake: part?.wake ?? 0,
    fromX: 0, fromY: 0, toX: 0, toY: 0, span: 0,
    originX: 0, originY: 0, bornAt: (world.tower as TowerStateWithTrail | null)?.heroTrail?.at ?? 0, replay: 0,
  }
}

/** Gives a fresh foe its Tower state, and under the Tower's rules starts the
 *  machines that differ: the watch glyph's eye starts shut, an echo fades
 *  sooner and replays from where it stands. */
export function makeTowerFoe(world: RoomWorld, e: Enemy, index: number): TowerEnemy {
  const foe = e as TowerEnemy
  const state = towerFoeState(world, index)
  foe.towerFoe = state
  if (!towerRules(world)) return foe
  if (e.kind === 'panel') e.fireCd = GLYPH_SHUT_T
  if (e.kind === 'demonhead') {
    e.ttl = ECHO_TTL
    state.originX = e.x
    state.originY = e.y
    const tower = world.tower as TowerStateWithTrail
    if (!tower.heroTrail) tower.heroTrail = { at: 0, points: [] }
    const base = trailAt(tower.heroTrail, tower.heroTrail.at - ECHO_DELAY)
    state.fromX = base ? base.x : world.player.x + world.player.w / 2
    state.fromY = base ? base.y : world.player.y + world.player.h / 2
  }
  return foe
}

/** Plain data as text with its keys sorted, so equal data reads the same. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object') {
    const fields = value as Record<string, unknown>
    return `{${Object.keys(fields).sort().filter(key => fields[key] !== undefined).map(key => `${JSON.stringify(key)}:${canonicalJson(fields[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/** The room's identity for its saves: its authored shape, hashed. */
export function definitionKey(level: LevelDef): string {
  const parts: unknown[] = [
    level.cols, level.rows, level.tiles, [level.player.col, level.player.row], [level.door.col, level.door.row],
    level.enemies.map(e => [e.col, e.row, e.kind ?? 'goblin', e.dir ?? 1]),
    level.items.map(i => [i.col, i.row, i.kind, !!i.hidden, !!i.secret, !!i.deep, i.value ?? null]),
    level.mirrors.map(m => [m.col, m.row, m.kind ?? 'demonhead']), !!level.interconnected,
  ]
  // Appended only when present: a room with no stele, chest or barrier keeps
  // the key it always had, and so does every old save of it.
  const combat = level.items.filter(i => i.gives || i.needs).map(i => [i.col, i.row, i.gives ?? null, i.needs ?? null])
  if (combat.length) parts.push(combat)
  if (level.items.some(i => i.relic)) parts.push(['relics', ...level.items.map(i => i.relic ?? null)])
  // A Tower room's words, appended only when present: every legacy key stays.
  const value = JSON.stringify(parts) + (level.tower ? `|tower:${canonicalJson(level.tower)}` : '')
  let hash = FNV_OFFSET
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), FNV_PRIME)
  return `${value.length}:${(hash >>> 0).toString(FINGERPRINT_RADIX)}`
}

/** A taken glyph's key: its cell. */
export function sealKey(c: Cell): string { return `${c.col},${c.row}` }

/** (Re)load a level, resetting everything, the glyph tally included: a new game. */
export function loadRoom(world: RoomWorld, level: LevelDef): void {
  world.level = level
  world.cols = level.cols
  world.rows = level.rows
  world.grid = Uint8Array.from(level.tiles.slice(0, level.cols * level.rows))
  world.score = 0
  world.lives = START_LIVES
  world.fairyCount = 0
  world.sealCount = 0
  world.collectedSeals.clear()
  world.pageTime = false
  world.pageSpace = false
  world.kit = []
  world.weapon = null
  world.spell = null
  // A Tower room starts its own Tower state; any other room has none.
  world.tower = level.tower ? towerState(level, world.rules) : null
  resetRoom(world, false)
}

/** Put the hero, the foes, the pickups and the candle back to the level's
 *  start. Lives, score, wisps and glyphs stay (after a lost life, between
 *  rooms). In a Tower room a lost life keeps the room as it is: its stones,
 *  its finds (taken, uncovered or still asleep), the door, and the embers,
 *  charts and kites the hero carries; only she and the foes go back. */
export function spawnRoom(world: RoomWorld): void {
  resetRoom(world, world.tower !== null)
}

/** The room put back to its start; `keep` keeps a Tower room's state. */
function resetRoom(world: RoomWorld, keep: boolean): void {
  if (!keep) world.grid = Uint8Array.from(world.level.tiles.slice(0, world.cols * world.rows))
  const p = world.level.player
  world.player.w = PLAYER_W
  world.player.h = PLAYER_H
  world.player.x = p.col * TILE + (TILE - PLAYER_W) / 2
  world.player.y = p.row * TILE + (TILE - PLAYER_H)
  world.player.vx = 0
  world.player.vy = 0
  world.facing = 1
  world.onGround = false
  world.ducking = false
  world.groundRow = p.row
  world.fireballs = []
  world.shots = []
  if (!keep) {
    world.fairies = []
    world.ammo = []
    world.ammoCap = MAX_AMMO
  }
  world.fireCooldown = 0
  world.input.left = world.input.right = world.input.down = world.input.jump = false
  world.playerAnim = 'idle'
  world.jumpFlash = world.landFlash = world.landVy = world.coyote = world.jumpBuffer = 0
  world.jumpHeldPrev = world.jumpActive = false
  if (!keep) {
    world.doorOpen = false
    world.zodiacHeld = false
    world.wingsHeld = false
  }
  world.life = world.level.lifeStart ?? LIFE_FULL

  if (!keep) {
    world.items = world.level.items.map(it => ({ ...it, taken: false, reveal: 0 }))
    // Glyphs already taken this game do not come back.
    for (const it of world.items) if (it.kind === 'seal' && world.collectedSeals.has(sealKey(it))) it.taken = true
    // Nor do the dials.
    for (const it of world.items) if ((it.kind === 'pageTime' && world.pageTime) || (it.kind === 'pageSpace' && world.pageSpace)) it.taken = true
  }
  world.enemies = world.level.enemies.map(e => makeEnemy(e.kind ?? 'goblin', e.col, e.row, e.dir ?? 1))
  world.mirrors = world.level.mirrors.map(m => ({ col: m.col, row: m.row, kind: m.kind ?? 'demonhead', cd: MIRROR_FIRST_CD, count: 0, telegraph: 0 }))
  if (keep) {
    // A kept room may hold a stone laid where a body starts: lift it, so no
    // one comes back inside stone. A rift's hole keeps its stone (a seal).
    clearLaidStonesUnder(world, world.player.x, world.player.y, world.player.w, world.player.h)
    for (const e of world.enemies) clearLaidStonesUnder(world, e.x, e.y, e.w, e.h)
  }
  if (world.tower) startTowerRoom(world, world.tower)

  world.state = 'playing'
  world.conjureFlash = world.hurtFlash = world.smashFlash = world.fireFlash = world.pickupFlash = 0
  world.castLift = false
  world.killFlash = world.shotFlash = world.spawnFlash = world.secretFlash = world.revealFlash = world.resonanceFlash = 0
  world.resonanceT = 0
  world.resonanceHot = false
  world.smashCell = world.pickupCell = world.killCell = world.shotCell = world.spawnCell = world.secretCell = world.revealCell = world.resonanceCell = null

  // The close fight's passing state clears; the kit, weapon and spell stay
  // (only a new game clears them).
  world.battle = null
  world.mercy = 0
  world.hushRest = 0
  world.strikeCd = 0
  world.spellCd = 0
  world.wardT = 0
  world.stillT = 0
  world.holdT = 0
  world.sling = null
  world.hushFlash = world.duelFlash = world.strikeFlash = world.staggerFlash = 0
  world.parryFlash = world.wardFlash = world.emberFlash = 0
  world.batFlash = world.clangFlash = world.catchFlash = world.gotFlash = 0
  world.hushCell = world.staggerCell = world.emberCell = null
  world.hushEnd = null
  world.gotId = null
  world.gotKind = null
  world.hurtCount = 0
  applyBarriers(world) // against the kit, which outlives the spawn
}

/** Every laid stone (a cell the room was drawn open) under a box goes back
 *  to open; the room's own stones stay. */
function clearLaidStonesUnder(world: RoomWorld, x: number, y: number, w: number, h: number): void {
  const c0 = Math.floor(x / TILE), c1 = Math.floor((x + w - 1) / TILE)
  const r0 = Math.floor(y / TILE), r1 = Math.floor((y + h - 1) / TILE)
  for (let row = r0; row <= r1; row++)
    for (let col = c0; col <= c1; col++) {
      const now = tileAt(world, col, row)
      if ((now === BRICK || now === CRACKED) && world.level.tiles[row * world.cols + col] === EMPTY) setTile(world, col, row, EMPTY)
    }
}

/** A Tower room's foes and rifts get their Tower state at every spawn, and
 *  the dials stop: a lost life ends the sun's and the moon's hold. Under the
 *  Tower's rules a room with an echo starts keeping the hero's path afresh
 *  from where she stands, and an echo rift waits for a stone to stir it
 *  rather than a clock. */
function startTowerRoom(world: RoomWorld, tower: TowerState): void {
  tower.sun = 0
  tower.moon = 0
  const echoes = world.enemies.some(e => e.kind === 'demonhead') || world.mirrors.some(m => m.kind === 'demonhead')
  if (towerRules(world) && echoes) {
    const trail = tower as TowerStateWithTrail
    const p = world.player
    trail.heroTrail = { at: 0, points: [{ at: 0, x: p.x + p.w / 2, y: p.y + p.h / 2 }] }
  }
  world.enemies.forEach((e, index) => makeTowerFoe(world, e, index))
  for (const m of world.mirrors as TowerMirror[]) {
    m.towerRift = { stirred: false, opening: 0, seal: 0 }
    if (towerRules(world)) m.cd = m.kind === 'demonhead' ? 0 : WARREN_INTERVAL
  }
}

/** Arrive from another room without resetting its stones, foes or pickups. */
export function arriveAt(world: RoomWorld, cell: Cell, facing: 1 | -1): void {
  world.player.w = PLAYER_W
  world.player.h = PLAYER_H
  world.player.x = cell.col * TILE + (TILE - PLAYER_W) / 2
  world.player.y = cell.row * TILE
  world.player.vx = world.player.vy = 0
  world.facing = facing
  world.onGround = world.walking = world.ducking = false
  world.input.left = world.input.right = world.input.down = world.input.jump = false
  world.groundRow = cell.row
  world.coyote = world.jumpBuffer = 0
  world.jumpHeldPrev = world.jumpActive = false
  world.playerAnim = 'idle'
}

export function makeEnemy(kind: EnemyKind, col: number, row: number, dir: 1 | -1): Enemy {
  const d = FOE_TUNING[kind]
  const e: Enemy = {
    kind, dir, alive: true, squash: 0, anim: 0,
    x: col * TILE + (TILE - d.w) / 2,
    y: row * TILE + (TILE - d.h),
    w: d.w, h: d.h, vx: 0, vy: 0,
    fireCd: kind === 'panel' ? PANEL_FIRE_CD : FOE_FIRST_FIRE_CD,
    smashCd: 0,
    ttl: kind === 'demonhead' ? DEMONHEAD_TTL : 0,
    airY: null,
    state: kind === 'neul' ? 'hover' : kind === 'demonhead' ? 'drift' : 'patrol',
    stateT: kind === 'demonhead' ? DHEAD_DRIFT_T : 0,
    telegraph: 0,
    lockX: 0, lockY: 0,
    homeY: row * TILE + (TILE - d.h),
    bounces: 0,
    guard: GUARD[kind] ?? 0,
  }
  if (kind === 'sparkball') { e.vx = dir * FOE_TUNING.sparkball.speed; e.vy = FOE_TUNING.sparkball.speed * SPARK_VY_RATIO }
  return e
}

/** Each barrier stands or opens by the kit alone: never by a prop, a brazier
 *  or a chain of unlocks. Run at every spawn, every restore, every time the
 *  kit grows, and by the labyrinth when it re-enters a room. */
export function applyBarriers(world: RoomWorld): void {
  for (const it of world.items) {
    if (it.kind !== 'barrier' || !it.needs) continue
    setTile(world, it.col, it.row, world.kit.includes(it.needs) ? EMPTY : WALL)
  }
}

export function killEnemy(world: RoomWorld, e: Enemy, cause: KillCause): void {
  if (!e.alive) return
  e.alive = false
  e.squash = cause === 'crush' ? SQUASH_CRUSH_T : SQUASH_T
  if (cause !== 'expire') world.score += FOE_TUNING[e.kind].score   // an echo that fades earns nothing
  emitEvent(world, {
    type: 'kill', cell: { col: Math.floor((e.x + e.w / 2) / TILE), row: Math.floor((e.y + e.h / 2) / TILE) }, cause, kind: e.kind,
  })
}

/** A lost life: the room starts over, or the game ends. */
export function loseLife(world: RoomWorld, cause: LifeLostCause): void {
  world.lives -= 1
  world.hurtFlash = HURT_FLASH_T
  emitEvent(world, { type: 'life-lost', cause })
  if (world.lives <= 0) {
    world.lives = 0
    world.state = 'gameover'
    emitEvent(world, { type: 'game-over' })
  } else {
    spawnRoom(world)
  }
}

/** The candle burns down with the world's clock. True when it ran out. In a
 *  Tower room the sun dial holds it still, and it burns faster while the
 *  hero's head is under water. Under `candleOut: 'leave'` (the Vault) a spent
 *  candle ends the room and costs no life. */
export function drainCandle(world: RoomWorld, worldDt: number): boolean {
  const tower = world.tower
  if (tower && tower.sun > 0) { tower.sun = Math.max(0, tower.sun - worldDt); return false }
  const burn = tower && headUnder(world) ? world.rules.candleBurn * HEAD_UNDER_BURN : world.rules.candleBurn
  world.life -= LIFE_DRAIN * burn * worldDt
  if (world.life <= 0) {
    world.life = 0
    if (world.rules.candleOut === 'leave') { world.state = 'complete'; return true }
    loseLife(world, 'candle')
    return true
  }
  return false
}
