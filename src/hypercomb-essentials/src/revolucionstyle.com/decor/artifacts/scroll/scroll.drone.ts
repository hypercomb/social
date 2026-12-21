// revolucionstyle.com/decor/artifacts/scroll/scroll.drone.ts
//
// THE SCROLL'S ONE BEHAVIOUR: it offers the word `scroll` to the decoration
// registry (kit/registry.drone.ts), with the role the scroll stands in and
// the way to bring it.
//
// It is the only file of the scroll that registers, and it brings none of
// the scroll's code until the scroll is wanted: scroll-decor.ts is imported
// when the registry is asked to bring the word, never before. A hive that
// never opens the journal loads this small bee and nothing else of the
// scroll.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const SCROLL_DRONE_KEY = '@revolucionstyle.com/ScrollDecorDrone'

export class ScrollDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s parchment scroll to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'scroll',
    role: 'surface',
    load: async () => (await import('./scroll-decor.js')).scrollDecor,
  })
})

window.ioc.register(SCROLL_DRONE_KEY, new ScrollDecorDrone())
