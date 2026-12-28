// revolucionstyle.com/decor/artifacts/cigar/cigar-burn.ts
//
// THE LINE A CIGAR BURNS ALONG, and the shapes that follow it (D-56, jwize
// 2026-12-24: "the burns need to have variances and be more rigid"). Burnt
// leaf is brittle: it chars and breaks. So the line is short straight runs and
// sudden steps, small teeth, notches and spurs where a vein held the fire
// back. Nothing in it is a wave, and nothing repeats round the roll.
//
// WHAT THE NUMBERS ARE (cigar-told.json; this file knows no answer by name):
//
//   tooth nick   the small teeth every burn has, and the notches and spurs
//                among them, x an even burn's
//   step round   long uneven steps up and back, in centimetres, and how much
//                of the way round has them (0 to 1)
//   run proud    how far one side has run back toward the head as a jagged
//                tongue, and how far the rest stands past the line, in cm
//   torn         how much of the edge has broken away in bites (0 to 1)
//   char sear    how wide the black rim is, and the scorch behind it, x even's
//   relit        how many times it was lit again: a dead line behind for each
//
// ONE SEED, ONE BURN. Where every tooth, step and tongue is comes of the seed
// alone, never of the numbers, so along an answer's stops the same teeth only
// grow and shrink. The line is the same on every device: it is said for any
// angle, and a tier only reads it at more or fewer of them.
//
// HOW IT IS SHAPED. The leaf is one turned shape to its burn zone; there it
// goes on in finer columns that end exactly on the line (`BurnShape`), laid on
// the turned leaf's own surface, so the leaf is burnt away and never squeezed.
// Under it the ash goes on back as far as the leaf could burn. Over the leaf's
// last, down its broken edge and onto the ash lies the char, one narrow strip
// that follows the line. A line that moves moves these alone: nothing is
// turned again and nothing is painted again.
//
// Pure numbers, no renderer, nothing kept.

import { seeded, type LatheArrays } from '../../kit/lathe.js'
import type { CigarTold } from './cigar-told.js'

const TAU = Math.PI * 2

/** The side of the roll that faces whoever looks, a little under the middle,
 *  as the lathe counts round: a tongue burns back about here, and a touch-up
 *  was needed here. */
export const CIGAR_NEAR = Math.PI * 0.68

/** An even burn's teeth and nicks, how far a bite goes, and how wide the char
 *  and the scorch behind it are, in centimetres. */
const TOOTH = 0.034, NICK = 0.085, BITE = 0.3
export const BURN_CHAR = 0.075, BURN_SEAR = 0.24
/** How far onto the ash the last flakes of char lie. */
const FLAKES = 0.075
/** How many there are of each round the roll. */
const TEETH = 47, NICKS = 9, STEPS = 11, BITES = 6
/** The leaf always left between the bands and the furthest a line runs back. */
const KEPT = 0.32
/** How far past a straight line any leaf ever stands. */
export const BURN_PROUD = 0.7
/** The most lines a cigar lit again is shown with, and how far each lies behind the last. */
export const BURN_RELIGHTS = 3
const RELIGHT_GAP = 0.36

/** The numbers a line is drawn from. */
export type BurnTold = Pick<CigarTold, 'tooth' | 'nick' | 'step' | 'round' | 'run' | 'proud' | 'torn' | 'seed'>

const part = (n: number): number => Math.max(0, Math.min(1, n))
/** The short way round from one angle to another, -pi to pi. */
const between = (from: number, to: number): number => {
  const d = (to - from) % TAU
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d
}

/** Straight runs round the roll with a sudden step where each begins. */
interface Run { readonly at: number; readonly wide: number; readonly high: number; readonly lean: number; readonly slow: number }

function runs(count: number, uneven: number, random: () => number, high: (i: number) => number): Run[] {
  const wide = Array.from({ length: count }, () => 1 + uneven * (random() ** 2 * 3 - 0.75))
  const all = wide.reduce((sum, one) => sum + one, 0)
  let at = random() * TAU
  return wide.map((one, i) => {
    const run = { at, wide: (one / all) * TAU, high: high(i), lean: (random() - 0.5) * 1.1, slow: 0.24 + random() * 0.4 }
    at += run.wide
    return run
  })
}

/** Which run an angle is in, and how far along it (0 to 1). */
function runAt(list: readonly Run[], angle: number): { readonly i: number; readonly t: number } {
  let rest = (((angle - list[0]!.at) % TAU) + TAU) % TAU
  for (let i = 0; i < list.length; i++) {
    if (rest < list[i]!.wide) return { i, t: rest / list[i]!.wide }
    rest -= list[i]!.wide
  }
  return { i: list.length - 1, t: 1 }
}

/** The furthest a line may run back on a cigar with so much `free` leaf between its bands and its burn. */
export const burnBack = (free: number): number => Math.max(0.2, free - KEPT)

/**
 * The line, as how far along x it stands from where a straight one would, at
 * any angle round the roll: back toward the head is under nought.
 */
export function burnLine(free: number, told: BurnTold): (angle: number) => number {
  // A stream for each of its parts, so no part moves another.
  const stream = (of: number): (() => number) => seeded(Math.imul(told.seed | 0, 31) + of * 7919)
  const teeth = ((random): Run[] => runs(TEETH, 1, random, () => {
    const tall = random() < 0.24 ? 0.7 + random() * 0.75 : random() * 0.55
    return random() < 0.5 ? -tall : tall
  }))(stream(1))
  const nicks = ((random) => Array.from({ length: NICKS }, (_, i) => ({
    at: ((i + 0.15 + random() * 0.7) / NICKS) * TAU, wide: 0.022 + random() * 0.05, deep: (0.45 + random() * 0.55) * (random() < 0.68 ? -1 : 0.7), sheer: random(),
  })))(stream(2))
  const steps = ((random): Run[] => {
    let way = -1, last = 0
    const made = runs(STEPS, 0.5, random, i => {
      // Never as high as the one before it, so no two are alike.
      let tall = 0.4 + random() * 0.6
      if (Math.abs(tall - last) < 0.18) tall = tall > 0.7 ? tall - 0.28 : tall + 0.28
      last = tall
      way = i && random() < 0.78 ? -way : way
      // On the side that is seen it goes back, up and back again, or it would be read as a canoe.
      const off = Math.min(i, STEPS - i)
      return off <= 2 ? (off % 2 ? 1 : -1) * Math.max(0.62, tall) : way * tall
    })
    // The first dips on the side that is seen.
    const from = CIGAR_NEAR + (random() - 0.5) * 1.1 - made[0]!.wide / 2 - made[0]!.at
    return made.map(run => ({ ...run, at: run.at + from }))
  })(stream(3))
  const halves = ((random) => {
    const at = Math.PI * (0.4 + 0.29 * random())
    const side = (wide: number): { readonly wide: number; readonly points: readonly (readonly [number, number, number])[] } => ({
      // Straight cuts from the tongue's point to its shoulder, a step at each.
      wide, points: Array.from({ length: 8 }, (_, k) => {
        const d = k && k < 7 ? (k + (random() - 0.5) * 0.75) / 7 : k / 7
        const back = (1 - d) ** (1.25 + random() * 0.4)
        return [d, back, k && k < 7 ? (random() - 0.35) * 0.11 : 0] as const
      }),
    })
    const wide = 0.82 + random() * 0.36, lean = 0.62 + random() * 0.3, first = random() < 0.5
    return { at, before: side(first ? wide : wide * lean * 1.2), after: side(first ? wide * lean * 1.2 : wide) }
  })(stream(4))
  const lip = runs(13, 0.9, stream(5), (() => { const random = stream(6); return () => 0.35 + random() * 0.65 })())
  const bites = ((random) => Array.from({ length: BITES }, (_, i) => ({
    at: ((i + 0.1 + random() * 0.8) / BITES) * TAU, wide: 0.07 + random() * 0.17, deep: 0.35 + random() * 0.65, ragged: random(),
  })))(stream(7))

  const back = burnBack(free)
  const { tooth, nick, step, round, proud, torn } = told
  const run = Math.min(told.run, Math.max(0, back - 0.25))
  const shown = (i: number): number => {
    // Outward from the first, one side then the other.
    const turn = i <= STEPS / 2 ? i * 2 : (STEPS - i) * 2 - 1
    return part(round * STEPS - Math.max(0, turn))
  }

  return angle => {
    let x = 0
    if (run > 0 || proud > 0) {
      const off = between(halves.at, angle)
      const half = off < 0 ? halves.before : halves.after
      const d = Math.abs(off) / half.wide
      if (d < 1) {
        let k = 1
        while (k < 7 && half.points[k]![0] < d) k++
        const a = half.points[k - 1]!, b = half.points[k]!
        const t = (d - a[0]) / Math.max(1e-6, b[0] - a[0])
        x -= run * Math.max(0, a[1] + a[2] + (b[1] - a[1] - a[2]) * t)
      }
      // The side that did not burn stands past the line, its lip broken.
      const { i, t } = runAt(lip, angle)
      x += proud * part((d - 0.72) / 0.5) * (lip[i]!.high + lip[i]!.lean * 0.25 * (t - 0.5))
    }
    if (step > 0 && round > 0) {
      const { i, t } = runAt(steps, angle)
      const one = steps[i]!, next = steps[(i + 1) % STEPS]!
      const from = one.high * shown(i), to = next.high * shown((i + 1) % STEPS)
      // A long straight run, then down (or up) in two breaks, some sheer and some slow.
      const on = part((t - 1 + one.slow) / one.slow)
      const breaks = on < 0.3 ? (on / 0.3) * 0.5 : on < 0.72 ? 0.5 + (on - 0.3) * 0.3 : 0.626 + ((on - 0.72) / 0.28) * 0.374
      x += step * (from + from * one.lean * 0.5 * (t - 0.4) * (1 - on) + (to - from) * breaks)
    }
    if (tooth > 0) {
      const { i, t } = runAt(teeth, angle)
      x += TOOTH * tooth * (teeth[i]!.high + teeth[i]!.lean * (t - 0.5))
    }
    if (nick > 0) {
      for (const one of nicks) {
        const off = between(one.at, angle) / one.wide
        if (Math.abs(off) >= 1) continue
        // One side of it sheer, the other a straight slope.
        const t = one.sheer < 0.5 ? (off + 1) / 2 : (1 - off) / 2
        x += NICK * nick * one.deep * (0.25 + 0.75 * t)
      }
    }
    if (torn > 0) {
      for (const one of bites) {
        const off = between(one.at, angle) / one.wide
        if (Math.abs(off) >= 1) continue
        x -= BITE * torn * one.deep * (off * (one.ragged - 0.5) + (off > one.ragged - 0.5 ? 1 : 0.68))
      }
    }
    return Math.max(-back, Math.min(BURN_PROUD, x))
  }
}

/** The line read at `columns` places round the roll. */
export function lineRound(line: (angle: number) => number, columns: number, into: Float32Array = new Float32Array(columns)): Float32Array {
  for (let j = 0; j < columns; j++) into[j] = line((j / columns) * TAU)
  return into
}

/** A line with its teeth worn off, by the mean of what lies `reach` columns either way. */
export function worn(line: Float32Array, reach: number, into: Float32Array = new Float32Array(line.length)): Float32Array {
  const n = line.length, span = reach * 2 + 1
  let sum = 0
  for (let j = -reach; j <= reach; j++) sum += line[(j + n) % n]!
  for (let j = 0; j < n; j++) {
    into[j] = sum / span
    sum += line[(j + reach + 1) % n]! - line[(j - reach + n) % n]!
  }
  return into
}

// ── the shapes that follow it ─────────────────────────────────────────

/** A turned shape read as a surface: a point of it at any x, at any of the
 *  finer columns laid `finer` to one of its own, exactly on its own faces. */
export class TurnedSurface {
  readonly #arrays: LatheArrays
  readonly #cols: number
  readonly #rings: number
  readonly #finer: number
  readonly #from: number
  /** What was last read. */
  y = 0; z = 0; v = 0; ny = 0; nz = 0; nx = 0

  /** `from`: where its x begins, along whatever it is laid on. */
  constructor(arrays: LatheArrays, segments: number, finer: number, from = 0) {
    this.#arrays = arrays
    this.#cols = segments + 1
    this.#rings = arrays.positions.length / 3 / this.#cols
    this.#finer = finer
    this.#from = from
  }

  read(x: number, column: number): this {
    const { positions: p, normals: n, uvs } = this.#arrays
    const cols = this.#cols, own = x - this.#from
    let low = 0, high = this.#rings - 1
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (p[middle * cols * 3]! <= own) low = middle
      else high = middle
    }
    const wide = p[high * cols * 3]! - p[low * cols * 3]!
    const t = wide > 1e-9 ? part((own - p[low * cols * 3]!) / wide) : 0
    const at = Math.floor(column / this.#finer) % (cols - 1), s = (column % this.#finer) / this.#finer
    const a = low * cols + at, b = high * cols + at
    const mix = (from: ArrayLike<number>, size: number, k: number): number => {
      const near = from[a * size + k]! * (1 - s) + from[(a + 1) * size + k]! * s
      const far = from[b * size + k]! * (1 - s) + from[(b + 1) * size + k]! * s
      return near + (far - near) * t
    }
    this.y = mix(p, 3, 1); this.z = mix(p, 3, 2)
    this.nx = mix(n, 3, 0); this.ny = mix(n, 3, 1); this.nz = mix(n, 3, 2)
    this.v = mix(uvs, 2, 1)
    return this
  }
}

/** Where each row of the char's strip lies down its picture: the scorch's
 *  start and middle, the char's inner edge and middle, the leaf's broken edge
 *  (its lip, its foot), and the flakes on the ash. cigar-paint.ts paints by it. */
export const CHAR_ROWS = Object.freeze([0, 0.24, 0.46, 0.6, 0.73, 0.76, 0.82, 0.9, 1] as const)
const LEAF_ROWS = 9
/** How far proud of the leaf, and of the ash, the char lies: a hair. */
const PROUD = 0.006

/** How a strip of char is laid. */
export interface CharWidths {
  /** x an even burn's (`BURN_CHAR`, `BURN_SEAR`), and how far the fire opens onto the ash. */
  readonly char: number
  readonly sear: number
  readonly flare: number
}

/** The arrays of a strip of `rows` rows and `columns` columns, its last column on its first. */
function strip(rows: number, columns: number): LatheArrays {
  const cols = columns + 1
  const indices = new Uint32Array((rows - 1) * columns * 6)
  let k = 0
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < columns; j++) {
      const a = i * cols + j, b = a + cols
      indices[k++] = a; indices[k++] = a + 1; indices[k++] = b
      indices[k++] = b; indices[k++] = a + 1; indices[k++] = b + 1
    }
  }
  return { positions: new Float32Array(rows * cols * 3), normals: new Float32Array(rows * cols * 3), uvs: new Float32Array(rows * cols * 2), indices }
}

/** The leaf's last, from where its turned shape stops to the line. */
export const leafStrip = (columns: number): LatheArrays => strip(LEAF_ROWS, columns)
/** The strip of char over it. */
export const charStrip = (columns: number): LatheArrays => strip(CHAR_ROWS.length, columns)

/** Lay the leaf's last from `from` to the line at `burn`, on its own surface. */
export function layLeaf(into: LatheArrays, leaf: TurnedSurface, line: Float32Array, from: number, burn: number): void {
  const { positions: p, normals: n, uvs } = into
  const columns = line.length, cols = columns + 1
  for (let j = 0; j < cols; j++) {
    const end = burn + line[j % columns]!
    for (let i = 0; i < LEAF_ROWS; i++) {
      const at = i * cols + j, x = from + (end - from) * (i / (LEAF_ROWS - 1))
      leaf.read(x, j % columns)
      p[at * 3] = x; p[at * 3 + 1] = leaf.y; p[at * 3 + 2] = leaf.z
      n[at * 3] = leaf.nx; n[at * 3 + 1] = leaf.ny; n[at * 3 + 2] = leaf.nz
      uvs[at * 2] = j / columns; uvs[at * 2 + 1] = leaf.v
    }
  }
}

/**
 * Lay the char along the line: its scorch and its rim on the leaf, down the
 * leaf's broken edge, and its last flakes on the ash. Where the line runs
 * along the roll the strip is as wide across it as anywhere else. Its scorch
 * and its rim's inner edge follow the line with its teeth worn off, so a
 * tooth is black to its foot. `least`: how near the bands it may come.
 * `seed` turns its picture round, so no two wear it alike. A line lit again
 * from in front of (`dead`) lies on the leaf only.
 */
export function layChar(
  into: LatheArrays, leaf: TurnedSurface, ash: (x: number, column: number) => TurnedSurface, line: Float32Array, smooth: Float32Array,
  burn: number, radius: number, least: number, wide: CharWidths, seed: number, dead = false,
): void {
  const { positions: p, normals: n, uvs } = into
  const columns = line.length, cols = columns + 1, rows = CHAR_ROWS.length
  const turned = ((seed >>> 0) % 997) / 997
  const across = (TAU * radius * 6) / columns
  for (let j = 0; j < cols; j++) {
    const at = j % columns
    const slope = (smooth[(at + 3) % columns]! - smooth[(at - 3 + columns) % columns]!) / across
    const lean = Math.min(3.2, Math.hypot(1, slope))
    const own = burn + line[at]!, soft = burn + smooth[at]!
    const char = BURN_CHAR * wide.char * lean, sear = BURN_SEAR * wide.sear * lean, flakes = FLAKES * wide.flare * Math.min(1.25, 0.3 + 0.7 * wide.char) * Math.min(2, lean)
    const inner = Math.min(own - char * 0.55, soft - char)
    const start = Math.min(inner - 0.012, soft - char - sear)
    const xs = [start, (start + inner) / 2, inner, (inner + own) / 2, own, own + 0.004, own + 0.01, own + flakes * 0.45, own + flakes]
    if (dead) for (let i = 5; i < rows; i++) xs[i] = own + char * [0.05, 0.12, 0.3, 0.55][i - 5]!
    for (let i = 0; i < rows; i++) {
      const k = i * cols + j
      const x = Math.max(least, xs[i]!)
      const on = i < 5 || dead ? leaf.read(x, at) : ash(x, at)
      const r = Math.sqrt(on.y * on.y + on.z * on.z) || 1
      const lift = i < 1 ? PROUD * 0.6 : i === 4 ? PROUD * 1.6 : i === 5 && !dead ? PROUD * 2 : PROUD
      p[k * 3] = x; p[k * 3 + 1] = on.y * (1 + lift / r); p[k * 3 + 2] = on.z * (1 + lift / r)
      // Its broken edge faces along the roll as much as out of it.
      const edge = (i === 4 || i === 5) && !dead ? 0.55 : 0
      const long = Math.hypot(on.nx + edge, on.ny, on.nz) || 1
      n[k * 3] = (on.nx + edge) / long; n[k * 3 + 1] = on.ny / long; n[k * 3 + 2] = on.nz / long
      uvs[k * 2] = j / columns + turned; uvs[k * 2 + 1] = CHAR_ROWS[i]!
    }
  }
}

/** A dead line behind the burn, the `nth` back: where the fire once stood
 *  before it was lit again, torn its own way. */
export function deadLine(free: number, told: BurnTold, smooth: Float32Array, nth: number, into: Float32Array = new Float32Array(smooth.length)): Float32Array {
  const own = burnLine(free, { ...told, seed: (told.seed | 0) + nth * 613, step: 0.07 * told.torn, round: 1, run: 0, proud: 0, torn: told.torn * 0.2, tooth: 1.8, nick: 1 })
  const back = burnBack(free), gap = RELIGHT_GAP * nth + 0.05 * nth * nth
  const mean = smooth.reduce((sum, one) => sum + one, 0) / smooth.length
  // It goes round as the burn does, only straighter: two rings that met would be read as one torn hole.
  for (let j = 0; j < smooth.length; j++) into[j] = Math.max(-back, mean + (smooth[j]! - mean) * 0.4 ** nth - gap + own((j / smooth.length) * TAU))
  return into
}
