// games/bubble/look/look.drone.spec.ts
//
// The look's bee puts its surface up by tag and loads nothing else at boot;
// the first open defines the element and hands the host its words, then
// says which path to draw. Switched off, it takes the surface down.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  const ioc = {
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      for (const callback of waiting.get(key) ?? []) callback(value)
      waiting.delete(key)
    },
    get: (key: string): unknown => services.get(key),
    whenReady(key: string, callback: (value: unknown) => void): void {
      if (services.has(key)) callback(services.get(key))
      else waiting.set(key, [...(waiting.get(key) ?? []), callback])
    },
  }
  ;(window as unknown as { ioc: unknown }).ioc = ioc
  const surfaces = { added: [] as unknown[], removed: [] as string[] }
  ioc.register('@hypercomb.social/ShellSurfaceRegistry', {
    add: (surface: unknown) => { surfaces.added.push(surface) },
    remove: (name: string) => { surfaces.removed.push(name) },
  })
  return { ioc, surfaces, emitted: [] as [string, unknown][] }
})

import { EffectBus, I18N_IOC_KEY } from '@hypercomb/core'
import type { BubbleLookDrone } from './look.drone.js'
import { LOOK_TAG } from './look.view.js'
import { LOOK_WORDS } from './look.words.js'

const bee = (): BubbleLookDrone => fake.ioc.get('@diamondcoreprocessor.com/BubbleLookDrone') as BubbleLookDrone
const landed = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise(done => setTimeout(done, 0)) }

// Every render the bee says, as it says it (the bus replays the last one to a new listener: skipped).
let listening = false
beforeEach(() => {
  if (!listening) {
    listening = true
    let replay = true
    EffectBus.on('bubble-look:render', payload => { if (!replay) fake.emitted.push(['bubble-look:render', payload]) })
    replay = false
  }
  fake.emitted.length = 0
})

describe('BubbleLookDrone', () => {
  it('puts its surface up by tag at boot, defining nothing and registering no words', async () => {
    const registered: string[] = []
    await import('./look.drone.js')
    expect(fake.surfaces.added).toEqual([{ name: 'hc-bubble-look', owner: '@diamondcoreprocessor.com/BubbleLookDrone', element: 'hc-bubble-look', order: 540 }])
    expect(bee().lookPaths).toEqual(['games/bubble'])
    await landed()
    expect(customElements.get(LOOK_TAG)).toBeUndefined()
    fake.ioc.register(I18N_IOC_KEY, { registerTranslations: (namespace: string, locale: string) => { registered.push(`${namespace}/${locale}`) } })
    expect(registered).toEqual([])

    bee().openLook('games/bubble')
    await landed()
    expect(customElements.get(LOOK_TAG)).toBeDefined()
    expect(registered).toEqual(Object.keys(LOOK_WORDS).map(locale => `bubblebee/${locale}`))
    expect(fake.emitted).toEqual([['bubble-look:render', { open: true, path: 'games/bubble' }]])

    // A second open loads nothing again.
    bee().openLook('games/bubble/packs/bubble-pond')
    await landed()
    expect(registered).toHaveLength(Object.keys(LOOK_WORDS).length)
    expect(fake.emitted.at(-1)).toEqual(['bubble-look:render', { open: true, path: 'games/bubble/packs/bubble-pond' }])
  })

  it('opens embedded inside the host it is given, with the context set, and closes by removing it', async () => {
    await import('./look.drone.js')
    const host = document.createElement('div')
    document.body.append(host)
    let backs = 0
    const context = { game: () => null, plan: () => null, honey: () => 3, back: () => { backs++ } }
    const close = await bee().openEmbedded(host, context)
    const element = host.querySelector(LOOK_TAG) as HTMLElement | null
    expect(element).not.toBeNull()
    expect(element?.hasAttribute('embedded')).toBe(true)
    expect(element?.hasAttribute('open')).toBe(false)
    await landed()
    ;(element?.shadowRoot?.querySelector('.lk-leave') as HTMLElement).click()
    expect(backs).toBe(1)
    // Embedded, it never answers the bus.
    expect(fake.emitted).toEqual([])
    close()
    expect(host.querySelector(LOOK_TAG)).toBeNull()
    host.remove()
  })

  it('takes its surface down when switched off, and opens nothing after', async () => {
    await import('./look.drone.js')
    expect(typeof (bee() as unknown as { dispose?: unknown }).dispose).toBe('function')
    bee().markDisposed()
    expect(fake.surfaces.removed).toEqual(['hc-bubble-look'])
    bee().openLook('games/bubble')
    await landed()
    expect(fake.emitted).toEqual([])
  })
})
