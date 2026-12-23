// games/solomon/places/island-ways.ts
//
// New ways into places from the island, added after the Tower so every
// older encounter keeps its position: a stair up into the Spine, the
// chart-house door in Lanternwick, and a deer track into Whisperwood. Each
// stands on legal ground, can be walked to from the start, and sits at
// least five cells from anything older. Plain data.

import type { StorySeat } from './place.js'
import type { WorldArea, WorldDoor } from './rpg-overworld.js'

export const ISLAND_WAY_DOORS: readonly WorldDoor[] = [
  {
    kind: 'door', id: 'spine-stair', name: 'The Spine Stair', subtitle: 'A switchback stair up into the mountains',
    x: 120.5, y: 49.5, look: 'pass', empty: 'The stair climbs into cloud and stops. Nobody has made the top yet.',
  },
  {
    kind: 'door', id: 'chart-door', name: 'The chart-house door', subtitle: "A mapmaker's room in Lanternwick",
    x: 77, y: 64.45, look: 'door', empty: 'The door is locked. A lamp burns inside.',
  },
]

export const ISLAND_WAY_AREAS: readonly WorldArea[] = [
  {
    kind: 'area', id: 'deer-track', name: 'A deer track', subtitle: 'A narrow way into Whisperwood', x: 71, y: 72, look: 'trail',
    cells: [[70, 71], [71, 71], [70, 72], [71, 72]],
    landings: {
      north: { x: 72.5, y: 71.5, facing: 'left' },
      west: { x: 72.5, y: 71.5, facing: 'left' },
      south: { x: 72.5, y: 72.5, facing: 'left' },
      east: { x: 72.5, y: 72.5, facing: 'left' },
    },
    empty: 'The track fades among the ferns. Nobody has made where it goes yet.',
  },
]

/** The seats behind the new ways. The stair's and the chart door's places
 *  are scenes, seated by the scenes' own story rows. */
export const ISLAND_WAY_SEATS: readonly StorySeat[] = [
  { entrance: 'island/deer-track', place: 'hollow-grove' },
]
