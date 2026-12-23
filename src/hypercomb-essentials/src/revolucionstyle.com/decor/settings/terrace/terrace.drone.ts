// revolucionstyle.com/decor/settings/terrace/terrace.drone.ts
//
// THE TERRACE'S ONE BEHAVIOUR: it adds the setting to the decoration
// registry (kit/registry.drone.ts), under its word, so whatever lists the
// rooms a journal may stand in (the setting chooser) finds it there, and no
// list of settings is kept anywhere else.
//
// The setting is data and small, so it is added whole. What it draws of
// itself, the table and the tiles, is made only when a room is made in it.
//
// It stays awake (no `renders`, no `wakesOn`), so the setting is there before
// anything asks which settings the registry holds.

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorRegistry } from '../../kit/decor.js'
import { terrace } from './terrace.js'

const TERRACE_DRONE_KEY = '@revolucionstyle.com/TerraceSettingDrone'

export class TerraceSettingDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Adds the afternoon terrace, a low stone-topped teak table out on a paved terrace, to the decoration registry as a setting a journal may stand in.'

  protected override sense = (): boolean => false
}

window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, registry => {
  registry.addSetting(terrace)
})

window.ioc.register(TERRACE_DRONE_KEY, new TerraceSettingDrone())
