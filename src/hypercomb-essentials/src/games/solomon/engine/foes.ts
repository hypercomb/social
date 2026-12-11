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
  GHOST_HUNT_RANGE, GHOST_STUN_T, DROP_KILL_TILES, GOBLIN_CHARGE_CD, GOBLIN_CHARGE_MULT, GOBLIN_CHARGE_RANGE, GOBLIN_CHARGE_T,
  GOBLIN_PUNCH_RECOVER, GOBLIN_PUNCH_WINDUP, GOBLIN_RECOVER, GOBLIN_SIGHT, GOBLIN_SMASH_CD, GOBLIN_WINDUP, GRAVITY,
  MAX_FALL, MIRROR_CAP, MIRROR_INTERVAL, MIRROR_TELEGRAPH, NEUL_BOB, NEUL_BOB_RATE, NEUL_DRIFT, NEUL_RISE,
  NEUL_RISE_BAND, NEUL_RISE_T, NEUL_SWOOP_CD, NEUL_SWOOP_MULT, NEUL_SWOOP_RANGE, NEUL_SWOOP_T, NEUL_WAKE_MULT,
  NEUL_WAKE_RANGE, NEUL_WINDUP, PANEL_FIRE_CD, PANEL_WINDUP, ROW_BAND, SARA_FLEE_MULT, SARA_FLEE_T, SARA_WINDUP,
  SARAMANDOR_FIRE_CD, SHOT_BOX, SHOT_HEIGHT, SIGHT_BAND, SMASH_PUNCH_T, SPARK_BOUNCES, SPARK_SUPER_MULT, SPARK_SUPER_T,
  SPARK_VY_RATIO, SPARK_WINDUP, TILE, SHOT_SPEED, STAGGER_T, MERCY_T, SHOT_LIFE,
} from './constants.js'
import { gustPush, standsOnCrumble, waterFactor } from './dangers.js'
import { emitEvent } from './events.js'
import { fireShot, fireTowerShot } from './fire.js'
import { hurtHero, wardParry } from './hush.js'
import {
  COAL_CD, COAL_LIFE, COAL_REACH_TILES, COAL_VY, COAL_WINDUP, ECHO_DELAY, ECHO_TTL, FIZZ_BOUNCE_SHARE, FIZZ_BOUNCES, FIZZ_SPUTTER_T,
  GLYPH_LID_T, GLYPH_OPEN_T, GLYPH_SHUT_T, HARE_BOUND_HOPS, HARE_CD, HARE_HOP_GAP, HARE_HOP_VX, HARE_HOP_VY, HARE_SPARK_LIFE,
  HARE_SPARK_LIFT, HARE_THUMP_WINDUP, IMP_GIVE_UP_T, IMP_HOP_CROUCH, IMP_HOP_V, MOON_DIAL_SHARE, MURK_HUNT_MULT, MURK_STONE_SHARE,
  OWLET_AIM_DELAY, OWLET_DIVE_CD, OWLET_PERCH_T, RIFT_CAP, RIFT_CD, RIFT_OPEN_T, SLAG_BALLS, SLAG_CD, SLAG_GAP, SLAG_HALF,
  SLAG_LIFE, SLAG_SPEED, SLAG_WINDUP, WARREN_INTERVAL, WARREN_PEEK_T, WARREN_REACH,
} from './rules-constants.js'
import { grounded, moveYSimple, rectSolid, roomHeight, setTile, solidAt, tileAt } from './terrain.js'
import { FIGHTERS, type Enemy, type RoomWorld } from './types.js'
import { revealAt } from './wand.js'
import {
  killEnemy, loseLife, makeEnemy, makeTowerFoe, towerFoeOf, towerRules, trailAt, type TowerEnemy, type TowerMirror,
  type TowerStateWithTrail,
} from './world.js'

/** `dt` is the world's clock, which every foe uses; `foeDt` is the Hush's own
 *  slower clock for the ONE marked foe. No other foe, rift or wisp sees it.
 *  In a Tower room each foe's clock also runs at its part's speed, at half
 *  under the moon dial and slower in water (ground foes), and a foe still
 *  asleep only falls. With `freezeFoes` nothing here moves at all. */
export function updateFoes(world: RoomWorld, dt: number, foeDt: number): void {
  if (world.rules.freezeFoes) return
  const tower = world.tower
  if (tower) {
    if (tower.moon > 0) tower.moon = Math.max(0, tower.moon - dt)
    recordHeroTrail(world, dt)
  }
  const towerFoes = towerRules(world)
  for (const e of world.enemies) {
    if (!e.alive) { if (e.squash > 0) e.squash = Math.max(0, e.squash - dt); continue }
    let edt = world.battle && world.battle.foe === e ? foeDt : dt
    if (tower) {
      const own = towerFoeOf(world, e)
      const ground = WALKERS.has(e.kind)
      if (ground || e.kind === 'sparkball') {
        const wade = waterFactor(world, e)
        if (wade < 1 && e.kind === 'sparkball') { killEnemy(world, e, 'expire'); continue }
        edt *= wade
      }
      edt *= own.scale * (tower.moon > 0 ? MOON_DIAL_SHARE : 1)
      if (own.wake > 0) {
        own.wake = Math.max(0, own.wake - dt)
        if (ground) updateWalker(world, e, edt)
        continue
      }
    }
    if (towerFoes) { updateTowerFoe(world, e, edt); continue }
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

/** The kinds that walk the floor. */
const WALKERS: ReadonlySet<Enemy['kind']> = new Set<Enemy['kind']>(['goblin', 'gargoil', 'dragon', 'saramandor'])

/** Under the Tower's rules each kind runs its own machine. */
function updateTowerFoe(world: RoomWorld, e: Enemy, dt: number): void {
  switch (e.kind) {
    case 'ghost': updateMurk(world, e, dt); break
    case 'neul': updateOwlet(world, e, dt); break
    case 'sparkball': updateFizz(world, e, dt); break
    case 'demonhead': updateEcho(world, e, dt); break
    case 'panel': updateWatchGlyph(world, e, dt); break
    default: updateWalker(world, e, dt); break
  }
}

/** Ground foes: gravity and the drop kill first, then the kind's machine. A
 *  staggered walker still falls but its own mind pauses, and so does one
 *  still asleep in a Tower room. A fall of `dropKillTiles` tiles kills. */
export function updateWalker(world: RoomWorld, e: Enemy, dt: number): void {
  e.vy = Math.min(e.vy + GRAVITY * dt, MAX_FALL)
  const before = e.y
  if (!grounded(world, e) && e.airY === null) e.airY = before
  moveYSimple(world, e, e.vy * dt)
  const standing = grounded(world, e)
  if (standing && e.airY !== null) {
    if (fallKills(world, e.y - e.airY)) { killEnemy(world, e, 'drop'); return }
    e.airY = null
  }
  if (e.y > roomHeight(world) + TILE) { killEnemy(world, e, 'drop'); return }
  if (world.tower) {
    if (standing) standsOnCrumble(world, e)
    if ((e as TowerEnemy).towerFoe?.wake) return
  }

  if (e.smashCd > 0) e.smashCd -= dt
  if (e.fireCd > 0) e.fireCd -= dt
  if (e.stateT > 0) e.stateT -= dt

  if (e.state === 'stagger') {
    e.telegraph = 0
    if (e.stateT <= 0) e.state = 'patrol'
    return
  }

  if (towerRules(world)) {
    switch (e.kind) {
      case 'gargoil': updateKilnFace(world, e, dt, standing); break
      case 'dragon': updateTortoise(world, e, dt, standing); break
      case 'saramandor': updateHare(world, e, dt, standing); break
      default: updateImp(world, e, dt, standing); break
    }
    return
  }
  switch (e.kind) {
    case 'gargoil': updateGargoil(world, e, dt, standing); break
    case 'dragon': updateDragon(world, e, dt, standing); break
    case 'saramandor': updateSaramandor(world, e, dt, standing); break
    default: updateGoblin(world, e, dt, standing); break
  }
}

/** Whether a fall this long kills a foe landing. The classic rooms keep
 *  DROP_KILL exactly. A shorter rule (the Plumb Bob's one tile) counts a fall
 *  of its whole length: a landing settles within a pixel of the floor, so a
 *  fall one pixel short of it is the whole drop. */
function fallKills(world: RoomWorld, fall: number): boolean {
  const tiles = world.rules.dropKillTiles
  return tiles === DROP_KILL_TILES ? fall > DROP_KILL : fall > TILE * tiles - 1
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

/** Rifts let their foes out. Under the Tower's rules they keep their own
 *  rules (see `updateTowerRift`); with `freezeFoes` they wait. */
export function updateMirrors(world: RoomWorld, dt: number): void {
  if (world.rules.freezeFoes) return
  if (towerRules(world)) { for (const m of world.mirrors) updateTowerRift(world, m, dt); return }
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
      if (world.tower && spendWard(world, e)) return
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
      if (world.tower && spendWard(world, null)) { world.shots.splice(i, 1); return }
      if (world.battle) { hurtHero(world, false); return }
      loseLife(world, 'shot'); return
    }
  }
}

/** A Tower room turns a touch aside with a banked ward (a Ward Stone, an
 *  Unsinged Glove): the touching fighter staggers, and a moment of mercy
 *  follows in which no touch counts. True when the touch is spent. */
function spendWard(world: RoomWorld, e: Enemy | null): boolean {
  const tower = world.tower
  if (!tower) return false
  if (world.mercy > 0) return true
  if (tower.wards <= 0) return false
  tower.wards -= 1
  world.mercy = MERCY_T
  if (e && (FIGHTERS.has(e.kind) || WALKERS.has(e.kind))) { e.state = 'stagger'; e.stateT = STAGGER_T }
  emitEvent(world, { type: 'ward-used' })
  return true
}

// ── the Tower's own foes ────────────────────────────────────────────────────

/** Keeps the hero's path while a Tower room has an echo to replay it. */
function recordHeroTrail(world: RoomWorld, dt: number): void {
  const trail = (world.tower as TowerStateWithTrail | null)?.heroTrail
  if (!trail) return
  trail.at += dt
  const p = world.player
  trail.points.push({ at: trail.at, x: p.x + p.w / 2, y: p.y + p.h / 2 })
  const oldest = trail.at - ECHO_DELAY - ECHO_TTL
  while (trail.points.length > 2 && trail.points[1]!.at < oldest) trail.points.shift()
}

/** R1 the imp: it never breaks stone. Blocked by one stone with open air over
 *  it, it crouches and hops up onto it; blocked by two or more it turns. Its
 *  chase and its charge are as ever. (`rise` is the hop: a crouch while
 *  `lockY` is 0, in the air once it is 1.) */
export function updateImp(world: RoomWorld, e: Enemy, dt: number, standing: boolean): void {
  e.telegraph = 0
  switch (e.state) {
    case 'chase': {
      if (!seesHero(world, e, GOBLIN_SIGHT * 2)) { e.state = 'patrol'; break }
      if (standing) e.dir = heroDir(world, e)
      if (standing && e.fireCd <= 0 && seesHero(world, e, GOBLIN_CHARGE_RANGE)) {
        e.state = 'windup'; e.stateT = GOBLIN_WINDUP
        break
      }
      impStride(world, e, dt, standing)
      break
    }
    case 'rise': {
      const speed = FOE_TUNING.goblin.speed
      if (e.lockY === 0) {
        e.telegraph = 1 - Math.max(0, e.stateT) / IMP_HOP_CROUCH
        if (e.stateT <= 0 && standing) { e.vy = -IMP_HOP_V; e.lockY = 1 }
        break
      }
      const nx = e.x + e.dir * speed * dt
      if (!rectSolid(world, nx, e.y, e.w, e.h)) { e.x = nx; e.anim += dt * speed }
      if (standing && e.vy >= 0) { e.state = 'patrol'; e.lockY = 0 }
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
    default:
      // `smashCd` is the imp's give-up time here: it never smashes, so the field is free.
      if (standing && e.smashCd <= 0 && seesHero(world, e, GOBLIN_SIGHT)) { e.state = 'chase'; break }
      impStride(world, e, dt, standing)
      break
  }
}

/** The imp's step: on if the way is clear, a hop if one stone blocks it, else
 *  it turns. Turned back while chasing, it gives up the chase and walks away
 *  for a while, so a stack between it and the hero is never pressed against. */
function impStride(world: RoomWorld, e: Enemy, dt: number, standing: boolean): void {
  const speed = FOE_TUNING.goblin.speed
  const nx = e.x + e.dir * speed * dt
  if (!rectSolid(world, nx, e.y, e.w, e.h)) { e.x = nx; e.anim += dt * speed; return }
  if (standing && oneStoneAhead(world, e)) { e.state = 'rise'; e.stateT = IMP_HOP_CROUCH; e.lockY = 0; return }
  if (standing && e.state === 'chase') { e.state = 'patrol'; e.smashCd = IMP_GIVE_UP_T }
  e.dir = -e.dir as 1 | -1
}

/** One stone ahead at the foe's feet, open air over it and over the foe. */
function oneStoneAhead(world: RoomWorld, e: Enemy): boolean {
  const col = Math.floor((e.dir > 0 ? e.x + e.w + 1 : e.x - 1) / TILE)
  const row = Math.floor((e.y + e.h - 1) / TILE)
  return solidAt(world, col, row) && !solidAt(world, col, row - 1) && !rectSolid(world, e.x, (row - 1) * TILE, e.w, TILE)
}

/** How fast a coal goes forward to come down COAL_REACH_TILES ahead, on the
 *  floor `drop` pixels under where it leaves: up to its apex and all the way down. */
function coalSpeed(drop: number): number {
  const flight = (COAL_VY + Math.sqrt(COAL_VY * COAL_VY + 2 * GRAVITY * drop)) / GRAVITY
  return TILE * COAL_REACH_TILES / flight
}

/** R2 the kiln face: as the sentry it always was, but it lobs a coal in an
 *  arc that burns where it lands. */
export function updateKilnFace(world: RoomWorld, e: Enemy, dt: number, standing: boolean): void {
  e.telegraph = 0
  switch (e.state) {
    case 'scan':
      if (e.stateT <= 0) { e.dir = -e.dir as 1 | -1; e.state = 'patrol' }
      break
    case 'windup':
      e.telegraph = 1 - Math.max(0, e.stateT) / COAL_WINDUP
      if (e.stateT <= 0) {
        const launchY = e.y + e.h * SHOT_HEIGHT
        fireTowerShot(world, 'coal', e.dir > 0 ? e.x + e.w : e.x, launchY, e.dir * coalSpeed(e.y + e.h - launchY), -COAL_VY, COAL_LIFE)
        e.fireCd = COAL_CD
        e.state = 'recover'; e.stateT = GARGOIL_RECOVER
      }
      break
    case 'recover':
      if (e.stateT <= 0) e.state = 'patrol'
      break
    default: {
      if (e.fireCd <= 0 && facingHero(world, e) && sameRow(world, e)) { e.state = 'windup'; e.stateT = COAL_WINDUP; break }
      const ahead = aheadInfo(world, e)
      if (standing && (ahead.wallAhead || !ahead.groundAhead)) { e.state = 'scan'; e.stateT = GARGOIL_SCAN_T; break }
      walk(world, e, dt, FOE_TUNING.gargoil.speed)
      break
    }
  }
}

/** R3 the slag tortoise: it still refuses ledges, but it rears up and rolls
 *  two slag balls along the floor, a second apart. */
export function updateTortoise(world: RoomWorld, e: Enemy, dt: number, standing: boolean): void {
  e.telegraph = 0
  switch (e.state) {
    case 'windup':
      e.telegraph = 1 - Math.max(0, e.stateT) / SLAG_WINDUP
      if (e.stateT <= 0) { e.state = 'attack'; e.stateT = SLAG_BALLS * SLAG_GAP; e.lockX = 0 }
      break
    case 'attack': {
      e.telegraph = 1
      const elapsed = SLAG_BALLS * SLAG_GAP - Math.max(0, e.stateT)
      const due = Math.min(SLAG_BALLS, 1 + Math.floor(elapsed / SLAG_GAP))
      while (e.lockX < due) {
        const x = e.dir > 0 ? e.x + e.w + SLAG_HALF : e.x - SLAG_HALF
        fireTowerShot(world, 'slag', x, e.y + e.h - SLAG_HALF, e.dir * SLAG_SPEED, 0, SLAG_LIFE)
        e.lockX += 1
      }
      if (e.stateT <= 0) { e.fireCd = SLAG_CD; e.state = 'recover'; e.stateT = DRAGON_RECOVER; e.lockX = 0 }
      break
    }
    case 'recover':
      if (e.stateT <= 0) e.state = 'patrol'
      break
    default: {
      if (e.fireCd <= 0 && facingHero(world, e) && sameRow(world, e)) { e.state = 'windup'; e.stateT = SLAG_WINDUP; break }
      if (standing) e.dir = heroDir(world, e)
      const ahead = aheadInfo(world, e)
      if (standing && (!ahead.groundAhead || ahead.wallAhead)) break
      walk(world, e, dt, FOE_TUNING.dragon.speed)
      break
    }
  }
}

/** R4 the flint hare: it only hops, a tile at a time. Facing the hero on her
 *  row it thumps a spark along the floor, then bounds away. (`vx` carries a
 *  hop; `bounces` counts the hops left of a bound away.) */
export function updateHare(world: RoomWorld, e: Enemy, dt: number, standing: boolean): void {
  e.telegraph = 0
  if (!standing) {
    const nx = e.x + e.vx * dt
    if (!rectSolid(world, nx, e.y, e.w, e.h)) { e.x = nx; e.anim += dt * Math.abs(e.vx) } else e.vx = 0
    return
  }
  if (e.vx !== 0) {   // a hop has just come down
    e.vx = 0
    e.stateT = HARE_HOP_GAP
    if (e.state === 'flee' && (e.bounces -= 1) <= 0) e.state = 'patrol'
    return
  }
  switch (e.state) {
    case 'windup':
      e.telegraph = 1 - Math.max(0, e.stateT) / HARE_THUMP_WINDUP
      if (e.stateT <= 0) {
        fireTowerShot(world, 'spark', e.dir > 0 ? e.x + e.w : e.x, e.y + e.h - HARE_SPARK_LIFT, e.dir * SHOT_SPEED, 0, HARE_SPARK_LIFE)
        e.fireCd = HARE_CD
        e.dir = heroDir(world, e) === 1 ? -1 : 1
        e.state = 'flee'; e.bounces = HARE_BOUND_HOPS; e.stateT = 0
      }
      break
    case 'flee':
      if (e.stateT <= 0 && !hareHop(world, e)) e.state = 'patrol'
      break
    default:
      if (e.fireCd <= 0 && facingHero(world, e) && sameRow(world, e)) { e.state = 'windup'; e.stateT = HARE_THUMP_WINDUP; break }
      if (e.stateT > 0) break
      if (!hareHop(world, e)) { e.dir = -e.dir as 1 | -1; e.stateT = HARE_HOP_GAP }
      break
  }
}

/** A hop one tile on, if there is floor there and no wall. */
function hareHop(world: RoomWorld, e: Enemy): boolean {
  const ahead = aheadInfo(world, e)
  if (ahead.wallAhead || !ahead.groundAhead) return false
  e.vy = -HARE_HOP_VY
  e.vx = e.dir * HARE_HOP_VX
  return true
}

/** R5 the murk: it seeps through one stone at half pace and never breaks
 *  it; it turns at grey stone and at two stones in a row. Sharing the hero's
 *  row within reach it hunts a little faster. */
export function updateMurk(world: RoomWorld, e: Enemy, dt: number): void {
  e.anim += dt * FOE_TUNING.ghost.speed
  const rowAligned = Math.abs((world.player.y + world.player.h / 2) - (e.y + e.h / 2)) < TILE
  const inRange = Math.abs((world.player.x + world.player.w / 2) - (e.x + e.w / 2)) < GHOST_HUNT_RANGE
  const hunting = rowAligned && inRange
  e.state = hunting ? 'hunt' : 'patrol'
  e.telegraph = hunting ? 1 : 0
  const inStone = rectSolid(world, e.x, e.y, e.w, e.h)
  const speed = FOE_TUNING.ghost.speed * (hunting ? MURK_HUNT_MULT : 1) * (inStone ? MURK_STONE_SHARE : 1)
  if (!inStone) {
    const by = e.y + Math.sin(e.anim * GHOST_BOB_RATE) * GHOST_BOB * dt
    if (!rectSolid(world, e.x, by, e.w, e.h)) e.y = by
  }
  const nx = e.x + e.dir * speed * dt
  const col = Math.floor((e.dir > 0 ? nx + e.w : nx) / TILE)
  const row = Math.floor((e.y + e.h / 2) / TILE)
  const t = tileAt(world, col, row)
  const entering = (t === BRICK || t === CRACKED) && !(e.dir > 0 ? e.x + e.w > col * TILE : e.x < (col + 1) * TILE)
  if (t === WALL || (entering && (inStone || tileAt(world, col + e.dir, row) !== EMPTY))) { e.dir = -e.dir as 1 | -1; return }
  e.x = nx
}

/** R6 the dusk owlet: it hovers until the hero is near, marks where she
 *  stands, and after its windup dives in an arc to that spot. The first
 *  stone it meets, it perches on (`stun`) and can be embered or crushed. A
 *  gust carries it while it is in the air. */
export function updateOwlet(world: RoomWorld, e: Enemy, dt: number): void {
  if (e.stateT > 0) e.stateT -= dt
  if (e.fireCd > 0) e.fireCd -= dt
  e.anim += dt * FOE_TUNING.neul.speed
  const own = towerFoeOf(world, e)
  const sp = FOE_TUNING.neul.speed
  const pcx = world.player.x + world.player.w / 2, pcy = world.player.y + world.player.h / 2
  const dist = Math.hypot(pcx - (e.x + e.w / 2), pcy - (e.y + e.h / 2))
  e.telegraph = 0
  switch (e.state) {
    case 'stagger':
    case 'stun':
      if (e.stateT <= 0) { e.state = 'rise'; e.stateT = NEUL_RISE_T }
      return
    case 'windup':
      e.telegraph = 1 - Math.max(0, e.stateT) / OWLET_AIM_DELAY
      if (e.stateT <= 0) {
        own.fromX = e.x; own.fromY = e.y
        own.span = Math.max(TILE, Math.hypot(own.toX - e.x, own.toY - e.y)) / (sp * NEUL_SWOOP_MULT)
        e.dir = own.toX >= e.x ? 1 : -1
        e.state = 'swoop'; e.stateT = own.span
        e.fireCd = OWLET_DIVE_CD
      }
      break
    case 'swoop': {
      e.telegraph = 1
      const s = 1 - Math.max(0, e.stateT) / own.span
      const nx = own.fromX + (own.toX - own.fromX) * s
      const ny = own.fromY + (own.toY - own.fromY) * (2 * s - s * s)
      if (rectSolid(world, nx, ny, e.w, e.h)) { e.state = 'stun'; e.stateT = OWLET_PERCH_T; return }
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
      if (dist < NEUL_SWOOP_RANGE && e.fireCd <= 0) {
        own.toX = pcx - e.w / 2; own.toY = pcy - e.h / 2
        e.state = 'windup'; e.stateT = OWLET_AIM_DELAY
      }
      break
    }
  }
  const push = world.tower ? gustPush(world, e) : 0
  if (push !== 0 && !rectSolid(world, e.x + push * dt, e.y, e.w, e.h)) e.x += push * dt
}

/** R7 the fizz: a fuse. Each bounce leaves it slower; after its last bounce
 *  it drops and sputters on the floor (`stun`, open to embers and crushes),
 *  then pops and bounds off again at full speed. `telegraph` is how much of
 *  its fuse is burnt. */
export function updateFizz(world: RoomWorld, e: Enemy, dt: number): void {
  if (e.stateT > 0) e.stateT -= dt
  e.anim += dt * FOE_TUNING.sparkball.speed
  if (e.state === 'stun') {
    e.telegraph = 0
    e.vy = Math.min(e.vy + GRAVITY * dt, MAX_FALL)
    moveYSimple(world, e, e.vy * dt)
    if (e.stateT <= 0) {
      e.state = 'patrol'
      e.bounces = 0
      e.vx = e.dir * FOE_TUNING.sparkball.speed
      e.vy = -FOE_TUNING.sparkball.speed * SPARK_VY_RATIO
    }
    return
  }
  const nx = e.x + e.vx * dt
  if (rectSolid(world, nx, e.y, e.w, e.h)) { e.vx = -e.vx * FIZZ_BOUNCE_SHARE; e.vy *= FIZZ_BOUNCE_SHARE; e.bounces += 1 } else e.x = nx
  const ny = e.y + e.vy * dt
  if (rectSolid(world, e.x, ny, e.w, e.h)) { e.vy = -e.vy * FIZZ_BOUNCE_SHARE; e.vx *= FIZZ_BOUNCE_SHARE; e.bounces += 1 } else e.y = ny
  if (e.vx !== 0) e.dir = e.vx > 0 ? 1 : -1
  e.telegraph = Math.min(1, e.bounces / FIZZ_BOUNCES)
  if (e.bounces >= FIZZ_BOUNCES) { e.state = 'stun'; e.stateT = FIZZ_SPUTTER_T; e.vx = 0; e.vy = 0 }
}

/** R8 the echo: from where it stepped out it replays the hero's own path of
 *  two seconds ago, step for step, through stone and all, then fades. */
export function updateEcho(world: RoomWorld, e: Enemy, dt: number): void {
  e.anim += dt * FOE_TUNING.demonhead.speed
  if (e.ttl > 0) { e.ttl -= dt; if (e.ttl <= 0) { killEnemy(world, e, 'expire'); return } }
  e.state = 'drift'
  e.telegraph = 0
  const own = towerFoeOf(world, e)
  const trail = (world.tower as TowerStateWithTrail | null)?.heroTrail
  if (!trail) return
  own.replay += dt
  const then = trailAt(trail, own.bornAt - ECHO_DELAY + own.replay)
  if (!then) return
  const nx = own.originX + then.x - own.fromX
  if (nx !== e.x) e.dir = nx > e.x ? 1 : -1
  e.x = nx
  e.y = own.originY + then.y - own.fromY
}

/** R9 the watch glyph: its eye opens for a while in every cycle, and while it
 *  is open it spits one grit along its row at the hero, if she is on that row
 *  on the side it looks. `telegraph` is the lid: rising, then open. */
export function updateWatchGlyph(world: RoomWorld, e: Enemy, dt: number): void {
  if (e.state === 'attack') {
    e.telegraph = 1
    e.stateT -= dt
    if (e.lockX === 0 && sameRow(world, e) && facingHero(world, e)) {
      fireTowerShot(world, 'grit', e.dir > 0 ? e.x + e.w : e.x, e.y + e.h * SHOT_HEIGHT, e.dir * SHOT_SPEED, 0, SHOT_LIFE)
      e.lockX = 1
    }
    if (e.stateT <= 0) { e.state = 'patrol'; e.fireCd = GLYPH_SHUT_T; e.lockX = 0; e.telegraph = 0 }
    return
  }
  e.fireCd -= dt
  e.telegraph = Math.max(0, 1 - e.fireCd / GLYPH_LID_T)
  if (e.fireCd <= 0) { e.state = 'attack'; e.stateT = GLYPH_OPEN_T; e.lockX = 0; e.telegraph = 1 }
}

/** R10 the rifts. An echo rift opens only when a stone is laid or lifted
 *  near it: its crack widens, one echo steps out, then it rests. A warren
 *  lets a hare out now and then while the hero is near, until a stone laid
 *  on its hole seals it for a while. Each keeps at most RIFT_CAP of its kind out. */
export function updateTowerRift(world: RoomWorld, m: TowerMirror, dt: number): void {
  const rift = m.towerRift ?? (m.towerRift = { stirred: false, opening: 0, seal: 0 })
  const live = world.enemies.filter(e => e.alive && e.kind === m.kind).length
  if (m.kind === 'demonhead') {
    if (m.cd > 0) m.cd = Math.max(0, m.cd - dt)
    if (rift.opening > 0) {
      rift.opening = Math.max(0, rift.opening - dt)
      m.telegraph = 1 - rift.opening / RIFT_OPEN_T
      if (rift.opening > 0) return
      m.telegraph = 0
      m.cd = RIFT_CD
      if (live < RIFT_CAP) letOut(world, m)
      return
    }
    m.telegraph = 0
    if (!rift.stirred) return
    rift.stirred = false
    if (m.cd <= 0 && live < RIFT_CAP) rift.opening = RIFT_OPEN_T
    return
  }
  if (rift.seal > 0) rift.seal = Math.max(0, rift.seal - dt)
  const p = world.player
  const near = Math.hypot(p.x + p.w / 2 - (m.col + 1 / 2) * TILE, p.y + p.h / 2 - (m.row + 1 / 2) * TILE) <= WARREN_REACH
  if (!near || rift.seal > 0 || solidAt(world, m.col, m.row) || live >= RIFT_CAP) { m.telegraph = 0; return }
  m.cd -= dt
  m.telegraph = Math.max(0, Math.min(1, 1 - m.cd / WARREN_PEEK_T))
  if (m.cd > 0) return
  m.cd = WARREN_INTERVAL
  m.telegraph = 0
  letOut(world, m)
}

/** A rift lets one of its kind out, facing in and out by turns. */
function letOut(world: RoomWorld, m: TowerMirror): void {
  const base: 1 | -1 = m.col < world.cols / 2 ? 1 : -1
  const dir: 1 | -1 = m.count % 2 === 0 ? base : (base === 1 ? -1 : 1)
  m.count += 1
  const e = makeEnemy(m.kind, m.col, m.row, dir)
  makeTowerFoe(world, e, -1)
  world.enemies.push(e)
  emitEvent(world, { type: 'spawn', cell: { col: m.col, row: m.row }, kind: m.kind })
}
