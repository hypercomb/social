// @vitest-environment jsdom
//
// The pieces of the Hexagon and the skills, as the gain screen and the
// items table show them: the whole Hexagon is six coloured wedges round a
// heart, a wedge alone wears its own colour, and the skills are drawn as the
// game names them.

import { describe, expect, it } from 'vitest'
import { HEXAGON_HEART, HEXAGON_WEDGE_COLORS } from './palette.js'
import { drawPiece, drawSkill } from './island-treasure.js'
import { recordingContext } from './canvas-recorder.test.js'

describe('the pieces of the Hexagon', () => {
  it('draws the whole Hexagon as its six wedges round its heart', () => {
    const { ctx, colors } = recordingContext()
    drawPiece(ctx, 'star')
    for (const wedge of HEXAGON_WEDGE_COLORS) expect(colors()).toContain(wedge)
    expect(colors()).toContain(HEXAGON_HEART)
  })

  it('draws the heart cell alone, and each wedge in its own colour', () => {
    const heart = recordingContext()
    drawPiece(heart.ctx, 'hexagon')
    expect(heart.colors()).toContain(HEXAGON_HEART)
    for (const wedge of HEXAGON_WEDGE_COLORS) expect(heart.colors()).not.toContain(wedge)
    HEXAGON_WEDGE_COLORS.forEach((wedge, point) => {
      const one = recordingContext()
      drawPiece(one.ctx, 'triangle', point)
      expect(one.colors(), `wedge ${point}`).toContain(wedge)
      for (const other of HEXAGON_WEDGE_COLORS) if (other !== wedge) expect(one.colors()).not.toContain(other)
    })
  })
})

describe('the skills', () => {
  const colours = (skill: Parameters<typeof drawSkill>[1]): string[] => {
    const r = recordingContext()
    drawSkill(r.ctx, skill, 0.4)
    return r.colors()
  }

  it('draws the Ward of the Wright as a shield of cool light, the Kindle Ring as flames, Stillflame as a frozen candle', () => {
    expect(colours('ward')).toContain('#bde3ff')
    expect(colours('ember')).toContain('#ff8f4d')
    expect(colours('hold')).toEqual(expect.arrayContaining(['#f3ead8', '#bde3ff', '#d9a441']))
    expect(colours('stand')).toContain('#e9c98a')
  })
})
