// revolucionstyle.com/decor/scene/narrow/rows.spec.ts
//
// THE ONE ROW ARITHMETIC (W3-R10), held to what its callers ask of it: as
// many to a row as the width holds and never more than asked, the rows as
// even as rows can be, a shorter last row centred under the full ones (or,
// staggered, every other row half a pitch along), the group in the middle;
// and laid in a band, each as large as the band allows, never larger than
// the most, inside the band, none over another.

import { describe, expect, it } from 'vitest'
import { evenCounts, fitRows, inRun, layRows } from './rows.js'

const near = (a: number, b: number): void => expect(Math.abs(a - b)).toBeLessThan(1e-9)

describe('a run', () => {
  it('holds as many as fit at a pitch apart, one where only one fits, none where none does', () => {
    expect(inRun(100, 10, 20)).toBe(5)
    expect(inRun(89.9, 10, 20)).toBe(4)
    expect(inRun(10, 10, 20)).toBe(1)
    expect(inRun(9, 10, 20)).toBe(0)
    expect(inRun(50, 10, 0)).toBe(1)
  })
})

describe('the rows', () => {
  it('are as even as they can be, the first rows taking the odd ones', () => {
    expect(evenCounts(8, 2)).toEqual([4, 4])
    expect(evenCounts(9, 2)).toEqual([5, 4])
    expect(evenCounts(7, 3)).toEqual([3, 3, 1])
    expect(evenCounts(0, 3)).toEqual([0, 0, 0])
  })

  it('lay eight seals in two rows of four where the width holds five, the group in the middle', () => {
    const laid = layRows({ count: 8, thing: 10, pitch: 14, across: 70 })!
    expect(laid.rows).toBe(2)
    expect(laid.counts).toEqual([4, 4])
    near(laid.wide, 10 + 3 * 14)
    near(laid.tall, 10 + 14)
    const xs = laid.places.map(place => place.x), downs = laid.places.map(place => place.down)
    near(Math.min(...xs) + Math.max(...xs), 0)
    near(Math.min(...downs) + Math.max(...downs), 0)
  })

  it('never lay more to a row than asked, and centre a shorter last row under the full ones', () => {
    const laid = layRows({ count: 7, thing: 10, pitch: 14, across: 1000, perRowMost: 3 })!
    expect(laid.counts).toEqual([3, 3, 1])
    near(laid.places[6]!.x, 0)
  })

  it('stagger every other row half a pitch along when asked, the group no wider than asked', () => {
    const laid = layRows({ count: 6, thing: 10, pitch: 14, across: 60, stagger: true })!
    expect(laid.rows).toBe(2)
    near(laid.places[laid.counts[0]!]!.x - laid.places[0]!.x, 7)
    expect(laid.wide).toBeLessThanOrEqual(60 + 1e-9)
  })

  it('take a row pitch of their own, and lay nothing where not one fits across', () => {
    const laid = layRows({ count: 4, thing: 10, pitch: 14, rowPitch: 30, across: 23 })!
    expect(laid.counts).toEqual([1, 1, 1, 1])
    near(laid.places[1]!.down - laid.places[0]!.down, 30)
    expect(layRows({ count: 3, thing: 10, pitch: 14, across: 5 })).toBeNull()
    expect(layRows({ count: 0, thing: 10, pitch: 14, across: 5 })).toEqual({ rows: 0, perRow: 0, counts: [], wide: 0, tall: 0, places: [] })
  })
})

describe('rows in a band', () => {
  it('lay any number inside the band, none over another, each as large as the band allows and never larger than the most', () => {
    const band = { across: 0.24, tall: 0.2 }
    for (const count of [1, 2, 3, 5, 9, 16, 30, 60]) {
      const laid = fitRows(count, band, 0.35, 0.06)!
      expect(laid.places, `${count}`).toHaveLength(count)
      expect(laid.thing, `${count}`).toBeLessThanOrEqual(0.06 + 1e-12)
      for (const { x, down } of laid.places) {
        expect(Math.abs(x) + laid.thing / 2, `${count} across`).toBeLessThanOrEqual(band.across / 2 + 1e-9)
        expect(Math.abs(down) + laid.thing / 2, `${count} down`).toBeLessThanOrEqual(band.tall / 2 + 1e-9)
      }
      for (let a = 0; a < laid.places.length; a++) for (let b = a + 1; b < laid.places.length; b++) {
        const one = laid.places[a]!, other = laid.places[b]!
        expect(Math.max(Math.abs(one.x - other.x), Math.abs(one.down - other.down)), `${count} ${a} ${b}`).toBeGreaterThanOrEqual(laid.thing - 1e-9)
      }
    }
  })

  it('draws fewer smaller only when the band runs out, and lays nothing in no band', () => {
    const band = { across: 0.24, tall: 0.2 }
    expect(fitRows(4, band, 0.35, 0.06)!.thing).toBeGreaterThanOrEqual(fitRows(40, band, 0.35, 0.06)!.thing)
    expect(fitRows(3, { across: 0, tall: 1 }, 0.35, 0.06)).toBeNull()
    expect(fitRows(0, band, 0.35, 0.06)).toBeNull()
  })
})
