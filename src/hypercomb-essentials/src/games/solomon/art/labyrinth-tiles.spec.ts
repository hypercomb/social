// @vitest-environment jsdom
//
// The puzzle rooms' baked tiles: the laid stone is the same cream-gold the
// rooms lay, and a relic wedge is baked in its own wedge's colour.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { HEXAGON_HEART, HEXAGON_WEDGE_COLORS } from './palette.js'
import { ROOM_RELIC_FALLBACK, ROOM_TILE_FALLBACK, bakeRoomRelic, bakeRoomTile } from './labyrinth-tiles.js'
import { installCanvasRecorder, type CanvasRecorder } from './canvas-recorder.test.js'

let recorder: CanvasRecorder
beforeEach(() => { recorder = installCanvasRecorder() })
afterEach(() => recorder.restore())

const lastColours = (): string[] => recorder.made[recorder.made.length - 1].colors()

describe('the puzzle rooms\' tiles', () => {
  it('bakes the laid stone and its cracked twin in cream-gold with a pressed hexagon', () => {
    expect(bakeRoomTile('brick', 1, 41)).toMatch(/^data:image\/png/)
    expect(lastColours()).toEqual(expect.arrayContaining(['#e9c98a', '#c99a52']))
    bakeRoomTile('cracked', 1, 41)
    expect(lastColours()).toContain('#e9c98a')
    expect(ROOM_TILE_FALLBACK.brick).toBe('#e9c98a')
  })

  it('bakes each relic wedge in its own colour, and the heart and the whole Hexagon', () => {
    HEXAGON_WEDGE_COLORS.forEach((wedge, point) => {
      expect(bakeRoomRelic('triangle', 40, point)).toMatch(/^data:image\/png/)
      expect(lastColours(), `wedge ${point}`).toContain(wedge)
    })
    bakeRoomRelic('hexagon', 40)
    expect(lastColours()).toContain(HEXAGON_HEART)
    bakeRoomRelic('star', 40)
    expect(lastColours()).toEqual(expect.arrayContaining([...HEXAGON_WEDGE_COLORS]))
    expect(ROOM_RELIC_FALLBACK.hexagon).toBe(HEXAGON_HEART)
  })
})
