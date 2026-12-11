// revolucionstyle.com/journal/wall/wall-mount.ts
//
// THE WALL ON SCREEN (W1-10). Opens the wall over the hive when `journal wall`
// is said (journal-wall.drone.ts hears it), and keeps it in step with the
// domain shelf while it is up:
//
//   - it asks for the shelf (`DOMAIN_SHELF_WANTED`) only when the reader asks
//     to choose sources (the table's quiet "Choose sources" mark): a row of
//     chips is never the first thing the wall shows;
//   - it hears which sources are on (`SOURCES_CHANGED`, last-value, so the
//     replay on subscribe is the shelf as it stands). A domain switched on or
//     off is a new read; a node switched off, or words searched for, only
//     changes what is shown (wall-read.ts `wallShown`). With no shelf on this
//     shell, the followed hosts and the kept off-list are read directly;
//   - it tells the shelf what it found: how many rows each source offers
//     (`SOURCES_COUNTED`, above zero only) and the people behind them
//     (`SOURCES_NODES`), so a poster or a guest can be switched off too;
//   - a row of a pool this device opened can be hidden, through the pool's own
//     Hide list (pools/open-entries-flows.ts `setEntryHidden`): the leader's
//     index write, which every honest reader of the pool then applies. A
//     Hide just done can be taken back (`undo`: the same write, hide false);
//     until then the hidden card lies face down where it lay, counted
//     nowhere and not in `shown`, and its own press turns it face up;
//   - a source that did not answer is named, with a way to read again, and
//     the empty wall's invitation is shown only when every source answered;
//   - the invitation's one press asks the journal's `new` sub-word, through
//     the same path the queen says it (decor/scene/sub-words.ts).
//
// Nothing is kept: what was read lives while the wall is up. A shell that only
// reads (a visitor) asks no pool of its own and offers no Hide.

import { EffectBus } from '@hypercomb/core'
import {
  DOMAIN_SHELF_WANTED,
  SOURCES_CHANGED,
  SOURCES_COUNTED,
  SOURCES_NODES,
  type DomainShelfWanted,
  type SourcesCounted,
  type SourcesNodes,
  type SourcesState,
} from '../../../pools/lights-contract.js'
import type { HideEntryResult } from '../../../pools/open-entries-flows.js'
import { isPublishedVisitorShell } from '../../../sharing/behavior-enablement.js'
import { journalSubWordAt, journalSubWordEffect, type JournalSubWordAsked } from '../../decor/scene/sub-words.js'
import { JOURNAL_ENTRY_MEANING } from '../entry/journal-row.js'
import { journalWord } from '../words/journal-words.js'
import {
  readJournalWall,
  wallCounts,
  wallGroups,
  wallOffKeys,
  wallPeople,
  wallShown,
  wallZones,
  type WallCard,
  type WallRead,
  type WallSources,
} from './wall-read.js'
import { journalWall, type WallViewHandle } from './wall-view.js'

/** Who asks the shelf to show and hold the keys while the wall is up. */
export const JOURNAL_WALL_OWNER = 'journal-wall'
export const JOURNAL_WALL_HOST_ID = 'hc-journal-wall-host'

// Placed as the other pages over the hive are: inside the shell's insets, over the canvas.
const HOST_STYLE =
  'position:fixed;' +
  'top:max(var(--hc-inset-top,0px),var(--hc-safe-top,0px));' +
  'left:var(--hc-controls-left,var(--hc-inset-left,0px));' +
  'right:max(var(--hc-inset-right,0px),var(--hc-controls-right,0px));' +
  'bottom:calc(max(var(--hc-controls-bottom,0px),var(--hc-safe-bottom,0px)) + var(--hc-mobile-row-lift,0px));' +
  'z-index:60001;overflow:hidden;'

type HideInput = Parameters<typeof import('../../../pools/open-entries-flows.js').setEntryHidden>[0]

/** What the wall does its work with. Every part optional: the hive's own stands in for any left out. */
export interface WallMountDeps {
  read?(sources: WallSources): Promise<WallRead>
  hide?(input: HideInput): Promise<HideEntryResult>
  /** The sources as the kept off-list says, for a shell with no domain shelf. */
  sources?(): Promise<SourcesState>
  readOnly?(): boolean
  /** Where the wall is put. */
  parent?(): HTMLElement
  say?(key: string, params?: Record<string, string | number>): string
}

const liveHide = async (input: HideInput): Promise<HideEntryResult> =>
  (await import('../../../pools/open-entries-flows.js')).setEntryHidden(input)

const liveSources = async (): Promise<SourcesState> => {
  const { followedZones, readSourcesOff, sourcesState } = await import('../../../pools/pool-sources.js')
  const [zones, off] = await Promise.all([followedZones().catch((): string[] => []), readSourcesOff().catch((): string[] => [])])
  return sourcesState(zones, off, '')
}

const liveReadOnly = (): boolean =>
  isPublishedVisitorShell() || (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every(item => b.includes(item))

export class JournalWallMount {
  readonly #deps: WallMountDeps
  #host: HTMLElement | null = null
  #view: WallViewHandle | null = null
  #offs: (() => void)[] = []
  #back: HTMLElement | null = null

  #zones: string[] | null = null
  #state: SourcesState | undefined
  #cards: readonly WallCard[] = []
  #pools = 0
  #loading = false
  #read = 0
  #hiding = new Set<string>()
  #said = ''
  #told = ''
  #unreached: readonly string[] = []
  #failed = false
  /** The card of the last Hide that went through: what Undo puts back. */
  #undo: WallCard | null = null
  #undoing = false
  /** True once the reader asked for the shelf: only then is it given back on close. */
  #shelf = false
  /** The tile the wall was asked on: where an entry it invites is begun. */
  #segments: readonly string[] = []

  constructor(deps: WallMountDeps = {}) { this.#deps = deps }

  get isOpen(): boolean { return this.#host !== null }

  /** What is on screen now: the cards read, as the shelf says to show them. For a spec and a still. */
  get shown(): readonly WallCard[] {
    return wallShown(this.#cards, { off: wallOffKeys(this.#state), query: this.#state?.query })
  }

  #say(key: string, params?: Record<string, string | number>): string {
    return (this.#deps.say ?? journalWord)(key, params)
  }

  #readOnly(): boolean {
    try { return (this.#deps.readOnly ?? liveReadOnly)() } catch { return true }
  }

  /** Put the wall up, or bring it forward when it is up. `segments`: the tile it was asked on. */
  open(segments: readonly string[] = []): void {
    this.#segments = [...segments]
    if (this.#host) { this.#view?.element.focus(); return }
    this.#back = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const host = document.createElement('div')
    host.id = JOURNAL_WALL_HOST_ID
    host.setAttribute('style', HOST_STYLE)
    host.setAttribute('data-consumes-wheel', '')
    this.#host = host
    this.#build()
    ;(this.#deps.parent?.() ?? document.body).appendChild(host)
    this.#view?.element.focus()

    EffectBus.emitTransient('keymap:hold', { reason: JOURNAL_WALL_OWNER })
    // A language chosen while the wall is up: drawn again in it.
    this.#offs.push(EffectBus.on('locale:changed', () => { if (this.#host) { this.#build(); this.#paint() } }))
    // State, not a command: the replay on subscribe is which sources are on right now.
    let heard = false
    this.#offs.push(EffectBus.on<SourcesState>(SOURCES_CHANGED, state => { heard = true; this.#onSources(state) }))
    if (!heard) void this.#fallback()
    this.#paint()
  }

  /** Take the wall down, and give the shelf and the keys back. */
  close(): void {
    const host = this.#host
    if (!host) return
    this.#host = null
    this.#read++
    for (const off of this.#offs.splice(0)) { try { off() } catch { /* already gone */ } }
    this.#view?.dispose()
    this.#view = null
    host.remove()
    if (this.#shelf) EffectBus.emitTransient<DomainShelfWanted>(DOMAIN_SHELF_WANTED, { owner: JOURNAL_WALL_OWNER, wanted: false })
    this.#shelf = false
    if (!this.#readOnly()) {
      // The table is no longer on screen: the shelf drops its people and its counts.
      EffectBus.emit<SourcesNodes>(SOURCES_NODES, { nodes: [] })
      EffectBus.emit<SourcesCounted>(SOURCES_COUNTED, { meaning: JOURNAL_ENTRY_MEANING, counts: {} })
    }
    EffectBus.emitTransient('keymap:release', { reason: JOURNAL_WALL_OWNER })
    this.#zones = null
    this.#state = undefined
    this.#cards = []
    this.#hiding.clear()
    this.#said = ''
    this.#told = ''
    this.#unreached = []
    this.#failed = false
    this.#undo = null
    this.#undoing = false
    const back = this.#back
    this.#back = null
    if (back?.isConnected) back.focus()
  }

  #build(): void {
    const host = this.#host
    if (!host) return
    this.#view?.dispose()
    const view = journalWall({
      close: () => this.close(),
      retry: () => this.retry(),
      ...(this.#readOnly() ? {} : {
        hide: (card: WallCard) => { void this.hide(card) },
        undo: () => { void this.undo() },
        sources: () => this.chooseSources(),
        write: () => this.write(),
      }),
    }, (key, params) => this.#say(key, params))
    this.#view = view
    host.replaceChildren(view.element)
  }

  /** The card just hidden, while it may still be turned face up and nothing else offers it: it lies face down where it lay. */
  #facedown(shown: readonly WallCard[]): WallCard | null {
    const card = this.#undo
    if (!card || shown.some(one => one.sig === card.sig)) return null
    return wallShown([card], { off: wallOffKeys(this.#state), query: this.#state?.query }).length ? card : null
  }

  #paint(): void {
    if (!this.#view) return
    // Until the sources are known, nothing is known: the wall is still reading, never empty.
    const known = this.#zones !== null
    const loading = this.#loading || !known
    const shown = this.shown
    const down = this.#facedown(shown)
    this.#view.update({
      groups: wallGroups(down ? [...shown, down] : shown),
      ...(down ? { facedown: down.sig } : {}),
      loading,
      unsourced: !loading && !this.#failed && this.#zones?.length === 0 && this.#pools === 0,
      hiding: this.#hiding,
      said: this.#said,
      unreached: loading ? [] : this.#unreached,
      failed: !loading && this.#failed,
      undoable: this.#undo !== null && !this.#undoing,
    })
  }

  /** Read every source again: the wall's "Try again". */
  retry(): void {
    if (!this.#host) return
    if (this.#zones === null) { void this.#fallback(); return }
    void this.#readAll()
  }

  /** The reader asked to choose sources: put the domain shelf up beside the wall. */
  chooseSources(): void {
    if (!this.#host || this.#readOnly()) return
    this.#shelf = true
    EffectBus.emitTransient<DomainShelfWanted>(DOMAIN_SHELF_WANTED, { owner: JOURNAL_WALL_OWNER, wanted: true })
  }

  /** The invitation's press: leave the wall and ask the journal's `new`, as `journal new` on the line would. */
  write(): void {
    if (!this.#host || this.#readOnly()) return
    const segments = [...this.#segments]
    this.close()
    const asked: JournalSubWordAsked = { word: 'new', segments, rest: '', at: journalSubWordAt() }
    EffectBus.emit(journalSubWordEffect('new'), asked)
  }

  /** No shelf has spoken on this shell: the followed hosts and what is kept switched off, read once. */
  async #fallback(): Promise<void> {
    const state = await (this.#deps.sources ?? liveSources)().catch((): SourcesState => ({ zones: [], all: [], query: '' }))
    if (this.#host && this.#zones === null) this.#onSources(state)
  }

  #onSources(state: SourcesState | undefined): void {
    if (!this.#host) return
    this.#state = state
    const zones = wallZones(state)
    if (this.#zones && sameSet(zones, this.#zones)) { this.#paint(); return }
    this.#zones = zones
    void this.#readAll()
  }

  /** Read every source that is on, and the pools this device opened. A newer read wins over an older one. */
  async #readAll(): Promise<void> {
    const ticket = ++this.#read
    this.#loading = true
    this.#paint()
    const read = await (this.#deps.read ?? readJournalWall)({ zones: this.#zones ?? [], posted: !this.#readOnly() })
      .catch((): WallRead => ({ cards: [], pools: 0, failed: true }))
    if (ticket !== this.#read || !this.#host) return
    this.#cards = read.cards
    this.#pools = read.pools
    this.#unreached = read.unreached ?? []
    this.#failed = read.failed === true
    this.#loading = false
    this.#tell()
    this.#paint()
  }

  /** Tell the shelf how many rows each source offers and who is behind them. Said again only when it changed. */
  #tell(): void {
    if (this.#readOnly()) return
    const counts = wallCounts(this.#cards)
    const people = wallPeople(this.#cards)
    const told = JSON.stringify([counts, people])
    if (told === this.#told) return
    this.#told = told
    EffectBus.emit<SourcesCounted>(SOURCES_COUNTED, { meaning: JOURNAL_ENTRY_MEANING, counts })
    EffectBus.emit<SourcesNodes>(SOURCES_NODES, { nodes: people })
  }

  /** Hide a posted row from every honest reader of the pool: one line of the pool's Hide list, the poster's page. */
  async hide(card: WallCard): Promise<boolean> {
    const posted = card.posted
    if (!posted || this.#readOnly() || this.#hiding.has(card.sig)) return false
    this.#hiding.add(card.sig)
    this.#said = ''
    this.#undo = null
    this.#paint()
    const done = await (this.#deps.hide ?? liveHide)({
      host: posted.host, pool: posted.pool, page: posted.page, hide: true,
      line: { key: posted.signer, page: posted.line },
    }).catch((): HideEntryResult => ({ ok: false, why: 'failed', reason: '' }))
    this.#hiding.delete(card.sig)
    if (!this.#host) return done.ok
    if (done.ok) {
      this.#said = this.#say('journal.wall.hide.done')
      this.#undo = card
      // A row someone also offers elsewhere stays on the wall from there: read again. Otherwise it simply goes.
      if (card.nodes.length > 1) { void this.#readAll(); return true }
      this.#cards = this.#cards.filter(one => one.sig !== card.sig)
      this.#tell()
    } else {
      this.#said = done.reason
        ? this.#say('journal.wall.hide.failed', { reason: done.reason })
        : this.#say('journal.wall.hide.failed-plain')
    }
    this.#paint()
    return done.ok
  }

  /** Take the last Hide back: the same line of the same list, hide false, then read again so the row returns. */
  async undo(): Promise<boolean> {
    const card = this.#undo
    const posted = card?.posted
    if (!card || !posted || this.#undoing || this.#readOnly()) return false
    this.#undoing = true
    this.#paint()
    const done = await (this.#deps.hide ?? liveHide)({
      host: posted.host, pool: posted.pool, page: posted.page, hide: false,
      line: { key: posted.signer, page: posted.line },
    }).catch((): HideEntryResult => ({ ok: false, why: 'failed', reason: '' }))
    this.#undoing = false
    if (!this.#host) return done.ok
    if (done.ok) {
      this.#undo = null
      this.#said = this.#say('journal.wall.hide.undone')
      void this.#readAll()
      return true
    }
    this.#said = this.#say('journal.wall.hide.undo-failed')
    this.#paint()
    return false
  }
}
