// revolucionstyle.com/decor/settings/pick/setting-rooms.ts
//
// HOW A CHOSEN ROOM IS STAGED: its look, and everything a stage is made with
// in it (its record, the rig that lights it, how the camera stands).
//
// A room is a setting in the decoration registry (kit/decor.ts
// `addSetting`), by its word, and only there: this file keeps no list of
// rooms. Its record says its light, ground, exposure, anchors and look; the
// stage is made from that record. A word the registry holds no room for is
// the daylight desk (D-1), the one room every journal can stand in.
//
// Two things a record cannot say yet are kept here until the contract says
// them (W1-20.3, asked for as a revision of CT1):
//
//   - the rig that lights it, where it is not the kit's own
//     (look/light.ts `SETTING_LIGHT_RIG`): the evening lounge tones its
//     light its own way (settings/evening-lounge/rig.ts). It is brought only
//     when the room is staged, so a journal that never stands there never
//     loads it;
//   - how the daylight desk is made, which fits the box at the foot of its
//     page to how many wait in it and brings what the desk draws of itself
//     before the stage is made (daylight-desk-setup.ts).
//
// THE ARRANGEMENT. A room that names the roles it sets out (`setOut`, the
// desk's composition) is handed to the stage with a place only for those
// roles and the shelf: whatever stands in another role finds no anchor and
// waits on the shelf, by the contract's own rule for what has no room
// (stage/stage-room.ts `stageStandings`). A room that names none sets out
// every role. Each artifact's role is its own to state (`decorRole`);
// nothing here switches on an artifact's word.

import {
  DECOR_SHELF, decorRole, type DecorAnchor, type DecorAnchorName, type DecorAnchors, type DecorArtifact, type DecorRole,
  type DecorSetting,
} from '../../kit/decor.js'
import { SETTING_LIGHT_RIG } from '../../look/light.js'
import { lookWith, type Look } from '../../look/journal-look.js'
import type { DecorStageRig, DecorStageSetting, DecorStageSetup } from '../../stage/decor-stage.js'
import { daylightDeskSetup } from '../daylight-desk/daylight-desk-setup.js'
import {
  DAYLIGHT_DESK_NAME, DESK_ARRANGEMENT_DEFAULT, daylightDesk, isDeskArrangement, type DeskArrangementName,
} from '../daylight-desk/daylight-desk.js'

type Pixi3D = typeof import('@pixi/3d')

/** A setting that says which roles it sets out (the daylight desk does). */
type Arranged = DecorStageSetting & { readonly setOut?: readonly DecorRole[] }

/**
 * The room the stage is handed for an arrangement: the setting as it is,
 * with a place only for the roles it sets out, and the shelf. A setting
 * that names nothing set out sets out every role, and is handed as it is.
 */
export function arrangedRoom(setting: Arranged): DecorStageSetting {
  const out = setting.setOut
  if (!out) return setting
  const anchors: Partial<Record<DecorAnchorName, DecorAnchor>> = {}
  for (const role of out) if (setting.anchors[role]) anchors[role] = setting.anchors[role]
  anchors[DECOR_SHELF] = setting.anchors[DECOR_SHELF]
  // Every anchor the stage is asked for is looked up before it is used
  // (stage/decor-stage.ts `stand`, `foresee`), so a room with fewer places
  // than the contract names stands what it has and shelves the rest.
  return Object.freeze({ ...setting, anchors: Object.freeze(anchors) as DecorAnchors })
}

/** A room, ready to be staged. */
export interface SettingRoom {
  /** Its word: the room the stage will stand in. */
  readonly name: string
  /** Its look: the base look with its overrides laid over it. The frame
   *  around the stage is painted in it, so the two are one picture. */
  readonly look: Look
  /** Everything the stage is made with in it, but its surface and its artifacts. */
  setup(p3d: Pixi3D, artifacts: readonly DecorArtifact[]): Promise<DecorStageSetup>
}

/** The rigs a room's record cannot carry (W1-20.3), by the room's word, each
 *  brought only when its room is staged. */
const RIGS: Readonly<Record<string, () => Promise<DecorStageRig>>> = Object.freeze({
  'evening-lounge': async () => (await import('../evening-lounge/rig.js')).eveningLoungeRig,
})

/** The rig a room is lit by: its own, where it has one, else the kit's. */
export const settingRig = async (word: string): Promise<DecorStageRig> =>
  Object.hasOwn(RIGS, word) ? RIGS[word]!() : SETTING_LIGHT_RIG

/** The daylight desk in an arrangement (D-1, D-27: jwize's composition
 *  unless the journal asks for the full desk), its shelf fitted to what
 *  waits on it. One of each. */
const DAYLIGHT = new Map<DeskArrangementName, SettingRoom>()
function daylightIn(arrangement: DeskArrangementName): SettingRoom {
  const kept = DAYLIGHT.get(arrangement)
  if (kept) return kept
  const room: SettingRoom = Object.freeze({
    name: DAYLIGHT_DESK_NAME,
    look: lookWith(daylightDesk.look),
    setup: async (p3d: Pixi3D, artifacts: readonly DecorArtifact[]): Promise<DecorStageSetup> => {
      const setup = await daylightDeskSetup(p3d, {
        arrangement,
        arrivals: artifacts.map(artifact => ({ name: artifact.name, role: decorRole(artifact) })),
      })
      return { ...setup, setting: arrangedRoom(setup.setting) }
    },
  })
  DAYLIGHT.set(arrangement, room)
  return room
}

/**
 * A room, ready to stage: `registered` is what the registry holds for the
 * word the journal keeps. The daylight desk where it holds nothing, in the
 * `arrangement` the journal asks for (its `setting` tile's), or jwize's
 * composition where it asks for none the desk keeps.
 */
export function settingRoom(registered?: DecorSetting, arrangement = ''): SettingRoom {
  if (!registered || registered.name === DAYLIGHT_DESK_NAME) {
    return daylightIn(isDeskArrangement(arrangement) ? arrangement : DESK_ARRANGEMENT_DEFAULT)
  }
  return {
    name: registered.name,
    look: lookWith(registered.look),
    setup: async p3d => ({ p3d, setting: arrangedRoom(registered), rig: await settingRig(registered.name), framing: 'room' }),
  }
}
