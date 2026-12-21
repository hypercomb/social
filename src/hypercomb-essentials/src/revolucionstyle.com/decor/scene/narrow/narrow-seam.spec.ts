// revolucionstyle.com/decor/scene/narrow/narrow-seam.spec.ts
//
// THE NARROW SEAM (seams/narrow.ts, W2-19): it rearranges only the room, only
// where the surface is narrow, and there hands every artifact a spot of its
// own (never an anchor, so the camera reads the page and the spots are the
// picture), with no names beside the shelf. The page, and the room on a
// desk-sized surface, pass through as the layout made them.

import { describe, expect, it } from 'vitest'
import type { DecorRole } from '../../kit/decor.js'
import type { SceneArrangement, SceneRoom } from '../seams/layout.js'
import { sceneNarrow } from '../seams/narrow.js'

const ARTIFACTS: Record<string, { role: DecorRole; shape: { x: number; y: number; z: number } }> = {
  header: { role: 'header', shape: { x: 118.7, y: 34.8, z: 1 } },
  cigar: { role: 'beside-header', shape: { x: 84.9, y: 27.7, z: 1 } },
  scroll: { role: 'surface', shape: { x: 13, y: 13.6, z: 2.4 } },
  pen: { role: 'tool', shape: { x: 114.9, y: 83.5, z: 1 } },
  humidor: { role: 'seal', shape: { x: 2.2, y: 2.2, z: 0.6 } },
  flavour: { role: 'seal', shape: { x: 2.2, y: 2.2, z: 0.6 } },
}

function roomOf(width: number, height: number, framing: 'page' | 'room' | undefined, unmeasured: readonly string[] = []): SceneRoom {
  const names = Object.keys(ARTIFACTS)
  return {
    host: { clientWidth: width, clientHeight: height } as HTMLElement,
    header: { offsetWidth: 281, offsetHeight: 55, offsetTop: Math.round(height * 0.11), style: {} } as HTMLElement,
    stage: {
      names,
      shape: name => (unmeasured.includes(name) ? null : ARTIFACTS[name]?.shape ?? null),
      portable: name => ARTIFACTS[name]?.role === 'seal',
      spot: () => undefined,
      ...(framing ? { framing } : {}),
    },
    roleOf: name => ARTIFACTS[name]?.role,
    named: name => ({ label: name }),
  }
}

/** What the layout hands over in a room: everything at an anchor, the seals
 *  named on the shelf. */
function roomArrangement(): SceneArrangement {
  return {
    headerLeft: 47,
    placements: Object.entries(ARTIFACTS).map(([name, { role }], index) => ({
      name,
      spot: { x: 20 + index * 10, y: 300, width: 20 },
      standing: { anchor: role === 'seal' ? 'shelf' as const : role, index: 0 },
      ...(role === 'seal' ? { label: { x: 40, y: 300, size: 11 } } : {}),
    })),
    shelved: true,
  }
}

describe('the narrow seam', () => {
  it('lays the room out afresh at phone width: a spot for each, none at an anchor, no names', () => {
    const arranged = sceneNarrow.arrange(roomArrangement(), roomOf(375, 812, 'room'))
    expect(arranged.placements.map(placed => placed.name)).toEqual(['header', 'cigar', 'scroll', 'pen', 'humidor', 'flavour'])
    for (const placed of arranged.placements) {
      expect(placed.standing, `${placed.name} stands at no anchor`).toBeUndefined()
      expect(placed.label, `${placed.name} is not named beside the shelf`).toBeUndefined()
      expect(placed.spot.width).toBeGreaterThan(0)
    }
    expect(arranged.shelved).toBe(true)
    // The frame's words centred over the header.
    expect(arranged.headerLeft).toBeCloseTo((375 - 281) / 2, 6)
    // The header at the frame's header line, in the middle.
    const header = arranged.placements[0]!.spot
    expect(header.x).toBeCloseTo(375 / 2, 6)
  })

  it('does the same on a tablet held upright', () => {
    const arranged = sceneNarrow.arrange(roomArrangement(), roomOf(768, 1024, 'room'))
    expect(arranged.placements.every(placed => !placed.standing)).toBe(true)
  })

  it('passes the room through on a desk-sized surface', () => {
    const given = roomArrangement()
    expect(sceneNarrow.arrange(given, roomOf(1440, 900, 'room'))).toBe(given)
    expect(sceneNarrow.arrange(given, roomOf(1920, 1080, 'room'))).toBe(given)
  })

  it('passes the page through at every width: it already stands the shelf a finger apart', () => {
    const given = roomArrangement()
    expect(sceneNarrow.arrange(given, roomOf(375, 812, 'page'))).toBe(given)
    expect(sceneNarrow.arrange(given, roomOf(375, 812, undefined))).toBe(given)
  })

  it('leaves a lone artifact filling the room', () => {
    const lone: SceneArrangement = { headerLeft: 47, placements: [{ name: 'scroll', spot: { x: 187, y: 406, width: 300 } }], shelved: false }
    expect(sceneNarrow.arrange(lone, roomOf(375, 812, 'room'))).toBe(lone)
  })

  it('keeps what it cannot measure on the layout\'s spot, at no anchor and unnamed', () => {
    const arranged = sceneNarrow.arrange(roomArrangement(), roomOf(375, 812, 'room', ['flavour']))
    const flavour = arranged.placements.find(placed => placed.name === 'flavour')!
    expect(flavour).toEqual({ name: 'flavour', spot: { x: 70, y: 300, width: 20 } })
    expect(arranged.placements.filter(placed => placed.standing)).toEqual([])
  })
})
