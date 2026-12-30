// games/solomon/packs/loft/loft.drone.ts
//
// A pack of the Tower's content: the Clock Loft, the fourth storey of the Tower. Loading this bee
// adds its supplier to the game's parts; switching it off on the hosts desk
// takes the supplier away, so its members leave the next climb. The member
// texts themselves arrive only when a climb asks for them.

import { Drone } from '@hypercomb/core'
import { SOLOMONS_KINGDOM_PARTS_KEY, type SolomonsKingdomPartsRegistry, type PartSupplier } from '../../parts/parts-registry.js'

const LOFT_SUPPLIER: PartSupplier = {
  name: 'loft',
  label: 'The Clock Loft',
  path: 'games/solomon/packs/loft',
  standing: 'pack',
  load: () => import('./loft.rows.js').then(module => module.LOFT_ROWS),
}

export class LoftPackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'

  public override description = "Solomon's Kingdom: The Clock Loft pack (the fourth storey of the Tower)."

  protected override sense = (): boolean => false

  constructor() {
    super()
    window.ioc.whenReady<SolomonsKingdomPartsRegistry>(SOLOMONS_KINGDOM_PARTS_KEY, registry => {
      registry.add(LOFT_SUPPLIER)
      this.own(() => { registry.remove(LOFT_SUPPLIER.name) })
    })
  }
}

window.ioc.register('@diamondcoreprocessor.com/LoftPackDrone', new LoftPackDrone())
