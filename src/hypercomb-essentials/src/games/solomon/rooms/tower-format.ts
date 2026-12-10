// games/solomon/rooms/tower-format.ts
//
// A Tower room as text: its header lines, its picture of glyphs, its route,
// then `end`. Read whole or refused whole. A stub until the reader is
// written: every room text is refused as not built.

import type { FoeMember, ItemMember } from '../parts/content-members.js'
import type { LevelDef, RoomRole } from './room-format.js'

/** One segment of a route: hold these input bits for this many fixed steps. */
export type RouteSegment = readonly [ticks: number, bits: number]

export interface TowerRoom {
  readonly id: string
  readonly name: string
  /** The world it joins: a mark it wears. */
  readonly world: string
  readonly role: RoomRole
  readonly tier: 'a' | 'b' | null
  readonly rank: number | null
  readonly candle: number
  /** The room itself, with its `tower` field set. */
  readonly level: LevelDef
  /** The route that proves it: replayed on the real engine. */
  readonly route: readonly RouteSegment[]
}

/** What a room's foe and item ids are checked against. */
export interface TowerAdmitted {
  foe(id: string): FoeMember | null
  item(id: string): ItemMember | null
}

export type TowerRoomReading =
  | { readonly ok: true; readonly room: TowerRoom }
  | { readonly ok: false; readonly code: string; readonly line: number }

export function readTowerRoom(_text: string, _admitted: TowerAdmitted): TowerRoomReading {
  return { ok: false, code: 'not-built', line: 1 }
}

/** The one text a room is written as. */
export function canonicalTowerRoom(_room: TowerRoom): string { return '' }

/** Every reason a room text is refused, in words, for its author. */
export function explainTowerRoom(_text: string, _admitted: TowerAdmitted): string[] {
  return ['The room reader is not built yet.']
}
