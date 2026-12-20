// games/bubble/packs/bubble-mazes/bubble-mazes.drone.ts
//
// THE MAZES PACK: each world's hive maze, and the mark that puts it behind
// the world's gate.
//
// Turning this path off on the hosts desk takes its rows out of the next
// run; nothing else changes. The bee costs only the parts key at boot:
// its rows load when a composition asks for them, and the kit that turns
// them into rows arrives in the composition's context.

import { BeeState, Drone } from '@hypercomb/core'
import { BUBBLE_PARTS_IOC_KEY, type PartSupplier, type PartsRegistrySlice } from '../../parts/parts-key.js'

const PACK_PATH = 'games/bubble/packs/bubble-mazes'

const supplier: PartSupplier = {
  name: PACK_PATH,
  label: 'Hive mazes',
  path: PACK_PATH,
  standing: 'pack',
  load: async context => context.kit.mazePackTexts((await import('./bubble-mazes.rows.js')).BUBBLE_MAZES_PACK, context),
}

export class BubbleMazesPackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  public override description = 'Bubblebee: hive mazes, as parts the game can switch'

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

const _bubbleMazesPack = new BubbleMazesPackDrone()
window.ioc.register('@diamondcoreprocessor.com/BubbleMazesPackDrone', _bubbleMazesPack)
