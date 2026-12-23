// revolucionstyle.com/decor/artifacts/drawer/drawer.drone.ts
//
// THE DRAWER'S ONE BEHAVIOUR: it offers the word `drawer` to the decoration
// registry (kit/registry.drone.ts), with the role it stands in (`prop`: the
// contract has no holder role) and the way to bring it.
//
// It is the only file of the drawer that registers, and it brings none of
// the drawer's code until the drawer is wanted: drawer-decor.ts is imported
// when the registry is asked to bring the word, never before. A hive that
// never opens the journal loads this small bee and nothing else of it.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const DRAWER_DRONE_KEY = '@revolucionstyle.com/DrawerDecorDrone'

export class DrawerDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the drawer, a drawer with a brass pull that holds many things in rows and pages, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'drawer',
    role: 'prop',
    load: async () => (await import('./drawer-decor.js')).drawerDecor,
  })
})

window.ioc.register(DRAWER_DRONE_KEY, new DrawerDecorDrone())
