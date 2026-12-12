// The engine's golden traces: every scripted run must hash exactly as it did
// when captured. `GOLDEN_WRITE=1` rewrites this spec's own entries (only in a
// commit that says why); every other run compares.

import { describe, expect, it } from 'vitest'
import { Engine } from '../engine/engine.js'
import { FOLDED_ELSEWHERE, GOLDEN_WRITE as WRITE, TRACE_FIELDS, readGolden, runScript, scenarios, splitName, writeGolden } from './golden-trace.test.js'
import { fromAscii } from '../rooms/room-format.js'

const GOLDEN_TIMEOUT = 120_000

describe('golden traces', () => {
  it('reads every traced field through the engine', () => {
    const engine = new Engine(fromAscii('fields', ['#####', '#P.D#', '#####']))
    for (const name of TRACE_FIELDS) expect(name in engine, name).toBe(true)
  })

  it('holds no entry without a scenario', () => {
    if (WRITE) return
    const known = new Set<string>([...scenarios().map(s => s.name), ...FOLDED_ELSEWHERE])
    expect(Object.keys(readGolden()).filter(key => !known.has(key))).toEqual([])
  })

  it('replays every scripted run bit for bit', () => {
    const golden = readGolden()
    const captured: Record<string, string[]> = {}
    const drift: string[] = []
    for (const scenario of scenarios()) {
      const { room, script } = splitName(scenario.name)
      const result = runScript(room, script, scenario.host()).result()
      captured[scenario.name] = result
      const want = golden[scenario.name]
      if (!want) { drift.push(`${scenario.name}: no golden entry`); continue }
      const at = result.findIndex((h, i) => h !== want[i])
      if (at >= 0 || result.length !== want.length) drift.push(`${scenario.name}: first differs at checkpoint ${at}`)
    }
    if (WRITE) { writeGolden(captured); return }
    expect(drift).toEqual([])
  }, GOLDEN_TIMEOUT)
})
