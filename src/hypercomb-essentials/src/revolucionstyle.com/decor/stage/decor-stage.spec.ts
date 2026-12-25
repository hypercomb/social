// revolucionstyle.com/decor/stage/decor-stage.spec.ts
//
// THE STAGE, version 2 (CT2): what it holds of its own and what it takes
// from the setting, the one context it asks for, how it gets a lost one
// back, what it lets go, and the room in metres. The 3D library and the Pixi
// application are stood in for by the few things the stage asks of them, and
// every light, view and application made is counted. The still is held by
// decor-stage.debug.spec.ts; the bytes of a real one by the journal harness.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PIXI from 'pixi.js'
import {
  DecorStage, DecorStageRefusal, STAGE_TIERS,
  type DecorStageOpener, type DecorStageRig, type DecorStageSetting, type DecorStageSetup,
} from './decor-stage.js'
import { WORLD_PER_METRE, anchorWidth, bandLens, fromFrame, onSurface, pageLens, standingFrame } from './stage-room.js'
import { conformSetting, type DecorArtifact, type DecorInstance, type DecorPlace, type DecorScenery } from '../kit/decor.js'
import { EVENING_LOOK, TIERS } from '../look/journal-look.js'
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
  looked: unknown = null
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

  lookAt(target: unknown): void { this.looked = target }

  destroy(options?: { children?: boolean }): void {
    if (this.destroyed) return
    this.destroyed = true
    const children = [...this.children]
    for (const child of children) this.removeChild(child)
    this.parent?.removeChild(this)
    if (options?.children) for (const child of children) child.destroy(options)
  }
}

/** Every light class the 3D library has. The stage must make none of them. */
const LIGHTS = ['DirectionalLight', 'PointLight', 'SpotLight', 'AmbientLight', 'Hemisphere'] as const

function world() {
  const lights: { kind: string; options: Record<string, unknown>; node: Node }[] = []
  const views: View[] = []
  /** What the stage set on a view of its own accord. */
  const written: string[] = []
  const apps: FakeApp[] = []
  let live = 0, most = 0

  class View extends Node {
    readonly root = new Node()
    readonly camera = { fov: 0, near: 0, far: 0, position: triple(), looked: null as unknown, lookAt(target: unknown): void { this.looked = target } }
    constructor(readonly options?: Record<string, unknown>) {
      super()
      views.push(this)
    }
    set exposure(_: unknown) { written.push('exposure') }
    set environment(_: unknown) { written.push('environment') }
    set toneMapping(_: unknown) { written.push('toneMapping') }
    raycast(): null { return null }
    override destroy(options?: { children?: boolean }): void {
      if (options?.children) this.root.destroy(options)
      super.destroy()
    }
  }

  const light = (kind: string) => class extends Node {
    constructor(options: Record<string, unknown> = {}) {
      super(options as { parent?: Node })
      lights.push({ kind, options, node: this })
    }
  }
  const lib = {
    View3D: View, Container3D: Node,
    ...Object.fromEntries(LIGHTS.map(kind => [kind, light(kind)])),
  } as unknown as typeof import('@pixi/3d')

  interface FakeApp {
    readonly canvas: HTMLCanvasElement
    readonly stage: Node
    readonly renderer: { resize(width: number, height: number): void }
    renders: number
    destroyed: number
    render(): void
    destroy(): void
  }
  /** A new application: one context, counted while it is held. */
  const openApp = (): FakeApp => {
    const canvas = document.createElement('canvas')
    canvas.toDataURL = (type?: string): string => `data:${type};base64,`
    live++
    most = Math.max(most, live)
    const app: FakeApp = {
      canvas,
      stage: new Node(),
      renderer: { resize(): void { /* the surface is whatever the host is */ } },
      renders: 0,
      destroyed: 0,
      render(): void { app.renders++ },
      destroy(): void {
        app.destroyed++
        if (app.destroyed > 1) return
        live--
        canvas.remove()
      },
    }
    apps.push(app)
    return app
  }
  /** What the stage asks for when it needs another application, with how
   *  many were held at the moment it asked. */
  const heldWhenAsked: number[] = []
  let refuse: unknown = null
  const open = vi.fn<DecorStageOpener>(async () => {
    heldWhenAsked.push(live)
    if (refuse) throw refuse
    return openApp() as unknown as PIXI.Application
  })

  /** Artifacts, and every making of each. */
  const made: { name: string; making: number; node: Node; written: string[]; steps: number; disposed: boolean }[] = []
  const artifact = (name: string, options: { extent?: { x: number; y: number; z: number }; failsToLetGo?: boolean } = {}): DecorArtifact => {
    let making = 0
    return {
      name, label: name,
      make: (): DecorInstance => {
        const one = { name, making: ++making, node: new Node(), written: [] as string[], steps: 0, disposed: false }
        made.push(one)
        return {
          node: one.node as never,
          extent: options.extent ?? { x: 2, y: 1, z: 1 },
          update(): void { one.steps++ },
          write(words: string): void { one.written.push(words) },
          dispose(): void {
            one.disposed = true
            if (options.failsToLetGo) throw new Error(`${name} will not let go`)
          },
        }
      },
    }
  }

  const host = document.createElement('div')
  Object.defineProperty(host, 'clientWidth', { value: 1440 })
  Object.defineProperty(host, 'clientHeight', { value: 900 })
  document.body.appendChild(host)

  const setupOf = (over: Partial<DecorStageSetup> = {}): DecorStageSetup =>
    ({ p3d: lib, setting: eveningLounge, rig: eveningLoungeRig, ...over })
  const mount = (artifacts: readonly DecorArtifact[], over: Partial<DecorStageSetup> = {}): DecorStage =>
    new DecorStage(setupOf(over), host, openApp() as unknown as PIXI.Application, artifacts, open)

  return {
    lib, lights, views, written, apps, made, host, open, heldWhenAsked, artifact, mount, setupOf, openApp,
    refuse: (why: unknown): void => { refuse = why },
    get live(): number { return live },
    get most(): number { return most },
    canvases: (): HTMLCanvasElement[] => [...host.querySelectorAll('canvas')],
    one: (name: string, making: number) => made.find(m => m.name === name && m.making === making)!,
  }
}

// The stage asks the browser for its frames; here they are handed out by hand.
let frames = new Map<number, FrameRequestCallback>()
let nextFrame = 0
const pump = (now: number): void => {
  const due = [...frames.values()]
  frames = new Map()
  for (const run of due) run(now)
}

beforeEach(() => {
  frames = new Map()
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
})

/** A context lost (or given back) on a canvas, as the browser says it. */
const lose = (canvas: HTMLCanvasElement): Event => {
  const event = new Event('webglcontextlost', { cancelable: true })
  canvas.dispatchEvent(event)
  return event
}
const restore = (canvas: HTMLCanvasElement): void => { canvas.dispatchEvent(new Event('webglcontextrestored')) }

// ── light is the setting's ────────────────────────────────────────────

describe('the stage constructs no light', () => {
  /** A rig that makes a bare view and hangs nothing. */
  const dark: DecorStageRig = {
    canvas: () => ({ backgroundAlpha: 0 }),
    view: ({ lib }) => new lib.View3D(),
    lamps: () => undefined,
  }

  it('makes no lamp, no air, no exposure and no tone of its own: a rig that lights nothing gives a room with no light', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar'), w.artifact('scroll')], { rig: dark })
    pump(1000)
    stage.debug.frame(0.5)
    expect(w.lights).toEqual([])
    expect(w.written).toEqual([])
    // Two rooms (the one on show and the still's), each made by the rig.
    expect(w.views).toHaveLength(2)
    expect(w.views.every(view => view.options === undefined)).toBe(true)
  })

  it('lights each room with the setting\'s lamps, through its rig, and with nothing else', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    expect(w.views.map(view => view.options)).toEqual([{
      autoResize: true,
      toneMapping: 'aces',
      exposure: 1.15,
      environment: { skyColor: 0xffe2c4, groundColor: 0x2a1c14, intensity: 0.42 },
    }])
    const hung = (from: number) => w.lights.slice(from).map(({ kind, options, node }) => ({
      kind, options, at: [node.position.x, node.position.y, node.position.z], looked: node.looked,
    }))
    const today = [
      { kind: 'DirectionalLight', options: { color: 0xfff0dc, intensity: 3.1, castShadow: false, parent: w.views[0].root }, at: [-8, 14, 16], looked: { x: 0, y: 0, z: 0 } },
      { kind: 'DirectionalLight', options: { color: 0xa8c4ff, intensity: 1.5, castShadow: false, parent: w.views[0].root }, at: [10, 6, -16], looked: { x: 0, y: 0, z: 0 } },
    ]
    expect(hung(0)).toEqual(today)
    // A still's room is lit by the same rig, the same way.
    stage.debug.frame()
    expect(hung(2)).toEqual(today.map(lamp => ({ ...lamp, options: { ...lamp.options, parent: expect.any(Node) } })))
    expect(w.lights).toHaveLength(4)
  })

  it('names no light, air, exposure, tone, background or colour anywhere in its own code', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    // The look's own test for a colour literal (look/journal-look.spec.ts).
    const COLOUR = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const LIGHT = /\b(?:DirectionalLight|PointLight|SpotLight|AmbientLight|Hemisphere|ImageBasedLighting|exposure|environment|toneMapping|skyColor|groundColor|castShadow)\b|\bnew\s+[\w.]*View3D\b|\bbackground(?:Alpha)?\s*:\s*[-\d.#]/
    const sources = readdirSync(here).filter(name => name.endsWith('.ts') && !/\.(spec|test)\.ts$/.test(name))
    expect(sources).toEqual(expect.arrayContaining(['decor-stage.ts', 'stage-room.ts']))
    const code = (path: string): string =>
      readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    for (const name of sources) {
      expect(code(join(here, name)).match(LIGHT)?.[0], `${name} lights a room`).toBeUndefined()
      expect(code(join(here, name)).match(COLOUR)?.[0], `${name} holds a colour`).toBeUndefined()
    }
    // The rig does light a room, so the test above is looking.
    expect(LIGHT.test(code(join(here, '..', 'settings', 'evening-lounge', 'rig.ts')))).toBe(true)
    // And the rig names its colours by the look, never by a value.
    expect(code(join(here, '..', 'settings', 'evening-lounge', 'rig.ts')).match(COLOUR)?.[0]).toBeUndefined()
  })
})

describe('the setting', () => {
  it('is the evening lounge as the scene has always stood in it, and conforms (CT1)', () => {
    const fixtures = [
      { name: 'today', standing: { 'beside-header': 1, 'surface': 1, 'seal': 8 } },
      { name: 'everything', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 1, 'seal': 3, 'prop': 1, 'stack': 2, 'press': 1, 'frame': 1, 'shelf': 4 } },
    ]
    expect(conformSetting({ ...eveningLounge, label: 'Evening lounge' }, fixtures)).toEqual([])
    expect(eveningLounge.look).toBe(EVENING_LOOK)
    // The canvas is clear where nothing is drawn, with no colour of its own.
    expect(eveningLoungeRig.canvas({ lib: world().lib, setting: eveningLounge, look: EVENING_LOOK as never })).toEqual({ backgroundAlpha: 0 })
  })

  it('reads every colour through the room\'s look, so an override reaches the lamps and the air', () => {
    const w = world()
    const setting: DecorStageSetting = { ...eveningLounge, look: { ...EVENING_LOOK, lightKey: '#102030', lightSky: '#405060' } }
    const stage = w.mount([w.artifact('cigar')], { setting })
    expect(w.lights[0].options['color']).toBe(0x102030)
    expect((w.views[0].options?.['environment'] as { skyColor: number }).skyColor).toBe(0x405060)
    expect(stage.look.lightKey).toBe('#102030')
    expect(stage.look.inkQuiet).toBe(EVENING_LOOK.inkQuiet)
  })

  it('hangs the key, a fill where there is one, and the rim, in that order, and no air where it has none', () => {
    const w = world()
    const setting: DecorStageSetting = {
      ...eveningLounge,
      light: { ...eveningLounge.light, fill: { color: 'lightFill', intensity: 0.7, from: { x: 0.1, y: 0, z: 0.1 } }, air: undefined },
    }
    w.mount([w.artifact('cigar')], { setting })
    expect(w.lights.map(lamp => lamp.options['intensity'])).toEqual([3.1, 0.7, 1.5])
    expect(w.views[0].options).not.toHaveProperty('environment')
  })

  it('stands what the setting draws of itself in every room, steps it, and lets it go with the room', () => {
    const w = world()
    const drawn: { node: Node; steps: number; disposed: number }[] = []
    const setting: DecorStageSetting = {
      ...eveningLounge,
      make: (): DecorScenery => {
        const one = { node: new Node(), steps: 0, disposed: 0 }
        drawn.push(one)
        return { node: one.node as never, update: () => { one.steps++ }, dispose: () => { one.disposed++ } }
      },
    }
    const stage = w.mount([w.artifact('cigar')], { setting })
    expect(drawn).toHaveLength(1)
    expect(drawn[0].node.parent).toBe(w.views[0].root)
    pump(1000)
    pump(1016)
    expect(drawn[0].steps).toBe(2)
    stage.debug.frame(0.05)
    expect(drawn).toHaveLength(2)
    expect(drawn[1].steps).toBeGreaterThan(1)
    expect(drawn[1].disposed).toBe(1)
    expect(drawn[0].disposed).toBe(0)
    stage.dispose()
    expect(drawn[0].disposed).toBe(1)
  })
})

// ── tiers ─────────────────────────────────────────────────────────────

describe('quality tiers', () => {
  it('has one for each of the look\'s tiers, the top one what the stage has always drawn', () => {
    expect(Object.keys(STAGE_TIERS).sort()).toEqual([...TIERS].sort())
    expect(STAGE_TIERS.high).toEqual({ resolution: 2, antialias: true })
    expect(STAGE_TIERS.mid).toEqual({ resolution: 1.5, antialias: true })
    expect(STAGE_TIERS.low).toEqual({ resolution: 1, antialias: false })
  })

  it('says which it draws at, and how its camera stands', () => {
    const w = world()
    expect(w.mount([w.artifact('cigar')]).tier).toBe('high')
    expect(w.mount([w.artifact('cigar')], { tier: 'low', framing: 'room' })).toMatchObject({ tier: 'low', framing: 'room' })
    expect(w.mount([w.artifact('cigar')]).framing).toBe('page')
  })
})

// ── one context ───────────────────────────────────────────────────────

describe('one context', () => {
  it('asks the browser for no context to look whether it can draw: only the application it draws with', async () => {
    const w = world()
    const asked = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    const made = await DecorStage.create(w.setupOf(), w.host, [w.artifact('cigar')], w.open)
    expect(made.ok).toBe(true)
    expect(asked).not.toHaveBeenCalled()
    expect(w.open).toHaveBeenCalledTimes(1)
    expect(w.live).toBe(1)
    if (made.ok) made.stage.dispose()
    expect(w.live).toBe(0)
  })

  it('answers why not, and leaves nothing behind, when there is no WebGL 2 or no renderer', async () => {
    for (const [refusal, reason] of [
      [new DecorStageRefusal('webgl'), 'webgl'],
      [new DecorStageRefusal('renderer', new Error('no')), 'renderer'],
      [new Error('anything else'), 'renderer'],
    ] as const) {
      const w = world()
      w.refuse(refusal)
      expect(await DecorStage.create(w.setupOf(), w.host, [w.artifact('cigar')], w.open)).toEqual({ ok: false, reason })
      expect(w.canvases()).toEqual([])
      expect(w.made).toEqual([])
    }
  })

  it('lets go of the application it was given when the room cannot be made', async () => {
    const w = world()
    const broken: DecorStageRig = { ...eveningLoungeRig, lamps: () => { throw new Error('no lamps') } }
    const opened = vi.fn<DecorStageOpener>(async () => w.openApp() as unknown as PIXI.Application)
    expect(await DecorStage.create(w.setupOf({ rig: broken }), w.host, [w.artifact('cigar')], opened)).toEqual({ ok: false, reason: 'renderer' })
    expect(w.live).toBe(0)
    expect(w.canvases()).toEqual([])
  })
})

// ── a lost context ────────────────────────────────────────────────────

describe('a lost context', () => {
  it('stops drawing and asks for it back', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    pump(1000)
    const renders = w.apps[0].renders
    expect(lose(w.apps[0].canvas).defaultPrevented).toBe(true)
    pump(1016)
    pump(1033)
    expect(w.apps[0].renders).toBe(renders)
    expect(() => stage.debug.frame()).toThrow(/context is lost/)
  })

  it('makes everything again on a new surface when it is given back, as it stood', async () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar'), w.artifact('scroll')])
    stage.spot('cigar', { x: 300, y: 200, width: 180 })
    stage.stand('scroll', 'surface')
    stage.write('scroll', 'a good smoke', 'write here')
    stage.still('scroll', true)
    pump(1000)
    const first = w.apps[0]
    lose(first.canvas)
    restore(first.canvas)
    await vi.advanceTimersByTimeAsync(0)

    // The old one was let go before a new one was asked for.
    expect(w.heldWhenAsked).toEqual([0])
    expect(first.destroyed).toBe(1)
    expect(w.apps).toHaveLength(2)
    expect(w.canvases()).toEqual([w.apps[1].canvas])
    expect(w.apps[1].canvas.style.position).toBe('absolute')
    // Every artifact made again, handed its words, where it stood.
    expect(w.one('cigar', 1).disposed && w.one('scroll', 1).disposed).toBe(true)
    expect(w.one('scroll', 2).written).toEqual(['a good smoke'])
    expect(stage.names).toEqual(['cigar', 'scroll'])
    expect(stage.spotOf('cigar')).toEqual({ x: 300, y: 200, width: 180 })
    expect(stage.spotOf('scroll')).toEqual(w.mount([w.artifact('scroll')]).foresee(new Map([['scroll', { anchor: 'surface', index: 0 }]])).get('scroll'))
    // And it draws again.
    pump(2000)
    expect(w.apps[1].renders).toBe(1)
    expect(w.one('scroll', 2).steps).toBe(1)
    expect(stage.debug.frame()).toMatch(/^data:image\/png/)
  })

  it('waits a moment for it, then makes a new one anyway', async () => {
    const w = world()
    w.mount([w.artifact('cigar')])
    lose(w.apps[0].canvas)
    await vi.advanceTimersByTimeAsync(1499)
    expect(w.open).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(w.open).toHaveBeenCalledTimes(1)
    expect(w.canvases()).toEqual([w.apps[1].canvas])
  })

  it('never holds two applications at once', async () => {
    const w = world()
    w.mount([w.artifact('cigar')])
    for (let round = 0; round < 3; round++) {
      const canvas = w.apps.at(-1)!.canvas
      lose(canvas)
      restore(canvas)
      await vi.advanceTimersByTimeAsync(0)
    }
    expect(w.apps).toHaveLength(4)
    expect(w.most).toBe(1)
    expect(w.heldWhenAsked).toEqual([0, 0, 0])
  })

  it('listens on the new surface, and not on the old one', async () => {
    const w = world()
    w.mount([w.artifact('cigar')])
    const old = w.apps[0].canvas
    lose(old)
    restore(old)
    await vi.advanceTimersByTimeAsync(0)
    lose(old)
    restore(old)
    await vi.advanceTimersByTimeAsync(2000)
    expect(w.open).toHaveBeenCalledTimes(1)
    lose(w.apps[1].canvas)
    await vi.advanceTimersByTimeAsync(1500)
    expect(w.open).toHaveBeenCalledTimes(2)
  })

  it('gives up on a context lost again and again, lets go of everything, and says so', async () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    const lost = vi.fn()
    stage.onLost = lost
    for (let round = 0; round < 4; round++) {
      const canvas = w.apps.at(-1)!.canvas
      lose(canvas)
      restore(canvas)
      await vi.advanceTimersByTimeAsync(1000)
    }
    expect(w.open).toHaveBeenCalledTimes(3)
    expect(lost).toHaveBeenCalledTimes(1)
    expect(w.live).toBe(0)
    expect(w.canvases()).toEqual([])
    expect(w.made.every(one => one.disposed)).toBe(true)
    expect(() => stage.debug.frame()).toThrow(/the stage is gone/)
  })

  it('forgets a loss long past', async () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    const lost = vi.fn()
    stage.onLost = lost
    for (let round = 0; round < 6; round++) {
      const canvas = w.apps.at(-1)!.canvas
      lose(canvas)
      restore(canvas)
      await vi.advanceTimersByTimeAsync(30_000)
    }
    expect(lost).not.toHaveBeenCalled()
    expect(w.open).toHaveBeenCalledTimes(6)
  })

  it('gives up when no new one can be made', async () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    const lost = vi.fn()
    stage.onLost = lost
    w.refuse(new DecorStageRefusal('renderer'))
    lose(w.apps[0].canvas)
    await vi.advanceTimersByTimeAsync(1500)
    expect(lost).toHaveBeenCalledTimes(1)
    expect(w.live).toBe(0)
    expect(w.made.every(one => one.disposed)).toBe(true)
  })

  it('says so in the console when it gives up and nothing that made it listens, and only then', async () => {
    const warned = (): number => vi.mocked(console.warn).mock.calls.filter(call => String(call[0]).includes('onLost')).length
    const heard = world()
    heard.mount([heard.artifact('cigar')]).onLost = vi.fn()
    heard.refuse(new DecorStageRefusal('renderer'))
    lose(heard.apps[0].canvas)
    await vi.advanceTimersByTimeAsync(1500)
    expect(warned()).toBe(0)

    const unheard = world()
    unheard.mount([unheard.artifact('cigar')])
    unheard.refuse(new DecorStageRefusal('renderer'))
    lose(unheard.apps[0].canvas)
    await vi.advanceTimersByTimeAsync(1500)
    expect(warned()).toBe(1)
    expect(unheard.live).toBe(0)
  })

  it('makes nothing again for a stage let go while it waited', async () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    lose(w.apps[0].canvas)
    stage.dispose()
    await vi.advanceTimersByTimeAsync(5000)
    expect(w.open).not.toHaveBeenCalled()
    expect(w.live).toBe(0)
  })

  it('lets go of a new application that arrives after the stage was let go', async () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    let release!: () => void
    const late = new Promise<void>(resolve => { release = resolve })
    w.open.mockImplementationOnce(async () => { await late; return w.openApp() as unknown as PIXI.Application })
    lose(w.apps[0].canvas)
    restore(w.apps[0].canvas)
    await vi.advanceTimersByTimeAsync(0)
    stage.dispose()
    release()
    await vi.advanceTimersByTimeAsync(0)
    expect(w.apps).toHaveLength(2)
    expect(w.live).toBe(0)
    expect(w.canvases()).toEqual([])
  })
})

// ── letting go ────────────────────────────────────────────────────────

describe('its pace', () => {
  it('draws no more often than asked, and every frame again when asked to', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    const drawn = (from: number): number => {
      const before = w.apps[0]!.renders
      for (let n = 0; n < 60; n++) pump(from + n * 1000 / 60)
      return w.apps[0]!.renders - before
    }
    expect(drawn(1000)).toBe(60)
    stage.pace(1 / 30)
    expect(Math.abs(drawn(2000) - 30)).toBeLessThanOrEqual(1)
    stage.pace(0)
    expect(drawn(3000)).toBe(60)
  })
})

describe('how densely it draws', () => {
  it('draws at up to what it is asked while that is said, never more than the device has, and as its tier draws once it is taken back', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar')])
    const sized: unknown[][] = []
    w.apps[0]!.renderer.resize = (...how: unknown[]): void => { sized.push(how) }
    vi.stubGlobal('devicePixelRatio', 3)
    try {
      stage.sharp(3)
      expect(sized.at(-1)![2]).toBe(3)
      // The same again asks for nothing.
      const asked = sized.length
      stage.sharp(3)
      expect(sized).toHaveLength(asked)
      // More than the device has is the device's own.
      stage.sharp(8)
      expect(sized.at(-1)![2]).toBe(3)
      vi.stubGlobal('devicePixelRatio', 2)
      stage.sharp(2.5)
      expect(sized.at(-1)![2]).toBe(2)
      // Taken back: what its tier draws at (the top tier here, two), never more than the device has.
      stage.sharp(null)
      expect(sized.at(-1)![2]).toBe(2)
    } finally { vi.unstubAllGlobals() }
  })
})

describe('letting go', () => {
  it('lets go of every artifact and the application once, and hears nothing after', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar'), w.artifact('scroll')])
    const canvas = w.apps[0].canvas
    stage.dispose()
    stage.dispose()
    expect(w.made.every(one => one.disposed)).toBe(true)
    expect(w.apps[0].destroyed).toBe(1)
    expect(w.canvases()).toEqual([])
    expect(lose(canvas).defaultPrevented).toBe(false)
    expect(frames.size).toBe(0)
  })

  it('does not let an artifact that will not let go keep the rest', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar', { failsToLetGo: true }), w.artifact('scroll')])
    stage.dispose()
    expect(w.one('scroll', 1).disposed).toBe(true)
    expect(w.live).toBe(0)
  })
})

// ── the room in metres ────────────────────────────────────────────────

describe('the room in metres', () => {
  it('stands the camera to read the page as it always has', () => {
    const w = world()
    w.mount([w.artifact('cigar')])
    const camera = w.views[0].camera
    expect({ fov: camera.fov, near: camera.near, far: camera.far }).toEqual({ fov: 32, near: 1, far: 400 })
    expect([camera.position.x, camera.position.y, camera.position.z]).toEqual([0, 0, 100])
    expect(camera.looked).toEqual({ x: 0, y: 0, z: 0 })
  })

  it('stands the camera further back from a band, with everything as large', () => {
    const w = world()
    expect(w.mount([w.artifact('cigar')], { framing: 'band' }).framing).toBe('band')
    const camera = w.views[0].camera
    expect(camera.position.z).toBe(400)
    expect(camera.position.z * Math.tan((camera.fov * Math.PI) / 360)).toBeCloseTo(100 * Math.tan((32 * Math.PI) / 360), 9)
  })

  it('stands an artifact at its anchor, as large as the anchor\'s room allows', () => {
    const w = world()
    const stage = w.mount([w.artifact('scroll', { extent: { x: 1, y: 1.4, z: 0.05 } })])
    stage.stand('scroll', 'surface')
    pump(1000)
    const anchor = eveningLounge.anchors.surface
    const tilt = w.one('scroll', 1).node.parent!.parent!
    expect(tilt.position.x).toBeCloseTo(anchor.at.x * WORLD_PER_METRE, 9)
    expect(tilt.position.y).toBeCloseTo(anchor.at.y * WORLD_PER_METRE, 9)
    expect(tilt.scale.x).toBeCloseTo(anchorWidth(anchor, { x: 1, y: 1.4 }) * WORLD_PER_METRE, 9)
    // Where it falls on the page: today's page puts the scroll there too.
    const unit = pageLens(900).unit
    const spot = stage.spotOf('scroll')!
    expect(spot.x).toBeCloseTo(720 + (anchor.at.x * WORLD_PER_METRE) / unit, 6)
    expect(spot.y).toBeCloseTo(450 - (anchor.at.y * WORLD_PER_METRE) / unit, 6)
    expect(spot.x).toBeCloseTo(598.2, -1)
    expect(spot.y).toBeCloseTo(543, -1)
  })

  it('stands a row at an anchor that holds one, a step at a time', () => {
    const w = world()
    const stage = w.mount([w.artifact('a'), w.artifact('b')])
    stage.stand('a', 'seal', 0)
    stage.stand('b', 'seal', 2)
    const a = stage.spotOf('a')!, b = stage.spotOf('b')!
    expect(b.x).toBeCloseTo(a.x, 9)
    expect(b.y - a.y).toBeCloseTo((2 * -eveningLounge.anchors.seal.step!.y * WORLD_PER_METRE) / pageLens(900).unit, 6)
  })

  it('keeps an artifact where it was when asked to stand at an anchor the setting has not got, and goes back to a spot when given one', () => {
    const w = world()
    const { press: _press, ...anchors } = eveningLounge.anchors
    const stage = w.mount([w.artifact('cigar')], { setting: { ...eveningLounge, anchors: anchors as typeof eveningLounge.anchors } })
    stage.spot('cigar', { x: 10, y: 20, width: 30 })
    stage.stand('cigar', 'press')
    expect(stage.spotOf('cigar')).toEqual({ x: 10, y: 20, width: 30 })
    stage.stand('cigar', 'surface')
    stage.spot('cigar', { x: 40, y: 50, width: 60 })
    expect(stage.spotOf('cigar')).toEqual({ x: 40, y: 50, width: 60 })
    expect(stage.spotOf('nobody')).toBeNull()
  })

  it('foresees where things would fall without moving anything', () => {
    const w = world()
    const stage = w.mount([w.artifact('cigar'), w.artifact('scroll')])
    stage.spot('cigar', { x: 1, y: 2, width: 3 })
    const seen = stage.foresee(new Map([['cigar', { anchor: 'beside-header', index: 0 }], ['ghost', { anchor: 'surface', index: 0 }]]))
    expect([...seen.keys()]).toEqual(['cigar'])
    expect(stage.spotOf('cigar')).toEqual({ x: 1, y: 2, width: 3 })
  })

  it('fits the camera to the room, so whatever stands at an anchor is on the surface', () => {
    const w = world()
    const names = ['header-ish', 'cigar', 'scroll', 'tool', 'prop', 'press', 'frame']
    const stage = w.mount(names.map(name => w.artifact(name)), { framing: 'room' })
    const at = ['header', 'beside-header', 'surface', 'tool', 'prop', 'press', 'frame'] as const
    names.forEach((name, index) => stage.stand(name, at[index]))
    pump(1000)
    const camera = w.views[0].camera
    expect(camera.position.z).toBeGreaterThan(0)
    expect(camera.near).toBeCloseTo(camera.position.z / 100, 9)
    for (const name of names) {
      const spot = stage.spotOf(name)!
      expect(spot.x - spot.width / 2).toBeGreaterThanOrEqual(-1e-6)
      expect(spot.x + spot.width / 2).toBeLessThanOrEqual(1440 + 1e-6)
    }
    // The camera is fitted to the room, not to one thing: the widest thing standing
    // (the sheet, now the frame is a photo frame in the far right column) fills a good
    // part of the surface, and the camera is not pulled back past it.
    const widest = Math.max(...names.map(name => stage.spotOf(name)!.width))
    expect(widest).toBeGreaterThan(1440 * 0.25)
  })
})

// ── turned to a word ──────────────────────────────────────────────────

describe('facing a word (D-57)', () => {
  const SURFACE = { width: 1440, height: 900 }
  /** A cigar-like thing 14 wide with two places, on a band. */
  const faced = (calm = false) => {
    const w = world()
    const places: Record<string, DecorPlace> = {
      foot: { at: { x: 4, y: 0.5, z: 0.8 }, turn: { yaw: 0.3, pitch: 0.12 }, across: 4 },
      head: { at: { x: -5, y: 0, z: 0 }, turn: { yaw: -1, pitch: 0.1 }, across: 3 },
    }
    const rest = { yaw: 0.2, pitch: 0.05 }
    const plain = w.artifact('cigar', { extent: { x: 14, y: 2.4, z: 2 } })
    const cigar: DecorArtifact = { ...plain, make: (context, props) => Object.assign(plain.make(context, props), { places, rest }) }
    const stage = w.mount([cigar, w.artifact('bare')], { framing: 'band' })
    stage.calm = calm
    stage.spot('cigar', { x: 700, y: 120, width: 400 })
    stage.spot('bare', { x: 200, y: 120, width: 100 })
    let now = 0
    const run = (seconds: number): void => { for (const end = now + seconds * 1000; now < end;) pump(now += 16) }
    run(1)
    const tilt = w.one('cigar', 1).node.parent!.parent!
    const turn = w.one('cigar', 1).node.parent!
    /** Where a point of it falls on the surface, and how many pixels one of its units is there. */
    const seen = (point: DecorPlace['at']) => {
      const frame = standingFrame({ x: tilt.position.x, y: tilt.position.y, z: tilt.position.z }, tilt.scale.x, tilt.rotation.x, -turn.rotation.y)
      const { x, y, scale } = onSurface(bandLens(SURFACE.height), SURFACE, fromFrame(frame, point))
      return { x, y, pixels: tilt.scale.x * scale }
    }
    return { w, stage, places, rest, run, tilt, turn, seen }
  }
  const HALF = { x: 100, y: 200, width: 800, height: 300 }

  it('stands the word\'s place in the middle of its room, as much across as the place takes in, turned as it says', () => {
    const { stage, places, run, seen, tilt, turn } = faced()
    expect(stage.face('cigar', 'foot', HALF)).toBe(true)
    run(3)
    const at = seen(places['foot']!.at)
    expect(at.x).toBeCloseTo(500, 1)
    expect(at.y).toBeCloseTo(350, 1)
    expect(at.pixels).toBeCloseTo(800 / 4, 1)
    expect(tilt.rotation.x).toBeCloseTo(0.12, 4)
    expect(-turn.rotation.y).toBeCloseTo(0.3, 4)
    // Left out, the room is the whole surface.
    stage.face('cigar', 'head')
    run(3)
    const head = seen(places['head']!.at)
    expect([head.x, head.y]).toEqual([expect.closeTo(720, 1), expect.closeTo(450, 1)])
    expect(head.pixels).toBeCloseTo(1440 / 3, 1)
    expect(stage.spotOf('cigar')).toEqual({ x: 700, y: 120, width: 400 })
  })

  it('goes there evenly, with no jump at either end, and back to its spot and its rest', () => {
    const { stage, places, run, seen, tilt } = faced()
    const home = seen(places['foot']!.at), stood = { ...tilt.position }
    stage.face('cigar', 'foot', HALF)
    let last = home, most = 0
    const steps: number[] = []
    for (let i = 0; i < 120; i++) {
      run(0.016)
      const now = seen(places['foot']!.at)
      steps.push(now.pixels)
      most = Math.max(most, Math.hypot(now.x - last.x, now.y - last.y))
      last = now
    }
    for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeGreaterThanOrEqual(steps[i - 1]! - 1e-6)
    expect(steps[0]!).toBeLessThan(home.pixels * 1.6)
    expect(most).toBeLessThan(Math.hypot(last.x - home.x, last.y - home.y) / 4)
    expect(stage.face('cigar', null)).toBe(false)
    run(3)
    const back = seen(places['foot']!.at)
    expect([back.x, back.y, back.pixels]).toEqual([expect.closeTo(home.x, 1), expect.closeTo(home.y, 1), expect.closeTo(home.pixels, 2)])
    expect(tilt.position.x).toBeCloseTo(stood.x, 3)
    // Already home: nothing to send back.
    expect(stage.face('cigar', null)).toBe(false)
  })

  it('goes back to just how it rested, though it rests otherwise than when it was made', () => {
    const { stage, rest, run, tilt, turn } = faced(true)
    // Told more, it rests otherwise.
    Object.assign(rest, { yaw: 0.34, pitch: 0.16 })
    run(3)
    const stood = [tilt.rotation.x, -turn.rotation.y]
    expect(stood).toEqual([expect.closeTo(0.16, 5), expect.closeTo(0.34, 5)])
    stage.face('cigar', 'foot', HALF)
    run(1)
    stage.face('cigar', null)
    run(3)
    expect([tilt.rotation.x, -turn.rotation.y]).toEqual(stood.map(one => expect.closeTo(one, 5)))
  })

  it('goes on from however it stands when another word is asked for on the way', () => {
    const { stage, places, run, seen } = faced()
    stage.face('cigar', 'foot', HALF)
    run(0.15)
    const before = seen(places['head']!.at)
    stage.face('cigar', 'head', HALF)
    run(0.016)
    const after = seen(places['head']!.at)
    // One frame of the way that is left, and no more.
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(Math.hypot(500 - before.x, 350 - before.y) / 5)
    run(3)
    expect(seen(places['head']!.at).x).toBeCloseTo(500, 1)
  })

  it('is there at once where less motion is asked for', () => {
    const { stage, places, run, seen } = faced(true)
    stage.face('cigar', 'foot', HALF)
    run(0.016)
    expect(seen(places['foot']!.at).x).toBeCloseTo(500, 1)
    stage.face('cigar', null)
    run(0.016)
    expect(seen({ x: 0, y: 0, z: 0 }).x).toBeCloseTo(700, 0)
  })

  it('shows the whole of it, and says no, for a word it has no place for; does nothing for what is not there', () => {
    const { stage, run, seen, w } = faced()
    expect(stage.face('cigar', 'pairing', HALF)).toBe(false)
    run(3)
    const middle = seen({ x: 0, y: 0, z: 0 })
    expect([middle.x, middle.y]).toEqual([expect.closeTo(500, 1), expect.closeTo(350, 1)])
    expect(middle.pixels * 14).toBeCloseTo(800, 0)
    expect(stage.face('bare', 'foot', HALF)).toBe(false)
    expect(stage.face('nobody', 'foot', HALF)).toBe(false)
    // The same surface all along, and the same artifact.
    expect(w.live).toBe(1)
    expect(w.made.filter(one => one.name === 'cigar')).toHaveLength(1)
  })

  it('follows a room that changes and a place that moves while it is faced', () => {
    const { stage, places, run, seen } = faced()
    stage.face('cigar', 'foot', HALF)
    run(2)
    stage.face('cigar', 'foot', { ...HALF, y: 0 })
    places['foot'] = { ...places['foot']!, at: { x: 2, y: 0.5, z: 0.8 }, across: 5 }
    run(1)
    const at = seen(places['foot']!.at)
    expect([at.x, at.y, at.pixels]).toEqual([expect.closeTo(500, 1), expect.closeTo(150, 1), expect.closeTo(160, 1)])
  })

  // A frame whose room is another shape than the places were written for
  // hands over a place of its own (the journal screen's viewport, D-59).
  const LOW = { x: 0, y: 0, width: 390, height: 152 }

  it('is turned to a place handed over instead of its own for the word, by the same move', () => {
    const { stage, places, run, seen, tilt, turn, w } = faced()
    const mine: DecorPlace = { at: { x: 4, y: 0, z: 0 }, turn: { yaw: 2.6, pitch: 0.1 }, across: 13 }
    expect(stage.face('cigar', 'foot', LOW, mine)).toBe(true)
    run(3)
    const at = seen(mine.at)
    expect([at.x, at.y]).toEqual([expect.closeTo(195, 1), expect.closeTo(76, 1)])
    expect(at.pixels).toBeCloseTo(390 / 13, 2)
    expect(tilt.rotation.x).toBeCloseTo(0.1, 4)
    expect(-turn.rotation.y).toBeCloseTo(2.6, 4)
    // Its own place for the word is not what it is drawn by: that asks for 4 across, not 13.
    expect(seen(places['foot']!.at).pixels).toBeLessThan(390 / 12)
    // A word it has no place for is a place all the same when one is handed over.
    expect(stage.face('cigar', 'whole', LOW, { ...mine, at: { x: 0, y: 0, z: 0 } })).toBe(true)
    run(3)
    expect(seen({ x: 0, y: 0, z: 0 }).x).toBeCloseTo(195, 1)
    // The same surface and the same artifact all along.
    expect(w.live).toBe(1)
    expect(w.made.filter(one => one.name === 'cigar')).toHaveLength(1)
  })

  it('follows a handed place that changes under the same word, and goes back to its own when none is handed', () => {
    const { stage, places, run, seen } = faced()
    const mine: DecorPlace = { at: { x: 1, y: 0, z: 0 }, turn: { yaw: 0.3, pitch: 0.12 }, across: 10 }
    stage.face('cigar', 'foot', LOW, mine)
    run(2)
    stage.face('cigar', 'foot', LOW, { ...mine, at: { x: -2, y: 0, z: 0 }, across: 6.5, turn: { yaw: 0.5, pitch: 0.12 } })
    run(2)
    const moved = seen({ x: -2, y: 0, z: 0 })
    expect([moved.x, moved.y, moved.pixels]).toEqual([expect.closeTo(195, 1), expect.closeTo(76, 1), expect.closeTo(60, 1)])
    stage.face('cigar', 'foot', LOW)
    run(2)
    const own = seen(places['foot']!.at)
    expect([own.x, own.pixels]).toEqual([expect.closeTo(195, 1), expect.closeTo(390 / 4, 1)])
  })

  it('is there at once when asked to be, and back at once the same way', () => {
    const { stage, run, seen } = faced()
    const mine: DecorPlace = { at: { x: 0, y: 0, z: 0 }, turn: { yaw: 0.2, pitch: 0.05 }, across: 13 }
    stage.face('cigar', 'whole', LOW, mine, true)
    run(0.016)
    const there = seen(mine.at)
    expect([there.x, there.y, there.pixels]).toEqual([expect.closeTo(195, 1), expect.closeTo(76, 1), expect.closeTo(30, 1)])
    // On its way to another word, the same word asked for at once ends the way.
    stage.face('cigar', 'foot', LOW, { ...mine, at: { x: 4, y: 0, z: 0 }, across: 5 })
    run(0.016)
    stage.face('cigar', 'foot', LOW, { ...mine, at: { x: 4, y: 0, z: 0 }, across: 5 }, true)
    run(0.016)
    expect(seen({ x: 4, y: 0, z: 0 }).pixels).toBeCloseTo(78, 1)
    stage.face('cigar', null, undefined, null, true)
    run(0.016)
    expect(seen({ x: 0, y: 0, z: 0 }).x).toBeCloseTo(700, 0)
  })

  it('says how an artifact lies: its room, its rest, its places, and its own measure where it tells one', () => {
    const { stage, places } = faced()
    const lies = stage.lies('cigar')!
    expect(lies.extent).toEqual({ x: 14, y: 2.4, z: 2 })
    expect(lies.rest).toEqual({ yaw: 0.2, pitch: 0.05 })
    expect(lies.places).toBe(places)
    expect(lies.measure).toBeUndefined()
    // One whose instance tells its measure has it passed on as it is, read each time.
    const w = world()
    const plain = w.artifact('long', { extent: { x: 14, y: 2.4, z: 2 } })
    const measure = { head: -7, end: 7 }
    const told = w.mount([{ ...plain, make: (context, props) => Object.defineProperty(plain.make(context, props), 'measure', { get: () => ({ ...measure }) }) }], { framing: 'band' })
    expect(told.lies('long')!.measure).toEqual({ head: -7, end: 7 })
    measure.end = 5
    expect(told.lies('long')!.measure).toEqual({ head: -7, end: 5 })
    // One that says nothing of itself faces the front and offers no place.
    expect(stage.lies('bare')).toMatchObject({ rest: { yaw: 0, pitch: 0 }, places: {} })
    expect(stage.lies('nobody')).toBeNull()
  })
})
