// games/bubble/art/item-sprites.ts
//
// TREATS, POWER-UPS, AND THINGS THAT FLY. Each treat and power-up is a small
// picture in a 16 x 16 square, drawn around its middle, bold enough to name
// at a glance: a raspberry, a pear, a chunk of comb, a jar of honey, a
// sunflower, a cup of royal jelly, a ball of golden pollen, the crown cake,
// a drop of honey, and the gem room's four gems (an amber teardrop, a dew
// pearl, a leaf-cut emerald, a hex-cut sapphire); and, for the power-ups, a
// nectar bell, a red clog with a winged heel, a pair of veined wings, a petal
// parasol, a four-leaf clover, a sprig of mint, a thistle head, a rose bud,
// a wax shield, a thunder flower, a dandelion clock. Power-ups bob and wear a
// ring of twinkles so they read as magic rather than food. A treat or
// power-up dropped by a pest beaten in a bee's wax shield lands with a
// wax-gold glint. Everything blinks in its last seconds.
//
// Projectiles: a hornet's stinger (a dark needle with a pale rim so it shows
// on any sky), a bee's own stinger (a dark tapered dart with a short amber
// trail), a spark (a white-hot core with crackling arms that change several
// times a second), and the wax moth's scales (pale flakes that tumble as they
// fly). The honey flood is a glossy ribbon along its trail.

import { FLOOD_LENGTH, HUSHBELL_ROUNDS, ITEM_BLINK, ITEM_FAMILY, LADDER_LARGE_GROWTH, PERK_STAGES } from '../engine/constants.js'
import type { FloodState, ItemEffect, ItemFamily, ItemState, PassiveKind, PlayerSlot, PowerUpKind, ProjectileState, TreatKind } from '../engine/types.js'
import { isDealtPowerUp } from '../engine/types.js'
import { drawBeeIcon } from './bee-sprite.js'
import { drawKeepsake } from './keepsake-sprites.js'
import {
  BEE_TEXT_COLORS, drawSceneText, PASSIVE_DISC, PASSIVE_DISC_RIM, PASSIVE_LOOKS, POWER_GOLD, SCENE_INK, sceneFont,
} from './palette.js'

/** Every prize is drawn this much larger than its 16-unit body: 20 units,
 *  about 17 CSS px on a phone, near the bee's own width. The body, and so
 *  every pickup, spawn and check, is unchanged. */
export const PRIZE_DRAW_SCALE = 1.25

const TAU = Math.PI * 2
const OUTLINE = 1.2
const HIGHLIGHT = 'rgba(255, 255, 255, 0.85)'
const LEAF = '#4fb83c'
const LEAF_DARK = '#1c4a12'
const STEM = '#6a4a22'
const HONEY = '#ffb21e'
const HONEY_LIGHT = '#ffe08a'
const HONEY_LINE = '#6e3b00'
const WAX = '#f7b733'
const WAX_LIGHT = '#ffdf86'
const WAX_LINE = '#6a3a05'
const TWINKLE = '#fffbe6'
const TWINKLE_LINE = 'rgba(90, 60, 10, 0.7)'

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, outline: string, width = OUTLINE): void {
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = width
  ctx.strokeStyle = outline
  ctx.stroke()
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
}

/** A soft four-pointed twinkle. */
function twinkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.quadraticCurveTo(x + size * 0.16, y - size * 0.16, x + size, y)
  ctx.quadraticCurveTo(x + size * 0.16, y + size * 0.16, x, y + size)
  ctx.quadraticCurveTo(x - size * 0.16, y + size * 0.16, x - size, y)
  ctx.quadraticCurveTo(x - size * 0.16, y - size * 0.16, x, y - size)
  ctx.closePath()
}

/** A pointed leaf from (x0, y0) to (x1, y1), `width` across at its widest. */
function leaf(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, width: number): void {
  const mx = (x0 + x1) / 2
  const my = (y0 + y1) / 2
  const dx = x1 - x0
  const dy = y1 - y0
  const length = Math.hypot(dx, dy) || 1
  const nx = (-dy / length) * width
  const ny = (dx / length) * width
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.quadraticCurveTo(mx + nx, my + ny, x1, y1)
  ctx.quadraticCurveTo(mx - nx, my - ny, x0, y0)
  ctx.closePath()
}

function dropPath(ctx: CanvasRenderingContext2D, top: number, bulbY: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(0, top)
  ctx.bezierCurveTo(r * 0.4, top + (bulbY - top) * 0.45, r, bulbY - r * 0.55, r, bulbY)
  ctx.bezierCurveTo(r, bulbY + r * 0.6, r * 0.55, bulbY + r, 0, bulbY + r)
  ctx.bezierCurveTo(-r * 0.55, bulbY + r, -r, bulbY + r * 0.6, -r, bulbY)
  ctx.bezierCurveTo(-r, bulbY - r * 0.55, -r * 0.4, top + (bulbY - top) * 0.45, 0, top)
  ctx.closePath()
}

function hexPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  ctx.closePath()
}

// ── treats (16 x 16, around (0, 0)) ──────────────────────────────────────

/** Each treat's main colour (§1.192): bright (L* ≥ 55 with chroma ≥ 35, or a
 *  pale one at L* ≥ 85 with chroma ≥ 12), no two alike (ΔE76 ≥ 10), each
 *  ΔE76 ≥ 20 from every HUSHBELL_COLOURS entry under normal, protan, deutan and
 *  tritan sight, and the five charms ≥ 20 apart from each other under all four
 *  (Machado severity 1). Picked by measure; the spec holds every floor. */
export const TREAT_FILLS: Readonly<Record<TreatKind, string>> = Object.freeze({
  berry: '#ff265b',
  pear: '#c7e830',
  honeycomb: '#dfb403',
  'honey-jar': '#f69725',
  sunflower: '#ffe02d',
  'royal-jelly': '#fddcfc',
  'golden-pollen': '#ffc600',
  'crown-cake': '#ff8fd8',
  'honey-drop': '#ffa400',
  amber: '#ff7812',
  'dew-pearl': '#d1f1ff',
  'leaf-emerald': '#3ff089',
  'sky-sapphire': '#8aa5ff',
  'golden-comb': '#ffd340',
  'clover-bun': '#ffb85a',
  'meadow-hamper': '#f2c171',
  'cherry-tart': '#fd3230',
  'apple-crate': '#ff5f20',
  'comb-square': '#fec953',
  'honey-barrel': '#db772f',
  'lily-cake': '#ffccdd',
  'lotus-platter': '#ff9ccf',
  'fig-bun': '#f5ac6c',
  'fig-basket': '#d8a04f',
  'moon-biscuit': '#fff1a2',
  'moon-tower': '#f0da7d',
  'raindrop-candy': '#36caff',
  'thunder-jar': '#6c7de4',
  'royal-tart': '#fd5fe9',
  'royal-feast': '#e0e3fb',
  acorn: '#e19839',
  hazelnut: '#c67b30',
  rosehip: '#fe4118',
  fig: '#ff82bc',
  plum: '#b656f7',
  peach: '#ff9d60',
  'amber-honey': '#ff8b00',
  'star-blossom': '#fff6d0',
  'charm-coral': '#f8663b',
  'charm-saffron': '#ffbe31',
  'charm-jade': '#47ffab',
  'charm-azure': '#7ac9ff',
  'charm-violet': '#c079ff',
})

const BERRY_SEEDS = [
  -2.9, -2.3, 0, -2.6, 2.9, -2.3,
  -4.3, 0.6, -1.45, 0.5, 1.45, 0.5, 4.3, 0.6,
  -2.9, 3.4, 0, 3.5, 2.9, 3.4,
  -1.45, 6.0, 1.45, 6.0,
]

function drawBerry(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(0, -5.2)
  ctx.bezierCurveTo(5, -6, 7, -1.4, 6.2, 2.4)
  ctx.bezierCurveTo(5.4, 6, 2.4, 7.8, 0, 7.8)
  ctx.bezierCurveTo(-2.4, 7.8, -5.4, 6, -6.2, 2.4)
  ctx.bezierCurveTo(-7, -1.4, -5, -6, 0, -5.2)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS.berry, '#5a0d1c')
  // The little round drupelets that make it a raspberry.
  ctx.strokeStyle = '#a3162e'
  ctx.lineWidth = 0.7
  ctx.fillStyle = '#ff6e92'
  for (let i = 0; i < BERRY_SEEDS.length; i += 2) {
    circle(ctx, BERRY_SEEDS[i], BERRY_SEEDS[i + 1], 1.45)
    ctx.fill()
    ctx.stroke()
  }
  ctx.fillStyle = HIGHLIGHT
  circle(ctx, -3.3, -2.8, 0.55)
  ctx.fill()
  circle(ctx, -4.7, 0.1, 0.55)
  ctx.fill()
  circle(ctx, -0.4, -3.1, 0.5)
  ctx.fill()
  // A star of sepals and a stalk.
  ctx.lineWidth = 1
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.62
    leaf(ctx, 0, -5.2, Math.cos(a) * 4.6, -5.2 + Math.sin(a) * 2.6 + 0.8, 0.9)
    fillStroke(ctx, LEAF, LEAF_DARK, 0.9)
  }
  ctx.strokeStyle = LEAF_DARK
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, -5.6)
  ctx.quadraticCurveTo(0.4, -7.4, 1.4, -8)
  ctx.stroke()
  ctx.lineCap = 'butt'
}

function drawPear(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = STEM
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, -5)
  ctx.quadraticCurveTo(0.2, -7, 1.2, -8.2)
  ctx.stroke()
  ctx.lineCap = 'butt'
  leaf(ctx, 1.0, -7.0, 5.6, -8.2, 1.5)
  fillStroke(ctx, LEAF, LEAF_DARK, 0.9)
  ctx.beginPath()
  ctx.moveTo(0, -5.6)
  ctx.bezierCurveTo(2.2, -5.6, 2.6, -2.6, 3.4, -0.8)
  ctx.bezierCurveTo(6.8, 1.4, 6.8, 7.6, 0, 7.6)
  ctx.bezierCurveTo(-6.8, 7.6, -6.8, 1.4, -3.4, -0.8)
  ctx.bezierCurveTo(-2.6, -2.6, -2.2, -5.6, 0, -5.6)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS.pear, '#3b4a10')
  ctx.fillStyle = '#f0b64a'
  ctx.beginPath()
  ctx.ellipse(2.6, 3.8, 2.2, 1.8, -0.3, 0, TAU)
  ctx.fill()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-2.7, 2.0, 1.0, 2.1, 0.2, 0, TAU)
  ctx.fill()
}

const COMB_CELLS = [-3.25, -1.7, 3.25, -1.7, 0, 3.9]

function drawHoneycomb(ctx: CanvasRenderingContext2D): void {
  // A drip hanging from the comb.
  dropPath(ctx, 4.6, 7.4, 1.5)
  fillStroke(ctx, HONEY, HONEY_LINE, 1)
  for (let i = 0; i < COMB_CELLS.length; i += 2) {
    hexPath(ctx, COMB_CELLS[i], COMB_CELLS[i + 1], 3.75)
    fillStroke(ctx, TREAT_FILLS.honeycomb, WAX_LINE)
    hexPath(ctx, COMB_CELLS[i], COMB_CELLS[i + 1] + 0.3, 2.2)
    ctx.fillStyle = '#e8870e'
    ctx.fill()
  }
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-4.4, -3.2, 0.9, 0.5, -0.5, 0, TAU)
  ctx.moveTo(3.0, -3.2)
  ctx.ellipse(2.1, -3.2, 0.9, 0.5, -0.5, 0, TAU)
  ctx.fill()
}

function drawHoneyJar(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-5.4, -2.4)
  ctx.quadraticCurveTo(-6.4, -2.4, -6.4, 0)
  ctx.lineTo(-6.4, 5.4)
  ctx.quadraticCurveTo(-6.4, 7.6, -4.2, 7.6)
  ctx.lineTo(4.2, 7.6)
  ctx.quadraticCurveTo(6.4, 7.6, 6.4, 5.4)
  ctx.lineTo(6.4, 0)
  ctx.quadraticCurveTo(6.4, -2.4, 5.4, -2.4)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['honey-jar'], HONEY_LINE)
  // The label, with a little hexagon.
  ctx.beginPath()
  ctx.ellipse(0, 2.8, 3.6, 2.6, 0, 0, TAU)
  fillStroke(ctx, '#fff4d6', HONEY_LINE, 0.8)
  hexPath(ctx, 0, 2.8, 1.5)
  ctx.lineWidth = 0.8
  ctx.strokeStyle = '#d0801a'
  ctx.stroke()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-4.7, 2.4, 0.7, 2.6, 0, 0, TAU)
  ctx.fill()
  // A cloth cap tied with string.
  ctx.beginPath()
  ctx.moveTo(-6.6, -2.2)
  ctx.quadraticCurveTo(-6.4, -6.8, 0, -7)
  ctx.quadraticCurveTo(6.4, -6.8, 6.6, -2.2)
  ctx.quadraticCurveTo(5.4, -1.0, 4.4, -2.2)
  ctx.quadraticCurveTo(3.3, -0.9, 2.2, -2.2)
  ctx.quadraticCurveTo(1.1, -0.9, 0, -2.2)
  ctx.quadraticCurveTo(-1.1, -0.9, -2.2, -2.2)
  ctx.quadraticCurveTo(-3.3, -0.9, -4.4, -2.2)
  ctx.quadraticCurveTo(-5.4, -1.0, -6.6, -2.2)
  ctx.closePath()
  fillStroke(ctx, '#ff4a6a', '#5a1410')
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(-3, -4.6, 0.7, 0, TAU)
  ctx.moveTo(1.4, -5.4)
  ctx.arc(0.7, -5.4, 0.7, 0, TAU)
  ctx.moveTo(4.3, -4.2)
  ctx.arc(3.6, -4.2, 0.7, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = '#5a1410'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(-6.2, -3.2)
  ctx.lineTo(6.2, -3.2)
  ctx.stroke()
}

function drawSunflower(ctx: CanvasRenderingContext2D): void {
  ctx.lineWidth = 0.9
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.3
    leaf(ctx, Math.cos(a) * 2.2, Math.sin(a) * 2.2, Math.cos(a) * 7.8, Math.sin(a) * 7.8, 1.6)
    fillStroke(ctx, TREAT_FILLS.sunflower, '#7a4c00', 0.9)
  }
  circle(ctx, 0, 0, 3.9)
  fillStroke(ctx, '#7a4320', '#3a1c08')
  ctx.fillStyle = '#4a2610'
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    const x = Math.cos(a) * 2.1
    const y = Math.sin(a) * 2.1
    ctx.moveTo(x + 0.55, y)
    ctx.arc(x, y, 0.55, 0, TAU)
  }
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 220, 160, 0.7)'
  ctx.beginPath()
  ctx.ellipse(-1.3, -1.5, 1.2, 0.6, -0.6, 0, TAU)
  ctx.fill()
}

function drawRoyalJelly(ctx: CanvasRenderingContext2D): void {
  // A wax cup...
  ctx.beginPath()
  ctx.moveTo(-6.4, 0.4)
  ctx.lineTo(6.4, 0.4)
  ctx.lineTo(4.2, 7.6)
  ctx.lineTo(-4.2, 7.6)
  ctx.closePath()
  fillStroke(ctx, WAX, WAX_LINE)
  ctx.strokeStyle = '#d88c14'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(-2.1, 0.8)
  ctx.lineTo(-1.6, 7.2)
  ctx.moveTo(2.1, 0.8)
  ctx.lineTo(1.6, 7.2)
  ctx.stroke()
  // ...heaped with pearly jelly.
  ctx.beginPath()
  ctx.moveTo(-6.0, 0.6)
  ctx.bezierCurveTo(-6.4, -3.6, -3.6, -5.6, -1.2, -5.4)
  ctx.quadraticCurveTo(0.4, -8.2, 2.0, -5.6)
  ctx.bezierCurveTo(4.6, -5.6, 6.6, -3.2, 6.0, 0.6)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['royal-jelly'], '#5e3f72')
  ctx.fillStyle = '#f6b4f2'
  ctx.beginPath()
  ctx.ellipse(2.6, -1.2, 2.8, 1.4, -0.2, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.ellipse(-2.6, -3.0, 1.4, 0.8, -0.5, 0, TAU)
  ctx.fill()
  ctx.fillStyle = TWINKLE
  ctx.strokeStyle = TWINKLE_LINE
  ctx.lineWidth = 0.6
  twinkle(ctx, 5.2, -6.4, 2)
  ctx.stroke()
  ctx.fill()
}

function drawGoldenPollen(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    const x = Math.cos(a) * 5
    const y = Math.sin(a) * 5
    ctx.moveTo(x + 1.6, y)
    ctx.arc(x, y, 1.6, 0, TAU)
  }
  ctx.fillStyle = TREAT_FILLS['golden-pollen']
  ctx.lineWidth = OUTLINE
  ctx.strokeStyle = '#7a5000'
  ctx.stroke()
  ctx.fill()
  circle(ctx, 0, 0, 5.2)
  ctx.fill()
  ctx.fillStyle = '#e8a01a'
  ctx.beginPath()
  ctx.arc(1.8, 1.6, 1.1, 0, TAU)
  ctx.moveTo(-0.9, 3.0)
  ctx.arc(-1.8, 3.0, 0.9, 0, TAU)
  ctx.moveTo(3.4, -1.6)
  ctx.arc(2.6, -1.6, 0.8, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#fff6c8'
  ctx.beginPath()
  ctx.ellipse(-1.8, -2.2, 1.7, 1.0, -0.5, 0, TAU)
  ctx.fill()
  ctx.fillStyle = TWINKLE
  ctx.strokeStyle = TWINKLE_LINE
  ctx.lineWidth = 0.6
  twinkle(ctx, 6.0, -5.8, 2.2)
  ctx.stroke()
  ctx.fill()
  twinkle(ctx, -6.2, 5.2, 1.5)
  ctx.stroke()
  ctx.fill()
}

function drawCrownCake(ctx: CanvasRenderingContext2D): void {
  // Sponge, a cream layer, pink icing dripping down.
  ctx.beginPath()
  ctx.moveTo(-7, 0)
  ctx.lineTo(7, 0)
  ctx.lineTo(7, 6.4)
  ctx.quadraticCurveTo(7, 7.8, 5.6, 7.8)
  ctx.lineTo(-5.6, 7.8)
  ctx.quadraticCurveTo(-7, 7.8, -7, 6.4)
  ctx.closePath()
  fillStroke(ctx, '#ffd08a', '#5a3214')
  ctx.fillStyle = '#fff6e4'
  ctx.fillRect(-6.4, 4, 12.8, 1.3)
  ctx.beginPath()
  ctx.moveTo(-7.4, 0.4)
  ctx.quadraticCurveTo(-7.4, -1.6, -5.4, -1.6)
  ctx.lineTo(5.4, -1.6)
  ctx.quadraticCurveTo(7.4, -1.6, 7.4, 0.4)
  ctx.lineTo(7.4, 2.0)
  ctx.quadraticCurveTo(6.6, 3.6, 5.8, 2.0)
  ctx.quadraticCurveTo(4.6, 1.2, 3.6, 2.4)
  ctx.quadraticCurveTo(2.6, 4.4, 1.6, 2.4)
  ctx.quadraticCurveTo(0, 1.0, -1.4, 2.2)
  ctx.quadraticCurveTo(-2.6, 3.8, -3.6, 2.2)
  ctx.quadraticCurveTo(-5, 1.2, -6, 2.6)
  ctx.quadraticCurveTo(-7.2, 3.4, -7.4, 2.0)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['crown-cake'], '#7a1f4a')
  // The little gold crown on top.
  ctx.beginPath()
  ctx.moveTo(-4, -1.4)
  ctx.lineTo(-4.6, -6.6)
  ctx.lineTo(-2.1, -4.0)
  ctx.lineTo(0, -7.8)
  ctx.lineTo(2.1, -4.0)
  ctx.lineTo(4.6, -6.6)
  ctx.lineTo(4, -1.4)
  ctx.closePath()
  ctx.lineJoin = 'round'
  fillStroke(ctx, '#ffd23c', '#6a4000')
  ctx.lineJoin = 'miter'
  ctx.fillStyle = '#e2334f'
  circle(ctx, 0, -3.3, 1)
  ctx.fill()
  ctx.fillStyle = '#7fd0ff'
  ctx.beginPath()
  ctx.arc(-2.6, -2.8, 0.6, 0, TAU)
  ctx.moveTo(3.2, -2.8)
  ctx.arc(2.6, -2.8, 0.6, 0, TAU)
  ctx.fill()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-4.8, -0.4, 1.4, 0.5, 0, 0, TAU)
  ctx.fill()
}

function drawHoneyDrop(ctx: CanvasRenderingContext2D): void {
  dropPath(ctx, -7.6, 2.2, 5.4)
  fillStroke(ctx, TREAT_FILLS['honey-drop'], HONEY_LINE)
  ctx.fillStyle = HONEY_LIGHT
  ctx.beginPath()
  ctx.ellipse(2.2, 4.6, 1.6, 1.0, -0.6, 0, TAU)
  ctx.fill()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-2.2, 1.6, 1.2, 2.5, 0.25, 0, TAU)
  ctx.fill()
}

// ── the gem room's gems ──────────────────────────────────────────────────

function drawAmber(ctx: CanvasRenderingContext2D): void {
  // A teardrop of old resin, glowing from inside, with a seed caught in it.
  dropPath(ctx, -7.2, 1.6, 5.8)
  fillStroke(ctx, TREAT_FILLS.amber, '#5e2800')
  ctx.fillStyle = '#ffb446'
  ctx.beginPath()
  ctx.ellipse(0.8, 2.8, 3.6, 3.4, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#7a3a06'
  ctx.beginPath()
  ctx.ellipse(1.6, 3.2, 1.1, 0.6, 0.6, 0, TAU)
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 244, 214, 0.9)'
  ctx.beginPath()
  ctx.arc(-1.8, 4.4, 0.55, 0, TAU)
  ctx.moveTo(3.85, 0.6)
  ctx.arc(3.4, 0.6, 0.45, 0, TAU)
  ctx.fill()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-2.6, 0.2, 0.9, 2.6, 0.3, 0, TAU)
  ctx.fill()
}

function drawDewPearl(ctx: CanvasRenderingContext2D): void {
  // A round pale pearl with a blush of colour round it and a bead of dew on top.
  circle(ctx, 0, 0.8, 6.4)
  fillStroke(ctx, TREAT_FILLS['dew-pearl'], '#4e5a80')
  ctx.fillStyle = '#a8dcff'
  ctx.beginPath()
  ctx.ellipse(1.6, 2.8, 4.2, 3.4, -0.5, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = 'rgba(244, 176, 216, 0.8)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(0, 0.8, 4.6, Math.PI * 0.15, Math.PI * 0.75)
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.ellipse(-2.2, -1.6, 1.8, 1.1, -0.6, 0, TAU)
  ctx.fill()
  dropPath(ctx, -7.8, -5.6, 1.6)
  fillStroke(ctx, '#bfe8ff', '#2e5a80', 0.8)
}

function drawLeafEmerald(ctx: CanvasRenderingContext2D): void {
  // Cut like a leaf: pointed at both ends, a table of light down its middle.
  leaf(ctx, -6.2, 6.2, 6.2, -6.2, 4.6)
  ctx.lineJoin = 'round'
  fillStroke(ctx, TREAT_FILLS['leaf-emerald'], '#0b4220')
  leaf(ctx, -3.2, 3.2, 3.2, -3.2, 2.2)
  fillStroke(ctx, '#c4ffdc', '#1a7a3e', 0.8)
  ctx.lineJoin = 'miter'
  ctx.strokeStyle = '#1a7a3e'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(-6.2, 6.2)
  ctx.lineTo(-3.2, 3.2)
  ctx.moveTo(6.2, -6.2)
  ctx.lineTo(3.2, -3.2)
  ctx.moveTo(-3.2, 3.2)
  ctx.lineTo(3.2, -3.2)
  ctx.stroke()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-2.4, -1.2, 1.6, 0.7, -0.8, 0, TAU)
  ctx.fill()
}

function drawSkySapphire(ctx: CanvasRenderingContext2D): void {
  // A hexagon cut: a flat table in the middle, a facet to each side.
  hexPath(ctx, 0, 0, 7.4)
  ctx.lineJoin = 'round'
  fillStroke(ctx, TREAT_FILLS['sky-sapphire'], '#0b2a66')
  hexPath(ctx, 0, 0, 3.9)
  fillStroke(ctx, '#dce4ff', '#1d5ab0', 0.8)
  ctx.lineJoin = 'miter'
  ctx.strokeStyle = '#1d5ab0'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    ctx.moveTo(Math.cos(a) * 3.9, Math.sin(a) * 3.9)
    ctx.lineTo(Math.cos(a) * 7.4, Math.sin(a) * 7.4)
  }
  ctx.stroke()
  ctx.fillStyle = '#b4c4ff'
  ctx.beginPath()
  ctx.moveTo(Math.cos(Math.PI / 6) * 3.9, Math.sin(Math.PI / 6) * 3.9)
  ctx.lineTo(Math.cos(Math.PI / 6) * 7.4, Math.sin(Math.PI / 6) * 7.4)
  ctx.lineTo(0, 7.4)
  ctx.lineTo(0, 3.9)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = TWINKLE
  ctx.strokeStyle = 'rgba(20, 60, 130, 0.7)'
  ctx.lineWidth = 0.6
  twinkle(ctx, -2.4, -2.6, 1.9)
  ctx.stroke()
  ctx.fill()
}

function drawTreatShape(ctx: CanvasRenderingContext2D, treat: TreatKind): void {
  switch (treat) {
    case 'berry': drawBerry(ctx); break
    case 'pear': drawPear(ctx); break
    case 'honeycomb': drawHoneycomb(ctx); break
    case 'honey-jar': drawHoneyJar(ctx); break
    case 'sunflower': drawSunflower(ctx); break
    case 'royal-jelly': drawRoyalJelly(ctx); break
    case 'golden-pollen': drawGoldenPollen(ctx); break
    case 'crown-cake': drawCrownCake(ctx); break
    case 'honey-drop': drawHoneyDrop(ctx); break
    case 'amber': drawAmber(ctx); break
    case 'dew-pearl': drawDewPearl(ctx); break
    case 'leaf-emerald': drawLeafEmerald(ctx); break
    case 'sky-sapphire': drawSkySapphire(ctx); break
    case 'golden-comb': drawGoldenComb(ctx); break
    case 'clover-bun': drawCloverBun(ctx); break
    case 'meadow-hamper': drawMeadowHamper(ctx); break
    case 'cherry-tart': drawCherryTart(ctx); break
    case 'apple-crate': drawAppleCrate(ctx); break
    case 'comb-square': drawCombSquare(ctx); break
    case 'honey-barrel': drawHoneyBarrel(ctx); break
    case 'lily-cake': drawLilyCake(ctx); break
    case 'lotus-platter': drawLotusPlatter(ctx); break
    case 'fig-bun': drawFigBun(ctx); break
    case 'fig-basket': drawFigBasket(ctx); break
    case 'moon-biscuit': drawMoonBiscuit(ctx); break
    case 'moon-tower': drawMoonTower(ctx); break
    case 'raindrop-candy': drawRaindropCandy(ctx); break
    case 'thunder-jar': drawThunderJar(ctx); break
    case 'royal-tart': drawRoyalTart(ctx); break
    case 'royal-feast': drawRoyalFeast(ctx); break
    case 'acorn': drawAcorn(ctx); break
    case 'hazelnut': drawHazelnut(ctx); break
    case 'rosehip': drawRosehip(ctx); break
    case 'fig': drawFig(ctx); break
    case 'plum': drawPlum(ctx); break
    case 'peach': drawPeach(ctx); break
    case 'amber-honey': drawAmberHoney(ctx); break
    case 'star-blossom': drawStarBlossom(ctx); break
    case 'charm-coral': drawCharmCoral(ctx); break
    case 'charm-saffron': drawCharmSaffron(ctx); break
    case 'charm-jade': drawCharmJade(ctx); break
    case 'charm-azure': drawCharmAzure(ctx); break
    case 'charm-violet': drawCharmViolet(ctx); break
    default: {
      const unhandled: never = treat
      void unhandled
    }
  }
}

/** The ink round the newer shapes. */
const SHAPE_INK = '#3a2408'

// ── the boss's treasure, the ladders' looks, the trophies, the charms ────

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.beginPath()
  ctx.rect(x, y, w, h)
}

function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, colour: string, width: number): void {
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x1, y1)
  ctx.lineWidth = width
  ctx.strokeStyle = colour
  ctx.stroke()
}

function shine(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, -0.4, 0, TAU)
  ctx.fill()
}

/** A world boss's treasure: a gleaming slab of golden comb, six cells, honey dripping from a corner. */
function drawGoldenComb(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-7, -4)
  ctx.lineTo(-4, -7)
  ctx.lineTo(7, -7)
  ctx.lineTo(7, 4)
  ctx.lineTo(4, 7)
  ctx.lineTo(-7, 7)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['golden-comb'], '#7a4a00')
  ctx.fillStyle = '#f0a010'
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      hexPath(ctx, -3.6 + col * 3.8 + row * 1.2, -2.4 + row * 4.4, 1.7)
      ctx.fill()
    }
  }
  dropPath(ctx, 5.6, 8.6, 1.3)
  fillStroke(ctx, HONEY, HONEY_LINE, 0.9)
  shine(ctx, -4.6, -4.4, 1.4, 0.6)
}

function bun(ctx: CanvasRenderingContext2D, fill: string): void {
  ctx.beginPath()
  ctx.moveTo(-7, 4)
  ctx.quadraticCurveTo(-7, -5, 0, -5)
  ctx.quadraticCurveTo(7, -5, 7, 4)
  ctx.closePath()
  fillStroke(ctx, fill, '#5a3208')
  box(ctx, -7, 4, 14, 2.6)
  fillStroke(ctx, '#f3d59a', '#5a3208', 0.9)
}

function drawCloverBun(ctx: CanvasRenderingContext2D): void {
  bun(ctx, TREAT_FILLS['clover-bun'])
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i - 1) * 1.2
    leaf(ctx, 0, -2, Math.cos(a) * 4, -2 + Math.sin(a) * 3.4, 1.6)
    fillStroke(ctx, '#56c23e', LEAF_DARK, 0.8)
  }
  shine(ctx, -4, -1, 1, 0.6)
}

function drawMeadowHamper(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.arc(0, -2, 5.6, Math.PI, 0)
  ctx.lineWidth = 1.6
  ctx.strokeStyle = '#6a4418'
  ctx.stroke()
  box(ctx, -7, -2, 14, 9)
  fillStroke(ctx, TREAT_FILLS['meadow-hamper'], '#5a3410')
  ctx.strokeStyle = '#9a6a2a'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  for (let y = 1; y < 7; y += 2.2) {
    ctx.moveTo(-6.6, y)
    ctx.lineTo(6.6, y)
  }
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-7, -2)
  ctx.lineTo(-3.4, 1.6)
  ctx.lineTo(0, -2)
  ctx.lineTo(3.4, 1.6)
  ctx.lineTo(7, -2)
  ctx.closePath()
  fillStroke(ctx, '#ff4a8a', '#6a1010', 0.8)
}

function tartShell(ctx: CanvasRenderingContext2D, fill: string): void {
  ctx.beginPath()
  ctx.moveTo(-7.4, 0)
  ctx.lineTo(7.4, 0)
  ctx.lineTo(5.6, 6)
  ctx.lineTo(-5.6, 6)
  ctx.closePath()
  fillStroke(ctx, '#e2b066', '#6a3c0c')
  ctx.beginPath()
  ctx.ellipse(0, 0, 7.2, 2.2, 0, 0, TAU)
  fillStroke(ctx, fill, '#5a0c18', 0.9)
}

function drawCherryTart(ctx: CanvasRenderingContext2D): void {
  tartShell(ctx, '#e8203c')
  for (const x of [-2.2, 2.4]) {
    circle(ctx, x, -2.4, 2.2)
    fillStroke(ctx, TREAT_FILLS['cherry-tart'], '#5a0610', 0.9)
  }
  line(ctx, -2.2, -4.4, 0.4, -7.4, '#3f8a2a', 1)
  line(ctx, 2.4, -4.4, 0.4, -7.4, '#3f8a2a', 1)
  shine(ctx, -3, -3.2, 0.6, 0.4)
}

function drawAppleCrate(ctx: CanvasRenderingContext2D): void {
  for (const [x, y] of [[-3.6, -2.2], [3.6, -2.2], [0, -4.4]]) {
    circle(ctx, x, y, 2.8)
    fillStroke(ctx, TREAT_FILLS['apple-crate'], '#5a0e06', 0.9)
  }
  box(ctx, -7, -1, 14, 8)
  fillStroke(ctx, '#d8964a', '#4a2a0a')
  line(ctx, -7, 3, 7, 3, '#4a2a0a', 0.8)
  line(ctx, -4, -1, -4, 7, '#4a2a0a', 0.7)
  line(ctx, 4, -1, 4, 7, '#4a2a0a', 0.7)
}

function drawCombSquare(ctx: CanvasRenderingContext2D): void {
  box(ctx, -6, -6, 12, 12)
  fillStroke(ctx, TREAT_FILLS['comb-square'], '#6a3c00')
  ctx.fillStyle = '#e88a10'
  for (let i = 0; i < 4; i++) {
    hexPath(ctx, i % 2 ? 2.6 : -2.6, i < 2 ? -2.6 : 2.6, 2)
    ctx.fill()
  }
  shine(ctx, -3.6, -4, 1.2, 0.5)
}

function drawHoneyBarrel(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-5, -7)
  ctx.quadraticCurveTo(-7.4, 0, -5, 7)
  ctx.lineTo(5, 7)
  ctx.quadraticCurveTo(7.4, 0, 5, -7)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['honey-barrel'], '#3e2006')
  line(ctx, -6.4, -3.4, 6.4, -3.4, '#5a5a62', 1.3)
  line(ctx, -6.4, 3.4, 6.4, 3.4, '#5a5a62', 1.3)
  dropPath(ctx, -7, -2.6, 1.8)
  fillStroke(ctx, HONEY, HONEY_LINE, 0.9)
}

function drawLilyCake(ctx: CanvasRenderingContext2D): void {
  box(ctx, -6.4, -1, 12.8, 7.6)
  fillStroke(ctx, TREAT_FILLS['lily-cake'], '#7a3a58')
  line(ctx, -6.4, 2.6, 6.4, 2.6, '#f080b0', 1.2)
  ctx.beginPath()
  ctx.ellipse(0, -2.4, 6, 2.4, 0, 0.3, TAU - 0.3)
  ctx.lineTo(0, -2.4)
  ctx.closePath()
  fillStroke(ctx, '#58b84a', '#1d4a14', 0.9)
  circle(ctx, 1.4, -4.6, 1.4)
  fillStroke(ctx, '#ffffff', '#7a3a58', 0.7)
}

function drawLotusPlatter(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.ellipse(0, 4.8, 7.6, 2.2, 0, 0, TAU)
  fillStroke(ctx, '#e8e2d8', '#5a524a')
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.55
    leaf(ctx, 0, 3.4, Math.cos(a) * 6.6, 3.4 + Math.sin(a) * 7.4, 1.9)
    fillStroke(ctx, i === 2 ? '#ff6ab8' : TREAT_FILLS['lotus-platter'], '#8a2a5a', 0.8)
  }
  circle(ctx, 0, 1.2, 1.3)
  fillStroke(ctx, '#ffe066', '#8a5a10', 0.6)
}

function drawFigBun(ctx: CanvasRenderingContext2D): void {
  bun(ctx, TREAT_FILLS['fig-bun'])
  ctx.beginPath()
  ctx.arc(0, -0.6, 3, 0, TAU)
  ctx.moveTo(1.6, -0.6)
  ctx.arc(0, -0.6, 1.6, 0, TAU * 0.8)
  ctx.lineWidth = 1.3
  ctx.strokeStyle = '#7a2a5a'
  ctx.stroke()
}

function fig(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath()
  ctx.moveTo(x, y - r * 1.3)
  ctx.quadraticCurveTo(x + r * 1.2, y - r * 0.2, x + r, y + r * 0.6)
  ctx.quadraticCurveTo(x, y + r * 1.4, x - r, y + r * 0.6)
  ctx.quadraticCurveTo(x - r * 1.2, y - r * 0.2, x, y - r * 1.3)
  ctx.closePath()
  fillStroke(ctx, fill, '#5a0a3a', 0.9)
}

function drawFigBasket(ctx: CanvasRenderingContext2D): void {
  fig(ctx, -3, -2.6, 2.6, '#ff6aa8')
  fig(ctx, 3, -2.6, 2.6, '#ff6aa8')
  fig(ctx, 0, -4.4, 2.6, '#ff6aa8')
  ctx.beginPath()
  ctx.moveTo(-7, -0.6)
  ctx.lineTo(7, -0.6)
  ctx.lineTo(5, 7)
  ctx.lineTo(-5, 7)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['fig-basket'], '#4a2c0c')
  line(ctx, -6, 3, 6, 3, '#7a5020', 0.8)
}

function moon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0.5, TAU - 0.5)
  ctx.quadraticCurveTo(x + r * 0.2, y, x + r * Math.cos(0.5), y + r * Math.sin(0.5))
  ctx.closePath()
  fillStroke(ctx, fill, '#6a5420', 0.9)
}

function drawMoonBiscuit(ctx: CanvasRenderingContext2D): void {
  moon(ctx, -0.6, 0, 6.6, TREAT_FILLS['moon-biscuit'])
  ctx.fillStyle = '#ffffff'
  for (const [x, y] of [[-4, -2], [-3.4, 2.6], [-1.2, -4.4], [-1.6, 4.4]]) {
    circle(ctx, x, y, 0.6)
    ctx.fill()
  }
}

function drawMoonTower(ctx: CanvasRenderingContext2D): void {
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    ctx.ellipse(0, 5 - i * 4.6, 6.4 - i, 2.2, 0, 0, TAU)
    fillStroke(ctx, i === 2 ? '#fffad8' : TREAT_FILLS['moon-tower'], '#6a5420', 0.9)
  }
  moon(ctx, 0, -6.4, 2.2, TREAT_FILLS['moon-biscuit'])
}

function drawRaindropCandy(ctx: CanvasRenderingContext2D): void {
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(side * 4, 0)
    ctx.lineTo(side * 7.6, -2.6)
    ctx.lineTo(side * 7.6, 2.6)
    ctx.closePath()
    fillStroke(ctx, '#ff9ad8', '#1e5a8a', 0.8)
  }
  dropPath(ctx, -5.4, 1.4, 4.2)
  fillStroke(ctx, TREAT_FILLS['raindrop-candy'], '#103e6a')
  shine(ctx, -1.6, 0, 0.9, 1.6)
}

function drawThunderJar(ctx: CanvasRenderingContext2D): void {
  box(ctx, -5.6, -4.6, 11.2, 12)
  fillStroke(ctx, TREAT_FILLS['thunder-jar'], '#141a34')
  box(ctx, -6.4, -7, 12.8, 2.6)
  fillStroke(ctx, '#d8dcec', '#2a2e3e', 0.9)
  ctx.beginPath()
  ctx.moveTo(1, -3)
  ctx.lineTo(-2.4, 1.6)
  ctx.lineTo(0.2, 1.6)
  ctx.lineTo(-1, 6)
  ctx.lineTo(2.8, 0.4)
  ctx.lineTo(0.2, 0.4)
  ctx.closePath()
  fillStroke(ctx, '#ffe23a', '#6a5000', 0.7)
}

function crown(ctx: CanvasRenderingContext2D, y: number, w: number): void {
  ctx.beginPath()
  ctx.moveTo(-w, y)
  ctx.lineTo(-w, y - w * 0.9)
  ctx.lineTo(-w * 0.5, y - w * 0.4)
  ctx.lineTo(0, y - w * 1.1)
  ctx.lineTo(w * 0.5, y - w * 0.4)
  ctx.lineTo(w, y - w * 0.9)
  ctx.lineTo(w, y)
  ctx.closePath()
  fillStroke(ctx, '#ffd23a', '#7a4a00', 0.8)
}

function drawRoyalTart(ctx: CanvasRenderingContext2D): void {
  tartShell(ctx, TREAT_FILLS['royal-tart'])
  crown(ctx, -1.6, 3.6)
}

function drawRoyalFeast(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.ellipse(0, 5.4, 7.8, 2, 0, 0, TAU)
  fillStroke(ctx, '#ffd04a', '#6a4a00')
  ctx.beginPath()
  ctx.moveTo(-6.6, 5)
  ctx.quadraticCurveTo(-6.6, -4.4, 0, -4.4)
  ctx.quadraticCurveTo(6.6, -4.4, 6.6, 5)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['royal-feast'], '#3a3e4a')
  shine(ctx, -3.2, -0.6, 1, 2)
  crown(ctx, -4.2, 2.6)
}

// The trophy ladder: eight things a bee is given for a defeat without a pop.

function drawAcorn(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-5, -1)
  ctx.quadraticCurveTo(-5, 7, 0, 7.6)
  ctx.quadraticCurveTo(5, 7, 5, -1)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS.acorn, '#4a2a08')
  ctx.beginPath()
  ctx.moveTo(-6.4, -0.6)
  ctx.quadraticCurveTo(-6, -6, 0, -6)
  ctx.quadraticCurveTo(6, -6, 6.4, -0.6)
  ctx.closePath()
  fillStroke(ctx, '#a8703a', '#3a2006')
  line(ctx, 0, -6, 1, -8, '#3a2006', 1.3)
  shine(ctx, -2.4, 2.4, 0.9, 1.8)
}

function drawHazelnut(ctx: CanvasRenderingContext2D): void {
  circle(ctx, 0, 1.6, 5.6)
  fillStroke(ctx, TREAT_FILLS.hazelnut, '#3e1e06')
  ctx.beginPath()
  ctx.moveTo(-6, -1.6)
  for (let i = 0; i <= 6; i++) ctx.lineTo(-6 + i * 2, i % 2 ? -7 : -3)
  ctx.lineTo(6, -1.6)
  ctx.closePath()
  fillStroke(ctx, '#7ab84a', '#2a4a10')
  shine(ctx, -2.2, 2, 1.2, 1.8)
}

function drawRosehip(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.ellipse(0, 1.6, 4.6, 6, 0, 0, TAU)
  fillStroke(ctx, TREAT_FILLS.rosehip, '#5a1000')
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.5
    leaf(ctx, 0, -4.2, Math.cos(a) * 3.6, -4.2 + Math.sin(a) * 3.6, 0.8)
    fillStroke(ctx, '#3a8a2a', LEAF_DARK, 0.7)
  }
  shine(ctx, -1.8, 0, 1, 2)
}

function drawFig(ctx: CanvasRenderingContext2D): void {
  fig(ctx, 0, 0.4, 5.6, TREAT_FILLS.fig)
  line(ctx, 0, -6.6, 0.8, -8.4, '#3a5a14', 1.4)
  ctx.fillStyle = '#ffd2e4'
  circle(ctx, 0, 3.4, 1.6)
  ctx.fill()
  shine(ctx, -2.4, -0.4, 0.9, 1.8)
}

function drawPlum(ctx: CanvasRenderingContext2D): void {
  circle(ctx, 0, 1, 6.2)
  fillStroke(ctx, TREAT_FILLS.plum, '#1c0e4a')
  ctx.beginPath()
  ctx.moveTo(0, -5)
  ctx.quadraticCurveTo(-1.4, 1, 0, 7)
  ctx.lineWidth = 0.9
  ctx.strokeStyle = '#2e1a7a'
  ctx.stroke()
  leaf(ctx, 0.4, -5, 5.4, -7.4, 1.4)
  fillStroke(ctx, LEAF, LEAF_DARK, 0.8)
  shine(ctx, -3, -1, 1.1, 2)
}

function drawPeach(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(0, -4.4)
  ctx.bezierCurveTo(-7.6, -7, -8.6, 6, 0, 7.4)
  ctx.bezierCurveTo(8.6, 6, 7.6, -7, 0, -4.4)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS.peach, '#7a2a10')
  ctx.beginPath()
  ctx.moveTo(0, -4.4)
  ctx.quadraticCurveTo(2, 1.4, 0.6, 7)
  ctx.lineWidth = 0.9
  ctx.strokeStyle = '#d05a3a'
  ctx.stroke()
  leaf(ctx, 0, -4.4, -4.8, -7.6, 1.4)
  fillStroke(ctx, LEAF, LEAF_DARK, 0.8)
  ctx.fillStyle = 'rgba(255, 90, 90, 0.45)'
  circle(ctx, 3, 2, 2.6)
  ctx.fill()
}

function drawAmberHoney(ctx: CanvasRenderingContext2D): void {
  hexPath(ctx, 0, 0, 7.4)
  fillStroke(ctx, TREAT_FILLS['amber-honey'], '#4a2200')
  hexPath(ctx, 0, 0, 4.4)
  fillStroke(ctx, '#ffd23a', '#9a4a00', 0.8)
  ctx.beginPath()
  ctx.moveTo(0, -7.4)
  ctx.lineTo(0, -4.4)
  ctx.moveTo(0, 7.4)
  ctx.lineTo(0, 4.4)
  ctx.lineWidth = 0.7
  ctx.strokeStyle = '#9a4a00'
  ctx.stroke()
  ctx.fillStyle = '#fff2b0'
  twinkle(ctx, -1.6, -1.6, 1.8)
  ctx.fill()
}

function drawStarBlossom(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 ? 3.2 : 7.6
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['star-blossom'], '#8a6a10')
  circle(ctx, 0, 0, 2.4)
  fillStroke(ctx, '#ff9a1a', '#8a5000', 0.8)
  ctx.fillStyle = '#ffffff'
  twinkle(ctx, 4.6, -4.6, 1.6)
  ctx.fill()
}

// The round's charms: bright, each its own shape, on a little loop.

const CHARM_LOOP = '#f2f2f2'

function charmLoop(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.arc(0, -6.6, 1.3, 0, TAU)
  ctx.lineWidth = 1
  ctx.strokeStyle = CHARM_LOOP
  ctx.stroke()
}

function charmSparkle(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#ffffff'
  twinkle(ctx, 4.4, -3.6, 1.6)
  ctx.fill()
}

function drawCharmCoral(ctx: CanvasRenderingContext2D): void {
  charmLoop(ctx)
  ctx.beginPath()
  ctx.moveTo(0, 7)
  ctx.lineTo(0, -5.2)
  ctx.moveTo(0, 2)
  ctx.lineTo(-4.6, -2.6)
  ctx.moveTo(0, -0.6)
  ctx.lineTo(4.4, -4.2)
  ctx.moveTo(-2.4, -0.4)
  ctx.lineTo(-2.4, -5)
  ctx.lineCap = 'round'
  ctx.lineWidth = 3.4
  ctx.strokeStyle = '#7a1a10'
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.strokeStyle = TREAT_FILLS['charm-coral']
  ctx.stroke()
  ctx.lineCap = 'butt'
  charmSparkle(ctx)
}

function drawCharmSaffron(ctx: CanvasRenderingContext2D): void {
  charmLoop(ctx)
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 6
    leaf(ctx, 0, 0.6, Math.cos(a) * 6.4, 0.6 + Math.sin(a) * 6.4, 1.8)
    fillStroke(ctx, TREAT_FILLS['charm-saffron'], '#7a4a00', 0.8)
  }
  circle(ctx, 0, 0.6, 1.8)
  fillStroke(ctx, '#e04a10', '#5a1400', 0.7)
  charmSparkle(ctx)
}

function drawCharmJade(ctx: CanvasRenderingContext2D): void {
  charmLoop(ctx)
  ctx.beginPath()
  ctx.arc(0, 0.6, 6, 0, TAU)
  ctx.moveTo(2.2, 0.6)
  ctx.arc(0, 0.6, 2.2, 0, TAU, true)
  fillStroke(ctx, TREAT_FILLS['charm-jade'], '#0e4a2a')
  ctx.beginPath()
  ctx.arc(0, 0.6, 4.1, Math.PI * 1.1, Math.PI * 1.6)
  ctx.lineWidth = 0.9
  ctx.strokeStyle = '#e4fff0'
  ctx.stroke()
  charmSparkle(ctx)
}

function drawCharmAzure(ctx: CanvasRenderingContext2D): void {
  charmLoop(ctx)
  ctx.beginPath()
  ctx.moveTo(0, -5.2)
  ctx.lineTo(4.6, 0)
  ctx.lineTo(0, 7.4)
  ctx.lineTo(-4.6, 0)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['charm-azure'], '#0a2a6a')
  ctx.beginPath()
  ctx.moveTo(-4.6, 0)
  ctx.lineTo(4.6, 0)
  ctx.moveTo(0, -5.2)
  ctx.lineTo(0, 7.4)
  ctx.lineWidth = 0.6
  ctx.strokeStyle = '#eaf6ff'
  ctx.stroke()
  charmSparkle(ctx)
}

function drawCharmViolet(ctx: CanvasRenderingContext2D): void {
  charmLoop(ctx)
  ctx.beginPath()
  ctx.moveTo(-5.6, -2)
  ctx.lineTo(-3, -5.2)
  ctx.lineTo(3, -5.2)
  ctx.lineTo(5.6, -2)
  ctx.lineTo(0, 7.2)
  ctx.closePath()
  fillStroke(ctx, TREAT_FILLS['charm-violet'], '#3a1478')
  ctx.beginPath()
  ctx.moveTo(-5.6, -2)
  ctx.lineTo(5.6, -2)
  ctx.moveTo(-1.4, -5.2)
  ctx.lineTo(0, 7.2)
  ctx.lineTo(1.4, -5.2)
  ctx.lineWidth = 0.6
  ctx.strokeStyle = '#e8d8ff'
  ctx.stroke()
  charmSparkle(ctx)
}

// ── power-ups ────────────────────────────────────────────────────────────

function drawNectar(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = LEAF_DARK
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, 3.6)
  ctx.quadraticCurveTo(-0.6, 6, 0.4, 8)
  ctx.stroke()
  ctx.lineCap = 'butt'
  leaf(ctx, 0.2, 6.4, 5.4, 4.6, 1.2)
  fillStroke(ctx, LEAF, LEAF_DARK, 0.9)
  // A bell-shaped bloom, open to the sky, brimming with nectar.
  ctx.beginPath()
  ctx.moveTo(-6.2, -3.4)
  ctx.lineTo(-4.4, -2.0)
  ctx.lineTo(-3.0, -4.0)
  ctx.lineTo(-1.2, -2.4)
  ctx.lineTo(0, -4.4)
  ctx.lineTo(1.2, -2.4)
  ctx.lineTo(3.0, -4.0)
  ctx.lineTo(4.4, -2.0)
  ctx.lineTo(6.2, -3.4)
  ctx.bezierCurveTo(6.2, 1.6, 3.4, 4.4, 0, 4.4)
  ctx.bezierCurveTo(-3.4, 4.4, -6.2, 1.6, -6.2, -3.4)
  ctx.closePath()
  ctx.lineJoin = 'round'
  fillStroke(ctx, '#ff6fb3', '#6a0f42')
  ctx.lineJoin = 'miter'
  ctx.fillStyle = '#c33b84'
  ctx.beginPath()
  ctx.ellipse(0, -2.4, 4.4, 1.3, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#ffc93a'
  ctx.beginPath()
  ctx.ellipse(0, -2.3, 3.0, 0.8, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-3.6, 0.4, 0.8, 1.6, 0.4, 0, TAU)
  ctx.fill()
  dropPath(ctx, -8.4, -6.0, 1.7)
  fillStroke(ctx, HONEY, HONEY_LINE, 0.9)
}

/** A heart-shaped clover leaf pointing out along +y from (0, 0). */
function cloverLeaf(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(-1.6, 0.4, -4.2, 2.2, -3.6, 4.4)
  ctx.bezierCurveTo(-3.2, 5.8, -1, 6.0, 0, 4.4)
  ctx.bezierCurveTo(1, 6.0, 3.2, 5.8, 3.6, 4.4)
  ctx.bezierCurveTo(4.2, 2.2, 1.6, 0.4, 0, 0)
  ctx.closePath()
}

function drawClover(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#2a6a1c'
  ctx.lineWidth = 1.5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, -0.6)
  ctx.quadraticCurveTo(0.6, 4, 3.2, 7.8)
  ctx.stroke()
  ctx.lineCap = 'butt'
  for (let i = 0; i < 4; i++) {
    ctx.save()
    ctx.translate(0, -1)
    ctx.rotate(Math.PI / 4 + (i * Math.PI) / 2)
    cloverLeaf(ctx)
    fillStroke(ctx, '#4cc44a', '#123e0e', 1.1)
    ctx.strokeStyle = '#b4ee98'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.moveTo(-1.4, 3.4)
    ctx.lineTo(0, 2.0)
    ctx.lineTo(1.4, 3.4)
    ctx.stroke()
    ctx.restore()
  }
  ctx.fillStyle = '#2a6a1c'
  circle(ctx, 0, -1, 0.9)
  ctx.fill()
}

function drawMint(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#1d6a44'
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0.4, 8)
  ctx.quadraticCurveTo(-0.6, 2, 0.2, -4.8)
  ctx.stroke()
  ctx.lineCap = 'butt'
  const mint = '#7fe3b4'
  const line = '#14553a'
  leaf(ctx, 0, 3.0, -7.0, -2.6, 3)
  fillStroke(ctx, mint, line)
  leaf(ctx, 0.2, 1.6, 6.8, -4.4, 3)
  fillStroke(ctx, mint, line)
  leaf(ctx, 0.2, -3.6, 0.8, -8.2, 1.8)
  fillStroke(ctx, mint, line)
  ctx.strokeStyle = '#e2fff2'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(-0.8, 2.4)
  ctx.lineTo(-5.4, -1.4)
  ctx.moveTo(1.0, 1.0)
  ctx.lineTo(5.2, -3.2)
  ctx.stroke()
  // A cool glint: mint is fresh.
  ctx.fillStyle = '#e8fbff'
  ctx.strokeStyle = 'rgba(20, 90, 110, 0.7)'
  ctx.lineWidth = 0.6
  twinkle(ctx, 5.0, 3.8, 2.2)
  ctx.stroke()
  ctx.fill()
}

function drawWaxShield(ctx: CanvasRenderingContext2D): void {
  hexPath(ctx, 0, 0, 7.6)
  ctx.lineJoin = 'round'
  fillStroke(ctx, WAX, WAX_LINE, 1.4)
  hexPath(ctx, 0, 0.3, 4.9)
  fillStroke(ctx, WAX_LIGHT, '#d08a14', 0.9)
  hexPath(ctx, 0, 0.3, 2.1)
  fillStroke(ctx, '#ffb72a', '#b87008', 0.8)
  ctx.lineJoin = 'miter'
  ctx.strokeStyle = HIGHLIGHT
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-5.6, -1.6)
  ctx.lineTo(-5.6, -3.0)
  ctx.lineTo(-3.2, -4.6)
  ctx.stroke()
  ctx.lineCap = 'butt'
}

function drawThunderFlower(ctx: CanvasRenderingContext2D, time: number): void {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU - Math.PI / 2
    leaf(ctx, Math.cos(a) * 1.4, Math.sin(a) * 1.4, Math.cos(a) * 7.8, Math.sin(a) * 7.8, 2.0)
    fillStroke(ctx, '#7a6cff', '#1f1868', 1)
  }
  circle(ctx, 0, 0, 3.6)
  fillStroke(ctx, '#2f2690', '#140e48', 1)
  ctx.beginPath()
  ctx.moveTo(0.9, -3.4)
  ctx.lineTo(-1.9, 0.5)
  ctx.lineTo(-0.1, 0.5)
  ctx.lineTo(-1.0, 3.4)
  ctx.lineTo(1.9, -0.7)
  ctx.lineTo(0.2, -0.7)
  ctx.lineTo(1.4, -3.4)
  ctx.closePath()
  ctx.lineJoin = 'round'
  fillStroke(ctx, '#ffe74a', '#6a4a00', 0.7)
  ctx.lineJoin = 'miter'
  // A crackle that jumps from petal to petal.
  const tick = Math.floor(time * 8)
  const a = (tick % 6) * (TAU / 6) - Math.PI / 2 + TAU / 12
  const x = Math.cos(a) * 7.2
  const y = Math.sin(a) * 7.2
  ctx.strokeStyle = '#fff59a'
  ctx.lineWidth = 0.9
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x * 0.7, y * 0.7)
  ctx.lineTo(x * 0.85 + 1, y * 0.85 - 0.8)
  ctx.lineTo(x, y)
  ctx.stroke()
  ctx.lineCap = 'butt'
}

function drawDandelion(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.strokeStyle = '#3f8a2c'
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-0.6, 8)
  ctx.quadraticCurveTo(0.6, 4, 0, 0)
  ctx.stroke()
  ctx.lineCap = 'butt'
  // The clock: a scalloped white puff of seeds.
  ctx.beginPath()
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    const x = Math.cos(a) * 5.2
    const y = -3 + Math.sin(a) * 5.2
    ctx.moveTo(x + 1.7, y)
    ctx.arc(x, y, 1.7, 0, TAU)
  }
  ctx.fillStyle = '#ffffff'
  ctx.lineWidth = 1
  ctx.strokeStyle = '#6e7088'
  ctx.stroke()
  ctx.fill()
  circle(ctx, 0, -3, 5.4)
  ctx.fill()
  ctx.strokeStyle = '#c6c8d8'
  ctx.lineWidth = 0.6
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.2
    ctx.moveTo(Math.cos(a) * 1.2, -3 + Math.sin(a) * 1.2)
    ctx.lineTo(Math.cos(a) * 5, -3 + Math.sin(a) * 5)
  }
  ctx.stroke()
  ctx.fillStyle = '#9a8a5a'
  circle(ctx, 0, -3, 1.2)
  ctx.fill()
  // One seed already drifting off.
  const drift = (time * 0.6) % 1
  const sx = 4.6 + drift * 3
  const sy = -7.4 - drift * 2.4
  ctx.strokeStyle = '#6e7088'
  ctx.lineWidth = 0.6
  ctx.beginPath()
  ctx.moveTo(sx, sy + 1.6)
  ctx.lineTo(sx, sy)
  ctx.moveTo(sx - 1.2, sy - 0.6)
  ctx.lineTo(sx, sy)
  ctx.lineTo(sx + 1.2, sy - 0.6)
  ctx.moveTo(sx, sy)
  ctx.lineTo(sx, sy - 1.2)
  ctx.stroke()
}

const CLOG_LINE = '#5a0e0a'

function drawShoe(ctx: CanvasRenderingContext2D): void {
  // A little red clog, toe to the right, with a white toe-cap and a tiny
  // wing laced at its heel.
  leaf(ctx, -5.4, -2.6, -8.0, -7.6, 1.7)
  fillStroke(ctx, '#ffffff', CLOG_LINE, 0.8)
  leaf(ctx, -4.6, -2.8, -5.2, -7.8, 1.3)
  fillStroke(ctx, '#ffffff', CLOG_LINE, 0.8)
  ctx.beginPath()
  ctx.moveTo(-6.4, 5.6)
  ctx.lineTo(5.6, 5.6)
  ctx.quadraticCurveTo(7.8, 5.4, 7.4, 2.6)
  ctx.quadraticCurveTo(6.6, -0.6, 2.4, -1.2)
  ctx.lineTo(-1.6, -3.4)
  ctx.quadraticCurveTo(-4.2, -4.6, -6.2, -3.0)
  ctx.quadraticCurveTo(-7.2, 1, -6.4, 5.6)
  ctx.closePath()
  ctx.lineJoin = 'round'
  fillStroke(ctx, '#d8342c', CLOG_LINE)
  ctx.beginPath()
  ctx.moveTo(3.2, 5.0)
  ctx.quadraticCurveTo(7.2, 5.2, 6.8, 2.6)
  ctx.quadraticCurveTo(6.2, 0.2, 3.4, -0.6)
  ctx.quadraticCurveTo(2.0, 2.2, 3.2, 5.0)
  ctx.closePath()
  fillStroke(ctx, '#fff6ea', CLOG_LINE, 0.9)
  ctx.lineJoin = 'miter'
  ctx.strokeStyle = '#7a1c14'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(-5.8, 4.7)
  ctx.lineTo(4.4, 4.7)
  ctx.stroke()
  ctx.fillStyle = CLOG_LINE
  ctx.beginPath()
  ctx.ellipse(-3.9, -3.5, 2.3, 0.8, 0.3, 0, TAU)
  ctx.fill()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-3.2, 0.8, 1.6, 0.8, -0.2, 0, TAU)
  ctx.fill()
}

const WING_FILL = 'rgba(236, 248, 255, 0.88)'
const WING_LINE = '#2e4e72'
const WING_VEIN = 'rgba(84, 136, 190, 0.9)'

function drawWings(ctx: CanvasRenderingContext2D): void {
  // A pair of veined wings spread from a golden bead: a big forewing and a
  // small hindwing on each side.
  for (let side = -1; side <= 1; side += 2) {
    ctx.save()
    ctx.translate(side * 0.6, 1.6)
    ctx.scale(side, 1)
    ctx.beginPath()
    ctx.moveTo(0, 0.4)
    ctx.bezierCurveTo(2.4, 0.8, 6.4, 1.6, 5.8, 4.4)
    ctx.bezierCurveTo(5.0, 6.4, 1.6, 4.4, 0, 0.4)
    ctx.closePath()
    fillStroke(ctx, WING_FILL, WING_LINE, 1)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(1.2, -4.8, 6.8, -8.2, 8.2, -5.6)
    ctx.bezierCurveTo(9.0, -3.4, 5.0, -0.4, 0, 0)
    ctx.closePath()
    fillStroke(ctx, WING_FILL, WING_LINE, 1)
    ctx.strokeStyle = WING_VEIN
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.moveTo(0.6, -0.6)
    ctx.quadraticCurveTo(4.4, -4.4, 7.4, -5.4)
    ctx.moveTo(3.2, -2.4)
    ctx.lineTo(5.6, -1.6)
    ctx.moveTo(1.2, 1.2)
    ctx.lineTo(4.6, 3.4)
    ctx.stroke()
    ctx.restore()
  }
  circle(ctx, 0, 1.6, 1.7)
  fillStroke(ctx, HONEY, HONEY_LINE, 0.9)
}

const PARASOL = '#ff8fc8'
const PARASOL_SHADE = '#e0559c'
const PARASOL_LINE = '#6a1440'

function drawUmbrella(ctx: CanvasRenderingContext2D): void {
  // A petal parasol: a pink dome of five petals on a curled stem.
  ctx.strokeStyle = STEM
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, -1)
  ctx.lineTo(0, 5.6)
  ctx.quadraticCurveTo(0.2, 8.2, -2.2, 7.6)
  ctx.quadraticCurveTo(-3.4, 7.0, -2.6, 6.0)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.beginPath()
  ctx.moveTo(-7.6, -1)
  ctx.bezierCurveTo(-7.2, -9, 7.2, -9, 7.6, -1)
  for (let i = 0; i < 5; i++) {
    const from = 7.6 - i * 3.04
    ctx.quadraticCurveTo(from - 1.52, 1.0, from - 3.04, -1)
  }
  ctx.closePath()
  ctx.lineJoin = 'round'
  fillStroke(ctx, PARASOL, PARASOL_LINE)
  ctx.lineJoin = 'miter'
  ctx.strokeStyle = PARASOL_SHADE
  ctx.lineWidth = 0.8
  ctx.beginPath()
  for (let i = 1; i < 5; i++) {
    const x = 7.6 - i * 3.04
    ctx.moveTo(0, -7)
    ctx.quadraticCurveTo(x * 0.7, -4.6, x, -1.2)
  }
  ctx.stroke()
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-3.4, -5.0, 1.9, 0.8, -0.45, 0, TAU)
  ctx.fill()
  ctx.fillStyle = PARASOL_SHADE
  circle(ctx, 0, -7.4, 1.1)
  ctx.fill()
}

function drawThistle(ctx: CanvasRenderingContext2D): void {
  // A thistle head: a purple tuft on a scaly green cup with three spikes.
  ctx.strokeStyle = '#2f6a1e'
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0.4, 8)
  ctx.quadraticCurveTo(-0.4, 6, 0, 4.4)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-3.8, 2.0)
  ctx.lineTo(-7.8, 0.6)
  ctx.lineTo(-3.6, 3.6)
  ctx.closePath()
  ctx.moveTo(3.8, 2.0)
  ctx.lineTo(7.8, 0.6)
  ctx.lineTo(3.6, 3.6)
  ctx.closePath()
  ctx.moveTo(-2.4, 4.6)
  ctx.lineTo(-5.6, 7.6)
  ctx.lineTo(-1.0, 5.4)
  ctx.closePath()
  fillStroke(ctx, '#d4ee8a', '#2f5a14', 0.9)
  ctx.beginPath()
  ctx.moveTo(-4.4, -0.4)
  ctx.lineTo(-5.6, -5.0)
  ctx.lineTo(-3.6, -3.6)
  ctx.lineTo(-3.0, -7.4)
  ctx.lineTo(-1.4, -4.6)
  ctx.lineTo(0, -8.2)
  ctx.lineTo(1.4, -4.6)
  ctx.lineTo(3.0, -7.4)
  ctx.lineTo(3.6, -3.6)
  ctx.lineTo(5.6, -5.0)
  ctx.lineTo(4.4, -0.4)
  ctx.closePath()
  fillStroke(ctx, '#a64ad8', '#3e0f5e')
  ctx.strokeStyle = '#d8a2f4'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(-2.2, -1)
  ctx.lineTo(-2.8, -4.6)
  ctx.moveTo(0, -1.2)
  ctx.lineTo(0, -5.6)
  ctx.moveTo(2.2, -1)
  ctx.lineTo(2.8, -4.6)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(0, 2.0, 4.4, 3.4, 0, 0, TAU)
  fillStroke(ctx, '#5aa83a', '#1f4a10')
  ctx.lineJoin = 'miter'
  ctx.strokeStyle = '#2f6a1e'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(-3.4, 0.2)
  ctx.lineTo(0.6, 4.8)
  ctx.moveTo(-0.6, -0.8)
  ctx.lineTo(3.6, 3.8)
  ctx.moveTo(3.4, 0.2)
  ctx.lineTo(-0.6, 4.8)
  ctx.moveTo(0.6, -0.8)
  ctx.lineTo(-3.6, 3.8)
  ctx.stroke()
}

function drawRose(ctx: CanvasRenderingContext2D): void {
  // A red rose bud, still closed, held by its sepals on a leafy stem.
  ctx.strokeStyle = '#2f6a1e'
  ctx.lineWidth = 1.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(1.2, 8)
  ctx.quadraticCurveTo(-0.6, 5, 0, 2)
  ctx.stroke()
  ctx.lineCap = 'butt'
  leaf(ctx, 0.2, 5.4, 5.6, 3.6, 1.6)
  fillStroke(ctx, LEAF, LEAF_DARK, 0.9)
  ctx.beginPath()
  ctx.moveTo(0, -7.6)
  ctx.bezierCurveTo(4.4, -6.4, 5.8, -1.4, 3.2, 1.6)
  ctx.quadraticCurveTo(0, 3.4, -3.2, 1.6)
  ctx.bezierCurveTo(-5.8, -1.4, -4.4, -6.4, 0, -7.6)
  ctx.closePath()
  fillStroke(ctx, '#e0283c', '#560a14')
  ctx.strokeStyle = '#9e1228'
  ctx.lineWidth = 0.9
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-2.2, -4.6)
  ctx.quadraticCurveTo(0.8, -6.2, 2.4, -3.0)
  ctx.moveTo(-3.2, -1.2)
  ctx.quadraticCurveTo(0.2, -2.6, 3.4, -0.8)
  ctx.moveTo(0.4, -6.6)
  ctx.quadraticCurveTo(-1.4, -3.6, 0.6, -1.8)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.fillStyle = HIGHLIGHT
  ctx.beginPath()
  ctx.ellipse(-2.6, -3.2, 0.8, 1.6, 0.3, 0, TAU)
  ctx.fill()
  leaf(ctx, 0, 2.4, -4.4, -0.8, 1.2)
  fillStroke(ctx, LEAF, LEAF_DARK, 0.9)
  leaf(ctx, 0, 2.4, 4.4, -0.6, 1.2)
  fillStroke(ctx, LEAF, LEAF_DARK, 0.9)
}

/** The waggle compass: an amber comb hexagon with a cream face, four bold
 *  stinger points, and a stinger needle that waggles on `time`. */
export function drawWaggleCompass(ctx: CanvasRenderingContext2D, time: number): void {
  const t = Number.isFinite(time) ? time : 0
  ctx.fillStyle = '#2a1a06'
  ctx.strokeStyle = SHAPE_INK
  ctx.lineWidth = 0.8
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    ctx.beginPath()
    ctx.moveTo(c * 8.4, s * 8.4)
    ctx.lineTo(c * 5 - s * 1.5, s * 5 + c * 1.5)
    ctx.lineTo(c * 5 + s * 1.5, s * 5 - c * 1.5)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  hexPath(ctx, 0, 0, 6)
  fillStroke(ctx, WAX, WAX_LINE)
  circle(ctx, 0, 0, 3.9)
  fillStroke(ctx, '#fff6dc', WAX_LINE, 0.8)
  ctx.save()
  ctx.rotate(Math.sin(t * TAU * 2) * 0.35)
  ctx.beginPath()
  ctx.moveTo(0, -3.6)
  ctx.lineTo(1, 1.4)
  ctx.lineTo(0, 2.6)
  ctx.lineTo(-1, 1.4)
  ctx.closePath()
  fillStroke(ctx, '#24150b', '#24150b', 0.5)
  ctx.restore()
}

/** The reed pipe: a green reed, slanted, three finger holes, a bubble leaving its end. */
function drawReedPipe(ctx: CanvasRenderingContext2D): void {
  ctx.save()
  ctx.rotate(-0.6)
  ctx.beginPath()
  ctx.moveTo(-7.4, -1.6)
  ctx.lineTo(5, -1.9)
  ctx.lineTo(5, 1.9)
  ctx.lineTo(-7.4, 1.6)
  ctx.closePath()
  fillStroke(ctx, '#98dc3c', '#1c4010')
  line(ctx, -2.2, -1.7, -2.2, 1.7, '#2e6a1c', 0.8)
  ctx.fillStyle = '#123008'
  for (const x of [-0.2, 1.6, 3.4]) {
    circle(ctx, x, 0, 0.6)
    ctx.fill()
  }
  ctx.restore()
  circle(ctx, 5.6, -5.4, 2.2)
  fillStroke(ctx, 'rgba(214, 244, 255, 0.6)', '#3a7aa8', 0.8)
  ctx.fillStyle = HIGHLIGHT
  circle(ctx, 4.9, -6.1, 0.6)
  ctx.fill()
}

/** The swarm call: a little domed hive with three small bees setting out. */
function drawSwarmCall(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-6, 6)
  ctx.quadraticCurveTo(-6.4, -5, 0, -5.2)
  ctx.quadraticCurveTo(6.4, -5, 6, 6)
  ctx.closePath()
  fillStroke(ctx, '#e8b04a', '#5a3404')
  ctx.strokeStyle = '#9a6a1a'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  for (const y of [-1.6, 1.6]) {
    ctx.moveTo(-5.8, y)
    ctx.lineTo(5.8, y)
  }
  ctx.stroke()
  ctx.fillStyle = '#3a2004'
  ctx.beginPath()
  ctx.ellipse(0, 4.4, 1.6, 1.4, 0, 0, TAU)
  ctx.fill()
  for (const [x, y] of [[-5.6, -6.4], [0.6, -8], [6.2, -5.6]]) {
    ctx.beginPath()
    ctx.ellipse(x, y, 1.6, 1.1, 0, 0, TAU)
    fillStroke(ctx, '#ffd23a', '#2a180b', 0.6)
  }
}

/** The pollen burst: a golden ball of pollen with eight grains leaving it, one each compass point. */
function drawPollenBurst(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#ffe14d'
  ctx.strokeStyle = '#8a6400'
  ctx.lineWidth = 0.6
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8
    circle(ctx, Math.cos(a) * 6.8, Math.sin(a) * 6.8, 1.2)
    ctx.fill()
    ctx.stroke()
  }
  circle(ctx, 0, 0, 4.4)
  fillStroke(ctx, '#ffc21a', '#7a4a00')
  ctx.fillStyle = '#fff6b0'
  for (const [x, y] of [[-1.4, -1.6], [1.6, -0.4], [-0.2, 1.8]]) {
    circle(ctx, x, y, 0.8)
    ctx.fill()
  }
}

function drawPowerShape(ctx: CanvasRenderingContext2D, power: PowerUpKind, time: number): void {
  switch (power) {
    case 'nectar': drawNectar(ctx); break
    case 'clover': drawClover(ctx); break
    case 'mint': drawMint(ctx); break
    case 'wax-shield': drawWaxShield(ctx); break
    case 'thunder-flower': drawThunderFlower(ctx, time); break
    case 'dandelion': drawDandelion(ctx, time); break
    case 'shoe': drawShoe(ctx); break
    case 'wings': drawWings(ctx); break
    case 'umbrella': drawUmbrella(ctx); break
    case 'thistle': drawThistle(ctx); break
    case 'rose': drawRose(ctx); break
    case 'waggle-compass': drawWaggleCompass(ctx, time); break
    case 'reed-pipe': drawReedPipe(ctx); break
    case 'swarm-call': drawSwarmCall(ctx); break
    case 'pollen-burst': drawPollenBurst(ctx); break
    default: {
      const unhandled: never = power
      void unhandled
    }
  }
}

/** Three twinkles circling a power-up: it is magic, not food. */
function drawPowerRing(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.fillStyle = TWINKLE
  ctx.strokeStyle = TWINKLE_LINE
  ctx.lineWidth = 0.6
  for (let i = 0; i < 3; i++) {
    const a = time * 2.2 + (i * TAU) / 3
    const size = 1.3 + 0.5 * Math.sin(time * 7 + i * 2)
    twinkle(ctx, Math.cos(a) * 9.6, Math.sin(a) * 4.4 - 1, size)
    ctx.stroke()
    ctx.fill()
  }
}

/** How long a shielded defeat's drop wears its wax-gold glint as it lands. */
const WAX_GLINT_TIME = 0.9
const WAX_GLINT_EDGE = '#ffc93a'
const WAX_GLINT_WASH = 'rgba(255, 236, 160, 0.55)'

/** Behind a shielded defeat's drop, `t` (0..1) through its glint: a
 *  hexagon of wax light opens out from it and fades. */
function drawWaxHalo(ctx: CanvasRenderingContext2D, t: number): void {
  const radius = 8 + 6 * t
  ctx.save()
  ctx.globalAlpha *= 1 - t
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6 - TAU / 4
    if (i === 0) ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius)
    else ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius)
  }
  ctx.closePath()
  ctx.fillStyle = WAX_GLINT_WASH
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = WAX_GLINT_EDGE
  ctx.stroke()
  ctx.restore()
}

/** Over it: a bright twinkle that swells at its top corner and goes. */
function drawWaxTwinkle(ctx: CanvasRenderingContext2D, t: number): void {
  const size = 5 * Math.sin(Math.PI * t)
  if (!(size > 0.2)) return
  ctx.fillStyle = TWINKLE
  ctx.strokeStyle = WAX_GLINT_EDGE
  ctx.lineWidth = 0.7
  twinkle(ctx, 5, -5, size)
  ctx.stroke()
  ctx.fill()
}

// ── special items' families ──────────────────────────────────────────────

/** Each family's rim on a special item's plate (§1.183): weapon amber, speed
 *  green, mobility sky, strike rose. Each pair ΔE76 ≥ 20, and each ≥ 20 from
 *  every HUSHBELL_COLOURS entry, under normal, protan, deutan and tritan sight. */
export const FAMILY_RIM_COLOURS: Readonly<Record<ItemFamily, string>> = Object.freeze({
  weapon: '#ff9f1a',
  speed: '#9df665',
  mobility: '#6fcaff',
  strike: '#ff3463',
})

/** A power-up's family: a drawn one's from ITEM_FAMILY; the dealt compass and
 *  reed pipe both change the shot, so they are weapons. */
export function powerFamilyOf(power: PowerUpKind): ItemFamily {
  return isDealtPowerUp(power) ? 'weapon' : ITEM_FAMILY[power]
}

const PLATE_FILL = 'rgba(255, 250, 235, 0.5)'

/** The hex plate a special item sits on, rimmed in its family's colour. */
function drawFamilyPlate(ctx: CanvasRenderingContext2D, power: PowerUpKind): void {
  hexPath(ctx, 0, 0, 8.8)
  ctx.fillStyle = PLATE_FILL
  ctx.fill()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = FAMILY_RIM_COLOURS[powerFamilyOf(power)]
  ctx.stroke()
}

// ── the would-stage glint ────────────────────────────────────────────────

const STAGE_NUMERALS: readonly string[] = ['', 'I', 'II', 'III']

/** Over a staged perk's item that would raise a bee to `stage` (2 or 3):
 *  two small gold chevrons and the numeral. */
function drawWouldStage(ctx: CanvasRenderingContext2D, stage: number): void {
  const numeral = STAGE_NUMERALS[Math.min(Math.floor(stage), PERK_STAGES)]
  ctx.lineJoin = 'round'
  for (const x of [-6.4, 6.4]) {
    ctx.beginPath()
    ctx.moveTo(x - 2, -9)
    ctx.lineTo(x, -11.4)
    ctx.lineTo(x + 2, -9)
    ctx.lineTo(x, -10.2)
    ctx.closePath()
    fillStroke(ctx, POWER_GOLD, SHAPE_INK, 0.8)
  }
  ctx.font = sceneFont(6, 900)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  drawSceneText(ctx, numeral, 0, -11, POWER_GOLD, SHAPE_INK, 2)
}

// ── the hushbell ─────────────────────────────────────────────────────────

/** The stalk's sway and its rising "z". */
const BELL_SWAY = 0.15
const BELL_SWAY_HZ = 0.8
const BELL_Z_EVERY = 1.6
const BELL_LIT_EDGE = 'rgba(255, 255, 255, 0.75)'
/** A spent bell on the shelf and the cards: there, but dim. */
const BELL_SPENT_ALPHA = 0.3
const BELL_STEM = '#5a9a4a'

/** A bell hanging mouth down at (x, y), `r` across its shoulders. */
function bellPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x - r, y + r * 0.7)
  ctx.quadraticCurveTo(x - r * 0.9, y - r, x, y - r)
  ctx.quadraticCurveTo(x + r * 0.9, y - r, x + r, y + r * 0.7)
  ctx.lineTo(x + r * 0.45, y + r * 0.4)
  ctx.lineTo(x, y + r * 0.8)
  ctx.lineTo(x - r * 0.45, y + r * 0.4)
  ctx.closePath()
}

/** Where the arching top of the stalk is, `t` of the way from where it bends (0) to its nodding tip (1). */
function archPoint(t: number): { x: number; y: number } {
  const u = 1 - t
  return {
    x: u * u * 2 + 2 * u * t * -0.6 + t * t * -4.6,
    y: u * u * -1 + 2 * u * t * -6.4 + t * t * -2.2,
  }
}

/** The bells: `count` of them along the arch, each hanging under its point,
 *  smaller the more there are; the first `lit` bright, the rest dim. */
function drawBells(ctx: CanvasRenderingContext2D, count: number, lit: number, colour: string): void {
  const n = Math.max(1, Math.min(Math.floor(count), 5))
  const r = n <= 1 ? 3.4 : n <= 3 ? 2.5 : 1.9
  for (let i = 0; i < n; i++) {
    const at = archPoint(n <= 1 ? 1 : 0.2 + (0.8 * i) / (n - 1))
    ctx.save()
    if (i >= lit) ctx.globalAlpha *= BELL_SPENT_ALPHA
    bellPath(ctx, at.x, at.y + r + 0.6, r)
    ctx.fillStyle = colour
    ctx.fill()
    ctx.lineWidth = 0.6
    ctx.strokeStyle = BELL_LIT_EDGE
    ctx.stroke()
    ctx.restore()
  }
}

function drawPassiveDisc(ctx: CanvasRenderingContext2D): void {
  circle(ctx, 0, 0, 7.6)
  fillStroke(ctx, PASSIVE_DISC, PASSIVE_DISC_RIM)
}

/** The hushbell growing in a round: its stalk of bells on a curved stem with
 *  two leaves, nodding left on its disc, swaying, a small "z" rising now and then. */
function drawHushbellItem(ctx: CanvasRenderingContext2D, rounds: number, time: number): void {
  const t = Number.isFinite(time) ? time : 0
  drawPassiveDisc(ctx)
  ctx.save()
  ctx.translate(1.4, 6.4)
  ctx.rotate(Math.sin(t * TAU * BELL_SWAY_HZ) * BELL_SWAY)
  ctx.translate(-1.4, -6.4)
  ctx.beginPath()
  ctx.moveTo(1.4, 6.4)
  ctx.quadraticCurveTo(2.6, 2, 2, -1)
  ctx.quadraticCurveTo(-0.6, -6.4, -4.6, -2.2)
  ctx.lineWidth = 1
  ctx.strokeStyle = BELL_STEM
  ctx.stroke()
  leaf(ctx, 1.8, 4.2, 5.2, 2.6, 1)
  fillStroke(ctx, LEAF, LEAF_DARK, 0.6)
  leaf(ctx, 1.6, 5.2, -2, 4, 1)
  fillStroke(ctx, LEAF, LEAF_DARK, 0.6)
  drawBells(ctx, rounds, rounds, PASSIVE_LOOKS.hushbell.colour(rounds))
  ctx.restore()
  const phase = (((t % BELL_Z_EVERY) + BELL_Z_EVERY) % BELL_Z_EVERY) / BELL_Z_EVERY
  ctx.save()
  ctx.globalAlpha *= 1 - phase
  ctx.font = sceneFont(5, 900)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  drawSceneText(ctx, 'z', 4.6, -3 - 5 * phase, '#f2fbff', SCENE_INK, 1.6)
  ctx.restore()
}

/** A passive item in a round, around (0, 0), in its 16-unit square. */
function drawPassiveItem(ctx: CanvasRenderingContext2D, kind: PassiveKind, rounds: number, time: number): void {
  switch (kind) {
    case 'hushbell': drawHushbellItem(ctx, rounds, time); break
    default: {
      const unhandled: never = kind
      void unhandled
    }
  }
}

// ── public: items and icons ──────────────────────────────────────────────

/** How much larger than its body a prize is drawn: PRIZE_DRAW_SCALE, and a
 *  ladder's large item at `max(1 + LADDER_LARGE_GROWTH × climb, PRIZE_DRAW_SCALE)`
 *  (its climb read where the item carries one; 0 otherwise). */
export function prizeDrawScale(item: ItemState): number {
  if (!item.large) return PRIZE_DRAW_SCALE
  const climb = 'climb' in item && typeof item.climb === 'number' && item.climb > 0 ? item.climb : 0
  return Math.max(1 + LADDER_LARGE_GROWTH * climb, PRIZE_DRAW_SCALE)
}

/** A treat, power-up, keepsake or passive at item.body, drawn PRIZE_DRAW_SCALE
 *  larger than its body: a grounded one grows up from its bottom centre, a
 *  floating or falling one around its middle. It blinks near the end of its
 *  life (a keepsake never fades); a shielded defeat's drop glints wax-gold as
 *  it lands; a special item sits on its family's plate. `wouldStage` is the
 *  stage the item would raise a bee's perk to (0: none): 2 or 3 marks it. */
export function drawItem(ctx: CanvasRenderingContext2D, item: ItemState, time: number, wouldStage = 0): void {
  const remaining = item.life - item.age
  if (item.kind !== 'keepsake' && remaining < ITEM_BLINK) {
    // On and off, faster in the last second, so its end is never a surprise.
    const rate = remaining < 1 ? 12 : 6
    if (Math.floor(remaining * rate) % 2 === 1) return
  }
  const body = item.body
  const kx = body.w > 0 ? body.w / 16 : 1
  const ky = body.h > 0 ? body.h / 16 : 1
  const drawn = prizeDrawScale(item)
  // A pop as it appears: up from small, a touch past full size, and settle.
  const grow = item.age < 0.18 ? 0.4 + (item.age / 0.18) * 0.75 : item.age < 0.28 ? 1.15 - ((item.age - 0.18) / 0.1) * 0.15 : 1
  const resting = item.grounded && !item.floating
  let bob = 0
  if (item.kind === 'power') bob = Math.sin(time * 3.2 + item.id) * 1.2
  else if (item.kind === 'keepsake') bob = Math.sin(time * 1.4 + item.id) * 1.6
  else if (item.floating) bob = Math.sin(time * 2.4 + item.id * 0.8) * 1.4
  // Resting on the ground it bobs up from it, never down into it.
  if (resting) bob = -Math.abs(bob)
  const glint = item.shielded && item.age >= 0 && item.age < WAX_GLINT_TIME ? item.age / WAX_GLINT_TIME : -1
  const y = resting ? body.y + body.h - (body.h * drawn) / 2 : body.y + body.h / 2
  ctx.save()
  ctx.translate(body.x + body.w / 2, y + bob)
  ctx.scale(kx * grow * drawn, ky * grow * drawn)
  if (glint >= 0) drawWaxHalo(ctx, glint)
  const kind = item.kind
  switch (kind) {
    case 'power':
      if (item.power) {
        drawFamilyPlate(ctx, item.power)
        drawPowerRing(ctx, time + item.id)
        drawPowerShape(ctx, item.power, time)
        if (wouldStage >= 2) drawWouldStage(ctx, wouldStage)
      }
      break
    case 'treat':
      if (item.treat) drawTreatShape(ctx, item.treat)
      break
    case 'keepsake':
      if (item.keepsake) drawKeepsake(ctx, item.keepsake, 0, 0, 16, time)
      break
    case 'passive':
      if (item.passive) drawPassiveItem(ctx, item.passive.kind, item.passive.rounds, time)
      break
    default: {
      const unhandled: never = kind
      void unhandled
    }
  }
  if (glint >= 0) drawWaxTwinkle(ctx, glint)
  ctx.restore()
}

/** A treat, `size` across, centred at (x, y): score pop-ups and the ending. */
export function drawTreatIcon(ctx: CanvasRenderingContext2D, treat: TreatKind, x: number, y: number, size: number): void {
  if (!(size > 0)) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 16, size / 16)
  drawTreatShape(ctx, treat)
  ctx.restore()
}

/** A power-up, `size` across, centred at (x, y). */
export function drawPowerIcon(ctx: CanvasRenderingContext2D, power: PowerUpKind, x: number, y: number, size: number): void {
  if (!(size > 0)) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 16, size / 16)
  drawPowerShape(ctx, power, 0)
  ctx.restore()
}

/** A passive's icon, `size` across, centred at (x, y): its stalk alone on its
 *  disc, `rounds` bells, the first `roundsLeft` lit and the spent ones dim. */
export function drawPassiveIcon(
  ctx: CanvasRenderingContext2D, kind: PassiveKind, rounds: number, roundsLeft: number, x: number, y: number, size: number, time: number,
): void {
  void time
  if (!(size > 0)) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 16, size / 16)
  drawPassiveDisc(ctx)
  ctx.translate(0.6, 1.4)
  switch (kind) {
    case 'hushbell':
      drawBells(ctx, rounds, Math.max(0, Math.floor(roundsLeft)), PASSIVE_LOOKS.hushbell.colour(rounds))
      break
    default: {
      const unhandled: never = kind
      void unhandled
    }
  }
  ctx.restore()
}

/** The high jump's icon: a spring under an up arrow, on a plate. */
function drawHighJumpShape(ctx: CanvasRenderingContext2D): void {
  hexPath(ctx, 0, 0, 7.6)
  fillStroke(ctx, '#e8f4ff', '#2e4e72')
  ctx.beginPath()
  ctx.moveTo(-3.4, 5)
  for (let i = 0; i < 4; i++) ctx.lineTo(i % 2 ? -3.4 : 3.4, 4 - i * 1.1)
  ctx.lineWidth = 1
  ctx.strokeStyle = '#5a6a7a'
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(0, -6)
  ctx.lineTo(3.6, -1.6)
  ctx.lineTo(1.2, -1.6)
  ctx.lineTo(1.2, 1)
  ctx.lineTo(-1.2, 1)
  ctx.lineTo(-1.2, -1.6)
  ctx.lineTo(-3.6, -1.6)
  ctx.closePath()
  fillStroke(ctx, '#3a9aff', '#123a6a', 0.9)
}

/** The keepsake hint: a little parchment map, a dotted path to a cross. */
function drawParchmentMap(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-7, -5)
  ctx.quadraticCurveTo(0, -6.6, 7, -5)
  ctx.lineTo(7, 5)
  ctx.quadraticCurveTo(0, 3.6, -7, 5)
  ctx.closePath()
  fillStroke(ctx, '#f0dcae', '#6a4a1a')
  ctx.beginPath()
  ctx.moveTo(-5, 2.6)
  ctx.quadraticCurveTo(-2, -3, 1, 0.6)
  ctx.quadraticCurveTo(2.6, 2.4, 3.6, -1.6)
  ctx.setLineDash([1.2, 1.2])
  ctx.lineWidth = 0.8
  ctx.strokeStyle = '#8a3a1a'
  ctx.stroke()
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.moveTo(2.6, -3.4)
  ctx.lineTo(5, -1)
  ctx.moveTo(5, -3.4)
  ctx.lineTo(2.6, -1)
  ctx.lineWidth = 1.2
  ctx.strokeStyle = '#c0201a'
  ctx.stroke()
}

/** What an item row does, as an icon `size` across, centred at (x, y): a
 *  power-up's own picture, a passive's stalk (the dusk hushbell, three of
 *  three lit), the extra bee's head, the high jump's spring and the keepsake
 *  hint's parchment map. */
export function drawItemEffectIcon(ctx: CanvasRenderingContext2D, effect: ItemEffect, x: number, y: number, size: number, time: number): void {
  if (!(size > 0)) return
  switch (effect) {
    case 'nectar': case 'shoe': case 'wings': case 'umbrella': case 'clover': case 'mint': case 'thistle': case 'rose':
    case 'reed-pipe': case 'wax-shield': case 'thunder-flower': case 'dandelion': case 'waggle-compass':
    case 'swarm-call': case 'pollen-burst':
      drawPowerIcon(ctx, effect, x, y, size)
      break
    case 'hushbell':
      drawPassiveIcon(ctx, 'hushbell', HUSHBELL_ROUNDS[1], HUSHBELL_ROUNDS[1], x, y, size, time)
      break
    case 'extra-bee':
      drawBeeIcon(ctx, 0, x, y, size)
      break
    case 'high-jump':
    case 'keepsake-hint':
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(size / 16, size / 16)
      if (effect === 'high-jump') drawHighJumpShape(ctx)
      else drawParchmentMap(ctx)
      ctx.restore()
      break
    default: {
      const unhandled: never = effect
      void unhandled
    }
  }
}

/** How far the lock's brackets reach along each side, and how they breathe. */
const LOCK_REACH = 0.3
const LOCK_PULSE = 1

/** The compass's lock on one target box: four corner brackets in the holder's
 *  colour over ink, breathing out and in. */
export function drawCompassLock(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, slot: PlayerSlot, time: number): void {
  if (![x, y, w, h].every(Number.isFinite) || !(w > 0) || !(h > 0)) return
  const out = 2 + LOCK_PULSE * (0.5 + 0.5 * Math.sin((Number.isFinite(time) ? time : 0) * 6))
  const left = x - out
  const top = y - out
  const right = x + w + out
  const bottom = y + h + out
  const across = (right - left) * LOCK_REACH
  const down = (bottom - top) * LOCK_REACH
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(left, top + down)
  ctx.lineTo(left, top)
  ctx.lineTo(left + across, top)
  ctx.moveTo(right - across, top)
  ctx.lineTo(right, top)
  ctx.lineTo(right, top + down)
  ctx.moveTo(right, bottom - down)
  ctx.lineTo(right, bottom)
  ctx.lineTo(right - across, bottom)
  ctx.moveTo(left + across, bottom)
  ctx.lineTo(left, bottom)
  ctx.lineTo(left, bottom - down)
  ctx.lineWidth = 3
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = BEE_TEXT_COLORS[slot === 1 ? 1 : 0]
  ctx.stroke()
  ctx.restore()
}

// ── projectiles ──────────────────────────────────────────────────────────

function drawStinger(ctx: CanvasRenderingContext2D, projectile: ProjectileState): void {
  // Standing still (it never should) it points along +x: atan2(0, 0) is 0.
  ctx.rotate(Math.atan2(projectile.vy, projectile.vx))
  // A rush of air behind it.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)'
  ctx.lineWidth = 0.9
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-7, -1.3)
  ctx.lineTo(-14, -1.3)
  ctx.moveTo(-8, 1.3)
  ctx.lineTo(-12.5, 1.3)
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.beginPath()
  ctx.moveTo(7, 0)
  ctx.lineTo(-1.6, -2)
  ctx.lineTo(-6.4, -1.4)
  ctx.lineTo(-6.4, 1.4)
  ctx.lineTo(-1.6, 2)
  ctx.closePath()
  ctx.lineJoin = 'round'
  // A pale rim under a dark outline: it shows on a dark sky and a light one.
  ctx.strokeStyle = 'rgba(255, 240, 214, 0.9)'
  ctx.lineWidth = 2.4
  ctx.stroke()
  ctx.fillStyle = '#3a2214'
  ctx.fill()
  ctx.strokeStyle = '#1a0c04'
  ctx.lineWidth = 0.8
  ctx.stroke()
  ctx.lineJoin = 'miter'
  ctx.fillStyle = '#f6821f'
  ctx.fillRect(-5.6, -1.35, 1.8, 2.7)
  ctx.strokeStyle = '#ffd0a0'
  ctx.lineWidth = 0.6
  ctx.beginPath()
  ctx.moveTo(-1, -0.9)
  ctx.lineTo(5, -0.2)
  ctx.stroke()
}

const BEE_STINGER_TRAIL = 'rgba(255, 178, 30, 0.55)'
const BEE_STINGER_TRAIL_CORE = 'rgba(255, 226, 138, 0.85)'
const BEE_STINGER_RIM = 'rgba(255, 240, 214, 0.9)'
const BEE_STINGER_DARK = '#24150b'
const BEE_STINGER_LINE = '#120a04'

function drawBeeStinger(ctx: CanvasRenderingContext2D, projectile: ProjectileState, time: number): void {
  // Standing still (it never should) it points along +x: atan2(0, 0) is 0.
  ctx.rotate(Math.atan2(projectile.vy, projectile.vx))
  // A short amber trail that flickers as it flies.
  const trail = 14 + Math.sin(time * 31 + projectile.id) * 2
  ctx.fillStyle = BEE_STINGER_TRAIL
  ctx.beginPath()
  ctx.moveTo(-4, -2.2)
  ctx.lineTo(-trail, 0)
  ctx.lineTo(-4, 2.2)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = BEE_STINGER_TRAIL_CORE
  ctx.lineWidth = 1
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-4, 0)
  ctx.lineTo(-trail * 0.7, 0)
  ctx.stroke()
  ctx.lineCap = 'butt'
  // The dart: a point, tapering back to a rounded base.
  ctx.beginPath()
  ctx.moveTo(8, 0)
  ctx.quadraticCurveTo(1, -1.2, -4.2, -2.6)
  ctx.quadraticCurveTo(-6.6, 0, -4.2, 2.6)
  ctx.quadraticCurveTo(1, 1.2, 8, 0)
  ctx.closePath()
  ctx.lineJoin = 'round'
  // A pale rim under a dark outline: it shows on a dark sky and a light one.
  ctx.strokeStyle = BEE_STINGER_RIM
  ctx.lineWidth = 2.2
  ctx.stroke()
  ctx.fillStyle = BEE_STINGER_DARK
  ctx.fill()
  ctx.strokeStyle = BEE_STINGER_LINE
  ctx.lineWidth = 0.8
  ctx.stroke()
  ctx.lineJoin = 'miter'
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.7)'
  ctx.lineWidth = 0.6
  ctx.beginPath()
  ctx.moveTo(-3.6, -1.1)
  ctx.lineTo(3.4, -0.4)
  ctx.stroke()
}

/** A tiny repeatable hash in [0, 1): crackle that looks random but is not. */
function hash(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const SPARK_GLOW = 'rgba(150, 214, 255, 0.38)'
const POLLEN_GLOW = 'rgba(255, 214, 74, 0.4)'
const POLLEN_DOT = '#a8641c'

/** A pollen shot (§1.182): a warm glow round a golden grain dotted with
 *  pores, turning as it flies. */
function drawPollen(ctx: CanvasRenderingContext2D, projectile: ProjectileState, time: number): void {
  const spin = projectile.age * 6 + time
  ctx.fillStyle = POLLEN_GLOW
  circle(ctx, 0, 0, 7)
  ctx.fill()
  ctx.fillStyle = TREAT_FILLS['golden-pollen']
  circle(ctx, 0, 0, 3.6)
  ctx.fill()
  ctx.fillStyle = POLLEN_DOT
  for (let i = 0; i < 3; i++) {
    const angle = spin + (i / 3) * TAU
    circle(ctx, Math.cos(angle) * 1.8, Math.sin(angle) * 1.8, 0.7)
    ctx.fill()
  }
}

function drawSpark(ctx: CanvasRenderingContext2D, projectile: ProjectileState, time: number): void {
  // A jagged star of light that changes shape about twenty times a second,
  // with little bolts jumping off it: it crackles.
  const tick = Math.floor(time * 20)
  const id = projectile.id
  const spin = projectile.age * 4
  // A cool glow, so it lights the air around it.
  ctx.fillStyle = SPARK_GLOW
  circle(ctx, 0, 0, 8)
  ctx.fill()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  // Two bolts leaping off the star.
  ctx.beginPath()
  for (let i = 0; i < 2; i++) {
    const base = spin + hash(id + i * 5, tick) * TAU
    const ux = Math.cos(base)
    const uy = Math.sin(base)
    const jag = (hash(tick, id + i) - 0.5) * 3
    ctx.moveTo(ux * 5, uy * 5)
    ctx.lineTo(ux * 7.6 - uy * jag, uy * 7.6 + ux * jag)
    ctx.lineTo(ux * 9.2 + uy * jag * 0.6, uy * 9.2 - ux * jag * 0.6)
    ctx.lineTo(ux * 11, uy * 11)
  }
  ctx.strokeStyle = '#2b46c8'
  ctx.lineWidth = 1.9
  ctx.stroke()
  ctx.strokeStyle = '#e4fcff'
  ctx.lineWidth = 0.8
  ctx.stroke()
  // The star.
  ctx.beginPath()
  for (let k = 0; k < 18; k++) {
    const a = spin + (k * TAU) / 18
    const r = k % 2 === 0 ? 5.8 + hash(k + id, tick) * 2.6 : 2.9 + hash(tick, k) * 0.7
    if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  fillStroke(ctx, '#fff27a', '#2b46c8', 1.1)
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.fillStyle = '#ffffff'
  circle(ctx, 0, 0, 2.2)
  ctx.fill()
}

function drawScale(ctx: CanvasRenderingContext2D, projectile: ProjectileState): void {
  // A scale shed from the wax moth's wing: a ridged fan, tumbling end over
  // end, so it narrows and widens as it flips.
  const speed = Math.hypot(projectile.vx, projectile.vy)
  if (speed > 1) {
    // A faint dusty trail behind it.
    const back = Math.atan2(-projectile.vy, -projectile.vx)
    ctx.fillStyle = 'rgba(241, 228, 198, 0.55)'
    for (let i = 1; i <= 2; i++) {
      circle(ctx, Math.cos(back) * i * 4.2, Math.sin(back) * i * 4.2, 1.6 - i * 0.4)
      ctx.fill()
    }
  }
  ctx.rotate(projectile.age * 8 + projectile.id)
  ctx.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(projectile.age * 9)))
  // A paddle: a little stalk, a broad blade, a toothed tip.
  ctx.beginPath()
  ctx.moveTo(0, 5.8)
  ctx.lineTo(-1.0, 3.6)
  ctx.bezierCurveTo(-4.8, 2.6, -5.2, -2.4, -3.8, -4.2)
  ctx.lineTo(-2.5, -5.6)
  ctx.lineTo(-1.25, -4.4)
  ctx.lineTo(0, -5.9)
  ctx.lineTo(1.25, -4.4)
  ctx.lineTo(2.5, -5.6)
  ctx.lineTo(3.8, -4.2)
  ctx.bezierCurveTo(5.2, -2.4, 4.8, 2.6, 1.0, 3.6)
  ctx.closePath()
  ctx.lineJoin = 'round'
  fillStroke(ctx, '#f1e4c6', '#3b2818', 1.2)
  ctx.lineJoin = 'miter'
  ctx.strokeStyle = '#c4a36c'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(-1.6, -3.6)
  ctx.quadraticCurveTo(-2.4, 0, -0.6, 3)
  ctx.moveTo(0, -4.2)
  ctx.lineTo(0, 3.2)
  ctx.moveTo(1.6, -3.6)
  ctx.quadraticCurveTo(2.4, 0, 0.6, 3)
  ctx.stroke()
  ctx.fillStyle = '#e48a2c'
  circle(ctx, 0, -0.6, 1.1)
  ctx.fill()
}

const WEB_SILK = '#e4e4ea'
const WEB_EDGE = '#6a6a74'
const WEB_STRAND = '#8a8a96'
const WEB_THREAD = 'rgba(232, 232, 240, 0.85)'

/** An orb spider's web: a pale grey ball wound with a spiral strand, two loose threads trailing behind it. */
function drawWeb(ctx: CanvasRenderingContext2D, projectile: ProjectileState): void {
  const r = Math.max(2, Math.min(projectile.body.w, projectile.body.h) / 2)
  const back = Math.atan2(-projectile.vy, -projectile.vx)
  ctx.beginPath()
  for (const spread of [-0.45, 0.45]) {
    const a = back + spread
    ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8)
    ctx.quadraticCurveTo(Math.cos(a + spread) * r * 1.8, Math.sin(a + spread) * r * 1.8, Math.cos(a) * r * 2.4, Math.sin(a) * r * 2.4)
  }
  ctx.lineWidth = 0.8
  ctx.strokeStyle = WEB_THREAD
  ctx.stroke()
  circle(ctx, 0, 0, r)
  fillStroke(ctx, WEB_SILK, WEB_EDGE, 1)
  ctx.beginPath()
  const turns = 3 * TAU
  const spin = Number.isFinite(projectile.age) ? projectile.age * 4 : 0
  for (let t = 0; t <= turns; t += 0.45) {
    const radius = r * 0.85 * (t / turns)
    if (t === 0) ctx.moveTo(0, 0)
    else ctx.lineTo(Math.cos(t + spin) * radius, Math.sin(t + spin) * radius)
  }
  ctx.lineWidth = 0.7
  ctx.strokeStyle = WEB_STRAND
  ctx.stroke()
}

/** A stinger (a hornet's or a bee's), spark or scale at projectile.body. */
export function drawProjectile(ctx: CanvasRenderingContext2D, projectile: ProjectileState, time: number): void {
  const body = projectile.body
  ctx.save()
  ctx.translate(body.x + body.w / 2, body.y + body.h / 2)
  const kind = projectile.kind
  if (kind === 'stinger') drawStinger(ctx, projectile)
  else if (kind === 'bee-stinger') drawBeeStinger(ctx, projectile, time)
  else if (kind === 'spark') drawSpark(ctx, projectile, time)
  else if (kind === 'scale') drawScale(ctx, projectile)
  else if (kind === 'web') drawWeb(ctx, projectile)
  else if (kind === 'pollen') drawPollen(ctx, projectile, time)
  else {
    const unhandled: never = kind
    void unhandled
  }
  ctx.restore()
}

// ── the honey flood ──────────────────────────────────────────────────────

const FLOOD_EDGE = '#8a4a00'
const FLOOD_BODY = '#ffb320'
const FLOOD_GLOSS = '#ffd56a'
const FLOOD_SHINE = '#fffbe8'
/** How far the ribbon sits above the trail (the trail runs along the ground). */
const FLOOD_LIFT = 4
const FLOW_DASH: number[] = [5, 4, 2, 7]
const NO_DASH: number[] = []

function floodWidth(index: number, count: number, thick: number): number {
  // Full at the head, thinning toward the tail.
  return thick * (1 - (index / Math.max(1, count)) * 0.55)
}

function strokeTrail(ctx: CanvasRenderingContext2D, trail: readonly { x: number; y: number }[], thick: number, extra: number, wave: number): void {
  const count = trail.length
  for (let i = 0; i < count - 1; i++) {
    const a = trail[i]
    const b = trail[i + 1]
    // Lumps of honey roll along it toward the head: it is liquid, not a pipe.
    const lump = 1 + 0.14 * Math.sin(wave + i * 0.8)
    ctx.lineWidth = Math.max(0.5, floodWidth(i, count, thick) * lump + extra)
    ctx.beginPath()
    ctx.moveTo(a.x, a.y - FLOOD_LIFT)
    ctx.lineTo(b.x, b.y - FLOOD_LIFT)
    ctx.stroke()
  }
}

/** A honey flood along its trail. */
export function drawFlood(ctx: CanvasRenderingContext2D, flood: FloodState, time: number): void {
  const trail = flood.trail
  if (!trail.length) return
  // It drains by thinning, not fading: see-through honey would show every
  // overlapping joint of the ribbon as a bead.
  const drain = flood.life < 1 ? Math.max(0, flood.life) : 1
  const thick = 8.6 * (0.25 + 0.75 * drain) * Math.min(1, 0.6 + trail.length / FLOOD_LENGTH)
  const wave = time * 7 + flood.id
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = FLOOD_EDGE
  strokeTrail(ctx, trail, thick, 2.6, wave)
  ctx.strokeStyle = FLOOD_BODY
  strokeTrail(ctx, trail, thick, 0, wave)
  // The gloss: pale dashes along the upper side that run toward the head,
  // so the honey is seen to flow.
  const shine = -FLOOD_LIFT - thick * 0.22
  ctx.beginPath()
  ctx.moveTo(trail[0].x, trail[0].y + shine)
  for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y + shine)
  ctx.strokeStyle = FLOOD_GLOSS
  ctx.lineWidth = Math.max(0.8, thick * 0.26)
  ctx.stroke()
  ctx.strokeStyle = FLOOD_SHINE
  ctx.lineWidth = Math.max(0.6, thick * 0.14)
  ctx.setLineDash(FLOW_DASH)
  ctx.lineDashOffset = (time * 26) % 18
  ctx.stroke()
  ctx.setLineDash(NO_DASH)
  // A round, bulging head with its own shine.
  const head = trail[0]
  const r = thick * 0.62
  // The wobble is kept smaller than the head, so a nearly drained flood never
  // asks for a negative radius (a real canvas throws on one).
  const wobble = Math.sin(time * 9 + flood.id) * Math.min(0.4, r * 0.3)
  const inner = Math.max(0.3, r - 0.5)
  ctx.beginPath()
  ctx.ellipse(head.x, head.y - FLOOD_LIFT, inner + 1.3 + wobble, inner + 1.3 - wobble, 0, 0, TAU)
  ctx.fillStyle = FLOOD_EDGE
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(head.x, head.y - FLOOD_LIFT, inner + wobble, inner - wobble, 0, 0, TAU)
  ctx.fillStyle = FLOOD_BODY
  ctx.fill()
  ctx.fillStyle = FLOOD_SHINE
  ctx.beginPath()
  ctx.ellipse(head.x - r * 0.3, head.y - FLOOD_LIFT - r * 0.35, r * 0.35, r * 0.2, -0.4, 0, TAU)
  ctx.fill()
  ctx.restore()
}
