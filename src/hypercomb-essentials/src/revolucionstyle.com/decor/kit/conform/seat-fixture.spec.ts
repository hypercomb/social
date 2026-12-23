// revolucionstyle.com/decor/kit/conform/seat-fixture.spec.ts
//
// THE FIXTURE OF A SEAT (contract version 5, W3-R01): the ashtray's rest
// holds the real cigar.
//
// The real ashtray, the real cigar, the real stage and the real registry.
// Neither artifact imports the other, and neither is changed: the ashtray
// already says where its rests are (`AshtrayInstance.rests`, `cigarInRest`),
// and here those are said as seats, the one thing its own file does not yet
// do (that is the ashtray's package, W3-R11). What says them is a few lines
// below (`restsAsSeats`), and it is all a host has to do to hold another
// artifact.
//
// What is held to:
//
//   - the ashtray, saying seats, conforms to version 5 as every artifact does;
//   - the cigar lies in the rest as a cigar does: along it, its lit foot
//     over the bowl, its head out past the rim, on the bottom of the
//     channel, its own up out of the desk, at the size the rest's room
//     allows;
//   - it is still the cigar: stepped, pressed as itself, told where it sits,
//     shown again in a still;
//   - it goes where the ashtray goes; a hand takes it out to its own anchor;
//     a rest that is no longer there stands it back in the room;
//   - the guest is whatever the registry brings for the word (D-38): the
//     tile's own module by its signature where one is named, the shipped one
//     where that fails, and nothing at all where the word cannot be had;
//   - a rest that asks for its cigar is filled through the same door.
//
// The 3D library and the application are stand-ins that keep what they were
// asked, turns and all, so where the cigar lies is worked out from the nodes
// themselves. What it looks like is proved by stills (the W3-R01 report).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as PIXI from 'pixi.js'
import { DecorRegistry, conformDecor, type DecorArtifact, type DecorContext, type DecorInstance, type DecorProps, type DecorSeat } from '../decor.js'
import { DecorStage, type DecorStageSetup } from '../../stage/decor-stage.js'
import { eveningLounge, eveningLoungeRig } from '../../settings/evening-lounge/rig.js'
import { ashtrayDecor, type AshtrayInstance } from '../../artifacts/ashtray/ashtray-decor.js'
import { ASHTRAY, FOOT_OVER, cigarInRest, type AshtrayRest } from '../../artifacts/ashtray/ashtray-shape.js'
import { ashtrayFixtures } from '../../artifacts/ashtray/ashtray.fixtures.js'
import { cigarDecor, type CigarInstance } from '../../artifacts/cigar/cigar-decor.js'
import { cigarExtent, cigarMeasure } from '../../artifacts/cigar/cigar-shapes.js'
import { cigarFixtures } from '../../artifacts/cigar/cigar.fixtures.js'

vi.setConfig({ testTimeout: 120_000 })

// ── the stand-in 3D library ───────────────────────────────────────────

class Point3 {
  x = 0; y = 0; z = 0
  set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this }
}
type Way = { x: number; y: number; z: number }
type Turn = { x: number; y: number; z: number; w: number }

/** A way turned by a quaternion. */
const turnedBy = (q: Turn, v: Way): Way => {
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x)
  return { x: v.x + q.w * tx + (q.y * tz - q.z * ty), y: v.y + q.w * ty + (q.z * tx - q.x * tz), z: v.z + q.w * tz + (q.x * ty - q.y * tx) }
}

/** A node of the 3D scene: what the stage and the two artifacts touch, and
 *  the sums of where a point of it comes to be. */
class Node3D {
  label = ''
  eventMode = 'auto'
  visible = true
  parent: Node3D | null = null
  readonly children: Node3D[] = []
  readonly position = new Point3()
  readonly rotation = new Point3()
  readonly scale = new Point3().set(1, 1, 1)
  /** Set, it is how the node is turned; else its three angles are. */
  quaternion: Turn | null = null
  destroyed = false
  constructor(options: { parent?: Node3D } = {}) { options.parent?.addChild(this) }
  addChild(child: Node3D): Node3D { child.removeFromParent(); child.parent = this; this.children.push(child); return child }
  removeChild(child: Node3D): void { if (child.parent === this) child.removeFromParent() }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  lookAt(): void { /* aimed */ }
  /** A point of this node in the frame of `under` (the world, with none):
   *  each node's size, its turn (about Z, then Y, then X, as the library
   *  turns, or its quaternion) and its place, from this one out. */
  within(point: Way, under: Node3D | null = null): Way {
    let { x, y, z } = point
    for (let at: Node3D | null = this; at && at !== under; at = at.parent) {
      x *= at.scale.x; y *= at.scale.y; z *= at.scale.z
      if (at.quaternion) ({ x, y, z } = turnedBy(at.quaternion, { x, y, z }))
      else {
        let c = Math.cos(at.rotation.z), s = Math.sin(at.rotation.z)
        ;[x, y] = [x * c - y * s, x * s + y * c]
        c = Math.cos(at.rotation.y); s = Math.sin(at.rotation.y)
        ;[x, z] = [x * c + z * s, z * c - x * s]
        c = Math.cos(at.rotation.x); s = Math.sin(at.rotation.x)
        ;[y, z] = [y * c - z * s, y * s + z * c]
      }
      x += at.position.x; y += at.position.y; z += at.position.z
    }
    return { x, y, z }
  }
  toGlobal(point: Way, out = new Point3()): Point3 {
    const at = this.within(point)
    return out.set(at.x, at.y, at.z)
  }
  destroy(options?: { children?: boolean }): void {
    if (this.destroyed) return
    this.destroyed = true
    const children = [...this.children]
    this.removeFromParent()
    if (options?.children) for (const child of children) child.destroy(options)
  }
}
class Geometry3D {
  destroyed = 0
  constructor(readonly arrays: unknown) {}
  destroy(): void { this.destroyed++ }
}
class PlaneGeometry extends Geometry3D {}
class Made {
  destroyed = 0
  label = ''
  alpha: number
  emissive?: { strength: number }
  baseColor?: number
  constructor(readonly options: Record<string, unknown> = {}) {
    this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1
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
  constructor(options: { intensity?: number; parent?: Node3D } = {}) { super(options); this.intensity = options.intensity ?? 1 }
}
class ParticleContainer3D extends Node3D {
  readonly blendMode: string
  constructor(options: { capacity?: number; blendMode?: string; parent?: Node3D } = {}) { super(options); this.blendMode = options.blendMode ?? 'normal' }
  setParticleAt(): void { /* laid */ }
  upload(): void { /* sent */ }
}

/** What a press lands on, until the next is aimed. */
let hit: Node3D | null = null
class Room extends Node3D {
  readonly root = new Node3D()
  readonly camera = { fov: 0, near: 0, far: 0, position: new Point3(), lookAt(): void { /* aimed */ } }
  raycast(): { target: Node3D } | null { return hit ? { target: hit } : null }
  override destroy(options?: { children?: boolean }): void {
    if (options?.children) this.root.destroy(options)
    super.destroy()
  }
}

const LIB = {
  View3D: Room, Container3D: Node3D, DirectionalLight: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial,
  PointLight, ParticleContainer3D, Vector3: Point3,
} as unknown as typeof import('@pixi/3d')
/** What an artifact is lent with no stage: the same libraries. */
const lent = { pixi: PIXI, p3d: LIB } as unknown as DecorContext

/** A canvas brush for jsdom, which has canvases and no brush: it answers
 *  every call and hands back blank pixels. */
function brush(width: number, height: number): unknown {
  const kept: Record<string | symbol, unknown> = {
    canvas: { width, height },
    measureText: (text: string) => ({ width: [...text].length * 6 }),
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop() { /* a stop */ } }),
    createRadialGradient: () => ({ addColorStop() { /* a stop */ } }),
    createPattern: () => ({}),
    font: '10px serif',
  }
  return new Proxy(kept, {
    get: (target, key) => (key in target ? target[key] : () => undefined),
    set: (target, key, value) => { target[key] = value; return true },
  })
}

// ── the ashtray's rests, said as seats ────────────────────────────────

/** A robusto as the cigar draws one, part smoked: what the rest's room is
 *  measured for, so a robusto lies in it life size. */
const ROBUSTO = cigarMeasure('robusto')
const CUT = { length: ROBUSTO.end - ROBUSTO.head, radius: ROBUSTO.radius }
const REST_ROOM = { x: cigarExtent(ROBUSTO).x, y: cigarExtent(ROBUSTO).y }

/**
 * An ashtray's rests as seats, from what the ashtray already says of them:
 * where a cigar's middle lies in each (`cigarInRest`), along the rest toward
 * the bowl (`right`), its own up out of the desk (`up`; the ashtray's frame
 * has z up from the desk), in the room a robusto takes. A rest takes the
 * cigar and nothing else, unless it is told to ask for one itself.
 */
const restsAsSeats = (rests: readonly AshtrayRest[], asks?: (index: number) => DecorSeat['asks']): DecorSeat[] =>
  rests.flatMap((rest, index): DecorSeat[] => {
    const laid = cigarInRest(rest, CUT)
    if (!laid) return []
    const asked = asks?.(index)
    return [{
      name: `rest-${index + 1}`,
      at: { x: laid.x, y: laid.y, z: laid.z },
      room: REST_ROOM,
      right: { x: Math.cos(laid.turn), y: Math.sin(laid.turn), z: 0 },
      up: { x: 0, y: 0, z: 1 },
      ...(asked ? { asks: asked } : { words: ['cigar'] }),
    }]
  })

const TRAY = ashtrayDecor as unknown as DecorArtifact
const CIGAR = cigarDecor as unknown as DecorArtifact

/** One making, and the scene handle it was lent. */
interface Making<T> { readonly made: T; readonly scene: DecorContext['scene'] }
/** An artifact as it is, keeping what it makes. */
const keeping = <T>(artifact: DecorArtifact, into: Making<T>[]): DecorArtifact => ({
  ...artifact,
  make: (context: DecorContext, props?: DecorProps): DecorInstance => {
    const made = artifact.make(context, props)
    into.push({ made: made as unknown as T, scene: context.scene })
    return made
  },
})
/** The ashtray as it is, its rests said as seats. Everything else about it
 *  is its own: every member is read off the real one. */
const seating = (into: Making<AshtrayInstance>[] = [], asks?: (index: number) => DecorSeat['asks']): DecorArtifact => ({
  ...TRAY,
  make: (context: DecorContext, props?: DecorProps): DecorInstance => {
    const made = TRAY.make(context, props) as unknown as AshtrayInstance
    into.push({ made, scene: context.scene })
    return new Proxy(made, {
      get: (target, key) => (key === 'seats' ? restsAsSeats(target.rests, asks) : Reflect.get(target, key, target)),
      has: (target, key) => key === 'seats' || key in target,
    }) as unknown as DecorInstance
  },
})

// ── the world it is stood in ──────────────────────────────────────────

function world(size = { width: 800, height: 600 }) {
  const trays: Making<AshtrayInstance>[] = []
  const cigars: Making<CigarInstance>[] = []
  const apps: { canvas: HTMLCanvasElement }[] = []
  const openApp = () => {
    const canvas = document.createElement('canvas')
    canvas.setPointerCapture = (): void => { /* held */ }
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: size.width, bottom: size.height, ...size, x: 0, y: 0, toJSON: () => ({}) })
    canvas.toDataURL = (type?: string): string => `data:${type};base64,`
    const app = { canvas, stage: new Node3D(), renderer: { resize(): void { /* any size */ } }, render(): void { /* drawn */ }, destroy: (): void => { canvas.remove() } }
    apps.push(app)
    return app
  }
  const host = document.createElement('div')
  Object.defineProperty(host, 'clientWidth', { value: size.width })
  Object.defineProperty(host, 'clientHeight', { value: size.height })
  document.body.appendChild(host)
  const open = async () => openApp() as unknown as PIXI.Application
  return {
    trays, cigars,
    /** The ashtray with its seats, and the real cigar, unless told otherwise. */
    mount: (artifacts: readonly DecorArtifact[] = [seating(trays), keeping(CIGAR, cigars)], over: Partial<DecorStageSetup> = {}): DecorStage =>
      new DecorStage({ p3d: LIB, setting: eveningLounge, rig: eveningLoungeRig, ...over }, host, openApp() as unknown as PIXI.Application, artifacts, open),
    get canvas(): HTMLCanvasElement { return apps.at(-1)!.canvas },
  }
}

const nodeOf = (made: { readonly node: unknown }): Node3D => made.node as Node3D
/** What a made thing's guests hang from: the stage's turn of it. */
const turnOf = (made: { readonly node: unknown }): Node3D => nodeOf(made).parent!
/** What stands a guest in its seat: between its host's turn and its own tilt. */
const holderOf = (made: { readonly node: unknown }): Node3D => nodeOf(made).parent!.parent!.parent!
/** The first thing of it a press can land on. */
const partOf = (made: { readonly node: unknown }): Node3D => {
  const find = (at: Node3D): Node3D | null => (at instanceof Mesh3D ? at : at.children.map(find).find(Boolean) ?? null)
  return find(nodeOf(made))!
}

let frames = new Map<number, FrameRequestCallback>()
let nextFrame = 0
let clock = 0
const pump = (times = 1): void => {
  for (let i = 0; i < times; i++) {
    clock += 1000 / 60
    const due = [...frames.values()]
    frames = new Map()
    for (const run of due) run(clock)
  }
}
/** Let what was asked for and not yet answered come. */
const settle = async (): Promise<void> => { for (let i = 0; i < 12; i++) await Promise.resolve() }

const pointer = (canvas: HTMLCanvasElement, type: string, x: number, y: number): void => {
  const Made = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
  canvas.dispatchEvent(new Made(type, { clientX: x, clientY: y, button: 0, bubbles: true, ...({ pointerId: 1, pointerType: 'mouse' } as object) } as PointerEventInit))
}
const press = (canvas: HTMLCanvasElement, on: Node3D, at = { x: 100, y: 100 }): void => {
  hit = on
  pointer(canvas, 'pointerdown', at.x, at.y)
  pointer(canvas, 'pointerup', at.x, at.y)
}
const drag = (canvas: HTMLCanvasElement, on: Node3D, from: { x: number; y: number }, to: { x: number; y: number }): void => {
  hit = on
  pointer(canvas, 'pointerdown', from.x, from.y)
  pointer(canvas, 'pointermove', from.x + 12, from.y)
  pointer(canvas, 'pointermove', to.x, to.y)
  pointer(canvas, 'pointerup', to.x, to.y)
}

beforeEach(() => {
  frames = new Map()
  clock = 0
  hit = null
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback): number => { frames.set(++nextFrame, run); return nextFrame })
  vi.stubGlobal('cancelAnimationFrame', (id: number): void => { frames.delete(id) })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    return kind === '2d' ? brush(this.width, this.height) as never : null
  } as never)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

/** Where the cigar lies, in its ashtray's own frame: its middle, its lit
 *  foot, its head, and where its own up points. */
const lying = (cigar: CigarInstance, tray: AshtrayInstance) => {
  const node = nodeOf(cigar), under = turnOf(tray)
  const middle = node.within({ x: 0, y: 0, z: 0 }, under)
  const top = node.within({ x: 0, y: 1, z: 0 }, under)
  const [first, second] = tray.rests
  return {
    middle,
    foot: node.within({ x: cigar.measure.end, y: 0, z: 0 }, under),
    head: node.within({ x: cigar.measure.head, y: 0, z: 0 }, under),
    up: { x: top.x - middle.x, y: top.y - middle.y, z: top.z - middle.z },
    /** The ashtray's own middle: halfway between two rests that face. */
    centre: { x: (first!.at.x + second!.at.x) / 2, y: (first!.at.y + second!.at.y) / 2 },
  }
}

// ── the fixture ───────────────────────────────────────────────────────

describe('the ashtray\'s rest holds the real cigar (W3-R01)', () => {
  it('conforms to version 5: the ashtray as it is, the ashtray saying seats, and the cigar', () => {
    const fixtures = ashtrayFixtures as never
    expect(conformDecor(TRAY, fixtures, { context: lent })).toEqual([])
    // Its seats are looked over after every set, so with two rests and four.
    expect(conformDecor(seating(), fixtures, { context: lent })).toEqual([])
    expect(conformDecor(seating([], () => ({ word: 'cigar', props: { vitola: 'churchill' } })), fixtures, { context: lent })).toEqual([])
    expect(conformDecor(CIGAR, cigarFixtures as never, { context: lent })).toEqual([])
    // What the fixture says of a rest is a seat a frame can fill.
    const made = TRAY.make(lent, { made: 'red', rests: 'four', ash: 0 }) as unknown as AshtrayInstance
    expect(restsAsSeats(made.rests).map(seat => seat.name)).toEqual(['rest-1', 'rest-2', 'rest-3', 'rest-4'])
    made.dispose()
  })

  it('lays the cigar in the rest as a cigar lies there', () => {
    const w = world()
    const stage = w.mount()
    stage.stand('ashtray', 'prop')
    stage.stand('cigar', 'beside-header')
    expect(stage.seats('ashtray').map(seat => seat.name)).toEqual(['rest-1', 'rest-2'])
    expect(stage.seat('cigar', 'ashtray', 'rest-1')).toBe(true)
    expect(stage.seatOf('cigar')).toEqual({ host: 'ashtray', seat: 'rest-1' })
    pump(3)

    const tray = w.trays[0]!.made, cigar = w.cigars[0]!.made
    // It hangs from the ashtray: where the ashtray is stood, tipped or
    // carried, the cigar is.
    expect(holderOf(cigar).parent).toBe(turnOf(tray))
    const rest = tray.rests[0]!
    const { middle, foot, head, up, centre } = lying(cigar, tray)
    const out = (point: Way): number => Math.hypot(point.x - centre.x, point.y - centre.y)

    // Its lit foot over the bowl, that far in from the lip; its head out
    // past the rim.
    expect(out(foot)).toBeCloseTo(ASHTRAY.lip - FOOT_OVER, 9)
    expect(out(foot)).toBeLessThan(ASHTRAY.lip)
    expect(out(head)).toBeGreaterThan(ASHTRAY.radius)
    // Along the rest, toward the bowl, and level.
    const length = Math.hypot(foot.x - head.x, foot.y - head.y, foot.z - head.z)
    expect(length).toBeCloseTo(CUT.length, 9)
    const along = { x: (foot.x - head.x) / length, y: (foot.y - head.y) / length, z: (foot.z - head.z) / length }
    expect(along.x).toBeCloseTo(Math.cos(rest.toward), 9)
    expect(along.y).toBeCloseTo(Math.sin(rest.toward), 9)
    expect(along.z).toBeCloseTo(0, 9)
    // Over the rest itself: the rest's own point is on its line.
    expect((rest.at.x - middle.x) * along.y - (rest.at.y - middle.y) * along.x).toBeCloseTo(0, 9)
    // On the bottom of the channel: its underside touches it.
    expect(middle.z - cigar.measure.radius).toBeCloseTo(rest.at.z, 9)
    // Its own up out of the desk, and life size: a robusto in a robusto's room.
    expect(up.x).toBeCloseTo(0, 9)
    expect(up.y).toBeCloseTo(0, 9)
    expect(up.z).toBeCloseTo(1, 9)
    expect(holderOf(cigar).scale.x).toBeCloseTo(1, 12)
    // Exactly where the ashtray's own sums lay a cigar.
    const laid = cigarInRest(rest, CUT)!
    expect([middle.x, middle.y, middle.z].map(n => +n.toFixed(9))).toEqual([laid.x, laid.y, laid.z].map(n => +n.toFixed(9)))

    // The other rest faces the other way, and holds it the same.
    expect(stage.seat('cigar', 'ashtray', 'rest-2')).toBe(true)
    pump(3)
    const other = lying(cigar, tray)
    expect(out(other.foot)).toBeCloseTo(ASHTRAY.lip - FOOT_OVER, 9)
    expect((other.foot.x - other.head.x) / length).toBeCloseTo(-along.x, 9)
    expect((other.foot.y - other.head.y) / length).toBeCloseTo(-along.y, 9)
    expect(other.up.z).toBeCloseTo(1, 9)
  })

  it('is still the cigar there: stepped, pressed as itself, told where it sits, shown again in a still', () => {
    const w = world()
    const stage = w.mount()
    const tray = w.trays[0]!.made, cigar = w.cigars[0]!.made
    const scene = w.cigars[0]!.scene!
    expect(scene.seat).toBeUndefined()
    const heard = vi.fn()
    scene.watch(heard)
    stage.seat('cigar', 'ashtray', 'rest-1')
    expect(scene.seat).toEqual({ host: 'ashtray', name: 'rest-1' })
    expect(heard).toHaveBeenCalled()
    // It still names the anchor it would stand at, and is one of the cast.
    expect(scene.anchor).toBe('beside-header')
    expect(stage.names).toEqual(['ashtray', 'cigar'])

    const stepped = vi.spyOn(cigar, 'update')
    pump(2)
    expect(stepped).toHaveBeenCalledTimes(2)
    // A press on it is its own: it is drawn on, and the ashtray is left be.
    const drawn = vi.spyOn(cigar, 'tap'), rocked = vi.spyOn(tray, 'tap')
    const part = partOf(cigar)
    press(w.canvas, part)
    expect(drawn).toHaveBeenCalledTimes(1)
    expect(drawn).toHaveBeenCalledWith(part)
    expect(rocked).not.toHaveBeenCalled()
    press(w.canvas, partOf(tray))
    expect(rocked).toHaveBeenCalledTimes(1)
    expect(drawn).toHaveBeenCalledTimes(1)

    // A still makes a second ashtray and a second cigar and seats them the
    // same; the ones on show are not touched.
    const still = stage.debug.frame(0.5)
    expect(typeof still === 'string' && still.startsWith('data:')).toBe(true)
    expect([w.trays.length, w.cigars.length]).toEqual([2, 2])
    expect(w.cigars[1]!.scene).toBe(scene)
    expect(stage.seatOf('cigar')).toEqual({ host: 'ashtray', seat: 'rest-1' })
    expect(holderOf(cigar).parent).toBe(turnOf(tray))
    expect(stepped).toHaveBeenCalledTimes(2)
  })

  it('draws the cigar as large as the rest\'s room allows, whatever its vitola', () => {
    const w = world()
    const stage = w.mount()
    stage.seat('cigar', 'ashtray', 'rest-1')
    const tray = w.trays[0]!.made, cigar = w.cigars[0]!.made
    for (const vitola of ['churchill', 'petit-corona', 'gordo', 'robusto'] as const) {
      stage.set('cigar', { vitola })
      pump(2)
      const extent = cigarExtent(cigarMeasure(vitola))
      // No longer and no wider than the room the rest gives: the rule of an anchor.
      const size = Math.min(REST_ROOM.x / extent.x, REST_ROOM.y / extent.y)
      expect(holderOf(cigar).scale.x, vitola).toBeCloseTo(size, 12)
      // And still along the rest, its middle where the rest says.
      const { middle, foot, head } = lying(cigar, tray)
      const laid = cigarInRest(tray.rests[0]!, CUT)!
      expect(middle.x, vitola).toBeCloseTo(laid.x, 9)
      expect(middle.y, vitola).toBeCloseTo(laid.y, 9)
      expect(Math.hypot(foot.x - head.x, foot.y - head.y), vitola).toBeCloseTo((cigar.measure.end - cigar.measure.head) * size, 9)
    }
    expect(holderOf(cigar).scale.x).toBeCloseTo(1, 12)
  })

  it('goes where the ashtray goes, and a hand takes it out to its own anchor', () => {
    const w = world()
    const stage = w.mount()
    stage.spot('ashtray', { x: 220, y: 300, width: 220 })
    stage.seat('cigar', 'ashtray', 'rest-1')
    const seated = vi.fn()
    stage.onSeated = seated
    pump(240)
    const cigar = w.cigars[0]!.made
    const before = stage.spotOf('cigar')!
    // It is at the ashtray, out along a rest: its middle is past the rim
    // (a cigar is longer than the bowl is wide), never a whole ashtray away.
    const off = Math.hypot(before.x - 220, before.y - 300)
    expect(off).toBeGreaterThan(40)
    expect(off).toBeLessThan(220)
    stage.spot('ashtray', { x: 520, y: 300, width: 220 })
    pump(900)
    const after = stage.spotOf('cigar')!
    expect(after.x - before.x).toBeGreaterThan(290)
    expect(after.x - before.x).toBeLessThan(330)
    expect(Math.abs(after.y - before.y)).toBeLessThan(6)

    // The cigar is not a thing the room lets a hand carry; out of a seat it is.
    expect(stage.portable('cigar')).toBe(false)
    const carried = vi.spyOn(cigar, 'carried')
    drag(w.canvas, partOf(cigar), after, { x: 150, y: 540 })
    expect(carried.mock.calls).toEqual([[true], [false]])
    expect(stage.seatOf('cigar')).toBeNull()
    expect(seated).toHaveBeenCalledWith('cigar', null, null)
    expect(w.cigars[0]!.scene!.seat).toBeUndefined()
    // Set out where the cigar stands in this room, and it stays.
    const home = stage.foresee(new Map([['cigar', { anchor: 'beside-header', index: 0 }]])).get('cigar')
    expect(stage.spotOf('cigar')).toEqual(home)
    pump(600)
    expect(stage.spotOf('cigar')).toEqual(home)
    expect(nodeOf(cigar).parent!.parent!.parent).not.toBe(turnOf(w.trays[0]!.made))
    // And it can be laid back in.
    expect(stage.seat('cigar', 'ashtray', 'rest-2')).toBe(true)
  })

  it('stands the cigar back in the room when the rest it lay in is no longer there', async () => {
    const w = world()
    const stage = w.mount()
    stage.set('ashtray', { rests: 'four' })
    expect(stage.seats('ashtray').map(seat => seat.name)).toEqual(['rest-1', 'rest-2', 'rest-3', 'rest-4'])
    expect(stage.seat('cigar', 'ashtray', 'rest-3')).toBe(true)
    const seated = vi.fn()
    stage.onSeated = seated
    pump(2)
    expect(holderOf(w.cigars[0]!.made).parent).toBe(turnOf(w.trays[0]!.made))
    stage.set('ashtray', { rests: 'two' })
    pump(2)
    expect(stage.seatOf('cigar')).toBeNull()
    expect(w.cigars[0]!.scene!.seat).toBeUndefined()
    expect(stage.spotOf('cigar')).toEqual(stage.foresee(new Map([['cigar', { anchor: 'beside-header', index: 0 }]])).get('cigar'))
    await settle()
    expect(seated).toHaveBeenCalledWith('cigar', null, null)
    // A rest it has never had takes nothing.
    expect(stage.seat('cigar', 'ashtray', 'rest-3')).toBe(false)
  })
})

describe('the guest is whatever the registry brings for the word (D-38)', () => {
  /** A signature, made here so no scan of the source takes it for a real one. */
  const sig = (letter: string): string => letter.repeat(64)
  /** The artifact for a word as a scene resolves it: the tile's own module
   *  where its settings name one and it comes, else the shipped one. */
  const resolve = async (registry: DecorRegistry, word: string, module?: { signature: string; run: () => Promise<void> }): Promise<DecorArtifact | undefined> => {
    if (module) {
      const brought = await registry.module(module.signature, word, 'beside-header', module.run)
      if ('artifact' in brought) return brought.artifact
    }
    return (await registry.load([word]))[0]
  }

  it('seats the tile\'s own module where its settings name one, the shipped cigar where that fails, and nothing where there is none', async () => {
    vi.useRealTimers()
    const registry = new DecorRegistry()
    registry.add(CIGAR)

    // A tile names a module by its signature, and the module offers a cigar.
    const theirs: Making<CigarInstance>[] = []
    const own = keeping({ ...CIGAR, label: 'a cigar of their own' }, theirs)
    const named = await resolve(registry, 'cigar', {
      signature: sig('c'),
      run: async () => { registry.offer({ name: 'cigar', role: 'beside-header', load: async () => own }) },
    })
    expect(named).toBe(own)
    const first = world()
    const one = first.mount([seating(first.trays), named!])
    expect(one.seat('cigar', 'ashtray', 'rest-1')).toBe(true)
    pump(2)
    expect(theirs).toHaveLength(1)
    expect(holderOf(theirs[0]!.made).parent).toBe(turnOf(first.trays[0]!.made))
    one.dispose()

    // A module that offers nothing fails closed: the shipped cigar lies there.
    const shipped = await resolve(registry, 'cigar', { signature: sig('d'), run: async () => undefined })
    expect(shipped).toBe(CIGAR)
    const second = world()
    const two = second.mount([seating(second.trays), keeping(shipped!, second.cigars)])
    expect(two.seat('cigar', 'ashtray', 'rest-1')).toBe(true)
    pump(2)
    expect(holderOf(second.cigars[0]!.made).parent).toBe(turnOf(second.trays[0]!.made))
    two.dispose()

    // No cigar to be had at all: the rest stays empty, and the ashtray is itself.
    expect(await resolve(new DecorRegistry(), 'cigar')).toBeUndefined()
    const third = world()
    const three = third.mount([seating(third.trays)])
    expect(three.seat('cigar', 'ashtray', 'rest-1')).toBe(false)
    expect(() => pump(2)).not.toThrow()
    expect(turnOf(third.trays[0]!.made).children).toEqual([nodeOf(third.trays[0]!.made)])
    three.dispose()
  })

  it('fills a rest that asks for its cigar through the same door, at the vitola the rest says, and leaves it empty with no door', async () => {
    vi.useRealTimers()
    const cigars: Making<CigarInstance>[] = []
    const registry = new DecorRegistry()
    registry.add(keeping(CIGAR, cigars))
    const asking = (index: number): DecorSeat['asks'] => (index === 0 ? { word: 'cigar', props: { vitola: 'churchill', nonsense: 1 } } : undefined)

    const w = world()
    const bring = vi.fn(async (word: string) => (await registry.load([word]))[0])
    const stage = w.mount([seating(w.trays, asking)], { bring })
    pump()
    await settle()
    pump(3)
    expect(bring).toHaveBeenCalledTimes(1)
    expect(bring).toHaveBeenCalledWith('cigar')
    expect(cigars).toHaveLength(1)
    const tray = w.trays[0]!.made, cigar = cigars[0]!.made
    // The cigar the rest asked for, not the one a cigar comes as.
    expect(cigar.measure.vitola).toBe('churchill')
    expect(cigar.showing).toMatchObject({ vitola: 'churchill' })
    expect(cigars[0]!.scene!.seat).toEqual({ host: 'ashtray', name: 'rest-1' })
    // It is the ashtray's arrangement, not one of the cast; and it lies in
    // the rest as any cigar does.
    expect(stage.names).toEqual(['ashtray'])
    const { foot, head, up, centre } = lying(cigar, tray)
    expect(Math.hypot(foot.x - centre.x, foot.y - centre.y)).toBeLessThan(ASHTRAY.lip)
    expect(Math.hypot(head.x - centre.x, head.y - centre.y)).toBeGreaterThan(ASHTRAY.radius)
    expect(up.z).toBeGreaterThan(0.5)
    stage.dispose()

    const none = world()
    const bare = none.mount([seating(none.trays, asking)])
    pump()
    await settle()
    pump(3)
    expect(cigars).toHaveLength(1)
    expect(turnOf(none.trays[0]!.made).children).toEqual([nodeOf(none.trays[0]!.made)])
    bare.dispose()
  })
})
