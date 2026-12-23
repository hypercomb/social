// games/bubble/rounds/maze-format.ts
//
// A hive maze: a honeycomb of hexes written as text, one character a hex.
//
//   .      floor
//   ' ' #  no hex (a gap, so a wall)
//   @      the start (both bees)
//   $      the treasure
//   *      nectar
//   a-h    doors: a lower-case letter twice is a two-way pair; one upper case
//          and one lower case is a one-way door (upper) and its landing pad
//   ~      a drifting door
//
// Rows may be ragged: a short row is padded with no hex. Odd rows sit half a
// hex to the right of even rows.

import type { MazeDefinition, RoundDefinition } from './round-format.js'
import { ROUND_COLUMNS, ROUND_ROWS, WORLD_IDS } from './round-format.js'

/** The largest maze that fits the play area: 17 hexes across, 15 rows. */
export const MAZE_MAX_COLUMNS = 17
export const MAZE_MAX_ROWS = 15
/** A maze's clock is 20 to 90 seconds. */
export const MAZE_CLOCK_MIN = 20
export const MAZE_CLOCK_MAX = 90
/** The shortest way to the treasure takes at most this share of the clock... */
export const MAZE_PATH_MAX_SHARE = 0.5
/** ...and at least this share, so it is never a short stroll. */
export const MAZE_PATH_MIN_SHARE = 0.1
/** The engine's step and door times, repeated here because this file reads
 *  no engine file (a spec checks they match MAZE_STEP_TIME and MAZE_DOOR_TIME). */
export const MAZE_STEP_SECONDS = 0.2
export const MAZE_DOOR_SECONDS = 0.4
/** The door letters. */
export const MAZE_LETTERS = 'abcdefgh'

export type HexDirection = 'e' | 'se' | 'sw' | 'w' | 'nw' | 'ne'
/** Clockwise from east (y grows down). Index i points at i × 60 degrees. */
export const HEX_DIRECTIONS: readonly HexDirection[] = Object.freeze(['e', 'se', 'sw', 'w', 'nw', 'ne'] as const)
export type HexKind = 'none' | 'floor' | 'door' | 'pad' | 'drift'
export interface HexPoint { readonly col: number; readonly row: number }
export interface MazeDoor {
  readonly at: HexPoint
  /** Its letter, lower case: the colour it is drawn in. */
  readonly letter: string
  readonly kind: 'two-way' | 'one-way'
  /** Where it sends a bee that steps onto it. */
  readonly to: HexPoint
}
export interface ParsedMaze {
  readonly definition: MazeDefinition
  readonly columns: number
  readonly rows: number
  /** hexes[row][col]. '@', '$' and '*' are floor with something on it. */
  readonly hexes: readonly (readonly HexKind[])[]
  readonly start: HexPoint
  readonly treasure: HexPoint
  readonly nectar: readonly HexPoint[]
  /** Every hex that sends a bee somewhere (both ends of a pair, each one-way door), by hexKey. */
  readonly doors: ReadonlyMap<number, MazeDoor>
  /** One-way landing pads, by hexKey: their letter. They send nowhere. */
  readonly pads: ReadonlyMap<number, string>
  /** The drifting doors, in reading order. */
  readonly drifts: readonly HexPoint[]
}

/** A hex's number in a maze `columns` wide. */
export function hexKey(columns: number, col: number, row: number): number {
  return row * columns + col
}

/** The hex next to `point` in `direction`. */
export function hexStep(point: HexPoint, direction: HexDirection): HexPoint {
  const shift = point.row % 2 === 0 ? 0 : 1
  switch (direction) {
    case 'e': return { col: point.col + 1, row: point.row }
    case 'w': return { col: point.col - 1, row: point.row }
    case 'ne': return { col: point.col + shift, row: point.row - 1 }
    case 'nw': return { col: point.col - 1 + shift, row: point.row - 1 }
    case 'se': return { col: point.col + shift, row: point.row + 1 }
    case 'sw': return { col: point.col - 1 + shift, row: point.row + 1 }
    default: {
      const unhandled: never = direction
      throw new Error(`unknown hex direction ${String(unhandled)}`)
    }
  }
}

/** How many steps apart two hexes are. */
export function hexDistance(a: HexPoint, b: HexPoint): number {
  const cube = (point: HexPoint): [number, number, number] => {
    const x = point.col - (point.row - (point.row % 2 === 0 ? 0 : 1)) / 2
    const z = point.row
    return [x, -x - z, z]
  }
  const [ax, ay, az] = cube(a)
  const [bx, by, bz] = cube(b)
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by), Math.abs(az - bz))
}

/** The kind of hex at `point`: 'none' outside the map. */
export function mazeHexAt(parsed: ParsedMaze, point: HexPoint): HexKind {
  return parsed.hexes[point.row]?.[point.col] ?? 'none'
}

/** The hexes of a maze. Throws only when there is not exactly one @ and one $;
 *  a malformed letter reads as floor, for validateMaze to report. */
export function parseMaze(definition: MazeDefinition): ParsedMaze {
  const rows = definition.map.length
  const columns = Math.max(0, ...definition.map.map(line => line.length))
  const starts: HexPoint[] = []
  const treasures: HexPoint[] = []
  const nectar: HexPoint[] = []
  const drifts: HexPoint[] = []
  const letters = new Map<string, HexPoint[]>()
  const hexes: HexKind[][] = definition.map.map((line, row) => Array.from({ length: columns }, (_, col): HexKind => {
    const character = line[col] ?? ' '
    const at = { col, row }
    if (character === '.') return 'floor'
    if (character === '@') { starts.push(at); return 'floor' }
    if (character === '$') { treasures.push(at); return 'floor' }
    if (character === '*') { nectar.push(at); return 'floor' }
    if (character === '~') { drifts.push(at); return 'drift' }
    if (MAZE_LETTERS.includes(character.toLowerCase())) {
      const seen = letters.get(character) ?? []
      seen.push(at)
      letters.set(character, seen)
      return 'floor'
    }
    return 'none'
  }))
  if (starts.length !== 1 || treasures.length !== 1) {
    throw new Error(`Maze ${definition.id} needs exactly one start (@) and one treasure ($)`)
  }
  const doors = new Map<number, MazeDoor>()
  const pads = new Map<number, string>()
  const keyOf = (point: HexPoint): number => hexKey(columns, point.col, point.row)
  for (const letter of MAZE_LETTERS) {
    const lower = letters.get(letter) ?? []
    const upper = letters.get(letter.toUpperCase()) ?? []
    if (lower.length === 2 && upper.length === 0) {
      const [first, second] = lower
      doors.set(keyOf(first), { at: first, letter, kind: 'two-way', to: second })
      doors.set(keyOf(second), { at: second, letter, kind: 'two-way', to: first })
      hexes[first.row][first.col] = 'door'
      hexes[second.row][second.col] = 'door'
    } else if (lower.length === 1 && upper.length === 1) {
      const [door] = upper
      const [pad] = lower
      doors.set(keyOf(door), { at: door, letter, kind: 'one-way', to: pad })
      pads.set(keyOf(pad), letter)
      hexes[door.row][door.col] = 'door'
      hexes[pad.row][pad.col] = 'pad'
    }
  }
  return {
    definition, columns, rows, hexes, start: starts[0], treasure: treasures[0], nectar, doors, pads, drifts,
  }
}

/** The plain room a maze is laid out on (walls, open air, a solid floor, the
 *  yellow bee's start), so the terrain and the carry still work. */
export const MAZE_BACKDROP: readonly string[] = Object.freeze(Array.from({ length: ROUND_ROWS }, (_, row) => {
  if (row === ROUND_ROWS - 1) return '#'.repeat(ROUND_COLUMNS)
  const line = `#${'.'.repeat(ROUND_COLUMNS - 2)}#`
  return row === ROUND_ROWS - 2 ? `${line.slice(0, 3)}1${line.slice(4)}` : line
}))

/** The round a maze plays as. */
export function mazeRoom(maze: MazeDefinition): RoundDefinition {
  return { id: maze.id, name: maze.name, world: maze.world, kind: 'maze', map: MAZE_BACKDROP, gather: { col: 15, row: 4 }, maze }
}

/** Every character the grammar reads. */
const MAZE_LEGEND = `. #@$*~${MAZE_LETTERS}${MAZE_LETTERS.toUpperCase()}`
/** A maze id: a lower-case slug ending in -maze. */
const MAZE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*-maze$/
/** A maze's banner name is at most this long. */
export const MAZE_NAME_MAX = 28

/** One move a bee can make from a hex: the way it presses, where it ends up,
 *  and whether a door took it there. */
interface MazeMove {
  readonly direction: HexDirection
  readonly to: HexPoint
  readonly door: boolean
}

/** The moves from `at`. Stepping onto a sending door lands on its far end;
 *  a drifting door is a wall, or (with `drifting`) leads to every other one. */
function movesFrom(parsed: ParsedMaze, at: HexPoint, drifting: boolean): MazeMove[] {
  const moves: MazeMove[] = []
  for (const direction of HEX_DIRECTIONS) {
    const next = hexStep(at, direction)
    const kind = mazeHexAt(parsed, next)
    if (kind === 'none') continue
    if (kind === 'drift') {
      if (!drifting) continue
      for (const other of parsed.drifts) {
        if (other.col !== next.col || other.row !== next.row) moves.push({ direction, to: other, door: true })
      }
      continue
    }
    const door = parsed.doors.get(hexKey(parsed.columns, next.col, next.row))
    moves.push(door ? { direction, to: door.to, door: true } : { direction, to: next, door: false })
  }
  return moves
}

/** Every hex a bee can stand on after leaving `from`, by hexKey. The
 *  treasure ends the maze, so nothing is reached through it. */
function reachableFrom(parsed: ParsedMaze, from: HexPoint, drifting: boolean): Set<number> {
  const keyOf = (point: HexPoint): number => hexKey(parsed.columns, point.col, point.row)
  const treasure = keyOf(parsed.treasure)
  const seen = new Set([keyOf(from)])
  const queue = [from]
  while (queue.length > 0) {
    const at = queue.shift() as HexPoint
    if (keyOf(at) === treasure) continue
    for (const move of movesFrom(parsed, at, drifting)) {
      const key = keyOf(move.to)
      if (seen.has(key)) continue
      seen.add(key)
      queue.push(move.to)
    }
  }
  return seen
}

const counted = (steps: number, doors: number): number => steps * MAZE_STEP_SECONDS + doors * MAZE_DOOR_SECONDS

/** Everything wrong with a maze, in words. An empty list means it plays. */
export function validateMaze(definition: MazeDefinition): string[] {
  const problems: string[] = []
  const say = (text: string): void => { problems.push(`${definition?.id ?? 'maze'}: ${text}`) }
  if (!definition || typeof definition !== 'object') return ['maze: not a maze definition']
  if (typeof definition.id !== 'string' || !MAZE_ID.test(definition.id)) say('the id must be a lower-case slug ending in -maze, like meadow-maze')
  if (typeof definition.name !== 'string' || !definition.name.trim() || definition.name.length > MAZE_NAME_MAX) {
    say(`the name must be 1 to ${MAZE_NAME_MAX} characters`)
  }
  if (!WORLD_IDS.includes(definition.world)) say(`unknown world ${String(definition.world)}`)
  const clock = definition.clock
  const clockFits = Number.isFinite(clock) && clock >= MAZE_CLOCK_MIN && clock <= MAZE_CLOCK_MAX
  if (!clockFits) say(`the clock must be ${MAZE_CLOCK_MIN} to ${MAZE_CLOCK_MAX} seconds, not ${String(clock)}`)
  const map = definition.map
  if (!Array.isArray(map) || !map.every(line => typeof line === 'string')) {
    say('the map must be rows of text')
    return problems
  }
  if (map.length < 1 || map.length > MAZE_MAX_ROWS) say(`it needs 1 to ${MAZE_MAX_ROWS} rows, not ${map.length}`)
  map.forEach((line, row) => {
    if (line.length > MAZE_MAX_COLUMNS) say(`row ${row} is ${line.length} hexes wide; the most is ${MAZE_MAX_COLUMNS}`)
    const strange = [...new Set([...line].filter(character => !MAZE_LEGEND.includes(character)))]
    if (strange.length > 0) say(`row ${row} holds ${strange.map(character => `'${character}'`).join(', ')}, not in the legend`)
  })
  const countOf = (character: string): number => map.reduce((sum, line) => sum + [...line].filter(at => at === character).length, 0)
  const starts = countOf('@')
  const treasures = countOf('$')
  if (starts !== 1) say(`it needs exactly one start (@), not ${starts}`)
  if (treasures !== 1) say(`it needs exactly one treasure ($), not ${treasures}`)
  for (const letter of MAZE_LETTERS) {
    const lower = countOf(letter)
    const upper = countOf(letter.toUpperCase())
    const fine = (lower === 0 && upper === 0) || (lower === 2 && upper === 0) || (lower === 1 && upper === 1)
    if (!fine) say(`letter ${letter}: ${lower} lower case, ${upper} upper case`)
  }
  if (countOf('~') === 1) say('a drifting door (~) needs at least one other')
  if (starts !== 1 || treasures !== 1) return problems

  const parsed = parseMaze(definition)
  const place = (point: HexPoint): string => `(${point.col}, ${point.row})`
  const keyOf = (point: HexPoint): number => hexKey(parsed.columns, point.col, point.row)
  // Every landing needs a plain hex beside it, or a bee set down there is stuck.
  const landings = new Map<number, HexPoint>()
  for (const door of parsed.doors.values()) landings.set(keyOf(door.to), door.to)
  for (const point of parsed.drifts) landings.set(keyOf(point), point)
  for (const point of [...landings.values()].sort((a, b) => keyOf(a) - keyOf(b))) {
    const wayOff = HEX_DIRECTIONS.some(direction => {
      const next = hexStep(point, direction)
      const kind = mazeHexAt(parsed, next)
      return kind !== 'none' && kind !== 'drift' && !parsed.doors.has(keyOf(next))
    })
    if (!wayOff) say(`the landing at ${place(point)} has no way off`)
  }
  // The treasure and the nectar, by walking and doors (drifting doors are walls).
  const walked = reachableFrom(parsed, parsed.start, false)
  const treasureWalked = walked.has(keyOf(parsed.treasure))
  if (!treasureWalked) say(`the treasure at ${place(parsed.treasure)} cannot be reached`)
  for (const point of parsed.nectar) if (!walked.has(keyOf(point))) say(`the nectar at ${place(point)} cannot be reached`)
  // No soft-locks: from anywhere a bee can get to, the treasure is still in reach.
  if (treasureWalked) {
    const everywhere = reachableFrom(parsed, parsed.start, true)
    for (const key of [...everywhere].sort((a, b) => a - b)) {
      if (key === keyOf(parsed.treasure)) continue
      const at = { col: key % parsed.columns, row: Math.floor(key / parsed.columns) }
      if (!reachableFrom(parsed, at, true).has(keyOf(parsed.treasure))) say(`a bee at ${place(at)} can never reach the treasure`)
    }
  }
  const path = mazeShortestPath(parsed)
  if (path && clockFits) {
    const least = MAZE_PATH_MIN_SHARE * clock
    const most = MAZE_PATH_MAX_SHARE * clock
    if (path.seconds < least || path.seconds > most) {
      say(`the quickest way to the treasure takes ${Number(path.seconds.toFixed(2))} s; it must take ${Number(least.toFixed(2))} to ${Number(most.toFixed(2))} s of the ${clock} s clock`)
    }
  }
  return problems
}

/** The quickest way from the start to the treasure, or null when it is out of
 *  reach. Each step takes MAZE_STEP_SECONDS; stepping onto a sending door
 *  takes a step and MAZE_DOOR_SECONDS more and lands on its far end. Drifting
 *  doors are walls. `route` is the ways to press, in order. */
export function mazeShortestPath(parsed: ParsedMaze): { steps: number; doors: number; seconds: number; route: readonly HexDirection[] } | null {
  const keyOf = (point: HexPoint): number => hexKey(parsed.columns, point.col, point.row)
  interface Reached { readonly at: HexPoint; readonly steps: number; readonly doors: number; readonly route: readonly HexDirection[] }
  const best = new Map<number, Reached>([[keyOf(parsed.start), { at: parsed.start, steps: 0, doors: 0, route: [] }]])
  const done = new Set<number>()
  const goal = keyOf(parsed.treasure)
  for (;;) {
    let next: Reached | null = null
    for (const [key, reached] of best) {
      if (done.has(key)) continue
      if (!next || counted(reached.steps, reached.doors) < counted(next.steps, next.doors)) next = reached
    }
    if (!next) return null
    const nextKey = keyOf(next.at)
    if (nextKey === goal) {
      return { steps: next.steps, doors: next.doors, seconds: counted(next.steps, next.doors), route: next.route }
    }
    done.add(nextKey)
    for (const move of movesFrom(parsed, next.at, false)) {
      const key = keyOf(move.to)
      if (done.has(key)) continue
      const steps = next.steps + 1
      const doors = next.doors + (move.door ? 1 : 0)
      const known = best.get(key)
      if (known && counted(known.steps, known.doors) <= counted(steps, doors)) continue
      best.set(key, { at: move.to, steps, doors, route: [...next.route, move.direction] })
    }
  }
}
