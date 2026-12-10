// games/solomon/hive/tower-docs.ts
//
// The Tower's records, each a participant document: the climb in progress
// (one per save slot), the best climb, and the keepsakes kept across climbs.
// Nothing is written before a document has been read from its pool.

import { ParticipantDocument } from '../../../preferences/participant-document.js'
import { readTowerRunDoc, type NoTowerRun, type TowerRunDoc } from '../places/tower-run.js'

/** The climb in progress, one document per save slot (`slot-<n>`). */
export const RUN_MEANING = 'solomon:run'
/** The best climb, merged by the higher score. */
export const BEST_MEANING = 'solomon:best'
/** Keepsake pieces, whole sets and the looks they unlocked, merged by union. */
export const KEEPSAKES_MEANING = 'solomon:keepsakes'

/** The best climb a participant has made. */
export interface TowerBest {
  readonly version: 1
  readonly score: number
  /** The storey it reached, 1..5. */
  readonly world: number
  readonly slot: number
  readonly seed: number
  /** Climbs begun. */
  readonly runs: number
  /** When it was made, in milliseconds since 1970. */
  readonly at: number
}

/** What a participant keeps across climbs. */
export interface TowerKeepsakes {
  readonly version: 1
  readonly pieces: readonly string[]
  readonly sets: readonly string[]
  readonly looks: readonly string[]
}

const NO_RUN: NoTowerRun = Object.freeze({ version: 1, active: false })
const NO_BEST: TowerBest = Object.freeze({ version: 1, score: 0, world: 0, slot: 0, seed: 0, runs: 0, at: 0 })
const NO_KEEPSAKES: TowerKeepsakes = Object.freeze({ version: 1, pieces: Object.freeze([]), sets: Object.freeze([]), looks: Object.freeze([]) })

const isRecord = (raw: unknown): raw is Record<string, unknown> => !!raw && typeof raw === 'object' && !Array.isArray(raw)
const whole = (raw: unknown): raw is number => typeof raw === 'number' && Number.isInteger(raw) && raw >= 0
const words = (raw: unknown): raw is string[] => Array.isArray(raw) && raw.every(word => typeof word === 'string')

/** Reads a best record whole, or not at all. */
export function readTowerBest(raw: unknown): TowerBest | null {
  if (!isRecord(raw) || raw['version'] !== 1) return null
  const { score, world, slot, seed, runs, at } = raw
  if (![score, world, slot, seed, runs, at].every(whole)) return null
  return { version: 1, score, world, slot, seed, runs, at } as TowerBest
}

/** Reads a keepsakes record whole, or not at all. */
export function readTowerKeepsakes(raw: unknown): TowerKeepsakes | null {
  if (!isRecord(raw) || raw['version'] !== 1) return null
  const { pieces, sets, looks } = raw
  if (!words(pieces) || !words(sets) || !words(looks)) return null
  return { version: 1, pieces, sets, looks }
}

const runDocuments = new Map<number, ParticipantDocument<TowerRunDoc | NoTowerRun>>()
let bestDocument: ParticipantDocument<TowerBest> | null = null
let keepsakesDocument: ParticipantDocument<TowerKeepsakes> | null = null

/** The climb kept in one save slot. A record that cannot be read is no climb. */
export function runDoc(slot: number): ParticipantDocument<TowerRunDoc | NoTowerRun> {
  let document = runDocuments.get(slot)
  if (!document) {
    document = new ParticipantDocument<TowerRunDoc | NoTowerRun>({
      meaning: RUN_MEANING, subKey: `slot-${slot}`, keep: 'current', empty: NO_RUN,
      parse: raw => readTowerRunDoc(raw) ?? NO_RUN,
    })
    runDocuments.set(slot, document)
  }
  return document
}

/** The participant's best climb. */
export function bestDoc(): ParticipantDocument<TowerBest> {
  return bestDocument ??= new ParticipantDocument<TowerBest>({ meaning: BEST_MEANING, keep: 'current', empty: NO_BEST, parse: readTowerBest })
}

/** The participant's keepsakes. Every version is kept: they are merged by union. */
export function keepsakesDoc(): ParticipantDocument<TowerKeepsakes> {
  return keepsakesDocument ??= new ParticipantDocument<TowerKeepsakes>({ meaning: KEEPSAKES_MEANING, keep: 'versions', empty: NO_KEEPSAKES, parse: readTowerKeepsakes })
}
