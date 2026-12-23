// games/solomon/engine/hush.ts
//
// The Hush: the close fight. Once the hero has read the Stele of the Stand, a
// fighter close enough (and, for every kind but the flying owlet, level
// enough) opens a Hush: time bends (the world and every other foe slow to a
// quarter; the marked foe and every shot hold near two thirds; the hero never
// slows) while the two trade blows. It also holds the weapons, the spells and
// the steles, chests and barriers that hand them out. The murk, the fizz, the
// echo and the watch glyph never qualify.

import type { CombatSkillId, SpellKind, WeaponKind } from '../rooms/room-format.js'
import {
  DUEL_BONUS, EMBER_COST, FOE_TEMPO, HOLD_COST, HOLD_FOE, HOLD_STILL, HURT_FLASH_T, HURT_SAND, HUSH_BAND,
  HUSH_BREAK, HUSH_LINGER, HUSH_MAX, HUSH_REACH, HUSH_REST, INTERACT_REACH, KNOCK_VX, KNOCK_VY, MERCY_T,
  PARRY_BONUS, SLING_CATCH, SLING_HIT_PAD, SLING_RANGE, SLING_SPEED, SPELL_CD, STAGGER_LONG, STAGGER_T,
  STRIKE_CD, STRIKE_REACH, TEMPO_IN, TEMPO_OUT, TILE, WARD_PERFECT, WARD_T, WORLD_TEMPO,
} from './constants.js'
import { emitEvent } from './events.js'
import { takeItem } from './items.js'
import { rectOverlapsCell, solidAt } from './terrain.js'
import { FIGHTERS, type Enemy, type Item, type RoomWorld } from './types.js'
import { targetCell } from './wand.js'
import { applyBarriers, killEnemy, loseLife } from './world.js'

// The time lock eases in on a smoothstep curve: k * k * (3 - 2 * k).
const SMOOTHSTEP_CUBIC = 3

/** Swing the sickle (close, ahead of the hero) or throw the sling (a disc that
 *  comes home, one in flight at a time). Blocked with no weapon held, on
 *  cooldown, off duty, or with a disc already out. */
export function strikeWeapon(world: RoomWorld): WeaponKind | 'blocked' {
  if (world.state !== 'playing' || !world.weapon || world.strikeCd > 0) return 'blocked'
  if (world.weapon === 'sickle') {
    world.strikeCd = STRIKE_CD.sickle
    emitEvent(world, { type: 'strike' })
    const p = world.player
    const bx = world.facing > 0 ? p.x + p.w : p.x - STRIKE_REACH
    for (const e of world.enemies) {
      if (!e.alive) continue
      if (bx < e.x + e.w && bx + STRIKE_REACH > e.x && p.y < e.y + e.h && p.y + p.h > e.y) hitEnemy(world, e, 1, 'blade')
    }
    return 'sickle'
  }
  if (world.sling) return 'blocked'
  const p = world.player
  world.sling = { x: p.x + p.w / 2, y: p.y + p.h / 2, vx: world.facing * SLING_SPEED, life: SLING_RANGE, hit: new Set() }
  emitEvent(world, { type: 'strike' })
  return 'sling'
}

/** Cast the held spell. The ward opens a parry window; the ember burns the two
 *  cells ahead; the hold stops the world (and, in a Hush, the marked foe
 *  longer). The ember and the hold refuse with 'no-sand' rather than burn the
 *  candle below nothing. */
export function castHeldSpell(world: RoomWorld): SpellKind | 'blocked' | 'no-sand' {
  if (world.state !== 'playing' || !world.spell || world.spellCd > 0) return 'blocked'
  if (world.spell === 'ember' && world.life <= EMBER_COST + 1) return 'no-sand'
  if (world.spell === 'hold' && world.life <= HOLD_COST + 1) return 'no-sand'
  world.spellCd = SPELL_CD[world.spell]
  if (world.spell === 'ward') {
    world.wardT = WARD_T
  } else if (world.spell === 'ember') {
    world.life -= EMBER_COST
    const a = targetCell(world), b = { col: a.col + world.facing, row: a.row }
    emitEvent(world, { type: 'ember', cell: a })
    for (const e of world.enemies) {
      if (!e.alive) continue
      if (rectOverlapsCell(e, a.col, a.row) || rectOverlapsCell(e, b.col, b.row)) hitEnemy(world, e, 2, 'spell')
    }
  } else {
    world.life -= HOLD_COST
    world.stillT = HOLD_STILL
    if (world.battle) world.holdT = HOLD_FOE
  }
  return world.spell
}

/** Cycle to the next weapon held (nothing with none). */
export function nextWeapon(world: RoomWorld): WeaponKind | null {
  const owned = (['sickle', 'sling'] as const).filter(w => world.kit.includes(w))
  if (!owned.length) return null
  world.weapon = owned[(owned.indexOf(world.weapon as WeaponKind) + 1) % owned.length]!
  return world.weapon
}

/** Cycle to the next spell held (nothing with none). */
export function nextSpell(world: RoomWorld): SpellKind | null {
  const owned = (['ward', 'ember', 'hold'] as const).filter(s => world.kit.includes(s))
  if (!owned.length) return null
  world.spell = owned[(owned.indexOf(world.spell as SpellKind) + 1) % owned.length]!
  return world.spell
}

/** Take up a skill already learned. False if it is not held, or for the
 *  stance, which has no slot. */
export function equipSkill(world: RoomWorld, id: CombatSkillId): boolean {
  if (!world.kit.includes(id)) return false
  if (id === 'sickle' || id === 'sling') { world.weapon = id; return true }
  if (id === 'ward' || id === 'ember' || id === 'hold') { world.spell = id; return true }
  return false   // the stance has no slot
}

/** The nearest stele or chest within reach. They are lasting landmarks (never
 *  taken away), so a second E always finds one again to read it once more. */
export function nearInteractable(world: RoomWorld): (Item & { kind: 'stele' | 'chest' }) | null {
  const p = world.player
  const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2
  let best: (Item & { kind: 'stele' | 'chest' }) | null = null
  let bestD = Infinity
  for (const it of world.items) {
    if (it.kind !== 'stele' && it.kind !== 'chest') continue
    const cx = it.col * TILE + TILE / 2, cy = it.row * TILE + TILE / 2
    const d = Math.hypot(pcx - cx, pcy - cy)
    if (d <= INTERACT_REACH && d < bestD) { bestD = d; best = it as Item & { kind: 'stele' | 'chest' } }
  }
  return best
}

/** E beside a stele or a chest: 'read' or 'taken' the first time (and the kit
 *  grows), 'again' every time after (never taught twice; the shell shows the
 *  words once more). Nothing out of reach or off duty. */
export function interactNear(world: RoomWorld): { kind: 'read' | 'taken' | 'again'; id: CombatSkillId } | null {
  if (world.state !== 'playing') return null
  const it = nearInteractable(world)
  if (!it || !it.gives) return null
  const id = it.gives
  const already = world.kit.includes(id)
  if (!already) { it.taken = true; learnSkill(world, id) }
  const kind: 'read' | 'taken' | 'again' = already ? 'again' : (it.kind === 'chest' ? 'taken' : 'read')
  emitEvent(world, { type: 'got', id, kind })
  return { kind, id }
}

/** Grow the lasting kit (once) and stand or open every barrier again: one may
 *  be sealing the very room the hero is in. */
export function learnSkill(world: RoomWorld, id: CombatSkillId): void {
  if (world.kit.includes(id)) return
  world.kit.push(id)
  applyBarriers(world)
}

/** The nearest fighter a Hush can mark: alive, a fighter kind, within reach
 *  (and level enough, unless it flies), and NOT already touching the hero: a
 *  foe already on top of her is a plain hit, never a Hush. */
export function foeNear(world: RoomWorld): Enemy | null {
  const p = world.player
  const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2
  let best: Enemy | null = null
  let bestD = Infinity
  for (const e of world.enemies) {
    if (!e.alive || !FIGHTERS.has(e.kind)) continue
    const ecx = e.x + e.w / 2, ecy = e.y + e.h / 2
    const d = Math.hypot(pcx - ecx, pcy - ecy)
    if (d > HUSH_REACH) continue
    if (e.kind !== 'neul' && Math.abs(pcy - ecy) > HUSH_BAND) continue
    if (p.x < e.x + e.w && p.x + p.w > e.x && p.y < e.y + e.h && p.y + p.h > e.y) continue
    if (d < bestD) { bestD = d; best = e }
  }
  return best
}

/** The Hush's own step: it opens on nearness (once the Stand is learned and any
 *  rest has passed), then closes, trades and parts on the eased time lock. It
 *  returns the two speed shares the step scales its clocks by; the hero's own
 *  clock never comes through here. */
export function updateBattle(world: RoomWorld, dt: number): { world: number; foe: number } {
  if (!world.battle) {
    const next = world.hushEnabled && world.kit.includes('stand') && world.hushRest <= 0 ? foeNear(world) : null
    if (next) {
      world.battle = { foe: next, phase: 'closing', t: 0, age: 0, k: 0, partedFor: 0, end: null }
      emitEvent(world, { type: 'hush-open', cell: { col: Math.floor((next.x + next.w / 2) / TILE), row: Math.floor((next.y + next.h / 2) / TILE) } })
    }
    return { world: 1, foe: 1 }
  }
  const b = world.battle
  b.t += dt; b.age += dt
  if (b.phase === 'closing' && (b.k = Math.min(1, b.k + dt / TEMPO_IN)) >= 1) { b.phase = 'exchange'; b.t = 0 }
  else if (b.phase === 'parting' && (b.k = Math.max(0, b.k - dt / TEMPO_OUT)) <= 0) {
    const rest = b.end === 'hurt' || b.end === 'stalemate'
    world.battle = null
    if (rest) world.hushRest = HUSH_REST
    return { world: 1, foe: 1 }
  }
  if (b.phase === 'exchange') {
    if (!b.foe.alive) {
      world.score += DUEL_BONUS
      emitEvent(world, { type: 'duel-won' })
      world.hushEnd = b.end = 'won'
      emitEvent(world, { type: 'hush-end', end: 'won' })
      const next = foeNear(world)
      if (next) { b.foe = next; b.partedFor = 0 } else { b.phase = 'parting'; b.t = 0 }
    } else {
      const d = Math.hypot((world.player.x + world.player.w / 2) - (b.foe.x + b.foe.w / 2), (world.player.y + world.player.h / 2) - (b.foe.y + b.foe.h / 2))
      b.partedFor = d > HUSH_BREAK ? b.partedFor + dt : 0
      if (b.partedFor >= HUSH_LINGER) {
        b.phase = 'parting'; b.t = 0; world.hushEnd = b.end = 'parted'
        emitEvent(world, { type: 'hush-end', end: 'parted' })
      } else if (b.age >= HUSH_MAX) {
        b.phase = 'parting'; b.t = 0; world.hushEnd = b.end = 'stalemate'; world.hushRest = HUSH_REST
        emitEvent(world, { type: 'hush-end', end: 'stalemate' })
      }
    }
  }
  // With the slow tempo switched off the duel still runs; only time keeps its pace.
  if (!world.rules.hushSlow) return { world: 1, foe: 1 }
  const s = b.k * b.k * (SMOOTHSTEP_CUBIC - 2 * b.k)
  return { world: 1 - s * (1 - WORLD_TEMPO), foe: 1 - s * (1 - FOE_TEMPO) }
}

/** Hurt a foe by `power`, killing it once its guard runs out. Puzzle kills
 *  (crush, drop, ember) never come here: they ignore guard. The fizz is batted
 *  back (no guard spent, no kill); the watch glyph clangs and stays. */
export function hitEnemy(world: RoomWorld, e: Enemy, power: number, cause: 'blade' | 'spell'): void {
  if (!e.alive) return
  if (e.kind === 'panel') { emitEvent(world, { type: 'clang' }); return }
  if (e.kind === 'sparkball') { e.vx = -e.vx; e.vy = -Math.abs(e.vy); emitEvent(world, { type: 'bat' }); return }
  e.guard -= power
  if (e.guard <= 0) { killEnemy(world, e, cause); return }
  e.state = 'stagger'
  e.stateT = STAGGER_T
  emitEvent(world, { type: 'stagger', cell: { col: Math.floor((e.x + e.w / 2) / TILE), row: Math.floor((e.y + e.h / 2) / TILE) } })
}

/** The ward's answer: a hit staggers its source instead of hurting the hero.
 *  No guard is spent (a parry, not an attack). Caught late in the windup it
 *  staggers longer and scores. */
export function wardParry(world: RoomWorld, e: Enemy): void {
  const perfect = e.telegraph >= WARD_PERFECT
  e.state = 'stagger'
  e.stateT = perfect ? STAGGER_LONG : STAGGER_T
  if (perfect) world.score += PARRY_BONUS
  emitEvent(world, { type: 'parry' })
  world.wardT = 0
}

/** A hurt in a Hush (the marked foe's touch, or any shot): candle and a
 *  knockback instead of a life, with a moment of mercy so standing in contact
 *  does not drain every step. A candle spent by it is still a lost life. */
export function hurtHero(world: RoomWorld, byFoe: boolean): void {
  if (world.mercy > 0) return
  world.mercy = MERCY_T
  world.hurtFlash = HURT_FLASH_T
  world.hurtCount += 1
  emitEvent(world, { type: 'hurt' })
  const p = world.player
  p.vx = -world.facing * KNOCK_VX
  p.vy = -KNOCK_VY
  if (world.battle) {
    const b = world.battle
    if (byFoe) { b.foe.state = 'stagger'; b.foe.stateT = STAGGER_T }
    b.end = 'hurt'
    b.phase = 'parting'
    b.t = 0
    emitEvent(world, { type: 'hush-end', end: 'hurt' })
  }
  world.life -= HURT_SAND
  if (world.life <= 0) { world.life = 0; loseLife(world, 'hurt') }
}

/** The sling disc's flight: out to its range (or a wall), then home to where
 *  the hero is now, caught close by. One disc at a time, one hit per foe a
 *  flight, and it fetches any plain pickup it crosses. */
export function updateSling(world: RoomWorld, dt: number): void {
  const s = world.sling
  if (!s) return
  if (s.life > 0) {
    s.life -= Math.abs(s.vx) * dt
    const nx = s.x + s.vx * dt
    if (s.life <= 0 || solidAt(world, Math.floor(nx / TILE), Math.floor(s.y / TILE))) s.life = 0
    else s.x = nx
  } else {
    const cx = world.player.x + world.player.w / 2, cy = world.player.y + world.player.h / 2
    const dx = cx - s.x, dy = cy - s.y, d = Math.hypot(dx, dy)
    if (d <= SLING_CATCH) { world.sling = null; emitEvent(world, { type: 'catch' }); world.strikeCd = STRIKE_CD.sling; return }
    const step = Math.min(d, SLING_SPEED * dt)
    s.x += (dx / d) * step; s.y += (dy / d) * step
  }
  for (const e of world.enemies) {
    if (!e.alive || s.hit.has(e)) continue
    if (Math.abs(s.x - (e.x + e.w / 2)) < e.w / 2 + SLING_HIT_PAD && Math.abs(s.y - (e.y + e.h / 2)) < e.h / 2 + SLING_HIT_PAD) {
      s.hit.add(e); hitEnemy(world, e, 1, 'blade')
    }
  }
  const col = Math.floor(s.x / TILE), row = Math.floor(s.y / TILE)
  for (const it of world.items) {
    if (it.taken || it.hidden || it.kind === 'stele' || it.kind === 'chest' || it.kind === 'barrier') continue
    if (it.col === col && it.row === row) takeItem(world, it)
  }
}
