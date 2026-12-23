// @vitest-environment node
//
// scripts/journal-harness/milestone.spec.ts
//
// MS1's notes under a still: the readings beside V2 (size) and V5 (the foot)
// say what they found, and the seals in their box are not counted as feet.

import { describe, expect, it } from 'vitest'
import type { FootReading } from './letters-and-shadows.js'
import { noteOf, sealsFoot, type Ms1Reading } from './milestone.js'

const shadow = (drop: number, read = 30): FootReading => ({ drop, read, onObject: read ? 0 : 1, tint: drop ? '#39291b' : null })

const reading: Ms1Reading = {
  column: 'a', fixture: 'written', viewport: '375x812', build: 'noeval', ok: true, problems: [],
  v1: { median: 0.883, darkShare: 0.001, verdict: 'pass' },
  v2: {
    header: { ratio: 11.74, ground: 0.9, ink: 0.03, polarity: 'dark-on-light', inkShare: 0.02, pixels: 100, verdict: 'pass', held: 'body' },
    sheet: { ratio: 9.02, ground: 0.93, ink: 0.06, polarity: 'dark-on-light', inkShare: 0.02, pixels: 100, verdict: 'pass' },
    verdict: 'pass',
  },
  size: {
    sheet: { lines: 8, xHeight: 3, pitch: 10, tallest: 5, polarity: 'dark-on-light', handPx: 5.1, verdict: 'fail' },
    header: { lines: 1, xHeight: 8, pitch: null, tallest: 12, polarity: 'dark-on-light', sizePx: 17.1 },
  },
  v5: { cigar: shadow(0), scroll: shadow(0.353), pen: shadow(0.352), humidor: shadow(0, 0), burn: shadow(0, 0) },
  ink: { cigar: null, header: null, gapPx: 38, gapShare: 0.101, gapHeads: 2.2 },
  v6: {
    headerOffset: 0, besideGap: 0.055, besideLeft: true, besideLevel: true, central: { header: true, cigar: false, scroll: true },
    clipped: [], missing: [], verdict: 'fail', why: ['outside the central 60%: cigar'], headerFromPage: false,
  },
  v7: null,
  file: null,
}

describe('the seals\' feet, together', () => {
  it('counts seals lying in their box as boxed, not as feet without a shadow', () => {
    expect(sealsFoot(reading.v5!)).toEqual({ seals: 2, onGround: 0, shadowed: 0, boxed: true })
  })

  it('counts seals stood out on the desk, and the ones that cast a shadow', () => {
    expect(sealsFoot({ cigar: shadow(0), humidor: shadow(0.15), burn: shadow(0.01), draw: null })).toEqual({ seals: 3, onGround: 2, shadowed: 1, boxed: false })
  })
})

describe('the note under a still', () => {
  it('says the size beside V2, the feet beside V5 and the ink gap beside V6', () => {
    const lines = noteOf(reading).split('\n')
    expect(lines[1]).toBe('V2 HEAD 11.7:1 AS BODY SHEET 9.0:1 PASS')
    expect(lines[2]).toBe('SIZE HAND 5.1PX UNDER 13 HEAD 17PX NOT LARGE')
    expect(lines[3]).toBe('V5 CIGAR 0% SHEET 35% PEN 35% SEALS BOXED')
    expect(lines[4]).toBe('V6 FAIL outside the central 60%: cigar')
    expect(lines[5]).toBe('INK GAP 38PX 10.1% 2.2 HEADS')
    expect(lines[6]).toBe('V7 NO SMOKE')
  })

  it('gives only the x-height where the hand is not the daylight sheet\'s', () => {
    const before: Ms1Reading = { ...reading, column: 'before', size: { sheet: { ...reading.size!.sheet!, handPx: null, verdict: null }, header: null } }
    expect(noteOf(before).split('\n')[2]).toBe('SIZE X-H 3PX')
  })

  it('says a still was not captured', () => {
    expect(noteOf(null)).toBe('NOT CAPTURED')
  })
})
