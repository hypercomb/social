// revolucionstyle.com/cigar/cigar-catalog.service.ts
//
// THE CIGARS A PARTICIPANT CAN PICK FROM, EACH LABELLED BY WHERE IT CAME FROM
// (W1-14; the sources and their labels are catalog-sources.ts).
//
// Two catalogs live here, the old beside the new:
//
//   THE KEPT INDEX  the old form's cigars (journal/journal-entry.drone.ts
//                   saves each through `add`), one participant document in
//                   `cigars:catalog`, read by `search` and `brands` exactly as
//                   before, so the old form and its readers do not move.
//   THE CATALOG     cigar records (CT5), one per signature, read by `cigars`.
//                   Fed by HEARING: the kept index (labelled mine), the
//                   participant's own entries (`hearEntries`, mine), a cigar
//                   just written (`keep`, mine), and the rows of the
//                   `cigars:record` table someone offered (`hearShared`,
//                   shared). Nothing else fills it: it ships no cigar, and a
//                   cigar is never shown as stock.
//
// The catalog asks no host. A shared row arrives already read by its caller
// from the hosts the participant chose (T5). The catalog itself is derived:
// a cold hive rebuilds it from the entries and the kept index, so it writes
// no list of its own; the one write it makes beside the old index is a
// record's bytes, held under their signature when a cigar is kept, so the
// entry that names it can be read back.
//
// A dependency registers nothing (documentation/atomic-modules-plan.md): the
// one instance the hive shares is made and registered by this directory's
// bee, cigar-catalog.drone.ts.
import type { Cigar } from '../journal/journal-entry.js'
import { cigarKey } from './cigar.js'
import { ParticipantDocument } from '../../preferences/participant-document.js'
import { journalWord } from '../journal/words/journal-words.js'
import { cigarWordsSpelled, makeCigarRecord, type CigarWords, type MadeCigarRecord } from './cigar-record.js'
import { journalDoorRefuses } from '../journal/door/door-reads.js'
import {
  catalogSourceKey,
  cigarsOfEntries,
  cigarsOfKept,
  cigarsOfRows,
  matchCatalog,
  mergeCatalog,
  type CatalogCigar,
  type CatalogSource,
  type HeardCigar,
  type SharedCigarRow,
} from './catalog-sources.js'

type Store = {
  putResource: (blob: Blob) => Promise<string>
  getResource: (sig: string) => Promise<Blob | null>
}

// The catalog index (cigar key -> the signature of its record) is the
// participant's own: each cigar they add is a save, so every version is kept.
// The old `hc:cigar-catalog-index` key is read once, as a fallback.
export const CIGAR_CATALOG_MEANING = 'cigars:catalog'
let indexDocument: ParticipantDocument<Record<string, string>> | null = null
const indexDoc = (): ParticipantDocument<Record<string, string>> => indexDocument ??= new ParticipantDocument<Record<string, string>>({
  meaning: CIGAR_CATALOG_MEANING,
  legacyKey: 'hc:cigar-catalog-index',
  empty: {},
  parse: raw => raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, string> : null,
})

const STORE_KEY = '@hypercomb.social/Store'

const store = (): Store | undefined => window.ioc.get<Store>(STORE_KEY)

/** The bytes alone, as an ArrayBuffer of exactly their length. */
const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** A blob's bytes, wherever it came from: a test document's blob may answer only `text()`. */
const blobBytes = async (blob: Blob): Promise<Uint8Array> => {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer())
  return new TextEncoder().encode(await blob.text())
}

export class CigarCatalogService extends EventTarget {

  #cache = new Map<string, { sig: string; cigar: Cigar }>()
  #loaded = false

  /** What the kept index says, as records. Rebuilt whenever the index changes. */
  #kept: HeardCigar[] = []
  /** Your entries and what you kept just now, by signature. Only grows. */
  #mine = new Map<string, HeardCigar>()
  /** What others offered, as last handed over. */
  #shared: HeardCigar[] = []
  #catalog: CatalogCigar[] = []
  /** Which rebuild of the kept records is the newest, so an older one never lands after it. */
  #keptTurn = 0
  /** Which hearing of shared rows is the newest, for the same reason. */
  #sharedTurn = 0

  // ── getters ────────────────────────────────────────────────────

  get count(): number { return this.#cache.size }
  get loaded(): boolean { return this.#loaded }

  // ── load ───────────────────────────────────────────────────────

  readonly load = async (): Promise<void> => {
    if (this.#loaded) return

    const store = window.ioc.get<Store>('@hypercomb.social/Store')
    if (!store) return

    const index = await this.#readIndex()

    for (const [key, sig] of Object.entries(index)) {
      try {
        const blob = await store.getResource(sig)
        if (!blob) continue
        const text = await blob.text()
        const cigar = JSON.parse(text) as Cigar
        this.#cache.set(key, { sig, cigar })
      } catch { /* skip corrupted */ }
    }

    this.#loaded = true
    await this.#hearKept()
    this.#emit()
  }

  // ── add ────────────────────────────────────────────────────────

  readonly add = async (cigar: Cigar): Promise<string> => {
    const key = cigarKey(cigar)
    const existing = this.#cache.get(key)
    if (existing) return existing.sig
    // A shell that only reads (a door) adds nothing.
    if (journalDoorRefuses('catalog')) return ''

    const store = window.ioc.get<Store>('@hypercomb.social/Store')
    if (!store) return ''

    const json = JSON.stringify(cigar, null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const sig = await store.putResource(blob)

    this.#cache.set(key, { sig, cigar })
    this.#persistIndex()
    await this.#hearKept()
    this.#emit()
    return sig
  }

  // ── search ─────────────────────────────────────────────────────

  readonly search = (query: string): Cigar[] => {
    if (!query) return Array.from(this.#cache.values()).map(v => v.cigar)

    const q = query.toLowerCase()
    return Array.from(this.#cache.values())
      .filter(({ cigar }) =>
        cigar.brand.toLowerCase().includes(q) ||
        cigar.line.toLowerCase().includes(q) ||
        cigar.name.toLowerCase().includes(q),
      )
      .map(v => v.cigar)
  }

  // ── brands ─────────────────────────────────────────────────────

  readonly brands = (): string[] => {
    const set = new Set<string>()
    for (const { cigar } of this.#cache.values()) {
      if (cigar.brand) set.add(cigar.brand)
    }
    return Array.from(set).sort()
  }

  // ── the catalog ────────────────────────────────────────────────

  /** Every cigar heard, one per signature, each with the sources it came from; those a query names when one is given. */
  readonly cigars = (query = ''): CatalogCigar[] => matchCatalog(this.#catalog, query)

  /** The cigar with this record signature, when the catalog has heard it. */
  readonly cigarBySig = (sig: string): CatalogCigar | undefined => this.#catalog.find(cigar => cigar.sig === sig)

  /** A source's label, in the language the hive is speaking. */
  readonly sourceLabel = (source: CatalogSource): string => journalWord(catalogSourceKey(source))

  /**
   * Hear the participant's own entries (CT3): the cigar each names, read from
   * the bytes held under its signature. Mine, and kept for as long as the
   * catalog lives: an entry heard once is never unheard by a later, smaller
   * hearing. Answers how many cigars the entries named that were read.
   */
  readonly hearEntries = async (entries: readonly { readonly cigar?: string }[]): Promise<number> => {
    const held = store()
    if (!held) return 0
    const heard = await cigarsOfEntries(entries, async sig => {
      const blob = await held.getResource(sig)
      return blob ? await blobBytes(blob) : null
    })
    for (const cigar of heard) this.#hearMine(cigar)
    if (heard.length) this.#rebuild()
    return heard.length
  }

  /**
   * Keep a cigar the participant has just written: its record is made from
   * the words as written (the inline form, CT5), its bytes are held under its
   * signature so an entry naming it can be read back, and it is mine in the
   * catalog with the words as they were written. Answers the record, or why
   * the words make none.
   */
  readonly keep = async (written: CigarWords): Promise<MadeCigarRecord> => {
    const made = await makeCigarRecord(written)
    if (!made.ok) return made
    // A shell that only reads (a door): the record is made, a pure hash of the words, and nothing is held or added.
    if (journalDoorRefuses('catalog')) return made
    const held = store()
    if (held) await held.putResource(new Blob([exact(made.bytes)], { type: 'application/json' }))
    this.#hearMine({ sig: made.sig, record: made.record, written: cigarWordsSpelled(written), source: 'mine' })
    this.#rebuild()
    return made
  }

  /**
   * Hear the rows of the `cigars:record` table others offered, as a reader of
   * offered pools hands them over. It takes the place of the last hearing, so
   * a source switched off, or a row hidden, leaves the catalog when its
   * caller stops handing it over; a cigar that is also yours stays, as yours.
   * Answers how many rows were records.
   */
  readonly hearShared = async (rows: readonly SharedCigarRow[]): Promise<number> => {
    const turn = ++this.#sharedTurn
    const shared = await cigarsOfRows(rows)
    // A later hearing that finished first stands: an older one never lands on top of it.
    if (turn !== this.#sharedTurn) return shared.length
    this.#shared = shared
    this.#rebuild()
    return shared.length
  }

  // ── internal ───────────────────────────────────────────────────

  #hearMine(cigar: HeardCigar): void {
    const before = this.#mine.get(cigar.sig)
    this.#mine.set(cigar.sig, before && !cigar.written ? before : cigar)
  }

  /** The kept index as records. A later turn wins over an earlier one still running. */
  async #hearKept(): Promise<void> {
    const turn = ++this.#keptTurn
    const kept = await cigarsOfKept([...this.#cache.values()].map(({ cigar }) => cigar))
    if (turn !== this.#keptTurn) return
    this.#kept = kept
    this.#rebuild(false)
  }

  #rebuild(emit = true): void {
    this.#catalog = mergeCatalog([...this.#kept, ...this.#mine.values(), ...this.#shared])
    if (emit) this.#emit()
  }

  /** The index as the pool holds it — waits for the pool to answer first, so a
   *  load never settles for the first-frame fallback when the pool has more. */
  async #readIndex(): Promise<Record<string, string>> {
    const doc = indexDoc()
    if (!doc.hydrated) await new Promise<void>(resolve => doc.addEventListener('hydrated', () => resolve(), { once: true }))
    return doc.value
  }

  #persistIndex(): void {
    const index: Record<string, string> = {}
    for (const [key, { sig }] of this.#cache) {
      index[key] = sig
    }
    indexDoc().write(index)
  }

  #emit(): void {
    this.dispatchEvent(new CustomEvent('change'))
  }
}
