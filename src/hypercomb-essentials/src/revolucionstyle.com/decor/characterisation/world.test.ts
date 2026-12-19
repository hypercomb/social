// revolucionstyle.com/decor/characterisation/world.test.ts
//
// THE WORLD THE JOURNAL SCENE IS DRIVEN IN, for the characterisation specs
// (W0-10a). Everything the scene asks IoC for is stood in for here by the few
// things it asks of it, and each stand-in keeps a log of what was asked:
//
//   the hive      HistoryService (sign, currentLayerAt, getLayerBySig),
//                 Store (putResource, getResource), LayerCommitter (update,
//                 commitSlotAppend, commitSlotRemove). Layers by path, the
//                 child list in the `children` slot as signatures, so the
//                 shared child-name lookup (trait-read childNamesAt, core
//                 levelRoster) reads it as it reads a real hive. A resource's
//                 signature is the SHA-256 of its text, as the Store's is.
//   the rest      NotesService, ViewMode, Lineage, the trait provider, the
//                 visual-bee registry, the mode registry, the back gesture,
//                 the layer-slot registry, the cigar catalog, i18n.
//   the screen    a measured host and header, since jsdom lays nothing out.
//   the stage     a stand-in for the 3D stage that keeps what it was handed
//                 (spots, words, held, presses, and since W2-CT where a sheet
//                 was asked to be brought nearer). What each of today's
//                 artifacts says of itself when made (extent, page,
//                 portable) is transcribed below from its own file.
//
// This file names NO journal path. Every import of the journal's code is in
// today.test.ts, so a step that moves the code changes that one file.
//
// Not a test: vitest collects *.spec.ts only. The `.test.ts` suffix keeps it
// out of the generated barrels, the module build and the ratchets, as a spec
// is kept out (hypercomb-essentials/scripts/prepare.ts isTestFile,
// scripts/source-filters.ts isSpecFile, doctrine.spec.ts isSource).

import { createHash } from 'node:crypto'
import type { CatalogCigar } from '../../cigar/catalog-sources.js'
import { makeCigarRecord } from '../../cigar/cigar-record.js'

// ── small things ──────────────────────────────────────────────────────

/** A signature as the Store makes one: SHA-256 of the bytes, as hex. */
export const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex')

/** Let every await the scene is waiting on run out. Nothing here uses a
 *  timer, so a few turns of the task queue drain every microtask chain. */
export async function settle(turns = 12): Promise<void> {
  for (let turn = 0; turn < turns; turn++) await new Promise<void>(done => nextTurn(done))
}

/** One turn of the task queue: Node's immediate where there is one (jsdom's
 *  timers clamp, and a turn there costs milliseconds), else a timer. */
const nextTurn = (done: () => void): void => {
  const immediate = (globalThis as { setImmediate?: (callback: () => void) => unknown }).setImmediate
  if (typeof immediate === 'function') immediate(done)
  else setTimeout(done, 0)
}

const pathOf = (segments: readonly string[]): string => segments.join('/')

/** jsdom's Blob has no text(); the scene and the store only ever make one
 *  from strings, so a Blob that keeps its text is enough. */
export class TestBlob {
  readonly #text: string
  readonly type: string
  constructor(parts: readonly unknown[] = [], options: { type?: string } = {}) {
    this.#text = parts.map(part => typeof part === 'string' ? part
      : part instanceof Uint8Array ? new TextDecoder().decode(part)
        : String(part)).join('')
    this.type = options.type ?? ''
  }
  get size(): number { return new TextEncoder().encode(this.#text).byteLength }
  async text(): Promise<string> { return this.#text }
  async arrayBuffer(): Promise<ArrayBuffer> {
    const bytes = new TextEncoder().encode(this.#text)
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  }
}

const textOf = async (blob: Blob): Promise<string> => {
  const text = (blob as { text?: () => Promise<string> }).text
  if (typeof text === 'function') return text.call(blob)
  return new Promise<string>((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done(String(reader.result ?? ''))
    reader.onerror = () => fail(reader.error)
    reader.readAsText(blob)
  })
}

// ── IoC ───────────────────────────────────────────────────────────────

export class FakeIoc {
  readonly #services = new Map<string, unknown>()
  readonly #waiting = new Map<string, ((value: unknown) => void)[]>()

  readonly facade = {
    register: (key: string, value: unknown): void => this.register(key, value),
    get: <T,>(key: string): T | undefined => this.#services.get(key) as T | undefined,
    has: (key: string): boolean => this.#services.has(key),
    whenReady: <T,>(key: string, then: (value: T) => void): void => {
      if (this.#services.has(key)) { then(this.#services.get(key) as T); return }
      this.#waiting.set(key, [...(this.#waiting.get(key) ?? []), then as (value: unknown) => void])
    },
    onRegister: (): (() => void) => () => undefined,
    list: (): string[] => [...this.#services.keys()],
  }

  register(key: string, value: unknown): void {
    this.#services.set(key, value)
    const waiting = this.#waiting.get(key) ?? []
    this.#waiting.delete(key)
    for (const then of waiting) then(value)
  }

  get<T>(key: string): T | undefined {
    return this.#services.get(key) as T | undefined
  }
}

// ── the hive ──────────────────────────────────────────────────────────

export type FakeLayer = { name: string; [slot: string]: unknown }

export interface Commit {
  readonly segments: readonly string[]
  readonly layer: Readonly<Record<string, unknown>>
  readonly nameSlots: ReadonlySet<string> | undefined
}

export interface SlotEdit {
  readonly op: 'append' | 'remove'
  readonly segments: readonly string[]
  readonly slot: string
  readonly sig: string
}

/** History, store and committer over one table of layers by path. */
export class FakeHive {
  readonly #tiles = new Map<string, FakeLayer>()
  readonly #locations = new Map<string, string>()
  readonly #resources = new Map<string, string>()
  readonly #gates: Promise<void>[] = []
  #failing: Error | null = null
  /** Every `update` asked for, the moment it is asked. */
  readonly asked: Commit[] = []
  /** Every `update` that landed, in the order it landed. */
  readonly commits: Commit[] = []
  readonly slotEdits: SlotEdit[] = []
  /** Every resource put, in order. */
  readonly puts: string[] = []

  constructor() {
    this.#tiles.set('', { name: '' })
  }

  /** A tile among the hexagons: made with its ancestors, each linked into
   *  its parent's children, as a tile made in the hive is. */
  tile(segments: readonly string[], slots: Record<string, unknown> = {}): this {
    for (let depth = 1; depth <= segments.length; depth++) {
      const path = pathOf(segments.slice(0, depth))
      if (!this.#tiles.has(path)) this.#tiles.set(path, { name: segments[depth - 1]! })
      const parent = this.#tiles.get(pathOf(segments.slice(0, depth - 1)))!
      const children = Array.isArray(parent['children']) ? parent['children'] as string[] : []
      const sig = this.tileSig(segments.slice(0, depth))
      if (!children.includes(sig)) parent['children'] = [...children, sig]
    }
    Object.assign(this.#tiles.get(pathOf(segments))!, slots)
    return this
  }

  /** A tile's page, written as the scene writes one: the words a resource,
   *  their signature in the `page` slot. */
  page(segments: readonly string[], words: string): this {
    return this.tile(segments, { page: [this.put(words)] })
  }

  /** Put a resource, answer its signature. */
  put(text: string): string {
    const sig = sha256(text)
    this.#resources.set(sig, text)
    return sig
  }

  /** The text of a resource, if the store holds it. */
  text(sig: string | undefined): string | undefined {
    return sig === undefined ? undefined : this.#resources.get(sig)
  }

  /** A copy of the layer at a path, if a layer is there. */
  layerAt(segments: readonly string[]): FakeLayer | undefined {
    const layer = this.#tiles.get(pathOf(segments))
    return layer ? { ...layer } : undefined
  }

  /** What a tile's page slot says, read as the scene reads it. */
  pageText(segments: readonly string[]): string | undefined {
    const held = this.#tiles.get(pathOf(segments))?.['page']
    const sig = Array.isArray(held) ? held[0] : held
    return typeof sig === 'string' ? this.text(sig) : undefined
  }

  /** The signature a tile's layer is listed under in its parent. */
  tileSig(segments: readonly string[]): string {
    return sha256(`tile:${pathOf(segments)}`)
  }

  /** Hold every commit until the answer is called. */
  hold(): () => void {
    let open!: () => void
    this.#gates.push(new Promise<void>(done => { open = done }))
    return () => open()
  }

  /** The next `update` throws this. */
  failNext(error: Error): void {
    this.#failing = error
  }

  readonly history = {
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => {
      const path = pathOf(lineage.explorerSegments())
      const sig = sha256(`location:${path}`)
      this.#locations.set(sig, path)
      return sig
    },
    currentLayerAt: async (locationSig: string): Promise<FakeLayer | null> => {
      const path = this.#locations.get(locationSig)
      const layer = path === undefined ? undefined : this.#tiles.get(path)
      return layer ? { ...layer } : null
    },
    getLayerBySig: async (sig: string): Promise<FakeLayer | null> => {
      for (const [path, layer] of this.#tiles) {
        if (path && this.tileSig(path.split('/')) === sig) return { ...layer }
      }
      return null
    },
  }

  readonly store = {
    putResource: async (blob: Blob): Promise<string> => {
      const sig = this.put(await textOf(blob))
      this.puts.push(sig)
      return sig
    },
    getResource: async (sig: string): Promise<Blob | null> => {
      const text = this.#resources.get(sig)
      return text === undefined ? null : new TestBlob([text]) as unknown as Blob
    },
  }

  readonly committer = {
    update: async (
      segments: readonly string[],
      layer: { name?: string; [slot: string]: unknown },
      nameSlots?: ReadonlySet<string>,
    ): Promise<string> => {
      const commit: Commit = { segments: [...segments], layer: { ...layer }, nameSlots }
      this.asked.push(commit)
      for (const gate of [...this.#gates]) await gate
      if (this.#failing) {
        const error = this.#failing
        this.#failing = null
        throw error
      }
      const path = pathOf(segments)
      // A layer at a place no tile's children name is made, and reached by
      // nothing: this stand-in does not link it into its parent.
      const target = this.#tiles.get(path) ?? { name: layer.name ?? segments.at(-1) ?? '' }
      for (const [slot, value] of Object.entries(layer)) {
        if (slot === 'name' || value === undefined) continue
        if (value === null) delete target[slot]
        else target[slot] = Array.isArray(value) ? [...value] : value
      }
      this.#tiles.set(path, target)
      this.commits.push(commit)
      return this.tileSig(segments)
    },
    commitSlotAppend: async (segments: readonly string[], slot: string, sig: string): Promise<void> => {
      this.slotEdits.push({ op: 'append', segments: [...segments], slot, sig })
      const target = this.#tiles.get(pathOf(segments))
      if (!target) return
      const held = Array.isArray(target[slot]) ? target[slot] as string[] : []
      if (!held.includes(sig)) target[slot] = [...held, sig]
    },
    commitSlotRemove: async (segments: readonly string[], slot: string, sig: string): Promise<void> => {
      this.slotEdits.push({ op: 'remove', segments: [...segments], slot, sig })
      const target = this.#tiles.get(pathOf(segments))
      if (!target || !Array.isArray(target[slot])) return
      target[slot] = (target[slot] as string[]).filter(held => held !== sig)
    },
  }
}

// ── the other services ────────────────────────────────────────────────

export class FakeNotes {
  readonly #notes = new Map<string, { id: string; text: string }[]>()
  readonly asked: string[][] = []

  at(segments: readonly string[], ...texts: string[]): this {
    this.#notes.set(pathOf(segments), texts.map((text, index) => ({ id: `note-${index}`, text })))
    return this
  }

  async getNotesAtSegments(segments: readonly string[]): Promise<{ id: string; text: string }[]> {
    this.asked.push([...segments])
    return [...(this.#notes.get(pathOf(segments)) ?? [])]
  }
}

/** The view mode, as the shell's ViewModeService answers: a change only when
 *  the mode changes. */
export class FakeViewMode extends EventTarget {
  mode = 'hexagons'
  readonly set: string[] = []

  setMode(next: string): void {
    this.set.push(next)
    if (next === this.mode) return
    this.mode = next
    this.dispatchEvent(new CustomEvent('change'))
  }
}

export class FakeLineage extends EventTarget {
  #segments: string[] = []

  explorerSegments(): readonly string[] {
    return [...this.#segments]
  }

  /** Stand somewhere without saying so (where the hive is before a scene). */
  stand(segments: readonly string[]): void {
    this.#segments = [...segments]
  }

  /** Walk somewhere: the lineage says it changed. */
  walk(segments: readonly string[]): void {
    this.#segments = [...segments]
    this.dispatchEvent(new CustomEvent('change'))
  }
}

type ViewDescriptor = { view: string; traits?: readonly (string | { word: string; needs?: boolean })[]; [field: string]: unknown }

export class FakeVisualRegistry {
  readonly #views = new Map<string, ViewDescriptor>()

  register(descriptor: ViewDescriptor): void {
    this.#views.set(descriptor.view, descriptor)
  }

  get(view: string): ViewDescriptor | undefined {
    return this.#views.get(view)
  }
}

/** The trait provider: a view declares what its descriptor in the visual-bee
 *  registry lists (trait-read declaredByView); a tile is given more. */
export class FakeTraits {
  readonly #given = new Map<string, string[]>()
  constructor(readonly visuals: FakeVisualRegistry) {}

  give(segments: readonly string[], ...words: string[]): this {
    this.#given.set(pathOf(segments), [...(this.#given.get(pathOf(segments)) ?? []), ...words])
    return this
  }

  declaredByView(view: string): { word: string; own: boolean }[] {
    const out: { word: string; own: boolean }[] = []
    for (const declared of this.visuals.get(view)?.traits ?? []) {
      const word = typeof declared === 'string' ? declared : declared.word
      if (!word || out.some(spec => spec.word.toLowerCase() === word.toLowerCase())) continue
      out.push({ word, own: !(typeof declared === 'object' && declared.needs === true) })
    }
    return out
  }

  async traitsAt(segments: readonly string[]): Promise<{ word: string; own: boolean }[]> {
    return (this.#given.get(pathOf(segments)) ?? []).map(word => ({ word, own: true }))
  }
}

export class FakeModeRegistry {
  readonly log: string[] = []
  enter(mode: string, owner: string): void { this.log.push(`enter ${mode} ${owner}`) }
  exit(mode: string, owner: string): void { this.log.push(`exit ${mode} ${owner}`) }
}

export class FakeBackGesture {
  readonly entries: { owner: string; back: () => void }[] = []

  register(entry: { owner: string; back: () => void }): () => void {
    this.entries.push(entry)
    return () => {
      const at = this.entries.indexOf(entry)
      if (at >= 0) this.entries.splice(at, 1)
    }
  }

  /** The participant goes back, with the scene's owner on top. */
  press(owner: string): void {
    this.entries.filter(entry => entry.owner === owner).at(-1)?.back()
  }
}

export class FakeSlotRegistry {
  readonly slots: { slot: string; triggers: readonly string[] }[] = []
  register(slot: { slot: string; triggers: readonly string[] }): void { this.slots.push(slot) }
}

export interface FakeCigar {
  brand: string; line: string; name: string; vitola: string; wrapper: string; origin: string; strength: string
}

/** The hive's cigar catalog as the humidor asks it (humidor-catalog.ts):
 *  each cigar listed is a record of the participant's own, by its signature,
 *  made from its words when the catalog is first read. */
export class FakeCatalog {
  #held: CatalogCigar[] = []
  constructor(readonly listed: FakeCigar[]) {}
  async load(): Promise<void> {
    if (this.#held.length) return
    for (const one of this.listed) {
      const words = { brand: one.brand, line: `${one.line} ${one.name}`, vitola: one.vitola, wrapper: one.wrapper, origin: one.origin }
      const made = await makeCigarRecord(words)
      if (made.ok) this.#held.push({ sig: made.sig, record: made.record, written: words, sources: ['mine'], hosts: [] })
    }
  }
  cigars(_query?: string): readonly CatalogCigar[] { return [...this.#held] }
}

export class FakeI18n {
  constructor(readonly catalog: Readonly<Record<string, string>>) {}
  t(key: string): string { return this.catalog[key] ?? key }
}

// ── the screen ────────────────────────────────────────────────────────

export interface Size { width: number; height: number }

const MEASURED = ['clientWidth', 'clientHeight', 'offsetWidth', 'offsetHeight', 'offsetTop'] as const
type Measure = typeof MEASURED[number]

const descriptorOf = (proto: object | null, name: string): PropertyDescriptor | undefined => {
  for (let at = proto; at; at = Object.getPrototypeOf(at)) {
    const found = Object.getOwnPropertyDescriptor(at, name)
    if (found) return found
  }
  return undefined
}

/**
 * What a browser would measure: the scene's surface is the viewport, the
 * header is a box of the size given (its top 11% down, as its style puts
 * it), and the choices panel is a box of the size given. Everything else
 * measures as jsdom measures it.
 */
export class MeasuredScreen {
  viewport: Size = { width: 1440, height: 900 }
  header: Size = { width: 560, height: 62 }
  panel: Size = { width: 352, height: 300 }
  readonly #saved = new Map<Measure, PropertyDescriptor | undefined>()

  #measure(element: HTMLElement, name: Measure): number | null {
    if (element.id === 'hc-journal-scene-host') {
      if (name === 'offsetTop') return 0
      return name.endsWith('Width') ? this.viewport.width : this.viewport.height
    }
    const box = element.classList.contains('hc-journal-scene-header') ? this.header
      : element.classList.contains('hc-journal-scene-choices') ? this.panel
        : null
    if (!box) return null
    if (name === 'offsetTop') return box === this.header ? Math.round(this.viewport.height * 0.11) : 0
    return name.endsWith('Width') ? box.width : box.height
  }

  install(): void {
    const proto = HTMLElement.prototype
    for (const name of MEASURED) {
      this.#saved.set(name, Object.getOwnPropertyDescriptor(proto, name))
      const base = descriptorOf(proto, name)
      const screen = this
      Object.defineProperty(proto, name, {
        configurable: true,
        get(this: HTMLElement): number {
          return screen.#measure(this, name) ?? (base?.get?.call(this) as number | undefined) ?? 0
        },
      })
    }
  }

  uninstall(): void {
    const proto = HTMLElement.prototype
    for (const [name, saved] of this.#saved) {
      if (saved) Object.defineProperty(proto, name, saved)
      else delete (proto as unknown as Record<string, unknown>)[name]
    }
    this.#saved.clear()
  }
}

/** A ResizeObserver that fires when told to. */
export class FakeResizeObserver {
  static made: FakeResizeObserver[] = []
  readonly targets: Element[] = []
  disconnected = false
  constructor(readonly callback: (entries: unknown[], observer: FakeResizeObserver) => void) {
    FakeResizeObserver.made.push(this)
  }
  observe(target: Element): void { this.targets.push(target) }
  unobserve(target: Element): void { this.targets.splice(this.targets.indexOf(target), 1) }
  disconnect(): void { this.disconnected = true }
  fire(): void { if (!this.disconnected) this.callback([], this) }
}

// ── the stage ─────────────────────────────────────────────────────────

export interface Spot { readonly x: number; readonly y: number; readonly width: number }
export type Ask = 'write' | 'use'

export interface PageGeometry {
  readonly left: number; readonly right: number; readonly top: number; readonly bottom: number
  readonly lines: number; readonly spacing: number
}

/** What an artifact says of itself once made: the room it takes, whether it
 *  is carried about, where it is written on. */
export interface Made {
  readonly extent: { readonly x: number; readonly y: number; readonly z: number }
  readonly portable?: boolean
  readonly page?: PageGeometry
}

/** The scroll's page, worked out as scroll-decor.ts works it out (its
 *  measure: sheet 9.6 by 11, knobs to 6.5, a 1024 by 1176 picture with
 *  margins 104, 132 and 124, 74 px lines). Since Stage 1B the sheet is
 *  written in the look's hand (scroll-type.ts, journal-look TYPE.hand), so
 *  its letters are 0.065 of the hand apart (`spacing: TYPE.hand.tracking`),
 *  where they were 2.5 of a 38 px hand. The real page also says how it sets
 *  its words (`typeset`) and turns to a page (`show`); the stand-in leaves
 *  both out, and the writing box then sets the lines itself by the same text
 *  layout engine (writing-lines.ts deskTypeset). */
const SCROLL_EXTENT = { x: 6.5 * 2, y: 11 + 2.6, z: 2.4 }
const SCROLL_PAGE: PageGeometry = {
  left: 0.5 - (9.6 / 2) * (1 - (104 * 2) / 1024) / SCROLL_EXTENT.x,
  right: 0.5 + (9.6 / 2) * (1 - (104 * 2) / 1024) / SCROLL_EXTENT.x,
  top: 0.5 - (11 / 2 - 11 * (132 / 1176)) / SCROLL_EXTENT.y,
  bottom: 0.5 + (11 / 2 - 11 * (124 / 1176)) / SCROLL_EXTENT.y,
  lines: (1176 - 132 - 124) / 74,
  spacing: 0.065,
}
/** A seal, as aspect-decor.ts makes every one. */
const SEAL: Made = { extent: { x: 2.2, y: 2.2, z: 0.6 }, portable: true }

/** Today's artifacts, as each says of itself when made. The cigar's extent
 *  is cigar-decor.ts `(BURN + ASH - HEAD) + 1` by `RADIUS * 2 + 2.4`. */
export const MADE_TODAY: Readonly<Record<string, Made>> = {
  cigar: { extent: { x: (4.2 + 3 - -7) + 1, y: 0.95 * 2 + 2.4, z: 0.95 * 2 + 1.2 } },
  scroll: { extent: SCROLL_EXTENT, page: SCROLL_PAGE },
  humidor: SEAL, flavour: SEAL, strength: SEAL, wrapper: SEAL, vitola: SEAL, burn: SEAL, draw: SEAL, pairing: SEAL,
}
/** An artifact this table does not know: a plain box. */
const PLAIN: Made = { extent: { x: 2, y: 2, z: 2 } }

/**
 * The stage, stood in for. It seats the artifacts it is handed (all but the
 * ones told to fail), answers what the scene asks of each, and keeps what it
 * was handed. A press or a carry is made with `press` and `drop`.
 */
export class FakeStage {
  onAsk: ((name: string, ask: Ask) => void) | null = null
  onDrop: ((carried: string, onto: string | null, at: { x: number; y: number }) => void) | null = null
  readonly debug = { frame: (): string => 'data:image/png;base64,' }
  /** The artifacts the scene asked for, by name, in order. */
  readonly asked: string[]
  readonly spots = new Map<string, Spot>()
  readonly said = new Map<string, { words: string; invitation: string | undefined }>()
  readonly writes: { name: string; words: string; invitation: string | undefined }[] = []
  readonly held = new Map<string, boolean>()
  /** Where the scene last asked each artifact to be brought nearer, and
   *  whether at once; `to` null, sent back to where it stands. */
  readonly brought = new Map<string, { to: Spot | null; now: boolean }>()
  disposed = false
  readonly #seated: { name: string; made: Made }[]
  readonly #canvas: HTMLCanvasElement

  constructor(readonly host: HTMLElement, artifacts: readonly { name: string }[], refuse: ReadonlySet<string>) {
    this.asked = artifacts.map(artifact => artifact.name)
    this.#seated = artifacts
      .filter(artifact => !refuse.has(artifact.name))
      .map(artifact => ({ name: artifact.name, made: MADE_TODAY[artifact.name] ?? PLAIN }))
    this.#canvas = document.createElement('canvas')
    host.appendChild(this.#canvas)
  }

  get count(): number { return this.#seated.length }
  get names(): string[] { return this.#seated.map(seat => seat.name) }

  #named(name: string): { name: string; made: Made } | undefined {
    return this.#seated.find(seat => seat.name === name)
  }

  shape(name: string): { x: number; y: number; z: number } | null {
    const made = this.#named(name)?.made
    return made ? { ...made.extent } : null
  }

  portable(name: string): boolean { return !!this.#named(name)?.made.portable }

  page(name: string): PageGeometry | null { return this.#named(name)?.made.page ?? null }

  spot(name: string, spot: Spot): void {
    if (this.#named(name)) this.spots.set(name, { x: spot.x, y: spot.y, width: Math.max(1, spot.width) })
  }

  write(name: string, words: string, invitation?: string): void {
    if (!this.#named(name)) return
    this.said.set(name, { words, invitation: invitation ?? this.said.get(name)?.invitation })
    this.writes.push({ name, words, invitation })
  }

  still(name: string, held: boolean): void {
    if (this.#named(name)) this.held.set(name, held)
  }

  bring(name: string, to: Spot | null, now = false): void {
    if (this.#named(name)) this.brought.set(name, { to: to ? { x: to.x, y: to.y, width: Math.max(1, to.width) } : null, now })
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.#canvas.remove()
  }

  /** A press on an artifact that asks the scene for something. */
  press(name: string, ask: Ask): void {
    this.onAsk?.(name, ask)
  }

  /** A carried artifact let go over another (or over nothing). */
  drop(carried: string, onto: string | null, at: { x: number; y: number }): void {
    this.onDrop?.(carried, onto, at)
  }
}

// ── the world ─────────────────────────────────────────────────────────

export type StageWill = 'stand' | 'webgl' | 'renderer' | 'throw'

/** Every stand-in, registered where the scene looks for it. */
export class World {
  readonly ioc = new FakeIoc()
  readonly hive = new FakeHive()
  readonly notes = new FakeNotes()
  readonly view = new FakeViewMode()
  readonly lineage = new FakeLineage()
  readonly visuals = new FakeVisualRegistry()
  readonly traits = new FakeTraits(this.visuals)
  readonly modes = new FakeModeRegistry()
  readonly back = new FakeBackGesture()
  readonly slots = new FakeSlotRegistry()
  readonly screen = new MeasuredScreen()
  readonly stages: FakeStage[] = []
  /** What the next stage does when it is made. */
  stageWill: StageWill = 'stand'
  /** Artifacts that fail to make (the stage leaves them out). */
  readonly refuse = new Set<string>()
  readonly #warned: unknown[][] = []
  #restoreWarn: (() => void) | null = null

  /** The last stage made. */
  get stage(): FakeStage {
    const stage = this.stages.at(-1)
    if (!stage) throw new Error('no stage was made')
    return stage
  }

  /** What the scene warned of on the console. */
  get warned(): readonly unknown[][] { return this.#warned }

  install(): void {
    ;(window as unknown as { ioc: unknown }).ioc = this.ioc.facade
    const at: Record<string, unknown> = {
      '@diamondcoreprocessor.com/HistoryService': this.hive.history,
      '@hypercomb.social/Store': this.hive.store,
      '@diamondcoreprocessor.com/LayerCommitter': this.hive.committer,
      '@diamondcoreprocessor.com/NotesService': this.notes,
      '@hypercomb.social/ViewMode': this.view,
      '@hypercomb.social/Lineage': this.lineage,
      '@diamondcoreprocessor.com/VisualBeeRegistry': this.visuals,
      '@diamondcoreprocessor.com/ModeRegistry': this.modes,
      '@diamondcoreprocessor.com/BackGesture': this.back,
      '@diamondcoreprocessor.com/LayerSlotRegistry': this.slots,
    }
    for (const [key, value] of Object.entries(at)) this.ioc.register(key, value)
    this.screen.install()
    FakeResizeObserver.made = []
    const warn = console.warn
    console.warn = (...args: unknown[]): void => { this.#warned.push(args) }
    this.#restoreWarn = () => { console.warn = warn }
  }

  uninstall(): void {
    this.screen.uninstall()
    this.#restoreWarn?.()
    this.#restoreWarn = null
    document.body.replaceChildren()
    document.head.querySelectorAll('style').forEach(style => style.remove())
  }

  /** Make a stage as the scene asks for one. */
  makeStage(host: HTMLElement, artifacts: readonly { name: string }[]):
    { ok: true; stage: FakeStage } | { ok: false; reason: 'webgl' | 'renderer' } {
    if (this.stageWill === 'throw') throw new Error('no 3D here')
    if (this.stageWill === 'webgl' || this.stageWill === 'renderer') return { ok: false, reason: this.stageWill }
    const stage = new FakeStage(host, artifacts, this.refuse)
    this.stages.push(stage)
    return { ok: true, stage }
  }

  // ── what is on the page ─────────────────────────────────────────────

  get host(): HTMLElement | null { return document.getElementById('hc-journal-scene-host') }
  get header(): HTMLElement | null { return document.querySelector<HTMLElement>('.hc-journal-scene-header') }
  get box(): HTMLTextAreaElement | null { return document.querySelector<HTMLTextAreaElement>('.hc-journal-scene-writing') }
  get panel(): HTMLElement | null { return document.querySelector<HTMLElement>('.hc-journal-scene-choices') }

  /** The choices offered, in order. */
  get choices(): HTMLButtonElement[] {
    return [...document.querySelectorAll<HTMLButtonElement>('.hc-journal-scene-choices button')]
  }

  choice(label: string): HTMLButtonElement {
    const found = this.choices.find(button => button.textContent === label)
    if (!found) throw new Error(`no choice "${label}" among ${this.choices.map(b => b.textContent).join(', ')}`)
    return found
  }

  /** Resize the surface and let every observer know. */
  resize(width: number, height: number): void {
    this.screen.viewport = { width, height }
    for (const observer of FakeResizeObserver.made) observer.fire()
  }

  /** A key pressed where the focus is (or on the window). */
  key(key: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    ;(document.activeElement ?? document.body).dispatchEvent(event)
    return event
  }

  /** A press somewhere on the page. */
  pointerDown(target: Element): void {
    const PointerEventOr = (globalThis as { PointerEvent?: typeof MouseEvent }).PointerEvent ?? MouseEvent
    target.dispatchEvent(new PointerEventOr('pointerdown', { bubbles: true, cancelable: true }))
  }
}
