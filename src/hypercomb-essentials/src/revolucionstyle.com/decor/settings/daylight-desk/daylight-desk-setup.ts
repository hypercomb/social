// revolucionstyle.com/decor/settings/daylight-desk/daylight-desk-setup.ts
//
// HOW A STAGE IS MADE IN THE DAYLIGHT DESK (CT2, stage/decor-stage.ts
// `DecorStageSetup`): the setting in the arrangement asked for, its box's
// row fitted to how many will wait in it, lit by the light kit's own rig
// (look/light.ts `SETTING_LIGHT_RIG`, which builds the room from the setting
// it is handed and writes no lamp of its own), and the camera fitted to the
// room, so the composition is the picture.
//
// It brings what the desk draws of itself first (daylight-desk.ts
// `readyDaylightDesk`), so the box is there from the first frame. Where
// that cannot be brought the stage is made all the same, and the room
// stands without its box: the objects still wait where the box is.

import type { DecorTier } from '../../kit/decor.js'
import { SETTING_LIGHT_RIG } from '../../look/light.js'
import type { DecorStageSetup } from '../../stage/decor-stage.js'
import type { StageArrival } from '../../stage/stage-room.js'
import { DAYLIGHT_DESK_FRAMING, daylightDeskArranged, deskWaiting, readyDaylightDesk, type DeskArrangementName } from './daylight-desk.js'

type Pixi3D = typeof import('@pixi/3d')

export interface DaylightDeskSetupOptions {
  /** Left out, jwize's composition. */
  readonly arrangement?: DeskArrangementName
  /** Left out, the top tier. */
  readonly tier?: DecorTier
  /** What will stand in the room, in the order it arrives: the box's row is
   *  fitted to how many of them wait in it. Left out, the row is at full
   *  size and holds `DESK_SHELF_HOLDS`. */
  readonly arrivals?: readonly StageArrival[]
}

/** Everything a stage in the daylight desk is made with, but its surface and
 *  its artifacts. */
export async function daylightDeskSetup(p3d: Pixi3D, options: DaylightDeskSetupOptions = {}): Promise<DecorStageSetup> {
  try { await readyDaylightDesk() } catch (error) { console.warn('[daylight-desk] the room stands without its box:', error) }
  const waiting = options.arrivals ? deskWaiting(options.arrivals, options.arrangement) : 0
  return {
    p3d,
    setting: daylightDeskArranged(options.arrangement, { waiting }),
    rig: SETTING_LIGHT_RIG,
    tier: options.tier,
    framing: DAYLIGHT_DESK_FRAMING,
  }
}
