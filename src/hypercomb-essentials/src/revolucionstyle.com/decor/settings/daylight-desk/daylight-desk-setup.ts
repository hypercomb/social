// revolucionstyle.com/decor/settings/daylight-desk/daylight-desk-setup.ts
//
// HOW A STAGE IS MADE IN THE DAYLIGHT DESK (CT2, stage/decor-stage.ts
// `DecorStageSetup`): the setting in the arrangement asked for, its shelf's
// rows laid for how many may wait there, lit by the light kit's own rig
// (look/light.ts `SETTING_LIGHT_RIG`, which builds the room from the
// setting it is handed and writes no lamp of its own), and the camera
// fitted to the room, so the composition is the picture. The desk draws
// nothing of itself (its box is the box artifact now, W3-R09), so there is
// nothing to bring first.

import type { DecorTier } from '../../kit/decor.js'
import { SETTING_LIGHT_RIG } from '../../look/light.js'
import type { DecorStageSetup } from '../../stage/decor-stage.js'
import type { StageArrival } from '../../stage/stage-room.js'
import { DAYLIGHT_DESK_FRAMING, daylightDeskArranged, deskWaiting, type DeskArrangementName } from './daylight-desk.js'

type Pixi3D = typeof import('@pixi/3d')

export interface DaylightDeskSetupOptions {
  /** Left out, jwize's composition. */
  readonly arrangement?: DeskArrangementName
  /** Left out, the top tier. */
  readonly tier?: DecorTier
  /** What will stand in the room, in the order it arrives: the shelf's rows
   *  are laid for how many of them may wait there. Left out, for
   *  `DESK_SHELF_LAID`. */
  readonly arrivals?: readonly StageArrival[]
}

/** Everything a stage in the daylight desk is made with, but its surface and
 *  its artifacts. */
export async function daylightDeskSetup(p3d: Pixi3D, options: DaylightDeskSetupOptions = {}): Promise<DecorStageSetup> {
  const waiting = options.arrivals ? deskWaiting(options.arrivals, options.arrangement) : undefined
  return {
    p3d,
    setting: daylightDeskArranged(options.arrangement, { waiting }),
    rig: SETTING_LIGHT_RIG,
    tier: options.tier,
    framing: DAYLIGHT_DESK_FRAMING,
  }
}
