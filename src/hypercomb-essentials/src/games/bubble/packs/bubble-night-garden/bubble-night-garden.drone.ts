// games/bubble/packs/bubble-night-garden/bubble-night-garden.drone.ts
//
// THE NIGHT GARDEN PACK: the night garden's fixed rounds, its two pools, its bonus and
// gem rooms, its points ladder and its offer, as rows.
//
// Turning this path off on the hosts desk takes its rows out of the next
// run; nothing else changes. The bee costs only the parts key at boot:
// its rows load when a composition asks for them, and the kit that turns
// them into rows arrives in the composition's context.

import { BeeState, Drone } from '@hypercomb/core'
import { BUBBLE_PARTS_IOC_KEY, type PartSupplier, type PartsRegistrySlice } from '../../parts/parts-key.js'

const PACK_PATH = 'games/bubble/packs/bubble-night-garden'

const supplier: PartSupplier = {
  name: PACK_PATH,
  label: 'Night garden rounds',
  path: PACK_PATH,
  standing: 'pack',
  load: async context => context.kit.worldPackTexts('night-garden', (await import('./bubble-night-garden.rows.js')).BUBBLE_NIGHT_GARDEN_PACK, context),
}

export class BubbleNightGardenPackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  public override description = 'Bubblebee: night garden rounds, as parts the game can switch'

  constructor() {
    super()
    window.ioc.whenReady<PartsRegistrySlice>(BUBBLE_PARTS_IOC_KEY, registry => {
      if (this.state === BeeState.Disposed) return
      registry.add(supplier)
      this.own(() => registry.remove(supplier.name))
    })
  }

  // The own() release above does the work; a bee with no dispose would make
  // switching it off reload the page.
  protected override dispose(): void {}
}

const _bubbleNightGardenPack = new BubbleNightGardenPackDrone()
window.ioc.register('@diamondcoreprocessor.com/BubbleNightGardenPackDrone', _bubbleNightGardenPack)
