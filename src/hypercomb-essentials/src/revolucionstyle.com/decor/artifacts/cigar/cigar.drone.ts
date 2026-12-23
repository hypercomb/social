// revolucionstyle.com/decor/artifacts/cigar/cigar.drone.ts
//
// THE CIGAR'S ONE BEHAVIOUR: it offers the word `cigar` to the decoration
// registry (kit/registry.drone.ts), with the role the cigar stands in and the
// way to bring it.
//
// It is the only file of the cigar that registers, and it brings none of the
// cigar's code until the cigar is wanted: cigar-decor.ts is imported when the
// registry is asked to bring the word, never before. A hive that never opens
// the journal loads this small bee and nothing else of the cigar.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const CIGAR_DRONE_KEY = '@revolucionstyle.com/CigarDecorDrone'

export class CigarDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s lit cigar to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'cigar',
    role: 'beside-header',
    load: async () => (await import('./cigar-decor.js')).cigarDecor,
  })
})

window.ioc.register(CIGAR_DRONE_KEY, new CigarDecorDrone())
