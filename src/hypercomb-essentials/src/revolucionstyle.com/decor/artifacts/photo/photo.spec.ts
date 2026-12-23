// revolucionstyle.com/decor/artifacts/photo/photo.spec.ts
//
// THE PHOTO FRAME, AS AN ARTIFACT DIRECTORY (plan 5.1, 8, 9.3 W2-05). It
// states what the contract asks (a role, a schema, a still, fixtures) and
// conforms; its shapes keep the budget, face the way they are lit, and stand
// as a desk frame does (leaning on its strut, its foot and the strut's on the
// desk; face up on the shelf); a picture fills the mat's window and is never
// stretched; its words are a sound fragment in every locale; its bee offers
// the word with its role and brings the frame only when the registry is
// asked to; and nothing in the directory reaches into another artifact or
// holds a colour of its own.
//
// AND IT IS MADE AND PRESSED, with a lent library that only writes down what
// it was asked: it conforms with a lent context; it shows the entry's
// pictures BY SIGNATURE, read from the entry in progress, through a loader
// the spec hands it (the scene's bytes, kit/pictures.ts, in the room); it
// waits designed (empty, on its way, missing) and asks again when the scene
// says something changed; a picture put in the entry is shown; a picture
// once drawn is shown at once by a second making (a still's second cast);
// a press in the room steps in, and up close shows the next picture; it is
// taken in the hand and let go; less motion makes every move arrive at
// once and drops the hop; a change of place makes it again; and letting it
// go twice is safe. What it looks like is proved by stills (the W2-05
// report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type * as P from '@pixi/3d'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorContext, type DecorValue } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { PICTURE_EDGE, type PictureRefusal } from '../../kit/pictures.js'
import { decorTextureCache } from '../../kit/texture-cache.js'
import { EVENING_LOOK, KEY_FROM, LOOK, MOTION, lookWith } from '../../look/journal-look.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import {
  MOULDING_MATERIAL, PHOTO_DRAFT_WORD, PHOTO_MOST, PHOTO_PART_LABEL, PHOTO_REST, PHOTO_SCHEMA, PROPPED_SHADOW,
  castCorners, makePhoto, photoDecor, photoSource, type PhotoInstance, type PhotoLoader, type PhotoProps,
} from './photo-decor.js'
import {
  CLOSE_TILT, FILLET_PROFILE, LEVEL, MAT, MOULDING, MOULDING_PROFILE, PHOTO_MOULDINGS, PHOTO_SHAPES, PROP_TILT, SIGHT, STRUT,
  coverCrop, frameMeasure, frameRoom, frameShapes, lyingLift, onDesk, photoTurn, pictureOpening, strutLength, strutSwing,
  sweepArrays, triangles, type ShapeArrays,
} from './photo-shape.js'
import { PRINT_EDGE, SHEEN, countSource, printSize, printSource, printTones, sheenAt } from './photo-print.js'
import { photoFixtures } from './photo.fixtures.js'
import { PHOTO_KEYS, photoChoiceKey, photoCount, photoDescribed, photoEnglish, photoRefusalKey, photoWaitingKey, photoWord } from './photo-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/PhotoDecorDrone'

/** CT10: what one artifact may draw, and hold in pictures. */
const TRIANGLE_BUDGET = 20_000
const TEXTURE_BUDGET = 8 * 1024 * 1024

/** Two pictures of the smoke, by signature: one upright, one wide. */
const TALL = 'a'.repeat(64)
const WIDE = 'b'.repeat(64)
const THIRD = 'c'.repeat(64)
const SIZES: Record<string, { width: number; height: number }> = {
  [TALL]: { width: 600, height: 800 },
  [WIDE]: { width: 1000, height: 640 },
  [THIRD]: { width: 700, height: 700 },
}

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

/** The modules a source runs at load. Type-only imports are left out. */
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

describe('the photo frame', () => {
  it('states its role, its schema, its depth and its still, and conforms with its fixtures', () => {
    expect(photoDecor.name).toBe('photo')
    expect(photoDecor.role).toBe('frame')
    expect(decorRole(photoDecor)).toBe('frame')
    expect(Object.keys(photoDecor.schema).sort()).toEqual(['mat', 'moulding', 'shape'])
    expect(decorDefaults(PHOTO_SCHEMA)).toEqual({ moulding: 'walnut', mat: true, shape: 'auto' })
    expect(photoDecor.depth).toBe('photo')
    expect(photoDecor.still).toEqual({ at: 1 })
    expect(photoDecor.aspect).toBeUndefined()
    expect(conformDecor(photoDecor, photoFixtures)).toEqual([])
  })

  it('keeps the picture out of its props: the picture is the entry\'s, by signature', () => {
    for (const field of Object.values(PHOTO_SCHEMA)) expect(field.kind).not.toBe('signature')
    expect(PHOTO_DRAFT_WORD).toBe('photos')
    expect(PHOTO_MOST).toBe(24)
  })

  it('shows every moulding, both ways with the mat, and every way up among its fixtures', () => {
    const shown = (field: keyof PhotoProps): string[] =>
      [...new Set(photoFixtures.map(fixture => String(({ ...decorDefaults(PHOTO_SCHEMA), ...fixture.props })[field])))].sort()
    expect(shown('moulding')).toEqual([...PHOTO_MOULDINGS].sort())
    expect(shown('mat')).toEqual(['false', 'true'])
    expect(shown('shape')).toEqual([...PHOTO_SHAPES].sort())
  })

  it('never sways on its own, and faces the front from a little above', () => {
    expect(PHOTO_REST).toEqual({ yaw: 0, pitch: -CLOSE_TILT, sway: 0 })
  })

  it('is called and explained by its own keys, in its own English', () => {
    expect(photoDecor.labelKey).toBe(PHOTO_KEYS.label)
    expect(photoDecor.hintKey).toBe(PHOTO_KEYS.hint)
    expect(photoDecor.label).toBe('a photo frame')
    expect(photoDecor.hint).toBe(photoEnglish(PHOTO_KEYS.hint))
  })

  it('is made of the look\'s materials: three of its woods, or its brass for gilt', () => {
    expect(Object.keys(MOULDING_MATERIAL).sort()).toEqual([...PHOTO_MOULDINGS].sort())
    expect(MOULDING_MATERIAL.walnut).toEqual({ name: 'wood', tint: 'walnut' })
    expect(MOULDING_MATERIAL.gilt.name).toBe('brass')
  })
})

// ── its shapes ────────────────────────────────────────────────────────

/** Every triangle of a shape faces the way its corners' normals say: it is
 *  wound counter-clockwise seen from where it is lit. */
function backFacing(arrays: ShapeArrays): number {
  const { positions: p, normals: n, indices } = arrays
  let wrong = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3]
    const e1 = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!]
    const e2 = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!]
    const cross = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!]
    const area = Math.hypot(cross[0]!, cross[1]!, cross[2]!)
    if (area < 1e-9) continue
    const normal = [n[a]! + n[b]! + n[c]!, n[a + 1]! + n[b + 1]! + n[c + 1]!, n[a + 2]! + n[b + 2]! + n[c + 2]!]
    if (cross[0]! * normal[0]! + cross[1]! * normal[1]! + cross[2]! * normal[2]! <= 0) wrong++
  }
  return wrong
}

describe('the photo frame\'s shapes', () => {
  it('keeps far within the triangle budget, either way up, with a mat and without', () => {
    for (const turn of ['portrait', 'landscape'] as const) {
      for (const mat of [true, false]) {
        const count = triangles(frameShapes(frameMeasure(turn), mat, 0.75))
        expect(count).toBeGreaterThan(200)
        expect(count).toBeLessThan(TRIANGLE_BUDGET / 10)
      }
    }
  })

  it('faces every triangle the way it is lit, the moulding\'s mitres, the mat\'s bevel and the boxes alike', () => {
    for (const turn of ['portrait', 'landscape'] as const) {
      const shapes = frameShapes(frameMeasure(turn), true, 1.3)
      for (const [part, arrays] of Object.entries(shapes)) {
        if (arrays) expect(backFacing(arrays), `${turn} ${part}`).toBe(0)
      }
    }
  })

  it('sweeps its profiles round the sight, the fillet inside the moulding, the moulding standing proud of the glass', () => {
    const sweep = sweepArrays(MOULDING_PROFILE, frameMeasure('portrait').sight)
    let most = 0, outmost = 0
    for (let i = 0; i < sweep.positions.length; i += 3) {
      most = Math.max(most, sweep.positions[i + 2]!)
      outmost = Math.max(outmost, Math.abs(sweep.positions[i]!))
    }
    expect(most).toBeCloseTo(MOULDING.height, 1)
    expect(most).toBeGreaterThan(LEVEL.glass + 0.5)
    expect(outmost).toBeCloseTo(SIGHT.wide / 2 + MOULDING.width, 5)
    expect(FILLET_PROFILE[FILLET_PROFILE.length - 1]).toEqual(MOULDING_PROFILE[0])
    // The mat and the picture lie under the glass, the board under them.
    expect(LEVEL.board).toBeLessThan(LEVEL.picture)
    expect(LEVEL.picture).toBeLessThan(LEVEL.matBottom)
    expect(LEVEL.matTop).toBeLessThan(LEVEL.glass)
  })

  it('cuts the mat\'s window a little higher than its middle, as a mat is cut', () => {
    const measure = frameMeasure('portrait')
    const w = measure.window
    expect(w.right - w.left).toBeCloseTo(SIGHT.wide - 2 * MAT.side, 6)
    expect(w.bottom + measure.sight.y).toBeGreaterThan(measure.sight.y - w.top)
    expect(w.bottom + w.top).toBeGreaterThan(0)
    expect(pictureOpening(measure, false)).toEqual({ left: -SIGHT.wide / 2, right: SIGHT.wide / 2, bottom: -SIGHT.tall / 2, top: SIGHT.tall / 2 })
  })

  it('fills the opening with the picture and never stretches it', () => {
    for (const aspect of [0.5, 0.75, 1, 1.5, 2.4]) {
      for (const [wide, tall] of [[7.6, 10.3], [10.6, 7.3], [5, 5]] as const) {
        const crop = coverCrop(aspect, wide, tall)
        // What is shown, as the picture is, has the opening's own aspect.
        const shown = ((crop.right - crop.left) * aspect) / (crop.bottom - crop.top)
        expect(shown).toBeCloseTo(wide / tall, 6)
        // It is cut evenly from either side, and never more than it has.
        expect(crop.left).toBeCloseTo(1 - crop.right, 9)
        expect(crop.top).toBeCloseTo(1 - crop.bottom, 9)
        expect(Math.min(crop.left, crop.top)).toBeCloseTo(0, 9)
      }
    }
    expect(coverCrop(Number.NaN, 1, 1)).toEqual({ left: 0, right: 1, top: 0, bottom: 1 })
  })

  it('turns on its side for a picture wider than tall, unless it is held one way', () => {
    expect(photoTurn('auto', 1.5)).toBe('landscape')
    expect(photoTurn('auto', 0.75)).toBe('portrait')
    expect(photoTurn('auto', null)).toBe('portrait')
    expect(photoTurn('portrait', 2)).toBe('portrait')
    expect(photoTurn('landscape', 0.5)).toBe('landscape')
    const wide = frameMeasure('landscape')
    expect(wide.outer.x).toBeGreaterThan(wide.outer.y)
  })

  it('leans back on its strut with its foot and the strut\'s on the desk, its face turned up toward the viewer', () => {
    for (const turn of ['portrait', 'landscape'] as const) {
      const measure = frameMeasure(turn)
      expect(lyingLift(PROP_TILT)).toBe(0)
      // Its foot on the desk.
      expect(onDesk(measure, PROP_TILT, 0, { x: 0, y: -measure.outer.y, z: 0 }).z).toBeCloseTo(0, 9)
      // The strut's foot on the desk too, behind it.
      const swing = strutSwing(measure, PROP_TILT), length = strutLength(measure)
      const foot = onDesk(measure, PROP_TILT, 0, { x: 0, y: STRUT.hinge - length * Math.sin(swing), z: -length * Math.cos(swing) })
      expect(foot.z).toBeCloseTo(0, 6)
      // Behind the frame's foot, standing out of the back leaning a little toward the head.
      expect(foot.y).toBeGreaterThan(1)
      expect(swing).toBeCloseTo(-STRUT.lean, 9)
      // Lying flat, folded along the back.
      expect(strutSwing(measure, 0)).toBeCloseTo(-Math.PI / 2, 9)
      // Its top up off the desk, and its face turned toward the viewer (down the page) and up.
      const top = onDesk(measure, PROP_TILT, 0, { x: 0, y: measure.outer.y, z: 0 })
      expect(top.z).toBeCloseTo(2 * measure.outer.y * Math.sin(PROP_TILT), 9)
      const face = onDesk(measure, PROP_TILT, 0, { x: 0, y: 0, z: 1 })
      const middle = onDesk(measure, PROP_TILT, 0, { x: 0, y: 0, z: 0 })
      expect(face.y - middle.y).toBeLessThan(0)
      expect(face.z - middle.z).toBeGreaterThan(0.9)
    }
  })

  it('lies face up on its folded strut, and takes the room it stands in', () => {
    const measure = frameMeasure('portrait')
    expect(lyingLift(0)).toBeCloseTo(STRUT.thick, 9)
    const lying = frameRoom(measure, 0)
    expect(lying.extent.x).toBeCloseTo(measure.outer.x * 2, 6)
    expect(lying.extent.y).toBeCloseTo(measure.outer.y * 2, 6)
    expect(lying.extent.z).toBeCloseTo(STRUT.thick + measure.depth, 6)
    const propped = frameRoom(measure, PROP_TILT)
    expect(propped.extent.y).toBeLessThan(lying.extent.y)
    expect(propped.extent.z).toBeGreaterThan(lying.extent.z * 4)
  })
})

// ── the card it holds while it waits ──────────────────────────────────

describe('the photo frame\'s card', () => {
  it('is painted at the tier\'s size, in the opening\'s own proportion', () => {
    const size = printSize('high', 7.6, 10.3)
    expect(size.height).toBe(PRINT_EDGE.high)
    expect(size.width / size.height).toBeCloseTo(7.6 / 10.3, 2)
    expect(printSize('low', 10, 5).width).toBe(PRINT_EDGE.low)
  })

  it('is kept by everything it reads: the look, the words, the way it waits, the size and the font', () => {
    const base = printSource(LOOK, 'words', 'empty', 100, 140, true)
    expect(printSource(LOOK, 'words', 'empty', 100, 140, true)).toEqual(base)
    for (const other of [
      printSource(lookWith(EVENING_LOOK), 'words', 'empty', 100, 140, true),
      printSource(LOOK, 'other words', 'empty', 100, 140, true),
      printSource(LOOK, 'words', 'missing', 100, 140, true),
      printSource(LOOK, 'words', 'empty', 140, 100, true),
      printSource(LOOK, 'words', 'empty', 100, 140, false),
    ]) expect(other).not.toEqual(base)
  })

  it('is light, in either room: never darker than the sheet\'s well, its corners gilt-edged, never the loud ink', () => {
    const lum = (hex: string): number => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255) }
    for (const look of [LOOK, lookWith(EVENING_LOOK)]) {
      const tones = printTones(look)
      expect(lum(tones.card)).toBeGreaterThanOrEqual(lum(look.sunk))
      expect(tones.cardLit).toBe(look.plate)
      expect(tones.corner).not.toBe(look.inkLoud)
    }
    // In daylight the corners are lighter than the ink they used to be.
    expect(lum(printTones(LOOK).corner)).toBeGreaterThan(lum(LOOK.inkLoud) * 2)
  })

  it('wears a faint sheen of the key on its glass: a band at the upper left, a bright catch at the top, clear at the lower right', () => {
    expect(sheenAt(SHEEN.band.at, SHEEN.band.at)).toBeCloseTo(SHEEN.band.alpha, 2)
    expect(sheenAt(0.95, 0.95)).toBe(0)
    expect(sheenAt(0.1, 0.001)).toBeGreaterThan(0.3)
    for (let u = 0; u <= 1; u += 0.1) for (let v = 0.05; v <= 1; v += 0.1) expect(sheenAt(u, v)).toBeLessThanOrEqual(SHEEN.band.alpha + SHEEN.second.alpha)
  })

  it('keeps its count by its words and its pencil', () => {
    expect(countSource(LOOK, '2 of 3', true)).not.toEqual(countSource(LOOK, '3 of 3', true))
    expect(countSource(LOOK, '2 of 3', true)).not.toEqual(countSource(lookWith(EVENING_LOOK), '2 of 3', true))
  })
})

// ── its shadow on the desk ────────────────────────────────────────────

describe('the photo frame\'s shadow', () => {
  const measure = frameMeasure('portrait')
  const wide = measure.outer.x * 2, tall = measure.outer.y * 2

  it('propped: cast from its foot away from the key, never above its top rail nor past its rail on the key\'s side', () => {
    expect(KEY_FROM.x).toBeLessThan(0)
    for (const tilt of [PROP_TILT, CLOSE_TILT]) {
      const top = { y: tall * Math.cos(tilt), height: tall * Math.sin(tilt) }
      const cast = castCorners(wide, { y: 0, height: 0 }, top, { base: PROPPED_SHADOW.cast.soft, perCm: PROPPED_SHADOW.cast.softPerCm, lean: PROPPED_SHADOW.cast.lean })
      const ys = cast.corners.map(c => c.y), xs = cast.corners.map(c => c.x)
      // Nothing above the top rail.
      expect(Math.max(...ys)).toBeLessThan(top.y)
      // Its soft edge on the key's side ends about at the left rail; its full middle never passes it.
      const left = Math.min(cast.corners[0].x, cast.corners[3].x)
      const fullLeft = left + ((1 - cast.plateau.x) / 2) * (cast.corners[1].x - cast.corners[0].x)
      expect(fullLeft).toBeGreaterThanOrEqual(-wide / 2 - 1e-6)
      expect(left).toBeGreaterThan(-wide / 2 - 0.5)
      // It falls away from the key: its far edge further right than its foot.
      expect(cast.corners[2].x).toBeGreaterThan(cast.corners[1].x)
      // It starts at the foot, not in front of it.
      expect(Math.min(...ys)).toBeGreaterThan(-1)
      expect(Math.max(...xs)).toBeGreaterThan(wide / 2)
    }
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
  /** How many makings from now fail, as a weak device's would. */
  static failing = 0
  destroyed = 0
  constructor(readonly arrays: unknown) {
    if (Geometry3D.failing > 0) { Geometry3D.failing--; throw new Error('no room for a shape') }
    madeThings.push(this)
  }
  destroy(): void { this.destroyed++ }
}
class PlaneGeometry extends Geometry3D {}
class Made {
  destroyed = 0
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) {
    this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1
    if (typeof options['label'] === 'string') this.label = options['label']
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
  constructor(options: { geometry: Geometry3D; material: Made; parent?: Node3D; eventMode?: string }) {
    super(options)
    this.geometry = options.geometry
    this.material = options.material
    this.eventMode = options.eventMode ?? 'auto'
  }
}
class Texture {
  destroyed = 0
  constructor(readonly options: { source: unknown }) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class CanvasSource {
  destroyed = 0
  constructor(readonly options: Record<string, unknown>) {}
  destroy(): void { this.destroyed++ }
}
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, BufferImageSource, CanvasSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

type SceneFields = Partial<Record<'anchor' | 'level' | 'tier' | 'calm' | 'look' | 'locale', unknown>>

/** The scene handle as far as the frame asks: where it stands, how deep,
 *  the tier, calm, the look, the entry in progress, stepping in, and being
 *  told of a change. */
function standInScene(over: SceneFields = {}, photos: string[] = [], options: { chooser?: boolean } = {}) {
  const listeners = new Set<() => void>()
  const drafts = new Set<(word: string) => void>()
  const fields: Record<string, unknown> = { anchor: 'frame', level: 0, tier: 'high', calm: false, look: LOOK, ...over }
  const held: Record<string, DecorValue[]> = { [PHOTO_DRAFT_WORD]: [...photos] }
  const enter = vi.fn(() => true)
  const keep = vi.fn()
  const choosePicture = vi.fn((_word: string) => undefined)
  /** What the scene says a key is: the key itself, until a spec hands it words. */
  let words: (key: string, params?: Record<string, string | number>) => string = key => key
  const scene = {
    version: 4,
    word: 'photo',
    get anchor() { return fields['anchor'] },
    get level() { return fields['level'] },
    get tier() { return fields['tier'] },
    get calm() { return fields['calm'] },
    get look() { return fields['look'] },
    get locale() { return fields['locale'] },
    t: (key: string, params?: Record<string, string | number>) => words(key, params),
    ...(options.chooser ? { choosePicture } : {}),
    ask: () => undefined,
    hold: () => undefined,
    enter,
    back: () => undefined,
    draft: {
      read: (word: string) => held[word] ?? [],
      add: (word: string, value: DecorValue) => { (held[word] ??= []).push(value); for (const one of [...drafts]) one(word) },
      remove: () => undefined,
      set: (word: string, values: readonly DecorValue[]) => { held[word] = [...values]; for (const one of [...drafts]) one(word) },
      watch: (listener: (word: string) => void) => { drafts.add(listener); return () => { drafts.delete(listener) } },
    },
    keep,
    resource: async () => null,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as unknown as DecorScene
  return {
    scene,
    enter,
    choosePicture,
    speak(next: typeof words) { words = next },
    listeners,
    drafts,
    change(next: SceneFields) { Object.assign(fields, next); for (const listener of [...listeners]) listener() },
  }
}

/** A loader that answers each picture's size at once, as one in the hive;
 *  `missing` are the ones the hive does not hold. */
function loader(missing: Set<string> = new Set()): PhotoLoader & { asked: string[] } {
  const asked: string[] = []
  const load = (async (_context: DecorContext, sig: string, edge: number) => {
    asked.push(`${sig.slice(0, 1)}@${edge}`)
    if (missing.has(sig)) return null
    const size = SIZES[sig]!
    const scale = Math.min(1, edge / Math.max(size.width, size.height))
    return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) }
  }) as PhotoLoader & { asked: string[] }
  load.asked = asked
  return load
}

/** Let what is on its way arrive. */
const arrive = async (): Promise<void> => { for (let i = 0; i < 6; i++) await Promise.resolve() }

const makeWith = (scene?: DecorScene, props?: Partial<PhotoProps>, load: PhotoLoader = loader()): PhotoInstance =>
  makePhoto(scene ? { ...lent, scene } : lent, { ...decorDefaults(PHOTO_SCHEMA), ...props }, { load })

const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}
const partOf = (made: PhotoInstance, part: string): Mesh3D | undefined =>
  meshesOf(made.node).find(mesh => mesh.label === `${PHOTO_PART_LABEL}${part}`)
/** What the frame leans on: the node its frame hangs from. */
const poseOf = (made: PhotoInstance): Node3D => partOf(made, 'moulding')!.parent!.parent!

describe('the photo frame, made', () => {
  beforeEach(() => {
    madeThings = []
    Geometry3D.failing = 0
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
    decorTextureCache().clear()
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('is made, stepped, set to every fixture and back, and let go twice, when lent the libraries', () => {
    expect(conformDecor(photoDecor, photoFixtures, { context: lent })).toEqual([])
    expect(conformDecor(photoDecor, photoFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(photoDecor, photoFixtures, { context: { ...lent, scene: standInScene({ tier: 'low', anchor: 'shelf' }, [TALL]).scene } })).toEqual([])
  }, 120_000)

  it('with no picture in the entry, holds the card that invites one, and asks for nothing', () => {
    const load = loader()
    const photo = makeWith(standInScene().scene, {}, load)
    expect(photo.shown).toEqual({ state: 'empty', sig: '', at: 0, count: 0 })
    expect(load.asked).toEqual([])
    expect(partOf(photo, 'picture')!.material.label).toBe('journal:photo:card')
    // Upright, with nothing to turn it.
    expect(photo.extent.x).toBeLessThan(photo.extent.y)
  })

  it('shows the entry\'s picture by its signature, at the tier\'s edge, once it has come; a wide one on its side', async () => {
    for (const tier of ['low', 'mid', 'high'] as const) {
      decorTextureCache().clear()
      const load = loader()
      const photo = makeWith(standInScene({ tier }, [WIDE]).scene, {}, load)
      expect(photo.shown.state).toBe('loading')
      const upright = photo.extent.x
      await arrive()
      expect(photo.shown).toEqual({ state: 'picture', sig: WIDE, at: 0, count: 1 })
      expect(load.asked).toEqual([`b@${PICTURE_EDGE[tier]}`])
      expect(partOf(photo, 'picture')!.material.label).toBe('journal:photo:picture')
      // Turned on its side for a wide picture.
      expect(photo.extent.x).toBeGreaterThan(upright)
      expect(photo.textureBytes).toBeLessThan(TEXTURE_BUDGET)
      expect(photo.triangles).toBeLessThan(TRIANGLE_BUDGET)
      photo.dispose()
    }
  })

  it('held upright, cuts a wide picture to fill its window rather than stretch it', async () => {
    const photo = makeWith(standInScene({}, [WIDE]).scene, { shape: 'portrait' })
    await arrive()
    const uvs = (partOf(photo, 'picture')!.geometry.arrays as ShapeArrays).uvs
    const across = Math.max(...uvs.filter((_, i) => i % 2 === 0)) - Math.min(...uvs.filter((_, i) => i % 2 === 0))
    expect(across).toBeLessThan(0.7)
    expect(photo.extent.x).toBeLessThan(photo.extent.y)
  })

  it('says a picture the hive does not hold is missing, and asks for it again when the scene says something changed', async () => {
    const gone = new Set([TALL])
    const load = loader(gone)
    const stand = standInScene({}, [TALL])
    const photo = makeWith(stand.scene, {}, load)
    await arrive()
    expect(photo.shown.state).toBe('missing')
    // Made again (a still's second cast), it says so from its first frame, and asks again behind it.
    const again = makeWith(stand.scene, {}, load)
    expect(again.shown.state).toBe('missing')
    await arrive()
    expect(load.asked.length).toBe(2)
    again.dispose()
    gone.clear()
    stand.change({})
    // Still said missing while it is asked again; shown once it has come.
    expect(photo.shown.state).toBe('missing')
    await arrive()
    expect(photo.shown.state).toBe('picture')
    expect(load.asked.length).toBe(3)
  })

  it('a picture put in the entry is shown at once; the one shown stays shown when another is taken away', async () => {
    const stand = standInScene({}, [TALL])
    const photo = makeWith(stand.scene)
    await arrive()
    stand.scene.draft.add(PHOTO_DRAFT_WORD, WIDE)
    await arrive()
    expect(photo.shown).toEqual({ state: 'picture', sig: WIDE, at: 1, count: 2 })
    stand.scene.draft.set(PHOTO_DRAFT_WORD, [WIDE])
    expect(photo.shown).toEqual({ state: 'picture', sig: WIDE, at: 0, count: 1 })
    // What is not a signature is never shown, and each is shown once.
    stand.scene.draft.set(PHOTO_DRAFT_WORD, ['not a picture', WIDE, WIDE.toUpperCase(), 42])
    expect(photo.shown.count).toBe(1)
  })

  it('made a second time, shows a picture once drawn from its first frame, as a still\'s second cast is made', async () => {
    const stand = standInScene({}, [TALL])
    const first = makeWith(stand.scene)
    await arrive()
    const load = loader()
    const second = makeWith(stand.scene, {}, load)
    expect(second.shown.state).toBe('picture')
    expect(load.asked).toEqual([])
    // One texture, however many frames show it: the picture, and the glass's sheen.
    expect(decorTextureCache().stats.held).toBe(2)
    first.dispose()
    second.dispose()
    expect(decorTextureCache().stats.held).toBe(0)
    expect(photoSource(TALL, 1024)).toEqual({ painter: 'journal.photo.picture', picture: TALL, edge: 1024 })
  })

  it('in the room, a press steps one press in; up close, a press shows the next picture, round to the first', async () => {
    const stand = standInScene({}, [TALL, WIDE, THIRD])
    const photo = makeWith(stand.scene)
    await arrive()
    const [look, next, choose] = photo.acts
    expect(look!.key).toBe(PHOTO_KEYS.look)
    expect(next!.key).toBe(PHOTO_KEYS.next)
    expect(choose!.key).toBe(PHOTO_KEYS.choose)
    // With no chooser lent, choosing is not offered.
    expect(choose!.ready!()).toBe(false)
    expect(look!.ready!()).toBe(true)
    expect(next!.ready!()).toBe(true)
    // It shows the last put there first.
    expect(photo.shown.at).toBe(0)
    expect(photo.tap!(partOf(photo, 'glass') as unknown as P.Container3D)).toBeUndefined()
    expect(stand.enter).toHaveBeenCalledTimes(1)
    expect(photo.shown.at).toBe(0)
    stand.change({ level: 1 })
    expect(look!.ready!()).toBe(false)
    photo.tap!(partOf(photo, 'glass') as unknown as P.Container3D)
    photo.tap!(partOf(photo, 'moulding') as unknown as P.Container3D)
    expect(stand.enter).toHaveBeenCalledTimes(1)
    expect(photo.shown.at).toBe(2)
    photo.tap!(partOf(photo, 'glass') as unknown as P.Container3D)
    expect(photo.shown.at).toBe(0)
    await arrive()
    expect(photo.shown.state).toBe('picture')
  })

  it('with one picture or none, has no next to show; with no scene, nowhere to step', () => {
    const one = makeWith(standInScene({}, [TALL]).scene)
    expect(one.acts[1]!.ready!()).toBe(false)
    const bare = makeWith(undefined)
    expect(bare.acts[0]!.ready!()).toBe(false)
    expect(bare.tap!(partOf(bare, 'glass') as unknown as P.Container3D)).toBeUndefined()
  })

  it('rises a little under the pointer, and is raised and turned toward the viewer in the hand', () => {
    const stand = standInScene({ calm: true })
    const photo = makeWith(stand.scene)
    const pose = poseOf(photo)
    const rest = { z: pose.position.z, tilt: pose.rotation.x }
    expect(rest.tilt).toBeCloseTo(PROP_TILT, 9)
    photo.hovered(true)
    expect(photo.posture).toBe('hovered')
    expect(pose.position.z).toBeGreaterThan(rest.z)
    const hovered = pose.position.z
    photo.carried(true)
    expect(photo.posture).toBe('carried')
    expect(pose.position.z).toBeGreaterThan(hovered)
    photo.carried(false)
    photo.hovered(false)
    expect(photo.posture).toBe('rest')
    expect(pose.position.z).toBeCloseTo(rest.z, 9)
    expect(pose.rotation.x).toBeCloseTo(rest.tilt, 9)
  })

  it('moves over the settle time, and with less motion asked for every move arrives at once and nothing hops', async () => {
    const stand = standInScene({}, [])
    const photo = makeWith(stand.scene)
    const pose = poseOf(photo)
    photo.update(0.016, 10)
    photo.carried(true)
    photo.update(0.016, 10 + MOTION.settle / 2000)
    const half = pose.position.z
    photo.update(0.016, 10 + MOTION.settle / 1000 + 0.01)
    expect(half).toBeLessThan(pose.position.z)
    photo.carried(false)
    photo.update(0.016, 20)
    // A new picture arriving hops once.
    stand.scene.draft.add(PHOTO_DRAFT_WORD, TALL)
    await arrive()
    const lying = poseOf(photo).position.z
    photo.update(0.016, 20 + MOTION.settle / 2000)
    expect(poseOf(photo).position.z).toBeGreaterThan(lying)
    photo.update(0.016, 21)
    expect(poseOf(photo).position.z).toBeCloseTo(lying, 9)

    const calm = standInScene({ calm: true })
    const still = makeWith(calm.scene)
    still.update(0.016, 10)
    still.carried(true)
    const at = poseOf(still).position.z
    still.update(0.016, 10.01)
    expect(poseOf(still).position.z).toBe(at)
    calm.scene.draft.add(PHOTO_DRAFT_WORD, WIDE)
    await arrive()
    still.carried(false)
    const settled = poseOf(still).position.z
    still.update(0.016, 10.05)
    expect(poseOf(still).position.z).toBe(settled)
  })

  it('changes only the fields given, ignores a value its field refuses, and says the props it shows', () => {
    const photo = makeWith(standInScene().scene)
    photo.set({ moulding: 'gilt' })
    expect(photo.showing).toEqual({ moulding: 'gilt', mat: true, shape: 'auto' })
    photo.set({ shape: 'sideways' as never })
    expect(photo.showing).toEqual({ moulding: 'gilt', mat: true, shape: 'auto' })
    photo.set({ mat: false })
    expect(partOf(photo, 'mat')).toBeUndefined()
    photo.set({ mat: true, shape: 'landscape' })
    expect(partOf(photo, 'mat')).toBeDefined()
    expect(photo.extent.x).toBeGreaterThan(photo.extent.y)
  })

  it('is made again when its place changes: face up on the shelf, leaning on its strut at its place, laid back up close', () => {
    const stand = standInScene({ anchor: 'shelf' })
    const photo = makeWith(stand.scene)
    expect(poseOf(photo).rotation.x).toBe(0)
    const lying = photo.extent
    stand.change({ anchor: 'frame' })
    expect(poseOf(photo).rotation.x).toBeCloseTo(PROP_TILT, 9)
    expect(photo.extent.z).toBeGreaterThan(lying.z * 4)
    stand.change({ level: 1 })
    expect(poseOf(photo).rotation.x).toBeCloseTo(CLOSE_TILT, 9)
    expect(poseOf(photo).position.z).toBeCloseTo(0, 9)
    stand.change({ look: lookWith(EVENING_LOOK), tier: 'low' })
    expect(partOf(photo, 'moulding')).toBeDefined()
  })

  it('asks the scene to choose a picture: one press on an empty frame, a press up close with none to cycle, and by its act', () => {
    const stand = standInScene({}, [], { chooser: true })
    const photo = makeWith(stand.scene)
    const choose = photo.acts.find(act => act.key === PHOTO_KEYS.choose)!
    expect(choose.ready!()).toBe(true)
    photo.tap!(partOf(photo, 'picture') as unknown as P.Container3D)
    expect(stand.choosePicture).toHaveBeenCalledWith(PHOTO_DRAFT_WORD)
    expect(stand.enter).not.toHaveBeenCalled()
    choose.run()
    expect(stand.choosePicture).toHaveBeenCalledTimes(2)
    // One picture: a press steps in; up close a press asks for another.
    const one = standInScene({}, [TALL], { chooser: true })
    const single = makeWith(one.scene)
    single.tap!(partOf(single, 'glass') as unknown as P.Container3D)
    expect(one.enter).toHaveBeenCalledTimes(1)
    one.change({ level: 1 })
    single.tap!(partOf(single, 'glass') as unknown as P.Container3D)
    expect(one.choosePicture).toHaveBeenCalledTimes(1)
    // Full: nothing more to choose.
    const full = makeWith(standInScene({}, Array.from({ length: PHOTO_MOST }, (_, i) => i.toString(16).padStart(64, '0')), { chooser: true }).scene)
    expect(full.acts.find(act => act.key === PHOTO_KEYS.choose)!.ready!()).toBe(false)
  })

  it('up close with nothing to cycle and no chooser, a press is still felt: it settles once, and not under calm', () => {
    const stand = standInScene({ level: 1 }, [TALL])
    const photo = makeWith(stand.scene)
    photo.update(0.016, 30)
    const rest = poseOf(photo).position.z
    photo.tap!(partOf(photo, 'glass') as unknown as P.Container3D)
    photo.update(0.016, 30 + MOTION.settle / 2000)
    expect(poseOf(photo).position.z).toBeGreaterThan(rest)
    photo.update(0.016, 32)
    expect(poseOf(photo).position.z).toBeCloseTo(rest, 9)
    const calm = standInScene({ level: 1, calm: true }, [TALL])
    const still = makeWith(calm.scene)
    still.update(0.016, 30)
    const at = poseOf(still).position.z
    still.tap!(partOf(still, 'glass') as unknown as P.Container3D)
    still.update(0.016, 30 + MOTION.settle / 2000)
    expect(poseOf(still).position.z).toBe(at)
  })

  it('pencils which picture of how many on its mat, where it holds more than one and has a mat; its glass wears a sheen', async () => {
    const stand = standInScene({}, [TALL, WIDE])
    const photo = makeWith(stand.scene)
    await arrive()
    expect(partOf(photo, 'count')).toBeDefined()
    expect(partOf(photo, 'sheen')).toBeDefined()
    expect(partOf(photo, 'sheen')!.material.options['alphaMode']).toBe('blend')
    const shownCount = (): unknown => (partOf(photo, 'count')!.material.options['baseColorTexture'] as { label?: string } | undefined)
    const before = shownCount()
    photo.next()
    await arrive()
    expect(shownCount()).not.toBe(before)
    photo.set({ mat: false })
    expect(partOf(photo, 'count')).toBeUndefined()
    const single = makeWith(standInScene({}, [TALL]).scene)
    expect(partOf(single, 'count')).toBeUndefined()
    expect(single.textureBytes).toBeLessThan(TEXTURE_BUDGET)
  })

  it('paints its card again in the new language when the language changes', () => {
    const stand = standInScene()
    const photo = makeWith(stand.scene)
    const card = partOf(photo, 'picture')!.material
    stand.speak(key => (key === photoWaitingKey('empty') ? WORDS['ja']![key]! : key))
    stand.change({ locale: 'ja' })
    const after = partOf(photo, 'picture')!.material
    expect(after).not.toBe(card)
    expect(card.destroyed).toBe(1)
    // And again where only the words changed, the locale left as it was.
    stand.speak(key => (key === photoWaitingKey('empty') ? WORDS['de']![key]! : key))
    stand.change({})
    expect(partOf(photo, 'picture')!.material).not.toBe(after)
  })

  it('a making that fails leaves nobody listening and nothing held', () => {
    const stand = standInScene({}, [])
    Geometry3D.failing = 1
    expect(() => makeWith(stand.scene)).toThrow()
    expect(stand.listeners.size).toBe(0)
    expect(stand.drafts.size).toBe(0)
    // Shapes and materials all let go (a painting given back stays warm in the shared cache).
    expect(madeThings.filter(thing => (thing instanceof Made || thing instanceof Geometry3D) && thing.destroyed === 0)).toEqual([])
  })

  it('a remaking that fails keeps what it showed, and lets go of what it had begun', () => {
    const stand = standInScene({}, [])
    const photo = makeWith(stand.scene)
    const moulding = partOf(photo, 'moulding')!
    madeThings = []
    Geometry3D.failing = 1
    expect(() => stand.change({ look: lookWith(EVENING_LOOK) })).not.toThrow()
    expect(partOf(photo, 'moulding')).toBe(moulding)
    expect((moulding.material as unknown as { destroyed: number }).destroyed).toBe(0)
    expect(madeThings.filter(thing => (thing instanceof Made || thing instanceof Geometry3D) && thing.destroyed === 0)).toEqual([])
    Geometry3D.failing = 1
    expect(() => photo.set({ moulding: 'gilt' })).not.toThrow()
    expect(photo.showing.moulding).toBe('walnut')
    expect(partOf(photo, 'moulding')).toBe(moulding)
    // And it is made again once it can be.
    stand.change({ tier: 'mid' })
    expect(partOf(photo, 'moulding')).not.toBe(moulding)
  })

  it('lets go of everything it made, once, however often it is told to', async () => {
    const stand = standInScene({}, [TALL, WIDE])
    const photo = makeWith(stand.scene)
    await arrive()
    photo.next()
    await arrive()
    photo.set({ moulding: 'pale', mat: false })
    const node = photo.node as unknown as Node3D
    photo.dispose()
    photo.dispose()
    expect(node.destroyed).toBe(1)
    expect(stand.listeners.size).toBe(0)
    expect(stand.drafts.size).toBe(0)
    // What the cache keeps warm is its own, given back: nothing is held.
    expect(decorTextureCache().stats.held).toBe(0)
    decorTextureCache().clear()
    expect(madeThings.filter(thing => thing.destroyed === 0)).toEqual([])
    photo.update(0.016, 5)
    photo.carried(true)
    expect(photo.posture).toBe('rest')
  }, 60_000)
})

// ── its words ─────────────────────────────────────────────────────────

describe('the photo frame\'s words', () => {
  const locales = shippedLocales(paths.catalogs)
  const REFUSALS: readonly PictureRefusal[] = ['notPicture', 'tooLarge', 'unreadable', 'noStore']

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the frame uses, every value of every prop, every refusal, and nothing more, all under journal.photo', () => {
    const used = [
      PHOTO_KEYS.label, PHOTO_KEYS.short, PHOTO_KEYS.hint, PHOTO_KEYS.look, PHOTO_KEYS.next, PHOTO_KEYS.choose, PHOTO_KEYS.count,
      ...(['empty', 'loading', 'missing'] as const).map(photoWaitingKey),
      ...PHOTO_MOULDINGS.map(moulding => photoChoiceKey('moulding', moulding)),
      ...PHOTO_SHAPES.map(shape => photoChoiceKey('shape', shape)),
      photoChoiceKey('mat', true), photoChoiceKey('mat', false),
      ...REFUSALS.map(photoRefusalKey),
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.photo.')).toBe(true)
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of [PHOTO_KEYS.hint, photoWaitingKey('empty'), photoRefusalKey('tooLarge')]) {
        expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
      }
    }
  })

  it('reads how it is set, in the participant\'s language where the scene has the words, and never a bare key', () => {
    expect(photoDescribed({ moulding: 'walnut', mat: true, shape: 'auto' })).toBe('walnut frame, with a paper mat, turned to suit the picture')
    const japanese = (key: string): string => WORDS['ja']![key] ?? key
    expect(photoDescribed({ moulding: 'gilt', mat: false, shape: 'landscape' }, japanese))
      .toBe([WORDS['ja']!['journal.photo.moulding.gilt'], WORDS['ja']!['journal.photo.mat.off'], WORDS['ja']!['journal.photo.shape.landscape']].join(', '))
    expect(photoWord(PHOTO_KEYS.label, key => key)).toBe('a photo frame')
    expect(photoWord(photoWaitingKey('empty'))).toBe('Add a picture of the smoke')
    // It names no gesture a phone or a keyboard lacks, in any language.
    for (const locale of locales) expect(WORDS[locale]![photoWaitingKey('empty')]).not.toMatch(/drop|ドロップ|拖放|suelta|أفلت|solte|déposez|ablegen|leg .* ab|끌어다|перетащ|छोड़|jatuhkan|bırak|lascia/i)
    // The count, filled, in English and in the scene's words.
    expect(photoCount(1, 3)).toBe('2 of 3')
    expect(photoCount(0, 2, (key, params) => (WORDS['de']![key] ?? key).replace('{at}', String(params?.['at'])).replace('{count}', String(params?.['count'])))).toBe('1 von 2')
  })
})

// ── its bee ───────────────────────────────────────────────────────────

describe('the photo frame\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the word with its role, and brings the frame only when the registry is asked to', async () => {
    await import('./photo.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['photo'])
    expect(registry.roleOf('photo')).toBe('frame')
    expect(registry.named('photo')).toBeUndefined()

    const [brought] = await registry.load(['photo'])
    expect(brought?.name).toBe('photo')
    expect(brought?.label).toBe(photoDecor.label)
    expect(decorRole(brought!)).toBe('frame')
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./photo.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.PhotoDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its directory ─────────────────────────────────────────────────────

describe('the photo frame\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['photo.drone.ts', 'photo-decor.ts', 'photo.fixtures.ts', 'photo.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the frame\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'photo.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./photo-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact, and no renderer at load, and never reaches a store', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      const source = readFileSync(path, 'utf8')
      const loads = loadedAtLoad(source)
      expect(loads.filter(spec => spec === 'pixi.js' || spec.startsWith('@pixi/')), path).toEqual([])
      // Its pictures come through the scene, by signature; never a store of its own.
      expect(source, path).not.toMatch(/@hypercomb\.social\/Store|getDirectory\s*\(|holdPicture\s*\(/)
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
