// revolucionstyle.com/decor/kit/parts/drawn/table.ts
//
// THE SHEET AS NUMBERS: how high each point stands, what it is made of and
// how it faces. Things are laid on it; the window (window.ts) lights the
// whole of it at once, so nothing is pasted and every shadow is real.
//
// A THING is `{ box, at }` in its own millimetres: `box` is where it may
// be, `at(u, v, out, mm)` says whether it is at one point and, where it is,
// fills `out` with its height, colour, roughness, metal, clearness and glow.
// A thing knows nothing of the sheet, of pixels or of light.
//
// LAYING IS WORK THAT CAN BE PUT DOWN. `laid` is the laying as a `Spread`
// (kit/spread.ts): it stops after every row, so a picture is laid a few
// milliseconds a frame where somebody is looking. `lay` is the same work
// done whole.
//
// Pure: no page, no picture, no clock. Lengths in millimetres.

import { clamp, noise, type Rgb } from './chance.js'
import { whole, type Spread } from '../../spread.js'

/** How many points of a thing are asked for in one step of laying it. */
export const LAID_STEP = 8

/** What a thing says of one point of itself. A thing writes what it knows;
 *  the table sets every field to its plain value before asking. */
export interface ThingPoint {
  /** How high it stands here, millimetres. */
  h: number
  /** Its colour, as light. */
  r: number
  g: number
  b: number
  /** 0 a mirror .. 1 chalk. */
  rough: number
  /** How strongly it shines back at all. */
  shine: number
  /** 0 not a metal .. 1 a metal. */
  metal: number
  /** Light of its own: an ember, light let through. */
  er: number
  eg: number
  eb: number
  /** How much light reaches into it: 1 open, less in a crease or a pore. */
  keep: number
  /** True where it says which way it faces (`nx`, `ny`); otherwise the
   *  table works its facing out from its heights. */
  given: boolean
  nx: number
  ny: number
  /** A small lean laid over the facing the table works out. */
  sx: number
  sy: number
  /** How much of the sheet under it shows through: 1 none. */
  mix: number
  /** A clear coat over it: lacquer, enamel. */
  clear: number
  /** How charred it is here, where a thing chars (split wood). */
  char: number
}

/** A thing that can be laid on the sheet. */
export interface Thing {
  /** Where it may be, in its own millimetres: left, top, right, bottom. */
  box: [u0: number, v0: number, u1: number, v1: number]
  /** Whether it is at (u, v), `mm` being one pixel's width in its
   *  millimetres. Where it is, `out` says what is there. */
  at(u: number, v: number, out: ThingPoint, mm: number): boolean
  /** It lies on whatever is already there, not on the bare sheet. */
  over?: boolean
}

/** How a thing is laid: turned (radians), at what size (1 is true to the
 *  table's scale) and how far above the sheet (millimetres). */
export interface Lay {
  readonly turn?: number
  readonly size?: number
  readonly on?: number
}

/** What a floor says of one point of itself (`Table.floor`). */
export interface FloorPoint {
  r: number
  g: number
  b: number
  rough: number
  shine: number
  nx: number
  ny: number
  keep: number
  h: number
}

/** The sheet's own colour as light, where nobody says another. */
export const SHEET: Rgb = [0.8, 0.752, 0.668]

export interface PaperOptions {
  /** The sheet's colour, as light. */
  readonly colour?: Rgb
  readonly seed?: number
  /** How much of its felt and fibre shows: 0 a flat sheet. */
  readonly deep?: number
}

const point = (): ThingPoint => ({
  h: 0, r: 0, g: 0, b: 0, rough: 0.6, shine: 1, metal: 0, er: 0, eg: 0, eb: 0, keep: 1,
  given: false, nx: 0, ny: 0, sx: 0, sy: 0, mix: 1, clear: 0, char: 0,
})

/** Every field of a point as it stands before a thing is asked. */
export const plainPoint = (o: ThingPoint): ThingPoint => {
  o.h = 0
  o.rough = 0.6
  o.shine = 1
  o.metal = 0
  o.er = o.eg = o.eb = 0
  o.keep = 1
  o.given = false
  o.sx = o.sy = 0
  o.mix = 1
  o.clear = 0
  o.char = 0
  return o
}

/** A point of its own for whoever asks a thing outside a table. */
export const newPoint = point

export class Table {
  readonly W: number
  readonly H: number
  /** Pixels to the millimetre. */
  readonly S: number
  readonly N: number
  /** The tallest thing on it, millimetres. */
  tall = 0.2
  /** x: height in pixels; y, z: which way it faces; w: how much light reaches in. */
  readonly shape: Float32Array
  /** rgb: colour as light; a: roughness. */
  readonly stuff: Float32Array
  /** rgb: light of its own. */
  readonly glow: Float32Array
  /** x: shine; y: metal; z: clear coat; w: shade thrown from outside the picture. */
  readonly more: Float32Array
  /** How much of each point a thing covers: 0 the bare sheet .. 1 all of it. */
  readonly cover: Float32Array
  /** The bare sheet's colour, as light. */
  sheet: Rgb = SHEET
  /** The things are to be cut from the sheet (window.ts): a thing that lets
   *  the sheet show through keeps its own colour and says how much it
   *  covers, and whatever sheet it is shown on shows through it. Otherwise
   *  it is blended with the sheet it lies on, here. */
  readonly cut: boolean

  /** `S` pixels to the millimetre. */
  constructor(W: number, H: number, S: number, cut = true) {
    const N = W * H
    this.W = W
    this.H = H
    this.S = S
    this.N = N
    this.shape = new Float32Array(N * 4)
    this.stuff = new Float32Array(N * 4)
    this.glow = new Float32Array(N * 4)
    this.more = new Float32Array(N * 4)
    this.cover = new Float32Array(N)
    this.cut = cut
  }

  /** The sheet: heavy laid paper, quiet enough to read on. `D` device pixels
   *  to a CSS pixel, so it stays the same sheet at any nearness. */
  paper(D = 2, options: PaperOptions = {}): this {
    whole(this.papered(D, options))
    return this
  }

  /** The same sheet as work that stops every few rows. */
  *papered(D = 2, { colour = SHEET, seed = 5, deep = 1 }: PaperOptions = {}): Spread<void> {
    const { W, H, shape, stuff, more } = this
    this.sheet = colour
    for (let y = 0; y < H; y++) {
      if (deep || y % 8 === 7) yield
      for (let x = 0; x < W; x++) {
        const p4 = (y * W + x) * 4
        shape[p4] = 0
        shape[p4 + 3] = 1
        stuff[p4 + 3] = 0.85
        more[p4] = 0.4
        if (!deep) {
          stuff[p4] = colour[0]
          stuff[p4 + 1] = colour[1]
          stuff[p4 + 2] = colour[2]
          shape[p4 + 1] = shape[p4 + 2] = 0
          continue
        }
        const X = x / D
        const Y = y / D
        const cloud = noise(X / 70, Y / 60, seed) * 0.6 + noise(X / 23, Y / 26, seed + 1) * 0.4
        const felt = noise(X / 4.6, Y / 3.4, seed + 2)
        const fibre = noise(X / 1.3, Y / 1.1, seed + 3)
        const k = 1 + deep * (0.007 * cloud + 0.006 * felt + 0.006 * fibre)
        stuff[p4] = colour[0] * k
        stuff[p4 + 1] = colour[1] * k
        stuff[p4 + 2] = colour[2] * (k - 0.004 * cloud)
        shape[p4 + 1] = deep * (0.01 * felt + 0.01 * fibre)
        shape[p4 + 2] = deep * (0.01 * noise(X / 4.6 + 9, Y / 3.4, seed + 4) + 0.01 * noise(X / 1.3, Y / 1.1 + 9, seed + 5))
      }
    }
  }

  /** Any other ground, from `fn(x, y, out, mm)` in millimetres. */
  floor(fn: (x: number, y: number, out: FloorPoint, mm: number) => void): this {
    const { W, H, S, shape, stuff, more } = this
    const o: FloorPoint = { r: 0, g: 0, b: 0, rough: 0.8, shine: 0.5, nx: 0, ny: 0, keep: 1, h: 0 }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const p = (y * W + x) * 4
        o.rough = 0.8
        o.shine = 0.5
        o.nx = o.ny = 0
        o.keep = 1
        o.h = 0
        fn((x + 0.5) / S, (y + 0.5) / S, o, 1 / S)
        stuff[p] = o.r
        stuff[p + 1] = o.g
        stuff[p + 2] = o.b
        stuff[p + 3] = o.rough
        more[p] = o.shine
        shape[p] = o.h * S
        shape[p + 1] = o.nx
        shape[p + 2] = o.ny
        shape[p + 3] = o.keep
        if (o.h > this.tall) this.tall = o.h
      }
    return this
  }

  /** Shade thrown by what is out of the picture (window bars, leaves,
   *  slats): `fn(x, y)` in millimetres, 0 clear .. 1 shut. */
  shade(fn: (x: number, y: number) => number): this {
    whole(this.shaded(fn))
    return this
  }

  /** The same shade as work that stops every few rows. */
  *shaded(fn: (x: number, y: number) => number): Spread<void> {
    const { W, H, S, more, shape } = this
    for (let y = 0; y < H; y++) {
      yield
      for (let x = 0; x < W; x++) {
        const p = (y * W + x) * 4
        const h = shape[p] / S
        more[p + 3] = fn((x + 0.5) / S + h * 0.85, (y + 0.5) / S + h * 0.67)
      }
    }
  }

  /**
   * Press a shape into the sheet without ink: what has not been told, or
   * has burned away. `depth(x, y)` in pixels gives how far in, 0..1. The
   * sheet keeps its own colour; only the light finds it.
   */
  press(x0: number, y0: number, x1: number, y1: number, depth: (x: number, y: number) => number, how = 1): this {
    const { W, H, shape } = this
    for (let y = Math.max(1, y0 | 0); y < Math.min(H - 1, y1); y++)
      for (let x = Math.max(1, x0 | 0); x < Math.min(W - 1, x1); x++) {
        const gx = depth(x + 1, y) - depth(x - 1, y)
        const gy = depth(x, y + 1) - depth(x, y - 1)
        const d = depth(x, y)
        if (!d && !gx && !gy) continue
        const p = (y * W + x) * 4
        shape[p + 1] = clamp(shape[p + 1] + gx * how, -0.8, 0.8)
        shape[p + 2] = clamp(shape[p + 2] + gy * how, -0.8, 0.8)
        shape[p + 3] *= 1 - 0.05 * d
      }
    return this
  }

  /** Lay a thing with its own middle at (x, y) table pixels. */
  lay(thing: Thing, x: number, y: number, lie: Lay = {}): this {
    whole(this.laid(thing, x, y, lie))
    return this
  }

  /** The same laying as work that stops after every row. */
  *laid(thing: Thing, x: number, y: number, { turn = 0, size = 1, on = 0 }: Lay = {}): Spread<void> {
    const { W, H, S, shape, stuff, glow, more, cover } = this
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    const k = S * size
    const [u0, v0, u1, v1] = thing.box
    let ax = 1e9
    let ay = 1e9
    let bx = -1e9
    let by = -1e9
    for (const [u, v] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]]) {
      const X = x + (u * c - v * s) * k
      const Y = y + (u * s + v * c) * k
      ax = Math.min(ax, X)
      bx = Math.max(bx, X)
      ay = Math.min(ay, Y)
      by = Math.max(by, Y)
    }
    ax = Math.max(0, Math.floor(ax) - 1)
    ay = Math.max(0, Math.floor(ay) - 1)
    bx = Math.min(W - 1, Math.ceil(bx) + 1)
    by = Math.min(H - 1, Math.ceil(by) + 1)
    if (bx < ax || by < ay) return
    const w = bx - ax + 1
    const h = by - ay + 1
    const high = new Float32Array(w * h).fill(NaN)
    const facing = new Uint8Array(w * h)
    const o = point()
    const mm = 1 / k
    let asked = 0
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const dx = (ax + i + 0.5 - x) * mm
        const dy = (ay + j + 0.5 - y) * mm
        const u = dx * c + dy * s
        const v = -dx * s + dy * c
        if (u < u0 || u > u1 || v < v0 || v > v1) continue
        // a thing may be costly to ask: a step is a few dozen points of it, never a whole row
        if (++asked % LAID_STEP === 0) yield
        plainPoint(o)
        if (!thing.at(u, v, o, mm)) continue
        const q = j * w + i
        const p = (ay + j) * W + ax + i
        const p4 = p * 4
        const m = o.mix
        const base = thing.over ? shape[p4] / S : on
        high[q] = (o.h * size + base) * S
        // what is under it shows through by what it does not cover; cut from
        // the sheet, only what was laid before it is under it
        const under = (this.cut ? cover[p] : 1) * (1 - m)
        const all = under + m
        if (all > 0) {
          stuff[p4] = (stuff[p4] * under + o.r * m) / all
          stuff[p4 + 1] = (stuff[p4 + 1] * under + o.g * m) / all
          stuff[p4 + 2] = (stuff[p4 + 2] * under + o.b * m) / all
          stuff[p4 + 3] = (stuff[p4 + 3] * under + o.rough * m) / all
          more[p4] = (more[p4] * under + o.shine * m) / all
        }
        glow[p4] = o.er
        glow[p4 + 1] = o.eg
        glow[p4 + 2] = o.eb
        more[p4 + 1] = o.metal * m
        more[p4 + 2] = o.clear
        shape[p4 + 3] = o.keep
        cover[p] = cover[p] * (1 - m) + m
        if (o.given) {
          facing[q] = 1
          shape[p4 + 1] = o.nx * c - o.ny * s
          shape[p4 + 2] = o.nx * s + o.ny * c
        } else {
          shape[p4 + 1] = o.sx * c - o.sy * s
          shape[p4 + 2] = o.sx * s + o.sy * c
        }
        if (high[q] > this.tall * S) this.tall = high[q] / S
      }
      yield
    }
    // which way it faces, from its own heights only: never across its edge
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const q = j * w + i
        const z = high[q]
        if (z !== z) continue
        const p4 = ((ay + j) * W + ax + i) * 4
        shape[p4] = z
        if (facing[q]) continue
        const l = i > 0 ? high[q - 1] : NaN
        const r = i < w - 1 ? high[q + 1] : NaN
        const t = j > 0 ? high[q - w] : NaN
        const b = j < h - 1 ? high[q + w] : NaN
        const gx = (r === r ? (l === l ? (r - l) / 2 : r - z) : l === l ? z - l : 0) + shape[p4 + 1]
        const gy = (b === b ? (t === t ? (b - t) / 2 : b - z) : t === t ? z - t : 0) + shape[p4 + 2]
        const f = 1 / Math.sqrt(gx * gx + gy * gy + 1)
        shape[p4 + 1] = -gx * f
        shape[p4 + 2] = -gy * f
      }
  }

  /** Light a thing lets through, laid on the sheet beside it (rum, honey):
   *  `fn(u, v)` in millimetres from (x, y) answers what it adds, or null. */
  cast(x: number, y: number, half: number, fn: (u: number, v: number) => Rgb | null): this {
    whole(this.casted(x, y, half, fn))
    return this
  }

  /** The same light as work that stops every few points. */
  *casted(x: number, y: number, half: number, fn: (u: number, v: number) => Rgb | null): Spread<void> {
    const { W, H, S, glow, stuff } = this
    let asked = 0
    for (let j = Math.max(0, Math.floor(y - half * S)); j < Math.min(H, y + half * S); j++)
      for (let i = Math.max(0, Math.floor(x - half * S)); i < Math.min(W, x + half * S); i++) {
        if (++asked % LAID_STEP === 0) yield
        const g = fn((i + 0.5 - x) / S, (j + 0.5 - y) / S)
        if (!g) continue
        const p = (j * W + i) * 4
        glow[p] += g[0] * stuff[p]
        glow[p + 1] += g[1] * stuff[p + 1]
        glow[p + 2] += g[2] * stuff[p + 2]
      }
  }
}
