// revolucionstyle.com/decor/artifacts/humidor/humidor.drone.ts
//
// THE HUMIDOR'S ONE BEHAVIOUR: it offers the word `humidor` to the
// decoration registry (kit/registry.drone.ts), as a prop, with the way to
// bring it. The word was the humidor seal's (artifacts/seal/seals/
// humidor.ts); a dedicated artifact takes a word from its seal by
// registering for it, so the seal is not edited, and it stands again
// wherever the humidor cannot be brought (kit/decor.ts `DecorRegistry`).
//
// It is the only file of the humidor that registers, and it brings none of
// the humidor's code until the humidor is wanted: humidor-decor.ts is
// imported when the registry is asked to bring the word, never before.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const HUMIDOR_DRONE_KEY = '@revolucionstyle.com/HumidorDecorDrone'

export class HumidorDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s humidor, the cigar picker, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'humidor',
    role: 'prop',
    load: async () => (await import('./humidor-decor.js')).humidorDecor,
  })
})

window.ioc.register(HUMIDOR_DRONE_KEY, new HumidorDecorDrone())
