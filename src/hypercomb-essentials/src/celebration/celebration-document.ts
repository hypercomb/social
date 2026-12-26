// celebration/celebration-document.ts
//
// THE FOUR DOCUMENTS OF A CELEBRATION (documentation/celebration-of-life.md).
//
// jwize, 2026-12-24: "The memorial is supposed to be a communally hosted space
// for people who have passed where their families can share the responsibility
// of curating and backing up and sharing these peoples lives"; "celebration of
// life network"; and before it: "it's not even the memorial app than it is the
// standard way of creating a view and sharing information posted by people
// across servers".
//
// A celebration is a place people are invited to post to, kept by several
// hosts at once. Each of the four is one JSON document with one signature
// (I1), spelled one way only, and each says what it is by its own first key:
//
//   { "celebration": 1, id, title, words, picture?, look?, templates }
//       the place itself, on its tile. `id` is drawn once and never changes:
//       it is what a page says it belongs to, and what every copy of the
//       celebration shares, on whichever host it lies. `templates` are what
//       may be posted, by signature. WHO KEEPS IT IS NOT WRITTEN HERE: the
//       family is whoever, among the hosts a keeper follows, offers a
//       celebration of this id (celebration-pool.ts). Following is the
//       reader's own (T5), so no copy names another.
//
//   { "celebration:template": 1, format, meaning, description, view, fields, order, prompts }
//       one thing people may post. Its shape is the meeting's own contract
//       (hypercomb-relay/blossom-worker/session-contract.js): `meaning` is the
//       pool its pages are members of (`life:memory`), and `fields` are the
//       trait words with what each holds. A page made here reads in any app
//       that takes the same template.
//
//   { "celebration:page": 1, of, meaning, values, when, salt, pictures? }
//       one thing somebody posted: a memory, a message. `of` is the
//       celebration's id, the mark a page wears (never a parent that holds
//       it). Its signature is its name in the pool, the same on every host.
//
//   { "celebration:look": 1, name, colours }
//       how the pages are coloured. DATA, never code: colours by the name the
//       pages know them under (the journal's look, whose pages these are;
//       revolucionstyle.com/decor/look/journal-look.ts), each `#rrggbb`. A
//       name the pages do not know colours nothing. A celebration names its
//       look by signature, so another one is taken by naming it.
//
// STRICT. Every one of these may arrive from a stranger's host. A reader
// refuses what the format does not say and never mends; the bytes must be
// spelled exactly as the writer here spells them, and hash to their name.
//
// Pure: no DOM, no network, no storage, no IoC. It exports and never registers.

import { SignatureService, isSignature } from '@hypercomb/core'

/** The layer slot a celebration, and each page tile under it, keeps its document in. */
export const CELEBRATION_SLOT = 'celebration'
/** The view mode, and the word. */
export const CELEBRATION_VIEW = 'celebration'
/** The mark a tile that holds a celebration wears. */
export const CELEBRATION_KIND = 'visual:celebration:pages'

export const CELEBRATION_KEY = 'celebration'
export const CELEBRATION_TEMPLATE_KEY = 'celebration:template'
export const CELEBRATION_PAGE_KEY = 'celebration:page'
export const CELEBRATION_LOOK_KEY = 'celebration:look'

export const CELEBRATION_LIMITS = Object.freeze({
  title: 120,
  /** The few lines under the name: dates, a sentence. */
  words: 2000,
  /** What one text answer may hold. */
  text: 2000,
  templates: 8,
  fields: 12,
  choices: 32,
  pictures: 8,
  /** The colours one look may name. */
  colours: 64,
  /** A celebration, a template or a look, whole. */
  documentBytes: 16 * 1024,
  /** A page, whole: what a waiting list's member can carry once it is closed (pools/waiting-seal.ts). */
  pageBytes: 4096,
  /** Seconds since 1970 a page may say: the year 9999. */
  when: 253_402_300_799,
})
const L = CELEBRATION_LIMITS

export type CelebrationField =
  | { readonly text: true }
  | { readonly choices: readonly string[] }
  | { readonly colour: true }
  | { readonly min: number; readonly max: number }

export interface CelebrationTemplate {
  /** The pool a page made from it is a member of: `family:name`. */
  readonly meaning: string
  /** What posting one is called: "Share a memory". */
  readonly description: string
  /** What the pages posted are called together: "Memory book". */
  readonly view: string
  readonly fields: Readonly<Record<string, CelebrationField>>
  /** The fields in the order they are asked. */
  readonly order: readonly string[]
  /** What is asked for a field. `{name}` is the celebration's title. */
  readonly prompts: Readonly<Record<string, string>>
}

export interface CelebrationDocument {
  readonly id: string
  readonly title: string
  readonly words: string
  readonly picture?: string
  readonly look?: string
  readonly templates: readonly string[]
}

export type CelebrationValue = string | number

export interface CelebrationPage {
  /** The celebration's id. */
  readonly of: string
  readonly meaning: string
  readonly values: Readonly<Record<string, CelebrationValue>>
  /** Whole seconds since 1970. */
  readonly when: number
  readonly salt: string
  readonly pictures?: readonly string[]
}

export interface CelebrationLook {
  readonly name: string
  /** Each `#rrggbb`, under the name the pages know the colour by. None: the pages as they come. */
  readonly colours: Readonly<Record<string, string>>
}

/** Why a document was refused: a code for the words, and what it is about. */
export interface CelebrationRefusal { readonly code: string; readonly field?: string }
export type CelebrationRead<T, K extends string> =
  | ({ readonly ok: true; readonly sig: string; readonly bytes: Uint8Array } & { readonly [key in K]: T })
  | { readonly ok: false; readonly refusal: CelebrationRefusal }

// ── small rules ─────────────────────────────────────────────────────────────

const utf8 = new TextEncoder()
const exact = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const TOKEN = /^[a-z][a-z0-9-]{0,47}$/
const ID = /^[0-9a-f]{32}$/
const SALT = /^[0-9a-f]{16}$/
const COLOUR = /^#[0-9a-f]{6}$/
/** A colour's name: a word, as the pages spell theirs. */
const COLOUR_NAME = /^[a-z][A-Za-z0-9]{0,31}$/
// A tab and a line break pass where lines are allowed; no other control character, and nothing that turns the direction of the text around it.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
const BIDI = /[\u202a-\u202e\u2066-\u2069]/

const token = (value: unknown): value is string => typeof value === 'string' && TOKEN.test(value) && value !== 'constructor'

/** `family:name`, both plain words. */
export const isCelebrationMeaning = (value: unknown): value is string => {
  if (typeof value !== 'string') return false
  const parts = value.split(':')
  return parts.length === 2 && parts.every(token)
}

/** One line: text, not blank, as it would be after trimming, no line break. */
const line = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max && value.trim() === value && value !== '' && !/[\n\r\t]/.test(value) && !CONTROL.test(value) && !BIDI.test(value)

/** Lines: as `line`, but line breaks pass and it may be empty. */
const lines = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max && value.trim() === value && !/\r/.test(value) && !CONTROL.test(value) && !BIDI.test(value)

const plain = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype

function refuse(code: string, field?: string): never { throw Object.assign(new Error(code), { refusal: field ? { code, field } : { code } }) }

const only = (doc: Record<string, unknown>, keys: readonly string[]): void => {
  for (const key of Object.keys(doc)) if (!keys.includes(key)) refuse('unknownField', key)
}

const sorted = <T>(record: Readonly<Record<string, T>>): Record<string, T> => {
  const out: Record<string, T> = {}
  for (const key of Object.keys(record).sort()) out[key] = record[key]!
  return out
}

/** A new celebration's id. */
export const newCelebrationId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
export const newPageSalt = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, '0')).join('')

// ── checking, each throwing its refusal ─────────────────────────────────────

function fieldOf(raw: unknown, name: string): CelebrationField {
  if (!plain(raw)) refuse('field', name)
  const field = raw as Record<string, unknown>
  if (Array.isArray(field['choices'])) {
    only(field, ['choices'])
    const choices = field['choices'] as unknown[]
    if (!choices.length || choices.length > L.choices || !choices.every(choice => line(choice, 80)) || new Set(choices).size !== choices.length) refuse('field', name)
    return { choices: choices as string[] }
  }
  if (field['text'] === true) { only(field, ['text']); return { text: true } }
  if (field['colour'] === true) { only(field, ['colour']); return { colour: true } }
  only(field, ['min', 'max'])
  const { min, max } = field as { min?: unknown; max?: unknown }
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || (min as number) > (max as number)) refuse('field', name)
  return { min: min as number, max: max as number }
}

function templateOf(raw: unknown): CelebrationTemplate {
  if (!plain(raw) || raw[CELEBRATION_TEMPLATE_KEY] !== 1 || raw['format'] !== 1) refuse('notTemplate')
  const doc = raw as Record<string, unknown>
  only(doc, [CELEBRATION_TEMPLATE_KEY, 'format', 'meaning', 'description', 'view', 'fields', 'order', 'prompts'])
  if (!isCelebrationMeaning(doc['meaning'])) refuse('meaning')
  if (!line(doc['description'], 120)) refuse('text', 'description')
  if (!line(doc['view'], 60)) refuse('text', 'view')
  if (!plain(doc['fields'])) refuse('fields')
  const names = Object.keys(doc['fields'] as object)
  if (!names.length || names.length > L.fields || !names.every(token)) refuse('fields')
  const fields: Record<string, CelebrationField> = {}
  for (const name of names) fields[name] = fieldOf((doc['fields'] as Record<string, unknown>)[name], name)
  const order = doc['order']
  if (!Array.isArray(order) || order.length !== names.length || !names.every(name => order.includes(name))) refuse('order')
  if (!plain(doc['prompts'])) refuse('prompts')
  const prompts: Record<string, string> = {}
  for (const [name, prompt] of Object.entries(doc['prompts'] as Record<string, unknown>)) {
    if (!names.includes(name) || !line(prompt, 200)) refuse('prompts', name)
    prompts[name] = prompt as string
  }
  return { meaning: doc['meaning'] as string, description: doc['description'] as string, view: doc['view'] as string, fields, order: order as string[], prompts }
}

function celebrationOf(raw: unknown): CelebrationDocument {
  if (!plain(raw) || raw[CELEBRATION_KEY] !== 1) refuse('notCelebration')
  const doc = raw as Record<string, unknown>
  only(doc, [CELEBRATION_KEY, 'id', 'title', 'words', 'picture', 'look', 'templates'])
  if (typeof doc['id'] !== 'string' || !ID.test(doc['id'])) refuse('id')
  if (!line(doc['title'], L.title)) refuse('text', 'title')
  if (!lines(doc['words'], L.words)) refuse('text', 'words')
  for (const key of ['picture', 'look'] as const) if (doc[key] !== undefined && !isSignature(doc[key])) refuse('signature', key)
  const templates = doc['templates']
  if (!Array.isArray(templates) || !templates.length || templates.length > L.templates || !templates.every(sig => isSignature(sig)) || new Set(templates).size !== templates.length) refuse('templates')
  return {
    id: doc['id'] as string, title: doc['title'] as string, words: doc['words'] as string,
    ...(doc['picture'] ? { picture: doc['picture'] as string } : {}), ...(doc['look'] ? { look: doc['look'] as string } : {}),
    templates: templates as string[],
  }
}

function pageOf(raw: unknown): CelebrationPage {
  if (!plain(raw) || raw[CELEBRATION_PAGE_KEY] !== 1) refuse('notPage')
  const doc = raw as Record<string, unknown>
  only(doc, [CELEBRATION_PAGE_KEY, 'of', 'meaning', 'values', 'when', 'salt', 'pictures'])
  if (typeof doc['of'] !== 'string' || !ID.test(doc['of'])) refuse('id')
  if (!isCelebrationMeaning(doc['meaning'])) refuse('meaning')
  if (!plain(doc['values'])) refuse('values')
  const names = Object.keys(doc['values'] as object)
  if (!names.length || names.length > L.fields || !names.every(token)) refuse('values')
  const values: Record<string, CelebrationValue> = {}
  for (const name of names) {
    const value = (doc['values'] as Record<string, unknown>)[name]
    if (typeof value === 'number' ? !Number.isSafeInteger(value) : !lines(value, L.text) || value === '') refuse('value', name)
    values[name] = value as CelebrationValue
  }
  const when = doc['when']
  if (!Number.isSafeInteger(when) || (when as number) < 0 || (when as number) > L.when) refuse('when')
  if (typeof doc['salt'] !== 'string' || !SALT.test(doc['salt'])) refuse('salt')
  const pictures = doc['pictures']
  if (pictures !== undefined && (!Array.isArray(pictures) || !pictures.length || pictures.length > L.pictures || !pictures.every(sig => isSignature(sig)) || new Set(pictures).size !== pictures.length)) refuse('pictures')
  return {
    of: doc['of'] as string, meaning: doc['meaning'] as string, values, when: when as number, salt: doc['salt'] as string,
    ...(pictures ? { pictures: pictures as string[] } : {}),
  }
}

function lookOf(raw: unknown): CelebrationLook {
  if (!plain(raw) || raw[CELEBRATION_LOOK_KEY] !== 1) refuse('notLook')
  const doc = raw as Record<string, unknown>
  only(doc, [CELEBRATION_LOOK_KEY, 'name', 'colours'])
  if (!line(doc['name'], 60)) refuse('text', 'name')
  if (!plain(doc['colours'])) refuse('colours')
  const colours = doc['colours'] as Record<string, unknown>
  const named = Object.keys(colours)
  if (named.length > L.colours) refuse('colours')
  for (const key of named) if (!COLOUR_NAME.test(key) || typeof colours[key] !== 'string' || !COLOUR.test(colours[key] as string)) refuse('colour', key)
  return { name: doc['name'] as string, colours: colours as Record<string, string> }
}

// ── the one spelling of each ────────────────────────────────────────────────

const spell = (doc: object): Uint8Array => utf8.encode(JSON.stringify(doc))

const templateSpelled = (template: CelebrationTemplate): object => ({
  [CELEBRATION_TEMPLATE_KEY]: 1, format: 1, meaning: template.meaning, description: template.description, view: template.view,
  fields: sorted(template.fields), order: [...template.order], prompts: sorted(template.prompts),
})

const celebrationSpelled = (doc: CelebrationDocument): object => ({
  [CELEBRATION_KEY]: 1, id: doc.id, title: doc.title, words: doc.words,
  ...(doc.picture ? { picture: doc.picture } : {}), ...(doc.look ? { look: doc.look } : {}),
  templates: [...doc.templates],
})

const pageSpelled = (page: CelebrationPage): object => ({
  [CELEBRATION_PAGE_KEY]: 1, of: page.of, meaning: page.meaning, values: sorted(page.values), when: page.when, salt: page.salt,
  ...(page.pictures?.length ? { pictures: [...page.pictures] } : {}),
})

const lookSpelled = (look: CelebrationLook): object => ({
  [CELEBRATION_LOOK_KEY]: 1, name: look.name,
  colours: Object.fromEntries(Object.keys(look.colours ?? {}).sort().map(key => [key, look.colours[key]])),
})

/** Check a document, spell it the one way, and name it. `given`: bytes that must BE that spelling, and the name they must hash to. */
async function settle<T, K extends string>(
  key: K, max: number, check: (raw: unknown) => T, spelled: (value: T) => object,
  raw: unknown, given?: { bytes: Uint8Array; sig?: string },
): Promise<CelebrationRead<T, K>> {
  try {
    if (given && given.bytes.byteLength > max) refuse('tooLarge')
    const value = check(given ? JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(given.bytes)) : raw)
    const bytes = spell(spelled(value))
    if (bytes.byteLength > max) refuse('tooLarge')
    if (given && (bytes.byteLength !== given.bytes.byteLength || !bytes.every((byte, at) => byte === given.bytes[at]))) refuse('spelling')
    const sig = await SignatureService.sign(exact(bytes))
    if (given?.sig !== undefined && given.sig !== sig) refuse('signature')
    return { ok: true, sig, bytes, [key]: value } as CelebrationRead<T, K>
  } catch (error) {
    return { ok: false, refusal: (error as { refusal?: CelebrationRefusal }).refusal ?? { code: 'unreadable' } }
  }
}

export type TemplateRead = CelebrationRead<CelebrationTemplate, 'template'>
export type DocumentRead = CelebrationRead<CelebrationDocument, 'celebration'>
export type PageRead = CelebrationRead<CelebrationPage, 'page'>
export type LookRead = CelebrationRead<CelebrationLook, 'look'>

export const makeCelebrationTemplate = (template: CelebrationTemplate): Promise<TemplateRead> =>
  settle('template', L.documentBytes, templateOf, templateSpelled, templateSpelled(template))
export const parseCelebrationTemplate = (bytes: Uint8Array, sig?: string): Promise<TemplateRead> =>
  settle('template', L.documentBytes, templateOf, templateSpelled, null, sig === undefined ? { bytes } : { bytes, sig })

export const makeCelebration = (doc: CelebrationDocument): Promise<DocumentRead> =>
  settle('celebration', L.documentBytes, celebrationOf, celebrationSpelled, celebrationSpelled(doc))
export const parseCelebration = (bytes: Uint8Array, sig?: string): Promise<DocumentRead> =>
  settle('celebration', L.documentBytes, celebrationOf, celebrationSpelled, null, sig === undefined ? { bytes } : { bytes, sig })

export const makeCelebrationPage = (page: CelebrationPage): Promise<PageRead> =>
  settle('page', L.pageBytes, pageOf, pageSpelled, pageSpelled(page))
export const parseCelebrationPage = (bytes: Uint8Array, sig?: string): Promise<PageRead> =>
  settle('page', L.pageBytes, pageOf, pageSpelled, null, sig === undefined ? { bytes } : { bytes, sig })

export const makeCelebrationLook = (look: CelebrationLook): Promise<LookRead> =>
  settle('look', L.documentBytes, lookOf, lookSpelled, lookSpelled(look))
export const parseCelebrationLook = (bytes: Uint8Array, sig?: string): Promise<LookRead> =>
  settle('look', L.documentBytes, lookOf, lookSpelled, null, sig === undefined ? { bytes } : { bytes, sig })

/** Which of the two a tile's slot holds: read by what the bytes say they are. */
export async function parseCelebrationSlot(bytes: Uint8Array): Promise<DocumentRead | PageRead> {
  const whole = await parseCelebration(bytes)
  return whole.ok || whole.refusal.code !== 'notCelebration' ? whole : parseCelebrationPage(bytes)
}

// ── a page against its template ─────────────────────────────────────────────

const valueFits = (field: CelebrationField, value: CelebrationValue | undefined): boolean => {
  if (value === undefined) return false
  if ('choices' in field) return typeof value === 'string' && field.choices.includes(value)
  if ('text' in field) return typeof value === 'string' && value !== ''
  if ('colour' in field) return typeof value === 'string' && COLOUR.test(value)
  return typeof value === 'number' && value >= field.min && value <= field.max
}

/** Does a page hold exactly what its template asks: every field, each as the field says, and no other. */
export const pageFits = (page: Pick<CelebrationPage, 'meaning' | 'values'>, template: CelebrationTemplate): boolean =>
  page.meaning === template.meaning && Object.keys(page.values).length === template.order.length &&
  template.order.every(name => valueFits(template.fields[name]!, page.values[name]))

/** The fields a page still lacks, in the order they are asked. */
export const pageLacks = (values: Readonly<Record<string, CelebrationValue | undefined>>, template: CelebrationTemplate): string[] =>
  template.order.filter(name => !valueFits(template.fields[name]!, values[name]))

/** A typed answer as the field takes it: trimmed text, a whole number; undefined where it is not one. */
export function valueTyped(field: CelebrationField, typed: string): CelebrationValue | undefined {
  const text = typed.replace(/\r\n?/g, '\n').trim()
  if ('min' in field) {
    const number = /^-?\d{1,15}$/.test(text) ? Number(text) : NaN
    return valueFits(field, number) ? number : undefined
  }
  const value = 'colour' in field ? text.toLowerCase() : 'choices' in field ? field.choices.find(choice => choice.toLowerCase() === text.toLowerCase()) ?? text : text
  return lines(value, L.text) && valueFits(field, value) ? value : undefined
}

/** What a page is called on its tile and in a list: its first words, on one line. */
export function pageTitle(page: Pick<CelebrationPage, 'values'>, template?: Pick<CelebrationTemplate, 'order'>, max = 60): string {
  const first = (template?.order ?? Object.keys(page.values).sort()).map(name => page.values[name]).find(value => value !== undefined)
  const text = String(first ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}\u2026` : text
}

/** A prompt with the celebration's name in it. */
export const promptFor = (prompt: string, name: string): string => prompt.replace(/\{name\}/g, name)
