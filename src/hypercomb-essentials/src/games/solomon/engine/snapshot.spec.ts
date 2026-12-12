// games/solomon/engine/snapshot.spec.ts
//
// A SAVE THAT HOLDS A NUMBER THAT IS NOT A NUMBER IS REFUSED WHOLE. Every
// number in a real save (the hero, each foe, each find, each rift, each ember
// and shot, the stone changes and the counts) is set in turn to NaN and to a
// number too large to be finite; `restoreState` must refuse each one and
// leave the room exactly as it was.

import { describe, expect, it } from 'vitest'
import { SIM_DT } from './constants.js'
import { Engine } from './engine.js'
import { nonFinite } from './finite.test.js'
import type { EngineSnapshot } from './types.js'
import { fromAscii, type LevelDef } from '../rooms/room-format.js'

/** Too large for a double: it reads as Infinity. */
const TOO_LARGE = Number('1e309')

/** A room with something in every saved list: a foe that spits, a rift, finds, stones to break. */
function busyRoom(): LevelDef {
  return fromAscii('snapshot-busy', [
    '####################',
    '#D.................#',
    '#.....M............#',
    '#..........BBB.....#',
    '#..................#',
    '#....BB........K...#',
    '#..P..........a.BB.#',
    '####################',
  ])
}

/** A save taken mid-play, with an ember in flight, one in hand and a stone made. */
function playedSave(): EngineSnapshot {
  const engine = new Engine(busyRoom())
  engine.input.right = true
  for (let tick = 0; tick < 40; tick++) engine.update(SIM_DT)
  engine.input.right = false
  engine.addAmmo(false)
  engine.addAmmo(true)
  engine.fireball()
  for (let tick = 0; tick < 3; tick++) engine.update(SIM_DT)
  engine.cast()
  return engine.exportState()
}

/** Every path to a number in a save, as a list of keys. */
function numberPaths(value: unknown, path: (string | number)[] = []): (string | number)[][] {
  if (typeof value === 'number') return [path]
  if (Array.isArray(value)) return value.flatMap((item, index) => numberPaths(item, [...path, index]))
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, field]) => numberPaths(field, [...path, key]))
  return []
}

function withNumber(save: EngineSnapshot, path: readonly (string | number)[], value: number): unknown {
  const copy = structuredClone(save) as unknown as Record<string | number, unknown>
  let at = copy
  for (const key of path.slice(0, -1)) at = at[key] as Record<string | number, unknown>
  at[path[path.length - 1]!] = value
  return copy
}

describe('a save is refused whole when a number in it is not finite', () => {
  it('reads the untouched save back', () => {
    const save = playedSave()
    const engine = new Engine(busyRoom())
    expect(engine.restoreState(structuredClone(save))).toBe(true)
    expect(JSON.stringify(engine.exportState())).toBe(JSON.stringify(save))
  })

  it('covers every family of saved numbers', () => {
    const save = playedSave()
    const families = new Set(numberPaths(save).map(path => path.filter(key => typeof key === 'string').join('.')))
    for (const family of [
      'terrain', 'runtime.player.x', 'runtime.player.vy', 'runtime.facing', 'runtime.ammoCap', 'runtime.life', 'runtime.lives',
      'runtime.score', 'runtime.coyote', 'runtime.fairyCount', 'runtime.sealCount', 'runtime.enemies.x', 'runtime.enemies.guard',
      'runtime.fireballs.vx', 'runtime.fireballs.life', 'runtime.items.reveal', 'runtime.mirrors.cd', 'runtime.mirrors.count',
      'runtime.mirrors.telegraph', 'groundRow', 'fireCooldown',
    ]) expect(families, family).toContain(family)
  })

  it('refuses NaN and a too-large number in every place a save holds a number, leaving the room as it was', () => {
    const save = playedSave()
    const paths = numberPaths(save)
    expect(paths.length).toBeGreaterThan(40)
    for (const path of paths) {
      for (const bad of [Number.NaN, TOO_LARGE, -TOO_LARGE]) {
        const engine = new Engine(busyRoom())
        engine.input.right = true
        for (let tick = 0; tick < 10; tick++) engine.update(SIM_DT)
        const before = JSON.stringify(engine.exportState())
        expect(engine.restoreState(withNumber(save, path, bad)), `${path.join('.')} = ${bad}`).toBe(false)
        expect(JSON.stringify(engine.exportState()), `${path.join('.')} = ${bad}`).toBe(before)
        expect(nonFinite(engine.world), `${path.join('.')} = ${bad}`).toBeNull()
      }
    }
  }, 300_000)
})
