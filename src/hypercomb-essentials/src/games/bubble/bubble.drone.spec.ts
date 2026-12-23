// games/bubble/bubble.drone.spec.ts
//
// The drone hands the overlay the round number it was asked for, and
// declares what its overlay sends.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => {
  const registered = new Map<string, unknown>()
  ;(window as unknown as { ioc: unknown }).ioc = {
    register: (key: string, value: unknown) => { if (!registered.has(key)) registered.set(key, value) },
    get: () => undefined,
  }
  class Overlay {
    static made: Overlay[] = []
    mounted = false
    constructor(readonly onClose: () => void, readonly options: unknown) { Overlay.made.push(this) }
    mount(): void { this.mounted = true }
    unmount(): void { this.mounted = false }
    isMounted(): boolean { return this.mounted }
  }
  return { Overlay, registered }
})

import { STANDARD_SECTION } from './parts/built-in.js'
import { canonicalPartText } from './parts/parts-format.js'

vi.mock('./shell/overlay.js', () => ({ BubbleOverlay: fake.Overlay }))
vi.mock('../game-enablement.js', () => ({
  gameKind: (id: string) => `game:${id}`,
  isGameDormant: () => false,
  onEnablementChanged: () => () => undefined,
}))

import { BubbleDrone } from './bubble.drone.js'
import { BUBBLE_PARTS_IOC_KEY } from './parts/parts-key.js'
import { bubbleParts } from './parts/parts-registry.js'

const landed = (): Promise<void> => new Promise(done => setTimeout(done, 0))

beforeEach(() => {
  fake.Overlay.made.length = 0
})

describe('BubbleDrone', () => {
  it('opens the game at the round number asked for, and starts over there when asked again while open', async () => {
    const drone = new BubbleDrone()
    drone.open({ startNumber: 41 })
    await landed()
    expect(fake.Overlay.made.map(overlay => overlay.options)).toEqual([{ startNumber: 41 }])
    expect(fake.Overlay.made[0].mounted).toBe(true)
    drone.open()
    await landed()
    expect(fake.Overlay.made).toHaveLength(1)
    drone.open({ startNumber: 2 })
    await landed()
    expect(fake.Overlay.made.map(overlay => overlay.options)).toEqual([{ startNumber: 41 }, { startNumber: 2 }])
    expect(fake.Overlay.made.map(overlay => overlay.mounted)).toEqual([false, true])
    drone.close()
  })

  it('declares the hold its overlay keeps on the hive\'s keymap', () => {
    const emits = (new BubbleDrone() as unknown as { emits: string[] }).emits
    expect(emits).toEqual(expect.arrayContaining(['bubble:state', 'keymap:hold', 'keymap:release']))
  })

  it('registers the one parts registry, and adds the built-in rows and the hive\'s rounds to it until it goes', async () => {
    expect(fake.registered.get(BUBBLE_PARTS_IOC_KEY)).toBe(bubbleParts)
    const named = (): string[] => bubbleParts.suppliers().map(supplier => supplier.name)
    expect(named()).toEqual(['built-in', 'hive:bubblebee-v1'])
    const [builtIn, hive] = bubbleParts.suppliers()
    expect(builtIn).toMatchObject({ label: 'Built into the game', path: null, standing: 'built-in' })
    expect(hive).toMatchObject({ label: 'Your hive\'s rounds', path: null, standing: 'hive' })
    const context = { sign: async () => '', kit: {} } as never
    // The built-in rows carry at least the standard section's layout (D3§3.3).
    await expect(builtIn.load(context)).resolves.toEqual(expect.arrayContaining([canonicalPartText('section', STANDARD_SECTION)]))
    await expect(hive.load(context)).resolves.toEqual([])

    const drone = new BubbleDrone()
    expect(named()).toEqual(['built-in', 'hive:bubblebee-v1'])
    drone.markDisposed()
    expect(named()).toEqual([])
  })
})
