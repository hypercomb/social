// revolucionstyle.com/decor/kit/parts/drawn/ends.ts
//
// THE TWO ENDS OF A CIGAR, seen three-quarters: the head as it was cut, the
// foot as it was packed and lit. A small solid found by walking the ray
// down to it, laid on the sheet like any other thing: `{ box, at }`. The end
// looks to the right and toward us; the rest runs off to the left.
//
// NOTHING HERE KNOWS AN ANSWER'S NAME. How a cut is made, how a light went,
// how tight the draw and which leaves the filler holds come in as their
// rows (`cut-pictures.json`, `light-pictures.json`, …): a new cut is a row.
//
// Pure: numbers in, numbers out. Lengths in millimetres.

import { clamp, smooth, mix, noise, fbm, cells, hash, hex, type Rgb } from './chance.js'
import { leafAt, girth, type OpenedLeaf } from './roll.js'
import type { Thing, ThingPoint } from './table.js'

/** How a head was cut (a cut's row). One of `off`, `wedge`, `hole`. */
export interface CutShape {
  /** A straight cut: how many millimetres came off. */
  readonly off?: number
  /** A trough straight across the cap. */
  readonly wedge?: { readonly half: number; readonly slope: number; readonly deep: number }
  /** A round hole into the cap: its radius and how deep. */
  readonly hole?: { readonly wide: number; readonly deep: number }
  /** How far down the hole or trough goes dark, and where it starts. */
  readonly well?: number
  readonly lip?: number
}

/** How a foot took the flame (a light's row). */
export interface FootLight {
  /** How black the face is, how much ash lies on it, how much still glows. */
  readonly char: number
  readonly ash: number
  readonly fire: number
  /** The char comes in patches, this much. */
  readonly patch?: number
  /** One side caught late, this much. */
  readonly late?: number
  /** The rim blacker than the middle, this much. */
  readonly rim?: number
  /** How far up the side the wrapper blackened (mm), and how unevenly. */
  readonly run: number
  readonly runPatch?: number
  readonly runLate?: number
}

/** The three filler leaves by what they do (volado, seco, ligero), as
 *  written colours: a strength's row. */
export type Filler = readonly [string, string, string]

/** The filler nobody has said the strength of. */
export const MEDIUM_FILLER: Filler = ['#a07445', '#865a35', '#6d482b']

export interface EndOptions {
  readonly leaf: OpenedLeaf
  readonly ring?: number
  readonly seed?: number
  readonly turn?: number
  readonly end: 'head' | 'foot'
  readonly cut?: CutShape | null
  /** 0 loose .. 1 tight. */
  readonly pack?: number
  readonly filler?: Filler
  readonly light?: FootLight | null
  /** How far it leans to us, radians. */
  readonly tip?: number
  /** How much of its body is shown, millimetres. */
  readonly long?: number
  readonly shift?: number
}

/** An end is a thing that knows how thick it is. */
export interface End extends Thing {
  readonly R: number
}

const cutFace = { r: 0, g: 0, b: 0, h: 0, gap: 0 }

/** The bunch cut across: thin leaves folded into one another, a little air
 *  between. `pack` 0 loose .. 1 tight; (p, q) millimetres from the middle.
 *  Answers one record, the same every time. */
export function bunch(p: number, q: number, seed: number, tone: readonly Rgb[], pack = 0.6): typeof cutFace {
  const f = cutFace
  // each leaf of the bunch, folded and pressed against the next, cut across: thin lines lying in slow waves, no two the same brown
  const big = noise(p / 5.2, q / 5.2, seed + 1)
  const mid = noise(p / 2.1, q / 2.1, seed + 2)
  const a = 1.9 * big + 1.1 * mid + (seed % 7)
  const wx = p + 0.9 * noise(p / 2.6, q / 2.6 + 5, seed + 3)
  const wy = q + 0.9 * noise(p / 2.6 + 9, q / 2.6, seed + 4)
  const c = cells(wx / 2.7, wy / 2.7, seed + 5, 0.9)
  const cid = c.id
  const cedge = c.b - c.a
  const turn = a + (cid - 0.5) * 2.4
  const cu = cid * 31
  const across = -Math.sin(turn) * wx + Math.cos(turn) * wy + 0.16 * noise(wx / 1.9, wy / 1.9, seed + 6) + 0.08 * noise(wx / 0.5, wy / 0.5, seed + 7)
  const thick = 0.46 + 0.5 * cid
  const k = across / thick + cu
  const i = Math.floor(k)
  const e = Math.abs(k - i - 0.5) * 2
  const id = hash(i, Math.floor(cid * 997), seed + 8)
  const slack = 1 - pack
  const seam =
    smooth(0.8 - 0.3 * slack * hash(i, 3, seed + 9), 1.02, e) * (0.12 + 0.88 * smooth(-0.3, 0.4, noise(wx / 1.2, wy / 1.2 + i, seed + 10)))
  const fold = smooth(0.13, 0.0, cedge) * (0.4 + 0.6 * smooth(-0.3, 0.3, noise(p, q, seed + 17)))
  const pit = smooth(0.8 - 0.5 * slack, 1.0 - 0.34 * slack, 0.5 + 0.62 * noise(p / 1.5, q / 1.5, seed + 11) + 0.2 * noise(p / 0.4, q / 0.4, seed + 12))
  const gap = clamp(Math.max(seam * (0.55 + 0.35 * slack) * (0.3 + 0.7 * hash(i, 6, seed + 19)), fold * 0.72, pit * 0.95), 0, 1)
  const t = tone[Math.min(2, Math.floor(hash(Math.floor(cid * 997), i >> 1, seed + 18) * 3))]
  const k2 =
    0.56 +
    0.18 * id +
    0.2 * (cid - 0.5) +
    0.13 * noise(across * 6, wx / 1.6 + wy / 2, seed + 20) +
    0.2 * fbm(p * 2.2, q * 2.2, seed + 14, 3) +
    0.12 * noise(p * 8, q * 8, seed + 15)
  const deep = 1 - 0.9 * gap
  f.r = t[0] * k2 * deep
  f.g = t[1] * k2 * deep * 0.97
  f.b = t[2] * k2 * deep * 0.95
  f.gap = gap
  f.h = 0.16 * (id - 0.5) + 0.12 * (cid - 0.5) + 0.05 * fbm(p * 1.6, q * 1.6, seed + 16, 3) - 0.3 * gap
  return f
}

const BARE_LEAF = [0.2, 0.12, 0.06]

/** One end of a cigar. */
export function endOf(o: EndOptions): End {
  const R = ((o.ring ?? 50) / 128) * 25.4
  const seed = o.seed ?? 1
  const tip = o.tip ?? 0.82
  const long = o.long ?? 34
  const c = Math.cos(tip)
  const s = Math.sin(tip)
  const head = o.end !== 'foot'
  const cut = head ? (o.cut ?? null) : null
  const turn = o.turn ?? 0
  const maps = o.leaf
  const light = o.light ?? null
  const pack = o.pack ?? 0.62
  const tone = (o.filler ?? MEDIUM_FILLER).map(hex)
  const HEADAT = 0.8 * R
  const straight = cut?.off != null
  const wedge = cut?.wedge
  const hole = cut?.hole
  // the cigar's own space: x along it toward the end (0 at the end), p across, q up and over
  const cutAt = straight ? -(cut?.off ?? 0) : 9
  const whole = (x: number, p: number, q: number): number => {
    const r = Math.hypot(p, q)
    if (!head) return Math.max(r - R, x)
    if (x > 0) return Math.max(0.03, Math.hypot(x, Math.max(0, r - 0.5 * R)))
    return (r - girth(100 + x, 100, R, {}) * R) * (x > -HEADAT ? 0.62 : 1)
  }
  /** Negative inside. */
  const solid = (x: number, p: number, q: number): number => {
    let d = whole(x, p, q)
    if (!head) return d
    if (straight) d = Math.max(d, x - cutAt - 0.05 * noise(p, q, seed + 3))
    if (wedge) d = Math.max(d, -Math.max((Math.abs(p) - wedge.half - x * wedge.slope) * 0.85, -wedge.deep - x))
    if (hole) d = Math.max(d, -Math.max(Math.hypot(p, q) - hole.wide, -hole.deep - x))
    return d
  }
  const half = R * 1.02
  const far = long * c + R * s
  const flat = !head || straight
  // screen u right, v down, z to us. axis = (c, 0, s); q-axis = (-s, 0, c); p-axis = (0, 1, 0)
  return {
    box: [-long * c - R * s, -half - 0.4, R * s + 1.5, half + 0.4],
    R,
    at(u, v, out, mm) {
      if (Math.abs(v) > half) return false
      let z = R * c + 1.2
      let hit = false
      let x = 0
      let q = 0
      let was = z
      for (let i = 0; i < 90; i++) {
        x = u * c + z * s
        q = -u * s + z * c
        const d = solid(x, v, q)
        if (d < 0.004) {
          hit = true
          if (d < -0.02) {
            let a = was
            let b = z
            for (let k = 0; k < 16; k++) {
              z = (a + b) / 2
              if (solid(u * c + z * s, v, -u * s + z * c) < 0) b = z
              else a = z
            }
            z = a
            x = u * c + z * s
            q = -u * s + z * c
          }
          break
        }
        was = z
        z -= Math.max(0.012, d * 0.7)
        if (z < -far * 2) return false
      }
      if (!hit || x < -long) return false
      const e = 0.03
      const d0 = solid(x, v, q)
      const nx = solid(x + e, v, q) - d0
      const np = solid(x, v + e, q) - d0
      const nq = solid(x, v, q + e) - d0
      const m = Math.hypot(nx, np, nq) || 1
      let a = nx / m
      let b = np / m
      let g = nq / m
      const r = Math.hypot(v, q)
      const prof = head ? (x < 0 ? girth(100 + x, 100, R, {}) * R : 0) : R
      const face = head ? whole(x, v, q) < -0.07 : x > -0.03
      const ang = Math.atan2(v, q) + turn
      if (face) {
        const fp = flat ? v : v * 0.6 + x * 0.35
        const fq = flat ? q : q * 0.9 + x * 0.8
        const w = bunch(fp, fq, seed + 20, tone, pack)
        out.r = w.r
        out.g = w.g
        out.b = w.b
        const h0 = w.h
        const gap = w.gap
        const E = 0.12
        const h1 = bunch(fp + E, fq, seed + 20, tone, pack).h
        const h2 = bunch(fp, fq + E, seed + 20, tone, pack).h
        b -= clamp((h1 - h0) / E, -0.7, 0.7) * 0.7
        g -= clamp((h2 - h0) / E, -0.7, 0.7) * 0.7
        const well = !flat ? smooth(0.2, cut?.well ?? 6, (prof - r) * 0.5 - x - (cut?.lip ?? 0.5)) : 0
        out.keep = (1 - 0.35 * gap) * (1 - 0.72 * well)
        out.rough = 0.92
        out.shine = 0.25
        // binder and wrapper stand as two thin rounds at the edge
        if (flat) {
          const rim = head ? prof - r : R - r
          const wr = smooth(0.34, 0.26, rim)
          const bi = smooth(0.8, 0.7, rim) * (1 - wr)
          const line = Math.max(smooth(0.05, 0.0, Math.abs(rim - 0.36)), smooth(0.05, 0, Math.abs(rim - 0.8)) * 0.7)
          const l = maps ? leafAt(maps, ang / 6.2832, 20, mm) : BARE_LEAF
          out.r = mix(mix(out.r, 0.2, bi), l[0] * 0.75, wr) * (1 - 0.5 * line)
          out.g = mix(mix(out.g, 0.115, bi), l[1] * 0.75, wr) * (1 - 0.5 * line)
          out.b = mix(mix(out.b, 0.055, bi), l[2] * 0.75, wr) * (1 - 0.5 * line)
        }
        if (!head && light) {
          const k = lit(light, gap, r, R, ang - turn, v, q, out, seed)
          const n = 0.75 * k
          b += (np / m - b) * n - 0.35 * k * (fbm(v / 0.9 + 0.1, q / 0.9, seed + 56, 4) - fbm(v / 0.9 - 0.1, q / 0.9, seed + 56, 4)) * 3
          g += (nq / m - g) * n - 0.35 * k * (fbm(v / 0.9, q / 0.9 + 0.1, seed + 56, 4) - fbm(v / 0.9, q / 0.9 - 0.1, seed + 56, 4)) * 3
        }
      } else {
        const back = Math.max(0, -x)
        const edge = 6.7 + 0.22 * noise(v / 3, q / 3, seed + 60)
        const patch = head && r < edge
        const l = patch
          ? leafAt(maps, 0.31 + (v * 0.8 + q * 0.6) / 62.3, 40 + v * 0.6 - q * 0.8, mm, 1)
          : leafAt(maps, (ang + (o.shift ?? 0)) / 6.2832, head ? Math.max(1.3, back) : 90 - back, mm, 1.4)
        const calm = clamp(prof / R, 0, 1)
        out.r = l[0]
        out.g = l[1]
        out.b = l[2]
        out.keep = l[5]
        out.rough = l[6]
        out.shine = l[7]
        if (head) {
          const k = 1 - 0.3 * smooth(0.14, 0.02, Math.abs(r - edge))
          out.r *= k
          out.g *= k
          out.b *= k
        }
        const ca = q / (r || 1)
        const sa = v / (r || 1)
        const k = 0.9 * smooth(0.1, 0.5, calm)
        b += l[3] * k * ca
        g -= l[3] * k * sa
        a += l[4] * k
        if (!head && light) {
          const run =
            light.run +
            (light.runPatch ? light.runPatch * Math.max(0, noise(ang * 1.5, 2, seed + 41) * 1.6) : 0) +
            (light.runLate ? light.runLate * Math.exp(-(((ang - turn + 0.75) / 0.6) ** 2)) : 0)
          const y = back + 0.6 * noise(ang * 7, back, seed + 42) + 0.25 * noise(ang * 23, back * 3, seed + 43)
          const black = smooth(run, run * 0.35, y)
          const brown = smooth(run * 2.4 + 1, run * 0.6, y)
          const kk = Math.exp(-1.3 * brown)
          out.r = mix(out.r * kk, 0.018, black)
          out.g = mix(out.g * kk, 0.0155, black)
          out.b = mix(out.b * kk, 0.014, black)
          out.rough = mix(out.rough, 0.85, black)
          out.shine *= 1 - 0.7 * black
        }
        if (straight && -(x - cutAt) < 0.3) {
          out.r = mix(out.r, 0.2, 0.4)
          out.g = mix(out.g, 0.12, 0.4)
          out.b = mix(out.b, 0.06, 0.4)
        }
      }
      const m2 = Math.hypot(a, b, g) || 1
      a /= m2
      b /= m2
      g /= m2
      out.given = true
      out.nx = a * c - g * s
      out.ny = b
      const nz = a * s + g * c
      if (nz < 0.05) {
        const f2 = Math.sqrt((1 - 0.0025) / Math.max(1e-6, out.nx * out.nx + out.ny * out.ny))
        out.nx *= f2
        out.ny *= f2
      }
      out.h = Math.max(0.05, z + R * 1.05 + 2)
      return true
    },
  }
}

/** The foot once it has been lit, by how it went. Answers how charred. */
function lit(light: FootLight, gap: number, r: number, R: number, a: number, p: number, q: number, o: ThingPoint, seed: number): number {
  const n = fbm(p / 3.1, q / 3.1, seed + 51, 3)
  const fine = noise(p * 2.4, q * 2.4, seed + 52)
  const side = Math.cos(a + 0.75)
  const base =
    light.char +
    (light.patch ? light.patch * noise(p / 4.6, q / 4.6, seed + 53) : 0) -
    (light.late ? light.late * smooth(0.05, 0.8, (side * r) / R + 0.35 * n) : 0)
  const char = clamp(
    base + 0.22 * n + (light.rim ? light.rim * (0.3 * smooth(0.55 * R, 0.95 * R, r) - 0.25 * smooth(0.7 * R, 0, r)) : 0.1),
    0,
    1,
  )
  const ash = clamp(light.ash * 1.5 * smooth(-0.35, 0.45, n + 0.3 * fine) * smooth(0.45, 0.9, char) * (1 - 0.45 * gap), 0, 1)
  const fire =
    light.fire * smooth(0.4, 0.95, gap) * smooth(-0.05, 0.5, noise(p / 2.4, q / 2.4, seed + 54)) * smooth(0.6, 0.95, char) * smooth(0.98 * R, 0.8 * R, r)
  const dark = 0.03 * (1 - 0.7 * gap) * (1 + 0.5 * fine)
  o.r = mix(o.r * (1 - 0.6 * char), dark, char * 0.94)
  o.g = mix(o.g * (1 - 0.66 * char), dark * 0.9, char * 0.94)
  o.b = mix(o.b * (1 - 0.68 * char), dark * 0.84, char * 0.94)
  const t = 0.31 + 0.1 * n + 0.08 * fbm(p * 1.4, q * 1.4, seed + 55, 4) + 0.03 * fine
  o.r = mix(o.r, t, ash * 0.96)
  o.g = mix(o.g, t * 0.965, ash * 0.96)
  o.b = mix(o.b, t * 0.91, ash * 0.96)
  o.er = fire * 0.62
  o.eg = fire * 0.105
  o.eb = fire * 0.011
  o.rough = 0.95
  o.shine = 0.15
  return char
}
