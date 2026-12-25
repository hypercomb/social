// revolucionstyle.com/decor/kit/parts/drawn/roll.ts
//
// A CIGAR LYING ON THE SHEET, seen from straight above: foot at u = 0, head
// at u = its length. It wears a leaf (three pictures opened to numbers), a
// band of our own print, how it burned and how it was cut.
//
// NOTHING HERE KNOWS AN ANSWER'S NAME. What a shape, a burn or a first
// light is comes in as its row (`<word>-pictures.json`): a new burn is a
// row, never a line here.
//
// Pure: numbers in, numbers out. Lengths in millimetres.

import { clamp, smooth, mix, noise, fbm, cells, hash, hex, lin } from './chance.js'
import type { Thing, ThingPoint } from './table.js'

const TO = new Float32Array(256).map((_, i) => lin(i))

interface LeafLevel {
  readonly W: number
  readonly H: number
  readonly d: Float32Array
}

/** A leaf opened to numbers, with smaller and smaller copies ready. */
export interface OpenedLeaf {
  readonly levels: readonly LeafLevel[]
  /** How long a roll it was grown for, millimetres. */
  readonly lengthMm: number
  /** How far round that roll is, millimetres. */
  readonly roundMm: number
}

/** A leaf's three pictures as RGBA bytes, all `W` by `H`. */
export interface LeafBytes {
  readonly W: number
  readonly H: number
  readonly colour: Uint8ClampedArray | Uint8Array
  readonly normal: Uint8ClampedArray | Uint8Array
  readonly surface: Uint8ClampedArray | Uint8Array
  /** The ring gauge it was grown for, 64ths of an inch. */
  readonly ring?: number
  /** The length it was grown for, millimetres. */
  readonly length?: number
  /** Its colour is multiplied by this, in linear light. */
  readonly tint?: readonly [number, number, number]
  /** Added to its roughness. */
  readonly rougher?: number
  /** Its shine is multiplied by this. */
  readonly shine?: number
}

/** A leaf's three pictures opened to numbers. */
export function openLeaf({ W, H, colour, normal, surface, ring = 50, length = 124, tint = [1, 1, 1], rougher = 0, shine = 1 }: LeafBytes): OpenedLeaf {
  const n = W * H
  const first = new Float32Array(n * 8)
  for (let i = 0; i < n; i++) {
    const a = i * 8
    const b = i * 4
    first[a] = TO[colour[b]] * tint[0]
    first[a + 1] = TO[colour[b + 1]] * tint[1]
    first[a + 2] = TO[colour[b + 2]] * tint[2]
    first[a + 3] = normal[b] / 127.5 - 1
    first[a + 4] = normal[b + 1] / 127.5 - 1
    first[a + 5] = surface[b] / 255
    first[a + 6] = Math.min(1, Math.max(0.02, surface[b + 1] / 255 + rougher))
    first[a + 7] = (surface[b + 2] / 128) * shine
  }
  const levels: LeafLevel[] = [{ W, H, d: first }]
  while (levels.length < 6) {
    const l = levels[levels.length - 1]
    const w = l.W >> 1
    const h = l.H >> 1
    if (w < 1 || h < 1) break
    const d = new Float32Array(w * h * 8)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 8; c++) {
          const o = (y * 2 * l.W + x * 2) * 8 + c
          d[(y * w + x) * 8 + c] = 0.25 * (l.d[o] + l.d[o + 8] + l.d[o + l.W * 8] + l.d[o + l.W * 8 + 8])
        }
    levels.push({ W: w, H: h, d })
  }
  return { levels, lengthMm: length, roundMm: ((Math.PI * ring) / 64) * 25.4 }
}

const got = new Float32Array(8)
const part = new Float32Array(8)

function read(levels: readonly LeafLevel[], round: number, along: number, texels: number, to: Float32Array): Float32Array {
  let l = 0
  while (l < levels.length - 1 && levels[l].W > texels * 1.35) l++
  const { W, H, d } = levels[l]
  const x = (round - Math.floor(round)) * W - 0.5
  const y = clamp(along * H - 0.5, 0, H - 1.001)
  const i = Math.floor(x)
  const j = y | 0
  const fx = x - i
  const fy = y - j
  const i0 = (i + W) % W
  const i1 = (i + 1) % W
  const a = (j * W + i0) * 8
  const b = (j * W + i1) * 8
  const c = a + W * 8
  const e = b + W * 8
  const A = (1 - fx) * (1 - fy)
  const B = fx * (1 - fy)
  const C = (1 - fx) * fy
  const E = fx * fy
  for (let k = 0; k < 8; k++) to[k] = d[a + k] * A + d[b + k] * B + d[c + k] * C + d[e + k] * E
  return to
}

/** The leaf at `round` turns and `fromHead` mm; `mm` a pixel along, `lean`
 *  how much more of it a pixel holds round the roll. Answers one record,
 *  the same every time: colour (0..2), lean (3, 4), how much light reaches
 *  in (5), roughness (6), shine (7). */
export function leafAt(leaf: OpenedLeaf, round: number, fromHead: number, mm: number, lean = 1): Float32Array {
  const along = Math.abs(1 - fromHead / leaf.lengthMm)
  const texels = leaf.roundMm / mm
  const n = lean > 3.2 ? 5 : lean > 1.5 ? 3 : 1
  if (n === 1) return read(leaf.levels, round, along, texels, got)
  got.fill(0)
  const step = (mm * lean) / leaf.roundMm / n
  for (let q = 0; q < n; q++) {
    read(leaf.levels, round + (q - (n - 1) / 2) * step, along, texels, part)
    for (let k = 0; k < 8; k++) got[k] += part[k] / n
  }
  return got
}

/** How a shape's head and foot are made (a vitola's row). */
export interface Shape {
  /** A pointed head: how long the point is, how it bows, how blunt its tip. */
  readonly taper?: number
  readonly bow?: number
  readonly blunt?: number
  /** A swollen middle and a closed foot. */
  readonly belly?: boolean
  /** A flat, low head. */
  readonly low?: boolean
  /** A twist of leaf at the head. */
  readonly twist?: boolean
}

/** Girth at u, 0..1 of the full radius. */
export function girth(u: number, L: number, R: number, how: Shape = {}): number {
  let r = 1
  const x = L - u
  if (x <= 0) return 0
  if (how.taper) {
    const T = how.taper
    const b = how.blunt ?? 1
    if (x < T) {
      const s = (x + b * 0.55) / (T + b * 0.55)
      r = 1 - Math.pow(1 - s, how.bow ?? 2)
      const c = b * 1.5
      if (x < c) r *= Math.sqrt(1 - (1 - x / c) ** 2)
    }
  } else {
    const head = R * (how.low ? 0.58 : 0.8)
    const q = 1 - x / head
    if (q > 0) r = Math.pow(1 - Math.pow(Math.min(q, 0.9999), how.low ? 3.0 : 2.3), 0.46)
  }
  if (how.belly) {
    r *= 1 - 0.1 * smooth(L * 0.42, 0, u) - 0.05 * smooth(L * 0.5, L * 0.75, u)
    const q = clamp(u / 21, 0, 1)
    r *= 0.37 + 0.63 * Math.pow(Math.sin((q * Math.PI) / 2), 0.95)
  }
  return r
}

/** How a burn runs (a burn's row), millimetres: `run` one side ahead,
 *  `sway` broad, `lobes` smaller, `rag` its own tremble, `char` how broad
 *  its black line, `relit` how many old lines it left, `ember` how alive. */
export interface Burn {
  readonly rag: number
  readonly sway?: number
  readonly lobes?: number
  readonly run?: number
  readonly side?: number
  readonly char?: number
  readonly relit?: number
  readonly ember?: number
}

/** The plain burn, where nobody says another. */
export const EVEN_BURN: Burn = { rag: 1, sway: 0.45 }

/** Where the fire stands round the roll: millimetres ahead at angle `a`. */
export function fireLine(b: Burn, seed: number): (a: number) => number {
  const p = hash(1, 2, seed) * 6.28
  const q = hash(3, 4, seed) * 6.28
  const run = b.run ?? 0
  const sway = b.sway ?? 0
  const lobes = b.lobes ?? 0
  return a => {
    let x = sway * (0.7 * Math.sin(a + p) + 0.3 * Math.sin(2 * a + q))
    if (run) {
      const f = Math.cos((a - (b.side ?? 0.35)) / 2) ** 2
      x += run * (Math.pow(f, 3.4) - 0.24) + 0.5 * noise(a * 2.2, 1, seed + 8)
    }
    const c = Math.cos(a)
    const s = Math.sin(a)
    x += lobes * (0.8 * noise(c * 1.3 + 4, s * 1.3, seed + 7) * 1.6 + 0.35 * noise(c * 3 + 1, s * 3, seed + 9))
    return (
      x +
      b.rag *
        (0.34 * noise(c * 4, s * 4, seed + 3) +
          0.15 * noise(c * 11, s * 11, seed + 4) +
          0.075 * noise(c * 31, s * 31, seed + 5) +
          0.035 * noise(c * 90, s * 90, seed + 6))
    )
  }
}

/** One lick the flame left on the wrapper: where round the roll (radians),
 *  how wide, how far up (mm) and how dark. */
export interface Lick {
  readonly at: number
  readonly wide: number
  readonly long: number
  readonly much: number
}

/** What the flame left on the wrapper at the first light (a light's row). */
export interface Scorch {
  readonly licks?: readonly Lick[]
  /** An even browning all round: how far up (mm) and how dark. */
  readonly toast?: { readonly long: number; readonly much: number }
}

/** The fire on a roll. */
export interface Fire {
  /** Where the fire stands, millimetres from the foot. */
  readonly at: number
  readonly burn: Burn
  /** How long the ash is, millimetres. */
  readonly ash?: number
  readonly light?: Scorch | null
  readonly ember?: number
  /** Paler ash, 0..1 more. */
  readonly pale?: number
}

/** One of our own band prints. */
export interface Print {
  readonly ground: string
  readonly edge: string
  readonly wide: number
  readonly swell: number
  readonly rings: number
  readonly rays: number
}

/** A band on a roll. */
export interface Band {
  /** Its middle, millimetres from the foot. */
  readonly at: number
  readonly print?: string
  readonly look?: Print
  /** How far round its face is turned, radians. */
  readonly face?: number
}

export interface RollOptions {
  /** The leaf it wears. Null: the leaf was not told, so it is not made up. */
  readonly leaf: OpenedLeaf | null
  readonly length?: number
  readonly ring?: number
  readonly how?: Shape
  readonly seed?: number
  /** Which side is up, radians. */
  readonly turn?: number
  /** Null while unlit. */
  readonly fire?: Fire | null
  readonly band?: Band | null
  /** A straight cut: how many millimetres came off the head. */
  readonly cut?: number | null
  /** The leaf turned round the roll, radians. */
  readonly shift?: number
}

/** A roll is a thing that knows how long and how thick it is. */
export interface Roll extends Thing {
  readonly L: number
  readonly R: number
}

const DARK = hex('#6b6660')
const MID = hex('#a19c94')
const PALE = hex('#c6c1b7')

const skin = { tone: 0, high: 0, crack: 0, speck: 0 }
const CRACKS: readonly (readonly [number, number, number])[] = [[3.4, 0.62, 21], [1.7, 0.74, 22]]

/** Ash at `s` mm round and `x` mm along: tone 0..1 and how high it stands
 *  (mm). Close dull layers, dust, very few cracks. */
function ashSkin(s: number, x: number, seed: number): typeof skin {
  const w = x + 0.55 * noise(s / 8, x / 9, seed + 1) + 0.16 * noise(s / 1.9, x / 2.2, seed + 2) + 0.05 * noise(s / 0.5, x / 0.6, seed + 3)
  const ply = fbm(s / 6.5, w / 0.62, seed + 4, 3, 0.6)
  const leafy = noise(s / 3.4, w / 1.9, seed + 5)
  const cloud = fbm(s / 7, x / 6, seed + 6, 3)
  const dust = fbm(s * 1.7, x * 2.1, seed + 7, 4, 0.72)
  const grit = noise(s * 9, x * 9, seed + 8)
  // where a layer has let go: a short hair of dark lying round the roll, one here and there
  let crack = 0
  for (const [gap, rare, k] of CRACKS) {
    const q = w / gap
    const i = Math.floor(q)
    const turnAt = s / 7.5 + hash(i, 1, seed + k) * 9
    const j = Math.floor(turnAt)
    const f = turnAt - j
    if (hash(i, j, seed + k + 4) < rare) continue
    const mid =
      0.5 +
      0.3 * (hash(i, j, seed + k + 1) - 0.5) +
      (0.24 * noise(s / 2.2, i, seed + k + 2) + 0.09 * noise(s / 0.55, i, seed + k + 3)) / Math.sqrt(gap)
    const long = 0.12 + 0.34 * hash(i, j, seed + k + 5)
    const tail = smooth(long, long * 0.35, Math.abs(f - 0.5))
    const d = Math.abs(q - i - mid) * gap
    crack = Math.max(crack, smooth(0.075, 0.02, d) * tail * (0.45 + 0.55 * hash(i, j, seed + k + 6)))
  }
  skin.crack = crack
  const flake = cells(s / 3.1 + 0.9 * leafy + 0.5 * cloud, w / 1.05 + 0.5 * ply, seed + 14, 1)
  const step = flake.id - 0.5
  const rim = smooth(0.14, 0.02, flake.b - flake.a)
  const c = cells(s * 1.1, x * 1.1, seed + 13)
  skin.speck = c.id > 0.94 ? smooth(0.17, 0.05, c.a) : 0
  skin.tone =
    0.47 + 0.13 * ply + 0.08 * leafy + 0.4 * cloud + 0.34 * dust + 0.06 * grit + 0.09 * step - 0.05 * rim * smooth(0, 0.5, cloud + 0.3) - 0.5 * crack
  skin.high = 0.05 * ply + 0.13 * leafy + 0.16 * cloud + 0.06 * dust + 0.04 * step - 0.012 * rim - 0.15 * crack
  return skin
}

/** A cigar: its leaf, its shape, its band, its fire and its cut. */
export function roll(o: RollOptions): Roll {
  const L = o.length ?? 124
  const R = (((o.ring ?? 50) / 64) * 25.4) / 2
  const how = o.how ?? {}
  const seed = o.seed ?? 1
  const turn = o.turn ?? 0
  const fire = o.fire ?? null
  const maps = o.leaf
  const set = fire ? fire.burn : null
  const line = fire ? fireLine(fire.burn, seed) : null
  const ashLong = fire ? Math.min(fire.ash ?? 18, fire.at) : 0
  const end = fire ? fire.at - ashLong : 0
  const from = fire ? end - 1.2 : -0.4
  const band = o.band ?? null
  const cutAt = o.cut != null ? L - o.cut : L + 9
  const charK = set?.char ?? 1
  const emberK = (set?.ember ?? 1) * (fire?.ember ?? 1)
  const body = how.twist ? L - 5 : L
  const fold = (u: number): number => 0.1 * noise(u / 24, 3, seed + 21) + 0.055 * noise(u / 7, 5, seed + 22)

  function ashAt(lit: Fire, u: number, v: number, ang: number, back: number, g: number, out: ThingPoint, mm: number): boolean {
    const s = ang * R
    const lip = u - end - (0.55 * noise(ang * 1.3, 2, seed + 61) + 0.3 * noise(ang * 4.2, 3, seed + 62) + 0.14 * noise(ang * 13, 4, seed + 63))
    if (lip < 0) return false
    const soft = 3.4
    const tip = lip < soft ? Math.pow(1 - Math.pow(1 - lip / soft, 2.4), 0.42) : 1
    const r = g * (0.968 - 0.012 * smooth(0, 8, back) + 0.01 * noise(u / 5, 1, seed + 64) + 0.006 * noise(u / 1.6, v > 0 ? 9 : 4, seed + 65)) * tip
    if (Math.abs(v) >= r) return false
    const k = ashSkin(s, u, seed + 70)
    const tone0 = k.tone
    const high0 = k.high
    const crack = k.crack
    const speck = k.speck
    const e = Math.max(0.045, mm * 0.8)
    const hs = ashSkin(s + e, u, seed + 70).high
    const hx = ashSkin(s, u + e, seed + 70).high
    let nT = clamp((-(hs - high0) / e) * 0.9, -0.55, 0.55)
    const nU = clamp((-(hx - high0) / e) * 0.9, -0.55, 0.55)
    let t =
      tone0 +
      (lit.pale ?? 0) -
      0.62 * smooth(1.5, 0.05, back + 0.5 * noise(ang * 6, u, seed + 66)) -
      0.16 * smooth(6, 0.5, back) -
      0.1 * smooth(2.4, 0, lip)
    t = clamp(t, 0, 1)
    const q = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45
    const A = t < 0.55 ? DARK : MID
    const B = t < 0.55 ? MID : PALE
    out.r = mix(A[0], B[0], q)
    out.g = mix(A[1], B[1], q)
    out.b = mix(A[2], B[2], q)
    const warm = 0.05 * noise(s / 5, u / 6, seed + 78)
    out.r *= 1 + warm
    out.b *= 1 - warm
    if (speck) {
      out.r = mix(out.r, 0.66, speck * 0.5)
      out.g = mix(out.g, 0.65, speck * 0.5)
      out.b = mix(out.b, 0.62, speck * 0.5)
    }
    const deep = smooth(0.55, 0.0, back)
    out.r *= 1 - 0.72 * deep
    out.g *= 1 - 0.74 * deep
    out.b *= 1 - 0.75 * deep
    out.rough = 0.98
    out.shine = 0.12
    out.keep = clamp(1 - 0.55 * crack, 0.2, 1)
    const live =
      emberK *
      smooth(0.3, 0.85, 0.32 + 0.8 * noise(ang * 2.3, 7, seed + 51) + 0.42 * noise(ang * 9, 9, seed + 52)) *
      smooth(0.75, 0.05, back) *
      smooth(-0.1, 0.5, noise(s * 3, u * 3, seed + 79)) *
      0.3
    out.er = live
    out.eg = live * 0.17
    out.eb = live * 0.02
    const sa = clamp(v / r, -0.9999, 0.9999)
    const ca = Math.sqrt(1 - sa * sa)
    const calm = smooth(0.05, 0.4, ca)
    const slope = lip < soft ? 2.6 * Math.pow(1 - lip / soft, 1.6) : 0
    nT *= calm
    const nz = Math.sqrt(Math.max(0.1, 1 - nT * nT - nU * nU))
    const nx = nU - slope * nz
    const ny = sa * nz + ca * nT
    const z = Math.max(0.03, ca * nz - sa * nT)
    const f = 1 / Math.hypot(nx, ny, z)
    out.given = true
    out.h = R + r * ca
    out.nx = nx * f
    out.ny = ny * f
    return true
  }

  return {
    box: [from, -R - 1.4, L + 0.3, R + 1.4],
    L,
    R,
    at(u, v, out, mm) {
      if (u > L || u > cutAt + 0.05 * noise(v * 2, 4, seed + 33)) return false
      if (how.twist && maps && u > body - 1.2) {
        // the lancero's twist of leaf
        const t = (u - body + 1.2) / 6.2
        const mid = 1.0 * Math.sin(t * 3.0) * t
        const w = 1.15 * (1 - 0.45 * t) * (1 + 0.13 * Math.sin((u + (v - mid) * 1.1) * 5.2)) * Math.sqrt(clamp((L - u) / 0.7, 0, 1))
        const y = v - mid
        if (Math.abs(y) < w && u >= body - 0.4) {
          const m = leafAt(maps, (y / w) * 0.2, 4 + t * 3, mm)
          out.r = m[0] * 0.9
          out.g = m[1] * 0.9
          out.b = m[2] * 0.9
          out.rough = m[6]
          out.shine = m[7]
          out.keep = 0.75 + 0.25 * Math.sin((u + y * 1.1) * 5.2)
          const c = Math.sqrt(1 - (y / w) ** 2)
          out.h = R + w * c
          out.given = true
          out.nx = 0.25 * Math.cos((u + y * 1.1) * 5.2)
          out.ny = (y / w) * 0.95
          return true
        }
      }
      if (u > body) return false
      const lump = (1 - 0.6 * smooth(body - 14, body, u)) * fold(u)
      const g =
        girth(u, body, R, how) * R +
        lump * smooth(0.5 * R, -0.5 * R, v) +
        (1 - 0.6 * smooth(body - 14, body, u)) * 0.8 * fold(u + 61) * smooth(-0.5 * R, 0.5 * R, v)
      if (g < 0.12) return false
      if (band && Math.abs(v) < g + 0.3 && bandAt(u, v, g, out, band, mm)) return true
      if (Math.abs(v) >= g) return false
      const sa = clamp(v / g, -0.9999, 0.9999)
      const ca = Math.sqrt(1 - sa * sa)
      const a = Math.asin(sa)
      const ang = a + turn
      const slope = ((girth(Math.min(u + 0.06, body - 1e-3), body, R, how) - girth(u - 0.06, body, R, how)) * R) / 0.12
      out.given = true
      let d = 99
      if (fire && line) {
        d = u - (fire.at + line(ang))
        if (d < 0) return ashAt(fire, u, v, ang, -d, g, out, mm)
      }
      if (!fire && u < 0.1 + 0.09 * noise(ang * 2.4, 1, seed + 31) + 0.04 * noise(ang * 9, 2, seed + 32)) return false
      if (!maps) return false
      const m = leafAt(maps, (ang + (o.shift ?? 0)) / 6.283185307, body - u, mm, Math.min(8, 1 / Math.max(0.1, ca)))
      const calm = smooth(0.06, 0.34, ca)
      let nT = m[3] * calm
      let nU = -m[4] * calm
      out.r = m[0]
      out.g = m[1]
      out.b = m[2]
      out.keep = m[5]
      out.rough = m[6]
      out.shine = m[7]
      out.h = R + g * ca
      if (u > cutAt - 0.3) {
        const k = smooth(cutAt - 0.3, cutAt, u)
        out.r = mix(out.r, 0.23, k * 0.55)
        out.g = mix(out.g, 0.135, k * 0.55)
        out.b = mix(out.b, 0.07, k * 0.55)
        nU += 0.5 * k
      }
      if (fire && set && d < 14) {
        // nearest the fire it browns, puckers, dries and blackens
        const rag =
          d + 0.42 * noise(ang * 5, u * 0.7, seed + 41) + 0.22 * noise(ang * 17, u * 2.1, seed + 42) + 0.1 * noise(ang * 55, u * 6, seed + 43)
        const wide = charK * (1.05 + 0.5 * noise(ang * 2.1, 3, seed + 53))
        const black = smooth(wide * 1.25, wide * 0.45, rag)
        const brown = smooth(wide * 3.1, wide * 0.8, rag)
        const warm = smooth(4 + 7 * charK, 0.6, d)
        const k = Math.exp(-1.25 * brown - 0.2 * warm)
        out.r *= k
        out.g *= k * (1 - 0.06 * brown)
        out.b *= k * (1 - 0.12 * brown)
        const sheen = 0.5 + 0.5 * noise(ang * 30, u * 5, seed + 44)
        out.r = mix(out.r, 0.016 + 0.014 * sheen, black)
        out.g = mix(out.g, 0.0135 + 0.012 * sheen, black)
        out.b = mix(out.b, 0.012 + 0.0115 * sheen, black)
        out.rough = mix(out.rough, 0.8, black)
        out.shine *= 1 - 0.6 * black
        const pucker = smooth(5.5, 0.6, d) * calm
        nT += pucker * (0.17 * noise(ang * 8, u * 0.3, seed + 45) + 0.09 * noise(ang * 21, u * 0.8, seed + 46))
        nU += pucker * 0.08 * noise(ang * 8, u, seed + 47)
        nT += black * calm * 0.24 * noise(ang * 42, u * 6, seed + 48)
        nU += black * 0.24 * noise(ang * 42, u * 6, seed + 49)
        for (let i = 0; i < (set.relit ?? 0); i++) {
          const e = d - 6.5 - i * 5.5 - 1.1 * noise(ang * 1.7 + i * 3, 1, seed + 57 + i) - 0.3 * noise(ang * 9, i, seed + 58)
          const old = Math.exp(-((e / (e < 0 ? 1.8 : 0.8)) ** 2)) * (0.62 + 0.25 * noise(ang * 2, i, seed + 59))
          out.r *= 1 - 0.8 * old
          out.g *= 1 - 0.83 * old
          out.b *= 1 - 0.84 * old
        }
        if (fire.light) scorch(fire.light, u, ang, d, out, seed)
        // the fire itself: a dull hair of it, only where it is burning
        const live = emberK * smooth(0.3, 0.85, 0.32 + 0.8 * noise(ang * 2.3, 7, seed + 51) + 0.42 * noise(ang * 9, 9, seed + 52))
        const hair = Math.exp(-(((d + 0.02) / 0.15) ** 2)) * live * (0.55 + 0.45 * noise(ang * 30, 3, seed + 50))
        out.er = hair * 0.62
        out.eg = hair * 0.105
        out.eb = hair * 0.012
      }
      if (band) {
        const e = Math.abs(u - band.at) - bandHalf(band, v, g)
        if (e < 0.55) out.keep *= 0.55 + 0.45 * smooth(-0.05, 0.55, e)
      }
      const nz = Math.sqrt(Math.max(0.05, 1 - nT * nT - nU * nU))
      const bend = clamp(slope, -6, 6)
      const nx = nU - bend * nz
      const ny = sa * nz + ca * nT
      const z = ca * nz - sa * nT
      const f = 1 / Math.hypot(nx, ny, z)
      out.nx = nx * f
      out.ny = ny * f
      return true
    },
  }
}

/** What the flame left on the wrapper at the first light. */
function scorch(light: Scorch, u: number, ang: number, d: number, out: ThingPoint, seed: number): void {
  for (const lick of light.licks ?? []) {
    const a = ((ang - lick.at + 9.42) % 6.283) - 3.1416
    const k = Math.exp(-((a / lick.wide) ** 2)) * smooth(lick.long, 0.4, d + 0.9 * noise(ang * 14, u * 0.8, seed + 91)) * lick.much
    out.r *= 1 - 0.86 * k
    out.g *= 1 - 0.88 * k
    out.b *= 1 - 0.88 * k
  }
  if (light.toast) {
    const k = smooth(light.toast.long, 0.6, d) * light.toast.much
    out.r *= 1 - k
    out.g *= 1 - k
    out.b *= 1 - k
  }
}

// ── the band ───────────────────────────────────────────────────────────
// Our own prints only: a black, an ivory or an oxblood ground, gilt laid and
// pressed, six sides and turned lines. Never a word, a letter, arms or a
// seal, and nothing taken from a maker's.
const GILT = [0.9, 0.6, 0.2] as const

export const PRINTS: Readonly<Record<string, Print>> = {
  revolucion: { ground: '#17130f', edge: '#efe7d3', wide: 6.6, swell: 4.4, rings: 3, rays: 1 },
  ivory: { ground: '#e9e0c9', edge: '#1b1511', wide: 5.6, swell: 5.2, rings: 2, rays: 0 },
  oxblood: { ground: '#4a1414', edge: '#e6d6ac', wide: 7.4, swell: 2.6, rings: 2, rays: 1 },
  plain: { ground: '#1c1815', edge: '#1c1815', wide: 5.2, swell: 0, rings: 0, rays: 0 },
}

const printOf = (band: Band): Print => band.look ?? PRINTS[band.print ?? 'revolucion'] ?? PRINTS['revolucion']
const round$ = (v: number, g: number, band: Band): number => Math.asin(clamp(v / g, -0.99999, 0.99999)) - (band.face ?? 0)

function bandHalf(band: Band, v: number, g: number): number {
  const p = printOf(band)
  const s = round$(v, g, band) * g
  return p.wide + p.swell * smooth(9.2, 1.2, Math.abs(s))
}

const six = (p: number, q: number): number => Math.max(Math.abs(q), Math.abs(p) * 0.866 + Math.abs(q) * 0.5)

function bandAt(u: number, v: number, g0: number, out: ThingPoint, band: Band, mm: number): boolean {
  const g = g0 + 0.16
  if (Math.abs(v) >= g) return false
  const p = printOf(band)
  const s = round$(v, g, band) * g
  const half = p.wide + p.swell * smooth(9.2, 1.2, Math.abs(s))
  const y = u - band.at
  const e = half - Math.abs(y)
  if (e < 0) return false
  const soft = Math.max(0.045, mm * 0.8)
  const on = (d: number, w: number): number => smooth(w / 2 + soft * 0.5, w / 2 - soft * 0.5, Math.abs(d))
  const ground = hex(p.ground)
  const rim = hex(p.edge)
  const edge = smooth(0.46 + soft / 2, 0.46 - soft / 2, e)
  let gold = Math.max(on(e - 1.12, 0.62), on(e - 1.85, 0.14))
  const S = 6.1
  const plate = p.rings > 0 && p.swell > 0
  const press = (Y: number, Q: number): number => {
    // how high the gilt is pressed, mm
    const E = p.wide + p.swell * smooth(9.2, 1.2, Math.abs(Q)) - Math.abs(Y)
    let k = 0.1 * Math.sqrt(Math.max(0, 1 - ((E - 1.12) / 0.34) ** 2))
    if (plate) {
      const H = six(Q, Y)
      k = Math.max(k, 0.13 * Math.sqrt(Math.max(0, 1 - ((H - 5.0) / 0.46) ** 2)), 0.1 * Math.sqrt(Math.max(0, 1 - ((H - 2.35) / 0.3) ** 2)))
      if (H < 1.75) k = Math.max(k, 0.16 * (1 - H / 1.75) + 0.02)
    }
    return k
  }
  if (plate) {
    const H = six(s, y)
    if (H < S + 0.2) gold = Math.max(0, gold * smooth(S, S + 0.2, H))
    gold = Math.max(gold, on(H - 5.0, 0.86), on(H - 4.15, 0.12), on(H - 2.35, 0.56), H < 1.75 ? 1 : 0)
    if (p.rays && H > 2.6 && H < 4.1) {
      const a = Math.atan2(y, s)
      const k = ((((a / 1.0471976 + 0.5) % 1) + 1) % 1) - 0.5
      gold = Math.max(gold, on(k * 1.0471976 * Math.hypot(s, y), 0.13))
    }
    if (H > 5.75 && e > 2.15 && Math.abs(s) > 4) {
      // fine turned lines on the arms of it
      const amp = Math.max(0.4, half - 2.5)
      let k = 0
      for (let i = 0; i < 6; i++) {
        const w = y - amp * 0.92 * Math.sin(s * 0.95 + i * 1.0472)
        k = Math.max(k, on(w / Math.sqrt(1 + (amp * 0.92 * 0.95 * Math.cos(s * 0.95 + i * 1.0472)) ** 2), 0.085))
      }
      gold = Math.max(gold, k * 0.75)
    }
  }
  out.r = mix(mix(ground[0], rim[0], edge), GILT[0], gold)
  out.g = mix(mix(ground[1], rim[1], edge), GILT[1], gold)
  out.b = mix(mix(ground[2], rim[2], edge), GILT[2], gold)
  out.metal = gold
  const wear = 0.06 * noise(s * 0.9, y * 0.9, 7)
  out.rough = mix(0.42, 0.34 + wear, gold)
  out.shine = 1
  out.keep = 1
  const q = Math.max(0.05, mm * 0.6)
  const h0 = press(y, s)
  let nU = (-(press(y + q, s) - h0) / q) * 0.85
  let nT = (-(press(y, s + q) - h0) / q) * 0.85
  if (e < 0.22) nU += (y > 0 ? 1 : -1) * 0.45 * (1 - e / 0.22) // the paper has a thickness
  nU += 0.01 * noise(s * 2, y * 2, 5)
  nT += 0.012 * noise(s * 1.3, y * 0.4, 6)
  nU = clamp(nU, -0.6, 0.6)
  nT = clamp(nT, -0.6, 0.6)
  const sa = clamp(v / g, -0.9999, 0.9999)
  const ca = Math.sqrt(1 - sa * sa)
  const nz = Math.sqrt(Math.max(0.2, 1 - nT * nT - nU * nU))
  const ny = sa * nz + ca * nT
  const z = Math.max(0.03, ca * nz - sa * nT)
  const f = 1 / Math.hypot(nU, ny, z)
  out.given = true
  out.h = g0 + g * ca
  out.nx = nU * f
  out.ny = ny * f
  return true
}
