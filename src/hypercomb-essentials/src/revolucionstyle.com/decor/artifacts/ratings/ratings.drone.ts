// revolucionstyle.com/decor/artifacts/ratings/ratings.drone.ts
//
// The bee that offers the ratings board to the scene's registry. It offers a
// loader, never the board: nothing of the board (nor the 3D library it is
// made with) is loaded until the scene asks for the word `ratings`.
//
// It offers its own word only. It never offers `burn` or `draw`: those are
// the seals' words, and the seals keep their answers there (plan 9.3).

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const RATINGS_DRONE_KEY = '@revolucionstyle.com/RatingsDecorDrone'

export class RatingsDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  public override description = 'Offers the journal its ratings board: four marks set by hand, kept as numbers in the entry.'
  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({ name: 'ratings', role: 'prop', load: async () => (await import('./ratings-decor.js')).ratingsDecor })
})

window.ioc.register(RATINGS_DRONE_KEY, new RatingsDecorDrone())
