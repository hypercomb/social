// revolucionstyle.com/journal/entry/entry-create.ts
//
// THE PRESS THAT STARTS A NEW SMOKE (W1-28; D-3, D-4 and D-19 in
// documentation/cigar-journal-master-plan.md).
//
// One press, one entry tile, made under the journal the participant stands
// in:
//
//   1. THE PRESS. Nothing is made without one. A press is the moment the
//      participant asked (`at`, in milliseconds, as the queen stamps a
//      sub-word: decor/scene/sub-words.ts). It is answered once, and only
//      while it is fresh: the effect bus replays the last ask to every late
//      listener, so a sleeping scene that wakes, a bee made again or a second
//      listener must never make a second tile, or one long after the press.
//   2. THE FIRST DOCUMENT. The entry is born holding its document (CT3,
//      journal-document.ts): when (the press), the cigar by its record's
//      signature when one is chosen, and a fresh salt. Entries brought from
//      elsewhere (W1-08 `bring`) are kept as they came, under their makers'
//      signatures, by `keepBrought`: one press of the leader brings every
//      row it is handed, in turn, and the press is spent once for all of them.
//   3. THE NAME (entry-name.ts): the cigar's slug, the day, and six hex of
//      that first signature, so nobody else's entry mints the same molecule.
//      A name already answering on the page is never written over: a minted
//      entry draws a new salt (a new signature, a new suffix); a brought one
//      is refused as `taken`.
//   4. ONE COMMIT makes the tile and names the document in its `journal`
//      slot (LayerCommitter.importTree, the path a create takes), after the
//      bytes it names are kept, each under the signature it was made under.
//      A brought entry handed with its maker's row (W1-08) has that row kept
//      too and named in the tile's `journal-entry` slot IN THE SAME COMMIT,
//      so the tile is never left holding the entry without the row. The tile
//      is read back: made means the head names the document (and the row).
//      The head is read BY ITS BYTES (journal-store.ts `slotNames`): the
//      history wraps every slot reference in a meta envelope at its write
//      boundary, so the slot names the envelope, never the document itself.
//   5. THE MARK AND THE TITLE. The journal's mark (`JOURNAL_KIND`, the
//      decoration `/journal here` writes) so the tile opens as the journal,
//      and the human title on its `title` decoration, in the writer's
//      language. The title is made by the platform's own date and list
//      formats from the cigar's words as written, so it carries no word of
//      ours. A sibling already titled the same way gets the time as well. The
//      entry stands without either if a write fails; the answer says which.
//
// Opening the scene on the new tile is the scene's own act (the entry seam,
// decor/scene/seams/entry.ts), never this file's.
//
// Its reach is only the writer's (D-19): nothing here publishes, posts or
// offers. One making at a time, so two presses never take the same free name.
//
// It registers nothing and says nothing to the participant: a refusal is a
// code from `ENTRY_CREATE_REFUSALS` for the caller to put into words.

import { EffectBus, I18N_IOC_KEY, hypercomb, isSignature, moleculeKey, type I18nProvider } from '@hypercomb/core'
import { replaceDecoration } from '../../../commands/decoration-manifest.js'
import { isBareLayer } from '../../../history/child-sig-guard.js'
import { childNamesOfStrict, resolveCurrentLayer, type PlacementHistory } from '../../../history/layer-placement.js'
import { makeCigarRecord, parseCigarRecord, type CigarRecordDocument, type CigarRecordRefusal, type CigarWords } from '../../cigar/cigar-record.js'
import { DECOR_REGISTRY_KEY, JOURNAL_KIND } from '../../decor/kit/decor.js'
import { overVisitorsDesk, visitorDesk } from './visitor-desk.js'
import { journalDoorRefuses } from '../door/door-reads.js'
import { entryName, type EntryNameRefusal } from './entry-name.js'
import {
  JOURNAL_LIMITS,
  JOURNAL_SLOT,
  journalRefusal,
  makeJournalDocument,
  newJournalSalt,
  parseJournalDocument,
  type Journal,
  type JournalAtom,
  type JournalRefusal,
} from './journal-document.js'
import { JOURNAL_ENTRY_SLOT, parseJournalRow } from './journal-row.js'
import { slotNames, type SlotReader } from './journal-store.js'

// ── the press ───────────────────────────────────────────────────────────────

/** The participant's press: when they asked, in milliseconds. */
export interface EntryPress {
  readonly at: number
}

/** A press older than this is the bus replaying it to a late listener, never the participant. */
export const ENTRY_PRESS_FRESH_MS = 10_000

/** Presses answered this session, newest last; a press is answered once. */
const spent: number[] = []
const SPENT_KEPT = 64

export type EntryPressRead = 'fresh' | 'none' | 'stale' | 'spent'

/** Whether a press may make a tile now: a stamped, fresh press not answered before. Asking does not spend it. */
export function readPress(press: unknown, now: number = Date.now()): EntryPressRead {
  const at = (press as Partial<EntryPress> | null | undefined)?.at
  if (typeof at !== 'number' || !Number.isFinite(at)) return 'none'
  if (Math.abs(now - at) > ENTRY_PRESS_FRESH_MS) return 'stale'
  return spent.includes(at) ? 'spent' : 'fresh'
}

const spend = (press: EntryPress): void => {
  spent.push(press.at)
  if (spent.length > SPENT_KEPT) spent.splice(0, spent.length - SPENT_KEPT)
}

// ── what is asked and answered ──────────────────────────────────────────────

/** An entry made elsewhere and brought here (W1-08): its held bytes, under its maker's signature, and what they name. */
export interface EntryBrought {
  readonly sig: string
  readonly bytes: Uint8Array
  /** The atoms a words-only post carried (journal-document.ts `parseJournalPost`): kept before the document that names them. */
  readonly closure?: readonly JournalAtom[]
  /**
   * The maker's row (journal-row.ts), when the entry was posted as one: its
   * bytes are kept and its signature named in the tile's `journal-entry`
   * slot in the same commit as the entry, so lighting the tile re-offers the
   * maker's own row. It must read as a row and name this entry.
   */
  readonly row?: { readonly sig: string; readonly bytes: Uint8Array }
}

export interface EntryCreateRequest {
  /** The participant's own press. */
  readonly press: EntryPress
  /** The journal the entry is made in: its tile, as segments (`entryHome`). */
  readonly journal: readonly string[]
  /** The cigar as the participant wrote it or chose it, when they have. */
  readonly cigar?: CigarWords
  /** The second it was begun, where that was before the press. */
  readonly when?: number
}

/** Entries made elsewhere, to keep as they are (W1-08 `bring`): every one on one press. */
export interface EntryBringRequest {
  /** The leader's own press, once for the whole bringing. */
  readonly press: EntryPress
  /** The journal the entries are kept in: its tile, as segments. */
  readonly journal: readonly string[]
  /** The rows, in the order they are kept. */
  readonly entries: readonly EntryBrought[]
}

/** What a making is asked, inside: a new smoke, or one entry brought. */
interface MakeRequest extends EntryCreateRequest {
  readonly entry?: EntryBrought
}

/** Every code a making is refused with. Data: whoever says them walks it. */
export const ENTRY_CREATE_REFUSALS = Object.freeze([
  /** No press, a press replayed after it went stale, or one already answered (for a bringing: nothing to bring). */
  'press',
  /** A visitor hive only reads. */
  'visitor',
  /** No journal to make it in: segments that are not names. */
  'place',
  /** The history, the store or the committer is not there. */
  'hive',
  /** The cigar is not one the record admits (`cigar` says why). */
  'cigar',
  /** The entry is not one the format admits (`journal` says why). */
  'entry',
  /** The name is refused (`name` says why). */
  'name',
  /** The name answers on the page already, and the entry was brought, so another cannot be drawn. */
  'taken',
  /** The journal's page could not be read to see which names are free. */
  'unread',
  /** The store did not keep the bytes under the signature they were made under. */
  'store',
  /** The commit failed: the history is rewound, or the committer threw. */
  'commit',
  /** The commit answered, but the tile does not name the entry. */
  'unlanded',
] as const)
export type EntryCreateRefusal = (typeof ENTRY_CREATE_REFUSALS)[number]

export type EntryCreated =
  | {
    readonly ok: true
    /** The new tile. */
    readonly segments: readonly string[]
    readonly name: string
    /** The entry's first signature: the document its slot names. */
    readonly sig: string
    readonly journal: Journal
    /** The journal's mark landed: the tile opens as the journal. */
    readonly marked: boolean
    /** The human title landed. */
    readonly titled: boolean
    /** The maker's row the tile's `journal-entry` slot names, kept in the same commit; only for an entry brought with one. */
    readonly row?: string
  }
  | {
    readonly ok: false
    readonly refusal: EntryCreateRefusal
    readonly name?: EntryNameRefusal
    readonly cigar?: CigarRecordRefusal
    readonly journal?: JournalRefusal
    readonly error?: unknown
  }

// ── what it is handed ───────────────────────────────────────────────────────

/**
 * The hive, as far as making a tile asks of it: the shapes of HistoryService,
 * the Store and LayerCommitter. The store's resolved read is how the made tile
 * is read back by its bytes; a store without one can only answer a tile whose
 * slot names the document itself.
 */
export interface EntryCreateHive {
  readonly history: {
    sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
    currentLayerAt(locationSig: string): Promise<Record<string, unknown> | null | undefined>
  }
  readonly store: { putResource(blob: Blob): Promise<string> } & SlotReader
  readonly committer: {
    importTree(updates: { segments: readonly string[]; layer: { name?: string; [slot: string]: unknown } }[], nameSlots?: ReadonlySet<string>, opts?: { quiet?: boolean }): Promise<void>
  }
}

/** Everything the making reaches for, each with the hive's own as its default. */
export interface EntryCreateDeps {
  readonly hive?: EntryCreateHive | null
  /** Does a tile answer at this route already? Throws when the page cannot be read. */
  readonly takenAt?: (route: readonly string[]) => Promise<boolean>
  /** The words the journal asks for as traits: an entry is never named for one. */
  readonly traits?: () => readonly string[]
  /** Put the journal's mark on the tile. */
  readonly mark?: (route: readonly string[]) => Promise<unknown>
  /** Give the tile its title in a locale: DecorationService.setTitle's answers. */
  readonly title?: (route: readonly string[], text: string, locale: string) => Promise<unknown>
  /** The writer's language. */
  readonly locale?: () => string
  /** A fresh salt for each document drawn. */
  readonly salt?: () => string
  /** The clock, in milliseconds: only asked whether a press is fresh. */
  readonly now?: () => number
  /** Is this a visitor hive, which only reads? */
  readonly readonly?: () => boolean
  /** Tell the hive a tile was made, once it is. */
  readonly announce?: (journal: readonly string[], name: string) => void
}

// ── the hive's own ──────────────────────────────────────────────────────────

const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'
const STORE_KEY = '@hypercomb.social/Store'
const COMMITTER_KEY = '@diamondcoreprocessor.com/LayerCommitter'
const DECORATIONS_KEY = '@diamondcoreprocessor.com/DecorationService'
const CURSOR_KEY = '@diamondcoreprocessor.com/HistoryCursorService'
const SAVED_ROOTS_KEY = '@diamondcoreprocessor.com/SavedRoots'
const LINEAGE_KEY = '@hypercomb.social/Lineage'

const live = <T>(key: string): T | undefined =>
  (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined

/** The hive's history, store and committer, when all three are there; on a visitor's shell, their desk over it. */
export const liveEntryHive = (): EntryCreateHive | null => {
  const history = live<EntryCreateHive['history']>(HISTORY_KEY)
  const store = live<EntryCreateHive['store']>(STORE_KEY)
  const committer = live<EntryCreateHive['committer']>(COMMITTER_KEY)
  return history && store?.putResource && committer?.importTree ? overVisitorsDesk({ history, store, committer }) : null
}

type LineageLike = { explorerSegments?(): readonly string[]; readonly domain?: unknown }

/**
 * Whether a tile answers at `route`, asked as recipe's keeping asks it
 * (recipe/recipe-entries.ts): a saved root's name, a name the page lists
 * (as a molecule: two spellings of one word are one name), or a layer kept
 * there from a tile put away. Throws where the page cannot be read.
 */
const liveTakenAt = async (route: readonly string[]): Promise<boolean> => {
  const history = live<PlacementHistory>(HISTORY_KEY)
  if (!history) throw new Error('no history')
  if (visitorDesk.has(route)) return true
  const name = route[route.length - 1] ?? ''
  if (live<{ isSaved?(name: string): boolean }>(SAVED_ROOTS_KEY)?.isSaved?.(name) === true) return true
  const lineage = live<LineageLike>(LINEAGE_KEY)
  const page = route.slice(0, -1)
  const standing = lineage?.explorerSegments?.() ?? []
  const viewing = standing.length === page.length && standing.every((segment, at) => segment === page[at])
  const cursor = viewing ? live<{ currentLayerSig?: string }>(CURSOR_KEY)?.currentLayerSig : null
  const listed = await childNamesOfStrict(history, await resolveCurrentLayer(history, lineage?.domain, page, cursor))
  if (listed.coldMiss) throw new Error('a tile on the page is not readable yet')
  const key = moleculeKey(name)
  if (listed.names.some(tile => moleculeKey(tile) === key)) return true
  return !isBareLayer(await history.currentLayerAt(await history.sign({ domain: lineage?.domain, explorerSegments: () => route })))
}

const liveTraits = (): readonly string[] =>
  live<{ names?(): string[] }>(DECOR_REGISTRY_KEY)?.names?.() ?? []

// Neither a mark nor a title is written on a visitor's entry: it has no tile in the tree to wear one.
const liveMark = async (route: readonly string[]): Promise<unknown> =>
  visitorDesk.has(route) ? undefined : replaceDecoration({ kind: JOURNAL_KIND, appliesTo: route, segments: route, payload: { version: 1 }, mark: 'persistent' })

const liveTitle = async (route: readonly string[], text: string, locale: string): Promise<unknown> => {
  if (visitorDesk.has(route)) return undefined
  const decorations = live<{ setTitle?(segments: readonly string[], text: string, locale?: string): Promise<unknown> }>(DECORATIONS_KEY)
  if (!decorations?.setTitle) throw new Error('no decorations')
  return await decorations.setTitle(route, text, locale)
}

const liveLocale = (): string => live<I18nProvider>(I18N_IOC_KEY)?.locale || 'en'

/** Is a new smoke refused here: the door's one answer (journal/door/door-reads.ts). A visitor's desk makes one, kept for the visit; any other shell that only reads does not. */
const liveReadonly = (): boolean => journalDoorRefuses('new')

/** The tile is on its page: said as a create says it, then one pass of the processor (the only one that synchronizes). */
const liveAnnounce = (journal: readonly string[], name: string): void => {
  if (visitorDesk.has([...journal, name])) return
  EffectBus.emit('cell:added', { cell: name, segments: [...journal], viaUpdate: true })
  EffectBus.emitTransient('cell:committed', { cell: name, segments: [...journal] })
  void new hypercomb().act()
}

// ── small things ────────────────────────────────────────────────────────────

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

const isBytes = (value: unknown): value is Uint8Array =>
  value instanceof Uint8Array || Object.prototype.toString.call(value) === '[object Uint8Array]'

/** Segments as given, or null when they do not name a place: every one a name. Never mended. */
const placeOf = (segments: unknown): string[] | null =>
  Array.isArray(segments) && segments.every(part => typeof part === 'string' && part.trim() === part && part !== '')
    ? [...segments as string[]]
    : null

/** What a slot names last: a list's last signature, or a scalar signature. */
const lastSig = (held: unknown): string | undefined => {
  const value = Array.isArray(held) ? held[held.length - 1] : held
  return typeof value === 'string' && value ? value : undefined
}

const layerAt = async (hive: EntryCreateHive, segments: readonly string[]): Promise<Record<string, unknown> | null> => {
  const location = await hive.history.sign({ explorerSegments: () => [...segments] })
  return (await hive.history.currentLayerAt(location)) ?? null
}

/** Keep bytes in the store, and answer whether it kept them under `sig`. */
const keep = async (hive: EntryCreateHive, bytes: Uint8Array, sig: string): Promise<boolean> => {
  const written = await hive.store.putResource(new Blob([exact(bytes)], { type: 'application/json' })).catch(() => '')
  return written === sig
}

// ── the journal the participant stands in ───────────────────────────────────

/**
 * The journal a new entry is made in, from where the participant stands: the
 * tile itself, unless it or a tile above it is an entry (its layer names a
 * document in the `journal` slot), in which case the journal is that entry's
 * parent. So a new smoke said from inside an entry, or from one of its
 * traits, lands beside it, never inside it. Throws when a layer on the way
 * cannot be read.
 */
export async function entryHome(standing: readonly string[], hive: Pick<EntryCreateHive, 'history'>): Promise<string[]> {
  const place = placeOf(standing)
  if (!place) throw new Error('not a place')
  for (let depth = place.length; depth > 0; depth--) {
    const prefix = place.slice(0, depth)
    const layer = await layerAt(hive as EntryCreateHive, prefix)
    if (lastSig(layer?.[JOURNAL_SLOT])) return prefix.slice(0, -1)
  }
  return place
}

// ── the title ───────────────────────────────────────────────────────────────

/** The cigar as a title says it: brand, line and vitola as written, else as the record folds them. */
const cigarSaid = (words?: Pick<CigarWords, 'brand' | 'line' | 'vitola'> | null): string =>
  words ? [words.brand, words.line, words.vitola].filter((word): word is string => typeof word === 'string' && !!word).join(' ') : ''

const recordSaid = (record?: CigarRecordDocument | null): string =>
  record ? cigarSaid(record).replace(/-/g, ' ') : ''

/**
 * The human title of an entry, in a locale: the cigar and the day, joined as
 * that language joins two things, by the platform's own formats, so the title
 * carries no word of ours. `timed` adds the time of day. No cigar: the day.
 */
export function entryTitle(cigar: string, when: number, locale: string, timed = false): string {
  const day = new Date(when * 1000)
  const options: Intl.DateTimeFormatOptions = timed ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }
  let date: string
  try { date = new Intl.DateTimeFormat(locale, options).format(day) } catch { date = new Intl.DateTimeFormat(undefined, options).format(day) }
  const said = cigar.trim()
  if (!said) return date
  try { return new Intl.ListFormat(locale, { style: 'short', type: 'unit' }).format([said, date]) } catch { return `${said} · ${date}` }
}

// ── the making ──────────────────────────────────────────────────────────────

/** Name tries for a minted entry: each draws a new salt, so a new suffix. */
const NAME_TRIES = 4

let making: Promise<unknown> = Promise.resolve()
const inTurn = <T>(act: () => Promise<T>): Promise<T> => {
  const next = making.then(act, act)
  making = next.catch(() => undefined)
  return next
}

type Refused = Extract<EntryCreated, { ok: false }>
const refused = (refusal: EntryCreateRefusal, more: Omit<Refused, 'ok' | 'refusal'> = {}): Refused => ({ ok: false, refusal, ...more })

/** The document to keep, its bytes, what it names that must be kept first, the cigar for the name and title, and a brought entry's maker's row. */
interface Candidate {
  readonly sig: string
  readonly bytes: Uint8Array
  readonly journal: Journal
  readonly atoms: readonly { sig: string; bytes: Uint8Array }[]
  readonly record: CigarRecordDocument | null
  readonly row?: { readonly sig: string; readonly bytes: Uint8Array }
}

/**
 * Make a new entry tile on the participant's press, under `journal`, and
 * answer where it is. Never throws. See the head of this file for the steps.
 */
export function createEntry(request: EntryCreateRequest, deps: EntryCreateDeps = {}): Promise<EntryCreated> {
  // The press is read and spent before anything waits, so a second press
  // queued behind the first, or the same press heard twice, is refused.
  const pressed = readPress(request?.press, (deps.now ?? Date.now)())
  if (pressed !== 'fresh') return Promise.resolve(refused('press'))
  spend(request.press)
  const { press: at, journal, cigar, when } = request
  return inTurn(() => make({ press: at, journal, ...(cigar !== undefined ? { cigar } : {}), ...(when !== undefined ? { when } : {}) }, deps)).catch(error => refused('commit', { error }))
}

/**
 * Keep entries made elsewhere (W1-08 `bring`) under `journal`, each under its
 * maker's signature, on one press of the leader, and answer each in the order
 * handed. The press is read and spent once, before anything waits, and only
 * when there is something to bring: the whole list is one act, however long
 * it takes, and the same press heard again brings nothing more. The rows are
 * kept one at a time in the one making queue; a row whose name answers
 * already (brought before, or twice in one list) is refused as `taken`, and
 * the rest still come. Never throws.
 */
export function keepBrought(request: EntryBringRequest, deps: EntryCreateDeps = {}): Promise<EntryCreated[]> {
  const entries = Array.isArray(request?.entries) ? [...request.entries] : []
  if (entries.length === 0) return Promise.resolve([])
  const pressed = readPress(request.press, (deps.now ?? Date.now)())
  if (pressed !== 'fresh') return Promise.resolve(entries.map(() => refused('press')))
  spend(request.press)
  const { press, journal } = request
  return inTurn(async () => {
    const answers: EntryCreated[] = []
    for (const entry of entries) {
      answers.push(await make({ press, journal, entry }, deps).catch(error => refused('commit', { error })))
    }
    return answers
  })
}

async function make(request: MakeRequest, deps: EntryCreateDeps): Promise<EntryCreated> {
  if ((deps.readonly ?? liveReadonly)()) return refused('visitor')
  const journal = placeOf(request.journal)
  if (!journal) return refused('place')
  const hive = deps.hive === undefined ? liveEntryHive() : deps.hive
  if (!hive) return refused('hive')
  const takenAt = deps.takenAt ?? liveTakenAt
  const traits = (deps.traits ?? liveTraits)()
  const salt = deps.salt ?? newJournalSalt

  // The cigar as written, and the record it folds to.
  let record: CigarRecordDocument | null = null
  let recordSig: string | undefined
  let recordBytes: Uint8Array | undefined
  if (request.cigar !== undefined) {
    const made = await makeCigarRecord(request.cigar)
    if (!made.ok) return refused('cigar', { cigar: made.refusal })
    record = made.record
    recordSig = made.sig
    recordBytes = made.bytes
  }

  // A brought entry: checked by its own bytes, under its maker's signature.
  let brought: Candidate | null = null
  if (request.entry !== undefined) {
    const entry = request.entry
    if (!entry || !isSignature(entry.sig) || !isBytes(entry.bytes)) return refused('entry')
    const read = await parseJournalDocument(entry.bytes, entry.sig)
    if (!read.ok) return refused('entry', { journal: read.refusal })
    const atoms: { sig: string; bytes: Uint8Array }[] = []
    for (const atom of entry.closure ?? []) {
      if (!atom || !isSignature(atom.sig) || !isBytes(atom.bytes)) return refused('entry')
      atoms.push({ sig: atom.sig, bytes: atom.bytes })
      if (atom.of === 'cigar' && atom.sig === read.journal.cigar && !record) {
        const parsed = await parseCigarRecord(atom.bytes, atom.sig)
        if (parsed.ok) record = parsed.record
      }
    }
    if (recordSig !== undefined && recordSig !== read.journal.cigar) return refused('cigar')
    if (recordBytes && recordSig) atoms.unshift({ sig: recordSig, bytes: recordBytes })
    // The maker's row, read as a row by its own bytes: it must name this entry, or it is not this entry's row.
    let row: Candidate['row']
    if (entry.row !== undefined) {
      const given = entry.row
      if (!given || !isSignature(given.sig) || !isBytes(given.bytes)) return refused('entry')
      const parsed = await parseJournalRow(given.bytes, given.sig)
      if (!parsed.ok) return refused('entry', { journal: parsed.refusal })
      if (parsed.row.journal !== read.sig) return refused('entry', { journal: journalRefusal('sigMismatch', { field: JOURNAL_ENTRY_SLOT }) })
      row = { sig: parsed.sig, bytes: given.bytes }
    }
    brought = { sig: read.sig, bytes: entry.bytes, journal: read.journal, atoms, record, ...(row ? { row } : {}) }
  }

  const when = brought ? brought.journal.when : request.when ?? Math.floor(request.press.at / 1000)
  if (!Number.isSafeInteger(when) || when < 0 || when > JOURNAL_LIMITS.when) return refused('entry')

  // The first document and the name it gives; a minted one is drawn again while its name is taken.
  let chosen: { candidate: Candidate; name: string } | null = null
  for (let attempt = 0; attempt < (brought ? 1 : NAME_TRIES) && !chosen; attempt++) {
    let candidate: Candidate
    if (brought) candidate = brought
    else {
      const made = await makeJournalDocument({ when, ...(recordSig ? { cigar: recordSig } : {}), salt: salt() })
      if (!made.ok) return refused('entry', { journal: made.refusal })
      candidate = {
        sig: made.sig, bytes: made.bytes, journal: made.journal,
        atoms: recordSig && recordBytes ? [{ sig: recordSig, bytes: recordBytes }] : [], record,
      }
    }
    const named = entryName({ cigar: candidate.record, when, sig: candidate.sig }, traits)
    if (!named.ok) return refused('name', { name: named.refusal })
    let taken: boolean
    try { taken = await takenAt([...journal, named.name]) } catch (error) { return refused('unread', { error }) }
    if (!taken) chosen = { candidate, name: named.name }
    else if (brought) return refused('taken')
  }
  if (!chosen) return refused('taken')
  const { candidate, name } = chosen
  const route = [...journal, name]

  // The parts, then the document that names them, then the maker's row that names the document, then the tile
  // that names both, in one commit.
  for (const atom of candidate.atoms) {
    if (!(await keep(hive, atom.bytes, atom.sig))) return refused('store')
  }
  if (!(await keep(hive, candidate.bytes, candidate.sig))) return refused('store')
  const row = candidate.row
  if (row && !(await keep(hive, row.bytes, row.sig))) return refused('store')

  try {
    const layer = { name, [JOURNAL_SLOT]: [candidate.sig], ...(row ? { [JOURNAL_ENTRY_SLOT]: [row.sig] } : {}) }
    // Quiet: `announce` says the tile is there, as this surface says it.
    await hive.committer.importTree([{ segments: route, layer }], undefined, { quiet: true })
  } catch (error) {
    return refused('commit', { error })
  }
  // The committer resolves without writing while a preview shows: made means the tile names the document (and the
  // row), each read by the bytes its slot reaches, since the history names its envelope there.
  try {
    const landed = await layerAt(hive, route)
    if (!(await slotNames(hive.store, landed?.[JOURNAL_SLOT], candidate.sig))) return refused('unlanded')
    if (row && !(await slotNames(hive.store, landed?.[JOURNAL_ENTRY_SLOT], row.sig))) return refused('unlanded')
  } catch (error) {
    return refused('unlanded', { error })
  }

  // The entry stands; its mark and its title follow, and either may fail without undoing it.
  let marked = false
  try { await (deps.mark ?? liveMark)(route); marked = true } catch { /* kept without its mark */ }

  let titled = false
  try {
    const locale = (deps.locale ?? liveLocale)()
    const cigar = cigarSaid(request.cigar) || recordSaid(candidate.record)
    const write = deps.title ?? liveTitle
    const answer = await write(route, entryTitle(cigar, when, locale), locale)
    if (answer === 'duplicate') titled = (await write(route, entryTitle(cigar, when, locale, true), locale)) === 'set'
    else titled = answer === 'set' || answer === 'noop'
  } catch { /* kept without its title */ }

  try { (deps.announce ?? liveAnnounce)(journal, name) } catch { /* the tile is made; the view catches up on its next pass */ }

  return { ok: true, segments: route, name, sig: candidate.sig, journal: candidate.journal, marked, titled, ...(row ? { row: row.sig } : {}) }
}
