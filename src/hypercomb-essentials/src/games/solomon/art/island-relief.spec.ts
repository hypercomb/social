import { describe, expect, it } from 'vitest'
import { buildIsland, islandTerrainAt, type Island } from '../places/island.js'
import { ISLAND_DEF, theIsland } from '../places/rpg-overworld.js'
import {
  OCCLUSION_MAX, RIDGE_MIN_HEIGHT, STEEP_ROAD, ambientOcclusion, cliffFaceHeight, distanceToLand, islandHeightAt, reliefRaster,
  ridgeCrest, roadGradient, screeStones, underCanopy,
} from './island-relief.js'

/** An island without heights, as an older build or a hand-made one carries. */
function flat(island: Island): Island {
  const { height: _height, settled: _settled, ...rest } = island
  return rest
}

describe('the island relief', () => {
  const island = theIsland()

  it('lights and shades only in bands 0, 1 and 2, and leaves the settled valley alone', () => {
    // The middle of the range, with the valley's edge in it.
    const col0 = 96, row0 = 30, cols = 48, rows = 48, px = 2
    const raster = reliefRaster(island, col0, row0, cols, rows, px)
    let lit = 0, shaded = 0
    for (let index = 0; index < raster.band.length; index++) {
      const band = raster.band[index]!
      expect([0, 1, 2]).toContain(band)
      if (band === 1) lit++
      if (band === 2) shaded++
      expect(raster.alpha[index]).toBeGreaterThanOrEqual(0)
      expect(raster.alpha[index]).toBeLessThanOrEqual(1)
      const col = col0 + Math.floor((index % raster.width) / px), row = row0 + Math.floor(Math.floor(index / raster.width) / px)
      if (island.settled![row * island.cols + col] === 1) expect(band).toBe(0)
    }
    expect(lit).toBeGreaterThan(0)
    expect(shaded).toBeGreaterThan(0)
    expect(lit + shaded).toBeLessThan(raster.band.length)
  })

  it('leaves the settled valley flat', () => {
    const raster = reliefRaster(island, 56, 106, 30, 24, 2)
    expect(raster.band.every(band => band === 0)).toBe(true)
  })

  it('draws no relief at all on an island with no heights', () => {
    const raster = reliefRaster(flat(island), 0, 0, 40, 40)
    expect(raster.band.every(band => band === 0)).toBe(true)
  })

  it('shades each cell between none and the most a hollow may take', () => {
    const shade = ambientOcclusion(island)
    expect(shade.length).toBe(island.cols * island.rows)
    expect(Math.min(...shade)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...shade)).toBeLessThanOrEqual(OCCLUSION_MAX + 1e-6)
    expect(shade.some(value => value > 0)).toBe(true)
  })

  it('keeps the crest of the range only on high wild ground', () => {
    const lines = ridgeCrest(island)
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) {
      expect(line.length).toBeGreaterThanOrEqual(2)
      for (const point of line) {
        expect(islandHeightAt(island, point.x, point.y)).toBeGreaterThanOrEqual(RIDGE_MIN_HEIGHT - 1e-6)
        expect(island.settled![Math.floor(point.y) * island.cols + Math.floor(point.x)]).toBe(0)
      }
    }
  })

  it('counts how far the sea lies from land', () => {
    const distance = distanceToLand(island)
    for (let index = 0; index < island.grid.length; index += 97) {
      const col = index % island.cols, row = Math.floor(index / island.cols)
      const terrain = islandTerrainAt(island, col, row)
      if (terrain !== 'deep' && terrain !== 'water') expect(distance[index]).toBe(0)
      else expect(distance[index]).toBeGreaterThan(0)
    }
  })

  it('stands a cliff face taller where the land falls further', () => {
    for (let row = 0; row < island.rows - 1; row++) for (let col = 0; col < island.cols; col++) {
      const face = cliffFaceHeight(island, col, row)
      expect(face).toBeGreaterThanOrEqual(0.62)
      expect(face).toBeLessThanOrEqual(1.5)
    }
    expect(cliffFaceHeight(flat(island), 10, 10)).toBe(0.62)
  })

  it('points a road downhill, and calls flat ground flat', () => {
    expect(roadGradient(flat(island), 10, 10)).toEqual({ steepness: 0, downX: 0, downY: 0 })
    const slope = roadGradient(island, 120, 48)
    if (slope.steepness) expect(Math.hypot(slope.downX, slope.downY)).toBeCloseTo(1, 6)
  })

  it("cuts the island's climbing roads into terraces", () => {
    let climbing = 0
    for (let row = 0; row < island.rows; row++) for (let col = 0; col < island.cols; col++) {
      if (islandTerrainAt(island, col, row) === 'path' && roadGradient(island, col, row).steepness > STEEP_ROAD) climbing++
    }
    expect(climbing).toBeGreaterThan(0)
  })

  it('closes the wood over a road only where twelve or more trees stand round it', () => {
    expect(underCanopy((col, row) => (col + row) % 2 ? 'tree' : 'grass', 0, 0)).toBe(true)
    expect(underCanopy((col, row) => col === 0 || row === 0 ? 'tree' : 'grass', 0, 0)).toBe(false)
  })

  it('fans the same loose stones on a cell every time', () => {
    expect(screeStones(30, 40)).toEqual(screeStones(30, 40))
    for (const stone of screeStones(30, 40)) {
      expect(stone.y).toBeLessThanOrEqual(0.5)
      expect(stone.x).toBeGreaterThan(0)
      expect(stone.x).toBeLessThan(1)
    }
  })

  it('reads the same island the same way twice', () => {
    expect([...ambientOcclusion(buildIsland(ISLAND_DEF))]).toEqual([...ambientOcclusion(island)])
  })
})
