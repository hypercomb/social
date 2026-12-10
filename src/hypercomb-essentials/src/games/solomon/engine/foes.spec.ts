// games/solomon/engine/foes.spec.ts
//
// Headless engine checks for every foe's state machine, run in the small
// rooms of rooms.test.ts.

import { describe, it } from 'vitest'
import { Engine } from './engine.js'
import { SIM_DT, TILE } from './constants.js'
import type { EnemyState } from './types.js'
import { EMPTY, fromAscii } from '../rooms/room-format.js'
import { check } from './check.test.js'
import { foe, until } from './rooms.test.js'

function testGoblinCharge(): void {
  const e = new Engine(fromAscii('goblinCharge', [
    '##################',
    '#D...............#',
    '#................#',
    '#....g......P....#',
    '#########..#######',
    '#................#',
    '#................#',
    '##################',
  ]))
  const g = foe(e, 'goblin')
  const seen = new Set<EnemyState>()
  let telegraphRamped = false
  let chargeSpeed = 0
  let prevX = g.x
  const t = until(e, 6, () => {
    seen.add(g.state)
    if (g.state === 'windup' && g.telegraph > 0.5) telegraphRamped = true
    if (g.state === 'attack') chargeSpeed = Math.max(chargeSpeed, Math.abs(g.x - prevX) / SIM_DT)
    prevX = g.x
    return !g.alive
  })
  check('goblin chases → telegraphs → charges', seen.has('chase') && seen.has('windup') && seen.has('attack'),
    [...seen].join(','))
  check('goblin windup telegraph ramps', telegraphRamped)
  check('goblin charge is 1.6×', chargeSpeed > 62 * 1.5 && chargeSpeed < 62 * 1.7, `v=${chargeSpeed.toFixed(1)}`)
  check('goblin charges off the ledge and drop-dies', t > 0 && e.killCause === 'drop')
}

function testGoblinCrush(): void {
  const e = new Engine(fromAscii('goblinCrush', [
    '############',
    '#D.........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#...Pg.....#',
    '############',
  ]))
  e.update(SIM_DT)
  const score0 = e.score
  e.facing = 1
  const r = e.cast()
  check('crush cast conjures', r === 'conjure', r)
  check('goblin crushed', e.killFlash === 1 && e.killCause === 'crush' && !foe(e, 'goblin').alive)
  check('crush scores', e.score === score0 + 200, `${e.score - score0}`)
}

function testGargoil(): void {
  // scan-pause at a ledge (Dana far below — never triggers a shot)
  const scanRoom = new Engine(fromAscii('gargoilScan', [
    '################',
    '#D.............#',
    '#r.............#',
    '#####..........#',
    '#............P.#',
    '################',
  ]))
  const r1 = foe(scanRoom, 'gargoil')
  let scanned = false
  let dirBefore: number = r1.dir
  const flipped = until(scanRoom, 4, () => {
    if (r1.state === 'scan') { scanned = true; dirBefore = r1.dir }
    return scanned && r1.state === 'patrol' && r1.dir !== dirBefore
  })
  check('gargoil scans at the edge, then flips', scanned && flipped > 0)

  // telegraphed shot on the same row
  const e = new Engine(fromAscii('gargoilShot', [
    '################',
    '#D.............#',
    '#..............#',
    '#..r......P....#',
    '################',
  ]))
  const r2 = foe(e, 'gargoil')
  let ramp = false
  const fired = until(e, 2.2, () => {
    if (r2.state === 'windup' && r2.telegraph > 0.5) ramp = true
    return e.shotFlash > 0
  })
  check('gargoil telegraphs then fires', fired > 0 && ramp && e.shots.length === 1)
}

function testDragon(): void {
  // burst: 3 shots, ~0.16s apart
  const e = new Engine(fromAscii('dragonBurst', [
    '##################',
    '#D...............#',
    '#................#',
    '#..a.........P...#',
    '##################',
  ]))
  const times: number[] = []
  let prevShots = 0
  let t = 0
  until(e, 3.4, () => {
    t += SIM_DT
    if (e.shotFlash > prevShots) { times.push(t); prevShots = e.shotFlash }
    return times.length >= 3
  })
  const gapsOk = times.length === 3
    && Math.abs((times[1] - times[0]) - 0.16) < 0.04
    && Math.abs((times[2] - times[1]) - 0.16) < 0.04
  check('dragon fires a 3-shot burst at 0.16s gaps', gapsOk, times.map(x => x.toFixed(2)).join(','))

  // ledge refusal while hunting
  const led = new Engine(fromAscii('dragonLedge', [
    '################',
    '#D.............#',
    '#a.............#',
    '#####..........#',
    '#...........P..#',
    '################',
  ]))
  const d = foe(led, 'dragon')
  until(led, 3, () => false)
  check('dragon refuses the ledge', d.alive && d.x < 5 * TILE, `x=${d.x.toFixed(1)}`)
}

function testSaramandor(): void {
  const e = new Engine(fromAscii('saramandor', [
    '##################',
    '#D...............#',
    '#................#',
    '#....s......P....#',
    '##################',
  ]))
  const s = foe(e, 'saramandor')
  const fired = until(e, 2.4, () => e.shotFlash > 0)
  check('saramandor fires', fired > 0)
  let fled = false
  const xAtShot = s.x
  until(e, 0.6, () => { if (s.state === 'flee' && s.x < xAtShot - 4) fled = true; return fled })
  check('saramandor flees away after firing', fled && s.dir === -1)
}

function testGhost(): void {
  const e = new Engine(fromAscii('ghost', [
    '################',
    '#D.............#',
    '#..............#',
    '#h....B....P...#',
    '################',
  ]))
  const h = foe(e, 'ghost')
  let hunted = false
  const smashed = until(e, 4, () => {
    if (h.state === 'hunt') hunted = true
    return e.smashCell !== null && e.tileAt(6, 3) === EMPTY
  })
  check('ghost hunts on its row', hunted)
  check('ghost smashes the brick', smashed > 0 && e.smashCell?.col === 6)
  check('ghost stun state entered', h.state === 'stun')
  const xAfter = h.x
  let moved = false
  until(e, 0.3, () => { if (h.state === 'stun' && Math.abs(h.x - xAfter) > 0.5) moved = true; return false })
  check('ghost is frozen while stunned', !moved)
}

function testNeul(): void {
  const e = new Engine(fromAscii('neul', [
    '############',
    '#D.........#',
    '#..........#',
    '#l.B..P....#',
    '############',
  ]))
  const l = foe(e, 'neul')
  let brickIntactUntilSwoop = true
  let sawWindup = false
  const swooped = until(e, 4, () => {
    if (l.state !== 'swoop' && l.state !== 'rise' && e.tileAt(3, 3) === EMPTY) brickIntactUntilSwoop = false
    if (l.state === 'windup' && l.telegraph > 0.5) sawWindup = true
    return l.state === 'swoop'
  })
  check('neul aligns without smashing, then telegraphs a swoop', swooped > 0 && sawWindup && brickIntactUntilSwoop)
  check('neul swoop vector is locked toward Dana', Math.abs(Math.hypot(l.lockX, l.lockY) - 1) < 1e-6 && l.lockX > 0)
  const smashed = until(e, 1.2, () => e.tileAt(3, 3) === EMPTY)
  check('neul smashes bricks during the swoop', smashed > 0)
}

function testSparkball(): void {
  const e = new Engine(fromAscii('sparkball', [
    '##########',
    '#........#',
    '#...k....#',
    '#........#',
    '#BB......#',
    '#PB......#',
    '##########',
  ]))
  const k = foe(e, 'sparkball')
  const baseVx = Math.abs(k.vx), baseVy = Math.abs(k.vy)
  let sawWindup = false
  const supered = until(e, 20, () => {
    if (k.state === 'windup') sawWindup = true
    return k.state === 'attack'
  })
  check('sparkball supercharges after its bounce quota', supered > 0 && sawWindup && k.bounces >= 6)
  check('supercharge is 1.6×', Math.abs(Math.abs(k.vx) - baseVx * 1.6) < 1e-9 && Math.abs(Math.abs(k.vy) - baseVy * 1.6) < 1e-9)
  const reverted = until(e, 3, () => k.state === 'patrol')
  check('sparkball renormalizes EXACTLY to base', reverted > 0
    && Math.abs(k.vx) === baseVx && Math.abs(k.vy) === baseVy && k.bounces < 6)
}

function testDemonheadAndMirror(): void {
  const e = new Engine(fromAscii('mirror', [
    '##############',
    '#............#',
    '#....M.......#',
    '#............#',
    '#BB..........#',
    '#PB..........#',
    '##############',
  ]))
  // mirror telegraph ramps, then a spawn pops
  const m = e.mirrors[0]
  let ramped = false
  const spawned = until(e, 2, () => {
    if (m.telegraph > 0.5 && e.spawnFlash === 0) ramped = true
    return e.spawnFlash > 0
  })
  check('mirror telegraphs then emits', spawned > 0 && ramped && e.spawnCell?.col === 5)
  const first = e.enemies[e.enemies.length - 1]
  const dir1 = first.dir
  until(e, 2.5, () => e.spawnFlash > 1)
  const second = e.enemies[e.enemies.length - 1]
  check('mirror alternates emission direction', second.dir === -dir1)

  // demonhead cycles drift → windup → dart, and expiry scores nothing
  const seen = new Set<EnemyState>()
  const scoreBefore = e.score
  const expired = until(e, 9, () => {
    seen.add(first.state)
    return !first.alive
  })
  check('demonhead cycles drift/windup/dart', seen.has('drift') && seen.has('windup') && seen.has('dart'),
    [...seen].join(','))
  check('demonhead expiry scores nothing', expired > 0 && e.killCause === 'expire' && e.score === scoreBefore)
  // cap: never more than 3 live spawns
  let maxLive = 0
  until(e, 6, () => {
    maxLive = Math.max(maxLive, e.enemies.filter(x => x.alive && x.kind === 'demonhead').length)
    return false
  })
  check('mirror honors the 3-live cap', maxLive <= 3 && maxLive >= 2, `max=${maxLive}`)
}

function testPanel(): void {
  const e = new Engine(fromAscii('panel', [
    '##############',
    '#D...........#',
    '#............#',
    '#..P......n..#',
    '##############',
  ]))
  const n = foe(e, 'panel')
  // a fireball sails straight through the invulnerable panel
  e.addAmmo(false)
  e.update(SIM_DT)
  e.facing = 1
  e.fireball()
  let passed = false
  until(e, 1.4, () => {
    if (e.fireballs.some(f => f.x > (n.x + n.w + 4))) passed = true
    return passed
  })
  check('fireball passes through the panel', passed && n.alive)
  // telegraph ramps before each shot
  let ramp = false
  const fired = until(e, 2.6, () => {
    if (n.state === 'windup' && n.telegraph > 0.5) ramp = true
    return e.shotFlash > 0
  })
  check('panel telegraphs before firing', fired > 0 && ramp)
}

describe('room engine: foes', () => {
  it('goblin charge', testGoblinCharge)
  it('goblin crush', testGoblinCrush)
  it('gargoil', testGargoil)
  it('dragon', testDragon)
  it('saramandor', testSaramandor)
  it('ghost', testGhost)
  it('neul', testNeul)
  it('sparkball', testSparkball)
  it('demonhead and mirror', testDemonheadAndMirror)
  it('panel', testPanel)
})
