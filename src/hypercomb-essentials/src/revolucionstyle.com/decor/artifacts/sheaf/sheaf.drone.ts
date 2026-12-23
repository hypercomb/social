// revolucionstyle.com/decor/artifacts/sheaf/sheaf.drone.ts
//
// THE SHEAF'S ONE BEHAVIOUR: it offers the word `sheaf` to the decoration
// registry (kit/registry.drone.ts), as a stack, with the way to bring it.
//
// It is the only file of the sheaf that registers, and it brings none of the
// sheaf's code until the sheaf is wanted: sheaf-decor.ts is imported when the
// registry is asked to bring the word, never before.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const SHEAF_DRONE_KEY = '@revolucionstyle.com/SheafDecorDrone'

export class SheafDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s sheaf of earlier sheets to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'sheaf',
    role: 'stack',
    load: async () => (await import('./sheaf-decor.js')).sheafDecor,
  })
})

window.ioc.register(SHEAF_DRONE_KEY, new SheafDecorDrone())
