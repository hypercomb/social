// revolucionstyle.com/decor/settings/pick/pick.drone.ts
//
// THE SETTING CHOOSER'S ONE BEHAVIOUR: it offers the word `setting` to the
// decoration registry (kit/registry.drone.ts), so the journal asks for its
// room as one of its traits, once there is a room to choose.
//
// A ROOM IS CHOSEN ONLY WHERE THERE IS A CHOICE. Until the registry holds a
// second room beside the daylight desk, nothing is offered: no card stands
// in the journal whose press could change nothing. The moment a module adds
// a room (`addSetting`), the word is offered, the trait list hears it, and
// the card comes into every journal.
//
// THE EVENING LOUNGE IS HELD BACK (wave2-owed W1-20.11, review of W2-29).
// This bee does not add it, so no journal can be stood in it yet, because
// two things it needs are not in the scene: the scene lends every artifact
// the room's look (`DecorScene.look`; until then they paint daylight ink on
// its dark ground, the header at 2.2 to 2.8:1), and the scene is made again
// when a room is chosen (`sceneSetting.watch`, and the chosen room in the
// scene's rebuild key). When both have landed, adding the lounge is one line
// in this bee's `whenReady`:
//
//   void import('../evening-lounge/rig.js').then(({ eveningLounge }) => registry.addSetting(eveningLounge))
//
// Even then the chooser deals only the rooms the scene can show at once
// (scene/seams/setting.ts `showable`).
//
// It is the only file of the chooser that registers, and it is small: the
// room card's code (setting-pick-decor.ts) is imported only when the
// registry is asked to bring the word, and the chooser's (setting-chooser.ts)
// only when the card is pressed. A hive that never opens the journal loads
// this bee and the word's few constants, nothing else of it.
//
// It stays awake (no `renders`, no `wakesOn`), so the word is offered as soon
// as there is a choice, before anything asks which words the registry answers to.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'
import { SETTING_WORD } from './setting-word.js'

const SETTING_PICK_DRONE_KEY = '@revolucionstyle.com/SettingPickDrone'

/** How many rooms make a choice. */
const ROOMS_TO_CHOOSE = 2

export class SettingPickDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Offers the journal\'s room card to the decoration registry once there is more than one room a journal can stand in.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  let offered = false
  const offer = (): void => {
    if (offered || registry.settings().length < ROOMS_TO_CHOOSE) return
    offered = true
    registry.removeEventListener('change', offer)
    registry.offer({
      name: SETTING_WORD,
      role: 'prop',
      load: async () => (await import('./setting-pick-decor.js')).settingPickDecor,
    })
  }
  registry.addEventListener('change', offer)
  offer()
})

window.ioc.register(SETTING_PICK_DRONE_KEY, new SettingPickDrone())
