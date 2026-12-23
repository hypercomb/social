// revolucionstyle.com/journal/kin/stats/journal-numbers.drone.ts
//
// THE NUMBERS' BEE (W3-06). The one bee of journal/kin/stats/: it registers
// the reading half every caller asks numbers through, and it is the only
// thing that ever writes a numbers record, in the processor's optimize phase
// (documentation/optimize-phase.md).
//
// A PASS WITH NOTHING PENDING COSTS NOTHING. There is no backfill, no walk of
// the hive, and nothing is listened for: a commit anywhere in the hive costs
// this bee nothing. One door feeds the queue, `enqueue(heads)`: a reader that
// had to derive a journal's numbers cold says which entries they came from,
// and the next pass keeps the record so the same entries answer warm. A
// journal nobody asked about has no record, and that is correct, not merely
// cheap: `of()` derives the same numbers on demand.
//
// The contract, honoured:
//   1. KEYED BY THE SOURCE'S SIGNATURE. The key is the signature of the set
//      of entry heads (journal-numbers.ts `numbersSource`), never a name, a
//      path or a position. `mint` skips a source the pool already holds, and
//      asks the pool itself each time: a pool wiped mid-session is written
//      again by the same bee. There is no refresh to get wrong.
//   2. IN A DERIVED-CACHE POOL: `journal:derived`, an index. Recomputable,
//      wipe-safe, never sent. (Not recycled yet: journal-numbers.service.ts,
//      WHERE A RECORD LIES.)
//   3. NEVER LOAD-BEARING. The reader answers the same numbers with the pool
//      absent, only slower.
//   4. NO TRUTH. No layer, no marker, no resource, no gating: one pool
//      document per source and nothing else.
//   5. COMPLETE OR ABSENT. A source with an entry this device cannot reach,
//      or this build does not read, is left unrecorded; the queue drops it.
//      The reader never queues one it has seen to be so.
//
// What is queued is the heads, never the numbers: the minter derives the
// record itself from the entries, so nothing a caller hands the door can
// become a record's bytes.
//
// It stays awake: it declares no `renders` and no `wakesOn`, so whichever
// surface shows the numbers finds the reader already here. It does nothing
// when pulsed.

import { Drone } from '@hypercomb/core'
import { numbersHeads, numbersMaterial } from './journal-numbers.js'
import {
  JOURNAL_NUMBERS_SERVICE_KEY,
  JournalNumbersService,
  journalNumbersReader,
  type NumbersHive,
  type NumbersMint,
} from './journal-numbers.service.js'

const JOURNAL_NUMBERS_DRONE_KEY = '@revolucionstyle.com/JournalNumbersDrone'
const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'
const STORE_KEY = '@hypercomb.social/Store'

/** Sources minted in one pass. The rest wait: a source's record can never go stale, so the queue simply carries it on. */
export const SOURCES_PER_PASS = 2

/** Sources that may wait at once. Past it the oldest is let go; its next cold ask queues it again. */
export const SOURCES_WAITING_MOST = 16

/** The hive's services, asked for each time, so one that arrives after this bee is still found. */
const liveHive = (): NumbersHive => {
  const ioc = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc
  return {
    history: ioc?.get?.(HISTORY_KEY) as NumbersHive['history'],
    store: ioc?.get?.(STORE_KEY) as NumbersHive['store'],
  }
}

export class JournalNumbersDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'revolucionstyle'

  public override description =
    'Keeps a journal\'s favourites and its writer\'s own numbers as derived records, written only in the optimize phase.'

  protected override listens: string[] = []
  protected override emits: string[] = []
  protected override sense = (): boolean => false

  /** Sources waiting for the next pass, by their material, oldest first. The door does no work. */
  readonly #pending = new Map<string, readonly string[]>()

  /** The minter. Registered nowhere: only `optimize` reaches it. */
  readonly #minter: JournalNumbersService

  constructor(hive: NumbersHive | (() => NumbersHive) = liveHive) {
    super()
    this.#minter = new JournalNumbersService(hive)
  }

  /**
   * THE ONE DOOR: the entries a reader had to tally cold. Anything that is
   * not a set of signatures is ignored, and a source already waiting is one
   * entry in the queue.
   */
  public readonly enqueue = (heads: unknown): void => {
    const list = Array.isArray(heads) ? numbersHeads(heads) : []
    if (!list.length) return
    const material = numbersMaterial(list)
    this.#pending.delete(material)
    this.#pending.set(material, list)
    while (this.#pending.size > SOURCES_WAITING_MOST) {
      const oldest = this.#pending.keys().next().value
      if (oldest === undefined) break
      this.#pending.delete(oldest)
    }
  }

  /** How many sources wait for the next pass: for a test, or a status line. */
  public get pendingCount(): number { return this.#pending.size }

  /** What the last pass did with each source it took, in order: for a test. */
  public lastPass: readonly NumbersMint[] = []

  public override optimize = async (): Promise<void> => {
    if (this.#pending.size === 0) return
    const batch = [...this.#pending].slice(0, SOURCES_PER_PASS)
    for (const [material] of batch) this.#pending.delete(material)
    const done: NumbersMint[] = []
    for (const [, heads] of batch) done.push(await this.#minter.mint(heads).catch((): NumbersMint => 'unwritten'))
    this.lastPass = done
  }
}

// THE BEE WIRES (documentation/atomic-modules-plan.md): the service is a
// dependency and registers nothing. The reader IoC carries is told where a
// cold source goes; the minter above stays unregistered.
const bee = new JournalNumbersDrone()
window.ioc.register(JOURNAL_NUMBERS_SERVICE_KEY, journalNumbersReader(new JournalNumbersService(liveHive, heads => { bee.enqueue(heads) })))
window.ioc.register(JOURNAL_NUMBERS_DRONE_KEY, bee)
