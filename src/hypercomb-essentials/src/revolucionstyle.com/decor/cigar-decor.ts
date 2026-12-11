// revolucionstyle.com/decor/cigar-decor.ts
//
// THE CIGAR — one artifact.
//
// A lit cigar, life size in its own units (one unit is about a centimetre):
// an oily wrapper leaf wound on in a spiral, a rounded cap, a paper band with
// gold on it, a burn line, a long ash stacked like coins, and smoke that
// leaves as one thin ribbon and breaks up as it climbs.
//
// It carries everything it is. Every surface is PAINTED here, on a canvas, at
// the moment it is made; there is no picture file to fetch and nothing it
// borrows from another artifact. The 3D library is lent to it (decor.ts), so
// it runs in any frame.
//
// A PRESS means something:
//   on the ash   the ash drops off, the cherry shows, and a new ash grows
//   anywhere else   a draw: the ember flares and a thick breath of smoke
//                   follows it a moment later
//
// The cigar lies along its own X axis, head at -X, lit foot at +X.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorArtifact, DecorContext, DecorInstance } from './decor.js'
import { lathe, ringNoise, seeded, type LatheArrays, type LatheRing } from './lathe.js'

// ── the cigar's measure ───────────────────────────────────────────────

/** Ring gauge 48 or so: just under a centimetre out from the middle. */
const RADIUS = 0.95
const HEAD = -7
const CAP = 0.95
/** Where the leaf stops and the ash starts. */
const BURN = 4.2
const ASH = 3
/** The main band, and the narrow second one just below it. */
const BAND_FROM = -5
const BAND_TO = -3.2
const SECOND_FROM = -3.08
const SECOND_TO = -2.48
/** The wrapper leaf is wound on in a spiral: where its lap starts (in turns
 *  around) and how many turns it makes head to foot. Paint and shape agree. */
const LAP_START = 0.3
const LAP_TURNS = 2.6
/** How high one turn of leaf sits on the turn it laps. */
const LAP_STEP = 0.016
/** The foot rides a little higher than the head, as a cigar rests. */
const TILT = 0.13
/** How far round the bands are turned, so the seal faces the front. */
const BAND_TURN = -Math.PI * 0.5

const AROUND = 72
/** The leaf needs more: its lap is a step one segment wide. */
const LEAF_AROUND = 144
/** How far down the ash's picture its side runs; the rest is its end face. */
const ASH_SIDE = ASH / (ASH + RADIUS)

// ── the smoke's measure ───────────────────────────────────────────────

const SMOKE_CAPACITY = 520
const SMOKE_RATE = 34
const SMOKE_RATE_DRAW = 210
const SMOKE_LIFE = 6.2
const SMOKE_RISE = 2.5
const SMOKE_COLOR = 0xcdd6e2

const ASH_SHORT = 0.06
/** Seconds for a new ash to grow back to full, left alone. */
const ASH_GROW = 48

type Ctx2D = CanvasRenderingContext2D

function canvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: Ctx2D } {
  const made = document.createElement('canvas')
  made.width = width
  made.height = height
  return { canvas: made, ctx: made.getContext('2d')! }
}

// ── painting: the wrapper leaf ────────────────────────────────────────

/**
 * The leaf, painted twice from the same strokes: once as COLOUR, once as
 * RELIEF (grey is level, lighter is raised), so a vein is lit as raised
 * exactly where it is drawn. `u` across (once around the cigar), `v` down
 * (head to foot). Both passes draw the same random stream in the same order.
 */
function paintWrapper(ctx: Ctx2D, W: number, H: number, relief: boolean): void {
  const rand = seeded(1959)
  ctx.fillStyle = relief ? '#808080' : '#472a17'
  ctx.fillRect(0, 0, W, H)

  // Anything near the left or right edge is drawn again one width over, so
  // the leaf closes around the cigar without a seam of its own.
  const wrapped = (x: number, reach: number, draw: (x: number) => void): void => {
    draw(x)
    if (x < reach) draw(x + W)
    if (x > W - reach) draw(x - W)
  }

  // The leaf is not one brown: cured patches, darker where the oil sits.
  // In relief the same patches are the bunch underneath showing through.
  for (let i = 0; i < 300; i++) {
    const x = rand() * W, y = rand() * H, r = 40 + rand() * 170
    const dark = rand() < 0.56
    const a = 0.05 + rand() * 0.09
    wrapped(x, r, at => {
      const g = ctx.createRadialGradient(at, y, 0, at, y, r)
      if (relief) g.addColorStop(0, dark ? `rgba(0,0,0,${a * 0.6})` : `rgba(255,255,255,${a * 0.6})`)
      else g.addColorStop(0, dark ? `rgba(24,12,5,${a * 1.2})` : `rgba(128,80,42,${a})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(at - r, y - r, r * 2, r * 2)
    })
  }

  // Fibre: thousands of short strokes, all leaning the way the leaf was wound.
  ctx.lineCap = 'round'
  for (let i = 0; i < 2600; i++) {
    const x = rand() * W, y = rand() * H
    const length = 8 + rand() * 30
    const lean = 0.42 + (rand() - 0.5) * 0.2
    const dark = rand() < 0.5
    const a = rand()
    if (relief) ctx.strokeStyle = dark ? `rgba(0,0,0,${0.01 + a * 0.02})` : `rgba(255,255,255,${0.01 + a * 0.02})`
    else ctx.strokeStyle = dark ? `rgba(22,11,5,${0.03 + a * 0.05})` : `rgba(150,100,58,${0.02 + a * 0.04})`
    ctx.lineWidth = 0.6 + rand() * 1.4
    wrapped(x, length, at => {
      ctx.beginPath()
      ctx.moveTo(at, y)
      ctx.lineTo(at + lean * length, y + length)
      ctx.stroke()
    })
  }

  // THE NET. Between its veins a tobacco leaf is a mesh of tiny cells, each
  // walled by a hair of a vein; it is what a leaf looks like up close. Drawn
  // as a grid whose corners have each been pushed somewhere of their own, at
  // two sizes: the larger walls are veins you can see, the smaller only
  // texture. The grid closes around the cigar, so the net has no seam.
  const net = (cell: number, lean: number, ink: string, width: number, seed: number): void => {
    const cols = Math.round(W / cell), rows = Math.ceil(H / cell) + 1
    const step = W / cols
    const push = (i: number, j: number, k: number): number => {
      const n = Math.sin(((i + cols) % cols) * 127.1 + j * 311.7 + k * 74.7 + seed) * 43758.5453
      return (n - Math.floor(n) - 0.5) * cell * 0.9
    }
    const cx = (i: number, j: number): number => i * step + j * cell * lean + push(i, j, 0)
    const cy = (i: number, j: number): number => j * cell + push(i, j, 1)
    ctx.strokeStyle = ink
    ctx.lineWidth = width
    ctx.beginPath()
    for (let j = -1; j < rows; j++) {
      for (let i = -Math.ceil(rows * lean) - 1; i <= cols; i++) {
        const x = cx(i, j), y = cy(i, j)
        // Each wall bows a little: no vein in a leaf is ruled.
        const bx = push(i, j, 2) * 0.35, by = push(i, j, 3) * 0.35
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo((x + cx(i + 1, j)) / 2 + bx, (y + cy(i + 1, j)) / 2 + by, cx(i + 1, j), cy(i + 1, j))
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo((x + cx(i, j + 1)) / 2 + by, (y + cy(i, j + 1)) / 2 + bx, cx(i, j + 1), cy(i, j + 1))
      }
    }
    ctx.stroke()
  }
  if (relief) {
    net(46, 0.42, 'rgba(255,255,255,0.3)', 2.4, 1)
    net(17, 0.42, 'rgba(255,255,255,0.15)', 1.2, 2)
  } else {
    net(46, 0.42, 'rgba(18,9,4,0.16)', 3.4, 1)
    net(46, 0.42, 'rgba(158,108,64,0.46)', 1.6, 1)
    net(17, 0.42, 'rgba(146,100,58,0.24)', 0.9, 2)
  }

  // Wrinkles: where the leaf was stretched over the bunch and puckered.
  for (let i = 0; i < 26; i++) {
    const x = rand() * W, y = rand() * H
    const length = 120 + rand() * 300
    const lean = 0.42 + (rand() - 0.5) * 0.5
    const sag = (rand() - 0.5) * 60
    ctx.lineWidth = 3 + rand() * 5
    ctx.strokeStyle = relief ? `rgba(0,0,0,${0.1 + rand() * 0.12})` : `rgba(20,10,4,${0.07 + rand() * 0.08})`
    wrapped(x, length, at => {
      ctx.beginPath()
      ctx.moveTo(at, y)
      ctx.quadraticCurveTo(at + lean * length / 2 + sag, y + length / 2, at + lean * length, y + length)
      ctx.stroke()
    })
  }

  // Tooth: the grains of oil a good leaf is dusted with.
  for (let i = 0; i < 7000; i++) {
    const x = rand() * W, y = rand() * H, r = 0.6 + rand() * 1.1
    ctx.fillStyle = relief ? `rgba(255,255,255,${0.12 + rand() * 0.2})` : `rgba(196,150,100,${0.08 + rand() * 0.2})`
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  }

  // Veins: a pale raised rib with its own shadow beside it, tapering, and
  // side veins leaving it at an angle the way they do on a real leaf.
  const vein = (x: number, y: number, dx: number, dy: number, length: number, width: number, depth: number): void => {
    const bend = (rand() - 0.5) * length * 0.3
    const ex = x + dx * length, ey = y + dy * length
    const mx = (x + ex) / 2 - dy * bend, my = (y + ey) / 2 + dx * bend
    wrapped(x, length, at => {
      const shift = at - x
      const path = (ox: number, oy: number): void => {
        ctx.beginPath()
        ctx.moveTo(at + ox, y + oy)
        ctx.quadraticCurveTo(mx + shift + ox, my + oy, ex + shift + ox, ey + oy)
        ctx.stroke()
      }
      if (relief) {
        // A soft shoulder, then the rib itself.
        ctx.lineWidth = width * 5
        ctx.strokeStyle = 'rgba(255,255,255,0.07)'
        path(0, 0)
        ctx.lineWidth = width * 2.6
        ctx.strokeStyle = 'rgba(255,255,255,0.12)'
        path(0, 0)
        ctx.lineWidth = width
        ctx.strokeStyle = 'rgba(255,255,255,0.3)'
        path(0, 0)
      } else {
        ctx.lineWidth = width * 2.4 + 2
        ctx.strokeStyle = 'rgba(20,10,4,0.16)'
        path(2.2, 1.6)
        ctx.lineWidth = width * 1.5
        ctx.strokeStyle = 'rgba(156,106,62,0.3)'
        path(0, 0)
        ctx.lineWidth = Math.max(0.8, width * 0.5)
        ctx.strokeStyle = 'rgba(190,140,92,0.28)'
        path(-0.6, -0.5)
      }
    })
    if (depth <= 0) return
    // Side veins leave in turn, left then right, each a little shorter than
    // the last, all at about the same angle: that is what reads as a leaf.
    const branches = 5 + Math.floor(rand() * 4)
    for (let b = 0; b < branches; b++) {
      const t = (b + 0.5 + (rand() - 0.5) * 0.5) / branches
      const side = b % 2 ? 1 : -1
      const angle = Math.atan2(dy, dx) + side * (0.62 + rand() * 0.16)
      const reach = length * (0.42 - 0.24 * t) * (0.8 + rand() * 0.4)
      vein(x + dx * length * t, y + dy * length * t, Math.cos(angle), Math.sin(angle), reach, Math.max(0.7, width * 0.5), depth - 1)
    }
  }
  for (let i = 0; i < 6; i++) {
    const angle = Math.atan2(1, 0.42) + (rand() - 0.5) * 0.3
    vein(rand() * W, rand() * H * 0.8, Math.cos(angle), Math.sin(angle), 620 + rand() * 700, 3 + rand() * 1.6, 2)
  }

  // The spiral where one turn of the leaf laps the last: a dark edge, the
  // lapped side a little in shadow, a thin shine on the upper lip.
  for (let k = -4; k <= 1; k++) {
    const x0 = k * W + W * LAP_START, x1 = x0 + LAP_TURNS * W
    const line = (offset: number, width: number, style: string): void => {
      ctx.strokeStyle = style
      ctx.lineWidth = width
      ctx.beginPath(); ctx.moveTo(x0 + offset, 0); ctx.lineTo(x1 + offset, H); ctx.stroke()
    }
    if (relief) {
      line(14, 26, 'rgba(0,0,0,0.2)')
      line(0, 3, 'rgba(0,0,0,0.7)')
      line(-4, 4, 'rgba(255,255,255,0.45)')
    } else {
      line(12, 22, 'rgba(20,9,3,0.16)')
      line(0, 2.6, 'rgba(18,8,3,0.62)')
      line(-3, 1.6, 'rgba(190,138,88,0.26)')
    }
  }

  // The cap: two more rounds of leaf pressed over the head.
  for (const v of [0.098, 0.118]) {
    ctx.strokeStyle = relief ? 'rgba(0,0,0,0.6)' : 'rgba(18,8,3,0.5)'
    ctx.lineWidth = 2.4
    ctx.beginPath(); ctx.moveTo(0, v * H); ctx.lineTo(W, v * H); ctx.stroke()
    ctx.strokeStyle = relief ? 'rgba(255,255,255,0.4)' : 'rgba(190,138,88,0.2)'
    ctx.lineWidth = relief ? 3 : 1.4
    ctx.beginPath(); ctx.moveTo(0, v * H - 3); ctx.lineTo(W, v * H - 3); ctx.stroke()
  }

  // The burn: the last of the leaf scorches, then chars, along an edge that
  // is never straight. Char has shrunk, so in relief it sits lower.
  const phase = [rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28]
  for (let x = 0; x < W; x += 2) {
    const a = (x / W) * Math.PI * 2
    const edge = H * (0.985
      + 0.006 * Math.sin(a * 2 + phase[0])
      + 0.004 * Math.sin(a * 5 + phase[1])
      + 0.003 * Math.sin(a * 11 + phase[2])
      + 0.002 * Math.sin(a * 23 + phase[3]))
    const g = ctx.createLinearGradient(0, edge - 70, 0, edge)
    if (relief) {
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.4)')
    } else {
      g.addColorStop(0, 'rgba(30,14,6,0)')
      g.addColorStop(0.55, 'rgba(24,11,5,0.5)')
      g.addColorStop(0.82, 'rgba(8,5,4,0.96)')
      g.addColorStop(1, 'rgba(4,3,3,1)')
    }
    ctx.fillStyle = g
    ctx.fillRect(x, edge - 70, 2, H - edge + 70)
  }
}

/** Turn a painted relief (grey level, lighter raised) into the picture a
 *  surface is lit by: each point's lean, read from its neighbours. Wraps
 *  around the cigar, so the leaf's seam does not show as a crease. */
function reliefToNormals(ctx: Ctx2D, W: number, H: number, strength: number): void {
  const image = ctx.getImageData(0, 0, W, H)
  const data = image.data
  const height = new Float32Array(W * H)
  for (let i = 0; i < height.length; i++) height[i] = data[i * 4] / 255
  for (let y = 0; y < H; y++) {
    const up = Math.max(0, y - 1) * W, down = Math.min(H - 1, y + 1) * W
    for (let x = 0; x < W; x++) {
      const left = (x + W - 1) % W, right = (x + 1) % W
      const dx = (height[y * W + right] - height[y * W + left]) * strength
      const dy = (height[down + x] - height[up + x]) * strength
      const length = Math.hypot(dx, dy, 1)
      const at = (y * W + x) * 4
      data[at] = (dx / length * 0.5 + 0.5) * 255
      data[at + 1] = (dy / length * 0.5 + 0.5) * 255
      data[at + 2] = (1 / length * 0.5 + 0.5) * 255
      data[at + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
}

// ── painting: the band ────────────────────────────────────────────────

/** Gold, as ink or as the place where the metal is. Every band is painted
 *  twice: once in ink, once as a map of its metal (green is how rough, blue is
 *  how much metal, the way glTF reads it). */
function bandInks(ctx: Ctx2D, metal: boolean) {
  return {
    paper: (ink: string | CanvasGradient): string | CanvasGradient => (metal ? 'rgb(0,150,0)' : ink),
    gold: (y0: number, y1: number): string | CanvasGradient => {
      if (metal) return 'rgb(0,70,255)'
      const g = ctx.createLinearGradient(0, y0, 0, y1)
      g.addColorStop(0, '#ffe08a')
      g.addColorStop(0.5, '#f8b73a')
      g.addColorStop(1, '#d9860b')
      return g
    },
  }
}

function hexagon(ctx: Ctx2D, x: number, y: number, r: number): void {
  // Pointy-top, as the Hypercomb mark stands.
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * Math.PI * 2
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  ctx.closePath()
}

/** THE MAIN BAND — Hypercomb: black paper, a honeycomb pressed into it in
 *  dull gold, the mark (a solid gold hexagon with the H cut out of it) as the
 *  seal, the name either side. */
function paintHiveBand(ctx: Ctx2D, W: number, H: number, metal: boolean): void {
  const { paper, gold } = bandInks(ctx, metal)
  ctx.fillStyle = paper('#07070a')
  ctx.fillRect(0, 0, W, H)

  // The comb: every cell an outline, brighter toward the middle of the band.
  const cell = 21
  const stepX = cell * Math.sqrt(3), stepY = cell * 1.5
  ctx.lineWidth = 2
  for (let row = -1; row * stepY < H + cell; row++) {
    for (let col = -1; col * stepX < W + stepX; col++) {
      const x = col * stepX + (row % 2 ? stepX / 2 : 0), y = row * stepY
      const near = 1 - Math.min(1, Math.abs(y - H / 2) / (H / 2))
      ctx.strokeStyle = metal ? 'rgb(0,96,200)' : `rgba(217,134,11,${0.16 + near * 0.34})`
      hexagon(ctx, x, y, cell - 1.5)
      ctx.stroke()
    }
  }

  // Gold edges, a fine rule inside each.
  for (const [y, h] of [[0, 18], [H - 18, 18], [26, 3], [H - 29, 3]] as const) {
    ctx.fillStyle = gold(y, y + h)
    ctx.fillRect(0, y, W, h)
  }

  // The name, either side of the seal, on a clear strip of paper.
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 36px "Helvetica Neue", Arial, sans-serif'
  const word = 'HYPERCOMB'
  for (const centre of [W * 0.262, W * 0.738]) {
    const spacing = 25
    const start = centre - ((word.length - 1) * spacing) / 2
    ctx.fillStyle = paper('#07070a')
    ctx.fillRect(start - 26, H / 2 - 30, (word.length - 1) * spacing + 52, 60)
    ctx.fillStyle = gold(H / 2 - 37, H / 2 - 34)
    ctx.fillRect(start - 26, H / 2 - 31, (word.length - 1) * spacing + 52, 2)
    ctx.fillRect(start - 26, H / 2 + 29, (word.length - 1) * spacing + 52, 2)
    for (let i = 0; i < word.length; i++) {
      ctx.fillStyle = gold(H / 2 - 18, H / 2 + 18)
      ctx.fillText(word[i], start + i * spacing, H / 2 + 2)
    }
  }
  for (const x of [W * 0.01, W * 0.99]) {
    ctx.fillStyle = gold(H / 2 - 10, H / 2 + 10)
    hexagon(ctx, x, H / 2, 10)
    ctx.fill()
  }

  // The seal: the mark itself.
  const cx = W / 2, cy = H / 2, r = H * 0.34
  ctx.fillStyle = paper('#07070a')
  hexagon(ctx, cx, cy, r + 12)
  ctx.fill()
  ctx.strokeStyle = gold(cy - r, cy + r)
  ctx.lineWidth = 3
  hexagon(ctx, cx, cy, r + 7)
  ctx.stroke()
  ctx.fillStyle = gold(cy - r, cy + r)
  hexagon(ctx, cx, cy, r - 2)
  ctx.fill()
  // The H is cut out: the paper shows through it.
  ctx.fillStyle = paper('#07070a')
  const bar = r * 0.2, tall = r * 0.92, wide = r * 0.72
  ctx.fillRect(cx - wide / 2, cy - tall / 2, bar, tall)
  ctx.fillRect(cx + wide / 2 - bar, cy - tall / 2, bar, tall)
  ctx.fillRect(cx - wide / 2, cy - bar / 2, wide, bar)
}

/** Revolución's own colours, as their site wears them. */
const REV_BLACK = '#000000'
const REV_WHITE = '#ffffff'
const REV_YELLOW = '#f4ac03'

/** THE SECOND BAND — Revolución: a narrow ribbon under the main one in the
 *  house colours. White paper, a black edge, a yellow line inside it, the
 *  name in black repeated round it between yellow stars. All of it is ink:
 *  there is no metal on this band. */
function paintSecondBand(ctx: Ctx2D, W: number, H: number, metal: boolean): void {
  if (metal) {
    // Plain coated paper everywhere: a little sheen, no metal.
    ctx.fillStyle = 'rgb(0,125,0)'
    ctx.fillRect(0, 0, W, H)
    return
  }
  ctx.fillStyle = REV_WHITE
  ctx.fillRect(0, 0, W, H)
  for (const [y, h, ink] of [[0, 13, REV_BLACK], [H - 13, 13, REV_BLACK], [13, 8, REV_YELLOW], [H - 21, 8, REV_YELLOW]] as const) {
    ctx.fillStyle = ink
    ctx.fillRect(0, y, W, h)
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '800 40px "Helvetica Neue", Arial, sans-serif'
  // The word is set as one piece, so its letters keep their own widths.
  ;(ctx as Ctx2D & { letterSpacing?: string }).letterSpacing = '3px'
  ctx.fillStyle = REV_BLACK
  for (let n = 0; n < 3; n++) ctx.fillText('REVOLUCIÓN', W * (n + 0.5) / 3, H / 2 + 2)
  // A star between each name: black behind, yellow in front, so it holds
  // its edge on white.
  for (let n = 0; n <= 3; n++) {
    star(ctx, W * n / 3, H / 2, 15, REV_BLACK)
    star(ctx, W * n / 3, H / 2, 10.5, REV_YELLOW)
  }
}

function star(ctx: Ctx2D, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  ctx.fillStyle = fill
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2
    const reach = i % 2 ? r * 0.42 : r
    ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach)
  }
  ctx.closePath()
  ctx.fill()
}

// ── painting: ash and fire ────────────────────────────────────────────

/** Where the ash is ringed, as a fraction of its length. The shape and the
 *  paint both read this, so a groove is dark exactly where it is cut. */
interface AshGroove {
  /** Where, as a fraction of the ash's length. */
  readonly at: number
  /** How wide the cut is, in the same fraction. */
  readonly width: number
  /** How deep, as a fraction of the radius. */
  readonly depth: number
}

function ashGrooves(): AshGroove[] {
  const rand = seeded(77)
  const out: AshGroove[] = []
  let at = 0.08
  while (at < 0.9) {
    out.push({ at, width: 0.006 + rand() * 0.012, depth: 0.012 + rand() * 0.034 })
    at += 0.05 + rand() * 0.17
  }
  return out
}

function paintAsh(ctx: Ctx2D, W: number, H: number, grooves: readonly AshGroove[]): void {
  const rand = seeded(4242)
  ctx.fillStyle = '#9d9993'
  ctx.fillRect(0, 0, W, H)

  for (let i = 0; i < 420; i++) {
    const x = rand() * W, y = rand() * H, r = 8 + rand() * 46
    const pale = rand() < 0.55
    const a = 0.06 + rand() * 0.16
    for (const at of [x, x - W, x + W]) {
      const g = ctx.createRadialGradient(at, y, 0, at, y, r)
      g.addColorStop(0, pale ? `rgba(240,238,232,${a})` : `rgba(96,92,88,${a})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(at - r, y - r, r * 2, r * 2)
    }
  }

  // The rings: each one a draw the smoker took.
  for (const groove of grooves) {
    const v = groove.at
    const y = v * ASH_SIDE * H
    ctx.beginPath()
    for (let x = 0; x <= W; x += 8) {
      const a = (x / W) * Math.PI * 2
      const wobble = Math.sin(a * 3 + v * 40) * 3 + Math.sin(a * 7 + v * 90) * 1.6
      if (x === 0) ctx.moveTo(x, y + wobble)
      else ctx.lineTo(x, y + wobble)
    }
    ctx.strokeStyle = `rgba(52,50,48,${0.2 + groove.depth * 9})`
    ctx.lineWidth = 2 + groove.width * H * 0.5
    ctx.stroke()
    ctx.strokeStyle = 'rgba(244,242,238,0.22)'
    ctx.lineWidth = 1.5
    ctx.translate(0, 5)
    ctx.stroke()
    ctx.translate(0, -5)
  }

  // Flakes and cracks.
  ctx.lineCap = 'round'
  for (let i = 0; i < 70; i++) {
    let x = rand() * W, y = rand() * H
    ctx.strokeStyle = `rgba(44,42,40,${0.12 + rand() * 0.22})`
    ctx.lineWidth = 0.6 + rand() * 0.9
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let s = 0; s < 3 + rand() * 4; s++) {
      x += (rand() - 0.5) * 26
      y += (rand() - 0.5) * 20
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  for (let i = 0; i < 9000; i++) {
    const shade = rand() < 0.5 ? 250 : 40 + rand() * 50
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.12 + rand() * 0.3})`
    ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 1.8, 1 + rand() * 1.8)
  }

  // Charred where it meets the leaf, greyer and dirtier toward the tip.
  const base = ctx.createLinearGradient(0, 0, 0, H * 0.1)
  base.addColorStop(0, 'rgba(10,8,8,0.96)')
  base.addColorStop(0.5, 'rgba(34,30,28,0.6)')
  base.addColorStop(1, 'rgba(60,56,52,0)')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, W, H * 0.1)
  // The end face: where the last ash broke away, darker toward its middle.
  const face = ctx.createLinearGradient(0, H * (ASH_SIDE - 0.03), 0, H)
  face.addColorStop(0, 'rgba(58,56,54,0)')
  face.addColorStop(0.2, 'rgba(58,56,54,0.3)')
  face.addColorStop(1, 'rgba(30,28,27,0.72)')
  ctx.fillStyle = face
  ctx.fillRect(0, H * (ASH_SIDE - 0.03), W, H)
}

/** What glows at the burn line: black, with the fire showing through an
 *  uneven thread of cracks. Drawn as light, added over the char. */
function paintEmberGlow(ctx: Ctx2D, W: number, H: number): void {
  const rand = seeded(909)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  ctx.globalCompositeOperation = 'lighter'
  // One uneven thread of fire all the way round, thick where the leaf has
  // burned back and almost closed where ash has fallen over it.
  for (let x = 0; x < W; x += 2) {
    const a = (x / W) * Math.PI * 2
    const y = H * (0.5 + 0.1 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 8 + 2))
    const open = Math.max(0.12, 0.55 + 0.3 * Math.sin(a * 5 + 0.4) + 0.25 * Math.sin(a * 13 + 2.2))
    const reach = H * 0.3 * open
    const g = ctx.createLinearGradient(0, y - reach, 0, y + reach)
    g.addColorStop(0, 'rgba(120,10,0,0)')
    g.addColorStop(0.3, `rgba(255,70,8,${0.55 * open})`)
    g.addColorStop(0.5, `rgba(255,${Math.round(150 + 70 * open)},60,${Math.min(1, 0.5 + open)})`)
    g.addColorStop(0.7, `rgba(255,70,8,${0.55 * open})`)
    g.addColorStop(1, 'rgba(120,10,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, y - reach, 2, reach * 2)
  }
  for (let i = 0; i < 90; i++) {
    const x = rand() * W
    const y = H * (0.5 + (rand() - 0.5) * 0.5)
    const rx = 4 + rand() * 14, ry = 2 + rand() * 6
    for (const at of [x, x - W, x + W]) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
      g.addColorStop(0, `rgba(255,${150 + rand() * 80},${30 + rand() * 50},${0.4 + rand() * 0.5})`)
      g.addColorStop(1, 'rgba(120,10,0,0)')
      ctx.fillStyle = g
      ctx.save()
      ctx.translate(at, y)
      ctx.scale(1, ry / rx)
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2)
      ctx.restore()
    }
  }
  ctx.globalCompositeOperation = 'source-over'
}

/** The cherry under the ash: all fire, dulled where ash still clings. */
function paintCherry(ctx: Ctx2D, W: number, H: number): void {
  const rand = seeded(313)
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#ff5a0a')
  g.addColorStop(0.55, '#ff8a1c')
  g.addColorStop(1, '#ffc24a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 170; i++) {
    const x = rand() * W, y = rand() * H, r = 4 + rand() * 18
    const a = 0.3 + rand() * 0.55
    for (const at of [x, x - W, x + W]) {
      const fleck = ctx.createRadialGradient(at, y, 0, at, y, r)
      fleck.addColorStop(0, `rgba(22,12,10,${a})`)
      fleck.addColorStop(1, 'rgba(22,12,10,0)')
      ctx.fillStyle = fleck
      ctx.fillRect(at - r, y - r, r * 2, r * 2)
    }
  }
}

function paintHalo(ctx: Ctx2D, S: number): void {
  const c = S / 2
  const g = ctx.createRadialGradient(c, c, 0, c, c, c)
  g.addColorStop(0, 'rgba(255,255,255,0.9)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
}

/** One puff of smoke: a soft ball, thinner on one side so that a turned
 *  crowd of them reads as wisps and not as dots. */
function paintSmoke(ctx: Ctx2D, S: number): void {
  const rand = seeded(11)
  const c = S / 2
  const body = ctx.createRadialGradient(c, c, 0, c, c, c)
  body.addColorStop(0, 'rgba(255,255,255,0.85)')
  body.addColorStop(0.35, 'rgba(255,255,255,0.42)')
  body.addColorStop(0.7, 'rgba(255,255,255,0.12)')
  body.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = body
  ctx.fillRect(0, 0, S, S)
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 7; i++) {
    const a = rand() * Math.PI * 2, d = c * (0.35 + rand() * 0.45), r = c * (0.18 + rand() * 0.22)
    const x = c + Math.cos(a) * d, y = c + Math.sin(a) * d
    const hole = ctx.createRadialGradient(x, y, 0, x, y, r)
    hole.addColorStop(0, `rgba(0,0,0,${0.25 + rand() * 0.3})`)
    hole.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = hole
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.globalCompositeOperation = 'source-over'
}

// ── shapes ────────────────────────────────────────────────────────────

function bodyProfile(): LatheRing[] {
  const rings: LatheRing[] = []
  // The head: a quarter of an ellipse, closed at the very end.
  const steps = 12
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI / 2
    rings.push({ x: HEAD + CAP * (1 - Math.cos(a)), r: RADIUS * Math.sin(a) })
  }
  for (let x = HEAD + CAP + 0.07; x < BURN; x += 0.07) rings.push({ x, r: RADIUS })
  rings.push({ x: BURN, r: RADIUS })
  return rings
}

/** A paper band from `from` to `to`: lifted off the leaf by its own
 *  thickness, with an edge you can see. */
function bandProfile(from: number, to: number): LatheRing[] {
  const lift = LAP_STEP + 0.022
  return [
    { x: from, r: RADIUS + 0.002 },
    { x: from + 0.004, r: RADIUS + lift },
    { x: (from + to) / 2, r: RADIUS + lift },
    { x: to - 0.004, r: RADIUS + lift },
    { x: to, r: RADIUS + 0.002 },
  ]
}

/** How far down the leaf's picture a point on the body is (0 head, 1 foot),
 *  from where it is along the cigar. The cap is a quarter ellipse; the rest
 *  is straight. */
const CAP_ARC = (Math.PI / 2) * CAP * Math.sqrt((1 + (RADIUS / CAP) ** 2) / 2)
function leafV(x: number): number {
  const straight = BURN - (HEAD + CAP)
  const past = x - (HEAD + CAP)
  const along = past >= 0 ? CAP_ARC + past : CAP_ARC * Math.max(0, 1 + past / CAP)
  return along / (CAP_ARC + straight)
}

/** The body's surface: the leaf's lap is a real step that winds round it, and
 *  the bunch underneath is never perfectly round. */
function leafSurface(x: number, angle: number, r: number): number {
  // How far past the lap line this point is, in turns: 0 right on the lip.
  const turn = angle / (Math.PI * 2) - LAP_START - LAP_TURNS * leafV(x)
  const past = turn - Math.floor(turn)
  // Highest at the lip, sinking back to level over most of a turn. Faded out
  // on the cap, which has its own rounds of leaf, and at the burn.
  const live = Math.min(1, Math.max(0, (x - (HEAD + CAP * 0.6)) / 0.6)) * Math.min(1, (BURN - x) / 0.25)
  const lap = LAP_STEP * (1 - past) ** 1.5 * live
  const bunch = 0.009 * ringNoise(x * 0.7, angle, 3) + 0.004 * ringNoise(x * 2.1, angle, 12)
  return r * (1 + bunch) + lap
}

/** The ash in its own space: from the burn line (0) out to its end. The end
 *  is BLUNT: ash keeps the cigar's width all the way and stops at a flat,
 *  slightly dished face, the way it stood against the leaf that burned. */
function ashProfile(): LatheRing[] {
  const rings: LatheRing[] = []
  const wide = RADIUS * 1.012
  for (let x = 0; x < ASH - 0.06; x += 0.06) rings.push({ x, r: wide })
  // A crumbled corner, not a curve.
  rings.push({ x: ASH - 0.05, r: wide })
  rings.push({ x: ASH, r: wide * 0.95 })
  // The face.
  rings.push({ x: ASH + 0.012, r: wide * 0.86 })
  rings.push({ x: ASH + 0.004, r: wide * 0.6 })
  rings.push({ x: ASH - 0.02, r: wide * 0.3 })
  rings.push({ x: ASH - 0.03, r: 0 })
  return rings
}

function emberProfile(): LatheRing[] {
  return [
    { x: -0.13, r: RADIUS * 1.004 },
    { x: -0.06, r: RADIUS * 1.014 },
    { x: 0, r: RADIUS * 1.02 },
    { x: 0.07, r: RADIUS * 1.022 },
    { x: 0.14, r: RADIUS * 1.018 },
  ]
}

function cherryProfile(): LatheRing[] {
  const rings: LatheRing[] = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    rings.push({ x: 0.5 * Math.sin(t * Math.PI / 2), r: RADIUS * 0.94 * Math.cos(t * Math.PI / 2) })
  }
  rings[rings.length - 1] = { x: 0.5, r: 0 }
  return rings
}

// ── the artifact ──────────────────────────────────────────────────────

function makeCigar({ pixi, p3d }: DecorContext): DecorInstance {
  const owned: { destroy(...args: never[]): void }[] = []
  const textures: Texture[] = []

  const texture = (width: number, height: number, paint: (ctx: Ctx2D) => void, repeat = true): Texture => {
    const made = canvas(width, height)
    paint(made.ctx)
    const out = new pixi.Texture({
      source: new pixi.CanvasSource({
        resource: made.canvas,
        autoGenerateMipmaps: true,
        scaleMode: 'linear',
        mipmapFilter: 'linear',
        maxAnisotropy: 8,
        addressMode: repeat ? 'repeat' : 'clamp-to-edge',
      }),
    })
    textures.push(out)
    return out
  }

  const geometry = (arrays: LatheArrays): P.Geometry3D => {
    const made = new p3d.Geometry3D(arrays)
    owned.push(made)
    return made
  }

  const mesh = (shape: P.Geometry3D, material: P.BaseMaterial3D, parent: P.Container3D): P.Mesh3D =>
    new p3d.Mesh3D({
      geometry: shape, material, parent,
      castShadow: false, receiveShadow: false,
      eventMode: 'static', hitVolume: 'geometry',
    })

  const node = new p3d.Container3D()
  const rest = new p3d.Container3D({ parent: node })
  rest.rotation.z = TILT

  // ── leaf ──
  const wrapperMat = new p3d.Material3D({
    baseColorTexture: texture(1024, 2048, ctx => paintWrapper(ctx, 1024, 2048, false)),
    normalTexture: texture(1024, 2048, ctx => {
      paintWrapper(ctx, 1024, 2048, true)
      reliefToNormals(ctx, 1024, 2048, 3)
    }),
    roughness: 0.74,
    metallic: 0,
  })
  owned.push(wrapperMat)
  const body = mesh(
    geometry(lathe(bodyProfile(), LEAF_AROUND, leafSurface)),
    wrapperMat, rest,
  )

  // ── bands ──
  const paperBand = (from: number, to: number, height: number, paint: (ctx: Ctx2D, W: number, H: number, metal: boolean) => void): P.Mesh3D => {
    const material = new p3d.Material3D({
      baseColorTexture: texture(1024, height, ctx => paint(ctx, 1024, height, false)),
      metallicRoughnessTexture: texture(1024, height, ctx => paint(ctx, 1024, height, true)),
      roughness: 1,
      metallic: 1,
      // Lettering reads the way the band is wound: left to right, head up.
      uvTransform: new pixi.Matrix(-1, 0, 0, 1, 1, 0),
    })
    owned.push(material)
    const made = mesh(geometry(lathe(bandProfile(from, to), AROUND)), material, rest)
    // The seal faces whoever is looking, not the table.
    made.rotation.x = BAND_TURN
    return made
  }
  const band = paperBand(BAND_FROM, BAND_TO, 304, paintHiveBand)
  const second = paperBand(SECOND_FROM, SECOND_TO, 102, paintSecondBand)

  // ── fire ──
  const emberMat = new p3d.Material3D({
    baseColor: 0x0b0807,
    roughness: 1,
    emissive: { color: 0xffffff, strength: 2, texture: texture(512, 64, ctx => paintEmberGlow(ctx, 512, 64)) },
  })
  owned.push(emberMat)
  const ember = mesh(
    geometry(lathe(emberProfile(), AROUND, (x, angle, r) => r * (1 + 0.006 * ringNoise(x * 9, angle, 8)))),
    emberMat, rest,
  )
  ember.position.x = BURN

  const cherryMat = new p3d.Material3D({
    baseColor: 0x140907,
    roughness: 1,
    emissive: { color: 0xffffff, strength: 2.5, texture: texture(256, 128, ctx => paintCherry(ctx, 256, 128)) },
  })
  owned.push(cherryMat)
  const cherry = mesh(
    geometry(lathe(cherryProfile(), 40, (x, angle, r) => r * (1 + 0.03 * ringNoise(x * 5, angle, 21)))),
    cherryMat, rest,
  )
  cherry.position.x = BURN

  const glow = new p3d.PointLight({ color: 0xff7a26, intensity: 3, range: 9, parent: rest })
  glow.position.set(BURN + 0.2, RADIUS * 1.6, 0.6)

  // The air around the fire glows too: one soft light, always facing you.
  const halo = new p3d.ParticleContainer3D({
    texture: texture(64, 64, ctx => paintHalo(ctx, 64), false),
    capacity: 1,
    blendMode: 'add',
    parent: node,
  })
  halo.eventMode = 'none'

  // ── ash ──
  const grooves = ashGrooves()
  const ashMat = new p3d.Material3D({
    baseColorTexture: texture(512, 512, ctx => paintAsh(ctx, 512, 512, grooves)),
    roughness: 1,
    metallic: 0,
  })
  owned.push(ashMat)
  const ashShape = geometry(lathe(ashProfile(), AROUND, (x, angle, r) => {
    const v = x / ASH
    let cut = 0
    for (const groove of grooves) {
      // A ring is never level all the way round: it wanders with the angle.
      const wander = 0.006 * Math.sin(angle * 3 + groove.at * 40)
      cut += groove.depth * Math.exp(-(((v - groove.at - wander) / groove.width) ** 2))
    }
    const lump = 0.04 * ringNoise(x * 0.9, angle, 31)
    const flake = 0.026 * ringNoise(x * 2.3, angle, 5) + 0.008 * Math.sin(x * 37 + angle * 9)
    // Left alone at the burn line, so it meets the leaf cleanly.
    const free = Math.min(1, x / 0.3)
    return r * (1 + free * (lump + flake - Math.min(0.06, cut)))
  }))
  const ash = mesh(ashShape, ashMat, rest)
  ash.position.x = BURN
  // The piece that has just been knocked off, on its way down.
  const fallen = mesh(ashShape, ashMat, rest)
  fallen.visible = false
  fallen.eventMode = 'none'

  // ── smoke ──
  const smokeTexture = texture(128, 128, ctx => paintSmoke(ctx, 128), false)
  const smoke = new p3d.ParticleContainer3D({
    texture: smokeTexture,
    capacity: SMOKE_CAPACITY,
    blendMode: 'normal',
    parent: node,
  })
  smoke.eventMode = 'none'
  const px = new Float32Array(SMOKE_CAPACITY), py = new Float32Array(SMOKE_CAPACITY), pz = new Float32Array(SMOKE_CAPACITY)
  const age = new Float32Array(SMOKE_CAPACITY).fill(-1)
  const life = new Float32Array(SMOKE_CAPACITY)
  const spin = new Float32Array(SMOKE_CAPACITY)
  const body0 = new Float32Array(SMOKE_CAPACITY)
  const rise0 = new Float32Array(SMOKE_CAPACITY)
  const thick = new Float32Array(SMOKE_CAPACITY)
  let next = 0
  let owed = 0
  const random = seeded(5)
  const source = new p3d.Vector3()
  const mouth = { x: 0, y: 0, z: 0 }
  // One of the cigar's own units, as the frame has sized it. Smoke lives in
  // the room, not on the cigar, so everything about it is measured in these:
  // a cigar stood small smokes small.
  const reach = new p3d.Vector3()
  const along = { x: 0, y: 0, z: 0 }
  let unit = 1
  let warmed = false

  // ── state ──
  /** How much ash there is, 0..1 of a full one. */
  let ashLength = 1
  /** 0 a resting ember, 1 a hard draw. */
  let heat = 0
  /** Seconds since the last draw; the smoke of a draw comes after the glow. */
  let sinceDraw = 99
  const fall = { on: false, t: 0, x: 0, y: 0, vx: 0, vy: 0, turn: 0 }

  const draw = (): void => {
    heat = 1
    sinceDraw = 0
    ashLength = Math.min(1, ashLength + 0.05)
  }

  const knock = (): void => {
    fall.on = true
    fall.t = 0
    fall.x = BURN + ASH * ashLength * 0.12
    fall.y = 0
    fall.vx = 1.4
    fall.vy = 0.6
    fall.turn = 0
    fallen.visible = true
    fallen.scale.x = ashLength * 0.88
    ashLength = ASH_SHORT
    // The cherry is open to the air: it brightens on its own.
    heat = Math.max(heat, 0.75)
  }

  const emit = (x: number, y: number, z: number, strength: number): void => {
    const i = next
    next = (next + 1) % SMOKE_CAPACITY
    px[i] = x + (random() - 0.5) * 0.16 * unit
    py[i] = y + (random() - 0.5) * 0.05 * unit
    pz[i] = z + (random() - 0.5) * 0.3 * unit
    age[i] = 0
    life[i] = SMOKE_LIFE * (0.75 + random() * 0.5)
    spin[i] = random() * Math.PI * 2
    body0[i] = 0.26 + random() * 0.14 + strength * 0.22
    rise0[i] = SMOKE_RISE * (0.88 + random() * 0.24) * (1 + strength * 0.35)
    thick[i] = 0.13 + strength * 0.1
  }

  const update = (seconds: number, time: number): void => {
    // A few seconds of burning before anyone looks, so the smoke is already
    // up. Done on the first step, not when made: only by then has the frame
    // stood the cigar where its smoke should rise from.
    if (!warmed) {
      warmed = true
      for (let i = 240; i > 0; i--) update(1 / 60, time - i / 60)
    }
    const dt = Math.min(0.05, Math.max(0, seconds))
    sinceDraw += dt

    // Ember: never still, and it remembers a draw for a second or two.
    heat = Math.max(0, heat - dt / 1.9)
    const flicker = 0.5 + 0.5 * Math.sin(time * 5.3) * Math.sin(time * 2.1 + 1.3)
    const resting = 0.26 + 0.1 * flicker
    const lit = Math.min(1, resting + heat * 0.9)
    emberMat.emissive!.strength = 0.7 + lit * 5
    cherryMat.emissive!.strength = 1.2 + lit * 4.5
    glow.intensity = 1.2 + lit * 7 + (ashLength < 0.3 ? 3 : 0)

    // Ash: grows on its own, a little faster for each draw.
    if (ashLength < 1) ashLength = Math.min(1, ashLength + dt / ASH_GROW)
    ash.scale.x = ashLength
    if (fall.on) {
      fall.t += dt
      fall.vy -= 46 * dt
      fall.x += fall.vx * dt
      fall.y += fall.vy * dt
      fall.turn -= 2.6 * dt
      fallen.position.set(fall.x, fall.y, 0)
      fallen.rotation.z = fall.turn
      if (fall.t > 1.6) { fall.on = false; fallen.visible = false }
    }

    // Smoke leaves from the top of the burn line, wherever the frame has
    // stood the cigar.
    mouth.x = BURN + 0.04
    mouth.y = RADIUS * 0.82
    mouth.z = 0
    rest.toGlobal(mouth, source)
    along.x = mouth.x + 1
    along.y = mouth.y
    along.z = 0
    rest.toGlobal(along, reach)
    unit = Math.hypot(reach.x - source.x, reach.y - source.y, reach.z - source.z) || 1
    const lag = sinceDraw - 0.3
    const breath = lag > 0 ? Math.min(1, lag / 0.25) * Math.exp(-Math.max(0, lag - 0.25) / 0.8) : 0
    halo.setParticleAt(0, source.x, source.y - RADIUS * 0.5 * unit, source.z, (2.2 + lit * 3.2) * unit, 0, 0xff6418, 0.1 + lit * 0.42)
    halo.upload()
    owed += (SMOKE_RATE + (SMOKE_RATE_DRAW - SMOKE_RATE) * breath) * dt
    while (owed >= 1) {
      owed -= 1
      emit(source.x, source.y, source.z, breath)
    }

    const base = source.y
    for (let i = 0; i < SMOKE_CAPACITY; i++) {
      if (age[i] < 0) continue
      const a = (age[i] += dt)
      if (a >= life[i]) {
        age[i] = -1
        smoke.setParticleAt(i, 0, 0, 0, 0, 0, SMOKE_COLOR, 0)
        continue
      }
      // Every particle reads the same slow field, so neighbours move together
      // and the smoke holds as a ribbon; the field grows with height, which
      // is where a ribbon starts to wander and then tears.
      // The field is read in the cigar's units, so the ribbon keeps its
      // shape whatever size the cigar stands at.
      const h = Math.max(0, py[i] - base) / unit
      const sway = Math.min(1.5, 0.05 + 0.1 * h + 0.012 * h * h)
      const y = py[i] / unit, x = px[i] / unit, z = pz[i] / unit
      const vx = sway * (Math.sin(0.85 * y - 1.25 * time + 1.7) + 0.55 * Math.sin(2.1 * y + 0.7 * time + z * 0.8))
      const vz = sway * (Math.cos(0.75 * y - 1.05 * time) + 0.55 * Math.sin(1.7 * y - 0.9 * time + x * 0.8))
      const vy = rise0[i] * (0.5 + 0.5 * Math.exp(-a * 0.45))
      px[i] += vx * unit * dt
      py[i] += vy * unit * dt
      pz[i] += vz * unit * dt

      const t = a / life[i]
      const size = (body0[i] + a * 0.5 + h * 0.035) * unit
      const fadeIn = Math.min(1, a / 0.22)
      const alpha = thick[i] * fadeIn * (1 - t) ** 1.6
      smoke.setParticleAt(i, px[i], py[i], pz[i], size, spin[i] + a * 0.25, SMOKE_COLOR, alpha)
    }
    smoke.upload()
  }

  const tap = (part: P.Container3D): void => {
    if (part === ash && ashLength > 0.3) knock()
    else draw()
  }

  void body
  void band
  void second
  void ember
  void cherry

  return {
    node,
    extent: { x: (BURN + ASH - HEAD) + 1, y: RADIUS * 2 + 2.4, z: RADIUS * 2 + 1.2 },
    // Seen from a little round its lit end and a little above, turning idly.
    rest: { yaw: 0.5, pitch: 0.2, sway: 0.42 },
    update,
    tap,
    dispose(): void {
      node.destroy({ children: true })
      for (const thing of owned) { try { thing.destroy() } catch { /* already gone */ } }
      for (const made of textures) { try { made.destroy(true) } catch { /* already gone */ } }
    },
  }
}

export const cigarDecor: DecorArtifact = {
  name: 'cigar',
  label: 'a lit cigar',
  hint: 'Press the cigar to draw on it. Press the ash to knock it off.',
  make: makeCigar,
}
