// revolucionstyle.com/decor/artifacts/brand/brand.spec.ts
//
// THE BAND BOOK, AS AN ARTIFACT DIRECTORY (plan 5.1), and as the brand
// picker (W2-11). It states what the contract asks and conforms; it offers
// the word `brand` as a prop by registering, nothing else edited; the makers
// it offers are the brands of the cigars people recorded (the participant's
// entries and kept cigars, the `cigars:record` rows others offered), one per
// fold of the name, each labelled by where it came from, with no maker
// shipped and none made up; what it lays nearest is the maker of the cigar
// the entry names, then the match engine's; a maker the page says lies on
// top. Its words are in all fourteen languages; every colour is the look's;
// its bee offers the word and imports none of its code; nothing here reaches
// into another artifact.
//
// What it looks like is proved by stills (the W2-11 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorRole, type DecorContext, type DecorValue,
} from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { KEY_FROM } from '../../look/journal-look.js'
import { contactShadowLayers, shadowFall } from '../../look/light.js'
import { decorTextureCache } from '../../kit/texture-cache.js'
import { mergeCatalog, type CatalogCigar, type HeardCigar } from '../../../cigar/catalog-sources.js'
import { makeCigarRecord, type CigarWords } from '../../../cigar/cigar-record.js'
import type { MatchEntry } from '../../../discovery/match.js'
import {
  FAN, PAD, PAD_INSIDE, bandHas, bandPlaces, keepInside, namePoints, padArrays,
  type BandPlace,
} from './brand-band.js'
import type { CatalogView } from '../../../cigar/catalog-view.js'
import { houseCigars } from '../../../journal/choices/house-cigars.js'
import {
  MAKER_BAND_SHAPE as BAND_SHAPE, makerBandArrays as bandArrays, nameFit, paintMakerBand as paintBand,
  paintMakerBandGilt as paintBandGilt, twoLines,
} from '../../kit/parts/band/band.js'
import { BRAND_NAME, BRAND_SCHEMA, brandAspect, brandDecor, makeBrand, type BrandInstance } from './brand-decor.js'
import {
  BANDS_MOST, BAND_PRINTS, bandPrint, bandsShown, brandCards, brandNamed, brandOfCigar, brandQuery, brandSaid, brandSuggestions, brandsOf,
  type BandShown,
} from './brand-offer.js'
import { BRAND_KEYS, brandEnglish } from './brand-words.js'
import { brandFixtures } from './brand.fixtures.js'
import WORDS from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/BrandDecorDrone'
// Materials are painted as numbers in jsdom: seconds, not milliseconds.
vi.setConfig({ testTimeout: 120_000 })

const LOCALES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it'] as const

// ── lent libraries that only write down what they were asked ──────────

/** Every text the band book printed, in every brush. */
const printed: string[] = []

function brush(width: number, height: number): unknown {
  const kept: Record<string | symbol, unknown> = {
    canvas: { width, height },
    measureText: (text: string) => ({ width: [...text].length * 6 }),
    fillText: (text: string) => { printed.push(text) },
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

/** The scene handle as far as the band book asks: its level, its tier,
 *  calm, the look, and the entry's draft. */
function standInScene(over: Partial<Record<'level' | 'tier' | 'calm', unknown>> = {}) {
  const watchers = new Set<(word: string) => void>()
  const held = new Map<string, DecorValue[]>()
  const set = (word: string, values: readonly DecorValue[]): void => { held.set(word, [...values]); for (const w of watchers) w(word) }
  const scene = {
    version: 3, word: 'brand', anchor: 'prop', level: 0, tier: 'low', calm: false, ...over,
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
  return { scene: scene as unknown as DecorScene, held, set, watchers }
}

beforeEach(async () => {
  printed.length = 0
  // A band painted in one test is kept for the next: start each from nothing.
  decorTextureCache().clear()
  // Nor are the makers last laid nearest carried from one test to the next.
  await brandAspect(() => null).suggestions({ entries: [] })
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

/** Four cigars of three makers: Padrón written by you (twice, two lines),
 *  Arturo Fuente only offered by others, Oliva written by you and offered,
 *  in another spelling, by others. */
async function someCigars() {
  const padron = await heard({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }, 'mine')
  const padron2 = await heard({ brand: 'Padrón', line: 'Family Reserve', vitola: 'Robusto' }, 'mine')
  const fuente = await heard({ brand: 'Arturo Fuente', line: 'Hemingway', vitola: 'Perfecto' }, 'shared', ['relay.example'])
  const oliva = await heard({ brand: 'Oliva', line: 'Serie V', vitola: 'Robusto' }, 'mine')
  const olivaShared = await heard({ brand: 'OLIVA', line: 'Serie O', vitola: 'Toro' }, 'shared', ['other.example'])
  return {
    catalog: mergeCatalog([padron, padron2, fuente, oliva, olivaShared]),
    padron: padron.sig, padron2: padron2.sig, fuente: fuente.sig, oliva: oliva.sig, olivaShared: olivaShared.sig,
  }
}

/** A catalog service as far as the band book asks of it. */
function standInCatalog(start: CatalogCigar[]) {
  let held = [...start]
  const target = new EventTarget()
  const removed: string[] = []
  const catalog: CatalogView & { removed: string[]; hear(next: CatalogCigar[]): void } = {
    removed,
    load: async () => undefined,
    cigars: () => held,
    addEventListener: (type, listener) => target.addEventListener(type, listener),
    removeEventListener: (type, listener) => { removed.push(type); target.removeEventListener(type, listener) },
    hear(next: CatalogCigar[]) { held = next; target.dispatchEvent(new Event('change')) },
  }
  return catalog
}

/** Let the promises of a read settle. */
const settle = async (): Promise<void> => { for (let i = 0; i < 10; i++) await new Promise(done => setTimeout(done, 0)) }

const English = (key: string, params?: Record<string, string | number>): string => brandEnglish(key, params)

// ── the artifact ──────────────────────────────────────────────────────

describe('the band book', () => {
  it('states its role, its schema, its still and its words, and conforms with its fixtures', () => {
    expect(brandDecor.name).toBe('brand')
    expect(BRAND_NAME).toBe('brand')
    expect(brandDecor.role).toBe('prop')
    expect(Object.keys(brandDecor.schema)).toEqual(['leather', 'bands', 'spread'])
    expect(BRAND_SCHEMA.bands.max).toBe(BANDS_MOST)
    // Light by default: tan, as the pen's tray; cordovan is there to choose.
    expect(BRAND_SCHEMA.leather.default).toBe('tan')
    expect(BRAND_SCHEMA.leather.options).toContain('cordovan')
    expect(brandDecor.still).toEqual({ at: 0 })
    expect(brandDecor.labelKey).toBe(BRAND_KEYS.label)
    expect(brandDecor.hintKey).toBe(BRAND_KEYS.hint)
    expect(brandDecor.aspect.names).toBeFalsy()
    expect(brandDecor.aspect.partKey).toBe(BRAND_KEYS.part)
    expect(brandDecor.label).toBe('a book of cigar bands')
    expect(brandDecor.aspect.part).toBe('Brand')
    expect(conformDecor(brandDecor, brandFixtures)).toEqual([])
  })

  it('is made, stepped, set to every fixture and back, handled and let go twice, when lent the libraries', () => {
    expect(conformDecor(brandDecor, brandFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
  }, 240_000)

  it('is made bare, as a still makes it: no scene, no catalog, one blank band and no name printed', () => {
    const made = brandDecor.make(lent) as BrandInstance
    expect(made.isOpen).toBe(false)
    expect(made.bands).toEqual([{ key: '', label: '', print: 'cream', chosen: false }])
    expect(printed).toEqual([])
    expect(made.textureBytes).toBeGreaterThan(0)
    made.dispose()
    made.dispose()
  })

  it('lays the makers of the catalog on its pad in the drawer\'s order (yours, then others\'), printing every one', async () => {
    const sigs = await someCigars()
    const made = makeBrand(lent, { bands: 4 }, () => standInCatalog(sigs.catalog))
    expect(made.bands.map(band => band.label)).toEqual(['Oliva', 'Padrón', 'Arturo Fuente'])
    for (const name of ['OLIVA', 'PADRÓN', 'ARTURO FUENTE']) expect(printed.join('|')).toContain(name)
    made.dispose()
  })

  it('opens when pressed and asks for its drawer; open, a press on the pad asks for it again, a press on its gilt edge closes it, and carried it closes', () => {
    const { scene } = standInScene({ calm: true })
    const made = makeBrand({ ...lent, scene }, undefined, () => null)
    expect(made.fan).toBeLessThan(0.5)
    expect(made.tap()).toBe('use')
    expect(made.isOpen).toBe(true)
    expect(made.fan).toBe(1)
    // The drawer dismissed without a choice: one press brings it back.
    expect(made.tap()).toBe('use')
    expect(made.isOpen).toBe(true)
    // The blank band, pressed: nothing to choose, so the drawer.
    expect(made.tap(made.partOf(0)!)).toBe('use')
    expect(made.tap(made.edge!)).toBeUndefined()
    expect(made.isOpen).toBe(false)
    made.hovered(true)
    expect(made.fan).toBeGreaterThan(FAN.rest)
    made.tap()
    made.carried(true)
    expect(made.isOpen).toBe(false)
    expect(made.fan).toBe(0)
    const act = (key: string) => made.acts!.find(one => one.key === key)!
    made.carried(false)
    expect(act(BRAND_KEYS.open).ready!()).toBe(true)
    expect(act(BRAND_KEYS.choose).ready!()).toBe(false)
    expect(act(BRAND_KEYS.open).run()).toBe('use')
    expect(act(BRAND_KEYS.choose).ready!()).toBe(true)
    expect(act(BRAND_KEYS.choose).run()).toBe('use')
    expect(act(BRAND_KEYS.close).ready!()).toBe(true)
    act(BRAND_KEYS.close).run()
    expect(made.isOpen).toBe(false)
    made.dispose()
  })

  it('chooses a maker by a press on its band, there on the pad: the draft says it, the band lies on top under a clip, and the book closes on it', async () => {
    const sigs = await someCigars()
    const { scene, held } = standInScene({ calm: true })
    const made = makeBrand({ ...lent, scene }, { bands: 3 }, () => standInCatalog(sigs.catalog))
    expect(made.bands.map(band => band.label)).toEqual(['Oliva', 'Padrón', 'Arturo Fuente'])
    // Shut, a press on a band only opens it.
    expect(made.tap(made.partOf(2)!)).toBe('use')
    expect(held.get('brand')).toBeUndefined()
    expect(made.tap(made.partOf(2)!)).toBeUndefined()
    expect(held.get('brand')).toEqual(['Arturo Fuente'])
    expect(made.bands[0]).toMatchObject({ label: 'Arturo Fuente', chosen: true })
    expect(made.isOpen).toBe(false)
    // The chosen band wears a clip; the others do not.
    const leafOf = (k: number) => (made.partOf(k)!.parent as unknown as { children: unknown[] })
    expect(leafOf(0).children).toHaveLength(2)
    expect(leafOf(1).children).toHaveLength(1)
    // Its band, pressed again: the drawer.
    made.tap()
    expect(made.tap(made.partOf(0)!)).toBe('use')
    made.dispose()
  })

  it('steps through its bands and chooses one with the keys alone', async () => {
    const sigs = await someCigars()
    const { scene, held } = standInScene({ calm: true })
    const made = makeBrand({ ...lent, scene }, { bands: 3 }, () => standInCatalog(sigs.catalog))
    const act = (key: string) => made.acts!.find(one => one.key === key)!
    expect(act(BRAND_KEYS.next).ready!()).toBe(false)
    act(BRAND_KEYS.open).run()
    expect(act(BRAND_KEYS.take).ready!()).toBe(false)
    act(BRAND_KEYS.next).run()
    expect(made.stepped).toBe(1)
    act(BRAND_KEYS.next).run()
    expect(made.stepped).toBe(2)
    act(BRAND_KEYS.next).run()
    expect(made.stepped).toBe(0)
    act(BRAND_KEYS.next).run()
    expect(act(BRAND_KEYS.take).ready!()).toBe(true)
    act(BRAND_KEYS.take).run()
    expect(held.get('brand')).toEqual(['Padrón'])
    expect(made.bands[0]).toMatchObject({ label: 'Padrón', chosen: true })
    expect(made.isOpen).toBe(false)
    expect(made.stepped).toBeNull()
    made.dispose()
  })

  it('chooses on the pad with no draft lent, and keeps the choice to itself', async () => {
    const sigs = await someCigars()
    const made = makeBrand({ ...lent, scene: { ...standInScene({ calm: true }).scene, draft: undefined } as unknown as DecorScene }, { bands: 3 }, () => standInCatalog(sigs.catalog))
    made.tap()
    made.tap(made.partOf(1)!)
    expect(made.bands[0]).toMatchObject({ label: 'Padrón', chosen: true })
    made.dispose()
  })

  it('lays the makers its drawer suggests next on its pad, after the one the page says, as the drawer deals them', async () => {
    const sigs = await someCigars()
    const catalog = standInCatalog(sigs.catalog)
    const { scene, set } = standInScene({ calm: true })
    const made = makeBrand({ ...lent, scene }, { bands: 3 }, () => catalog)
    const entries: MatchEntry[] = [
      { sig: 'a'.repeat(64), cigar: sigs.fuente, by: 'ana', aspects: { flavour: ['cedar', 'pepper'] } },
      { sig: 'b'.repeat(64), cigar: sigs.fuente, by: 'ben', aspects: { flavour: ['cedar', 'pepper'] } },
    ]
    set('flavour', ['cedar', 'pepper'])
    const aspect = brandAspect(() => catalog)
    const near = await aspect.suggestions({ entries, read: scene.draft!.read })
    expect(near.map(card => card.label)).toEqual(['Arturo Fuente'])
    // The hand fans what the drawer shows first.
    const dealt = [...near, ...(await aspect.choices())].map(card => card.label)
    const drawer = dealt.filter((label, i) => dealt.indexOf(label) === i)
    expect(made.bands.map(band => band.label)).toEqual(drawer.slice(0, 3))
    set('brand', ['Padrón'])
    expect(made.bands.map(band => band.label)).toEqual(['Padrón', 'Arturo Fuente', 'Oliva'])
    made.dispose()
  })

  it('paints each band once: laid again, its picture is the one kept', async () => {
    const sigs = await someCigars()
    const catalog = standInCatalog(sigs.catalog)
    const made = makeBrand(lent, { bands: 3 }, () => catalog)
    const once = printed.length
    expect(once).toBeGreaterThan(0)
    made.set({ bands: 1 })
    made.set({ bands: 3 })
    expect(printed.length).toBe(once)
    made.dispose()
  })

  it('gives its band\'s gilt a highlight of its own, and its pad a face that the light falls across', async () => {
    const sigs = await someCigars()
    const made = makeBrand(lent, { bands: 2 }, () => standInCatalog(sigs.catalog))
    const face = made.partOf(0) as unknown as { material: { options: Record<string, unknown> } }
    expect(face.material.options['specularTexture']).toBeTruthy()
    made.dispose()
    const pad = padArrays()
    expect(pad.colors.length / 4).toBe(pad.positions.length / 3)
    for (const value of pad.colors) { expect(value).toBeGreaterThan(0); expect(value).toBeLessThanOrEqual(1) }
    // Its corners are round: nothing reaches the corner of its box.
    for (let i = 0; i < pad.positions.length; i += 3) {
      expect(Math.abs(pad.positions[i]!) > PAD.long / 2 - 0.05 && Math.abs(pad.positions[i + 1]!) > PAD.tall / 2 - 0.05).toBe(false)
    }
    // The face is lit more on the window's side than away from it.
    const lightAt = (x: number, y: number): number => {
      let best = -1, at = 0
      for (let i = 0; i < pad.positions.length / 3; i++) {
        if (pad.positions[i * 3 + 2] !== 0) continue
        const d = Math.hypot(pad.positions[i * 3]! - x, pad.positions[i * 3 + 1]! - y)
        if (best < 0 || d < best) { best = d; at = i }
      }
      return pad.colors[at * 4]!
    }
    expect(lightAt(-3.5, 2.2)).toBeGreaterThan(lightAt(3.5, -2.2))
  })

  it('moves over scene time when motion is allowed, and lands at once when calm', () => {
    const { scene } = standInScene({ calm: false })
    const made = makeBrand({ ...lent, scene }, undefined, () => null)
    made.update(0, 10)
    made.tap()
    made.update(0.016, 10.05)
    expect(made.fan).toBeGreaterThan(0.32)
    expect(made.fan).toBeLessThan(1)
    made.update(0.5, 11)
    expect(made.fan).toBe(1)
    made.dispose()
  })

  it('lies fanned open when shown alone, and when its fixture asks', () => {
    const alone = makeBrand({ ...lent, scene: standInScene({ level: 1, calm: true }).scene }, undefined, () => null)
    expect(alone.isOpen).toBe(true)
    alone.dispose()
    const spread = makeBrand(lent, { spread: true }, () => null)
    expect(spread.isOpen).toBe(true)
    spread.set({ spread: false })
    expect(spread.isOpen).toBe(false)
    spread.dispose()
  })

  it('lays the maker the page says on top and closes on it; follows the catalog; lets go of both when disposed', async () => {
    const sigs = await someCigars()
    const catalog = standInCatalog(sigs.catalog)
    const { scene, set, watchers } = standInScene({ calm: true })
    const made = makeBrand({ ...lent, scene }, { bands: 3 }, () => catalog)
    made.tap()
    set('brand', ['Arturo Fuente'])
    expect(made.bands[0]).toMatchObject({ label: 'Arturo Fuente', chosen: true })
    expect(made.isOpen).toBe(false)
    expect(made.bands).toHaveLength(3)
    // Its cigar is enough where the brand line says nothing.
    set('brand', [])
    set('cigar', [sigs.padron2])
    expect(made.bands[0]).toMatchObject({ label: 'Padrón', chosen: true })
    // A maker nobody else wrote about lies in the participant's words.
    set('brand', ['La Casa Nueva'])
    expect(made.bands[0]).toMatchObject({ label: 'La Casa Nueva', chosen: true })
    // The catalog heard more.
    const more = await heard({ brand: 'Davidoff', line: 'Winston Churchill' }, 'shared', ['relay.example'])
    catalog.hear(mergeCatalog([...sigs.catalog.map(one => ({ sig: one.sig, record: one.record, source: one.sources[0]! })), more]))
    await settle()
    expect(made.bands.map(band => band.label)).toContain('Oliva')
    made.dispose()
    expect(catalog.removed).toEqual(['change'])
    expect(watchers.size).toBe(0)
  })

  it('changes its leather and how many bands lie on it when set', async () => {
    const sigs = await someCigars()
    const made = makeBrand(lent, { bands: 1 }, () => standInCatalog(sigs.catalog))
    expect(made.bands).toHaveLength(1)
    made.set({ bands: 6 })
    expect(made.bands).toHaveLength(3)
    made.set({ leather: 'tan' })
    made.set({ bands: 99 })
    expect(made.bands).toHaveLength(3)
    made.dispose()
  })
})

// ── the makers ────────────────────────────────────────────────────────

describe('the makers people wrote about', () => {
  it('derives every maker from the catalog: one per fold, yours spelled first, every source kept', async () => {
    const sigs = await someCigars()
    const makers = brandsOf(sigs.catalog)
    expect(makers.map(maker => maker.key)).toEqual(['arturo-fuente', 'oliva', 'padrón'])
    const oliva = makers.find(maker => maker.key === 'oliva')!
    expect(oliva.label).toBe('Oliva')
    expect(oliva.sources).toEqual(['mine', 'shared'])
    expect(oliva.cigars).toHaveLength(2)
    expect(oliva.hosts).toEqual(['other.example'])
    const padron = makers.find(maker => maker.key === 'padrón')!
    expect(padron.sources).toEqual(['mine'])
    expect([...padron.cigars].sort()).toEqual([sigs.padron, sigs.padron2].sort())
    expect(makers.find(maker => maker.key === 'arturo-fuente')!.sources).toEqual(['shared'])
    expect(brandOfCigar(makers, sigs.fuente)?.label).toBe('Arturo Fuente')
    expect(brandNamed(makers, ' PADRÓN ')?.label).toBe('Padrón')
  })

  it('ships no maker: a catalog nobody wrote into names nobody, and its drawer deals no card', () => {
    expect(brandsOf([])).toEqual([])
    expect(brandCards([], English)).toEqual([])
    expect(bandsShown([], null, 4)).toEqual([{ key: '', label: '', print: 'cream', chosen: false }])
  })

  it('does not depend on the order the catalog holds its cigars in', async () => {
    const sigs = await someCigars()
    expect(brandsOf([...sigs.catalog].reverse())).toEqual(brandsOf(sigs.catalog))
  })

  it('deals a card per maker, yours first, each labelled with where it came from and how many cigars, no id', async () => {
    const sigs = await someCigars()
    const cards = brandCards(brandsOf(sigs.catalog), English)
    expect(cards).toEqual([
      { label: 'Oliva', group: 'Written by you', note: 'Written by you · Offered by others · 2 cigars' },
      { label: 'Padrón', group: 'Written by you', note: 'Written by you · 2 cigars' },
      { label: 'Arturo Fuente', group: 'Offered by others', note: 'Offered by others · One cigar' },
    ])
    for (const card of cards) expect(card).not.toHaveProperty('id')
  })

  it('opens its drawer with those cards, asked of the hive\'s catalog', async () => {
    const sigs = await someCigars()
    const cards = await brandAspect(() => standInCatalog(sigs.catalog)).choices()
    // The house's maker stays offered beside the makers people wrote about (W3-12 owed 2).
    expect(cards.map(card => card.label)).toEqual(['Oliva', 'Padrón', 'Arturo Fuente', 'Revolución'])
    expect(await brandAspect(() => null).choices()).toEqual([])
  })

  it('pressed in a hive whose catalog holds nothing yet, opens its drawer on the house\'s maker (MS2)', async () => {
    const house = await houseCigars()
    expect(house.length).toBeGreaterThan(0)
    const cards = await brandAspect(() => standInCatalog([]), async () => house).choices()
    expect(cards).toHaveLength(1)
    expect(cards[0]!.label).toBe('Revolución')
    expect(cards[0]).toEqual({ label: 'Revolución', group: 'The house\'s example', note: `The house's example · ${house.length} cigars` })
    // Once the catalog holds a cigar someone wrote, the house's maker stays beside it (W3-12 owed 2).
    const sigs = await someCigars()
    const theirs = await brandAspect(() => standInCatalog(sigs.catalog), async () => house).choices()
    expect(theirs.map(card => card.label)).toEqual(['Oliva', 'Padrón', 'Arturo Fuente', 'Revolución'])
    // No catalog at all: nothing is made up.
    expect(await brandAspect(() => null, async () => house).choices()).toEqual([])
  })

  it('pressed where only others wrote, asks for what they offered and deals their makers once it is heard (MS2)', async () => {
    // Four makers written on two hosts, none by the one pressing the book.
    const offered = await Promise.all([
      heard({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }, 'shared', ['one.example']),
      heard({ brand: 'Arturo Fuente', line: 'Hemingway', vitola: 'Perfecto' }, 'shared', ['one.example']),
      heard({ brand: 'Oliva', line: 'Serie V', vitola: 'Robusto' }, 'shared', ['two.example']),
      heard({ brand: 'My Father', line: 'Le Bijou 1922', vitola: 'Toro' }, 'shared', ['two.example']),
    ])
    const catalog = standInCatalog([])
    let wanted = 0
    // What a press asks for lands while the drawer waits, as the shared catalog's bee answers.
    const aspect = brandAspect(() => catalog, async () => [], {
      wanted: () => { wanted++; setTimeout(() => catalog.hear(mergeCatalog(offered)), 5) },
      wait: 2000,
    })
    const cards = await aspect.choices()
    expect(wanted).toBe(1)
    expect(cards.map(card => card.label).sort()).toEqual(['Arturo Fuente', 'My Father', 'Oliva', 'Padrón'])
    for (const card of cards) expect(card.group).toBe('Offered by others')
    // The wait let go of the catalog once it was heard.
    expect(catalog.removed).toContain('change')
  })

  it('says a chooser is opening on every press, and waits no longer than its moment where nothing is heard', async () => {
    const catalog = standInCatalog([])
    let wanted = 0
    const aspect = brandAspect(() => catalog, async () => [], { wanted: () => { wanted++ }, wait: 10 })
    expect(await aspect.choices()).toEqual([])
    expect(await aspect.choices()).toEqual([])
    expect(wanted).toBe(2)
    // A catalog that holds cigars already is dealt at once: nothing is waited for.
    const sigs = await someCigars()
    const full = standInCatalog(sigs.catalog)
    const started = Date.now()
    expect((await brandAspect(() => full, async () => [], { wanted: () => undefined, wait: 5000 }).choices()).length).toBe(3)
    expect(Date.now() - started).toBeLessThan(2000)
    // No catalog at all: nothing is asked for, and nothing is made up.
    let asked = 0
    expect(await brandAspect(() => null, async () => [], { wanted: () => { asked++ } }).choices()).toEqual([])
    expect(asked).toBe(0)
  })

  it('asked with the journal the entry is in, hears the cigars its entries name first, as the cigar chooser does', async () => {
    const mine = await heard({ brand: 'My Father', line: 'Le Bijou 1922', vitola: 'Toro' }, 'mine')
    const house = await houseCigars()
    const heardEntries: string[] = []
    const catalog = standInCatalog([])
    catalog.hearEntries = async entries => {
      for (const entry of entries) if (entry.cigar) heardEntries.push(entry.cigar)
      if (entries.some(entry => entry.cigar === mine.sig)) catalog.hear(mergeCatalog([mine]))
      return entries.length
    }
    const asked: (readonly string[])[] = []
    const aspect = brandAspect(() => catalog, async () => house, {
      wanted: () => undefined,
      wait: 10,
      own: async journal => { asked.push(journal); return [{ cigar: mine.sig }] },
    })
    // Asked with nothing, nothing is heard: the house's maker is dealt.
    expect((await aspect.choices()).map(card => card.label)).toEqual(['Revolución'])
    expect(asked).toEqual([])
    // Asked with the journal, its entries' cigar is heard as the participant's, and its maker is dealt.
    const cards = await aspect.choices({ journal: ['journal'] })
    expect(asked).toEqual([['journal']])
    expect(heardEntries).toEqual([mine.sig])
    expect(cards.map(card => card.label)).toEqual(['My Father', 'Revolución'])
    // A reader that cannot say, or never answers, holds the drawer no longer than its moment.
    const slow = brandAspect(() => catalog, async () => house, { wanted: () => undefined, wait: 10, ownWait: 20, own: () => new Promise(() => undefined) })
    const started = Date.now()
    expect((await slow.choices({ journal: ['journal'] })).map(card => card.label)).toEqual(['My Father', 'Revolución'])
    expect(Date.now() - started).toBeLessThan(2000)
  })

  it('lays nearest the maker of the cigar the entry names, then the match engine\'s makers, each once', async () => {
    const sigs = await someCigars()
    const makers = brandsOf(sigs.catalog)
    const entries: MatchEntry[] = [
      { sig: 'a'.repeat(64), cigar: sigs.fuente, by: 'ana', aspects: { flavour: ['cedar', 'pepper'] } },
      { sig: 'b'.repeat(64), cigar: sigs.fuente, by: 'ben', aspects: { flavour: ['cedar', 'pepper'] } },
      { sig: 'c'.repeat(64), cigar: sigs.oliva, by: 'cy', aspects: { flavour: ['cedar'] } },
      { sig: 'd'.repeat(64), cigar: 'f'.repeat(64), by: 'dee', aspects: { flavour: ['cedar', 'pepper'] } },
    ]
    const query = { aspects: { flavour: ['cedar', 'pepper'] } }
    const laid = brandSuggestions({ brands: makers, entries, query, cigar: sigs.padron }, English)
    expect(laid[0]).toMatchObject({ label: 'Padrón', note: 'Written by you · The maker of the cigar you chose · 2 cigars' })
    expect(laid[1]!.label).toBe('Arturo Fuente')
    expect(laid[1]!.note).toContain('2 people also said')
    expect(laid.map(card => card.label)).not.toContain('')
    expect(new Set(laid.map(card => card.label)).size).toBe(laid.length)
    expect(brandSuggestions({ brands: makers, entries, query, limit: 1 }, English)).toHaveLength(1)
    expect(brandSuggestions({ brands: makers, entries, query: { aspects: {} } }, English)).toEqual([])
    expect(brandSuggestions({ brands: [], entries, query, cigar: sigs.padron }, English)).toEqual([])
  })

  it('puts a chosen maker in the draft, as written, and takes it out again when it is let go', () => {
    const aspect = brandAspect(() => null)
    const { scene, held } = standInScene()
    expect(aspect.chose({ label: '  Arturo   Fuente ' }, scene.draft)).toBe('Arturo Fuente')
    expect(held.get('brand')).toEqual(['Arturo Fuente'])
    // One maker to an entry: the next choice is the one.
    expect(aspect.chose({ label: 'Davidoff' }, scene.draft)).toBe('Davidoff')
    expect(held.get('brand')).toEqual(['Davidoff'])
    expect(aspect.chose({ label: '   ' }, scene.draft)).toBeNull()
    expect(held.get('brand')).toEqual(['Davidoff'])
    // Let go of by the fold, however it is typed.
    aspect.unchose({ label: 'DAVIDOFF' }, scene.draft)
    expect(held.get('brand')).toEqual([])
    // No draft, nothing kept, nothing thrown.
    expect(aspect.chose({ label: 'Oliva' })).toBe('Oliva')
    expect(() => aspect.unchose({ label: 'Oliva' })).not.toThrow()
  })

  it('asks the match engine with what the entry says, through its aspect', async () => {
    const sigs = await someCigars()
    const { scene, set } = standInScene()
    set('flavour', ['cedar', 'pepper'])
    set('cigar', [sigs.oliva])
    expect(brandQuery(scene.draft!.read)).toEqual({ aspects: { flavour: ['cedar', 'pepper'] } })
    const laid = await brandAspect(() => standInCatalog(sigs.catalog)).suggestions({ entries: [], read: scene.draft!.read })
    expect(laid.map(card => card.label)).toEqual(['Oliva'])
    expect(brandSaid(scene.draft!.read, brandsOf(sigs.catalog))).toBe('Oliva')
  })
})

// ── the bands ─────────────────────────────────────────────────────────

describe('its bands', () => {
  it('prints the same maker in the same print however it is typed; a blank band is cream', () => {
    expect(bandPrint('Padrón')).toBe(bandPrint(' PADRÓN '))
    expect(BAND_PRINTS).toContain(bandPrint('Arturo Fuente'))
    expect(bandPrint('')).toBe('cream')
  })

  it('keeps every band on the pad, however many and however fanned', () => {
    for (const count of [1, 2, 3, 4, 5, 6]) {
      for (const fan of [0, 0.16, FAN.rest, FAN.hover, 0.8, FAN.open]) {
        for (const chosen of [false, true]) {
          for (const spot of bandPlaces(count, fan, 1, chosen)) {
            // Every point of its outline, on the pad.
            for (const [u, v] of [[BAND_SHAPE.stripLong, BAND_SHAPE.stripTall], [0, BAND_SHAPE.crestY], [BAND_SHAPE.crestX, 0]] as const) {
              for (const [su, sv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
                const x = spot.x + su * u * Math.cos(spot.turn) - sv * v * Math.sin(spot.turn)
                const y = spot.y + su * u * Math.sin(spot.turn) + sv * v * Math.cos(spot.turn)
                expect(Math.abs(x), `${count} ${fan}`).toBeLessThanOrEqual(PAD_INSIDE.x + 1e-6)
                expect(Math.abs(y), `${count} ${fan}`).toBeLessThanOrEqual(PAD_INSIDE.y + 1e-6)
              }
            }
          }
        }
      }
    }
  })

  /** Of a band's name, how much the bands in front of it hide: 0 to 1. */
  const hidden = (places: readonly BandPlace[], k: number): number => {
    const points = namePoints(places[k]!)
    return points.filter(point => places.slice(0, k).some(front => bandHas(front, point.x, point.y))).length / points.length
  }

  it('hides no name at rest, lifted or open: every cartouche clear of every band in front of it, for one to six bands', () => {
    for (let count = 1; count <= BANDS_MOST; count++) {
      for (const [fan, lifted] of [[FAN.rest, 0], [FAN.hover, 1], [FAN.open, 1]] as const) {
        for (const chosen of [false, true]) {
          for (const at of [0, count - 1]) {
            const places = bandPlaces(count, fan, lifted, chosen, at)
            for (let k = 0; k < count; k++) expect(hidden(places, k), `${count} bands at ${fan}, band ${k}`).toBe(0)
            // And the cartouches themselves never touch.
            for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) {
              const inside = namePoints(places[b]!).some(point => {
                const p = places[a]!, c = Math.cos(-p.turn), s = Math.sin(-p.turn)
                const u = (point.x - p.x) * c - (point.y - p.y) * s, v = (point.x - p.x) * s + (point.y - p.y) * c
                return (u / BAND_SHAPE.nameX) ** 2 + (v / BAND_SHAPE.nameY) ** 2 < 1
              })
              expect(inside, `${count} bands at ${fan}: ${a} and ${b}`).toBe(false)
            }
          }
        }
      }
    }
  })

  it('shut together, hides every name behind the top band\'s crest: never a fragment of one', () => {
    for (let count = 2; count <= BANDS_MOST; count++) {
      const places = bandPlaces(count, FAN.shut)
      for (let k = 1; k < count; k++) expect(hidden(places, k), `${count} bands, band ${k}`).toBe(1)
    }
  })

  it('keeps each band\'s shadow on the pad\'s face, however lifted', async () => {
    expect(keepInside(0, 1, 2)).toBe(0)
    expect(keepInside(1.5, 1, 2)).toBeCloseTo(-0.5)
    expect(keepInside(-1.5, 1, 2)).toBeCloseTo(0.5)
    const sigs = await someCigars()
    const { scene } = standInScene({ calm: true })
    const made = makeBrand({ ...lent, scene }, { bands: 6 }, () => standInCatalog(sigs.catalog))
    made.hovered(true)
    made.tap()
    // The shadows' reach, as the band book makes them.
    const reach = { x: 0, y: 0 }
    for (const [width, depth, round] of [
      [BAND_SHAPE.stripLong * 2 * 0.94, BAND_SHAPE.stripTall * 2, false], [BAND_SHAPE.crestX * 2 * 0.9, BAND_SHAPE.crestY * 2 * 0.9, true],
    ] as const) {
      for (const layer of contactShadowLayers({ fall: height => shadowFall(KEY_FROM, height) }, { width, depth, lift: 0.04, level: 'rest', round })) {
        reach.x = Math.max(reach.x, Math.abs(layer.x) + layer.width / 2)
        reach.y = Math.max(reach.y, Math.abs(layer.y) + layer.depth / 2)
      }
    }
    for (let k = 0; k < made.bands.length; k++) {
      const leaf = made.partOf(k)!.parent as unknown as { parent: { position: { x: number; y: number }; rotation: { z: number }; children: { position: { x: number; y: number } }[] } }
      const holder = leaf.parent
      const shade = holder.children[0]!.position
      const turn = holder.rotation.z
      const x = holder.position.x + shade.x * Math.cos(turn) - shade.y * Math.sin(turn)
      const y = holder.position.y + shade.x * Math.sin(turn) + shade.y * Math.cos(turn)
      const c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn))
      expect(Math.abs(x) + reach.x * c + reach.y * s, `band ${k}`).toBeLessThanOrEqual(PAD.long / 2 - PAD.roll + 1e-6)
      expect(Math.abs(y) + reach.x * s + reach.y * c, `band ${k}`).toBeLessThanOrEqual(PAD.tall / 2 - PAD.roll + 1e-6)
    }
    made.dispose()
  })

  it('fans further the further it is opened', () => {
    const shut = bandPlaces(4, 0), open = bandPlaces(4, 1)
    expect(open[3]!.y - open[0]!.y).toBeGreaterThan(shut[3]!.y - shut[0]!.y)
  })

  it('prints every letter of a name: smaller, then narrower, then in two lines, never cut', () => {
    const fit = nameFit(size => size * 20, 100, 30, 10)
    expect(fit.size).toBe(10)
    expect(fit.squeeze).toBeCloseTo(0.5)
    expect(nameFit(size => size * 2, 100, 30, 10)).toEqual({ size: 30, squeeze: 1 })
    expect(twoLines('LA FLOR DOMINICANA')).toEqual(['LA FLOR', 'DOMINICANA'])
    expect(twoLines('PADRÓN')).toEqual(['PADRÓN', ''])
    const ctx = brush(512, 178) as CanvasRenderingContext2D
    const long = 'Gran Habano Corojo Número Cinco de la Casa'
    const { lines } = paintBand(ctx, 512, 178, long, 'sepia')
    expect(lines).toBe(2)
    expect(printed.filter(text => text.length).join(' ')).toContain('GRAN HABANO')
    expect(printed.join(' ')).toContain('CINCO DE LA CASA')
  })

  it('paints its gilt mask without a word on it', () => {
    paintBandGilt(brush(512, 178) as CanvasRenderingContext2D, 512, 178)
    expect(printed).toEqual([])
  })

  it('is one flat piece facing the viewer', () => {
    const arrays = bandArrays()
    expect(arrays.indices).toHaveLength(6)
    for (let i = 2; i < arrays.normals.length; i += 3) expect(arrays.normals[i]).toBe(1)
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('its words', () => {
  it('has its words in all fourteen languages, every key under journal.brand., none left in English, every token kept', () => {
    const words = WORDS as Record<string, Record<string, string>>
    expect(Object.keys(words).sort()).toEqual([...LOCALES].sort())
    const keys = Object.keys(words['en']!).sort()
    for (const key of keys) expect(key.startsWith('journal.brand.')).toBe(true)
    const tokens = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]!).sort()
    for (const locale of LOCALES) {
      expect(Object.keys(words[locale]!).sort(), locale).toEqual(keys)
      for (const key of keys) {
        const said = words[locale]![key]!
        expect(said.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
        if (locale !== 'en') expect(said, `${locale} ${key}`).not.toBe(words['en']![key])
        expect(tokens(said), `${locale} ${key}`).toEqual(tokens(words['en']![key]!))
      }
    }
  })

  it('keys every act under journal., in every language', () => {
    const made = brandDecor.make(lent)
    const words = WORDS as Record<string, Record<string, string>>
    for (const act of made.acts ?? []) {
      expect(act.key.startsWith('journal.brand.')).toBe(true)
      for (const locale of LOCALES) expect(words[locale]![act.key], `${locale} ${act.key}`).toBeTruthy()
    }
    made.dispose()
  })

  it('says how many cigars and how many said so in English where no catalog has the word yet', () => {
    expect(brandEnglish(BRAND_KEYS.cigars, { count: 1 })).toBe('One cigar')
    expect(brandEnglish(BRAND_KEYS.cigars, { count: 4 })).toBe('4 cigars')
    expect(brandEnglish(BRAND_KEYS.said, { count: 3, words: 'cedar' })).toBe('3 people also said cedar')
    expect(brandEnglish('journal.cigar.source.shared')).toBe('Offered by others')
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

describe('the band book\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  it('offers the word as a prop, and brings the band book only when the registry is asked to', async () => {
    await import('./brand.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['brand'])
    expect(registry.roleOf('brand')).toBe('prop')
    expect(registry.named('brand')).toBeUndefined()
    const [brought] = await registry.load(['brand'])
    expect(brought?.name).toBe('brand')
    expect(decorRole(brought!)).toBe('prop')
    expect(registry.named('brand')).toBe(brought)
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./brand.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.BrandDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the band book\'s directory', () => {
  it('has the parts every artifact has, its words among them', () => {
    const names = readdirSync(here)
    for (const part of ['brand.drone.ts', 'brand-decor.ts', 'brand.fixtures.ts', 'brand.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toContain('words.json')
  })

  it('registers from its bee only, and the bee brings the band book\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'brand.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./brand-decor.js\')')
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

  it('ships no maker\'s name in its code', () => {
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/padr[oó]n|fuente|davidoff|cohiba|montecristo|oliva\b|arturo/i)
    }
  })

  it('says the word the band of the cigar itself is held under, for a scene that offers a picture of it', async () => {
    const { JOURNAL_BAND_WORD } = await import('../../../journal/entry/journal-document.js')
    expect(brandAspect(() => null).wears).toBe(JOURNAL_BAND_WORD)
  })
})
