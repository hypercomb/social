// revolucionstyle.com/decor/artifacts/cigar/cigar-places.spec.ts
//
// Where each thing told shows on the cigar (D-57).

import { describe, expect, it } from 'vitest'
import { CIGAR_VITOLAS, cigarExtent, cigarMeasure } from './cigar-shapes.js'
import { cigarPlaces } from './cigar-places.js'
import { cigarTold } from './cigar-told.js'

const REST = { yaw: 0.28, pitch: 0.06 }
const placesOf = (vitola: (typeof CIGAR_VITOLAS)[number], held: Record<string, (string | number)[]> = {}, lit = true) => {
  const told = cigarTold(word => held[word] ?? [])
  const measure = cigarMeasure(vitola, lit, told.burnt ?? 0)
  return { measure, places: cigarPlaces(measure, told, 0, cigarExtent(measure).x, REST) }
}

describe('its places', () => {
  it('has one for every word that shows on it, inside it, and near enough to be worth going to', () => {
    for (const vitola of CIGAR_VITOLAS) {
      for (const held of [{}, { burn: ['ran-right-down-one-side'], cut: ['v-cut'], minutes: [150] }] as Record<string, (string | number)[]>[]) {
        const { measure, places } = placesOf(vitola, held)
        for (const word of ['wrapper', 'brand', 'vitola', 'cut', 'light', 'burn', 'draw', 'strength', 'flavour', 'moment', 'ratings', 'minutes']) {
          const place = places[word]!
          expect(place, `${vitola} ${word}`).toBeDefined()
          expect(place.at.x, `${vitola} ${word}`).toBeGreaterThan(measure.head - 0.01)
          expect(place.at.x, `${vitola} ${word}`).toBeLessThan(measure.end + 0.01)
          expect(place.across, `${vitola} ${word}`).toBeGreaterThan(1)
          expect(place.across, `${vitola} ${word}`).toBeLessThanOrEqual(cigarExtent(measure).x)
        }
        expect(places['pairing']).toBeUndefined()
      }
    }
  })

  it('offers no fire and no cut to a cigar nobody has lit', () => {
    const { places } = placesOf('robusto', {}, false)
    for (const word of ['burn', 'light', 'draw', 'strength', 'flavour', 'minutes']) expect(places[word], word).toBeUndefined()
    expect(places['wrapper']).toBeDefined()
  })

  it('takes in the whole of it for its shape and its moment, and the ash to its flat end for its burn where that is near', () => {
    for (const vitola of CIGAR_VITOLAS) {
      const { measure, places } = placesOf(vitola, { burn: ['even'], minutes: [20] })
      // Turned as it rests, it is as long as this from side to side.
      expect(places['vitola']!.across, vitola).toBeGreaterThan((measure.end - measure.head) * Math.cos(REST.yaw))
      const { at, across } = places['burn']!, right = at.x + across / 2
      expect(right, vitola).toBeCloseTo(Math.min(measure.end + 0.3, measure.burn + 2.7), 5)
      expect(at.x - across / 2, vitola).toBeLessThan(measure.burn - 1.5)
    }
  })

  it('its leaf is face on and level, says it fills, and is laid against the edge of its bands: the last of them at one side, leaf from there on', () => {
    for (const vitola of CIGAR_VITOLAS) {
      const told = cigarTold(() => [])
      const measure = cigarMeasure(vitola, true, told.burnt ?? 0)
      for (const one of [false, true]) {
        const leaf = cigarPlaces(measure, told, 0, cigarExtent(measure).x, REST, one)['wrapper'] as { at: { x: number }; turn: { yaw: number; pitch: number }; across: number; fills?: boolean }
        expect(leaf.fills, vitola).toBe(true)
        expect(leaf.turn.yaw, vitola).toBe(0)
        // Wearing one band (a maker's) its leaf begins where that band ends; wearing the house's two, where the second does.
        const bare = one ? measure.band.to : measure.second.to
        const from = leaf.at.x - leaf.across / 2
        expect(from, vitola).toBeLessThanOrEqual(bare + 1e-9)
        expect(from, vitola).toBeGreaterThan(bare - 0.6)
        // And it stops short of the burn.
        expect(leaf.at.x + leaf.across / 2, vitola).toBeLessThan(measure.burn + 0.5)
      }
    }
  })

  it('takes in the whole of a long canoe', () => {
    expect(placesOf('churchill', { burn: ['ran-right-down-one-side'] }).places['burn']!.across)
      .toBeGreaterThan(placesOf('churchill', { burn: ['even'] }).places['burn']!.across + 2)
  })
})
