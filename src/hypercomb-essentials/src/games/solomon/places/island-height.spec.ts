import { describe, expect, it } from 'vitest'
import { buildIsland, islandTerrainAt } from './island.js'
import { ISLAND_DEF, theIsland } from './rpg-overworld.js'

describe('the island keeps its heights', () => {
  it('still builds the same cells and the same 28 houses', () => {
    const island = theIsland()
    let hash = 2166136261
    for (const byte of island.grid) { hash ^= byte; hash = Math.imul(hash, 16777619) >>> 0 }
    for (const stamp of island.stampOf) { hash ^= stamp & 0xff; hash = Math.imul(hash, 16777619) >>> 0 }
    expect(hash).toBe(3656382175)
    expect(island.houses).toHaveLength(28)
  })

  it('carries one finite height for every cell, the same on every build', () => {
    const island = buildIsland(ISLAND_DEF), again = buildIsland(ISLAND_DEF)
    expect(island.height).toBeInstanceOf(Float32Array)
    expect(island.height!.length).toBe(island.cols * island.rows)
    expect(island.settled!.length).toBe(island.cols * island.rows)
    expect([...island.height!].every(Number.isFinite)).toBe(true)
    expect([...again.height!]).toEqual([...island.height!])
  })

  it('stands the wild rock and snow high, and lays the settled valley low', () => {
    const island = theIsland()
    let wild = 0, settled = 0
    for (let row = 0; row < island.rows; row++) for (let col = 0; col < island.cols; col++) {
      const index = row * island.cols + col, height = island.height![index]!
      const terrain = islandTerrainAt(island, col, row)
      if ((terrain === 'rock' || terrain === 'snow') && island.settled![index] === 0 && island.stampOf[index] === -1) {
        expect(height, `${terrain} at ${col},${row}`).toBeGreaterThanOrEqual(0.7 - 1e-6)
        wild++
      }
      if (island.settled![index] === 1 && island.stampOf[index] === -1 && terrain !== 'deep' && terrain !== 'water') {
        expect(height, `settled ${terrain} at ${col},${row}`).toBeGreaterThanOrEqual(0.36 - 1e-6)
        expect(height, `settled ${terrain} at ${col},${row}`).toBeLessThanOrEqual(0.55 + 1e-6)
        settled++
      }
    }
    expect(wild).toBeGreaterThan(100)
    expect(settled).toBeGreaterThan(50)
  })
})
