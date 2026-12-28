// revolucionstyle.com/decor/kit/parts/drawn/things.ts
//
// WHAT A SMOKE TASTED OF, each the thing itself, lying on the sheet: split
// cedar, a cut of hide, peppercorns, beans, a heap of cocoa, comb in its
// honey, almonds, dried fruit. Every thing is `{ box, at }` in millimetres
// from its own middle, true to size, drawn from a seed.
//
// `SPECIMENS` are the arrangements a flavour's row can name with `is`
// (flavour-pictures.json): which things, where, turned how. The many
// flavours that are one kind of thing in another colour are in tastes.ts.
//
// Pure: numbers in, numbers out.

import { clamp, smooth, mix, noise, fbm, cells, hash, hex, rng, type Rgb } from './chance.js'
import type { Lay, Table, Thing, ThingPoint } from './table.js'
import type { Spread } from '../../spread.js'

const put = (o: ThingPoint, c: Rgb, k = 1): void => {
  o.r = c[0] * k
  o.g = c[1] * k
  o.b = c[2] * k
}
const blend = (o: ThingPoint, c: Rgb, t: number): void => {
  o.r = mix(o.r, c[0], t)
  o.g = mix(o.g, c[1], t)
  o.b = mix(o.b, c[2], t)
}
const box = (w: number, h: number): Thing['box'] => [-w / 2, -h / 2, w / 2, h / 2]
const mix3 = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

// ── wood and hide ──────────────────────────────────────────────────────
/** Spanish cedar, split along its grain: pink tan, straight, its pores short dark strokes. */
export function cedar(seed: number, long = 46, wide = 21, thick = 0.9, hue: readonly string[] = ['#c39a74', '#9a6c4d', '#5b3828'], char = 0): Thing {
  const A = hex(hue[0]),
    B = hex(hue[1]),
    P = hex(hue[2])
  return {
    box: box(long + 3, wide + 3),
    at(u, v, o, mm) {
      const top = -wide / 2 + 0.35 * noise(u / 9, 1, seed) + 0.12 * noise(u / 1.3, 2, seed),
        low = wide / 2 + 1.0 * noise(u / 14, 3, seed) + 0.25 * noise(u / 2.2, 4, seed)
      const e0 = -long / 2 + 1.1 * noise(v / 3.1, 5, seed) + 0.5 * noise(v / 0.8, 6, seed) + 0.35 * noise(v / 0.21, 8, seed),
        e1 = long / 2 + 0.12 * noise(v / 2, 7, seed)
      const e = Math.min(v - top, low - v, u - e0, e1 - u)
      if (e < 0) return false
      const w = v + 0.55 * noise(u / 42, v / 15, seed + 1) + 0.08 * noise(u / 7, v / 2, seed + 2)
      const yy = (w * (0.34 + 0.05 * (seed % 5)) + 0.9 * noise(w / 5, 1, seed + 3)) % 1,
        year = Math.pow(((yy % 1) + 1) % 1, 2.2),
        fibre = fbm(u / 16, w / 0.13, seed + 4, 4, 0.62)
      let pore = 0
      {
        const q = w / 0.13,
          i = Math.floor(q),
          z = u / 2.6 + hash(i, 1, seed + 5) * 9,
          j = Math.floor(z),
          f = z - j,
          len = 0.12 + 0.75 * hash(i, j, seed + 6) ** 1.6
        if (hash(i, j, seed + 7) > 0.78 - 0.42 * year && f < len)
          pore = (0.35 + 0.65 * hash(i, j, seed + 8)) * smooth(0.5, 0.1, Math.abs(q - i - 0.5)) * smooth(0, 0.12, f) * smooth(len, len - 0.15, f)
      }
      put(o, A)
      blend(o, B, clamp(0.1 + 0.55 * year + 0.55 * fibre + 0.35 * fbm(u / 34, w / 3.5, seed + 8, 3), 0, 1))
      blend(o, P, pore * 0.26)
      if (char) {
        const k = smooth(1 - char * 1.5, 1.05 - char * 0.6, u / long + 0.5 + 0.1 * noise(v / 2, u / 5, seed + 20))
        blend(o, hex('#3a2114'), smooth(0, 0.5, k))
        blend(o, [0.014, 0.013, 0.012], smooth(0.4, 0.8, k))
        o.char = k
      }
      const curl = 1.6 * (u / long) ** 2 * 1.6 + 0.5 * (v / wide) ** 2
      o.h = thick + curl + 0.05 * fibre + (o.char ? 0.25 * o.char * noise(u / 1.1, v / 1.6, seed + 21) : 0) - 0.05 * pore
      o.rough = 0.62 - 0.1 * year
      o.shine = 0.6 + 0.4 * fibre
      o.keep = 1 - 0.35 * pore
      if (e < 0.25) {
        blend(o, B, 0.4)
        o.h -= (0.25 - e) * 1.2
      }
      return true
    },
  }
}
/** Vegetable tanned hide: a cut piece, its grain above and its pale fibre at the edge. */
export function leather(seed: number): Thing {
  const A = hex('#97592f'),
    B = hex('#6f3c1f'),
    F = hex('#c39264')
  return {
    box: box(38, 28),
    at(u, v, o, mm) {
      const q = Math.min(17 + 0.1 * v - u, 17 - 0.22 * v + u, 11.5 - 0.06 * u - v, 11.5 + 0.16 * u + v) + 0.06 * noise(u / 3, v / 3, seed)
      const r = q < 0 ? q : q
      if (r < 0) return false
      const c = cells(u / 0.92 + 0.5 * noise(u / 2.5, v / 2.5, seed + 1), v / 0.92 + 0.5 * noise(u / 2.5, v / 2.5, seed + 2), seed + 3),
        crease = smooth(0.16, 0.0, c.b - c.a),
        big = fbm(u / 9, v / 9, seed + 4, 3),
        pit = cells(u / 0.55, v / 0.55, seed + 5),
        hair = smooth(0.16, 0.05, pit.a) * (pit.id > 0.75 ? 1 : 0)
      put(o, A)
      blend(o, B, clamp(0.4 + 0.5 * big + 0.25 * crease + 0.35 * hair + 0.2 * (c.id - 0.5), 0, 1))
      const lift = 2.6 * smooth(9, 26, u - v * 0.9) ** 1.6
      o.h = 2.5 + lift + 0.1 * Math.sqrt(clamp(c.b - c.a, 0, 1)) + 0.25 * big - 0.05 * hair
      o.rough = 0.44 + 0.1 * big
      o.shine = 0.9
      o.keep = 1 - 0.3 * crease
      if (r < 1.1) {
        const f = fbm(u * 2.4, v * 2.4, seed + 6, 4, 0.7),
          k = smooth(0.75, 0.45, r)
        blend(o, F, k * (0.75 + 0.3 * f))
        o.h -= k * (1.1 - r) * 1.5 + 0.18 * k * f
        o.rough = mix(o.rough, 0.95, k)
        o.shine = mix(o.shine, 0.2, k)
      }
      return true
    },
  }
}
// ── spice, bean, nut, fruit ────────────────────────────────────────────
/** One peppercorn, wrinkled as it dried. `cracked` shows its pale heart. */
export function pepper(seed: number, R = 2.55, cracked = false): Thing {
  const A = hex('#3a2f28'),
    B = hex('#17110e'),
    P = hex('#c9b18c'),
    D = hex('#8d7350')
  return {
    box: box(R * 2.4, R * 2.4),
    at(u, v, o) {
      const a = Math.atan2(v, u),
        out = R * (1 + 0.035 * Math.sin(3 * a + seed) + 0.03 * noise(Math.cos(a) * 3, Math.sin(a) * 3, seed)),
        r = Math.hypot(u, v)
      if (r > out) return false
      const z = Math.sqrt(1 - (r / out) ** 2),
        X = (u / R) * 1.9,
        Y = (v / R) * 1.9,
        W = z * 1.9
      const ridge = 1 - Math.abs(noise(X + W * 0.6, Y + W * 0.3, seed + 1)) * 1.9,
        ridge2 = 1 - Math.abs(noise(X * 2.1 - W, Y * 2.1 + 5, seed + 2)) * 1.7,
        k = clamp(0.65 * ridge + 0.35 * ridge2, 0, 1)
      if (cracked) {
        const side = u * 0.8 + v * 0.25 + 0.35 * noise(v * 1.4, 1, seed + 3)
        if (side > 0.55) return false
        if (side > -0.55 * R) {
          const rim = out - r,
            f = fbm(u * 2, v * 2, seed + 4, 3)
          put(o, P, 0.9 + 0.2 * f)
          blend(o, D, clamp(0.3 + 0.7 * f + 0.6 * smooth(0.9, 0, Math.hypot(u + 0.8, v)), 0, 1))
          blend(o, B, smooth(0.42, 0.24, rim))
          o.h = R * 0.9 + 0.2 * f - 0.25 * side
          o.rough = 0.8
          o.shine = 0.5
          return true
        }
      }
      put(o, B)
      blend(o, A, clamp(k * 1.1 + 0.2 * noise(u * 6, v * 6, seed + 5), 0, 1.4))
      o.h = R * (1 + 0.92 * z) + 0.42 * k * (0.4 + 0.6 * z)
      o.rough = 0.42 + 0.2 * (1 - k)
      o.shine = 0.9
      o.keep = 0.45 + 0.55 * smooth(0.1, 0.7, k)
      return true
    },
  }
}
/** A crumb of anything, in its colour. */
export function crumb(seed: number, R: number, c: Rgb, rough = 0.85): Thing {
  return {
    box: box(R * 2.6, R * 2.6),
    at(u, v, o) {
      const a = Math.atan2(v, u),
        out = R * (1 + 0.32 * noise(Math.cos(a) * 0.9, Math.sin(a) * 0.9, seed))
      const r = Math.hypot(u, v)
      if (r > out) return false
      const f = fbm((u / R) * 1.6, (v / R) * 1.6, seed + 1, 3)
      put(o, c, 0.9 + 0.35 * f)
      o.h = R * 0.9 * Math.sqrt(1 - (r / out) ** 2) + 0.15 * R * f
      o.rough = rough
      o.shine = 0.4
      return true
    },
  }
}
/** A roasted bean; `face` shows its seam, else its back. */
export function bean(seed: number, face = true): Thing {
  const A = hex('#4d2f1c'),
    B = hex('#24140c'),
    S = hex('#a57f54'),
    a = 5.3 + 0.5 * hash(1, 1, seed),
    b = 3.75 + 0.25 * hash(2, 1, seed)
  return {
    box: box(a * 2.2, b * 2.2),
    at(u, v, o) {
      const q = (Math.abs(u) / a) ** 2.15 + (Math.abs(v) / b) ** 2.15
      if (q > 1) return false
      const z = Math.pow(1 - q, face ? 0.36 : 0.5),
        f = fbm(u / 1.2, v / 0.6, seed + 1, 4, 0.55),
        fine = noise(u * 3.4, v * 6, seed + 2)
      put(o, A)
      blend(o, B, clamp(0.45 + 0.6 * f + 0.45 * smooth(0.6, 1, q), 0, 1))
      o.h = face ? 3.3 * z + 0.4 : 4.2 * z + 0.3
      o.h += 0.1 * f + 0.02 * fine
      o.rough = 0.27 + 0.1 * f
      o.shine = 1.3
      o.keep = 1
      if (face) {
        const s = v - 0.55 * Math.sin((u / a) * 2.3 + 0.3) - 0.12 * noise(u * 1.6, 1, seed + 3),
          w = 0.42 + 0.18 * noise(u / 1.2, 2, seed + 4),
          end = smooth(a * 1.0, a * 0.86, Math.abs(u))
        const g = Math.exp(-((s / (w * 1.5)) ** 2)) * end
        o.h -= 1.5 * g
        o.keep = 1 - 0.75 * Math.exp(-((s / w) ** 2)) * end
        const chaff = Math.exp(-((s / (w * 0.75)) ** 2)) * end * smooth(-0.1, 0.4, noise(u * 1.5, s * 3, seed + 5))
        blend(o, S, chaff * 0.8)
        o.rough = mix(o.rough, 0.9, chaff)
      }
      return true
    },
  }
}
/** Cocoa: a small mound of matt powder, its crumbs run out about it. */
export function cocoa(seed: number, R = 13, hue: readonly string[] = ['#7a4b33', '#573322'], coarse = 1, gloss = 0): Thing {
  const A = hex(hue[0]),
    B = hex(hue[1])
  return {
    box: box(R * 3.2, R * 3.2),
    at(u, v, o, mm) {
      const a = Math.atan2(v, u),
        r = Math.hypot(u, v),
        out = R * (1 + 0.1 * noise(Math.cos(a) * 1.1, Math.sin(a) * 1.1, seed) + 0.035 * noise(Math.cos(a) * 9, Math.sin(a) * 9, seed + 1)),
        q = r / out
      const f = fbm(u / 2.6, v / 2.6, seed + 2, 6, 0.66),
        c = cells(u / 1.5 / coarse, v / 1.5 / coarse, seed + 3, 1),
        lump = c.id > 0.8 ? Math.sqrt(smooth(0.42 * c.id, 0, c.a)) : 0,
        c2 = cells(u / 0.5, v / 0.5, seed + 9, 1),
        size = 0.1 + 0.34 * hash((c2.id * 9999) | 0, 3, seed),
        dust = fbm(u * 3, v * 3, seed + 4, 3)
      if (q < 1) {
        const e = 1 - q,
          body = 6.4 * (1 - Math.pow(q, 1.35)) * (1 - 0.1 * smooth(0.25, 0, q))
        put(o, A, 1 + 0.16 * f)
        blend(o, B, clamp(0.35 - 0.6 * f + 0.2 * (c.id - 0.5), 0, 1))
        o.h = body + 0.75 * f * smooth(0, 0.25, e) + 0.1 * dust + 0.45 * coarse * lump
        o.rough = 0.98 - 0.6 * gloss
        o.shine = 0.12 + gloss
        o.keep = 0.88 + 0.12 * f
        o.mix = 0.62 + 0.38 * smooth(0, 0.05, e)
        o.keep *= 1
        return true
      }
      const far = smooth(1.5, 1.0, q + 0.1 * noise(Math.cos(a) * 3, Math.sin(a) * 3, seed + 6)),
        grain = c2.id < 0.6 * far ** 2.2 ? smooth(size, size * 0.6, c2.a) : 0,
        veil = 0.62 * far ** 4 * clamp(0.55 + 0.8 * dust + 0.4 * f, 0, 1)
      if (grain < 0.05 && veil < 0.02) return false
      put(o, A, 0.95)
      o.h = 0.16 * grain * grain
      o.rough = 0.95
      o.shine = 0.2
      o.mix = Math.max(grain, veil)
      return true
    },
  }
}
/** A piece of comb in the honey that ran from it. */
/** Honey is a thing that knows where its pool lies: positive inside, millimetres. */
export interface Honey extends Thing {
  pool(u: number, v: number): number
}

export function honey(seed: number): Honey {
  const wax = hex('#ead09a'),
    CELL = 5.0,
    r3 = 1.7320508
  const comb = (u: number, v: number): number => {
    const x = u + 2.5,
      y = v + 1.5
    return Math.min(
      9.6 + 0.9 * noise(y / 3, 1, seed) - x - 0.2 * y,
      10.2 + 0.8 * noise(y / 3, 2, seed) + x,
      7.8 + 0.9 * noise(x / 3, 3, seed) - y,
      7.6 + 0.8 * noise(x / 3, 4, seed) + y + 0.25 * x,
    )
  }
  const pool = (u: number, v: number): number => {
    const a = Math.atan2(v - 1, u - 1),
      r = Math.hypot(u - 1, (v - 1) * 1.12)
    return 15.5 * (1 + 0.13 * noise(Math.cos(a) * 1.2, Math.sin(a) * 1.2, seed + 5) + 0.18 * smooth(0.75, 1, Math.cos(a - 0.35))) - r
  }
  return {
    pool,
    box: box(46, 40),
    at(u, v, o, mm) {
      const p = pool(u, v),
        c = comb(u, v)
      if (p < 0 && c < 0) return false
      if (c > 0) {
        const q = u + v * 0.12,
          w = v - u * 0.12
        let best = 9,
          bx = 0,
          by = 0,
          id = 0
        for (const [ox, oy] of [
          [0, 0],
          [0.5, 0.5],
        ]) {
          const gx = q / (CELL * r3) - ox,
            gy = w / CELL - oy,
            ix = Math.round(gx),
            iy = Math.round(gy),
            fx = (gx - ix) * CELL * r3,
            fy = (gy - iy) * CELL,
            d = Math.max(Math.abs(fy), Math.abs(fx) * 0.866 + Math.abs(fy) * 0.5)
          if (d < best) {
            best = d
            bx = fx
            by = fy
            id = hash(ix * 2 + (ox ? 1 : 0), iy, seed + 6)
          }
        }
        const wall = CELL / 2 - best - 0.42 + 0.1 * noise(u * 1.1, v * 1.1, seed + 7),
          low = smooth(1.6, 0, c),
          full = id > 0.16
        if (wall < 0) {
          const f = fbm(u * 1.1, v * 1.1, seed + 8, 3)
          put(o, wax, 0.92 + 0.22 * f)
          blend(o, hex('#c98a2a'), clamp(0.18 + 0.4 * f + low * 0.4, 0, 1))
          o.h = 6.2 + 0.35 * f + 0.5 * wall - low * 2.6
          o.rough = 0.48
          o.shine = 1.1
          o.er = 0.1
          o.eg = 0.055
          o.eb = 0.008
          return true
        }
        const deep = smooth(0, 1.2, wall),
          lit = clamp(0.5 + (bx * 0.45 + by * 0.55) / 2.6, 0, 1)
        put(o, full ? mix3(hex('#a8560d'), hex('#7d3506'), id) : hex('#b98a3c'))
        o.h = (full ? 5.5 - 0.35 * smooth(1.4, 0, wall) * -1 : 3.2) - low * 2.4
        o.er = 0.52 * lit * lit * (full ? 1 : 0.4)
        o.eg = 0.22 * lit * lit * (full ? 1 : 0.4)
        o.eb = 0.02 * lit * lit
        o.rough = full ? 0.09 : 0.5
        o.shine = 1.2
        o.keep = 0.55 + 0.45 * deep
        return true
      }
      const t = smooth(0, 5, p),
        dome = 1.9 * Math.pow(clamp(p / 6, 0, 1), 0.5),
        near = smooth(5, 0, -c)
      put(o, mix3(hex('#e6a53a'), hex('#bd6d12'), t))
      const a = Math.atan2(v - 1, u - 1),
        side = 0.5 + 0.5 * Math.cos(a - 0.85),
        rim = Math.exp(-(((p - 1.3) / 1.0) ** 2))
      o.er = 0.1 + 0.46 * side * (0.45 + 0.55 * rim)
      o.eg = 0.045 + 0.24 * side * (0.4 + 0.6 * rim)
      o.eb = 0.03 * side
      o.h = dome + near * 0.8 + 0.12 * noise(u / 5, v / 5, seed + 9)
      o.rough = 0.06
      o.shine = 1.2
      o.keep = 1 - 0.25 * near
      o.mix = clamp(0.55 + 0.45 * t, 0, 1)
      return true
    },
  }
}
/** An almond in its skin. */
export function almond(seed: number): Thing {
  const A = hex('#b9783f'),
    B = hex('#7c4522'),
    a = 11.8,
    b = 6.9
  return {
    box: box(26, 17),
    at(u, v, o) {
      const s = clamp((u + a) / (2 * a), 0, 1),
        half = b * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.82)), 0.72) * (1 + 0.03 * noise(u / 4, v > 0 ? 1 : 2, seed))
      if (u < -a || u > a || Math.abs(v) >= half) return false
      const w = v / half,
        z = Math.sqrt(1 - w * w),
        line = noise(w * 5.5 + 0.5 * noise(u / 5, w * 2, seed + 1), u / 26, seed + 2),
        line2 = noise(w * 15 + 0.6 * noise(u / 3, w * 3, seed + 3), u / 13, seed + 4),
        dust = fbm(u * 2.2, v * 2.2, seed + 5, 3)
      put(o, A)
      blend(o, B, clamp(0.42 + 0.7 * line + 0.45 * line2 + 0.25 * dust + 0.25 * smooth(0.8, 1, s), 0, 1))
      o.h = 0.4 + (half / b) * 4.1 * z + 0.22 * line * z + 0.1 * line2 * z + 0.05 * dust
      o.rough = 0.66
      o.shine = 0.7
      o.keep = 1 - 0.25 * smooth(0.1, 0.6, line2)
      return true
    },
  }
}
/** Half a dried apricot. */
export function apricot(seed: number): Thing {
  const A = hex('#c9803a'),
    B = hex('#8f4a1e'),
    R = 13.5
  return {
    box: box(33, 31),
    at(u, v, o) {
      const a = Math.atan2(v, u),
        r = Math.hypot(u, v * 1.08),
        out =
          R *
          (1 +
            0.05 * Math.sin(2 * a + 1) +
            0.06 * noise(Math.cos(a) * 2, Math.sin(a) * 2, seed) +
            0.03 * noise(Math.cos(a) * 7, Math.sin(a) * 7, seed + 1)),
        q = r / out
      if (q > 1) return false
      const wx = u + 2.2 * noise(u / 6, v / 6, seed + 2),
        wy = v + 2.2 * noise(u / 6 + 7, v / 6, seed + 2),
        wr = 1 - Math.abs(noise(wx / 7.5, wy / 4.6, seed + 3)) * 2.3,
        wr2 = 1 - Math.abs(noise(wx / 2.9, wy / 2.1, seed + 4)) * 1.8,
        dip = Math.exp(-((Math.hypot(u + 0.6, (v - 0.4) * 1.5) / 5) ** 2)),
        f = fbm(u / 1.1, v / 1.1, seed + 5, 3)
      put(o, A)
      blend(o, B, clamp(0.28 + 0.5 * fbm(u / 7, v / 7, seed + 6, 3) - 0.18 * wr + 0.5 * dip + 0.35 * smooth(0.8, 1, q), 0, 1))
      o.h = 3.1 * Math.pow(1 - q ** 3, 0.5) + 0.55 * wr * (1 - 0.5 * dip) + 0.2 * wr2 - 1.1 * dip + 0.1 * f
      o.rough = 0.62 + 0.12 * f
      o.shine = 0.7
      const thin = smooth(0.55, 1, q) * (0.5 + 0.5 * Math.cos(a - 0.85))
      o.er = 0.09 * thin
      o.eg = 0.028 * thin
      o.eb = 0.003 * thin
      o.keep = clamp(0.62 + 0.38 * wr, 0.3, 1)
      return true
    },
  }
}
/** One raisin. */
export function raisin(seed: number): Thing {
  const A = hex('#5a2e26'),
    B = hex('#23100f'),
    a = 6.2,
    b = 4.2
  return {
    box: box(15, 11),
    at(u, v, o) {
      const g = Math.atan2(v / b, u / a),
        out = 1 + 0.1 * noise(Math.cos(g) * 2.2, Math.sin(g) * 2.2, seed),
        q = Math.hypot(u / a, v / b) / out
      if (q > 1) return false
      const z = Math.sqrt(1 - q * q),
        k = 1 - Math.abs(noise(u / 2.6 + 0.6 * noise(u / 2, v / 2, seed + 1), v / 1.25, seed + 2)) * 2.2,
        k2 = 1 - Math.abs(noise(u / 1.2, v / 0.8, seed + 3)) * 1.8
      put(o, B)
      blend(o, A, clamp(0.25 + 0.55 * k + 0.2 * k2, 0, 1))
      o.h = 0.4 + 3.4 * z + 0.75 * clamp(k, -0.6, 1) * (0.3 + 0.7 * z) + 0.25 * k2 * z
      o.rough = 0.38
      o.shine = 1.1
      o.keep = clamp(0.5 + 0.5 * k, 0.2, 1)
      return true
    },
  }
}
// ── arrangements a row can name ─────────────────────────────────────────

/** One thing of an arrangement: the thing, where its middle lies
 *  (millimetres about the arrangement's middle) and how it is laid. */
export type Placed = readonly [thing: Thing, x: number, y: number, how?: Lay]

/** Things laid together, and how much room they take (millimetres). */
export interface Arrangement {
  readonly wide: number
  readonly tall: number
  readonly lay: readonly Placed[]
  /** Light the things let through onto the sheet beside them. */
  readonly casts?: readonly Cast[]
}

/** Light a thing lets through, laid on the sheet about (x, y): what it adds
 *  at (u, v) from there, or null. All millimetres about the arrangement's
 *  middle. */
export interface Cast {
  readonly x: number
  readonly y: number
  readonly reach: number
  fn(u: number, v: number): Rgb | null
}

/** The chance an arrangement is laid with: `j(k)` anywhere in k about
 *  nothing, `turn(a, b)` about a by b, `r()` 0..1. */
interface Hand {
  readonly r: () => number
  readonly j: (k: number) => number
  readonly turn: (a: number, b: number) => number
}

const RAISINS: readonly (readonly [number, number])[] = [[-9, -3], [1, 4], [10, -2], [-3, -8]]

const beans = (seed: number, { j, turn }: Hand): Arrangement => ({
  wide: 33,
  tall: 17,
  lay: [
    [bean(seed, true), -9 + j(1), 1.2 + j(1), { turn: turn(-0.5, 0.5) }],
    [bean(seed + 1, false), 1.0 + j(1), -2.8 + j(1), { turn: turn(0.5, 0.6) }],
    [bean(seed + 2, true), 10 + j(1), 2.6 + j(1), { turn: turn(1.15, 0.5) }],
  ],
})

/** Every arrangement a flavour's row can name with `is`. */
export const SPECIMENS: Readonly<Record<string, (seed: number, hand: Hand) => Arrangement>> = {
  cedar: (seed, { j, turn }) => ({
    wide: 50,
    tall: 27,
    lay: [
      [cedar(seed, 43 + j(9), 18.5 + j(5), 1.2), 0, 0, { turn: turn(-0.06, 0.34) }],
      [cedar(seed + 9, 27 + j(10), 2.0, 0.6), 2 + j(10), 13.6, { turn: turn(0.06, 0.24) }],
    ],
  }),
  leather: (seed, { turn }) => ({ wide: 38, tall: 28, lay: [[leather(seed), 0, 0, { turn: turn(-0.12, 0.2) }]] }),
  'black-pepper': (seed, { j, turn }) => ({
    wide: 30,
    tall: 15,
    lay: [
      [pepper(seed, 2.6), -9.5 + j(1), -2.6 + j(1), {}],
      [pepper(seed + 1, 2.4), -3.6 + j(1), 2.6 + j(1), { turn: 1 }],
      [pepper(seed + 2, 2.7), 3.0 + j(1), -2.4 + j(1), { turn: 2 }],
      [pepper(seed + 3, 2.6, true), 9.2 + j(1), 2.4 + j(1), { turn: turn(0.4, 0.8) }],
      [crumb(seed + 5, 0.75, hex('#c9b18c')), 12.4, 0.4],
      [crumb(seed + 6, 0.55, hex('#2b211c')), 11.6, 5.0],
      [crumb(seed + 7, 0.42, hex('#b79d76')), 13.6, 3.2],
      [crumb(seed + 8, 0.36, hex('#2b211c')), 6.2, 5.6],
    ],
  }),
  'roasted-bean': beans,
  cocoa: (seed, { r, j }) => {
    const R = 12.6 + j(2.6)
    const out = (i: number): Placed => {
      const a = r() * 6.28
      const d = R * 1.12 + r() * 3
      return [crumb(seed + i, 0.6 + 0.5 * r(), hex('#573322')), Math.cos(a) * d, Math.sin(a) * d]
    }
    // laid in this order, so the same seed is the same heap
    const heap: Placed = [cocoa(seed, R), 0, 0, { turn: j(6) }]
    return { wide: 36, tall: 28, lay: [heap, out(4), out(5), out(6)] }
  },
  honey: seed => {
    const comb = honey(seed)
    return {
      wide: 40,
      tall: 34,
      lay: [[comb, 0, 0, {}]],
      casts: [
        {
          x: 0,
          y: 0,
          reach: 26,
          fn: (u, v) => {
            const p = comb.pool(u - 2.2, v - 2.7)
            if (p < 0) return null
            const k = smooth(0, 2.5, p) * 0.3
            return [k * 1.0, k * 0.52, k * 0.08]
          },
        },
      ],
    }
  },
  almond: (seed, { j, turn }) => ({
    wide: 38,
    tall: 22,
    lay: [
      [almond(seed), -7.5 + j(1), -2 + j(1), { turn: turn(0.42, 0.3) }],
      [almond(seed + 1), 8.5 + j(1), 3 + j(1), { turn: turn(-0.62, 0.3) }],
    ],
  }),
  apricot: seed => ({
    wide: 50,
    tall: 34,
    lay: [
      [apricot(seed), -9, -1, { turn: seed % 6 }],
      [apricot(seed + 1), 10, 3, { turn: seed % 5, size: 0.9 }],
    ],
  }),
  raisin: seed => ({
    wide: 36,
    tall: 24,
    lay: RAISINS.map(([a, b], i): Placed => [raisin(seed + i), a, b, { turn: hash(i, 9, seed) * 6 }]),
  }),
  'dried-fruit': (seed, { j, turn }) => ({
    wide: 46,
    tall: 31,
    lay: [
      [apricot(seed), -7, 0, { turn: j(3) }],
      [raisin(seed + 1), 13.5, -7.2, { turn: turn(0.4, 0.8) }],
      [raisin(seed + 2), 15.5, 3.2, { turn: turn(-0.7, 0.8) }],
      [raisin(seed + 3), 8.2, 11.2, { turn: turn(0.1, 0.6) }],
    ],
  }),
}

/** The arrangement named `is`, laid from a seed; null for a name nobody drew. */
export function specimens(is: string, seed: number): Arrangement | null {
  const make = SPECIMENS[is]
  if (!make) return null
  const r = rng(seed ^ 0x51ed)
  const j = (k: number): number => (r() - 0.5) * k
  return make(seed, { r, j, turn: (a, b) => a + j(b) })
}

/** Lay an arrangement on a table with its middle at (x, y) table pixels:
 *  work that stops after every row of every thing. */
export function* arranged(table: Table, s: Arrangement, x: number, y: number, size = 1): Spread<void> {
  const k = size * table.S
  for (const cast of s.casts ?? []) table.cast(x + cast.x * k, y + cast.y * k, cast.reach * size, (u, v) => cast.fn(u / size, v / size))
  for (const [t, u, v, how] of s.lay) yield* table.laid(t, x + u * k, y + v * k, { ...how, size: size * (how?.size ?? 1) })
}
