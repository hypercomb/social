// games/solomon/rooms/solver.spec.ts
//
// The solver proves itself on four small rooms: a flat walk, a step too high
// to jump (a cast and a climb), a key sealed in brick (lift it, then lay a
// step to the door) and a room that cannot be cleared (the key behind
// permanent stone), which must come back unproven. Every route it finds is
// replayed on a fresh world and must win.
//
// Measured speed, 2026-12-09, on a quiet machine (about 1% CPU), the median
// of seven runs of this spec alone, read from its own 'solver speed' line:
// one foe-less step of the real engine costs 2.2 us under vitest (2.1 to
// 2.3); a search steps about 1,550 ticks per node (36 actions, each to the
// next rest) and runs about 200 nodes per second (197 to 208). The four
// fixtures take 109 nodes (flat 4, step 36, sealed 45, impossible 24) in
// about 0.5 s. A 16 x 12 Tower room of the same shape costs about the same
// per node; size the content waves from nodes, not seconds.

import { describe, expect, it } from 'vitest'
import { SIM_DT } from '../engine/constants.js'
import { fromAscii, type LevelDef } from './room-format.js'
import { VAULT_ROUTE_SPOTS, checkRoute, replayRoute, towerRouteWorld } from './route-check.js'
import {
  BANDS, PHASE_TICKS, dangerTimers, playTape, proofWorld, solveRoom, solveTowerRoom, stateKey, stepBits, timedWorld,
  type Solution, type TowerSolution,
} from './solver.test.js'
import { tidyTowerRoom, type TowerAdmitted, type TowerRoom } from './tower-format.js'

const FLAT = fromAscii('solver flat', [
  '############',
  '#..........#',
  '#..........#',
  '#P...K....D#',
  '############',
])

const STEP = fromAscii('solver step', [
  '############',
  '#..........#',
  '#.......K.D#',
  '#......#####',
  '#......#####',
  '#P.....#####',
  '############',
])

const SEALED = fromAscii('solver sealed', [
  '############',
  '#..........#',
  '#.........D#',
  '#.......####',
  '#.......####',
  '#P...B..####',
  '############',
], { hidden: [{ col: 5, row: 5, kind: 'key' }] })

const IMPOSSIBLE = fromAscii('solver impossible', [
  '#########',
  '#P.#.K.D#',
  '#########',
])

const now = (): number => performance.now()
/** Each case finishes in a few seconds on a quiet machine; the margin is for a busy one. */
const SPEC_TIMEOUT = 300_000
/** A search for a cell no one can reach ends when this many nodes are spent (the found ones take tens). */
const UNREACHED_NODES = 300
/** Every search this file runs: nodes, steps and milliseconds, for the speed line. */
const searches: { nodes: number; stepped: number; ms: number }[] = []

function timedSolve(level: LevelDef): Solution {
  const begun = now()
  // No wall-clock limit here: the node budget alone decides, so a loaded
  // machine cannot turn an exhausted search into a timeout.
  const solution = solveRoom(level, { share: BANDS.b, now, timeoutMs: Infinity })
  searches.push({ nodes: solution.nodes, stepped: solution.stepped, ms: now() - begun })
  return solution
}

function solved(level: LevelDef): Extract<Solution, { ok: true }> {
  const solution = timedSolve(level)
  if (!solution.ok) throw new Error(`${level.name}: unproven (${solution.unproven}) after ${solution.nodes} nodes`)
  return solution
}

function replays(level: LevelDef, solution: Extract<Solution, { ok: true }>): void {
  const replay = playTape(proofWorld(level), solution.tape)
  expect(replay.won, `${level.name} replays to the door`).toBe(true)
  expect(replay.lifeLost).toBe(false)
  expect(replay.keyTick).toBeGreaterThan(0)
  expect(replay.keyTick).toBeLessThanOrEqual(replay.ticks)
  expect(replay.ticks).toBe(solution.ticks)
}

describe('the room solver', () => {
  it('walks a flat room: key, then door', () => {
    const solution = solved(FLAT)
    replays(FLAT, solution)
    expect(solution.tape.some(([, bits]) => bits & 16)).toBe(false)
  }, SPEC_TIMEOUT)

  it('lays a stone to climb a step too high to jump', () => {
    const solution = solved(STEP)
    replays(STEP, solution)
    expect(solution.tape.some(([, bits]) => bits & 16)).toBe(true)
  }, SPEC_TIMEOUT)

  it('lifts the brick a key is sealed in, then lays a step to the door', () => {
    const solution = solved(SEALED)
    replays(SEALED, solution)
    expect(solution.tape.filter(([, bits]) => bits & 16).length).toBeGreaterThanOrEqual(2)
  }, SPEC_TIMEOUT)

  it('calls a room with its key behind permanent stone unproven', () => {
    const solution = timedSolve(IMPOSSIBLE)
    expect(solution.ok).toBe(false)
    if (!solution.ok) expect(solution.unproven).toBe('every reachable rest was tried')
  }, SPEC_TIMEOUT)

  it('measures the engine and the search', () => {
    const world = proofWorld(STEP)
    const ticks = 6000
    const start = now()
    for (let i = 0; i < ticks; i++) stepBits(world, i % 120 < 60 ? 2 : 1)
    const perTick = (now() - start) * 1000 / ticks
    const nodes = searches.reduce((sum, s) => sum + s.nodes, 0)
    const stepped = searches.reduce((sum, s) => sum + s.stepped, 0)
    const seconds = searches.reduce((sum, s) => sum + s.ms, 0) / 1000
    console.info(`solver speed: ${perTick.toFixed(2)} us per tick, ${(nodes / seconds).toFixed(0)} nodes per second, `
      + `${nodes} nodes and ${stepped} ticks (${(stepped * SIM_DT).toFixed(0)} s of play) in ${seconds.toFixed(1)} s`)
    expect(perTick).toBeGreaterThan(0)
    expect(searches.length).toBe(4)
  }, SPEC_TIMEOUT)
})

// ── Tower rooms ────────────────────────────────────────────────────────────

const ADMITTED: TowerAdmitted = { foe: () => null, item: () => null }

function towerRoom(draft: string): TowerRoom {
  const reading = tidyTowerRoom(draft, ADMITTED)
  if (!reading.ok) throw new Error(`the fixture is refused: ${reading.code} at line ${reading.line}`)
  return reading.room
}

const OPEN_ROWS = '#..............#\n'.repeat(9)

const LANDING = towerRoom(`solomon:tower-room 1
id solver-landing
name A landing
world cellar
role landing
candle 6000
look kiln
danger none
glyph 1 exit
glyph 2 plinth
glyph 3 trader
glyph 4 lectern
map
################
${OPEN_ROWS}#P.1.2.2.2.34.D#
################
route
end
`)

const VAULT = towerRoom(`solomon:tower-room 1
id solver-vault
name A vault
world tide
role vault
candle 3000
look tide
danger none
glyph 1 glint
glyph 2 vault-exit
map
################
#D.............#
#.11.$$........#
${'#..............#\n'.repeat(5)}#1.............#
#1.............#
#P1111111111112#
################
route
end
`)

/** A pool room's text: its upper rows and its floor row are given. */
const poolDraft = (id: string, rows: string, floor: string): string => `solomon:tower-room 1
id ${id}
name A pool room
world cellar
role pool
tier a
rank 2
candle 9000
look cellar
danger none
glyph 1 vault-door
glyph 2 keepsake
map
################
${rows}#.....:........#
${floor}
################
finds
${'................\n'.repeat(9)}......2.........
................
................
route
end
`

const POOL = towerRoom(poolDraft('solver-pool', '#..............#\n'.repeat(8), '#P...K.......D.1'))

/** The same room with its vault door in a pocket of stone no one can get into. */
const POOL_SEALED = towerRoom(poolDraft('solver-pool-sealed', `#..............#
##.............#
1.#............#
##.............#
${'#..............#\n'.repeat(4)}`, '#P...K.......D.#'))

/** A boss room's text, its stands where the rows put them. */
const bossDraft = (id: string, rows: string): string => `solomon:tower-room 1
id ${id}
name A boss floor
world cellar
role boss
candle 10000
look cellar
danger roots
boss taproot 8
glyph 0 root-bud
glyph 1 boss
glyph 2 key-spawn
glyph 3 stand
map
################
${rows}#...0..........#
#..............#
#..........R...#
#.......1......#
#P....3...2..D.#
################
route
end
`

const BOSS = towerRoom(bossDraft('solver-boss', '#..............#\n'.repeat(5)))

/** The same floor with a second stand in a pocket of stone. */
const BOSS_SEALED = towerRoom(bossDraft('solver-boss-sealed', `#..............#
##.............#
#3#............#
##.............#
#..............#
`))

const ROOTS = towerRoom(`solomon:tower-room 1
id solver-roots
name A rooted shelf
world cellar
role showcase
candle 9000
look cellar
danger roots
glyph 0 root-bud
map
################
${'#..............#\n'.repeat(5)}#...B0B........#
${'#..............#\n'.repeat(3)}#P...K.......D.#
################
route
end
`)

function towerSolved(room: TowerRoom): Extract<TowerSolution, { ok: true }> {
  const solution = solveTowerRoom(room, { now, timeoutMs: Infinity })
  if (!solution.ok) throw new Error(`${room.id}: unproven (${solution.unproven}) after ${solution.nodes} nodes`)
  return solution
}

describe('the solver on Tower rooms', () => {
  it('comes to rest standing in a cell', () => {
    const cell = { col: 8, row: 3 }
    const solution = solveRoom(FLAT, { goal: { kind: 'stand', cell }, now, timeoutMs: Infinity })
    expect(solution.ok).toBe(true)
    if (!solution.ok) return
    const end = solution.end
    expect(Math.floor((end.player.y + end.player.h) / 32) - 1).toBe(cell.row)
    expect(Math.floor((end.player.x + end.player.w / 2) / 32)).toBe(cell.col)
  }, SPEC_TIMEOUT)

  it('keys a timed room by its danger phase and timers, an untimed one by neither', () => {
    const rooted = proofWorld(ROOTS.level)
    expect(timedWorld(rooted)).toBe(true)
    expect(stateKey(rooted, 0)).not.toBe(stateKey(rooted, PHASE_TICKS))
    expect(stateKey(rooted, 0)).toBe(stateKey(rooted, PHASE_TICKS - 1))
    const flat = proofWorld(FLAT)
    expect(timedWorld(flat)).toBe(false)
    expect(dangerTimers(flat)).toBe(0)
    expect(stateKey(flat, 0)).toBe(stateKey(flat, PHASE_TICKS * 3))
    // The danger's own clock is carried by the phase, not the timers.
    for (let i = 0; i < 5; i++) stepBits(rooted, 0)
    const before = dangerTimers(rooted)
    const danger = rooted.tower!.danger as unknown as { t: number }
    danger.t += 100
    expect(dangerTimers(rooted)).toBe(before)
  }, SPEC_TIMEOUT)

  it('keys a water room by its phase only while its tide moves: pinned, the water never changes', () => {
    const water = towerRoom(`solomon:tower-room 1
id solver-water
name A tide
world tide
role opener
candle 6000
look tide
danger water
water 10 8
map
################
${OPEN_ROWS}#P....K.......D#
################
route
end
`)
    const running = proofWorld(water.level)
    expect(timedWorld(running)).toBe(true)
    expect(stateKey(running, 0)).not.toBe(stateKey(running, PHASE_TICKS))
    const pinned = proofWorld(water.level, { tidePinned: true })
    expect(timedWorld(pinned)).toBe(false)
    expect(stateKey(pinned, 0)).toBe(stateKey(pinned, PHASE_TICKS * 3))
    // The route replay holds the tide too, so a proof is keyed without the phase.
    expect(timedWorld(towerRouteWorld(water))).toBe(false)
  }, SPEC_TIMEOUT)

  it('proves a landing: its way out, then its stair, and the route checks', () => {
    const solution = towerSolved(LANDING)
    expect(checkRoute({ ...LANDING, route: solution.route })).toEqual({ ok: true, ticks: solution.ticks })
  }, SPEC_TIMEOUT)

  it('proves the vault: enough glints, then its exit, and the route checks', () => {
    const solution = towerSolved(VAULT)
    expect(checkRoute({ ...VAULT, route: solution.route })).toEqual({ ok: true, ticks: solution.ticks })
    const replay = replayRoute(towerRouteWorld(VAULT), solution.route, VAULT.level.tower!.marks.glints)
    expect(replay.touched.filter(tick => tick >= 0).length).toBeGreaterThanOrEqual(VAULT_ROUTE_SPOTS)
  }, SPEC_TIMEOUT)

  it('proves a pool room only when its keepsake slot and its vault door can be reached', () => {
    const solution = towerSolved(POOL)
    expect(solution.reaches).toEqual([
      { what: 'keepsake', cell: { col: 6, row: 9 }, ok: true },
      { what: 'vault-door', cell: { col: 15, row: 10 }, ok: true },
    ])
    expect(checkRoute({ ...POOL, route: solution.route })).toEqual({ ok: true, ticks: solution.ticks })
    // The vault door in a pocket of stone: the route to the door still exists, the room is unproven.
    const sealed = solveTowerRoom(POOL_SEALED, { now, timeoutMs: Infinity, nodeBudget: UNREACHED_NODES })
    expect(sealed.ok).toBe(false)
    if (sealed.ok) return
    expect(sealed.unproven).toBe(`the vault-door at 0,3 cannot be reached: node budget (${UNREACHED_NODES}) spent`)
  }, SPEC_TIMEOUT)

  it('proves a boss room only when every stand can be stood in', () => {
    const solution = towerSolved(BOSS)
    expect(solution.reaches).toEqual([{ what: 'stand', cell: { col: 6, row: 10 }, ok: true }])
    expect(checkRoute({ ...BOSS, route: solution.route })).toEqual({ ok: true, ticks: solution.ticks })
    const sealed = solveTowerRoom(BOSS_SEALED, { now, timeoutMs: Infinity, nodeBudget: UNREACHED_NODES })
    expect(sealed.ok).toBe(false)
    if (sealed.ok) return
    expect(sealed.unproven).toBe(`the stand at 1,3 cannot be reached: node budget (${UNREACHED_NODES}) spent`)
  }, SPEC_TIMEOUT)

  it('proves a showcase with a danger on its clock', () => {
    const solution = towerSolved(ROOTS)
    expect(checkRoute({ ...ROOTS, route: solution.route })).toEqual({ ok: true, ticks: solution.ticks })
  }, SPEC_TIMEOUT)
})
