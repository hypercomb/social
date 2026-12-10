// games/solomon/rooms/classic-rooms.spec.ts
//
// The built-in campaign rooms: every room passes the sweep rules, the seals
// and deep finds are where the campaign needs them, and every room survives
// the strict reader unchanged.

import { describe, expect, it } from 'vitest'
import { BRICK, EMPTY, sanitizeLevel, type LevelDef } from './room-format.js'
import { BUILTIN_LEVELS, PRINCESS_ROOM, SEAL_TOTAL } from './classic-rooms.js'
import { check } from '../engine/check.test.js'

const WALKER = new Set(['goblin', 'gargoil', 'dragon', 'saramandor'])

/** The nine sweep rules for one room, each a named check, so a failure names the room and the rule. */
function sweepRoom(l: LevelDef): void {
  const at = (c: number, r: number) => l.tiles[r * l.cols + c]
  check(`[${l.name}] has a key`, l.items.some(i => i.kind === 'key'))
  check(`[${l.name}] player and door stand in empty cells`, at(l.player.col, l.player.row) === EMPTY && at(l.door.col, l.door.row) === EMPTY)
  check(`[${l.name}] no walker inside the safe zone`, l.enemies.every(e => !WALKER.has(e.kind ?? 'goblin') || e.col >= 11))
  check(`[${l.name}] no visible item embedded`, l.items.every(i => i.hidden ? true : at(i.col, i.row) === EMPTY))
  check(`[${l.name}] hidden items are sealed in brick`, l.items.filter(i => i.hidden && !i.secret).every(i => at(i.col, i.row) === BRICK))
  check(`[${l.name}] secrets sit in empty cells`, l.items.filter(i => i.secret).every(i => at(i.col, i.row) === EMPTY))
  check(`[${l.name}] has a wand secret`, l.items.some(i => i.secret))
  check(`[${l.name}] has at least 2 buried finds`, l.items.filter(i => i.hidden).length >= 2)
  check(`[${l.name}] no enemy embedded in stone`, l.enemies.every(e => at(e.col, e.row) === EMPTY))
}

function testCampaignShape(): void {
  check('there are 19 built-in rooms', BUILTIN_LEVELS.length === 19, `count=${BUILTIN_LEVELS.length}`)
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
  it.each(BUILTIN_LEVELS.map((level, index) => [index, level.name, level] as const))('sweep %i %s', (_index, _name, level) => sweepRoom(level))
  it('campaign shape', testCampaignShape)
  it('sanitize round trip', testSanitizeRoundTrip)
})
