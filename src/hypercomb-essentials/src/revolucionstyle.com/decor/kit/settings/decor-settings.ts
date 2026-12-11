// revolucionstyle.com/decor/kit/settings/decor-settings.ts
//
// AN ARTIFACT TILE CARRIES ITS OWN VERSION (W1-29, CT1 in
// documentation/cigar-journal-master-plan.md).
//
// The same pen on two journals can hold two inks. What makes the difference
// is not the pen's code, which is the same everywhere, but its TILE: the tile
// that fills the pen's trait on that journal keeps a settings document, and
// the pen is shown with it. This file reads that document and writes it.
//
// WHERE IT IS KEPT (kit/decor.ts, "the settings document"). The tile that
// fills the artifact's word, found by the trait provider's rule (its
// `resolveAt`, read through core's `traitFiller`, which is exactly what
// `fillerAt` answers; commands/trait-read.ts, core's TRAITS_IOC_KEY), holds
// in its `decor` slot (DECOR_SETTINGS_SLOT) the SIGNATURE of the document;
// the document is a resource. Every change is a new document and a commit,
// so a tile's versions are in its history and undo comes free. When the tile
// the scene stands on IS the artifact (the cigar tile opened on its own),
// that tile is the one read and written, as the draft seam does for words.
//
// THE TILE'S OWN HEAD, NEVER ITS PARENT'S HINT. History commits leaf-only
// (history/layer-committer.drone.ts): the signature a parent lists for a
// child is a hint that lags the child's own bag after the child is changed.
// So the filler's layer is read from its OWN bag, by its route, and the
// parent's hint stands in only where the bag has no head of its own (a tile
// never committed into, carried by its parent). A bag that answers cold (its
// bytes not here yet) is not empty: keeping there answers `unreadable`, as
// it does wherever a known signature has no bytes, so a document that was
// not read is never written over.
//
// ONLY THIS JOURNAL'S OWN TILE IS WRITTEN. A filler that lives elsewhere (a
// signature chosen by `fill`, or the one tile of that name elsewhere in the
// hive) is read, never kept from here: other journals may show the same
// tile, and its version is changed by standing on it.
//
// TYPED FIELDS, NEVER CODE. A document is JSON, parsed as data and never run.
// Every field goes through the one check, `decorProps`, against the
// artifact's props schema: a field the schema does not have, and anything
// that is not a typed value (an object, a list, a function, a number where
// words go, a colour that is not `#rrggbb`), is refused and the artifact's
// own default stands. A document written for another artifact is not this
// one's. A document past DOCUMENT_LIMIT bytes is not read at all.
//
// THE MODULE IT NAMES IS A REFERENCE (D-38, contract version 3). A document
// may name the artifact module its tile runs, by signature. The reader
// answers a signature and refuses anything else, leaving the props standing;
// it never asks whether the module may run (the scene asks the bees pool)
// and never brings it. A keep carries the module the tile names into the
// new document, so changing the ink never swaps the pen back.
//
// NEVER THROWS. Reading answers the defaults when there is no filler, no
// slot, no bytes, or no service to ask; writing answers what happened.
//
// IT REGISTERS NOTHING. The registry bee declares the `decor` slot
// (kit/registry.drone.ts); whoever hosts an artifact (the scene, behind
// `DecorScene.keep`) imports this and asks it. The services it reads are
// reached through IoC by key, so the kit needs nothing but core.

import { TRAITS_IOC_KEY, sameTraitWord, traitFiller, type TraitProvider } from '@hypercomb/core'
import {
  DECOR_CONTRACT_VERSION, DECOR_SETTINGS_SLOT, decorProps, isDecorModule,
  type DecorArtifact, type DecorPropsOf, type DecorPropsSchema, type DecorRefusal,
  type DecorSettingsDocument, type DecorSettingsRead, type DecorSettingsReader, type DecorValue,
} from '../decor.js'

// ── what it asks of the hive ──────────────────────────────────────────

type Layer = Readonly<Record<string, unknown>>

/** The services the settings are read and kept through. Each may be absent
 *  (a bare stage, a harness, a shell still waking): then nothing is read and
 *  nothing is kept. */
export interface DecorSettingsServices {
  /** Which tile fills a word on a tile (core's TraitProvider). */
  traits(): Pick<TraitProvider, 'resolveAt'> | undefined
  /** Layers by signature, and the layer standing at a place. `currentLayerAt`
   *  sets `stats.cold` when its null says nothing (the bag's bytes are not
   *  here yet), as the HistoryService does. */
  history(): {
    getLayerBySig(sig: string): Promise<Layer | null>
    sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
    currentLayerAt(locationSig: string, stats?: { cold?: boolean }): Promise<Layer | null>
  } | undefined
  /** Resources by signature. */
  store(): {
    getResource(sig: string): Promise<Blob | null>
    putResource(blob: Blob): Promise<string>
  } | undefined
  /** The one write surface for a layer. */
  committer(): {
    update(segments: readonly string[], layer: { name?: string; [slot: string]: unknown }, nameSlots?: ReadonlySet<string>): Promise<string>
  } | undefined
}

const service = <T,>(key: string): T | undefined =>
  (globalThis as { ioc?: { get?: (k: string) => unknown } }).ioc?.get?.(key) as T | undefined

/** The hive's own services, asked for by key each time (one may arrive late). */
export const HIVE_SETTINGS_SERVICES: DecorSettingsServices = {
  traits: () => service(TRAITS_IOC_KEY),
  history: () => service('@diamondcoreprocessor.com/HistoryService'),
  store: () => service('@hypercomb.social/Store'),
  committer: () => service('@diamondcoreprocessor.com/LayerCommitter'),
}

// ── the document ──────────────────────────────────────────────────────

/** The most bytes a settings document may have. Its fields are few and short
 *  (a text field is 240 characters unless its schema says less), so anything
 *  larger is not a settings document and is not parsed. */
export const DOCUMENT_LIMIT = 16 * 1024

const SIGNATURE = /^[0-9a-f]{64}$/

/** The field a document names the module the tile runs by (D-38), and the
 *  name a refusal of it is listed under. */
const MODULE: keyof DecorSettingsDocument = 'module'

/** A record made by a literal or by reading JSON, and nothing cleverer. */
const isRecord = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const kin = Object.getPrototypeOf(value)
  return kin === Object.prototype || kin === null
}

/** The document's bytes for these props: fields in name order, so the same
 *  settings always make the same signature. `module` is the artifact module
 *  the tile runs (D-38, kit/decor.ts `DecorSettingsDocument.module`): written
 *  only where it is a signature, so the writer never writes what the reader
 *  would refuse; with none, the bytes are what they were before it existed. */
export function settingsDocumentText(artifact: string, props: Readonly<Record<string, DecorValue>>, module?: string): string {
  const ordered: Record<string, DecorValue> = {}
  for (const name of Object.keys(props).sort()) ordered[name] = props[name] as DecorValue
  const document: DecorSettingsDocument = isDecorModule(module)
    ? { version: DECOR_CONTRACT_VERSION, artifact, module, props: ordered }
    : { version: DECOR_CONTRACT_VERSION, artifact, props: ordered }
  return JSON.stringify(document)
}

/** What a document's text says, read against an artifact.
 *  - `mine` false: the document is someone else's (another artifact's), and
 *    the artifact's defaults stand with nothing refused.
 *  - `taken`: exactly the fields the document set that the schema takes.
 *  - `read`: every field, the taken ones over the defaults, and what was
 *    refused (the whole document, as `document`, when it is not one). It
 *    carries the module the document names (`module`, D-38) where that is a
 *    signature; anything else there is refused under the field `module`
 *    (`kind` where it is not words, `shape` where it is words but not a
 *    signature), and the props still stand. */
export function readSettingsDocument<S extends DecorPropsSchema>(
  text: string,
  artifact: Pick<DecorArtifact<S>, 'name' | 'schema'>,
): { readonly mine: boolean; readonly read: DecorSettingsRead<S>; readonly taken: Readonly<Record<string, DecorValue>> } {
  const unreadable = () => ({
    mine: true,
    read: { ...decorProps(artifact.schema), refused: [{ field: '', why: 'document' }] as DecorRefusal[], has: true },
    taken: {},
  })
  if (text.length > DOCUMENT_LIMIT) return unreadable()
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { return unreadable() }
  if (!isRecord(parsed)) return unreadable()
  const { version, artifact: word, props } = parsed
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return unreadable()
  if (typeof word !== 'string') return unreadable()
  if (!sameTraitWord(word, artifact.name)) {
    return { mine: false, read: { ...decorProps(artifact.schema), has: false }, taken: {} }
  }
  const checked = decorProps(artifact.schema, props)
  const taken: Record<string, DecorValue> = {}
  if (isRecord(props)) {
    const refused = new Set(checked.refused.map(refusal => refusal.field))
    for (const name of Object.keys(props)) if (!refused.has(name)) taken[name] = props[name] as DecorValue
  }
  // The module it names (D-38): a signature is answered, anything else is
  // refused and the props above stand all the same. Read, never run.
  const named = Object.prototype.hasOwnProperty.call(parsed, MODULE) ? parsed[MODULE] : undefined
  if (named === undefined) return { mine: true, read: { ...checked, has: true }, taken }
  if (isDecorModule(named)) return { mine: true, read: { ...checked, has: true, module: named }, taken }
  const why: DecorRefusal['why'] = typeof named === 'string' ? 'shape' : 'kind'
  return { mine: true, read: { ...checked, refused: [...checked.refused, { field: MODULE, why }], has: true }, taken }
}

/** A blob's words. Every browser has `text`; a FileReader answers where a
 *  stand-in blob has none. */
const blobText = (blob: Blob): Promise<string> => {
  if (typeof blob.text === 'function') return blob.text()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

// ── what keeping answers ──────────────────────────────────────────────

/** Why a keep did not commit.
 *  - `refused`      nothing given was a field the artifact takes;
 *  - `unchanged`    the tile already holds exactly these;
 *  - `no-tile`      no tile fills the artifact's word here (its own version
 *                   stands, nothing anywhere, or several offered and none
 *                   chosen). No tile is ever made by keeping;
 *  - `elsewhere`    the word is filled by a tile that is not this journal's
 *                   own: a signature chosen by `fill`, or the one tile of that
 *                   name elsewhere in the hive. It is read, never kept from
 *                   here (other journals may show it);
 *  - `unreadable`   the tile's layer, or the settings it holds, cannot be
 *                   read here (bytes not here yet, the bag cold, a document
 *                   that is not one): what is not read is never written over;
 *  - `unavailable`  the hive's services are not there to ask;
 *  - `failed`       the store or the commit refused. */
export type DecorSettingsUnkept = 'refused' | 'unchanged' | 'no-tile' | 'elsewhere' | 'unreadable' | 'unavailable' | 'failed'

export interface DecorSettingsKept<S extends DecorPropsSchema = DecorPropsSchema> {
  /** Whether a new document was committed to the tile. */
  readonly kept: boolean
  /** When it was not, why. */
  readonly why?: DecorSettingsUnkept
  /** What was given and not taken, field by field. */
  readonly refused: readonly DecorRefusal[]
  /** What the artifact is to be shown with now: every field. When nothing
   *  was kept, what the tile held before. */
  readonly props: DecorPropsOf<S>
  /** The tile the settings were kept on (or would have been). */
  readonly tile?: readonly string[]
  /** The new document's signature, when one was kept. */
  readonly signature?: string
}

/** A word the scene can say about a keep that did not land, in its key
 *  (words/words.json) and the values its `{tokens}` take; null when there is
 *  nothing to say (kept, or nothing changed). The scene says it through
 *  journal-words `journalWord`. */
export function decorSettingsSaying(
  word: string,
  outcome: Pick<DecorSettingsKept, 'kept' | 'why' | 'refused'>,
): { readonly key: string; readonly params: Record<string, string> } | null {
  if (outcome.kept && outcome.refused.length === 0) return null
  if (outcome.why === 'unchanged') return null
  const fields = outcome.refused.map(refusal => refusal.field).filter(Boolean)
  if ((outcome.kept || outcome.why === 'refused') && fields.length) {
    return { key: 'journal.settings.refused', params: { word, fields: fields.join(', ') } }
  }
  if (outcome.kept) return null
  if (outcome.why === 'no-tile' || outcome.why === 'elsewhere') return { key: 'journal.settings.no-tile', params: { word } }
  return { key: 'journal.settings.not-kept', params: { word } }
}

// ── the reader and writer ─────────────────────────────────────────────

/** The tile holding an artifact's settings, as found from the tile stood on.
 *  - `tile`        this journal's own tile (a child of that name, or the tile
 *                  stood on), its current layer read: read and kept;
 *  - `elsewhere`   a filler that is not this journal's own: read only;
 *  - `unreadable`  a tile is there but its layer cannot be read here;
 *  - `none`        no tile fills the word, or nothing to ask. */
type Holder =
  | { readonly kind: 'tile'; readonly route: readonly string[]; readonly layer: Layer }
  | { readonly kind: 'elsewhere'; readonly layer: Layer | null }
  | { readonly kind: 'unreadable'; readonly route?: readonly string[] }
  | { readonly kind: 'none'; readonly why: 'no-tile' | 'unavailable' }

/** A layer found at a route: the layer, or why there is none. `cold` is a
 *  null that says nothing (bytes or a head not here yet); otherwise the
 *  absence is authoritative. */
type Found = { readonly layer: Layer } | { readonly layer: null; readonly cold: boolean }

type History = NonNullable<ReturnType<DecorSettingsServices['history']>>

/**
 * READS AND KEEPS A TILE'S OWN VERSION OF AN ARTIFACT. One instance serves
 * every scene; keeps run one at a time, in order, and a read waits for the
 * keeps asked before it, so what was kept is what is read next.
 */
export class DecorSettings implements DecorSettingsReader {
  readonly #services: DecorSettingsServices
  #keeping: Promise<unknown> = Promise.resolve()

  constructor(services: DecorSettingsServices = HIVE_SETTINGS_SERVICES) {
    this.#services = services
  }

  /** The artifact's props on the tile that fills its word at `at`: the
   *  tile's own version where it carries one, the defaults where it does not.
   *  Never throws. */
  async read<S extends DecorPropsSchema>(at: readonly string[], artifact: DecorArtifact<S>): Promise<DecorSettingsRead<S>> {
    await this.#keeping.catch(() => undefined)
    try {
      const holder = await this.#filler(at, artifact.name, false)
      if (holder.kind === 'none') return this.#none(artifact)
      if (holder.kind === 'unreadable' || !holder.layer) return this.#unreadable(artifact)
      const found = await this.#document(holder.layer, artifact)
      return found.kind === 'read' ? found.read : found.kind === 'none' ? this.#none(artifact) : this.#unreadable(artifact)
    } catch {
      return this.#none(artifact)
    }
  }

  /** Keep `given` as the tile's own version of the artifact: over what the
   *  tile holds already, the fields the schema takes; the rest refused and
   *  listed. One keep at a time, in the order asked. Never throws. */
  keep<S extends DecorPropsSchema>(at: readonly string[], artifact: DecorArtifact<S>, given: unknown): Promise<DecorSettingsKept<S>> {
    const route = [...at]
    const next = this.#keeping.catch(() => undefined).then(() => this.#keepNow(route, artifact, given))
    this.#keeping = next
    return next
  }

  async #keepNow<S extends DecorPropsSchema>(at: readonly string[], artifact: DecorArtifact<S>, given: unknown): Promise<DecorSettingsKept<S>> {
    const asked = decorProps(artifact.schema, given)
    const offered: Record<string, DecorValue> = {}
    if (isRecord(given)) {
      const refused = new Set(asked.refused.map(refusal => refusal.field))
      for (const name of Object.keys(given)) if (!refused.has(name)) offered[name] = given[name] as DecorValue
    }
    const answer = (why: DecorSettingsUnkept, props: DecorPropsOf<S>, tile?: readonly string[]): DecorSettingsKept<S> =>
      ({ kept: false, why, refused: asked.refused, props, ...(tile ? { tile } : {}) })

    let holder: Holder
    try { holder = await this.#filler(at, artifact.name, true) } catch { holder = { kind: 'none', why: 'unavailable' } }
    const defaults = decorProps(artifact.schema).props
    if (holder.kind === 'none') return answer(holder.why, defaults)
    if (holder.kind === 'elsewhere') {
      // What it is shown with stays that tile's own version.
      const there = await this.#document(holder.layer, artifact).catch(() => ({ kind: 'unreadable' as const }))
      return answer('elsewhere', there.kind === 'read' ? there.read.props : defaults)
    }
    // A tile is there whose layer is not read: never written over.
    if (holder.kind === 'unreadable') return answer('unreadable', defaults, holder.route)

    const found = await this.#document(holder.layer, artifact).catch(() => ({ kind: 'unreadable' as const }))
    if (found.kind === 'unreadable') return answer('unreadable', defaults, holder.route)
    const before: { read: DecorSettingsRead<S>; taken: Readonly<Record<string, DecorValue>> } =
      found.kind === 'read' ? found : { read: { ...decorProps(artifact.schema), has: false }, taken: {} }
    if (Object.keys(offered).length === 0) return answer('refused', before.read.props, holder.route)

    const merged: Record<string, DecorValue> = { ...before.taken, ...offered }
    const shown = decorProps(artifact.schema, merged).props
    const same = Object.keys(merged).length === Object.keys(before.taken).length
      && Object.keys(merged).every(name => Object.prototype.hasOwnProperty.call(before.taken, name) && before.taken[name] === merged[name])
    if (same && before.read.has) return answer('unchanged', shown, holder.route)

    const store = this.#services.store()
    const committer = this.#services.committer()
    const label = holder.route.at(-1)
    if (!store || !committer || !label) return answer('unavailable', before.read.props, holder.route)
    try {
      // The module the tile runs (D-38) goes on with it: a keep changes
      // fields, never which code the tile runs. One the reader refused is
      // not carried (it never ran); the document that named it stays in the
      // tile's history.
      const text = settingsDocumentText(artifact.name, merged, before.read.module)
      const signature = await store.putResource(new Blob([text], { type: 'application/json' }))
      if (!SIGNATURE.test(String(signature ?? ''))) return answer('failed', before.read.props, holder.route)
      // Only the settings slot is named, so nothing else on the tile is
      // touched; the value is a signature, never a name to resolve.
      await committer.update([...holder.route], { name: label, [DECOR_SETTINGS_SLOT]: [signature] }, new Set())
      return { kept: true, refused: asked.refused, props: shown, tile: holder.route, signature }
    } catch {
      return answer('failed', before.read.props, holder.route)
    }
  }

  /** The tile that fills a word at `at`, by the trait provider's rule: its
   *  resolution for the word, and core's `traitFiller` over it (what
   *  `fillerAt` answers). The resolution is asked for rather than `fillerAt`
   *  because the filler's ROUTE is needed: its layer is read from its own bag.
   *  `keeping` is stricter: a cold bag is unreadable, not a reason to fall
   *  back on the parent's hint. */
  async #filler(at: readonly string[], word: string, keeping: boolean): Promise<Holder> {
    const history = this.#services.history()
    if (!history) return { kind: 'none', why: 'unavailable' }
    // The tile stood on is the artifact itself.
    if (at.length && sameTraitWord(at.at(-1), word)) {
      const found = await this.#layerAt(history, at)
      if (found.layer) return { kind: 'tile', route: [...at], layer: found.layer }
      if (found.cold) return { kind: 'unreadable', route: [...at] }
      return { kind: 'none', why: 'no-tile' }
    }
    const traits = this.#services.traits()
    if (!traits) return { kind: 'none', why: 'unavailable' }
    const resolution = (await traits.resolveAt(at)).find(r => sameTraitWord(r.word, word))
    const sig = resolution ? traitFiller(resolution) : null
    if (!resolution || !sig || !SIGNATURE.test(sig)) return { kind: 'none', why: 'no-tile' }
    // A chosen signature names one layer, wherever it lives.
    if (resolution.rung === 'fill') return { kind: 'elsewhere', layer: await history.getLayerBySig(sig) }
    if (resolution.rung !== 'child' && resolution.rung !== 'hive') return { kind: 'none', why: 'no-tile' }
    const route = [...resolution.route]
    const own = resolution.rung === 'child'
    // The tile's own head first; the signature the resolution carries is the
    // parent's hint, which lags the tile after it is changed.
    const found = await this.#layerAt(history, route)
    if (!own) return { kind: 'elsewhere', layer: found.layer ?? await history.getLayerBySig(sig) }
    if (found.layer) return { kind: 'tile', route, layer: found.layer }
    // A cold bag may hold a head newer than the hint: reading may show the
    // hint, keeping may not merge over it.
    if (found.cold && keeping) return { kind: 'unreadable', route }
    const hinted = await history.getLayerBySig(sig)
    // A known signature with no bytes is unreadable, not empty.
    return hinted ? { kind: 'tile', route, layer: hinted } : { kind: 'unreadable', route }
  }

  /** The layer at a route: its own bag's head; where the bag has none of its
   *  own (a tile never committed into), the layer its parent carries for it,
   *  found by name in the parent's `children`, all the way up (as
   *  history/layer-placement.ts resolveLayerAt does). Cold when any step's
   *  null says nothing. */
  async #layerAt(history: History, route: readonly string[]): Promise<Found> {
    const stats: { cold?: boolean } = {}
    const direct = await history.currentLayerAt(await history.sign({ explorerSegments: () => [...route] }), stats)
    if (direct) return { layer: direct }
    if (stats.cold) return { layer: null, cold: true }
    if (route.length === 0) return { layer: null, cold: false }
    const parent = await this.#layerAt(history, route.slice(0, -1))
    if (!parent.layer) return parent
    const name = route.at(-1)
    const children = parent.layer['children']
    let unresolved = false
    for (const child of Array.isArray(children) ? children : []) {
      const layer = await history.getLayerBySig(String(child))
      if (!layer) { unresolved = true; continue }
      if (layer['name'] === name) return { layer }
    }
    // A child whose bytes are not here could be this one.
    return { layer: null, cold: unresolved }
  }

  /** The settings document a layer holds for an artifact. */
  async #document<S extends DecorPropsSchema>(
    layer: Layer | null,
    artifact: DecorArtifact<S>,
  ): Promise<{ kind: 'none' } | { kind: 'unreadable' } | { kind: 'read'; read: DecorSettingsRead<S>; taken: Readonly<Record<string, DecorValue>> }> {
    const held = layer?.[DECOR_SETTINGS_SLOT]
    // At most one; where a layer holds several, the last stands.
    const sig = Array.isArray(held) ? held.at(-1) : held
    if (typeof sig !== 'string' || !sig) return { kind: 'none' }
    if (!SIGNATURE.test(sig)) return { kind: 'unreadable' }
    const store = this.#services.store()
    if (!store) return { kind: 'unreadable' }
    const blob = await store.getResource(sig)
    if (!blob || blob.size > DOCUMENT_LIMIT) return { kind: 'unreadable' }
    const document = readSettingsDocument(await blobText(blob), artifact)
    if (!document.mine) return { kind: 'none' }
    // Not a document at all (not JSON, not a record, props not a record).
    if (document.read.refused.some(refusal => refusal.why === 'document')) return { kind: 'unreadable' }
    return { kind: 'read', read: document.read, taken: document.taken }
  }

  #none<S extends DecorPropsSchema>(artifact: DecorArtifact<S>): DecorSettingsRead<S> {
    return { ...decorProps(artifact.schema), has: false }
  }

  /** Settings the tile carries that cannot be read here: the defaults, and
   *  the whole document said to be refused. */
  #unreadable<S extends DecorPropsSchema>(artifact: DecorArtifact<S>): DecorSettingsRead<S> {
    return { ...decorProps(artifact.schema), refused: [{ field: '', why: 'document' }], has: true }
  }
}

/** The one reader and writer the hive's scenes share. */
export const decorSettings = new DecorSettings()
