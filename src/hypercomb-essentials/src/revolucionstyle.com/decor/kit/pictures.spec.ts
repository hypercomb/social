import { afterEach, describe, expect, it, vi } from 'vitest'
import { mintMetaEnvelope } from '@hypercomb/core'
import {
  PICTURE_DROPPED_BYTES, PICTURE_EDGE, PICTURE_HELD_BYTES, PICTURE_HELD_EDGE, PICTURE_HELD_QUALITY, PictureSlot, PictureUrls,
  drawPicture, fallbackKindFor, fitPicture, pictureEdgeFor, seesThrough,
  hivePictureUrls, holdPicture, pictureBlob, pictureKindOf, pictureKindOfBlob, pictureTexture,
  pictureTextureBytes, redrawPicture, type ShownPicture,
} from './pictures.js'
import type { DecorContext } from './decor.js'
import type { DecorScene } from './scene.js'

// ── bytes that are pictures, and bytes that are not ───────────────────

const bytes = (...parts: (number[] | string)[]): Uint8Array =>
  new Uint8Array(parts.flatMap(part => typeof part === 'string' ? [...part].map(c => c.charCodeAt(0)) : part))

const JPEG = bytes([0xff, 0xd8, 0xff, 0xe1], 'Exif', [0, 0, 1, 2, 3])
const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [0, 0, 0, 13])
const GIF = bytes('GIF89a', [1, 0, 1, 0])
const WEBP = bytes('RIFF', [0x10, 0, 0, 0], 'WEBPVP8 ')
const AVIF = bytes([0, 0, 0, 0x1c], 'ftypavif', [0, 0, 0, 0])
/** A blob stand-in: this environment's Blob reads neither `text()` nor
 *  `arrayBuffer()` (presentation/tiles/artifact-content.spec.ts says the same). */
const blobOf = (data: Uint8Array, type = ''): Blob => ({
  size: data.length,
  type,
  arrayBuffer: async () => data.slice().buffer,
  text: async () => new TextDecoder().decode(data),
  slice: (start?: number, end?: number) => blobOf(data.slice(start, end), type),
}) as unknown as Blob

const sigOf = (n: number): string => n.toString(16).padStart(64, '0')
const SIG_A = 'a'.repeat(64)
const SIG_B = 'b'.repeat(64)

// ── a pretend library and a pretend scene ─────────────────────────────

class FakeSource { constructor(readonly options: Record<string, unknown>) {} }
/** Every texture made, so a spec can see which ones were given back. */
const made: FakeTexture[] = []
class FakeTexture {
  readonly source: FakeSource
  destroyed = 0
  constructor(options: { source: FakeSource }) { this.source = options.source; made.push(this) }
  destroy(): void { this.destroyed++ }
}
const textureOf = (shown: ShownPicture | null | undefined): FakeTexture => shown?.texture as unknown as FakeTexture
const pixi = { Texture: FakeTexture, CanvasSource: FakeSource } as unknown as typeof import('pixi.js')

const canvasOf = (width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

const sceneWith = (held: Map<string, Blob>, tier: DecorScene['tier'] = 'high'): DecorScene =>
  ({ tier, resource: vi.fn(async (sig: string) => held.get(sig) ?? null) }) as unknown as DecorScene

const contextWith = (scene?: DecorScene): DecorContext =>
  ({ pixi, p3d: {} as never, ...(scene ? { scene } : {}) }) as DecorContext

const drawFake = vi.fn(async (_blob: Blob, maxEdge: number) => canvasOf(maxEdge, Math.round(maxEdge * 3 / 4)))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  drawFake.mockClear()
  made.length = 0
})

// ── what a picture is ─────────────────────────────────────────────────

describe('pictureKindOf', () => {
  it('reads the kind from the bytes', () => {
    expect(pictureKindOf(JPEG)).toBe('image/jpeg')
    expect(pictureKindOf(PNG)).toBe('image/png')
    expect(pictureKindOf(GIF)).toBe('image/gif')
    expect(pictureKindOf(bytes('GIF87a'))).toBe('image/gif')
    expect(pictureKindOf(WEBP)).toBe('image/webp')
    expect(pictureKindOf(AVIF)).toBe('image/avif')
  })

  it('refuses what is not a picture, whatever it claims', async () => {
    expect(pictureKindOf(bytes('{"meta":1}'))).toBeNull()
    expect(pictureKindOf(bytes('RIFF', [0, 0, 0, 0], 'WAVE'))).toBeNull()
    expect(pictureKindOf(bytes([0xff, 0xd8]))).toBeNull()
    expect(pictureKindOf(new Uint8Array())).toBeNull()
    expect(await pictureKindOfBlob(blobOf(bytes('<svg></svg>'), 'image/png'))).toBeNull()
    expect(await pictureKindOfBlob(blobOf(PNG, 'text/plain'))).toBe('image/png')
  })
})

describe('fitPicture and the budget', () => {
  it('brings the long edge down and keeps the shape', () => {
    expect(fitPicture(4032, 3024, 1024)).toEqual({ width: 1024, height: 768 })
    expect(fitPicture(3024, 4032, 2048)).toEqual({ width: 1536, height: 2048 })
  })

  it('never makes a picture larger, nor smaller than a pixel', () => {
    expect(fitPicture(300, 200, 1024)).toEqual({ width: 300, height: 200 })
    expect(fitPicture(10000, 1, 100)).toEqual({ width: 100, height: 1 })
    expect(fitPicture(0, 0, 0)).toEqual({ width: 1, height: 1 })
  })

  it('keeps every tier inside an artifact\'s 8 MB of textures', () => {
    for (const edge of Object.values(PICTURE_EDGE)) expect(pictureTextureBytes(edge, edge)).toBeLessThanOrEqual(8 * 1024 * 1024)
    expect(PICTURE_EDGE.low).toBeLessThan(PICTURE_EDGE.mid)
    expect(PICTURE_EDGE.mid).toBeLessThan(PICTURE_EDGE.high)
  })

  it('holds no picture the mesh would not carry', () => {
    expect(PICTURE_HELD_BYTES).toBe(8 * 1024 * 1024)
    expect(PICTURE_HELD_QUALITY).toBe(0.9)
  })

  it('wears the given edge, else the tier\'s', () => {
    expect(pictureEdgeFor({ scene: { tier: 'low' } as DecorScene })).toBe(512)
    expect(pictureEdgeFor({ scene: { tier: 'low' } as DecorScene }, { maxEdge: 300 })).toBe(300)
    expect(pictureEdgeFor({})).toBe(PICTURE_EDGE.high)
  })
})

// ── how it is kept where WebP is not written ──────────────────────────

describe('seesThrough and fallbackKindFor', () => {
  const canvasWithAlpha = (alpha: readonly number[]): HTMLCanvasElement => {
    const data = new Uint8ClampedArray(alpha.flatMap(a => [10, 20, 30, a]))
    const canvas = canvasOf(alpha.length, 1)
    vi.spyOn(canvas, 'getContext').mockReturnValue({ getImageData: () => ({ data }) } as never)
    return canvas
  }

  it('sees through only where a pixel lets something show', () => {
    expect(seesThrough(canvasWithAlpha([255, 255, 255]))).toBe(false)
    expect(seesThrough(canvasWithAlpha([255, 254, 255]))).toBe(true)
  })

  it('takes a canvas it cannot read to see through', () => {
    const canvas = canvasOf(2, 2)
    vi.spyOn(canvas, 'getContext').mockReturnValue({ getImageData: () => { throw new Error('tainted') } } as never)
    expect(seesThrough(canvas)).toBe(true)
  })

  it('keeps a photograph a JPEG, and a PNG only for what shows through', () => {
    expect(fallbackKindFor('image/jpeg', canvasWithAlpha([0]))).toBe('image/jpeg')
    expect(fallbackKindFor('image/webp', canvasWithAlpha([255, 255]))).toBe('image/jpeg')
    expect(fallbackKindFor('image/avif', canvasWithAlpha([255, 255]))).toBe('image/jpeg')
    expect(fallbackKindFor('image/png', canvasWithAlpha([255, 255]))).toBe('image/jpeg')
    expect(fallbackKindFor('image/png', canvasWithAlpha([255, 0]))).toBe('image/png')
    expect(fallbackKindFor('image/avif', canvasWithAlpha([128]))).toBe('image/png')
    expect(fallbackKindFor('image/gif', canvasWithAlpha([0]))).toBe('image/png')
  })
})

// ── drawing ───────────────────────────────────────────────────────────

describe('drawPicture and redrawPicture', () => {
  const pretendBitmap = (width: number, height: number, alpha = 255) => {
    const bitmap = { width, height, close: vi.fn() }
    const create = vi.fn(async () => bitmap)
    vi.stubGlobal('createImageBitmap', create)
    const drawImage = vi.fn()
    const getImageData = vi.fn(() => ({ data: new Uint8ClampedArray([1, 2, 3, 255, 1, 2, 3, alpha]) }))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, getImageData } as never)
    return { bitmap, create, drawImage }
  }

  /** An engine's `toBlob` that writes each kind it is asked for as `writes(kind)`. */
  const pretendEncoder = (writes: (type: string) => Blob | null) =>
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, done: BlobCallback, type?: string) {
      done(writes(type ?? 'image/png'))
    })

  it('draws it turned as the camera said, fitted, and lets the decoded picture go', async () => {
    const { bitmap, create, drawImage } = pretendBitmap(4000, 3000)
    const canvas = await drawPicture(blobOf(JPEG), 1024)
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ size: JPEG.length }), { imageOrientation: 'from-image' })
    expect([canvas?.width, canvas?.height]).toEqual([1024, 768])
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1024, 768)
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('answers null where it cannot decode, or decodes too large', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('no') }))
    expect(await drawPicture(blobOf(JPEG), 1024)).toBeNull()
    const { bitmap } = pretendBitmap(20000, 20000)
    expect(await drawPicture(blobOf(JPEG), 1024)).toBeNull()
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('answers null where the browser cannot decode at all', async () => {
    vi.stubGlobal('createImageBitmap', undefined)
    expect(await drawPicture(blobOf(JPEG), 1024)).toBeNull()
  })

  it('falls back to the shell\'s own decode where the turned decode is refused', async () => {
    const { bitmap, drawImage } = pretendBitmap(800, 600)
    const create = vi.fn(async (_blob: Blob, options?: ImageBitmapOptions) => {
      if (options) throw new Error('no options here')
      return bitmap
    })
    vi.stubGlobal('createImageBitmap', create)
    const canvas = await drawPicture(blobOf(JPEG), 1024)
    expect([canvas?.width, canvas?.height]).toEqual([800, 600])
    expect(create).toHaveBeenCalledTimes(2)
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 800, 600)
  })

  it('redraws at the held edge as WebP at 0.9, the shell\'s rule', async () => {
    pretendBitmap(4032, 3024)
    const toBlob = pretendEncoder(type => blobOf(type === 'image/webp' ? WEBP : JPEG, type))
    const made = await redrawPicture(blobOf(JPEG), 'image/jpeg')
    expect(made?.type).toBe('image/webp')
    expect(toBlob).toHaveBeenCalledTimes(1)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.9)
    expect(toBlob.mock.contexts[0]).toMatchObject({ width: PICTURE_HELD_EDGE, height: 1536 })
  })

  it('redraws at a smaller edge where one is asked for, never at a larger one than the held edge', async () => {
    pretendBitmap(4032, 3024)
    const toBlob = pretendEncoder(type => blobOf(type === 'image/webp' ? WEBP : JPEG, type))
    await redrawPicture(blobOf(JPEG), 'image/jpeg', 1536)
    expect(toBlob.mock.contexts[0]).toMatchObject({ width: 1536, height: 1152 })
    await redrawPicture(blobOf(JPEG), 'image/jpeg', PICTURE_HELD_EDGE * 4)
    expect(toBlob.mock.contexts[1]).toMatchObject({ width: PICTURE_HELD_EDGE, height: 1536 })
  })

  it('where the engine writes no WebP, keeps a photograph as a JPEG', async () => {
    pretendBitmap(1200, 900)
    // Safari: asked for WebP, it answers PNG.
    const toBlob = pretendEncoder(type => type === 'image/jpeg' ? blobOf(JPEG, 'image/jpeg') : blobOf(PNG, 'image/png'))
    expect((await redrawPicture(blobOf(JPEG), 'image/jpeg'))?.type).toBe('image/jpeg')
    expect((await redrawPicture(blobOf(WEBP), 'image/webp'))?.type).toBe('image/jpeg')
    expect(toBlob.mock.calls.map(call => [call[1], call[2]])).toEqual([
      ['image/webp', 0.9], ['image/jpeg', 0.9], ['image/webp', 0.9], ['image/jpeg', 0.9],
    ])
  })

  it('where the engine writes no WebP, keeps a PNG only for what shows through', async () => {
    pretendBitmap(1200, 900, 0)
    pretendEncoder(type => type === 'image/jpeg' ? blobOf(JPEG, 'image/jpeg') : blobOf(PNG, 'image/png'))
    expect((await redrawPicture(blobOf(PNG), 'image/png'))?.type).toBe('image/png')
    expect((await redrawPicture(blobOf(AVIF), 'image/avif'))?.type).toBe('image/png')
    expect((await redrawPicture(blobOf(JPEG), 'image/jpeg'))?.type).toBe('image/jpeg')
  })
})

// ── hold ──────────────────────────────────────────────────────────────

describe('holdPicture', () => {
  const storeOf = (answer = SIG_A) => ({ putResource: vi.fn(async (_blob: Blob) => answer) })
  const redrawn = (data: Uint8Array = JPEG) => vi.fn(async () => blobOf(data))

  it('keeps the picture as drawn again and answers its signature', async () => {
    const store = storeOf()
    const redraw = redrawn()
    const held = await holdPicture(store, blobOf(JPEG, 'image/jpeg'), { redraw })
    expect(held).toEqual({ ok: true, sig: SIG_A, kind: 'image/jpeg', bytes: JPEG.length })
    expect(redraw).toHaveBeenCalledWith(expect.objectContaining({ size: JPEG.length }), 'image/jpeg')
    // What is kept is what was drawn, never what was dropped.
    const kept = store.putResource.mock.calls[0][0] as Blob
    expect(kept).toBe(await redraw.mock.results[0].value)
  })

  it('keeps a picture written again as WebP, or as a PNG', async () => {
    expect(await holdPicture(storeOf(), blobOf(JPEG), { redraw: redrawn(WEBP) })).toEqual({ ok: true, sig: SIG_A, kind: 'image/webp', bytes: WEBP.length })
    expect(await holdPicture(storeOf(SIG_B), blobOf(PNG), { redraw: redrawn(PNG) })).toEqual({ ok: true, sig: SIG_B, kind: 'image/png', bytes: PNG.length })
  })

  it('refuses a picture that, drawn again, is more than the mesh carries', async () => {
    const store = storeOf()
    const tooBig = { size: PICTURE_HELD_BYTES + 1, type: 'image/png', slice: () => blobOf(PNG) } as unknown as Blob
    expect(await holdPicture(store, blobOf(PNG), { redraw: vi.fn(async () => tooBig) })).toEqual({ ok: false, refusal: 'tooLarge' })
    expect(store.putResource).not.toHaveBeenCalled()
    const atTheLimit = { size: PICTURE_HELD_BYTES, type: 'image/webp', slice: () => blobOf(WEBP) } as unknown as Blob
    expect(await holdPicture(store, blobOf(PNG), { redraw: vi.fn(async () => atTheLimit) })).toMatchObject({ ok: true, bytes: PICTURE_HELD_BYTES })
  })

  it('refuses what is not a picture, and keeps nothing', async () => {
    const store = storeOf()
    const redraw = redrawn()
    expect(await holdPicture(store, blobOf(bytes('not a picture'), 'image/jpeg'), { redraw })).toEqual({ ok: false, refusal: 'notPicture' })
    expect(await holdPicture(store, blobOf(new Uint8Array()), { redraw })).toEqual({ ok: false, refusal: 'notPicture' })
    expect(redraw).not.toHaveBeenCalled()
    expect(store.putResource).not.toHaveBeenCalled()
  })

  it('refuses a picture too large to take', async () => {
    const store = storeOf()
    const big = { size: PICTURE_DROPPED_BYTES + 1, slice: () => blobOf(JPEG) } as unknown as Blob
    expect(await holdPicture(store, big, { redraw: redrawn() })).toEqual({ ok: false, refusal: 'tooLarge' })
    expect(store.putResource).not.toHaveBeenCalled()
  })

  it('keeps nothing it could not draw again', async () => {
    const store = storeOf()
    expect(await holdPicture(store, blobOf(PNG), { redraw: vi.fn(async () => null) })).toEqual({ ok: false, refusal: 'unreadable' })
    expect(await holdPicture(store, blobOf(PNG), { redraw: vi.fn(async () => { throw new Error('no') }) })).toEqual({ ok: false, refusal: 'unreadable' })
    // Drawn again, it must be what is kept: a photograph or a png, nothing else.
    expect(await holdPicture(store, blobOf(PNG), { redraw: redrawn(GIF) })).toEqual({ ok: false, refusal: 'unreadable' })
    expect(store.putResource).not.toHaveBeenCalled()
  })

  it('refuses without a store, and when the store does not answer a signature', async () => {
    expect(await holdPicture(null, blobOf(JPEG), { redraw: redrawn() })).toEqual({ ok: false, refusal: 'noStore' })
    expect(await holdPicture(storeOf('nope'), blobOf(JPEG), { redraw: redrawn() })).toEqual({ ok: false, refusal: 'unreadable' })
    const failing = { putResource: vi.fn(async () => { throw new Error('full') }) }
    expect(await holdPicture(failing, blobOf(JPEG), { redraw: redrawn() })).toEqual({ ok: false, refusal: 'unreadable' })
  })
})

// ── show, in the room ─────────────────────────────────────────────────

describe('pictureBlob', () => {
  it('asks the scene, and nobody else', async () => {
    const scene = sceneWith(new Map([[SIG_A, blobOf(JPEG)]]))
    expect(await pictureKindOfBlob((await pictureBlob(contextWith(scene), SIG_A))!)).toBe('image/jpeg')
    expect(scene.resource).toHaveBeenCalledWith(SIG_A)
  })

  it('follows a content hop to the bytes', async () => {
    const envelope = blobOf(new TextEncoder().encode(JSON.stringify(mintMetaEnvelope({ resource: SIG_B, relation: 'picture' }))))
    const scene = sceneWith(new Map([[SIG_A, envelope], [SIG_B, blobOf(PNG)]]))
    const blob = await pictureBlob(contextWith(scene), SIG_A)
    expect(blob && await pictureKindOfBlob(blob)).toBe('image/png')
  })

  it('answers null with no scene, no bytes, a non-signature, or bytes that are no picture', async () => {
    expect(await pictureBlob(contextWith(), SIG_A)).toBeNull()
    expect(await pictureBlob(contextWith(sceneWith(new Map())), SIG_A)).toBeNull()
    expect(await pictureBlob(contextWith(sceneWith(new Map([[SIG_A, blobOf(JPEG)]]))), 'cat.jpg')).toBeNull()
    expect(await pictureBlob(contextWith(sceneWith(new Map([[SIG_A, blobOf(bytes('hello'))]]))), SIG_A)).toBeNull()
    const rejecting = { tier: 'high', resource: vi.fn(async () => { throw new Error('no') }) } as unknown as DecorScene
    expect(await pictureBlob(contextWith(rejecting), SIG_A)).toBeNull()
  })
})

describe('pictureTexture', () => {
  it('wears the picture as an edged texture fitted to the tier', async () => {
    for (const tier of ['low', 'mid', 'high'] as const) {
      const shown = await pictureTexture(contextWith(sceneWith(new Map([[SIG_A, blobOf(JPEG)]]), tier)), SIG_A, { draw: drawFake })
      expect(shown?.width).toBe(PICTURE_EDGE[tier])
      expect(shown?.aspect).toBeCloseTo(4 / 3, 2)
      expect((shown?.texture as unknown as FakeTexture).source.options).toMatchObject({ addressMode: 'clamp-to-edge', autoGenerateMipmaps: true })
    }
    expect(drawFake.mock.calls.map(call => call[1])).toEqual([512, 768, 1024])
  })

  it('takes the edge it is given', async () => {
    const shown = await pictureTexture(contextWith(sceneWith(new Map([[SIG_A, blobOf(JPEG)]]))), SIG_A, { draw: drawFake, maxEdge: 256 })
    expect(shown?.width).toBe(256)
  })

  it('answers null where there is nothing to show, and never throws', async () => {
    expect(await pictureTexture(contextWith(), SIG_A, { draw: drawFake })).toBeNull()
    expect(drawFake).not.toHaveBeenCalled()
    const held = new Map([[SIG_A, blobOf(JPEG)]])
    expect(await pictureTexture(contextWith(sceneWith(held)), SIG_A, { draw: vi.fn(async () => null) })).toBeNull()
    expect(await pictureTexture(contextWith(sceneWith(held)), SIG_A, { draw: vi.fn(async () => { throw new Error('no') }) })).toBeNull()
  })
})

describe('PictureSlot', () => {
  /** A scene whose answers wait until let go, in any order. */
  const waitingScene = () => {
    const waiting = new Map<string, ((blob: Blob | null) => void)[]>()
    const scene = {
      tier: 'high',
      resource: vi.fn((sig: string) => new Promise<Blob | null>(resolve => waiting.set(sig, [...(waiting.get(sig) ?? []), resolve]))),
    } as unknown as DecorScene
    const answer = async (sig: string, blob: Blob | null = blobOf(JPEG)) => {
      for (const resolve of waiting.get(sig) ?? []) resolve(blob)
      waiting.delete(sig)
      for (let i = 0; i < 20; i++) await Promise.resolve()
    }
    return { scene, answer }
  }

  it('shows the picture asked for and gives the one before back after handing over', async () => {
    const seen: (ShownPicture | null)[] = []
    const held = new Map([[SIG_A, blobOf(JPEG)], [SIG_B, blobOf(PNG)]])
    const slot = new PictureSlot(contextWith(sceneWith(held)), shown => seen.push(shown), { draw: drawFake })
    await slot.set(SIG_A)
    const first = slot.shown!
    expect(first.sig).toBe(SIG_A)
    await slot.set(SIG_B)
    expect(slot.shown?.sig).toBe(SIG_B)
    expect((first.texture as unknown as FakeTexture).destroyed).toBe(1)
    await slot.set('')
    expect(slot.shown).toBeNull()
    expect(seen.map(shown => shown?.sig ?? null)).toEqual([SIG_A, SIG_B, null])
  })

  it('asks once for the picture it already shows', async () => {
    const scene = sceneWith(new Map([[SIG_A, blobOf(JPEG)]]))
    const slot = new PictureSlot(contextWith(scene), () => {}, { draw: drawFake })
    await slot.set(SIG_A)
    await slot.set(SIG_A.toUpperCase())
    expect(scene.resource).toHaveBeenCalledTimes(1)
  })

  it('lets a late answer for a picture no longer wanted go unseen', async () => {
    const { scene, answer } = waitingScene()
    const seen: (string | null)[] = []
    const slot = new PictureSlot(contextWith(scene), shown => seen.push(shown?.sig ?? null), { draw: drawFake })
    const first = slot.set(SIG_A)
    const second = slot.set(SIG_B)
    await answer(SIG_B)
    await answer(SIG_A)
    await Promise.all([first, second])
    expect(seen).toEqual([SIG_B])
    expect(slot.shown?.sig).toBe(SIG_B)
    // The late texture made for SIG_A is given back; the one shown is kept.
    expect(made).toHaveLength(2)
    const stale = made.find(texture => texture !== textureOf(slot.shown))!
    expect(stale.destroyed).toBe(1)
    expect(textureOf(slot.shown).destroyed).toBe(0)
  })

  it('keeps the picture shown when asked back to it before the other one answers', async () => {
    const { scene, answer } = waitingScene()
    const seen: (string | null)[] = []
    const slot = new PictureSlot(contextWith(scene), shown => seen.push(shown?.sig ?? null), { draw: drawFake })
    const first = slot.set(SIG_A)
    await answer(SIG_A)
    await first
    const worn = textureOf(slot.shown)
    const second = slot.set(SIG_B)
    const third = slot.set(SIG_A)
    await answer(SIG_B)
    await Promise.all([second, third])
    expect(seen).toEqual([SIG_A])
    expect(slot.shown?.sig).toBe(SIG_A)
    expect(textureOf(slot.shown)).toBe(worn)
    expect(worn.destroyed).toBe(0)
    // SIG_B's late texture is given back unseen; SIG_A is asked for only once.
    expect(made).toHaveLength(2)
    expect(made.find(texture => texture !== worn)!.destroyed).toBe(1)
    expect(scene.resource).toHaveBeenCalledTimes(2)
  })

  it('asks again for a picture the hive did not hold yet, and shows it when it comes', async () => {
    const held = new Map<string, Blob>()
    const scene = sceneWith(held)
    const seen: (string | null)[] = []
    const slot = new PictureSlot(contextWith(scene), shown => seen.push(shown?.sig ?? null), { draw: drawFake })
    await slot.set(SIG_A)
    expect(slot.shown).toBeNull()
    held.set(SIG_A, blobOf(JPEG))
    await slot.set(SIG_A)
    expect(slot.shown?.sig).toBe(SIG_A)
    expect(scene.resource).toHaveBeenCalledTimes(2)
    expect(seen).toEqual([null, SIG_A])
    // refresh() asks the same way, and asks nothing once it is shown.
    await slot.refresh()
    expect(scene.resource).toHaveBeenCalledTimes(2)
  })

  it('refresh() shows a picture that came after the first ask', async () => {
    const held = new Map<string, Blob>()
    const slot = new PictureSlot(contextWith(sceneWith(held)), () => {}, { draw: drawFake })
    await slot.set(SIG_A)
    held.set(SIG_A, blobOf(JPEG))
    await slot.refresh()
    expect(slot.shown?.sig).toBe(SIG_A)
  })

  it('wears the new tier\'s edge when the tier changes, and gives the old texture back', async () => {
    const scene = sceneWith(new Map([[SIG_A, blobOf(JPEG)]]), 'high') as { tier: DecorScene['tier'] } & DecorScene
    const slot = new PictureSlot(contextWith(scene), () => {}, { draw: drawFake })
    await slot.set(SIG_A)
    const high = slot.shown!
    expect(high.width).toBe(1024)
    scene.tier = 'low'
    await slot.refresh()
    expect(slot.shown?.width).toBe(512)
    expect(textureOf(high).destroyed).toBe(1)
    expect(textureOf(slot.shown).destroyed).toBe(0)
    expect(drawFake.mock.calls.map(call => call[1])).toEqual([1024, 512])
    // Told the same again at the same tier, nothing is asked.
    await slot.set(SIG_A)
    expect(scene.resource).toHaveBeenCalledTimes(2)
  })

  it('keeps the edge it is given whatever the tier', async () => {
    const scene = sceneWith(new Map([[SIG_A, blobOf(JPEG)]]), 'high') as { tier: DecorScene['tier'] } & DecorScene
    const slot = new PictureSlot(contextWith(scene), () => {}, { draw: drawFake, maxEdge: 300 })
    await slot.set(SIG_A)
    scene.tier = 'low'
    await slot.refresh()
    expect(scene.resource).toHaveBeenCalledTimes(1)
    expect(slot.shown?.width).toBe(300)
  })

  it('lets an answer for an old tier go unseen when the tier changed while it was asked', async () => {
    const { scene, answer } = waitingScene()
    const tiered = scene as { tier: DecorScene['tier'] } & DecorScene
    const slot = new PictureSlot(contextWith(scene), () => {}, { draw: drawFake })
    const first = slot.set(SIG_A)
    tiered.tier = 'low'
    const second = slot.set(SIG_A)
    await answer(SIG_A)
    await Promise.all([first, second])
    expect(slot.shown?.width).toBe(512)
    // The 1024 texture made for the old tier's ask is given back unseen.
    expect(made).toHaveLength(2)
    expect(textureOf(slot.shown).destroyed).toBe(0)
    expect(made.find(texture => texture !== textureOf(slot.shown))!.destroyed).toBe(1)
  })

  it('gives everything back when released, and what arrives after', async () => {
    const { scene, answer } = waitingScene()
    const seen: (string | null)[] = []
    const held = new Map([[SIG_A, blobOf(JPEG)]])
    const slot = new PictureSlot(contextWith(sceneWith(held)), shown => seen.push(shown?.sig ?? null), { draw: drawFake })
    await slot.set(SIG_A)
    const shown = slot.shown!
    slot.release()
    expect((shown.texture as unknown as FakeTexture).destroyed).toBe(1)
    expect(slot.shown).toBeNull()

    const late = new PictureSlot(contextWith(scene), shown => seen.push(shown?.sig ?? null), { draw: drawFake })
    const asked = late.set(SIG_B)
    late.release()
    await answer(SIG_B)
    await asked
    await late.set(SIG_A)
    expect(seen).toEqual([SIG_A])
    expect(late.shown).toBeNull()
    // The texture that arrived after release was made, and given back unseen.
    expect(made).toHaveLength(2)
    expect(made[1]).not.toBe(shown.texture)
    expect(made[1].destroyed).toBe(1)
  })

  it('shows nothing for what is not a signature', async () => {
    const scene = sceneWith(new Map())
    const slot = new PictureSlot(contextWith(scene), () => {}, { draw: drawFake })
    await slot.set('photo.jpg')
    expect(scene.resource).not.toHaveBeenCalled()
    expect(slot.shown).toBeNull()
  })
})

// ── show, on a page ───────────────────────────────────────────────────

describe('hivePictureUrls', () => {
  it('is the shell\'s picture URLs over the hive\'s store', async () => {
    const store = {
      getPool: vi.fn(async () => null),
      getResource: vi.fn(async (sig: string) => sig === sigOf(7) ? blobOf(JPEG) : null),
    }
    vi.stubGlobal('ioc', { get: (key: string) => key === '@hypercomb.social/Store' ? store : undefined })
    const created = vi.fn(() => 'blob:picture')
    vi.stubGlobal('URL', Object.assign(Object.create(URL), { createObjectURL: created, revokeObjectURL: vi.fn() }))
    const urls = hivePictureUrls()
    expect(urls).toBeInstanceOf(PictureUrls)
    expect(await urls.urlFor(sigOf(7), true)).toBe('blob:picture')
    expect(store.getResource).toHaveBeenCalledWith(sigOf(7))
    urls.dispose()
  })
})
