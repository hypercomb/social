// revolucionstyle.com/decor/kit/parts/drawn/pieces.ts
//
// THE THINGS THAT STAND ROUND A SMOKE, seen from above on the same sheet:
// what cut it, the matches that lit it, the watch that timed it, the dish
// its ash fell in, its band laid flat, the box it came from. No words, no
// numerals, no maker's marks. Each is `{ box, at }` in millimetres.
//
// `TOOLS` are the tools a cut's row can name with `tool`
// (cut-pictures.json).
//
// Pure: numbers in, numbers out.

import { clamp, smooth, mix, noise, fbm, cells, hash, hex, type Rgb } from './chance.js'
import { roll, PRINTS, type Fire, type OpenedLeaf, type Shape } from './roll.js'
import type { Thing, ThingPoint } from './table.js'

const put = (o: ThingPoint, c: Rgb, k = 1): void => {
  o.r = c[0] * k
  o.g = c[1] * k
  o.b = c[2] * k
}
const box = (w: number, h: number): Thing['box'] => [-w / 2, -h / 2, w / 2, h / 2]
const slab = (u: number, v: number, w: number, h: number, r: number): number => {
  const x = Math.abs(u) - w / 2 + r,
    y = Math.abs(v) - h / 2 + r
  return Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) - r
}
const join = (a: number, b: number, k: number): number => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1)
  return b + (a - b) * h - k * h * (1 - h)
}
const BRASS: Rgb = [0.78, 0.53, 0.22]
const STEEL: Rgb = [0.66, 0.67, 0.68]
const EBONY = hex('#1d1511')
const LACQUER: Rgb = [0.012, 0.011, 0.01]
/** a flat piece of metal or lacquer standing `high`, its edge turned over by `edge` mm */
const dome = (e: number, high: number, edge: number): number => high - (e < edge ? edge * (1 - Math.sqrt(Math.max(0, 1 - (1 - e / edge) ** 2))) : 0)
const metal = (o: ThingPoint, c: Rgb, rough: number, u: number, v: number, seed: number, along = 1): void => {
  const g = noise(u * (along ? 0.06 : 7), v * (along ? 7 : 0.06), seed)
  put(o, c, 0.96 + 0.06 * g)
  o.metal = 1
  o.rough = rough + 0.04 * g
  o.shine = 1
}
/** Something round lying on its side: `r(u)` its half-thickness, `skin(u, a, o)` its stuff. */
const lying = (
  u0: number,
  u1: number,
  R: number,
  r: (u: number) => number,
  skin: (u: number, a: number, o: ThingPoint, mm: number, g: number) => void,
): Thing => ({
  box: [u0, -R, u1, R],
  at(u, v, o, mm) {
    const g = r(u)
    if (!(g > 0) || Math.abs(v) >= g) return false
    const c = Math.sqrt(1 - (v / g) ** 2)
    o.h = R + g * c
    o.rough = 0.4
    o.shine = 1
    skin(u, Math.asin(v / g), o, mm, g)
    const e = 0.05,
      s = (r(u + e) - r(u - e)) / (2 * e),
      f = 1 / Math.hypot(1, s === s ? s : 0)
    o.given = true
    o.nx = -(s === s ? s : 0) * f + (o.sx || 0)
    o.ny = (v / g) * f
    return true
  },
})

// ── what cut it ────────────────────────────────────────────────────────
/** Two finger rings and a pair of steel blades. `open` 0 shut .. 1 wide.
 *  `notch`: its blade is a V stood over the mouth. */
export function cutter(notch = false, open = 1, seed = 1): Thing {
  const L = 88,
    hole = 11.2,
    slide = open * 6.5
  return {
    box: box(L + 22, 44),
    at(u, v, o) {
      const ring = (s: number): number => Math.hypot(u - s * (33 + slide * 0.5), v) - 14.2,
        bore = (s: number): number => Math.hypot(u - s * (33 + slide * 0.5), v) - 9.4,
        bar = slab(u, v, 60, 37, 9)
      const left = join(ring(-1), slab(u + 16, v, 34, 31, 7), 6),
        right = join(ring(1), slab(u - 16, v, 34, 31, 7), 6),
        body = Math.min(left, right, bar),
        mouth = Math.hypot(u, v) - hole
      const e = Math.min(-body, bore(-1), bore(1), mouth)
      if (notch && mouth < 0.02) {
        // the V blade, stood over the mouth
        const tip = 6.2 - open * 10.5,
          x = u - tip,
          k = Math.abs(v) * 0.52,
          blade = x - k
        if (blade > 0 && mouth < 0) {
          metal(o, STEEL, 0.17, u, v, seed + 2, 0)
          o.h = 1.9 - smooth(2.6, 0, blade) * 1.2
          if (blade < 0.35) o.rough = 0.08
          return true
        }
        return false
      }
      if (!notch && mouth < 0.02 && open < 0.98) {
        const gap = open * hole * 1.05,
          a = gap + 0.09 * v * v * 0.28 * open - Math.abs(u)
        if (a < 0) {
          metal(o, STEEL, 0.17, u, v, seed + 2, 0)
          o.h = (u < 0 ? 1.9 : 1.4) - smooth(2.4, 0, -a) * 0.9
          return true
        }
        return false
      }
      if (e < 0) return false
      const rim = smooth(1.45, 1.35, mouth),
        frame = smooth(1.7, 1.6, Math.min(-body, bore(-1), bore(1)))
      if (rim || frame) {
        metal(o, BRASS, 0.22, u, v, seed)
        o.h = dome(e, 4.6, 0.7)
        return true
      }
      put(o, LACQUER, 1)
      o.rough = 0.16
      o.shine = 1
      o.clear = 0.6
      o.h = dome(e, 4.3, 0.5)
      if (Math.abs(Math.abs(u) - 21) < 0.16 && Math.abs(v) < 15) {
        metal(o, BRASS, 0.3, u, v, seed)
      }
      return true
    },
  }
}
/** A punch: a steel tube in a brass barrel. */
export const punch = (seed = 1): Thing =>
  lying(
    -27,
    27,
    7.2,
    u =>
      u > 15
        ? u > 26.7
          ? 0
          : 4.2 - 0.25 * smooth(25.4, 26.7, u)
        : u > 13.6
          ? 5.6
          : u < -26.2
            ? 0
            : u < -24.6
              ? 6.9 * Math.sqrt(1 - ((-24.6 - u) / 1.62) ** 2)
              : Math.abs(u + 14) < 0.5 || Math.abs(u - 8) < 0.5
                ? 6.3
                : 6.9,
    (u, a, o) => {
      if (u > 13.6) metal(o, STEEL, 0.16, u, a * 6, seed)
      else if (u > -14 && u < 8) {
        put(o, LACQUER, 1.4)
        o.rough = 0.2
        o.clear = 0.5
        const k = Math.abs(((((u + a * 6) % 1.8) + 1.8) % 1.8) - 0.9),
          m = Math.abs(((((u - a * 6) % 1.8) + 1.8) % 1.8) - 0.9)
        if (Math.min(k, m) < 0.12) metal(o, BRASS, 0.3, u, a, seed)
      } else metal(o, BRASS, 0.2, u, a * 6, seed)
    },
  )
/** A pierce: a slim steel point in a turned ebony handle. */
export const pierce = (seed = 1): Thing =>
  lying(
    -42,
    44,
    6,
    u =>
      u > 43.8
        ? 0
        : u > 8
          ? 1.25 * (1 - smooth(30, 44, u) * 0.93)
          : u > 4
            ? 3.1 - 0.3 * Math.cos((u - 4) * 3)
            : u < -41.6
              ? 0
              : 5.6 * Math.pow(Math.sin(clamp((u + 41.6) / 46.5, 0, 1) * 2.55 + 0.35), 0.6),
    (u, a, o) => {
      if (u > 8) metal(o, STEEL, 0.14, u, a, seed)
      else if (u > 4) metal(o, BRASS, 0.24, u, a, seed)
      else {
        const g = fbm(u / 9, a * 6, seed, 3)
        put(o, EBONY, 1 + 0.7 * g)
        o.rough = 0.3
        o.clear = 0.25
      }
    },
  )

// ── what lit it: the matches it took ───────────────────────────────────
/** One long match, burned from its head for `burned` mm. */
export function match(burned = 30, seed = 1, long = 82): Thing {
  const A = hex('#d9b98a'),
    bend = (u: number): number => {
      const d = u - (long / 2 - burned)
      return d > 0 ? -0.0042 * d * d * (0.6 + 0.8 * hash(1, 1, seed)) : 0
    }
  return {
    box: [-long / 2 - 1, -7, long / 2 + 3, 5],
    at(u, v, o) {
      const y = v - bend(u) * (hash(2, 1, seed) > 0.5 ? 1 : 0.6),
        d = u - (long / 2 - burned) + 0.7 * noise(v * 3, u / 3, seed),
        black = smooth(-1.5, 2.5, d),
        brown = smooth(-7, 0, d),
        headAt = Math.hypot((u - long / 2) / 2.4, y / 1.75),
        w = 1.15 * (1 - 0.32 * smooth(0, 22, d)) * (1 + 0.12 * black * noise(u * 1.3, 1, seed + 1))
      if (headAt < 1 + 0.14 * noise(u * 1.4, y * 1.4, seed + 2)) {
        const f = fbm(u * 1.3, y * 1.3, seed + 3, 3)
        if (burned > 0) put(o, [0.022, 0.019, 0.017], 1 + 0.6 * f)
        else put(o, hex('#5d1712'))
        o.h = 0.4 + 2.2 * Math.sqrt(Math.max(0, 1 - headAt * headAt)) + 0.4 * f
        o.rough = 0.8
        o.shine = 0.4
        return true
      }
      if (u < -long / 2 || u > long / 2 || Math.abs(y) > w) return false
      const g = fbm(u / 6, y * 5, seed + 4, 3),
        k = 1 + 0.16 * g
      put(o, A, k)
      const t = Math.exp(-1.5 * brown)
      o.r *= t
      o.g *= t * 0.95
      o.b *= t * 0.88
      const c = 0.016 * (1 + 0.7 * fbm(u * 0.9, y * 2, seed + 5, 3))
      o.r = mix(o.r, c, black)
      o.g = mix(o.g, c * 0.95, black)
      o.b = mix(o.b, c * 0.9, black)
      o.h = 0.25 + 2 * Math.min(1, (w - Math.abs(y)) / 0.24) * (1 - 0.25 * black) + black * 0.18 * noise(u * 1.1, y * 2, seed + 6)
      o.rough = mix(0.7, 0.9, black)
      o.shine = 0.4
      return true
    },
  }
}

// ── the hour ───────────────────────────────────────────────────────────
/** A pocket watch of our own: enamel, one hand, sixty fine ticks, no numerals; the minutes told lie as a gilt arc. */
export function watch(minutes = 60, seed = 1): Thing {
  const R = 25,
    FACE = hex('#efe8d8'),
    INK = hex('#2a1d14'),
    HAND = hex('#23324a'),
    a1 = (minutes / 60) * 6.28318
  return {
    box: [-R - 2, -R - 15, R + 2, R + 2],
    at(u, v, o) {
      const r = Math.hypot(u, v),
        a = (Math.atan2(u, -v) + 6.28318) % 6.28318
      if (r > R) {
        const bow = Math.abs(Math.hypot(u, v + R + 7.4) - 5.2) - 1.0,
          stem = slab(u, v + R + 1.8, 5.2, 4.6, 0.8),
          e = Math.max(-bow, -stem)
        if (e < 0) return false
        metal(o, BRASS, 0.2, u, v, seed)
        o.h = 4 + (bow < 0 ? Math.sqrt(1 - ((bow + 1) / 1) ** 2) : Math.min(1, -stem) * 2 + (Math.sin(u * 5) > 0 ? 0.25 : 0))
        return true
      }
      if (r > R - 3.1) {
        const t = (R - r) / 3.1
        metal(o, BRASS, 0.17, u, v, seed)
        o.h = 4.6 + 2.6 * Math.sin(Math.min(1, t * 1.15) * 3.1416 * 0.75) - (Math.abs(t - 0.72) < 0.05 ? 0.3 : 0)
        return true
      }
      put(o, FACE, 0.99 + 0.03 * fbm(u / 5, v / 5, seed, 2))
      o.rough = 0.24
      o.shine = 1
      o.clear = 0.75
      o.h = 4.6
      const five = a / 0.523599,
        near = Math.abs(five - Math.round(five)) * 0.523599 * r,
        one = a / 0.1047198,
        n1 = Math.abs(one - Math.round(one)) * 0.1047198 * r
      const laps = Math.floor(minutes / 60),
        rest = a1 - laps * 6.28318
      for (let i = 0; i <= laps; i++) {
        const ra = R - 9.4 - i * 1.5,
          on = i < laps || a < rest
        if (on && Math.abs(r - ra) < 0.42) {
          metal(o, [0.9, 0.58, 0.14], 0.28, u, v, seed)
          o.h = 4.68
        }
      }
      if (r > R - 6.6 && r < R - 4.6 && near < (Math.round(five) % 3 === 0 ? 0.42 : 0.24)) put(o, INK)
      else if (r > R - 5.6 && r < R - 4.6 && n1 < 0.08) put(o, INK)
      const h = a1,
        x = u * Math.cos(h) + v * Math.sin(h),
        y = u * Math.sin(h) - v * Math.cos(h)
      if (y > -5 && y < R - 5.2 && Math.abs(x) < 0.52 * (1 - 0.72 * smooth(0, R - 5, y))) {
        put(o, HAND)
        o.metal = 0.5
        o.rough = 0.24
        o.h = 6.0
      }
      if (r < 1.35) {
        metal(o, BRASS, 0.2, u, v, seed)
        o.h = 6.4
      }
      return true
    },
  }
}

// ── the ashtray ────────────────────────────────────────────────────────
export interface AshtrayOptions {
  /** How much ash lies in it. */
  readonly minutes?: number
  /** How whole the ash fell: 1 in long pieces .. 0.5 broken. */
  readonly whole?: number
  readonly seed?: number
  readonly stone?: string
}

/** A heavy dish of dark stone, one rest cut in it. */
export function ashtray({ minutes = 60, whole = 0.55, seed = 1, stone = '#2c2a28' }: AshtrayOptions = {}): Thing {
  const R = 58,
    C = hex(stone),
    full = clamp(minutes / 100, 0.1, 1.1),
    long = whole,
    bits = Math.round(3 + (5 * full) / long)
  const lumps = Array.from({ length: bits }, (_, i) => {
    const a = hash(i, 1, seed) * 6.28,
      d = 24 * Math.sqrt(hash(i, 2, seed)) * 0.9
    return {
      x: Math.cos(a) * d - 6,
      y: Math.sin(a) * d + 5,
      a: hash(i, 3, seed) * 3.14,
      l: (5 + 9 * hash(i, 4, seed)) * long,
      r: 6.6 + 1.6 * hash(i, 5, seed),
    }
  })
  return {
    box: box(R * 2 + 2, R * 2 + 2),
    at(u, v, o) {
      const r = Math.hypot(u, v),
        edge = R + 0.25 * noise(Math.atan2(v, u) * 3, 1, seed)
      if (r > edge) return false
      const notch = Math.abs(v) < 8.4 && u > 30 ? Math.sqrt(8.4 * 8.4 - v * v) : 0,
        inner = 41,
        t = clamp((r - inner) / (R - inner), 0, 1)
      let h = r > inner ? 15 - 0.9 * (2 * t - 1) ** 4 * 6 * (t > 0.5 ? 1 : 0.55) : 3.2 + 11.3 * smooth(inner - 9, inner + 0.5, r)
      if (notch) h = Math.min(h, 17.5 - notch)
      const g = fbm(u / 3.2, v / 3.2, seed + 1, 4),
        sp = cells(u / 1.1, v / 1.1, seed + 2)
      put(o, C, 1 + 0.35 * g + (sp.id > 0.93 ? 1.1 * smooth(0.35, 0.1, sp.a) : 0))
      o.rough = 0.42 + 0.1 * g
      o.shine = 0.9
      o.h = h + 0.06 * g
      // dust first, then what fell whole
      const dust = smooth(0.12, 0.75, 0.55 * full + 0.55 * fbm(u / 9, v / 9, seed + 3, 4) - 0.55 * smooth(12, 38, Math.hypot(u + 5, v - 4))),
        fine = fbm(u * 1.5, v * 1.5, seed + 4, 4)
      if (dust > 0 && r < inner) {
        const k = 0.3 + 0.1 * fine
        o.r = mix(o.r, k, dust * 0.9)
        o.g = mix(o.g, k * 0.97, dust * 0.9)
        o.b = mix(o.b, k * 0.92, dust * 0.9)
        o.rough = mix(o.rough, 0.96, dust)
        o.shine *= 1 - 0.8 * dust
        o.h += dust * (0.7 + 0.9 * fine)
      }
      for (const b of lumps) {
        const c = Math.cos(b.a),
          s = Math.sin(b.a),
          x = (u - b.x) * c + (v - b.y) * s,
          y = -(u - b.x) * s + (v - b.y) * c,
          w = b.r * (0.97 + 0.04 * noise(x / 4, y > 0 ? 1 : 5, seed + b.x)),
          e0 = b.l / 2 + 0.9 * noise(y / 3.4, 1, seed + b.y) + 0.25 * noise(y / 1.1, 2, seed + b.y)
        if (Math.abs(x) > e0 || Math.abs(y) > w) continue
        const round = Math.sqrt(1 - (y / w) ** 2),
          tip = Math.min(1, (e0 - Math.abs(x)) / 2.2),
          f = fbm(y / 2.6, x / 0.9, seed + 9, 3),
          z = 3.2 + w * 1.15 * round * Math.sqrt(1 - (1 - tip) ** 2 * 0.75) + 0.12 * f
        if (z < o.h) continue
        const crack = smooth(0.06, 0.02, Math.abs(noise(y / 7, x / 1.5, seed + b.l * 9))) * smooth(0.15, 0.5, noise(y / 4, x / 3, seed + 12)),
          k =
            0.33 +
            0.05 * noise(y / 3, x / 0.8, seed + 5) +
            0.11 * fbm(x / 1.6, y / 1.6, seed + 6, 4) +
            0.03 * f -
            0.2 * crack -
            0.1 * smooth(1, 0.2, tip)
        put(o, [k, k * 0.975, k * 0.925])
        o.h = z
        o.rough = 0.97
        o.shine = 0.15
        o.metal = 0
        o.clear = 0
      }
      return true
    },
  }
}

// ── the band, kept and laid flat ───────────────────────────────────────
/** A band taken off and laid flat, its ends standing a little. */
export function flatBand(print = 'revolucion', seed = 1, open = 1): Thing {
  const g = 200,
    r = roll({ leaf: null, length: 400, ring: ((g / 12.7) * 64) / 1, seed, band: { at: 200, print }, turn: 0 }),
    half = 32
  return {
    box: [-half, -12, half, 12],
    at(u, v, o, mm) {
      // u once round, v along the cigar
      const tail = u < -half + 7 ? 0.8 * noise(v / 2, 1, seed) : 0
      if (Math.abs(u) > half + tail) return false
      const p = PRINTS[print] ?? PRINTS['revolucion']
      o.given = false
      if (!r.at(200 + v, u * 0.9995, o, mm)) return false
      const reach = p.wide + p.swell * smooth(9.2, 1.2, Math.abs(u))
      if (Math.abs(v) > reach) return false
      const lift = 0.35 + 5.5 * (u / half) ** 4 * open
      const nx = o.nx,
        ny = o.ny
      o.given = true
      const s = (-4 * 5.5 * open * (u / half) ** 3) / half,
        f = 1 / Math.hypot(1, s)
      o.h = lift
      o.nx = clamp(ny + s * f, -0.9, 0.9)
      o.ny = clamp(nx, -0.7, 0.7)
      return true
    },
  }
}

// ── the humidor ────────────────────────────────────────────────────────
export interface HumidorOptions {
  readonly leaf: OpenedLeaf | null
  /** Other leaves, for a box of many kinds. */
  readonly leaves?: readonly OpenedLeaf[]
  readonly length?: number
  readonly ring?: number
  readonly how?: Shape
  /** How many still lie in it, of how many it holds. */
  readonly left?: number
  readonly of?: number
  readonly seed?: number
  readonly fire?: Fire | null
  readonly skin?: string
}

/** A cedar-lined box, open: the ones like it lie in it, and a space where
 *  this one was. */
export function humidor({ leaf, leaves, length = 124, ring = 50, how = {}, left = 5, of = 7, seed = 1, skin = '#3a2015' }: HumidorOptions): Thing {
  const R = (ring / 128) * 25.4,
    W = length + 16,
    H = R * 2 * of + 12,
    side = 11,
    C = hex('#c08d63'),
    P = hex('#7f4f30'),
    S = hex(skin),
    DARK_SKIN: Rgb = [S[0] * 0.45, S[1] * 0.45, S[2] * 0.45],
    rows = Array.from({ length: left }, (_, i) =>
      roll({ leaf: leaves?.[i % leaves.length] ?? leaf, length, ring, how, seed: seed + i * 17, turn: (seed % 6) + i * 1.7, shift: i * 2.1 }),
    )
  return {
    box: box(W + side * 2 + 2, H + side * 2 + 2),
    at(u, v, o, mm) {
      const e = -slab(u, v, W + side * 2, H + side * 2, 2.4)
      if (e < 0) return false
      const x = Math.abs(u) - W / 2,
        y = Math.abs(v) - H / 2,
        m = Math.max(x, y),
        wood = (a: number, b: number, c: Rgb, d: Rgb, k: number): void => {
          const w = b + 1.2 * noise(a / 60, b / 12, seed + k),
            g = 0.5 + 0.5 * Math.sin(w * 0.9 + 2.5 * noise(w / 9, a / 90, seed + k + 1)),
            f = fbm(a / 11, w / 0.22, seed + k + 2, 3),
            t = 0.35 * g + 0.4 * f + 0.2
          o.r = mix(c[0], d[0], t)
          o.g = mix(c[1], d[1], t)
          o.b = mix(c[2], d[2], t)
          o.sx = 0
          o.sy = 0
        }
      if (m > 0) {
        const long = x > y - 0 && Math.abs(u) - W / 2 > Math.abs(v) - H / 2,
          a = long ? v : u,
          b = long ? u : v
        if (m < 3.4) {
          wood(a, b, C, P, 3)
          o.h = 32.5
          o.rough = 0.72
          o.shine = 0.5
        } else {
          wood(a, b, S, DARK_SKIN, 7)
          o.h = dome(Math.min(e, m - 3.4 + 0.4), 35, 0.8)
          o.rough = 0.2
          o.clear = 0.7
          if (Math.abs(m - 7.2) < 0.28) {
            metal(o, BRASS, 0.3, u, v, seed)
          }
        }
        return true
      }
      const lane = (v + H / 2 - 6) / (R * 2),
        i = Math.floor(lane)
      if (i >= 0 && i < left) {
        const vv = v + H / 2 - 6 - (i + 0.5) * R * 2,
          ok = rows[i].at(u + length / 2 - 2.5 * (hash(i, 7, seed) - 0.5), vv * 1.004, o, mm)
        if (ok) {
          o.h += 13
          return true
        }
      }
      wood(u, v, C, P, 5)
      o.h = 12
      o.rough = 0.75
      o.shine = 0.4
      o.er = o.eg = o.eb = 0
      o.metal = 0
      o.clear = 0
      o.keep = 1
      o.given = false
      return true
    },
  }
}

/** Every tool a cut's row can name with `tool`. `blade` 'notch' is the
 *  V blade; `open` how far its blades stand apart. */
export const TOOLS: Readonly<Record<string, (how: { readonly blade?: string; readonly open?: number }, seed: number) => Thing>> = {
  cutter: (how, seed) => cutter(how.blade === 'notch', how.open ?? 1, seed),
  punch: (_how, seed) => punch(seed),
  pierce: (_how, seed) => pierce(seed),
}
