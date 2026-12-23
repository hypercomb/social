// revolucionstyle.com/decor/kit/parts/band/band-house.ts
//
// THE HOUSE'S TWO BANDS, PAINTED (D-7, ruled 2026-12-05 and unchanged): the
// Hypercomb band and the narrow Revolución band under it. Cut from the cigar
// artifact's painter (artifacts/cigar/cigar-paint.ts) without a pixel
// changed, so the cigar, the humidor's cigars, a loose band on the desk and
// a page all wear the one artwork.
//
// Each is painted ONCE ROUND: `W` is the way round a cigar, `H` the band's
// width head to foot. The middle of the picture (`W / 2`) is the seal, the
// side that faces whoever looks. Wrapped, a turned shape wears it as it is;
// laid flat, the same picture is the band slipped off and pressed.
//
// The colours are the bands' own printed colours (`BAND_TINT`), the same in
// every room; nothing here names a colour of its own.

import type { Ctx2D } from '../../canvas-texture.js'
import { BAND_TINT, rgba as withAlpha, type Hex } from '../../../look/journal-look.js'
import { hexagonPath } from '../hexagon.js'

/** The proportions each band is painted in: once round by its width, as the
 *  label is printed. A picture of any size keeps them; the painters measure
 *  everything from its height. */
export const HOUSE_BAND_PICTURE = Object.freeze({
  hive: Object.freeze({ wide: 1024, tall: 304 }),
  second: Object.freeze({ wide: 1024, tall: 102 }),
})

/** How wide the house's bands are, head to foot, and the gap between them,
 *  in centimetres: the label's artwork (D-7), not the journal's to change.
 *  The cigar's own shape lays them at these widths. */
export const HOUSE_BAND_WIDTH = Object.freeze({ hive: 1.8, gap: 0.12, second: 0.6 })

/** The main band's word when nobody says otherwise: the Hypercomb band. */
export const HOUSE_BAND_WORD = 'HYPERCOMB'

/** The longest word the main band carries: a strip either side of the seal. */
export const HOUSE_BAND_WORD_MOST = 14

const LETTERS = '"Helvetica Neue", Arial, sans-serif'

/** The band's gold: pale to deep down a strip, as foil catches the light. */
function gold(ctx: Ctx2D, y0: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1)
  g.addColorStop(0, BAND_TINT.hive.goldPale)
  g.addColorStop(0.5, BAND_TINT.hive.gold)
  g.addColorStop(1, BAND_TINT.hive.goldDeep)
  return g
}

/** How the band's word is set, in the band's picture (`W` once round, `H`
 *  head to foot): the strip either side of the seal it stands on, how far
 *  round from the seal's middle that strip's middle is, the letters' size,
 *  the run of them, and each letter's advance. */
export interface BandWordSetting {
  /** From the middle of the picture (the seal) to each strip's middle,
   *  across: a part of `W` is a part of the way round. */
  readonly offset: number
  readonly size: number
  readonly run: number
  readonly strip: number
  readonly advances: readonly number[]
}

/** The space between letters, as a part of their size. */
const TRACK = 0.12
/** The size letters are measured at before they are set. */
const MEASURED_AT = 100

/**
 * Where the band's word goes, and how large. It is SEEN: on the face of the
 * band beside the seal, one strip either side of it as tight as the seal's
 * paper allows, so with the seal facing the viewer both copies lie on the
 * side of the band that faces them, about an eighth of a turn round from
 * its middle. It is set ACROSS the band, head to foot, so on a cigar lying
 * head left, as the journal stands it, it reads left to right with its
 * letters upright; the mark and the Revolución band keep the way they were
 * printed (D-7). Its size is the most that keeps the whole word between the
 * band's inner gold rules: a longer word (up to `HOUSE_BAND_WORD_MOST`
 * letters) is set smaller, never cut.
 */
export function bandWordAt(ctx: Ctx2D, W: number, H: number, word: string): BandWordSetting {
  const k = H / 304
  const letters = [...word.toLocaleUpperCase()]
  ctx.font = `700 ${MEASURED_AT}px ${LETTERS}`
  const widths = letters.map(letter => ctx.measureText(letter).width / MEASURED_AT)
  // The word's length in letter-sizes, with the space between letters.
  const em = widths.reduce((sum, width) => sum + width, 0) + TRACK * Math.max(0, letters.length - 1)
  const across = H - 2 * 36 * k
  const size = Math.min(34 * k, across / Math.max(em, 1e-6))
  const strip = size * 1.3
  // The seal's paper, half its width across: a pointy-top hexagon's flats.
  const seal = (H * 0.34 + 12 * k) * Math.cos(Math.PI / 6)
  return {
    offset: Math.min(W * 0.2, seal + 7 * k + strip / 2),
    size,
    run: em * size,
    strip,
    advances: widths.map(width => (width + TRACK) * size),
  }
}

/**
 * THE MAIN BAND: Hypercomb. Near-black paper, a honeycomb pressed into it
 * in dull gold, the mark (a solid gold hexagon with the H cut out of it) as
 * the seal, and the band's word either side of it, where it is seen
 * (`bandWordAt`). The word is HYPERCOMB unless a tile says otherwise; a
 * longer word is set smaller so it keeps to its strip.
 */
export function paintHiveBand(ctx: Ctx2D, W: number, H: number, word: string = HOUSE_BAND_WORD): void {
  const paper = BAND_TINT.hive.paper
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)
  const k = H / 304

  // The comb: every cell an outline, brighter toward the middle of the band.
  const cell = 21 * k
  const stepX = cell * Math.sqrt(3), stepY = cell * 1.5
  ctx.lineWidth = 2 * k
  for (let row = -1; row * stepY < H + cell; row++) {
    for (let col = -1; col * stepX < W + stepX; col++) {
      const x = col * stepX + (row % 2 ? stepX / 2 : 0), y = row * stepY
      const near = 1 - Math.min(1, Math.abs(y - H / 2) / (H / 2))
      ctx.strokeStyle = withAlpha(BAND_TINT.hive.goldDeep, 0.16 + near * 0.34)
      hexagonPath(ctx, x, y, cell - 1.5 * k)
      ctx.stroke()
    }
  }

  // Gold edges, a fine rule inside each.
  for (const [y, h] of [[0, 18], [H / k - 18, 18], [26, 3], [H / k - 29, 3]] as const) {
    ctx.fillStyle = gold(ctx, y * k, (y + h) * k)
    ctx.fillRect(0, y * k, W, h * k)
  }

  // The word, on a clear strip of paper either side of the seal, on the
  // face of the band where it is seen (`bandWordAt`).
  const { offset, size, run, strip, advances } = bandWordAt(ctx, W, H, word)
  const letters = [...word.toLocaleUpperCase()]
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = `700 ${size.toFixed(1)}px ${LETTERS}`
  for (const side of [1, -1]) {
    ctx.save()
    // Across the band, head to foot: text that runs down the picture.
    ctx.translate(W / 2 + side * offset, H / 2)
    ctx.rotate(Math.PI / 2)
    const pad = 6 * k
    ctx.fillStyle = paper
    ctx.fillRect(-run / 2 - pad, -strip / 2, run + pad * 2, strip)
    ctx.fillStyle = gold(ctx, -strip / 2 - k, strip / 2 + k)
    ctx.fillRect(-run / 2 - pad, -strip / 2 - k, run + pad * 2, 2 * k)
    ctx.fillRect(-run / 2 - pad, strip / 2 - k, run + pad * 2, 2 * k)
    ctx.fillStyle = gold(ctx, -size / 2, size / 2)
    let x = -run / 2
    letters.forEach((letter, i) => {
      ctx.fillText(letter, x, size * 0.05)
      x += advances[i] ?? 0
    })
    ctx.restore()
  }
  for (const x of [W * 0.01, W * 0.99]) {
    ctx.fillStyle = gold(ctx, H / 2 - 10 * k, H / 2 + 10 * k)
    hexagonPath(ctx, x, H / 2, 10 * k)
    ctx.fill()
  }

  // The seal: the mark itself.
  const cx = W / 2, cy = H / 2, r = H * 0.34
  ctx.fillStyle = paper
  hexagonPath(ctx, cx, cy, r + 12 * k)
  ctx.fill()
  ctx.strokeStyle = gold(ctx, cy - r, cy + r)
  ctx.lineWidth = 3 * k
  hexagonPath(ctx, cx, cy, r + 7 * k)
  ctx.stroke()
  ctx.fillStyle = gold(ctx, cy - r, cy + r)
  hexagonPath(ctx, cx, cy, r - 2 * k)
  ctx.fill()
  // The H is cut out: the paper shows through it.
  ctx.fillStyle = paper
  const bar = r * 0.2, tall = r * 0.92, wide = r * 0.72
  ctx.fillRect(cx - wide / 2, cy - tall / 2, bar, tall)
  ctx.fillRect(cx + wide / 2 - bar, cy - tall / 2, bar, tall)
  ctx.fillRect(cx - wide / 2, cy - bar / 2, wide, bar)
}

function star(ctx: Ctx2D, x: number, y: number, r: number, fill: Hex): void {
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

/** The Revolución band's name, as the house writes it. It is the label's
 *  artwork (D-7), not a word of the journal, so no language changes it. */
export const HOUSE_NAME = 'REVOLUCIÓN'

/** THE SECOND BAND: Revolución. A narrow ribbon under the main one in the
 *  house colours. White paper, a black edge, a yellow line inside it, the
 *  name in black repeated round it between yellow stars. Its artwork is the
 *  label's, as ruled on 2026-12-05 (D-7): what it shows and how wide it is
 *  are not the journal's to change. */
export function paintSecondBand(ctx: Ctx2D, W: number, H: number): void {
  const { black, white, yellow } = BAND_TINT.house
  const k = H / 102
  ctx.fillStyle = white
  ctx.fillRect(0, 0, W, H)
  for (const [y, h, ink] of [[0, 13, black], [102 - 13, 13, black], [13, 8, yellow], [102 - 21, 8, yellow]] as const) {
    ctx.fillStyle = ink
    ctx.fillRect(0, y * k, W, h * k)
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `800 ${(40 * k).toFixed(1)}px ${LETTERS}`
  // The word is set as one piece, so its letters keep their own widths.
  ;(ctx as Ctx2D & { letterSpacing?: string }).letterSpacing = `${(3 * k).toFixed(1)}px`
  ctx.fillStyle = black
  for (let n = 0; n < 3; n++) ctx.fillText(HOUSE_NAME, W * (n + 0.5) / 3, H / 2 + 2 * k)
  // A star between each name: black behind, yellow in front, so it holds
  // its edge on white.
  for (let n = 0; n <= 3; n++) {
    star(ctx, W * n / 3, H / 2, 15 * k, black)
    star(ctx, W * n / 3, H / 2, 10.5 * k, yellow)
  }
}
