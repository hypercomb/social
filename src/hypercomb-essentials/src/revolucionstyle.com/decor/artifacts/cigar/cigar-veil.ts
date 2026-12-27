// revolucionstyle.com/decor/artifacts/cigar/cigar-veil.ts
//
// THE SMOKE OF A CIGAR STANDING ALONE, as thin sheets of air (D-56). Smoke
// leaves an ember as a smooth thread. A little way up it buckles, and from
// there it is a film that the air folds, stretches and curls: where the film
// is seen along itself it draws a fine bright line, where it is seen face on
// it is a veil that hardly shows. Nothing in it is a blob, a ring or a dot.
//
// HOW. Each sheet is a row of points let go from the ember again and again;
// every point is then carried by one slow turning field, so neighbours move
// together and the film stays whole while it folds. How thick a point shows
// comes of three things: how much smoke was let go there, how far the film
// has been stretched since (a stretched film thins), and how nearly along
// itself it is seen. It thins with age, and with height, so it is gone before
// it comes to the top of a band and is never cut off there.
//
// WHERE. Up from the ember, then back over the cigar's own length, climbing
// slowly. Everything is said in centimetres of cigar from the ember, along
// the world's own axes, so it goes up however the cigar is turned, and a
// cigar brought near brings its smoke near with it.
//
// WHAT IS TOLD. `much` how many sheets leave, `wide` how wide they open,
// `rich` how much smoke is in them and how long it holds together. A stronger
// cigar's smoke is richer, never blacker: its colours are the caller's.
//
// Pure numbers: no renderer, nothing kept.

import { seeded } from '../../kit/lathe.js'

/** How it moves, in centimetres of cigar and seconds. */
export const SMOKE_VEIL = Object.freeze({
  /** Sheets, points across one, and rows let go along it, by tier. */
  sheets: { high: 5, mid: 4, low: 3 },
  across: { high: 15, mid: 13, low: 9 },
  rows: { high: 84, mid: 68, low: 46 },
  /** How long a row lives, in seconds. */
  life: 5.6,
  /** How fast it leaves the ember, and how high the way it drifts back over the cigar begins. */
  rise: 2.7,
  lane: 1.35,
  /** How far it climbs for each centimetre back. */
  climb: 0.2,
  /** How fast a film opens to either side of its middle. */
  opens: 0.46,
  /** Where it begins to be gone for height, and where it is gone. */
  thins: 2.2,
  most: 3.7,
  /** The furthest past the lit end it is ever carried. */
  past: 0.8,
} as const)

export type VeilTier = keyof typeof SMOKE_VEIL.sheets

/** What is told of it, x a plain cigar's. */
export interface VeilTold { much: number; wide: number; rich: number
  /** How much room there is over it, x a shallow band's. */
  tall: number }

const smooth = (from: number, to: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t) }

export class SmokeVeil {
  readonly sheets: number
  readonly across: number
  readonly rows: number
  /** Every point, sheet by sheet, newest row first: where it is from the ember. */
  readonly at: Float32Array
  /** How much smoke is seen at each: an optical depth, nought where there is none. */
  readonly deep: Float32Array
  /** How far along its sheet's own grain each row is. */
  readonly along: Float32Array
  readonly told: VeilTold = { much: 1, wide: 1, rich: 1, tall: 1 }
  /** Which way back over the cigar is, one centimetre long along x and z, and how far its head is. */
  readonly back = { x: -1, z: 0, far: 8 }
  readonly #age: Float32Array
  readonly #body: Float32Array
  readonly #puff: Float32Array
  readonly #turn: Float32Array
  readonly #rim: Float32Array
  readonly #random: () => number
  #owed = 0
  #count = 0

  constructor(tier: VeilTier, seed = 5) {
    this.sheets = SMOKE_VEIL.sheets[tier]
    this.across = SMOKE_VEIL.across[tier]
    this.rows = SMOKE_VEIL.rows[tier]
    const points = this.sheets * this.rows * this.across
    this.at = new Float32Array(points * 3)
    this.deep = new Float32Array(points)
    this.along = new Float32Array(this.rows)
    this.#age = new Float32Array(this.rows).fill(-1)
    this.#body = new Float32Array(this.rows * this.sheets)
    this.#puff = new Float32Array(this.rows)
    this.#random = seeded(seed)
    // A sheet has no edge of its own: it is gone before it ends.
    this.#rim = Float32Array.from({ length: this.across }, (_, f) => Math.sin(Math.PI * ((f + 0.35) / (this.across - 0.3))) ** 0.8)
    this.#turn = Float32Array.from({ length: this.sheets * 3 }, () => this.#random() * Math.PI * 2)
  }

  /** Seconds between one row and the next. */
  get every(): number { return SMOKE_VEIL.life / (this.rows - 2) }

  /** Let it all go: another cigar burns here now. */
  clear(): void {
    this.#age.fill(-1)
    this.deep.fill(0)
    this.#owed = 0
  }

  /** The rows alive. */
  get alive(): number {
    let n = 0
    while (n < this.rows && this.#age[n]! >= 0) n++
    return n
  }

  /** Burn for `dt` seconds. `breath` is 0 at rest and 1 at the height of a draw. */
  step(dt: number, time: number, breath: number): void {
    const every = this.every
    this.#owed += dt
    this.#carry(dt, time)
    while (this.#owed >= every) {
      this.#owed -= every
      this.#push()
    }
    this.#leave(time, breath)
    this.#show()
  }

  /** Make room for one more row at the ember. */
  #push(): void {
    const { rows, across, sheets, at } = this, row = across * 3
    for (let s = 0; s < sheets; s++) {
      const from = s * rows * row
      at.copyWithin(from + row, from, from + (rows - 1) * row)
    }
    this.#age.copyWithin(1, 0, rows - 1)
    this.#puff.copyWithin(1, 0, rows - 1)
    this.along.copyWithin(1, 0, rows - 1)
    this.#body.copyWithin(sheets, 0, (rows - 1) * sheets)
    this.#count++
  }

  /** The newest row stands at the ember. */
  #leave(time: number, breath: number): void {
    const { across, rows, sheets, at, told } = this
    this.#age[0] = 0
    this.#puff[0] = breath
    this.along[0] = this.#count + this.#owed / this.every
    // A loose draw lets the thread leave wide; a tight one, a hair.
    const half = 0.036 * told.wide * (1 + breath * 0.9)
    for (let s = 0; s < sheets; s++) {
      const turn = this.#turn[s * 3]! + 0.5 * Math.sin(time * 0.43 + s)
      const side = sheets > 1 ? (s / (sheets - 1)) * 2 - 1 : 0
      const x = side * 0.016 * told.wide, z = Math.cos(this.#turn[s * 3 + 1]!) * 0.022 * told.wide
      for (let f = 0; f < across; f++) {
        const k = (s * rows * across + f) * 3, off = ((f / (across - 1)) * 2 - 1) * half
        at[k] = x + off * Math.cos(turn); at[k + 1] = 0; at[k + 2] = z + off * Math.sin(turn)
      }
      // The first always leaves; the rest come as there is more smoke, and none leaves evenly.
      const shown = s === 0 ? 1 : Math.max(0, Math.min(1, 0.62 * told.much * told.rich ** 0.5 * (sheets - 1) + breath * 1.4 - (s - 1)))
      this.#body[s] = shown * (0.72 + 0.28 * Math.sin(time * (0.9 + s * 0.23) + this.#turn[s * 3 + 2]!)) * (1 + breath * 0.9)
    }
  }

  /** Carry every point by the air. */
  #carry(dt: number, time: number): void {
    const { across, rows, sheets, at, back, told } = this
    const { opens, past, life } = SMOKE_VEIL, { tall } = told
    const rise = SMOKE_VEIL.rise * tall ** 0.5, lane = SMOKE_VEIL.lane * tall, climb = SMOKE_VEIL.climb * tall ** 1.6, most = SMOKE_VEIL.most * tall
    const pace = back.far / (life * (0.8 + 0.5 * (tall - 1))), way = back.x > 0 ? -1 : 1
    const wild = (0.72 + 0.28 * told.wide) / tall ** 0.7
    for (let n = 0; n < rows; n++) {
      const a = this.#age[n]!
      if (a < 0) break
      if ((this.#age[n] = a + dt) > life) { this.#age[n] = -1; for (let s = 0; s < sheets; s++) this.deep.fill(0, (s * rows + n) * across, (s * rows + n + 1) * across); continue }
      // Smooth at first, then it buckles; a hard draw's smoke sooner. What a puff lets go is more and wider, and hardly
      // faster: risen past the smoke before it, it would fold into a spike.
      const loose = smooth(0.04, 1.15, a + (told.wide - 1) * 0.12) * wild, turned = smooth(0.15, 1.9, a), puff = 1 + this.#puff[n]! * 0.1
      const up = rise * Math.exp(-a * 0.95) * puff
      const slow = 0.62 * time, quick = 1.15 * time
      for (let s = 0; s < sheets; s++) {
        const turn = this.#turn[s * 3]!, own = turn * 0.26
        // A film stretched on and on is a flat sail: it opens, and then only folds.
        const open = opens * told.wide ** 0.4 * smooth(0.35, 1.8, a) * (1 - 0.85 * smooth(1.3, 2.8, a)) * (0.6 + 0.4 * Math.sin(s * 2.4 + 1))
        const ox = Math.cos(turn) * open, oy = Math.sin(turn * 1.7) * open * 0.8, oz = Math.sin(turn) * open
        for (let f = 0, k = (s * rows + n) * across * 3; f < across; f++, k += 3) {
          const x = at[k]!, y = at[k + 1]!, z = at[k + 2]!
          // One turning field at two sizes: nothing gathers in it and nothing leaves it.
          const X = 1.25 * x + slow + own, Y = 1.55 * y - 1.1 * slow, Z = 1.35 * z + 0.7 * slow
          const U = 3.1 * x - quick, V = 3.4 * y - 1.3 * quick + own, W = 3.3 * z + 0.6 * quick
          const vx = 0.62 * Math.sin(Y + 0.6) + 0.34 * Math.cos(Z) + 0.2 * Math.sin(V) + 0.1 * Math.cos(W)
          const vy = 0.52 * Math.cos(X) + 0.3 * Math.sin(Z + 1.1) + 0.2 * Math.cos(U) + 0.1 * Math.sin(W)
          const vz = 0.5 * Math.sin(X + 0.8) + 0.34 * Math.cos(Y) + 0.16 * Math.sin(U) + 0.11 * Math.cos(V)
          const side = (f / (across - 1)) * 2 - 1
          const gone = Math.max(0, -way * x)
          const wants = (lane + climb * gone + 0.24 * Math.sin(s * 2.1) - y) * (0.42 + 0.3 * (tall - 1)) * turned
          // Slowed as it nears its bounds, never stopped at one: a film pressed on a wall creases. Blown forward or
          // down over itself it would crease too, so it goes that way slowly.
          const goes = way * (back.x * pace * turned + vx * loose + ox * side), out = way * x
          at[k] = way * (out + goes * (goes > 0 ? 0.35 * (1 - smooth(-0.6, past * 0.6, out)) : 1) * dt)
          const lifts = up + wants + vy * loose + oy * side
          at[k + 1] = Math.max(-0.12, y + lifts * (lifts > 0 ? 1 - smooth(most * 0.55, most, y) : 0.25) * dt)
          at[k + 2] = z + (back.z * pace * turned + vz * loose + oz * side) * dt
        }
      }
    }
  }

  /** How much of each point is seen. */
  #show(): void {
    const { across, rows, sheets, at, deep, told } = this
    const { life } = SMOKE_VEIL, thins = SMOKE_VEIL.thins * told.tall, most = SMOKE_VEIL.most * told.tall
    const alive = this.alive
    // As much film as one point's share was when it left.
    const share = ((0.12 / (across - 1)) * 2) * (SMOKE_VEIL.rise * this.every * 2)
    const holds = Math.max(0.5, 1.6 - 0.55 * told.rich)
    for (let s = 0; s < sheets; s++) {
      for (let n = 0; n < alive; n++) {
        const a = this.#age[n]!, body = this.#body[n * sheets + s]!
        const old = Math.max(0, 1 - a / life) ** holds * smooth(-0.02, 0.1, a)
        const above = Math.max(0, n - 1), below = Math.min(alive - 1, n + 1)
        for (let f = 0; f < across; f++) {
          const i = (s * rows + n) * across + f
          const left = i - (f ? 1 : 0), right = i + (f < across - 1 ? 1 : 0), one = (s * rows + above) * across + f, two = (s * rows + below) * across + f
          const ux = at[right * 3]! - at[left * 3]!, uy = at[right * 3 + 1]! - at[left * 3 + 1]!, uz = at[right * 3 + 2]! - at[left * 3 + 2]!
          const vx = at[two * 3]! - at[one * 3]!, vy = at[two * 3 + 1]! - at[one * 3 + 1]!, vz = at[two * 3 + 2]! - at[one * 3 + 2]!
          const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx
          const area = Math.sqrt(cx * cx + cy * cy + cz * cz) + 1e-7
          const film = Math.min(1.6, (share / area) ** 0.42)
          const facing = Math.max(0.26, Math.abs(cz) / area)
          const rim = this.#rim[f]!
          const high = 1 - smooth(thins, most, at[i * 3 + 1]!)
          deep[i] = (body * told.rich ** 1.45 * 1.5 * film * old * rim * high) / facing ** 0.75
        }
      }
    }
  }
}
