import { describe, expect, it } from 'vitest'
import { lathe, ringNoise, seeded, type LatheArrays } from './lathe.js'
import * as passedOn from '../lathe.js'

/** The three numbers of vertex `i`. */
const vertex = (arrays: Float32Array, i: number): number[] => [arrays[i * 3], arrays[i * 3 + 1], arrays[i * 3 + 2]]

const close = (got: readonly number[], want: readonly number[]): void => {
  expect(got.length).toBe(want.length)
  got.forEach((value, i) => expect(value).toBeCloseTo(want[i], 5))
}

/** A sum that notices a number moving as well as changing. */
const weighed = (numbers: ArrayLike<number>): number => {
  let sum = 0
  for (let i = 0; i < numbers.length; i++) sum += numbers[i] * ((i % 7) + 1)
  return sum
}

/** For every triangle: how far its face points away from the axis. */
const outwardness = (shape: LatheArrays): number[] => {
  const out: number[] = []
  const p = shape.positions
  for (let k = 0; k < shape.indices.length; k += 3) {
    const [a, b, c] = [shape.indices[k] * 3, shape.indices[k + 1] * 3, shape.indices[k + 2] * 3]
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2]
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    const face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const midY = (p[a + 1] + p[b + 1] + p[c + 1]) / 3, midZ = (p[a + 2] + p[b + 2] + p[c + 2]) / 3
    out.push(face[1] * midY + face[2] * midZ)
  }
  return out
}

describe('lathe: a cylinder', () => {
  // Two rings of radius 2, three apart, turned in four steps.
  const shape = lathe([{ x: 0, r: 2 }, { x: 3, r: 2 }], 4)
  const cols = 5

  it('makes one vertex for every ring and step, and the seam twice', () => {
    expect(shape.positions.length).toBe(2 * cols * 3)
    expect(shape.normals.length).toBe(2 * cols * 3)
    expect(shape.uvs.length).toBe(2 * cols * 2)
    expect(shape.indices.length).toBe(1 * 4 * 6)
  })

  it('sets each ring around the X axis, starting at +Y and turning toward +Z', () => {
    close(vertex(shape.positions, 0), [0, 2, 0])
    close(vertex(shape.positions, 1), [0, 0, 2])
    close(vertex(shape.positions, 2), [0, -2, 0])
    close(vertex(shape.positions, 3), [0, 0, -2])
    close(vertex(shape.positions, cols + 1), [3, 0, 2])
  })

  it('puts the doubled seam vertex exactly on the first', () => {
    expect(vertex(shape.positions, 4)).toEqual(vertex(shape.positions, 0))
    expect(vertex(shape.positions, cols + 4)).toEqual(vertex(shape.positions, cols))
    expect(vertex(shape.normals, 4)).toEqual(vertex(shape.normals, 0))
  })

  it('runs u once around and v from the first ring to the last', () => {
    expect([0, 1, 2, 3, 4].map(j => shape.uvs[j * 2])).toEqual([0, 0.25, 0.5, 0.75, 1])
    expect([0, 1, 2, 3, 4].map(j => shape.uvs[j * 2 + 1])).toEqual([0, 0, 0, 0, 0])
    expect([0, 1, 2, 3, 4].map(j => shape.uvs[(cols + j) * 2 + 1])).toEqual([1, 1, 1, 1, 1])
  })

  it('faces every normal straight out from the axis', () => {
    close(vertex(shape.normals, 0), [0, 1, 0])
    close(vertex(shape.normals, 1), [0, 0, 1])
    close(vertex(shape.normals, 2), [0, -1, 0])
    close(vertex(shape.normals, cols + 3), [0, 0, -1])
  })

  it('joins the rings with two triangles a step', () => {
    expect([...shape.indices.slice(0, 6)]).toEqual([0, 1, 5, 5, 1, 6])
    // The last step closes on the seam column, never back on column 0.
    expect([...shape.indices.slice(18, 24)]).toEqual([3, 4, 8, 8, 4, 9])
  })

  it('winds every triangle counter-clockwise seen from outside', () => {
    for (const out of outwardness(shape)) expect(out).toBeGreaterThan(0)
  })
})

describe('lathe: other outlines', () => {
  it('runs v by the drawn length of the outline, not by ring count', () => {
    // A slope five long, then a wall four long.
    const shape = lathe([{ x: 0, r: 1 }, { x: 3, r: 5 }, { x: 3, r: 9 }], 3)
    const cols = 4
    expect(shape.uvs[1]).toBe(0)
    expect(shape.uvs[cols * 2 + 1]).toBeCloseTo(5 / 9, 6)
    expect(shape.uvs[cols * 2 * 2 + 1]).toBe(1)
  })

  it('tilts the normals of a cone back along its slope', () => {
    // Radius grows one for every one along: the surface leans 45 degrees.
    const shape = lathe([{ x: 0, r: 1 }, { x: 1, r: 2 }, { x: 2, r: 3 }], 4)
    const cols = 5
    close(vertex(shape.normals, cols), [-Math.SQRT1_2, Math.SQRT1_2, 0])
    close(vertex(shape.normals, cols + 1), [-Math.SQRT1_2, 0, Math.SQRT1_2])
  })

  it('closes a pole to a point that faces along the axis, away from the middle', () => {
    const shape = lathe([{ x: 0, r: 0 }, { x: 1, r: 1 }, { x: 2, r: 1 }, { x: 3, r: 0 }], 8)
    const cols = 9
    for (let j = 0; j < cols; j++) {
      close(vertex(shape.positions, j), [0, 0, 0])
      expect(vertex(shape.normals, j)).toEqual([-1, 0, 0])
      close(vertex(shape.positions, 3 * cols + j), [3, 0, 0])
      expect(vertex(shape.normals, 3 * cols + j)).toEqual([1, 0, 0])
    }
  })

  it('gives every normal a length of one', () => {
    const shape = lathe([{ x: 0, r: 0 }, { x: 0.5, r: 1 }, { x: 2, r: 1.25 }, { x: 3, r: 0.75 }, { x: 3.25, r: 0 }], 12)
    for (let i = 0; i < shape.normals.length / 3; i++) {
      expect(Math.hypot(...vertex(shape.normals, i))).toBeCloseTo(1, 5)
    }
  })

  it('points every triangle at a vertex it made', () => {
    const shape = lathe([{ x: 0, r: 0 }, { x: 1, r: 1 }, { x: 2, r: 0 }], 6)
    const count = shape.positions.length / 3
    expect(count).toBe(3 * 7)
    for (const index of shape.indices) expect(index).toBeLessThan(count)
  })
})

describe('lathe: how it is asked', () => {
  const tube = [{ x: 0, r: 1 }, { x: 1, r: 1 }]

  it('turns in whole steps, and never fewer than three', () => {
    expect(lathe(tube, 7.9).positions.length).toBe(2 * 8 * 3)
    expect(lathe(tube, 1).positions.length).toBe(2 * 4 * 3)
    expect(lathe(tube, 0).indices.length).toBe(1 * 3 * 6)
  })

  it('refuses an outline of fewer than two rings', () => {
    expect(() => lathe([{ x: 0, r: 1 }], 8)).toThrow('a lathe needs at least two rings')
    expect(() => lathe([], 8)).toThrow('a lathe needs at least two rings')
  })

  it('answers plain typed arrays a geometry takes as they are', () => {
    const shape = lathe(tube, 3)
    expect(shape.positions).toBeInstanceOf(Float32Array)
    expect(shape.normals).toBeInstanceOf(Float32Array)
    expect(shape.uvs).toBeInstanceOf(Float32Array)
    expect(shape.indices).toBeInstanceOf(Uint32Array)
  })
})

describe('lathe: displace', () => {
  it('asks for every vertex of an open ring where it sits, and uses the answer', () => {
    const asked: number[][] = []
    const shape = lathe([{ x: 0, r: 1 }, { x: 2, r: 3 }], 4, (x, angle, r) => { asked.push([x, angle, r]); return r * 2 })
    expect(asked.length).toBe(2 * 5)
    close(asked[1], [0, Math.PI / 2, 1])
    // The seam vertex is asked at the first step's angle, so the two agree.
    expect(asked[4]).toEqual(asked[0])
    close(vertex(shape.positions, 0), [0, 2, 0])
    close(vertex(shape.positions, 5 + 1), [2, 0, 6])
  })

  it('leaves a closed ring closed and never turns a radius inside out', () => {
    const asked: number[] = []
    const shape = lathe([{ x: 0, r: 0 }, { x: 1, r: 1 }, { x: 2, r: 1 }], 4, (x, _angle, r) => { asked.push(x); return x === 2 ? -5 : r + 1 })
    // The pole is not offered for displacing.
    expect(asked).not.toContain(0)
    expect(vertex(shape.positions, 0)).toEqual([0, 0, 0])
    close(vertex(shape.positions, 5), [1, 2, 0])
    // A radius pushed below nothing stops at the axis.
    expect(vertex(shape.positions, 10)).toEqual([2, 0, 0])
  })

  it('measures the normals from the displaced surface', () => {
    // A straight tube pushed out into the 45 degree cone.
    const shape = lathe([{ x: 0, r: 1 }, { x: 1, r: 1 }, { x: 2, r: 1 }], 4, x => 1 + x)
    close(vertex(shape.normals, 5), [-Math.SQRT1_2, Math.SQRT1_2, 0])
  })
})

describe('lathe: the same as it was before it moved to the kit', () => {
  it('turns a roughened, closed outline into the same numbers', () => {
    const shape = lathe(
      [{ x: 0, r: 0 }, { x: 0.5, r: 1 }, { x: 2, r: 1.25 }, { x: 3, r: 0.75 }, { x: 3.25, r: 0 }],
      12,
      (x, angle, r) => r * (1 + 0.05 * ringNoise(x, angle, 8)),
    )
    expect(weighed(shape.positions)).toBeCloseTo(448.5265367627144, 6)
    expect(weighed(shape.normals)).toBeCloseTo(15.337765408912674, 6)
    expect(weighed(shape.uvs)).toBeCloseTo(267.8987432271242, 6)
    expect(weighed(shape.indices)).toBe(36865)
  })

  it('is what the old address passes on', () => {
    expect(passedOn.lathe).toBe(lathe)
    expect(passedOn.seeded).toBe(seeded)
    expect(passedOn.ringNoise).toBe(ringNoise)
  })
})

describe('seeded', () => {
  it('draws the same stream from the same seed', () => {
    const a = seeded(7), b = seeded(7)
    expect([a(), a(), a(), a()]).toEqual([b(), b(), b(), b()])
  })

  it('draws the stream it always drew', () => {
    const five = seeded(5)
    expect([five(), five(), five()]).toEqual([0.6897749109193683, 0.7727432732935995, 0.21976301027461886])
    const zero = seeded(0)
    expect([zero(), zero()]).toEqual([0.26642920868471265, 0.0003297457005828619])
  })

  it('draws a different stream from a different seed', () => {
    expect(seeded(1)()).not.toBe(seeded(2)())
  })

  it('keeps every draw from 0 up to, never reaching, 1', () => {
    const random = seeded(4417)
    for (let i = 0; i < 2000; i++) {
      const drawn = random()
      expect(drawn).toBeGreaterThanOrEqual(0)
      expect(drawn).toBeLessThan(1)
    }
  })
})

describe('ringNoise', () => {
  it('answers the same number for the same place', () => {
    expect(ringNoise(0.3, 1.1, 8)).toBeCloseTo(-0.09342827117622901, 12)
    expect(ringNoise(2, 0.5, 31)).toBeCloseTo(0.6262462532262112, 12)
  })

  it('meets itself after one full turn, so a ring has no step in it', () => {
    for (const [x, angle, seed] of [[0.3, 1.1, 8], [4.2, 0, 31], [-1.5, 5.9, 5]]) {
      expect(ringNoise(x, angle + Math.PI * 2, seed)).toBeCloseTo(ringNoise(x, angle, seed), 9)
    }
  })

  it('stays within one either way', () => {
    for (let i = 0; i < 500; i++) {
      expect(Math.abs(ringNoise(i * 0.137, i * 0.71, i % 40))).toBeLessThanOrEqual(1)
    }
  })
})
