// games/bubble/parts/parts-registry.spec.ts
//
// The registry holds one supplier per name, says 'change' when what it holds
// changes, and hands them out sorted by name.

import { describe, expect, it } from 'vitest'
import type { PartSupplier } from './parts-key.js'
import { BubblePartsRegistry, bubbleParts } from './parts-registry.js'

function supplier(name: string, label = name): PartSupplier {
  return { name, label, path: null, standing: 'pack', load: async () => [] }
}

/** A registry and a count of its 'change's. */
function watched(): { registry: BubblePartsRegistry; changes: () => number } {
  const registry = new BubblePartsRegistry()
  let changes = 0
  registry.addEventListener('change', () => { changes++ })
  return { registry, changes: () => changes }
}

describe('BubblePartsRegistry', () => {
  it('adds a supplier and says change', () => {
    const { registry, changes } = watched()
    const meadow = supplier('games/bubble/packs/bubble-meadow')
    registry.add(meadow)
    expect(registry.suppliers()).toEqual([meadow])
    expect(changes()).toBe(1)
  })

  it('replaces the supplier of the same name, keeping one, and says change', () => {
    const { registry, changes } = watched()
    registry.add(supplier('built-in', 'old'))
    const newer = supplier('built-in', 'new')
    registry.add(newer)
    expect(registry.suppliers()).toEqual([newer])
    expect(registry.suppliers()[0].label).toBe('new')
    expect(changes()).toBe(2)
  })

  it('removes by name and says change, and says nothing for a name it never held', () => {
    const { registry, changes } = watched()
    const kept = supplier('hive:bubblebee-v1')
    registry.add(kept)
    registry.add(supplier('games/bubble/packs/bubble-pond'))
    registry.remove('games/bubble/packs/bubble-pond')
    expect(registry.suppliers()).toEqual([kept])
    expect(changes()).toBe(3)
    registry.remove('games/bubble/packs/bubble-pond')
    registry.remove('nothing')
    expect(changes()).toBe(3)
    expect(registry.suppliers()).toEqual([kept])
  })

  it('hands the suppliers out sorted by name, by code unit, whatever order they came in', () => {
    const { registry } = watched()
    const names = ['hive:bubblebee-v1', 'games/bubble/packs/bubble-storm', 'built-in', 'games/bubble/packs/Bubble-upper', 'games/bubble/packs/bubble-meadow']
    for (const name of names) registry.add(supplier(name))
    expect(registry.suppliers().map(entry => entry.name)).toEqual([
      'built-in',
      'games/bubble/packs/Bubble-upper',
      'games/bubble/packs/bubble-meadow',
      'games/bubble/packs/bubble-storm',
      'hive:bubblebee-v1',
    ])
  })

  it('hands out a copy: changing it changes nothing held', () => {
    const { registry } = watched()
    registry.add(supplier('built-in'))
    const handed = registry.suppliers() as PartSupplier[]
    handed.length = 0
    expect(registry.suppliers()).toHaveLength(1)
  })

  it('is one instance for the module', () => {
    expect(bubbleParts).toBeInstanceOf(BubblePartsRegistry)
  })
})
