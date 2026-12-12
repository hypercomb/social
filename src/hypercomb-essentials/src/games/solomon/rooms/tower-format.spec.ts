// games/solomon/rooms/tower-format.spec.ts
//
// The room text: the canonical text reads and writes back byte for byte;
// a draft is tidied into it; every way a text can be wrong is refused whole
// with one code and a line; and 2,000 mutated texts are each refused or,
// when the mutation happens to spell another room, read as that room's own
// canonical text. Nothing a reader is given makes it throw.

import { describe, expect, it } from 'vitest'
import { Random } from '../engine/random.js'
import type { FoeMember } from '../parts/content-members.js'
import { REFUSALS } from '../parts/content-words.js'
import { BRICK, CRACKED, EMPTY, WALL, fromAscii } from './room-format.js'
import {
  GLYPH_CHARS, KEEPSAKE_PURSE, TOWER_ROOM_HEADER, canonicalRoute, canonicalTowerRoom, candleTicks, explainTowerRoom,
  readTowerRoom, tidyTowerRoom, type TowerAdmitted, type TowerRoom,
} from './tower-format.js'
import { validateTowerRoom } from './validate-room.js'

const IMP: FoeMember = { id: 'bramble-imp', name: 'Bramble imp', note: 'It walks and turns at walls.', behaviour: 'goblin', look: 'bramble-imp', speed: 1.2, wake: 0.5 }
const ADMITTED: TowerAdmitted = { foe: id => (id === IMP.id ? IMP : null), item: () => null }

/** A pool room in its one canonical text. */
const POOL = `solomon:tower-room 1
id cellar-p01
name The Low Shelf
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
glyph 3 foe bramble-imp
map
################
#..............#
#..............#
#..........3...#
#.........BBB..#
#..............#
#...B0B........#
#..............#
#..g...........#
#BBBB.:........#
#P...K.......D.1
################
finds
................
................
................
................
..........j.....
................
................
................
................
......2.........
................
................
route
4 0
300 2
end
`

/** A boss room: no key in its map, the key waits at its spawn. */
const BOSS = `solomon:tower-room 1
id cellar-boss
name The Taproot's Floor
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
#..............#
#..............#
#..............#
#..............#
#..............#
#...0..........#
#..............#
#..........R...#
#.......1......#
#P....3...2..D.#
################
route
4 0
400 2
end
`

const lines = (text: string): string[] => text.split('\n')
const swapLine = (text: string, index: number, line: string): string => {
  const all = lines(text)
  all[index] = line
  return all.join('\n')
}
const indexOf = (text: string, start: string): number => lines(text).findIndex(line => line.startsWith(start))
const refusal = (text: string): { code: string; line: number } => {
  const reading = readTowerRoom(text, ADMITTED)
  if (reading.ok) throw new Error('the text was read')
  return { code: reading.code, line: reading.line }
}
const read = (text: string): TowerRoom => {
  const reading = readTowerRoom(text, ADMITTED)
  if (!reading.ok) throw new Error(`refused: ${reading.code} at line ${reading.line}: ${explainTowerRoom(text, ADMITTED).join('; ')}`)
  return reading.room
}

describe('the Tower room text', () => {
  it('reads the canonical text and writes it back byte for byte', () => {
    const room = read(POOL)
    expect(canonicalTowerRoom(room)).toBe(POOL)
    expect(room).toMatchObject({ id: 'cellar-p01', name: 'The Low Shelf', world: 'cellar', role: 'pool', tier: 'a', rank: 1, candle: 9000 })
    expect(room.route).toEqual([[4, 0], [300, 2]])
    const level = room.level
    expect([level.cols, level.rows, level.lifeStart, level.name]).toEqual([16, 12, 9000, 'The Low Shelf'])
    expect(level.player).toEqual({ col: 1, row: 10 })
    expect(level.door).toEqual({ col: 13, row: 10 })
    // Glyph cells: a root bud is a brick, the vault door permanent stone.
    expect(level.tiles[6 * 16 + 5]).toBe(BRICK)
    expect(level.tiles[10 * 16 + 15]).toBe(WALL)
    expect(level.tiles[9 * 16 + 6]).toBe(EMPTY)
    expect(level.tower).toMatchObject({ look: 'cellar', danger: 'roots' })
    expect(level.tower!.marks).toMatchObject({ rootBuds: [{ col: 5, row: 6 }], vaultDoor: { col: 15, row: 10 }, keepsake: { col: 6, row: 9 } })
  })

  it('reads an echo rift as a crack in permanent stone and a hare warren as an open hole, and writes both back', () => {
    const map = indexOf(POOL, 'map') + 1
    let text = swapLine(POOL, map + 3, '#.........m3...#')
    text = swapLine(text, map + 5, 'M.......M......#')
    const room = read(text)
    expect(canonicalTowerRoom(room)).toBe(text)
    const level = room.level
    expect(level.mirrors).toEqual([
      { col: 10, row: 3, kind: 'saramandor' },
      { col: 0, row: 5, kind: 'demonhead' },
      { col: 8, row: 5, kind: 'demonhead' },
    ])
    expect([level.tiles[5 * 16], level.tiles[5 * 16 + 8], level.tiles[3 * 16 + 10]]).toEqual([WALL, WALL, EMPTY])
    expect(validateTowerRoom(room).filter(problem => problem.startsWith('rule 8:') || problem.startsWith('rule 11:'))).toEqual([])
    // Every other room keeps the old legend: there an `M` leaves its cell open.
    expect(fromAscii('old', ['M']).tiles[0]).toBe(EMPTY)
  })

  it('reads foes of both legends in the order they stand, and keeps the glyph foe tuning', () => {
    const room = read(POOL)
    expect(room.level.enemies).toEqual([
      { col: 11, row: 3, kind: 'goblin', dir: -1 },
      { col: 3, row: 8, kind: 'goblin', dir: 1 },
    ])
    expect(room.level.tower!.foes).toEqual([{ index: 0, look: 'bramble-imp', speed: 1.2, wake: 0.5 }])
    expect(room.foeIds).toEqual(['bramble-imp', null])
  })

  it('reads the finds: buried under a brick, the keepsake deep, holding a purse', () => {
    const room = read(POOL)
    expect(room.level.items).toContainEqual(expect.objectContaining({ col: 10, row: 4, kind: 'jewel', value: 500, hidden: true }))
    expect(room.level.items.find(item => item.col === 10 && item.row === 4)!.secret).toBeUndefined()
    expect(room.level.items).toContainEqual({ col: 6, row: 9, kind: 'treasure', value: KEEPSAKE_PURSE, hidden: true, secret: true, deep: true })
    expect(room.level.items.filter(item => item.kind === 'key')).toEqual([expect.objectContaining({ col: 5, row: 10 })])
  })

  it('hides a boss room key at its spawn and its Keeper until the boss is down', () => {
    const room = read(BOSS)
    expect(canonicalTowerRoom(room)).toBe(BOSS)
    expect(room.level.tower!.boss).toEqual({ word: 'taproot', hp: 8 })
    expect(room.level.tower!.marks).toMatchObject({ boss: { col: 8, row: 9 }, keySpawn: { col: 10, row: 10 }, stands: [{ col: 6, row: 10 }] })
    expect(room.level.items).toContainEqual({ col: 10, row: 10, kind: 'key', hidden: true })
    expect(room.level.items).toContainEqual(expect.objectContaining({ col: 11, row: 8, kind: 'princess', hidden: true }))
    expect(room.level.items.find(item => item.kind === 'princess')!.secret).toBeUndefined()
  })

  it('tidies a draft: any free chars, any glyph order, loose line ends, unmerged steps', () => {
    const draft = POOL
      .replace('glyph 0 root-bud\nglyph 1 vault-door\nglyph 2 keepsake\nglyph 3 foe bramble-imp\n', 'glyph z foe bramble-imp\nglyph ; keepsake\nglyph X root-bud\nglyph c vault-door\n')
      .replace('#..........3...#', '#..........z...#')
      .replace('#...B0B........#', '#...BXB........#')
      .replace('#P...K.......D.1', '#P...K.......D.c')
      .replace('......2.........', '......;.........')
      .replace('300 2', '100 2\n200 2')
      .replace(/\n/g, '  \r\n')
    expect(readTowerRoom(draft, ADMITTED).ok).toBe(false)
    const tidy = tidyTowerRoom(draft, ADMITTED)
    expect(tidy.ok).toBe(true)
    if (tidy.ok) expect(canonicalTowerRoom(tidy.room)).toBe(POOL)
  })

  it('merges a route into its one form, a cast always on its own', () => {
    expect(canonicalRoute([[2, 0], [3, 0], [1, 16], [1, 16], [4, 2], [0, 2], [5, 2]])).toEqual([[5, 0], [1, 16], [1, 16], [9, 2]])
    expect(candleTicks(9000)).toBe(5400)
  })

  it('learns the old legend from the old reader: glyph chars are the ones it leaves free', () => {
    for (const char of GLYPH_CHARS) {
      const level = fromAscii('free', [char])
      expect([level.tiles[0], level.items.length, level.enemies.length, level.mirrors.length], `"${char}" is free`).toEqual([EMPTY, 0, 0, 0])
    }
    expect(new Set(GLYPH_CHARS).size).toBe(GLYPH_CHARS.length)
  })

  it('refuses each fault whole, with its code and line', () => {
    const cases: [string, string, number][] = [
      ['too-large', POOL.replace('route\n', `route\n${'1 0\n1 16\n'.repeat(2000)}`), 1],
      ['wrong-key', POOL.replace(TOWER_ROOM_HEADER, 'solomon:tower-room 2'), 1],
      ['wrong-key', POOL.replace(TOWER_ROOM_HEADER, 'solomon:tower-world 1'), 1],
      ['unknown-field', swapLine(POOL, indexOf(POOL, 'look'), 'theme cellar'), 9],
      ['bad-text', POOL.replace(/\n/g, '\r\n'), 1],
      ['bad-text', POOL.replace('name The Low Shelf', 'name The\tLow Shelf'), 3],
      ['bad-text', POOL.replace('candle 9000', 'candle 9000 '), 8],
      ['bad-text', POOL.slice(0, -1), 44],
      ['bad-text', `${POOL}\n`, 45],
      ['bad-text', POOL.replace('tier a\nrank 1\n', 'rank 1\ntier a\n'), 7],
      ['bad-text', POOL.replace('world cellar\n', 'world cellar\nworld kiln\n'), 5],
      ['bad-text', POOL.replace('glyph 0 root-bud\nglyph 1 vault-door\n', 'glyph 1 vault-door\nglyph 0 root-bud\n'), 11],
      ['bad-text', POOL.replace('glyph 3 foe bramble-imp\n', 'glyph 3 foe bramble-imp\nglyph 4 glint\n'), 15],
      ['bad-text', POOL.replace('tier a\n', ''), 14],
      ['bad-text', POOL.replace('role pool\ntier a\nrank 1\n', 'role opener\ntier a\nrank 1\n'), 6],
      ['bad-text', POOL.replace('route\n4 0\n300 2\n', 'route\n4 0\n100 2\n200 2\n'), 43],
      ['bad-text', POOL.replace('#..............#\n#..............#\n#..........3', '#..............#\n#.............#\n#..........3'), 18],
      ['bad-text', POOL.replace('#P...K.......D.1', '#P...K.......P.1'), 15],
      ['bad-text', POOL.replace('#BBBB.:........#', '#BBBB.:...:....#'), 25],
      ['bad-text', POOL.replace('end\n', 'end\nend\n'), 45],
      ['bad-text', POOL.replace('danger roots', 'danger water'), 15],
      ['bad-id', POOL.replace('id cellar-p01', 'id Cellar-P01'), 2],
      ['bad-id', POOL.replace('world cellar', 'world 9cellar'), 4],
      ['bad-number', POOL.replace('candle 9000', 'candle 12000'), 8],
      ['bad-number', POOL.replace('rank 1', 'rank 01'), 7],
      ['bad-number', POOL.replace('300 2', '300 32'), 43],
      ['bad-number', POOL.replace('300 2', '6000 2'), 43],
      ['bad-word', POOL.replace('role pool', 'role cellar'), 5],
      ['bad-word', POOL.replace('look cellar', 'look sandstone'), 9],
      ['bad-word', POOL.replace('danger roots', 'danger lava'), 10],
      ['bad-word', POOL.replace('glyph 0 root-bud', 'glyph 0 root'), 11],
      ['bad-word', POOL.replace('glyph 0 root-bud', 'glyph K root-bud'), 11],
      ['bad-word', POOL.replace('#..............#\n#..........3', '#.........?....#\n#..........3'), 18],
      ['bad-word', POOL.replace('..........j.....', '..........g.....'), 33],
      ['unknown-foe', POOL.replace('foe bramble-imp', 'foe kiln-face'), 14],
    ]
    for (const [code, text, line] of cases) {
      expect(readTowerRoom(text, ADMITTED), `${code} at ${line}`).toEqual({ ok: false, code, line })
    }
    for (const [code] of cases) expect(REFUSALS as readonly string[]).toContain(code)
  })

  it('refuses a keepsake in the map, a find under stone, and a ":" with nothing under it', () => {
    expect(refusal(POOL.replace('#BBBB.:........#', '#BBBB.2........#')).code).toBe('bad-text')
    expect(refusal(POOL.replace('................\n................\nroute', 'j...............\n................\nroute')).code).toBe('bad-text')
    expect(refusal(POOL.replace('......2.........', '................')).code).toBe('bad-text')
  })

  it('explains a refusal in words for its author', () => {
    const [why] = explainTowerRoom(POOL.replace('candle 9000', 'candle 12000'), ADMITTED)
    expect(why).toBe('line 8 (bad-number): the candle 12000 is outside 2000 to 10000')
    const [canonical] = explainTowerRoom(POOL.replace('glyph 3 foe', 'glyph 4 foe').replace('#..........3...#', '#..........4...#'), ADMITTED)
    expect(canonical).toBe('line 14 (bad-text): this is not the canonical text; the writer says "glyph 3 foe bramble-imp"')
  })

  it('will not write a room no text can say', () => {
    const room = read(POOL)
    const tiles = room.level.tiles.slice()
    tiles[2 * 16 + 2] = CRACKED
    expect(() => canonicalTowerRoom({ ...room, level: { ...room.level, tiles } })).toThrow('a tile 3 has no char')
    const items = [...room.level.items, { col: 2, row: 2, kind: 'jewel' as const, value: 7 }]
    expect(() => canonicalTowerRoom({ ...room, level: { ...room.level, items } })).toThrow('worth 7')
    const enemies = [...room.level.enemies, { col: 1, row: 10, kind: 'ghost' as const, dir: 1 as const }]
    expect(() => canonicalTowerRoom({ ...room, level: { ...room.level, enemies } })).toThrow('two things stand at 1,10')
  })

  it('refuses 2,000 mutated texts, and reads any other as its own canonical text', () => {
    const random = new Random(20261209)
    const alphabet = `${GLYPH_CHARS}#B.:PDKgjM$R \t\r\n0123456789abcdefghijklmnopqrstuvwxyz-`
    const sources = [POOL, BOSS]
    const wrong: string[] = []
    let refused = 0
    let readAsOther = 0
    for (let attempt = 0; attempt < 6000 && refused < 2000; attempt++) {
      const source = sources[attempt % sources.length]!
      let text = source
      const edits = 1 + random.integer(0, 2)
      for (let e = 0; e < edits; e++) {
        const at = random.integer(0, text.length - 1)
        const char = alphabet[random.integer(0, alphabet.length - 1)]!
        const all = text.split('\n')
        const line = random.integer(0, all.length - 1)
        switch (random.integer(0, 5)) {
          case 0: text = text.slice(0, at) + char + text.slice(at + 1); break
          case 1: text = text.slice(0, at) + text.slice(at + 1); break
          case 2: text = text.slice(0, at) + char + text.slice(at); break
          case 3: all.splice(line, 0, all[line]!); text = all.join('\n'); break
          case 4: all.splice(line, 1); text = all.join('\n'); break
          default: if (line + 1 < all.length) [all[line], all[line + 1]] = [all[line + 1]!, all[line]!]; text = all.join('\n')
        }
      }
      if (text === source) continue
      let reading: ReturnType<typeof readTowerRoom>
      try {
        reading = readTowerRoom(text, ADMITTED)
      } catch (error) {
        wrong.push(`threw ${(error as Error).message} on ${JSON.stringify(text)}`)
        continue
      }
      if (!reading.ok) {
        refused++
        if (!(REFUSALS as readonly string[]).includes(reading.code)) wrong.push(`unknown code ${reading.code}`)
        if (reading.line < 1 || reading.line > text.split('\n').length + 1) wrong.push(`line ${reading.line} outside the text`)
      } else {
        readAsOther++
        if (canonicalTowerRoom(reading.room) !== text) wrong.push(`read a text that is not canonical: ${JSON.stringify(text)}`)
      }
    }
    expect(wrong.slice(0, 5)).toEqual([])
    expect(refused).toBe(2000)
    expect(readAsOther).toBeGreaterThan(0)
  })
})
