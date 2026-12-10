// games/solomon/rooms/validate-room.ts
//
// The structural check every authored room passes before anything plays it:
// pure, fast, and blind to timing. It says what is wrong in words, one line
// per problem; an empty list means the room is well formed. It cannot say a
// room can be cleared: that is the solver's proof. Rule 10 is the cheap
// necessary half of it (the start is not sealed away from the key and door).

import {
  BRICK, CRACKED, EMPTY, ENEMY_KINDS, ITEM_KINDS, MIRROR_KINDS, WALL, sanitizeLevel,
  type Cell, type EnemyKind, type LevelDef,
} from './room-format.js'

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

  // 1. Exactly one key.
  const keys = level.items.filter(i => i.kind === 'key')
  if (keys.length !== 1) problems.push(`rule 1: the room has ${keys.length} keys, not one`)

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
    // 5. A hidden item that is not a secret is sealed in a brick.
    if (item.hidden && !item.secret && here !== BRICK) {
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

  // 8. A rift sits in permanent stone or on the border.
  for (const m of level.mirrors) {
    if (!inside(m) || (tileOf(m) !== WALL && !onBorder(m))) {
      problems.push(`rule 8: the ${m.kind ?? 'demonhead'} rift at ${at(m)} is not in permanent stone or on the border`)
    }
  }

  // 9. Every word is known, and the strict reader keeps the room unchanged.
  for (const e of level.enemies) if (e.kind && !ENEMY_KINDS.has(e.kind)) problems.push(`rule 9: unknown foe word "${e.kind}"`)
  for (const i of level.items) if (!ITEM_KINDS.has(i.kind)) problems.push(`rule 9: unknown item word "${i.kind}"`)
  for (const m of level.mirrors) if (m.kind && !MIRROR_KINDS.has(m.kind)) problems.push(`rule 9: unknown rift word "${m.kind}"`)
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
