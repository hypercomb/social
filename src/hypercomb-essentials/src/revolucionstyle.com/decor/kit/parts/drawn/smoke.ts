// revolucionstyle.com/decor/kit/parts/drawn/smoke.ts
//
// SMOKE OFF A RESTING CIGAR, FOR A STILL: one thin sheet of it, folding as
// it goes. Drawn as many neighbouring threads in one slow stream; where the
// sheet turns its edge to us the threads fall together, and that is the
// bright line. (The live cigar's smoke is its own and is not this.)
//
// Pure: numbers in, numbers out. Lengths in pixels.

import { noise, clamp, smooth } from './chance.js'
import { whole, type Spread } from '../../spread.js'

type Point = readonly [number, number]

export interface SmokeOptions {
  /** The lit edge it leaves: two ends. */
  readonly from: readonly [Point, Point]
  /** Its drift per unit. */
  readonly to: Point
  readonly long?: number
  readonly wide?: number
  readonly fold?: number
  readonly seed?: number
  readonly threads?: number
  readonly scale?: number
  readonly still?: number
  readonly time?: number
}

/** How thick the smoke is at every point of a W×H picture, 0..1. */
export function smoke(W: number, H: number, options: SmokeOptions): Float32Array {
  return whole(smoked(W, H, options))
}

/** The same smoke as work that stops every few threads. */
export function* smoked(
  W: number,
  H: number,
  { from, to, long = 900, wide = 26, fold = 1, seed = 1, threads = 900, scale = 1, still = 0.2, time = 0 }: SmokeOptions,
): Spread<Float32Array> {
  const near = new Float32Array(W * H)
  const far = new Float32Array(W * H)
  const out = new Float32Array(W * H)
  const step = 1.4 * scale
  const n = Math.round((long * scale) / step)
  const dl = Math.hypot(to[0], to[1])
  const dir = [to[0] / dl, to[1] / dl]
  const q = 1 / (170 * scale)
  for (let i = 0; i < threads; i++) {
    if (i % 6 === 5) yield
    const s = (i + 0.5) / threads
    const w = 0.5 - 0.5 * Math.cos(6.28318 * s)
    let x = from[0][0] + (from[1][0] - from[0][0]) * s
    let y = from[0][1] + (from[1][1] - from[0][1]) * s
    const z = s * 1.5
    const part = clamp(0.5 + 0.55 * noise(s * 11, 3, seed + 5) + 0.75 * noise(s * 47, 5, seed + 6), 0.06, 1.6)
    for (let k = 0; k < n; k++) {
      const t = k / n
      const calm = smooth(still * 0.4, still + 0.35, t)
      const a = fold * calm
      // the stream's own slow turns, then smaller ones as it breaks up
      const e = 0.35
      const p = (X: number, Y: number): number =>
        noise(X * q + seed * 0.37, Y * q + z * 0.55 - time * 0.3, seed + 1) +
        0.42 * a * noise(X * q * 2.3, Y * q * 2.3 + z * 1.1 - time * 0.6, seed + 2)
      const c0 = p(x, y)
      const cx = (p(x + e, y) - c0) / e / q
      const cy = (p(x, y + e) - c0) / e / q
      const vx = dir[0] + 0.95 * a * cy + (((s - 0.5) * wide) / 90) * (0.4 + calm) * -dir[1]
      const vy = dir[1] - 0.95 * a * cx + (((s - 0.5) * wide) / 90) * (0.4 + calm) * dir[0]
      const l = Math.hypot(vx, vy)
      const sp = (step * clamp(0.55 + 0.45 * l, 0.5, 1.5)) / l
      x += vx * sp
      y += vy * sp
      if (x < 1 || y < 1 || x >= W - 2 || y >= H - 2) {
        if (x < -900 || y < -300 || x > W + 900 || y > H + 80) break
        continue
      }
      const g = w * part * smooth(0, 0.02, t) * (1 - smooth(0.45, 1, t)) * (0.8 + 0.2 * calm)
      const b = smooth(0.12, 0.6, t)
      const ix = x | 0
      const iy = y | 0
      const fx = x - ix
      const fy = y - iy
      const o = iy * W + ix
      for (let which = 0; which < 2; which++) {
        const f = which ? far : near
        const m = which ? g * b : g * (1 - b)
        if (m <= 0) continue
        f[o] += m * (1 - fx) * (1 - fy)
        f[o + 1] += m * fx * (1 - fy)
        f[o + W] += m * (1 - fx) * fy
        f[o + W + 1] += m * fx * fy
      }
    }
  }
  const soften = function* (a: Float32Array, rad: number): Spread<Float32Array> {
    const N = 2 * rad + 1
    for (let pass = 0; pass < 3; pass++)
      for (let way = 0; way < 2; way++) {
        yield
        const m = way ? W : H
        const l = way ? H : W
        const du = way ? W : 1
        const dv = way ? 1 : W
        const line = new Float32Array(l)
        for (let j = 0; j < m; j++) {
          if (j % 24 === 23) yield
          let sum = 0
          const o = j * dv
          for (let i = 0; i < l; i++) line[i] = a[o + i * du]
          for (let i = -rad; i <= rad; i++) sum += line[clamp(i, 0, l - 1)]
          for (let i = 0; i < l; i++) {
            a[o + i * du] = sum / N
            sum += line[Math.min(l - 1, i + rad + 1)] - line[Math.max(0, i - rad)]
          }
        }
      }
    return a
  }
  const wide2 = yield* soften(Float32Array.from(far), Math.max(2, Math.round(5 * scale)))
  const k = ((0.06 * 520) / threads) * scale
  yield* soften(near, Math.max(1, Math.round(0.5 * scale)))
  yield* soften(far, Math.max(1, Math.round(0.9 * scale)))
  for (let y = 0; y < H; y++) {
    if (y % 24 === 23) yield
    for (let i = y * W; i < (y + 1) * W; i++) out[i] = 1 - Math.exp(-(near[i] * 1.0 + far[i] * 1.0 + wide2[i] * 0.45) * k * 6)
  }
  return out
}

/** Smoke as it is seen in a dark room: lit by little, so dim. */
export const DIM_SMOKE: readonly [number, number, number] = [150, 140, 130]

export interface SmokeTone {
  /** Its grey, 0..255 a channel: a little blue by day. */
  readonly tone?: readonly [number, number, number]
  /** The most it hides, 0..1. */
  readonly most?: number
}

/** The smoke as a picture to lay over another: RGBA bytes, not
 *  premultiplied. It greys what is pale and pales what is dark. */
export function smokeBytes(W: number, H: number, dens: Float32Array, { tone = [116, 128, 142], most = 0.74 }: SmokeTone = {}): Uint8ClampedArray {
  const d = new Uint8ClampedArray(W * H * 4)
  for (let i = 0; i < W * H; i++) {
    d[i * 4] = tone[0] + dens[i] * 26
    d[i * 4 + 1] = tone[1] + dens[i] * 24
    d[i * 4 + 2] = tone[2] + dens[i] * 20
    d[i * 4 + 3] = clamp(dens[i] * most, 0, 1) * 255
  }
  return d
}
