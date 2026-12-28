// revolucionstyle.com/decor/kit/parts/band/band-relief.ts
//
// A BAND IS EMBOSSED PAPER, NOT A STICKER. A printed cigar band is pressed
// as it is printed: its gilt stands up off the paper as foil, its borders,
// its medallion and its lettering are raised, and the strip is glued end
// over end at the back, one end a paper's thickness over the other.
//
// This derives that relief FROM THE BAND'S OWN PICTURE, whatever painted it
// (the house's two bands, a maker's print, a photograph of the band of the
// cigar that was smoked):
//
//   heights   how far each point stands off the paper, 0 to 1: what is gilt
//             stands (how gold a point is: red well over blue), and what is
//             FINE stands (a point unlike the paper around it: a rule, a
//             letter, a medallion's edge), softened so no grain of a
//             photograph becomes a pit. The seam at the back is in it: the
//             overlapping end a step up, eased back down round the wrap.
//   normals   those heights as a normal map, as steep at any size painted.
//   foil      where it is gilt, as the material reads it: on the lit road
//             green roughness and blue metal (glTF's packing), on the plain
//             road how much of the lamps it gives back.
//
// THE MAPS ARE SMALLER THAN THE PRINT (band-relief.json `maps`): seen small a
// band's relief is two fifths of its print each way and its foil an eighth; seen near,
// its relief is as fine as its print. A band is a few centimetres round.
//
// HOW MUCH OF EACH is data (band-relief.json): one recipe for each kind of
// band, read here and nowhere spelled in code.
//
// PURE DERIVATIONS. Every map is worked out from the picture's pixels and
// the recipe alone, so it is kept where the picture is kept, under the
// picture's own key, and made again from nothing whenever it is not there.
// Nothing here is ever written as truth, and nothing reads a store.
//
// The numbers are worked out on plain arrays (`bandHeights`, `bandNormals`,
// `bandFoil`), so a spec proves them without a canvas; `spreadBandRelief`
// does the same work a few rows a step for a frame that must not wait.

import type { Ctx2D } from '../../canvas-texture.js'
import type { Spread } from '../../spread.js'
import { MAP_DATA, rgba as withAlpha } from '../../../look/journal-look.js'
import DATA from './band-relief.json'

/** How one kind of band is embossed. */
export interface BandReliefRecipe {
  /** How far what is gilt stands. */
  readonly gilt: number
  /** How far what is fine (a rule, a letter) stands. */
  readonly fine: number
  /** How unlike the paper around it a point must be before it is fine at all: under it, it is grain (a scan's, a photograph's) and lies flat. */
  readonly floor: number
  /** How far round a point "the paper around it" is, as a part of the band's height. */
  readonly reach: number
  /** How softly the relief is rounded, in texels of a picture 304 tall. */
  readonly soft: number
  /** How steep it is cut. */
  readonly depth: number
  /** How much of its gilt is foil. */
  readonly foil: number
}

export type BandReliefKind = keyof typeof DATA.recipes

/** The recipes, by kind of band. */
export const BAND_RELIEF: Readonly<Record<BandReliefKind, BandReliefRecipe>> = Object.freeze(DATA.recipes)
/** The seam at the back: where the over end stops (a part of the way round), over how much it eases back down, how high it stands, and how dark its line and its shade are drawn. */
export const BAND_SEAM = Object.freeze(DATA.seam)
/** What foil is to the light beside paper. */
export const BAND_FOIL = Object.freeze(DATA.foil)
/** How much smaller than its print a band's maps are, each way: seen small, and seen near. */
export const BAND_MAPS = Object.freeze(DATA.maps)
/** The paper's thickness and its shoulder, as parts of the roll's radius. */
export const BAND_PAPER = Object.freeze(DATA.paper)

/** The height a recipe's numbers were tuned at: everything measured in texels is scaled from it. */
const TUNED_TALL = 304

/** How much of a painter's own mask a point is (`BandReliefFrom.known`: full where it is gilt, faint on the paper), 0 to 1. */
export const knownOf = (level: number): number => Math.max(0, Math.min(1, (level / 255 - 0.25) / 0.75))

/** How gold a point is, 0 to 1: red well over blue. The one reading of gilt (the cigar's `paintGilt` reads it so). */
export const giltOf = (r: number, b: number): number => Math.max(0, Math.min(1, ((r - b) / 255 - 0.3) * 2.2))

const lumOf = (r: number, g: number, b: number): number => (r * 0.299 + g * 0.587 + b * 0.114) / 255

/** A box blur both ways, round the wrap across and held at the edges down. Twice is near a bell. */
function blur(from: Float32Array, W: number, H: number, radius: number): Float32Array {
  const r = Math.max(0, Math.round(radius))
  if (!r) return from
  const mid = new Float32Array(from.length), out = new Float32Array(from.length)
  const span = r * 2 + 1
  for (let y = 0; y < H; y++) {
    const row = y * W
    let sum = 0
    for (let x = -r; x <= r; x++) sum += from[row + ((x % W) + W) % W]!
    for (let x = 0; x < W; x++) {
      mid[row + x] = sum / span
      sum += from[row + (x + r + 1) % W]! - from[row + (((x - r) % W) + W) % W]!
    }
  }
  for (let x = 0; x < W; x++) {
    let sum = 0
    for (let y = -r; y <= r; y++) sum += mid[Math.max(0, Math.min(H - 1, y)) * W + x]!
    for (let y = 0; y < H; y++) {
      out[y * W + x] = sum / span
      sum += mid[Math.min(H - 1, y + r + 1) * W + x]! - mid[Math.max(0, y - r) * W + x]!
    }
  }
  return out
}

/** How high the seam stands at `u` of the way round (0 and 1 are the back): the over end from the wrap to `at`, eased up over `ramp` before the wrap. */
export function seamAt(u: number): number {
  const { at, ramp, lift } = BAND_SEAM
  if (u <= at) return lift
  if (u >= 1 - ramp) { const t = (u - (1 - ramp)) / ramp; return lift * t * t * (3 - 2 * t) }
  return 0
}

/**
 * How far every point of a band's picture stands off its paper, 0 to 1 and a
 * little over where the seam lies under gilt. `rgba` is the picture, `W` once
 * round and `H` head to foot; `known`, where its painter has one, is the
 * painter's own mask of what is gilt, the same size.
 */
export function bandHeights(rgba: Uint8ClampedArray | Uint8Array, W: number, H: number, recipe: BandReliefRecipe, known?: Uint8ClampedArray | Uint8Array): Float32Array {
  const count = W * H
  const lum = new Float32Array(count), high = new Float32Array(count)
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    lum[i] = lumOf(rgba[p]!, rgba[p + 1]!, rgba[p + 2]!)
    // What its painter says is gilt is gilt, however pale it was printed.
    high[i] = Math.max(giltOf(rgba[p]!, rgba[p + 2]!), known ? knownOf(known[p]!) : 0) * recipe.gilt
  }
  if (recipe.fine > 0) {
    const reach = Math.max(1, recipe.reach * H)
    const around = blur(blur(lum, W, H, reach), W, H, reach)
    for (let i = 0; i < count; i++) high[i] = Math.max(high[i]!, Math.min(1, Math.max(0, Math.abs(lum[i]! - around[i]!) - recipe.floor) * 3.2) * recipe.fine)
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) high[y * W + x]! += seamAt((x + 0.5) / W)
  const soft = recipe.soft * H / TUNED_TALL
  return soft >= 0.5 ? blur(blur(high, W, H, soft), W, H, soft) : high
}

/**
 * Heights as a normal map (red across, green up the picture as glTF has it, blue out),
 * as steep whatever the size it is painted at. Flat is (128, 128, 255).
 */
export function bandNormals(heights: Float32Array, W: number, H: number, depth: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4)
  const steep = depth * H / TUNED_TALL
  for (let y = 0; y < H; y++) {
    const up = Math.max(0, y - 1) * W, down = Math.min(H - 1, y + 1) * W, row = y * W
    for (let x = 0; x < W; x++) {
      const dx = (heights[row + (x + 1) % W]! - heights[row + (x + W - 1) % W]!) * steep
      const dy = (heights[down + x]! - heights[up + x]!) * steep
      const length = Math.hypot(dx, dy, 1)
      const p = (row + x) * 4
      out[p] = 128 - (dx / length) * 127
      out[p + 1] = 128 + (dy / length) * 127
      out[p + 2] = 128 + (1 / length) * 127
      out[p + 3] = 255
    }
  }
  return out
}

/** Which road a band's material is lit by: the one that takes roughness and metal, or the plain one. */
export type BandFoilRoad = 'full' | 'plain'

/**
 * Where a band is foil, point for point of the picture handed: on the full
 * road green is roughness and blue is metal, on the plain road every channel
 * is how much of the lamps it gives back.
 */
export function bandFoil(rgba: Uint8ClampedArray | Uint8Array, W: number, H: number, recipe: BandReliefRecipe, road: BandFoilRoad, known?: Uint8ClampedArray | Uint8Array): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4)
  const { rough, metal, paper } = BAND_FOIL
  for (let p = 0; p < data.length; p += 4) {
    const gold = Math.max(giltOf(rgba[p]!, rgba[p + 2]!), known ? knownOf(known[p]!) : 0) * recipe.foil
    if (road === 'full') {
      data[p] = 255
      data[p + 1] = (paper + (rough - paper) * gold) * 255
      data[p + 2] = metal * gold * 255
    } else {
      data[p] = data[p + 1] = data[p + 2] = gold * 255
    }
    data[p + 3] = 255
  }
  return data
}

/** The seam drawn on the picture itself: the cut end's dark line, the shade it throws on the end under it, and the light its edge takes. */
export function paintBandSeam(ctx: Ctx2D, W: number, H: number): void {
  const { at, line, shade } = BAND_SEAM
  const x = at * W, k = H / TUNED_TALL
  ctx.save()
  const fall = ctx.createLinearGradient(x, 0, x + 9 * k, 0)
  fall.addColorStop(0, withAlpha(MAP_DATA.none, shade))
  fall.addColorStop(1, withAlpha(MAP_DATA.none, 0))
  ctx.fillStyle = fall
  ctx.fillRect(x, 0, 9 * k, H)
  ctx.fillStyle = withAlpha(MAP_DATA.none, line)
  ctx.fillRect(x - 0.6 * k, 0, Math.max(1, 1.4 * k), H)
  ctx.fillStyle = withAlpha(MAP_DATA.full, line * 0.5)
  ctx.fillRect(x - 2.4 * k, 0, Math.max(1, 1.4 * k), H)
  ctx.restore()
}

/** The picture a band's maps are worked out from, and how it is read at another size. */
export interface BandReliefFrom {
  readonly canvas: CanvasImageSource
  /** Its painter's own mask of what is gilt, where it has one (the maker's band): full where it is, faint on the paper. */
  readonly known?: CanvasImageSource | null
}

/** How large a band's maps are beside its print `W` by `H`, small or fine: its relief, and its foil. */
export function bandMapSizes(W: number, H: number, size: keyof typeof BAND_MAPS): { readonly normal: readonly [number, number]; readonly foil: readonly [number, number] } {
  const by = BAND_MAPS[size]
  const of = (n: number): readonly [number, number] => [Math.max(2, Math.round(W / n)), Math.max(2, Math.round(H / n))]
  return { normal: of(by.normal), foil: of(by.foil) }
}

/**
 * A band's relief, from its painted picture: its normal map into `normal`
 * and its foil into `foil`, each at the size of the canvas it is handed (the
 * picture is read at that size, so a smaller map is of a softer picture and
 * as steep). A stage a step.
 */
export function* spreadBandRelief(from: BandReliefFrom, recipe: BandReliefRecipe, normal: Ctx2D, foil: Ctx2D | null, road: BandFoilRoad): Spread {
  const read = (to: Ctx2D, of: CanvasImageSource = from.canvas): { data: Uint8ClampedArray; w: number; h: number } => {
    const { width: w, height: h } = to.canvas
    to.imageSmoothingEnabled = true
    to.imageSmoothingQuality = 'high'
    to.drawImage(of, 0, 0, w, h)
    return { data: to.getImageData(0, 0, w, h).data, w, h }
  }
  const mask = from.known ? read(normal, from.known).data : undefined
  const print = read(normal)
  yield
  const heights = bandHeights(print.data, print.w, print.h, recipe, mask)
  yield
  const laid = normal.createImageData(print.w, print.h)
  laid.data.set(bandNormals(heights, print.w, print.h, recipe.depth))
  normal.putImageData(laid, 0, 0)
  if (!foil) return
  yield
  const gilt = from.known ? read(foil, from.known).data : undefined
  const small = read(foil)
  const out = foil.createImageData(small.w, small.h)
  out.data.set(bandFoil(small.data, small.w, small.h, recipe, road, gilt))
  foil.putImageData(out, 0, 0)
}
