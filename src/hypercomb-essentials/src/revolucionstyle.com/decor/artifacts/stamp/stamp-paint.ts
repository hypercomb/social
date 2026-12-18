// revolucionstyle.com/decor/artifacts/stamp/stamp-paint.ts
//
// THE STAMP'S PICTURES, painted on canvases: the reach card's two sides, its
// three tokens, and the device the die carries and the wax shows. Each
// painter is handed a brush and a size and paints the whole picture, so a new
// state is a new painting (kept by the texture cache under the signature of
// what it shows: stamp-decor.ts).
//
// THE CARD IS PRINTED STATIONERY on the paper's own stock: the fibre of the
// sheet (look/materials.ts paints it as numbers; it is laid here as tiles),
// a light falling away from the key's corner, and ink. Its BACK, which lies up
// while the card is turned down, carries only large things: the house's
// hexagon in the name red, the mark of where the entry can be read now and
// its name, and the wax's device beside them where it is posted. Its FACE
// carries the question, how many others wrote about this cigar (only above
// zero), the sentence for the reach in focus in the room the tokens leave,
// and at its foot what a press does now, and, while nothing is posted, that a
// post stays until it is taken back.
//
// THE TOKENS are cut shapes (stamp-layout.ts), each painted in its own stock
// with its mark and its name, never boxed: no outline is drawn around one
// that is not chosen; its own edge and shadow show where it ends. The chosen
// one wears the heavier gilt edge and a small tick (art direction 9: a state
// is never shown by colour alone), and the medallion its gilt rim always. A
// reach that cannot be chosen now (the circle with no room joined) is named
// in the quiet ink, never hidden.
//
// WORDS ARE NEVER CUT. A block that does not fit its lines is set a step
// smaller, down to a floor that keeps it readable on a phone (`REM_CM`), and
// past that it takes the lines it needs. Each layout here is pure, given a
// measurer, so a spec lays every locale's words through it and fails on any
// block that would run out of its room (`layFace`, `layToken`, `layBack`).
//
// A FAILURE IS SAID IN THE ALERT INK, beside its icon and its words. There is
// no colour for "good": posted is said in the plain ink, and the wax on the
// token is what shows it.
//
// EVERY COLOUR IS THE LOOK'S (look/journal-look.ts): the stocks and the
// card's edge are the paper's tints, the words its inks, the edge its gilt,
// the device the name red on the back and the plate on the wax, the light's
// fall its shadow.

import type { Ctx2D } from '../../kit/canvas-texture.js'
import { blankCanvas } from '../../kit/canvas-texture.js'
import { canvasMeasurer, layoutText, textFont, type TextFont, type TextLayout, type TextMeasurer } from '../../kit/text-layout.js'
import { MATERIAL_TINT, TYPE, TYPE_FAMILY, deepen, soften, type Look, type TypeName } from '../../look/journal-look.js'
import type { MaterialMaps } from '../../look/materials.js'
import { CARD, EYELET, FACE_ZONES, REM_CM, tokenOutline, type TokenPlan } from './stamp-layout.js'
import type { StampCard, StampLine, StampReach } from './stamp-press.js'

// ── setting words ─────────────────────────────────────────────────────

/** How a block of words is set: its style, its size, its ink, how many
 *  lines it may take, and how far it may be set smaller to keep to them. */
export interface Block {
  readonly style: TypeName
  readonly pxPerRem: number
  readonly ink: string
  readonly lines: number
  /** The smallest it may be set, as a part of its size. Left out, 0.9. */
  readonly floor?: number
}

/** Words fitted to a measure. */
export interface Fitted {
  readonly text: string
  readonly font: TextFont
  readonly layout: TextLayout
  /** They took no more than their lines, at or above their floor. */
  readonly fits: boolean
  /** Every line they took, in px. */
  readonly height: number
}

/** Fit words to `measure`: at their size where they take no more than
 *  `block.lines` lines, else a step smaller each time, down to the floor;
 *  past it they take the lines they need. Nothing is ever cut. */
export function fitWords(text: string, block: Block, measure: number, measurer: TextMeasurer): Fitted {
  const floor = Math.min(1, Math.max(0.5, block.floor ?? 0.9))
  const words = wordsOf(text)
  let last: Fitted | null = null
  for (let scale = 1; scale >= floor - 1e-6; scale -= 0.05) {
    const font = textFont(TYPE[block.style], block.pxPerRem * scale)
    const layout = layoutText(text, font, measure, measurer)
    const whole = words.every(word => layout.lines.some(line => line.text.includes(word)))
    last = { text, font, layout, fits: layout.lines.length <= block.lines && whole, height: font.line * layout.lines.length }
    if (last.fits) return last
  }
  return last!
}

/** The words of a text that must never be broken across lines: those set
 *  with spaces between them. Scripts written without spaces (Chinese,
 *  Japanese) may break between any two letters. */
const UNSPACED = /[\u2e80-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]/
export function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter(word => word && !UNSPACED.test(word))
}

/** Paint fitted words, from `top`, each line from its own start edge (or
 *  centred). Every line is painted. */
function setWords(ctx: Ctx2D, fitted: Fitted, x: number, top: number, measure: number, ink: string, align: 'start' | 'centre' = 'start'): void {
  if (!fitted.text) return
  ctx.save()
  ctx.font = fitted.font.font
  ctx.fillStyle = ink
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${fitted.layout.tracking}px`
  fitted.layout.lines.forEach((line, index) => {
    const at = align === 'centre' ? x + (measure - line.width) / 2 : x + line.inset
    ctx.fillText(line.text, at, top + fitted.font.line * (index + 0.5))
  })
  ctx.restore()
}

/** One block as a layout places it. */
export interface Placed {
  readonly part: string
  readonly fitted: Fitted
  readonly x: number
  readonly top: number
  readonly measure: number
  readonly ink: string
  readonly align: 'start' | 'centre'
}

/** A layout: what is placed, and every part that ran out of its room. */
export interface Laid {
  readonly placed: readonly Placed[]
  readonly problems: readonly string[]
}

/** Lay blocks down a zone from its top; a block that does not fit its lines,
 *  or a zone the blocks overrun, is a problem (they are still all laid). */
function layZone(
  measurer: TextMeasurer, zone: { readonly x: number; readonly top: number; readonly measure: number; readonly room: number; readonly name: string },
  blocks: readonly { readonly part: string; readonly text: string; readonly block: Block; readonly gap?: number; readonly align?: 'start' | 'centre' }[],
  placed: Placed[], problems: string[],
): number {
  let top = zone.top
  for (const one of blocks) {
    if (!one.text) continue
    top += one.gap ?? 0
    const fitted = fitWords(one.text, one.block, zone.measure, measurer)
    if (!fitted.fits) problems.push(`${one.part}: ${fitted.layout.lines.length} lines where ${one.block.lines} fit`)
    placed.push({ part: one.part, fitted, x: zone.x, top, measure: zone.measure, ink: one.block.ink, align: one.align ?? 'start' })
    top += fitted.height
  }
  if (top - zone.top > zone.room + 0.5) problems.push(`${zone.name}: ${Math.round(top - zone.top)} px where ${Math.round(zone.room)} fit`)
  return top
}

/** The face's words, placed: pure, given a measurer. */
export function layFace(card: StampCard, W: number, look: Look, measurer: TextMeasurer): Laid {
  const cm = W / CARD.wide
  const rem = cm * REM_CM
  const Z = FACE_ZONES
  const placed: Placed[] = [], problems: string[] = []
  const wide = (CARD.wide - 2 * Z.pad) * cm
  layZone(measurer, { name: 'head', x: Z.pad * cm, top: Z.head.top * cm, measure: wide, room: Z.head.tall * cm }, [
    { part: 'title', text: card.title, block: { style: 'title', pxPerRem: rem, ink: look.inkLoud, lines: 1, floor: 0.75 } },
    { part: 'others', text: card.others, block: { style: 'caption', pxPerRem: rem, ink: look.inkPlain, lines: 2 }, gap: rem * 0.35 },
  ], placed, problems)
  layZone(measurer, { name: 'sentence', x: Z.sentence.left * cm, top: Z.sentence.top * cm, measure: Z.sentence.wide * cm, room: Z.sentence.tall * cm }, [
    { part: 'sentence', text: card.sentence, block: { style: 'caption', pxPerRem: rem, ink: card.focus.open ? look.inkPlain : look.inkQuiet, lines: 5 } },
  ], placed, problems)
  const icon = card.alert ? rem * 1.1 : 0
  const footX = Z.pad * cm + (icon ? icon * 1.35 : 0)
  layZone(measurer, { name: 'foot', x: footX, top: Z.foot.top * cm, measure: wide - (footX - Z.pad * cm), room: Z.foot.tall * cm }, [
    { part: 'status', text: card.status, block: { style: 'control', pxPerRem: rem * 0.95, ink: card.alert ? look.alert : look.inkPlain, lines: card.stays ? 2 : 3 } },
    { part: 'stays', text: card.stays, block: { style: 'caption', pxPerRem: rem, ink: look.inkQuiet, lines: 2 }, gap: rem * 0.2 },
  ], placed, problems)
  return { placed, problems }
}

/** The back's words, placed. */
export function layBack(card: StampCard, W: number, H: number, look: Look, measurer: TextMeasurer): Laid {
  const placed: Placed[] = [], problems: string[] = []
  const rem = (W / CARD.wide) * REM_CM * 1.35
  const pad = W * 0.08
  layZone(measurer, { name: 'back', x: pad, top: H * 0.66, measure: W - 2 * pad, room: H * 0.3 }, [
    { part: 'standing', text: card.standing.label, block: { style: 'title', pxPerRem: rem, ink: look.inkLoud, lines: 2, floor: 0.8 }, align: 'centre' },
  ], placed, problems)
  return { placed, problems }
}

/** A token's name, placed. */
export function layToken(plan: TokenPlan, line: StampLine, W: number, H: number, look: Look, measurer: TextMeasurer): Laid {
  const cm = W / plan.wide
  const placed: Placed[] = [], problems: string[] = []
  const box = plan.name
  const fitted = fitWords(line.label, { style: 'control', pxPerRem: cm * REM_CM * 1.05, ink: look.inkLoud, lines: 2, floor: plan.shape === 'medallion' ? 0.7 : 0.85 }, box.wide * cm, measurer)
  if (!fitted.fits) problems.push(`${plan.reach}: ${fitted.layout.lines.length} lines where 2 fit`)
  if (fitted.height > box.tall * cm + 0.5) problems.push(`${plan.reach}: ${Math.round(fitted.height)} px where ${Math.round(box.tall * cm)} fit`)
  const x = (box.x - box.wide / 2 + plan.wide / 2) * cm
  const top = (plan.tall / 2 - box.y) * cm - fitted.height / 2
  placed.push({ part: plan.reach, fitted, x, top, measure: box.wide * cm, ink: line.open ? look.inkLoud : look.inkQuiet, align: plan.shape === 'medallion' ? 'centre' : 'start' })
  return { placed, problems }
}

const paintPlaced = (ctx: Ctx2D, laid: Laid): void => {
  for (const one of laid.placed) setWords(ctx, one.fitted, one.x, one.top, one.measure, one.ink, one.align)
}

// ── the stock ─────────────────────────────────────────────────────────

/** The fibre's tile, laid on a canvas once for the maps it shows. */
let fibreKept: { readonly maps: MaterialMaps; readonly tile: HTMLCanvasElement | null } | null = null
function fibreTile(maps: MaterialMaps): HTMLCanvasElement | null {
  if (fibreKept?.maps === maps) return fibreKept.tile
  let tile: HTMLCanvasElement | null = null
  try {
    const laid = blankCanvas(maps.size, maps.size)
    const image = typeof laid.ctx?.createImageData === 'function' ? laid.ctx.createImageData(maps.size, maps.size) : null
    if (image?.data) {
      image.data.set(maps.albedo)
      laid.ctx.putImageData(image, 0, 0)
      tile = laid.canvas
    }
  } catch {
    tile = null
  }
  fibreKept = { maps, tile }
  return tile
}

/** Lay the paper's stock: its tint, the fibre's tiles over it (`maps`, the
 *  paper painted as numbers, laid `tile` px across), and the light falling
 *  away from the key's corner (top left) toward the far one, by a few
 *  hundredths of the shadow, no more, so words keep the sheet's floor. */
export function paintStock(ctx: Ctx2D, W: number, H: number, stock: string, maps: MaterialMaps | null, tile: number, look: Look, lit = true): void {
  ctx.save()
  ctx.fillStyle = stock
  ctx.fillRect(0, 0, W, H)
  const laid = maps && tile > 1 ? fibreTile(maps) : null
  if (laid) {
    ctx.globalAlpha = stock === MATERIAL_TINT.paper.sheet ? 1 : 0.35
    for (let y = 0; y < H; y += tile) for (let x = 0; x < W; x += tile) ctx.drawImage(laid, x, y, tile, tile)
    ctx.globalAlpha = 1
  }
  if (lit) {
    ctx.fillStyle = look.shadow
    for (let band = 0; band < 8; band++) {
      const s = 0.85 + band * 0.15
      ctx.globalAlpha = 0.005
      ctx.beginPath()
      if (s <= 1) {
        ctx.moveTo(s * W, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.lineTo(0, s * H)
      } else {
        ctx.moveTo(W, (s - 1) * H); ctx.lineTo(W, H); ctx.lineTo((s - 1) * W, H)
      }
      ctx.closePath()
      ctx.fill()
    }
  }
  ctx.restore()
}

// ── marks ─────────────────────────────────────────────────────────────

/** A hexagon's path, point up, around (x, y). */
function hexagon(ctx: Ctx2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    const px = x + r * Math.cos(a), py = y + r * Math.sin(a)
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/** A reach's mark, in a square `s` across around (x, y): a keyhole for only
 *  me, a ring of six for a room circle, the hexagon for published (with
 *  rays where it is public). Drawn, never a letter, so it says the same in
 *  every language. */
export function paintReachMark(ctx: Ctx2D, reach: StampReach, x: number, y: number, s: number, ink: string, wide = false): void {
  ctx.save()
  ctx.fillStyle = ink
  ctx.strokeStyle = ink
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (reach === 'me') {
    ctx.beginPath()
    ctx.arc(x, y - s * 0.12, s * 0.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(x - s * 0.08, y - s * 0.05)
    ctx.lineTo(x + s * 0.08, y - s * 0.05)
    ctx.lineTo(x + s * 0.15, y + s * 0.34)
    ctx.lineTo(x - s * 0.15, y + s * 0.34)
    ctx.closePath()
    ctx.fill()
  } else if (reach === 'circle') {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3
      ctx.beginPath()
      ctx.arc(x + s * 0.3 * Math.cos(a), y + s * 0.3 * Math.sin(a), s * 0.085, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    ctx.lineWidth = s * 0.07
    hexagon(ctx, x, y, s * (wide ? 0.24 : 0.32))
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, s * 0.07, 0, Math.PI * 2)
    ctx.fill()
    if (wide) {
      ctx.lineWidth = s * 0.05
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + Math.PI / 6 + (i * Math.PI) / 3
        ctx.beginPath()
        ctx.moveTo(x + s * 0.3 * Math.cos(a), y + s * 0.3 * Math.sin(a))
        ctx.lineTo(x + s * 0.44 * Math.cos(a), y + s * 0.44 * Math.sin(a))
        ctx.stroke()
      }
    }
  }
  ctx.restore()
}

/** A tick, in a square `s` across around (x, y). */
function tick(ctx: Ctx2D, x: number, y: number, s: number, ink: string): void {
  ctx.save()
  ctx.strokeStyle = ink
  ctx.lineWidth = s * 0.16
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(x - s * 0.32, y + s * 0.02)
  ctx.lineTo(x - s * 0.08, y + s * 0.26)
  ctx.lineTo(x + s * 0.34, y - s * 0.26)
  ctx.stroke()
  ctx.restore()
}

/** The alert's icon: a triangle with a stroke and a dot, in `s` around (x, y). */
function alertMark(ctx: Ctx2D, x: number, y: number, s: number, ink: string, paper: string): void {
  ctx.save()
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.moveTo(x, y - s * 0.42)
  ctx.lineTo(x + s * 0.46, y + s * 0.38)
  ctx.lineTo(x - s * 0.46, y + s * 0.38)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = paper
  ctx.fillRect(x - s * 0.04, y - s * 0.16, s * 0.08, s * 0.32)
  ctx.beginPath()
  ctx.arc(x, y + s * 0.26, s * 0.05, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** The wax's device, small, flat: a disc of the name red with its beaded
 *  ring and the hexagon in the plate. What the back shows beside a reach
 *  that is posted. */
function waxMark(ctx: Ctx2D, x: number, y: number, r: number, look: Look): void {
  ctx.save()
  ctx.fillStyle = look.nameRed
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = look.plate
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(x + r * 0.78 * Math.cos(a), y + r * 0.78 * Math.sin(a), r * 0.045, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = look.plate
  ctx.lineWidth = r * 0.1
  hexagon(ctx, x, y, r * 0.42)
  ctx.stroke()
  ctx.restore()
}

// ── the card ──────────────────────────────────────────────────────────

/** The card's face, as a press of the stamp left it. */
export function paintFace(ctx: Ctx2D, W: number, H: number, look: Look, card: StampCard, maps: MaterialMaps | null): void {
  const cm = W / CARD.wide
  paintStock(ctx, W, H, MATERIAL_TINT.paper.sheet, maps, cm * 3, look)
  const laid = layFace(card, W, look, canvasMeasurer(ctx))
  paintPlaced(ctx, laid)
  // A short gilt rule under the question: decoration only.
  const title = laid.placed.find(one => one.part === 'title')
  if (title) {
    ctx.fillStyle = look.hairline
    ctx.fillRect(FACE_ZONES.pad * cm, title.top + title.fitted.height + cm * 0.02, cm * 1.4, Math.max(1, cm * 0.014))
  }
  if (card.alert) {
    const status = laid.placed.find(one => one.part === 'status')
    const rem = cm * REM_CM
    if (status) alertMark(ctx, FACE_ZONES.pad * cm + rem * 0.55, status.top + status.fitted.font.line / 2, rem * 1.1, look.alert, MATERIAL_TINT.paper.sheet)
  }
}

/** The card's back: the house's hexagon in the name red, the mark and the
 *  name of where the entry can be read now, and the wax's device beside them
 *  where it is posted. Large things only: it is what a turned-down card
 *  shows, often small; drawn too small for its name to be read (`words`
 *  false), it shows the marks alone, larger, and the name is said instead. */
export function paintBack(ctx: Ctx2D, W: number, H: number, look: Look, card: StampCard, maps: MaterialMaps | null, words = true): void {
  paintStock(ctx, W, H, MATERIAL_TINT.paper.sheet, maps, (W / CARD.wide) * 3, look)
  ctx.save()
  ctx.strokeStyle = look.nameRed
  ctx.lineWidth = W * 0.02
  hexagon(ctx, W / 2, H * 0.15, W * 0.09)
  ctx.stroke()
  ctx.fillStyle = look.nameRed
  hexagon(ctx, W / 2, H * 0.15, W * 0.045)
  ctx.fill()
  ctx.restore()
  const standing = card.standing
  const markX = standing.posted ? W * 0.4 : W / 2
  const markY = words ? H * 0.43 : H * 0.56
  paintReachMark(ctx, standing.reach, markX, markY, W * (words ? 0.36 : 0.5), look.inkLoud, standing.reach === 'published' && card.community)
  if (standing.posted) waxMark(ctx, W * 0.72, markY, W * (words ? 0.12 : 0.15), look)
  if (words) paintPlaced(ctx, layBack(card, W, H, look, canvasMeasurer(ctx)))
}

/** The path of a token's outline on its picture, inset by `inset` px. */
function tokenPath(ctx: Ctx2D, plan: TokenPlan, W: number, H: number, inset: number): void {
  const cm = W / plan.wide
  const sx = (W - 2 * inset) / W, sy = (H - 2 * inset) / H
  ctx.beginPath()
  tokenOutline(plan, 12).forEach(([x, y], index) => {
    const px = W / 2 + x * cm * sx, py = H / 2 - y * cm * sy
    if (index === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  })
  ctx.closePath()
}

/** One token: its stock, its mark and its name; the eyelet of the tag; the
 *  medallion's gilt rim; and, chosen, the heavier gilt edge and a tick. */
export function paintToken(ctx: Ctx2D, W: number, H: number, look: Look, plan: TokenPlan, line: StampLine, publicReach: boolean, maps: MaterialMaps | null): void {
  const cm = W / plan.wide
  const stock = MATERIAL_TINT.paper[plan.stock]
  paintStock(ctx, W, H, stock, maps, cm * 3, look, false)
  const at = (x: number, y: number): [number, number] => [(x + plan.wide / 2) * cm, (plan.tall / 2 - y) * cm]
  if (plan.shape === 'tag') {
    const [ex, ey] = at(EYELET.x, EYELET.y)
    ctx.save()
    ctx.fillStyle = MATERIAL_TINT.brass.bright
    ctx.beginPath()
    ctx.arc(ex, ey, EYELET.r * cm, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = MATERIAL_TINT.brass.shade
    ctx.lineWidth = cm * 0.025
    ctx.stroke()
    ctx.fillStyle = soften(look.shadow, 0.55, look)
    ctx.beginPath()
    ctx.arc(ex, ey, EYELET.r * cm * 0.55, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  const edge = line.chosen ? cm * 0.13 : plan.shape === 'medallion' ? cm * 0.06 : 0
  if (edge > 0) {
    ctx.save()
    ctx.strokeStyle = look.gilt
    ctx.lineWidth = edge
    ctx.lineJoin = 'round'
    tokenPath(ctx, plan, W, H, edge / 2 + cm * 0.05)
    ctx.stroke()
    ctx.restore()
  }
  const [mx, my] = at(plan.mark.x, plan.mark.y)
  paintReachMark(ctx, plan.reach, mx, my, plan.mark.size * cm, line.open ? look.inkLoud : look.inkQuiet, plan.reach === 'published' && publicReach)
  paintPlaced(ctx, layToken(plan, line, W, H, look, canvasMeasurer(ctx)))
  if (line.chosen) {
    const [tx, ty] = at(plan.tick.x, plan.tick.y)
    tick(ctx, tx, ty, cm * 0.36, look.gilt)
  }
}

// ── the die and the wax ───────────────────────────────────────────────

/** What the die carries and the wax shows: a beaded ring and, inside it,
 *  the participant's initials where their tile names some, else the house's
 *  hexagon. `field` is what it is pressed into, `raised` the device. The die
 *  carries it mirrored, so the wax reads it the right way round. */
export function paintSeal(ctx: Ctx2D, S: number, field: string, raised: string, initials: string, mirrored: boolean, look: Look): void {
  ctx.save()
  ctx.clearRect?.(0, 0, S, S)
  const r = S / 2
  const gradient = ctx.createRadialGradient?.(r * 0.85, r * 0.8, r * 0.1, r, r, r)
  if (gradient) {
    gradient.addColorStop(0, soften(field, 0.12, look))
    gradient.addColorStop(0.75, field)
    gradient.addColorStop(1, deepen(field, 0.35, look))
    ctx.fillStyle = gradient
  } else ctx.fillStyle = field
  ctx.fillRect(0, 0, S, S)
  if (mirrored) {
    ctx.translate(S, 0)
    ctx.scale(-1, 1)
  }
  const shade = deepen(field, 0.45, look)
  const raise = (paint: (ink: string) => void): void => {
    ctx.save()
    ctx.translate(S * 0.012, S * 0.016)
    paint(shade)
    ctx.restore()
    paint(raised)
  }
  // The beaded ring.
  raise(ink => {
    ctx.fillStyle = ink
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2
      ctx.beginPath()
      ctx.arc(r + r * 0.78 * Math.cos(a), r + r * 0.78 * Math.sin(a), S * 0.022, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  const letters = [...initials.trim()].slice(0, 3).join('')
  raise(ink => {
    if (letters) {
      const size = S * (letters.length >= 3 ? 0.26 : letters.length === 2 ? 0.34 : 0.44)
      ctx.font = `600 ${Math.round(size)}px ${fontFamily}`
      ctx.fillStyle = ink
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(letters, r, r + size * 0.04)
    } else {
      ctx.strokeStyle = ink
      ctx.lineWidth = S * 0.05
      hexagon(ctx, r, r, S * 0.24)
      ctx.stroke()
      ctx.fillStyle = ink
      hexagon(ctx, r, r, S * 0.11)
      ctx.fill()
    }
  })
  ctx.restore()
}

/** The serif the initials are cut in: the look's, as its titles are. */
const fontFamily = TYPE_FAMILY.serif
