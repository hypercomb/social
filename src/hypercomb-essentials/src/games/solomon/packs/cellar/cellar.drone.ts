// games/solomon/packs/cellar/cellar.drone.ts
//
// A pack of the Tower's content: the Root Cellars, the first storey of the Tower. Loading this bee
// adds its supplier to the game's parts; switching it off on the hosts desk
// takes the supplier away, so its members leave the next climb. The member
// texts themselves arrive only when a climb asks for them.

import { Drone } from '@hypercomb/core'
import { SOLOMONS_KINGDOM_PARTS_KEY, type SolomonsKingdomPartsRegistry, type PartSupplier } from '../../parts/parts-registry.js'

const CELLAR_SUPPLIER: PartSupplier = {
  name: 'cellar',
  label: 'The Root Cellars',
  path: 'games/solomon/packs/cellar',
  standing: 'pack',
  load: () => import('./cellar.rows.js').then(module => module.CELLAR_ROWS),
}

export class CellarPackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'

  public override description = "Solomon's Kingdom: The Root Cellars pack (the first storey of the Tower)."

  protected override sense = (): boolean => false

  constructor() {
    super()
    window.ioc.whenReady<SolomonsKingdomPartsRegistry>(SOLOMONS_KINGDOM_PARTS_KEY, registry => {
      registry.add(CELLAR_SUPPLIER)
      this.own(() => { registry.remove(CELLAR_SUPPLIER.name) })
    })
  }
}

window.ioc.register('@diamondcoreprocessor.com/CellarPackDrone', new CellarPackDrone())
