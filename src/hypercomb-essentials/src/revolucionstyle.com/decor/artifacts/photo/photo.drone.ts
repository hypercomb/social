// revolucionstyle.com/decor/artifacts/photo/photo.drone.ts
//
// THE PHOTO FRAME'S ONE BEHAVIOUR: it offers the word `photo` to the
// decoration registry (kit/registry.drone.ts), with the role the frame
// stands in (`frame`) and the way to bring it.
//
// It is the only file of the frame that registers, and it brings none of the
// frame's code until the frame is wanted: photo-decor.ts is imported when
// the registry is asked to bring the word, never before. A hive that never
// opens the journal loads this small bee and nothing else of the frame.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered before
// anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'

const PHOTO_DRONE_KEY = '@revolucionstyle.com/PhotoDecorDrone'

export class PhotoDecorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the photo frame, which shows the entry\'s pictures of the smoke by signature, to the decoration registry, bringing it only when it is wanted.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.offer({
    name: 'photo',
    role: 'frame',
    load: async () => (await import('./photo-decor.js')).photoDecor,
  })
})

window.ioc.register(PHOTO_DRONE_KEY, new PhotoDecorDrone())
