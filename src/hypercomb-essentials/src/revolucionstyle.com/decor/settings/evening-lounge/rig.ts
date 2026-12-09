// revolucionstyle.com/decor/settings/evening-lounge/rig.ts
//
// THE EVENING LOUNGE: the room every artifact has stood in so far, kept as a
// setting (CT1, kit/decor.ts `DecorSettingRecord`) and lit by a rig that
// reads it (CT2, stage/decor-stage.ts `DecorStageRig`).
//
// THE RECORD (`eveningLounge`) holds what the stage's own code held until
// 2026-12-09, word for word: the view's exposure, the warm air everywhere,
// one warm lamp from the front and one cool edge from behind so dark leaf
// separates from dark room. It names its colours by the look's own names, and
// its look is the evening look (look/journal-look.ts `EVENING_LOOK`, which
// holds the same four values the code held). The canvas stays clear where
// nothing is drawn, so the frame's own ground shows through.
//
// THE RIG (`eveningLoungeRig`) makes the room from the record it is handed:
// the view (its tone, its exposure, its air), then, once the view is on the
// surface and its camera stands, the lamps: the key, a fill where there is
// one, the rim. So the room is lit by exactly the numbers it always was, and
// nothing here holds a colour.
//
// WHERE THE LAMPS HANG. A lamp's `from` is in metres, as every point of a
// setting is. These lamps are directional: only the direction from `from` to
// the middle of the room counts, and the points are the ones the lamps have
// always hung at in the world's own unit (stage/stage-room.ts), so they
// shine at exactly the angle they did.
//
// THE ANCHORS. Where each role stands, in metres from the middle of the room
// (x to the right, y up, z toward the viewer). The header, the thing beside
// it, the surface, the seals and the shelf are where today's page puts them
// at 1440 by 900 (about 2009 pixels to the metre at the camera's distance).
// The tool, the prop, the stack, the press and the frame have stood nowhere
// yet; theirs are places a reader would look for them, kept clear of the
// rest, until the lounge is set out again (W1-20).

import type * as P from '@pixi/3d'
import type { DecorLamp, DecorSettingRecord } from '../../kit/decor.js'
import { EVENING_LOOK, toNumber } from '../../look/journal-look.js'
import type { DecorStageLit, DecorStageRig } from '../../stage/decor-stage.js'
import { WORLD_PER_METRE } from '../../stage/stage-room.js'

/** One row of seals: a seal's room, and a step down the column. */
const SEAL_ROOM = { x: 0.029, y: 0.029 } as const
const SEAL_STEP = { x: 0, y: -0.0405, z: 0 } as const

/** The evening lounge, as data. */
export const eveningLounge: DecorSettingRecord = {
  name: 'evening-lounge',
  light: {
    key: { color: 'lightKey', intensity: 3.1, from: { x: -0.0625, y: 0.109375, z: 0.125 } },
    rim: { color: 'lightRim', intensity: 1.5, from: { x: 0.078125, y: 0.046875, z: -0.125 } },
    air: { sky: 'lightSky', ground: 'lightBounce', intensity: 0.42 },
  },
  ground: { color: 'ground' },
  exposure: 1.15,
  anchors: {
    'header': { at: { x: 0, y: 0.153, z: 0 }, room: { x: 0.32, y: 0.045 } },
    'beside-header': { at: { x: -0.232, y: 0.157, z: 0 }, room: { x: 0.108, y: 0.108 } },
    'surface': { at: { x: -0.061, y: -0.046, z: 0 }, room: { x: 0.31, y: 0.325 } },
    'tool': { at: { x: -0.27, y: -0.13, z: 0 }, room: { x: 0.09, y: 0.06 } },
    'seal': { at: { x: 0.126, y: 0.0955, z: 0 }, room: SEAL_ROOM, step: SEAL_STEP },
    'prop': { at: { x: -0.27, y: -0.01, z: 0 }, room: { x: 0.09, y: 0.09 } },
    'stack': { at: { x: 0.215, y: -0.06, z: 0 }, room: { x: 0.07, y: 0.1 }, step: { x: 0.004, y: 0.004, z: -0.002 } },
    'press': { at: { x: 0.215, y: 0.13, z: 0 }, room: { x: 0.07, y: 0.07 } },
    'frame': { at: { x: 0, y: 0, z: -0.05 }, room: { x: 0.62, y: 0.42 } },
    'shelf': { at: { x: 0.168, y: 0.0955, z: 0 }, room: SEAL_ROOM, step: SEAL_STEP },
  },
  look: EVENING_LOOK,
  traits: [],
}

/** The lamps a record hangs, in the order they are hung. */
const lampsOf = (setting: DecorSettingRecord): DecorLamp[] =>
  [setting.light.key, setting.light.fill, setting.light.rim].filter((lamp): lamp is DecorLamp => !!lamp)

/** What lights a room of the stage from a setting's record: the evening
 *  lounge's way, which reads whatever record it is handed. */
export const eveningLoungeRig: DecorStageRig = {
  // Clear where nothing is drawn: the frame behind the canvas is the ground.
  canvas: () => ({ backgroundAlpha: 0 }),

  view({ lib, setting, look }: DecorStageLit): P.View3D {
    const air = setting.light.air
    return new lib.View3D({
      autoResize: true,
      toneMapping: 'aces',
      exposure: setting.exposure,
      ...(air ? { environment: { skyColor: toNumber(look[air.sky]), groundColor: toNumber(look[air.ground]), intensity: air.intensity } } : {}),
    })
  },

  lamps({ lib, setting, look }: DecorStageLit, view: P.View3D): void {
    for (const lamp of lampsOf(setting)) {
      const hung = new lib.DirectionalLight({ color: toNumber(look[lamp.color]), intensity: lamp.intensity, castShadow: false, parent: view.root })
      hung.position.set(lamp.from.x * WORLD_PER_METRE, lamp.from.y * WORLD_PER_METRE, lamp.from.z * WORLD_PER_METRE)
      hung.lookAt({ x: 0, y: 0, z: 0 })
    }
  },
}
