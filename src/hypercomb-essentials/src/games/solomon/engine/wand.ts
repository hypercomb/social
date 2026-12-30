// games/solomon/engine/wand.ts
//
// The wand: lay or lift a stone in the cell the hero faces, uncover a secret,
// and the dowsing hum that says one sleeps nearby.

import { BRICK, CRACKED, EMPTY, WALL, type Cell } from '../rooms/room-format.js'
import { bossOf, hitBoss } from './boss.js'
import { CAST_FLASH_T, RESONANCE_HOT_T, RESONANCE_WARM_T, REVEAL_POP_T, TILE } from './constants.js'
import { emitEvent } from './events.js'
import { RIFT_STIR_CELLS, STAR_CHART_RESONANCE_CELLS, WARREN_SEAL_T } from './rules-constants.js'
import { inBounds, rectOverlapsCell, rectSolid, setTile, tileAt } from './terrain.js'
import type { RoomWorld } from './types.js'
import { killEnemy, towerRules, type TowerMirror } from './world.js'

/** The cell the wand aims at: the column the hero faces, at body height
 *  standing or one row lower ducking. In the air, intent wins over position:
 *  while rising it aims one row above the takeoff row (jump and cast always
 *  reaches the stone overhead, even under a low ceiling), and it stays there
 *  through the top of the arc so the hang can never aim two rows up. Only
 *  after falling back below the takeoff row does it follow the feet again
 *  (the cast that saves a fall off a ledge). */
export function targetCell(world: RoomWorld): Cell {
  const footRow = Math.floor((world.player.y + world.player.h - 1) / TILE)
  const centerCol = Math.floor((world.player.x + world.player.w / 2) / TILE)
  let row: number
  if (world.onGround || world.ducking) row = footRow + (world.ducking ? 1 : 0)
  else if (world.player.vy < 0) row = world.groundRow - 1
  else row = Math.max(footRow, world.groundRow - 1)
  return { col: centerCol + world.facing, row }
}

export function castWand(world: RoomWorld): 'conjure' | 'dispel' | 'blocked' {
  if (world.state !== 'playing') return 'blocked'
  const { col, row } = targetCell(world)
  if (!inBounds(world, col, row)) return 'blocked'
  const t = tileAt(world, col, row)
  if (t === WALL) {
    if (!sleepingVaultDoor(world, col, row)) return 'blocked'
    // The Vault's door: a cast aimed right at it opens the arch, hum or no hum.
    world.tower!.vaultOpen = true
    world.conjureFlash = CAST_FLASH_T
    world.castLift = false
    emitEvent(world, { type: 'vault-door', cell: { col, row } })
    return 'conjure'
  }
  if (t === BRICK || t === CRACKED) {
    setTile(world, col, row, EMPTY)
    if (!revealAt(world, col, row)) pingResonance(world, col, row)
    world.conjureFlash = CAST_FLASH_T
    world.castLift = true
    emitEvent(world, { type: 'cast', cell: { col, row }, made: false })
    if (towerRules(world)) stirRifts(world, col, row)
    return 'dispel'
  }
  // A secret hides in an empty cell: the wand uncovers it instead of laying a
  // stone. (A deep secret stays asleep: the stone forms over it, and only
  // breaking that stone brings it to light.)
  const deep = world.items.some(i => !i.taken && i.hidden && i.secret && i.deep && i.col === col && i.row === row)
  if (deep && world.items.some(i => i.taken && i.relic === 'lantern')) {
    revealAt(world, col, row)
    world.conjureFlash = CAST_FLASH_T
    world.castLift = false
    return 'conjure'
  }
  if (revealSecret(world, col, row)) {
    world.conjureFlash = CAST_FLASH_T
    world.castLift = false
    emitEvent(world, { type: 'secret', cell: { col, row }, deep: false })
    return 'conjure'
  }
  // A stone laid into a boss's open weak spot is spent on the boss.
  if (world.tower?.boss && hitBoss(world, { col, row }, 'crush')) {
    world.conjureFlash = CAST_FLASH_T
    world.castLift = false
    return 'conjure'
  }
  // Never a stone inside a standing boss's body: it would wall the boss in.
  // bossOf starts the boss if no step has run yet, so a cast that comes
  // before the room's first step is refused the same way.
  const boss = bossOf(world)
  if (boss && !boss.down && rectOverlapsCell(boss.body, col, row)) return 'blocked'
  if (!ejectFromCell(world, col, row)) return 'blocked'
  setTile(world, col, row, BRICK)
  // The free span can only fill a clear gap. Never bury a find or crush a
  // foe with the distant end, and leave marked puzzle cells alone.
  if (world.ducking && world.items.some(i => i.taken && i.relic === 'bridge')) {
    const next = col + world.facing
    const here = (c: Cell) => c.col === next && c.row === row
    const marks = world.level.tower?.marks
    if (inBounds(world, next, row) && tileAt(world, next, row) === EMPTY
      && !here(world.level.door) && !world.items.some(i => !i.taken && here(i))
      && !world.mirrors.some(here) && !world.enemies.some(e => e.alive && rectOverlapsCell(e, next, row))
      && !(boss && !boss.down && rectOverlapsCell(boss.body, next, row))
      && !marks?.glints.some(here) && !marks?.rootBuds.some(here) && !marks?.crumble.some(here)
      && !marks?.sconces.some(here) && !marks?.draughts.some(here)) {
      setTile(world, next, row, BRICK)
    }
  }
  world.conjureFlash = CAST_FLASH_T
  world.castLift = false
  pingResonance(world, col, row)
  emitEvent(world, { type: 'cast', cell: { col, row }, made: true })
  for (const e of world.enemies) {
    if (e.alive && e.kind !== 'panel' && rectOverlapsCell(e, col, row)) killEnemy(world, e, 'crush')
  }
  if (towerRules(world)) stirRifts(world, col, row)
  return 'conjure'
}

/** A live Vault door that is still shut: a Tower room's marked door cell. */
function sleepingVaultDoor(world: RoomWorld, col: number, row: number): boolean {
  const door = world.level.tower?.marks.vaultDoor
  return !!world.tower && !world.tower.vaultOpen && !!door && door.col === col && door.row === row
}

/** Under the Tower's rules a stone laid or lifted near an echo rift stirs it
 *  (one echo for each stir), and a stone laid on a warren's hole seals it. */
export function stirRifts(world: RoomWorld, col: number, row: number): void {
  const laid = tileAt(world, col, row) === BRICK
  for (const m of world.mirrors as TowerMirror[]) {
    if (!m.towerRift) continue
    if (m.kind === 'demonhead' && Math.max(Math.abs(m.col - col), Math.abs(m.row - row)) <= RIFT_STIR_CELLS) m.towerRift.stirred = true
    if (m.kind === 'saramandor' && laid && m.col === col && m.row === row) m.towerRift.seal = WARREN_SEAL_T
  }
}

/** A stone laid where the hero stands pushes the hero out the back, if there
 *  is room. False when there is none. */
export function ejectFromCell(world: RoomWorld, col: number, row: number): boolean {
  const p = world.player
  if (!rectOverlapsCell(p, col, row)) return true
  const nx = world.facing > 0 ? col * TILE - p.w : (col + 1) * TILE
  if (rectSolid(world, nx, p.y, p.w, p.h)) return false
  p.x = nx
  p.vx = 0
  return true
}

/** Uncover hidden pickups in a broken stone's cell. A walled-in deep secret
 *  pays out as a found secret, not a plain reveal. True if anything came to light. */
export function revealAt(world: RoomWorld, col: number, row: number): boolean {
  let found = false
  for (const it of world.items) {
    if (!it.taken && it.hidden && it.col === col && it.row === row) {
      it.hidden = false
      it.reveal = REVEAL_POP_T
      found = true
      if (it.secret) emitEvent(world, { type: 'secret', cell: { col, row }, deep: !!it.deep })
      else emitEvent(world, { type: 'reveal', cell: { col, row }, deep: !!it.deep })
    }
  }
  return found
}

/** Uncover a secret (a hidden pickup in an empty cell) the wand aims at. Deep
 *  ones stay asleep here, so the cast walls them in. True if anything showed. */
export function revealSecret(world: RoomWorld, col: number, row: number): boolean {
  let found = false
  for (const it of world.items) {
    if (!it.taken && it.hidden && it.secret && !it.deep && it.col === col && it.row === row) { it.hidden = false; it.reveal = REVEAL_POP_T; found = true }
  }
  return found
}

/** The dowsing hum: a cast within two cells of a sleeping secret (or a shut
 *  Vault door) makes the wand ring, and within one it rings hot. It never
 *  names the cell. With dowsing off it never rings; under the Tower's rules a
 *  star chart in hand widens its reach. */
export function pingResonance(world: RoomWorld, col: number, row: number): void {
  if (!world.rules.dowsing) return
  let d = Infinity
  for (const it of world.items) {
    if (it.taken || !it.hidden || !it.secret) continue
    d = Math.min(d, Math.max(Math.abs(it.col - col), Math.abs(it.row - row)))
  }
  const door = world.level.tower?.marks.vaultDoor
  if (door && sleepingVaultDoor(world, door.col, door.row)) d = Math.min(d, Math.max(Math.abs(door.col - col), Math.abs(door.row - row)))
  if (d > resonanceReach(world)) return
  emitEvent(world, { type: 'resonance', cell: { col, row }, hot: d <= 1 })
  world.resonanceHot = d <= 1
  world.resonanceT = d <= 1 ? RESONANCE_HOT_T : RESONANCE_WARM_T
}

/** How many cells the dowsing hum reaches in this room. */
export function resonanceReach(world: RoomWorld): number {
  const reach = world.rules.resonanceCells
  return towerRules(world) && world.zodiacHeld ? Math.max(reach, STAR_CHART_RESONANCE_CELLS) : reach
}
