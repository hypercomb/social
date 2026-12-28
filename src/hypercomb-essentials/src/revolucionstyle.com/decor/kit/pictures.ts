// revolucionstyle.com/decor/kit/pictures.ts
//
// A PICTURE OF THE SMOKE, HELD AND SHOWN BY SIGNATURE (W2-16).
//
// An entry never holds a picture's bytes. It holds the picture's SIGNATURE
// (CT3, journal/entry/journal-document.ts `photos`), the bytes are a resource
// of their own, and whoever shows the picture asks for it by that signature.
// Nothing here is new machinery: it is the shell's own two picture paths,
// pointed at the journal.
//
//   HOLD   `holdPicture(store, blob)`: what the scene (never an artifact) does
//          with a picture someone dropped on the sheet. The bytes are checked
//          to be a picture by what they ARE (their first bytes, never the
//          file's name or the type it claims), drawn once more so nothing
//          rides along that the picture does not show, and kept with
//          `putResource`. Answers the signature an entry's `photos` holds.
//
//   SHOW   in the room: `pictureTexture(context, sig)` asks the scene that
//          hosts the artifact (`DecorScene.resource`, kit/scene.ts) and
//          answers a texture fitted to the tier's budget. An artifact never
//          reaches a store. `PictureSlot` is the same for a thing that shows
//          one picture at a time and is told another: a late answer for a
//          picture no longer wanted is let go, never shown.
//          on a page: `hivePictureUrls()` is the shell's `PictureUrls`
//          (presentation/tiles/picture-urls.ts) over the hive's store, for a
//          DOM surface (the wall's rows, the flat journal): one object URL
//          per picture, every one revoked together.
//
// EITHER SHAPE IS READ. A signature may name the bytes, or a content hop
// (presentation/tiles/artifact-content.ts: a meta envelope naming the bytes).
// Every reader here follows the hop, so both show the same picture.
//
// WHICH SHAPE IS HELD. The bytes' own signature. The entry's closure is
// worked out by `journalSignatures` and the offer carries each photo as it is
// named (journal/offer/journal-offer.ts): an envelope there would travel
// without the bytes behind it, and a reader would hold a picture of nothing.
//
// WHY IT IS DRAWN AGAIN. A photograph from a phone carries more than the
// picture: where it was taken, when, on what. A smoke is shared with a room
// and posted to a wall; the place someone smokes is not. Drawing the decoded
// picture onto a canvas and keeping only that keeps only what is seen. It
// also turns the picture the way the camera said it stood, and brings it to
// a size a wall needs (`PICTURE_HELD_EDGE`). Where a picture cannot be drawn
// again it is not held: nothing is kept that was not looked at.
//
// HOW IT IS KEPT is the shell's own rule for a large picture (owner decision
// D3, editor/arm-resource.ts `largeImage`): WebP at 0.9 first; an engine that
// cannot write WebP (Safari answers PNG) keeps a JPEG, and a PNG only where
// the picture really lets something show through. Stricter than the shell in
// one way: a picture this engine cannot draw again is refused, never kept as
// it came, because what came may carry where it was taken.
//
// HOW LARGE it may be once kept is what the mesh carries
// (sharing/visual-hosts.ts `MESH_ANSWER_MAX_BYTES`): a photo no host or peer
// will serve would reach every reader of a posted entry as nothing.

import { fetchThroughContentHop, type MintStore } from '../../../presentation/tiles/artifact-content.js'
import { PictureUrls, type PictureStore } from '../../../presentation/tiles/picture-urls.js'
import { decodePicture } from '../../../editor/hex-capture.js'
import { MESH_ANSWER_MAX_BYTES } from '../../../sharing/visual-hosts.js'
import { blankCanvas, canvasTexture } from './canvas-texture.js'
import type { DecorContext, DecorTier } from './decor.js'
import type { Texture } from 'pixi.js'

// ── what a picture is ─────────────────────────────────────────────────

/** The kinds of picture held and shown: what every browser draws. */
export const PICTURE_KINDS = Object.freeze(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'] as const)
export type PictureKind = typeof PICTURE_KINDS[number]

/** The most bytes a dropped picture may have before it is drawn again. */
export const PICTURE_DROPPED_BYTES = 32 * 1024 * 1024
/** The most bytes a held picture may have, once drawn again: the largest atom
 *  the mesh carries (8 MiB), so every photo an entry names can travel with it. */
export const PICTURE_HELD_BYTES = MESH_ANSWER_MAX_BYTES
/** The long edge of a held picture: enough for the whole screen and the wall. */
export const PICTURE_HELD_EDGE = 2048
/** The most pixels a picture may decode to before it is refused. */
export const PICTURE_MAX_PIXELS = 64 * 1024 * 1024

/**
 * The long edge of a picture worn as a texture, by tier. At the top tier a
 * picture is 1024 on its long edge: 4 MB, 5.3 MB with its smaller copies,
 * inside an artifact's 8 MB (CT10) with room for the frame around it.
 */
export const PICTURE_EDGE: Readonly<Record<DecorTier, number>> = Object.freeze({ low: 512, mid: 768, high: 1024 })

const SIGNATURE = /^[0-9a-f]{64}$/

const startsWith = (bytes: Uint8Array, at: number, expected: readonly number[]): boolean =>
  bytes.length >= at + expected.length && expected.every((byte, i) => bytes[at + i] === byte)
const ascii = (text: string): number[] => [...text].map(c => c.charCodeAt(0))

/**
 * What kind of picture these bytes are, read from the bytes themselves; null
 * for anything that is not one of `PICTURE_KINDS` (an envelope, words, a
 * picture no browser draws). Twelve bytes are enough.
 */
export function pictureKindOf(bytes: Uint8Array): PictureKind | null {
  if (startsWith(bytes, 0, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (startsWith(bytes, 0, ascii('GIF87a')) || startsWith(bytes, 0, ascii('GIF89a'))) return 'image/gif'
  if (startsWith(bytes, 0, ascii('RIFF')) && startsWith(bytes, 8, ascii('WEBP'))) return 'image/webp'
  if (startsWith(bytes, 4, ascii('ftyp')) && (startsWith(bytes, 8, ascii('avif')) || startsWith(bytes, 8, ascii('avis')))) return 'image/avif'
  return null
}

/** The kind of picture a blob holds, by its first bytes. */
export async function pictureKindOfBlob(blob: Blob): Promise<PictureKind | null> {
  try { return pictureKindOf(new Uint8Array(await blob.slice(0, 16).arrayBuffer())) } catch { return null }
}

/** The size a picture is drawn at so its long edge is at most `maxEdge`.
 *  Never larger than it is, never smaller than one pixel. */
export function fitPicture(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const w = Math.max(1, Math.floor(width)), h = Math.max(1, Math.floor(height))
  const edge = Math.max(1, Math.floor(maxEdge))
  const scale = Math.min(1, edge / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}

/** What a texture of this size costs, with its smaller copies, in bytes:
 *  what the harness counts (scripts/journal-harness/measures.ts). */
export const pictureTextureBytes = (width: number, height: number): number => (width * height * 4 * 4) / 3

// ── drawing ───────────────────────────────────────────────────────────

/** Decode a picture turned the way the camera said it stood. Where the bitmap
 *  decoder refuses it, the shell's own decode (editor/hex-capture.ts
 *  `decodePicture`, an <img> decode on engines that need one; an <img>
 *  turns the picture as the camera said by itself). */
const decodeTurned = async (blob: Blob): Promise<ImageBitmap> => {
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }) } catch { return await decodePicture(blob) }
}

/**
 * Decode a picture and draw it on a canvas no larger than `maxEdge` on its
 * long edge, turned the way the camera said it stood. Null when it does not
 * decode, or decodes to more than `PICTURE_MAX_PIXELS`.
 */
export async function drawPicture(blob: Blob, maxEdge: number): Promise<HTMLCanvasElement | null> {
  if (typeof createImageBitmap !== 'function') return null
  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await decodeTurned(blob)
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > PICTURE_MAX_PIXELS) return null
    const size = fitPicture(bitmap.width, bitmap.height, maxEdge)
    const made = blankCanvas(size.width, size.height)
    if (!made.ctx) return null
    made.ctx.imageSmoothingEnabled = true
    made.ctx.imageSmoothingQuality = 'high'
    made.ctx.drawImage(bitmap, 0, 0, size.width, size.height)
    return made.canvas
  } catch {
    return null
  } finally {
    try { bitmap?.close() } catch { /* gone */ }
  }
}

/** The kinds a picture is kept as once drawn again, the first first. */
export const HELD_KINDS = Object.freeze(['image/webp', 'image/jpeg', 'image/png'] as const)
export type HeldKind = typeof HELD_KINDS[number]
/** The quality a held picture is written at: the shell's (D3). */
export const PICTURE_HELD_QUALITY = 0.9

const isHeldKind = (kind: PictureKind | null): kind is HeldKind =>
  kind !== null && (HELD_KINDS as readonly string[]).includes(kind)

/** Whether any pixel on the canvas lets something show through. Where the
 *  canvas cannot be read, it is taken to: a PNG keeps either way. */
export function seesThrough(canvas: HTMLCanvasElement): boolean {
  try {
    const ctx = canvas.getContext('2d')
    if (!ctx || typeof ctx.getImageData !== 'function') return true
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
    return false
  } catch {
    return true
  }
}

/** The kind kept where the engine cannot write WebP: a photograph as a JPEG,
 *  and a PNG only for a picture that really lets something show through. */
export const fallbackKindFor = (kind: PictureKind, canvas: HTMLCanvasElement): 'image/jpeg' | 'image/png' =>
  kind === 'image/jpeg' || !seesThrough(canvas) ? 'image/jpeg' : 'image/png'

const encodeCanvas = (canvas: HTMLCanvasElement, type: HeldKind): Promise<Blob | null> =>
  new Promise<Blob | null>(resolve => {
    try { canvas.toBlob(made => resolve(made), type, PICTURE_HELD_QUALITY) } catch { resolve(null) }
  })

/** Draw a picture again at `PICTURE_HELD_EDGE` (or the smaller `edge` asked
 *  for) and answer only what is seen: WebP where the engine writes it, else
 *  `fallbackKindFor`. Null where it cannot be drawn. */
export async function redrawPicture(blob: Blob, kind: PictureKind, edge: number = PICTURE_HELD_EDGE): Promise<Blob | null> {
  const canvas = await drawPicture(blob, Math.max(1, Math.min(PICTURE_HELD_EDGE, edge)))
  if (!canvas) return null
  const webp = await encodeCanvas(canvas, 'image/webp')
  if (webp && webp.size > 0 && webp.type === 'image/webp') return webp
  return await encodeCanvas(canvas, fallbackKindFor(kind, canvas))
}

// ── hold ──────────────────────────────────────────────────────────────

/** Why a picture was not held. The caller says it in words; these are not words. */
export type PictureRefusal = 'notPicture' | 'tooLarge' | 'unreadable' | 'noStore'

export type HeldPicture =
  | { readonly ok: true; readonly sig: string; readonly kind: HeldKind; readonly bytes: number }
  | { readonly ok: false; readonly refusal: PictureRefusal }

export interface HoldOptions {
  /** How it is drawn again. Left out, `redrawPicture`. */
  readonly redraw?: (blob: Blob, kind: PictureKind) => Promise<Blob | null>
  /** The longest edge it is kept at, where that is less than `PICTURE_HELD_EDGE` (a band's picture). */
  readonly edge?: number
}

/**
 * Keep a dropped picture and answer the signature an entry names it by.
 * Refused, and nothing kept, when it is not a picture, is too large, cannot
 * be drawn again or there is no store. Never throws.
 */
export async function holdPicture(store: MintStore | null | undefined, blob: Blob, options: HoldOptions = {}): Promise<HeldPicture> {
  const refuse = (refusal: PictureRefusal): HeldPicture => ({ ok: false, refusal })
  if (!store?.putResource) return refuse('noStore')
  if (!blob || blob.size === 0) return refuse('notPicture')
  if (blob.size > PICTURE_DROPPED_BYTES) return refuse('tooLarge')
  const kind = await pictureKindOfBlob(blob)
  if (!kind) return refuse('notPicture')
  let drawn: Blob | null = null
  try { drawn = await (options.redraw ? options.redraw(blob, kind) : redrawPicture(blob, kind, options.edge)) } catch { drawn = null }
  if (!drawn || drawn.size === 0) return refuse('unreadable')
  const heldKind = await pictureKindOfBlob(drawn)
  if (!isHeldKind(heldKind)) return refuse('unreadable')
  if (drawn.size > PICTURE_HELD_BYTES) return refuse('tooLarge')
  let sig = ''
  try { sig = String(await store.putResource(drawn)).toLowerCase() } catch { return refuse('unreadable') }
  if (!SIGNATURE.test(sig)) return refuse('unreadable')
  return { ok: true, sig, kind: heldKind, bytes: drawn.size }
}

// ── show, in the room ─────────────────────────────────────────────────

/** A picture as a thing in the room wears it. The texture is the caller's to
 *  keep and give back (dispose.ts `Owned.texture`). */
export interface ShownPicture {
  readonly sig: string
  readonly texture: Texture
  readonly width: number
  readonly height: number
  /** Width over height. */
  readonly aspect: number
}

export interface ShowOptions {
  /** The long edge of the texture. Left out, the tier's (`PICTURE_EDGE`). */
  readonly maxEdge?: number
  /** How it is decoded and drawn. Left out, `drawPicture`. */
  readonly draw?: (blob: Blob, maxEdge: number) => Promise<HTMLCanvasElement | null>
}

/** The long edge a picture is worn at now: the one given, else the scene's
 *  tier's (`PICTURE_EDGE`), else the top tier's. */
export const pictureEdgeFor = (context: Pick<DecorContext, 'scene'>, options: Pick<ShowOptions, 'maxEdge'> = {}): number =>
  options.maxEdge ?? PICTURE_EDGE[context.scene?.tier ?? 'high'] ?? PICTURE_EDGE.high

/** The bytes behind a picture's signature, asked of the scene, through a
 *  content hop where the signature names one. Null where nothing hosts the
 *  artifact, the hive does not hold it, or it is not a picture. */
export async function pictureBlob(context: Pick<DecorContext, 'scene'>, sig: string): Promise<Blob | null> {
  const scene = context.scene
  if (!scene || typeof sig !== 'string' || !SIGNATURE.test(sig)) return null
  const blob = await fetchThroughContentHop(sig, signature => scene.resource(signature).catch(() => null)).catch(() => null)
  if (!blob || blob.size === 0) return null
  return (await pictureKindOfBlob(blob)) ? blob : null
}

/**
 * The picture a signature names, as a texture no larger than the tier allows.
 * Null where there is nothing to show: the artifact shows its plain version.
 * Never throws.
 */
export async function pictureTexture(context: DecorContext, sig: string, options: ShowOptions = {}): Promise<ShownPicture | null> {
  const blob = await pictureBlob(context, sig)
  if (!blob) return null
  const maxEdge = pictureEdgeFor(context, options)
  let canvas: HTMLCanvasElement | null = null
  try { canvas = await (options.draw ?? drawPicture)(blob, maxEdge) } catch { canvas = null }
  if (!canvas || !canvas.width || !canvas.height) return null
  try {
    const texture = canvasTexture(context, canvas, { repeat: false })
    return Object.freeze({ sig: sig.toLowerCase(), texture, width: canvas.width, height: canvas.height, aspect: canvas.width / canvas.height })
  } catch {
    return null
  }
}

/**
 * ONE PICTURE AT A TIME. A frame is told a picture, then perhaps another
 * before the first arrives. The slot shows only the picture last asked for:
 * an answer for one no longer wanted is given back unseen. Whatever was
 * shown before is given back after the next is handed over, so a frame is
 * never left wearing a texture already gone.
 *
 * WHAT IS SKIPPED is only a picture already shown, or already being asked
 * for, AT THE EDGE IT WOULD BE WORN AT NOW (`sig@edge`). A picture the hive
 * did not hold yet is asked for again when told again ("the content when it
 * comes", kit/scene.ts `resource`), and a tier change asks again at the new
 * tier's edge and gives the old texture back. `refresh()` is that ask, for a
 * `scene.watch` listener.
 */
export class PictureSlot {
  readonly #context: DecorContext
  readonly #onShown: (shown: ShownPicture | null) => void
  readonly #options: ShowOptions
  /** The signature last asked for. */
  #wanted = ''
  /** `sig@edge` of the ask in flight, or ''. */
  #asking = ''
  /** `sig@edge` of what is shown, or ''. */
  #shownKey = ''
  #shown: ShownPicture | null = null
  #released = false

  constructor(context: DecorContext, onShown: (shown: ShownPicture | null) => void, options: ShowOptions = {}) {
    this.#context = context
    this.#onShown = onShown
    this.#options = options
  }

  /** What is shown now, or null. */
  get shown(): ShownPicture | null { return this.#shown }

  /** Show the picture this signature names; empty, or not a signature, shows none. */
  async set(sig: string): Promise<void> {
    const wanted = typeof sig === 'string' && SIGNATURE.test(sig.toLowerCase()) ? sig.toLowerCase() : ''
    if (this.#released) return
    if (!wanted) {
      const had = this.#wanted !== '' || this.#shown !== null
      this.#wanted = ''
      this.#asking = ''
      this.#shownKey = ''
      if (had) this.#swap(null)
      return
    }
    const maxEdge = pictureEdgeFor(this.#context, this.#options)
    const key = `${wanted}@${maxEdge}`
    this.#wanted = wanted
    if (key === this.#asking) return
    if (this.#shown !== null && key === this.#shownKey) {
      // Already worn: whatever else was being asked for is no longer wanted,
      // so its late answer must be given back unseen, never shown over this.
      this.#asking = ''
      return
    }
    this.#asking = key
    const shown = await pictureTexture(this.#context, wanted, { ...this.#options, maxEdge })
    if (this.#released || this.#asking !== key) { giveBack(shown); return }
    this.#asking = ''
    this.#shownKey = shown ? key : ''
    this.#swap(shown)
  }

  /** Ask again for the picture last asked for: where it was not held yet, or
   *  the tier changed. Nothing is asked where it is already shown at the
   *  edge it would be worn at now. */
  refresh(): Promise<void> {
    return this.#wanted ? this.set(this.#wanted) : Promise.resolve()
  }

  /** Give back what is shown, and show nothing more. */
  release(): void {
    if (this.#released) return
    this.#released = true
    this.#wanted = ''
    this.#asking = ''
    this.#shownKey = ''
    giveBack(this.#shown)
    this.#shown = null
  }

  #swap(next: ShownPicture | null): void {
    const before = this.#shown
    this.#shown = next
    try { this.#onShown(next) } finally { if (before !== next) giveBack(before) }
  }
}

const giveBack = (shown: ShownPicture | null): void => {
  try { shown?.texture.destroy(true) } catch { /* gone */ }
}

// ── show, on a page ───────────────────────────────────────────────────

/**
 * The shell's picture URLs over the hive's store, for a page that shows
 * pictures in the DOM. `full` asks for the picture itself, else its small
 * copy where one is kept. Dispose it when the page comes down.
 */
export function hivePictureUrls(): PictureUrls {
  return new PictureUrls(() => (globalThis as { ioc?: { get<T>(key: string): T | undefined } }).ioc?.get<PictureStore>('@hypercomb.social/Store'))
}

export { PictureUrls, type PictureStore }
