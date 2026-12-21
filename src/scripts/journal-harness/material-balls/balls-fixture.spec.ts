// scripts/journal-harness/material-balls/balls-fixture.spec.ts
//
// The sheet holds every preset once and the blank card, each on its own
// spot on the surface, and the studio is a setting's light record: lamps
// that name colours of the look, a key from where the look says.

import { describe, expect, it } from 'vitest'
import { KEY_FROM, LOOK, MATERIALS } from '../../../hypercomb-essentials/src/revolucionstyle.com/decor/look/journal-look.js'
import { BALLS_PORT, SAMPLES, SHEET_VIEWPORT, STILL_TIMES, STUDIO, ballStill, spotOf } from './balls-fixture.js'

describe('the material-ball sheet', () => {
  it('holds every preset once as a ball, and the blank card', () => {
    const balls = SAMPLES.filter(sample => sample.shape === 'ball')
    expect(balls.map(sample => sample.preset).sort()).toEqual([...MATERIALS].sort())
    expect(SAMPLES.filter(sample => sample.shape === 'card').map(sample => sample.preset)).toEqual(['paper'])
    expect(new Set(SAMPLES.map(sample => sample.name)).size).toBe(SAMPLES.length)
  })

  it('gives each its own spot, on the surface, apart from the others', () => {
    const spots = SAMPLES.map(sample => spotOf(sample))
    for (const spot of spots) {
      expect(spot.x - spot.width / 2).toBeGreaterThanOrEqual(0)
      expect(spot.x + spot.width / 2).toBeLessThanOrEqual(SHEET_VIEWPORT.width)
      expect(spot.y - spot.width / 2).toBeGreaterThanOrEqual(0)
    }
    for (let a = 0; a < spots.length; a++) {
      for (let b = a + 1; b < spots.length; b++) {
        expect(Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y)).toBeGreaterThan(spots[a].width)
      }
    }
  })

  it('is lit by a light record that names the look\'s colours, keyed from where the look says', () => {
    const light = STUDIO.light
    expect(light.key.from).toEqual({ x: KEY_FROM.x, y: KEY_FROM.y, z: KEY_FROM.z })
    for (const lamp of [light.key, light.fill, light.rim]) expect(Object.keys(LOOK)).toContain(lamp!.color)
    expect(Object.keys(LOOK)).toContain(light.air!.sky)
    expect(Object.keys(LOOK)).toContain(light.air!.ground)
    expect(Object.keys(LOOK)).toContain(STUDIO.ground.color)
    expect(STUDIO.exposure).toBeGreaterThan(0)
  })

  it('is taken at two times on W1-02\'s own port, under names that say which', () => {
    expect(STILL_TIMES.length).toBeGreaterThanOrEqual(2)
    expect(BALLS_PORT).toBe(4267)
    expect(ballStill('noeval', 'no-float', 4)).toBe('balls-noeval-no-float-t4.png')
  })
})
