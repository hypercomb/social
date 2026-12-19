// revolucionstyle.com/decor/scene/seams/narrow.ts
//
// SEAM (CT11): the arrangement at phone width. Owner: W2-19.
//
// THE ROOM, HELD UPRIGHT OR NARROW. Where the stage fits its camera to the
// room (`framing` 'room'), and the surface is taller than it is wide, narrow,
// or a phone on its side (narrow/narrow-plan.ts `isNarrow`), the desk fitted
// by its width is drawn small in a band across the middle and the things in
// its box are too small and too close to press one at a time. There the room
// is laid out afresh for a hand holding a phone (narrow-plan.ts): the header
// line at the top with the cigar immediately left of the header, the sheet
// under it, everything waiting laid together in rows under the sheet (the
// seals as they lie in their box on the desk; down the margins only where
// rows cannot fit), and the pen under the rows or beside them, each thing at
// least a finger's reach across.
//
// Every artifact is then given a SPOT rather than an anchor: the stage draws
// it there, at that size, on the plane its room stands on, and the reach
// layer lays its handle over that spot, so where a finger lands and what it
// presses agree. With nothing standing at an anchor the stage's camera reads
// the page (stage-room.ts `roomLens` with nothing standing), so the spots are
// the picture. Widened again past the narrow figures, the layout's own
// arrangement stands every artifact at its anchor again.
//
// The names beside the shelf are not shown here (they need a width a phone
// does not have); the names the layout showed are taken away, and each
// thing's name stays on its handle for the keys and assistive tools.
//
// THE PAGE (any other framing) is left as the layout made it: it already
// stands what is carried down the right side a finger's size apart, and the
// characterisation specs hold it there.

import { planNarrow, isNarrow, type NarrowThing } from '../narrow/narrow-plan.js'
import type { SceneArrangement, ScenePlacement, SceneRoom } from './layout.js'

export interface SceneNarrow {
  /** The arrangement to show, given the one the layout made. */
  arrange(arrangement: SceneArrangement, room: SceneRoom): SceneArrangement
}

/** One rem in CSS pixels, as the reader set it; 16 where it cannot be read. */
function remPx(): number {
  const root = typeof document !== 'undefined' ? document.documentElement : null
  const size = root && typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(root).fontSize) : NaN
  return Number.isFinite(size) && size > 0 ? size : 16
}

export const sceneNarrow: SceneNarrow = {
  arrange(arrangement, room) {
    // Only the room, and only a room with a shelf: a lone artifact fills
    // the surface as the layout gave it.
    if (room.stage.framing !== 'room' || !arrangement.shelved) return arrangement
    const width = room.host.clientWidth, height = room.host.clientHeight
    if (!isNarrow(width, height)) return arrangement

    // Everything the layout placed, in the order it placed them, and then
    // anything on the stage it did not, so nothing is left where it was.
    // What the layout set aside (a holder with nothing to hold, W3-R10) is
    // laid in no row; the rest of what stands is.
    const aside = arrangement.aside ?? []
    const order: string[] = arrangement.placements.map(placed => placed.name)
    for (const name of room.stage.names) if (!order.includes(name) && !aside.includes(name)) order.push(name)
    const things: NarrowThing[] = []
    for (const name of order) {
      const shape = room.stage.shape(name)
      if (shape) things.push({ name, role: room.roleOf(name), shape })
    }

    const header = room.header
    const plan = planNarrow({
      width,
      height,
      headerTop: header.offsetTop,
      headerWidth: header.offsetWidth,
      headerHeight: header.offsetHeight,
      rem: remPx(),
    }, things)
    if (!plan) return arrangement

    const planned = new Set(plan.spots.map(each => each.name))
    // What could not be measured keeps the layout's spot, without a name and
    // not at an anchor: one thing standing would fit the camera to itself.
    const kept: ScenePlacement[] = arrangement.placements
      .filter(placed => !planned.has(placed.name))
      .map(({ name, spot }) => ({ name, spot }))
    return {
      headerLeft: plan.headerLeft,
      placements: [...plan.spots.map(({ name, spot }) => ({ name, spot })), ...kept],
      shelved: true,
      ...(aside.length ? { aside } : {}),
    }
  },
}
