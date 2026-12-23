// revolucionstyle.com/decor/kit/parts/hexagon.spec.ts
//
// The one hexagon: point up, as the Hypercomb mark stands, and the same
// outline the cigar's band and the stamp each traced for themselves
// (documentation/journal-traits-and-units.md, 2.5).

import { describe, expect, it } from 'vitest'
import { hexagonCorners, hexagonPath, type OutlineBrush } from './hexagon.js'

type Step = readonly [string, ...number[]]

/** A brush that keeps what it was asked to trace. */
function brush(): OutlineBrush & { readonly steps: Step[] } {
  const steps: Step[] = []
  return {
    steps,
    beginPath: () => { steps.push(['beginPath']) },
    moveTo: (x, y) => { steps.push(['moveTo', x, y]) },
    lineTo: (x, y) => { steps.push(['lineTo', x, y]) },
    closePath: () => { steps.push(['closePath']) },
  }
}

/** The points a brush was taken through, in order. */
const points = (steps: readonly Step[]): number[][] => steps.filter(step => step.length === 3).map(step => [step[1]!, step[2]!])

/** cigar/cigar-paint.ts 128-136, as it stood at ef701554f. */
function cigarHexagon(ctx: OutlineBrush, x: number, y: number, r: number): void {
  ctx.beginPath?.()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * Math.PI * 2
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  ctx.closePath()
}

/** stamp/stamp-paint.ts 262-271, as it stood at ef701554f. */
function stampHexagon(ctx: OutlineBrush, x: number, y: number, r: number): void {
  ctx.beginPath?.()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    const px = x + r * Math.cos(a), py = y + r * Math.sin(a)
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

const PLACES: readonly (readonly [number, number, number])[] = [[0, 0, 1], [128, 64, 10], [300.5, 41.25, 7.5], [16, 16, 0.24 * 96]]

describe('the hexagon', () => {
  it('stands on a point: one corner straight up, one straight down, flat sides left and right', () => {
    const corners = hexagonCorners(10, 20, 4)
    expect(corners).toHaveLength(6)
    expect(corners[0]![0]).toBeCloseTo(10, 10)
    expect(corners[0]![1]).toBeCloseTo(16, 10)
    expect(corners[3]![0]).toBeCloseTo(10, 10)
    expect(corners[3]![1]).toBeCloseTo(24, 10)
    // The two right corners share an x, as do the two left: a flat side each.
    expect(corners[1]![0]).toBeCloseTo(corners[2]![0], 10)
    expect(corners[4]![0]).toBeCloseTo(corners[5]![0], 10)
    expect(corners[1]![0]).toBeGreaterThan(10)
    expect(corners[4]![0]).toBeLessThan(10)
  })

  it('every corner is `r` from the middle, and every side is `r` long', () => {
    const corners = hexagonCorners(3, -2, 5)
    corners.forEach(([x, y], i) => {
      expect(Math.hypot(x - 3, y + 2)).toBeCloseTo(5, 10)
      const [nx, ny] = corners[(i + 1) % 6]!
      expect(Math.hypot(nx - x, ny - y)).toBeCloseTo(5, 10)
    })
  })

  it('is traced as one closed path', () => {
    const b = brush()
    hexagonPath(b, 0, 0, 1)
    expect(b.steps.map(step => step[0])).toEqual(['beginPath', 'moveTo', 'lineTo', 'lineTo', 'lineTo', 'lineTo', 'lineTo', 'closePath'])
  })

  it.each(PLACES)('is the stamp\'s hexagon, step for step (%f, %f, %f)', (x, y, r) => {
    const part = brush(), copy = brush()
    hexagonPath(part, x, y, r)
    stampHexagon(copy, x, y, r)
    expect(part.steps).toEqual(copy.steps)
  })

  it.each(PLACES)('goes through the corners the cigar\'s band traced (%f, %f, %f)', (x, y, r) => {
    const part = brush(), copy = brush()
    hexagonPath(part, x, y, r)
    cigarHexagon(copy, x, y, r)
    // The band's began with a line to its first corner, which a brush with
    // nothing traced yet takes as a move; the corners are the same six.
    const ours = points(part.steps), theirs = points(copy.steps)
    expect(ours).toHaveLength(6)
    ours.forEach(([px, py], i) => {
      expect(px).toBeCloseTo(theirs[i]![0]!, 9)
      expect(py).toBeCloseTo(theirs[i]![1]!, 9)
    })
  })

  it('traces on a path that has no beginning of its own', () => {
    const steps: Step[] = []
    const path: OutlineBrush = {
      moveTo: (x, y) => { steps.push(['moveTo', x, y]) },
      lineTo: (x, y) => { steps.push(['lineTo', x, y]) },
      closePath: () => { steps.push(['closePath']) },
    }
    hexagonPath(path, 0, 0, 2)
    expect(steps.map(step => step[0])).toEqual(['moveTo', 'lineTo', 'lineTo', 'lineTo', 'lineTo', 'lineTo', 'closePath'])
  })
})
