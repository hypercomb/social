// revolucionstyle.com/decor/scene/seams/layout.spec.ts
//
// THE HEADER'S COMPANION IS FOUND BY ITS ROLE (CT1 `beside-header`, CT6):
// whatever stands in that role goes small to the left of the journal's
// words, whatever its word; an artifact that does not, whatever its word, is
// laid out with the rest. Today's spots for today's artifacts are held by the
// characterisation specs (../../characterisation/journal-layout.spec.ts).

import { describe, expect, it } from 'vitest'
import type { DecorRole } from '../../kit/decor.js'
import { sceneLayout, type SceneRoom } from './layout.js'

const WIDTH = 1440, HEIGHT = 900
const HEADER = { width: 560, height: 62, top: Math.round(HEIGHT * 0.11) }

/** A surface measured as a browser would, with the stage's say on each
 *  artifact: carried (on the shelf) or standing. */
function roomOf(artifacts: Record<string, { role: DecorRole; portable?: boolean }>): SceneRoom {
  const names = Object.keys(artifacts)
  return {
    host: { clientWidth: WIDTH, clientHeight: HEIGHT } as HTMLElement,
    header: { offsetWidth: HEADER.width, offsetHeight: HEADER.height, offsetTop: HEADER.top, style: {} } as HTMLElement,
    stage: {
      names,
      shape: () => ({ x: 1, y: 1.4, z: 0.1 }),
      portable: name => !!artifacts[name]?.portable,
      spot: () => undefined,
    },
    roleOf: name => artifacts[name]?.role,
    named: name => ({ label: name }),
  }
}

describe('the layout seam', () => {
  it('stands whatever is beside the header to the left of the words, by its role', () => {
    const arranged = sceneLayout.arrange(roomOf({
      page: { role: 'surface' },
      ashtray: { role: 'beside-header' },
      mark: { role: 'seal', portable: true },
    }))!
    const size = Math.max(96, Math.min(230, WIDTH * 0.15))
    const gap = size * 0.16
    const words = Math.max(8 + size + gap, (WIDTH - HEADER.width) / 2)
    const left = words - gap - size
    expect(arranged.headerLeft).toBe(words)
    expect(arranged.placements[0]).toEqual({
      name: 'ashtray',
      spot: { x: left + size / 2, y: HEADER.top + HEADER.height * 0.4, width: size },
    })
    expect(arranged.placements.map(placed => placed.name)).toEqual(['ashtray', 'page', 'mark'])
  })

  it('never by its word: a cigar in another role is laid out with the rest, and the words are centred', () => {
    const arranged = sceneLayout.arrange(roomOf({
      cigar: { role: 'prop' },
      page: { role: 'surface' },
    }))!
    expect(arranged.headerLeft).toBe(Math.max(8, (WIDTH - HEADER.width) / 2))
    expect(arranged.placements.map(placed => placed.name)).toEqual(['cigar', 'page'])
    expect(arranged.placements.every(placed => placed.spot.y > HEADER.top + HEADER.height)).toBe(true)
  })

  it('names each carried artifact on the shelf when there is room, and takes charge of the names', () => {
    const arranged = sceneLayout.arrange(roomOf({
      page: { role: 'surface' },
      mark: { role: 'seal', portable: true },
    }))!
    expect(arranged.shelved).toBe(true)
    expect(arranged.placements.find(placed => placed.name === 'mark')?.label).toBeDefined()
    expect(arranged.placements.find(placed => placed.name === 'page')?.label).toBeUndefined()
  })

  it('leaves a lone artifact to fill the room, and the names alone', () => {
    const arranged = sceneLayout.arrange(roomOf({ page: { role: 'surface' } }))!
    expect(arranged.shelved).toBe(false)
    expect(arranged.placements).toEqual([{ name: 'page', spot: { x: WIDTH / 2, y: HEIGHT / 2, width: Math.min(WIDTH * 0.8, HEIGHT * 0.8 * (1 / 1.4)) } }])
  })

  it('says nothing while the surface has no size', () => {
    const room = roomOf({ page: { role: 'surface' } })
    expect(sceneLayout.arrange({ ...room, host: { clientWidth: 0, clientHeight: 0 } as HTMLElement })).toBeNull()
  })
})
