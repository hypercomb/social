// games/bubble/parts/parts-format.ts
//
// THE PARTS CONTRACT: every kind of swappable part, as a row of text a person
// can read. A row's first line names its kind and version
// (`bubblebee:<kind> 1`); then one `name: value` line per setting, in the
// kind's fixed order. That canonical text is the only form that is signed,
// so the same part written twice meets at one signature.
//
// Order and world membership are marks, never fields: a world's order, its
// keepsake set and its ladder are each a place mark that names the row.
//
// Each kind has one encoder and one strict reader. A reader takes settings in
// any order and letter case, and refuses the whole row on any fault, naming
// every one.

import { POWER_UP_KINDS, SCORE_UNIT, TREAT_VALUES } from '../engine/constants.js'
import type {
  BossClass, ItemEffect, KeepsakeEntry, KeepsakeKind, KeepsakeSetRow, LadderLarge, LadderRow, LadderStep, SectionLayout, SlotTier,
  TaskWord, TreatKind,
} from '../engine/types.js'
import { DEALT_POWER_UPS, ITEM_EFFECTS, TASK_WORDS } from '../engine/types.js'
import { decodeRoundText, encodeRoundText } from '../hive/round-tiles.js'
import { MAZE_CLOCK_MAX, MAZE_CLOCK_MIN, validateMaze } from '../rounds/maze-format.js'
import type { BossKind, EnemyKind, MazeDefinition, RoundDefinition, WorldId } from '../rounds/round-format.js'
import { BOSS_KINDS, ENEMY_KINDS, WORLD_IDS, validateRound } from '../rounds/round-format.js'

// ── kinds and the header ─────────────────────────────────────────────────

/** Every kind of swappable part. */
export type PartKind =
  | 'round' | 'place' | 'section' | 'world' | 'item' | 'boss'
  | 'maze' | 'keepsakes' | 'offer' | 'task' | 'ladder'
export const PART_KINDS: readonly PartKind[] = Object.freeze([
  'round', 'place', 'section', 'world', 'item', 'boss', 'maze', 'keepsakes', 'offer', 'task', 'ladder',
] as const)
/** The header's word: `bubblebee:<kind> 1`. */
export const PART_HEADER = 'bubblebee'
/** The only version a reader takes. */
export const PART_VERSION = 1
/** The most bytes a row's text may hold. */
export const PART_TEXT_MOST = 16384

// ── the rows ─────────────────────────────────────────────────────────────

/** One valid row: its canonical text, that text's signature, and what it says. */
export interface PartRow<K extends PartKind = PartKind> {
  readonly kind: K
  /** The signature of the UTF-8 bytes of `text`. Never written as a literal. */
  readonly sig: string
  /** The canonical text: the only form that is signed. */
  readonly text: string
  /** The row's id ('' for place and offer rows, which have none). */
  readonly id: string
  readonly value: PartValue[K]
}

/** What each kind of row says. */
export interface PartValue {
  round: RoundDefinition
  place: PlaceMark
  section: SectionLayout
  world: WorldRow
  item: ItemRow
  boss: BossRow
  maze: MazeDefinition
  keepsakes: KeepsakeSetRow
  offer: OfferRow
  task: TaskRow
  ladder: LadderRow
}

/** Where a place mark puts its part. */
export type PlaceAt =
  | { readonly kind: 'slot'; readonly slot: number }
  | { readonly kind: 'tier'; readonly tier: SlotTier }
  | { readonly kind: 'bonus' }
  | { readonly kind: 'gem' }
  | { readonly kind: 'boss' }
  | { readonly kind: 'maze' }
  /** A world row's place in the run, 1 to 99. */
  | { readonly kind: 'order'; readonly order: number }
  | { readonly kind: 'keepsakes' }
  | { readonly kind: 'ladder' }

/** A part (by signature) placed in a world (by row id). */
export interface PlaceMark {
  readonly part: string
  readonly world: string
  readonly at: PlaceAt
}
/** A world: its name, the look it borrows and its section layout. Its order is a mark. */
export interface WorldRow {
  readonly id: string
  readonly name: string
  readonly look: WorldId
  readonly section: string
}
export interface ItemRow {
  readonly id: string
  readonly name: string
  readonly does: string
  readonly effect: ItemEffect
  readonly look: ItemEffect
  readonly weight: number
}
/** A boss room; `room.kind` is 'boss' and `room.bossKind` names the boss. */
export interface BossRow {
  readonly class: BossClass
  readonly health: number | null
  readonly room: RoundDefinition
}
export interface OfferRow {
  readonly item: string
  readonly price: number
  /** A world id, or 'any'. A filter, not membership. */
  readonly world: string
}
/** A task's reward as its row writes it: an item by id (the plan finds its
 *  effect), or points in a treat's look. */
export type TaskRowReward =
  | { readonly kind: 'item'; readonly item: string }
  | { readonly kind: 'points'; readonly look: TreatKind; readonly value: number }
export interface TaskRow {
  readonly id: string
  readonly word: TaskWord
  readonly count: number | null
  readonly seconds: number | null
  readonly pest: EnemyKind | null
  readonly reward: TaskRowReward
  /** A world id, or 'any'. A filter, not membership. */
  readonly world: string
  readonly tier: SlotTier | 'any'
}

/** What a strict reader answers: the row, or every fault and no row (never both). */
export interface PartReading<K extends PartKind = PartKind> {
  readonly kind: K | null
  readonly value: PartValue[K] | null
  readonly problems: readonly string[]
}

// ── what packs author (the kit turns these into rows and marks) ─────────

/** A world pack's fixed half: one file, written by its fixed-slot author. */
export interface WorldFixedSource {
  /** Rounds by slot. */
  readonly fixed: Readonly<Record<number, RoundDefinition>>
  readonly bonus: readonly RoundDefinition[]
  readonly gem: RoundDefinition | null
  readonly ladder: LadderRow | null
  /** The world's own offer, or none. */
  readonly offer: OfferRow | null
}
/** A whole world pack: the fixed half and the two pools. */
export interface WorldPackSource extends WorldFixedSource {
  /** A new world's row; the built-in world rows cover the eight defaults. */
  readonly world?: WorldRow
  /** A new world's place in the run, 1 to 99 (its order mark). */
  readonly order?: number
  readonly easy: readonly RoundDefinition[]
  readonly hard: readonly RoundDefinition[]
}
export interface BossRoomSource {
  readonly world: string
  readonly class: BossClass
  /** The row's own health; absent: the boss's usual. */
  readonly health?: number
  readonly room: RoundDefinition
}
export interface MazeSource {
  readonly world: string
  readonly maze: MazeDefinition
}

// ── the canonical text ───────────────────────────────────────────────────

/** A value on one line: no line breaks, inner runs of spaces as one, trimmed. */
function oneLine(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

function header(kind: PartKind): string {
  return `${PART_HEADER}:${kind} ${PART_VERSION}`
}

/** Whole numbers ascending, runs written as ranges: `2-4 6-9`. Empty: `none`. */
function numberList(values: readonly number[]): string {
  const sorted = [...new Set(values)].sort((a, b) => a - b)
  if (sorted.length === 0) return 'none'
  const parts: string[] = []
  let start = 0
  for (let index = 1; index <= sorted.length; index++) {
    if (index < sorted.length && sorted[index] === sorted[index - 1] + 1) continue
    const first = sorted[start]
    const last = sorted[index - 1]
    parts.push(first === last ? String(first) : `${first}-${last}`)
    start = index
  }
  return parts.join(' ')
}

function slotOrNone(slot: number | null): string {
  return slot === null ? 'none' : String(slot)
}

function placeAtText(at: PlaceAt): string {
  switch (at.kind) {
    case 'slot': return `slot ${at.slot}`
    case 'tier': return `tier ${at.tier}`
    case 'order': return `order ${at.order}`
    case 'bonus':
    case 'gem':
    case 'boss':
    case 'maze':
    case 'keepsakes':
    case 'ladder':
      return at.kind
    default: {
      const unhandled: never = at
      return String(unhandled)
    }
  }
}

/** A round row: the header, then the round's tile text. */
export function encodeRound(round: RoundDefinition): string {
  return `${header('round')}\n${encodeRoundText(round)}`
}

export function encodePlace(mark: PlaceMark): string {
  return [
    header('place'),
    `part: ${oneLine(mark.part)}`,
    `world: ${oneLine(mark.world)}`,
    `at: ${placeAtText(mark.at)}`,
  ].join('\n')
}

export function encodeSection(layout: SectionLayout): string {
  return [
    header('section'),
    `id: ${oneLine(layout.id)}`,
    `name: ${oneLine(layout.name)}`,
    `slots: ${layout.slots}`,
    `fixed: ${numberList(layout.fixed)}`,
    `tall: ${numberList(layout.tall)}`,
    `easy: ${numberList(layout.easy)}`,
    `hard: ${numberList(layout.hard)}`,
    `gate: ${slotOrNone(layout.gate)}`,
    `challenge: ${slotOrNone(layout.challenge)}`,
    `wander: ${slotOrNone(layout.wander)}`,
    `bonus: ${slotOrNone(layout.bonus)}`,
    `keepsakes: ${layout.keepsakes === null ? 'none' : layout.keepsakes.join(' ')}`,
    `tasks: ${numberList(layout.tasks)}`,
  ].join('\n')
}

export function encodeWorld(row: WorldRow): string {
  return [
    header('world'),
    `id: ${oneLine(row.id)}`,
    `name: ${oneLine(row.name)}`,
    `look: ${oneLine(row.look)}`,
    `section: ${oneLine(row.section)}`,
  ].join('\n')
}

export function encodeItem(row: ItemRow): string {
  return [
    header('item'),
    `id: ${oneLine(row.id)}`,
    `name: ${oneLine(row.name)}`,
    `does: ${oneLine(row.does)}`,
    `effect: ${oneLine(row.effect)}`,
    `look: ${oneLine(row.look)}`,
    `weight: ${row.weight}`,
  ].join('\n')
}

/** A boss row: the boss, its class and health, then its room's tile text.
 *  A room that names no boss has the wax moth, as a boss round does. */
export function encodeBoss(row: BossRow): string {
  const boss: BossKind = row.room.bossKind ?? 'wax-moth'
  const lines = [header('boss'), `boss: ${oneLine(boss)}`, `class: ${oneLine(row.class)}`]
  if (row.health !== null) lines.push(`health: ${row.health}`)
  lines.push(encodeRoundText(row.room))
  return lines.join('\n')
}

export function encodeMaze(maze: MazeDefinition): string {
  return [
    header('maze'),
    `id: ${oneLine(maze.id)}`,
    `name: ${oneLine(maze.name)}`,
    `world: ${oneLine(maze.world)}`,
    `clock: ${maze.clock}`,
    `dark: ${maze.dark === true ? 'yes' : 'no'}`,
    'map:',
    ...maze.map,
  ].join('\n')
}

export function encodeKeepsakes(set: KeepsakeSetRow): string {
  return [
    header('keepsakes'),
    `id: ${oneLine(set.id)}`,
    ...set.keepsakes.map(entry => `keepsake: ${oneLine(entry.look)} ${oneLine(entry.name)}`),
  ].join('\n')
}

export function encodeOffer(row: OfferRow): string {
  return [
    header('offer'),
    `item: ${oneLine(row.item)}`,
    `price: ${row.price}`,
    `world: ${oneLine(row.world)}`,
  ].join('\n')
}

function rewardText(reward: TaskRowReward): string {
  switch (reward.kind) {
    case 'item': return `item ${oneLine(reward.item)}`
    case 'points': return `points ${oneLine(reward.look)} ${reward.value}`
    default: {
      const unhandled: never = reward
      return String(unhandled)
    }
  }
}

export function encodeTask(row: TaskRow): string {
  const lines = [header('task'), `id: ${oneLine(row.id)}`, `word: ${oneLine(row.word)}`]
  if (row.count !== null) lines.push(`count: ${row.count}`)
  if (row.seconds !== null) lines.push(`seconds: ${row.seconds}`)
  if (row.pest !== null) lines.push(`pest: ${oneLine(row.pest)}`)
  lines.push(`reward: ${rewardText(row.reward)}`, `world: ${oneLine(row.world)}`, `tier: ${oneLine(row.tier)}`)
  return lines.join('\n')
}

export function encodeLadder(row: LadderRow): string {
  return [
    header('ladder'),
    `id: ${oneLine(row.id)}`,
    ...row.steps.map(step => `step: ${oneLine(step.look)} ${step.value}`),
    `large: ${oneLine(row.large.look)} ${row.large.base} ${row.large.perClimb}`,
  ].join('\n')
}

/** The one canonical text of a row of any kind. */
export function canonicalPartText<K extends PartKind>(kind: K, value: PartValue[K]): string {
  const part = { kind, value } as { [P in PartKind]: { kind: P; value: PartValue[P] } }[PartKind]
  switch (part.kind) {
    case 'round': return encodeRound(part.value)
    case 'place': return encodePlace(part.value)
    case 'section': return encodeSection(part.value)
    case 'world': return encodeWorld(part.value)
    case 'item': return encodeItem(part.value)
    case 'boss': return encodeBoss(part.value)
    case 'maze': return encodeMaze(part.value)
    case 'keepsakes': return encodeKeepsakes(part.value)
    case 'offer': return encodeOffer(part.value)
    case 'task': return encodeTask(part.value)
    case 'ladder': return encodeLadder(part.value)
    default: {
      const unhandled: never = part
      return String(unhandled)
    }
  }
}

// ── the strict readers ───────────────────────────────────────────────────

/** A world or section id, and every other row's id: a lower-case slug. */
export const PART_ID = /^[a-z][a-z0-9-]{0,31}$/
/** A signature as a place mark names it: 64 lower-case hex (no literal hash). */
const SIGNATURE = /^[0-9a-f]{64}$/
const WHOLE = /^\d+$/
const SETTING = /^([A-Za-z][A-Za-z-]*)\s*:(.*)$/
const HEADER = /^([A-Za-z]+):([A-Za-z]+)\s+(\S+)$/

/** A world's name and a round's: at most this long. */
const WORLD_NAME_MOST = 28
/** An item's and a keepsake's name: at most this long. */
const ITEM_NAME_MOST = 24
/** What an item does, in words: at most this long. */
const ITEM_DOES_MOST = 60
/** The most an item weighs in the round's draw. */
const ITEM_WEIGHT_MOST = 9
/** A world's place in the run, and a section's slots. */
const ORDER_MOST = 99
const SLOT_MOST = 40
const SECTION_SLOTS_FEWEST = 5
/** A boss row's own health. */
const BOSS_HEALTH_LEAST = 6
const BOSS_HEALTH_MOST = 90
/** A shop price, in pots. */
const PRICE_MOST = 99
/** Points a task pays, or a ladder step is worth. */
const POINTS_LEAST = 100
const POINTS_MOST = 20000
/** A ladder's steps, and its large item's base and climb. */
const LADDER_STEPS_FEWEST = 3
const LADDER_STEPS_MOST = 19
const LARGE_BASE_LEAST = 1000
const LARGE_BASE_MOST = 50000
const LARGE_CLIMB_MOST = 5000
/** A keepsake set holds exactly this many. */
const KEEPSAKES_IN_A_SET = 3

/** Every keepsake look, so a reader can tell one. Keyed by KeepsakeKind, so a
 *  new look fails the typecheck until it is listed. */
const KEEPSAKE_LOOK_LIST: Readonly<Record<KeepsakeKind, true>> = Object.freeze({
  'buttercup-locket': true, 'grass-whistle': true, 'ladybird-button': true,
  'cherry-pip-bead': true, 'blossom-brooch': true, 'acorn-thimble': true,
  'wax-seal': true, 'pollen-basket': true, 'hive-bell': true,
  'reed-flute': true, 'pebble-frog': true, 'snail-shell': true,
  'seed-packet': true, 'brass-trowel': true, 'glass-marble': true,
  'firefly-lantern': true, 'owl-feather': true, 'star-anise': true,
  'weather-vane': true, 'kite-ribbon': true, 'storm-glass': true,
  'royal-signet': true, 'jelly-spoon': true, 'gilded-quill': true,
})
const isKeepsakeLook = (word: string): word is KeepsakeKind => Object.prototype.hasOwnProperty.call(KEEPSAKE_LOOK_LIST, word)
const isTreatLook = (word: string): word is TreatKind => Object.prototype.hasOwnProperty.call(TREAT_VALUES, word)

/** What each task word asks: a count and seconds in these ranges (null: the
 *  word takes none), and a pest or not. Keyed by TaskWord, so a new word
 *  fails the typecheck until its ranges are set. */
interface TaskWordRule {
  readonly count: readonly [number, number] | null
  readonly seconds: readonly [number, number] | null
  readonly pest: boolean
}
export const TASK_WORD_RULES: Readonly<Record<TaskWord, TaskWordRule>> = Object.freeze({
  chain: { count: [2, 6], seconds: [10, 60], pest: false },
  'quick-clear': { count: null, seconds: [15, 120], pest: false },
  'no-floor': { count: null, seconds: null, pest: false },
  letters: { count: [1, 2], seconds: [15, 120], pest: false },
  trap: { count: [1, 4], seconds: [10, 60], pest: true },
  'few-blows': { count: [3, 40], seconds: null, pest: false },
  treats: { count: [3, 12], seconds: [10, 60], pest: false },
  bounces: { count: [3, 15], seconds: [10, 60], pest: false },
  unhurt: { count: null, seconds: null, pest: false },
  specials: { count: [1, 4], seconds: [15, 60], pest: false },
})

/** The words each kind takes, in canonical order, and which may repeat. */
const KIND_SETTINGS: Readonly<Record<Exclude<PartKind, 'round' | 'boss'>, { readonly names: readonly string[]; readonly repeated: readonly string[]; readonly map: boolean }>> = Object.freeze({
  place: { names: ['part', 'world', 'at'], repeated: [], map: false },
  section: { names: ['id', 'name', 'slots', 'fixed', 'tall', 'easy', 'hard', 'gate', 'challenge', 'wander', 'bonus', 'keepsakes', 'tasks'], repeated: [], map: false },
  world: { names: ['id', 'name', 'look', 'section'], repeated: [], map: false },
  item: { names: ['id', 'name', 'does', 'effect', 'look', 'weight'], repeated: [], map: false },
  maze: { names: ['id', 'name', 'world', 'clock', 'dark', 'map'], repeated: [], map: true },
  keepsakes: { names: ['id', 'keepsake'], repeated: ['keepsake'], map: false },
  offer: { names: ['item', 'price', 'world'], repeated: [], map: false },
  task: { names: ['id', 'word', 'count', 'seconds', 'pest', 'reward', 'world', 'tier'], repeated: [], map: false },
  ladder: { names: ['id', 'step', 'large'], repeated: ['step'], map: false },
})
const REQUIRED_SETTINGS: Readonly<Record<Exclude<PartKind, 'round' | 'boss'>, readonly string[]>> = Object.freeze({
  place: ['part', 'world', 'at'],
  section: ['id', 'name', 'slots', 'fixed', 'tall', 'easy', 'hard', 'gate', 'challenge', 'wander', 'bonus', 'keepsakes', 'tasks'],
  world: ['id', 'name', 'look', 'section'],
  item: ['id', 'name', 'does', 'effect', 'look', 'weight'],
  maze: ['id', 'name', 'world', 'clock', 'dark', 'map'],
  keepsakes: ['id', 'keepsake'],
  offer: ['item', 'price', 'world'],
  task: ['id', 'word', 'reward', 'world', 'tier'],
  ladder: ['id', 'step', 'large'],
})
/** The settings a boss row adds before its room's own. */
const BOSS_SETTINGS: readonly string[] = ['boss', 'class', 'health']

interface Line {
  readonly value: string
  readonly line: number
}
/** A row's text split into its header and its body. */
interface Split {
  readonly kind: PartKind | null
  readonly body: readonly { readonly text: string; readonly line: number }[]
  readonly problems: readonly string[]
}

const refused = <K extends PartKind>(kind: K | null, problems: readonly string[]): PartReading<K> => ({ kind, value: null, problems })
const read = <K extends PartKind>(kind: K, value: PartValue[K]): PartReading<K> => ({ kind, value, problems: [] })
const collapse = (value: string): string => value.replace(/\s+/g, ' ').trim()
const isKindWord = (word: string): word is PartKind => (PART_KINDS as readonly string[]).includes(word)
const quoted = (text: string): string => (text.length > 24 ? `"${text.slice(0, 24)}…"` : `"${text}"`)

/** The header and the rest. A missing or unknown header, or another version, refuses the row. */
function splitRow(text: unknown): Split {
  if (typeof text !== 'string' || !text.trim()) return { kind: null, body: [], problems: ['part: the text is empty; a row starts with its header, like bubblebee:round 1'] }
  const bytes = new TextEncoder().encode(text).length
  if (bytes > PART_TEXT_MOST) return { kind: null, body: [], problems: [`part: the text is ${bytes} bytes; a row holds at most ${PART_TEXT_MOST}`] }
  const lines = text.split(/\r\n|\r|\n/)
  const first = lines.findIndex(line => line.trim() !== '')
  const header = HEADER.exec(lines[first].trim())
  if (!header || header[1].toLowerCase() !== PART_HEADER) {
    return { kind: null, body: [], problems: [`part: the first line must be the header ${PART_HEADER}:<kind> ${PART_VERSION}, like ${PART_HEADER}:round ${PART_VERSION}`] }
  }
  const word = header[2].toLowerCase()
  if (!isKindWord(word)) return { kind: null, body: [], problems: [`part: there is no kind of part called "${header[2]}"; the kinds are ${PART_KINDS.join(', ')}`] }
  if (header[3] !== String(PART_VERSION)) {
    const newer = WHOLE.test(header[3]) && Number(header[3]) > PART_VERSION
    return { kind: word, body: [], problems: [newer ? `${word}: made for a newer Bubblebee (version ${header[3]})` : `${word}: the version must be ${PART_VERSION}`] }
  }
  const body = lines.slice(first + 1).map((line, index) => ({ text: line, line: first + index + 2 }))
  return { kind: word, body, problems: [] }
}

/** The settings of a row's body: names in any letter case, blank lines
 *  ignored; an unknown setting, a single one repeated, or a stray line is a fault. */
function settingsOf(
  body: Split['body'], names: readonly string[], repeated: readonly string[], hasMap: boolean,
): { settings: Map<string, Line[]>; rows: string[]; problems: string[] } {
  const settings = new Map<string, Line[]>()
  const rows: string[] = []
  const problems: string[] = []
  let inMap = false
  for (const { text, line } of body) {
    if (!text.trim()) continue
    const setting = SETTING.exec(text.trim())
    if (!setting) {
      if (inMap) rows.push(text.replace(/\s+$/, ''))
      else problems.push(`line ${line}: ${quoted(text.trim())} is not a setting; write a setting as name: value`)
      continue
    }
    inMap = false
    const name = setting[1].toLowerCase()
    if (!names.includes(name)) { problems.push(`line ${line}: there is no setting called "${setting[1]}"; the settings are ${names.join(', ')}`); continue }
    const value = collapse(setting[2])
    const given = settings.get(name) ?? []
    if (given.length && !repeated.includes(name)) { problems.push(`line ${line}: ${name} is given twice`); continue }
    given.push({ value, line })
    settings.set(name, given)
    if (hasMap && name === 'map') {
      inMap = true
      if (value) problems.push(`line ${line}: the map's rows go on the lines after map:, not on the same line`)
    }
  }
  return { settings, rows, problems }
}

/** One value read by its rule; a fault is said and the value is null. */
class Faults {
  readonly said: string[] = []
  constructor(readonly settings: Map<string, Line[]>) {}

  missing(names: readonly string[]): void {
    for (const name of names) if (!this.settings.has(name)) this.said.push(`there is no ${name}: line`)
  }
  text(name: string): string | null {
    return this.settings.get(name)?.[0]?.value ?? null
  }
  id(name: string): string | null {
    const value = this.text(name)
    if (value === null) return null
    if (!PART_ID.test(value)) { this.said.push(`${name} must be a lower-case word like meadow or night-garden, at most 32 characters`); return null }
    return value
  }
  idOrAny(name: string): string | null {
    const value = this.text(name)
    if (value === null) return null
    if (value.toLowerCase() === 'any') return 'any'
    return this.id(name)
  }
  whole(name: string, least: number, most: number, value = this.text(name)): number | null {
    if (value === null) return null
    if (!WHOLE.test(value) || Number(value) < least || Number(value) > most) {
      this.said.push(`${name} must be a whole number from ${least} to ${most}`)
      return null
    }
    return Number(value)
  }
  word<T extends string>(name: string, words: readonly T[], value = this.text(name)): T | null {
    if (value === null) return null
    const found = words.find(word => word === value.toLowerCase())
    if (found === undefined) { this.said.push(`${name} must be one of ${words.join(', ')}; it says ${quoted(value)}`); return null }
    return found
  }
  name(name: string, most: number): string | null {
    const value = this.text(name)
    if (value === null) return null
    if (!value || value.length > most) { this.said.push(`${name} must be 1 to ${most} characters`); return null }
    return value
  }
  /** `none`, or one whole number in range. */
  slotOrNone(name: string, most: number): number | null | undefined {
    const value = this.text(name)
    if (value === null) return undefined
    if (value.toLowerCase() === 'none') return null
    return this.whole(name, 1, most) ?? undefined
  }
  /** `none`, or whole numbers and ranges like `2-4 6-9`, ascending, each once. */
  list(name: string): number[] | null {
    const value = this.text(name)
    if (value === null) return null
    if (value.toLowerCase() === 'none') return []
    const numbers: number[] = []
    for (const part of value.split(' ')) {
      const range = /^(\d+)-(\d+)$/.exec(part)
      if (WHOLE.test(part)) numbers.push(Number(part))
      else if (range && Number(range[1]) <= Number(range[2])) for (let n = Number(range[1]); n <= Number(range[2]); n++) numbers.push(n)
      else { this.said.push(`${name} must be whole numbers and ranges like 2-4 6-9, or none; it says ${quoted(value)}`); return null }
    }
    if (new Set(numbers).size !== numbers.length) { this.said.push(`${name} names a slot twice`); return null }
    return numbers.sort((a, b) => a - b)
  }
}

/** Every fault, prefixed with the row's id when it has one. */
const named = (id: string | null, kind: PartKind, problems: readonly string[]): string[] =>
  problems.map(problem => `${id ?? kind}: ${problem}`)

function readSettingsKind<K extends Exclude<PartKind, 'round' | 'boss'>>(
  kind: K, split: Split, build: (faults: Faults, rows: readonly string[]) => PartValue[K] | null,
): PartReading<K> {
  const rule = KIND_SETTINGS[kind]
  const { settings, rows, problems } = settingsOf(split.body, rule.names, rule.repeated, rule.map)
  const faults = new Faults(settings)
  faults.said.push(...problems)
  faults.missing(REQUIRED_SETTINGS[kind])
  const value = build(faults, rows)
  const id = rule.names.includes('id') && faults.text('id') && PART_ID.test(faults.text('id') ?? '') ? faults.text('id') : null
  if (faults.said.length || value === null) return refused(kind, named(id, kind, faults.said.length ? faults.said : ['the row is not whole']))
  return read(kind, value)
}

function placeAtOf(faults: Faults): PlaceAt | null {
  const value = faults.text('at')
  if (value === null) return null
  const [word, extra, more] = value.toLowerCase().split(' ')
  const plain = ['bonus', 'gem', 'boss', 'maze', 'keepsakes', 'ladder'] as const
  const bare = plain.find(kind => kind === word)
  if (bare && extra === undefined) return { kind: bare }
  if (word === 'slot' && more === undefined) {
    const slot = faults.whole('at slot', 1, SLOT_MOST, extra ?? '')
    return slot === null ? null : { kind: 'slot', slot }
  }
  if (word === 'order' && more === undefined) {
    const order = faults.whole('at order', 1, ORDER_MOST, extra ?? '')
    return order === null ? null : { kind: 'order', order }
  }
  if (word === 'tier' && more === undefined) {
    const tier = faults.word<SlotTier>('at tier', ['easy', 'hard'], extra ?? '')
    return tier === null ? null : { kind: 'tier', tier }
  }
  faults.said.push(`at must be slot <1 to ${SLOT_MOST}>, tier easy, tier hard, order <1 to ${ORDER_MOST}>, bonus, gem, boss, maze, keepsakes or ladder; it says ${quoted(value)}`)
  return null
}

function readPlaceBody(split: Split): PartReading<'place'> {
  return readSettingsKind('place', split, faults => {
    const part = faults.text('part')
    if (part !== null && !SIGNATURE.test(part)) faults.said.push('part must be a signature: 64 lower-case hex characters')
    const world = faults.id('world')
    const at = placeAtOf(faults)
    return part !== null && SIGNATURE.test(part) && world !== null && at !== null ? { part, world, at } : null
  })
}

function readSectionBody(split: Split): PartReading<'section'> {
  return readSettingsKind('section', split, faults => {
    const id = faults.id('id')
    const name = faults.name('name', WORLD_NAME_MOST)
    const slots = faults.whole('slots', SECTION_SLOTS_FEWEST, SLOT_MOST)
    const fixed = faults.list('fixed')
    const tall = faults.list('tall')
    const easy = faults.list('easy')
    const hard = faults.list('hard')
    const tasks = faults.list('tasks')
    const gate = faults.slotOrNone('gate', SLOT_MOST)
    const challenge = faults.slotOrNone('challenge', SLOT_MOST)
    const wander = faults.slotOrNone('wander', SLOT_MOST)
    const bonus = faults.slotOrNone('bonus', SLOT_MOST)
    let keepsakes: [number, number, number] | null | undefined
    const keepsakeText = faults.text('keepsakes')
    if (keepsakeText !== null) {
      if (keepsakeText.toLowerCase() === 'none') keepsakes = null
      else {
        const parts = keepsakeText.split(' ')
        if (parts.length === KEEPSAKES_IN_A_SET && parts.every(part => WHOLE.test(part)) && new Set(parts).size === KEEPSAKES_IN_A_SET) {
          keepsakes = parts.map(Number) as [number, number, number]
        } else faults.said.push(`keepsakes must be ${KEEPSAKES_IN_A_SET} different slots, or none`)
      }
    }
    if (id === null || name === null || slots === null || !fixed || !tall || !easy || !hard || !tasks
      || gate === undefined || challenge === undefined || wander === undefined || bonus === undefined || keepsakes === undefined) return null
    const all = Array.from({ length: slots }, (_, index) => index + 1)
    const drawn = [...easy, ...hard]
    if (!fixed.includes(1) || !fixed.includes(slots)) faults.said.push(`fixed must hold slot 1 and slot ${slots}`)
    const placed = [...fixed, ...easy, ...hard]
    if (placed.length !== all.length || new Set(placed).size !== all.length || placed.some(slot => slot < 1 || slot > slots)) {
      faults.said.push(`fixed, easy and hard together must name every slot from 1 to ${slots} once`)
    }
    if (tall.some(slot => !fixed.includes(slot))) faults.said.push('every tall slot must be a fixed slot')
    for (const [word, slot] of [['gate', gate], ['challenge', challenge], ['wander', wander], ['bonus', bonus]] as const) {
      if (slot !== null && !fixed.includes(slot)) faults.said.push(`${word} must be a fixed slot, or none`)
    }
    if (keepsakes && keepsakes.some(slot => !drawn.includes(slot))) faults.said.push('keepsakes must be drawn slots (easy or hard)')
    if (tasks.some(slot => !drawn.includes(slot) || keepsakes?.includes(slot))) faults.said.push('tasks must be drawn slots that hold no keepsake')
    return { id, name, slots, fixed, tall, easy, hard, gate, challenge, wander, bonus, keepsakes, tasks }
  })
}

function readWorldBody(split: Split): PartReading<'world'> {
  return readSettingsKind('world', split, faults => {
    const id = faults.id('id')
    const name = faults.name('name', WORLD_NAME_MOST)
    const look = faults.word<WorldId>('look', WORLD_IDS)
    const section = faults.id('section')
    return id !== null && name !== null && look !== null && section !== null ? { id, name, look, section } : null
  })
}

/** Is this effect one the round's draw grows by weight? */
const isDrawnEffect = (effect: ItemEffect): boolean => (POWER_UP_KINDS as readonly string[]).includes(effect)

function readItemBody(split: Split): PartReading<'item'> {
  return readSettingsKind('item', split, faults => {
    const id = faults.id('id')
    const name = faults.name('name', ITEM_NAME_MOST)
    const does = faults.name('does', ITEM_DOES_MOST)
    const effect = faults.word<ItemEffect>('effect', ITEM_EFFECTS)
    const look = faults.word<ItemEffect>('look', ITEM_EFFECTS)
    const weight = faults.whole('weight', 0, ITEM_WEIGHT_MOST)
    if (effect !== null && weight !== null && weight > 0 && !isDrawnEffect(effect)) {
      faults.said.push(`weight is 0 to ${ITEM_WEIGHT_MOST}, and above 0 only for a power-up the round's draw grows; ${effect} needs weight 0`)
    }
    return id !== null && name !== null && does !== null && effect !== null && look !== null && weight !== null
      ? { id, name, does, effect, look, weight } : null
  })
}

function readMazeBody(split: Split): PartReading<'maze'> {
  return readSettingsKind('maze', split, (faults, rows) => {
    const id = faults.id('id')
    const name = faults.name('name', WORLD_NAME_MOST)
    const world = faults.word<WorldId>('world', WORLD_IDS)
    const clock = faults.whole('clock', MAZE_CLOCK_MIN, MAZE_CLOCK_MAX)
    const dark = faults.word<'yes' | 'no'>('dark', ['yes', 'no'])
    if (faults.settings.has('map') && !rows.length) faults.said.push('the map has no rows')
    if (id === null || name === null || world === null || clock === null || dark === null || !rows.length) return null
    const maze: MazeDefinition = { id, name, world, clock, map: rows, ...(dark === 'yes' ? { dark: true } : {}) }
    let problems: string[]
    try { problems = validateMaze(maze) } catch (error) { problems = [error instanceof Error ? error.message : String(error)] }
    faults.said.push(...problems.map(problem => problem.replace(new RegExp(`^${id}: `), '')))
    return maze
  })
}

function readKeepsakesBody(split: Split): PartReading<'keepsakes'> {
  return readSettingsKind('keepsakes', split, faults => {
    const id = faults.id('id')
    const lines = faults.settings.get('keepsake') ?? []
    if (lines.length && lines.length !== KEEPSAKES_IN_A_SET) faults.said.push(`a set holds exactly ${KEEPSAKES_IN_A_SET} keepsakes; it gives ${lines.length}`)
    const entries: KeepsakeEntry[] = []
    for (const { value, line } of lines) {
      const [look, ...words] = value.split(' ')
      const name = words.join(' ')
      if (!isKeepsakeLook(look.toLowerCase())) faults.said.push(`line ${line}: there is no keepsake look called ${quoted(look)}`)
      else if (!name || name.length > ITEM_NAME_MOST) faults.said.push(`line ${line}: a keepsake's name must be 1 to ${ITEM_NAME_MOST} characters, after its look`)
      else entries.push({ look: look.toLowerCase() as KeepsakeKind, name })
    }
    if (new Set(entries.map(entry => entry.look)).size !== entries.length) faults.said.push('a set never holds one look twice')
    return id !== null && entries.length === KEEPSAKES_IN_A_SET
      ? { id, keepsakes: entries as unknown as readonly [KeepsakeEntry, KeepsakeEntry, KeepsakeEntry] } : null
  })
}

function readOfferBody(split: Split): PartReading<'offer'> {
  return readSettingsKind('offer', split, faults => {
    const item = faults.id('item')
    const price = faults.whole('price', 1, PRICE_MOST)
    const world = faults.idOrAny('world')
    return item !== null && price !== null && world !== null ? { item, price, world } : null
  })
}

/** Points a part pays: in range and a whole multiple of SCORE_UNIT. */
function pointsOf(faults: Faults, name: string, value: string, least: number, most: number): number | null {
  const points = faults.whole(name, least, most, value)
  if (points !== null && points % SCORE_UNIT !== 0) { faults.said.push(`${name} must be a multiple of ${SCORE_UNIT}`); return null }
  return points
}

function readTaskBody(split: Split): PartReading<'task'> {
  return readSettingsKind('task', split, faults => {
    const id = faults.id('id')
    const word = faults.word<TaskWord>('word', TASK_WORDS)
    let count: number | null = null
    let seconds: number | null = null
    let pest: EnemyKind | null = null
    let whole = word !== null
    if (word !== null) {
      const rule = TASK_WORD_RULES[word]
      for (const [name, range] of [['count', rule.count], ['seconds', rule.seconds]] as const) {
        const given = faults.settings.has(name)
        if (range === null && given) { faults.said.push(`a ${word} task takes no ${name}`); whole = false }
        if (range !== null && !given) { faults.said.push(`a ${word} task needs a ${name}: line`); whole = false }
        if (range !== null && given) {
          const value = faults.whole(name, range[0], range[1])
          if (value === null) whole = false
          else if (name === 'count') count = value
          else seconds = value
        }
      }
      const pestGiven = faults.settings.has('pest')
      if (rule.pest && !pestGiven) { faults.said.push(`a ${word} task needs a pest: line`); whole = false }
      if (!rule.pest && pestGiven) { faults.said.push(`a ${word} task takes no pest`); whole = false }
      if (rule.pest && pestGiven) { pest = faults.word<EnemyKind>('pest', ENEMY_KINDS); if (pest === null) whole = false }
    }
    let reward: TaskRowReward | null = null
    const rewardText = faults.text('reward')
    if (rewardText !== null) {
      const [kind, first, second, more] = rewardText.split(' ')
      if (kind?.toLowerCase() === 'item' && first && second === undefined) {
        const item = first.toLowerCase()
        if (!PART_ID.test(item)) faults.said.push('reward item must name an item by its id, like reward: item clover')
        else if ((DEALT_POWER_UPS as readonly string[]).includes(item)) {
          // The plan deals these; a reward never does (SE#10, §1.148).
          faults.said.push(`${item} is dealt by the plan, never a task reward`)
        } else reward = { kind: 'item', item }
      } else if (kind?.toLowerCase() === 'points' && first && second && more === undefined) {
        const look = first.toLowerCase()
        if (!isTreatLook(look)) faults.said.push(`reward points must name a treat's look; there is none called ${quoted(first)}`)
        else {
          const value = pointsOf(faults, 'reward points', second, POINTS_LEAST, POINTS_MOST)
          if (value !== null) reward = { kind: 'points', look, value }
        }
      } else faults.said.push('reward must be item <item id> or points <treat look> <value>')
    }
    const world = faults.idOrAny('world')
    const tierText = faults.text('tier')
    const tier = tierText === null ? null : faults.word<SlotTier | 'any'>('tier', ['easy', 'hard', 'any'])
    return id !== null && word !== null && whole && reward !== null && world !== null && tier !== null
      ? { id, word, count, seconds, pest, reward, world, tier } : null
  })
}

function readLadderBody(split: Split): PartReading<'ladder'> {
  return readSettingsKind('ladder', split, faults => {
    const id = faults.id('id')
    const stepLines = faults.settings.get('step') ?? []
    if (stepLines.length && (stepLines.length < LADDER_STEPS_FEWEST || stepLines.length > LADDER_STEPS_MOST)) {
      faults.said.push(`a ladder has ${LADDER_STEPS_FEWEST} to ${LADDER_STEPS_MOST} steps; it gives ${stepLines.length}`)
    }
    const steps: LadderStep[] = []
    for (const { value, line } of stepLines) {
      const [look, points, more] = value.split(' ')
      if (!isTreatLook((look ?? '').toLowerCase()) || points === undefined || more !== undefined) {
        faults.said.push(`line ${line}: a step is a treat's look and its value, like step: clover-bun 300`)
        continue
      }
      const worth = pointsOf(faults, 'a step', points, POINTS_LEAST, POINTS_MOST)
      if (worth !== null) steps.push({ look: look.toLowerCase() as TreatKind, value: worth })
    }
    if (steps.some((step, index) => index > 0 && step.value <= steps[index - 1].value)) faults.said.push('each step must be worth more than the one before')
    let large: LadderLarge | null = null
    const largeText = faults.text('large')
    if (largeText !== null) {
      const [look, base, climb, more] = largeText.split(' ')
      if (!isTreatLook((look ?? '').toLowerCase()) || climb === undefined || more !== undefined) {
        faults.said.push('large is a treat\'s look, its base and what each climb adds, like large: meadow-hamper 5000 500')
      } else {
        const baseValue = pointsOf(faults, 'the large base', base, LARGE_BASE_LEAST, LARGE_BASE_MOST)
        const climbValue = pointsOf(faults, 'the large climb', climb, 0, LARGE_CLIMB_MOST)
        if (baseValue !== null && climbValue !== null) large = { look: look.toLowerCase() as TreatKind, base: baseValue, perClimb: climbValue }
      }
    }
    return id !== null && large !== null && steps.length === stepLines.length && steps.length >= LADDER_STEPS_FEWEST ? { id, steps, large } : null
  })
}

/** A round row's body is a hive tile's text, read by decodeRoundText. */
function readRoundBody(split: Split): PartReading<'round'> {
  const { definition, problems } = decodeRoundText(split.body.map(entry => entry.text).join('\n'))
  if (!definition) return refused('round', problems)
  if (definition.kind !== 'normal' && definition.kind !== 'bonus' && definition.kind !== 'gem') {
    return refused('round', [`${definition.id}: a round row is a normal, bonus or gem round; a ${definition.kind} room is a ${definition.kind} row`])
  }
  return read('round', definition)
}

/** A boss row: its boss, class and health, then its room as a hive tile's text. */
function readBossBody(split: Split): PartReading<'boss'> {
  const own: Split['body'][number][] = []
  const room: Split['body'][number][] = []
  for (const entry of split.body) {
    const setting = SETTING.exec(entry.text.trim())
    if (setting && BOSS_SETTINGS.includes(setting[1].toLowerCase())) own.push(entry)
    else room.push(entry)
  }
  const { settings, problems } = settingsOf(own, BOSS_SETTINGS, [], false)
  const faults = new Faults(settings)
  faults.said.push(...problems)
  faults.missing(['boss', 'class'])
  const boss = faults.word<BossKind>('boss', BOSS_KINDS)
  const bossClass = faults.word<BossClass>('class', ['main', 'intermittent'])
  const health = faults.settings.has('health') ? faults.whole('health', BOSS_HEALTH_LEAST, BOSS_HEALTH_MOST) : null
  const decoded = decodeRoundText(room.map(entry => entry.text).join('\n'))
  const id = decoded.definition?.id ?? null
  const roomProblems = [...decoded.problems]
  let definition: RoundDefinition | null = null
  if (decoded.definition) {
    if (decoded.definition.kind !== 'boss') roomProblems.push(`${decoded.definition.id}: a boss row's room is kind boss`)
    else if (boss !== null) {
      definition = { ...decoded.definition, bossKind: boss }
      roomProblems.push(...validateRound(definition))
    }
  }
  const all = [...named(id, 'boss', faults.said), ...roomProblems]
  if (all.length || boss === null || bossClass === null || !definition || (faults.settings.has('health') && health === null)) {
    return refused('boss', all.length ? all : named(id, 'boss', ['the row is not whole']))
  }
  return read('boss', { class: bossClass, health, room: definition })
}

type BodyReader = { [K in PartKind]: (split: Split) => PartReading<K> }
const BODY_READERS: BodyReader = {
  round: readRoundBody,
  place: readPlaceBody,
  section: readSectionBody,
  world: readWorldBody,
  item: readItemBody,
  boss: readBossBody,
  maze: readMazeBody,
  keepsakes: readKeepsakesBody,
  offer: readOfferBody,
  task: readTaskBody,
  ladder: readLadderBody,
}

/** Any row, by its header. Text with no `bubblebee:<kind> 1` header is refused (§0 rule 7). */
export function readPartText(text: string): PartReading {
  const split = splitRow(text)
  if (split.problems.length || split.kind === null) return refused(split.kind, split.problems)
  return BODY_READERS[split.kind](split) as PartReading
}

/** A row of one kind: its header must name that kind. */
function readOne<K extends PartKind>(kind: K, text: string): PartReading<K> {
  const split = splitRow(text)
  if (split.problems.length) return refused<K>(split.kind === kind ? kind : null, split.problems)
  if (split.kind !== kind) return refused<K>(null, [`${kind}: the header names a ${split.kind} row, not a ${kind} row`])
  return (BODY_READERS[kind] as (split: Split) => PartReading<K>)(split)
}

export function readRound(text: string): PartReading<'round'> { return readOne('round', text) }
export function readPlace(text: string): PartReading<'place'> { return readOne('place', text) }
export function readSection(text: string): PartReading<'section'> { return readOne('section', text) }
export function readWorld(text: string): PartReading<'world'> { return readOne('world', text) }
export function readItem(text: string): PartReading<'item'> { return readOne('item', text) }
export function readBoss(text: string): PartReading<'boss'> { return readOne('boss', text) }
export function readMaze(text: string): PartReading<'maze'> { return readOne('maze', text) }
export function readKeepsakes(text: string): PartReading<'keepsakes'> { return readOne('keepsakes', text) }
export function readOffer(text: string): PartReading<'offer'> { return readOne('offer', text) }
export function readTask(text: string): PartReading<'task'> { return readOne('task', text) }
export function readLadder(text: string): PartReading<'ladder'> { return readOne('ladder', text) }

/** A row's id: '' for place and offer rows, which have none. */
export function partIdOf<K extends PartKind>(kind: K, value: PartValue[K]): string {
  const part = { kind, value } as { [P in PartKind]: { kind: P; value: PartValue[P] } }[PartKind]
  switch (part.kind) {
    case 'round': return part.value.id
    case 'boss': return part.value.room.id
    case 'place':
    case 'offer':
      return ''
    case 'section':
    case 'world':
    case 'item':
    case 'maze':
    case 'keepsakes':
    case 'task':
    case 'ladder':
      return part.value.id
    default: {
      const unhandled: never = part
      return String(unhandled)
    }
  }
}
