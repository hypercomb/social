import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { islandTerrainAt } from '../places/island.js'
import { SEVENFOLD_VALLEY, theIsland } from '../places/rpg-overworld.js'
import { islandFeatures } from './island-features.js'
import { BAKE_BUDGET_MS, IslandPainter, type IslandCamera, type IslandPaintOptions } from './island-paint.js'
import { STEEP_ROAD, roadGradient } from './island-relief.js'
import { WORLD_PALETTE } from './world-palette.js'

/** A drawing context that does nothing and remembers what it was asked. */
interface FakeContext {
  readonly ctx: CanvasRenderingContext2D; readonly calls: string[]; readonly styles: unknown[]
  /** Every stroke style set, in order. */
  readonly strokes: unknown[]
  /** The path calls with their arguments, in order. */
  readonly paths: { readonly name: string; readonly args: readonly number[] }[]
}
const PATH_CALLS: ReadonlySet<string> = new Set(['beginPath', 'moveTo', 'lineTo', 'closePath'])
let contexts: FakeContext[] = []
function fakeContext(): FakeContext {
  const calls: string[] = [], styles: unknown[] = [], strokes: unknown[] = []
  const paths: { name: string; args: number[] }[] = []
  const gradient = { addColorStop: () => {} }
  const target: Record<string | symbol, unknown> = {}
  const ctx = new Proxy(target, {
    get(_, key) {
      if (key in target) return target[key]
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient
      if (key === 'createImageData') return (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) })
      if (key === 'createPattern') return () => null
      if (key === 'measureText') return () => ({ width: 0 })
      return (...args: number[]) => {
        calls.push(String(key))
        if (PATH_CALLS.has(String(key))) paths.push({ name: String(key), args })
      }
    },
    set(_, key, value) {
      target[key] = value
      if (key === 'fillStyle') styles.push(value)
      if (key === 'strokeStyle') strokes.push(value)
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  const made = { ctx, calls, styles, strokes, paths }
  contexts.push(made)
  return made
}

const island = theIsland()
const terrainAt = (col: number, row: number) => islandTerrainAt(island, col, row)
const TILE = 16, SPAN = 12 * TILE
/** Three chunks across and two down, over the valley. */
const camera = (over: Partial<IslandCamera> = {}): IslandCamera => ({ x: 4 * SPAN, y: 8 * SPAN, width: SPAN * 3 - 1, height: SPAN * 2 - 1, tile: TILE, dpr: 1, ...over })

function painter(options: IslandPaintOptions = {}): { painter: IslandPainter; baked: string[]; advance: (ms: number) => void } {
  const baked: string[] = []
  let now = 0, perBake = 0
  const made = new IslandPainter(island, terrainAt, undefined, {
    clock: () => now,
    onBake: chunk => { baked.push(chunk); now += perBake },
    ...options,
  })
  return { painter: made, baked, advance: ms => { perBake = ms } }
}

describe('the island bakes its ground in chunks', () => {
  beforeEach(() => {
    contexts = []
    vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} arc() {} rect() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} ellipse() {} })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext().ctx as never)
  })
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

  it('bakes each chunk it shows once, and the same view again bakes nothing', () => {
    const { painter: made, baked } = painter()
    const ground = fakeContext().ctx, above = fakeContext().ctx
    made.paint(ground, above, camera(), 0)
    const shown = ['4,8', '4,9', '5,8', '5,9', '6,8', '6,9']
    expect([...baked].sort()).toEqual(shown)
    // With time to spare, the next frame bakes only the ring around the view.
    made.paint(ground, above, camera(), 0)
    expect(baked.slice(6).filter(chunk => shown.includes(chunk))).toEqual([])
    expect(baked.slice(6).sort()).toEqual(['3,10', '3,7', '3,8', '3,9', '4,10', '4,7', '5,10', '5,7', '6,10', '6,7', '7,10', '7,7', '7,8', '7,9'])
    const ringed = baked.length
    made.paint(ground, above, camera(), 0)
    expect(baked).toHaveLength(ringed)
  })

  it('bakes nothing as time passes', () => {
    const { painter: made, baked } = painter()
    const ground = fakeContext().ctx
    made.paint(ground, null, camera(), 0)
    // The first view with time to spare also bakes the ring around itself.
    made.paint(ground, null, camera(), 0.016)
    const settled = baked.length
    for (const time of [1, 2.5, 30, 600]) made.paint(ground, null, camera(), time)
    expect(baked).toHaveLength(settled)
  })

  it('bakes again at a new cell size or a new pixel density', () => {
    const { painter: made, baked } = painter()
    const ground = fakeContext().ctx
    made.paint(ground, null, camera(), 0)
    expect(baked).toHaveLength(6)
    made.paint(ground, null, camera({ tile: 20, x: 4 * 12 * 20, y: 8 * 12 * 20, width: 12 * 20 * 3 - 1, height: 12 * 20 * 2 - 1 }), 0)
    expect(baked).toHaveLength(12)
    made.paint(ground, null, camera({ dpr: 2 }), 0)
    expect(baked).toHaveLength(18)
  })

  it('keeps each painter\'s bakes to itself', () => {
    const first = painter(), second = painter()
    const ground = fakeContext().ctx
    first.painter.paint(ground, null, camera(), 0)
    second.painter.paint(ground, null, camera(), 0)
    expect(first.baked).toHaveLength(6)
    expect(second.baked).toHaveLength(6)
  })

  it('opens cold with every chunk it shows, however long the bakes take', () => {
    const { painter: made, baked, advance } = painter()
    advance(50)
    made.paint(fakeContext().ctx, null, camera(), 0)
    expect(baked).toHaveLength(6)
  })

  it(`spends about ${BAKE_BUDGET_MS} ms a frame on new chunks once the view is moving, and always bakes one`, () => {
    for (const [perBake, most] of [[3, 2], [5, 1]] as const) {
      const { painter: made, baked, advance } = painter()
      const ground = fakeContext().ctx
      made.paint(ground, null, camera(), 0)
      expect(baked).toHaveLength(6)
      advance(perBake)
      // Two chunks to the east: one column still baked, two columns new.
      made.paint(ground, null, camera({ x: 6 * SPAN }), 0)
      expect(baked.length - 6, `${perBake} ms a bake`).toBe(most)
      // The rest arrive over the next frames.
      for (let frame = 0; frame < 10; frame++) made.paint(ground, null, camera({ x: 6 * SPAN }), frame / 60)
      for (const chunk of ['6,8', '7,8', '8,8', '6,9', '7,9', '8,9']) expect(baked.filter(key => key === chunk).length, chunk).toBeLessThanOrEqual(1)
      expect(new Set(baked)).toEqual(new Set([...baked, '7,8', '8,8', '7,9', '8,9']))
    }
  })

  it('forgets only the chunks a changed cell shows in', () => {
    const { painter: made, baked } = painter()
    const ground = fakeContext().ctx
    made.paint(ground, null, camera(), 0)
    made.paint(ground, null, camera(), 0)
    const settled = baked.length
    made.invalidate(4 * 12 + 6, 8 * 12 + 6)
    made.paint(ground, null, camera(), 0)
    expect(baked.slice(settled)).toEqual(['4,8'])
  })

  it('rebakes a way in only where its footprint changed', () => {
    const features = islandFeatures(SEVENFOLD_VALLEY, terrainAt)
    const cave = features.find(feature => feature.id === 'wayfarer-cavern')!
    const chunk = `${Math.floor(cave.col / 12)},${Math.floor(cave.row / 12)}`
    const { painter: made, baked } = painter({ features })
    const ground = fakeContext().ctx
    const view = camera({ x: Math.floor(cave.col / 12) * SPAN, y: Math.floor(cave.row / 12) * SPAN, width: SPAN - 1, height: SPAN - 1 })
    made.paint(ground, null, view, 0)
    made.paint(ground, null, view, 0)
    const settled = baked.length
    // Measured again on the same ground: nothing to bake.
    made.setFeatures(islandFeatures(SEVENFOLD_VALLEY, terrainAt))
    made.paint(ground, null, view, 0)
    expect(baked).toHaveLength(settled)
    // The cave's footprint shrinks, as when a cast opens the ground over it.
    const shrunk = features.map(feature => feature === cave ? { ...cave, footprint: cave.footprint.filter(rect => rect.y0 >= cave.row) } : feature)
    made.setFeatures(shrunk)
    made.paint(ground, null, view, 0)
    expect(baked.slice(settled)).toContain(chunk)
  })

  it('bakes every chunk a cast at a chunk corner forgot in the very next frame, however long the bakes take', () => {
    const { painter: made, baked, advance } = painter()
    const ground = fakeContext().ctx
    made.paint(ground, null, camera(), 0)
    made.paint(ground, null, camera(), 0)
    advance(5)
    const settled = baked.length
    // The corner shared by chunks 4,8 / 5,8 / 4,9 / 5,9: all four are on screen.
    made.invalidate(5 * 12, 9 * 12)
    made.paint(ground, null, camera(), 0)
    expect(baked.slice(settled).sort()).toEqual(['4,8', '4,9', '5,8', '5,9'])
  })

  it('draws in each chunk only the crest lines that reach it', async () => {
    const handed: number[] = []
    vi.resetModules()
    vi.doMock('./island-relief.js', async () => {
      const real = await vi.importActual<typeof import('./island-relief.js')>('./island-relief.js')
      return { ...real, drawRidge: (...args: Parameters<typeof real.drawRidge>) => { handed.push(args[1].length); real.drawRidge(...args) } }
    })
    try {
      const fresh = await import('./island-paint.js')
      const bake = (x: number, y: number): number => {
        handed.length = 0
        new fresh.IslandPainter(island, terrainAt).paint(fakeContext().ctx, null, camera({ x, y, width: SPAN - 1, height: SPAN - 1 }), 0)
        return handed.reduce((sum, lines) => sum + lines, 0)
      }
      // The open sea in the far corner is reached by no crest line; the Spine's
      // first point (118, 44) lies in chunk 9,3, which one line at least reaches.
      expect(bake(0, 0)).toBe(0)
      expect(bake(9 * SPAN, 3 * SPAN)).toBeGreaterThan(0)
    } finally {
      vi.doUnmock('./island-relief.js')
      vi.resetModules()
    }
  })

  it('breaks the crest line where the Spine Stair climbs through it', async () => {
    const handed: { x: number; y: number }[][] = []
    vi.resetModules()
    vi.doMock('./island-relief.js', async () => {
      const real = await vi.importActual<typeof import('./island-relief.js')>('./island-relief.js')
      return { ...real, drawRidge: (...args: Parameters<typeof real.drawRidge>) => { handed.push(...args[1].map(line => [...line])); real.drawRidge(...args) } }
    })
    try {
      const fresh = await import('./island-paint.js')
      const relief = await import('./island-relief.js')
      const features = await import('./island-features.js')
      const stair = features.islandFeatures(SEVENFOLD_VALLEY, terrainAt, relief.ridgeCrest(island)).find(feature => feature.id === 'spine-stair')!
      const notch = stair.notch!
      const inNotch = (point: { x: number; y: number }): boolean => Math.abs(point.x - notch.x) < 0.36 && Math.abs(point.y - notch.y) < 0.6
      const bake = (options: IslandPaintOptions): void => {
        handed.length = 0
        const view = camera({ x: Math.floor(notch.x / 12) * SPAN, y: Math.floor(notch.y / 12) * SPAN, width: SPAN - 1, height: SPAN - 1 })
        new fresh.IslandPainter(island, terrainAt, undefined, options).paint(fakeContext().ctx, null, view, 0)
      }
      bake({})
      expect(handed.flat().some(inNotch)).toBe(true)
      bake({ features: [stair] })
      expect(handed.flat().length).toBeGreaterThan(0)
      expect(handed.flat().some(inNotch)).toBe(false)
    } finally {
      vi.doUnmock('./island-relief.js')
      vi.resetModules()
    }
  })

  it('asks for the reduced-motion setting once, not every frame', async () => {
    vi.resetModules()
    const query = { matches: false }
    const ask = vi.fn(() => query)
    vi.stubGlobal('matchMedia', ask)
    const fresh = await import('./island-paint.js')
    const made = new fresh.IslandPainter(island, terrainAt)
    const whole: IslandCamera = { x: 0, y: 0, width: 100, height: 100, tile: 4, dpr: 1 }
    for (let frame = 0; frame < 30; frame++) made.paintOverlay(fakeContext().ctx, whole, frame / 60, [], null)
    expect(ask).toHaveBeenCalledTimes(1)
  })
})

/** The sigils in a run of path calls: each is one path holding two closed
 *  six-corner rings about one centre, the inner at half the outer's
 *  radius, then six spokes from each outer corner to the inner one. */
function sigils(paths: FakeContext['paths']): number {
  const runs: FakeContext['paths'][] = []
  for (const call of paths) {
    if (call.name === 'beginPath') runs.push([])
    else runs[runs.length - 1]?.push(call)
  }
  let found = 0
  for (const run of runs) {
    if (run.length !== 26) continue
    const ring = (from: number): number[][] | null => {
      const corners = run.slice(from, from + 6), close = run[from + 6]
      if (corners[0]?.name !== 'moveTo' || corners.slice(1).some(call => call.name !== 'lineTo') || close?.name !== 'closePath') return null
      return corners.map(call => [...call.args])
    }
    const outer = ring(0), inner = ring(7)
    if (!outer || !inner) continue
    const centre = [outer.reduce((sum, [x]) => sum + x!, 0) / 6, outer.reduce((sum, [, y]) => sum + y!, 0) / 6]
    const radius = ([x, y]: number[]): number => Math.hypot(x! - centre[0]!, y! - centre[1]!)
    const spokes = run.slice(14)
    const spoked = outer.every((corner, k) => {
      const out = spokes[k * 2], into = spokes[k * 2 + 1]
      return out?.name === 'moveTo' && into?.name === 'lineTo' &&
        Math.abs(out.args[0]! - corner[0]!) < 1e-6 && Math.abs(into.args[0]! - inner[k]![0]!) < 1e-6
    })
    const halved = outer.every((corner, k) => Math.abs(radius(inner[k]!) * 2 - radius(corner)) < 1e-6)
    if (spoked && halved && outer.every(corner => Math.abs(radius(corner) - radius(outer[0]!)) < 1e-6)) found++
  }
  return found
}

/** The old two-triangle star: an open path of four points, ending where it began. */
function triangles(paths: FakeContext['paths']): number {
  let found = 0
  for (let index = 0; index + 3 < paths.length; index++) {
    const run = paths.slice(index, index + 4)
    if (run[0]!.name !== 'moveTo' || run.slice(1).some(call => call.name !== 'lineTo')) continue
    if (Math.abs(run[3]!.args[0]! - run[0]!.args[0]!) < 1e-6 && Math.abs(run[3]!.args[1]! - run[0]!.args[1]!) < 1e-6) found++
  }
  return found
}

describe('the marks and climbs baked into the ground', () => {
  beforeEach(() => {
    contexts = []
    vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} arc() {} rect() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} ellipse() {} })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext().ctx as never)
  })
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

  /** Bakes the one chunk holding a cell, with that cell turned to `terrain`. */
  const bakeWith = (col: number, row: number, terrain?: ReturnType<typeof terrainAt>): FakeContext[] => {
    contexts = []
    const at = (c: number, r: number) => terrain && c === col && r === row ? terrain : terrainAt(c, r)
    const view = camera({ x: Math.floor(col / 12) * SPAN, y: Math.floor(row / 12) * SPAN, width: SPAN - 1, height: SPAN - 1 })
    new IslandPainter(island, at).paint(fakeContext().ctx, null, view, 0)
    return contexts
  }

  it('carves a rune, a spring and a sealed block with the hexagon and its heart cell, never a star of two triangles', () => {
    const plain = bakeWith(54, 102).reduce((sum, made) => sum + sigils(made.paths), 0)
    for (const terrain of ['rune', 'spring', 'seal'] as const) {
      const made = bakeWith(54, 102, terrain)
      expect(made.reduce((sum, context) => sum + sigils(context.paths), 0) - plain, terrain).toBe(1)
      expect(made.reduce((sum, context) => sum + triangles(context.paths), 0), terrain).toBe(0)
    }
  })

  it('cuts steps into the steepest road on the island', () => {
    let steepest = { steepness: 0, col: 0, row: 0 }
    for (let row = 0; row < island.rows; row++) for (let col = 0; col < island.cols; col++) {
      if (terrainAt(col, row) !== 'path') continue
      const steepness = roadGradient(island, col, row).steepness
      if (steepness > steepest.steepness) steepest = { steepness, col, row }
    }
    expect(steepest.steepness).toBeGreaterThan(STEEP_ROAD)
    const made = bakeWith(steepest.col, steepest.row)
    expect(made.some(context => context.strokes.includes(WORLD_PALETTE.road.step))).toBe(true)
  })
})

describe('the light over the island', () => {
  beforeEach(() => {
    contexts = []
    vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} arc() {} rect() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} ellipse() {} })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext().ctx as never)
  })
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

  const whole: IslandCamera = { x: 0, y: 0, width: island.cols * 4, height: island.rows * 4, tile: 4, dpr: 1 }
  const drawn = (options: IslandPaintOptions, time = 1): string[] => {
    const overlay = fakeContext()
    new IslandPainter(island, terrainAt, undefined, options).paintOverlay(overlay.ctx, whole, time, [], null)
    return overlay.calls
  }

  it('tints the whole view by the place\'s light, and leaves the day clear', () => {
    for (const light of ['dawn', 'dusk', 'night'] as const) {
      contexts = []
      drawn({ light })
      expect(contexts.some(made => made.styles.includes(WORLD_PALETTE.light[light])), light).toBe(true)
    }
    contexts = []
    drawn({ light: 'day' })
    expect(contexts.some(made => made.styles.includes(WORLD_PALETTE.light.day))).toBe(false)
  })

  it('slides high wisps over the island, and holds them back when motion is reduced', () => {
    const moving = drawn({ still: () => false }).filter(call => call === 'drawImage').length
    const still = drawn({ still: () => true }).filter(call => call === 'drawImage').length
    expect(moving).toBeGreaterThan(still)
  })

  it('lets the ways in on screen give off their light', () => {
    const features = islandFeatures(SEVENFOLD_VALLEY, terrainAt)
    const lit = drawn({ features, still: () => true }).filter(call => call === 'fillRect').length
    const dark = drawn({ still: () => true }).filter(call => call === 'fillRect').length
    expect(lit).toBeGreaterThan(dark)
  })
})
