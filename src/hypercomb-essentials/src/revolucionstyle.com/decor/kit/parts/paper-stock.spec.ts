// revolucionstyle.com/decor/kit/parts/paper-stock.spec.ts
//
// The one paper stock painter: that it lays what each private painter laid.
//
// Paper was painted for a flat piece in seven places
// (documentation/journal-traits-and-units.md, 2.2 and 2.12). Each is written
// out below as its file held it at commit ef701554f and run on a brush that
// keeps everything it is asked to do; the one painter, asked for the same
// stock, is run on another, and the two brushes are held to the same strokes
// in the same order. The same pairs are painted on real canvases and compared
// pixel for pixel on the sheet under .tmp/W3-R02/.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ctx2D } from '../canvas-texture.js'
import { seeded } from '../lathe.js'
import { LOOK, MATERIAL_TINT, mix, rgba, soften, type Hex, type Look } from '../../look/journal-look.js'
import type { MaterialMaps } from '../../look/materials.js'
import { fibreLays, paintPaperStock, paperFall, paperFallStops, paperTile, type FibreLay } from './paper-stock.js'

const PAPER = MATERIAL_TINT.paper

// ── a brush that keeps what it is asked ───────────────────────────────

interface Kept {
  readonly log: string[]
  readonly ctx: Ctx2D
}

const said = (value: unknown): string => {
  if (typeof value === 'number') return String(Math.round(value * 1e6) / 1e6)
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && 'said' in value) return String((value as { said: unknown }).said)
  if (value && typeof value === 'object' && 'tagName' in value) return 'canvas'
  return JSON.stringify(value)
}

/** A brush whose every stroke and every setting is written down in order. */
function brush(options: { readonly patterns?: boolean } = {}): Kept {
  const log: string[] = []
  let made = 0
  const gradient = (kind: string, args: unknown[]) => {
    const name = `${kind}#${++made}(${args.map(said).join(',')})`
    return { said: name, addColorStop: (at: number, colour: string) => { log.push(`${kind}#${made}.stop ${said(at)} ${colour}`) } }
  }
  const target: Record<string, unknown> = {
    createRadialGradient: (...args: unknown[]) => gradient('radial', args),
    createLinearGradient: (...args: unknown[]) => gradient('linear', args),
    createPattern: (image: unknown, repeat: string) => {
      if (options.patterns === false) return null
      const id = ++made
      log.push(`createPattern(${said(image)},${repeat})`)
      return { said: `pattern#${id}`, setTransform: (matrix: unknown) => { log.push(`pattern.setTransform ${said(matrix)}`) } }
    },
    createImageData: (w: number, h: number) => ({ said: `image(${w},${h})`, data: new Uint8ClampedArray(w * h * 4) }),
  }
  const ctx = new Proxy(target, {
    get(held, name: string) {
      if (name in held) return held[name]
      return (...args: unknown[]) => { log.push(`${name}(${args.map(said).join(',')})`) }
    },
    set(_held, name: string, value) {
      log.push(`${name}=${said(value)}`)
      return true
    },
  }) as unknown as Ctx2D
  return { log, ctx }
}

/** A matrix that keeps the numbers it was made from. */
class Matrix {
  readonly said: string
  constructor(readonly init: readonly number[], inverted = false) {
    this.said = `${inverted ? 'inverse' : 'matrix'}[${init.map(said).join(',')}]`
  }
  inverse(): Matrix { return new Matrix(this.init, true) }
}

const MAPS: MaterialMaps = { size: 8, albedo: Uint8Array.from({ length: 8 * 8 * 4 }, (_, i) => (i * 37) % 256), relief: new Float32Array(64) }

/** What a page's canvas answers when it is asked for its brush. */
let tiles: Kept[] = []

beforeEach(() => {
  tiles = []
  vi.stubGlobal('DOMMatrix', Matrix)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => {
    const made = brush()
    tiles.push(made)
    return made.ctx
  }) as never)
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

/** Fresh maps: the painter keeps one tile for each. */
const maps = (): MaterialMaps => ({ ...MAPS, albedo: Uint8Array.from(MAPS.albedo) })

/** A brush's strokes, without the saving and handing back the one painter adds. */
const strokes = (log: readonly string[]): string[] => log.filter(line => line !== 'save()' && line !== 'restore()')

// ── the copies ────────────────────────────────────────────────────────

/** stamp/stamp-paint.ts 232-259 `paintStock`, its tile handed in. */
function stampStock(ctx: Ctx2D, W: number, H: number, stock: string, laid: HTMLCanvasElement | null, tile: number, look: Look, lit = true): void {
  ctx.save()
  ctx.fillStyle = stock
  ctx.fillRect(0, 0, W, H)
  if (laid && tile > 1) {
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

/** moment/moment-cards.ts 422-440 `paintPaper`. */
function momentPaper(ctx: Ctx2D, width: number, height: number, paper: Hex, seed: number, fibres: boolean): void {
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, width, height)
  const glow = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.3, width / 2, height / 2, Math.max(width, height) * 0.75)
  glow.addColorStop(0, rgba(MATERIAL_TINT.paper.fibre, 0))
  glow.addColorStop(1, rgba(MATERIAL_TINT.paper.edge, 0.22))
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  if (!fibres) return
  const random = seeded(seed)
  ctx.fillStyle = rgba(MATERIAL_TINT.paper.edge, 0.16)
  const count = Math.round((width * height) / 900)
  for (let i = 0; i < count; i++) {
    const x = random() * width, y = random() * height
    ctx.fillRect(x, y, 1 + random() * 2.4, 0.6 + random() * 0.6)
  }
}

/** The fibre of a stacked sheet (sheaf/sheaf-face.ts 179-182, 192-203,
 *  245-262) and of the sheet that is written on (scroll/scroll-decor.ts
 *  156-159, 222-241): the stock, then each lay of the kit's picture, turned.
 *  The scroll starts every sheet at the picture's corner (`seed` 0). */
function crossedPaper(ctx: Ctx2D, W: number, H: number, tile: HTMLCanvasElement, S: number, lays: readonly FibreLay[], seed: number): void {
  ctx.fillStyle = MATERIAL_TINT.paper.sheet
  ctx.fillRect(0, 0, W, H)
  for (const lay of lays) {
    const pattern = ctx.createPattern(tile, 'repeat')
    if (!pattern?.setTransform) continue
    const [a, b] = lay.step
    const k = S * lay.tiles
    const shift = [(seed * 37) % S, (seed * 71) % S]
    pattern.setTransform(new DOMMatrix([(k * a) / W, (k * b) / W, (-k * b) / H, (k * a) / H, shift[0]!, shift[1]!]).inverse())
    ctx.globalAlpha = lay.weight
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, W, H)
  }
  ctx.globalAlpha = 1
}
const SHEAF_LAYS = [{ step: [2, 1], tiles: 1.2, weight: 1 }, { step: [3, -1], tiles: 0.9, weight: 0.45 }] as const
const SCROLL_LAYS = [{ step: [2, 1], tiles: 2.2, weight: 1 }, { step: [3, -1], tiles: 1.6, weight: 0.45 }] as const

// ── the fall ──────────────────────────────────────────────────────────

describe('paper falling away from the light', () => {
  it('is the sheet where the light is and deeper away from it, never past its own edge tint', () => {
    expect(paperFallStops()).toEqual([[0, PAPER.sheet], [1, mix(PAPER.sheet, PAPER.fibre, 0.6)]])
    expect(paperFallStops({ deep: 0 })).toEqual([[0, PAPER.sheet], [1, PAPER.sheet]])
    expect(paperFallStops({ deep: 1 })).toEqual([[0, PAPER.sheet], [1, PAPER.fibre]])
  })

  it('is the humidor\'s cigar band (humidor-paint.ts 190-192)', () => {
    expect(paperFallStops({ deep: 1 })).toEqual([[0, PAPER.sheet], [1, PAPER.fibre]])
  })

  it('is the humidor\'s tag (humidor-paint.ts 256-258)', () => {
    expect(paperFallStops({ deep: 0.6 })).toEqual([[0, PAPER.sheet], [1, mix(PAPER.sheet, PAPER.fibre, 0.6)]])
  })

  it('is the hygrometer\'s dial (humidor-paint.ts 138-141)', () => {
    expect(paperFallStops({ deep: 0.5, at: 0.8, rim: 'edge' })).toEqual([[0, PAPER.sheet], [0.8, mix(PAPER.sheet, PAPER.fibre, 0.5)], [1, PAPER.edge]])
  })

  it('is the cartouche on a maker\'s band (brand-band.ts 234-237)', () => {
    expect(paperFallStops({ deep: 0.45, at: 0.6 })).toEqual([[0, MATERIAL_TINT.paper.sheet], [0.6, soften(MATERIAL_TINT.paper.fibre, 0.55, LOOK)], [1, MATERIAL_TINT.paper.fibre]])
  })

  it('is laid on a gradient the caller shaped, and hands it back', () => {
    const { ctx, log } = brush()
    const shaped = ctx.createLinearGradient(0, 0, 0, 40)
    expect(paperFall(shaped, { deep: 1 })).toBe(shaped)
    expect(log).toEqual([`linear#1.stop 0 ${PAPER.sheet}`, `linear#1.stop 1 ${PAPER.fibre}`])
  })
})

// ── the fibre ─────────────────────────────────────────────────────────

describe('the fibre', () => {
  it('is crossed in two lays, the second showing through the first', () => {
    expect(fibreLays()).toEqual(SCROLL_LAYS)
    expect(fibreLays(1.2, 0.9)).toEqual(SHEAF_LAYS)
  })

  it('its tile is the kit\'s paper picture, laid once for the maps it shows', () => {
    const shown = maps()
    const tile = paperTile(shown)
    expect(tile).toBeInstanceOf(HTMLCanvasElement)
    expect(tile!.width).toBe(8)
    expect(tile!.height).toBe(8)
    expect(tiles).toHaveLength(1)
    expect(tiles[0]!.log).toEqual(['putImageData(image(8,8),0,0)'])
    expect(paperTile(shown)).toBe(tile)
    expect(tiles).toHaveLength(1)
    expect(paperTile(maps())).not.toBe(tile)
  })

  it('there is no tile without a picture, or where no canvas can be had', () => {
    expect(paperTile(null)).toBeNull()
    expect(paperTile(undefined)).toBeNull()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
    expect(paperTile(maps())).toBeNull()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => { throw new Error('no canvas') }) as never)
    expect(paperTile(maps())).toBeNull()
  })
})

// ── the painter against each copy ─────────────────────────────────────

describe('the painter lays what each private painter laid', () => {
  it.each([
    ['the press card, on the sheet\'s own tint, lit', MATERIAL_TINT.paper.sheet, 96, true],
    ['the reach card, on another stock, unlit', MATERIAL_TINT.paper.fibre, 36, false],
    ['a card too small for its fibre', MATERIAL_TINT.paper.sheet, 1, true],
  ] as const)('the stamp\'s stock: %s', (_name, stock, across, lit) => {
    const shown = maps()
    const copy = brush(), part = brush()
    stampStock(copy.ctx, 300, 180, stock, paperTile(shown), across, LOOK, lit)
    paintPaperStock(part.ctx, 300, 180, { tint: stock, maps: shown, across, lit: lit ? LOOK : null })
    expect(part.log).toEqual(copy.log)
    expect(part.log.filter(line => line.startsWith('drawImage')).length).toBe(across > 1 ? Math.ceil(300 / across) * Math.ceil(180 / across) : 0)
  })

  it('the stamp\'s stock with no picture to lay', () => {
    const copy = brush(), part = brush()
    stampStock(copy.ctx, 300, 180, MATERIAL_TINT.paper.sheet, null, 96, LOOK)
    paintPaperStock(part.ctx, 300, 180, { across: 96, lit: LOOK })
    expect(part.log).toEqual(copy.log)
  })

  it.each([
    ['a moment card large enough to show its strands', 768, 486, PAPER.sheet, 7, true],
    ['a family card\'s tab', 512, 69, PAPER.fibre, 3, true],
    ['a small card, plain', 384, 243, PAPER.sheet, 7, false],
  ] as const)('the moment deck\'s paper: %s', (_name, width, height, paper, seed, fibres) => {
    const copy = brush(), part = brush()
    momentPaper(copy.ctx, width, height, paper, seed, fibres)
    paintPaperStock(part.ctx, width, height, { tint: paper, worn: 0.22, flecks: fibres, seed })
    expect(strokes(part.log)).toEqual(copy.log)
    expect(part.log.filter(line => line.startsWith('fillRect')).length).toBe(2 + (fibres ? Math.round((width * height) / 900) : 0))
  })

  it.each([[1], [2], [9], [40]])('a stacked sheet\'s fibre (sheet %i)', seed => {
    const shown = maps()
    const tile = paperTile(shown)!
    const copy = brush(), part = brush()
    crossedPaper(copy.ctx, 512, 640, tile, shown.size, SHEAF_LAYS, seed)
    paintPaperStock(part.ctx, 512, 640, { maps: shown, lays: fibreLays(1.2, 0.9), seed })
    expect(strokes(part.log)).toEqual(copy.log)
  })

  it('the fibre of the sheet that is written on', () => {
    const shown = maps()
    const tile = paperTile(shown)!
    const copy = brush(), part = brush()
    crossedPaper(copy.ctx, 1024, 1448, tile, shown.size, SCROLL_LAYS, 0)
    paintPaperStock(part.ctx, 1024, 1448, { maps: shown, lays: fibreLays() })
    expect(strokes(part.log)).toEqual(copy.log)
    expect(part.log.filter(line => line.startsWith('pattern.setTransform inverse[')).length).toBe(2)
  })
})

// ── the painter itself ────────────────────────────────────────────────

describe('the painter', () => {
  it('asked for nothing, lays the sheet\'s tint and hands the brush back', () => {
    const { ctx, log } = brush()
    paintPaperStock(ctx, 64, 32)
    expect(log).toEqual(['save()', `fillStyle=${PAPER.sheet}`, 'fillRect(0,0,64,32)', 'restore()'])
  })

  it('takes a fall as its stock', () => {
    const { ctx, log } = brush()
    const fall = paperFall(ctx.createLinearGradient(0, 0, 0, 32))
    paintPaperStock(ctx, 64, 32, { tint: fall })
    expect(log.slice(-4)).toEqual(['save()', 'fillStyle=linear#1(0,0,0,32)', 'fillRect(0,0,64,32)', 'restore()'])
  })

  it('shows the fibre whole on the sheet\'s own tint and faint on any other stock', () => {
    const shown = maps()
    const sheet = brush(), other = brush(), told = brush()
    paintPaperStock(sheet.ctx, 16, 16, { maps: shown, across: 8 })
    paintPaperStock(other.ctx, 16, 16, { tint: PAPER.fibre, maps: shown, across: 8 })
    paintPaperStock(told.ctx, 16, 16, { tint: PAPER.fibre, maps: shown, across: 8, weight: 0.6 })
    expect(sheet.log).toContain('globalAlpha=1')
    expect(other.log).toContain('globalAlpha=0.35')
    expect(told.log).toContain('globalAlpha=0.6')
  })

  it('crossed lays win over a straight one, each at its own weight', () => {
    const shown = maps()
    const { ctx, log } = brush()
    paintPaperStock(ctx, 100, 100, { maps: shown, across: 50, lays: fibreLays(), weight: 0.5 })
    expect(log.some(line => line.startsWith('drawImage'))).toBe(false)
    expect(log.filter(line => line.startsWith('globalAlpha='))).toEqual(['globalAlpha=0.5', 'globalAlpha=0.225', 'globalAlpha=1'])
  })

  it('each sheet starts its fibre a little elsewhere on the picture; the same sheet, the same place', () => {
    const shown = maps()
    const lay = (seed: number): string[] => {
      const { ctx, log } = brush()
      paintPaperStock(ctx, 100, 100, { maps: shown, lays: fibreLays(), seed })
      return log.filter(line => line.startsWith('pattern.setTransform'))
    }
    expect(lay(3)).toEqual(lay(3))
    expect(lay(3)).not.toEqual(lay(4))
  })

  it('with no picture, no canvas or no way to turn a pattern, the stock is still its tint', () => {
    const bare = brush()
    paintPaperStock(bare.ctx, 64, 32, { across: 16, lays: fibreLays() })
    expect(bare.log).toEqual(['save()', `fillStyle=${PAPER.sheet}`, 'fillRect(0,0,64,32)', 'restore()'])

    const flat = brush({ patterns: false })
    paintPaperStock(flat.ctx, 64, 32, { maps: maps(), lays: fibreLays() })
    expect(strokes(flat.log)).toEqual([`fillStyle=${PAPER.sheet}`, 'fillRect(0,0,64,32)', 'globalAlpha=1'])

    vi.stubGlobal('DOMMatrix', undefined)
    const unturned = brush()
    paintPaperStock(unturned.ctx, 64, 32, { maps: maps(), lays: fibreLays() })
    expect(strokes(unturned.log)).toEqual([`fillStyle=${PAPER.sheet}`, 'fillRect(0,0,64,32)'])
  })

  it('the same sheet draws the same loose strands', () => {
    const strands = (seed: number): string[] => {
      const { ctx, log } = brush()
      paintPaperStock(ctx, 300, 300, { flecks: true, seed })
      return log
    }
    expect(strands(5)).toEqual(strands(5))
    expect(strands(5)).not.toEqual(strands(6))
    expect(strands(5).filter(line => line.startsWith('fillRect')).length).toBe(1 + 100)
  })

  it('the light falls away from the key\'s corner by a few hundredths of the shadow, no more', () => {
    const { ctx, log } = brush()
    paintPaperStock(ctx, 200, 100, { lit: { shadow: LOOK.shadow } })
    const bands = log.filter(line => line === 'fill()').length
    expect(bands).toBe(8)
    expect(log).toContain(`fillStyle=${LOOK.shadow}`)
    expect(log.filter(line => line.startsWith('globalAlpha='))).toEqual(Array.from({ length: 8 }, () => 'globalAlpha=0.005'))
    // At its deepest, where every band lies over the far corner: four hundredths.
    expect(bands * 0.005).toBeLessThanOrEqual(0.04)
    // No band reaches the key's corner.
    expect(log.some(line => line === 'moveTo(0,0)' || line === 'lineTo(0,0)')).toBe(false)
  })

  it('an evening room\'s shadow is the one that falls', () => {
    const { ctx, log } = brush()
    const evening = { shadow: mix(LOOK.shadow, LOOK.inkLoud, 0.5) }
    paintPaperStock(ctx, 200, 100, { lit: evening })
    expect(log).toContain(`fillStyle=${evening.shadow}`)
  })

  it('always hands the brush back as it was given, whatever it laid', () => {
    for (const options of [{}, { across: 8, maps: maps() }, { lays: fibreLays(), maps: maps() }, { worn: 0.3, flecks: true }, { lit: LOOK }]) {
      const { ctx, log } = brush()
      paintPaperStock(ctx, 48, 48, options)
      expect(log[0]).toBe('save()')
      expect(log.at(-1)).toBe('restore()')
      expect(log.filter(line => line === 'save()').length).toBe(1)
    }
  })
})
