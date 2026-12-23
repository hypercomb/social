// games/solomon/rooms/validate-room.spec.ts
//
// The structural check: a well-formed room passes clean, each rule catches
// the one fault it names, and the labyrinth rooms are read and reported (the
// legacy rooms are not held to the Tower's rules).

import { describe, expect, it } from 'vitest'
import { BRICK, EMPTY, WALL, cloneLevel, fromAscii, type LevelDef, type TowerMarks } from './room-format.js'
import { ROOMS } from './labyrinth-rooms.js'
import { tidyTowerRoom, type TowerAdmitted, type TowerRoom } from './tower-format.js'
import {
  TOWER_ROOM_COLS, TOWER_ROOM_ROWS, VAULT_GLINT_SPOTS, VAULT_PURSES_MAX, VAULT_PURSES_MIN, VAULT_SPOTS_LIT, validateRoom, validateTowerRoom,
} from './validate-room.js'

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

  it('rule 8 in a Tower room: an echo rift in permanent stone, a hare warren an open hole on stone', () => {
    // An echo rift cracks the wall, the border included; in an open cell it is refused.
    const echo = good()
    echo.tiles[5 * 16 + 6] = WALL
    echo.mirrors.push({ col: 6, row: 5, kind: 'demonhead' }, { col: 0, row: 3, kind: 'demonhead' })
    expect(validateRoom(echo, { tower: true })).toEqual([])
    const echoOpen = good()
    echoOpen.mirrors.push({ col: 6, row: 5, kind: 'demonhead' })
    expect(only(validateRoom(echoOpen, { tower: true }), 8)).toBe(true)
    // A warren is a hole in the floor: open, inside the border, with stone under it.
    const warren = good()
    warren.mirrors.push({ col: 11, row: 5, kind: 'saramandor' })
    expect(validateRoom(warren, { tower: true })).toEqual([])
    const floor = good()
    floor.mirrors.push({ col: 8, row: 10, kind: 'saramandor' })
    expect(validateRoom(floor, { tower: true })).toEqual([])
    for (const [col, row] of [[6, 5], [11, 6], [0, 5]] as const) {
      const wrong = good()
      wrong.mirrors.push({ col, row, kind: 'saramandor' })
      expect(validateRoom(wrong, { tower: true }), `${col},${row}`).toEqual([`rule 8: the saramandor warren at ${col},${row} is not an open cell on stone inside the border`])
    }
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

// ── the Tower's own rules ──────────────────────────────────────────────────

const ADMITTED: TowerAdmitted = { foe: () => null, item: () => null }

function tower(draft: string): TowerRoom {
  const reading = tidyTowerRoom(draft, ADMITTED)
  if (!reading.ok) throw new Error(`the fixture is refused: ${reading.code} at line ${reading.line}`)
  return reading.room
}

const OPEN = '#..............#\n'

const POOL = tower(`solomon:tower-room 1
id rules-pool
name A pool room
world cellar
role pool
tier a
rank 1
candle 9000
look cellar
danger roots
glyph 0 root-bud
glyph 1 vault-door
glyph 2 keepsake
map
################
${OPEN.repeat(5)}#...B0B........#
${OPEN.repeat(2)}#.....:........#
#P...K.......D.1
################
finds
${'................\n'.repeat(9)}......2.........
................
................
route
end
`)

const BOSS = tower(`solomon:tower-room 1
id rules-boss
name A boss room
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
${OPEN.repeat(5)}#...0..........#
#..............#
#..........R...#
#.......1......#
#P....3...2..D.#
################
route
end
`)

const VAULT = tower(`solomon:tower-room 1
id rules-vault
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
${OPEN.repeat(5)}#1.............#
#1.............#
#P1111111111112#
################
route
end
`)

type Marks = TowerMarks
const withMarks = (room: TowerRoom, marks: Partial<Marks>): TowerRoom =>
  ({ ...room, level: { ...room.level, tower: { ...room.level.tower!, marks: { ...room.level.tower!.marks, ...marks } } } })
const withTile = (room: TowerRoom, col: number, row: number, tile: number): TowerRoom =>
  ({ ...room, level: { ...room.level, tiles: room.level.tiles.map((t, index) => (index === row * 16 + col ? tile : t)) } })

describe('validateTowerRoom', () => {
  it('passes a pool room, a boss room and the vault', () => {
    expect(validateTowerRoom(POOL)).toEqual([])
    expect(validateTowerRoom(BOSS)).toEqual([])
    expect(validateTowerRoom(VAULT)).toEqual([])
  })

  it('counts keys as the role holds them, and lets a boss key wait in the open', () => {
    expect(validateRoom(VAULT.level, { tower: true })).toContain('rule 1: the room has 0 keys, not one')
    expect(validateRoom(VAULT.level, { tower: true, keys: 0 })).toEqual([])
    expect(validateRoom(BOSS.level, { tower: true }).some(problem => problem.startsWith('rule 5'))).toBe(true)
    expect(validateRoom(BOSS.level, { tower: true, waitsForBoss: true })).toEqual([])
  })

  it('rule 13: what the role carries, and nothing it does not', () => {
    expect(validateTowerRoom(withMarks(POOL, { keepsake: null }))).toContain('rule 13: a pool room has 1 keepsake marks, not 0')
    expect(validateTowerRoom(withMarks(BOSS, { stands: [] }))).toContain('rule 13: a boss room has at least 1 stand marks, not 0')
    const spots = VAULT.level.tower!.marks.glints
    expect(spots).toHaveLength(VAULT_GLINT_SPOTS)
    expect(validateTowerRoom(withMarks(VAULT, { glints: spots.slice(0, VAULT_SPOTS_LIT) }))).toContain('rule 13: a vault room has 16 glint marks, not 10')
    expect(validateTowerRoom(withMarks(VAULT, { glints: [...spots, { col: 8, row: 5 }] }))).toContain('rule 13: a vault room has 16 glint marks, not 17')
    const purses = (count: number): TowerRoom => {
      const others = VAULT.level.items.filter(item => item.kind !== 'treasure')
      const added = Array.from({ length: count }, (_, index) => ({ col: 4 + index, row: 4, kind: 'treasure' as const, value: 2000 }))
      return { ...VAULT, level: { ...VAULT.level, items: [...others, ...added] } }
    }
    expect(validateTowerRoom(purses(VAULT_PURSES_MAX))).toEqual([])
    expect(validateTowerRoom(purses(VAULT_PURSES_MIN - 1))).toContain('rule 13: a vault room has 2 to 3 purses, not 1')
    expect(validateTowerRoom(purses(VAULT_PURSES_MAX + 1))).toContain('rule 13: a vault room has 2 to 3 purses, not 4')
    expect(validateTowerRoom({ ...POOL, role: 'opener' })).toContain('rule 13: a opener room has 0 vault-door marks, not 1')
    const shown = { ...BOSS, level: { ...BOSS.level, items: BOSS.level.items.map(item => (item.kind === 'key' ? { ...item, hidden: false } : item)) } }
    expect(validateTowerRoom(shown)).toContain('rule 13: a boss room shows no key: it appears at the key-spawn when the boss is down')
    const calm = { ...POOL, role: 'showcase' as const, level: { ...POOL.level, tower: { ...POOL.level.tower!, danger: 'none' as const, marks: { ...POOL.level.tower!.marks, rootBuds: [], keepsake: null, vaultDoor: null } } } }
    expect(validateTowerRoom(calm)).toContain("rule 13: a showcase room shows its world's danger")
  })

  it('rule 14: a danger keeps its own marks, and they are bricks', () => {
    const dark = { ...POOL, level: { ...POOL.level, tower: { ...POOL.level.tower!, danger: 'dark' as const } } }
    expect(validateTowerRoom(dark)).toContain('rule 14: root-bud marks belong to a roots room, not a dark one')
    expect(validateTowerRoom(withMarks(POOL, { rootBuds: [] }))).toContain('rule 14: a roots room needs at least one root-bud mark')
    expect(validateTowerRoom(withTile(POOL, 5, 6, EMPTY))).toContain('rule 14: the root bud at 5,6 is not a brick')
  })

  it('rule 15: the vault door is permanent stone, not a corner, beside a rest', () => {
    expect(validateTowerRoom(withTile(POOL, 15, 10, BRICK))).toContain('rule 15: the vault door at 15,10 is not permanent stone')
    expect(validateTowerRoom(withMarks(POOL, { vaultDoor: { col: 15, row: 11 } }))).toContain('rule 15: the vault door at 15,11 is in a corner')
    expect(validateTowerRoom(withMarks(POOL, { vaultDoor: { col: 15, row: 4 } }))).toContain('rule 15: the vault door at 15,4 has no cell beside it where Wren can stand to cast')
  })

  it('rule 16: stands, plinths and exits are cells Wren can stand in', () => {
    expect(validateTowerRoom(withMarks(BOSS, { stands: [{ col: 6, row: 5 }] }))).toContain('rule 16: the stand at 6,5 is not a cell Wren can stand in')
    expect(validateTowerRoom(withMarks(VAULT, { vaultExit: { col: 13, row: 4 } }))).toContain('rule 16: the vault-exit at 13,4 is not a cell Wren can stand in')
  })

  it('rule 17: other marks are open cells inside the border, the keepsake a deep find', () => {
    expect(validateTowerRoom(withMarks(BOSS, { keySpawn: { col: 0, row: 5 } }))).toContain('rule 17: the key-spawn at 0,5 is not an open cell inside the border')
    const shallow = { ...POOL, level: { ...POOL.level, items: POOL.level.items.map(item => (item.deep ? { ...item, deep: undefined } : item)) } }
    expect(validateTowerRoom(shallow)).toContain('rule 17: the keepsake slot at 6,9 is not a deep find')
  })

  it('rule 18: water rises inside the room', () => {
    const flood = { ...POOL, level: { ...POOL.level, tower: { ...POOL.level.tower!, water: { start: 12, top: 3 } } } }
    expect(validateTowerRoom(flood)).toContain('rule 18: the water runs from row 12 up to row 3, outside the room')
  })
})
