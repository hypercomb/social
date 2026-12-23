// games/bubble/engine/boss-ground.spec.ts
//
// The ground bosses, each in an arena boss room: the stag beetle, the
// caterpillar, the bullfrog and the praying mantis. Their moves, the hazards
// they bring (a segment, the tongue), one hit per bubble, the level's waits
// (bossWait, never a warning), and a soak of whole fights on laps 1, 3 and 6.

import { describe, expect, it } from 'vitest'
import type { BossKind } from '../rounds/round-format.js'
import { arenaRound } from './arena.test.js'
import type { ArenaRows } from './arena.test.js'
import { createBoss, damageBoss, updateBoss } from './boss.js'
import { bossRage } from './boss-kit.js'
import { slashZone } from './boss-ground.js'
import { blowBubble } from './bubbles.js'
import {
  BOSS_DYING_TIME, CATERPILLAR_CLIMB_COOLDOWN, CATERPILLAR_SPACING, CATERPILLAR_SPEED, CATERPILLAR_TURN_EVERY, DIFFICULTY, ENTER_TIME,
  EXTREME_TEMPO, FROG_BIG_HOP, FROG_HOP_DRIFT, FROG_SMALL_HOP, FROG_TONGUE_AIM, FROG_TONGUE_COOLDOWN, FROG_TONGUE_HEIGHT,
  FROG_TONGUE_REACH, FROG_TONGUE_TIME, FROG_WAIT_TIME, MANTIS_LEAP_COOLDOWN, MANTIS_LEAP_DRIFT, MANTIS_LEAP_RANGE,
  MANTIS_LEAP_SPEED,
  MANTIS_REST_TIME, MANTIS_SLASH_AIM, MANTIS_SLASH_REACH, MANTIS_SLASH_TIME, MANTIS_WALK_SPEED, PLAYER_HEIGHT,
  PLAYER_WIDTH, STAG_AIM_TIME, STAG_CHARGE_SPEED, STAG_CHARGE_TIME, STAG_DAZE_TIME, STAG_HOP_COOLDOWN,
  STAG_REST_TIME, STAG_SIGHT_TILES, STAG_WALK_SPEED, STEP, TILE, WORLD_WIDTH,
} from './constants.js'
import { boxBottom, boxCenterX, boxCenterY, boxRight, boxStandingAt } from './geometry.js'
import { resolveInteractions } from './interactions.js'
import { createPlayer, placePlayerAtStart } from './player.js'
import { Random } from './random.js'
import type { BossAttack, BossMove, BossState, Difficulty, GameEvent, PlayerState, World } from './types.js'
import { createWorld } from './world.js'

// ── rooms, bees and time ─────────────────────────────────────────────────

const FLOOR = 25
/** An inner row (30 cells): `fill`, then `parts` written in at their columns (1-based, as in the full row). */
function row(parts: Readonly<Record<number, string>> = {}, fill = '.'): string {
  const cells = Array.from({ length: 30 }, () => fill)
  for (const [at, text] of Object.entries(parts)) [...text].forEach((ch, i) => { cells[Number(at) - 1 + i] = ch })
  return cells.join('')
}

interface Room {
  readonly world: World
  readonly bee: PlayerState
}

/** A boss room of `kind` drawn from `rows`, one bee, on `lap`, at `difficulty`. */
function bossRoom(
  kind: BossKind, rows: ArenaRows, options: { lap?: number; seed?: number; difficulty?: Difficulty } = {},
): Room {
  const definition = arenaRound(rows, { kind: 'boss', bossKind: kind })
  const bee = createPlayer(0)
  const world = createWorld({
    index: 0, definition, lap: options.lap ?? 1, seed: options.seed ?? 3, players: [bee], difficulty: options.difficulty ?? 'normal',
  })
  placePlayerAtStart(world, bee)
  bee.invulnerable = 0
  return { world, bee }
}

/** Put the bee standing with its middle over column `col`, its feet on top of row `onRow`. */
function standAt(bee: PlayerState, col: number, onRow: number): void {
  bee.body = boxStandingAt(col * TILE + TILE / 2, onRow * TILE, PLAYER_WIDTH, PLAYER_HEIGHT)
  bee.grounded = true
}

/** Steps of the boss only (the bees stand where they are put). */
function step(world: World, steps = 1, each?: () => void): void {
  for (let i = 0; i < steps; i++) {
    world.time += STEP
    world.playTime += STEP
    updateBoss(world, STEP)
    each?.()
  }
}

/** Create the room's boss and play until it is active. */
function enter(world: World): BossState {
  const boss = createBoss(world)
  for (let i = 0; i * STEP < ENTER_TIME * 2 && boss.phase !== 'active'; i++) step(world)
  expect(boss.phase).toBe('active')
  world.events.length = 0
  return boss
}

/** Play until `done`; the steps it took. */
function until(world: World, done: () => boolean, limitSeconds = 20): number {
  let steps = 0
  while (!done()) {
    if (steps * STEP > limitSeconds) throw new Error(`still waiting after ${limitSeconds} s`)
    step(world)
    steps++
  }
  return steps
}

type EventOf<T extends GameEvent['type']> = Extract<GameEvent, { type: T }>
const eventsOf = <T extends GameEvent['type']>(world: World, type: T): EventOf<T>[] =>
  world.events.filter((event): event is EventOf<T> => event.type === type)
const attacks = (world: World): BossAttack[] => eventsOf(world, 'boss-attack').map(event => event.attack)
const feet = (box: { y: number; h: number }): number => box.y + box.h

// ── the stag beetle ──────────────────────────────────────────────────────

/** A plain floor with the @ at column 3: the stag stands at x 36..92. */
const STAG_FLOOR: ArenaRows = { 20: row({ 3: '@' }) }

describe('the stag beetle', () => {
  it('lands under its @, on the floor', () => {
    const { world } = bossRoom('stag-beetle', { 18: row({ 10: '@' }) })
    const boss = enter(world)
    expect(boxCenterX(boss.body)).toBe((10 + 1) * TILE)
    expect(feet(boss.body)).toBe(FLOOR * TILE)
    expect(boss.grounded).toBe(true)
    expect(boss.move).toBe('walk')
  })

  it('walks at a bee out of sight, and aims only once it is within STAG_SIGHT_TILES', () => {
    const { world, bee } = bossRoom('stag-beetle', STAG_FLOOR)
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    const x = boss.body.x
    step(world)
    expect(boss.move).toBe('walk')
    expect(boss.facing).toBe(1)
    expect(boss.vx).toBe(STAG_WALK_SPEED)
    expect(boss.body.x).toBeCloseTo(x + STAG_WALK_SPEED * STEP, 9)
    until(world, () => boss.move !== 'walk')
    expect(boss.move).toBe('aim')
    const away = Math.abs(boxCenterX(bee.body) - boxCenterX(boss.body))
    expect(away).toBeLessThanOrEqual(STAG_SIGHT_TILES * TILE)
    expect(away).toBeGreaterThan(STAG_SIGHT_TILES * TILE - STAG_WALK_SPEED * STEP * 2)
  })

  it('never aims through a solid block between it and the bee', () => {
    const { world, bee } = bossRoom('stag-beetle', { ...STAG_FLOOR, 24: row({ 12: '#' }) })
    standAt(bee, 18, FLOOR)
    const boss = enter(world)
    const moves = new Set<BossMove>()
    step(world, Math.round(4 / STEP), () => moves.add(boss.move))
    expect([...moves]).toEqual(['walk'])
    expect(boxRight(boss.body)).toBeLessThanOrEqual(12 * TILE)
  })

  it('never aims at a bee on another level; it hops to a ledge up to STAG_HOP_ROWS when the bee is higher', () => {
    const { world, bee } = bossRoom('stag-beetle', { ...STAG_FLOOR, 21: row({ 18: '=============' }) })
    standAt(bee, 26, 21)
    const boss = enter(world)
    const seen: BossMove[] = []
    until(world, () => { if (seen.at(-1) !== boss.move) seen.push(boss.move); return boss.move === 'hop' })
    expect(seen).toEqual(['walk', 'hop'])
    expect(attacks(world)).toEqual(['hop'])
    expect(boss.vy).toBeLessThan(0)
    expect(boss.cooldown).toBeCloseTo(STAG_HOP_COOLDOWN, 9)
    until(world, () => boss.grounded)
    expect(feet(boss.body)).toBe(21 * TILE)
    // On the bee's level now, it aims.
    until(world, () => boss.move === 'aim')
  })

  it('charges after STAG_AIM_TIME and says so, then rests when the charge runs out', () => {
    const { world, bee } = bossRoom('stag-beetle', STAG_FLOOR)
    standAt(bee, 15, FLOOR)
    const boss = enter(world)
    step(world)
    expect(boss.move).toBe('aim')
    const aim = until(world, () => boss.move !== 'aim')
    expect(Math.abs(aim - STAG_AIM_TIME / STEP)).toBeLessThanOrEqual(1)
    expect(boss.move).toBe('charge')
    expect(attacks(world)).toEqual(['charge'])
    const x = boss.body.x
    step(world)
    expect(boss.vx).toBe(STAG_CHARGE_SPEED)
    until(world, () => boss.move !== 'charge')
    expect(boss.move).toBe('rest')
    expect(boss.moveTime).toBeCloseTo(STAG_REST_TIME, 9)
    expect(boss.body.x - x).toBeCloseTo(STAG_CHARGE_SPEED * STAG_CHARGE_TIME, -1)
  })

  it('a charge into a wall dazes it for STAG_DAZE_TIME', () => {
    const { world, bee } = bossRoom('stag-beetle', { 20: row({ 20: '@' }) })
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    until(world, () => boss.move === 'charge')
    until(world, () => boss.move !== 'charge')
    expect(boss.move).toBe('rest')
    expect(boxRight(boss.body)).toBe(WORLD_WIDTH - TILE)
    expect(boss.moveTime).toBe(STAG_DAZE_TIME)
  })

  it('a charge that meets the edge of its ledge stops there and rests', () => {
    const { world, bee } = bossRoom('stag-beetle', { 16: row({ 5: '@' }), 20: row({ 2: '=============' }) })
    standAt(bee, 12, 20)
    const boss = enter(world)
    expect(feet(boss.body)).toBe(20 * TILE)
    until(world, () => boss.move === 'charge')
    until(world, () => boss.move !== 'charge')
    expect(boss.move).toBe('rest')
    expect(boss.moveTime).toBeCloseTo(STAG_REST_TIME, 9)
    step(world)
    expect(boss.grounded).toBe(true)
    expect(feet(boss.body)).toBe(20 * TILE)
  })

  it('rage quickens it as its health falls', () => {
    const { world, bee } = bossRoom('stag-beetle', STAG_FLOOR)
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    boss.hp = 1
    step(world)
    expect(bossRage(boss)).toBeGreaterThan(1)
    expect(boss.vx).toBeCloseTo(STAG_WALK_SPEED * bossRage(boss), 9)
  })
})

// ── the caterpillar ──────────────────────────────────────────────────────

describe('the caterpillar', () => {
  it('lies straight behind its head at entry: hp − 1 parts CATERPILLAR_SPACING apart', () => {
    const { world, bee } = bossRoom('caterpillar', { 20: row({ 14: '@' }) })
    standAt(bee, 28, 10)
    const boss = enter(world)
    expect(boss.parts).toHaveLength(boss.hp - 1)
    expect(boss.facing).toBe(1)
    boss.trail.forEach((point, i) => {
      expect(point.x).toBeCloseTo(boxCenterX(boss.body) - CATERPILLAR_SPACING * (i + 1), 9)
      expect(point.y).toBeCloseTo(boxCenterY(boss.body), 9)
      expect(boxCenterX(boss.parts[i])).toBeCloseTo(point.x, 9)
    })
  })

  it('faces 1 at creation wherever its @ is, so its trail lies left, inside the walls (B2#13)', () => {
    for (const col of [16, 24]) {
      const { world, bee } = bossRoom('caterpillar', { 20: row({ [col]: '@' }) })
      standAt(bee, 2, 10)
      const boss = enter(world)
      const where = `@ at column ${col}`
      expect(boxCenterX(boss.body), where).toBeGreaterThan(WORLD_WIDTH / 2)
      expect(boss.facing, where).toBe(1)
      expect(boss.parts, where).toHaveLength(boss.hp - 1)
      boss.trail.forEach((point, i) => {
        expect(point.x, where).toBeCloseTo(boxCenterX(boss.body) - CATERPILLAR_SPACING * (i + 1), 9)
      })
      for (const part of boss.parts) {
        expect(part.x, where).toBeGreaterThanOrEqual(TILE)
        expect(boxRight(part), where).toBeLessThanOrEqual(WORLD_WIDTH - TILE)
        expect(world.terrain.overlapsSolid(part), where).toBe(false)
      }
    }
  })

  it('its parts follow the head\'s path, CATERPILLAR_SPACING apart, as it crawls', () => {
    const { world, bee } = bossRoom('caterpillar', { 20: row({ 14: '@' }) })
    standAt(bee, 2, FLOOR)
    const boss = enter(world)
    step(world, Math.round(3 / STEP))
    expect(boss.facing).toBe(-1)
    expect(Math.abs(boss.vx)).toBeCloseTo(CATERPILLAR_SPEED, 9)
    expect(boss.parts).toHaveLength(boss.hp - 1)
    const head = { x: boxCenterX(boss.body), y: boxCenterY(boss.body) }
    expect(Math.hypot(head.x - boss.trail[0].x, head.y - boss.trail[0].y)).toBeLessThan(CATERPILLAR_SPACING)
    for (let i = 1; i < boss.trail.length; i++) {
      const a = boss.trail[i - 1]
      const b = boss.trail[i]
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(CATERPILLAR_SPACING, 6)
      expect(boxCenterX(boss.parts[i])).toBeCloseTo(b.x, 9)
      expect(boxCenterY(boss.parts[i])).toBeCloseTo(b.y, 9)
    }
  })

  it('a hit sheds its tail: one part fewer, \'boss-shed\' there and a berry', () => {
    const { world, bee } = bossRoom('caterpillar', { 20: row({ 14: '@' }) })
    standAt(bee, 28, 10)
    const boss = enter(world)
    const parts = boss.parts.length
    const tail = boss.parts[parts - 1]
    damageBoss(world, 0, boxCenterX(boss.body), boxCenterY(boss.body))
    expect(boss.parts).toHaveLength(parts - 1)
    expect(eventsOf(world, 'boss-shed')).toEqual([{ type: 'boss-shed', x: boxCenterX(tail), y: boxCenterY(tail) }])
    expect(world.items.filter(item => item.treat === 'berry')).toHaveLength(1)
  })

  it('climbs to a ledge toward a higher bee', () => {
    const { world, bee } = bossRoom('caterpillar', { 18: row({ 14: '@' }), 21: row({}, '=') })
    standAt(bee, 28, 21)
    const boss = enter(world)
    expect(feet(boss.body)).toBe(21 * TILE)
    // Up on the ledge already: put it on the floor under it.
    const { world: low, bee: lowBee } = bossRoom('caterpillar', { 22: row({ 14: '@' }), 21: row({ 1: '==========', 21: '==========' }) })
    standAt(lowBee, 28, 21)
    const climber = enter(low)
    expect(feet(climber.body)).toBe(FLOOR * TILE)
    until(low, () => climber.move === 'climb')
    expect(attacks(low)).toEqual(['climb'])
    expect(climber.cooldown).toBeCloseTo(CATERPILLAR_CLIMB_COOLDOWN, 9)
    until(low, () => climber.move === 'crawl')
    expect(feet(climber.body)).toBe(21 * TILE)
  })

  it('drops off an edge toward a lower bee, and turns at it otherwise', () => {
    const { world, bee } = bossRoom('caterpillar', { 14: row({ 12: '@' }), 18: row({ 2: '==================' }) })
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    expect(feet(boss.body)).toBe(18 * TILE)
    until(world, () => feet(boss.body) === FLOOR * TILE && boss.grounded)

    const { world: high, bee: highBee } = bossRoom('caterpillar', { 14: row({ 12: '@' }), 18: row({ 2: '==================' }), 6: row({ 26: '=====' }) })
    standAt(highBee, 28, 6)
    const stays = enter(high)
    step(high, Math.round(12 / STEP), () => { if (feet(stays.body) !== 18 * TILE) throw new Error('it left its ledge') })
    expect(attacks(high)).toEqual([])
  })

  it('at its death every segment is shed', () => {
    const { world, bee } = bossRoom('caterpillar', { 20: row({ 14: '@' }) })
    standAt(bee, 28, 10)
    const boss = enter(world)
    const parts = boss.parts.length
    while (boss.hp > 0) damageBoss(world, 0, boxCenterX(boss.body), boxCenterY(boss.body))
    expect(boss.phase).toBe('dying')
    expect(boss.parts).toEqual([])
    expect(boss.trail).toEqual([])
    expect(eventsOf(world, 'boss-shed')).toHaveLength(parts)
  })
})

// ── the bullfrog ─────────────────────────────────────────────────────────

/** The frog at x 64..128 on the floor, facing right. */
const FROG_FLOOR: ArenaRows = { 20: row({ 5: '@' }) }

describe('the bullfrog', () => {
  it('sits FROG_WAIT_TIME, then hops small toward a bee on its level out of reach, drifting at FROG_HOP_DRIFT', () => {
    const { world, bee } = bossRoom('bullfrog', FROG_FLOOR)
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    expect(boss.move).toBe('wait')
    expect(boss.moveTime).toBe(FROG_WAIT_TIME)
    const waited = until(world, () => boss.move === 'hop')
    expect(Math.abs(waited - FROG_WAIT_TIME / STEP)).toBeLessThanOrEqual(1)
    expect(attacks(world)).toEqual(['hop'])
    expect(boss.vy).toBe(-FROG_SMALL_HOP)
    expect(boss.vx).toBe(FROG_HOP_DRIFT)
    until(world, () => boss.move === 'wait')
    expect(boss.grounded).toBe(true)
    expect(boss.moveTime).toBeCloseTo(FROG_WAIT_TIME, 9)
  })

  it('hops big toward a higher bee and lands on a ledge', () => {
    const room = bossRoom('bullfrog', { 17: row({ 5: '@' }), 21: row({ 10: '=====================' }) })
    standAt(room.bee, 28, 21)
    const frog = enter(room.world)
    expect(feet(frog.body)).toBe(FLOOR * TILE)
    until(room.world, () => frog.move === 'hop')
    expect(frog.vy).toBe(-FROG_BIG_HOP)
    let ledge = false
    for (let hops = 0; hops < 6 && !ledge; hops++) {
      until(room.world, () => frog.move === 'wait')
      ledge = feet(frog.body) === 21 * TILE
      if (!ledge) until(room.world, () => frog.move === 'hop')
    }
    expect(ledge).toBe(true)
    expect(frog.grounded).toBe(true)
  })

  it('its tongue aims for FROG_TONGUE_AIM, lashes out and back along its row over FROG_TONGUE_TIME, then cools down', () => {
    const { world, bee } = bossRoom('bullfrog', FROG_FLOOR)
    standAt(bee, 12, FLOOR)
    const boss = enter(world)
    step(world)
    expect(boss.move).toBe('aim')
    expect(boss.strike).toBeNull()
    const aim = until(world, () => boss.move !== 'aim')
    expect(Math.abs(aim - FROG_TONGUE_AIM / STEP)).toBeLessThanOrEqual(1)
    expect(boss.move).toBe('tongue')
    expect(attacks(world)).toEqual(['tongue'])
    const widths: number[] = []
    until(world, () => {
      if (boss.strike) {
        expect(boss.strike.x).toBe(boxRight(boss.body))
        expect(boss.strike.h).toBe(FROG_TONGUE_HEIGHT)
        expect(boss.strike.y + boss.strike.h / 2).toBeCloseTo(boxCenterY(boss.body), 9)
        widths.push(boss.strike.w)
      }
      return boss.move !== 'tongue'
    })
    expect(Math.abs(widths.length + 2 - FROG_TONGUE_TIME / STEP)).toBeLessThanOrEqual(2)
    const most = Math.max(...widths)
    expect(most).toBeGreaterThan(FROG_TONGUE_REACH * 0.99)
    const peak = widths.indexOf(most)
    for (let i = 1; i <= peak; i++) expect(widths[i]).toBeGreaterThanOrEqual(widths[i - 1])
    for (let i = peak + 1; i < widths.length; i++) expect(widths[i]).toBeLessThanOrEqual(widths[i - 1])
    expect(boss.move).toBe('wait')
    expect(boss.strike).toBeNull()
    expect(boss.cooldown).toBeCloseTo(FROG_TONGUE_COOLDOWN, 9)
  })

  it('a solid block in its row cuts the tongue short', () => {
    const { world, bee } = bossRoom('bullfrog', { ...FROG_FLOOR, 23: row({ 13: '#' }) })
    standAt(bee, 15, FLOOR)
    const boss = enter(world)
    let most = 0
    until(world, () => boss.move === 'tongue')
    until(world, () => { most = Math.max(most, boss.strike?.w ?? 0); return boss.move !== 'tongue' })
    expect(most).toBe(13 * TILE - boxRight(boss.body))
  })
})

// ── the praying mantis ───────────────────────────────────────────────────

describe('the praying mantis', () => {
  it('walks at a far bee, leaps once it is within MANTIS_LEAP_RANGE, and not again before MANTIS_LEAP_COOLDOWN', () => {
    const { world, bee } = bossRoom('mantis', { 20: row({ 3: '@' }) })
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    step(world)
    expect(boss.move).toBe('walk')
    expect(boss.vx).toBe(MANTIS_WALK_SPEED)
    until(world, () => boss.move === 'leap')
    expect(attacks(world)).toEqual(['leap'])
    expect(boss.vx).toBe(MANTIS_LEAP_DRIFT)
    expect(boss.vy).toBe(-MANTIS_LEAP_SPEED)
    expect(boss.cooldown).toBeCloseTo(MANTIS_LEAP_COOLDOWN, 9)
    until(world, () => boss.move !== 'leap')
    const landedWith = boss.cooldown
    expect(landedWith).toBeGreaterThan(0)
    bee.body.x = boss.body.x + boss.body.w + MANTIS_SLASH_REACH + TILE * 2
    const leapt = until(world, () => boss.move === 'leap' || boss.move === 'aim')
    if (boss.move === 'leap') expect(leapt * STEP).toBeGreaterThanOrEqual(landedWith - STEP)
  })

  it('a bee in its slash zone: claws raised MANTIS_SLASH_AIM, the cut for MANTIS_SLASH_TIME, then a rest', () => {
    const { world, bee } = bossRoom('mantis', { 20: row({ 5: '@' }) })
    const boss = createBoss(world)
    bee.body.x = 2 * TILE
    step(world, Math.round(ENTER_TIME / STEP) + 2)
    expect(boss.phase).toBe('active')
    standAt(bee, Math.floor((boxRight(boss.body) + TILE) / TILE), FLOOR)
    world.events.length = 0
    step(world)
    expect(boss.move).toBe('aim')
    expect(boss.strike).toBeNull()
    const aim = until(world, () => boss.move !== 'aim')
    expect(Math.abs(aim - MANTIS_SLASH_AIM / STEP)).toBeLessThanOrEqual(1)
    expect(boss.move).toBe('slash')
    expect(attacks(world)).toEqual(['slash'])
    expect(boss.strike).toEqual(slashZone(boss))
    expect(boss.strike?.w).toBe(MANTIS_SLASH_REACH)
    expect(boss.strike?.y).toBe(boss.body.y - TILE)
    expect(boss.strike ? feet(boss.strike) : 0).toBe(feet(boss.body))
    const cut = until(world, () => boss.move !== 'slash')
    expect(Math.abs(cut - MANTIS_SLASH_TIME / STEP)).toBeLessThanOrEqual(1)
    expect(boss.move).toBe('rest')
    expect(boss.strike).toBeNull()
    expect(boss.moveTime).toBeCloseTo(MANTIS_REST_TIME, 9)
  })
})

// ── what hurts a bee, and one hit per bubble (B2#11, B2#12) ──────────────

describe('the ground bosses\' hazards', () => {
  it('a bee standing beside a caterpillar segment on the same floor is hurt', () => {
    const { world, bee } = bossRoom('caterpillar', { 20: row({ 14: '@' }) })
    standAt(bee, 28, 10)
    const boss = enter(world)
    const tail = boss.parts[boss.parts.length - 1]
    bee.body = boxStandingAt(boxCenterX(tail), FLOOR * TILE, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(bee.body.x + bee.body.w).toBeLessThan(boss.body.x)
    resolveInteractions(world)
    expect(bee.phase).toBe('dying')
  })

  it('a bee level with the middle of the frog\'s tongue is hurt', () => {
    const { world, bee } = bossRoom('bullfrog', FROG_FLOOR)
    standAt(bee, 12, FLOOR)
    const boss = enter(world)
    until(world, () => boss.move === 'tongue')
    until(world, () => (boss.strike?.w ?? 0) > FROG_TONGUE_REACH * 0.9)
    const strike = boss.strike
    if (!strike) throw new Error('no tongue')
    bee.body = boxStandingAt(strike.x + strike.w / 2, FLOOR * TILE, PLAYER_WIDTH, PLAYER_HEIGHT)
    expect(bee.body.x).toBeGreaterThan(boxRight(boss.body))
    resolveInteractions(world)
    expect(bee.phase).toBe('dying')
  })

  it('a bubble over the caterpillar\'s head and a part sheds exactly one segment', () => {
    const { world, bee } = bossRoom('caterpillar', { 20: row({ 14: '@' }) })
    standAt(bee, 28, 10)
    const boss = enter(world)
    const bubble = blowBubble(world, bee)
    expect(bubble.bossShot).toBe(true)
    bubble.x = (boss.body.x + boxCenterX(boss.parts[0])) / 2
    bubble.y = boxCenterY(boss.body)
    const hp = boss.hp
    const parts = boss.parts.length
    resolveInteractions(world)
    expect(boss.hp).toBe(hp - 1)
    expect(boss.parts).toHaveLength(parts - 1)
    expect(eventsOf(world, 'boss-shed')).toHaveLength(1)
  })
})

// ── the level: quicker waits, the same warnings (§1.65, §1.84) ──────────

interface Timing {
  /** Steps of its warning, when it has one. */
  readonly warning: number | null
  /** Its first wait between attacks, in seconds. */
  readonly wait: number
}

/** Each boss's first warning and first wait in its own room at `difficulty`, on one seed. */
const TIMINGS: Readonly<Record<'stag-beetle' | 'caterpillar' | 'bullfrog' | 'mantis', (difficulty: Difficulty) => Timing>> = {
  // The stag: its aim, then the rest after a charge that runs out.
  'stag-beetle': difficulty => {
    const { world, bee } = bossRoom('stag-beetle', STAG_FLOOR, { difficulty })
    standAt(bee, 15, FLOOR)
    const boss = enter(world)
    until(world, () => boss.move === 'aim')
    const warning = until(world, () => boss.move !== 'aim')
    until(world, () => boss.move === 'rest')
    return { warning, wait: boss.moveTime }
  },
  // The caterpillar has no warning: its wait is the cooldown after its first climb.
  caterpillar: difficulty => {
    const { world, bee } = bossRoom('caterpillar', { 22: row({ 14: '@' }), 21: row({ 1: '==========', 21: '==========' }) }, { difficulty })
    standAt(bee, 28, 21)
    const boss = enter(world)
    until(world, () => boss.move === 'climb')
    return { warning: null, wait: boss.cooldown }
  },
  // The frog: its sit before the first hop, and its throat's swelling before the tongue.
  bullfrog: difficulty => {
    const { world, bee } = bossRoom('bullfrog', FROG_FLOOR, { difficulty })
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    const wait = boss.moveTime
    const near = bossRoom('bullfrog', FROG_FLOOR, { difficulty })
    standAt(near.bee, 12, FLOOR)
    const lasher = enter(near.world)
    until(near.world, () => lasher.move === 'aim')
    const warning = until(near.world, () => lasher.move !== 'aim')
    expect(lasher.move).toBe('tongue')
    until(near.world, () => lasher.move !== 'tongue')
    expect(lasher.cooldown).toBeCloseTo(bossWaitAt(difficulty, FROG_TONGUE_COOLDOWN), 9)
    return { warning, wait }
  },
  // The mantis: its raised claws, then the rest after the cut.
  mantis: difficulty => {
    const { world, bee } = bossRoom('mantis', { 20: row({ 5: '@' }) }, { difficulty })
    const boss = createBoss(world)
    bee.body.x = 2 * TILE
    step(world, Math.round(ENTER_TIME / STEP) + 2)
    standAt(bee, Math.floor((boxRight(boss.body) + TILE) / TILE), FLOOR)
    until(world, () => boss.move === 'aim')
    const warning = until(world, () => boss.move !== 'aim')
    until(world, () => boss.move === 'rest')
    return { warning, wait: boss.moveTime }
  },
}

const bossWaitAt = (difficulty: Difficulty, seconds: number): number => seconds * DIFFICULTY[difficulty].bossTempo

describe('the level reaches the ground bosses only through their waits', () => {
  for (const [kind, timing] of Object.entries(TIMINGS)) {
    it(`${kind}: its first wait is bossTempo times Normal's at Hard and EXTREME_TEMPO times at Extreme; its warning is unchanged`, () => {
      const normal = timing('normal')
      const hard = timing('hard')
      const extreme = timing('extreme')
      const easy = timing('easy')
      expect(normal.wait).toBeGreaterThan(0)
      expect(hard.wait).toBeCloseTo(normal.wait * DIFFICULTY.hard.bossTempo, 9)
      expect(extreme.wait).toBeCloseTo(normal.wait * EXTREME_TEMPO, 9)
      expect(easy.wait).toBeCloseTo(normal.wait * DIFFICULTY.easy.bossTempo, 9)
      expect(hard.wait).toBeLessThan(normal.wait)
      expect(hard.warning).toBe(normal.warning)
      expect(extreme.warning).toBe(normal.warning)
      expect(easy.warning).toBe(normal.warning)
    })
  }

  it('the stag\'s hop and the mantis\'s leap cool down by the level too; the stag\'s daze does not', () => {
    for (const difficulty of ['normal', 'hard', 'extreme'] as const) {
      const hop = bossRoom('stag-beetle', { 22: row({ 3: '@' }), 21: row({}, '=') }, { difficulty })
      standAt(hop.bee, 26, 21)
      const stag = enter(hop.world)
      until(hop.world, () => stag.move === 'hop')
      expect(stag.cooldown).toBeCloseTo(bossWaitAt(difficulty, STAG_HOP_COOLDOWN), 9)

      const leap = bossRoom('mantis', { 20: row({ 3: '@' }) }, { difficulty })
      standAt(leap.bee, 28, FLOOR)
      const mantis = enter(leap.world)
      until(leap.world, () => mantis.move === 'leap')
      expect(mantis.cooldown).toBeCloseTo(bossWaitAt(difficulty, MANTIS_LEAP_COOLDOWN), 9)

      const wall = bossRoom('stag-beetle', { 20: row({ 20: '@' }) }, { difficulty })
      standAt(wall.bee, 28, FLOOR)
      const dazed = enter(wall.world)
      until(wall.world, () => dazed.move === 'charge')
      until(wall.world, () => dazed.move !== 'charge')
      expect(dazed.moveTime).toBe(STAG_DAZE_TIME)
    }
  })

  for (const difficulty of ['normal', 'hard', 'extreme', 'easy'] as const) {
    it(`${difficulty}: the frog sits bossWait(FROG_WAIT_TIME) each time it lands from a hop`, () => {
      const { world, bee } = bossRoom('bullfrog', FROG_FLOOR, { difficulty })
      standAt(bee, 28, FLOOR)
      const frog = enter(world)
      for (let hop = 0; hop < 2; hop++) {
        until(world, () => frog.move === 'hop')
        until(world, () => frog.move !== 'hop')
        expect(frog.move).toBe('wait')
        expect(frog.grounded).toBe(true)
        expect(frog.moveTime).toBeCloseTo(bossWaitAt(difficulty, FROG_WAIT_TIME), 9)
      }
    })

    it(`${difficulty}: the frog sits bossWait(FROG_WAIT_TIME) once its tongue is back`, () => {
      const { world, bee } = bossRoom('bullfrog', FROG_FLOOR, { difficulty })
      standAt(bee, 12, FLOOR)
      const frog = enter(world)
      until(world, () => frog.move === 'tongue')
      until(world, () => frog.move !== 'tongue')
      expect(frog.move).toBe('wait')
      expect(frog.moveTime).toBeCloseTo(bossWaitAt(difficulty, FROG_WAIT_TIME), 9)
    })

    it(`${difficulty}: a stag whose charge meets the edge of its ledge rests bossWait(STAG_REST_TIME)`, () => {
      const { world, bee } = bossRoom('stag-beetle', { 16: row({ 5: '@' }), 20: row({ 2: '=============' }) }, { difficulty })
      standAt(bee, 12, 20)
      const stag = enter(world)
      until(world, () => stag.move === 'charge')
      const charged = until(world, () => stag.move !== 'charge')
      // The edge stopped it, not the charge running out.
      expect(charged * STEP).toBeLessThan(STAG_CHARGE_TIME - STEP)
      expect(Math.abs(boxRight(stag.body) - 15 * TILE)).toBeLessThan(TILE)
      expect(stag.move).toBe('rest')
      expect(stag.moveTime).toBeCloseTo(bossWaitAt(difficulty, STAG_REST_TIME), 9)
    })
  }
})

// ── rage: every speed a ground boss moves at, and the frog's sit (d§3.1) ─

describe('rage quickens every ground boss', () => {
  it('the caterpillar crawls at CATERPILLAR_SPEED × bossRage', () => {
    const { world, bee } = bossRoom('caterpillar', { 20: row({ 14: '@' }) })
    standAt(bee, 2, FLOOR)
    const boss = enter(world)
    boss.hp = 1
    step(world, 2)
    expect(bossRage(boss)).toBeGreaterThan(1)
    expect(Math.abs(boss.vx)).toBeCloseTo(CATERPILLAR_SPEED * bossRage(boss), 9)
  })

  it('the stag charges at STAG_CHARGE_SPEED × bossRage', () => {
    const { world, bee } = bossRoom('stag-beetle', STAG_FLOOR)
    standAt(bee, 15, FLOOR)
    const boss = enter(world)
    boss.hp = 1
    until(world, () => boss.move === 'charge')
    step(world)
    expect(boss.move).toBe('charge')
    expect(bossRage(boss)).toBeGreaterThan(1)
    expect(boss.vx).toBeCloseTo(STAG_CHARGE_SPEED * bossRage(boss), 9)
  })

  it('the stag hops forward at STAG_WALK_SPEED × bossRage', () => {
    const { world, bee } = bossRoom('stag-beetle', { ...STAG_FLOOR, 21: row({ 18: '=============' }) })
    standAt(bee, 26, 21)
    const boss = enter(world)
    boss.hp = 1
    until(world, () => boss.move === 'hop')
    step(world)
    expect(boss.move).toBe('hop')
    expect(bossRage(boss)).toBeGreaterThan(1)
    expect(boss.vx).toBeCloseTo(boss.facing * STAG_WALK_SPEED * bossRage(boss), 9)
  })

  it('the mantis walks at MANTIS_WALK_SPEED × bossRage', () => {
    const { world, bee } = bossRoom('mantis', { 20: row({ 3: '@' }) })
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    boss.hp = 1
    step(world)
    expect(boss.move).toBe('walk')
    expect(bossRage(boss)).toBeGreaterThan(1)
    expect(boss.vx).toBeCloseTo(MANTIS_WALK_SPEED * bossRage(boss), 9)
  })

  it('a hurt frog sits FROG_WAIT_TIME / bossRage, then hops drifting at FROG_HOP_DRIFT × bossRage', () => {
    const { world, bee } = bossRoom('bullfrog', FROG_FLOOR)
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    boss.hp = 1
    const rage = bossRage(boss)
    expect(rage).toBeGreaterThan(1)
    expect(boss.moveTime).toBe(FROG_WAIT_TIME)
    const sat = until(world, () => boss.move === 'hop')
    expect(Math.abs(sat - FROG_WAIT_TIME / rage / STEP)).toBeLessThanOrEqual(1)
    expect(boss.vx).toBeCloseTo(FROG_HOP_DRIFT * rage, 9)
  })
})

// ── more of d§3.1's movement ─────────────────────────────────────────────

describe('the ground bosses\' movement rules', () => {
  it('a mantis on a ledge never walks off it: facing a bee out of leap range it waits at the edge, and with no bee it turns', () => {
    const { world, bee } = bossRoom('mantis', { 16: row({ 5: '@' }), 20: row({ 2: '=============' }) })
    standAt(bee, 28, FLOOR)
    const boss = enter(world)
    expect(feet(boss.body)).toBe(20 * TILE)
    const onLedge = (): void => {
      if (feet(boss.body) !== 20 * TILE || !boss.grounded) throw new Error(`it left its ledge at x ${boss.body.x}`)
      if (boss.move === 'leap') throw new Error('it leapt')
    }
    step(world, Math.round(6 / STEP), onLedge)
    expect(boss.facing).toBe(1)
    expect(boxCenterX(bee.body) - boxCenterX(boss.body)).toBeGreaterThan(MANTIS_LEAP_RANGE)
    expect(boss.vx).toBe(0)
    bee.phase = 'out'
    const facings = new Set<number>()
    step(world, Math.round(12 / STEP), () => { onLedge(); facings.add(boss.facing) })
    expect([...facings].sort()).toEqual([-1, 1])
  })

  it('a caterpillar on a bee\'s level turns toward it at most once every CATERPILLAR_TURN_EVERY', () => {
    const { world, bee } = bossRoom('caterpillar', { 20: row({ 14: '@' }) })
    standAt(bee, 16, FLOOR)
    const boss = enter(world)
    const turns: number[] = []
    let facing = boss.facing
    let steps = 0
    step(world, Math.round(8 / STEP), () => {
      steps++
      if (boss.facing !== facing) { turns.push(steps); facing = boss.facing }
    })
    expect(turns.length).toBeGreaterThanOrEqual(2)
    for (let i = 1; i < turns.length; i++) {
      expect((turns[i] - turns[i - 1]) * STEP).toBeGreaterThanOrEqual(CATERPILLAR_TURN_EVERY - STEP * 1.5)
    }
  })

  it('a frog never aims its tongue at a bee in reach behind a solid block', () => {
    const { world, bee } = bossRoom('bullfrog', { ...FROG_FLOOR, 24: row({ 10: '#' }) })
    standAt(bee, 13, FLOOR)
    const boss = enter(world)
    expect(boxCenterX(bee.body) - boxRight(boss.body)).toBeLessThanOrEqual(FROG_TONGUE_REACH)
    const moves = new Set<BossMove>()
    until(world, () => { moves.add(boss.move); return boss.move === 'hop' })
    expect(moves.has('aim')).toBe(false)
  })

  it('the mantis\'s cut stays on it: one that slashes while still falling has its strike at its slash zone every step', () => {
    const { world, bee } = bossRoom('mantis', { 20: row({ 5: '@' }) })
    const boss = enter(world)
    boss.body.y -= TILE * 10
    boss.grounded = false
    boss.vy = 0
    boss.facing = 1
    const zone = slashZone(boss)
    bee.body = { x: zone.x + TILE, y: zone.y + TILE, w: PLAYER_WIDTH, h: PLAYER_HEIGHT }
    step(world)
    expect(boss.move).toBe('aim')
    until(world, () => boss.move === 'slash')
    expect(boss.grounded).toBe(false)
    const tops = new Set<number>()
    until(world, () => {
      if (boss.move !== 'slash') return true
      expect(boss.strike).toEqual(slashZone(boss))
      tops.add(boss.strike?.y ?? NaN)
      return false
    })
    expect(tops.size).toBeGreaterThan(1)
  })

  it('a frog hopping into a solid block comes back off it, its drift reversed and facing turned', () => {
    // A solid wall at column 12 from row 8 to the floor; the frog at x 64..128, the bee past the wall.
    const rows: Record<number, string> = {}
    for (let r = 8; r <= 24; r++) rows[r] = r === 20 ? row({ 5: '@', 12: '#' }) : row({ 12: '#' })
    const { world, bee } = bossRoom('bullfrog', rows)
    standAt(bee, 20, FLOOR)
    const boss = enter(world)
    until(world, () => boss.move === 'hop')
    expect(boss.vx).toBe(FROG_HOP_DRIFT)
    until(world, () => boss.move !== 'hop' || boss.vx < 0)
    expect(boss.move).toBe('hop')
    expect(boss.vx).toBe(-FROG_HOP_DRIFT)
    expect(boss.facing).toBe(-1)
    expect(boxRight(boss.body)).toBeLessThanOrEqual(12 * TILE)
  })
})

// ── soak ─────────────────────────────────────────────────────────────────

/** A room with ledges on three levels, two low solid blocks, and spots a bee may stand on. */
const SOAK_ROOM: ArenaRows = {
  6: row({ 15: '@' }),
  12: row({ 4: '======', 21: '======' }),
  17: row({ 11: '========' }),
  21: row({ 2: '=======', 22: '=======' }),
  24: row({ 9: '#', 21: '##' }),
}
const SOAK_SPOTS: readonly (readonly [number, number])[] = [
  [3, FLOOR], [15, FLOOR], [27, FLOOR], [4, 21], [25, 21], [14, 17], [6, 12], [24, 12],
]

function soak(kind: BossKind, lap: number, seed: number): void {
  const { world, bee } = bossRoom(kind, SOAK_ROOM, { lap, seed })
  standAt(bee, SOAK_SPOTS[0][0], SOAK_SPOTS[0][1])
  const boss = enter(world)
  const chance = new Random(seed * 31 + lap)
  const fail = (what: string): never => { throw new Error(`${kind} lap ${lap} seed ${seed}: ${what} at t=${world.playTime.toFixed(3)} (${boss.move})`) }
  const terrain = world.terrain
  const moves = new Set<BossMove>()
  const places = new Set<number>()
  let steps = 0
  const checkBoss = (): void => {
    const { body } = boss
    if (![body.x, body.y, boss.vx, boss.vy, boss.moveTime, boss.cooldown].every(Number.isFinite)) fail('not finite')
    if (body.x < TILE || boxRight(body) > WORLD_WIDTH - TILE) fail('past a wall')
    if (boxBottom(body) > terrain.height) fail('below the floor')
    if (boss.phase === 'active' && terrain.overlapsSolid(body)) fail(`inside a solid block ${JSON.stringify(body)} vx ${boss.vx} vy ${boss.vy}`)
    for (const part of boss.parts) {
      if (![part.x, part.y].every(Number.isFinite)) fail('a part is not finite')
      if (boss.phase === 'active' && terrain.overlapsSolid(part)) fail('a part is inside a solid block')
    }
    if (boss.strike && ![boss.strike.x, boss.strike.w].every(Number.isFinite)) fail('its strike is not finite')
  }
  step(world, Math.round(40 / STEP), () => {
    steps++
    moves.add(boss.move)
    places.add(Math.round(boss.body.x))
    if (steps % 90 === 0) {
      const [col, onRow] = SOAK_SPOTS[chance.integer(0, SOAK_SPOTS.length - 1)]
      standAt(bee, col, onRow)
    }
    if (steps % 45 === 0 && chance.chance(0.5) && boss.hp > 1) damageBoss(world, 0, boxCenterX(boss.body), boxCenterY(boss.body))
    world.events.length = 0
    checkBoss()
  })
  expect(boss.hp).toBeLessThan(boss.maxHp)
  expect(places.size).toBeGreaterThan(TILE)
  if (kind !== 'caterpillar') expect(moves.size).toBeGreaterThan(1)
  while (boss.hp > 0) damageBoss(world, 0, boxCenterX(boss.body), boxCenterY(boss.body))
  until(world, () => boss.defeated, BOSS_DYING_TIME * 2)
  expect(world.items.filter(item => item.treat === 'golden-comb')).toHaveLength(1)
}

describe('soak', () => {
  for (const kind of ['stag-beetle', 'caterpillar', 'bullfrog', 'mantis'] as const) {
    for (const lap of [1, 3, 6]) {
      it(`${kind} on lap ${lap}: whole fights on three seeds stay finite, inside the walls and out of the blocks, then die and pay`, () => {
        for (const seed of [11, 12, 13]) soak(kind, lap, seed)
      })
    }
  }
})
