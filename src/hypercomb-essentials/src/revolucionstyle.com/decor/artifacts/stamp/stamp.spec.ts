// revolucionstyle.com/decor/artifacts/stamp/stamp.spec.ts
//
// THE STAMP, AS AN ARTIFACT DIRECTORY (plan 5.1), and as the press that
// posts (W2-02). It states what the contract asks and conforms; it starts at
// only me every time it is made and keeps no reach on its tile (D-19); it
// offers the three reaches and no other (D-30), the circle only where a room
// is joined, published said "public" where the journal is also in a
// community; it posts only on a press made now, says so on the bus by name
// and never replays a press; it says when nothing was posted, at once where
// nobody listens and after its wait where nobody answers; its count shows
// only above zero; each press has an act by name; less motion moves nothing.
// Its words are in all fourteen languages; every colour is the look's; its
// bee offers the word and imports none of its code; nothing here reaches
// into another artifact.
//
// Its words fit the card in every language at every tier (laid through the
// text layout with a stand-in measure); it is a press of the stamp when the
// whole of it is pressed; the news of where the entry stands is taken from
// any stamp's answer, and a standing record leaves nothing stale; only me
// is never posted, and the press goes from where the entry stands to where
// it is chosen.
//
// What it looks like is proved by stills (the W2-02 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type * as P from '@pixi/3d'
import { EffectBus } from '@hypercomb/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorContext, type DecorValue,
} from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import { LOOK } from '../../look/journal-look.js'
import { flatQuad } from '../../kit/parts/flat-quad.js'
import {
  STAMP_CARD, STAMP_SCHEMA, discArrays, fanArrays, makeStamp, stampDecor, turnedAlong, wallArrays, type StampInstance, type StampPart,
} from './stamp-decor.js'
import { CARD, TOKENS, cardOutline, onCard, tokenOutline } from './stamp-layout.js'
import { fitWords, layBack, layFace, layToken, wordsOf } from './stamp-paint.js'
import {
  STAMP_CARD_KEYS, STAMP_NEWS_EFFECT, STAMP_PRESS_EFFECT, STAMP_REACHES, STAMP_ROOM_SHOWN, STAMP_SAID_EFFECT, STAMP_START, STAMP_WAIT_SECONDS,
  readNews, shownRoom, stampCanReach, stampCard, stampHeard, stampPressFor, stampWaited, type StampPress, type StampSay, type StampState,
} from './stamp-press.js'
import { STAMP_KEYS, stampEnglish, stampWord } from './stamp-words.js'
import { stampFixtures } from './stamp.fixtures.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/StampDecorDrone'
/** CT10: what one artifact may draw, and the memory its pictures may take. */
const TRIANGLE_BUDGET = 20_000
const TEXTURE_BUDGET = 8 * 1024 * 1024
// Materials are painted as numbers in jsdom: seconds, not milliseconds.
vi.setConfig({ testTimeout: 120_000 })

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
  /** As @pixi/3d's: the pictures it shows, by slot. */
  readonly textures: Record<string, unknown> = {}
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
  /** As pixi's: what it shows, which a canvas painted again is told of. */
  get source(): unknown { return this.options.source }
  destroy(): void { this.destroyed++ }
}
class CanvasSource { updated = 0; constructor(readonly options: Record<string, unknown>) {} update(): void { this.updated++ } }
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix {
  a = 1; d = 1
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, CanvasSource, BufferImageSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, CubeGeometry, CylinderGeometry, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

/** The scene handle as far as the stamp asks: its place, its tier, calm,
 *  the look, and `keep`, which it must never be heard to call. */
function standInScene(over: Partial<Record<'level' | 'tier' | 'calm' | 'anchor' | 'enter', unknown>> = {}) {
  const watchers = new Set<() => void>()
  const keep = vi.fn((_props: Readonly<Record<string, DecorValue>>) => undefined)
  const scene = {
    version: 4, word: 'stamp', anchor: 'press', level: 0, tier: 'low', calm: false, ...over,
    look: undefined,
    t: (key: string) => key,
    ask: () => undefined, hold: () => undefined, enter: (over['enter'] as (() => boolean) | undefined) ?? (() => false), back: () => undefined,
    keep,
    watch: (listener: () => void) => { watchers.add(listener); return () => watchers.delete(listener) },
    resource: async () => null,
    draft: { read: () => [], add: () => undefined, remove: () => undefined, set: () => undefined, watch: () => () => undefined },
  }
  delete (scene as { look?: unknown }).look
  return { scene: scene as unknown as DecorScene, keep, watchers, raw: scene as Record<string, unknown> }
}

beforeEach(() => {
  EffectBus.clear()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    return kind === '2d' ? brush(this.width, this.height) as never : null
  } as never)
})

afterEach(() => {
  vi.restoreAllMocks()
  EffectBus.clear()
  Reflect.deleteProperty(window, 'ioc')
})

/** Every press the stamp says, as the seam would hear them. */
function listen(): StampPress[] {
  const heard: StampPress[] = []
  EffectBus.on<StampPress>(STAMP_PRESS_EFFECT, press => { heard.push(press) })
  return heard
}

/** A press landed on a part, as the stage lands one. */
const pressOn = (stamp: StampInstance, part: StampPart): ReturnType<NonNullable<StampInstance['tap']>> =>
  stamp.tap!(stamp.parts.get(part)! as P.Container3D)

/** The nodes under a node that carry a label. */
function labelled(node: Node3D, label: string): Node3D[] {
  const out: Node3D[] = []
  const walk = (at: Node3D): void => { if (at.label === label) out.push(at); for (const child of at.children) walk(child) }
  walk(node)
  return out
}

/** A measure of set words, as wide as the faces the card is set in or a
 *  little wider: a share of the size per letter, a whole one for the CJK
 *  scripts, a little more for capitals. */
const standInMeasure = {
  width(text: string, font: string): number {
    const px = Number(/([\d.]+)px/.exec(font)?.[1] ?? 16)
    let width = 0
    for (const letter of text) {
      width += px * (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef\u3000-\u303f]/.test(letter) ? 1
        : /[A-Z]/.test(letter) ? 0.7 : /\s/.test(letter) ? 0.28 : /[\u0900-\u097f\u0400-\u04ff]/.test(letter) ? 0.62 : 0.56)
    }
    return width
  },
}

/** A token's lifting part: what rises when its reach is chosen. */
const tokenLift = (stamp: StampInstance, reach: string): Node3D =>
  labelled(stamp.parts.get(`slip:${reach}` as StampPart) as unknown as Node3D, 'journal:stamp:token')[0]!

/** Triangles drawn under a node, counted from its shapes. */
function triangles(node: Node3D): number {
  let count = 0
  const walk = (at: Node3D): void => {
    if (at instanceof Mesh3D) {
      const g = at.geometry
      if (g instanceof CubeGeometry) count += 12
      else if (g instanceof PlaneGeometry) count += 2
      else if (g instanceof Geometry3D) count += ((g.options['indices'] as Uint32Array | undefined)?.length ?? 0) / 3
    }
    for (const child of at.children) walk(child)
  }
  walk(node)
  return count
}

// ── what it states ────────────────────────────────────────────────────

describe('the stamp', () => {
  it('states its role, its schema, its depth, its still and its words, and conforms with its fixtures', () => {
    expect(stampDecor.name).toBe('stamp')
    expect(stampDecor.role).toBe('press')
    expect(decorRole(stampDecor)).toBe('press')
    expect(Object.keys(stampDecor.schema)).toEqual(['wood', 'initials'])
    expect(decorDefaults(STAMP_SCHEMA)).toEqual({ wood: 'walnut', initials: '' })
    expect(stampDecor.depth).toBe('stamp')
    expect(stampDecor.still).toEqual({ at: 2 })
    expect(stampDecor.labelKey).toBe(STAMP_KEYS.label)
    expect(stampDecor.hintKey).toBe(STAMP_KEYS.hint)
    expect(stampDecor.label).toBe('a stamp that posts the entry')
    expect(stampDecor.aspect).toBeUndefined()
    // No reach is a prop: what reaches whom is never kept on its tile (D-19).
    expect(JSON.stringify(STAMP_SCHEMA)).not.toMatch(/reach|circle|publish/)
    expect(conformDecor(stampDecor, stampFixtures)).toEqual([])
  })

  it('is made, stepped, set to every fixture and back, handled and let go twice, when lent the libraries', () => {
    expect(conformDecor(stampDecor, stampFixtures, { context: lent })).toEqual([])
    expect(conformDecor(stampDecor, stampFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(stampDecor, stampFixtures, { context: { ...lent, scene: standInScene({ anchor: 'shelf' }).scene } })).toEqual([])
  }, 240_000)

  it('draws within its budget at every tier: triangles and the memory of its pictures', () => {
    for (const tier of ['low', 'mid', 'high'] as const) {
      const stamp = makeStamp({ ...lent, scene: standInScene({ tier }).scene })
      expect(triangles(stamp.node as unknown as Node3D), tier).toBeLessThan(TRIANGLE_BUDGET)
      expect(stamp.textureBytes, tier).toBeLessThan(TEXTURE_BUDGET)
      expect(stamp.textureBytes, tier).toBeGreaterThan(0)
      stamp.dispose()
    }
  }, 240_000)

  it('lies alone with its wax on the shelf, and with its card at its place', () => {
    const shelf = makeStamp({ ...lent, scene: standInScene({ anchor: 'shelf' }).scene })
    const place = makeStamp({ ...lent, scene: standInScene().scene })
    expect(shelf.extent.x).toBeLessThan(place.extent.x)
    const cardOf = (stamp: StampInstance): Node3D => (stamp.parts.get('card') as unknown as Node3D).parent!
    expect(cardOf(shelf).visible).toBe(false)
    expect(cardOf(place).visible).toBe(true)
    // On the shelf it is pressed as anywhere (W3-R10): with no depth to
    // step into, its card is laid out and turns up where it lies, and it
    // says so, so the room brings it near to be read.
    const heard = listen()
    expect(pressOn(shelf, 'stamp')).toBeUndefined()
    expect(shelf.state.stage).toBe('open')
    shelf.update(1 / 60, 1)
    expect(cardOf(shelf).visible).toBe(true)
    expect(heard).toEqual([{ stamp: expect.any(String), seq: 0, kind: 'open', reach: 'me', entry: null }])
    shelf.dispose(); place.dispose()
  }, 60_000)

  it('steps one press deeper from the shelf too, where the scene can', () => {
    const heard = listen()
    const enter = vi.fn(() => true)
    const shelf = makeStamp({ ...lent, scene: standInScene({ anchor: 'shelf', enter }).scene })
    pressOn(shelf, 'stamp')
    expect(enter).toHaveBeenCalledTimes(1)
    expect(shelf.state.stage).toBe('shut')
    expect(heard).toEqual([])
    shelf.dispose()
  }, 60_000)

  it('releases everything it made, and a second dispose does nothing', () => {
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    const node = stamp.node as unknown as Node3D
    stamp.dispose()
    expect(node.destroyed).toBe(1)
    expect(EffectBus.listens(STAMP_NEWS_EFFECT)).toBe(false)
    expect(() => stamp.dispose()).not.toThrow()
    expect(node.destroyed).toBe(1)
    // Gone, it is deaf and does nothing.
    stamp.hear({ posted: 'published' })
    expect(stamp.state.posted).toBeNull()
  }, 60_000)
})

// ── what a press does ─────────────────────────────────────────────────

describe('the press that posts', () => {
  it('starts at only me with the card turned down, every time it is made (D-19)', () => {
    const { scene, keep } = standInScene()
    const first = makeStamp({ ...lent, scene })
    pressOn(first, 'stamp')
    first.hear({ circle: { joined: true, room: 'lounge' } })
    pressOn(first, 'slip:published')
    expect(first.state.reach).toBe('published')
    first.dispose()
    const again = makeStamp({ ...lent, scene })
    expect(again.state.stage).toBe('shut')
    expect(again.state.reach).toBe('me')
    // Its reach is never kept on its tile, nor shown as a prop.
    expect(keep).not.toHaveBeenCalled()
    expect(again.showing).toEqual({ wood: 'walnut', initials: '' })
    again.dispose()
  }, 60_000)

  it('turns its card over on the first press, says so, and posts nothing', () => {
    const heard = listen()
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    expect(pressOn(stamp, 'stamp')).toBeUndefined()
    expect(stamp.state.stage).toBe('open')
    expect(heard).toEqual([{ stamp: expect.any(String), seq: 0, kind: 'open', reach: 'me', entry: null }])
    stamp.update(1 / 60, 5)
    const flip = stamp.parts.get('card') as unknown as Node3D
    expect(flip.rotation.x).toBeCloseTo(0, 5)
    for (const reach of STAMP_REACHES) expect((stamp.parts.get(`slip:${reach}`) as unknown as Node3D).visible).toBe(true)
    stamp.dispose()
  }, 60_000)

  it('chooses a reach by its slip; the circle only where a room is joined', () => {
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    pressOn(stamp, 'stamp')
    pressOn(stamp, 'slip:circle')
    expect(stamp.state.reach).toBe('me')
    stamp.hear({ circle: { joined: true, room: 'lounge' } })
    pressOn(stamp, 'slip:circle')
    expect(stamp.state.reach).toBe('circle')
    stamp.update(1 / 60, 3)
    const risen = (reach: string): number => tokenLift(stamp, reach).position.z
    expect(risen('circle')).toBeGreaterThan(0.3)
    expect(risen('me')).toBeCloseTo(0, 5)
    // It leans toward the one looking, and its shadow lies wider and further from the key.
    expect(tokenLift(stamp, 'circle').rotation.x).toBeGreaterThan(0)
    // A circle that goes leaves the choice at only me, never wider.
    stamp.hear({ circle: { joined: false } })
    expect(stamp.state.reach).toBe('me')
    stamp.dispose()
  }, 60_000)

  it('posts on the second press only, asks use of the frame, and holds the seal the seam answers with', () => {
    const heard = listen()
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    pressOn(stamp, 'stamp')
    pressOn(stamp, 'slip:published')
    expect(heard.filter(press => press.kind !== 'open')).toEqual([])
    expect(pressOn(stamp, 'stamp')).toBe('use')
    const posted = heard.at(-1)!
    expect(posted).toEqual({ stamp: expect.any(String), seq: 1, kind: 'post', reach: 'published', entry: null })
    expect(stamp.state.stage).toBe('pressing')
    // Pressing again while it waits posts nothing more.
    expect(pressOn(stamp, 'stamp')).toBeUndefined()
    expect(heard.filter(press => press.kind === 'post')).toHaveLength(1)
    // An answer to another press, or for another stamp, does not end the wait.
    EffectBus.emit(STAMP_NEWS_EFFECT, { seq: 7, posted: 'published' })
    EffectBus.emit(STAMP_NEWS_EFFECT, { stamp: 'someone-else', seq: 1, posted: 'published' })
    expect(stamp.state.stage).toBe('pressing')
    EffectBus.emit(STAMP_NEWS_EFFECT, { stamp: posted.stamp, seq: 1, posted: 'published' })
    expect(stamp.state).toMatchObject({ stage: 'open', posted: 'published', waiting: null, why: null })
    stamp.update(1 / 60, 10)
    const seal = stamp.parts.get('seal') as unknown as Node3D
    expect(seal.visible).toBe(true)
    // The wax lies on the token it was posted at, on its mark.
    expect(seal.parent).toBe(tokenLift(stamp, 'published'))
    expect([seal.position.x, seal.position.y]).toEqual([TOKENS.published.mark.x, TOKENS.published.mark.y])
    // Pressing the seal takes it back.
    expect(pressOn(stamp, 'seal')).toBe('use')
    expect(heard.at(-1)).toMatchObject({ seq: 2, kind: 'take', reach: 'published' })
    expect(stampCard(stamp.state, stampEnglish).status).toBe('Taking it back…')
    stamp.hear({ seq: 2, posted: null })
    stamp.update(1 / 60, 20)
    expect(stamp.state.posted).toBeNull()
    expect(seal.visible).toBe(false)
    stamp.dispose()
  }, 60_000)

  it('never replays a press to a listener that arrives later', () => {
    listen()
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    pressOn(stamp, 'stamp')
    pressOn(stamp, 'stamp')
    const late: StampPress[] = []
    EffectBus.on<StampPress>(STAMP_PRESS_EFFECT, press => { late.push(press) })
    expect(late).toEqual([])
    stamp.dispose()
  }, 60_000)

  it('says at once that nothing was posted where nobody listens, and moves nothing', () => {
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    pressOn(stamp, 'stamp')
    pressOn(stamp, 'slip:published')
    expect(pressOn(stamp, 'stamp')).toBeUndefined()
    expect(stamp.state).toMatchObject({ stage: 'open', posted: null, why: 'unheard' })
    expect(stampCard(stamp.state, stampEnglish)).toMatchObject({ alert: true, status: 'Nothing changed: posting did not answer here.' })
    stamp.dispose()
  }, 60_000)

  it('says nothing was posted when nobody answers in time, or the seam says it failed', () => {
    listen()
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    stamp.update(0, 1)
    pressOn(stamp, 'stamp')
    pressOn(stamp, 'slip:published')
    pressOn(stamp, 'stamp')
    stamp.update(1, STAMP_WAIT_SECONDS)
    expect(stamp.state.stage).toBe('pressing')
    stamp.update(1, 1 + STAMP_WAIT_SECONDS + 0.01)
    expect(stamp.state).toMatchObject({ stage: 'open', why: 'unheard', posted: null })
    pressOn(stamp, 'stamp')
    stamp.hear({ seq: 2, failed: true })
    expect(stamp.state).toMatchObject({ stage: 'open', why: 'failed', posted: null })
    expect(stampCard(stamp.state, stampEnglish).alert).toBe(true)
    stamp.dispose()
  }, 60_000)

  it('reads where the entry stands when it is made, from news kept on the bus', () => {
    EffectBus.emit(STAMP_NEWS_EFFECT, { posted: 'circle', circle: { joined: true, room: 'lounge' }, others: 3 })
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    // The choice follows where the entry stands: a stamp made now shows it posted at the circle.
    expect(stamp.state).toMatchObject({ posted: 'circle', others: 3, reach: 'circle' })
    expect(stamp.spoken.title).toContain('3 other people wrote about this cigar.')
    stamp.dispose()
  }, 60_000)

  it('moves nothing where less motion is asked for: the card is up and the seal there at once', () => {
    listen()
    const stamp = makeStamp({ ...lent, scene: standInScene({ calm: true }).scene })
    stamp.update(0, 4)
    pressOn(stamp, 'stamp')
    stamp.update(0, 4)
    expect((stamp.parts.get('card') as unknown as Node3D).rotation.x).toBeCloseTo(0, 5)
    pressOn(stamp, 'slip:published')
    const at = stamp.parts.get('stamp') as unknown as Node3D
    const resting = { x: at.position.x, y: at.position.y, z: at.position.z }
    pressOn(stamp, 'stamp')
    stamp.update(0, 4)
    expect(at.position).toMatchObject(resting)
    stamp.hear({ seq: 1, posted: 'published' })
    stamp.update(0, 4.2)
    expect(at.position).toMatchObject(resting)
    expect((stamp.parts.get('seal') as unknown as Node3D).visible).toBe(true)
    stamp.dispose()
  }, 60_000)

  it('offers each press as an act by name, ready only when it can be done', () => {
    listen()
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    const act = (key: string) => stamp.acts!.find(one => one.key === key)!
    const keys = stamp.acts!.map(one => one.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const key of keys) expect(key.startsWith('journal.stamp.act.')).toBe(true)
    expect(act(STAMP_KEYS.open).ready!()).toBe(true)
    expect(act(STAMP_KEYS.post).ready!()).toBe(false)
    expect(act(STAMP_KEYS.open).run()).toBeUndefined()
    expect(act(STAMP_KEYS.choose('circle')).ready!()).toBe(false)
    expect(act(STAMP_KEYS.choose('published')).ready!()).toBe(true)
    act(STAMP_KEYS.choose('published')).run()
    expect(stamp.state.reach).toBe('published')
    expect(act(STAMP_KEYS.post).run()).toBe('use')
    stamp.hear({ seq: 1, posted: 'published' })
    expect(act(STAMP_KEYS.take).ready!()).toBe(true)
    act(STAMP_KEYS.close).run()
    expect(stamp.state.stage).toBe('shut')
    stamp.dispose()
  }, 60_000)

  it('says its card in words for the mirror and on the bus', () => {
    const said: string[] = []
    EffectBus.on<{ spoken: string }>(STAMP_SAID_EFFECT, one => { said.push(one.spoken) })
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    expect(stamp.spoken.title).toBe(said.at(-1))
    expect(stamp.spoken.title).toMatch(/^Who can read this\. Not posted: only you can read it\. Only me \(chosen\): Only you can read it\./)
    expect(stamp.spoken.title).toContain('Press the stamp to choose who can read this.')
    expect(stamp.spoken.title).toContain('A post stays until you take it back.')
    stamp.dispose()
  }, 60_000)

  it('is a press of the stamp when the whole of it is pressed, as a frame with no pointer lands one', () => {
    listen()
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    const whole = stamp.node as P.Container3D
    expect(stamp.tap!(whole)).toBeUndefined()
    expect(stamp.state.stage).toBe('open')
    pressOn(stamp, 'slip:published')
    expect(stamp.tap!(whole)).toBe('use')
    expect(stamp.state.stage).toBe('pressing')
    stamp.dispose()
  }, 60_000)

  it('turns its card back down when its face is pressed, so a finger can put it away', () => {
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    pressOn(stamp, 'card')
    expect(stamp.state.stage).toBe('open')
    pressOn(stamp, 'card')
    expect(stamp.state.stage).toBe('shut')
    stamp.update(1 / 60, 5)
    expect((stamp.parts.get('card') as unknown as Node3D).rotation.x).toBeCloseTo(Math.PI, 5)
    expect(stampCard(stamp.state, stampEnglish).status).toBe('Press the stamp to choose who can read this.')
    stamp.dispose()
  }, 60_000)

  it('steps one press deeper where the scene can, and is made there with its card up', () => {
    const heard = listen()
    const enter = vi.fn(() => true)
    const here = makeStamp({ ...lent, scene: standInScene({ enter }).scene })
    pressOn(here, 'stamp')
    expect(enter).toHaveBeenCalledTimes(1)
    // The depth shows the card up: it is not turned here as well.
    expect(here.state.stage).toBe('shut')
    expect(heard).toEqual([])
    here.dispose()
    const deeper = makeStamp({ ...lent, scene: standInScene({ level: 1, enter }).scene })
    expect(deeper.state.stage).toBe('open')
    expect(heard).toEqual([{ stamp: expect.any(String), seq: 0, kind: 'open', reach: 'me', entry: null }])
    deeper.update(1 / 60, 1)
    expect((deeper.parts.get('card') as unknown as Node3D).rotation.x).toBeCloseTo(0, 5)
    expect(enter).toHaveBeenCalledTimes(1)
    deeper.dispose()
  }, 60_000)

  it('goes from where the entry stands to where it is chosen: nothing where they are the same, a take for only me, a post otherwise', () => {
    const heard = listen()
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    pressOn(stamp, 'stamp')
    stamp.hear({ posted: 'published', entry: 'entry-1', circle: { joined: true, room: 'lounge' } })
    expect(stamp.state.reach).toBe('published')
    // Chosen where it already stands: nothing is sent, the card says what to do instead.
    expect(pressOn(stamp, 'stamp')).toBeUndefined()
    expect(heard.filter(press => press.kind !== 'open')).toEqual([])
    expect(stampCard(stamp.state, stampEnglish).status).toBe('Posted. Press the wax seal to take it back.')
    // Only me, while it is posted: the press takes the post back, naming the entry.
    pressOn(stamp, 'slip:me')
    expect(pressOn(stamp, 'stamp')).toBe('use')
    expect(heard.at(-1)).toEqual({ stamp: expect.any(String), seq: 1, kind: 'take', reach: 'published', entry: 'entry-1' })
    stamp.hear({ stamp: heard.at(-1)!.stamp, seq: 1, posted: null, entry: 'entry-1', circle: { joined: true, room: 'lounge' } })
    expect(stamp.state).toMatchObject({ stage: 'open', posted: null, reach: 'me' })
    // Narrower than where it stands: a post at the narrower reach (the seam takes the wider back first).
    stamp.hear({ posted: 'published', entry: 'entry-1', circle: { joined: true, room: 'lounge' } })
    pressOn(stamp, 'slip:circle')
    expect(pressOn(stamp, 'stamp')).toBe('use')
    expect(heard.at(-1)).toMatchObject({ seq: 2, kind: 'post', reach: 'circle', entry: 'entry-1' })
    stamp.dispose()
  }, 60_000)

  it('shows the seal on a stamp made after another stamp\'s answer: where the entry stands is anyone\'s news', () => {
    const heard = listen()
    const first = makeStamp({ ...lent, scene: standInScene().scene })
    pressOn(first, 'stamp')
    pressOn(first, 'slip:published')
    pressOn(first, 'stamp')
    const press = heard.at(-1)!
    // The seam answers the first stamp, on the bus, and the answer is kept there.
    EffectBus.emit(STAMP_NEWS_EFFECT, { stamp: press.stamp, seq: press.seq, posted: 'published', entry: 'entry-1' })
    first.dispose()
    const again = makeStamp({ ...lent, scene: standInScene().scene })
    expect(again.state).toMatchObject({ posted: 'published', reach: 'published', entry: 'entry-1', stage: 'shut', waiting: null })
    pressOn(again, 'stamp')
    again.update(1 / 60, 5)
    const seal = again.parts.get('seal') as unknown as Node3D
    expect(seal.visible).toBe(true)
    expect(seal.parent).toBe(tokenLift(again, 'published'))
    // Its back says where the entry stands, large; said aloud the same.
    expect(stampCard(again.state, stampEnglish).standing.label).toBe('Published')
    // The reach is the posting: said alone, never "Posted (Published)" (W3-12 F22).
    expect(again.spoken.title).toContain('Published.')
    expect(again.spoken.title).not.toContain('(Published)')
    again.dispose()
  }, 60_000)

  it('says where the entry stands on its back, not what is chosen', () => {
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    stamp.hear({ posted: 'published' })
    pressOn(stamp, 'stamp')
    pressOn(stamp, 'slip:me')
    const card = stampCard(stamp.state, stampEnglish)
    expect(card.lines.find(line => line.chosen)?.reach).toBe('me')
    expect(card.standing.reach).toBe('published')
    const back = layBack(card, 320, 470, LOOK, standInMeasure)
    expect(back.placed.map(one => one.fitted.text)).toEqual(['Published'])
    expect(stamp.spoken.title).toMatch(/^Who can read this\. Published\./)
    stamp.dispose()
  }, 60_000)

  it('paints only what is seen: its die when made, its back at its place, its face when turned up, its wax when pressed', () => {
    listen()
    const shelf = makeStamp({ ...lent, scene: standInScene({ anchor: 'shelf', tier: 'high' }).scene })
    expect(shelf.painted).toEqual(['die'])
    shelf.dispose()
    const stamp = makeStamp({ ...lent, scene: standInScene({ tier: 'high' }).scene })
    expect([...stamp.painted].sort()).toEqual(['back', 'die'])
    const made = stamp.textureBytes
    pressOn(stamp, 'stamp')
    stamp.update(1 / 60, 5)
    expect([...stamp.painted].sort()).toEqual(['back', 'die', 'face', 'token:circle', 'token:me', 'token:published'])
    expect(stamp.textureBytes).toBeGreaterThan(made)
    pressOn(stamp, 'slip:published')
    pressOn(stamp, 'stamp')
    stamp.hear({ seq: 1, posted: 'published' })
    stamp.update(1 / 60, 10)
    expect(stamp.painted).toContain('wax')
    expect(stamp.textureBytes).toBeLessThan(TEXTURE_BUDGET)
    stamp.dispose()
  }, 60_000)

  it('rises and tips when it is picked up, its shadow lying further from the key, wider and lighter', () => {
    const stamp = makeStamp({ ...lent, scene: standInScene().scene })
    const lying = labelled(stamp.node as unknown as Node3D, 'journal:stamp:lying')[0]!
    stamp.update(0, 1)
    const was = { x: lying.position.x, y: lying.position.y, scale: lying.scale.x }
    const at = stamp.parts.get('stamp') as unknown as Node3D
    const low = at.position.z
    stamp.carried!(true)
    stamp.update(1 / 60, 5)
    expect(at.position.z).toBeGreaterThan(low + 0.8)
    expect(lying.scale.x).toBeGreaterThan(was.scale)
    expect(Math.hypot(lying.position.x - was.x, lying.position.y - was.y)).toBeGreaterThan(0.3)
    // Away from the key, which stands upper left: down and to the right.
    expect(lying.position.x).toBeGreaterThan(was.x)
    expect(lying.position.y).toBeLessThan(was.y)
    stamp.carried!(false)
    stamp.update(1 / 60, 10)
    expect(at.position.z).toBeCloseTo(low, 5)
    stamp.dispose()
  }, 60_000)
})

// ── what it is told, and how its card reads ───────────────────────────

describe('the stamp\'s news and its card', () => {
  const me = 'stamp-x'
  const waiting = (state: StampState, seq: number): StampState =>
    ({ ...state, stage: 'pressing', waiting: { seq, kind: 'post', reach: state.reach, since: 0 } })

  it('reads news only in its own shape', () => {
    expect(readNews(null)).toBeNull()
    expect(readNews('posted')).toBeNull()
    expect(readNews({ posted: 'everyone', others: -2, circle: { joined: 'yes' }, seq: 1.5 })).toEqual({})
    expect(readNews({ posted: null, others: 2.7, community: true, circle: { joined: true, room: '  lounge  ' }, seq: 3, busy: true }))
      .toEqual({ posted: null, others: 2, community: true, circle: { joined: true, room: 'lounge' }, seq: 3, busy: true })
    // Only me is where an entry posted nowhere stands: it is never news of a post.
    expect(readNews({ posted: 'me' })).toEqual({})
    expect(readNews({ posted: 'circle', entry: '  sig-1  ' })).toEqual({ posted: 'circle', entry: 'sig-1' })
  })

  it('answers the press that waits, keeps waiting while busy, and gives up after its wait', () => {
    const start = waiting(STAMP_START, 4)
    expect(stampHeard(start, { seq: 3, posted: 'published' }, me, 1)).toMatchObject({ stage: 'pressing', posted: 'published' })
    expect(stampHeard(start, { seq: 4, busy: true }, me, 5).waiting?.since).toBe(5)
    expect(stampHeard(start, { seq: 4, posted: 'published' }, me, 1)).toMatchObject({ stage: 'open', posted: 'published', why: null, waiting: null })
    expect(stampHeard(start, { seq: 4, failed: true }, me, 1)).toMatchObject({ stage: 'open', why: 'failed', waiting: null })
    // Another stamp's answer says how the entry stands, and leaves this one's press waiting.
    expect(stampHeard(start, { stamp: 'other', seq: 4, posted: 'published' }, me, 1))
      .toMatchObject({ stage: 'pressing', posted: 'published', waiting: start.waiting })
    expect(stampWaited(start, STAMP_WAIT_SECONDS - 0.1)).toBe(start)
    expect(stampWaited(start, STAMP_WAIT_SECONDS)).toMatchObject({ stage: 'open', why: 'unheard', waiting: null })
  })

  it('takes a standing record whole: a field it leaves out is reset, never left stale', () => {
    const was = stampHeard(STAMP_START, { posted: 'circle', entry: 'entry-1', others: 4, community: true, circle: { joined: true, room: 'lounge' } }, me, 0)
    expect(was).toMatchObject({ posted: 'circle', reach: 'circle', entry: 'entry-1', others: 4, community: true })
    expect(stampHeard(was, { posted: null, entry: 'entry-2' }, me, 0))
      .toMatchObject({ posted: null, reach: 'me', entry: 'entry-2', others: 0, community: false, circle: null })
    // News that is not a standing record changes only what it names.
    expect(stampHeard(was, { others: 6 }, me, 0)).toMatchObject({ posted: 'circle', entry: 'entry-1', others: 6, community: true })
  })

  it('presses from where the entry stands to where it is chosen, and never posts at only me', () => {
    expect(stampPressFor({ reach: 'me', posted: null })).toBeNull()
    expect(stampPressFor({ reach: 'circle', posted: 'circle' })).toBeNull()
    expect(stampPressFor({ reach: 'me', posted: 'circle' })).toEqual({ kind: 'take', reach: 'circle' })
    expect(stampPressFor({ reach: 'circle', posted: 'published' })).toEqual({ kind: 'post', reach: 'circle' })
    expect(stampPressFor({ reach: 'published', posted: null })).toEqual({ kind: 'post', reach: 'published' })
  })

  it('offers the three reaches and no other, published said public in a community', () => {
    expect([...STAMP_REACHES]).toEqual(['me', 'circle', 'published'])
    expect(stampCanReach(STAMP_START, 'circle')).toBe(false)
    expect(stampCanReach({ circle: { joined: true } }, 'circle')).toBe(true)
    const card = stampCard(STAMP_START, stampEnglish)
    expect(card.lines.map(line => line.label)).toEqual(['Only me', 'A room circle', 'Published'])
    expect(card.lines.map(line => line.chosen)).toEqual([true, false, false])
    expect(card.lines[1]).toMatchObject({ open: false, said: 'Join a room to share it with that room\'s circle.' })
    const public_ = stampCard({ ...STAMP_START, community: true, circle: { joined: true, room: 'lounge' } }, stampEnglish)
    expect(public_.lines[2]!.label).toBe('Public')
    expect(public_.lines[1]!.said).toBe('Those who hold the secret of the room “lounge” can read it.')
  })

  it('shows how many others wrote about the cigar only above zero', () => {
    expect(stampCard(STAMP_START, stampEnglish).others).toBe('')
    expect(stampCard({ ...STAMP_START, others: 1 }, stampEnglish).others).toBe('One other person wrote about this cigar.')
    expect(stampCard({ ...STAMP_START, others: 12 }, stampEnglish).others).toBe('12 other people wrote about this cigar.')
  })

  it('says what a press does now, and that a post stays until it is taken back', () => {
    const status = (state: Partial<StampState>): string => stampCard({ ...STAMP_START, ...state }, stampEnglish).status
    expect(status({})).toBe('Press the stamp to choose who can read this.')
    expect(status({ stage: 'open' })).toBe('Choose who can read it, then press the stamp.')
    expect(status({ stage: 'open', reach: 'published' })).toBe('Press the stamp again to post it.')
    expect(status({ stage: 'open', reach: 'circle', posted: 'circle' })).toBe('Posted. Press the wax seal to take it back.')
    expect(status({ stage: 'open', reach: 'me', posted: 'circle' })).toBe('Press the stamp again: only you will read it.')
    expect(stampCard(waiting(STAMP_START, 1), stampEnglish).status).toBe('Posting…')
    expect(stampCard({ ...STAMP_START, stage: 'open', posted: 'circle' }, stampEnglish).stands).toBe('Posted (A room circle).')
    expect(stampCard(STAMP_START, stampEnglish).stands).toBe('Not posted: only you can read it.')
    expect(stampCard(STAMP_START, stampEnglish).stays).toBe('A post stays until you take it back.')
    expect(stampCard({ ...STAMP_START, posted: 'circle' }, stampEnglish).stays).toBe('')
  })
})

// ── its shapes ────────────────────────────────────────────────────────

describe('the stamp\'s shapes', () => {
  it('lays a picture upright on a quad facing the viewer, and across a disc', () => {
    // A flat picture is the kit's one flat quad (kit/parts/flat-quad.ts).
    const quad = flatQuad(2, 1)
    expect([...quad.normals]).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])
    // The picture's top (v = 0) is the quad's top.
    expect(quad.positions[1]).toBeGreaterThan(0)
    expect([quad.uvs[0], quad.uvs[1]]).toEqual([0, 0])
    const winding = (arrays: { positions: Float32Array; indices: Uint32Array }, at: number): number => {
      const p = (i: number): [number, number] => [arrays.positions[arrays.indices[at + i]! * 3]!, arrays.positions[arrays.indices[at + i]! * 3 + 1]!]
      const [a, b, c] = [p(0), p(1), p(2)]
      return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    }
    for (let at = 0; at < quad.indices.length; at += 3) expect(winding(quad, at)).toBeGreaterThan(0)
    const disc = discArrays(1, 12)
    expect(disc.indices.length).toBe(36)
    for (let at = 0; at < disc.indices.length; at += 3) expect(winding(disc, at)).toBeGreaterThan(0)
    // A card or a token: its face fanned toward the viewer, its walls facing out.
    for (const outline of [cardOutline(), ...STAMP_REACHES.map(reach => tokenOutline(TOKENS[reach]))]) {
      const fan = fanArrays(outline, 0.1)
      for (let at = 0; at < fan.indices.length; at += 3) expect(winding(fan, at)).toBeGreaterThan(0)
      const walls = wallArrays(outline, 0.1)
      for (let k = 0; k < walls.normals.length / 3; k += 4) {
        const [x, y] = [walls.positions[k * 3]!, walls.positions[k * 3 + 1]!]
        const [nx, ny] = [walls.normals[k * 3]!, walls.normals[k * 3 + 1]!]
        expect(x * nx + y * ny).toBeGreaterThan(0)
      }
    }
  })

  it('runs the handle\'s grain down its length: the picture turned a quarter on the turning', () => {
    const turning = { positions: new Float32Array(6), normals: new Float32Array(6), uvs: new Float32Array([0.1, 0.9, 0.3, 0.7]), indices: new Uint32Array(0) }
    expect([...turnedAlong(turning).uvs]).toEqual([...new Float32Array([0.9, 0.1, 0.7, 0.3])])
  })

  it('cuts three tokens of three shapes, lying askew on the card and inside it', () => {
    expect(new Set(STAMP_REACHES.map(reach => TOKENS[reach].shape)).size).toBe(3)
    expect(new Set(STAMP_REACHES.map(reach => TOKENS[reach].yaw)).size).toBe(3)
    for (const reach of STAMP_REACHES) {
      for (const [x, y] of tokenOutline(TOKENS[reach])) {
        const on = onCard(TOKENS[reach], x, y)
        expect(Math.abs(on.x), reach).toBeLessThan(CARD.wide / 2)
        expect(Math.abs(on.y), reach).toBeLessThan(CARD.tall / 2)
      }
    }
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('the stamp\'s words', () => {
  const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the stamp uses and nothing more, all under journal.stamp', () => {
    const K = STAMP_CARD_KEYS
    const used = [
      STAMP_KEYS.label, STAMP_KEYS.short, STAMP_KEYS.hint, STAMP_KEYS.open, STAMP_KEYS.close, STAMP_KEYS.post, STAMP_KEYS.take,
      ...STAMP_REACHES.map(reach => STAMP_KEYS.choose(reach)),
      ...STAMP_SCHEMA.wood.options.map(wood => STAMP_KEYS.wood(wood)),
      K.title, K.prompt, K.busy, K.taking, K.posted, K.postedPublished, K.unposted, K.stays, K.failed, K.unheard, K.chosen,
      ...(['open', 'choose', 'take', 'only'] as const).map(ask => K.ask(ask)),
      ...(['me', 'circle', 'published', 'public'] as const).map(reach => K.reach(reach)),
      ...(['me', 'circle', 'published', 'public', 'apart'] as const).map(said => K.said(said)),
      `${K.others}.one`, `${K.others}.other`,
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.stamp.')).toBe(true)
    // Each locale says them in its own words, not in English.
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of [STAMP_KEYS.hint, K.title, K.stays, K.said('me'), STAMP_KEYS.post, K.ask('open'), K.ask('choose'), K.ask('take'), K.ask('only'), K.unposted]) {
        expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
      }
    }
  })

  it('fit the card in every language at every tier, a long room\'s name shortened where it shows and whole where it is said', () => {
    const room = 'The Long Evening Lounge Of The Old Havana Cigar Smokers Association Of Madrid'.slice(0, 80)
    expect([...shownRoom(room)].length).toBe(STAMP_ROOM_SHOWN)
    expect(shownRoom(room).endsWith('…')).toBe(true)
    const states: [StampState, 'circle' | null][] = [
      [{ ...STAMP_START, others: 12 }, null],
      [{ ...STAMP_START, stage: 'open', others: 12, community: true, circle: { joined: true, room } }, null],
      [{ ...STAMP_START, stage: 'open', others: 12 }, 'circle'],
      [{ ...STAMP_START, stage: 'open', reach: 'circle', others: 12, circle: { joined: true, room } }, null],
      [{ ...STAMP_START, stage: 'open', reach: 'circle', posted: 'circle', others: 12, circle: { joined: true, room } }, null],
      [{ ...STAMP_START, stage: 'open', posted: 'published', others: 12 }, null],
      [{ ...STAMP_START, stage: 'pressing', reach: 'published', waiting: { seq: 1, kind: 'take', reach: 'published', since: 0 } }, null],
      [{ ...STAMP_START, stage: 'open', reach: 'published', why: 'failed', others: 12 }, null],
      [{ ...STAMP_START, stage: 'open', reach: 'published', why: 'unheard', others: 12 }, null],
    ]
    const problems: string[] = []
    for (const locale of locales) {
      const say: StampSay = (key, params) => stampWord(key, params, (k, p) => {
        const at = p && 'count' in p ? `${k}.${p['count'] === 1 ? 'one' : 'other'}` : k
        const text = WORDS[locale]![at]
        return text === undefined ? k : text.replace(/\{(\w+)\}/g, (_, name: string) => String(p?.[name] ?? ''))
      })
      for (const W of [640, 512, 384]) {
        const H = Math.round(W * (CARD.tall / CARD.wide)), cm = W / CARD.wide
        for (const [state, focus] of states) {
          const card = stampCard(state, say, focus)
          if (state.circle?.room) expect(card.spoken, locale).toContain(room)
          const laid = [layFace(card, W, LOOK, standInMeasure), layBack(card, W / 2, H / 2, LOOK, standInMeasure),
            ...card.lines.map(line => layToken(TOKENS[line.reach], line, Math.round(TOKENS[line.reach].wide * cm), Math.round(TOKENS[line.reach].tall * cm), LOOK, standInMeasure))]
          for (const one of laid) problems.push(...one.problems.map(problem => `${locale} ${W}: ${problem}`))
          // Nothing is cut: every letter of every block is laid on a line.
          for (const one of laid.flatMap(layout => layout.placed)) {
            expect(one.fitted.layout.lines.map(line => line.text).join('').replace(/\s+/g, ''), `${locale} ${one.part}`).toBe(one.fitted.text.replace(/\s+/g, ''))
          }
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('never breaks a word across lines: a word too long for its measure is a word that does not fit', () => {
    const block = { style: 'control' as const, pxPerRem: 16, ink: LOOK.inkLoud, lines: 2 }
    expect(fitWords('Опубликовано', block, 60, standInMeasure).fits).toBe(false)
    expect(fitWords('Опубликовано', block, 200, standInMeasure).fits).toBe(true)
    expect(fitWords('Der Kreis eines Raums', block, 120, standInMeasure)).toMatchObject({ fits: true })
    // Scripts written without spaces break between any two letters.
    expect(wordsOf('谁能读到 the room')).toEqual(['the', 'room'])
  })

  it('reads in the scene\'s language where it has the words, and never as a bare key', () => {
    const japanese = (key: string): string => WORDS['ja']![key] ?? key
    expect(stampWord(STAMP_CARD_KEYS.title, undefined, japanese)).toBe(WORDS['ja']![STAMP_CARD_KEYS.title])
    expect(stampWord(STAMP_CARD_KEYS.title, undefined, key => key)).toBe('Who can read this')
    expect(stampWord(STAMP_KEYS.label)).toBe('a stamp that posts the entry')
    expect(stampWord('journal.stamp.nothing')).toBe('journal.stamp.nothing')
  })
})

// ── its bee ───────────────────────────────────────────────────────────

/** The hive's IoC as far as a bee asks of it. */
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

describe('the stamp\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  it('offers the word as the press, and brings the stamp only when the registry is asked to', async () => {
    await import('./stamp.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['stamp'])
    expect(registry.roleOf('stamp')).toBe('press')
    expect(registry.named('stamp')).toBeUndefined()
    const [brought] = await registry.load(['stamp'])
    expect(brought?.name).toBe('stamp')
    expect(decorRole(brought!)).toBe('press')
    expect(registry.named('stamp')).toBe(brought)
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./stamp.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.StampDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its directory ─────────────────────────────────────────────────────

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

/** Every module a source names, at load or later. */
const named = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

describe('the stamp\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['stamp.drone.ts', 'stamp-decor.ts', 'stamp.fixtures.ts', 'stamp.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the stamp\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'stamp.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./stamp-decor.js\')')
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

  it('draws no wax, paper or hexagon of its own: the die and the wax are the kit\'s one wax mark', () => {
    const paint = readFileSync(join(here, 'stamp-paint.ts'), 'utf8')
    const decor = readFileSync(join(here, 'stamp-decor.ts'), 'utf8')
    // The copies the audit named (documentation/journal-traits-and-units.md 2.5): gone.
    for (const copy of [/function paintSeal\b/, /function waxMark\b/, /function paintStock\b/, /function hexagon\b/, /function fibreTile\b/]) expect(paint).not.toMatch(copy)
    for (const copy of [/function waxProfile\b/, /function quadArrays\b/]) expect(decor).not.toMatch(copy)
    // What stands in their place.
    expect(paint).toMatch(/from '\.\.\/\.\.\/kit\/parts\/wax\/wax-paint\.js'/)
    expect(decor).toMatch(/paintWaxFace\(ctx, w, dieMark\(\), \{ look, as: 'die', mirrored: true/)
    expect(decor).toMatch(/waxPuddle\(\{ \.\.\.WAX, turns \}\)/)
  })

  it('holds no colour of its own: every colour is the look\'s', () => {
    // The look spec's own test for a colour literal (look/journal-look.spec.ts).
    const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const holders = sourcesHere()
      .filter(path => !path.endsWith('.spec.ts'))
      .filter(path => LITERAL.test(readFileSync(path, 'utf8')))
    expect(holders).toEqual([])
  })
})
