// revolucionstyle.com/decor/artifacts/cutter/cutter.spec.ts
//
// THE CUTTER, AS AN ARTIFACT DIRECTORY (plan 5.1, package W2-08), and as the
// `cut` aspect. It states what the contract asks and conforms, made and
// unmade; it stands as a prop under the word `cut`; what it tells the page
// is its starter list, by id, read in the hive's language, and it neither
// writes, lists nor chooses (the choices seam does); it shows what is done
// with it (hover, carried, a press that snips) within the state time, and
// nothing travels when less motion is asked for; what the page says was cut
// lies in its hole, as its data says, in the wrapper's leaf; its shapes fit
// together (a blade's edge clears the hole open and crosses the other shut,
// its top never folds, a cap lies under the lower blade). Its words are in
// all fourteen languages; every colour is the look's; its bee offers the
// word and imports none of its code; nothing here reaches into another
// artifact.
//
// Its answers are pressed out through the real choices seam
// (scene/seams/choices.ts) and the one chosen comes to lie in its hole; what
// it cut is drawn (seen, at its size) once it has come, and not before; its
// touching shadow is its own shape, the hole open and each arm's shadow going
// with its arm.
//
// What it looks like is proved by stills (the W2-08 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorContext, type DecorValue,
} from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { MOTION } from '../../look/journal-look.js'
import { choiceLabelKey, storedValue } from '../../../journal/choices/choice-list.js'
import { writeAspect, type DecorChoice } from '../../kit/decor.js'
import { fragmentProblems } from '../../../journal/words/assemble-words.mjs'
import { CAP_FROM, CAP_LEAF_DEFAULT, CAP_TUMBLE, CUTTER_REST, CUTTER_SCHEMA, cutterDecor, fillerOf, makeCutter, type CutterInstance } from './cutter-decor.js'
import { CUTTER_POSES, SNIP_IN, SNIP_SPAN, capAt, handSpan, poseAt, snipAt } from './cutter-pose.js'
import {
  BLADE, BODY, CAP_HIGH, CAP_LIES, CHEEKS, CUTTER_EXTENT, LIES_TURN, bladeOutline, bladeShape, bodyShape, capShape, cheekShape,
  earTriangles, edgeAt, loopShape, mirrored, reachTurned, roundedRect, roundedRectDistance, signedArea, type ShapeArrays,
} from './cutter-shape.js'
import { ARM_FROM, armFootprint, bodyFootprint, paintFootprintMask } from './cutter-shadow.js'
import {
  CUTTER_KEYS, CUTTER_NAME, CUTTER_WORD_KEYS, capLeftBy, cutAnswers, cutCaps, cutStarter, cutterDescribed, cutterEnglish, cutterWord,
} from './cutter-words.js'
import { cutterFixtures } from './cutter.fixtures.js'
import WORDS from './words/words.json'

// The seam reads the tiles under an aspect's tile through the hive; here
// there are none (as the seal's spec has it).
vi.mock('../../../../commands/trait-read.js', () => ({ childNamesAt: async () => [] as string[] }))
vi.mock('../../../../commands/decoration-kind-index.js', () => ({ titleForLabel: () => '' }))

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/CutterDecorDrone'
// Materials are painted as numbers in jsdom: seconds, not milliseconds.
vi.setConfig({ testTimeout: 120_000 })

const LOCALES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it'] as const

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
class PlaneGeometry extends Shape {}
class Made {
  destroyed = 0
  alpha = 1
  constructor(readonly options: Record<string, unknown> = {}) {
    if (typeof options['alpha'] === 'number') this.alpha = options['alpha']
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
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix {
  a = 1; d = 1
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, BufferImageSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

/** The scene handle as far as the cutter asks: its word, its tier, calm,
 *  and the entry's draft. */
function standInScene(over: Partial<Record<'tier' | 'calm' | 'word', unknown>> = {}, start: Record<string, DecorValue[]> = {}) {
  const watchers = new Set<(word: string) => void>()
  const held = new Map<string, DecorValue[]>(Object.entries(start))
  const set = (word: string, values: readonly DecorValue[]): void => { held.set(word, [...values]); for (const w of watchers) w(word) }
  const writes = { add: 0, remove: 0, set: 0 }
  const scene = {
    version: 4, word: 'cut', anchor: 'prop', level: 0, tier: 'low', calm: false, ...over,
    t: (key: string) => key,
    ask: () => undefined, hold: () => undefined, enter: () => false, back: () => undefined,
    keep: () => undefined,
    watch: () => () => undefined,
    resource: async () => null,
    draft: {
      read: (word: string) => held.get(word) ?? [],
      add: () => { writes.add++ },
      remove: () => { writes.remove++ },
      set: () => { writes.set++ },
      watch: (listener: (word: string) => void) => { watchers.add(listener); return () => watchers.delete(listener) },
    },
  }
  return { scene: scene as unknown as DecorScene, held, set, watchers, writes }
}

const make = (scene?: DecorScene, props?: Parameters<typeof makeCutter>[1]): CutterInstance =>
  makeCutter(scene ? { ...lent, scene } : lent, props)

/** The container that holds the first mesh a label names. */
function holderOf(node: unknown, part: string): Node3D {
  let found: Node3D | null = null
  const walk = (one: Node3D): void => {
    if (found) return
    if (one instanceof Mesh3D && one.label === `journal:cutter:${part}`) { found = one.parent; return }
    for (const child of one.children) walk(child)
  }
  walk(node as Node3D)
  if (!found) throw new Error(`no ${part}`)
  return found
}

/** Every mesh under a node, by the part its label names. */
function partsOf(node: unknown): string[] {
  const out: string[] = []
  const walk = (one: Node3D): void => {
    if (one instanceof Mesh3D && one.label.startsWith('journal:cutter:')) out.push(one.label.slice('journal:cutter:'.length))
    for (const child of one.children) walk(child)
  }
  walk(node as Node3D)
  return out.sort()
}

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'ioc')
})

// ── the artifact ──────────────────────────────────────────────────────

describe('the cutter', () => {
  it('states its word, its role, its schema, its still and its words, and conforms with its fixtures', () => {
    expect(cutterDecor.name).toBe('cut')
    expect(CUTTER_NAME).toBe('cut')
    expect(cutterDecor.role).toBe('prop')
    expect(decorRole(cutterDecor)).toBe('prop')
    expect(Object.keys(cutterDecor.schema)).toEqual(['blade', 'cheeks'])
    expect(decorDefaults(CUTTER_SCHEMA)).toEqual({ blade: 'straight', cheeks: 'walnut' })
    expect(cutterDecor.still).toEqual({ at: 0 })
    expect(cutterDecor.depth).toBeUndefined()
    expect(cutterDecor.labelKey).toBe(CUTTER_KEYS.label)
    expect(cutterDecor.hintKey).toBe(CUTTER_KEYS.hint)
    expect(cutterDecor.label).toBe('a cigar cutter')
    expect(cutterDecor.aspect?.part).toBe('Cut')
    expect(cutterDecor.aspect?.partKey).toBe(CUTTER_KEYS.part)
    expect(cutterDecor.aspect?.names).toBeUndefined()
    expect(conformDecor(cutterDecor, cutterFixtures)).toEqual([])
  })

  it('is made, stepped, set to every fixture and back, handled and let go twice, when lent the libraries', () => {
    expect(conformDecor(cutterDecor, cutterFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(cutterDecor, cutterFixtures, { context: lent })).toEqual([])
  }, 240_000)

  it('is made bare, as a still makes it: no scene, open, at rest, nothing in its hole', () => {
    const made = make()
    expect(made.hand).toBe('rest')
    expect(made.shut).toBe(0)
    expect(made.cap).toBeNull()
    expect(made.portable).toBe(true)
    expect(made.extent).toEqual(CUTTER_EXTENT)
    expect(partsOf(made.node)).toEqual(['blade', 'blade', 'body', 'cheeks', 'loop', 'loop'])
    expect(made.textureBytes).toBeGreaterThan(0)
    // The CT10 budget, counted from what it made: 8 MB of pictures at most.
    expect(made.textureBytes).toBeLessThan(8 * 1024 * 1024)
    made.dispose()
    made.dispose()
    expect((made.node as unknown as Node3D).destroyed).toBe(1)
  })

  it('neither writes, adds nor takes anything from the page: the scene writes what is chosen', () => {
    const stood = standInScene({}, { cut: ['v-cut'] })
    const made = make(stood.scene)
    made.hovered(true)
    made.carried(true)
    made.carried(false)
    expect(made.tap?.(made.node)).toBe('use')
    made.update(1 / 60, 1)
    made.dispose()
    expect(stood.writes).toEqual({ add: 0, remove: 0, set: 0 })
  })
})

// ── what it shows ─────────────────────────────────────────────────────

describe('what it shows, as motion', () => {
  it('rises and tips under the pointer within the state time, and is carried higher over the settle time', () => {
    const made = make(standInScene().scene)
    const body = holderOf(made.node, 'body')
    made.update(0, 1)
    made.hovered(true)
    expect(made.hand).toBe('hover')
    made.update(0, 1 + MOTION.state / 1000)
    expect(body.position.z).toBeCloseTo(CUTTER_POSES.hover.lift)
    expect(body.rotation.x).toBeCloseTo(-CUTTER_POSES.hover.tip)
    made.carried(true)
    expect(made.hand).toBe('carried')
    // Over is not heard while it is carried.
    made.hovered(false)
    expect(made.hand).toBe('carried')
    made.update(0, 1 + MOTION.state / 1000 + MOTION.settle / 1000)
    expect(body.position.z).toBeCloseTo(CUTTER_POSES.carried.lift)
    made.carried(false)
    expect(made.hand).toBe('rest')
    made.update(0, 5)
    expect(body.position.z).toBeCloseTo(0)
    expect(body.rotation.x).toBeCloseTo(0)
    made.dispose()
  })

  it('snips when pressed: the blades cross within the state time and part again, and it asks to be used', () => {
    const made = make(standInScene().scene)
    made.update(0, 2)
    expect(made.tap?.(made.node)).toBe('use')
    made.update(0, 2 + SNIP_IN)
    expect(made.shut).toBeCloseTo(1)
    made.update(0, 2 + SNIP_SPAN + 0.01)
    expect(made.shut).toBe(0)
    made.dispose()
  })

  it('takes every pose at once and does not snip when less motion is asked for', () => {
    const made = make(standInScene({ calm: true }).scene)
    const body = holderOf(made.node, 'body')
    made.update(0, 1)
    made.hovered(true)
    expect(body.position.z).toBeCloseTo(CUTTER_POSES.hover.lift)
    expect(made.tap?.(made.node)).toBe('use')
    made.update(0, 1 + SNIP_IN)
    expect(made.shut).toBe(0)
    made.dispose()
    expect(handSpan('rest', 'hover', true)).toBe(0)
    expect(snipAt(0.05, true)).toBe(0)
    expect(capAt(0, true)).toBe(1)
  })

  it('times every change by the look: hover and press within 130 ms, being carried over 220 ms', () => {
    expect(handSpan('rest', 'hover', false)).toBe(MOTION.state / 1000)
    expect(handSpan('hover', 'carried', false)).toBe(MOTION.settle / 1000)
    expect(SNIP_IN).toBe(MOTION.state / 1000)
    expect(snipAt(SNIP_IN, false)).toBe(1)
    expect(snipAt(SNIP_SPAN, false)).toBe(0)
    const move = { from: CUTTER_POSES.rest, to: CUTTER_POSES.hover, start: 0, span: 0.13 }
    expect(poseAt(move, 0.13)).toEqual(CUTTER_POSES.hover)
    expect(poseAt(move, 0.065).lift).toBeGreaterThan(0)
  })
})

// ── what it cut ───────────────────────────────────────────────────────

describe('what lies in its hole: what the page says was cut', () => {
  it('reads the wrapper as every reader of a wrapper does: by the cigar\'s one shade reader (W3-12 F8)', () => {
    const graded = make(standInScene({}, { cut: ['v-cut'], wrapper: ['Maduro San Andrés'] }).scene)
    expect(graded.cap?.leaf).toBe('maduro')
    graded.dispose()
    // Words that name no shade: the cigar's own default, never a leaf of the cutter's own.
    const unnamed = make(standInScene({}, { cut: ['v-cut'], wrapper: ['Something else'] }).scene)
    expect(unnamed.cap?.leaf).toBe('habano')
    unnamed.dispose()
  })

  it('lies there at once when the page already says, in the wrapper\'s leaf', () => {
    const made = make(standInScene({}, { cut: ['v-cut'], wrapper: ['Maduro'] }).scene)
    expect(made.cap).toEqual({ shape: 'wedge', leaf: 'maduro' })
    expect(made.shut).toBe(0)
    expect(partsOf(made.node)).toContain('cap')
    // Drawn, and at its size: what it cut is seen at once, before any step.
    const lying = holderOf(made.node, 'cap')
    expect(lying.visible).toBe(true)
    expect(lying.scale.x).toBeCloseTo(1)
    expect(lying.rotation.z).toBeCloseTo(CAP_LIES.turn)
    made.update(0, 1)
    expect(lying.visible).toBe(true)
    expect(lying.scale.x).toBeCloseTo(1)
    made.dispose()
  })

  it('snips and tumbles in when the page comes to say it, and goes when the page stops', () => {
    const stood = standInScene()
    const made = make(stood.scene)
    made.update(0, 3)
    expect(made.cap).toBeNull()
    stood.set('cut', ['straight'])
    expect(made.cap).toEqual({ shape: 'disc', leaf: CAP_LEAF_DEFAULT })
    // Not drawn while the blades close on it: it is cut, then it falls.
    const lying = holderOf(made.node, 'cap')
    expect(lying.visible).toBe(false)
    made.update(0, 3 + SNIP_IN)
    expect(made.shut).toBeCloseTo(1)
    expect(lying.visible).toBe(false)
    // Falling as the blades part: smaller and turned further than at rest.
    made.update(0, 3 + SNIP_IN + (SNIP_SPAN - SNIP_IN) * 0.7)
    expect(lying.visible).toBe(true)
    expect(lying.scale.x).toBeGreaterThan(CAP_FROM - 1e-6)
    expect(lying.scale.x).toBeLessThan(1)
    expect(lying.rotation.z).toBeGreaterThan(CAP_LIES.turn)
    expect(lying.rotation.z).toBeLessThanOrEqual(CAP_LIES.turn + CAP_TUMBLE + 1e-6)
    made.update(0, 3 + SNIP_SPAN + 0.01)
    expect(made.shut).toBe(0)
    // Come to lie: drawn, at its size, turned as it lies.
    expect(lying.visible).toBe(true)
    expect(lying.scale.x).toBeCloseTo(1)
    expect(lying.rotation.z).toBeCloseTo(CAP_LIES.turn)
    stood.set('wrapper', ['claro'])
    expect(made.cap).toEqual({ shape: 'disc', leaf: 'claro' })
    stood.set('cut', ['punch'])
    expect(made.cap?.shape).toBe('plug')
    stood.set('cut', [])
    expect(made.cap).toBeNull()
    expect(partsOf(made.node)).not.toContain('cap')
    made.dispose()
    // Let go, it hears the page no more.
    expect(stood.watchers.size).toBe(0)
  })

  it('lays what it cut at once, at its size, with no tumble and no snip, when less motion is asked for', () => {
    const stood = standInScene({ calm: true })
    const made = make(stood.scene)
    made.update(0, 2)
    stood.set('cut', ['punch'])
    expect(made.cap?.shape).toBe('plug')
    const lying = holderOf(made.node, 'cap')
    expect(lying.visible).toBe(true)
    expect(lying.scale.x).toBeCloseTo(1)
    expect(lying.rotation.z).toBeCloseTo(CAP_LIES.turn)
    expect(made.shut).toBe(0)
    made.update(0, 2 + SNIP_IN)
    expect(made.shut).toBe(0)
    expect(lying.scale.x).toBeCloseTo(1)
    made.dispose()
  })

  it('lays a punch\'s plug cut face up: the filler on top, lighter than its wrapper, the wrapper its rim', () => {
    const made = make(standInScene({}, { cut: ['punch'], wrapper: ['maduro'] }).scene)
    expect(partsOf(made.node).filter(part => part.startsWith('cap'))).toEqual(['cap', 'cap:face'])
    made.dispose()
    const shades = ['claro', 'connecticut', 'natural', 'sumatra', 'habano', 'colorado', 'colorado-maduro', 'maduro', 'oscuro']
    expect(shades.indexOf(fillerOf('maduro'))).toBeLessThan(shades.indexOf('maduro'))
    expect(fillerOf('maduro')).not.toBe('maduro')
    // A wrapper near the lightest has a filler that is not it either.
    for (const leaf of shades) expect(fillerOf(leaf), leaf).not.toBe(leaf)
  })

  it('leaves nothing for a pierce, and a straight cap for words of the participant\'s own', () => {
    const list = cutStarter()
    const caps = cutCaps()
    expect(capLeftBy(list, caps, 'pierce')).toBeNull()
    expect(capLeftBy(list, caps, 'Straight cut')).toBe('disc')
    expect(capLeftBy(list, caps, 'V-Cut')).toBe('wedge')
    expect(capLeftBy(list, caps, 'Wedge')).toBe('wedge')
    expect(capLeftBy(list, caps, 'punch')).toBe('plug')
    expect(capLeftBy(list, caps, 'bitten off, I confess')).toBe('disc')
    expect(capLeftBy(list, caps, '')).toBeNull()
    expect(capLeftBy(list, caps, 7)).toBeNull()
  })

  it('reads its own word: a swapped tile under another name reads its answers there', () => {
    const made = make(standInScene({ word: 'snip' }, { snip: ['punch'], cut: ['straight'] }).scene)
    expect(made.cap?.shape).toBe('plug')
    made.dispose()
  })

  it('stands a cap under the lower blade and inside the hole, so a squeeze never passes through it', () => {
    expect(CAP_HIGH).toBeLessThan(BLADE.left)
    for (const shape of ['disc', 'wedge', 'plug'] as const) {
      const { parts, turned } = capShape(shape, 'high')
      let far = 0, high = 0
      for (const { arrays } of parts) for (let i = 0; i < arrays.positions.length; i += 3) {
        // A turned shape is stood up: its x becomes its height.
        const [x, y, z] = [arrays.positions[i]!, arrays.positions[i + 1]!, arrays.positions[i + 2]!]
        const [px, py, pz] = turned ? [z, y, x] : [x, y, z]
        far = Math.max(far, Math.hypot(px, py))
        high = Math.max(high, pz)
      }
      expect(high, shape).toBeLessThanOrEqual(CAP_HIGH + 1e-6)
      expect(Math.hypot(CAP_LIES.x, CAP_LIES.y) + far, shape).toBeLessThan(BODY.hole)
    }
  })

  it('lays the leaf flat across a turned cap, so its veins run over it and never gather to a point', () => {
    for (const shape of ['disc', 'plug'] as const) {
      for (const { arrays } of capShape(shape, 'high').parts) {
        for (let i = 0, k = 0; i < arrays.positions.length; i += 3, k += 2) {
          // Where a point is painted follows where it stands across the face,
          // so the pole is painted where it stands, like every point round it.
          const across = arrays.positions[i + 1]!, up = arrays.positions[i + 2]!
          expect(arrays.uvs[k]! - 0.5, shape).toBeCloseTo(across / 2.2, 5)
          expect(arrays.uvs[k + 1]! - 0.5, shape).toBeCloseTo(up / 2.2, 5)
        }
      }
    }
  })
})

// ── its shapes ────────────────────────────────────────────────────────

/** Every triangle's face looks the way its vertices' normals say. */
function windsAsLit(arrays: ShapeArrays): boolean {
  const p = arrays.positions, n = arrays.normals, idx = arrays.indices
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t]!, idx[t + 1]!, idx[t + 2]!]
    const ax = p[b * 3]! - p[a * 3]!, ay = p[b * 3 + 1]! - p[a * 3 + 1]!, az = p[b * 3 + 2]! - p[a * 3 + 2]!
    const bx = p[c * 3]! - p[a * 3]!, by = p[c * 3 + 1]! - p[a * 3 + 1]!, bz = p[c * 3 + 2]! - p[a * 3 + 2]!
    const fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx
    const wx = n[a * 3]! + n[b * 3]! + n[c * 3]!, wy = n[a * 3 + 1]! + n[b * 3 + 1]! + n[c * 3 + 1]!, wz = n[a * 3 + 2]! + n[b * 3 + 2]! + n[c * 3 + 2]!
    if (fx * wx + fy * wy + fz * wz < -1e-9) return false
  }
  return true
}

describe('its shapes', () => {
  it('draws its blades counter-clockwise, their tops cut into ears that cover them once, the right one the left turned over', () => {
    for (const blade of ['straight', 'v-notch'] as const) {
      const outline = bladeOutline(blade)
      expect(signedArea(outline), blade).toBeGreaterThan(0)
      // Every ear faces up, and together they are the blade's area, no more.
      const ears = earTriangles(outline)
      expect(ears).toHaveLength(outline.length - 2)
      let area = 0
      for (const [a, b, c] of ears) {
        const each = signedArea([outline[a]!, outline[b]!, outline[c]!])
        expect(each, `${blade} ear`).toBeGreaterThan(0)
        area += each
      }
      expect(area).toBeCloseTo(signedArea(outline), 9)
      const turned = mirrored(outline)
      expect(signedArea(turned)).toBeGreaterThan(0)
      expect(Math.min(...turned.map(p => p.x))).toBeCloseTo(0)
    }
  })

  it('opens its blades clear of the hole, crosses them past the middle when squeezed, and keeps each blade inside the body', () => {
    expect(edgeAt(0)).toBeLessThan(-BODY.hole)
    expect(edgeAt(1)).toBeGreaterThan(0)
    expect(-edgeAt(1)).toBeLessThan(edgeAt(1))
    // Open, the blade at its full height lies inside the body, under its top.
    for (const y of [BLADE.halfHeight, -BLADE.halfHeight]) {
      for (const x of [edgeAt(0), edgeAt(0) - BLADE.full]) {
        expect(roundedRectDistance(x, y, BODY.halfWidth, BODY.halfHeight, BODY.corner)).toBeLessThan(0)
      }
    }
    // Only the arm comes out of the body's side: every point of the open
    // blade's outline wider than the arm is inside the body, under its top
    // (its chamfer taken off), so no corner of blade shows past it.
    for (const blade of ['straight', 'v-notch'] as const) {
      const outline = bladeOutline(blade)
      for (let i = 0; i < outline.length; i++) {
        const a = outline[i]!, b = outline[(i + 1) % outline.length]!
        for (let k = 0; k <= 20; k++) {
          const x = edgeAt(0) + a.x + (b.x - a.x) * (k / 20), y = a.y + (b.y - a.y) * (k / 20)
          if (Math.abs(y) <= BLADE.arm + 1e-9) continue
          expect(roundedRectDistance(x, y, BODY.halfWidth, BODY.halfHeight, BODY.corner), `${blade} side ${i}`).toBeLessThan(-BODY.bevel)
        }
      }
    }
    // The blades run inside it, the left under the right, neither through the other.
    expect(BLADE.left + BLADE.thick).toBeLessThanOrEqual(BLADE.right)
    expect(BLADE.right + BLADE.thick).toBeLessThan(BODY.thick)
    // Squeezed, each blade's whole plate covers its half of the hole: the
    // hole is closed by two plates, and no arm shows in it.
    // (Wherever the hole is wider than the arm, the plate reaches it.)
    expect(Math.hypot(BLADE.full - edgeAt(1), BLADE.arm)).toBeGreaterThan(BODY.hole)
    expect(BLADE.halfHeight).toBeGreaterThan(BODY.hole)
    // Squeezed, each loop stays clear of the body's side: it never runs into it.
    expect(BLADE.loop - edgeAt(1) - BLADE.loopOuter).toBeGreaterThan(BODY.halfWidth)
    // The arm ends inside its loop's ring, so the finger hole stays clear.
    const reach = Math.hypot(BLADE.loop - BLADE.armEnd, BLADE.arm)
    expect(reach).toBeGreaterThan(BLADE.loopInner)
    expect(reach).toBeLessThan(BLADE.loopOuter)
    // Its room holds it as it lies turned, its loops wide open: every point
    // of its outline, turned, falls inside it.
    const outline = [
      ...roundedRect(BODY.halfWidth, BODY.halfHeight, BODY.corner, 72).points,
      ...[1, -1].flatMap(side => Array.from({ length: 72 }, (_, k) => ({
        x: side * (BLADE.open + BLADE.loop) + Math.cos((k / 72) * Math.PI * 2) * BLADE.loopOuter,
        y: Math.sin((k / 72) * Math.PI * 2) * BLADE.loopOuter,
      }))),
    ]
    const c = Math.cos(LIES_TURN), s = Math.sin(LIES_TURN)
    for (const p of outline) {
      expect(Math.abs(p.x * c - p.y * s)).toBeLessThanOrEqual(CUTTER_EXTENT.x / 2)
      expect(Math.abs(p.x * s + p.y * c)).toBeLessThanOrEqual(CUTTER_EXTENT.y / 2)
    }
    // Turned, it takes less of a room's width than lying square: it is
    // drawn larger in the same room.
    expect(CUTTER_EXTENT.x).toBeLessThan(2 * (BLADE.open + BLADE.loop + BLADE.loopOuter) * 0.85)
    expect(reachTurned(0).x).toBeCloseTo(BLADE.open + BLADE.loop + BLADE.loopOuter)
    expect(LIES_TURN).toBeGreaterThan(0.5)
    expect(LIES_TURN).toBeLessThan(0.8)
    expect(CHEEKS.inset).toBeGreaterThan(0)
  })

  it('samples its body at even angles, so its rim and its hole pair along one ray', () => {
    const rim = roundedRect(BODY.halfWidth, BODY.halfHeight, BODY.corner, 64)
    expect(rim.points).toHaveLength(64)
    for (const [i, p] of rim.points.entries()) {
      expect(Math.abs(roundedRectDistance(p.x, p.y, BODY.halfWidth, BODY.halfHeight, BODY.corner))).toBeLessThan(1e-6)
      expect(Math.atan2(p.y, p.x)).toBeCloseTo(Math.atan2(Math.sin((i / 64) * Math.PI * 2), Math.cos((i / 64) * Math.PI * 2)))
    }
  })

  it('winds every triangle of every part the way its light falls, at every tier', () => {
    for (const tier of ['high', 'mid', 'low'] as const) {
      for (const arrays of [bodyShape(tier), cheekShape(tier), loopShape(tier), ...capShape('wedge', tier).parts.map(part => part.arrays)]) expect(windsAsLit(arrays)).toBe(true)
    }
    for (const blade of ['straight', 'v-notch'] as const) {
      expect(windsAsLit(bladeShape(blade, 'left'))).toBe(true)
      expect(windsAsLit(bladeShape(blade, 'right'))).toBe(true)
    }
  })

  it('stays within the CT10 triangle budget at its top tier, everything drawn', () => {
    const count = (arrays: ShapeArrays): number => arrays.indices.length / 3
    const total = count(bodyShape('high')) + count(cheekShape('high')) + 2 * count(loopShape('high'))
      + 2 * count(bladeShape('v-notch', 'left')) + Math.max(...(['disc', 'plug'] as const).map(cap => capShape(cap, 'mid').parts.reduce((sum, part) => sum + count(part.arrays), 0)))
    expect(total).toBeLessThan(20_000)
  })
})

// ── its shadow ────────────────────────────────────────────────────────

describe('its shadow on the desk, touching: its own shape', () => {
  it('casts its body as a ring, so the desk shows lit through the hole', () => {
    const body = bodyFootprint()
    // The middle of the hole is outside the footprint, by more than the
    // softest edge it is cast with.
    expect(body.distance(0, 0)).toBeGreaterThan(0.9)
    // Under the brass round the hole, inside it.
    expect(body.distance(0, BODY.hole + 0.3)).toBeLessThan(0)
    expect(body.distance(BODY.hole + 0.3, 0)).toBeLessThan(0)
    // Never past the body's own edges.
    for (const p of roundedRect(BODY.halfWidth, BODY.halfHeight, BODY.corner, 48).points) expect(body.distance(p.x, p.y)).toBeGreaterThan(0)
    // Painted: nothing in the middle of the hole, full under the brass.
    const size = 64, width = 4, depth = 4
    const mask = paintFootprintMask(body, width, depth, 0.09, size, size)
    const alphaAt = (x: number, y: number): number => {
      const column = Math.floor(((x / width) + 0.5) * size), row = Math.floor((0.5 - y / depth) * size)
      return mask[(row * size + column) * 4 + 3]!
    }
    expect(alphaAt(0, 0)).toBe(0)
    expect(alphaAt(0, BODY.hole + 0.3)).toBe(255)
  })

  it('casts each arm with its loop as one shape, starting under the body, its finger hole open', () => {
    for (const hand of ['left', 'right'] as const) {
      const arm = armFootprint(hand)
      const sign = hand === 'left' ? -1 : 1
      // Where it starts, open, the body covers: the join never shows.
      expect(roundedRectDistance(sign * (BLADE.open + ARM_FROM), 0, BODY.halfWidth, BODY.halfHeight, BODY.corner)).toBeLessThan(0)
      // Along the arm, and round the loop.
      expect(arm.distance(sign * 1.5, 0)).toBeLessThan(0)
      expect(arm.distance(sign * (BLADE.loop + (BLADE.loopInner + BLADE.loopOuter) / 2), 0)).toBeLessThan(0)
      // The finger hole is open, and nothing is cast past the loop's end.
      expect(arm.distance(sign * BLADE.loop, 0)).toBeGreaterThan(0.4)
      expect(arm.distance(sign * (BLADE.loop + BLADE.loopOuter), 0)).toBeGreaterThan(0)
      // The loop's end is round, not a square end.
      expect(arm.distance(sign * BLADE.loop, BLADE.loopOuter - 0.05)).toBeGreaterThan(0)
    }
  })

  it('moves each arm\'s shadow with its arm as the blades snip', () => {
    const made = make(standInScene().scene)
    const lies = holderOf(made.node, 'body').parent!
    // The touching shadows lie on the desk under what it is, behind it: the
    // body's, then one per arm; the lifted oval after.
    const shadows = lies.children.filter(child => child.children.length > 0 && child.children.every(one => one instanceof Mesh3D && !one.label))
    expect(shadows.length).toBeGreaterThanOrEqual(4)
    const leftArm = holderOf(made.node, 'loop')
    const xs = (): number[] => shadows.map(one => one.position.x)
    made.update(0, 2)
    expect(xs()).toContain(leftArm.position.x)
    made.tap?.(made.node)
    made.update(0, 2 + SNIP_IN)
    expect(made.shut).toBeCloseTo(1)
    expect(leftArm.position.x).toBeCloseTo(edgeAt(1))
    expect(xs().some(x => Math.abs(x - edgeAt(1)) < 1e-9)).toBe(true)
    expect(xs().some(x => Math.abs(x + edgeAt(1)) < 1e-9)).toBe(true)
    made.dispose()
  })

  it('lies turned on the desk, shadows and all, and is looked at from the side and above', () => {
    const made = make()
    const lies = holderOf(made.node, 'body').parent!
    expect(lies.parent).toBe(made.node)
    expect(lies.rotation.z).toBeCloseTo(LIES_TURN)
    expect(made.rest).toEqual(CUTTER_REST)
    expect(Math.abs(CUTTER_REST.yaw)).toBeGreaterThan(0.2)
    expect(CUTTER_REST.pitch).toBeGreaterThanOrEqual(0.25)
    expect(CUTTER_REST.sway).toBe(0)
    made.dispose()
  })
})

// ── through the choices seam ──────────────────────────────────────────

describe('pressed, its answers go through the choices seam, and the one chosen lies in its hole', () => {
  let host: HTMLElement
  beforeEach(() => {
    host = document.createElement('div')
    document.body.appendChild(host)
  })
  afterEach(() => host.remove())

  it('offers its four answers in order through the seam; the one chosen is written on the line, kept by its id, and cut', async () => {
    const { sceneChoices } = await import('../../scene/seams/choices.js')
    const aspect = cutterDecor.aspect!
    // What the seam offers: the tiles under its tile (none here), then its own.
    const answers = await sceneChoices.answers('cut', aspect, () => [])
    expect(answers).toEqual([
      { label: 'Straight', id: 'straight' },
      { label: 'V-cut', id: 'v-cut' },
      { label: 'Punch', id: 'punch' },
      { label: 'Pierce', id: 'pierce' },
    ])
    for (const answer of answers) expect(cutterEnglish(choiceLabelKey('cut', answer.id as never))).toBe(answer.label)

    // The entry, as the scene keeps it: the page's words, and the draft the
    // cutter reads. Pressed, the cutter asks to be used.
    const stood = standInScene()
    const cutter = make(stood.scene)
    cutter.update(0, 1)
    expect(cutter.tap?.(cutter.node)).toBe('use')
    cutter.update(0, 1 + SNIP_SPAN + 0.01)
    let words = 'Padrón 1964 Anniversary Maduro\nStrength: medium to full'
    const chosen: DecorChoice[] = []
    // The scene's own way (journal-scene.drone.ts #decide): the seam's
    // drawer, and the line written with the answer chosen. What the entry
    // keeps under the word is the answer's id (choice-list.ts storedValue).
    const up = sceneChoices.offer({
      host,
      artifact: cutterDecor,
      choices: answers,
      chosen: sceneChoices.said(words, aspect.part),
      beside: undefined,
      at: { x: 40, y: 40, width: 30 },
      chose: choice => {
        chosen.push(choice)
        words = writeAspect(words, aspect.part, choice.label, !!aspect.names)
        stood.set('cut', [storedValue(cutStarter(), choice.id ?? choice.label)])
      },
      away: () => undefined,
    })
    // The drawer deals its four answers as cards, in order.
    const cards = [...host.querySelectorAll<HTMLButtonElement>('button.hc-journal-picker-option')]
    expect(cards.map(card => card.textContent)).toEqual(['Straight', 'V-cut', 'Punch', 'Pierce'])
    cards.find(card => card.textContent === 'V-cut')!.click()
    expect(chosen).toEqual([{ label: 'V-cut', id: 'v-cut' }])
    // Written on the page's line, and kept by its id under the word.
    expect(sceneChoices.said(words, aspect.part)).toEqual(['V-cut'])
    expect(words.split('\n')).toContain('Cut: V-cut')
    expect(stood.held.get('cut')).toEqual(['v-cut'])
    // The cutter heard it: a wedge, snipped and fallen into its hole.
    expect(cutter.cap?.shape).toBe('wedge')
    cutter.update(0, 3 + SNIP_SPAN + 0.01)
    expect(holderOf(cutter.node, 'cap').visible).toBe(true)
    // The line's own words leave the same cap, should the draft be read from
    // the page; and a cutter made on that draft has it lying there at once.
    expect(capLeftBy(cutStarter(), cutCaps(), sceneChoices.said(words, aspect.part)[0])).toBe('wedge')
    const again = make(stood.scene)
    expect(again.cap?.shape).toBe('wedge')
    expect(holderOf(again.node, 'cap').visible).toBe(true)
    up.close()
    again.dispose()
    cutter.dispose()
  })
})

// ── what it is set to ─────────────────────────────────────────────────

describe('what its tile sets', () => {
  it('is set to other blades and cheeks without being made again', () => {
    const made = make(standInScene().scene)
    const node = made.node
    made.set({ cheeks: 'brass' })
    expect(made.node).toBe(node)
    expect(partsOf(made.node)).toEqual(['blade', 'blade', 'body', 'loop', 'loop'])
    made.set({ blade: 'v-notch', cheeks: 'leather' })
    expect(partsOf(made.node)).toEqual(['blade', 'blade', 'body', 'cheeks', 'loop', 'loop'])
    // What its schema does not take changes nothing.
    made.set({ blade: 'serrated' as never })
    expect(partsOf(made.node)).toEqual(['blade', 'blade', 'body', 'cheeks', 'loop', 'loop'])
    made.dispose()
  })

  it('says how it is set in words', () => {
    expect(cutterDescribed({ blade: 'v-notch', cheeks: 'walnut' })).toBe('V-notched blades, walnut cheeks')
  })
})

// ── what it tells the page ────────────────────────────────────────────

describe('what it tells the page', () => {
  it('offers its starter answers, each by its id and its catalog label, in the order they are written', async () => {
    const answers = await cutterDecor.aspect!.choices()
    expect(answers).toEqual([
      { label: 'Straight', id: 'straight' },
      { label: 'V-cut', id: 'v-cut' },
      { label: 'Punch', id: 'punch' },
      { label: 'Pierce', id: 'pierce' },
    ])
    for (const answer of answers) expect(CUTTER_WORD_KEYS).toContain(choiceLabelKey('cut', answer.id as never))
  })

  it('reads its answers in the hive\'s language when the hive has the words', () => {
    const japanese = (WORDS as Record<string, Record<string, string>>)['ja']!
    ;(window as unknown as { ioc: unknown }).ioc = {
      get: (key: string) => key === '@hypercomb.social/I18n' ? { t: (word: string) => japanese[word] ?? word } : undefined,
    }
    expect(cutAnswers(cutStarter()).map(answer => answer.label)).toEqual(['ストレート', 'Vカット', 'パンチ', 'ピアッシング'])
    expect(cutterWord(CUTTER_KEYS.part)).toBe('カット')
    // The scene's own word comes first, where it is handed one.
    expect(cutterWord(CUTTER_KEYS.part, key => key === CUTTER_KEYS.part ? 'Coupe' : key)).toBe('Coupe')
  })

  it('ships a sound starter list and caps that name only its answers', () => {
    const list = cutStarter()
    expect(list.word).toBe('cut')
    expect(list.values.map(value => value.id)).toEqual(['straight', 'v-cut', 'punch', 'pierce'])
    expect(() => cutStarter({ kind: 'choice-list', word: 'cut', values: [{ id: 'Straight Cut' }] })).toThrow()
    expect(() => cutCaps({ kind: 'cut-caps', word: 'cut', caps: { bite: 'disc' }, otherwise: 'disc' })).toThrow()
    expect(() => cutCaps({ kind: 'cut-caps', word: 'cut', caps: { straight: 'cube' }, otherwise: 'disc' })).toThrow()
    expect(() => cutCaps({ kind: 'cut-caps', word: 'cut', caps: {}, otherwise: 7 })).toThrow()
    expect(cutCaps().caps).toEqual({ 'straight': 'disc', 'v-cut': 'wedge', 'punch': 'plug', 'pierce': 'none' })
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('its words', () => {
  it('has its words in all fourteen languages, every key under journal., none left in English, every token kept', () => {
    expect(fragmentProblems(WORDS, [...LOCALES])).toEqual([])
    const english = (WORDS as Record<string, Record<string, string>>)['en']!
    expect(Object.keys(english).every(key => key.startsWith('journal.'))).toBe(true)
    for (const locale of LOCALES.filter(one => one !== 'en')) {
      const words = (WORDS as Record<string, Record<string, string>>)[locale]!
      for (const key of Object.keys(english)) expect(words[key], `${locale} ${key}`).not.toBe(english[key])
    }
    expect(cutterEnglish(CUTTER_KEYS.hint)).toMatch(/cut/)
  })

  it('names every prop value and every answer it ships', () => {
    for (const field of ['blade', 'cheeks'] as const) {
      for (const option of CUTTER_SCHEMA[field].options) expect(CUTTER_WORD_KEYS).toContain(`journal.cutter.${field}.${option}`)
    }
  })
})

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

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

describe('the cutter\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  it('offers the word as a prop, and brings the cutter only when the registry is asked to', async () => {
    await import('./cutter.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['cut'])
    expect(registry.roleOf('cut')).toBe('prop')
    expect(registry.named('cut')).toBeUndefined()
    const [brought] = await registry.load(['cut'])
    expect(brought?.name).toBe('cut')
    expect(decorRole(brought!)).toBe('prop')
    expect(brought?.aspect?.part).toBe('Cut')
    expect(registry.named('cut')).toBe(brought)
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./cutter.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.CutterDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the cutter\'s directory', () => {
  it('has the parts every artifact has, its words and its answers among them', () => {
    const names = readdirSync(here)
    for (const part of ['cutter.drone.ts', 'cutter-decor.ts', 'cutter.fixtures.ts', 'cutter.spec.ts', 'cut-starter.json', 'cut-caps.json', 'words']) {
      expect(names).toContain(part)
    }
    expect(readdirSync(join(here, 'words'))).toContain('words.json')
  })

  it('registers from its bee only, and the bee brings the cutter\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'cutter.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./cutter-decor.js\')')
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
      expect(loadedAtLoad(readFileSync(path, 'utf8')), path).not.toContain('pixi.js')
      expect(loadedAtLoad(readFileSync(path, 'utf8')), path).not.toContain('@pixi/3d')
    }
  })
})
