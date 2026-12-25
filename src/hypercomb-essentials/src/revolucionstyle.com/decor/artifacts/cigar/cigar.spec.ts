// revolucionstyle.com/decor/artifacts/cigar/cigar.spec.ts
//
// THE CIGAR, AS AN ARTIFACT DIRECTORY (plan 5.1), and as the pilot of
// Stage 1B (W1-21). It states what the contract asks (a role, a schema, a
// still, fixtures, its words by key) and conforms: made, stepped, set to
// every fixture and back and let go twice, with a lent library that only
// writes down what it was asked. Its props are a vitola, a leaf shade and the
// band's word; it is shown again, not made again, when the entry's cigar
// changes; its settings come from its own tile's document. The 2026-12-05
// look rules hold (a flat ash end, the Hypercomb band, the Revolución second
// band), the smoke crosses to the right and never sinks onto the sheet,
// keeps the header at 3:1, and holds still when less motion is asked for.
// Every colour is the look's. Its bee offers the word and imports none of
// the cigar's code; nothing in the directory reaches into another artifact.
//
// What it looks like is proved by stills (the W1-21 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorContext, type DecorValue } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { readSettingsDocument, settingsDocumentText } from '../../kit/settings/decor-settings.js'
import { EVENING_LOOK, LOOK, contrast, lookWith, luminance, mix, type Look } from '../../look/journal-look.js'
import { makeCigarRecord } from '../../../cigar/cigar-record.js'
import { CIGAR_BAND_MAX, CIGAR_BAND_WORD, CIGAR_BESIDE, CIGAR_KEYS, CIGAR_SCHEMA, CIGAR_WARM_STEPS, cigarDecor, type CigarInstance, type CigarProps } from './cigar-decor.js'
import { CIGAR_CHOSEN_WORDS, followChosenCigar, type CigarChosen } from './cigar-chosen.js'
import { CIGAR_BANDS_OFF, CIGAR_BANDS_OFF_WORD, CIGAR_NUB, CIGAR_SMOKES, CIGAR_BURNT_WORD, CIGAR_SMOKED_STEPS, burntAfter } from './cigar-told.js'
import { HOUSE_BAND_WIDTH, HOUSE_NAME, bandWordAt } from '../../kit/parts/band/band.js'
import { CIGAR_VITOLAS as FORM_VITOLAS, cigarHeadLength, cigarLength, cigarRadius, cigarRadiusAt } from '../../../cigar/cigar-form.js'
import {
  CIGAR_ROOM_ACROSS, CIGAR_ROOM_LIT, CIGAR_SHADES, CIGAR_TIP, CIGAR_VITOLAS, CIGAR_VITOLA_SIZES, ashProfile, bandProfile, bodyProfile, ashGrain, cigarExtent, cigarMeasure, isCigarShade, isCigarVitola,
  cigarWears, leafSurface, radiusAt,
} from './cigar-shapes.js'
import { SmokeVeil } from './cigar-veil.js'
import { CIGAR_SMOKE, CigarSmoke, reachOf, smokeCapacity, smokeCeiling, smokeLaid, smokeMost } from './cigar-smoke.js'
import { cigarFixtures } from './cigar.fixtures.js'
import { CIGAR_LEAF_READS, LEAF_HELD } from './cigar-leaf.js'
import { readLeafSet, type LeafSet } from '../../kit/parts/leaf/leaf-set.js'
import type { LeafPictures, LeafPicturesAsk } from '../../kit/parts/leaf/leaf-pictures.js'
import LEAF_RECORD from '../../kit/parts/leaf/leaf-set.json'
import { pictureBytes } from '../../look/materials.js'
import WORDS from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/CigarDecorDrone'
// A cigar is made in jsdom by painting its pictures as numbers: seconds, not
// milliseconds, on a busy machine.
vi.setConfig({ testTimeout: 120_000 })

const LOCALES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it'] as const

// ── lent libraries that only write down what they were asked ──────────

/** Every word painted on any canvas, in order. */
let painted: string[] = []

/** A canvas brush for jsdom, which has canvases and no brush: it answers
 *  every call, keeps every word, and hands back blank pixels. */
function brush(width: number, height: number): unknown {
  const kept: Record<string | symbol, unknown> = {
    canvas: { width, height },
    measureText: (text: string) => ({ width: [...text].length * Number(/(\d+(?:\.\d+)?)px/.exec(String(kept['font']))?.[1] ?? 10) * 0.6 }),
    fillText: (text: string) => { painted.push(text) },
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({}),
    font: '10px serif',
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
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  /** Where a point of this node is in the world: each node's scale, its
   *  turn (about x, then y, then z) and its offset, from this one out, as a
   *  frame stands what it holds (W2-DESK: offsets alone never tested the
   *  cigar's own sums for a frame that scales and turns it). */
  toGlobal(point: { x: number; y: number; z: number }, out = new Point3()): Point3 {
    let { x, y, z } = point
    for (let at: Node3D | null = this; at; at = at.parent) {
      x *= at.scale.x; y *= at.scale.y; z *= at.scale.z
      let c = Math.cos(at.rotation.x), s = Math.sin(at.rotation.x)
      ;[y, z] = [y * c - z * s, y * s + z * c]
      c = Math.cos(at.rotation.y); s = Math.sin(at.rotation.y)
      ;[x, z] = [x * c + z * s, z * c - x * s]
      c = Math.cos(at.rotation.z); s = Math.sin(at.rotation.z)
      ;[x, y] = [x * c - y * s, x * s + y * c]
      x += at.position.x; y += at.position.y; z += at.position.z
    }
    return out.set(x, y, z)
  }
  destroy(options?: { children?: boolean }): void {
    this.destroyed++
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
class Geometry3D {
  destroyed = 0
  constructor(readonly arrays: { positions: Float32Array; indices: Uint32Array }) {}
  destroy(): void { this.destroyed++ }
}
class Made {
  destroyed = 0
  emissive?: { strength: number }
  baseColor?: number
  /** What the library's own materials have: their pictures by slot, and how they are blended. */
  readonly textures: Record<string, unknown> = {}
  alphaMode = 'opaque'
  alpha = 1
  label = ''
  constructor(readonly options: Record<string, unknown> = {}) {
    for (const group of ['sheen', 'clearcoat', 'specular']) {
      if (options[group] !== undefined) (this as unknown as Record<string, unknown>)[group] = options[group]
    }
    if (options['emissive']) this.emissive = { ...(options['emissive'] as { strength: number }) }
    this.baseColor = options['baseColor'] as number | undefined
  }
  clone(options: Record<string, unknown> = {}): Made {
    const kept = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined))
    return new (this.constructor as new (options: Record<string, unknown>) => Made)({ ...this.options, ...kept })
  }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
/** What the light kit lays a contact shadow with: a flat quad, unlit. */
class FlatMaterial extends Made {}
class PlaneGeometry extends Geometry3D {
  constructor(readonly options: { width: number; height: number }) {
    const x = options.width / 2, y = options.height / 2
    super({ positions: new Float32Array([-x, y, 0, x, y, 0, -x, -y, 0, x, -y, 0]), indices: new Uint32Array([0, 2, 1, 1, 2, 3]) })
  }
}
class Mesh3D extends Node3D {
  geometry: Geometry3D
  material: Made
  constructor(options: { geometry: Geometry3D; material: Made; parent?: Node3D; eventMode?: string; castShadow?: boolean; receiveShadow?: boolean }) {
    super(options)
    this.geometry = options.geometry
    this.material = options.material
    this.eventMode = options.eventMode ?? 'auto'
  }
}
class PointLight extends Node3D {
  intensity: number
  constructor(options: { intensity?: number; parent?: Node3D }) { super(options); this.intensity = options.intensity ?? 1 }
}
interface Mote { x: number; y: number; z: number; size: number; colour: number; alpha: number }
class ParticleContainer3D extends Node3D {
  readonly capacity: number
  readonly blendMode: string
  readonly motes = new Map<number, Mote>()
  uploads = 0
  constructor(options: { capacity: number; blendMode: string; parent?: Node3D }) {
    super(options)
    this.capacity = options.capacity
    this.blendMode = options.blendMode
  }
  setParticleAt(i: number, x: number, y: number, z: number, size: number, _spin: number, colour: number, alpha: number): void {
    this.motes.set(i, { x, y, z, size, colour, alpha })
  }
  upload(): void { this.uploads++ }
}
class Texture {
  /** Every one made, so a spec can ask what is still held. */
  static readonly made: Texture[] = []
  destroyed = 0
  readonly source: { update?(): void }
  constructor(options: { source: { update?(): void } }) { this.source = options.source; Texture.made.push(this) }
  destroy(): void { this.destroyed++ }
}
class CanvasSource { updates = 0; constructor(readonly options: Record<string, unknown>) {} update(): void { this.updates++ } }
class BufferImageSource {
  readonly resource: unknown
  constructor(readonly options: Record<string, unknown>) { this.resource = options['resource'] }
}
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, CanvasSource, BufferImageSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial, PointLight, ParticleContainer3D, Vector3: Point3 },
} as unknown as DecorContext

/** The scene handle as far as the cigar asks: the look, the tier, calm, being
 *  told of a change, the entry's words and the store's bytes by signature. */
function standInScene(over: Partial<DecorScene> = {}, resources: Record<string, Uint8Array> = {}) {
  const listeners = new Set<() => void>()
  const watchers = new Set<(word: string) => void>()
  const held = new Map<string, DecorValue[]>()
  const fields: Record<string, unknown> = { version: 2, word: 'cigar', anchor: 'beside-header', level: 0, tier: 'high', calm: false, look: LOOK, ...over }
  const scene = {
    get version() { return fields['version'] },
    get word() { return fields['word'] },
    get anchor() { return fields['anchor'] },
    get level() { return fields['level'] },
    get tier() { return fields['tier'] },
    get calm() { return fields['calm'] },
    get look() { return fields['look'] },
    get headerSpan() { return fields['headerSpan'] },
    get seat() { return fields['seat'] },
    get pixelsPerUnit() { return fields['pixelsPerUnit'] },
    t: (key: string) => key,
    watch: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) },
    resource: async (sig: string) => (resources[sig] ? new Blob([resources[sig] as BlobPart]) : null),
    draft: {
      read: (word: string) => held.get(word) ?? [],
      add: (word: string, value: DecorValue) => { held.set(word, [...(held.get(word) ?? []), value]); for (const w of watchers) w(word) },
      remove: () => {},
      set: (word: string, values: readonly DecorValue[]) => { held.set(word, [...values]); for (const w of watchers) w(word) },
      watch: (listener: (word: string) => void) => { watchers.add(listener); return () => watchers.delete(listener) },
    },
  } as unknown as DecorScene
  return {
    scene,
    listeners,
    watchers,
    change(next: Partial<Record<'calm' | 'look' | 'tier' | 'pixelsPerUnit', unknown>>) { Object.assign(fields, next); for (const listener of listeners) listener() },
  }
}

const make = (props?: Partial<CigarProps>, context: DecorContext = lent): CigarInstance =>
  cigarDecor.make(context, { ...decorDefaults(CIGAR_SCHEMA), ...props }) as CigarInstance

/** Every mesh under a node, depth first. */
const meshes = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}
const cloudOf = (made: CigarInstance): ParticleContainer3D =>
  (made.node as unknown as Node3D).children.find(child => child instanceof ParticleContainer3D && child.blendMode === 'normal') as ParticleContainer3D

/** Let the promises of a record's reading settle. */
const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise(done => setTimeout(done, 0)) }

beforeEach(() => {
  painted = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    return kind === '2d' ? brush(this.width, this.height) as never : null
  } as never)
})

afterEach(() => {
  vi.restoreAllMocks()
})

// ── the artifact ──────────────────────────────────────────────────────

describe('the cigar', () => {
  it('states its role, its schema, its still and its words, and conforms with its fixtures', () => {
    expect(cigarDecor.name).toBe('cigar')
    expect(cigarDecor.role).toBe('beside-header')
    expect(Object.keys(cigarDecor.schema)).toEqual(['vitola', 'shade', 'band', 'lit', 'maker', 'bandPicture', 'smoke'])
    expect(cigarDecor.still).toEqual({ at: 4 })
    expect(cigarDecor.labelKey).toBe(CIGAR_KEYS.label)
    expect(cigarDecor.hintKey).toBe(CIGAR_KEYS.hint)
    expect(cigarFixtures.length).toBeGreaterThan(3)
    expect(conformDecor(cigarDecor, cigarFixtures)).toEqual([])
  })

  it('is made, stepped, set to every fixture and back, and let go twice, when lent the libraries', () => {
    expect(conformDecor(cigarDecor, cigarFixtures, { context: lent })).toEqual([])
    const { scene } = standInScene({ tier: 'low' })
    expect(conformDecor(cigarDecor, cigarFixtures, { context: { ...lent, scene } })).toEqual([])
  }, 180_000)

  // Re-pinned for the closing pass: a press on the cigar chooses which one it is.
  it('reads as it always has, in English, from its own words', () => {
    expect(cigarDecor.label).toBe('a lit cigar')
    expect(cigarDecor.hint).toBe('Press the cigar to choose which one you are smoking. Press the ash to knock it off.')
    expect(cigarDecor.aspect).toBeUndefined()
  })

  it('has its words in all fourteen languages, every key under journal., none left in English', () => {
    const words = WORDS as Record<string, Record<string, string>>
    expect(Object.keys(words).sort()).toEqual([...LOCALES].sort())
    const keys = Object.keys(words['en']!).sort()
    expect(keys).toEqual(Object.values(CIGAR_KEYS).sort())
    for (const locale of LOCALES) {
      expect(Object.keys(words[locale]!).sort(), locale).toEqual(keys)
      for (const key of keys) {
        expect(key.startsWith('journal.')).toBe(true)
        expect(words[locale]![key]!.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
        if (locale !== 'en') expect(words[locale]![key], `${locale} ${key}`).not.toBe(words['en']![key])
      }
    }
  })
})

// ── what it varies by ─────────────────────────────────────────────────

describe('its props', () => {
  it('knows every vitola the vitola seal names and every shade of leaf the look has', () => {
    expect(CIGAR_SCHEMA.vitola.options).toEqual(CIGAR_VITOLAS)
    expect(CIGAR_SCHEMA.shade.options).toEqual(CIGAR_SHADES)
    for (const vitola of CIGAR_VITOLAS) {
      expect(isCigarVitola(vitola)).toBe(true)
      const measure = cigarMeasure(vitola)
      expect(measure.end - measure.head).toBeGreaterThan(5)
      expect(measure.radius).toBeGreaterThan(0.4)
    }
    for (const shade of CIGAR_SHADES) expect(isCigarShade(shade)).toBe(true)
    expect(isCigarVitola('cohiba')).toBe(false)
  })

  it('tells a churchill, a robusto and a petit corona apart by their measure', () => {
    const [churchill, robusto, petit] = (['churchill', 'robusto', 'petit-corona'] as const).map(vitola => cigarMeasure(vitola))
    expect(churchill!.end - churchill!.head).toBeGreaterThan(robusto!.end - robusto!.head)
    expect(robusto!.end - robusto!.head).toBeGreaterThan(petit!.end - petit!.head)
    expect(robusto!.radius).toBeGreaterThan(petit!.radius)
    expect(CIGAR_VITOLA_SIZES.torpedo.taper).toBeGreaterThan(0)
    expect(cigarMeasure('torpedo').pointed).toBe(true)
  })

  it('is set to another vitola, shade and band without being made again', () => {
    const made = make()
    made.update(1 / 60, 0)
    const node = made.node
    const before = made.extent
    // The leaf is the largest shape it has.
    const leaf = meshes(node).reduce((most, mesh) => (mesh.geometry.arrays.positions.length > most.geometry.arrays.positions.length ? mesh : most))
    const leafMaterial = leaf.material
    painted = []
    made.set({ vitola: 'churchill', shade: 'maduro', band: 'Diario' })
    expect(made.node).toBe(node)
    expect(made.showing).toEqual({ vitola: 'churchill', shade: 'maduro', band: 'Diario', lit: true, maker: '' })
    expect(made.extent).toEqual(cigarExtent(cigarMeasure('churchill')))
    expect(made.extent.x).toBeGreaterThan(before.x)
    expect(leaf.material).not.toBe(leafMaterial)
    expect(painted.join('')).toContain('DIARIODIARIO')
    made.dispose()
  })

  it('refuses a band word longer than the band, and keeps the one it shows', () => {
    const made = make({ band: 'MINE' })
    made.set({ band: 'X'.repeat(CIGAR_BAND_MAX + 1) })
    expect(made.showing.band).toBe('MINE')
    made.dispose()
  })

  it('reads its settings from its own tile\'s document', () => {
    const text = settingsDocumentText('cigar', { vitola: 'petit-corona', shade: 'claro', band: 'CASA' })
    const read = readSettingsDocument(text, cigarDecor)
    expect(read.mine).toBe(true)
    expect(read.read.refused).toEqual([])
    const made = make(read.read.props as CigarProps)
    expect(made.showing).toEqual({ vitola: 'petit-corona', shade: 'claro', band: 'CASA', lit: true, maker: '' })
    made.dispose()
    // Another artifact's document leaves it as it comes.
    const theirs = readSettingsDocument(settingsDocumentText('ashtray', { vitola: 'churchill' }), cigarDecor)
    expect(theirs.mine).toBe(false)
    expect(theirs.read.props.vitola).toBe(CIGAR_SCHEMA.vitola.default)
  })
})

// ── the cigar that was chosen ─────────────────────────────────────────

describe('the cigar that was chosen', () => {
  it('is the entry\'s: a seal\'s answer at once, the record over it when it comes', async () => {
    const made = await makeCigarRecord({ brand: 'Padrón', line: '1964 Anniversary', vitola: 'Churchill', wrapper: 'Maduro' })
    if (!made.ok) throw new Error(made.refusal.code)
    const { scene } = standInScene({}, { [made.sig]: made.bytes })
    const seen: CigarChosen[] = []
    const stop = followChosenCigar(scene, chosen => seen.push(chosen))
    expect(seen).toEqual([{}])

    scene.draft.set(CIGAR_CHOSEN_WORDS.vitola, ['Petit Corona'])
    expect(seen.at(-1)).toEqual({ vitola: 'petit-corona' })

    scene.draft.set(CIGAR_CHOSEN_WORDS.cigar, [made.sig])
    await settle()
    expect(seen.at(-1)).toEqual({ vitola: 'churchill', shade: 'maduro' })

    // A word it has no shape for changes nothing.
    const count = seen.length
    scene.draft.set(CIGAR_CHOSEN_WORDS.wrapper, ['plaid'])
    expect(seen.length).toBe(count)

    stop()
    scene.draft.set(CIGAR_CHOSEN_WORDS.vitola, ['robusto'])
    expect(seen.length).toBe(count)
  })

  it('is shown again, not made again, when the entry\'s cigar changes', async () => {
    const record = await makeCigarRecord({ brand: 'Arturo Fuente', vitola: 'Torpedo', wrapper: 'Oscuro' })
    if (!record.ok) throw new Error(record.refusal.code)
    const { scene, watchers } = standInScene({}, { [record.sig]: record.bytes })
    const made = make({ vitola: 'robusto', shade: 'habano' }, { ...lent, scene })
    const node = made.node
    expect(made.showing.vitola).toBe('robusto')
    scene.draft.set(CIGAR_CHOSEN_WORDS.cigar, [record.sig])
    await settle()
    expect(made.node).toBe(node)
    expect(made.showing).toMatchObject({ vitola: 'torpedo', shade: 'oscuro', band: CIGAR_BAND_WORD })
    expect(made.measure.pointed).toBe(true)
    // The settings still say robusto; the entry wins.
    made.set({ vitola: 'lancero' })
    expect(made.showing.vitola).toBe('torpedo')
    made.dispose()
    expect(watchers.size).toBe(0)
  })

  it('keeps the record of the cigar chosen now when an older read finishes after it', async () => {
    const first = await makeCigarRecord({ brand: 'Padrón', vitola: 'Churchill', wrapper: 'Maduro' })
    const second = await makeCigarRecord({ brand: 'Arturo Fuente', vitola: 'Torpedo', wrapper: 'Claro' })
    if (!first.ok || !second.ok) throw new Error('no record')
    // The store answers when it is told to, so the reads finish out of order.
    const pending = new Map<string, (blob: Blob | null) => void>()
    const { scene } = standInScene()
    ;(scene as unknown as { resource: (sig: string) => Promise<Blob | null> }).resource =
      sig => new Promise(done => pending.set(sig, done))
    const seen: CigarChosen[] = []
    const stop = followChosenCigar(scene, chosen => seen.push(chosen))

    scene.draft.set(CIGAR_CHOSEN_WORDS.cigar, [first.sig])
    scene.draft.set(CIGAR_CHOSEN_WORDS.cigar, [second.sig])
    expect([...pending.keys()]).toEqual([first.sig, second.sig])
    // The cigar chosen now arrives first; the one before it, after.
    pending.get(second.sig)!(new Blob([second.bytes as BlobPart]))
    await settle()
    expect(seen.at(-1)).toEqual({ vitola: 'torpedo', shade: 'claro' })
    pending.get(first.sig)!(new Blob([first.bytes as BlobPart]))
    await settle()
    expect(seen.at(-1)).toEqual({ vitola: 'torpedo', shade: 'claro' })
    // And still the chosen one's, when anything else is said after.
    scene.draft.set(CIGAR_CHOSEN_WORDS.wrapper, ['Maduro'])
    expect(seen.at(-1)).toEqual({ vitola: 'torpedo', shade: 'claro' })
    stop()
  })
})

// ── what a press does, by name ────────────────────────────────────────

describe('what a press does, by name', () => {
  /** Every point light under a node: the ember's glow. */
  const glowOf = (made: CigarInstance): PointLight => {
    const found: PointLight[] = []
    const walk = (at: Node3D): void => { if (at instanceof PointLight) found.push(at); for (const child of at.children) walk(child) }
    walk(made.node as unknown as Node3D)
    return found[0]!
  }
  const act = (made: CigarInstance, key: string) => made.acts.find(each => each.key === key)!

  // Re-pinned for the closing pass: a press on a cigar standing in the room
  // also asks which cigar it is (the humidor's drawer, in place), a third act.
  it('names its gestures, each with its own words: take a puff, knock off the ash, choose the cigar', () => {
    const made = make()
    expect(made.acts.map(each => each.key)).toEqual([CIGAR_KEYS.draw, CIGAR_KEYS.knock, CIGAR_KEYS.choose])
    expect(made.acts.map(each => each.label)).toEqual(['Take a puff', 'Knock off the ash', 'Choose the cigar'])
    const words = WORDS as Record<string, Record<string, string>>
    for (const locale of LOCALES) for (const each of made.acts) expect(words[locale]![each.key], `${locale} ${each.key}`).toBeTruthy()
    made.dispose()
  })

  it('takes a puff without a press landing anywhere: the ember flares', () => {
    const made = make()
    for (let i = 0; i < 180; i++) made.update(1 / 60, i / 60)
    const resting = glowOf(made).intensity
    expect(act(made, CIGAR_KEYS.draw).ready()).toBe(true)
    act(made, CIGAR_KEYS.draw).run()
    made.update(1 / 60, 3)
    expect(glowOf(made).intensity).toBeGreaterThan(resting + 3)
    made.dispose()
  })

  it('knocks off the ash without a press landing on it, and offers it again only once the ash has grown back', () => {
    const made = make()
    made.update(1 / 60, 0)
    const knock = act(made, CIGAR_KEYS.knock)
    expect(knock.ready()).toBe(true)
    knock.run()
    expect(knock.ready()).toBe(false)
    // Knocked again too soon, nothing happens; it is a puff that is offered.
    knock.run()
    expect(knock.ready()).toBe(false)
    // The ash grows back on its own, about a minute's burning.
    let seconds = 0
    while (!knock.ready() && seconds < 120) { made.update(0.05, seconds); seconds += 0.05 }
    expect(knock.ready()).toBe(true)
    expect(seconds).toBeGreaterThan(5)
    made.dispose()
    expect(knock.ready()).toBe(false)
  })

  it('does what a press on the part does: on the ash it knocks it off, anywhere else it is a puff', () => {
    const made = make()
    made.update(1 / 60, 0)
    const knock = act(made, CIGAR_KEYS.knock)
    // The ash is the mesh the knocked-off piece wears the material of.
    const all = meshes(made.node)
    const ashMesh = all.find(mesh => all.some(other => other !== mesh && other.material === mesh.material && other.visible === false))!
    made.tap?.(made.node)
    expect(knock.ready()).toBe(true)
    made.tap?.(ashMesh as never)
    expect(knock.ready()).toBe(false)
    made.dispose()
  })

  it('names its depth, the humidor, and its press stays its own puff (W3-R20)', () => {
    // The depth shows the humidor on the cigar's own tile. A press does not
    // step in yet: at a depth there is no sheet for the humidor's choice to
    // land on, so the room's press stays a puff until the scene carries the
    // entry's page down with it.
    expect(cigarDecor.depth).toBe('humidor')
    const enter = vi.fn(() => true)
    const room = make(undefined, { ...lent, scene: Object.assign(standInScene().scene, { enter }) })
    room.tap?.(room.node)
    expect(enter).not.toHaveBeenCalled()
    room.dispose()
  })
})

// ── the look rules of 2026-12-05 ──────────────────────────────────────

describe('the look rules of 2026-12-05', () => {
  it('the ash end is flat: its face is no deeper than a twentieth of its width, for every vitola', () => {
    for (const vitola of CIGAR_VITOLAS) {
      const measure = cigarMeasure(vitola)
      const rings = ashProfile(measure)
      const wide = rings[0]!.r
      // The face: every ring from where the side turns in, to the middle.
      const face = rings.slice(rings.findIndex(ring => ring.r < wide * 0.97))
      const xs = face.map(ring => ring.x)
      expect(Math.max(...xs) - Math.min(...xs), vitola).toBeLessThan(wide * 2 / 20)
      expect(face.at(-1)!.r).toBe(0)
      // Not a point, not a dome: the side runs full width nearly to the end.
      expect(rings.filter(ring => ring.r >= wide * 0.99).at(-1)!.x).toBeGreaterThan(measure.ash - 0.1)
    }
  })

  it('a pointed head comes to a point: a cone from a small round tip, never a bullet nose', () => {
    for (const vitola of CIGAR_VITOLAS.filter(name => cigarMeasure(name).pointed)) {
      const measure = cigarMeasure(vitola)
      const profile = bodyProfile(measure)
      const at = (x: number): number => {
        for (let i = 1; i < profile.length; i++) {
          const a = profile[i - 1]!, b = profile[i]!
          if (x <= b.x) return a.r + (b.r - a.r) * (b.x === a.x ? 1 : (x - a.x) / (b.x - a.x))
        }
        return profile.at(-1)!.r
      }
      const R = measure.radius
      // Closed at the very end, and only a little round there.
      expect(profile[0]!.r, vitola).toBe(0)
      expect(at(measure.head), vitola).toBeLessThanOrEqual(CIGAR_TIP * R * 1.25)
      // A quarter of the way along its taper it is still under half the roll.
      expect(at(measure.head + measure.cap * 0.25), vitola).toBeLessThan(0.5 * R)
      expect(at(measure.head + measure.cap * 0.5), vitola).toBeLessThan(0.75 * R)
      // It leaves its tip at a point's angle however short its taper: three
      // millimetres in, a belicoso is as narrow as a torpedo, not a dome.
      expect(at(measure.head + 0.3), vitola).toBeLessThan(0.32 * R)
      // And it meets the roll at the taper's end.
      expect(at(measure.head + measure.cap), vitola).toBeCloseTo(radiusAt(measure, measure.head + measure.cap), 6)
    }
  })

  it('sets the band\'s word where it is seen: on the band\'s face beside the seal, whole, for every word the band takes', () => {
    const ctx = brush(1024, 304) as Parameters<typeof bandWordAt>[0]
    const seal = (304 * 0.34 + 12) * Math.cos(Math.PI / 6)
    for (const word of [CIGAR_BAND_WORD, 'DIARIO', 'X', 'Y'.repeat(CIGAR_BAND_MAX), 'CIGAR JOURNALS']) {
      const set = bandWordAt(ctx, 1024, 304, word)
      // Beside the seal, never under it, and within an eighth and a half of
      // a turn of the band's middle, which faces whoever is looking.
      expect(set.offset - set.strip / 2, word).toBeGreaterThanOrEqual(seal)
      expect(set.offset + set.strip / 2, word).toBeLessThanOrEqual(1024 * 0.16)
      // Whole, between the band's inner rules, and large enough to read.
      expect(set.run, word).toBeLessThanOrEqual(304 - 72 + 1e-6)
      expect(set.size, word).toBeGreaterThan(12)
      expect(set.advances.length, word).toBe([...word].length)
    }
    // The word as it comes is set at its full size.
    expect(bandWordAt(ctx, 1024, 304, CIGAR_BAND_WORD).size).toBeGreaterThan(30)
  })

  it('wears the Hypercomb band and the Revolución second band', () => {
    const made = make()
    // The band's word is set letter by letter, either side of the seal.
    expect(painted.join('')).toContain(CIGAR_BAND_WORD + CIGAR_BAND_WORD)
    expect(painted).toContain(HOUSE_NAME)
    expect(HOUSE_NAME).toBe('REVOLUCIÓN')
    const measure = made.measure
    expect(measure.second.from).toBeGreaterThan(measure.band.to)
    expect(measure.second.to - measure.second.from).toBeLessThan(measure.band.to - measure.band.from)
    // The bands sit near the head, the ash at the foot.
    expect(measure.band.from - measure.head).toBeLessThan((measure.end - measure.head) / 3)
    made.dispose()
  })
})

// ── one cigar, one form, one band (W3-R11) ────────────────────────────

describe('one cigar, one form, one band', () => {
  it('is the one form\'s cigar: every vitola the form has, its length and gauge the trade\'s, its outline the form\'s', () => {
    expect(CIGAR_VITOLAS).toEqual(FORM_VITOLAS)
    // The sizes the old private table had wrong are the trade's now.
    expect([CIGAR_VITOLA_SIZES.toro.ring, CIGAR_VITOLA_SIZES.panatela.ring, CIGAR_VITOLA_SIZES.churchill.ring]).toEqual([50, 38, 47])
    for (const vitola of CIGAR_VITOLAS) {
      const whole = cigarMeasure(vitola, false)
      expect(whole.lit, vitola).toBe(false)
      expect(whole.end - whole.head, vitola).toBeCloseTo(cigarLength(vitola), 9)
      expect(whole.radius, vitola).toBeCloseTo(cigarRadius(vitola), 9)
      expect(whole.ash, vitola).toBe(0)
      // Whole, it is exactly the form's length: a holder that gives it that much room holds it to scale.
      expect(cigarExtent(whole).x, vitola).toBeCloseTo(cigarLength(vitola), 9)
      // Across, it takes the same room lit or whole: a rest holds it at one size either way.
      expect(cigarExtent(whole).y, vitola).toBe(cigarExtent(cigarMeasure(vitola)).y)
      expect(cigarExtent(whole).z, vitola).toBe(cigarExtent(cigarMeasure(vitola)).z)
      expect(cigarExtent(whole).y, vitola).toBeCloseTo(2 * cigarRadius(vitola) + 2.4, 9)
      // Its roll is the form's outline, ring for ring, from the head.
      const profile = bodyProfile(whole)
      for (const ring of profile.slice(0, -1)) expect(ring.r, `${vitola} at ${ring.x}`).toBeCloseTo(cigarRadiusAt(vitola, ring.x - whole.head), 9)
      // A whole cigar's foot is cut flat: its last two rings stand at its foot, the last on the axis.
      expect(profile.at(-1)!, vitola).toEqual({ x: whole.end, r: 0 })
      expect(profile.at(-2)!.x, vitola).toBeCloseTo(whole.end, 9)
      // Lit, it is the same cigar burned down: the same head, the same gauge, the leaf open at the burn.
      const lit = cigarMeasure(vitola)
      expect(lit.radius, vitola).toBe(whole.radius)
      expect(lit.cap, vitola).toBe(whole.cap)
      expect(bodyProfile(lit).at(-1)!.x, vitola).toBeCloseTo(lit.burn, 9)
      expect(bodyProfile(lit).at(-1)!.r, vitola).toBeGreaterThan(0)
    }
  })

  it('takes the room across that a holder is measured by: its gauge and the same room for its glow, lit or whole', () => {
    // Holders that cannot import the cigar (D-38) write these numbers down
    // (artifacts/ashtray `CIGAR_BOX`): a change here is a change there.
    expect(CIGAR_ROOM_ACROSS).toEqual({ y: 2.4, z: 1.2 })
    expect(CIGAR_ROOM_LIT).toBe(1)
  })

  it('wears its bands as wide as the band part paints them, at the same distance from the head, lit or whole', () => {
    for (const vitola of CIGAR_VITOLAS) {
      for (const measure of [cigarMeasure(vitola), cigarMeasure(vitola, false)]) {
        expect(measure.band.to - measure.band.from).toBeCloseTo(HOUSE_BAND_WIDTH.hive, 9)
        expect(measure.second.from - measure.band.to).toBeCloseTo(HOUSE_BAND_WIDTH.gap, 9)
        expect(measure.second.to - measure.second.from).toBeCloseTo(HOUSE_BAND_WIDTH.second, 9)
      }
      expect(cigarMeasure(vitola, false).band.from - cigarMeasure(vitola, false).head).toBeCloseTo(cigarMeasure(vitola).band.from - cigarMeasure(vitola).head, 9)
    }
  })

  it('stands no further from its axis than 1.045 of its radius anywhere: its leaf\'s laps, its bunch and its bands\' step and all', () => {
    // A holder's box is cut to this (artifacts/humidor `HUMIDOR_HIT`, which
    // cannot import the cigar, D-38, writes it down): a change here is a
    // change there.
    const PROUD = 1.045
    for (const vitola of CIGAR_VITOLAS) {
      for (const measure of [cigarMeasure(vitola), cigarMeasure(vitola, false)]) {
        const surface = leafSurface(measure, x => (x - measure.head) / (measure.burn - measure.head))
        let most = 0
        for (let i = 0; i <= 160; i++) {
          const x = measure.head + ((measure.burn - measure.head) * i) / 160
          const r = radiusAt(measure, x)
          for (let k = 0; k < 48; k++) most = Math.max(most, surface(x, (k / 48) * Math.PI * 2, r))
        }
        for (const ring of [...bandProfile(measure, measure.band.from, measure.band.to), ...bandProfile(measure, measure.second.from, measure.second.to)]) most = Math.max(most, ring.r)
        expect(most / measure.radius, `${vitola} ${measure.lit ? 'lit' : 'whole'}`).toBeLessThanOrEqual(PROUD)
        // Its band stands proud of its leaf, so the band is what a pointer meets first.
        expect(most / measure.radius, vitola).toBeGreaterThan(1.03)
      }
    }
  })

  it('lays its band where the humidor\'s chart says it is: two centimetres from the head, or 0.6 past a longer head', () => {
    // The rule is written twice (here and artifacts/humidor `bandFromHead`,
    // which cannot import the cigar, D-38) until the form says it once:
    // a change here is a change there (humidor.spec pins the other).
    for (const vitola of CIGAR_VITOLAS) {
      for (const measure of [cigarMeasure(vitola), cigarMeasure(vitola, false)]) {
        expect(measure.band.from - measure.head, `${vitola} ${measure.lit ? 'lit' : 'whole'}`).toBeCloseTo(Math.max(2, cigarHeadLength(vitola) + 0.6), 9)
      }
    }
  })

  it('paints no band of its own: its bands are the band part\'s', async () => {
    const paint = await import('./cigar-paint.js')
    for (const painter of ['paintHiveBand', 'paintSecondBand', 'bandWordAt', 'HOUSE_NAME']) expect(Object.keys(paint), painter).not.toContain(painter)
    const source = readFileSync(join(here, 'cigar-paint.ts'), 'utf8') + readFileSync(join(here, 'cigar-shapes.ts'), 'utf8')
    // No table of its own: no ring gauge or length is written for a vitola here.
    expect(source).not.toMatch(/inches:\s*\d/)
    expect(source).not.toMatch(/ring:\s*\d/)
  })

  it('whole, shows its cut foot as a face of its own over the roll\'s end, matte, its rim the roll\'s own; lit, none', () => {
    const made = make({ vitola: 'robusto', lit: false })
    /** The foot's face: the one disc, every point of it at one x. */
    const faces = (): Mesh3D[] => meshes(made.node).filter(mesh => {
      const p = mesh.geometry.arrays.positions
      if (!mesh.visible || p.length < 12) return false
      for (let i = 3; i < p.length; i += 3) if (p[i] !== p[0]) return false
      return true
    })
    expect(faces()).toHaveLength(1)
    const face = faces()[0]!
    const p = face.geometry.arrays.positions
    expect(p[0]).toBeCloseTo(made.measure.end + 0.004, 5)
    // Matte: not the leaf's material (its sheen would wash it pale), a picture of its own.
    expect(face.material).toBeInstanceOf(PhongMaterial)
    const leaf = meshes(made.node).reduce((most, mesh) => (mesh.geometry.arrays.positions.length > most.geometry.arrays.positions.length ? mesh : most))
    expect(face.material).not.toBe(leaf.material)
    // Its rim is the roll's rim, point for point: nothing of the roll's end shows past it.
    const roll = leaf.geometry.arrays.positions
    const rim: [number, number][] = []
    for (let i = 0; i < roll.length; i += 3) if (Math.abs(roll[i]! - made.measure.end) < 1e-5 && Math.hypot(roll[i + 1]!, roll[i + 2]!) > 0.1) rim.push([roll[i + 1]!, roll[i + 2]!])
    for (let i = 3; i < p.length; i += 3) {
      expect(rim.some(([y, z]) => Math.abs(y - p[i + 1]!) < 1e-5 && Math.abs(z - p[i + 2]!) < 1e-5), `rim point ${i / 3}`).toBe(true)
    }
    made.set({ lit: true })
    expect(faces()).toEqual([])
    made.dispose()
  })

  it('whole, has no fire: no ash, no ember, no smoke; a press does nothing and neither act can be done', () => {
    const made = make({ vitola: 'torpedo', lit: false })
    made.update(1 / 60, 0)
    made.update(1 / 60, 1 / 60)
    expect(made.showing.lit).toBe(false)
    expect(made.measure.lit).toBe(false)
    expect(made.extent).toEqual(cigarExtent(cigarMeasure('torpedo', false)))
    // Nothing of a fire was ever made: no cloud, no glow, no emissive part.
    const node = made.node as unknown as Node3D
    expect(node.children.some(child => child instanceof ParticleContainer3D)).toBe(false)
    expect(meshes(node).some(mesh => (mesh.material as Made).emissive)).toBe(false)
    expect(made.smoke.alive).toBe(0)
    for (const act of made.acts) expect(act.ready(), act.key).toBe(false)
    for (const mesh of meshes(node)) made.tap?.(mesh as never)
    made.update(1, 2)
    expect(made.smoke.alive).toBe(0)
    made.dispose()
  })

  it('is lit and put out again without being made again, and burns a whole plume\'s life when lit', () => {
    const made = make({ lit: false })
    const node = made.node
    made.update(1 / 60, 0)
    made.set({ lit: true })
    made.update(1 / 60, 1)
    expect(made.node).toBe(node)
    expect(made.measure.lit).toBe(true)
    expect(made.extent).toEqual(cigarExtent(cigarMeasure(CIGAR_SCHEMA.vitola.default)))
    expect(made.smoke.alive).toBeGreaterThan(0)
    expect(made.acts.find(act => act.key === CIGAR_KEYS.draw)!.ready()).toBe(true)
    made.set({ lit: false })
    made.update(1 / 60, 2)
    expect(made.measure.lit).toBe(false)
    const cloud = cloudOf(made)
    expect(cloud.visible).toBe(false)
    for (const act of made.acts) expect(act.ready(), act.key).toBe(false)
    made.dispose()
  })

  it('keeps the seal of its bands to whoever looks: turned end for end by the frame they go round to the other side, and an idle sway does not move them', () => {
    const made = make({ lit: false })
    const frame = new Node3D()
    frame.addChild(made.node as unknown as Node3D)
    const bands = meshes(made.node).filter(mesh => mesh.rotation.x !== 0)
    expect(bands.length).toBe(2)
    made.update(0.016, 0)
    const front = bands[0]!.rotation.x
    // A sway about its upright: the paper stays where it is on the roll.
    for (const yaw of [0.3, -0.4, 0.5]) {
      frame.rotation.y = yaw
      for (let i = 0; i < 40; i++) made.update(0.016, i * 0.016)
      for (const band of bands) expect(band.rotation.x).toBeCloseTo(front, 9)
    }
    // Seen from its other side: both go half way round, together, over a moment and not at a jump.
    frame.rotation.y = Math.PI
    made.update(0.016, 1)
    expect(Math.abs(bands[0]!.rotation.x - front)).toBeGreaterThan(0)
    expect(Math.abs(bands[0]!.rotation.x - front)).toBeLessThan(1)
    for (let i = 0; i < 200; i++) made.update(0.016, 1 + i * 0.016)
    for (const band of bands) expect(Math.abs(Math.cos(band.rotation.x - front) + 1)).toBeLessThan(1e-3)
    expect(bands[0]!.rotation.x).toBeCloseTo(bands[1]!.rotation.x, 9)
    made.dispose()
  })

  it('wears its maker\'s band when a maker is named, printed with the maker\'s name, and no second band; the house\'s again when none is', () => {
    const made = make({ lit: false, maker: 'Padrón' })
    // The band part prints the maker's name whole, in capitals, in its cartouches.
    expect(painted).toContain('PADRÓN')
    const node = made.node as unknown as Node3D
    // The two bands are the two thin rings beside the leaf; the second is hidden.
    const bands = meshes(node).filter(mesh => mesh.rotation.x !== 0)
    expect(bands.length).toBe(2)
    expect(bands.filter(mesh => mesh.visible).length).toBe(1)
    const makerMaterial = bands.find(mesh => mesh.visible)!.material
    painted = []
    made.set({ maker: '' })
    expect(bands.every(mesh => mesh.visible)).toBe(true)
    expect(bands.find(mesh => mesh.visible && mesh.material !== makerMaterial)).toBeDefined()
    made.set({ maker: 'Oliva' })
    expect(painted).toContain('OLIVA')
    expect(made.showing.maker).toBe('Oliva')
    made.dispose()
  })

  it('in a seat lies as it was laid: no tilt of its own, no slide beside a header, and no shadow of its own (what holds it lays one)', () => {
    const { scene, change } = standInScene({ calm: true, headerSpan: { x: 400, y: 100, width: 300, height: 60 }, seat: { host: 'humidor', name: 'cigar-1' } } as Partial<DecorScene>)
    const made = make({ vitola: 'churchill', lit: false }, { ...lent, scene })
    made.update(1 / 60, 0)
    const leaf = meshes(made.node).reduce((most, mesh) => (mesh.geometry.arrays.positions.length > most.geometry.arrays.positions.length ? mesh : most))
    const rest = leaf.parent!
    expect(rest.rotation.z).toBe(0)
    expect(rest.position).toMatchObject({ x: 0, y: 0, z: 0 })
    // Its holder lays the shadow under it, on its own floor (the humidor's
    // cedar, the ashtray's rest): the cigar cannot know where that is.
    const shadows = (): Mesh3D[] => meshes(made.node).filter(mesh => mesh.material instanceof FlatMaterial)
    expect(shadows()).toEqual([])
    made.set({ vitola: 'robusto' })
    made.update(1 / 60, 1 / 60)
    expect(shadows()).toEqual([])
    // Stood back in the room, it casts its own again; seated again, it lets it go.
    change({ seat: undefined } as never)
    made.update(1 / 60, 2 / 60)
    expect(shadows().length).toBeGreaterThan(0)
    change({ seat: { host: 'ashtray', name: 'rest-0' } } as never)
    made.update(1 / 60, 3 / 60)
    expect(shadows()).toEqual([])
    made.dispose()
  })
})

// ── the smoke ─────────────────────────────────────────────────────────

const ember = { x: 0, y: 0, z: 0 }

describe('the smoke', () => {
  it('is carried to the right, across the header, and never sinks onto the sheet', () => {
    const smoke = new CigarSmoke(CIGAR_SMOKE.capacity.high)
    smoke.lookAt(LOOK)
    for (let i = 0; i < 600; i++) smoke.step(1 / 60, i / 60, ember, 1, i > 300 && i < 330 ? 1 : 0)
    expect(smoke.alive).toBeGreaterThan(100)
    expect(smoke.lowestAboveFloor()).toBeGreaterThanOrEqual(0)
    expect(smoke.deepestUnderEmber()).toBeLessThanOrEqual(CIGAR_SMOKE.sink + 1e-6)
    let right = 0, most = -Infinity
    smoke.each(1, (_, mote) => { right += mote.x; most = Math.max(most, mote.x) })
    expect(right / smoke.alive).toBeGreaterThan(4)
    expect(most).toBeGreaterThan(15)
  })

  it('keeps the header at 3:1 under it, on the day\'s look and the evening\'s, laid as thick as the plume lays it', () => {
    for (const look of [LOOK, lookWith(EVENING_LOOK)]) {
      const ceiling = smokeCeiling(look)
      expect(ceiling).toBeGreaterThan(0.3)
      expect(contrast(mix(look.inkLoud, look.smoke, ceiling), mix(look.ground, look.smoke, ceiling))).toBeGreaterThanOrEqual(3)
      const smoke = new CigarSmoke(64)
      smoke.lookAt(look)
      expect(smoke.most).toBeCloseTo(smokeMost(look), 9)
      // As many motes as the plume lays one over another stay under it.
      const laid = smokeLaid(smoke.most)
      expect(laid).toBeLessThanOrEqual(ceiling + 1e-9)
      expect(contrast(mix(look.inkLoud, look.smoke, laid), mix(look.ground, look.smoke, laid))).toBeGreaterThanOrEqual(3)
      for (let i = 0; i < 240; i++) smoke.step(1 / 60, i / 60, ember, 1, 1)
      smoke.each(1, (_, mote) => expect(mote.alpha).toBeLessThanOrEqual(smoke.most + 1e-9))
    }
  })

  it('is seen alike on a light ground and a dark one, as far as the header lets it be', () => {
    const changes = (look: Look, alpha: number): number => Math.abs(luminance(mix(look.ground, look.smoke, alpha)) - luminance(look.ground))
    const evening = lookWith(EVENING_LOOK)
    const day = smokeMost(LOOK), night = smokeMost(evening)
    // In daylight a mote is as thick as it takes to be seen, and no thicker:
    // it changes its ground by the strength asked, within a step.
    expect(changes(LOOK, day)).toBeGreaterThanOrEqual(CIGAR_SMOKE.strength)
    expect(changes(LOOK, day - 0.005)).toBeLessThan(CIGAR_SMOKE.strength)
    expect(smokeLaid(day)).toBeLessThan(smokeCeiling(LOOK))
    // Pale smoke on the evening's dark ground is seen far less for the same
    // thickness, so the evening's plume is thicker: as thick as the header's
    // 3:1 lets it be, and that is all (the art direction's evening limit, 6.3).
    expect(night).toBeGreaterThan(day)
    expect(changes(evening, night)).toBeLessThan(CIGAR_SMOKE.strength)
    expect(smokeLaid(night)).toBeCloseTo(smokeCeiling(evening), 6)
  })

  it('reads on a light ground: its colour is the look\'s smoke, darker than the ground', () => {
    const made = make()
    made.update(1 / 60, 0)
    const cloud = cloudOf(made)
    const shown = [...cloud.motes.values()].filter(mote => mote.alpha > 0)
    expect(shown.length).toBeGreaterThan(50)
    expect(contrast(LOOK.smoke, LOOK.ground)).toBeGreaterThan(2)
    made.dispose()
  })

  it('holds still when less motion is asked for, and moves again when it no longer is', () => {
    const { scene, change } = standInScene({ calm: true })
    const made = make({}, { ...lent, scene })
    made.update(1 / 60, 0)
    expect(made.calm).toBe(true)
    expect(made.rest?.sway).toBe(0)
    const cloud = cloudOf(made)
    const before = JSON.stringify([...cloud.motes.entries()])
    expect([...cloud.motes.values()].some(mote => mote.alpha > 0)).toBe(true)
    for (let i = 1; i <= 120; i++) made.update(1 / 60, i / 60)
    expect(JSON.stringify([...cloud.motes.entries()])).toBe(before)

    change({ calm: false })
    expect(made.calm).toBe(false)
    expect(made.rest?.sway).toBeGreaterThan(0)
    made.update(1 / 60, 3)
    expect(JSON.stringify([...cloud.motes.entries()])).not.toBe(before)
    made.dispose()
  })

  it('held still, is held at the ember: where the frame stands the cigar, its plume goes with it', () => {
    const { scene } = standInScene({ calm: true })
    const made = make({}, { ...lent, scene })
    made.update(1 / 60, 0)
    const cloud = cloudOf(made)
    const before = new Map([...cloud.motes.entries()].filter(([, mote]) => mote.alpha > 0).map(([i, mote]) => [i, { ...mote }]))
    expect(before.size).toBeGreaterThan(50)
    const uploads = cloud.uploads
    // Standing where it stood, nothing is written again.
    made.update(1 / 60, 1 / 60)
    expect(cloud.uploads).toBe(uploads)
    // The frame stands it elsewhere: a resize, a hand carrying it, set down.
    const node = made.node as unknown as Node3D
    node.position.set(7, -3, 2)
    made.update(1 / 60, 2 / 60)
    expect(cloud.uploads).toBe(uploads + 1)
    for (const [i, was] of before) {
      const now = cloud.motes.get(i)!
      expect(now.x - was.x).toBeCloseTo(7, 4)
      expect(now.y - was.y).toBeCloseTo(-3, 4)
      expect(now.z - was.z).toBeCloseTo(2, 4)
      expect(now.alpha).toBe(was.alpha)
    }
    // Its floor went with it: no mote is further under the ember than ever.
    expect(made.smoke.lowestAboveFloor()).toBeGreaterThanOrEqual(0)
    expect(made.smoke.deepestUnderEmber()).toBeLessThanOrEqual(CIGAR_SMOKE.sink + 1e-4)
    // Under the ember where it stands now, never under where it stood.
    const mouthNow = -3 + made.measure.radius * 0.82
    expect(made.smoke.lowest()).toBeGreaterThanOrEqual(mouthNow - CIGAR_SMOKE.sink - 1e-4)
    made.dispose()
  })

  it('held still, is carried and sized about the ember when the cigar is stood at another size', () => {
    const smoke = new CigarSmoke(smokeCapacity('high'))
    smoke.lookAt(LOOK)
    for (let i = 0; i < 300; i++) smoke.step(1 / 60, i / 60, ember, 1, 0)
    smoke.held = true
    expect(smoke.step(1 / 60, 5, ember, 1, 0)).toBe(false)
    const was: { x: number; y: number }[] = []
    smoke.each(1, (i, mote) => { was[i] = { x: mote.x, y: mote.y } })
    // Stood half the size, somewhere else.
    const there = { x: 10, y: 4, z: 0 }
    expect(smoke.step(1 / 60, 6, there, 0.5, 0)).toBe(true)
    smoke.each(0.5, (i, mote) => {
      expect(mote.x).toBeCloseTo(there.x + was[i]!.x * 0.5, 4)
      expect(mote.y).toBeCloseTo(there.y + was[i]!.y * 0.5, 4)
    })
    expect(smoke.lowestAboveFloor()).toBeGreaterThanOrEqual(0)
    expect(smoke.deepestUnderEmber()).toBeLessThanOrEqual(CIGAR_SMOKE.sink * 0.5 + 1e-4)
    expect(smoke.lowest()).toBeGreaterThanOrEqual(there.y - CIGAR_SMOKE.sink * 0.5 - 1e-4)
    // Let go, it burns on from where it is.
    smoke.held = false
    expect(smoke.step(1 / 60, 7, there, 0.5, 0)).toBe(true)
  })

  it('holds a whole plume when calm: it burns as long as smoke lives before it holds', () => {
    expect(CIGAR_WARM_STEPS / 60).toBeGreaterThanOrEqual(CIGAR_SMOKE.life * 1.25)
    const farthest = (calm: boolean): number => {
      const { scene } = standInScene({ calm })
      const made = make({}, { ...lent, scene })
      made.update(1 / 60, 0)
      let most = -Infinity
      made.smoke.each(1, (_, mote) => { if (mote.alpha > 0.01) most = Math.max(most, mote.x) })
      made.dispose()
      return most
    }
    // Held, it reaches as far as the plume of a cigar left to burn on.
    const held = farthest(true)
    expect(held).toBeGreaterThan(CIGAR_SMOKE.draft * CIGAR_SMOKE.life * 0.75)
    expect(held).toBeCloseTo(farthest(false), 0)
  })

  it('carries its smoke as far across the world whatever size the cigar is stood at', () => {
    // A cigar stood full size smokes at its own pace; one stood small has the
    // draft quickened, never past its most.
    expect(reachOf(1)).toBe(1)
    expect(reachOf(0.48)).toBeGreaterThan(1.5)
    expect(reachOf(0.01)).toBe(CIGAR_SMOKE.reachMost)
    for (const unit of [1, 0.6, 0.45, 0.36]) {
      const smoke = new CigarSmoke(smokeCapacity('high'))
      smoke.lookAt(LOOK)
      for (let i = 0; i < CIGAR_WARM_STEPS; i++) smoke.step(1 / 60, i / 60, ember, unit, 0)
      let most = -Infinity
      smoke.each(unit, (_, mote) => { if (mote.alpha > 0.01) most = Math.max(most, mote.x) })
      // Across the world, as far as the header runs beside it (the stand-in
      // for its span), or as far as the cigar's own pace takes it.
      const reach = CIGAR_SMOKE.draft * CIGAR_SMOKE.life * unit * reachOf(unit)
      expect(reach, String(unit)).toBeGreaterThanOrEqual(Math.min(CIGAR_SMOKE.reachWorld, CIGAR_SMOKE.draft * CIGAR_SMOKE.life * unit * CIGAR_SMOKE.reachMost) - 1e-9)
      expect(most, String(unit)).toBeGreaterThan(reach * 0.75)
      if (unit < 1) expect(most, String(unit)).toBeGreaterThan(CIGAR_SMOKE.reachWorld * 0.75)
      // More leaves the ember, so the line is as dense, and there is room for it all.
      expect(smoke.alive, String(unit)).toBeLessThan(smoke.capacity)
      expect(smoke.lowestAboveFloor()).toBeGreaterThanOrEqual(0)
      expect(smoke.deepestUnderEmber()).toBeLessThanOrEqual(CIGAR_SMOKE.sink * unit + 1e-6)
    }
  })
})

// ── its colours ───────────────────────────────────────────────────────

describe('beside the header, on its shadow', () => {
  /** The rest the leaf lies in, which the cigar steps along the world's x. */
  const restOf = (made: CigarInstance): Node3D =>
    meshes(made.node).reduce((most, mesh) => (mesh.geometry.arrays.positions.length > most.geometry.arrays.positions.length ? mesh : most)).parent!
  /** The shadow's quads, and the node that lays them under the cigar. */
  const shadowOf = (made: CigarInstance): Mesh3D[] => meshes(made.node).filter(mesh => mesh.material instanceof FlatMaterial)
  /** Made in a scene with a header drawn at `span`, and stepped once. */
  const besideOne = (span?: { x: number; y: number; width: number; height: number }, calm = true): CigarInstance => {
    const { scene } = standInScene({ calm, ...(span ? { headerSpan: span } : {}) } as Partial<DecorScene>)
    const made = make({}, { ...lent, scene })
    made.update(1 / 60, 0)
    return made
  }

  it('casts a contact shadow under itself, made for the vitola it shows, and lets it go', () => {
    const made = besideOne()
    const quads = shadowOf(made)
    expect(quads.length).toBeGreaterThan(0)
    // Behind it, so nothing of the cigar is behind its own shadow.
    const ground = quads[0]!.parent!.parent!
    expect(ground.position.z).toBeLessThan(-radiusAt(made.measure, made.measure.burn))
    // Shown as another vitola, it casts that one's.
    made.set({ vitola: 'churchill' })
    const again = shadowOf(made)
    expect(again.length).toBe(quads.length)
    for (const quad of quads) expect((quad.material as Made).destroyed).toBe(1)
    made.dispose()
    for (const quad of again) {
      expect((quad.material as Made).destroyed).toBe(1)
      expect(quad.geometry.destroyed).toBe(1)
    }
  })

  it('lies in the middle of its room with no header beside it', () => {
    const made = besideOne()
    expect(restOf(made).position.x).toBe(0)
    made.dispose()
    // A header far below it is not beside it.
    const below = besideOne({ x: 20, y: -40, width: 20, height: 5 })
    expect(restOf(below).position.x).toBe(0)
    below.dispose()
  })

  it('lays its lit end an eighth of the header\'s height short of the header, and follows it', () => {
    const half = cigarExtent(cigarMeasure('robusto')).x / 2
    const near = besideOne({ x: half + 8, y: 0, width: 20, height: 5 })
    const nearer = besideOne({ x: half + 6, y: 0, width: 20, height: 5 })
    const a = restOf(near).position.x, b = restOf(nearer).position.x
    // Its room's right edge is at `half`; the header's left at half - 2, then
    // half - 4: the lit end follows it exactly, two units left.
    expect(a - b).toBeCloseTo(2, 9)
    // And it lies short of the header by the air asked for.
    const foot = (made: CigarInstance): number => {
      const tilt = 0.05
      const r = radiusAt(made.measure, made.measure.burn) * 1.06 * Math.sin(tilt)
      return restOf(made).position.x + made.measure.end * Math.cos(tilt) + r
    }
    expect(foot(near)).toBeCloseTo(half - 2 - CIGAR_BESIDE.air * 5, 9)
    near.dispose()
    nearer.dispose()
  })

  it('never lays its lit end past its own room, however far off the header is drawn', () => {
    const half = cigarExtent(cigarMeasure('robusto')).x / 2
    const far = besideOne({ x: half + 13, y: 0, width: 20, height: 5 })
    const further = besideOne({ x: half + 14, y: 0, width: 20, height: 5 })
    expect(restOf(far).position.x).toBeCloseTo(restOf(further).position.x, 9)
    far.dispose()
    further.dispose()
  })

  it('lies in the middle of its room while it is carried, and its shadow under it wherever it lies', () => {
    const half = cigarExtent(cigarMeasure('robusto')).x / 2
    const made = besideOne({ x: half + 6, y: 0, width: 20, height: 5 })
    const rest = restOf(made)
    expect(rest.position.x).toBeLessThan(0)
    const ground = shadowOf(made)[0]!.parent!.parent!
    expect(ground.position.x).toBeCloseTo(rest.position.x, 9)
    made.carried?.(true)
    made.update(1 / 60, 1 / 60)
    expect(rest.position.x).toBe(0)
    expect(ground.position.x).toBeCloseTo(0, 9)
    made.carried?.(false)
    made.update(1 / 60, 2 / 60)
    expect(rest.position.x).toBeLessThan(0)
    made.dispose()
  })

  it('eases toward the header as it moves, never jumps, unless less motion is asked for', () => {
    const half = cigarExtent(cigarMeasure('robusto')).x / 2
    const { scene, change } = standInScene({ calm: false, headerSpan: { x: half + 8, y: 0, width: 20, height: 5 } } as Partial<DecorScene>)
    const made = make({}, { ...lent, scene })
    made.update(1 / 60, 0)
    const rest = restOf(made)
    const from = rest.position.x
    change({ headerSpan: { x: half + 6, y: 0, width: 20, height: 5 } } as never)
    made.update(1 / 60, 1 / 60)
    expect(rest.position.x).toBeLessThan(from)
    expect(rest.position.x).toBeGreaterThan(from - 2)
    for (let i = 2; i < 240; i++) made.update(1 / 60, i / 60)
    expect(rest.position.x).toBeCloseTo(from - 2, 3)
    made.dispose()
  })

  it('lies beside the header, over its own shadow, in a frame that scales it forty times and turns it', () => {
    // As the stage holds it: in a frame far from the world's middle, drawn
    // forty times its size, swayed about z and pitched about x.
    const scale = 40
    const frame = new Node3D()
    frame.position.set(300, -120, 5)
    frame.scale.set(scale, scale, scale)
    frame.rotation.set(0.1, 0, 0.03)
    const half = cigarExtent(cigarMeasure('robusto')).x / 2
    // The header two units (of the cigar's own) inside its room's right
    // edge, level with it, as tall as five.
    const span = { x: 300 + (half - 2 + 10) * scale, y: -120, width: 20 * scale, height: 5 * scale }
    const { scene } = standInScene({ calm: true, headerSpan: span } as Partial<DecorScene>)
    const made = make({}, { ...lent, scene })
    frame.addChild(made.node as unknown as Node3D)
    made.update(1 / 60, 0)
    const rest = restOf(made)
    // The lit end, all the way round its rim: the furthest right of it lies
    // the air asked for short of the header's left edge, in the world.
    const r = radiusAt(made.measure, made.measure.burn) * 1.06
    let furthest = -Infinity
    for (let i = 0; i < 720; i++) {
      const a = (i / 720) * Math.PI * 2
      furthest = Math.max(furthest, rest.toGlobal({ x: made.measure.end, y: r * Math.cos(a), z: r * Math.sin(a) }).x)
    }
    // (Read at 720 points round the rim: within a thousandth of a world unit.)
    expect(furthest).toBeCloseTo(span.x - span.width / 2 - CIGAR_BESIDE.air * span.height, 3)
    // Its shadow's middle lies straight under the cigar's, in the world.
    const ground = shadowOf(made)[0]!.parent!.parent!
    const under = ground.toGlobal({ x: 0, y: 0, z: 0 }), middle = rest.toGlobal({ x: 0, y: 0, z: 0 })
    expect(under.x).toBeCloseTo(middle.x, 6)
    expect(under.y).toBeCloseTo(middle.y, 6)
    // And behind it, away from the viewer.
    expect(under.z).toBeLessThan(middle.z)
    made.dispose()
  })
})

describe('its colours', () => {
  it('names no colour of its own: every one is the look\'s', () => {
    const colour = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const sources = sourcesHere().filter(path => !path.endsWith('.spec.ts'))
    expect(sources.length).toBeGreaterThan(4)
    for (const path of sources) expect(readFileSync(path, 'utf8'), path).not.toMatch(colour)
  })
})

// ── its bee ───────────────────────────────────────────────────────────

/** The hive's IoC as far as a bee asks of it: the first registration of a
 *  key wins, and `whenReady` waits for a key that is not there yet. */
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

function sourcesHere(): string[] {
  return (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))
}

describe('the cigar\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the word with its role, and brings the cigar only when the registry is asked to', async () => {
    await import('./cigar.drone.js')
    // The registry's own bee may load after this one.
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['cigar'])
    expect(registry.has('cigar')).toBe(true)
    expect(registry.roleOf('cigar')).toBe('beside-header')
    expect(registry.named('cigar')).toBeUndefined()

    const [brought] = await registry.load(['cigar'])
    expect(brought?.name).toBe('cigar')
    expect(brought?.label).toBe(cigarDecor.label)
    expect(decorRole(brought!)).toBe('beside-header')
    expect(registry.named('cigar')).toBe(brought)
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./cigar.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.CigarDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the cigar\'s directory', () => {
  it('has the parts every artifact has, its words among them', () => {
    const names = readdirSync(here)
    for (const part of ['cigar.drone.ts', 'cigar-decor.ts', 'cigar.fixtures.ts', 'cigar.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toContain('words.json')
  })

  it('registers from its bee only, and the bee brings the cigar\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'cigar.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./cigar-decor.js\')')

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

// ── it takes on the experience (D-54) ─────────────────────────────────

describe('it takes on the experience', () => {
  const lights = (made: CigarInstance): PointLight[] => {
    const found: PointLight[] = []
    const walk = (at: Node3D): void => { if (at instanceof PointLight) found.push(at); for (const child of at.children) walk(child) }
    walk(made.node as unknown as Node3D)
    return found
  }
  const burning = (props: Partial<CigarProps> = {}, over: Partial<DecorScene> = {}, held: Record<string, DecorValue[]> = {}) => {
    const stood = standInScene(over)
    for (const [word, values] of Object.entries(held)) stood.scene.draft.set(word, values)
    const made = make(props, { ...lent, scene: stood.scene })
    let at = 0
    const run = (seconds: number): void => { for (const end = at + seconds; at < end; at += 1 / 60) made.update(1 / 60, at) }
    run(0.5)
    return { ...stood, made, run }
  }

  it('changes with each answer without being made again, and holds nothing that was let go, hidden or shown', () => {
    const { scene, made, run } = burning()
    const node = made.node
    const alive = (when: string): void => {
      for (const mesh of meshes(node)) {
        expect(mesh.geometry.destroyed, when).toBe(0)
        expect(mesh.material.destroyed, when).toBe(0)
      }
    }
    const shapes = (): string => meshes(node).filter(mesh => mesh.visible).map(mesh => mesh.geometry.arrays.positions.reduce((sum, n, i) => sum + n * (i % 7), 0).toFixed(3)).join()
    const plain = shapes()
    for (const [word, value] of [['burn', 'canoed'], ['cut', 'v-cut'], ['cut', 'punch'], ['minutes', 120], ['vitola', 'toro']] as const) {
      const before = shapes()
      scene.draft.set(word, [value])
      run(0.1)
      expect(shapes(), `${word} ${value}`).not.toBe(before)
      alive(`${word} ${value}`)
    }
    for (const word of ['burn', 'cut', 'minutes', 'vitola']) { scene.draft.set(word, []); run(0.1); alive(`no ${word}`) }
    expect(shapes()).toBe(plain)
    expect(made.node).toBe(node)
    made.set({ lit: false })
    run(0.1)
    made.set({ lit: true })
    run(0.1)
    alive('lit again')
    made.dispose()
  })

  it('turns no shape again for an answer that is not a shape', () => {
    const { scene, made, run } = burning()
    const held = meshes(made.node).map(mesh => mesh.geometry)
    for (const [word, value] of [['draw', 'loose'], ['strength', 'full'], ['flavour', 'honey'], ['moment', 'rain'], ['rating:draw', 5], ['light', 'took-a-few-passes']] as const) scene.draft.set(word, [value])
    run(1)
    expect(meshes(made.node).map(mesh => mesh.geometry)).toEqual(held)
    made.dispose()
  })

  /** Nothing is painted but on a canvas made for it. */
  const canvases = (): number => vi.mocked(HTMLCanvasElement.prototype.getContext).mock.calls.length

  it('is never held up by an answer: its shapes and its leaf are made over many steps, and put on whole', () => {
    const { scene, made, run } = burning()
    const shown = (): [Geometry3D, Made] => { const [leaf] = meshes(made.node).filter(mesh => mesh.visible && mesh.eventMode === 'static' && mesh.geometry.arrays.positions.length > 9000); return [leaf!.geometry, leaf!.material] }
    const [shape, leaf] = shown()
    // A clock so slow that a step is all there is time for.
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => clock += 1000)
    scene.draft.set('vitola', ['toro'])
    scene.draft.set('wrapper', ['maduro'])
    made.update(1 / 60, 9)
    expect(made.extent, 'its room is said at once').toEqual(cigarExtent(cigarMeasure('toro')))
    expect(shown()).toEqual([shape, leaf])
    let turned = 0, wrapped = 0
    for (let i = 1; i < 2000 && !wrapped; i++) {
      made.update(1 / 60, 9)
      const [now, wears] = shown()
      if (now !== shape && !turned) turned = i
      if (wears !== leaf) wrapped = i
    }
    expect(turned).toBeGreaterThan(3)
    expect(wrapped - turned).toBeGreaterThan(3)
    vi.mocked(performance.now).mockRestore()
    run(1)
    made.dispose()
  })

  it('brought near again soon, wears the finer pictures it had, and going back paints none', () => {
    const { made, run, change } = burning({ smoke: 'up' }, { pixelsPerUnit: 30 } as Partial<DecorScene>)
    const far = canvases()
    change({ pixelsPerUnit: 240 }); run(12)
    const near = canvases()
    expect(near).toBeGreaterThan(far + 4)
    for (let i = 0; i < 3; i++) { change({ pixelsPerUnit: 30 }); run(1); change({ pixelsPerUnit: 240 }); run(1) }
    expect(canvases()).toBe(near)
    // Long since looked at closely, they are let go; what it wears is still the picture it had.
    change({ pixelsPerUnit: 30 }); run(25)
    expect(canvases()).toBe(near)
    change({ pixelsPerUnit: 240 }); run(1)
    expect(canvases()).toBeGreaterThan(near)
    made.dispose()
  })

  it('wears the same picture of ash a little shorter', () => {
    const grain = (burnt: number) => ashGrain(cigarMeasure('robusto', true, burnt))
    expect(grain(0.2)).toEqual(grain(0.24))
  })

  it('standing alone and seen small, moves its smoke every other frame; seen near, every one', () => {
    const steps = vi.spyOn(SmokeVeil.prototype, 'step')
    const { made, run, change } = burning({ smoke: 'up' }, { pixelsPerUnit: 30 } as Partial<DecorScene>)
    const over = (seconds: number): number => { steps.mockClear(); run(seconds); return steps.mock.calls.length }
    expect(over(1)).toBeLessThan(33)
    // As much time passes for it either way.
    expect(steps.mock.calls.reduce((sum, [dt]) => sum + dt, 0)).toBeCloseTo(1, 1)
    change({ pixelsPerUnit: 240 }); run(0.5)
    expect(over(1)).toBeGreaterThan(58)
    made.dispose()
  })

  it('takes one puff for one answer; none for the first reading, for another entry\'s many, or holding still', () => {
    const glow = (made: CigarInstance): number => lights(made)[0]!.intensity
    const { scene, made, run, change } = burning({}, {}, { cut: ['punch'] })
    const resting = glow(made)
    expect(resting).toBeLessThan(5)
    scene.draft.set('cut', ['straight'])
    run(0.05)
    expect(glow(made)).toBeGreaterThan(resting + 3)
    run(4)
    expect(glow(made)).toBeLessThan(resting + 1)
    // The same answer said again is not news, nor is a word it does not know.
    scene.draft.set('cut', ['straight'])
    scene.draft.set('pairing', ['rum'])
    run(0.05)
    expect(glow(made)).toBeLessThan(resting + 1)
    // Another entry: many at once, and it simply is that cigar.
    for (const [word, value] of [['burn', 'even'], ['cut', 'v-cut'], ['flavour', 'honey'], ['moment', 'rain'], ['minutes', 90]] as const) scene.draft.set(word, [value])
    run(0.05)
    expect(glow(made)).toBeLessThan(resting + 1)
    expect(made.smoke.alive).toBeGreaterThan(100)
    change({ calm: true })
    scene.draft.set('cut', ['pierce'])
    run(0.05)
    expect(glow(made)).toBeLessThan(resting + 1)
    made.dispose()
  })

  it('eases its smoke there over about a second, and leaves in the tints of the families told', () => {
    const { scene, made, run } = burning()
    const tints = (): Set<number> => new Set([...cloudOf(made).motes.values()].filter(mote => mote.alpha > 0).map(mote => mote.colour))
    expect(tints().size).toBe(1)
    const plain = [...tints()][0]!
    scene.draft.set('flavour', ['berry', 'mint'])
    run(0.1)
    expect(tints().has(plain)).toBe(false)
    const early = [...tints()].sort()
    run(3)
    expect([...tints()].sort()).not.toEqual(early)
    expect(tints().size).toBe(2)
    scene.draft.set('flavour', [])
    run(4)
    expect([...tints()]).toEqual([plain])
    made.dispose()
  })

  it('keeps the header at 3:1 under its smoke, whatever is told', () => {
    const channels = (n: number): `#${string}` => `#${n.toString(16).padStart(6, '0')}`
    for (const look of [LOOK, lookWith(EVENING_LOOK)]) {
      const { scene, made, run } = burning({}, { look } as Partial<DecorScene>)
      for (const flavour of ['espresso', 'honey', 'butter', 'mint', 'berry']) {
        for (const draw of ['tight', 'loose']) {
          for (const strength of ['mild', 'full']) {
            for (const [word, value] of [['flavour', flavour], ['draw', draw], ['strength', strength]] as const) scene.draft.set(word, [value])
            run(0.05)
            const { much, wide } = made.smoke.told
            for (const mote of cloudOf(made).motes.values()) {
              if (!(mote.alpha > 0.02)) continue
              const laid = smokeLaid(mote.alpha, CIGAR_SMOKE.overlap * much * wide), tint = channels(mote.colour)
              expect(contrast(mix(look.inkLoud, tint, laid), mix(look.ground, tint, laid)), `${flavour} ${draw} ${strength}`).toBeGreaterThanOrEqual(2.98)
            }
          }
        }
      }
      made.dispose()
    }
  })

  it('wears the maker\'s band the entry names, and the house\'s own for the house', async () => {
    const record = await makeCigarRecord({ brand: 'Arturo Fuente', vitola: 'Toro' })
    if (!record.ok) throw new Error(record.refusal.code)
    const stood = standInScene({}, { [record.sig]: record.bytes })
    const made = make({}, { ...lent, scene: stood.scene })
    stood.scene.draft.set('brand', ['Padrón'])
    expect(made.showing.maker).toBe('Padrón')
    // The page's own answer first, the record's where the page says none.
    stood.scene.draft.set('cigar', [record.sig])
    await settle()
    expect(made.showing.maker).toBe('Padrón')
    stood.scene.draft.set('brand', [])
    expect(made.showing.maker).toBe('arturo fuente')
    stood.scene.draft.set('cigar', [])
    for (const house of ['Revolución', 'revolucion', 'HYPERCOMB']) {
      stood.scene.draft.set('brand', [house])
      expect(made.showing.maker, house).toBe('')
    }
    made.dispose()
  })

  it('has a light of its own for a moment told, none without, and lets everything go', () => {
    const { scene, made, run, watchers, listeners } = burning()
    expect(lights(made).length).toBe(1)
    scene.draft.set('moment', ['fireside'])
    scene.draft.set('rating:overall', [5])
    scene.draft.set('cut', ['punch'])
    run(2)
    expect(lights(made).length).toBe(2)
    expect(lights(made)[1]!.intensity).toBeGreaterThan(1)
    scene.draft.set('moment', [])
    run(3)
    expect(lights(made)[1]!.intensity).toBeLessThan(0.01)
    scene.draft.set('moment', ['rain'])
    run(1)
    const all = meshes(made.node)
    const glow = all.filter(mesh => mesh.rotation.x !== 0).map(mesh => mesh.material)
    expect(glow.every(material => (material.emissive?.strength ?? 0) > 0)).toBe(true)
    made.dispose()
    for (const mesh of all) {
      expect(mesh.geometry.destroyed).toBe(1)
      expect(mesh.material.destroyed).toBe(1)
    }
    expect(watchers.size + listeners.size).toBe(0)
  })

  describe('at one place of its smoke (the timeline)', () => {
    // A place is told as a share of the whole smoke, which along its timeline is the whole cigar whatever its minutes.
    const END = CIGAR_SMOKES
    const glow = (made: CigarInstance): number => lights(made)[0]!.intensity
    const leafOf = (made: CigarInstance): Geometry3D => meshes(made.node).filter(mesh => mesh.visible && mesh.eventMode === 'static' && mesh.geometry.arrays.positions.length > 9000)[0]!.geometry
    const shapesOf = (made: CigarInstance): Geometry3D[] => meshes(made.node).filter(mesh => mesh.visible).map(mesh => mesh.geometry)
    const place = (scene: DecorScene, t: number | null): void => scene.draft.set(CIGAR_BURNT_WORD, t === null ? [] : [t * END])
    /** How many of the shapes shown are the very ones that were. */
    const same = (now: Geometry3D[], then: Geometry3D[]): number => now.filter((shape, i) => shape === then[i]).length

    it('burns to the place it is told, from the light to its nub: shorter by the share of the smoke, its head and its bands\' places where they were, and back to the whole smoke when the place is given up', () => {
      const { scene, made, run } = burning({}, {}, { minutes: [60] })
      run(3)
      const rest = { ...made.measure }
      expect(rest.burn).toBeCloseTo(cigarMeasure('robusto', true, burntAfter([60])!).burn, 9)
      let last = Infinity
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        place(scene, t); run(1)
        const now = made.measure
        expect(now.head, String(t)).toBe(rest.head)
        expect(now.band, String(t)).toEqual(rest.band)
        expect(now.second, String(t)).toEqual(rest.second)
        expect(now.burn, String(t)).toBeCloseTo(rest.lights + (rest.ends - rest.lights) * t, 9)
        expect(now.burn, String(t)).toBeLessThan(last)
        last = now.burn
        expect(made.extent, String(t)).toEqual(cigarExtent(cigarMeasure('robusto')))
      }
      // The last of the smoke is its nub: the last inch of leaf, far shorter than the whole smoke left it.
      expect(made.measure.burn - made.measure.head).toBeCloseTo(CIGAR_NUB.least, 9)
      expect(made.measure.burn).toBeLessThan(rest.burn - 3)
      place(scene, 0.25); run(1)
      place(scene, null); run(1)
      expect({ ...made.measure }).toEqual(rest)
      made.dispose()
    })

    it('slides its bands off as the burn nears them, and wears them again at a place before that and with the whole smoke: never a band on ash, never one left in the air', () => {
      const { scene, made, run } = burning({}, {}, { minutes: [60] })
      run(3)
      const bands = meshes(made.node).filter(mesh => mesh.rotation.x !== 0)
      expect(bands).toHaveLength(2)
      const worn = (): boolean[] => bands.map(band => band.visible)
      expect(worn()).toEqual([true, true])
      // Wound once on the roll every place of the smoke is seen on.
      place(scene, 0); run(1)
      const shapes = bands.map(band => band.geometry)
      let on = 2
      for (let i = 0; i <= CIGAR_SMOKED_STEPS; i++) {
        place(scene, i / CIGAR_SMOKED_STEPS); run(0.5)
        const now = made.measure, tag = String(i)
        expect(worn(), tag).toEqual([cigarWears(now, now.band.to), cigarWears(now, now.second.to)])
        // One that is worn stands on leaf, the burn well short of it; and it is the very ring it was, where it was.
        for (const [at, band] of bands.entries()) {
          if (!band.visible) continue
          expect(now.burn - [now.band, now.second][at]!.to, tag).toBeGreaterThanOrEqual(CIGAR_BANDS_OFF.near - 1e-9)
          expect(band.geometry, tag).toBe(shapes[at])
        }
        const count = worn().filter(Boolean).length
        expect(count, tag).toBeLessThanOrEqual(on)
        on = count
      }
      expect(worn(), 'at its nub').toEqual([false, false])
      // Back before the burn came near, and back to the whole smoke: worn again.
      place(scene, 0.25); run(0.5)
      expect(worn()).toEqual([true, true])
      place(scene, 1); run(0.5)
      place(scene, null); run(1)
      expect(worn()).toEqual([true, true])
      // Where the entry says when its band came off, it is off from there, however far the burn is.
      scene.draft.set(CIGAR_BANDS_OFF_WORD, [0.25 * END])
      place(scene, 0.125); run(0.5)
      expect(worn()).toEqual([true, true])
      place(scene, 0.25); run(0.5)
      expect(worn()).toEqual([false, false])
      place(scene, null); run(1)
      expect(worn()).toEqual([true, true])
      made.dispose()
    })

    it('is not news: no puff, no flare, however the place moves, and an answer told with it still takes its one puff', () => {
      const { scene, made, run } = burning({}, {}, { minutes: [60] })
      run(3)
      const resting = glow(made)
      let most = 0
      for (const t of [0.5, 0.52, 0.9, 0.1, 0, 1, 0.33, null, 0.6]) {
        place(scene, t)
        for (let i = 0; i < 30; i++) { run(1 / 60); most = Math.max(most, glow(made)) }
      }
      expect(most).toBeLessThan(resting + 1)
      // What is told of the entry is still news.
      scene.draft.set('cut', ['punch'])
      run(0.05)
      expect(glow(made)).toBeGreaterThan(resting + 3)
      made.dispose()
    })

    it('turns its roll once for the whole smoke, and going from place to place turns only its fire and shows as much of the roll as is still leaf there: a place come back to is the shapes it had', () => {
      const { scene, made, run } = burning({}, {}, { minutes: [60] })
      run(3)
      place(scene, 0.5); run(2)
      // The roll is turned once: every place shows the same turned leaf, as far as it is still leaf there.
      const roll = leafOf(made).arrays.positions
      const first = shapesOf(made)
      const seen = new Set<Geometry3D>(first)
      // A thumb dragged up and down the smoke: sixty places a pass.
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i <= 60; i++) {
          place(scene, pass % 2 ? 1 - i / 60 : i / 60); run(2 / 60)
          expect(leafOf(made).arrays.positions, `${pass} ${i}`).toBe(roll)
          for (const shape of shapesOf(made)) { seen.add(shape); expect(shape.destroyed, `${pass} ${i}`).toBe(0) }
        }
      }
      // Next door and back, the very shapes: nothing is turned again (but the two thin strips that are laid along the burn line itself, which follow it).
      place(scene, 0.5); run(1)
      const here = shapesOf(made)
      place(scene, 0.5 + 1 / CIGAR_SMOKED_STEPS); run(1)
      expect(same(shapesOf(made), here)).toBeLessThan(here.length - 2)
      place(scene, 0.5); run(1)
      expect(same(shapesOf(made), here)).toBe(here.length - 2)
      // Places within one step are one shape.
      place(scene, 0.5 + 0.2 / CIGAR_SMOKED_STEPS); run(1)
      expect(same(shapesOf(made), here)).toBe(here.length - 2)
      // No more is kept than a few places' fire: what was let go was destroyed.
      const kept = [...seen].filter(shape => !shape.destroyed).length
      expect(seen.size).toBeGreaterThan(first.length + 20)
      expect(kept).toBeLessThanOrEqual(first.length + 7 * 8)
      // Taken down, it holds none of them.
      made.dispose()
      expect([...seen].filter(shape => !shape.destroyed)).toHaveLength(0)
    })

    it('shows everything else told at that moment as it always does: a burn told changes the line it burns on, the place kept', () => {
      const { scene, made, run } = burning({}, {}, { minutes: [60] })
      run(3)
      place(scene, 0.5); run(2)
      const sums = (): string => meshes(made.node).filter(mesh => mesh.visible).map(mesh => mesh.geometry.arrays.positions.reduce((sum, n, i) => sum + n * (i % 7), 0).toFixed(3)).join()
      const even = sums(), at = made.measure.burn
      scene.draft.set('burn', ['canoed']); run(2)
      expect(sums()).not.toBe(even)
      expect(made.measure.burn).toBe(at)
      scene.draft.set('burn', []); run(2)
      expect(sums()).toBe(even)
      made.dispose()
    })
  })

  it('takes the vitola\'s room however far it has burned, and turns its head to be seen once it is cut', () => {
    const { scene, made } = burning({ smoke: 'up' })
    const room = made.extent
    const yaw = made.rest!.yaw!
    expect(yaw).toBeGreaterThan(0)
    scene.draft.set('minutes', [120])
    expect(made.measure.end - made.measure.head).toBeLessThan(room.x - 2)
    expect(made.extent).toEqual(room)
    scene.draft.set('cut', ['punch'])
    expect(made.rest!.yaw!).toBeLessThan(0)
    // What it shows says which way its smoke goes, so it is made again the same.
    expect(made.showing.smoke).toBe('up')
    made.set({ smoke: 'across' })
    expect(made.showing.smoke).toBeUndefined()
    made.dispose()
  })
})

// ── the leaf it wears ─────────────────────────────────────────────────

describe('the leaf it is told', () => {
  const MB = 1024 * 1024
  /** The set the package ships, every file taken as shipped. */
  const SET: LeafSet = readLeafSet(LEAF_RECORD, name => `sig:${name}`)
  /** What a leaf's three maps take decoded as they are laid small: 512 wide each, 9.7 MB. */
  const HELD_SMALL = 512 * 1594 * 4 * 3
  /** Decoded pictures at hand now: answered and not yet let go, with what they take. */
  const atHand = new Set<LeafPictures>()
  const decoded = (): number => [...atHand].reduce((sum, one) => sum + (one.colour.width * one.colour.height + one.normal.width * one.normal.height + one.surface.width * one.surface.height) * 4, 0)
  /** A leaf's maps as the files hold them, brought down to what is asked, as the page's decoder does. */
  const picturesAt = (ask: LeafPicturesAsk = {}): LeafPictures => {
    const fit = (wide: number, tall: number, most = 0) => (most > 0 && most < wide ? { width: most, height: Math.round(tall * (most / wide)) } : { width: wide, height: tall })
    const one = {
      colour: fit(1024, 3188, ask.colour), normal: fit(512, 1594, ask.maps), surface: fit(512, 1594, ask.maps),
      release: () => { atHand.delete(one) },
    } as unknown as LeafPictures
    atHand.add(one)
    return one
  }
  /** The set's readers, answering at once (or with no pictures): every leaf whose maps were asked for, by its colour's name. */
  const reads = (come = true): string[] => {
    const asked: string[] = []
    atHand.clear()
    vi.spyOn(CIGAR_LEAF_READS, 'set').mockImplementation(async () => SET)
    vi.spyOn(CIGAR_LEAF_READS, 'pictures').mockImplementation(async (leaf, ask) => { asked.push(leaf.colour); return come ? picturesAt(ask) : null })
    vi.spyOn(CIGAR_LEAF_READS, 'skin').mockImplementation(async () => ({ side: 1024, bytes: new Uint8Array(16), pxPerMm: 42.888 }))
    vi.spyOn(CIGAR_LEAF_READS, 'signature').mockImplementation(name => `sig:${name}`)
    return asked
  }
  /** Let what the readers answered arrive: they answer at once, so no clock is waited on. */
  const come = async (): Promise<void> => { for (let i = 0; i < 12; i++) await Promise.resolve() }
  /** A cigar in a scene that tells it `held`, stepped a frame at a time. */
  const told = (held: Record<string, DecorValue[]>, over: Partial<DecorScene> = {}, props: Partial<CigarProps> = { smoke: 'up' }) => {
    const stood = standInScene(over)
    for (const [word, values] of Object.entries(held)) stood.scene.draft.set(word, values)
    const made = make(props, { ...lent, scene: stood.scene })
    let at = 0
    const run = (seconds: number): void => { for (const end = at + seconds - 1e-9; at < end; at += 1 / 60) made.update(1 / 60, at) }
    /** Step, letting what was asked for come, until `done` or `frames` have gone. */
    const until = async (done: () => boolean, frames = 120): Promise<void> => { for (let i = 0; i < frames && !done(); i++) { await come(); run(1 / 60) } }
    return { ...stood, made, run, until }
  }
  /** The roll's own mesh: the third made, after the two bands. */
  const roll = (made: CigarInstance): Mesh3D => meshes(made.node)[2]!
  const isWorn = (made: CigarInstance): boolean => roll(made).material.label.startsWith('journal:leaf:worn')
  /** The meshes wearing a material, the roll's own apart. */
  const over = (made: CigarInstance, material: Made): Mesh3D[] => meshes(made.node).filter(mesh => mesh !== roll(made) && mesh.material === material && mesh.scale.y > 1)

  it('wears none where no wrapper is told: it is painted as before, and asks for nothing', async () => {
    const asked = reads()
    const { made, until } = told({ vitola: ['robusto'], burn: ['even'] })
    await until(() => false, 40)
    expect(asked).toEqual([])
    expect(isWorn(made)).toBe(false)
    expect(CIGAR_LEAF_READS.set).not.toHaveBeenCalled()
    made.dispose()
  })

  it('wears none in a seat, whatever its wrapper: what holds it asked for it painted', async () => {
    const asked = reads()
    const { made, until } = told({ wrapper: ['maduro'] }, { seat: {} as never })
    await until(() => false, 40)
    expect(asked).toEqual([])
    expect(isWorn(made)).toBe(false)
    made.dispose()
  })

  it('is painted until its leaf has come, and stays painted on a device that cannot have it', async () => {
    const asked = reads(false)
    const { made, until } = told({ wrapper: ['maduro'] })
    expect(isWorn(made)).toBe(false)
    const painted = roll(made).material
    await until(() => false, 40)
    expect(asked).toEqual([SET.leaves['maduro']!.colour])
    expect(isWorn(made)).toBe(false)
    expect(roll(made).material).toBe(painted)
    made.dispose()
  })

  it('crosses to its leaf when it comes: the painted one fades over it for 360 ms, then is let go', async () => {
    reads()
    const { made, run, until } = told({ wrapper: ['maduro'], when: [1766500000] })
    // One step, so its smoke is made: from here on it has every mesh it stands with.
    run(1 / 60)
    const painted = roll(made).material, before = meshes(made.node).length
    expect(isWorn(made)).toBe(false)
    await until(() => isWorn(made))
    expect(isWorn(made)).toBe(true)
    // The one it wore lies over the roll and over its last to the burn, blended, a hair proud.
    const fading = over(made, painted)
    expect(fading.length).toBe(2)
    expect(painted.alphaMode).toBe('blend')
    expect(painted.destroyed).toBe(0)
    const alphas: number[] = [painted.alpha]
    for (let i = 0; i < 12; i++) { run(1 / 60); alphas.push(painted.alpha) }
    // It never jumps: each frame a little less of the old one, and still some after 200 ms.
    for (let i = 1; i < alphas.length; i++) {
      expect(alphas[i]!).toBeLessThan(alphas[i - 1]!)
      expect(alphas[i - 1]! - alphas[i]!).toBeLessThan(0.12)
    }
    expect(alphas.at(-1)!).toBeGreaterThan(0.1)
    expect(over(made, painted).length).toBe(2)
    run(0.36 - 12 / 60)
    expect(over(made, painted).length).toBe(0)
    expect(meshes(made.node).length).toBe(before)
    expect(painted.alphaMode).toBe('opaque')
    expect(painted.alpha).toBe(1)
    expect(painted.destroyed).toBe(1)
    expect(isWorn(made)).toBe(true)
    made.dispose()
  })

  it('crosses in 130 ms where less motion is asked for', async () => {
    reads()
    const { made, run, until } = told({ wrapper: ['maduro'] }, { calm: true })
    const painted = roll(made).material
    await until(() => isWorn(made))
    expect(over(made, painted).length).toBeGreaterThan(0)
    run(0.1)
    expect(over(made, painted).length).toBeGreaterThan(0)
    run(0.05)
    expect(over(made, painted).length).toBe(0)
    expect(painted.destroyed).toBe(1)
    made.dispose()
  })

  it('follows a stop that only moves numbers on the leaf already worn: nothing is painted, nothing crossed', async () => {
    const asked = reads()
    const { scene, made, run, until } = told({ wrapper: ['maduro'] })
    await until(() => isWorn(made))
    run(0.5)
    const worn = roll(made).material, tint = worn.baseColor, held = Texture.made.length, count = meshes(made.node).length
    scene.draft.set('wrapper', ['maduro', 'maduro-oily'])
    let moved = 0
    for (let i = 0; i < 40; i++) {
      await come(); run(1 / 60)
      expect(meshes(made.node).length).toBe(count)
      expect(roll(made).material).toBe(worn)
      if (i === 0) moved = worn.baseColor!
    }
    // Its numbers moved on the very next frame, and went on to the stop's own.
    expect(moved).not.toBe(tint)
    expect(worn.baseColor).not.toBe(moved)
    expect(Texture.made.length).toBe(held)
    expect(new Set(asked)).toEqual(new Set([SET.leaves['maduro']!.colour]))
    made.dispose()
  })

  it('shows nothing of the painter\'s on the way to a leaf: what it wears stays until the leaf told has come', async () => {
    reads()
    // Readers that answer when they are told to: a leaf takes a few frames to come.
    let give: (() => void) | null = null
    const slowly = (): void => {
      vi.mocked(CIGAR_LEAF_READS.pictures).mockImplementation((_leaf, ask) => new Promise(done => { give = () => done(picturesAt(ask)) }))
    }
    slowly()
    // The first wrapper told: from the plain cigar straight to the leaf.
    const first = told({ vitola: ['robusto'], burn: ['even'] })
    first.run(0.5)
    const plain = roll(first.made).material
    first.scene.draft.set('wrapper', ['maduro'])
    for (let i = 0; i < 20; i++) { await come(); first.run(1 / 60); expect(roll(first.made).material, `frame ${i}`).toBe(plain) }
    expect(over(first.made, plain).length).toBe(0)
    give!()
    const seen = new Set<Made>([plain])
    for (let i = 0; i < 120 && !isWorn(first.made); i++) { await come(); first.run(1 / 60); seen.add(roll(first.made).material) }
    expect(isWorn(first.made)).toBe(true)
    // Two cigars were ever on the roll: the plain one, and the leaf.
    expect(seen.size).toBe(2)
    expect(over(first.made, plain).length).toBe(2)
    first.run(0.5)

    // Another wrapper told: the leaf worn is not laid another way meanwhile.
    const worn = roll(first.made).material
    first.scene.draft.set('wrapper', ['claro'])
    for (let i = 0; i < 20; i++) { await come(); first.run(1 / 60); expect(roll(first.made).material, `frame ${i}`).toBe(worn) }
    give!()
    const then = new Set<Made>([worn])
    for (let i = 0; i < 120 && then.size < 2; i++) { await come(); first.run(1 / 60); then.add(roll(first.made).material) }
    first.run(0.6)
    then.add(roll(first.made).material)
    expect(then.size).toBe(2)
    expect(isWorn(first.made)).toBe(true)
    first.made.dispose()
  })

  it('does not wait for a leaf that is long in coming, or that is not to be had: the painter draws it', async () => {
    reads()
    vi.mocked(CIGAR_LEAF_READS.pictures).mockImplementation(() => new Promise(() => {}))
    const late = told({ vitola: ['robusto'] })
    late.run(0.5)
    const plain = roll(late.made).material
    late.scene.draft.set('wrapper', ['maduro'])
    for (let i = 0; i < 30; i++) { await come(); late.run(1 / 60) }
    expect(roll(late.made).material).toBe(plain)
    for (let i = 0; i < 120 && roll(late.made).material === plain; i++) { await come(); late.run(1 / 60) }
    // A second and a half on, the painter's cigar of that shade.
    expect(roll(late.made).material).not.toBe(plain)
    expect(isWorn(late.made)).toBe(false)
    late.made.dispose()

    // One that is not to be had is known at once: nothing is waited for.
    reads(false)
    const none = told({ vitola: ['robusto'] })
    none.run(0.5)
    const bare = roll(none.made).material
    none.scene.draft.set('wrapper', ['maduro'])
    for (let i = 0; i < 12 && roll(none.made).material === bare; i++) { await come(); none.run(1 / 60) }
    expect(roll(none.made).material).not.toBe(bare)
    expect(isWorn(none.made)).toBe(false)
    none.made.dispose()
  })

  it('made with a wrapper told, it wears the painter\'s at once: it is never bare while its leaf comes', async () => {
    reads()
    vi.mocked(CIGAR_LEAF_READS.pictures).mockImplementation(() => new Promise(() => {}))
    const { made } = told({ wrapper: ['maduro'] })
    expect(roll(made).material.label.startsWith('journal:leaf:worn')).toBe(false)
    expect(roll(made).material).toBeTruthy()
    made.dispose()
  })

  /** A cigar on a renderer where handing a picture to the GPU takes six
   *  milliseconds, as on a slow phone: every picture handed over, with its frame. */
  const onSlowGpu = (held: Record<string, DecorValue[]>) => {
    const put: { frame: number; source: unknown }[] = []
    let frame = 0, clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    const renderer = { texture: { initSource: (source: unknown) => { clock += 6; put.push({ frame, source }) } } }
    const stood = standInScene({ tier: 'mid' })
    for (const [word, values] of Object.entries(held)) stood.scene.draft.set(word, values)
    const made = make({ smoke: 'up' }, { ...lent, renderer, scene: stood.scene } as unknown as DecorContext)
    const step = async (): Promise<void> => { await come(); frame++; clock += 1000 / 60; made.update(1 / 60, frame / 60) }
    const textureOf = (source: unknown): Texture => Texture.made.find(one => one.source === source)!
    return { ...stood, made, put, step, textureOf, done: () => { made.dispose(); vi.mocked(performance.now).mockRestore() } }
  }

  it('hands a new leaf\'s three cards to the GPU in three frames, never all in the frame that first draws it', async () => {
    reads()
    const { scene, made, put, step, done } = onSlowGpu({ vitola: ['robusto'] })
    for (let i = 0; i < 30; i++) await step()
    put.length = 0
    scene.draft.set('wrapper', ['maduro'])
    for (let i = 0; i < 240 && !isWorn(made); i++) await step()
    expect(isWorn(made)).toBe(true)
    // Its colour, its normal and its surface: three, each in a frame of its own, each before it is worn.
    expect(put).toHaveLength(3)
    expect(new Set(put.map(one => one.frame)).size).toBe(3)
    expect(new Set(put.map(one => one.source)).size).toBe(3)
    const worn = roll(made).material
    expect(put.map(one => one.source)).toContain((worn.options['baseColorTexture'] as Texture).source)
    expect(put.map(one => one.source)).toContain((worn.options['normalTexture'] as Texture).source)
    done()
  })

  it('a leaf left half laid lets go the cards it had already put up', async () => {
    reads()
    const { scene, made, put, step, textureOf, done } = onSlowGpu({ vitola: ['robusto'] })
    for (let i = 0; i < 30; i++) await step()
    put.length = 0
    scene.draft.set('wrapper', ['maduro'])
    // Until its first card is up, and no further.
    for (let i = 0; i < 240 && !put.length; i++) await step()
    expect(put).toHaveLength(1)
    expect(isWorn(made)).toBe(false)
    const early = textureOf(put[0]!.source)
    expect(early.destroyed).toBe(0)
    // Told another shape meanwhile: the leaf half laid is of a roll it no longer is.
    scene.draft.set('vitola', ['churchill'])
    for (let i = 0; i < 480 && !isWorn(made); i++) await step()
    expect(isWorn(made)).toBe(true)
    expect(early.destroyed).toBe(1)
    // What it wears now is not that card: three more went up for the roll it is.
    expect(roll(made).material.options['baseColorTexture']).not.toBe(early)
    expect(put.length).toBe(4)
    done()
  })

  it('never puts one stop\'s numbers on another stop\'s maps: a leaf with maps of its own keeps its numbers until it is crossed from', async () => {
    reads()
    // Either way along the ruler: from the stop with its own maps to one that is its answer's maps
    // in other numbers, and back. (The oily stop: a tint under one shows in the stand-in's colour.)
    for (const [from, to] of [['maduro-rustic', 'maduro-oily'], ['maduro-oily', 'maduro-rustic']] as const) {
      const { scene, made, run, until } = told({ wrapper: ['maduro', from] })
      await until(() => isWorn(made))
      run(0.6)
      const worn = roll(made).material, tint = worn.baseColor
      scene.draft.set('wrapper', ['maduro', to])
      // Until the other's maps have come, and all the while it is crossed from, it is the colour it was.
      for (let i = 0; i < 90 && roll(made).material === worn; i++) {
        await come(); run(1 / 60)
        expect(worn.baseColor, `${from} to ${to}, frame ${i}`).toBe(tint)
      }
      const next = roll(made).material
      expect(next, `${from} to ${to}`).not.toBe(worn)
      // The leaf it crosses to has its own numbers from its first frame: it does not ease in from the other's.
      const first = next.baseColor
      expect(over(made, worn).length).toBe(2)
      run(0.2)
      expect(worn.baseColor, `${from} to ${to}, crossing`).toBe(tint)
      expect(next.baseColor, `${from} to ${to}, crossing`).toBe(first)
      made.dispose()
    }
  })

  it('asks for a stop\'s own maps once the telling has rested, and for another wrapper\'s at once', async () => {
    const asked = reads()
    const { scene, made, run, until } = told({ wrapper: ['maduro'] })
    await until(() => isWorn(made))
    run(0.5)
    const rustic = SET.leaves['maduro-rustic']!.colour, worn = roll(made).material
    scene.draft.set('wrapper', ['maduro', 'maduro-rustic'])
    run(0.15)
    expect(asked).not.toContain(rustic)
    // A thumb that moves on before it rests asks for nothing.
    scene.draft.set('wrapper', ['maduro', 'maduro-oily'])
    run(0.15)
    scene.draft.set('wrapper', ['maduro', 'maduro-rustic'])
    run(0.15)
    expect(asked).not.toContain(rustic)
    run(0.15)
    expect(asked).toContain(rustic)
    await until(() => roll(made).material !== worn)
    expect(isWorn(made)).toBe(true)
    expect(over(made, worn).length).toBe(2)
    run(0.4)
    expect(worn.destroyed).toBe(1)
    scene.draft.set('wrapper', ['oscuro'])
    run(1 / 60)
    expect(asked).toContain(SET.leaves['oscuro']!.colour)
    made.dispose()
  })

  it('goes back to the painted cigar, crossing, when its wrapper is no longer told', async () => {
    reads()
    const { scene, made, run, until } = told({ wrapper: ['maduro'] })
    await until(() => isWorn(made))
    run(0.5)
    const worn = roll(made).material
    scene.draft.set('wrapper', [])
    await until(() => !isWorn(made))
    expect(isWorn(made)).toBe(false)
    expect(over(made, worn).length).toBe(2)
    run(0.4)
    expect(worn.destroyed).toBe(1)
    made.dispose()
  })

  it('lies the same for the same entry on every opening, and otherwise for another entry', async () => {
    reads()
    const shape = async (when: number): Promise<number[]> => {
      const { made, until } = told({ wrapper: ['maduro'], when: [when] })
      await until(() => isWorn(made))
      const positions = [...(roll(made).geometry.arrays.positions as Float32Array)]
      made.dispose()
      return positions
    }
    const [first, again, other] = [await shape(1766500000), await shape(1766500000), await shape(1766586400)]
    // The roll's own step winds along the lap its leaf draws: the entry's.
    expect(again).toEqual(first)
    expect(other).not.toEqual(first)
    expect(other.length).toBe(first.length)
  })

  it('holds no more than it is given: 16 MB seen small on any tier, its leaf 8.4 MB of them at most', async () => {
    reads()
    for (const [tier, vitola] of [['low', 'churchill'], ['mid', 'robusto'], ['mid', 'churchill'], ['high', 'churchill']] as const) {
      // Every picture it can wear seen small: its leaf, both bands and their gilt, its ash and its fire.
      const { made, run, until } = told({ vitola: [vitola], wrapper: ['maduro'], 'rating:overall': [5] }, { tier })
      await until(() => isWorn(made))
      // While it is laid its three decoded maps are at hand, no wider than it lays them, and counted.
      expect(decoded(), `${tier} ${vitola}`).toBe(HELD_SMALL)
      const laying = made.bytes
      run(LEAF_HELD + 0.6)
      expect(isWorn(made), `${tier} ${vitola}`).toBe(true)
      // Laid, they are let go: nothing decoded is held, and it holds what it is given.
      expect(decoded(), `${tier} ${vitola}`).toBe(0)
      expect(atHand.size, `${tier} ${vitola}`).toBe(0)
      expect(made.bytes / MB, `${tier} ${vitola}`).toBeLessThanOrEqual(16)
      // The most it took meanwhile, for a second: those maps, and the painted
      // leaf it was crossing from (5 MB at the most), over what it holds.
      expect(laying, `${tier} ${vitola}`).toBeLessThanOrEqual(made.bytes + HELD_SMALL + 5 * MB)
      made.dispose()
      expect(atHand.size, `${tier} ${vitola} gone`).toBe(0)
    }
    // What the leaf itself adds to the painted cigar: its three maps at 512 in place of the painted two.
    const plain = told({ vitola: ['churchill'] }, { tier: 'mid' })
    plain.run(0.2)
    const worn = told({ vitola: ['churchill'], wrapper: ['maduro'] }, { tier: 'mid' })
    await worn.until(() => isWorn(worn.made))
    worn.run(LEAF_HELD + 0.6)
    expect((worn.made.bytes - plain.made.bytes) / MB).toBeLessThanOrEqual(8.4)
    expect(worn.made.bytes).toBeGreaterThan(plain.made.bytes)
    plain.made.dispose()
    worn.made.dispose()
  }, 300_000)

  it('is seen from far with no grain: nothing is asked for where a texel is no larger than a pixel', async () => {
    reads()
    for (const tier of ['mid', 'high'] as const) {
      // 512 texels round a roll of some six centimetres: about 82 a centimetre.
      const { made, run, until, change } = told({ wrapper: ['maduro'] }, { tier, pixelsPerUnit: 40 })
      await until(() => isWorn(made))
      run(1)
      change({ pixelsPerUnit: 70 })
      await until(() => false, 60)
      expect(CIGAR_LEAF_READS.skin, tier).not.toHaveBeenCalled()
      made.dispose()
    }
  })

  it('near on a middling device keeps its one size of leaf and takes the grain at half its size; the grain goes when it steps back', async () => {
    reads()
    const { made, run, until, change } = told({ wrapper: ['maduro'], vitola: ['churchill'], 'rating:overall': [5] }, { tier: 'mid', pixelsPerUnit: 40 })
    await until(() => isWorn(made))
    run(LEAF_HELD + 1)
    const worn = roll(made).material, far = made.bytes
    // Near enough for the grain, not for its finer pictures: the close-up on an ordinary screen.
    change({ pixelsPerUnit: 100 })
    await until(() => made.bytes !== far, 60)
    expect(roll(made).material).toBe(worn)
    expect(CIGAR_LEAF_READS.skin).toHaveBeenCalledTimes(1)
    // The tile on the roll, and the bytes it was made from: both are held, and both counted.
    expect(made.bytes - far).toBe(pictureBytes(512, 512) + 512 * 512 * 4)
    expect(made.bytes / MB).toBeLessThanOrEqual(16)
    // The leaf's own maps were not decoded again for it.
    expect(atHand.size).toBe(0)
    run(0.5)
    expect(roll(made).material).toBe(worn)
    change({ pixelsPerUnit: 40 })
    await until(() => made.bytes === far, 60)
    expect(made.bytes).toBe(far)
    made.dispose()
  })

  it('no grain on a small device, however near', async () => {
    reads()
    const { made, until, change } = told({ wrapper: ['maduro'] }, { tier: 'low', pixelsPerUnit: 40 })
    await until(() => isWorn(made))
    change({ pixelsPerUnit: 400 })
    await until(() => false, 90)
    expect(CIGAR_LEAF_READS.skin).not.toHaveBeenCalled()
    made.dispose()
  })

  it('near and still, where there is room, its colour is laid twice as fine with the grain over it; both go when it steps back', async () => {
    reads()
    const { made, run, until, change } = told({ wrapper: ['maduro'], vitola: ['churchill'] }, { tier: 'high', pixelsPerUnit: 40 })
    await until(() => isWorn(made))
    // Seen small its maps are decoded small, though this device lays them finer near.
    expect(decoded()).toBe(HELD_SMALL)
    run(LEAF_HELD + 1)
    expect(decoded()).toBe(0)
    const small = roll(made).material, far = made.bytes
    change({ pixelsPerUnit: 400 })
    await until(() => roll(made).material !== small)
    // To lay it finer its maps were asked for again, its colour as wide as it is laid now.
    expect(decoded()).toBe((1024 * 3188 + 512 * 1594 * 2) * 4)
    const fine = roll(made).material
    expect(fine.label.startsWith('journal:leaf:worn')).toBe(true)
    // The same leaf, finer: put on, never crossed to, and the small one kept for when it steps back.
    expect(over(made, small).length).toBe(0)
    expect(small.destroyed).toBe(0)
    // Only its colour is laid again, 1024 round and no taller than twice that: its other two maps are the ones it had.
    expect(fine.options['normalTexture']).toBe(small.options['normalTexture'])
    // With it the grain finer than a texel: one tile, whole, asked for once.
    await until(() => made.bytes - far >= pictureBytes(1024, 2048) + pictureBytes(1024, 1024), 60)
    expect(made.bytes - far).toBeGreaterThanOrEqual(pictureBytes(1024, 2048) + pictureBytes(1024, 1024))
    expect(CIGAR_LEAF_READS.skin).toHaveBeenCalledTimes(1)
    run(LEAF_HELD + 0.5)
    // Laid, the decoded maps are let go again.
    expect(decoded()).toBe(0)
    expect(atHand.size).toBe(0)
    const near = made.bytes
    // It steps back: the grain goes at once, the finer colour with the other finer pictures, twenty seconds on.
    change({ pixelsPerUnit: 40 })
    await until(() => roll(made).material === small)
    run(0.3)
    expect(roll(made).material).toBe(small)
    expect(near - made.bytes).toBeGreaterThanOrEqual(pictureBytes(1024, 1024))
    for (let second = 0; second < 22; second++) made.update(1, 100 + second)
    expect(made.bytes).toBe(far)
    expect(fine.destroyed).toBe(1)
    expect(small.destroyed).toBe(0)
    made.dispose()
  })

  it('at rest it works out no look and writes no numbers as text: a frame with nothing told anew tunes nothing', async () => {
    reads()
    const { made, run, until } = told({ wrapper: ['maduro-oily'], vitola: ['robusto'] }, { tier: 'mid', pixelsPerUnit: 40 })
    await until(() => isWorn(made))
    run(LEAF_HELD + 1.5)
    const worn = roll(made).material as unknown as { tuned?: unknown[] }
    const texts = vi.spyOn(JSON, 'stringify')
    run(1)
    // The numbers a leaf is worn with were written out as text every frame to see whether they had changed.
    const looks = texts.mock.calls.filter(([value]) => !!value && typeof value === 'object' && 'rougher' in (value as object) && 'glint' in (value as object))
    texts.mockRestore()
    expect(looks).toEqual([])
    expect(isWorn(made)).toBe(true)
    expect(roll(made).material).toBe(worn)
    made.dispose()
  })

  it('lets go of every picture it made, with a leaf worn, mid-cross or not', async () => {
    reads()
    for (const wait of [0, 1]) {
      const from = Texture.made.length
      const { made, run, until } = told({ wrapper: ['maduro'], vitola: ['toro'] }, { tier: 'high', pixelsPerUnit: 400 })
      await until(() => isWorn(made))
      run(wait)
      made.dispose()
      made.dispose()
      // All but what the look keeps for every leaf: one texel each for no surface map and no grain.
      const held = Texture.made.slice(from).filter(texture => !texture.destroyed)
      expect(held.length, `after ${wait}s`).toBeLessThanOrEqual(2)
    }
  })
})
