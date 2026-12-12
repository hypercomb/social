// games/solomon/rooms/creations.ts
//
// A participant's saved levels as plain rows: which rows this version can
// read, the id each carries, and how one edit by id changes the list. Pure:
// the store that reads and writes the pool is hive/creations-store.ts.

import { LIFE_FULL } from '../engine/constants.js'
import { EMPTY, ENEMY_KINDS, MIRROR_KINDS, WALL, sanitizeLevel, type LevelDef } from './room-format.js'

/** One saved level. `id` is the creation's IDENTITY — 32 random bytes as hex — so
 *  it holds while the level is edited and renamed, and it is the signature the
 *  hide / delete pool knows the creation by. Two creations may share a name. */
export interface Creation { id: string; savedAt: number; level: LevelDef }

export const CREATION_ID = /^[a-f0-9]{64}$/

/** A row is shown only when reading it changes nothing a newer version wrote:
 *  every kind word, the theme and every tile are ones this version knows. */
export function readableCreation(row: unknown): LevelDef | null {
  const level = sanitizeLevel(row)
  if (!level || typeof row !== 'object' || row === null) return null
  const raw = row as Record<string, unknown>
  const known = (list: unknown, words: ReadonlySet<string>): boolean => !Array.isArray(list)
    || list.every(e => !e || typeof e !== 'object' || (e as { kind?: unknown }).kind === undefined || words.has(String((e as { kind: unknown }).kind)))
  if (!known(raw['enemies'], ENEMY_KINDS) || !known(raw['mirrors'], MIRROR_KINDS)) return null
  if (raw['theme'] !== undefined && raw['theme'] !== level.theme) return null
  if (Array.isArray(raw['tiles']) && raw['tiles'].some(t => typeof t !== 'number' || t < 0 || t > 3)) return null
  return level
}

/** The creation id a stored row carries, or '' when it has none. */
export function creationRowId(row: unknown): string {
  const id = row && typeof row === 'object' ? (row as Record<string, unknown>)['id'] : undefined
  return typeof id === 'string' && CREATION_ID.test(id) ? id : ''
}

/** One change to the stored rows, made by id. Every row it does not name
 *  keeps its exact object, whether this version can read it or not. */
export type CreationEdit =
  | { readonly kind: 'put'; readonly id: string; readonly row: unknown }
  | { readonly kind: 'forget'; readonly ids: ReadonlySet<string> }
  | { readonly kind: 'mint'; readonly bytes: string; readonly id: string }

export function applyCreationEdit(rows: readonly unknown[], edit: CreationEdit): unknown[] {
  if (edit.kind === 'forget') return rows.filter(row => !edit.ids.has(creationRowId(row)))
  if (edit.kind === 'put') {
    const at = rows.findIndex(row => creationRowId(row) === edit.id)
    return at >= 0 ? rows.map((row, i) => (i === at ? edit.row : row)) : [...rows, edit.row]
  }
  const at = rows.findIndex(row => !creationRowId(row) && JSON.stringify(row) === edit.bytes)
  if (at < 0) return [...rows]
  return rows.map((row, i) => (i === at ? { ...(row as Record<string, unknown>), id: edit.id } : row))
}

/** `base`, or `base 2`, `base 3`… — the first spelling no saved level uses. */
export function uniqueCreationName(base: string, taken: readonly string[]): string {
  const names = new Set(taken)
  if (!names.has(base)) return base
  let n = 2
  while (names.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/** A blank canvas for the designer — walled border, floor, a spawn + door. */
export function emptyLevel(name: string, cols = 20, rows = 13): LevelDef {
  const tiles = new Array<number>(cols * rows).fill(EMPTY)
  for (let c = 0; c < cols; c++) { tiles[c] = WALL; tiles[(rows - 1) * cols + c] = WALL }
  for (let r = 0; r < rows; r++) { tiles[r * cols] = WALL; tiles[r * cols + cols - 1] = WALL }
  return {
    name, cols, rows, tiles,
    player: { col: 1, row: rows - 2 },
    door: { col: cols - 2, row: rows - 2 },
    enemies: [], items: [], mirrors: [], lifeStart: LIFE_FULL,
  }
}
