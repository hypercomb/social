// games/bubble/parts/parts-registry.ts
//
// THE PARTS REGISTRY: every supplier of rows the game knows of, by name. The
// bubble bee registers the one instance under BUBBLE_PARTS_IOC_KEY; pack bees
// find it there and add their supplier, and take it out again when they are
// switched off. It is a module-scope instance, so a recomposed bubble bee
// registers the same object and the packs' suppliers survive it.

import type { PartSupplier, PartsRegistrySlice } from './parts-key.js'

export class BubblePartsRegistry extends EventTarget implements PartsRegistrySlice {
  readonly #suppliers = new Map<string, PartSupplier>()

  /** Adds, or replaces the one of the same name; says 'change'. */
  add(supplier: PartSupplier): void {
    this.#suppliers.set(supplier.name, supplier)
    this.dispatchEvent(new CustomEvent('change'))
  }

  /** Takes the named one out; says 'change' only when it held one. */
  remove(name: string): void {
    if (!this.#suppliers.delete(name)) return
    this.dispatchEvent(new CustomEvent('change'))
  }

  /** Sorted by name, by code unit, so every composition walks them in one order. */
  suppliers(): readonly PartSupplier[] {
    return [...this.#suppliers.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  }
}

/** The one registry. */
export const bubbleParts = new BubblePartsRegistry()
