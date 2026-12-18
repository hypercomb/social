// revolucionstyle.com/decor/artifacts/humidor/humidor-paint.ts
//
// WHAT IS PAINTED ON THE HUMIDOR'S FITTINGS, beside its chart
// (humidor-chart.ts): the brass plate on its lid, the face of its
// hygrometer, the paper band each cigar in it wears, and the paper tag a
// cigar shows when it is pointed at or stepped to.
//
//   the plate    brushed brass, an engraved double rule, a lozenge between
//                two sprigs: no word, so it reads the same in every language
//   the dial     a cream face, a tick at every two points of humidity and a
//                longer one at every ten, the band a cigar keeps well in
//                (65 to 72) laid in brass; no figure, for the same reason
//   a band       paper, a brass rule at each edge, the maker's initials in
//                ink where the band faces up out of the box
//   a tag        paper, the cigar's name in the hand and what is pencilled
//                under its card in the drawer (where it came from, its
//                measure, who else smoked it and said so), every line laid
//                out whole (kit/text-layout.ts): nothing is cut
//
// Every colour is a material's own tint (look/journal-look.ts
// `MATERIAL_TINT`): the plate is brass, the face and the paper are paper,
// what is written on them is ink. The same by day and in the evening.

import type { Ctx2D, PaintCanvas } from '../../kit/canvas-texture.js'
import { canvasMeasurer, layoutText, textFont, type TextLayout } from '../../kit/text-layout.js'
import { MATERIAL_TINT, deepen, fontOf, mix, soften } from '../../look/journal-look.js'
import { seeded } from '../../kit/lathe.js'

const BRASS = MATERIAL_TINT.brass
const PAPER = MATERIAL_TINT.paper
const INK = MATERIAL_TINT.ink.sepia

/** A thin line, at a little under full strength. */
const line = (ctx: Ctx2D, colour: string, width: number, alpha: number, draw: () => void): void => {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = colour
  ctx.lineWidth = width
  ctx.beginPath()
  draw()
  ctx.stroke()
  ctx.restore()
}

/** Brass brushed along its length: the base, streaked toward its bright and
 *  its shade, and a soft cloud of wear. */
function brushed(ctx: Ctx2D, width: number, height: number, seed: number): void {
  const random = seeded(seed)
  const lit = ctx.createLinearGradient(0, 0, 0, height)
  lit.addColorStop(0, soften(BRASS.bright, 0.12))
  lit.addColorStop(0.5, BRASS.base)
  lit.addColorStop(1, mix(BRASS.base, BRASS.shade, 0.45))
  ctx.fillStyle = lit
  ctx.fillRect(0, 0, width, height)
  const strokes = Math.round(height * 1.6)
  for (let i = 0; i < strokes; i++) {
    const y = random() * height
    const bright = random() < 0.5
    ctx.save()
    ctx.globalAlpha = 0.05 + random() * 0.1
    ctx.fillStyle = bright ? BRASS.bright : BRASS.shade
    ctx.fillRect(random() * width * 0.2 - width * 0.1, y, width * (0.6 + random() * 0.6), Math.max(0.5, height / 260))
    ctx.restore()
  }
}

/**
 * The plate on the lid: brushed brass with an engraved double rule (each cut
 * a dark line with a bright one beside it, where the light catches the far
 * wall of the cut), its corners cut in, and a lozenge between two sprigs.
 */
export function paintPlate(ctx: Ctx2D, width: number, height: number): void {
  brushed(ctx, width, height, 7)
  const unit = Math.max(1, height / 64)
  const cut = (inset: number, corner: number, w: number): void => {
    const x0 = inset, y0 = inset, x1 = width - inset, y1 = height - inset
    const path = (): void => {
      ctx.moveTo(x0 + corner, y0)
      ctx.lineTo(x1 - corner, y0)
      ctx.lineTo(x1, y0 + corner)
      ctx.lineTo(x1, y1 - corner)
      ctx.lineTo(x1 - corner, y1)
      ctx.lineTo(x0 + corner, y1)
      ctx.lineTo(x0, y1 - corner)
      ctx.lineTo(x0, y0 + corner)
      ctx.closePath()
    }
    line(ctx, deepen(BRASS.shade, 0.35), w, 0.85, path)
    ctx.save()
    ctx.translate(unit * 0.8, unit * 0.8)
    line(ctx, BRASS.bright, w * 0.6, 0.6, path)
    ctx.restore()
  }
  cut(unit * 5, unit * 5, unit * 1.6)
  cut(unit * 9, unit * 3.5, unit * 0.8)
  // The lozenge, and a sprig either side of it.
  const cx = width / 2, cy = height / 2, r = height * 0.16
  const lozenge = (): void => {
    ctx.moveTo(cx - r * 1.3, cy)
    ctx.lineTo(cx, cy - r)
    ctx.lineTo(cx + r * 1.3, cy)
    ctx.lineTo(cx, cy + r)
    ctx.closePath()
  }
  line(ctx, deepen(BRASS.shade, 0.35), unit * 1.4, 0.85, lozenge)
  for (const side of [-1, 1]) {
    const sprig = (): void => {
      const from = cx + side * r * 1.7, to = cx + side * width * 0.3
      ctx.moveTo(from, cy)
      ctx.quadraticCurveTo((from + to) / 2, cy - r * 0.9, to, cy)
      for (let k = 1; k <= 3; k++) {
        const x = from + ((to - from) * k) / 4
        ctx.moveTo(x, cy - r * 0.35)
        ctx.quadraticCurveTo(x + side * r * 0.35, cy - r * 0.9, x + side * r * 0.7, cy - r * 0.6)
      }
    }
    line(ctx, deepen(BRASS.shade, 0.35), unit * 1.1, 0.8, sprig)
  }
}

/** The humidity a cigar keeps well in, on the dial's hundred. */
export const DIAL_KEEP = Object.freeze({ from: 65, to: 72 })
/** Where the dial's needle rests: the humidity the chest holds. */
export const DIAL_READS = 69
/** How far round the dial's scale sweeps, either side of upright, in radians. */
export const DIAL_SWEEP = 2.2

/** Where a humidity falls on the dial: its angle from upright, clockwise. */
export const dialAngle = (humidity: number): number => ((Math.max(0, Math.min(100, humidity)) - 50) / 50) * DIAL_SWEEP

/**
 * The hygrometer's face: cream paper a little deeper toward its rim, a tick
 * at every two points and a longer one at every ten, and the band a cigar
 * keeps well in laid in brass along the scale. No figure is written.
 */
export function paintDial(ctx: Ctx2D, size: number): void {
  const c = size / 2
  const face = ctx.createRadialGradient(c * 0.85, c * 0.8, size * 0.05, c, c, c)
  face.addColorStop(0, PAPER.sheet)
  face.addColorStop(0.8, mix(PAPER.sheet, PAPER.fibre, 0.5))
  face.addColorStop(1, PAPER.edge)
  ctx.fillStyle = face
  ctx.fillRect(0, 0, size, size)
  const at = (humidity: number, radius: number): [number, number] => {
    const a = dialAngle(humidity)
    return [c + Math.sin(a) * radius, c - Math.cos(a) * radius]
  }
  // The band it keeps well in.
  ctx.save()
  ctx.globalAlpha = 0.9
  ctx.strokeStyle = BRASS.base
  ctx.lineWidth = size * 0.07
  ctx.beginPath()
  ctx.arc(c, c, c * 0.66, dialAngle(DIAL_KEEP.from) - Math.PI / 2, dialAngle(DIAL_KEEP.to) - Math.PI / 2)
  ctx.stroke()
  ctx.restore()
  for (let humidity = 0; humidity <= 100; humidity += 2) {
    const long = humidity % 10 === 0
    const [x0, y0] = at(humidity, c * (long ? 0.62 : 0.7))
    const [x1, y1] = at(humidity, c * 0.8)
    line(ctx, INK, size * (long ? 0.014 : 0.007), long ? 0.9 : 0.6, () => { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1) })
  }
  // The pivot's boss.
  ctx.fillStyle = BRASS.shade
  ctx.beginPath()
  ctx.arc(c, c, size * 0.04, 0, Math.PI * 2)
  ctx.fill()
}

/** A maker's initials, as a band carries them: the first letter of each of
 *  its first two words, in capitals. Empty for no maker. */
export function bandInitials(maker: string): string {
  const words = maker.trim().split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word))
  return words.slice(0, 2).map(word => [...word.replace(/^[^\p{L}\p{N}]+/u, '')][0] ?? '').join('').toLocaleUpperCase()
}

/** Where along a band's picture (once round the cigar) its face is: the
 *  part of it that faces up out of the box and a little toward the room. */
export const BAND_FACE = 0.3
/** The ring a band's letters are drawn narrow for: the middle of the twelve. */
export const BAND_SQUEEZE_RING = 50

/**
 * A cigar's band, painted once round: paper, a brass rule at each edge, and
 * the maker's initials in ink at its face (`BAND_FACE`) and again opposite,
 * so a cigar turned over still shows them. `squeeze` is how much narrower a
 * letter is drawn than it is tall, so it stands upright once wrapped round.
 */
export function paintBand(ctx: Ctx2D, width: number, height: number, initials: string, squeeze = 1): void {
  const ground = ctx.createLinearGradient(0, 0, 0, height)
  ground.addColorStop(0, PAPER.sheet)
  ground.addColorStop(1, PAPER.fibre)
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, width, height)
  const rule = Math.max(1, height * 0.12)
  ctx.fillStyle = BRASS.base
  ctx.fillRect(0, 0, width, rule)
  ctx.fillRect(0, height - rule, width, rule)
  if (!initials) return
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = fontOf({ family: 'serif', size: 1, weight: 600, line: 1 }, Math.round(height * 0.5))
  for (const at of [BAND_FACE, BAND_FACE + 0.5]) {
    ctx.save()
    ctx.translate(width * (at % 1), height / 2)
    ctx.scale(squeeze, 1)
    ctx.fillText(initials, 0, height * 0.03)
    ctx.restore()
  }
}

/** A tag's words: the cigar's name, and what is pencilled under its card. */
export interface TagWords {
  readonly name: string
  readonly note?: string
}

/** How a tag is laid out: its size in px, and its lines. */
export interface TagLayout {
  readonly width: number
  readonly height: number
  readonly pad: number
  readonly name: TextLayout
  readonly note: TextLayout | null
  readonly nameFont: string
  readonly noteFont: string
  readonly nameLine: number
  readonly noteLine: number
}

/** The type a tag is written in, at `pxPerRem`: the name in the hand, what
 *  is pencilled under it in the caption's italic. */
export function tagLayout(ctx: Ctx2D, words: TagWords, width: number, pxPerRem: number): TagLayout {
  const measurer = canvasMeasurer(ctx)
  const nameFont = textFont('hand', pxPerRem)
  const noteFont = textFont('caption', pxPerRem)
  const pad = Math.round(pxPerRem * 0.7)
  const measure = width - 2 * pad
  const name = layoutText(words.name, nameFont, measure, measurer)
  const note = words.note ? layoutText(words.note, noteFont, measure, measurer) : null
  const height = Math.ceil(pad * 2 + name.lines.length * nameFont.line + (note ? note.lines.length * noteFont.line + pad * 0.4 : 0))
  return { width, height, pad, name, note, nameFont: nameFont.font, noteFont: noteFont.font, nameLine: nameFont.line, noteLine: noteFont.line }
}

/**
 * A paper tag: the sheet, a deeper edge, and every line of the name and of
 * the note, whole. The canvas is sized to what it holds.
 */
export function paintTag(made: PaintCanvas, words: TagWords, width: number, pxPerRem: number): TagLayout {
  const layout = tagLayout(made.ctx, words, width, pxPerRem)
  made.canvas.width = layout.width
  made.canvas.height = layout.height
  const ctx = made.ctx
  const { pad } = layout
  const ground = ctx.createLinearGradient(0, 0, 0, layout.height)
  ground.addColorStop(0, PAPER.sheet)
  ground.addColorStop(1, mix(PAPER.sheet, PAPER.fibre, 0.6))
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, layout.width, layout.height)
  line(ctx, PAPER.edge, Math.max(1, pad * 0.18), 1, () => ctx.rect(0, 0, layout.width, layout.height))
  const write = (lines: TextLayout, font: string, step: number, top: number, colour: string): number => {
    ctx.font = font
    ctx.fillStyle = colour
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    if ('letterSpacing' in ctx) (ctx as { letterSpacing: string }).letterSpacing = `${lines.tracking}px`
    let y = top
    for (const one of lines.lines) {
      y += step
      ctx.fillText(one.text, pad + one.inset, y - step * 0.28)
    }
    return y
  }
  let y = write(layout.name, layout.nameFont, layout.nameLine, pad, INK)
  if (layout.note) y = write(layout.note, layout.noteFont, layout.noteLine, y + pad * 0.4, MATERIAL_TINT.ink.sepia)
  return layout
}
