// games/solomon/rooms/tower-draw.ts
//
// Which rooms a climb is made of, drawn from a seed: the same seed and the
// same admitted rooms always draw the same Tower. Each choice draws from its
// own salted stream, so one never shifts another. Pure: no clock, no chance
// but the seeded generator, no network. The climb keeps what was drawn by
// signature, so a resume never draws again; only a slot whose room can no
// longer be read is drawn again, from the same stream.

import { mixSeed, Random } from '../engine/random.js'
import type { ItemMember, TowerWorldMember } from '../parts/content-members.js'
import type { RoomRole } from './room-format.js'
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
  /** The world member's signature; empty when no world could stand on this storey. */
  readonly world: string
  /** Ten room signatures; null where the world is short. */
  readonly slots: readonly (string | null)[]
  readonly vaultRoom: string | null
  /** The rooms holding the world's keepsake pieces, in piece order. */
  readonly keepsakeRooms: readonly string[]
  /** How many slots the world could not fill. */
  readonly shortBy: number
}

export interface TowerPlan {
  readonly storeys: readonly TowerStorey[]
  /** The item signatures on offer at each landing: landing k leads to storey k + 1. */
  readonly shop: readonly (readonly string[])[]
}

/** The storeys a climb has. */
export const TOWER_STOREYS = 5
/** The rooms each storey has. */
export const STOREY_SLOTS = 10
/** The landings between storeys. */
export const TOWER_LANDINGS = TOWER_STOREYS - 1
/** The slot of each fixed room (counted from 0). */
export const TOWER_OPENER_SLOT = 0
export const TOWER_SHOWCASE_SLOT = 4
export const TOWER_BOSS_SLOT = 9
/** The slots tier A fills, then tier B. */
export const TOWER_TIER_A_SLOTS: readonly number[] = [1, 2, 3]
export const TOWER_TIER_B_SLOTS: readonly number[] = [5, 6, 7, 8]
/** A world is whole with this many pool rooms beside its three fixed rooms. */
export const TOWER_WORLD_POOL_MIN = 7
/** The keepsake pieces a world places. */
export const TOWER_KEEPSAKES_PER_WORLD = 3
/** The most rooms a world tries before it stops looking (each try may replay a route). */
export const TOWER_DRAW_ATTEMPTS = 32
/** The offers on a landing. */
export const TOWER_SHOP_OFFERS = 3
/** The offer a landing carries at most once. */
const ONCE_A_LANDING = 'life'

export interface TowerDrawOptions {
  /** Keepsake set ids made whole in some climb: the offers they unlock may be drawn. */
  readonly sets?: ReadonlySet<string>
  /** Whether a room may be drawn (a remote room's route replay). Every room, when absent. */
  readonly proven?: (sig: string, room: TowerRoom) => boolean
}

type RoomEntry = AdmittedSet['rooms'][number]
type Fixed = 'opener' | 'showcase' | 'boss'
const FIXED_ROLES: readonly Fixed[] = ['opener', 'showcase', 'boss']
const FIXED_SLOT: Readonly<Record<Fixed, number>> = { opener: TOWER_OPENER_SLOT, showcase: TOWER_SHOWCASE_SLOT, boss: TOWER_BOSS_SLOT }

const bySig = <T extends { readonly sig: string }>(list: readonly T[]): T[] => [...list].sort((a, b) => (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0))
const rankOf = (entry: RoomEntry): number => entry.room.rank ?? Number.MAX_SAFE_INTEGER
const byRank = (a: RoomEntry, b: RoomEntry): number => rankOf(a) - rankOf(b) || (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0)

/** A Fisher-Yates shuffle of a copy, from `random`. */
function shuffled<T>(list: readonly T[], random: Random): T[] {
  const out = [...list]
  for (let index = out.length - 1; index > 0; index--) {
    const other = random.integer(0, index)
    const held = out[index]!
    out[index] = out[other]!
    out[other] = held
  }
  return out
}

/** Counts the tries a world makes, across all its choices. */
class Tries {
  #left = TOWER_DRAW_ATTEMPTS
  readonly #refused = new Set<string>()
  readonly #proven: TowerDrawOptions['proven']
  constructor(proven: TowerDrawOptions['proven']) { this.#proven = proven }
  /** True when the room may be drawn; false when it was refused (asked once) or the tries are spent. */
  take(entry: RoomEntry): boolean {
    if (this.#refused.has(entry.sig) || this.#left <= 0) return false
    this.#left--
    if (!this.#proven || this.#proven(entry.sig, entry.room)) return true
    this.#refused.add(entry.sig)
    return false
  }
}

/** The rooms that wear a world's mark, by role and tier, in signature order. */
function worldRooms(admitted: AdmittedSet, worldId: string): { fixed: Record<Fixed, RoomEntry[]>; a: RoomEntry[]; b: RoomEntry[] } {
  const mine = bySig(admitted.rooms.filter(entry => entry.room.world === worldId))
  const role = (word: RoomRole): RoomEntry[] => mine.filter(entry => entry.room.role === word)
  const pool = role('pool')
  return {
    fixed: { opener: role('opener'), showcase: role('showcase'), boss: role('boss') },
    a: pool.filter(entry => entry.room.tier === 'a'),
    b: pool.filter(entry => entry.room.tier === 'b'),
  }
}

/** A world can stand on its storey whole: its three fixed rooms and enough pool rooms. */
export function isWholeTowerWorld(admitted: AdmittedSet, world: TowerWorldMember): boolean {
  const rooms = worldRooms(admitted, world.id)
  return FIXED_ROLES.every(role => rooms.fixed[role].length > 0) && rooms.a.length + rooms.b.length >= TOWER_WORLD_POOL_MIN
}

const hasFixed = (admitted: AdmittedSet, world: TowerWorldMember): boolean => {
  const rooms = worldRooms(admitted, world.id)
  return FIXED_ROLES.every(role => rooms.fixed[role].length > 0)
}

/** The world for a storey: a whole one when there is one, else one with its fixed rooms, else none. */
function drawWorld(seed: number, storey: number, admitted: AdmittedSet): AdmittedSet['worlds'][number] | null {
  const here = bySig(admitted.worlds.filter(entry => entry.world.storey === storey + 1))
  const whole = here.filter(entry => isWholeTowerWorld(admitted, entry.world))
  const candidates = whole.length ? whole : here.filter(entry => hasFixed(admitted, entry.world))
  if (!candidates.length) return null
  return new Random(mixSeed(seed, storey, DrawSalt.World)).pick(candidates)
}

/** The fixed room of a role, from its own stream: the first one that may be drawn. */
function drawFixed(seed: number, storey: number, role: Fixed, candidates: readonly RoomEntry[], tries: Tries, skip: ReadonlySet<string>): string | null {
  const order = shuffled(candidates, new Random(mixSeed(seed, storey, DrawSalt.Fixed, FIXED_ROLES.indexOf(role))))
  for (const entry of order) if (!skip.has(entry.sig) && tries.take(entry)) return entry.sig
  return null
}

/** Takes up to `count` rooms in order, skipping the used and the refused. */
function takeRooms(order: readonly RoomEntry[], count: number, used: Set<string>, tries: Tries): RoomEntry[] {
  const taken: RoomEntry[] = []
  for (const entry of order) {
    if (taken.length >= count) break
    if (used.has(entry.sig) || !tries.take(entry)) continue
    used.add(entry.sig)
    taken.push(entry)
  }
  return taken
}

/** One storey: its world, its ten slots, its live vault door and its keepsake rooms. */
function drawStorey(seed: number, storey: number, admitted: AdmittedSet, options: TowerDrawOptions): TowerStorey {
  const world = drawWorld(seed, storey, admitted)
  if (!world) return { world: '', slots: new Array<string | null>(STOREY_SLOTS).fill(null), vaultRoom: null, keepsakeRooms: [], shortBy: STOREY_SLOTS }
  const rooms = worldRooms(admitted, world.world.id)
  const tries = new Tries(options.proven)
  const slots = new Array<string | null>(STOREY_SLOTS).fill(null)
  for (const role of FIXED_ROLES) slots[FIXED_SLOT[role]] = drawFixed(seed, storey, role, rooms.fixed[role], tries, new Set())
  const used = new Set<string>()
  const orderA = shuffled(rooms.a, new Random(mixSeed(seed, storey, DrawSalt.TierA)))
  const orderB = shuffled(rooms.b, new Random(mixSeed(seed, storey, DrawSalt.TierB)))
  const tierA = takeRooms(orderA, TOWER_TIER_A_SLOTS.length, used, tries)
  const tierB = takeRooms(orderB, TOWER_TIER_B_SLOTS.length, used, tries)
  // A short tier borrows: tier A takes tier B's gentlest, tier B takes tier A's hardest.
  tierA.push(...takeRooms([...rooms.b].sort(byRank), TOWER_TIER_A_SLOTS.length - tierA.length, used, tries))
  tierB.push(...takeRooms([...rooms.a].sort(byRank).reverse(), TOWER_TIER_B_SLOTS.length - tierB.length, used, tries))
  tierA.sort(byRank).forEach((entry, index) => { slots[TOWER_TIER_A_SLOTS[index]!] = entry.sig })
  tierB.sort(byRank).forEach((entry, index) => { slots[TOWER_TIER_B_SLOTS[index]!] = entry.sig })
  const pool = bySig([...tierA, ...tierB])
  const doors = pool.filter(entry => entry.room.level.tower?.marks.vaultDoor)
  const vaultRoom = doors.length ? new Random(mixSeed(seed, storey, DrawSalt.Vault)).pick(doors).sig : null
  const slotsForPieces = pool.filter(entry => entry.room.level.tower?.marks.keepsake)
  const keepsakeRooms = shuffled(slotsForPieces, new Random(mixSeed(seed, storey, DrawSalt.Keepsakes)))
    .slice(0, TOWER_KEEPSAKES_PER_WORLD).map(entry => entry.sig)
  return { world: world.sig, slots, vaultRoom, keepsakeRooms, shortBy: slots.filter(slot => slot === null).length }
}

/** The offers on the landing that leads to storey `next`: unlocked offers, each at most once, `life` once. */
function drawShop(seed: number, next: number, admitted: AdmittedSet, sets: ReadonlySet<string>): string[] {
  const offers = bySig(admitted.items.filter(entry => {
    const offer = entry.item.offer
    return !!offer && (offer.unlockedBy === null || sets.has(offer.unlockedBy))
  }))
  const shelf: string[] = []
  let once = false
  for (const entry of shuffled(offers, new Random(mixSeed(seed, next, DrawSalt.Shop)))) {
    if (shelf.length >= TOWER_SHOP_OFFERS) break
    if (entry.item.offer!.effect === ONCE_A_LANDING) { if (once) continue; once = true }
    shelf.push(entry.sig)
  }
  return shelf
}

/** The whole climb for a seed. */
export function drawTowerRun(seed: number, admitted: AdmittedSet, options: TowerDrawOptions = {}): TowerPlan {
  const storeys: TowerStorey[] = []
  for (let storey = 0; storey < TOWER_STOREYS; storey++) storeys.push(drawStorey(seed, storey, admitted, options))
  const shop: string[][] = []
  for (let landing = 0; landing < TOWER_LANDINGS; landing++) shop.push(drawShop(seed, landing + 1, admitted, options.sets ?? new Set()))
  return { storeys, shop }
}

/** The role a slot plays. */
export function towerSlotRole(slot: number): 'opener' | 'showcase' | 'boss' | 'a' | 'b' {
  if (slot === TOWER_OPENER_SLOT) return 'opener'
  if (slot === TOWER_SHOWCASE_SLOT) return 'showcase'
  if (slot === TOWER_BOSS_SLOT) return 'boss'
  return TOWER_TIER_A_SLOTS.includes(slot) ? 'a' : 'b'
}

/** Draws one slot again, from the same seed and the same stream, when its
 *  room can no longer be read: the first room in that stream's order that
 *  the climb does not already hold, else a borrow from the other tier, else
 *  none (the slot is skipped). Nothing else in the plan moves. */
export function redrawSlot(seed: number, admitted: AdmittedSet, plan: TowerPlan, storey: number, slot: number, options: TowerDrawOptions = {}): string | null {
  const floor = plan.storeys[storey]
  const world = admitted.worlds.find(entry => entry.sig === floor?.world)
  if (!floor || !world) return null
  const missing = floor.slots[slot] ?? null
  const used = new Set<string>()
  for (const each of plan.storeys) for (const sig of each.slots) if (sig) used.add(sig)
  if (missing) used.add(missing)
  const rooms = worldRooms(admitted, world.world.id)
  const tries = new Tries(options.proven)
  const role = towerSlotRole(slot)
  if (role === 'opener' || role === 'showcase' || role === 'boss') return drawFixed(seed, storey, role, rooms.fixed[role], tries, used)
  const own = role === 'a' ? shuffled(rooms.a, new Random(mixSeed(seed, storey, DrawSalt.TierA))) : shuffled(rooms.b, new Random(mixSeed(seed, storey, DrawSalt.TierB)))
  const borrow = role === 'a' ? [...rooms.b].sort(byRank) : [...rooms.a].sort(byRank).reverse()
  return takeRooms(own, 1, used, tries)[0]?.sig ?? takeRooms(borrow, 1, used, tries)[0]?.sig ?? null
}

/** Which of the Vault's glint spots hold a glint this climb: `kept` of them, by index, in spot order. */
export function keptVaultGlints(seed: number, storey: number, spots: number, kept: number): number[] {
  const order = shuffled(Array.from({ length: spots }, (_, index) => index), new Random(mixSeed(seed, storey, DrawSalt.VaultGlints)))
  return order.slice(0, Math.min(kept, spots)).sort((a, b) => a - b)
}
