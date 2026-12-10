// games/solomon/engine/foes.ts
//
// The foes, the rifts that spawn them, and what happens when one touches the
// hero. Each kind is a small timed machine: every attack is shown before it
// lands (the art draws `telegraph`), and nothing is left to chance.

import { BRICK, CRACKED, EMPTY, WALL } from '../rooms/room-format.js'
import {
  DHEAD_BOB, DHEAD_BOB_RATE, DHEAD_DART_MULT, DHEAD_DART_T, DHEAD_DRIFT_T, DHEAD_WINDUP, DHEAD_WINDUP_SPEED,
  DRAGON_BURST_GAP, DRAGON_BURST_N, DRAGON_FIRE_CD, DRAGON_RECOVER, DRAGON_WINDUP, DROP_KILL, FIRE_LIFE, FOE_TUNING,
  GARGOIL_FIRE_CD, GARGOIL_RECOVER, GARGOIL_SCAN_T, GARGOIL_WINDUP, GHOST_BOB, GHOST_BOB_RATE, GHOST_HUNT_MULT,
  GHOST_HUNT_RANGE, GHOST_STUN_T, GOBLIN_CHARGE_CD, GOBLIN_CHARGE_MULT, GOBLIN_CHARGE_RANGE, GOBLIN_CHARGE_T,
  GOBLIN_PUNCH_RECOVER, GOBLIN_PUNCH_WINDUP, GOBLIN_RECOVER, GOBLIN_SIGHT, GOBLIN_SMASH_CD, GOBLIN_WINDUP, GRAVITY,
  MAX_FALL, MIRROR_CAP, MIRROR_INTERVAL, MIRROR_TELEGRAPH, NEUL_BOB, NEUL_BOB_RATE, NEUL_DRIFT, NEUL_RISE,
  NEUL_RISE_BAND, NEUL_RISE_T, NEUL_SWOOP_CD, NEUL_SWOOP_MULT, NEUL_SWOOP_RANGE, NEUL_SWOOP_T, NEUL_WAKE_MULT,
  NEUL_WAKE_RANGE, NEUL_WINDUP, PANEL_FIRE_CD, PANEL_WINDUP, ROW_BAND, SARA_FLEE_MULT, SARA_FLEE_T, SARA_WINDUP,
  SARAMANDOR_FIRE_CD, SHOT_BOX, SHOT_HEIGHT, SIGHT_BAND, SMASH_PUNCH_T, SPARK_BOUNCES, SPARK_SUPER_MULT, SPARK_SUPER_T,
  SPARK_VY_RATIO, SPARK_WINDUP, TILE,
} from './constants.js'
import { emitEvent } from './events.js'
import { fireShot } from './fire.js'
import { hurtHero, wardParry } from './hush.js'
import { grounded, moveYSimple, rectSolid, roomHeight, setTile, solidAt, tileAt } from './terrain.js'
import type { Enemy, RoomWorld } from './types.js'
import { revealAt } from './wand.js'
import { killEnemy, loseLife, makeEnemy } from './world.js'

/** `dt` is the world's clock, which every foe uses; `foeDt` is the Hush's own
 *  slower clock for the ONE marked foe. No other foe, rift or wisp sees it. */
export function updateFoes(world: RoomWorld, dt: number, foeDt: number): void {
  for (const e of world.enemies) {
    if (!e.alive) { if (e.squash > 0) e.squash = Math.max(0, e.squash - dt); continue }
    const edt = world.battle && world.battle.foe === e ? foeDt : dt
    switch (e.kind) {
      case 'ghost': updateGhost(world, e, edt); break
      case 'neul': updateNeul(world, e, edt); break
      case 'sparkball': updateSparkball(world, e, edt); break
      case 'demonhead': updateDemonhead(world, e, edt); break
      case 'panel': updatePanel(world, e, edt); break
      default: updateWalker(world, e, edt); break   // imp, kiln face, tortoise, hare
    }
  }
  world.enemies = world.enemies.filter(e => e.alive || e.squash > 0)
}

/** Ground foes: gravity and the drop kill first, then the kind's machine. A
 *  staggered walker still falls but its own mind pauses. */
export function updateWalker(world: RoomWorld, e: Enemy, dt: number): void {
  e.vy = Math.min(e.vy + GRAVITY * dt, MAX_FALL)
  const before = e.y
  if (!grounded(world, e) && e.airY === null) e.airY = before
  moveYSimple(world, e, e.vy * dt)
  const standing = grounded(world, e)
  if (standing && e.airY !== null) {
    if (e.y - e.airY > DROP_KILL) { killEnemy(world, e, 'drop'); return }
    e.airY = null
  }
  if (e.y > roomHeight(world) + TILE) { killEnemy(world, e, 'drop'); return }

  if (e.smashCd > 0) e.smashCd -= dt
  if (e.fireCd > 0) e.fireCd -= dt
  if (e.stateT > 0) e.stateT -= dt

  if (e.state === 'stagger') {
    e.telegraph = 0
    if (e.stateT <= 0) e.state = 'patrol'
    return
  }

  switch (e.kind) {
    case 'gargoil': updateGargoil(world, e, dt, standing); break
    case 'dragon': updateDragon(world, e, dt, standing); break
    case 'saramandor': updateSaramandor(world, e, dt, standing); break
    default: updateGoblin(world, e, dt, standing); break
  }
}

// ── what a walker sees ──────────────────────────────────────────────────────

export function aheadInfo(world: RoomWorld, e: Enemy): { col: number; row: number; wallAhead: boolean; brickAhead: boolean; groundAhead: boolean } {
  const aheadX = e.dir > 0 ? e.x + e.w + 1 : e.x - 1
  const col = Math.floor(aheadX / TILE)
  const row = Math.floor((e.y + e.h / 2) / TILE)
  const footRow = Math.floor((e.y + e.h + 2) / TILE)
  const t = tileAt(world, col, row)
  return {
    col, row,
    wallAhead: t === WALL || t === BRICK || t === CRACKED,
    brickAhead: t === BRICK || t === CRACKED,
    groundAhead: solidAt(world, col, footRow),
  }
}

export function walk(world: RoomWorld, e: Enemy, dt: number, speed: number): void {
  const nx = e.x + e.dir * speed * dt
  if (!rectSolid(world, nx, e.y, e.w, e.h)) { e.x = nx; e.anim += dt * speed }
  else e.dir = -e.dir as 1 | -1
}

/** Which way the hero is from the foe. */
export function heroDir(world: RoomWorld, e: Enemy): 1 | -1 {
  return (world.player.x + world.player.w / 2) >= (e.x + e.w / 2) ? 1 : -1
}

export function seesHero(world: RoomWorld, e: Enemy, range: number): boolean {
  const dx = (world.player.x + world.player.w / 2) - (e.x + e.w / 2)
  const sameBand = Math.abs((world.player.y + world.player.h) - (e.y + e.h)) < SIGHT_BAND
  return Math.abs(dx) < range && sameBand
}

export function facingHero(world: RoomWorld, e: Enemy): boolean { return Math.sign(world.player.x - e.x) === e.dir }

export function sameRow(world: RoomWorld, e: Enemy): boolean {
  return Math.abs((world.player.y + world.player.h) - (e.y + e.h)) < ROW_BAND
}

/** A foe smashes the stone in a cell: it breaks, and whatever slept in it shows. */
function smashStone(world: RoomWorld, col: number, row: number): void {
  setTile(world, col, row, EMPTY)
  revealAt(world, col, row)
  world.smashCell = { col, row }
  world.smashFlash = SMASH_PUNCH_T
  emitEvent(world, { type: 'smash', cell: world.smashCell })
}

// ── the walkers ─────────────────────────────────────────────────────────────

/** The imp: the brute that commits. It patrols (and walks off ledges, so it
 *  can be dropped), chases on sight, then winds up and CHARGES in a locked
 *  direction, straight off a ledge if baited. Its stone punches wind up too. */
export function updateGoblin(world: RoomWorld, e: Enemy, dt: number, standing: boolean): void {
  e.telegraph = 0
  switch (e.state) {
    case 'chase': {
      if (!seesHero(world, e, GOBLIN_SIGHT * 2)) { e.state = 'patrol'; break }
      if (standing) e.dir = heroDir(world, e)
      const ahead = aheadInfo(world, e)
      if (standing && ahead.brickAhead && e.smashCd <= 0) { e.state = 'punch'; e.stateT = GOBLIN_PUNCH_WINDUP; break }
      if (standing && e.fireCd <= 0 && seesHero(world, e, GOBLIN_CHARGE_RANGE)) {
        e.dir = heroDir(world, e)
        e.state = 'windup'; e.stateT = GOBLIN_WINDUP
        break
      }
      walk(world, e, dt, FOE_TUNING.goblin.speed)
      break
    }
    case 'punch': {
      e.telegraph = 1 - Math.max(0, e.stateT) / GOBLIN_PUNCH_WINDUP
      if (e.stateT > 0) break
      const ahead = aheadInfo(world, e)
      if (ahead.brickAhead) {
        smashStone(world, ahead.col, ahead.row)
        e.smashCd = GOBLIN_SMASH_CD
      }
      e.state = 'recover'; e.stateT = GOBLIN_PUNCH_RECOVER
      break
    }
    case 'windup':
      e.telegraph = 1 - Math.max(0, e.stateT) / GOBLIN_WINDUP
      if (e.stateT <= 0) { e.state = 'attack'; e.stateT = GOBLIN_CHARGE_T; e.fireCd = GOBLIN_CHARGE_CD }
      break
    case 'attack': {
      e.telegraph = 1
      const nx = e.x + e.dir * FOE_TUNING.goblin.speed * GOBLIN_CHARGE_MULT * dt
      if (rectSolid(world, nx, e.y, e.w, e.h)) { e.state = 'recover'; e.stateT = GOBLIN_RECOVER; break }
      e.x = nx
      e.anim += dt * FOE_TUNING.goblin.speed * GOBLIN_CHARGE_MULT
      if (e.stateT <= 0) { e.state = 'recover'; e.stateT = GOBLIN_RECOVER }
      break
    }
    case 'recover':
      if (e.stateT <= 0) e.state = 'patrol'
      break
    default: {
      if (standing && seesHero(world, e, GOBLIN_SIGHT)) { e.state = 'chase'; break }
      walk(world, e, dt, FOE_TUNING.goblin.speed)
      break
    }
  }
}

/** The kiln face: a sentry with a rhythm. It stands and looks at walls and
 *  ledges before turning, and every shot winds up first. */
export function updateGargoil(world: RoomWorld, e: Enemy, dt: number, standing: boolean): void {
  e.telegraph = 0
  switch (e.state) {
    case 'scan':
      if (e.stateT <= 0) { e.dir = -e.dir as 1 | -1; e.state = 'patrol' }
      break
    case 'windup':
      e.telegraph = 1 - Math.max(0, e.stateT) / GARGOIL_WINDUP
      if (e.stateT <= 0) {
        fireShot(world, e.dir > 0 ? e.x + e.w : e.x, e.y + e.h * SHOT_HEIGHT, e.dir)
        e.fireCd = GARGOIL_FIRE_CD
        e.state = 'recover'; e.stateT = GARGOIL_RECOVER
      }
      break
    case 'recover':
      if (e.stateT <= 0) e.state = 'patrol'
      break
    default: {
      if (e.fireCd <= 0 && facingHero(world, e) && sameRow(world, e)) { e.state = 'windup'; e.stateT = GARGOIL_WINDUP; break }
      const ahead = aheadInfo(world, e)
      if (standing && (ahead.wallAhead || !ahead.groundAhead)) { e.state = 'scan'; e.stateT = GARGOIL_SCAN_T; break }
      walk(world, e, dt, FOE_TUNING.gargoil.speed)
      break
    }
  }
}

/** The slag tortoise: the heavy walker. It hunts but will not step off a
 *  ledge (lift the floor under it, or spend an ember), and rears up into a
 *  burst of three shots. */
export function updateDragon(world: RoomWorld, e: Enemy, dt: number, standing: boolean): void {
  e.telegraph = 0
  switch (e.state) {
    case 'windup':
      e.telegraph = 1 - Math.max(0, e.stateT) / DRAGON_WINDUP
      if (e.stateT <= 0) { e.state = 'attack'; e.stateT = DRAGON_BURST_N * DRAGON_BURST_GAP; e.lockX = 0 }
      break
    case 'attack': {
      e.telegraph = 1
      const elapsed = DRAGON_BURST_N * DRAGON_BURST_GAP - Math.max(0, e.stateT)
      const due = Math.min(DRAGON_BURST_N, 1 + Math.floor(elapsed / DRAGON_BURST_GAP))
      while (e.lockX < due) {
        fireShot(world, e.dir > 0 ? e.x + e.w : e.x, e.y + e.h * SHOT_HEIGHT, e.dir)
        e.lockX += 1
      }
      if (e.stateT <= 0) { e.fireCd = DRAGON_FIRE_CD; e.state = 'recover'; e.stateT = DRAGON_RECOVER; e.lockX = 0 }
      break
    }
    case 'recover':
      if (e.stateT <= 0) e.state = 'patrol'
      break
    default: {
      if (e.fireCd <= 0 && facingHero(world, e) && sameRow(world, e)) { e.state = 'windup'; e.stateT = DRAGON_WINDUP; break }
      if (standing) e.dir = heroDir(world, e)
      const ahead = aheadInfo(world, e)
      if (standing && (!ahead.groundAhead || ahead.wallAhead)) break   // stands its ground at a ledge
      walk(world, e, dt, FOE_TUNING.dragon.speed)
      break
    }
  }
}

/** The flint hare: the skirmisher. A quick shot that winds up, then it runs
 *  away from the hero before settling back into its patrol. */
export function updateSaramandor(world: RoomWorld, e: Enemy, dt: number, standing: boolean): void {
  e.telegraph = 0
  switch (e.state) {
    case 'windup':
      e.telegraph = 1 - Math.max(0, e.stateT) / SARA_WINDUP
      if (e.stateT <= 0) {
        fireShot(world, e.dir > 0 ? e.x + e.w : e.x, e.y + e.h * SHOT_HEIGHT, e.dir)
        e.fireCd = SARAMANDOR_FIRE_CD
        e.dir = heroDir(world, e) === 1 ? -1 : 1
        e.state = 'flee'; e.stateT = SARA_FLEE_T
      }
      break
    case 'flee': {
      const ahead = aheadInfo(world, e)
      if (standing && (ahead.wallAhead || !ahead.groundAhead)) { e.state = 'patrol'; break }   // cornered
      walk(world, e, dt, FOE_TUNING.saramandor.speed * SARA_FLEE_MULT)
      if (e.stateT <= 0) e.state = 'patrol'
      break
    }
    default: {
      if (e.fireCd <= 0 && facingHero(world, e) && sameRow(world, e)) { e.state = 'windup'; e.stateT = SARA_WINDUP; break }
      const ahead = aheadInfo(world, e)
      if (standing && (ahead.wallAhead || !ahead.groundAhead)) { e.dir = -e.dir as 1 | -1; break }
      walk(world, e, dt, FOE_TUNING.saramandor.speed)
      break
    }
  }
}

// ── the fliers ──────────────────────────────────────────────────────────────

/** The murk: a pendulum stalker (only embers stop it). It glides with a bob;
 *  when the hero shares its row it HUNTS faster with lit eyes. Flying through
 *  a stone stuns it for a moment, so walls buy time. */
export function updateGhost(world: RoomWorld, e: Enemy, dt: number): void {
  if (e.stateT > 0) e.stateT -= dt
  e.anim += dt * FOE_TUNING.ghost.speed
  if (e.state === 'stun') {
    e.telegraph = 0
    if (e.stateT <= 0) e.state = 'patrol'
    return
  }
  const rowAligned = Math.abs((world.player.y + world.player.h / 2) - (e.y + e.h / 2)) < TILE
  const inRange = Math.abs((world.player.x + world.player.w / 2) - (e.x + e.w / 2)) < GHOST_HUNT_RANGE
  const hunting = rowAligned && inRange
  e.state = hunting ? 'hunt' : 'patrol'
  e.telegraph = hunting ? 1 : 0
  const speed = FOE_TUNING.ghost.speed * (hunting ? GHOST_HUNT_MULT : 1)
  const by = e.y + Math.sin(e.anim * GHOST_BOB_RATE) * GHOST_BOB * dt
  if (!rectSolid(world, e.x, by, e.w, e.h)) e.y = by
  const nx = e.x + e.dir * speed * dt
  const col = Math.floor((e.dir > 0 ? nx + e.w : nx) / TILE)
  const row = Math.floor((e.y + e.h / 2) / TILE)
  const t = tileAt(world, col, row)
  if (t === BRICK || t === CRACKED) {
    smashStone(world, col, row)
    e.state = 'stun'; e.stateT = GHOST_STUN_T
    return
  }
  if (t === WALL) { e.dir = -e.dir as 1 | -1; return }
  e.x = nx
}

/** The dusk owlet: an ambusher that rises and falls (only embers stop it). It
 *  hovers at its own height while the hero is far; it lines up with her row
 *  without breaking stone; then it shivers and SWOOPS along a locked line,
 *  breaking stones in its way. */
export function updateNeul(world: RoomWorld, e: Enemy, dt: number): void {
  if (e.stateT > 0) e.stateT -= dt
  if (e.fireCd > 0) e.fireCd -= dt
  e.anim += dt * FOE_TUNING.neul.speed
  const sp = FOE_TUNING.neul.speed
  const pcx = world.player.x + world.player.w / 2, pcy = world.player.y + world.player.h / 2
  const ecx = e.x + e.w / 2, ecy = e.y + e.h / 2
  const dist = Math.hypot(pcx - ecx, pcy - ecy)
  e.telegraph = 0
  switch (e.state) {
    case 'stagger':
      if (e.stateT <= 0) e.state = 'hover'
      break
    case 'align': {
      if (dist > NEUL_WAKE_RANGE * NEUL_WAKE_MULT) { e.state = 'hover'; e.homeY = e.y; break }
      const dy = pcy - ecy
      const ny = e.y + Math.sign(dy) * Math.min(Math.abs(dy), sp * dt)
      if (!rectSolid(world, e.x, ny, e.w, e.h)) e.y = ny
      const dx = pcx - ecx
      const nx = e.x + Math.sign(dx) * Math.min(Math.abs(dx), sp * NEUL_DRIFT * dt)
      if (!rectSolid(world, nx, e.y, e.w, e.h)) e.x = nx
      if (Math.abs(dy) < NEUL_RISE_BAND && Math.abs(dx) < NEUL_SWOOP_RANGE && e.fireCd <= 0) {
        e.state = 'windup'; e.stateT = NEUL_WINDUP
      }
      break
    }
    case 'windup':
      e.telegraph = 1 - Math.max(0, e.stateT) / NEUL_WINDUP
      if (e.stateT <= 0) {
        const d = Math.max(1, dist)
        e.lockX = (pcx - ecx) / d
        e.lockY = (pcy - ecy) / d
        e.dir = e.lockX >= 0 ? 1 : -1
        e.state = 'swoop'; e.stateT = NEUL_SWOOP_T
        e.fireCd = NEUL_SWOOP_CD
      }
      break
    case 'swoop': {
      e.telegraph = 1
      const sv = sp * NEUL_SWOOP_MULT * dt
      const nx = e.x + e.lockX * sv
      const ny = e.y + e.lockY * sv
      const col = Math.floor((nx + e.w / 2 + Math.sign(e.lockX) * e.w / 2) / TILE)
      const row = Math.floor((ny + e.h / 2 + Math.sign(e.lockY) * e.h / 2) / TILE)
      const t = tileAt(world, col, row)
      if (t === BRICK || t === CRACKED) smashStone(world, col, row)
      if (rectSolid(world, nx, ny, e.w, e.h)) { e.state = 'rise'; e.stateT = NEUL_RISE_T; break }
      e.x = nx; e.y = ny
      if (e.stateT <= 0) { e.state = 'rise'; e.stateT = NEUL_RISE_T }
      break
    }
    case 'rise': {
      const ny = e.y - sp * NEUL_RISE * dt
      if (!rectSolid(world, e.x, ny, e.w, e.h)) e.y = ny
      if (e.stateT <= 0) { e.state = 'hover'; e.homeY = e.y }
      break
    }
    default: {   // hover
      const ny = e.homeY + Math.sin(e.anim * NEUL_BOB_RATE) * NEUL_BOB
      if (!rectSolid(world, e.x, ny, e.w, e.h)) e.y = ny
      if (dist < NEUL_WAKE_RANGE) e.state = 'align'
      break
    }
  }
}

/** The fizz: a clockwork hazard (only embers stop it). It bounces forever;
 *  every SPARK_BOUNCES bounces it pulses, then charges up for a spell, then
 *  settles back to exactly its own pace (no float drift). */
export function updateSparkball(world: RoomWorld, e: Enemy, dt: number): void {
  if (e.stateT > 0) e.stateT -= dt
  e.anim += dt * FOE_TUNING.sparkball.speed
  e.telegraph = 0
  if (e.state === 'windup') {
    e.telegraph = 1 - Math.max(0, e.stateT) / SPARK_WINDUP
    if (e.stateT <= 0) { e.state = 'attack'; e.stateT = SPARK_SUPER_T; sparkNormalize(e, SPARK_SUPER_MULT) }
  } else if (e.state === 'attack') {
    e.telegraph = 1
    if (e.stateT <= 0) { e.state = 'patrol'; e.bounces = 0; sparkNormalize(e, 1) }
  } else if (e.bounces >= SPARK_BOUNCES) {
    e.state = 'windup'; e.stateT = SPARK_WINDUP
  }
  const nx = e.x + e.vx * dt
  if (rectSolid(world, nx, e.y, e.w, e.h)) { e.vx = -e.vx; e.bounces += 1 } else e.x = nx
  const ny = e.y + e.vy * dt
  if (rectSolid(world, e.x, ny, e.w, e.h)) { e.vy = -e.vy; e.bounces += 1 } else e.y = ny
  e.dir = (e.vx >= 0 ? 1 : -1)
}

export function sparkNormalize(e: Enemy, mult: number): void {
  const base = FOE_TUNING.sparkball.speed
  e.vx = Math.sign(e.vx || 1) * base * mult
  e.vy = Math.sign(e.vy || 1) * base * SPARK_VY_RATIO * mult
}

/** The echo: a swarm that lunges. It drifts with a bob, then slows (windup)
 *  and DARTS along a locked line at the hero. Fading out scores nothing. */
export function updateDemonhead(world: RoomWorld, e: Enemy, dt: number): void {
  if (e.stateT > 0) e.stateT -= dt
  e.anim += dt * FOE_TUNING.demonhead.speed
  if (e.ttl > 0) { e.ttl -= dt; if (e.ttl <= 0) { killEnemy(world, e, 'expire'); return } }
  e.telegraph = 0
  switch (e.state) {
    case 'windup': {
      e.telegraph = 1 - Math.max(0, e.stateT) / DHEAD_WINDUP
      const nx = e.x + e.dir * FOE_TUNING.demonhead.speed * DHEAD_WINDUP_SPEED * dt
      if (!rectSolid(world, nx, e.y, e.w, e.h)) e.x = nx
      if (e.stateT <= 0) {
        const pcx = world.player.x + world.player.w / 2, pcy = world.player.y + world.player.h / 2
        const ecx = e.x + e.w / 2, ecy = e.y + e.h / 2
        const d = Math.max(1, Math.hypot(pcx - ecx, pcy - ecy))
        e.lockX = (pcx - ecx) / d
        e.lockY = (pcy - ecy) / d
        e.dir = e.lockX >= 0 ? 1 : -1
        e.state = 'dart'; e.stateT = DHEAD_DART_T
      }
      break
    }
    case 'dart': {
      e.telegraph = 1
      const sv = FOE_TUNING.demonhead.speed * DHEAD_DART_MULT * dt
      const nx = e.x + e.lockX * sv, ny = e.y + e.lockY * sv
      if (rectSolid(world, nx, ny, e.w, e.h)) { e.state = 'drift'; e.stateT = DHEAD_DRIFT_T; break }
      e.x = nx; e.y = ny
      if (e.stateT <= 0) { e.state = 'drift'; e.stateT = DHEAD_DRIFT_T }
      break
    }
    default: {   // drift
      const nx = e.x + e.dir * FOE_TUNING.demonhead.speed * dt
      const col = Math.floor((e.dir > 0 ? nx + e.w : nx) / TILE)
      const row = Math.floor((e.y + e.h / 2) / TILE)
      if (solidAt(world, col, row)) e.dir = -e.dir as 1 | -1
      else e.x = nx
      e.y += Math.sin(e.anim * DHEAD_BOB_RATE) * DHEAD_BOB * dt
      if (e.stateT <= 0) { e.state = 'windup'; e.stateT = DHEAD_WINDUP }
      break
    }
  }
}

/** The watch glyph: a fair turret that nothing harms. Its mouth visibly
 *  opens for PANEL_WINDUP before each shot. */
export function updatePanel(world: RoomWorld, e: Enemy, dt: number): void {
  if (e.state === 'windup') {
    e.stateT -= dt
    e.telegraph = 1 - Math.max(0, e.stateT) / PANEL_WINDUP
    if (e.stateT <= 0) {
      fireShot(world, e.dir > 0 ? e.x + e.w : e.x, e.y + e.h * SHOT_HEIGHT, e.dir)
      e.state = 'patrol'
      e.fireCd = PANEL_FIRE_CD
      e.telegraph = 0
    }
    return
  }
  e.telegraph = 0
  if (e.fireCd > 0) { e.fireCd -= dt; return }
  e.state = 'windup'; e.stateT = PANEL_WINDUP
}

// ── rifts ───────────────────────────────────────────────────────────────────

export function updateMirrors(world: RoomWorld, dt: number): void {
  for (const m of world.mirrors) {
    m.cd -= dt
    m.telegraph = Math.max(0, Math.min(1, 1 - m.cd / MIRROR_TELEGRAPH))
    if (m.cd > 0) continue
    m.cd = MIRROR_INTERVAL
    m.telegraph = 0
    const live = world.enemies.filter(e => e.alive && e.kind === m.kind).length
    if (live >= MIRROR_CAP) continue
    const base: 1 | -1 = m.col < world.cols / 2 ? 1 : -1
    const dir: 1 | -1 = m.count % 2 === 0 ? base : (base === 1 ? -1 : 1)
    m.count += 1
    world.enemies.push(makeEnemy(m.kind, m.col, m.row, dir))
    emitEvent(world, { type: 'spawn', cell: { col: m.col, row: m.row }, kind: m.kind })
  }
}

// ── touching the hero ───────────────────────────────────────────────────────

/** Outside any Hush, contact and shots kill as they always have. A live ward
 *  window turns either aside (a parry, never a hurt or a death); failing that,
 *  a Hush open against the touching foe (or any shot, since shots carry no
 *  owner) softens contact to a hurt; a bystander foe still kills outright. */
export function updateContact(world: RoomWorld): void {
  const p = world.player
  for (const e of world.enemies) {
    if (!e.alive) continue
    if (p.x < e.x + e.w && p.x + p.w > e.x && p.y < e.y + e.h && p.y + p.h > e.y) {
      if (world.wardT > 0) { wardParry(world, e); return }
      if (world.battle && world.battle.foe === e) { hurtHero(world, true); return }
      loseLife(world, 'foe'); return
    }
  }
  for (let i = 0; i < world.shots.length; i++) {
    const s = world.shots[i]!
    if (p.x < s.x + SHOT_BOX && p.x + p.w > s.x - SHOT_BOX && p.y < s.y + SHOT_BOX && p.y + p.h > s.y - SHOT_BOX) {
      if (world.wardT > 0) {
        world.shots.splice(i, 1)
        world.fireballs.push({ x: s.x, y: s.y, vx: -s.vx, life: FIRE_LIFE, super: false })
        emitEvent(world, { type: 'ward' })
        world.wardT = 0
        return
      }
      if (world.battle) { hurtHero(world, false); return }
      loseLife(world, 'shot'); return
    }
  }
}
