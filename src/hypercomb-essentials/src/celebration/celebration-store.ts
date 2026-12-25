// celebration/celebration-store.ts
//
// A CELEBRATION AND ITS PAGES, AS TILES OF A HIVE.
//
// The celebration is the content of its own tile (its `celebration` slot, L1).
// Each page a keeper holds is a tile under it, holding the page's own bytes
// under the page's own signature: a page written here, one a visitor sent
// that was approved, and one another family host approved that was backed up
// are the same kind of tile, and the same page is the same signature on every
// host (I1). A tile is offered only when it is lit (T5, T8).
//
// Nothing here draws. Every function takes the hive it works on, so a spec
// hands in its own; left out, the live one stands in. None throws.

import { EffectBus, get, hypercomb, isSignature, SignatureService } from '@hypercomb/core'
import { replaceDecoration } from '../commands/decoration-manifest.js'
import { removeTilesAt } from '../commands/remove-tiles.js'
import { largeImage } from '../editor/arm-resource.js'
import { childNamesOfStrict, type PlacementHistory } from '../history/layer-placement.js'
import { LIGHTS_CHANGED } from '../pools/lights-contract.js'
import { litTiles } from '../pools/lit-tiles.js'
import { publishLitPools } from '../pools/pool-contributions.js'
import { isCellPublic, setCellPublic } from '../presentation/tiles/tile-public.js'
import {
  CELEBRATION_KIND, CELEBRATION_LIMITS, CELEBRATION_SLOT,
  makeCelebration, parseCelebrationSlot,
  type CelebrationDocument, type CelebrationPage,
} from './celebration-document.js'

const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'
const COMMITTER_KEY = '@diamondcoreprocessor.com/LayerCommitter'
const STORE_KEY = '@hypercomb.social/Store'
const DECORATIONS_KEY = '@diamondcoreprocessor.com/DecorationService'

type Layer = Record<string, unknown>

/** The hive, as far as a celebration needs it. */
export interface CelebrationHive {
  readonly history: {
    sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
    /** `stats.cold` set beside a null: the layer could not be read just now, which is not a tile with no layer. */
    currentLayerAt(locationSig: string, stats?: { cold?: boolean }): Promise<Layer | null>
    getLayerBySig?(sig: string): Promise<Layer | null>
  }
  readonly store: {
    getResource?(sig: string): Promise<Blob | null>
    putResource?(blob: Blob, options?: { emit?: boolean }): Promise<string>
  }
  readonly committer: {
    update(segments: readonly string[], layer: { name?: string; [slot: string]: unknown }): Promise<unknown>
    importTree(updates: readonly { segments: readonly string[]; layer: Layer }[], nameSlots?: unknown, opts?: { quiet?: boolean }): Promise<void>
  }
}

const live = <T>(key: string): T | undefined => {
  try { return get<T>(key) } catch { return undefined }
}

/** The live hive, when all three parts are there. */
export const liveCelebrationHive = (): CelebrationHive | null => {
  const history = live<CelebrationHive['history']>(HISTORY_KEY)
  const store = live<CelebrationHive['store']>(STORE_KEY)
  const committer = live<CelebrationHive['committer']>(COMMITTER_KEY)
  return history?.currentLayerAt && store?.putResource && committer?.importTree ? { history, store, committer } : null
}

const exact = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** A route as given, or null when it names no tile. Never mended: dropping a name would read or write another tile. */
const routeOf = (segments: readonly string[]): string[] | null =>
  Array.isArray(segments) && segments.length && segments.every(part => typeof part === 'string' && part.trim()) ? [...segments] : null

/** A route to READ: as `routeOf`, and the root too, which is the tile a published page opens on. */
const readRouteOf = (segments: readonly string[]): string[] | null =>
  Array.isArray(segments) && !segments.length ? [] : routeOf(segments)

async function layerAt(hive: CelebrationHive, route: readonly string[]): Promise<Layer | null> {
  const stats: { cold?: boolean } = {}
  const layer = await hive.history.currentLayerAt(await hive.history.sign({ explorerSegments: () => route }), stats)
  if (!layer && stats.cold) throw new Error('cold')
  return layer
}

/** What a slot names last. A REFERENCE: the committer wraps what it is handed, and the store follows that one hop. */
const newest = (layer: Layer | null): string | null => {
  const slot = layer?.[CELEBRATION_SLOT]
  if (!Array.isArray(slot)) return null
  for (let at = slot.length - 1; at >= 0; at--) if (isSignature(slot[at])) return slot[at] as string
  return null
}

async function bytesAt(hive: CelebrationHive, sig: string, limit: number): Promise<Uint8Array | null> {
  const blob = await hive.store.getResource?.(sig).catch(() => null) ?? null
  if (!blob || blob.size > limit) return null
  try { return new Uint8Array(await blob.arrayBuffer()) } catch { return null }
}

/** Keep bytes under the signature they must have. */
async function keep(hive: CelebrationHive, bytes: Uint8Array, sig: string, type = 'application/json'): Promise<boolean> {
  const written = await hive.store.putResource?.(new Blob([exact(bytes)], { type })).catch(() => '')
  return written === sig
}

/** What a tile holds. `unread`: it could not be asked, which is never a tile that holds nothing. */
export type CelebrationTile =
  | { readonly state: 'none' | 'unread'; readonly name: string }
  | { readonly state: 'celebration'; readonly name: string; readonly sig: string; readonly celebration: CelebrationDocument }
  | { readonly state: 'page'; readonly name: string; readonly sig: string; readonly bytes: Uint8Array; readonly page: CelebrationPage }

/** The celebration or the page on the tile at a route, read by what its bytes say they are. */
export async function readCelebrationTile(segments: readonly string[], hive: CelebrationHive | null = liveCelebrationHive()): Promise<CelebrationTile> {
  const route = readRouteOf(segments)
  const fallback = route?.[route.length - 1] ?? ''
  if (!route || !hive) return { state: 'unread', name: fallback }
  try {
    const layer = await layerAt(hive, route)
    const name = typeof layer?.['name'] === 'string' && layer['name'].trim() ? layer['name'] as string : fallback
    const reference = newest(layer)
    if (!reference) return { state: 'none', name }
    const bytes = await bytesAt(hive, reference, CELEBRATION_LIMITS.documentBytes)
    if (!bytes) return { state: 'unread', name }
    const read = await parseCelebrationSlot(bytes)
    if (!read.ok) return { state: 'none', name }
    return 'celebration' in read
      ? { state: 'celebration', name, sig: read.sig, celebration: read.celebration }
      : { state: 'page', name, sig: read.sig, bytes: read.bytes, page: read.page }
  } catch { return { state: 'unread', name: fallback } }
}

/** Bytes a document names, to be kept before it: a template, a look, a picture. */
export interface CelebrationAtom { readonly sig: string; readonly bytes: Uint8Array; readonly type?: string }

export type CelebrationSaved = { readonly ok: true; readonly sig: string; readonly changed: boolean } | { readonly ok: false; readonly why: 'refused' | 'hive' | 'store' | 'unlanded' }

// One save at a time, each reading the layer the one before it wrote.
let saving: Promise<unknown> = Promise.resolve()
const inTurn = <T>(act: () => Promise<T>): Promise<T> => {
  const next = saving.then(act, act)
  saving = next.catch(() => undefined)
  return next
}

/**
 * Save a celebration as the content of the tile at `segments`: what it names
 * first, then the document, then the layer that names it. One that is already
 * the tile's own commits nothing. The committer says nothing when it did not
 * write (a hive viewing its past), so the tile is read back.
 */
export function saveCelebration(
  segments: readonly string[], doc: CelebrationDocument, atoms: readonly CelebrationAtom[] = [],
  hive: CelebrationHive | null = liveCelebrationHive(),
): Promise<CelebrationSaved> {
  return inTurn(async (): Promise<CelebrationSaved> => {
    try {
      const route = routeOf(segments)
      const made = await makeCelebration(doc)
      if (!route || !made.ok) return { ok: false, why: 'refused' }
      if (!hive) return { ok: false, why: 'hive' }
      const before = await readCelebrationTile(route, hive)
      if (before.state === 'celebration' && before.sig === made.sig) return { ok: true, sig: made.sig, changed: false }
      for (const atom of atoms) if (!(await keep(hive, atom.bytes, atom.sig, atom.type))) return { ok: false, why: 'store' }
      if (!(await keep(hive, made.bytes, made.sig))) return { ok: false, why: 'store' }
      await hive.committer.update(route, { name: before.name || route[route.length - 1]!, [CELEBRATION_SLOT]: [made.sig] })
      const after = await readCelebrationTile(route, hive)
      if (after.state !== 'celebration' || after.sig !== made.sig) return { ok: false, why: 'unlanded' }
      // Saved whether or not the mark lands: the slot is what opens it.
      if (before.state !== 'celebration') await mark(route).catch(() => undefined)
      return { ok: true, sig: made.sig, changed: true }
    } catch { return { ok: false, why: 'store' } }
  })
}

const mark = (route: readonly string[]): Promise<unknown> =>
  replaceDecoration({ kind: CELEBRATION_KIND, appliesTo: route, segments: route, payload: {}, mark: 'persistent' })

// ── pages ───────────────────────────────────────────────────────────────────

/** One page a keeper holds as a tile. */
export interface PageTile {
  readonly segments: readonly string[]
  readonly sig: string
  readonly bytes: Uint8Array
  readonly page: CelebrationPage
  readonly lit: boolean
}

const placeOf = (route: readonly string[]): { location: string; label: string } =>
  ({ location: `/${route.slice(0, -1).join('/')}`, label: route[route.length - 1] ?? '' })

/** Whether the tile at a route is lit: marked on its own, or covered by a lit branch. */
export const pageLit = (route: readonly string[]): boolean => {
  const { location, label } = placeOf(route)
  try { return !!label && isCellPublic(location, label) } catch { return false }
}

/**
 * The page tiles under a celebration's tile that belong to it. `unread`: a
 * tile under it could not be read, so the list may be short.
 */
export async function celebrationPageTiles(
  segments: readonly string[], id: string, hive: CelebrationHive | null = liveCelebrationHive(),
): Promise<{ readonly pages: readonly PageTile[]; readonly unread: boolean }> {
  const route = routeOf(segments)
  if (!route || !hive) return { pages: [], unread: true }
  try {
    const listed = await childNamesOfStrict(hive.history as unknown as PlacementHistory, await layerAt(hive, route) as never)
    const pages: PageTile[] = []
    let unread = listed.coldMiss
    for (const name of listed.names) {
      const at = [...route, name]
      const tile = await readCelebrationTile(at, hive)
      if (tile.state === 'unread') unread = true
      if (tile.state === 'page' && tile.page.of === id) pages.push({ segments: at, sig: tile.sig, bytes: tile.bytes, page: tile.page, lit: pageLit(at) })
    }
    return { pages: pages.sort((a, b) => b.page.when - a.page.when), unread }
  } catch { return { pages: [], unread: true } }
}

/** What a page's tile is called: what it is, its day, and the start of its own signature. The same page is the same name. */
export function pageTileName(page: Pick<CelebrationPage, 'meaning' | 'when'>, sig: string): string {
  const day = new Date(page.when * 1000).toISOString().slice(0, 10)
  return `${page.meaning.split(':')[1]}-${day}-${sig.slice(0, 6)}`
}

export type PageKept =
  | { readonly ok: true; readonly segments: readonly string[]; /** It was here already. */ readonly again: boolean }
  | { readonly ok: false; readonly why: 'hive' | 'store' | 'taken' | 'unlanded' }

/** Says the tile is on its page, as a create says it, then one pass of the processor (the only one that synchronizes). */
const announce = (place: readonly string[], name: string): void => {
  EffectBus.emit('cell:added', { cell: name, segments: [...place], viaUpdate: true })
  EffectBus.emitTransient('cell:committed', { cell: name, segments: [...place] })
  void new hypercomb().act()
}

/**
 * Keep a page as a tile under its celebration: what it names first (its
 * pictures), then its own bytes, then the tile. A page already there is found
 * again by its name, which comes from its signature.
 */
export async function keepPageTile(
  celebration: readonly string[], page: { readonly sig: string; readonly bytes: Uint8Array; readonly page: CelebrationPage },
  options: { readonly atoms?: readonly CelebrationAtom[]; readonly title?: string; readonly locale?: string; readonly quiet?: boolean } = {},
  hive: CelebrationHive | null = liveCelebrationHive(),
): Promise<PageKept> {
  const place = routeOf(celebration)
  if (!place || !hive) return { ok: false, why: 'hive' }
  try {
    const name = pageTileName(page.page, page.sig)
    const route = [...place, name]
    const there = await readCelebrationTile(route, hive)
    if (there.state === 'page' && there.sig === page.sig) return { ok: true, segments: route, again: true }
    if (there.state !== 'none') return { ok: false, why: there.state === 'unread' ? 'unlanded' : 'taken' }
    for (const atom of options.atoms ?? []) if (!(await keep(hive, atom.bytes, atom.sig, atom.type))) return { ok: false, why: 'store' }
    if (!(await keep(hive, page.bytes, page.sig))) return { ok: false, why: 'store' }
    await hive.committer.importTree([{ segments: route, layer: { name, [CELEBRATION_SLOT]: [page.sig] } }], undefined, { quiet: true })
    const landed = await readCelebrationTile(route, hive)
    if (landed.state !== 'page' || landed.sig !== page.sig) return { ok: false, why: 'unlanded' }
    // The page stands; its title follows, and may fail without undoing it.
    if (options.title) {
      try { await live<{ setTitle?(segments: readonly string[], text: string, locale?: string): Promise<unknown> }>(DECORATIONS_KEY)?.setTitle?.(route, options.title, options.locale ?? 'en') } catch { /* kept without its title */ }
    }
    if (!options.quiet) { try { announce(place, name) } catch { /* the view catches up on its next pass */ } }
    return { ok: true, segments: route, again: false }
  } catch { return { ok: false, why: 'unlanded' } }
}

/**
 * Keep a page in place of the one a tile holds: the same tile, saying
 * something else. A page changed is another page (another signature); its
 * tile, and so its place among the rest and its light, stay.
 */
export async function changePageTile(
  route: readonly string[], page: { readonly sig: string; readonly bytes: Uint8Array; readonly page: CelebrationPage },
  options: { readonly atoms?: readonly CelebrationAtom[]; readonly title?: string; readonly locale?: string } = {},
  hive: CelebrationHive | null = liveCelebrationHive(),
): Promise<PageKept> {
  const at = routeOf(route)
  if (!at || !hive) return { ok: false, why: 'hive' }
  try {
    const there = await readCelebrationTile(at, hive)
    if (there.state === 'page' && there.sig === page.sig) return { ok: true, segments: at, again: true }
    if (there.state !== 'page') return { ok: false, why: there.state === 'unread' ? 'unlanded' : 'taken' }
    for (const atom of options.atoms ?? []) if (!(await keep(hive, atom.bytes, atom.sig, atom.type))) return { ok: false, why: 'store' }
    if (!(await keep(hive, page.bytes, page.sig))) return { ok: false, why: 'store' }
    await hive.committer.update(at, { name: there.name || at[at.length - 1]!, [CELEBRATION_SLOT]: [page.sig] })
    const landed = await readCelebrationTile(at, hive)
    if (landed.state !== 'page' || landed.sig !== page.sig) return { ok: false, why: 'unlanded' }
    if (options.title) {
      try { await live<{ setTitle?(segments: readonly string[], text: string, locale?: string): Promise<unknown> }>(DECORATIONS_KEY)?.setTitle?.(at, options.title, options.locale ?? 'en') } catch { /* kept without its title */ }
    }
    return { ok: true, segments: at, again: false }
  } catch { return { ok: false, why: 'unlanded' } }
}

/** A page's tile taken off: where it was, and its own layer by signature, which puts it back. */
export interface PageGone { readonly route: readonly string[]; readonly layer: string }

/** Take a page's tile off its celebration. Null where it stayed. Nothing is deleted: its layer is still in the hive's history. */
export async function removePageTile(route: readonly string[], hive: CelebrationHive | null = liveCelebrationHive()): Promise<PageGone | null> {
  const at = routeOf(route)
  if (!at || at.length < 2 || !hive) return null
  try {
    const home = at.slice(0, -1), name = at[at.length - 1]!
    const parent = await layerAt(hive, home)
    let layer = ''
    for (const sig of Array.isArray(parent?.['children']) ? parent['children'] as unknown[] : []) {
      if ((await hive.history.getLayerBySig?.(String(sig)))?.['name'] === name) { layer = String(sig); break }
    }
    if (!layer || !(await removeTilesAt(home, [name], { quiet: true }))) return null
    void new hypercomb().act()
    return { route: at, layer }
  } catch { return null }
}

/** Put a page's tile back where it was taken from. */
export async function restorePageTile(gone: PageGone): Promise<boolean> {
  try {
    const committer = live<{ commitChildrenDeltas?(segments: readonly string[], deltas: { appends: string[] }): Promise<unknown> }>(COMMITTER_KEY)
    const home = gone.route.slice(0, -1)
    if (!committer?.commitChildrenDeltas || !(await committer.commitChildrenDeltas(home, { appends: [gone.layer] }))) return false
    announce(home, gone.route[gone.route.length - 1]!)
    return true
  } catch { return false }
}

// ── the light, and Publish ──────────────────────────────────────────────────

const MARK_WAIT_MS = 4_000
const MARK_LOOK_MS = 120
const pause = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms))

/** Wait until the marks a Publish reads say the tile is lit as asked: the cache says so at once, its record behind it. */
async function marked(route: readonly string[], on: boolean): Promise<boolean> {
  if (!live<{ openPool?: unknown }>(STORE_KEY)?.openPool) return true
  const until = Date.now() + MARK_WAIT_MS
  const key = route.join('\u0000').toLowerCase()
  for (;;) {
    const covered = (await litTiles()).some(tile => {
      const mark = tile.segments.join('\u0000').toLowerCase()
      return tile.branch ? key === mark || key.startsWith(`${mark}\u0000`) : key === mark
    })
    if (covered === on) return true
    if (Date.now() >= until) return false
    await pause(MARK_LOOK_MS)
  }
}

/** Light a tile or put its light out. False where it did not change (a lit branch above it holds it lit). */
export async function lightPage(route: readonly string[], on: boolean): Promise<boolean> {
  const { location, label } = placeOf(route)
  if (!label) return false
  try {
    const put = (lit: boolean): void => {
      setCellPublic(location, label, lit)
      EffectBus.emit(LIGHTS_CHANGED, { cell: label, location, public: lit })
    }
    const was = isCellPublic(location, label)
    if (was !== on) {
      put(on)
      if (isCellPublic(location, label) !== on) return false
    }
    if (await marked(route, on)) return true
    if (was !== on) put(was)
    return false
  } catch { return false }
}

export type PagesPublished = { readonly ok: true; readonly host: string } | { readonly ok: false; readonly reason: string }

/** Leave what the lit tiles carry in the keeper's pools at their own domain: every pool, as Publish does. */
export async function publishPages(): Promise<PagesPublished> {
  try {
    const done = await publishLitPools()
    return done.ok ? { ok: true, host: done.host } : { ok: false, reason: done.reason ?? '' }
  } catch { return { ok: false, reason: '' } }
}

/**
 * Light page tiles and publish: the pages are live on the keeper's own host.
 * Where the publish did not go, the lights this call lit are put back out, so
 * nothing says it is shared that is not.
 */
export async function sharePages(routes: readonly (readonly string[])[]): Promise<PagesPublished> {
  const lit: (readonly string[])[] = []
  for (const route of routes) {
    if (pageLit(route)) continue
    if (!(await lightPage(route, true))) {
      for (const done of lit) await lightPage(done, false)
      return { ok: false, reason: '' }
    }
    lit.push(route)
  }
  const published = await publishPages()
  if (!published.ok) for (const done of lit) await lightPage(done, false)
  return published
}

/** Put a page's light out and publish: it is no longer offered from this host. Its tile stays. */
export async function unsharePage(route: readonly string[]): Promise<PagesPublished> {
  if (pageLit(route) && !(await lightPage(route, false))) return { ok: false, reason: '' }
  const published = await publishPages()
  if (!published.ok) await lightPage(route, true)
  return published
}

// ── pictures ────────────────────────────────────────────────────────────────

/** Keep a picture, re-encoded as the hive keeps any large one. Null where it could not be kept. */
export async function keepPicture(file: Blob, hive: CelebrationHive | null = liveCelebrationHive()): Promise<string | null> {
  try {
    if (!hive?.store.putResource) return null
    const { blob } = await largeImage(file).catch(() => ({ blob: file, ratio: 1 }))
    const sig = await hive.store.putResource(blob)
    return isSignature(sig) ? sig : null
  } catch { return null }
}

/** The bytes this hive holds under a signature: a picture, a template, a look. */
export async function heldBlob(sig: string, hive: CelebrationHive | null = liveCelebrationHive()): Promise<Blob | null> {
  try { return isSignature(sig) ? await hive?.store.getResource?.(sig) ?? null : null } catch { return null }
}

/** The signature bytes have. */
export const signatureOf = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))
