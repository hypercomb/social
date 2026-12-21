// revolucionstyle.com/decor/artifacts/ratings/ratings.spec.ts
//
// THE RATINGS BOARD, AS AN ARTIFACT DIRECTORY (plan 5.1, 9.3, W2-03). It
// states what the contract asks (a role, a schema, a depth, a still,
// fixtures) and conforms; its rows are the default form's rating words, read
// as data; it keeps numbers only, each under its own draft word, and never
// takes the `burn` or `draw` words from the seals; its shapes keep the
// budget; its words are a sound fragment in every locale; its bee offers its
// one word with its role and brings the board only when asked; and nothing
// in the directory reaches into another artifact or holds a colour.
//
// AND IT IS MADE AND PRESSED, with a lent library that only writes down what
// it was asked (as the pen's spec does): a press in the room takes it deeper;
// one press deeper a press on a hole sets that mark, the pegs rising one
// after another, and a press on the mark held takes it back; whoever else
// changes a mark, the pegs follow; every row offers one mark more and one
// less, each ready only while it can be done, and the row a key works is
// lit; under the pointer the pointed hole is ringed in light and the pegs a
// press would move lean toward it; less motion cross-fades a change; drawn
// narrow it takes the tall form, so every cell is at least 2.75rem; it rises
// under the pointer and higher in the hand; it says what every row holds;
// and letting it go twice is safe. What it looks like is proved by stills
// (the W2-03 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type * as P from '@pixi/3d'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorArtifact, type DecorContext, type DecorValue } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { LOOK, MATERIAL_TINT, TIERS, contrast, toNumber } from '../../look/journal-look.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import DEFAULT_FORM from '../../../journal/offer/post-form.json'
import {
  PEG_SHADOW, PREVIEW, RATINGS_REST, RATINGS_REST_DEEP, RATINGS_SCHEMA, RATINGS_WOODS, RIPPLE, makeRatings, ratingsDecor, type RatingsInstance, type RatingsProps,
} from './ratings-decor.js'
import { faceTones, fitWords } from './ratings-face.js'
import {
  RATINGS_DRAFT_PREFIX, RATINGS_WORD, draftValues, isMark, loweredMark, markOf, pressedMark, raisedMark, ratingDraftWord, ratingOfDraftWord, ratingRows,
} from './ratings-marks.js'
import {
  BOARD, HOLE, LIFT, MARKS, MOST_ROWS, PEG, PIPS, RATINGS_FORMS, TOUCH_LEAST, WIDE_FORM_CELL, boardLayout, boardRoom, boardWidth, cellAcross, facePicture, formFor,
  pegFoot, ratingsShapes, rowsFor, triangles,
} from './ratings-shape.js'
import { ratingsFixtures } from './ratings.fixtures.js'
import { RATINGS_KEYS, RATINGS_NAMED_ROWS, lowerKey, markSaid, raiseKey, ratingsEnglish, ratingsWord, rowKey, rowName } from './ratings-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/RatingsDecorDrone'

/** CT10: what one artifact may draw, and hold in pictures. */
const TRIANGLE_BUDGET = 20_000
const TEXTURE_BUDGET = 8 * 1024 * 1024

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

/** The modules a source runs at load; type-only imports are left out. */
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

const named = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words

// ── what it states ────────────────────────────────────────────────────

describe('the ratings board', () => {
  it('states its role, its schema, its depth and its still, and conforms with its fixtures', () => {
    expect(ratingsDecor.name).toBe('ratings')
    expect(ratingsDecor.role).toBe('prop')
    expect(decorRole(ratingsDecor)).toBe('prop')
    expect(Object.keys(ratingsDecor.schema)).toEqual(['wood'])
    expect(decorDefaults(RATINGS_SCHEMA)).toEqual({ wood: 'walnut' })
    expect(ratingsDecor.depth).toBe('ratings')
    expect(ratingsDecor.still).toEqual({ at: 1 })
    expect(ratingsDecor.aspect).toBeUndefined()
    expect(conformDecor(ratingsDecor, ratingsFixtures)).toEqual([])
  })

  it('shows both woods among its fixtures, as it comes first', () => {
    expect(ratingsFixtures[0]!.props).toEqual(decorDefaults(RATINGS_SCHEMA))
    expect([...new Set(ratingsFixtures.map(fixture => fixture.props?.wood))].sort()).toEqual([...RATINGS_WOODS].sort())
    for (const wood of RATINGS_WOODS) expect(Object.keys(MATERIAL_TINT.wood)).toContain(wood)
  })

  it('never sways, and is looked at from in front and above, its far edge tipped away; more face on one press deeper', () => {
    for (const rest of [RATINGS_REST, RATINGS_REST_DEEP]) {
      expect(rest.sway).toBe(0)
      expect(rest.yaw).toBe(0)
      expect(rest.pitch).toBeLessThan(0)
    }
    expect(Math.abs(RATINGS_REST_DEEP.pitch)).toBeLessThan(Math.abs(RATINGS_REST.pitch))
  })

  it('is called and explained by its own keys, in its own English', () => {
    expect(ratingsDecor.labelKey).toBe(RATINGS_KEYS.label)
    expect(ratingsDecor.hintKey).toBe(RATINGS_KEYS.hint)
    expect(ratingsDecor.label).toBe('the ratings board')
    expect(ratingsDecor.hint).toMatch(/^Press a hole/)
  })
})

// ── what it marks, and where ──────────────────────────────────────────

describe('the board\'s marks', () => {
  it('has one row for each rating word the default form offers, in its order: the rows are data', () => {
    expect(ratingRows()).toEqual(DEFAULT_FORM.ratings)
    expect(ratingRows(['overall', 'draw', 'draw', 'Not A Word', 7, ''])).toEqual(['overall', 'draw'])
    expect(ratingRows(Array.from({ length: 20 }, (_, i) => `mark-${i}`))).toHaveLength(MOST_ROWS)
  })

  it('takes neither the burn nor the draw word: each mark is a number under its own draft word', () => {
    expect(RATINGS_WORD).not.toBe('burn')
    expect(RATINGS_WORD).not.toBe('draw')
    expect(ratingDraftWord('burn')).toBe(`${RATINGS_DRAFT_PREFIX}burn`)
    expect(ratingDraftWord('burn')).not.toBe('burn')
    expect(ratingOfDraftWord('rating:draw')).toBe('draw')
    expect(ratingOfDraftWord('draw')).toBeNull()
    expect(ratingOfDraftWord('rating:')).toBeNull()
  })

  it('keeps whole numbers from 1 to 5 only, and nothing for no mark, as the entry does', () => {
    expect([0, 1, 5, 6, 2.5, '3', -1].map(isMark)).toEqual([false, true, true, false, false, false, false])
    expect(markOf([])).toBe(0)
    expect(markOf(['even', 3])).toBe(3)
    expect(markOf([2, 'x', 9])).toBe(2)
    expect(draftValues(4)).toEqual([4])
    expect(draftValues(0)).toEqual([])
    expect(pressedMark(0, 3)).toBe(3)
    expect(pressedMark(3, 3)).toBe(0)
    expect(pressedMark(3, 5)).toBe(5)
    expect(pressedMark(2, 9)).toBe(2)
    expect(raisedMark(5)).toBe(5)
    expect(raisedMark(0)).toBe(1)
    expect(loweredMark(1)).toBe(0)
    expect(loweredMark(0)).toBe(0)
  })
})

// ── its shapes ────────────────────────────────────────────────────────

describe('the board\'s shapes', () => {
  it('keeps within the triangle budget at every tier and in either form, with as many rows as an entry may hold', () => {
    for (const tier of TIERS) {
      for (const form of RATINGS_FORMS) {
        for (const count of [1, 4, MOST_ROWS]) {
          const drawn = triangles(ratingsShapes(count, tier, form), count)
          expect(drawn, `${tier} ${form} ${count}`).toBeLessThanOrEqual(TRIANGLE_BUDGET)
        }
      }
    }
  })

  it('lays five holes in each row inside the panel, clear of the row names, of the next row and of one another, its pips under it', () => {
    for (const form of RATINGS_FORMS) {
      const layout = boardLayout(4, form)
      expect(layout.rows).toBe(4)
      expect(layout.form).toBe(form)
      for (let row = 0; row < layout.rows; row++) {
        const label = layout.label(row), band = layout.band(row)
        for (let column = 0; column < MARKS; column++) {
          const hole = layout.hole(row, column)
          if (form === 'wide') expect(hole.x - HOLE.ring, form).toBeGreaterThan(label.right)
          else expect(hole.y + HOLE.ring, form).toBeLessThan(label.bottom)
          expect(hole.x - HOLE.ring).toBeGreaterThan(layout.panel.left)
          expect(hole.x + HOLE.ring).toBeLessThan(layout.panel.right)
          expect(hole.y - HOLE.ring).toBeGreaterThan(layout.panel.bottom)
          expect(hole.y + HOLE.ring).toBeLessThan(band.top)
          // Its pips lie inside its own row, under its ring.
          expect(hole.y - PIPS.below - PIPS.radius).toBeGreaterThan(band.bottom)
          expect(hole.y - PIPS.below + PIPS.radius).toBeLessThan(hole.y - HOLE.ring)
          if (column) expect(hole.x - layout.hole(row, column - 1).x).toBeCloseTo(BOARD.cell, 9)
        }
        if (row) expect(band.top).toBeCloseTo(layout.band(row - 1).bottom, 9)
      }
    }
    expect(rowsFor(0)).toBe(1)
    expect(rowsFor(40)).toBe(MOST_ROWS)
  })

  it('stands a waiting peg a touch proud of its ring, and raises it well clear of it', () => {
    const headTop = (height: number): number => pegFoot(height) + PEG.length
    // Its dome shows over the ring's lip: a peg waiting to be taken up.
    expect(headTop(0)).toBeGreaterThan(BOARD.thick + HOLE.lip)
    expect(headTop(0) - BOARD.thick).toBeLessThan(0.3)
    expect(headTop(1) - (BOARD.thick + HOLE.lip)).toBeGreaterThan(0.9)
    // A waiting peg stays inside the board below.
    expect(pegFoot(0)).toBeGreaterThan(0)
  })

  it('takes a room that holds a raised peg and the lift it is held at: wide in the wide form, narrower in the tall', () => {
    const wide = boardRoom(4, 'wide'), tall = boardRoom(4, 'tall')
    for (const room of [wide, tall]) {
      expect(room.extent.z).toBeCloseTo(BOARD.thick + PEG.sunk + PEG.raise + LIFT.carried, 9)
      expect(room.centre.z).toBeCloseTo(room.extent.z / 2, 9)
    }
    expect(wide.extent.x).toBeGreaterThan(wide.extent.y)
    expect(tall.extent.x).toBeLessThan(wide.extent.x)
    expect(tall.extent.x).toBeCloseTo(boardWidth('tall'), 9)
  })

  it('takes the tall form where a hole\'s cell drawn wide would be under 2.75rem, and holds a cell of 2.75rem at 375 wide', () => {
    // A phone 375 wide, the board one press deeper in a spot 355 wide.
    expect(formFor(355, 'wide')).toBe('tall')
    expect(formFor(355, 'tall')).toBe('tall')
    expect(cellAcross('wide', 355)).toBeLessThan(TOUCH_LEAST)
    expect(cellAcross('tall', 355)).toBeGreaterThanOrEqual(TOUCH_LEAST)
    // A desk at 1440 wide: wide, and its cells larger still.
    expect(formFor(820, 'tall')).toBe('wide')
    expect(formFor(520, 'wide')).toBe('wide')
    expect(cellAcross('wide', 520)).toBeGreaterThanOrEqual(TOUCH_LEAST)
    // Whatever form it takes, a cell it is pressed in is never under 2.75rem
    // where it can be: every drawn width the wide form keeps gives it that.
    for (let drawn = 100; drawn <= 1600; drawn += 7) {
      const form = formFor(drawn, 'wide')
      if (form === 'wide') expect(cellAcross('wide', drawn)).toBeGreaterThanOrEqual(WIDE_FORM_CELL.keep)
      else expect(cellAcross('tall', drawn)).toBeGreaterThan(cellAcross('wide', drawn))
    }
    // Between its two edges it keeps whichever form it has: no flicker.
    const edge = (WIDE_FORM_CELL.enter + WIDE_FORM_CELL.keep) / 2 * boardWidth('wide') / (BOARD.cell - 0.08)
    expect(formFor(edge, 'wide')).toBe('wide')
    expect(formFor(edge, 'tall')).toBe('tall')
    // Not known how large it is drawn, it stays as it is.
    expect(formFor(0, 'tall')).toBe('tall')
    expect(formFor(Number.NaN, 'wide')).toBe('wide')
  })

  it('cuts its frame from the face picture\'s strip, under the top face', () => {
    for (const form of RATINGS_FORMS) {
      const picture = facePicture(4, form)
      expect(picture.face).toBeGreaterThan(0.75)
      expect(picture.bevel[0]).toBeCloseTo(picture.face, 9)
      expect(picture.side[0]).toBeCloseTo(picture.bevel[1], 9)
      expect(picture.side[1]).toBe(1)
      const { uvs } = ratingsShapes(4, 'low', form).frame
      for (let i = 1; i < uvs.length; i += 2) expect(uvs[i]!).toBeGreaterThanOrEqual(picture.face - 1e-6)
      for (let i = 0; i < uvs.length; i += 2) { expect(uvs[i]!).toBeGreaterThanOrEqual(-1e-6); expect(uvs[i]!).toBeLessThanOrEqual(1 + 1e-6) }
    }
  })

  it('winds every flat face toward where it looks', () => {
    const shapes = ratingsShapes(4, 'high')
    for (const arrays of [shapes.face, shapes.frame, shapes.cell, shapes.focus.plate, shapes.focus.gilt, ratingsShapes(4, 'high', 'tall').focus.gilt, ratingsShapes(4, 'high', 'tall').frame]) {
      const { positions: p, normals: n, indices } = arrays
      for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3]
        const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!
        const wx = p[c]! - p[a]!, wy = p[c + 1]! - p[a + 1]!, wz = p[c + 2]! - p[a + 2]!
        const facing = (uy * wz - uz * wy) * n[a]! + (uz * wx - ux * wz) * n[a + 1]! + (ux * wy - uy * wx) * n[a + 2]!
        expect(facing).toBeGreaterThan(0)
      }
    }
  })
})

// ── its face ──────────────────────────────────────────────────────────

describe('the board\'s face', () => {
  it('inks its words on the pale panel well past what body text needs', () => {
    const tones = faceTones({ frameWood: MATERIAL_TINT.wood.walnut, inkLoud: LOOK.inkLoud, inkPlain: LOOK.inkPlain })
    expect(contrast(tones.inkLoud, tones.panel)).toBeGreaterThanOrEqual(7)
    expect(contrast(tones.inkPlain, tones.panel)).toBeGreaterThanOrEqual(4.5)
    // A step deeper than the pale wood, so lit it reads as the pale wood.
    expect(contrast(tones.panel, MATERIAL_TINT.wood.pale)).toBeGreaterThan(1)
    expect(contrast(tones.panel, MATERIAL_TINT.wood.pale)).toBeLessThan(1.25)
    // A bored hole is a dark hollow, even where its wall is lit.
    expect(contrast(tones.holeLit, tones.panel)).toBeGreaterThan(2.5)
    expect(contrast(tones.holeDeep, tones.panel)).toBeGreaterThan(contrast(tones.holeLit, tones.panel))
    // An engraving's lit lip is only a breath lighter than the maple, so lit it never clips to white.
    expect(contrast(tones.engraveLight, MATERIAL_TINT.wood.pale)).toBeGreaterThan(1)
    expect(contrast(tones.engraveLight, MATERIAL_TINT.wood.pale)).toBeLessThan(1.1)
  })

  it('fits a row\'s name whole: smaller, then over two lines, then narrower; never cut', () => {
    const measure = (line: string, px: number): number => line.length * px * 0.6
    expect(fitWords('Draw', 200, 60, 36, 24, measure)).toEqual({ px: 36, lines: ['Draw'], squeeze: 1 })
    const smaller = fitWords('Construction', 200, 60, 36, 24, measure)
    expect(smaller.px).toBeLessThan(36)
    expect(smaller.lines).toEqual(['Construction'])
    const two = fitWords('Kaum zu lang', 120, 80, 36, 24, measure)
    expect(two.lines).toEqual(['Kaum zu', 'lang'])
    const narrower = fitWords('Verarbeitungsqualität', 220, 30, 36, 24, measure)
    expect(narrower.lines.join('')).toBe('Verarbeitungsqualität')
    expect(narrower.squeeze).toBeLessThan(1)
    expect(measure(narrower.lines[0]!, narrower.px) * narrower.squeeze).toBeLessThanOrEqual(220 + 1e-6)
    const tiny = fitWords('Extraordinarilylongwordwithoutanyspace', 60, 30, 36, 24, measure)
    expect(tiny.lines.join('')).toBe('Extraordinarilylongwordwithoutanyspace')
    expect(measure(tiny.lines[0]!, tiny.px) * tiny.squeeze).toBeLessThanOrEqual(60 + 1e-6)
  })
})

// ── made, with a lent library that only writes down what it was asked ─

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
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    this.destroyed++
    this.removeFromParent()
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
let madeThings: { destroyed: number }[] = []
class Geometry3D {
  destroyed = 0
  constructor(readonly arrays: unknown) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class PlaneGeometry extends Geometry3D {}
class Made {
  destroyed = 0
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) {
    this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1
    madeThings.push(this)
  }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class Mesh3D extends Node3D {
  geometry: Geometry3D
  material: Made
  hitVolume: unknown
  constructor(options: { geometry: Geometry3D; material: Made; parent?: Node3D; eventMode?: string; hitVolume?: unknown }) {
    super(options)
    this.geometry = options.geometry
    this.material = options.material
    this.eventMode = options.eventMode ?? 'auto'
    this.hitVolume = options.hitVolume
  }
}
class Texture {
  destroyed = 0
  readonly source: { update(): void }
  constructor(readonly options: { source: { update?(): void } }) {
    this.source = { update: () => options.source.update?.() }
    madeThings.push(this)
  }
  destroy(): void { this.destroyed++ }
}
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
let refreshed = 0
class CanvasSource {
  constructor(readonly options: Record<string, unknown>) {}
  update(): void { refreshed++ }
}
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, BufferImageSource, CanvasSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

/** A device that draws into float textures: every material takes its full road. */
const fullRoad = { ...lent, renderer: { name: 'webgpu' } } as unknown as DecorContext

/** A library whose materials can be copied, with other options (`clone`). */
class Cloning extends Made {
  clone(options: Record<string, unknown> = {}): Cloning { return new Cloning({ ...this.options, ...options }) }
}
const cloning = {
  ...lent,
  p3d: { ...(lent.p3d as object), Material3D: class extends Cloning {}, PhongMaterial: class extends Cloning {} },
} as unknown as DecorContext

type SceneFields = Partial<Record<'anchor' | 'level' | 'tier' | 'calm' | 'look', unknown>>

/** The scene handle as far as the board asks, with a draft that holds what
 *  it is told and tells whoever watches. */
function standInScene(over: SceneFields = {}, options: { enters?: boolean; say?: (key: string) => string } = {}) {
  const listeners = new Set<() => void>()
  const watchers = new Set<(word: string) => void>()
  const held = new Map<string, DecorValue[]>()
  const fields: Record<string, unknown> = { anchor: 'prop', level: 0, tier: 'low', calm: false, look: LOOK, ...over }
  const set = vi.fn((word: string, values: readonly DecorValue[]) => {
    held.set(word, [...values])
    for (const watcher of [...watchers]) watcher(word)
  })
  const enter = vi.fn(() => !!options.enters)
  let say = options.say ?? ((key: string) => key)
  const scene = {
    version: 4,
    word: 'ratings',
    get anchor() { return fields['anchor'] },
    get level() { return fields['level'] },
    get tier() { return fields['tier'] },
    get calm() { return fields['calm'] },
    get look() { return fields['look'] },
    t: (key: string, params?: Record<string, string | number>) => {
      const said = say(key)
      return params ? said.replace(/\{(\w+)\}/g, (hole, name: string) => (name in params ? String(params[name]) : hole)) : said
    },
    ask: () => undefined,
    hold: () => undefined,
    enter,
    back: () => undefined,
    draft: {
      read: (word: string) => held.get(word) ?? [],
      add: () => undefined,
      remove: () => undefined,
      set,
      watch: (listener: (word: string) => void) => { watchers.add(listener); return () => { watchers.delete(listener) } },
    },
    keep: vi.fn(),
    resource: async () => null,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as unknown as DecorScene
  return {
    scene, set, enter, held, watchers, listeners,
    /** Another hand writes into the entry. */
    write(word: string, values: DecorValue[]) { held.set(word, values); for (const watcher of [...watchers]) watcher(word) },
    change(next: SceneFields) { Object.assign(fields, next); for (const listener of [...listeners]) listener() },
    speak(next: (key: string) => string) { say = next; for (const listener of [...listeners]) listener() },
  }
}

const makeWith = (scene?: DecorScene, props?: Partial<RatingsProps>, context: DecorContext = lent): RatingsInstance =>
  makeRatings(scene ? { ...context, scene } : context, { ...decorDefaults(RATINGS_SCHEMA), ...props })

/** How high a peg stands, from 0 (sunk) to 1 (raised). */
const heightOf = (made: RatingsInstance, row: number, mark: number): number => {
  const holder = (made.peg(row, mark) as unknown as Node3D).parent!
  return (holder.position.z - pegFoot(0)) / (pegFoot(1) - pegFoot(0))
}
const heights = (made: RatingsInstance, row: number): number[] =>
  Array.from({ length: MARKS }, (_, i) => Math.round(heightOf(made, row, i + 1) * 1000) / 1000)
const press = (made: RatingsInstance, part: unknown): unknown => made.tap!(part as P.Container3D)
/** The board, where it lifts: under the node's desk. */
const boardOf = (made: RatingsInstance): Node3D =>
  (made.node as unknown as Node3D).children[0]!.children.find(child => child.label === 'journal:ratings:board')!
/** The part of the board labelled `label`, mesh or holder. */
const partOf = (node: unknown, label: string): Node3D => {
  const walk = (at: Node3D): Node3D | undefined => at.label === label ? at : at.children.map(walk).find(Boolean)
  return walk(node as Node3D)!
}
const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}

const BURN = DEFAULT_FORM.ratings.indexOf('burn')
const DRAW = DEFAULT_FORM.ratings.indexOf('draw')

describe('the ratings board, made', () => {
  beforeEach(() => {
    madeThings = []
    refreshed = 0
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('is made, stepped, set to every fixture and back, handled, and let go twice, when lent the libraries', () => {
    expect(conformDecor(ratingsDecor, ratingsFixtures, { context: lent })).toEqual([])
    expect(conformDecor(ratingsDecor, ratingsFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(ratingsDecor, ratingsFixtures, { context: { ...fullRoad, scene: standInScene({ tier: 'high', anchor: 'shelf' }).scene } })).toEqual([])
  }, 120_000)

  it('has a row for each rating word, and a peg in each hole heard across its whole cell', () => {
    const made = makeWith(standInScene().scene)
    expect(made.rows).toEqual(DEFAULT_FORM.ratings)
    expect(made.marks).toEqual(DEFAULT_FORM.ratings.map(() => 0))
    for (let row = 0; row < made.rows.length; row++) {
      for (let mark = 1; mark <= MARKS; mark++) {
        const peg = made.peg(row, mark) as unknown as Mesh3D
        expect(peg.label).toBe(`journal:ratings:peg:${made.rows[row]}:${mark}`)
        expect(peg.eventMode).toBe('static')
        expect(peg.hitVolume).toBeInstanceOf(Geometry3D)
      }
    }
    expect(made.peg(0, 0)).toBeNull()
    expect(made.peg(0, 6)).toBeNull()
    made.dispose()
  })

  it('reads the marks the entry already holds, and stands their pegs up at once', () => {
    const stand = standInScene({ level: 1 })
    stand.held.set('rating:burn', [3])
    stand.held.set('burn', ['even', 'tunnelled'])
    const made = makeWith(stand.scene)
    expect(made.marks[BURN]).toBe(3)
    made.update(0, 0)
    expect(heights(made, BURN)).toEqual([1, 1, 1, 0, 0])
    made.dispose()
  })

  it('in the room, a press takes it deeper and marks nothing', () => {
    const stand = standInScene({ level: 0 }, { enters: true })
    const made = makeWith(stand.scene)
    expect(press(made, made.peg(BURN, 4))).toBeUndefined()
    expect(stand.enter).toHaveBeenCalledTimes(1)
    expect(stand.set).not.toHaveBeenCalled()
    expect(made.marks[BURN]).toBe(0)
    made.dispose()
  })

  it('where it cannot be taken deeper, a press on a hole marks at once', () => {
    const stand = standInScene({ level: 0 }, { enters: false })
    const made = makeWith(stand.scene)
    press(made, made.peg(DRAW, 2))
    expect(stand.enter).toHaveBeenCalledTimes(1)
    expect(stand.set).toHaveBeenCalledWith('rating:draw', [2])
    made.dispose()
  })

  it('one press deeper, a press on a hole sets that mark as a number under its own word, never the seal\'s', () => {
    const stand = standInScene({ level: 1 })
    stand.held.set('burn', ['even'])
    stand.held.set('draw', ['open'])
    const made = makeWith(stand.scene)
    made.update(0, 0)
    press(made, made.peg(BURN, 4))
    expect(stand.enter).not.toHaveBeenCalled()
    expect(stand.set).toHaveBeenLastCalledWith('rating:burn', [4])
    expect(made.marks[BURN]).toBe(4)
    press(made, made.peg(DRAW, 5))
    expect(stand.set).toHaveBeenLastCalledWith('rating:draw', [5])
    // The seals' answers are as they were: no write ever went under their words.
    const words = stand.set.mock.calls.map(call => call[0])
    expect(words.every(word => word.startsWith(RATINGS_DRAFT_PREFIX))).toBe(true)
    expect(stand.held.get('burn')).toEqual(['even'])
    expect(stand.held.get('draw')).toEqual(['open'])
    // A press on the mark held takes it back: nothing is held.
    press(made, made.peg(BURN, 4))
    expect(stand.set).toHaveBeenLastCalledWith('rating:burn', [])
    expect(made.marks[BURN]).toBe(0)
    // A press on the board itself marks nothing.
    const face = meshesOf(made.node).find(mesh => mesh.label === 'journal:ratings:face')!
    const before = stand.set.mock.calls.length
    press(made, face)
    expect(stand.set.mock.calls.length).toBe(before)
    made.dispose()
  })

  it('raises the pegs one after another up to the one pressed, and sinks those past it from the last', () => {
    const stand = standInScene({ level: 1 })
    const made = makeWith(stand.scene)
    made.update(0, 1)
    press(made, made.peg(BURN, 4))
    // A moment in, the first peg is on its way, the fourth not yet moving.
    made.update(0, 1 + RIPPLE * 1.5)
    const early = heights(made, BURN)
    expect(early[0]).toBeGreaterThan(0)
    expect(early[3]).toBe(0)
    expect(early[0]).toBeGreaterThan(early[1]!)
    made.update(0, 3)
    expect(heights(made, BURN)).toEqual([1, 1, 1, 1, 0])
    press(made, made.peg(BURN, 2))
    made.update(0, 3 + RIPPLE * 0.5)
    const sinking = heights(made, BURN)
    expect(sinking[3]).toBeLessThan(1)
    expect(sinking[2]).toBe(1)
    made.update(0, 5)
    expect(heights(made, BURN)).toEqual([1, 1, 0, 0, 0])
    made.dispose()
  })

  it('gives every peg its own shadow at its foot, longer and darker raised, falling away from the key', () => {
    const stand = standInScene({ level: 1 })
    const made = makeWith(stand.scene)
    made.mark(BURN, 3)
    made.update(0, 5)
    const board = boardOf(made)
    const shadows = meshesOf(board).filter(mesh => mesh.label.startsWith('journal:ratings:shadow:'))
    expect(shadows).toHaveLength(made.rows.length * MARKS)
    const shadowOf = (row: number, mark: number): Mesh3D => shadows.find(mesh => mesh.label === `journal:ratings:shadow:${made.rows[row]}:${mark}`)!
    const raised = shadowOf(BURN, 2), waiting = shadowOf(BURN, 4)
    expect(raised.material.alpha).toBeCloseTo(PEG_SHADOW.least + PEG_SHADOW.most, 6)
    expect(waiting.material.alpha).toBeCloseTo(PEG_SHADOW.least, 6)
    expect(PEG_SHADOW.least + PEG_SHADOW.most).toBeLessThanOrEqual(0.4)
    expect(raised.scale.x).toBeGreaterThan(waiting.scale.x)
    // Each at its own peg's foot, moved off it toward the right and the viewer.
    for (const [shadow, mark] of [[raised, 2], [waiting, 4]] as const) {
      const hole = boardLayout(made.rows.length, made.form).hole(BURN, mark - 1)
      expect(shadow.position.x).toBeGreaterThan(hole.x)
      expect(shadow.position.y).toBeLessThan(hole.y)
      expect(Math.hypot(shadow.position.x - hole.x, shadow.position.y - hole.y)).toBeLessThan(BOARD.cell / 2)
    }
    // No shadow is a smear along a row: none is wider than a hole's cell.
    for (const shadow of shadows) expect(shadow.scale.x).toBeLessThan(BOARD.cell)
    made.dispose()
  })

  it('follows a mark whoever else changes it, and ignores every other word', () => {
    const stand = standInScene({ level: 1 })
    const made = makeWith(stand.scene)
    made.update(0, 0)
    stand.write('rating:overall', [5])
    stand.write('burn', ['tunnelled'])
    stand.write('rating:unknown', [2])
    made.update(0, 4)
    const overall = made.rows.indexOf('overall')
    expect(made.marks[overall]).toBe(5)
    expect(heights(made, overall)).toEqual([1, 1, 1, 1, 1])
    expect(made.marks.filter(mark => mark > 0)).toEqual([5])
    made.dispose()
    // Let go, it watches no more.
    expect(stand.watchers.size).toBe(0)
    expect(stand.listeners.size).toBe(0)
  })

  it('offers one mark more and one mark less for every row, each ready only while it can be done', () => {
    const stand = standInScene({ level: 1 })
    const made = makeWith(stand.scene)
    const acts = made.acts!
    expect(acts.map(act => act.key)).toEqual(made.rows.flatMap(word => [raiseKey(word), lowerKey(word)]))
    expect(new Set(acts.map(act => act.key)).size).toBe(acts.length)
    for (const act of acts) expect(act.label).toBe(ratingsEnglish(act.key))
    const more = acts.find(act => act.key === raiseKey('burn'))!
    const less = acts.find(act => act.key === lowerKey('burn'))!
    expect(less.ready!()).toBe(false)
    expect(more.ready!()).toBe(true)
    for (let i = 0; i < 6; i++) more.run()
    expect(made.marks[BURN]).toBe(5)
    expect(more.ready!()).toBe(false)
    expect(stand.set).toHaveBeenLastCalledWith('rating:burn', [5])
    less.run()
    expect(made.marks[BURN]).toBe(4)
    for (let i = 0; i < 5; i++) less.run()
    expect(made.marks[BURN]).toBe(0)
    expect(stand.set).toHaveBeenLastCalledWith('rating:burn', [])
    made.dispose()
    expect(more.ready!()).toBe(false)
  })

  it('with less motion asked for, every peg is where it is going at once', () => {
    const stand = standInScene({ level: 1, calm: true })
    const made = makeWith(stand.scene)
    made.update(0, 2)
    press(made, made.peg(BURN, 3))
    made.update(0, 2)
    expect(heights(made, BURN)).toEqual([1, 1, 1, 0, 0])
    made.dispose()
  })

  it('with less motion asked for, a mark changes by a cross-fade: nothing travels', () => {
    const stand = standInScene({ level: 1, calm: true })
    const made = makeWith(stand.scene, {}, cloning)
    made.update(0, 2)
    press(made, made.peg(BURN, 3))
    // Nothing travels: every peg stands where it is going at once ...
    expect(heights(made, BURN)).toEqual([1, 1, 1, 0, 0])
    // ... fading in there, while where it stood it fades out.
    const peg = made.peg(BURN, 1) as unknown as Mesh3D
    const still = made.peg(BURN, 5) as unknown as Mesh3D
    expect(peg.material.options['alphaMode']).toBe('blend')
    expect(still.material.options['alphaMode']).toBeUndefined()
    const ghosts = (): Node3D[] => boardOf(made).children.filter(child => child.visible && child.children[0] instanceof Mesh3D
      && (child.children[0] as Mesh3D).material.options['alphaMode'] === 'blend' && !child.children[0]!.label)
    expect(ghosts()).toHaveLength(3)
    made.update(0, 2 + 0.065)
    expect(peg.material.alpha).toBeGreaterThan(0.3)
    expect(peg.material.alpha).toBeLessThan(0.7)
    expect((ghosts()[0]!.children[0] as Mesh3D).material.alpha).toBeCloseTo(1 - peg.material.alpha, 6)
    // Done, every peg is its own brass again, and nothing stands where it was.
    made.update(0, 3)
    expect(peg.material.options['alphaMode']).toBeUndefined()
    expect(ghosts()).toHaveLength(0)
    made.dispose()
    expect(madeThings.filter(thing => thing.destroyed === 0)).toEqual([])
  })

  it('under the pointer, rings the pointed hole in light and leans the pegs a press there would move', () => {
    const made = makeWith(standInScene({ level: 1 }).scene)
    made.mark(BURN, 2)
    made.update(0, 5)
    const halo = partOf(made.node, 'journal:ratings:halo')
    expect(halo.visible).toBe(false)
    made.pointing(BURN, 4)
    made.update(0, 5.2)
    // A press there would raise the third and fourth: they lean up a little.
    expect(heights(made, BURN)).toEqual([1, 1, PREVIEW.lift, PREVIEW.lift, 0])
    expect(halo.visible).toBe(true)
    const hole = boardLayout(made.rows.length, made.form).hole(BURN, 3)
    expect(halo.position.x).toBeCloseTo(hole.x, 9)
    expect(halo.position.y).toBeCloseTo(hole.y, 9)
    expect(made.focused).toEqual({ row: BURN, mark: 4 })
    // Over the mark it holds, a press would take it back: the raised dip.
    made.pointing(BURN, 2)
    made.update(0, 5.5)
    expect(heights(made, BURN)).toEqual([1 - PREVIEW.dip, 1 - PREVIEW.dip, 0, 0, 0])
    // Pointing marks nothing.
    expect(made.marks[BURN]).toBe(2)
    made.pointing(null)
    made.update(0, 6)
    expect(heights(made, BURN)).toEqual([1, 1, 0, 0, 0])
    expect(halo.visible).toBe(false)
    made.dispose()
  })

  it('in the room, where a press takes it up, the pointer shows no hole', () => {
    const made = makeWith(standInScene({ level: 0 }).scene)
    made.update(0, 1)
    made.pointing(BURN, 4)
    made.update(0, 2)
    expect(partOf(made.node, 'journal:ratings:halo').visible).toBe(false)
    expect(made.focused).toBeNull()
    made.dispose()
  })

  it('rings the row a key works, and the pointer\'s row while it points, in the look\'s cased focus', () => {
    const made = makeWith(standInScene({ level: 1 }).scene)
    const bar = partOf(made.node, 'journal:ratings:focus')
    // The look's focus in a scene: a gilt line down the middle of a plate one.
    const lines = bar.children as Mesh3D[]
    expect(lines.map(line => (line.material as Made).options['baseColor'])).toEqual([toNumber(LOOK.plate), toNumber(LOOK.gilt)])
    made.update(0, 1)
    expect(bar.visible).toBe(false)
    expect(made.focused).toBeNull()
    made.acts!.find(act => act.key === raiseKey('burn'))!.run()
    expect(made.focused).toEqual({ row: BURN, mark: null })
    expect(bar.visible).toBe(true)
    const layout = boardLayout(made.rows.length, made.form)
    const band = layout.band(BURN)
    expect(bar.position.y).toBeCloseTo((band.top + band.bottom) / 2, 9)
    expect(bar.position.x).toBeCloseTo((layout.panel.left + layout.panel.right) / 2, 9)
    made.pointing(DRAW, 1)
    expect(made.focused?.row).toBe(DRAW)
    made.pointing(null)
    expect(made.focused?.row).toBe(BURN)
    made.dispose()
  })

  it('says what every row holds, for the page to mirror, in the participant\'s language', () => {
    const fill = (locale: string) => (key: string) => WORDS[locale]![key] ?? key
    const stand = standInScene({ level: 1 }, { say: fill('en') })
    const made = makeWith(stand.scene)
    made.mark(BURN, 4)
    const said = made.spoken.title
    expect(said).toContain(WORDS['en']![RATINGS_KEYS.title])
    expect(said).toContain('Burn: 4 of 5')
    expect(said).toContain('Draw: not marked')
    stand.speak(fill('de'))
    expect(made.spoken.title).not.toBe(said)
    expect(made.spoken.title).toContain(WORDS['de']![RATINGS_KEYS.title])
    expect(made.spoken.title).toContain('4')
    made.dispose()
  })

  it('drawn narrow, takes the tall form and is made again in it, its marks kept; drawn wide again, goes back', () => {
    const stand = standInScene({ level: 1 })
    let perUnit = 0
    Object.defineProperty(stand.scene, 'pixelsPerUnit', { get: () => perUnit })
    const made = makeWith(stand.scene)
    expect(made.form).toBe('wide')
    expect(made.rest).toBe(RATINGS_REST_DEEP)
    made.mark(BURN, 3)
    made.update(0, 1)
    // The frame draws it 355 pixels wide: a phone, one press deeper.
    perUnit = 355 / made.extent.x
    made.update(0, 2)
    expect(made.form).toBe('tall')
    expect(made.extent.x).toBeCloseTo(boardWidth('tall'), 9)
    perUnit = 355 / made.extent.x
    made.update(0, 3)
    expect(made.form).toBe('tall')
    expect((BOARD.cell - 0.08) * perUnit).toBeGreaterThanOrEqual(TOUCH_LEAST)
    expect(heights(made, BURN)).toEqual([1, 1, 1, 0, 0])
    // On a desk again.
    perUnit = 820 / made.extent.x
    made.update(0, 4)
    expect(made.form).toBe('wide')
    expect(heights(made, BURN)).toEqual([1, 1, 1, 0, 0])
    made.dispose()
  })

  it('rises a little under the pointer, higher in the hand, and its shadow lets go of it', () => {
    const made = makeWith(standInScene().scene)
    made.update(0, 0)
    const board = boardOf(made)
    expect(board.position.z).toBe(0)
    made.hovered(true)
    made.update(0, 2)
    expect(board.position.z).toBeCloseTo(LIFT.hover, 6)
    made.carried(true)
    made.update(0, 4)
    expect(board.position.z).toBeCloseTo(LIFT.carried, 6)
    made.carried(false)
    made.hovered(false)
    made.update(0, 6)
    expect(board.position.z).toBeCloseTo(0, 6)
    made.dispose()
  })

  it('keeps its marks to itself with no scene, and asks nothing of a frame', () => {
    const made = makeWith(undefined)
    press(made, made.peg(2, 5))
    expect(made.marks[2]).toBe(5)
    made.acts!.find(act => act.key === lowerKey(made.rows[2]!))!.run()
    expect(made.marks[2]).toBe(4)
    made.dispose()
  })

  it('names its rows in the participant\'s language, and paints again when the language changes', () => {
    const stand = standInScene({ level: 1 }, { say: key => WORDS['de']![key] ?? key })
    const made = makeWith(stand.scene)
    const things = madeThings.length
    const painted = refreshed
    stand.speak(key => WORDS['ja']![key] ?? key)
    // The same board, its face painted again: nothing new was made.
    expect(madeThings.length).toBe(things)
    expect(refreshed).toBeGreaterThan(painted)
    // A change of tier makes it again, its marks kept.
    made.mark(BURN, 2)
    stand.change({ tier: 'mid' })
    expect(madeThings.length).toBeGreaterThan(things)
    made.update(0, 0)
    expect(heights(made, BURN)).toEqual([1, 1, 0, 0, 0])
    made.dispose()
  })

  it('keeps within CT10 at the finest tier on a device that takes every full road', () => {
    const made = makeWith(standInScene({ tier: 'high' }).scene, {}, fullRoad)
    expect(made.budget.triangles).toBeLessThanOrEqual(TRIANGLE_BUDGET)
    expect(made.budget.textureBytes).toBeGreaterThan(0)
    expect(made.budget.textureBytes).toBeLessThanOrEqual(TEXTURE_BUDGET)
    made.dispose()
  })

  it('changes only to a wood its field allows, and is made again in it', () => {
    const made = makeWith(standInScene().scene)
    const before = madeThings.length
    made.set({ wood: 'ebony' as never })
    expect(madeThings.length).toBe(before)
    made.set({ wood: 'honey' })
    expect(madeThings.length).toBeGreaterThan(before)
    made.dispose()
  })

  it('lets go of everything it made, once, however often it is told to', () => {
    const stand = standInScene({ level: 1 })
    const made = makeWith(stand.scene)
    press(made, made.peg(0, 2))
    made.set({ wood: 'honey' })
    const node = made.node as unknown as Node3D
    made.dispose()
    made.dispose()
    expect(node.destroyed).toBe(1)
    expect(madeThings.filter(thing => thing.destroyed === 0)).toEqual([])
    // Gone, it does nothing.
    const calls = stand.set.mock.calls.length
    expect(press(made, made.peg(0, 3))).toBeUndefined()
    made.mark(1, 3)
    made.update(0.016, 5)
    made.carried(true)
    expect(stand.set.mock.calls.length).toBe(calls)
  }, 60_000)
})

// ── its words ─────────────────────────────────────────────────────────

describe('the board\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the board uses, and nothing more, all under journal.ratings', () => {
    const used = [
      ...Object.values(RATINGS_KEYS),
      ...RATINGS_NAMED_ROWS.flatMap(word => [rowKey(word), raiseKey(word), lowerKey(word)]),
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.ratings.')).toBe(true)
    // Every row the default form offers is named by the board's own words.
    for (const word of DEFAULT_FORM.ratings) expect(RATINGS_NAMED_ROWS as readonly string[]).toContain(word)
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of [RATINGS_KEYS.hint, RATINGS_KEYS.title, raiseKey('burn'), lowerKey('overall')]) {
        expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
      }
    }
  })

  it('names a row by its own word, the flat journal\'s, or the word itself; never by a bare key', () => {
    expect(rowName('burn')).toBe('Burn')
    expect(rowName('burn', key => WORDS['fr']![key] ?? key)).toBe('Combustion')
    expect(rowName('aroma', key => (key === 'journal.post.rating.aroma' ? 'Aroma' : key))).toBe('Aroma')
    expect(rowName('aroma', key => key)).toBe('aroma')
    expect(ratingsWord(RATINGS_KEYS.label, key => key)).toBe('the ratings board')
    expect(markSaid('burn', 4)).toBe('Burn: 4 of 5')
    expect(markSaid('burn', 0)).toBe('Burn: not marked')
  })
})

// ── its bee ───────────────────────────────────────────────────────────

describe('the board\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers its one word with its role, and brings the board only when the registry is asked to', async () => {
    await import('./ratings.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['ratings'])
    expect(registry.roleOf('ratings')).toBe('prop')
    expect(registry.named('ratings')).toBeUndefined()

    const [brought] = await registry.load(['ratings'])
    expect(brought?.name).toBe('ratings')
    expect(brought?.label).toBe(ratingsDecor.label)
    expect(registry.named('ratings')).toBe(brought)
  }, 30_000)

  it('leaves the burn and draw words to their seals', async () => {
    const registry = new DecorRegistry()
    const seal = (name: string): DecorArtifact => ({ ...ratingsDecor, name, role: 'seal', depth: undefined } as unknown as DecorArtifact)
    registry.offer({ name: 'burn', role: 'seal', load: async () => seal('burn') })
    registry.offer({ name: 'draw', role: 'seal', load: async () => seal('draw') })
    ioc.register(DECOR_REGISTRY_KEY, registry)
    await import('./ratings.drone.js')
    expect(registry.roleOf('burn')).toBe('seal')
    expect(registry.roleOf('draw')).toBe('seal')
    expect(registry.roleOf('ratings')).toBe('prop')
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./ratings.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.RatingsDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its directory ─────────────────────────────────────────────────────

describe('the board\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['ratings.drone.ts', 'ratings-decor.ts', 'ratings.fixtures.ts', 'ratings.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('offers no seam its draft-word helpers: the board module exports the artifact, not the convention', async () => {
    const decor = await import('./ratings-decor.js')
    for (const name of ['RATINGS_DRAFT_PREFIX', 'ratingDraftWord', 'ratingOfDraftWord']) expect(Object.keys(decor)).not.toContain(name)
  })

  it('registers from its bee only, and the bee brings the board\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'ratings.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./ratings-decor.js\')')
    expect(bee).not.toMatch(/name:\s*'(burn|draw)'/)
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact, and no renderer at load', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      const loads = loadedAtLoad(readFileSync(path, 'utf8'))
      expect(loads.filter(spec => spec === 'pixi.js' || spec.startsWith('@pixi/')), path).toEqual([])
    }
  })

  it('holds no colour of its own: every colour is the look\'s', () => {
    const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const holders = sourcesHere()
      .filter(path => !path.endsWith('.spec.ts'))
      .filter(path => LITERAL.test(readFileSync(path, 'utf8')))
    expect(holders).toEqual([])
  })
})
