// revolucionstyle.com/decor/kit/parts/band/band-maker.ts
//
// THE MAKER'S BAND, PAINTED: a stationer's band with a maker's name set in
// it, laid flat (as a collector keeps it, slipped off and pressed) or wrapped
// round a cigar (as it came in the box). Cut from the band book
// (artifacts/brand/brand-band.ts: the flat band, without a pixel changed) and
// from the humidor's band painter (artifacts/humidor/humidor-paint.ts, whose
// paper strip with initials becomes this same band, wrapped), so the band
// in the book and the band on a cigar in the box are one band.
//
// THE BAND. A paper strip with a crest swelling out of its middle. It is
// printed in one of the pen inks (sepia, blue-black, forest) or left cream,
// chosen by the maker's name (`bandPrint`), so the same maker lies in the
// same print in every hive and on every surface. A gilt rule runs along the
// strip and round the crest; a paper cartouche sits on the crest with the
// maker's name in serif capitals, in sepia ink; small gilt lozenges run down
// the strip. NO MAKER'S REAL ARTWORK (plan section 12): every band is this
// one band with a name set in it. A blank band has its cartouche empty: it
// is never given a name nobody wrote.
//
// PRINTED PAPER IS PAPER IN EVERY ROOM. Its paper, inks and gilt are their
// own tints, the same in the daylight desk and the evening lounge; only the
// room's light on it differs.
//
// NOTHING IS CUT. A name too wide for the cartouche at its smallest size is
// set narrower, then in two lines, never cut, never ended in an ellipsis.
// Wrapped round a cigar, where the cartouche is small, a name that will not
// stand there at a size anyone could read is set there as its initials, and
// whole along the strip on the band's far side, in the gilt: turned over,
// the band still says whose it is.
//
// EVERY COLOUR IS THE LOOK'S: the print is the pen inks and the paper's
// tints, the rule and the lozenges the brass tints, the name the sepia ink.

import type { Ctx2D } from '../../canvas-texture.js'
import type { LatheArrays } from '../../lathe.js'
import {
  KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, TYPE_FAMILY, deepen, mapData, rgba as withAlpha, soften, type Hex,
} from '../../../look/journal-look.js'
import { foldValue } from '../../../../cigar/cigar-words.js'
import { flatQuad } from '../flat-quad.js'
import { paperFall } from '../paper-stock.js'

// ── the print ─────────────────────────────────────────────────────────

/** The prints a maker's band comes in: left cream, or printed in a pen ink. */
export const BAND_PRINTS = Object.freeze(['cream', 'sepia', 'blueBlack', 'forest'] as const)
export type BandPrint = (typeof BAND_PRINTS)[number]

/** Whether a value is a print a band comes in. */
export const isBandPrint = (value: unknown): value is BandPrint => (BAND_PRINTS as readonly unknown[]).includes(value)

/** The print a maker's band is in. The same maker always lies in the same
 *  print, in every hive, however its name is typed; nothing here knows any
 *  maker. A blank band is cream. */
export function bandPrint(key: string): BandPrint {
  const fold = foldValue(key)
  if (!fold) return 'cream'
  let sum = 0
  for (const letter of fold) sum = (sum * 31 + letter.codePointAt(0)!) >>> 0
  return BAND_PRINTS[sum % BAND_PRINTS.length]!
}

/** The ground a print lays, and what is printed on it. */
export interface BandInks {
  readonly ground: Hex
  /** The gilt where the key falls on it, its body, and where it turns away. */
  readonly lit: Hex
  readonly gilt: Hex
  readonly deep: Hex
  /** The name, in the cartouche. */
  readonly name: Hex
}

/** A print's colours: the paper's, the inks' and the brass's own tints,
 *  the same in every room. */
export function bandInks(print: BandPrint): BandInks {
  const brass = MATERIAL_TINT.brass
  const name = MATERIAL_TINT.ink.sepia
  switch (print) {
    case 'cream':
      // Gilt on cream is printed a step deeper, so it shows on the paper.
      return { ground: MATERIAL_TINT.paper.fibre, lit: brass.base, gilt: brass.shade, deep: deepen(brass.shade, 0.3, LOOK), name }
    default:
      return { ground: MATERIAL_TINT.ink[print], lit: soften(brass.bright, 0.35, LOOK), gilt: brass.bright, deep: brass.base, name }
  }
}

/** A maker's initials, as a small band carries them: the first letter of
 *  each of its first two words, in capitals. Empty for no maker. */
export function makerInitials(maker: string): string {
  const words = maker.trim().split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word))
  return words.slice(0, 2).map(word => [...word.replace(/^[^\p{L}\p{N}]+/u, '')][0] ?? '').join('').toLocaleUpperCase()
}

// ── the band, flat ────────────────────────────────────────────────────

/** A band, flat, in inches: how long and how tall at its crest. */
export const MAKER_BAND = Object.freeze({ long: 4.6, tall: 1.6 })

/** How large a band is painted, by tier: its long side, in pixels. */
export const MAKER_BAND_PAINT = Object.freeze({ high: 512, mid: 384, low: 256 } as const)

/** The parts of the band as fractions of its canvas: the strip's top and
 *  bottom, its ends, and the crest's half-width and half-height. */
const STRIP = Object.freeze({ top: 0.29, bottom: 0.71, end: 0.012 })
const CREST = Object.freeze({ rx: 0.165, ry: 0.475 })
/** The cartouche on the crest, as a part of the crest. */
const CARTOUCHE = 0.78
/** The name is never set smaller than this part of the band's height. Drawn
 *  narrower than this part of its natural width, a name with a space in it
 *  is set in two lines instead. */
const NAME_SMALLEST = 0.15
const NAME_NARROWEST = 0.7

/** The band's outline and its cartouche in inches, about the band's middle:
 *  the strip's half-length and half-height, the crest's half-axes, and the
 *  cartouche's. */
export const MAKER_BAND_SHAPE = Object.freeze({
  stripLong: (0.5 - STRIP.end) * MAKER_BAND.long,
  stripTall: (STRIP.bottom - 0.5) * MAKER_BAND.tall,
  crestX: CREST.rx * MAKER_BAND.long,
  crestY: CREST.ry * MAKER_BAND.tall,
  nameX: CREST.rx * CARTOUCHE * MAKER_BAND.long,
  nameY: CREST.ry * CARTOUCHE * MAKER_BAND.tall,
})

/** How faint the band's highlight is on the paper: data written into the
 *  gilt mask's red channel, where the gilt is full. */
const PAPER_GLOSS = 0.12

/** The band's outline: the strip and the crest, as one edge, `inset` in
 *  from the paper's edge. */
function outline(ctx: Ctx2D, W: number, H: number, inset = 0): void {
  const x0 = W * STRIP.end + inset, x1 = W * (1 - STRIP.end) - inset
  const y0 = H * STRIP.top + inset, y1 = H * STRIP.bottom - inset
  const r = Math.max(0, H * 0.035 - inset * 0.5)
  const cx = W / 2, cy = H / 2
  const rx = Math.max(1, W * CREST.rx - inset), ry = Math.max(1, H * CREST.ry - inset)
  // Where the strip's edges meet the crest, as the crest's angle.
  const s = Math.asin(Math.min(1, Math.max(0, (cy - y0) / ry)))
  const meet = rx * Math.cos(s)
  ctx.beginPath()
  ctx.moveTo(x0 + r, y0)
  ctx.lineTo(cx - meet, y0)
  ctx.ellipse(cx, cy, rx, ry, 0, Math.PI + s, 2 * Math.PI - s)
  ctx.lineTo(x1 - r, y0)
  ctx.quadraticCurveTo(x1, y0, x1, y0 + r)
  ctx.lineTo(x1, y1 - r)
  ctx.quadraticCurveTo(x1, y1, x1 - r, y1)
  ctx.lineTo(cx + meet, y1)
  ctx.ellipse(cx, cy, rx, ry, 0, s, Math.PI - s)
  ctx.lineTo(x0 + r, y1)
  ctx.quadraticCurveTo(x0, y1, x0, y1 - r)
  ctx.lineTo(x0, y0 + r)
  ctx.quadraticCurveTo(x0, y0, x0 + r, y0)
  ctx.closePath()
}

/** The size the name is set at, and how far it is drawn narrower, so the
 *  whole of it fits `room` wide: never smaller than the smallest size, and
 *  below that, narrower instead. */
export function nameFit(measure: (size: number) => number, room: number, largest: number, smallest: number): { size: number; squeeze: number } {
  let size = largest
  while (size > smallest && measure(size) > room) size = Math.max(smallest, size * 0.92)
  const wide = measure(size)
  const squeeze = wide > room && wide > 0 ? Math.max(room / wide, 0) : 1
  return { size, squeeze }
}

/** A name in two lines, broken at the space nearest its middle. Every word
 *  is kept. */
export function twoLines(text: string): [string, string] {
  const middle = text.length / 2
  let at = -1
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (at < 0 || Math.abs(i - middle) < Math.abs(at - middle))) at = i
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + 1)]
}

/** The gilt, drawn with whatever stroke and fill it is handed: the rule a
 *  little inside the edge, the lozenges down the strip, the cartouche's two
 *  rings. One drawing for the print and for the mask, so they meet exactly.
 *  `hair`: a hair of highlight laid on each line's lit side. */
function gilt(ctx: Ctx2D, W: number, H: number, stroke: CanvasGradient | string, fill: CanvasGradient | string, hair?: string): void {
  const rule = Math.max(1, H * 0.018)
  const cx = W / 2, cy = H / 2
  const rx = W * CREST.rx * CARTOUCHE, ry = H * CREST.ry * CARTOUCHE
  const lines: [number, () => void][] = [
    [rule, () => outline(ctx, W, H, H * 0.05)],
    [rule, () => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2) }],
    [Math.max(1, rule * 0.5), () => { ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.9, ry * 0.88, 0, 0, Math.PI * 2) }],
  ]
  ctx.strokeStyle = stroke
  for (const [width, path] of lines) {
    ctx.lineWidth = width
    path()
    ctx.stroke()
  }
  if (hair) {
    ctx.save()
    ctx.translate(-0.7, -0.7)
    ctx.strokeStyle = hair
    for (const [width, path] of lines) {
      ctx.lineWidth = Math.max(0.6, width * 0.35)
      path()
      ctx.stroke()
    }
    ctx.restore()
  }
  // Lozenges down the strip, either side of the crest.
  const lozenge = H * 0.06
  const from = W * (STRIP.end + 0.05), to = cx - W * CREST.rx - W * 0.03
  const steps = 5
  ctx.fillStyle = fill
  for (const side of [-1, 1]) {
    for (let i = 0; i < steps; i++) {
      const along = from + ((to - from) * (i + 0.5)) / steps
      lozengeAt(ctx, side < 0 ? along : W - along, cy, lozenge, 0.7)
    }
  }
}

/** One gilt lozenge, `tall` from its middle to its top point, `wide` of that
 *  to its side points, filled with the fill already set. */
function lozengeAt(ctx: Ctx2D, x: number, y: number, tall: number, wide: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y - tall)
  ctx.lineTo(x + tall * wide, y)
  ctx.lineTo(x, y + tall)
  ctx.lineTo(x - tall * wide, y)
  ctx.closePath()
  ctx.fill()
}

/** The gilt's gradient: lit toward the window (upper left), deep away from it. */
function foilOf(ctx: Ctx2D, W: number, H: number, inks: BandInks): CanvasGradient {
  const foil = ctx.createLinearGradient(W * (0.5 + KEY_FROM.x * 0.6), H * (0.5 - KEY_FROM.y * 0.6), W * (0.5 - KEY_FROM.x * 0.6), H * (0.5 + KEY_FROM.y * 0.6))
  foil.addColorStop(0, inks.lit)
  foil.addColorStop(0.45, inks.gilt)
  foil.addColorStop(1, inks.deep)
  return foil
}

/** The name's face, at a size. */
const nameFont = (size: number): string => `600 ${Math.round(size * 100) / 100}px ${TYPE_FAMILY.serif}`

/** Print a name, already fitted, centred at (x, y): a breath of the paper
 *  under the letters where the light falls, then the ink. `across` is how
 *  much narrower it is drawn than it is set. */
function printName(ctx: Ctx2D, set: readonly string[], size: number, x: number, y: number, across: number, ink: Hex): void {
  ctx.font = nameFont(size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const leading = size * 1.02
  set.forEach((line, at) => {
    ctx.save()
    ctx.translate(x, y + size * 0.04 + (at - (set.length - 1) / 2) * leading)
    ctx.scale(across, 1)
    ctx.fillStyle = withAlpha(MATERIAL_TINT.paper.sheet, 0.6)
    ctx.fillText(line, -0.6, -0.6)
    ctx.fillStyle = ink
    ctx.fillText(line, 0, 0)
    ctx.restore()
  })
}

/**
 * Paint one band, flat, on a canvas `W` by `H`: clear outside its outline,
 * so it is drawn cut to its shape. `name` is printed as given (in capitals),
 * or nothing on a blank band. Answers how much narrower the name was drawn
 * than it is set, and in how many lines.
 */
export function paintMakerBand(ctx: Ctx2D, W: number, H: number, name: string, print: BandPrint): { squeeze: number; lines: number } {
  const p = bandInks(print)
  ctx.clearRect(0, 0, W, H)
  ctx.save()
  outline(ctx, W, H)
  ctx.clip('nonzero')
  // The ground, lit from the upper left where the window is.
  const lit = ctx.createLinearGradient(0, 0, W * 0.4, H * 1.4)
  lit.addColorStop(0, soften(p.ground, 0.12, LOOK))
  lit.addColorStop(0.55, p.ground)
  lit.addColorStop(1, deepen(p.ground, 0.18, LOOK))
  ctx.fillStyle = lit
  ctx.fillRect(0, 0, W, H)
  // The paper under the print: a fine laid texture, faint.
  ctx.strokeStyle = withAlpha(soften(p.ground, 0.35, LOOK), 0.07)
  ctx.lineWidth = Math.max(1, H * 0.006)
  for (let y = H * 0.02; y < H; y += Math.max(2, H * 0.035)) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  // The cartouche on the crest: the paper itself, lightest where the name
  // sits, falling to its fibre at the rings.
  const cx = W / 2, cy = H / 2
  const rx = W * CREST.rx * CARTOUCHE, ry = H * CREST.ry * CARTOUCHE
  ctx.fillStyle = paperFall(ctx.createRadialGradient(cx - rx * 0.2, cy - ry * 0.25, ry * 0.1, cx, cy, Math.max(rx, ry)), { deep: 0.45, at: 0.6 })
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
  // The gilt: lit toward the window, deep away from it, a hair of highlight
  // on its lit edge.
  const foil = foilOf(ctx, W, H, p)
  gilt(ctx, W, H, foil, foil, withAlpha(soften(p.lit, 0.5, LOOK), 0.55))
  // The maker's name across the cartouche, every letter of it.
  let squeeze = 1
  let lines = 0
  const said = name.trim().replace(/\s+/g, ' ')
  if (said) {
    const text = said.toLocaleUpperCase()
    const room = rx * 2 * 0.84
    const widest = (set: readonly string[], size: number): number => {
      ctx.font = nameFont(size)
      return Math.max(...set.map(line => ctx.measureText(line).width))
    }
    // One line where it fits without being drawn much narrower; else, where
    // the name has a space, two lines, broken at the space nearest its middle.
    let set: readonly string[] = [text]
    let fit = nameFit(size => widest(set, size), room, H * 0.27, H * NAME_SMALLEST)
    if (fit.squeeze < NAME_NARROWEST && text.includes(' ')) {
      set = twoLines(text)
      fit = nameFit(size => widest(set, size), room * 0.96, H * 0.19, H * NAME_SMALLEST * 0.8)
    }
    squeeze = fit.squeeze
    lines = set.length
    printName(ctx, set, fit.size, cx, cy, fit.squeeze, p.name)
  }
  // A dark hair at the very edge, where the paper was cut.
  ctx.restore()
  ctx.save()
  ctx.lineWidth = Math.max(1, H * 0.01)
  ctx.strokeStyle = withAlpha(deepen(p.ground, 0.45, LOOK), 0.7)
  outline(ctx, W, H, ctx.lineWidth / 2)
  ctx.stroke()
  ctx.restore()
  return { squeeze, lines }
}

/**
 * The flat band's highlight mask, `W` by `H`: full where the gilt is, faint
 * on the paper. Numbers, not colours: its red channel scales the material's
 * highlight. Every band has the same gilt, so one mask serves all.
 */
export function paintMakerBandGilt(ctx: Ctx2D, W: number, H: number): void {
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = mapData(PAPER_GLOSS, PAPER_GLOSS, PAPER_GLOSS)
  ctx.fillRect(0, 0, W, H)
  gilt(ctx, W, H, MAP_DATA.full, MAP_DATA.full)
}

/** The back of a flat band, as seen turned over: the plain paper it was
 *  printed on, cut to the band's outline, lit from the window, with the
 *  same dark hair where it was cut. Its picture is drawn as seen from
 *  behind, so it lies on a piece that faces away. */
export function paintMakerBandBack(ctx: Ctx2D, W: number, H: number): void {
  ctx.clearRect(0, 0, W, H)
  ctx.save()
  outline(ctx, W, H)
  ctx.fillStyle = paperFall(ctx.createLinearGradient(W, 0, 0, H), { deep: 0.7 })
  ctx.fill()
  ctx.lineWidth = Math.max(1, H * 0.01)
  ctx.strokeStyle = withAlpha(MATERIAL_TINT.paper.edge, 0.9)
  outline(ctx, W, H, ctx.lineWidth / 2)
  ctx.stroke()
  ctx.restore()
}

/** The flat piece a band is painted on, facing the viewer (+z), its picture
 *  upright, `long` by `tall`. */
export const makerBandArrays = (long: number = MAKER_BAND.long, tall: number = MAKER_BAND.tall): LatheArrays => flatQuad(long, tall)

// ── the band, wrapped ─────────────────────────────────────────────────

/** How a wrapped band is painted. */
export interface WrappedBandOptions {
  /** How many pixels go to a unit of the way round for each pixel to a unit
   *  across the band: below 1 where the picture is stretched round the
   *  cigar more than across it. Letters and the cartouche are drawn that
   *  much narrower, so they stand upright once wrapped. Default 1. */
  readonly squeeze?: number
  /** Where round the band its face is, as a part of the way round: the
   *  cartouche is printed there, and again opposite, so a cigar turned over
   *  still shows it. Default 0.5, the middle of the picture. */
  readonly face?: number
}

/** The parts of a wrapped band, as fractions of its height (its width
 *  head to foot): where its gilt rules lie, and the cartouche's half-height. */
const WRAPPED = Object.freeze({ rule: 0.13, cartouche: 0.4, lozenge: 0.12, wide: 1.75 })

/** A wrapped band's name is never set smaller than this part of its height;
 *  narrower than `NAME_NARROWEST` there, it is set as its initials. */
const WRAPPED_NAME_SMALLEST = 0.3

/** Where a wrapped band's cartouches are, each its middle across and its
 *  half-width, in pixels: at its face and opposite, or at its face alone
 *  where the far side carries the name whole along the strip (`alone`). */
function wrappedCartouches(W: number, H: number, options: WrappedBandOptions, alone = false): { x: number; rx: number; ry: number }[] {
  const squeeze = options.squeeze && options.squeeze > 0 ? options.squeeze : 1
  const face = Number.isFinite(options.face) ? options.face! : 0.5
  const ry = H * WRAPPED.cartouche
  const rx = Math.min(W * 0.22, ry * WRAPPED.wide * squeeze)
  return (alone ? [face] : [face, face + 0.5]).map(at => ({ x: W * (((at % 1) + 1) % 1), rx, ry }))
}

/** The name along the strip, where the cartouches carry only its initials:
 *  its lines, their size, how much narrower they are drawn than set, its
 *  middle across and its half-length. */
interface WrappedAlong {
  readonly set: readonly string[]
  readonly size: number
  readonly across: number
  readonly x: number
  readonly half: number
}

/** How a wrapped band's name is set (the same for the print and the mask,
 *  so they meet exactly): in its cartouches whole where it stands at a size
 *  that reads, else its initials there and the name whole along the strip on
 *  the far side, so the band still says whose it is (turned over, a ring
 *  shows it). Null for a blank band. */
function wrappedName(ctx: Ctx2D, W: number, H: number, name: string, options: WrappedBandOptions): { text: string; size: number; squeeze: number; along: WrappedAlong | null } | null {
  const said = name.trim().replace(/\s+/g, ' ')
  if (!said) return null
  const squeeze = options.squeeze && options.squeeze > 0 ? options.squeeze : 1
  const { rx, ry } = wrappedCartouches(W, H, options)[0]!
  const room = rx * 2 * 0.78
  const widest = (set: readonly string[], size: number): number => {
    ctx.font = nameFont(size)
    return Math.max(...set.map(line => ctx.measureText(line).width)) * squeeze
  }
  const whole = said.toLocaleUpperCase()
  const fit = nameFit(size => widest([whole], size), room, ry * 1.1, H * WRAPPED_NAME_SMALLEST)
  const initials = makerInitials(said)
  if (fit.squeeze >= NAME_NARROWEST || !initials) return { text: whole, size: fit.size, squeeze: fit.squeeze, along: null }
  const small = nameFit(size => widest([initials], size), room, ry * 1.1, H * WRAPPED_NAME_SMALLEST)
  // The far side: from one side of the face cartouche round to the other,
  // less a lozenge's room at each end, between the gilt rules.
  const face = Number.isFinite(options.face) ? options.face! : 0.5
  const lozenge = H * WRAPPED.lozenge
  const span = W - 2 * (rx * 1.15 + lozenge * 3)
  let set: readonly string[] = [whole]
  let along = nameFit(size => widest(set, size), span, H * WRAPPED_ALONG.largest, H * WRAPPED_ALONG.smallest)
  if (along.squeeze < NAME_NARROWEST && whole.includes(' ')) {
    set = twoLines(whole)
    along = nameFit(size => widest(set, size), span, H * WRAPPED_ALONG.twoLines, H * WRAPPED_ALONG.smallest * 0.85)
  }
  return {
    text: initials, size: small.size, squeeze: small.squeeze,
    along: {
      set, size: along.size, across: squeeze * along.squeeze,
      x: W * ((((face + 0.5) % 1) + 1) % 1),
      half: (widest(set, along.size) * along.squeeze) / 2,
    },
  }
}

/** How large the name along a wrapped band's strip is set, as a part of the
 *  band's height: one line at most this, two lines at most `twoLines`
 *  (between the gilt rules), never smaller than `smallest`. */
const WRAPPED_ALONG = Object.freeze({ largest: 0.4, twoLines: 0.3, smallest: 0.22 })

/** The name along the strip, every letter, in the gilt: a dark hair on the
 *  side away from the window, then the foil. `hair` null: no hair (the mask). */
function printAlong(ctx: Ctx2D, W: number, H: number, along: WrappedAlong, fill: CanvasGradient | string, hair: string | null): void {
  ctx.font = nameFont(along.size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const leading = along.size * 1.02
  for (const at of [along.x, along.x - W, along.x + W]) {
    if (at + along.half < 0 || at - along.half > W) continue
    along.set.forEach((line, row) => {
      ctx.save()
      ctx.translate(at, H / 2 + along.size * 0.04 + (row - (along.set.length - 1) / 2) * leading)
      ctx.scale(along.across, 1)
      if (hair) {
        ctx.fillStyle = hair
        ctx.fillText(line, 0.7, 0.7)
      }
      ctx.fillStyle = fill
      ctx.fillText(line, 0, 0)
      ctx.restore()
    })
  }
}

/** The wrapped band's gilt: a rule along each edge, the cartouches' two
 *  rings, lozenges round between them, and the name along the strip where
 *  it is set there. One drawing for the print and the mask. A cartouche over
 *  the picture's edge is drawn on both edges, so it meets itself round the
 *  cigar. */
function wrappedGilt(ctx: Ctx2D, W: number, H: number, options: WrappedBandOptions, along: WrappedAlong | null, stroke: CanvasGradient | string, fill: CanvasGradient | string, hair: string | null): void {
  const squeeze = options.squeeze && options.squeeze > 0 ? options.squeeze : 1
  const rule = Math.max(1, H * 0.035)
  ctx.fillStyle = fill
  for (const y of [H * WRAPPED.rule, H * (1 - WRAPPED.rule)]) ctx.fillRect(0, y - rule / 2, W, rule)
  const cartouches = wrappedCartouches(W, H, options, !!along)
  ctx.strokeStyle = stroke
  for (const { x, rx, ry } of cartouches) {
    for (const at of [x, x - W, x + W]) {
      if (at + rx * 1.2 < 0 || at - rx * 1.2 > W) continue
      ctx.lineWidth = rule
      ctx.beginPath(); ctx.ellipse(at, H / 2, rx, ry, 0, 0, Math.PI * 2); ctx.stroke()
      ctx.lineWidth = Math.max(1, rule * 0.5)
      ctx.beginPath(); ctx.ellipse(at, H / 2, rx * 0.88, ry * 0.86, 0, 0, Math.PI * 2); ctx.stroke()
    }
  }
  // Lozenges round the band, kept clear of the cartouches and of the name.
  const tall = H * WRAPPED.lozenge
  const pitch = Math.max(tall * 3, H * 0.9 * squeeze)
  const away = (x: number, from: number): number => Math.min(Math.abs(x - from), W - Math.abs(x - from))
  ctx.fillStyle = fill
  for (let x = pitch / 2; x < W; x += pitch) {
    const clear = cartouches.every(one => away(x, one.x) > one.rx * 1.15 + tall)
      && (!along || away(x, along.x) > along.half + tall * 2)
    if (clear) lozengeAt(ctx, x, H / 2, tall, 0.7 * squeeze)
  }
  if (along) printAlong(ctx, W, H, along, fill, hair)
}

/**
 * Paint a band wrapped round a cigar, once round: `W` the way round, `H` its
 * width head to foot, the whole picture the band (nothing is cut away). The
 * print's ground, a gilt rule along each edge, gilt lozenges round, and at
 * its face (and opposite) a paper cartouche with the maker's name: whole
 * where it stands at a size that reads, else its initials in the cartouche
 * at its face and the name whole along the strip on the far side, in the
 * gilt, so nothing of it is lost. A blank band leaves the cartouches empty.
 * Answers what was printed in the cartouche, how much narrower, and what
 * runs along the strip ('' where nothing does).
 */
export function paintMakerBandWrapped(ctx: Ctx2D, W: number, H: number, name: string, print: BandPrint, options: WrappedBandOptions = {}): { printed: string; squeeze: number; along: string } {
  const p = bandInks(print)
  const squeeze = options.squeeze && options.squeeze > 0 ? options.squeeze : 1
  // The ground: round the cigar the room's light does the shading; down the
  // band, a breath lighter toward its head, where the window falls.
  const lit = ctx.createLinearGradient(0, 0, 0, H)
  lit.addColorStop(0, soften(p.ground, 0.1, LOOK))
  lit.addColorStop(0.5, p.ground)
  lit.addColorStop(1, deepen(p.ground, 0.12, LOOK))
  ctx.fillStyle = lit
  ctx.fillRect(0, 0, W, H)
  // The laid paper under the print, faint, round the band.
  ctx.strokeStyle = withAlpha(soften(p.ground, 0.35, LOOK), 0.07)
  ctx.lineWidth = Math.max(1, H * 0.012)
  for (let y = H * 0.04; y < H; y += Math.max(2, H * 0.07)) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  const named = wrappedName(ctx, W, H, name, options)
  const along = named?.along ?? null
  // The cartouches: paper, lightest where the name sits.
  const cartouches = wrappedCartouches(W, H, options, !!along)
  for (const { x, rx, ry } of cartouches) {
    for (const at of [x, x - W, x + W]) {
      if (at + rx < 0 || at - rx > W) continue
      ctx.fillStyle = paperFall(ctx.createRadialGradient(at - rx * 0.2, H / 2 - ry * 0.25, ry * 0.1, at, H / 2, Math.max(rx, ry)), { deep: 0.45, at: 0.6 })
      ctx.beginPath()
      ctx.ellipse(at, H / 2, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const foil = ctx.createLinearGradient(0, 0, 0, H)
  foil.addColorStop(0, p.lit)
  foil.addColorStop(0.45, p.gilt)
  foil.addColorStop(1, p.deep)
  wrappedGilt(ctx, W, H, options, along, foil, foil, withAlpha(deepen(p.ground, 0.5, LOOK), 0.75))
  if (!named) return { printed: '', squeeze: 1, along: '' }
  for (const { x, rx } of cartouches) {
    for (const at of [x, x - W, x + W]) {
      if (at + rx < 0 || at - rx > W) continue
      printName(ctx, [named.text], named.size, at, H / 2, squeeze * named.squeeze, p.name)
    }
  }
  return { printed: named.text, squeeze: named.squeeze, along: along ? along.set.join(' ') : '' }
}

/** The wrapped band's highlight mask: full where its gilt is, faint on the
 *  paper. Numbers, not colours. Handed the band's `name`, it lays the name
 *  along the strip where the print does (the far side of a band whose
 *  cartouche carries only initials), so the two meet exactly. */
export function paintMakerBandWrappedGilt(ctx: Ctx2D, W: number, H: number, options: WrappedBandOptions = {}, name = ''): void {
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = mapData(PAPER_GLOSS, PAPER_GLOSS, PAPER_GLOSS)
  ctx.fillRect(0, 0, W, H)
  wrappedGilt(ctx, W, H, options, wrappedName(ctx, W, H, name, options)?.along ?? null, MAP_DATA.full, MAP_DATA.full, null)
}
