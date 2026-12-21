// revolucionstyle.com/decor/settings/daylight-desk/daylight-desk.drone.ts
//
// THE DAYLIGHT DESK'S ONE BEHAVIOUR: it adds the setting to the decoration
// registry (kit/registry.drone.ts), under its word, so whatever lists the
// rooms a journal may stand in (the setting chooser, W2-29) finds it there,
// and no list of settings is kept anywhere else. It is added in jwize's
// composition (D-27), the arrangement the journal opens in; the full desk is
// the same setting set out (daylight-desk.ts `daylightDeskArranged`).
//
// The setting is data and small, so it is added whole. What it draws of
// itself, the box at the foot of the page that is its shelf, is brought only
// when a room is made in it.
//
// It stays awake (no `renders`, no `wakesOn`), so the setting is there before
// anything asks which settings the registry holds.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'
import { daylightDesk } from './daylight-desk.js'

const DAYLIGHT_DESK_DRONE_KEY = '@revolucionstyle.com/DaylightDeskSettingDrone'

export class DaylightDeskSettingDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Adds the daylight desk, the light room the journal opens in, to the decoration registry as a setting a journal may stand in.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.addSetting(daylightDesk)
})

window.ioc.register(DAYLIGHT_DESK_DRONE_KEY, new DaylightDeskSettingDrone())
