// revolucionstyle.com/decor/artifacts/sheaf/sheaf-source.ts
//
// THE EARLIER SHEETS, AS FAR AS THE SHEAF ASKS FOR THEM. The sheaf holds no
// entry of its own: every sheet on it is an entry the participant kept, read
// through the entry store (journal/entry/journal-store.ts, registered by the
// entry slot's bee under the key below), as every reader of an entry reads
// one. It asks the hive's services by key, as the humidor asks its catalog;
// it never writes, never registers, and never makes an entry. Nothing here
// runs at load.
//
// WHICH SHEETS. The participant stands in an entry (or in one of its traits,
// the sheaf's own tile among them), or in a journal. The journal is found as
// the entry seam finds it for a new smoke (`entryHome`): the nearest place
// up the path whose own layer names a journal document is the entry, and its
// parent is the journal. The earlier sheets are that journal's children whose
// layers name a journal document, less the entry the participant is in.
//
// ONLY WHAT IS SHOWN IS READ. An entry's name carries its day
// (`<cigar>-<YYYY-MM-DD>-<suffix>`, or `<YYYY-MM-DD>-<suffix>` while no cigar
// is chosen; journal/entry/entry-name.ts), so EVERY entry of the journal is
// put in order by name first, and only the few the sheaf shows are read
// through the store; then they are put in order by the smoke's own time. A
// sheet that cannot be read is passed over, never mended.
//
// EXCEPT ONE WRITTEN BY A NEWER VERSION OF THE JOURNAL. An entry this build
// refuses for its version, or for a field it does not know (a clip, on a
// build from before clips), is still the participant's entry: passed over, it
// would be a journal with an entry missing. A reader that asks for them
// (`SheafAsk.newer`, the list of the participant's entries) is given it as a
// sheet marked `newer`, by its tile and the day in its name, with nothing
// read from it. The sheaf itself does not ask: it shows sheets to be read.
//
// THE CIGAR'S NAME comes from the catalog, else from the record the entry
// names, which is content named by a signature: the scene lends it
// (`DecorScene.resource`), and the store is asked only where no scene hosts
// the sheaf (a bare stage, a harness). Listing the journal's entries is the
// one read the scene has no member for, so the sheaf walks the history for it
// (raised with the integrator as a gap in the scene contract).
//
// OPENING ONE. A press opens an entry the way the scene opens one it has just
// made (decor/scene/seams/entry.ts `open`): the tile is asked to open as the
// journal's view, `view:open-for-tile`, stamped now. The hive walks there and
// the scene follows. The sheaf never makes an entry: nothing here can.

import { EffectBus, I18N_IOC_KEY, childLayersOf, resolveLevelLayer, type I18nProvider, type RosterHistory, type RosterLayer, type RosterStore } from '@hypercomb/core'
import type { CatalogCigar } from '../../../cigar/catalog-sources.js'
import { parseCigarRecord, type CigarWords } from '../../../cigar/cigar-record.js'
import type { EntryRead } from '../../../journal/entry/journal-store.js'
import { JOURNAL_VIEW } from '../../kit/decor.js'

/** The keys the hive's services are registered under, as their bees name them. */
export const SHEAF_SERVICE_KEYS = Object.freeze({
  store: '@revolucionstyle.com/JournalStore',
  catalog: '@revolucionstyle.com/CigarCatalogService',
  history: '@diamondcoreprocessor.com/HistoryService',
  bytes: '@hypercomb.social/Store',
  lineage: '@hypercomb.social/Lineage',
} as const)

/** The slot an entry's document is named in (journal/entry/journal-document.ts). */
const JOURNAL_SLOT = 'journal'
/** The effect a tile is asked to open as a view on. */
const OPEN_FOR_TILE = 'view:open-for-tile'
/** The sheaf's own tile, under an entry: standing there is standing in the entry. */
const OWN_TILE = 'sheaf'
/** Sheets read beyond those shown, for the ones that cannot be read. */
export const SHEAF_SPARE = 3

/** One earlier sheet. */
export interface SheafSheet {
  /** The entry's tile. */
  readonly segments: readonly string[]
  /** Its document's signature. */
  readonly sig: string
  /** The smoke's time, whole seconds since 1970. */
  readonly when: number
  /** The cigar as written; empty when the entry names none, or it is not held. */
  readonly cigar: string
  /** The words on the sheet; empty when it has none or they are not held. */
  readonly text: string
  /** False when the entry names words this hive does not hold (yet). */
  readonly wordsHeld: boolean
  /** This build cannot read it: it was written by a newer version of the journal. Its time is the day in its name; nothing else was read. */
  readonly newer?: true
}

/** What the sheaf shows: the sheets read, in the order asked, and how many
 *  earlier sheets there are in all. */
export interface SheafRead {
  readonly sheets: readonly SheafSheet[]
  readonly count: number
}

/** Which sheets, and in which order. */
export interface SheafAsk {
  readonly order: 'newest' | 'oldest'
  readonly shown: number
  /** Also the entries this build cannot read because a newer version of the journal wrote them, each marked `newer`. */
  readonly newer?: boolean
}

/** Where the sheaf's sheets come from. */
export interface SheafSource {
  /** What was read last for this ask, without reading; null before the first read. */
  held(ask: SheafAsk): SheafRead | null
  /** Read the sheets. Never rejects: what cannot be read is an empty sheaf. */
  read(ask: SheafAsk): Promise<SheafRead>
  /** Open an entry: the one act a press on a lifted sheet does. */
  open(sheet: SheafSheet): void
  /** The participant's language, for the day on a sheet. */
  locale(): string
  /** Be told when the participant walks elsewhere. Answers the way to stop. */
  watch(change: () => void): () => void
}

/** The hive, as far as the sheaf asks of it. Every part may be missing. */
export interface SheafHive {
  /** Where the participant stands. */
  here(): readonly string[]
  readonly history?: RosterHistory
  readonly bytes?: RosterStore
  readonly store?: { read(at: readonly string[]): Promise<EntryRead> }
  readonly catalog?: { cigars(query?: string): readonly Pick<CatalogCigar, 'sig' | 'record' | 'written'>[] } | null
  /** Content by signature, as the scene lends it (`DecorScene.resource`);
   *  where it is lent, the store is never asked for a record. */
  readonly resource?: (signature: string) => Promise<Blob | null>
  emit(effect: string, payload: unknown): void
  locale(): string
  watch?(change: () => void): () => void
}

const live = <T,>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

type LineageShape = EventTarget & { explorerSegments?: () => readonly string[] }

/** The hive's own services, asked for each time, so services that arrive late
 *  are found; `resource` is the scene's, where a scene hosts the sheaf. */
export function liveSheafHive(resource?: (signature: string) => Promise<Blob | null>): SheafHive {
  return {
    ...(resource ? { resource } : {}),
    here: () => [...(live<LineageShape>(SHEAF_SERVICE_KEYS.lineage)?.explorerSegments?.() ?? [])],
    get history() { return live<RosterHistory>(SHEAF_SERVICE_KEYS.history) },
    get bytes() { return live<RosterStore>(SHEAF_SERVICE_KEYS.bytes) },
    get store() {
      const found = live<SheafHive['store']>(SHEAF_SERVICE_KEYS.store)
      return found && typeof found.read === 'function' ? found : undefined
    },
    get catalog() {
      const found = live<NonNullable<SheafHive['catalog']>>(SHEAF_SERVICE_KEYS.catalog)
      return found && typeof found.cigars === 'function' ? found : null
    },
    emit: (effect, payload) => { EffectBus.emit(effect, payload) },
    locale: () => live<I18nProvider>(I18N_IOC_KEY)?.locale || 'en',
    watch: change => {
      const lineage = live<LineageShape>(SHEAF_SERVICE_KEYS.lineage)
      lineage?.addEventListener?.('change', change)
      return () => { lineage?.removeEventListener?.('change', change) }
    },
  }
}

// ── reading ──────────────────────────────────────────────────────────────────

/** What a slot names last: a list's last signature, or a scalar signature. */
const lastSig = (held: unknown): string | undefined => {
  const value = Array.isArray(held) ? held[held.length - 1] : held
  return typeof value === 'string' && value ? value : undefined
}

/** Where the participant stands, less the sheaf's own tile. */
export function standing(here: readonly string[]): string[] {
  const path = here.filter(part => typeof part === 'string' && part !== '')
  return path.length > 0 && path[path.length - 1]!.trim().toLowerCase() === OWN_TILE ? path.slice(0, -1) : path
}

/** The journal the participant's sheets are in, and the entry they stand in, if any. */
export async function journalOf(here: readonly string[], history: RosterHistory): Promise<{ readonly home: string[]; readonly entry: string[] | null }> {
  const place = standing(here)
  for (let depth = place.length; depth > 0; depth--) {
    const prefix = place.slice(0, depth)
    let layer: RosterLayer | null = null
    try { layer = (await resolveLevelLayer(prefix, history)).layer } catch { layer = null }
    if (lastSig(layer?.[JOURNAL_SLOT])) return { home: prefix.slice(0, -1), entry: prefix }
  }
  return { home: place, entry: null }
}

/** The day an entry's name carries, as a number to order by; 0 when it
 *  carries none. A name with no cigar yet begins with its day. */
export function nameDay(name: string): number {
  const found = /(?:^|-)(\d{4})-(\d{2})-(\d{2})-[0-9a-f]+$/i.exec(name)
  return found ? Number(found[1]) * 10000 + Number(found[2]) * 100 + Number(found[3]) : 0
}

/** The refusals that mean "written by a newer version": the format's number, or a field this build does not know. */
const NEWER: ReadonlySet<string> = new Set(['version', 'unknownField'])

/** The day an entry's name carries, as its noon in seconds since 1970; 0 when it carries none. */
function nameWhen(name: string): number {
  const day = nameDay(name)
  if (!day) return 0
  const at = Date.UTC(Math.floor(day / 10000), Math.floor(day / 100) % 100 - 1, day % 100, 12) / 1000
  return Number.isFinite(at) ? at : 0
}

/** The cigar as a sheet says it: brand, line and vitola as written, else as the record folds them. */
export function cigarSaid(found: Pick<CatalogCigar, 'record' | 'written'> | null | undefined): string {
  if (!found) return ''
  const words: Partial<CigarWords> = found.written ?? found.record
  const said = [words.brand, words.line, words.vitola].filter((word): word is string => typeof word === 'string' && word !== '').join(' ')
  return found.written ? said : said.replace(/-/g, ' ')
}

/** The record a signature names: the scene's, where it lends content; the
 *  store's only where no scene does. Null where neither holds it. */
async function recordBytes(sig: string, hive: SheafHive): Promise<Blob | null> {
  if (hive.resource) return await hive.resource(sig)
  return (await hive.bytes?.getResource(sig)) ?? null
}

/** The cigar a record signature names, from the catalog, else its own bytes; empty where neither has it. */
export async function cigarOf(sig: string | undefined, hive: SheafHive, known: Map<string, string>): Promise<string> {
  if (!sig) return ''
  const had = known.get(sig)
  if (had !== undefined) return had
  let said = ''
  try { said = cigarSaid(hive.catalog?.cigars('').find(cigar => cigar.sig === sig)) } catch { said = '' }
  if (!said && (hive.resource || hive.bytes)) {
    try {
      const blob = await recordBytes(sig, hive)
      if (blob) {
        const parsed = await parseCigarRecord(new Uint8Array(await blob.arrayBuffer()), sig)
        if (parsed.ok) said = cigarSaid({ record: parsed.record })
      }
    } catch { said = '' }
  }
  known.set(sig, said)
  return said
}

/** Read the earlier sheets from a hive. Never rejects. */
export async function readSheaf(hive: SheafHive, ask: SheafAsk, known: Map<string, string> = new Map()): Promise<SheafRead> {
  const none: SheafRead = { sheets: [], count: 0 }
  const history = hive.history, store = hive.store
  if (!history || !store) return none
  try {
    const { home, entry } = await journalOf(hive.here(), history)
    const { layer } = await resolveLevelLayer(home, history)
    if (!layer) return none
    const children = hive.bytes ? await childLayersOf(layer, history, hive.bytes) : []
    const inEntry = entry ? entry[entry.length - 1] : undefined
    // Every child is a candidate: new entries are appended, so a cut taken
    // before the order would drop the newest.
    const candidates = children
      .map((child, at) => ({ name: child.name, at, day: nameDay(child.name), sig: lastSig(child.layer[JOURNAL_SLOT]) }))
      .filter(child => child.sig && child.name !== inEntry)
    // Newest first by the day in the name, then by where the journal keeps it.
    const newest = (a: typeof candidates[number], b: typeof candidates[number]): number => b.day - a.day || b.at - a.at
    candidates.sort(ask.order === 'oldest' ? (a, b) => -newest(a, b) : newest)
    const shown = Math.max(1, Math.floor(ask.shown))
    const sheets: SheafSheet[] = []
    for (const child of candidates.slice(0, shown + SHEAF_SPARE)) {
      if (sheets.length >= shown) break
      const segments = [...home, child.name]
      let read: EntryRead
      try { read = await store.read(segments) } catch { continue }
      if (ask.newer && read.from === 'unread' && NEWER.has(read.refusal.code)) {
        sheets.push({ segments, sig: read.sig ?? '', when: nameWhen(child.name), cigar: '', text: '', wordsHeld: false, newer: true })
        continue
      }
      if (read.from !== 'journal') continue
      sheets.push({
        segments,
        sig: read.sig,
        when: Number.isFinite(read.journal.when) ? read.journal.when : 0,
        cigar: await cigarOf(read.journal.cigar, hive, known),
        text: read.text,
        wordsHeld: read.wordsHeld,
      })
    }
    sheets.sort(ask.order === 'oldest' ? (a, b) => a.when - b.when : (a, b) => b.when - a.when)
    return { sheets, count: candidates.length }
  } catch {
    return none
  }
}

/** The sheaf's source over a hive: the live hive's own by default. */
export function hiveSheaf(hive: SheafHive = liveSheafHive()): SheafSource {
  const known = new Map<string, string>()
  const last = new Map<string, SheafRead>()
  const keyOf = (ask: SheafAsk): string => `${standing(hive.here()).join('/')}|${ask.order}|${ask.shown}${ask.newer ? '|newer' : ''}`
  return {
    held: ask => last.get(keyOf(ask)) ?? null,
    read: async ask => {
      const key = keyOf(ask)
      const read = await readSheaf(hive, ask, known)
      last.set(key, read)
      return read
    },
    open: sheet => { hive.emit(OPEN_FOR_TILE, { view: JOURNAL_VIEW, segments: [...sheet.segments], at: Date.now() }) },
    locale: () => hive.locale(),
    watch: change => hive.watch?.(change) ?? (() => undefined),
  }
}
