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

// The palette. Warm castle stone, glowing conjurable orange brick, a blue-robed
// Dana — plus the named LIGHT accents every glow draws from.
export const C = {
  orange: '#e8902c', orangeLite: '#ffc56b', orangeDark: '#8a4a12',
  rock: '#544236', rockLite: '#8a6f52', rockDark: '#221913',
  mortar: '#191109', stoneLite: '#b39069',
  gold: '#ffd24d', danaRobe: '#3f7df0', danaRobeDark: '#2a52bd',
  face: '#f8d2aa', hat: '#8e55ea', hatDark: '#5b32ad',
  ink: '#1c1230', cheek: 'rgba(240,120,110,0.45)',
  goblin: '#56b365', goblinDark: '#2f7d3e',
  ghost: '#cfe0ff', demon: '#e2433f',
  // light accents (glow sprite tints)
  TORCH: '#ffb24a', MAGIC: '#bfe9ff', DOOR_GOLD: '#ffd76a', DEMON_RED: '#ff5040',
  SPARK: '#ffe14a', GHOST_COOL: '#a9c4ff', FAIRY: '#ffc9ec', SEAL: '#7ea8ff', EMBER: '#ff8f4d',
}

export const GROUNDED = new Set(['goblin', 'gargoil', 'dragon', 'saramandor'])

// ── per-shrine room palettes ────────────────────────────────
// Each shrine bakes its chambers in different stone; the conjurable ORANGE
// brick stays constant everywhere (it's the game's verb — it must always pop).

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
  sandstone: {   // Shrine of Aries — the warm torch-lit keep
    bgTop: '#0c0805', bgMid: '#120b06', bgBot: '#241308',
    archNear: 'rgba(16,10,5,0.85)', archFar: 'rgba(26,15,7,0.7)',
    floorGlow: 'rgba(255,150,60,0.14)',
    rock: '#544236', rockLite: '#8a6f52', rockDark: '#221913',
    mortar: '#191109', stoneLite: '#b39069',
    rim: 'rgba(255,205,140,0.40)', toothLite: 'rgba(150,120,86,0.45)',
  },
  verdant: {     // Shrine of Taurus — mossy overgrown halls
    bgTop: '#060a04', bgMid: '#0a1006', bgBot: '#14220c',
    archNear: 'rgba(10,16,6,0.85)', archFar: 'rgba(16,26,10,0.7)',
    floorGlow: 'rgba(150,220,90,0.11)',
    rock: '#46523a', rockLite: '#6f8a5a', rockDark: '#1a2114',
    mortar: '#101407', stoneLite: '#96b478',
    rim: 'rgba(215,255,175,0.36)', toothLite: 'rgba(120,150,90,0.45)',
  },
  crystal: {     // Shrine of Gemini — cold blue-violet vaults
    bgTop: '#050711', bgMid: '#080b18', bgBot: '#111a34',
    archNear: 'rgba(8,10,20,0.85)', archFar: 'rgba(13,17,32,0.7)',
    floorGlow: 'rgba(120,170,255,0.12)',
    rock: '#3d4460', rockLite: '#67729e', rockDark: '#151827',
    mortar: '#0d0f1a', stoneLite: '#9aa8d8',
    rim: 'rgba(195,215,255,0.38)', toothLite: 'rgba(120,135,190,0.45)',
  },
  abyss: {       // Shrine of Cancer — the drowned deep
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

/** The conjurable block: a carved, framed panel with a proud bevel + rivets.
 *  Three variants (rivets + grain shift) kill the wallpaper repeat. */
function bakeBrick(variant: number, cracked: boolean): HTMLCanvasElement {
  const s = TILE
  const cv = document.createElement('canvas')
  cv.width = cv.height = s * TEX
  const x = cv.getContext('2d')!
  x.scale(TEX, TEX)
  const rnd = sol_noise(0x9b1 + variant * 77)
  const face = x.createLinearGradient(0, 0, s, s)
  face.addColorStop(0, C.orangeLite); face.addColorStop(0.55, C.orange); face.addColorStop(1, C.orangeDark)
  x.fillStyle = face; x.fillRect(0, 0, s, s)
  // mottled kiln grain
  for (let i = 0; i < 26; i++) {
    const d = rnd() - 0.5
    x.fillStyle = d > 0 ? `rgba(255,220,160,${d * 0.22})` : `rgba(70,30,4,${-d * 0.3})`
    x.fillRect((rnd() * (s - 2)) | 0, (rnd() * (s - 2)) | 0, 1.6, 1.6)
  }
  // proud cube bevel
  x.fillStyle = 'rgba(255,228,158,0.6)'; x.fillRect(0, 0, s, 2); x.fillRect(0, 0, 2, s)
  x.fillStyle = 'rgba(54,24,2,0.6)'; x.fillRect(0, s - 2, s, 2); x.fillRect(s - 2, 0, 2, s)
  // inset frame groove + inner sheen
  const f = 4.5
  x.strokeStyle = 'rgba(70,30,4,0.75)'; x.lineWidth = 1; x.strokeRect(f, f, s - 2 * f, s - 2 * f)
  x.strokeStyle = 'rgba(255,214,148,0.35)'; x.strokeRect(f + 1, f + 1, s - 2 * f - 2, s - 2 * f - 2)
  const sheen = x.createRadialGradient(s * 0.38, s * 0.34, 1, s * 0.5, s * 0.5, s * 0.62)
  sheen.addColorStop(0, 'rgba(255,224,152,0.32)'); sheen.addColorStop(1, 'rgba(255,180,90,0)')
  x.fillStyle = sheen; x.fillRect(f + 1, f + 1, s - 2 * f - 2, s - 2 * f - 2)
  // forged rivets, nudged per variant
  x.fillStyle = 'rgba(58,26,2,0.65)'
  const nud = (variant - 1) * 0.7
  for (const [cx, cy] of [[f + 2 + nud, f + 2], [s - f - 2, f + 2 + nud], [f + 2, s - f - 2 - nud], [s - f - 2 - nud, s - f - 2]]) {
    x.beginPath(); x.arc(cx, cy, 1, 0, Math.PI * 2); x.fill()
  }
  if (cracked) {
    x.strokeStyle = 'rgba(40,16,0,0.85)'; x.lineWidth = 1.6
    const j = variant * 1.3
    x.beginPath(); x.moveTo(s * 0.5 + j, 2); x.lineTo(s * 0.42, s * 0.4); x.lineTo(s * 0.6 - j, s * 0.6); x.lineTo(s * 0.5, s - 2); x.stroke()
    x.beginPath(); x.moveTo(s * 0.42, s * 0.4); x.lineTo(s * 0.18, s * 0.5 + j); x.stroke()
    x.beginPath(); x.moveTo(s * 0.6 - j, s * 0.6); x.lineTo(s * 0.84, s * 0.52); x.stroke()
  }
  return cv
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

/** Flat cel-shaded circular head/body part (the goblin skull, a foe's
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
