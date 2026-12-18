// revolucionstyle.com/cigar/shared/cigar-shared.drone.ts
//
// THE SHARED CIGAR CATALOG'S ONE BEE (W2-23). It does three things, each
// through a convention that already exists:
//
//   · OFFER. It hands in the `cigars:record` pool contribution
//     (shared-offer.ts): on Publish, the cigar each lit journal entry names is
//     left as a row of the shared catalog on the participant's own root
//     domain. Nothing is sent until they publish.
//   · GATHER. Asked by `cigars:shared-wanted` (a picker opening, say), it
//     reads the rows the sources that are on offer and hears them into the
//     catalog (shared-read.ts). Once it has gathered, a change of sources on
//     the domain shelf (`pools:sources-changed`) gathers again, so a source
//     switched off takes its rows with it; a change that leaves the domains
//     on and the nodes off as they were (the shelf's search words, say) asks
//     no host. It never gathers unasked: a hive that never opens a picker
//     asks no host for cigars.
//   · PREVIEW AN IMPORT. Asked by `cigars:import-preview` with an export's
//     text, it answers `cigars:import-previewed` with what importing it WOULD
//     do (catalog-import.ts). It only ever dry-runs (D-31): nothing is
//     written, whatever is asked.
//
// Each ask carries its own `at` and is answered exactly once, by a
// `cigars:shared-gathered` carrying that `at`, even when asks overlap (two
// pickers opening together): a replayed ask reaches a late subscriber long
// after it was answered, so an `at` already heard is not answered again. The
// reading and the importer are loaded when first asked, never at startup.
//
// It stays awake (no `wakesOn`): the contribution must be handed in before a
// Publish, whether or not the journal was ever opened. It does nothing when
// pulsed. It adds no decoration kind, so it seeds no cohort.

import { Drone } from '@hypercomb/core'
import { registerPoolContribution } from '../../../pools/pool-contributions.js'
import { SOURCES_CHANGED, type SourcesState } from '../../../pools/lights-contract.js'
import type { CatalogImportOptions, CatalogImportReport } from './catalog-import.js'
import { sharedCigarContribution } from './shared-offer.js'
import type { SharedGathered, SharedReadIo } from './shared-read.js'

const DRONE_KEY = '@revolucionstyle.com/CigarSharedDrone'
const CATALOG_KEY = '@revolucionstyle.com/CigarCatalogService'

/** Ask for the shared catalog to be gathered from the sources that are on. */
export const CIGARS_SHARED_WANTED = 'cigars:shared-wanted'
/** What a gathering found. */
export const CIGARS_SHARED_GATHERED = 'cigars:shared-gathered'
/** Ask what importing an export would do. Only ever a dry run. */
export const CIGARS_IMPORT_PREVIEW = 'cigars:import-preview'
/** The answer: the dry run's report and its sentences. */
export const CIGARS_IMPORT_PREVIEWED = 'cigars:import-previewed'

export interface CigarsSharedWanted { readonly at: number }
export type CigarsSharedGathered = SharedGathered & { readonly at: number }

export interface CigarsImportPreview extends Pick<CatalogImportOptions, 'format' | 'columns'> {
  readonly at: number
  readonly text: string
}
export interface CigarsImportPreviewed {
  readonly at: number
  readonly report: CatalogImportReport
  readonly lines: readonly string[]
}

/** What the bee does its work with. A spec hands its own in. */
export interface CigarSharedDeps {
  readonly read?: SharedReadIo
  /** The signatures the catalog already holds. */
  known?(): readonly string[]
}

type CatalogKnown = { cigars?(query?: string): readonly { readonly sig: string }[] }

const liveKnown = (): readonly string[] => {
  try {
    const catalog = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(CATALOG_KEY) as CatalogKnown | undefined
    return catalog?.cigars?.().map(cigar => cigar.sig) ?? []
  } catch { return [] }
}

export class CigarSharedDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'revolucionstyle'
  public override description =
    'The shared cigar catalog: offers the cigars of lit journal entries on Publish, gathers the cigars others offered from the sources you have on, and previews an inventory import without writing anything.'

  protected override sense = (): boolean => false
  protected override deps = {}
  protected override listens: string[] = [CIGARS_SHARED_WANTED, SOURCES_CHANGED, CIGARS_IMPORT_PREVIEW]
  protected override emits: string[] = [CIGARS_SHARED_GATHERED, CIGARS_IMPORT_PREVIEWED]

  /** A spec hands its own in. */
  using: CigarSharedDeps = {}

  #answered = new Set<number>()
  #previewed = new Set<number>()
  #state: SourcesState | undefined
  #gathered = false
  /** What the newest gathering (running or done) read the sources as; null when it read the kept ones. */
  #gatheredKey: string | null = null
  /** The gathering running now, whether another is owed after it, and the asks it will answer. */
  #running: Promise<void> | null = null
  #owed = false
  #pending = new Set<number>()
  /** The reader, once the first gathering has loaded it. */
  #read: typeof import('./shared-read.js') | null = null

  constructor() {
    super()
    this.onEffect<CigarsSharedWanted>(CIGARS_SHARED_WANTED, asked => this.#wanted(asked))
    this.onEffect<SourcesState>(SOURCES_CHANGED, state => this.#sources(state))
    this.onEffect<CigarsImportPreview>(CIGARS_IMPORT_PREVIEW, asked => { void this.#preview(asked) })
  }

  /** Settles when no gathering is running or owed. */
  async settled(): Promise<void> {
    while (this.#running) await this.#running
  }

  #wanted(asked: CigarsSharedWanted | undefined): void {
    const at = Number(asked?.at)
    if (!Number.isFinite(at) || this.#answered.has(at)) return
    this.#answered.add(at)
    this.#pending.add(at)
    this.#gather()
  }

  #sources(state: SourcesState | undefined): void {
    if (!state || !Array.isArray(state.zones)) return
    this.#state = state
    // Only once asked: a hive that never wanted the shared catalog asks no host for it.
    if (!this.#gathered) return
    // Only when what a gathering reads changed: the domains on and the nodes off, never the search
    // words. Until the reader has loaded, the first pass has not read the sources yet and reads these.
    if (!this.#read || this.#read.sharedSourcesKey(state) === this.#gatheredKey) return
    this.#gather()
  }

  /**
   * One gathering at a time. Asks that arrive meanwhile wait for one more,
   * and every ask is answered by the pass that started after it, each with
   * its own `at`.
   */
  #gather(): void {
    this.#gathered = true
    this.#owed = true
    if (!this.#running) this.#running = this.#drain()
  }

  async #drain(): Promise<void> {
    while (this.#owed) {
      this.#owed = false
      const answering = [...this.#pending]
      this.#pending.clear()
      let found: SharedGathered
      try {
        const read = this.#read ??= await import('./shared-read.js')
        // Read after the load, so a state that came while loading is the one gathered.
        const state = this.#state
        this.#gatheredKey = state ? read.sharedSourcesKey(state) : null
        found = await read.gatherSharedCatalog(state, this.using.read ?? {})
      } catch {
        // The reader failed to load: say so, so no ask waits for ever; the next ask gathers again.
        this.#gatheredKey = null
        found = { zones: [], rows: 0, cigars: 0, unheard: true }
      }
      // A pass for a change of sources alone still says what it found.
      for (const at of answering.length ? answering : [Date.now()]) {
        this.emitEffect<CigarsSharedGathered>(CIGARS_SHARED_GATHERED, { ...found, at })
      }
    }
    // Set in the same turn as the last look at `#owed`, so no ask falls between the two.
    this.#running = null
  }

  async #preview(asked: CigarsImportPreview | undefined): Promise<void> {
    const at = Number(asked?.at)
    if (!Number.isFinite(at) || this.#previewed.has(at)) return
    this.#previewed.add(at)
    const { catalogImportSummary, dryRunCatalogImport } = await import('./catalog-import.js')
    let known: readonly string[] = []
    try { known = (this.using.known ?? liveKnown)() } catch { known = [] }
    const report = await dryRunCatalogImport(asked?.text, {
      ...(asked?.format ? { format: asked.format } : {}),
      ...(asked?.columns ? { columns: asked.columns } : {}),
      known,
    })
    this.emitEffect<CigarsImportPreviewed>(CIGARS_IMPORT_PREVIEWED, { at, report, lines: catalogImportSummary(report) })
  }
}

registerPoolContribution(sharedCigarContribution())

window.ioc.register(DRONE_KEY, new CigarSharedDrone())
