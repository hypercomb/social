// revolucionstyle.com/decor/artifacts/cutter/cutter.drone.ts
//
// THE CUTTER'S ONE BEHAVIOUR: it offers the word `cut` to the decoration
// registry (kit/registry.drone.ts), as a prop, with the way to bring it. The
// view's trait list is derived from the registry (scene/seams/traits.ts), so
// offering the word is all it takes for the journal to ask for the cutter,
// and the setting's prop anchor places it: no setting, seal or queen is
// edited for it.
//
// It is the only file of the cutter that registers, and it brings none of
// the cutter's code until the cutter is wanted: cutter-decor.ts is imported
// when the registry is asked to bring the word, never before. A hive that
// never opens the journal loads this small bee and nothing else of it.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const CUTTER_DRONE_KEY = '@revolucionstyle.com/CutterDecorDrone'

export class CutterDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s cigar cutter, which says how the cigar was cut, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'cut',
    role: 'prop',
    load: async () => (await import('./cutter-decor.js')).cutterDecor,
  })
})

window.ioc.register(CUTTER_DRONE_KEY, new CutterDecorDrone())
