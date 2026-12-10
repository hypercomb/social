// games/solomon/rooms/route-check.ts
//
// Replays a Tower room's route on the real engine, foes removed and the
// danger on: the key first, then the door, within the room's band. A room
// whose route fails is never drawn. A stub until the replay is written.

import type { TowerRoom } from './tower-format.js'

export type RouteCheck = { readonly ok: true; readonly ticks: number } | { readonly ok: false; readonly why: string }

export function checkRoute(_room: TowerRoom): RouteCheck {
  return { ok: false, why: 'The route check is not built yet.' }
}
