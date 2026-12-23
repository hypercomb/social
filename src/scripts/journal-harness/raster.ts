// scripts/journal-harness/raster.ts
//
// A STILL, AS NUMBERS. Every measure and the contact sheet work on this one
// shape: width, height, and RGBA bytes a row at a time from the top. No
// browser and no canvas, so the measures are pure and their specs run on
// images made by hand.

export interface Raster {
  readonly width: number
  readonly height: number
  /** RGBA, 8 bits a channel, rows top to bottom. Alpha is NOT premultiplied. */
  readonly data: Uint8Array
}

/** A rectangle of a raster, in its own pixels. */
export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export type Rgb = readonly [number, number, number]
export type Rgba = readonly [number, number, number, number]

export function blank(width: number, height: number, fill: Rgba = [0, 0, 0, 0]): Raster {
  const w = Math.max(0, Math.floor(width)), h = Math.max(0, Math.floor(height))
  const data = new Uint8Array(w * h * 4)
  if (fill[0] || fill[1] || fill[2] || fill[3]) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = fill[0]; data[i + 1] = fill[1]; data[i + 2] = fill[2]; data[i + 3] = fill[3]
    }
  }
  return { width: w, height: h, data }
}

/** A box cut to whole pixels that lie inside the raster. May come back empty. */
export function clampBox(raster: Raster, box: Box): Box {
  const x0 = Math.max(0, Math.min(raster.width, Math.round(box.x)))
  const y0 = Math.max(0, Math.min(raster.height, Math.round(box.y)))
  const x1 = Math.max(x0, Math.min(raster.width, Math.round(box.x + box.width)))
  const y1 = Math.max(y0, Math.min(raster.height, Math.round(box.y + box.height)))
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

export function scaleBox(box: Box, by: number): Box {
  return { x: box.x * by, y: box.y * by, width: box.width * by, height: box.height * by }
}

/**
 * Lay a still over what is behind it, as the browser does, and answer an
 * opaque raster. The stage's canvas is clear where nothing is drawn, so a
 * still is only what the participant sees once it is laid over the page's own
 * ground: a single colour, or a raster of the same size (ground.ts).
 */
export function flatten(still: Raster, ground: Raster | Rgb): Raster {
  const solid = Array.isArray(ground) ? (ground as Rgb) : null
  const under = solid ? null : (ground as Raster)
  if (under && (under.width !== still.width || under.height !== still.height)) {
    throw new Error(`flatten: the ground is ${under.width}x${under.height}, the still ${still.width}x${still.height}`)
  }
  const out = blank(still.width, still.height)
  const src = still.data, dst = out.data
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3]! / 255
    const gr = solid ? solid[0] : under!.data[i]!
    const gg = solid ? solid[1] : under!.data[i + 1]!
    const gb = solid ? solid[2] : under!.data[i + 2]!
    dst[i] = Math.round(src[i]! * a + gr * (1 - a))
    dst[i + 1] = Math.round(src[i + 1]! * a + gg * (1 - a))
    dst[i + 2] = Math.round(src[i + 2]! * a + gb * (1 - a))
    dst[i + 3] = 255
  }
  return out
}

/**
 * The raster at another size. Smaller is an area average (every source pixel
 * counts once, so thin lines dim instead of vanishing); larger repeats pixels.
 * Colour and alpha are averaged with alpha as the weight.
 */
export function resize(raster: Raster, width: number, height: number): Raster {
  const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height))
  const out = blank(w, h)
  if (!raster.width || !raster.height) return out
  const sx = raster.width / w, sy = raster.height / h
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.min(raster.height, Math.ceil((y + 1) * sy)))
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.min(raster.width, Math.ceil((x + 1) * sx)))
      let r = 0, g = 0, b = 0, a = 0, n = 0
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * raster.width + xx) * 4
          const alpha = raster.data[i + 3]!
          r += raster.data[i]! * alpha; g += raster.data[i + 1]! * alpha; b += raster.data[i + 2]! * alpha
          a += alpha; n++
        }
      }
      const o = (y * w + x) * 4
      if (a > 0) { out.data[o] = Math.round(r / a); out.data[o + 1] = Math.round(g / a); out.data[o + 2] = Math.round(b / a) }
      out.data[o + 3] = Math.round(a / n)
    }
  }
  return out
}

/** The largest size of the same shape that fits inside a frame. */
export function fitInside(width: number, height: number, frame: { width: number; height: number }): { width: number; height: number } {
  if (!width || !height) return { width: 1, height: 1 }
  const by = Math.min(frame.width / width, frame.height / height)
  return { width: Math.max(1, Math.round(width * by)), height: Math.max(1, Math.round(height * by)) }
}

/** Copy a piece onto a larger raster, its top left at (x, y). Opaque copy:
 *  the piece replaces what was there. Parts that fall outside are dropped. */
export function paste(onto: Raster, piece: Raster, x: number, y: number): void {
  const left = Math.round(x), top = Math.round(y)
  for (let row = 0; row < piece.height; row++) {
    const ty = top + row
    if (ty < 0 || ty >= onto.height) continue
    const from = Math.max(0, -left), to = Math.min(piece.width, onto.width - left)
    if (to <= from) continue
    onto.data.set(
      piece.data.subarray((row * piece.width + from) * 4, (row * piece.width + to) * 4),
      (ty * onto.width + left + from) * 4,
    )
  }
}

export function fillBox(onto: Raster, box: Box, fill: Rgba): void {
  const cut = clampBox(onto, box)
  for (let y = cut.y; y < cut.y + cut.height; y++) {
    for (let x = cut.x; x < cut.x + cut.width; x++) {
      const i = (y * onto.width + x) * 4
      onto.data[i] = fill[0]; onto.data[i + 1] = fill[1]; onto.data[i + 2] = fill[2]; onto.data[i + 3] = fill[3]
    }
  }
}

/** Whether nothing shows through: every pixel is fully opaque. */
export function opaque(raster: Raster): boolean {
  for (let i = 3; i < raster.data.length; i += 4) if (raster.data[i]! < 255) return false
  return true
}

/** The share of a raster's pixels that are not fully clear. */
export function coverage(raster: Raster): number {
  const pixels = raster.width * raster.height
  if (!pixels) return 0
  let drawn = 0
  for (let i = 3; i < raster.data.length; i += 4) if (raster.data[i]! > 0) drawn++
  return drawn / pixels
}
