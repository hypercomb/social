// revolucionstyle.com/decor/scene/seams/draft.ts
//
// SEAM (CT11): read and write the entry in progress. Owner: W1-04.
//
// THE ONE WAY AN ARTIFACT READS AND WRITES THE ENTRY. What a page shows is the
// entry's words; what is kept is the entry, through the journal's one store
// (journal/entry/journal-store.ts, registered by entry-slot.drone.ts under
// `JOURNAL_STORE_KEY`):
//
//   · THE ENTRY is the tile the scene is made for (seams/entry.ts) WHEN IT IS
//     ONE: its layer names a document in the `journal` slot (an entry is made
//     by `journal new`, journal/entry/entry-create.ts, under a name no one
//     else mints, D-4). The document names the words by signature. Every keep
//     is a new document and one commit, so every version of the page is in
//     the tile's history.
//   · A TILE THAT IS NOT AN ENTRY (a journal written before this build, the
//     participant's own `/cigar-journal`) is never made into one here: its
//     name is a molecule anyone may share, and a journal turned entry would
//     put every new smoke beside it instead of in it (entryHome). Its page is
//     kept as it was kept before this build: the words a resource, their
//     signature in the `page` slot of the artifact's tile (or the journal's,
//     while it has no child of the artifact's name).
//   · READ: the entry's `journal` slot first. Otherwise the page: the `page`
//     slot of the artifact's own tile, then of the journal's tile, then the
//     artifact tile's first note. The store reads all three; this seam says
//     where to look.
//   · KEEP INTO AN ENTRY: forward only, into the `journal` slot. What the
//     entry already said is kept (its time, its cigar, its ratings, ...), the
//     words are replaced, and the answers the page's lines give for the
//     aspects on the stage are written into the document's `aspects` by
//     aspect word, so a decision set down on the page lands in the entry as
//     an answer as well as a line (successor to writeAspect: the line is
//     still written by kit/decor.ts `writeAspect`, and read back here into
//     the entry). An answer an aspect offers with an id is kept as the id
//     (CT6); any other is kept as written. A line for a word no artifact on
//     the stage answers to stays prose.
//
// Words under the pen are kept however the scene is left: the writing box
// hands them over when it is dropped, and where they go (the entry's tile)
// is settled when they are handed, never by where the participant has walked
// since. One draft outlives the scenes it serves, so a keep still on its way
// when a scene is taken down lands before the next scene reads.
//
// WHAT WAS NEVER SHOWN IS NEVER WRITTEN OVER. The draft remembers, per
// artifact, what the page it handed was made of (`Seen`). A keep reads the
// place again first, and does not write when:
//   · what is there still cannot be read (an entry, its words or an old page
//     whose bytes are not here yet): it says so and asks for a moment;
//   · what is there now holds words the participant never saw (bytes that
//     arrived since the read, words written on another device): it hands the
//     page those words with the participant's beneath them, and says so; the
//     next keep keeps both.
// A keep that does not land leaves the words marked unkept, so the same
// words handed again (the pen lifted again, the scene left) are kept again.
//
// WITHOUT THE STORE (a hive whose entry bee is not loaded: an older package
// set, or a world that does not load it) the seam reads and keeps the page
// exactly as before this build. Nothing is lost for want of the bee.
//
// TOLD IN THIRDS (D-55). A third is a heading line in the same words
// (journal/thirds/page-thirds.ts): a decision is written into the third it is
// handed for, and into the whole smoke's words, before the first heading,
// where it is handed for none. The entry's `aspects` stay the answers of the
// whole page, every third's together: each answer once, and one that comes in
// stops at one stop, the last third's. A page with no heading is written and
// kept exactly as before there were thirds.

import { EffectBus, moleculeKey } from '@hypercomb/core'
import { childNamesAt } from '../../../../commands/trait-read.js'
import { DECOR_REGISTRY_KEY, unwriteAspect, writeAspect, type DecorAspect, type DecorRegistry } from '../../kit/decor.js'
import { JOURNAL_LIMITS, isJournalWord, journalRefusal, type Journal } from '../../../journal/entry/journal-document.js'
import {
  JOURNAL_STORE_KEY,
  LEGACY_PAGE_SLOT,
  keptText,
  readPage,
  type EntryKept,
  type EntryRead,
  type EntryReadOptions,
  type JournalFields,
  type JournalStore,
} from '../../../journal/entry/journal-store.js'
import { CHOICE_LIST_KIND, choiceLabelKey, type StarterList, type StarterValue } from '../../../journal/choices/choice-list.js'
import { tunedWhole, tuningOf } from '../../../journal/choices/choice-tuning.js'
import { thirdsUnion } from '../../../journal/thirds/page-thirds.js'
import { editPoint, pointText, pointsOf, pointsSmoked } from '../../../journal/timeline/smoke-points.js'
import { foldValue, isValueId } from '../../../cigar/cigar-words.js'
import { journalWord, journalWordsEverywhere } from '../../../journal/words/journal-words.js'
import { sceneService } from '../scene-host.js'
import { journalDoorRefuses } from '../../../journal/door/door-reads.js'
import { openEntries, type OpenEntry } from '../../../journal/entry/entry-open.js'
import { en as ENGLISH } from './draft/words/words.json'

type NoteShape = { id: string; text: string }
type NotesShape = { getNotesAtSegments(segments: readonly string[]): Promise<NoteShape[]> }
type HistoryShape = {
  sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
  currentLayerAt(locSig: string): Promise<Record<string, unknown> | null>
}
type CommitterShape = {
  update(segments: readonly string[], layer: { name?: string; [slot: string]: unknown }, nameSlots?: ReadonlySet<string>): Promise<string>
}
type StoreShape = { putResource(blob: Blob): Promise<string>; getResource(sig: string): Promise<Blob | null> }
type EntryStoreShape = Pick<JournalStore, 'read' | 'keep'>

/** The layer slot a page written before this build keeps its words in: the
 *  signature of the words, never the words. One constant, the store's. */
const PAGE_SLOT = LEGACY_PAGE_SLOT

/** What a read asks of the scene it reads for. */
export interface SceneDraftReading {
  /** The artifacts on the stage. */
  names(): readonly string[]
  /** Whether an artifact is written on. */
  page(name: string): boolean
  /** Whether the scene that asked is still the scene. */
  current(): boolean
  /** Hand an artifact the words its tile holds. */
  hand(name: string, text: string): void
}

export interface SceneDraft {
  /** Stand on the tile a scene was made for. Everything read and kept goes
   *  by it, never by where the participant has walked to since. */
  stand(at: readonly string[]): void
  /** The tile named for an artifact: the tile stood on when that is the
   *  artifact itself, else its child of that name. */
  tileOf(name: string): string[]
  /** What is written on an artifact now. */
  written(name: string): string | undefined
  /** The words an artifact holds with an aspect's decision written in: into
   *  one point's words where a `point` of the smoke's timeline is handed, a
   *  third or any other (its heading is written with its first words), else
   *  into the whole smoke's. A decision that names the cigar is the first
   *  line whichever is handed. */
  withDecision(name: string, part: string, decision: string, names: boolean, point?: string | null): string
  /** The words an artifact holds with one point's words changed by `edit`
   *  and everything else left as it is (journal/timeline `editPoint`);
   *  `point` null: the whole smoke's. */
  within(name: string, point: string | null, edit: (text: string) => string): string
  /** The words of one point of what an artifact holds, its heading left out;
   *  `point` null: all it holds, as written. */
  wordsAt(name: string, point: string | null): string
  /** The words an artifact holds with the name an aspect set down taken off again. */
  withoutName(name: string, choice: { readonly label: string; readonly id?: string }): string
  /** Every way an aspect's part opens a line on an artifact's page, the one
   *  to write under first: the way the page already opens it, else the
   *  hive's language's word, then its English, then its word in each other
   *  language the journal carries. The room writes its lines in the hive's
   *  language, as the flat page does, and finds one by any way it is said,
   *  so a line written in another language, even one the hive no longer
   *  speaks, is joined, never doubled (W3-12 F18, W3-12F). With a `point`,
   *  the way that point's own words open it; without, the whole smoke's. */
  partsOf(name: string, aspect: Pick<DecorAspect, 'part' | 'partKey'>, point?: string | null): string[]
  /** Hand every written artifact the words its entry holds. */
  read(reading: SceneDraftReading): Promise<void>
  /** Keep an artifact's words in the entry. One keep at a time, in order. */
  keep(name: string, text: string): Promise<void>
  /** Forget the scene that was: its tile and what it held. A keep on its way
   *  still lands. */
  clear(): void
}

/** The draft's own words, in the hive's language; its English where no
 *  language service is there (a spec, a page started with no hive). */
type DraftWordKey = keyof typeof ENGLISH
const draftWord = (key: DraftWordKey): string => {
  const said = journalWord(key)
  return said !== key ? said : ENGLISH[key]
}

/** Why a keep did not land, as the participant reads it. */
function unkeptMessage(kept: EntryKept): string {
  if (kept.ok) return ''
  if ('refusal' in kept) {
    const said = journalWord(kept.refusal.key, { ...kept.refusal.params })
    return said !== kept.refusal.key ? said : draftWord('journal.draft.unkept')
  }
  return draftWord(kept.unkept === 'unread' ? 'journal.draft.unread' : 'journal.draft.unkept')
}

function sayUnkept(message: string, why: unknown): void {
  console.warn('[journal-scene] the words could not be kept:', why)
  EffectBus.emit('activity:log', { message, icon: 'error' })
}

/** The entry's time when it is first kept: whole seconds. */
const nowSeconds = (): number => Math.floor(Date.now() / 1000)

/**
 * What the page an artifact was handed was made of, and what has been kept
 * since. One per artifact per read, shared by every keep of those words, so
 * a keep still on its way after the scene is gone still knows it.
 */
interface Seen {
  /** False when the page was handed blank because what it holds is not here
   *  (an entry, its words, or an old page whose bytes have not arrived). */
  held: boolean
  /** What the words shown were: `journal:<words sig>`, `page:<sig>`,
   *  `note:<words>`, or '' for nothing. Words at the place that come from
   *  anything else were never shown. */
  from: string
  /** The words as last read or kept; a keep of these same words has nothing
   *  to do. Absent when nothing is known, so any words are kept. */
  text: string | undefined
}

const unseen = (): Seen => ({ held: false, from: '', text: '' })

/** What a read found, as the page it hands. */
function seenOf(found: EntryRead): Seen {
  switch (found.from) {
    case 'journal': return found.wordsHeld ? { held: true, from: `journal:${found.journal.words ?? ''}`, text: found.text } : unseen()
    case 'page': return found.held ? { held: true, from: `page:${found.pageSig}`, text: found.text } : unseen()
    case 'note': return { held: true, from: `note:${keptText(found.text)}`, text: found.text }
    case 'none': return { held: true, from: '', text: '' }
    default: return unseen()
  }
}

/** A read that failed: never taken for "nothing here". (The store's read
 *  never throws; this is for a store that is not the store.) */
const failedRead = (): EntryRead => ({ from: 'unread', refusal: journalRefusal('unread') })

/** The words a read found, whether or not they were shown. */
const wordsOf = (found: EntryRead): string =>
  found.from === 'journal' || found.from === 'page' || found.from === 'note' ? found.text : ''

/** What a keep carries besides the words: settled when the words are handed. */
interface KeepPlan {
  readonly name: string
  /** The entry open where it was written: the tile it is kept on, made by the first keep. */
  readonly opened: OpenEntry | null
  /** The artifact's own tile: the entry's stand-in at the root, which is never one. */
  readonly own: readonly string[]
  /** The artifact's tile, or the journal's: where its page is kept. */
  readonly home: readonly string[]
  /** Where the read looked, in order. */
  readonly look: Pick<EntryReadOptions, 'pages' | 'note'>
  /** A folded line opener (`flavour`, or the hive's word for it) to the
   *  aspect word it answers (`flavour`). */
  readonly openers: ReadonlyMap<string, string>
  /** Each aspect word on the stage to the aspect that offers its answers. */
  readonly offered: ReadonlyMap<string, Pick<DecorAspect, 'choices'>>
  /** What the page was made of; updated by every keep that lands. */
  readonly seen: Seen
  /** The scene the page was read for, to hand it words that arrived. */
  readonly reading: SceneDraftReading | undefined
}

class EntryDraft implements SceneDraft {
  /** What is written on each artifact that carries words. */
  readonly #written = new Map<string, string>()
  /** The tile each written artifact's page is kept on. */
  readonly #homes = new Map<string, string[]>()
  /** What each written artifact's page was made of. */
  readonly #seen = new Map<string, Seen>()
  #unhear: (() => void) | null = null
  /** The aspects on the stage when it was read. */
  #stage: StageAspects = { openers: new Map(), offered: new Map() }
  #reading: SceneDraftReading | undefined
  #keeping: Promise<void> = Promise.resolve()
  #at: string[] = []

  stand(at: readonly string[]): void {
    this.#at = [...at]
    this.#unhear?.()
    // A mark or a picture made the entry: the words already here go into it.
    this.#unhear = openEntries.hears(at, { made: () => {
      for (const [name, text] of this.#written) {
        const seen = this.#seen.get(name)
        if (!text.trim() || !seen?.held) continue
        seen.text = undefined
        void this.keep(name, text).catch(() => undefined)
      }
    } })
  }

  tileOf(name: string): string[] {
    return this.#at.at(-1)?.trim().toLowerCase() === name ? [...this.#at] : [...this.#at, name]
  }

  written(name: string): string | undefined {
    return this.#written.get(name)
  }

  withDecision(name: string, part: string, decision: string, names: boolean, point: string | null = null): string {
    // The cigar's name is the page's first line, which is no point's.
    return this.within(name, names ? null : point, text => writeAspect(text, part, decision, names))
  }

  within(name: string, point: string | null, edit: (text: string) => string): string {
    return editPoint(this.#written.get(name) ?? '', point, edit, null)
  }

  wordsAt(name: string, point: string | null): string {
    const words = this.#written.get(name) ?? ''
    return point === null ? words : pointText(words, point)
  }

  withoutName(name: string, choice: { readonly label: string; readonly id?: string }): string {
    return unwriteAspect(this.#written.get(name) ?? '', '', [choice.label, choice.id ?? ''], true)
  }

  partsOf(name: string, aspect: Pick<DecorAspect, 'part' | 'partKey'>, point: string | null = null): string[] {
    const ways = waysOf(aspect)
    const text = pointText(this.#written.get(name) ?? '', point)
    // A line is already open under a way where opening it again changes nothing.
    const open = ways.find(way => writeAspect(text, way, '', false) === text)
    return open ? [open, ...ways.filter(way => way !== open)] : ways
  }

  async read(reading: SceneDraftReading): Promise<void> {
    // A keep still on its way (the scene before this one) lands first.
    await this.#keeping
    await openEntries.settle(this.#at)
    const stage = aspectsOnStage(reading.names())
    for (const name of reading.names()) {
      if (!reading.page(name)) continue
      const home = await this.#homeOf(name)
      const store = sceneService<EntryStoreShape>(JOURNAL_STORE_KEY)
      let seen: Seen
      if (store) {
        const entry = this.#entryOf(name)
        const found: EntryRead = entry ? await store.read(entry, this.#look(name, home)).catch(failedRead) : { from: 'none' }
        seen = seenOf(found)
      } else {
        seen = await this.#readPage(name, home)
      }
      if (!reading.current()) return
      const text = seen.held ? seen.text ?? '' : ''
      this.#stage = stage
      this.#reading = reading
      this.#homes.set(name, home)
      this.#seen.set(name, seen)
      this.#written.set(name, text)
      // Words here before anything was told: a page written before entries were.
      if (this.#at.length && text.trim()) openEntries.written(openEntries.at(this.#at))
      reading.hand(name, text)
    }
  }

  /** Where they go is settled HERE, while the scene that wrote them is still
   *  up, so a keep that runs after the scene has gone still lands on the
   *  entry the words were written for. Whether there is anything to keep is
   *  settled when the keep runs, against what has landed by then. */
  keep(name: string, text: string): Promise<void> {
    // A door reads only: nothing written there is kept.
    if (journalDoorRefuses('keep')) return Promise.resolve()
    // What the page says now is known at once; what is kept follows.
    this.#written.set(name, text)
    let seen = this.#seen.get(name)
    if (!seen) this.#seen.set(name, seen = { held: true, from: '', text: undefined })
    const home = this.#homes.get(name) ?? this.tileOf(name)
    const plan: KeepPlan = {
      name,
      opened: this.#at.length ? openEntries.at(this.#at) : null,
      own: this.tileOf(name),
      home,
      look: this.#look(name, home),
      openers: new Map(this.#stage.openers),
      offered: new Map(this.#stage.offered),
      seen,
      reading: this.#reading,
    }
    const next = this.#keeping.then(() => this.#keepNow(plan, text))
    this.#keeping = next.catch(() => undefined)
    return next
  }

  clear(): void {
    this.#written.clear()
    this.#homes.clear()
    this.#seen.clear()
    this.#stage = { openers: new Map(), offered: new Map() }
    this.#reading = undefined
    this.#unhear?.()
    this.#unhear = null
    this.#at = []
  }

  /** The tile an artifact's words belong to when it is an entry: the tile
   *  stood on; at the root, which is never an entry, the artifact's own. */
  #entryOf(name: string): readonly string[] | null {
    return this.#at.length ? openEntries.at(this.#at).entry : this.tileOf(name)
  }

  /** Where an artifact's words are looked for: its page's tile, then the
   *  journal's, then its own tile's first note. */
  #look(name: string, home: readonly string[]): Pick<EntryReadOptions, 'pages' | 'note'> {
    // An entry of the journal's holds its own words; the journal's old page is not its.
    const entry = this.#entryOf(name)
    if (this.#at.length && entry?.join('/') !== this.#at.join('/')) return { pages: entry ? [[...entry]] : [] }
    return { pages: home.length > this.#at.length ? [[...home], [...this.#at]] : [[...home]], note: this.tileOf(name) }
  }

  /**
   * Where an artifact's page is kept. Its own tile when there is one. When
   * the journal has no child of that name (the view's own version is
   * standing in), the words go on the JOURNAL's tile: a layer at a place no
   * tile's children name is reached by nothing. Nothing is made among the
   * hexagons either way.
   */
  async #homeOf(name: string): Promise<string[]> {
    const own = this.tileOf(name)
    if (own.length === this.#at.length || !this.#at.length) return own
    const children = await childNamesAt(this.#at).catch(() => [] as string[])
    return children.some(child => child.trim().toLowerCase() === name) ? own : [...this.#at]
  }

  async #keepNow(plan: KeepPlan, text: string): Promise<void> {
    const seen = plan.seen
    if (seen.text === text) return
    const store = sceneService<EntryStoreShape>(JOURNAL_STORE_KEY)
    if (!store) {
      await this.#keepPage(plan.home, text, seen)
      return
    }
    // What is there now, read after every keep before this one, so what
    // another part of the room wrote into the entry (a cigar, a rating)
    // stays, and words that arrived since the read are seen.
    let entry = plan.opened ? plan.opened.entry : plan.own
    let now: EntryRead = entry ? await store.read(entry, plan.look).catch(failedRead) : { from: 'none' }
    const there = seenOf(now)
    if (!there.held) {
      sayUnkept(draftWord('journal.draft.unread'), now)
      return
    }
    const words = wordsOf(now)
    // The words last seen or kept here are nobody else's, whatever signature
    // the history names them by now (it keeps a page in an envelope of its own).
    const known = seen.text !== undefined && keptText(words) === keptText(seen.text)
    if (words.trim() && !known && there.from !== seen.from && keptText(words) !== keptText(text)) {
      this.#arrived(plan, there, words, text)
      return
    }
    if (now.from !== 'journal' && plan.opened && text.trim()) {
      // The first thing kept makes the entry (D-51).
      const made = await openEntries.make(plan.opened)
      const fresh = made ? await store.read(made).catch(failedRead) : null
      if (made && fresh?.from === 'journal') { entry = made; now = fresh }
    }
    if (now.from !== 'journal' || !entry) {
      // Nothing was opened, or none could be made: the page, as it was kept before.
      if (plan.opened && !plan.opened.entry) {
        if (text.trim()) sayUnkept(draftWord('journal.draft.unkept'), 'no entry could be made')
        return
      }
      await this.#keepPage(plan.home, text, seen)
      return
    }
    const lists = await startersOf(plan.offered)
    const kept = await store.keep(entry, {
      fields: fieldsFor(now.journal, text, plan.openers, word => lists.get(word)),
      text,
    })
    if (!kept.ok) {
      sayUnkept(unkeptMessage(kept), 'refusal' in kept ? kept.refusal : kept)
      return
    }
    openEntries.kept(entry)
    seen.held = true
    seen.from = `journal:${kept.journal.words ?? ''}`
    seen.text = text
  }

  /**
   * Words the participant never saw are at the place now. Nothing is
   * written; the page is handed those words with the participant's beneath
   * them, so the next keep keeps both. A scene already gone is handed
   * nothing, and the keep is said not to have landed.
   */
  #arrived(plan: KeepPlan, there: Seen, words: string, text: string): void {
    plan.seen.held = true
    plan.seen.from = there.from
    plan.seen.text = words
    if (!plan.reading?.current()) {
      sayUnkept(draftWord('journal.draft.unkept'), 'words arrived after the scene was left')
      return
    }
    const both = text.trim() ? `${keptText(words)}\n\n${text}` : words
    this.#written.set(plan.name, both)
    plan.reading.hand(plan.name, both)
    sayUnkept(draftWord('journal.draft.arrived'), 'words written elsewhere arrived first')
  }

  // ── the page as it was kept before the store ──────────────────────────

  /** The words of the page, without the store: the artifact's tile, then
   *  the journal's, then the artifact tile's first note. */
  async #readPage(name: string, home: readonly string[]): Promise<Seen> {
    let page = await this.#pageAt(home).catch(() => undefined)
    if (!page && home.length > this.#at.length) page = await this.#pageAt(this.#at).catch(() => undefined)
    if (page) return { held: true, from: `page:${page.sig}`, text: page.text }
    const first = (await sceneService<NotesShape>('@diamondcoreprocessor.com/NotesService')
      ?.getNotesAtSegments(this.tileOf(name)).catch(() => []))?.[0]
    return first ? { held: true, from: `note:${keptText(first.text ?? '')}`, text: first.text ?? '' } : { held: true, from: '', text: '' }
  }

  /** The words a tile's page holds, if it has a page at all. */
  async #pageAt(segments: readonly string[]): Promise<{ sig: string; text: string } | undefined> {
    const history = sceneService<HistoryShape>('@diamondcoreprocessor.com/HistoryService')
    const store = sceneService<StoreShape>('@hypercomb.social/Store')
    if (!history || !store) return undefined
    const layer = await history.currentLayerAt(await history.sign({ explorerSegments: () => segments }))
    const held = layer?.[PAGE_SLOT]
    const sig = Array.isArray(held) ? held[0] : held
    if (typeof sig !== 'string' || !sig) return undefined
    const words = await store.getResource(sig)
    // A page that was emptied still has its slot: it is empty, not missing.
    return { sig, text: words ? (await words.text()).replace(/\s+$/, '') : '' }
  }

  async #keepPage(home: readonly string[], text: string, seen: Seen): Promise<void> {
    const committer = sceneService<CommitterShape>('@diamondcoreprocessor.com/LayerCommitter')
    const store = sceneService<StoreShape>('@hypercomb.social/Store')
    const label = home.at(-1)
    if (!committer || !store || !label) return
    try {
      // An emptied page is kept as empty words, not as no slot: a slot with
      // nothing in it is dropped from the layer, and the page would read as
      // never written.
      const sig = await store.putResource(new Blob([text], { type: 'text/plain' }))
      // Only the page slot is named, so nothing else on the tile is touched;
      // the value is a signature, never a name to resolve.
      await committer.update([...home], { name: label, [PAGE_SLOT]: [sig] }, new Set())
      seen.held = true
      seen.from = `page:${sig}`
      seen.text = text
    } catch (error) {
      sayUnkept(draftWord('journal.draft.unkept'), error)
    }
  }
}

/** The aspects on the stage, as a keep reads them from the page's lines. */
interface StageAspects {
  readonly openers: ReadonlyMap<string, string>
  readonly offered: ReadonlyMap<string, Pick<DecorAspect, 'choices'>>
}

/**
 * Every way an aspect's part opens a line, the one to write under first: the
 * hive's language's word, then the artifact's English, then the word in each
 * other language the journal carries. A line written while the hive spoke
 * another language is still that part's line: its stored answers are read
 * back from it, never dropped, and a decision joins it rather than opening a
 * second line (W3-12F, after F18).
 */
function waysOf(aspect: Pick<DecorAspect, 'part' | 'partKey'>): string[] {
  return distinct([...nearWaysOf(aspect), ...(aspect.partKey ? journalWordsEverywhere(aspect.partKey) : [])])
}

/** The hive's language's word for an aspect's part, then the artifact's English. */
function nearWaysOf(aspect: Pick<DecorAspect, 'part' | 'partKey'>): string[] {
  const said = aspect.partKey ? journalWord(aspect.partKey) : ''
  return distinct([said !== aspect.partKey ? said : '', aspect.part])
}

const distinct = (ways: readonly string[]): string[] => [...new Set(ways.map(way => way.trim()).filter(Boolean))]

/**
 * The aspects on the stage, as the lines that answer them open: each
 * artifact's stated part and its word in every language the journal
 * carries, folded as a tile name folds, to the artifact's own word; and each
 * word's aspect, which offers its answers. The hive's language and the
 * English are claimed first, so a word one language shares with another
 * part's is read as the hive's language means it. A naming aspect writes the
 * first line, not a part, and an artifact whose word the entry format cannot
 * keep is left out (its line stays prose).
 */
function aspectsOnStage(names: readonly string[]): StageAspects {
  const registry = sceneService<Pick<DecorRegistry, 'named'>>(DECOR_REGISTRY_KEY)
  const openers = new Map<string, string>()
  const offered = new Map<string, Pick<DecorAspect, 'choices'>>()
  const elsewhere: [string, readonly string[]][] = []
  const claim = (word: string, ways: readonly string[]): void => {
    for (const opener of ways) {
      const folded = moleculeKey(opener)
      if (folded && isJournalWord(folded) && !openers.has(folded)) openers.set(folded, word)
    }
  }
  for (const name of names) {
    const aspect = registry?.named?.(name)?.aspect
    const word = moleculeKey(name)
    if (!aspect || aspect.names || !isJournalWord(word)) continue
    if (!offered.has(word)) offered.set(word, aspect)
    claim(word, nearWaysOf(aspect))
    elsewhere.push([word, waysOf(aspect)])
  }
  for (const [word, ways] of elsewhere) claim(word, ways)
  return { openers, offered }
}

/** Every way the journal says an answer: in the hive's language first, then in the others. */
const waysSaid = (word: string, id: string): string[] => journalWordsEverywhere(choiceLabelKey(word, id as never))

/**
 * Each aspect word's answers that carry an id, as a starter list: the id,
 * read from the id itself, from the label the aspect offers it under, or from
 * its name in any language the journal carries, so the entry keeps the id
 * (CT6) whatever language the line was written in.
 * A word whose aspect offers no id has no list, and its answers are kept as
 * written.
 */
async function startersOf(offered: ReadonlyMap<string, Pick<DecorAspect, 'choices'>>): Promise<Map<string, StarterList>> {
  const lists = new Map<string, StarterList>()
  for (const [word, aspect] of offered) {
    const choices = await Promise.resolve().then(() => aspect.choices()).catch(() => [])
    /** Each answer, and the way it is offered. */
    const ids = new Map<string, string>()
    for (const choice of choices ?? []) {
      const id = choice?.id
      if (!isValueId(id) || ids.has(id)) continue
      ids.set(id, typeof choice.label === 'string' ? choice.label : '')
      // The stops of an answer are not offered beside it, and are kept by their ids as it is.
      for (const stop of tuningOf(word, id)?.stops ?? []) if (isValueId(stop) && !ids.has(stop)) ids.set(stop, '')
    }
    // Written while the hive spoke another language, a line still says its answers. What the hive's
    // own language says is claimed first, so a word two languages share is read as it means it.
    const claimed = new Map<string, string>([...ids.keys()].map(id => [id, id]))
    const was = new Map<string, string[]>()
    const claim = (id: string, way: string | undefined): void => {
      const fold = foldValue(way)
      if (!way || !fold || claimed.has(fold)) return
      claimed.set(fold, id)
      was.set(id, [...was.get(id) ?? [], way])
    }
    for (const [id, label] of ids) { claim(id, label); claim(id, journalWord(choiceLabelKey(word, id as never))) }
    for (const id of ids.keys()) for (const way of waysSaid(word, id)) claim(id, way)
    const values = [...ids.keys()].map((id): StarterValue => was.has(id) ? { id: id as never, was: was.get(id)! } : { id: id as never })
    if (values.length) lists.set(word, { kind: CHOICE_LIST_KIND, word, values })
  }
  return lists
}

/**
 * The entry as this keep leaves it, before the store draws its salt: what it
 * said before (its time, cigar, setting, ratings, minutes, photos, and the
 * answers of words no artifact on the stage answers to), with the answers
 * the page's lines now give for the stage's aspects, by id where the aspect
 * offers one. The words themselves are handed to the store as text.
 *
 * A page told in thirds gives each word the answers of all of it: the whole
 * smoke's, then each third's in the order smoked, every answer once, and one
 * that comes in stops at one of them, the last third's.
 */
function fieldsFor(
  base: Journal | undefined,
  text: string,
  openers: ReadonlyMap<string, string>,
  listOf: (word: string) => StarterList | undefined,
): JournalFields {
  const owned = new Set(openers.values())
  const aspects = new Map<string, string[]>()
  for (const [word, answers] of Object.entries(base?.aspects ?? {})) {
    if (!owned.has(word) && answers.length) aspects.set(word, [...answers])
  }
  const read = (words: string): Readonly<Record<string, readonly string[]>> => readPage(words, {
    known: opener => openers.has(opener),
    listOf: opener => { const word = openers.get(opener); return word ? listOf(word) : undefined },
  }).aspects
  /** Lay a word's answers into the entry: each once, as many as an entry keeps. */
  const lay = (word: string, answers: readonly string[]): void => {
    if (!aspects.has(word) && aspects.size >= JOURNAL_LIMITS.aspects) return
    const held = aspects.get(word) ?? []
    const folds = new Set(held.map(foldValue))
    for (const answer of answers) {
      const fold = foldValue(answer)
      if (folds.has(fold) || held.length >= JOURNAL_LIMITS.values) continue
      folds.add(fold)
      held.push(answer)
    }
    if (held.length) aspects.set(word, held)
  }
  // Every point the page is told at, once each, in the order smoked: the thirds, and any other.
  const points = [...new Set(pointsSmoked(pointsOf(text, base?.minutes ?? null)).map(point => point.id))]
  if (!points.length) {
    for (const [opener, answers] of Object.entries(read(text))) {
      const word = openers.get(opener)
      // A stop written by itself is said with its answer, so whoever counts or looks finds it.
      if (word) lay(word, tunedWhole(word, answers))
    }
  } else {
    // Each point is read by itself, so a stop is known for the point that said it.
    const told = new Map<string, string[][]>()
    for (const point of [null, ...points]) {
      const said = new Map<string, string[]>()
      for (const [opener, answers] of Object.entries(read(pointText(text, point)))) {
        const word = openers.get(opener)
        if (word) said.set(word, [...said.get(word) ?? [], ...answers])
      }
      for (const [word, answers] of said) told.set(word, [...told.get(word) ?? [], answers])
    }
    for (const [word, each] of told) lay(word, thirdsUnion(word, each))
  }
  const kept: Record<string, unknown> = { ...base }
  for (const field of ['sig', 'salt', 'words', 'aspects']) delete kept[field]
  return {
    ...kept,
    when: base?.when ?? nowSeconds(),
    ...(aspects.size ? { aspects: Object.fromEntries(aspects) } : {}),
  } as JournalFields
}

export interface SceneDrafts {
  /** The draft the scene writes through. One serves every scene it makes. */
  make(): SceneDraft
}

export const sceneDraft: SceneDrafts = {
  make: () => new EntryDraft(),
}
