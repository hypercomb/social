// revolucionstyle.com/wheel/flavor-wheel.drone.spec.ts
//
// THE BEE WIRES (documentation/atomic-modules-plan.md). The wheel's service is
// a dependency that registers nothing; the wheel bee makes the one instance
// and registers it under the key its own `deps` resolves. The bee reads the
// service only when an effect arrives, so the wheel opens, draws and closes
// through the instance the bee registered.
//
// Pixi is stood in for: nothing is rendered, the spec reads what the bee
// asked to have drawn. The bee is imported by its own path: nothing here
// leans on a generated barrel.

import { describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import type { FlavorProfile } from '../journal/journal-entry.js'
import { LOOK } from '../decor/look/journal-look.js'
import { WHEEL_GROUND } from './flavour-wheel-hold.js'

const drawn = vi.hoisted(() => ({ texts: [] as { text: string }[] }))

vi.mock('pixi.js', () => {
  class Node {
    children: unknown[] = []
    eventMode = ''
    hitArea: unknown = null
    addChild(child: unknown): void { this.children.push(child) }
    removeChildren(): void { this.children.length = 0 }
    on(): void { /* the spec presses nothing */ }
  }
  class Application {
    stage = new Node()
    canvas = document.createElement('canvas')
    init = async (): Promise<void> => undefined
  }
  class Container extends Node {}
  class Graphics extends Node {
    clear(): this { return this }
    poly(): this { return this }
    fill(): this { return this }
    stroke(): this { return this }
  }
  class Text extends Node {
    text: string
    rotation = 0
    anchor = { set: (): void => undefined }
    position = { set: (): void => undefined }
    constructor(options?: { text?: string }) {
      super()
      this.text = options?.text ?? ''
      drawn.texts.push(this)
    }
  }
  class TextStyle { constructor(readonly options: unknown) {} }
  return { Application, Container, Graphics, Text, TextStyle }
})

const SERVICE_KEY = '@revolucionstyle.com/FlavorWheelService'
const BEE_KEY = '@revolucionstyle.com/FlavorWheelDrone'

/** The registry as core keeps it: the first registration of a key wins. */
const registered = new Map<string, unknown>()
/** The keys this domain put in it. Core registers a few of its own on load. */
const ours = (): string[] => [...registered.keys()].filter(key => key.startsWith('@revolucionstyle.com/'))
Object.defineProperty(window, 'ioc', {
  configurable: true,
  value: {
    register: (key: string, value: unknown) => { if (!registered.has(key)) registered.set(key, value) },
    get: (key: string) => registered.get(key),
  },
})

const service = await import('./flavor-wheel.service.js')
const afterTheService = ours()
const bee = await import('./flavor-wheel.drone.js')

type Wheel = InstanceType<typeof service.FlavorWheelService>
const wheel = (): Wheel => window.ioc.get<Wheel>(SERVICE_KEY)!
const drone = (): { pulse(grammar: string): Promise<void>; iocKey: string } => registered.get(BEE_KEY) as never
/** The backdrop the bee appends to the page the first time the wheel is shown. */
const backdrop = (): HTMLElement | null => document.body.lastElementChild as HTMLElement | null

describe('the flavor wheel bee', () => {
  it('is what registers the wheel service: the service file alone registers nothing', () => {
    expect(afterTheService).toEqual([])
    expect(registered.get(SERVICE_KEY)).toBeInstanceOf(service.FlavorWheelService)
  })

  it('registers one service and one instance of the class it exports, and nothing else', () => {
    expect(ours().sort()).toEqual([BEE_KEY, SERVICE_KEY].sort())
    expect(registered.get(BEE_KEY)).toBeInstanceOf(bee.FlavorWheelDrone)
    expect(drone().iocKey).toBe(BEE_KEY)
    expect([...registered.values()].filter(value => value instanceof service.FlavorWheelService)).toHaveLength(1)
  })

  it('registers the service under the very key its own deps resolve', () => {
    const declared = (registered.get(BEE_KEY) as unknown as { deps: Record<string, string> }).deps
    expect(declared).toEqual({ wheelService: SERVICE_KEY })
  })

  it('opens the wheel through the registered service and draws from it', async () => {
    await drone().pulse('')
    expect(wheel().visible).toBe(false)

    EffectBus.emit<{ profile?: FlavorProfile }>('wheel:open', { profile: { selected: ['cedar', 'leather'] } })
    expect(wheel().visible).toBe(true)
    expect([...wheel().selected].sort()).toEqual(['cedar', 'leather'])

    await vi.waitFor(() => expect(backdrop()?.style.display).toBe('flex'))
    // RE-PIN after W2-13: the wheel is a paper disc of the page, no longer a
    // Pixi canvas, and its rivet shows the count and the word that sets it
    // down (was '2\nselected' drawn as Pixi text). Still drawn from the
    // registered service: the count is the service's two flavours.
    await vi.waitFor(() => expect(backdrop()?.querySelector('.fw-rivet-button')).not.toBeNull())
    const rivet = backdrop()!.querySelector<HTMLButtonElement>('.fw-rivet-button')!
    expect(rivet.querySelector('.fw-hub')?.textContent).toBe(String(wheel().count))
    expect(rivet.querySelector('.fw-hub')?.textContent).toBe('2')
    expect(rivet.querySelector('.fw-hub-cue')?.textContent).toMatch(/done/i)
  })

  it('closes the wheel through the same service', () => {
    EffectBus.emit('wheel:close', {})
    expect(wheel().visible).toBe(false)
    expect(backdrop()?.style.display).toBe('none')
  })

  it('still tells the journal what was picked', () => {
    const heard: FlavorProfile[] = []
    const stop = EffectBus.on<FlavorProfile>('wheel:selection-changed', profile => { heard.push(profile) })
    heard.length = 0   // a subscriber is handed the last value first
    wheel().toggle('oak')
    stop()
    expect(heard).toEqual([{ selected: expect.arrayContaining(['cedar', 'leather', 'oak']) }])
  })

  it('holds the disc over the look\'s paper ground on a page, and lays nothing over the room (W3-R16)', async () => {
    const settle = async (): Promise<void> => { for (let i = 0; i < 4; i++) await new Promise(done => setTimeout(done, 0)) }
    // Over the room: nothing laid.
    EffectBus.emit<{ profile?: FlavorProfile }>('wheel:open', { profile: { selected: [] } })
    await settle()
    expect(wheel().visible).toBe(true)
    const ground = backdrop()!.querySelector<HTMLElement>('.hc-flavour-wheel-ground')!
    expect(ground).not.toBeNull()
    expect(ground.style.display).toBe('none')
    EffectBus.emit('wheel:close', {})

    // Over a page that asks to be set aside: the room's own light, under the face, taking no press.
    const page = document.createElement('section')
    page.setAttribute(WHEEL_GROUND, '')
    document.body.prepend(page)
    EffectBus.emit<{ profile?: FlavorProfile }>('wheel:open', { profile: { selected: [] } })
    await settle()
    expect(ground.style.display).toBe('block')
    expect(ground.style.opacity).toBe(String(bee.GROUND_OPACITY))
    expect(bee.GROUND_OPACITY).toBeGreaterThanOrEqual(0.85)
    expect(bee.GROUND_OPACITY).toBeLessThan(1)
    const paper = document.createElement('i')
    paper.style.background = LOOK.ground
    expect(ground.style.background).toBe(paper.style.background)
    expect(ground.style.pointerEvents).toBe('none')
    expect(ground.style.position).toBe('fixed')
    expect(ground.compareDocumentPosition(backdrop()!.querySelector('.fw-face')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Set down: taken up with it.
    EffectBus.emit('wheel:close', {})
    expect(ground.style.opacity).toBe('0')
    expect(ground.style.display).toBe('none')

    // A page that is hidden is not under the wheel.
    page.hidden = true
    EffectBus.emit<{ profile?: FlavorProfile }>('wheel:open', { profile: { selected: [] } })
    await settle()
    expect(ground.style.display).toBe('none')
    EffectBus.emit('wheel:close', {})
    page.remove()
  })

})
