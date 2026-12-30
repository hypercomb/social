// games/solomon/packs/tide/tide.drone.ts
//
// A pack of the Tower's content: the Tide Galleries, the third storey of the Tower. Loading this bee
// adds its supplier to the game's parts; switching it off on the hosts desk
// takes the supplier away, so its members leave the next climb. The member
// texts themselves arrive only when a climb asks for them.

import { Drone } from '@hypercomb/core'
import { SOLOMONS_KINGDOM_PARTS_KEY, type SolomonsKingdomPartsRegistry, type PartSupplier } from '../../parts/parts-registry.js'

const TIDE_SUPPLIER: PartSupplier = {
  name: 'tide',
  label: 'The Tide Galleries',
  path: 'games/solomon/packs/tide',
  standing: 'pack',
  load: () => import('./tide.rows.js').then(module => module.TIDE_ROWS),
}

export class TidePackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'

  public override description = "Solomon's Kingdom: The Tide Galleries pack (the third storey of the Tower)."

  protected override sense = (): boolean => false

  constructor() {
    super()
    window.ioc.whenReady<SolomonsKingdomPartsRegistry>(SOLOMONS_KINGDOM_PARTS_KEY, registry => {
      registry.add(TIDE_SUPPLIER)
      this.own(() => { registry.remove(TIDE_SUPPLIER.name) })
    })
  }
}

window.ioc.register('@diamondcoreprocessor.com/TidePackDrone', new TidePackDrone())
