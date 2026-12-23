import { describe, expect, it } from 'vitest'
import { isReservedPoolWord, isValidCell, normalizeCell } from '@hypercomb/core'
import { CAMPAIGN } from '../rounds/campaign.js'
import { MAX_ROUND_ROWS, ROUND_ROWS, validateRound, type RoundDefinition } from '../rounds/round-format.js'
import { ROUND_BRANCH, decodeRoundText, encodeRoundText, roundTileName } from './round-tiles.js'

const COLUMNS = 32
const ROWS = 26

/** A map that plays: walls, a floor, four ledges to climb and the yellow bee; `paint` adds the rest. */
function mapOf(paint: (cells: string[][]) => void): string[] {
  const cells: string[][] = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLUMNS }, (_, col) => (col === 0 || col === COLUMNS - 1 || row === ROWS - 1 ? '#' : '.')))
  for (const row of [21, 17, 13, 9]) for (let col = 4; col <= 27; col++) cells[row][col] = '='
  cells[24][2] = '1'
  paint(cells)
  return cells.map(row => row.join(''))
}

const STEPS: RoundDefinition = {
  id: 'test-meadow-1',
  name: 'Clover Steps',
  world: 'meadow',
  kind: 'normal',
  map: mapOf(cells => { cells[24][15] = 'a' }),
  gather: { col: 15, row: 5 },
  streams: [
    { col: 3, row: 10, width: 4, height: 6, direction: 'up' },
    { col: 20, row: 2, width: 8, height: 3, direction: 'left' },
  ],
  special: 'pollen',
  hurry: 40,
}
const PLAIN: RoundDefinition = {
  id: 'test-orchard-2',
  name: 'Plain Round',
  world: 'orchard',
  kind: 'normal',
  map: mapOf(cells => { cells[24][15] = 'A'; cells[20][10] = 'w' }),
  gather: { col: 15, row: 5 },
}
const STORE_ROOM: RoundDefinition = {
  id: 'test-bonus',
  name: 'Honey Store',
  world: 'pond',
  kind: 'bonus',
  map: mapOf(cells => { for (let col = 6; col < 14; col++) cells[23][col] = '*' }),
  gather: { col: 15, row: 5 },
  hurry: 12.5,
}
const FINAL: RoundDefinition = {
  id: 'test-final',
  name: 'The Last Chamber',
  world: 'royal-chamber',
  kind: 'boss',
  map: mapOf(cells => { cells[4][15] = '@' }),
  gather: { col: 8, row: 5 },
  special: 'honey',
}
/** A tall map: walls, a floor, a staircase of ledges four rows apart up to the top, the yellow bee and an ant on the floor. */
function tallMapOf(rows: number): string[] {
  const cells: string[][] = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: COLUMNS }, (_, col) => (col === 0 || col === COLUMNS - 1 || row === rows - 1 ? '#' : '.')))
  for (let row = rows - 5, step = 0; row >= 5; row -= 4, step++) {
    for (let col = step % 2 ? 14 : 4; col <= (step % 2 ? 25 : 15); col++) cells[row][col] = '='
  }
  cells[rows - 2][3] = '1'
  cells[rows - 2][18] = 'a'
  return cells.map(row => row.join(''))
}
const CLIMB: RoundDefinition = {
  id: 'test-climb',
  name: 'Up the Stalk',
  world: 'orchard',
  kind: 'normal',
  map: tallMapOf(ROUND_ROWS * 3),
  gather: { col: 16, row: 4 },
  gathers: [{ col: 16, row: 4 }, { col: 16, row: 31 }, { col: 16, row: 57 }],
  hurry: 90,
  weather: 'storm',
}
const GEM_ROOM: RoundDefinition = {
  id: 'test-gem',
  name: 'Dew Cellar',
  world: 'meadow',
  kind: 'gem',
  map: mapOf(cells => { for (let col = 6; col < 14; col++) cells[23][col] = '*' }),
  gather: { col: 15, row: 5 },
  weather: 'gusts',
}
const HAND_MADE = [STEPS, PLAIN, STORE_ROOM, FINAL, CLIMB, GEM_ROOM]

/** An empty stream list is written as no stream lines, so it reads back as no list. */
const asRead = (round: RoundDefinition): RoundDefinition => {
  if (round.streams?.length) return round
  const { streams: _streams, ...rest } = round
  return rest
}

describe('a round as the text its tile carries', () => {
  it('starts from rounds that play', () => {
    for (const round of HAND_MADE) expect(validateRound(round), round.id).toEqual([])
  })

  it('reads every hand-made round back unchanged', () => {
    for (const round of HAND_MADE) {
      expect(decodeRoundText(encodeRoundText(round)), round.id).toEqual({ definition: round, problems: [] })
    }
  })

  it.skipIf(CAMPAIGN.length === 0)('reads every campaign round back unchanged', () => {
    for (const round of CAMPAIGN) {
      const { definition, problems } = decodeRoundText(encodeRoundText(round))
      if (validateRound(round).length === 0) {
        expect(problems, round.id).toEqual([])
        expect(definition, round.id).toEqual(asRead(round))
      } else {
        // A round still being designed comes back as what is wrong with it, never as a round.
        expect(definition, round.id).toBeNull()
        expect(problems.length, round.id).toBeGreaterThan(0)
      }
    }
  })

  it('writes the settings one to a line, then map: and the 26 rows', () => {
    const lines = encodeRoundText(STEPS).split('\n')
    expect(lines.slice(0, 10)).toEqual([
      'id: test-meadow-1',
      'name: Clover Steps',
      'world: meadow',
      'kind: normal',
      'gather: 15 5',
      'special: pollen',
      'hurry: 40',
      'stream: 3 10 4 6 up',
      'stream: 20 2 8 3 left',
      'map:',
    ])
    expect(lines.slice(10)).toEqual(STEPS.map)
  })

  it('leaves out the settings a round does not have', () => {
    const text = encodeRoundText({ ...PLAIN, streams: [] })
    expect(text).not.toMatch(/^(special|hurry|hold|goal|stream):/m)
    expect(text.split('\n')).toHaveLength(6 + ROWS)
    expect(decodeRoundText(text)).toEqual({ definition: PLAIN, problems: [] })
  })

  it('reads settings in any order and case, past blank lines, indents and CRLF, and after the map', () => {
    const text = [
      '',
      '  HURRY: 40',
      'Kind:normal',
      'gather: 15, 5',
      'stream: 3 10 4 6 UP',
      'Name:   Clover Steps  ',
      'map:',
      ...STEPS.map.map(row => `  ${row}`),
      '',
      'stream: 20 2 8 3 left',
      'id: test-meadow-1',
      'world: Meadow',
      'special: pollen',
      '',
    ].join('\r\n')
    expect(decodeRoundText(text)).toEqual({ definition: STEPS, problems: [] })
  })

  it('takes special: none as no special', () => {
    const text = encodeRoundText(PLAIN).replace('map:', 'special: none\nmap:')
    expect(decodeRoundText(text)).toEqual({ definition: PLAIN, problems: [] })
  })

  it('reads an older tile\'s special: spark as the stinger bubble, and writes stinger', () => {
    const text = encodeRoundText(PLAIN).replace('map:', 'special: spark\nmap:')
    expect(decodeRoundText(text)).toEqual({ definition: { ...PLAIN, special: 'stinger' }, problems: [] })
    expect(encodeRoundText({ ...PLAIN, special: 'stinger' })).toMatch(/^special: stinger$/m)
  })

  it('writes a tall round with its gathering point for each screen, its weather and all its rows', () => {
    const lines = encodeRoundText(CLIMB).split('\n')
    expect(lines.slice(0, 9)).toEqual([
      'id: test-climb',
      'name: Up the Stalk',
      'world: orchard',
      'kind: normal',
      'gather: 16 4',
      'gathers: 16 4, 16 31, 16 57',
      'hurry: 90',
      'weather: storm',
      'map:',
    ])
    expect(lines.slice(9)).toEqual(CLIMB.map)
    expect(lines.slice(9)).toHaveLength(ROUND_ROWS * 3)
  })

  it('reads gathers in any spacing, and weather: none as still air', () => {
    const text = encodeRoundText(CLIMB)
      .replace('gathers: 16 4, 16 31, 16 57', 'Gathers:16  4 ,16 31,  16 57')
      .replace('weather: storm', 'weather: STORM')
    expect(decodeRoundText(text)).toEqual({ definition: CLIMB, problems: [] })
    const { weather: _weather, ...still } = GEM_ROOM
    expect(decodeRoundText(encodeRoundText(GEM_ROOM).replace('weather: gusts', 'weather: none'))).toEqual({ definition: still, problems: [] })
  })
})

describe('a round\'s hold and goal as text', () => {
  it('writes hold after hurry and goal after hold, and reads them back', () => {
    const held: RoundDefinition = { ...CLIMB, hold: 2.5, goal: 'keys' }
    const lines = encodeRoundText(held).split('\n')
    expect(lines.slice(lines.indexOf('hurry: 90'), lines.indexOf('hurry: 90') + 3)).toEqual(['hurry: 90', 'hold: 2.5', 'goal: keys'])
    // A climb with no door is the round's own to refuse: the text read whole.
    expect(decodeRoundText(encodeRoundText(held)).problems).toEqual(validateRound(held))
    expect(validateRound(held)).toContain('test-climb: a goal climb needs one hive door (D), in its top screen')
    expect(decodeRoundText(encodeRoundText({ ...PLAIN, hold: 3 })).definition).toEqual({ ...PLAIN, hold: 3 })
    const tide = encodeRoundText(held).replace('goal: keys', 'goal: TIDE')
    expect(decodeRoundText(tide).problems).toEqual(validateRound({ ...held, goal: 'tide' }))
  })

  it('says a hold that is not a number and a goal it does not know', () => {
    const text = encodeRoundText({ ...CLIMB, hold: 2, goal: 'keys' })
    const holdLine = text.split('\n').indexOf('hold: 2') + 1
    expect(decodeRoundText(text.replace('hold: 2', 'hold: long'))).toEqual({
      definition: null, problems: [`test-climb: line ${holdLine}: hold needs a number, like hold: 2`],
    })
    expect(decodeRoundText(text.replace('goal: keys', 'goal: race'))).toEqual({
      definition: null, problems: [`test-climb: line ${holdLine + 1}: goal needs keys, levers, tide or carry, like goal: keys`],
    })
  })
})

describe('what is wrong with a round text, in words', () => {
  it('says every problem at once, each after the round id', () => {
    const text = [
      'id: broken-1',
      'name: Broken',
      'world: meadow',
      'kind: normal',
      'colour: blue',
      'gather: 15 high',
      'hurry: soon',
      'stream: 3 10 up',
      'name: Again',
      'map: ####',
      ...PLAIN.map.slice(0, 24),
      PLAIN.map[24].slice(1),
    ].join('\n')
    expect(decodeRoundText(text)).toEqual({
      definition: null,
      problems: [
        'broken-1: line 5: there is no setting called "colour"; the settings are id, name, world, kind, gather, gathers, special, hurry, hold, goal, weather, stream and map',
        'broken-1: line 9: name is given twice',
        'broken-1: line 10: the map\'s rows go on the lines after map:, not on the same line',
        'broken-1: line 6: gather needs two whole numbers, the column and then the row, like gather: 15 3',
        'broken-1: line 8: a stream needs four whole numbers and a direction (column, row, width, height, then up, down, left or right), like stream: 3 10 4 6 up',
        'broken-1: line 7: hurry needs a number of seconds, like hurry: 40',
        'broken-1: the map has 25 rows; it needs 26',
        'broken-1: line 35: map row 24 has 31 characters; it needs 32',
      ],
    })
  })

  it('names the settings that are missing or empty', () => {
    const text = ['id:', 'name: Nothing Yet', 'kind: normal', 'map:', ...PLAIN.map].join('\n')
    expect(decodeRoundText(text)).toEqual({
      definition: null,
      problems: [
        'round: line 1: id has no value',
        'round: there is no world: line',
        'round: there is no gather: line',
      ],
    })
  })

  it('wants 26 rows, up to 104 in a tall round, and says gathers that are not points', () => {
    const lines = encodeRoundText(CLIMB).split('\n')
    const mapRows = lines.length - 9
    const tooTall = [...lines.slice(0, 9), ...Array.from({ length: MAX_ROUND_ROWS + 1 - mapRows }, () => lines[9]), ...lines.slice(9)]
    expect(tooTall.length - 9).toBe(MAX_ROUND_ROWS + 1)
    expect(decodeRoundText(tooTall.join('\n'))).toEqual({
      definition: null,
      problems: ['test-climb: the map has 105 rows; a tall round has at most 104'],
    })
    const loose = encodeRoundText(CLIMB).replace('gathers: 16 4, 16 31, 16 57', 'gathers: 16 4, high, 16 57')
    const looseWords = 'test-climb: line 6: gathers needs a column and a row for each screen, top first, apart by commas, like gathers: 15 3, 16 31, 15 57'
    expect(decodeRoundText(loose)).toEqual({ definition: null, problems: [looseWords] })
    expect(decodeRoundText(encodeRoundText(CLIMB).replace('gathers: 16 4, 16 31, 16 57', 'gathers:'))).toEqual({ definition: null, problems: [looseWords] })
  })

  it('reads a tall map of another kind, and passes on that only a normal round climbs', () => {
    const tallRoom = { ...GEM_ROOM, map: [GEM_ROOM.map[0], ...GEM_ROOM.map] }
    expect(tallRoom.map).toHaveLength(ROUND_ROWS + 1)
    const { definition, problems } = decodeRoundText(encodeRoundText(tallRoom))
    expect(definition).toBeNull()
    expect(problems).toContain('test-gem: only a normal round may be taller than 26 rows')
  })

  it('says a text with nothing in it is empty', () => {
    expect(decodeRoundText('  \n \n')).toEqual({
      definition: null,
      problems: ['round: the text is empty; a round is its settings and then map: with 26 rows'],
    })
  })

  it('names a few lines that are not settings and counts the rest', () => {
    // A map pasted without its map: line: every row is a line that is not a setting.
    const lines = encodeRoundText(PLAIN).split('\n').filter(line => line !== 'map:')
    const stray = (line: number, row: string): string =>
      `test-orchard-2: line ${line}: "${row.slice(0, 24)}…" is not a setting; write a setting as name: value, and the map's rows after a line that says map:`
    expect(decodeRoundText(lines.join('\n'))).toEqual({
      definition: null,
      problems: [
        stray(6, PLAIN.map[0]),
        stray(7, PLAIN.map[1]),
        stray(8, PLAIN.map[2]),
        'test-orchard-2: and 23 more lines like them',
        'test-orchard-2: there is no map: line',
      ],
    })
  })

  it('holds a whole text to the same rules as a shipped round', () => {
    const text = encodeRoundText(PLAIN).replace('world: orchard', 'world: forest\ncolour: red')
    expect(decodeRoundText(text)).toEqual({
      definition: null,
      problems: [
        'test-orchard-2: line 4: there is no setting called "colour"; the settings are id, name, world, kind, gather, gathers, special, hurry, hold, goal, weather, stream and map',
        'test-orchard-2: unknown world forest',
      ],
    })
  })

  it('passes on what validateRound finds when the text itself is sound', () => {
    const noBee = { ...PLAIN, map: PLAIN.map.map(row => row.replace('1', '.')) }
    const { definition, problems } = decodeRoundText(encodeRoundText(noBee))
    expect(definition).toBeNull()
    expect(problems).toEqual(validateRound(noBee))
    expect(problems).toContain('test-orchard-2: the map needs exactly one 1 (the yellow bee)')
  })
})

describe('the tile a round is kept in', () => {
  const names = Array.from({ length: 120 }, (_, position) => roundTileName(position, { ...STEPS, id: `meadow-${position % 7}` }))

  it('is named for its place, then its round', () => {
    expect(roundTileName(0, STEPS)).toBe('001-test-meadow-1')
    expect(roundTileName(42, FINAL)).toBe('043-test-final')
  })

  it('sorts in campaign order, as plain text and by number', () => {
    expect([...names].reverse().sort()).toEqual(names)
    expect([...names].reverse().sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))).toEqual(names)
  })

  it('has a name the hive takes, and so does the branch', () => {
    for (const name of [...names, ROUND_BRANCH]) {
      expect(isValidCell(name), name).toBe(true)
      expect(normalizeCell(name), name).toBe(name)
      expect(isReservedPoolWord(name), name).toBe(false)
    }
  })

  it('stays unique when ids repeat, and is never a reserved word even when the id is one', () => {
    expect(new Set(names).size).toBe(names.length)
    expect(isReservedPoolWord('bees')).toBe(true)
    const name = roundTileName(0, { ...STEPS, id: 'bees' })
    expect(name).toBe('001-bees')
    expect(isReservedPoolWord(name)).toBe(false)
  })

  it('spells an id the way the hive spells names, within 64 characters', () => {
    expect(roundTileName(4, { ...STEPS, id: 'Night Garden_2!' })).toBe('005-night-garden-2')
    const long = roundTileName(0, { ...STEPS, id: `${'a'.repeat(59)}-${'b'.repeat(10)}` })
    expect(long).toBe(`001-${'a'.repeat(59)}`)
    expect(isValidCell(long)).toBe(true)
    const bare = roundTileName(0, { ...STEPS, id: '!!!' })
    expect(bare).toBe('001')
    expect(isValidCell(bare)).toBe(true)
  })
})
