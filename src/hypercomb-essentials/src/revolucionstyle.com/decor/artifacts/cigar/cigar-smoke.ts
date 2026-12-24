// revolucionstyle.com/decor/artifacts/cigar/cigar-smoke.ts
//
// THE CIGAR'S SMOKE, as numbers: where every mote is, how large and how
// thick. Pure: no renderer, no page. The artifact writes each mote into a
// particle cloud (cigar-decor.ts); this file only moves them.
//
// WHERE IT GOES. The cigar stands to the LEFT of the journal's header, level
// with its words (owner ruling of 2026-12-05, D-27). So its smoke leaves the
// ember as a thin line, lifts a little, and is taken by a slow draft to the
// RIGHT, across the header's words: the draft holds it in a LANE about as
// high as the cigar's own middle, where it wanders, widens and thins. It
// never falls below a FLOOR a little under the ember (`CIGAR_SMOKE.sink`,
// in centimetres of cigar), so the plume can cross the header and can never
// reach the sheet below it and lie over the sheet's words.
//
// HOW FAR. The header is about the same size in the room whatever the
// screen; the cigar beside it is drawn smaller on a narrow one. A plume
// measured only in centimetres of cigar would stop short of the header's end
// on a phone. So the draft carries the smoke at least `reachWorld` across the
// world whatever size the cigar stands at (`reachOf`): on a narrow screen the
// draft runs faster through the cigar's own centimetres, and more smoke
// leaves the ember so the line stays as dense. Until the scene lends the
// header's span itself (a CT1 note of W1-21), this is a stand-in for it.
//
// HOW THICK. The plume darkens a light ground and lightens a dark one. It is
// as thick as it needs to be to be SEEN the same on every look (one mote at
// its thickest changes its ground's luminance by `strength`), and never so
// thick that the header's words under it lose 3:1: as many motes as the
// plume lays one over another (`overlap`) together stay under
// `smokeCeiling(look)`, the most smoke, laid over both the ink and the
// ground, that keeps that contrast (`smokeMost`).
//
// HOLDING STILL. With less motion asked for (`DecorScene.calm`), the plume is
// still made, so the cigar is still seen to smoke, and then nothing in it
// moves of its own: no mote is emitted, none travels, none fades. It is held
// at the ember, not in the room: when the frame stands the cigar elsewhere or
// at another size, the held plume is carried with the ember (`step` answers
// that it moved), so it never stays behind over what the cigar has left.
//
// STANDING ALONE (`up`). A cigar in a shallow band of its own has no header to
// cross: its smoke climbs from the ember, turns back and curls over the
// cigar's own length, never higher than `SMOKE_UP.most` above the ember and
// never far past the lit end.
//
// IN STRANDS. Every mote belongs to one of a few strands, and each strand has
// its own colour and thickness, given by whoever draws it: a smoke that tasted
// of two families leaves in two tints, side by side. Told nothing there is one
// strand and it is the line it always was. `told` says how many motes leave,
// how wide each is, and how many strands they leave in.
//
// Everything is measured in the cigar's own units (a centimetre of cigar,
// `unit` long in the world), so a cigar stood small smokes small.

import { seeded } from '../../kit/lathe.js'
import { contrast, luminance, mix, type Look } from '../../look/journal-look.js'

/** How the plume moves, in centimetres of cigar and seconds. */
export const CIGAR_SMOKE = Object.freeze({
  /** Motes alive at most, at each quality tier, with the draft at its own
   *  pace. A cigar stood small carries its smoke further and needs up to
   *  `reachMost` times as many (`smokeCapacity`). */
  capacity: { high: 460, mid: 340, low: 220 },
  /** Motes a second at rest, and at the height of a draw. */
  rate: 40,
  rateDraw: 150,
  /** How long one mote lives, as the look's motion says smoke lives. */
  life: 7,
  /** How fast a mote leaves the ember upward, slowing as it cools. */
  rise: 0.9,
  /** How fast it would keep climbing on its own, held by the draft. */
  lift: 0.06,
  /** The draft that carries it to the right. */
  draft: 4,
  /** How long, after leaving the ember, before the draft has it fully. */
  takes: 0.7,
  /** How far under the ember the draft's lane runs: the cigar's middle. */
  lane: 1.1,
  /** How hard the draft holds a mote to its lane. */
  hold: 0.7,
  /** The floor: no mote is ever further than this under the ember. */
  sink: 1.8,
  /** The least the draft carries the smoke across the world, in world
   *  units: the header's span beside the cigar on the stage's page plane
   *  (about 17 to 20 at every viewport the harness measures, 2026-12-09),
   *  and a little over, so the plume crosses it whatever size the cigar is
   *  drawn at. A stand-in until the scene lends that span (CT1). */
  reachWorld: 24,
  /** The most the draft is ever quickened for a cigar stood small. */
  reachMost: 2.5,
  /** How much one mote, at its thickest, changes its ground's luminance:
   *  how strongly the plume is to be seen, on any look. */
  strength: 0.14,
  /** How many motes, at their thickest, the plume lays one over another
   *  where it is thickest (the harness measured at most 3.7 over the
   *  header, 2026-12-09). Together they stay under the look's ceiling. It
   *  is the thickest plume's figure, not every plume's: on the evening's
   *  dark ground the same plume measured 2.8 at most, so the header holds
   *  4.2:1 or better there, not the bare 3:1 this bound allows. */
  overlap: 3.7,
} as const)

/** How it moves standing alone, in centimetres of cigar and seconds. */
export const SMOKE_UP = Object.freeze({
  /** How fast it leaves the ember, and how high the lane it curls in runs. */
  rise: 2.3,
  lane: 1.45,
  /** How hard it is held to that lane. */
  hold: 0.55,
  /** The highest a mote's middle is ever above the ember, and the furthest
   *  past the lit end it is ever carried. */
  most: 3.1,
  past: 0.7,
  /** How much a mote widens each second. */
  widens: 0.27,
  /** Motes a second, beside the header's: a shorter way, as thick a line. */
  rate: 1.3,
} as const)

/** The strands motes are dealt to in turn. */
export const SMOKE_STRANDS = 12

/** What is told of the smoke: how many motes and how wide, times today's,
 *  and how many tints leave the ember side by side. */
export interface SmokeTold { much: number; wide: number; tints: number }

/** The most smoke (0 to 1) that may lie over the header and keep its words
 *  at 3:1: smoke laid over the loud ink and over the ground alike. Measured
 *  from the look, so a setting's own smoke and ground are honoured. */
export function smokeCeiling(look: Pick<Look, 'inkLoud' | 'ground' | 'smoke'>, at = 3): number {
  let most = 0
  for (let a = 0; a <= 1.0001; a += 0.01) {
    if (contrast(mix(look.inkLoud, look.smoke, a), mix(look.ground, look.smoke, a)) < at) break
    most = a
  }
  return most
}

/** How thick the plume is where `layers` motes, each `alpha` thick, lie one
 *  over another. */
export const smokeLaid = (alpha: number, layers: number = CIGAR_SMOKE.overlap): number => 1 - (1 - alpha) ** layers

/**
 * The most one mote may hold on a look: as thick as it takes to change the
 * ground's luminance by `strength` (so the plume reads alike on a light and a
 * dark ground), and never so thick that `overlap` of them together pass the
 * look's ceiling. Where the two disagree, the header wins.
 */
export function smokeMost(look: Pick<Look, 'inkLoud' | 'ground' | 'smoke'>): number {
  const ground = luminance(look.ground)
  let seen = 1
  for (let a = 0.005; a <= 1.0001; a += 0.005) {
    if (Math.abs(luminance(mix(look.ground, look.smoke, a)) - ground) >= CIGAR_SMOKE.strength) { seen = a; break }
  }
  return Math.max(0, Math.min(seen, smokeBound(look)))
}

/** The most one mote may hold with the header's words still at 3:1 under as
 *  many of them as the plume lays one over another. */
export const smokeBound = (look: Pick<Look, 'inkLoud' | 'ground' | 'smoke'>, layers: number = CIGAR_SMOKE.overlap): number =>
  1 - (1 - smokeCeiling(look)) ** (1 / layers)

/** How much faster than its own pace the draft runs for a cigar whose
 *  centimetre is `unit` long in the world: enough that the plume's own reach
 *  (`draft` × `life` centimetres) comes to `reachWorld`, never slower than
 *  its pace and never more than `reachMost` times it. */
export function reachOf(unit: number): number {
  const own = CIGAR_SMOKE.draft * CIGAR_SMOKE.life * Math.max(1e-6, unit || 1)
  return Math.max(1, Math.min(CIGAR_SMOKE.reachMost, CIGAR_SMOKE.reachWorld / own))
}

/** The motes a plume needs room for at a quality tier: as many as the
 *  quickest draft keeps alive. */
export const smokeCapacity = (tier: keyof typeof CIGAR_SMOKE.capacity): number =>
  Math.ceil(CIGAR_SMOKE.capacity[tier] * CIGAR_SMOKE.reachMost)

/** A point in the world. */
export interface SmokePoint { x: number; y: number; z: number }

/** One mote, as written into the cloud. */
export interface SmokeMote {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly size: number
  readonly spin: number
  readonly alpha: number
  /** Its strand: which tint it wears (0 to `SMOKE_STRANDS` - 1). */
  readonly strand: number
}

export class CigarSmoke {
  readonly capacity: number
  readonly #x: Float32Array
  readonly #y: Float32Array
  readonly #z: Float32Array
  /** Height the mote left the ember at. */
  readonly #from: Float32Array
  /** The lowest it may ever go: `sink` under where it left. */
  readonly #floor: Float32Array
  readonly #age: Float32Array
  readonly #life: Float32Array
  readonly #spin: Float32Array
  readonly #body: Float32Array
  readonly #rise: Float32Array
  readonly #thick: Float32Array
  readonly #random: () => number
  #next = 0
  #owed = 0
  /** The most one mote may hold, on the look it was last shown. */
  #most = 0.2
  /** Nothing moves of its own while this is set: calm. */
  #held = false
  /** Where the ember was, and how long a centimetre of cigar, when the held
   *  plume was last written there. */
  #heldAt: { x: number; y: number; z: number; unit: number } | null = null
  /** What is told of it; the artifact eases these numbers in place. */
  readonly told: SmokeTold = { much: 1, wide: 1, tints: 1 }
  /** Standing alone, it curls back this far, in centimetres of cigar along
   *  the world's x and z; null beside a header. */
  up: { x: number; z: number } | null = null
  /** One mote, written again for each it hands out. */
  readonly #mote = { x: 0, y: 0, z: 0, size: 0, spin: 0, alpha: 0, strand: 0 }

  constructor(capacity: number, seed = 5) {
    this.capacity = Math.max(1, Math.floor(capacity))
    const n = this.capacity
    this.#x = new Float32Array(n); this.#y = new Float32Array(n); this.#z = new Float32Array(n)
    this.#from = new Float32Array(n)
    this.#floor = new Float32Array(n)
    this.#age = new Float32Array(n).fill(-1)
    this.#life = new Float32Array(n)
    this.#spin = new Float32Array(n)
    this.#body = new Float32Array(n)
    this.#rise = new Float32Array(n)
    this.#thick = new Float32Array(n)
    this.#random = seeded(seed)
  }

  /** Whether it is holding still (calm). Let go, it moves again from where
   *  it is. */
  get held(): boolean {
    return this.#held
  }

  set held(value: boolean) {
    this.#held = !!value
    if (!this.#held) this.#heldAt = null
  }

  /** Thick enough to read on this look's ground, never so thick the header
   *  under it loses 3:1 (`smokeMost`). */
  lookAt(look: Pick<Look, 'inkLoud' | 'ground' | 'smoke'>): void {
    this.#most = smokeMost(look)
  }

  /** The most one mote may hold, on the look it was last shown. */
  get most(): number {
    return this.#most
  }

  /** Let every mote go: another cigar burns here now. */
  clear(): void {
    this.#age.fill(-1)
    this.#owed = 0
    this.#heldAt = null
  }

  /** How far a mote's strand lies from the middle of them all, -1 to 1:
   *  nothing with one tint. */
  #aside(i: number): number {
    const tints = this.told.tints
    return tints < 2 ? 0 : ((i % SMOKE_STRANDS) % tints) / (tints - 1) * 2 - 1
  }

  /** How many motes are alive. */
  get alive(): number {
    let n = 0
    for (let i = 0; i < this.capacity; i++) if (this.#age[i] >= 0) n++
    return n
  }

  #emit(from: SmokePoint, unit: number, strength: number): void {
    const i = this.#next
    const random = this.#random
    // A thin thread leaves from one spot at one pace, or it comes apart in beads.
    const { wide } = this.told, loose = Math.min(1, wide) ** 2
    this.#next = (this.#next + 1) % this.capacity
    this.#x[i] = from.x + (random() - 0.5) * 0.14 * unit * loose
    this.#y[i] = from.y + random() * 0.04 * unit
    this.#z[i] = from.z + (random() - 0.5) * 0.2 * unit * loose
    this.#from[i] = from.y
    this.#floor[i] = from.y - CIGAR_SMOKE.sink * unit
    this.#age[i] = 0
    this.#life[i] = CIGAR_SMOKE.life * (0.75 + random() * 0.5)
    this.#spin[i] = random() * Math.PI * 2
    this.#body[i] = 0.3 + random() * 0.16 + strength * 0.2
    const pace = 0.85 + random() * 0.3
    this.#rise[i] = CIGAR_SMOKE.rise * (pace + (1 - pace) * (1 - loose)) * (1 + strength * 0.35)
    this.#thick[i] = 0.62 + random() * 0.18 + strength * 0.2
    this.#body[i]! *= wide
    if (wide > 1) this.#x[i]! += (this.#x[i]! - from.x) * (wide - 1) * 3
    this.#z[i]! += this.#aside(i) * 0.3 * unit
    if (this.up) {
      this.#rise[i] = SMOKE_UP.rise * (0.85 + (this.#rise[i]! / CIGAR_SMOKE.rise - 0.85) * 0.6)
      this.#floor[i] = from.y - 0.1 * unit
    }
  }

  /**
   * Burn on for `dt` seconds: emit from `from` (the top of the ember, in the
   * world) and move every mote. `unit` is a centimetre of cigar in the
   * world; `breath` is 0 at rest and 1 at the height of a draw. Held, nothing
   * moves of its own, and the plume is only carried with the ember if the
   * ember has moved or the cigar been sized again. Answers whether any mote
   * moved, so a held plume is written again only when it has.
   */
  step(dt: number, time: number, from: SmokePoint, unit: number, breath: number): boolean {
    const u = unit || 1
    if (this.#held) return this.#follow(from, u)
    const up = this.up
    const reach = up ? SMOKE_UP.rate : reachOf(u)
    const draft = CIGAR_SMOKE.draft * reach
    this.#owed += (CIGAR_SMOKE.rate + (CIGAR_SMOKE.rateDraw - CIGAR_SMOKE.rate) * breath) * reach * this.told.much * dt
    while (this.#owed >= 1) {
      this.#owed -= 1
      this.#emit(from, u, breath)
    }
    for (let i = 0; i < this.capacity; i++) {
      if (this.#age[i] < 0) continue
      const a = (this.#age[i] += dt)
      if (a >= this.#life[i]) { this.#age[i] = -1; continue }
      if (up) { this.#curl(i, a, dt, time, from, u, up); continue }
      // Every mote reads the same slow field, so neighbours move together and
      // the smoke holds as a ribbon; the field grows the further it has
      // travelled, which is where a ribbon wanders and then tears.
      const x = this.#x[i] / u, y = this.#y[i] / u, z = this.#z[i] / u
      const far = Math.max(0, x - from.x / u)
      const sway = Math.min(1.2, 0.06 + 0.05 * far + 0.006 * far * far)
      const swayX = sway * 0.5 * Math.sin(0.7 * x - 1.1 * time + 1.7)
      const swayY = sway * (Math.sin(0.85 * x - 1.25 * time + z * 0.8) + 0.5 * Math.sin(2.1 * x + 0.7 * time))
      const swayZ = sway * 0.6 * Math.cos(0.75 * x - 1.05 * time)
      const carried = 1 - Math.exp(-a / CIGAR_SMOKE.takes)
      // Off its lane, the draft eases it back; the rise off the ember dies away.
      const offLane = y - (this.#from[i] / u - CIGAR_SMOKE.lane + this.#aside(i) * 0.55)
      const vx = draft * carried + swayX
      const vy = this.#rise[i] * Math.exp(-a * 1.1) + CIGAR_SMOKE.lift + carried * (swayY - CIGAR_SMOKE.hold * offLane)
      this.#x[i] += vx * u * dt
      this.#y[i] = Math.max(this.#floor[i], this.#y[i] + vy * u * dt)
      this.#z[i] += swayZ * u * dt
    }
    return true
  }

  /** Standing alone: up from the ember, back over the cigar, curling. */
  #curl(i: number, a: number, dt: number, time: number, from: SmokePoint, u: number, back: { x: number; z: number }): void {
    const aside = this.#aside(i)
    const x = (this.#x[i]! - from.x) / u, y = (this.#y[i]! - from.y) / u
    const turned = 1 - Math.exp(-a / 1.1)
    // Neighbours read one field, so they roll together; each strand rolls a
    // little after the last.
    // No two motes keep quite one pace, and a thin thread keeps closer.
    const loose = Math.sin(this.#spin[i]!) * Math.min(1, this.told.wide)
    const roll = 1.25 * x + 0.5 * y + 1.5 * time + aside * 1.4 + loose * 0.5
    const curl = turned * Math.min(1.05, 0.25 + 0.14 * Math.abs(x))
    const pace = turned * (1 + 0.28 * loose) / (CIGAR_SMOKE.life * 0.85)
    const lane = SMOKE_UP.lane + aside * 0.6 + 0.3 * Math.sin(0.55 * x + 0.4 * time) + turned * loose * 0.35
    // Never far past the lit end, whichever way round the cigar was turned.
    const way = back.x > 0 ? -1 : 1, past = way * (this.#x[i]! + (back.x * pace + curl * Math.cos(roll)) * u * dt - from.x)
    this.#x[i] = from.x + way * Math.min(SMOKE_UP.past * u, past)
    this.#z[i]! += (back.z * pace + curl * 0.3 * Math.sin(roll * 0.7)) * u * dt
    const vy = this.#rise[i]! * Math.exp(-a * 0.8) + turned * (curl * Math.sin(roll) - SMOKE_UP.hold * (y - lane))
    this.#y[i] = Math.max(this.#floor[i]!, Math.min(from.y + SMOKE_UP.most * u, this.#y[i]! + vy * u * dt))
  }

  /** Held: carry every mote, its height of leaving and its floor with the
   *  ember, moved and sized about it as the cigar was. Answers whether
   *  anything moved. */
  #follow(from: SmokePoint, unit: number): boolean {
    const was = this.#heldAt
    if (!was) {
      this.#heldAt = { x: from.x, y: from.y, z: from.z, unit }
      return false
    }
    const k = unit / (was.unit || 1)
    const still = 1e-6 * unit
    if (Math.abs(from.x - was.x) <= still && Math.abs(from.y - was.y) <= still && Math.abs(from.z - was.z) <= still && Math.abs(k - 1) <= 1e-6) return false
    for (let i = 0; i < this.capacity; i++) {
      if (this.#age[i] < 0) continue
      this.#x[i] = from.x + (this.#x[i] - was.x) * k
      this.#y[i] = from.y + (this.#y[i] - was.y) * k
      this.#z[i] = from.z + (this.#z[i] - was.z) * k
      this.#from[i] = from.y + (this.#from[i] - was.y) * k
      this.#floor[i] = from.y + (this.#floor[i] - was.y) * k
    }
    this.#heldAt = { x: from.x, y: from.y, z: from.z, unit }
    return true
  }

  /** Every mote alive, as it is to be drawn; `index` is its slot. The mote
   *  handed out is one, written again each time: read it, never keep it. */
  each(unit: number, visit: (index: number, mote: SmokeMote) => void): void {
    const u = unit || 1
    const widens = (this.up ? SMOKE_UP.widens : 0.66) * this.told.wide
    for (let i = 0; i < this.capacity; i++) {
      const a = this.#age[i]
      if (a < 0) continue
      const t = a / this.#life[i]
      const fadeIn = Math.min(1, a / 0.3)
      const mote = this.#mote
      mote.x = this.#x[i]!; mote.y = this.#y[i]!; mote.z = this.#z[i]!
      mote.size = (this.#body[i]! + a * widens) * u
      mote.spin = this.#spin[i]! + a * 0.25
      mote.alpha = Math.min(1, this.#thick[i]!) * this.#most * fadeIn * (1 - t) ** 1.3
      mote.strand = i % SMOKE_STRANDS
      visit(i, mote)
    }
  }

  /** Whether slot `index` holds a mote. */
  has(index: number): boolean {
    return this.#age[index] >= 0
  }

  /** How far the lowest mote is above its own floor (`sink` under where it
   *  left the ember): never below nought. For a spec. */
  lowestAboveFloor(): number {
    let least = Infinity
    for (let i = 0; i < this.capacity; i++) if (this.#age[i] >= 0) least = Math.min(least, this.#y[i] - this.#floor[i])
    return least
  }

  /** The farthest any mote has gone under where it left, in world units. */
  deepestUnderEmber(): number {
    let most = 0
    for (let i = 0; i < this.capacity; i++) if (this.#age[i] >= 0) most = Math.max(most, this.#from[i] - this.#y[i])
    return most
  }

  /** The lowest any mote is, in the world. For a spec. */
  lowest(): number {
    let least = Infinity
    for (let i = 0; i < this.capacity; i++) if (this.#age[i] >= 0) least = Math.min(least, this.#y[i])
    return least
  }
}
