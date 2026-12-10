// games/solomon/rooms/tower-draw.ts
//
// Which rooms a climb is made of, drawn from a seed: the same seed and the
// same admitted rooms always draw the same Tower. Each choice draws from its
// own salted stream, so one never shifts another. A stub until the draw is
// written: it draws five empty storeys.

import type { ItemMember, TowerWorldMember } from '../parts/content-members.js'
import type { TowerRoom } from './tower-format.js'

/** The salt of each choice's own stream. Numbers only, and never reused. */
export enum DrawSalt { TierA = 1, TierB = 2, Vault = 3, Keepsakes = 4, Shop = 5, VaultGlints = 6, Fixed = 7, World = 8 }

/** The admitted content a climb is drawn from, each member with its signature. */
export interface AdmittedSet {
  readonly worlds: readonly { readonly sig: string; readonly world: TowerWorldMember }[]
  readonly rooms: readonly { readonly sig: string; readonly room: TowerRoom }[]
  readonly items: readonly { readonly sig: string; readonly item: ItemMember }[]
}

export interface TowerStorey {
  /** The world member's signature. */
  readonly world: string
  /** Ten room signatures; null where the world is short. */
  readonly slots: readonly (string | null)[]
  readonly vaultRoom: string | null
  readonly keepsakeRooms: readonly string[]
  /** How many slots the world could not fill. */
  readonly shortBy: number
}

export interface TowerPlan {
  readonly storeys: readonly TowerStorey[]
  /** The item signatures on offer at each landing. */
  readonly shop: readonly (readonly string[])[]
}

/** The storeys a climb has. */
export const TOWER_STOREYS = 5
/** The rooms each storey has. */
export const STOREY_SLOTS = 10

export function drawTowerRun(_seed: number, _admitted: AdmittedSet): TowerPlan {
  const storeys: TowerStorey[] = []
  for (let storey = 0; storey < TOWER_STOREYS; storey++) {
    storeys.push({ world: '', slots: new Array<string | null>(STOREY_SLOTS).fill(null), vaultRoom: null, keepsakeRooms: [], shortBy: STOREY_SLOTS })
  }
  return { storeys, shop: storeys.map(() => []) }
}
