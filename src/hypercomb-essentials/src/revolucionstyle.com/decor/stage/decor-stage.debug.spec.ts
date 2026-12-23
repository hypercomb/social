// revolucionstyle.com/decor/stage/decor-stage.debug.spec.ts
//
// The still (`stage.debug.frame`), as far as it can be held to its word
// without a GPU: the steps a still is reached by, which cast is stepped and
// drawn, what the second cast is handed, what is let go, and what the running
// scene is left with. The 3D library and the Pixi application are stood in
// for by the few things the stage asks of them; the "picture" the canvas
// gives back is a note of what stood in view when it was drawn.
//
// That a real still is the same BYTES on two page loads needs a real
// renderer, and is proven in a browser, not here.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PIXI from 'pixi.js'
import { DecorStage, stillSteps, type DecorStep } from './decor-stage.js'
import type { DecorArtifact, DecorInstance } from '../kit/decor.js'
import { eveningLounge, eveningLoungeRig } from '../settings/evening-lounge/rig.js'

// ── stand-ins ─────────────────────────────────────────────────────────

const triple = (x = 0, y = 0, z = 0) => ({
  x, y, z,
  set(nx: number, ny: number, nz: number): void { this.x = nx; this.y = ny; this.z = nz },
})

/** A node of the 3D scene: only what the stage touches. */
class Node {
  parent: Node | null = null
  readonly children: Node[] = []
  visible = true
  destroyed = false
  readonly position = triple()
  readonly scale = triple(1, 1, 1)
  readonly rotation = triple()

  constructor(options: { parent?: Node } = {}) {
    options.parent?.addChild(this)
  }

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

  lookAt(): void { /* a light or a camera is aimed; nothing here reads it */ }

  destroy(options?: { children?: boolean }): void {
    if (this.destroyed) return
    this.destroyed = true
    const children = [...this.children]
    for (const child of children) this.removeChild(child)
    this.parent?.removeChild(this)
    if (options?.children) for (const child of children) child.destroy(options)
  }
}

/** One artifact, made: what was done to it, in order. */
interface Made {
  readonly name: string
  /** Which making of this artifact it is: 1 is the cast on show. */
  readonly making: number
  readonly node: Node
  readonly steps: DecorStep[]
  readonly written: { words: string; invitation: string | undefined }[]
  disposed: boolean
}

/** What stood in view at one draw: per room in view, each artifact in it. */
type Drawn = {
  name: string; making: number; time: number | null; words: string | null; invitation: string | null
  x: number; y: number; size: number; yaw: number; pitch: number
}[][]

function world() {
  const made: Made[] = []
  const rooms: Room[] = []
  const draws: Drawn[] = []

  /** Stands for the library's View3D: a thing on the 2D stage with a root. */
  class Room extends Node {
    readonly root = new Node()
    readonly camera = { fov: 0, near: 0, far: 0, position: triple(), lookAt(): void { /* aimed */ } }
    constructor() {
      super()
      rooms.push(this)
    }
    raycast(): null { return null }
    override destroy(options?: { children?: boolean }): void {
      if (options?.children) this.root.destroy(options)
      super.destroy()
    }
  }

  const lib = { View3D: Room, Container3D: Node, DirectionalLight: Node } as unknown as typeof import('@pixi/3d')

  const stage = new Node()
  const canvas = document.createElement('canvas')
  const note = (): Drawn => stage.children
    .filter((room): room is Room => room instanceof Room && room.visible)
    .map(room => made
      // Its node hangs from a turn, the turn from a tilt, the tilt from the room.
      .filter(one => one.node.parent?.parent?.parent === room.root)
      .map(one => {
        const turn = one.node.parent!, tilt = turn.parent!
        const last = one.written.at(-1)
        return {
          name: one.name, making: one.making, time: one.steps.at(-1)?.time ?? null,
          words: last?.words ?? null, invitation: last?.invitation ?? null,
          x: tilt.position.x, y: tilt.position.y, size: tilt.scale.x, yaw: -turn.rotation.y, pitch: tilt.rotation.x,
        }
      }))
  const app = {
    canvas,
    stage,
    renderer: { resize(): void { /* the surface is whatever the host is */ } },
    render: (): void => { draws.push(note()) },
    destroy(): void { /* nothing of its own to free */ },
  }
  // The canvas gives back what was last drawn on it, as a PNG would.
  canvas.toDataURL = (type?: string): string => `data:${type};base64,${btoa(JSON.stringify(draws.at(-1) ?? []))}`

  const artifact = (name: string, flaw?: { failsToMakeAt?: number; failsToStepAt?: number }): DecorArtifact => {
    let making = 0
    return {
      name, label: name,
      make: (): DecorInstance => {
        making++
        if (flaw?.failsToMakeAt === making) throw new Error(`${name} will not be made a ${making}th time`)
        const mine = making
        const one: Made = { name, making: mine, node: new Node(), steps: [], written: [], disposed: false }
        made.push(one)
        return {
          node: one.node as never,
          extent: { x: 2, y: 1, z: 1 },
          rest: { yaw: 0.5, pitch: 0.2, sway: 0.4 },
          update(seconds: number, time: number): void {
            if (flaw?.failsToStepAt === mine && one.steps.length === 3) throw new Error(`${name} broke at its fourth step`)
            one.steps.push({ seconds, time })
          },
          write(words: string, invitation?: string): void { one.written.push({ words, invitation }) },
          dispose(): void { one.disposed = true; one.node.destroy({ children: true }) },
        }
      },
    }
  }

  const host = document.createElement('div')
  Object.defineProperty(host, 'clientWidth', { value: 800 })
  Object.defineProperty(host, 'clientHeight', { value: 600 })
  document.body.appendChild(host)

  const mount = (artifacts: readonly DecorArtifact[]): DecorStage =>
    new DecorStage({ p3d: lib, setting: eveningLounge, rig: eveningLoungeRig }, host, app as unknown as PIXI.Application, artifacts)

  return {
    made, rooms, draws, stage, host, artifact, mount,
    /** The making of one artifact: 1 on show, 2 the first still's, and on. */
    one: (name: string, making: number): Made => made.find(m => m.name === name && m.making === making)!,
  }
}

/** What a still showed, read back out of the "PNG". */
const shown = (png: string): Drawn => {
  expect(png.startsWith('data:image/png;base64,')).toBe(true)
  return JSON.parse(atob(png.slice(png.indexOf(',') + 1))) as Drawn
}

// The stage asks the browser for its frames; here they are handed out by hand.
let frames: FrameRequestCallback[] = []
/** Give the running scene one frame, at this time on the browser's clock. */
const pump = (now: number): void => {
  const due = frames
  frames = []
  for (const run of due) run(now)
}
/** Sixty frames a second from an odd start, as a steady screen gives them. */
const tick = (index: number): number => 1000 + (index * 1000) / 60

beforeEach(() => {
  frames = []
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback): number => frames.push(run))
  vi.stubGlobal('cancelAnimationFrame', (): void => { /* a cancelled frame is one the stage ignores when gone */ })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

// ── the steps ─────────────────────────────────────────────────────────

describe('stillSteps', () => {
  it('opens on the first frame: time 0, no time gone', () => {
    const opening = [{ seconds: 0, time: 0 }]
    expect([...stillSteps()]).toEqual(opening)
    expect([...stillSteps(0)]).toEqual(opening)
  })

  it('takes a time that is no time as the first frame', () => {
    const opening = [{ seconds: 0, time: 0 }]
    for (const none of [-1, -0.001, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect([...stillSteps(none)]).toEqual(opening)
    }
  })

  it('steps a sixtieth of a second at a time and lands on the time asked', () => {
    const steps = [...stillSteps(1)]
    expect(steps).toHaveLength(61)
    expect(steps[0]).toEqual({ seconds: 0, time: 0 })
    steps.slice(1).forEach((step, index) => {
      expect(step.seconds).toBe(1 / 60)
      expect(step.time).toBe((index + 1) / 60)
    })
    expect(steps.at(-1)!.time).toBe(1)
  })

  it('cuts the last step short when the time asked falls between two frames', () => {
    const steps = [...stillSteps(0.04)]
    expect(steps.map(step => step.time)).toEqual([0, 1 / 60, 2 / 60, 0.04])
    expect(steps.at(-1)!.seconds).toBeCloseTo(0.04 - 2 / 60, 12)
    expect(steps.at(-1)!.seconds).toBeLessThan(1 / 60)
  })

  it('never steps backwards or longer than a sixtieth, and adds up to the time asked', () => {
    for (const at of [0.5, 1.705, 4, 10.01, 1 / 3]) {
      const steps = [...stillSteps(at)]
      let before = -1
      let total = 0
      for (const step of steps) {
        expect(step.time).toBeGreaterThan(before)
        expect(step.seconds).toBeGreaterThanOrEqual(0)
        expect(step.seconds).toBeLessThanOrEqual(1 / 60)
        before = step.time
        total += step.seconds
      }
      expect(steps.at(-1)!.time).toBeCloseTo(at, 9)
      expect(total).toBeCloseTo(at, 9)
    }
  })

  it('is the same steps for the same time, every time', () => {
    expect([...stillSteps(1.705)]).toEqual([...stillSteps(1.705)])
  })
})

// ── the still ─────────────────────────────────────────────────────────

describe('a still (stage.debug.frame)', () => {
  it('is the canvas as a PNG, of a second cast stepped to the time asked', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar'), w.artifact('scroll')])
    pump(tick(0))
    pump(tick(1))

    const picture = shown(stage.debug.frame(0.5))

    // One room in view, holding the second making of each artifact, at 0.5.
    expect(picture).toHaveLength(1)
    expect(picture[0].map(seat => [seat.name, seat.making, seat.time])).toEqual([['cigar', 2, 0.5], ['scroll', 2, 0.5]])
    expect(w.one('cigar', 2).steps).toEqual([...stillSteps(0.5)])
    expect(w.one('scroll', 2).steps).toEqual([...stillSteps(0.5)])
  })

  it('left with no time, shows the first frame', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    const picture = shown(stage.debug.frame())
    expect(picture[0][0].time).toBe(0)
    expect(w.one('cigar', 2).steps).toEqual([{ seconds: 0, time: 0 }])
    // At rest, as an artifact stands on the frame a scene opens with.
    expect(picture[0][0].yaw).toBe(0.5)
    expect(picture[0][0].pitch).toBe(0.2)
  })

  it('never steps, writes on, or lets go of the cast on show', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar'), w.artifact('scroll')])
    stage.write('scroll', 'a slow evening')
    pump(tick(0))
    pump(tick(1))
    const before = w.made.filter(one => one.making === 1).map(one => ({ steps: [...one.steps], written: [...one.written] }))

    stage.debug.frame(2)

    const after = w.made.filter(one => one.making === 1)
    expect(after.map(one => ({ steps: one.steps, written: one.written }))).toEqual(before)
    expect(after.every(one => !one.disposed && !one.node.destroyed)).toBe(true)
    // And it still stands in its own room, in view.
    expect(w.rooms[0].visible).toBe(true)
    expect(after.every(one => one.node.parent?.parent?.parent === w.rooms[0].root)).toBe(true)
  })

  it('stands the second cast as the first was arranged: its spot, its words, what is held to the front', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar'), w.artifact('scroll')])
    stage.spot('cigar', { x: 120, y: 80, width: 100 })
    stage.spot('scroll', { x: 400, y: 330, width: 360 })
    stage.write('scroll', '', 'Write about this smoke')
    // An invitation left out is the one already standing.
    stage.write('scroll', 'a slow evening')
    stage.still('scroll', true)
    for (let i = 0; i <= 600; i++) pump(tick(i))
    const running = w.draws.at(-1)!

    const picture = shown(stage.debug.frame(10))

    const [cigar, scroll] = picture[0]
    // The same spots: where each stands on the surface, and how large.
    expect([cigar.x, cigar.y, cigar.size]).toEqual([running[0][0].x, running[0][0].y, running[0][0].size])
    expect([scroll.x, scroll.y, scroll.size]).toEqual([running[0][1].x, running[0][1].y, running[0][1].size])
    // The same words, handed over once, with the invitation that stood.
    expect(w.one('scroll', 2).written).toEqual([{ words: 'a slow evening', invitation: 'Write about this smoke' }])
    expect(w.one('cigar', 2).written).toEqual([])
    // Held to the front, as the first is: it has come round to face the viewer.
    expect(Math.abs(scroll.yaw)).toBeLessThan(1e-6)
    expect(Math.abs(scroll.pitch)).toBeLessThan(1e-6)
    expect(scroll.yaw).toBeCloseTo(running[0][1].yaw, 6)
    // The cigar is not held: it rests where its own sway has it at that time.
    expect(cigar.yaw).not.toBeCloseTo(0, 2)
  })

  it('does not show what a hand did to the cast on show', () => {
    const w = world()
    const stage = w.mount([w.artifact('scroll')])
    pump(tick(0))
    const plain = shown(stage.debug.frame(3))
    // A turn and a pinch closer, on the canvas the stage listens to.
    const canvas = w.host.querySelector('canvas')!
    canvas.setPointerCapture = (): void => { /* the stand-in canvas holds no pointer */ }
    const press = (type: string, x: number, y: number): void => {
      const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true })
      Object.defineProperty(event, 'pointerId', { value: 1 })
      canvas.dispatchEvent(event)
    }
    press('pointerdown', 400, 300)
    press('pointermove', 520, 340)
    press('pointerup', 520, 340)
    canvas.dispatchEvent(new WheelEvent('wheel', { clientX: 400, clientY: 300, deltaY: -400, cancelable: true }))
    for (let i = 1; i <= 30; i++) pump(tick(i))
    const turned = w.draws.at(-1)![0][0]

    const after = shown(stage.debug.frame(3))

    // The hand did reach the cast on show…
    expect(turned.yaw).not.toBeCloseTo(plain[0][0].yaw, 2)
    expect(turned.size).toBeGreaterThan(plain[0][0].size)
    // …and the still is the one it was.
    expect({ ...after[0][0], making: 0 }).toEqual({ ...plain[0][0], making: 0 })
  })

  it('lets the second cast and its room go', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar'), w.artifact('scroll')])
    pump(tick(0))

    stage.debug.frame(1)
    stage.debug.frame(1)

    // Three rooms were made; only the one on show is left on the surface.
    expect(w.rooms).toHaveLength(3)
    expect(w.stage.children).toEqual([w.rooms[0]])
    expect(w.rooms.slice(1).every(room => room.destroyed && room.root.destroyed)).toBe(true)
    const stills = w.made.filter(one => one.making > 1)
    expect(stills).toHaveLength(4)
    expect(stills.every(one => one.disposed && one.node.destroyed)).toBe(true)
  })

  it('puts the surface back as it was: the scene as it stands', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    pump(tick(0))
    pump(tick(1))
    const standing = w.draws.at(-1)!
    const draws = w.draws.length

    stage.debug.frame(4)

    // Two draws: the still, with only the second cast in view; then the
    // scene again, exactly as its last frame left it.
    expect(w.draws).toHaveLength(draws + 2)
    expect(w.draws.at(-2)!.map(room => room.map(seat => seat.making))).toEqual([[2]])
    expect(w.draws.at(-1)).toEqual(standing)
    expect(w.rooms[0].visible).toBe(true)
  })

  it('puts the surface back as it was: bare, before the scene has drawn a frame', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])

    const picture = shown(stage.debug.frame(4))

    expect(picture[0][0].time).toBe(4)
    // The draw that puts the surface back has nothing in view…
    expect(w.draws.at(-1)).toEqual([])
    // …and the scene's own first frame then opens as it always does.
    expect(w.rooms[0].visible).toBe(true)
    pump(tick(0))
    expect(w.draws.at(-1)!.map(room => room.map(seat => [seat.making, seat.time]))).toEqual([[[1, 0]]])
  })

  it('leaves the clock alone: the running scene steps as if no still had been taken', () => {
    const run = (stills: boolean): DecorStep[] => {
      frames = []
      const w = world()
      const stage = w.mount([w.artifact('cigar')])
      for (let i = 0; i <= 20; i++) pump(tick(i))
      if (stills) { stage.debug.frame(7); stage.debug.frame(0.25) }
      for (let i = 21; i <= 40; i++) pump(tick(i))
      stage.dispose()
      return w.one('cigar', 1).steps
    }
    const without = run(false)
    expect(without).toHaveLength(41)
    expect(run(true)).toEqual(without)
  })

  it('leaves the loop asking for its next frame', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    pump(tick(0))
    expect(frames).toHaveLength(1)
    stage.debug.frame(1)
    expect(frames).toHaveLength(1)
  })

  it('is the same picture for the same time, however long the scene has run', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar'), w.artifact('scroll')])
    stage.write('scroll', 'a slow evening', 'Write about this smoke')
    pump(tick(0))
    const early = shown(stage.debug.frame(1.705))
    for (let i = 1; i <= 300; i++) pump(tick(i))
    const late = shown(stage.debug.frame(1.705))

    const plain = (picture: Drawn) => picture.map(room => room.map(seat => ({ ...seat, making: 0 })))
    expect(plain(late)).toEqual(plain(early))
    expect(w.one('cigar', 3).steps).toEqual(w.one('cigar', 2).steps)
  })

  it('leaves out an artifact that cannot be made again, and draws the rest', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const w = world()
    const stage = w.mount([w.artifact('cigar', { failsToMakeAt: 2 }), w.artifact('scroll')])
    pump(tick(0))

    const picture = shown(stage.debug.frame(1))

    expect(picture[0].map(seat => seat.name)).toEqual(['scroll'])
    expect(warn).toHaveBeenCalledTimes(1)
    // The cast on show still has both.
    expect(stage.names).toEqual(['cigar', 'scroll'])
  })

  it('an artifact that breaks in a still takes nothing of the running scene with it', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar', { failsToStepAt: 2 }), w.artifact('scroll')])
    pump(tick(0))
    pump(tick(1))
    const standing = w.draws.at(-1)!

    expect(() => stage.debug.frame(1)).toThrow('cigar broke at its fourth step')

    // The second cast and its room are gone, the first is back in view and
    // on the surface, and the scene goes on.
    expect(w.stage.children).toEqual([w.rooms[0]])
    expect(w.rooms[1].destroyed).toBe(true)
    expect(w.made.filter(one => one.making === 2).every(one => one.disposed)).toBe(true)
    expect(w.rooms[0].visible).toBe(true)
    expect(w.draws.at(-1)).toEqual(standing)
    pump(tick(2))
    expect(w.one('cigar', 1).steps).toHaveLength(3)
  })

  it('a stage that is gone gives no still', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    stage.dispose()
    expect(() => stage.debug.frame()).toThrow(/the stage is gone/)
    expect(w.made.filter(one => one.making > 1)).toEqual([])
  })
})
