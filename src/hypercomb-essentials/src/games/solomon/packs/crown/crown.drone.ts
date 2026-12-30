// games/solomon/packs/crown/crown.drone.ts
//
// A pack of the Tower's content: the Lantern Crown, the top storey of the Tower. Loading this bee
// adds its supplier to the game's parts; switching it off on the hosts desk
// takes the supplier away, so its members leave the next climb. The member
// texts themselves arrive only when a climb asks for them.

import { Drone } from '@hypercomb/core'
import { SOLOMONS_KINGDOM_PARTS_KEY, type SolomonsKingdomPartsRegistry, type PartSupplier } from '../../parts/parts-registry.js'

const CROWN_SUPPLIER: PartSupplier = {
  name: 'crown',
  label: 'The Lantern Crown',
  path: 'games/solomon/packs/crown',
  standing: 'pack',
  load: () => import('./crown.rows.js').then(module => module.CROWN_ROWS),
}

export class CrownPackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'

  public override description = "Solomon's Kingdom: The Lantern Crown pack (the top storey of the Tower)."

  protected override sense = (): boolean => false

  constructor() {
    super()
    window.ioc.whenReady<SolomonsKingdomPartsRegistry>(SOLOMONS_KINGDOM_PARTS_KEY, registry => {
      registry.add(CROWN_SUPPLIER)
      this.own(() => { registry.remove(CROWN_SUPPLIER.name) })
    })
  }
}

window.ioc.register('@diamondcoreprocessor.com/CrownPackDrone', new CrownPackDrone())
