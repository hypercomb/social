// revolucionstyle.com/decor/artifacts/brand/brand.drone.ts
//
// THE BAND BOOK'S ONE BEHAVIOUR: it offers the word `brand` to the
// decoration registry (kit/registry.drone.ts), as a prop, with the way to
// bring it. So the journal view's trait list picks the word up (scene/
// seams/traits.ts derives it from the registry), and a setting's prop
// anchor places it, with no setting, seal or queen edited.
//
// It is the only file of the band book that registers, and it brings none
// of its code until the band book is wanted: brand-decor.ts is imported when
// the registry is asked to bring the word, never before.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const BRAND_DRONE_KEY = '@revolucionstyle.com/BrandDecorDrone'

export class BrandDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s band book, the brand picker of the makers people wrote about, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'brand',
    role: 'prop',
    load: async () => (await import('./brand-decor.js')).brandDecor,
  })
})

window.ioc.register(BRAND_DRONE_KEY, new BrandDecorDrone())
