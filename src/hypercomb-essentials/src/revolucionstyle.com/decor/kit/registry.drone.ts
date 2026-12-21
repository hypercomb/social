// revolucionstyle.com/decor/kit/registry.drone.ts
//
// THE DECORATION REGISTRY'S BEE. It keeps the one registry the hive shares
// (decor.ts `DecorRegistry`, under `DECOR_REGISTRY_KEY`) and declares the
// journal's two layer slots: `page`, the signature of a written artifact's
// words, never the words; and `decor` (decor.ts
// `DECOR_SETTINGS_SLOT_DECLARATION`), the signature of a tile's settings
// document. Neither has a trigger: the scene commits a page itself, and a
// tile's settings change only when someone sets them.
//
// Every artifact offers itself here from its own small bee
// (artifacts/<word>/<word>.drone.ts), and the scene asks here which words
// something answers to. Neither holds the registry, so neither has to be
// loaded for the other to find it.
//
// It stays awake: it declares no `renders` and no `wakesOn`, so the startup
// barrel loads it (scripts/prepare.ts puts a side-effect module there unless
// it is a passive queen, a view sleeper or an effect sleeper). A scene that
// sleeps until its view is entered never leaves a slot unregistered, and an
// artifact's bee loaded before this one waits for it (`whenReady`).

import { Drone } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, DECOR_SETTINGS_SLOT_DECLARATION, DecorRegistry } from './decor.js'

const REGISTRY_DRONE_KEY = '@revolucionstyle.com/DecorRegistryDrone'
const SLOT_REGISTRY_KEY = '@diamondcoreprocessor.com/LayerSlotRegistry'

type SlotRegistryShape = { register(slot: { slot: string; triggers: readonly string[] }): void }

/** The layer slot a written artifact's tile keeps its words in, with no
 *  trigger: the scene commits it itself. */
const PAGE_SLOT_DECLARATION = Object.freeze({ slot: 'page', triggers: [] as string[] })

export class DecorRegistryDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'

  public override description =
    'Keeps the decoration registry every journal artifact offers itself to, and the layer slots the journal keeps its pages and its settings in.'

  protected override sense = (): boolean => false
}

window.ioc.register(DECOR_REGISTRY_KEY, new DecorRegistry())
window.ioc.whenReady<SlotRegistryShape>(SLOT_REGISTRY_KEY, slots => {
  slots.register(PAGE_SLOT_DECLARATION)
  slots.register(DECOR_SETTINGS_SLOT_DECLARATION)
})

window.ioc.register(REGISTRY_DRONE_KEY, new DecorRegistryDrone())
