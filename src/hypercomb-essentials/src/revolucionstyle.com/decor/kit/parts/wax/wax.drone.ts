// revolucionstyle.com/decor/kit/parts/wax/wax.drone.ts
//
// THE WAX MARK'S ONE BEHAVIOUR: it offers the word `wax` to the decoration
// registry (kit/registry.drone.ts), as a prop, with the way to bring it. So a
// pressed seal of wax can lie on a tile of its own and be swapped by that
// tile's code (D-38), and the journal view's trait list picks the word up
// from the registry, with no setting, seal or queen edited.
//
// It is the only file of the wax mark that registers, and it brings none of
// its code until the mark is wanted: wax-decor.ts is imported when the
// registry is asked to bring the word, never before. The mark's other forms
// (wax-paint.ts, wax-shape.ts, wax-page.ts) are plain parts other things
// import; this bee does not.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../decor.js'

const WAX_DRONE_KEY = '@revolucionstyle.com/WaxDecorDrone'

export class WaxDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s wax mark, a drop of the house\'s red wax pressed with a die, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'wax',
    role: 'prop',
    load: async () => (await import('./wax-decor.js')).waxDecor,
  })
})

window.ioc.register(WAX_DRONE_KEY, new WaxDecorDrone())
