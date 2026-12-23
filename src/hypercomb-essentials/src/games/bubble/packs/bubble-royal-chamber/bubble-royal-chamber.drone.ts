// games/bubble/packs/bubble-royal-chamber/bubble-royal-chamber.drone.ts
//
// THE ROYAL CHAMBER PACK: the royal chamber's fixed rounds, its two pools, its bonus and
// gem rooms, its points ladder and its offer, as rows.
//
// Turning this path off on the hosts desk takes its rows out of the next
// run; nothing else changes. The bee costs only the parts key at boot:
// its rows load when a composition asks for them, and the kit that turns
// them into rows arrives in the composition's context.

import { BeeState, Drone } from '@hypercomb/core'
import { BUBBLE_PARTS_IOC_KEY, type PartSupplier, type PartsRegistrySlice } from '../../parts/parts-key.js'

const PACK_PATH = 'games/bubble/packs/bubble-royal-chamber'

const supplier: PartSupplier = {
  name: PACK_PATH,
  label: 'Royal chamber rounds',
  path: PACK_PATH,
  standing: 'pack',
  load: async context => context.kit.worldPackTexts('royal-chamber', (await import('./bubble-royal-chamber.rows.js')).BUBBLE_ROYAL_CHAMBER_PACK, context),
}

export class BubbleRoyalChamberPackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  public override description = 'Bubblebee: royal chamber rounds, as parts the game can switch'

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

const _bubbleRoyalChamberPack = new BubbleRoyalChamberPackDrone()
window.ioc.register('@diamondcoreprocessor.com/BubbleRoyalChamberPackDrone', _bubbleRoyalChamberPack)
