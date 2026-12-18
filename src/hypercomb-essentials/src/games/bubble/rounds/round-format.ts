// games/bubble/rounds/round-format.ts
//
// A ROUND, AS PEOPLE WRITE IT. One screen of the garden is 26 rows of 32
// characters plus a few named settings; a tall round stacks up to four
// screens (104 rows). The same text is what the bundled campaign ships, what a
// round tile in the hive carries, and what the engine plays, so a round can
// be read, edited and shared as words.
//
//   #  solid block   blocks from every side: the side walls, the floor, pillars
//   =  ledge         stood on from above; jumped up through; walked through
//   ^  trampoline    landed on from above and bounced off; passed like a ledge
//   .  air
//   1 2              where the yellow bee and the blue bee start
//   a b g h k w m s  a pest: ant, beetle, giant hornet, hopper, hornet, wasp,
//                    moth, spider; lower case faces left, upper case right
//   *  honey drop    a treat waiting in a bonus room (a gem in a gem room)
//   @  the boss      where the boss starts (a boss round only)
//   D  hive door     a goal climb's door, in its top screen
//   +  pollen key    a keys climb's keys
//   !  lever         a levers climb's levers: each opens its screen's gates
//   %  wax gate      solid until its screen's lever is pulled
//   J  royal jelly   a carry climb's jelly, in its bottom screen
//
// A marker names the cell an actor STANDS in: its feet rest on the bottom of
// that row and its centre sits on the line between this column and the next.
// A bee or a ground pest therefore goes one row above a block.
//
// This file imports nothing: the engine, the art and the hive all read it.

export const ROUND_COLUMNS = 32
export const ROUND_ROWS = 26
/** A tall round is at most four screens high (104 rows). */
export const MAX_ROUND_ROWS = ROUND_ROWS * 4
/** The floor row of a one-screen round. Its gaps are pits: whatever falls in
 *  comes back at the top. A tall round's floor is its last row (floorRowOf),
 *  solid from wall to wall. */
export const FLOOR_ROW = ROUND_ROWS - 1
/** How many rows a jump climbs: a ledge four rows up is reachable, five is not. */
export const JUMP_ROWS = 4
/** The longest a round's own `hold` may make its trapped pests sleep: three
 *  times the plain nap. The format's bound, frozen forever, so a tile valid
 *  today stays valid; the engine's own cap (HOLD_MOST) may only sit below it. */
export const HOLD_RANGE_MAX = 3
/** The fewest and the most pollen keys a keys climb holds: the format's bound. */
export const CLIMB_KEYS_MIN = 3
export const CLIMB_KEYS_MOST = 6
/** How many rows a bounce off a trampoline climbs, jump not held: a ledge six
 *  rows above the trampoline is reachable, seven is not. round-format.spec.ts
 *  works the number out from the engine's bounce speed. */
export const TRAMPOLINE_ROWS = 6
/** The highest row a gathering point may sit in (bubbles collect near the top). */
export const GATHER_LOWEST_ROW = 8
/** The highest row, counted within its own screen, a lower screen of a tall
 *  round may hold its gathering point in. The lid keeps the top screen's
 *  bubbles in; nothing keeps a lower screen's in but the rows above its point,
 *  and a full cluster spills into the screen above from any higher.
 *  engine/currents.spec.ts plays a full cluster to show it. */
export const GATHER_BAND_TOP_ROW = 5
/** A bee's head reaches this many rows above where it stands, so the bubbles
 *  that collect at a gathering point can be popped from a span this close below. */
export const GATHER_REACH_ROWS = 6
/** How many columns past the end of a span a bee's shot can catch a pest in
 *  open air. The bee runs off the end, jumps as late as the game lets it
 *  (COYOTE_TIME), and blows as it comes back down to the height it left: by
 *  then it has drifted out at WALK_SPEED for the whole jump. The bubble
 *  starts MOUTH_REACH ahead of its centre, slides SHOT_SPEED x SHOT_TIME / 2
 *  as it slows, and catches with its edge. This file imports nothing, so
 *  round-format.spec.ts works the number out from the engine's. */
export const SHOT_REACH_COLUMNS = 12

export type CellKind = 'air' | 'solid' | 'ledge' | 'trampoline'
export type WorldId =
  | 'meadow' | 'orchard' | 'honeycomb' | 'pond'
  | 'greenhouse' | 'night-garden' | 'storm' | 'royal-chamber'
/** A gem room is a treat room like the bonus room, reached only by a world
 *  played without a life lost. 'maze' is the hive maze, built from a
 *  MazeDefinition by mazeRoom() and never written as a round. */
export type RoundKind = 'normal' | 'bonus' | 'boss' | 'gem' | 'maze'
/** Who a boss round brings: one world's boss, or the wax moth when it names none. */
export type BossKind =
  | 'wax-moth' | 'stag-beetle' | 'caterpillar' | 'bullfrog'
  | 'mantis' | 'orb-spider' | 'storm-cloud' | 'japanese-hornet'
/** What a goal climb asks of the bees before its hive door takes them. */
export type GoalKind = 'keys' | 'levers' | 'tide' | 'carry'
export type EnemyKind = 'ant' | 'beetle' | 'hopper' | 'hornet' | 'wasp' | 'moth' | 'spider' | 'giant-hornet'
export type SpecialKind = 'honey' | 'stinger' | 'pollen'
/** A special's old word that rounds and tiles written before may still say:
 *  'spark' was the stinger bubble's. It is read as the special it became and
 *  never rewritten (specialKindOf). */
export type RetiredSpecialWord = 'spark'
export type StreamDirection = 'up' | 'down' | 'left' | 'right'
/** A round's weather: gusts of wind, or a storm (gusts and rain). */
export type WeatherKind = 'gusts' | 'storm'
export type Facing = -1 | 1

export const WORLD_IDS: readonly WorldId[] = [
  'meadow', 'orchard', 'honeycomb', 'pond', 'greenhouse', 'night-garden', 'storm', 'royal-chamber',
]
/** The kinds a round may be WRITTEN as (hive tiles, validateRound). It leaves
 *  out 'maze' on purpose: a maze room is only ever built by mazeRoom(), so an
 *  authored 'maze' round is refused as "unknown kind maze". */
export const ROUND_KINDS: readonly RoundKind[] = ['normal', 'bonus', 'boss', 'gem']
export const BOSS_KINDS: readonly BossKind[] = [
  'wax-moth', 'stag-beetle', 'caterpillar', 'bullfrog', 'mantis', 'orb-spider', 'storm-cloud', 'japanese-hornet',
]
export const GOAL_KINDS: readonly GoalKind[] = Object.freeze(['keys', 'levers', 'tide', 'carry'] as const)
export const ENEMY_KINDS: readonly EnemyKind[] = ['ant', 'beetle', 'hopper', 'hornet', 'wasp', 'moth', 'spider', 'giant-hornet']
export const SPECIAL_KINDS: readonly SpecialKind[] = ['honey', 'stinger', 'pollen']
/** Each retired special word, and the special it is read as. */
export const RETIRED_SPECIAL_WORDS: Readonly<Record<RetiredSpecialWord, SpecialKind>> = Object.freeze({ spark: 'stinger' })
export const STREAM_DIRECTIONS: readonly StreamDirection[] = ['up', 'down', 'left', 'right']
export const WEATHER_KINDS: readonly WeatherKind[] = ['gusts', 'storm']

/** The map letter of each pest. Lower case faces left; upper case faces right. */
export const ENEMY_MARKERS: Readonly<Record<string, EnemyKind>> = Object.freeze({
  a: 'ant', b: 'beetle', h: 'hopper', k: 'hornet', w: 'wasp', m: 'moth', s: 'spider', g: 'giant-hornet',
})
/** Pests that walk on the ground and so must start standing on a block. */
export const GROUND_ENEMIES: readonly EnemyKind[] = ['ant', 'beetle', 'hopper', 'hornet']

/** How many columns and rows of cells a pest's body takes in where its marker
 *  puts it, lined up with the rows: every pest is more than a tile wide and
 *  tall (24 units to a tile's 16), and the giant hornet more than two tiles
 *  wide (36 by 32). round-format.spec.ts checks these against the engine's sizes. */
export function pestCellsOf(kind: EnemyKind): { readonly columns: number; readonly rows: number } {
  return kind === 'giant-hornet' ? { columns: 3, rows: 2 } : { columns: 2, rows: 2 }
}

/** How many columns and rows of cells a pest needs to fly through a gap once
 *  it has moved. A flier that rises or falls comes to rest a fraction off the
 *  rows (the engine undoes a move into a block, it never snaps to one), so a
 *  body a whole number of tiles high needs a row more: three for the giant
 *  hornet, 32 units high. A 24-unit pest has room to spare in two.
 *  round-format.spec.ts checks these against the engine's sizes. */
export function pestPassageOf(kind: EnemyKind): { readonly columns: number; readonly rows: number } {
  return kind === 'giant-hornet' ? { columns: 3, rows: 3 } : { columns: 2, rows: 2 }
}

export interface GridPoint {
  readonly col: number
  readonly row: number
}

/** A rectangle of air where floating bubbles drift one way. */
export interface StreamDefinition extends GridPoint {
  readonly width: number
  readonly height: number
  readonly direction: StreamDirection
}

/** One round of the campaign: everything the engine needs to play it. */
export interface RoundDefinition {
  /** A stable slug, unique in the campaign: `meadow-1`. */
  readonly id: string
  /** What the round is called on its banner (at most 28 characters). */
  readonly name: string
  readonly world: WorldId
  readonly kind: RoundKind
  /** 26 rows of 32 characters, top row first (up to 104 in a tall round). */
  readonly map: readonly string[]
  /** Where floating bubbles collect near the top of the screen. In a tall
   *  round, the top band's point: the same as `gathers[0]`. */
  readonly gather: GridPoint
  /** A tall round's gathering points, one per 26-row band, top band first.
   *  Absent: `gather` serves the whole round. */
  readonly gathers?: readonly GridPoint[]
  /** Air currents that override the plain rise inside their rectangle. */
  readonly streams?: readonly StreamDefinition[]
  /** The special bubble this round sends up now and then. Absent: none. A
   *  retired word ('spark') is read as the special it became: specialKindOf. */
  readonly special?: SpecialKind | RetiredSpecialWord
  /** Seconds of play before the round hurries. Absent: worked out from the pests. */
  readonly hurry?: number
  /** Wind (and with a storm, rain) in this round. Absent: still air. */
  readonly weather?: WeatherKind
  /** A boss round's boss. Absent: the wax moth. Only on kind 'boss'. */
  readonly bossKind?: BossKind
  /** The maze a 'maze' room plays (set by mazeRoom). Only on kind 'maze'. */
  readonly maze?: MazeDefinition
  /** How many times longer a trapped pest sleeps here: 1 to HOLD_RANGE_MAX.
   *  Only on kind 'normal'. Absent: the plain nap (or the plan's own). */
  readonly hold?: number
  /** A goal climb's goal: the round ends only at its hive door (D). Only on a
   *  tall normal round. */
  readonly goal?: GoalKind
}

/** One hive maze: a honeycomb of hexes written as text (maze-format.ts reads it). */
export interface MazeDefinition {
  /** `<world>-maze`. */
  readonly id: string
  /** Its banner name, 1 to 28 characters. */
  readonly name: string
  readonly world: WorldId
  /** Text rows, top first. Odd rows sit half a hex to the right (see maze-format.ts). */
  readonly map: readonly string[]
  /** Seconds on the clock. */
  readonly clock: number
  /** Only hexes near a bee, or seen already, are drawn. */
  readonly dark?: boolean
}

/** Where a goal climb's goal cells are. */
export interface ClimbLayout {
  readonly goal: GoalKind
  readonly door: GridPoint
  readonly keys: readonly GridPoint[]
  readonly levers: readonly GridPoint[]
  readonly gates: readonly GridPoint[]
  readonly jar: GridPoint | null
}

export interface EnemyPlacement extends GridPoint {
  readonly kind: EnemyKind
  readonly facing: Facing
  /** Reading order on the map: top row first, left to right. */
  readonly order: number
}

/** A round turned into cells and placements. */
export interface ParsedRound {
  readonly definition: RoundDefinition
  /** `cells[row][col]`. */
  readonly cells: readonly (readonly CellKind[])[]
  /** The yellow bee's start, then the blue bee's (mirrored from the yellow when the map has no `2`). */
  readonly starts: readonly [GridPoint, GridPoint]
  readonly enemies: readonly EnemyPlacement[]
  /** A treat room's honey drops or gems (*); empty in every other room. */
  readonly treats: readonly GridPoint[]
  /** A normal round's charm (§1.190): its one `*`; null when it has none. */
  readonly charm: GridPoint | null
  readonly boss: GridPoint | null
  /** A goal climb's goal cells: set when the round names a goal and has a
   *  door (D); null otherwise. */
  readonly climb: ClimbLayout | null
}

/** A run of cells a bee can stand on: blocks with no solid block in the two rows above. */
export interface Span {
  readonly row: number
  readonly from: number
  readonly to: number
}

const LEGEND = /^[#=^.12abghkwmsABGHKWMS*@D+!%J]+$/
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** The goal markers, and the goal each belongs to. */
const GOAL_MARKERS: readonly { readonly marker: string; readonly goal: GoalKind }[] = Object.freeze([
  { marker: '+', goal: 'keys' }, { marker: '!', goal: 'levers' }, { marker: '%', goal: 'levers' }, { marker: 'J', goal: 'carry' },
])

/** What a map character is as terrain. Markers stand in air; a wax gate (%)
 *  is solid until its lever opens it, so every reach check reads it as a wall. */
export function cellKindOf(character: string): CellKind {
  if (character === '#' || character === '%') return 'solid'
  if (character === '=') return 'ledge'
  if (character === '^') return 'trampoline'
  return 'air'
}

/** Is a round of this kind a treat room (no pests, treats to collect against the clock)? */
export function isTreatRoom(kind: RoundKind): boolean {
  return kind === 'bonus' || kind === 'gem'
}

/** The special a round's word names: one of SPECIAL_KINDS, or a retired word
 *  read as the special it became (a round that says 'spark' sends up stinger
 *  bubbles). Any other word, or none: undefined. */
export function specialKindOf(word: unknown): SpecialKind | undefined {
  const kind = SPECIAL_KINDS.find(candidate => candidate === word)
  if (kind) return kind
  return typeof word === 'string' && Object.prototype.hasOwnProperty.call(RETIRED_SPECIAL_WORDS, word)
    ? RETIRED_SPECIAL_WORDS[word as RetiredSpecialWord]
    : undefined
}

const isBlock = (cells: readonly (readonly CellKind[])[], col: number, row: number): boolean => {
  if (col < 0 || col >= ROUND_COLUMNS) return true
  if (row < 0 || row >= cells.length) return false
  return cells[row][col] !== 'air'
}
const isSolid = (cells: readonly (readonly CellKind[])[], col: number, row: number): boolean => {
  if (col < 0 || col >= ROUND_COLUMNS) return true
  if (row < 0 || row >= cells.length) return false
  return cells[row][col] === 'solid'
}

/** The default start of the blue bee: the yellow bee's start mirrored across the middle. */
export function mirroredStart(start: GridPoint): GridPoint {
  return { col: ROUND_COLUMNS - 2 - start.col, row: start.row }
}

/** The screen a row is in: 0 for the top 26 rows, then 1, 2, 3. */
export function bandOfRow(row: number): number {
  return Math.floor(row / ROUND_ROWS)
}

/** Cells and placements from a definition. Throws when the map is not 26 to
 *  104 rows of 32; any other mistake is `validateRound`'s to report. */
export function parseRound(definition: RoundDefinition): ParsedRound {
  const map = definition.map
  if (Array.isArray(map) && map.length > MAX_ROUND_ROWS) {
    throw new Error(`Round ${definition.id} has ${map.length} rows: a tall round has at most ${MAX_ROUND_ROWS}`)
  }
  if (!Array.isArray(map) || map.length < ROUND_ROWS || map.some(row => typeof row !== 'string' || row.length !== ROUND_COLUMNS)) {
    throw new Error(`Round ${definition.id} needs ${ROUND_ROWS} rows of ${ROUND_COLUMNS} characters`)
  }
  const cells = map.map(row => [...row].map(cellKindOf))
  let yellow: GridPoint | null = null
  let blue: GridPoint | null = null
  const enemies: EnemyPlacement[] = []
  const stars: GridPoint[] = []
  let boss: GridPoint | null = null
  let door: GridPoint | null = null
  let jar: GridPoint | null = null
  const keys: GridPoint[] = []
  const levers: GridPoint[] = []
  const gates: GridPoint[] = []
  map.forEach((line, row) => {
    ;[...line].forEach((character, col) => {
      if (character === '1') yellow ??= { col, row }
      else if (character === '2') blue ??= { col, row }
      else if (character === '*') stars.push({ col, row })
      else if (character === '@') boss ??= { col, row }
      else if (character === 'D') door ??= { col, row }
      else if (character === 'J') jar ??= { col, row }
      else if (character === '+') keys.push({ col, row })
      else if (character === '!') levers.push({ col, row })
      else if (character === '%') gates.push({ col, row })
      else {
        const kind = ENEMY_MARKERS[character.toLowerCase()]
        if (kind) enemies.push({ kind, col, row, facing: character === character.toUpperCase() ? 1 : -1, order: enemies.length })
      }
    })
  })
  // Standing on the floor, the round's last row.
  const first: GridPoint = yellow ?? { col: 2, row: map.length - 2 }
  const goal = GOAL_KINDS.find(kind => kind === definition.goal)
  return {
    definition,
    cells,
    starts: [first, blue ?? mirroredStart(first)],
    enemies,
    // A '*' is a honey drop or a gem in a treat room, and the charm anywhere else.
    treats: isTreatRoom(definition.kind) ? stars : [],
    charm: isTreatRoom(definition.kind) ? null : stars[0] ?? null,
    boss,
    climb: goal && door ? { goal, door, keys, levers, gates, jar } : null,
  }
}

/** Every run of cells a bee can stand on. */
export function standableSpans(cells: readonly (readonly CellKind[])[]): Span[] {
  const spans: Span[] = []
  for (let row = 1; row < cells.length; row++) {
    let from = -1
    for (let col = 0; col <= ROUND_COLUMNS; col++) {
      const standable = col < ROUND_COLUMNS && col > 0 && col < ROUND_COLUMNS - 1
        && isBlock(cells, col, row) && !isSolid(cells, col, row - 1) && !isSolid(cells, col, row - 2)
      if (standable && from < 0) from = col
      if (!standable && from >= 0) { spans.push({ row, from, to: col - 1 }); from = -1 }
    }
  }
  return spans
}

const spanUnder = (spans: readonly Span[], point: GridPoint): Span | undefined =>
  spans.find(span => span.row === point.row + 1 && span.from <= point.col + 1 && span.to >= point.col)

const gapBetween = (a: { readonly from: number; readonly to: number }, b: { readonly from: number; readonly to: number }): number =>
  Math.max(0, b.from - a.to - 1, a.from - b.to - 1)

/** Where on a span a bee rises from, and how many rows it climbs (0: it
 *  walks or drops, and rises not at all). */
export interface Launch extends Span {
  readonly rows: number
}

/** A bee rises from a span by a jump from anywhere on it (JUMP_ROWS), and by
 *  a bounce off each run of trampolines in it (TRAMPOLINE_ROWS). A bee never
 *  rests on a trampoline, but it lands there and leaves higher, so for reach
 *  a trampoline counts as a place it stands. */
function launchesOf(cells: readonly (readonly CellKind[])[], span: Span): Launch[] {
  const launches: Launch[] = [{ ...span, rows: JUMP_ROWS }]
  let from = -1
  for (let col = span.from; col <= span.to + 1; col++) {
    const bouncy = col <= span.to && cells[span.row][col] === 'trampoline'
    if (bouncy && from < 0) from = col
    if (!bouncy && from >= 0) { launches.push({ row: span.row, from, to: col - 1, rows: TRAMPOLINE_ROWS }); from = -1 }
  }
  return launches
}

/** Can a bee on `from` get onto `to` by walking, jumping or dropping? A
 *  deliberately simple reading of the jump: four rows up (six off a
 *  trampoline) within two columns of an end, any drop within four columns,
 *  nothing solid in the way up. */
function reaches(cells: readonly (readonly CellKind[])[], from: Span, to: Span): boolean {
  const gap = gapBetween(from, to)
  if (to.row > from.row) return gap <= 4
  if (to.row === from.row) return gap <= 3 && !wallBetween(cells, from, to)
  return launchesOf(cells, from).some(launch => climbs(cells, launch, to))
}

/** Can a bee rising from `launch` get onto `to`, above it? */
function climbs(cells: readonly (readonly CellKind[])[], launch: Launch, to: Span): boolean {
  if (launch.row - to.row > launch.rows || gapBetween(launch, to) > 2) return false
  // The bee may rise one column off either end of `to` and step onto it: that
  // is the only way onto a solid block, which nothing jumps up through.
  const low = Math.max(to.from - 1, launch.from - 2)
  const high = Math.min(to.to + 1, launch.to + 2)
  for (let col = low; col <= high; col++) {
    let clear = true
    for (let row = to.row - 2; row <= launch.row - 1 && clear; row++) {
      if (isSolid(cells, col, row)) clear = false
    }
    if (clear) return true
  }
  return false
}

/** A solid wall taller than a jump stands between two spans on one row. */
function wallBetween(cells: readonly (readonly CellKind[])[], a: Span, b: Span): boolean {
  const low = Math.min(a.to, b.to) + 1
  const high = Math.max(a.from, b.from) - 1
  for (let col = low; col <= high; col++) {
    let wall = true
    for (let row = a.row - 1 - JUMP_ROWS; row <= a.row - 1 && wall; row++) {
      if (!isSolid(cells, col, row)) wall = false
    }
    if (wall) return true
  }
  return false
}

/** The span a bee lands on after dropping in at the top above `columns`. */
function landingFromTop(spans: readonly Span[], from: number, to: number): Span | undefined {
  return spans
    .filter(span => span.to >= from && span.from <= to)
    .sort((a, b) => a.row - b.row)[0]
}

/** The floor row of a map: its last row. */
export function floorRowOf(cells: readonly (readonly CellKind[])[]): number {
  return cells.length - 1
}

/** The floor's pits: runs of air in the floor row between the walls. */
export function floorGaps(cells: readonly (readonly CellKind[])[]): { from: number; to: number }[] {
  const gaps: { from: number; to: number }[] = []
  const floor = floorRowOf(cells)
  let from = -1
  for (let col = 1; col <= ROUND_COLUMNS - 1; col++) {
    const open = col < ROUND_COLUMNS - 1 && cells[floor][col] === 'air'
    if (open && from < 0) from = col
    if (!open && from >= 0) { gaps.push({ from, to: col - 1 }); from = -1 }
  }
  return gaps
}

/** The spans a bee on `here` gets onto next: by a walk, a jump or a drop, and
 *  off the floor through a pit to where a fall from the top lands. */
function nextSpans(cells: readonly (readonly CellKind[])[], spans: readonly Span[], here: Span): Span[] {
  const next: Span[] = spans.filter(other => other !== here && reaches(cells, here, other))
  if (here.row === floorRowOf(cells)) {
    for (const gap of floorGaps(cells)) {
      if (gap.from === here.to + 1 || gap.to === here.from - 1) {
        const landing = landingFromTop(spans, gap.from, gap.to)
        if (landing && landing !== here && !next.includes(landing)) next.push(landing)
      }
    }
  }
  return next
}

/** Every span a bee reaches from the spans under `starts`, each with the span it came from. */
function reachFrom(cells: readonly (readonly CellKind[])[], spans: readonly Span[], starts: readonly GridPoint[]): Map<Span, Span | null> {
  const reached = new Map<Span, Span | null>()
  const queue: Span[] = []
  for (const start of starts) {
    const span = spanUnder(spans, start)
    if (span && !reached.has(span)) { reached.set(span, null); queue.push(span) }
  }
  while (queue.length) {
    const here = queue.shift()!
    for (const span of nextSpans(cells, spans, here)) {
      if (!reached.has(span)) { reached.set(span, here); queue.push(span) }
    }
  }
  return reached
}

/** Spans no bee can reach from its start. */
export function unreachableSpans(parsed: ParsedRound): Span[] {
  const spans = standableSpans(parsed.cells)
  const reached = reachFrom(parsed.cells, spans, parsed.starts)
  return spans.filter(span => !reached.has(span))
}

const sameSpan = (a: Span, b: Span): boolean => a.row === b.row && a.from === b.from && a.to === b.to

/** The spans a bee climbs from one span to another, both included, by the
 *  hops validateRound proves (the shortest such way); null when there is none. */
export function spanRoute(cells: readonly (readonly CellKind[])[], from: Span, to: Span): Span[] | null {
  const spans = standableSpans(cells)
  const start = spans.find(span => sameSpan(span, from))
  const goal = spans.find(span => sameSpan(span, to))
  if (!start || !goal) return null
  const cameFrom = new Map<Span, Span | null>([[start, null]])
  const queue: Span[] = [start]
  while (queue.length && !cameFrom.has(goal)) {
    const here = queue.shift()!
    for (const span of nextSpans(cells, spans, here)) {
      if (!cameFrom.has(span)) { cameFrom.set(span, here); queue.push(span) }
    }
  }
  if (!cameFrom.has(goal)) return null
  const route: Span[] = []
  for (let at: Span | null | undefined = goal; at; at = cameFrom.get(at)) route.unshift(at)
  return route
}

/** The launch that takes a bee from one span onto the next, as validateRound
 *  proves it: a jump or a bounce that climbs onto `to`, or (rows 0) the walk or
 *  drop that gets there (a fall through a pit included). null when no one hop does. */
export function hopOf(cells: readonly (readonly CellKind[])[], from: Span, to: Span): Launch | null {
  const launch = to.row < from.row ? launchesOf(cells, from).find(rise => climbs(cells, rise, to)) : undefined
  if (launch) return launch
  const spans = standableSpans(cells)
  const here = spans.find(span => sameSpan(span, from))
  if (!here) return null
  return nextSpans(cells, spans, here).some(span => sameSpan(span, to)) ? { ...from, rows: 0 } : null
}

/** The cells a bee's body can be in over the spans in `spans`: from where it
 *  stands to the top of a jump (JUMP_ROWS up, or TRAMPOLINE_ROWS over a
 *  trampoline, plus its own two rows and a little), in a span's columns and one
 *  past either end, up to the first solid block. Falls need no cells of their
 *  own for a flier: a fall runs through open air down to a span, and a flier
 *  that can get into it can follow it down to there. A spider only drops, so
 *  spiderCells adds a shot's reach and a fall through a pit. Each cell is keyed
 *  row * ROUND_COLUMNS + col. */
function beeCells(cells: readonly (readonly CellKind[])[], spans: readonly Span[]): Set<number> {
  const reach = new Set<number>()
  for (const launch of spans.flatMap(span => launchesOf(cells, span))) {
    for (let col = Math.max(1, launch.from - 1); col <= Math.min(ROUND_COLUMNS - 2, launch.to + 1); col++) {
      for (let row = launch.row - 1; row >= Math.max(0, launch.row - launch.rows - 3) && !isSolid(cells, col, row); row--) {
        reach.add(row * ROUND_COLUMNS + col)
      }
    }
  }
  return reach
}

/** The cells where a bee meets a spider, which only drops and so cannot come
 *  to a bee the way a flier can. Besides where a bee's body can be (`bee`):
 *  a shot's bubble is as tall as a bee, so from the end of a span it sweeps
 *  the rows the bee's body covers standing or jumping there, out to
 *  SHOT_REACH_COLUMNS past the end (a shot blown from a running jump off it),
 *  through air only (a ledge stops it as a solid block does). And a bee
 *  that walks or jumps off the floor into a pit can be over any column of the
 *  pit: it steers for as long as it falls, and it comes back in at the top
 *  still falling. So every column of the pit counts, from the bottom row up as
 *  high as a jump goes, and from the top row down to the first block a fall
 *  lands on. Like beeCells, this leans toward a bee getting there; a span
 *  that ends in a trampoline sweeps as high as a bounce goes. */
function spiderCells(cells: readonly (readonly CellKind[])[], spans: readonly Span[], bee: ReadonlySet<number>): Set<number> {
  const reach = new Set(bee)
  const pits = floorGaps(cells)
  const floor = floorRowOf(cells)
  for (const span of spans) {
    for (const step of [-1, 1]) {
      const edge = step < 0 ? span.from - 1 : span.to + 1
      const climb = cells[span.row][step < 0 ? span.from : span.to] === 'trampoline' ? TRAMPOLINE_ROWS : JUMP_ROWS
      for (let row = span.row - 1; row >= Math.max(0, span.row - climb - 3) && !isSolid(cells, edge, row); row--) {
        for (let col = edge + step; Math.abs(col - edge) < SHOT_REACH_COLUMNS && !isBlock(cells, col, row); col += step) {
          reach.add(row * ROUND_COLUMNS + col)
        }
      }
      const pit = span.row === floor ? pits.find(gap => (step < 0 ? gap.to : gap.from) === edge) : undefined
      if (!pit) continue
      for (let col = pit.from; col <= pit.to; col++) {
        for (let row = floor; row >= floor - JUMP_ROWS - 3 && !isSolid(cells, col, row); row--) {
          reach.add(row * ROUND_COLUMNS + col)
        }
        for (let row = 0; row < floor && !isBlock(cells, col, row); row++) {
          reach.add(row * ROUND_COLUMNS + col)
        }
      }
    }
  }
  return reach
}

/** Does the block of cells `columns` by `rows` whose top left is (col, row)
 *  take in a cell where a bee meets a pest (beeCells, or spiderCells for a spider)? */
function touchesBee(bee: ReadonlySet<number>, col: number, row: number, columns = 2, rows = 2): boolean {
  for (let down = 0; down < rows; down++) {
    for (let across = 0; across < columns; across++) if (bee.has((row + down) * ROUND_COLUMNS + col + across)) return true
  }
  return false
}

/** The column of the left edge of a pest's body where its marker puts it,
 *  and how many columns its body covers there: centred on the line after its
 *  marker's column, so a body three columns wide pokes into a fourth. */
function startColumnsOf(enemy: EnemyPlacement): { readonly left: number; readonly width: number } {
  const half = Math.ceil(pestCellsOf(enemy.kind).columns / 2)
  return { left: enemy.col + 1 - half, width: half * 2 }
}

/** Can a wasp, a moth or a giant hornet ever come where a bee can be? Every
 *  pest is more than a tile wide and tall (24 units to a tile's 16), so
 *  wherever it is, it overlaps at least a two-by-two block of cells; this
 *  floods those blocks from its start. Where its marker puts it, a pest is
 *  lined up with the rows and stays so while it flies level, so it slides
 *  sideways in the rows its body takes in there (pestCellsOf); once it rises
 *  or falls it needs the room of pestPassageOf, which for the giant hornet is
 *  a row more. A wasp bounces off every block, so it needs air; a moth, and
 *  the giant hornet that hunts like one, are stopped only by solid blocks. A
 *  wasp that starts across a ledge or a trampoline flies freely until it is
 *  clear of it, so it is let through them too. The flood takes in at least
 *  everywhere the pest can go, so it never shuts in a pest that can get out. */
function flierMeetsBee(cells: readonly (readonly CellKind[])[], enemy: EnemyPlacement, bee: ReadonlySet<number>): boolean {
  const body = pestCellsOf(enemy.kind)
  const passage = pestPassageOf(enemy.kind)
  const start = startColumnsOf(enemy)
  const top = enemy.row - body.rows + 1
  let startsAcrossBlock = false
  for (let row = top; row <= enemy.row; row++) {
    for (let col = start.left; col < start.left + start.width; col++) if (cells[row][col] !== 'air') startsAcrossBlock = true
  }
  const needsAir = enemy.kind === 'wasp' && !startsAcrossBlock
  const passable = (col: number, row: number): boolean => (needsAir ? cells[row][col] === 'air' : cells[row][col] !== 'solid')
  const fits = (col: number, row: number, columns: number, rows: number): boolean => {
    if (col < 0 || row < 0 || col + columns > ROUND_COLUMNS || row + rows > cells.length) return false
    for (let down = 0; down < rows; down++) {
      for (let across = 0; across < columns; across++) if (!passable(col + across, row + down)) return false
    }
    return true
  }
  const seen = new Set<number>()
  const queue: GridPoint[] = []
  const flood = (col: number, row: number): void => {
    const key = row * ROUND_COLUMNS + col
    if (seen.has(key) || !fits(col, row, passage.columns, passage.rows)) return
    seen.add(key)
    queue.push({ col, row })
  }
  // Level along its start's rows; from anywhere there it may rise or fall.
  for (const step of [-1, 1]) {
    for (let col = start.left; fits(col, top, body.columns, body.rows); col += step) {
      if (touchesBee(bee, col, top, body.columns, body.rows)) return true
      for (let row = top + body.rows - passage.rows; row <= top; row++) flood(col, row)
    }
  }
  while (queue.length) {
    const { col, row } = queue.shift()!
    if (touchesBee(bee, col, row, passage.columns, passage.rows)) return true
    for (const [nextCol, nextRow] of [[col - 1, row], [col + 1, row], [col, row - 1], [col, row + 1]]) flood(nextCol, nextRow)
  }
  return false
}

/** Can a spider ever come where a bee can meet it (spiderCells)? It does not
 *  fly: its silk hangs from the underside of the nearest block above its
 *  home, or from the top of the screen. It crawls along that underside, never
 *  into a solid block, and drops from its home or anywhere it crawls to until
 *  its feet land on a block, a ledge as well as a solid one. Its feet span
 *  more than a tile, so it is read as two-by-two blocks of cells, as in the
 *  flier flood. The engine's silk stops at ten tiles; this lets every drop
 *  run until it lands, so it leans toward a spider being free. */
function spiderMeetsBee(cells: readonly (readonly CellKind[])[], enemy: EnemyPlacement, bee: ReadonlySet<number>): boolean {
  let anchor = 0
  for (let row = enemy.row - 2; row >= 0 && !anchor; row--) {
    if (cells[row][enemy.col] !== 'air' || cells[row][enemy.col + 1] !== 'air') anchor = row + 1
  }
  const crawls = (col: number): boolean => col >= 0 && col + 1 < ROUND_COLUMNS
    && cells[anchor][col] !== 'solid' && cells[anchor][col + 1] !== 'solid'
    && cells[anchor + 1][col] !== 'solid' && cells[anchor + 1][col + 1] !== 'solid'
    && (anchor === 0 || cells[anchor - 1][col] !== 'air' || cells[anchor - 1][col + 1] !== 'air')
  const drops = (col: number, from: number): boolean => {
    for (let row = from; ; row++) {
      if (touchesBee(bee, col, row)) return true
      if (row + 2 >= cells.length || cells[row + 2][col] !== 'air' || cells[row + 2][col + 1] !== 'air') return false
    }
  }
  // Its home's body can take in a ledge, so the drop from home is its own.
  if (drops(enemy.col, enemy.row - 1)) return true
  for (const step of [-1, 1]) {
    for (let col = enemy.col; crawls(col); col += step) {
      if (drops(col, anchor)) return true
    }
  }
  return false
}

const within = (value: unknown, low: number, high: number): value is number =>
  Number.isInteger(value) && (value as number) >= low && (value as number) <= high

/** Everything wrong with a round, in words. An empty list means it plays.
 *  Reach is read with tap jumps (holding jump only adds to it) and bounces off
 *  trampolines with jump let go, in still air (a gust can be waited out). */
export function validateRound(definition: RoundDefinition): string[] {
  const problems: string[] = []
  const say = (text: string): void => { problems.push(`${definition?.id ?? 'round'}: ${text}`) }
  if (!definition || typeof definition !== 'object') return ['round: not a round definition']
  if (typeof definition.id !== 'string' || !SLUG.test(definition.id)) say('the id must be a lower-case slug like meadow-1')
  if (typeof definition.name !== 'string' || !definition.name.trim() || definition.name.length > 28) say('the name must be 1 to 28 characters')
  if (!WORLD_IDS.includes(definition.world)) say(`unknown world ${String(definition.world)}`)
  if (!ROUND_KINDS.includes(definition.kind)) say(`unknown kind ${String(definition.kind)}`)
  // The boss messages below speak for the wax moth; a boss round's own boss is named here.
  if (definition.bossKind !== undefined) {
    if (!BOSS_KINDS.includes(definition.bossKind)) say(`unknown boss ${String(definition.bossKind)}`)
    if (definition.kind !== 'boss') say('only a boss round names a boss')
  }
  const hold: unknown = definition.hold
  if (hold !== undefined) {
    if (typeof hold !== 'number' || !Number.isFinite(hold) || hold < 1 || hold > HOLD_RANGE_MAX) say(`hold must be 1 to ${HOLD_RANGE_MAX}`)
    if (definition.kind !== 'normal') say('only a normal round holds its pests longer')
  }
  const goal = GOAL_KINDS.find(kind => kind === definition.goal)
  if (definition.goal !== undefined && !goal) say(`unknown goal ${String(definition.goal)}`)
  const map = definition.map
  if (!Array.isArray(map) || map.length < ROUND_ROWS) { say(`the map needs ${ROUND_ROWS} rows`); return problems }
  if (map.length > MAX_ROUND_ROWS) { say(`the map needs at most ${MAX_ROUND_ROWS} rows`); return problems }
  const header = problems.length
  map.forEach((line, row) => {
    if (typeof line !== 'string' || line.length !== ROUND_COLUMNS) say(`row ${row} needs ${ROUND_COLUMNS} characters`)
    else if (!LEGEND.test(line)) say(`row ${row} has a character outside the legend`)
  })
  // Only a map parseRound cannot read, or a kind the rules below cannot judge,
  // stops here: a bad id, name or world must not hide the rest.
  if (problems.length > header || !ROUND_KINDS.includes(definition.kind)) return problems

  const rows = map.length
  const floor = rows - 1
  // A tall round stacks screens of the garden for the bees to climb.
  const tall = rows > ROUND_ROWS
  if (tall && definition.kind !== 'normal') say(`only a normal round may be taller than ${ROUND_ROWS} rows`)

  map.forEach((line, row) => {
    if (line[0] !== '#' || line[ROUND_COLUMNS - 1] !== '#') say(`row ${row} must start and end with a wall (#)`)
  })
  if (/[#=^]/.test(map[0].slice(1, ROUND_COLUMNS - 1))) say('the top row must be open air between the walls')
  if (/[^#=.]/.test(map[floor])) say('the floor row holds only #, = and . (pits)')
  else if (tall && /[^#]/.test(map[floor])) say('the floor of a tall round is solid (#) from wall to wall: it has no pits')

  const parsed = parseRound(definition)
  const cells = parsed.cells
  for (const gap of floorGaps(cells)) {
    if (gap.to - gap.from + 1 < 2) say(`the pit at column ${gap.from} is narrower than two tiles`)
    let landing = false
    for (let row = 1; row < floor && !landing; row++) {
      for (let col = gap.from; col <= gap.to; col++) if (cells[row][col] !== 'air') landing = true
    }
    if (!landing) say(`the pit at column ${gap.from} has nothing above it to land on, so a fall never ends`)
  }

  const count = (pattern: RegExp): number => map.join('').match(pattern)?.length ?? 0
  if (count(/1/g) !== 1) say('the map needs exactly one 1 (the yellow bee)')
  if (count(/2/g) > 1) say('the map has more than one 2 (the blue bee)')

  const footprintClear = (point: GridPoint, width: number, height: number): boolean => {
    for (let col = point.col; col < point.col + width; col++) {
      for (let row = point.row - height + 1; row <= point.row; row++) {
        if (col < 1 || col > ROUND_COLUMNS - 2 || row < 0 || isSolid(cells, col, row)) return false
      }
    }
    return true
  }
  const standing = (point: GridPoint): boolean => isBlock(cells, point.col, point.row + 1) || isBlock(cells, point.col + 1, point.row + 1)
  // Either foot on a trampoline bounces, so nothing can start there.
  const onTrampoline = (point: GridPoint): boolean =>
    cells[point.row + 1]?.[point.col] === 'trampoline' || cells[point.row + 1]?.[point.col + 1] === 'trampoline'
  const markerRow = (point: GridPoint): boolean => point.row >= 1 && point.row <= floor - 1

  parsed.starts.forEach((start, slot) => {
    const who = slot === 0 ? 'the yellow bee' : 'the blue bee'
    if (!markerRow(start) || !footprintClear(start, 2, 2)) say(`${who} starts inside a block or off the screen`)
    else if (!standing(start)) say(`${who} must start standing on a block`)
    else if (onTrampoline(start)) say(`${who} must not start on a trampoline, where nothing rests`)
    else if (tall && start.row < rows - ROUND_ROWS) say(`${who} must start on the bottom screen of a tall round`)
  })

  cells.forEach((line, row) => line.forEach((cell, col) => {
    if (cell === 'trampoline' && (row < 2 || cells[row - 1][col] !== 'air' || cells[row - 2][col] !== 'air')) {
      say(`the trampoline at column ${col}, row ${row} needs two rows of air above it to bounce into`)
    }
  }))

  const enemyCount = parsed.enemies.length
  if (definition.kind === 'normal' && (enemyCount < 1 || enemyCount > 10)) say(`a normal round holds 1 to 10 pests, not ${enemyCount}`)
  if (definition.kind !== 'normal' && enemyCount > 0) say(`a ${definition.kind} round holds no pests`)
  // A '*' is a honey drop in a bonus room and a gem in a gem room.
  const treatName = definition.kind === 'gem' ? 'gem' : 'honey drop'
  if (definition.kind === 'bonus' && parsed.treats.length < 8) say('a bonus room holds at least eight honey drops (*)')
  if (definition.kind === 'gem' && parsed.treats.length < 8) say('a gem room holds at least eight gems (*)')
  // Elsewhere a '*' is the round's charm (§1.190): one, and only in a normal round.
  const stars = count(/\*/g)
  if (definition.kind === 'normal' && stars > 1) say(`a round holds at most one charm (*), not ${stars}`)
  if (!isTreatRoom(definition.kind) && definition.kind !== 'normal' && stars > 0) say('honey drops and gems (*) belong in bonus and gem rooms only')
  if (definition.kind === 'boss' && (count(/@/g) !== 1)) say('the final round needs exactly one @ (the boss)')
  if (definition.kind !== 'boss' && count(/@/g) > 0) say('only the final round holds the boss (@)')

  // A goal climb: a tall normal round whose only way out is its hive door.
  const screens = Math.ceil(rows / ROUND_ROWS)
  const climbing = goal !== undefined && tall && definition.kind === 'normal'
  if (goal !== undefined && !climbing) say('only a tall normal round has a goal')
  const climb = climbing ? parsed.climb : null
  let goalWhole = climbing
  if (climbing) {
    const markersIn = (character: string): GridPoint[] => map.flatMap((line, row) =>
      [...line].flatMap((cell, col) => (cell === character ? [{ col, row }] : [])))
    const doors = markersIn('D')
    if (doors.length !== 1 || bandOfRow(doors[0].row) !== 0) { say('a goal climb needs one hive door (D), in its top screen'); goalWhole = false }
    const keyCount = markersIn('+').length
    if (goal === 'keys' && (keyCount < CLIMB_KEYS_MIN || keyCount > CLIMB_KEYS_MOST)) {
      say(`a keys climb needs ${CLIMB_KEYS_MIN} to ${CLIMB_KEYS_MOST} pollen keys (+)`)
      goalWhole = false
    }
    if (goal === 'levers') {
      const gateBands = new Set(markersIn('%').map(point => bandOfRow(point.row)))
      const leverBands = new Set(markersIn('!').map(point => bandOfRow(point.row)))
      if (!gateBands.size || [...gateBands].some(band => !leverBands.has(band))) {
        say('a levers climb needs a wax gate (%), and a lever (!) in every screen with a gate')
        goalWhole = false
      }
    }
    const jars = markersIn('J')
    if (goal === 'carry' && (jars.length !== 1 || bandOfRow(jars[0].row) !== screens - 1)) {
      say('a carry climb needs one royal jelly (J), in its bottom screen')
      goalWhole = false
    }
  }
  for (const { marker, goal: belongs } of GOAL_MARKERS) {
    if (map.some(line => line.includes(marker)) && goal !== belongs) say(`${marker} belongs only in a ${belongs} climb`)
  }
  if (goal === undefined && map.some(line => line.includes('D'))) say('D belongs only in a goal climb')

  // A goal cell is reached when it stands on a span a bee reaches from a start.
  // A levers climb is read to a fixed point: its gates start closed, every
  // lever reached opens its own screen's gates, and the bees reach again until
  // nothing new is reached. Every reach check after this one reads the round
  // with the gates the fixed point opened (a round with no gates, as it is).
  let reachCells: readonly (readonly CellKind[])[] = cells
  if (climb && goalWhole) {
    const gateKeys = new Set(climb.gates.map(gate => gate.row * ROUND_COLUMNS + gate.col))
    const reachIn = (now: readonly (readonly CellKind[])[]): ((point: GridPoint) => boolean) => {
      const spansNow = standableSpans(now)
      const reached = reachFrom(now, spansNow, parsed.starts)
      return point => {
        const span = spanUnder(spansNow, point)
        return span !== undefined && reached.has(span)
      }
    }
    let isReached = reachIn(reachCells)
    if (climb.goal === 'levers') {
      const openBands = new Set<number>()
      for (let more = true; more;) {
        const before = openBands.size
        for (const lever of climb.levers) if (isReached(lever)) openBands.add(bandOfRow(lever.row))
        more = openBands.size > before
        if (!more) break
        reachCells = cells.map((line, row) => (openBands.has(bandOfRow(row))
          ? line.map((cell, col) => (gateKeys.has(row * ROUND_COLUMNS + col) ? 'air' : cell))
          : line))
        isReached = reachIn(reachCells)
      }
      for (const lever of climb.levers) {
        if (!isReached(lever)) say(`the lever at row ${lever.row}, column ${lever.col} cannot be reached before its gates open`)
      }
    }
    if (climb.goal === 'keys') {
      for (const key of climb.keys) if (!isReached(key)) say(`the pollen key at row ${key.row}, column ${key.col} cannot be reached`)
    }
    if (climb.goal === 'carry' && climb.jar && !isReached(climb.jar)) say('the royal jelly cannot be reached')
    if (!isReached(climb.door)) say('the hive door cannot be reached')
  }

  const spans = standableSpans(reachCells)
  const reachedSpans = reachFrom(reachCells, spans, parsed.starts)
  const unreachable = new Set(spans.filter(span => !reachedSpans.has(span)))
  const reachable = spans.filter(span => !unreachable.has(span))
  // Everywhere a bee can rise from: a jump off any span it reaches, a bounce off any trampoline in one.
  const launches = reachable.flatMap(span => launchesOf(reachCells, span))
  let bee: Set<number> | undefined
  let spider: Set<number> | undefined
  for (const enemy of parsed.enemies) {
    const where = `${enemy.kind.replace(/-/g, ' ')} at column ${enemy.col}, row ${enemy.row}`
    const body = startColumnsOf(enemy)
    if (!markerRow(enemy) || !footprintClear({ col: body.left, row: enemy.row }, body.width, pestCellsOf(enemy.kind).rows)) {
      say(`the ${where} sits inside a block or off the screen`)
      continue
    }
    if (GROUND_ENEMIES.includes(enemy.kind)) {
      if (!standing(enemy)) { say(`the ${where} must stand on a block`); continue }
      if (onTrampoline(enemy)) { say(`the ${where} must not start on a trampoline, where nothing rests`); continue }
      const span = spanUnder(spans, enemy)
      if (span && unreachable.has(span)) say(`the ${where} stands where no bee can reach`)
    } else {
      bee ??= beeCells(reachCells, reachable)
      const meets = enemy.kind === 'spider'
        ? spiderMeetsBee(reachCells, enemy, spider ??= spiderCells(reachCells, reachable, bee))
        : flierMeetsBee(reachCells, enemy, bee)
      if (!meets) say(`the ${where} is shut in where no bee can reach`)
    }
  }
  for (const treat of parsed.treats) {
    const where = `${treatName} at column ${treat.col}, row ${treat.row}`
    if (isBlock(cells, treat.col, treat.row)) { say(`the ${where} is inside a block`); continue }
    const near = launches.some(launch => launch.row > treat.row && launch.row - treat.row <= launch.rows + 1
      && treat.col >= launch.from - 3 && treat.col <= launch.to + 3)
    if (!near) say(`the ${where} is out of every bee's reach`)
  }
  if (parsed.boss) {
    const corner = { col: parsed.boss.col - 1, row: parsed.boss.row + 2 }
    if (!footprintClear(corner, 4, 4)) say('the boss needs a clear four-by-four space around its @')
  }


  // The bubbles at a gathering point can be popped from a launch close enough below it.
  const poppable = (point: GridPoint): boolean => launches.some(launch => launch.row > point.row
    && launch.row - point.row <= launch.rows + GATHER_REACH_ROWS - JUMP_ROWS
    && point.col >= launch.from - 4 && point.col <= launch.to + 4)
  const gather = definition.gather
  if (!gather || !within(gather.col, 1, ROUND_COLUMNS - 2) || !within(gather.row, 1, GATHER_LOWEST_ROW)) {
    say(`the gathering point must sit in columns 1-${ROUND_COLUMNS - 2}, rows 1-${GATHER_LOWEST_ROW}`)
  } else if (cells[gather.row][gather.col] !== 'air') say('the gathering point must be in air')
  else if (!poppable(gather)) say('the gathering point must be within a jump of somewhere a bee can stand, so its bubbles can be popped')

  // A tall round gathers screen by screen: a floating bubble goes to the point
  // of the screen it is in, near that screen's top. The top screen's is `gather`.
  // The last screen must reach far enough down for its point to sit above the floor.
  const whole = (screens - 1) * ROUND_ROWS
  const fewest = whole + GATHER_BAND_TOP_ROW + 2
  if (tall && rows < fewest) {
    say(`a ${rows}-row map leaves its last screen no room for a gathering point above the floor: give it ${whole} rows, or ${fewest} or more`)
  }
  const gathers: unknown = definition.gathers
  if (gathers === undefined) {
    if (tall) say('a tall round needs gathers: a gathering point for each screen, top first')
  } else if (!Array.isArray(gathers) || gathers.length !== screens) {
    say(`gathers holds a gathering point for each screen, top first: ${screens} for this map`)
  } else {
    const points = gathers as readonly (GridPoint | null | undefined)[]
    if (points[0]?.col !== gather?.col || points[0]?.row !== gather?.row) say('the first of gathers must be the gathering point (gather)')
    points.forEach((point, screen) => {
      if (screen === 0) return
      const which = `the gathering point of screen ${screen + 1}`
      const highest = screen * ROUND_ROWS + GATHER_BAND_TOP_ROW
      const lowest = Math.min(screen * ROUND_ROWS + GATHER_LOWEST_ROW, floor - 1)
      // A screen with no room was named above.
      if (highest > lowest) return
      if (!point || !within(point.col, 1, ROUND_COLUMNS - 2) || !within(point.row, highest, lowest)) {
        say(`${which} must sit in columns 1-${ROUND_COLUMNS - 2}, rows ${highest}-${lowest}`)
      } else if (cells[point.row][point.col] !== 'air') say(`${which} must be in air`)
      else if (!poppable(point)) say(`${which} must be within a jump of somewhere a bee can stand, so its bubbles can be popped`)
    })
  }

  for (const stream of definition.streams ?? []) {
    if (!STREAM_DIRECTIONS.includes(stream.direction)) say(`a stream has an unknown direction ${String(stream.direction)}`)
    if (!within(stream.col, 1, ROUND_COLUMNS - 2) || !within(stream.row, 0, floor - 1)
      || !within(stream.width, 1, ROUND_COLUMNS - 2) || !within(stream.height, 1, floor)
      || stream.col + stream.width > ROUND_COLUMNS - 1 || stream.row + stream.height > floor) {
      say('a stream must lie inside the walls, above the floor')
    }
  }
  if (definition.special !== undefined && !specialKindOf(definition.special)) say(`unknown special ${String(definition.special)}`)
  const hurry = definition.hurry
  if (hurry !== undefined && !(Number.isFinite(hurry) && hurry >= 10 && hurry <= 120)) say('hurry must be 10 to 120 seconds')
  // Working the hurry out from the pests gives one screen's worth of time. A
  // goal climb works its own out from its screens, so it may leave hurry out.
  else if (tall && !climbing && !(hurry !== undefined && hurry >= 60)) say('a tall round needs a hurry of 60 to 120 seconds')
  if (definition.weather !== undefined && !WEATHER_KINDS.includes(definition.weather)) say(`unknown weather ${String(definition.weather)}`)
  return problems
}
