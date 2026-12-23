// revolucionstyle.com/decor/kit/parts/card/card-face.ts
//
// THE CARD'S FACES, PAINTED: what is printed on the card that stands in the
// room (card-decor.ts), and what is on its back. Pure painting on a canvas
// it is handed: no library, no scene, no store.
//
// THE FACE is the kit's paper (paper-stock.ts), fallen away from the key's
// corner. Where the card has a picture, a window is sunk into its upper part
// and the picture laid in it, cut to cover; until the picture comes the
// window is the paper's well. Its words are printed under it in the look's
// serif, a few lines at most, made smaller until they fit whole; the note is
// pencilled under them in the hand. A chosen card is framed in gilt and
// ticked in wax at its corner, as the page's chosen card is (card.ts).
//
// THE BACK is the same stock, sunk, with the house lattice printed over it in
// gilt, inside a gilt rule: the back of the page's card (card.ts `-back`).
//
// EVERY COLOUR IS THE LOOK'S: the paper's tints (MATERIAL_TINT.paper), the
// paper's inks, its gilt and its wax (LOOK). A card is paper in any room; the
// room's light is the room's to cast on it.

import type { Ctx2D } from '../../canvas-texture.js'
import { canvasMeasurer, layoutText, textFont, type TextFont } from '../../text-layout.js'
import { LOOK, MATERIAL_TINT, TYPE, mix, rgba, type Look, type TypeStyle } from '../../../look/journal-look.js'
import { paintPaperStock } from '../paper-stock.js'

const PAPER = MATERIAL_TINT.paper

/** What a face shows. */
export interface CardFaceSpec {
  readonly title: string
  readonly note?: string
  /** Whether it has a window for a picture. */
  readonly window?: boolean
  /** The picture, once it has come: laid in the window, cut to cover. */
  readonly picture?: CanvasImageSource & { readonly width: number; readonly height: number } | null
  readonly chosen?: boolean
}

/** Where things lie on a face, in px. */
export interface CardFaceLayout {
  readonly margin: number
  readonly window: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null
  readonly words: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly tick: { readonly x: number; readonly y: number; readonly r: number }
}

/** The parts of a face, as parts of its width (margin) and height (window). */
export const CARD_FACE_PARTS = Object.freeze({ margin: 0.09, window: 0.46, gap: 0.05, tick: 0.09, frame: 0.025 })
/** The title: how large its letters start and the least they are made, as
 *  parts of the face's width; and the most lines it takes. */
const TITLE = Object.freeze({ size: 0.11, least: 0.055, step: 0.9, lines: 3 })
/** The note, as a part of the title's size. */
const NOTE = 0.72
/** The room between the title and the note, as a part of the title's line. */
const NOTE_GAP = 0.25

/** Where a face's parts lie, for a face `W` by `H` px. */
export function cardFaceLayout(W: number, H: number, hasWindow: boolean): CardFaceLayout {
  const margin = Math.round(W * CARD_FACE_PARTS.margin)
  const inner = W - margin * 2
  const window = hasWindow ? { x: margin, y: margin, w: inner, h: Math.round(H * CARD_FACE_PARTS.window) } : null
  const top = window ? window.y + window.h + Math.round(H * CARD_FACE_PARTS.gap) : margin * 1.5
  const r = W * CARD_FACE_PARTS.tick
  return {
    margin,
    window,
    words: { x: margin, y: top, w: inner, h: Math.max(0, H - top - margin) },
    tick: { x: W - margin - r * 0.4, y: margin + r * 0.4, r },
  }
}

/** The note's hand, set closer than on a ruled sheet: a line pencilled on a
 *  card, as the page's card pencils it (card.ts `CARD_NOTE`). */
const HAND: TypeStyle = { ...TYPE.hand, line: 1.4, tracking: 0.03 }
const fontAt = (style: TypeStyle, px: number): TextFont => textFont(style, px / style.size)

/** The title and the note, as laid lines, made smaller until both fit whole. */
function layWords(ctx: Ctx2D, spec: CardFaceSpec, W: number, box: CardFaceLayout['words']) {
  const measurer = canvasMeasurer(ctx)
  let px = W * TITLE.size
  for (;;) {
    const title = fontAt(TYPE.title, px)
    const hand = fontAt(HAND, px * NOTE)
    const titled = layoutText(spec.title, title, box.w, measurer)
    const noted = spec.note ? layoutText(spec.note, hand, box.w, measurer) : null
    const height = titled.height + (noted ? title.line * NOTE_GAP + noted.height : 0)
    const whole = titled.lines.length <= TITLE.lines && !titled.lines.some(line => line.broken) && height <= box.h
    if (whole || px * TITLE.step < W * TITLE.least) return { title, hand, titled, noted }
    px *= TITLE.step
  }
}

/** Write laid lines from `top`, centred across the box. */
function writeLines(ctx: Ctx2D, laid: ReturnType<typeof layoutText>, font: TextFont, ink: string, box: CardFaceLayout['words'], top: number): number {
  ctx.save()
  ctx.font = font.font
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${laid.tracking}px`
  laid.lines.forEach((line, index) => {
    ctx.direction = line.direction
    ctx.fillText(line.text, box.x + box.w / 2, top + font.line * (index + 0.5), box.w)
  })
  ctx.restore()
  return top + laid.height
}

/** The window: the paper's well, a shadow at its upper edge, and the
 *  picture, cut to cover, where it has come. */
function paintWindow(ctx: Ctx2D, spec: CardFaceSpec, at: NonNullable<CardFaceLayout['window']>): void {
  ctx.save()
  ctx.fillStyle = PAPER.edge
  ctx.fillRect(at.x, at.y, at.w, at.h)
  const picture = spec.picture
  if (picture && picture.width > 0 && picture.height > 0) {
    const cover = Math.max(at.w / picture.width, at.h / picture.height)
    const sw = at.w / cover, sh = at.h / cover
    ctx.drawImage(picture, (picture.width - sw) / 2, (picture.height - sh) / 2, sw, sh, at.x, at.y, at.w, at.h)
  }
  // Sunk into the stock: its upper edge in the paper's shade.
  const shade = ctx.createLinearGradient(0, at.y, 0, at.y + at.h * 0.12)
  shade.addColorStop(0, rgba(LOOK.shadow, 0.28))
  shade.addColorStop(1, rgba(LOOK.shadow, 0))
  ctx.fillStyle = shade
  ctx.fillRect(at.x, at.y, at.w, at.h)
  ctx.strokeStyle = rgba(LOOK.shadow, 0.35)
  ctx.lineWidth = Math.max(1, at.w * 0.006)
  ctx.strokeRect(at.x + 0.5, at.y + 0.5, at.w - 1, at.h - 1)
  ctx.restore()
}

/** The wax tick: a drop of the name's red, lit toward the key, a tick pressed in. */
function paintTick(ctx: Ctx2D, at: CardFaceLayout['tick']): void {
  ctx.save()
  const wax = ctx.createRadialGradient(at.x - at.r * 0.3, at.y - at.r * 0.35, at.r * 0.1, at.x, at.y, at.r)
  wax.addColorStop(0, mix(LOOK.nameRed, LOOK.lightKey, 0.2))
  wax.addColorStop(0.7, LOOK.nameRed)
  wax.addColorStop(1, mix(LOOK.nameRed, LOOK.shadow, 0.45))
  ctx.fillStyle = wax
  ctx.beginPath()
  ctx.arc(at.x, at.y, at.r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = LOOK.plate
  ctx.lineWidth = at.r * 0.22
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(at.x - at.r * 0.42, at.y + at.r * 0.02)
  ctx.lineTo(at.x - at.r * 0.1, at.y + at.r * 0.34)
  ctx.lineTo(at.x + at.r * 0.45, at.y - at.r * 0.32)
  ctx.stroke()
  ctx.restore()
}

/**
 * Paint a card's face, `W` by `H` px, over all of `ctx`. The words are set by
 * the text layout engine, as the sheet's are, for every locale.
 */
export function paintCardFace(ctx: Ctx2D, W: number, H: number, spec: CardFaceSpec, lit: Pick<Look, 'shadow'> = LOOK): CardFaceLayout {
  const layout = cardFaceLayout(W, H, !!spec.window)
  paintPaperStock(ctx, W, H, { worn: 0.35, lit })
  if (spec.chosen) {
    // Pressed in, framed in gilt.
    ctx.save()
    ctx.fillStyle = rgba(LOOK.shadow, 0.05)
    ctx.fillRect(0, 0, W, H)
    const frame = Math.max(1, W * CARD_FACE_PARTS.frame)
    ctx.strokeStyle = LOOK.gilt
    ctx.lineWidth = frame
    ctx.strokeRect(layout.margin / 2, layout.margin / 2, W - layout.margin, H - layout.margin)
    ctx.restore()
  }
  if (layout.window) paintWindow(ctx, spec, layout.window)
  if (spec.title || spec.note) {
    const { title, hand, titled, noted } = layWords(ctx, spec, W, layout.words)
    const gap = noted ? title.line * NOTE_GAP : 0
    const height = titled.height + gap + (noted?.height ?? 0)
    let top = layout.words.y + Math.max(0, (layout.words.h - height) / (layout.window ? 2 : 3))
    top = writeLines(ctx, titled, title, LOOK.inkLoud, layout.words, top)
    if (noted) writeLines(ctx, noted, hand, LOOK.inkPlain, layout.words, top + gap)
  }
  if (spec.chosen) paintTick(ctx, layout.tick)
  return layout
}

/** Paint a card's back, `W` by `H` px: the stock sunk, the house lattice
 *  over it in gilt, inside a gilt rule. */
export function paintCardBack(ctx: Ctx2D, W: number, H: number, lit: Pick<Look, 'shadow'> = LOOK): void {
  paintPaperStock(ctx, W, H, { tint: PAPER.fibre, worn: 0.5, lit })
  ctx.save()
  const margin = W * CARD_FACE_PARTS.margin
  ctx.beginPath()
  ctx.rect(margin, margin, W - margin * 2, H - margin * 2)
  ctx.clip()
  ctx.strokeStyle = rgba(LOOK.gilt, 0.28)
  ctx.lineWidth = Math.max(1, W * 0.008)
  const step = W * 0.11
  for (let at = -H; at < W + H; at += step) {
    ctx.beginPath(); ctx.moveTo(at, 0); ctx.lineTo(at + H, H); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(at + H, 0); ctx.lineTo(at, H); ctx.stroke()
  }
  ctx.restore()
  ctx.save()
  ctx.strokeStyle = LOOK.gilt
  ctx.lineWidth = Math.max(1, W * 0.012)
  ctx.strokeRect(margin, margin, W - margin * 2, H - margin * 2)
  ctx.restore()
}

/** A face as numbers, where no canvas can be had: the paper's tint, the
 *  well where the window is. Written into `into` where it is the size. */
export function cardFaceBytes(W: number, H: number, hasWindow: boolean, back: boolean, into?: Uint8Array): Uint8Array {
  const bytes = into && into.length === W * H * 4 ? into : new Uint8Array(W * H * 4)
  const rgb = (hex: string): [number, number, number] => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number]
  const paper = rgb(back ? PAPER.fibre : PAPER.sheet), well = rgb(PAPER.edge)
  const window = hasWindow && !back ? cardFaceLayout(W, H, true).window : null
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const inWindow = !!window && x >= window.x && x < window.x + window.w && y >= window.y && y < window.y + window.h
    const [r, g, b] = inWindow ? well : paper
    const at = (y * W + x) * 4
    bytes[at] = r; bytes[at + 1] = g; bytes[at + 2] = b; bytes[at + 3] = 255
  }
  return bytes
}
