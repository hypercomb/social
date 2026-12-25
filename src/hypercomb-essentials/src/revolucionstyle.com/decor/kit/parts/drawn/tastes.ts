// revolucionstyle.com/decor/kit/parts/drawn/tastes.ts
//
// EVERY FLAVOUR AS THE THING ITSELF ON THE SHEET. A handful of makers
// (split wood, a heap, a broken piece, a seed, strands, a pour, rolled
// bark, a slice) and the rows that say what to make of them
// (flavour-pictures.json): A NEW FLAVOUR IS ONE ROW, never a line here.
//
// A row is one of three:
//   { "is": "<arrangement>" }                 an arrangement of things.ts
//   { "kind": "<maker>", "n": 3, "p": {…} }   n pieces of one maker
//   { "lay": [{ "kind", "p", "x", "y" }, …] } pieces placed by hand
//
// Pure: numbers in, numbers out. Lengths in millimetres.

import { clamp, smooth, mix, noise, fbm, cells, hash, hex, rng, type Rgb } from './chance.js'
import { bean, cedar, cocoa, specimens, type Arrangement, type Cast, type Placed } from './things.js'
import type { Thing, ThingPoint } from './table.js'

const put = (o: ThingPoint, c: Rgb, k = 1): void => {
  o.r = c[0] * k
  o.g = c[1] * k
  o.b = c[2] * k
}
const blend = (o: ThingPoint, c: Rgb, t: number): void => {
  t = clamp(t, 0, 1)
  o.r = mix(o.r, c[0], t)
  o.g = mix(o.g, c[1], t)
  o.b = mix(o.b, c[2], t)
}
const box = (w: number, h = w): Thing['box'] => [-w / 2, -h / 2, w / 2, h / 2]
const H = hex
const PLAIN: readonly string[] = ['#8a8a8a', '#5a5a5a']

/** What a row may say of its pieces. Every maker reads what it knows. */
export interface TasteParams {
  /** Its colours, written: the first its own, the second its shade. */
  readonly hue?: readonly string[]
  readonly long?: number
  readonly wide?: number
  readonly char?: number
  readonly R?: number
  readonly coarse?: number
  readonly gloss?: number
  readonly high?: number
  /** 0..1: how much light comes through it (sugar, resin, honey). */
  readonly clear?: number
  readonly rough?: number
  readonly sides?: number
  readonly soft?: number
  readonly grain?: number
  readonly a?: number
  readonly b?: number
  readonly wrinkle?: number
  readonly lines?: number
  readonly waist?: number
  readonly bend?: number
  readonly point?: number
  readonly bloom?: number
  readonly shine?: number
  readonly split?: number
  readonly eye?: string | null
  readonly n?: number
  readonly spread?: number
  readonly fan?: number
  readonly flat?: number
  readonly twist?: number
  readonly buds?: string | null
  readonly rings?: number
  readonly thread?: number
  readonly w?: number
  readonly h?: number
  readonly crust?: string | null
  readonly pores?: number
  /** A slice's outline: 'round', 'leaf', 'cap'; anything else is square. */
  readonly shape?: string
  readonly curl?: number
  readonly veins?: number
}

/** What was poured knows where its edge is: positive inside, millimetres. */
export interface Poured extends Thing {
  edge(u: number, v: number): number
}

  /** a broken piece: straight breaks, a flat top. clear 0..1 lets light through it (sugar, resin) */
function shard(s: number, { R = 8, high = 4, hue = PLAIN, clear = 0, rough = 0.5, sides = 5, soft = 0.4, grain = 0.1 }: TasteParams): Thing {
    const cuts = Array.from({ length: sides }, (_, i) => {
        const a = ((i + 0.7 * hash(i, 1, s)) / sides) * 6.283
        return [Math.cos(a), Math.sin(a), R * (0.72 + 0.36 * hash(i, 2, s))] as const
      }),
      tip = [0.25 * (hash(1, 3, s) - 0.5), 0.25 * (hash(2, 3, s) - 0.5)]
    return {
      box: box(R * 3),
      at(u, v, o) {
        let e = 9
        for (const [a, b, d] of cuts)
          e = Math.min(e, d - a * u - b * v + 0.1 * R * noise((a * v - b * u) / (R * 0.4), d, s) + 0.02 * R * noise(u * 1.6, v * 1.6, s + 1))
        if (e < 0) return false
        const f = fbm(u / (R * 0.4), v / (R * 0.4), s + 2, 4),
          g = noise(u * 3, v * 3, s + 3)
        put(o, H(hue[0]))
        blend(o, H(hue[1]), 0.4 + 0.7 * f + 0.2 * g)
        o.h =
          high * (0.75 + 0.25 * smooth(0, R * soft, e)) * smooth(-0.3, 0.35, e / Math.max(0.6, soft * 2)) +
          tip[0] * u +
          tip[1] * v +
          grain * (f + 0.6 * g)
        o.rough = rough
        o.shine = clear ? 1.1 : 0.8
        if (clear) {
          const k = smooth(0, R * 0.6, e),
            far = clamp(0.5 + (u + v) / (2.4 * R), 0, 1)
          o.er = clear * far * H(hue[0])[0] * 0.55 * (1.2 - 0.5 * k)
          o.eg = clear * far * H(hue[0])[1] * 0.45 * (1.2 - 0.6 * k)
          o.eb = clear * far * H(hue[0])[2] * 0.35
        }
        return true
      },
    }
}
/** something round or long and round: a seed, a nut, a berry, a bean of any proportion */
function seed(
  s: number,
  { a = 5, b = 4, hue = PLAIN, wrinkle = 0, lines = 0, waist = 0, bend = 0, point = 0, bloom = 0, rough = 0.5, shine = 0.8, split = 0, eye = null, high = 1 }: TasteParams,
): Thing {
    return {
      box: box(a * 2.6 + 4, b * 2.8 + Math.abs(bend) * 2 + 4),
      at(u, v, o) {
        const t = u / a,
          y = v - bend * (1 - t * t)
        if (Math.abs(t) >= 1.08) return false
        const form =
            Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.3)), 0.5) *
            (1 - point * smooth(0, 1, t) * 0.55) *
            (1 - waist * Math.exp(-((t / 0.28) ** 2))),
          out = b * form * (1 + 0.03 * noise(t * 3, v > 0 ? 1 : 2, s))
        if (Math.abs(y) >= out || out < 0.05) return false
        const w = y / out,
          z = Math.sqrt(1 - w * w),
          k = 1 - Math.abs(noise(u / (b * 0.62) + 3, y / (b * 0.42), s + 1)) * 2.1,
          k2 = 1 - Math.abs(noise(u / (b * 0.26), y / (b * 0.2), s + 2)) * 1.8,
          l = Math.sin(w * lines * 3.1416 + 0.5 * noise(t * 2, w, s + 3)),
          f = fbm(u * 1.8, y * 1.8, s + 4, 3)
        put(o, H(hue[0]))
        blend(o, H(hue[1]), 0.35 + 0.5 * f - wrinkle * 0.45 * k + (lines ? 0.35 * l : 0))
        if (bloom) blend(o, [0.42, 0.45, 0.52], bloom * (0.55 + 0.6 * f) * (0.4 + 0.6 * z))
        o.h = 0.3 + b * high * (0.55 + 0.45 * form) * z * (form / 1) + wrinkle * b * 0.2 * (0.7 * k + 0.3 * k2) * z + (lines ? 0.05 * b * l * z : 0)
        o.rough = rough + 0.1 * f
        o.shine = shine
        o.keep = clamp(1 - wrinkle * 0.5 * (1 - clamp(k, 0, 1)), 0.3, 1)
        if (split && Math.abs(y - 0.12 * b * Math.sin(t * 3)) < split * b * form) {
          blend(o, H(eye ?? '#1a0f0a'), 0.85)
          o.h -= 0.35 * b * high
          o.keep = 0.5
        } else if (eye && !split && Math.hypot(t - 0.72, w * 0.5) < 0.22) {
          blend(o, H(eye), 0.8)
          o.h -= 0.08 * b
        }
        return true
      },
    }
}
/** thin things thrown down: hay, grass, tea, threads. `n` of them, bent a little, each its own tone */
function strands(
  s: number,
  { n = 26, long = 30, wide = 0.9, hue = PLAIN, spread = 10, bend = 6, fan = 0.5, flat = 0.4, twist = 0, rough = 0.7, buds = null }: TasteParams,
): Thing {
    const all = Array.from({ length: n }, (_, i) => {
      const q = (k: number): number => hash(i, k, s),
        a = (q(1) - 0.5) * 2 * fan
      return {
        c: Math.cos(a),
        s: Math.sin(a),
        x: (q(2) - 0.5) * spread * 0.9,
        y: (q(3) - 0.5) * spread,
        l: (long * (0.55 + 0.45 * q(4))) / 2,
        b: (q(5) - 0.5) * bend,
        w: wide * (0.65 + 0.7 * q(6)),
        z: i / n,
        t: q(7),
        i,
      }
    })
    return {
      box: box(long + spread + 6, spread * 1.6 + long * Math.sin(Math.min(1.5, fan)) + bend + 6),
      at(u, v, o) {
        let best = -1,
          z0 = -1,
          W = 0,
          L = 0,
          l0 = all[0]
        for (const l of all) {
          const x = (u - l.x) * l.c + (v - l.y) * l.s,
            t = x / l.l
          if (Math.abs(t) > 1) continue
          const y = -(u - l.x) * l.s + (v - l.y) * l.c - l.b * (1 - t * t),
            bud = buds && t > 0.25 ? 1 + 2.2 * Math.abs(Math.sin(x * 1.5 + l.t * 9)) : 1,
            w = (l.w / 2) * bud * Math.pow(1 - Math.abs(t) ** 5, 0.5) * (twist ? 0.7 + 0.5 * Math.sin(x * twist + l.t * 9) : 1)
          if (Math.abs(y) < w && l.z > z0) {
            z0 = l.z
            best = y / w
            W = w
            L = x
            l0 = l
          }
        }
        if (z0 < 0) return false
        const f = noise(L / 5, best * 3, s + l0.i),
          g = noise(L * 1.2, best * 5, s + 40 + l0.i)
        put(o, H(hue[Math.floor(l0.t * hue.length)]), 0.9 + 0.22 * f + 0.1 * g + (flat ? 0.08 * Math.sin(best * 9) : 0))
        if (buds && L / l0.l > 0.25) blend(o, H(buds), 0.85)
        o.h = 0.3 + 3.2 * z0 + W * (flat ? 0.5 : 1) * Math.sqrt(1 - best * best) + 0.05 * g
        o.rough = rough
        o.shine = 0.7
        o.keep = 0.72 + 0.28 * z0
        return true
      },
    }
}
/** what was poured: honey, syrup, cream. It lies thin at its edge and stands where it fell */
function pour(s: number, { R = 13, hue = PLAIN, clear = 0, high = 2, rough = 0.07, rings = 0, thread = 1 }: TasteParams): Poured {
    const edge = (u: number, v: number): number => {
      const a = Math.atan2(v, u)
      return R * (1 + 0.12 * noise(Math.cos(a) * 1.3, Math.sin(a) * 1.3, s) + 0.1 * Math.cos(a - 0.5)) - Math.hypot(u, v * 1.12)
    }
    return {
      edge,
      box: box(R * 2.9),
      at(u, v, o) {
        const e = edge(u, v)
        const yy = v + 1.1 * R - 0,
          tail = thread ? 0.9 + 0.5 * noise(yy / 6, 1, s) - Math.abs(u - 0.62 * R - 1.6 * Math.sin(v / 5.5 + s)) : -1,
          t = tail > 0 && v < 0.2 * R && v > -1.32 * R ? Math.min(tail, (v + 1.32 * R) * 0.6) : -1
        if (e < 0 && t < 0) return false
        const deep = smooth(0, R * 0.45, e),
          dome = e > 0 ? high * Math.pow(clamp(e / (R * 0.55), 0, 1), 0.5) : 0,
          coil = rings ? 0.22 * Math.sin(Math.hypot(u - 0.2 * R, v) * rings) * smooth(R * 0.75, R * 0.2, Math.hypot(u, v)) : 0
        put(o, H(hue[0]))
        blend(o, H(hue[1]), clear ? deep : 0.25 * deep)
        o.h = Math.max(dome + coil, t > 0 ? dome * 0.7 + 1.3 * Math.sqrt(Math.min(1, t / 1.1)) : 0)
        o.rough = rough
        o.shine = 1.2
        if (clear) {
          const far = clamp(0.55 + (u + v) / (2.6 * R), 0, 1),
            rim = Math.exp(-(((e - 1.3) / 1.1) ** 2))
          const k = clear * (0.1 + 0.55 * far * (0.45 + 0.55 * rim))
          o.er = k * H(hue[0])[0]
          o.eg = k * H(hue[0])[1] * 0.95
          o.eb = k * H(hue[0])[2] * 0.9
          o.mix = clamp(0.5 + 0.5 * smooth(0, 3, Math.max(e, t * 3)), 0, 1)
        }
        return true
      },
    }
}
/** bark or paper rolled up: cinnamon */
function quill(s: number, { long = 42, w = 6.4, hue = PLAIN }: TasteParams): Thing {
    return {
      box: box(long + 3, w * 2 + 3),
      at(u, v, o) {
        const e = long / 2 - Math.abs(u) - 0.5 * noise(v * 1.4, u > 0 ? 1 : 2, s) - 0.3
        if (e < 0 || Math.abs(v) > w) return false
        const y = v / w,
          side = y < -0.04 ? (y + 0.52) / 0.48 : (y - 0.48) / 0.52,
          z = Math.sqrt(Math.max(0, 1 - side * side)),
          f = fbm(u / 7, v / 0.5, s, 4),
          g = noise(u / 1.2, v / 0.3, s + 1),
          lip = Math.abs(y + 0.04 + 0.03 * noise(u / 9, 1, s + 2))
        put(o, H(hue[0]))
        blend(o, H(hue[1]), 0.35 + 0.7 * f + 0.2 * g)
        if (lip < 0.05) {
          blend(o, H('#3a1a0c'), 0.8)
          o.keep = 0.4
        }
        o.h = 0.4 + w * 0.62 * z + 0.12 * f
        o.rough = 0.75
        o.shine = 0.5
        return true
      },
    }
}
/** a slice of something baked or grown: toast, biscuit, peel, mushroom, leaf of mint */
function slice(
  s: number,
  { w = 28, h = 24, hue = PLAIN, crust = null, high = 5, pores = 0, shape = 'square', rough = 0.85, curl = 0, veins = 0 }: TasteParams,
): Thing {
    return {
      box: box(w + 3, h + 3),
      at(u, v, o) {
        const x = u / (w / 2),
          y = v / (h / 2)
        let e: number
        if (shape === 'round') e = 1 - Math.hypot(x, y)
        else if (shape === 'leaf')
          e = Math.pow(Math.max(0, 1 - Math.abs(x) ** 1.7), 0.8) * (1 - 0.35 * x) * (0.9 + 0.1 * Math.abs(Math.sin(u * 1.5))) - Math.abs(y)
        else if (shape === 'cap')
          e =
            Math.min(1 - Math.hypot(x, (y + 0.15) * 1.25), 9) > 0 && y < 0.18
              ? 1 - Math.hypot(x, (y + 0.15) * 1.25)
              : y > 0 && y < 0.95
                ? 0.3 + 0.05 * y - Math.abs(x)
                : -1
        else e = 1 - Math.pow(Math.pow(Math.abs(x), 5) + Math.pow(Math.abs(y), 5), 0.2)
        e = (e * Math.min(w, h)) / 2 + 0.35 * noise(u / 2.4, v / 2.4, s)
        if (e < 0 || Math.abs(x) > 1 || Math.abs(y) > 1) return false
        const f = fbm(u / 4, v / 4, s + 1, 4),
          c = cells(u / 1.9, v / 1.9, s + 2),
          hole = pores ? smooth(0.46, 0.18, c.a) * (c.id < pores ? 1 : 0) * smooth(0.4, 1.6, e) : 0
        put(o, H(hue[0]))
        blend(o, H(hue[1]), 0.35 + 0.7 * f)
        if (crust) blend(o, H(crust), smooth(2.6, 0.5, e + 0.6 * f))
        let ve = 0
        if (veins) {
          const k = (Math.abs(y) * h) / 2,
            q = (u - k * 0.8) / 2.6
          ve = Math.max(smooth(0.35, 0.1, k), smooth(0.13, 0.03, Math.abs(q - Math.round(q))) * 0.7)
          blend(o, H(hue[1]), ve * 0.8)
        }
        o.h = high * smooth(-0.6, 1.2, e) + 0.35 * f - 1.5 * hole + curl * x * x + (veins ? 0.35 * noise(u / 1.7, v / 1.7, s + 5) - 0.35 * ve : 0)
        o.keep = 1 - 0.55 * hole
        o.rough = rough
        o.shine = 0.6
        return true
      },
    }
}

/** A maker: the piece numbered `k` of a row, from the answer's seed.
 *  `long` pieces are laid side by side, not round a middle. */
interface Maker {
  make(seed: number, p: TasteParams, k: number): Thing | Poured
  readonly long?: boolean
}

const each = (make: (s: number, p: TasteParams) => Thing | Poured): Maker['make'] => (seed, p, k) => make(seed + k * 31, p)

/** Every maker a row can name with `kind`. */
export const MAKERS: Readonly<Record<string, Maker>> = {
  plank: { make: each((s, p) => cedar(s, p.long ?? 42, p.wide ?? 17, 1.4, p.hue, p.char ?? 0)), long: true },
  mound: { make: each((s, p) => cocoa(s, p.R ?? 12, p.hue, p.coarse ?? 1, p.gloss ?? 0)) },
  shard: { make: each(shard) },
  seed: { make: each(seed) },
  strands: { make: each(strands) },
  pour: { make: each(pour) },
  quill: { make: each(quill), long: true },
  slice: { make: each(slice) },
  bean: { make: (s, _p, k) => bean(s + k, k % 3 !== 1) },
}

/** One piece placed by hand: millimetres about the middle. */
export interface TastePiece {
  readonly kind: string
  readonly p?: TasteParams
  readonly x: number
  readonly y: number
  readonly turn?: number
}

/** A flavour's row: what is laid for it. */
export interface TasteRow {
  /** An arrangement of things.ts, by name. */
  readonly is?: string
  /** Or n pieces of the maker named by kind, reach mm from the middle. */
  readonly kind?: string
  readonly n?: number
  readonly p?: TasteParams
  readonly reach?: number
  /** Or pieces placed by hand. */
  readonly lay?: readonly TastePiece[]
  /** How large it is laid: 1 is true to life. */
  readonly size?: number
  /** Laid this many millimetres lower in its room. */
  readonly drop?: number
}

/** What is laid for a flavour, from a seed: millimetres about its middle.
 *  Null where the row names nothing that can be made. */
export function taste(row: TasteRow, seed: number): Arrangement | null {
  if (row.is) return specimens(row.is, seed)
  const lay: Placed[] = []
  const casts: Cast[] = []
  const piece = (kind: string, p: TasteParams, a: number, b: number, turn: number, k: number): boolean => {
    const maker = MAKERS[kind]
    if (!maker) return false
    const o = maker.make(seed, p, k)
    if ('edge' in o && p.clear) {
      const q = H((p.hue ?? PLAIN)[0])
      const clear = p.clear
      casts.push({
        x: a,
        y: b,
        reach: 30,
        fn: (u, v) => {
          const e = o.edge(u - 2, v - 2.4)
          if (e < 0) return null
          const z = smooth(0, 2.5, e) * 0.24 * clear
          return [z * q[0] * 1.3, z * q[1] * 1.3, z * q[2] * 1.3]
        },
      })
    }
    lay.push([o, a, b, { turn }])
    return true
  }
  if (row.lay) {
    row.lay.forEach((l, i) => piece(l.kind, l.p ?? {}, l.x, l.y, l.turn ?? 0, i))
  } else if (row.kind) {
    const maker = MAKERS[row.kind]
    if (!maker) return null
    const n = row.n ?? 1
    const p = row.p ?? {}
    const reach = row.reach ?? 9
    const r = rng(seed ^ 0x77)
    const at = r() * 6.28
    for (let i = 0; i < n; i++) {
      if (n === 1) {
        piece(row.kind, p, 0, 0, (r() - 0.5) * 0.5 - 0.1, 0)
        break
      }
      const a = n === 2 ? (i ? 0.35 : 3.5) + (r() - 0.5) * 0.4 : at + (i / n) * 6.28 + (r() - 0.5) * 0.7
      const d = reach * (n > 5 ? Math.sqrt((i + 0.4) / n) * 1.05 : 1)
      // chance is drawn in this order whatever the maker, so a seed lays one way
      const x = maker.long ? (r() - 0.5) * 4 : Math.cos(a) * d * 1.15
      const y = maker.long ? (i ? 1 : -1) * reach * 0.85 : Math.sin(a) * d * 0.68
      const turn = maker.long ? (r() - 0.5) * 0.4 : r() * 6.28
      piece(row.kind, p, x, y, turn, i)
    }
  }
  if (!lay.length) return null
  // how much room they take: every piece's own box, turned, about the middle
  let wide = 0
  let tall = 0
  for (const [thing, x, y, how] of lay) {
    const c = Math.abs(Math.cos(how?.turn ?? 0))
    const s = Math.abs(Math.sin(how?.turn ?? 0))
    const w = (thing.box[2] - thing.box[0]) / 2
    const h = (thing.box[3] - thing.box[1]) / 2
    wide = Math.max(wide, Math.abs(x) + w * c + h * s)
    tall = Math.max(tall, Math.abs(y) + w * s + h * c)
  }
  return { wide: wide * 2, tall: tall * 2, lay, casts }
}
