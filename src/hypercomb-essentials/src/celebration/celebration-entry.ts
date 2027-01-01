// celebration/celebration-entry.ts
//
// A PAGE AS ITS WORDS. The pages a celebration is written on are the
// journal's own (revolucionstyle.com/decor/scene/pages; jwize 2026-12-24:
// "very similar to the Cigar Journal app because you're just adding types of
// resources that show up in some sort of view"). An entry there is its words:
// the first line names it, a line opening `Part:` is one of its parts, and
// the rest is told plainly (pages-model.ts). A celebration's page is a strict
// document made through a template (celebration-document.ts). This file is
// the two read as each other, and nothing else.
//
// A TEMPLATE IS A TYPE OF PAGE, and its fields are that page's parts:
//
//   the field called `signature`   who the page is from: its first line
//   the first field beside it      what the page tells: its part's line, and
//                                  everything told plainly with it
//   any other field                a line of its own, `Part: answer`
//
// WHICH TYPE a page is, its words say: the first line that opens a part only
// one template has. Words with no such line are the first template's.
//
// A page read as words and read back is the same page: the same values, so
// the same bytes and the same signature (I1).
//
// Pure: no hive, no page.

import { valueTyped, type CelebrationPage, type CelebrationTemplate, type CelebrationValue } from './celebration-document.js'

/** The field that says who a page is from. The meeting's memory book calls it this in every template (celebration-kinds.ts). */
export const SIGNING_FIELD = 'signature'

/** A type of page, with what each of its parts is called: every way it may be said, the one that is written first. */
export interface EntryType {
  readonly template: CelebrationTemplate
  readonly ways: Readonly<Record<string, readonly string[]>>
  /** What adding a page of this type is called, in the reader's language: the template's own description. */
  readonly adds?: string
}

/** The types as the chat offers them: one line each, said as the template says it. */
export const entryKinds = (types: readonly EntryType[]): { name: string; add: string; ways: string[]; things: string[] }[] =>
  types.map(type => ({
    name: type.template.meaning,
    add: type.adds ?? type.template.description,
    ways: [...new Set([type.template.description, type.template.view])],
    things: type.template.order.filter(field => field !== SIGNING_FIELD).map(field => entryThingName(type.template.meaning, field)),
  }))

/** One thing a page can say. A `PagePart` by shape (pages-model.ts). */
export interface EntryThing {
  readonly name: string
  readonly ways: readonly string[]
  /** It is the first line, not a part. */
  readonly names?: boolean
  readonly field: string
  /** The type it is a part of; null, whichever the page turns out to be. */
  readonly meaning: string | null
}

// The rule the pages read a line by (pages-model.ts `PART`, `fold`): kept the
// same here, and a spec holds the two together.
const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
const PART = /^\s*([^:：]{1,28})[:：]\s*(.*)$/

/** What a field of a type is called among the things. */
export const entryThingName = (meaning: string, field: string): string => `${meaning}/${field}`

const fieldsOf = (type: EntryType): string[] => type.template.order.filter(field => field !== SIGNING_FIELD)
const signs = (type: EntryType): boolean => type.template.order.includes(SIGNING_FIELD)

function thingsOf(types: readonly EntryType[], sign: readonly string[]): EntryThing[] {
  const out: EntryThing[] = types.flatMap(type => fieldsOf(type).map(field => ({
    name: entryThingName(type.template.meaning, field),
    ways: [...new Set([...(type.ways[field] ?? []), field])],
    field, meaning: type.template.meaning,
  })))
  if (types.some(signs)) out.push({ name: SIGNING_FIELD, ways: [...new Set([...sign, SIGNING_FIELD])], names: true, field: SIGNING_FIELD, meaning: null })
  return out
}

function opened(line: string, things: readonly EntryThing[]): { readonly thing: EntryThing; readonly rest: string } | null {
  const hit = PART.exec(line)
  if (!hit) return null
  const word = fold(hit[1]!)
  const thing = things.find(one => !one.names && one.ways.some(way => fold(way) === word))
  return thing ? { thing, rest: hit[2]!.trim() } : null
}

/** The type the words say they are; null while they say none. */
export function entryType(words: string, types: readonly EntryType[]): EntryType | null {
  const things = thingsOf(types, [])
  for (const line of words.split('\n')) {
    const hit = opened(line, things)
    // A part two types call the same decides nothing.
    if (hit && things.filter(one => one.ways.some(way => hit.thing.ways.some(other => fold(other) === fold(way)))).length === 1) {
      return types.find(type => type.template.meaning === hit.thing.meaning) ?? null
    }
  }
  return null
}

/**
 * The things the page offers now, in the order they are asked: what each type
 * tells, then who it is from. Once the words say which type they are, only
 * that type's parts are left.
 */
export function entryThings(words: string, types: readonly EntryType[], sign: readonly string[] = []): EntryThing[] {
  const type = entryType(words, types)
  return thingsOf(type ? [type] : types, sign)
}

export interface EntryRead {
  readonly type: EntryType
  /** Every field that was typed as its field takes it. */
  readonly values: Readonly<Record<string, CelebrationValue>>
  /** The fields a page of this type still lacks, in the order they are asked. Empty: the words are a page. */
  readonly lacks: readonly string[]
  /** What it is called in a list: who it is from, else its first words. */
  readonly title: string
}

const short = (text: string, max = 60): string => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}\u2026` : line
}

/** The words read as a page of their type. Null where there is no type to read them as. */
export function entryRead(words: string, types: readonly EntryType[]): EntryRead | null {
  const type = entryType(words, types) ?? types[0]
  if (!type) return null
  const things = thingsOf([type], [])
  const body = fieldsOf(type)[0]
  const typed: Record<string, string> = {}
  const told: string[] = []
  words.replace(/\r\n?/g, '\n').split('\n').forEach((raw, index) => {
    const text = raw.trim()
    const hit = text ? opened(text, things) : null
    if (hit) {
      if (hit.thing.field === body) told.push(hit.rest)
      else typed[hit.thing.field] = hit.rest
      return
    }
    if (index === 0 && signs(type)) { typed[SIGNING_FIELD] = text; return }
    told.push(text)
  })
  if (body) typed[body] = told.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  const values: Record<string, CelebrationValue> = {}
  const lacks: string[] = []
  for (const field of type.template.order) {
    const value = valueTyped(type.template.fields[field]!, typed[field] ?? '')
    if (value === undefined) lacks.push(field)
    else values[field] = value
  }
  return { type, values, lacks, title: short(typed[SIGNING_FIELD] || (body ? typed[body] ?? '' : '')) }
}

const oneLine = (value: CelebrationValue | undefined): string => String(value ?? '').replace(/\s*\n\s*/g, ' ').trim()

/** A page as the words it would be written with. One of a type this reader has no template for: what it holds, a line each. */
export function entryWords(page: Pick<CelebrationPage, 'meaning' | 'values'>, types: readonly EntryType[]): string {
  const type = types.find(one => one.template.meaning === page.meaning)
  if (!type) return Object.keys(page.values).sort().map(field => oneLine(page.values[field])).filter(Boolean).join('\n')
  const body = fieldsOf(type)[0]
  const out: string[] = signs(type) ? [oneLine(page.values[SIGNING_FIELD])] : []
  for (const field of fieldsOf(type)) {
    const way = type.ways[field]?.[0] ?? field
    if (field !== body) { out.push(`${way}: ${oneLine(page.values[field])}`); continue }
    const [first = '', ...rest] = String(page.values[field] ?? '').split('\n')
    out.push(`${way}: ${first}`, ...rest)
  }
  return out.join('\n')
}

/** What a page is called in a list. */
export const entryTitle = (page: Pick<CelebrationPage, 'meaning' | 'values'>, types: readonly EntryType[]): string =>
  entryRead(entryWords(page, types), types)?.title ?? ''

/**
 * The words with one answer of a thing written, or taken off. Who it is from
 * is the first line; any other is its part's line, begun where there is none.
 */
export function entryChoose(words: string, thing: EntryThing, label: string, on: boolean, things: readonly EntryThing[]): string {
  const answer = label.replace(/\s+/g, ' ').trim()
  const lines = words.replace(/\r\n?/g, '\n').split('\n')
  if (thing.names) {
    const first = (lines[0] ?? '').trim()
    const named = !!first && !opened(first, things)
    if (on) {
      if (!answer) return words
      if (named || !first) lines[0] = answer
      else lines.unshift(answer)
    } else if (named && fold(first) === fold(answer)) lines[0] = ''
    return lines.join('\n')
  }
  const at = lines.findIndex(line => opened(line, things)?.thing.name === thing.name)
  const way = thing.ways[0] ?? thing.field
  if (at < 0) {
    if (!on || !answer) return words
    const before = words.replace(/\s+$/, '')
    // A page with nothing on it keeps its first line for who it is from.
    return before ? `${before}\n${way}: ${answer}` : `\n${way}: ${answer}`
  }
  const rest = opened(lines[at]!, things)!.rest
  if (on) {
    if (answer) lines[at] = `${way}: ${rest ? `${rest}, ${answer}` : answer}`
    return lines.join('\n')
  }
  const said = rest.split(/[,，、]/).map(one => one.trim()).filter(Boolean)
  const kept = said.filter(one => fold(one) !== fold(answer))
  if (kept.length !== said.length) lines[at] = `${way}: ${kept.join(', ')}`
  return lines.join('\n')
}

/** The words with a thing's line begun at their end, for a hand to carry on from. */
export function entryOpening(words: string, thing: EntryThing, things: readonly EntryThing[]): string {
  // Who it is from is the first line: one is made for it where the page opens on something else.
  if (thing.names) return opened(words.split('\n')[0] ?? '', things) ? `\n${words}` : words
  const lines = words.replace(/\s+$/, '').split('\n')
  const at = lines.findIndex(line => opened(line, things)?.thing.name === thing.name)
  const way = thing.ways[0] ?? thing.field
  if (at >= 0) return words
  const before = lines.join('\n')
  return before.trim() ? `${before}\n${way}: ` : `\n${way}: `
}

/** Where the pen goes on words opened so: the end of the thing's own line, never of whatever is written last. */
export function entryCaret(words: string, thing: EntryThing, things: readonly EntryThing[]): number {
  const lines = words.split('\n')
  const at = thing.names ? 0 : lines.findIndex(line => opened(line, things)?.thing.name === thing.name)
  // The rest of what a part says may run on below it, up to the next part.
  let last = at < 0 ? lines.length - 1 : at
  if (at >= 0 && !thing.names) while (last + 1 < lines.length && !opened(lines[last + 1]!, things)) last++
  return lines.slice(0, last + 1).join('\n').length
}
