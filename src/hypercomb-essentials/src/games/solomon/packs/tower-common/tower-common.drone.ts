// games/solomon/packs/tower-common/tower-common.drone.ts
//
// A pack of the Tower's content: the Tower, its landing, its Vault, its offers and its charms. Loading this bee
// adds its supplier to the game's parts; switching it off on the hosts desk
// takes the supplier away, so its members leave the next climb. The member
// texts themselves arrive only when a climb asks for them.

import { Drone } from '@hypercomb/core'
import { SOLOMONS_KINGDOM_PARTS_KEY, type SolomonsKingdomPartsRegistry, type PartSupplier } from '../../parts/parts-registry.js'

const TOWER_COMMON_SUPPLIER: PartSupplier = {
  name: 'tower-common',
  label: 'The Tower',
  path: 'games/solomon/packs/tower-common',
  standing: 'pack',
  load: () => import('./tower-common.rows.js').then(module => module.TOWER_COMMON_ROWS),
}

export class TowerCommonPackDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'

  public override description = "Solomon's Kingdom: The Tower pack (its landing, its Vault, its offers and its charms)."

  protected override sense = (): boolean => false

  constructor() {
    super()
    window.ioc.whenReady<SolomonsKingdomPartsRegistry>(SOLOMONS_KINGDOM_PARTS_KEY, registry => {
      registry.add(TOWER_COMMON_SUPPLIER)
      this.own(() => { registry.remove(TOWER_COMMON_SUPPLIER.name) })
    })
  }
}

window.ioc.register('@diamondcoreprocessor.com/TowerCommonPackDrone', new TowerCommonPackDrone())
