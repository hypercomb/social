// games/solomon/hive/content-pools.ts
//
// The Tower's content as a climb sees it: the members every supplier hands
// over, joined by those other hosts offer, admitted in order (foe, item,
// tune, world, then room), less what the participant switched off. `first`
// is what this hive holds; `full` waits for the hosts it follows. A stub
// until the admission is written: both are empty.

import { hexwrightParts, type HexwrightPartsRegistry } from '../parts/parts-registry.js'
import { NOTHING_OFF, type PartsSwitch } from '../parts/parts-switch.js'
import type { AdmittedSet } from '../rooms/tower-draw.js'

/** What a climb may be composed from. */
export type Admitted = AdmittedSet

const NOTHING_ADMITTED: Admitted = Object.freeze({ worlds: Object.freeze([]), rooms: Object.freeze([]), items: Object.freeze([]) })

/** Dispatches 'change' when what is admitted changes. */
export class HexwrightContent extends EventTarget {
  readonly #registry: HexwrightPartsRegistry
  readonly #parts: PartsSwitch

  constructor(registry: HexwrightPartsRegistry = hexwrightParts, parts: PartsSwitch = NOTHING_OFF) {
    super()
    this.#registry = registry
    this.#parts = parts
  }

  get registry(): HexwrightPartsRegistry { return this.#registry }
  get parts(): PartsSwitch { return this.#parts }

  /** Gathers once: `first` from this hive alone, `full` once the hosts have answered. */
  start(): { readonly first: Promise<Admitted>; readonly full: Promise<Admitted> } {
    const nothing = Promise.resolve(NOTHING_ADMITTED)
    return { first: nothing, full: nothing }
  }
}
