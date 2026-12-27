// revolucionstyle.com/decor/kit/parts/band/band-own.ts
//
// THE BAND OF THE CIGAR THAT WAS SMOKED. A participant keeps the band: slipped
// off, pressed flat, photographed or scanned. That one picture, named by its
// SIGNATURE and never held inline, is worn by the cigar in place of the
// house's bands (the Hypercomb band and the Revolución band stay what a cigar
// wears when nobody gives it a band of its own).
//
// HOW A FLAT PICTURE GOES ROUND A CIGAR
//
//   · ONCE ROUND, ITS MIDDLE AT THE SEAL. The picture's centre is the side
//     that faces whoever looks, as every band's is (band-house.ts).
//   · NEVER STRETCHED. It is drawn at one scale both ways, so its lettering
//     keeps its shape. The band is as tall, head to foot, as the picture's
//     own proportions make it once it is laid round this cigar (`ownBandTall`),
//     within what a band may be (band-relief.json `own.tall`): a picture too
//     short to go all the way round at the tallest a band may be lies centred
//     on the seal, and one too long for the shortest lies whole, narrower.
//   · THE BACK IS ITS OWN PAPER. What the picture does not cover is the
//     colour of the paper at the picture's two ends (`ownBandPaper`), feathered
//     into it, and the overlap seam is drawn there as on every band
//     (band-relief.ts `paintBandSeam`).
//
// A PICTURE THAT IS NOT THERE, or is not a picture, is nobody's trouble:
// `OwnBand` answers nothing and the cigar wears what it wore.
//
// ONE AT A TIME. Told another signature before the first arrives, only the
// last is kept: an answer for one no longer wanted is dropped unseen.
//
// It reads no store and decodes nothing itself: whoever wears the band hands
// it the way to draw a signature's picture (`OwnBandDraw`; the cigar hands
// kit/pictures.ts `pictureBlob` and `drawPicture`, which ask the scene that
// hosts the artifact, `DecorScene.resource`).

import type { Ctx2D } from '../../canvas-texture.js'
import { isSourceSignature } from '../../texture-cache.js'
import { MATERIAL_TINT, mapData, rgba as withAlpha } from '../../../look/journal-look.js'
import DATA from './band-relief.json'

/** What a band of one's own may be: how tall head to foot, in centimetres; how much of each end of the picture its paper is read from; how far the paper is feathered into the picture; the longest edge it is decoded at. */
export const OWN_BAND = Object.freeze({ ...DATA.own, tall: Object.freeze(DATA.own.tall) })

/** How tall, head to foot, a band is whose picture is `aspect` wide for its height, laid once round `around` centimetres. */
export function ownBandTall(aspect: number, around: number): number {
  const { least, most } = OWN_BAND.tall
  if (!(aspect > 0) || !(around > 0)) return most
  return Math.max(least, Math.min(most, around / aspect))
}

/** Where the picture lies in a band's picture `W` by `H`: one scale both ways, centred on the seal. */
export function ownBandFit(W: number, H: number, pictureWide: number, pictureTall: number): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const scale = Math.min(W / Math.max(1, pictureWide), H / Math.max(1, pictureTall))
  const w = pictureWide * scale, h = pictureTall * scale
  return { x: (W - w) / 2, y: (H - h) / 2, w, h }
}

/** The colour of a picture's paper: the mean of its two ends (`rgba`, `W` by `H`), as `[r, g, b]`. */
export function ownBandPaper(rgba: Uint8ClampedArray | Uint8Array, W: number, H: number): readonly [number, number, number] {
  const strip = Math.max(1, Math.round(W * OWN_BAND.edge))
  let r = 0, g = 0, b = 0, n = 0
  for (let y = 0; y < H; y++) {
    for (let i = 0; i < strip; i++) {
      for (const x of [i, W - 1 - i]) {
        const p = (y * W + x) * 4
        if (rgba[p + 3]! < 128) continue
        r += rgba[p]!; g += rgba[p + 1]!; b += rgba[p + 2]!; n++
      }
    }
  }
  if (n) return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
  // Nothing of it to read: the kit's own paper.
  const plain = MATERIAL_TINT.paper.fibre
  return [parseInt(plain.slice(1, 3), 16), parseInt(plain.slice(3, 5), 16), parseInt(plain.slice(5, 7), 16)]
}

/** A band's picture of one's own, decoded: what it is drawn from, its size, and its paper. */
export interface OwnBandPicture {
  readonly sig: string
  readonly canvas: HTMLCanvasElement
  readonly wide: number
  readonly tall: number
  readonly aspect: number
  readonly paper: readonly [number, number, number]
}

/** Paint a band of one's own, `W` once round by `H` head to foot: its paper all round, the picture whole at the seal, its ends feathered into the paper. */
export function paintOwnBand(ctx: Ctx2D, W: number, H: number, picture: Pick<OwnBandPicture, 'canvas' | 'wide' | 'tall' | 'paper'>): void {
  const [r, g, b] = picture.paper
  const paper = (alpha: number): string => withAlpha(mapData(r / 255, g / 255, b / 255), alpha)
  ctx.fillStyle = paper(1)
  ctx.fillRect(0, 0, W, H)
  const at = ownBandFit(W, H, picture.wide, picture.tall)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(picture.canvas, at.x, at.y, at.w, at.h)
  // Where the picture stops short of the way round, its ends melt into the paper.
  if (at.w < W - 1) {
    const feather = Math.max(2, at.w * OWN_BAND.feather)
    for (const [from, to] of [[at.x, at.x + feather], [at.x + at.w, at.x + at.w - feather]] as const) {
      const fade = ctx.createLinearGradient(from, 0, to, 0)
      fade.addColorStop(0, paper(1))
      fade.addColorStop(1, paper(0))
      ctx.fillStyle = fade
      ctx.fillRect(Math.min(from, to), 0, feather, H)
    }
  }
}

/** Draw the picture a signature names on a canvas no longer than `most` on its long edge; null where there is none to show. */
export type OwnBandDraw = (sig: string, most: number) => Promise<HTMLCanvasElement | null>

/** The one band of its own a cigar is told, asked for and kept: only the last one told. */
export class OwnBand {
  readonly #draw: OwnBandDraw
  readonly #came: () => void
  #wanted = ''
  #asking = ''
  #held: OwnBandPicture | null = null
  #gone = false

  /** `came` is called when the picture last told has arrived. */
  constructor(draw: OwnBandDraw, came: () => void) {
    this.#draw = draw
    this.#came = came
  }

  /** The picture of the band told now, once it has come; null before, and where there is none to show. */
  get picture(): OwnBandPicture | null { return this.#held && this.#held.sig === this.#wanted ? this.#held : null }

  /** The signature told now, '' for none. */
  get wanted(): string { return this.#wanted }

  /** Be told the band's picture, by signature; anything else is none. Told the one it has, or is asking for, nothing is asked again. */
  tell(sig: unknown): void {
    const next = typeof sig === 'string' && isSourceSignature(sig.toLowerCase()) ? sig.toLowerCase() : ''
    if (next === this.#wanted) return
    this.#wanted = next
    // Told none, the last one drawn is kept a while: a page turned back to it shows it at once.
    if (!next) return
    if (this.#held?.sig === next || this.#asking === next) return
    this.#asking = next
    void this.#ask(next).finally(() => { if (this.#asking === next) this.#asking = '' })
  }

  async #ask(sig: string): Promise<void> {
    let canvas: HTMLCanvasElement | null = null
    try { canvas = await this.#draw(sig, OWN_BAND.most) } catch { canvas = null }
    if (this.#gone || this.#wanted !== sig || !canvas?.width || !canvas.height) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    let paper: readonly [number, number, number]
    try { paper = ownBandPaper(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height) } catch { return }
    this.#held = Object.freeze({ sig, canvas, wide: canvas.width, tall: canvas.height, aspect: canvas.width / canvas.height, paper })
    this.#came()
  }

  dispose(): void {
    this.#gone = true
    this.#held = null
    this.#wanted = ''
  }
}
