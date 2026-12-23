// revolucionstyle.com/decor/settings/humidor-room/humidor-room.drone.ts
//
// THE HUMIDOR ROOM'S ONE BEHAVIOUR: it adds the setting to the decoration
// registry (kit/registry.drone.ts), under its word, so whatever lists the
// rooms a journal may stand in (the setting chooser) finds it there, and no
// list of settings is kept anywhere else.
//
// The setting is data and small, so it is added whole. What it draws of
// itself (the table and the cabinet) is made only when a room is made in it.
//
// It stays awake (no `renders`, no `wakesOn`), so the setting is there before
// anything asks which settings the registry holds.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'
import { humidorRoom } from './humidor-room.js'

const HUMIDOR_ROOM_DRONE_KEY = '@revolucionstyle.com/HumidorRoomSettingDrone'

export class HumidorRoomSettingDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Adds the humidor room, a walk-in humidor in warm light with a tasting table and a cedar cabinet, to the decoration registry as a setting a journal may stand in.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.addSetting(humidorRoom)
})

window.ioc.register(HUMIDOR_ROOM_DRONE_KEY, new HumidorRoomSettingDrone())
