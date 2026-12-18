// revolucionstyle.com/decor/artifacts/cigar/cigar-shapes.ts
//
// THE CIGAR'S MEASURE: what each vitola is, and the outlines the lathe turns.
// Pure numbers, no renderer, nothing kept.
//
// One unit is a centimetre. A vitola is a length in inches and a ring gauge
// in 64ths of an inch, as a cigar is sold; a pointed head (belicoso, torpedo,
// perfecto) tapers over a length of its own. The cigar is shown LIT and part
// smoked: what is left of the leaf, then the ash, which holds the shape of the
// leaf it was until it falls.
//
// THE LOOK RULES OF 2026-12-05 live here as shapes:
//   · the ash end is FLAT: blunt, the cigar's width all the way, ending in a
//     flat, slightly dished face (`ashProfile`);
//   · two bands, the Hypercomb band and the narrow Revolución band just below
//     it, at a fixed distance from the head whatever the vitola
//     (`CigarMeasure.band`, `.second`).
//
// The cigar lies along its own X axis, the head at -X and the lit foot at +X,
// centred on its node.

import type { LatheRing } from '../../kit/lathe.js'
import { ringNoise, seeded } from '../../kit/lathe.js'
import { MATERIAL_TINT } from '../../look/journal-look.js'

/** Every vitola the cigar can stand as, by the word the vitola seal folds to
 *  (cigar-words.ts `foldValue` of 'Petit corona' is 'petit-corona'). */
export const CIGAR_VITOLAS = [
  'petit-corona', 'corona', 'robusto', 'toro', 'gordo', 'churchill',
  'lonsdale', 'lancero', 'panatela', 'belicoso', 'torpedo', 'perfecto',
] as const
export type CigarVitola = (typeof CIGAR_VITOLAS)[number]

/** One vitola as it is sold. */
export interface CigarVitolaSize {
  /** Inches, head to foot, before it was lit. */
  readonly inches: number
  /** Ring gauge: the width across in 64ths of an inch. */
  readonly ring: number
  /** How long a pointed head tapers, in centimetres; 0 for a round cap. */
  readonly taper: number
  /** How much the middle swells over the ends (a perfecto's belly). */
  readonly belly: number
}

/** The nine wrapper shades, lightest to darkest, by the wrapper seal's word:
 *  the kit's leaf tints (look/journal-look.ts `MATERIAL_TINT.leaf`). */
export const CIGAR_SHADES = Object.freeze(Object.keys(MATERIAL_TINT.leaf) as (keyof typeof MATERIAL_TINT.leaf)[])
export type CigarShade = keyof typeof MATERIAL_TINT.leaf

/** The shade the kit's leaf is made in when nothing else is asked for. */
export const CIGAR_DEFAULT_SHADE: CigarShade = 'habano'

/** Is this word one of the nine shades? */
export const isCigarShade = (word: unknown): word is CigarShade =>
  typeof word === 'string' && Object.hasOwn(MATERIAL_TINT.leaf, word)

/** The sizes the trade sells each vitola at, near enough to read as itself. */
export const CIGAR_VITOLA_SIZES: Readonly<Record<CigarVitola, CigarVitolaSize>> = Object.freeze({
  'petit-corona': { inches: 4.5, ring: 42, taper: 0, belly: 0 },
  'corona': { inches: 5.5, ring: 42, taper: 0, belly: 0 },
  'robusto': { inches: 5, ring: 50, taper: 0, belly: 0 },
  'toro': { inches: 6, ring: 52, taper: 0, belly: 0 },
  'gordo': { inches: 6, ring: 60, taper: 0, belly: 0 },
  'churchill': { inches: 7, ring: 47, taper: 0, belly: 0 },
  'lonsdale': { inches: 6.5, ring: 42, taper: 0, belly: 0 },
  'lancero': { inches: 7.5, ring: 38, taper: 0, belly: 0 },
  'panatela': { inches: 6, ring: 34, taper: 0, belly: 0 },
  'belicoso': { inches: 5.5, ring: 52, taper: 1.8, belly: 0 },
  'torpedo': { inches: 6.125, ring: 52, taper: 2.3, belly: 0 },
  'perfecto': { inches: 5, ring: 48, taper: 1.9, belly: 0.09 },
})

export const CIGAR_DEFAULT_VITOLA: CigarVitola = 'robusto'

/** Is this word a vitola the cigar can stand as? */
export const isCigarVitola = (word: unknown): word is CigarVitola =>
  typeof word === 'string' && (CIGAR_VITOLAS as readonly string[]).includes(word)

const CM_PER_INCH = 2.54

/** How much of the cigar has burned to ash, and the most and least ash it
 *  carries: a long cigar's ash is long, and no ash holds past three
 *  centimetres or so before it falls. */
const SMOKED = 0.2
const ASH_LEAST = 2.2
const ASH_MOST = 3.2
/** What is lost to the air as it burns, beyond what the ash keeps. */
const BURNED_AWAY = 0.02

/** The main band starts this far from the head (past the taper of a
 *  pointed one), and is this wide; the second band follows a hair after it.
 *  Both are the label's artwork as ruled (D-7): their widths are not the
 *  journal's to change. */
const BAND_FROM_HEAD = 2
const BAND_WIDE = 1.8
const SECOND_GAP = 0.12
const SECOND_WIDE = 0.6

/** The wrapper leaf is wound on in a spiral: where its lap starts (in turns
 *  around), and one turn for this many centimetres of the roll. Paint and
 *  shape agree on both. */
export const CIGAR_LAP_START = 0.3
const LAP_CM_PER_TURN = 4.3
/** How high one turn of leaf sits on the turn it laps, as a part of the radius. */
const LAP_STEP = 0.017

/** The cigar's measure, as one vitola, laid along X and centred. */
export interface CigarMeasure {
  readonly vitola: CigarVitola
  /** The radius of the roll. */
  readonly radius: number
  /** Where the head is, where the leaf burns to, where the ash ends. */
  readonly head: number
  readonly burn: number
  readonly end: number
  /** How long the ash is. */
  readonly ash: number
  /** How long the head's cap (round) or taper (pointed) runs. */
  readonly cap: number
  readonly pointed: boolean
  readonly belly: number
  /** The two bands, from and to along X. */
  readonly band: { readonly from: number; readonly to: number }
  readonly second: { readonly from: number; readonly to: number }
  /** How many turns the wrapper's lap makes head to foot. */
  readonly lapTurns: number
}

/** The measure of a vitola, lit and part smoked. */
export function cigarMeasure(vitola: CigarVitola): CigarMeasure {
  const size = CIGAR_VITOLA_SIZES[vitola] ?? CIGAR_VITOLA_SIZES[CIGAR_DEFAULT_VITOLA]
  const length = size.inches * CM_PER_INCH
  const radius = (size.ring / 64) * CM_PER_INCH / 2
  const ash = Math.max(ASH_LEAST, Math.min(ASH_MOST, length * SMOKED))
  const leaf = length * (1 - SMOKED - BURNED_AWAY)
  const head = -(leaf + ash) / 2
  const burn = head + leaf
  const pointed = size.taper > 0
  const cap = pointed ? size.taper : radius * 0.92
  const bandFrom = head + Math.max(BAND_FROM_HEAD, cap + 0.6)
  const bandTo = bandFrom + BAND_WIDE
  const secondFrom = bandTo + SECOND_GAP
  return {
    vitola,
    radius,
    head,
    burn,
    end: burn + ash,
    ash,
    cap,
    pointed,
    belly: size.belly,
    band: { from: bandFrom, to: bandTo },
    second: { from: secondFrom, to: secondFrom + SECOND_WIDE },
    lapTurns: leaf / LAP_CM_PER_TURN,
  }
}

/** The room the cigar takes, centred on its node: its length and a little
 *  over, and room above and below for the ember's glow. */
export function cigarExtent(measure: CigarMeasure): { readonly x: number; readonly y: number; readonly z: number } {
  return { x: measure.end - measure.head + 1, y: measure.radius * 2 + 2.4, z: measure.radius * 2 + 1.2 }
}

/** The roll's radius at `x` along the body: the cigar's own, swelled in the
 *  middle where the vitola has a belly. */
export function radiusAt(measure: CigarMeasure, x: number): number {
  if (!measure.belly) return measure.radius
  const t = Math.max(0, Math.min(1, (x - measure.head) / (measure.burn - measure.head)))
  return measure.radius * (1 + measure.belly * (Math.sin(Math.PI * t) - 0.5))
}

// ── outlines ──────────────────────────────────────────────────────────

/** The steps a quality tier turns the cigar in: how many around, and the
 *  most rings along the body. The leaf's lap is a step one segment wide, so
 *  the body needs more around than anything else. */
export const CIGAR_SEGMENTS = Object.freeze({
  high: { leaf: 96, round: 64, rings: 90 },
  mid: { leaf: 80, round: 48, rings: 70 },
  low: { leaf: 56, round: 32, rings: 48 },
} as const)

/** How wide a pointed head is at its very tip, as a part of the roll's
 *  radius: a torpedo or a belicoso comes to a point, rounded off, never to a
 *  needle and never to a dome. */
export const CIGAR_TIP = 0.1

/** How a pointed head fills out, from its tip (`s` 0) to the roll (`s` 1),
 *  as a part of the roll's radius: a cone that eases into the roll, steep at
 *  the tip and level where it meets the body, so it reads as a point. The
 *  higher `ease`, the more of the taper is spent easing into the roll. */
export const pointedHead = (s: number, ease = 1.6): number => {
  const t = Math.max(0, Math.min(1, s))
  return CIGAR_TIP + (1 - CIGAR_TIP) * (1 - (1 - t) ** ease)
}

/** How steeply every pointed head leaves its tip, in radii of the roll for
 *  each centimetre along it: a torpedo's 2.3 cm taper at its ease. */
const TIP_STEEP = (1 - CIGAR_TIP) * 1.6 / 2.3

/** The ease of a pointed head `cap` centimetres long: a point at the same
 *  angle whatever its length, so a short taper (a belicoso's) is a cone
 *  nearly all the way and never swells into a dome, and a long one (a
 *  torpedo's) spends more of its length easing into the roll. */
export const pointedEase = (cap: number): number =>
  Math.max(1.15, Math.min(1.6, TIP_STEEP * cap / (1 - CIGAR_TIP)))

/** The body: the head (a round cap, or a pointed taper closed to a point),
 *  then the roll out to the burn line. */
export function bodyProfile(measure: CigarMeasure, rings: number = CIGAR_SEGMENTS.high.rings): LatheRing[] {
  const out: LatheRing[] = []
  const { head, cap, burn } = measure
  const steps = 12
  if (measure.pointed) {
    // The tip: a little round end, as a roller closes a point with a twist
    // of leaf, then the cone out to the roll.
    const tip = CIGAR_TIP * radiusAt(measure, head)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * (Math.PI / 2)
      out.push({ x: head - tip * Math.cos(a), r: tip * Math.sin(a) })
    }
    const ease = pointedEase(cap)
    for (let i = 0; i <= steps; i++) {
      const s = i / steps
      const x = head + cap * s
      out.push({ x, r: radiusAt(measure, x) * pointedHead(s, ease) })
    }
  } else {
    // A quarter of an ellipse, closed at the very end.
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2)
      const x = head + cap * (1 - Math.cos(a))
      out.push({ x, r: radiusAt(measure, x) * Math.sin(a) })
    }
  }
  const from = head + cap
  const step = Math.max(0.09, (burn - from) / Math.max(8, rings))
  for (let x = from + step; x < burn - step * 0.25; x += step) out.push({ x, r: radiusAt(measure, x) })
  out.push({ x: burn, r: radiusAt(measure, burn) })
  return out
}

/** How far down the leaf's picture each ring of the body is (0 head, 1
 *  foot), by drawn length, exactly as the lathe lays its `v`. */
export function bodyV(profile: readonly LatheRing[]): (x: number) => number {
  const along = new Float64Array(profile.length)
  for (let i = 1; i < profile.length; i++) {
    along[i] = along[i - 1] + Math.hypot(profile[i].x - profile[i - 1].x, profile[i].r - profile[i - 1].r)
  }
  const total = along[profile.length - 1] || 1
  return (x: number): number => {
    if (x <= profile[0].x) return 0
    for (let i = 1; i < profile.length; i++) {
      if (x <= profile[i].x) {
        const span = profile[i].x - profile[i - 1].x
        const t = span > 0 ? (x - profile[i - 1].x) / span : 1
        return (along[i - 1] + (along[i] - along[i - 1]) * t) / total
      }
    }
    return 1
  }
}

/** The body's surface: the leaf's lap is a real step that winds round it,
 *  and the bunch underneath is never perfectly round. */
export function leafSurface(measure: CigarMeasure, vOf: (x: number) => number): (x: number, angle: number, r: number) => number {
  const lip = measure.head + measure.cap * 0.6
  return (x, angle, r) => {
    // How far past the lap line this point is, in turns: 0 right on the lip.
    const turn = angle / (Math.PI * 2) - CIGAR_LAP_START - measure.lapTurns * vOf(x)
    const past = turn - Math.floor(turn)
    // Highest at the lip, sinking back to level over most of a turn. Faded
    // out on the head, which has its own rounds of leaf, and at the burn.
    const live = Math.min(1, Math.max(0, (x - lip) / 0.6)) * Math.min(1, Math.max(0, (measure.burn - x) / 0.25))
    const lap = measure.radius * LAP_STEP * (1 - past) ** 1.5 * live
    const bunch = 0.009 * ringNoise(x * 0.7, angle, 3) + 0.004 * ringNoise(x * 2.1, angle, 12)
    return r * (1 + bunch) + lap
  }
}

/** A paper band from `from` to `to`: lifted off the leaf by its own
 *  thickness, with an edge you can see. */
export function bandProfile(measure: CigarMeasure, from: number, to: number): LatheRing[] {
  const lift = measure.radius * (LAP_STEP + 0.024)
  const at = (x: number): number => radiusAt(measure, x)
  return [
    { x: from, r: at(from) + measure.radius * 0.002 },
    { x: from + 0.004, r: at(from) + lift },
    { x: (from + to) / 2, r: at((from + to) / 2) + lift },
    { x: to - 0.004, r: at(to) + lift },
    { x: to, r: at(to) + measure.radius * 0.002 },
  ]
}

/** How far down the ash's picture its side runs; the rest is its end face. */
export const ashSide = (measure: CigarMeasure): number => measure.ash / (measure.ash + measure.radius)

/**
 * THE ASH, in its own space: from the burn line (0) out to its end. The end
 * is FLAT (2026-12-05): ash keeps the cigar's width all the way and stops at
 * a flat, slightly dished face, the way it stood against the leaf that
 * burned. Never a point, never a dome. Where it meets the leaf it starts a
 * hair narrower, so the ember's ring stands proud of it at the join (W2-DESK,
 * from Milestone 1: the join was only a thin orange line).
 */
export function ashProfile(measure: CigarMeasure, rings = 30): LatheRing[] {
  const out: LatheRing[] = []
  const wide = radiusAt(measure, measure.burn) * 1.012
  const ash = measure.ash
  out.push({ x: 0, r: wide * 0.985 }, { x: 0.08, r: wide * 0.996 })
  const step = Math.max(0.06, (ash - 0.05) / rings)
  for (let x = 0.16; x < ash - 0.05; x += step) out.push({ x, r: wide })
  // A crumbled corner, not a curve.
  out.push({ x: ash - 0.05, r: wide })
  out.push({ x: ash, r: wide * 0.95 })
  // The face: flat across, dished a hair toward its middle.
  out.push({ x: ash + 0.012, r: wide * 0.86 })
  out.push({ x: ash + 0.004, r: wide * 0.6 })
  out.push({ x: ash - 0.02, r: wide * 0.3 })
  out.push({ x: ash - 0.03, r: 0 })
  return out
}

/** The glowing ring at the burn line: a charred lip a little proud of the
 *  leaf and the ash, an uneven thread of fire along it (its picture). */
export function emberProfile(measure: CigarMeasure): LatheRing[] {
  const r = radiusAt(measure, measure.burn)
  return [
    { x: -0.16, r: r * 1.0 },
    { x: -0.08, r: r * 1.022 },
    { x: 0, r: r * 1.04 },
    { x: 0.06, r: r * 1.044 },
    { x: 0.12, r: r * 1.03 },
    { x: 0.18, r: r * 1.0 },
  ]
}

/** The cherry under the ash, shown when the ash is knocked off. */
export function cherryProfile(measure: CigarMeasure): LatheRing[] {
  const r = radiusAt(measure, measure.burn)
  const out: LatheRing[] = []
  for (let i = 0; i < 10; i++) {
    const t = i / 10
    out.push({ x: 0.5 * Math.sin(t * Math.PI / 2), r: r * 0.94 * Math.cos(t * Math.PI / 2) })
  }
  out.push({ x: 0.5, r: 0 })
  return out
}

/** Where the ash is ringed, as a fraction of its length: each ring a draw
 *  the smoker took. The shape and the paint both read this, so a groove is
 *  dark exactly where it is cut. */
export interface CigarAshGroove {
  readonly at: number
  readonly width: number
  readonly depth: number
}

/** The ash's rings, the same for every cigar: where the smoker drew. Close
 *  and many, as a good ash stacks like coins (W2-DESK: Milestone 1 saw an even
 *  grey cylinder at 4x), a few cut deeper than the rest. */
export function ashGrooves(): CigarAshGroove[] {
  const rand = seeded(77)
  const out: CigarAshGroove[] = []
  let at = 0.07
  while (at < 0.93) {
    const deep = rand() < 0.3
    out.push({ at, width: 0.006 + rand() * 0.01, depth: deep ? 0.03 + rand() * 0.025 : 0.012 + rand() * 0.016 })
    at += 0.045 + rand() * 0.07
  }
  return out
}

/** The ash's surface: cut where it is ringed, lumpy, flaking, and left alone
 *  at the burn line so it meets the leaf cleanly. */
export function ashSurface(measure: CigarMeasure, grooves: readonly CigarAshGroove[]): (x: number, angle: number, r: number) => number {
  return (x, angle, r) => {
    const v = x / measure.ash
    let cut = 0
    for (const groove of grooves) {
      // A ring is never level all the way round: it wanders with the angle.
      const wander = 0.006 * Math.sin(angle * 3 + groove.at * 40)
      cut += groove.depth * Math.exp(-(((v - groove.at - wander) / groove.width) ** 2))
    }
    const lump = 0.04 * ringNoise(x * 0.9, angle, 31)
    const flake = 0.026 * ringNoise(x * 2.3, angle, 5) + 0.008 * Math.sin(x * 37 + angle * 9)
    // The end crumbles unevenly: its rim and its face wander with the angle.
    const crumble = x > measure.ash - 0.12 ? 0.05 * ringNoise(3.1, angle, 57) + 0.02 * Math.sin(angle * 11 + 1.7) : 0
    const free = Math.min(1, x / 0.3)
    return r * (1 + free * (lump + flake + crumble - Math.min(0.06, cut)))
  }
}
