// games/solomon/parts/content-members.ts
//
// The strict readers of the Tower's member texts: a world, a foe, an item, a
// tune. Each is read whole or refused whole with one code and the line it was
// found on. A member is canonical text, so one member has one signature:
//
//   - the first line is its meaning and version (`solomon:foe 1`);
//   - LF line ends, no tabs, no trailing spaces, no blank lines, one final LF;
//   - then its fields, each `word value`, in the family's fixed order, each
//     once (a field marked optional may be left out);
//   - a tune then carries its score as lines that start with `|`;
//   - then `end`, and nothing after it.
//
// The writers below give the one text a value is written as; reading it back
// gives the same value. A room is read by rooms/tower-format.ts, not here.

import {
  CHARM_EFFECTS, DANGER_WORDS, ENEMY_KINDS, ITEM_KINDS, OFFER_EFFECTS, SKILL_COUNTERS, WORLD_LOOKS,
  type CharmEffect, type DangerWord, type EnemyKind, type OfferEffect, type SkillCounter, type WorldLook,
} from '../rooms/room-format.js'
import {
  FOE_MEANING, ITEM_MEANING, MEMBER_ID, MEMBER_LIMITS, TOWER_WORLD_MEANING, TUNE_MEANING, type Refusal,
} from './content-words.js'

/** One keepsake piece: found in a pool room's deep slot. */
export interface Piece { readonly id: string; readonly name: string; readonly look: string }

export interface TowerWorldMember {
  readonly id: string
  readonly name: string
  readonly storey: 1 | 2 | 3 | 4 | 5
  readonly look: WorldLook
  readonly danger: DangerWord
  readonly candle: number
  /** A tune member's id, or none. */
  readonly tune: string | null
  /** The world's keepsake set: three pieces, and what a whole set unlocks. */
  readonly set: {
    readonly id: string
    readonly name: string
    readonly pieces: readonly [Piece, Piece, Piece]
    readonly unlock: { readonly kind: 'offer' | 'look'; readonly id: string }
  }
}

export interface FoeMember {
  readonly id: string
  readonly name: string
  readonly note: string
  /** The game's own behaviour it wears: never a new one. */
  readonly behaviour: EnemyKind
  readonly look: string
  /** A scale on the behaviour's speed, 0.6..1.6. */
  readonly speed: number
  /** Seconds before it moves, 0..3. */
  readonly wake: number
}

export interface ItemMember {
  readonly id: string
  readonly name: string
  readonly note: string
  readonly look: string
  readonly offer?: { readonly effect: OfferEffect; readonly amount: number; readonly price: number; readonly unlockedBy: string | null }
  readonly charm?: { readonly effect: CharmEffect; readonly counter: SkillCounter; readonly count: number }
}

export interface TuneMember {
  readonly id: string
  readonly name: string
  /** What it plays for: a world id, or a place. */
  readonly for: string
  /** The score, its lines joined by LF, read by the sound lane's tune reader. */
  readonly text: string
}

export type MemberReading =
  | { readonly ok: true; readonly meaning: string; readonly value: TowerWorldMember | FoeMember | ItemMember | TuneMember }
  | { readonly ok: false; readonly code: string; readonly line: number }

/** Foe ids bound to the game's own behaviour and tuning: a member may wear one
 *  only when the game itself supplies it (the admission refuses any other). */
export const PERSISTED_FOE_IDS: ReadonlySet<string> = new Set<string>([...ENEMY_KINDS, 'guard', 'prowler', 'flitter'])
/** Item ids that are the engine's own kinds: the same rule as the foes. */
export const PERSISTED_ITEM_IDS: ReadonlySet<string> = new Set<string>(ITEM_KINDS)

/** The words a foe's look may be: each a picture the foe portrait painter
 *  draws (art/foe-sprites.ts FOE_LOOKS), and the engine's own kind words,
 *  which draw as themselves. Closed: a look no painter knows is refused. */
export const FOE_LOOK_WORDS: ReadonlySet<string> = new Set<string>([
  ...ENEMY_KINDS,
  'bramble-imp', 'kiln-face', 'slag-tortoise', 'flint-hare', 'murk', 'dusk-owlet', 'fizz', 'echo', 'watch-glyph',
  'echo-rift', 'hare-warren',
])
/** The words an item's (or a keepsake piece's) look may be: the engine's item
 *  kinds, the six skills, every icon the item painter draws by name, and the
 *  other spellings it draws each of them by (art/item-sprites.ts
 *  ITEM_ICON_LOOKS). Closed, as the foes' are. */
export const ITEM_LOOK_WORDS: ReadonlySet<string> = new Set<string>([
  ...ITEM_KINDS,
  'stand', 'ward', 'sickle', 'ember', 'sling', 'hold',
  'glint-purse', 'glint', 'wand', 'ember-shot', 'masons-thimble', 'plumb-bob', 'hazel-fork', 'unsinged-glove',
  'slow-wick', 'moon-bow', 'sun-prism', 'coal-acorn', 'key-whistle', 'ward-stone', 'damp-wick', 'copper-trowel', 'seed-tin', 'twine-ball', 'glazed-cup',
  'kiln-cone', 'potters-rib', 'sea-glass', 'cork-float', 'whelk-horn', 'brass-cog', 'winding-crank',
  'jewellers-loupe', 'wick-spool', 'brass-snuffer', 'flint-striker',
  'offer-life', 'spare-candle', 'offer-embers', 'ember-jar', 'brimming-jar', 'offer-wax-drop', 'wax-drop', 'half-drop',
  'offer-ward', 'offer-key-finder', 'offer-slow-sand', 'offer-chime', 'chime', 'wisp', 'hex-gem', 'gem', 'purse',
  'tinder-roll', 'glyph', 'star-chart', 'kite', 'sun-dial', 'moon-dial', 'keeper', 'the-keeper', 'embers', 'ammo',
  'lantern', 'thimble', 'mason-thimble', 'glove', 'fork', 'jewelers-loupe', 'loupe', 'potter-rib', 'cog', 'crank', 'spool',
  'snuffer', 'striker', 'trowel', 'stillflame', 'kindle-ring', 'ward-of-the-wright', 'the-stand', 'sickle-of-the-sun',
  'tideglass-sling',
])

const VERSION = 1
const NAME_MAX = 40
const NOTE_MAX = 160
const TENTHS = 10
const SPEED_MIN_TENTHS = 6
const SPEED_MAX_TENTHS = 16
const WAKE_MAX_TENTHS = 30
const STOREY_MAX = 5
const CANDLE_MIN = 2000
const CANDLE_MAX = 10000
const AMOUNT_MAX = 9
const PRICE_MAX = 99
const CHARM_COUNT_MAX = 50
const NUMBER_DIGITS_MAX = 6
const OFFER_WORDS = 4
const CHARM_WORDS = 3
const SET_HEAD_WORDS = 1
const PIECE_HEAD_WORDS = 2
const UNLOCK_WORDS = 2
/** Written where an optional id is absent. */
const NONE = '-'
const END = 'end'
/** A score line: `|` alone for an empty line, else `| ` and the line. */
const SCORE_MARK = '|'
const SCORE_LEAD = '| '

const FIRST_LINE = /^([a-z][a-z0-9-]*:[a-z][a-z0-9-]*) (0|[1-9][0-9]*)$/
const INTEGER = /^(0|[1-9][0-9]*)$/
const DECIMAL = /^(0|[1-9][0-9]*)(\.[1-9])?$/
const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]/
const UNLOCK_KINDS: readonly ('offer' | 'look')[] = ['offer', 'look']

const ENEMY_WORDS: readonly EnemyKind[] = [...ENEMY_KINDS]

type Refused = { readonly ok: false; readonly code: Refusal; readonly line: number }
type Read<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: Refusal }

const took = <T>(value: T): Read<T> => ({ ok: true, value })
const fails = (code: Refusal): Read<never> => ({ ok: false, code })

// ── values ──────────────────────────────────────────────────────────────────

const readId = (persisted: ReadonlySet<string> | null) => (value: string): Read<string> =>
  MEMBER_ID.test(value) || persisted?.has(value) ? took(value) : fails('bad-id')

/** A look names a painter by one of its own words: a closed list, so a part
 *  is never drawn as another one. The list is the family's (FOE_LOOK_WORDS,
 *  ITEM_LOOK_WORDS); any other word is refused. */
const readLook = (words: ReadonlySet<string>) => (value: string): Read<string> =>
  words.has(value) ? took(value) : fails('bad-word')
const readFoeLook = readLook(FOE_LOOK_WORDS)
const readItemLook = readLook(ITEM_LOOK_WORDS)

const readText = (max: number) => (value: string): Read<string> => {
  const length = [...value].length
  return length < 1 || length > max || CONTROL.test(value) || value.includes('  ') ? fails('bad-text') : took(value)
}
const readName = readText(NAME_MAX)
const readNote = readText(NOTE_MAX)

const readWord = <W extends string>(words: readonly W[]) => (value: string): Read<W> =>
  (words as readonly string[]).includes(value) ? took(value as W) : fails('bad-word')

const readInteger = (min: number, max: number) => (value: string): Read<number> => {
  if (value.length > NUMBER_DIGITS_MAX || !INTEGER.test(value)) return fails('bad-number')
  const number = Number(value)
  return number >= min && number <= max ? took(number) : fails('bad-number')
}

/** A number in tenths, written plainly: `1`, `0.6`, never `1.0` or `.6`. */
const readTenths = (minTenths: number, maxTenths: number) => (value: string): Read<number> => {
  const match = value.length <= NUMBER_DIGITS_MAX ? DECIMAL.exec(value) : null
  if (!match) return fails('bad-number')
  const tenths = Number(match[1]) * TENTHS + (match[2] ? Number(match[2].slice(1)) : 0)
  return tenths >= minTenths && tenths <= maxTenths ? took(tenths / TENTHS) : fails('bad-number')
}

const tenthsText = (value: number): string => {
  const tenths = Math.round(value * TENTHS)
  const whole = Math.floor(tenths / TENTHS)
  const part = tenths % TENTHS
  return part === 0 ? String(whole) : `${whole}.${part}`
}

/** Exactly `count` words, one space between each. */
const wordsOf = (value: string, count: number): string[] | null => {
  const words = value.split(' ')
  return words.length === count && words.every(word => word.length > 0) ? words : null
}

/** The first words, then the rest of the line as one text. */
const headAndRest = (value: string, head: number): { words: string[]; rest: string } | null => {
  const words: string[] = []
  let rest = value
  for (let at = 0; at < head; at++) {
    const space = rest.indexOf(' ')
    if (space <= 0) return null
    words.push(rest.slice(0, space))
    rest = rest.slice(space + 1)
  }
  return { words, rest }
}

// ── one field at a time ─────────────────────────────────────────────────────

interface FieldRule {
  readonly word: string
  readonly optional?: true
  read(value: string): Read<unknown>
}

const field = (word: string, read: (value: string) => Read<unknown>, optional = false): FieldRule =>
  optional ? { word, read, optional: true } : { word, read }

/** The lines of a text, or why it is not canonical. Line numbers start at 1. */
function linesOf(text: string): string[] | Refused {
  if (!text.endsWith('\n')) return { ok: false, code: 'bad-text', line: text.split('\n').length }
  const lines = text.slice(0, -1).split('\n')
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at]
    // A score line keeps its own indentation after `| `; no line starts or ends with a space.
    if (line.length === 0 || line.includes('\r') || line.includes('\t') || line.startsWith(' ') || line.endsWith(' ')) {
      return { ok: false, code: 'bad-text', line: at + 1 }
    }
  }
  return lines
}

/** Reads the fields in order from line `start`; answers the values by word, the next line, or a refusal. */
function readFields(lines: readonly string[], start: number, rules: readonly FieldRule[], vocabulary: ReadonlySet<string>):
  { readonly values: unknown[]; readonly next: number } | Refused {
  const values: unknown[] = []
  let at = start
  for (const rule of rules) {
    const line = lines[at]
    const space = line === undefined ? -1 : line.indexOf(' ')
    const word = line === undefined ? '' : space < 0 ? line : line.slice(0, space)
    if (word !== rule.word) {
      if (rule.optional) { values.push(undefined); continue }
      if (line === undefined) return { ok: false, code: 'bad-text', line: lines.length }
      return { ok: false, code: vocabulary.has(word) ? 'bad-text' : 'unknown-field', line: at + 1 }
    }
    if (space < 0) return { ok: false, code: 'bad-text', line: at + 1 }
    const read = rule.read(line.slice(space + 1))
    if (!read.ok) return { ok: false, code: read.code, line: at + 1 }
    values.push(read.value)
    at++
  }
  return { values, next: at }
}

/** `end` must be the line at `at`, and the last line. */
function readEnd(lines: readonly string[], at: number, vocabulary: ReadonlySet<string>): Refused | null {
  const line = lines[at]
  if (line === END && at === lines.length - 1) return null
  if (line === undefined) return { ok: false, code: 'bad-text', line: lines.length }
  if (line === END) return { ok: false, code: 'bad-text', line: at + 2 }
  const space = line.indexOf(' ')
  const word = space < 0 ? line : line.slice(0, space)
  return { ok: false, code: vocabulary.has(word) || line.startsWith(SCORE_MARK) ? 'bad-text' : 'unknown-field', line: at + 1 }
}

const vocabularyOf = (rules: readonly FieldRule[]): ReadonlySet<string> => new Set([...rules.map(rule => rule.word), END])

// ── the families ────────────────────────────────────────────────────────────

const FOE_RULES: readonly FieldRule[] = [
  field('id', readId(PERSISTED_FOE_IDS)),
  field('name', readName),
  field('note', readNote),
  field('behaviour', readWord(ENEMY_WORDS)),
  field('look', readFoeLook),
  field('speed', readTenths(SPEED_MIN_TENTHS, SPEED_MAX_TENTHS)),
  field('wake', readTenths(0, WAKE_MAX_TENTHS)),
]

const readOffer = (value: string): Read<ItemMember['offer']> => {
  const words = wordsOf(value, OFFER_WORDS)
  if (!words) return fails('bad-text')
  const effect = readWord(OFFER_EFFECTS)(words[0])
  if (!effect.ok) return effect
  const amount = readInteger(1, AMOUNT_MAX)(words[1])
  if (!amount.ok) return amount
  const price = readInteger(1, PRICE_MAX)(words[2])
  if (!price.ok) return price
  if (words[3] === NONE) return took({ effect: effect.value, amount: amount.value, price: price.value, unlockedBy: null })
  const unlockedBy = readId(null)(words[3])
  if (!unlockedBy.ok) return unlockedBy
  return took({ effect: effect.value, amount: amount.value, price: price.value, unlockedBy: unlockedBy.value })
}

const readCharm = (value: string): Read<ItemMember['charm']> => {
  const words = wordsOf(value, CHARM_WORDS)
  if (!words) return fails('bad-text')
  const effect = readWord(CHARM_EFFECTS)(words[0])
  if (!effect.ok) return effect
  const counter = readWord(SKILL_COUNTERS)(words[1])
  if (!counter.ok) return counter
  const count = readInteger(1, CHARM_COUNT_MAX)(words[2])
  if (!count.ok) return count
  return took({ effect: effect.value, counter: counter.value, count: count.value })
}

const ITEM_RULES: readonly FieldRule[] = [
  field('id', readId(PERSISTED_ITEM_IDS)),
  field('name', readName),
  field('note', readNote),
  field('look', readItemLook),
  field('offer', readOffer, true),
  field('charm', readCharm, true),
]

const readOptionalId = (value: string): Read<string | null> => (value === NONE ? took(null) : readId(null)(value))

const readSet = (value: string): Read<{ id: string; name: string }> => {
  const split = headAndRest(value, SET_HEAD_WORDS)
  if (!split) return fails('bad-text')
  const id = readId(null)(split.words[0])
  if (!id.ok) return id
  const name = readName(split.rest)
  if (!name.ok) return name
  return took({ id: id.value, name: name.value })
}

const readPiece = (value: string): Read<Piece> => {
  const split = headAndRest(value, PIECE_HEAD_WORDS)
  if (!split) return fails('bad-text')
  const id = readId(null)(split.words[0])
  if (!id.ok) return id
  const look = readItemLook(split.words[1])
  if (!look.ok) return look
  const name = readName(split.rest)
  if (!name.ok) return name
  return took({ id: id.value, name: name.value, look: look.value })
}

const readUnlock = (value: string): Read<{ kind: 'offer' | 'look'; id: string }> => {
  const words = wordsOf(value, UNLOCK_WORDS)
  if (!words) return fails('bad-text')
  const kind = readWord(UNLOCK_KINDS)(words[0])
  if (!kind.ok) return kind
  const id = readId(null)(words[1])
  if (!id.ok) return id
  return took({ kind: kind.value, id: id.value })
}

const WORLD_RULES: readonly FieldRule[] = [
  field('id', readId(null)),
  field('name', readName),
  field('storey', readInteger(1, STOREY_MAX)),
  field('look', readWord(WORLD_LOOKS)),
  field('danger', readWord(DANGER_WORDS)),
  field('candle', readInteger(CANDLE_MIN, CANDLE_MAX)),
  field('tune', readOptionalId),
  field('set', readSet),
  field('piece', readPiece),
  field('piece', readPiece),
  field('piece', readPiece),
  field('unlock', readUnlock),
]

const TUNE_RULES: readonly FieldRule[] = [
  field('id', readId(null)),
  field('name', readName),
  field('for', readId(null)),
]

const FOE_WORDS = vocabularyOf(FOE_RULES)
const ITEM_WORDS = vocabularyOf(ITEM_RULES)
const WORLD_WORDS = vocabularyOf(WORLD_RULES)
const TUNE_WORDS = vocabularyOf(TUNE_RULES)

const byteLength = (text: string): number => new TextEncoder().encode(text).byteLength

/** The meaning a member text's first line names, or null when the line is not `<meaning> <version>`. */
export function memberMeaningOf(text: string): string | null {
  const end = text.indexOf('\n')
  const match = FIRST_LINE.exec(end < 0 ? text : text.slice(0, end))
  return match ? match[1] : null
}

/** Reads one member text by its first line's meaning. */
export function readMember(text: string): MemberReading {
  const carriage = text.indexOf('\r')
  if (carriage >= 0) return { ok: false, code: 'bad-text', line: text.slice(0, carriage).split('\n').length }
  const end = text.indexOf('\n')
  const first = FIRST_LINE.exec(end < 0 ? text : text.slice(0, end))
  if (!first || Number(first[2]) !== VERSION) return { ok: false, code: 'wrong-key', line: 1 }
  const meaning = first[1]
  const reader = READERS.get(meaning)
  const limit = MEMBER_LIMITS[meaning]
  if (!reader || limit === undefined) return { ok: false, code: 'wrong-key', line: 1 }
  if (byteLength(text) > limit) return { ok: false, code: 'too-large', line: 1 }
  const lines = linesOf(text)
  return Array.isArray(lines) ? reader(lines) : lines
}

function readFoe(lines: readonly string[]): MemberReading {
  const fields = readFields(lines, 1, FOE_RULES, FOE_WORDS)
  if ('ok' in fields) return fields
  const ended = readEnd(lines, fields.next, FOE_WORDS)
  if (ended) return ended
  const [id, name, note, behaviour, look, speed, wake] = fields.values as [string, string, string, EnemyKind, string, number, number]
  return { ok: true, meaning: FOE_MEANING, value: { id, name, note, behaviour, look, speed, wake } }
}

function readItem(lines: readonly string[]): MemberReading {
  const fields = readFields(lines, 1, ITEM_RULES, ITEM_WORDS)
  if ('ok' in fields) return fields
  const ended = readEnd(lines, fields.next, ITEM_WORDS)
  if (ended) return ended
  const [id, name, note, look, offer, charm] = fields.values as [string, string, string, string, ItemMember['offer'], ItemMember['charm']]
  const value: ItemMember = { id, name, note, look, ...(offer ? { offer } : {}), ...(charm ? { charm } : {}) }
  return { ok: true, meaning: ITEM_MEANING, value }
}

function readWorld(lines: readonly string[]): MemberReading {
  const fields = readFields(lines, 1, WORLD_RULES, WORLD_WORDS)
  if ('ok' in fields) return fields
  const ended = readEnd(lines, fields.next, WORLD_WORDS)
  if (ended) return ended
  const [id, name, storey, look, danger, candle, tune, set, first, second, third, unlock] = fields.values as [
    string, string, 1 | 2 | 3 | 4 | 5, WorldLook, DangerWord, number, string | null, { id: string; name: string }, Piece, Piece, Piece,
    { kind: 'offer' | 'look'; id: string },
  ]
  const value: TowerWorldMember = {
    id, name, storey, look, danger, candle, tune,
    set: { id: set.id, name: set.name, pieces: [first, second, third], unlock },
  }
  return { ok: true, meaning: TOWER_WORLD_MEANING, value }
}

function readTuneMember(lines: readonly string[]): MemberReading {
  const fields = readFields(lines, 1, TUNE_RULES, TUNE_WORDS)
  if ('ok' in fields) return fields
  const score: string[] = []
  let at = fields.next
  for (; at < lines.length; at++) {
    const line = lines[at]
    if (line === SCORE_MARK) score.push('')
    else if (line.startsWith(SCORE_LEAD)) score.push(line.slice(SCORE_LEAD.length))
    else break
  }
  if (score.length === 0) return { ok: false, code: 'bad-text', line: Math.min(at + 1, lines.length) }
  const ended = readEnd(lines, at, TUNE_WORDS)
  if (ended) return ended
  const [id, name, cue] = fields.values as [string, string, string]
  return { ok: true, meaning: TUNE_MEANING, value: { id, name, for: cue, text: score.join('\n') } }
}

/** The families read here, by meaning. */
const READERS: ReadonlyMap<string, (lines: readonly string[]) => MemberReading> = new Map([
  [FOE_MEANING, readFoe],
  [ITEM_MEANING, readItem],
  [TOWER_WORLD_MEANING, readWorld],
  [TUNE_MEANING, readTuneMember],
])

// ── the writers ─────────────────────────────────────────────────────────────

const textOf = (meaning: string, lines: readonly string[]): string => [`${meaning} ${VERSION}`, ...lines, END].join('\n') + '\n'

/** A foe's one text. */
export function writeFoeMember(foe: FoeMember): string {
  return textOf(FOE_MEANING, [
    `id ${foe.id}`, `name ${foe.name}`, `note ${foe.note}`, `behaviour ${foe.behaviour}`, `look ${foe.look}`,
    `speed ${tenthsText(foe.speed)}`, `wake ${tenthsText(foe.wake)}`,
  ])
}

/** An item's one text. */
export function writeItemMember(item: ItemMember): string {
  const lines = [`id ${item.id}`, `name ${item.name}`, `note ${item.note}`, `look ${item.look}`]
  if (item.offer) lines.push(`offer ${item.offer.effect} ${item.offer.amount} ${item.offer.price} ${item.offer.unlockedBy ?? NONE}`)
  if (item.charm) lines.push(`charm ${item.charm.effect} ${item.charm.counter} ${item.charm.count}`)
  return textOf(ITEM_MEANING, lines)
}

/** A world's one text. */
export function writeWorldMember(world: TowerWorldMember): string {
  return textOf(TOWER_WORLD_MEANING, [
    `id ${world.id}`, `name ${world.name}`, `storey ${world.storey}`, `look ${world.look}`, `danger ${world.danger}`,
    `candle ${world.candle}`, `tune ${world.tune ?? NONE}`, `set ${world.set.id} ${world.set.name}`,
    ...world.set.pieces.map(piece => `piece ${piece.id} ${piece.look} ${piece.name}`),
    `unlock ${world.set.unlock.kind} ${world.set.unlock.id}`,
  ])
}

/** A tune's one text. */
export function writeTuneMember(tune: TuneMember): string {
  return textOf(TUNE_MEANING, [
    `id ${tune.id}`, `name ${tune.name}`, `for ${tune.for}`,
    ...tune.text.split('\n').map(line => (line.length === 0 ? SCORE_MARK : `${SCORE_LEAD}${line}`)),
  ])
}
