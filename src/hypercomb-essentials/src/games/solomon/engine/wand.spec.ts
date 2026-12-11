// games/solomon/engine/wand.spec.ts
//
// Headless engine checks for the wand: which cell a cast lands in (the apex
// conjure, targeting while standing, ducking and jumping), and the finds a
// cast uncovers (secrets, deep secrets, the resonance hum, wisp drift).

import { describe, expect, it } from 'vitest'
import { Engine } from './engine.js'
import { REVEAL_POP_T, SIM_DT, TILE } from './constants.js'
import { BRICK, EMPTY, fromAscii } from '../rooms/room-format.js'
import { check } from './check.test.js'
import { feet, flatRoom, secretRoom, step } from './rooms.test.js'
import { bossOf } from './boss.js'
import { throwEmber } from './fire.js'
import { TAPROOT_ARENA } from './tower-arenas.test.js'
import { castWand } from './wand.js'
import { createRoomWorld } from './world.js'

function testApexConjure(): void {
  // Rise, cast when the foot row first climbs one row, drift right, land ON the
  // conjured brick — the signature staircase-in-the-air trick.
  const e = flatRoom()
  step(e, 0.2)
  const startRow = Math.floor((feet(e) - 1) / TILE)
  e.input.jump = true
  let cast = false
  let castCol = -1
  const castRow = startRow - 1
  for (let i = 0; i < Math.round(2.5 / SIM_DT); i++) {
    e.update(SIM_DT)
    if (!cast && e.player.vy < 0 && Math.floor((feet(e) - 1) / TILE) === castRow) {
      const t = e.targetCell()
      const r = e.cast()
      cast = true
      castCol = t.col
      check('mid-air cast conjures', r === 'conjure', `got ${r}`)
      e.input.right = true   // drift onto the new block
    }
    if (cast && e.onGround) break
  }
  check('conjured brick exists', cast && e.tileAt(castCol, castRow) === BRICK)
  check('landed on the conjured brick', e.onGround && Math.abs(feet(e) - castRow * TILE) < 0.5,
    `feet=${feet(e).toFixed(1)} want ${castRow * TILE}`)
}

function testWandTargeting(): void {
  // The airborne cast obeys intent, not pixels: every rising tick targets one
  // row above the takeoff row (jump+cast on the same frame reaches the brick
  // overhead), the apex hang can never aim TWO rows up, and only after falling
  // below the takeoff row does the target track the feet again.

  // 2-high wall: dispel the lower brick standing, the upper brick on frame 1 of a jump.
  const wall = () => new Engine(fromAscii('wall', [
    '##################',
    '#D...............#',
    '#................#',
    '#................#',
    '#.....B..........#',
    '#....PB..........#',
    '##################',
  ]))
  let e = wall()
  step(e, 0.2)
  check('standing cast dispels the brick at body level', e.cast() === 'dispel' && e.tileAt(6, 5) === EMPTY)
  e.input.jump = true
  e.update(SIM_DT)
  check('first rising tick targets the brick overhead', e.targetCell().row === 4 && !e.onGround)
  check('jump-cast dispels the brick overhead', e.cast() === 'dispel' && e.tileAt(6, 4) === EMPTY)

  // The whole arc: never two-up, and the upper row owns the meat of the jump.
  e = wall()
  step(e, 0.2)
  e.cast()
  e.input.jump = true
  let upper = 0, twoUp = 0
  for (let i = 0; i < 140; i++) {
    e.update(SIM_DT)
    const r = e.targetCell().row
    if (r === 4) upper++
    if (r <= 3) twoUp++
    if (e.onGround && i > 5) break
  }
  check('apex never aims two rows up (no stray mid-air block)', twoUp === 0, `${twoUp} ticks`)
  check('upper row holds through the arc (≥0.5s)', upper * SIM_DT >= 0.5, `${(upper * SIM_DT).toFixed(3)}s`)

  // Tight ceiling (one free row): the whole rise still offers the upper cell.
  const ceil = new Engine(fromAscii('ceil', [
    '##################',
    '#................#',
    '#..D.P...........#',
    '##################',
  ]))
  step(ceil, 0.2)
  ceil.input.jump = true
  let hits = 0
  for (let i = 0; i < 60; i++) {
    ceil.update(SIM_DT)
    if (ceil.targetCell().row === 1) hits++
    if (ceil.onGround && i > 5) break
  }
  check('low-ceiling hop offers the head-height cell (≥0.15s)', hits * SIM_DT >= 0.15, `${(hits * SIM_DT).toFixed(3)}s`)
  ceil.input.jump = false
  step(ceil, 0.3)
  ceil.input.jump = true
  ceil.update(SIM_DT)
  check('low-ceiling jump-cast conjures the upper block', ceil.cast() === 'conjure' && ceil.tileAt(6, 1) === BRICK)

  // Walk-off fall: the target tracks the feet down (the rescue-cast), no pin.
  const ledge = new Engine(fromAscii('ledge', [
    '##################',
    '#D...............#',
    '#....P...........#',
    '#..####..........#',
    '#................#',
    '#................#',
    '##################',
  ]))
  step(ledge, 0.2)
  ledge.input.right = true
  const rows: number[] = []
  let flew = false
  for (let i = 0; i < 200; i++) {
    ledge.update(SIM_DT)
    if (!ledge.onGround) { flew = true; rows.push(ledge.targetCell().row) }
    if (flew && ledge.onGround) break
  }
  const descends = rows.length > 0 && rows.every((r, i) => i === 0 || r >= rows[i - 1])
  check('walk-off fall tracks the feet down through the drop', flew && descends && rows[0] === 2 && rows[rows.length - 1] >= 4,
    `rows ${rows.join(',')}`)
}

function testSecrets(): void {
  const level = fromAscii('secrets', [
    '##############',
    '#D...........#',
    '#............#',
    '#..P.........#',
    '##############',
  ], { hidden: [{ col: 8, row: 3, kind: 'jar' }] })
  level.items.push({ col: 5, row: 3, kind: 'jewel', hidden: true, secret: true })
  const e = new Engine(level)
  e.update(SIM_DT)
  e.facing = 1
  // walk next to the secret cell: teleport Dana so his wand targets (5,3)
  e.player.x = 4 * TILE + (TILE - e.player.w) / 2
  const r = e.cast()
  const secretItem = e.items.find(i => i.secret)!
  check('wand reveals the secret (no brick conjured)', r === 'conjure' && e.tileAt(5, 3) === EMPTY
    && !secretItem.hidden && e.secretFlash === 1 && e.secretCell?.col === 5)
  // dispel the hidden-item brick → revealFlash
  e.player.x = 7 * TILE + (TILE - e.player.w) / 2
  const r2 = e.cast()
  const hiddenItem = e.items.find(i => i.kind === 'jar')!
  check('breaking the brick uncovers the hidden item', r2 === 'dispel' && !hiddenItem.hidden
    && e.revealFlash === 1 && e.revealCell?.col === 8)
}

function testDeepSecret(): void {
  const level = secretRoom()
  level.items.push({ col: 5, row: 3, kind: 'treasure', hidden: true, secret: true, deep: true })
  const e = new Engine(level)
  e.update(SIM_DT)
  e.facing = 1
  e.player.x = 4 * TILE + (TILE - e.player.w) / 2   // wand targets (5,3)
  const r1 = e.cast()
  const it = e.items.find(i => i.secret)!
  check('deep secret: the first cast walls it in, still asleep', r1 === 'conjure'
    && e.tileAt(5, 3) === BRICK && it.hidden === true && e.secretFlash === 0)
  check('deep secret: the wand hums hot at distance zero', e.resonanceFlash === 1 && e.resonanceHot)
  const r2 = e.cast()
  check('deep secret: breaking the brick pays out as a SECRET', r2 === 'dispel'
    && !it.hidden && e.secretFlash === 1 && e.revealFlash === 0 && e.secretCell?.col === 5)
}

function testResonance(): void {
  const level = secretRoom()
  level.items.push({ col: 5, row: 3, kind: 'jewel', hidden: true, secret: true })
  const e = new Engine(level)
  e.update(SIM_DT)
  e.facing = -1
  e.player.x = 10 * TILE + (TILE - e.player.w) / 2   // casts (9,3): four cells out
  e.cast()
  check('a cast far from any secret stays silent', e.resonanceFlash === 0)
  e.player.x = 8 * TILE + (TILE - e.player.w) / 2    // casts (7,3): two cells out
  e.cast()
  check('two cells out: the wand hums cold', e.resonanceFlash === 1 && !e.resonanceHot)
  e.player.x = 7 * TILE + (TILE - e.player.w) / 2    // casts (6,3): one cell out
  e.cast()
  check('one cell out: the wand hums hot', e.resonanceFlash === 2 && e.resonanceHot)
}

function testFairyDowsing(): void {
  const level = secretRoom()
  level.items.push({ col: 10, row: 3, kind: 'jewel', hidden: true, secret: true })
  const e = new Engine(level)
  e.fairies.push({ x: 12.5 * TILE, y: 1.5 * TILE, phase: 0, taken: false })
  const f = e.fairies[0]
  const sx = 10.5 * TILE, sy = 3.5 * TILE
  const d0 = Math.hypot(f.x - sx, f.y - sy)
  step(e, 4)
  const d1 = Math.hypot(f.x - sx, f.y - sy)
  check('a freed fairy drifts in to circle the sleeping secret', d1 < d0 && d1 < TILE * 2.2,
    `d0=${d0.toFixed(0)} d1=${d1.toFixed(0)}`)
  // she circles the neighbourhood — never settling on the cell, never leaving it
  let sum = 0
  for (let i = 0; i < 240; i++) { e.update(SIM_DT); sum += Math.hypot(f.x - sx, f.y - sy) }
  const avgD = sum / 240
  check('the fairy orbits nearby without parking on the cell', avgD > TILE * 0.5 && avgD < TILE * 2,
    `avg=${avgD.toFixed(0)}`)
}

function testRevealRunsOnTheClock(): void {
  const level = secretRoom()
  level.items.push({ col: 5, row: 3, kind: 'jewel', hidden: true, secret: true })
  const e = new Engine(level)
  e.update(SIM_DT)
  e.facing = 1
  e.player.x = 4 * TILE + (TILE - e.player.w) / 2   // wand targets (5,3)
  e.cast()
  const it = e.items.find(i => i.secret)!
  expect(it.hidden).toBe(false)
  expect(it.reveal).toBe(REVEAL_POP_T)
  // A fifth of a second in half-length steps: the pop runs on the clock, not per step.
  for (let i = 0; i < 24; i++) e.update(1 / 120)
  expect(Math.abs(it.reveal - (REVEAL_POP_T - 0.2))).toBeLessThan(1e-9)
}

describe('room engine: the wand and its finds', () => {
  it('apex conjure', testApexConjure)
  it('wand targeting', testWandTargeting)
  it('secrets', testSecrets)
  it('deep secret', testDeepSecret)
  it('resonance', testResonance)
  it('fairy dowsing', testFairyDowsing)
  it('the reveal pop runs on the clock, whatever the step length', testRevealRunsOnTheClock)
})

describe('what a cast leaves for the art', () => {
  it('castLift is true after a lift and false after a lay or an ember', () => {
    const e = new Engine(fromAscii('lift', [
      '##########',
      '#D.......#',
      '#P.B.....#',
      '##########',
    ]))
    e.player.x = 2 * TILE + (TILE - e.player.w) / 2
    e.facing = 1
    expect(e.world.castLift).toBe(false)
    expect(e.cast()).toBe('dispel')
    expect(e.world.castLift).toBe(true)
    expect(e.cast()).toBe('conjure')
    expect(e.world.castLift).toBe(false)
    expect(e.cast()).toBe('dispel')
    expect(e.world.castLift).toBe(true)
    e.world.ammo.push(false)
    throwEmber(e.world)
    expect(e.world.castLift).toBe(false)
  })
})

describe('a boss in the way', () => {
  it('a stone is never laid inside a standing boss, and is once it is down', () => {
    const world = createRoomWorld(TAPROOT_ARENA, { candleBurn: 0 })
    const boss = bossOf(world)!
    // The hero on the floor just left of the boss's lower-left cell, facing it.
    world.player.x = 4 * TILE + (TILE - world.player.w) / 2
    world.player.y = 8 * TILE - world.player.h
    world.onGround = true
    world.facing = 1
    expect(boss.crushCell).toBeNull()
    expect(castWand(world)).toBe('blocked')
    expect(world.grid[7 * world.cols + 5]).toBe(EMPTY)
    boss.down = true
    expect(castWand(world)).toBe('conjure')
    expect(world.grid[7 * world.cols + 5]).toBe(BRICK)
  })

  it('a stone is refused inside the boss even before the room has taken a step', () => {
    const world = createRoomWorld(TAPROOT_ARENA, { candleBurn: 0 })
    // No step and no bossOf call: the boss has not been started yet.
    expect(world.tower?.boss).toBeNull()
    world.player.x = 4 * TILE + (TILE - world.player.w) / 2
    world.player.y = 8 * TILE - world.player.h
    world.onGround = true
    world.facing = 1
    expect(castWand(world)).toBe('blocked')
    expect(world.grid[7 * world.cols + 5]).toBe(EMPTY)
  })
})
