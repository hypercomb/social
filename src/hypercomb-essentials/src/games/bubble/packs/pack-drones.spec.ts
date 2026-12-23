// games/bubble/packs/pack-drones.spec.ts
//
// Every pack bee adds its supplier to the parts registry once the registry is
// up, can be switched off while the hive runs (it declares dispose), takes its
// supplier out when it goes, and loads its own rows only when asked.

import { describe, expect, it, vi } from 'vitest'
import { BeeState } from '@hypercomb/core'
import { BUBBLE_PARTS_IOC_KEY, type PackKit, type PartSupplier, type SupplierContext } from '../parts/parts-key.js'
import { BubblePartsRegistry } from '../parts/parts-registry.js'

const PACKS = [
  'meadow', 'orchard', 'honeycomb', 'pond', 'greenhouse', 'night-garden', 'storm', 'royal-chamber',
  'bosses', 'mazes', 'keepsakes', 'tasks', 'shop',
] as const

const className = (pack: string): string => `Bubble${pack.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join('')}PackDrone`

interface PackBee {
  readonly state: BeeState
  markDisposed(): void
}

/** A window.ioc that keeps the first value of a key and answers whenReady once the key is up. */
function installIoc(): { register(key: string, value: unknown): void; get(key: string): unknown } {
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
  return ioc
}

/** Every pack bee, loaded before the registry is up; then the registry comes up. */
async function loadPacks(before?: (bees: Map<string, PackBee>) => void): Promise<{ bees: Map<string, PackBee>; registry: BubblePartsRegistry; changes: () => number }> {
  // Each run loads every bee afresh, as a page would.
  vi.resetModules()
  const ioc = installIoc()
  const bees = new Map<string, PackBee>()
  for (const pack of PACKS) {
    const module = await import(`./bubble-${pack}/bubble-${pack}.drone.ts`) as Record<string, unknown>
    expect(typeof module[className(pack)], pack).toBe('function')
    const bee = ioc.get(`@diamondcoreprocessor.com/${className(pack)}`) as PackBee
    expect(bee, pack).toBeInstanceOf(module[className(pack)] as new () => PackBee)
    bees.set(pack, bee)
  }
  before?.(bees)
  const registry = new BubblePartsRegistry()
  let changes = 0
  registry.addEventListener('change', () => { changes++ })
  ioc.register(BUBBLE_PARTS_IOC_KEY, registry)
  return { bees, registry, changes: () => changes }
}

const packPath = (pack: string): string => `games/bubble/packs/bubble-${pack}`

// Thirteen bees loaded afresh per case: slow when the whole suite runs at once.
describe('the pack bees', { timeout: 30_000 }, () => {
  it('each add a supplier named by its path once the registry is up, declare dispose, and take the supplier out when switched off', async () => {
    const { bees, registry } = await loadPacks()
    expect(registry.suppliers().map(supplier => supplier.name)).toEqual(PACKS.map(packPath).sort())
    for (const supplier of registry.suppliers()) {
      expect(supplier.path).toBe(supplier.name)
      expect(supplier.standing).toBe('pack')
      expect(supplier.label.length).toBeGreaterThan(0)
    }
    for (const [pack, bee] of bees) {
      expect(typeof (bee as unknown as { dispose?: unknown }).dispose, pack).toBe('function')
      bee.markDisposed()
      expect(bee.state).toBe(BeeState.Disposed)
      expect(registry.suppliers().map(supplier => supplier.name), pack).not.toContain(packPath(pack))
    }
    expect(registry.suppliers()).toEqual([])
  })

  it('adds nothing for a bee switched off before the registry came up', async () => {
    const { registry, changes } = await loadPacks(bees => bees.get('pond')!.markDisposed())
    expect(registry.suppliers().map(supplier => supplier.name)).not.toContain(packPath('pond'))
    expect(changes()).toBe(PACKS.length - 1)
  })

  it('load their rows when asked, handing them to the kit by kind', async () => {
    const { registry } = await loadPacks()
    const calls: string[] = []
    const kit: PackKit = {
      worldPackTexts: async (world, pack) => { calls.push(`world ${world} ${pack.easy.length}`); return [`world:${world}`] },
      bossPackTexts: async rooms => { calls.push(`boss ${rooms.length}`); return ['boss'] },
      mazePackTexts: async mazes => { calls.push(`maze ${mazes.length}`); return ['maze'] },
      keepsakePackTexts: async sets => { calls.push(`keepsakes ${sets.length}`); return ['keepsakes'] },
      rowTexts: (kind, rows) => { calls.push(`${kind} ${rows.length}`); return [kind] },
    }
    const context: SupplierContext = { sign: async text => text, kit }
    const loaded = new Map<string, readonly string[]>()
    for (const supplier of registry.suppliers() as PartSupplier[]) loaded.set(supplier.name, await supplier.load(context))
    expect(loaded.get(packPath('meadow'))).toEqual(['world:meadow'])
    expect(loaded.get(packPath('night-garden'))).toEqual(['world:night-garden'])
    expect(loaded.get(packPath('bosses'))).toEqual(['boss'])
    expect(loaded.get(packPath('mazes'))).toEqual(['maze'])
    expect(loaded.get(packPath('keepsakes'))).toEqual(['keepsakes'])
    expect(loaded.get(packPath('tasks'))).toEqual(['task'])
    expect(loaded.get(packPath('shop'))).toEqual(['offer'])
    expect(calls).toHaveLength(PACKS.length)
  })
})
