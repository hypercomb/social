// revolucionstyle.com/decor/artifacts/lighter/lighter.drone.ts
//
// THE LIGHTER'S ONE BEHAVIOUR: it offers the word `light` to the decoration
// registry (kit/registry.drone.ts), with the role the lighter stands in
// (`prop`, a thing on the desk beside the page) and the way to bring it.
//
// It is the only file of the lighter that registers, and it brings none of
// the lighter's code until the lighter is wanted: lighter-decor.ts is
// imported when the registry is asked to bring the word, never before. A hive
// that never opens the journal loads this small bee and nothing else of it.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const LIGHTER_DRONE_KEY = '@revolucionstyle.com/LighterDecorDrone'

export class LighterDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the lighter, which strikes a flame and says how the cigar was lit, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'light',
    role: 'prop',
    load: async () => (await import('./lighter-decor.js')).lighterDecor,
  })
})

window.ioc.register(LIGHTER_DRONE_KEY, new LighterDecorDrone())
