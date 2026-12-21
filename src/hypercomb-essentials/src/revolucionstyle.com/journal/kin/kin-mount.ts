// revolucionstyle.com/journal/kin/kin-mount.ts
//
// YOUR KIND ON SCREEN (W3-07). Puts the card case up (kin-view.ts) over the
// wall or the room when it is asked for on the bus (`journal:kin`, heard by
// journal-kin.drone.ts), works out who is kin and what pairs, and takes it
// down again.
//
// WHAT IT IS ASKED WITH (`KinAsked`). Everything optional:
//
//   cards     the wall's cards, when the asker has read the wall already
//             (the wall itself, the room's pile): nothing is read again.
//             Without them the wall is read here as the wall reads it
//             (journal/wall/wall-read.ts `readJournalWall`): the sources the
//             domain shelf has on (its last word, replayed), or with no shelf
//             the followed hosts and the kept off-list, and what this device
//             opened for posts; a node switched off is not shown.
//   cigar,    the smoke in hand, in the room: then your side is that smoke,
//   aspects   and the pairings are its cigar's.
//   segments  the tile it was asked on: off the room, your side is your
//             journal's numbers there (journal/kin/stats/, its reading half
//             in IoC), joined with your own rows on the wall.
//   place     'wall' or 'room': what the case says it is about.
//
// Each card's entry document is read for what it answered (kin-entries.ts);
// kindred and pairings are then worked out here (kin-read.ts). Nothing is
// sent anywhere to compute them and nothing is kept: what was worked out
// lives while the case is up. A newer ask wins over an older one.
//
// Escape turns a card back, then puts the case away; focus goes back to
// where it was. While the case is up it holds the keys, as the wall does.

import { EffectBus } from '@hypercomb/core'
import { SOURCES_CHANGED, type SourcesState } from '../../../pools/lights-contract.js'
import { isPublishedVisitorShell } from '../../../sharing/behavior-enablement.js'
import { journalSubWordAt } from '../../decor/scene/sub-words.js'
import { readJournalWall, wallGroups, wallOffKeys, wallShown, wallZones, type WallCard, type WallRead, type WallSources } from '../wall/wall-read.js'
import type { WallSay } from '../wall/wall-card.js'
import { journalWord } from '../words/journal-words.js'
import { JOURNAL_NUMBERS_SERVICE_KEY, type JournalNumbersReader } from './stats/journal-numbers.service.js'
import { MOMENT_STARTER, MOMENT_WORD } from '../../experience/moment-words.js'
import { FLAVOUR_STARTER, FLAVOUR_WORD } from '../../wheel/flavor-data.js'
import { foldValue } from '../../cigar/cigar-words.js'
import { kinSmokesOf, type KinCard, type KinReadIo } from './kin-entries.js'
import {
  KIN_MOST, cigarsWithPairing, joinSelves, kinSelfOfEntry, kinSelfOfNumbers, kindredOf, selfSays, wallPairings,
  type CigarPairings, type KinAspects, type KinNumbers, type KinOptions, type KinSelf, type KinSmoke, type Kindred,
} from './kin-read.js'
import { kinBoard, type KinBoardHandle, type KinCigarName, type KinPlace } from './kin-view.js'

/** The effect the case is asked for on. */
export const JOURNAL_KIN_EFFECT = 'journal:kin'
/** Who holds the keys while the case is up. */
export const JOURNAL_KIN_OWNER = 'journal-kin'
export const JOURNAL_KIN_HOST_ID = 'hc-journal-kin-host'

/** What the case is asked with. */
export interface KinAsked {
  /** When it was asked, in milliseconds: each ask is answered once. */
  readonly at: number
  readonly place?: KinPlace
  readonly segments?: readonly string[]
  readonly cards?: readonly WallCard[]
  readonly cigar?: string
  /** The cigar in hand as the room names it, for when no card on the wall names it yet. */
  readonly cigarSaid?: string
  readonly aspects?: KinAspects
}

/** Ask for the case, as the wall or the room would: the effect `journal:kin`, with a fresh `at`. */
export function askKin(asked: Omit<KinAsked, 'at'> = {}): void {
  EffectBus.emit<KinAsked>(JOURNAL_KIN_EFFECT, { ...asked, at: journalSubWordAt() })
}

// Placed as the wall is, inside the shell's insets, over the canvas and over the wall.
const HOST_STYLE =
  'position:fixed;' +
  'top:max(var(--hc-inset-top,0px),var(--hc-safe-top,0px));' +
  'left:var(--hc-controls-left,var(--hc-inset-left,0px));' +
  'right:max(var(--hc-inset-right,0px),var(--hc-controls-right,0px));' +
  'bottom:calc(max(var(--hc-controls-bottom,0px),var(--hc-safe-bottom,0px)) + var(--hc-mobile-row-lift,0px));' +
  'z-index:60002;overflow:hidden;'

/** What the case does its work with. Every part optional: the hive's own stands in for any left out. */
export interface KinMountDeps {
  /** How the wall is read when no cards are handed in. */
  read?(sources: WallSources): Promise<WallRead>
  /** The sources as the kept off-list says, for a shell with no domain shelf. */
  sources?(): Promise<SourcesState>
  /** Your journal's numbers at a tile, or null. */
  numbers?(segments: readonly string[]): Promise<KinNumbers | null>
  /** How each card's entry document is read. */
  documents?: KinReadIo
  readOnly?(): boolean
  parent?(): HTMLElement
  say?: WallSay
  /** Starter lists by folded word; the flavour wheel's and the moments' where not given. */
  lists?: KinOptions['lists']
}

const liveSources = async (): Promise<SourcesState> => {
  const { followedZones, readSourcesOff, sourcesState } = await import('../../../pools/pool-sources.js')
  const [zones, off] = await Promise.all([followedZones().catch((): string[] => []), readSourcesOff().catch((): string[] => [])])
  return sourcesState(zones, off, '')
}

const liveReadOnly = (): boolean =>
  isPublishedVisitorShell() || (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true

/** Your journal's numbers at a tile, through the reading half the numbers' bee registers. */
const liveNumbers = async (segments: readonly string[]): Promise<KinNumbers | null> => {
  if (!segments.length) return null
  try {
    const reader = (globalThis as { ioc?: { get?<T>(key: string): T | undefined } }).ioc?.get?.<JournalNumbersReader>(JOURNAL_NUMBERS_SERVICE_KEY)
    return (await reader?.at(segments))?.numbers ?? null
  } catch { return null }
}

/** The lists the case joins answers with: the wheel's and the moments', by folded word. */
const KIN_LISTS: KinOptions['lists'] = Object.freeze({
  [foldValue(FLAVOUR_WORD)]: FLAVOUR_STARTER,
  [foldValue(MOMENT_WORD)]: MOMENT_STARTER,
})

export class JournalKinMount {
  readonly #deps: KinMountDeps
  #host: HTMLElement | null = null
  #board: KinBoardHandle | null = null
  #back: HTMLElement | null = null
  #offs: (() => void)[] = []
  #asked: Partial<KinAsked> = {}
  #ticket = 0

  #loading = false
  #failed = false
  #known = false
  #kindred: readonly Kindred[] = []
  #pairings: readonly CigarPairings[] = []
  #cigars: ReadonlyMap<string, KinCigarName> = new Map()
  #smokes: readonly KinSmoke[] = []

  constructor(deps: KinMountDeps = {}) { this.#deps = deps }

  get isOpen(): boolean { return this.#host !== null }
  /** Every person worked out, most alike first; the board deals the first `KIN_MOST.people` and counts them all. For a spec and a still. */
  get kindred(): readonly Kindred[] { return this.#kindred }
  /** The pairings worked out. For a spec and a still. */
  get pairings(): readonly CigarPairings[] { return this.#pairings }
  /** The board on screen. For a spec and a still. */
  get board(): KinBoardHandle | null { return this.#board }

  #say(key: string, params?: Record<string, string | number>): string {
    return (this.#deps.say ?? journalWord)(key, params)
  }

  #readOnly(): boolean {
    try { return (this.#deps.readOnly ?? liveReadOnly)() } catch { return true }
  }

  #lists(): KinOptions['lists'] { return this.#deps.lists ?? KIN_LISTS }

  #place(): KinPlace {
    return this.#asked.place === 'room' || (this.#asked.place !== 'wall' && (!!this.#asked.cigar || !!this.#asked.aspects)) ? 'room' : 'wall'
  }

  /** Put the case up, or work it out again for a new ask when it is up. */
  open(asked: Partial<KinAsked> = {}): void {
    this.#asked = asked ?? {}
    if (!this.#host) {
      this.#back = document.activeElement instanceof HTMLElement ? document.activeElement : null
      const host = document.createElement('div')
      host.id = JOURNAL_KIN_HOST_ID
      host.setAttribute('style', HOST_STYLE)
      this.#host = host
      this.#build()
      ;(this.#deps.parent?.() ?? document.body).appendChild(host)
      EffectBus.emitTransient('keymap:hold', { reason: JOURNAL_KIN_OWNER })
      // A language chosen while the case is up: drawn again in it.
      this.#offs.push(EffectBus.on('locale:changed', () => { if (this.#host) { this.#build(); this.#paint() } }))
    }
    void this.#work()
  }

  /** Put the case away and give the keys and the focus back. */
  close(): void {
    const host = this.#host
    if (!host) return
    this.#host = null
    this.#ticket++
    for (const off of this.#offs.splice(0)) { try { off() } catch { /* already gone */ } }
    this.#board?.dispose()
    this.#board = null
    host.remove()
    EffectBus.emitTransient('keymap:release', { reason: JOURNAL_KIN_OWNER })
    this.#kindred = []
    this.#pairings = []
    this.#smokes = []
    this.#cigars = new Map()
    const back = this.#back
    this.#back = null
    if (back?.isConnected) back.focus()
  }

  /** Read the wall again: the case's "Try again". */
  retry(): void { if (this.#host) void this.#work() }

  #build(): void {
    const host = this.#host
    if (!host) return
    this.#board?.dispose()
    this.#board = kinBoard({
      close: () => this.close(),
      retry: () => this.retry(),
      also: (cigar, stored) => cigarsWithPairing(stored, this.#smokes, { lists: this.#lists(), exclude: [cigar], limit: KIN_MOST.alsoSmoked }),
    }, (key, params) => this.#say(key, params))
    host.replaceChildren(this.#board.element)
  }

  #paint(): void {
    this.#board?.update({
      place: this.#place(),
      loading: this.#loading,
      ...(this.#failed ? { failed: true } : {}),
      known: this.#known,
      kindred: this.#kindred.slice(0, KIN_MOST.people),
      total: this.#kindred.length,
      pairings: this.#pairings,
      cigars: this.#cigars,
    })
  }

  /** The domain shelf's last word on which sources are on, else the followed hosts and the kept off-list. */
  async #sourcesNow(): Promise<SourcesState> {
    let heard: SourcesState | undefined
    const off = EffectBus.on<SourcesState>(SOURCES_CHANGED, state => { heard = state })
    off()
    if (heard) return heard
    return (this.#deps.sources ?? liveSources)().catch((): SourcesState => ({ zones: [], all: [], query: '' }))
  }

  /** The wall's cards: handed in, or read as the wall reads them. Null when the read failed. */
  async #cards(): Promise<readonly WallCard[] | null> {
    if (Array.isArray(this.#asked.cards)) return this.#asked.cards
    const state = await this.#sourcesNow()
    const read = await (this.#deps.read ?? readJournalWall)({ zones: wallZones(state), posted: !this.#readOnly() })
      .catch((): WallRead => ({ cards: [], pools: 0, failed: true }))
    if (read.failed) return null
    return wallShown(read.cards, { off: wallOffKeys(state) })
  }

  /** Your side: the smoke in hand in the room; off it, your journal's numbers and your own rows. */
  async #self(smokes: readonly KinSmoke[]): Promise<KinSelf> {
    const yours = joinSelves(...smokes.filter(smoke => smoke.you).map(smoke => ({
      cigars: smoke.cigar ? [smoke.cigar] : [], aspects: smoke.aspects, keys: smoke.by ? [smoke.by] : [],
    })))
    const asked = this.#asked
    if (this.#place() === 'room') {
      // The smoke in hand is your side; your other smokes only say which keys are yours.
      return joinSelves(kinSelfOfEntry({ cigar: asked.cigar, aspects: asked.aspects }), { cigars: [], aspects: {}, keys: yours.keys ?? [] })
    }
    const numbers = await (this.#deps.numbers ?? liveNumbers)(asked.segments ?? []).catch(() => null)
    return joinSelves(kinSelfOfNumbers(numbers), yours)
  }

  async #work(): Promise<void> {
    const ticket = ++this.#ticket
    this.#loading = true
    this.#failed = false
    this.#paint()
    const cards = await this.#cards()
    if (ticket !== this.#ticket || !this.#host) return
    if (!cards) {
      this.#loading = false
      this.#failed = true
      this.#kindred = []
      this.#pairings = []
      this.#paint()
      return
    }
    const smokes = await kinSmokesOf(cards as readonly KinCard[], this.#deps.documents ?? {})
    const self = await this.#self(smokes)
    if (ticket !== this.#ticket || !this.#host) return
    const lists = this.#lists()
    this.#smokes = smokes
    this.#known = selfSays(self)
    // Everyone is worked out, so the count says them all; the board deals only the first few.
    this.#kindred = kindredOf(self, smokes, { lists })
    const cigar = this.#asked.cigar
    this.#pairings = this.#place() === 'room'
      ? (cigar ? [wallPairings(smokes, { first: [cigar], lists, pairings: KIN_MOST.pairings }).find(one => one.cigar === cigar) ?? { cigar, pairings: [], people: 0 }] : [])
      : wallPairings(smokes, { first: self.cigars, lists, limit: KIN_MOST.cigars, pairings: KIN_MOST.pairings })
    const names = new Map<string, KinCigarName>(wallGroups(cards).filter(group => group.cigar).map(group => [group.cigar, { label: group.label, ...(group.folded ? { folded: true } : {}) }]))
    const said = String(this.#asked.cigarSaid ?? '').trim()
    if (cigar && said && !names.get(cigar)?.label) names.set(cigar, { label: said })
    this.#cigars = names
    this.#loading = false
    this.#paint()
  }
}
