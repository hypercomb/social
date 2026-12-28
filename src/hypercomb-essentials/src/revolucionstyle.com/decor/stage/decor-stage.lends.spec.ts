// revolucionstyle.com/decor/stage/decor-stage.lends.spec.ts
//
// WHAT THE STAGE LENDS AND TELLS (contract version 4, W2-CT): the renderer,
// a scene handle of each artifact's own (its word and anchor, the tier, the
// room's look, the language, calm, the header's span and its own drawn size,
// a press's asks, one entry for every artifact it makes), what the scene
// lends over that, the notices (hovered, carried), a press by name, props
// that a still and a lost context keep, and what the page's words ask of
// it (stage-on.ts). The libraries are stood in for by what the stage touches.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PIXI from 'pixi.js'
import { DecorStage, type DecorStageSetup } from './decor-stage.js'
import { stageOn } from './stage-on.js'
import { DECOR_CONTRACT_VERSION, type DecorArtifact, type DecorContext, type DecorInstance, type DecorProps } from '../kit/decor.js'
import type { DecorDraft } from '../kit/scene.js'
import { eveningLounge, eveningLoungeRig } from '../settings/evening-lounge/rig.js'
import { canCalm, calmStage } from '../scene/reach/reach-calm.js'
import { onSurface, pageLens } from './stage-room.js'
import { EASE, MOTION, easeAt } from '../look/journal-look.js'

const triple = (x = 0, y = 0, z = 0) => ({
  x, y, z,
  set(nx: number, ny: number, nz: number): void { this.x = nx; this.y = ny; this.z = nz },
})

class Node {
  parent: Node | null = null
  readonly children: Node[] = []
  visible = true
  destroyed = false
  readonly position = triple()
  readonly scale = triple(1, 1, 1)
  readonly rotation = triple()
  constructor(options: { parent?: Node } = {}) { options.parent?.addChild(this) }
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
  lookAt(): void { /* aimed */ }
  destroy(options?: { children?: boolean }): void {
    if (this.destroyed) return
    this.destroyed = true
    const children = [...this.children]
    for (const child of children) this.removeChild(child)
    this.parent?.removeChild(this)
    if (options?.children) for (const child of children) child.destroy(options)
  }
}

/** One artifact made: how it was made and what it was told. */
interface Made {
  readonly name: string
  readonly making: number
  readonly node: Node
  readonly context: DecorContext
  readonly props: DecorProps | undefined
  readonly told: string[]
  shows: DecorProps
  /** Where it was stood on each step (its tilt, as the stage placed it),
   *  and how it was turned. */
  readonly placed: { x: number; y: number; z: number; scale: number; yaw: number }[]
}

function world() {
  const made: Made[] = []
  /** What a ray from the surface hits next: a node, or nothing. */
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
  const canvas = document.createElement('canvas')
  canvas.setPointerCapture = (): void => { /* held */ }
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON: () => ({}) })
  canvas.toDataURL = (type?: string): string => `data:${type};base64,`
  const renderer = { resize(): void { /* any size */ }, name: 'webgl' }
  const app = { canvas, stage: new Node(), renderer, render(): void { /* drawn */ }, destroy(): void { /* freed */ } }

  /** An artifact that keeps a record of everything it is told. */
  const artifact = (name: string, options: { role?: DecorArtifact['role']; portable?: boolean; extent?: { x: number; y: number; z: number }; schema?: DecorArtifact['schema']; rest?: DecorInstance['rest'] } = {}): DecorArtifact => {
    let making = 0
    return {
      name, label: name, role: options.role,
      schema: options.schema ?? { title: { kind: 'text', default: '' }, when: { kind: 'number', default: 0 } },
      make: (context: DecorContext, props?: DecorProps): DecorInstance => {
        const one: Made = { name, making: ++making, node: new Node(), context, props, told: [], shows: { title: '', when: 0, ...(props ?? {}) }, placed: [] }
        made.push(one)
        return {
          node: one.node as never,
          extent: options.extent ?? { x: 2, y: 1, z: 1 },
          portable: options.portable,
          rest: options.rest,
          update(): void {
            const turn = one.node.parent, tilt = turn?.parent
            if (tilt && turn) one.placed.push({ x: tilt.position.x, y: tilt.position.y, z: tilt.position.z, scale: tilt.scale.x, yaw: turn.rotation.y })
          },
          tap: (part): 'write' | void => { one.told.push(part === (one.node as never) ? 'press' : 'part'); return 'write' },
          hovered: (on: boolean): void => { one.told.push(`hovered ${on}`) },
          carried: (on: boolean): void => { one.told.push(`carried ${on}`) },
          set: (next: Partial<DecorProps>): void => { one.shows = { ...one.shows, ...next } as DecorProps; one.told.push(`set ${JSON.stringify(next)}`) },
          get showing(): DecorProps { return one.shows },
          get spoken() { return { title: String(one.shows['title'] || 'Journal') } },
          dispose(): void { one.node.destroy({ children: true }) },
        }
      },
    }
  }

  const host = document.createElement('div')
  Object.defineProperty(host, 'clientWidth', { value: 800 })
  Object.defineProperty(host, 'clientHeight', { value: 600 })
  document.body.appendChild(host)

  const mount = (artifacts: readonly DecorArtifact[], over: Partial<DecorStageSetup> = {}): DecorStage =>
    new DecorStage({ p3d: lib, setting: eveningLounge, rig: eveningLoungeRig, ...over }, host, app as unknown as PIXI.Application, artifacts)

  return {
    made, host, canvas, renderer, artifact, mount,
    aim: (node: Node | null): void => { hit = node },
    one: (name: string, making = 1): Made => made.find(m => m.name === name && m.making === making)!,
  }
}

/** A pointer's event on the canvas. */
const pointer = (canvas: HTMLCanvasElement, type: string, x: number, y: number, init: Partial<PointerEventInit> = {}): void => {
  const Made = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
  canvas.dispatchEvent(new Made(type, { clientX: x, clientY: y, button: 0, bubbles: true, ...init, ...({ pointerId: 1, pointerType: 'mouse' } as object) } as PointerEventInit))
}

/** What the browser answers for less motion, stood in for. */
let reduced = false
const motionListeners = new Set<() => void>()

beforeEach(() => {
  reduced = false
  motionListeners.clear()
  vi.stubGlobal('requestAnimationFrame', (): number => 1)
  vi.stubGlobal('cancelAnimationFrame', (): void => undefined)
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() { return query.includes('reduced-motion') && reduced },
    addEventListener: (_: string, listener: () => void) => { motionListeners.add(listener) },
    removeEventListener: (_: string, listener: () => void) => { motionListeners.delete(listener) },
  }))
  document.documentElement.lang = 'en'
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  document.documentElement.lang = ''
})

describe('what an artifact is lent', () => {
  it('is the renderer the stage draws with, and a scene handle of its own', () => {
    const w = world()
    const stage = w.mount([w.artifact('header', { role: 'header' }), w.artifact('cigar', { role: 'beside-header' })])
    const header = w.one('header').context, cigar = w.one('cigar').context
    expect(header.renderer).toBe(w.renderer)
    expect(header.scene).toBeDefined()
    expect(header.scene).not.toBe(cigar.scene)
    expect(header.scene!.version).toBe(DECOR_CONTRACT_VERSION)
    expect([header.scene!.word, cigar.scene!.word]).toEqual(['header', 'cigar'])
    // Where it stands: its role's anchor until it is stood elsewhere.
    expect([header.scene!.anchor, cigar.scene!.anchor]).toEqual(['header', 'beside-header'])
    expect(header.scene!.tier).toBe(stage.tier)
    expect(header.scene!.look).toBe(stage.look)
    expect(header.scene!.level).toBe(0)
    expect(header.scene!.enter()).toBe(false)
    expect(header.scene!.locale).toBe('en')
    // No one to ask for a word: the key is the word.
    expect(header.scene!.t('journal.name')).toBe('journal.name')
    stage.dispose()
  })

  it('tells an artifact when it is stood at another anchor', () => {
    const w = world()
    const stage = w.mount([w.artifact('pen', { role: 'tool' })])
    const scene = w.one('pen').context.scene!
    const heard = vi.fn()
    scene.watch(heard)
    stage.stand('pen', 'tool')
    expect(heard).not.toHaveBeenCalled()
    stage.stand('pen', 'shelf')
    expect(scene.anchor).toBe('shelf')
    expect(heard).toHaveBeenCalledTimes(1)
    stage.dispose()
  })

  it('asks the stage what a press would ask, and holds it facing the front', () => {
    const w = world()
    const stage = w.mount([w.artifact('pen', { role: 'tool' })])
    const asked: string[] = []
    stage.onAsk = (name, ask) => { asked.push(`${name} ${ask}`) }
    const scene = w.one('pen').context.scene!
    scene.ask('use')
    scene.ask('nonsense' as never)
    expect(asked).toEqual(['pen use'])
    scene.hold(true)
    expect(stage.debug).toBeDefined()
    stage.dispose()
  })

  it('keeps one entry for every artifact it makes, its stills included, where the scene lends none', () => {
    const w = world()
    const stage = w.mount([w.artifact('seal', { role: 'seal' }), w.artifact('cigar', { role: 'beside-header' })])
    const seal = w.one('seal').context.scene!.draft, cigar = w.one('cigar').context.scene!.draft
    expect(seal).toBe(cigar)
    const words: string[] = []
    cigar.watch(word => { words.push(word) })
    seal.set('vitola', ['churchill'])
    seal.set('vitola', ['churchill'])
    seal.add('flavour', 'cedar')
    seal.add('flavour', 'cedar')
    expect(cigar.read('vitola')).toEqual(['churchill'])
    expect(cigar.read('flavour')).toEqual(['cedar'])
    expect(words).toEqual(['vitola', 'flavour'])
    seal.remove('flavour', 'cedar')
    expect(cigar.read('flavour')).toEqual([])
    stage.debug.frame(0)
    expect(w.one('cigar', 2).context.scene!.draft.read('vitola')).toEqual(['churchill'])
    stage.dispose()
  })

  it('lays what the scene lends over its own: the entry, keeping, content, the level and the way in', async () => {
    const w = world()
    const draft: DecorDraft = { read: () => ['lent'], add: () => undefined, remove: () => undefined, set: () => undefined, watch: () => () => undefined }
    const kept: unknown[] = []
    const lend = vi.fn((word: string) => word === 'humidor'
      ? { draft, level: 1, keep: (props: DecorProps) => { kept.push(props) }, resource: async () => new Blob(['x']), enter: () => true }
      : undefined)
    const stage = w.mount([w.artifact('humidor', { role: 'prop' }), w.artifact('cigar', { role: 'beside-header' })], { lend })
    const humidor = w.one('humidor').context.scene!, cigar = w.one('cigar').context.scene!
    expect(lend).toHaveBeenCalledWith('humidor')
    expect(humidor.draft).toBe(draft)
    expect(humidor.level).toBe(1)
    expect(humidor.enter()).toBe(true)
    humidor.keep({ ink: 'red' })
    expect(kept).toEqual([{ ink: 'red' }])
    expect(await humidor.resource('a'.repeat(64))).toBeInstanceOf(Blob)
    // Nothing lent: the stage's own entry, nothing kept, nothing held.
    expect(cigar.draft).not.toBe(draft)
    expect(await cigar.resource('a'.repeat(64))).toBeNull()
    stage.dispose()
  })

  it('says how much of the surface is over a point of the world, in the world\'s units there', () => {
    const w = world()
    const stage = w.mount([w.artifact('header', { role: 'header', extent: { x: 4, y: 1, z: 0.1 } }), w.artifact('cigar', { role: 'beside-header' })])
    stage.spot('header', { x: 400, y: 100, width: 320 })
    const scene = w.one('cigar').context.scene as unknown as { overhead(point: { x: number; y: number; z: number }): number; headerSpan: { width: number } }
    // The page lens: every pixel the same part of a unit, the surface's middle the world's.
    const unit = scene.headerSpan.width / 320
    // The middle of a surface 600 high has 300 pixels over it; a point higher in the world has less.
    expect(scene.overhead({ x: 0, y: 0, z: 0 })).toBeCloseTo(300 * unit)
    expect(scene.overhead({ x: 5, y: 100 * unit, z: 0 })).toBeCloseTo(200 * unit)
    stage.dispose()
  })

  it('says where the header is drawn, in world units, and how large each artifact is drawn', () => {
    const w = world()
    const stage = w.mount([w.artifact('header', { role: 'header', extent: { x: 4, y: 1, z: 0.1 } }), w.artifact('cigar', { role: 'beside-header' })])
    stage.spot('header', { x: 400, y: 100, width: 320 })
    stage.spot('cigar', { x: 150, y: 100, width: 60 })
    const cigar = w.one('cigar').context.scene!
    expect(cigar.pixelsPerUnit).toBeCloseTo(30)
    expect(w.one('header').context.scene!.pixelsPerUnit).toBeCloseTo(80)
    const span = cigar.headerSpan!
    // The page lens: the surface's middle is the world's, and every pixel the same part of a unit.
    const unit = span.width / 320
    expect(span.x).toBeCloseTo(0)
    expect(span.y).toBeCloseTo((300 - 100) * unit)
    expect(span.height).toBeCloseTo(span.width / 4)
    stage.dispose()
    // No header standing: no span.
    const v = world()
    const bare = v.mount([v.artifact('cigar', { role: 'beside-header' })])
    expect(v.one('cigar').context.scene!.headerSpan).toBeUndefined()
    bare.dispose()
  })

  it('says the language, and tells every artifact when the page speaks another', async () => {
    const w = world()
    const stage = w.mount([w.artifact('header', { role: 'header' })])
    const scene = w.one('header').context.scene!
    const heard = vi.fn()
    scene.watch(heard)
    document.documentElement.lang = 'ja'
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(scene.locale).toBe('ja')
    expect(heard).toHaveBeenCalledTimes(1)
    stage.dispose()
    // Let go, it listens no more.
    document.documentElement.lang = 'fr'
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(heard).toHaveBeenCalledTimes(1)
  })
})

describe('calm', () => {
  it('follows less motion asked for, can be set, and is told to every artifact', () => {
    reduced = true
    const w = world()
    const stage = w.mount([w.artifact('cigar', { role: 'beside-header' })])
    const scene = w.one('cigar').context.scene!
    expect(stage.calm).toBe(true)
    expect(scene.calm).toBe(true)
    const heard = vi.fn()
    scene.watch(heard)
    // The reach can tell it (scene/reach/reach-calm.ts), and it was told.
    expect(canCalm(stage)).toBe(true)
    expect(calmStage(stage, false)).toBe(true)
    expect(scene.calm).toBe(false)
    expect(heard).toHaveBeenCalledTimes(1)
    stage.calm = false
    expect(heard).toHaveBeenCalledTimes(1)
    // The browser's answer changes: it follows.
    reduced = true
    for (const listener of motionListeners) listener()
    expect(scene.calm).toBe(true)
    expect(heard).toHaveBeenCalledTimes(2)
    stage.dispose()
    expect(motionListeners.size).toBe(0)
  })

  it('holds the stage\'s own sway still, for an artifact that does not read calm itself', () => {
    const w = world()
    const stage = w.mount([w.artifact('sheaf', { role: 'prop', rest: { yaw: 0.1, pitch: 0, sway: 0.3 } })])
    stage.debug.frame(4)
    const swayed = w.one('sheaf', 2).placed.map(placed => placed.yaw)
    expect(Math.max(...swayed) - Math.min(...swayed)).toBeGreaterThan(0.01)
    stage.calm = true
    stage.debug.frame(4)
    // Turned the way it rests, and no further, all the while.
    expect(w.one('sheaf', 3).placed.map(placed => placed.yaw).every(yaw => Math.abs(yaw + 0.1) < 1e-12)).toBe(true)
    stage.calm = false
    stage.debug.frame(4)
    expect(w.one('sheaf', 4).placed.map(placed => placed.yaw)).toEqual(swayed)
    stage.dispose()
  })
})

describe('sent home', () => {
  it('lets go of whatever way a hand turned it, the shorter way round, and rests as it did', () => {
    let next: FrameRequestCallback | null = null
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => { next = callback; return 1 })
    const w = world()
    const stage = w.mount([w.artifact('sheaf', { role: 'prop', rest: { yaw: 0.1, pitch: 0.05, sway: 0 } })])
    let now = 0
    const run = (seconds: number): void => { for (const end = now + seconds * 1000; now < end;) next!(now += 16) }
    const yaw = (): number => w.one('sheaf', 1).placed.at(-1)!.yaw
    run(1)
    const rested = yaw()
    w.aim(w.one('sheaf', 1).node)
    pointer(w.canvas, 'pointerdown', 100, 100)
    pointer(w.canvas, 'pointermove', 900, 100)
    pointer(w.canvas, 'pointerup', 900, 100)
    run(2)
    expect(Math.abs(yaw() - rested)).toBeGreaterThan(5)
    // It is at its spot already: nothing goes back but how it was turned.
    expect(stage.face('sheaf', null)).toBe(false)
    run(0.016)
    expect(Math.abs(yaw() - rested)).toBeLessThan(Math.PI)
    run(3)
    expect(yaw()).toBeCloseTo(rested, 4)
    stage.dispose()
  })

  it('is what a hand on the empty room turns once it was faced, whatever stands beside it', () => {
    let next: FrameRequestCallback | null = null
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => { next = callback; return 1 })
    const w = world()
    const stage = w.mount([w.artifact('sheaf', { role: 'prop' }), w.artifact('cup', { role: 'prop' })])
    let now = 0
    const run = (seconds: number): void => { for (const end = now + seconds * 1000; now < end;) next!(now += 16) }
    const yaw = (name: string): number => w.one(name, 1).placed.at(-1)!.yaw
    const drag = (): void => {
      w.aim(null)
      pointer(w.canvas, 'pointerdown', 100, 100)
      pointer(w.canvas, 'pointermove', 300, 100)
      pointer(w.canvas, 'pointerup', 300, 100)
      run(2)
    }
    run(1)
    const was = yaw('sheaf')
    drag()
    expect(yaw('sheaf'), 'two stand there and neither is meant').toBeCloseTo(was, 1)
    stage.face('sheaf', null)
    drag()
    expect(Math.abs(yaw('sheaf') - was)).toBeGreaterThan(1)
    stage.dispose()
  })
})

describe('the notices', () => {
  it('tells what a drag carries that it is picked up, and that it is set down before the drop is heard', () => {
    const w = world()
    const stage = w.mount([w.artifact('seal', { role: 'seal', portable: true })])
    const order: string[] = []
    stage.onDrop = carried => { order.push(`dropped ${carried}`) }
    pointer(w.canvas, 'pointerdown', 100, 100)
    pointer(w.canvas, 'pointermove', 140, 120)
    pointer(w.canvas, 'pointermove', 160, 130)
    // A still while it is held shows it held: lifted, and told it is carried.
    stage.debug.frame(0)
    expect(w.one('seal', 2).told).toContain('carried true')
    pointer(w.canvas, 'pointerup', 160, 130)
    order.unshift(...w.one('seal').told)
    expect(order).toEqual(['carried true', 'carried false', 'dropped seal'])
    stage.dispose()
  })

  it('makes a still of what is held up as it is held: told so, lifted, larger, where the hand carried it', () => {
    const w = world()
    const stage = w.mount([w.artifact('seal', { role: 'seal', portable: true })])
    stage.debug.frame(0)
    const resting = w.one('seal', 2).placed.at(-1)!
    pointer(w.canvas, 'pointerdown', 100, 100)
    pointer(w.canvas, 'pointermove', 140, 120)
    pointer(w.canvas, 'pointermove', 160, 130)
    stage.debug.frame(0)
    const still = w.one('seal', 3)
    expect(still.told).toEqual(['carried true'])
    const held = still.placed.at(-1)!
    // Carried 60 across and 30 down the surface, through the page lens.
    const unit = pageLens(600).unit
    expect(held.x - resting.x).toBeCloseTo(60 * unit, 9)
    expect(held.y - resting.y).toBeCloseTo(-30 * unit, 9)
    // Lifted off the table toward the reader, and held a little larger.
    expect([resting.z, held.z]).toEqual([0, 6])
    expect(held.scale / resting.scale).toBeCloseTo(1.25, 9)
    // The one on show was not stepped or moved for it.
    expect(w.one('seal').placed).toEqual([])
    // Set down: a still shows it at rest again, and nothing tells it it is carried.
    pointer(w.canvas, 'pointerup', 160, 130)
    stage.debug.frame(0)
    expect(w.one('seal', 4).placed.at(-1)).toEqual(resting)
    expect(w.one('seal', 4).told).toEqual([])
    stage.dispose()
  })

  it('tells what a pointer with no button down comes over, and when it leaves', () => {
    const w = world()
    const stage = w.mount([w.artifact('pen', { role: 'tool' }), w.artifact('seal', { role: 'seal' })])
    const pen = w.one('pen'), seal = w.one('seal')
    w.aim(pen.node)
    pointer(w.canvas, 'pointermove', 10, 10)
    pointer(w.canvas, 'pointermove', 12, 10)
    w.aim(seal.node)
    pointer(w.canvas, 'pointermove', 300, 10)
    w.canvas.dispatchEvent(new Event('pointerleave'))
    expect(pen.told).toEqual(['hovered true', 'hovered false'])
    expect(seal.told).toEqual(['hovered true', 'hovered false'])
    stage.dispose()
  })

  it('tells one it is set down for the scene (a writing box closed), and moves nothing', () => {
    const w = world()
    const stage = w.mount([w.artifact('pen', { role: 'tool' })])
    stage.carried('pen', false)
    stage.carried('nobody', false)
    expect(w.one('pen').told).toEqual(['carried false'])
    stage.dispose()
  })
})

describe('a press by name, and the props it shows', () => {
  it('presses an artifact as a pointer\'s press on it would, and passes on what it asks', () => {
    const w = world()
    const stage = w.mount([w.artifact('pen', { role: 'tool' })])
    const asked: string[] = []
    stage.onAsk = (name, ask) => { asked.push(`${name} ${ask}`) }
    expect(stage.press('pen')).toBe('write')
    expect(stage.press('nobody')).toBeNull()
    expect(w.one('pen').told).toEqual(['press'])
    expect(asked).toEqual(['pen write'])
    stage.dispose()
  })

  it('shows an artifact otherwise when told, and makes a still of it as it shows now', () => {
    const w = world()
    const stage = w.mount([w.artifact('header', { role: 'header' }), w.artifact('cigar', { role: 'beside-header' })])
    stage.set('header', { title: 'Padrón 1964' })
    expect(w.one('header').told).toEqual(['set {"title":"Padrón 1964"}'])
    // What it shows changed by other means (the entry chose a cigar): the still follows that too.
    w.one('cigar').shows = { title: 'chosen', when: 7 }
    stage.debug.frame(0)
    expect(w.one('header', 2).props).toEqual({ title: 'Padrón 1964', when: 0 })
    expect(w.one('cigar', 2).props).toEqual({ title: 'chosen', when: 7 })
    expect(stage.role('header')).toBe('header')
    expect(stage.spoken('header')).toEqual({ title: 'Padrón 1964' })
    expect(stage.spoken('nobody')).toBeNull()
    stage.dispose()
  })

  it('lends a still\'s second cast the handle on show, and gives it back to the one on show after', () => {
    const w = world()
    const lend = vi.fn(() => ({ level: 2 }))
    const stage = w.mount([w.artifact('header', { role: 'header' })], { lend })
    stage.spot('header', { x: 400, y: 100, width: 320 })
    const shown = w.one('header').context.scene!
    const heard = vi.fn()
    shown.watch(heard)
    stage.debug.frame(0)
    const still = w.one('header', 2).context
    // The very handle, so whatever an artifact keeps by it is the one on show's.
    expect(still.scene).toBe(shown)
    expect(still.renderer).toBe(w.renderer)
    // What the scene lends is asked once, not again for a still.
    expect(lend).toHaveBeenCalledTimes(1)
    // After the still it speaks for the one on show: how large it is drawn,
    // who listens (the still's listeners went with it), what it was lent.
    expect(shown.pixelsPerUnit).toBeCloseTo(160)
    expect(shown.level).toBe(2)
    stage.calm = !stage.calm
    expect(heard).toHaveBeenCalledTimes(1)
    stage.dispose()
  })

  it('stands on its surface for the page\'s words while it is there, and not after', () => {
    const w = world()
    const stage = w.mount([w.artifact('header', { role: 'header' })])
    expect(stageOn(w.host)).toBe(stage)
    stage.dispose()
    expect(stageOn(w.host)).toBeNull()
  })
})

describe('brought nearer', () => {
  /** Where a placed artifact falls on the 800 by 600 surface, through the
   *  page lens, and how wide it is drawn there, in CSS pixels. */
  const falls = (placed: { x: number; y: number; z: number; scale: number }, across: number) => {
    const on = onSurface(pageLens(600), { width: 800, height: 600 }, placed)
    return { x: on.x, y: on.y, width: across * placed.scale * on.scale }
  }

  it('draws an artifact at the spot it is brought to, in front of the room, and leaves where it stands alone', () => {
    const w = world()
    const stage = w.mount([w.artifact('scroll', { role: 'surface' })])
    stage.spot('scroll', { x: 400, y: 300, width: 100 })
    stage.debug.frame(0)
    const home = w.one('scroll', 2).placed.at(-1)!
    expect(falls(home, 2).width).toBeCloseTo(100, 6)
    stage.bring('scroll', { x: 300, y: 250, width: 300 }, true)
    stage.debug.frame(0)
    const near = w.one('scroll', 3).placed.at(-1)!
    const seen = falls(near, 2)
    expect(seen.x).toBeCloseTo(300, 6)
    expect(seen.y).toBeCloseTo(250, 6)
    expect(seen.width).toBeCloseTo(300, 6)
    expect(near.z).toBeGreaterThan(0)
    // Where it stands is unchanged: a layout, a drop and a press find it there.
    expect(stage.spotOf('scroll')).toEqual({ x: 400, y: 300, width: 100 })
    stage.bring('scroll', null, true)
    stage.debug.frame(0)
    expect(w.one('scroll', 4).placed.at(-1)).toEqual(home)
    stage.bring('nobody', { x: 0, y: 0, width: 1 })
    stage.dispose()
  })

  it('comes nearer over the look\'s time for a step into depth, in its arriving ease, and goes back the same way; at once where calm', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => { frames.push(callback); return frames.length })
    const w = world()
    const stage = w.mount([w.artifact('scroll', { role: 'surface' })])
    stage.spot('scroll', { x: 400, y: 300, width: 100 })
    let clock = 0
    const run = (ms: number): void => { for (let gone = 0; gone < ms; gone += 50) { clock += 50; frames.at(-1)!(clock) } }
    const last = () => w.one('scroll').placed.at(-1)!
    run(50)
    const home = last()
    stage.bring('scroll', { x: 400, y: 300, width: 300 })
    run(150)
    const part = last()
    run(400)
    const there = last()
    expect(falls(there, 2).width).toBeCloseTo(300, 6)
    // A part of the way along that is the ease's, at a part of the time.
    const along = (part.scale - home.scale) / (there.scale - home.scale)
    expect(along).toBeCloseTo(easeAt(EASE.arrive, 0.15 / (MOTION.depth / 1000)), 9)
    expect(along).toBeGreaterThan(0.15 / (MOTION.depth / 1000))
    run(100)
    expect(last()).toEqual(there)
    // Let go, it goes back over the same time.
    stage.bring('scroll', null)
    run(150)
    expect(last().scale).toBeGreaterThan(home.scale)
    run(400)
    expect(last()).toEqual(home)
    // Calm: at once, both ways.
    stage.calm = true
    stage.bring('scroll', { x: 400, y: 300, width: 300 })
    run(50)
    expect(last()).toEqual(there)
    stage.bring('scroll', null)
    run(50)
    expect(last()).toEqual(home)
    stage.dispose()
  })
})
