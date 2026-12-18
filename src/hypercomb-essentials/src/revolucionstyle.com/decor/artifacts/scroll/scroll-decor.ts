// revolucionstyle.com/decor/artifacts/scroll/scroll-decor.ts
//
// THE SCROLL — a sheet of paper between two rollers, where the cigar's notes
// are written (plan 9.2, W1-22).
//
// One artifact (kit/decor.ts): two rollers with brass ends, and a sheet hung
// between them with a torn edge down each side. The sheet is the kit's paper
// (look/materials.ts: fibre, no gloss), the rollers are paper wound tight,
// their ends the kit's brass, and every colour is the look's. The words it
// carries are painted into the sheet itself, so they turn and roll with it.
//
// THE WORDS NEVER LOSE A LETTER. They are set by the journal's one text
// engine (kit/text-layout.ts, through scroll-type.ts): real line fitting in
// the look's hand, a page of whole lines at a time. When the first page is
// full the words go on to a second, and a third: the page shows its number
// (`1 / 2`) under the words, and a ribbon hangs from the lower roller. A
// press on the ribbon turns to the next page, the sheet rolling up and down
// again as it does (at once, where less motion was asked for). Nothing is
// ever left off.
//
// THE BOX IS SET AS THE SHEET IS. The page this states (`page`) carries the
// way the scroll sets words (`typeset`), so the writing box over it
// (scene/writing) shows what is typed in exactly the lines the sheet will
// paint, and `show`, so the sheet comes back at the page the pen was on.
//
// THE WORDS READ HOWEVER SMALL THE SHEET IS DRAWN. The page is one picture
// with a smaller copy of itself for each halving of its size, which the
// screen picks by how large the sheet is drawn. Each copy is painted at its
// own size, not shrunk from the largest, and on each the pen presses as
// hard as it must for its line to stay at least `PEN_LEAST` of a pixel of
// that copy: the words keep their ink when the sheet is a small thing in a
// room on a phone, without the sheet knowing how large it is drawn. Seen
// close, it is the fountain pen's own line.
//
// THE PAPER is the kit's, laid finer and turned off the square: the kit's
// picture is laid twice over, at two turns and two sizes, so its strands run
// every way and are a hair wide where the sheet is seen whole, and its
// relief only catches the light (`FIBRE_LAYS`). The rollers wear the same
// paper turned the same way.
//
// A press on a roller rolls it up or lets it down. A press on the sheet asks
// the frame to let the participant write (`DecorAsk` 'write'); the frame
// hands the words back with `write`.
//
// The rollers lie along X. The top roller stays where it is; the bottom one
// rides up the sheet as it is rolled.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorArtifactV2, DecorAsk, DecorContext, DecorInstance } from '../../kit/decor.js'
import { lathe, seeded, type LatheArrays, type LatheRing } from '../../kit/lathe.js'
import { blankCanvas, canvasTexture, refreshTexture, type Ctx2D } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import { canvasMeasurer, fontReady, textFont } from '../../kit/text-layout.js'
import { KEY_FROM, LOOK, MATERIAL_TINT, TYPE, rgba, shadow, type Look, type Tier } from '../../look/journal-look.js'
import {
  MATERIAL_PRESETS, makeMaterial, materialPath, materialSupport, paintMaterialMaps, reliefToNormalMap, type MaterialMaps,
} from '../../look/materials.js'
import { makeContactShadow, shadowFall } from '../../look/light.js'
import {
  SHEET_LINE, SHEET_MARGIN_BOTTOM, SHEET_MARGIN_SIDE, SHEET_MARGIN_TOP, SHEET_MEASURE, SHEET_PAGE_TALL, SHEET_PAGE_WIDE,
  SHEET_PX_PER_REM, SHEET_ROOM, SheetLeaves, typesetSheet, type SheetTypeset,
} from './scroll-type.js'
import { SCROLL_KEYS, scrollWord, type ScrollSay } from './scroll-words.js'

// ── the scroll's measure ──────────────────────────────────────────────

const SHEET_WIDE = 9.6
const SHEET_TALL = 11
const TOP = SHEET_TALL / 2
const ROLLER = 0.6
/** Half the length of the paper-wound barrel, then the brass collar, then
 *  the knob at the very end. */
const BARREL = 5.3
const COLLAR = 5.78
const KNOB = 6.5
/** The sheet leaves the rollers at their front. */
const SHEET_FRONT = ROLLER * 0.5
/** How much of the sheet shows when it is rolled up. */
const ROLLED = 0.1
const EXTENT = { x: KNOB * 2, y: SHEET_TALL + 2.6, z: 2.4 }

/** The ribbon that turns the page: how wide, how long, and how far in from
 *  the sheet's right edge it hangs. */
const RIBBON_WIDE = 0.62
const RIBBON_LONG = 1.12
const RIBBON_IN = 1.25
/** The room round the ribbon a press still finds it in, so a fingertip need
 *  not land on the ribbon itself (look `TOUCH_MIN_REM` on a phone). */
const RIBBON_REACH = { wide: 1.7, long: 1.5 }

/** Where the page's number sits, under the last line, over the lower
 *  roller's shadow. */
const FOLIO_BASELINE = SHEET_PAGE_TALL - SHEET_MARGIN_BOTTOM + 46
/** The page's number is written in the same hand, a little smaller than
 *  the words, so it reads wherever the words do. */
const FOLIO_SIZE = 0.8
/** The pen's weight: each word is drawn, then gone over once in its own
 *  ink this wide (texture pixels), as a fountain pen lays its line. */
const PEN_WEIGHT = 1.4
/** The least the pen's line is on any copy of the page, in that copy's own
 *  pixels: on the smaller copies the screen draws a sheet seen small with,
 *  the pen presses harder, so a word keeps a core of ink however small it
 *  is drawn (see the head of this file). */
const PEN_LEAST = 0.7
/** How deep the rollers' shadow reaches onto the sheet. */
const ROLLER_SHADE = 64

/** How fast the sheet rolls, and how much faster it rolls to turn a page. */
const ROLL_RATE = 4.5
const TURN_RATE = 7

// ── paint ─────────────────────────────────────────────────────────────

/** The torn outline of the sheet: straight across the top and bottom (the
 *  rollers hide them), ragged down both sides. */
function tornOutline(ctx: Ctx2D, W: number, H: number): void {
  const random = seeded(4417)
  const side = (x: number, inward: number, from: number, to: number): void => {
    const steps = 46
    let drift = 0
    for (let i = 1; i <= steps; i++) {
      const y = from + ((to - from) * i) / steps
      drift = drift * 0.6 + (random() - 0.5) * 16
      const bite = random() < 0.12 ? random() * 16 : 0
      ctx.lineTo(x + inward * (12 + drift + bite + Math.sin(i * 0.5) * 5), y)
    }
  }
  ctx.beginPath()
  ctx.moveTo(14, 0)
  ctx.lineTo(W - 14, 0)
  side(W - 6, -1, 0, H)
  ctx.lineTo(14, H)
  side(6, 1, H, 0)
  ctx.closePath()
}

/** The kit's paper maps, painted once per scroll: the picture the fibre is
 *  painted from, and the same paper at half the size, whose relief is laid
 *  as finely as the sheet's relief map holds it (one strand of it a texel,
 *  not two). The same seed paints the same paper at either size. */
const PAPER_SEED = 9021
const paperMaps = (): MaterialMaps | null => paintMaterialMaps('paper', { tint: 'sheet', size: 256, seed: PAPER_SEED })
const paperRelief = (): MaterialMaps | null => paintMaterialMaps('paper', { tint: 'sheet', size: 128, seed: PAPER_SEED })

/**
 * How the paper's picture is laid on the sheet. The kit's picture runs its
 * strands along its own edges; laid square it draws a grid of grooves and
 * cells, which no paper has. So it is laid twice, each time turned off the
 * square by a step of whole pictures (`step`: so many across, so many down,
 * which keeps it tiling) and shrunk so that `tiles` such steps cross the
 * sheet: the strands run four ways at once, none straight across or down,
 * and each is a hair wide where the sheet is seen whole. The second lay
 * shows through the first by its `weight`.
 */
const FIBRE_LAYS = [
  { step: [2, 1], tiles: 2.2, weight: 1 },
  { step: [3, -1], tiles: 1.6, weight: 0.45 },
] as const

/** How steep the sheet's fibre stands: enough to catch the light, too little
 *  to draw a shape. Its strands are finer than the kit's picture, so its
 *  slopes are steeper for the same relief; this is less than the kit's own. */
const SHEET_RELIEF = MATERIAL_PRESETS.paper.relief * 0.3

/** The rollers' paper, turned as the sheet's is: once round the roller is a
 *  whole step of the picture (two across, one down), so it meets itself
 *  without a seam; along the roller it runs three steps the other way. */
const ROLLER_LAY = { around: [2, 1], along: [-3, 6] } as const

/** Where a lay puts a point of the sheet (0..1 each way) on the kit's
 *  picture, in pictures. */
function laid(lay: (typeof FIBRE_LAYS)[number], u: number, v: number): [number, number] {
  const [a, b] = lay.step
  return [(a * u - b * v) * lay.tiles, (b * u + a * v) * lay.tiles]
}

/** The kit's relief at a point of its picture (in pictures), smoothly. */
function reliefAt(maps: MaterialMaps, x: number, y: number): number {
  const n = maps.size
  const fx = (((x % 1) + 1) % 1) * n, fy = (((y % 1) + 1) % 1) * n
  const x0 = Math.floor(fx), y0 = Math.floor(fy)
  const tx = fx - x0, ty = fy - y0
  const x1 = (x0 + 1) % n, y1 = (y0 + 1) % n
  const r = maps.relief
  const top = r[y0 * n + x0]! * (1 - tx) + r[y0 * n + x1]! * tx
  const bottom = r[y1 * n + x0]! * (1 - tx) + r[y1 * n + x1]! * tx
  return top * (1 - ty) + bottom * ty
}

/** The sheet's relief, `size` texels each way over the whole sheet, laid as
 *  its picture is (`FIBRE_LAYS`). */
function sheetRelief(maps: MaterialMaps, size: number): Float32Array {
  const out = new Float32Array(size * size)
  const total = FIBRE_LAYS.reduce((sum, lay) => sum + lay.weight, 0)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size
      let sum = 0
      for (const lay of FIBRE_LAYS) {
        const [px, py] = laid(lay, u, v)
        sum += reliefAt(maps, px, py) * lay.weight
      }
      out[y * size + x] = sum / total
    }
  }
  return out
}

/**
 * The bare sheet: the kit's paper with its fibre, worn toward its torn edge
 * (the paper's own edge tint, where no word is ever written), and in the
 * shadow of each roller at top and bottom. Outside the torn outline it is
 * clear. Every lay of the fibre is mixed only toward the fibre's tint, so
 * nothing under the words is darker than the sheet's floor.
 */
function paintPaper(ctx: Ctx2D, W: number, H: number, maps: MaterialMaps | null, look: Look): void {
  ctx.clearRect(0, 0, W, H)
  ctx.save()
  tornOutline(ctx, W, H)
  ctx.clip()

  ctx.fillStyle = MATERIAL_TINT.paper.sheet
  ctx.fillRect(0, 0, W, H)
  if (maps && typeof ImageData === 'function' && typeof DOMMatrix === 'function') {
    const tile = blankCanvas(maps.size, maps.size)
    tile.ctx.putImageData(new ImageData(Uint8ClampedArray.from(maps.albedo), maps.size, maps.size), 0, 0)
    const S = maps.size
    for (const lay of FIBRE_LAYS) {
      const fibre = ctx.createPattern(tile.canvas, 'repeat')
      if (!fibre?.setTransform) continue
      // The sheet's pixels to the picture's, as `laid` puts them; the
      // pattern is handed the way back.
      const [a, b] = lay.step
      const k = S * lay.tiles
      fibre.setTransform(new DOMMatrix([(k * a) / W, (k * b) / W, (-k * b) / H, (k * a) / H, 0, 0]).inverse())
      ctx.globalAlpha = lay.weight
      ctx.fillStyle = fibre
      ctx.fillRect(0, 0, W, H)
    }
    ctx.globalAlpha = 1
  }

  // The torn edge is worn: the paper's edge tint, deepest at the tear.
  for (const [wide, alpha] of [[60, 0.3], [26, 0.5], [8, 0.85]] as const) {
    tornOutline(ctx, W, H)
    ctx.lineWidth = wide
    ctx.strokeStyle = rgba(MATERIAL_TINT.paper.edge, alpha)
    ctx.stroke()
  }
  // Under each roller the sheet is in its shadow.
  for (const [from, to] of [[0, ROLLER_SHADE], [H, H - ROLLER_SHADE]] as const) {
    const shade = ctx.createLinearGradient(0, from, 0, to)
    shade.addColorStop(0, shadow(0.3, look))
    shade.addColorStop(1, shadow(0, look))
    ctx.fillStyle = shade
    ctx.fillRect(0, Math.min(from, to), W, ROLLER_SHADE)
  }
  ctx.restore()
}

/** Where a line's baseline sits in its row, as a page lays a line of this
 *  font in a line box of this height (half the leading above, half below),
 *  so the painted line and the typed one stand on the same baseline. */
function baselineIn(ctx: Ctx2D, set: SheetTypeset): number {
  ctx.save()
  ctx.font = set.font
  const metrics = ctx.measureText('Hg')
  ctx.restore()
  const ascent = metrics.fontBoundingBoxAscent > 0 ? metrics.fontBoundingBoxAscent : set.size * 0.8
  const descent = metrics.fontBoundingBoxDescent > 0 ? metrics.fontBoundingBoxDescent : set.size * 0.2
  return (set.line - (ascent + descent)) / 2 + ascent
}

/** How far a run of the hand reaches below its baseline, as the canvas
 *  measures it, in the page's pixels: the letters' own reach where the
 *  canvas says it, else the font's, else a third of the hand. */
function descentOf(ctx: Ctx2D, set: SheetTypeset, text: string): number {
  ctx.save()
  ctx.font = set.font
  const metrics = ctx.measureText(text)
  ctx.restore()
  if (metrics.actualBoundingBoxDescent > 0) return metrics.actualBoundingBoxDescent
  if (metrics.fontBoundingBoxDescent > 0) return metrics.fontBoundingBoxDescent
  return set.size / 3
}

/** Half the flourish's diamond, from its middle to its tip, in the page's pixels. */
const FLOURISH_HALF = 6
/** What is kept clear between the name's lowest letter and the top of its
 *  flourish: about three pixels as the sheet is read at the reader's own
 *  size (a pixel is a sixteenth of a rem), in the page's pixels. */
const FLOURISH_CLEAR = (3 / 16) * SHEET_PX_PER_REM

/** A small flourish under the cigar's name: a rule in the name's ink that
 *  thins to nothing, from a gilt diamond at its start. */
function flourish(ctx: Ctx2D, from: number, y: number, wide: number, toward: 1 | -1): void {
  const to = from + toward * wide
  const rule = ctx.createLinearGradient(from, 0, to, 0)
  rule.addColorStop(0, rgba(LOOK.nameRed, 0.75))
  rule.addColorStop(1, rgba(LOOK.nameRed, 0))
  ctx.strokeStyle = rule
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(from, y)
  ctx.lineTo(to, y)
  ctx.stroke()
  const at = from + toward * 18
  ctx.fillStyle = LOOK.gilt
  ctx.beginPath()
  ctx.moveTo(at, y - FLOURISH_HALF)
  ctx.lineTo(at + 8, y)
  ctx.lineTo(at, y + FLOURISH_HALF)
  ctx.lineTo(at - 8, y)
  ctx.closePath()
  ctx.fill()
}

/** How wide the pen's line is on a copy of the page drawn at `scale` of its
 *  full size, in the full page's pixels: its own weight, or `PEN_LEAST` of a
 *  pixel of that copy where its own would be thinner. */
export function penOn(scale: number): number {
  return Math.max(PEN_WEIGHT, PEN_LEAST / Math.max(1e-6, scale))
}

/**
 * One page of the words, as they were set: every line of the page on the
 * sheet's ruling, each run in its ink, the name's flourish under its last
 * line, and the page's number under the words when there is more than one.
 * `pen` is how wide the pen's line is, in the page's pixels (`penOn`).
 */
export function paintScrollPage(ctx: Ctx2D, set: SheetTypeset, page: number, say?: ScrollSay, pen = PEN_WEIGHT): void {
  const sit = baselineIn(ctx, set)
  ctx.save()
  ctx.font = set.font
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${set.tracking}px`
  ctx.textBaseline = 'alphabetic'
  ctx.lineWidth = pen
  ctx.lineJoin = 'round'
  const ink = (text: string, x: number, y: number, colour: string): void => {
    ctx.fillStyle = colour
    ctx.fillText(text, x, y)
    ctx.strokeStyle = colour
    ctx.strokeText(text, x, y)
  }
  for (const line of set.lines) {
    if (line.page !== page) continue
    const baseline = SHEET_MARGIN_TOP + line.row * SHEET_LINE + sit
    const piece = (run: { start: number; end: number }): string => line.text.slice(run.start - line.start, run.end - line.start)
    ctx.direction = line.direction
    if (line.direction === 'rtl') {
      // From the right edge leftward, run by run in the text's order.
      ctx.textAlign = 'right'
      let x = SHEET_MARGIN_SIDE + line.inset + line.width
      for (const run of line.runs) {
        const text = piece(run)
        ink(text, x, baseline, run.ink)
        x -= set.width(text)
      }
    } else {
      ctx.textAlign = 'left'
      let x = SHEET_MARGIN_SIDE + line.inset
      for (const run of line.runs) {
        const text = piece(run)
        ink(text, x, baseline, run.ink)
        x += set.width(text)
      }
    }
  }
  ctx.restore()

  // The name's flourish, under the last line it takes, where that is on this
  // page: below its lowest letter (W2-CT, MS1.13: it ran through the hand's
  // descenders), with a little kept clear between.
  if (set.name !== null) {
    const named = set.lines.filter(line => line.paragraph === set.name)
    const last = named[named.length - 1]
    if (last && last.page === page && last.text) {
      const y = SHEET_MARGIN_TOP + last.row * SHEET_LINE + sit + descentOf(ctx, set, last.text) + FLOURISH_CLEAR + FLOURISH_HALF
      const wide = Math.min(SHEET_MEASURE, last.width + 40)
      if (last.direction === 'rtl') flourish(ctx, SHEET_MARGIN_SIDE + last.inset + last.width, y, wide, -1)
      else flourish(ctx, SHEET_MARGIN_SIDE + last.inset, y, wide, 1)
    }
  }

  if (!set.invitation && set.pages > 1) {
    ctx.save()
    ctx.font = textFont('hand', SHEET_PX_PER_REM * FOLIO_SIZE).font
    ctx.fillStyle = ctx.strokeStyle = LOOK.inkQuiet
    ctx.lineWidth = pen
    ctx.lineJoin = 'round'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    const folio = scrollWord(SCROLL_KEYS.folio, { page: page + 1, pages: set.pages }, say)
    ctx.fillText(folio, SHEET_PAGE_WIDE / 2, FOLIO_BASELINE)
    ctx.strokeText(folio, SHEET_PAGE_WIDE / 2, FOLIO_BASELINE)
    ctx.restore()
  }
}

// ── shape ─────────────────────────────────────────────────────────────

/** The barrel of a roller, end to end. */
function barrelProfile(): LatheRing[] {
  const rings: LatheRing[] = []
  for (let x = -BARREL; x <= BARREL + 1e-6; x += BARREL / 12) rings.push({ x, r: ROLLER })
  return rings
}

/** One brass end, on the +X side: a ridged collar over the barrel's end, a
 *  waist, and a rounded knob closing to a point. */
function finialProfile(): LatheRing[] {
  const rings: LatheRing[] = [{ x: BARREL - 0.16, r: ROLLER * 0.98 }]
  // Three ridges on the collar.
  const ridges = 3
  for (let i = 0; i <= ridges * 8; i++) {
    const t = i / (ridges * 8)
    const x = BARREL - 0.14 + t * (COLLAR - BARREL + 0.14)
    rings.push({ x, r: ROLLER * 1.2 + Math.abs(Math.sin(t * Math.PI * ridges)) * 0.11 })
  }
  // Waist, then the knob.
  rings.push({ x: COLLAR + 0.02, r: ROLLER * 0.92 })
  rings.push({ x: COLLAR + 0.1, r: ROLLER * 0.88 })
  const long = KNOB - COLLAR - 0.1
  for (let i = 1; i <= 14; i++) {
    const t = i / 14
    rings.push({ x: COLLAR + 0.1 + t * long, r: ROLLER * (0.88 + 0.34 * Math.sin(t * Math.PI * 0.62)) * Math.sqrt(Math.max(0, 1 - t ** 6)) })
  }
  rings.push({ x: KNOB, r: 0 })
  return rings
}

/** The sheet: a flat hanging page, its top edge at y = 0, bowed a breath
 *  toward the viewer in the middle so the light finds it. */
function sheetArrays(): LatheArrays {
  const across = 8, down = 28
  const cols = across + 1, rows = down + 1
  const positions = new Float32Array(cols * rows * 3)
  const normals = new Float32Array(cols * rows * 3)
  const uvs = new Float32Array(cols * rows * 2)
  const indices = new Uint32Array(across * down * 6)
  const bow = (v: number): number => Math.sin(v * Math.PI) * 0.16
  for (let j = 0; j < rows; j++) {
    const v = j / down
    // The slope of the bow, for the light.
    const slope = (Math.cos(v * Math.PI) * 0.16 * Math.PI) / SHEET_TALL
    const length = Math.hypot(slope, 1)
    for (let i = 0; i < cols; i++) {
      const u = i / across
      const at = (j * cols + i) * 3
      positions[at] = (u - 0.5) * SHEET_WIDE
      positions[at + 1] = -v * SHEET_TALL
      positions[at + 2] = bow(v)
      normals[at] = 0
      normals[at + 1] = slope / length
      normals[at + 2] = 1 / length
      uvs[(j * cols + i) * 2] = u
      uvs[(j * cols + i) * 2 + 1] = v
    }
  }
  let k = 0
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * cols + i, b = a + cols
      // Counter-clockwise seen from the front.
      indices[k++] = a; indices[k++] = b; indices[k++] = a + 1
      indices[k++] = a + 1; indices[k++] = b; indices[k++] = b + 1
    }
  }
  return { positions, normals, uvs, indices }
}

/** A flat strip facing the viewer, its top edge at y = 0, its foot cut in a
 *  swallowtail notch, as a bookmark ribbon is. */
function ribbonArrays(wide: number, long: number, notch: number): LatheArrays {
  const w = wide / 2
  return {
    // Top left, top right, foot right, notch, foot left.
    positions: new Float32Array([-w, 0, 0, w, 0, 0, w, -long, 0, 0, -long + notch, 0, -w, -long, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0.5, 1 - notch / long, 0, 1]),
    // Counter-clockwise seen from the front.
    indices: new Uint32Array([0, 4, 3, 0, 3, 1, 1, 3, 2]),
  }
}

/** A plain rectangle facing the viewer, its top edge at y = 0. */
function padArrays(wide: number, long: number): LatheArrays {
  const w = wide / 2
  return {
    positions: new Float32Array([-w, 0, 0, w, 0, 0, -w, -long, 0, w, -long, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

// ── the page's copies ─────────────────────────────────────────────────

/** One copy of the page, at a size the screen may draw the sheet at: its
 *  canvas, how much of the full page it is each way, and its picture as the
 *  screen keeps it. */
interface PageCopy {
  readonly canvas: HTMLCanvasElement
  readonly ctx: Ctx2D
  readonly scaleX: number
  readonly scaleY: number
  readonly bytes: Uint8Array
}

/** The page at its full size and at every halving of it, down to a single
 *  pixel, as the screen asks for a picture's smaller copies. None where
 *  there is no canvas to paint on. */
function pageCopies(): PageCopy[] {
  const out: PageCopy[] = []
  if (typeof document === 'undefined') return out
  let w = SHEET_PAGE_WIDE, h = SHEET_PAGE_TALL
  for (;;) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    // Each copy is read back whenever it is painted.
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return []
    out.push({ canvas, ctx, scaleX: w / SHEET_PAGE_WIDE, scaleY: h / SHEET_PAGE_TALL, bytes: new Uint8Array(w * h * 4) })
    if (w === 1 && h === 1) return out
    w = Math.max(1, w >> 1)
    h = Math.max(1, h >> 1)
  }
}

/** The library takes a picture's own smaller copies, uncompressed, from
 *  8.23 on (its WebGL path writes them as plain pixels there; before, it
 *  hands every such picture to the GPU as a compressed one, which shows
 *  nothing). The version is asked, not guessed: a host may run another. */
export function handsCopies(pixi: unknown): boolean {
  const version = (pixi as { VERSION?: unknown }).VERSION
  const [major, minor] = typeof version === 'string' ? version.split('.').map(part => parseInt(part, 10)) : []
  if (!Number.isFinite(major) || !Number.isFinite(minor)) return false
  return major! > 8 || (major === 8 && minor! >= 23)
}

/** Paint every copy of one page: the bare paper drawn at the copy's size,
 *  the words on it with the pen as hard as that copy needs (`penOn`), and
 *  the copy read back with its colour weighed by how much of it there is,
 *  as the screen keeps a picture. */
function paintCopies(copies: readonly PageCopy[], blank: HTMLCanvasElement, set: SheetTypeset, page: number, say?: ScrollSay): void {
  for (const copy of copies) {
    const { ctx, canvas } = copy
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(copy.scaleX, 0, 0, copy.scaleY, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(blank, 0, 0)
    paintScrollPage(ctx, set, page, say, penOn(Math.min(copy.scaleX, copy.scaleY)))
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    const bytes = copy.bytes
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3]!
      const k = a / 255
      bytes[i] = a === 255 ? data[i]! : Math.round(data[i]! * k)
      bytes[i + 1] = a === 255 ? data[i + 1]! : Math.round(data[i + 1]! * k)
      bytes[i + 2] = a === 255 ? data[i + 2]! : Math.round(data[i + 2]! * k)
      bytes[i + 3] = a
    }
  }
}

// ── the artifact ──────────────────────────────────────────────────────

/** The page the scroll states: where the words go, and how the scroll sets
 *  them, so a writing box can show them as the sheet will. */
export interface ScrollPage extends NonNullable<DecorInstance['page']> {
  /** The words as the sheet sets them (scroll-type.ts). */
  typeset(words: string, invitation?: string): SheetTypeset
  /** Turn to a page of what is written, from 0; held to the pages there are. */
  show(page: number): void
}

/** Less motion was asked for where nothing hosts the scroll to say so. */
const askedLessMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function makeScroll(context: DecorContext): DecorInstance {
  const { pixi, p3d, scene } = context
  const owned = new Owned()
  const look: Look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = scene?.calm ?? askedLessMotion()
  const say: ScrollSay | undefined = scene ? (key, params) => scene.t(key, params) : undefined
  // The whole context: the renderer it is lent tells what the device can do.
  const support = materialSupport(context)

  const geometry = (arrays: LatheArrays): P.Geometry3D => owned.thing(new p3d.Geometry3D(arrays))
  const mesh = (shape: P.Geometry3D, material: P.BaseMaterial3D, parent: P.Container3D): P.Mesh3D =>
    new p3d.Mesh3D({
      geometry: shape, material, parent,
      castShadow: false, receiveShadow: false,
      eventMode: 'static', hitVolume: 'geometry',
    })

  const node = new p3d.Container3D()

  // ── the sheet ──
  // The bare paper is painted once; the page is that plus the words, at
  // every size the screen may draw it (see the head of this file). Where the
  // library cannot be handed its smaller copies, it makes them itself from
  // the full page, as it does for any picture.
  const maps = paperMaps()
  const blank = blankCanvas(SHEET_PAGE_WIDE, SHEET_PAGE_TALL)
  paintPaper(blank.ctx, SHEET_PAGE_WIDE, SHEET_PAGE_TALL, maps, look)
  const Copied = handsCopies(pixi) ? (pixi as { CompressedSource?: typeof import('pixi.js').CompressedSource }).CompressedSource : undefined
  const copies = typeof Copied === 'function' ? pageCopies() : []
  const whole = copies.length ? null : blankCanvas(SHEET_PAGE_WIDE, SHEET_PAGE_TALL)
  const pageTexture = owned.texture(Copied && copies.length
    ? new pixi.Texture({
      source: new Copied({
        resource: copies.map(copy => copy.bytes),
        width: SHEET_PAGE_WIDE,
        height: SHEET_PAGE_TALL,
        format: 'rgba8unorm',
        // Weighed by how much of it there is when it is read back, as a
        // canvas is when the screen takes it.
        alphaMode: 'premultiplied-alpha',
        scaleMode: 'linear',
        mipmapFilter: 'linear',
        maxAnisotropy: 8,
        addressMode: 'clamp-to-edge',
      }),
    })
    : canvasTexture({ pixi }, whole!.canvas, { repeat: false }))
  const measurer = canvasMeasurer(blankCanvas(1, 1).ctx)

  // The fibre's relief, laid as its picture is (`FIBRE_LAYS`), so the
  // strands that are seen are the strands that catch the light.
  let fibre: Texture | undefined
  const relief = tier !== 'low' ? paperRelief() : null
  if (relief) {
    const across = 512
    fibre = owned.texture(new pixi.Texture({
      source: new pixi.BufferImageSource({
        resource: reliefToNormalMap(sheetRelief(relief, across), across, SHEET_RELIEF),
        width: across,
        height: across,
        format: 'rgba8unorm',
        autoGenerateMipmaps: true,
        scaleMode: 'linear',
        mipmapFilter: 'linear',
        addressMode: 'clamp-to-edge',
      }),
    }))
  }

  // Paper as the kit makes it (materials.ts, `paper`: no gloss), wearing the
  // page, with the torn edge cut out of it.
  const unrolled = new pixi.Matrix()
  const sheetShows = {
    baseColorTexture: pageTexture,
    normalTexture: fibre,
    alphaMode: 'mask' as const,
    alphaCutoff: 0.5,
    doubleSided: true,
    uvTransform: unrolled,
  }
  const sheetMat: P.BaseMaterial3D = owned.thing(materialPath('paper', support, { tier }) === 'full'
    ? new p3d.Material3D({ ...sheetShows, roughness: 1, metallic: 0, specular: { factor: 0.18 } })
    : new p3d.PhongMaterial({ ...sheetShows, shininess: 4, specularStrength: 0 }))
  const sheet = mesh(geometry(sheetArrays()), sheetMat, node)
  sheet.position.set(0, TOP, SHEET_FRONT)

  // ── the rollers ──
  // Paper wound tight, a shade deeper than the sheet, its fibre turned off
  // the square as the sheet's is (`ROLLER_LAY`); brass at each end.
  const barrelMat = owned.thing(makeMaterial({ pixi, p3d }, 'paper', { tint: 'edge', support, tier, seed: 733 }))
  const [aroundX, aroundY] = ROLLER_LAY.around, [alongX, alongY] = ROLLER_LAY.along
  barrelMat.material.uvTransform = new pixi.Matrix(aroundX, aroundY, alongX, alongY, 0, 0)
  const brassMat = owned.thing(makeMaterial({ pixi, p3d }, 'brass', { support, tier, seed: 1618 }))
  const barrelShape = geometry(lathe(barrelProfile(), 40))
  const finialShape = geometry(lathe(finialProfile(), 40))

  const roller = (): P.Container3D => {
    const made = new p3d.Container3D({ parent: node })
    mesh(barrelShape, barrelMat.material, made)
    mesh(finialShape, brassMat.material, made)
    // The other end is the same shape turned about.
    const other = mesh(finialShape, brassMat.material, made)
    other.rotation.y = Math.PI
    return made
  }
  const upper = roller()
  upper.position.set(0, TOP, 0)
  const lower = roller()

  // ── the ribbon that turns the page ──
  // Leather, hanging from under the lower roller, where a hand reaches for
  // the next page. It hangs only while there is one.
  const leather = owned.thing(makeMaterial({ pixi, p3d }, 'leather', { tint: 'cordovan', support, tier, repeat: [1, 2], seed: 52 }))
  const ribbon = mesh(geometry(ribbonArrays(RIBBON_WIDE, RIBBON_LONG, RIBBON_WIDE * 0.42)), leather.material, node)
  // Unseen room round it that a press still finds it by.
  const reachMat = owned.thing(new p3d.FlatMaterial({ alphaMode: 'blend', alpha: 0, fog: false }))
  const reach = mesh(geometry(padArrays(RIBBON_REACH.wide, RIBBON_REACH.long)), reachMat, node)

  // ── its shadow on the surface behind it ──
  const fallen = owned.thing(makeContactShadow({ pixi, p3d }, { fall: height => shadowFall(KEY_FROM, height), look }, {
    width: SHEET_WIDE + ROLLER, depth: SHEET_TALL + ROLLER * 2, lift: 0.9, level: 'rest', round: false, tier,
  }))
  node.addChild(fallen.node)

  // ── the words ──
  const leaves = new SheetLeaves(measurer)
  let gone = false

  const repaint = (): void => {
    const set = leaves.set
    if (copies.length) paintCopies(copies, blank.canvas, set, leaves.shown, say)
    else if (whole) {
      whole.ctx.clearRect(0, 0, SHEET_PAGE_WIDE, SHEET_PAGE_TALL)
      whole.ctx.drawImage(blank.canvas, 0, 0)
      paintScrollPage(whole.ctx, set, leaves.shown, say)
    }
    refreshTexture(pageTexture)
    const more = !set.invitation && set.pages > 1
    ribbon.visible = more
    reach.visible = more
  }

  /** The hand may still be on its way: set the words again once it lands. */
  const awaitHand = (): void => {
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined
    const set = leaves.set
    const sample = set.text.slice(0, 64) || 'a'
    if (!fonts || fonts.check(set.font, sample)) return
    void fontReady(set.font, sample).then(ready => {
      if (!ready || gone || leaves.set !== set) return
      leaves.again()
      repaint()
    })
  }

  const write = (next: string, invitation?: string): void => {
    if (gone) return
    leaves.write(next, invitation)
    repaint()
    awaitHand()
  }
  repaint()

  // ── rolling ──
  let open = calm ? 1 : ROLLED
  let toOpen = 1
  /** The page being turned to while the sheet rolls up for it. */
  let turning: number | null = null

  const hang = (): void => {
    sheet.scale.set(1, open, 1)
    // The page stays where it is on the paper; less of it shows.
    unrolled.set(1, 0, 0, open, 0, 0)
    sheetMat.uvTransform = unrolled
    const foot = TOP - SHEET_TALL * open
    lower.position.set(0, foot, 0)
    // The lower roller turns as it takes the sheet up.
    lower.rotation.x = (1 - open) * SHEET_TALL / ROLLER
    ribbon.position.set(SHEET_WIDE / 2 - RIBBON_IN, foot - ROLLER * 0.2, ROLLER * 0.84)
    reach.position.set(SHEET_WIDE / 2 - RIBBON_IN, foot - ROLLER, ROLLER * 0.86)
    // The shadow is the size of what hangs.
    const tall = SHEET_TALL * open + ROLLER * 2
    fallen.node.scale.set(1, tall / (SHEET_TALL + ROLLER * 2), 1)
    fallen.node.position.set(0, TOP - SHEET_TALL * open / 2, -EXTENT.z / 2)
  }
  hang()

  const update = (seconds: number): void => {
    if (turning !== null && open <= ROLLED + 0.03) {
      leaves.show(turning)
      turning = null
      repaint()
      toOpen = 1
    }
    if (Math.abs(toOpen - open) < 0.0005) return
    const rate = turning !== null ? TURN_RATE : ROLL_RATE
    open += (toOpen - open) * (1 - Math.exp(-Math.max(0, seconds) * rate))
    if (Math.abs(toOpen - open) < 0.0005) open = toOpen
    hang()
  }

  const turn = (to: number): void => {
    const pages = leaves.set.pages
    const next = ((to % pages) + pages) % pages
    if (next === leaves.shown) return
    if (calm) {
      if (leaves.show(next)) repaint()
      return
    }
    turning = next
    toOpen = ROLLED
  }

  const tap = (part: P.Container3D): DecorAsk | void => {
    // The ribbon turns to the next page, the last back to the first.
    if ((part === ribbon || part === reach) && ribbon.visible) {
      if (turning === null) turn(leaves.shown + 1)
      return
    }
    // A press on the page, once it hangs open, is a wish to write on it.
    if (part === sheet && toOpen === 1 && open > 0.9 && turning === null) return 'write'
    turning = null
    toOpen = toOpen === 1 ? ROLLED : 1
    if (calm) {
      open = toOpen
      hang()
    }
  }

  const page: ScrollPage = {
    left: 0.5 - (SHEET_WIDE / 2) * (1 - (SHEET_MARGIN_SIDE * 2) / SHEET_PAGE_WIDE) / EXTENT.x,
    right: 0.5 + (SHEET_WIDE / 2) * (1 - (SHEET_MARGIN_SIDE * 2) / SHEET_PAGE_WIDE) / EXTENT.x,
    top: 0.5 - (TOP - SHEET_TALL * (SHEET_MARGIN_TOP / SHEET_PAGE_TALL)) / EXTENT.y,
    bottom: 0.5 + (TOP - SHEET_TALL * (SHEET_MARGIN_BOTTOM / SHEET_PAGE_TALL)) / EXTENT.y,
    lines: SHEET_ROOM / SHEET_LINE,
    spacing: TYPE.hand.tracking ?? 0,
    // Set as the sheet sets them, with the pen as heavy as it will paint them
    // at the scale the page is drawn (`penOn`), so the box's lines carry it.
    typeset: (text, invitation) => Object.assign(typesetSheet(text, invitation ?? '', measurer), { stroke: penOn }),
    show(at: number): void {
      if (gone) return
      // Asked for a page while one was being turned to, this one is meant.
      if (turning !== null) { turning = null; toOpen = 1 }
      if (leaves.show(at)) repaint()
    },
  }

  return {
    node,
    extent: EXTENT,
    // It faces the front, and barely stirs.
    rest: { yaw: 0, pitch: 0, sway: calm ? 0 : 0.05 },
    page,
    update,
    tap,
    write,
    dispose(): void {
      if (gone) return
      gone = true
      owned.release(node)
    },
  }
}

export const scrollDecor: DecorArtifactV2 = {
  name: 'scroll',
  label: scrollWord(SCROLL_KEYS.label),
  labelKey: SCROLL_KEYS.label,
  hint: scrollWord(SCROLL_KEYS.hint),
  hintKey: SCROLL_KEYS.hint,
  // The surface the entry is written on, under the header.
  role: 'surface',
  // Nothing about it can be set yet.
  schema: {},
  // Four seconds in, as the scene's stills are taken: it has unrolled.
  still: { at: 4 },
  make: makeScroll,
}
