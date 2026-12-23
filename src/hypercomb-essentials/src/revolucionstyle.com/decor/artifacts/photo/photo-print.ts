// revolucionstyle.com/decor/artifacts/photo/photo-print.ts
//
// WHAT THE FRAME HOLDS WHILE IT HOLDS NO PICTURE: a card in the sheet's own
// light tone with four gilt-edged photo corners mounted on it, waiting for a print to be
// slipped under them, and a line in the quiet caption hand that says what
// the frame is waiting for. Three ways: empty (the entry holds no picture:
// an invitation), loading (a picture is on its way), missing (the hive does
// not hold it yet; it shows when it comes). Designed, never a blank.
//
// Painted once a source and kept (kit/texture-cache.ts): its source names
// every colour, the words, the size, and whether the face the words are
// set in had arrived, so a painting made before the font came is painted
// again once it has, and never kept looking as it did.
//
// AND TWO SMALL PAINTINGS THE FRAME WEARS OVER IT: the glass's sheen (one
// faint broad band of the key's light, upper left to lower right, and a thin
// catch along its top edge), and which of the entry's pictures it shows,
// pencilled on the mat ("2 of 3").
//
// Every colour is the look's, as the room has it. Pure apart from the brush
// it is handed: no library, no store.

import type { DecorSource } from '../../kit/texture-cache.js'
import { canvasMeasurer, layoutText, textFont, type TextLayout } from '../../kit/text-layout.js'
import { TYPE, deepen, mix, toNumber, type Look, type Tier } from '../../look/journal-look.js'
import type { PhotoWaiting } from './photo-words.js'

/** The long edge of the waiting card's picture, by tier. */
export const PRINT_EDGE: Readonly<Record<Tier, number>> = Object.freeze({ low: 256, mid: 384, high: 512 })

/** The painter's version: a change to how it paints is a new source. */
export const PRINT_VERSION = 3

/** The card's size in pixels for an opening `wide` by `tall` (any unit). */
export function printSize(tier: Tier, wide: number, tall: number): { readonly width: number; readonly height: number } {
  const edge = PRINT_EDGE[tier] ?? PRINT_EDGE.high
  const scale = edge / Math.max(wide, tall, 1e-6)
  return { width: Math.max(8, Math.round(wide * scale)), height: Math.max(8, Math.round(tall * scale)) }
}

/** Every colour the card is painted in, from the look of the room. */
export function printTones(look: Look) {
  return {
    /** The card: the sheet's own light tone, a breath of the well at its
     *  edges, lightest where the light falls. Never darker than the mat. */
    card: mix(look.sunk, look.plate, 0.55),
    cardLit: look.plate,
    /** The photo corners: gilt-edged paper, as a good album's are. */
    corner: mix(look.gilt, look.plate, 0.25),
    cornerLit: mix(look.gilt, look.plate, 0.62),
    /** The words, and the rule under them. */
    words: look.inkQuiet,
    rule: look.hairline,
    shadow: look.shadow,
    edge: deepen(look.sunk, 0.08, look),
    /** The pencil the count is written in, and the light the glass gives back. */
    pencil: look.inkQuiet,
    light: look.lightKey,
  }
}

/** The source a card is kept by: every colour, the words, the size, and
 *  whether the font had arrived. */
export function printSource(look: Look, words: string, waiting: PhotoWaiting, width: number, height: number, fontIn: boolean): DecorSource {
  return { painter: 'journal.photo.print', version: PRINT_VERSION, tones: printTones(look), words, waiting, width, height, fontIn }
}

/** How large the photo corners are, as a part of the card's short side. */
export const CORNER_SIZE = 0.15

/** How the words are set: the caption's hand, as large as fits the card in
 *  at most three lines across its middle. Answers the layout and the pixels
 *  a rem is set at. Null where nothing measures (no brush). */
export function fitWords(
  ctx: Pick<CanvasRenderingContext2D, 'save' | 'restore' | 'measureText'> & { font: string },
  words: string,
  width: number,
  height: number,
): { readonly layout: TextLayout; readonly pxPerRem: number; readonly line: number } | null {
  if (!words.trim()) return null
  const measurer = canvasMeasurer(ctx as unknown as CanvasRenderingContext2D)
  const measure = width * 0.78
  // From large to small: the first size whose lines fit. Large: the card is
  // seen small on a phone, and its words must stay readable there.
  for (let pxPerRem = width / 8; pxPerRem >= 4; pxPerRem *= 0.92) {
    const font = textFont(TYPE.caption, pxPerRem)
    const layout = layoutText(words, font, measure, measurer)
    if (layout.lines.length <= 3 && layout.height <= height * 0.42 && !layout.lines.some(line => line.broken)) {
      return { layout, pxPerRem, line: font.line }
    }
  }
  const pxPerRem = 4
  const font = textFont(TYPE.caption, pxPerRem)
  return { layout: layoutText(words, font, measure, measurer), pxPerRem, line: font.line }
}

/**
 * Paint the waiting card on `ctx`, `width` by `height`. With no brush (a
 * page with no canvas) nothing is painted.
 */
export function paintPrint(ctx: CanvasRenderingContext2D | null | undefined, width: number, height: number, look: Look, words: string): void {
  if (!ctx) return
  const tones = printTones(look)
  // The card, lit from the upper left as the room is.
  const wash = ctx.createRadialGradient(width * 0.38, height * 0.32, 0, width * 0.5, height * 0.5, Math.hypot(width, height) * 0.62)
  wash.addColorStop(0, tones.cardLit)
  wash.addColorStop(1, tones.card)
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, width, height)

  // The four photo corners: a little triangle of black paper at each, its
  // long edge slit where a print would be tucked, each with its own shadow.
  const size = Math.min(width, height) * CORNER_SIZE
  const inset = size * 0.32
  const corners: readonly (readonly [number, number, number, number])[] = [
    [inset, inset, 1, 1], [width - inset, inset, -1, 1], [width - inset, height - inset, -1, -1], [inset, height - inset, 1, -1],
  ]
  for (const [x, y, sx, sy] of corners) {
    const shape = (dx: number, dy: number): void => {
      ctx.beginPath()
      ctx.moveTo(x + dx, y + dy)
      ctx.lineTo(x + dx + sx * size, y + dy)
      ctx.lineTo(x + dx, y + dy + sy * size)
      ctx.closePath()
    }
    ctx.save()
    ctx.globalAlpha = 0.22
    ctx.fillStyle = tones.shadow
    shape(size * 0.05, size * 0.07)
    ctx.fill()
    ctx.restore()
    const sheen = ctx.createLinearGradient(x, y, x + sx * size, y + sy * size)
    sheen.addColorStop(0, tones.cornerLit)
    sheen.addColorStop(1, tones.corner)
    ctx.fillStyle = sheen
    shape(0, 0)
    ctx.fill()
    // The slit: a fine line of the card along the long edge.
    ctx.save()
    ctx.globalAlpha = 0.55
    ctx.strokeStyle = tones.cardLit
    ctx.lineWidth = Math.max(1, size * 0.035)
    ctx.beginPath()
    ctx.moveTo(x + sx * size * 0.86, y + sy * size * 0.1)
    ctx.lineTo(x + sx * size * 0.1, y + sy * size * 0.86)
    ctx.stroke()
    ctx.restore()
  }

  // The words, centred, in the caption's hand, with a hairline under them.
  const fitted = fitWords(ctx, words, width, height)
  if (!fitted) return
  const { layout, pxPerRem, line } = fitted
  const font = textFont(TYPE.caption, pxPerRem)
  ctx.save()
  try {
    ctx.font = font.font
    ctx.fillStyle = tones.words
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    if ('direction' in ctx) ctx.direction = layout.direction
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${layout.tracking}px`
    const top = height / 2 - layout.height / 2
    layout.lines.forEach((one, at) => {
      ctx.fillText(one.text, width / 2, top + line * (at + 0.78))
    })
    const ruleY = top + layout.height + line * 0.35
    const ruleHalf = Math.min(layout.width, width * 0.5) * 0.3
    ctx.strokeStyle = tones.rule
    ctx.lineWidth = Math.max(1, pxPerRem * 0.06)
    ctx.beginPath()
    ctx.moveTo(width / 2 - ruleHalf, ruleY)
    ctx.lineTo(width / 2 + ruleHalf, ruleY)
    ctx.stroke()
  } finally {
    ctx.restore()
  }
}

// ── the count, pencilled on the mat ───────────────────────────────────

/** The count's picture, in pixels: wide and low, as the label it is. */
export const COUNT_SIZE = Object.freeze({ width: 256, height: 64 })

/** The source a count is kept by: its words, its pencil, and whether the font had arrived. */
export function countSource(look: Look, words: string, fontIn: boolean): DecorSource {
  return { painter: 'journal.photo.count', version: PRINT_VERSION, pencil: printTones(look).pencil, words, fontIn }
}

/** Pencil `words` at the right of a clear label `width` by `height`. */
export function paintCount(ctx: CanvasRenderingContext2D | null | undefined, width: number, height: number, look: Look, words: string): void {
  if (!ctx || !words.trim()) return
  const tones = printTones(look)
  const measurer = canvasMeasurer(ctx)
  // As large as the label's height allows, smaller where the words are long.
  let pxPerRem = height / 1.35
  let font = textFont(TYPE.caption, pxPerRem)
  let layout = layoutText(words, font, width, measurer)
  while ((layout.lines.length > 1 || layout.width > width) && pxPerRem > 6) {
    pxPerRem *= 0.9
    font = textFont(TYPE.caption, pxPerRem)
    layout = layoutText(words, font, width * 4, measurer)
  }
  ctx.save()
  try {
    ctx.font = font.font
    ctx.fillStyle = tones.pencil
    ctx.globalAlpha = 0.88
    ctx.textAlign = layout.direction === 'rtl' ? 'left' : 'right'
    ctx.textBaseline = 'middle'
    if ('direction' in ctx) ctx.direction = layout.direction
    ctx.fillText(layout.lines[0]?.text ?? words, layout.direction === 'rtl' ? 0 : width, height / 2)
  } finally {
    ctx.restore()
  }
}

// ── the glass's sheen ─────────────────────────────────────────────────

/** The sheen's picture, in pixels: soft, so small. */
export const SHEEN_SIZE = Object.freeze({ width: 96, height: 128 })

/** How the glass gives back the key: one broad band and a fainter second,
 *  across the diagonal from the upper left (0) to the lower right (1), and a
 *  thin catch along the top edge. Each at its strongest. */
export const SHEEN = Object.freeze({
  band: { at: 0.3, half: 0.16, alpha: 0.11 },
  second: { at: 0.5, half: 0.05, alpha: 0.05 },
  catch: { rows: 0.022, alpha: 0.42 },
})

/** The source a sheen is kept by. */
export const sheenSource = (look: Look, width: number, height: number): DecorSource =>
  ({ painter: 'journal.photo.sheen', version: PRINT_VERSION, light: printTones(look).light, width, height })

/** How much of the key's light the glass gives back at (`u`, `v`), each 0..1
 *  across and down: numbers, so a spec can read them. */
export function sheenAt(u: number, v: number): number {
  const smooth = (t: number): number => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c) }
  const band = (one: { readonly at: number; readonly half: number; readonly alpha: number }): number =>
    one.alpha * (1 - smooth(Math.abs((u + v) / 2 - one.at) / one.half))
  // The catch runs along the top, strongest toward the key (the left).
  const edge = v < SHEEN.catch.rows ? SHEEN.catch.alpha * (1 - smooth(v / SHEEN.catch.rows)) * (1 - 0.6 * u) : 0
  return Math.min(1, band(SHEEN.band) + band(SHEEN.second) + edge)
}

/** Paint the sheen: the key's own light, as clear as `sheenAt` says. */
export function paintSheen(ctx: CanvasRenderingContext2D | null | undefined, width: number, height: number, look: Look): void {
  if (!ctx || typeof ctx.createImageData !== 'function') return
  const light = toNumber(printTones(look).light)
  const r = (light >> 16) & 255, g = (light >> 8) & 255, b = light & 255
  const image = ctx.createImageData(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      image.data[at] = r; image.data[at + 1] = g; image.data[at + 2] = b
      image.data[at + 3] = Math.round(sheenAt((x + 0.5) / width, (y + 0.5) / height) * 255)
    }
  }
  ctx.putImageData(image, 0, 0)
}
