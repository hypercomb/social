// games/solomon/engine/world.ts
//
// Making a room's world, starting it over, losing a life, killing a foe.

import { EMPTY, WALL, type Cell, type EnemyKind, type LevelDef } from '../rooms/room-format.js'
import {
  DEMONHEAD_TTL, DHEAD_DRIFT_T, FINGERPRINT_RADIX, FOE_FIRST_FIRE_CD, FOE_TUNING, GUARD, HURT_FLASH_T, LIFE_DRAIN, LIFE_FULL, MAX_AMMO,
  MIRROR_FIRST_CD, PANEL_FIRE_CD, PLAYER_H, PLAYER_W, SPARK_VY_RATIO, SQUASH_CRUSH_T, SQUASH_T, START_LIVES, TILE,
} from './constants.js'
import { emitEvent } from './events.js'
import { Random } from './random.js'
import { setTile } from './terrain.js'
import { CLASSIC_RULES, type Enemy, type KillCause, type LifeLostCause, type RoomRules, type RoomWorld, type TowerState } from './types.js'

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

/** A Tower room's state at its start: no danger or boss running yet, every foe as shipped. */
function towerState(level: LevelDef, rules: RoomRules): TowerState {
  return {
    danger: null, boss: null, hurtCells: [], light: 0, wards: rules.wardCharges,
    sun: 0, moon: 0, vaultOpen: false, foeScale: level.enemies.map(() => 1),
  }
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
  spawnRoom(world)
}

/** Put the hero, the foes, the pickups and the candle back to the level's
 *  start. Lives, score, wisps and glyphs stay (after a lost life, between rooms). */
export function spawnRoom(world: RoomWorld): void {
  world.grid = Uint8Array.from(world.level.tiles.slice(0, world.cols * world.rows))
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
  world.fairies = []
  world.ammo = []
  world.ammoCap = MAX_AMMO
  world.fireCooldown = 0
  world.input.left = world.input.right = world.input.down = world.input.jump = false
  world.playerAnim = 'idle'
  world.jumpFlash = world.landFlash = world.landVy = world.coyote = world.jumpBuffer = 0
  world.jumpHeldPrev = world.jumpActive = false
  world.doorOpen = false
  world.zodiacHeld = false
  world.wingsHeld = false
  world.life = world.level.lifeStart ?? LIFE_FULL

  world.items = world.level.items.map(it => ({ ...it, taken: false, reveal: 0 }))
  // Glyphs already taken this game do not come back.
  for (const it of world.items) if (it.kind === 'seal' && world.collectedSeals.has(sealKey(it))) it.taken = true
  // Nor do the dials.
  for (const it of world.items) if ((it.kind === 'pageTime' && world.pageTime) || (it.kind === 'pageSpace' && world.pageSpace)) it.taken = true
  world.enemies = world.level.enemies.map(e => makeEnemy(e.kind ?? 'goblin', e.col, e.row, e.dir ?? 1))
  world.mirrors = world.level.mirrors.map(m => ({ col: m.col, row: m.row, kind: m.kind ?? 'demonhead', cd: MIRROR_FIRST_CD, count: 0, telegraph: 0 }))

  world.state = 'playing'
  world.conjureFlash = world.hurtFlash = world.smashFlash = world.fireFlash = world.pickupFlash = 0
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

/** The candle burns down with the world's clock. True when it ran out. */
export function drainCandle(world: RoomWorld, worldDt: number): boolean {
  world.life -= LIFE_DRAIN * world.rules.candleBurn * worldDt
  if (world.life <= 0) { world.life = 0; loseLife(world, 'candle'); return true }
  return false
}
