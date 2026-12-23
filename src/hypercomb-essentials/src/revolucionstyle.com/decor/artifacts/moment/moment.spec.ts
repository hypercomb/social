// revolucionstyle.com/decor/artifacts/moment/moment.spec.ts
//
// THE MOMENT, AS AN ARTIFACT DIRECTORY (plan 5.1), and as the experience
// picker (W2-12). It states what the contract asks and conforms, and has no
// page (so no scene takes it for the sheet); its answers are the forty-one
// words in their six families, joined with what others offered through the
// choices reader; its sentence is the site's, word for word, for the same
// picks (the site's composer is copied here as the reference and its lines
// are found in the site's script, which is read as text and never run); it
// follows the entry through the draft, spreads and gathers in the hand, with
// its acts and its calm path. Its words are in all fourteen languages; every
// colour is the look's; its bee offers the word and imports none of its
// code; nothing here reaches into another artifact.
//
// What it looks like is proved by stills (the W2-12 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorRole, type DecorContext, type DecorValue,
} from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { EVENING_LOOK, LOOK, toNumber, wordInk } from '../../look/journal-look.js'
import type { FeedDeps } from '../../../../sharing/need-feeds.js'
import { needListKey, needListPoolAddress } from '../../../../sharing/need-lists.js'
import { MOMENT_STARTER, momentGroups } from '../../../experience/moment-words.js'
import EXPERIENCE_WORDS from '../../../experience/words/words.json'
import CHOICES_WORDS from '../../../journal/choices/words/words.json'
import {
  MOMENT_CARD, MOMENT_FAMILY_CARDS, MOMENT_PICTURE, MOMENT_STRIP, MOMENT_TAB, cardFace, cardLevels, fitHand, fitSentence, halfWidthAt, isRightToLeft, listComma, paintMomentTab, tabLines, tabPicture, wholePicture,
} from './moment-cards.js'
import { MOMENT_NAME, MOMENT_SCHEMA, makeMoment, momentDecor, momentPose, momentShade, momentStrip, MOMENT_HELD_SHADOW, type MomentInstance, type MomentPose } from './moment-decor.js'
import {
  MOMENT_HOSTS_WAIT_MS, momentAspect, momentChoices, momentFamilies, momentListOf, momentPicks, momentSentence, momentStarterChoices, runningWord,
} from './moment-offer.js'
import {
  MOMENT_ENGLISH_GRAMMAR, MOMENT_SENTENCE_FAMILIES, composeMoment, momentGrammar, type MomentPick, type MomentRun,
} from './moment-sentence.js'
import { MOMENT_KEYS, MOMENT_SENTENCE_KEYS, momentEnglish } from './moment-words.js'
import { momentFixtures } from './moment.fixtures.js'
import WORDS from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const SITE_SCRIPT = resolve(here, '../../../../../../scripts/intel-build-revolucion-site.ts')
const BEE_KEY = '@revolucionstyle.com/MomentDecorDrone'
// Materials are painted as numbers in jsdom: seconds, not milliseconds.
vi.setConfig({ testTimeout: 120_000 })

const LOCALES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it'] as const
type Catalog = Record<string, Record<string, string>>

// ── lent libraries that only write down what they were asked ──────────

/** Everything written on any canvas: its words and the ink they were in. */
let inked: { text: string; ink: unknown }[] = []

function brush(width: number, height: number): unknown {
  const kept: Record<string | symbol, unknown> = {
    canvas: { width, height },
    fillStyle: '',
    measureText: (text: string) => ({ width: [...text].length * 6 }),
    fillText(text: string) { inked.push({ text, ink: kept['fillStyle'] }) },
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  }
  return new Proxy(kept, {
    get: (target, key) => (key in target ? target[key] : () => undefined),
    set: (target, key, value) => { target[key] = value; return true },
  })
}

class Point3 {
  x = 0; y = 0; z = 0
  set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this }
}
class Node3D {
  label = ''
  eventMode = 'auto'
  visible = true
  parent: Node3D | null = null
  readonly children: Node3D[] = []
  readonly position = new Point3()
  readonly rotation = new Point3()
  readonly scale = new Point3().set(1, 1, 1)
  destroyed = 0
  constructor(options: { parent?: Node3D } = {}) { options.parent?.addChild(this) }
  addChild(child: Node3D): Node3D { child.removeFromParent(); child.parent = this; this.children.push(child); return child }
  addChildAt(child: Node3D, at: number): Node3D { child.removeFromParent(); child.parent = this; this.children.splice(at, 0, child); return child }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    this.destroyed++
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
    this.removeFromParent()
  }
}
class Shape {
  destroyed = 0
  constructor(readonly options: Record<string, unknown> = {}) {}
  destroy(): void { this.destroyed++ }
}
class Geometry3D extends Shape {}
class CubeGeometry extends Shape {}
class CylinderGeometry extends Shape {}
class PlaneGeometry extends Shape {}
class Made {
  destroyed = 0
  alpha = 1
  constructor(readonly options: Record<string, unknown> = {}) {
    if (typeof options['alpha'] === 'number') this.alpha = options['alpha']
    for (const group of ['sheen', 'clearcoat', 'specular']) {
      if (options[group] !== undefined) (this as unknown as Record<string, unknown>)[group] = options[group]
    }
  }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class Mesh3D extends Node3D {
  geometry: Shape
  material: Made
  constructor(options: { geometry: Shape; material: Made; parent?: Node3D; eventMode?: string }) {
    super(options)
    this.geometry = options.geometry
    this.material = options.material
    this.eventMode = options.eventMode ?? 'auto'
  }
}
class Texture {
  destroyed = 0
  updated = 0
  constructor(readonly options: { source: { update?: () => void } }) {
    const source = options.source as { update?: () => void }
    const original = source.update?.bind(source)
    source.update = () => { this.updated++; original?.() }
  }
  get source(): { update(): void } { return this.options.source as { update(): void } }
  destroy(): void { this.destroyed++ }
}
class CanvasSource { constructor(readonly options: Record<string, unknown>) {} update(): void {} }
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix {
  a = 1; d = 1
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, CanvasSource, BufferImageSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, CubeGeometry, CylinderGeometry, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

/** The journal's words a stand-in scene says: the moment's own, the
 *  experience package's and the choices package's, by language. */
const SAID: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.fromEntries(
  ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it'].map(locale => [locale, {
    ...(EXPERIENCE_WORDS as Record<string, Record<string, string>>)[locale],
    ...(CHOICES_WORDS as Record<string, Record<string, string>>)[locale],
    ...(WORDS as Record<string, Record<string, string>>)[locale],
  }]),
)

/** A word said in a language from the stand-in catalogs, the key where none has it. */
const sayIn = (locale: string) => (key: string, params?: Readonly<Record<string, string | number>>): string => {
  const catalog = SAID[locale] ?? {}
  const count = params?.['count']
  const text = (typeof count === 'number' ? catalog[`${key}.${count === 1 ? 'one' : 'other'}`] : undefined) ?? catalog[key]
  if (text === undefined) return key
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (params && name in params ? String(params[name]) : whole))
}

/** The scene handle as far as the moment asks: its level, its tier, calm,
 *  its language and look (told to whoever watches), its words, and the
 *  entry's draft. `t` says the stand-in catalogs in the scene's language. */
function standInScene(over: Partial<Record<'level' | 'tier' | 'calm' | 'locale' | 'look', unknown>> = {}) {
  const watchers = new Set<(word: string) => void>()
  const sceneWatchers = new Set<() => void>()
  const held = new Map<string, DecorValue[]>()
  const tell = (word: string, values: readonly DecorValue[]): void => { held.set(word, [...values]); for (const w of watchers) w(word) }
  const scene: Record<string, unknown> = {
    version: 4, word: 'moment', anchor: 'prop', level: 0, tier: 'low', calm: false, locale: 'en', ...over,
    t: (key: string, params?: Record<string, string | number>) => sayIn(String(scene['locale']))(key, params),
    ask: () => undefined, hold: () => undefined, enter: () => false, back: () => undefined,
    keep: () => undefined,
    watch: (listener: () => void) => { sceneWatchers.add(listener); return () => { sceneWatchers.delete(listener) } },
    resource: async () => null,
    draft: {
      read: (word: string) => held.get(word) ?? [],
      add: () => undefined,
      remove: () => undefined,
      set: tell,
      watch: (listener: (word: string) => void) => { watchers.add(listener); return () => watchers.delete(listener) },
    },
  }
  /** Change what the scene says of itself, and tell whoever watches it. */
  const change = (next: Partial<Record<'locale' | 'look' | 'calm', unknown>>): void => {
    Object.assign(scene, next)
    for (const listener of [...sceneWatchers]) listener()
  }
  return { scene: scene as unknown as DecorScene, held, tell, watchers, sceneWatchers, change }
}

/** Step a moment as a frame does at first: the moment card is written on
 *  the first step, the tabs on the second. */
const written = (made: MomentInstance): MomentInstance => { made.update(0, 0); made.update(1 / 60, 1 / 60); return made }

beforeEach(() => {
  inked = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    return kind === '2d' ? brush(this.width, this.height) as never : null
  } as never)
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'ioc')
})

/** Every node under one, itself included. */
const walk = (node: Node3D): Node3D[] => [node, ...node.children.flatMap(walk)]

// ── the site's composer: the reference ────────────────────────────────
//
// Copied from the experience page's inline script in
// scripts/intel-build-revolucion-site.ts (`render`), with the page's lit
// chips handed in instead of read from the DOM. Its lines are found in the
// script below, so a change there fails here.

function siteLine(lit: Readonly<Record<string, readonly string[]>>): string {
  const picked = (cat: string): string[] => (lit[cat] ?? []).map(text => '<b>' + text + '</b>')
  function join(ws: string[]): string {
    if (ws.length <= 1) return ws.join('')
    return ws.slice(0, -1).join(', ') + ' and ' + ws[ws.length - 1]
  }
  const w = picked('weather'), t = picked('time'), s = picked('setting'),
    c = picked('company'), m = picked('mood'), d = picked('drinks')
  const n = w.length + t.length + s.length + c.length + m.length + d.length
  if (!n) return '&ldquo;&hellip;&rdquo; &mdash; tap the words below and the entry writes itself.'
  const parts: string[] = []
  if (t.length || s.length) {
    let open = join(t.length ? t : [])
    if (s.length) open += (open ? ' on the ' : 'On the ') + join(s)
    if (open) parts.push(open)
  }
  if (w.length) parts.push(join(w) + ' coming in')
  let sent = parts.join(', ')
  const tail: string[] = []
  function cap(str: string): string { return str.replace(/^((?:<[^>]+>)*)(.)/, (_, tags: string, ch: string) => tags + ch.toUpperCase()) }
  if (c.length) tail.push(join(c))
  if (d.length) tail.push(join(d) + ' beside it')
  if (tail.length) sent += (sent ? '. ' : '') + cap(tail.join(', '))
  if (m.length) sent += (sent ? ' &mdash; ' : '') + 'a ' + join(m) + ' evening'
  sent = cap(sent || join(w.concat(t, s, c, m, d)))
  return '&ldquo;' + sent + '.&rdquo;'
}

/** The site's line as runs: its bold words, and the glue between them. */
function siteRuns(html: string): MomentRun[] {
  const decode = (text: string): string => text
    .replace(/&ldquo;/g, '“').replace(/&rdquo;/g, '”').replace(/&mdash;/g, '—').replace(/&hellip;/g, '…')
  const out: MomentRun[] = []
  for (const part of html.split(/(<b>[\s\S]*?<\/b>)/)) {
    if (!part) continue
    const bold = /^<b>([\s\S]*)<\/b>$/.exec(part)
    const run = { text: decode(bold ? bold[1]! : part), word: !!bold }
    const last = out[out.length - 1]
    if (last && !last.word && !run.word) out[out.length - 1] = { text: last.text + run.text, word: false }
    else out.push(run)
  }
  return out
}

const SITE = readFileSync(SITE_SCRIPT, 'utf8')

/** The site's chips, family by family, in the page's order. */
function siteChips(): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const m of SITE.matchAll(/<div class="chips" data-cat="([a-z]+)">([\s\S]*?)<\/div>/g)) {
    out[m[1]!] = [...m[2]!.matchAll(/<span class="chip(?: lit)?">([^<]*)<\/span>/g)].map(chip => chip[1]!)
  }
  return out
}

/** The chips the site's page opens with lit. */
function siteLit(): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const m of SITE.matchAll(/<div class="chips" data-cat="([a-z]+)">([\s\S]*?)<\/div>/g)) {
    out[m[1]!] = [...m[2]!.matchAll(/<span class="chip lit">([^<]*)<\/span>/g)].map(chip => chip[1]!)
  }
  return out
}

/** The ids of the starter list, family by family. */
const IDS: readonly string[] = MOMENT_STARTER.values.map(value => value.id)
const GROUP_OF = new Map<string, string>(MOMENT_STARTER.values.map(value => [value.id, value.group ?? '']))

/** The site's chip for a starter id: the same place in the same family. */
function chipOf(id: string): { cat: string; text: string } {
  const cat = GROUP_OF.get(id)!
  const family: string[] = MOMENT_STARTER.values.filter(value => value.group === cat).map(value => value.id)
  return { cat, text: siteChips()[cat]![family.indexOf(id)]! }
}

/** The site's line for a set of starter ids, lit on its page. */
function siteFor(ids: readonly string[]): MomentRun[] {
  const lit: Record<string, string[]> = {}
  // The page lights chips in its own order, whatever order they were tapped.
  for (const id of IDS) {
    if (!ids.includes(id)) continue
    const { cat, text } = chipOf(id)
    ;(lit[cat] ??= []).push(text)
  }
  return siteRuns(siteLine(lit))
}

/** Ours, for the same ids, in English. */
const oursFor = (ids: readonly string[]): MomentRun[] => [...momentSentence(ids, momentEnglish, 'en').runs]

/** A small seeded random, so every run of the spec asks the same picks. */
function random(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// ── the artifact ──────────────────────────────────────────────────────

describe('the moment', () => {
  it('states its role, its schema, its still and its words, has no page, and conforms with its fixtures', () => {
    expect(momentDecor.name).toBe('moment')
    expect(MOMENT_NAME).toBe('moment')
    expect(momentDecor.role).toBe('prop')
    expect(Object.keys(momentDecor.schema)).toEqual(['paper', 'open'])
    expect(MOMENT_SCHEMA.paper.options).toEqual(['sheet', 'fibre'])
    expect(momentDecor.still).toEqual({ at: 0.05 })
    expect(momentDecor.labelKey).toBe(MOMENT_KEYS.label)
    expect(momentDecor.hintKey).toBe(MOMENT_KEYS.hint)
    expect(momentDecor.aspect.partKey).toBe(MOMENT_KEYS.part)
    expect(momentDecor.aspect.part).toBe('Moment')
    expect(momentDecor.aspect.names).toBeUndefined()
    expect(momentDecor.depth).toBeUndefined()
    expect(momentDecor.label).toBe('the moment, in six cards')
    expect(conformDecor(momentDecor, momentFixtures)).toEqual([])
  })

  it('is made, stepped, set to every fixture and back, handled and let go twice, when lent the libraries', () => {
    expect(conformDecor(momentDecor, momentFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(momentDecor, momentFixtures, { context: lent })).toEqual([])
  }, 240_000)

  it('is made bare, as a still makes it: gathered, the invitation on the moment card, every tab waiting', () => {
    const made = momentDecor.make(lent) as MomentInstance
    expect(made.page).toBeUndefined()
    expect(made.write).toBeUndefined()
    expect(made.isOpen).toBe(false)
    expect(made.spread).toBe(0)
    expect(made.sentence).toEqual({ runs: [], text: '', count: 0 })
    expect(made.families.map(family => family.label)).toEqual(['Weather', 'Time of day', 'Setting', 'Company', 'Mood', 'Drinks'])
    expect(made.families.every(family => family.said === '')).toBe(true)
    // What it says for the page's mirror is the invitation, before a word is painted.
    expect(made.spoken).toEqual({ title: momentEnglish(MOMENT_KEYS.invite) })
    written(made)
    const text = inked.map(one => one.text).join(' ')
    for (const word of momentEnglish(MOMENT_KEYS.invite).split(/\s+/)) expect(text).toContain(word)
    expect(inked.map(one => one.text)).toContain('WEATHER')
    expect(inked.map(one => one.text)).toContain('MOMENT')
    made.dispose()
    made.dispose()
    expect((made.node as unknown as Node3D).destroyed).toBe(1)
  })

  it('is made with plain paper and writes its cards as it is first stepped: the moment card first, then the tabs', () => {
    const made = momentDecor.make(lent) as MomentInstance
    // Made: nothing written, only paper (a canvas meets a script's first
    // letters when it paints them, and that is not paid for in the making).
    expect(inked).toEqual([])
    expect(made.written).toEqual({ face: null, tabs: [null, null, null, null, null, null] })
    made.update(0, 0)
    expect(made.written.face).toEqual({ left: 0 })
    expect(made.written.tabs.every(tab => tab === null)).toBe(true)
    expect(inked.map(one => one.text)).toContain('MOMENT')
    expect(inked.map(one => one.text)).not.toContain('WEATHER')
    made.update(1 / 60, 1 / 60)
    expect(made.written.tabs.every(tab => tab !== null)).toBe(true)
    expect(inked.map(one => one.text)).toContain('WEATHER')
    // Its picture is taken after both, at the moment it states.
    expect(momentDecor.still.at).toBeGreaterThanOrEqual(2 / 60)
    made.dispose()
  })

  it('is seven gilt-edged cards, the moment card in front, the families behind it read from the top in the list\'s order', () => {
    const made = momentDecor.make(lent) as MomentInstance
    const node = made.node as unknown as Node3D
    const cards = walk(node).filter(one => one.label.startsWith('journal:moment:'))
    expect(cards.map(one => one.label)).toEqual([
      'journal:moment:family-6', 'journal:moment:family-5', 'journal:moment:family-4', 'journal:moment:family-3',
      'journal:moment:family-2', 'journal:moment:family-1', 'journal:moment:card',
    ])
    // Each card is above the one in front of it, and behind it.
    const ys = cards.map(one => one.position.y), zs = cards.map(one => one.position.z)
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i]).toBeLessThan(ys[i - 1]!)
      expect(zs[i]).toBeGreaterThan(zs[i - 1]!)
    }
    // Every card is a pictured face and a paper underside, and can be
    // pressed. Its gilt is painted on its face: an edge of metal a card's
    // thickness deep is narrower than a pixel and broke into dashes.
    for (const one of cards) {
      const meshes = one.children.filter((child): child is Mesh3D => child instanceof Mesh3D)
      expect(meshes).toHaveLength(2)
      expect(meshes[0]!.material.options['baseColorTexture']).toBeInstanceOf(Texture)
      expect(meshes.every(mesh => mesh.eventMode === 'static')).toBe(true)
    }
    written(made)
    expect(inked.length).toBeGreaterThan(0)
    made.dispose()
  })

  it('is carried about: dragged, it is picked up, and set down on the sheet it does what a press does', () => {
    const made = makeMoment({ ...lent, scene: standInScene({ calm: true }).scene })
    expect(made.portable).toBe(true)
    expect(momentDecor.aspect.part).toBe('Moment')
    made.dispose()
  })

  it('stays within the budgets: its pictures under 8 MB, its shapes under 20,000 triangles', () => {
    const made = momentDecor.make(lent) as MomentInstance
    expect(made.textureBytes).toBeLessThan(8 * 1024 * 1024)
    const triangles = walk(made.node as unknown as Node3D)
      .filter((one): one is Mesh3D => one instanceof Mesh3D)
      .reduce((sum, mesh) => {
        const indices = mesh.geometry.options['indices'] as Uint32Array | undefined
        return sum + (indices ? indices.length / 3 : 2)
      }, 0)
    expect(triangles).toBeGreaterThan(100)
    expect(triangles).toBeLessThan(20_000)
    made.dispose()
  })

  it('follows the entry: each word told is on its family\'s tab, and the moment card carries the site\'s sentence', () => {
    const { scene, tell, watchers } = standInScene()
    const made = written(makeMoment({ ...lent, scene }))
    expect(watchers.size).toBe(1)
    inked = []
    tell('moment', ['scotch', 'patio', 'conversation', 'golden-hour', 'close-friends', 'crisp-air'])
    expect(made.spoken).toEqual({ title: '“Golden hour on the patio, crisp air coming in. Close friends, scotch beside it — a conversation evening.”' })
    expect(made.sentence.text).toBe('“Golden hour on the patio, crisp air coming in. Close friends, scotch beside it — a conversation evening.”')
    expect(made.sentence.count).toBe(6)
    expect(made.families.map(family => [family.id, family.said])).toEqual([
      ['weather', 'crisp air'], ['time', 'golden hour'], ['setting', 'patio'],
      ['company', 'close friends'], ['mood', 'conversation'], ['drinks', 'scotch'],
    ])
    // Written: the words in the moment's ink, the tally in words, upright
    // in the loud ink (V2: it must read on a phone).
    const ink = wordInk('Moment')
    expect(inked.some(one => one.ink === ink && one.text.includes('Golden'))).toBe(true)
    expect(inked.some(one => one.text === '6 words, before the ash gets long' && one.ink === LOOK.inkLoud)).toBe(true)
    expect(inked.some(one => one.ink === ink && one.text === 'crisp air')).toBe(true)
    // Another word of another family is told: the cards are written again.
    tell('moment', ['scotch', 'patio', 'rain'])
    expect(made.sentence.text).toBe('“On the patio, rain coming in. Scotch beside it.”')
    expect(made.spoken.title).toBe(made.sentence.text)
    // A word for something else is not the moment's.
    const before = made.sentence
    tell('flavour', ['cedar'])
    expect(made.sentence).toBe(before)
    made.dispose()
    expect(watchers.size).toBe(0)
  })

  it('reads a word the page wrote in the hive\'s language as the starter word it names, on its tab and in its place', () => {
    const { scene, tell } = standInScene({ locale: 'es' })
    const made = written(makeMoment({ ...lent, scene }))
    const es = SAID['es']!
    // The page's Moment: line in Spanish, as a draft fed from it would hold it.
    tell('moment', [es['journal.choice.moment.scotch']!, es['journal.choice.moment.golden-hour']!, 'Jazz en la radio'])
    expect(made.families.find(family => family.id === 'time')?.words).toEqual([runningWord(es['journal.choice.moment.golden-hour']!, 'es')])
    expect(made.families.find(family => family.id === 'drinks')?.words).toEqual([runningWord(es['journal.choice.moment.scotch']!, 'es')])
    expect(made.sentence.count).toBe(3)
    // The same as the ids would compose.
    expect(made.sentence.text).toBe(momentSentence(['golden-hour', 'scotch', 'Jazz en la radio'], scene.t, 'es').text)
    made.dispose()
  })

  it('every press spreads it and asks for the drawer; it gathers by its act, never by a press', () => {
    const made = makeMoment({ ...lent, scene: standInScene({ calm: true }).scene })
    const acts = made.acts!
    expect(acts.map(act => act.key)).toEqual([MOMENT_KEYS.open, MOMENT_KEYS.close])
    expect(acts.map(act => act.label)).toEqual(["Spread the moment's cards", "Gather the moment's cards"])
    expect(acts.map(act => act.ready?.())).toEqual([true, false])
    expect(made.tap?.(made.node)).toBe('use')
    expect(made.isOpen).toBe(true)
    expect(made.spread).toBe(1)
    expect(acts.map(act => act.ready?.())).toEqual([true, true])
    // The drawer was put away (Escape, a press elsewhere): the next press
    // brings it straight back, and the cards stay spread.
    expect(made.tap?.(made.node)).toBe('use')
    expect(made.isOpen).toBe(true)
    expect(made.spread).toBe(1)
    // It says it stands spread, so a still makes it spread.
    expect(made.showing).toEqual({ paper: 'sheet', open: true })
    // The gather act, as the scene runs it when the drawer goes away.
    expect(acts[1]!.run()).toBeUndefined()
    expect(made.isOpen).toBe(false)
    expect(made.spread).toBe(0)
    expect(made.showing).toEqual({ paper: 'sheet', open: false })
    expect(acts[0]!.run()).toBe('use')
    expect(made.spread).toBe(1)
    made.dispose()
  })

  it('asks for the drawer with its first press one level in, where it already stands spread, and is not gathered there', () => {
    const deep = makeMoment({ ...lent, scene: standInScene({ level: 1, calm: true }).scene })
    expect(deep.isOpen).toBe(true)
    expect(deep.acts!.map(act => act.ready?.())).toEqual([true, false])
    expect(deep.tap?.(deep.node)).toBe('use')
    expect(deep.isOpen).toBe(true)
    expect(deep.spread).toBe(1)
    deep.acts![1]!.run()
    expect(deep.spread).toBe(1)
    deep.dispose()
    // Its tile says it stands open: the same.
    const told = makeMoment({ ...lent, scene: standInScene({ calm: true }).scene }, { open: true })
    expect(told.tap?.(told.node)).toBe('use')
    expect(told.spread).toBe(1)
    expect(told.showing).toEqual({ paper: 'sheet', open: true })
    // Picked up it gathers; set down it stands spread again.
    told.carried(true)
    expect(told.spread).toBe(0)
    told.carried(false)
    expect(told.spread).toBe(1)
    told.dispose()
  })

  it('moves over the depth time, eased, and where less motion is asked for is where it goes at once', () => {
    const moving = makeMoment({ ...lent, scene: standInScene().scene })
    moving.update(0, 10)
    moving.tap?.(moving.node)
    expect(moving.spread).toBe(0)
    moving.update(0, 10 + 0.18)
    expect(moving.spread).toBeGreaterThan(0.3)
    expect(moving.spread).toBeLessThan(1)
    moving.update(0, 10 + 0.4)
    expect(moving.spread).toBe(1)
    moving.dispose()
    const calm = makeMoment({ ...lent, scene: standInScene({ calm: true }).scene })
    calm.tap?.(calm.node)
    expect(calm.spread).toBe(1)
    calm.dispose()
  })

  it('stands spread one press in from the room, and when its tile says so', () => {
    const deep = makeMoment({ ...lent, scene: standInScene({ level: 1 }).scene })
    expect(deep.isOpen).toBe(true)
    expect(deep.spread).toBe(1)
    deep.dispose()
    const told = makeMoment(lent, { open: true })
    expect(told.spread).toBe(1)
    told.set({ open: false })
    told.update(0, 5)
    expect(told.isOpen).toBe(false)
    told.dispose()
  })

  it('lifts under the pointer and gathers tight in the hand, and lies down again when set down', () => {
    const made = makeMoment({ ...lent, scene: standInScene({ calm: true }).scene })
    const front = (): Node3D => walk(made.node as unknown as Node3D).find(one => one.label === 'journal:moment:card')!
    const rest = front().position.z
    made.hovered(true)
    expect(front().position.z).toBeGreaterThan(rest)
    expect(front().rotation.x).toBeLessThan(0)
    made.hovered(false)
    expect(front().position.z).toBeCloseTo(rest)
    made.tap?.(made.node)
    made.carried(true)
    expect(made.isOpen).toBe(false)
    const top = walk(made.node as unknown as Node3D).find(one => one.label === 'journal:moment:family-6')!
    expect(top.position.y - front().position.y).toBeCloseTo(MOMENT_FAMILY_CARDS * MOMENT_STRIP.held)
    made.carried(false)
    expect(top.position.y - front().position.y).toBeCloseTo(MOMENT_FAMILY_CARDS * MOMENT_STRIP.gathered)
    made.dispose()
  })

  it('casts a longer, wider, softer, fainter shadow in the hand, falling further from the key than at rest', () => {
    const made = makeMoment({ ...lent, scene: standInScene({ calm: true }).scene })
    // Its two shadows are the first things on its deck, drawn behind everything:
    // the one it throws at rest, and the one it throws in the hand.
    const deck = (made.node as unknown as Node3D).children[0]!
    const [rest, hand] = [deck.children[0]!, deck.children[1]!]
    const alphas = (node: Node3D): number[] => node.children.map(child => (child as Mesh3D).material.alpha)
    const wide = (node: Node3D): number => Math.max(...node.children.map(child => Number((child as Mesh3D).geometry.options['width'])))
    // How strong each layer was cast, before it was drawn fainter.
    const castAs = (node: Node3D): number[] => node.children.map(child => Number((child as Mesh3D).material.options['alpha']))
    const cast = { rest: castAs(rest), hand: castAs(hand) }
    expect(rest.visible).toBe(true)
    expect(hand.visible).toBe(false)
    expect(wide(hand)).toBeGreaterThan(wide(rest))
    made.carried(true)
    // In the hand: the resting shadow gives way to the hand's.
    expect(rest.visible).toBe(false)
    expect(hand.visible).toBe(true)
    // It falls further away from the key (the key is up and to the left).
    expect(hand.position.x).toBeGreaterThan(rest.position.x + 0.3)
    expect(hand.position.y).toBeLessThan(rest.position.y - 0.3)
    alphas(hand).forEach((alpha, i) => {
      expect(alpha).toBeGreaterThan(0)
      expect(alpha).toBeCloseTo(cast.hand[i]! * MOMENT_HELD_SHADOW.shade)
    })
    made.carried(false)
    expect(rest.visible).toBe(true)
    expect(hand.visible).toBe(false)
    alphas(rest).forEach((alpha, i) => expect(alpha).toBeCloseTo(cast.rest[i]!))
    expect(momentShade(0, 0, 1).held).toBeGreaterThan(momentShade(1, 1, 0).lift)
    expect(MOMENT_HELD_SHADOW.softness).toBeGreaterThan(0.6)
    made.dispose()
  })

  it('says its words through the scene, in the scene\'s language, and writes them again when the language changes', () => {
    const { scene, tell, change, sceneWatchers } = standInScene()
    const made = written(makeMoment({ ...lent, scene }))
    expect(sceneWatchers.size).toBe(1)
    tell('moment', ['golden-hour', 'patio', 'scotch'])
    expect(inked.map(one => one.text)).toContain('TIME OF DAY')
    inked = []
    change({ locale: 'de' })
    const de = SAID['de']!
    expect(made.families.map(family => family.label)).toEqual(momentGroups().map(group => de[group.labelKey]))
    expect(made.families.find(family => family.id === 'time')?.words).toEqual([de['journal.choice.moment.golden-hour']])
    // Written again at once, tabs and moment card, in German.
    const text = inked.map(one => one.text)
    expect(text).toContain(de['journal.choice-group.moment.time']!.toLocaleUpperCase('de'))
    expect(text).toContain(de['journal.moment.part']!.toLocaleUpperCase('de'))
    expect(made.spoken.title).toBe(momentSentence(['golden-hour', 'patio', 'scotch'], scene.t, 'de').text)
    made.dispose()
    expect(sceneWatchers.size).toBe(0)
  })

  it('casts its shadows again in the room\'s look when the room changes, and leaves its cards as they are', () => {
    const { scene, change } = standInScene({ calm: true })
    const made = written(makeMoment({ ...lent, scene }))
    const deck = (made.node as unknown as Node3D).children[0]!
    const first = deck.children[0]!, last = deck.children[deck.children.length - 1]!
    const tint = (node: Node3D): unknown => ((node.children[0] as Mesh3D).material.options['baseColor'])
    expect(tint(first)).toBe(toNumber(LOOK.shadow))
    const cards = deck.children.filter(one => one.label.startsWith('journal:moment:'))
    change({ look: EVENING_LOOK })
    const now = deck.children[0]!
    expect(now).not.toBe(first)
    expect(first.destroyed).toBe(1)
    expect(last.destroyed).toBe(1)
    expect(tint(now)).toBe(toNumber(EVENING_LOOK.shadow))
    expect(tint(deck.children[deck.children.length - 1]!)).toBe(toNumber(EVENING_LOOK.shadow))
    // The cards are the same cards, in the same order, between the shadows.
    expect(deck.children.filter(one => one.label.startsWith('journal:moment:'))).toEqual(cards)
    expect(deck.children).toHaveLength(cards.length + 3)
    made.dispose()
  })

  it('is cut from another stock without being made again', () => {
    const made = written(makeMoment(lent))
    // Each card's face is its first mesh, and is pictured.
    const pictures = walk(made.node as unknown as Node3D).filter(one => one.label.startsWith('journal:moment:'))
      .map(card => (card.children[0] as Mesh3D).material.options['baseColorTexture'] as Texture | undefined).filter((t): t is Texture => !!t)
    expect(pictures).toHaveLength(7)
    const before = pictures.map(picture => picture.updated)
    made.set({ paper: 'fibre' })
    expect(pictures.every((picture, i) => picture.updated > before[i]!)).toBe(true)
    made.dispose()
  })
})

// ── where the cards stand ─────────────────────────────────────────────

describe('where the cards stand', () => {
  it('keeps the stack centred however far it is spread, each card tipped at its foot and never behind the one it lies on', () => {
    const half = MOMENT_CARD.tall / 2
    // A card's top edge, and a point of it a strip below its top (where the
    // card in front's top edge lies on it).
    const topOf = (pose: MomentPose) => ({ y: pose.y + half * Math.cos(pose.tilt), z: pose.z + half * Math.sin(pose.tilt) })
    const below = (pose: MomentPose, down: number) => pose.z + (half - down) * Math.sin(pose.tilt)
    for (const spread of [0, 0.5, 1]) for (const hover of [0, 1]) for (const held of [0, 1]) {
      const poses = Array.from({ length: MOMENT_FAMILY_CARDS + 1 }, (_, depth) => momentPose(depth, spread, hover, held))
      const strip = momentStrip(spread, held)
      expect(topOf(poses[0]!).y + topOf(poses[MOMENT_FAMILY_CARDS]!).y).toBeCloseTo(2 * half)
      for (let depth = 1; depth < poses.length; depth++) {
        expect(topOf(poses[depth]!).y - topOf(poses[depth - 1]!).y).toBeCloseTo(strip)
        // Where the card in front's top lies on this one, the card in front
        // is in front, by more than a card's thickness.
        expect(topOf(poses[depth - 1]!).z - below(poses[depth]!, strip)).toBeGreaterThan(MOMENT_CARD.thick)
      }
      // Tipped up, never down: the foot comes toward the viewer.
      for (const pose of poses) expect(pose.tilt).toBeLessThanOrEqual(0)
    }
    expect(momentStrip(1, 0)).toBeGreaterThan(momentStrip(0, 0))
    expect(momentStrip(0, 1)).toBeLessThan(momentStrip(0, 0))
  })

  it('stays inside the room it says it takes, spread and fanned', () => {
    const made = makeMoment(lent, { open: true })
    const { x, y } = made.extent
    for (let depth = 0; depth <= MOMENT_FAMILY_CARDS; depth++) {
      const pose = momentPose(depth, 1, 1, 0)
      const reach = (MOMENT_CARD.wide / 2) * Math.cos(pose.turn) + (MOMENT_CARD.tall / 2) * Math.abs(Math.sin(pose.turn))
      expect(Math.abs(pose.x) + reach).toBeLessThanOrEqual(x / 2)
      const tall = (MOMENT_CARD.tall / 2) * Math.cos(pose.turn) + (MOMENT_CARD.wide / 2) * Math.abs(Math.sin(pose.turn))
      expect(Math.abs(pose.y) + tall).toBeLessThanOrEqual(y / 2 + 0.6)
    }
    made.dispose()
  })
})

// ── the cards' shapes and pictures ────────────────────────────────────

describe('the cards', () => {
  it('are round-cornered: no part of a face lies outside the card, and each face is cut at its tab', () => {
    expect(halfWidthAt(0)).toBe(MOMENT_CARD.wide / 2)
    expect(halfWidthAt(MOMENT_CARD.tall / 2)).toBeCloseTo(MOMENT_CARD.wide / 2 - MOMENT_CARD.corner)
    const levels = cardLevels(6, [1])
    expect(levels[0]).toBe(-MOMENT_CARD.tall / 2)
    expect(levels[levels.length - 1]).toBe(MOMENT_CARD.tall / 2)
    expect(levels).toContain(1)
    const face = cardFace(1, 6, tabPicture('high'), [MOMENT_CARD.tall / 2 - MOMENT_TAB])
    for (let i = 0; i < face.positions.length; i += 3) {
      const [x, y, z] = [face.positions[i]!, face.positions[i + 1]!, face.positions[i + 2]!]
      expect(Math.abs(x)).toBeLessThanOrEqual(halfWidthAt(y) + 1e-6)
      expect(z).toBeCloseTo(MOMENT_CARD.thick / 2)
    }
    for (const uv of face.uvs) { expect(uv).toBeGreaterThanOrEqual(0); expect(uv).toBeLessThanOrEqual(1) }
    expect(Math.max(...face.indices)).toBeLessThan(face.positions.length / 3)
  })

  it('lay a family card\'s tab at the paper\'s own scale over its top, and its foot under the rest', () => {
    const at = tabPicture('high')
    const size = MOMENT_PICTURE.high
    const split = size.tab / (size.tab + size.foot)
    expect(at(MOMENT_CARD.tall / 2)).toBe(0)
    expect(at(MOMENT_CARD.tall / 2 - MOMENT_TAB)).toBeCloseTo(split)
    expect(at(-MOMENT_CARD.tall / 2)).toBeCloseTo(1)
    // Across and down the tab, a centimetre is the same number of pixels.
    expect(size.tab / MOMENT_TAB).toBeCloseTo(size.wide / MOMENT_CARD.wide, 0)
    expect(wholePicture()(0)).toBeCloseTo(0.5)
    expect(MOMENT_PICTURE.high.face / MOMENT_PICTURE.high.wide).toBeCloseTo(MOMENT_CARD.tall / MOMENT_CARD.wide, 2)
  })

  it('face the viewer on top and away underneath, their edge facing out all the way round', () => {
    const top = cardFace(1, 4), bottom = cardFace(-1, 4)
    const facing = (arrays: typeof top): number[] => {
      const out: number[] = []
      for (let i = 0; i < arrays.indices.length; i += 3) {
        const [a, b, c] = [arrays.indices[i]!, arrays.indices[i + 1]!, arrays.indices[i + 2]!].map(k => [arrays.positions[k * 3]!, arrays.positions[k * 3 + 1]!])
        out.push((b![0]! - a![0]!) * (c![1]! - a![1]!) - (b![1]! - a![1]!) * (c![0]! - a![0]!))
      }
      return out.filter(area => Math.abs(area) > 1e-9)
    }
    expect(facing(top).every(area => area > 0)).toBe(true)
    expect(facing(bottom).every(area => area < 0)).toBe(true)
  })

  it('fit the sentence to the room: smaller hand for a longer moment, cut short only past the smallest', () => {
    const measurer = { width: (text: string) => [...text].length * 10 }
    const short = fitHand('Golden hour on the patio.', measurer, 600, 300, 64)
    const long = fitHand('word '.repeat(120).trim(), measurer, 600, 300, 64)
    expect(short.cut).toBe(false)
    expect(long.size).toBeLessThan(short.size)
    expect(long.shown * long.line).toBeLessThanOrEqual(300 + 1e-6)
    const endless = fitHand('word '.repeat(2000).trim(), measurer, 600, 300, 64)
    expect(endless.cut).toBe(true)
  })

  it('are written right to left only where their first letter is: a quoted English sentence is not', () => {
    expect(isRightToLeft('“Golden hour on the patio.”')).toBe(false)
    expect(isRightToLeft('Moment')).toBe(false)
    expect(isRightToLeft('— 6 words')).toBe(false)
    const ar = sayIn('ar')
    expect(isRightToLeft(momentSentence(['golden-hour', 'patio'], ar, 'ar').text)).toBe(true)
    expect(isRightToLeft(ar('journal.moment.part'))).toBe(true)
    expect(isRightToLeft('«שעת זהב»')).toBe(true)
    expect(isRightToLeft(sayIn('hi')('journal.moment.part'))).toBe(false)
  })

  it('lay a family\'s words on a tab whole: as many as fit, then how many more there are', () => {
    const join = (words: readonly string[]): string => words.join(', ')
    const more = (count: number): string => `+${count} more`
    const wide = (text: string): number => [...text].length * 10
    const words = ['golden hour', 'late night', 'morning', 'afternoon']
    // One line of twenty letters: the first word and the count of the rest.
    expect(tabLines(words, join, more, [200], wide)).toEqual({ lines: [{ words: 'golden hour', after: '\u2003+3 more' }], left: 3 })
    // Two lines: the first ends on the comma, the second takes the rest.
    expect(tabLines(words, join, more, [200, 300], wide)).toEqual({
      lines: [{ words: 'golden hour', after: ',' }, { words: 'late night, morning, afternoon', after: '' }], left: 0,
    })
    // A word wider than the line is still written whole, never broken.
    expect(tabLines(['extraordinarily-long-word', 'x'], join, more, [100], wide)).toEqual({
      lines: [{ words: 'extraordinarily-long-word', after: '\u2003+1 more' }], left: 1,
    })
    // No word fits on the last line beside the count: it says only the count.
    expect(tabLines(['golden hour', 'afternoon light'], join, more, [200, 80], wide)).toEqual({
      lines: [{ words: 'golden hour', after: ',' }, { words: '', after: '+1 more' }], left: 1,
    })
    expect(tabLines([], join, more, [200], wide)).toEqual({ lines: [], left: 0 })
    // The comma a line ends on is the language's own.
    expect(listComma(join)).toBe(',')
    expect(listComma(momentListOf(sayIn('ja'), 'ja'))).toBe('、')
    expect(listComma(momentListOf(sayIn('ar'), 'ar'))).toBe(sayIn('ar')('journal.moment.sentence.list').replace('{list}', '').replace('{next}', '').trimEnd())
  })

  it('write the sentence whole where it fits, else the most told words that fit and the count of the rest, never a word cut', () => {
    const measurer = { width: (text: string) => [...text].length * 10 }
    const say = sayIn('en')
    const sentence = momentSentence(IDS, say, 'en')
    const more = (count: number): string => say(MOMENT_KEYS.more, { count })
    const whole = fitSentence(sentence.runs, more, measurer, 600, 3000, 64)
    expect(whole.left).toBe(0)
    expect(whole.runs).toBe(sentence.runs)
    const cut = fitSentence(sentence.runs, more, measurer, 600, 200, 64)
    expect(cut.left).toBeGreaterThan(0)
    expect(cut.fitted.cut).toBe(false)
    const kept = cut.runs.slice(0, -1)
    const tail = cut.runs[cut.runs.length - 1]!
    expect(tail.text.trim()).toBe(more(cut.left))
    // What is kept is the sentence's own runs up to the end of a told word.
    expect(kept.at(-1)?.word).toBe(true)
    expect(kept).toEqual(sentence.runs.slice(0, kept.length))
    expect(kept.filter(run => run.word)).toHaveLength(sentence.runs.filter(run => run.word).length - cut.left)
  })

  it('write all forty-one words on the tabs in German and in Russian without cutting one, at every size the cards are painted', () => {
    let left = 0, twice = 0
    for (const locale of ['de', 'ru']) {
      const say = sayIn(locale)
      const join = momentListOf(say, locale)
      const comma = listComma(join)
      const more = (count: number): string => say(MOMENT_KEYS.more, { count })
      const families = momentFamilies(IDS, say, locale)
      expect(families.flatMap(family => family.words)).toHaveLength(IDS.length)
      for (const tier of ['high', 'mid', 'low'] as const) {
        const size = MOMENT_PICTURE[tier]
        for (const lines of [1, 2] as const) {
          for (const [i, family] of families.entries()) {
            inked = []
            const laid = paintMomentTab(
              brush(size.wide, size.tab + size.foot) as never, size.wide, size.tab + size.foot, size.tab,
              { label: family.label, words: family.words, join, more, part: say(MOMENT_KEYS.part), locale, lines },
              LOOK.plate, 31 + i * 7,
            )
            expect(laid.lines.length).toBeLessThanOrEqual(lines)
            // Every piece written in the moment's ink is whole words of its
            // family, joined in the language's commas.
            const told = inked.filter(one => one.ink === wordInk(say(MOMENT_KEYS.part))).map(one => one.text)
            const written = told.flatMap(text => text.split(comma).map(word => word.trim()).filter(Boolean))
            expect(written).toEqual(family.words.slice(0, family.words.length - laid.left))
            // And the rest are counted, in the loud ink, never dropped.
            const count = inked.filter(one => one.ink === LOOK.inkLoud).map(one => one.text.trim())
            expect(count).toEqual(laid.left ? [more(laid.left)] : [])
            if (laid.left) left++
            if (laid.lines.length === 2) twice++
          }
        }
      }
    }
    // Both paths were walked: words left over and counted, and a second line.
    expect(left).toBeGreaterThan(0)
    expect(twice).toBeGreaterThan(0)
  })
})

// ── the sentence ──────────────────────────────────────────────────────

describe('the sentence', () => {
  it('reads the site\'s composer and its forty-one words from the site\'s own script, as text', () => {
    for (const line of [
      "return ws.slice(0, -1).join(', ') + ' and ' + ws[ws.length - 1];",
      "var open = join(t.length ? t : []);",
      "if (s.length) open += (open ? ' on the ' : 'On the ') + join(s);",
      "if (w.length) parts.push(join(w) + ' coming in');",
      "var sent = parts.join(', ');",
      "function cap(str){ return str.replace(/^((?:<[^>]+>)*)(.)/, function(_, tags, ch){ return tags + ch.toUpperCase(); }); }",
      "if (c.length) tail.push(join(c));",
      "if (d.length) tail.push(join(d) + ' beside it');",
      "if (tail.length) sent += (sent ? '. ' : '') + cap(tail.join(', '));",
      "if (m.length) sent += (sent ? ' &mdash; ' : '') + 'a ' + join(m) + ' evening';",
      "sent = cap(sent || join(w.concat(t, s, c, m, d)));",
      "line.innerHTML = '&ldquo;' + sent + '.&rdquo;';",
    ]) expect(SITE, line).toContain(line)
    // The site's six families, in its order, word for word ours.
    const chips = siteChips()
    const groups = momentGroups()
    expect(Object.keys(chips)).toEqual(groups.map(group => group.id))
    expect(Object.keys(chips)).toEqual(Object.values(MOMENT_SENTENCE_FAMILIES))
    for (const group of groups) {
      expect(chips[group.id], group.id).toEqual(group.choices.map(choice => runningWord(momentEnglish(choice.labelKey), 'en')))
    }
    expect(Object.values(chips).flat()).toHaveLength(41)
  })

  it('says what the site\'s page says as it opens', () => {
    const lit = siteLit()
    const ids = IDS.filter(id => lit[chipOf(id).cat]?.includes(chipOf(id).text))
    expect(ids).toHaveLength(6)
    expect(oursFor(ids)).toEqual(siteRuns(siteLine(lit)))
    expect(momentSentence(ids, momentEnglish, 'en').text)
      .toBe('“Golden hour on the patio, crisp air coming in. Close friends, scotch beside it — a conversation evening.”')
  })

  it('composes the site\'s sentence, word for word and run for run, for every one word, every two, many more, and all', () => {
    let compared = 0
    const same = (ids: readonly string[]): void => {
      expect(oursFor(ids), ids.join(',')).toEqual(siteFor(ids))
      compared++
    }
    for (const id of IDS) same([id])
    for (let i = 0; i < IDS.length; i++) for (let j = i + 1; j < IDS.length; j++) same([IDS[i]!, IDS[j]!])
    const next = random(1212)
    for (let n = 0; n < 600; n++) {
      const ids = IDS.filter(() => next() < 0.06 + (n % 7) * 0.05)
      if (ids.length) same(ids)
    }
    // Every family with none, one, two and three words told, in every mix.
    const families = Object.values(MOMENT_SENTENCE_FAMILIES)
    for (let mask = 1; mask < 4 ** families.length; mask += 7) {
      const ids: string[] = []
      families.forEach((family, f) => {
        const take = Math.floor(mask / 4 ** f) % 4
        ids.push(...IDS.filter(id => GROUP_OF.get(id) === family).slice(0, take))
      })
      if (ids.length) same(ids)
    }
    same(IDS)
    expect(compared).toBeGreaterThan(1300)
  })

  it('composes the same sentence however the words were stored and in whatever order they were told', () => {
    const told = ['crisp-air', 'golden-hour', 'patio', 'close-friends', 'conversation', 'scotch']
    const shuffled = ['Scotch', 'conversation', 'Golden hour', 'patio', 'close friends', 'crisp-air', 'golden-hour']
    expect(momentSentence(shuffled, momentEnglish, 'en')).toEqual(momentSentence(told, momentEnglish, 'en'))
  })

  it('says nothing for nothing told', () => {
    expect(composeMoment([])).toEqual({ runs: [], text: '', count: 0 })
    expect(momentSentence([], momentEnglish, 'en')).toEqual({ runs: [], text: '', count: 0 })
    expect(momentSentence([7, true, '', '  '], momentEnglish, 'en').count).toBe(0)
  })

  it('names the words of no family last, after the drinks, exactly as they were typed', () => {
    const picks = momentPicks(['scotch', 'Jazz on the radio', 'patio', 'Card game'], momentEnglish, 'en')
    expect(picks.map(pick => pick.word)).toEqual(['patio', 'scotch', 'Jazz on the radio', 'Card game'])
    expect(composeMoment(picks).text).toBe('“On the patio. Scotch beside it, Jazz on the radio and Card game.”')
    expect(composeMoment([{ word: 'by the river' }]).text).toBe('“By the river.”')
  })

  it('composes in every language the hive speaks, each template keeping its parts', () => {
    const experience = EXPERIENCE_WORDS as Catalog
    const own = WORDS as Catalog
    const ids = ['crisp-air', 'golden-hour', 'patio', 'beach', 'close-friends', 'family', 'conversation', 'scotch', 'tea']
    for (const locale of LOCALES) {
      const catalog = { ...experience[locale], ...own[locale] }
      const say = (key: string): string => catalog[key] ?? key
      const grammar = momentGrammar(say, locale)
      for (const name of Object.keys(MOMENT_SENTENCE_KEYS) as (keyof typeof MOMENT_SENTENCE_KEYS)[]) {
        expect(grammar[name], `${locale} ${name}`).toBe(own[locale]![MOMENT_SENTENCE_KEYS[name]])
      }
      const sentence = momentSentence(ids, say, locale)
      expect(sentence.count).toBe(ids.length)
      const words = sentence.runs.filter(run => run.word).map(run => run.text.toLocaleLowerCase(locale))
      expect(words, locale).toHaveLength(ids.length)
      for (const id of ids) {
        const label = experience[locale]![`journal.choice.moment.${id}`]!
        expect(words, `${locale} ${id}`).toContain(runningWord(label, locale).toLocaleLowerCase(locale))
      }
    }
  })

  it('stands on the English for a template that lost a part, and keeps a language\'s own capitals', () => {
    const broken = momentGrammar(key => (key === MOMENT_SENTENCE_KEYS.air ? 'nothing coming in' : key), 'xx')
    expect(broken.air).toBe(MOMENT_ENGLISH_GRAMMAR.air)
    expect(broken.list).toBe(MOMENT_ENGLISH_GRAMMAR.list)
    expect(runningWord('Golden hour', 'en')).toBe('golden hour')
    expect(runningWord('Goldene Stunde', 'de')).toBe('Goldene Stunde')
    expect(runningWord('Ilık gece', 'tr')).toBe('ılık gece')
    expect(runningWord('Wiski Skotlandia', 'id')).toBe('wiski Skotlandia')
    expect(runningWord('ゴールデンアワー', 'ja')).toBe('ゴールデンアワー')
    const picks: MomentPick[] = [{ word: 'ılık gece', group: 'weather' }]
    expect(composeMoment(picks, { ...MOMENT_ENGLISH_GRAMMAR, locale: 'tr', air: '{weather}' }).text).toBe('“Ilık gece.”')
    expect(composeMoment([{ word: 'istanbul', group: 'setting' }], { ...MOMENT_ENGLISH_GRAMMAR, locale: 'tr', where: '{setting}' }).text).toBe('“İstanbul.”')
  })
})

// ── its answers ───────────────────────────────────────────────────────

/** One host where two people offered words for the moment, and one host
 *  that never answers. */
async function offered(): Promise<FeedDeps> {
  const sig = (n: number): string => n.toString(16).padStart(64, '0')
  const listKey = (await needListKey('moment'))!
  const listAddress = (await needListPoolAddress('moment'))!
  const ALICE = sig(0xa1), BOB = sig(0xb0)
  const docs: Record<string, Record<string, unknown>> = {
    [sig(1)]: { kind: 'need-list', name: 'moment', values: ['Golden hour', 'Rooftop bar', 'Card game'], at: 1 },
    [sig(2)]: { kind: 'need-list', name: 'moment', values: ['rooftop bar', 'Jazz'], at: 1 },
  }
  const indexes: Record<string, Record<string, unknown>> = {
    [`one.test|${ALICE}`]: { [listKey]: sig(1) },
    [`one.test|${BOB}`]: { [listKey]: sig(2) },
  }
  return {
    hosts: () => ['one.test', 'slow.test'],
    listing: async (host, address) => {
      if (host === 'slow.test') return new Promise(() => undefined)
      return address === listAddress ? { state: 'listed', text: [ALICE, BOB].join('\n') } : { state: 'absent' }
    },
    roots: async (host, pubkey) => indexes[`${host}|${pubkey}`] ?? null,
    readJson: async s => docs[s] ?? null,
    now: () => 0,
  }
}

describe('its answers', () => {
  it('deals the forty-one words under their six families, by their catalog words, each with its id', () => {
    const choices = momentStarterChoices(momentEnglish)
    expect(choices).toHaveLength(41)
    expect(choices.map(choice => choice.id)).toEqual(IDS)
    expect([...new Set(choices.map(choice => choice.group))]).toEqual(['Weather', 'Time of day', 'Setting', 'Company', 'Mood', 'Drinks'])
    expect(choices.find(choice => choice.id === 'golden-hour')).toEqual({ label: 'Golden hour', id: 'golden-hour', group: 'Time of day' })
  })

  it('offers the starter words alone where nothing can be asked', async () => {
    expect(await momentChoices({ deps: () => null, say: momentEnglish })).toEqual(momentStarterChoices(momentEnglish))
    expect(await momentChoices({ deps: () => { throw new Error('offline') }, say: momentEnglish })).toEqual(momentStarterChoices(momentEnglish))
  })

  it('adds what others offered after the starter words, most said first, a word offered that is a starter word once', async () => {
    const started = Date.now()
    const choices = await momentChoices({ deps: offered, say: momentEnglish, wait: 60 })
    expect(Date.now() - started).toBeLessThan(MOMENT_HOSTS_WAIT_MS)
    expect(choices.slice(0, 41)).toEqual(momentStarterChoices(momentEnglish))
    expect(choices.slice(41)).toEqual([
      { label: 'Rooftop bar', group: 'Offered by others' },
      { label: 'Card game', group: 'Offered by others' },
      { label: 'Jazz', group: 'Offered by others' },
    ])
    expect(choices.filter(choice => choice.label === 'Golden hour')).toHaveLength(1)
  })

  it('is the aspect: its choices are those answers, and it composes the entry\'s sentence for a scene that asks', async () => {
    const aspect = momentAspect({ deps: () => null, say: momentEnglish })
    expect(await aspect.choices()).toEqual(momentStarterChoices(momentEnglish))
    expect(aspect.sentence(['tea', 'solo', 'morning']).text).toBe('“Morning. Solo, tea beside it.”')
    expect(momentFamilies(['tea', 'coffee'], momentEnglish, 'en').find(family => family.id === 'drinks')?.said).toBe('coffee, tea')
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('its words', () => {
  it('has its words in all fourteen languages, every key under journal.moment., every token kept', () => {
    const words = WORDS as Catalog
    expect(Object.keys(words)).toEqual([...LOCALES])
    const keys = Object.keys(words['en']!).sort()
    for (const key of keys) {
      expect(key.startsWith('journal.moment.')).toBe(true)
      expect(key).toMatch(/^journal(?:\.[A-Za-z0-9-]+)+$/)
    }
    const tokens = (text: string): string[] => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]!))].sort()
    for (const locale of LOCALES) {
      expect(Object.keys(words[locale]!).sort(), locale).toEqual(keys)
      for (const key of keys) {
        const said = words[locale]![key]!
        expect(said.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
        expect(tokens(said), `${locale} ${key}`).toEqual(tokens(words['en']![key]!))
        // Every word a person reads is said in the language, not left in English.
        if (locale !== 'en' && !key.startsWith('journal.moment.sentence.')) expect(said, `${locale} ${key}`).not.toBe(words['en']![key])
      }
    }
  })

  it('keeps no key another fragment owns', () => {
    const own = Object.keys((WORDS as Catalog)['en']!)
    const others = [...Object.keys((EXPERIENCE_WORDS as Catalog)['en']!), ...Object.keys((CHOICES_WORDS as Catalog)['en']!)]
    expect(own.filter(key => others.includes(key))).toEqual([])
  })

  it('says how many words in English where no catalog has the word yet', () => {
    expect(momentEnglish(MOMENT_KEYS.tally, { count: 1 })).toBe('One word, before the ash gets long')
    expect(momentEnglish(MOMENT_KEYS.tally, { count: 4 })).toBe('4 words, before the ash gets long')
    expect(momentEnglish('journal.choice.moment.golden-hour')).toBe('Golden hour')
    expect(momentEnglish('journal.choices.others')).toBe('Offered by others')
  })
})

// ── its colours ───────────────────────────────────────────────────────

function sourcesHere(): string[] {
  return (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))
}

describe('its colours', () => {
  it('names no colour of its own: every one is the look\'s', () => {
    const colour = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const sources = sourcesHere().filter(path => !path.endsWith('.spec.ts'))
    expect(sources.length).toBeGreaterThan(5)
    for (const path of sources) expect(readFileSync(path, 'utf8'), path).not.toMatch(colour)
  })
})

// ── its bee ───────────────────────────────────────────────────────────

function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    services,
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      const ready = waiting.get(key) ?? []
      waiting.delete(key)
      for (const then of ready) then(value)
    },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

/** The modules a source runs at load: every value `import`/`export … from`
 *  and every bare `import '…'`. Type-only imports are erased and left out. */
function loadedAtLoad(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const out: string[] = []
  for (const m of code.matchAll(/^\s*(import|export)\s+(type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    if (m[2]) continue
    const named = /^\{([^}]*)\}$/.exec(m[3]!.trim())
    const typesOnly = m[1] === 'import' && !!named
      && named[1]!.split(',').map(part => part.trim()).filter(Boolean).every(part => part.startsWith('type '))
    if (!typesOnly) out.push(m[4]!)
  }
  for (const m of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) out.push(m[1]!)
  return out
}

/** Every module a source names, at load or later. */
const named = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)

describe('the moment\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  it('offers the word as a prop, and brings the moment only when the registry is asked to', async () => {
    await import('./moment.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['moment'])
    expect(registry.roleOf('moment')).toBe('prop')
    expect(registry.named('moment')).toBeUndefined()
    const [brought] = await registry.load(['moment'])
    expect(brought?.name).toBe('moment')
    expect(decorRole(brought!)).toBe('prop')
    expect(registry.named('moment')).toBe(brought)
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./moment.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.MomentDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the moment\'s directory', () => {
  it('has the parts every artifact has, its words among them', () => {
    const names = readdirSync(here)
    for (const part of ['moment.drone.ts', 'moment-decor.ts', 'moment.fixtures.ts', 'moment.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toContain('words.json')
  })

  it('registers from its bee only, and the bee brings the moment\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'moment.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./moment-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('reaches the hosts only when the drawer is opened: the live reads are brought then, never at load', () => {
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      expect(loadedAtLoad(readFileSync(path, 'utf8')), path).not.toContain('../../../journal/choices/live-choices.js')
    }
    expect(readFileSync(join(here, 'moment-offer.ts'), 'utf8')).toContain("import('../../../journal/choices/live-choices.js')")
  })

  it('imports nothing from another artifact', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
  })

  it('builds no flavour list: flavours are the wheel\'s alone', () => {
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/FLAVOR_INDEX|FLAVOUR_STARTER|flavor-data/)
    }
  })
})
