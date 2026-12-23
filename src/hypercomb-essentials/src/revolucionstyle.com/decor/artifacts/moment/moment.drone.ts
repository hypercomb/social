// revolucionstyle.com/decor/artifacts/moment/moment.drone.ts
//
// THE MOMENT'S ONE BEHAVIOUR: it offers the word `moment` to the decoration
// registry (kit/registry.drone.ts), as a prop, with the way to bring it. No
// seal holds the word; the moment is the first artifact to answer to it
// (CT6, journal/choices/choice-list.ts `ASPECT_WORDS`).
//
// It is the only file of the moment that registers, and it brings none of
// the moment's code until the moment is wanted: moment-decor.ts is imported
// when the registry is asked to bring the word, never before.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const MOMENT_DRONE_KEY = '@revolucionstyle.com/MomentDecorDrone'

export class MomentDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s moment, the experience picker, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'moment',
    role: 'prop',
    load: async () => (await import('./moment-decor.js')).momentDecor,
  })
})

window.ioc.register(MOMENT_DRONE_KEY, new MomentDecorDrone())
