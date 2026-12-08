// presentation/tiles/picture-urls.ts
//
// A PICTURE'S BYTES, AS AN OBJECT URL — for a view that paints tile pictures
// onto its own surfaces (the cubes' faces).
//
// One read per picture signature, shared by every surface that shows it, and
// every URL revoked together when the view comes down. `full` asks for the
// picture's own bytes (the hex capture, with the framing the participant gave
// it baked in); without it the 96px thumbnail is taken first and one is asked
// for on a miss, the way the tree's icons do.
//
// A picture signature can be a META ENVELOPE (a Life Primitive incidence)
// whose bytes are JSON naming the resource: handed to a texture as-is it
// decodes to nothing, so the envelope is followed to the bytes it names.

import { EffectBus, isMetaEnvelope, metaPayloadOf } from '@hypercomb/core'
import { readThumbnail, type ThumbnailStore } from './thumbnails.js'
import { resolveLocalResourceReference } from './local-resource-reference.js'

export type PictureStore = ThumbnailStore & {
  getResource(sig: string): Promise<Blob | null>
  getResourceLocal?(sig: string): Promise<Blob | null>
}

const SIG_RE = /^[0-9a-f]{64}$/

export class PictureUrls {
  readonly #store: () => PictureStore | undefined
  /** image sig → object URL (null: unreadable), and the reads in flight. */
  #urls = new Map<string, string | null>()
  #reads = new Map<string, Promise<string | null>>()
  #disposed = false

  constructor(store: () => PictureStore | undefined) {
    this.#store = store
  }

  urlFor(imageSig: string, full: boolean): Promise<string | null> {
    if (this.#disposed) return Promise.resolve(null)
    const known = this.#urls.get(imageSig)
    if (known !== undefined) return Promise.resolve(known)
    const inflight = this.#reads.get(imageSig)
    if (inflight) return inflight
    const read = (async (): Promise<string | null> => {
      const store = this.#store()
      if (!store) return null
      let blob: Blob | null = null
      if (!full) blob = await readThumbnail(store, imageSig)
      if (!blob) {
        blob = await this.#bytesOf(store, imageSig)
        if (blob && blob.size > 0 && !full) {
          try { EffectBus.emit('thumbnail:wanted', { sig: imageSig }) } catch { /* non-fatal */ }
        }
      }
      if (!blob && full) blob = await readThumbnail(store, imageSig)
      if (!blob || blob.size === 0) return null
      return URL.createObjectURL(blob)
    })().then(url => {
      this.#reads.delete(imageSig)
      if (this.#disposed) { if (url) URL.revokeObjectURL(url); return null }
      this.#urls.set(imageSig, url)
      return url
    }, () => { this.#reads.delete(imageSig); return null })
    this.#reads.set(imageSig, read)
    return read
  }

  dispose(): void {
    this.#disposed = true
    for (const url of this.#urls.values()) if (url) { try { URL.revokeObjectURL(url) } catch { /* gone */ } }
    this.#urls.clear()
    this.#reads.clear()
  }

  /** Local first, through the same resolver the grid uses; then the store,
   *  following any envelope it returns. */
  async #bytesOf(store: PictureStore, sig: string): Promise<Blob | null> {
    if (store.getResourceLocal) {
      const local = await resolveLocalResourceReference(
        store as PictureStore & { getResourceLocal(sig: string): Promise<Blob | null> }, sig,
      ).catch(() => null)
      if (local && local.size > 0) return local
    }
    let current = sig
    const seen = new Set<string>()
    for (let depth = 0; depth < 4; depth++) {
      if (seen.has(current)) return null
      seen.add(current)
      const blob = await store.getResource(current).catch(() => null)
      if (!blob || blob.size === 0 || blob.size > 64 * 1024) return blob
      try {
        const parsed = JSON.parse(await blob.text()) as unknown
        if (!isMetaEnvelope(parsed)) return blob
        const payload = metaPayloadOf(parsed)
        if (!payload || payload.kind !== 'resource' || !SIG_RE.test(String(payload.sig))) return null
        current = String(payload.sig)
      } catch {
        return blob
      }
    }
    return null
  }
}
