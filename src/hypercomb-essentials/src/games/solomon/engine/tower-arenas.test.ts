// games/solomon/engine/tower-arenas.test.ts
//
// Fixture rooms for the dangers and the bosses: small rooms drawn as text,
// each with its Tower words. They are test fixtures, never shipped rooms.
//
// Legend: '#' wall · 'B' stone · '.' open · 'P' the hero (a stand cell) ·
// 'S' a stand cell · 'D' door · 'X' the boss (its lower-left cell) ·
// 'K' the key, hidden until the boss is down (key-spawn) · 'Q' the Keeper,
// hidden likewise · 'r' a root stone · 'c' a crumble stone · 'o' a sconce ·
// 'g' an imp · 'k' a fizz · 'l' an owlet.
//
// A boss's drop needs every stone under it gone, and a walking boss never
// steps where nothing holds it up, so a cover it is to be dropped through is
// at least its body's width plus one stone wide, over a pit at least two
// tiles deep.

import {
  BRICK, EMPTY, WALL, type BossWord, type Cell, type DangerWord, type EnemyKind, type EnemySpawn, type ItemSpawn,
  type LevelDef, type TowerLevel, type TowerMarks, type WorldLook,
} from '../rooms/room-format.js'

const FOES: Readonly<Record<string, EnemyKind>> = { g: 'goblin', k: 'sparkball', l: 'neul' }

interface ArenaWords {
  readonly look: WorldLook
  readonly danger: DangerWord | 'none'
  readonly water?: { readonly start: number; readonly top: number }
  readonly gust?: 'l' | 'r' | 'alt'
  readonly boss?: { readonly word: BossWord; readonly hp: number }
}

/** A fixture room from its picture and its Tower words. */
export function arena(name: string, art: readonly string[], words: ArenaWords): LevelDef {
  const rows = art.length
  const cols = art[0]!.length
  const tiles = new Array<number>(rows * cols).fill(EMPTY)
  const marks: TowerMarks = {
    rootBuds: [], crumble: [], sconces: [], draughts: [], vaultDoor: null, vaultExit: null, keepsake: null, glints: [],
    trader: null, plinths: [], lectern: null, exit: null, boss: null, keySpawn: null, stands: [],
  }
  const items: ItemSpawn[] = []
  const enemies: EnemySpawn[] = []
  let player: Cell = { col: 1, row: rows - 2 }
  let door: Cell = { col: cols - 2, row: rows - 2 }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const ch = art[row]![col] ?? '.'
      const cell = { col, row }
      const at = row * cols + col
      if (ch === '#') tiles[at] = WALL
      else if (ch === 'B') tiles[at] = BRICK
      else if (ch === 'P') { player = cell; marks.stands.push(cell) }
      else if (ch === 'S') marks.stands.push(cell)
      else if (ch === 'D') door = cell
      else if (ch === 'X') marks.boss = cell
      else if (ch === 'K') { marks.keySpawn = cell; items.push({ ...cell, kind: 'key', hidden: true }) }
      else if (ch === 'Q') items.push({ ...cell, kind: 'princess', hidden: true })
      else if (ch === 'r') { tiles[at] = BRICK; marks.rootBuds.push(cell) }
      else if (ch === 'c') { tiles[at] = BRICK; marks.crumble.push(cell) }
      else if (ch === 'o') marks.sconces.push(cell)
      else if (FOES[ch]) enemies.push({ ...cell, kind: FOES[ch]!, dir: 1 })
    }
  }
  const tower: TowerLevel = { ...words, marks, foes: [] }
  return { name, cols, rows, tiles, player, door, enemies, items, mirrors: [], tower }
}

// ── the dangers ─────────────────────────────────────────────────────────────

/** A root stone in front of the hero, an imp penned to the right. */
export const ROOTS_ROOM = arena('roots fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..P.r.....#g.D#',
  '################',
], { look: 'cellar', danger: 'roots' })

/** The hero stands on a crumble stone; another stands across the room. */
export const CRUMBLE_ROOM = arena('crumble fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..P...........#',
  '#..c.......c...#',
  '#..............#',
  '#.............D#',
  '################',
], { look: 'kiln', danger: 'crumble' })

/** A tide from row 10 up to row 8, the hero on the floor, a fizz on a ledge. */
export const WATER_ROOM = arena('water fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#.........k....#',
  '#.........#....#',
  '#.P...........D#',
  '################',
], { look: 'tide', danger: 'water', water: { start: 10, top: 8 } })

/** A dark loft with a sconce on the hero's row and one on a wall. */
export const DARK_ROOM = arena('dark fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#.P.....o.....D#',
  '################',
], { look: 'loft', danger: 'dark' })

/** A draught that turns each gust, an owlet hovering in the air. */
export const DRAUGHT_ROOM = arena('draught fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#......l.......#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#.P...g.......D#',
  '################',
], { look: 'crown', danger: 'draught', gust: 'alt' })

// ── the bosses ──────────────────────────────────────────────────────────────

/** Old Taproot walks to the pillar the hero stands on, below its heart-knot's
 *  cell; a covered pit lies behind it, a stone wider than its body, so it can
 *  stand wholly on the cover for a while as it walks across. */
export const TAPROOT_ARENA = arena('Old Taproot fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#.........r....#',
  '#.P............#',
  '#.#............#',
  '#K#..X........D#',
  '#########BBB####',
  '#########...####',
  '#########...####',
  '################',
], { look: 'cellar', danger: 'roots', boss: { word: 'taproot', hp: 8 } })

/** Mother Kiln stands on her plinth of two stacked stones; the hero ducks
 *  on a ledge above her door (her coals break on the ledge); crumble stones
 *  overhead. */
export const KILN_MOTHER_ARENA = arena('Mother Kiln fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#...ccc........#',
  '#..............#',
  '#..............#',
  '#.........P....#',
  '#.........#X...#',
  '#.........#B...#',
  '#.K.......#B..D#',
  '################',
], { look: 'kiln', danger: 'crumble', boss: { word: 'kiln-mother', hp: 8 } })

/** Saltjaw sits on its stone shelf; the hero on a platform above the high
 *  water, beside its eye stalks' cell; the tide runs from row 10 to row 6. */
export const SALTJAW_ARENA = arena('Saltjaw fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#......P.......#',
  '#......#.......#',
  '#.......X......#',
  '#.......BB.....#',
  '#..............#',
  '#.K..........D.#',
  '################',
], { look: 'tide', danger: 'water', water: { start: 10, top: 6 }, boss: { word: 'saltjaw', hp: 8 } })

/** The Mainspring at home in the dark beside the ledge the hero stands on,
 *  above and behind it its winding key; four sconces. */
export const MAINSPRING_ARENA = arena('Mainspring fixture', [
  '################',
  '#..............#',
  '#...o......o...#',
  '#..............#',
  '#..............#',
  '#...o......o...#',
  '#..............#',
  '#..............#',
  '#P.............#',
  '##.............#',
  '##X.........K.D#',
  '################',
], { look: 'loft', danger: 'dark', boss: { word: 'mainspring', hp: 8 } })

/** The Mainspring on a floor with a stone patch over a pit two tiles deep,
 *  just within a hop of home; the hero stands beyond it, so its first hop
 *  lands on the patch. */
export const MAINSPRING_PIT_ARENA = arena('Mainspring pit fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#..............#',
  '#.X......P....D#',
  '####BBBB########',
  '####....########',
  '################',
], { look: 'loft', danger: 'none', boss: { word: 'mainspring', hp: 8 } })

/** The Weathercock perched high; the hero on a platform before its comb; a
 *  covered well in the floor right under its perch; the Keeper and the key
 *  wait hidden. */
export const WEATHERCOCK_ARENA = arena('Weathercock fixture', [
  '################',
  '#..............#',
  '#..............#',
  '#..............#',
  '#.....P.X......#',
  '#....##........#',
  '#..............#',
  '#Q.K.........D.#',
  '########BB######',
  '########..######',
  '########..######',
  '################',
], { look: 'crown', danger: 'draught', gust: 'alt', boss: { word: 'weathercock', hp: 10 } })

/** Every boss arena, by its boss. */
export const BOSS_ARENAS: Readonly<Record<BossWord, LevelDef>> = {
  taproot: TAPROOT_ARENA,
  'kiln-mother': KILN_MOTHER_ARENA,
  saltjaw: SALTJAW_ARENA,
  mainspring: MAINSPRING_ARENA,
  weathercock: WEATHERCOCK_ARENA,
}
