// games/solomon/engine/snapshot.ts
//
// Saving a room as it plays and reading it back. A save is checked whole
// before anything changes: one bad field refuses it, and the room stays as it
// was. The saved shape and every read bound are persisted: never narrow one.

import { COMBAT_SKILLS, CRACKED, EMPTY, type CombatSkillId, type EnemyKind, type SpellKind, type WeaponKind } from '../rooms/room-format.js'
import {
  COYOTE_TIME, DUCK_H, FIRE_COOLDOWN, MAX_AMMO, MAX_FALL, MIRROR_CAP, MIRROR_INTERVAL, PLAYER_H, PLAYER_W, SCROLL_CAP,
  SNAPSHOT_COUNT_MAX, SNAPSHOT_FIREBALL_CAP, SNAPSHOT_FOE_DROP_MARGIN, SNAPSHOT_FREE_MARGIN, SNAPSHOT_GUARD_MAX,
  SNAPSHOT_LIVES_MAX, SNAPSHOT_MAX, SNAPSHOT_PROJECTILE_LIFE_MAX, SNAPSHOT_REVEAL_MAX, SNAPSHOT_SHOT_CAP,
  SNAPSHOT_SPEED_MAX, SNAPSHOT_TERRAIN_ENTRY, TILE,
} from './constants.js'
import { animState } from './player.js'
import { roomHeight, roomWidth } from './terrain.js'
import type { Enemy, EngineSnapshot, EnemyState, GameState, Item, Mirror, RoomWorld, Shot } from './types.js'
import { applyBarriers, definitionKey, makeEnemy, sealKey, spawnRoom, type TowerEnemy } from './world.js'

/** `Enemy` fields an older save (from before the close fight) may lack: only
 *  `guard`. This list may only grow. */
export const ENEMY_OPTIONAL: ReadonlySet<string> = new Set<string>(['guard'])

/** Every foe state word a save may hold. Words are only ever appended. */
export const ENEMY_STATES: readonly EnemyState[] = [
  'patrol', 'chase', 'scan', 'windup', 'punch', 'attack', 'recover', 'flee', 'hover', 'align', 'swoop', 'rise', 'drift',
  'dart', 'hunt', 'stun', 'stagger',
]

const snapshotObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const snapshotNumber = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const snapshotInteger = (value: unknown, min: number, max: number): value is number =>
  snapshotNumber(value, min, max) && Number.isInteger(value)

/** Copy only known fields: a save never supplies prototypes or extra
 *  properties. `optional` names fields an OLDER save may lack; there the
 *  template's own value (already right for this instance, such as a kind's
 *  `guard`) rides through instead of refusing the whole shape. */
export function snapshotShape<T extends object>(raw: unknown, template: T, optional?: ReadonlySet<string>): T | null {
  if (!snapshotObject(raw)) return null
  const result = { ...template } as Record<string, unknown>
  for (const [key, sample] of Object.entries(template)) {
    const value = raw[key]
    if (value === undefined && optional?.has(key)) continue
    if (typeof sample === 'number' ? !snapshotNumber(value, -SNAPSHOT_MAX, SNAPSHOT_MAX)
      : sample === null ? value !== null && !snapshotNumber(value, -SNAPSHOT_MAX, SNAPSHOT_MAX)
        : typeof value !== typeof sample) return null
    result[key] = value
  }
  return result as T
}

/** A foe or a shot as a save holds it: a Tower room's own state (never saved,
 *  since a Tower room is never restored) is left out, so a save carries only
 *  the saved shape. */
function savedFoe(e: Enemy): Enemy {
  const { towerFoe: _towerFoe, ...saved } = e as TowerEnemy
  return saved
}
function savedShot(s: Shot): Shot {
  const { towerShot: _towerShot, ...saved } = s as Shot & { towerShot?: unknown }
  return saved
}

export function exportSnapshot(world: RoomWorld): EngineSnapshot {
  const terrain: EngineSnapshot['terrain'] = []
  for (let i = 0; i < world.grid.length; i++) if (world.grid[i] !== world.level.tiles[i]) terrain.push([i, world.level.tiles[i]!, world.grid[i]!])
  return {
    version: 1, definitionKey: definitionKey(world.level), terrain,
    runtime: {
      player: { ...world.player }, facing: world.facing, onGround: world.onGround, ducking: world.ducking,
      doorOpen: world.doorOpen, ammo: [...world.ammo], ammoCap: world.ammoCap,
      fairyCount: world.fairyCount, sealCount: world.sealCount, zodiacHeld: world.zodiacHeld, wingsHeld: world.wingsHeld,
      pageTime: world.pageTime, pageSpace: world.pageSpace, life: world.life, lives: world.lives, score: world.score, state: world.state, coyote: world.coyote,
      enemies: world.enemies.map(savedFoe), fairies: world.fairies.map(f => ({ ...f })),
      fireballs: world.fireballs.map(f => ({ ...f })), shots: world.shots.map(savedShot),
      items: world.items.map(i => ({ taken: i.taken, hidden: !!i.hidden, reveal: i.reveal })),
      mirrors: world.mirrors.map(m => ({ cd: m.cd, count: m.count, telegraph: m.telegraph })),
      kit: [...world.kit], weapon: world.weapon, spell: world.spell,
    },
    collectedSeals: [...world.collectedSeals], groundRow: world.groundRow, fireCooldown: world.fireCooldown,
  }
}

/** Check a save completely before changing anything; the authored room stays.
 *  A Tower room is never restored: a climb resumes by starting its room again. */
export function restoreSnapshot(world: RoomWorld, raw: unknown): boolean {
  if (world.tower) return false
  if (!snapshotObject(raw) || raw['version'] !== 1 || raw['definitionKey'] !== definitionKey(world.level) || !snapshotObject(raw['runtime'])) return false
  const runtime = raw['runtime']
  if (!Array.isArray(raw['terrain']) || raw['terrain'].length > world.grid.length) return false
  const grid = Uint8Array.from(world.level.tiles), changed = new Set<number>()
  for (const entry of raw['terrain']) {
    if (!Array.isArray(entry) || entry.length !== SNAPSHOT_TERRAIN_ENTRY) return false
    const [index, baseline, current] = entry
    if (!snapshotInteger(index, 0, grid.length - 1) || changed.has(index) || baseline !== world.level.tiles[index] || !snapshotInteger(current, EMPTY, CRACKED)) return false
    changed.add(index); grid[index] = current
  }
  const width = roomWidth(world), height = roomHeight(world)
  const player = snapshotShape(runtime['player'], world.player)
  if (!player || player.w !== PLAYER_W || ![PLAYER_H, DUCK_H].includes(player.h)
    || !snapshotNumber(player.x, 0, width - PLAYER_W) || !snapshotNumber(player.y, -TILE, height + TILE * 2)
    || !snapshotNumber(player.vx, -MAX_FALL * 2, MAX_FALL * 2) || !snapshotNumber(player.vy, -MAX_FALL * 2, MAX_FALL * 2)) return false
  const booleans = ['onGround', 'ducking', 'doorOpen', 'zodiacHeld', 'wingsHeld', 'pageTime', 'pageSpace'] as const
  if (booleans.some(key => typeof runtime[key] !== 'boolean') || player.h !== (runtime['ducking'] ? DUCK_H : PLAYER_H)) return false
  if (runtime['facing'] !== -1 && runtime['facing'] !== 1) return false
  if (!snapshotInteger(runtime['ammoCap'], MAX_AMMO, SCROLL_CAP) || !Array.isArray(runtime['ammo'])
    || runtime['ammo'].length > runtime['ammoCap'] || runtime['ammo'].some(item => typeof item !== 'boolean')) return false
  if (!snapshotInteger(runtime['score'], 0, SNAPSHOT_MAX) || !snapshotInteger(runtime['lives'], 0, SNAPSHOT_LIVES_MAX)
    || !snapshotInteger(runtime['fairyCount'], 0, SNAPSHOT_COUNT_MAX) || !snapshotInteger(runtime['sealCount'], 0, SNAPSHOT_COUNT_MAX)
    || !snapshotNumber(runtime['life'], 0, SNAPSHOT_MAX) || !snapshotNumber(runtime['coyote'], 0, COYOTE_TIME)) return false
  if (!['playing', 'won', 'dead', 'gameover', 'complete'].includes(runtime['state'] as string)
    || (runtime['state'] === 'playing' && (runtime['lives'] === 0 || runtime['life'] <= 0))) return false
  if (!snapshotInteger(raw['groundRow'], -1, world.rows + 2) || !snapshotNumber(raw['fireCooldown'], 0, FIRE_COOLDOWN)) return false
  const sealKeys = new Set(world.level.items.filter(item => item.kind === 'seal').map(item => sealKey(item)))
  if (!Array.isArray(raw['collectedSeals']) || raw['collectedSeals'].length > sealKeys.size || raw['collectedSeals'].some(key => typeof key !== 'string' || !sealKeys.has(key))) return false

  if (!Array.isArray(runtime['items']) || runtime['items'].length !== world.level.items.length) return false
  const items: Item[] = []
  for (const [index, value] of runtime['items'].entries()) {
    const state = snapshotShape(value, { taken: false, hidden: false, reveal: 0 })
    if (!state || !snapshotNumber(state.reveal, 0, SNAPSHOT_REVEAL_MAX)) return false
    items.push({ ...world.level.items[index]!, ...state })
  }
  if (!Array.isArray(runtime['mirrors']) || runtime['mirrors'].length !== world.level.mirrors.length) return false
  const mirrors: Mirror[] = []
  for (const [index, value] of runtime['mirrors'].entries()) {
    const state = snapshotShape(value, { cd: 0, count: 0, telegraph: 0 })
    if (!state || !snapshotNumber(state.cd, -1, MIRROR_INTERVAL) || !snapshotInteger(state.count, 0, SNAPSHOT_MAX) || !snapshotNumber(state.telegraph, 0, 1)) return false
    mirrors.push({ ...world.level.mirrors[index]!, kind: world.level.mirrors[index]!.kind ?? 'demonhead', ...state })
  }
  const allowedKinds = new Set([...world.level.enemies.map(e => e.kind ?? 'goblin'), ...world.level.mirrors.map(m => m.kind ?? 'demonhead')])
  if (!Array.isArray(runtime['enemies']) || runtime['enemies'].length > world.level.enemies.length + world.level.mirrors.length * (MIRROR_CAP + 2)) return false
  const enemies: Enemy[] = []
  for (const value of runtime['enemies']) {
    if (!snapshotObject(value) || !allowedKinds.has(value['kind'] as EnemyKind)) return false
    const kind = value['kind'] as EnemyKind, template = makeEnemy(kind, 0, 0, 1)
    const enemy = snapshotShape(value, template, ENEMY_OPTIONAL)
    if (!enemy || (enemy.dir !== -1 && enemy.dir !== 1) || !ENEMY_STATES.includes(enemy.state)
      || enemy.w !== template.w || enemy.h !== template.h
      || !snapshotNumber(enemy.x, -TILE * 2, width + TILE * 2) || !snapshotNumber(enemy.y, -TILE * 2, height + TILE * SNAPSHOT_FOE_DROP_MARGIN)
      || !snapshotNumber(enemy.vx, -SNAPSHOT_SPEED_MAX, SNAPSHOT_SPEED_MAX) || !snapshotNumber(enemy.vy, -SNAPSHOT_SPEED_MAX, SNAPSHOT_SPEED_MAX)
      || !snapshotNumber(enemy.guard, 0, SNAPSHOT_GUARD_MAX)) return false
    enemies.push(enemy)
  }
  const readArray = <T extends object>(value: unknown, template: T, maximum: number): T[] | null => {
    if (!Array.isArray(value) || value.length > maximum) return null
    const entries: T[] = []
    for (const item of value) { const entry = snapshotShape(item, template); if (!entry) return null; entries.push(entry) }
    return entries
  }
  const fairies = readArray(runtime['fairies'], { x: 0, y: 0, phase: 0, taken: false }, world.level.items.length)
  const fireballs = readArray(runtime['fireballs'], { x: 0, y: 0, vx: 0, life: 0, super: false }, SNAPSHOT_FIREBALL_CAP)
  const shots = readArray(runtime['shots'], { x: 0, y: 0, vx: 0, life: 0 }, SNAPSHOT_SHOT_CAP)
  if (!fairies || !fireballs || !shots) return false
  const margin = TILE * SNAPSHOT_FREE_MARGIN
  if ([...fairies, ...fireballs, ...shots].some(body => !snapshotNumber(body.x, -margin, width + margin) || !snapshotNumber(body.y, -margin, height + margin))) return false
  if ([...fireballs, ...shots].some(projectile => !snapshotNumber(projectile.vx, -SNAPSHOT_SPEED_MAX, SNAPSHOT_SPEED_MAX) || !snapshotNumber(projectile.life, 0, SNAPSHOT_PROJECTILE_LIFE_MAX))) return false

  // The kit, weapon and spell are absent from a save made before the close
  // fight: they default to empty. Present but forged (an unknown id, a
  // duplicate, or a weapon or spell not in the kit) refuses the whole restore.
  const rawKit = runtime['kit']
  let kit: CombatSkillId[]
  if (rawKit === undefined) kit = []
  else {
    if (!Array.isArray(rawKit) || rawKit.length > COMBAT_SKILLS.length) return false
    const seenSkills = new Set<string>()
    for (const id of rawKit) {
      if (typeof id !== 'string' || !COMBAT_SKILLS.includes(id as CombatSkillId) || seenSkills.has(id)) return false
      seenSkills.add(id)
    }
    kit = [...rawKit] as CombatSkillId[]
  }
  const rawWeapon = runtime['weapon']
  if (rawWeapon !== undefined && rawWeapon !== null
    && (typeof rawWeapon !== 'string' || !(['sickle', 'sling'] as const).includes(rawWeapon as WeaponKind) || !kit.includes(rawWeapon as CombatSkillId))) return false
  const weapon = (rawWeapon === undefined ? null : rawWeapon) as WeaponKind | null
  const rawSpell = runtime['spell']
  if (rawSpell !== undefined && rawSpell !== null
    && (typeof rawSpell !== 'string' || !(['ward', 'ember', 'hold'] as const).includes(rawSpell as SpellKind) || !kit.includes(rawSpell as CombatSkillId))) return false
  const spell = (rawSpell === undefined ? null : rawSpell) as SpellKind | null

  spawnRoom(world) // clear effects and input only after every saved field checked out
  world.grid = grid
  world.player = player
  world.facing = runtime['facing']
  for (const key of booleans) world[key] = runtime[key] as boolean
  world.ammo = [...runtime['ammo']] as boolean[]; world.ammoCap = runtime['ammoCap']
  world.score = runtime['score']; world.lives = runtime['lives']; world.life = runtime['life']
  world.fairyCount = runtime['fairyCount']; world.sealCount = runtime['sealCount']; world.coyote = runtime['coyote']
  world.state = runtime['state'] as GameState
  world.items = items; world.mirrors = mirrors; world.enemies = enemies
  world.fairies = fairies; world.fireballs = fireballs; world.shots = shots
  world.collectedSeals = new Set(raw['collectedSeals'] as string[])
  world.groundRow = raw['groundRow']; world.fireCooldown = raw['fireCooldown']
  world.walking = false; world.jumpBuffer = 0; world.jumpHeldPrev = world.jumpActive = false
  world.playerAnim = animState(world, false)
  world.kit = kit; world.weapon = weapon; world.spell = spell
  applyBarriers(world) // derived again: a barrier's own saved stone is never trusted
  return true
}
