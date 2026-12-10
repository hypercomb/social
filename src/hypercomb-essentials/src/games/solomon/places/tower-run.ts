// games/solomon/places/tower-run.ts
//
// A climb as it is kept: one record per save slot, written at room starts,
// landings, purchases, Vault exits and the climb's end, never per frame. The
// record names its rooms by signature, so a resume never draws again. A stub
// reader until the climb is built: every record reads as no climb.

import type { CharmEffect, OfferEffect } from '../rooms/room-format.js'
import type { TowerPlan } from '../rooms/tower-draw.js'

export interface TowerRunDoc {
  readonly version: 1
  readonly active: boolean
  /** A 32-bit unsigned seed. */
  readonly seed: number
  readonly plan: TowerPlan
  /** How much offered content the climb was composed with. */
  readonly network: 'none' | 'partial' | 'done'
  readonly phase: { readonly kind: 'room'; readonly world: number; readonly slot: number } | { readonly kind: 'landing'; readonly world: number }
  readonly score: number
  readonly lives: number
  readonly wisps: number
  readonly ammo: readonly boolean[]
  readonly ammoCap: number
  readonly kit: readonly string[]
  readonly weapon: string | null
  readonly spell: string | null
  /** The wallet: whole glints of score, plus glints found, less glints spent. */
  readonly glintsFound: number
  readonly glintsSpent: number
  /** Each charm earned, with the effect it gives, so the rules need no catalog. */
  readonly charms: readonly { readonly id: string; readonly from: 'skill' | 'shop' | 'set'; readonly effect: CharmEffect }[]
  /** Charm ids waiting for the next room start. */
  readonly queued: readonly string[]
  /** Each offer held, with its effect and the world it was bought for. */
  readonly held: readonly { readonly offer: string; readonly world: number; readonly effect: OfferEffect }[]
  readonly counters: { readonly crush: number; readonly drop: number; readonly deep: number; readonly clean: number; readonly wick: number }
  /** Keepsake pieces found in this climb. */
  readonly pieces: readonly string[]
  /** One flag a world. */
  readonly vaultUsed: readonly boolean[]
  /** `${world}:${plinth}` already bought. */
  readonly bought: readonly string[]
}

/** A slot with no climb, as a reset writes it. */
export interface NoTowerRun { readonly version: 1; readonly active: false }

/** Reads a kept climb strictly: any bad field refuses the whole record. */
export function readTowerRunDoc(_raw: unknown): TowerRunDoc | null {
  return null
}
