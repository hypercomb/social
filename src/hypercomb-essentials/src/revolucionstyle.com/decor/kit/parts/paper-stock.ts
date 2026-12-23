// revolucionstyle.com/decor/kit/parts/paper-stock.ts
//
// PAPER, PAINTED ON A CANVAS.
//
// A 3D card, a slip, a tag, a print, a stacked sheet and the sheet that is
// written on are all paper painted for a flat piece (parts/flat-quad.ts).
// What is on each is its own; the paper under it is this one painter, so
// every one of them is cut from the same stock: the look's paper tints
// (`MATERIAL_TINT.paper`), the kit's one paper picture for its fibre
// (look/materials.ts, `paintMaterialMaps('paper')`), and the look's light,
// which comes from the upper left.
//
// The painter lays, in this order, as much as it is asked for:
//
//   the stock      its tint, or a fall already shaped for it (`paperFall`)
//   the fibre      the kit's paper picture, laid straight (`across`) or
//                  turned and crossed as the sheet lays it (`lays`)
//   the edge       the paper deepening toward its edge (`worn`)
//   loose strands  a few flecks, for a stock with no picture (`flecks`)
//   the light      falling away from the key's corner (`lit`)
//
// It cuts nothing: a torn edge, a deckle, a cut corner or a punched hole is
// the caller's own outline, clipped before the paper is laid.
//
// With no canvas to be had (a page with none) the fibre is left out and the
// stock is still its tint.

import type { Ctx2D } from '../canvas-texture.js'
import { blankCanvas } from '../canvas-texture.js'
import { seeded } from '../lathe.js'
import { MATERIAL_TINT, mix, rgba, type Hex, type Look } from '../../look/journal-look.js'
import type { MaterialMaps } from '../../look/materials.js'

const PAPER = MATERIAL_TINT.paper

// ── the fall ──────────────────────────────────────────────────────────

/** How a stock deepens away from the light. */
export interface PaperFallOptions {
  /** How far toward its fibre the paper has fallen, from 0 (the sheet) to 1
   *  (the fibre tint). Default 0.6. */
  readonly deep?: number
  /** Where along the gradient it has fallen that far, from 0 to 1. Default
   *  1: the far end. */
  readonly at?: number
  /** What the paper is at the very end, when `at` stops short of it: its
   *  fibre, or its worn edge. Default: the fibre. */
  readonly rim?: 'fibre' | 'edge'
}

/** The colour stops of a fall: the sheet where the light is, deeper away
 *  from it. Never darker than the paper's own edge tint. */
export function paperFallStops(options: PaperFallOptions = {}): readonly (readonly [number, Hex])[] {
  const { deep = 0.6, at = 1, rim = 'fibre' } = options
  const fallen = mix(PAPER.sheet, PAPER.fibre, deep)
  return at < 1 ? [[0, PAPER.sheet], [at, fallen], [1, PAPER[rim]]] : [[0, PAPER.sheet], [1, fallen]]
}

/**
 * Lay a fall on a gradient the caller has shaped: down a slip, or out from
 * the lit side of a round face. The shape is the surface's; the stops are
 * the paper's. Answers the gradient, to hand to the painter as its `tint`.
 */
export function paperFall<G extends Pick<CanvasGradient, 'addColorStop'>>(gradient: G, options: PaperFallOptions = {}): G {
  for (const [at, colour] of paperFallStops(options)) gradient.addColorStop(at, colour)
  return gradient
}

// ── the fibre ─────────────────────────────────────────────────────────

/**
 * One lay of the fibre. The kit's paper picture is turned off the square by
 * a step of whole pictures (`step`: so many across, so many down, which
 * keeps it tiling) and shrunk so that `tiles` such steps cross the surface;
 * it shows through what is under it by its `weight`.
 */
export interface FibreLay {
  readonly step: readonly [number, number]
  readonly tiles: number
  readonly weight: number
}

/**
 * The two lays a sheet's fibre is crossed in: the strands run four ways at
 * once, none straight across or down, the second lay showing through the
 * first. `first` and `second` are how many steps of each cross the surface:
 * more on a large sheet, fewer on a small face, so a strand is as wide on
 * one as on the other. The default is the sheet that is written on.
 */
export const fibreLays = (first = 2.2, second = 1.6): readonly FibreLay[] => [
  { step: [2, 1], tiles: first, weight: 1 },
  { step: [3, -1], tiles: second, weight: 0.45 },
]

/** The kit's paper picture on a canvas, laid once for the maps it shows. */
const TILES = new WeakMap<MaterialMaps, HTMLCanvasElement | null>()

/** The kit's paper picture as a tile to lay; null where none can be made. */
export function paperTile(maps: MaterialMaps | null | undefined): HTMLCanvasElement | null {
  if (!maps) return null
  if (TILES.has(maps)) return TILES.get(maps) ?? null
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
  TILES.set(maps, tile)
  return tile
}

// ── the painter ───────────────────────────────────────────────────────

export interface PaperStockOptions {
  /** The stock: one of the paper's tints, or a fall laid for it
   *  (`paperFall`). Default: the sheet. */
  readonly tint?: string | CanvasGradient
  /** The kit's paper picture, as numbers. With none, no fibre is laid from it. */
  readonly maps?: MaterialMaps | null
  /** Lay the fibre straight, one picture every `across` px. */
  readonly across?: number
  /** Lay the fibre turned and crossed (`fibreLays`). Wins over `across`. */
  readonly lays?: readonly FibreLay[]
  /** Which sheet this is: each starts its crossed fibre a little elsewhere
   *  on the picture, and draws its own loose strands. Default 0. */
  readonly seed?: number
  /** How strongly the fibre shows, over each lay's own weight. Default: 1 on
   *  the sheet's own tint, 0.35 on any other stock, whose own colour is the
   *  point. */
  readonly weight?: number
  /** The paper deepening toward its edge tint at its edge: how strongly,
   *  from 0 to 1. Default 0: none. */
  readonly worn?: number
  /** A few loose strands flecked over the stock. Default false. */
  readonly flecks?: boolean
  /** The look whose shadow falls away from the key's corner, by a few
   *  hundredths and no more, so words keep the sheet's floor. Default: none. */
  readonly lit?: Pick<Look, 'shadow'> | null
}

/** How many bands the light falls away in, and how much shadow each adds. */
const FALL = Object.freeze({ bands: 8, from: 0.85, step: 0.15, alpha: 0.005 })

/** Lay the kit's picture straight over the stock. */
function layStraight(ctx: Ctx2D, W: number, H: number, tile: HTMLCanvasElement, across: number, weight: number): void {
  ctx.globalAlpha = weight
  for (let y = 0; y < H; y += across) for (let x = 0; x < W; x += across) ctx.drawImage(tile, x, y, across, across)
  ctx.globalAlpha = 1
}

/** Lay the kit's picture turned and crossed, as the sheet lays it. */
function layCrossed(ctx: Ctx2D, W: number, H: number, tile: HTMLCanvasElement, lays: readonly FibreLay[], seed: number, weight: number): void {
  if (typeof DOMMatrix !== 'function') return
  const S = tile.width
  const shift = [(seed * 37) % S, (seed * 71) % S] as const
  for (const lay of lays) {
    const pattern = ctx.createPattern(tile, 'repeat')
    if (!pattern?.setTransform) continue
    // The surface's pixels to the picture's; the pattern is handed the way back.
    const [a, b] = lay.step
    const k = S * lay.tiles
    pattern.setTransform(new DOMMatrix([(k * a) / W, (k * b) / W, (-k * b) / H, (k * a) / H, shift[0], shift[1]]).inverse())
    ctx.globalAlpha = lay.weight * weight
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, W, H)
  }
  ctx.globalAlpha = 1
}

/**
 * Lay paper over `W` by `H` px of `ctx`, from its origin. Whatever outline
 * the caller has clipped holds; the brush is handed back as it was given.
 */
export function paintPaperStock(ctx: Ctx2D, W: number, H: number, options: PaperStockOptions = {}): void {
  const { tint = PAPER.sheet, maps = null, across = 0, lays, seed = 0, worn = 0, flecks = false, lit = null } = options
  ctx.save()
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, W, H)

  const crossed = lays !== undefined && lays.length > 0
  const tile = crossed || across > 1 ? paperTile(maps) : null
  if (tile) {
    const weight = options.weight ?? (tint === PAPER.sheet ? 1 : 0.35)
    try {
      if (crossed) layCrossed(ctx, W, H, tile, lays, seed, weight)
      else layStraight(ctx, W, H, tile, across, weight)
    } catch {
      ctx.globalAlpha = 1
    }
  }

  if (worn > 0) {
    const edge = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75)
    edge.addColorStop(0, rgba(PAPER.fibre, 0))
    edge.addColorStop(1, rgba(PAPER.edge, worn))
    ctx.fillStyle = edge
    ctx.fillRect(0, 0, W, H)
  }

  if (flecks) {
    const random = seeded(seed)
    ctx.fillStyle = rgba(PAPER.edge, 0.16)
    const count = Math.round((W * H) / 900)
    for (let i = 0; i < count; i++) {
      const x = random() * W, y = random() * H
      ctx.fillRect(x, y, 1 + random() * 2.4, 0.6 + random() * 0.6)
    }
  }

  if (lit) {
    ctx.fillStyle = lit.shadow
    for (let band = 0; band < FALL.bands; band++) {
      const s = FALL.from + band * FALL.step
      ctx.globalAlpha = FALL.alpha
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
