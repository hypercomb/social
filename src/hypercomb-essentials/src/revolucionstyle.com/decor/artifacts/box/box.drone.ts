// revolucionstyle.com/decor/artifacts/box/box.drone.ts
//
// THE BOX'S ONE BEHAVIOUR: it offers the word `box` to the decoration
// registry (kit/registry.drone.ts), with the role it stands in (`prop`: the
// contract has no holder role) and the way to bring it.
//
// It is the only file of the box that registers, and it brings none of the
// box's code until the box is wanted: box-decor.ts is imported when the
// registry is asked to bring the word, never before. A hive that never opens
// the journal loads this small bee and nothing else of the box.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const BOX_DRONE_KEY = '@revolucionstyle.com/BoxDecorDrone'

export class BoxDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the box, a lined wooden box whose places hold small things of one kind, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'box',
    role: 'prop',
    load: async () => (await import('./box-decor.js')).boxDecor,
  })
})

window.ioc.register(BOX_DRONE_KEY, new BoxDecorDrone())
