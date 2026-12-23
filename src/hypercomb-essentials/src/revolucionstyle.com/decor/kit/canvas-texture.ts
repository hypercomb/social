// revolucionstyle.com/decor/kit/canvas-texture.ts
//
// A PICTURE PAINTED ON A CANVAS, WORN AS A TEXTURE.
//
// Every surface of an artifact is painted at the moment it is made: a leaf, a
// band, a sheet of parchment, the face of a seal. The painting is the
// artifact's own; what is the same every time is the canvas it is painted on
// and the way that canvas becomes a texture. That part lives here.
//
// The library is LENT, as it is to the artifact (`DecorContext`): the helpers
// take the artifact's context as it stands and import nothing that runs.
//
// What is made here is the artifact's to give back. Keep each texture
// (dispose.ts, `Owned.texture`) so it is released with its canvas.

import type { Texture } from 'pixi.js'

export type Ctx2D = CanvasRenderingContext2D

/** As much of what an artifact is lent as a picture needs. An artifact hands
 *  over its whole context. */
export interface LentPixi {
  readonly pixi: typeof import('pixi.js')
}

/** A canvas and the brush for it. */
export interface PaintCanvas {
  readonly canvas: HTMLCanvasElement
  readonly ctx: Ctx2D
}

/** A clear canvas of this size, ready to paint on. */
export function blankCanvas(width: number, height: number): PaintCanvas {
  const made = document.createElement('canvas')
  made.width = width
  made.height = height
  return { canvas: made, ctx: made.getContext('2d')! }
}

export interface CanvasTextureOptions {
  /** The picture tiles, so it wraps a turned shape without an edge. Left out,
   *  it does. False for a picture with an edge of its own: a page, a seal's
   *  face, a mote of smoke. */
  readonly repeat?: boolean
  /** How sharp it stays seen edge on, 1 (not at all) to 16. Left out, 8. */
  readonly anisotropy?: number
}

/**
 * The texture that shows `surface`: smoothed, and with smaller copies made
 * for when it is seen from far off.
 *
 * It shows the canvas as it was when last told. Paint on the canvas again and
 * say so with `refreshTexture`.
 */
export function canvasTexture({ pixi }: LentPixi, surface: HTMLCanvasElement, options: CanvasTextureOptions = {}): Texture {
  return new pixi.Texture({
    source: new pixi.CanvasSource({
      resource: surface,
      autoGenerateMipmaps: true,
      scaleMode: 'linear',
      mipmapFilter: 'linear',
      maxAnisotropy: options.anisotropy ?? 8,
      addressMode: (options.repeat ?? true) ? 'repeat' : 'clamp-to-edge',
    }),
  })
}

/**
 * A texture painted once: a canvas of this size, `paint` run on it, and the
 * texture that shows the result. `paint` is given the size back so one painter
 * serves more than one size.
 */
export function paintedTexture(
  lent: LentPixi,
  width: number,
  height: number,
  paint: (ctx: Ctx2D, width: number, height: number) => void,
  options?: CanvasTextureOptions,
): Texture {
  const made = blankCanvas(width, height)
  paint(made.ctx, width, height)
  return canvasTexture(lent, made.canvas, options)
}

/** The canvas under `texture` was painted on again: show what it holds now. */
export function refreshTexture(texture: Texture): void {
  texture.source.update()
}
