// games/bubble/art/terrain-art.ts
//
// THE WORLDS' SCENERY. Each world has its own sky and backdrop, its own solid
// blocks and its own ledges, so the eight read apart at a glance:
//
//   meadow         soil capped with grass; floating turf mats
//   orchard        bark trunks; nailed planks
//   honeycomb      amber wax hexagons; pale wax strips that drip
//   pond           mossy stones; lily pads
//   greenhouse     terracotta brick and pot rims; glass shelves
//   night garden   dark hedges; pale stone slabs; fireflies
//   storm          wet slate; slate shingles; rain and lightning
//   royal chamber  violet stone set with gold; gilded rails
//
// Solid blocks are drawn as one mass per cluster: a dark outline only where a
// block meets the air, rounded outer corners, a flat fill, one highlight along
// the top and a shade along the underside. A ledge is a thinner slab across
// the top of its cells, open below, because a bee jumps up through it.
//
// A trampoline is a pad across the top of its cells on springs (or twigs, a
// reed, feet, ropes), each world's own, open below and at the sides like a
// ledge, because only a body falling onto it bounces.
//
// The still part (sky, backdrop, blocks) is painted once per round and scale
// into a layer canvas at the screen's exact pixel size (WorldLayerCache), so a
// frame only copies it. A tall round (more than one screen of rows) keeps two
// layers: its sky and backdrop, one screen high, which stay put on the screen,
// and its blocks, every row, which scroll with the view. The moving part
// (motes, leaves, fireflies, rain) is drawn fresh over it every frame
// (drawWorldAmbience), and so are the round's wind and raindrops
// (drawWorldWeather), without allocating.

import { GUST_TIME, TILE, WORLD_HEIGHT, WORLD_WIDTH } from '../engine/constants.js'
import type { WeatherState } from '../engine/types.js'
import type { CellKind, ParsedRound, RoundDefinition, WorldId } from '../rounds/round-format.js'
import { ROUND_COLUMNS } from '../rounds/round-format.js'
import { lookOfWorld, type MaterialLook, type TrampolineLook, type WorldLook } from './palette.js'

type Cells = readonly (readonly CellKind[])[]

const TAU = Math.PI * 2
/** The outline of a block mass. */
const INK = 1.75

// ── steady chance ────────────────────────────────────────────────────────
// Scenery varies cell to cell (a pebble here, a tuft there) but must look the
// same every time a round is drawn, so it comes from a hash, never Math.random.

function hashText(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** A steady number in [0, 1) for a cell (or any pair of integers) and a salt. */
function noise(a: number, b: number, seed: number, salt = 0): number {
  let h = Math.imul(a + 0x3c6e, 0x27d4eb2d) ^ Math.imul(b + 0x1b87, 0x165667b1) ^ Math.imul(seed + salt * 0x3a8f, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── cells ────────────────────────────────────────────────────────────────

/** Solid for drawing: the walls rise past the top and the floor runs on below. */
function solidAt(cells: Cells, col: number, row: number): boolean {
  if (col < 0 || col >= ROUND_COLUMNS || row < 0 || row >= cells.length) return true
  return cells[row][col] === 'solid'
}

function ledgeAt(cells: Cells, col: number, row: number): boolean {
  if (col < 0 || col >= ROUND_COLUMNS || row < 0 || row >= cells.length) return false
  return cells[row][col] === 'ledge'
}

// ── path helpers ─────────────────────────────────────────────────────────

/** A box with its own radius at each corner, clockwise, so many of them in
 *  one path fill as a single seamless mass. */
function addBox(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  tl: number, tr: number, br: number, bl: number,
): void {
  ctx.moveTo(x + tl, y)
  ctx.lineTo(x + w - tr, y)
  if (tr > 0) ctx.arcTo(x + w, y, x + w, y + tr, tr)
  ctx.lineTo(x + w, y + h - br)
  if (br > 0) ctx.arcTo(x + w, y + h, x + w - br, y + h, br)
  ctx.lineTo(x + bl, y + h)
  if (bl > 0) ctx.arcTo(x, y + h, x, y + h - bl, bl)
  ctx.lineTo(x, y + tl)
  if (tl > 0) ctx.arcTo(x, y, x + tl, y, tl)
  ctx.closePath()
}

/** A ledge's slab from x0 to x1, its ends rounded where they stand free. */
function addSlab(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, depth: number, roundLeft: boolean, roundRight: boolean, radius: number): void {
  const r = Math.min(radius, depth / 2)
  addBox(ctx, x0, y, x1 - x0, depth, roundLeft ? r : 0, roundRight ? r : 0, roundRight ? r : 0, roundLeft ? r : 0)
}

function addCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.moveTo(x + r, y)
  ctx.arc(x, y, r, 0, TAU)
}

function addEllipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rotation: number): void {
  ctx.moveTo(x + Math.cos(rotation) * rx, y + Math.sin(rotation) * rx)
  ctx.ellipse(x, y, rx, ry, rotation, 0, TAU)
}

/** A flat-topped hexagon. */
function addHexagon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i
    const px = x + Math.cos(angle) * r
    const py = y + Math.sin(angle) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/** A four-pointed twinkle. */
function addTwinkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const w = r * 0.28
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x + w, y - w, x + r, y)
  ctx.quadraticCurveTo(x + w, y + w, x, y + r)
  ctx.quadraticCurveTo(x - w, y + w, x - r, y)
  ctx.quadraticCurveTo(x - w, y - w, x, y - r)
  ctx.closePath()
}

/** Rolling ground from the left edge to the right, down to the bottom. */
function addHills(ctx: CanvasRenderingContext2D, baseY: number, amplitude: number, frequency: number, phase: number): void {
  ctx.moveTo(0, WORLD_HEIGHT)
  for (let x = 0; x <= WORLD_WIDTH; x += 8) {
    const y = baseY - amplitude * (Math.sin(x * frequency + phase) * 0.62 + Math.sin(x * frequency * 2.37 + phase * 1.7) * 0.38)
    ctx.lineTo(x, y)
  }
  ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT)
  ctx.closePath()
}

/** A storybook cloud: a flat-bottomed heap of puffs. */
function addCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  addCircle(ctx, x, y, 11 * s)
  addCircle(ctx, x + 14 * s, y - 7 * s, 14 * s)
  addCircle(ctx, x + 30 * s, y - 3 * s, 12 * s)
  addCircle(ctx, x + 42 * s, y + 2 * s, 8 * s)
  addBox(ctx, x, y - 2 * s, 42 * s, 10 * s, 0, 0, 5 * s, 5 * s)
}

/** A tuft of three grass blades standing on (x, y). */
function addTuft(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  ctx.moveTo(x - 2.6, y)
  ctx.quadraticCurveTo(x - 2.6, y - h * 0.5, x - 3.4, y - h * 0.8)
  ctx.quadraticCurveTo(x - 1.4, y - h * 0.55, x - 0.9, y)
  ctx.moveTo(x - 1.1, y)
  ctx.quadraticCurveTo(x - 0.6, y - h * 0.6, x, y - h)
  ctx.quadraticCurveTo(x + 0.7, y - h * 0.6, x + 1.1, y)
  ctx.moveTo(x + 0.9, y)
  ctx.quadraticCurveTo(x + 1.4, y - h * 0.55, x + 3.4, y - h * 0.75)
  ctx.quadraticCurveTo(x + 2.6, y - h * 0.4, x + 2.6, y)
  ctx.closePath()
}

// ── the sky ──────────────────────────────────────────────────────────────

function paintSky(ctx: CanvasRenderingContext2D, look: WorldLook): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT)
  gradient.addColorStop(0, look.sky[0])
  gradient.addColorStop(0.55, look.sky[1])
  gradient.addColorStop(1, look.sky[2])
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
}

function paintSun(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, halo: string): void {
  ctx.fillStyle = halo
  ctx.beginPath()
  addCircle(ctx, x, y, r * 1.75)
  ctx.fill()
  ctx.beginPath()
  addCircle(ctx, x, y, r * 1.35)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  addCircle(ctx, x, y, r)
  ctx.fill()
}

// ── one style per world ──────────────────────────────────────────────────

interface TerrainStyle {
  /** Rounding of a block mass's outer corners. */
  readonly round: number
  /** The sky's scenery, over the gradient. */
  backdrop(ctx: CanvasRenderingContext2D, look: WorldLook, seed: number): void
  /** Marks inside one solid cell; the mass is clipped already. */
  texture(ctx: CanvasRenderingContext2D, m: MaterialLook, cells: Cells, col: number, row: number, seed: number): void
  /** The top of a solid cell open to the air, inside the mass. */
  cap(ctx: CanvasRenderingContext2D, m: MaterialLook, col: number, row: number, seed: number): void
  /** What stands up above an open top, outside the mass: tufts, sprouts, leaves. */
  crown(ctx: CanvasRenderingContext2D, m: MaterialLook, col: number, row: number, seed: number): void
  /** One run of ledge cells, x0 to x1, on the top of a row at y. */
  ledge(ctx: CanvasRenderingContext2D, m: MaterialLook, cells: Cells, x0: number, x1: number, row: number, seed: number, roundLeft: boolean, roundRight: boolean): void
}

const nothing = (): void => {}

/** A slab with a flat fill, its one highlight and its shade, outlined. */
function plainSlab(ctx: CanvasRenderingContext2D, m: MaterialLook, x0: number, x1: number, y: number, depth: number, roundLeft: boolean, roundRight: boolean, radius: number, marks?: () => void): void {
  ctx.beginPath()
  addSlab(ctx, x0, x1, y, depth, roundLeft, roundRight, radius)
  ctx.fillStyle = m.fill
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = m.light
  ctx.fillRect(x0, y + 0.9, x1 - x0, 1.5)
  ctx.fillStyle = m.dark
  ctx.fillRect(x0, y + depth - 2.2, x1 - x0, 2.2)
  if (marks) marks()
  ctx.restore()
  ctx.beginPath()
  addSlab(ctx, x0, x1, y, depth, roundLeft, roundRight, radius)
  ctx.lineWidth = 1.6
  ctx.strokeStyle = m.ink
  ctx.stroke()
}

const MEADOW: TerrainStyle = {
  round: 5,
  backdrop(ctx, look, seed) {
    paintSun(ctx, 436, 58, 22, look.glow, 'rgba(255, 250, 214, 0.28)')
    for (let i = 0; i < 4; i++) {
      const x = 18 + i * 128 + noise(i, 1, seed) * 50
      const y = 40 + noise(i, 2, seed) * 64
      const s = 0.75 + noise(i, 3, seed) * 0.45
      ctx.fillStyle = '#cfe7f6'
      ctx.beginPath()
      addCloud(ctx, x, y + 3 * s, s)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      addCloud(ctx, x, y, s)
      ctx.fill()
    }
    ctx.fillStyle = look.far
    ctx.beginPath()
    addHills(ctx, 300, 22, 0.017, seed % 7)
    ctx.fill()
    ctx.fillStyle = look.near
    ctx.beginPath()
    addHills(ctx, 350, 16, 0.024, (seed % 11) + 2)
    ctx.fill()
    const petals = ['#ffffff', '#ffb3d1', '#fff07a', '#c9a6ff']
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = petals[i % petals.length]
      ctx.beginPath()
      addCircle(ctx, noise(i, 7, seed) * WORLD_WIDTH, 352 + noise(i, 8, seed) * 60, 1 + noise(i, 9, seed) * 0.7)
      ctx.fill()
    }
  },
  texture(ctx, m, _cells, col, row, seed) {
    const x = col * TILE
    const y = row * TILE
    ctx.fillStyle = m.light
    ctx.beginPath()
    for (let k = 0; k < 2; k++) {
      const rx = 1.5 + noise(col, row, seed, k * 4 + 2) * 1.1
      addEllipse(ctx, x + 3 + noise(col, row, seed, k * 4) * 10, y + 4 + noise(col, row, seed, k * 4 + 1) * 9, rx, rx * 0.72, 0)
    }
    ctx.fill()
    ctx.fillStyle = m.detail
    ctx.beginPath()
    for (let k = 0; k < 3; k++) addCircle(ctx, x + 2 + noise(col, row, seed, k + 20) * 12, y + 3 + noise(col, row, seed, k + 23) * 11, 0.75)
    ctx.fill()
  },
  cap(ctx, m, col, row) {
    const x = col * TILE
    const y = row * TILE
    ctx.fillStyle = m.accent
    ctx.beginPath()
    ctx.rect(x, y, TILE, 4.2)
    for (let i = 0; i < 3; i++) addCircle(ctx, x + 2.67 + i * 5.33, y + 4.2, 2.67)
    ctx.fill()
    ctx.strokeStyle = m.accentDark
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 0; i < 3; i++) {
      ctx.moveTo(x + 5.34 + i * 5.33, y + 4.2)
      ctx.arc(x + 2.67 + i * 5.33, y + 4.2, 2.67, 0, Math.PI)
    }
    ctx.stroke()
    ctx.fillStyle = m.accentLight
    ctx.fillRect(x, y + INK, TILE, 1.4)
  },
  crown(ctx, m, col, row, seed) {
    if (noise(col, row, seed, 31) > 0.5) return
    ctx.beginPath()
    addTuft(ctx, col * TILE + 4 + noise(col, row, seed, 32) * 8, row * TILE + 0.6, 3.4)
    ctx.fillStyle = m.accent
    ctx.fill()
    ctx.lineWidth = 0.9
    ctx.strokeStyle = m.ink
    ctx.stroke()
  },
  ledge(ctx, m, _cells, x0, x1, row, seed, roundLeft, roundRight) {
    const y = row * TILE
    const depth = 9
    ctx.strokeStyle = m.accentDark
    ctx.lineWidth = 1.1
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let x = x0 + 4; x < x1 - 2; x += 6) {
      const n = noise(x, row, seed, 40)
      if (n > 0.6) continue
      ctx.moveTo(x, y + depth - 1)
      ctx.quadraticCurveTo(x + 1.6, y + depth + 2, x - 0.4 + n, y + depth + 2.5 + n * 4)
    }
    ctx.stroke()
    ctx.lineCap = 'butt'
    ctx.beginPath()
    addSlab(ctx, x0, x1, y, depth, roundLeft, roundRight, 4)
    ctx.fillStyle = m.accent
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.fillStyle = m.fill
    ctx.beginPath()
    ctx.rect(x0, y, x1 - x0, 4.6)
    for (let x = x0; x < x1; x += 4) addCircle(ctx, x + 2, y + 4.6, 2)
    ctx.fill()
    ctx.fillStyle = m.light
    ctx.fillRect(x0, y + 0.9, x1 - x0, 1.4)
    ctx.fillStyle = m.accentDark
    ctx.fillRect(x0, y + depth - 1.8, x1 - x0, 1.8)
    ctx.restore()
    ctx.beginPath()
    addSlab(ctx, x0, x1, y, depth, roundLeft, roundRight, 4)
    ctx.lineWidth = 1.6
    ctx.strokeStyle = m.ink
    ctx.stroke()
    ctx.beginPath()
    for (let x = x0 + 5; x < x1 - 4; x += 7) {
      if (noise(x, row, seed, 41) > 0.45) addTuft(ctx, x, y + 0.5, 3)
    }
    ctx.fillStyle = m.fill
    ctx.fill()
    ctx.lineWidth = 0.85
    ctx.strokeStyle = m.ink
    ctx.stroke()
  },
}

/** Is this solid cell part of a run lying along its row (nothing solid above or below)? */
function lyingDown(cells: Cells, col: number, row: number): boolean {
  const up = row > 0 && cells[row - 1][col] === 'solid'
  const down = row < cells.length - 1 && cells[row + 1][col] === 'solid'
  const side = (col > 0 && cells[row][col - 1] === 'solid') || (col < ROUND_COLUMNS - 1 && cells[row][col + 1] === 'solid')
  return side && !up && !down
}

const ORCHARD: TerrainStyle & { trunk(ctx: CanvasRenderingContext2D, m: MaterialLook, col: number, row: number, seed: number): void } = {
  round: 4,
  backdrop(ctx, look, seed) {
    paintSun(ctx, 92, 96, 26, look.glow, 'rgba(255, 244, 214, 0.32)')
    // A far row of trees, then a nearer row carrying apples.
    ctx.fillStyle = '#c9dda0'
    ctx.beginPath()
    addHills(ctx, 318, 6, 0.02, seed % 5)
    ctx.fill()
    for (let i = 0; i < 10; i++) {
      const x = 12 + i * 54 + noise(i, 1, seed) * 18
      const y = 296 + noise(i, 2, seed) * 8
      ctx.fillStyle = '#a8906f'
      ctx.fillRect(x - 2, y, 4, 24)
      ctx.fillStyle = look.far
      ctx.beginPath()
      addCircle(ctx, x - 9, y - 2, 12)
      addCircle(ctx, x + 8, y - 4, 13)
      addCircle(ctx, x, y - 13, 14)
      ctx.fill()
    }
    ctx.fillStyle = '#b5d683'
    ctx.beginPath()
    addHills(ctx, 368, 8, 0.016, (seed % 9) + 1)
    ctx.fill()
    for (let i = 0; i < 6; i++) {
      const x = 40 + i * 86 + noise(i, 4, seed) * 24
      const y = 338 + noise(i, 5, seed) * 10
      ctx.fillStyle = '#7d5c3b'
      ctx.fillRect(x - 3, y, 6, 34)
      ctx.fillStyle = look.near
      ctx.beginPath()
      addCircle(ctx, x - 14, y - 2, 16)
      addCircle(ctx, x + 13, y - 4, 17)
      addCircle(ctx, x, y - 18, 19)
      ctx.fill()
      ctx.fillStyle = '#d94d3c'
      ctx.beginPath()
      for (let k = 0; k < 5; k++) addCircle(ctx, x - 20 + noise(i, k, seed, 6) * 40, y - 26 + noise(i, k, seed, 7) * 26, 2.3)
      ctx.fill()
    }
  },
  texture(ctx, m, cells, col, row, seed) {
    const x = col * TILE
    const y = row * TILE
    if (lyingDown(cells, col, row)) {
      // A branch lying along a row: its ridges run along it.
      ctx.lineWidth = 1.3
      ctx.strokeStyle = m.detail
      ctx.beginPath()
      for (let k = 0; k < 3; k++) {
        const ry = y + 3.2 + k * 4.8 + (noise(row, k, seed, 3) - 0.5) * 1.4
        const sway = (noise(col, row, seed, k + 4) - 0.5) * 2.2
        ctx.moveTo(x, ry)
        ctx.bezierCurveTo(x + 5, ry + sway, x + 11, ry - sway, x + TILE, ry)
      }
      ctx.stroke()
      ctx.lineWidth = 0.7
      ctx.strokeStyle = m.light
      ctx.beginPath()
      for (let k = 0; k < 3; k++) {
        const ry = y + 4.6 + k * 4.8 + (noise(row, k, seed, 3) - 0.5) * 1.4
        const sway = (noise(col, row, seed, k + 4) - 0.5) * 2.2
        ctx.moveTo(x + 2, ry)
        ctx.bezierCurveTo(x + 6, ry + sway, x + 10, ry - sway, x + 14, ry)
      }
      ctx.stroke()
    } else {
      this.trunk(ctx, m, col, row, seed)
    }
    if (noise(col, row, seed, 9) < 0.14) {
      ctx.fillStyle = m.dark
      ctx.beginPath()
      addEllipse(ctx, x + 8, y + 8, 2.2, 3.1, 0)
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = m.detail
      ctx.stroke()
    }
  },
  trunk(ctx: CanvasRenderingContext2D, m: MaterialLook, col: number, row: number, seed: number): void {
    const x = col * TILE
    const y = row * TILE
    // Ridges follow the column, so a stack of cells reads as one trunk.
    ctx.lineWidth = 1.3
    ctx.strokeStyle = m.detail
    ctx.beginPath()
    for (let k = 0; k < 3; k++) {
      const rx = x + 2.8 + k * 5.4 + (noise(col, k, seed, 3) - 0.5) * 1.6
      const sway = (noise(col, row, seed, k + 4) - 0.5) * 2.2
      ctx.moveTo(rx, y)
      ctx.bezierCurveTo(rx + sway, y + 5, rx - sway, y + 11, rx, y + TILE)
    }
    ctx.stroke()
    ctx.lineWidth = 0.7
    ctx.strokeStyle = m.light
    ctx.beginPath()
    for (let k = 0; k < 3; k++) {
      const rx = x + 4.3 + k * 5.4 + (noise(col, k, seed, 3) - 0.5) * 1.6
      const sway = (noise(col, row, seed, k + 4) - 0.5) * 2.2
      ctx.moveTo(rx, y + 2)
      ctx.bezierCurveTo(rx + sway, y + 6, rx - sway, y + 10, rx, y + 14)
    }
    ctx.stroke()
  },
  cap(ctx, m, col, row) {
    const x = col * TILE
    const y = row * TILE
    ctx.fillStyle = m.accent
    ctx.fillRect(x, y, TILE, 4.6)
    ctx.fillStyle = m.accentLight
    ctx.fillRect(x, y + INK, TILE, 1.2)
    ctx.strokeStyle = m.accentDark
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(x, y + 4.6)
    ctx.lineTo(x + TILE, y + 4.6)
    ctx.stroke()
  },
  crown(ctx, m, col, row, seed) {
    if (noise(col, row, seed, 33) > 0.22) return
    // A sprig of two leaves.
    const x = col * TILE + 5 + noise(col, row, seed, 34) * 6
    const y = row * TILE + 0.5
    ctx.beginPath()
    addEllipse(ctx, x - 1.8, y - 2.2, 2.4, 1.2, -0.6)
    addEllipse(ctx, x + 1.8, y - 2.6, 2.4, 1.2, 0.6)
    ctx.fillStyle = '#74b052'
    ctx.fill()
    ctx.lineWidth = 0.8
    ctx.strokeStyle = m.ink
    ctx.stroke()
  },
  ledge(ctx, m, cells, x0, x1, row, seed, roundLeft, roundRight) {
    const y = row * TILE
    const depth = 8
    // Brackets where a plank is nailed into a trunk.
    ctx.fillStyle = m.accentLight
    ctx.strokeStyle = m.ink
    ctx.lineWidth = 1
    if (solidAt(cells, x0 / TILE - 1, row)) {
      ctx.beginPath()
      ctx.moveTo(x0, y + depth - 1)
      ctx.lineTo(x0 + 6, y + depth - 1)
      ctx.lineTo(x0, y + depth + 6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    if (solidAt(cells, x1 / TILE, row)) {
      ctx.beginPath()
      ctx.moveTo(x1, y + depth - 1)
      ctx.lineTo(x1 - 6, y + depth - 1)
      ctx.lineTo(x1, y + depth + 6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    plainSlab(ctx, m, x0, x1, y, depth, roundLeft, roundRight, 2.5, () => {
      ctx.strokeStyle = m.detail
      ctx.lineWidth = 0.7
      ctx.beginPath()
      for (let x = x0; x < x1; x += TILE) {
        const n = noise(x, row, seed, 50)
        ctx.moveTo(x, y + 3.6 + n)
        ctx.quadraticCurveTo(x + 8, y + 2.8 + n * 2, x + TILE, y + 3.8 + n)
        ctx.moveTo(x + 3, y + 5.6)
        ctx.lineTo(x + 11, y + 5.4 + n * 0.6)
      }
      ctx.stroke()
      // Seams between boards, every second cell, with a pair of nails.
      ctx.strokeStyle = m.ink
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let x = x0 + TILE * 2; x < x1; x += TILE * 2) {
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + depth)
      }
      ctx.stroke()
      ctx.fillStyle = m.accent
      ctx.beginPath()
      for (let x = x0 + TILE * 2; x < x1; x += TILE * 2) {
        addCircle(ctx, x - 2.4, y + 3.8, 0.75)
        addCircle(ctx, x + 2.4, y + 3.8, 0.75)
      }
      addCircle(ctx, x0 + 3.2, y + 3.8, 0.75)
      addCircle(ctx, x1 - 3.2, y + 3.8, 0.75)
      ctx.fill()
    })
  },
}

const HONEYCOMB: TerrainStyle = {
  round: 3,
  backdrop(ctx, look, seed) {
    // Distant comb: big dark hexagons, some capped, a few glowing with honey.
    const r = 22
    const dx = r * 1.5
    const dy = r * Math.sqrt(3)
    for (let i = -1; i <= Math.ceil(WORLD_WIDTH / dx) + 1; i++) {
      for (let j = -1; j <= Math.ceil(WORLD_HEIGHT / dy) + 1; j++) {
        const x = i * dx
        const y = j * dy + (i & 1 ? dy / 2 : 0)
        const n = noise(i, j, seed, 1)
        if (n < 0.18) {
          ctx.fillStyle = look.far
          ctx.beginPath()
          addHexagon(ctx, x, y, r - 2)
          ctx.fill()
        } else if (n < 0.24) {
          ctx.fillStyle = '#5e3412'
          ctx.beginPath()
          addHexagon(ctx, x, y, r - 2)
          ctx.fill()
          ctx.fillStyle = '#74421a'
          ctx.beginPath()
          addHexagon(ctx, x - 2, y - 2, r - 9)
          ctx.fill()
        }
      }
    }
    ctx.strokeStyle = look.near
    ctx.lineWidth = 3
    ctx.beginPath()
    for (let i = -1; i <= Math.ceil(WORLD_WIDTH / dx) + 1; i++) {
      for (let j = -1; j <= Math.ceil(WORLD_HEIGHT / dy) + 1; j++) {
        addHexagon(ctx, i * dx, j * dy + (i & 1 ? dy / 2 : 0), r - 1)
      }
    }
    ctx.stroke()
  },
  texture(ctx, m, _cells, col, row, seed) {
    // Wax cells whose centres fall in this block; the mass clips the rest.
    const r = 4.8
    const dx = r * 1.5
    const dy = r * Math.sqrt(3)
    const x = col * TILE
    const y = row * TILE
    const firstI = Math.ceil(x / dx)
    const lastI = Math.floor((x + TILE - 0.001) / dx)
    for (let i = firstI; i <= lastI; i++) {
      const shift = i & 1 ? dy / 2 : 0
      const firstJ = Math.ceil((y - shift) / dy)
      const lastJ = Math.floor((y + TILE - 0.001 - shift) / dy)
      for (let j = firstJ; j <= lastJ; j++) {
        const cx = i * dx
        const cy = j * dy + shift
        const n = noise(i, j, seed, 2)
        ctx.beginPath()
        addHexagon(ctx, cx, cy, r - 0.5)
        ctx.fillStyle = n < 0.22 ? m.accent : m.fill
        ctx.fill()
        ctx.lineWidth = 1.1
        ctx.strokeStyle = m.detail
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(cx, cy, r - 2.1, Math.PI * 1.05, Math.PI * 1.55)
        ctx.lineWidth = 0.9
        ctx.strokeStyle = m.accentLight
        ctx.stroke()
      }
    }
  },
  cap(ctx, m, col, row, seed) {
    const x = col * TILE
    const y = row * TILE
    ctx.fillStyle = m.accent
    ctx.beginPath()
    ctx.rect(x, y, TILE, 3.6)
    for (let k = 0; k < 2; k++) {
      if (noise(col, row, seed, 10 + k) > 0.55) continue
      const dxp = x + 3 + k * 7 + noise(col, row, seed, 12 + k) * 3
      const len = 1.5 + noise(col, row, seed, 14 + k) * 3
      ctx.moveTo(dxp - 1.5, y + 3)
      ctx.lineTo(dxp - 1.5, y + 3.6 + len)
      ctx.arc(dxp, y + 3.6 + len, 1.5, Math.PI, 0, true)
      ctx.lineTo(dxp + 1.5, y + 3)
    }
    ctx.fill()
    ctx.fillStyle = m.accentLight
    ctx.fillRect(x, y + INK, TILE, 1.1)
  },
  crown: nothing,
  ledge(ctx, m, _cells, x0, x1, row, seed, roundLeft, roundRight) {
    const y = row * TILE
    const depth = 7
    // Honey drips hang under the strip.
    for (let x = x0 + 3; x < x1 - 2; x += 5) {
      const n = noise(x, row, seed, 60)
      if (n > 0.42) continue
      const len = 2 + n * 9
      ctx.beginPath()
      ctx.moveTo(x - 1.7, y + depth - 1)
      ctx.lineTo(x - 1.7, y + depth + len)
      ctx.arc(x, y + depth + len, 1.7, Math.PI, 0, true)
      ctx.lineTo(x + 1.7, y + depth - 1)
      ctx.closePath()
      ctx.fillStyle = m.detail
      ctx.fill()
      ctx.lineWidth = 0.9
      ctx.strokeStyle = m.ink
      ctx.stroke()
      ctx.fillStyle = m.light
      ctx.beginPath()
      addCircle(ctx, x - 0.5, y + depth + len - 0.4, 0.55)
      ctx.fill()
    }
    plainSlab(ctx, m, x0, x1, y, depth, roundLeft, roundRight, 3.5, () => {
      ctx.strokeStyle = m.dark
      ctx.lineWidth = 0.7
      ctx.beginPath()
      for (let x = x0 + 6; x < x1 - 3; x += 9) addHexagon(ctx, x, y + 3.9, 1.8)
      ctx.stroke()
    })
  },
}

const POND: TerrainStyle = {
  round: 5,
  backdrop(ctx, look, seed) {
    // Willow fronds from the top, a far bank, reeds, and the water itself.
    ctx.lineCap = 'round'
    for (let i = 0; i < 14; i++) {
      const x = i * 38 + noise(i, 1, seed) * 22
      const length = 46 + noise(i, 2, seed) * 80
      const sway = (noise(i, 3, seed) - 0.5) * 18
      ctx.strokeStyle = 'rgba(112, 170, 108, 0.5)'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(x, -4)
      ctx.quadraticCurveTo(x + sway, length * 0.5, x + sway * 0.4, length)
      ctx.stroke()
      ctx.fillStyle = 'rgba(126, 186, 118, 0.62)'
      ctx.beginPath()
      for (let k = 1; k < 8; k++) {
        const t = k / 8
        const lx = x + sway * (2 * t * (1 - t)) + sway * 0.4 * t * t
        const ly = length * t
        addEllipse(ctx, lx + (k & 1 ? 2.2 : -2.2), ly, 2.6, 1.1, k & 1 ? 0.9 : -0.9)
      }
      ctx.fill()
    }
    ctx.lineCap = 'butt'
    ctx.fillStyle = look.far
    ctx.beginPath()
    addHills(ctx, 332, 9, 0.03, seed % 13)
    ctx.fill()
    ctx.fillStyle = '#6aaf95'
    ctx.beginPath()
    for (let i = 0; i < 9; i++) addCircle(ctx, 20 + i * 60 + noise(i, 4, seed) * 20, 334 + noise(i, 5, seed) * 6, 10 + noise(i, 6, seed) * 8)
    ctx.fill()
    ctx.fillStyle = '#5fb0b2'
    ctx.fillRect(0, 352, WORLD_WIDTH, WORLD_HEIGHT - 352)
    ctx.fillStyle = '#7cc4c2'
    ctx.fillRect(0, 352, WORLD_WIDTH, 3)
    ctx.strokeStyle = 'rgba(214, 246, 240, 0.7)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    for (let i = 0; i < 18; i++) {
      const x = noise(i, 7, seed) * WORLD_WIDTH
      const y = 362 + noise(i, 8, seed) * 48
      const w = 6 + noise(i, 9, seed) * 14
      ctx.moveTo(x, y)
      ctx.lineTo(x + w, y)
    }
    ctx.stroke()
    for (let i = 0; i < 12; i++) {
      const x = noise(i, 10, seed) * WORLD_WIDTH
      const top = 300 + noise(i, 11, seed) * 30
      ctx.strokeStyle = '#4c8a5c'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(x, 356)
      ctx.quadraticCurveTo(x + 2, (top + 356) / 2, x + 1, top)
      ctx.stroke()
      if (i % 3 !== 0) {
        ctx.fillStyle = '#7a5434'
        ctx.beginPath()
        addBox(ctx, x - 0.8, top + 3, 3.6, 10, 1.8, 1.8, 1.8, 1.8)
        ctx.fill()
      }
    }
  },
  texture(ctx, m, cells, col, row, seed) {
    // Cobbled stones laid like brick: every other row shifts half a stone.
    const y = row * TILE
    const odd = row & 1
    const stone = (sx: number, salt: number): void => {
      const n = noise(sx, row, seed, salt)
      ctx.beginPath()
      addBox(ctx, sx + 0.7, y + 0.7, TILE - 1.4, TILE - 1.4, 4.5, 4.5, 4.5, 4.5)
      ctx.fillStyle = n < 0.33 ? '#86939e' : n < 0.66 ? m.fill : '#74818c'
      ctx.fill()
      ctx.lineWidth = 1.1
      ctx.strokeStyle = m.detail
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(sx + 5.2, y + 5.2, 2.8, Math.PI * 1.02, Math.PI * 1.5)
      ctx.lineWidth = 1.2
      ctx.strokeStyle = m.light
      ctx.stroke()
    }
    if (!odd) stone(col * TILE, 1)
    else {
      stone(col * TILE + TILE / 2, 1)
      if (!solidAt(cells, col - 1, row)) stone(col * TILE - TILE / 2, 1)
    }
    if (noise(col, row, seed, 3) < 0.3) {
      const mx = col * TILE + 3 + noise(col, row, seed, 4) * 10
      const my = y + 6 + noise(col, row, seed, 5) * 6
      ctx.fillStyle = m.accent
      ctx.beginPath()
      addCircle(ctx, mx, my, 2.2)
      addCircle(ctx, mx + 2.4, my + 0.8, 1.7)
      addCircle(ctx, mx - 2.1, my + 1, 1.5)
      ctx.fill()
      ctx.fillStyle = m.accentLight
      ctx.beginPath()
      addCircle(ctx, mx - 0.5, my - 0.8, 0.8)
      ctx.fill()
    }
  },
  cap(ctx, m, col, row, seed) {
    const x = col * TILE
    const y = row * TILE
    ctx.fillStyle = m.accent
    ctx.beginPath()
    ctx.rect(x, y, TILE, 3.4)
    for (let k = 0; k < 4; k++) addCircle(ctx, x + 2 + k * 4, y + 3.4, 1.5 + noise(col, row, seed, 20 + k) * 1.3)
    ctx.fill()
    ctx.fillStyle = m.accentLight
    ctx.fillRect(x, y + INK, TILE, 1.2)
  },
  crown: nothing,
  ledge(ctx, m, _cells, x0, x1, row, seed) {
    const y = row * TILE
    const count = Math.round((x1 - x0) / TILE)
    // Stems first, so the pads lie over them.
    ctx.strokeStyle = m.dark
    ctx.lineWidth = 1.2
    ctx.beginPath()
    for (let k = 0; k < count; k++) {
      const cx = x0 + 8 + k * TILE + (noise(k, row, seed, 70) - 0.5) * 3
      ctx.moveTo(cx, y + 6)
      ctx.quadraticCurveTo(cx + 2.4, y + 11, cx - 1, y + TILE)
    }
    ctx.stroke()
    for (let k = 0; k < count; k++) {
      const cx = x0 + 8 + k * TILE + (noise(k, row, seed, 70) - 0.5) * 3
      const rx = 10.2 + noise(k, row, seed, 71) * 1.2
      const cy = y + 4 + (k & 1) * 0.7
      const notch = Math.PI * (0.3 + noise(k, row, seed, 72) * 0.4)
      // The pad's edge, seen just below its face.
      ctx.beginPath()
      addEllipse(ctx, cx, cy + 1.8, rx, 4.6, 0)
      ctx.fillStyle = m.dark
      ctx.fill()
      ctx.lineWidth = 1.4
      ctx.strokeStyle = m.ink
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.ellipse(cx, cy, rx, 4.6, 0, notch + 0.3, notch - 0.3 + TAU)
      ctx.closePath()
      ctx.fillStyle = m.fill
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = m.detail
      ctx.lineWidth = 0.7
      ctx.beginPath()
      for (let v = 0; v < 4; v++) {
        const a = notch + 0.9 + v * 1.2
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + Math.cos(a) * rx * 0.75, cy + Math.sin(a) * 3.4)
      }
      ctx.stroke()
      ctx.strokeStyle = m.light
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx - 1.8, 3, 0, Math.PI * 1.1, Math.PI * 1.75)
      ctx.stroke()
      if (noise(k, row, seed, 73) < 0.2) {
        const fx = cx + 2
        const fy = cy - 2.2
        ctx.fillStyle = m.accent
        ctx.beginPath()
        for (let p = 0; p < 5; p++) {
          const a = -Math.PI / 2 + (p * TAU) / 5
          addEllipse(ctx, fx + Math.cos(a) * 1.8, fy + Math.sin(a) * 1.4, 1.6, 1, a)
        }
        ctx.fill()
        ctx.lineWidth = 0.6
        ctx.strokeStyle = m.accentDark
        ctx.stroke()
        ctx.fillStyle = '#ffe46a'
        ctx.beginPath()
        addCircle(ctx, fx, fy, 0.9)
        ctx.fill()
      }
    }
  },
}

const GREENHOUSE: TerrainStyle = {
  round: 3,
  backdrop(ctx, look, seed) {
    // The glasshouse frame, light on the panes, pots along the back bench.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const x = i * 64 + 12 + noise(i, 1, seed) * 10
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 14, 0)
      ctx.lineTo(x - 26, 104)
      ctx.lineTo(x - 40, 104)
      ctx.closePath()
      ctx.moveTo(x + 18, 108)
      ctx.lineTo(x + 26, 108)
      ctx.lineTo(x - 22, 232)
      ctx.lineTo(x - 30, 232)
      ctx.closePath()
    }
    ctx.fill()
    ctx.fillStyle = look.far
    for (let x = 0; x <= WORLD_WIDTH; x += 64) ctx.fillRect(x - 2.5, 0, 5, WORLD_HEIGHT)
    ctx.fillRect(0, 102, WORLD_WIDTH, 5)
    ctx.fillRect(0, 230, WORLD_WIDTH, 5)
    ctx.fillStyle = 'rgba(96, 150, 128, 0.35)'
    for (let x = 0; x <= WORLD_WIDTH; x += 64) ctx.fillRect(x + 2.5, 0, 1.2, WORLD_HEIGHT)
    ctx.fillRect(0, 107, WORLD_WIDTH, 1.2)
    ctx.fillRect(0, 235, WORLD_WIDTH, 1.2)
    // Hanging baskets.
    for (let i = 0; i < 4; i++) {
      const x = 64 + i * 128 + noise(i, 2, seed) * 24
      const y = 44 + noise(i, 3, seed) * 24
      ctx.strokeStyle = 'rgba(80, 110, 98, 0.5)'
      ctx.lineWidth = 0.9
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x - 7, y)
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 7, y)
      ctx.stroke()
      ctx.fillStyle = 'rgba(122, 184, 140, 0.7)'
      ctx.beginPath()
      for (let k = 0; k < 4; k++) addEllipse(ctx, x - 8 + k * 5, y + 6 + (k & 1) * 6 + k, 2.4, 4.5, 0.2 * (k - 1.5))
      ctx.fill()
      ctx.fillStyle = 'rgba(200, 120, 80, 0.75)'
      ctx.beginPath()
      ctx.ellipse(x, y, 9, 5, 0, 0, Math.PI)
      ctx.fill()
    }
    // Pots on the back bench.
    ctx.fillStyle = 'rgba(96, 140, 120, 0.4)'
    ctx.fillRect(0, 384, WORLD_WIDTH, 4)
    for (let i = 0; i < 9; i++) {
      const x = 26 + i * 58 + noise(i, 4, seed) * 16
      const leaf = 10 + noise(i, 5, seed) * 10
      ctx.fillStyle = 'rgba(110, 176, 132, 0.6)'
      ctx.beginPath()
      addEllipse(ctx, x - 5, 366 - leaf * 0.4, 3.5, leaf * 0.6, -0.4)
      addEllipse(ctx, x + 5, 366 - leaf * 0.4, 3.5, leaf * 0.6, 0.4)
      addEllipse(ctx, x, 364 - leaf * 0.6, 3.5, leaf * 0.7, 0)
      ctx.fill()
      ctx.fillStyle = 'rgba(206, 130, 92, 0.6)'
      ctx.beginPath()
      ctx.moveTo(x - 9, 370)
      ctx.lineTo(x + 9, 370)
      ctx.lineTo(x + 6.5, 384)
      ctx.lineTo(x - 6.5, 384)
      ctx.closePath()
      ctx.fill()
    }
  },
  texture(ctx, m, _cells, col, row, seed) {
    // Two courses of brick per cell, the joints staggered.
    const x = col * TILE
    const y = row * TILE
    for (let c = 0; c < 2; c++) {
      const cy = y + c * 8
      const shift = (row * 2 + c) & 1 ? 8 : 0
      for (let b = -1; b < 2; b++) {
        const bx = x + shift + b * TILE
        const n = noise(bx, row * 2 + c, seed, 5)
        if (n < 0.3) {
          ctx.fillStyle = n < 0.15 ? 'rgba(255, 196, 150, 0.22)' : 'rgba(110, 40, 15, 0.16)'
          ctx.fillRect(bx, cy, TILE, 8)
        }
      }
      ctx.strokeStyle = m.light
      ctx.lineWidth = 0.7
      ctx.beginPath()
      ctx.moveTo(x, cy + 1.3)
      ctx.lineTo(x + TILE, cy + 1.3)
      ctx.stroke()
      ctx.strokeStyle = m.detail
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, cy + 0.2)
      ctx.lineTo(x + TILE, cy + 0.2)
      ctx.moveTo(x + shift + 0.2, cy)
      ctx.lineTo(x + shift + 0.2, cy + 8)
      ctx.stroke()
    }
  },
  cap(ctx, m, col, row) {
    const x = col * TILE
    const y = row * TILE
    ctx.fillStyle = m.accent
    ctx.fillRect(x, y, TILE, 4.6)
    ctx.fillStyle = m.accentLight
    ctx.fillRect(x, y + INK + 0.2, TILE, 1.3)
    ctx.fillStyle = m.accentDark
    ctx.fillRect(x, y + 4.6, TILE, 1.1)
  },
  crown(ctx, m, col, row, seed) {
    if (noise(col, row, seed, 35) > 0.24) return
    const x = col * TILE + 4 + noise(col, row, seed, 36) * 8
    const y = row * TILE + 0.5
    ctx.strokeStyle = '#3f8a3c'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x, y - 3.6)
    ctx.stroke()
    ctx.beginPath()
    addEllipse(ctx, x - 2, y - 4.2, 2.3, 1.2, -0.45)
    addEllipse(ctx, x + 2, y - 4.4, 2.3, 1.2, 0.45)
    ctx.fillStyle = '#62bd5c'
    ctx.fill()
    ctx.lineWidth = 0.75
    ctx.strokeStyle = m.ink
    ctx.stroke()
  },
  ledge(ctx, m, cells, x0, x1, row, seed, roundLeft, roundRight) {
    const y = row * TILE
    const depth = 7
    // Metal brackets under the shelf.
    ctx.fillStyle = m.accent
    ctx.strokeStyle = m.ink
    ctx.lineWidth = 0.9
    const bracket = (bx: number, dir: number): void => {
      ctx.beginPath()
      ctx.moveTo(bx, y + depth)
      ctx.lineTo(bx + dir * 6, y + depth)
      ctx.lineTo(bx, y + depth + 6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    const leftWall = solidAt(cells, x0 / TILE - 1, row)
    const rightWall = solidAt(cells, x1 / TILE, row)
    if (leftWall) bracket(x0, 1)
    if (rightWall) bracket(x1, -1)
    if (!leftWall && !rightWall) {
      bracket(x0 + 5, 1)
      bracket(x1 - 5, -1)
    }
    ctx.beginPath()
    addSlab(ctx, x0, x1, y, depth, roundLeft, roundRight, 2)
    ctx.fillStyle = m.fill
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.strokeStyle = m.light
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(x0, y + 1.2)
    ctx.lineTo(x1, y + 1.2)
    for (let x = x0 + 7 + noise(x0, row, seed, 80) * 6; x < x1 - 3; x += 19) {
      ctx.moveTo(x, y + depth - 0.8)
      ctx.lineTo(x + 3, y + 2)
      ctx.moveTo(x + 3.5, y + depth - 0.8)
      ctx.lineTo(x + 5, y + 3)
    }
    ctx.stroke()
    ctx.fillStyle = m.dark
    ctx.fillRect(x0, y + depth - 1.5, x1 - x0, 1.5)
    ctx.restore()
    ctx.beginPath()
    addSlab(ctx, x0, x1, y, depth, roundLeft, roundRight, 2)
    ctx.lineWidth = 1.3
    ctx.strokeStyle = m.ink
    ctx.stroke()
  },
}

const NIGHT_GARDEN: TerrainStyle = {
  round: 7,
  backdrop(ctx, look, seed) {
    ctx.fillStyle = '#ffffff'
    for (let i = 0; i < 64; i++) {
      ctx.globalAlpha = 0.3 + noise(i, 3, seed) * 0.6
      ctx.beginPath()
      addCircle(ctx, noise(i, 1, seed) * WORLD_WIDTH, noise(i, 2, seed) * 270, 0.5 + noise(i, 4, seed) * 0.8)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    paintSun(ctx, 404, 72, 23, look.glow, 'rgba(244, 241, 214, 0.07)')
    ctx.fillStyle = 'rgba(206, 200, 168, 0.75)'
    ctx.beginPath()
    addCircle(ctx, 396, 66, 4.5)
    addCircle(ctx, 412, 80, 3.2)
    addCircle(ctx, 409, 62, 2.2)
    ctx.fill()
    // Clipped hedges and topiary far off, then the near dark.
    ctx.fillStyle = look.far
    ctx.beginPath()
    addHills(ctx, 312, 5, 0.05, seed % 17)
    for (let i = 0; i < 6; i++) {
      const x = 36 + i * 90 + noise(i, 5, seed) * 30
      const h = 26 + noise(i, 6, seed) * 30
      ctx.rect(x - 1.5, 312 - h, 3, h)
      addCircle(ctx, x, 312 - h - 9, 11)
      if (i & 1) addCircle(ctx, x, 312 - h - 28, 7)
    }
    ctx.fill()
    ctx.fillStyle = look.near
    ctx.beginPath()
    addHills(ctx, 356, 8, 0.03, (seed % 19) + 3)
    ctx.fill()
  },
  texture(ctx, m, _cells, col, row, seed) {
    const x = col * TILE
    const y = row * TILE
    ctx.fillStyle = m.detail
    ctx.beginPath()
    for (let k = 0; k < 6; k++) {
      addEllipse(ctx, x + 1 + noise(col, row, seed, k) * 14, y + 1 + noise(col, row, seed, k + 10) * 14, 2.7, 1.5, noise(col, row, seed, k + 20) * Math.PI)
    }
    ctx.fill()
    ctx.fillStyle = m.accent
    ctx.beginPath()
    for (let k = 0; k < 2; k++) {
      addEllipse(ctx, x + 2 + noise(col, row, seed, k + 30) * 12, y + 2 + noise(col, row, seed, k + 40) * 12, 2.2, 1.2, noise(col, row, seed, k + 50) * Math.PI)
    }
    ctx.fill()
  },
  cap(ctx, m, col, row) {
    ctx.fillStyle = m.light
    ctx.fillRect(col * TILE, row * TILE + INK, TILE, 1.6)
  },
  crown(ctx, m, col, row, seed) {
    // Leaf heads poking above the clipped top, catching the moonlight.
    const x = col * TILE
    const y = row * TILE + 1
    for (let k = 0; k < 2; k++) {
      if (noise(col, row, seed, 60 + k) > 0.55) continue
      const bx = x + 4 + k * 8 + (noise(col, row, seed, 62 + k) - 0.5) * 3
      const r = 2.2 + noise(col, row, seed, 64 + k) * 0.8
      ctx.fillStyle = m.ink
      ctx.beginPath()
      ctx.arc(bx, y, r + 1.2, Math.PI, 0)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = m.fill
      ctx.beginPath()
      ctx.arc(bx, y + 0.2, r, Math.PI, 0)
      ctx.lineTo(bx + r, y + 1.6)
      ctx.lineTo(bx - r, y + 1.6)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = m.light
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(bx, y + 0.2, r - 0.7, Math.PI * 1.15, Math.PI * 1.85)
      ctx.stroke()
    }
  },
  ledge(ctx, m, _cells, x0, x1, row, seed, roundLeft, roundRight) {
    const y = row * TILE
    const depth = 8
    // Ivy trailing under the slab.
    ctx.strokeStyle = m.accentDark
    ctx.lineWidth = 0.9
    ctx.beginPath()
    for (let x = x0 + 4; x < x1 - 3; x += 7) {
      const n = noise(x, row, seed, 90)
      if (n > 0.5) continue
      ctx.moveTo(x, y + depth - 1)
      ctx.quadraticCurveTo(x + 2, y + depth + 2, x + 0.5, y + depth + 3 + n * 6)
    }
    ctx.stroke()
    ctx.fillStyle = m.accent
    ctx.beginPath()
    for (let x = x0 + 4; x < x1 - 3; x += 7) {
      const n = noise(x, row, seed, 90)
      if (n > 0.5) continue
      addEllipse(ctx, x + 1.4, y + depth + 3 + n * 6, 1.9, 1.2, 0.6)
    }
    ctx.fill()
    plainSlab(ctx, m, x0, x1, y, depth, roundLeft, roundRight, 3, () => {
      ctx.strokeStyle = m.ink
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let x = x0 + TILE * 2; x < x1; x += TILE * 2) {
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + depth)
      }
      ctx.stroke()
      ctx.fillStyle = m.detail
      ctx.beginPath()
      for (let x = x0 + 3; x < x1 - 2; x += 6) {
        if (noise(x, row, seed, 91) < 0.3) addCircle(ctx, x, y + 4.4, 0.8)
      }
      ctx.fill()
    })
  },
}

const STORM: TerrainStyle = {
  round: 3,
  backdrop(ctx, look, seed) {
    ctx.fillStyle = 'rgba(138, 155, 176, 0.08)'
    ctx.beginPath()
    for (let i = 0; i < 6; i++) {
      const x = i * 100 + noise(i, 1, seed) * 60
      ctx.moveTo(x, 40)
      ctx.lineTo(x + 34, 40)
      ctx.lineTo(x - 50, WORLD_HEIGHT)
      ctx.lineTo(x - 84, WORLD_HEIGHT)
      ctx.closePath()
    }
    ctx.fill()
    ctx.fillStyle = look.far
    ctx.beginPath()
    addHills(ctx, 344, 14, 0.02, seed % 23)
    ctx.fill()
    // A low ceiling of cloud, lit along its top.
    ctx.fillStyle = '#49566a'
    ctx.beginPath()
    for (let i = 0; i < 13; i++) addCircle(ctx, i * 42 + noise(i, 2, seed) * 20, 16 + noise(i, 3, seed) * 26 - 4, 24 + noise(i, 4, seed) * 14)
    ctx.fill()
    ctx.fillStyle = look.near
    ctx.beginPath()
    for (let i = 0; i < 13; i++) addCircle(ctx, i * 42 + noise(i, 2, seed) * 20, 16 + noise(i, 3, seed) * 26, 24 + noise(i, 4, seed) * 14)
    ctx.fill()
  },
  texture(ctx, m, _cells, col, row, seed) {
    const x = col * TILE
    const y = row * TILE
    ctx.strokeStyle = m.detail
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let k = 0; k < 3; k++) {
      const ly = y + 4.5 + k * 5
      ctx.moveTo(x, ly + (noise(col, row, seed, k) - 0.5))
      ctx.lineTo(x + TILE, ly + (noise(col + 1, row, seed, k) - 0.5))
    }
    ctx.stroke()
    if (noise(col, row, seed, 7) < 0.55) {
      const gx = x + 3 + noise(col, row, seed, 8) * 9
      const gy = y + 3 + noise(col, row, seed, 9) * 9
      ctx.strokeStyle = m.accentLight
      ctx.globalAlpha = 0.55
      ctx.lineWidth = 0.9
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(gx, gy + 2.4)
      ctx.lineTo(gx + 2.4, gy)
      ctx.stroke()
      ctx.lineCap = 'butt'
      ctx.globalAlpha = 1
    }
  },
  cap(ctx, m, col, row) {
    const x = col * TILE
    const y = row * TILE
    ctx.fillStyle = m.light
    ctx.fillRect(x, y, TILE, 3)
    ctx.fillStyle = m.accent
    ctx.fillRect(x, y + INK + 0.1, TILE, 0.9)
  },
  crown: nothing,
  ledge(ctx, m, _cells, x0, x1, row, seed, roundLeft, roundRight) {
    const y = row * TILE
    const top = 4
    const bump = 4
    // A run of shingles: a flat top and a scalloped edge.
    const path = (): void => {
      ctx.beginPath()
      ctx.moveTo(x0 + (roundLeft ? 2 : 0), y)
      ctx.lineTo(x1 - (roundRight ? 2 : 0), y)
      if (roundRight) ctx.arcTo(x1, y, x1, y + 2, 2)
      ctx.lineTo(x1, y + top)
      for (let x = x1; x > x0; x -= bump * 2) {
        const cx = Math.max(x0 + bump, x - bump)
        ctx.arc(cx, y + top, bump, 0, Math.PI)
      }
      ctx.lineTo(x0, y + (roundLeft ? 2 : 0))
      if (roundLeft) ctx.arcTo(x0, y, x0 + 2, y, 2)
      ctx.closePath()
    }
    ctx.fillStyle = m.accent
    ctx.beginPath()
    for (let x = x0 + bump; x < x1; x += bump * 2) {
      if (noise(x, row, seed, 100) < 0.3) {
        addEllipse(ctx, x, y + top + bump + 2.6, 0.9, 1.4, 0)
      }
    }
    ctx.fill()
    path()
    ctx.fillStyle = m.fill
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.fillStyle = m.light
    ctx.fillRect(x0, y + 0.9, x1 - x0, 1.4)
    ctx.strokeStyle = m.detail
    ctx.lineWidth = 0.9
    ctx.beginPath()
    for (let x = x0 + bump * 2; x < x1; x += bump * 2) {
      ctx.moveTo(x, y + 2.6)
      ctx.lineTo(x, y + top + bump)
    }
    ctx.stroke()
    ctx.restore()
    path()
    ctx.lineWidth = 1.4
    ctx.strokeStyle = m.ink
    ctx.stroke()
  },
}

const ROYAL_CHAMBER: TerrainStyle = {
  round: 2.5,
  backdrop(ctx, look, seed) {
    void seed
    // Pillars, banners with the hive's crest, and a draped valance.
    for (let i = 0; i < 4; i++) {
      const x = 64 + i * 128
      ctx.fillStyle = look.far
      ctx.fillRect(x - 13, 30, 26, WORLD_HEIGHT - 30)
      ctx.fillRect(x - 18, 30, 36, 8)
      ctx.fillStyle = '#42195c'
      ctx.fillRect(x - 7, 40, 2.5, WORLD_HEIGHT - 40)
      ctx.fillRect(x + 4.5, 40, 2.5, WORLD_HEIGHT - 40)
    }
    for (let i = 0; i < 3; i++) {
      const x = 128 + i * 128
      ctx.fillStyle = '#4a1a66'
      ctx.beginPath()
      ctx.moveTo(x - 18, 36)
      ctx.lineTo(x + 18, 36)
      ctx.lineTo(x + 18, 176)
      ctx.lineTo(x, 164)
      ctx.lineTo(x - 18, 176)
      ctx.closePath()
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = 'rgba(200, 154, 52, 0.55)'
      ctx.stroke()
      ctx.beginPath()
      addHexagon(ctx, x, 88, 10)
      ctx.moveTo(x + 5, 88)
      addHexagon(ctx, x, 88, 5)
      ctx.stroke()
    }
    ctx.fillStyle = look.near
    ctx.beginPath()
    ctx.rect(0, 0, WORLD_WIDTH, 10)
    for (let x = 0; x < WORLD_WIDTH; x += 32) {
      ctx.moveTo(x + 32, 10)
      ctx.arc(x + 16, 10, 16, 0, Math.PI)
    }
    ctx.fill()
    ctx.strokeStyle = 'rgba(200, 154, 52, 0.6)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    for (let x = 0; x < WORLD_WIDTH; x += 32) {
      ctx.moveTo(x + 32, 10)
      ctx.arc(x + 16, 10, 16, 0, Math.PI)
    }
    ctx.stroke()
  },
  texture(ctx, m, _cells, col, row) {
    const x = col * TILE
    const y = row * TILE
    ctx.strokeStyle = m.detail
    ctx.lineWidth = 1
    ctx.beginPath()
    addBox(ctx, x + 2.5, y + 2.5, TILE - 5, TILE - 5, 1.5, 1.5, 1.5, 1.5)
    ctx.stroke()
    if ((col + row) & 1) return
    ctx.beginPath()
    ctx.moveTo(x + 8, y + 4.6)
    ctx.lineTo(x + 11.4, y + 8)
    ctx.lineTo(x + 8, y + 11.4)
    ctx.lineTo(x + 4.6, y + 8)
    ctx.closePath()
    ctx.fillStyle = m.accent
    ctx.fill()
    ctx.lineWidth = 0.8
    ctx.strokeStyle = m.accentDark
    ctx.stroke()
    ctx.fillStyle = m.accentLight
    ctx.beginPath()
    addCircle(ctx, x + 7.2, y + 7.2, 0.9)
    ctx.fill()
  },
  cap(ctx, m, col, row) {
    const x = col * TILE
    const y = row * TILE
    ctx.fillStyle = m.accent
    ctx.fillRect(x, y, TILE, 3.6)
    ctx.fillStyle = m.accentLight
    ctx.fillRect(x, y + INK, TILE, 1)
    ctx.fillStyle = m.accentDark
    ctx.fillRect(x, y + 3.6, TILE, 0.9)
  },
  crown: nothing,
  ledge(ctx, m, _cells, x0, x1, row, seed, roundLeft, roundRight) {
    void seed
    const y = row * TILE
    const depth = 7
    const tassel = (tx: number): void => {
      ctx.fillStyle = m.accent
      ctx.beginPath()
      ctx.moveTo(tx - 1.2, y + depth)
      ctx.lineTo(tx + 1.2, y + depth)
      ctx.lineTo(tx + 2.2, y + depth + 6)
      ctx.lineTo(tx - 2.2, y + depth + 6)
      ctx.closePath()
      ctx.fill()
      ctx.lineWidth = 0.8
      ctx.strokeStyle = m.ink
      ctx.stroke()
      ctx.fillStyle = m.light
      ctx.beginPath()
      addCircle(ctx, tx, y + depth + 1, 1.2)
      ctx.fill()
    }
    if (roundLeft) tassel(x0 + 4)
    if (roundRight) tassel(x1 - 4)
    plainSlab(ctx, m, x0, x1, y, depth, roundLeft, roundRight, 3, () => {
      ctx.fillStyle = m.light
      ctx.beginPath()
      for (let x = x0 + 4; x < x1 - 2; x += 8) addCircle(ctx, x, y + 3.9, 1.3)
      ctx.fill()
      ctx.fillStyle = m.dark
      ctx.beginPath()
      for (let x = x0 + 4; x < x1 - 2; x += 8) addCircle(ctx, x + 0.4, y + 4.3, 0.55)
      ctx.fill()
    })
  },
}

const STYLES: Readonly<Record<WorldId, TerrainStyle>> = {
  meadow: MEADOW,
  orchard: ORCHARD,
  honeycomb: HONEYCOMB,
  pond: POND,
  greenhouse: GREENHOUSE,
  'night-garden': NIGHT_GARDEN,
  storm: STORM,
  'royal-chamber': ROYAL_CHAMBER,
}

// ── trampolines ──────────────────────────────────────────────────────────
// A cell is drawn top to bottom as a pad (its top is where a bee lands), the
// springs under it, and a bar along the bottom of the cell. A run of cells
// shares one pad and one bar, with a spring under each cell.

/** How deep a pad is, and the bar under the springs. */
const PAD_DEPTH = 5.5
const BAR_DEPTH = 3

/** Paints one run of trampoline cells, x0 to x1, in the row whose top is y. */
type TrampolinePainter = (ctx: CanvasRenderingContext2D, t: TrampolineLook, x0: number, x1: number, y: number) => void

/** The centre of each cell of a run. */
function eachCell(x0: number, x1: number, visit: (x: number) => void): void {
  for (let x = x0 + TILE / 2; x < x1; x += TILE) visit(x)
}

/** The current path in ink, then again narrower in its colour: an outlined line. */
function strokeOutlined(ctx: CanvasRenderingContext2D, ink: string, color: string, width: number): void {
  ctx.lineWidth = width + 1.6
  ctx.strokeStyle = ink
  ctx.stroke()
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.stroke()
}

/** A coil standing at x from `bottom` up to `top`, `half` wide either side. */
function addCoil(ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number, half: number, turns: number): void {
  const bends = turns * 2
  const step = (bottom - top) / bends
  ctx.moveTo(x, bottom)
  for (let i = 1; i < bends; i++) ctx.lineTo(x + (i & 1 ? half : -half), bottom - step * i)
  ctx.lineTo(x, top)
}

/** The bar along the bottom of the run that the springs stand on. */
function trampolineBar(ctx: CanvasRenderingContext2D, t: TrampolineLook, x0: number, x1: number, y: number): void {
  ctx.beginPath()
  addBox(ctx, x0 + 1, y + TILE - BAR_DEPTH, x1 - x0 - 2, BAR_DEPTH, 1, 1, 1, 1)
  ctx.fillStyle = t.base
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = t.ink
  ctx.stroke()
}

/** A pad along the top of the run: lit along its top, shaded along its
 *  bottom, outlined. `shape` adds its outline (a rounded slab unless given);
 *  `marks` draws on it, clipped to it. */
function trampolinePad(
  ctx: CanvasRenderingContext2D, t: TrampolineLook, x0: number, x1: number, y: number,
  shape: () => void, marks?: () => void,
): void {
  ctx.beginPath()
  shape()
  ctx.fillStyle = t.pad
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = t.padLight
  ctx.fillRect(x0, y + 0.9, x1 - x0, 1.3)
  ctx.fillStyle = t.padDark
  ctx.fillRect(x0, y + PAD_DEPTH - 1.6, x1 - x0, 1.6)
  if (marks) marks()
  ctx.restore()
  ctx.beginPath()
  shape()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = t.ink
  ctx.stroke()
}

/** The usual pad: a slab with rounded ends. */
function roundPad(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, radius: number): () => void {
  return () => addBox(ctx, x0, y, x1 - x0, PAD_DEPTH, radius, radius, radius, radius)
}

const TRAMPOLINES: Readonly<Record<WorldId, TrampolinePainter>> = {
  // A cream drum skin with a three-leaf clover on each cell, on green springs.
  meadow(ctx, t, x0, x1, y) {
    trampolineBar(ctx, t, x0, x1, y)
    ctx.beginPath()
    eachCell(x0, x1, x => addCoil(ctx, x, y + PAD_DEPTH, y + TILE - BAR_DEPTH, 3.2, 3))
    strokeOutlined(ctx, t.ink, t.spring, 1.3)
    trampolinePad(ctx, t, x0, x1, y, roundPad(ctx, x0, x1, y, 2.75), () => {
      ctx.fillStyle = t.mark
      ctx.beginPath()
      eachCell(x0, x1, x => {
        addCircle(ctx, x - 1.5, y + 2.9, 1.3)
        addCircle(ctx, x + 1.5, y + 2.9, 1.3)
        addCircle(ctx, x, y + 1.6, 1.3)
      })
      ctx.fill()
    })
  },
  // A broad leaf stretched across, pointed at both ends, on bent twigs over a plank.
  orchard(ctx, t, x0, x1, y) {
    trampolineBar(ctx, t, x0, x1, y)
    ctx.beginPath()
    eachCell(x0, x1, x => {
      ctx.moveTo(x - 4, y + TILE - BAR_DEPTH)
      ctx.lineTo(x + 3.5, y + 10.5)
      ctx.lineTo(x - 3.5, y + 7.8)
      ctx.lineTo(x + 3, y + 4.5)
    })
    strokeOutlined(ctx, t.ink, t.spring, 1.4)
    const middle = (x0 + x1) / 2
    const rib = y + 3
    trampolinePad(ctx, t, x0, x1, y, () => {
      ctx.moveTo(x0 - 1, rib)
      ctx.quadraticCurveTo(middle, y - 3, x1 + 1, rib)
      ctx.quadraticCurveTo(middle, y + 9, x0 - 1, rib)
      ctx.closePath()
    }, () => {
      ctx.strokeStyle = t.mark
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(x0 + 1, rib)
      ctx.lineTo(x1 - 1, rib)
      for (let x = x0 + 4; x < x1 - 3; x += 5) {
        ctx.moveTo(x, rib)
        ctx.lineTo(x + 2.2, rib - 1.9)
        ctx.moveTo(x + 2.5, rib)
        ctx.lineTo(x + 4.7, rib + 1.9)
      }
      ctx.stroke()
    })
  },
  // A pale wax membrane held in a hexagon frame, its little cells showing through, on wax coils.
  honeycomb(ctx, t, x0, x1, y) {
    trampolineBar(ctx, t, x0, x1, y)
    ctx.beginPath()
    eachCell(x0, x1, x => addCoil(ctx, x, y + PAD_DEPTH, y + TILE - BAR_DEPTH, 3, 3))
    strokeOutlined(ctx, t.ink, t.spring, 1.4)
    const frame = (): void => {
      const half = PAD_DEPTH / 2
      ctx.moveTo(x0, y + half)
      ctx.lineTo(x0 + 3, y)
      ctx.lineTo(x1 - 3, y)
      ctx.lineTo(x1, y + half)
      ctx.lineTo(x1 - 3, y + PAD_DEPTH)
      ctx.lineTo(x0 + 3, y + PAD_DEPTH)
      ctx.closePath()
    }
    trampolinePad(ctx, t, x0, x1, y, frame, () => {
      ctx.strokeStyle = t.mark
      ctx.lineWidth = 0.7
      ctx.beginPath()
      for (let x = x0 + 5; x < x1 - 3; x += 5.6) addHexagon(ctx, x, y + PAD_DEPTH / 2, 2.4)
      ctx.stroke()
    })
    ctx.beginPath()
    frame()
    ctx.lineWidth = 1.1
    ctx.strokeStyle = t.mark
    ctx.stroke()
  },
  // A young lily pad, its notch cut to the middle and a bloom on it, on a coiled reed over a stone.
  pond(ctx, t, x0, x1, y) {
    trampolineBar(ctx, t, x0, x1, y)
    ctx.beginPath()
    eachCell(x0, x1, x => {
      for (let k = 0; k < 3; k++) addEllipse(ctx, x, y + 6.8 + k * 2.2, 3, 1, 0)
    })
    strokeOutlined(ctx, t.ink, t.spring, 1)
    const middle = (x0 + x1) / 2
    const across = (x1 - x0) / 2 + 1
    const centre = y + 2.9
    trampolinePad(ctx, t, x0, x1, y, () => {
      ctx.moveTo(middle, centre)
      ctx.ellipse(middle, centre, across, 3, 0, -Math.PI / 2 + 0.32, Math.PI * 1.5 - 0.32)
      ctx.closePath()
    }, () => {
      ctx.strokeStyle = t.padDark
      ctx.lineWidth = 0.6
      ctx.beginPath()
      for (let k = 1; k < 6; k++) {
        const angle = -Math.PI / 2 + (TAU / 6) * k
        ctx.moveTo(middle, centre)
        ctx.lineTo(middle + Math.cos(angle) * across * 0.85, centre + Math.sin(angle) * 2.6)
      }
      ctx.stroke()
      ctx.fillStyle = t.mark
      ctx.beginPath()
      for (let k = 0; k < 5; k++) {
        const angle = (TAU / 5) * k
        addCircle(ctx, x0 + 5 + Math.cos(angle) * 1.3, centre + Math.sin(angle) * 1.1, 1)
      }
      ctx.fill()
    })
  },
  // A seed tray of mesh with a rim, on little terracotta feet.
  greenhouse(ctx, t, x0, x1, y) {
    ctx.beginPath()
    eachCell(x0, x1, x => {
      for (const side of [-4, 4]) {
        ctx.moveTo(x + side - 2.2, y + TILE - 0.6)
        ctx.lineTo(x + side + 2.2, y + TILE - 0.6)
        ctx.lineTo(x + side + 1.3, y + PAD_DEPTH + 0.4)
        ctx.lineTo(x + side - 1.3, y + PAD_DEPTH + 0.4)
        ctx.closePath()
      }
    })
    ctx.fillStyle = t.spring
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = t.ink
    ctx.stroke()
    ctx.fillStyle = t.base
    ctx.beginPath()
    eachCell(x0, x1, x => {
      ctx.rect(x - 6.4, y + PAD_DEPTH + 1.6, 4.8, 1)
      ctx.rect(x + 1.6, y + PAD_DEPTH + 1.6, 4.8, 1)
    })
    ctx.fill()
    trampolinePad(ctx, t, x0, x1, y, roundPad(ctx, x0, x1, y, 1), () => {
      ctx.strokeStyle = t.mark
      ctx.lineWidth = 0.5
      ctx.beginPath()
      for (let x = x0 + 2.5; x < x1 - 1; x += 2.5) {
        ctx.moveTo(x, y + 1.6)
        ctx.lineTo(x, y + PAD_DEPTH - 1)
      }
      ctx.moveTo(x0 + 1.5, y + PAD_DEPTH / 2)
      ctx.lineTo(x1 - 1.5, y + PAD_DEPTH / 2)
      ctx.stroke()
    })
  },
  // A moon-pale drum of petals with a faint glow about it, on silver springs.
  'night-garden'(ctx, t, x0, x1, y) {
    const middle = (x0 + x1) / 2
    const across = (x1 - x0) / 2
    ctx.fillStyle = t.mark
    ctx.globalAlpha = 0.14
    ctx.beginPath()
    addEllipse(ctx, middle, y + 3, across + 6, 7.5, 0)
    ctx.fill()
    ctx.globalAlpha = 0.2
    ctx.beginPath()
    addEllipse(ctx, middle, y + 3, across + 3, 5, 0)
    ctx.fill()
    ctx.globalAlpha = 1
    trampolineBar(ctx, t, x0, x1, y)
    ctx.beginPath()
    eachCell(x0, x1, x => addCoil(ctx, x, y + PAD_DEPTH, y + TILE - BAR_DEPTH, 2.8, 4))
    strokeOutlined(ctx, t.ink, t.spring, 1.1)
    trampolinePad(ctx, t, x0, x1, y, roundPad(ctx, x0, x1, y, 2.75), () => {
      ctx.fillStyle = t.padDark
      ctx.beginPath()
      for (let x = x0 + 2; x < x1; x += 4) addEllipse(ctx, x, y + PAD_DEPTH, 2.1, 1.6, 0)
      ctx.fill()
      ctx.fillStyle = t.mark
      ctx.beginPath()
      for (let x = x0 + 4; x < x1 - 1; x += 4) addCircle(ctx, x, y + 2.6, 0.6)
      ctx.fill()
    })
  },
  // A patch of sail-cloth with a stitched hem, lashed down with crossed ropes to a slate bar.
  storm(ctx, t, x0, x1, y) {
    trampolineBar(ctx, t, x0, x1, y)
    ctx.beginPath()
    eachCell(x0, x1, x => {
      ctx.moveTo(x - 5.5, y + PAD_DEPTH - 0.5)
      ctx.lineTo(x + 5.5, y + TILE - BAR_DEPTH)
      ctx.moveTo(x + 5.5, y + PAD_DEPTH - 0.5)
      ctx.lineTo(x - 5.5, y + TILE - BAR_DEPTH)
    })
    strokeOutlined(ctx, t.ink, t.spring, 1.1)
    trampolinePad(ctx, t, x0, x1, y, roundPad(ctx, x0, x1, y, 1.5), () => {
      ctx.strokeStyle = t.mark
      ctx.lineWidth = 0.6
      ctx.beginPath()
      for (let x = x0 + 2; x < x1 - 2; x += 3) {
        ctx.moveTo(x, y + 2.8)
        ctx.lineTo(x + 1.5, y + 2.8)
      }
      ctx.stroke()
      ctx.fillStyle = t.base
      ctx.beginPath()
      addCircle(ctx, x0 + 2.2, y + PAD_DEPTH / 2, 0.9)
      addCircle(ctx, x1 - 2.2, y + PAD_DEPTH / 2, 0.9)
      ctx.fill()
    })
  },
  // A plump cushion of royal jelly, buttoned and trimmed in gold, on gold springs.
  'royal-chamber'(ctx, t, x0, x1, y) {
    trampolineBar(ctx, t, x0, x1, y)
    ctx.beginPath()
    eachCell(x0, x1, x => addCoil(ctx, x, y + PAD_DEPTH, y + TILE - BAR_DEPTH, 3, 3))
    strokeOutlined(ctx, t.ink, t.spring, 1.3)
    trampolinePad(ctx, t, x0, x1, y, roundPad(ctx, x0, x1, y, PAD_DEPTH / 2), () => {
      ctx.fillStyle = t.mark
      ctx.fillRect(x0, y + PAD_DEPTH - 2.2, x1 - x0, 1.2)
      ctx.fillStyle = t.padDark
      ctx.beginPath()
      eachCell(x0, x1, x => addCircle(ctx, x, y + 2.4, 0.8))
      ctx.fill()
    })
  },
}

/** Every run of trampoline cells, in its world's look. A map without one paints nothing here. */
function paintTrampolines(ctx: CanvasRenderingContext2D, cells: Cells, id: WorldId, look: WorldLook): void {
  const paint = TRAMPOLINES[id] ?? TRAMPOLINES.meadow
  for (let row = 0; row < cells.length; row++) {
    let start = -1
    for (let col = 0; col <= ROUND_COLUMNS; col++) {
      const here = col < ROUND_COLUMNS && cells[row][col] === 'trampoline'
      if (here && start < 0) start = col
      if (!here && start >= 0) {
        paint(ctx, look.trampoline, start * TILE, col * TILE, row * TILE)
        start = -1
      }
    }
  }
}

// ── blocks ───────────────────────────────────────────────────────────────

function paintSolids(ctx: CanvasRenderingContext2D, cells: Cells, look: WorldLook, style: TerrainStyle, seed: number): void {
  const m = look.solid
  const r = style.round
  // The silhouette in ink, then the fill inset wherever a side meets the air;
  // neighbours run together, so only the outside edge keeps its outline.
  for (let pass = 0; pass < 2; pass++) {
    const inset = pass === 0 ? 0 : INK
    const corner = Math.max(0, r - inset)
    ctx.beginPath()
    for (let row = 0; row < cells.length; row++) {
      for (let col = 0; col < ROUND_COLUMNS; col++) {
        if (cells[row][col] !== 'solid') continue
        const top = !solidAt(cells, col, row - 1)
        const right = !solidAt(cells, col + 1, row)
        const bottom = !solidAt(cells, col, row + 1)
        const left = !solidAt(cells, col - 1, row)
        const x = col * TILE + (left ? inset : 0)
        const y = row * TILE + (top ? inset : 0)
        const w = TILE - (left ? inset : 0) - (right ? inset : 0)
        const h = TILE - (top ? inset : 0) - (bottom ? inset : 0)
        addBox(ctx, x, y, w, h, top && left ? corner : 0, top && right ? corner : 0, bottom && right ? corner : 0, bottom && left ? corner : 0)
      }
    }
    ctx.fillStyle = pass === 0 ? m.ink : m.fill
    ctx.fill()
  }
  // Inside the mass (the inset path is still current).
  ctx.save()
  ctx.clip()
  for (let row = 0; row < cells.length; row++) {
    for (let col = 0; col < ROUND_COLUMNS; col++) {
      if (cells[row][col] === 'solid') style.texture(ctx, m, cells, col, row, seed)
    }
  }
  for (let row = 0; row < cells.length; row++) {
    for (let col = 0; col < ROUND_COLUMNS; col++) {
      if (cells[row][col] !== 'solid') continue
      if (!solidAt(cells, col, row + 1)) {
        ctx.fillStyle = m.dark
        ctx.fillRect(col * TILE, row * TILE + TILE - INK - 2.4, TILE, 2.4)
      }
      if (!solidAt(cells, col, row - 1)) {
        ctx.fillStyle = m.light
        ctx.fillRect(col * TILE, row * TILE + INK, TILE, 1.8)
        style.cap(ctx, m, col, row, seed)
      }
    }
  }
  ctx.restore()
  // Concave corners: where two blocks meet around an empty diagonal, the
  // outline turns the corner instead of leaving a notch.
  ctx.fillStyle = m.ink
  ctx.beginPath()
  for (let row = 0; row < cells.length; row++) {
    for (let col = 0; col < ROUND_COLUMNS; col++) {
      if (cells[row][col] !== 'solid') continue
      for (let dy = -1; dy <= 1; dy += 2) {
        for (let dx = -1; dx <= 1; dx += 2) {
          if (solidAt(cells, col + dx, row) && solidAt(cells, col, row + dy) && !solidAt(cells, col + dx, row + dy)) {
            ctx.rect(col * TILE + (dx < 0 ? 0 : TILE - INK), row * TILE + (dy < 0 ? 0 : TILE - INK), INK, INK)
          }
        }
      }
    }
  }
  ctx.fill()
  for (let row = 0; row < cells.length; row++) {
    for (let col = 0; col < ROUND_COLUMNS; col++) {
      if (cells[row][col] === 'solid' && !solidAt(cells, col, row - 1)) style.crown(ctx, m, col, row, seed)
    }
  }
}

function paintLedges(ctx: CanvasRenderingContext2D, cells: Cells, look: WorldLook, style: TerrainStyle, seed: number): void {
  for (let row = 0; row < cells.length; row++) {
    let start = -1
    for (let col = 0; col <= ROUND_COLUMNS; col++) {
      const ledge = ledgeAt(cells, col, row)
      if (ledge && start < 0) start = col
      if (!ledge && start >= 0) {
        style.ledge(ctx, look.ledge, cells, start * TILE, col * TILE, row, seed, !solidAt(cells, start - 1, row), !solidAt(cells, col, row))
        start = -1
      }
    }
  }
}

/** The cells the scenery paints: a goal climb's wax gates are painted as
 *  air, since a gate is drawn apart and opens while the round plays. */
export function paintedCells(round: ParsedRound): Cells {
  const gates = round.climb?.gates ?? []
  if (!gates.length) return round.cells
  const cells = round.cells.map(row => [...row])
  for (const gate of gates) {
    if (cells[gate.row]?.[gate.col] !== undefined) cells[gate.row][gate.col] = 'air'
  }
  return cells
}

/** Paint a round's still scenery (sky, backdrop, blocks, ledges, trampolines)
 *  in world units, with the playfield's top-left at the context's origin. A
 *  tall round is drawn as its backdrop and its blocks apart instead. */
export function paintWorldScene(ctx: CanvasRenderingContext2D, round: ParsedRound): void {
  const id = round.definition.world
  const look = lookOfWorld(id)
  const style = STYLES[id] ?? MEADOW
  const seed = hashText(round.definition.id)
  ctx.save()
  ctx.lineJoin = 'round'
  paintSky(ctx, look)
  style.backdrop(ctx, look, seed)
  const cells = paintedCells(round)
  paintSolids(ctx, cells, look, style, seed)
  paintLedges(ctx, cells, look, style, seed)
  paintTrampolines(ctx, cells, id, look)
  ctx.restore()
}

/** Paint a round's sky and backdrop: one screen, which stays put on the
 *  screen while a tall round's blocks scroll past it. */
export function paintWorldBackdrop(ctx: CanvasRenderingContext2D, round: ParsedRound): void {
  const id = round.definition.world
  const look = lookOfWorld(id)
  const style = STYLES[id] ?? MEADOW
  ctx.save()
  ctx.lineJoin = 'round'
  paintSky(ctx, look)
  style.backdrop(ctx, look, hashText(round.definition.id))
  ctx.restore()
}

/** Paint a round's blocks, ledges and trampolines, every row, in world units,
 *  leaving the rest clear (a tall round's blocks go over its backdrop). */
export function paintWorldBlocks(ctx: CanvasRenderingContext2D, round: ParsedRound): void {
  const id = round.definition.world
  const look = lookOfWorld(id)
  const style = STYLES[id] ?? MEADOW
  const seed = hashText(round.definition.id)
  ctx.save()
  ctx.lineJoin = 'round'
  const cells = paintedCells(round)
  paintSolids(ctx, cells, look, style, seed)
  paintLedges(ctx, cells, look, style, seed)
  paintTrampolines(ctx, cells, id, look)
  ctx.restore()
}

// ── what moves in the scenery ────────────────────────────────────────────

/** The world's own small motion over its scenery: pollen motes, falling
 *  leaves, warm dust, ripples, sunbeams, fireflies, rain and lightning,
 *  gold glints. Steady per index and time, so nothing is allocated. */
export function drawWorldAmbience(ctx: CanvasRenderingContext2D, id: WorldId, time: number): void {
  const look = lookOfWorld(id)
  ctx.save()
  switch (id) {
    case 'meadow': {
      ctx.fillStyle = look.ambient
      ctx.globalAlpha = 0.75
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const x = ((noise(i, 1, 7) * WORLD_WIDTH + time * (5 + noise(i, 2, 7) * 6)) % (WORLD_WIDTH + 20)) - 10
        const y = 50 + noise(i, 3, 7) * 290 + Math.sin(time * 0.8 + i * 1.7) * 10
        addCircle(ctx, x, y, 1 + noise(i, 4, 7) * 0.8)
      }
      ctx.fill()
      break
    }
    case 'orchard': {
      for (let i = 0; i < 6; i++) {
        const fall = 13 + noise(i, 1, 8) * 8
        const y = ((time * fall + noise(i, 2, 8) * 470) % 470) - 30
        const x = noise(i, 3, 8) * WORLD_WIDTH + Math.sin(time * 1.1 + i * 2) * 16
        const tilt = Math.sin(time * 1.9 + i) * 1.1
        ctx.fillStyle = i & 1 ? look.ambient : '#86b84a'
        ctx.globalAlpha = 0.8
        ctx.beginPath()
        addEllipse(ctx, x, y, 3.4, 1.6, tilt)
        ctx.fill()
      }
      break
    }
    case 'honeycomb': {
      ctx.fillStyle = look.ambient
      ctx.globalAlpha = 0.5
      ctx.beginPath()
      for (let i = 0; i < 12; i++) {
        const y = WORLD_HEIGHT - ((time * (7 + noise(i, 1, 9) * 6) + noise(i, 2, 9) * 440) % 440)
        const x = noise(i, 3, 9) * WORLD_WIDTH + Math.sin(time * 0.7 + i) * 8
        addCircle(ctx, x, y, 0.9 + noise(i, 4, 9) * 0.6)
      }
      ctx.fill()
      break
    }
    case 'pond': {
      ctx.strokeStyle = look.ambient
      ctx.lineWidth = 1
      for (let i = 0; i < 6; i++) {
        const phase = (time / 3.2 + noise(i, 1, 10)) % 1
        const rx = 3 + phase * 18
        ctx.globalAlpha = (1 - phase) * 0.55
        ctx.beginPath()
        ctx.ellipse(noise(i, 2, 10) * WORLD_WIDTH, 366 + noise(i, 3, 10) * 42, rx, rx * 0.24, 0, 0, TAU)
        ctx.stroke()
      }
      break
    }
    case 'greenhouse': {
      ctx.fillStyle = look.ambient
      ctx.beginPath()
      for (let i = 0; i < 3; i++) {
        const x = ((time * 5 + i * 190) % 720) - 100
        ctx.moveTo(x, 0)
        ctx.lineTo(x + 46, 0)
        ctx.lineTo(x - 54, WORLD_HEIGHT)
        ctx.lineTo(x - 100, WORLD_HEIGHT)
        ctx.closePath()
      }
      ctx.globalAlpha = 0.07 + Math.sin(time * 0.6) * 0.025
      ctx.fill()
      break
    }
    case 'night-garden': {
      ctx.fillStyle = look.ambient
      for (let i = 0; i < 12; i++) {
        const blink = Math.sin(time * (1.2 + noise(i, 1, 11)) + i * 2.1)
        if (blink <= 0) continue
        const x = noise(i, 2, 11) * WORLD_WIDTH + Math.sin(time * 0.35 * (0.6 + noise(i, 3, 11)) + i) * 28
        const y = 60 + noise(i, 4, 11) * 290 + Math.cos(time * 0.3 * (0.6 + noise(i, 5, 11)) + i * 1.3) * 18
        ctx.globalAlpha = 0.16 * blink
        ctx.beginPath()
        addCircle(ctx, x, y, 4.6)
        ctx.fill()
        ctx.globalAlpha = 0.95 * blink
        ctx.beginPath()
        addCircle(ctx, x, y, 1.3)
        ctx.fill()
      }
      break
    }
    case 'storm': {
      ctx.strokeStyle = look.ambient
      ctx.globalAlpha = 0.42
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let i = 0; i < 70; i++) {
        const speed = 380 + noise(i, 1, 12) * 140
        const y = ((time * speed + noise(i, 2, 12) * 520) % 520) - 50
        const x = ((noise(i, 3, 12) * 620 - y * 0.28) % 560 + 560) % 560 - 20
        ctx.moveTo(x, y)
        ctx.lineTo(x - 3.2, y + 11)
      }
      ctx.stroke()
      const cycle = 7.3
      const phase = time % cycle
      const flash = phase < 0.08 ? 1 : phase > 0.16 && phase < 0.24 ? 0.6 : 0
      if (flash > 0) {
        const strike = Math.floor(time / cycle)
        let bx = 60 + noise(strike, 1, 13) * 390
        ctx.globalAlpha = flash
        ctx.strokeStyle = '#eef6ff'
        ctx.lineWidth = 2
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(bx, 30)
        for (let k = 1; k <= 6; k++) {
          bx += (noise(strike, k, 14) - 0.5) * 30
          ctx.lineTo(bx, 30 + k * 24)
        }
        ctx.stroke()
        ctx.globalAlpha = 0.18 * flash
        ctx.fillStyle = '#dceaff'
        ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
      }
      break
    }
    case 'royal-chamber': {
      ctx.fillStyle = look.ambient
      for (let i = 0; i < 12; i++) {
        const twinkle = Math.sin(time * 1.6 + i * 2.3)
        if (twinkle <= 0.1) continue
        ctx.globalAlpha = 0.85 * twinkle
        ctx.beginPath()
        addTwinkle(ctx, noise(i, 1, 15) * WORLD_WIDTH, 40 + noise(i, 2, 15) * 330 + Math.sin(time * 0.3 + i) * 6, 2.8 * twinkle)
        ctx.fill()
      }
      break
    }
  }
  ctx.restore()
}

// ── the round's weather ──────────────────────────────────────────────────

/** Leaves a gust lifts: a green one and a dry one, outlined. */
const GUST_LEAVES = ['#8cc84f', '#d9a441'] as const
const GUST_LEAF_INK = '#2c3a14'
/** A gust's streaks, and how long they take to come up and die down. */
const GUST_STREAK = '#ffffff'
const GUST_FADE = 0.3
/** A raindrop's water and its outline. */
const RAIN_WATER = '#cfe9ff'
const RAIN_INK = '#1d3550'

/** A small leaf at (x, y), turned by `angle`. */
function drawLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, color: string): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(-3.6, 0)
  ctx.quadraticCurveTo(0, -2.6, 3.6, 0)
  ctx.quadraticCurveTo(0, 2.6, -3.6, 0)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = 0.8
  ctx.strokeStyle = GUST_LEAF_INK
  ctx.stroke()
  ctx.restore()
}

/** A raindrop whose lowest point is (x, bottom): a round belly, its point trailing up. */
function addRaindrop(ctx: CanvasRenderingContext2D, x: number, bottom: number): void {
  const r = 2.4
  const middle = bottom - r
  ctx.moveTo(x, middle - 6.5)
  ctx.quadraticCurveTo(x + r, middle - 2.2, x + r, middle)
  ctx.arc(x, middle, r, 0, Math.PI)
  ctx.quadraticCurveTo(x - r, middle - 2.2, x, middle - 6.5)
  ctx.closePath()
}

/** Where a raindrop shows on the screen, or NaN when it is off the view. */
function dropOnView(y: number, viewTop: number): number {
  const onView = y - viewTop
  return Number.isFinite(onView) && onView > -4 && onView < WORLD_HEIGHT + 24 ? onView : Number.NaN
}

/** The round's wind and rain over the scene, in screen units (the playfield's
 *  top-left at the origin): while a gust warns, a few leaves stir and lean the
 *  way it will blow; while it blows, streaks and leaves race that way; and each
 *  of the game's raindrops where the game holds it (`viewTop` puts the round's
 *  units on the screen). Still air draws nothing. Steady per index and time. */
export function drawWorldWeather(ctx: CanvasRenderingContext2D, weather: WeatherState, viewTop: number, time: number): void {
  const gust = weather.gust
  const drops = weather.drops
  if (gust !== 'warn' && gust !== 'blow' && !drops.length) return
  const way = weather.direction === -1 ? -1 : 1
  const top = Number.isFinite(viewTop) ? viewTop : 0
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (gust === 'warn') {
    for (let i = 0; i < 5; i++) {
      const lift = Math.sin(time * 2.6 + i * 1.7)
      const x = 20 + noise(i, 1, 31) * (WORLD_WIDTH - 40) + way * (Math.sin(time * 1.3 + i) + 1) * 6
      const y = WORLD_HEIGHT - 40 - noise(i, 2, 31) * 150 - Math.max(0, lift) * 8
      drawLeaf(ctx, x, y, way * (0.4 + lift * 0.5), GUST_LEAVES[i & 1])
    }
  } else if (gust === 'blow') {
    const fade = Math.max(0, Math.min(1, weather.gustTime / GUST_FADE, (GUST_TIME - weather.gustTime) / GUST_FADE))
    const span = WORLD_WIDTH + 80
    ctx.globalAlpha = 0.55 * fade
    ctx.strokeStyle = GUST_STREAK
    ctx.lineWidth = 1.2
    ctx.beginPath()
    for (let i = 0; i < 14; i++) {
      const run = ((noise(i, 1, 32) * span + time * (300 + noise(i, 2, 32) * 120)) % span) - 40
      const x = way > 0 ? run : WORLD_WIDTH - run
      const y = 24 + noise(i, 3, 32) * (WORLD_HEIGHT - 48) + Math.sin(time * 3 + i) * 3
      const length = 18 + noise(i, 4, 32) * 18
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x - way * length * 0.5, y - 2.5, x - way * length, y + 1)
    }
    ctx.stroke()
    ctx.globalAlpha = fade
    for (let i = 0; i < 6; i++) {
      const run = ((noise(i, 5, 32) * span + time * (220 + noise(i, 6, 32) * 80)) % span) - 40
      const x = way > 0 ? run : WORLD_WIDTH - run
      const y = 40 + noise(i, 7, 32) * (WORLD_HEIGHT - 80) + Math.sin(time * 4 + i * 2) * 10
      drawLeaf(ctx, x, y, way * time * 7 + i, GUST_LEAVES[i & 1])
    }
    ctx.globalAlpha = 1
  }
  if (drops.length) {
    // A faint trail over each drop, then the drop.
    ctx.globalAlpha = 0.35
    ctx.strokeStyle = RAIN_WATER
    ctx.lineWidth = 1
    ctx.beginPath()
    for (const drop of drops) {
      const y = dropOnView(drop.y, top)
      if (Number.isNaN(y) || !Number.isFinite(drop.x)) continue
      ctx.moveTo(drop.x, y - 10)
      ctx.lineTo(drop.x, y - 20)
    }
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.beginPath()
    for (const drop of drops) {
      const y = dropOnView(drop.y, top)
      if (Number.isNaN(y) || !Number.isFinite(drop.x)) continue
      addRaindrop(ctx, drop.x, y)
    }
    ctx.fillStyle = RAIN_WATER
    ctx.fill()
    ctx.lineWidth = 0.9
    ctx.strokeStyle = RAIN_INK
    ctx.stroke()
  }
  ctx.restore()
}

// ── the cache ────────────────────────────────────────────────────────────

/** The largest side a canvas may have, in device pixels; past it browsers refuse to make one. */
export const MAX_BACKING = 8192

/** What a cached layer holds: a round's whole still scene (all a one-screen
 *  round needs), or, for a tall round, its sky and backdrop (one screen high,
 *  fixed to the screen) or its blocks (every row, which scroll with the view). */
export type SceneLayerPart = 'scene' | 'backdrop' | 'blocks'

/** Device pixels per world unit for a layer `height` world units high: the
 *  screen's own `scale`, lowered only as far as keeps both sides within
 *  MAX_BACKING (a tall round on a big screen). The renderer stretches such a
 *  layer back up as it copies it. */
export function sceneLayerScale(height: number, scale: number): number {
  return Math.min(scale, MAX_BACKING / WORLD_WIDTH, MAX_BACKING / Math.max(1, height))
}

/** Makes an empty canvas of the given device-pixel size (null when none can be made). */
type LayerCanvasFactory = (width: number, height: number) => HTMLCanvasElement | null

interface Layer {
  readonly canvas: HTMLCanvasElement
  definition: RoundDefinition | null
  id: string
  part: SceneLayerPart
  scale: number
  ratio: number
  used: number
}

/** Each round's still scenery, painted once at the screen's exact scale and
 *  kept, keyed by round id, part, scale and pixel ratio. It holds a few layers
 *  so a transition (two rounds at once, a tall one in two parts) never repaints. */
export class WorldLayerCache {
  readonly #make: LayerCanvasFactory
  readonly #capacity: number
  readonly #layers: Layer[] = []
  #clock = 0
  #paints = 0
  #unavailable = false

  constructor(make: LayerCanvasFactory, capacity = 3) {
    this.#make = make
    this.#capacity = Math.max(2, capacity)
  }

  /** How many times a layer has been painted. */
  get paints(): number { return this.#paints }

  /** The layer for this round at `scale` device pixels per world unit, painted
   *  now if it is missing or stale: by default its whole scene (as tall as the
   *  round), or one `part` of it. A layer that would pass MAX_BACKING is painted
   *  at sceneLayerScale instead. Null when no canvas can be made: the caller
   *  paints the scenery straight onto its own context instead. */
  layerFor(round: ParsedRound, scale: number, ratio: number, part: SceneLayerPart = 'scene'): HTMLCanvasElement | null {
    this.#clock++
    const definition = round.definition
    for (const layer of this.#layers) {
      if (layer.id === definition.id && layer.definition === definition && layer.part === part && layer.scale === scale && layer.ratio === ratio) {
        layer.used = this.#clock
        return layer.canvas
      }
    }
    if (this.#unavailable || !(scale > 0)) return null
    const tall = part === 'backdrop' ? WORLD_HEIGHT : round.cells.length * TILE
    const painted = sceneLayerScale(tall, scale)
    const width = Math.max(1, Math.min(MAX_BACKING, Math.ceil(WORLD_WIDTH * painted)))
    const height = Math.max(1, Math.min(MAX_BACKING, Math.ceil(tall * painted)))
    let layer: Layer | undefined
    if (this.#layers.length < this.#capacity) {
      const canvas = this.#make(width, height)
      if (!canvas || !canvas.getContext('2d')) {
        this.#unavailable = true
        return null
      }
      layer = { canvas, definition: null, id: '', part, scale: 0, ratio: 0, used: 0 }
      this.#layers.push(layer)
    } else {
      for (const candidate of this.#layers) if (!layer || candidate.used < layer.used) layer = candidate
    }
    if (!layer) return null
    // Setting the size clears the canvas and its state.
    layer.canvas.width = width
    layer.canvas.height = height
    const ctx = layer.canvas.getContext('2d')
    if (!ctx) return null
    ctx.setTransform(painted, 0, 0, painted, 0, 0)
    if (part === 'backdrop') paintWorldBackdrop(ctx, round)
    else if (part === 'blocks') paintWorldBlocks(ctx, round)
    else paintWorldScene(ctx, round)
    layer.definition = definition
    layer.id = definition.id
    layer.part = part
    layer.scale = scale
    layer.ratio = ratio
    layer.used = this.#clock
    this.#paints++
    return layer.canvas
  }

  /** Let the canvases go (their memory is freed when shrunk to nothing). */
  clear(): void {
    for (const layer of this.#layers) {
      layer.canvas.width = 0
      layer.canvas.height = 0
    }
    this.#layers.length = 0
  }
}
