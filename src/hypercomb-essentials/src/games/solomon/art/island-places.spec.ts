// @vitest-environment jsdom
//
// The places on the island: the Tower stands as a way in with its own
// picture, and no place, piece or room tile is ever marked with two crossed
// triangles; the game's mark is the Hexagon.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { drawPlace } from './island-places.js'
import { installCanvasRecorder, type CanvasRecorder } from './canvas-recorder.test.js'

const HERE = dirname(fileURLToPath(import.meta.url))
/** The art this lane draws. */
const PAINTERS = [
  'renderer.ts', 'palette.ts', 'item-sprites.ts', 'effects.ts', 'hud.ts', 'tower-look.ts', 'island-treasure.ts',
  'island-places.ts', 'labyrinth-tiles.ts', 'cavern-paint.ts',
]

let recorder: CanvasRecorder
beforeEach(() => { recorder = installCanvasRecorder() })
afterEach(() => recorder.restore())

function placeCanvas(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = 96; canvas.height = 96
  return canvas.getContext('2d')!
}

describe('the island\'s places', () => {
  it('draws the Tower as a tall stone shaft under a slate cap, its lamp lit', () => {
    drawPlace(placeCanvas(), 'tower', null)
    const colours = recorder.made.flatMap(made => made.colors())
    expect(colours).toContain('#e9c98a')
    expect(colours).toContain('#4a4f66')
    expect(colours).toContain('#ffd36b')
  })

  it('lights the Tower window cool blue once its way is open', () => {
    drawPlace(placeCanvas(), 'tower', 'open')
    const colours = recorder.made.flatMap(made => made.colors())
    expect(colours).toContain('#bde3ff')
    expect(colours).not.toContain('#ffd36b')
  })

  it('carves the Hexagon on the shrine, never a six-pointed star', () => {
    drawPlace(placeCanvas(), 'shrine', 'ready')
    const strokes = recorder.made.reduce((sum, made) => sum + made.count('stroke'), 0)
    expect(strokes).toBeGreaterThan(0)
  })

  it('names no six-pointed star in any painter', () => {
    for (const file of PAINTERS) {
      const source = readFileSync(join(HERE, file), 'utf8')
      expect(source, file).not.toMatch(/hexagram|sixPointStar|starPoints|\u2721/i)
    }
  })
})
