// games/bubble/packs/bubble-bosses/bubble-bosses.drone.ts
//
// THE BOSSES PACK: each world's boss room, with its class and health, and the
// mark that makes it the world's boss.
//
// Turning this path off on the hosts desk takes its rows out of the next
// run; nothing else changes. The bee costs only the parts key at boot:
// its rows load when a composition asks for them, and the kit that turns
// them into rows arrives in the composition's context.

import { BeeState, Drone } from '@hypercomb/core'
import { BUBBLE_PARTS_IOC_KEY, type PartSupplier, type PartsRegistrySlice } from '../../parts/parts-key.js'

const PACK_PATH = 'games/bubble/packs/bubble-bosses'

const supplier: PartSupplier = {
  name: PACK_PATH,
  label: 'Boss rooms',
  path: PACK_PATH,
  standing: 'pack',
  load: async context => context.kit.bossPackTexts((await import('./bubble-bosses.rows.js')).BUBBLE_BOSSES_PACK, context),
}

export class BubbleBossesPackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  public override description = 'Bubblebee: boss rooms, as parts the game can switch'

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

const _bubbleBossesPack = new BubbleBossesPackDrone()
window.ioc.register('@diamondcoreprocessor.com/BubbleBossesPackDrone', _bubbleBossesPack)
