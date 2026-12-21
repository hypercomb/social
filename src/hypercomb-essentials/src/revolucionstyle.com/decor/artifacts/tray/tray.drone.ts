// revolucionstyle.com/decor/artifacts/tray/tray.drone.ts
//
// THE TRAY'S ONE BEHAVIOUR: it offers the word `tray` to the decoration
// registry (kit/registry.drone.ts), with the role it stands in (`prop`: the
// contract has no holder role) and the way to bring it.
//
// It is the only file of the tray that registers, and it brings none of the
// tray's code until the tray is wanted: tray-decor.ts is imported when the
// registry is asked to bring the word, never before. A hive that never opens
// the journal loads this small bee and nothing else of the tray.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const TRAY_DRONE_KEY = '@revolucionstyle.com/TrayDecorDrone'

export class TrayDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the tray, a shallow dish a few tools rest in, each in a seat of its own, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'tray',
    role: 'prop',
    load: async () => (await import('./tray-decor.js')).trayDecor,
  })
})

window.ioc.register(TRAY_DRONE_KEY, new TrayDecorDrone())
