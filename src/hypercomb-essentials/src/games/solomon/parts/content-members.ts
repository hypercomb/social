// games/solomon/parts/content-members.ts
//
// The strict readers of the Tower's member texts: a world, a foe, an item, a
// tune. Each is read whole or refused whole with one code. A stub until the
// readers are written: every member is refused as not built.

import type { CharmEffect, DangerWord, EnemyKind, OfferEffect, SkillCounter, WorldLook } from '../rooms/room-format.js'

/** One keepsake piece: found in a pool room's deep slot. */
export interface Piece { readonly id: string; readonly name: string; readonly look: string }

export interface TowerWorldMember {
  readonly id: string
  readonly name: string
  readonly storey: 1 | 2 | 3 | 4 | 5
  readonly look: WorldLook
  readonly danger: DangerWord
  readonly candle: number
  /** A tune member's id, or none. */
  readonly tune: string | null
  /** The world's keepsake set: three pieces, and what a whole set unlocks. */
  readonly set: {
    readonly id: string
    readonly name: string
    readonly pieces: readonly [Piece, Piece, Piece]
    readonly unlock: { readonly kind: 'offer' | 'look'; readonly id: string }
  }
}

export interface FoeMember {
  readonly id: string
  readonly name: string
  readonly note: string
  /** The game's own behaviour it wears: never a new one. */
  readonly behaviour: EnemyKind
  readonly look: string
  /** A scale on the behaviour's speed, 0.6..1.6. */
  readonly speed: number
  /** Seconds before it moves, 0..3. */
  readonly wake: number
}

export interface ItemMember {
  readonly id: string
  readonly name: string
  readonly note: string
  readonly look: string
  readonly offer?: { readonly effect: OfferEffect; readonly amount: number; readonly price: number; readonly unlockedBy: string | null }
  readonly charm?: { readonly effect: CharmEffect; readonly counter: SkillCounter; readonly count: number }
}

export interface TuneMember {
  readonly id: string
  readonly name: string
  /** What it plays for: a world id, or a place. */
  readonly for: string
  readonly text: string
}

export type MemberReading =
  | { readonly ok: true; readonly meaning: string; readonly value: TowerWorldMember | FoeMember | ItemMember | TuneMember }
  | { readonly ok: false; readonly code: string; readonly line: number }

/** Reads one member text by its first line's meaning. */
export function readMember(_text: string): MemberReading {
  return { ok: false, code: 'not-built', line: 1 }
}
