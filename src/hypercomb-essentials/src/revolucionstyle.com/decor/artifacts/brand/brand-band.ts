// revolucionstyle.com/decor/artifacts/brand/brand-band.ts
//
// ONE CIGAR BAND, FLATTENED, AS A COLLECTOR KEEPS IT: how it is painted, the
// flat piece it is painted on, the pad it lies on, and where each band lies.
//
// THE BAND. A paper strip with a crest swelling out of its middle, the shape
// a cigar's band takes once it is slipped off and pressed flat. It is printed
// in one of the pen inks (sepia, blue-black, forest) or left cream, chosen by
// the maker's name (brand-offer.ts `bandPrint`), so the same maker lies in
// the same print in every hive. A gilt rule runs along the strip and round
// the crest; a paper cartouche sits on the crest with the maker's name in
// serif capitals, in sepia ink; small gilt lozenges run down the strip.
// NO MAKER'S REAL ARTWORK (plan section 12: real brand label art is left
// out): every band is this one stationer's band with a name set in it. A
// blank band (nobody has written about any maker yet) has its cartouche
// empty: it is never given a name nobody wrote.
//
// PRINTED PAPER IS PAPER IN EVERY ROOM. A band is printed matter: its paper,
// its inks and its gilt are the paper's and the inks' own tints, painted the
// same in the daylight desk and in the evening lounge; only the room's light
// on it differs. The room's surface roles (its plate, its loud ink) are never
// painted onto a band, so an evening room never turns the cartouche into a
// dark hole with a pale name in it.
//
// THE GILT IS FOIL. The rule, the lozenges and the cartouche's rings are
// painted lit from the window (bright toward the key, deep away from it, a
// hair of highlight on the lit edge), and the band's second picture is a
// mask of exactly where the gilt is (`paintBandGilt`): the material's
// highlight is strong there and faint on the paper, so the gilt catches the
// key as a band lifts and tips, as the brass round the pad does.
//
// NOTHING IS CUT. A name too wide for the cartouche at its smallest size is
// set narrower, never cut, never ended in an ellipsis: every letter is
// printed. The whole name is the band's and the drawer card's both.
//
// WHERE THE BANDS LIE (`bandPlaces`). At rest and further open, no band's
// cartouche is hidden by any band in front of it: the bands lie in two
// columns, a row behind a row, each row far enough up the pad that the crest
// in front of a band ends below that band's name, and the right-hand band far
// enough over that the left-hand band's strip ends before its name begins.
// Carried, they close into one squared stack, every name behind the top
// band's crest. Every name is either wholly seen or wholly covered: never a
// fragment of letters.
//
// EVERY COLOUR IS THE LOOK'S: the print is the pen inks and the paper's
// tints, the rule and the lozenges the brass tints, the name the sepia ink;
// the light on it the look's key from the upper left.

import type { Ctx2D } from '../../kit/canvas-texture.js'
import type { LatheArrays } from '../../kit/lathe.js'
// The look's own `rgba`, by the name the cigar uses for it.
import {
  KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, TYPE_FAMILY, deepen, mapData, rgba as withAlpha, soften,
} from '../../look/journal-look.js'
import type { BandPrint } from './brand-offer.js'

/** A band, flat, in inches: how long and how tall at its crest. */
export const BAND = Object.freeze({ long: 4.6, tall: 1.6 })

/** How large a band is painted, by tier: its long side, in pixels. */
export const BAND_PAINT = Object.freeze({ high: 512, mid: 384, low: 256 } as const)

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
 *  cartouche's. Exported for the spec, which reads what hides what. */
export const BAND_SHAPE = Object.freeze({
  stripLong: (0.5 - STRIP.end) * BAND.long,
  stripTall: (STRIP.bottom - 0.5) * BAND.tall,
  crestX: CREST.rx * BAND.long,
  crestY: CREST.ry * BAND.tall,
  nameX: CREST.rx * CARTOUCHE * BAND.long,
  nameY: CREST.ry * CARTOUCHE * BAND.tall,
})

/** Where the band's highlight is strong (the gilt) and how faint it is on
 *  the paper: data written into the mask's red channel. */
const PAPER_GLOSS = 0.12

/** The ground a print lays, and what is printed on it. */
interface Print {
  readonly ground: string
  /** The gilt where the key falls on it, its body, and where it turns away. */
  readonly lit: string
  readonly gilt: string
  readonly deep: string
}

/** A print's colours: the paper's, the inks' and the brass's own tints,
 *  the same in every room. */
function printOf(print: BandPrint): Print {
  const brass = MATERIAL_TINT.brass
  switch (print) {
    case 'cream':
      // Gilt on cream is printed a step deeper, so it shows on the paper.
      return { ground: MATERIAL_TINT.paper.fibre, lit: brass.base, gilt: brass.shade, deep: deepen(brass.shade, 0.3, LOOK) }
    default:
      return { ground: MATERIAL_TINT.ink[print], lit: soften(brass.bright, 0.35, LOOK), gilt: brass.bright, deep: brass.base }
  }
}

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
 *  below that, narrower instead. Exported for the spec. */
export function nameFit(measure: (size: number) => number, room: number, largest: number, smallest: number): { size: number; squeeze: number } {
  let size = largest
  while (size > smallest && measure(size) > room) size = Math.max(smallest, size * 0.92)
  const wide = measure(size)
  const squeeze = wide > room && wide > 0 ? Math.max(room / wide, 0) : 1
  return { size, squeeze }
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
      const x = side < 0 ? along : W - along
      ctx.beginPath()
      ctx.moveTo(x, cy - lozenge)
      ctx.lineTo(x + lozenge * 0.7, cy)
      ctx.lineTo(x, cy + lozenge)
      ctx.lineTo(x - lozenge * 0.7, cy)
      ctx.closePath()
      ctx.fill()
    }
  }
}

/**
 * Paint one band on a canvas `W` by `H`: clear outside its outline, so it is
 * drawn cut to its shape. `name` is printed as given (in capitals), or
 * nothing on a blank band. The paper, the inks and the gilt are their own,
 * whatever room it lies in. Exported for the spec, which reads what it draws.
 */
export function paintBand(ctx: Ctx2D, W: number, H: number, name: string, print: BandPrint): { squeeze: number; lines: number } {
  const p = printOf(print)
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
  const paper = ctx.createRadialGradient(cx - rx * 0.2, cy - ry * 0.25, ry * 0.1, cx, cy, Math.max(rx, ry))
  paper.addColorStop(0, MATERIAL_TINT.paper.sheet)
  paper.addColorStop(0.6, soften(MATERIAL_TINT.paper.fibre, 0.55, LOOK))
  paper.addColorStop(1, MATERIAL_TINT.paper.fibre)
  ctx.fillStyle = paper
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
  // The gilt: lit toward the window (upper left), deep away from it, a hair
  // of highlight on its lit edge.
  const foil = ctx.createLinearGradient(W * (0.5 + KEY_FROM.x * 0.6), H * (0.5 - KEY_FROM.y * 0.6), W * (0.5 - KEY_FROM.x * 0.6), H * (0.5 + KEY_FROM.y * 0.6))
  foil.addColorStop(0, p.lit)
  foil.addColorStop(0.45, p.gilt)
  foil.addColorStop(1, p.deep)
  gilt(ctx, W, H, foil, foil, withAlpha(soften(p.lit, 0.5, LOOK), 0.55))
  // The maker's name across the cartouche, every letter of it.
  let squeeze = 1
  let lines = 0
  const said = name.trim().replace(/\s+/g, ' ')
  if (said) {
    const text = said.toLocaleUpperCase()
    const room = rx * 2 * 0.84
    const font = (size: number): string => `600 ${Math.round(size * 100) / 100}px ${TYPE_FAMILY.serif}`
    const widest = (set: readonly string[], size: number): number => {
      ctx.font = font(size)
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
    ctx.font = font(fit.size)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const leading = fit.size * 1.02
    set.forEach((line, at) => {
      ctx.save()
      ctx.translate(cx, cy + fit.size * 0.04 + (at - (set.length - 1) / 2) * leading)
      ctx.scale(fit.squeeze, 1)
      // A breath of the paper under the letters where the light falls, then the ink.
      ctx.fillStyle = withAlpha(MATERIAL_TINT.paper.sheet, 0.6)
      ctx.fillText(line, -0.6, -0.6)
      ctx.fillStyle = MATERIAL_TINT.ink.sepia
      ctx.fillText(line, 0, 0)
      ctx.restore()
    })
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
 * The band's highlight mask, `W` by `H`: full where the gilt is, faint on
 * the paper (`PAPER_GLOSS`). Numbers, not colours: its red channel scales the
 * material's highlight. Every band has the same gilt, so one mask serves all.
 * Exported for the spec.
 */
export function paintBandGilt(ctx: Ctx2D, W: number, H: number): void {
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = mapData(PAPER_GLOSS, PAPER_GLOSS, PAPER_GLOSS)
  ctx.fillRect(0, 0, W, H)
  gilt(ctx, W, H, MAP_DATA.full, MAP_DATA.full)
}

/** A name in two lines, broken at the space nearest its middle. Every word
 *  is kept. Exported for the spec. */
export function twoLines(text: string): [string, string] {
  const middle = text.length / 2
  let at = -1
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (at < 0 || Math.abs(i - middle) < Math.abs(at - middle))) at = i
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + 1)]
}

/** The flat piece a band is painted on, facing the viewer (+z), its picture
 *  upright, `long` by `tall`. */
export function bandArrays(long = BAND.long, tall = BAND.tall): LatheArrays {
  const a = long / 2, b = tall / 2
  return {
    positions: new Float32Array([-a, b, 0, a, b, 0, -a, -b, 0, a, -b, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

// ── the pad ───────────────────────────────────────────────────────────

/** The leather pad the bands lie on, in inches: long, tall, thick; how round
 *  its corners are, and how far in from its edge its turned roll begins. */
export const PAD = Object.freeze({ long: 8.4, tall: 5.4, thick: 0.22, corner: 0.42, roll: 0.1 })

/** How the light lies across the pad's face and its roll: the share of the
 *  leather's own colour, nearest the window to farthest, and on the roll. */
const PAD_LIGHT = Object.freeze({ near: 1, far: 0.84, roll: 0.78, side: 0.68 })

/** The pad's arrays: its face, its rolled edge and its side, with the
 *  light's fall across it in its vertex colours (`colors`, numbers from 0 to
 *  1 that scale the leather's own colour: never a colour of their own). */
export interface PadArrays extends LatheArrays {
  readonly colors: Float32Array
}

/**
 * The pad, as one closed-topped shape: a rounded rectangle `long` by `tall`
 * whose face is flat to within `roll` of its edge, where the leather turns
 * down in a quarter round to its side, which runs down `thick`. Its face is
 * at z = 0. The light falls across the face from the key (upper left), a
 * little less on the roll, least on the side. Pure.
 */
export function padArrays(long = PAD.long, tall = PAD.tall, thick = PAD.thick, corner = PAD.corner, roll = PAD.roll, arcs = 6): PadArrays {
  const a = long / 2, b = tall / 2
  const r = Math.max(roll + 0.01, Math.min(corner, a, b))
  const steps = Math.max(1, Math.floor(arcs))
  // The outline, counter-clockwise from the right edge, each point with the
  // way out of the pad there.
  const path: { x: number; y: number; ox: number; oy: number }[] = []
  const corners = [[a - r, b - r, 0], [-a + r, b - r, Math.PI / 2], [-a + r, -b + r, Math.PI], [a - r, -b + r, Math.PI * 1.5]] as const
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= steps; i++) {
      const angle = start + (i / steps) * (Math.PI / 2)
      const ox = Math.cos(angle), oy = Math.sin(angle)
      path.push({ x: cx + ox * r, y: cy + oy * r, ox, oy })
    }
  }
  // The key's direction across the face, for the light's fall.
  const kx = KEY_FROM.x, ky = KEY_FROM.y
  const reach = Math.hypot(a * kx, b * ky) || 1
  const faceLight = (x: number, y: number): number => {
    const toward = Math.max(-1, Math.min(1, (x * kx + y * ky) / reach))
    return PAD_LIGHT.far + (PAD_LIGHT.near - PAD_LIGHT.far) * (toward + 1) / 2
  }
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = []
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, light: number): number => {
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
    uvs.push(x / long + 0.5, 0.5 - y / tall)
    colors.push(light, light, light, 1)
    return positions.length / 3 - 1
  }
  // The face: a fan from its middle to the outline drawn in by the roll.
  const middle = vertex(0, 0, 0, 0, 0, 1, faceLight(0, 0))
  const face = path.map(p => {
    const x = p.x - p.ox * roll, y = p.y - p.oy * roll
    return vertex(x, y, 0, 0, 0, 1, faceLight(x, y))
  })
  for (let i = 0; i < face.length; i++) indices.push(middle, face[i]!, face[(i + 1) % face.length]!)
  // The roll: a quarter round from the face's edge down and out to the side.
  const ROLL_RINGS = 3
  let inner = face
  for (let ring = 1; ring <= ROLL_RINGS; ring++) {
    const t = (ring / ROLL_RINGS) * (Math.PI / 2)
    const out = Math.sin(t), down = 1 - Math.cos(t)
    const light = (faceAt: number): number => faceAt + (PAD_LIGHT.roll * faceAt - faceAt) * (ring / ROLL_RINGS)
    const outer = path.map(p => {
      const x = p.x - p.ox * roll * (1 - out), y = p.y - p.oy * roll * (1 - out)
      return vertex(x, y, -roll * down, p.ox * Math.sin(t), p.oy * Math.sin(t), Math.cos(t), light(faceLight(x, y)))
    })
    for (let i = 0; i < path.length; i++) {
      const j = (i + 1) % path.length
      indices.push(inner[i]!, outer[i]!, outer[j]!, inner[i]!, outer[j]!, inner[j]!)
    }
    inner = outer
  }
  // The side, straight down to the pad's foot.
  const top = path.map(p => vertex(p.x, p.y, -roll, p.ox, p.oy, 0, PAD_LIGHT.side))
  const foot = path.map(p => vertex(p.x, p.y, -thick, p.ox, p.oy, 0, PAD_LIGHT.side))
  for (let i = 0; i < path.length; i++) {
    const j = (i + 1) % path.length
    indices.push(top[i]!, foot[i]!, foot[j]!, top[i]!, foot[j]!, top[j]!)
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
  }
}

// ── where the bands lie ───────────────────────────────────────────────

/** One band's place on the pad: its middle, how far it is turned in the
 *  pad's plane (radians), how far it stands off the pad, how far its top
 *  edge tips toward the viewer. */
export interface BandPlace {
  readonly x: number
  readonly y: number
  readonly turn: number
  readonly lift: number
  readonly tip: number
}

/** How far the bands are fanned: 0 is shut together (carried), 1 spread
 *  open (pressed, or shown alone). At rest and further, every name shows. */
export const FAN = Object.freeze({ shut: 0, rest: 0.32, hover: 0.55, open: 1 })

/** The room kept between the bands and the pad's edges, in inches. */
export const PAD_MARGIN = 0.3

/** The room kept between a name and the band in front of it, in inches. */
const CLEAR = 0.06
/** How far each band behind the top one lies up the pad, shut together. */
const SHUT_STEP = 0.03
/** How far the bands are turned, in degrees: shut together, at rest, and
 *  fanned open, one way and the other by turns. The top band lies at its
 *  own small turn; the chosen one is turned out a little more. */
const TURN = Object.freeze({ shut: 1.2, rest: 1, open: 3, front: -0.6, chosen: -1.6 })
/** How far a chosen band stands proud of the stack, in inches. */
const PROUD = 0.03

/** Half the height a band takes on the pad, turned by `turn` radians: its
 *  crest, or its strip's corners, whichever reaches further. */
const halfTall = (turn: number): number => Math.max(
  Math.hypot(BAND_SHAPE.crestX * Math.sin(turn), BAND_SHAPE.crestY * Math.cos(turn)),
  BAND_SHAPE.stripLong * Math.abs(Math.sin(turn)) + BAND_SHAPE.stripTall * Math.cos(turn),
)

/** The rows a fan of `count` bands lies in, the columns, and which of them
 *  a band is in. Two to a row, left then right; an odd last band alone in
 *  its row, in the middle. */
function gridOf(count: number, k: number): { rows: number; row: number; column: -1 | 0 | 1 } {
  if (count <= 1) return { rows: 1, row: 0, column: 0 }
  const rows = Math.ceil(count / 2)
  const row = Math.floor(k / 2)
  const alone = count % 2 === 1 && k === count - 1
  return { rows, row, column: alone ? 0 : k % 2 === 0 ? -1 : 1 }
}

/** Where the bands lie in their grid at a spread from 0 (at rest) to 1
 *  (open): how far apart the columns stand and the rows, and how far turned. */
function spreadAt(rows: number, s: number): { column: number; row: number; turn: number } {
  // A right-hand name clears the left-hand band's strip; the pad keeps them.
  const columnRest = (BAND_SHAPE.stripLong + BAND_SHAPE.nameX + CLEAR) / 2
  const columnMost = PAD.long / 2 - PAD_MARGIN - BAND_SHAPE.stripLong - 0.05
  const columnOpen = Math.max(columnRest, Math.min(columnMost, columnRest * 1.1))
  // A name a row back clears the crest in front of it.
  const rowRest = BAND_SHAPE.crestY + BAND_SHAPE.nameY + CLEAR
  const half = halfTall(TURN.open * (Math.PI / 180))
  const rowMost = rows > 1 ? (PAD.tall - 2 * PAD_MARGIN - 2 * (half + CLEAR)) / (rows - 1) : rowRest
  const rowOpen = Math.max(rowRest, Math.min(rowMost, rowRest * 1.15))
  return {
    column: columnRest + (columnOpen - columnRest) * s,
    row: rowRest + (rowOpen - rowRest) * s,
    turn: (TURN.rest + (TURN.open - TURN.rest) * s) * (Math.PI / 180),
  }
}

/**
 * Where `count` bands lie on the pad at a fan of `fan` (0 to 1), front
 * first. From `FAN.rest` up they lie in two columns, a row behind a row, the
 * front band lowest on the left; further open, wider apart and turned a
 * little more each way. Below `FAN.rest` they close toward one squared
 * stack, shut at 0. However many there are, all of them stay on the pad.
 * `lifted` lifts a band off the pad and tips it toward the viewer, as a hand
 * about to take it would: the front band, or the one at `liftedAt`. `chosen`: the front band is the one the
 * page says, and stands a little proud of the stack, turned out. Pure.
 */
export function bandPlaces(count: number, fan: number, lifted = 0, chosen = false, liftedAt = 0): BandPlace[] {
  const n = Math.max(1, Math.floor(count))
  const f = Math.max(0, Math.min(1, fan))
  const toRest = f >= FAN.rest ? 1 : f / FAN.rest
  const close = toRest * toRest * (3 - 2 * toRest)
  const spread = f > FAN.rest ? (f - FAN.rest) / (1 - FAN.rest) : 0
  const { rows } = gridOf(n, 0)
  const at = spreadAt(rows, spread)
  const shutTurn = TURN.shut * (Math.PI / 180)
  const raised = Math.max(0, Math.min(n - 1, Math.floor(Number.isFinite(liftedAt) ? liftedAt : 0)))
  const out: BandPlace[] = []
  for (let k = 0; k < n; k++) {
    const { row, column } = gridOf(n, k)
    const side = k % 2 ? 1 : -1
    // Open: in its grid, the whole centred on the pad.
    const gx = column * at.column
    const gy = (row - (rows - 1) / 2) * at.row
    const gTurn = k === 0 ? TURN.front * (Math.PI / 180) : side * at.turn
    // Shut: squared on the top band, each a hair further up.
    const sx = 0
    const sy = (k - (n - 1) / 2) * SHUT_STEP
    const sTurn = k === 0 ? TURN.front * (Math.PI / 180) : side * shutTurn
    const proud = k === 0 && chosen
    out.push({
      x: sx + (gx - sx) * close,
      y: sy + (gy - sy) * close,
      turn: sTurn + (gTurn - sTurn) * close + (proud ? TURN.chosen * (Math.PI / 180) : 0),
      lift: (k === raised ? 0.42 * lifted : 0) + (proud ? PROUD : 0),
      tip: k === raised ? 0.24 * lifted : 0,
    })
  }
  return out
}

/** Whether a point of the pad (inches, about its middle) lies on the band
 *  at `place`: in its strip or its crest. Exported for the spec. */
export function bandHas(place: BandPlace, x: number, y: number): boolean {
  const c = Math.cos(-place.turn), s = Math.sin(-place.turn)
  const dx = x - place.x, dy = y - place.y
  const u = dx * c - dy * s, v = dx * s + dy * c
  if (Math.abs(u) <= BAND_SHAPE.stripLong && Math.abs(v) <= BAND_SHAPE.stripTall) return true
  return (u / BAND_SHAPE.crestX) ** 2 + (v / BAND_SHAPE.crestY) ** 2 <= 1
}

/** Points over the whole of a band's cartouche, on the pad (inches): its
 *  rim and rings inside it. Exported for the spec. */
export function namePoints(place: BandPlace, rings = 4, around = 32): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [{ x: place.x, y: place.y }]
  const c = Math.cos(place.turn), s = Math.sin(place.turn)
  for (let ring = 1; ring <= rings; ring++) {
    const part = ring / rings
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * Math.PI * 2
      const u = Math.cos(angle) * BAND_SHAPE.nameX * part, v = Math.sin(angle) * BAND_SHAPE.nameY * part
      out.push({ x: place.x + u * c - v * s, y: place.y + u * s + v * c })
    }
  }
  return out
}

/** The pad's room, less its margin: where every band and its shadow lie. */
export const PAD_INSIDE = Object.freeze({ x: PAD.long / 2 - PAD_MARGIN, y: PAD.tall / 2 - PAD_MARGIN })

/** Keep `[low, high]` about `middle` inside `±limit`: the shift that does. */
export function keepInside(middle: number, half: number, limit: number): number {
  if (half >= limit) return -middle
  if (middle + half > limit) return limit - (middle + half)
  if (middle - half < -limit) return -limit - (middle - half)
  return 0
}

