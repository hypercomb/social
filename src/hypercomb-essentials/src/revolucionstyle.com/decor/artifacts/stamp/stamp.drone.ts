// revolucionstyle.com/decor/artifacts/stamp/stamp.drone.ts
//
// THE STAMP'S ONE BEHAVIOUR: it offers the word `stamp` to the decoration
// registry (kit/registry.drone.ts), as the press, with the way to bring it.
//
// It is the only file of the stamp that registers, and it brings none of the
// stamp's code until the stamp is wanted: stamp-decor.ts is imported when
// the registry is asked to bring the word, never before.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const STAMP_DRONE_KEY = '@revolucionstyle.com/StampDecorDrone'

export class StampDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s stamp, the press that posts an entry with the card that says who can read it, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'stamp',
    role: 'press',
    load: async () => (await import('./stamp-decor.js')).stampDecor,
  })
})

window.ioc.register(STAMP_DRONE_KEY, new StampDecorDrone())
