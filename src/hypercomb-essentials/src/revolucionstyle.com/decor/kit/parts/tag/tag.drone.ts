// revolucionstyle.com/decor/kit/parts/tag/tag.drone.ts
//
// THE TAG'S ONE BEHAVIOUR: it offers the word `tag` to the decoration
// registry (kit/registry.drone.ts), as a prop, with the way to bring it. So a
// paper tag can stand on a tile of its own and be swapped by that tile's code
// (D-38), and the journal view's trait list picks the word up from the
// registry, with no setting, seal or queen edited.
//
// It is the only file of the tag that registers, and it brings none of its
// code until the tag is wanted: tag-decor.ts is imported when the registry is
// asked to bring the word, never before. The tag's two forms (tag-page.ts,
// tag-paint.ts) are plain parts other things import; this bee does not.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../decor.js'

const TAG_DRONE_KEY = '@revolucionstyle.com/TagDecorDrone'

export class TagDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s paper tag, a slip of manila with a word on it, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'tag',
    role: 'prop',
    load: async () => (await import('./tag-decor.js')).tagDecor,
  })
})

window.ioc.register(TAG_DRONE_KEY, new TagDecorDrone())
