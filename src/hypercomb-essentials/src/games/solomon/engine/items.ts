// games/solomon/engine/items.ts
//
// Pickups, wisps, the ember roll and the door.

import {
  DOOR_BONUS, FAIRY_DRIFT, FAIRY_IDLE_BOB, FAIRY_ORBIT_LIFT, FAIRY_ORBIT_X, FAIRY_ORBIT_X_RATE,
  FAIRY_ORBIT_Y, FAIRY_ORBIT_Y_RATE, FAIRY_PHASE_RATE, FAIRY_PICK_BOX, ITEM_SCORE, LIFE_FULL, LIFE_HALF,
  TILE,
} from './constants.js'
import { emitEvent } from './events.js'
import { DIAL_SECONDS, GEM_SUN_SECONDS, KEY_MOON_SECONDS } from './rules-constants.js'
import { rectOverlapsCell } from './terrain.js'
import type { Cell } from '../rooms/room-format.js'
import type { Item, RoomWorld } from './types.js'
import { sealKey, towerRules } from './world.js'

/** Touch pickups, catch wisps, open the door once the key is gone, and win
 *  the room by walking through it. */
export function updateCollectibles(world: RoomWorld, dt: number): void {
  const p = world.player
  for (const it of world.items) {
    if (it.reveal > 0) it.reveal = Math.max(0, it.reveal - dt)   // the reveal pop plays out on the plain clock, even in a stilled room
    // Steles and chests open only with E: a reveal must never snap one open
    // on a touch in the air. A barrier is never a pickup.
    if (it.taken || it.hidden || it.kind === 'stele' || it.kind === 'chest' || it.kind === 'barrier') continue
    if (rectOverlapsCell(p, it.col, it.row)) takeItem(world, it)
  }
  for (const f of world.fairies) {
    if (f.taken) continue
    if (p.x < f.x + FAIRY_PICK_BOX && p.x + p.w > f.x - FAIRY_PICK_BOX && p.y < f.y + FAIRY_PICK_BOX && p.y + p.h > f.y - FAIRY_PICK_BOX) {
      f.taken = true
      gainFairy(world)
    }
  }
  if (!world.items.some(i => i.kind === 'key')) world.doorOpen = true

  // The Vault's way out: reaching it ends the room, as a spent candle does there.
  const out = world.level.tower?.marks.vaultExit
  if (out && rectOverlapsCell(p, out.col, out.row)) { world.state = 'complete'; return }

  const d = world.level.door
  if (!world.level.interconnected && world.doorOpen && rectOverlapsCell(p, d.col, d.row)) {
    world.score += DOOR_BONUS
    world.state = 'won'
    emitEvent(world, { type: 'room-won' })
  }
}

export function takeItem(world: RoomWorld, it: Item): void {
  it.taken = true
  emitEvent(world, { type: 'pickup', cell: { col: it.col, row: it.row }, kind: it.kind })
  switch (it.kind) {
    case 'key':
      world.doorOpen = true
      world.score += ITEM_SCORE.key
      if (world.rules.keyMoon && towerRules(world)) world.tower.moon = Math.max(world.tower.moon, KEY_MOON_SECONDS)
      break
    case 'jewel':
      world.score += it.value ?? ITEM_SCORE.jewel
      if (world.rules.gemSun && towerRules(world)) world.tower.sun = Math.max(world.tower.sun, GEM_SUN_SECONDS)
      break
    case 'treasure':
      world.score += it.value ?? ITEM_SCORE.treasure
      if (world.rules.purseEmber && it.value !== 0 && towerRules(world)) addAmmo(world, true)
      break
    case 'bell':          world.score += ITEM_SCORE.bell; freeFairy(world, towerRules(world) ? it : world.level.door); break
    case 'jar':           addAmmo(world, false); world.score += ITEM_SCORE.jar; break
    case 'superjar':      addAmmo(world, true); world.score += ITEM_SCORE.superjar; break
    case 'scroll':        world.ammoCap = Math.min(world.rules.emberCap, world.ammoCap + 1); world.score += ITEM_SCORE.scroll; break
    case 'hourglass':     world.life = LIFE_FULL; world.score += ITEM_SCORE.hourglass; break
    case 'hourglassHalf': world.life = LIFE_HALF; world.score += ITEM_SCORE.hourglassHalf; break
    case 'fairy':         gainFairy(world); break
    case 'life':          world.lives += 1; world.score += ITEM_SCORE.life; break
    case 'seal':          world.collectedSeals.add(sealKey(it)); world.sealCount += 1; world.score += ITEM_SCORE.seal; break
    case 'zodiac':        world.zodiacHeld = true; world.score += ITEM_SCORE.zodiac; break
    case 'wings':         world.wingsHeld = true; world.score += ITEM_SCORE.wings; break
    case 'pageTime':      world.pageTime = true; world.score += ITEM_SCORE.pageTime; if (towerRules(world)) world.tower.sun = DIAL_SECONDS; break
    case 'pageSpace':     world.pageSpace = true; world.score += ITEM_SCORE.pageSpace; if (towerRules(world)) world.tower.moon = DIAL_SECONDS; break
    case 'princess':      world.score += ITEM_SCORE.princess; world.state = 'won'; emitEvent(world, { type: 'room-won' }); break  // reaching her clears the room
  }
}

/** A chime frees a wisp: at the door, or under the Tower's rules at the
 *  chime's own cell. */
export function freeFairy(world: RoomWorld, at: Cell = world.level.door): void {
  world.fairies.push({ x: at.col * TILE + TILE / 2, y: at.row * TILE + TILE / 2, phase: 0, taken: false })
}

/** A caught wisp; enough of them (the room's wisps a life) make a spare candle. */
export function gainFairy(world: RoomWorld): void {
  world.fairyCount += 1
  const perLife = world.rules.wispsPerLife
  if (world.fairyCount >= perLife) { world.fairyCount -= perLife; world.lives += 1 }
}

/** Wisps are drawn to sleeping magic: a freed wisp drifts toward the nearest
 *  sleeping secret and circles near it, never on the cell itself, until the
 *  hero catches her. With no secret left (or with dowsing off) she bobs where
 *  she was freed. */
export function updateFairies(world: RoomWorld, dt: number): void {
  for (const f of world.fairies) {
    if (f.taken) continue
    f.phase += dt
    let sx = 0, sy = 0, best = Infinity
    for (const it of world.rules.dowsing ? world.items : []) {
      if (it.taken || !it.hidden || !it.secret) continue
      const cx = it.col * TILE + TILE / 2, cy = it.row * TILE + TILE / 2
      const d = (cx - f.x) * (cx - f.x) + (cy - f.y) * (cy - f.y)
      if (d < best) { best = d; sx = cx; sy = cy }
    }
    if (best === Infinity) { f.y += Math.sin(f.phase * FAIRY_PHASE_RATE) * FAIRY_IDLE_BOB * dt; continue }
    // her wander point orbits a tile or so out from the secret, off centre
    const tx = sx + Math.cos(f.phase * FAIRY_ORBIT_X_RATE) * TILE * FAIRY_ORBIT_X
    const ty = sy + Math.sin(f.phase * FAIRY_ORBIT_Y_RATE) * TILE * FAIRY_ORBIT_Y - TILE * FAIRY_ORBIT_LIFT
    const dx = tx - f.x, dy = ty - f.y
    const dist = Math.hypot(dx, dy)
    const step = Math.min(dist, FAIRY_DRIFT * dt)
    if (dist > 1) { f.x += (dx / dist) * step; f.y += (dy / dist) * step }
  }
}

/** Push an ember onto the roll (dropped when it is full). `isSuper` = brimming. */
export function addAmmo(world: RoomWorld, isSuper: boolean): void {
  if (world.ammo.length >= world.ammoCap) return
  world.ammo.push(isSuper)
}
