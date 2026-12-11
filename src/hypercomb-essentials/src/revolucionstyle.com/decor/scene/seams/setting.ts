// revolucionstyle.com/decor/scene/seams/setting.ts
//
// SEAM (CT11): which setting the scene uses. Owner once its stage starts:
// W1-27, then W2-29.
//
// THE DAYLIGHT DESK, IN JWIZE'S COMPOSITION (owner decisions D-1 and D-27;
// the first of the two arrangements MS1 shows). The journal opens in the
// light room (settings/daylight-desk/): its own light, ground and exposure,
// the camera fitted to the room, and the room's look, which is the base
// daylight look. The evening lounge stays a setting a participant may choose
// (W2-29); it is never what the journal opens as.
//
// THE COMPOSITION. The header centred, the small cigar to its left with its
// smoke crossing the header, the sheet below, the pen in its tray, and every
// other object waiting in the box at the foot of the page until it is
// reached for. Which roles the arrangement sets out is the desk's own data
// (`setOut`); this seam keeps no list of roles. The stage is handed the
// arrangement as a room in which only those roles have a place: whatever
// stands in any other role finds no anchor there and waits on the shelf, by
// the contract's own rule for what has no room (stage/stage-room.ts
// `stageStandings`). So the layout seam, which stands each artifact by that
// rule, sets out exactly what the desk's own `deskStandings` sets out, and
// needs to know nothing of arrangements. (The contract has no word for an
// arrangement yet: asked for as a revision of CT1.)
//
// The box at the foot of the page is fitted to how many wait in it, as the
// desk asks (`daylightDeskSetup`, `arrivals`), and what the desk draws of
// itself is brought before the stage is made, so the box is there from the
// first frame.
//
// Each artifact's role is the registry's to say and the artifact's own to
// state (kit/decor.ts `decorRole`); nothing here switches on a word.

import {
  DECOR_SHELF, decorRole, type DecorAnchor, type DecorAnchorName, type DecorAnchors, type DecorArtifact, type DecorRole,
} from '../../kit/decor.js'
import { LOOK, type Look } from '../../look/journal-look.js'
import { daylightDeskSetup } from '../../settings/daylight-desk/daylight-desk-setup.js'
import { DAYLIGHT_DESK_NAME, DESK_ARRANGEMENT_DEFAULT } from '../../settings/daylight-desk/daylight-desk.js'
import { DecorStage, type DecorStageResult, type DecorStageSetting } from '../../stage/decor-stage.js'

export type SceneStage = DecorStage
export type SceneStageMade = DecorStageResult
export type SceneLook = Look

export interface SceneSetting {
  /** The word of the setting the scene stands in. */
  readonly name: string
  /** The look of that room: what the frame around the stage is painted in,
   *  so the frame and the room are one picture. */
  look(): SceneLook
  /** Make the stage the artifacts stand on, drawing into the surface. */
  stage(host: HTMLElement, artifacts: readonly DecorArtifact[]): Promise<SceneStageMade>
}

/** A setting that says which roles it sets out (the daylight desk does). */
type Arranged = DecorStageSetting & { readonly setOut?: readonly DecorRole[] }

/**
 * The room the stage is handed for an arrangement: the setting as it is,
 * with a place only for the roles it sets out, and the shelf. A setting
 * that names nothing set out sets out every role, and is handed as it is.
 */
function arrangedRoom(setting: Arranged): DecorStageSetting {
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

export const sceneSetting: SceneSetting = {
  name: DAYLIGHT_DESK_NAME,

  // The daylight look is the base look: the desk lays nothing over it.
  look: () => LOOK,

  stage: async (host, artifacts) => {
    const setup = await daylightDeskSetup(await import('@pixi/3d'), {
      arrangement: DESK_ARRANGEMENT_DEFAULT,
      arrivals: artifacts.map(artifact => ({ name: artifact.name, role: decorRole(artifact) })),
    })
    return DecorStage.create({ ...setup, setting: arrangedRoom(setup.setting) }, host, artifacts)
  },
}
