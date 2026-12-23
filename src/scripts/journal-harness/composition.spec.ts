// @vitest-environment node
//
// scripts/journal-harness/composition.spec.ts
//
// V6 read off where things stand, and V7's other halves (the header under the
// plume, no body text under it), on boxes and stills made by hand.

import { describe, expect, it } from 'vitest'
import { COMPOSITION, composition, meet, underPlume } from './composition.js'
import { blank, fillBox, type Rgba } from './raster.js'
import type { Boxes, CssBox } from './wire.js'

const surface = { width: 1000, height: 800 }

function boxesWith(artifacts: Record<string, CssBox>, pages: Record<string, CssBox> = {}): Boxes {
  return { surface, scale: 1, artifacts, pages, header: null, ground: { color: 'rgb(248, 243, 232)', image: 'none' } }
}

/** The composition as jwize ruled it: header centred, the cigar just left of
 *  it and level with it, the sheet below, all in the middle. */
const ruled = {
  header: { x: 420, y: 40, width: 160, height: 50 },
  cigar: { x: 300, y: 50, width: 110, height: 30 },
  scroll: { x: 360, y: 150, width: 280, height: 300 },
  pen: { x: 700, y: 600, width: 150, height: 80 },
}

describe('V6, composition', () => {
  it('passes the ruled composition and says how it stands', () => {
    const m = composition(boxesWith(ruled))
    expect(m.verdict).toBe('pass')
    expect(m.why).toEqual([])
    expect(m.headerOffset).toBeCloseTo(0)
    expect(m.besideGap).toBeCloseTo(0.01)
    expect(m.besideLeft).toBe(true)
    expect(m.besideLevel).toBe(true)
    expect(m.central).toEqual({ header: true, scroll: true })
    expect(m.clipped).toEqual([])
  })

  it('fails a header off centre by more than the reading allows', () => {
    const off = (COMPOSITION.centredWithin + 0.01) * surface.width
    const m = composition(boxesWith({ ...ruled, header: { ...ruled.header, x: ruled.header.x + off }, cigar: { ...ruled.cigar, x: ruled.cigar.x + off } }))
    expect(m.verdict).toBe('fail')
    expect(m.why.join()).toMatch(/header off centre by 3\.0%/)
  })

  it('fails a cigar right of the header, far from it, under it, or not level with it', () => {
    expect(composition(boxesWith({ ...ruled, cigar: { ...ruled.cigar, x: 600 } })).why.join()).toMatch(/cigar not left of the header/)
    expect(composition(boxesWith({ ...ruled, cigar: { ...ruled.cigar, x: 240 } })).why.join()).toMatch(/cigar 7\.0% short of the header/)
    expect(composition(boxesWith({ ...ruled, cigar: { ...ruled.cigar, x: 250, width: 230 } })).why.join()).toMatch(/cigar runs 6\.0% under the header/)
    expect(composition(boxesWith({ ...ruled, cigar: { ...ruled.cigar, y: 200 } })).why.join()).toMatch(/cigar not level with the header/)
  })

  it('holds the header and the sheet to the central 60% and names what leaves it; the cigar beside the header is exempt (D-39)', () => {
    const m = composition(boxesWith({ ...ruled, scroll: { ...ruled.scroll, x: 100 } }))
    expect(m.central['scroll']).toBe(false)
    expect(m.why.join()).toMatch(/outside the central 60%: scroll/)
    // A cigar standing beside the header, but reaching past the central band's left edge, passes.
    const header = ruled.header, width = 110, x = header.x - width
    const narrow = composition(boxesWith({ ...ruled, cigar: { ...ruled.cigar, x: Math.min(x, 150), width: header.x - Math.min(x, 150) } }))
    expect(narrow.central).not.toHaveProperty('cigar')
    expect(narrow.why.join()).not.toMatch(/central/)
  })

  it('fails anything clipped by the surface, whatever it is', () => {
    const m = composition(boxesWith({ ...ruled, pen: { ...ruled.pen, y: 760 } }))
    expect(m.clipped).toEqual(['pen'])
    expect(m.verdict).toBe('fail')
    // Half a pixel over is not clipped.
    expect(composition(boxesWith({ ...ruled, pen: { ...ruled.pen, x: 850.4 } })).clipped).toEqual([])
  })

  it('cannot pass without a header, a cigar and a sheet to read', () => {
    const m = composition(boxesWith({ pen: ruled.pen }))
    expect(m.missing).toEqual(['header', 'cigar', 'scroll'])
    expect(m.verdict).toBe('fail')
    expect(m.headerOffset).toBeNull()
    expect(m.besideGap).toBeNull()
  })
})

describe('V7, under the plume', () => {
  const GROUND: Rgba = [248, 243, 232, 255]
  const INK: Rgba = [40, 34, 30, 255]
  const MIST: Rgba = [200, 198, 196, 255]

  /** A still with the header's words drawn in its box. */
  function still(ink: Rgba): ReturnType<typeof blank> {
    const raster = blank(surface.width, surface.height, GROUND)
    for (let x = 430; x < 570; x += 6) fillBox(raster, { x, y: 55, width: 3, height: 20 }, ink)
    return raster
  }

  it('reads the header where the plume crosses it, and passes it at 3:1 or more', () => {
    const reading = underPlume(still(INK), { x: 300, y: 40, width: 300, height: 60 }, boxesWith(ruled, { scroll: { x: 400, y: 200, width: 200, height: 200 } }))
    expect(reading.crossesHeader).toBe(true)
    expect(reading.headerUnder?.box).toEqual({ x: 420, y: 40, width: 160, height: 50 })
    expect(reading.headerUnder!.ratio).toBeGreaterThan(10)
    expect(reading.bodyUnder).toBe(false)
    expect(reading.verdict).toBe('pass')
  })

  it('fails a header the plume washes out', () => {
    const reading = underPlume(still(MIST), { x: 300, y: 40, width: 300, height: 60 }, boxesWith(ruled))
    expect(reading.headerUnder!.ratio).toBeLessThan(3)
    expect(reading.why.join()).toMatch(/header under the plume/)
    expect(reading.verdict).toBe('fail')
  })

  it('fails a plume that lies over the sheet\'s page, and says nothing of a plume that misses the header', () => {
    const reading = underPlume(still(INK), { x: 380, y: 300, width: 100, height: 40 }, boxesWith(ruled, { scroll: { x: 400, y: 200, width: 200, height: 200 } }))
    expect(reading.crossesHeader).toBe(false)
    expect(reading.headerUnder).toBeNull()
    expect(reading.bodyUnder).toBe(true)
    expect(reading.verdict).toBe('fail')
  })

  it('meets two boxes, or answers that they do not', () => {
    expect(meet({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toEqual({ x: 5, y: 5, width: 5, height: 5 })
    expect(meet({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 5, height: 5 })).toBeNull()
  })
})
