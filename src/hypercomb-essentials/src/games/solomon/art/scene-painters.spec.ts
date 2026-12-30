import { describe, expect, it } from 'vitest'
import { SCENE_LIGHTS, SCENE_PAINTERS, spotCentroid } from '../places/scene-format.js'
import { CHART_ROOM_SCENE, SCENES } from '../places/scenes.js'
import { ISLAND_DEF } from '../places/rpg-overworld.js'
import {
  CHART_HEIGHT, CHART_PINS, CHART_WIDTH, SCENE_FLAT_COLOR, SCENE_SIZES_KEPT, ScenePictureCache, chartPoint, paintScene, paintSceneLayer, sceneLayers,
} from './scene-painters.js'

/** A 2D context that accepts anything and counts what is drawn. */
function stubContext(): { ctx: CanvasRenderingContext2D; calls: () => number } {
  let calls = 0
  const result: Record<string, unknown> = { addColorStop: () => {}, width: 10, data: new Uint8ClampedArray(4) }
  const state: Record<string | symbol, unknown> = {}
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key]
      return () => { calls++; return result }
    },
    set(target, key, value) { target[key] = value; return true },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls: () => calls }
}

/** A canvas without a page: only a size and a stub context. */
function stubCanvas(): HTMLCanvasElement {
  const { ctx } = stubContext()
  return { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement
}

const PIN_FOR_SPOT: Record<string, string> = {
  'pin-spine': 'spine-stair',
  'pin-whisperwood': 'deer-track',
  'pin-wayfarer': 'wayfarer-cavern',
  'pin-tidewater': 'tidewater-plot',
}

describe('the scene painters', () => {
  it('every painter paints every layer in every light, and with no canvas at all', () => {
    for (const word of SCENE_PAINTERS) {
      for (const light of SCENE_LIGHTS) {
        for (let layer = 0; layer < sceneLayers(word); layer++) {
          const { ctx, calls } = stubContext()
          paintSceneLayer(ctx, word, 9, layer, 320, 200, light)
          expect(calls(), `${word} ${light} ${layer}`).toBeGreaterThan(0)
          expect(() => paintSceneLayer(null, word, 9, layer, 320, 200, light)).not.toThrow()
        }
        expect(() => paintScene(stubContext().ctx, word, 3, 160, 100, light)).not.toThrow()
      }
      expect(SCENE_FLAT_COLOR[word]).toHaveLength(3)
    }
    expect(sceneLayers('vista')).toBe(3)
    expect(sceneLayers('chart')).toBe(1)
  })

  it('paints a scene once per size and light, and keeps the last two sizes', () => {
    const cache = new ScenePictureCache(stubCanvas)
    const picture = { paint: 'painting' as const, seed: 2209 }
    const first = cache.layers('a', picture, 'night', 400, 320, 1)
    expect(cache.painted).toBe(1)
    expect(cache.layers('a', picture, 'night', 400, 320, 1)).toBe(first)
    expect(cache.painted).toBe(1)
    cache.layers('a', picture, 'night', 500, 400, 1)
    expect(cache.painted).toBe(2)
    cache.layers('a', picture, 'night', 400, 320, 1)
    expect(cache.painted).toBe(2)
    cache.layers('a', picture, 'day', 400, 320, 1)
    expect(cache.painted).toBe(3)
    expect(SCENE_SIZES_KEPT).toBe(2)
    // The two last used are kept; the one used longest ago has to be painted again.
    cache.layers('a', picture, 'night', 400, 320, 1)
    expect(cache.painted).toBe(3)
    cache.layers('a', picture, 'night', 500, 400, 1)
    expect(cache.painted).toBe(4)
    const vista = cache.layers('b', { paint: 'vista', seed: 1 }, 'dusk', 300, 200, 2)
    expect(vista).toHaveLength(3)
    expect(vista[0]!.width).toBe(600)
    cache.clear()
    cache.layers('a', picture, 'night', 400, 320, 1)
    expect(cache.painted).toBe(6)
  })

  it('forgets one scene: its bitmaps are freed, other scenes stay, and the next call paints again', () => {
    const cache = new ScenePictureCache(stubCanvas)
    const picture = { paint: 'vista', seed: 3 } as const
    const vista = cache.layers('a', picture, 'dusk', 300, 200, 2)
    const chart = cache.layers('b', { paint: 'chart', seed: 1 }, 'night', 300, 200, 1)
    expect(cache.painted).toBe(2)
    cache.forget('a')
    expect(vista.every(canvas => canvas.width === 0 && canvas.height === 0)).toBe(true)
    expect(chart[0]!.width).toBe(300)
    expect(cache.layers('b', { paint: 'chart', seed: 1 }, 'night', 300, 200, 1)).toBe(chart)
    expect(cache.painted).toBe(2)
    cache.layers('a', picture, 'dusk', 300, 200, 2)
    expect(cache.painted).toBe(3)
    cache.forget('nothing-held')
    expect(cache.painted).toBe(3)
  })

  it('pins the chart where the island holds each place, within one cell', () => {
    const cell = [CHART_WIDTH / ISLAND_DEF.cols, CHART_HEIGHT / ISLAND_DEF.rows]
    // The Tower is drawn on the chart but has no spot of its own.
    expect(CHART_PINS.map(pin => pin.id).sort()).toEqual([...Object.values(PIN_FOR_SPOT), 'solomons-kingdom-tower'].sort())
    expect(CHART_ROOM_SCENE.spots.some(spot => spot.id === 'pin-tower')).toBe(false)
    for (const [spotId, pinId] of Object.entries(PIN_FOR_SPOT)) {
      const pin = CHART_PINS.find(candidate => candidate.id === pinId)!
      const spot = CHART_ROOM_SCENE.spots.find(candidate => candidate.id === spotId)!
      const [x, y] = chartPoint(pin.col, pin.row)
      const [cx, cy] = spotCentroid(spot.shape)
      expect(Math.abs(cx - x), `${spotId} across`).toBeLessThanOrEqual(cell[0]!)
      expect(Math.abs(cy - y), `${spotId} down`).toBeLessThanOrEqual(cell[1]!)
    }
    expect(SCENES.every(scene => 'paint' in scene.picture)).toBe(true)
  })
})
