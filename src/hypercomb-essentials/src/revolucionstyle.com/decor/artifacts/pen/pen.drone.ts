// revolucionstyle.com/decor/artifacts/pen/pen.drone.ts
//
// THE PEN'S ONE BEHAVIOUR: it offers the word `pen` to the decoration
// registry (kit/registry.drone.ts), with the role the pen stands in (`tool`)
// and the way to bring it.
//
// It is the only file of the pen that registers, and it brings none of the
// pen's code until the pen is wanted: pen-decor.ts is imported when the
// registry is asked to bring the word, never before. A hive that never opens
// the journal loads this small bee and nothing else of the pen.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const PEN_DRONE_KEY = '@revolucionstyle.com/PenDecorDrone'

export class PenDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the fountain pen, the journal\'s first tool, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'pen',
    role: 'tool',
    load: async () => (await import('./pen-decor.js')).penDecor,
  })
})

window.ioc.register(PEN_DRONE_KEY, new PenDecorDrone())
