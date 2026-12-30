import type { CommunityPatch } from '../hive/patch-pool.js'
import { fernLoft } from '../rooms/fern-loft.js'
import { BRICK, WALL } from '../rooms/room-format.js'
import { Designer } from './designer.js'
import { placeStamp } from './stamps.js'

export const stones = [
  { id: 'grove-plot', name: 'Rootbound Steps', theme: 'verdant', clue: 'Run across the roots. Spring from brown stone to reach the eastern key.' },
  { id: 'lakeside-plot', name: 'The Glass Well', theme: 'crystal', clue: 'Take the lens. Cast into the air above the first brown stone to draw out a sunken key.' },
  { id: 'cliff-plot', name: 'Kestrel’s Perch', theme: 'sandstone', clue: 'Spring left twice to take the high key. Return along the ledges to the eastern door.' },
  { id: 'tidewater-plot', name: 'Salt and Shadow', theme: 'abyss', clue: 'Duck and cast at the gap. Stand and cast above the first brown stone to find the buried boots.' },
] as const
export type Stone = typeof stones[number]
export const litKey = (stone: Stone) => 'waystone:' + stone.id

export function fitsLoft({ stamp }: CommunityPatch): boolean {
  return stamp.width <= 3 && stamp.height <= 3 &&
    stamp.cells.every(c => ['brick', 'wall', 'jewel', 'treasure', 'hourglass', 'life'].includes(c.tool))
}

export function trialLevel(stone: Stone, night: boolean, patches: readonly CommunityPatch[], day = 0) {
  const room = fernLoft()
  room.name = stone.name
  room.theme = stone.theme
  const key = room.items.find(i => i.kind === 'key')!
  const boots = room.items.find(i => i.relic === 'spring')!
  if (stone.id !== 'tidewater-plot') {
    Object.assign(boots, { col: 3, hidden: false, secret: false, deep: false })
    for (const col of [5, 6]) room.tiles[10 * room.cols + col] = WALL
    room.items = room.items.filter(item => item.relic !== 'bridge')
  }
  if (stone.id === 'lakeside-plot') Object.assign(key, { col: 8, row: 9, secret: true, hidden: true, deep: true })
  if (stone.id === 'cliff-plot') Object.assign(key, { col: 4, row: 3 })
  // Moonlight extends the middle shelf toward the door.
  if (night) room.tiles[7 * room.cols + 8] = BRICK

  // A separate upper alcove. The main route, including the cliff key,
  // stays clear even if a builder submits solid walls.
  const safe = patches.filter(fitsLoft)
  if (!safe.length) return room
  const offer = safe[(stones.indexOf(stone) + Number(night) + day) % safe.length]
  if (offer) {
    const draft = new Designer(room)
    if (placeStamp(draft, offer.stamp, { col: 1, row: 4 - offer.stamp.height })) {
      draft.level.name += ' · ' + offer.pubkey.slice(0, 8) + ' @ ' + offer.host
      return draft.level
    }
  }
  return room
}
