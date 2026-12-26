// games/solomon/drone-closure.spec.ts
//
// THE DRONE LOADS LIGHT. The drone is loaded with the page, so what it pulls
// in when it loads must stay small: the game's identity, the queen, the
// parts switchboard, and the names of the pools the overworld takes from. Rooms, art, places, pack rows and the built-in parts
// arrive only with the game itself, through the drone's lazy import().
// Type-only imports are erased by the compiler, so they are not followed.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { importsOf } from './import-graph.test.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const DRONE = 'solomon.drone.ts'

/** The game files the drone may load with it. */
const MAY_LOAD = new Set([
  DRONE, 'identity.ts', 'solomon.queen.ts', 'parts/parts-registry.ts', 'parts/parts-switch.ts', 'parts/built-in-supplier.ts',
  // What lit tiles offer the overworld on Publish: the four pool names, and readers that load only when asked.
  'solomon-world.ts', 'parts/content-words.ts',
])
/** What the drone's closure may reach outside the game. */
const MAY_LOAD_OUTSIDE = new Set(['@hypercomb/core', '../game-enablement.ts', '../lazy-overlay.ts', '../../pools/pool-contributions.ts'])
/** What must never load with the drone, whatever MAY_LOAD says. */
const NEVER = [/^rooms\//, /^art\//, /^places\//, /^packs\/[^/]+\/[^/]+\.rows\.ts$/, /^parts\/built-ins\.ts$/]

interface Closure {
  readonly game: string[]
  readonly outside: string[]
}

/** The files that load when `start` loads, by their paths from the game
 *  folder; the walk stops at the game folder's edge. */
function closureOf(start: string, read: (file: string) => string | undefined): Closure {
  const game = new Set<string>()
  const outside = new Set<string>()
  const walk = (file: string): void => {
    if (game.has(file)) return
    game.add(file)
    const text = read(file)
    if (text === undefined) return
    for (const { specifier, kind } of importsOf(file, text)) {
      if (kind !== 'static') continue
      if (!specifier.startsWith('.')) { outside.add(specifier); continue }
      const target = posix.normalize(posix.join(posix.dirname(file), specifier)).replace(/\.js$/, '.ts')
      if (target.startsWith('../')) outside.add(target)
      else walk(target)
    }
  }
  walk(start)
  return { game: [...game].sort(), outside: [...outside].sort() }
}

/** The files in a closure that may not load with the drone. */
function strays(closure: Closure): string[] {
  return [
    ...closure.game.filter(file => !MAY_LOAD.has(file) || NEVER.some(pattern => pattern.test(file))),
    ...closure.outside.filter(file => !MAY_LOAD_OUTSIDE.has(file)),
  ]
}

const fromDisk = (file: string): string | undefined => {
  const full = join(HERE, file)
  return existsSync(full) ? readFileSync(full, 'utf8') : undefined
}

describe('the drone loads light', () => {
  it('loads only the identity, the queen and the parts switchboard with it', () => {
    const closure = closureOf(DRONE, fromDisk)
    expect(closure.game).toContain('solomon.queen.ts')
    expect(closure.game.every(file => fromDisk(file) !== undefined)).toBe(true)
    expect(strays(closure)).toEqual([])
  })

  it('the check follows loading imports, skips type-only and lazy ones, and names a stray', () => {
    const sample = new Map<string, string>([
      [DRONE, [
        "import { Drone } from '@hypercomb/core'",
        "import { Queen } from './solomon.queen.js'",
        "import type { Overlay } from './shell/overlay.js'",
        "const later = () => import('./shell/overlay.js')",
      ].join('\n')],
      ['solomon.queen.ts', "import { SWITCH } from './parts/parts-switch.js'\nimport { type Room } from './rooms/room-format.js'"],
      ['parts/parts-switch.ts', "import { BUILT_INS } from './built-ins.js'"],
      ['parts/built-ins.ts', "import { ROOMS } from '../rooms/classic-rooms.js'\nimport { clamp } from '../../juice.js'"],
      ['rooms/classic-rooms.ts', ''],
    ])
    const closure = closureOf(DRONE, file => sample.get(file))
    expect(closure.game).toEqual(['parts/built-ins.ts', 'parts/parts-switch.ts', 'rooms/classic-rooms.ts', 'solomon.drone.ts', 'solomon.queen.ts'])
    expect(strays(closure)).toEqual(['parts/built-ins.ts', 'rooms/classic-rooms.ts', '../juice.ts'])
  })
})
