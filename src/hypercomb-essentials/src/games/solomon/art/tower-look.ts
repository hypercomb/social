// games/solomon/art/tower-look.ts
//
// How the Tower's worlds look: each world's stone and what stands in its
// backdrop, the marks a room carries (sconces, root stones, crumbling stone,
// vents, glints, the vault's doors, the landing's plinths, stall, lectern and
// stair), and each world's danger drawn over the room: the water, the dark,
// the gusts, the creeping roots and the crumbling stone.
//
// The art never runs a rule. A danger's state is read loosely: when the
// running danger names a field below, the picture follows it; otherwise the
// picture follows the danger's own clock with the timings the game is built
// on, so a room always looks the way it plays.

import { TILE } from '../engine/constants.js'
import {
  CRUMBLE_OUTLINE_S, CRUMBLE_SHAKE_S, GUST_BLOW_S, GUST_CALM_S, GUST_WARN_S, LIGHT_TILES, ROOT_REGROW_S, ROOT_WARN_S,
  SCONCE_LIGHT_TILES, WATER_DRAIN_S, WATER_HOLD_S, WATER_LOW_S, WATER_RISE_S,
} from '../engine/danger-constants.js'
import type { RoomWorld, TowerState } from '../engine/types.js'
import { EMPTY, type Cell, type LevelDef, type WorldLook } from '../rooms/room-format.js'
import { C, glow, paintCel, paintHexSigil, rr, sol_hash, sol_hash2, sol_noise, sol_shade, themePal, tileHexPath, type RoomPalette } from './palette.js'

// ── the five worlds' stone ───────────────────────────────────

/** Each world's room palette. */
const TOWER_PALETTES: Readonly<Record<WorldLook, RoomPalette>> = {
  cellar: {
    bgTop: '#0b0705', bgMid: '#130c07', bgBot: '#2a1a0e',
    archNear: 'rgba(18,11,6,0.85)', archFar: 'rgba(30,19,10,0.7)', floorGlow: 'rgba(190,120,60,0.12)',
    rock: '#5a4030', rockLite: '#8c6646', rockDark: '#24170f', mortar: '#170e07', stoneLite: '#b58a5c',
    rim: 'rgba(240,190,130,0.36)', toothLite: 'rgba(150,110,75,0.45)',
  },
  kiln: {
    bgTop: '#0d0504', bgMid: '#170806', bgBot: '#3a120a',
    archNear: 'rgba(22,8,5,0.85)', archFar: 'rgba(40,14,8,0.7)', floorGlow: 'rgba(255,90,40,0.18)',
    rock: '#6b3a2a', rockLite: '#a35a3c', rockDark: '#2a120c', mortar: '#1a0907', stoneLite: '#d0845a',
    rim: 'rgba(255,170,110,0.42)', toothLite: 'rgba(180,100,70,0.45)',
  },
  tide: {
    bgTop: '#03090c', bgMid: '#061117', bgBot: '#0b2630',
    archNear: 'rgba(5,14,18,0.85)', archFar: 'rgba(8,24,30,0.7)', floorGlow: 'rgba(80,200,220,0.12)',
    rock: '#2f4f58', rockLite: '#56818a', rockDark: '#0f1e23', mortar: '#08131a', stoneLite: '#8fbcc0',
    rim: 'rgba(190,245,255,0.36)', toothLite: 'rgba(100,150,160,0.45)',
  },
  loft: {
    bgTop: '#070604', bgMid: '#0e0b07', bgBot: '#1d170e',
    archNear: 'rgba(12,10,6,0.88)', archFar: 'rgba(22,18,11,0.72)', floorGlow: 'rgba(220,170,80,0.10)',
    rock: '#4a3d2c', rockLite: '#7a6646', rockDark: '#1c160e', mortar: '#120e08', stoneLite: '#a8916a',
    rim: 'rgba(255,215,150,0.34)', toothLite: 'rgba(140,115,80,0.45)',
  },
  crown: {
    bgTop: '#060818', bgMid: '#0c1030', bgBot: '#1f2550',
    archNear: 'rgba(10,12,34,0.8)', archFar: 'rgba(18,22,52,0.65)', floorGlow: 'rgba(255,210,120,0.14)',
    rock: '#5d6178', rockLite: '#9a9fb8', rockDark: '#23253a', mortar: '#14162a', stoneLite: '#d3d6e6',
    rim: 'rgba(255,240,200,0.42)', toothLite: 'rgba(170,175,205,0.45)',
  },
}

/** Each world's own accent colours: what its backdrop, marks and danger use. */
export const TOWER_ACCENTS: Readonly<Record<WorldLook, Readonly<Record<string, string>>>> = {
  cellar: { root: '#7a3b2a', rootlet: '#a65a3a', moss: '#6f8f3a', light: '#ffb878' },
  kiln: { glaze: '#3f9c8f', coal: '#ff7a2a', soot: '#3a2420', crack: '#2a120c', light: '#ff9a5a' },
  tide: { water: 'rgba(60,150,190,0.45)', surface: '#bfefff', shell: '#f0d9c8', light: '#9fe8ff' },
  loft: { brass: '#d9a441', gear: '#8a6a2a', dark: 'rgba(4,3,8,0.92)', light: '#ffd58a' },
  crown: { lantern: '#ffd36b', wind: 'rgba(220,235,255,0.35)', light: '#ffe6a8' },
}

/** Whether a word is one of the five worlds. */
export function isWorldLook(look: unknown): look is WorldLook {
  return typeof look === 'string' && Object.prototype.hasOwnProperty.call(TOWER_PALETTES, look)
}

/** A world's stone. An unknown word wears the default stone. */
export function towerPalette(look: WorldLook): RoomPalette {
  return isWorldLook(look) ? TOWER_PALETTES[look] : themePal(undefined)
}

/** The look a level is baked in: its Tower world when it has one, else its theme. */
export function levelLookWord(level: LevelDef): string {
  const look = level.tower?.look
  return isWorldLook(look) ? `tower:${look}` : level.theme ?? 'sandstone'
}

/** The palette for a word from `levelLookWord`. */
export function lookPalette(word: string): RoomPalette {
  return word.startsWith('tower:') ? towerPalette(word.slice(6) as WorldLook) : themePal(word)
}

/** The fields a running danger may carry for the picture; every one is
 *  optional, and a missing one falls back to the danger's own clock. */
export interface DangerPaintState {
  /** The water's top row, fractional; water fills it and every row below. */
  readonly surface?: number
  /** The gust: -1 left, 1 right, 0 calm; `warn` while it gathers. */
  readonly gust?: number
  readonly warn?: boolean
  /** Lit sconces, as cells or `col,row` keys. */
  readonly lit?: readonly Cell[] | ReadonlySet<string>
  /** Root stubs: where a root stone was lifted, and seconds since. */
  readonly stubs?: readonly { readonly cell: Cell; readonly t: number }[]
  /** Burnt stubs that will not grow back. */
  readonly burnt?: readonly Cell[] | ReadonlySet<string>
  /** Crumbling stones: `held` once a body landed, `t` seconds into the hold;
   *  `gone` the seconds left before a fallen stone forms again. */
  readonly crumbling?: readonly { readonly cell: Cell; readonly held?: boolean; readonly t: number; readonly gone?: number }[]
}

/** What the marks and the danger's clock read from a room: a running room,
 *  or a level laid out in the designer with no danger running. */
export interface TowerPaintWorld {
  readonly level: LevelDef
  readonly cols: number
  readonly rows: number
  readonly grid: ArrayLike<number>
  readonly tower?: Pick<TowerState, 'danger' | 'vaultOpen'> | null
  readonly rules?: { readonly tidePinned?: boolean }
}

const cellKey = (c: Cell): string => `${c.col},${c.row}`

function hasCell(set: readonly Cell[] | ReadonlySet<string> | undefined, cell: Cell): boolean {
  if (!set) return false
  if (Array.isArray(set)) return set.some(c => c.col === cell.col && c.row === cell.row)
  return (set as ReadonlySet<string>).has(cellKey(cell))
}

function dangerState(world: TowerPaintWorld): (DangerPaintState & { readonly t: number; readonly word: string }) | null {
  const danger = world.tower?.danger as unknown as (DangerPaintState & { t?: number; word?: string }) | null | undefined
  if (!danger || typeof danger.word !== 'string') return null
  return { ...danger, t: Number.isFinite(danger.t) ? danger.t as number : 0, word: danger.word }
}

/** The water's top row at this moment, fractional; null when the room has no water. */
export function waterSurface(world: TowerPaintWorld): number | null {
  const level = world.level.tower
  const danger = dangerState(world)
  if (!level || !danger || danger.word !== 'water') return null
  if (typeof danger.surface === 'number' && Number.isFinite(danger.surface)) return danger.surface
  const start = level.water?.start ?? world.rows - 2
  const top = level.water?.top ?? start
  if (world.rules?.tidePinned) return top
  const n = Math.max(0, start - top)
  if (n === 0) return top
  const cycle = n * WATER_RISE_S + WATER_HOLD_S + n * WATER_DRAIN_S + WATER_LOW_S
  let p = ((danger.t % cycle) + cycle) % cycle
  if (p < n * WATER_RISE_S) return start - p / WATER_RISE_S
  p -= n * WATER_RISE_S
  if (p < WATER_HOLD_S) return top
  p -= WATER_HOLD_S
  if (p < n * WATER_DRAIN_S) return top + p / WATER_DRAIN_S
  return start
}

/** The draught right now: its direction (0 while calm) and whether it is still gathering. */
export function gustNow(world: TowerPaintWorld): { dir: number; warn: boolean; k: number } {
  const danger = dangerState(world)
  if (!danger || danger.word !== 'draught') return { dir: 0, warn: false, k: 0 }
  const period = GUST_CALM_S + GUST_WARN_S + GUST_BLOW_S
  const turn = Math.floor(danger.t / period)
  const mode = world.level.tower?.gust ?? 'r'
  const way = mode === 'l' ? -1 : mode === 'r' ? 1 : (turn % 2 === 0 ? 1 : -1)
  if (typeof danger.gust === 'number') {
    const dir = Math.sign(danger.gust)
    return { dir: dir || (danger.warn ? way : 0), warn: !!danger.warn, k: dir || danger.warn ? 1 : 0 }
  }
  const p = ((danger.t % period) + period) % period
  if (p < GUST_CALM_S) return { dir: 0, warn: false, k: 0 }
  if (p < GUST_CALM_S + GUST_WARN_S) return { dir: way, warn: true, k: (p - GUST_CALM_S) / GUST_WARN_S }
  const g = (p - GUST_CALM_S - GUST_WARN_S) / GUST_BLOW_S
  return { dir: way, warn: false, k: Math.min(1, Math.min(g * 4, (1 - g) * 4)) }
}

// ── the backdrop: what stands behind each world's rooms ─────

/** Paints a world's backdrop pieces into its baked backdrop: root sacks and
 *  barrels, shelves of glazed pots, shell mosaics, the loft's beams, the
 *  crown's night sky and the great dark lantern. */
export function paintTowerBackdrop(x: CanvasRenderingContext2D, w: number, h: number, look: WorldLook): void {
  const rnd = sol_noise(0x70e4 + look.length * 131)
  x.save()
  if (look === 'cellar') {
    for (let i = 0; i < 5; i++) {
      const bx = (i + 0.3 + rnd() * 0.4) * (w / 5), by = h * (0.62 + rnd() * 0.08)
      if (i % 2 === 0) barrel(x, bx, by, 15 + rnd() * 4)
      else sack(x, bx, by, 13 + rnd() * 3)
    }
    // hanging root curtains from the ceiling
    x.strokeStyle = 'rgba(122,59,42,0.32)'
    x.lineCap = 'round'
    for (let i = 0; i < 14; i++) {
      const rx = rnd() * w, length = h * (0.12 + rnd() * 0.22)
      x.lineWidth = 1 + rnd() * 1.6
      x.beginPath(); x.moveTo(rx, 0)
      x.bezierCurveTo(rx + (rnd() - 0.5) * 18, length * 0.4, rx + (rnd() - 0.5) * 18, length * 0.7, rx + (rnd() - 0.5) * 10, length)
      x.stroke()
    }
  } else if (look === 'kiln') {
    for (const shelfY of [h * 0.34, h * 0.58]) {
      x.fillStyle = 'rgba(40,14,8,0.75)'
      x.fillRect(0, shelfY, w, 3)
      for (let px = 10 + rnd() * 20; px < w - 10; px += 22 + rnd() * 26) {
        const ph = 8 + rnd() * 9, pw = 6 + rnd() * 5
        const glaze = rnd() < 0.5 ? '#3f9c8f' : rnd() < 0.5 ? '#b5613a' : '#8a4a2c'
        x.globalAlpha = 0.42
        pot(x, px, shelfY, pw, ph, glaze)
        x.globalAlpha = 1
      }
    }
    // a warm glow from the firing chambers below
    const g = x.createLinearGradient(0, h * 0.8, 0, h)
    g.addColorStop(0, 'rgba(255,90,40,0)'); g.addColorStop(1, 'rgba(255,110,40,0.16)')
    x.fillStyle = g; x.fillRect(0, h * 0.8, w, h * 0.2)
  } else if (look === 'tide') {
    // shell mosaics set into the far wall: rosettes of little shells
    for (let i = 0; i < 4; i++) {
      const mx = (i + 0.5) * (w / 4) + (rnd() - 0.5) * 20, my = h * (0.3 + rnd() * 0.18)
      for (let ring = 0; ring < 2; ring++) {
        const n = ring === 0 ? 6 : 12, r = 9 + ring * 9
        for (let k = 0; k < n; k++) {
          const a = k * Math.PI * 2 / n + ring * 0.26
          x.fillStyle = `rgba(240,217,200,${0.16 - ring * 0.04})`
          x.beginPath(); x.ellipse(mx + Math.cos(a) * r, my + Math.sin(a) * r, 3.2, 2, a, 0, Math.PI * 2); x.fill()
        }
      }
      x.fillStyle = 'rgba(191,239,255,0.12)'
      x.beginPath(); tileHexPath(x, mx, my, 5); x.fill()
    }
    // a drowned tide line along the backdrop
    x.fillStyle = 'rgba(60,150,190,0.08)'
    x.fillRect(0, h * 0.7, w, h * 0.3)
  } else if (look === 'loft') {
    // timber beams and the plank floor's far edge
    x.fillStyle = 'rgba(60,44,24,0.55)'
    for (let bx = 30; bx < w; bx += 120) x.fillRect(bx, 0, 10, h)
    x.fillRect(0, h * 0.18, w, 7)
    x.strokeStyle = 'rgba(30,22,12,0.5)'; x.lineWidth = 1
    for (let i = 0; i < 6; i += 3) { x.beginPath(); x.moveTo(0, h * 0.18 + 2 + i); x.lineTo(w, h * 0.18 + 2 + i); x.stroke() }
  } else if (look === 'crown') {
    // stars over the parapet
    for (let i = 0; i < 70; i++) {
      x.globalAlpha = 0.25 + rnd() * 0.6
      x.fillStyle = rnd() < 0.2 ? '#ffe6a8' : '#e6ecff'
      const s = rnd() < 0.15 ? 1.6 : 1
      x.fillRect(rnd() * w, rnd() * h * 0.55, s, s)
    }
    x.globalAlpha = 1
    // the great lantern's dark frame
    const lx = w / 2, ly = h * 0.36, lw = Math.min(110, w * 0.22)
    x.strokeStyle = 'rgba(30,34,64,0.85)'
    x.fillStyle = 'rgba(14,16,40,0.7)'
    x.lineWidth = 4
    x.beginPath(); tileHexPath(x, lx, ly, lw / 2); x.fill(); x.stroke()
    x.lineWidth = 2
    x.beginPath()
    for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * Math.PI / 3; x.moveTo(lx + Math.cos(a) * lw / 2, ly + Math.sin(a) * lw / 2); x.lineTo(lx - Math.cos(a) * lw / 2, ly - Math.sin(a) * lw / 2) }
    x.stroke()
    x.fillStyle = 'rgba(30,34,64,0.85)'
    x.fillRect(lx - lw * 0.3, ly + lw * 0.44, lw * 0.6, 6)
    x.beginPath(); x.moveTo(lx - lw * 0.2, ly - lw * 0.5); x.lineTo(lx, ly - lw * 0.75); x.lineTo(lx + lw * 0.2, ly - lw * 0.5); x.closePath(); x.fill()
  }
  x.restore()
}

function barrel(x: CanvasRenderingContext2D, cx: number, by: number, s: number): void {
  x.fillStyle = 'rgba(70,42,22,0.55)'
  x.beginPath(); x.ellipse(cx, by - s * 0.65, s * 0.55, s * 0.7, 0, 0, Math.PI * 2); x.fill()
  x.strokeStyle = 'rgba(30,20,12,0.55)'; x.lineWidth = 1.4
  for (const f of [0.35, 0.95]) { x.beginPath(); x.moveTo(cx - s * 0.52, by - s * f); x.lineTo(cx + s * 0.52, by - s * f); x.stroke() }
}

function sack(x: CanvasRenderingContext2D, cx: number, by: number, s: number): void {
  x.fillStyle = 'rgba(110,84,52,0.45)'
  x.beginPath()
  x.moveTo(cx - s * 0.6, by); x.quadraticCurveTo(cx - s * 0.8, by - s, cx - s * 0.2, by - s * 1.1)
  x.lineTo(cx, by - s * 1.35); x.lineTo(cx + s * 0.2, by - s * 1.1)
  x.quadraticCurveTo(cx + s * 0.8, by - s, cx + s * 0.6, by); x.closePath(); x.fill()
}

function pot(x: CanvasRenderingContext2D, cx: number, by: number, w: number, h: number, glaze: string): void {
  x.fillStyle = glaze
  x.beginPath()
  x.moveTo(cx - w * 0.35, by); x.quadraticCurveTo(cx - w, by - h * 0.5, cx - w * 0.35, by - h)
  x.lineTo(cx + w * 0.35, by - h); x.quadraticCurveTo(cx + w, by - h * 0.5, cx + w * 0.35, by); x.closePath(); x.fill()
  x.fillStyle = 'rgba(255,255,255,0.18)'
  x.fillRect(cx - w * 0.45, by - h * 0.7, 1.2, h * 0.35)
}

/** What moves behind each world every frame: the loft's slow gears, the
 *  crown's drifting clouds, the kiln's heat shimmer, light on the tide and
 *  soil sifting down in the cellars. */
export function drawTowerAmbience(ctx: CanvasRenderingContext2D, look: WorldLook, w: number, h: number, time: number, pulse: number): void {
  ctx.save()
  if (look === 'loft') {
    for (const [gx, gy, r, dir] of [[w * 0.18, h * 0.42, 34, 1], [w * 0.18 + 52, h * 0.42 + 26, 22, -1], [w * 0.8, h * 0.3, 40, -1]] as const) {
      // one tooth every second, with a small settle at each tick
      const teeth = Math.round(r / 3.4)
      const step = Math.floor(time) + Math.min(1, (time % 1) * 6)
      gear(ctx, gx, gy, r, teeth, dir * step * Math.PI * 2 / teeth)
    }
  } else if (look === 'crown') {
    ctx.fillStyle = 'rgba(160,170,220,0.06)'
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 211 + time * (6 + i * 2)) % (w + 220)) - 110, cy = h * (0.12 + i * 0.07)
      ctx.beginPath()
      ctx.ellipse(cx, cy, 70, 9, 0, 0, Math.PI * 2)
      ctx.ellipse(cx + 34, cy - 6, 40, 8, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (look === 'kiln') {
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = 'rgba(255,140,70,0.05)'
    ctx.lineWidth = 2
    for (let row = 0; row < 6; row++) {
      const y = h - 6 - row * 9
      ctx.beginPath()
      for (let px = 0; px <= w; px += 16) ctx.lineTo(px, y + Math.sin(px * 0.05 + time * 3 + row) * 2)
      ctx.stroke()
    }
  } else if (look === 'tide') {
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 9; i++) {
      const cx = (i * 61 + Math.sin(time * 0.5 + i) * 20 + w) % w, cy = h * 0.25 + (i * 37) % (h * 0.5)
      ctx.globalAlpha = (0.04 + 0.03 * Math.sin(time * 1.3 + i * 2)) * pulse
      ctx.fillStyle = '#9fe8ff'
      ctx.beginPath(); ctx.ellipse(cx, cy, 22, 4, Math.sin(time * 0.3 + i) * 0.4, 0, Math.PI * 2); ctx.fill()
    }
  } else if (look === 'cellar') {
    ctx.fillStyle = 'rgba(190,150,100,0.35)'
    for (let i = 0; i < 12; i++) {
      const sx = (i * 89.7) % w, fall = ((time * (14 + i % 5) + i * 53) % (h * 0.9))
      ctx.globalAlpha = 0.25 * (1 - fall / (h * 0.9))
      ctx.fillRect(sx + Math.sin(fall * 0.08 + i) * 2, fall, 1, 1.4)
    }
  }
  ctx.restore()
}

function gear(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, teeth: number, turn: number): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(turn)
  ctx.fillStyle = 'rgba(138,106,42,0.16)'
  ctx.beginPath()
  for (let k = 0; k < teeth * 2; k++) {
    const a = k * Math.PI / teeth, rad = k % 2 === 0 ? r : r * 0.84
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad)
  }
  ctx.closePath()
  ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2, true)
  ctx.fill('evenodd')
  ctx.strokeStyle = 'rgba(217,164,65,0.12)'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; ctx.moveTo(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32); ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8) }
  ctx.stroke()
  ctx.restore()
}

// ── the room's marks ─────────────────────────────────────────

/** What the marks painter needs from the run beside the room itself. */
export interface TowerMarkView {
  /** True for a glint already picked up. */
  readonly taken?: (cell: Cell) => boolean
  /** The keepsake's look while it shows in its slot; absent while it is hidden. */
  readonly keepsake?: string | null
  /** True at the summit: the freed Keeper stands at the trader's mark in
   *  place of Quill's stall. */
  readonly keeper?: boolean
}

/** Draws every mark a Tower room carries under its actors: sconces, root
 *  stones and their stubs, crumbling stone, vents, the vault's doors,
 *  glints, and the landing's plinths, stall, lectern and stair. */
export function drawTowerMarks(ctx: CanvasRenderingContext2D, world: TowerPaintWorld, time: number, pulse: number, view: TowerMarkView = {}): void {
  const tower = world.level.tower
  if (!tower) return
  const marks = tower.marks
  const look = isWorldLook(tower.look) ? tower.look : 'cellar'
  const danger = dangerState(world)
  const solid = (c: Cell): boolean => {
    if (c.col < 0 || c.row < 0 || c.col >= world.cols || c.row >= world.rows) return true
    return world.grid[c.row * world.cols + c.col] !== EMPTY
  }
  for (const c of marks.rootBuds ?? []) {
    if (solid(c)) rootStone(ctx, c, time, look)
    else {
      const stub = danger?.stubs?.find(s => s.cell.col === c.col && s.cell.row === c.row)
      rootStub(ctx, c, time, stub ? stub.t : 0, hasCell(danger?.burnt, c))
    }
  }
  for (const c of marks.crumble ?? []) {
    const state = danger?.crumbling?.find(s => s.cell.col === c.col && s.cell.row === c.row)
    if (solid(c)) crumbleStone(ctx, c, time, state?.held ? state.t : 0)
    else if (state?.gone !== undefined && state.gone <= CRUMBLE_OUTLINE_S) crumbleOutline(ctx, c, state.gone / CRUMBLE_OUTLINE_S)
  }
  for (const c of marks.sconces ?? []) sconce(ctx, c, time, pulse, hasCell(danger?.lit, c))
  const gust = gustNow(world)
  for (const c of marks.draughts ?? []) vent(ctx, c, time, gust)
  if (marks.vaultDoor && world.tower?.vaultOpen) vaultArch(ctx, marks.vaultDoor, time, pulse, false)
  if (marks.vaultExit) vaultArch(ctx, marks.vaultExit, time, pulse, true)
  if (marks.exit) stair(ctx, marks.exit, time, pulse)
  if (marks.trader) {
    if (view.keeper) keeperAt(ctx, marks.trader, time, pulse)
    else stall(ctx, marks.trader, time, pulse)
  }
  if (marks.lectern) lectern(ctx, marks.lectern, time)
  for (const c of marks.plinths ?? []) plinth(ctx, c)
  const taken = view.taken ?? ((): boolean => false)
  for (const c of marks.glints ?? []) {
    if (taken(c)) continue
    const cx = c.col * TILE + TILE / 2, cy = c.row * TILE + TILE / 2 + Math.sin(time * 2.6 + c.col) * 1.5
    drawGlint(ctx, cx, cy, time + sol_hash2(c.col, c.row), 1)
  }
  if (marks.keepsake && view.keepsake) {
    const cx = marks.keepsake.col * TILE + TILE / 2, cy = marks.keepsake.row * TILE + TILE / 2
    glow(ctx, '#fff1c9', cx, cy, TILE * 0.7, 0.35 + 0.15 * pulse)
  }
}

/** A glint: a six-sided crystal spark. It turns a sixth of a turn every half
 *  second and twinkles as it settles. `scale` 1 is 10 px across. */
export function drawGlint(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, scale: number): void {
  const beat = time / 0.5
  const settle = Math.min(1, (beat % 1) * 4)
  const turn = (Math.floor(beat) + settle) * Math.PI / 3
  const r = 5 * scale
  glow(ctx, C.GLINT, cx, cy, r * 2.6, 0.4)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(turn)
  ctx.fillStyle = '#ffd166'
  ctx.beginPath(); tileHexPath(ctx, 0, 0, r); ctx.fill()
  ctx.fillStyle = '#e09b2d'
  ctx.beginPath(); ctx.moveTo(0, 0)
  const corners = [[Math.cos(Math.PI / 6) * r, Math.sin(Math.PI / 6) * r], [0, r], [-Math.cos(Math.PI / 6) * r, Math.sin(Math.PI / 6) * r]] as const
  for (const [px, py] of corners) ctx.lineTo(px, py)
  ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#fff4c2'
  ctx.beginPath(); tileHexPath(ctx, -r * 0.12, -r * 0.12, r * 0.45); ctx.fill()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 0.9 * scale
  ctx.lineJoin = 'round'
  ctx.beginPath(); tileHexPath(ctx, 0, 0, r); ctx.stroke()
  ctx.restore()
  // the twinkle as it settles from each turn
  const tw = 1 - settle
  if (tw > 0.02) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.strokeStyle = `rgba(255,248,220,${(0.85 * tw).toFixed(3)})`
    ctx.lineWidth = 0.9 * scale
    const l = r * (1.1 + tw)
    ctx.beginPath(); ctx.moveTo(cx - l, cy - r * 0.2); ctx.lineTo(cx + l, cy - r * 0.2); ctx.moveTo(cx - r * 0.2, cy - l); ctx.lineTo(cx - r * 0.2, cy + l); ctx.stroke()
    ctx.restore()
  }
}

function cellBox(c: Cell): [number, number] { return [c.col * TILE, c.row * TILE] }

function rootStone(ctx: CanvasRenderingContext2D, c: Cell, time: number, look: WorldLook): void {
  const [x, y] = cellBox(c)
  const accents = TOWER_ACCENTS[look]
  const rnd = sol_noise(c.col * 977 + c.row * 31)
  ctx.save()
  ctx.lineCap = 'round'
  for (let i = 0; i < 4; i++) {
    const sway = Math.sin(time * 1.3 + i + c.col) * 0.6
    const y0 = y + 4 + rnd() * (TILE - 8)
    ctx.strokeStyle = C.ink
    ctx.lineWidth = 3
    ctx.beginPath(); ctx.moveTo(x, y0)
    ctx.bezierCurveTo(x + TILE * 0.3, y0 - 6 + sway, x + TILE * 0.6, y0 + 7 - sway, x + TILE, y0 + (rnd() - 0.5) * 8)
    ctx.stroke()
    ctx.strokeStyle = i % 2 ? accents['rootlet'] ?? '#a65a3a' : accents['root'] ?? '#7a3b2a'
    ctx.lineWidth = 1.6
    ctx.stroke()
  }
  // a leaf bud where the root first broke through
  ctx.fillStyle = accents['moss'] ?? '#6f8f3a'
  ctx.beginPath(); ctx.ellipse(x + TILE * 0.78, y + 5, 3, 1.6, -0.6, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.stroke()
  ctx.restore()
}

function rootStub(ctx: CanvasRenderingContext2D, c: Cell, time: number, age: number, burnt: boolean): void {
  const [x, y] = cellBox(c)
  const cx = x + TILE / 2, cy = y + TILE / 2
  ctx.save()
  ctx.lineCap = 'round'
  if (burnt) {
    ctx.fillStyle = '#2a201c'
    ctx.beginPath(); ctx.ellipse(cx, y + TILE - 3, 6, 2.5, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = 'rgba(255,120,60,0.5)'
    ctx.fillRect(cx - 1, y + TILE - 4, 2, 1)
    ctx.restore()
    return
  }
  // the stub grows back: tendrils reach in from the cell's edges
  const warn = age >= ROOT_WARN_S
  const grow = Math.max(0, Math.min(1, (age - ROOT_WARN_S) / (ROOT_REGROW_S - ROOT_WARN_S)))
  const twitch = warn ? Math.sin(time * 26) * 1.2 : 0
  const reach = 0.28 + 0.4 * grow
  const ends: [number, number, number, number][] = [
    [x, y + TILE * 0.3, cx, cy], [x + TILE, y + TILE * 0.62, cx, cy], [cx, y + TILE, cx, cy], [cx - 4, y, cx, cy],
  ]
  for (const [sx, sy, tx, ty] of ends) {
    const ex = sx + (tx - sx) * reach + twitch, ey = sy + (ty - sy) * reach
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3.2
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo((sx + ex) / 2 + 3, (sy + ey) / 2 - 3, ex, ey); ctx.stroke()
    ctx.strokeStyle = warn ? '#c4703f' : '#7a3b2a'; ctx.lineWidth = 1.8
    ctx.stroke()
  }
  if (warn) glow(ctx, '#ffb070', cx, cy, TILE * 0.6, 0.18 + 0.12 * Math.sin(time * 12))
  ctx.restore()
}

function crumbleStone(ctx: CanvasRenderingContext2D, c: Cell, time: number, held: number): void {
  const [x0, y0] = cellBox(c)
  const shake = held > CRUMBLE_SHAKE_S ? Math.sin(time * 60) * Math.min(1.6, (held - CRUMBLE_SHAKE_S) * 3) : 0
  const x = x0 + shake, y = y0
  ctx.save()
  // pale fired stone, so it reads apart from the walls around it
  ctx.fillStyle = 'rgba(240,214,188,0.22)'
  ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2)
  // the dark crack: one jagged split across, two short forks
  const j = sol_hash2(c.col, c.row) * 6 - 3
  ctx.strokeStyle = '#2a120c'
  ctx.lineWidth = 2.2
  ctx.lineJoin = 'miter'
  ctx.beginPath()
  ctx.moveTo(x + 2, y + TILE * 0.42 + j)
  ctx.lineTo(x + TILE * 0.3, y + TILE * 0.55)
  ctx.lineTo(x + TILE * 0.46, y + TILE * 0.38 - j * 0.5)
  ctx.lineTo(x + TILE * 0.66, y + TILE * 0.6)
  ctx.lineTo(x + TILE - 2, y + TILE * 0.5 + j * 0.6)
  ctx.moveTo(x + TILE * 0.46, y + TILE * 0.38 - j * 0.5); ctx.lineTo(x + TILE * 0.5, y + 3)
  ctx.moveTo(x + TILE * 0.3, y + TILE * 0.55); ctx.lineTo(x + TILE * 0.24, y + TILE - 3)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,170,110,0.28)'
  ctx.lineWidth = 0.8
  ctx.beginPath(); ctx.moveTo(x + 3, y + TILE * 0.42 + j + 1.6); ctx.lineTo(x + TILE * 0.3, y + TILE * 0.55 + 1.6); ctx.stroke()
  if (held > CRUMBLE_SHAKE_S) {
    // grit trickles from the crack while it gives
    ctx.fillStyle = 'rgba(120,70,50,0.8)'
    for (let i = 0; i < 4; i++) {
      const p = (time * 3 + i * 0.25) % 1
      ctx.fillRect(x + TILE * (0.25 + i * 0.15), y + TILE + p * 10, 1.4, 1.4)
    }
  }
  ctx.restore()
}

function crumbleOutline(ctx: CanvasRenderingContext2D, c: Cell, k: number): void {
  const [x, y] = cellBox(c)
  ctx.save()
  ctx.globalAlpha = 0.25 + 0.5 * (1 - k)
  ctx.strokeStyle = '#ffd0a0'
  ctx.lineWidth = 1.2
  ctx.setLineDash([3, 3])
  ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4)
  ctx.setLineDash([])
  ctx.restore()
}

function sconce(ctx: CanvasRenderingContext2D, c: Cell, time: number, pulse: number, lit: boolean): void {
  const [x, y] = cellBox(c)
  const cx = x + TILE / 2, cy = y + TILE * 0.55
  ctx.save()
  // iron bracket and a brass cup
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(cx - 6, cy + 8); ctx.quadraticCurveTo(cx, cy + 9, cx, cy + 2); ctx.stroke()
  ctx.strokeStyle = '#4a4a52'; ctx.lineWidth = 1.6; ctx.stroke()
  ctx.fillStyle = C.brass
  ctx.beginPath(); ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx + 4, cy + 4); ctx.lineTo(cx - 4, cy + 4); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke()
  // a stub of candle
  ctx.fillStyle = C.wax
  ctx.fillRect(cx - 2, cy - 6, 4, 6)
  ctx.strokeRect(cx - 2, cy - 6, 4, 6)
  if (lit) {
    const flick = Math.sin(time * 11 + c.col) * 0.8
    glow(ctx, C.TORCH, cx, cy - 9, TILE * SCONCE_LIGHT_TILES, 0.35 * pulse)
    paintFlame(ctx, cx, cy - 6, 3, 7 + flick)
  } else {
    ctx.strokeStyle = 'rgba(40,30,20,0.9)'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 0.6, cy - 8.5); ctx.stroke()
  }
  ctx.restore()
}

/** A teardrop flame standing on (x, base), `w` wide and `h` tall. */
export function paintFlame(ctx: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, outer = C.flame, inner = C.flameCore): void {
  ctx.fillStyle = outer
  ctx.beginPath()
  ctx.moveTo(x, base - h)
  ctx.quadraticCurveTo(x + w, base - h * 0.35, x, base)
  ctx.quadraticCurveTo(x - w, base - h * 0.35, x, base - h)
  ctx.fill()
  ctx.fillStyle = inner
  ctx.beginPath()
  ctx.moveTo(x, base - h * 0.55)
  ctx.quadraticCurveTo(x + w * 0.5, base - h * 0.2, x, base - 0.5)
  ctx.quadraticCurveTo(x - w * 0.5, base - h * 0.2, x, base - h * 0.55)
  ctx.fill()
}

function vent(ctx: CanvasRenderingContext2D, c: Cell, time: number, gust: { dir: number; warn: boolean; k: number }): void {
  const [x, y] = cellBox(c)
  // a slit in the parapet and a small pennant on a pin that shows the wind
  ctx.save()
  ctx.fillStyle = 'rgba(10,12,30,0.8)'
  rr(ctx, x + 6, y + TILE * 0.45, TILE - 12, 5, 2); ctx.fill()
  const px = x + TILE / 2, top = y + 4
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6
  ctx.beginPath(); ctx.moveTo(px, y + TILE * 0.45); ctx.lineTo(px, top); ctx.stroke()
  const lift = gust.dir === 0 ? 0 : gust.warn ? gust.k * 0.6 : 1
  const dir = gust.dir || 1
  const flap = Math.sin(time * (gust.dir ? 18 : 3)) * (1 + lift * 2)
  const length = 9 + lift * 3
  ctx.fillStyle = '#d0453a'
  ctx.beginPath()
  ctx.moveTo(px, top)
  ctx.quadraticCurveTo(px + dir * length * 0.5, top + 2 + flap - lift * 3 + (1 - lift) * 4, px + dir * length, top + 3 + flap * 0.5 + (1 - lift) * 6)
  ctx.lineTo(px, top + 6)
  ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.stroke()
  ctx.restore()
}

function vaultArch(ctx: CanvasRenderingContext2D, c: Cell, time: number, pulse: number, exit: boolean): void {
  const [x, y] = cellBox(c)
  const cx = x + TILE / 2
  ctx.save()
  glow(ctx, exit ? '#bde3ff' : '#ffe08a', cx, y + TILE * 0.55, TILE * 1.1, (0.35 + 0.15 * Math.sin(time * 3)) * pulse)
  // the arch: a doorway whose head is half a hexagon
  ctx.fillStyle = exit ? '#1a2238' : '#1c1206'
  ctx.beginPath()
  ctx.moveTo(x + 6, y + TILE)
  ctx.lineTo(x + 6, y + TILE * 0.42)
  ctx.lineTo(cx, y + 4)
  ctx.lineTo(x + TILE - 6, y + TILE * 0.42)
  ctx.lineTo(x + TILE - 6, y + TILE)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = exit ? C.brass : '#ffe08a'
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.stroke()
  // light falling through it
  const g = ctx.createLinearGradient(0, y + 6, 0, y + TILE)
  g.addColorStop(0, exit ? 'rgba(189,227,255,0.45)' : 'rgba(255,224,138,0.5)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(x + 8, y + TILE * 0.45, TILE - 16, TILE * 0.55)
  paintHexSigil(ctx, cx, y + TILE * 0.3, 3.2, exit ? '#bde3ff' : '#fff1c9', 0.8)
  ctx.restore()
}

function stair(ctx: CanvasRenderingContext2D, c: Cell, time: number, pulse: number): void {
  const [x, y] = cellBox(c)
  ctx.save()
  glow(ctx, C.DOOR_GOLD, x + TILE / 2, y + TILE * 0.4, TILE, 0.3 * pulse)
  ctx.fillStyle = '#120c06'
  ctx.fillRect(x + 4, y + 2, TILE - 8, TILE - 2)
  // steps climbing up and away into the light
  for (let i = 0; i < 5; i++) {
    const sy = y + TILE - 5 - i * 5.4, inset = 4 + i * 1.6
    ctx.fillStyle = sol_shade('#b39069', -0.1 * i)
    ctx.fillRect(x + inset, sy, TILE - inset * 2, 3.4)
    ctx.fillStyle = 'rgba(255,230,170,0.35)'
    ctx.fillRect(x + inset, sy, TILE - inset * 2, 0.8)
  }
  const g = ctx.createLinearGradient(0, y + 2, 0, y + TILE * 0.5)
  g.addColorStop(0, `rgba(255,226,140,${(0.5 + 0.1 * Math.sin(time * 2)).toFixed(3)})`); g.addColorStop(1, 'rgba(255,226,140,0)')
  ctx.fillStyle = g
  ctx.fillRect(x + 4, y + 2, TILE - 8, TILE * 0.5)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4
  ctx.strokeRect(x + 4, y + 2, TILE - 8, TILE - 2)
  ctx.restore()
}

/** The Keeper: tall and thin in a long green oilskin coat, a white braid
 *  over one shoulder, round spectacles, and a lighting pole taller than she
 *  is. Every three seconds she trims its wick and the tip flares. */
export function drawKeeper(ctx: CanvasRenderingContext2D, cx: number, cy: number, time: number, pulse: number): void {
  const foot = cy + 15
  const trim = (time % 3) / 3
  const flare = trim > 0.82 ? Math.sin((trim - 0.82) / 0.18 * Math.PI) : 0
  // the pole, behind her on the right, with its hooked brass tip
  const px = cx + 6, tipY = foot - 30
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6
  ctx.beginPath(); ctx.moveTo(px, foot); ctx.lineTo(px, tipY); ctx.stroke()
  ctx.strokeStyle = '#5a4636'; ctx.lineWidth = 1.4; ctx.stroke()
  ctx.strokeStyle = C.brass; ctx.lineWidth = 1.4
  ctx.beginPath(); ctx.moveTo(px, tipY); ctx.quadraticCurveTo(px + 4, tipY - 1, px + 3, tipY + 3); ctx.stroke()
  glow(ctx, C.flame, px, tipY - 1, 6 + flare * 6, (0.4 + flare * 0.5) * pulse)
  paintFlame(ctx, px, tipY, 1.6 + flare, 3.5 + flare * 3)
  // the coat, flaring at the hem
  const coat = (): void => {
    ctx.moveTo(cx - 3, foot - 21)
    ctx.lineTo(cx + 3, foot - 21)
    ctx.lineTo(cx + 5.5, foot - 1)
    ctx.quadraticCurveTo(cx, foot + 1, cx - 5.5, foot - 1)
    ctx.closePath()
  }
  paintCel(ctx, '#3f5b4a', coat, cx, foot - 9, 6, 1.1)
  ctx.fillStyle = C.brass
  for (const by of [foot - 17, foot - 13, foot - 9]) { ctx.beginPath(); ctx.arc(cx + 0.6, by, 0.7, 0, Math.PI * 2); ctx.fill() }
  // the arm reaching to the pole
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6
  ctx.beginPath(); ctx.moveTo(cx + 2, foot - 18); ctx.lineTo(px, foot - 15 + flare * -2); ctx.stroke()
  ctx.strokeStyle = '#2a3f33'; ctx.lineWidth = 1.4; ctx.stroke()
  // head, braid, spectacles
  const hy = foot - 24.5
  ctx.fillStyle = '#d9a07a'
  ctx.beginPath(); ctx.arc(cx, hy, 3.6, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke()
  ctx.fillStyle = '#ecebe4'
  ctx.beginPath(); ctx.arc(cx - 0.6, hy - 2, 3.4, Math.PI, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = '#ecebe4'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(cx - 3, hy); ctx.quadraticCurveTo(cx - 4.5, hy + 4, cx - 2.5, hy + 7.5); ctx.stroke()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.6
  ctx.beginPath(); ctx.arc(cx - 1.2, hy + 0.4, 1.1, 0, Math.PI * 2); ctx.moveTo(cx + 2.6, hy + 0.4); ctx.arc(cx + 1.5, hy + 0.4, 1.1, 0, Math.PI * 2); ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(cx - 1.6, hy - 0.2, 0.6, 0.6); ctx.fillRect(cx + 1.1, hy - 0.2, 0.6, 0.6)
}

/** The Keeper standing on a mark, in her own warm light. */
function keeperAt(ctx: CanvasRenderingContext2D, c: Cell, time: number, pulse: number): void {
  const cx = c.col * TILE + TILE / 2, cy = c.row * TILE + TILE / 2
  ctx.save()
  glow(ctx, '#ffd36b', cx, cy, TILE * 0.8, 0.22 + 0.14 * pulse)
  drawKeeper(ctx, cx, cy, time, pulse)
  ctx.restore()
}

function stall(ctx: CanvasRenderingContext2D, c: Cell, time: number, pulse: number): void {
  const [x, y] = cellBox(c)
  ctx.save()
  // a striped awning and a plank counter, with a lamp on a hook
  const awning = new Path2D()
  awning.moveTo(x - 4, y + 6); awning.lineTo(x + TILE + 4, y + 6); awning.lineTo(x + TILE + 2, y + 13); awning.lineTo(x - 2, y + 13); awning.closePath()
  ctx.fillStyle = '#e9dcc0'
  ctx.fill(awning)
  ctx.save(); ctx.clip(awning)
  ctx.fillStyle = '#4e6b7a'
  for (let i = 0; i < 5; i++) ctx.fillRect(x - 4 + i * 9, y + 6, 4.5, 8)
  ctx.restore()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.1; ctx.stroke(awning)
  ctx.fillStyle = '#7a5230'
  ctx.fillRect(x - 2, y + TILE - 12, TILE + 4, 5)
  ctx.fillStyle = '#5a3c22'
  ctx.fillRect(x, y + TILE - 7, 3, 7); ctx.fillRect(x + TILE - 3, y + TILE - 7, 3, 7)
  ctx.strokeRect(x - 2, y + TILE - 12, TILE + 4, 5)
  const lx = x + TILE - 2, ly = y + 16 + Math.sin(time * 1.4) * 0.8
  glow(ctx, C.TORCH, lx, ly, TILE * 0.9, 0.3 * pulse)
  ctx.fillStyle = C.brass
  ctx.beginPath(); tileHexPath(ctx, lx, ly, 3); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.stroke()
  ctx.fillStyle = C.flameCore
  ctx.beginPath(); ctx.arc(lx, ly, 1.2, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

function lectern(ctx: CanvasRenderingContext2D, c: Cell, time: number): void {
  const [x, y] = cellBox(c)
  const cx = x + TILE / 2
  ctx.save()
  ctx.fillStyle = '#7a5230'
  ctx.beginPath(); ctx.moveTo(cx - 3, y + TILE); ctx.lineTo(cx - 2, y + 16); ctx.lineTo(cx + 2, y + 16); ctx.lineTo(cx + 3, y + TILE); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke()
  // the slanted desk and an open book whose page lifts now and then
  ctx.fillStyle = '#8a6a42'
  ctx.beginPath(); ctx.moveTo(cx - 10, y + 17); ctx.lineTo(cx + 10, y + 12); ctx.lineTo(cx + 10, y + 15); ctx.lineTo(cx - 10, y + 20); ctx.closePath(); ctx.fill(); ctx.stroke()
  ctx.fillStyle = '#f1e2b8'
  ctx.beginPath(); ctx.moveTo(cx - 9, y + 15.5); ctx.lineTo(cx, y + 11); ctx.lineTo(cx, y + 13.5); ctx.lineTo(cx - 9, y + 18); ctx.closePath(); ctx.fill(); ctx.stroke()
  const lift = Math.max(0, Math.sin(time * 0.9)) * 3
  ctx.beginPath(); ctx.moveTo(cx, y + 11); ctx.lineTo(cx + 9, y + 9 - lift); ctx.lineTo(cx + 9, y + 11.5 - lift); ctx.lineTo(cx, y + 13.5); ctx.closePath(); ctx.fill(); ctx.stroke()
  ctx.restore()
}

function plinth(ctx: CanvasRenderingContext2D, c: Cell): void {
  const [x, y] = cellBox(c)
  ctx.save()
  const body = new Path2D()
  body.rect(x + 7, y + TILE - 14, TILE - 14, 14)
  ctx.fillStyle = '#9a9fb8'
  ctx.fill(body)
  ctx.save(); ctx.clip(body)
  ctx.fillStyle = C.shade
  ctx.fillRect(x + TILE / 2 + 2, y + TILE - 14, TILE, 14)
  ctx.restore()
  ctx.fillStyle = '#c9cde0'
  ctx.fillRect(x + 4, y + TILE - 17, TILE - 8, 4)
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2
  ctx.stroke(body)
  ctx.strokeRect(x + 4, y + TILE - 17, TILE - 8, 4)
  paintHexSigil(ctx, x + TILE / 2, y + TILE - 7, 3.4, 'rgba(255,241,201,0.6)', 0.7, 0)
  ctx.restore()
}

// ── the dangers, drawn over the room ─────────────────────────

const MASKS = new Map<string, HTMLCanvasElement>()

/** Draws the room's danger over the room and its actors: the water, the
 *  gusts and the dark. Roots and crumbling stone are drawn with the marks. */
export function drawDanger(ctx: CanvasRenderingContext2D, world: RoomWorld, time: number): void {
  const danger = dangerState(world)
  if (!danger || !world.level.tower) return
  const w = world.cols * TILE, h = world.rows * TILE
  if (danger.word === 'water') drawWater(ctx, world, w, h, time)
  else if (danger.word === 'draught') drawGusts(ctx, world, w, h, time)
  else if (danger.word === 'dark') drawDark(ctx, world, danger, w, h, time)
}

function drawWater(ctx: CanvasRenderingContext2D, world: RoomWorld, w: number, h: number, time: number): void {
  const surface = waterSurface(world)
  if (surface === null) return
  const top = Math.max(0, surface * TILE)
  if (top >= h) return
  ctx.save()
  const g = ctx.createLinearGradient(0, top, 0, h)
  g.addColorStop(0, 'rgba(70,165,205,0.42)')
  g.addColorStop(1, 'rgba(14,52,80,0.62)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, h)
  for (let px = 0; px <= w; px += 8) ctx.lineTo(px, top + Math.sin(px * 0.06 + time * (Math.PI * 2 / 1.2)) * 1.2)
  ctx.lineTo(w, h)
  ctx.closePath()
  ctx.fill()
  // the 2 px light line along the surface, rippling on a slow sine
  ctx.strokeStyle = 'rgba(191,239,255,0.85)'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let px = 0; px <= w; px += 8) ctx.lineTo(px, top + Math.sin(px * 0.06 + time * (Math.PI * 2 / 1.2)) * 1.2)
  ctx.stroke()
  // caustic light and rising bubbles
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = 'rgba(160,230,255,0.10)'
  ctx.lineWidth = 1.2
  for (let i = 0; i < 10; i++) {
    const cx = (i * 53 + Math.sin(time * 0.8 + i) * 12 + w) % w, cy = top + 10 + ((i * 41) % Math.max(1, h - top - 10))
    ctx.beginPath(); ctx.ellipse(cx, cy, 9, 2.4, Math.sin(i) * 0.3, 0, Math.PI * 2); ctx.stroke()
  }
  ctx.fillStyle = 'rgba(210,245,255,0.5)'
  for (let i = 0; i < 12; i++) {
    const span = Math.max(1, h - top)
    const rise = ((time * (18 + (i % 4) * 6) + sol_hash(i) * span) % span)
    const bx = (i * 43.7) % w + Math.sin(rise * 0.1 + i) * 2
    ctx.beginPath(); ctx.arc(bx, h - rise, 0.9 + (i % 3) * 0.4, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
}

function drawGusts(ctx: CanvasRenderingContext2D, world: RoomWorld, w: number, h: number, time: number): void {
  const gust = gustNow(world)
  if (gust.dir === 0) return
  const strength = gust.warn ? 0.35 * gust.k : gust.k
  if (strength <= 0.01) return
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'
  const n = gust.warn ? 8 : 22
  for (let i = 0; i < n; i++) {
    const speed = 260 + (i % 5) * 60
    const length = 18 + (i % 4) * 14
    const lane = (sol_hash(i * 7) * h) | 0
    const travel = (time * speed + sol_hash(i) * (w + length)) % (w + length * 2)
    const x0 = gust.dir > 0 ? travel - length : w - travel + length
    ctx.strokeStyle = `rgba(220,235,255,${(0.35 * strength * (0.5 + sol_hash(i * 3) * 0.5)).toFixed(3)})`
    ctx.lineWidth = 0.8 + (i % 3) * 0.5
    ctx.beginPath()
    ctx.moveTo(x0, lane)
    ctx.quadraticCurveTo(x0 + gust.dir * length * 0.5, lane - 2 * Math.sin(time * 4 + i), x0 + gust.dir * length, lane)
    ctx.stroke()
  }
  // dust motes riding it
  ctx.fillStyle = `rgba(255,240,210,${(0.5 * strength).toFixed(3)})`
  for (let i = 0; i < 10; i++) {
    const travel = (time * (200 + i * 17) + i * 97) % (w + 20)
    const px = gust.dir > 0 ? travel - 10 : w - travel + 10
    ctx.fillRect(px, (sol_hash(i * 11) * h + Math.sin(time * 6 + i) * 4) | 0, 1.6, 1.6)
  }
  ctx.restore()
}

function drawDark(
  ctx: CanvasRenderingContext2D, world: RoomWorld, danger: DangerPaintState, w: number, h: number, time: number,
): void {
  const key = `${w}x${h}`
  let mask = MASKS.get(key)
  if (!mask) {
    mask = document.createElement('canvas')
    mask.width = Math.max(1, w); mask.height = Math.max(1, h)
    MASKS.set(key, mask)
  }
  const m = mask.getContext('2d')
  if (!m) return
  m.setTransform(1, 0, 0, 1, 0, 0)
  m.globalCompositeOperation = 'source-over'
  m.clearRect(0, 0, w, h)
  m.fillStyle = TOWER_ACCENTS.loft['dark'] ?? 'rgba(4,3,8,0.92)'
  m.fillRect(0, 0, w, h)
  m.globalCompositeOperation = 'destination-out'
  const hole = (x: number, y: number, r: number): void => {
    const g = m.createRadialGradient(x, y, r * 0.35, x, y, r)
    g.addColorStop(0, 'rgba(0,0,0,1)')
    g.addColorStop(0.7, 'rgba(0,0,0,0.75)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    m.fillStyle = g
    m.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const p = world.player
  const reach = (world.tower?.light ?? 0) > 0 ? world.tower!.light : LIGHT_TILES
  const flicker = 1 + Math.sin(time * 9) * 0.02 + Math.sin(time * 23) * 0.012
  hole(p.x + p.w / 2, p.y + p.h * 0.35, reach * TILE * flicker)
  for (const c of world.level.tower?.marks.sconces ?? []) {
    if (hasCell(danger.lit, c)) hole(c.col * TILE + TILE / 2, c.row * TILE + TILE * 0.4, SCONCE_LIGHT_TILES * TILE * flicker)
  }
  ctx.drawImage(mask, 0, 0, w, h)
  // in the dark a foe shows only its eyes
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (const e of world.enemies) {
    if (!e.alive) continue
    const ex = e.x + e.w / 2, ey = e.y + e.h * 0.38
    const d = Math.hypot(ex - (p.x + p.w / 2), ey - (p.y + p.h * 0.35))
    if (d < reach * TILE * 0.8) continue
    const shut = (time + e.x * 0.01) % 3.1 < 0.12
    if (shut) continue
    ctx.fillStyle = e.kind === 'panel' ? 'rgba(120,240,230,0.9)' : 'rgba(255,214,110,0.85)'
    ctx.fillRect(ex - 3 + e.dir, ey, 1.8, 1.8)
    ctx.fillRect(ex + 1.2 + e.dir, ey, 1.8, 1.8)
  }
  ctx.restore()
}
