// games/solomon/packs/kiln/kiln.drone.ts
//
// A pack of the Tower's content: the Kiln Halls, the second storey of the Tower. Loading this bee
// adds its supplier to the game's parts; switching it off on the hosts desk
// takes the supplier away, so its members leave the next climb. The member
// texts themselves arrive only when a climb asks for them.

import { Drone } from '@hypercomb/core'
import { SOLOMONS_KINGDOM_PARTS_KEY, type SolomonsKingdomPartsRegistry, type PartSupplier } from '../../parts/parts-registry.js'

const KILN_SUPPLIER: PartSupplier = {
  name: 'kiln',
  label: 'The Kiln Halls',
  path: 'games/solomon/packs/kiln',
  standing: 'pack',
  load: () => import('./kiln.rows.js').then(module => module.KILN_ROWS),
}

export class KilnPackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'

  public override description = "Solomon's Kingdom: The Kiln Halls pack (the second storey of the Tower)."

  protected override sense = (): boolean => false

  constructor() {
    super()
    window.ioc.whenReady<SolomonsKingdomPartsRegistry>(SOLOMONS_KINGDOM_PARTS_KEY, registry => {
      registry.add(KILN_SUPPLIER)
      this.own(() => { registry.remove(KILN_SUPPLIER.name) })
    })
  }
}

window.ioc.register('@diamondcoreprocessor.com/KilnPackDrone', new KilnPackDrone())
