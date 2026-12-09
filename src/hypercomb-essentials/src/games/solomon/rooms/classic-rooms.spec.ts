// games/solomon/rooms/classic-rooms.spec.ts
//
// The built-in campaign rooms: every room passes the sweep rules, the seals
// and deep finds are where the campaign needs them, and every room survives
// the strict reader unchanged.

import { describe, expect, it } from 'vitest'
import { BRICK, EMPTY, sanitizeLevel } from './room-format.js'
import { BUILTIN_LEVELS, PRINCESS_ROOM, SEAL_TOTAL } from './classic-rooms.js'
import { check } from '../engine/check.test.js'

function testLevelSweep(): void {
  const WALKER = new Set(['goblin', 'gargoil', 'dragon', 'saramandor'])
  let sweepFails = 0
  const sweep = (name: string, cond: boolean, what: string): void => {
    if (!cond) sweepFails++
    expect.soft(cond, `[${name}] ${what}`).toBe(true)
  }
  for (const l of BUILTIN_LEVELS) {
    const at = (c: number, r: number) => l.tiles[r * l.cols + c]
    sweep(l.name, l.items.some(i => i.kind === 'key'), 'has no key')
    sweep(l.name, at(l.player.col, l.player.row) === EMPTY && at(l.door.col, l.door.row) === EMPTY, 'player/door embedded')
    sweep(l.name, l.enemies.every(e => !WALKER.has(e.kind ?? 'goblin') || e.col >= 11), 'walker inside the safe zone')
    sweep(l.name, l.items.every(i => i.hidden ? true : at(i.col, i.row) === EMPTY), 'visible item embedded')
    sweep(l.name, l.items.filter(i => i.hidden && !i.secret).every(i => at(i.col, i.row) === BRICK), 'hidden item not sealed in brick')
    sweep(l.name, l.items.filter(i => i.secret).every(i => at(i.col, i.row) === EMPTY), 'secret not in an empty cell')
    sweep(l.name, l.items.some(i => i.secret), 'no wand-secret at all')
    sweep(l.name, l.items.filter(i => i.hidden).length >= 2, 'fewer than 2 buried finds')
    sweep(l.name, l.enemies.every(e => at(e.col, e.row) === EMPTY), 'enemy embedded in stone')
  }
  check('all 19 built-ins pass the sweep', sweepFails === 0, `${sweepFails} problems`)
  check('the curve densifies toward Cancer', BUILTIN_LEVELS[0].enemies.length < BUILTIN_LEVELS[16].enemies.length)
  check('4 seals exist (one wand-only)', SEAL_TOTAL === 4, `total=${SEAL_TOTAL}`)
  const deepRooms = BUILTIN_LEVELS.filter(l => l.items.some(i => i.secret && i.deep)).length
  check('deep finds thread the campaign (but not the tutorial)', deepRooms >= 6
    && !BUILTIN_LEVELS[0].items.some(i => i.deep), `deepRooms=${deepRooms}`)
  check('the wand-only seal hides deep', BUILTIN_LEVELS.some(l =>
    l.items.some(i => i.kind === 'seal' && i.secret && i.deep)))
}

function testSanitizeRoundTrip(): void {
  let bad = 0
  for (const l of [...BUILTIN_LEVELS, PRINCESS_ROOM]) {
    const rt = sanitizeLevel(JSON.parse(JSON.stringify(l)))
    const ok = rt !== null
      && rt.items.length === l.items.length
      && rt.items.every((it, i) => !!it.secret === !!l.items[i].secret && !!it.hidden === !!l.items[i].hidden && !!it.deep === !!l.items[i].deep && it.kind === l.items[i].kind)
    if (!ok) bad++
    expect.soft(ok, `[${l.name}] round-trip mangled`).toBe(true)
  }
  check('sanitize round-trips every level with secrets intact', bad === 0)
}

describe('classic rooms', () => {
  it('level sweep', testLevelSweep)
  it('sanitize round trip', testSanitizeRoundTrip)
})
