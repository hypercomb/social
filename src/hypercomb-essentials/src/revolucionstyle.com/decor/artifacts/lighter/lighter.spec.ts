// revolucionstyle.com/decor/artifacts/lighter/lighter.spec.ts
//
// THE LIGHTER, AS AN ARTIFACT DIRECTORY (plan 5.1, 9.3, package W2-09). It
// states what the contract asks (a role, a schema, an aspect, a still,
// fixtures) and conforms; its shapes keep the budget and its room holds the
// lid at every angle and the tallest flame; its answers are a sound starter
// list read in the hive's language; its words are a sound fragment in every
// locale; its bee offers the word with its role and brings the lighter only
// when the registry is asked to; and nothing in the directory reaches into
// another artifact or holds a colour of its own.
//
// AND IT IS MADE AND PRESSED, with a lent library that only writes down what
// it was asked (as the pen's and the cigar's specs do): a press strikes it
// (the lid opens, a flame rises, its light warms) and asks to be used; a
// second press, or the burn running out, puts it out and shuts the lid; one
// press deeper its face, its lid and its flame each change and are kept on
// its tile; it is taken in the hand and let go; less motion makes every move
// arrive at once; a change of look makes it again; and letting it go twice is
// safe. What it looks like is proved by stills (the W2-09 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type * as P from '@pixi/3d'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorAsk, type DecorContext, type DecorValue } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { EVENING_LOOK, KEY_FROM, LOOK } from '../../look/journal-look.js'
import { contactShadowLayers, shadowFall } from '../../look/light.js'
import { ASPECT_WORDS, choiceGroupKey, choiceLabelKey } from '../../../journal/choices/choice-list.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import {
  FLAME_LIGHT, LIGHTER_PART_LABEL, LIGHTER_POSES, LIGHTER_REACH_LABEL, LIGHTER_REST, LIGHTER_SCHEMA, LIGHTER_SHADOWS, LIGHTER_SHADOW_LABEL, LID_MIDDLE, STRIKE,
  lidMiddleAt, lighterDecor, lighterTriangles, makeLighter, type LighterInstance, type LighterProps,
} from './lighter-decor.js'
import {
  CHIMNEY, EAR, FLAME, FLAME_FOOT, LIGHTER, LIGHTER_FACES, LIGHTER_FINISHES, LIGHTER_FLAMES, LID_OPEN, OPEN_SLIDE, PANEL, WHEEL,
  aboutHinge, earOutline, lidBand, lighterEnvelope, lighterRoom, paintChimney, paintFace, paintFlame, slideAt,
} from './lighter-shape.js'
import { lighterFixtures } from './lighter.fixtures.js'
import {
  LIGHTER_KEYS, LIGHT_WORD, lightAnswers, lightStarter, lighterChangeKey, lighterChoiceKey, lighterDescribed, lighterEnglish, lighterWord,
} from './lighter-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/LighterDecorDrone'

/** CT10: what one artifact may draw, and the pictures it may hold. */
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

/** The modules a source runs at load (type-only imports left out). */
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

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words

// ── what it states ────────────────────────────────────────────────────

describe('the lighter', () => {
  it('states its role, its schema, its aspect, its depth and its still, and conforms with its fixtures', () => {
    expect(lighterDecor.name).toBe('light')
    expect(lighterDecor.role).toBe('prop')
    expect(decorRole(lighterDecor)).toBe('prop')
    expect(Object.keys(lighterDecor.schema).sort()).toEqual(['face', 'finish', 'flame'])
    expect(decorDefaults(LIGHTER_SCHEMA)).toEqual({ finish: 'polished', face: 'diamond', flame: 'soft' })
    expect(lighterDecor.depth).toBe('light')
    expect(lighterDecor.still).toEqual({ at: 0.6 })
    expect(lighterDecor.aspect?.partKey).toBe(LIGHTER_KEYS.part)
    expect(lighterDecor.aspect?.part).toBe('Light')
    expect(conformDecor(lighterDecor, lighterFixtures)).toEqual([])
  })

  it('carries an aspect the journal knows', () => {
    expect((ASPECT_WORDS as readonly string[]).includes(LIGHT_WORD)).toBe(true)
  })

  it('shows every finish, every face and both flames among its fixtures', () => {
    const shown = (field: keyof LighterProps): string[] =>
      [...new Set(lighterFixtures.map(fixture => ({ ...decorDefaults(LIGHTER_SCHEMA), ...fixture.props })[field]))].sort()
    expect(shown('finish')).toEqual([...LIGHTER_FINISHES].sort())
    expect(shown('face')).toEqual([...LIGHTER_FACES].sort())
    expect(shown('flame')).toEqual([...LIGHTER_FLAMES].sort())
  })

  it('never sways on its own, and faces the front from a little above', () => {
    expect(LIGHTER_REST).toEqual({ yaw: 0, pitch: 0.18, sway: 0 })
  })

  it('is called and explained by its own keys, in its own English', () => {
    expect(lighterDecor.labelKey).toBe(LIGHTER_KEYS.label)
    expect(lighterDecor.hintKey).toBe(LIGHTER_KEYS.hint)
    expect(lighterDecor.label).toBe('a lighter')
    expect(lighterDecor.hint).toMatch(/^Press the lighter to strike a flame/)
  })
})

// ── its shape ─────────────────────────────────────────────────────────

describe('the lighter\'s shape', () => {
  it('is a pocket lighter\'s size, in centimetres', () => {
    expect(LIGHTER.width).toBeGreaterThan(3.4)
    expect(LIGHTER.width).toBeLessThan(4.2)
    expect(LIGHTER.case + LIGHTER.seam + LIGHTER.lid).toBeGreaterThan(4.6)
    expect(LIGHTER.case + LIGHTER.seam + LIGHTER.lid).toBeLessThan(5.8)
  })

  it('takes a room that holds the lid at every angle it swings through and the tallest flame', () => {
    const box = lighterEnvelope()
    const room = lighterRoom()
    const half = LIGHTER.width / 2, top = LIGHTER.case + LIGHTER.seam + LIGHTER.lid
    const left = room.centre.x - room.extent.x / 2, right = room.centre.x + room.extent.x / 2
    for (let step = 0; step <= 40; step++) {
      const open = step / 40
      // As it opens it moves over (`slideAt`): case and lid both stay in the room.
      const slide = slideAt(open)
      for (const x of [-half, half]) {
        expect(x + slide).toBeGreaterThanOrEqual(left - 1e-6)
        expect(x + slide).toBeLessThanOrEqual(right + 1e-6)
      }
      for (const [x, y] of [[-half, LIGHTER.case], [half, top], [-half, top]] as const) {
        const at = aboutHinge(x, y, LID_OPEN * open)
        expect(at.x + slide).toBeGreaterThanOrEqual(left - 0.05)
        expect(at.x + slide).toBeLessThanOrEqual(right + 0.05)
        expect(at.y).toBeLessThanOrEqual(box.max.y + 0.05)
      }
    }
    for (const flame of LIGHTER_FLAMES) expect(FLAME_FOOT.y + FLAME[flame].length).toBeLessThanOrEqual(box.max.y)
    // No wider than the lid's swing needs: moving over is what fits it.
    expect(room.extent.x).toBeCloseTo(box.max.x - box.min.x, 2)
    expect(room.extent.z).toBeGreaterThan(LIGHTER.depth)
  })

  it('rests shut in the middle of its room, and moves over as it opens, so open it is in the middle too', () => {
    const room = lighterRoom()
    const box = lighterEnvelope()
    expect(room.centre.x).toBe(0)
    expect(slideAt(0)).toBeCloseTo(0, 9)
    expect(slideAt(1)).toBeCloseTo(-OPEN_SLIDE, 9)
    expect(OPEN_SLIDE).toBeGreaterThan(0)
    // Open, the case and its lid together are centred: their box, moved over, is even about the middle.
    expect(box.min.x + slideAt(1)).toBeCloseTo(-(box.max.x + slideAt(1)), 6)
  })

  it('holds its wheel between two ears on a rivet, just right of the chimney, its knurl clear above them', () => {
    const ear = earOutline()
    expect(WHEEL.x - WHEEL.radius).toBeGreaterThan(CHIMNEY.right)
    expect(ear.x0).toBeLessThan(CHIMNEY.right)
    expect(ear.x1).toBeGreaterThan(WHEEL.x)
    expect(ear.y1).toBeGreaterThan(WHEEL.y)
    expect(ear.y1).toBeLessThan(WHEEL.y + WHEEL.radius * 0.5)
    // Between the ears, which are the chimney's front and back walls.
    expect(WHEEL.thickness).toBeLessThan(CHIMNEY.front - CHIMNEY.back - 2 * EAR.thick)
    expect(WHEEL.thickness).toBeGreaterThan((CHIMNEY.front - CHIMNEY.back) / 2)
    // Clear of the hinge.
    expect(ear.x1).toBeLessThan(LIGHTER.width / 2 - 0.3)
  })

  it('opens its lid away from the chimney, standing up on its right', () => {
    const corner = aboutHinge(-LIGHTER.width / 2, LIGHTER.case + LIGHTER.lid, LID_OPEN)
    expect(corner.x).toBeGreaterThan(LIGHTER.width / 2)
  })

  it('keeps its panel below the band its lid wears, so the lid\'s face is pattern only', () => {
    expect(PANEL.y + PANEL.halfTall + PANEL.rim).toBeLessThan(lidBand())
  })

  it('paints its face, its chimney and its flames as whole pictures, for every finish, face and flame', () => {
    for (const finish of LIGHTER_FINISHES) for (const face of LIGHTER_FACES) {
      const painted = paintFace(32, face, finish, LOOK)
      expect(painted.albedo.length).toBe(32 * 32 * 4)
      expect(painted.relief.every(Number.isFinite)).toBe(true)
      // Brass all over: metal everywhere.
      for (let at = 2; at < painted.metal.length; at += 4) expect(painted.metal[at]).toBe(255)
    }
    const spread = (values: Float32Array): number => Math.max(...values) - Math.min(...values)
    expect(spread(paintFace(64, 'diamond', 'polished', LOOK).relief)).toBeGreaterThan(0.5)

    // Aged, its face is carried: worn bright at its edges and corners, a
    // patina lying unevenly between, and smoother where it is worn.
    const aged = paintFace(64, 'plain', 'aged', LOOK)
    const light = (column: number, row: number): number => {
      const at = (row * 64 + column) * 4
      return aged.albedo[at]! + aged.albedo[at + 1]! + aged.albedo[at + 2]!
    }
    const rough = (column: number, row: number): number => aged.metal[(row * 64 + column) * 4 + 1]!
    expect(light(0, 18)).toBeGreaterThan(light(24, 18) + 30)
    expect(light(1, 63)).toBeGreaterThan(light(24, 18) + 30)
    expect(rough(0, 18)).toBeLessThan(rough(24, 18))
    const field: number[] = []
    for (let row = 12; row < 26; row++) for (let column = 12; column < 52; column++) field.push(light(column, row))
    expect(Math.max(...field) - Math.min(...field)).toBeGreaterThan(12)
    // New brass is not worn.
    const fresh = paintFace(64, 'plain', 'polished', LOOK)
    expect(fresh.albedo[(18 * 64) * 4]).toBe(fresh.albedo[(18 * 64 + 24) * 4])

    const wall = paintChimney(64, 32, 'satin', LOOK)
    const clear = [...Array(64 * 32).keys()].filter(at => wall[at * 4 + 3] === 0).length
    // Pierced, and mostly wall.
    expect(clear).toBeGreaterThan(0)
    expect(clear).toBeLessThan((64 * 32) / 2)

    for (const flame of LIGHTER_FLAMES) {
      const picture = paintFlame(32, 96, flame, LOOK)
      const alpha = (column: number, row: number): number => picture[(row * 32 + column) * 4 + 3]!
      // Clear at its very tip and its corners, showing in the middle of its body.
      expect(alpha(16, 0)).toBeLessThan(40)
      expect(alpha(0, 95)).toBeLessThan(40)
      expect(alpha(16, 72)).toBeGreaterThan(160)
    }
  }, 60_000)
})

// ── its answers ───────────────────────────────────────────────────────

describe('the lighter\'s answers', () => {
  it('are a sound starter list under the aspect\'s word, each said by its catalog label', () => {
    const list = lightStarter()
    expect(list.word).toBe('light')
    expect(list.values.length).toBeGreaterThanOrEqual(4)
    for (const value of list.values) {
      expect(WORDS['en']![choiceLabelKey('light', value.id)], value.id).toBeTruthy()
      expect(WORDS['en']![choiceGroupKey('light', value.group!)], value.group).toBeTruthy()
    }
    expect(lightAnswers(list)[0]).toEqual({ label: 'Toasted slowly', id: 'toasted-slowly', group: 'How it took' })
    // One question: the page holds one decision for the aspect, so every
    // answer answers the same thing (how the light took).
    expect(new Set(list.values.map(value => value.group))).toEqual(new Set(['how-it-took']))
    expect((lighterDecor.aspect!.choices() as readonly { id?: string }[]).map(choice => choice.id)).toEqual(list.values.map(value => value.id))
  })

  it('read in the hive\'s language where the scene has the words', () => {
    const japanese = (key: string): string => WORDS['ja']![key] ?? key
    expect(lightAnswers(lightStarter(), japanese)[0]!.label).toBe(WORDS['ja']!['journal.choice.light.toasted-slowly'])
  })

  it('refuse a list that is not one', () => {
    expect(() => lightStarter({ kind: 'choice-list', word: 'cut', values: [] })).toThrow()
  })
})

// ── made, with a lent library that only writes down what it was asked ─

class Point3 {
  x = 0; y = 0; z = 0
  set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this }
}
class Vector3 {
  constructor(public x = 0, public y = 0, public z = 0) {}
}
class Box {
  constructor(readonly min: Vector3, readonly max: Vector3) {}
}
class Node3D {
  label = ''
  eventMode = 'auto'
  hitVolume: unknown = null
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
  constructor(options: { geometry: Geometry3D; material: Made; parent?: Node3D; eventMode?: string }) {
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
class Texture {
  destroyed = 0
  constructor(readonly options: { source: unknown }) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, BufferImageSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial, PointLight, Box, Vector3 },
} as unknown as DecorContext

const fullRoad = { ...lent, renderer: { name: 'webgpu' } } as unknown as DecorContext

type Field = 'anchor' | 'level' | 'tier' | 'calm' | 'look'
function standInScene(over: Partial<Record<Field, unknown>> = {}, held: Readonly<Record<string, readonly DecorValue[]>> = {}) {
  const listeners = new Set<() => void>()
  const fields: Record<string, unknown> = { anchor: 'prop', level: 0, tier: 'low', calm: false, look: LOOK, ...over }
  const keep = vi.fn((_props: Readonly<Record<string, DecorValue>>) => undefined)
  const scene = {
    version: 2,
    word: 'light',
    get anchor() { return fields['anchor'] },
    get level() { return fields['level'] },
    get tier() { return fields['tier'] },
    get calm() { return fields['calm'] },
    get look() { return fields['look'] },
    t: (key: string) => key,
    ask: () => undefined,
    hold: () => undefined,
    enter: () => false,
    back: () => undefined,
    draft: { read: (word: string) => held[word] ?? [], add: () => undefined, remove: () => undefined, set: () => undefined, watch: () => () => undefined },
    keep,
    resource: async () => null,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as unknown as DecorScene
  return {
    scene,
    keep,
    listeners,
    change(next: Partial<Record<Field, unknown>>) { Object.assign(fields, next); for (const listener of [...listeners]) listener() },
  }
}

const makeWith = (scene?: DecorScene, props?: Partial<LighterProps>, context: DecorContext = lent): LighterInstance =>
  makeLighter(scene ? { ...context, scene } : context, { ...decorDefaults(LIGHTER_SCHEMA), ...props })

const walk = (node: unknown, take: (at: Node3D) => void): void => {
  const go = (at: Node3D): void => { take(at); for (const child of at.children) go(child) }
  go(node as Node3D)
}
const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  walk(node, at => { if (at instanceof Mesh3D) out.push(at) })
  return out
}
const partOf = (made: LighterInstance, part: string): Mesh3D =>
  meshesOf(made.node).find(mesh => mesh.label === `${LIGHTER_PART_LABEL}${part}`)!
const glowOf = (made: LighterInstance): PointLight => {
  const found: PointLight[] = []
  walk(made.node, at => { if (at instanceof PointLight) found.push(at) })
  return found[0]!
}
/** The flame's node: the veil's parent. */
const flameNode = (made: LighterInstance): Node3D => partOf(made, 'flame').parent!
/** The lid's hinge node: the lid's face hangs from its inner node, which hangs from it. */
const lidNode = (made: LighterInstance): Node3D =>
  meshesOf(made.node).filter(mesh => mesh.label === `${LIGHTER_PART_LABEL}lid`).at(-1)!.parent!.parent!
/** The body: the face hangs from its inner node, which hangs from it. */
const bodyNode = (made: LighterInstance): Node3D => partOf(made, 'face').parent!.parent!
const press = (made: LighterInstance, part: unknown): DecorAsk | void => made.tap!(part as P.Container3D)
const shadowOf = (made: LighterInstance, name: string): Node3D => {
  let found: Node3D | undefined
  walk(made.node, at => { if (at.label === `${LIGHTER_SHADOW_LABEL}${name}`) found = at })
  return found!
}
const reachOf = (made: LighterInstance): Node3D => {
  let found: Node3D | undefined
  walk(made.node, at => { if (at.label === LIGHTER_REACH_LABEL) found = at })
  return found!
}
/** The node that moves over as the lid opens: the body's parent. */
const slideNode = (made: LighterInstance): Node3D => bodyNode(made).parent!
const strikeAct = (made: LighterInstance) => made.acts.find(act => act.key === LIGHTER_KEYS.strike)!

describe('the lighter, made', () => {
  beforeEach(() => {
    madeThings = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('is made, stepped, set to every fixture and back, and let go twice, when lent the libraries', () => {
    expect(conformDecor(lighterDecor, lighterFixtures, { context: lent })).toEqual([])
    expect(conformDecor(lighterDecor, lighterFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(lighterDecor, lighterFixtures, { context: { ...fullRoad, scene: standInScene({ tier: 'high', anchor: 'shelf' }).scene } })).toEqual([])
  }, 120_000)

  it('keeps the triangle budget at every tier, for both flames', () => {
    for (const tier of ['low', 'mid', 'high'] as const) for (const flame of LIGHTER_FLAMES) {
      const count = lighterTriangles({ ...fullRoad, scene: standInScene({ tier }).scene }, { flame })
      expect(count, `${tier} ${flame}`).toBeLessThanOrEqual(TRIANGLE_BUDGET)
      expect(count).toBeGreaterThan(500)
    }
  }, 60_000)

  it('keeps its pictures within the texture budget at the high tier', () => {
    const made = makeWith(standInScene({ tier: 'high' }).scene, {}, fullRoad)
    expect(made.textureBytes).toBeGreaterThan(0)
    expect(made.textureBytes).toBeLessThanOrEqual(TEXTURE_BUDGET)
    made.dispose()
  })

  it('a press strikes it: the lid opens, the flame rises and warms, and it asks to be used', () => {
    const { scene, keep } = standInScene()
    const made = makeWith(scene)
    made.update(0, 1)
    expect(made.lit).toBe(false)
    expect(flameNode(made).visible).toBe(false)
    expect(glowOf(made).intensity).toBe(0)
    expect(press(made, partOf(made, 'case'))).toBe('use')
    expect(made.lit).toBe(true)
    made.update(0.016, 1 + STRIKE.flame.from + STRIKE.flame.span + 0.1)
    expect(lidNode(made).rotation.z).toBeCloseTo(LID_OPEN, 4)
    expect(flameNode(made).visible).toBe(true)
    expect(glowOf(made).intensity).toBeGreaterThan(FLAME_LIGHT.intensity * 0.5)
    // Lit, it rises a hair off the desk.
    expect(bodyNode(made).position.z).toBeGreaterThan(0)
    expect(keep).not.toHaveBeenCalled()
    made.dispose()
  })

  it('a second press puts it out and shuts the lid, asking nothing', () => {
    const made = makeWith(standInScene().scene)
    made.update(0, 0)
    press(made, partOf(made, 'case'))
    made.update(0.016, 1)
    expect(press(made, partOf(made, 'flame'))).toBeUndefined()
    expect(made.lit).toBe(false)
    made.update(0.016, 3)
    expect(lidNode(made).rotation.z).toBeCloseTo(0, 6)
    expect(flameNode(made).visible).toBe(false)
    made.dispose()
  })

  it('goes out by itself when its burn runs out', () => {
    const made = makeWith(standInScene().scene)
    made.update(0, 0)
    made.acts.find(act => act.key === LIGHTER_KEYS.strike)!.run()
    made.update(0.016, STRIKE.burn - 0.1)
    expect(made.lit).toBe(true)
    made.update(0.016, STRIKE.burn + 2)
    expect(made.lit).toBe(false)
    expect(lidNode(made).rotation.z).toBeCloseTo(0, 6)
    made.dispose()
  })

  it('names its acts: strike when it is out, close when it burns', () => {
    const made = makeWith(standInScene().scene)
    const ready = (key: string): boolean => made.acts.find(act => act.key === key)!.ready!()
    expect(ready(LIGHTER_KEYS.strike)).toBe(true)
    expect(ready(LIGHTER_KEYS.close)).toBe(false)
    made.acts.find(act => act.key === LIGHTER_KEYS.strike)!.run()
    expect(ready(LIGHTER_KEYS.strike)).toBe(false)
    expect(ready(LIGHTER_KEYS.close)).toBe(true)
    made.acts.find(act => act.key === LIGHTER_KEYS.close)!.run()
    expect(made.lit).toBe(false)
    for (const act of made.acts) expect(act.label).toBe(lighterEnglish(act.key))
    made.dispose()
  })

  it('one press deeper, its face, its lid and its flame each change, hop, and are kept on its tile', () => {
    const { scene, keep } = standInScene({ level: 1 })
    const made = makeWith(scene)
    made.update(0, 0)
    expect(press(made, partOf(made, 'face'))).toBeUndefined()
    expect(keep).toHaveBeenLastCalledWith({ face: 'lines' })
    expect(press(made, partOf(made, 'lid'))).toBeUndefined()
    expect(keep).toHaveBeenLastCalledWith({ finish: 'satin' })
    // The flame changes only while it burns; out, a press on the case lights
    // it, and one press deeper that asks nothing of the entry.
    expect(press(made, partOf(made, 'case'))).toBeUndefined()
    made.update(0.016, 1)
    expect(press(made, partOf(made, 'flame'))).toBeUndefined()
    expect(keep).toHaveBeenLastCalledWith({ flame: 'jet' })
    expect(made.lit).toBe(true)
    made.update(0.016, 1 + 0.11)
    expect(bodyNode(made).position.z).toBeGreaterThan(LIGHTER_POSES.lit.lift)
    expect(made.acts.map(act => act.key)).toEqual(expect.arrayContaining((['finish', 'face', 'flame'] as const).map(field => lighterChangeKey(field))))
    made.dispose()
  })

  it('a value its field refuses changes nothing, and a change makes it again, letting the old go', () => {
    const made = makeWith(standInScene().scene)
    const before = madeThings.length
    made.set({ finish: 'chrome' as never })
    expect(madeThings.length).toBe(before)
    made.set({ face: 'plain' })
    expect(madeThings.length).toBeGreaterThan(before)
    expect(madeThings.slice(0, before).every(thing => thing.destroyed > 0)).toBe(true)
    made.dispose()
  })

  it('rises under the pointer, is held higher in the hand, and comes back to the desk', () => {
    const made = makeWith(standInScene().scene)
    made.update(0, 0)
    made.hovered(true)
    made.update(0.016, 1)
    expect(made.hand).toBe('hover')
    expect(bodyNode(made).position.z).toBeCloseTo(LIGHTER_POSES.hover.lift, 4)
    made.carried(true)
    made.update(0.016, 2)
    expect(made.hand).toBe('carried')
    expect(bodyNode(made).position.z).toBeCloseTo(LIGHTER_POSES.carried.lift, 4)
    // Carried, hovering is not its to change.
    made.hovered(false)
    expect(made.hand).toBe('carried')
    made.carried(false)
    made.update(0.016, 3)
    expect(bodyNode(made).position.z).toBeCloseTo(0, 4)
    made.dispose()
  })

  it('with less motion, every move arrives at once and the flame stands still', () => {
    const made = makeWith(standInScene({ calm: true }).scene)
    made.update(0, 0)
    press(made, partOf(made, 'case'))
    expect(lidNode(made).rotation.z).toBeCloseTo(LID_OPEN, 6)
    expect(flameNode(made).visible).toBe(true)
    made.update(0.016, 0.5)
    const first = flameNode(made).scale.y
    made.update(0.016, 0.77)
    expect(flameNode(made).scale.y).toBe(first)
    made.dispose()
  })

  it('is made again when the look changes, and stops listening when let go', () => {
    const stand = standInScene()
    const made = makeWith(stand.scene)
    const before = madeThings.length
    stand.change({ look: EVENING_LOOK })
    expect(madeThings.length).toBeGreaterThan(before)
    made.dispose()
    made.dispose()
    expect(stand.listeners.size).toBe(0)
    expect(madeThings.every(thing => thing.destroyed > 0)).toBe(true)
  })

  it('opened, its lid\'s shadow lies under the turned lid and falls away from the key, as the case\'s does', () => {
    const made = makeWith(standInScene().scene)
    made.update(0, 0)
    press(made, partOf(made, 'case'))
    made.update(0.016, STRIKE.lid + 0.2)
    expect(lidNode(made).rotation.z).toBeCloseTo(LID_OPEN, 4)
    const lid = shadowOf(made, 'lid'), lying = shadowOf(made, 'case')
    // Under the lid's middle, wherever it has turned to.
    const middle = lidMiddleAt(LID_OPEN)
    expect(lid.position.x).toBeCloseTo(middle.x, 6)
    expect(lid.position.y).toBeCloseTo(middle.y, 6)
    expect(middle.x).toBeGreaterThan(LID_MIDDLE.x + 1)
    // Each layer's footprint turned with the lid, its place (the way it
    // falls) in the desk's frame: what the room's key throws, unturned.
    const fall = (height: number) => shadowFall(KEY_FROM, height)
    const layers = contactShadowLayers({ fall }, LIGHTER_SHADOWS.lid)
    expect(lid.children.length).toBe(layers.length)
    lid.children.forEach((layer, index) => {
      expect(layer.rotation.z).toBeCloseTo(LID_OPEN, 6)
      expect(layer.position.x).toBeCloseTo(layers[index]!.x, 6)
      expect(layer.position.y).toBeCloseTo(layers[index]!.y, 6)
    })
    // So the lid's shadow and the case's fall the same way: away from the
    // key (the key is above and to the left: right and down the desk).
    const away = shadowFall(KEY_FROM, LIGHTER.depth)
    expect(away.x).toBeGreaterThan(0)
    expect(away.y).toBeLessThan(0)
    const penumbra = lid.children.at(-1)!, caseFall = lying.children.at(-1)!
    expect(penumbra.position.x).toBeCloseTo(caseFall.position.x, 6)
    expect(penumbra.position.y).toBeCloseTo(caseFall.position.y, 6)
    const cross = penumbra.position.x * away.y - penumbra.position.y * away.x
    expect(Math.abs(cross)).toBeLessThan(1e-6)
    expect(penumbra.position.x * away.x + penumbra.position.y * away.y).toBeGreaterThan(0)
    // Shut, the footprint is square to the desk again.
    press(made, partOf(made, 'case'))
    made.update(0.016, STRIKE.lid + 3)
    expect(lid.position.y).toBeCloseTo(LID_MIDDLE.y, 6)
    for (const layer of lid.children) expect(layer.rotation.z).toBeCloseTo(0, 6)
    made.dispose()
  })

  it('in the hand its shadow lets go: fainter at its darkest than where it lies, softer, longer and round', () => {
    const fall = (height: number) => shadowFall(KEY_FROM, height)
    const peak = (layers: readonly { alpha: number }[]): number => 1 - layers.reduce((left, layer) => left * (1 - layer.alpha), 1)
    const lying = contactShadowLayers({ fall }, LIGHTER_SHADOWS.case)
    const lifted = contactShadowLayers({ fall }, LIGHTER_SHADOWS.lifted)
    expect(Math.max(...lifted.map(layer => layer.alpha))).toBeLessThan(Math.max(...lying.map(layer => layer.alpha)))
    expect(peak(lifted)).toBeLessThan(peak(lying))
    expect(lifted.every(layer => layer.round)).toBe(true)
    // Its soft edge is wider, and it reaches further from under the lighter.
    const soft = (layer: (typeof lifted)[number]): number => layer.width * (1 - layer.plateau.x)
    expect(soft(lifted.at(-1)!)).toBeGreaterThan(soft(lying.at(-1)!))
    expect(Math.hypot(lifted.at(-1)!.x, lifted.at(-1)!.y)).toBeGreaterThan(Math.hypot(lying.at(-1)!.x, lying.at(-1)!.y))

    // Carried, that is the shadow it shows; set down, the one it lies in.
    const made = makeWith(standInScene().scene)
    made.update(0, 0)
    made.carried(true)
    made.update(0.016, 2)
    expect(shadowOf(made, 'lifted').visible).toBe(true)
    expect(shadowOf(made, 'case').visible).toBe(false)
    made.carried(false)
    made.update(0.016, 4)
    expect(shadowOf(made, 'lifted').visible).toBe(false)
    expect(shadowOf(made, 'case').visible).toBe(true)
    made.dispose()
  })

  it('moves over as its lid opens, and back as it shuts, its place staying where it is', () => {
    const made = makeWith(standInScene().scene)
    made.update(0, 0)
    expect(slideNode(made).position.x).toBeCloseTo(0, 9)
    const reach = reachOf(made)
    const before = { ...reach.position }
    press(made, partOf(made, 'case'))
    made.update(0.016, STRIKE.lid + 0.2)
    expect(slideNode(made).position.x).toBeCloseTo(-OPEN_SLIDE, 6)
    expect(reach.position).toEqual(before)
    made.acts.find(act => act.key === LIGHTER_KEYS.close)!.run()
    made.update(0.016, STRIKE.lid + 3)
    expect(slideNode(made).position.x).toBeCloseTo(0, 9)
    made.dispose()
  })

  it('takes a press anywhere in its place, not only on its brass', () => {
    const made = makeWith(standInScene().scene)
    made.update(0, 0)
    const reach = reachOf(made)
    const room = lighterRoom()
    expect(reach.eventMode).toBe('static')
    expect(meshesOf(made.node)).not.toContain(reach)
    const box = reach.hitVolume as { min: { x: number; y: number }; max: { x: number; y: number } }
    expect(box.max.x - box.min.x).toBeCloseTo(room.extent.x, 6)
    expect(box.max.y - box.min.y).toBeCloseTo(room.extent.y, 6)
    // Laid over the room in the node's frame (the desk is hung at minus the room's middle).
    const desk = reach.parent!
    expect(desk.position.x + (box.min.x + box.max.x) / 2).toBeCloseTo(0, 6)
    expect(desk.position.y + (box.min.y + box.max.y) / 2).toBeCloseTo(0, 6)
    expect(press(made, reach)).toBe('use')
    expect(made.lit).toBe(true)
    made.dispose()
  })

  it('carried, under the pointer, or one press deeper, burns on; set down in the room, goes out its few seconds later', () => {
    const carried = makeWith(standInScene().scene)
    carried.update(0, 0)
    strikeAct(carried).run()
    carried.carried(true)
    for (let time = 0.5; time <= 10; time += 0.5) carried.update(0.5, time)
    expect(carried.lit).toBe(true)
    carried.carried(false)
    carried.update(0.016, 10.1)
    carried.update(0.016, 10.1 + STRIKE.burn - 0.2)
    expect(carried.lit).toBe(true)
    carried.update(0.016, 10.1 + STRIKE.burn + 0.1)
    expect(carried.lit).toBe(false)
    carried.dispose()

    const hovered = makeWith(standInScene().scene)
    hovered.update(0, 0)
    strikeAct(hovered).run()
    hovered.hovered(true)
    hovered.update(0.016, 10)
    expect(hovered.lit).toBe(true)
    hovered.dispose()

    const stand = standInScene({ level: 1 })
    const deep = makeWith(stand.scene)
    deep.update(0, 0)
    strikeAct(deep).run()
    for (let time = 0.5; time <= 10; time += 0.5) deep.update(0.5, time)
    expect(deep.lit).toBe(true)
    // Back in the room (at 10 s), its count starts then.
    stand.change({ level: 0 })
    deep.update(0.016, 10 + STRIKE.burn - 0.2)
    expect(deep.lit).toBe(true)
    deep.update(0.016, 10 + STRIKE.burn + 0.1)
    expect(deep.lit).toBe(false)
    deep.dispose()
  })

  it('asks to be used only in the room, and only while the entry does not say how the light took', () => {
    const fresh = makeWith(standInScene().scene)
    expect(press(fresh, partOf(fresh, 'case'))).toBe('use')
    fresh.dispose()

    const said = makeWith(standInScene({}, { light: ['lit-at-once'] }).scene)
    expect(press(said, partOf(said, 'case'))).toBeUndefined()
    expect(said.lit).toBe(true)
    said.dispose()

    const deep = makeWith(standInScene({ level: 1 }).scene)
    expect(strikeAct(deep).run()).toBeUndefined()
    expect(deep.lit).toBe(true)
    deep.dispose()
  })

  it('one press deeper, changing its flame by name lights it first, so the new flame is seen', () => {
    const { scene, keep } = standInScene({ level: 1 })
    const made = makeWith(scene)
    made.update(0, 0)
    expect(made.lit).toBe(false)
    expect(made.acts.find(act => act.key === lighterChangeKey('flame'))!.run()).toBeUndefined()
    expect(made.lit).toBe(true)
    expect(keep).toHaveBeenLastCalledWith({ flame: 'jet' })
    made.update(0.016, STRIKE.flame.from + STRIKE.flame.span + 0.1)
    expect(flameNode(made).visible).toBe(true)
    made.dispose()
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('the lighter\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the lighter uses, every value of every prop, every answer, and nothing more', () => {
    const list = lightStarter()
    const used = [
      ...Object.values(LIGHTER_KEYS),
      ...LIGHTER_FINISHES.map(option => lighterChoiceKey('finish', option)),
      ...LIGHTER_FACES.map(option => lighterChoiceKey('face', option)),
      ...LIGHTER_FLAMES.map(option => lighterChoiceKey('flame', option)),
      ...(['finish', 'face', 'flame'] as const).map(field => lighterChangeKey(field)),
      ...list.values.map(value => choiceLabelKey('light', value.id)),
      ...[...new Set(list.values.map(value => value.group!))].map(group => choiceGroupKey('light', group)),
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of [LIGHTER_KEYS.hint, LIGHTER_KEYS.strike, lighterChangeKey('flame'), 'journal.choice.light.took-a-few-passes']) {
        expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
      }
    }
  })

  it('reads how it is set, in the participant\'s language where the scene has the words', () => {
    expect(lighterDescribed({ finish: 'aged', face: 'lines', flame: 'jet' })).toBe('aged brass, fine-lined face, jet flame')
    expect(lighterWord(LIGHTER_KEYS.label, key => key)).toBe('a lighter')
  })
})

// ── its bee ───────────────────────────────────────────────────────────

describe('the lighter\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('offers the word with its role, and brings the lighter only when the registry is asked to', async () => {
    await import('./lighter.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['light'])
    expect(registry.roleOf('light')).toBe('prop')
    expect(registry.named('light')).toBeUndefined()

    const [brought] = await registry.load(['light'])
    expect(brought?.name).toBe('light')
    expect(decorRole(brought!)).toBe('prop')
    expect(registry.named('light')).toBe(brought)
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./lighter.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.LighterDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its directory ─────────────────────────────────────────────────────

describe('the lighter\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['lighter.drone.ts', 'lighter-decor.ts', 'lighter.fixtures.ts', 'lighter.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the lighter\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'lighter.drone.ts'), 'utf8')
    expect(loadedAtLoad(bee).sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./lighter-decor.js\')')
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
