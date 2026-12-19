// revolucionstyle.com/decor/kit/parts/card/card.drone.ts
//
// THE CARD'S ONE BEHAVIOUR: it offers the word `card` to the decoration
// registry (kit/registry.drone.ts), as a prop, with the way to bring it. So
// a card can stand on a tile of its own and be swapped by that tile's code
// (D-38), and the journal view's trait list picks the word up from the
// registry, with no setting, seal or queen edited.
//
// It is the only file of the card that registers, and it brings none of its
// code until the card is wanted: card-decor.ts is imported when the registry
// is asked to bring the word, never before. The page's card (card.ts), the
// card's body (card-body.ts) and its faces (card-face.ts) are plain parts
// other things import; this bee does not.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.
//
// NOT YET STARTED BY THE HIVE. Where no provider says which traits a view
// declares, the scene stands every word the registry offers
// (scene/seams/traits.ts), so offering `card` now would stand a blank card
// no tile asked for in every journal room. This bee joins the side-effect
// list once the journal view declares its traits or the room's holders
// (W3-R10) exist; until then the specs import it directly.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../decor.js'

const CARD_DRONE_KEY = '@revolucionstyle.com/CardDecorDrone'

export class CardDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s paper card, with its words, its picture and its back, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'card',
    role: 'prop',
    load: async () => (await import('./card-decor.js')).cardDecor,
  })
})

window.ioc.register(CARD_DRONE_KEY, new CardDecorDrone())
