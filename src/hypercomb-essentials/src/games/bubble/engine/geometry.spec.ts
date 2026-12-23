// games/bubble/engine/geometry.spec.ts
//
// The shape helpers every system leans on. Touching is never overlapping;
// insets shrink both boxes; a circle tangent to a box does not touch it.

import { describe, expect, it } from 'vitest'
import {
  approach, boxBottom, boxCenterX, boxCenterY, boxRight, boxStandingAt, boxesOverlap, circleTouchesBox, clamp, distance,
} from './geometry.js'
import type { Box } from './types.js'

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })

describe('box measures', () => {
  it('reads a box\'s centre, bottom and right side', () => {
    const b = box(10, 20, 22, 26)
    expect([boxCenterX(b), boxCenterY(b), boxBottom(b), boxRight(b)]).toEqual([21, 33, 46, 32])
  })

  it('stands a box with its feet centred on a point', () => {
    const b = boxStandingAt(100, 200, 22, 26)
    expect(b).toEqual({ x: 89, y: 174, w: 22, h: 26 })
    expect(boxCenterX(b)).toBe(100)
    expect(boxBottom(b)).toBe(200)
  })
})

describe('boxesOverlap', () => {
  const a = box(0, 0, 10, 10)

  it('overlaps when the boxes share area, either way round', () => {
    expect(boxesOverlap(a, box(5, 5, 10, 10))).toBe(true)
    expect(boxesOverlap(box(5, 5, 10, 10), a)).toBe(true)
    expect(boxesOverlap(a, box(2, 2, 3, 3))).toBe(true) // one inside the other
  })

  it('never counts boxes that only touch, on any side or corner', () => {
    expect(boxesOverlap(a, box(10, 0, 10, 10))).toBe(false)
    expect(boxesOverlap(a, box(-10, 0, 10, 10))).toBe(false)
    expect(boxesOverlap(a, box(0, 10, 10, 10))).toBe(false)
    expect(boxesOverlap(a, box(0, -10, 10, 10))).toBe(false)
    expect(boxesOverlap(a, box(10, 10, 10, 10))).toBe(false)
  })

  it('needs an overlap of more than twice the inset', () => {
    const b = box(7, 0, 10, 10) // three units of overlap
    expect(boxesOverlap(a, b, 1.4)).toBe(true)
    expect(boxesOverlap(a, b, 1.5)).toBe(false)
    expect(boxesOverlap(a, box(0, 7, 10, 10), 1.5)).toBe(false)
  })

  it('counts a point strictly inside a box, never one on its edge', () => {
    expect(boxesOverlap(a, box(5, 5, 0, 0))).toBe(true)
    expect(boxesOverlap(a, box(10, 5, 0, 0))).toBe(false)
    expect(boxesOverlap(a, box(0, 0, 0, 0))).toBe(false)
  })
})

describe('circleTouchesBox', () => {
  const b = box(100, 100, 16, 16)

  it('touches a box it reaches into, from inside or beside', () => {
    expect(circleTouchesBox(108, 108, 2, b)).toBe(true)
    expect(circleTouchesBox(100 - 12.9, 108, 13, b)).toBe(true)
  })

  it('does not touch a box it is only tangent to, on a side or at a corner', () => {
    expect(circleTouchesBox(100 - 13, 108, 13, b)).toBe(false)
    expect(circleTouchesBox(108, 116 + 13, 13, b)).toBe(false)
    expect(circleTouchesBox(116 + 3, 116 + 4, 5, b)).toBe(false) // a 3-4-5 corner
    expect(circleTouchesBox(116 + 3, 116 + 4, 5.01, b)).toBe(true)
  })
})

describe('distance, clamp and approach', () => {
  it('measures straight-line distance', () => {
    expect(distance(0, 0, 3, 4)).toBe(5)
    expect(distance(3, 4, 0, 0)).toBe(5)
    expect(distance(-1, -1, -1, -1)).toBe(0)
  })

  it('clamps into a range, ends included', () => {
    expect(clamp(-5, 0, 10)).toBe(0)
    expect(clamp(15, 0, 10)).toBe(10)
    expect(clamp(7, 0, 10)).toBe(7)
    expect(clamp(0, 0, 10)).toBe(0)
    expect(clamp(10, 0, 10)).toBe(10)
  })

  it('approaches a target by at most a step and never overshoots', () => {
    expect(approach(0, 10, 3)).toBe(3)
    expect(approach(9, 10, 3)).toBe(10)
    expect(approach(10, 0, 3)).toBe(7)
    expect(approach(1, 0, 3)).toBe(0)
    expect(approach(4, 4, 3)).toBe(4)
  })
})
