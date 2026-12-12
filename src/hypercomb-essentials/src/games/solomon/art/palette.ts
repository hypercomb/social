// games/solomon/art/palette.ts
//
// What every room painter shares: the HUD height, bake resolutions, the colour
// table, the per-theme room palettes, deterministic noise, the cached glow
// sprites, the brick and wall bakes, and the small actor helpers (contact
// shadow, blink, cel-shaded body and disc).

import { TILE } from '../engine/constants.js'

export const HUD_H = 28

// Baked art is rendered above world resolution so the smoothed pipeline
// downscales it crisp. Tiles bake at TEX×; the wall layer bakes at WALL_S×.
const TEX = 3
export const WALL_S = 2

// The palette: warm stone, Wren's rust coat and brass lantern, the cream-gold
// laid stone, wax and flame, plus the named LIGHT accents every glow draws
// from. A few older keys stay because other painters still read them.
export const C = {
  orange: '#e8902c', orangeLite: '#ffc56b', orangeDark: '#8a4a12',
  rock: '#544236', rockLite: '#8a6f52', rockDark: '#221913',
  mortar: '#191109', stoneLite: '#b39069',
  gold: '#ffd24d', danaRobe: '#3f7df0', danaRobeDark: '#2a52bd',
  face: '#f8d2aa', hat: '#8e55ea', hatDark: '#5b32ad',
  ink: '#1c1230', cheek: 'rgba(240,120,110,0.45)',
  goblin: '#56b365', goblinDark: '#2f7d3e',
  ghost: '#cfe0ff', demon: '#e2433f',
  // Wren and her lantern-wand
  coat: '#c4572e', coatShade: '#8f3a1f', hood: '#e8b27a', scarf: '#4e6b7a', scarfShade: '#33505e',
  brass: '#d9a441', brassShade: '#a3742a', skin: '#f1c7a0',
  // wax and flame: the candle that is her life
  wax: '#f3ead8', waxShade: '#d8cbb0', flame: '#ffd36b', flameCore: '#fff6d6', flameLow: '#ff8a5a',
  // the laid stone: cream-gold with a pressed hexagon on its face
  stone: '#e9c98a', stoneShade: '#c99a52', stoneLit: '#f8e6b8',
  // the house light: shade wedge and highlight
  shade: 'rgba(20,16,70,0.30)', lit: 'rgba(255,255,255,0.26)',
  // light accents (glow sprite tints)
  TORCH: '#ffb24a', MAGIC: '#bfe9ff', DOOR_GOLD: '#ffd76a', DEMON_RED: '#ff5040',
  SPARK: '#ffe14a', GHOST_COOL: '#a9c4ff', FAIRY: '#ffc9ec', SEAL: '#7ea8ff', EMBER: '#ff8f4d',
  WISP: '#ffd36b', GLINT: '#ffd166', WARD: '#bde3ff',
}

/** The corners of a pointy-topped hexagon: the shape of the hive's own
 *  tiles, and of every sigil, gem and pressed mark in this game. */
export function tileHexCorners(cx: number, cy: number, r: number, turn = 0): [number, number][] {
  const out: [number, number][] = []
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + turn + k * Math.PI / 3
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return out
}

/** Adds a pointy-topped hexagon to the current path. */
export function tileHexPath(ctx: CanvasPath, cx: number, cy: number, r: number, turn = 0): void {
  const pts = tileHexCorners(cx, cy, r, turn)
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let k = 1; k < 6; k++) ctx.lineTo(pts[k][0], pts[k][1])
  ctx.closePath()
}

/** The Hexagon sigil: an outer hexagon, its heart cell (half the size) and
 *  the six spokes between them, stroked in one colour. `heart` fills the
 *  heart cell faintly. Never two crossed triangles. */
export function paintHexSigil(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, width: number, heart = 0.18): void {
  const outer = tileHexCorners(cx, cy, r), inner = tileHexCorners(cx, cy, r / 2)
  ctx.save()
  if (heart > 0) {
    ctx.globalAlpha *= heart
    ctx.fillStyle = color
    ctx.beginPath(); tileHexPath(ctx, cx, cy, r / 2); ctx.fill()
    ctx.globalAlpha /= heart
  }
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.beginPath(); tileHexPath(ctx, cx, cy, r); ctx.stroke()
  ctx.beginPath(); tileHexPath(ctx, cx, cy, r / 2); ctx.stroke()
  ctx.beginPath()
  for (let k = 0; k < 6; k++) { ctx.moveTo(outer[k][0], outer[k][1]); ctx.lineTo(inner[k][0], inner[k][1]) }
  ctx.stroke()
  ctx.restore()
}

/** The six wedges of the Hexagon, from the top going clockwise: Dawn, Tide,
 *  Root, Ember, Wind and Dusk; and its heart cell's fill and rim. */
export const HEXAGON_WEDGE_COLORS: readonly string[] = Object.freeze(['#f2b950', '#4fb6c4', '#7aa04a', '#e0683a', '#b9c8d6', '#8a6fc0'])
export const HEXAGON_HEART = '#fff1c9'
export const HEXAGON_RIM = '#d9a441'
/** Seconds between the sheens that pass over a Hexagon piece, and how long one takes. */
const HEXAGON_SHEEN_EVERY_S = 4
const HEXAGON_SHEEN_S = 0.6
/** The heart cell's size as a share of the whole Hexagon's. */
const HEXAGON_HEART_SHARE = 0.42

/** One piece of the Hexagon, flat-topped and centred on (cx, cy) with outer
 *  radius r: `'whole'` (six wedges around the heart), `'heart'` (the heart
 *  cell alone), or a wedge number 0..5 (its trapezoid, in its own colour, in
 *  its own place around the centre). A sheen passes over it every few seconds. */
export function paintHexagonPiece(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, piece: 'whole' | 'heart' | number, time = 0): void {
  const flat = -Math.PI / 6
  const outer = tileHexCorners(cx, cy, r, flat)
  const heartR = r * HEXAGON_HEART_SHARE
  const inner = tileHexCorners(cx, cy, heartR, flat)
  const wedgePath = (k: number): void => {
    const n = (k + 1) % 6
    ctx.moveTo(outer[k][0], outer[k][1]); ctx.lineTo(outer[n][0], outer[n][1])
    ctx.lineTo(inner[n][0], inner[n][1]); ctx.lineTo(inner[k][0], inner[k][1]); ctx.closePath()
  }
  const wedges = piece === 'whole' ? [0, 1, 2, 3, 4, 5] : typeof piece === 'number' ? [((Math.floor(piece) % 6) + 6) % 6] : []
  const body = (): void => {
    for (const k of wedges) wedgePath(k)
    if (piece !== 'heart' && piece !== 'whole') return
    tileHexPath(ctx, cx, cy, heartR, flat)
  }
  ctx.save()
  ctx.lineJoin = 'round'
  for (const k of wedges) {
    ctx.fillStyle = HEXAGON_WEDGE_COLORS[k]
    ctx.beginPath(); wedgePath(k); ctx.fill()
    // the house shade on each wedge's lower-right half
    ctx.save()
    ctx.beginPath(); wedgePath(k); ctx.clip()
    ctx.fillStyle = C.shade
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + r * 2, cy - r * 0.6); ctx.lineTo(cx + r * 2, cy + r * 2); ctx.lineTo(cx - r * 0.6, cy + r * 2); ctx.closePath(); ctx.fill()
    ctx.restore()
  }
  if (piece === 'heart' || piece === 'whole') {
    ctx.fillStyle = HEXAGON_HEART
    ctx.beginPath(); tileHexPath(ctx, cx, cy, heartR, flat); ctx.fill()
    ctx.strokeStyle = HEXAGON_RIM
    ctx.lineWidth = Math.max(1, r * 0.09)
    ctx.beginPath(); tileHexPath(ctx, cx, cy, heartR * 0.86, flat); ctx.stroke()
  }
  // the highlight along the upper-left edges
  ctx.strokeStyle = C.lit
  ctx.lineWidth = Math.max(0.8, r * 0.06)
  ctx.beginPath()
  if (piece === 'heart') { ctx.moveTo(inner[4][0], inner[4][1]); ctx.lineTo(inner[5][0], inner[5][1]); ctx.lineTo(inner[0][0], inner[0][1]) }
  else for (const k of wedges) if (k === 5 || k === 0 || k === 4) { const n = (k + 1) % 6; ctx.moveTo(outer[k][0], outer[k][1]); ctx.lineTo(outer[n][0], outer[n][1]) }
  ctx.stroke()
  // the sheen: a bright band crossing the piece every few seconds
  const p = (((time % HEXAGON_SHEEN_EVERY_S) + HEXAGON_SHEEN_EVERY_S) % HEXAGON_SHEEN_EVERY_S) / HEXAGON_SHEEN_S
  if (p < 1) {
    ctx.save()
    ctx.beginPath(); body(); ctx.clip()
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = 'rgba(255,250,225,0.45)'
    const sx = cx - r * 1.4 + p * r * 2.8
    ctx.beginPath(); ctx.moveTo(sx, cy - r); ctx.lineTo(sx + r * 0.3, cy - r); ctx.lineTo(sx - r * 0.3, cy + r); ctx.lineTo(sx - r * 0.6, cy + r); ctx.closePath(); ctx.fill()
    ctx.restore()
  }
  ctx.strokeStyle = C.ink
  ctx.lineWidth = Math.max(1, r * 0.09)
  ctx.beginPath(); body(); ctx.stroke()
  ctx.restore()
}

export const GROUNDED = new Set(['goblin', 'gargoil', 'dragon', 'saramandor'])

// ── room palettes, one per stone ────────────────────────────
// Each theme bakes its rooms in its own stone; the laid stone stays the same
// cream-gold everywhere (it is the game's verb, so it must always pop).

export interface RoomPalette {
  bgTop: string; bgMid: string; bgBot: string
  archNear: string; archFar: string          // backdrop vault silhouettes
  floorGlow: string                          // rgba() rising from the depths
  rock: string; rockLite: string; rockDark: string
  mortar: string; stoneLite: string
  rim: string                                // rgba() top-edge light on walls
  toothLite: string                          // rgba() lit edge on rim teeth
}

const THEMES: Record<string, RoomPalette> = {
  sandstone: {   // Warm stone: the torch-lit keep
    bgTop: '#0c0805', bgMid: '#120b06', bgBot: '#241308',
    archNear: 'rgba(16,10,5,0.85)', archFar: 'rgba(26,15,7,0.7)',
    floorGlow: 'rgba(255,150,60,0.14)',
    rock: '#544236', rockLite: '#8a6f52', rockDark: '#221913',
    mortar: '#191109', stoneLite: '#b39069',
    rim: 'rgba(255,205,140,0.40)', toothLite: 'rgba(150,120,86,0.45)',
  },
  verdant: {     // Moss stone: overgrown halls
    bgTop: '#060a04', bgMid: '#0a1006', bgBot: '#14220c',
    archNear: 'rgba(10,16,6,0.85)', archFar: 'rgba(16,26,10,0.7)',
    floorGlow: 'rgba(150,220,90,0.11)',
    rock: '#46523a', rockLite: '#6f8a5a', rockDark: '#1a2114',
    mortar: '#101407', stoneLite: '#96b478',
    rim: 'rgba(215,255,175,0.36)', toothLite: 'rgba(120,150,90,0.45)',
  },
  crystal: {     // Frost stone: cold blue-violet vaults
    bgTop: '#050711', bgMid: '#080b18', bgBot: '#111a34',
    archNear: 'rgba(8,10,20,0.85)', archFar: 'rgba(13,17,32,0.7)',
    floorGlow: 'rgba(120,170,255,0.12)',
    rock: '#3d4460', rockLite: '#67729e', rockDark: '#151827',
    mortar: '#0d0f1a', stoneLite: '#9aa8d8',
    rim: 'rgba(195,215,255,0.38)', toothLite: 'rgba(120,135,190,0.45)',
  },
  abyss: {       // Deep stone: the drowned deep
    bgTop: '#030808', bgMid: '#050d0d', bgBot: '#0a1c19',
    archNear: 'rgba(5,12,12,0.85)', archFar: 'rgba(8,18,17,0.7)',
    floorGlow: 'rgba(60,220,190,0.10)',
    rock: '#2c4444', rockLite: '#4d7370', rockDark: '#0f1c1c',
    mortar: '#081010', stoneLite: '#7aa89e',
    rim: 'rgba(165,255,230,0.32)', toothLite: 'rgba(90,150,135,0.45)',
  },
}

export function themePal(theme: string | undefined): RoomPalette {
  return THEMES[theme ?? 'sandstone'] ?? THEMES['sandstone']
}

// ── deterministic noise + tiny math helpers ─────────────────

/** mulberry32 stream — stable per seed (baked textures never flicker). */
export function sol_noise(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let x = t
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** One deterministic 0..1 from an integer (frame-path safe). */
export function sol_hash(n: number): number {
  let x = n | 0
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

export function sol_hash2(a: number, b: number): number { return sol_hash(a * 73856093 ^ b * 19349663) }

/** Lighten (t>0) / darken (t<0) a #rrggbb toward white / black. */
export function sol_shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16)
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  if (t >= 0) { r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t }
  else { r *= 1 + t; g *= 1 + t; b *= 1 + t }
  return `rgb(${r | 0},${g | 0},${b | 0})`
}

export function easeOutBack(p: number): number {
  const c1 = 1.70158, c3 = c1 + 1
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2)
}

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

// ── glow sprites: the shadowBlur replacement ────────────────

const GLOWS = new Map<string, HTMLCanvasElement>()

/** A cached 128px radial glow (white-hot core → color → transparent). Draw it
 *  with `globalCompositeOperation='lighter'` + alpha — never shadowBlur. */
export function glowSprite(color: string): HTMLCanvasElement {
  let cv = GLOWS.get(color)
  if (cv) return cv
  cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const x = cv.getContext('2d')!
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,0.85)')
  g.addColorStop(0.25, color)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.globalAlpha = 0.9
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  GLOWS.set(color, cv)
  return cv
}

/** Additive glow blit centered at (x, y) with radius r. */
export function glow(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, alpha: number): void {
  if (alpha <= 0.004 || r <= 0) return
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2)
  ctx.restore()
}

// ── module-level bakes (static across every room) ───────────

let BRICK_VARIANTS: HTMLCanvasElement[] | null = null
let CRACK_VARIANTS: HTMLCanvasElement[] | null = null
export const WALL_SETS = new Map<string, HTMLCanvasElement[]>()   // per-theme ashlar variants

/** The laid stone, Wren's own block: cream-gold with a pressed hexagon on its
 *  face, one shade wedge on the lower right, a highlight on the upper left
 *  and an ink outline. Three variants (grain and a chipped corner) break the
 *  repeat. A cracked stone splits along the lines of its hexagon. */
function bakeBrick(variant: number, cracked: boolean): HTMLCanvasElement {
  const s = TILE
  const cv = document.createElement('canvas')
  cv.width = cv.height = s * TEX
  const x = cv.getContext('2d')!
  x.scale(TEX, TEX)
  paintLaidStone(x, s, variant, cracked)
  return cv
}

/** Paints one laid stone filling an `s` square at the origin. */
export function paintLaidStone(x: CanvasRenderingContext2D, s: number, variant: number, cracked: boolean): void {
  const rnd = sol_noise(0x9b1 + variant * 77)
  const k = s / TILE
  x.fillStyle = sol_shade(C.stoneShade, -0.35)
  x.fillRect(0, 0, s, s)
  x.fillStyle = C.stone
  x.fillRect(k, k, s - 2 * k, s - 2 * k)
  // fine grain, warm and cool flecks
  for (let i = 0; i < 30; i++) {
    const d = rnd() - 0.5
    x.fillStyle = d > 0 ? `rgba(255,246,214,${(d * 0.5).toFixed(3)})` : `rgba(120,80,30,${(-d * 0.32).toFixed(3)})`
    x.fillRect(2 * k + rnd() * (s - 5 * k), 2 * k + rnd() * (s - 5 * k), 1.2 * k, 1.2 * k)
  }
  // the house shade wedge, lower right
  x.save()
  x.beginPath(); x.rect(k, k, s - 2 * k, s - 2 * k); x.clip()
  x.fillStyle = C.shade
  x.beginPath(); x.moveTo(s, s * 0.34); x.lineTo(s, s); x.lineTo(s * 0.3, s); x.closePath(); x.fill()
  x.restore()
  // upper-left highlight
  x.fillStyle = C.lit
  x.fillRect(k, k, s - 2 * k, 1.6 * k); x.fillRect(k, k, 1.6 * k, s - 2 * k)
  // the pressed hexagon: sunk into the face, so lit on its lower right edge
  const cx = s / 2, cy = s / 2, r = s * 0.3
  x.fillStyle = C.stoneShade
  x.beginPath(); tileHexPath(x, cx, cy, r); x.fill()
  x.save()
  x.beginPath(); tileHexPath(x, cx, cy, r); x.clip()
  x.fillStyle = 'rgba(70,40,10,0.35)'
  x.beginPath(); tileHexPath(x, cx + r * 0.16, cy + r * 0.16, r); x.rect(-s, -s, 3 * s, 3 * s); x.fill('evenodd')
  x.fillStyle = 'rgba(255,240,200,0.18)'
  x.beginPath(); tileHexPath(x, cx + r * 0.12, cy + r * 0.12, r * 0.45); x.fill()
  x.restore()
  x.strokeStyle = 'rgba(255,244,214,0.55)'
  x.lineWidth = 0.8 * k
  const pts = tileHexCorners(cx, cy, r)
  x.beginPath(); x.moveTo(pts[1][0], pts[1][1]); x.lineTo(pts[2][0], pts[2][1]); x.lineTo(pts[3][0], pts[3][1]); x.stroke()
  // a chipped corner on one variant
  if (variant === 2) {
    x.fillStyle = sol_shade(C.stoneShade, -0.2)
    x.beginPath(); x.moveTo(s - k, k); x.lineTo(s - 5 * k, k); x.lineTo(s - k, 4 * k); x.closePath(); x.fill()
  }
  if (cracked) {
    // hairlines run from the hexagon's corners out to the edges, and one side of it splits
    x.strokeStyle = 'rgba(58,30,6,0.9)'
    x.lineWidth = 1.1 * k
    x.lineCap = 'round'
    const j = (variant - 1) * 1.2 * k
    x.beginPath()
    x.moveTo(pts[0][0], pts[0][1]); x.lineTo(cx + j, 1.5 * k)
    x.moveTo(pts[2][0], pts[2][1]); x.lineTo(s - 1.5 * k, s * 0.7 + j)
    x.moveTo(pts[4][0], pts[4][1]); x.lineTo(1.5 * k, s * 0.66 - j)
    x.moveTo(pts[0][0], pts[0][1]); x.lineTo(cx - r * 0.2, cy - r * 0.15); x.lineTo(pts[3][0], pts[3][1])
    x.stroke()
    x.strokeStyle = 'rgba(255,240,205,0.45)'
    x.lineWidth = 0.6 * k
    x.beginPath(); x.moveTo(pts[0][0] + 0.8 * k, pts[0][1] + 0.6 * k); x.lineTo(cx + j + 0.8 * k, 2 * k); x.stroke()
  }
  // ink outline, inset so neighbours do not double it
  x.strokeStyle = C.ink
  x.lineWidth = 1.3 * k
  x.lineJoin = 'round'
  x.strokeRect(0.65 * k, 0.65 * k, s - 1.3 * k, s - 1.3 * k)
}

/** Castle stone: running-bond ashlar with mottled grain + hairline cracks,
 *  cut in the room's theme palette. */
export function bakeWallTile(variant: number, pal: RoomPalette): HTMLCanvasElement {
  const s = TILE
  const cv = document.createElement('canvas')
  cv.width = cv.height = s * TEX
  const x = cv.getContext('2d')!
  x.scale(TEX, TEX)
  const rnd = sol_noise(0x2a17 + variant * 131)
  x.fillStyle = pal.mortar; x.fillRect(0, 0, s, s)
  const ch = s / 2, sw = s / 2, m = 1.5
  const grainLite = sol_shade(pal.stoneLite, 0.15)
  for (let course = 0; course < 2; course++) {
    const oy = course * ch
    for (let sx = course === 1 ? -sw / 2 : 0; sx < s; sx += sw) {
      const rx = sx + m, ry = oy + m, rw = sw - m * 2, rh = ch - m * 2
      const g = x.createLinearGradient(0, ry, 0, ry + rh)
      g.addColorStop(0, pal.rockLite); g.addColorStop(1, pal.rock)
      x.fillStyle = g; x.fillRect(rx, ry, rw, rh)
      for (let k = (rw * rh) >> 4; k > 0; k--) {
        const d = rnd() - 0.5
        x.globalAlpha = Math.abs(d) * (d > 0 ? 0.3 : 0.4)
        x.fillStyle = d > 0 ? grainLite : '#000'
        x.fillRect(rx + (rnd() * rw | 0), ry + (rnd() * rh | 0), 2, 2)
        x.globalAlpha = 1
      }
      x.fillStyle = pal.stoneLite; x.fillRect(rx, ry, rw, 1); x.fillRect(rx, ry, 1, rh)
      x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(rx, ry + rh - 1, rw, 1); x.fillRect(rx + rw - 1, ry, 1, rh)
      if (rnd() < 0.4) {
        x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 1
        let px = rx + rnd() * rw, py = ry + 2
        x.beginPath(); x.moveTo(px, py)
        for (let q = 0; q < 2; q++) { px += (rnd() - 0.5) * 6; py += rh * 0.4; x.lineTo(px, py) }
        x.stroke()
      }
    }
  }
  return cv
}

export function brickVariant(c: number, r: number, cracked: boolean): HTMLCanvasElement {
  BRICK_VARIANTS ??= [bakeBrick(0, false), bakeBrick(1, false), bakeBrick(2, false)]
  CRACK_VARIANTS ??= [bakeBrick(0, true), bakeBrick(1, true), bakeBrick(2, true)]
  const i = (sol_hash2(c, r) * 3) | 0
  return (cracked ? CRACK_VARIANTS : BRICK_VARIANTS)[Math.min(2, i)]
}

// ── shared actor helpers ────────────────────────────────────

export function contactShadow(ctx: CanvasRenderingContext2D, cx: number, footY: number, w: number): void {
  ctx.save()
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath(); ctx.ellipse(cx, footY, w * 0.55, 3, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

/** Per-entity blink: 0 open → 1 closed, on a hash-offset ~3s cycle. */
export function blink(time: number, seed: number): number {
  const cycle = 2.6 + sol_hash(seed) * 2.4
  const ph = (time + sol_hash(seed + 7) * cycle) % cycle
  return ph < 0.11 ? 1 - Math.abs(ph / 0.055 - 1) : 0
}

/** Fills a shape flat, puts the house shade wedge on its lower right (around
 *  a body centred at (sx, sy) of radius r), and inks its edge. */
export function paintCel(ctx: CanvasRenderingContext2D, base: string, path: () => void, sx: number, sy: number, r: number, ink = 1, rule: CanvasFillRule = 'nonzero'): void {
  ctx.fillStyle = base
  ctx.beginPath(); path(); ctx.fill(rule)
  ctx.save()
  ctx.beginPath(); path(); ctx.clip(rule)
  ctx.fillStyle = C.shade
  ctx.beginPath(); ctx.ellipse(sx + r * 0.6, sy + r * 0.65, r * 0.95, r * 0.95, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  if (ink > 0) {
    ctx.strokeStyle = C.ink
    ctx.lineWidth = ink
    ctx.lineJoin = 'round'
    ctx.beginPath(); path(); ctx.stroke()
  }
}

/** Flat cel-shaded rounded body: base fill, one lower-right wedge, one
 *  upper-left highlight stroke, ink outline. The house recipe every foe
 *  builds on. */
export function cel_body(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, base: string, r: number): void {
  ctx.fillStyle = base
  rr(ctx, x, y, w, h, r); ctx.fill()
  ctx.save()
  rr(ctx, x, y, w, h, r); ctx.clip()
  ctx.fillStyle = 'rgba(20,16,70,0.30)'
  ctx.beginPath(); ctx.ellipse(x + w * 0.95, y + h * 1.05, w * 0.6, h * 0.6, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgba(255,255,255,0.26)'
  ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.moveTo(x + r, y + 1); ctx.lineTo(x + w * 0.55, y + 1); ctx.stroke()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  rr(ctx, x + 0.7, y + 0.7, w - 1.4, h - 1.4, r); ctx.stroke()
}

/** Flat cel-shaded circular head/body part (an imp's pod, a foe's
 *  torso disc). Same recipe as cel_body but for a circle. */
export function cel_disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, base: string): void {
  ctx.fillStyle = base
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
  ctx.save()
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip()
  ctx.fillStyle = 'rgba(20,16,70,0.28)'
  ctx.beginPath(); ctx.arc(cx + r * 0.5, cy + r * 0.55, r * 0.85, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = 'rgba(255,255,255,0.26)'
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.35, r * 0.5, -2.4, -0.6); ctx.stroke()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.3
  ctx.beginPath(); ctx.arc(cx, cy, r - 0.65, 0, Math.PI * 2); ctx.stroke()
}
