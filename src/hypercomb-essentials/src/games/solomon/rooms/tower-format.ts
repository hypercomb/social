// games/solomon/rooms/tower-format.ts
//
// A Tower room as text: a member of the `solomon:tower-room` pool. The text
// is its own identity (its signature is taken from its bytes), so a room has
// exactly ONE text: the strict reader refuses anything the canonical writer
// would not have written, and refuses it whole, with one code and the line
// it stopped on. Nothing is repaired or defaulted.
//
//   solomon:tower-room 1
//   id <id>                  the room's own id
//   name <name>              1 to 40 characters
//   world <id>               the world it joins: a mark it wears
//   role <role>              opener | showcase | pool | boss | landing | vault
//   tier <a|b>               pool rooms only
//   rank <1..99>             pool rooms only
//   candle <2000..10000>     the candle the room starts with
//   look <look>              cellar | kiln | tide | loft | crown
//   danger <word|none>       roots | crumble | water | dark | draught | none
//   water <start> <top>      with `danger water` only: the rows it rises between
//   gust <l|r|alt>           with `danger draught` only
//   boss <word> <hp>         boss rooms only
//   glyph <char> <word>      zero or more: a char the old legend leaves free,
//   glyph <char> foe <id>      given a Tower word for this room
//   map                      12 lines of 16 cells, in the old legend plus the
//   ...                        declared glyphs; `:` marks a deep find
//   finds                    optional: 12 lines of what the room hides
//   ...                        (under a brick: buried; under `.`: a wand
//                              secret; under `:`: a deep find)
//   route                    the proof: `<steps> <bits>` lines, held inputs
//   ...                        (left 1, right 2, down 4, jump 8, cast 16)
//   end
//
// The old legend (room-format.ts `fromAscii`) means exactly what it means in
// every other room, with one addition: an echo rift (`M`) is a crack in the
// wall, so its cell is permanent stone. A hare warren (`m`) is a hole in the
// floor and stays open, so a laid stone can seal it. A glyph char is assigned by the writer, in a fixed order,
// so an author writes a draft with any free chars and `tidyTowerRoom` reads
// it into the canonical text.

import { LIFE_DRAIN, SIM_DT } from '../engine/constants.js'
import type { FoeMember, ItemMember } from '../parts/content-members.js'
import { MEMBER_ID, MEMBER_LIMITS, TOWER_ROOM_MEANING } from '../parts/content-words.js'
import { checkRoute } from './route-check.js'
import {
  BOSS_WORDS, BRICK, DANGER_WORDS, EMPTY, GLYPH_WORDS, ROOM_ROLES, WALL, WORLD_LOOKS, fromAscii,
  type BossWord, type Cell, type DangerWord, type EnemySpawn, type GlyphWord, type ItemSpawn, type LevelDef,
  type RoomRole, type TowerLevel, type TowerMarks, type WorldLook,
} from './room-format.js'
import { TOWER_ROOM_COLS, TOWER_ROOM_ROWS, validateTowerRoom } from './validate-room.js'

/** One segment of a route: hold these input bits for this many fixed steps. */
export type RouteSegment = readonly [ticks: number, bits: number]

export interface TowerRoom {
  readonly id: string
  readonly name: string
  /** The world it joins: a mark it wears. */
  readonly world: string
  readonly role: RoomRole
  readonly tier: 'a' | 'b' | null
  readonly rank: number | null
  readonly candle: number
  /** The room itself, with its `tower` field set. */
  readonly level: LevelDef
  /** The route that proves it: replayed on the real engine. */
  readonly route: readonly RouteSegment[]
  /** The foe member id each spawn wears, by spawn index; null for a foe of
   *  the old legend. The writer needs it to name a glyph foe again. */
  readonly foeIds?: readonly (string | null)[]
}

/** What a room's foe and item ids are checked against. */
export interface TowerAdmitted {
  foe(id: string): FoeMember | null
  item(id: string): ItemMember | null
}

export type TowerRoomReading =
  | { readonly ok: true; readonly room: TowerRoom }
  | { readonly ok: false; readonly code: string; readonly line: number }

// ── the words of the text ────────────────────────────────────────────────

/** The first line of every room text: its meaning and version. */
export const TOWER_ROOM_HEADER = `${TOWER_ROOM_MEANING} 1`
/** The chars the old legend leaves free, in the order the writer assigns them. */
export const GLYPH_CHARS = '0123456789cdeipqvwxyzCGILNOUX&%=~-_,;'
/** A room's name is at most this many characters. */
export const TOWER_NAME_MAX = 40
/** The candle a room may start with. */
export const TOWER_CANDLE_MIN = 2000
export const TOWER_CANDLE_MAX = 10000
/** A pool room's rank within its tier. */
export const TOWER_RANK_MIN = 1
export const TOWER_RANK_MAX = 99
/** A boss's hit points. */
export const TOWER_BOSS_HP_MIN = 1
export const TOWER_BOSS_HP_MAX = 32
/** The most a route's input bits can be: left, right, down, jump and cast. */
export const ROUTE_BITS_MAX = 31
/** The purse a keepsake slot holds when no piece is placed in it. */
export const KEEPSAKE_PURSE = 2000

const DEEP_MARK = ':'
const EMPTY_MARK = '.'
/** The cast bit of a route: a cast is pressed once, so it never merges. */
const CAST_BIT = 16
/** The printable chars the legend is asked about. */
const PRINTABLE_FIRST = 33
const PRINTABLE_END = 127
const HEADER_WORDS = ['id', 'name', 'world', 'role', 'tier', 'rank', 'candle', 'look', 'danger', 'water', 'gust', 'boss', 'glyph'] as const
type HeaderWord = typeof HEADER_WORDS[number]
const GUST_WORDS = ['l', 'r', 'alt'] as const
const TIER_WORDS = ['a', 'b'] as const
const NUMBER = /^(0|[1-9][0-9]*)$/
const UTF8_ONE = 0x80
const UTF8_TWO = 0x800
const UTF8_THREE = 0x10000
/** Control and format characters never stand in a name. */
const NOT_TEXT = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u

// ── the old legend, learned from the reader itself ───────────────────────

interface LegendEntry {
  readonly tile?: number
  readonly item?: { readonly kind: string; readonly value?: number; readonly gives?: string }
  readonly enemy?: string
  readonly mirror?: string
}

/** Every char the old legend reads, asked of `fromAscii` itself, so the two
 *  can never disagree. */
const LEGEND: ReadonlyMap<string, LegendEntry> = (() => {
  const legend = new Map<string, LegendEntry>()
  for (let code = PRINTABLE_FIRST; code < PRINTABLE_END; code++) {
    const char = String.fromCharCode(code)
    if (char === 'P' || char === 'D' || char === DEEP_MARK || GLYPH_CHARS.includes(char)) continue
    const level = fromAscii('legend', [char])
    const item = level.items[0], enemy = level.enemies[0], mirror = level.mirrors[0]
    if (item) legend.set(char, { item: { kind: item.kind, value: item.value, gives: item.gives } })
    else if (enemy) legend.set(char, { enemy: enemy.kind })
    else if (mirror) legend.set(char, { mirror: mirror.kind })
    else if (level.tiles[0] !== EMPTY || char === EMPTY_MARK) legend.set(char, { tile: level.tiles[0] })
  }
  return legend
})()

const itemKey = (kind: string, value: number | undefined, gives: string | undefined): string => `${kind}|${value ?? ''}|${gives ?? ''}`
const ITEM_CHAR: ReadonlyMap<string, string> = new Map([...LEGEND].filter(([, entry]) => entry.item)
  .map(([char, entry]) => [itemKey(entry.item!.kind, entry.item!.value, entry.item!.gives), char]))
const ENEMY_CHAR: ReadonlyMap<string, string> = new Map([...LEGEND].filter(([, entry]) => entry.enemy).map(([char, entry]) => [entry.enemy!, char]))
const MIRROR_CHAR: ReadonlyMap<string, string> = new Map([...LEGEND].filter(([, entry]) => entry.mirror).map(([char, entry]) => [entry.mirror!, char]))

// ── refusals ─────────────────────────────────────────────────────────────

class Refusal {
  constructor(readonly code: string, readonly line: number, readonly why: string) {}
}
function refuse(code: string, line: number, why: string): never { throw new Refusal(code, line, why) }

function utf8Length(text: string): number {
  let bytes = 0
  for (const char of text) {
    const code = char.codePointAt(0)!
    bytes += code < UTF8_ONE ? 1 : code < UTF8_TWO ? 2 : code < UTF8_THREE ? 3 : 4
  }
  return bytes
}

/** The whole-text rules: size, LF only, no tabs, no trailing spaces, one final LF. */
function checkLines(text: string): string[] {
  const limit = MEMBER_LIMITS[TOWER_ROOM_MEANING]!
  if (utf8Length(text) > limit) refuse('too-large', 1, `the text is over ${limit} bytes`)
  if (!text.endsWith('\n')) refuse('bad-text', text.split('\n').length, 'the text does not end with one line feed')
  const lines = text.slice(0, -1).split('\n')
  lines.forEach((line, index) => {
    const at = index + 1
    if (line.includes('\r')) refuse('bad-text', at, 'a carriage return: lines end with a line feed alone')
    if (line.includes('\t')) refuse('bad-text', at, 'a tab: the text has none')
    if (line === '') refuse('bad-text', at, 'an empty line')
    if (line.endsWith(' ')) refuse('bad-text', at, 'a trailing space')
    if (line.startsWith(' ')) refuse('bad-text', at, 'a leading space')
    if (line.includes('﻿')) refuse('bad-text', at, 'a byte order mark')
  })
  return lines
}

/** What a draft may be loose about: line ends, trailing spaces, the last line feed. */
function tidyLines(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map(line => line.replace(/[ \t]+$/, ''))
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  return `${lines.join('\n')}\n`
}

// ── reading ──────────────────────────────────────────────────────────────

interface Glyph { readonly char: string; readonly word: GlyphWord; readonly foe: FoeMember | null; readonly foeId: string | null }

interface Header {
  id: string; name: string; world: string; role: RoomRole; tier: 'a' | 'b' | null; rank: number | null
  candle: number; look: WorldLook; danger: DangerWord | 'none'
  water: { start: number; top: number } | null; gust: 'l' | 'r' | 'alt' | null
  boss: { word: BossWord; hp: number } | null
  glyphs: Map<string, Glyph>
}

const oneOf = <T extends string>(words: readonly T[], word: string): word is T => (words as readonly string[]).includes(word)

function readNumber(text: string, min: number, max: number, line: number, what: string): number {
  if (!NUMBER.test(text)) refuse('bad-number', line, `${what} "${text}" is not a whole number`)
  const value = Number(text)
  if (value < min || value > max) refuse('bad-number', line, `${what} ${value} is outside ${min} to ${max}`)
  return value
}

function readHeader(lines: readonly string[], admitted: TowerAdmitted, draft: boolean): { header: Header; next: number } {
  if (lines[0] !== TOWER_ROOM_HEADER) refuse('wrong-key', 1, `the first line must be "${TOWER_ROOM_HEADER}"`)
  const seen = new Map<HeaderWord, string[]>()
  let order = -1
  let index = 1
  for (; index < lines.length && lines[index] !== 'map'; index++) {
    const line = lines[index]!
    const at = index + 1
    const space = line.indexOf(' ')
    const word = space < 0 ? line : line.slice(0, space)
    const rest = space < 0 ? '' : line.slice(space + 1)
    if (!oneOf(HEADER_WORDS, word)) refuse('unknown-field', at, `"${word}" is not a word of a room's header`)
    const place = HEADER_WORDS.indexOf(word)
    if (place < order || (place === order && word !== 'glyph')) refuse('bad-text', at, `"${word}" is out of order or said twice`)
    order = place
    if (rest === '') refuse('bad-text', at, `"${word}" has no value`)
    seen.set(word, [...seen.get(word) ?? [], `${at} ${rest}`])
  }
  if (index >= lines.length) refuse('bad-text', lines.length, 'the room has no map')
  const value = (word: HeaderWord): { at: number; text: string } | null => {
    const entry = seen.get(word)?.[0]
    if (!entry) return null
    const space = entry.indexOf(' ')
    return { at: Number(entry.slice(0, space)), text: entry.slice(space + 1) }
  }
  const mapAt = index + 1
  const need = (word: HeaderWord): { at: number; text: string } => value(word) ?? refuse('bad-text', mapAt, `the header has no "${word}"`)

  const id = need('id')
  if (!MEMBER_ID.test(id.text)) refuse('bad-id', id.at, `"${id.text}" is not an id`)
  const name = need('name')
  if ([...name.text].length > TOWER_NAME_MAX || NOT_TEXT.test(name.text)) refuse('bad-text', name.at, `the name must be 1 to ${TOWER_NAME_MAX} plain characters`)
  const world = need('world')
  if (!MEMBER_ID.test(world.text)) refuse('bad-id', world.at, `"${world.text}" is not a world id`)
  const role = need('role')
  if (!oneOf(ROOM_ROLES, role.text)) refuse('bad-word', role.at, `"${role.text}" is not a room role`)
  const pool = role.text === 'pool'
  const tier = value('tier'), rank = value('rank')
  if (pool && !tier) refuse('bad-text', mapAt, 'a pool room says its tier')
  if (pool && !rank) refuse('bad-text', mapAt, 'a pool room says its rank')
  if (!pool && tier) refuse('bad-text', tier.at, 'only a pool room has a tier')
  if (!pool && rank) refuse('bad-text', rank.at, 'only a pool room has a rank')
  if (tier && !oneOf(TIER_WORDS, tier.text)) refuse('bad-word', tier.at, `"${tier.text}" is not a tier`)
  const rankValue = rank ? readNumber(rank.text, TOWER_RANK_MIN, TOWER_RANK_MAX, rank.at, 'the rank') : null
  const candle = need('candle')
  const candleValue = readNumber(candle.text, TOWER_CANDLE_MIN, TOWER_CANDLE_MAX, candle.at, 'the candle')
  const look = need('look')
  if (!oneOf(WORLD_LOOKS, look.text)) refuse('bad-word', look.at, `"${look.text}" is not a world look`)
  const danger = need('danger')
  if (danger.text !== 'none' && !oneOf(DANGER_WORDS, danger.text)) refuse('bad-word', danger.at, `"${danger.text}" is not a danger`)
  const water = value('water')
  if (danger.text === 'water' && !water) refuse('bad-text', mapAt, 'a water room says where its water rises: water <start> <top>')
  if (danger.text !== 'water' && water) refuse('bad-text', water.at, 'only a water room has a water line')
  let waterValue: Header['water'] = null
  if (water) {
    const parts = water.text.split(' ')
    if (parts.length !== 2) refuse('bad-text', water.at, 'water takes two rows: water <start> <top>')
    const start = readNumber(parts[0]!, 1, TOWER_ROOM_ROWS - 1, water.at, 'the water start row')
    const top = readNumber(parts[1]!, 1, start, water.at, 'the water top row')
    waterValue = { start, top }
  }
  const gust = value('gust')
  if (danger.text === 'draught' && !gust) refuse('bad-text', mapAt, 'a draught room says how its gusts blow: gust l | r | alt')
  if (danger.text !== 'draught' && gust) refuse('bad-text', gust.at, 'only a draught room has a gust line')
  if (gust && !oneOf(GUST_WORDS, gust.text)) refuse('bad-word', gust.at, `"${gust.text}" is not a gust: l, r or alt`)
  const boss = value('boss')
  if (role.text === 'boss' && !boss) refuse('bad-text', mapAt, 'a boss room names its boss: boss <word> <hp>')
  if (role.text !== 'boss' && boss) refuse('bad-text', boss.at, 'only a boss room has a boss')
  let bossValue: Header['boss'] = null
  if (boss) {
    const parts = boss.text.split(' ')
    if (parts.length !== 2) refuse('bad-text', boss.at, 'boss takes a word and its hit points: boss <word> <hp>')
    if (!oneOf(BOSS_WORDS, parts[0]!)) refuse('bad-word', boss.at, `"${parts[0]}" is not a boss`)
    bossValue = { word: parts[0] as BossWord, hp: readNumber(parts[1]!, TOWER_BOSS_HP_MIN, TOWER_BOSS_HP_MAX, boss.at, 'the boss hit points') }
  }

  const glyphs = new Map<string, Glyph>()
  for (const entry of seen.get('glyph') ?? []) {
    const space = entry.indexOf(' ')
    const at = Number(entry.slice(0, space))
    const parts = entry.slice(space + 1).split(' ')
    const char = parts[0]!
    if (char.length !== 1 || !GLYPH_CHARS.includes(char)) refuse('bad-word', at, `"${char}" is not a free glyph char (${GLYPH_CHARS})`)
    if (glyphs.has(char)) refuse('bad-text', at, `the glyph "${char}" is declared twice`)
    const word = parts[1] ?? ''
    if (!oneOf(GLYPH_WORDS, word)) refuse('bad-word', at, `"${word}" is not a glyph word`)
    if (word === 'foe') {
      if (parts.length !== 3) refuse('bad-text', at, 'a foe glyph names one foe: glyph <char> foe <id>')
      const foeId = parts[2]!
      if (!MEMBER_ID.test(foeId)) refuse('bad-id', at, `"${foeId}" is not a foe id`)
      const foe = admitted.foe(foeId) ?? refuse('unknown-foe', at, `no admitted foe is called "${foeId}"`)
      glyphs.set(char, { char, word, foe, foeId })
    } else {
      if (parts.length !== 2) refuse('bad-text', at, `the glyph word "${word}" takes nothing after it`)
      glyphs.set(char, { char, word, foe: null, foeId: null })
    }
  }
  if (!draft) {
    // Glyph lines stand in char order: the writer's order.
    const chars = [...glyphs.keys()]
    const sorted = [...chars].sort((a, b) => GLYPH_CHARS.indexOf(a) - GLYPH_CHARS.indexOf(b))
    const out = chars.findIndex((char, i) => char !== sorted[i])
    if (out >= 0) refuse('bad-text', Number((seen.get('glyph') ?? [])[out]!.split(' ')[0]), 'glyph lines stand in the order of their chars')
  }

  return {
    header: {
      id: id.text, name: name.text, world: world.text, role: role.text as RoomRole,
      tier: tier ? tier.text as 'a' | 'b' : null, rank: rankValue, candle: candleValue,
      look: look.text as WorldLook, danger: danger.text as DangerWord | 'none',
      water: waterValue, gust: gust ? gust.text as 'l' | 'r' | 'alt' : null, boss: bossValue, glyphs,
    },
    next: index,
  }
}

function readGrid(lines: readonly string[], from: number, what: string): string[] {
  const grid: string[] = []
  for (let row = 0; row < TOWER_ROOM_ROWS; row++) {
    const line = lines[from + row]
    const at = from + row + 1
    if (line === undefined) refuse('bad-text', at, `the ${what} stops after ${row} lines: it has ${TOWER_ROOM_ROWS}`)
    if ([...line].length !== TOWER_ROOM_COLS) refuse('bad-text', at, `a ${what} line has ${TOWER_ROOM_COLS} cells, not ${[...line].length}`)
    grid.push(line)
  }
  return grid
}

const emptyMarks = (): TowerMarks => ({
  rootBuds: [], crumble: [], sconces: [], draughts: [], vaultDoor: null, vaultExit: null, keepsake: null, glints: [],
  trader: null, plinths: [], lectern: null, exit: null, boss: null, keySpawn: null, stands: [],
})

/** The marks that name one cell only, by glyph word. */
const SINGLE_MARKS: Readonly<Partial<Record<GlyphWord, keyof TowerMarks>>> = {
  'vault-door': 'vaultDoor', 'vault-exit': 'vaultExit', keepsake: 'keepsake', trader: 'trader',
  lectern: 'lectern', exit: 'exit', boss: 'boss', 'key-spawn': 'keySpawn',
}
/** The marks that name many cells, by glyph word. */
const MANY_MARKS: Readonly<Partial<Record<GlyphWord, keyof TowerMarks>>> = {
  'root-bud': 'rootBuds', crumble: 'crumble', sconce: 'sconces', draught: 'draughts', glint: 'glints', plinth: 'plinths', stand: 'stands',
}
/** What stands in a glyph's cell: a root bud and a crumbling stone are bricks,
 *  the vault door is permanent stone, everything else is open. */
const GLYPH_TILE: Readonly<Partial<Record<GlyphWord, string>>> = { 'root-bud': 'B', crumble: 'B', 'vault-door': '#' }

function build(header: Header, map: readonly string[], finds: readonly string[] | null, route: RouteSegment[], mapAt: number, findsAt: number): TowerRoom {
  const cols = TOWER_ROOM_COLS
  const marks = emptyMarks()
  const glyphFoes: { cell: Cell; glyph: Glyph }[] = []
  const deep = new Set<number>()
  const terrain: string[] = []
  let players = 0, doors = 0
  map.forEach((line, row) => {
    const at = mapAt + row + 1
    terrain.push([...line].map((char, col) => {
      const cell = { col, row }
      if (char === DEEP_MARK) { deep.add(row * cols + col); return EMPTY_MARK }
      const glyph = header.glyphs.get(char)
      if (glyph) {
        if (glyph.word === 'keepsake') refuse('bad-text', at, 'a keepsake is a deep find: it stands in the finds, over a ":" in the map')
        if (glyph.word === 'foe') { glyphFoes.push({ cell, glyph }); return EMPTY_MARK }
        const single = SINGLE_MARKS[glyph.word]
        if (single) {
          if (marks[single]) refuse('bad-text', at, `a room has one ${glyph.word}`)
          ;(marks as unknown as Record<string, Cell | null>)[single] = cell
        } else {
          ;(marks[MANY_MARKS[glyph.word]!] as Cell[]).push(cell)
        }
        return GLYPH_TILE[glyph.word] ?? EMPTY_MARK
      }
      if (char === 'P') { players++; return char }
      if (char === 'D') { doors++; return char }
      if (!LEGEND.has(char)) refuse('bad-word', at, `the map holds "${char}", which is neither the old legend nor a declared glyph`)
      return char
    }).join(''))
  })
  if (players !== 1) refuse('bad-text', mapAt, `the map has ${players} starts: it has one P`)
  if (doors !== 1) refuse('bad-text', mapAt, `the map has ${doors} doors: it has one D`)

  const base = fromAscii(header.name, terrain)
  const at = (cell: Cell): number => cell.row * cols + cell.col
  // An echo rift is a crack in the wall: its cell is permanent stone.
  for (const mirror of base.mirrors) if (mirror.kind === 'demonhead') base.tiles[at(mirror)] = WALL
  const inward = (col: number): 1 | -1 => (col < cols / 2 ? 1 : -1)

  const spawns: { spawn: EnemySpawn; foe: Glyph | null }[] = [
    ...base.enemies.map(spawn => ({ spawn, foe: null })),
    ...glyphFoes.map(({ cell, glyph }) => ({ spawn: { col: cell.col, row: cell.row, kind: glyph.foe!.behaviour, dir: inward(cell.col) }, foe: glyph })),
  ].sort((a, b) => at(a.spawn) - at(b.spawn))

  const items: ItemSpawn[] = base.items.map(item =>
    header.role === 'boss' && item.kind === 'princess' ? { ...item, hidden: true } : item)

  // What the room hides: under a brick, buried; under an open cell, a wand
  // secret; under `:`, a deep find (the first cast walls it in).
  if (finds) {
    finds.forEach((line, row) => {
      const lineAt = findsAt + row + 1
      ;[...line].forEach((char, col) => {
        if (char === EMPTY_MARK) return
        const under = map[row]![col]
        const cell = { col, row }
        const glyph = header.glyphs.get(char)
        if (glyph) {
          if (glyph.word !== 'keepsake') refuse('bad-text', lineAt, `only a keepsake glyph stands in the finds, not ${glyph.word}`)
          if (under !== DEEP_MARK) refuse('bad-text', lineAt, 'a keepsake lies under a ":" in the map: it is always a deep find')
          if (marks.keepsake) refuse('bad-text', lineAt, 'a room has one keepsake')
          marks.keepsake = cell
          items.push({ col, row, kind: 'treasure', value: KEEPSAKE_PURSE, hidden: true, secret: true, deep: true })
          return
        }
        const entry = LEGEND.get(char)
        if (!entry?.item) refuse('bad-word', lineAt, `the finds hold "${char}", which is not an item of the old legend`)
        const item = { col, row, kind: entry!.item!.kind as ItemSpawn['kind'], value: entry!.item!.value, gives: entry!.item!.gives as ItemSpawn['gives'] }
        if (under === 'B') items.push({ ...item, hidden: true })
        else if (under === EMPTY_MARK) items.push({ ...item, hidden: true, secret: true })
        else if (under === DEEP_MARK) items.push({ ...item, hidden: true, secret: true, deep: true })
        else refuse('bad-text', lineAt, `a find lies under "B", "." or ":", not under "${under}"`)
      })
    })
  }
  for (const index of deep) {
    if (!items.some(item => at(item) === index && item.deep)) refuse('bad-text', mapAt + Math.floor(index / cols) + 1, 'a ":" in the map has no find under it')
  }
  // A boss room's key waits, hidden, where it will appear when the boss is down.
  if (header.role === 'boss' && marks.keySpawn) items.push({ col: marks.keySpawn.col, row: marks.keySpawn.row, kind: 'key', hidden: true })

  const foes = spawns.flatMap(({ foe }, index) => (foe ? [{ index, look: foe.foe!.look, speed: foe.foe!.speed, wake: foe.foe!.wake }] : []))
  const tower: TowerLevel = {
    look: header.look,
    danger: header.danger,
    ...(header.water ? { water: header.water } : {}),
    ...(header.gust ? { gust: header.gust } : {}),
    ...(header.boss ? { boss: header.boss } : {}),
    marks,
    foes,
  }
  const level: LevelDef = {
    name: header.name, cols, rows: TOWER_ROOM_ROWS, tiles: base.tiles, player: base.player, door: base.door,
    enemies: spawns.map(({ spawn }) => spawn), items, mirrors: base.mirrors, lifeStart: header.candle, tower,
  }
  return {
    id: header.id, name: header.name, world: header.world, role: header.role, tier: header.tier, rank: header.rank,
    candle: header.candle, level, route, foeIds: spawns.map(({ foe }) => foe?.foeId ?? null),
  }
}

/** The most steps a route may hold: the room's whole candle at full burn. */
export function candleTicks(candle: number): number {
  return Math.floor(candle / LIFE_DRAIN / SIM_DT)
}

function readRoute(lines: readonly string[], from: number, candle: number, draft: boolean): { route: RouteSegment[]; next: number } {
  const route: [number, number][] = []
  const limit = candleTicks(candle)
  let total = 0
  let index = from
  for (; index < lines.length && lines[index] !== 'end'; index++) {
    const at = index + 1
    const parts = lines[index]!.split(' ')
    if (parts.length !== 2) refuse('bad-text', at, 'a route line is "<steps> <bits>"')
    const ticks = readNumber(parts[0]!, 1, limit, at, 'a route segment')
    const bits = readNumber(parts[1]!, 0, ROUTE_BITS_MAX, at, 'the route bits')
    total += ticks
    if (total > limit) refuse('bad-number', at, `the route runs past the candle (${limit} steps)`)
    route.push([ticks, bits])
  }
  if (index >= lines.length) refuse('bad-text', lines.length, 'the room has no "end"')
  return { route: draft ? canonicalRoute(route) : route, next: index }
}

function read(text: string, admitted: TowerAdmitted, draft: boolean): TowerRoom {
  const lines = checkLines(text)
  const { header, next } = readHeader(lines, admitted, draft)
  const map = readGrid(lines, next + 1, 'map')
  let index = next + 1 + TOWER_ROOM_ROWS
  let finds: string[] | null = null
  let findsAt = index
  if (lines[index] === 'finds') {
    findsAt = index + 1
    finds = readGrid(lines, index + 1, 'finds')
    index += 1 + TOWER_ROOM_ROWS
  }
  if (lines[index] !== 'route') refuse('bad-text', index + 1, `"${lines[index] ?? ''}" stands where "route" belongs`)
  const { route, next: end } = readRoute(lines, index + 1, header.candle, draft)
  if (end !== lines.length - 1) refuse('bad-text', end + 2, 'nothing follows "end"')
  const room = build(header, map, finds, route, next + 1, findsAt)
  if (!draft) {
    let canonical: string
    try { canonical = canonicalTowerRoom(room) } catch (error) { return refuse('bad-text', 1, `the room cannot be written: ${(error as Error).message}`) }
    if (canonical !== text) {
      const written = canonical.split('\n')
      const differs = lines.findIndex((line, i) => line !== written[i])
      refuse('bad-text', (differs < 0 ? lines.length : differs) + 1, `this is not the canonical text; the writer says "${written[differs < 0 ? lines.length : differs] ?? ''}"`)
    }
  }
  return room
}

function reading(text: string, admitted: TowerAdmitted, draft: boolean): TowerRoomReading {
  try {
    return { ok: true, room: read(text, admitted, draft) }
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, code: error.code, line: error.line }
    throw error
  }
}

/** Reads a room text, strictly: the canonical text or nothing. */
export function readTowerRoom(text: string, admitted: TowerAdmitted): TowerRoomReading {
  return reading(text, admitted, false)
}

/** Reads an author's draft: any free glyph chars in any order, loose line
 *  ends and spaces, unmerged route steps. Write the result back with
 *  `canonicalTowerRoom` to get the one text the room has. */
export function tidyTowerRoom(text: string, admitted: TowerAdmitted): TowerRoomReading {
  return reading(tidyLines(text), admitted, true)
}

// ── writing ──────────────────────────────────────────────────────────────

/** A route in its one form: runs of the same bits merged, a cast always
 *  starting its own segment (a cast is pressed once, on its first step). */
export function canonicalRoute(route: readonly RouteSegment[]): [number, number][] {
  const out: [number, number][] = []
  for (const [ticks, bits] of route) {
    if (ticks <= 0) continue
    const last = out[out.length - 1]
    if (last && last[1] === bits && !(bits & CAST_BIT)) last[0] += ticks
    else out.push([ticks, bits])
  }
  return out
}

/** The order the writer gives glyph words; foes come last, by id. */
const WRITE_ORDER = GLYPH_WORDS.filter(word => word !== 'foe')

/** The one text a room is written as. Throws when the room holds something
 *  no room text can say (a cracked tile, an item worth an odd amount, two
 *  things in one cell). */
export function canonicalTowerRoom(room: TowerRoom): string {
  const level = room.level
  const tower = level.tower
  if (!tower) throw new Error('the level has no tower field')
  if (level.cols !== TOWER_ROOM_COLS || level.rows !== TOWER_ROOM_ROWS) throw new Error(`a Tower room is ${TOWER_ROOM_COLS} by ${TOWER_ROOM_ROWS}`)
  const marks = tower.marks
  const cols = level.cols

  // Glyphs: one char per word in use, then one per foe id, in fixed order.
  const glyphOf = new Map<string, string>()
  const declarations: string[] = []
  let next = 0
  const assign = (key: string, line: string): string => {
    const char = GLYPH_CHARS[next++]
    if (!char) throw new Error('the room uses more glyphs than there are free chars')
    glyphOf.set(key, char)
    declarations.push(`glyph ${char} ${line}`)
    return char
  }
  const single = (word: GlyphWord): Cell | null => {
    const key = SINGLE_MARKS[word]
    return key ? marks[key] as Cell | null : null
  }
  const many = (word: GlyphWord): readonly Cell[] => {
    const key = MANY_MARKS[word]
    return key ? marks[key] as Cell[] : []
  }
  for (const word of WRITE_ORDER) if (single(word) || many(word).length) assign(word, word)
  const foeAt = new Map<number, string>()
  for (const entry of tower.foes) {
    const id = room.foeIds?.[entry.index]
    if (!id) throw new Error(`the foe at spawn ${entry.index} has no foe id to name it by`)
    foeAt.set(entry.index, id)
  }
  for (const id of [...new Set(foeAt.values())].sort()) assign(`foe ${id}`, `foe ${id}`)

  const grid: string[] = level.tiles.map(tile => {
    if (tile === WALL) return '#'
    if (tile === BRICK) return 'B'
    if (tile === EMPTY) return EMPTY_MARK
    throw new Error(`a tile ${tile} has no char`)
  })
  const findGrid = new Array<string>(cols * level.rows).fill(EMPTY_MARK)
  const placed = new Set<number>()
  const put = (cell: Cell, char: string, tile: number): void => {
    const index = cell.row * cols + cell.col
    if (cell.col < 0 || cell.row < 0 || cell.col >= cols || cell.row >= level.rows) throw new Error(`${char} at ${cell.col},${cell.row} is outside the room`)
    if (placed.has(index)) throw new Error(`two things stand at ${cell.col},${cell.row}`)
    if (level.tiles[index] !== tile) throw new Error(`${char} at ${cell.col},${cell.row} stands on the wrong tile`)
    placed.add(index)
    grid[index] = char
  }
  const tileFor = (word: GlyphWord): number => (word === 'root-bud' || word === 'crumble' ? BRICK : word === 'vault-door' ? WALL : EMPTY)
  for (const word of WRITE_ORDER) {
    if (word === 'keepsake') continue
    const char = glyphOf.get(word)
    if (!char) continue
    const cells = single(word) ? [single(word)!] : many(word)
    for (const cell of cells) put(cell, char, tileFor(word))
  }
  put(level.player, 'P', EMPTY)
  put(level.door, 'D', EMPTY)
  level.enemies.forEach((enemy, index) => {
    const id = foeAt.get(index)
    const char = id ? glyphOf.get(`foe ${id}`)! : ENEMY_CHAR.get(enemy.kind ?? 'goblin')
    if (!char) throw new Error(`a foe of kind ${enemy.kind} has no char`)
    if ((enemy.dir ?? 1) !== (enemy.col < cols / 2 ? 1 : -1)) throw new Error(`the foe at ${enemy.col},${enemy.row} faces outward`)
    put(enemy, char, EMPTY)
  })
  for (const mirror of level.mirrors) {
    const char = MIRROR_CHAR.get(mirror.kind ?? 'demonhead')
    if (!char) throw new Error(`a rift of kind ${mirror.kind} has no char`)
    put(mirror, char, (mirror.kind ?? 'demonhead') === 'demonhead' ? WALL : EMPTY)
  }
  const keepsake = marks.keepsake
  if (keepsake) {
    const index = keepsake.row * cols + keepsake.col
    if (level.tiles[index] !== EMPTY || placed.has(index)) throw new Error('the keepsake slot is not an open cell')
    placed.add(index)
    grid[index] = DEEP_MARK
    findGrid[index] = glyphOf.get('keepsake')!
  }
  for (const item of level.items) {
    const index = item.row * cols + item.col
    const isKeepsakePurse = keepsake && keepsake.col === item.col && keepsake.row === item.row
      && item.kind === 'treasure' && item.value === KEEPSAKE_PURSE && item.secret && item.deep
    if (isKeepsakePurse) continue
    const isBossKey = room.role === 'boss' && item.kind === 'key' && item.hidden && !item.secret
      && marks.keySpawn && marks.keySpawn.col === item.col && marks.keySpawn.row === item.row
    if (isBossKey) continue
    if (item.needs) throw new Error('a barrier has no char in a Tower room')
    const char = ITEM_CHAR.get(itemKey(item.kind, item.value, item.gives))
    if (!char) throw new Error(`a ${item.kind} worth ${item.value} has no char`)
    const hiddenKeeper = room.role === 'boss' && item.kind === 'princess' && item.hidden && !item.secret && level.tiles[index] === EMPTY
    if (hiddenKeeper || (!item.hidden && !item.secret)) {
      if (room.role === 'boss' && item.kind === 'princess' && !hiddenKeeper) throw new Error('in a boss room the Keeper waits hidden')
      put(item, char, EMPTY)
      continue
    }
    if (findGrid[index] !== EMPTY_MARK) throw new Error(`two finds lie at ${item.col},${item.row}`)
    if (!item.secret) {
      if (level.tiles[index] !== BRICK || placed.has(index)) throw new Error(`the buried ${item.kind} at ${item.col},${item.row} is not in a brick`)
    } else if (item.deep) {
      if (level.tiles[index] !== EMPTY || placed.has(index)) throw new Error(`the deep ${item.kind} at ${item.col},${item.row} is not in an open cell`)
      placed.add(index)
      grid[index] = DEEP_MARK
    } else if (level.tiles[index] !== EMPTY || placed.has(index)) {
      throw new Error(`the secret ${item.kind} at ${item.col},${item.row} is not in an open cell`)
    }
    findGrid[index] = char
  }

  const rows = (cells: readonly string[]): string[] => {
    const out: string[] = []
    for (let row = 0; row < level.rows; row++) out.push(cells.slice(row * cols, (row + 1) * cols).join(''))
    return out
  }
  const lines = [TOWER_ROOM_HEADER, `id ${room.id}`, `name ${room.name}`, `world ${room.world}`, `role ${room.role}`]
  if (room.role === 'pool') lines.push(`tier ${room.tier}`, `rank ${room.rank}`)
  lines.push(`candle ${room.candle}`, `look ${tower.look}`, `danger ${tower.danger}`)
  if (tower.water) lines.push(`water ${tower.water.start} ${tower.water.top}`)
  if (tower.gust) lines.push(`gust ${tower.gust}`)
  if (tower.boss) lines.push(`boss ${tower.boss.word} ${tower.boss.hp}`)
  lines.push(...declarations, 'map', ...rows(grid))
  if (findGrid.some(char => char !== EMPTY_MARK)) lines.push('finds', ...rows(findGrid))
  lines.push('route', ...canonicalRoute(room.route).map(([ticks, bits]) => `${ticks} ${bits}`), 'end')
  return `${lines.join('\n')}\n`
}

// ── explaining ───────────────────────────────────────────────────────────

/** Every reason a room text is refused, in words, for its author: the
 *  reader's refusal, or else the structural problems and the route's replay. */
export function explainTowerRoom(text: string, admitted: TowerAdmitted): string[] {
  let room: TowerRoom
  try {
    room = read(text, admitted, false)
  } catch (error) {
    if (!(error instanceof Refusal)) throw error
    return [`line ${error.line} (${error.code}): ${error.why}`]
  }
  const problems = validateTowerRoom(room)
  if (problems.length) return problems
  const route = checkRoute(room)
  return route.ok ? [] : [`route: ${route.why}`]
}
