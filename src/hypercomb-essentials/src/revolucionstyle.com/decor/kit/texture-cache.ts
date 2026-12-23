// revolucionstyle.com/decor/kit/texture-cache.ts
//
// A PICTURE PAINTED ONCE, KEPT BY THE SIGNATURE OF WHAT WAS PAINTED.
//
// Every surface of an artifact is painted at the moment it is made
// (canvas-texture.ts): a leaf, a band, a sheet's fibre, a seal's face. The
// same painting is asked for again and again: by a second seal with the same
// face, by the second cast a still is taken of (stage `debug.frame`), by the
// room made again when the journal is entered again, by a context got back.
// Each of those painted it from nothing. The cache paints it once.
//
// KEYED BY THE SOURCE, NEVER BY NAME. A painting is asked for by its SOURCE:
// a typed record of everything its pixels depend on (which painter, its
// version, the colours of the look it paints in, the seed, the words, the
// size), or the signature of content it shows (a picture's resource
// signature). The key is the SHA-256 of that source in canonical form, the
// same signature `SignatureService.sign` gives the same bytes, together with
// the size and how the texture is sampled. So the same painting is one
// texture wherever it is asked for, and a changed painting is a new
// signature: nothing is updated, nothing is invalidated, an old key is never
// asked for again and ages out. A name (the artifact's word, the tile's) is
// never part of a key: two artifacts that paint the same thing share it, and
// one word that paints two things keeps two.
//
// THE SOURCE MUST NAME EVERYTHING THE PAINTER READS. A painter that reads
// something its source does not say (the look it was not handed, the tier,
// the time, a font still on its way) would be kept looking as it did the
// first time. Put it in the source: the look's colours by value, the tier,
// and for words, whether the face they are written in had arrived
// (`document.fonts.check(font)`).
//
// A KEPT PICTURE IS NEVER PAINTED AGAIN. A canvas that is painted again
// (`refreshTexture`) is not one for the cache: its painting changes and its
// key would not. Paint it with `paintedTexture`, as before.
//
// LEASES. What the cache hands out is a lease: the texture, and the way to
// give it back. An artifact keeps the lease where it keeps a texture
// (dispose.ts `Owned.texture`): releasing an `Owned` calls `destroy` on it,
// and the lease's `destroy` gives the texture back to the cache instead of
// destroying it. A texture nobody holds is kept, warm, for the next asking,
// up to a budget in bytes (the whole default scene's CT10 budget, 48 MB);
// past it, the one asked for longest ago is let go first. A texture somebody
// holds is never let go.
//
// ONE CACHE A HIVE SHARES. The artifacts are separate modules, each its own
// bundle, so a cache kept in this module would be one per artifact. The one
// they share is the one registered under `DECOR_TEXTURE_CACHE_KEY`, when a
// bee has registered one; until then each module keeps its own
// (`decorTextureCache`). Only a bee registers it; this file registers nothing.
//
// Nothing here imports a library that runs: the library is LENT, as it is to
// the artifact (canvas-texture.ts `LentPixi`).

import type { Texture } from 'pixi.js'
import { blankCanvas, canvasTexture, type CanvasTextureOptions, type Ctx2D, type LentPixi } from './canvas-texture.js'

// ── the signature of a source ─────────────────────────────────────────

/** A source: a typed record of what a painting depends on. Strings,
 *  finite numbers, yes-or-no, nothing (`null`), lists and plain records of
 *  those. A record member left `undefined` is the same as one left out. */
export type DecorSource =
  | string
  | number
  | boolean
  | null
  | readonly DecorSource[]
  | { readonly [field: string]: DecorSource | undefined }

const SIGNATURE = /^[0-9a-f]{64}$/

/** Whether a value is a signature: 64 lower-case hex. */
export const isSourceSignature = (value: unknown): value is string => typeof value === 'string' && SIGNATURE.test(value)

const isPlainRecord = (value: object): boolean => {
  const kin = Object.getPrototypeOf(value)
  return kin === Object.prototype || kin === null
}

/**
 * A source written one way only: JSON with every record's fields in code
 * point order, no spaces, `-0` written as `0`. Two sources that say the same
 * thing are the same text. Anything that is not a source (a function, a
 * class instance, a number that is not finite, a list with a hole in it, a
 * record that holds itself) is refused with an error naming where it was.
 */
export function canonicalSource(source: DecorSource): string {
  const within = new Set<object>()
  const write = (value: unknown, at: string): string => {
    if (value === null) return 'null'
    switch (typeof value) {
      case 'string': return JSON.stringify(value)
      case 'boolean': return value ? 'true' : 'false'
      case 'number':
        if (!Number.isFinite(value)) throw new TypeError(`[texture-cache] the source holds a number that is not finite at ${at}`)
        return JSON.stringify(Object.is(value, -0) ? 0 : value)
      case 'object': break
      default: throw new TypeError(`[texture-cache] the source holds a ${typeof value} at ${at}`)
    }
    const record = value as object
    if (within.has(record)) throw new TypeError(`[texture-cache] the source holds itself at ${at}`)
    within.add(record)
    try {
      if (Array.isArray(record)) {
        const parts: string[] = []
        for (let i = 0; i < record.length; i++) {
          if (!(i in record) || record[i] === undefined) throw new TypeError(`[texture-cache] the source has a hole at ${at}[${i}]`)
          parts.push(write(record[i], `${at}[${i}]`))
        }
        return `[${parts.join(',')}]`
      }
      if (!isPlainRecord(record)) throw new TypeError(`[texture-cache] the source holds something that is not a plain record at ${at}`)
      const fields = Object.keys(record).filter(field => (record as Record<string, unknown>)[field] !== undefined).sort()
      return `{${fields.map(field => `${JSON.stringify(field)}:${write((record as Record<string, unknown>)[field], `${at}.${field}`)}`).join(',')}}`
    } finally {
      within.delete(record)
    }
  }
  return write(source, 'source')
}

/**
 * THE SIGNATURE OF A SOURCE: the SHA-256 of its canonical form as UTF-8, in
 * lower-case hex. A source that is already a signature (a picture's resource
 * signature) is its own. It is worked out at once, without waiting: an
 * artifact is made in one go (`DecorArtifact.make`), and so is its key.
 */
export function sourceSignature(source: DecorSource): string {
  if (isSourceSignature(source)) return source
  return sha256Hex(new TextEncoder().encode(canonicalSource(source)))
}

// ── SHA-256, worked out at once ───────────────────────────────────────
//
// `crypto.subtle.digest` answers later, and making an artifact cannot wait.
// This is the same function (FIPS 180-4), so a signature here is the one the
// store gives the same bytes; the spec holds it to Node's own.

const ROUND = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])
const START = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]

const rotr = (word: number, by: number): number => (word >>> by) | (word << (32 - by))

/** SHA-256 of some bytes, as 64 lower-case hex digits. */
export function sha256Hex(bytes: Uint8Array): string {
  const length = bytes.length
  // The message, a one bit, zeros, and its length in bits: a whole number of
  // 64-byte blocks.
  const blocks = Math.ceil((length + 9) / 64)
  const padded = new Uint8Array(blocks * 64)
  padded.set(bytes)
  padded[length] = 0x80
  const view = new DataView(padded.buffer)
  const bits = length * 8
  view.setUint32(padded.length - 8, Math.floor(bits / 0x1_0000_0000))
  view.setUint32(padded.length - 4, bits >>> 0)

  const hash = START.slice()
  const w = new Uint32Array(64)
  for (let block = 0; block < blocks; block++) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(block * 64 + i * 4)
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3)
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10)
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, h] = hash as [number, number, number, number, number, number, number, number]
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + ROUND[i]! + w[i]!) >>> 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      h = g; g = f; f = e; e = (d + t1) >>> 0
      d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    hash[0] = (hash[0]! + a) >>> 0; hash[1] = (hash[1]! + b) >>> 0
    hash[2] = (hash[2]! + c) >>> 0; hash[3] = (hash[3]! + d) >>> 0
    hash[4] = (hash[4]! + e) >>> 0; hash[5] = (hash[5]! + f) >>> 0
    hash[6] = (hash[6]! + g) >>> 0; hash[7] = (hash[7]! + h) >>> 0
  }
  return hash.map(word => word.toString(16).padStart(8, '0')).join('')
}

// ── the cache ─────────────────────────────────────────────────────────

/** How much the cache keeps of what nobody holds, in bytes: the whole
 *  default scene's texture budget (CT10, plan section 6). */
export const DECOR_TEXTURE_KEEP_BYTES = 48 * 1024 * 1024

/** Where the cache the hive shares is registered, by the bee that keeps it. */
export const DECOR_TEXTURE_CACHE_KEY = '@revolucionstyle.com/DecorTextureCache'

/** A texture from the cache, and the way to give it back. */
export interface DecorTextureLease {
  readonly texture: Texture
  /** The key it was kept by: the source, the size and the sampling, signed. */
  readonly signature: string
  /** Whether it was already painted when it was asked for. */
  readonly hit: boolean
  /** Give it back. The texture is not destroyed: the cache keeps it for the
   *  next asking, or lets it go when it is past its budget. A second call
   *  does nothing. Named so `Owned.texture` keeps a lease as it keeps a
   *  texture (dispose.ts); what it is told about the source is ignored. */
  destroy(destroySource?: boolean): void
}

/** What a cache holds, counted. */
export interface DecorTextureCacheStats {
  /** Textures kept, held or not. */
  readonly entries: number
  /** Of those, the ones somebody holds. */
  readonly held: number
  /** Bytes of every texture kept, with its smaller copies. */
  readonly bytes: number
  /** Bytes of the ones nobody holds. */
  readonly idleBytes: number
  /** Asked for and already painted. */
  readonly hits: number
  /** Asked for and painted then. */
  readonly misses: number
}

/** What a painter is handed: the brush, and the size it paints at. */
export type DecorPainter = (ctx: Ctx2D, width: number, height: number) => void

/** The shape every cache has, the one shared included (it may come from
 *  another module's copy of this file, so it is asked for by shape). */
export interface DecorTextureCacheShape {
  lease(
    lent: LentPixi, source: DecorSource, width: number, height: number, paint: DecorPainter, options?: CanvasTextureOptions,
  ): DecorTextureLease
  has(signature: string): boolean
  readonly stats: DecorTextureCacheStats
  trim(keepBytes?: number): number
  clear(): void
}

interface Kept {
  readonly signature: string
  readonly texture: Texture
  readonly bytes: number
  /** How many leases hold it now. */
  holders: number
  /** When it was last asked for, on the cache's own count. */
  asked: number
  /** Let go of the cache's list: destroyed when its last holder gives it back. */
  dropped: boolean
}

/** Bytes of a texture of this size with its smaller copies (a third more). */
export const textureBytes = (width: number, height: number): number => Math.round(width * height * 4 * (4 / 3))

const isGone = (texture: Texture): boolean => (texture as { destroyed?: boolean }).destroyed === true

const destroyTexture = (texture: Texture): void => {
  try { texture.destroy(true) } catch { /* already gone */ }
}

/**
 * Painted pictures, kept by the signature of their source. See the head of
 * this file.
 *
 * It says `change` whenever what it keeps changes, so a bench can count.
 */
export class DecorTextureCache extends EventTarget implements DecorTextureCacheShape {
  readonly #kept = new Map<string, Kept>()
  readonly #keepBytes: number
  #count = 0
  #hits = 0
  #misses = 0

  constructor(options: { readonly keepBytes?: number } = {}) {
    super()
    const keep = options.keepBytes
    this.#keepBytes = typeof keep === 'number' && Number.isFinite(keep) && keep >= 0 ? keep : DECOR_TEXTURE_KEEP_BYTES
  }

  /** The key a painting is kept by: its source's signature, its size and
   *  how it is sampled, signed together. */
  static key(source: DecorSource, width: number, height: number, options: CanvasTextureOptions = {}): string {
    return sourceSignature({
      painted: sourceSignature(source),
      width,
      height,
      repeat: options.repeat ?? true,
      anisotropy: options.anisotropy ?? 8,
    })
  }

  /**
   * The texture that shows this painting: the one kept, where it was painted
   * before and is still whole; else a canvas of this size, `paint` run on it
   * once, and the texture that shows it (canvas-texture.ts `canvasTexture`),
   * kept from now on. A painter that throws keeps nothing and the error goes
   * to the one who asked.
   *
   * The size is whole pixels, at least one each way.
   */
  lease(
    lent: LentPixi, source: DecorSource, width: number, height: number, paint: DecorPainter, options: CanvasTextureOptions = {},
  ): DecorTextureLease {
    const wide = Math.max(1, Math.round(width)), tall = Math.max(1, Math.round(height))
    const signature = DecorTextureCache.key(source, wide, tall, options)
    let kept = this.#kept.get(signature)
    if (kept && isGone(kept.texture)) {
      // Somebody destroyed it instead of giving it back: paint it again.
      this.#kept.delete(signature)
      kept = undefined
    }
    const hit = !!kept
    if (kept) this.#hits++
    else {
      const made = blankCanvas(wide, tall)
      paint(made.ctx, wide, tall)
      const texture = canvasTexture(lent, made.canvas, options)
      kept = { signature, texture, bytes: textureBytes(wide, tall), holders: 0, asked: 0, dropped: false }
      this.#kept.set(signature, kept)
      this.#misses++
    }
    kept.holders++
    kept.asked = ++this.#count
    const held = kept
    let given = false
    const lease: DecorTextureLease = {
      texture: held.texture,
      signature,
      hit,
      destroy: () => {
        if (given) return
        given = true
        this.#giveBack(held)
      },
    }
    this.dispatchEvent(new CustomEvent('change'))
    if (!hit) this.trim()
    return lease
  }

  /** Whether a painting is kept, whole, under this key (`DecorTextureCache.key`). */
  has(signature: string): boolean {
    const kept = this.#kept.get(signature)
    return !!kept && !isGone(kept.texture)
  }

  get stats(): DecorTextureCacheStats {
    let held = 0, bytes = 0, idleBytes = 0
    for (const kept of this.#kept.values()) {
      bytes += kept.bytes
      if (kept.holders > 0) held++
      else idleBytes += kept.bytes
    }
    return { entries: this.#kept.size, held, bytes, idleBytes, hits: this.#hits, misses: this.#misses }
  }

  /**
   * Let go of what nobody holds until what is left of it fits `keepBytes`
   * (left out, the cache's own budget), the one asked for longest ago first.
   * Answers how many bytes were let go. What somebody holds stays.
   */
  trim(keepBytes: number = this.#keepBytes): number {
    const idle = [...this.#kept.values()].filter(kept => kept.holders === 0).sort((one, other) => one.asked - other.asked)
    let over = idle.reduce((sum, kept) => sum + kept.bytes, 0) - Math.max(0, keepBytes)
    let freed = 0
    for (const kept of idle) {
      if (over <= 0) break
      this.#kept.delete(kept.signature)
      destroyTexture(kept.texture)
      over -= kept.bytes
      freed += kept.bytes
    }
    if (freed) this.dispatchEvent(new CustomEvent('change'))
    return freed
  }

  /** Let go of everything: what nobody holds now, and each held one when its
   *  last holder gives it back. */
  clear(): void {
    for (const kept of [...this.#kept.values()]) {
      this.#kept.delete(kept.signature)
      if (kept.holders === 0) destroyTexture(kept.texture)
      else kept.dropped = true
    }
    this.dispatchEvent(new CustomEvent('change'))
  }

  #giveBack(kept: Kept): void {
    kept.holders = Math.max(0, kept.holders - 1)
    if (kept.holders > 0) return
    if (kept.dropped) destroyTexture(kept.texture)
    else this.trim()
    this.dispatchEvent(new CustomEvent('change'))
  }
}

// ── the one a hive shares ─────────────────────────────────────────────

let own: DecorTextureCache | undefined

const isCache = (value: unknown): value is DecorTextureCacheShape =>
  typeof value === 'object' && value !== null
  && typeof (value as DecorTextureCacheShape).lease === 'function'
  && typeof (value as DecorTextureCacheShape).has === 'function'

/**
 * The cache to paint through: the one the hive shares, registered under
 * `DECOR_TEXTURE_CACHE_KEY` by the bee that keeps it; where no bee has
 * registered one (a spec, a harness, a hive without the bee), this module's
 * own. Asking registers nothing.
 */
export function decorTextureCache(): DecorTextureCacheShape {
  const shared = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(DECOR_TEXTURE_CACHE_KEY)
  if (isCache(shared)) return shared
  return own ??= new DecorTextureCache()
}

/**
 * A painting through the cache the hive shares: `paintedTexture` with a
 * source. Keep the lease where the texture would have been kept:
 *
 *   const { texture } = owned.texture(cachedTexture(context, source, 512, 512, paintLeaf))
 */
export const cachedTexture = (
  lent: LentPixi, source: DecorSource, width: number, height: number, paint: DecorPainter, options?: CanvasTextureOptions,
): DecorTextureLease => decorTextureCache().lease(lent, source, width, height, paint, options)
