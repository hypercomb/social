// games/solomon/art/island-relief.ts
//
// The island's relief: light and shade that follow the land's height. The
// height each cell was built from says where the land rises, so the painter
// can light the slopes from the upper left, darken the hollows, trace the
// ridge along the mountains, draw cliff faces as tall as the drop below them
// and cut steps where a road climbs. Everything here is derived from the
// island as built: nothing is stored and nothing decides a cell.

import { ISLAND_TERRAINS, islandHash, type Island, type IslandPoint, type IslandTerrain } from '../places/island.js'
import { WORLD_PALETTE } from './world-palette.js'

/** How many pixels of relief each island cell gets. */
export const RELIEF_PX_PER_CELL = 4
/** The height an island without a height field is painted at: flat. */
const FLAT_HEIGHT = 0.4
/** How strongly a slope tilts the light. The island's slopes climb a few
 *  hundredths of its height a cell, so this is what lets a face turned from
 *  the light fall below the shadow line. */
const RELIEF_SLOPE = 20
/** Where the light comes from: the upper left, above. */
const LIGHT_X = -1, LIGHT_Y = -1.3, LIGHT_Z = 1.6
const LIGHT_LENGTH = Math.hypot(LIGHT_X, LIGHT_Y, LIGHT_Z)
/** Below this much light a slope takes the shadow band, above the other the lit band. */
const SHADOW_BELOW = 0.42
const LIT_ABOVE = 0.78
/** The relief fades in between these heights, so the lowlands stay flat. */
const RAMP_FROM = 0.45
const RAMP_TO = 0.6
/** Hollows and the feet of solid things are darkened by at most this much. */
export const OCCLUSION_MAX = 0.35
const OCCLUSION_RISE = 1.4
const OCCLUSION_PER_SOLID = 0.04
/** The ridge line is drawn only where the land is this high or higher. */
export const RIDGE_MIN_HEIGHT = 0.7
const RIDGE_STEP = 0.5
const RIDGE_SNAP = 4
/** A ridge that jumps further than this between two samples starts a new line. */
const RIDGE_BREAK = 1.6
/** A cliff face is at least this many cells tall, and at most the other. */
const FACE_MIN = 0.62
const FACE_MAX = 1.5
const FACE_PER_DROP = 2.2
/** A road this steep (height per cell) is cut into terraces. The island
 *  climbs only a few hundredths of its height a cell, so this picks the
 *  roads that really climb into the range, as RELIEF_SLOPE does for light. */
export const STEEP_ROAD = 0.03
/** A road with this many trees in the five-by-five block around it runs under the canopy. */
export const CANOPY_TREES = 12
/** The sea darkens by distance from land, in two bands. */
export const DEPTH_NEAR = 7
export const DEPTH_FAR = 14
const DISTANCE_CAP = 255

const CODE_OF = new Map(ISLAND_TERRAINS.map((terrain, code) => [terrain, code]))
const DEEP = CODE_OF.get('deep')!
const WATER = CODE_OF.get('water')!
const SOLID_FOR_SHADE: ReadonlySet<IslandTerrain> = new Set<IslandTerrain>(['tree', 'house', 'rock', 'snow', 'brick', 'crack', 'seal'])

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value))
const isSea = (code: number): boolean => code === DEEP || code === WATER

/** A cell's own height as built; outside the island, the nearest edge cell. */
export function cellHeight(island: Island, col: number, row: number): number {
  const height = island.height
  if (!height) return FLAT_HEIGHT
  const c = clamp(col, 0, island.cols - 1), r = clamp(row, 0, island.rows - 1)
  return height[r * island.cols + c] ?? FLAT_HEIGHT
}

/** The height anywhere on the island, blended between cell centres. */
export function islandHeightAt(island: Island, x: number, y: number): number {
  const u = x - 0.5, v = y - 0.5
  const c = Math.floor(u), r = Math.floor(v)
  const tx = u - c, ty = v - r
  const a = cellHeight(island, c, r), b = cellHeight(island, c + 1, r)
  const d = cellHeight(island, c, r + 1), e = cellHeight(island, c + 1, r + 1)
  return (a + (b - a) * tx) * (1 - ty) + (d + (e - d) * tx) * ty
}

function settledAt(island: Island, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= island.cols || row >= island.rows) return false
  return (island.settled?.[row * island.cols + col] ?? 0) === 1
}

/** One band of light per pixel: 0 nothing, 1 lit, 2 shadow. */
export type ReliefBand = 0 | 1 | 2
export interface ReliefRaster {
  readonly width: number
  readonly height: number
  readonly band: Uint8Array
  /** How strongly each pixel's band is drawn, 0..1. */
  readonly alpha: Float32Array
}

/** The hillshade over a block of cells, `px` pixels to a cell. Settled
 *  ground, the sea and the lowlands draw nothing. */
export function reliefRaster(island: Island, col0: number, row0: number, cols: number, rows: number, px = RELIEF_PX_PER_CELL): ReliefRaster {
  const width = cols * px, height = rows * px
  const band = new Uint8Array(width * height), alpha = new Float32Array(width * height)
  if (!island.height) return { width, height, band, alpha }
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const x = col0 + (i + 0.5) / px, y = row0 + (j + 0.5) / px
    const col = Math.floor(x), row = Math.floor(y)
    if (col < 0 || row < 0 || col >= island.cols || row >= island.rows) continue
    if (isSea(island.grid[row * island.cols + col]!) || settledAt(island, col, row)) continue
    const h = islandHeightAt(island, x, y)
    const ramp = clamp((h - RAMP_FROM) / (RAMP_TO - RAMP_FROM), 0, 1)
    if (ramp <= 0) continue
    const dx = islandHeightAt(island, x + 0.5, y) - islandHeightAt(island, x - 0.5, y)
    const dy = islandHeightAt(island, x, y + 0.5) - islandHeightAt(island, x, y - 0.5)
    const nx = -dx * RELIEF_SLOPE, ny = -dy * RELIEF_SLOPE
    const light = (nx * LIGHT_X + ny * LIGHT_Y + LIGHT_Z) / (Math.hypot(nx, ny, 1) * LIGHT_LENGTH)
    const kind: ReliefBand = light < SHADOW_BELOW ? 2 : light > LIT_ABOVE ? 1 : 0
    if (!kind) continue
    band[j * width + i] = kind
    alpha[j * width + i] = ramp
  }
  return { width, height, band, alpha }
}

/** How much each cell is darkened, 0..OCCLUSION_MAX: hollows the land
 *  closes around, and ground at the foot of trees, houses, rock and walls. */
export function ambientOcclusion(island: Island): Float32Array {
  const { cols, rows, grid } = island
  const shade = new Float32Array(cols * rows)
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const index = row * cols + col
    if (isSea(grid[index]!)) continue
    const here = cellHeight(island, col, row)
    let rise = 0, solids = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue
      rise += cellHeight(island, col + dx, row + dy) - here
      const c = col + dx, r = row + dy
      if (c >= 0 && r >= 0 && c < cols && r < rows && SOLID_FOR_SHADE.has(ISLAND_TERRAINS[grid[r * cols + c]!]!)) solids++
    }
    shade[index] = clamp(Math.max(0, rise) * OCCLUSION_RISE + solids * OCCLUSION_PER_SOLID, 0, OCCLUSION_MAX)
  }
  return shade
}

/** How many cells each cell lies from land, counting a diagonal step as one. */
export function distanceToLand(island: Island): Uint8Array {
  const { cols, rows, grid } = island
  const distance = new Uint8Array(cols * rows).fill(DISTANCE_CAP)
  let frontier: number[] = []
  for (let index = 0; index < grid.length; index++) if (!isSea(grid[index]!)) { distance[index] = 0; frontier.push(index) }
  for (let step = 1; frontier.length && step < DISTANCE_CAP; step++) {
    const next: number[] = []
    for (const index of frontier) {
      const col = index % cols, row = (index - col) / cols
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const c = col + dx, r = row + dy
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue
        const near = r * cols + c
        if (distance[near]! <= step) continue
        distance[near] = step
        next.push(near)
      }
    }
    frontier = next
  }
  return distance
}

/** The crest of the mountain range: the definition's spine, each sample
 *  moved sideways onto the highest ground near it, kept only where the land
 *  is high. Each line has at least two points. */
export function ridgeCrest(island: Island): IslandPoint[][] {
  const points = island.def.spine.points
  const lines: IslandPoint[][] = []
  let line: IslandPoint[] = []
  const close = (): void => { if (line.length >= 2) lines.push(line); line = [] }
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1]!, b = points[k]!
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (!length) continue
    const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length
    for (let s = 0; s <= length; s += RIDGE_STEP) {
      const px = a.x + ux * s, py = a.y + uy * s
      let best = -Infinity, bx = px, by = py
      for (let offset = -RIDGE_SNAP; offset <= RIDGE_SNAP; offset += RIDGE_STEP) {
        const x = px - uy * offset, y = py + ux * offset
        const h = islandHeightAt(island, x, y)
        if (h > best) { best = h; bx = x; by = y }
      }
      const col = Math.floor(bx), row = Math.floor(by)
      const inside = col >= 0 && row >= 0 && col < island.cols && row < island.rows
      if (!inside || best < RIDGE_MIN_HEIGHT || settledAt(island, col, row)) { close(); continue }
      const last = line[line.length - 1]
      if (last && Math.hypot(bx - last.x, by - last.y) > RIDGE_BREAK) close()
      line.push({ x: bx, y: by })
    }
  }
  close()
  return lines
}

/** How tall a cliff face is, in cells: taller where the land falls further
 *  to the cell below it. */
export function cliffFaceHeight(island: Island, col: number, row: number): number {
  return clamp(FACE_MIN + (cellHeight(island, col, row) - cellHeight(island, col, row + 1)) * FACE_PER_DROP, FACE_MIN, FACE_MAX)
}

/** Which way a cell's ground falls, and how steeply (height per cell). */
export function roadGradient(island: Island, col: number, row: number): { readonly steepness: number; readonly downX: number; readonly downY: number } {
  const gx = (cellHeight(island, col + 1, row) - cellHeight(island, col - 1, row)) / 2
  const gy = (cellHeight(island, col, row + 1) - cellHeight(island, col, row - 1)) / 2
  const steepness = Math.hypot(gx, gy)
  return { steepness, downX: steepness ? -gx / steepness : 0, downY: steepness ? -gy / steepness : 0 }
}

/** True when a cell sits among enough trees that their crowns close over it. */
export function underCanopy(terrainAt: (col: number, row: number) => IslandTerrain, col: number, row: number): boolean {
  let trees = 0
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (terrainAt(col + dx, row + dy) === 'tree') trees++
  return trees >= CANOPY_TREES
}

/** Loose stones fanned across the top of a cell below a cliff face, in
 *  fractions of the cell: where each lies, how big, and how dark. */
export function screeStones(col: number, row: number): { readonly x: number; readonly y: number; readonly r: number; readonly dark: boolean }[] {
  const count = 6 + Math.floor(islandHash(col, row, 91) * 5)
  const stones: { x: number; y: number; r: number; dark: boolean }[] = []
  for (let k = 0; k < count; k++) {
    const spread = islandHash(col + k, row, 92), depth = islandHash(col, row + k, 93)
    stones.push({ x: 0.08 + spread * 0.84, y: 0.04 + depth * depth * 0.42, r: 0.03 + islandHash(k, col, 94) * 0.04, dark: islandHash(k, row, 95) < 0.4 })
  }
  return stones
}

// ── pictures ───────────────────────────────────────────────

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try { return canvas.getContext('2d') } catch { return null }
}

const SUN = [255, 246, 220] as const
const SUN_ALPHA = 0.16
const SHADOW = [28, 22, 52] as const
const SHADOW_ALPHA = 0.24
const OCCLUSION = [18, 14, 28] as const

/** The hillshade of a block of cells as a small picture, to be drawn
 *  stretched with smoothing on: soft-edged bands that follow the land. */
export function reliefPicture(raster: ReliefRaster): HTMLCanvasElement | null {
  if (!raster.band.some(Boolean)) return null
  const canvas = document.createElement('canvas')
  canvas.width = raster.width
  canvas.height = raster.height
  const ctx = contextOf(canvas)
  if (!ctx) return null
  const image = ctx.createImageData(raster.width, raster.height)
  for (let index = 0; index < raster.band.length; index++) {
    const kind = raster.band[index]
    if (!kind) continue
    const [r, g, b] = kind === 1 ? SUN : SHADOW
    image.data[index * 4] = r
    image.data[index * 4 + 1] = g
    image.data[index * 4 + 2] = b
    image.data[index * 4 + 3] = Math.round(255 * raster.alpha[index]! * (kind === 1 ? SUN_ALPHA : SHADOW_ALPHA))
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

/** The whole island's occlusion, one pixel to a cell. */
export function occlusionPicture(island: Island, shade: Float32Array): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = island.cols
  canvas.height = island.rows
  const ctx = contextOf(canvas)
  if (!ctx) return null
  const image = ctx.createImageData(island.cols, island.rows)
  for (let index = 0; index < shade.length; index++) {
    image.data[index * 4] = OCCLUSION[0]
    image.data[index * 4 + 1] = OCCLUSION[1]
    image.data[index * 4 + 2] = OCCLUSION[2]
    image.data[index * 4 + 3] = Math.round(255 * shade[index]!)
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

/** The ridge line through a chunk: an ink crest with a lit edge, and a shaded
 *  wedge on its east side where it runs through snow. `ox`, `oy` place the
 *  island's origin in the chunk. */
export function drawRidge(ctx: CanvasRenderingContext2D, lines: readonly (readonly IslandPoint[])[], ox: number, oy: number, tile: number, terrainAt: (col: number, row: number) => IslandTerrain, ink: (px: number) => number): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const line of lines) {
    ctx.fillStyle = WORLD_PALETTE.snow.shade
    for (const point of line) {
      if (terrainAt(Math.floor(point.x), Math.floor(point.y)) !== 'snow') continue
      const x = ox + point.x * tile, y = oy + point.y * tile
      ctx.beginPath()
      ctx.moveTo(x, y - 0.15 * tile)
      ctx.lineTo(x + 0.3 * tile, y)
      ctx.lineTo(x, y + 0.15 * tile)
      ctx.closePath()
      ctx.fill()
    }
    const trace = (dx: number, dy: number): void => {
      ctx.beginPath()
      line.forEach((point, index) => {
        const x = ox + (point.x + dx) * tile, y = oy + (point.y + dy) * tile
        if (index) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      })
      ctx.stroke()
    }
    ctx.strokeStyle = WORLD_PALETTE.ink
    ctx.lineWidth = ink(1.2)
    trace(0, 0)
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.45)'
    ctx.lineWidth = ink(0.8)
    trace(-0.06, -0.06)
  }
}
