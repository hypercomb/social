// revolucionstyle.com/decor/kit/parts/drawn/chance.ts
//
// THE SEEDED NUMBERS EVERYTHING HERE IS DRAWN FROM.
//
// Every picture in the drawing room is drawn from a seed: the same seed is
// the same picture, on every opening and on every device. So ALL chance
// comes from this file. Nothing in `drawn/` calls `Math.random` or reads a
// clock; a spec holds the folder to that (drawn.spec.ts).
//
//   rng(seed)                 a stream of numbers 0..1
//   hash(x, y, k)             one number 0..1 for a place and a key
//   noise(x, y, k)            smooth noise, about -1..1
//   fbm(x, y, k, octaves)     noise laid over itself, finer and fainter
//   cells(x, y, k, jitter)    the nearest scattered point, and the next
//   seedOf(name)              a seed for a name
//
// With them, the small arithmetic every drawing shares (`clamp`, `smooth`,
// `mix`) and a colour as light (`hex`: `#rrggbb` to linear red, green, blue).
//
// Pure: numbers in, numbers out.

/** Three amounts of light: red, green, blue, linear, 0..1. */
export type Rgb = readonly [number, number, number]

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)

/** 0 at `a`, 1 at `b`, eased between; `a` may be the larger. */
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/** A stream of numbers 0..1 that is the same stream for the same seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** One number 0..1 for a whole-numbered place and a key. */
export const hash = (ix: number, iy: number, k: number): number => {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(k, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

const COS = new Float64Array(256)
const SIN = new Float64Array(256)
for (let i = 0; i < 256; i++) {
  COS[i] = Math.cos((i / 256) * 6.283185307)
  SIN[i] = Math.sin((i / 256) * 6.283185307)
}

/** Gradient noise, about -1..1. */
export function noise(x: number, y: number, k: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const m = (hash(ix, iy, k) * 255.99) | 0
  const n = (hash(ix + 1, iy, k) * 255.99) | 0
  const o = (hash(ix, iy + 1, k) * 255.99) | 0
  const r = (hash(ix + 1, iy + 1, k) * 255.99) | 0
  const a = COS[m] * fx + SIN[m] * fy
  const b = COS[n] * (fx - 1) + SIN[n] * fy
  const c = COS[o] * fx + SIN[o] * (fy - 1)
  const d = COS[r] * (fx - 1) + SIN[r] * (fy - 1)
  const p = a + (b - a) * u
  const q = c + (d - c) * u
  return (p + (q - p) * v) * 1.5
}

/** Noise laid over itself `octaves` times, each finer and `gain` as strong. */
export function fbm(x: number, y: number, k: number, octaves = 4, gain = 0.5): number {
  let sum = 0
  let amp = 1
  let total = 0
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x, y, k + o * 17)
    total += amp
    amp *= gain
    const nx = x * 1.62 - y * 1.17 + 3.1
    y = x * 1.17 + y * 1.62 - 7.7
    x = nx
  }
  return sum / total
}

/** What `cells` found: how far the nearest point is (`a`), how far the next
 *  (`b`), the nearest one's own number 0..1 (`id`) and where it lies from
 *  the place asked about (`x`, `y`). */
export interface Cell {
  a: number
  b: number
  id: number
  x: number
  y: number
}

/** The one record `cells` answers in: read it before asking again. */
export const cell: Cell = { a: 0, b: 0, id: 0, x: 0, y: 0 }

/** Cells: distance to the nearest scattered point, to the second, and the
 *  nearest one's number. Answers `cell`, the same record every time. */
export function cells(x: number, y: number, k: number, jitter = 0.9): Cell {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  let a = 9
  let b = 9
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = ix + i
      const cy = iy + j
      const px = cx + 0.5 + (hash(cx, cy, k) - 0.5) * jitter
      const py = cy + 0.5 + (hash(cx, cy, k + 1) - 0.5) * jitter
      const d = Math.hypot(px - x, py - y)
      if (d < a) {
        b = a
        a = d
        cell.id = hash(cx, cy, k + 2)
        cell.x = px - x
        cell.y = py - y
      } else if (d < b) b = d
    }
  cell.a = a
  cell.b = b
  return cell
}

/** One channel of a written colour (0..255) as light (0..1). */
export const lin = (c: number): number => {
  c /= 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** Light (0..1) as one channel of a written colour (0..1). */
export const unlin = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)

const HEX_KEPT = new Map<string, Rgb>()

/** A written colour, `#rrggbb`, as light. The same colour is the same record. */
export const hex = (h: string): Rgb => {
  let made = HEX_KEPT.get(h)
  if (!made) {
    made = [lin(parseInt(h.slice(1, 3), 16)), lin(parseInt(h.slice(3, 5), 16)), lin(parseInt(h.slice(5, 7), 16))]
    HEX_KEPT.set(h, made)
  }
  return made
}

/** A seed for a name: the same name, the same seed. */
export const seedOf = (name: string): number => {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619)
  return h >>> 0
}
