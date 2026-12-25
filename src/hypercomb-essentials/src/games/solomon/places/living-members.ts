// games/solomon/places/living-members.ts
//
// The living world's member texts: a person, a secret, a stage of a place, a
// find. Each is a member of its own pool of meaning, named by its signature,
// left by anyone on their own host and read as the union of the hosts a hive
// follows (documentation/solomon-living-world.md). A walked world picks up the
// members that name it.
//
// A member is canonical text, so one member has one signature:
//
//   - the first line is its meaning and version (`solomon:world-secret 1`);
//   - the second line is its value as JSON, with every field present, in the
//     family's fixed order, with no space that is not inside a text;
//   - one final LF, and nothing after it.
//
// `readLivingMember` takes only that text and refuses anything else whole,
// with one code. `draftLivingMember` is for a person writing one by hand: it
// takes the same header and any JSON layout, checks it as strictly, and
// answers the canonical text to leave in the pool.

import { TREASURE_KINDS, type TreasureKind } from './look-words.js'
import {
  ACTIVITIES, DAY_PHASES, PROP_LOOKS, SECRET_VERBS, WEATHERS,
  type LivingFind, type LivingHint, type LivingNeed, type LivingPerson, type LivingProp, type LivingSecret, type LivingStage,
  type LivingStop, type SecretTier,
} from './living-world.js'
import type { StoryWhen } from './story-when.js'
import {
  FIND_MEANING, LIVING_MEANINGS, PERSON_MEANING, SECRET_MEANING, STAGE_MEANING,
  type LivingMeaning, type Refusal,
} from '../parts/content-words.js'

export { FIND_MEANING, LIVING_MEANINGS, PERSON_MEANING, SECRET_MEANING, STAGE_MEANING, type LivingMeaning }

const KILOBYTE = 1024
export const LIVING_LIMITS: Readonly<Record<LivingMeaning, number>> = Object.freeze({
  [PERSON_MEANING]: 6 * KILOBYTE,
  [SECRET_MEANING]: 6 * KILOBYTE,
  [STAGE_MEANING]: 4 * KILOBYTE,
  [FIND_MEANING]: 2 * KILOBYTE,
})

export type LivingValue = LivingPerson | LivingSecret | LivingStage | LivingFind
export type LivingReading =
  | { readonly ok: true; readonly meaning: LivingMeaning; readonly value: LivingValue; readonly text: string }
  | { readonly ok: false; readonly code: Refusal }

const VERSION = 1
const ID = /^[a-z][a-z0-9-]{1,31}$/
const WORLD = /^[a-z0-9-]{1,64}$/
/** `<world>/<resident>`. */
const WHO = /^[a-z0-9-]{1,64}\/[a-z][a-z0-9-]{0,47}$/
const COLOR = /^#[0-9a-f]{6}$/
const HEARD = /^[a-z][a-z0-9-]{1,31}\.[0-9]$/
const FACT = /^[a-z0-9:#./-]{1,96}$/
const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]/
const NAME_MAX = 40, LINE_MAX = 240, WORDS_MAX = 480
const COORD_MAX = 256, REACH_MAX = 6, STILL_MAX = 60, DAYS_MAX = 99, STEP_MAX = 12
const NEEDS_MAX = 8, HINTS_MAX = 6, STOPS_MAX = 12, LINES_MAX = 8, PROPS_MAX = 12, ITEMS_MAX = 5, TRAIL_MAX = 6
const WHEN_DEPTH = 4, WHEN_CHILDREN = 6

class Bad extends Error {
  readonly code: Refusal
  constructor(code: Refusal) { super(code); this.code = code }
}
const bad = (code: Refusal): never => { throw new Bad(code) }

type Fields = Record<string, unknown>
/** An object with exactly these fields; `optional` ones may be left out. */
function fields(value: unknown, required: readonly string[], optional: readonly string[] = []): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return bad('bad-text')
  const record = value as Fields
  for (const key of Object.keys(record)) if (!required.includes(key) && !optional.includes(key)) bad('unknown-field')
  for (const key of required) if (!(key in record)) bad('bad-text')
  return record
}
function text(value: unknown, max: number, min = 1): string {
  if (typeof value !== 'string') return bad('bad-text')
  const length = [...value].length
  if (length < min || length > max || CONTROL.test(value) || value !== value.trim()) bad('bad-text')
  return value
}
function shaped(value: unknown, shape: RegExp): string {
  return typeof value === 'string' && shape.test(value) ? value : bad('bad-id')
}
function word<W extends string>(value: unknown, words: readonly W[]): W {
  return typeof value === 'string' && (words as readonly string[]).includes(value) ? value as W : bad('bad-word')
}
function whole(value: unknown, min: number, max: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : bad('bad-number')
}
/** A number in halves: a cell, or the middle of one. */
function halves(value: unknown, min: number, max: number): number {
  return typeof value === 'number' && Number.isInteger(value * 2) && value >= min && value <= max ? value : bad('bad-number')
}
function list<T>(value: unknown, max: number, read: (entry: unknown) => T, min = 0): T[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) return bad('bad-text')
  return value.map(read)
}
const spot = (value: unknown): readonly [number, number] => {
  if (!Array.isArray(value) || value.length !== 2) return bad('bad-number')
  return [halves(value[0], 0, COORD_MAX), halves(value[1], 0, COORD_MAX)]
}

function when(value: unknown, depth = 0): StoryWhen {
  if (depth > WHEN_DEPTH) return bad('bad-text')
  if (!value || typeof value !== 'object' || Array.isArray(value)) return bad('bad-text')
  const keys = Object.keys(value)
  if (keys.length !== 1) return bad('unknown-field')
  const key = keys[0]!, inner = (value as Fields)[key]
  if (key === 'knows') return { knows: shaped(inner, FACT) }
  if (key === 'done') return { done: shaped(inner, FACT) }
  if (key === 'not') return { not: when(inner, depth + 1) }
  if (key === 'all' || key === 'any') {
    const children = list(inner, WHEN_CHILDREN, child => when(child, depth + 1))
    return key === 'all' ? { all: children } : { any: children }
  }
  if (key === 'has') {
    const piece = fields(inner, ['kind'], ['point'])
    const kind = word(piece['kind'], ['triangle', 'hexagon', 'star'] as const)
    if (kind === 'triangle') return { has: { kind, point: whole(piece['point'], 0, 5) } } as StoryWhen
    if ('point' in piece) bad('unknown-field')
    return { has: { kind } } as StoryWhen
  }
  return bad('unknown-field')
}

function need(value: unknown): LivingNeed {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return bad('bad-text')
  const record = value as Fields
  if ('stage' in record) {
    fields(record, ['stage', 'min'])
    return { stage: shaped(record['stage'], WHO), min: whole(record['min'], 1, STEP_MAX) }
  }
  const keys = Object.keys(record)
  if (keys.length !== 1) return bad('unknown-field')
  const key = keys[0]!, inner = record[key]
  if (key === 'phase') return { phase: list(inner, DAY_PHASES.length, entry => word(entry, DAY_PHASES), 1) }
  if (key === 'weather') return { weather: list(inner, WEATHERS.length, entry => word(entry, WEATHERS), 1) }
  if (key === 'heard') return { heard: shaped(inner, HEARD) }
  if (key === 'secret') return { secret: shaped(inner, ID) }
  if (key === 'days') return { days: whole(inner, 1, DAYS_MAX) }
  if (key === 'story') return { story: when(inner) }
  if (key === 'still') return { still: whole(inner, 1, STILL_MAX) }
  if (key === 'beside') return { beside: shaped(inner, WHO) }
  if (key === 'trail') return { trail: list(inner, TRAIL_MAX, spot, 2) }
  return bad('unknown-field')
}
/** What must hold, each need asked once: the same need twice is refused. */
function needs(value: unknown): LivingNeed[] {
  const all = list(value, NEEDS_MAX, need)
  return new Set(all.map(entry => JSON.stringify(entry))).size === all.length ? all : bad('bad-text')
}
const items = (value: unknown): { kind: TreasureKind; name: string }[] => list(value, ITEMS_MAX, entry => {
  const item = fields(entry, ['kind', 'name'])
  return { kind: word(item['kind'], TREASURE_KINDS), name: text(item['name'], NAME_MAX) }
})

function stop(value: unknown): LivingStop {
  const record = fields(value, ['hour', 'world', 'x', 'y', 'doing'], ['says', 'via', 'from'])
  return {
    hour: halves(record['hour'], 0, 23.5), world: shaped(record['world'], WORLD),
    x: halves(record['x'], 0, COORD_MAX), y: halves(record['y'], 0, COORD_MAX), doing: word(record['doing'], ACTIVITIES),
    ...('says' in record ? { says: text(record['says'], LINE_MAX) } : {}),
    ...('via' in record ? { via: spot(record['via']) } : {}),
    ...('from' in record ? { from: spot(record['from']) } : {}),
  }
}

function person(value: unknown): LivingPerson {
  const record = fields(value, ['id', 'who', 'name', 'role', 'color', 'temper', 'wants', 'lines', 'stops'])
  const stops = list(record['stops'], STOPS_MAX, stop, 1)
  if (new Set(stops.map(entry => entry.hour)).size !== stops.length) bad('bad-number')
  return {
    id: shaped(record['id'], ID), who: shaped(record['who'], WHO), name: text(record['name'], NAME_MAX), role: text(record['role'], NAME_MAX),
    color: shaped(record['color'], COLOR), temper: text(record['temper'], LINE_MAX), wants: text(record['wants'], LINE_MAX),
    lines: list(record['lines'], LINES_MAX, entry => text(entry, LINE_MAX)), stops,
  }
}

function hint(value: unknown): LivingHint {
  const record = fields(value, ['by', 'text', 'needs'])
  return { by: shaped(record['by'], WHO), text: text(record['text'], LINE_MAX), needs: needs(record['needs']) }
}

function secret(value: unknown): LivingSecret {
  const record = fields(value, ['id', 'world', 'name', 'tier', 'x', 'y', 'reach', 'verb', 'needs', 'hints', 'close', 'found', 'gossip'])
  const found = fields(record['found'], ['words', 'items'])
  return {
    id: shaped(record['id'], ID), world: shaped(record['world'], WORLD), name: text(record['name'], NAME_MAX),
    tier: whole(record['tier'], 1, 4) as SecretTier,
    x: halves(record['x'], 0, COORD_MAX), y: halves(record['y'], 0, COORD_MAX), reach: halves(record['reach'], 0.5, REACH_MAX),
    verb: word(record['verb'], SECRET_VERBS), needs: needs(record['needs']), hints: list(record['hints'], HINTS_MAX, hint),
    close: text(record['close'], LINE_MAX), found: { words: text(found['words'], WORDS_MAX), items: items(found['items']) },
    gossip: text(record['gossip'], LINE_MAX, 0),
  }
}

function prop(value: unknown): LivingProp {
  const record = fields(value, ['look', 'x', 'y'])
  return { look: word(record['look'], PROP_LOOKS), x: halves(record['x'], 0, COORD_MAX), y: halves(record['y'], 0, COORD_MAX) }
}

function stage(value: unknown): LivingStage {
  const record = fields(value, ['id', 'world', 'place', 'step', 'name', 'needs', 'arrives', 'props', 'lines'])
  return {
    id: shaped(record['id'], ID), world: shaped(record['world'], WORLD), place: shaped(record['place'], ID),
    step: whole(record['step'], 1, STEP_MAX), name: text(record['name'], NAME_MAX), needs: needs(record['needs']),
    arrives: text(record['arrives'], LINE_MAX), props: list(record['props'], PROPS_MAX, prop),
    lines: list(record['lines'], LINES_MAX, entry => {
      const line = fields(entry, ['by', 'text'])
      return { by: shaped(line['by'], WHO), text: text(line['text'], LINE_MAX) }
    }),
  }
}

function find(value: unknown): LivingFind {
  const record = fields(value, ['id', 'world', 'cache', 'step', 'needs', 'name', 'lore', 'items'])
  return {
    id: shaped(record['id'], ID), world: shaped(record['world'], WORLD), cache: shaped(record['cache'], ID),
    step: whole(record['step'], 1, STEP_MAX), needs: needs(record['needs']), name: text(record['name'], NAME_MAX),
    lore: text(record['lore'], WORDS_MAX), items: items(record['items']),
  }
}

const READERS: Readonly<Record<LivingMeaning, (value: unknown) => LivingValue>> = {
  [PERSON_MEANING]: person, [SECRET_MEANING]: secret, [STAGE_MEANING]: stage, [FIND_MEANING]: find,
}

/** The one text a value is written as. Reading a value rebuilds it with its
 *  fields in the family's order, so writing what was read is canonical. */
export function writeLivingMember(meaning: LivingMeaning, value: LivingValue): string {
  return `${meaning} ${VERSION}\n${JSON.stringify(READERS[meaning](JSON.parse(JSON.stringify(value))))}\n`
}

const HEADER = /^(solomon:world-(?:person|secret|stage|find)) 1\n/

/** A member text's meaning, when its first line names a living family. */
export function livingMeaningOf(textOf: string): LivingMeaning | null {
  return (HEADER.exec(textOf)?.[1] as LivingMeaning | undefined) ?? null
}

function read(textOf: string, canonical: boolean): LivingReading {
  const meaning = livingMeaningOf(textOf)
  if (!meaning) return { ok: false, code: 'wrong-key' }
  if (new TextEncoder().encode(textOf).length > LIVING_LIMITS[meaning] * (canonical ? 1 : 2)) return { ok: false, code: 'too-large' }
  let parsed: unknown
  try { parsed = JSON.parse(textOf.slice(textOf.indexOf('\n') + 1)) } catch { return { ok: false, code: 'not-json' } }
  try {
    const value = READERS[meaning](parsed)
    const written = `${meaning} ${VERSION}\n${JSON.stringify(value)}\n`
    if (canonical && written !== textOf) return { ok: false, code: 'bad-text' }
    if (new TextEncoder().encode(written).length > LIVING_LIMITS[meaning]) return { ok: false, code: 'too-large' }
    return { ok: true, meaning, value, text: written }
  } catch (error) {
    return { ok: false, code: error instanceof Bad ? error.code : 'bad-text' }
  }
}

/** Reads a member strictly: the canonical text, or refused whole. */
export function readLivingMember(textOf: string): LivingReading { return read(textOf, true) }

/** Reads a member written by hand: the same header, its JSON laid out any
 *  way. `text` in the answer is the canonical member to leave in the pool. */
export function draftLivingMember(textOf: string): LivingReading {
  return read(textOf.replace(/\r\n?/g, '\n').trim() + '\n', false)
}

/** A note written by hand as a member of one family: its canonical text, or
 *  null when the note is not a member of that family (pools/note-members.ts). */
export function livingNoteMember(meaning: LivingMeaning, note: string): string | null {
  const reading = draftLivingMember(note)
  return reading.ok && reading.meaning === meaning ? reading.text : null
}

/** How one member is told apart from another of its family: two members that
 *  answer the same are the same seat, and only one of them is taken. */
export function livingSeatOf(meaning: LivingMeaning, value: LivingValue): string {
  if (meaning === PERSON_MEANING) return (value as LivingPerson).who
  if (meaning === STAGE_MEANING) { const stage = value as LivingStage; return `${stage.world}/${stage.place}#${stage.step}` }
  return (value as LivingSecret | LivingFind).id
}
