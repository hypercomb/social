// revolucionstyle.com/decor/kit/parts/band/band-relief.spec.ts
//
// A BAND'S RELIEF IS DERIVED FROM ITS PICTURE (band-relief.ts), and a band of
// one's own is laid once round and never stretched (band-own.ts). Proved on
// plain arrays: what is gilt stands, what is fine stands, plain paper lies
// flat, the seam at the back is a step, the same picture gives the same maps,
// and a picture of any proportions keeps them. What it looks like is proved
// by pictures of the live journal, not here.

import { describe, expect, it } from 'vitest'
import * as seam from './band.js'
import { OWN_BAND, OwnBand, ownBandFit, ownBandPaper, ownBandTall } from './band-own.js'
import { BAND_FOIL, BAND_PAPER, BAND_RELIEF, BAND_SEAM, bandFoil, bandHeights, bandMapSizes, bandNormals, giltOf, seamAt } from './band-relief.js'

const W = 256, H = 76
const PAPER = [20, 18, 16] as const, GOLD = [214, 170, 60] as const, CREAM = [238, 230, 208] as const

/** A picture of plain paper, with what `paint` puts on it. */
function picture(paper: readonly [number, number, number], paint?: (set: (x: number, y: number, rgb: readonly [number, number, number]) => void) => void): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4)
  for (let i = 0; i < W * H; i++) out.set([...paper, 255], i * 4)
  paint?.((x, y, rgb) => out.set([...rgb, 255], (y * W + x) * 4))
  return out
}
/** A gilt bar across the seal, clear of the seam. */
const barred = picture(PAPER, set => { for (let y = 30; y < 46; y++) for (let x = 100; x < 156; x++) set(x, y, GOLD) })
const at = (x: number, y: number): number => y * W + x

describe('the band part offers its relief and a band of one\'s own through its one seam', () => {
  it('exports them from band.ts', () => {
    for (const name of ['BAND_RELIEF', 'BAND_SEAM', 'BAND_FOIL', 'BAND_PAPER', 'bandHeights', 'bandNormals', 'bandFoil', 'spreadBandRelief', 'paintBandSeam', 'OwnBand', 'OWN_BAND', 'ownBandTall', 'ownBandFit', 'ownBandPaper', 'paintOwnBand']) {
      expect(seam, name).toHaveProperty(name)
    }
  })
  it('has a recipe for each kind of band, every number within reason', () => {
    expect(Object.keys(BAND_RELIEF).sort()).toEqual(['hive', 'maker', 'own', 'second'])
    for (const recipe of Object.values(BAND_RELIEF)) {
      expect(recipe.gilt).toBeGreaterThan(0)
      expect(recipe.gilt).toBeLessThanOrEqual(1)
      expect(recipe.fine).toBeGreaterThanOrEqual(0)
      expect(recipe.fine).toBeLessThanOrEqual(1)
      expect(recipe.depth).toBeGreaterThan(0)
      expect(recipe.foil).toBeGreaterThan(0)
      expect(recipe.foil).toBeLessThanOrEqual(1)
    }
    // A photograph is embossed more softly than a print the house painted: its grain is never a pit.
    expect(BAND_RELIEF.own.soft).toBeGreaterThan(BAND_RELIEF.hive.soft)
    expect(BAND_PAPER.lift).toBeGreaterThan(0.03)
    expect(BAND_PAPER.shoulder).toBeGreaterThan(0)
  })
})

describe('what is gilt and what is fine stands off the paper', () => {
  it('reads gold as gilt, and paper, black, white and a wine red as none', () => {
    expect(giltOf(GOLD[0], GOLD[2])).toBeGreaterThan(0.6)
    for (const [r, , b] of [PAPER, CREAM, [0, 0, 0], [255, 255, 255], [109, 20, 32]] as const) expect(giltOf(r, b)).toBeLessThan(0.15)
  })
  it('lifts the gilt bar and leaves the paper round it flat', () => {
    const high = bandHeights(barred, W, H, BAND_RELIEF.hive)
    expect(high[at(128, 38)]!).toBeGreaterThan(0.6)
    expect(high[at(128, 8)]!).toBeLessThan(0.05)
    expect(high[at(60, 38)]!).toBeLessThan(0.05)
  })
  it('lifts a fine dark line on pale paper, with no gilt in it', () => {
    const lined = picture(CREAM, set => { for (let x = 90; x < 170; x++) for (let y = 37; y < 40; y++) set(x, y, [30, 24, 20]) })
    const high = bandHeights(lined, W, H, BAND_RELIEF.own)
    expect(high[at(128, 38)]!).toBeGreaterThan(high[at(128, 20)]! + 0.1)
  })
  it('is the same for the same picture, and never reads a pixel of grain as a pit', () => {
    expect([...bandHeights(barred, W, H, BAND_RELIEF.hive)]).toEqual([...bandHeights(barred, W, H, BAND_RELIEF.hive)])
    let seed = 7
    const grainy = picture(CREAM, set => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { seed = (seed * 1664525 + 1013904223) >>> 0; const n = ((seed >>> 24) - 128) / 128 * 5; set(x, y, [238 + n, 230 + n, 208 + n]) } })
    const high = bandHeights(grainy, W, H, BAND_RELIEF.own)
    let most = 0
    for (let y = 0; y < H; y++) for (let x = 40; x < W - 40; x++) most = Math.max(most, high[at(x, y)]!)
    expect(most).toBeLessThan(0.03)
  })
})

describe('the seam at the back', () => {
  it('stands a step up from the wrap to where the over end stops, and is flat at the seal', () => {
    expect(seamAt(0.001)).toBe(BAND_SEAM.lift)
    expect(seamAt(BAND_SEAM.at + 0.01)).toBe(0)
    expect(seamAt(0.5)).toBe(0)
    // Eased back up before the wrap: no second step.
    expect(seamAt(1 - BAND_SEAM.ramp / 2)).toBeGreaterThan(0)
    expect(seamAt(1 - BAND_SEAM.ramp / 2)).toBeLessThan(BAND_SEAM.lift)
    expect(seamAt(0.9999)).toBeCloseTo(BAND_SEAM.lift, 2)
  })
  it('is in every band\'s heights, plain paper included', () => {
    const high = bandHeights(picture(PAPER), W, H, BAND_RELIEF.second)
    expect(high[at(2, 38)]!).toBeGreaterThan(0.3)
    expect(high[at(128, 38)]!).toBe(0)
  })
})

describe('the normal map and the foil', () => {
  it('is flat where the heights are flat and leans off every edge of what stands', () => {
    const high = bandHeights(barred, W, H, BAND_RELIEF.hive)
    const normal = bandNormals(high, W, H, BAND_RELIEF.hive.depth)
    const px = (x: number, y: number): number[] => [...normal.slice(at(x, y) * 4, at(x, y) * 4 + 4)]
    expect(px(60, 10)).toEqual([128, 128, 255, 255])
    expect(px(128, 38)).toEqual([128, 128, 255, 255])
    // Its left edge leans left (red under the middle), its right edge right; its top leans up (green over the middle).
    expect(px(100, 38)[0]!).toBeLessThan(118)
    expect(px(155, 38)[0]!).toBeGreaterThan(138)
    expect(px(128, 30)[1]!).toBeGreaterThan(138)
    expect(px(128, 45)[1]!).toBeLessThan(118)
  })
  it('is as steep at twice the size', () => {
    const lean = (scale: number): number => {
      const w = W * scale, h = H * scale, rgba = new Uint8ClampedArray(w * h * 4)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba.set(x >= 100 * scale && x < 156 * scale && y >= 30 * scale && y < 46 * scale ? [...GOLD, 255] : [...PAPER, 255], (y * w + x) * 4)
      const normal = bandNormals(bandHeights(rgba, w, h, BAND_RELIEF.hive), w, h, BAND_RELIEF.hive.depth)
      let least = 128
      for (let x = 90 * scale; x < 110 * scale; x++) least = Math.min(least, normal[(38 * scale * w + x) * 4]!)
      return least
    }
    expect(Math.abs(lean(1) - lean(2))).toBeLessThan(14)
  })
  it('writes foil for the road it is lit by: smooth metal where it is gilt, rough paper elsewhere', () => {
    const full = bandFoil(barred, W, H, BAND_RELIEF.hive, 'full')
    expect(full.length).toBe(W * H * 4)
    const gilt = at(128, 38), paper = at(20, 8)
    expect(full[gilt * 4 + 1]! / 255).toBeLessThan(BAND_FOIL.paper - 0.2)
    expect(full[gilt * 4 + 2]! / 255).toBeGreaterThan(0.5)
    expect(full[paper * 4 + 1]! / 255).toBeCloseTo(BAND_FOIL.paper, 1)
    expect(full[paper * 4 + 2]).toBe(0)
    const plain = bandFoil(barred, W, H, BAND_RELIEF.hive, 'plain')
    expect(plain[gilt * 4]!).toBeGreaterThan(150)
    expect(plain[paper * 4]).toBe(0)
    // Its maps are smaller than its print: seen small, two fifths and an eighth; near, its relief as fine as its print.
    expect(bandMapSizes(1024, 304, 'small')).toEqual({ normal: [410, 122], foil: [128, 38] })
    expect(bandMapSizes(2048, 608, 'fine')).toEqual({ normal: [2048, 608], foil: [1024, 304] })
  })
})

describe('a band of one\'s own goes once round and is never stretched', () => {
  const AROUND = 6.2
  it('is as tall as its picture makes it on this roll, within what a band may be', () => {
    expect(ownBandTall(3.5, AROUND)).toBeCloseTo(AROUND / 3.5, 6)
    expect(ownBandTall(1, AROUND)).toBe(OWN_BAND.tall.most)
    expect(ownBandTall(40, AROUND)).toBe(OWN_BAND.tall.least)
    expect(ownBandTall(0, AROUND)).toBe(OWN_BAND.tall.most)
    expect(OWN_BAND.tall.least).toBeLessThan(OWN_BAND.tall.most)
  })
  it('lies at one scale both ways with its middle at the seal, whatever its proportions', () => {
    for (const [pw, ph] of [[1400, 400], [600, 600], [3000, 200], [200, 900]] as const) {
      const tall = ownBandTall(pw / ph, AROUND), bw = 1024, bh = Math.round(bw * tall / AROUND)
      const fit = ownBandFit(bw, bh, pw, ph)
      expect(fit.w / fit.h).toBeCloseTo(pw / ph, 6)
      expect(fit.x + fit.w / 2).toBeCloseTo(bw / 2, 6)
      expect(fit.y + fit.h / 2).toBeCloseTo(bh / 2, 6)
      expect(fit.w).toBeLessThanOrEqual(bw + 1e-6)
      expect(fit.h).toBeLessThanOrEqual(bh + 1e-6)
    }
  })
  it('reads its paper from the picture\'s two ends, not from its middle', () => {
    const framed = picture(CREAM, set => { for (let y = 0; y < H; y++) for (let x = 40; x < W - 40; x++) set(x, y, [109, 20, 32]) })
    expect(ownBandPaper(framed, W, H)).toEqual([...CREAM])
  })
  it('keeps only the picture last told, and holds none where there is none to show', async () => {
    const asked: string[] = []
    let came = 0
    const a = 'a'.repeat(64), b = 'b'.repeat(64)
    const waits = new Map<string, (canvas: HTMLCanvasElement | null) => void>()
    const band = new OwnBand((sig) => { asked.push(sig); return new Promise(resolve => waits.set(sig, resolve)) }, () => { came++ })
    band.tell('not a signature')
    band.tell(undefined)
    expect(asked).toEqual([])
    expect(band.picture).toBeNull()
    band.tell(a)
    band.tell(a)
    band.tell(b)
    expect(asked).toEqual([a, b])
    // The first arrives late and is dropped unseen; a picture that cannot be drawn is nobody's trouble.
    waits.get(a)!(null)
    waits.get(b)!(null)
    await Promise.resolve(); await Promise.resolve()
    expect(band.picture).toBeNull()
    expect(came).toBe(0)
    expect(band.wanted).toBe(b)
    band.tell('')
    expect(band.wanted).toBe('')
    band.dispose()
  })
})
