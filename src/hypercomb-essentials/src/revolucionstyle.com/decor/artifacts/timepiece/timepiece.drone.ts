// revolucionstyle.com/decor/artifacts/timepiece/timepiece.drone.ts
//
// THE TIMEPIECE'S ONE BEHAVIOUR: it offers the word `timepiece` to the
// decoration registry (kit/registry.drone.ts), with the role the timepiece
// stands in (`prop`) and the way to bring it.
//
// It is the only file of the timepiece that registers, and it brings none of
// the timepiece's code until the timepiece is wanted: timepiece-decor.ts is
// imported when the registry is asked to bring the word, never before. A hive
// that never opens the journal loads this small bee and nothing else of it.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const TIMEPIECE_DRONE_KEY = '@revolucionstyle.com/TimepieceDecorDrone'

export class TimepieceDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the timepiece, which times a smoke and keeps its burn time in the entry, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'timepiece',
    role: 'prop',
    load: async () => (await import('./timepiece-decor.js')).timepieceDecor,
  })
})

window.ioc.register(TIMEPIECE_DRONE_KEY, new TimepieceDecorDrone())
