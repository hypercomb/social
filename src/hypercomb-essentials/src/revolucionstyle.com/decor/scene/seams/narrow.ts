// revolucionstyle.com/decor/scene/seams/narrow.ts
//
// SEAM (CT11): the arrangement at phone width. Owner once its stage starts:
// W2-19.
//
// Pass-through today: the layout's own arrangement stands at every width
// (seams/layout.ts already drops the shelf's names below 620 pixels).

import type { SceneArrangement, SceneRoom } from './layout.js'

export interface SceneNarrow {
  /** The arrangement to show, given the one the layout made. */
  arrange(arrangement: SceneArrangement, room: SceneRoom): SceneArrangement
}

export const sceneNarrow: SceneNarrow = {
  arrange: arrangement => arrangement,
}
