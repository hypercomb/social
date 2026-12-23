// games/bubble/art/keepsake-sprites.ts
//
// KEEPSAKES. Each world hides three small things a bee can find and keep: a
// buttercup locket, a grass whistle, a ladybird button, and so on, one
// picture each, drawn in a 16 x 16 square around its middle. A soft glint
// ring sits behind every one, so a keepsake never reads as a treat, and a
// slow twinkle crosses it. Every picture is this game's own.

import type { KeepsakeKind } from '../engine/types.js'

const TAU = Math.PI * 2
const INK = '#2e1c08'
const LINE = 1.1
const SHINE = 'rgba(255, 255, 255, 0.85)'
const GOLD = '#ffc93a'
const GOLD_DARK = '#a8700c'
const GLINT_FILL = 'rgba(255, 250, 220, 0.28)'
const GLINT_EDGE = 'rgba(255, 236, 150, 0.9)'

/** A keepsake's name for people: its kind with spaces, the first letter a capital. */
export function keepsakeName(kind: KeepsakeKind): string {
  const words = kind.replace(/-/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function paint(ctx: CanvasRenderingContext2D, fill: string, outline: string = INK, width = LINE): void {
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = width
  ctx.strokeStyle = outline
  ctx.stroke()
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, turn = 0): void {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU)
}

function hex(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  ctx.closePath()
}

/** A line from (x0, y0) to (x1, y1) in a colour. */
function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, colour: string, width: number): void {
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x1, y1)
  ctx.lineWidth = width
  ctx.strokeStyle = colour
  ctx.stroke()
}

function shine(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = SHINE
  round(ctx, x, y, r)
  ctx.fill()
}

/** A petal from the middle out to `reach` along angle `a`. */
function petal(ctx: CanvasRenderingContext2D, a: number, reach: number, width: number): void {
  const c = Math.cos(a)
  const s = Math.sin(a)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(c * reach * 0.6 - s * width, s * reach * 0.6 + c * width, c * reach, s * reach)
  ctx.quadraticCurveTo(c * reach * 0.6 + s * width, s * reach * 0.6 - c * width, 0, 0)
  ctx.closePath()
}

// ── the meadow ───────────────────────────────────────────────────────────

function buttercupLocket(ctx: CanvasRenderingContext2D): void {
  line(ctx, 0, -7.5, 0, -4.5, GOLD_DARK, 1.2)
  for (let i = 0; i < 5; i++) {
    petal(ctx, -Math.PI / 2 + (i * TAU) / 5, 6.4, 2.6)
    paint(ctx, '#ffd21a')
  }
  round(ctx, 0, 0, 2.4)
  paint(ctx, GOLD, GOLD_DARK)
  shine(ctx, -1.8, -3.4, 0.9)
}

function grassWhistle(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-1.8, 7.5)
  ctx.quadraticCurveTo(-3.4, 0, -0.6, -7.5)
  ctx.quadraticCurveTo(3.6, 0, 1.8, 7.5)
  ctx.closePath()
  paint(ctx, '#5cc04a', '#1d4a14')
  oval(ctx, 0, -1, 0.7, 1.8)
  paint(ctx, '#e6f7cf', '#1d4a14', 0.7)
  line(ctx, -2.6, 3.4, 2.6, 2.6, '#8a5a2a', 1.4)
}

function ladybirdButton(ctx: CanvasRenderingContext2D): void {
  round(ctx, 0, 0, 6.6)
  paint(ctx, '#e8302a', '#4a0a08')
  ctx.fillStyle = '#1a0c06'
  for (const [x, y] of [[-3.6, -2.4], [3.4, -2.8], [-3.2, 3.2], [3.6, 2.8]]) {
    round(ctx, x, y, 1.1)
    ctx.fill()
  }
  ctx.fillStyle = '#fff1e0'
  for (const [x, y] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) {
    round(ctx, x, y, 0.6)
    ctx.fill()
  }
}

// ── the orchard ──────────────────────────────────────────────────────────

function cherryPipBead(ctx: CanvasRenderingContext2D): void {
  oval(ctx, 0, -5.2, 2.2, 2.2)
  ctx.lineWidth = 1.2
  ctx.strokeStyle = '#3f8a2a'
  ctx.stroke()
  line(ctx, 0, -3, 0, -1.2, '#3f8a2a', 1.2)
  round(ctx, 0, 2.6, 5)
  paint(ctx, '#c4122e', '#4a0610')
  shine(ctx, -1.8, 0.8, 1.2)
}

function blossomBrooch(ctx: CanvasRenderingContext2D): void {
  line(ctx, -7, 5.4, 7, 5.4, GOLD_DARK, 1.6)
  for (let i = 0; i < 5; i++) {
    petal(ctx, -Math.PI / 2 + (i * TAU) / 5, 6.2, 3)
    paint(ctx, '#ffd3e2', '#8a3a58')
  }
  round(ctx, 0, 0, 1.6)
  paint(ctx, '#ffe066', '#8a5a10', 0.7)
}

function acornThimble(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-6, -1)
  ctx.quadraticCurveTo(-6, 6.8, 0, 6.8)
  ctx.quadraticCurveTo(6, 6.8, 6, -1)
  ctx.closePath()
  paint(ctx, '#9a6a34', '#3a2208')
  ctx.strokeStyle = 'rgba(58, 34, 8, 0.6)'
  ctx.lineWidth = 0.6
  ctx.beginPath()
  for (let i = -4; i <= 4; i += 2.6) {
    ctx.moveTo(i - 2, 0)
    ctx.lineTo(i + 2, 5.6)
    ctx.moveTo(i + 2, 0)
    ctx.lineTo(i - 2, 5.6)
  }
  ctx.stroke()
  oval(ctx, 0, -1.4, 6.6, 1.8)
  paint(ctx, '#b88444', '#3a2208')
  line(ctx, 0, -3, 0.8, -5.8, '#5a3a14', 1.3)
}

// ── the honeycomb ────────────────────────────────────────────────────────

function waxSeal(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12
    const r = i % 2 ? 6.3 : 7
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  paint(ctx, '#b0182a', '#45060e')
  hex(ctx, 0, 0, 3.4)
  ctx.lineWidth = 1.1
  ctx.strokeStyle = '#ff8a8a'
  ctx.stroke()
}

function pollenBasket(ctx: CanvasRenderingContext2D): void {
  round(ctx, 0, -1, 4.6)
  paint(ctx, '#ff9e1a', '#7a3a00')
  ctx.beginPath()
  ctx.moveTo(-6.4, 0.6)
  ctx.lineTo(6.4, 0.6)
  ctx.lineTo(4.6, 6.6)
  ctx.lineTo(-4.6, 6.6)
  ctx.closePath()
  paint(ctx, '#c89a58', '#4a2c0c')
  line(ctx, -5.4, 3.6, 5.4, 3.6, '#4a2c0c', 0.7)
  shine(ctx, -1.6, -3, 1)
}

function hiveBell(ctx: CanvasRenderingContext2D): void {
  line(ctx, 0, -7.6, 0, -5.6, '#6a4a10', 1.4)
  ctx.beginPath()
  ctx.moveTo(-1.8, -5.6)
  ctx.quadraticCurveTo(-5.2, -4, -5.4, 4.4)
  ctx.lineTo(5.4, 4.4)
  ctx.quadraticCurveTo(5.2, -4, 1.8, -5.6)
  ctx.closePath()
  paint(ctx, '#e0a83a', '#5a3a06')
  ctx.fillStyle = '#a8700c'
  ctx.fillRect(-4.8, 0, 9.6, 1.8)
  round(ctx, 0, 6, 1.4)
  paint(ctx, '#8a5a10', '#3a2204', 0.7)
  shine(ctx, -2.4, -2.4, 0.9)
}

// ── the pond ─────────────────────────────────────────────────────────────

function reedFlute(ctx: CanvasRenderingContext2D): void {
  const lengths = [13, 10.5, 8]
  for (let i = 0; i < 3; i++) {
    const x = -3.4 + i * 3.4
    ctx.beginPath()
    ctx.rect(x - 1.4, -6.5, 2.8, lengths[i])
    paint(ctx, '#e6dca0', '#5a5020', 0.9)
  }
  line(ctx, -5.2, -2.4, 5.2, -2.4, '#3a7ad8', 1.4)
}

function pebbleFrog(ctx: CanvasRenderingContext2D): void {
  oval(ctx, 0, 2, 6.8, 4.8)
  paint(ctx, '#9aa0a4', '#353a3e')
  round(ctx, -2.4, -2.6, 1.9)
  paint(ctx, '#b4babe', '#353a3e', 0.8)
  round(ctx, 2.4, -2.6, 1.9)
  paint(ctx, '#b4babe', '#353a3e', 0.8)
  ctx.fillStyle = '#1a1c1e'
  round(ctx, -2.4, -2.6, 0.7)
  ctx.fill()
  round(ctx, 2.4, -2.6, 0.7)
  ctx.fill()
}

function snailShell(ctx: CanvasRenderingContext2D): void {
  round(ctx, 0, 0, 6.6)
  paint(ctx, '#f2dcb0', '#5a3410')
  ctx.beginPath()
  for (let t = 0; t <= 3 * TAU; t += 0.35) {
    const r = 6 * (1 - t / (3 * TAU))
    if (t === 0) ctx.moveTo(Math.cos(t) * r, Math.sin(t) * r)
    else ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r)
  }
  ctx.lineWidth = 1.5
  ctx.strokeStyle = '#b06a2a'
  ctx.stroke()
}

// ── the greenhouse ───────────────────────────────────────────────────────

function seedPacket(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.rect(-5, -5, 10, 12.4)
  paint(ctx, '#f6ecd2', '#6a5028')
  ctx.beginPath()
  ctx.moveTo(-5, -5)
  ctx.lineTo(0, -7.6)
  ctx.lineTo(5, -5)
  ctx.closePath()
  paint(ctx, '#e0cfa4', '#6a5028', 0.9)
  line(ctx, 0, 5, 0, 0.2, '#2f8a2a', 1.2)
  oval(ctx, -1.8, 0.6, 1.8, 0.9, -0.5)
  paint(ctx, '#5cc04a', '#1d4a14', 0.6)
  oval(ctx, 1.8, 0.6, 1.8, 0.9, 0.5)
  paint(ctx, '#5cc04a', '#1d4a14', 0.6)
}

function brassTrowel(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(0, -7.6)
  ctx.quadraticCurveTo(5, -4, 3, 1.4)
  ctx.lineTo(-3, 1.4)
  ctx.quadraticCurveTo(-5, -4, 0, -7.6)
  ctx.closePath()
  paint(ctx, '#d8b04a', '#5a4008')
  line(ctx, 0, 1.4, 0, 3, '#5a4008', 1.4)
  oval(ctx, 0, 5.4, 1.7, 2.6)
  paint(ctx, '#c0302a', '#4a0a08')
  shine(ctx, -1.4, -3.6, 0.9)
}

function glassMarble(ctx: CanvasRenderingContext2D): void {
  round(ctx, 0, 0, 6.6)
  paint(ctx, 'rgba(220, 246, 240, 0.75)', '#2e5a52')
  ctx.beginPath()
  ctx.moveTo(-4.6, 2)
  ctx.bezierCurveTo(-2, -4, 2, 4, 4.6, -2)
  ctx.lineWidth = 1.8
  ctx.strokeStyle = '#2fae5a'
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-4, -1)
  ctx.bezierCurveTo(-1, 3, 1, -3, 4, 1.4)
  ctx.lineWidth = 1
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  shine(ctx, -2.6, -3.2, 1.3)
}

// ── the night garden ─────────────────────────────────────────────────────

function fireflyLantern(ctx: CanvasRenderingContext2D, time: number): void {
  line(ctx, 0, -7.6, 0, -5.4, '#4a3a2a', 1.2)
  ctx.beginPath()
  ctx.rect(-4, -5.4, 8, 11)
  paint(ctx, '#3a3020', '#1a140a')
  const glow = 0.75 + 0.25 * Math.sin(time * 3)
  ctx.fillStyle = `rgba(214, 255, 120, ${glow.toFixed(3)})`
  round(ctx, 0, 0.2, 3)
  ctx.fill()
  line(ctx, -4, 0.2, 4, 0.2, '#1a140a', 0.7)
}

function owlFeather(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(0, -7.6)
  ctx.quadraticCurveTo(5, -2, 0.6, 7.2)
  ctx.quadraticCurveTo(-4.4, -1, 0, -7.6)
  ctx.closePath()
  paint(ctx, '#a07850', '#3a2410')
  ctx.strokeStyle = '#5a3a1c'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  for (let y = -3.6; y <= 4; y += 2.4) {
    ctx.moveTo(-2.4, y + 0.8)
    ctx.lineTo(2.6, y - 0.6)
  }
  ctx.stroke()
  oval(ctx, 0.2, -5.6, 1.4, 1.8)
  ctx.fillStyle = '#f2e6d0'
  ctx.fill()
}

function starAnise(ctx: CanvasRenderingContext2D): void {
  for (let i = 0; i < 8; i++) {
    petal(ctx, (i * TAU) / 8, 7, 1.8)
    paint(ctx, '#8a4a22', '#2e1406', 0.8)
  }
  round(ctx, 0, 0, 1.4)
  paint(ctx, '#c88a4a', '#2e1406', 0.6)
}

// ── the storm ────────────────────────────────────────────────────────────

function weatherVane(ctx: CanvasRenderingContext2D): void {
  line(ctx, 0, -2, 0, 7.6, '#3a3a40', 1.4)
  line(ctx, -6.6, 1, 6, 1, '#3a3a40', 1.2)
  ctx.beginPath()
  ctx.moveTo(6.8, 1)
  ctx.lineTo(4.2, -0.8)
  ctx.lineTo(4.2, 2.8)
  ctx.closePath()
  paint(ctx, '#3a3a40', '#1a1a1e', 0.6)
  oval(ctx, 0, -4.6, 2.6, 2)
  paint(ctx, '#ffc83a', '#2a180b', 0.8)
  line(ctx, -0.8, -6.2, -0.8, -3, '#2a180b', 0.8)
  line(ctx, 0.9, -6.2, 0.9, -3, '#2a180b', 0.8)
}

function kiteRibbon(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-6.6, -5)
  ctx.bezierCurveTo(-1, -9, 2, 2, -2, 3)
  ctx.bezierCurveTo(-5, 4, 0, 9, 6.6, 6)
  ctx.lineWidth = 2.6
  ctx.strokeStyle = '#d82a2a'
  ctx.stroke()
  ctx.setLineDash([1.6, 2.2])
  ctx.lineWidth = 2.6
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.setLineDash([])
  oval(ctx, -5.4, -5, 1.6, 1, 0.6)
  paint(ctx, '#d82a2a', '#4a0606', 0.7)
}

function stormGlass(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.rect(-3, -7, 6, 14)
  paint(ctx, 'rgba(214, 232, 244, 0.8)', '#2e3e52')
  ctx.fillStyle = '#7a8aa4'
  ctx.fillRect(-3, -7, 6, 2)
  ctx.fillStyle = 'rgba(250, 252, 255, 0.95)'
  for (const [x, y] of [[-1, 4], [1.2, 2.4], [-0.6, 1], [0.8, -1.2], [-1.2, -2.6]]) {
    ctx.beginPath()
    ctx.moveTo(x, y - 1.2)
    ctx.lineTo(x + 0.8, y)
    ctx.lineTo(x, y + 1.2)
    ctx.lineTo(x - 0.8, y)
    ctx.closePath()
    ctx.fill()
  }
}

// ── the royal chamber ────────────────────────────────────────────────────

function royalSignet(ctx: CanvasRenderingContext2D): void {
  round(ctx, 0, 2.4, 4.8)
  ctx.lineWidth = 2.2
  ctx.strokeStyle = GOLD_DARK
  ctx.stroke()
  ctx.lineWidth = 1.2
  ctx.strokeStyle = GOLD
  ctx.stroke()
  hex(ctx, 0, -3.6, 3.6)
  paint(ctx, GOLD, GOLD_DARK)
  ctx.beginPath()
  ctx.moveTo(-2, -3)
  ctx.lineTo(-2, -5.2)
  ctx.lineTo(-1, -4.2)
  ctx.lineTo(0, -5.6)
  ctx.lineTo(1, -4.2)
  ctx.lineTo(2, -5.2)
  ctx.lineTo(2, -3)
  ctx.closePath()
  paint(ctx, '#fff2b0', GOLD_DARK, 0.6)
}

function jellySpoon(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(0.6, -0.6)
  ctx.lineTo(4.4, 4.4)
  ctx.quadraticCurveTo(7, 6.6, 4.8, 7)
  ctx.lineWidth = 1.6
  ctx.strokeStyle = '#8a929c'
  ctx.stroke()
  oval(ctx, -2.6, -3, 3, 4, -0.7)
  paint(ctx, '#dde3ea', '#4a525c')
  oval(ctx, -2.6, -3, 1.6, 2.4, -0.7)
  ctx.fillStyle = '#fff6cc'
  ctx.fill()
}

function gildedQuill(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(-6.4, -6.4)
  ctx.quadraticCurveTo(1, -6, 3.6, 3.6)
  ctx.quadraticCurveTo(-5, 2, -6.4, -6.4)
  ctx.closePath()
  paint(ctx, '#fbfaf4', '#6a6a60')
  line(ctx, -5.4, -5.4, 4, 4, '#a8a89a', 0.7)
  ctx.beginPath()
  ctx.moveTo(3.4, 3.4)
  ctx.lineTo(7, 7)
  ctx.lineTo(4.4, 6.4)
  ctx.closePath()
  paint(ctx, GOLD, GOLD_DARK, 0.7)
}

/** One keepsake's picture around (0, 0) in its 16-unit square. */
function drawKeepsakeShape(ctx: CanvasRenderingContext2D, kind: KeepsakeKind, time: number): void {
  switch (kind) {
    case 'buttercup-locket': buttercupLocket(ctx); break
    case 'grass-whistle': grassWhistle(ctx); break
    case 'ladybird-button': ladybirdButton(ctx); break
    case 'cherry-pip-bead': cherryPipBead(ctx); break
    case 'blossom-brooch': blossomBrooch(ctx); break
    case 'acorn-thimble': acornThimble(ctx); break
    case 'wax-seal': waxSeal(ctx); break
    case 'pollen-basket': pollenBasket(ctx); break
    case 'hive-bell': hiveBell(ctx); break
    case 'reed-flute': reedFlute(ctx); break
    case 'pebble-frog': pebbleFrog(ctx); break
    case 'snail-shell': snailShell(ctx); break
    case 'seed-packet': seedPacket(ctx); break
    case 'brass-trowel': brassTrowel(ctx); break
    case 'glass-marble': glassMarble(ctx); break
    case 'firefly-lantern': fireflyLantern(ctx, time); break
    case 'owl-feather': owlFeather(ctx); break
    case 'star-anise': starAnise(ctx); break
    case 'weather-vane': weatherVane(ctx); break
    case 'kite-ribbon': kiteRibbon(ctx); break
    case 'storm-glass': stormGlass(ctx); break
    case 'royal-signet': royalSignet(ctx); break
    case 'jelly-spoon': jellySpoon(ctx); break
    case 'gilded-quill': gildedQuill(ctx); break
    default: {
      const unhandled: never = kind
      void unhandled
    }
  }
}

/** The glint ring behind a keepsake, and a twinkle that slowly crosses it. */
function drawGlint(ctx: CanvasRenderingContext2D): void {
  round(ctx, 0, 0, 8.4)
  ctx.fillStyle = GLINT_FILL
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = GLINT_EDGE
  ctx.stroke()
}

function drawTwinkle(ctx: CanvasRenderingContext2D, time: number): void {
  const t = Number.isFinite(time) ? time : 0
  const a = t * 0.9
  const size = 1.2 + 0.6 * Math.sin(t * 2.6)
  const x = Math.cos(a) * 8.4
  const y = Math.sin(a) * 8.4
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.quadraticCurveTo(x, y, x + size, y)
  ctx.quadraticCurveTo(x, y, x, y + size)
  ctx.quadraticCurveTo(x, y, x - size, y)
  ctx.quadraticCurveTo(x, y, x, y - size)
  ctx.closePath()
  ctx.fillStyle = '#fffbe6'
  ctx.fill()
}

/** A keepsake, `size` across, centred at (x, y), on its glint ring. */
export function drawKeepsake(ctx: CanvasRenderingContext2D, kind: KeepsakeKind, x: number, y: number, size: number, time: number): void {
  if (!(size > 0) || !Number.isFinite(x) || !Number.isFinite(y)) return
  const t = Number.isFinite(time) ? time : 0
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 16, size / 16)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  drawGlint(ctx)
  drawKeepsakeShape(ctx, kind, t)
  drawTwinkle(ctx, t)
  ctx.restore()
}
