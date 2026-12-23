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
//     the same path the queen says it (decor/scene/sub-words.ts);
//   - each card's cover still is shown as a published door shows it
//     (wall-covers.ts): asked for as its card comes near the window, from what
//     this device holds first, then from the hosts that offered the row, every
//     picture let go when the wall comes down; "Try again" asks again for
//     the stills that got no answer.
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
import { JOURNAL_WALL_COVERS, journalSubWordAt, journalSubWordEffect, type JournalSubWordAsked } from '../../decor/scene/sub-words.js'
import { JOURNAL_ENTRY_MEANING } from '../entry/journal-row.js'
import type { ScenePostPress } from '../../decor/scene/seams/post-press.js'
import { pageStamp, type PageStamp, type PageStampMade } from '../post/stamp-page-press.js'
import { journalWord } from '../words/journal-words.js'
import type { JournalDoorIo } from './door/door-face-read.js'
import { WallCovers } from './wall-covers.js'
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
import { FLAVOUR_STARTER } from '../../wheel/flavor-data.js'
import { holdFlavourWheel, type FlavourWheelHold, type FlavourWheelOpener } from '../../wheel/flavour-wheel-hold.js'
import { FLAVOUR_WHEEL_MARK_CLASS } from '../../wheel/flavour-tag.js'
import { valueKey } from '../choices/choice-list.js'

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

// Put inside a view that has its own frame (D-47): it fills the room it is given.
const WITHIN_STYLE = 'position:absolute;inset:0;overflow:hidden;'

type HideInput = Parameters<typeof import('../../../pools/open-entries-flows.js').setEntryHidden>[0]

/** What the wall does its work with. Every part optional: the hive's own stands in for any left out. */
export interface WallMountDeps {
  read?(sources: WallSources): Promise<WallRead>
  hide?(input: HideInput): Promise<HideEntryResult>
  /** The sources as the kept off-list says, for a shell with no domain shelf. */
  sources?(): Promise<SourcesState>
  readOnly?(): boolean
  /** How a card's cover still is read (door/door-face-read.ts): this device's own bytes, then the row's hosts. */
  covers?: JournalDoorIo
  /** Put inside another view (the journal's community tab at phone width): it fills its parent, covers nothing, takes no focus and holds no keys. */
  readonly within?: boolean
  /** What the invitation to write does there: the journal is already open around it. */
  readonly write?: () => void
  /** Where the wall is put. */
  parent?(): HTMLElement
  say?(key: string, params?: Record<string, string | number>): string
  /** How the one flavour wheel is opened as the wall's filter (wheel/flavour-wheel-hold.ts). */
  wheel?: FlavourWheelOpener
  /** Whether a wheel is there to open. */
  wheelHere?(): boolean
  /** Whether the tile the wall was asked on holds an entry of the participant's own journal, and what it is: the cigar
   *  as its record names it ('' for none) and its day, so the stamp says which entry it posts. Left out, the journal's
   *  store says. True: an entry, unnamed. */
  entry?(segments: readonly string[]): Promise<boolean | WallStampEntry>
  /** The seam that answers the stamp's press (scene/seams/post-press.ts): told which entry the wall stands at. */
  post?: Pick<ScenePostPress, 'stand'>
  /** The stamp set out in the table's head (journal/post/stamp-page-press.ts), made as it is handed. Left out, the stamp's own press on the bus. */
  stamp?(made: PageStampMade): PageStamp
  /** The room's stamp's own still, as the stamp's face (journal/flat/flat-journal-stills.ts, role `press`). Left out, the hive's. */
  face?(segments: readonly string[]): Promise<string | null>
  /** The language the entry's day is written in. Left out, the hive's. */
  locale?(): string
}

/** The participant's entry the wall was asked on, as its stamp names it. */
export interface WallStampEntry {
  /** The cigar, as its record names it; '' where the entry names none. */
  readonly cigar: string
  /** When it was smoked, in seconds. */
  readonly when: number
}

const STORE_KEY = '@hypercomb.social/Store'
type HeldStore = { getResourceLocal?(sig: string): Promise<Blob | null>; getResource?(sig: string): Promise<Blob | null> }

/** What Tab stops at inside the wall: what can take the keys and is not put away. */
const TAB_STOPS = 'button,[href],input,select,textarea,[tabindex]'
const tabStops = (within: HTMLElement): HTMLElement[] =>
  [...within.querySelectorAll<HTMLElement>(TAB_STOPS)].filter(one =>
    one.tabIndex >= 0 && !(one as HTMLButtonElement).disabled && !one.closest('[hidden],[inert],[aria-hidden="true"]'))

/**
 * The keys stay on the wall while it covers the room (W3-12 F2): Tab past its
 * last stop comes round to its first, and Shift+Tab before its first to its
 * last, so focus never walks on into the room behind it, where Escape is not
 * the wall's. What the wall opens outside itself (the wheel, the sources
 * shelf) holds its own keys; this hears only Tab pressed on the wall.
 */
function keepTabOnWall(host: HTMLElement): () => void {
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const stops = tabStops(host)
    if (!stops.length) { event.preventDefault(); return }
    const first = stops[0]!, last = stops[stops.length - 1]!
    const at = document.activeElement
    const outside = !(at instanceof HTMLElement) || !stops.includes(at)
    if (event.shiftKey ? (at === first || outside) : at === last) {
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus()
    }
  }
  host.addEventListener('keydown', onKey)
  return () => host.removeEventListener('keydown', onKey)
}

/** The bytes this device holds under a signature: a hive's own posted entries' stills. Never a host. */
const liveHeld = async (sig: string): Promise<Uint8Array | null> => {
  const store = (globalThis as { ioc?: { get?<T>(key: string): T | undefined } }).ioc?.get?.<HeldStore>(STORE_KEY)
  const blob = store?.getResourceLocal ? await store.getResourceLocal(sig) : await store?.getResource?.(sig)
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null
}

const liveHide = async (input: HideInput): Promise<HideEntryResult> =>
  (await import('../../../pools/open-entries-flows.js')).setEntryHidden(input)

const liveSources = async (): Promise<SourcesState> => {
  const { followedZones, readSourcesOff, sourcesState } = await import('../../../pools/pool-sources.js')
  const [zones, off] = await Promise.all([followedZones().catch((): string[] => []), readSourcesOff().catch((): string[] => [])])
  return sourcesState(zones, off, '')
}

type Ioc = { get?<T>(key: string): T | undefined }
const liveIoc = (): Ioc | undefined => (globalThis as { ioc?: Ioc }).ioc

/** The cigar as the band names it (the one catalog's `cigarLabel`: as it
 *  was written where the catalog heard it so, else its record's folds
 *  unfolded, each begun with its capital), read from this device's own
 *  bytes. Never the record's ids (W3-12 F23). '' where it cannot be read. */
const liveCigarSaid = async (sig: unknown): Promise<string> => {
  if (typeof sig !== 'string' || !sig) return ''
  try {
    const [{ catalogHeld, cigarCatalog }, { cigarLabel }] = await Promise.all([
      import('../../cigar/catalog-view.js'), import('../choices/cigar-offer.js'),
    ])
    const held = catalogHeld(cigarCatalog()).find(one => one.sig === sig)
    if (held) return cigarLabel(held, journalWord)
    const blob = await liveIoc()?.get?.<HeldStore>(STORE_KEY)?.getResource?.(sig)
    if (!blob) return ''
    const { parseCigarRecord } = await import('../../cigar/cigar-record.js')
    const parsed = await parseCigarRecord(new Uint8Array(await blob.arrayBuffer()), sig)
    if (!parsed.ok) return ''
    return cigarLabel({ sig, record: parsed.record, sources: [], hosts: [] }, journalWord)
  } catch { return '' }
}

/** Whether the tile holds an entry of the participant's own journal, as the journal's store reads it, and what it is. */
const liveEntry = async (segments: readonly string[]): Promise<boolean | WallStampEntry> => {
  const { JOURNAL_STORE_KEY } = await import('../entry/journal-store.js')
  const store = liveIoc()?.get?.<{ read(at: readonly string[]): Promise<{ from: string; journal?: { when?: unknown; cigar?: unknown } }> }>(JOURNAL_STORE_KEY)
  const read = await store?.read(segments)
  if (read?.from !== 'journal') return false
  const when = typeof read.journal?.when === 'number' ? read.journal.when : 0
  return { cigar: await liveCigarSaid(read.journal?.cigar), when }
}

const liveStand: Pick<ScenePostPress, 'stand'> = {
  stand: async route => (await import('../../decor/scene/seams/post-press.js')).scenePostPress.stand(route),
}

/** The room's stamp's still, drawn as the flat page draws its stills, held once for the session; null where none can be. */
const liveFace = async (segments: readonly string[]): Promise<string | null> => {
  const [{ DECOR_REGISTRY_KEY }, { sceneResolve }, { flatSessionStills, FLAT_STILL_ROLES }] = await Promise.all([
    import('../../decor/kit/decor.js'),
    import('../../decor/scene/seams/resolve.js'),
    import('../flat/flat-journal-stills.js'),
  ])
  type Registry = import('../flat/flat-journal-stills.js').FlatStillRegistry & import('../../decor/kit/decor.js').DecorRegistry
  const registry = liveIoc()?.get?.<Registry>(DECOR_REGISTRY_KEY)
  const stills = flatSessionStills()
  if (!registry || stills.stopped) return null
  const words = await sceneResolve.words(registry, segments)
  const word = words.find(one => String(registry.roleOf(one)) === FLAT_STILL_ROLES.stamp)
  if (!word) return null
  const ask = { of: 'stamp' as const, word, at: [...segments], fields: null, cigar: null }
  return stills.shown(ask) ?? stills.ask(registry, ask)
}

const liveLocale = (): string => {
  const i18n = liveIoc()?.get?.<{ locale?: string }>('@hypercomb.social/I18n')
  return i18n?.locale || (typeof navigator !== 'undefined' ? navigator.language : '') || 'en'
}

/** A day as the language writes it, by the platform's own format: no word of ours. */
const dayOf = (when: number, locale: string): string => {
  const day = new Date(when * 1000)
  try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(day) } catch { return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(day) }
}

const liveReadOnly = (): boolean =>
  isPublishedVisitorShell() || (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every(item => b.includes(item))

export class JournalWallMount {
  readonly #deps: WallMountDeps
  #host: HTMLElement | null = null
  #view: WallViewHandle | null = null
  #covers: WallCovers | null = null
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
  /** The flavours chosen on the wheel as the wall's filter, as stored, while the wall is up. */
  #flavours: readonly string[] = []
  /** The wheel, while it is up as the filter. */
  #hold: FlavourWheelHold | null = null
  /** The stamp in the table's head, while the wall is up on an entry of the participant's own (W3-R17). */
  #stamp: PageStamp | null = null
  #stampTurn = 0

  constructor(deps: WallMountDeps = {}) { this.#deps = deps }

  get isOpen(): boolean { return this.#host !== null }

  /** What is on screen now: the cards read, as the shelf says to show them. For a spec and a still. */
  get shown(): readonly WallCard[] {
    return wallShown(this.#cards, { off: wallOffKeys(this.#state), query: this.#state?.query, flavours: this.#flavours })
  }

  /** The flavours the wall is showing only, as stored: chosen on the one wheel. */
  get flavours(): readonly string[] { return this.#flavours }

  /** Open the one flavour wheel as the wall's filter, rising from `from`: the wall shows what tasted of every flavour it holds, as it is turned. */
  flavour(from: HTMLElement | null = null): void {
    if (!this.#host) return
    this.#hold?.close()
    const mark = from
    this.#hold = (this.#deps.wheel ?? holdFlavourWheel)({
      chosen: this.#flavours,
      // It rises out of the small wheel itself, not the words beside it.
      from: (mark?.querySelector(`.${FLAVOUR_WHEEL_MARK_CLASS}`) ?? mark)?.getBoundingClientRect() ?? null,
      changed: selected => { this.#flavours = [...selected]; this.#paint() },
      away: () => {
        this.#hold = null
        // Set down: the keys come back to the small wheel it rose from.
        if (mark?.isConnected && (document.activeElement === document.body || !document.activeElement)) mark.focus()
      },
    })
  }

  /** Take one flavour out of the wall's filter. */
  unflavour(stored: string): void {
    const key = valueKey(FLAVOUR_STARTER, stored)
    this.#flavours = this.#flavours.filter(one => valueKey(FLAVOUR_STARTER, one) !== key)
    this.#paint()
    if (!this.#flavours.length) (this.#view?.element.querySelector<HTMLElement>('[data-part="flavour"]') ?? this.#view?.element)?.focus()
  }

  #wheelHere(): boolean {
    try { return (this.#deps.wheelHere ?? (() => EffectBus.listens('wheel:open')))() } catch { return false }
  }

  #say(key: string, params?: Record<string, string | number>): string {
    return (this.#deps.say ?? journalWord)(key, params)
  }

  #readOnly(): boolean {
    try { return (this.#deps.readOnly ?? liveReadOnly)() } catch { return true }
  }

  /** Put the wall up, or bring it forward when it is up. `segments`: the tile it was asked on. */
  open(segments: readonly string[] = []): void {
    const moved = segments.join('/') !== this.#segments.join('/')
    this.#segments = [...segments]
    if (this.#host) {
      if (moved) void this.#placeStamp()
      this.#view?.element.focus()
      return
    }
    this.#back = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const host = document.createElement('div')
    host.id = JOURNAL_WALL_HOST_ID
    host.setAttribute('style', this.#deps.within ? WITHIN_STYLE : HOST_STYLE)
    host.setAttribute('data-consumes-wheel', '')
    this.#host = host
    this.#covers = new WallCovers({ local: liveHeld, ...this.#deps.covers }, () => this.#view)
    this.#build()
    ;(this.#deps.parent?.() ?? document.body).appendChild(host)
    if (!this.#deps.within) {
      this.#offs.push(keepTabOnWall(host))
      EffectBus.emit<boolean>(JOURNAL_WALL_COVERS, true)
      this.#view?.element.focus()
      EffectBus.emitTransient('keymap:hold', { reason: JOURNAL_WALL_OWNER })
    }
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
    // The room comes back first, before anything on the way down that could
    // fail: a teardown that throws never leaves the room hidden and inert
    // under a wall that is gone (W3-12F). And before the keys are given back.
    if (!this.#deps.within) EffectBus.emit<boolean>(JOURNAL_WALL_COVERS, false)
    try {
      this.#read++
      this.#hold?.close()
      this.#hold = null
      this.#flavours = []
      for (const off of this.#offs.splice(0)) { try { off() } catch { /* already gone */ } }
      this.#dropStamp()
      this.#view?.dispose()
      this.#view = null
      host.remove()
      this.#covers?.dispose()
      if (this.#shelf) EffectBus.emitTransient<DomainShelfWanted>(DOMAIN_SHELF_WANTED, { owner: JOURNAL_WALL_OWNER, wanted: false })
      this.#shelf = false
      if (!this.#readOnly()) {
        // The table is no longer on screen: the shelf drops its people and its counts.
        EffectBus.emit<SourcesNodes>(SOURCES_NODES, { nodes: [] })
        EffectBus.emit<SourcesCounted>(SOURCES_COUNTED, { meaning: JOURNAL_ENTRY_MEANING, counts: {} })
      }
    } finally {
      // Whatever failed on the way down, the wall is off the screen and the keys go back.
      this.#view = null
      this.#covers = null
      host.remove()
      if (!this.#deps.within) EffectBus.emitTransient('keymap:release', { reason: JOURNAL_WALL_OWNER })
    }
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
      want: (card: WallCard) => this.#covers?.want(card),
      // Reading only: the filter is offered to every reader, a visitor too.
      flavour: (from: HTMLElement) => this.flavour(from),
      unflavour: (stored: string) => this.unflavour(stored),
    }, (key, params) => this.#say(key, params))
    this.#view = view
    host.replaceChildren(view.element)
    // The stamp is set out again on the table made now, in its words.
    void this.#placeStamp()
  }

  /**
   * Set the stamp out in the table's head where the wall was asked on an entry of the participant's own: the
   * one way it is posted, or taken back, from here (W3-R17). Its press is the stamp's own, said on the bus; the
   * seam that answers it is told first which entry the wall stands at, and the stamp is put up only once the
   * seam has told how THAT entry stands (it folds in no record kept for another entry; where the seam could not
   * tell, none is offered over a guess). It says which entry it posts (the cigar and the day), as nothing else
   * on a wall of other people's smokes does; its card turns up as a layer, so the table stays where it lies;
   * and a post or a take-back it carried makes the wall read again, so the entry is seen there among the others.
   * A reader is offered none.
   */
  async #placeStamp(): Promise<void> {
    const turn = ++this.#stampTurn
    this.#dropStamp()
    const segments = [...this.#segments]
    if (!this.#host || this.#readOnly() || !segments.length) return
    let mine: boolean | WallStampEntry = false
    try { mine = await (this.#deps.entry ?? liveEntry)(segments) } catch { mine = false }
    if (turn !== this.#stampTurn || !this.#host || !this.#view || !mine) return
    const made: PageStampMade = {
      entry: segments.join('/'),
      float: true,
      ...(typeof mine === 'object' ? this.#named(mine) : {}),
      answered: (_kind, ok) => { if (ok && this.#host) void this.#readAll() },
    }
    const stamp = (this.#deps.stamp ?? (given => pageStamp({ ...given, name: 'wall' })))(made)
    this.#stamp = stamp
    await Promise.resolve((this.#deps.post ?? liveStand).stand(segments)).catch(() => undefined)
    if (turn !== this.#stampTurn || this.#stamp !== stamp || !this.#host || !this.#view) return
    if (!stamp.heard) { this.#dropStamp(); return }
    this.#view.stamp(stamp.element)
    const face = await (this.#deps.face ?? liveFace)(segments).catch((): null => null)
    if (face && this.#stamp === stamp) stamp.face(face)
  }

  /** The words that name the entry on the stamp: its card's question and the line beside it. None where the words are not there. */
  #named(entry: WallStampEntry): Pick<PageStampMade, 'title' | 'about'> {
    let date = ''
    try { date = entry.when > 0 ? dayOf(entry.when, (this.#deps.locale ?? liveLocale)()) : '' } catch { date = '' }
    if (!date) return {}
    const cigar = entry.cigar.trim()
    const word = (key: string): string => {
      const said = this.#say(key, cigar ? { cigar, date } : { date })
      return said && said !== key ? said : ''
    }
    const title = word(cigar ? 'journal.wall.stamp.title' : 'journal.wall.stamp.title-day')
    const about = word(cigar ? 'journal.wall.stamp.about' : 'journal.wall.stamp.about-day')
    return { ...(title ? { title } : {}), ...(about ? { about } : {}) }
  }

  #dropStamp(): void {
    this.#view?.stamp(null)
    this.#stamp?.dispose()
    this.#stamp = null
  }

  /** The card just hidden, while it may still be turned face up and nothing else offers it: it lies face down where it lay. */
  #facedown(shown: readonly WallCard[]): WallCard | null {
    const card = this.#undo
    if (!card || shown.some(one => one.sig === card.sig)) return null
    return wallShown([card], { off: wallOffKeys(this.#state), query: this.#state?.query, flavours: this.#flavours }).length ? card : null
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
      // In the journal's own community the invitation is plain: nobody is told what to type.
      unsourced: !this.#deps.within && !loading && !this.#failed && this.#zones?.length === 0 && this.#pools === 0,
      hiding: this.#hiding,
      said: this.#said,
      unreached: loading ? [] : this.#unreached,
      failed: !loading && this.#failed,
      undoable: this.#undo !== null && !this.#undoing,
      ...(this.#covers ? { pictures: this.#covers.pictures } : {}),
      flavours: this.#flavours,
      flavourable: this.#wheelHere(),
    })
  }

  /** Read every source again: the wall's "Try again". */
  retry(): void {
    if (!this.#host) return
    this.#covers?.forgetMisses()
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
    if (this.#deps.write) { this.#deps.write(); return }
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
