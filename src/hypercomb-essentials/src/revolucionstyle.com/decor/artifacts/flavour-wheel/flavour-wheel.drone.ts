// revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel.drone.ts
//
// THE FLAVOUR WHEEL'S ARTIFACT BEE: it offers the wheel, as a thing in the
// room and on the shelf, to the decoration registry (kit/registry.drone.ts),
// under the flavour seal's own word and in the role of a prop, with the way
// to bring it. A dedicated artifact for a word stands in the seal's place
// (kit/decor.ts `DecorRegistry`): the seal is superseded by this offer and
// never edited.
//
// It is the only file of the wheel's artifact that registers, and it brings
// none of its code until it is wanted: the maker (flavour-wheel-decor.ts) is
// imported when the registry is asked to bring the word, never before.
//
// THE WORD IS THE WHEEL'S (D-29: the hive's spelling wins over the code's).
// It is read from the wheel's own list (wheel/flavor-data.ts `FLAVOUR_WORD`),
// the word the seal and the choices seam answer to, so the three never part.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'
import { FLAVOUR_WORD } from '../../../wheel/flavor-data.js'

const FLAVOUR_WHEEL_DRONE_KEY = '@revolucionstyle.com/FlavourWheelDecorDrone'

export class FlavourWheelDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the flavour wheel, a paper wheel on a brass rivet, to the decoration registry in the flavour seal\'s place, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: FLAVOUR_WORD,
    role: 'prop',
    load: async () => (await import('./flavour-wheel-decor.js')).flavourWheelDecor,
  })
})

window.ioc.register(FLAVOUR_WHEEL_DRONE_KEY, new FlavourWheelDecorDrone())
