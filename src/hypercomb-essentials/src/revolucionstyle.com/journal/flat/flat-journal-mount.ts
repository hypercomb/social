// revolucionstyle.com/journal/flat/flat-journal-mount.ts
//
// THE FLAT JOURNAL ON SCREEN (W2-18). Opens the entry on a tile as a page over
// the hive (flat-journal-page.ts draws it) and does what its presses ask,
// through the same parts the room uses:
//
//   · THE ENTRY is read and kept through the journal's one store
//     (journal/entry/journal-store.ts, `JOURNAL_STORE_KEY`): every change is
//     a new document and one commit naming only the `journal` slot, so undo
//     comes free and nothing else on the tile moves. A change shows at once
//     and is said kept only when the store says it landed. Changes are kept
//     in the order they were made, each built on the one before it, so the
//     LAST change asked decides what the page shows: one that did not land is
//     taken back off the page only when nothing asked after it is still on
//     its way (that later change carries it), said in alert words, and can be
//     tried again. Words written on the sheet ride with every change made
//     while they are on their way, so a mark pressed meanwhile never keeps a
//     document naming the old words.
//   · A TILE THAT IS NOT AN ENTRY (no `journal` slot) is never made into one
//     here, as the room's draft seam never makes one (scene/seams/draft.ts):
//     an old page is shown as it was kept. "Begin an entry" asks the
//     journal's `new` sub-word, as the wall's invitation does, and the page
//     stays up: when the entry seam opens the tile it made, the page opens
//     on it.
//   · THE ASPECTS are the ones the room is dressed with, found the room's
//     way (scene/seams/resolve.ts): the words the view declares and the ones
//     the tile was given, each brought as it stands ON THE TILE, so the
//     module a filling tile names by signature stands in place of the
//     package's artifact (D-38). An artifact that tells the page something
//     and does not name the entry is an aspect. Their answers come from the
//     choices seam (scene/seams/choices.ts `answers`: the tiles under the
//     aspect's tile, then the artifact's own), and they are offered in the
//     same drawer (`offer`), which hands the flavour aspect to the flavour
//     wheel and takes back what the wheel lets go of.
//   · THE CIGAR is chosen the one way a cigar is chosen anywhere (W3-R13):
//     the humidor's offer, which is one path (journal/choices/
//     cigar-chooser.ts). The page keeps no list of cigars: the catalog's
//     cigars as cards, each saying where it came from, the few laid nearest
//     for what this entry already says, and the house's examples while
//     nobody has written a cigar. The path is asked of the artifact that
//     names the entry on this tile (the humidor, or whatever module the tile
//     put in its place, D-38) where that one WEARS the path (`wearsCigarPath`:
//     the same path with what that artifact pencils on a card), and of the
//     path itself otherwise: a copy of the offer an artifact still keeps is
//     never a second way a cigar is chosen here. The path is told which
//     journal the entry is in, so the cigars the participant wrote before
//     are theirs to choose again. The cards are dealt in the same drawer
//     the aspects open (scene/seams/choices.ts `offer`). A card chosen is
//     kept by that path as its record (CT5) and the entry names its
//     signature; a card that could not be kept names nothing. Words written
//     on the blank card are read as a cigar's (maker, line, vitola) and laid
//     on the band to be finished by hand; the band put on is kept by the
//     same path.
//   · THE MARKS are the rating words of the journal's default form
//     (offer/post-form.json, through `defaultJournalForm`), then any word the
//     entry holds a mark under that the form does not offer: the rows and
//     the names the room's board reads them by (journal/marks, W3-R15).
//
// Everything that answers later (a keep, a drawer's choice, a cigar kept) is
// tied to the tile it was asked on: once the page is on another tile, or
// down, the answer is let go.
//
// Escape steps back one level: a drawer that is out closes first, then the
// page is left, and the focus goes back where it was. While the page is up the
// hive's own keys are held (`keymap:hold`). A shell that only reads (a
// visitor) shows the page with nothing to press but the way out.
//
// Everything it reaches is handed in or found in IoC when it is used, so a
// service that arrives late is still found, and a spec hands its own in.

import { EffectBus } from '@hypercomb/core'
import { isPublishedVisitorShell } from '../../../sharing/behavior-enablement.js'
import { catalogNow, cigarCatalog, type CatalogView } from '../../cigar/catalog-view.js'
import { parseCigarRecord, type CigarWords } from '../../cigar/cigar-record.js'
import { DECOR_REGISTRY_KEY, JOURNAL_VIEW, type DecorArtifact, type DecorChoice, type DecorRegistry, type DecorValue } from '../../decor/kit/decor.js'
import { sceneChoices, type SceneChoices, type SceneChoicesPanel } from '../../decor/scene/seams/choices.js'
import { scenePostPress, type ScenePostPress } from '../../decor/scene/seams/post-press.js'
import { sceneResolve, type SceneResolve } from '../../decor/scene/seams/resolve.js'
import { pageStamp, type PageStamp, type PageStampMade } from '../post/stamp-page-press.js'
import { journalSubWordAt, journalSubWordEffect, type JournalSubWordAsked } from '../../decor/scene/sub-words.js'
import type { MatchEntry } from '../../discovery/match.js'
import { cigarChooser, cigarOfferEnglish, wearsCigarPath, type CigarChooser, type CigarChooserAsk } from '../choices/cigar-chooser.js'
import { CIGAR_WORD } from '../choices/cigar-offer.js'
import { houseCigars } from '../choices/house-cigars.js'
import { entryTitle } from '../entry/entry-create.js'
import { journalRefusal } from '../entry/journal-document.js'
import { JOURNAL_STORE_KEY, type EntryKept, type EntryRead, type EntryReadOptions, type JournalFields } from '../entry/journal-store.js'
import { defaultJournalForm } from '../offer/journal-form.js'
import { markRows } from '../marks/rating-marks.js'
import { markName } from '../marks/marks-words.js'
import {
  FLAT_MINUTES, FLAT_RATINGS, aspectOfKey, answerOf, cigarOf, fieldsOf, isWheelWord, linesOf, minutesShown,
  ratingsOf, ratingsShown, shelfOf, storedOf, withAnswer, withMinutes, withRating, withoutAnswer,
  type FlatAspect, type FlatCigar,
} from './flat-journal-model.js'
import { FLAT_PRINTS_LAID, flatJournalPage, type FlatPageHandle, type FlatPageView, type FlatPrint, type FlatSheet } from './flat-journal-page.js'
import { FLAT_STILL_ROLES, FlatStills, flatSessionStills, stillKey, type FlatStillAsk, type FlatStillOf, type FlatStillPictures, type FlatStillRegistry } from './flat-journal-stills.js'
import { PictureUrls, type PictureStore } from '../../../presentation/tiles/picture-urls.js'
import { borrowed, flatWord, spelled, type FlatSay } from './flat-journal-words.js'

/** Who holds the hive's keys while the page is up. */
export const FLAT_JOURNAL_OWNER = 'journal-flat'
export const FLAT_JOURNAL_HOST_ID = 'hc-journal-flat-host'

/** The effect a tile is asked to open as a view on: the entry seam says it for the tile it made. */
const OPEN_FOR_TILE = 'view:open-for-tile'
/** How long "Begin an entry" waits for the entry seam to say which tile it made. */
const BEGIN_WAIT_MS = 10_000

// Placed as the other pages over the hive are: inside the shell's insets, over the canvas.
const HOST_STYLE =
  'position:fixed;' +
  'top:max(var(--hc-inset-top,0px),var(--hc-safe-top,0px));' +
  'left:var(--hc-controls-left,var(--hc-inset-left,0px));' +
  'right:max(var(--hc-inset-right,0px),var(--hc-controls-right,0px));' +
  'bottom:calc(max(var(--hc-controls-bottom,0px),var(--hc-safe-bottom,0px)) + var(--hc-mobile-row-lift,0px));' +
  'z-index:60001;overflow:hidden;'

const STORE_KEY = '@hypercomb.social/Store'
const SIG = /^[0-9a-f]{64}$/

/** The store an entry is read and kept through, as far as this page asks of it. */
export interface FlatEntryStore {
  read(at: readonly string[], options?: EntryReadOptions): Promise<EntryRead>
  keep(at: readonly string[], change: { readonly fields: JournalFields; readonly text?: string }): Promise<EntryKept>
}

/** The way a cigar is chosen, as far as this page asks of whoever offers one: the one path's drawer and its
 *  choosing (journal/choices/cigar-chooser.ts). The artifact naming the entry offers it on its aspect. */
export type FlatCigarPath = Pick<CigarChooser, 'drawer' | 'chose'>

/** What the page does its work with. Every part optional: the hive's own stands in for any left out. */
export interface FlatJournalDeps {
  store?(): FlatEntryStore | undefined
  registry?(): DecorRegistry | undefined
  /** How the words a tile asks for are found and brought: the room's own seam. */
  resolve?: Pick<SceneResolve, 'words' | 'bring'>
  choices?: Pick<SceneChoices, 'answers' | 'offer'>
  /** The cigar catalog, through its one shim (cigar/catalog-view.ts). */
  catalog?(): CatalogView | null | undefined
  /** The one path a cigar is chosen by. Left out, it is made over `catalog`, `say` and `hold`. */
  chooser?: CigarChooser
  /** The entries the cards laid nearest are found among: what OTHER people wrote, as the match engine reads
   *  them. Nothing in the hive reads these yet (the wall's cards carry no answers), so left out, none is laid. */
  entries?(): Iterable<MatchEntry> | Promise<Iterable<MatchEntry>>
  /** The bytes held under a signature (a cigar's record). */
  resource?(sig: string): Promise<Blob | null | undefined>
  /** Hold a record's bytes when there is no catalog to keep the cigar. */
  hold?(bytes: Uint8Array): Promise<unknown>
  /** The rating words the page offers beside the entry's own. */
  ratingWords?(): Promise<readonly string[]>
  readOnly?(): boolean
  parent?(): HTMLElement
  say?: FlatSay
  locale?(): string
  /** Ask the journal to begin an entry on these segments. */
  begin?(segments: readonly string[]): void
  /** The clock, in milliseconds (a spec hands its own in). */
  now?(): number
  /** The artifacts' own pictures for the page (flat-journal-stills.ts). Left out, the hive's, held for the session. */
  stills?: FlatStills
  /** A picture's URL by its signature, for the prints. Left out, the shell's over the hive's store. */
  prints?(): FlatPrintUrls | null
  /** The seam that answers the stamp's press (scene/seams/post-press.ts): told which entry the page stands at. */
  post?: Pick<ScenePostPress, 'stand'>
  /** The stamp set out at the sheet's foot (journal/post/stamp-page-press.ts), made for the entry it is handed. Left out, the stamp's own press on the bus. */
  stamp?(made: PageStampMade): PageStamp
}

/** Pictures by signature as URLs (presentation/tiles/picture-urls.ts `PictureUrls`). */
export interface FlatPrintUrls {
  urlFor(sig: string, full: boolean): Promise<string | null>
  dispose(): void
}

type IocShape = { get?: <T>(key: string) => T | undefined }
const ioc = (): IocShape | undefined => (globalThis as { ioc?: IocShape }).ioc

const liveStore = (): FlatEntryStore | undefined => ioc()?.get?.<FlatEntryStore>(JOURNAL_STORE_KEY)
const liveRegistry = (): DecorRegistry | undefined => ioc()?.get?.<DecorRegistry>(DECOR_REGISTRY_KEY)
const liveResource = async (sig: string): Promise<Blob | null | undefined> =>
  ioc()?.get?.<{ getResource(sig: string): Promise<Blob | null | undefined> }>(STORE_KEY)?.getResource(sig)
const liveRatingWords = async (): Promise<readonly string[]> => {
  const made = await defaultJournalForm()
  return made.ok ? made.form.ratings : []
}
const liveReadOnly = (): boolean =>
  isPublishedVisitorShell() || (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true
const liveLocale = (): string => {
  const i18n = ioc()?.get?.<{ locale?: string }>('@hypercomb.social/I18n')
  return i18n?.locale || (typeof navigator !== 'undefined' ? navigator.language : '') || 'en'
}
const livePrints = (): FlatPrintUrls => new PictureUrls(() => ioc()?.get?.<PictureStore>(STORE_KEY))

/** The artifacts' pictures, one set for the session (shared with the wall's stamp): a picture is drawn once, however often the page is opened. */
const liveStills = (): FlatStills => flatSessionStills()

/** The page asks when it has nothing better to do, or after a moment. */
function whenIdle(run: () => void): void {
  const page = globalThis as { requestIdleCallback?: (then: () => void, options?: { timeout: number }) => unknown }
  if (typeof page.requestIdleCallback === 'function') page.requestIdleCallback(run, { timeout: 1_500 })
  else setTimeout(run, 0)
}

/** The word the view's registry answers to in each role a picture is of: the first in the view's order. */
function stillWordsOf(registry: Pick<DecorRegistry, 'roleOf'>, words: readonly string[]): Partial<Record<FlatStillOf, string>> {
  const found: Partial<Record<FlatStillOf, string>> = {}
  for (const of of Object.keys(FLAT_STILL_ROLES) as FlatStillOf[]) {
    const word = words.find(one => String(registry.roleOf(one)) === FLAT_STILL_ROLES[of])
    if (word) found[of] = word
  }
  return found
}

const liveBegin = (segments: readonly string[]): void => {
  const asked: JournalSubWordAsked = { word: 'new', segments: [...segments], rest: '', at: journalSubWordAt() }
  EffectBus.emit(journalSubWordEffect('new'), asked)
}

/** The roles the page draws for itself (the header, the cigar beside it, the sheet): never an aspect. */
const DRAWN_HERE = new Set(['header', 'beside-header', 'surface'])

const sameAt = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((one, i) => one === b[i])

/** Subscribe without hearing the bus hand over the last of the effect at once: only what is said from now on. */
function fromNow<T>(effect: string, handler: (payload: T) => void): () => void {
  let joining = true
  const off = EffectBus.on<T>(effect, payload => { if (!joining) handler(payload) })
  joining = false
  return off
}

/** Bytes as text, from a realm whose Blob may know only one of the two readers. */
async function bytesOf(blob: Blob): Promise<Uint8Array> {
  const reader = blob as { arrayBuffer?: () => Promise<ArrayBuffer>; text?: () => Promise<string> }
  if (typeof reader.arrayBuffer === 'function') return new Uint8Array(await reader.arrayBuffer.call(blob))
  if (typeof reader.text === 'function') return new TextEncoder().encode(await reader.text.call(blob))
  throw new Error('a resource that cannot be read')
}

/** The one path as an aspect offers it, where it wears it; null for an aspect that keeps a way of its own. */
const pathOf = (aspect: DecorArtifact['aspect'] | undefined): FlatCigarPath | null => (wearsCigarPath(aspect) ? aspect : null)

/** One change asked of the store, and its place in the order they were asked. */
interface Asked {
  readonly fields: JournalFields
  readonly text?: string
  readonly seq: number
}

/** Where the page stands: what the store read, and what the page shows of it. */
type Standing =
  | { readonly kind: 'loading' } | { readonly kind: 'none' } | { readonly kind: 'unread' }
  | {
    readonly kind: 'entry'
    readonly sig: string
    /** What the store last said the entry holds. */
    kept: JournalFields
    /** What the page shows: `kept` with every change on its way. */
    fields: JournalFields
    keptText: string
    text: string
    readonly wordsHeld: boolean
  }
  | { readonly kind: 'legacy'; readonly read: Extract<EntryRead, { from: 'page' | 'note' }> }

export class FlatJournalMount {
  readonly #deps: FlatJournalDeps
  #host: HTMLElement | null = null
  #page: FlatPageHandle | null = null
  #back: HTMLElement | null = null
  #offs: (() => void)[] = []
  #at: readonly string[] = []
  #turn = 0
  #standing: Standing = { kind: 'loading' }
  #aspects: FlatAspect[] = []
  #artifacts = new Map<string, DecorArtifact>()
  /** The artifact that names the entry on this tile (the humidor, or the module the tile put in its place). */
  #namer: DecorArtifact | null = null
  /** The one path a cigar is chosen by, made when first asked for. */
  #path: CigarChooser | null = null
  #ratingWords: readonly string[] = []
  /** The cigars this page has read or kept, by record signature: the band shows the one the entry names. */
  #cigars = new Map<string, FlatCigar>()
  #shown = new Set<string>()
  #band: Partial<CigarWords> | null = null
  #panel: SceneChoicesPanel | null = null
  /** The drawer out now: its callbacks answer only while it is this one. */
  #ticket: object | null = null
  /** Where focus goes back to when the drawer closes, best first. */
  #panelFrom: readonly string[] = []
  /** How many changes have been asked of the store: the last one decides what the page shows. */
  #asked = 0
  /** The change that did not land, to try again. */
  #failed: Asked | null = null
  /** "Begin an entry" was pressed and the made tile is awaited. */
  #beginning: { readonly since: number; readonly off: () => void; readonly timer: ReturnType<typeof setTimeout> } | null = null
  /** The word each picture is of, as the view's registry answers for its role. */
  #stillWords: Partial<Record<FlatStillOf, string>> = {}
  /** The pictures asked for while the page is up, by what they are of. */
  #stillsAsked = new Set<string>()
  /** The prints' URLs, by their picture's signature (null: not held here), while the page is up. */
  #prints: FlatPrintUrls | null = null
  #printUrls = new Map<string, string | null>()
  /** The stamp at the sheet's foot, and the entry it was set out for (the tile's route, as the seam names it). */
  #stamp: PageStamp | null = null
  #stampFor: string | null = null
  /** The stamp is on the page: the seam told how its entry stands. */
  #stampShown = false

  constructor(deps: FlatJournalDeps = {}) { this.#deps = deps }

  get isOpen(): boolean { return this.#host !== null }
  /** The tile the page is open on. */
  get at(): readonly string[] { return this.#at }
  /** What the page shows now, for a spec. */
  get fields(): JournalFields | null { return this.#standing.kind === 'entry' ? this.#standing.fields : null }
  /** The words the page shows now, for a spec. */
  get text(): string | null { return this.#standing.kind === 'entry' ? this.#standing.text : null }
  /** The page's handle, for a spec and a still. */
  get page(): FlatPageHandle | null { return this.#page }

  #say(key: string, params?: Record<string, string | number>): string {
    return (this.#deps.say ?? flatWord)(key, params)
  }

  #readOnly(): boolean {
    try { return (this.#deps.readOnly ?? liveReadOnly)() } catch { return true }
  }

  /** Put the page up on a tile, or read it again there when it is up. */
  open(segments: readonly string[]): void {
    if (this.#host) {
      if (!sameAt(segments, this.#at)) {
        // What is under the pen is kept where it was written, and nothing out for the old tile answers into the new one.
        this.#page?.flush()
        this.#closePanel()
        this.#band = null
        this.#shown.clear()
        this.#failed = null
      }
      this.#stopBeginning()
      this.#at = [...segments]
      void this.#read()
      this.#page?.focus()
      return
    }
    this.#at = [...segments]
    this.#back = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const host = document.createElement('div')
    host.id = FLAT_JOURNAL_HOST_ID
    host.setAttribute('style', HOST_STYLE)
    host.setAttribute('data-consumes-wheel', '')
    this.#host = host
    // A language chosen while the page is up: drawn again in it, the aspects' words with it. The
    // bus hands a late listener the last language at once; that is not a change, and is not heard.
    this.#offs.push(fromNow('locale:changed', () => {
      if (!this.#host) return
      this.#build()
      this.#page?.focus()
      void this.#read()
    }))
    this.#build()
    ;(this.#deps.parent?.() ?? document.body).appendChild(host)
    this.#page?.focus()
    EffectBus.emitTransient('keymap:hold', { reason: FLAT_JOURNAL_OWNER })
    void this.#read()
  }

  /** Take the page down, keeping what is under the pen, and give the keys back. */
  close(): void {
    const host = this.#host
    if (!host) return
    this.#page?.flush()
    this.#closePanel()
    this.#stopBeginning()
    this.#host = null
    this.#turn++
    for (const off of this.#offs.splice(0)) { try { off() } catch { /* already gone */ } }
    this.#page?.dispose()
    this.#page = null
    host.remove()
    EffectBus.emitTransient('keymap:release', { reason: FLAT_JOURNAL_OWNER })
    this.#standing = { kind: 'loading' }
    this.#shown.clear()
    this.#band = null
    this.#failed = null
    this.#stillsAsked.clear()
    this.#prints?.dispose()
    this.#prints = null
    this.#printUrls.clear()
    this.#dropStamp()
    const back = this.#back
    this.#back = null
    if (back?.isConnected) back.focus()
  }

  #build(): void {
    const host = this.#host
    if (!host) return
    const view = this.#page
    this.#closePanel()
    // The stamp is set out again on the page made now, in its words (it was said in the page's language).
    this.#dropStamp()
    const editable = !this.#readOnly()
    const page = flatJournalPage({
      leave: () => this.#escape(),
      retry: () => { void this.#read() },
      ...(editable ? {
        begin: () => this.#begin(),
        write: (text: string) => this.#keepText(text),
        cigar: (from: HTMLElement) => this.#chooseCigar(from),
        band: (words: CigarWords | null) => { void this.#keepBand(words) },
        line: (word: string, from: HTMLElement) => this.#offer(word, from),
        takeOff: (word: string, stored: string) => {
          // A flavour is let go of only on the wheel (its own selection); never here.
          if (isWheelWord(word)) return
          this.#change(fields => withoutAnswer(fields, word, stored))
        },
        rate: (word: string, mark: number | null) => { this.#shown.add(FLAT_RATINGS); this.#change(fields => withRating(fields, word, mark)) },
        minutes: (minutes: number | null) => { this.#shown.add(FLAT_MINUTES); this.#change(fields => withMinutes(fields, minutes)) },
        shelf: (key: string, from: HTMLElement) => this.#fromShelf(key, from),
        again: () => this.#again(),
      } : {}),
    }, (key, params) => this.#say(key, params))
    this.#page = page
    host.replaceChildren(page.element)
    view?.dispose()
    this.#paint()
  }

  // ── reading ──────────────────────────────────────────────────────────────

  async #read(): Promise<void> {
    const turn = ++this.#turn
    const at = this.#at
    this.#standing = { kind: 'loading' }
    this.#paint()
    const store = (this.#deps.store ?? liveStore)()
    if (!store) { this.#standing = { kind: 'unread' }; this.#paint(); return }
    const [aspects, words] = await Promise.all([
      this.#readAspects(at).catch((): FlatAspect[] => []),
      (this.#deps.ratingWords ?? liveRatingWords)().catch((): readonly string[] => []),
    ])
    if (turn !== this.#turn) return
    this.#aspects = aspects
    this.#ratingWords = words
    const parts = new Map(aspects.map(aspect => [aspect.part.trim().toLowerCase(), aspect.word]))
    let read: EntryRead
    try {
      read = await store.read(at, { known: word => parts.has(String(word).trim().toLowerCase()) || aspects.some(aspect => aspect.word === word) })
    } catch { read = { from: 'unread', refusal: journalRefusal('notBytes') } }
    if (turn !== this.#turn) return
    if (read.from === 'journal') {
      const fields = fieldsOf(read.journal)
      const cigar = read.journal.cigar
      const band = await this.#readCigar(cigar)
      if (turn !== this.#turn) return
      if (cigar && band) this.#cigars.set(cigar, band)
      this.#standing = { kind: 'entry', sig: read.sig, kept: fields, fields, keptText: read.text, text: read.text, wordsHeld: read.wordsHeld }
    } else if (read.from === 'page' || read.from === 'note') {
      this.#standing = { kind: 'legacy', read }
    } else {
      this.#standing = { kind: read.from === 'none' ? 'none' : 'unread' }
    }
    this.#paint()
    this.#placeStamp()
  }

  // ── the stamp ────────────────────────────────────────────────────────────

  /**
   * Set the stamp out at the sheet's foot, where the page shows an entry that can be changed here: the one way
   * it is posted from this page (W3-R17). Its press is the stamp's own, said on the bus; the seam that answers
   * it is told first which entry the page stands at (`stand`, as the scene does before it makes a stage), and
   * the stamp is put on the page only once the seam has told how THAT entry stands: made for the entry, it folds
   * in no record kept on the bus for another, so its card never shows one entry's standing for another, and
   * where the seam could not tell, no stamp is offered over a guess. A stamp set out for another entry is taken
   * down first. Its face is the room's stamp's own still, once one is drawn.
   */
  #placeStamp(): void {
    const page = this.#page
    if (!page || this.#standing.kind !== 'entry' || this.#readOnly() || !this.#at.length) { this.#dropStamp(); return }
    const entry = this.#at.join('/')
    if (this.#stamp && this.#stampFor !== entry) this.#dropStamp()
    if (this.#stamp) {
      if (this.#stampShown) page.stamp(this.#stamp.element)
      return
    }
    const made: PageStampMade = { entry }
    const stamp = (this.#deps.stamp ?? (given => pageStamp({ ...given, name: 'flat' })))(made)
    this.#stamp = stamp
    this.#stampFor = entry
    this.#stampShown = false
    const route = [...this.#at]
    void Promise.resolve()
      .then(() => (this.#deps.post ?? scenePostPress).stand(route))
      .catch(() => undefined)
      .then(() => {
        if (this.#stamp !== stamp || !this.#page || !this.#host) return
        if (!stamp.heard) return
        this.#stampShown = true
        this.#page.stamp(stamp.element)
        stamp.face(this.#stampFace())
      })
  }

  #dropStamp(): void {
    this.#page?.stamp(null)
    this.#stamp?.dispose()
    this.#stamp = null
    this.#stampFor = null
    this.#stampShown = false
  }

  /** The room's stamp's own still for the stamp's face, where it is held; asked for once the page is idle where it is not. */
  #stampFace(): string | null {
    const word = this.#stillWords.stamp
    if (!word) return null
    const stills = this.#deps.stills ?? liveStills()
    const ask: FlatStillAsk = { of: 'stamp', word, at: [...this.#at], fields: null, cigar: null }
    const url = stills.shown(ask)
    if (!url) this.#askStill(stills, ask)
    return url
  }

  /**
   * The aspects the room is dressed with on this tile, found the room's way
   * (scene/seams/resolve.ts): the view's words and the tile's own, each
   * brought as it stands on the tile, so a module the filling tile names
   * stands in place of the package's. Each with what it offers.
   */
  async #readAspects(at: readonly string[]): Promise<FlatAspect[]> {
    const registry = (this.#deps.registry ?? liveRegistry)()
    if (!registry) return []
    const resolve = this.#deps.resolve ?? sceneResolve
    const all = await resolve.words(registry, at)
    // The cigar beside the header and the pen are the page's pictures, by their roles: never a line.
    this.#stillWords = stillWordsOf(registry, all)
    const words = all.filter(word => !DRAWN_HERE.has(String(registry.roleOf(word))))
    // The tile is named, never left to where the seam was last asked about.
    const brought = await resolve.bring(registry, words, at)
    const choices = this.#deps.choices ?? sceneChoices
    const aspects: FlatAspect[] = []
    this.#artifacts.clear()
    this.#namer = null
    for (const artifact of brought) {
      const aspect = artifact.aspect
      // The one that names the entry is not a line on the page: it is asked when the cigar is chosen.
      if (aspect?.names && !DRAWN_HERE.has(String(artifact.role))) this.#namer ??= artifact
      if (!aspect || aspect.names || DRAWN_HERE.has(String(artifact.role))) continue
      this.#artifacts.set(artifact.name, artifact)
      const part = aspect.partKey ? borrowed(this.#deps.say ?? flatWord, aspect.partKey, aspect.part) : aspect.part
      const offered: DecorChoice[] = await choices.answers(artifact.name, aspect, () => [...at, artifact.name]).catch((): DecorChoice[] => [])
      aspects.push({ word: artifact.name, part, wheel: isWheelWord(artifact.name), choices: offered })
    }
    return aspects
  }

  /** The hive's cigar catalog, through its one shim. */
  #catalog(): CatalogView | null {
    try { return (this.#deps.catalog ? this.#deps.catalog() : cigarCatalog()) ?? null } catch { return null }
  }

  /** The band of the cigar a signature names: as the catalog holds it (with the words as written, where it
   *  still has them: a record keeps only their folded form), else one of the house's examples, else read
   *  from the bytes held under the signature. */
  async #readCigar(sig: string | undefined): Promise<FlatCigar | null> {
    if (!sig) return null
    try {
      const catalog = this.#catalog()
      const known = (await catalogNow(catalog)).find(cigar => cigar.sig === sig)
      if (known) return cigarOf(known.record, known.written)
      if (catalog) {
        const example = (await houseCigars().catch(() => [])).find(cigar => cigar.sig === sig)
        if (example) return cigarOf(example.record, example.words)
      }
      const blob = await (this.#deps.resource ?? liveResource)(sig)
      if (!blob) return null
      const parsed = await parseCigarRecord(await bytesOf(blob), sig)
      return parsed.ok ? cigarOf(parsed.record) : null
    } catch { return null }
  }

  // ── drawing ──────────────────────────────────────────────────────────────

  #cigarOf(fields: Pick<JournalFields, 'cigar'>): FlatCigar | null {
    return fields.cigar ? this.#cigars.get(fields.cigar) ?? null : null
  }

  #shownCigar(): FlatCigar | null {
    return this.#standing.kind === 'entry' ? this.#cigarOf(this.#standing.fields) : null
  }

  /** The marks the page shows: every rating word to one who may mark, only the words marked to a reader. */
  #marks(fields: JournalFields, words: readonly string[], label: (word: string) => string, editable: boolean): FlatSheet['ratings'] {
    if (!ratingsShown(fields, this.#shown) || !words.length) return null
    const marks = ratingsOf(fields, words, label)
    const shown = editable ? marks : marks.filter(mark => mark.mark !== null)
    return shown.length ? shown : null
  }

  #paint(): void {
    const page = this.#page
    if (!page) return
    page.update(this.#view())
  }

  #view(): FlatPageView {
    const standing = this.#standing
    if (standing.kind === 'loading' || standing.kind === 'unread') return { kind: standing.kind }
    if (standing.kind === 'none') {
      // Only the blank sheet shows a picture (the pen beside it; no cigar is known): a reader's empty tile asks for none.
      const canBegin = !this.#readOnly() && this.#at.length > 0
      const stills = canBegin ? this.#stillsFor(null, null) : undefined
      return { kind: 'none', canBegin, ...(this.#beginning ? { beginning: true } : {}), ...(stills ? { stills } : {}) }
    }
    const say = this.#deps.say ?? flatWord
    const locale = (this.#deps.locale ?? liveLocale)()
    const name = borrowed(say, 'journal.name', 'Cigar Journal')
    const partOf = (word: string): string => borrowed(say, `journal.post.aspect.${word}`, spelled(word))
    if (standing.kind === 'legacy') {
      const read = standing.read
      const lines = Object.entries(read.aspects).map(([word, answers]) => ({
        word,
        part: this.#aspects.find(aspect => aspect.word === word)?.part ?? partOf(word),
        wheel: isWheelWord(word),
        answers: answers.map(stored => answerOf(this.#aspects.find(aspect => aspect.word === word), word, stored)),
      }))
      const sheet: FlatSheet = {
        name, title: read.named || name, when: '', cigar: null, text: read.text, wordsHeld: read.from === 'note' || read.held,
        lines, ratings: null, photos: 0, shelf: [], editable: false, legacy: true,
      }
      return { kind: 'sheet', sheet }
    }
    const fields = standing.fields
    const editable = !this.#readOnly()
    const cigar = this.#cigarOf(fields)
    const line = cigar?.line ?? ''
    const words = markRows(fields.ratings, this.#ratingWords)
    const ratingLabel = (word: string): string => markName(word, say)
    const sheet: FlatSheet = {
      name,
      title: entryTitle(line, fields.when, locale),
      when: entryTitle('', fields.when, locale, true),
      cigar,
      text: standing.text,
      wordsHeld: standing.wordsHeld,
      lines: linesOf(fields, this.#aspects, partOf),
      ratings: this.#marks(fields, words, ratingLabel, editable),
      ...(minutesShown(fields, this.#shown) ? { minutes: typeof fields.minutes === 'number' ? fields.minutes : null } : {}),
      photos: fields.photos?.length ?? 0,
      ...this.#picturesOf(fields, cigar),
      shelf: editable
        ? shelfOf(fields, this.#aspects, this.#shown, { ratings: say('journal.flat.shelf.ratings'), minutes: say('journal.flat.shelf.minutes') }, words.length > 0)
        : [],
      editable,
      band: editable ? this.#band : null,
    }
    return { kind: 'sheet', sheet }
  }

  /** The stills and the prints the sheet shows, as far as they have come. */
  #picturesOf(fields: JournalFields, cigar: FlatCigar | null): Pick<FlatSheet, 'stills' | 'prints'> {
    const stills = this.#stillsFor(fields, cigar)
    const prints = this.#printsFor(fields.photos)
    return { ...(stills ? { stills } : {}), ...(prints ? { prints } : {}) }
  }

  /**
   * The artifacts' own pictures (the cigar beside the header, the pen), where
   * they have been drawn. One not drawn yet is asked for once the page is
   * idle, and the page is drawn again when it comes. Never waited for. The
   * cigar's only once the entry's cigar is known: the page shows no picture
   * of a cigar nobody chose, so none is drawn for it.
   */
  #stillsFor(fields: JournalFields | null, cigar: FlatCigar | null): FlatStillPictures | undefined {
    const stills = this.#deps.stills ?? liveStills()
    const shown: Partial<Record<FlatStillOf, string>> = {}
    for (const of of Object.keys(FLAT_STILL_ROLES) as FlatStillOf[]) {
      const word = this.#stillWords[of]
      // The stamp's face is the stamp's own (#stampFace), never a picture on the sheet.
      if (!word || of === 'stamp' || (of === 'cigar' && !cigar)) continue
      const ask: FlatStillAsk = { of, word, at: [...this.#at], fields, cigar }
      const url = stills.shown(ask)
      if (url) shown[of] = url
      else this.#askStill(stills, ask)
    }
    return Object.keys(shown).length ? shown : undefined
  }

  #askStill(stills: FlatStills, ask: FlatStillAsk): void {
    const key = stillKey(ask)
    if (this.#stillsAsked.has(key) || stills.stopped) return
    const registry = (this.#deps.registry ?? liveRegistry)() as FlatStillRegistry | undefined
    if (!registry) return
    this.#stillsAsked.add(key)
    whenIdle(() => {
      if (!this.#host || !sameAt(ask.at, this.#at)) { this.#stillsAsked.delete(key); return }
      void stills.ask(registry, ask).then(url => {
        if (!url || !this.#host || !sameAt(ask.at, this.#at)) return
        if (ask.of === 'stamp') { if (this.#stampShown) this.#stamp?.face(url) } else this.#paint()
      })
    })
  }

  /** The prints laid on the sheet: the entry's first pictures held here, each read once while the page is up. */
  #printsFor(photos: readonly string[] | undefined): readonly FlatPrint[] | undefined {
    const laid: FlatPrint[] = []
    for (const sig of (photos ?? []).filter(one => SIG.test(String(one))).slice(0, FLAT_PRINTS_LAID)) {
      const url = this.#printUrls.get(sig)
      if (url) { laid.push({ sig, url }); continue }
      if (url === null) continue
      const source = this.#prints ??= (() => { try { return (this.#deps.prints ?? livePrints)() } catch { return null } })()
      if (!source) continue
      this.#printUrls.set(sig, null)
      void source.urlFor(sig, true).catch((): null => null).then(found => {
        if (this.#prints !== source) return
        this.#printUrls.set(sig, found)
        if (found && this.#host) this.#paint()
      })
    }
    return laid.length ? laid : undefined
  }

  // ── keeping ──────────────────────────────────────────────────────────────

  /** Change the entry: shown at once, kept through the store, taken back if it did not land. */
  #change(make: (fields: JournalFields) => JournalFields): void {
    const standing = this.#standing
    if (standing.kind !== 'entry' || this.#readOnly()) return
    const next = make(standing.fields)
    if (next === standing.fields) { this.#paint(); return }
    standing.fields = next
    this.#paint()
    // Words written and not yet kept go with it: the document this keeps names them, never the old words.
    const pending = standing.wordsHeld && standing.text !== standing.keptText
    void this.#keep({ fields: next, ...(pending ? { text: standing.text } : {}) })
  }

  #keepText(text: string): void {
    const standing = this.#standing
    if (standing.kind !== 'entry' || this.#readOnly() || !standing.wordsHeld) return
    standing.text = text
    this.#paint()
    void this.#keep({ fields: standing.fields, text })
  }

  async #keep(change: { readonly fields: JournalFields; readonly text?: string }): Promise<void> {
    const store = (this.#deps.store ?? liveStore)()
    const turn = this.#turn
    const at = this.#at
    const asked: Asked = { ...change, seq: ++this.#asked }
    this.#page?.say({ tone: 'keeping', words: this.#say('journal.flat.state.keeping') })
    let kept: EntryKept
    try {
      kept = store ? await store.keep(at, change.text !== undefined ? { fields: change.fields, text: change.text } : { fields: change.fields }) : { ok: false, unkept: 'hive' }
    } catch (error) { kept = { ok: false, unkept: 'commit', error } }
    if (turn !== this.#turn) return
    const standing = this.#standing
    if (standing.kind !== 'entry') return
    const last = asked.seq === this.#asked
    if (kept.ok) {
      const fields = fieldsOf(kept.journal)
      standing.kept = fields
      if (change.text !== undefined) standing.keptText = change.text
      if (this.#failed && this.#failed.seq < asked.seq) this.#failed = null
      if (last) {
        // Nothing asked after it: the page is what the hive holds.
        standing.fields = fields
        this.#paint()
        this.#page?.say({ tone: 'kept', words: this.#say('journal.flat.state.kept') })
        return
      }
      // A later change is on its way, built on this one: it stays on the page. Words kept under it
      // are named by it from now on, so the changes still to be asked name them too.
      if (change.text !== undefined) {
        const { words: _old, ...rest } = standing.fields
        standing.fields = kept.journal.words ? { ...rest, words: kept.journal.words } : rest
      }
      return
    }
    // A later change carries this one, and its own answer decides: nothing is taken back yet.
    if (!last) return
    // Not kept, and nothing after it: the page goes back to what is kept, and says so.
    standing.fields = standing.kept
    standing.text = standing.keptText
    this.#failed = asked
    this.#paint()
    const unread = 'unkept' in kept && (kept.unkept === 'unread' || kept.unkept === 'head')
    const refused = 'refusal' in kept ? kept.refusal : null
    this.#page?.say({
      tone: 'failed',
      words: refused
        ? borrowed(this.#deps.say ?? flatWord, `journal.refusal.${refused.code}`, this.#say('journal.flat.state.failed'), { ...refused.params })
        : this.#say(unread ? 'journal.flat.state.unread' : 'journal.flat.state.failed'),
      again: !refused && !unread,
    })
  }

  #again(): void {
    const failed = this.#failed
    const standing = this.#standing
    if (!failed || standing.kind !== 'entry') return
    this.#failed = null
    standing.fields = failed.fields
    if (failed.text !== undefined) standing.text = failed.text
    this.#paint()
    void this.#keep(failed.text !== undefined ? { fields: failed.fields, text: failed.text } : { fields: failed.fields })
  }

  // ── drawers ──────────────────────────────────────────────────────────────

  #closePanel(): void {
    const panel = this.#panel
    this.#panel = null
    this.#ticket = null
    this.#page?.drawer(false)
    try { panel?.close() } catch { /* already down */ }
  }

  /** Escape, or the way out: a drawer that is out goes first, then the page. */
  #escape(): void {
    if (this.#panel) {
      const from = this.#panelFrom
      this.#closePanel()
      this.#focusFirst(from)
      return
    }
    this.close()
  }

  /** Focus the first of these that is drawn; the page itself when none is. */
  #focusFirst(keys: readonly string[]): void {
    const page = this.#page
    if (!page) return
    for (const key of keys) if (key && page.focusKey(key)) return
    page.element.focus()
  }

  /** Where a drawer is drawn out from, in the drawers' own pixels: level with the thing pressed, and
   *  as wide as the sheet it is on, so the drawer stands beside the sheet where there is room
   *  and never over the answers it is changing; on a narrow screen it comes over the sheet. */
  #spotOf(from: HTMLElement): { x: number; y: number; width: number } {
    const surface = this.#page?.surface
    const box = from.getBoundingClientRect()
    const sheet = (from.closest('.hc-jflat-sheet') as HTMLElement | null)?.getBoundingClientRect() ?? box
    const origin = surface?.getBoundingClientRect() ?? { left: 0, top: 0 }
    return { x: sheet.left - origin.left + sheet.width / 2, y: box.top - origin.top + box.height / 2, width: sheet.width }
  }

  /** Open an aspect's drawer (or the flavour wheel) beside the thing pressed. */
  #offer(word: string, from: HTMLElement): void {
    const page = this.#page
    const artifact = this.#artifacts.get(word)
    const aspect = this.#aspects.find(one => one.word === word)
    const standing = this.#standing
    if (!page || !artifact?.aspect || !aspect || standing.kind !== 'entry') return
    this.#closePanel()
    const spot = this.#spotOf(from)
    const pressed = from.dataset['key'] ?? ''
    // From the shelf, the part comes onto the page as soon as it is answered: its line is where focus goes back.
    this.#panelFrom = pressed.startsWith('shelf-') ? [`line-${word}`, pressed] : [pressed, `line-${word}`]
    const choices = this.#deps.choices ?? sceneChoices
    const ticket = {}
    this.#ticket = ticket
    const live = (): boolean => this.#ticket === ticket
    page.drawer(true)
    const opened: SceneChoicesPanel = choices.offer({
      host: page.surface,
      artifact: {
        name: artifact.name,
        label: aspect.part,
        ...(artifact.hint !== undefined ? { hint: artifact.hint } : {}),
        ...(artifact.hintKey !== undefined ? { hintKey: artifact.hintKey } : {}),
        aspect: { names: false },
      },
      choices: aspect.choices,
      chosen: [...(standing.fields.aspects?.[word] ?? [])],
      beside: spot,
      at: spot,
      chose: choice => { if (live()) this.#change(fields => withAnswer(fields, word, storedOf(choice))) },
      unchose: choice => { if (live()) this.#change(fields => withoutAnswer(fields, word, choice.id ?? choice.label)) },
      away: () => {
        if (!live()) return
        this.#closePanel()
        this.#focusFirst([`line-${word}`, pressed])
      },
    })
    if (live()) this.#panel = opened
  }

  #fromShelf(key: string, from: HTMLElement): void {
    if (key === FLAT_RATINGS || key === FLAT_MINUTES) {
      this.#shown.add(key)
      this.#paint()
      this.#focusFirst([key === FLAT_RATINGS ? this.#firstMarkKey() : 'minutes-dial'])
      return
    }
    const word = aspectOfKey(key)
    if (word) this.#offer(word, from)
  }

  #firstMarkKey(): string {
    const fields = this.fields
    const word = markRows(fields?.ratings, this.#ratingWords)[0]
    return word ? `rate-${word}-${fields?.ratings?.[word] ?? 1}` : ''
  }

  // ── the cigar ────────────────────────────────────────────────────────────

  /** The one path a cigar is chosen by, over this page's catalog, its words and its way of holding bytes. */
  #chooser(): CigarChooser {
    if (this.#deps.chooser) return this.#deps.chooser
    return this.#path ??= cigarChooser({
      catalog: () => this.#catalog(),
      // The page's own word where it has one; else the English of the fragment that owns the key.
      say: (key, params) => {
        const said = this.#say(key, params ? { ...params } : undefined)
        return said && said !== key ? said : cigarOfferEnglish(key, params)
      },
      ...(this.#deps.hold ? { hold: this.#deps.hold } : {}),
    })
  }

  /** What this entry already says, read by word as the room's draft reads it: its cigar, and each aspect's answers. */
  #said(fields: JournalFields): (word: string) => readonly DecorValue[] {
    return word => (word === CIGAR_WORD ? (fields.cigar ? [fields.cigar] : []) : [...(fields.aspects?.[word] ?? [])])
  }

  /**
   * The drawer of cigars, and who dealt it: the one path, as the artifact that names the entry on this tile
   * wears it; else the path itself. Either way it is the same offer, so the house's examples lie there where
   * nobody has written a cigar. Asked on the tile's journal (the entry's parent), so the cigars its entries
   * name are heard as the participant's first. Never rejects.
   */
  async #cigarDrawer(fields: JournalFields): Promise<{ via: FlatCigarPath; items: readonly DecorChoice[]; suggestions: readonly DecorChoice[] }> {
    let entries: Iterable<MatchEntry> = []
    try { entries = (await this.#deps.entries?.()) ?? [] } catch { entries = [] }
    const ask: CigarChooserAsk = { entries, read: this.#said(fields), ...(this.#at.length ? { journal: this.#at.slice(0, -1) } : {}) }
    const worn = pathOf(this.#namer?.aspect)
    if (worn) {
      try { return { via: worn, ...await worn.drawer(ask) } } catch { /* the path itself stands in */ }
    }
    const path = this.#chooser()
    try { return { via: path, ...await path.drawer(ask) } } catch { return { via: path, items: [], suggestions: [] } }
  }

  /** Open the drawer of cigars beside the thing pressed: the same drawer the aspects open. */
  #chooseCigar(from: HTMLElement): void {
    const page = this.#page
    const standing = this.#standing
    if (!page || standing.kind !== 'entry') return
    this.#closePanel()
    const turn = this.#turn
    const pressed = from.dataset['key'] ?? 'band'
    const ticket = {}
    this.#ticket = ticket
    const live = (): boolean => this.#ticket === ticket && this.#page === page && turn === this.#turn && this.#standing.kind === 'entry'
    void this.#cigarDrawer(standing.fields).then(({ via, items, suggestions }) => {
      const now = this.#standing
      if (!live() || now.kind !== 'entry') return
      const spot = this.#spotOf(from)
      this.#panelFrom = [pressed, 'band', 'cigar']
      const chosen = now.fields.cigar
      page.drawer(true)
      const opened = (this.#deps.choices ?? sceneChoices).offer({
        host: page.surface,
        artifact: {
          ...(this.#namer ? { name: this.#namer.name } : {}),
          label: this.#say('journal.flat.cigar.title'),
          aspect: { names: true },
        },
        choices: items,
        ...(suggestions.length ? { suggestions } : {}),
        ...(chosen ? { chosen: [chosen] } : {}),
        one: true,
        beside: spot,
        at: spot,
        chose: choice => { if (live()) void this.#cigarChosen(via, choice) },
        away: () => {
          if (!live()) return
          this.#closePanel()
          this.#focusFirst([pressed, 'band'])
        },
      })
      if (live()) this.#panel = opened
    })
  }

  /**
   * A card was chosen, or words were written on the blank card. A card is the cigar: whoever dealt it keeps
   * it as its record, and the entry names that signature. Words are read as a cigar's (maker, line, vitola)
   * and laid on the band, to be finished by hand.
   */
  async #cigarChosen(via: FlatCigarPath, choice: DecorChoice): Promise<void> {
    const turn = this.#turn
    const at = this.#at
    const here = (): boolean => turn === this.#turn && at === this.#at && !!this.#host
    this.#closePanel()
    if (typeof choice.id !== 'string' || !SIG.test(choice.id)) {
      const typed = String(choice.label ?? '').trim()
      if (!typed) { this.#focusFirst(['band', 'cigar']); return }
      let words: Partial<CigarWords> | null = null
      try { words = await this.#chooser().written(typed) } catch { words = null }
      if (!here()) return
      this.#band = words ?? { brand: typed }
      this.#paint()
      this.#focusFirst(['band-brand'])
      return
    }
    // The draft the path sets the entry's cigar through: the page names it once the band can be read.
    let named: string | null = null
    const draft = { set: (word: string, values: readonly DecorValue[]): void => { if (word === CIGAR_WORD && typeof values[0] === 'string') named = values[0] } }
    let sig: string | null
    try { sig = (await via.chose(choice, draft)) ?? named } catch { sig = named }
    if (!here()) return
    if (!sig) {
      this.#page?.say({ tone: 'failed', words: this.#say('journal.flat.state.failed') })
      this.#paint()
      return
    }
    await this.#nameCigar(sig, turn, at)
  }

  /** Name a kept cigar in the entry, on the tile it was chosen on, with its band where it can be read. */
  async #nameCigar(sig: string, turn: number, at: readonly string[], band?: FlatCigar | null): Promise<void> {
    const read = band ?? await this.#readCigar(sig)
    // The page went to another tile, or down, meanwhile: the cigar is named on no entry here.
    if (turn !== this.#turn || at !== this.#at || !this.#host) return
    if (read) this.#cigars.set(sig, read)
    this.#change(fields => ({ ...fields, cigar: sig }))
    this.#focusFirst(['band', 'cigar'])
  }

  async #keepBand(words: CigarWords | null): Promise<void> {
    if (!words) { this.#band = null; this.#paint(); this.#focusFirst(['band', 'cigar']); return }
    this.#band = null
    await this.#keepCigar(words)
  }

  /** Keep a cigar written out on the band as its record, by the one path, and name it in the entry: on the
   *  tile it was written on. */
  async #keepCigar(written: CigarWords): Promise<void> {
    const turn = this.#turn
    const at = this.#at
    const made = await this.#chooser().kept(written)
    // The page went to another tile, or down, while the cigar was kept: it is not named on any entry here.
    if (turn !== this.#turn || at !== this.#at || !this.#host) return
    if (!made.ok) {
      this.#page?.say({
        tone: 'failed',
        words: borrowed(this.#deps.say ?? flatWord, `journal.cigar.refusal.${made.refusal.code}`, this.#say('journal.flat.state.failed'), { ...made.refusal.params }),
      })
      this.#paint()
      return
    }
    await this.#nameCigar(made.sig, turn, at, cigarOf(made.record, written))
  }

  // ── a new entry ──────────────────────────────────────────────────────────

  /**
   * Ask the journal to begin an entry here, and stay: the entry seam opens
   * the tile it made as a view (`view:open-for-tile`, scene/seams/entry.ts),
   * and the page opens on that tile, so one who reads the journal as a page
   * goes on reading it as a page.
   */
  #begin(): void {
    if (this.#readOnly() || this.#beginning) return
    const now = this.#deps.now ?? Date.now
    const since = now()
    const off = fromNow<{ view?: string; segments?: readonly string[]; at?: number }>(OPEN_FOR_TILE, asked => {
      if (asked?.view !== JOURNAL_VIEW || !Array.isArray(asked.segments) || !asked.segments.length) return
      if (typeof asked.at === 'number' && asked.at < since) return
      this.#stopBeginning()
      if (this.#host) this.open(asked.segments)
    })
    const timer = setTimeout(() => {
      if (!this.#beginning) return
      this.#stopBeginning()
      this.#paint()
      this.#page?.say({ tone: 'failed', words: this.#say('journal.flat.begin.failed') })
    }, BEGIN_WAIT_MS)
    this.#beginning = { since, off, timer }
    this.#paint()
    this.#page?.say({ tone: 'keeping', words: this.#say('journal.flat.begin.waiting') })
    ;(this.#deps.begin ?? liveBegin)(this.#at)
  }

  #stopBeginning(): void {
    const beginning = this.#beginning
    if (!beginning) return
    this.#beginning = null
    clearTimeout(beginning.timer)
    try { beginning.off() } catch { /* already gone */ }
  }
}
