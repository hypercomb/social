// games/solomon/parts/parts-registry.ts
//
// Where the Tower's content comes from. Each pack bee adds a supplier here
// when it loads, and takes it away when it is switched off; the built-in
// supplier is always here. A supplier hands over member texts, and only
// when asked: nothing is read until a run is composed.

/** IoC key for the one registry: a pack bee waits for it, then adds itself. */
export const SOLOMONS_KINGDOM_PARTS_KEY = '@diamondcoreprocessor.com/SolomonsKingdomParts'

export interface PartSupplier {
  /** Unique among suppliers: the pack's own name. */
  readonly name: string
  /** What the look view calls it. */
  readonly label: string
  /** Where its bee lives, from the essentials source; null for one with no bee of its own. */
  readonly path: string | null
  readonly standing: 'pack' | 'built-in'
  /** Its member texts, in its own order. */
  load(): Promise<readonly string[]>
}

/** Dispatches 'change' whenever a supplier comes or goes. */
export class SolomonsKingdomPartsRegistry extends EventTarget {
  readonly #suppliers = new Map<string, PartSupplier>()

  /** Adds a supplier; one of the same name is replaced. */
  add(supplier: PartSupplier): void {
    this.#suppliers.set(supplier.name, supplier)
    this.dispatchEvent(new CustomEvent('change'))
  }

  /** Takes a supplier away; true when there was one. */
  remove(name: string): boolean {
    const removed = this.#suppliers.delete(name)
    if (removed) this.dispatchEvent(new CustomEvent('change'))
    return removed
  }

  /** Every supplier, in the order they came. */
  suppliers(): readonly PartSupplier[] { return [...this.#suppliers.values()] }
}

/** The one registry. */
export const solomonsKingdomParts = new SolomonsKingdomPartsRegistry()
