// revolucionstyle.com/decor/stage/decor-stage.seats.spec.ts
//
// SEATS ON THE STAGE (contract version 5, W3-R01): an artifact lends places
// on itself and the stage fills them, as it fills a setting's anchors.
//
//   - told who sits where (`seat`), it hangs the guest from its host, sized
//     by the seat's room and turned as the seat says, and tells both;
//   - it seats nothing by guessing: a seat that is no seat, that does not
//     take the guest, that is taken, or that would close a ring, refuses,
//     and everything stays where it was;
//   - a guest is pressed and hovered as itself, never as its host;
//   - a drag carries a guest out, portable or not: over the bare room it is
//     set out at its own role's anchor and stays, over a seat that takes it
//     it sits there, anywhere else it goes back;
//   - a seat that asks for its own guest is filled from the cast, else by
//     what the scene brings, else not at all; the stage never reaches for
//     an artifact itself;
//   - a guest brought toward the reader (`bring`) comes out of its seat
//     to the spot, facing the reader, and settles back; it sits there still;
//   - a still shows the same seating; a context got back seats again;
//   - letting the renderer go leaves what Pixi shares between renderers.
//
// The 3D library and the application are stand-ins that write down what
// they were asked. What it looks like is proved by stills (the W3-R01
// report), not here.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as PIXI from 'pixi.js'
import { DecorStage, STAGE_RENDERER_LET_GO, type DecorStageSetup } from './decor-stage.js'
import type { DecorArtifact, DecorAsk, DecorContext, DecorInstance, DecorProps, DecorSeat } from '../kit/decor.js'
import type { DecorScene } from '../kit/scene.js'
import { eveningLounge, eveningLoungeRig } from '../settings/evening-lounge/rig.js'

const triple = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a: number, b: number, c: number) { this.x = a; this.y = b; this.z = c } })

/** A node of the 3D scene: only what the stage touches. */
class Node {
  parent: Node | null = null
  readonly children: Node[] = []
  visible = true
  destroyed = false
  readonly position = triple()
  readonly scale = triple(1, 1, 1)
  readonly rotation = triple()
  quaternion: { x: number; y: number; z: number; w: number } | null = null
  constructor(options: { parent?: Node } = {}) { options.parent?.addChild(this) }
  lookAt(): void { /* aimed */ }
  addChild(child: Node): Node {
    child.parent?.removeChild(child)
    child.parent = this
    this.children.push(child)
    return child
  }
  removeChild(child: Node): void {
    const at = this.children.indexOf(child)
    if (at >= 0) this.children.splice(at, 1)
    child.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    if (this.destroyed) return
    this.destroyed = true
    const children = [...this.children]
    for (const child of children) this.removeChild(child)
    this.parent?.removeChild(this)
    if (options?.children) for (const child of children) child.destroy(options)
  }
}

/** One making of an artifact, and everything it was told. */
interface Made {
  readonly name: string
  readonly making: number
  readonly node: Node
  /** A part of it a press can land on. */
  readonly part: Node
  readonly scene: DecorScene | undefined
  readonly props: DecorProps | undefined
  readonly told: string[]
  steps: number
  disposed: boolean
}

interface Options {
  role?: DecorArtifact['role']
  portable?: boolean
  extent?: { x: number; y: number; z: number }
  /** The seats it offers, read each time. */
  seats?: () => unknown
  /** Whether it reads a press on what its seats asked for; a function reads
   *  them itself, after the press is written down. */
  readsSeats?: boolean | ((seat: string) => DecorAsk | void)
  failsToMake?: boolean
}

function world(size = { width: 800, height: 600 }) {
  const made: Made[] = []
  let hit: Node | null = null
  class Room extends Node {
    readonly root = new Node()
    readonly camera = { fov: 0, near: 0, far: 0, position: triple(), lookAt(): void { /* aimed */ } }
    raycast(): { target: Node } | null { return hit ? { target: hit } : null }
    override destroy(options?: { children?: boolean }): void {
      if (options?.children) this.root.destroy(options)
      super.destroy()
    }
  }
  const lib = { View3D: Room, Container3D: Node, DirectionalLight: Node } as unknown as typeof import('@pixi/3d')
  const apps: { canvas: HTMLCanvasElement; destroy: ReturnType<typeof vi.fn> }[] = []
  const openApp = () => {
    const canvas = document.createElement('canvas')
    canvas.setPointerCapture = (): void => { /* held */ }
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: size.width, bottom: size.height, ...size, x: 0, y: 0, toJSON: () => ({}) })
    canvas.toDataURL = (type?: string): string => `data:${type};base64,`
    const app = { canvas, stage: new Node(), renderer: { resize(): void { /* any size */ } }, render(): void { /* drawn */ }, destroy: vi.fn(() => { canvas.remove() }) }
    apps.push(app)
    return app
  }

  const artifact = (name: string, options: Options = {}): DecorArtifact => {
    let making = 0
    return {
      name, label: name, role: options.role, schema: { kind: { kind: 'text', default: 'plain' } },
      make: (context: DecorContext, props?: DecorProps): DecorInstance => {
        if (options.failsToMake) throw new Error(`${name} will not be made`)
        const node = new Node()
        const one: Made = { name, making: ++making, node, part: new Node({ parent: node }), scene: context.scene, props, told: [], steps: 0, disposed: false }
        made.push(one)
        const instance: DecorInstance = {
          node: node as never,
          extent: options.extent ?? { x: 2, y: 1, z: 1 },
          portable: options.portable,
          rest: { yaw: 0.4, pitch: 0.2, sway: 0 },
          get seats() { return options.seats?.() as readonly DecorSeat[] | undefined },
          update(): void { one.steps++ },
          tap: (): DecorAsk => { one.told.push('press'); return 'use' },
          hovered: (on: boolean): void => { one.told.push(`hovered ${on}`) },
          carried: (on: boolean): void => { one.told.push(`carried ${on}`) },
          seated: (seat: string, guest: string | null): void => { one.told.push(`seated ${seat} ${guest}`) },
          set: (): void => { /* shown otherwise */ },
          dispose(): void { one.disposed = true },
        }
        const reads = options.readsSeats
        if (reads) instance.tapSeat = (seat: string): DecorAsk | void => { one.told.push(`tapSeat ${seat}`); return typeof reads === 'function' ? reads(seat) : 'use' }
        return instance
      },
    }
  }

  const host = document.createElement('div')
  Object.defineProperty(host, 'clientWidth', { value: size.width })
  Object.defineProperty(host, 'clientHeight', { value: size.height })
  document.body.appendChild(host)

  const open = vi.fn(async () => openApp() as unknown as PIXI.Application)
  const mount = (artifacts: readonly DecorArtifact[], over: Partial<DecorStageSetup> = {}): DecorStage =>
    new DecorStage({ p3d: lib, setting: eveningLounge, rig: eveningLoungeRig, ...over }, host, openApp() as unknown as PIXI.Application, artifacts, open)

  return {
    made, apps, artifact, mount,
    get canvas(): HTMLCanvasElement { return apps.at(-1)!.canvas },
    aim: (node: Node | null): void => { hit = node },
    one: (name: string, making = 1): Made => made.find(m => m.name === name && m.making === making)!,
    all: (name: string): Made[] => made.filter(m => m.name === name),
  }
}

/** What stands a made thing in its seat: the node between its host's turn
 *  and its own tilt (its node hangs from its turn, its turn from its tilt). */
const holderOf = (one: Made): Node => one.node.parent!.parent!.parent!
/** The turn of a made thing: what its guests hang from. */
const turnOf = (one: Made): Node => one.node.parent!

let frames = new Map<number, FrameRequestCallback>()
let nextFrame = 0
let clock = 0
/** One frame of every stage that asked for one, a sixtieth of a second on. */
const pump = (times = 1): void => {
  for (let i = 0; i < times; i++) {
    clock += 1000 / 60
    const due = [...frames.values()]
    frames = new Map()
    for (const run of due) run(clock)
  }
}

const pointer = (canvas: HTMLCanvasElement, type: string, x: number, y: number): void => {
  const Made = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
  canvas.dispatchEvent(new Made(type, { clientX: x, clientY: y, button: 0, bubbles: true, ...({ pointerId: 1, pointerType: 'mouse' } as object) } as PointerEventInit))
}
/** A drag from a point of the surface to another, let go there. */
const drag = (canvas: HTMLCanvasElement, from: { x: number; y: number }, to: { x: number; y: number }): void => {
  pointer(canvas, 'pointerdown', from.x, from.y)
  pointer(canvas, 'pointermove', from.x + 12, from.y)
  pointer(canvas, 'pointermove', to.x, to.y)
  pointer(canvas, 'pointerup', to.x, to.y)
}

beforeEach(() => {
  frames = new Map()
  clock = 0
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback): number => { frames.set(++nextFrame, run); return nextFrame })
  vi.stubGlobal('cancelAnimationFrame', (id: number): void => { frames.delete(id) })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  document.documentElement.lang = ''
})

/** A tray that lends two places for tools, the second lying across it. */
const TRAY_SEATS: readonly DecorSeat[] = [
  { name: 'left', at: { x: -3, y: 0, z: 1 }, room: { x: 4, y: 2 }, words: ['pen', 'cutter'] },
  { name: 'right', at: { x: 3, y: 0, z: 1 }, room: { x: 4, y: 2 }, right: { x: 0, y: 2, z: 0 }, up: { x: 0, y: 0, z: 5 }, by: { y: -1 }, roles: ['tool'] },
]
const tray = (w: ReturnType<typeof world>, seats: () => unknown = () => TRAY_SEATS) =>
  w.artifact('tray', { role: 'prop', extent: { x: 10, y: 6, z: 2 }, seats })
const pen = (w: ReturnType<typeof world>) => w.artifact('pen', { role: 'tool', extent: { x: 8, y: 1, z: 1 } })

describe('a guest in a seat', () => {
  it('hangs from its host, sized by the seat\'s room and turned as the seat says, and both are told', () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w)])
    stage.stand('tray', 'prop')
    stage.stand('pen', 'tool')
    const heard = vi.fn()
    w.one('pen').scene!.watch(heard)
    expect(stage.seats('tray').map(seat => seat.name)).toEqual(['left', 'right'])
    expect(w.one('pen').scene!.seat).toBeUndefined()

    expect(stage.seat('pen', 'tray', 'left')).toBe(true)
    expect(stage.seatOf('pen')).toEqual({ host: 'tray', seat: 'left' })
    expect(stage.seatOf('tray')).toBeNull()
    // The host is told its seat was filled; the guest reads its seat off
    // its handle and is told to look.
    expect(w.one('tray').told).toEqual(['seated left pen'])
    expect(w.one('pen').scene!.seat).toEqual({ host: 'tray', name: 'left' })
    expect(heard).toHaveBeenCalled()
    // While it sits it still names the anchor it would stand at.
    expect(w.one('pen').scene!.anchor).toBe('tool')

    pump()
    // It hangs from its host's turn: where the host goes, it goes.
    const holder = holderOf(w.one('pen'))
    expect(holder.parent).toBe(turnOf(w.one('tray')))
    // In the host's own units: its middle at the seat's place, as large as
    // the seat's room allows (four across for a thing eight long).
    expect(holder.position).toMatchObject({ x: -3, y: 0, z: 1 })
    expect(holder.scale.x).toBeCloseTo(0.5, 12)
    expect(holder.quaternion).toEqual({ x: 0, y: 0, z: 0, w: 1 })
    // It keeps none of its own posture, and none of its own place.
    const tilt = w.one('pen').node.parent!.parent!
    expect([tilt.position.x, tilt.position.y, tilt.position.z, tilt.scale.x, tilt.rotation.x]).toEqual([0, 0, 0, 1, 0])
    expect(turnOf(w.one('pen')).rotation.y).toBe(0)
    // It is still stepped, and still one of the cast.
    expect(w.one('pen').steps).toBe(1)
    expect(stage.names).toEqual(['tray', 'pen'])
  })

  it('lies as the seat says, and is seated by the point of it the seat names', () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w)])
    expect(stage.seat('pen', 'tray', 'right')).toBe(true)
    pump()
    const holder = holderOf(w.one('pen'))
    // Its own right along the host's up, its own up out of the host's face:
    // a third of a turn about the diagonal.
    expect(holder.quaternion!.x).toBeCloseTo(0.5, 12)
    expect(holder.quaternion!.y).toBeCloseTo(0.5, 12)
    expect(holder.quaternion!.z).toBeCloseTo(0.5, 12)
    expect(holder.quaternion!.w).toBeCloseTo(0.5, 12)
    // Seated by its underside: its middle is half its height out of the
    // host's face from the seat's place, at the size it is drawn.
    expect(holder.scale.x).toBeCloseTo(0.5, 12)
    expect(holder.position.x).toBeCloseTo(3, 12)
    expect(holder.position.y).toBeCloseTo(0, 12)
    expect(holder.position.z).toBeCloseTo(1 + 0.5 * 0.5, 12)
  })

  it('is where its seat falls on the surface, and is drawn as large as its host is', () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w)])
    stage.spot('tray', { x: 400, y: 300, width: 200 })
    stage.seat('pen', 'tray', 'left')
    // The host faces the front for this: its own posture would turn the sum.
    stage.still('tray', true)
    pump(120)
    // The tray is 10 across and drawn 200 wide: 20 pixels to one of its
    // units, a touch more for what stands a unit nearer the viewer.
    const spot = stage.spotOf('pen')!
    expect(spot.x).toBeGreaterThan(400 - 3 * 20 - 4)
    expect(spot.x).toBeLessThan(400 - 3 * 20 + 1)
    expect(spot.y).toBeCloseTo(300, 0)
    expect(spot.width).toBeGreaterThan(4 * 20 - 1)
    expect(spot.width).toBeLessThan(4 * 20 + 3)
    // One of the pen's own units is half of one of the tray's.
    expect(w.one('pen').scene!.pixelsPerUnit!).toBeGreaterThan(9.9)
    expect(w.one('pen').scene!.pixelsPerUnit!).toBeLessThan(10.4)
  })

  it('is pressed and hovered as itself, never as its host', () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w)])
    stage.seat('pen', 'tray', 'left')
    const asked = vi.fn()
    stage.onAsk = asked
    pump()
    w.aim(w.one('pen').part)
    pointer(w.canvas, 'pointermove', 100, 100)
    expect(w.one('pen').told).toContain('hovered true')
    expect(w.one('tray').told).not.toContain('hovered true')
    pointer(w.canvas, 'pointerdown', 100, 100)
    pointer(w.canvas, 'pointerup', 100, 100)
    expect(w.one('pen').told).toContain('press')
    expect(w.one('tray').told).not.toContain('press')
    expect(asked).toHaveBeenCalledWith('pen', 'use')
  })

  it('is taken out by being told where it stands: the last word wins', () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w)])
    stage.seat('pen', 'tray', 'left')
    const holder = holderOf(w.one('pen'))
    stage.stand('pen', 'tool')
    expect(stage.seatOf('pen')).toBeNull()
    expect(w.one('tray').told).toEqual(['seated left pen', 'seated left null'])
    expect(w.one('pen').scene!.seat).toBeUndefined()
    // Back in the room itself, and what stood it in the seat is gone.
    expect(w.one('pen').node.parent!.parent!.parent!.parent).toBeNull()
    expect(holder.destroyed).toBe(true)
    stage.seat('pen', 'tray', 'left')
    stage.spot('pen', { x: 10, y: 10, width: 40 })
    expect(stage.seatOf('pen')).toBeNull()
    expect(stage.spotOf('pen')).toEqual({ x: 10, y: 10, width: 40 })
  })

  it('moves from one seat to another, and each host hears its own', () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w), w.artifact('box', { role: 'prop', seats: () => [{ name: 'slot', at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 } }] })])
    stage.seat('pen', 'tray', 'left')
    expect(stage.seat('pen', 'tray', 'left')).toBe(true)
    expect(w.one('tray').told).toEqual(['seated left pen'])
    expect(stage.seat('pen', 'box', 'slot')).toBe(true)
    expect(w.one('tray').told).toEqual(['seated left pen', 'seated left null'])
    expect(w.one('box').told).toEqual(['seated slot pen'])
    expect(holderOf(w.one('pen')).parent).toBe(turnOf(w.one('box')))
  })
})

describe('a guest brought toward the reader', () => {
  type Way = { x: number; y: number; z: number }
  /** A point of a node in the world: each node's size, its turn (its
   *  quaternion, else its angles about Z, then Y, then X, as the library
   *  turns) and its place, from the node out. */
  const worldOf = (node: Node, point: Way = { x: 0, y: 0, z: 0 }): Way => {
    let { x, y, z } = point
    for (let at: Node | null = node; at; at = at.parent) {
      x *= at.scale.x; y *= at.scale.y; z *= at.scale.z
      const q = at.quaternion
      if (q) {
        const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x)
        ;[x, y, z] = [x + q.w * tx + (q.y * tz - q.z * ty), y + q.w * ty + (q.z * tx - q.x * tz), z + q.w * tz + (q.x * ty - q.y * tx)]
      } else {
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
  const less = (a: Way, b: Way): Way => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
  const near = (got: Way, want: Way, digits = 9): void => {
    expect(got.x).toBeCloseTo(want.x, digits)
    expect(got.y).toBeCloseTo(want.y, digits)
    expect(got.z).toBeCloseTo(want.z, digits)
  }

  it('comes out of its seat to the spot, facing the reader, where a thing standing in the room comes; it still sits there; sent back, it settles back', () => {
    const w = world()
    // The card stands in the room and is the same shape as the pen, so the
    // two brought to one spot come to one place at one size.
    const stage = w.mount([tray(w), pen(w), w.artifact('card', { extent: { x: 8, y: 1, z: 1 } })])
    stage.stand('tray', 'prop')
    // Lying across the tray, which keeps its own posture: tipped and turned.
    expect(stage.seat('pen', 'tray', 'right')).toBe(true)
    pump(2)
    const guest = w.one('pen'), card = w.one('card')
    const seatedAt = worldOf(guest.node), seatedRight = less(worldOf(guest.node, { x: 1, y: 0, z: 0 }), seatedAt)
    const spotBefore = stage.spotOf('pen')

    const spot = { x: 420, y: 260, width: 300 }
    stage.bring('pen', spot, true)
    stage.bring('card', spot, true)
    pump(2)
    const at = worldOf(guest.node), there = worldOf(card.node)
    near(at, there)
    // As large as the card is drawn, and turned to face the reader: its own
    // right along the world's, its own up the world's up.
    const size = Math.hypot(...Object.values(less(worldOf(card.node, { x: 1, y: 0, z: 0 }), there)))
    expect(size).toBeGreaterThan(0)
    near(less(worldOf(guest.node, { x: 1, y: 0, z: 0 }), at), { x: size, y: 0, z: 0 })
    near(less(worldOf(guest.node, { x: 0, y: 1, z: 0 }), at), { x: 0, y: size, z: 0 })
    near(less(worldOf(guest.node, { x: 0, y: 0, z: 1 }), at), { x: 0, y: 0, z: size })
    // Where it belongs is not changed: it sits in the seat, and its spot,
    // what a press and a layout find, is the seat's.
    expect(stage.seatOf('pen')).toEqual({ host: 'tray', seat: 'right' })
    expect(holderOf(guest).parent).toBe(turnOf(w.one('tray')))
    expect(stage.spotOf('pen')).toEqual(spotBefore)

    // Sent back, it lies in the seat again, as it lay.
    stage.bring('pen', null, true)
    pump(2)
    near(worldOf(guest.node), seatedAt)
    near(less(worldOf(guest.node, { x: 1, y: 0, z: 0 }), worldOf(guest.node)), seatedRight)
  })

  it('comes and goes over the look\'s time, passing between its seat and the spot', () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w)])
    stage.stand('tray', 'prop')
    stage.seat('pen', 'tray', 'left')
    pump(2)
    const guest = w.one('pen')
    const seatedAt = worldOf(guest.node)
    stage.bring('pen', { x: 420, y: 260, width: 300 })
    pump(1)
    const early = worldOf(guest.node)
    pump(240)
    const there = worldOf(guest.node)
    // On its way after a frame, neither in the seat nor there yet.
    const gone = Math.hypot(...Object.values(less(early, seatedAt))), whole = Math.hypot(...Object.values(less(there, seatedAt)))
    expect(whole).toBeGreaterThan(0)
    expect(gone).toBeLessThan(whole)
    stage.bring('pen', null)
    pump(240)
    near(worldOf(guest.node), seatedAt)
  })
})

describe('nothing is seated by guessing', () => {
  it('refuses a seat that is not offered, is no seat, does not take the guest, or is taken, and leaves all as it was', () => {
    const w = world()
    const seats: unknown[] = [
      ...TRAY_SEATS,
      { name: 'flat', at: { x: 0, y: 0, z: 0 }, room: { x: 0, y: 1 } },
      { name: 'askew', at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 2, y: 0, z: 0 } },
      { name: 'own', at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, asks: { word: 'nothing-here' } },
    ]
    const stage = w.mount([tray(w, () => seats), pen(w), w.artifact('seal', { role: 'seal' }), w.artifact('cutter', { role: 'tool' })])
    stage.stand('pen', 'tool')
    expect(stage.seats('tray').map(seat => seat.name)).toEqual(['left', 'right', 'own'])
    expect(stage.seat('pen', 'nobody', 'left')).toBe(false)
    expect(stage.seat('nobody', 'tray', 'left')).toBe(false)
    expect(stage.seat('pen', 'tray', 'middle')).toBe(false)
    expect(stage.seat('pen', 'tray', 'flat')).toBe(false)
    expect(stage.seat('pen', 'tray', 'askew')).toBe(false)
    // A seat that asks for its own guest takes no other.
    expect(stage.seat('pen', 'tray', 'own')).toBe(false)
    // By word and by role: a seal is neither.
    expect(stage.seat('seal', 'tray', 'left')).toBe(false)
    expect(stage.seat('seal', 'tray', 'right')).toBe(false)
    expect(stage.seat('tray', 'tray', 'right')).toBe(false)
    expect(stage.seatOf('pen')).toBeNull()
    expect(stage.spotOf('pen')).toEqual(stage.foresee(new Map([['pen', { anchor: 'tool', index: 0 }]])).get('pen'))
    expect(w.one('tray').told).toEqual([])
    // Taken: the first keeps it.
    expect(stage.seat('pen', 'tray', 'left')).toBe(true)
    expect(stage.seat('cutter', 'tray', 'left')).toBe(false)
    expect(stage.seat('cutter', 'tray', 'right')).toBe(true)
    expect(w.one('tray').told).toEqual(['seated left pen', 'seated right cutter'])
  })

  it('never seats a thing in itself, however many seats lie between', () => {
    const w = world()
    const any = (name: string) => w.artifact(name, { role: 'prop', seats: () => [{ name: 'in', at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 } }] })
    const stage = w.mount([any('a'), any('b'), any('c')])
    expect(stage.seat('b', 'a', 'in')).toBe(true)
    expect(stage.seat('c', 'b', 'in')).toBe(true)
    expect(stage.seat('a', 'c', 'in')).toBe(false)
    expect(stage.seat('a', 'b', 'in')).toBe(false)
    pump()
    // Each hangs from the one it sits in, however deep.
    expect(holderOf(w.one('c')).parent).toBe(turnOf(w.one('b')))
    expect(holderOf(w.one('b')).parent).toBe(turnOf(w.one('a')))
  })

  it('stands a guest back in the room when its host offers the seat no more, and says so', async () => {
    const w = world()
    let offered: readonly DecorSeat[] = TRAY_SEATS
    const stage = w.mount([tray(w, () => offered), pen(w)])
    const said = vi.fn()
    stage.onSeated = said
    stage.seat('pen', 'tray', 'left')
    pump()
    offered = [TRAY_SEATS[1]!]
    pump()
    expect(stage.seatOf('pen')).toBeNull()
    expect(stage.spotOf('pen')).toEqual(stage.foresee(new Map([['pen', { anchor: 'tool', index: 0 }]])).get('pen'))
    expect(w.one('pen').scene!.seat).toBeUndefined()
    await Promise.resolve()
    expect(said).toHaveBeenCalledWith('pen', null, null)
  })

  it('reads an artifact whose seats will not be read, or are no list, as holding nothing', () => {
    const w = world()
    const stage = w.mount([tray(w, () => { throw new Error('no seats today') }), pen(w), w.artifact('box', { role: 'prop', seats: () => 'left' })])
    expect(stage.seats('tray')).toEqual([])
    expect(stage.seats('box')).toEqual([])
    expect(stage.seat('pen', 'tray', 'left')).toBe(false)
    expect(stage.seat('pen', 'box', 'left')).toBe(false)
    expect(() => pump()).not.toThrow()
  })
})

describe('a hand on a guest', () => {
  /** A tray at a spot of the surface and a pen in its left seat, a sheet
   *  beside them, and where each is. */
  const set = () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w), w.artifact('sheet', { role: 'surface', extent: { x: 3, y: 4, z: 1 } })])
    stage.spot('tray', { x: 200, y: 300, width: 200 })
    stage.spot('sheet', { x: 600, y: 300, width: 150 })
    stage.seat('pen', 'tray', 'left')
    const seated = vi.fn(), dropped = vi.fn()
    stage.onSeated = seated
    stage.onDrop = dropped
    pump(120)
    return { w, stage, seated, dropped, from: stage.spotOf('pen')! }
  }

  it('carries it out, portable or not, and sets it out at its own anchor when let go over the bare room', () => {
    const { w, stage, seated, dropped, from } = set()
    expect(stage.portable('pen')).toBe(false)
    w.aim(w.one('pen').part)
    pointer(w.canvas, 'pointerdown', from.x, from.y)
    const holder = holderOf(w.one('pen'))
    const resting = { z: holder.position.z, scale: holder.scale.x }
    pointer(w.canvas, 'pointermove', from.x + 12, from.y)
    expect(w.one('pen').told).toContain('carried true')
    // In the hand it is lifted toward the viewer and held larger.
    pump()
    expect(holder.position.z).toBeGreaterThan(resting.z)
    expect(holder.scale.x).toBeCloseTo(resting.scale * 1.25, 12)
    pointer(w.canvas, 'pointermove', 400, 560)
    pointer(w.canvas, 'pointerup', 400, 560)

    expect(w.one('pen').told).toContain('carried false')
    expect(stage.seatOf('pen')).toBeNull()
    expect(w.one('tray').told).toEqual(['seated left pen', 'seated left null'])
    expect(seated).toHaveBeenCalledWith('pen', null, null)
    expect(dropped).toHaveBeenCalledWith('pen', null, { x: 400, y: 560 })
    // Its own role's anchor, and it stays there.
    const home = stage.foresee(new Map([['pen', { anchor: 'tool', index: 0 }]])).get('pen')
    expect(stage.spotOf('pen')).toEqual(home)
    // It slides there from where it was let go: not there yet, then there.
    const tilt = w.one('pen').node.parent!.parent!
    pump()
    const far = { x: tilt.position.x, y: tilt.position.y }
    pump(600)
    expect(stage.seatOf('pen')).toBeNull()
    expect(stage.spotOf('pen')).toEqual(home)
    expect(Math.hypot(tilt.position.x - far.x, tilt.position.y - far.y)).toBeGreaterThan(5)
    expect(tilt.position.z).toBe(0)
  })

  it('sets it out at the next free place of its anchor, else on the shelf', () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w), w.artifact('cutter', { role: 'tool' })])
    stage.spot('tray', { x: 200, y: 300, width: 200 })
    stage.stand('cutter', 'tool')
    stage.seat('pen', 'tray', 'left')
    pump(120)
    const from = stage.spotOf('pen')!
    w.aim(w.one('pen').part)
    drag(w.canvas, from, { x: 400, y: 560 })
    // The lounge's tool anchor holds one, and the cutter has it.
    expect(stage.spotOf('pen')).toEqual(stage.foresee(new Map([['pen', { anchor: 'shelf', index: 0 }]])).get('pen'))
  })

  it('goes back to its seat when let go over its host, or over anything that has no seat for it', () => {
    const { w, stage, seated, dropped, from } = set()
    w.aim(w.one('pen').part)
    drag(w.canvas, from, { x: from.x + 20, y: from.y + 30 })
    expect(stage.seatOf('pen')).toEqual({ host: 'tray', seat: 'left' })
    expect(dropped).toHaveBeenLastCalledWith('pen', 'tray', { x: from.x + 20, y: from.y + 30 })
    drag(w.canvas, from, { x: 600, y: 300 })
    expect(stage.seatOf('pen')).toEqual({ host: 'tray', seat: 'left' })
    // What it was let go over is still said, as for anything carried.
    expect(dropped).toHaveBeenLastCalledWith('pen', 'sheet', { x: 600, y: 300 })
    expect(seated).not.toHaveBeenCalled()
    expect(w.one('tray').told).toEqual(['seated left pen'])
    // And it slides home.
    pump(600)
    const holder = holderOf(w.one('pen'))
    expect(holder.position.x).toBeCloseTo(-3, 3)
    expect(holder.position.z).toBeCloseTo(1, 3)
  })

  it('sits in the free seat nearest where it is let go, of whatever takes it', () => {
    const { w, stage, seated, from } = set()
    w.aim(w.one('pen').part)
    // Over the tray's right half: its other seat takes a tool.
    drag(w.canvas, from, { x: 262, y: 300 })
    expect(stage.seatOf('pen')).toEqual({ host: 'tray', seat: 'right' })
    expect(seated).toHaveBeenLastCalledWith('pen', 'tray', 'right')
    expect(w.one('tray').told).toEqual(['seated left pen', 'seated left null', 'seated right pen'])
  })

  it('carries a portable thing into a seat that takes it, and home when none does', () => {
    const w = world()
    const box = w.artifact('box', { role: 'prop', extent: { x: 4, y: 4, z: 2 }, seats: () => [{ name: 'slot', at: { x: 0, y: 0, z: 1 }, room: { x: 2, y: 2 }, roles: ['seal'] }] })
    const stage = w.mount([box, w.artifact('seal', { role: 'seal', portable: true }), w.artifact('coin', { role: 'prop', portable: true })])
    stage.spot('box', { x: 200, y: 300, width: 160 })
    stage.spot('seal', { x: 600, y: 200, width: 60 })
    stage.spot('coin', { x: 600, y: 400, width: 60 })
    const seated = vi.fn()
    stage.onSeated = seated
    pump()
    w.aim(w.one('coin').part)
    drag(w.canvas, { x: 600, y: 400 }, { x: 200, y: 300 })
    expect(stage.seatOf('coin')).toBeNull()
    expect(stage.spotOf('coin')).toEqual({ x: 600, y: 400, width: 60 })
    expect(seated).not.toHaveBeenCalled()
    w.aim(w.one('seal').part)
    drag(w.canvas, { x: 600, y: 200 }, { x: 200, y: 300 })
    expect(stage.seatOf('seal')).toEqual({ host: 'box', seat: 'slot' })
    expect(seated).toHaveBeenCalledWith('seal', 'box', 'slot')
    expect(w.one('box').told).toEqual(['seated slot seal'])
  })
})

describe('a seat that asks for its own guest', () => {
  const HUMIDOR_SEATS: readonly DecorSeat[] = [
    { name: 'first', at: { x: -2, y: 0, z: 0 }, room: { x: 3, y: 1 }, asks: { word: 'cigar', props: { kind: 'churchill' } } },
    { name: 'second', at: { x: 2, y: 0, z: 0 }, room: { x: 3, y: 1 }, asks: { word: 'cigar', props: { kind: 'robusto', nonsense: 3 } } },
  ]
  const humidor = (w: ReturnType<typeof world>, seats: () => unknown = () => HUMIDOR_SEATS, readsSeats: Options['readsSeats'] = false) =>
    w.artifact('humidor', { role: 'seal', extent: { x: 10, y: 4, z: 4 }, seats, readsSeats })

  it('is filled from the cast: the word is made there with the seat\'s props, once for each seat', () => {
    const w = world()
    const stage = w.mount([humidor(w), w.artifact('cigar', { role: 'beside-header', extent: { x: 6, y: 1, z: 1 } })])
    pump()
    // The one that stands in the room, and one for each seat that asked.
    expect(w.all('cigar')).toHaveLength(3)
    // Only what its schema takes reaches it.
    expect(w.all('cigar').slice(1).map(one => one.props)).toEqual([{ kind: 'churchill' }, { kind: 'robusto' }])
    expect(stage.names).toEqual(['humidor', 'cigar'])
    expect(stage.count).toBe(2)
    expect(w.one('humidor').told).toEqual(['seated first cigar', 'seated second cigar'])
    // Each hangs from the host, where and as large as its seat says.
    const first = w.one('cigar', 2), second = w.one('cigar', 3)
    expect(first.node.parent!.parent).toBe(turnOf(w.one('humidor')))
    expect(first.node.parent!.position).toMatchObject({ x: -2, y: 0, z: 0 })
    expect(first.node.parent!.scale.x).toBeCloseTo(0.5, 12)
    expect(second.node.parent!.position).toMatchObject({ x: 2, y: 0, z: 0 })
    // It knows the seat it was made for, and is stepped with the rest.
    expect(first.scene!.seat).toEqual({ host: 'humidor', name: 'first' })
    expect(first.scene!.word).toBe('cigar')
    pump()
    expect(first.steps).toBe(2)
    // Made once, not again each frame.
    expect(w.all('cigar')).toHaveLength(3)
  })

  it('reads an entry of its own and keeps nothing: it is its host\'s arrangement', () => {
    const w = world()
    const kept = vi.fn(), entered = vi.fn(() => true)
    const stage = w.mount([humidor(w), w.artifact('cigar')], { lend: () => ({ keep: kept, enter: entered }) })
    pump()
    const standing = w.one('cigar', 1).scene!, asked = w.one('cigar', 2).scene!
    standing.draft.set('cigar', ['the one that was smoked'])
    expect(asked.draft.read('cigar')).toEqual([])
    asked.keep({ kind: 'other' })
    expect(kept).not.toHaveBeenCalled()
    expect(asked.enter()).toBe(false)
    expect(entered).not.toHaveBeenCalled()
    // What it asks, it asks as its host.
    const heard = vi.fn()
    stage.onAsk = heard
    asked.ask('use')
    expect(heard).toHaveBeenCalledWith('humidor', 'use')
  })

  it('hands a press on it to its host where the host reads them, else to the guest', () => {
    const w = world()
    const stage = w.mount([humidor(w, () => HUMIDOR_SEATS, true), w.artifact('cigar')])
    const asked = vi.fn()
    stage.onAsk = asked
    pump()
    w.aim(w.one('cigar', 3).part)
    pointer(w.canvas, 'pointerdown', 100, 100)
    pointer(w.canvas, 'pointerup', 100, 100)
    expect(w.one('humidor').told).toContain('tapSeat second')
    expect(w.one('cigar', 3).told).not.toContain('press')
    expect(asked).toHaveBeenCalledWith('humidor', 'use')
    // And a pointer over it is over its host.
    pointer(w.canvas, 'pointermove', 101, 100)
    expect(w.one('humidor').told).toContain('hovered true')
    stage.dispose()

    const plain = world()
    const other = plain.mount([humidor(plain), plain.artifact('cigar')])
    other.onAsk = asked
    pump()
    plain.aim(plain.one('cigar', 2).part)
    pointer(plain.canvas, 'pointerdown', 100, 100)
    pointer(plain.canvas, 'pointerup', 100, 100)
    expect(plain.one('cigar', 2).told).toContain('press')
    expect(asked).toHaveBeenLastCalledWith('humidor', 'use')
  })

  it('is pressed by its seat on a route with no pointer, as a pointer would press it; a press that fails is said, never thrown', () => {
    const w = world()
    const stage = w.mount([humidor(w, () => HUMIDOR_SEATS, true), w.artifact('cigar')])
    const asked = vi.fn()
    stage.onAsk = asked
    pump()
    // Its guests are no words of the room: the keys reach them by the
    // host's word and the seats that ask.
    expect(stage.names).toEqual(['humidor', 'cigar'])
    expect(stage.seats('humidor').filter(seat => seat.asks).map(seat => seat.name)).toEqual(['first', 'second'])
    expect(stage.pressSeat('humidor', 'second')).toBe('use')
    expect(w.one('humidor').told).toContain('tapSeat second')
    expect(w.one('cigar', 3).told).not.toContain('press')
    expect(asked).toHaveBeenCalledWith('humidor', 'use')
    // Nothing is pressed where the seat holds nothing it asked for.
    asked.mockClear()
    expect(stage.pressSeat('humidor', 'third')).toBeNull()
    expect(stage.pressSeat('nobody', 'first')).toBeNull()
    expect(stage.pressSeat('cigar', 'first')).toBeNull()
    stage.dispose()
    expect(stage.pressSeat('humidor', 'first')).toBeNull()
    expect(asked).not.toHaveBeenCalled()

    // A host that reads none hands it to the guest, which asks as its host.
    const plain = world()
    const other = plain.mount([humidor(plain), plain.artifact('cigar')])
    other.onAsk = asked
    pump()
    expect(other.pressSeat('humidor', 'first')).toBe('use')
    expect(plain.one('cigar', 2).told).toContain('press')
    expect(asked).toHaveBeenLastCalledWith('humidor', 'use')

    // A host that cannot read it: said, by the keys and a pointer alike.
    const stuck = world()
    const third = stuck.mount([humidor(stuck, () => HUMIDOR_SEATS, () => { throw new Error('the lid is stuck') }), stuck.artifact('cigar')])
    third.onAsk = asked
    pump()
    asked.mockClear()
    const warned = vi.mocked(console.warn)
    warned.mockClear()
    expect(third.pressSeat('humidor', 'first')).toBeNull()
    stuck.aim(stuck.one('cigar', 2).part)
    pointer(stuck.canvas, 'pointerdown', 100, 100)
    pointer(stuck.canvas, 'pointerup', 100, 100)
    expect(stuck.one('humidor').told.filter(said => said === 'tapSeat first')).toHaveLength(2)
    expect(warned.mock.calls.filter(([said]) => String(said).includes('a press on the seat first of humidor failed'))).toHaveLength(2)
    expect(asked).not.toHaveBeenCalled()
    // And the stage goes on: the other seat still answers.
    expect(third.pressSeat('humidor', 'second')).toBeNull()
    expect(stuck.one('humidor').told).toContain('tapSeat second')
  })

  it('is told what its host is told: calm, the language, and where its host stands', async () => {
    const w = world()
    const stage = w.mount([humidor(w), w.artifact('cigar')])
    pump()
    const first = w.one('cigar', 2).scene!, second = w.one('cigar', 3).scene!
    const heard = vi.fn(), heardToo = vi.fn()
    first.watch(heard)
    second.watch(heardToo)
    expect(first.calm).toBe(false)
    // Less motion asked for after it was made: its smoke must hear it.
    stage.calm = true
    expect(heard).toHaveBeenCalledTimes(1)
    expect(heardToo).toHaveBeenCalledTimes(1)
    expect(first.calm && second.calm).toBe(true)
    stage.calm = false
    expect(heard).toHaveBeenCalledTimes(2)
    expect(first.calm).toBe(false)
    // The page speaks another language.
    document.documentElement.lang = 'ja'
    for (let i = 0; i < 3; i++) await Promise.resolve()
    expect(first.locale).toBe('ja')
    expect(heard).toHaveBeenCalledTimes(3)
    // Its host is stood elsewhere: it is where its host is.
    expect(first.anchor).toBe('seal')
    stage.stand('humidor', 'shelf')
    expect(first.anchor).toBe('shelf')
    expect(heard).toHaveBeenCalledTimes(4)
    // Let go, it hears no more.
    stage.dispose()
    stage.calm = true
    expect(heard).toHaveBeenCalledTimes(4)
  })

  it('is brought by the scene where the cast has no such word, now or later', async () => {
    const w = world()
    const cigar = w.artifact('cigar')
    const bring = vi.fn(async (word: string) => (word === 'cigar' ? cigar : undefined))
    w.mount([humidor(w)], { bring })
    pump()
    expect(w.all('cigar')).toHaveLength(0)
    await Promise.resolve()
    await Promise.resolve()
    pump(3)
    expect(w.all('cigar')).toHaveLength(2)
    // Asked once for the word, however many seats and frames.
    expect(bring).toHaveBeenCalledTimes(1)
    expect(bring).toHaveBeenCalledWith('cigar')

    const now = world()
    const at = now.artifact('cigar')
    now.mount([humidor(now)], { bring: () => at })
    pump()
    expect(now.all('cigar')).toHaveLength(2)
  })

  it('stays empty where the word cannot be had: no scene to bring it, nothing brought, another word, one that will not be made', async () => {
    const none = world()
    none.mount([humidor(none)])
    const nothing = world()
    const asked = vi.fn(() => undefined)
    nothing.mount([humidor(nothing)], { bring: asked })
    const wrong = world()
    wrong.mount([humidor(wrong)], { bring: async () => wrong.artifact('pipe') })
    const thrown = world()
    thrown.mount([humidor(thrown)], { bring: () => { throw new Error('the door is shut') } })
    const broken = world()
    broken.mount([humidor(broken)], { bring: () => broken.artifact('cigar', { failsToMake: true }) })
    pump()
    await Promise.resolve()
    await Promise.resolve()
    pump(3)
    for (const w of [none, nothing, wrong, thrown, broken]) {
      expect(w.made.map(one => one.name)).toEqual(['humidor'])
      expect(w.one('humidor').told).toEqual([])
      expect(turnOf(w.one('humidor')).children).toEqual([w.one('humidor').node])
    }
    expect(asked).toHaveBeenCalledTimes(1)
  })

  it('lets go of what it had when the seat asks otherwise, asks no more, or its host goes', () => {
    const w = world()
    let seats: readonly DecorSeat[] = HUMIDOR_SEATS
    const stage = w.mount([humidor(w, () => seats), w.artifact('cigar')])
    pump()
    const first = w.one('cigar', 2), second = w.one('cigar', 3)
    seats = [{ ...HUMIDOR_SEATS[0]!, asks: { word: 'cigar', props: { kind: 'lancero' } } }]
    pump()
    expect(first.disposed && second.disposed).toBe(true)
    expect(w.one('cigar', 4).props).toEqual({ kind: 'lancero' })
    expect(w.one('humidor').told).toEqual([
      'seated first cigar', 'seated second cigar', 'seated first null', 'seated second null', 'seated first cigar',
    ])
    stage.dispose()
    expect(w.one('cigar', 4).disposed).toBe(true)
    expect(w.made.every(one => one.disposed)).toBe(true)
  })
})

describe('the same seating, made again', () => {
  it('shows a still of the cast as it is seated, and lets the second cast go', () => {
    const w = world()
    const seats: readonly DecorSeat[] = [...TRAY_SEATS, { name: 'own', at: { x: 0, y: 2, z: 0 }, room: { x: 1, y: 1 }, asks: { word: 'pen' } }]
    const stage = w.mount([tray(w, () => seats), pen(w)])
    stage.seat('pen', 'tray', 'left')
    pump()
    expect(w.all('pen')).toHaveLength(2)
    const before = { tray: [...w.one('tray').told], steps: w.one('pen').steps }
    stage.debug.frame(0.5)
    // A second tray, a second pen in its left seat, and a second pen asked for.
    const tray2 = w.one('tray', 2)
    expect(w.all('pen')).toHaveLength(4)
    expect(tray2.told).toEqual(['seated left pen', 'seated own pen'])
    expect(w.one('pen', 3).scene).toBe(w.one('pen', 1).scene)
    expect(w.all('pen').slice(2).every(one => one.disposed)).toBe(true)
    expect(tray2.disposed).toBe(true)
    // The cast on show was not touched: still seated, told nothing more.
    expect(stage.seatOf('pen')).toEqual({ host: 'tray', seat: 'left' })
    expect(w.one('tray').told).toEqual(before.tray)
    expect(w.one('pen').steps).toBe(before.steps)
    expect(w.one('pen').scene!.seat).toEqual({ host: 'tray', name: 'left' })
    expect(holderOf(w.one('pen')).parent).toBe(turnOf(w.one('tray')))
  })

  it('seats every guest again when a lost context is got back', async () => {
    const w = world()
    const stage = w.mount([tray(w), pen(w)])
    stage.spot('tray', { x: 200, y: 300, width: 200 })
    stage.seat('pen', 'tray', 'left')
    pump()
    const old = w.canvas
    old.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    old.dispatchEvent(new Event('webglcontextrestored'))
    await vi.advanceTimersByTimeAsync(0)
    expect(w.apps).toHaveLength(2)
    expect(w.one('tray', 1).disposed && w.one('pen', 1).disposed).toBe(true)
    expect(stage.seatOf('pen')).toEqual({ host: 'tray', seat: 'left' })
    expect(w.one('tray', 2).told).toEqual(['seated left pen'])
    pump()
    expect(holderOf(w.one('pen', 2)).parent).toBe(turnOf(w.one('tray', 2)))
    expect(holderOf(w.one('pen', 2)).position).toMatchObject({ x: -3, y: 0, z: 1 })
  })

  it('sets a guest out at its own anchor, and says so, when its host does not come back with the context', async () => {
    const w = world()
    const shipped = tray(w)
    let makings = 0
    // A tray that is made once and will not be made again.
    const once: DecorArtifact = { ...shipped, make: (context, props) => {
      if (++makings > 1) throw new Error('the tray will not be made again')
      return shipped.make(context, props)
    } }
    const stage = w.mount([once, pen(w)])
    stage.stand('tray', 'prop')
    stage.seat('pen', 'tray', 'left')
    pump()
    const seated = vi.fn()
    stage.onSeated = seated
    const old = w.canvas
    old.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    old.dispatchEvent(new Event('webglcontextrestored'))
    await vi.advanceTimersByTimeAsync(0)
    expect(stage.names).toEqual(['pen'])
    expect(stage.seatOf('pen')).toBeNull()
    expect(seated).toHaveBeenCalledWith('pen', null, null)
    expect(w.one('pen', 2).scene!.seat).toBeUndefined()
    expect(w.one('pen', 2).scene!.anchor).toBe('tool')
    pump()
    expect(stage.spotOf('pen')).toEqual(stage.foresee(new Map([['pen', { anchor: 'tool', index: 0 }]])).get('pen'))
  })
})

describe('letting the renderer go', () => {
  it('takes its own canvas away and never releases what Pixi shares between renderers', () => {
    const w = world()
    const stage = w.mount([pen(w)])
    const app = w.apps[0]!
    stage.dispose()
    expect(app.destroy).toHaveBeenCalledTimes(1)
    expect(app.destroy).toHaveBeenCalledWith(STAGE_RENDERER_LET_GO, { children: true })
    expect(STAGE_RENDERER_LET_GO).toEqual({ removeView: true })
    expect(Object.isFrozen(STAGE_RENDERER_LET_GO)).toBe(true)
  })

  it('is read by Pixi as the stage means it: `true` empties the shared pools, the stage\'s way does not', () => {
    // Pixi's own renderer, let go both ways, on a stand-in for everything
    // but the one decision. Its batch pool is one of these shared pools: a
    // batch emptied there while another renderer still holds it is the
    // "reading 'geometry'" of null that Milestone 2 saw.
    const release = vi.spyOn(PIXI.GlobalResourceRegistry, 'release').mockImplementation(() => undefined)
    const letGo = (how: unknown): void => {
      const renderer = { runners: { destroy: { items: [] as unknown[], emit(): void { /* told */ }, destroy(): void { /* gone */ } } }, removeAllListeners(): void { /* none */ } }
      ;(PIXI.AbstractRenderer.prototype.destroy as (this: unknown, options: unknown) => void).call(renderer, how)
    }
    letGo(true)
    expect(release).toHaveBeenCalledTimes(1)
    letGo(STAGE_RENDERER_LET_GO)
    expect(release).toHaveBeenCalledTimes(1)
  })
})
