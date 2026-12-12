// games/solomon/hive/tower-docs.ts
//
// The Tower's records, each a participant document: the climb in progress
// (one per save slot), the best climb, and the keepsakes kept across climbs.
// Nothing is written before a document has been read from its pool: a write
// made too early would stand over the record it never saw. The best climb is
// merged by the higher score and the keepsakes by union, so a later write
// never loses what an earlier one kept.

import { ParticipantDocument, type ParticipantDocumentOptions } from '../../../preferences/participant-document.js'
import { NO_TOWER_RUN, readTowerRunDoc, type NoTowerRun, type TowerRunDoc } from '../places/tower-run.js'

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

/** Two best records as one: the higher score's climb, and the most climbs begun. */
export function mergeTowerBest(stored: TowerBest, candidate: TowerBest): TowerBest {
  const better = candidate.score > stored.score ? candidate : stored
  return { ...better, runs: Math.max(stored.runs, candidate.runs) }
}

const union = (a: readonly string[], b: readonly string[]): string[] => [...new Set([...a, ...b])]

/** Two keepsake records as one: every piece, set and look either holds. */
export function mergeTowerKeepsakes(stored: TowerKeepsakes, added: TowerKeepsakes): TowerKeepsakes {
  return { version: 1, pieces: union(stored.pieces, added.pieces), sets: union(stored.sets, added.sets), looks: union(stored.looks, added.looks) }
}

const sameWords = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((word, index) => word === b[index])

/** Resolves once the document has been read from its pool. */
export function whenTowerDocRead(doc: ParticipantDocument<unknown>): Promise<void> {
  if (doc.hydrated) return Promise.resolve()
  return new Promise(resolve => doc.addEventListener('hydrated', () => resolve(), { once: true }))
}

/** Writes a climb, but only once its slot's record has been read: until then
 *  nothing is written and the answer is false. */
export function keepTowerRun(doc: ParticipantDocument<TowerRunDoc | NoTowerRun>, run: TowerRunDoc): boolean {
  if (!doc.hydrated) return false
  doc.write(run)
  return true
}

/** Merges a best climb into the record once it has been read; writes only when something changed. */
export async function keepTowerBest(doc: ParticipantDocument<TowerBest>, candidate: (stored: TowerBest) => TowerBest): Promise<void> {
  await whenTowerDocRead(doc)
  const stored = doc.value
  const merged = mergeTowerBest(stored, candidate(stored))
  if (merged.score === stored.score && merged.runs === stored.runs && merged.at === stored.at) return
  doc.write(merged)
}

/** Adds keepsakes to the record once it has been read; writes only when something is new. */
export async function keepTowerKeepsakes(doc: ParticipantDocument<TowerKeepsakes>, added: Partial<Omit<TowerKeepsakes, 'version'>>): Promise<void> {
  await whenTowerDocRead(doc)
  const stored = doc.value
  const merged = mergeTowerKeepsakes(stored, { version: 1, pieces: added.pieces ?? [], sets: added.sets ?? [], looks: added.looks ?? [] })
  if (sameWords(merged.pieces, stored.pieces) && sameWords(merged.sets, stored.sets) && sameWords(merged.looks, stored.looks)) return
  doc.write(merged)
}

/** How the records reach the store. Absent: through IoC, as every participant document does. */
export type TowerStoreReach = ParticipantDocumentOptions<unknown>['whenStore']

/** The Tower's three records, each opened once, when first asked for. */
export class TowerRecords {
  readonly #whenStore: TowerStoreReach
  readonly #runs = new Map<number, ParticipantDocument<TowerRunDoc | NoTowerRun>>()
  #best: ParticipantDocument<TowerBest> | null = null
  #keepsakes: ParticipantDocument<TowerKeepsakes> | null = null

  constructor(whenStore?: TowerStoreReach) { this.#whenStore = whenStore }

  /** The climb kept in one save slot. A record that cannot be read is no climb. */
  run(slot: number): ParticipantDocument<TowerRunDoc | NoTowerRun> {
    let document = this.#runs.get(slot)
    if (!document) {
      document = new ParticipantDocument<TowerRunDoc | NoTowerRun>({
        meaning: RUN_MEANING, subKey: `slot-${slot}`, keep: 'current', empty: NO_TOWER_RUN,
        parse: raw => readTowerRunDoc(raw) ?? NO_TOWER_RUN,
        ...(this.#whenStore ? { whenStore: this.#whenStore } : {}),
      })
      this.#runs.set(slot, document)
    }
    return document
  }

  /** The participant's best climb. */
  best(): ParticipantDocument<TowerBest> {
    return this.#best ??= new ParticipantDocument<TowerBest>({
      meaning: BEST_MEANING, keep: 'current', empty: NO_BEST, parse: readTowerBest, ...(this.#whenStore ? { whenStore: this.#whenStore } : {}),
    })
  }

  /** The participant's keepsakes. Every version is kept: they are merged by union. */
  keepsakes(): ParticipantDocument<TowerKeepsakes> {
    return this.#keepsakes ??= new ParticipantDocument<TowerKeepsakes>({
      meaning: KEEPSAKES_MEANING, keep: 'versions', empty: NO_KEEPSAKES, parse: readTowerKeepsakes, ...(this.#whenStore ? { whenStore: this.#whenStore } : {}),
    })
  }

  /** A save slot started over: its climb is cleared. Written at once, because
   *  it is meant to stand over whatever the slot held. */
  clearRun(slot: number): void { this.run(slot).write(NO_TOWER_RUN) }
}

const records = new TowerRecords()

/** The climb kept in one save slot. */
export function runDoc(slot: number): ParticipantDocument<TowerRunDoc | NoTowerRun> { return records.run(slot) }
/** The participant's best climb. */
export function bestDoc(): ParticipantDocument<TowerBest> { return records.best() }
/** The participant's keepsakes. */
export function keepsakesDoc(): ParticipantDocument<TowerKeepsakes> { return records.keepsakes() }
/** Clears a save slot's climb. */
export function clearTowerRun(slot: number): void { records.clearRun(slot) }
