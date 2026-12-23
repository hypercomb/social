// revolucionstyle.com/decor/artifacts/glass/glass.drone.ts
//
// THE GLASS'S ONE BEHAVIOUR: it offers the word `pairing` to the decoration
// registry (kit/registry.drone.ts), as a prop, with the way to bring it. The
// word was the pairing seal's (artifacts/seal/seals/pairing.ts); a dedicated
// artifact takes a word from its seal by registering for it, so the seal is
// not edited, and it stands again wherever the glass cannot be brought
// (CT1, kit/decor.ts `DecorRegistry`).
//
// It is the only file of the glass that registers, and it brings none of the
// glass's code until the glass is wanted: glass-decor.ts is imported when the
// registry is asked to bring the word, never before.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const GLASS_DRONE_KEY = '@revolucionstyle.com/GlassDecorDrone'

export class GlassDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s glass, the pairing, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'pairing',
    role: 'prop',
    load: async () => (await import('./glass-decor.js')).glassDecor,
  })
})

window.ioc.register(GLASS_DRONE_KEY, new GlassDecorDrone())
