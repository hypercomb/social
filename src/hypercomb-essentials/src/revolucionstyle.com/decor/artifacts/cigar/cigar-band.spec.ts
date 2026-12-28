// revolucionstyle.com/decor/artifacts/cigar/cigar-band.spec.ts
//
// The band as paper: how far it stands off the leaf, its shoulder, and that
// its print is not stretched over the shoulder. And the prop a band of the
// participant's own arrives by.
import { describe, expect, it } from 'vitest'
import { BAND_PAPER } from '../../kit/parts/band/band.js'
import { CIGAR_SCHEMA } from './cigar-decor.js'
import { BAND_LIFT, CIGAR_VITOLAS, bandArrays, bandProfile, cigarMeasure, radiusAt } from './cigar-shapes.js'

describe('the band is paper with a thickness', () => {
  it('stands further off the leaf in the room than in a seat, by the part\'s own paper', () => {
    expect(BAND_LIFT.raised).toBe(BAND_PAPER.lift)
    expect(BAND_LIFT.raised).toBeGreaterThan(BAND_LIFT.thin)
    for (const vitola of CIGAR_VITOLAS) {
      const m = cigarMeasure(vitola)
      const thin = Math.max(...bandProfile(m, m.band.from, m.band.to).map(ring => ring.r))
      const raised = Math.max(...bandProfile(m, m.band.from, m.band.to, true).map(ring => ring.r))
      expect(raised - thin, vitola).toBeCloseTo(m.radius * (BAND_LIFT.raised - BAND_LIFT.thin), 9)
    }
  })
  it('rounds its cut edge over into its face: a shoulder each side, flat between, never under the leaf', () => {
    const m = cigarMeasure('robusto')
    const rings = bandProfile(m, m.band.from, m.band.to, true)
    expect(rings[0]!.x).toBeCloseTo(m.band.from, 9)
    expect(rings[rings.length - 1]!.x).toBeCloseTo(m.band.to, 9)
    for (let i = 1; i < rings.length; i++) expect(rings[i]!.x).toBeGreaterThanOrEqual(rings[i - 1]!.x)
    for (const ring of rings) expect(ring.r).toBeGreaterThan(radiusAt(m, ring.x))
    const lifts = rings.map(ring => ring.r - radiusAt(m, ring.x))
    const top = Math.max(...lifts)
    // Its edge stands off the leaf already (paper has a cut edge), and rises to its face.
    expect(lifts[0]!).toBeGreaterThan(0)
    expect(lifts[0]!).toBeLessThan(top)
    expect(lifts[lifts.length - 1]!).toBeLessThan(top)
    expect(lifts[Math.floor(lifts.length / 2)]!).toBeCloseTo(top, 9)
  })
  it('lays its print by how far along the cigar a point is, so the shoulder stretches nothing', () => {
    const m = cigarMeasure('robusto')
    const segments = 12
    const rings = bandProfile(m, m.band.from, m.band.to, true)
    const arrays = bandArrays(m, m.band.from, m.band.to, segments, true)
    const per = arrays.uvs.length / 2 / rings.length
    rings.forEach((ring, at) => {
      const v = arrays.uvs[at * per * 2 + 1]!
      expect(v, String(at)).toBeCloseTo((ring.x - m.band.from) / (m.band.to - m.band.from), 6)
    })
  })
})

describe('a band of the participant\'s own', () => {
  it('reaches the cigar as a signature, none by default', () => {
    expect(CIGAR_SCHEMA.bandPicture).toEqual({ kind: 'signature', default: '' })
  })
})
