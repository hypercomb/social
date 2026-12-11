// games/solomon/rooms/validate-room.ts
//
// The structural check every authored room passes before anything plays it:
// pure, fast, and blind to timing. It says what is wrong in words, one line
// per problem; an empty list means the room is well formed. It cannot say a
// room can be cleared: that is the solver's proof. Rule 10 is the cheap
// necessary half of it (the start is not sealed away from the key and door).
// Rules 13 to 18 are the Tower's own, held to a room's role.

import {
  BOSS_WORDS, BRICK, CRACKED, DANGER_WORDS, EMPTY, ENEMY_KINDS, ITEM_KINDS, MIRROR_KINDS, WALL, sanitizeLevel,
  type Cell, type DangerWord, type EnemyKind, type LevelDef, type RoomRole, type TowerMarks,
} from './room-format.js'
import type { TowerRoom } from './tower-format.js'

/** A Tower room's width and height in cells. */
export const TOWER_ROOM_COLS = 16
export const TOWER_ROOM_ROWS = 12
/** No walker may start within this many columns of the hero's start... */
export const START_SAFE_COLS = 3
/** ...and this many rows. */
export const START_SAFE_ROWS = 2

/** The foes that walk the floor: they start on solid ground and never beside the hero. */
const WALKERS: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['goblin', 'gargoil', 'dragon', 'saramandor'])

export interface ValidateOptions {
  /** A Tower room: 16 × 12 with a border of permanent stone. */
  readonly tower?: boolean
  /** A pool room: it must hide at least one secret or deep find. */
  readonly needsFind?: boolean
  /** How many keys the room holds (one unless said; a landing and the vault hold none). */
  readonly keys?: number
  /** A boss room: its key and its Keeper wait hidden in open cells until the boss is down. */
  readonly waitsForBoss?: boolean
}

const solid = (tile: number | undefined): boolean => tile === WALL || tile === BRICK || tile === CRACKED
const at = (cell: Cell): string => `${cell.col},${cell.row}`

/** What a stored room keeps: the fields the strict reader carries, in one
 *  comparable form. The labyrinth's own `interconnected`, a cavern's `pits`
 *  and the Tower's `tower` block are not part of a stored room. */
function storedShape(level: LevelDef): string {
  return JSON.stringify([
    level.name.slice(0, 80), level.cols, level.rows, level.tiles, at(level.player), at(level.door),
    level.enemies.map(e => [e.col, e.row, e.kind ?? 'goblin', e.dir === -1 ? -1 : 1]),
    level.items.map(i => [i.col, i.row, i.kind, !!i.hidden || !!i.secret, !!i.secret, !!i.secret && !!i.deep,
      i.value ?? null, i.gives ?? null, i.needs ?? null]),
    level.mirrors.map(m => [m.col, m.row, m.kind ?? 'demonhead']),
    level.theme ?? null, level.lifeStart ?? null,
  ])
}

/** Every problem with a room, in words; empty when it is well formed. */
export function validateRoom(level: LevelDef, options: ValidateOptions = {}): string[] {
  const problems: string[] = []
  const { cols, rows } = level
  const inside = (cell: Cell): boolean => cell.col >= 0 && cell.row >= 0 && cell.col < cols && cell.row < rows
  const onBorder = (cell: Cell): boolean => cell.col === 0 || cell.row === 0 || cell.col === cols - 1 || cell.row === rows - 1
  const tile = (col: number, row: number): number | undefined =>
    col >= 0 && row >= 0 && col < cols && row < rows ? level.tiles[row * cols + col] : undefined
  const tileOf = (cell: Cell): number | undefined => tile(cell.col, cell.row)

  // 1. Exactly one key (or the count the room is told to hold).
  const keys = level.items.filter(i => i.kind === 'key')
  const keysWanted = options.keys ?? 1
  if (keys.length !== keysWanted) problems.push(`rule 1: the room has ${keys.length} keys, not ${keysWanted === 1 ? 'one' : keysWanted}`)

  // 2. The start and the door are empty cells inside the border.
  for (const [what, cell] of [['start', level.player], ['door', level.door]] as const) {
    if (!inside(cell)) problems.push(`rule 2: the ${what} at ${at(cell)} is outside the room`)
    else if (onBorder(cell)) problems.push(`rule 2: the ${what} at ${at(cell)} is on the border`)
    else if (tileOf(cell) !== EMPTY) problems.push(`rule 2: the ${what} at ${at(cell)} is not an empty cell`)
  }

  // 3. No walker starts beside the hero.
  for (const e of level.enemies) {
    const kind = e.kind ?? 'goblin'
    if (WALKERS.has(kind) && Math.abs(e.col - level.player.col) <= START_SAFE_COLS
      && Math.abs(e.row - level.player.row) <= START_SAFE_ROWS) {
      problems.push(`rule 3: a ${kind} at ${at(e)} starts within ${START_SAFE_COLS} columns and ${START_SAFE_ROWS} rows of the start`)
    }
  }

  for (const item of level.items) {
    if (!inside(item)) { problems.push(`rule 4: the ${item.kind} at ${at(item)} is outside the room`); continue }
    const here = tileOf(item)
    // 4. A visible item sits in an empty cell.
    if (!item.hidden && !item.secret && item.kind !== 'barrier' && here !== EMPTY) {
      problems.push(`rule 4: the ${item.kind} at ${at(item)} is visible but sits in stone`)
    }
    // 5. A hidden item that is not a secret is sealed in a brick (a boss
    //    room's key and Keeper wait in the open until the boss is down).
    const waits = options.waitsForBoss && (item.kind === 'key' || item.kind === 'princess') && here === EMPTY
    if (item.hidden && !item.secret && here !== BRICK && !waits) {
      problems.push(`rule 5: the hidden ${item.kind} at ${at(item)} is not sealed in a brick`)
    }
    // 6. A secret sits in an empty cell.
    if (item.secret && here !== EMPTY) problems.push(`rule 6: the secret ${item.kind} at ${at(item)} is not in an empty cell`)
  }

  // 7. A foe starts in an empty cell; a walker starts on solid ground.
  for (const e of level.enemies) {
    const kind = e.kind ?? 'goblin'
    if (!inside(e)) { problems.push(`rule 7: the ${kind} at ${at(e)} is outside the room`); continue }
    if (tileOf(e) !== EMPTY) problems.push(`rule 7: the ${kind} at ${at(e)} starts inside stone`)
    else if (WALKERS.has(kind) && !solid(tile(e.col, e.row + 1))) problems.push(`rule 7: the ${kind} at ${at(e)} has no ground under it`)
  }

  // 8. A rift sits in permanent stone or on the border. In a Tower room an
  //    echo rift is a crack in permanent stone, and a hare warren is a hole
  //    in the floor: an open cell inside the border with stone under it, so
  //    a hare steps out onto ground and a laid stone can seal it.
  for (const m of level.mirrors) {
    const kind = m.kind ?? 'demonhead'
    if (options.tower && kind === 'saramandor') {
      const hole = inside(m) && !onBorder(m) && tileOf(m) === EMPTY && solid(tile(m.col, m.row + 1))
      if (!hole) problems.push(`rule 8: the ${kind} warren at ${at(m)} is not an open cell on stone inside the border`)
    } else if (options.tower ? !inside(m) || tileOf(m) !== WALL : !inside(m) || (tileOf(m) !== WALL && !onBorder(m))) {
      problems.push(`rule 8: the ${kind} rift at ${at(m)} is not in permanent stone${options.tower ? '' : ' or on the border'}`)
    }
  }

  // 9. Every word is known, and the strict reader keeps the room unchanged.
  for (const e of level.enemies) if (e.kind && !ENEMY_KINDS.has(e.kind)) problems.push(`rule 9: unknown foe word "${e.kind}"`)
  for (const i of level.items) if (!ITEM_KINDS.has(i.kind)) problems.push(`rule 9: unknown item word "${i.kind}"`)
  for (const m of level.mirrors) if (m.kind && !MIRROR_KINDS.has(m.kind)) problems.push(`rule 9: unknown rift word "${m.kind}"`)
  const tower = level.tower
  if (tower && tower.danger !== 'none' && !(DANGER_WORDS as readonly string[]).includes(tower.danger)) problems.push(`rule 9: unknown danger word "${tower.danger}"`)
  if (tower?.boss && !(BOSS_WORDS as readonly string[]).includes(tower.boss.word)) problems.push(`rule 9: unknown boss word "${tower.boss.word}"`)
  const reread = sanitizeLevel(JSON.parse(JSON.stringify(level)))
  if (!reread) problems.push('rule 9: the strict reader refuses the room')
  else if (storedShape(reread) !== storedShape(level)) problems.push('rule 9: the strict reader changes the room')

  // 10. The start is not sealed away: every cell but permanent stone is open
  //     (a brick can be lifted), and the key and the door are among them.
  if (inside(level.player)) {
    const open = new Uint8Array(cols * rows)
    const queue: Cell[] = [level.player]
    open[level.player.row * cols + level.player.col] = 1
    while (queue.length) {
      const cell = queue.pop()!
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const col = cell.col + dc, row = cell.row + dr
        const t = tile(col, row)
        if (t === undefined || t === WALL || open[row * cols + col]) continue
        open[row * cols + col] = 1
        queue.push({ col, row })
      }
    }
    const reaches = (cell: Cell): boolean => inside(cell) && open[cell.row * cols + cell.col] === 1
    for (const key of keys) if (!reaches(key)) problems.push(`rule 10: the key at ${at(key)} is sealed away from the start`)
    if (!reaches(level.door)) problems.push(`rule 10: the door at ${at(level.door)} is sealed away from the start`)
  }

  // 11. A Tower room is 16 × 12 with a border of permanent stone.
  if (options.tower) {
    if (cols !== TOWER_ROOM_COLS || rows !== TOWER_ROOM_ROWS) {
      problems.push(`rule 11: a Tower room is ${TOWER_ROOM_COLS} by ${TOWER_ROOM_ROWS}, not ${cols} by ${rows}`)
    } else {
      for (let col = 0; col < cols; col++) for (let row = 0; row < rows; row++) {
        if (onBorder({ col, row }) && tile(col, row) !== WALL) problems.push(`rule 11: the border cell ${col},${row} is not permanent stone`)
      }
    }
  }

  // 12. A pool room hides at least one secret or deep find.
  if (options.needsFind && !level.items.some(i => i.secret || i.deep)) {
    problems.push('rule 12: a pool room needs at least one secret or deep find')
  }
  return problems
}

// ── the Tower's own rules ────────────────────────────────────────────────

/** A vault declares exactly this many glint spots ... */
export const VAULT_GLINT_SPOTS = 16
/** ... and each climb lights this many of them (the draw picks which). */
export const VAULT_SPOTS_LIT = 10
/** A vault holds this many purses, at the least and at the most. */
export const VAULT_PURSES_MIN = 2
export const VAULT_PURSES_MAX = 3
/** A room other than the vault holds at most this many glints: a rare find. */
export const ROOM_GLINTS_MAX = 1
/** A landing has this many plinths. */
export const LANDING_PLINTHS = 3

/** The marks each role may carry, and how many: [least, most]. A mark not
 *  named for a role must be absent from it. */
type MarkCount = readonly [least: number, most: number]
const NONE: MarkCount = [0, 0]
const ROLE_MARKS: Readonly<Record<RoomRole, Partial<Record<keyof TowerMarks, MarkCount>>>> = {
  opener: { glints: [0, ROOM_GLINTS_MAX] },
  showcase: { glints: [0, ROOM_GLINTS_MAX] },
  pool: { glints: [0, ROOM_GLINTS_MAX], keepsake: [1, 1], vaultDoor: [1, 1] },
  boss: { boss: [1, 1], keySpawn: [1, 1], stands: [1, Infinity] },
  landing: { trader: [1, 1], plinths: [LANDING_PLINTHS, LANDING_PLINTHS], lectern: [1, 1], exit: [1, 1] },
  vault: { glints: [VAULT_GLINT_SPOTS, VAULT_GLINT_SPOTS], vaultExit: [1, 1] },
}
/** The marks a danger brings, by danger: only that danger may carry them. */
const DANGER_MARKS: Readonly<Partial<Record<DangerWord, keyof TowerMarks>>> = {
  roots: 'rootBuds', crumble: 'crumble', dark: 'sconces', draught: 'draughts',
}
/** The dangers that cannot run without their marks. */
const DANGER_NEEDS_MARKS: ReadonlySet<DangerWord> = new Set<DangerWord>(['roots', 'crumble'])
/** The marks Wren must be able to stand at. */
const REST_MARKS: readonly (keyof TowerMarks)[] = ['stands', 'plinths', 'trader', 'lectern', 'exit', 'vaultExit']
const MARK_WORDS: Readonly<Record<keyof TowerMarks, string>> = {
  rootBuds: 'root-bud', crumble: 'crumble', sconces: 'sconce', draughts: 'draught', vaultDoor: 'vault-door',
  vaultExit: 'vault-exit', keepsake: 'keepsake', glints: 'glint', trader: 'trader', plinths: 'plinth',
  lectern: 'lectern', exit: 'exit', boss: 'boss', keySpawn: 'key-spawn', stands: 'stand',
}

const cellsOf = (mark: Cell | Cell[] | null): Cell[] => (mark === null ? [] : Array.isArray(mark) ? mark : [mark])

/** Every problem with a Tower room, in words: the rules every room keeps
 *  (1 to 12, held to its role), then the Tower's own (13 to 18). */
export function validateTowerRoom(room: TowerRoom): string[] {
  const level = room.level
  const tower = level.tower
  if (!tower) return ['rule 13: a Tower room carries its tower words']
  const role = room.role
  const problems = validateRoom(level, {
    tower: true,
    needsFind: role === 'pool',
    keys: role === 'landing' || role === 'vault' ? 0 : 1,
    waitsForBoss: role === 'boss',
  })
  const { cols, rows } = level
  const tile = (col: number, row: number): number | undefined =>
    col >= 0 && row >= 0 && col < cols && row < rows ? level.tiles[row * cols + col] : undefined
  const interior = (cell: Cell): boolean => cell.col > 0 && cell.row > 0 && cell.col < cols - 1 && cell.row < rows - 1
  /** A cell Wren can rest in: open, inside the border, with stone under it. */
  const rest = (cell: Cell): boolean => interior(cell) && tile(cell.col, cell.row) === EMPTY && solid(tile(cell.col, cell.row + 1))

  // 13. What the role carries, and nothing it does not.
  const allowed = ROLE_MARKS[role]
  for (const key of Object.keys(MARK_WORDS) as (keyof TowerMarks)[]) {
    if (DANGER_MARKS[tower.danger as DangerWord] === key) continue
    const count = cellsOf(tower.marks[key] as Cell | Cell[] | null).length
    const [least, most] = allowed[key] ?? (Object.values(DANGER_MARKS).includes(key) ? [0, Infinity] : NONE)
    if (count < least || count > most) {
      const want = least === most ? `${least}` : most === Infinity ? `at least ${least}` : `${least} to ${most}`
      problems.push(`rule 13: a ${role} room has ${want} ${MARK_WORDS[key]} marks, not ${count}`)
    }
  }
  if (role === 'boss' && !tower.boss) problems.push('rule 13: a boss room names its boss')
  if (role !== 'boss' && tower.boss) problems.push(`rule 13: a ${role} room has no boss`)
  if (role === 'showcase' && tower.danger === 'none') problems.push("rule 13: a showcase room shows its world's danger")
  if ((role === 'landing' || role === 'vault') && tower.danger !== 'none') problems.push(`rule 13: a ${role} room has no danger`)
  if ((role === 'landing' || role === 'vault') && (level.enemies.length || level.mirrors.length)) problems.push(`rule 13: a ${role} room has no foes and no rifts`)
  if (role === 'vault') {
    const purses = level.items.filter(item => item.kind === 'treasure').length
    if (purses < VAULT_PURSES_MIN || purses > VAULT_PURSES_MAX) problems.push(`rule 13: a vault room has ${VAULT_PURSES_MIN} to ${VAULT_PURSES_MAX} purses, not ${purses}`)
  }
  if (role === 'boss' && level.items.some(item => item.kind === 'key' && !item.hidden))problems.push('rule 13: a boss room shows no key: it appears at the key-spawn when the boss is down')

  // 14. The danger's own marks belong to that danger, and a danger that
  //     works through its marks has some.
  for (const [danger, key] of Object.entries(DANGER_MARKS) as [DangerWord, keyof TowerMarks][]) {
    const count = cellsOf(tower.marks[key] as Cell | Cell[] | null).length
    if (count && tower.danger !== danger) problems.push(`rule 14: ${MARK_WORDS[key]} marks belong to a ${danger} room, not a ${tower.danger} one`)
    if (!count && tower.danger === danger && DANGER_NEEDS_MARKS.has(danger)) problems.push(`rule 14: a ${danger} room needs at least one ${MARK_WORDS[key]} mark`)
  }
  for (const cell of tower.marks.rootBuds) if (tile(cell.col, cell.row) !== BRICK) problems.push(`rule 14: the root bud at ${at(cell)} is not a brick`)
  for (const cell of tower.marks.crumble) if (tile(cell.col, cell.row) !== BRICK) problems.push(`rule 14: the crumbling stone at ${at(cell)} is not a brick`)

  // 15. The vault door is permanent stone beside a cell Wren can rest in, so
  //     a cast can reach it from where she stands, crouches or rises.
  const door = tower.marks.vaultDoor
  if (door) {
    const corner = (door.col === 0 || door.col === cols - 1) && (door.row === 0 || door.row === rows - 1)
    const besideRest = [-1, 1].some(side => [-1, 0, 1].some(lift => rest({ col: door.col + side, row: door.row + lift })))
    if (tile(door.col, door.row) !== WALL) problems.push(`rule 15: the vault door at ${at(door)} is not permanent stone`)
    else if (corner) problems.push(`rule 15: the vault door at ${at(door)} is in a corner`)
    else if (!besideRest) problems.push(`rule 15: the vault door at ${at(door)} has no cell beside it where Wren can stand to cast`)
  }

  // 16. Wren can stand at every stand, plinth, trader, lectern, exit and vault exit.
  for (const key of REST_MARKS) {
    for (const cell of cellsOf(tower.marks[key] as Cell | Cell[] | null)) {
      if (!rest(cell)) problems.push(`rule 16: the ${MARK_WORDS[key]} at ${at(cell)} is not a cell Wren can stand in`)
    }
  }

  // 17. Every other mark lies inside the border, in an open cell.
  for (const key of ['sconces', 'draughts', 'glints', 'boss', 'keySpawn', 'keepsake'] as const) {
    for (const cell of cellsOf(tower.marks[key] as Cell | Cell[] | null)) {
      if (!interior(cell) || tile(cell.col, cell.row) !== EMPTY) problems.push(`rule 17: the ${MARK_WORDS[key]} at ${at(cell)} is not an open cell inside the border`)
    }
  }
  const keepsake = tower.marks.keepsake
  if (keepsake && !level.items.some(item => item.col === keepsake.col && item.row === keepsake.row && item.deep)) {
    problems.push(`rule 17: the keepsake slot at ${at(keepsake)} is not a deep find`)
  }

  // 18. Water rises inside the room, from its start row up to its top row.
  if (tower.water && (tower.water.top < 1 || tower.water.start > rows - 1 || tower.water.top > tower.water.start)) {
    problems.push(`rule 18: the water runs from row ${tower.water.start} up to row ${tower.water.top}, outside the room`)
  }
  return problems
}
