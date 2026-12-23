// revolucionstyle.com/decor/kit/still.spec.ts
//
// A still for the wall (still.ts), as far as it can be held to its word
// without a GPU: when it is taken, how each part sits and what it is lent,
// where each part stands on the card, that nothing drawn is cut by the
// card's edge, that the setting's ground is in it, that it is signed by its
// bytes and kept by that signature, that everything it made is let go
// whatever fails, that it waits for the fonts and for an open scene, that
// stills are taken one at a time, and that the parts of an entry are what
// the scene's own trait rule stands for each word. The 3D library and the
// Pixi application are stood in for by the few things the stage asks of them
// (as in stage/decor-stage.debug.spec.ts); the "PNG" the canvas gives back is
// a real PNG head (signature and IHDR: the card's size) followed by a note of
// what stood in view when it was drawn.
//
// That a real still is a real picture, and the same bytes twice, needs a real
// renderer: it is proven in a browser (W2-15's own stills), not here.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PIXI from 'pixi.js'
import { SignatureService } from '@hypercomb/core'
import { DecorStage, DecorStageRefusal, type DecorSpot, type DecorStageOpener, type DecorStageSetup } from '../stage/decor-stage.js'
import { eveningLounge, eveningLoungeRig } from '../settings/evening-lounge/rig.js'
import { EVENING_LOOK, LOOK, lookWith, toNumber } from '../look/journal-look.js'
import { DECOR_CONTRACT_VERSION, type DecorArtifact, type DecorContext, type DecorInstance, type DecorRole } from './decor.js'
import type { TraitResolveServices } from './trait-code/trait-code.js'
import {
  STILL_CARD, STILL_LATEST, STILL_REFITS, STILL_SHRINK, holdStills, keepStill, pngBytes, posed, stillAt, stillCardSpots, stillCuts, stillRefit,
  stillGround, stillParts, stillScene, stillsHeld, takeStill,
  type StillCardShape, type StillPart, type StillRaster, type WallStill,
} from './still.js'

// ── stand-ins ─────────────────────────────────────────────────────────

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
  lookAt(): void { /* aimed; nothing reads it */ }
  destroy(options?: { children?: boolean }): void {
    if (this.destroyed) return
    this.destroyed = true
    const children = [...this.children]
    for (const child of children) this.removeChild(child)
    this.parent?.removeChild(this)
    if (options?.children) for (const child of children) child.destroy(options)
  }
}

const HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** A PNG's head (its signature and IHDR: width, height) and a note after it. */
function png(width: number, height: number, note: string): string {
  const body = new TextEncoder().encode(note)
  const bytes = new Uint8Array(24 + body.length)
  bytes.set(HEAD)
  const view = new DataView(bytes.buffer)
  view.setUint32(8, 13)
  bytes.set([...'IHDR'].map(c => c.charCodeAt(0)), 12)
  view.setUint32(16, width)
  view.setUint32(20, height)
  bytes.set(body, 24)
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return `data:image/png;base64,${btoa(text)}`
}

/** The note a still carries, read back out of its bytes. */
const noteOf = (still: WallStill): Drawn => JSON.parse(new TextDecoder().decode(still.bytes.slice(24))) as Drawn

type Drawn = { name: string; time: number | null; words: string | null; x: number; y: number; size: number; yaw: number; pitch: number }[]

interface Made {
  readonly name: string
  readonly node: Node
  readonly props: unknown
  readonly context: DecorContext
  time: number | null
  words: string | null
  disposed: boolean
}

type Own = Partial<Pick<DecorArtifact, 'role' | 'still' | 'schema' | 'aspect'>> & {
  failsToMake?: boolean
  frozen?: boolean
  failsToWrite?: boolean
  extent?: { x: number; y: number; z: number }
}

function world() {
  const made: Made[] = []
  const apps: { destroyed: boolean; canvas: HTMLCanvasElement; options: Record<string, unknown>; frames: number }[] = []
  let picture: ((drawn: Drawn, width: number, height: number) => string) | null = null

  class Room extends Node {
    readonly root = new Node()
    readonly camera = { fov: 0, near: 0, far: 0, position: triple(), lookAt(): void { /* aimed */ } }
    raycast(): null { return null }
    override destroy(options?: { children?: boolean }): void {
      if (options?.children) this.root.destroy(options)
      super.destroy()
    }
  }
  const lib = { View3D: Room, Container3D: Node, DirectionalLight: Node } as unknown as typeof import('@pixi/3d')

  /** Makes the stage's application, as `openStageApplication` would: the
   *  options it hands Pixi are the rig's canvas, read here. */
  const open = vi.fn<DecorStageOpener>(async (host, setup, look) => {
    const stage = new Node()
    const canvas = document.createElement('canvas')
    const record = { destroyed: false, canvas, options: { ...setup.rig.canvas({ lib: setup.p3d, setting: setup.setting, look }) }, frames: 0 }
    apps.push(record)
    const note = (): Drawn => stage.children
      .filter((room): room is Room => room instanceof Room && room.visible)
      .flatMap(room => made
        .filter(one => one.node.parent?.parent?.parent === room.root)
        .map(one => {
          const turn = one.node.parent!, tilt = turn.parent!
          return {
            name: one.name, time: one.time, words: one.words,
            x: tilt.position.x, y: tilt.position.y, size: tilt.scale.x, yaw: -turn.rotation.y, pitch: tilt.rotation.x,
          }
        }))
    let last: Drawn = []
    canvas.toDataURL = (): string => {
      record.frames++
      return (picture ?? ((drawn, w, h) => png(w, h, JSON.stringify(drawn))))(last, host.clientWidth, host.clientHeight)
    }
    return {
      canvas, stage,
      renderer: { resize(): void { /* the surface is the host */ } },
      render: (): void => { last = note() },
      destroy(): void { record.destroyed = true },
    } as unknown as PIXI.Application
  })

  const artifact = (name: string, own: Own = {}): DecorArtifact => ({
    name, label: name,
    role: own.role ?? 'prop',
    ...(own.still ? { still: own.still } : {}),
    ...(own.schema ? { schema: own.schema } : {}),
    ...(own.aspect ? { aspect: own.aspect } : {}),
    make: (context, props): DecorInstance => {
      if (own.failsToMake) throw new Error(`${name} will not be made`)
      const one: Made = { name, node: new Node(), props, context, time: null, words: null, disposed: false }
      made.push(one)
      const instance: DecorInstance = {
        node: one.node as never,
        extent: own.extent ?? { x: 2, y: 1, z: 1 },
        rest: { yaw: 0.5, pitch: 0.2, sway: 0.4 },
        update(_seconds: number, time: number): void { one.time = time },
        write(words: string): void {
          if (own.failsToWrite) throw new Error(`${name} will not be written on`)
          one.words = words
        },
        dispose(): void { one.disposed = true; one.node.destroy({ children: true }) },
      }
      return own.frozen ? Object.freeze(instance) : instance
    },
  })

  const setup = (over: Partial<DecorStageSetup> = {}): DecorStageSetup =>
    ({ p3d: lib, setting: eveningLounge, rig: eveningLoungeRig, ...over })

  return {
    made, apps, open, artifact, setup,
    /** What the canvas gives back, from now on. */
    paints(with_: (drawn: Drawn, width: number, height: number) => string): void { picture = with_ },
  }
}

/** The SHA-256 of bytes, as hex. */
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

const taken = async (result: Awaited<ReturnType<typeof takeStill>>): Promise<WallStill> => {
  if (!result.ok) throw new Error(`no still: ${result.reason}`)
  return result.still
}

const later = (ms = 20): Promise<void> => new Promise(done => setTimeout(done, ms))

/** A picture of `width` by `height` in one ground, with a box drawn on it. */
function raster(width: number, height: number, box?: { left: number; top: number; right: number; bottom: number }): StillRaster {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      const inside = !!box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
      data[at] = inside ? 40 : 245
      data[at + 1] = inside ? 30 : 240
      data[at + 2] = inside ? 20 : 228
      data[at + 3] = 255
    }
  }
  return { width, height, data }
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (): number => 1)
  vi.stubGlobal('cancelAnimationFrame', (): void => { /* nothing runs */ })
  // jsdom lays nothing out: a surface is as wide as its style says.
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get(this: HTMLElement) { return parseFloat(this.style.width) || 0 } })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get(this: HTMLElement) { return parseFloat(this.style.height) || 0 } })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth
  delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight
  delete (document as { fonts?: unknown }).fonts
  document.body.innerHTML = ''
})

// ── when ──────────────────────────────────────────────────────────────

describe('the moment a still is taken at', () => {
  const w = world()
  it('is the latest any part states, so every one has settled', () => {
    expect(stillAt([{ artifact: w.artifact('a', { still: { at: 1.5 } }) }, { artifact: w.artifact('b', { still: { at: 4 } }) }])).toBe(4)
  })
  it('is the first frame when none states one, or what is stated is no time', () => {
    expect(stillAt([])).toBe(0)
    expect(stillAt([{ artifact: w.artifact('a') }, { artifact: w.artifact('b', { still: { at: Number.NaN } }) }])).toBe(0)
  })
  it('is never later than the latest a still is taken at', () => {
    expect(stillAt([{ artifact: w.artifact('a', { still: { at: 1e6 } }) }])).toBe(STILL_LATEST)
  })
})

// ── how a part sits ───────────────────────────────────────────────────

describe('a part, posed', () => {
  const schema = { ink: { kind: 'choice', options: ['black', 'red'], default: 'black' }, size: { kind: 'number', min: 1, max: 9, default: 3 } } as const

  it('is made with its props as the schema takes them, the rest its defaults', () => {
    const w = world()
    posed({ artifact: w.artifact('pen', { schema }), props: { ink: 'red', size: 99, script: 'x' } }).make({} as never)
    expect(w.made[0]!.props).toEqual({ ink: 'red', size: 3 })
  })

  it('rests at the turn its still states, without its sway', () => {
    const w = world()
    const made = posed({ artifact: w.artifact('pen', { still: { at: 0, yaw: -0.3 } }) }).make({} as never)
    expect(made.rest).toEqual({ yaw: -0.3, pitch: 0.2, sway: 0 })
  })

  it('rests as it rests where its still states no turn', () => {
    const w = world()
    expect(posed({ artifact: w.artifact('pen', { still: { at: 2 } }) }).make({} as never).rest).toEqual({ yaw: 0.5, pitch: 0.2, sway: 0.4 })
  })

  it('is the artifact itself in everything else, private fields and all', () => {
    class Own implements DecorInstance {
      readonly #node = new Node()
      readonly extent = { x: 1, y: 1, z: 1 }
      readonly rest = { yaw: 0, pitch: 0, sway: 1 }
      #steps = 0
      get node() { return this.#node as never }
      get steps(): number { return this.#steps }
      update(): void { this.#steps++ }
      dispose(): void { this.#node.destroy() }
    }
    const own = new Own()
    const made = posed({ artifact: { name: 'own', label: 'own', role: 'prop', still: { at: 0, pitch: 0.1 }, make: () => own } }).make({} as never)
    made.update(0, 0)
    made.update(0, 0)
    expect((made as unknown as Own).steps).toBe(2)
    expect(made.node).toBe(own.node)
    expect(made.update).toBe(made.update)
    expect(made instanceof Own).toBe(true)
    expect(made.rest).toEqual({ yaw: 0, pitch: 0.1, sway: 0 })
  })

  it('reads a frozen instance as it is, turned as its still says', () => {
    const w = world()
    const made = posed({ artifact: w.artifact('pen', { still: { at: 0, yaw: 0.2 }, frozen: true }) }).make({} as never)
    expect(made.rest).toEqual({ yaw: 0.2, pitch: 0.2, sway: 0 })
    expect(made.extent).toEqual({ x: 2, y: 1, z: 1 })
    expect(() => made.update(0, 1)).not.toThrow()
    expect('write' in made).toBe(true)
  })

  it('keeps the role it is read as: one written before roles, with an aspect, is a seal', () => {
    const w = world()
    const old = { name: 'burn', label: 'burn', aspect: { part: 'Burn', choices: () => [] }, make: w.artifact('burn').make }
    expect(posed({ artifact: old }).role).toBe<DecorRole>('seal')
  })

  it('is made with the scene it is lent, beside what the frame lends', () => {
    const w = world()
    const scene = stillScene({ name: 'pen', role: 'tool' }, { look: LOOK, tier: 'mid' })
    posed({ artifact: w.artifact('pen', { role: 'tool' }) }, scene).make({ p3d: 'lent' } as never)
    expect(w.made[0]!.context).toMatchObject({ p3d: 'lent', scene })
  })
})

// ── what a still lends ────────────────────────────────────────────────

describe('the handle a still lends a part', () => {
  it('says the contract, the word, its role\'s place, the room\'s look and quality, and calm', () => {
    const look = lookWith(eveningLounge.look)
    const scene = stillScene({ name: 'burn', role: 'seal' }, { look, tier: 'low' })
    expect(scene).toMatchObject({ version: DECOR_CONTRACT_VERSION, word: 'burn', anchor: 'seal', level: 0, tier: 'low', calm: true })
    expect(scene.look).toBe(look)
    expect(scene.look.inkLoud).toBe(EVENING_LOOK.inkLoud)
    expect(stillScene({ name: 'burn', role: 'seal' }, { look, tier: 'low', calm: false }).calm).toBe(false)
  })

  it('reads the entry it is handed, and writes nothing into it', () => {
    const read = vi.fn((word: string) => word === 'cigar' ? ['a'.repeat(64)] : [])
    const scene = stillScene({ name: 'cigar', role: 'beside-header' }, { look: LOOK, tier: 'high', draft: { read } })
    expect(scene.draft.read('cigar')).toEqual(['a'.repeat(64)])
    scene.draft.add('cigar', 'x')
    scene.draft.set('cigar', ['y'])
    expect(scene.draft.read('cigar')).toEqual(['a'.repeat(64)])
    expect(stillScene({ name: 'x' }, { look: LOOK, tier: 'high', draft: { read: () => { throw new Error('gone') } } }).draft.read('x')).toEqual([])
    expect(stillScene({ name: 'x' }, { look: LOOK, tier: 'high' }).draft.read('x')).toEqual([])
  })

  it('asks, holds, steps in and keeps nothing, and says the key where the hive has no word', () => {
    const scene = stillScene({ name: 'pen', role: 'tool' }, { look: LOOK, tier: 'high' })
    expect(scene.enter()).toBe(false)
    expect(() => { scene.ask('write'); scene.hold(true); scene.back(); scene.keep({ ink: 'red' }) }).not.toThrow()
    expect(typeof scene.watch(() => undefined)).toBe('function')
    expect(scene.t('journal.nothing-here')).toBe('journal.nothing-here')
  })

  it('reads a signature from the hive\'s store, and nothing that is not one', async () => {
    const scene = stillScene({ name: 'cigar' }, { look: LOOK, tier: 'high' })
    expect(await scene.resource('a'.repeat(64))).toBeNull()
    const blob = new Blob(['record'])
    const getResource = vi.fn(async () => blob)
    vi.stubGlobal('ioc', { get: (key: string) => key === '@hypercomb.social/Store' ? { getResource } : undefined })
    expect(await scene.resource('a'.repeat(64))).toBe(blob)
    expect(await scene.resource('not a signature')).toBeNull()
    expect(getResource).toHaveBeenCalledTimes(1)
    getResource.mockRejectedValueOnce(new Error('cold'))
    expect(await scene.resource('b'.repeat(64))).toBeNull()
  })
})

// ── one taken ─────────────────────────────────────────────────────────

describe('a still of one artifact', () => {
  it('is a PNG the size of the card, signed by its own bytes', async () => {
    const w = world()
    const still = await taken(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open }))
    expect([still.width, still.height]).toEqual([STILL_CARD.width, STILL_CARD.height])
    expect(still.signature).toBe(await sha(still.bytes))
    expect(still.signature).toMatch(/^[0-9a-f]{64}$/)
  })

  it('takes the whole card, straight on, whatever framing the room asks for', async () => {
    const w = world()
    const still = await taken(await takeStill(w.setup({ framing: 'room' }), [{ artifact: w.artifact('cigar') }], { open: w.open, width: 300, height: 200 }))
    expect(w.open.mock.calls[0]![1].framing).toBe('page')
    const [drawn] = noteOf(still)
    expect(drawn!.x).toBeCloseTo(0, 6)
    expect(drawn!.y).toBeCloseTo(0, 6)
    expect([still.width, still.height]).toEqual([300, 200])
    expect(still.spots['cigar']).toEqual({ x: 150, y: 100, width: 240 })
  })

  it('is taken at the moment its artifact states, turned as its still says, with its words', async () => {
    const w = world()
    const still = await taken(await takeStill(w.setup(), [{ artifact: w.artifact('sheet', { still: { at: 1.25, yaw: 0, pitch: 0 } }), words: 'A long, even burn.' }], { open: w.open }))
    const [drawn] = noteOf(still)
    expect(drawn).toMatchObject({ name: 'sheet', time: 1.25, words: 'A long, even burn.', yaw: 0, pitch: 0 })
  })

  it('is taken of a frozen instance that states a turn, at that turn', async () => {
    const w = world()
    const still = await taken(await takeStill(w.setup(), [{ artifact: w.artifact('pen', { still: { at: 0, yaw: 0.2 }, frozen: true }) }], { open: w.open }))
    expect(noteOf(still)[0]!.yaw).toBeCloseTo(0.2, 9)
  })

  it('is taken at the moment asked for, never later than the latest', async () => {
    const w = world()
    const one = await taken(await takeStill(w.setup(), [{ artifact: w.artifact('cigar', { still: { at: 4 } }) }], { open: w.open, at: 0.5 }))
    expect([one.at, noteOf(one)[0]!.time]).toEqual([0.5, 0.5])
    const far = await taken(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open, at: 99 }))
    expect(far.at).toBe(STILL_LATEST)
  })

  it('is the same picture, and the same signature, when taken again', async () => {
    const w = world()
    const part: StillPart = { artifact: w.artifact('cigar', { still: { at: 2 } }) }
    const first = await taken(await takeStill(w.setup(), [part], { open: w.open }))
    const again = await taken(await takeStill(w.setup(), [part], { open: w.open }))
    expect(again.signature).toBe(first.signature)
  })

  it('lends each part the setting\'s look, so a dark room is written in its own ink', async () => {
    const w = world()
    await taken(await takeStill(w.setup({ tier: 'mid' }), [{ artifact: w.artifact('header', { role: 'header' }) }], { open: w.open }))
    const scene = w.made[0]!.context.scene!
    expect(scene.look).toEqual(lookWith(eveningLounge.look))
    expect(scene.look.inkLoud).toBe(EVENING_LOOK.inkLoud)
    expect(scene).toMatchObject({ word: 'header', anchor: 'header', tier: 'mid', calm: true })
    expect(w.made.every(one => !!one.context.scene && !!one.context.p3d)).toBe(true)
  })

  it('draws none of the room\'s furniture', async () => {
    const w = world()
    const furniture = vi.fn(() => ({ node: new Node() as never, dispose: (): void => undefined }))
    await taken(await takeStill(w.setup({ setting: { ...eveningLounge, make: furniture } }), [{ artifact: w.artifact('cigar') }], { open: w.open }))
    expect(furniture).not.toHaveBeenCalled()
    expect(w.open.mock.calls[0]![1].setting.make).toBeUndefined()
  })

  it('lets go of everything it made: every artifact, the application, the surface', async () => {
    const w = world()
    const before = document.body.children.length
    await taken(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }, { artifact: w.artifact('sheet', { role: 'surface' }) }], { open: w.open }))
    expect(w.made.length).toBeGreaterThan(0)
    expect(w.made.every(one => one.disposed)).toBe(true)
    expect(w.apps.map(app => app.destroyed)).toEqual([true])
    expect(w.apps[0]!.canvas.isConnected).toBe(false)
    expect(document.body.children.length).toBe(before)
  })
})

// ── the ground ────────────────────────────────────────────────────────

describe('the ground of a still', () => {
  it('is the setting\'s ground, read through the room\'s look, and covers the card', async () => {
    const w = world()
    await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open })
    expect(lookWith(eveningLounge.look).ground).toBe(EVENING_LOOK.ground)
    expect(EVENING_LOOK.ground).not.toBe(LOOK.ground)
    expect(w.apps[0]!.options).toEqual({ backgroundAlpha: 1, background: toNumber(lookWith(eveningLounge.look)[eveningLounge.ground.color]) })
  })

  it('is left clear, as the room\'s own canvas is, when asked', async () => {
    const w = world()
    await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open, ground: false })
    expect(w.apps[0]!.options).toEqual({ backgroundAlpha: 0 })
  })

  it('is the only thing changed of the rig: the light is the setting\'s own', async () => {
    const w = world()
    const lamps = vi.spyOn(eveningLoungeRig, 'lamps')
    const view = vi.spyOn(eveningLoungeRig, 'view')
    await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open })
    expect(view).toHaveBeenCalled()
    expect(lamps).toHaveBeenCalled()
  })
})

// ── the card ──────────────────────────────────────────────────────────

describe('the card an entry is laid out on', () => {
  const card = { width: 480, height: 600 }
  const shapes: StillCardShape[] = [
    { name: 'header', role: 'header', shape: { x: 4.4, y: 1 } },
    { name: 'cigar', role: 'beside-header', shape: { x: 2, y: 1 } },
    { name: 'sheet', role: 'surface', shape: { x: 1, y: 1 } },
    { name: 'burn', role: 'seal', shape: { x: 1, y: 1 } },
    { name: 'draw', role: 'seal', shape: { x: 1, y: 1 } },
    { name: 'pen', role: 'tool', shape: { x: 1.4, y: 1 } },
  ]
  const tall = (name: string, spot: DecorSpot): number => {
    const { x, y } = shapes.find(one => one.name === name)!.shape
    return spot.width * (y / x)
  }

  it('gives a lone part the whole card, in its middle', () => {
    expect(stillCardSpots([shapes[0]!], card).get('header')).toEqual({ x: 240, y: 300, width: 384 })
    expect(stillCardSpots([shapes[2]!], card).get('sheet')).toEqual({ x: 240, y: 300, width: 384 })
    expect(stillCardSpots([], card).size).toBe(0)
  })

  it('puts the header across the top, the cigar under it on the left, the sheet in the middle and the rest in a row at the foot', () => {
    const spots = stillCardSpots(shapes, card)
    const [header, cigar, sheet, burn, draw, pen] = ['header', 'cigar', 'sheet', 'burn', 'draw', 'pen'].map(name => spots.get(name)!)
    // The header is most of the card wide, so its title reads on the wall.
    expect(header!.width).toBeGreaterThanOrEqual(0.85 * card.width - 1)
    expect(header!.x).toBe(240)
    expect(cigar!.x).toBeLessThan(card.width / 2)
    expect(header!.y + tall('header', header!) / 2).toBeLessThanOrEqual(cigar!.y - tall('cigar', cigar!) / 2)
    expect(cigar!.y + tall('cigar', cigar!) / 2).toBeLessThanOrEqual(sheet!.y - tall('sheet', sheet!) / 2)
    for (const token of [burn!, draw!, pen!]) {
      expect(token.y).toBeCloseTo(burn!.y, 9)
      expect(token.y).toBeGreaterThan(sheet!.y + tall('sheet', sheet!) / 2)
    }
    expect(burn!.x).toBeLessThan(draw!.x)
    expect(draw!.x).toBeLessThan(pen!.x)
    // Each seal is a token a wall can see, not a speck in a box.
    expect(burn!.width).toBeGreaterThanOrEqual(0.09 * card.height)
    // Everything is on the card.
    for (const [name, spot] of spots) {
      expect(spot.x - spot.width / 2, name).toBeGreaterThanOrEqual(0)
      expect(spot.x + spot.width / 2, name).toBeLessThanOrEqual(card.width)
      expect(spot.y - tall(name, spot) / 2, name).toBeGreaterThanOrEqual(0)
      expect(spot.y + tall(name, spot) / 2, name).toBeLessThanOrEqual(card.height)
    }
  })

  it('stands nothing at an anchor, and reads the page, however the setup is framed', async () => {
    for (const framing of [undefined, 'page', 'room'] as const) {
      const w = world()
      const stood = vi.spyOn(DecorStage.prototype, 'stand')
      const spotted = vi.spyOn(DecorStage.prototype, 'spot')
      const still = await taken(await takeStill(w.setup(framing ? { framing } : {}), [
        { artifact: w.artifact('header', { role: 'header' }) },
        { artifact: w.artifact('sheet', { role: 'surface' }), words: 'Cedar, then cream.' },
      ], { open: w.open }))
      expect(stood).not.toHaveBeenCalled()
      expect(w.open.mock.calls[0]![1].framing).toBe('page')
      expect(spotted.mock.calls.map(([name]) => name).sort()).toEqual(['header', 'sheet'])
      expect(Object.keys(still.spots).sort()).toEqual(['header', 'sheet'])
      expect(still.spots['header']!.y).toBeLessThan(still.spots['sheet']!.y)
      vi.restoreAllMocks()
    }
  })

  it('stands a part where it is told to, before the card\'s own layout', async () => {
    const w = world()
    const spot = { x: 100, y: 120, width: 90 }
    const still = await taken(await takeStill(w.setup(), [
      { artifact: w.artifact('header', { role: 'header' }), spot },
      { artifact: w.artifact('sheet', { role: 'surface' }) },
    ], { open: w.open }))
    expect(still.spots['header']).toEqual(spot)
  })

  it('has a word given twice in it once, as it was first given', async () => {
    const w = world()
    const still = await taken(await takeStill(w.setup(), [
      { artifact: w.artifact('sheet', { role: 'surface' }), words: 'first' },
      { artifact: w.artifact('sheet', { role: 'surface' }), words: 'second' },
      { artifact: w.artifact('cigar') },
    ], { open: w.open }))
    expect(noteOf(still).map(drawn => [drawn.name, drawn.words])).toEqual([['sheet', 'first'], ['cigar', null]])
  })
})

// ── nothing cut by the edge ───────────────────────────────────────────

describe('what is drawn, and the card\'s edge', () => {
  const card = { width: 480, height: 600 }

  it('reads the ground off the border, and where along each edge something drawn is cut', () => {
    const right = raster(20, 10, { left: 12, top: 2, right: 19, bottom: 6 })
    expect(stillGround(right)).toEqual([245, 240, 228, 255])
    expect(stillCuts(right)).toEqual({ right: { from: 2, to: 6 } })
    expect(stillCuts(raster(20, 10, { left: 0, top: 0, right: 4, bottom: 3 }))).toEqual({ left: { from: 0, to: 3 }, top: { from: 0, to: 4 } })
    expect(stillCuts(raster(20, 10, { left: 3, top: 2, right: 8, bottom: 6 }))).toBeNull()
    expect(stillCuts(raster(20, 10))).toBeNull()
  })

  it('draws the part a cut comes from smaller, its far side kept at the margin, and leaves the rest', () => {
    const shapes = new Map([['header', { x: 2, y: 1 }], ['cigar', { x: 2, y: 1 }]])
    const spots = new Map([['header', { x: 240, y: 100, width: 300 }], ['cigar', { x: 240, y: 300, width: 384 }]])
    const again = stillRefit(spots, shapes, { right: { from: 280, to: 320 } }, card, card)
    expect(again.get('header')).toBe(spots.get('header'))
    const cigar = again.get('cigar')!
    expect(cigar.width).toBeCloseTo(384 * STILL_SHRINK, 9)
    expect(cigar.x - cigar.width / 2).toBeCloseTo(card.width * 0.05, 9)
    expect(cigar.y).toBe(300)
    // A picture twice the card's size says the same in its own pixels.
    expect(stillRefit(spots, shapes, { right: { from: 560, to: 640 } }, { width: 960, height: 1200 }, card).get('cigar')).toEqual(cigar)
    // Cut on both sides, it shrinks about its middle.
    const both = stillRefit(spots, shapes, { left: { from: 280, to: 320 }, right: { from: 280, to: 320 } }, card, card).get('cigar')!
    expect([both.x, both.y]).toEqual([240, 300])
    // A part the caller placed is drawn as asked.
    expect(stillRefit(spots, shapes, { right: { from: 280, to: 320 } }, card, card, new Set(['cigar'])).get('cigar')).toBe(spots.get('cigar'))
  })

  it('draws a cut part smaller and takes the frame again, until nothing is cut', async () => {
    const w = world()
    const W = STILL_CARD.width, H = STILL_CARD.height
    const pictures = [
      raster(W, H, { left: 60, top: 250, right: W - 1, bottom: 350 }), // as laid out: the smoke runs off the right
      raster(W, H, { left: 24, top: 260, right: 455, bottom: 340 }), // smaller: nothing is cut
    ]
    const read = vi.fn(async () => pictures.shift() ?? null)
    const spotted = vi.spyOn(DecorStage.prototype, 'spot')
    const still = await taken(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open, read }))
    expect(w.apps[0]!.frames).toBe(2)
    const first = spotted.mock.calls[0]![1]
    const last = still.spots['cigar']!
    expect(last.width).toBeCloseTo(first.width * STILL_SHRINK, 9)
    expect(last.x - last.width / 2).toBeCloseTo(W * 0.05, 9)
    expect(last).toEqual(spotted.mock.calls.at(-1)![1])
  })

  it('takes one frame when nothing is cut, or the picture cannot be read back', async () => {
    const w = world()
    const clear = vi.fn(async () => raster(STILL_CARD.width, STILL_CARD.height, { left: 40, top: 40, right: 400, bottom: 500 }))
    await taken(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open, read: clear }))
    expect(w.apps[0]!.frames).toBe(1)
    await taken(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open, read: async () => null }))
    expect(w.apps[1]!.frames).toBe(1)
  })

  it('never refits a part the caller placed', async () => {
    const w = world()
    const cutOff = vi.fn(async () => raster(STILL_CARD.width, STILL_CARD.height, { left: 0, top: 0, right: 10, bottom: 10 }))
    const spot = { x: 5, y: 5, width: 300 }
    const alone = await taken(await takeStill(w.setup(), [{ artifact: w.artifact('cigar'), spot }], { open: w.open, read: cutOff }))
    expect(w.apps[0]!.frames).toBe(1)
    expect(alone.spots['cigar']).toEqual(spot)
    const mixed = await taken(await takeStill(w.setup(), [
      { artifact: w.artifact('header', { role: 'header' }), spot },
      { artifact: w.artifact('sheet', { role: 'surface' }) },
    ], { open: w.open, read: cutOff }))
    expect(w.apps[1]!.frames).toBe(1)
    expect(mixed.spots['header']).toEqual(spot)
  })

  it('stops after so many frames, whatever is cut', async () => {
    const w = world()
    const always = vi.fn(async () => raster(STILL_CARD.width, STILL_CARD.height, { left: 0, top: 0, right: 40, bottom: 40 }))
    expect((await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open, read: always })).ok).toBe(true)
    expect(w.apps[0]!.frames).toBe(STILL_REFITS + 1)
  })
})

// ── waiting ───────────────────────────────────────────────────────────

describe('what a still waits for', () => {
  it('waits for the page\'s fonts before the frame is taken', async () => {
    const w = world()
    let ready!: () => void
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: new Promise<void>(done => { ready = done }) } })
    const result = takeStill(w.setup(), [{ artifact: w.artifact('header', { role: 'header' }) }], { open: w.open })
    await later()
    expect(w.apps.length).toBe(1)
    expect(w.apps[0]!.frames).toBe(0)
    ready()
    expect((await result).ok).toBe(true)
    expect(w.apps[0]!.frames).toBe(1)
  })

  it('opens no context of its own while a scene holds the stills, and is taken once it lets go', async () => {
    const w = world()
    const release = holdStills()
    const second = holdStills()
    expect(stillsHeld()).toBe(true)
    const result = takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open })
    await later()
    expect(w.open).not.toHaveBeenCalled()
    release()
    release()
    await later()
    expect(w.open).not.toHaveBeenCalled()
    second()
    expect(stillsHeld()).toBe(false)
    expect((await result).ok).toBe(true)
    expect(w.open).toHaveBeenCalledTimes(1)
  })
})

// ── when there is none ────────────────────────────────────────────────

describe('a still that cannot be taken', () => {
  it('says the stage could not be made, and leaves nothing behind', async () => {
    const w = world()
    const before = document.body.children.length
    const refused = vi.fn<DecorStageOpener>(async () => { throw new DecorStageRefusal('webgl') })
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: refused })).toEqual({ ok: false, reason: 'webgl' })
    expect(document.body.children.length).toBe(before)
  })

  it('says there was nothing to take when nothing was asked for, or nothing came up', async () => {
    const w = world()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await takeStill(w.setup(), [], { open: w.open })).toEqual({ ok: false, reason: 'empty' })
    expect(w.open).not.toHaveBeenCalled()
    expect(await takeStill(w.setup(), [{ artifact: w.artifact('cigar', { failsToMake: true }) }], { open: w.open })).toEqual({ ok: false, reason: 'empty' })
    expect(w.apps.map(app => app.destroyed)).toEqual([true])
  })

  it('says the capture went wrong when the canvas gives back no PNG, and lets go all the same', async () => {
    const w = world()
    w.paints(() => 'data:image/jpeg;base64,AAAA')
    expect(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open })).toEqual({ ok: false, reason: 'capture' })
    expect(w.made.every(one => one.disposed)).toBe(true)
    expect(w.apps.map(app => app.destroyed)).toEqual([true])
  })

  it('says the capture went wrong when the frame cannot be taken', async () => {
    const w = world()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    w.paints(() => { throw new Error('the context is gone') })
    expect(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open })).toEqual({ ok: false, reason: 'capture' })
    expect(w.apps.map(app => app.destroyed)).toEqual([true])
  })

  it('says the capture went wrong when an artifact will not be written on, and lets go of everything', async () => {
    const w = world()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const before = document.body.children.length
    const result = await takeStill(w.setup(), [{ artifact: w.artifact('sheet', { role: 'surface', failsToWrite: true }), words: 'never' }], { open: w.open })
    expect(result).toEqual({ ok: false, reason: 'capture' })
    expect(warn).toHaveBeenCalledTimes(1)
    expect(w.made.every(one => one.disposed)).toBe(true)
    expect(w.apps.map(app => app.destroyed)).toEqual([true])
    expect(document.body.children.length).toBe(before)
  })
})

// ── one at a time ─────────────────────────────────────────────────────

describe('stills taken at once', () => {
  it('are taken one after another, so the page holds one more context at most', async () => {
    const w = world()
    let open = 0, most = 0
    const slow = vi.fn<DecorStageOpener>(async (host, setup, look) => {
      open++
      most = Math.max(most, open)
      await new Promise(done => setTimeout(done, 5))
      const app = await w.open(host, setup, look)
      const destroy = app.destroy.bind(app)
      app.destroy = ((...args: Parameters<typeof destroy>) => { open--; destroy(...args) }) as typeof app.destroy
      return app
    })
    const results = await Promise.all(['a', 'b', 'c'].map(name => takeStill(w.setup(), [{ artifact: w.artifact(name) }], { open: slow })))
    expect(results.every(result => result.ok)).toBe(true)
    expect(most).toBe(1)
  })

  it('go on after one that failed', async () => {
    const w = world()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const broken = vi.fn<DecorStageOpener>(async () => { throw new Error('no adapter') })
    const [first, second] = await Promise.all([
      takeStill(w.setup(), [{ artifact: w.artifact('a') }], { open: broken }),
      takeStill(w.setup(), [{ artifact: w.artifact('b') }], { open: w.open }),
    ])
    expect(first).toEqual({ ok: false, reason: 'renderer' })
    expect(second.ok).toBe(true)
  })
})

// ── kept ──────────────────────────────────────────────────────────────

describe('a still, kept', () => {
  const still = async (): Promise<WallStill> => {
    const w = world()
    return taken(await takeStill(w.setup(), [{ artifact: w.artifact('cigar') }], { open: w.open }))
  }
  const read = (blob: Blob): Promise<Uint8Array> =>
    new Promise((done, fail) => {
      const reader = new FileReader()
      reader.onload = () => done(new Uint8Array(reader.result as ArrayBuffer))
      reader.onerror = () => fail(reader.error)
      reader.readAsArrayBuffer(blob)
    })

  it('is a PNG resource of its own, named by the signature it was taken with', async () => {
    const one = await still()
    const kept: Blob[] = []
    const store = { putResource: async (blob: Blob) => { kept.push(blob); return sha(await read(blob)) } }
    expect(await keepStill(one, store)).toBe(one.signature)
    expect(kept[0]!.type).toBe('image/png')
    expect(await read(kept[0]!)).toEqual(one.bytes)
  })

  it('is named by nothing when the store kept it under another signature, or would not keep it', async () => {
    const one = await still()
    expect(await keepStill(one, { putResource: async () => 'another' })).toBeNull()
    expect(await keepStill(one, { putResource: async () => { throw new Error('full') } })).toBeNull()
  })

  it('goes to the hive\'s store when none is handed, and nowhere when there is none', async () => {
    const one = await still()
    expect(await keepStill(one)).toBeNull()
    const putResource = vi.fn(async () => one.signature)
    vi.stubGlobal('ioc', { get: (key: string) => key === '@hypercomb.social/Store' ? { putResource } : undefined })
    expect(await keepStill(one)).toBe(one.signature)
    expect(putResource).toHaveBeenCalledTimes(1)
  })
})

// ── the picture's bytes ───────────────────────────────────────────────

describe('the bytes of a picture', () => {
  it('are read only from a PNG', () => {
    expect(pngBytes(png(2, 3, 'x'))?.length).toBe(25)
    expect(pngBytes('data:image/png;base64,AAAA')).toBeNull()
    expect(pngBytes('data:image/png;base64,***')).toBeNull()
    expect(pngBytes('data:image/jpeg;base64,AAAA')).toBeNull()
    expect(pngBytes(42 as never)).toBeNull()
  })
})

// ── the parts of an entry ─────────────────────────────────────────────

describe('the parts of an entry, as the scene resolves them', () => {
  const MODULE = 'c'.repeat(64)
  const TILE = ['journal', 'tuesday']

  /** The tile's settings for each artifact, and what bringing a module answers. */
  function services(answers: Map<DecorArtifact, { props?: Record<string, unknown>; module?: string }>, brought?: DecorArtifact) {
    const read = vi.fn(async (_at: readonly string[], artifact: DecorArtifact) => {
      const answer = answers.get(artifact) ?? {}
      return { props: (answer.props ?? {}) as never, refused: [], has: true, ...(answer.module ? { module: answer.module } : {}) }
    })
    const bring = vi.fn(async () => brought ? { ok: true as const, artifact: brought } : { ok: false as const, why: 'held' as const })
    return { read, bring, services: { settings: { read }, code: { bring } } as unknown as TraitResolveServices }
  }

  it('stands the module a tile names for its word, shown with the tile\'s own settings', async () => {
    const w = world()
    const pen = w.artifact('pen', { role: 'tool' })
    const swapped = w.artifact('pen', { role: 'tool' })
    const registry = { load: vi.fn(async () => [pen]), named: (word: string) => word === 'pen' ? pen : undefined, module: vi.fn() }
    const { read, bring, services: lent } = services(new Map([[pen, { module: MODULE }], [swapped, { props: { ink: 'red' } }]]), swapped)
    const parts = await stillParts(registry, TILE, [{ word: 'pen', words: 'w' }], lent)
    expect(parts).toHaveLength(1)
    expect(parts[0]!.artifact).toBe(swapped)
    expect(parts[0]).toEqual({ artifact: swapped, props: { ink: 'red' }, words: 'w' })
    expect(bring).toHaveBeenCalledWith(registry, MODULE, 'pen', 'tool')
    expect(read.mock.calls.map(([at]) => at)).toEqual([TILE, TILE])
  })

  it('stands the package\'s artifact, with the tile\'s settings, where the tile names none or what it names may not run', async () => {
    const w = world()
    const cigar = w.artifact('cigar', { role: 'beside-header' })
    const registry = { load: vi.fn(async () => [cigar]), named: (word: string) => word === 'cigar' ? cigar : undefined, module: vi.fn() }
    const plain = services(new Map([[cigar, { props: { vitola: 'robusto' } }]]))
    const parts = await stillParts(registry, TILE, [{ word: 'cigar' }, { word: 'nothing' }], plain.services)
    expect(parts).toEqual([{ artifact: cigar, props: { vitola: 'robusto' } }])
    expect(parts[0]!.artifact).toBe(cigar)
    expect(registry.load).toHaveBeenCalledWith(['cigar', 'nothing'])
    expect(plain.bring).not.toHaveBeenCalled()
    const held = services(new Map([[cigar, { props: { vitola: 'churchill' }, module: MODULE }]]))
    expect(await stillParts(registry, TILE, [{ word: 'cigar' }], held.services)).toEqual([{ artifact: cigar, props: { vitola: 'churchill' } }])
    expect(held.bring).toHaveBeenCalledTimes(1)
  })

  it('answers no parts where the registry cannot bring what is on offer', async () => {
    const registry = { load: vi.fn(async () => { throw new Error('offline') }), named: () => undefined, module: vi.fn() }
    expect(await stillParts(registry, TILE, [{ word: 'cigar' }], services(new Map()).services)).toEqual([])
  })
})
