// revolucionstyle.com/decor/artifacts/ashtray/ashtray.drone.ts
//
// THE ASHTRAY'S ONE BEHAVIOUR: it offers the word `ashtray` to the decoration
// registry (kit/registry.drone.ts), with the role the ashtray stands in
// (`prop`) and the way to bring it.
//
// It is the only file of the ashtray that registers, and it brings none of
// the ashtray's code until the ashtray is wanted: ashtray-decor.ts is
// imported when the registry is asked to bring the word, never before. A hive
// that never opens the journal loads this small bee and nothing else of it.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const ASHTRAY_DRONE_KEY = '@revolucionstyle.com/AshtrayDecorDrone'

export class AshtrayDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the ashtray, where the cigar rests and the ash falls, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'ashtray',
    role: 'prop',
    load: async () => (await import('./ashtray-decor.js')).ashtrayDecor,
  })
})

window.ioc.register(ASHTRAY_DRONE_KEY, new AshtrayDecorDrone())
