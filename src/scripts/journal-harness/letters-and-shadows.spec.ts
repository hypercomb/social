// @vitest-environment node
//
// scripts/journal-harness/letters-and-shadows.spec.ts
//
// The readings MS1 sets beside V2 and V5, on rasters made by hand: the size
// of writing (lines, x-height, pitch, tallest letters, and the sizes the
// look's own numbers make of them), the ground under an object's foot, and
// where an artifact's own ink lies.

import { describe, expect, it } from 'vitest'
import {
  LARGE_TEXT_PX, LOOK, SMALLEST_TEXT_PX, TALL_LETTER_SHARE,
  foot, handSize, headerSize, inkBox, letters, textClass,
} from './letters-and-shadows.js'
import { blank, fillBox, flatten, type Raster, type Rgb, type Rgba } from './raster.js'

const PAPER: Rgba = [240, 236, 226, 255]
const INK: Rgba = [30, 26, 22, 255]

/** One line of hand-made writing: letters 4 wide with 2 of air, an x-band
 *  `xHeight` tall from `top`, every fourth letter with an ascender `rise`
 *  above it and every fifth with a descender below. */
function writeLine(onto: Raster, top: number, xHeight: number, rise: number, from = 10, to = 170, ink: Rgba = INK): void {
  for (let x = from, n = 0; x + 4 <= to; x += 6, n++) {
    fillBox(onto, { x, y: top, width: 4, height: xHeight }, ink)
    if (n % 4 === 0) fillBox(onto, { x, y: top - rise, width: 1, height: rise }, ink)
    if (n % 5 === 0) fillBox(onto, { x: x + 3, y: top + xHeight, width: 1, height: 4 }, ink)
  }
}

describe('letters, the size of writing', () => {
  it('finds each line, its x-height, the pitch and the tallest letters', () => {
    const page = blank(200, 120, PAPER)
    writeLine(page, 20, 6, 6)
    writeLine(page, 42, 6, 6)
    writeLine(page, 64, 6, 6)
    const m = letters(page, { x: 0, y: 0, width: 200, height: 120 })
    expect(m.lines).toBe(3)
    expect(m.xHeight).toBe(6)
    expect(m.pitch).toBe(22)
    // From the ascenders' tops (row 14) to the baseline (row 25).
    expect(m.tallest).toBe(12)
    expect(m.polarity).toBe('dark-on-light')
  })

  it('does not count a rule under a line as a line of writing', () => {
    const page = blank(200, 80, PAPER)
    writeLine(page, 20, 8, 6)
    fillBox(page, { x: 10, y: 40, width: 160, height: 1 }, INK)
    fillBox(page, { x: 10, y: 50, width: 160, height: 2 }, INK)
    const m = letters(page, { x: 0, y: 0, width: 200, height: 80 })
    expect(m.lines).toBe(1)
    expect(m.xHeight).toBe(8)
    expect(m.pitch).toBeNull()
  })

  it('keeps two lines apart where their descenders and ascenders touch', () => {
    const page = blank(200, 80, PAPER)
    writeLine(page, 20, 6, 6)
    // The next line's ascenders meet this line's descenders: one band of ink.
    writeLine(page, 36, 6, 6)
    const m = letters(page, { x: 0, y: 0, width: 200, height: 80 })
    expect(m.lines).toBe(2)
    expect(m.xHeight).toBe(6)
    expect(m.pitch).toBe(16)
  })

  it('reads light writing on a dark ground', () => {
    const page = blank(200, 60, INK)
    writeLine(page, 20, 5, 5, 10, 170, PAPER)
    const m = letters(page, { x: 0, y: 0, width: 200, height: 60 })
    expect(m.polarity).toBe('light-on-dark')
    expect(m.lines).toBe(1)
    expect(m.xHeight).toBe(5)
  })

  it('finds no line on bare paper, grain and all', () => {
    const page = blank(120, 60, PAPER)
    for (let x = 0; x < 120; x += 7) fillBox(page, { x, y: (x * 3) % 60, width: 1, height: 1 }, [228, 224, 214, 255])
    expect(letters(page, { x: 0, y: 0, width: 120, height: 60 })).toMatchObject({ lines: 0, xHeight: null, pitch: null, tallest: null })
  })

  it('does not read writing too faint to measure', () => {
    const page = blank(200, 60, PAPER)
    writeLine(page, 20, 6, 6, 10, 170, [204, 200, 190, 255])
    expect(letters(page, { x: 0, y: 0, width: 200, height: 60 }).lines).toBe(0)
    writeLine(page, 20, 6, 6, 10, 170, [150, 146, 136, 255])
    expect(letters(page, { x: 0, y: 0, width: 200, height: 60 }).lines).toBe(1)
  })

  it('answers nothing for a box outside the still', () => {
    expect(letters(blank(10, 10, PAPER), { x: 20, y: 20, width: 5, height: 5 }).lines).toBe(0)
  })
})

describe('the sizes the look\'s own numbers make of a reading', () => {
  it('sizes the sheet\'s hand by its pitch over the look\'s line height for the hand', () => {
    expect(handSize({ lines: 8, xHeight: 6, pitch: 22.5, tallest: 10, polarity: 'dark-on-light' })).toBeCloseTo(22.5 / LOOK.handLine)
    expect(handSize({ lines: 8, xHeight: 6, pitch: 45, tallest: 10, polarity: 'dark-on-light' }, 2)).toBeCloseTo(22.5 / LOOK.handLine)
    expect(handSize({ lines: 1, xHeight: 6, pitch: null, tallest: 10, polarity: 'dark-on-light' })).toBeNull()
  })

  it('sizes the header by its tallest letters, about', () => {
    expect(headerSize({ lines: 1, xHeight: 16, pitch: null, tallest: 25, polarity: 'dark-on-light' })).toBeCloseTo(25 / TALL_LETTER_SHARE)
    expect(headerSize({ lines: 0, xHeight: null, pitch: null, tallest: null, polarity: 'dark-on-light' })).toBeNull()
  })

  it('holds text as large only from the look\'s large size up', () => {
    expect(SMALLEST_TEXT_PX).toBe(13)
    expect(LARGE_TEXT_PX).toBe(24)
    expect(textClass(LARGE_TEXT_PX)).toBe('large')
    expect(textClass(LARGE_TEXT_PX - 0.1)).toBe('body')
    expect(textClass(null)).toBe('body')
  })
})

describe('foot, the ground under a resting object', () => {
  const GROUND: Rgb = [248, 243, 232]
  const groundOf = (w: number, h: number): Raster => blank(w, h, [...GROUND, 255])
  /** A clear canvas with an opaque object at (20..80, 20..40). */
  function stillWith(shadow: Rgba | null, below: Rgba | null = null): Raster {
    const raw = blank(100, 100)
    fillBox(raw, { x: 20, y: 20, width: 60, height: 20 }, [120, 80, 40, 255])
    if (shadow) fillBox(raw, { x: 18, y: 40, width: 66, height: 12 }, shadow)
    if (below) fillBox(raw, { x: 0, y: 40, width: 100, height: 30 }, below)
    return raw
  }
  const box = { x: 15, y: 15, width: 70, height: 30 }

  it('reads a warm contact shadow: how much it darkens, and its colour', () => {
    const raw = stillWith([57, 41, 27, 90])
    const m = foot(raw, flatten(raw, GROUND), groundOf(100, 100), box)!
    expect(m.drop).toBeGreaterThan(0.2)
    expect(m.onObject).toBe(0)
    expect(m.read).toBeGreaterThan(0)
    expect(m.tint).toBe('#39291b')
  })

  it('reads nothing darkened under an object that casts no shadow', () => {
    const raw = stillWith(null)
    const m = foot(raw, flatten(raw, GROUND), groundOf(100, 100), box)!
    expect(m.drop).toBe(0)
    expect(m.tint).toBeNull()
  })

  it('says when the foot rests on another opaque object, and reads no ground there', () => {
    const raw = stillWith(null, [200, 180, 150, 255])
    const m = foot(raw, flatten(raw, GROUND), groundOf(100, 100), box)!
    expect(m.onObject).toBe(1)
    expect(m.read).toBe(0)
  })

  it('answers null for a box with nothing opaque in it', () => {
    const raw = blank(50, 50)
    expect(foot(raw, flatten(raw, GROUND), groundOf(50, 50), { x: 0, y: 0, width: 50, height: 50 })).toBeNull()
  })
})

describe('inkBox, where an artifact\'s own pixels lie', () => {
  it('finds the opaque pixels inside the box and leaves the part-clear ones out', () => {
    const raw = blank(100, 60)
    fillBox(raw, { x: 30, y: 10, width: 20, height: 8 }, [100, 60, 30, 255])
    fillBox(raw, { x: 50, y: 10, width: 30, height: 8 }, [220, 220, 220, 60])
    expect(inkBox(raw, { x: 0, y: 0, width: 100, height: 60 })).toEqual({ x: 30, y: 10, width: 20, height: 8 })
    expect(inkBox(raw, { x: 60, y: 0, width: 40, height: 60 })).toBeNull()
  })
})
