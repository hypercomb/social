// games/solomon/engine/finite.test.ts
//
// Every number in a room's world is a finite number. `nonFinite` walks every
// number reachable from the world (its rules and its generator aside, which
// are not state the step writes) and names the first that is NaN or infinite,
// as a path: `enemies[2].vy = NaN`. `assertFinite` fails a spec with it.

import { expect } from 'vitest'
import type { RoomWorld } from './types.js'

/** The world fields the walk leaves out: fixed for the room, or the generator's own. */
const SKIPPED = new Set(['rules', 'random'])

/** The path and value of the first number that is not finite, or null when all are. */
export function nonFinite(world: RoomWorld): string | null {
  const seen = new Set<object>()
  const walk = (value: unknown, path: string): string | null => {
    if (typeof value === 'number') return Number.isFinite(value) ? null : `${path} = ${value}`
    if (value === null || typeof value !== 'object' || seen.has(value)) return null
    seen.add(value)
    if (ArrayBuffer.isView(value)) return null
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        const found = walk(value[i], `${path}[${i}]`)
        if (found) return found
      }
      return null
    }
    if (value instanceof Set) {
      let i = 0
      for (const member of value) {
        const found = walk(member, `${path}{${i++}}`)
        if (found) return found
      }
      return null
    }
    for (const [key, field] of Object.entries(value)) {
      if (!path && SKIPPED.has(key)) continue
      const found = walk(field, path ? `${path}.${key}` : key)
      if (found) return found
    }
    return null
  }
  return walk(world, '')
}

/** Fails the running spec at the first number in the world that is not finite. */
export function assertFinite(world: RoomWorld, where = ''): void {
  expect(nonFinite(world), where).toBeNull()
}
