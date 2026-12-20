// games/solomon/engine/boss.ts
//
// The Tower's bosses, one at the top of each world. What every boss shares
// lives here: its body and its fall, the three verbs that hurt it (an ember
// on its open weak spot, a stone laid into it, a drop once every stone under
// it is gone), its mercy after a hit, its second phase at half its hits, the
// key (and in the Lantern Crown the Keeper) it keeps hidden until it is
// beaten, and the coals, sparks and feathers it throws. Each boss's own steps
// live in its own file. A boss runs on the world's clock, never the close
// fight's: it is never the Hush's foe.

import { BRICK, CRACKED, EMPTY, type BossWord, type Cell } from '../rooms/room-format.js'
import { REVEAL_POP_T, TILE } from './constants.js'
import {
  BOSS_BOLT_HALF, BOSS_CRUSH_HIT, BOSS_DROP_FALL, BOSS_DROP_HIT, BOSS_EMBER_HIT, BOSS_GRAVITY, BOSS_MAX_FALL,
  BOSS_MERCY_S, BOSS_REST_S, BOSS_SPARE_S, KILN_MOTHER_H, KILN_MOTHER_W, MAINSPRING_DIM_TILES, MAINSPRING_H, MAINSPRING_W, SALTJAW_H,
  SALTJAW_W, TAPROOT_H, TAPROOT_W, WEATHERCOCK_FEATHER_HALF, WEATHERCOCK_H, WEATHERCOCK_W,
} from './boss-constants.js'
import { feedKilnMother, updateKilnMother } from './boss-kiln-mother.js'
import { updateMainspring } from './boss-mainspring.js'
import { updateSaltjaw } from './boss-saltjaw.js'
import { sinkRoots, updateTaproot } from './boss-taproot.js'
import { updateWeathercock } from './boss-weathercock.js'
import { DANGER_EPSILON } from './danger-constants.js'
import { emitEvent } from './events.js'
import { MOON_DIAL_SHARE } from './rules-constants.js'
import { grounded, inBounds, rectOverlapsCell, rectSolid, roomWidth, setTile, solidAt, tileAt } from './terrain.js'
import type { BossBolt, BossKit, BossState } from './tower-types.js'
import type { Body, RoomWorld } from './types.js'
import { loseLife } from './world.js'

/** Each boss's box, in tiles' worth of pixels. */
const BOSS_SIZE: Readonly<Record<BossWord, { readonly w: number; readonly h: number }>> = {
  taproot: { w: TAPROOT_W, h: TAPROOT_H },
  'kiln-mother': { w: KILN_MOTHER_W, h: KILN_MOTHER_H },
  saltjaw: { w: SALTJAW_W, h: SALTJAW_H },
  mainspring: { w: MAINSPRING_W, h: MAINSPRING_H },
  weathercock: { w: WEATHERCOCK_W, h: WEATHERCOCK_H },
}

const sameCell = (a: Cell, b: Cell): boolean => a.col === b.col && a.row === b.row

/** The stones a boss stands on at home: every laid stone straight under it,
 *  down to the first that is not one (its plinth, its shelf). */
function footingUnder(world: RoomWorld, body: Body): Cell[] {
  const footing: Cell[] = []
  const first = Math.floor(body.x / TILE), last = Math.floor((body.x + body.w - 1) / TILE)
  for (let col = first; col <= last; col++) {
    for (let row = Math.floor((body.y + body.h) / TILE); inBounds(world, col, row); row++) {
      const t = tileAt(world, col, row)
      if (t !== BRICK && t !== CRACKED) break
      footing.push({ col, row })
    }
  }
  return footing
}

/** The room's boss, started on first asking; null when the room has none. Its
 *  mark is the lower-left cell of its body. */
export function bossOf(world: RoomWorld): BossState | null {
  const tower = world.tower
  if (!tower) return null
  if (tower.boss) return tower.boss
  const spec = world.level.tower?.boss
  const mark = world.level.tower?.marks.boss
  if (!spec || !mark) return null
  const size = BOSS_SIZE[spec.word]
  const body: Body = { x: mark.col * TILE, y: (mark.row + 1) * TILE - size.h, w: size.w, h: size.h, vx: 0, vy: 0 }
  const homeFacing: 1 | -1 = body.x + body.w / 2 < roomWidth(world) / 2 ? 1 : -1
  const boss: BossState = {
    word: spec.word, hp: spec.hp, maxHp: spec.hp, body, home: { x: body.x, y: body.y },
    facing: homeFacing, homeFacing, mode: 'start', t: 0, count: 0, mercy: 0, phase: 1,
    crushCell: null, emberCell: null, armoured: false, flying: false, airY: null, sprouted: [], rest: 0,
    footing: footingUnder(world, body), bolts: [], wind: 0, dim: 0, aimX: 0, aimY: 0, spare: 0,
    lives: world.lives, watch: null, watchSolid: false, down: false,
  }
  boss.flying = !grounded(world, body)
  tower.boss = boss
  return boss
}

/** True while a hit of this kind can land: not beaten, not in its mercy, and
 *  (for an ember or a stone) not shut in its shell or lying where it fell. */
function hurtable(boss: BossState, verb: 'ember' | 'crush' | 'drop'): boolean {
  if (boss.down || boss.mercy > 0) return false
  return verb === 'drop' || (!boss.armoured && boss.rest <= 0)
}

/** The weak spots a hit could land on this step. */
function openCells(boss: BossState): Cell[] {
  const cells: Cell[] = []
  if (boss.crushCell && hurtable(boss, 'crush')) cells.push(boss.crushCell)
  if (boss.emberCell && hurtable(boss, 'ember') && !cells.some(c => sameCell(c, boss.emberCell!))) cells.push(boss.emberCell)
  return cells
}

/** One hit: its weight comes off, mercy starts, half its hits start phase 2, none left beats it. */
function hurtBoss(world: RoomWorld, boss: BossState, verb: 'ember' | 'crush' | 'drop'): boolean {
  if (!hurtable(boss, verb)) return false
  const weight = verb === 'ember' ? BOSS_EMBER_HIT : verb === 'crush' ? BOSS_CRUSH_HIT : BOSS_DROP_HIT
  boss.hp = Math.max(0, boss.hp - weight)
  boss.mercy = BOSS_MERCY_S
  if (world.tower) world.tower.hurtCells = []
  emitEvent(world, { type: 'boss-hit', boss: boss.word, verb, left: boss.hp })
  if (boss.phase === 1 && boss.hp * 2 <= boss.maxHp) boss.phase = 2
  if (boss.hp === 0) beaten(world, boss)
  return true
}

/** True for a find the room hides until its boss is beaten: an authored
 *  hidden key or Keeper that is not a secret. */
function isPrize(world: RoomWorld, index: number): boolean {
  const authored = world.level.items[index]
  return !!authored && !!authored.hidden && !authored.secret && (authored.kind === 'key' || authored.kind === 'princess')
}

/** Beaten: it stops, its wind dies, and the key (and the Keeper) come out. */
function beaten(world: RoomWorld, boss: BossState): void {
  boss.down = true
  boss.bolts = []
  boss.wind = 0
  boss.dim = 0
  boss.crushCell = boss.emberCell = null
  boss.watch = null
  world.items.forEach((item, index) => {
    if (!isPrize(world, index) || item.taken || !item.hidden) return
    item.hidden = false
    item.reveal = REVEAL_POP_T
  })
  emitEvent(world, { type: 'boss-down', boss: boss.word })
}

/** Until the boss is beaten its prize stays hidden, even if a broken stone uncovered its cell. */
function keepPrizeHidden(world: RoomWorld): void {
  world.items.forEach((item, index) => {
    if (!item.taken && !item.hidden && isPrize(world, index)) { item.hidden = true; item.reveal = 0 }
  })
}

/** Back home at the start of its cycle (after it fell, or after the hero lost
 *  a life). Its home footing comes back first (never on the hero), so a home it
 *  was dropped from never hangs over nothing. Its hits stay. */
function restartBoss(world: RoomWorld, boss: BossState): void {
  for (const c of boss.footing) {
    if (tileAt(world, c.col, c.row) === EMPTY && !rectOverlapsCell(world.player, c.col, c.row)) setTile(world, c.col, c.row, BRICK)
  }
  boss.body.x = boss.home.x
  boss.body.y = boss.home.y
  boss.body.vx = boss.body.vy = 0
  boss.facing = boss.homeFacing
  boss.mode = 'start'
  boss.t = 0
  boss.count = 0
  boss.rest = 0
  boss.airY = null
  sinkRoots(world, boss)
  boss.bolts = []
  boss.wind = 0
  boss.crushCell = boss.emberCell = null
  boss.armoured = false
  // A home with nothing under it is a perch: it is on the wing there.
  boss.flying = !grounded(world, boss.body)
}

/** After a drop: once it has lain its while and she is off its stones, they
 *  come back and it climbs home. */
function climbBack(world: RoomWorld, boss: BossState): boolean {
  if (boss.footing.some(c => rectOverlapsCell(world.player, c.col, c.row))) return false
  restartBoss(world, boss)
  return true
}

/** Its body or its bolt reached her: a banked ward takes the blow, else she loses a life. */
function hurtHero(world: RoomWorld, boss: BossState): void {
  if (boss.spare > 0 || world.state !== 'playing') return
  const tower = world.tower
  if (tower && tower.wards > 0) {
    tower.wards -= 1
    boss.spare = BOSS_SPARE_S
    emitEvent(world, { type: 'ward-used' })
    return
  }
  loseLife(world, 'foe')
  // She starts the room again; so does it, at home, its hits kept.
  restartBoss(world, boss)
  boss.lives = world.lives
}

/** A step along the floor: it stops at stone (flush against it) and never
 *  walks off its footing. False when it was stopped. */
function walkBoss(world: RoomWorld, boss: BossState, dx: number): boolean {
  const b = boss.body
  if (dx === 0) return true
  let nx = Math.min(Math.max(b.x + dx, 0), roomWidth(world) - b.w)
  if (rectSolid(world, nx, b.y, b.w, b.h)) {
    nx = dx > 0 ? Math.floor((nx + b.w - 1) / TILE) * TILE - b.w : (Math.floor(nx / TILE) + 1) * TILE
    if ((dx > 0 ? nx > b.x : nx < b.x) && !rectSolid(world, nx, b.y, b.w, b.h)) b.x = nx
    return false
  }
  if (grounded(world, b) && !rectSolid(world, nx, b.y + 1, b.w, b.h)) return false
  const moved = nx !== b.x
  b.x = nx
  return moved
}

/** A vertical move that stops flush on stone. True when it met stone. */
function moveBossY(world: RoomWorld, b: Body, dy: number): boolean {
  if (dy === 0) return false
  const ny = b.y + dy
  if (!rectSolid(world, b.x, ny, b.w, b.h)) { b.y = ny; return false }
  b.y = dy > 0 ? Math.floor((ny + b.h) / TILE) * TILE - b.h : (Math.floor(ny / TILE) + 1) * TILE
  b.vy = 0
  return true
}

/** True while it stands below home with a stone of its home footing gone:
 *  it was let down a stone at a time, and has not yet stood on whole footing. */
function footingBroken(world: RoomWorld, boss: BossState): boolean {
  return boss.body.y > boss.home.y && boss.footing.some(c => !solidAt(world, c.col, c.row))
}

/** Its fall when nothing holds it up, and the drop when it lands. A fall
 *  starts only once no stone is left under it, so a landing two tiles or more
 *  below where it last stood on whole footing is a drop: it takes the hit and
 *  lies there. A shorter landing onto what is left of its footing keeps that
 *  height, so lifting its plinth top stone first, then the one below, is the
 *  same drop as lifting both. Falls are whole tiles: it lands flush on stone. */
function fallBoss(world: RoomWorld, boss: BossState, dt: number): void {
  const b = boss.body
  if (boss.flying) { boss.airY = null; return }
  if (b.vy >= 0 && grounded(world, b)) {
    b.vx = 0
    if (boss.airY !== null) {
      const fall = b.y - boss.airY
      if (fall >= BOSS_DROP_FALL - DANGER_EPSILON) {
        boss.airY = null
        hurtBoss(world, boss, 'drop')
        if (!boss.down) { boss.rest = BOSS_REST_S; boss.mode = 'fallen'; boss.t = 0; boss.wind = 0 }
      } else if (!footingBroken(world, boss)) boss.airY = null
    }
    b.vy = 0
    return
  }
  if (boss.airY === null) boss.airY = b.y
  b.vy = Math.min(b.vy + BOSS_GRAVITY * dt, BOSS_MAX_FALL)
  moveBossY(world, b, b.vy * dt)
  // A hop carries it across as it rises and falls; stone stops it.
  if (b.vx !== 0 && !walkBoss(world, boss, b.vx * dt)) b.vx = 0
}

/** Embers that reach it: on its open weak spot one is a hit; on its shut body
 *  it is spent for nothing (Mother Kiln breathes it in). */
function emberBoss(world: RoomWorld, boss: BossState): void {
  if (world.fireballs.length === 0) return
  const b = boss.body
  world.fireballs = world.fireballs.filter(f => {
    const cell = { col: Math.floor(f.x / TILE), row: Math.floor(f.y / TILE) }
    if (boss.emberCell && sameCell(cell, boss.emberCell) && hurtBoss(world, boss, 'ember')) return false
    if (f.x > b.x && f.x < b.x + b.w && f.y > b.y && f.y < b.y + b.h) {
      if (boss.word === 'kiln-mother') feedKilnMother(boss)
      return false
    }
    return true
  })
}

/** Half a bolt's box, by its kind: a feather is thin enough to duck under. */
const boltHalf = (bolt: BossBolt): number => (bolt.kind === 'feather' ? WEATHERCOCK_FEATHER_HALF : BOSS_BOLT_HALF)

/** Coals and sparks roll along the floor and fall off ledges; feathers sail
 *  straight. Each dies at stone, off the room, or when its time runs out. */
function moveBolts(world: RoomWorld, boss: BossState, dt: number): void {
  if (boss.bolts.length === 0) return
  boss.bolts = boss.bolts.filter(bolt => {
    bolt.life -= dt
    bolt.x += bolt.vx * dt
    if (bolt.kind !== 'feather') {
      const half = boltHalf(bolt)
      bolt.vy = Math.min(bolt.vy + BOSS_GRAVITY * dt, BOSS_MAX_FALL)
      const ny = bolt.y + bolt.vy * dt
      const footRow = Math.floor((ny + half) / TILE)
      if (bolt.vy > 0 && solidAt(world, Math.floor(bolt.x / TILE), footRow)) { bolt.y = footRow * TILE - half; bolt.vy = 0 } else bolt.y = ny
    }
    if (bolt.life <= 0 || bolt.x < 0 || bolt.x > roomWidth(world)) return false
    return !solidAt(world, Math.floor(bolt.x / TILE), Math.floor(bolt.y / TILE))
  })
}

/** True when its body or one of its bolts touches her. */
function touchesHero(world: RoomWorld, boss: BossState): boolean {
  const p = world.player, b = boss.body
  if (p.x < b.x + b.w && p.x + p.w > b.x && p.y < b.y + b.h && p.y + p.h > b.y) return true
  return boss.bolts.some(bolt => {
    const half = boltHalf(bolt)
    return p.x < bolt.x + half && p.x + p.w > bolt.x - half && p.y < bolt.y + half && p.y + p.h > bolt.y - half
  })
}

/** Its weak spots shut and its shell open: each boss's own step opens what it shows. */
function shutWeakSpots(boss: BossState): void {
  boss.crushCell = boss.emberCell = null
  boss.armoured = false
}

/** Runs the room's boss for one step. Nothing without a boss. */
export function updateBoss(world: RoomWorld, dt: number): void {
  const boss = bossOf(world)
  const tower = world.tower
  if (!boss || !tower || !(dt >= 0)) return
  if (boss.down) { tower.hurtCells = []; return }
  keepPrizeHidden(world)
  if (world.lives < boss.lives) restartBoss(world, boss)
  boss.lives = world.lives
  // Its own clock: stopped for the specs' still foes, halved under the moon dial.
  const bossDt = world.rules.freezeFoes ? 0 : tower.moon > 0 ? dt * MOON_DIAL_SHARE : dt

  // A stone laid into its open weak spot since the last step is spent on it.
  const watch = boss.watch
  if (watch && !boss.watchSolid && solidAt(world, watch.col, watch.row) && hurtBoss(world, boss, 'crush')) {
    setTile(world, watch.col, watch.row, EMPTY)
    if (boss.down) { tower.hurtCells = []; return }
  }

  boss.mercy = Math.max(0, boss.mercy - bossDt)
  boss.spare = Math.max(0, boss.spare - bossDt)
  boss.dim = Math.max(0, boss.dim - bossDt)
  shutWeakSpots(boss)
  if (boss.rest > 0) {
    // Lying where it fell; it climbs back when its while is up and she is off its stones.
    boss.rest = Math.max(0, boss.rest - bossDt)
    if (boss.rest <= DANGER_EPSILON && !climbBack(world, boss)) boss.rest = DANGER_EPSILON
  } else if (boss.flying || grounded(world, boss.body)) {
    // Its own steps; in the air (a hop, or a fall once its stones are gone)
    // it has nothing to push from, and only falls.
    const kit: BossKit = { walk: dx => walkBoss(world, boss, dx), moveY: dy => moveBossY(world, boss.body, dy), hurtHero: () => hurtHero(world, boss) }
    switch (boss.word) {
      case 'taproot': updateTaproot(world, boss, bossDt, kit); break
      case 'kiln-mother': updateKilnMother(world, boss, bossDt, kit); break
      case 'saltjaw': updateSaltjaw(world, boss, bossDt, kit); break
      case 'mainspring': updateMainspring(world, boss, bossDt, kit); break
      case 'weathercock': updateWeathercock(world, boss, bossDt, kit); break
    }
  }
  if (world.state !== 'playing' || world.lives < boss.lives) return
  fallBoss(world, boss, bossDt)
  if (boss.down) { tower.hurtCells = []; return }
  // The Mainspring's landings shorten her lantern for a while.
  if (boss.dim > 0 && tower.light > 0) tower.light = Math.min(tower.light, MAINSPRING_DIM_TILES)

  emberBoss(world, boss)
  if (boss.down) { tower.hurtCells = []; return }
  moveBolts(world, boss, bossDt)
  tower.hurtCells = openCells(boss)
  if (touchesHero(world, boss)) hurtHero(world, boss)

  // What the next step's crush check compares against.
  boss.watch = boss.crushCell && hurtable(boss, 'crush') ? boss.crushCell : null
  boss.watchSolid = !!boss.watch && solidAt(world, boss.watch.col, boss.watch.row)
}

/** An ember or a crushing stone reached this cell; true when it hurt the boss.
 *  The wand asks before it lays a stone (a hit spends the stone), and an
 *  ember asks for each cell it crosses. */
export function hitBoss(world: RoomWorld, cell: Cell, verb: 'ember' | 'crush'): boolean {
  const boss = bossOf(world)
  if (!boss) return false
  const spot = verb === 'crush' ? boss.crushCell : boss.emberCell
  if (!spot || !sameCell(spot, cell)) return false
  return hurtBoss(world, boss, verb)
}
