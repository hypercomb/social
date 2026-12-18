// revolucionstyle.com/decor/artifacts/humidor/humidor.spec.ts
//
// THE HUMIDOR, AS AN ARTIFACT DIRECTORY (plan 5.1), and as the cigar's depth
// (W2-10). It states what the contract asks and conforms; it takes the
// `humidor` word from the seal by registering, the seal untouched; what it
// offers is the union of the cigars the participant wrote and the cigars
// others offered, one card per record, each labelled by where it came from,
// with no price, no buy control and no cigar nobody wrote; what it lays
// nearest is the match engine's, among those cigars only; choosing one sets
// the entry's cigar to its record's signature. The site's twelve vitolas
// and nine wrapper shades are ported curve for curve. Its words are in all
// fourteen languages; every colour is the look's; its bee offers the word
// and imports none of its code; nothing here reaches into another artifact.
//
// What it looks like is proved by stills (the W2-10 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorArtifact, type DecorContext, type DecorValue,
} from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { MATERIAL_TINT } from '../../look/journal-look.js'
import { mergeCatalog, type CatalogCigar, type HeardCigar } from '../../../cigar/catalog-sources.js'
import { makeCigarRecord, type CigarWords, type MadeCigarRecord } from '../../../cigar/cigar-record.js'
import type { MatchEntry } from '../../../discovery/match.js'
import type { HumidorCatalog } from './humidor-catalog.js'
import { chartLayout } from './humidor-chart.js'
import {
  HUMIDOR_BOX, HUMIDOR_EXTENT, HUMIDOR_HOLDS, HUMIDOR_MIDDLE, HUMIDOR_NAME, HUMIDOR_OPEN, HUMIDOR_SCHEMA, humidorAspect, humidorBounds,
  humidorDecor, humidorLaid, humidorPieces, humidorRecordWords, makeHumidor, type HumidorInstance,
} from './humidor-decor.js'
import {
  HUMIDOR_CIGAR_WORD, cigarLabel, humidorCards, humidorDrawer, humidorNamed, humidorPicked, humidorQuery, humidorSuggestions, humidorWords,
} from './humidor-offer.js'
import { bandInitials, dialAngle, tagLayout } from './humidor-paint.js'
import { boardArrays } from './humidor-shapes.js'
import {
  HUMIDOR_VITOLAS, HUMIDOR_WRAPPERS, diameterOf, radiusAlong, vitolaOf, vitolaPath, vitolaProfile, wrapperOf,
} from './humidor-vitolas.js'
import { HUMIDOR_KEYS, humidorEnglish } from './humidor-words.js'
import { humidorFixtures } from './humidor.fixtures.js'
import WORDS from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/HumidorDecorDrone'
// Materials are painted as numbers in jsdom: seconds, not milliseconds.
vi.setConfig({ testTimeout: 120_000 })

const LOCALES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it'] as const

// ── lent libraries that only write down what they were asked ──────────

function brush(width: number, height: number): unknown {
  const kept: Record<string | symbol, unknown> = {
    canvas: { width, height },
    measureText: (text: string) => ({ width: [...text].length * 6 }),
    fillText: () => undefined,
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
  clone(options: Record<string, unknown> = {}): this {
    return new (this.constructor as new (options: Record<string, unknown>) => this)({ ...this.options, ...options })
  }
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
  constructor(readonly options: { source: unknown }) {}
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

/** The scene handle as far as the humidor asks: its level, its tier, calm,
 *  the look, and the entry's draft. */
function standInScene(over: Partial<Record<'level' | 'tier' | 'calm', unknown>> = {}) {
  const watchers = new Set<(word: string) => void>()
  const held = new Map<string, DecorValue[]>()
  const set = vi.fn((word: string, values: readonly DecorValue[]) => { held.set(word, [...values]); for (const w of watchers) w(word) })
  const scene = {
    version: 3, word: 'humidor', anchor: 'prop', level: 0, tier: 'low', calm: false, ...over,
    look: undefined,
    t: (key: string) => key,
    ask: () => undefined, hold: () => undefined, enter: () => false, back: () => undefined,
    keep: () => undefined,
    watch: () => () => undefined,
    resource: async () => null,
    draft: {
      read: (word: string) => held.get(word) ?? [],
      add: () => undefined,
      remove: () => undefined,
      set,
      watch: (listener: (word: string) => void) => { watchers.add(listener); return () => watchers.delete(listener) },
    },
  }
  delete (scene as { look?: unknown }).look
  return { scene: scene as unknown as DecorScene, held, set, watchers }
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    return kind === '2d' ? brush(this.width, this.height) as never : null
  } as never)
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'ioc')
})

// ── cigars people wrote, and a catalog of them ────────────────────────

async function heard(words: CigarWords, source: 'mine' | 'shared', hosts?: string[]): Promise<HeardCigar> {
  const made = await makeCigarRecord(words)
  if (!made.ok) throw new Error(`no record for ${words.brand}`)
  return { sig: made.sig, record: made.record, written: words, source, ...(hosts ? { hosts } : {}) }
}

/** Three cigars: one only the participant wrote, one only others offered,
 *  one heard from both. */
async function threeCigars(): Promise<{ catalog: CatalogCigar[]; mine: string; shared: string; both: string }> {
  const a = await heard({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo', wrapper: 'Maduro' }, 'mine')
  const b = await heard({ brand: 'Arturo Fuente', line: 'Hemingway', vitola: 'Perfecto', wrapper: 'Connecticut shade' }, 'shared', ['relay.example'])
  const c = await heard({ brand: 'Oliva', line: 'Serie V', vitola: 'Robusto', wrapper: 'Habano' }, 'mine')
  const c2 = { ...c, source: 'shared' as const, hosts: ['relay.example'] }
  return { catalog: mergeCatalog([a, b, c, c2]), mine: a.sig, shared: b.sig, both: c.sig }
}

/** A catalog service as far as the humidor asks of it. */
function standInCatalog(start: CatalogCigar[]) {
  let held = [...start]
  const target = new EventTarget()
  const kept: CigarWords[] = []
  const removed: string[] = []
  const catalog: HumidorCatalog & { removed: string[]; kept: CigarWords[]; hear(next: CatalogCigar[]): void } = {
    removed, kept,
    load: async () => undefined,
    cigars: () => held,
    keep: async (written: CigarWords): Promise<MadeCigarRecord> => {
      kept.push(written)
      const made = await makeCigarRecord(written)
      if (made.ok) held = mergeCatalog([...held.map(one => ({ sig: one.sig, record: one.record, source: one.sources[0]! })), { sig: made.sig, record: made.record, written, source: 'mine' }])
      return made
    },
    addEventListener: (type, listener) => target.addEventListener(type, listener),
    removeEventListener: (type, listener) => { removed.push(type); target.removeEventListener(type, listener) },
    hear(next: CatalogCigar[]) { held = next; target.dispatchEvent(new Event('change')) },
  }
  return catalog
}

/** Let the promises of a read settle. */
const settle = async (): Promise<void> => { for (let i = 0; i < 10; i++) await new Promise(done => setTimeout(done, 0)) }

const English = (key: string, params?: Record<string, string | number>): string => humidorEnglish(key, params)

// ── the artifact ──────────────────────────────────────────────────────

describe('the humidor', () => {
  it('states its role, its schema, its still and its words, and conforms with its fixtures', () => {
    expect(humidorDecor.name).toBe('humidor')
    expect(HUMIDOR_NAME).toBe('humidor')
    expect(humidorDecor.role).toBe('prop')
    expect(Object.keys(humidorDecor.schema)).toEqual(['wood', 'open'])
    expect(humidorDecor.still).toEqual({ at: 0 })
    expect(humidorDecor.labelKey).toBe(HUMIDOR_KEYS.label)
    expect(humidorDecor.hintKey).toBe(HUMIDOR_KEYS.hint)
    expect(humidorDecor.aspect.names).toBe(true)
    expect(humidorDecor.aspect.partKey).toBe(HUMIDOR_KEYS.part)
    expect(humidorDecor.label).toBe('a humidor of cigars')
    expect(humidorDecor.aspect.part).toBe('Cigar')
    expect(conformDecor(humidorDecor, humidorFixtures)).toEqual([])
  })

  it('is made, stepped, set to every fixture and back, handled and let go twice, when lent the libraries', () => {
    expect(conformDecor(humidorDecor, humidorFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
  }, 240_000)

  it('is made bare, as a still makes it: no scene, no catalog, nothing inside', () => {
    const made = humidorDecor.make(lent) as HumidorInstance
    expect(made.isOpen).toBe(false)
    expect(made.lid).toBe(0)
    expect(made.laid).toEqual([])
    made.dispose()
    made.dispose()
  })
})

/** Every part hanging from a node. */
const partsOf = (node: unknown): Node3D[] => {
  const out: Node3D[] = []
  const walk = (at: Node3D): void => { out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}
/** The clasp on the lid's front edge: the brass block half an inch square. */
const claspOf = (made: HumidorInstance): Node3D =>
  partsOf(made.node).find(part => part instanceof Mesh3D && part.geometry instanceof CubeGeometry
    && part.geometry.options['width'] === 0.5 && part.geometry.options['height'] === 0.06)!

describe('the lid', () => {
  const make = (over: Partial<Record<'level' | 'tier' | 'calm', unknown>> = {}, catalog: HumidorCatalog | null = null) =>
    makeHumidor({ ...lent, scene: standInScene(over).scene }, { ...decorDefaults(HUMIDOR_SCHEMA) }, () => catalog)

  it('lifts a crack under the pointer, swings open when pressed and asks for its drawer, asks again when pressed open, and shuts only at its clasp', () => {
    const made = make()
    made.update(0, 0)
    made.hovered(true)
    made.update(0.5, 0.5)
    expect(made.lid).toBeGreaterThan(0)
    expect(made.lid).toBeLessThan(0.3)
    expect(made.tap?.(made.node)).toBe('use')
    expect(made.isOpen).toBe(true)
    made.update(0.1, 0.6)
    expect(made.lid).toBeGreaterThan(0.14)
    expect(made.lid).toBeLessThan(HUMIDOR_OPEN)
    made.update(1, 2)
    expect(made.lid).toBeCloseTo(HUMIDOR_OPEN, 6)
    // A press on the open chest asks for the drawer again; it stays open.
    expect(made.tap?.(made.node)).toBe('use')
    expect(made.isOpen).toBe(true)
    // Its clasp shuts it.
    expect(made.tap?.(claspOf(made) as never)).toBeUndefined()
    expect(made.isOpen).toBe(false)
    made.hovered(false)
    made.update(1, 4)
    expect(made.lid).toBeCloseTo(0, 6)
    // Shut, a press on the clasp opens it as any press does.
    expect(made.tap?.(claspOf(made) as never)).toBe('use')
    expect(made.isOpen).toBe(true)
    made.dispose()
  })

  it('names its acts, each with its own words, and each can be done only when it means something', () => {
    const made = make()
    expect(made.acts!.map(act => act.key)).toEqual([HUMIDOR_KEYS.open, HUMIDOR_KEYS.choose, HUMIDOR_KEYS.next, HUMIDOR_KEYS.take, HUMIDOR_KEYS.close])
    const [open, choose, next, take, shut] = made.acts!
    expect(open!.ready?.()).toBe(true)
    expect(choose!.ready?.()).toBe(false)
    expect(shut!.ready?.()).toBe(false)
    expect(open!.run()).toBe('use')
    expect(open!.ready?.()).toBe(false)
    expect(choose!.ready?.()).toBe(true)
    expect(choose!.run()).toBe('use')
    // An empty box has no cigar to step to, and none to take.
    expect(next!.ready?.()).toBe(false)
    expect(take!.ready?.()).toBe(false)
    expect(shut!.ready?.()).toBe(true)
    expect(shut!.run()).toBeUndefined()
    expect(made.isOpen).toBe(false)
    expect(new Set(made.acts!.map(act => act.key)).size).toBe(made.acts!.length)
    const words = WORDS as Record<string, Record<string, string>>
    for (const locale of LOCALES) for (const act of made.acts!) expect(words[locale]![act.key], `${locale} ${act.key}`).toBeTruthy()
    for (const act of made.acts!) expect(act.label).toBe(words['en']![act.key])
    made.dispose()
  })

  it('shows the lid where it goes at once when less motion is asked for', () => {
    const made = make({ calm: true })
    made.update(0, 0)
    made.tap?.(made.node)
    expect(made.lid).toBeCloseTo(HUMIDOR_OPEN, 6)
    made.dispose()
  })

  it('stands open when shown one press in (it is the cigar\'s depth), stays open when pressed there, and shuts when carried', () => {
    const made = make({ level: 1 })
    expect(made.isOpen).toBe(true)
    expect(made.lid).toBeCloseTo(HUMIDOR_OPEN, 6)
    // The first press at its depth asks for the drawer; it does not shut it.
    expect(made.tap?.(made.node)).toBe('use')
    made.update(1, 0.5)
    expect(made.isOpen).toBe(true)
    expect(made.lid).toBeCloseTo(HUMIDOR_OPEN, 6)
    made.carried(true)
    made.update(1, 1)
    expect(made.isOpen).toBe(false)
    expect(made.lid).toBeCloseTo(0, 6)
    made.dispose()
  })

  it('is set open and shut, and to another wood, without being made again', () => {
    const made = make()
    made.set?.({ open: true })
    made.update(1, 1)
    expect(made.lid).toBeCloseTo(HUMIDOR_OPEN, 6)
    made.set?.({ wood: 'pale' })
    expect(made.isOpen).toBe(true)
    made.set?.({ open: false })
    made.update(1, 3)
    expect(made.lid).toBeCloseTo(0, 6)
    made.dispose()
  })
})

// ── the union, the labels, the suggestions ────────────────────────────

describe('what it offers: the union of the cigars you wrote and the cigars others offered', () => {
  it('deals one card per record, its id the record\'s signature, wearing every source it was heard from', async () => {
    const { catalog, mine, shared, both } = await threeCigars()
    const cards = humidorCards(catalog, English)
    expect(cards.map(card => card.id).sort()).toEqual([mine, shared, both].sort())
    const byId = new Map(cards.map(card => [card.id, card]))
    expect(byId.get(mine)!.note).toContain('Written by you')
    expect(byId.get(mine)!.note).not.toContain('Offered by others')
    expect(byId.get(shared)!.note).toContain('Offered by others')
    expect(byId.get(shared)!.note).not.toContain('Written by you')
    expect(byId.get(both)!.note).toContain('Written by you')
    expect(byId.get(both)!.note).toContain('Offered by others')
    // The words as written, maker first; the measure to scale; the shade.
    // Three makers of one cigar each: no family of one is made.
    expect(byId.get(mine)!.label).toBe('Padrón 1964 Anniversary Torpedo')
    for (const card of cards) expect(card.group).toBeUndefined()
    expect(byId.get(mine)!.note).toContain('6 in × 52 ring')
    expect(byId.get(mine)!.note).toContain('Maduro')
    expect(byId.get(shared)!.note).toContain('Connecticut')
  })

  it('deals a maker of more than one cigar as a family under its name, each card still saying the whole cigar', async () => {
    const { catalog } = await threeCigars()
    const more = await heard({ brand: 'Padrón', line: '1926 Serie', vitola: 'Robusto', wrapper: 'Maduro' }, 'shared', ['relay.example'])
    const cards = humidorCards(mergeCatalog([...catalog.map(one => ({ sig: one.sig, record: one.record, ...(one.written ? { written: one.written } : {}), source: one.sources[0]! })), more]), English)
    const padron = cards.filter(card => card.label.startsWith('Padrón'))
    expect(padron).toHaveLength(2)
    for (const card of padron) expect(card.group).toBe('Padrón')
    expect(cards.filter(card => !card.label.startsWith('Padrón')).every(card => card.group === undefined)).toBe(true)
  })

  it('deals each cigar once in the drawer: the nearest first, and the rest without them', async () => {
    const { catalog, mine, both } = await threeCigars()
    const cards = humidorCards(catalog, English)
    const near = cards.filter(card => card.id === both)
    const drawer = humidorDrawer(cards, near)
    expect(drawer.suggestions.map(card => card.id)).toEqual([both])
    expect(drawer.items.map(card => card.id)).not.toContain(both)
    expect(drawer.items.map(card => card.id)).toContain(mine)
    expect(drawer.items.length + drawer.suggestions.length).toBe(cards.length)
  })

  it('shows no price, no buy control and nothing for sale: a card is its words, its maker, its record and its sources', async () => {
    const { catalog } = await threeCigars()
    for (const card of humidorCards(catalog, English)) {
      for (const key of Object.keys(card)) expect(['group', 'id', 'label', 'note']).toContain(key)
      expect(`${card.label} ${card.note}`).not.toMatch(/[$€£¥]|\bprice\b|\bbuy\b|\bstock\b|\bcart\b|\bcheckout\b/i)
    }
  })

  it('invents nothing: an empty catalog deals no card, and no catalog at all deals none either', async () => {
    expect(humidorCards([], English)).toEqual([])
    await expect(humidorAspect(() => null).choices()).resolves.toEqual([])
    await expect(humidorAspect(() => standInCatalog([])).choices()).resolves.toEqual([])
  })

  it('is asked of the catalog the hive registered, and deals what it holds, in its order', async () => {
    const { catalog } = await threeCigars()
    const service = standInCatalog(catalog)
    const cards = await humidorAspect(() => service).choices()
    expect(cards.map(card => card.id)).toEqual(catalog.map(cigar => cigar.sig))
  })

  it('reads a record that carries no words as written from its folds, and says no measure for a vitola it does not know', async () => {
    const made = await makeCigarRecord({ brand: 'La Aurora', vitola: 'Double Corona' })
    if (!made.ok) throw new Error('no record')
    const [cigar] = mergeCatalog([{ sig: made.sig, record: made.record, source: 'shared' }])
    expect(cigarLabel(cigar!)).toBe('La Aurora Double Corona')
    const [card] = humidorCards([cigar!], English)
    expect(card!.note).toBe('Offered by others')
  })
})

describe('what it lays nearest: the match engine, among the catalog\'s cigars only', () => {
  const entries = (sigs: { mine: string; shared: string; both: string }, stranger: string): MatchEntry[] => [
    { sig: 'a'.repeat(64), cigar: sigs.mine, by: 'ana', aspects: { flavour: ['cedar', 'pepper'] } },
    { sig: 'b'.repeat(64), cigar: sigs.both, by: 'ben', aspects: { flavour: ['cedar', 'cocoa'] } },
    { sig: 'c'.repeat(64), cigar: sigs.both, by: 'cy', aspects: { flavour: ['cedar', 'pepper', 'cocoa'] } },
    // A cigar no catalog source holds: never laid nearest, however well it matches.
    { sig: 'd'.repeat(64), cigar: stranger, by: 'dee', aspects: { flavour: ['cedar', 'pepper'] } },
    { sig: 'e'.repeat(64), cigar: sigs.shared, by: 'eve', aspects: { flavour: ['vanilla'] } },
  ]

  it('lays only cigars the catalog holds, best first, each labelled by its source and by what its smokers said', async () => {
    const sigs = await threeCigars()
    const stranger = (await makeCigarRecord({ brand: 'Nobody Wrote This' }) as { sig: string }).sig
    const laid = humidorSuggestions({ catalog: sigs.catalog, entries: entries(sigs, stranger), query: { aspects: { flavour: ['cedar', 'pepper'] } } }, English)
    expect(laid.map(card => card.id)).toEqual([sigs.mine, sigs.both])
    expect(laid.map(card => card.id)).not.toContain(stranger)
    expect(laid[0]!.note).toContain('Written by you')
    expect(laid[0]!.note).toContain('One person also said')
    expect(laid[1]!.note).toContain('Written by you')
    expect(laid[1]!.note).toContain('Offered by others')
    expect(laid[1]!.note).toContain('2 people also said')
    for (const card of laid) expect(sigs.catalog.some(cigar => cigar.sig === card.id)).toBe(true)
  })

  it('never lays the cigar already chosen, keeps to its limit, and lays nothing for an entry that says nothing yet', async () => {
    const sigs = await threeCigars()
    const asked = { aspects: { flavour: ['cedar'] } }
    const all = entries(sigs, sigs.shared)
    expect(humidorSuggestions({ catalog: sigs.catalog, entries: all, query: asked, exclude: [sigs.mine] }, English).map(card => card.id)).not.toContain(sigs.mine)
    expect(humidorSuggestions({ catalog: sigs.catalog, entries: all, query: asked, limit: 1 }, English)).toHaveLength(1)
    expect(humidorSuggestions({ catalog: sigs.catalog, entries: all, query: { aspects: {} } }, English)).toEqual([])
    expect(humidorSuggestions({ catalog: [], entries: all, query: asked }, English)).toEqual([])
  })

  it('asks with what the entry holds under its words, and leaves the chosen cigar out', async () => {
    const sigs = await threeCigars()
    const { scene, held } = standInScene()
    held.set('flavour', ['cedar', 'pepper'])
    held.set('moment', [])
    held.set(HUMIDOR_CIGAR_WORD, [sigs.mine])
    expect(humidorQuery(scene.draft.read)).toEqual({ aspects: { flavour: ['cedar', 'pepper'] } })
    const stranger = (await makeCigarRecord({ brand: 'Nobody Wrote This' }) as { sig: string }).sig
    const laid = await humidorAspect(() => standInCatalog(sigs.catalog)).suggestions({ entries: entries(sigs, stranger), read: scene.draft.read })
    expect(laid.map(card => card.id)).toEqual([sigs.both])
  })
})

describe('choosing a cigar', () => {
  it('sets the entry\'s cigar to the chosen card\'s record signature, and holds the bytes of a cigar only others offered', async () => {
    const sigs = await threeCigars()
    const { scene, set } = standInScene()
    const service = standInCatalog(sigs.catalog)
    const aspect = humidorAspect(() => service)
    const [card] = humidorCards(sigs.catalog, English).filter(one => one.id === sigs.shared)
    await expect(aspect.chose(card!, scene.draft)).resolves.toBe(sigs.shared)
    expect(set).toHaveBeenCalledWith(HUMIDOR_CIGAR_WORD, [sigs.shared])
    // Kept with words that make exactly its record: its bytes are held under
    // its own signature, never another.
    expect(service.kept).toHaveLength(1)
    const made = await makeCigarRecord(service.kept[0])
    expect(made.ok && made.sig).toBe(sigs.shared)
  })

  it('never makes a card\'s id again from its words: a cigar the catalog let go is still that cigar', async () => {
    const sigs = await threeCigars()
    const service = standInCatalog(sigs.catalog)
    const { scene, set } = standInScene()
    const aspect = humidorAspect(() => service)
    const cards = await aspect.choices()
    const card = cards.find(one => one.id === sigs.mine)!
    // The catalog lets it go between the dealing and the choosing.
    service.hear([])
    await expect(aspect.chose(card, scene.draft)).resolves.toBe(sigs.mine)
    expect(set).toHaveBeenCalledWith(HUMIDOR_CIGAR_WORD, [sigs.mine])
    const made = await makeCigarRecord(service.kept[0])
    expect(made.ok && made.sig).toBe(sigs.mine)
    // An id nobody ever dealt is set as it is; its label is never kept as a new cigar.
    const stale = 'f'.repeat(64)
    service.kept.length = 0
    await expect(aspect.chose({ label: 'Padrón 1964 Anniversary Torpedo Maduro', id: stale }, scene.draft)).resolves.toBe(stale)
    expect(service.kept).toEqual([])
    expect(set).toHaveBeenLastCalledWith(HUMIDOR_CIGAR_WORD, [stale])
  })

  it('reads written words that name a cigar of the catalog as that cigar, and a new cigar of a known maker as that maker\'s', async () => {
    const two = await heard({ brand: 'Montecristo', line: 'No. 2', vitola: 'Belicoso' }, 'shared', ['relay.example'])
    const catalog = mergeCatalog([two])
    const service = standInCatalog(catalog)
    const { scene, set } = standInScene()
    const aspect = humidorAspect(() => service)
    // Its words as its card says them, and its maker and line alone.
    await expect(aspect.chose({ label: 'montecristo no 2 belicoso' }, scene.draft)).resolves.toBe(two.sig)
    await expect(aspect.chose({ label: 'Montecristo No. 2' }, scene.draft)).resolves.toBe(two.sig)
    expect(set).toHaveBeenLastCalledWith(HUMIDOR_CIGAR_WORD, [two.sig])
    expect(humidorNamed('Montecristo', catalog)).toBeNull()
    // A new cigar of a maker the catalog knows: that maker, its line, its vitola.
    expect(humidorWords('Montecristo No. 3 Corona', catalog)).toEqual({ brand: 'Montecristo', line: 'No. 3', vitola: 'Corona' })
    service.kept.length = 0
    const sig = await aspect.chose({ label: 'Montecristo No. 3 Corona' }, scene.draft)
    expect(service.kept).toEqual([{ brand: 'Montecristo', line: 'No. 3', vitola: 'Corona' }])
    expect(sig).not.toBe(two.sig)
    // A vitola said in the page's language is kept as the vitola's own word.
    const say = (key: string): string => (key === 'journal.choice.vitola.belicoso' ? 'ベリコソ' : key)
    expect(humidorWords('Montecristo No. 4 ベリコソ', catalog, say)).toEqual({ brand: 'Montecristo', line: 'No. 4', vitola: 'Belicoso' })
    expect(humidorPicked({ label: 'Montecristo No. 2 ベリコソ' }, catalog, say)).toBe(two.sig)
  })

  it('finds words that make exactly a record: as written, else its words unfolded, else its folds', async () => {
    const { catalog } = await threeCigars()
    for (const cigar of catalog) {
      const words = await humidorRecordWords(cigar)
      const made = await makeCigarRecord(words)
      expect(made.ok && made.sig).toBe(cigar.sig)
    }
    const bare = await makeCigarRecord({ brand: 'La Aurora', vitola: 'Double Corona' })
    if (!bare.ok) throw new Error('no record')
    const [cigar] = mergeCatalog([{ sig: bare.sig, record: bare.record, source: 'shared' }])
    expect(await humidorRecordWords(cigar!)).toEqual({ brand: 'La Aurora', vitola: 'Double Corona' })
  })

  it('keeps words written on the blank card as a record of your own, and sets the entry\'s cigar to it', async () => {
    const service = standInCatalog([])
    const { scene, set } = standInScene()
    const sig = await humidorAspect(() => service).chose({ label: 'My Uncle\'s Corona Petit Corona' }, scene.draft)
    expect(sig).toMatch(/^[0-9a-f]{64}$/)
    expect(service.kept).toEqual([{ brand: 'My Uncle\'s Corona', vitola: 'Petit Corona' }])
    expect(set).toHaveBeenCalledWith(HUMIDOR_CIGAR_WORD, [sig])
  })

  it('sets nothing where nothing can be named', async () => {
    const { scene, set } = standInScene()
    await expect(humidorAspect(() => null).chose({ label: 'Anything' }, scene.draft)).resolves.toBeNull()
    expect(set).not.toHaveBeenCalled()
  })

  it('names a card by its id, or by its words given back without one, and nothing for an id it does not hold', async () => {
    const sigs = await threeCigars()
    expect(humidorPicked({ label: 'x', id: sigs.both }, sigs.catalog)).toBe(sigs.both)
    expect(humidorPicked({ label: 'oliva serie v robusto' }, sigs.catalog)).toBe(sigs.both)
    expect(humidorPicked({ label: 'x', id: 'f'.repeat(64) }, sigs.catalog)).toBeNull()
    expect(humidorWords('  Davidoff   Millennium  ')).toEqual({ brand: 'Davidoff Millennium' })
    expect(humidorWords('Montecristo No. 2 torpedo')).toEqual({ brand: 'Montecristo No. 2', vitola: 'torpedo' })
    expect(humidorWords('')).toBeNull()
  })

  it('lays nothing in a shut box until it opens; lifts the chosen cigar out onto the desk and keeps the box open; a cigar heard later is laid when the catalog changes', async () => {
    const sigs = await threeCigars()
    const service = standInCatalog(sigs.catalog.slice(0, 2))
    const { scene } = standInScene()
    const made = makeHumidor({ ...lent, scene }, decorDefaults(HUMIDOR_SCHEMA), () => service)
    await settle()
    // Shut, with nothing chosen: nothing is laid yet, and nothing is made for it.
    expect(made.laid).toEqual([])
    made.tap?.(made.node)
    expect(made.isOpen).toBe(true)
    expect(made.laid.map(one => one.sig)).toEqual(sigs.catalog.slice(0, 2).map(cigar => cigar.sig))
    scene.draft.set(HUMIDOR_CIGAR_WORD, [sigs.catalog[1]!.sig])
    expect(made.isOpen).toBe(true)
    expect(made.laid[0]).toMatchObject({ sig: sigs.catalog[1]!.sig, chosen: true })
    expect(made.laid[0]!.y).toBeLessThan(-HUMIDOR_BOX.width / 2)
    service.hear(sigs.catalog)
    expect(made.laid).toHaveLength(3)
    made.dispose()
    expect(service.removed).toEqual(['change'])
    // Shut with a cigar chosen: it lies in front of the chest from the start.
    const again = standInScene()
    again.scene.draft.set(HUMIDOR_CIGAR_WORD, [sigs.catalog[0]!.sig])
    const shut = makeHumidor({ ...lent, scene: again.scene }, decorDefaults(HUMIDOR_SCHEMA), () => service)
    expect(shut.isOpen).toBe(false)
    expect(shut.laid.find(one => one.chosen)?.sig).toBe(sigs.catalog[0]!.sig)
    shut.dispose()
  })

  it('takes a cigar pressed in the open box: the entry\'s cigar is set to it, and it flies out over the front wall to the desk', async () => {
    const sigs = await threeCigars()
    const service = standInCatalog(sigs.catalog)
    const { scene, set } = standInScene({ level: 1 })
    const made = makeHumidor({ ...lent, scene }, decorDefaults(HUMIDOR_SCHEMA), () => service)
    await settle()
    made.update(0, 0)
    const sig = made.laid[1]!.sig
    const leaf = made.partOf(sig) as unknown as Node3D
    expect(leaf).toBeInstanceOf(Mesh3D)
    // The cigar's seat: what carries it from the row to the desk.
    const seat = leaf.parent!.parent!.parent!
    // A press on the cigar's leaf: it is the one.
    expect(made.tap?.(leaf as never)).toBeUndefined()
    await settle()
    expect(set).toHaveBeenLastCalledWith(HUMIDOR_CIGAR_WORD, [sig])
    expect(made.isOpen).toBe(true)
    expect(made.laid[0]).toMatchObject({ sig, chosen: true })
    // Half way, it is up over the front wall; landed, it lies on the desk
    // in front of the chest.
    made.update(1 / 60, 0.29)
    const rim = -(HUMIDOR_BOX.body + HUMIDOR_BOX.lid) / 2 + HUMIDOR_BOX.body
    expect(seat.position.z).toBeGreaterThan(rim + HUMIDOR_BOX.lip)
    made.update(1, 3)
    expect(seat.position.y).toBeLessThan(-HUMIDOR_BOX.width / 2)
    expect(seat.position.z).toBeLessThan(0)
    // Pressed again where it lies, it asks for the drawer.
    expect(made.tap?.(made.partOf(sig) as never)).toBe('use')
    made.dispose()
  })
})

describe('what lies in it', () => {
  it('lies in one row inside its cedar, centred along it, clear of both end walls, where the front wall does not hide it, no more than it holds, and nothing when nothing was written', async () => {
    expect(humidorLaid([])).toEqual([])
    const many: HeardCigar[] = []
    for (const vitola of HUMIDOR_VITOLAS) many.push(await heard({ brand: `House ${vitola.word}`, vitola: vitola.word }, 'mine'))
    const catalog = mergeCatalog(many)
    const laid = humidorLaid(catalog)
    expect(laid.length).toBeGreaterThan(2)
    expect(laid.length).toBeLessThanOrEqual(HUMIDOR_HOLDS)
    const { length, width, wall, cedar } = HUMIDOR_BOX
    const inside = { x: length / 2 - wall - cedar, y: width / 2 - wall - cedar }
    for (const one of laid) {
      const r = diameterOf(one.vitola) / 2
      // Centred along the box, a quarter inch or more clear of each end.
      expect(one.x + one.vitola.length / 2).toBeCloseTo(0, 9)
      expect(one.x).toBeGreaterThan(-inside.x + 0.25)
      expect(one.x + one.vitola.length).toBeLessThan(inside.x - 0.25)
      expect(one.y + r).toBeLessThanOrEqual(inside.y)
      // Wholly seen over the front wall, at the chest's tilt.
      expect(one.y).toBeGreaterThanOrEqual(-1.584 + 0.454 * r - 1e-9)
    }
    // Side by side: no two overlap.
    const row = [...laid].sort((a, b) => a.y - b.y)
    for (let i = 1; i < row.length; i++) {
      expect(row[i]!.y - diameterOf(row[i]!.vitola) / 2).toBeGreaterThanOrEqual(row[i - 1]!.y + diameterOf(row[i - 1]!.vitola) / 2 - 1e-9)
    }
    // The one chosen is out of the row, on the desk in front of the chest.
    const chosen = humidorLaid(catalog, catalog[3]!.sig)
    expect(chosen[0]).toMatchObject({ sig: catalog[3]!.sig, chosen: true })
    expect(chosen[0]!.y + diameterOf(chosen[0]!.vitola) / 2).toBeLessThan(-width / 2)
    expect(chosen.slice(1).map(one => one.sig)).not.toContain(catalog[3]!.sig)
    // The ones laid nearest go first, nearest the viewer, and say so.
    const near = humidorLaid(catalog, null, [catalog[7]!.sig])
    expect(near[0]).toMatchObject({ sig: catalog[7]!.sig, near: true })
    expect(near[0]!.y).toBe(Math.min(...near.map(one => one.y)))
    expect(near.slice(1).every(one => !one.near)).toBe(true)
  })

  it('takes the room it says, centred on its node, shut and open, and never more or less as its lid moves', () => {
    for (const angle of [0, HUMIDOR_OPEN / 2, HUMIDOR_OPEN]) {
      const { min, max } = humidorBounds(angle)
      for (const axis of [0, 1, 2] as const) {
        const half = [HUMIDOR_EXTENT.x, HUMIDOR_EXTENT.y, HUMIDOR_EXTENT.z][axis]! / 2
        expect(min[axis]! - HUMIDOR_MIDDLE[axis]!).toBeGreaterThanOrEqual(-half)
        expect(max[axis]! - HUMIDOR_MIDDLE[axis]!).toBeLessThanOrEqual(half)
      }
    }
    const made = humidorDecor.make(lent) as HumidorInstance
    expect(made.extent).toEqual(HUMIDOR_EXTENT)
    // Its tilt is its own: the frame stands it square.
    expect(made.rest).toEqual({ yaw: 0, pitch: 0, sway: 0 })
    made.set?.({ open: true })
    expect(made.extent).toEqual(HUMIDOR_EXTENT)
    made.dispose()
  })

  it('is a chest of its wood, its boards wearing their grain along their length at one scale', () => {
    const tile = { along: 9, across: 2.6 }
    const long = boardArrays(9.4, 0.32, 2.3, 'x', tile)
    const side = boardArrays(0.32, 5.56, 2.3, 'y', tile)
    // The front face of a long wall: u along its length, v up it, by the inch.
    const spread = (arrays: { uvs: Float32Array }, index: 0 | 1): number => {
      const values = [...arrays.uvs].filter((_, i) => i % 2 === index)
      return Math.max(...values) - Math.min(...values)
    }
    expect(spread(long, 0)).toBeCloseTo(9.4 / tile.along, 6)
    expect(spread(side, 0)).toBeCloseTo(5.56 / tile.along, 6)
    // Every face faces out: its triangles wound to its normal.
    const lid = boardArrays(9.4, 6.2, 0.6, 'x', tile, 0.12)
    expect(lid.indices.length / 3).toBe(20)
    for (let t = 0; t < lid.indices.length; t += 3) {
      const [a, b, c] = [lid.indices[t]!, lid.indices[t + 1]!, lid.indices[t + 2]!].map(i => [0, 1, 2].map(k => lid.positions[i * 3 + k]!))
      const e1 = [0, 1, 2].map(k => b![k]! - a![k]!), e2 = [0, 1, 2].map(k => c![k]! - a![k]!)
      const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!]
      const i = lid.indices[t]!
      expect(n[0]! * lid.normals[i * 3]! + n[1]! * lid.normals[i * 3 + 1]! + n[2]! * lid.normals[i * 3 + 2]!).toBeGreaterThan(0)
    }
  })

  it('is a chest of its wood lined with cedar that stands proud of the rim', () => {
    const pieces = humidorPieces()
    expect(pieces.filter(piece => piece.of === 'outside').map(piece => piece.name)).toEqual(['floor', 'front', 'back', 'left', 'right'])
    const rim = Math.max(...pieces.filter(piece => piece.of === 'outside').map(piece => piece.z + piece.tall / 2))
    const lip = Math.max(...pieces.filter(piece => piece.of === 'cedar').map(piece => piece.z + piece.tall / 2))
    expect(lip - rim).toBeCloseTo(HUMIDOR_BOX.lip, 9)
  })
})

describe('the cigars in it, handled', () => {
  async function open(over: Partial<Record<'level' | 'tier' | 'calm', unknown>> = {}) {
    const sigs = await threeCigars()
    const service = standInCatalog(sigs.catalog)
    const stage = standInScene({ level: 1, ...over })
    const made = makeHumidor({ ...lent, scene: stage.scene }, decorDefaults(HUMIDOR_SCHEMA), () => service)
    await settle()
    made.update(0, 0)
    return { sigs, service, made, ...stage }
  }
  const tags = (made: HumidorInstance): Node3D[] => partsOf(made.node).filter(part => part instanceof Mesh3D && part.eventMode === 'none' && part.geometry instanceof Geometry3D)

  it('raises the cigar under the pointer out of the row and leans it toward the pointer, with a paper tag; and lets it back down', async () => {
    const { made } = await open()
    const sig = made.laid[0]!.sig
    expect(tags(made)).toEqual([])
    made.hovering(sig, 1)
    expect(made.focused).toBe(sig)
    expect(tags(made)).toHaveLength(1)
    // It shows within its time.
    made.update(0.13, 0.13)
    expect(made.lifted.get(sig)!).toBeGreaterThan(0.38)
    const lifter = (made.partOf(sig) as unknown as Node3D).parent!.parent!
    expect(lifter.rotation.y).toBeLessThan(0)
    made.hovering(null)
    expect(made.focused).toBeNull()
    expect(tags(made)).toEqual([])
    made.update(1, 1.2)
    expect(made.lifted.get(sig)).toBe(0)
    made.dispose()
  })

  it('wears a quick plain leaf when made, and is painted one shade a frame after (a low tier wears its plain leaf for good)', async () => {
    const sigs = await threeCigars()
    const service = standInCatalog(sigs.catalog)
    const { scene } = standInScene({ level: 1, tier: 'high' })
    const made = makeHumidor({ ...lent, scene }, decorDefaults(HUMIDOR_SCHEMA), () => service)
    await settle()
    const shades = new Set(made.laid.map(one => one.shade))
    const leafOf = (sig: string): unknown => (made.partOf(sig) as unknown as { material: unknown }).material
    const first = new Map(made.laid.map(one => [one.sig, leafOf(one.sig)]))
    // One shade is painted each frame, every cigar of it at once.
    made.update(1 / 60, 0)
    expect(made.laid.filter(one => leafOf(one.sig) !== first.get(one.sig)).map(one => one.shade).filter((shade, i, all) => all.indexOf(shade) === i)).toHaveLength(1)
    for (let i = 1; i < shades.size; i++) made.update(1 / 60, i / 60)
    expect(made.laid.every(one => leafOf(one.sig) !== first.get(one.sig))).toBe(true)
    made.dispose()
    const low = makeHumidor({ ...lent, scene: standInScene({ level: 1 }).scene }, decorDefaults(HUMIDOR_SCHEMA), () => service)
    await settle()
    const kept = new Map(low.laid.map(one => [one.sig, (low.partOf(one.sig) as unknown as { material: unknown }).material]))
    for (let i = 0; i < 4; i++) low.update(1 / 60, i / 60)
    expect(low.laid.every(one => (low.partOf(one.sig) as unknown as { material: unknown }).material === kept.get(one.sig))).toBe(true)
    low.dispose()
  })

  it('shows a hover at once where less motion is asked for, and nothing in a shut box', async () => {
    const calm = await open({ calm: true })
    const sig = calm.made.laid[0]!.sig
    calm.made.hovering(sig)
    calm.made.update(0, 0.01)
    expect(calm.made.lifted.get(sig)).toBeCloseTo(0.42, 9)
    calm.made.dispose()
    const shut = await open({ level: 0 })
    expect(shut.made.laid).toEqual([])
    shut.made.hovering(shut.sigs.catalog[0]!.sig)
    expect(shut.made.focused).toBeNull()
    shut.made.dispose()
  })

  it('lays the drawer\'s suggestions nearest, standing proud of the row with a slip, when the aspect is asked for them', async () => {
    const { sigs, service, made } = await open()
    const entries: MatchEntry[] = [
      { sig: 'a'.repeat(64), cigar: sigs.shared, by: 'ana', aspects: { flavour: ['cedar'] } },
      { sig: 'b'.repeat(64), cigar: sigs.shared, by: 'ben', aspects: { flavour: ['cedar'] } },
    ]
    const before = partsOf(made.node).length
    const laid = await humidorAspect(() => service).suggestions({ entries, read: word => (word === 'flavour' ? ['cedar'] : []) })
    expect(laid.map(card => card.id)).toEqual([sigs.shared])
    expect(made.laid.find(one => one.sig === sigs.shared)).toMatchObject({ near: true })
    expect(made.laid.filter(one => !one.chosen)[0]!.sig).toBe(sigs.shared)
    // Its slip.
    expect(partsOf(made.node).length).toBe(before + 1)
    made.update(1, 1)
    expect(made.lifted.get(sigs.shared)).toBeCloseTo(0.14, 6)
    made.suggest([])
    expect(made.laid.every(one => !one.near)).toBe(true)
    expect(partsOf(made.node).length).toBe(before)
    made.dispose()
  })

  it('steps from cigar to cigar by its next act, each showing its tag, and takes the one stepped to', async () => {
    const { made, set } = await open()
    const [, , next, take] = made.acts!
    expect(next!.ready?.()).toBe(true)
    expect(take!.ready?.()).toBe(false)
    next!.run()
    const first = made.focused
    expect(first).toBe(made.laid[0]!.sig)
    expect(tags(made)).toHaveLength(1)
    next!.run()
    expect(made.focused).toBe(made.laid[1]!.sig)
    expect(take!.ready?.()).toBe(true)
    const stepped = made.focused!
    take!.run()
    await settle()
    expect(set).toHaveBeenLastCalledWith(HUMIDOR_CIGAR_WORD, [stepped])
    expect(made.laid[0]).toMatchObject({ sig: stepped, chosen: true })
    made.dispose()
  })
})

// ── the site's art, ported ────────────────────────────────────────────

describe('the twelve vitolas and the nine shades, from the site', () => {
  it('measures each vitola as the site did', () => {
    expect(HUMIDOR_VITOLAS.map(v => [v.word, v.length, v.ring, v.shape])).toEqual([
      ['petit-corona', 4.5, 42, 'parejo'], ['robusto', 5, 50, 'parejo'], ['perfecto', 5, 48, 'perfecto'],
      ['corona', 5.5, 42, 'parejo'], ['belicoso', 5.5, 52, 'belicoso'], ['panatela', 6, 38, 'parejo'],
      ['toro', 6, 50, 'parejo'], ['torpedo', 6, 52, 'torpedo'], ['gordo', 6, 60, 'parejo'],
      ['lonsdale', 6.5, 42, 'parejo'], ['churchill', 7, 48, 'parejo'], ['lancero', 7.5, 38, 'parejo'],
    ])
  })

  it('draws each shape curve for curve as the site drew it (52 to the inch, its foot at 196)', () => {
    // The site's own rows: row i is centred at i * 62 + 39. The strings are
    // what the site's template (intel-build-revolucion-site.ts `vitolaSvg`)
    // writes for those rows, run in Node from a copy of its lines.
    const at = (row: number) => ({ x0: 196, yc: row * 62 + 39, perInch: 52 })
    expect(vitolaPath(vitolaOf('robusto')!, at(1))).toBe('M196,80.6875 L435.6875,80.6875 A20.3125,20.3125 0 0 1 435.6875,121.3125 L196,121.3125 Z')
    expect(vitolaPath(vitolaOf('torpedo')!, at(7))).toBe(
      'M196,451.875 L444.625,451.875 Q495.325,456.945 508,473 Q495.325,489.055 444.625,494.125 L196,494.125 Z')
    expect(vitolaPath(vitolaOf('belicoso')!, at(4))).toBe(
      'M196,265.875 L443.975,265.875 Q482,275.17 482,287 Q482,298.83 443.975,308.125 L196,308.125 Z')
    expect(vitolaPath(vitolaOf('perfecto')!, at(2))).toBe(
      'M196,154.42 Q242.8,143.5 326,143.5 Q436.5,143.5 456,163 Q436.5,182.5 326,182.5 Q242.8,182.5 196,171.58 Z')
  })

  it('turns the same outline in the round: its length, its ring, a flat foot and a cap that meets the axis', () => {
    for (const vitola of HUMIDOR_VITOLAS) {
      const profile = vitolaProfile(vitola, 8)
      expect(profile[0]).toEqual({ x: 0, r: 0 })
      expect(profile.at(-1)!.x).toBeCloseTo(vitola.length, 9)
      expect(profile.at(-1)!.r).toBeCloseTo(0, 9)
      expect(Math.max(...profile.map(ring => ring.r))).toBeCloseTo(diameterOf(vitola) / 2, 9)
      for (let i = 1; i < profile.length; i++) expect(profile[i]!.x).toBeGreaterThanOrEqual(profile[i - 1]!.x - 1e-9)
      expect(radiusAlong(profile, vitola.length / 2)).toBeGreaterThan(0)
    }
  })

  it('knows its vitolas and shades by their words, and its shades are the look\'s nine leaf tints, lightest first', () => {
    expect(vitolaOf('Petit Corona')?.word).toBe('petit-corona')
    expect(vitolaOf('Double Corona')).toBeNull()
    expect(HUMIDOR_WRAPPERS).toEqual(Object.keys(MATERIAL_TINT.leaf))
    expect(wrapperOf('Maduro')).toBe('maduro')
    expect(wrapperOf('Connecticut shade')).toBe('connecticut')
    expect(wrapperOf('Colorado Maduro')).toBe('colorado-maduro')
    expect(wrapperOf('Corojo')).toBeNull()
  })

  it('lays the chart inside the lid at one scale, every vitola inside its rule and none over another, the shades along its foot', () => {
    for (const [w, h] of [[768, 487], [384, 244]] as const) {
      const chart = chartLayout(w, h)
      const { frame } = chart
      const boxes = chart.vitolas.map(({ vitola, at }) => {
        expect(at.perInch).toBe(chart.perInch)
        const tall = (vitola.ring / 64) * at.perInch
        return { left: at.x0, right: at.x0 + vitola.length * at.perInch, top: at.yc - tall / 2, bottom: at.yc + tall / 2 }
      })
      for (const box of boxes) {
        expect(box.left).toBeGreaterThanOrEqual(frame.x)
        expect(box.right).toBeLessThanOrEqual(frame.x + frame.width)
        expect(box.top).toBeGreaterThanOrEqual(frame.y)
        expect(box.bottom).toBeLessThanOrEqual(frame.y + frame.height)
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!, b = boxes[j]!
        const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
        expect(apart, `${chart.vitolas[i]!.vitola.word} and ${chart.vitolas[j]!.vitola.word}`).toBe(true)
      }
      expect(chart.swatches.map(swatch => swatch.shade)).toEqual(HUMIDOR_WRAPPERS)
      const lowest = Math.max(...boxes.map(box => box.bottom))
      for (const swatch of chart.swatches) {
        expect(swatch.y).toBeGreaterThan(lowest)
        expect(swatch.y + swatch.height).toBeLessThanOrEqual(frame.y + frame.height)
      }
    }
  })
})

describe('what is painted on it', () => {
  it('sets a band\'s initials from its maker, and the dial\'s scale either side of upright', () => {
    expect(bandInitials('Arturo Fuente')).toBe('AF')
    expect(bandInitials('Padrón')).toBe('P')
    expect(bandInitials('  ')).toBe('')
    expect(dialAngle(50)).toBe(0)
    expect(dialAngle(0)).toBeCloseTo(-dialAngle(100), 9)
  })

  it('lays a tag\'s words out whole: every word of the name and of the note is on a line, none cut', () => {
    const ctx = brush(300, 10) as CanvasRenderingContext2D
    const name = 'Arturo Fuente Hemingway Perfecto', note = 'Offered by others · 5 in × 48 ring · Connecticut shade'
    const layout = tagLayout(ctx, { name, note }, 300, 18)
    expect(layout.name.lines.map(line => line.text).join(' ').replace(/\s+/g, ' ')).toBe(name)
    expect(layout.note!.lines.map(line => line.text).join(' ').replace(/\s+/g, ' ')).toBe(note)
    for (const line of [...layout.name.lines, ...layout.note!.lines]) expect(line.width).toBeLessThanOrEqual(300 - 2 * layout.pad + 1e-6)
    expect(layout.height).toBeGreaterThan(layout.name.lines.length * layout.nameLine)
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('its words', () => {
  it('has its words in all fourteen languages, every key under journal., none left in English, every token kept', () => {
    const words = WORDS as Record<string, Record<string, string>>
    expect(Object.keys(words).sort()).toEqual([...LOCALES].sort())
    const keys = Object.keys(words['en']!).sort()
    for (const key of keys) expect(key.startsWith('journal.humidor.')).toBe(true)
    const tokens = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]!).sort()
    for (const locale of LOCALES) {
      expect(Object.keys(words[locale]!).sort(), locale).toEqual(keys)
      for (const key of keys) {
        const said = words[locale]![key]!
        expect(said.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
        if (locale !== 'en') expect(said, `${locale} ${key}`).not.toBe(words['en']![key])
        // `.one` may say its one in words; every other token is kept.
        const asked = tokens(words['en']![key]!)
        expect(tokens(said), `${locale} ${key}`).toEqual(asked)
      }
    }
  })

  it('says its measure and how many said so in English where no catalog has the word yet', () => {
    expect(humidorEnglish(HUMIDOR_KEYS.measure, { length: 5, ring: 50 })).toBe('5 in × 50 ring')
    expect(humidorEnglish(HUMIDOR_KEYS.said, { count: 1, words: 'cedar' })).toBe('One person also said cedar')
    expect(humidorEnglish(HUMIDOR_KEYS.said, { count: 3, words: 'cedar' })).toBe('3 people also said cedar')
    expect(humidorEnglish('journal.cigar.source.mine')).toBe('Written by you')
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

describe('the humidor\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  it('offers the word as a prop, and brings the humidor only when the registry is asked to', async () => {
    await import('./humidor.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['humidor'])
    expect(registry.roleOf('humidor')).toBe('prop')
    expect(registry.named('humidor')).toBeUndefined()
    const [brought] = await registry.load(['humidor'])
    expect(brought?.name).toBe('humidor')
    expect(decorRole(brought!)).toBe('prop')
    expect(registry.named('humidor')).toBe(brought)
  })

  it('takes the word from the humidor seal by registering: the seal stands until it is brought, then waits behind it', async () => {
    const registry = new DecorRegistry()
    // The seal as the seal's bee adds it (its role is all the registry reads).
    const seal: DecorArtifact = { name: 'humidor', label: 'Cigar', role: 'seal', schema: {}, still: { at: 0 }, make: () => { throw new Error('not made here') } }
    registry.add(seal)
    ioc.register(DECOR_REGISTRY_KEY, registry)
    await import('./humidor.drone.js')
    expect(registry.named('humidor')).toBe(seal)
    expect(registry.superseded()).toEqual([])
    await registry.load(['humidor'])
    expect(registry.named('humidor')?.role).toBe('prop')
    expect(registry.superseded()).toEqual(['humidor'])
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./humidor.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.HumidorDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the humidor\'s directory', () => {
  it('has the parts every artifact has, its words among them', () => {
    const names = readdirSync(here)
    for (const part of ['humidor.drone.ts', 'humidor-decor.ts', 'humidor.fixtures.ts', 'humidor.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toContain('words.json')
  })

  it('registers from its bee only, and the bee brings the humidor\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'humidor.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./humidor-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
  })
})
