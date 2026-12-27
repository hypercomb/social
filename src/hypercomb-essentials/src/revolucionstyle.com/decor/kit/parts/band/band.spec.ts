// revolucionstyle.com/decor/kit/parts/band/band.spec.ts
//
// THE BAND (W3-R07), as a trait under its own word and as plain parts. It
// conforms to the decoration contract for every fixture, house, second and
// maker's, round and flat; its bee offers the word `band` as a prop and
// brings its code only when it is wanted; its words are in all fourteen
// languages; every colour is the look's; nothing here reaches into an
// artifact. The house's bands paint as the cigar's do, op for op (D-7):
// their op logs, through the recording brush below, are frozen here as the
// numbers they gave on 2026-12-18, when the W3-R07 sheet proved the pictures
// pixel-equal to the cigar's own (cigar-paint.ts) and the same brush gave the
// cigar's painters the same log, but for one spelling (the cigar opens its
// hexagon with lineTo, the kit with moveTo: the same path on a fresh path).
// A maker's band kept round prints the name when it fits, else the initials
// in its cartouche and the name whole along its strip; it says the name
// whole. A flat band flips about its length and never dips below where it
// lay; its shadow softens and fades as it rises. The page forms make the
// bands a page wears, the house's in the cigar's order, the maker's as a
// thing the hand takes up.
//
// What it looks like is proved by stills (the W3-R07 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorRole, type DecorContext } from '../../decor.js'
import { decorTextureCache } from '../../texture-cache.js'
import { BAND_PICK_KEYS } from './band-pick.js'
import { BAND_KEYS, BAND_KINDS, BAND_SCHEMA, BAND_WORD, bandDecor, bandEnglish, bandSaid, makeBand, type BandInstance } from './band-decor.js'
import { HOUSE_BAND_WIDTH, HOUSE_BAND_WORD, HOUSE_NAME, bandWordAt, paintHiveBand, paintSecondBand } from './band-house.js'
import {
  BAND_PRINTS, MAKER_BAND, MAKER_BAND_SHAPE, bandInks, bandPrint, isBandPrint, makerBandArrays, makerInitials, nameFit, paintMakerBand, paintMakerBandWrapped, twoLines,
} from './band-maker.js'
import { BAND_ROOT, houseBandsArt, makerBandElement, makerBandStyle } from './band-page.js'
import * as seam from './band.js'
import { bandFixtures } from './band.fixtures.js'
import WORDS from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const DECOR = resolve(here, '..', '..', '..')
const ARTIFACTS = join(DECOR, 'artifacts')
const BEE_KEY = '@revolucionstyle.com/BandDecorDrone'
vi.setConfig({ testTimeout: 120_000 })

const LOCALES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it'] as const

// ── a brush that writes down what it was asked ────────────────────────

/** Every text printed, in every brush. */
const printed: string[] = []

function brush(width: number, height: number, ops?: string[]): CanvasRenderingContext2D {
  const kept: Record<string | symbol, unknown> = {
    canvas: { width, height },
    // A face's letters are about six tenths of its size wide.
    measureText: (text: string) => ({ width: [...text].length * 0.6 * fontSize(kept['font']) }),
    fillText: (text: string, ...at: number[]) => { printed.push(text); ops?.push(`fillText(${text},${at.map(round).join(',')})`) },
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: (...at: number[]) => gradient(ops, 'linear', at),
    createRadialGradient: (...at: number[]) => gradient(ops, 'radial', at),
    createPattern: () => ({ setTransform() {} }),
  }
  return new Proxy(kept, {
    get: (target, key) => {
      if (key in target) return target[key]
      return (...args: unknown[]) => { ops?.push(`${String(key)}(${args.map(show).join(',')})`) }
    },
    set: (target, key, value) => { ops?.push(`${String(key)}=${show(value)}`); target[key] = value; return true },
  }) as unknown as CanvasRenderingContext2D
}
const fontSize = (font: unknown): number => Number(/([\d.]+)px/.exec(String(font ?? ''))?.[1] ?? 10)
const round = (n: number): string => (Math.round(n * 1000) / 1000).toString()
const show = (value: unknown): string => typeof value === 'number' ? round(value) : typeof value === 'object' && value ? '[obj]' : String(value)
function gradient(ops: string[] | undefined, kind: string, at: number[]): unknown {
  ops?.push(`${kind}(${at.map(round).join(',')})`)
  return { addColorStop: (stop: number, colour: string) => { ops?.push(`stop(${round(stop)},${colour})`) } }
}

/** A short, plain number for a log of operations (FNV-1a, 32 bits). */
function fingerprint(ops: readonly string[]): number {
  let h = 0x811c9dc5
  for (const ch of ops.join('\n')) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0 }
  return h
}

// ── lent libraries that only write down what they were asked ──────────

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
  clone(options: Record<string, unknown> = {}): Made {
    const kept = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined))
    return new (this.constructor as new (options: Record<string, unknown>) => Made)({ ...this.options, ...kept })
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
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, CanvasSource, BufferImageSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, CubeGeometry, CylinderGeometry, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

beforeEach(() => {
  printed.length = 0
  // A band painted in one test is kept for the next: start each from nothing.
  decorTextureCache().clear()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    return kind === '2d' ? brush(this.width, this.height) as never : null
  } as never)
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'ioc')
})

/** How long and how wide the flat piece on a band's body is, from its corners. */
function bodyLong(body: Node3D): number {
  const quad = meshes(body)[0]!.geometry.options as unknown as { positions: Float32Array }
  return Math.abs(quad.positions[3]! - quad.positions[0]!)
}
function bodyWide(body: Node3D): number {
  const quad = meshes(body)[0]!.geometry.options as unknown as { positions: Float32Array }
  return Math.abs(quad.positions[1]! - quad.positions[7]!)
}

function meshes(node: Node3D): Mesh3D[] {
  const out: Mesh3D[] = []
  const walk = (one: Node3D): void => { if (one instanceof Mesh3D) out.push(one); for (const child of one.children) walk(child) }
  walk(node)
  return out
}

// ── the trait ─────────────────────────────────────────────────────────

describe('the band, as a trait', () => {
  it('states what the contract asks: a prop under the word band, its words keyed', () => {
    expect(bandDecor.name).toBe(BAND_WORD)
    expect(BAND_WORD).toBe('band')
    expect(decorRole(bandDecor)).toBe('prop')
    expect(bandDecor.labelKey).toBe(BAND_KEYS.label)
    expect(bandDecor.hintKey).toBe(BAND_KEYS.hint)
    expect(bandDecor.label).toBe(bandEnglish(BAND_KEYS.label))
    expect(Object.keys(BAND_SCHEMA).sort()).toEqual(['flat', 'kind', 'maker'])
    expect(conformDecor(bandDecor, bandFixtures)).toEqual([])
  })

  it('is made, stepped, set to every fixture and back, handled and let go twice, when lent the libraries', () => {
    expect(conformDecor(bandDecor, bandFixtures, { context: lent })).toEqual([])
  }, 240_000)

  it('has a fixture for every kind, kept round and pressed flat', () => {
    for (const kind of BAND_KINDS) for (const flat of [false, true]) {
      expect(bandFixtures.some(f => (f.props?.kind ?? BAND_SCHEMA.kind.default) === kind && !!f.props?.flat === flat), `${kind} ${flat}`).toBe(true)
    }
  })

  it('kept round is a ring of paper printed outside and plain inside; pressed flat, a face and a back', () => {
    const ring = makeBand(lent, { kind: 'house', flat: false, maker: '' }) as BandInstance
    const flat = makeBand(lent, { kind: 'maker', flat: true, maker: 'Somebody' }) as BandInstance
    expect(meshes(ring.node as unknown as Node3D).length).toBeGreaterThanOrEqual(2)
    expect(meshes(flat.node as unknown as Node3D).length).toBeGreaterThanOrEqual(2)
    ring.dispose(); flat.dispose()
  })

  it('turns over when pressed, and back when pressed again, by its one act', () => {
    const band = makeBand(lent, { kind: 'second', flat: false, maker: '' }) as BandInstance
    expect(band.acts?.map(act => act.key)).toEqual([BAND_KEYS.turn])
    expect(band.turned).toBe(false)
    band.tap()
    expect(band.turned).toBe(true)
    band.acts![0]!.run()
    expect(band.turned).toBe(false)
    band.dispose()
    band.dispose()
  })

  it('says whose band it is, the maker\'s name whole where a ring prints only initials', () => {
    const long = makeBand(lent, { kind: 'maker', flat: false, maker: '  Arturo   Fuente Hemingway ' }) as BandInstance
    expect(long.spoken?.title).toBe('Cigar band: Arturo Fuente Hemingway')
    const said = (key: string, params?: Record<string, string | number>) => key === BAND_KEYS.said ? `Anilla: ${params?.['name']}` : key
    expect(bandSaid({ kind: 'maker', maker: 'Padrón' }, said)).toBe('Anilla: Padrón')
    expect(bandSaid({ kind: 'house', maker: '' })).toBe('Cigar band: Hypercomb')
    expect(bandSaid({ kind: 'second', maker: '' })).toBe('Cigar band: Revolución')
    expect(bandSaid({ kind: 'maker', maker: '  ' })).toBe(bandEnglish(BAND_KEYS.label))
    // A scene that has no word for it yet answers the key: English stands.
    expect(bandSaid({ kind: 'maker', maker: 'Oliva' }, key => key)).toBe('Cigar band: Oliva')
    long.dispose()
  })

  it('flat, flips about its length, rising so its edge never dips below where it lay', () => {
    for (const given of [{ kind: 'maker' as const, maker: 'Padrón' }, { kind: 'house' as const, maker: '' }, { kind: 'second' as const, maker: '' }]) {
      const band = makeBand(lent, { ...given, flat: true }) as BandInstance
      const lifter = (band.node as unknown as Node3D).children[0]!
      const body = lifter.children[0]!.children[0]!
      const reach = given.kind === 'maker' ? MAKER_BAND_SHAPE.crestY * (bodyLong(body) / MAKER_BAND.long) : bodyWide(body) / 2
      band.tap()
      let lowest = Infinity, turnedMost = 0
      for (let step = 0; step <= 40; step++) {
        band.update!(1 / 60, step * 0.01)
        expect(body.rotation.y).toBe(0)
        const edge = lifter.position.z - reach * Math.abs(Math.sin(body.rotation.x))
        lowest = Math.min(lowest, edge)
        turnedMost = Math.max(turnedMost, body.rotation.x)
      }
      expect(turnedMost, given.kind).toBeCloseTo(Math.PI)
      expect(lowest, given.kind).toBeGreaterThanOrEqual(-1e-9)
      band.dispose()
    }
  })

  it('throws a tight shadow lying down and a soft, fainter one held up, crossfaded by its height', () => {
    const band = makeBand(lent, { kind: 'maker', flat: true, maker: 'Padrón' }) as BandInstance
    const ground = (band.node as unknown as Node3D).children[1]!
    const sets = ground.children
    expect(sets.length).toBe(4)
    const weight = (set: Node3D): number => set.visible ? Math.max(...meshes(set).map(one => one.material.alpha)) : 0
    const [nearStrip, farStrip] = [sets[0]!, sets[1]!]
    expect(weight(nearStrip)).toBeGreaterThan(0)
    expect(weight(farStrip)).toBe(0)
    band.carried(true)
    band.update!(1 / 60, 5)
    expect(weight(nearStrip)).toBe(0)
    expect(weight(farStrip)).toBeGreaterThan(0)
    band.hovered(false)
    band.carried(false)
    band.update!(1 / 60, 10)
    expect(weight(nearStrip)).toBeGreaterThan(0)
    expect(weight(farStrip)).toBe(0)
    band.dispose()
  })

  it('prints the maker it is given, kept round and pressed flat, and nothing when given none', () => {
    const round = makeBand(lent, { kind: 'maker', flat: false, maker: 'Casa' }) as BandInstance
    expect(printed).toContain('CASA')
    printed.length = 0
    round.set({ maker: 'Casa Nueva Grande' })
    expect(printed).toContain('CN')
    round.set({ flat: true })
    expect(printed.join(' ')).toContain('CASA NUEVA GRANDE')
    round.dispose()
    printed.length = 0
    decorTextureCache().clear()
    const blank = makeBand(lent, { kind: 'maker', flat: true, maker: '   ' }) as BandInstance
    expect(printed.filter(text => text.trim())).toEqual([])
    blank.dispose()
  })
})

// ── the house's bands (D-7) ───────────────────────────────────────────

describe('the house\'s bands', () => {
  // The hive band and the second band as the cigar wears them, op for op,
  // FROZEN: the op logs' numbers on 2026-12-18, when the W3-R07 sheet proved
  // the pictures pixel-equal to the cigar's own (cigar-paint.ts) and the same
  // brush gave the cigar's painters the same logs. At two sizes (the picture
  // scales with its size) and with another word (`bandWordAt` sets it). A
  // change to either painter changes the cigar's band (D-7: the label's
  // artwork, not the journal's to change); if it is ruled, the numbers here
  // are taken again and the change is judged in stills beside the cigar.
  const HIVE_1024 = 378635613
  const HIVE_768 = 2459501320
  const HIVE_512_OTRA = 674759966
  const SECOND_1024 = 155485259
  const SECOND_768 = 2082438015

  it('paints the hive band with the house word, letter by letter, above and below its hexagon', () => {
    printed.length = 0
    paintHiveBand(brush(1024, 304), 1024, 304)
    expect(printed.join('')).toBe(HOUSE_BAND_WORD.repeat(printed.length / HOUSE_BAND_WORD.length))
    expect(printed.length / HOUSE_BAND_WORD.length).toBeGreaterThanOrEqual(2)
  })

  it('paints the second band with the house\'s name, repeated round it', () => {
    printed.length = 0
    paintSecondBand(brush(1024, 102), 1024, 102)
    expect(HOUSE_NAME).toBe('REVOLUCIÓN')
    expect(printed.filter(text => text === HOUSE_NAME).length).toBeGreaterThanOrEqual(2)
  })

  it('paints, op for op, what it painted when it was proved the cigar\'s (D-7)', () => {
    expect(paintedFingerprint((ctx, W, H) => paintHiveBand(ctx, W, H), 1024, 304)).toBe(HIVE_1024)
    expect(paintedFingerprint((ctx, W, H) => paintHiveBand(ctx, W, H, HOUSE_BAND_WORD), 768, 228)).toBe(HIVE_768)
    expect(paintedFingerprint((ctx, W, H) => paintHiveBand(ctx, W, H, 'OTRA'), 512, 152)).toBe(HIVE_512_OTRA)
    expect(paintedFingerprint((ctx, W, H) => paintSecondBand(ctx, W, H), 1024, 102)).toBe(SECOND_1024)
    expect(paintedFingerprint((ctx, W, H) => paintSecondBand(ctx, W, H), 768, 77)).toBe(SECOND_768)
    // Another word is another picture.
    expect(paintedFingerprint((ctx, W, H) => paintHiveBand(ctx, W, H, 'OTRA'), 1024, 304)).not.toBe(HIVE_1024)
  })

  it('sets a word that will not fit smaller, never past the band', () => {
    const short = bandWordAt(brush(1024, 304), 1024, 304, 'HC')
    const long = bandWordAt(brush(1024, 304), 1024, 304, 'HYPERCOMBHYPERC')
    expect(long.size).toBeLessThanOrEqual(short.size)
  })
})

function paintedFingerprint(paint: (ctx: CanvasRenderingContext2D, W: number, H: number) => void, W: number, H: number): number {
  const ops: string[] = []
  paint(brush(W, H, ops), W, H)
  return fingerprint(ops)
}

// ── a maker's band ────────────────────────────────────────────────────

describe('a maker\'s band', () => {
  it('comes in four prints, and a maker always comes out in the same one', () => {
    expect([...BAND_PRINTS]).toEqual(['cream', 'sepia', 'blueBlack', 'forest'])
    for (const maker of ['Casa Nueva', 'casa  nueva', 'CASA-NUEVA']) expect(bandPrint(maker)).toBe(bandPrint('Casa Nueva'))
    for (const print of BAND_PRINTS) {
      expect(isBandPrint(print)).toBe(true)
      expect(Object.values(bandInks(print)).every(ink => typeof ink === 'string' && ink.length > 0)).toBe(true)
    }
    expect(isBandPrint('purple')).toBe(false)
  })

  it('takes the initials of a name\'s first two words, in capitals', () => {
    expect(makerInitials('casa Nueva Grande')).toBe('CN')
    expect(makerInitials('Casa')).toBe('C')
    expect(makerInitials('')).toBe('')
  })

  it('pressed flat, sets a long name on two lines, and squeezes it no further than it must', () => {
    expect(twoLines('one two three four')).toEqual(['one two', 'three four'])
    const fit = nameFit(size => size * 10, 100, 20, 6)
    expect(fit.size).toBeLessThanOrEqual(20)
    expect(fit.squeeze).toBeGreaterThan(0)
    expect(fit.squeeze).toBeLessThanOrEqual(1)
    printed.length = 0
    const short = paintMakerBand(brush(512, 178), 512, 178, 'Casa', 'forest')
    expect(short.lines).toBe(1)
    expect(printed).toContain('CASA')
    printed.length = 0
    const long = paintMakerBand(brush(512, 178), 512, 178, 'Casa Nueva Grande de la Habana', 'forest')
    expect(long.lines).toBe(2)
    expect(new Set(printed)).toEqual(new Set(twoLines('CASA NUEVA GRANDE DE LA HABANA')))
    expect(makerBandArrays().positions.length).toBeGreaterThan(0)
    expect(MAKER_BAND.long / MAKER_BAND.tall).toBeGreaterThan(2)
  })

  it('wrapped round, prints the name when it fits, the initials when it does not', () => {
    const W = 1024, H = 181
    const short = paintMakerBandWrapped(brush(W, H), W, H, 'Casa', 'sepia')
    expect(short.printed).toBe('CASA')
    expect(short.along).toBe('')
    printed.length = 0
    const long = paintMakerBandWrapped(brush(W, H), W, H, 'Casa Nueva Grande de la Habana Vieja', 'sepia')
    expect(long.printed).toBe('CN')
    // Nothing is lost: the name runs whole along the strip on the far side.
    expect(long.along).toBe('CASA NUEVA GRANDE DE LA HABANA VIEJA')
    expect(printed).toContain('CN')
    expect(printed.join(' ')).toContain(long.along.split(' ').slice(0, 2).join(' '))
    const blank = paintMakerBandWrapped(brush(W, H), W, H, '', 'cream')
    expect(blank.printed).toBe('')
    expect(blank.along).toBe('')
  })
})

// ── the page forms ────────────────────────────────────────────────────

describe('the band on a page', () => {
  it('draws the house\'s two bands as a cigar on a page wears them: the Revolución band on the foot side', () => {
    const art = houseBandsArt({ x: 10, top: 0, tall: 40, unit: 20, id: 'spec' })
    expect(art.node.tagName.toLowerCase()).toBe('g')
    expect(art.wide).toBeCloseTo((HOUSE_BAND_WIDTH.hive + HOUSE_BAND_WIDTH.gap + HOUSE_BAND_WIDTH.second) * 20)
    expect(art.node.textContent).toContain(HOUSE_NAME)
    // The roll lies head right, foot left (cigar-shapes.ts cigarMeasure: the
    // second band begins past the first, away from the head).
    const hive = art.node.querySelector('.hc-band-house-hive')!
    const second = art.node.querySelector('.hc-band-house-second')!
    const at = (one: Element, name: string): number => Number(one.getAttribute(name))
    expect(at(second, 'x')).toBe(10)
    expect(at(second, 'x') + at(second, 'width')).toBeLessThan(at(hive, 'x'))
    expect(at(hive, 'x') + at(hive, 'width')).toBeCloseTo(10 + art.wide)
  })

  it('makes a maker\'s band of a strip and a crest, the page\'s words in its cartouche', () => {
    const words = document.createElement('span')
    words.textContent = 'Casa Nueva'
    const band = makerBandElement({ print: 'forest' }, words)
    expect(band.className).toBe(BAND_ROOT)
    expect(band.dataset['print']).toBe('forest')
    expect(band.querySelector(`.${BAND_ROOT}-strip`)?.getAttribute('aria-hidden')).toBe('true')
    expect(band.querySelector(`.${BAND_ROOT}-cartouche`)?.textContent).toBe('Casa Nueva')
    const button = makerBandElement({ print: 'purple' as never, tag: 'button', className: 'pile' })
    expect(button.dataset['print']).toBe('cream')
    expect((button as HTMLButtonElement).type).toBe('button')
    expect(button.className).toBe(`${BAND_ROOT} pile`)
    expect(button.querySelector('div')).toBeNull()
    const style = makerBandStyle()
    for (const print of BAND_PRINTS) expect(style).toContain(`[data-print="${print}"]`)
  })

  it('as a button, is a thing the hand takes up: it rises, settles when pressed, and shows where the keys are', () => {
    const style = makerBandStyle()
    const held = `.${BAND_ROOT}:is(button)`
    expect(style).toContain(`${held}{`)
    expect(style).toMatch(/cursor:pointer/)
    expect(style).toContain(`${held}:is(:hover,:focus-visible){`)
    expect(style).toContain(`${held}:active{`)
    expect(style).toContain(`${held}:focus-visible .${BAND_ROOT}-crest{outline:`)
    // Motion only where it is welcome; the state shows either way.
    expect(style).toMatch(/@media \(prefers-reduced-motion: no-preference\)\{[^}]*transition:/)
    expect(style.replace(/@media[^{]*\{[^}]*\}\}/g, '')).not.toContain('transition')
  })

  it('holds the cartouche\'s words clear of its gilt rings: its ends are curves the words stand inside', () => {
    const style = makerBandStyle()
    const cartouche = /\.hc-band-cartouche\{([^}]*)\}/.exec(style)![1]!
    // Not an ellipse round the words' box (that set its corners on the rings).
    expect(cartouche).not.toMatch(/border-radius:50%/)
    const end = Number(/border-radius:([\d.]+)rem \/ 50%/.exec(cartouche)![1])
    const inset = Number(/padding:[\d.]+rem ([\d.]+)rem/.exec(cartouche)![1])
    const block = Number(/padding:([\d.]+)rem/.exec(cartouche)![1])
    // At the words' corner the end's curve still stands this much of the half-height...
    const stands = Math.sqrt(1 - ((end - inset) / end) ** 2)
    // ...so a block of words seven lines of the name tall (1.25 rem, line 1.25) keeps inside.
    const half = (7 * 1.25 * 1.25) / 2 + block
    expect(half - block).toBeLessThanOrEqual(stands * half)
  })

  it('offers its plain parts through one seam, and not the trait', () => {
    expect(typeof seam.paintHiveBand).toBe('function')
    expect(typeof seam.paintMakerBandWrapped).toBe('function')
    expect(typeof seam.makerBandElement).toBe('function')
    expect((seam as Record<string, unknown>)['bandDecor']).toBeUndefined()
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('its words', () => {
  // The band's own, and the row's that chooses the cigar's own band (band-pick.ts): one fragment.
  const keys: string[] = [...Object.values(BAND_KEYS), ...Object.values(BAND_PICK_KEYS)]

  it('are keyed under journal.band., in all fourteen languages', () => {
    expect(Object.keys(WORDS).sort()).toEqual([...LOCALES].sort())
    for (const key of keys) expect(key.startsWith('journal.band.')).toBe(true)
    for (const locale of LOCALES) {
      const table = (WORDS as Record<string, Record<string, string>>)[locale]!
      expect(Object.keys(table).sort(), locale).toEqual([...keys].sort())
      for (const key of keys) expect(table[key]?.trim(), `${locale} ${key}`).toBeTruthy()
    }
  })

  it('are said in each language, not left in English', () => {
    const en = (WORDS as Record<string, Record<string, string>>)['en']!
    for (const locale of LOCALES.filter(l => l !== 'en')) {
      const table = (WORDS as Record<string, Record<string, string>>)[locale]!
      for (const key of keys) expect(table[key], `${locale} ${key}`).not.toBe(en[key])
    }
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

/** The modules a source loads when it is loaded (type-only imports aside). */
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

/** Every module a source names, loaded now or later. */
function named(source: string): string[] {
  return [...source.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map(m => m[1]!)
}

describe('the band\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  it('offers the word as a prop, and brings the band only when the registry is asked to', async () => {
    await import('./band.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['band'])
    expect(registry.roleOf('band')).toBe('prop')
    expect(registry.named('band')).toBeUndefined()
    const [brought] = await registry.load(['band'])
    expect(brought?.name).toBe('band')
    expect(decorRole(brought!)).toBe('prop')
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./band.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.BandDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the band\'s directory', () => {
  it('registers from its bee only, and the bee brings the band\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'band.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./band-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from an artifact: the artifacts adopt it, never the other way', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
  })
})
