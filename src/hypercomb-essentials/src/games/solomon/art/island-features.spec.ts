import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isWalkableTerrain, islandTerrainAt } from '../places/island.js'
import { SEVENFOLD_VALLEY, islandOf, type WorldDefinition } from '../places/rpg-overworld.js'
import { GREENWOOD } from '../places/worlds.js'
import { BAKED_LOOKS, breakCrest, drawFeature, drawFeatureBreath, featureFootprint, islandFeatures, type IslandFeature } from './island-features.js'
import { ridgeCrest } from './island-relief.js'
import { WORLD_PALETTE } from './world-palette.js'

function featuresOf(world: WorldDefinition): { features: IslandFeature[]; terrainAt: (col: number, row: number) => ReturnType<typeof islandTerrainAt> } {
  const island = islandOf(world.island)
  const terrainAt = (col: number, row: number) => islandTerrainAt(island, col, row)
  return { features: islandFeatures(world, terrainAt, ridgeCrest(island)), terrainAt }
}
const byId = (features: readonly IslandFeature[], id: string): IslandFeature | undefined => features.find(feature => feature.id === id)

/** A drawing context that remembers the calls made on it. */
function recordingContext(): { ctx: CanvasRenderingContext2D; calls: { name: string; args: unknown[] }[]; fills: string[] } {
  const calls: { name: string; args: unknown[] }[] = [], fills: string[] = []
  const gradient = { addColorStop: (_offset: number, color: string) => { fills.push(color) } }
  const target: Record<string | symbol, unknown> = {}
  const ctx = new Proxy(target, {
    get(_, key) {
      if (key in target) return target[key]
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient
      return (...args: unknown[]) => { calls.push({ name: String(key), args }) }
    },
    set(_, key, value) { target[key] = value; if (key === 'globalAlpha') calls.push({ name: 'globalAlpha', args: [value] }); return true },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls, fills }
}

describe('the ways in the island bakes into its ground', () => {
  beforeEach(() => {
    vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} bezierCurveTo() {} closePath() {} arc() {} rect() {} })
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('bakes the six looks a participant may give a door, and draws the Tower as its sprite', () => {
    expect([...BAKED_LOOKS].sort()).toEqual(['cave', 'door', 'hole', 'pass', 'trail', 'well'])
    expect(BAKED_LOOKS.has('tower')).toBe(false)
  })

  it('opens each cavern of the valley as a cave under a knoll, the stair as a pass and the deer track as a trail', () => {
    const { features } = featuresOf(SEVENFOLD_VALLEY)
    for (const id of ['wayfarer-cavern', 'highland-cavern']) {
      expect(byId(features, id)).toMatchObject({ look: 'cave', inFace: false, baked: true })
    }
    expect(byId(features, 'spine-stair')).toMatchObject({ look: 'pass', baked: true })
    expect(byId(features, 'chart-door')).toMatchObject({ look: 'door', baked: true, inFace: true })
    expect(byId(features, 'solomons-kingdom-tower')).toMatchObject({ look: 'tower', baked: false })
    expect(byId(features, 'solomons-kingdom-tower')!.roadRow).toBeGreaterThan(112)
    const trail = byId(features, 'deer-track')!
    expect(trail).toMatchObject({ look: 'trail', baked: true })
    // Its landings stand to the east, so the trail leads west into the wood.
    expect(trail.mouth).toMatchObject({ dx: -1, dy: 0 })
    expect(trail.depth).toBeGreaterThan(0)
  })

  it('gives every cavern a cave and every area a visible way in', () => {
    for (const world of [SEVENFOLD_VALLEY, GREENWOOD]) {
      const { features } = featuresOf(world)
      for (const dungeon of world.dungeons) expect(byId(features, dungeon.id)?.look, dungeon.id).toBe('cave')
      for (const area of world.areas) expect(features.some(feature => feature.place === area.id), area.id).toBe(true)
    }
  })

  it('opens the Greenwood root cave as a cave and the burrow as a hole', () => {
    const { features } = featuresOf(GREENWOOD)
    expect(byId(features, 'root-cave')).toMatchObject({ look: 'cave', baked: true })
    expect(byId(features, 'burrow')).toMatchObject({ look: 'hole', baked: true })
  })

  it('leaves shrines, people, residents, signs, caches and plots to their own sprites', () => {
    const { features } = featuresOf(SEVENFOLD_VALLEY)
    const places = new Set(features.map(feature => feature.place))
    const world = SEVENFOLD_VALLEY
    for (const place of [...world.shrines, ...world.people, ...world.residents, ...world.signs, ...world.caches, ...world.plots]) {
      expect(places.has(place.id), place.id).toBe(false)
    }
  })

  it('never paints over open ground more than half a cell above its own way in', () => {
    for (const world of [SEVENFOLD_VALLEY, GREENWOOD]) {
      const { features, terrainAt } = featuresOf(world)
      for (const feature of features) {
        expect(feature.footprint.length, feature.id).toBeGreaterThan(0)
        for (const rect of feature.footprint) {
          const row = Math.floor(rect.y0)
          if (row < feature.row && isWalkableTerrain(terrainAt(Math.floor(rect.x0), row))) {
            expect(rect.y0, `${feature.id} at ${rect.x0},${rect.y0}`).toBeGreaterThanOrEqual(feature.row - 0.5)
          }
        }
      }
    }
  })

  it('cuts a cave into a rock face: the arch of rock above, and still never over the open ground beside it', () => {
    // One cave at (5.5, 5.5): rock rises over its own column, grass stands either side.
    const terrainAt = (col: number, row: number) => (col === 5 && row < 5 ? 'rock' : 'grass') as ReturnType<typeof islandTerrainAt>
    const world: WorldDefinition = { ...SEVENFOLD_VALLEY, dungeons: [{ ...SEVENFOLD_VALLEY.dungeons[0]!, id: 'face-cave', x: 5.5, y: 5.5 }], doors: [], areas: [] }
    const cave = byId(islandFeatures(world, terrainAt), 'face-cave')!
    expect(cave).toMatchObject({ look: 'cave', inFace: true, row: 5 })
    // The face lets it reach up into the rock, but over the grass only half a cell.
    expect(Math.min(...cave.footprint.map(rect => rect.y0))).toBeLessThan(4)
    for (const rect of cave.footprint) {
      if (Math.floor(rect.x0) !== 5) expect(rect.y0, `${rect.x0},${rect.y0}`).toBeGreaterThanOrEqual(4.5)
    }
    // The arch of rock is filled plain, not as a knoll's shape.
    const filled: { style: unknown; shaped: boolean }[] = [], arcs: number[] = []
    const target: Record<string | symbol, unknown> = {}
    const gradient = { addColorStop: () => {} }
    const ctx = new Proxy(target, {
      get(_, key) {
        if (key in target) return target[key]
        if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient
        return (...args: unknown[]) => {
          if (key === 'fill') filled.push({ style: target['fillStyle'], shaped: args.length > 0 })
          if (key === 'arc') arcs.push(args.length)
        }
      },
      set(_, key, value) { target[key] = value; return true },
    }) as unknown as CanvasRenderingContext2D
    expect(drawFeature(ctx, cave, 'under', 0, 0, 10)).toBe(true)
    expect(arcs.length).toBeGreaterThan(0)
    expect(filled).toContainEqual({ style: WORLD_PALETTE.rock.base, shaped: false })
    expect(filled.some(fill => fill.shaped)).toBe(false)
  })

  it('cuts a footprint cell by cell: whole over solid ground, a half-cell band over open ground above', () => {
    const terrainAt = (col: number, row: number) => (col === 0 && row === 0 ? 'rock' : 'grass') as ReturnType<typeof islandTerrainAt>
    const rects = featureFootprint({ x0: 0, y0: 0, x1: 2, y1: 3 }, 2, terrainAt)
    expect(rects).toContainEqual({ x0: 0, y0: 0, x1: 1, y1: 1 })
    expect(rects).not.toContainEqual(expect.objectContaining({ x0: 1, y0: 0 }))
    expect(rects).toContainEqual({ x0: 1, y0: 1.5, x1: 2, y1: 2 })
    expect(rects).toContainEqual({ x0: 1, y0: 2, x1: 2, y1: 3 })
  })

  it('clips every picture to its footprint before it draws', () => {
    const { features } = featuresOf(SEVENFOLD_VALLEY)
    for (const feature of features) {
      for (const pass of ['under', 'over', 'above'] as const) {
        const { ctx, calls } = recordingContext()
        if (!drawFeature(ctx, feature, pass, 0, 0, 10)) continue
        const clip = calls.findIndex(call => call.name === 'clip')
        expect(clip, `${feature.id} ${pass}`).toBeGreaterThan(0)
        const rects = calls.slice(0, clip).filter(call => call.name === 'rect')
        expect(rects).toHaveLength(feature.footprint.length)
        expect(calls[calls.length - 1]!.name).toBe('restore')
      }
    }
  })

  it('breathes light in a cave mouth, and holds it still when motion is reduced', () => {
    const { features } = featuresOf(SEVENFOLD_VALLEY)
    const cave = byId(features, 'wayfarer-cavern')!
    const glowAt = (time: number, still: boolean): string => {
      const { ctx, fills } = recordingContext()
      drawFeatureBreath(ctx, cave, 0, 0, 10, time, still)
      return fills[0]!
    }
    expect(glowAt(0.1, false)).not.toBe(glowAt(0.3, false))
    expect(glowAt(0.1, true)).toBe(glowAt(0.3, true))
    expect(glowAt(0.1, true)).toBe('rgba(255, 157, 60, 0.28)')
    const { ctx, calls } = recordingContext()
    drawFeatureBreath(ctx, byId(features, 'spine-stair')!, 0, 0, 10, 0, false)
    expect(calls).toHaveLength(0)
  })

  it('shades only the trail area\'s own cells, never the road beside it or the wood across it', () => {
    const { features } = featuresOf(SEVENFOLD_VALLEY)
    const trail = byId(features, 'deer-track')!
    const area = SEVENFOLD_VALLEY.areas.find(candidate => candidate.id === 'deer-track')!
    expect(trail.cells).toEqual(area.cells)
    const inside = new Set(area.cells.map(([col, row]) => `${col},${row}`))
    const { ctx, calls } = recordingContext()
    drawFeature(ctx, trail, 'under', 0, 0, 10)
    const fills = calls.filter(call => call.name === 'fillRect').map(call => call.args as number[])
    expect(fills.length).toBeGreaterThan(0)
    for (const [x, y, width, height] of fills) {
      expect(width).toBe(10)
      expect(height).toBe(10)
      expect(inside.has(`${x! / 10},${y! / 10}`), `${x! / 10},${y! / 10}`).toBe(true)
      // Column 72 is the Whisperwood road; 73 is the wood across it.
      expect(x! / 10).toBeLessThan(72)
    }
  })

  it('climbs the Spine Stair to the ridge crest and notches the crest where it arrives', () => {
    const island = islandOf(SEVENFOLD_VALLEY.island)
    const crest = ridgeCrest(island)
    const { features } = featuresOf(SEVENFOLD_VALLEY)
    const stair = byId(features, 'spine-stair')!
    const notch = stair.notch!
    expect(notch).not.toBeNull()
    // The notch stands on the crest, above the stair and within its width.
    const nearest = crest.flat().reduce((best, point) => (Math.abs(point.x - notch.x) < Math.abs(best.x - notch.x) && point.y < stair.y ? point : best))
    expect(Math.abs(notch.y - nearest.y)).toBeLessThan(0.3)
    expect(Math.abs(notch.x - stair.x)).toBeLessThan(0.95)
    expect(notch.y).toBeLessThan(stair.y - 3)
    // Its footprint reaches the notch, so the notch is never clipped away.
    expect(Math.min(...stair.footprint.map(rect => rect.y0))).toBeLessThanOrEqual(notch.y - 0.3)
    // The V is drawn with its tip on the crest point.
    const { ctx, calls } = recordingContext()
    drawFeature(ctx, stair, 'under', 0, 0, 10)
    const lines = calls.filter(call => call.name === 'lineTo').map(call => call.args as number[])
    expect(lines.some(([x, y]) => Math.abs(x! - notch.x * 10) < 1e-6 && Math.abs(y! - (notch.y + 0.25) * 10) < 1e-6)).toBe(true)
    // The crest breaks there: no point is left within the notch, and the line
    // through it is split in two.
    const broken = breakCrest(crest, [stair])
    for (const point of broken.flat()) {
      expect(Math.abs(point.x - notch.x) < 0.36 && Math.abs(point.y - notch.y) < 0.6, `${point.x},${point.y}`).toBe(false)
    }
    expect(broken.length).toBe(crest.length + 1)
  })

  it('leaves a pass with no crest above it a short stair and no notch', () => {
    const island = islandOf(SEVENFOLD_VALLEY.island)
    const terrainAt = (col: number, row: number) => islandTerrainAt(island, col, row)
    const stair = byId(islandFeatures(SEVENFOLD_VALLEY, terrainAt), 'spine-stair')!
    expect(stair.notch).toBeNull()
    expect(breakCrest(ridgeCrest(island), [stair])).toEqual(ridgeCrest(island))
  })
})
