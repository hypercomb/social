// revolucionstyle.com/decor/stage/stage-room.spec.ts
//
// THE ROOM IN METRES (stage-room.ts): which anchor each artifact stands at by
// the rule of CT1, where in a row, how large, and how the camera sees it.
// The page lens is held to the very numbers the stage always drew with, so
// the stills cannot move.

import { describe, expect, it } from 'vitest'
import { DECOR_ANCHORS, DECOR_ROLES, type DecorAnchor, type DecorAnchors } from '../kit/decor.js'
import {
  PAGE_DISTANCE_METRES, STAGE_FOV, WORLD_PER_METRE,
  anchorPoint, anchorWidth, onSurface, pageLens, roomLens, stageStandings,
} from './stage-room.js'

/** An anchor for every role and the shelf; the seals and the shelf hold rows. */
const ROOM: DecorAnchors = Object.fromEntries(DECOR_ANCHORS.map((name, index) => {
  const anchor: DecorAnchor = name === 'seal' || name === 'shelf'
    ? { at: { x: index * 0.01, y: 0, z: 0 }, room: { x: 0.03, y: 0.03 }, step: { x: 0, y: -0.04, z: 0 } }
    : { at: { x: index * 0.01, y: 0, z: 0 }, room: { x: 0.1, y: 0.1 } }
  return [name, anchor]
})) as DecorAnchors

describe('which anchor each artifact stands at (CT1)', () => {
  it('gives the first in a role that role\'s anchor', () => {
    const stood = stageStandings([
      { name: 'cigar', role: 'beside-header' },
      { name: 'scroll', role: 'surface' },
    ], ROOM)
    expect([...stood]).toEqual([
      ['cigar', { anchor: 'beside-header', index: 0 }],
      ['scroll', { anchor: 'surface', index: 0 }],
    ])
  })

  it('sends a later arrival whose anchor holds one to the shelf, after what is already there', () => {
    const stood = stageStandings([
      { name: 'cutter', role: 'tool' },
      { name: 'lighter', role: 'tool' },
      { name: 'ashtray', role: 'prop' },
      { name: 'humidor', role: 'prop' },
    ], ROOM)
    expect(stood.get('cutter')).toEqual({ anchor: 'tool', index: 0 })
    expect(stood.get('lighter')).toEqual({ anchor: 'shelf', index: 0 })
    expect(stood.get('ashtray')).toEqual({ anchor: 'prop', index: 0 })
    expect(stood.get('humidor')).toEqual({ anchor: 'shelf', index: 1 })
  })

  it('stands a row at an anchor with a step', () => {
    const stood = stageStandings(['a', 'b', 'c'].map(name => ({ name, role: 'seal' as const })), ROOM)
    expect([...stood.values()]).toEqual([0, 1, 2].map(index => ({ anchor: 'seal', index })))
  })

  it('puts what states no role on the shelf, and what arrives twice where it first stood', () => {
    const stood = stageStandings([
      { name: 'loose', role: undefined },
      { name: 'scroll', role: 'surface' },
      { name: 'scroll', role: 'surface' },
    ], ROOM)
    expect([...stood]).toEqual([
      ['loose', { anchor: 'shelf', index: 0 }],
      ['scroll', { anchor: 'surface', index: 0 }],
    ])
  })

  it('leaves out what has nowhere to go in a setting with no shelf', () => {
    const { shelf: _shelf, ...unshelved } = ROOM
    const stood = stageStandings([{ name: 'a', role: 'tool' }, { name: 'b', role: 'tool' }], unshelved)
    expect([...stood.keys()]).toEqual(['a'])
  })

  it('stands only the roles a room sets out at their anchors, and the rest on the shelf in the order they arrived', () => {
    const arrivals = [
      { name: 'header', role: 'header' as const },
      { name: 'humidor', role: 'prop' as const },
      { name: 'cigar', role: 'beside-header' as const },
      { name: 'flavour', role: 'seal' as const },
      { name: 'scroll', role: 'surface' as const },
      { name: 'loose', role: undefined },
      { name: 'strength', role: 'seal' as const },
      { name: 'pen', role: 'tool' as const },
    ]
    const stood = stageStandings(arrivals, ROOM, ['header', 'beside-header', 'surface', 'tool'])
    expect([...stood]).toEqual([
      ['header', { anchor: 'header', index: 0 }],
      ['humidor', { anchor: 'shelf', index: 0 }],
      ['cigar', { anchor: 'beside-header', index: 0 }],
      ['flavour', { anchor: 'shelf', index: 1 }],
      ['scroll', { anchor: 'surface', index: 0 }],
      ['loose', { anchor: 'shelf', index: 2 }],
      ['strength', { anchor: 'shelf', index: 3 }],
      ['pen', { anchor: 'tool', index: 0 }],
    ])
    // A role set out still holds only what its anchor has room for.
    const tools = stageStandings([{ name: 'pen', role: 'tool' }, { name: 'cutter', role: 'tool' }], ROOM, ['tool'])
    expect([...tools.values()]).toEqual([{ anchor: 'tool', index: 0 }, { anchor: 'shelf', index: 0 }])
    // Every role set out, or none said: the rule alone.
    expect(stageStandings(arrivals, ROOM, [...DECOR_ROLES])).toEqual(stageStandings(arrivals, ROOM))
    // Nothing set out: everything waits on the shelf.
    expect([...stageStandings(arrivals, ROOM, []).values()].every(stand => stand.anchor === 'shelf')).toBe(true)
  })
})

describe('where, and how large, at an anchor', () => {
  const row: DecorAnchor = { at: { x: 0.1, y: 0.2, z: 0 }, room: { x: 0.05, y: 0.02 }, step: { x: 0.01, y: -0.03, z: 0.002 } }

  it('stands the first at the anchor and each after it a step further on', () => {
    expect(anchorPoint(row)).toEqual({ x: 0.1, y: 0.2, z: 0 })
    expect(anchorPoint(row, 2)).toEqual({ x: 0.1 + 0.02, y: 0.2 - 0.06, z: 0.004 })
  })

  it('draws a thing as large as the anchor\'s room allows, no wider and no taller', () => {
    // Wide and flat: the width decides.
    expect(anchorWidth(row, { x: 10, y: 1 })).toBe(0.05)
    // Tall: the height decides, the width follows the shape.
    expect(anchorWidth(row, { x: 1, y: 2 })).toBeCloseTo(0.01, 12)
  })
})

describe('the camera', () => {
  it('reads the page from the distance and through the lens the stage has always used', () => {
    expect(WORLD_PER_METRE).toBe(128)
    expect(STAGE_FOV).toBe(32)
    expect(PAGE_DISTANCE_METRES * WORLD_PER_METRE).toBe(100)
    for (const height of [600, 768, 900, 1080]) {
      const lens = pageLens(height)
      // Exactly the expression the stage drew with before it spoke metres.
      expect(lens.unit).toBe((2 * 100 * Math.tan((32 * Math.PI) / 360)) / height)
      expect(lens).toMatchObject({ distance: 100, x: 0, y: 0 })
    }
  })

  it('puts a point of the plane where the page reads it, and back', () => {
    const surface = { width: 1440, height: 900 }
    const lens = pageLens(surface.height)
    const at = onSurface(lens, surface, { x: 0, y: 0, z: 0 })
    expect(at).toMatchObject({ x: 720, y: 450 })
    const right = onSurface(lens, surface, { x: 10, y: 5, z: 0 })
    expect(right.x).toBeCloseTo(720 + 10 / lens.unit, 9)
    expect(right.y).toBeCloseTo(450 - 5 / lens.unit, 9)
    // Nearer is larger.
    expect(onSurface(lens, surface, { x: 10, y: 0, z: 6 }).scale).toBeGreaterThan(right.scale)
  })

  it('fits the room to what stands in it, with a margin kept clear on every side', () => {
    const surface = { width: 1200, height: 800 }
    const boxes = [
      { x: -40, y: 10, width: 20, height: 20 },
      { x: 30, y: -15, width: 10, height: 30 },
    ]
    const lens = roomLens(boxes, surface, 0.1)
    for (const box of boxes) {
      for (const [dx, dy] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const corner = onSurface(lens, surface, { x: box.x + (dx * box.width) / 2, y: box.y + (dy * box.height) / 2, z: 0 })
        expect(corner.x).toBeGreaterThanOrEqual(surface.width * 0.1 - 1e-6)
        expect(corner.x).toBeLessThanOrEqual(surface.width * 0.9 + 1e-6)
        expect(corner.y).toBeGreaterThanOrEqual(surface.height * 0.1 - 1e-6)
        expect(corner.y).toBeLessThanOrEqual(surface.height * 0.9 + 1e-6)
      }
    }
    // It looks at the middle of what stands there.
    expect(lens.x).toBeCloseTo(-7.5, 9)
    expect(lens.y).toBeCloseTo(-5, 9)
  })

  it('reads the page when nothing stands in the room', () => {
    expect(roomLens([], { width: 1000, height: 700 })).toEqual(pageLens(700))
  })
})

describe('an anchor that names its places (contract version 4, W2-CT)', () => {
  const at = (x: number, y: number, z = 0) => ({ x, y, z })
  const fan: DecorAnchor = { at: at(0.4, 0.2), room: { x: 0.04, y: 0.04 }, places: [at(0.4, 0.2), at(0.46, 0.16), at(0.41, 0.1)] }
  const fanned: Partial<DecorAnchors> = { seal: fan, shelf: { at: at(0.5, 0.3), room: { x: 0.05, y: 0.05 }, step: at(0, -0.06) } }

  it('stands the nth at the nth place it names, and holds as many as it names', () => {
    const standing = stageStandings(['a', 'b', 'c', 'd'].map(name => ({ name, role: 'seal' as const })), fanned)
    expect([...standing.values()]).toEqual([
      { anchor: 'seal', index: 0 }, { anchor: 'seal', index: 1 }, { anchor: 'seal', index: 2 }, { anchor: 'shelf', index: 0 },
    ])
    expect([0, 1, 2].map(index => anchorPoint(fan, index))).toEqual([at(0.4, 0.2), at(0.46, 0.16), at(0.41, 0.1)])
  })

  it('steps on from the last place it names, where it also has a step', () => {
    const both: DecorAnchor = { ...fan, step: at(0, -0.05) }
    expect(anchorPoint(both, 2)).toEqual(at(0.41, 0.1))
    expect(anchorPoint(both, 4)).toEqual({ x: 0.41, y: 0.1 - 0.1, z: 0 })
    // With no step, past its places it stands at the last.
    expect(anchorPoint(fan, 5)).toEqual(at(0.41, 0.1))
  })
})
