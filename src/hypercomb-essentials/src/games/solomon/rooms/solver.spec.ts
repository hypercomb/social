// games/solomon/rooms/solver.spec.ts
//
// The solver proves itself on four small rooms: a flat walk, a step too high
// to jump (a cast and a climb), a key sealed in brick (lift it, then lay a
// step to the door) and a room that cannot be cleared (the key behind
// permanent stone), which must come back unproven. Every route it finds is
// replayed on a fresh world and must win.
//
// Measured speed, 2026-12-09, with the machine held at 100% CPU by other
// sessions (so read these as upper bounds): one foe-less step of the real
// engine cost 5.4 us under vitest and 2.3 to 26 us under tsx; a search steps
// about 1,550 ticks per node (36 actions, each to the next rest) and ran 12
// nodes per second under vitest (11 to 330 under tsx). The four fixtures
// take 109 nodes (flat 4, step 36, sealed 45, impossible 24) and 9.4 s of
// test time here. A 16 x 12 Tower room of the same shape costs about the
// same per node; size the content waves from nodes, not seconds.

import { describe, expect, it } from 'vitest'
import { SIM_DT } from '../engine/constants.js'
import { fromAscii, type LevelDef } from './room-format.js'
import { BANDS, playTape, proofWorld, solveRoom, stepBits, type Solution } from './solver.test.js'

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
