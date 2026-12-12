// games/solomon/places/tower-run.ts
//
// A climb as it is kept, and the rules that move it on. One record per save
// slot, written at room starts, landings, purchases, Vault exits and the
// climb's end, never per frame. The record names its rooms by signature, so
// a resume never draws again. Everything here is plain data in and out: the
// Tower runtime plays the rooms and calls these to count, pay and climb.

import { MAX_AMMO, START_LIVES } from '../engine/constants.js'
import {
  CHARM_EFFECTS, OFFER_EFFECTS, SKILL_COUNTERS, type CharmEffect, type OfferEffect, type SkillCounter,
} from '../rooms/room-format.js'
import { STOREY_SLOTS, TOWER_LANDINGS, TOWER_STOREYS, type TowerPlan, type TowerStorey } from '../rooms/tower-draw.js'
import {
  GLINT_PICKUP_POINTS, GLINT_POINTS, KITE_WAX_FACTOR, SET_BONUS, SET_LIVES, WAX_BONUS_DIVISOR, WICK_SHARE, WORLD_CLEAR_BONUS,
} from './tower-numbers.js'

/** A charm the climb holds, with the effect it gives, so the rules need no catalog. */
export interface TowerCharm { readonly id: string; readonly from: 'skill' | 'shop' | 'set'; readonly effect: CharmEffect }
/** An offer held, with its effect and the world it was bought for. */
export interface TowerHeld { readonly offer: string; readonly world: number; readonly effect: OfferEffect }
export type TowerCounters = { readonly [Counter in SkillCounter]: number }
/** Where a kept climb stands: a room's start, or a landing. */
export type TowerRunPhase = { readonly kind: 'room'; readonly world: number; readonly slot: number } | { readonly kind: 'landing'; readonly world: number }

export interface TowerRunDoc {
  readonly version: 1
  readonly active: boolean
  /** A 32-bit unsigned seed. */
  readonly seed: number
  readonly plan: TowerPlan
  /** How much offered content the climb was composed with. */
  readonly network: 'none' | 'partial' | 'done'
  readonly phase: TowerRunPhase
  readonly score: number
  readonly lives: number
  readonly wisps: number
  /** Embers carried, oldest first; true is a brimming one. */
  readonly ammo: readonly boolean[]
  readonly ammoCap: number
  readonly kit: readonly string[]
  readonly weapon: string | null
  readonly spell: string | null
  /** The wallet: whole glints of score, plus glints found, less glints spent. */
  readonly glintsFound: number
  readonly glintsSpent: number
  /** Each charm earned, with the effect it gives. */
  readonly charms: readonly TowerCharm[]
  /** Charms earned in a room, waiting for the next room start. */
  readonly queued: readonly TowerCharm[]
  /** Each offer held, with its effect and the world it applies to. */
  readonly held: readonly TowerHeld[]
  readonly counters: TowerCounters
  /** Keepsake pieces found in this climb. */
  readonly pieces: readonly string[]
  /** One flag a world. */
  readonly vaultUsed: readonly boolean[]
  /** `${world}:${plinth}` already bought. */
  readonly bought: readonly string[]
}

/** A slot with no climb, as a reset writes it. */
export interface NoTowerRun { readonly version: 1; readonly active: false }
export const NO_TOWER_RUN: NoTowerRun = Object.freeze({ version: 1, active: false })

/** The bounds a kept climb is read within. */
const MAX_UINT32 = 0xffffffff
const MAX_COUNT = 1_000_000
const MAX_SCORE = 1_000_000_000
const MAX_LIST = 64
const MAX_WORD = 64
const SIG = /^[0-9a-f]{64}$/
/** The record's fields, each once, nothing else. */
const RUN_FIELDS = [
  'version', 'active', 'seed', 'plan', 'network', 'phase', 'score', 'lives', 'wisps', 'ammo', 'ammoCap', 'kit', 'weapon', 'spell',
  'glintsFound', 'glintsSpent', 'charms', 'queued', 'held', 'counters', 'pieces', 'vaultUsed', 'bought',
] as const

const isRecord = (raw: unknown): raw is Record<string, unknown> => !!raw && typeof raw === 'object' && !Array.isArray(raw)
const hasExactly = (raw: Record<string, unknown>, fields: readonly string[]): boolean =>
  Object.keys(raw).length === fields.length && fields.every(field => Object.hasOwn(raw, field))
const whole = (raw: unknown, max = MAX_COUNT): raw is number => typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= max
const word = (raw: unknown): raw is string => typeof raw === 'string' && raw.length > 0 && raw.length <= MAX_WORD
const sigOrEmpty = (raw: unknown): raw is string => typeof raw === 'string' && (raw === '' || SIG.test(raw))
const listOf = <T>(raw: unknown, each: (item: unknown) => item is T, max = MAX_LIST): raw is T[] =>
  Array.isArray(raw) && raw.length <= max && raw.every(each)
const oneOf = <T extends string>(words: readonly T[]) => (raw: unknown): raw is T => typeof raw === 'string' && (words as readonly string[]).includes(raw)
const isCharmEffect = oneOf(CHARM_EFFECTS)
const isOfferEffect = oneOf(OFFER_EFFECTS)

function readStorey(raw: unknown): TowerStorey | null {
  if (!isRecord(raw) || !hasExactly(raw, ['world', 'slots', 'vaultRoom', 'keepsakeRooms', 'shortBy'])) return null
  const { world, slots, vaultRoom, keepsakeRooms, shortBy } = raw
  if (!sigOrEmpty(world) || !Array.isArray(slots) || slots.length !== STOREY_SLOTS) return null
  if (!slots.every(slot => slot === null || (typeof slot === 'string' && SIG.test(slot)))) return null
  if (!(vaultRoom === null || (typeof vaultRoom === 'string' && SIG.test(vaultRoom)))) return null
  if (!listOf(keepsakeRooms, (sig): sig is string => typeof sig === 'string' && SIG.test(sig), STOREY_SLOTS)) return null
  if (!whole(shortBy, STOREY_SLOTS)) return null
  return { world, slots: slots as (string | null)[], vaultRoom, keepsakeRooms, shortBy }
}

/** Reads a kept plan whole, or not at all. */
export function readTowerPlan(raw: unknown): TowerPlan | null {
  if (!isRecord(raw) || !hasExactly(raw, ['storeys', 'shop'])) return null
  const { storeys, shop } = raw
  if (!Array.isArray(storeys) || storeys.length !== TOWER_STOREYS || !Array.isArray(shop) || shop.length !== TOWER_LANDINGS) return null
  const read = storeys.map(readStorey)
  if (read.some(storey => storey === null)) return null
  if (!shop.every(shelf => listOf(shelf, (sig): sig is string => typeof sig === 'string' && SIG.test(sig), STOREY_SLOTS))) return null
  return { storeys: read as TowerStorey[], shop: shop as string[][] }
}

function readPhase(raw: unknown): TowerRunPhase | null {
  if (!isRecord(raw)) return null
  if (raw['kind'] === 'room' && hasExactly(raw, ['kind', 'world', 'slot']) && whole(raw['world'], TOWER_STOREYS - 1) && whole(raw['slot'], STOREY_SLOTS - 1)) {
    return { kind: 'room', world: raw['world'], slot: raw['slot'] }
  }
  if (raw['kind'] === 'landing' && hasExactly(raw, ['kind', 'world']) && whole(raw['world'], TOWER_STOREYS - 1) && raw['world'] >= 1) {
    return { kind: 'landing', world: raw['world'] }
  }
  return null
}

const isCharm = (raw: unknown): raw is TowerCharm =>
  isRecord(raw) && hasExactly(raw, ['id', 'from', 'effect']) && word(raw['id'])
  && (raw['from'] === 'skill' || raw['from'] === 'shop' || raw['from'] === 'set') && isCharmEffect(raw['effect'])
const isHeld = (raw: unknown): raw is TowerHeld =>
  isRecord(raw) && hasExactly(raw, ['offer', 'world', 'effect']) && word(raw['offer']) && whole(raw['world'], TOWER_STOREYS - 1) && isOfferEffect(raw['effect'])

function readCounters(raw: unknown): TowerCounters | null {
  if (!isRecord(raw) || !hasExactly(raw, SKILL_COUNTERS) || !SKILL_COUNTERS.every(counter => whole(raw[counter]))) return null
  return { crush: raw['crush'] as number, drop: raw['drop'] as number, deep: raw['deep'] as number, clean: raw['clean'] as number, wick: raw['wick'] as number }
}

/** Reads a kept climb strictly: any bad or missing field, or any field it
 *  does not know, refuses the whole record. A refused record is no climb; it
 *  is never repaired, and the next write replaces it. */
export function readTowerRunDoc(raw: unknown): TowerRunDoc | null {
  if (!isRecord(raw) || !hasExactly(raw, RUN_FIELDS) || raw['version'] !== 1 || typeof raw['active'] !== 'boolean') return null
  const plan = readTowerPlan(raw['plan'])
  const phase = readPhase(raw['phase'])
  const counters = readCounters(raw['counters'])
  if (!plan || !phase || !counters || !whole(raw['seed'], MAX_UINT32)) return null
  const network = raw['network']
  if (network !== 'none' && network !== 'partial' && network !== 'done') return null
  if (!whole(raw['score'], MAX_SCORE) || !whole(raw['lives']) || !whole(raw['wisps']) || !whole(raw['ammoCap'], MAX_LIST)) return null
  if (!listOf(raw['ammo'], (slot): slot is boolean => typeof slot === 'boolean') || raw['ammo'].length > raw['ammoCap']) return null
  if (!listOf(raw['kit'], word) || !(raw['weapon'] === null || word(raw['weapon'])) || !(raw['spell'] === null || word(raw['spell']))) return null
  if (!whole(raw['glintsFound']) || !whole(raw['glintsSpent'])) return null
  if (!listOf(raw['charms'], isCharm) || !listOf(raw['queued'], isCharm) || !listOf(raw['held'], isHeld)) return null
  if (!listOf(raw['pieces'], word) || !listOf(raw['bought'], word)) return null
  const vaultUsed = raw['vaultUsed']
  if (!Array.isArray(vaultUsed) || vaultUsed.length !== TOWER_STOREYS || !vaultUsed.every(flag => typeof flag === 'boolean')) return null
  return {
    version: 1, active: raw['active'], seed: raw['seed'], plan, network, phase,
    score: raw['score'], lives: raw['lives'], wisps: raw['wisps'], ammo: raw['ammo'], ammoCap: raw['ammoCap'],
    kit: raw['kit'], weapon: raw['weapon'] as string | null, spell: raw['spell'] as string | null,
    glintsFound: raw['glintsFound'], glintsSpent: raw['glintsSpent'],
    charms: raw['charms'], queued: raw['queued'], held: raw['held'], counters,
    pieces: raw['pieces'], vaultUsed: vaultUsed as boolean[], bought: raw['bought'],
  }
}

// ── where the climb goes next ───────────────────────────────────────────────

/** The first room of a storey (skipping slots the world could not fill), or null. */
export function firstTowerSlot(plan: TowerPlan, world: number): number | null {
  const slots = plan.storeys[world]?.slots ?? []
  const index = slots.findIndex(slot => slot !== null)
  return index < 0 ? null : index
}

/** The next room after `slot` on the same storey, or null when the storey is done. */
export function nextTowerSlot(plan: TowerPlan, world: number, slot: number): number | null {
  const slots = plan.storeys[world]?.slots ?? []
  for (let next = slot + 1; next < slots.length; next++) if (slots[next] !== null) return next
  return null
}

/** The first storey from `world` up that has a room, or null. */
export function towerStoreyFrom(plan: TowerPlan, world: number): number | null {
  for (let storey = world; storey < plan.storeys.length; storey++) if (firstTowerSlot(plan, storey) !== null) return storey
  return null
}

/** Where a fresh climb starts: the first room of the first storey with rooms. */
export function towerClimbStart(plan: TowerPlan): TowerRunPhase | null {
  const world = towerStoreyFrom(plan, 0)
  return world === null ? null : { kind: 'room', world, slot: firstTowerSlot(plan, world)! }
}

/** After a won room: the next room, else the landing before the next storey with rooms, else the summit. */
export function afterTowerRoom(plan: TowerPlan, world: number, slot: number): TowerRunPhase | { readonly kind: 'summit' } {
  const next = nextTowerSlot(plan, world, slot)
  if (next !== null) return { kind: 'room', world, slot: next }
  const storey = towerStoreyFrom(plan, world + 1)
  return storey === null ? { kind: 'summit' } : { kind: 'landing', world: storey }
}

/** The glints the climb may spend now. */
export function towerWallet(run: Pick<TowerRunDoc, 'score' | 'glintsFound' | 'glintsSpent'>): number {
  return Math.floor(run.score / GLINT_POINTS) + run.glintsFound - run.glintsSpent
}

// ── the climb, step by step ─────────────────────────────────────────────────

const NO_COUNTERS: TowerCounters = Object.freeze({ crush: 0, drop: 0, deep: 0, clean: 0, wick: 0 })

/** A fresh climb on a drawn plan: three lives, a full set of embers, an empty kit. */
export function newTowerRun(seed: number, plan: TowerPlan, network: TowerRunDoc['network']): TowerRunDoc | null {
  const phase = towerClimbStart(plan)
  if (!phase) return null
  return {
    version: 1, active: true, seed: seed >>> 0, plan, network, phase,
    score: 0, lives: START_LIVES, wisps: 0, ammo: new Array<boolean>(MAX_AMMO).fill(false), ammoCap: MAX_AMMO,
    kit: [], weapon: null, spell: null, glintsFound: 0, glintsSpent: 0,
    charms: [], queued: [], held: [], counters: NO_COUNTERS, pieces: [],
    vaultUsed: new Array<boolean>(TOWER_STOREYS).fill(false), bought: [],
  }
}

/** A charm a skill earns: its counter and how many it takes. */
export interface TowerCharmRule { readonly id: string; readonly effect: CharmEffect; readonly counter: SkillCounter; readonly count: number }

const holdsCharm = (run: TowerRunDoc, id: string): boolean => run.charms.some(charm => charm.id === id) || run.queued.some(charm => charm.id === id)

/** Counts one skill. A charm whose count is reached joins the queue, at most once a climb. */
export function countTowerSkill(run: TowerRunDoc, counter: SkillCounter, rules: readonly TowerCharmRule[], by = 1): { run: TowerRunDoc; earned: TowerCharm[] } {
  const counters = { ...run.counters, [counter]: run.counters[counter] + by }
  const earned = rules
    .filter(rule => rule.counter === counter && counters[counter] >= rule.count && !holdsCharm(run, rule.id))
    .map((rule): TowerCharm => ({ id: rule.id, from: 'skill', effect: rule.effect }))
  return { run: { ...run, counters, queued: [...run.queued, ...earned] }, earned }
}

/** A room begins: the queued charms join the climb's charms, to be shown on cards. */
export function startTowerRoom(run: TowerRunDoc): { run: TowerRunDoc; shown: TowerCharm[] } {
  if (!run.queued.length) return { run, shown: [] }
  return { run: { ...run, charms: [...run.charms, ...run.queued], queued: [] }, shown: [...run.queued] }
}

/** How a won room ended. */
export interface TowerRoomResult {
  readonly score: number; readonly lives: number; readonly wisps: number
  readonly ammo: readonly boolean[]; readonly ammoCap: number
  readonly kit: readonly string[]; readonly weapon: string | null; readonly spell: string | null
  /** The candle left, and what it started at. */
  readonly life: number; readonly lifeStart: number
  /** Was Wren hurt, or did she lose a life, in this room? */
  readonly hurt: boolean
  /** The kite was held: the wax bonus doubles. */
  readonly kite: boolean
}

/** The wax bonus for the candle left. */
export function towerWaxBonus(life: number, kite: boolean): number {
  return Math.floor(Math.max(0, life) / WAX_BONUS_DIVISOR) * (kite ? KITE_WAX_FACTOR : 1)
}

/** A won room: the room's stats come into the climb, the wax bonus is added,
 *  and a clean room and a room won with the candle high are counted. */
export function winTowerRoom(run: TowerRunDoc, result: TowerRoomResult, rules: readonly TowerCharmRule[]): { run: TowerRunDoc; wax: number; earned: TowerCharm[] } {
  const wax = towerWaxBonus(result.life, result.kite)
  let next: TowerRunDoc = {
    ...run, score: Math.min(MAX_SCORE, result.score + wax), lives: result.lives, wisps: result.wisps,
    ammo: [...result.ammo], ammoCap: result.ammoCap, kit: [...result.kit], weapon: result.weapon, spell: result.spell,
  }
  const earned: TowerCharm[] = []
  if (!result.hurt) { const counted = countTowerSkill(next, 'clean', rules); next = counted.run; earned.push(...counted.earned) }
  if (result.life >= result.lifeStart * WICK_SHARE) { const counted = countTowerSkill(next, 'wick', rules); next = counted.run; earned.push(...counted.earned) }
  return { run: next, wax, earned }
}

/** A storey's last room is won: the world-clear bonus, and the climb moves on. */
export function clearTowerWorld(run: TowerRunDoc): TowerRunDoc {
  return { ...run, score: Math.min(MAX_SCORE, run.score + WORLD_CLEAR_BONUS) }
}

/** A found glint: one to spend, and its points. */
export function findTowerGlint(run: TowerRunDoc): TowerRunDoc {
  return { ...run, glintsFound: run.glintsFound + 1, score: Math.min(MAX_SCORE, run.score + GLINT_PICKUP_POINTS) }
}

/** What an offer is, as the shop needs it. */
export interface TowerShopOffer { readonly id: string; readonly name: string; readonly effect: OfferEffect; readonly amount: number; readonly price: number }

/** Buys the offer on a plinth, or says why not, in words. Life and embers
 *  come at once; every other offer is held, for the world it applies to. */
export function buyTowerOffer(run: TowerRunDoc, world: number, plinth: number, offer: TowerShopOffer): { run: TowerRunDoc } | { refused: string } {
  const key = `${world}:${plinth}`
  if (run.bought.includes(key)) return { refused: 'That plinth is empty now.' }
  const have = towerWallet(run)
  if (have < offer.price) return { refused: `That costs ${offer.price} glints. You have ${have}.` }
  let next: TowerRunDoc = { ...run, glintsSpent: run.glintsSpent + offer.price, bought: [...run.bought, key] }
  if (offer.effect === 'life') next = { ...next, lives: next.lives + offer.amount }
  else if (offer.effect === 'embers') {
    const ammo = [...next.ammo]
    for (let added = 0; added < offer.amount && ammo.length < next.ammoCap; added++) ammo.push(false)
    next = { ...next, ammo }
  } else next = { ...next, held: [...next.held, { offer: offer.id, world, effect: offer.effect }] }
  return { run: next }
}

/** A keepsake piece found. When the world's three are all found, the set is
 *  whole: a life and the set bonus. */
export function findTowerPiece(run: TowerRunDoc, piece: string, setPieces: readonly string[]): { run: TowerRunDoc; whole: boolean } {
  if (run.pieces.includes(piece)) return { run, whole: false }
  const pieces = [...run.pieces, piece]
  const whole = setPieces.length > 0 && setPieces.includes(piece) && setPieces.every(each => pieces.includes(each))
  const next = { ...run, pieces, ...(whole ? { lives: run.lives + SET_LIVES, score: Math.min(MAX_SCORE, run.score + SET_BONUS) } : {}) }
  return { run: next, whole }
}

/** A held offer is spent (a Ward Stone that parried, a Wax drop that refilled). */
export function spendTowerHeld(run: TowerRunDoc, effect: OfferEffect): TowerRunDoc {
  const index = run.held.findIndex(held => held.effect === effect)
  if (index < 0) return run
  return { ...run, held: run.held.filter((_, at) => at !== index) }
}

/** The held offers that apply in `world`: the one-world offers bought for it, and every held-once offer. */
export function towerHeldFor(run: TowerRunDoc, world: number, effect: OfferEffect): boolean {
  return run.held.some(held => held.effect === effect && (held.effect === 'wax-drop' || held.effect === 'ward' || held.world === world))
}

/** The climb is over: kept as it ended, no longer active. */
export function endTowerRun(run: TowerRunDoc): TowerRunDoc {
  return { ...run, active: false }
}

/** The run's stats as they go into a room's engine. */
export function towerRoomStats(run: TowerRunDoc): Pick<TowerRunDoc, 'score' | 'lives' | 'wisps' | 'ammo' | 'ammoCap' | 'kit' | 'weapon' | 'spell'> {
  return { score: run.score, lives: run.lives, wisps: run.wisps, ammo: [...run.ammo], ammoCap: run.ammoCap, kit: [...run.kit], weapon: run.weapon, spell: run.spell }
}
