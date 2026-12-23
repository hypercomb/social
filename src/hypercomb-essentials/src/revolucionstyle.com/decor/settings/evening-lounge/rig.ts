// revolucionstyle.com/decor/settings/evening-lounge/rig.ts
//
// THE EVENING LOUNGE (W1-20): the room every artifact stood in until the
// daylight desk, kept whole as a setting a participant may choose (art
// direction section 1: never what the journal opens as). It is a full
// setting by the contract (CT1, kit/decor.ts `DecorSetting`): light, ground,
// exposure, an anchor for every role and the shelf, its look, its traits, and
// the word and name it is chosen by. It is lit by a rig that reads it (CT2,
// stage/decor-stage.ts `DecorStageRig`).
//
// THE MOOD IS THE ONE IT HAD. The record holds what the stage's own code held
// until 2026-12-09, number for number: the view's exposure, the warm air
// everywhere, one warm lamp from the front and one cool edge from behind so
// dark leaf separates from dark room, developed through the filmic curve the
// old room used. It names its colours by the look's own names, and its look is
// the evening look (look/journal-look.ts `EVENING_LOOK`, which holds the
// values the old room's code held). It draws nothing of itself: the old room
// had no desk, and the canvas stays clear where nothing is drawn, so the
// frame's own ground shows through. The frame is the evening room only when
// it is painted in this setting's look (scene/seams/chrome.ts `frame(look)`).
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
// THE ANCHORS: where each role stands, in metres from the middle of the room
// (x to the right, y up, z toward the viewer), every role of CT1 and the
// shelf. The composition is jwize's (D-27): the header centred, the cigar
// small on its left, the sheet below, the seals in a column to the sheet's
// right and the shelf beside them, where everything waits until it is
// reached for. Those five stand where today's page puts them at 1440 by 900
// (about 2009 pixels to the metre at the camera's distance), so the room
// framing and the page agree. (The cigar's room is as wide as it was and only
// as tall as a cigar lying down needs, so it keeps clear of the sheet's top
// corner: a cigar is drawn by its width, and is drawn the same size.) The
// rest is the lounge set out, each in room of its own and none over another
// (the spec measures it): the pen lies at the sheet's lower left, the prop
// (an ashtray, a glass) above it under the cigar, and down the far right the
// press beside the header's end, the stack of earlier sheets below it, and
// at the foot of that column the photo frame (CT1's `frame`: a thing that
// stands in the room, a picture of the smoke, never the room's backdrop). It
// is the size of a photo frame standing on a table, as the daylight desk's
// is, so a frame chosen in either room is drawn the same size.

import type * as P from '@pixi/3d'
import type { DecorLamp, DecorSetting } from '../../kit/decor.js'
import { EVENING_LOOK, toNumber } from '../../look/journal-look.js'
import type { DecorStageLit, DecorStageRig } from '../../stage/decor-stage.js'
import { WORLD_PER_METRE } from '../../stage/stage-room.js'
import { en as ENGLISH } from './words/words.json'

/** The key the lounge's name is said by in other languages. */
export const EVENING_LOUNGE_LABEL_KEY = 'journal.setting.evening-lounge'

/** One row of seals: a seal's room, and a step down the column. */
const SEAL_ROOM = { x: 0.029, y: 0.029 } as const
const SEAL_STEP = { x: 0, y: -0.0405, z: 0 } as const
/** The far right column: the press, the stack below it, the frame at its foot. */
const FAR_RIGHT = 0.235

/** The evening lounge, as data. */
export const eveningLounge: DecorSetting = {
  name: 'evening-lounge',
  label: ENGLISH[EVENING_LOUNGE_LABEL_KEY],
  labelKey: EVENING_LOUNGE_LABEL_KEY,
  light: {
    key: { color: 'lightKey', intensity: 3.1, from: { x: -0.0625, y: 0.109375, z: 0.125 } },
    rim: { color: 'lightRim', intensity: 1.5, from: { x: 0.078125, y: 0.046875, z: -0.125 } },
    air: { sky: 'lightSky', ground: 'lightBounce', intensity: 0.42 },
  },
  ground: { color: 'ground' },
  exposure: 1.15,
  anchors: {
    'header': { at: { x: 0, y: 0.153, z: 0 }, room: { x: 0.32, y: 0.045 } },
    'beside-header': { at: { x: -0.232, y: 0.157, z: 0 }, room: { x: 0.108, y: 0.06 } },
    'surface': { at: { x: -0.061, y: -0.046, z: 0 }, room: { x: 0.31, y: 0.325 } },
    'tool': { at: { x: -0.265, y: -0.13, z: 0 }, room: { x: 0.09, y: 0.06 } },
    'seal': { at: { x: 0.126, y: 0.0955, z: 0 }, room: SEAL_ROOM, step: SEAL_STEP },
    'prop': { at: { x: -0.265, y: -0.01, z: 0 }, room: { x: 0.09, y: 0.09 } },
    'stack': { at: { x: FAR_RIGHT, y: -0.06, z: 0 }, room: { x: 0.07, y: 0.1 }, step: { x: 0.004, y: 0.004, z: -0.002 } },
    'press': { at: { x: FAR_RIGHT, y: 0.13, z: 0 }, room: { x: 0.07, y: 0.07 } },
    'frame': { at: { x: FAR_RIGHT, y: -0.17, z: 0 }, room: { x: 0.07, y: 0.085 } },
    'shelf': { at: { x: 0.168, y: 0.0955, z: 0 }, room: SEAL_ROOM, step: SEAL_STEP },
  },
  look: EVENING_LOOK,
  traits: [],
}

/** The lamps a record hangs, in the order they are hung. */
const lampsOf = (setting: DecorStageLit['setting']): DecorLamp[] =>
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
