// revolucionstyle.com/decor/artifacts/header/header.drone.ts
//
// THE HEADER'S ONE BEHAVIOUR: it offers the word `header` to the decoration
// registry (kit/registry.drone.ts), with the role the header stands in and
// the way to bring it.
//
// It is the only file of the header that registers, and it brings none of
// the header's code until the header is wanted: header-decor.ts is imported
// when the registry is asked to bring the word, never before. A hive that
// never opens the journal loads this small bee and nothing else of the
// header.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const HEADER_DRONE_KEY = '@revolucionstyle.com/HeaderDecorDrone'

export class HeaderDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s header, the entry\'s title and date painted into the scene, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'header',
    role: 'header',
    load: async () => (await import('./header-decor.js')).headerDecor,
  })
})

window.ioc.register(HEADER_DRONE_KEY, new HeaderDecorDrone())
