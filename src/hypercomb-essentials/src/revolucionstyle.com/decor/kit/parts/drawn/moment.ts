// revolucionstyle.com/decor/kit/parts/drawn/moment.ts
//
// A MOMENT IS THE LIGHT THAT WAS ON IT. Where the light comes from, its
// colour, and what stood in its way: window bars, leaves, slats, a wet
// pane, one lamp's pool, moving fronds. Nothing else of a moment is drawn.
//
// Which light a moment has is its row (moment-pictures.json): a new moment
// is a row. Here are only the veils a row can name and the sum that makes a
// row's light a window (window.ts).
//
// Pure: numbers in, numbers out. Lengths in millimetres.

import { clamp, smooth, noise, cells, hash } from './chance.js'
import { NORTH, type WindowLook } from './window.js'

/** What stands between the light and the sheet: 0 clear .. 1 shut. */
export type Veil = (x: number, y: number) => number

/** How a veil is made: every veil reads what it knows. */
export interface VeilHow {
  /** The veil's name in `VEILS`. */
  readonly kind?: string
  readonly big?: number
  readonly much?: number
  readonly lean?: number
  readonly at?: readonly [number, number]
  readonly r?: number
}

/** The light of a moment, as its row says it. `sun` 1 is the plain window:
 *  however low or small the light stands, the sheet gets the same of it. */
export interface MomentLight {
  readonly from?: readonly [number, number, number]
  readonly pane?: readonly [number, number]
  readonly sun?: number
  readonly winTint?: readonly [number, number, number]
  readonly room?: number
  readonly roomTint?: readonly [number, number, number]
}

/** Every veil a moment's row can name: `fn(x, y)` millimetres → 0 clear .. 1 shut. */
export const VEILS: Readonly<Record<string, (s: number, how?: VeilHow) => Veil>> = {
  sash:
    (_s, { big = 34, much = 0.72, lean = 0.55 } = {}) =>
    (x, y) => {
      const a = (x + y * lean) / big + 0.31,
        b = (y - x * 0.1) / (big * 1.25) + 0.12,
        f = (q: number): number => Math.abs((((q % 1) + 1) % 1) - 0.5) * 2,
        bar = Math.max(smooth(0.8, 0.93, f(a)), smooth(0.86, 0.96, f(b)))
      return much * bar
    },
  leaves:
    (s, { much = 0.82 } = {}) =>
    (x, y) => {
      let open = 1
      for (const [size, i0, soft] of [
        [17, 3, 0.2],
        [12, 11, 0.13],
        [9, 23, 0.1],
      ]) {
        const X = x / size + 0.4 * noise(x / 40, y / 40, s + i0),
          Y = y / size,
          I = Math.floor(X),
          J = Math.floor(Y)
        for (let j = J - 1; j <= J + 1; j++)
          for (let i = I - 1; i <= I + 1; i++) {
            if (hash(i, j, s + i0) > 0.46 + 0.55 * noise(i / 3.3, j / 3.3, s + 77)) continue
            const a = 0.7 + 1.6 * hash(i, j, s + i0 + 1),
              dx = X - i - hash(i, j, s + i0 + 2),
              dy = Y - j - hash(i, j, s + i0 + 3),
              u = (dx * Math.cos(a) + dy * Math.sin(a)) / 0.74,
              v = (-dx * Math.sin(a) + dy * Math.cos(a)) / 0.3,
              e = 1 - Math.abs(u) ** 1.8 * (u > 0 ? 1.15 : 0.95) - Math.abs(v)
            open = Math.min(open, 1 - (0.55 + 0.45 * hash(i, j, s + i0 + 4)) * smooth(-soft * 1.6, soft * 2.2, e))
          }
      }
      return much * (1 - open)
    },
  slats:
    (_s, { big = 11, much = 0.62 } = {}) =>
    (x, y) => {
      const f = ((((y + x * 0.34) / big) % 1) + 1) % 1
      return much * smooth(0.4, 0.54, Math.abs(f - 0.5) * 2)
    },
  beads:
    (s, { much = 0.2 } = {}) =>
    (x, y) => {
      let k = 0.25 + 0.55 * noise(x / 46, y / 60, s)
      for (const [size, m] of [
        [17, 1],
        [8, 0.7],
      ]) {
        const c = cells(x / size + 0.15 * noise(x / 5, y / 5, s), (y / size) * 0.8, s + size, 1),
          r = 0.1 + 0.17 * c.id
        if (c.id > 0.45) k += m * (0.9 * smooth(r * 1.25, r * 0.6, c.a) - 1.7 * smooth(r * 0.7, 0, c.a))
      }
      const run = Math.abs(((((x / 57 + 0.1 * noise(y / 19, 1, s + 5)) % 1) + 1) % 1) - 0.5) * 57,
        thin = 0.5 + 0.5 * noise(y / 26, x > 0 ? 1 : 2, s + 6)
      k += thin * (0.7 * smooth(2.6, 1.0, run) - 1.3 * smooth(1.2, 0, run))
      return clamp(much * k, -0.12, 0.6)
    },
  pool:
    (s, { at = [62, 34], r = 62, much = 0.86 } = {}) =>
    (x, y) =>
      much * smooth(r * 0.45, r * 1.25, Math.hypot(x - at[0], (y - at[1]) * 1.25) + 3 * noise(x / 30, y / 30, s)),
  fronds:
    (_s, { much = 0.7 } = {}) =>
    (x, y) => {
      const X = x + 20,
        Y = y + 26,
        a = Math.atan2(Y, X),
        r = Math.hypot(X, Y),
        f = Math.abs(((((a * 11 + 0.02 * r) % 1) + 1) % 1) - 0.5) * 2
      return much * smooth(0.45, 0.75, f) * smooth(170, 60, r)
    },
}

/** A row's light as a window. */
export function momentLook(light: MomentLight = {}): WindowLook {
  const from = light.from ?? NORTH.from
  const pane = light.pane ?? NORTH.pane
  const sun = light.sun ?? 1
  return {
    from,
    pane,
    power: (sun * 0.748) / ((pane[0] * pane[1] * from[2]) / Math.hypot(from[0], from[1], from[2])),
    winTint: light.winTint ?? NORTH.winTint,
    room: light.room ?? 0.36,
    roomTint: light.roomTint ?? NORTH.roomTint,
    fade: 0.03,
    exposure: NORTH.exposure,
    tone: NORTH.tone,
  }
}

/** The veil a row names, from a seed; null for none, or a name nobody drew. */
export function momentVeil(how: VeilHow | null | undefined, seed: number): Veil | null {
  const make = how?.kind ? VEILS[how.kind] : undefined
  return make ? make(seed, how ?? undefined) : null
}
