// @vitest-environment node
//
// scripts/journal-harness/raster.spec.ts
//
// The raster the measures and the sheet stand on, and the ground a still is
// laid over. Every image here is made by hand.

import { describe, expect, it } from 'vitest'
import { paintGround, parseCssColor } from './ground.js'
import {
  blank, clampBox, coverage, fillBox, fitInside, flatten, opaque, paste, resize, scaleBox,
  type Raster, type Rgba,
} from './raster.js'

const at = (raster: Raster, x: number, y: number): number[] =>
  [...raster.data.subarray((y * raster.width + x) * 4, (y * raster.width + x) * 4 + 4)]

const RED: Rgba = [255, 0, 0, 255]
const WHITE: Rgba = [255, 255, 255, 255]

describe('a raster', () => {
  it('starts clear, or filled with one colour', () => {
    expect(at(blank(2, 2), 1, 1)).toEqual([0, 0, 0, 0])
    expect(at(blank(2, 2, RED), 1, 1)).toEqual([255, 0, 0, 255])
    expect(blank(3, 2).data.length).toBe(24)
  })

  it('cuts a box to whole pixels inside it', () => {
    const raster = blank(10, 10)
    expect(clampBox(raster, { x: -5, y: 2.4, width: 8, height: 100 })).toEqual({ x: 0, y: 2, width: 3, height: 8 })
    expect(clampBox(raster, { x: 20, y: 20, width: 5, height: 5 })).toEqual({ x: 10, y: 10, width: 0, height: 0 })
  })

  it('scales a box from CSS pixels to a still\'s own', () => {
    expect(scaleBox({ x: 1, y: 2, width: 3, height: 4 }, 2)).toEqual({ x: 2, y: 4, width: 6, height: 8 })
  })

  it('fills a box, cut to the raster', () => {
    const raster = blank(4, 4)
    fillBox(raster, { x: 2, y: 2, width: 10, height: 10 }, RED)
    expect(at(raster, 3, 3)).toEqual([255, 0, 0, 255])
    expect(at(raster, 2, 2)).toEqual([255, 0, 0, 255])
    expect(at(raster, 1, 2)).toEqual([0, 0, 0, 0])
  })

  it('lays a still over a flat ground as the browser does', () => {
    const still = blank(3, 1)
    fillBox(still, { x: 0, y: 0, width: 1, height: 1 }, WHITE)
    fillBox(still, { x: 1, y: 0, width: 1, height: 1 }, [255, 255, 255, 128])
    const seen = flatten(still, [0, 0, 100])
    expect(at(seen, 0, 0)).toEqual([255, 255, 255, 255])
    // Half white over the ground: halfway there, and opaque.
    expect(at(seen, 1, 0)).toEqual([128, 128, 178, 255])
    // Nothing drawn: the ground alone.
    expect(at(seen, 2, 0)).toEqual([0, 0, 100, 255])
    expect(opaque(seen)).toBe(true)
  })

  it('lays a still over a painted ground of its own size, and refuses another size', () => {
    const still = blank(2, 1)
    const ground = blank(2, 1, [10, 20, 30, 255])
    fillBox(ground, { x: 1, y: 0, width: 1, height: 1 }, [200, 100, 50, 255])
    expect(at(flatten(still, ground), 1, 0)).toEqual([200, 100, 50, 255])
    expect(() => flatten(still, blank(3, 1))).toThrow(/ground is 3x1/)
  })

  it('makes a still smaller by averaging, so a thin line dims and does not vanish', () => {
    const raster = blank(4, 4, [0, 0, 0, 255])
    fillBox(raster, { x: 0, y: 0, width: 4, height: 1 }, WHITE)
    const small = resize(raster, 2, 2)
    expect(at(small, 0, 0)).toEqual([128, 128, 128, 255])
    expect(at(small, 0, 1)).toEqual([0, 0, 0, 255])
  })

  it('weights colour by alpha when it averages, and repeats pixels when it grows', () => {
    const raster = blank(2, 1)
    fillBox(raster, { x: 0, y: 0, width: 1, height: 1 }, RED)
    // One red pixel and one clear one: red at half strength, never dark red.
    expect(at(resize(raster, 1, 1), 0, 0)).toEqual([255, 0, 0, 128])
    const big = resize(raster, 4, 2)
    expect(at(big, 1, 1)).toEqual([255, 0, 0, 255])
    expect(at(big, 3, 0)).toEqual([0, 0, 0, 0])
  })

  it('fits a shape inside a frame without stretching it', () => {
    expect(fitInside(1920, 1080, { width: 560, height: 420 })).toEqual({ width: 560, height: 315 })
    expect(fitInside(375, 812, { width: 560, height: 420 })).toEqual({ width: 194, height: 420 })
  })

  it('pastes a piece, dropping what falls outside', () => {
    const onto = blank(4, 4)
    paste(onto, blank(3, 3, RED), 2, -1)
    expect(at(onto, 2, 0)).toEqual([255, 0, 0, 255])
    expect(at(onto, 3, 1)).toEqual([255, 0, 0, 255])
    expect(at(onto, 1, 0)).toEqual([0, 0, 0, 0])
    expect(at(onto, 2, 2)).toEqual([0, 0, 0, 0])
    paste(onto, blank(2, 2, WHITE), -1, 3)
    expect(at(onto, 0, 3)).toEqual([255, 255, 255, 255])
  })

  it('says how much of itself is drawn, and whether anything shows through', () => {
    const raster = blank(2, 2)
    fillBox(raster, { x: 0, y: 0, width: 1, height: 1 }, [9, 9, 9, 1])
    expect(coverage(raster)).toBe(0.25)
    expect(opaque(raster)).toBe(false)
    expect(coverage(blank(0, 0))).toBe(0)
  })
})

describe('a CSS colour', () => {
  it('is read in the forms a browser computes and a file writes', () => {
    expect(parseCssColor('rgb(42, 28, 18)')).toEqual([42, 28, 18, 255])
    expect(parseCssColor('rgba(0, 0, 0, 0)')).toEqual([0, 0, 0, 0])
    expect(parseCssColor('rgba(58, 42, 28, 0.5)')).toEqual([58, 42, 28, 128])
    expect(parseCssColor('rgb(58 42 28 / 50%)')).toEqual([58, 42, 28, 128])
    expect(parseCssColor('#f8f3e8')).toEqual([248, 243, 232, 255])
    expect(parseCssColor('#fff')).toEqual([255, 255, 255, 255])
    expect(parseCssColor('#11223380')).toEqual([17, 34, 51, 128])
    expect(parseCssColor('transparent')).toEqual([0, 0, 0, 0])
    expect(parseCssColor('papayawhip')).toBeNull()
  })
})

describe('the ground behind the canvas', () => {
  it('is the browser\'s own white when the scene names none', () => {
    const ground = paintGround({ color: 'rgba(0, 0, 0, 0)', image: 'none' }, 2, 2)
    expect(ground.exact).toBe(true)
    expect(at(ground.raster, 1, 1)).toEqual([255, 255, 255, 255])
  })

  it('is a flat colour when the scene names one', () => {
    const ground = paintGround({ color: 'rgb(248, 243, 232)', image: 'none' }, 2, 2)
    expect(ground.exact).toBe(true)
    expect(at(ground.raster, 0, 1)).toEqual([248, 243, 232, 255])
  })

  // The scene's dim room, as Chromium reports the host's background-image.
  const ROOM = 'radial-gradient(at 50% 55%, rgb(42, 28, 18) 0%, rgb(18, 11, 7) 60%, rgb(7, 4, 3) 100%)'

  it('paints the scene\'s radial room: its middle, its 60% ring and its far corner', () => {
    const ground = paintGround({ color: 'rgba(0, 0, 0, 0)', image: ROOM }, 100, 100)
    expect(ground.exact).toBe(true)
    // The middle of the ellipse sits at 50% across, 55% down.
    expect(at(ground.raster, 50, 55)).toEqual([42, 28, 18, 255])
    // 60% of the way along the horizontal radius (the farthest corner's
    // ellipse: half the width times the square root of two).
    expect(at(ground.raster, 92, 54)).toEqual([18, 11, 7, 255])
    // The far corner is the last stop.
    expect(at(ground.raster, 0, 0)).toEqual([7, 4, 3, 255])
    expect(opaque(ground.raster)).toBe(true)
  })

  it('reads the gradient as it is written in a stylesheet too', () => {
    const written = 'radial-gradient(ellipse at 50% 55%,#2a1c12 0%,#120b07 60%,#070403 100%)'
    const a = paintGround({ color: 'transparent', image: written }, 40, 30)
    const b = paintGround({ color: 'transparent', image: ROOM }, 40, 30)
    expect(a.exact).toBe(true)
    expect([...a.raster.data]).toEqual([...b.raster.data])
  })

  it('spreads stops that have no place of their own, and centres a gradient with no place', () => {
    const ground = paintGround({ color: 'transparent', image: 'radial-gradient(rgb(0, 0, 0), rgb(100, 100, 100), rgb(200, 200, 200))' }, 101, 101)
    expect(at(ground.raster, 50, 50)).toEqual([0, 0, 0, 255])
    const edge = at(ground.raster, 0, 0)[0]!
    expect(edge).toBeGreaterThan(190)
  })

  it('says so when the background is one it does not paint', () => {
    const linear = paintGround({ color: 'rgb(1, 2, 3)', image: 'linear-gradient(rgb(0, 0, 0), rgb(9, 9, 9))' }, 2, 2)
    expect(linear.exact).toBe(false)
    expect(at(linear.raster, 0, 0)).toEqual([1, 2, 3, 255])
    const circle = paintGround({ color: 'transparent', image: 'radial-gradient(circle at 50% 50%, rgb(0, 0, 0) 0%, rgb(9, 9, 9) 100%)' }, 4, 4)
    expect(circle.exact).toBe(false)
  })
})
