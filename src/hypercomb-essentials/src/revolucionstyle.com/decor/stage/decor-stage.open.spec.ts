// revolucionstyle.com/decor/stage/decor-stage.open.spec.ts
//
// THE ONE CONTEXT a stage asks for (decor-stage.ts `openStageApplication`):
// what it hands Pixi, at each tier; that the top tier and the evening lounge
// hand it exactly what the stage always did; and that an application that is
// not WebGL 2, or will not start, is let go before the stage says why not.
// Pixi's Application is stood in for; the rest of Pixi is the real one.

import { afterEach, describe, expect, it, vi } from 'vitest'

const opened: { options: Record<string, unknown> | undefined; destroyed: number }[] = []
let version: number | undefined = 2
let fails: Error | null = null

vi.mock('pixi.js', async importOriginal => {
  const real = await importOriginal<typeof import('pixi.js')>()
  class Application {
    readonly record = { options: undefined as Record<string, unknown> | undefined, destroyed: 0 }
    renderer: unknown = undefined
    constructor() { opened.push(this.record) }
    async init(options: Record<string, unknown>): Promise<void> {
      this.record.options = options
      if (fails) throw fails
      this.renderer = { context: version === undefined ? undefined : { webGLVersion: version } }
    }
    destroy(): void { this.record.destroyed++ }
  }
  return { ...real, Application }
})

const { DecorStageRefusal, openStageApplication } = await import('./decor-stage.js')
const { eveningLounge, eveningLoungeRig } = await import('../settings/evening-lounge/rig.js')
const { EVENING_LOOK } = await import('../look/journal-look.js')

const host = (): HTMLElement => {
  const element = document.createElement('div')
  Object.defineProperty(element, 'clientWidth', { value: 1440 })
  Object.defineProperty(element, 'clientHeight', { value: 900 })
  return element
}
const setup = (tier?: 'low' | 'mid' | 'high') =>
  ({ p3d: {} as typeof import('@pixi/3d'), setting: eveningLounge, rig: eveningLoungeRig, ...(tier ? { tier } : {}) })

afterEach(() => {
  opened.length = 0
  version = 2
  fails = null
  vi.unstubAllGlobals()
})

describe('the application a stage draws with', () => {
  it('is asked for at the top tier exactly as the stage always asked for it', async () => {
    vi.stubGlobal('devicePixelRatio', 3)
    await openStageApplication(host(), setup(), EVENING_LOOK as never)
    expect(opened).toHaveLength(1)
    expect(opened[0].options).toEqual({
      preference: 'webgl',
      width: 1440,
      height: 900,
      resolution: 2,
      autoDensity: true,
      antialias: true,
      backgroundAlpha: 0,
      autoStart: false,
      sharedTicker: false,
    })
  })

  it('draws fewer pixels, and smooths no edges at the lowest, at the lower tiers', async () => {
    vi.stubGlobal('devicePixelRatio', 3)
    await openStageApplication(host(), setup('mid'), EVENING_LOOK as never)
    await openStageApplication(host(), setup('low'), EVENING_LOOK as never)
    expect(opened.map(one => [one.options?.['resolution'], one.options?.['antialias']])).toEqual([[1.5, true], [1, false]])
  })

  it('never draws more pixels than the screen has', async () => {
    vi.stubGlobal('devicePixelRatio', 1.25)
    await openStageApplication(host(), setup('high'), EVENING_LOOK as never)
    expect(opened[0].options?.['resolution']).toBe(1.25)
  })

  it('lets go of one that is not WebGL 2 and says so', async () => {
    for (const given of [1, undefined]) {
      opened.length = 0
      version = given
      const refused = await openStageApplication(host(), setup(), EVENING_LOOK as never).catch((error: unknown) => error)
      expect(refused).toBeInstanceOf(DecorStageRefusal)
      expect((refused as InstanceType<typeof DecorStageRefusal>).reason).toBe('webgl')
      expect(opened[0].destroyed).toBe(1)
    }
  })

  it('lets go of one that will not start, and says whether WebGL 2 was there to start it', async () => {
    fails = new Error('no adapter')
    vi.stubGlobal('WebGL2RenderingContext', undefined)
    const without = await openStageApplication(host(), setup(), EVENING_LOOK as never).catch((error: unknown) => error)
    vi.stubGlobal('WebGL2RenderingContext', class {})
    const withIt = await openStageApplication(host(), setup(), EVENING_LOOK as never).catch((error: unknown) => error)
    expect([without, withIt].map(error => (error as InstanceType<typeof DecorStageRefusal>).reason)).toEqual(['webgl', 'renderer'])
    expect((withIt as InstanceType<typeof DecorStageRefusal>).cause).toBe(fails)
    expect(opened.map(one => one.destroyed)).toEqual([1, 1])
  })
})
