// games/bubble/packs/bubble-greenhouse/bubble-greenhouse.drone.ts
//
// THE GREENHOUSE PACK: the greenhouse's fixed rounds, its two pools, its bonus and
// gem rooms, its points ladder and its offer, as rows.
//
// Turning this path off on the hosts desk takes its rows out of the next
// run; nothing else changes. The bee costs only the parts key at boot:
// its rows load when a composition asks for them, and the kit that turns
// them into rows arrives in the composition's context.

import { BeeState, Drone } from '@hypercomb/core'
import { BUBBLE_PARTS_IOC_KEY, type PartSupplier, type PartsRegistrySlice } from '../../parts/parts-key.js'

const PACK_PATH = 'games/bubble/packs/bubble-greenhouse'

const supplier: PartSupplier = {
  name: PACK_PATH,
  label: 'Greenhouse rounds',
  path: PACK_PATH,
  standing: 'pack',
  load: async context => context.kit.worldPackTexts('greenhouse', (await import('./bubble-greenhouse.rows.js')).BUBBLE_GREENHOUSE_PACK, context),
}

export class BubbleGreenhousePackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  public override description = 'Bubblebee: greenhouse rounds, as parts the game can switch'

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

const _bubbleGreenhousePack = new BubbleGreenhousePackDrone()
window.ioc.register('@diamondcoreprocessor.com/BubbleGreenhousePackDrone', _bubbleGreenhousePack)
