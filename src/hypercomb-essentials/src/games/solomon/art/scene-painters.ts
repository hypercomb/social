// games/solomon/art/scene-painters.ts
//
// Our own painters for picture scenes, one per painter word, and the cache
// that keeps each painted picture by scene and size. Every picture is drawn
// here from nothing but code and a seed: a vista from the Spine at any light,
// the chart table in Lanternwick (its island drawn from the real island
// cells, so each pin marks the cell it names), the painting of the Saltmere
// light, and plain parchment for anything else. Ink-and-cel rules: flat
// colour, one shade wedge on the right, a highlight on the upper left, ink
// on near things only; gradients only for light and glow.

import type { SceneLight, ScenePainter } from '../places/scene-format.js'
import { islandTerrainAt, type IslandTerrain } from '../places/island.js'
import { ISLAND_DEF, WORLD_DOORS, WORLD_DUNGEONS, WORLD_PLOTS, theIsland } from '../places/rpg-overworld.js'
import { ISLAND_WAY_AREAS, ISLAND_WAY_DOORS } from '../places/island-ways.js'
import { canvasContext } from './island-paint.js'

type Ctx = CanvasRenderingContext2D
type Rgb = readonly [number, number, number]

/** Where the chart sits on the chart-room picture, in fractions of the picture. */
export const CHART_LEFT = 0.14
export const CHART_TOP = 0.28
export const CHART_WIDTH = 0.56
export const CHART_HEIGHT = 0.672
/** The chart-room picture's own aspect: the island's 256 × 192 cells fill the chart exactly. */
export const CHART_ASPECT = 1.6

/** Where an island cell (col, row) lies on the chart-room picture. */
export function chartPoint(col: number, row: number): readonly [number, number] {
  return [CHART_LEFT + (col / ISLAND_DEF.cols) * CHART_WIDTH, CHART_TOP + (row / ISLAND_DEF.rows) * CHART_HEIGHT]
}

export interface ChartPin {
  /** The island entrance the pin marks. */
  readonly id: string
  readonly col: number
  readonly row: number
  readonly look: 'red' | 'blue' | 'tower'
}

function pinAt(id: string, look: ChartPin['look']): ChartPin {
  const door = [...WORLD_DOORS, ...ISLAND_WAY_DOORS, ...WORLD_DUNGEONS, ...WORLD_PLOTS].find(place => place.id === id)
  if (door) return { id, col: door.x, row: door.y, look }
  const area = ISLAND_WAY_AREAS.find(place => place.id === id)!
  return { id, col: area.x, row: area.y, look }
}

/** The pins pushed into the chart, each at its own island position. */
export const CHART_PINS: readonly ChartPin[] = [
  pinAt('spine-stair', 'red'),
  pinAt('deer-track', 'red'),
  pinAt('wayfarer-cavern', 'blue'),
  pinAt('tidewater-plot', 'blue'),
  pinAt('solomons-kingdom-tower', 'tower'),
]

/** A painter's one flat colour, for a seed when there is no canvas. */
export const SCENE_FLAT_COLOR: Readonly<Record<ScenePainter, Rgb>> = {
  vista: [176, 120, 110], chart: [92, 62, 40], painting: [28, 40, 72], parchment: [226, 210, 172],
}

/** How many layers a painter draws: the vista paints three, for a little parallax. */
export function sceneLayers(word: ScenePainter): 1 | 3 { return word === 'vista' ? 3 : 1 }

// ── small tools ─────────────────────────────────────────────────────────

const hex = (value: string): Rgb => [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)]
const css = ([r, g, b]: Rgb): string => `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`
const mix = (a: string, b: string, t: number): string => {
  const x = hex(a), y = hex(b)
  return css([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t])
}
const fade = (value: string, alpha: number): string => {
  const [r, g, b] = hex(value)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/** A small seeded generator, so a seed always paints the same picture. */
function seeded(seed: number): () => number {
  let state = (seed >>> 0) || 1
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Smooth one-dimensional value noise on a seeded lattice, 0..1. */
function noiseLine(random: () => number): (x: number) => number {
  const lattice = Array.from({ length: 256 }, random)
  return x => {
    const i = Math.floor(x), f = x - i
    const a = lattice[((i % 256) + 256) % 256]!, b = lattice[(((i + 1) % 256) + 256) % 256]!
    const s = f * f * (3 - 2 * f)
    return a + (b - a) * s
  }
}
function layered(noise: (x: number) => number, x: number, octaves: number): number {
  let sum = 0, weight = 0, amplitude = 1, frequency = 1
  for (let i = 0; i < octaves; i++) { sum += noise(x * frequency + i * 17.3) * amplitude; weight += amplitude; amplitude *= 0.5; frequency *= 2 }
  return sum / weight
}

function polygon(ctx: Ctx, points: readonly (readonly [number, number])[]): void {
  ctx.beginPath()
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
}

/** A flat hexagon, point up, for watermarks, finials and the compass heart. */
function hexagon(ctx: Ctx, x: number, y: number, radius: number): void {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3
    const px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius
    if (i) ctx.lineTo(px, py)
    else ctx.moveTo(px, py)
  }
  ctx.closePath()
}

function glow(ctx: Ctx, x: number, y: number, radius: number, color: string, alpha: number): void {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, fade(color, alpha))
  light.addColorStop(1, fade(color, 0))
  ctx.fillStyle = light
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
}

/** Short soft dabs of paint, the way a brush lays a region down. */
function dabs(ctx: Ctx, random: () => number, count: number, area: readonly [number, number, number, number], tones: readonly string[], size: number): void {
  const [left, top, width, height] = area
  ctx.save()
  ctx.lineCap = 'round'
  for (let i = 0; i < count; i++) {
    const x = left + random() * width, y = top + random() * height
    const length = size * (0.6 + random() * 0.9)
    ctx.strokeStyle = fade(tones[i % tones.length]!, 0.35)
    ctx.lineWidth = size * (0.18 + random() * 0.2)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.bezierCurveTo(x + length * 0.3, y - size * 0.12, x + length * 0.7, y + size * 0.12, x + length, y + (random() - 0.5) * size * 0.2)
    ctx.stroke()
  }
  ctx.restore()
}

// ── the vista: the view from the Spine ─────────────────────────────────

interface VistaColors {
  readonly top: string; readonly middle: string; readonly low: string; readonly sun: string
  readonly ridge: string; readonly snow: string; readonly snowShade: string
  readonly valley: string; readonly field: string; readonly wood: string; readonly water: string
  readonly rock: string; readonly rockShade: string; readonly rockLight: string; readonly ink: string
  readonly stone: string; readonly window: string; readonly cloud: string
}

const VISTA: Readonly<Record<SceneLight, VistaColors>> = {
  dusk: {
    top: '#2b3a6b', middle: '#c9785a', low: '#f2c48a', sun: '#fff0c4',
    ridge: '#4a3f63', snow: '#f6e6dc', snowShade: '#b4a0c4',
    valley: '#5d6646', field: '#7b7a4c', wood: '#2c4436', water: '#e8b98c',
    rock: '#5b4a4c', rockShade: '#3b2f3e', rockLight: '#8a6f68', ink: '#1b1420',
    stone: '#d8c6b0', window: '#ffcf6a', cloud: '#f4d7c4',
  },
  day: {
    top: '#4a80c4', middle: '#8dbbe2', low: '#dcecf0', sun: '#fffbe8',
    ridge: '#67809f', snow: '#ffffff', snowShade: '#c6d4e6',
    valley: '#7b9652', field: '#a3a860', wood: '#3b663c', water: '#9cc6e6',
    rock: '#7a7266', rockShade: '#56524c', rockLight: '#a59c8c', ink: '#1e282c',
    stone: '#e6dcca', window: '#f2e3a8', cloud: '#ffffff',
  },
  dawn: {
    top: '#34406e', middle: '#d58f9a', low: '#f8d9aa', sun: '#fff4d8',
    ridge: '#5a5276', snow: '#fbebe6', snowShade: '#c0a9c8',
    valley: '#68704e', field: '#8a8456', wood: '#33503e', water: '#f0c4aa',
    rock: '#645454', rockShade: '#443848', rockLight: '#94786e', ink: '#1c1724',
    stone: '#e2cfbe', window: '#ffd27a', cloud: '#fbe2d6',
  },
  night: {
    top: '#070c22', middle: '#16224a', low: '#2e3c6a', sun: '#e8eefc',
    ridge: '#1d2444', snow: '#b8c2dc', snowShade: '#6a7694',
    valley: '#1d2a2c', field: '#26322e', wood: '#0f1c1c', water: '#3c4c7c',
    rock: '#272534', rockShade: '#17151f', rockLight: '#3f3c52', ink: '#04050b',
    stone: '#7f86a0', window: '#ffcf6a', cloud: '#56628a',
  },
}

/** One fbm ridge band, filled toward the haze: a shade wedge down the right
 *  flank of every peak, snow above a soft snow line, ink only when `inked`. */
function ridgeBand(
  ctx: Ctx, w: number, h: number, random: () => number, colors: VistaColors,
  base: number, height: number, haze: number, frequency: number, inked: boolean,
): void {
  const noise = noiseLine(random), snowNoise = noiseLine(random)
  const offset = random() * 100
  const steps = 48
  const points: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const n = layered(noise, offset + (i / steps) * frequency, 3)
    const ridged = 1 - Math.abs(2 * n - 1)
    points.push([(i / steps) * w, (base - height * (0.3 * n + 0.7 * ridged * ridged)) * h])
  }
  const body: [number, number][] = [...points, [w, h], [0, h]]
  const bottom = (base + height * 0.6) * h
  ctx.fillStyle = mix(colors.ridge, colors.low, haze)
  polygon(ctx, body)
  ctx.fill()
  ctx.save()
  polygon(ctx, body)
  ctx.clip()
  // Snow above a soft, wandering snow line.
  const snowLine = (base - height * 0.55) * h
  const snow: [number, number][] = [[w, 0], [0, 0]]
  for (let i = 0; i <= 24; i++) {
    const x = (i / 24) * w
    snow.push([x, snowLine + (layered(snowNoise, offset + i * 0.4, 2) - 0.5) * height * h * 0.5])
  }
  ctx.fillStyle = mix(colors.snow, colors.low, haze * 0.55)
  polygon(ctx, snow)
  ctx.fill()
  // The shade wedge: from each peak down its right flank to the foot.
  ctx.fillStyle = mix(colors.rockShade, colors.low, haze)
  ctx.globalAlpha = 0.62
  for (let i = 1; i < steps; i++) {
    const [px, py] = points[i]!
    if (!(py < points[i - 1]![1] && py <= points[i + 1]![1])) continue
    let j = i
    while (j < steps && points[j + 1]![1] >= points[j]![1]) j++
    const [vx] = points[j]!
    polygon(ctx, [...points.slice(i, j + 1), [vx, bottom], [px + (vx - px) * 0.3, bottom], [px, py]])
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.restore()
  if (inked) {
    ctx.strokeStyle = colors.ink
    ctx.lineWidth = Math.max(1, w / 500)
    ctx.lineJoin = 'round'
    ctx.beginPath()
    points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
  }
}

function vistaSky(ctx: Ctx, w: number, h: number, random: () => number, colors: VistaColors, light: SceneLight): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62)
  sky.addColorStop(0, colors.top)
  sky.addColorStop(0.55, colors.middle)
  sky.addColorStop(1, colors.low)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  if (light === 'night') {
    for (let i = 0; i < 140; i++) {
      const x = random() * w, y = random() * h * 0.45, size = random() < 0.1 ? 1.6 : 0.9
      ctx.fillStyle = fade('#ffffff', 0.35 + random() * 0.6)
      ctx.fillRect(x, y, size * w / 800, size * w / 800)
    }
  }
  // The low sun (the moon at night) with three halos.
  const sunX = w * 0.6, sunY = h * (light === 'day' ? 0.16 : 0.37), radius = Math.min(w, h) * 0.035
  glow(ctx, sunX, sunY, radius * 9, colors.sun, 0.18)
  glow(ctx, sunX, sunY, radius * 4.5, colors.sun, 0.28)
  glow(ctx, sunX, sunY, radius * 2, colors.sun, 0.5)
  ctx.fillStyle = colors.sun
  ctx.beginPath()
  ctx.arc(sunX, sunY, radius, 0, Math.PI * 2)
  ctx.fill()
  // Long thin clouds lit from below.
  for (let i = 0; i < 7; i++) {
    const x = random() * w, y = h * (0.12 + random() * 0.26), length = w * (0.1 + random() * 0.2)
    ctx.fillStyle = fade(colors.cloud, 0.16 + random() * 0.18)
    ctx.beginPath()
    ctx.ellipse(x, y, length / 2, h * (0.006 + random() * 0.008), 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** The far cliff on the left, its strata, and the warm cave mouth set in it. */
function vistaCliff(ctx: Ctx, w: number, h: number, random: () => number, colors: VistaColors): void {
  const face: [number, number][] = [
    [0, h * 0.34], [w * 0.06, h * 0.33], [w * 0.13, h * 0.36], [w * 0.19, h * 0.38], [w * 0.26, h * 0.41],
    [w * 0.3, h * 0.5], [w * 0.33, h * 0.6], [w * 0.31, h * 0.66], [0, h * 0.68],
  ]
  ctx.fillStyle = mix(colors.rock, colors.low, 0.28)
  polygon(ctx, face)
  ctx.fill()
  // The shade wedge on the right shoulder.
  ctx.fillStyle = mix(colors.rockShade, colors.low, 0.25)
  polygon(ctx, [[w * 0.26, h * 0.41], [w * 0.3, h * 0.5], [w * 0.33, h * 0.6], [w * 0.31, h * 0.66], [w * 0.27, h * 0.62], [w * 0.27, h * 0.48]])
  ctx.fill()
  // Strata: thin tilted bands across the face.
  ctx.save()
  polygon(ctx, face)
  ctx.clip()
  for (let i = 0; i < 9; i++) {
    const y = h * (0.37 + i * 0.033 + random() * 0.01)
    ctx.strokeStyle = fade(i % 2 ? '#000000' : '#ffffff', 0.08)
    ctx.lineWidth = h * 0.006
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(w * 0.1, y - h * 0.012, w * 0.2, y + h * 0.01, w * 0.34, y + h * 0.02)
    ctx.stroke()
  }
  ctx.restore()
  // Snow lying on the cliff top.
  ctx.fillStyle = mix(colors.snow, colors.low, 0.3)
  polygon(ctx, [[0, h * 0.34], [w * 0.06, h * 0.33], [w * 0.13, h * 0.36], [w * 0.17, h * 0.375], [w * 0.11, h * 0.372], [w * 0.05, h * 0.352], [0, h * 0.36]])
  ctx.fill()
  // The cave mouth, glowing from within.
  const cx = w * 0.22, cy = h * 0.5, rx = w * 0.032, ry = h * 0.058
  ctx.fillStyle = colors.ink
  ctx.beginPath()
  ctx.moveTo(cx - rx, cy + ry)
  ctx.lineTo(cx - rx, cy - ry * 0.2)
  ctx.quadraticCurveTo(cx - rx, cy - ry, cx, cy - ry)
  ctx.quadraticCurveTo(cx + rx, cy - ry, cx + rx, cy - ry * 0.2)
  ctx.lineTo(cx + rx, cy + ry)
  ctx.closePath()
  ctx.fill()
  glow(ctx, cx, cy + ry * 0.45, rx * 1.4, '#ffb35c', 0.75)
  glow(ctx, cx, cy + ry * 0.3, rx * 3.2, '#ffb35c', 0.16)
  ctx.strokeStyle = fade(colors.rockLight, 0.8)
  ctx.lineWidth = Math.max(1, w / 600)
  ctx.beginPath()
  ctx.moveTo(cx - rx * 1.15, cy + ry)
  ctx.quadraticCurveTo(cx - rx * 1.2, cy - ry * 1.15, cx + rx * 0.2, cy - ry * 1.12)
  ctx.stroke()
}

const ROOF_COLORS = ['#b0503c', '#4f6f9f', '#7b5a9e', '#b3743a'] as const

function vistaValley(ctx: Ctx, w: number, h: number, random: () => number, colors: VistaColors, light: SceneLight): void {
  // The valley floor, with field patches.
  ctx.fillStyle = colors.valley
  polygon(ctx, [[w * 0.25, h * 0.6], [w * 0.5, h * 0.565], [w * 0.8, h * 0.56], [w, h * 0.58], [w, h * 0.86], [0, h * 0.86], [0, h * 0.66]])
  ctx.fill()
  for (let i = 0; i < 22; i++) {
    const x = w * (0.3 + random() * 0.7), y = h * (0.58 + random() * 0.2)
    ctx.fillStyle = fade(i % 3 ? colors.field : colors.wood, 0.45)
    ctx.beginPath()
    ctx.ellipse(x, y, w * (0.02 + random() * 0.03), h * (0.006 + random() * 0.008), -0.05, 0, Math.PI * 2)
    ctx.fill()
  }
  // The hill the Tower stands on, beyond the valley.
  ctx.fillStyle = mix(colors.valley, colors.low, 0.25)
  ctx.beginPath()
  ctx.moveTo(w * 0.76, h * 0.57)
  ctx.quadraticCurveTo(w * 0.86, h * 0.52, w, h * 0.545)
  ctx.lineTo(w, h * 0.6)
  ctx.lineTo(w * 0.76, h * 0.6)
  ctx.closePath()
  ctx.fill()
  // The lake, with glints of the sky in it.
  const lakeX = w * 0.405, lakeY = h * 0.66
  ctx.fillStyle = colors.water
  ctx.beginPath()
  ctx.ellipse(lakeX, lakeY, w * 0.065, h * 0.022, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = fade(colors.rockShade, 0.35)
  ctx.beginPath()
  ctx.ellipse(lakeX + w * 0.02, lakeY + h * 0.004, w * 0.04, h * 0.014, 0, 0, Math.PI)
  ctx.fill()
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = fade(colors.sun, 0.5 + random() * 0.4)
    ctx.fillRect(lakeX + (random() - 0.5) * w * 0.09, lakeY + (random() - 0.5) * h * 0.025, w * (0.004 + random() * 0.006), Math.max(1, h * 0.002))
  }
  // The road, a pale thread from below the ledge up to the Tower's hill.
  ctx.strokeStyle = fade(colors.stone, 0.7)
  ctx.lineWidth = Math.max(1, w / 700)
  ctx.beginPath()
  ctx.moveTo(w * 0.29, h * 0.84)
  ctx.bezierCurveTo(w * 0.33, h * 0.72, w * 0.47, h * 0.75, w * 0.5, h * 0.69)
  ctx.bezierCurveTo(w * 0.55, h * 0.6, w * 0.74, h * 0.64, w * 0.85, h * 0.55)
  ctx.stroke()
  // Six roofs by the lake, each a little house with its door to the road.
  const houses: readonly [number, number][] = [[0.3, 0.635], [0.335, 0.62], [0.46, 0.625], [0.48, 0.7], [0.33, 0.7], [0.36, 0.73]]
  houses.forEach(([fx, fy], index) => {
    const x = w * fx, y = h * fy, size = w * 0.012
    ctx.fillStyle = colors.stone
    ctx.fillRect(x - size, y - size * 0.6, size * 2, size * 1.2)
    ctx.fillStyle = ROOF_COLORS[index % ROOF_COLORS.length]!
    polygon(ctx, [[x - size * 1.25, y - size * 0.55], [x, y - size * 1.5], [x + size * 1.25, y - size * 0.55]])
    ctx.fill()
    ctx.fillStyle = fade('#000000', 0.22)
    polygon(ctx, [[x, y - size * 1.5], [x + size * 1.25, y - size * 0.55], [x, y - size * 0.55]])
    ctx.fill()
    if (light !== 'day') {
      ctx.fillStyle = colors.window
      ctx.fillRect(x - size * 0.5, y - size * 0.2, size * 0.35, size * 0.35)
    }
  })
  // The wood below: a mass of firs, darker toward its heart.
  const wood: [number, number][] = [[0.51, 0.6], [0.6, 0.575], [0.77, 0.575], [0.815, 0.67], [0.73, 0.73], [0.56, 0.73]]
  ctx.fillStyle = mix(colors.wood, colors.valley, 0.25)
  polygon(ctx, wood.map(([x, y]) => [x * w, y * h]))
  ctx.fill()
  for (let i = 0; i < 150; i++) {
    const fx = 0.52 + random() * 0.28, fy = 0.58 + random() * 0.14
    if (fy > 0.58 + (fx - 0.52) * 0.4 + 0.12 || fy < 0.575 + Math.abs(fx - 0.66) * 0.12) continue
    const x = w * fx, y = h * fy, size = w * (0.006 + random() * 0.006)
    ctx.fillStyle = random() < 0.5 ? colors.wood : mix(colors.wood, colors.field, 0.25)
    polygon(ctx, [[x - size, y], [x, y - size * 2.4], [x + size, y]])
    ctx.fill()
    ctx.fillStyle = fade('#000000', 0.25)
    polygon(ctx, [[x, y - size * 2.4], [x + size, y], [x, y]])
    ctx.fill()
  }
}

/** The Tower, small and far, on its hill beyond the valley: a slender stone
 *  shaft with a lit lantern room and a hexagon finial. */
function vistaTower(ctx: Ctx, w: number, h: number, colors: VistaColors): void {
  const x = w * 0.87, base = h * 0.545, top = h * 0.418, half = w * 0.011, narrow = w * 0.008
  ctx.fillStyle = mix(colors.stone, colors.low, 0.2)
  polygon(ctx, [[x - half, base], [x - narrow, top], [x + narrow, top], [x + half, base]])
  ctx.fill()
  ctx.fillStyle = mix(colors.rockShade, colors.low, 0.3)
  polygon(ctx, [[x + half * 0.15, base], [x + narrow * 0.1, top], [x + narrow, top], [x + half, base]])
  ctx.fill()
  // Courses of stone.
  ctx.strokeStyle = fade('#000000', 0.18)
  ctx.lineWidth = Math.max(0.6, w / 1400)
  for (let i = 1; i < 6; i++) {
    const y = top + ((base - top) * i) / 6
    ctx.beginPath()
    ctx.moveTo(x - half, y)
    ctx.lineTo(x + half, y)
    ctx.stroke()
  }
  // The lantern room and its glow.
  glow(ctx, x, top - h * 0.012, w * 0.03, colors.window, 0.45)
  ctx.fillStyle = colors.window
  ctx.fillRect(x - narrow * 0.7, top - h * 0.02, narrow * 1.4, h * 0.016)
  ctx.fillStyle = mix(colors.stone, colors.low, 0.2)
  ctx.fillRect(x - narrow * 1.15, top - h * 0.024, narrow * 2.3, h * 0.005)
  ctx.fillRect(x - narrow * 1.15, top - h * 0.004, narrow * 2.3, h * 0.005)
  hexagon(ctx, x, top - h * 0.034, w * 0.0045)
  ctx.fill()
}

function vistaLedge(ctx: Ctx, w: number, h: number, random: () => number, colors: VistaColors): void {
  // Cloud pooling in the valley mouth below the ledge.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = fade(colors.cloud, 0.12 + random() * 0.12)
    ctx.beginPath()
    ctx.ellipse(w * (0.25 + random() * 0.4), h * (0.9 + random() * 0.08), w * (0.06 + random() * 0.08), h * (0.02 + random() * 0.02), 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const noise = noiseLine(random)
  const edge = (fx: number): number => {
    const rise = fx < 0.2 ? (0.2 - fx) * 0.5 : fx > 0.8 ? (fx - 0.8) * 0.4 : 0
    return h * (0.8 - rise + (layered(noise, fx * 9, 3) - 0.5) * 0.035)
  }
  const left: [number, number][] = [], right: [number, number][] = []
  for (let i = 0; i <= 30; i++) { const fx = (i / 30) * 0.355; left.push([w * fx, edge(fx)]) }
  for (let i = 0; i <= 30; i++) { const fx = 0.485 + (i / 30) * 0.515; right.push([w * fx, edge(fx)]) }
  const slabs: [number, number][][] = [
    [...left, [w * 0.365, h * 0.84], [w * 0.37, h], [0, h]],
    [[w * 0.47, h * 0.83], ...right, [w, h], [w * 0.5, h]],
  ]
  for (const slab of slabs) {
    ctx.fillStyle = colors.rock
    polygon(ctx, slab)
    ctx.fill()
    // Shade wedge: the right third of each slab, and highlight strokes on the upper left.
    const xs = slab.map(([x]) => x), minX = Math.min(...xs), maxX = Math.max(...xs)
    ctx.save()
    polygon(ctx, slab)
    ctx.clip()
    ctx.fillStyle = colors.rockShade
    polygon(ctx, [[minX + (maxX - minX) * 0.7, 0], [maxX, 0], [maxX, h], [minX + (maxX - minX) * 0.58, h]])
    ctx.fill()
    ctx.strokeStyle = fade(colors.rockLight, 0.7)
    ctx.lineWidth = Math.max(1, w / 450)
    for (let i = 0; i < 6; i++) {
      const sx = minX + (maxX - minX) * (0.05 + random() * 0.5), sy = h * (0.84 + random() * 0.12)
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(sx + w * (0.02 + random() * 0.03), sy - h * 0.01)
      ctx.stroke()
    }
    ctx.restore()
    ctx.strokeStyle = colors.ink
    ctx.lineWidth = Math.max(1.2, w / 380)
    ctx.lineJoin = 'round'
    polygon(ctx, slab)
    ctx.stroke()
  }
  // The goat path: a trodden strip stepping down between the slabs into cloud.
  const path: [number, number][] = [[0.355, 0.79], [0.455, 0.775], [0.49, 0.985], [0.37, 0.985]]
  ctx.fillStyle = mix(colors.stone, colors.rock, 0.45)
  polygon(ctx, path.map(([x, y]) => [x * w, y * h]))
  ctx.fill()
  ctx.strokeStyle = fade(colors.ink, 0.55)
  ctx.lineWidth = Math.max(1, w / 600)
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.5) / 7, y = h * (0.79 + t * 0.19), x1 = w * (0.36 + t * 0.012), x2 = w * (0.455 + t * 0.03)
    ctx.beginPath()
    ctx.moveTo(x1, y)
    ctx.lineTo(x2, y - h * 0.004)
    ctx.stroke()
  }
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = fade(colors.cloud, 0.35 - i * 0.05)
    ctx.beginPath()
    ctx.ellipse(w * (0.43 + (random() - 0.5) * 0.06), h * (0.97 - i * 0.012), w * 0.07, h * 0.018, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  pine(ctx, w * 0.085, h * 0.73, h * 0.2, colors, random)
  pine(ctx, w * 0.93, h * 0.76, h * 0.16, colors, random)
}

/** A wind-bent pine: a curved trunk and flattened tiers swept to the right. */
function pine(ctx: Ctx, x: number, y: number, height: number, colors: VistaColors, random: () => number): void {
  const lean = height * 0.28
  ctx.strokeStyle = colors.ink
  ctx.lineCap = 'round'
  ctx.lineWidth = height * 0.05
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(x - height * 0.05, y - height * 0.5, x + lean, y - height)
  ctx.stroke()
  for (let i = 0; i < 5; i++) {
    const t = 0.3 + i * 0.16, cx = x + lean * t * t - height * 0.03 * (1 - t), cy = y - height * t
    const reach = height * (0.42 - i * 0.06), thick = height * 0.075
    const tier: [number, number][] = [[cx - reach * 0.45, cy + thick * 0.3], [cx + reach * 0.15, cy - thick], [cx + reach, cy - thick * 0.2 + random() * thick * 0.2], [cx + reach * 0.85, cy + thick * 0.5]]
    ctx.fillStyle = colors.wood
    polygon(ctx, tier)
    ctx.fill()
    ctx.fillStyle = fade('#000000', 0.28)
    polygon(ctx, [[cx + reach * 0.25, cy], [cx + reach, cy - thick * 0.2], [cx + reach * 0.85, cy + thick * 0.5], [cx + reach * 0.1, cy + thick * 0.45]])
    ctx.fill()
    ctx.strokeStyle = fade(colors.field, 0.6)
    ctx.lineWidth = Math.max(1, height * 0.012)
    ctx.beginPath()
    ctx.moveTo(cx - reach * 0.4, cy + thick * 0.1)
    ctx.lineTo(cx + reach * 0.1, cy - thick * 0.8)
    ctx.stroke()
    ctx.strokeStyle = colors.ink
    ctx.lineWidth = Math.max(1, height * 0.014)
    polygon(ctx, tier)
    ctx.stroke()
  }
}

function paintVista(ctx: Ctx, seed: number, layer: number, w: number, h: number, light: SceneLight): void {
  const colors = VISTA[light]
  const random = seeded(seed * 31 + layer)
  if (layer === 0) {
    vistaSky(ctx, w, h, random, colors, light)
    ridgeBand(ctx, w, h, random, colors, 0.47, 0.2, 0.65, 3.2, false)
    ridgeBand(ctx, w, h, random, colors, 0.53, 0.16, 0.45, 4.4, false)
    return
  }
  if (layer === 1) {
    ridgeBand(ctx, w, h, random, colors, 0.6, 0.1, 0.25, 5.5, true)
    vistaValley(ctx, w, h, random, colors, light)
    vistaCliff(ctx, w, h, random, colors)
    vistaTower(ctx, w, h, colors)
    return
  }
  vistaLedge(ctx, w, h, random, colors)
}

// ── the chart: the map table in the chart house ────────────────────────

const PAPER = '#ecdcb4', PAPER_SHADE = '#c9b48a', CHART_INK = '#3b2a1a', OAK = '#5a3a22', GRAIN = '#3f2816'

const isSea = (terrain: IslandTerrain): boolean => terrain === 'deep' || terrain === 'water' || terrain === 'spring'

/** The whole island drawn as a chart into the box (left, top, width, height). */
function chartIsland(ctx: Ctx, left: number, top: number, width: number, height: number, random: () => number): void {
  const island = theIsland()
  const step = 2
  const cols = Math.ceil(island.cols / step), rows = Math.ceil(island.rows / step)
  const cellW = width / island.cols, cellH = height / island.rows
  const at = (col: number, row: number): IslandTerrain => islandTerrainAt(island, Math.min(island.cols - 1, col * step + 1), Math.min(island.rows - 1, row * step + 1))
  const sea = (col: number, row: number): boolean => col < 0 || row < 0 || col >= cols || row >= rows || isSea(at(col, row))
  // The sea: hatching across the whole chart; the land is laid over it.
  ctx.save()
  ctx.beginPath()
  ctx.rect(left, top, width, height)
  ctx.clip()
  ctx.strokeStyle = fade(CHART_INK, 0.2)
  ctx.lineWidth = Math.max(0.6, width / 900)
  for (let y = top + cellH; y < top + height; y += cellH * 2.6) {
    ctx.beginPath()
    ctx.moveTo(left, y)
    ctx.lineTo(left + width, y)
    ctx.stroke()
  }
  ctx.restore()
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const terrain = at(col, row)
    if (isSea(terrain)) continue
    ctx.fillStyle = terrain === 'snow' ? '#f4ead2' : terrain === 'rock' || terrain === 'hill' ? '#e2cfa2' : terrain === 'sand' ? '#efdcb0' : PAPER
    ctx.fillRect(left + col * step * cellW, top + row * step * cellH, step * cellW + 0.5, step * cellH + 0.5)
  }
  // The coast in ink, and a second faint line a little out to sea.
  ctx.fillStyle = CHART_INK
  const ink = Math.max(1, width / 520)
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    if (sea(col, row)) continue
    const x = left + col * step * cellW, y = top + row * step * cellH, cw = step * cellW, ch = step * cellH
    if (sea(col - 1, row)) ctx.fillRect(x - ink / 2, y, ink, ch)
    if (sea(col + 1, row)) ctx.fillRect(x + cw - ink / 2, y, ink, ch)
    if (sea(col, row - 1)) ctx.fillRect(x, y - ink / 2, cw, ink)
    if (sea(col, row + 1)) ctx.fillRect(x, y + ch - ink / 2, cw, ink)
  }
  // Glyphs placed by hash: trees on forest, chevrons on rock and snow, dots on roads.
  ctx.strokeStyle = CHART_INK
  ctx.lineWidth = Math.max(0.7, width / 800)
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const terrain = at(col, row)
    const x = left + (col + 0.5) * step * cellW, y = top + (row + 0.5) * step * cellH, size = step * cellW
    const roll = random()
    if (terrain === 'tree' && roll < 0.3) {
      ctx.beginPath()
      ctx.moveTo(x, y + size * 0.6)
      ctx.lineTo(x, y + size * 0.1)
      ctx.moveTo(x - size * 0.6, y + size * 0.2)
      ctx.lineTo(x, y - size * 0.9)
      ctx.lineTo(x + size * 0.6, y + size * 0.2)
      ctx.stroke()
    } else if ((terrain === 'rock' || terrain === 'snow') && roll < 0.22) {
      ctx.beginPath()
      ctx.moveTo(x - size * 0.9, y + size * 0.5)
      ctx.lineTo(x, y - size * 0.6)
      ctx.lineTo(x + size * 0.9, y + size * 0.5)
      ctx.stroke()
    } else if ((terrain === 'path' || terrain === 'bridge') && (col + row) % 2 === 0) {
      ctx.fillStyle = fade('#8a3b22', 0.85)
      ctx.fillRect(x - size * 0.25, y - size * 0.25, size * 0.5, size * 0.5)
    }
  }
  // Houses as small inked blocks with a roof stroke, then the town names.
  for (const house of island.houses) {
    const x = left + house.x * cellW, y = top + house.y * cellH
    ctx.fillStyle = fade(ROOF_COLORS[house.roof % ROOF_COLORS.length]!, 0.85)
    ctx.fillRect(x, y, Math.max(2, house.w * cellW), Math.max(2, house.h * cellH))
    ctx.strokeStyle = CHART_INK
    ctx.strokeRect(x, y, Math.max(2, house.w * cellW), Math.max(2, house.h * cellH))
  }
  ctx.fillStyle = CHART_INK
  ctx.font = `italic ${Math.round(height * 0.03)}px Georgia, serif`
  ctx.textAlign = 'center'
  for (const town of ISLAND_DEF.towns) ctx.fillText(town.name, left + town.x * cellW, top + (town.y - 7) * cellH)
  ctx.font = `${Math.round(height * 0.045)}px Georgia, serif`
  ctx.fillText('Hexmere', left + width * 0.78, top + height * 0.1)
}

function chartPin(ctx: Ctx, x: number, y: number, size: number, look: ChartPin['look']): void {
  if (look === 'tower') {
    ctx.fillStyle = '#b8913a'
    polygon(ctx, [[x - size * 0.45, y + size * 0.6], [x - size * 0.3, y - size * 1.1], [x + size * 0.3, y - size * 1.1], [x + size * 0.45, y + size * 0.6]])
    ctx.fill()
    ctx.strokeStyle = CHART_INK
    ctx.lineWidth = Math.max(1, size * 0.14)
    ctx.stroke()
    hexagon(ctx, x, y - size * 1.45, size * 0.32)
    ctx.fill()
    ctx.stroke()
    return
  }
  ctx.fillStyle = fade('#000000', 0.25)
  ctx.beginPath()
  ctx.ellipse(x + size * 0.5, y + size * 0.15, size * 0.55, size * 0.22, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#6e6a62'
  ctx.lineWidth = Math.max(1, size * 0.14)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x - size * 0.25, y - size * 1.1)
  ctx.stroke()
  ctx.fillStyle = look === 'red' ? '#b8322a' : '#2f5f9a'
  ctx.beginPath()
  ctx.arc(x - size * 0.3, y - size * 1.25, size * 0.45, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = CHART_INK
  ctx.stroke()
  ctx.fillStyle = fade('#ffffff', 0.7)
  ctx.beginPath()
  ctx.arc(x - size * 0.45, y - size * 1.4, size * 0.13, 0, Math.PI * 2)
  ctx.fill()
}

/** A brass compass rose: eight points and a hexagon heart. */
function compass(ctx: Ctx, x: number, y: number, radius: number): void {
  ctx.fillStyle = '#a07a2e'
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#7a5a20'
  ctx.beginPath()
  ctx.arc(x, y, radius, -Math.PI / 4, (Math.PI * 3) / 4)
  ctx.fill()
  ctx.fillStyle = '#efe2bd'
  ctx.beginPath()
  ctx.arc(x, y, radius * 0.82, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2, long = i % 2 === 0 ? radius * 0.78 : radius * 0.48
    const side = angle + Math.PI / 2, wing = radius * 0.11
    ctx.fillStyle = i % 2 === 0 ? CHART_INK : '#8a6a3a'
    polygon(ctx, [
      [x + Math.cos(angle) * long, y + Math.sin(angle) * long],
      [x + Math.cos(side) * wing, y + Math.sin(side) * wing],
      [x - Math.cos(side) * wing, y - Math.sin(side) * wing],
    ])
    ctx.fill()
  }
  ctx.fillStyle = '#b8913a'
  hexagon(ctx, x, y, radius * 0.16)
  ctx.fill()
  ctx.strokeStyle = CHART_INK
  ctx.lineWidth = Math.max(1, radius * 0.04)
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.stroke()
}

function paintChart(ctx: Ctx, seed: number, w: number, h: number): void {
  const random = seeded(seed)
  // The back wall: dark boards.
  ctx.fillStyle = '#2e1f17'
  ctx.fillRect(0, 0, w, h * 0.25)
  for (let i = 0; i < 14; i++) {
    const x = (i / 14) * w
    ctx.fillStyle = i % 2 ? '#33231a' : '#2a1c14'
    ctx.fillRect(x, 0, w / 14, h * 0.25)
    ctx.fillStyle = fade('#000000', 0.35)
    ctx.fillRect(x, 0, Math.max(1, w / 900), h * 0.25)
  }
  // The table: oak with grain, its front edge inked.
  ctx.fillStyle = OAK
  ctx.fillRect(0, h * 0.235, w, h)
  ctx.strokeStyle = GRAIN
  ctx.lineWidth = Math.max(1, w / 700)
  for (let i = 0; i < 26; i++) {
    const y = h * (0.26 + random() * 0.74)
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(w * 0.3, y + (random() - 0.5) * h * 0.03, w * 0.6, y + (random() - 0.5) * h * 0.03, w, y + (random() - 0.5) * h * 0.02)
    ctx.stroke()
  }
  ctx.fillStyle = '#7a5232'
  ctx.fillRect(0, h * 0.235, w, h * 0.012)
  ctx.fillStyle = CHART_INK
  ctx.fillRect(0, h * 0.247, w, Math.max(1, h / 300))
  // The framed picture on the wall: the painting, small.
  const frameLeft = w * 0.76, frameTop = h * 0.03, frameWidth = w * 0.16, frameHeight = h * 0.18
  ctx.fillStyle = fade('#000000', 0.4)
  ctx.fillRect(frameLeft + w * 0.006, frameTop + h * 0.01, frameWidth, frameHeight)
  ctx.save()
  ctx.translate(frameLeft, frameTop)
  paintPainting(ctx, 2209, frameWidth, frameHeight)
  ctx.restore()
  // The chart: torn parchment with a shade wedge on the right.
  const left = w * CHART_LEFT, top = h * CHART_TOP, width = w * CHART_WIDTH, height = h * CHART_HEIGHT
  const margin = Math.min(w, h) * 0.022
  const torn: [number, number][] = []
  const edge = (count: number, from: readonly [number, number], to: readonly [number, number], push: number): void => {
    for (let i = 0; i < count; i++) {
      const t = i / count
      const jitter = (random() - 0.5) * push
      const x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t
      torn.push(from[0] === to[0] ? [x + jitter, y] : [x, y + jitter])
    }
  }
  const box = [left - margin, top - margin, left + width + margin, Math.min(h * 0.995, top + height + margin)] as const
  edge(24, [box[0], box[1]], [box[2], box[1]], margin * 0.6)
  edge(18, [box[2], box[1]], [box[2], box[3]], margin * 0.6)
  edge(24, [box[2], box[3]], [box[0], box[3]], margin * 0.6)
  edge(18, [box[0], box[3]], [box[0], box[1]], margin * 0.6)
  ctx.fillStyle = fade('#000000', 0.35)
  ctx.save()
  ctx.translate(w * 0.006, h * 0.01)
  polygon(ctx, torn)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#d9c596'
  polygon(ctx, torn)
  ctx.fill()
  ctx.fillStyle = PAPER_SHADE
  ctx.save()
  polygon(ctx, torn)
  ctx.clip()
  polygon(ctx, [[box[2] - width * 0.12, box[1]], [box[2] + margin, box[1]], [box[2] + margin, box[3] + margin], [box[2] - width * 0.06, box[3] + margin]])
  ctx.fill()
  ctx.restore()
  chartIsland(ctx, left, top, width, height, random)
  ctx.strokeStyle = CHART_INK
  ctx.lineWidth = Math.max(1, w / 600)
  polygon(ctx, torn)
  ctx.stroke()
  ctx.strokeRect(left, top, width, height)
  // The pins, each on the cell it names.
  const pinSize = Math.min(w, h) * 0.022
  for (const pin of CHART_PINS) {
    const [fx, fy] = chartPoint(pin.col, pin.row)
    chartPin(ctx, fx * w, fy * h, pinSize, pin.look)
  }
  // The props: a compass rose, a candle stub, a lens.
  compass(ctx, w * 0.83, h * 0.58, Math.min(w, h) * 0.1)
  const candleX = w * 0.06, candleY = h * 0.42
  ctx.fillStyle = '#efe4cc'
  ctx.fillRect(candleX - w * 0.012, candleY - h * 0.08, w * 0.024, h * 0.08)
  ctx.fillStyle = '#c9b48a'
  ctx.fillRect(candleX + w * 0.003, candleY - h * 0.08, w * 0.009, h * 0.08)
  ctx.fillStyle = '#8a6a3a'
  ctx.beginPath()
  ctx.ellipse(candleX, candleY, w * 0.03, h * 0.016, 0, 0, Math.PI * 2)
  ctx.fill()
  glow(ctx, candleX, candleY - h * 0.105, w * 0.05, '#ffd58a', 0.6)
  ctx.fillStyle = '#ffe9a8'
  ctx.beginPath()
  ctx.ellipse(candleX, candleY - h * 0.1, w * 0.004, h * 0.02, 0, 0, Math.PI * 2)
  ctx.fill()
  const lensX = w * 0.8, lensY = h * 0.86, lensRadius = Math.min(w, h) * 0.06
  ctx.strokeStyle = '#4a3018'
  ctx.lineWidth = lensRadius * 0.28
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(lensX + lensRadius * 0.7, lensY + lensRadius * 0.7)
  ctx.lineTo(lensX + lensRadius * 1.9, lensY + lensRadius * 1.5)
  ctx.stroke()
  ctx.fillStyle = fade('#d8ecf0', 0.25)
  ctx.beginPath()
  ctx.arc(lensX, lensY, lensRadius, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#b8913a'
  ctx.lineWidth = lensRadius * 0.14
  ctx.stroke()
  ctx.strokeStyle = fade('#ffffff', 0.6)
  ctx.lineWidth = lensRadius * 0.08
  ctx.beginPath()
  ctx.arc(lensX, lensY, lensRadius * 0.7, Math.PI * 1.1, Math.PI * 1.45)
  ctx.stroke()
  // Candlelight from the upper left, and the room dark at the far corner.
  glow(ctx, w * 0.06, h * 0.2, Math.max(w, h) * 0.75, '#ffd696', 0.35)
  const dark = ctx.createRadialGradient(w * 0.2, h * 0.3, Math.max(w, h) * 0.45, w * 0.2, h * 0.3, Math.max(w, h) * 1.1)
  dark.addColorStop(0, 'rgba(8, 5, 4, 0)')
  dark.addColorStop(1, 'rgba(8, 5, 4, 0.55)')
  ctx.fillStyle = dark
  ctx.fillRect(0, 0, w, h)
}

// ── the painting: the Saltmere light at night ──────────────────────────

function paintPainting(ctx: Ctx, seed: number, w: number, h: number): void {
  const random = seeded(seed)
  const unit = Math.min(w, h)
  // The gilt frame, its bevel, and the canvas inside it.
  ctx.fillStyle = '#b8913a'
  ctx.fillRect(0, 0, w, h)
  const frame = unit * 0.06
  ctx.fillStyle = '#e2c46a'
  polygon(ctx, [[0, 0], [w, 0], [w - frame, frame], [frame, frame], [frame, h - frame], [0, h]])
  ctx.fill()
  ctx.fillStyle = '#7d5f22'
  polygon(ctx, [[w, 0], [w, h], [0, h], [frame, h - frame], [w - frame, h - frame], [w - frame, frame]])
  ctx.fill()
  ctx.strokeStyle = '#2a1c0a'
  ctx.lineWidth = Math.max(1, unit / 300)
  ctx.strokeRect(0, 0, w, h)
  ctx.strokeRect(frame, frame, w - frame * 2, h - frame * 2)
  ctx.save()
  ctx.beginPath()
  ctx.rect(frame, frame, w - frame * 2, h - frame * 2)
  ctx.clip()
  const horizon = h * 0.55
  // Night sky and sea.
  const sky = ctx.createLinearGradient(0, frame, 0, horizon)
  sky.addColorStop(0, '#0b1433')
  sky.addColorStop(1, '#2b4a6e')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, horizon)
  ctx.fillStyle = '#142540'
  ctx.fillRect(0, horizon, w, h - horizon)
  dabs(ctx, random, 90, [frame, frame, w - frame * 2, horizon - frame], ['#1b2a52', '#2c3f6a', '#3c5680'], unit * 0.05)
  dabs(ctx, random, 110, [frame, horizon, w - frame * 2, h - horizon], ['#0f1d36', '#1e3456', '#2a4670'], unit * 0.05)
  // The moon, its halo, thin cloud across it, and its path on the water.
  const moonX = w * 0.18, moonY = h * 0.15, moonRadius = unit * 0.045
  glow(ctx, moonX, moonY, moonRadius * 5, '#dfe8ff', 0.25)
  ctx.fillStyle = '#f3f0dc'
  ctx.beginPath()
  ctx.arc(moonX, moonY, moonRadius, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = fade('#c9c4a8', 0.6)
  ctx.beginPath()
  ctx.arc(moonX + moonRadius * 0.3, moonY + moonRadius * 0.2, moonRadius * 0.25, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = fade('#a7b6d6', 0.22)
    ctx.beginPath()
    ctx.ellipse(moonX + (random() - 0.3) * unit * 0.2, moonY + (random() - 0.4) * unit * 0.06, unit * 0.12, unit * 0.008, -0.06, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 26; i++) {
    const y = horizon + (h - horizon) * (i / 26) ** 1.4
    const spread = unit * (0.02 + (i / 26) * 0.12)
    ctx.fillStyle = fade('#f6efc8', 0.65 - i * 0.018)
    ctx.fillRect(moonX + (random() - 0.5) * spread, y, unit * (0.01 + random() * 0.025), Math.max(1, unit * 0.004))
  }
  // The shore on the right: dark rocks the light stands on.
  ctx.fillStyle = '#1b1c26'
  polygon(ctx, [[w * 0.5, horizon + h * 0.02], [w * 0.58, h * 0.6], [w * 0.62, h * 0.585], [w * 0.74, h * 0.59], [w * 0.82, h * 0.56], [w, h * 0.57], [w, h * 0.72], [w * 0.55, h * 0.71]])
  ctx.fill()
  dabs(ctx, random, 40, [w * 0.55, h * 0.58, w * 0.45, h * 0.12], ['#2a2b38', '#34303e', '#141520'], unit * 0.04)
  // The shore behind the harbour, and the quay along it.
  ctx.fillStyle = '#20232f'
  polygon(ctx, [[w * 0.2, h * 0.68], [w * 0.22, h * 0.585], [w * 0.31, h * 0.56], [w * 0.47, h * 0.565], [w * 0.56, h * 0.6], [w * 0.6, h * 0.68]])
  ctx.fill()
  dabs(ctx, random, 24, [w * 0.22, h * 0.57, w * 0.36, h * 0.1], ['#2a2e3c', '#1a1c28', '#303446'], unit * 0.035)
  // The harbour houses, one window lit.
  ctx.fillStyle = '#3a3440'
  ctx.fillRect(w * 0.24, h * 0.675, w * 0.36, h * 0.03)
  const houses: readonly [number, number, number, string][] = [[0.27, 0.6, 0.06, '#5a3a4a'], [0.335, 0.575, 0.07, '#4a4060'], [0.41, 0.61, 0.055, '#5a4a3a']]
  for (const [fx, fy, fw, roof] of houses) {
    const x = w * fx, y = h * fy, width = w * fw, height = h * 0.675 - y
    ctx.fillStyle = '#2f2a36'
    ctx.fillRect(x, y, width, height)
    ctx.fillStyle = roof
    polygon(ctx, [[x - width * 0.08, y], [x + width / 2, y - height * 0.45], [x + width * 1.08, y]])
    ctx.fill()
  }
  const windowX = w * 0.355, windowY = h * 0.615
  glow(ctx, windowX, windowY, unit * 0.06, '#ffcf6a', 0.5)
  ctx.fillStyle = '#ffcf6a'
  ctx.fillRect(windowX - unit * 0.012, windowY - unit * 0.014, unit * 0.024, unit * 0.028)
  ctx.fillStyle = fade('#ffcf6a', 0.4)
  ctx.fillRect(windowX - unit * 0.01, h * 0.71, unit * 0.02, h * 0.06)
  // The lighthouse: a tapered white shaft banded in red, inked, with its lamp
  // room lit and two soft beams.
  const x = w * 0.66, top = h * 0.3, base = h * 0.595, topHalf = w * 0.024, baseHalf = w * 0.038
  for (const [angle, reach] of [[-0.12, 0.7], [Math.PI + 0.1, 0.6]] as const) {
    const beam = ctx.createLinearGradient(x, h * 0.27, x + Math.cos(angle) * w * reach, h * 0.27 + Math.sin(angle) * w * reach * 0.1)
    beam.addColorStop(0, 'rgba(255, 224, 140, 0.35)')
    beam.addColorStop(1, 'rgba(255, 224, 140, 0)')
    ctx.fillStyle = beam
    polygon(ctx, [[x, h * 0.265], [x + Math.cos(angle) * w * reach, h * 0.2], [x + Math.cos(angle) * w * reach, h * 0.34]])
    ctx.fill()
  }
  const shaft: [number, number][] = [[x - baseHalf, base], [x - topHalf, top], [x + topHalf, top], [x + baseHalf, base]]
  ctx.fillStyle = '#e9e2d0'
  polygon(ctx, shaft)
  ctx.fill()
  ctx.save()
  polygon(ctx, shaft)
  ctx.clip()
  ctx.fillStyle = '#a8443a'
  for (let i = 0; i < 3; i++) ctx.fillRect(x - baseHalf, top + (base - top) * (0.18 + i * 0.3), baseHalf * 2, (base - top) * 0.13)
  ctx.fillStyle = fade('#0b1433', 0.4)
  polygon(ctx, [[x + topHalf * 0.2, top], [x + topHalf, top], [x + baseHalf, base], [x + baseHalf * 0.25, base]])
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#2a2a33'
  ctx.fillRect(x - topHalf * 1.4, top - h * 0.008, topHalf * 2.8, h * 0.012)
  glow(ctx, x, h * 0.27, unit * 0.09, '#ffcf6a', 0.55)
  ctx.fillStyle = '#ffcf6a'
  ctx.fillRect(x - topHalf * 0.8, h * 0.245, topHalf * 1.6, h * 0.05)
  ctx.fillStyle = '#2a2a33'
  polygon(ctx, [[x - topHalf * 1.1, h * 0.245], [x, h * 0.215], [x + topHalf * 1.1, h * 0.245]])
  ctx.fill()
  ctx.strokeStyle = '#0a0a12'
  ctx.lineWidth = Math.max(1, unit / 250)
  ctx.lineJoin = 'round'
  polygon(ctx, shaft)
  ctx.stroke()
  ctx.strokeRect(x - topHalf * 0.8, h * 0.245, topHalf * 1.6, h * 0.05)
  // The boat with its lantern, tied below the quay.
  const boatX = w * 0.22, boatY = h * 0.82
  ctx.fillStyle = '#3a2618'
  ctx.beginPath()
  ctx.moveTo(boatX - unit * 0.07, boatY - unit * 0.01)
  ctx.quadraticCurveTo(boatX, boatY + unit * 0.035, boatX + unit * 0.07, boatY - unit * 0.012)
  ctx.lineTo(boatX + unit * 0.06, boatY + unit * 0.012)
  ctx.quadraticCurveTo(boatX, boatY + unit * 0.03, boatX - unit * 0.06, boatY + unit * 0.01)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#0a0a12'
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(boatX - unit * 0.01, boatY)
  ctx.lineTo(boatX - unit * 0.01, boatY - unit * 0.09)
  ctx.stroke()
  glow(ctx, boatX + unit * 0.035, boatY - unit * 0.025, unit * 0.05, '#ffcf6a', 0.6)
  ctx.fillStyle = '#ffcf6a'
  ctx.fillRect(boatX + unit * 0.03, boatY - unit * 0.032, unit * 0.012, unit * 0.014)
  ctx.fillStyle = fade('#ffcf6a', 0.3)
  ctx.fillRect(boatX + unit * 0.028, boatY + unit * 0.03, unit * 0.016, unit * 0.04)
  // Canvas grain: a faint cross-hatch over everything.
  ctx.strokeStyle = fade('#ffffff', 0.035)
  ctx.lineWidth = Math.max(0.5, unit / 900)
  for (let i = -h; i < w; i += unit * 0.012) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i + h, h)
    ctx.moveTo(i + h, 0)
    ctx.lineTo(i, h)
    ctx.stroke()
  }
  ctx.restore()
}

// ── parchment: the fallback for anything else ──────────────────────────

function paintParchment(ctx: Ctx, seed: number, w: number, h: number, light: SceneLight): void {
  const random = seeded(seed)
  const unit = Math.min(w, h)
  ctx.fillStyle = '#e2d2ac'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = fade(i % 3 ? '#c9b07a' : '#f2e6c6', 0.18)
    ctx.beginPath()
    ctx.ellipse(random() * w, random() * h, unit * (0.06 + random() * 0.2), unit * (0.04 + random() * 0.12), random() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = fade('#b8a06a', 0.14)
  hexagon(ctx, w / 2, h / 2, unit * 0.3)
  ctx.fill()
  ctx.strokeStyle = fade('#8a6f3a', 0.25)
  ctx.lineWidth = unit * 0.012
  hexagon(ctx, w / 2, h / 2, unit * 0.3)
  ctx.stroke()
  hexagon(ctx, w / 2, h / 2, unit * 0.1)
  ctx.stroke()
  ctx.strokeStyle = CHART_INK
  ctx.lineWidth = Math.max(1, unit / 160)
  ctx.strokeRect(unit * 0.04, unit * 0.04, w - unit * 0.08, h - unit * 0.08)
  ctx.lineWidth = Math.max(1, unit / 400)
  ctx.strokeRect(unit * 0.06, unit * 0.06, w - unit * 0.12, h - unit * 0.12)
  const edge = ctx.createRadialGradient(w / 2, h / 2, unit * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75)
  edge.addColorStop(0, 'rgba(90, 60, 20, 0)')
  edge.addColorStop(1, 'rgba(90, 60, 20, 0.35)')
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, w, h)
  if (light === 'night') { ctx.fillStyle = 'rgba(10, 16, 40, 0.35)'; ctx.fillRect(0, 0, w, h) }
}

// ── the painters by word ───────────────────────────────────────────────

/** Paints one layer of a scene's picture (0 for one-layer painters). Layers
 *  above the first are drawn on a clear canvas. */
export function paintSceneLayer(
  ctx: Ctx | null, word: ScenePainter, seed: number, layer: number, width: number, height: number, light: SceneLight = 'day',
): void {
  if (!ctx || !(width > 0) || !(height > 0)) return
  ctx.save()
  try {
    if (word === 'vista') paintVista(ctx, seed, layer, width, height, light)
    else if (layer === 0 && word === 'chart') paintChart(ctx, seed, width, height)
    else if (layer === 0 && word === 'painting') paintPainting(ctx, seed, width, height)
    else if (layer === 0) paintParchment(ctx, seed, width, height, light)
  } finally {
    ctx.restore()
  }
}

/** Paints a scene's whole picture, every layer in order. */
export function paintScene(ctx: Ctx | null, word: ScenePainter, seed: number, width: number, height: number, light: SceneLight = 'day'): void {
  for (let layer = 0; layer < sceneLayers(word); layer++) paintSceneLayer(ctx, word, seed, layer, width, height, light)
}

// ── the picture cache ──────────────────────────────────────────────────

/** How many sizes of one scene's picture are kept. */
export const SCENE_SIZES_KEPT = 2

interface CachedPicture { readonly key: string; readonly layers: readonly HTMLCanvasElement[] }

/** Painted pictures, keyed by scene, picture and size. The last two sizes of
 *  each scene are kept; a vista's three layers count as one entry. */
export class ScenePictureCache {
  readonly #make: () => HTMLCanvasElement | null
  readonly #scenes = new Map<string, CachedPicture[]>()
  #painted = 0

  constructor(make: () => HTMLCanvasElement | null = () => (typeof document === 'undefined' ? null : document.createElement('canvas'))) {
    this.#make = make
  }

  /** How many pictures have been painted, for the specs. */
  get painted(): number { return this.#painted }

  /** The layers of a scene's picture at a size, painted only when that size is new. */
  layers(
    sceneId: string, picture: { readonly paint: ScenePainter; readonly seed: number }, light: SceneLight,
    cssWidth: number, cssHeight: number, dpr: number,
  ): readonly HTMLCanvasElement[] {
    const width = Math.max(1, Math.round(cssWidth * dpr)), height = Math.max(1, Math.round(cssHeight * dpr))
    const key = `${sceneId}:paint:${picture.paint}:${picture.seed}:${light}:${Math.round(cssWidth)}x${Math.round(cssHeight)}@${dpr}`
    const kept = this.#scenes.get(sceneId) ?? []
    const found = kept.find(entry => entry.key === key)
    if (found) {
      this.#scenes.set(sceneId, [...kept.filter(entry => entry !== found), found])
      return found.layers
    }
    const layers: HTMLCanvasElement[] = []
    for (let layer = 0; layer < sceneLayers(picture.paint); layer++) {
      const canvas = this.#make()
      if (!canvas) continue
      canvas.width = width
      canvas.height = height
      paintSceneLayer(canvasContext(canvas), picture.paint, picture.seed, layer, width, height, light)
      layers.push(canvas)
    }
    this.#painted++
    this.#scenes.set(sceneId, [...kept, { key, layers }].slice(-SCENE_SIZES_KEPT))
    return layers
  }

  /** Lets one scene's pictures go: each canvas is shrunk to nothing so its
   *  bitmap is freed at once, and the next call paints afresh. */
  forget(sceneId: string): void {
    for (const entry of this.#scenes.get(sceneId) ?? []) {
      for (const canvas of entry.layers) { canvas.width = 0; canvas.height = 0 }
    }
    this.#scenes.delete(sceneId)
  }

  /** Lets every picture go. */
  clear(): void { for (const sceneId of [...this.#scenes.keys()]) this.forget(sceneId) }
}
