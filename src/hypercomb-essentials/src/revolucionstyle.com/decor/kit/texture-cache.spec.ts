import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ctx2D } from './canvas-texture.js'
import { Owned } from './dispose.js'
import {
  DECOR_TEXTURE_CACHE_KEY, DecorTextureCache, cachedTexture, canonicalSource, decorTextureCache, isSourceSignature,
  sha256Hex, sourceSignature, textureBytes, type DecorSource,
} from './texture-cache.js'

// ── a pretend library ─────────────────────────────────────────────────
// The cache is lent its library, as the artifact is, so a spec lends it one
// that only writes down what it was asked for and whether it was destroyed.

class FakeSource {
  constructor(readonly options: Record<string, unknown>) {}
}

class FakeTexture {
  static made = 0
  readonly source: FakeSource
  destroyed = false
  destroys = 0
  constructor(options: { source: FakeSource }) { this.source = options.source; FakeTexture.made++ }
  destroy(): void { this.destroyed = true; this.destroys++ }
}

const pixi = { Texture: FakeTexture, CanvasSource: FakeSource } as unknown as typeof import('pixi.js')
const lent = { pixi }

const node = (text: string): string => createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex')

/** A painter that counts how often it ran. */
const counting = () => {
  const paint = vi.fn((_ctx: Ctx2D, _w: number, _h: number) => { /* paints nothing */ })
  return paint
}

beforeEach(() => {
  FakeTexture.made = 0
  // jsdom has canvases but no brush for them.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ pretend: true } as never)
})
afterEach(() => vi.restoreAllMocks())

describe('sha256Hex', () => {
  it('is the same function as the one the store signs with', () => {
    for (const text of ['', 'abc', 'leaf', 'a'.repeat(55), 'b'.repeat(56), 'c'.repeat(64), 'd'.repeat(1000), 'smoke \u{1f525} humo']) {
      expect(sha256Hex(new TextEncoder().encode(text))).toBe(node(text))
    }
  })
})

describe('canonicalSource', () => {
  it('writes a source one way only: fields in order, no spaces, -0 as 0', () => {
    expect(canonicalSource({ b: 1, a: [true, null, 'x'], c: { z: -0, y: 2.5 } })).toBe('{"a":[true,null,"x"],"b":1,"c":{"y":2.5,"z":0}}')
  })

  it('reads a field left undefined as one left out', () => {
    expect(canonicalSource({ a: 1, b: undefined })).toBe(canonicalSource({ a: 1 }))
  })

  it('refuses what is not a source, saying where', () => {
    expect(() => canonicalSource({ a: Number.NaN })).toThrow(/source\.a/)
    expect(() => canonicalSource({ a: Infinity })).toThrow(/not finite/)
    expect(() => canonicalSource({ a: (() => 1) as unknown as DecorSource })).toThrow(/function/)
    expect(() => canonicalSource({ a: new Date() as unknown as DecorSource })).toThrow(/plain record/)
    // eslint-disable-next-line no-sparse-arrays
    expect(() => canonicalSource([1, , 3] as unknown as DecorSource)).toThrow(/hole/)
    const loop: Record<string, unknown> = {}
    loop['self'] = loop
    expect(() => canonicalSource(loop as DecorSource)).toThrow(/holds itself/)
  })

  it('lets the same record stand twice where it does not hold itself', () => {
    const tint = { ink: '#31241a' }
    expect(canonicalSource({ one: tint, two: tint })).toBe('{"one":{"ink":"#31241a"},"two":{"ink":"#31241a"}}')
  })
})

describe('sourceSignature', () => {
  it('is the SHA-256 of the canonical source', () => {
    const source = { painter: 'leaf', version: 1, tint: '#6b4a2b', seed: 7 }
    expect(sourceSignature(source)).toBe(node(canonicalSource(source)))
    expect(isSourceSignature(sourceSignature(source))).toBe(true)
  })

  it('does not care how the fields were ordered', () => {
    expect(sourceSignature({ a: 1, b: 2 })).toBe(sourceSignature({ b: 2, a: 1 }))
  })

  it('takes a signature as its own (a picture named by its resource)', () => {
    const picture = node('a picture')
    expect(sourceSignature(picture)).toBe(picture)
  })

  it('changes with anything the source says', () => {
    expect(sourceSignature({ painter: 'leaf', seed: 1 })).not.toBe(sourceSignature({ painter: 'leaf', seed: 2 }))
  })
})

describe('DecorTextureCache', () => {
  it('paints once, and hands the same texture to everyone who asks for the same painting', () => {
    const cache = new DecorTextureCache()
    const paint = counting()
    const one = cache.lease(lent, { painter: 'leaf', seed: 1 }, 64, 32, paint)
    const two = cache.lease(lent, { seed: 1, painter: 'leaf' }, 64, 32, paint)
    expect(paint).toHaveBeenCalledTimes(1)
    expect(paint).toHaveBeenCalledWith({ pretend: true }, 64, 32)
    expect(two.texture).toBe(one.texture)
    expect([one.hit, two.hit]).toEqual([false, true])
    expect(cache.stats).toMatchObject({ entries: 1, held: 1, hits: 1, misses: 1, bytes: textureBytes(64, 32) })
  })

  it('keeps by what was painted, never by who asked: another source is another texture', () => {
    const cache = new DecorTextureCache()
    const a = cache.lease(lent, { painter: 'leaf', seed: 1 }, 64, 64, counting())
    const b = cache.lease(lent, { painter: 'leaf', seed: 2 }, 64, 64, counting())
    expect(b.texture).not.toBe(a.texture)
    expect(a.signature).not.toBe(b.signature)
  })

  it('keeps the size and the sampling in the key', () => {
    const cache = new DecorTextureCache()
    const source = { painter: 'band' }
    const plain = cache.lease(lent, source, 64, 64, counting())
    expect(cache.lease(lent, source, 128, 64, counting()).texture).not.toBe(plain.texture)
    expect(cache.lease(lent, source, 64, 64, counting(), { repeat: false }).texture).not.toBe(plain.texture)
    expect(cache.lease(lent, source, 64, 64, counting(), { anisotropy: 2 }).texture).not.toBe(plain.texture)
    // Left out is the same as the defaults canvasTexture uses.
    expect(cache.lease(lent, source, 64, 64, counting(), { repeat: true, anisotropy: 8 }).texture).toBe(plain.texture)
    expect(plain.signature).toBe(DecorTextureCache.key(source, 64, 64))
    expect(cache.has(plain.signature)).toBe(true)
  })

  it('shows the canvas it painted the way canvasTexture does', () => {
    const cache = new DecorTextureCache()
    const { texture } = cache.lease(lent, 'x', 16, 16, counting(), { repeat: false })
    expect((texture as unknown as FakeTexture).source.options).toMatchObject({ autoGenerateMipmaps: true, addressMode: 'clamp-to-edge', maxAnisotropy: 8 })
  })

  it('keeps nothing when the painter throws', () => {
    const cache = new DecorTextureCache()
    expect(() => cache.lease(lent, 'x', 8, 8, () => { throw new Error('no ink') })).toThrow('no ink')
    expect(cache.stats.entries).toBe(0)
    const paint = counting()
    cache.lease(lent, 'x', 8, 8, paint)
    expect(paint).toHaveBeenCalledTimes(1)
  })

  it('a lease given back leaves the texture whole and kept, warm for the next asking', () => {
    const cache = new DecorTextureCache()
    const paint = counting()
    const first = cache.lease(lent, 'sheet', 32, 32, paint)
    first.destroy()
    first.destroy()
    expect((first.texture as unknown as FakeTexture).destroyed).toBe(false)
    expect(cache.stats).toMatchObject({ entries: 1, held: 0, idleBytes: textureBytes(32, 32) })
    const again = cache.lease(lent, 'sheet', 32, 32, paint)
    expect(again.texture).toBe(first.texture)
    expect(again.hit).toBe(true)
    expect(paint).toHaveBeenCalledTimes(1)
  })

  it('a second destroy of one lease does not give back another holder\'s hold', () => {
    const cache = new DecorTextureCache({ keepBytes: 0 })
    const one = cache.lease(lent, 'sheet', 32, 32, counting())
    const two = cache.lease(lent, 'sheet', 32, 32, counting())
    one.destroy()
    one.destroy()
    expect((two.texture as unknown as FakeTexture).destroyed).toBe(false)
    expect(cache.stats.held).toBe(1)
    two.destroy()
    // Nothing is kept idle at a budget of nothing.
    expect((two.texture as unknown as FakeTexture).destroyed).toBe(true)
    expect(cache.stats.entries).toBe(0)
  })

  it('fits what nobody holds to its budget, the one asked for longest ago going first', () => {
    const each = textureBytes(64, 64)
    const cache = new DecorTextureCache({ keepBytes: each * 2 })
    const a = cache.lease(lent, 'a', 64, 64, counting())
    const b = cache.lease(lent, 'b', 64, 64, counting())
    const c = cache.lease(lent, 'c', 64, 64, counting())
    a.destroy(); b.destroy()
    // a and b idle: they fit.
    expect(cache.stats.entries).toBe(3)
    // a is asked for again, so b is now the oldest idle one.
    cache.lease(lent, 'a', 64, 64, counting()).destroy()
    c.destroy()
    expect(cache.stats.entries).toBe(2)
    expect((b.texture as unknown as FakeTexture).destroyed).toBe(true)
    expect(cache.has(a.signature)).toBe(true)
    expect(cache.has(c.signature)).toBe(true)
  })

  it('never lets go of a texture somebody holds, however far past its budget', () => {
    const cache = new DecorTextureCache({ keepBytes: 0 })
    const held = cache.lease(lent, 'big', 1024, 1024, counting())
    expect(cache.trim(0)).toBe(0)
    expect((held.texture as unknown as FakeTexture).destroyed).toBe(false)
  })

  it('trim answers the bytes it let go', () => {
    const cache = new DecorTextureCache()
    cache.lease(lent, 'a', 64, 64, counting()).destroy()
    expect(cache.trim(0)).toBe(textureBytes(64, 64))
    expect(cache.stats.entries).toBe(0)
  })

  it('paints again a texture somebody destroyed instead of giving it back', () => {
    const cache = new DecorTextureCache()
    const paint = counting()
    const first = cache.lease(lent, 'leaf', 16, 16, paint)
    first.texture.destroy(true)
    const again = cache.lease(lent, 'leaf', 16, 16, paint)
    expect(again.texture).not.toBe(first.texture)
    expect(again.hit).toBe(false)
    expect(paint).toHaveBeenCalledTimes(2)
  })

  it('clear lets go of what nobody holds now, and of a held one when it is given back', () => {
    const cache = new DecorTextureCache()
    const idle = cache.lease(lent, 'idle', 16, 16, counting())
    idle.destroy()
    const held = cache.lease(lent, 'held', 16, 16, counting())
    cache.clear()
    expect((idle.texture as unknown as FakeTexture).destroyed).toBe(true)
    expect((held.texture as unknown as FakeTexture).destroyed).toBe(false)
    expect(cache.stats.entries).toBe(0)
    held.destroy()
    expect((held.texture as unknown as FakeTexture).destroyed).toBe(true)
  })

  it('says change when what it keeps changes', () => {
    const cache = new DecorTextureCache()
    const heard = vi.fn()
    cache.addEventListener('change', heard)
    cache.lease(lent, 'x', 8, 8, counting()).destroy()
    expect(heard).toHaveBeenCalled()
  })

  it('is kept by an Owned like any texture: releasing the artifact gives the lease back', () => {
    const cache = new DecorTextureCache()
    const owned = new Owned()
    const { texture } = owned.texture(cache.lease(lent, 'leaf', 16, 16, counting()))
    owned.release()
    expect((texture as unknown as FakeTexture).destroyed).toBe(false)
    expect(cache.stats.held).toBe(0)
    expect(cache.lease(lent, 'leaf', 16, 16, counting()).texture).toBe(texture)
  })

  it('takes whole pixels, at least one each way', () => {
    const cache = new DecorTextureCache()
    const paint = counting()
    cache.lease(lent, 'x', 0.2, 10.6, paint)
    expect(paint).toHaveBeenCalledWith({ pretend: true }, 1, 11)
  })
})

describe('decorTextureCache', () => {
  const ioc = globalThis as { ioc?: unknown }
  let was: unknown
  beforeEach(() => { was = ioc.ioc })
  afterEach(() => { ioc.ioc = was })

  it('is the one a bee registered, where one did', () => {
    const shared = new DecorTextureCache()
    ioc.ioc = { get: (key: string) => (key === DECOR_TEXTURE_CACHE_KEY ? shared : undefined) }
    expect(decorTextureCache()).toBe(shared)
    const paint = counting()
    cachedTexture(lent, 'shared', 8, 8, paint)
    expect(shared.stats.misses).toBe(1)
  })

  it('takes another module\'s cache by its shape', () => {
    const other = { lease: vi.fn(), has: vi.fn(), stats: {}, trim: vi.fn(), clear: vi.fn() }
    ioc.ioc = { get: () => other }
    expect(decorTextureCache()).toBe(other)
  })

  it('is this module\'s own, the same each time, where none is registered, and registers nothing', () => {
    const register = vi.fn()
    ioc.ioc = { get: () => undefined, register }
    const mine = decorTextureCache()
    expect(mine).toBeInstanceOf(DecorTextureCache)
    expect(decorTextureCache()).toBe(mine)
    expect(register).not.toHaveBeenCalled()
  })
})
