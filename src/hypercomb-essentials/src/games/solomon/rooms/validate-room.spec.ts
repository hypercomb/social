// games/solomon/rooms/validate-room.spec.ts
//
// The structural check: a well-formed room passes clean, each rule catches
// the one fault it names, and the labyrinth rooms are read and reported (the
// legacy rooms are not held to the Tower's rules).

import { describe, expect, it } from 'vitest'
import { BRICK, WALL, cloneLevel, fromAscii, type LevelDef } from './room-format.js'
import { ROOMS } from './labyrinth-rooms.js'
import { TOWER_ROOM_COLS, TOWER_ROOM_ROWS, validateRoom } from './validate-room.js'

/** A 16 × 12 Tower-shaped room: key, door, a walker far off, a rift in the wall, a secret. */
function good(): LevelDef {
  const level = fromAscii('good', [
    '################',
    '#..............#',
    '#..............#',
    '#..............#',
    '#..............#',
    '#..............#',
    '#.........BBB..#',
    '#..............#',
    '#..............#',
    '#..............#',
    '#P....K....g..D#',
    '################',
  ], { hidden: [{ col: 11, row: 6, kind: 'jewel' }] })
  level.items.push({ col: 4, row: 3, kind: 'jewel', hidden: true, secret: true })
  return level
}

const only = (problems: string[], rule: number): boolean =>
  problems.length > 0 && problems.every(p => p.startsWith(`rule ${rule}:`))

describe('validateRoom', () => {
  it('passes a well-formed Tower room', () => {
    const level = good()
    level.mirrors.push({ col: 0, row: 5, kind: 'demonhead' })
    expect(validateRoom(level, { tower: true, needsFind: true })).toEqual([])
  })

  it('rule 1: exactly one key', () => {
    const level = good()
    level.items = level.items.filter(i => i.kind !== 'key')
    expect(only(validateRoom(level), 1)).toBe(true)
    const two = good()
    two.items.push({ col: 3, row: 10, kind: 'key' })
    expect(only(validateRoom(two), 1)).toBe(true)
  })

  it('rule 2: the start and the door are empty and inside the border', () => {
    const level = good()
    level.door = { col: 15, row: 10 }
    expect(validateRoom(level).some(p => p.startsWith('rule 2:'))).toBe(true)
    const walled = good()
    walled.tiles[10 * 16 + 1] = BRICK
    expect(validateRoom(walled).some(p => p.startsWith('rule 2:'))).toBe(true)
  })

  it('rule 3: no walker starts beside the hero', () => {
    const level = good()
    level.enemies = [{ col: 4, row: 10, kind: 'goblin', dir: 1 }]
    expect(only(validateRoom(level), 3)).toBe(true)
    const flier = good()
    flier.enemies = [{ col: 3, row: 9, kind: 'ghost', dir: 1 }]
    expect(validateRoom(flier)).toEqual([])
  })

  it('rules 4 to 6: where items sit', () => {
    const visible = good()
    visible.items.push({ col: 10, row: 6, kind: 'jewel' })
    expect(only(validateRoom(visible), 4)).toBe(true)
    const hidden = good()
    hidden.items.push({ col: 5, row: 5, kind: 'jewel', hidden: true })
    expect(only(validateRoom(hidden), 5)).toBe(true)
    const secret = good()
    secret.items.push({ col: 10, row: 6, kind: 'jewel', hidden: true, secret: true })
    expect(only(validateRoom(secret), 6)).toBe(true)
  })

  it('rule 7: foes start in open cells, walkers on ground', () => {
    const stone = good()
    stone.enemies = [{ col: 10, row: 6, kind: 'ghost', dir: 1 }]
    expect(only(validateRoom(stone), 7)).toBe(true)
    const air = good()
    air.enemies = [{ col: 10, row: 3, kind: 'goblin', dir: 1 }]
    expect(only(validateRoom(air), 7)).toBe(true)
  })

  it('rule 8: rifts sit in permanent stone or on the border', () => {
    const level = good()
    level.mirrors.push({ col: 6, row: 5, kind: 'saramandor' })
    expect(only(validateRoom(level), 8)).toBe(true)
  })

  it('rule 9: unknown words, and a room the strict reader would change', () => {
    const word = good()
    ;(word.enemies[0] as { kind: string }).kind = 'lantern'
    expect(validateRoom(word).some(p => p.startsWith('rule 9: unknown foe word'))).toBe(true)
    const tiles = good()
    tiles.tiles[5 * 16 + 5] = 7
    expect(validateRoom(tiles)).toContain('rule 9: the strict reader changes the room')
  })

  it('rule 10: the start is not sealed away from the key and the door', () => {
    const level = good()
    for (let row = 1; row < 11; row++) level.tiles[row * 16 + 8] = WALL
    const problems = validateRoom(level)
    expect(only(problems, 10)).toBe(true)
    expect(problems).toHaveLength(1)
    // A brick wall can be lifted, so it seals nothing.
    const bricks = good()
    for (let row = 1; row < 11; row++) bricks.tiles[row * 16 + 8] = BRICK
    expect(validateRoom(bricks)).toEqual([])
  })

  it('rule 11: a Tower room is 16 by 12 with a stone border', () => {
    expect([TOWER_ROOM_COLS, TOWER_ROOM_ROWS]).toEqual([16, 12])
    const level = good()
    level.tiles[16 * 5] = 0
    expect(only(validateRoom(level, { tower: true }), 11)).toBe(true)
    expect(validateRoom(level)).toEqual([])
    const small = fromAscii('small', ['######', '#P.KD#', '######'])
    expect(only(validateRoom(small, { tower: true }), 11)).toBe(true)
  })

  it('rule 12: a pool room hides a find', () => {
    const level = good()
    level.items = level.items.filter(i => !i.secret)
    expect(only(validateRoom(level, { needsFind: true }), 12)).toBe(true)
    expect(validateRoom(level)).toEqual([])
  })

  it('is pure: the room it reads is unchanged', () => {
    const level = good()
    const before = JSON.stringify(cloneLevel(level))
    validateRoom(level, { tower: true, needsFind: true })
    expect(JSON.stringify(cloneLevel(level))).toBe(before)
  })

  it('reads every labyrinth room and reports what the legacy rooms break', () => {
    const report: string[] = []
    for (const room of ROOMS) {
      const problems = validateRoom(room.level, { tower: true })
      if (problems.length) report.push(`${room.level.name}: ${problems.join('; ')}`)
    }
    if (report.length) console.info(`labyrinth rooms against the Tower rules (reported, not asserted):\n${report.join('\n')}`)
    expect(ROOMS.length).toBeGreaterThan(0)
  })
})
