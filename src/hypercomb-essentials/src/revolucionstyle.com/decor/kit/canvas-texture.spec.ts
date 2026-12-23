import { afterEach, describe, expect, it, vi } from 'vitest'
import { blankCanvas, canvasTexture, paintedTexture, refreshTexture, type Ctx2D } from './canvas-texture.js'

// ── a pretend library ─────────────────────────────────────────────────
// The helpers are lent their library, so a spec lends them one that only
// writes down what it was asked for.

class FakeSource {
  updates = 0
  constructor(readonly options: Record<string, unknown>) {}
  update(): void { this.updates++ }
}

class FakeTexture {
  readonly source: FakeSource
  constructor(options: { source: FakeSource }) { this.source = options.source }
}

const pixi = { Texture: FakeTexture, CanvasSource: FakeSource } as unknown as typeof import('pixi.js')
const lent = { pixi }

/** What the texture's source was made with. */
const asked = (texture: unknown): Record<string, unknown> => (texture as FakeTexture).source.options

/** jsdom has canvases but no brush for them, so the brush is pretended. */
const pretendBrush = (): Ctx2D => {
  const brush = { pretend: true } as unknown as Ctx2D
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(brush as never)
  return brush
}

afterEach(() => vi.restoreAllMocks())

describe('blankCanvas', () => {
  it('makes a canvas of the size asked, with its brush', () => {
    const brush = pretendBrush()
    const made = blankCanvas(512, 64)
    expect(made.canvas).toBeInstanceOf(HTMLCanvasElement)
    expect(made.canvas.width).toBe(512)
    expect(made.canvas.height).toBe(64)
    expect(made.ctx).toBe(brush)
    expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalledWith('2d')
  })

  it('makes a new canvas every time', () => {
    pretendBrush()
    expect(blankCanvas(8, 8).canvas).not.toBe(blankCanvas(8, 8).canvas)
  })
})

describe('canvasTexture', () => {
  const surface = document.createElement('canvas')

  it('shows the canvas smoothed, with smaller copies, tiling, the way the artifacts ask', () => {
    const texture = canvasTexture(lent, surface)
    expect(texture).toBeInstanceOf(FakeTexture)
    expect(asked(texture)).toEqual({
      resource: surface,
      autoGenerateMipmaps: true,
      scaleMode: 'linear',
      mipmapFilter: 'linear',
      maxAnisotropy: 8,
      addressMode: 'repeat',
    })
    expect(asked(texture).resource).toBe(surface)
  })

  it('stops at its edge when it is not to repeat', () => {
    expect(asked(canvasTexture(lent, surface, { repeat: false })).addressMode).toBe('clamp-to-edge')
    expect(asked(canvasTexture(lent, surface, { repeat: true })).addressMode).toBe('repeat')
  })

  it('is as sharp edge on as it is asked to be', () => {
    expect(asked(canvasTexture(lent, surface, { anisotropy: 1 })).maxAnisotropy).toBe(1)
    expect(asked(canvasTexture(lent, surface, { anisotropy: 16 })).maxAnisotropy).toBe(16)
  })

  it('takes the whole of what an artifact is lent', () => {
    const context = { pixi, p3d: {} as typeof import('@pixi/3d') }
    expect(canvasTexture(context, surface)).toBeInstanceOf(FakeTexture)
  })

  it('makes a texture of its own each time, on a source of its own', () => {
    const a = canvasTexture(lent, surface), b = canvasTexture(lent, surface)
    expect(a).not.toBe(b)
    expect(a.source).not.toBe(b.source)
  })
})

describe('paintedTexture', () => {
  it('paints a canvas of the size asked, and only then makes the texture of it', () => {
    const brush = pretendBrush()
    const order: string[] = []
    class WatchedSource extends FakeSource {
      constructor(options: Record<string, unknown>) { super(options); order.push('texture') }
    }
    const watched = { pixi: { Texture: FakeTexture, CanvasSource: WatchedSource } as unknown as typeof import('pixi.js') }
    const paint = vi.fn(() => { order.push('paint') })

    const texture = paintedTexture(watched, 1024, 304, paint)

    expect(order).toEqual(['paint', 'texture'])
    expect(paint).toHaveBeenCalledTimes(1)
    expect(paint).toHaveBeenCalledWith(brush, 1024, 304)
    const canvas = asked(texture).resource as HTMLCanvasElement
    expect(canvas.width).toBe(1024)
    expect(canvas.height).toBe(304)
    expect(asked(texture).addressMode).toBe('repeat')
  })

  it('passes on how the texture is to be shown', () => {
    pretendBrush()
    const texture = paintedTexture(lent, 64, 64, () => undefined, { repeat: false, anisotropy: 1 })
    expect(asked(texture).addressMode).toBe('clamp-to-edge')
    expect(asked(texture).maxAnisotropy).toBe(1)
  })

  it('serves a painter that only wants the brush', () => {
    const brush = pretendBrush()
    let given: Ctx2D | undefined
    paintedTexture(lent, 128, 128, ctx => { given = ctx })
    expect(given).toBe(brush)
  })
})

describe('refreshTexture', () => {
  it('tells the texture its canvas was painted again, once', () => {
    const texture = canvasTexture(lent, document.createElement('canvas'))
    const source = texture.source as unknown as FakeSource
    expect(source.updates).toBe(0)
    refreshTexture(texture)
    expect(source.updates).toBe(1)
    refreshTexture(texture)
    expect(source.updates).toBe(2)
  })
})
