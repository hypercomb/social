// games/bubble/hive/round-tiles.ts
//
// A ROUND AS THE TEXT ITS TILE CARRIES, AND BACK. A round tile's note is the
// round written out the way a person reads and edits it: a few settings, one
// per line, then the map's rows exactly as rounds/round-format.ts draws them
// (26, or up to 104 in a tall round).
//
//   id: meadow-1
//   name: Clover Steps
//   world: meadow
//   kind: normal
//   gather: 15 3              where bubbles collect: the column, then the row
//   gathers: 15 3, 16 31      a tall round's: one point per screen, top first
//   special: pollen           optional: honey, stinger or pollen (none, or no line, for none;
//                             an older tile's spark is read as stinger, and left as it is)
//   hurry: 40                 optional: seconds of play before the round hurries
//   hold: 2                   optional: a trapped pest sleeps this many times longer (1 to 3)
//   goal: keys                optional, a tall round only: keys, levers, tide or carry
//   weather: gusts            optional: gusts or storm (none, or no line, for still air)
//   stream: 3 10 4 6 up       optional, one line per stream: column, row, width, height, direction
//   map:
//   ################################
//   …26 rows of 32 characters in all, or up to 104…
//
// Settings may come in any order, a setting's name is not case sensitive, and
// blank lines are ignored. Everything wrong with a text is said in plain
// words, and a text that holds a whole round is finally held to validateRound,
// so a round read from a tile plays only if it would pass as a shipped one.
//
// Pure: no hive and no IoC. hive/round-surface.ts reads and writes the tiles.

import { normalizeCell } from '@hypercomb/core'
import {
  MAX_ROUND_ROWS, ROUND_COLUMNS, ROUND_ROWS, specialKindOf, validateRound,
  GOAL_KINDS, type GoalKind, type GridPoint, type RoundDefinition, type RoundKind, type SpecialKind, type StreamDefinition,
  type StreamDirection, type WeatherKind, type WorldId,
} from '../rounds/round-format.js'

/** The branch at the hive's root that holds one tile per round. */
export const ROUND_BRANCH = 'bubblebee-v1'

/** Digits in a tile name's place number. Every name gets the same width, so
 *  the names sort as plain text in campaign order for the first 999 rounds. */
const PLACE_DIGITS = 3
/** The longest tile name the hive takes (hypercomb-core cell.ts). */
const NAME_LIMIT = 64

/** The tile name for the round at `position` (0-based): sorts in campaign order, unique.
 *  The place number comes first, so no two positions share a name and no name can be
 *  a reserved pool word; the round's id follows so a person can tell the tiles apart. */
export function roundTileName(position: number, definition: RoundDefinition): string {
  const place = String((Number.isFinite(position) ? Math.max(0, Math.floor(position)) : 0) + 1).padStart(PLACE_DIGITS, '0')
  // normalizeCell is the hive's own spelling rule for a tile name: an id that
  // is already a slug passes through unchanged.
  const word = normalizeCell(String(definition?.id ?? ''))
    .slice(0, NAME_LIMIT - place.length - 1)
    .replace(/-+$/, '')
  return word ? `${place}-${word}` : place
}

/** The round as text a person can read and edit in its tile. */
export function encodeRoundText(definition: RoundDefinition): string {
  // A line break inside a value would end its line early, so a name keeps to one line.
  const oneLine = (value: unknown): string => String(value ?? '').replace(/[\r\n]+/g, ' ')
  const lines = [
    `id: ${oneLine(definition.id)}`,
    `name: ${oneLine(definition.name)}`,
    `world: ${oneLine(definition.world)}`,
    `kind: ${oneLine(definition.kind)}`,
    `gather: ${oneLine(definition.gather?.col)} ${oneLine(definition.gather?.row)}`,
  ]
  if (definition.gathers?.length) {
    lines.push(`gathers: ${definition.gathers.map(point => `${oneLine(point?.col)} ${oneLine(point?.row)}`).join(', ')}`)
  }
  if (definition.special != null) lines.push(`special: ${oneLine(definition.special)}`)
  if (definition.hurry != null) lines.push(`hurry: ${oneLine(definition.hurry)}`)
  // Written only when set, so a round without them is the same text as ever.
  if (definition.hold != null) lines.push(`hold: ${oneLine(definition.hold)}`)
  if (definition.goal != null) lines.push(`goal: ${oneLine(definition.goal)}`)
  if (definition.weather != null) lines.push(`weather: ${oneLine(definition.weather)}`)
  for (const stream of definition.streams ?? []) {
    lines.push(`stream: ${stream.col} ${stream.row} ${stream.width} ${stream.height} ${stream.direction}`)
  }
  lines.push('map:', ...(Array.isArray(definition.map) ? definition.map : []))
  return lines.join('\n')
}

const SETTINGS = ['id', 'name', 'world', 'kind', 'gather', 'gathers', 'special', 'hurry', 'hold', 'goal', 'weather', 'stream', 'map'] as const
type Setting = typeof SETTINGS[number]
const REQUIRED: readonly Setting[] = ['id', 'name', 'world', 'kind', 'gather', 'map']
const SETTING_NAMES = `${SETTINGS.slice(0, -1).join(', ')} and ${SETTINGS[SETTINGS.length - 1]}`

/** `name: value`. A map row can never look like this: the legend has no colon. */
const SETTING_LINE = /^([A-Za-z]+)\s*:(.*)$/
const WHOLE = /^[+-]?\d+$/
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/
const WORD = /^[A-Za-z]+$/
/** Lines that are neither a setting nor a map row are named one by one up to
 *  here; a pasted map without its map: line would otherwise list every row. */
const STRAY_SHOWN = 3

const isSetting = (name: string): name is Setting => (SETTINGS as readonly string[]).includes(name)
const shown = (text: string): string => (text.length > 24 ? `${text.slice(0, 24)}…` : text)
const wholeNumbers = (value: string, count: number): number[] | null => {
  const parts = value.split(/[\s,]+/).filter(Boolean)
  return parts.length === count && parts.every(part => WHOLE.test(part)) ? parts.map(Number) : null
}

/** A round from its tile's text, or what is wrong with the text.
 *  `definition` is set only when there is nothing wrong at all. */
export function decodeRoundText(text: string): { definition: RoundDefinition | null; problems: string[] } {
  if (typeof text !== 'string' || !text.trim()) {
    return { definition: null, problems: ['round: the text is empty; a round is its settings and then map: with 26 rows'] }
  }
  const found = new Map<Setting, { value: string; line: number }>()
  const streamLines: { value: string; line: number }[] = []
  const rows: { text: string; line: number }[] = []
  const said: string[] = []
  const stray: string[] = []
  let inMap = false

  text.split(/\r\n|\r|\n/).forEach((raw, index) => {
    const line = index + 1
    const trimmed = raw.trim()
    if (!trimmed) return
    const setting = SETTING_LINE.exec(trimmed)
    if (!setting) {
      if (inMap) rows.push({ text: trimmed, line })
      else stray.push(`line ${line}: "${shown(trimmed)}" is not a setting; write a setting as name: value, and the map's rows after a line that says map:`)
      return
    }
    // A setting after the map ends it, so a setting may follow the rows too.
    inMap = false
    const name = setting[1].toLowerCase()
    const value = setting[2].trim()
    if (!isSetting(name)) {
      said.push(`line ${line}: there is no setting called "${setting[1]}"; the settings are ${SETTING_NAMES}`)
      return
    }
    if (name === 'stream') { streamLines.push({ value, line }); return }
    if (name === 'map') {
      inMap = true
      if (value) said.push(`line ${line}: the map's rows go on the lines after map:, not on the same line`)
    }
    if (found.has(name)) { said.push(`line ${line}: ${name} is given twice`); return }
    found.set(name, { value, line })
  })

  if (stray.length > STRAY_SHOWN) {
    const more = stray.length - STRAY_SHOWN
    stray.splice(STRAY_SHOWN, more, `and ${more} more line${more === 1 ? '' : 's'} like ${more === 1 ? 'it' : 'them'}`)
  }
  said.push(...stray)
  // Whether the settings and the map are whole enough to make a definition.
  let whole = true
  for (const name of REQUIRED) {
    const entry = found.get(name)
    if (!entry) { said.push(`there is no ${name}: line`); whole = false }
    else if (name !== 'map' && !entry.value) { said.push(`line ${entry.line}: ${name} has no value`); whole = false }
  }

  let gather: GridPoint | null = null
  const gatherLine = found.get('gather')
  // An empty gather: is already said above.
  if (gatherLine?.value) {
    const numbers = wholeNumbers(gatherLine.value, 2)
    if (numbers) gather = { col: numbers[0], row: numbers[1] }
    else { said.push(`line ${gatherLine.line}: gather needs two whole numbers, the column and then the row, like gather: 15 3`); whole = false }
  }

  // One point per screen, top first: a column and a row each, the points apart by commas.
  let gathers: GridPoint[] | undefined
  const gathersLine = found.get('gathers')
  if (gathersLine) {
    const points = gathersLine.value.split(',').map(point => wholeNumbers(point, 2))
    if (points.every(point => point !== null)) gathers = points.map(([col, row]) => ({ col, row }))
    else {
      said.push(`line ${gathersLine.line}: gathers needs a column and a row for each screen, top first, apart by commas, like gathers: 15 3, 16 31, 15 57`)
      whole = false
    }
  }

  const streams: StreamDefinition[] = []
  for (const { value, line } of streamLines) {
    const parts = value.split(/[\s,]+/).filter(Boolean)
    const numbers = parts.length === 5 ? wholeNumbers(parts.slice(0, 4).join(' '), 4) : null
    if (numbers && WORD.test(parts[4])) {
      // Which words are directions is validateRound's to say.
      const direction = parts[4].toLowerCase() as StreamDirection
      streams.push({ col: numbers[0], row: numbers[1], width: numbers[2], height: numbers[3], direction })
    } else {
      said.push(`line ${line}: a stream needs four whole numbers and a direction (column, row, width, height, then up, down, left or right), like stream: 3 10 4 6 up`)
      whole = false
    }
  }

  let hurry: number | undefined
  const hurryLine = found.get('hurry')
  if (hurryLine) {
    if (NUMBER.test(hurryLine.value)) hurry = Number(hurryLine.value)
    else { said.push(`line ${hurryLine.line}: hurry needs a number of seconds, like hurry: 40`); whole = false }
  }

  // Which numbers are a hold is validateRound's to say.
  let hold: number | undefined
  const holdLine = found.get('hold')
  if (holdLine) {
    if (NUMBER.test(holdLine.value)) hold = Number(holdLine.value)
    else { said.push(`line ${holdLine.line}: hold needs a number, like hold: 2`); whole = false }
  }

  let goal: GoalKind | undefined
  const goalLine = found.get('goal')
  if (goalLine) {
    goal = GOAL_KINDS.find(kind => kind === goalLine.value.toLowerCase())
    if (!goal) { said.push(`line ${goalLine.line}: goal needs keys, levers, tide or carry, like goal: keys`); whole = false }
  }

  // No special is said by leaving the line out, or by saying none. A retired
  // word is read as the special it became (the tile keeps its own text).
  const specialValue = found.get('special')?.value.toLowerCase() ?? ''
  const special = specialValue && specialValue !== 'none' ? specialKindOf(specialValue) ?? specialValue as SpecialKind : undefined
  // Still air is said the same ways; which words are weather is validateRound's to say.
  const weatherValue = found.get('weather')?.value.toLowerCase() ?? ''
  const weather = weatherValue && weatherValue !== 'none' ? weatherValue as WeatherKind : undefined

  if (found.has('map')) {
    if (rows.length < ROUND_ROWS) { said.push(`the map has ${rows.length} row${rows.length === 1 ? '' : 's'}; it needs ${ROUND_ROWS}`); whole = false }
    if (rows.length > MAX_ROUND_ROWS) { said.push(`the map has ${rows.length} rows; a tall round has at most ${MAX_ROUND_ROWS}`); whole = false }
    rows.forEach((row, index) => {
      if (row.text.length === ROUND_COLUMNS) return
      said.push(`line ${row.line}: map row ${index} has ${row.text.length} characters; it needs ${ROUND_COLUMNS}`)
      whole = false
    })
  }

  const id = found.get('id')?.value ?? ''
  const problems = said.map(problem => `${id || 'round'}: ${problem}`)
  if (!whole || !gather) return { definition: null, problems }

  const definition: RoundDefinition = {
    id,
    name: found.get('name')!.value,
    // Names of worlds, kinds and specials are lower case; a capital is forgiven.
    world: found.get('world')!.value.toLowerCase() as WorldId,
    kind: found.get('kind')!.value.toLowerCase() as RoundKind,
    map: rows.map(row => row.text),
    gather,
    ...(gathers ? { gathers } : {}),
    ...(streams.length ? { streams } : {}),
    ...(special ? { special } : {}),
    ...(hurry !== undefined ? { hurry } : {}),
    ...(hold !== undefined ? { hold } : {}),
    ...(goal ? { goal } : {}),
    ...(weather ? { weather } : {}),
  }
  problems.push(...validateRound(definition))
  return { definition: problems.length ? null : definition, problems }
}
