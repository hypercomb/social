// Puzzle-room tile bakes: carved stone walls, the laid stone (cream-gold,
// a hexagon pressed in its face) and its cracked twin, a shimmering gate
// (glass + frame + rune), and the pieces of the Hexagon. Baked once per
// (kind, variant, pixel-size) as a PNG data URL and set as
// `.sol-game-tile`'s CSS `background-image`, never a live canvas layer.
// Baked art is rendered above world resolution so the smoothed pipeline
// downscales it crisp (the same ×3 oversample the room renderer uses). The
// same visual language as Wren and the island: flat colour, one shade wedge
// on the lower right, light from the upper left, one ink outline.

import { paintHexagonPiece, paintLaidStone } from './palette.js'

/** A puzzle-room floor tile kind this module knows how to bake. */
export type RoomTileKind = 'wall' | 'brick' | 'cracked' | 'gate'
/** A relic gem kind this module knows how to bake. */
export type RoomRelicKind = 'hexagon' | 'star' | 'triangle'

// ── the shared language: small helpers this bake keeps to itself ─────────
// (module-private — renderer.ts keeps its own copies unexported, so this
// file carries its own rather than reaching across the barrel.)

const INK = '#1c1230'
const TEX = 3 // oversample factor for the bake, matching renderer.ts's TEX

/** Lighten (t>0) / darken (t<0) a #rrggbb toward white / black. */
function sol_shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  if (t >= 0) { r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t }
  else { r *= 1 + t; g *= 1 + t; b *= 1 + t }
  return `rgb(${r | 0},${g | 0},${b | 0})`
}

/** One deterministic 0..1 from an integer (bake-path safe — never Math.random). */
function sol_hash(n: number): number {
  let x = n | 0
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}
function sol_hash2(a: number, b: number, c: number): number { return sol_hash(a * 73856093 ^ b * 19349663 ^ c * 83492791) }

/** Rounded-rect path (does not stroke/fill — caller does). */
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function polyPath(ctx: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[]): void {
  ctx.beginPath()
  ctx.moveTo(pts[0]![0], pts[0]![1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1])
  ctx.closePath()
}

/** jsdom has no canvas (`getContext` throws or returns null) — every bake
 *  path must tolerate that, mirroring island-paint.ts's `canvasContext()`. */
function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try { return c.getContext('2d') } catch { return null }
}

// ── wall: carved stone block ──────────────────────────────────────────────

function paintWall(ctx: CanvasRenderingContext2D, s: number, variant: number): void {
  const base = '#7b84a3'
  ctx.fillStyle = base
  ctx.fillRect(0, 0, s, s)
  // upper-left light face / lower-right dark wedge, split on a diagonal
  ctx.fillStyle = sol_shade(base, 0.22)
  polyPath(ctx, [[0, 0], [0.65 * s, 0], [0, 0.35 * s]])
  ctx.fill()
  ctx.fillStyle = sol_shade(base, -0.34)
  polyPath(ctx, [[0.55 * s, s], [s, s], [s, 0.45 * s]])
  ctx.fill()
  // mortar joints — 2×1 coursed pattern, x-offset varies by variant
  ctx.strokeStyle = 'rgba(28,18,48,0.55)'
  ctx.lineWidth = 0.9
  const vx = (variant === 1 ? 0.3 : variant === 2 ? 0.7 : 0.5) * s
  ctx.beginPath()
  ctx.moveTo(0, 0.5 * s); ctx.lineTo(s, 0.5 * s)
  ctx.moveTo(vx, 0); ctx.lineTo(vx, s)
  ctx.stroke()
  // chisel marks — texture, not structure
  ctx.strokeStyle = 'rgba(28,18,48,0.4)'
  ctx.lineWidth = 0.7
  const length = 0.08 * s
  for (let i = 0; i < 3; i++) {
    const hx = sol_hash2(variant, i, 11) * s
    const hy = sol_hash2(variant, i, 29) * s
    const angle = sol_hash2(variant, i, 47) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(hx, hy)
    ctx.lineTo(hx + Math.cos(angle) * length, hy + Math.sin(angle) * length)
    ctx.stroke()
  }
  // one highlight, upper-left
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = 1.1
  ctx.beginPath(); ctx.moveTo(0.08 * s, 0.04 * s); ctx.lineTo(0.6 * s, 0.04 * s); ctx.stroke()
  // ink outline, inset so neighbouring tiles' outlines don't double up
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  ctx.strokeRect(1, 1, s - 2, s - 2)
}

// ── the laid stone and its cracked twin ──────────────────────────────────
// The same stone the rooms lay, so a puzzle room and a Tower room read as
// the same verb.

function paintBrick(ctx: CanvasRenderingContext2D, s: number, variant: number, cracked = false): void {
  paintLaidStone(ctx, s, variant, cracked)
}

// ── gate: a shimmering barrier + rune ─────────────────────────────────────

function paintGate(ctx: CanvasRenderingContext2D, s: number, variant: number): void {
  const inset = 0.06 * s
  const innerW = s - inset * 2
  const paneW = innerW / 3
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(140,210,235,0.28)'
    ctx.fillRect(inset + i * paneW, inset, paneW, innerW)
  }
  ctx.strokeStyle = INK
  ctx.lineWidth = 0.8
  ctx.beginPath()
  for (let i = 1; i < 3; i++) { ctx.moveTo(inset + i * paneW, inset); ctx.lineTo(inset + i * paneW, s - inset) }
  ctx.stroke()
  // one highlight, upper-left pane only
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(inset + paneW * 0.25, inset + innerW * 0.12)
  ctx.lineTo(inset + paneW * 0.75, inset + innerW * 0.5)
  ctx.stroke()
  // ink frame
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.4
  rr(ctx, inset, inset, innerW, innerW, inset * 0.6)
  ctx.stroke()
  // centred rune — a chevron + a crossbar, tinted fill behind the ink strokes
  // (shape reference: renderer.ts's fly_rune, kind 1), nudged per variant so
  // a run of gates doesn't read as one decal.
  const cx = s / 2 + (sol_hash2(variant, 1, 5) - 0.5) * 0.04 * s
  const cy = s / 2 + (sol_hash2(variant, 2, 7) - 0.5) * 0.04 * s
  const rs = s * 0.22
  ctx.fillStyle = 'rgba(191,224,255,0.55)'
  ctx.beginPath(); ctx.arc(cx, cy, rs * 1.3, 0, Math.PI * 2); ctx.fill()
  const seg: readonly (readonly [number, number, number, number])[] = [[-0.8, 0.8, 0, -0.9], [0, -0.9, 0.8, 0.8], [-0.45, 0.1, 0.45, 0.1]]
  ctx.strokeStyle = INK
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  for (const [x1, y1, x2, y2] of seg) {
    ctx.beginPath(); ctx.moveTo(cx + x1 * rs, cy + y1 * rs); ctx.lineTo(cx + x2 * rs, cy + y2 * rs); ctx.stroke()
  }
  ctx.lineCap = 'butt'
}

// ── the tile bake entry point ───────────────────────────────────────────────

/** How many crack/mortar/rivet layouts `variant` cycles through — breaks up
 *  the repeat across a run of same-terrain tiles. */
export const ROOM_TILE_VARIANTS = 3

/** Flat CSS colour a caller falls back to when `bakeRoomTile` returns null
 *  (no canvas — e.g. jsdom). */
export const ROOM_TILE_FALLBACK: Record<RoomTileKind, string> = {
  wall: '#7b84a3',
  brick: '#e9c98a',
  cracked: '#d9b878',
  gate: '#3a5878',
}

const tileCache = new Map<string, string | null>()

/** Bakes one room-tile drawing at `px` CSS pixels (oversampled ×3 internally)
 *  and returns a PNG data URL, or null on a null context — callers must fall
 *  back to `ROOM_TILE_FALLBACK[kind]`. `variant` (0..2) breaks up the repeat
 *  (mortar offset / grain / rivet placement / rune nudge). */
export function bakeRoomTile(kind: RoomTileKind, variant: number, px: number): string | null {
  const key = `${kind}:${variant}:${px}`
  const cached = tileCache.get(key)
  if (cached !== undefined) return cached
  const size = Math.max(1, Math.round(px))
  const canvas = document.createElement('canvas')
  canvas.width = size * TEX
  canvas.height = size * TEX
  const ctx = ctx2d(canvas)
  if (!ctx) { tileCache.set(key, null); return null }
  ctx.scale(TEX, TEX)
  ctx.clearRect(0, 0, size, size)
  if (kind === 'wall') paintWall(ctx, size, variant)
  else if (kind === 'brick') paintBrick(ctx, size, variant)
  else if (kind === 'cracked') paintBrick(ctx, size, variant, true)
  else paintGate(ctx, size, variant)
  const url = canvas.toDataURL('image/png')
  tileCache.set(key, url)
  return url
}

// ── relics: the pieces of the Hexagon ─────────────────────────────────────

const RELIC_SIZE = 72 // relics are always small; one fixed bake covers every board
/** How far down a lone wedge's hexagon centre sits, as a share of its radius,
 *  so the top wedge lands in the middle of its tile. */
const WEDGE_CENTRING = 0.6

function paintHexagonRelic(ctx: CanvasRenderingContext2D, size: number): void {
  paintHexagonPiece(ctx, size / 2, size / 2, size * 0.46 / 0.42, 'heart')
}

function paintWholeRelic(ctx: CanvasRenderingContext2D, size: number): void {
  paintHexagonPiece(ctx, size / 2, size / 2, size * 0.44, 'whole')
}

/** One wedge, drawn in the top place (the caller rotates it into its own
 *  place) and in the colour of wedge `point`. */
function paintTriangleRelic(ctx: CanvasRenderingContext2D, size: number, point: number): void {
  const r = size * 0.62
  const cx = size / 2, cy = size / 2 + r * WEDGE_CENTRING
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-point * Math.PI / 3)
  paintHexagonPiece(ctx, 0, 0, r, point)
  ctx.restore()
}

/** Flat CSS colour a caller falls back to when `bakeRoomRelic` returns null. */
export const ROOM_RELIC_FALLBACK: Record<RoomRelicKind, string> = {
  hexagon: '#fff1c9',
  star: '#f2b950',
  triangle: '#f2b950',
}

const relicCache = new Map<string, string | null>()

/** Bakes one piece of the Hexagon at a fixed 72×72 internal size (relics are
 *  always small and change far less than the floor, so re-baking on every
 *  resize tick would be wasted work) — `px` only documents the caller's
 *  current display size, it does not change the bake. A wedge (`triangle`)
 *  is baked in the top place in wedge `point`'s colour; the caller still
 *  rotates it into its place with a CSS transform. Returns null on a null
 *  context — callers fall back to `ROOM_RELIC_FALLBACK[kind]`. */
export function bakeRoomRelic(kind: RoomRelicKind, px: number, point = 0): string | null {
  void px
  const wedge = ((Math.floor(point) % 6) + 6) % 6
  const key = kind === 'triangle' ? `${kind}:${wedge}` : kind
  const cached = relicCache.get(key)
  if (cached !== undefined) return cached
  const canvas = document.createElement('canvas')
  canvas.width = RELIC_SIZE
  canvas.height = RELIC_SIZE
  const ctx = ctx2d(canvas)
  if (!ctx) { relicCache.set(key, null); return null }
  if (kind === 'hexagon') paintHexagonRelic(ctx, RELIC_SIZE)
  else if (kind === 'star') paintWholeRelic(ctx, RELIC_SIZE)
  else paintTriangleRelic(ctx, RELIC_SIZE, wedge)
  const url = canvas.toDataURL('image/png')
  relicCache.set(key, url)
  return url
}

// ── the gate's animated shimmer — CSS keyframe only, never per-frame JS ────

/** `.is-gate`'s animated shimmer overlay: today's stripe recipe, unchanged,
 *  moved onto an `::before` layer and animated via `background-position` so
 *  it costs nothing per frame regardless of how many gates are on screen.
 *  Concatenated into `LABYRINTH_ROOM_CSS`. */
export const ROOM_GATE_SHIMMER_CSS = `
.sol-game-tile.is-gate::before{content:'';position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(90deg,#739fd477 0 3px,#38638755 3px 8px);background-size:200% 100%;animation:sol-gate-shimmer 2.4s linear infinite}
@keyframes sol-gate-shimmer{from{background-position:0 0}to{background-position:200% 0}}
`
