// revolucionstyle.com/decor/artifacts/cigar/cigar-shapes.ts
//
// THE CIGAR'S MEASURE: where on the one cigar form its parts lie, and the
// outlines the lathe turns. Pure numbers, no renderer, nothing kept.
//
// One unit is a centimetre. WHAT A VITOLA IS is no longer said here: the one
// size table, the one outline and the one wrapper-to-leaf reader are the
// cigar form's (revolucionstyle.com/cigar/cigar-form.ts, W3-R06), and this
// cigar is turned from them (W3-R11): its length and gauge are the trade's,
// its round cap or pointed head and a perfecto's belly are the form's
// outline, so the cigar on the desk, the cigars in the humidor, the chart
// inside its lid and the flat pages are one cigar drawn four ways. What is
// said here is only what the cigar ARTIFACT adds to the form: where its
// bands lie, how far it has burned, its ash, its ember.
//
// The cigar is LIT and part smoked (the cigar of this smoke): what is left
// of the leaf, then the ash, which holds the shape of the leaf it was until
// it falls. Or it is WHOLE (`lit` false): a cigar lying in a box, its foot
// cut flat, nothing burned.
//
// THE LOOK RULES OF 2026-12-05 live here as shapes:
//   · the ash end is FLAT: blunt, the cigar's width all the way, ending in a
//     flat, slightly dished face (`ashProfile`);
//   · two bands, the Hypercomb band and the narrow Revolución band just below
//     it, at a fixed distance from the head whatever the vitola
//     (`CigarMeasure.band`, `.second`), as wide as the band part paints them
//     (decor/kit/parts/band, `HOUSE_BAND_WIDTH`).
//
// The cigar lies along its own X axis, the head at -X and the foot at +X,
// centred on its node.

import type { LatheArrays, LatheDisplace, LatheRing } from '../../kit/lathe.js'
import { ringNoise, seeded } from '../../kit/lathe.js'
import { HOUSE_BAND_WIDTH } from '../../kit/parts/band/band.js'
import {
  CIGAR_DEFAULT_VITOLA, CIGAR_VITOLA_SIZES, cigarHeadLength, cigarLength, cigarOutline, cigarRadius, cigarRadiusAt,
  type CigarVitola,
} from '../../../cigar/cigar-form.js'

// What a vitola and a shade are, from the one form: said here again so what
// reads the cigar's measure reads them where it always has.
export {
  CIGAR_DEFAULT_SHADE, CIGAR_DEFAULT_VITOLA, CIGAR_SHADES, CIGAR_TIP, CIGAR_VITOLAS, CIGAR_VITOLA_SIZES,
  isCigarShade, isCigarVitola, pointedEase, pointedHead,
  type CigarShade, type CigarVitola, type CigarVitolaSize,
} from '../../../cigar/cigar-form.js'

/** How much of the cigar has burned to ash, and the most and least ash it
 *  carries: a long cigar's ash is long, and no ash holds past three
 *  centimetres or so before it falls. */
const SMOKED = 0.2
const ASH_LEAST = 2.2
const ASH_MOST = 3.2
/** What is lost to the air as it burns, beyond what the ash keeps. */
const BURNED_AWAY = 0.02

/** The main band starts this far from the head (past the taper of a pointed
 *  one). Its width and the second band's are the band part's (D-7): the
 *  label's artwork as ruled, not the journal's to change. */
const BAND_FROM_HEAD = 2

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
  /** Whether it is lit: part smoked, with its ash. Unlit, it is whole. */
  readonly lit: boolean
  /** The radius of the roll where it is widest: half its ring gauge. */
  readonly radius: number
  /** Where the head is, where the leaf ends (the burn line, or the cut
   *  foot), where the cigar ends (the ash's end, or the foot). */
  readonly head: number
  readonly burn: number
  readonly end: number
  /** How long the ash is: nothing for a whole cigar. */
  readonly ash: number
  /** How long the head's cap (round) or taper (pointed) runs: the form's. */
  readonly cap: number
  readonly pointed: boolean
  readonly belly: number
  /** The two bands, from and to along X. */
  readonly band: { readonly from: number; readonly to: number }
  readonly second: { readonly from: number; readonly to: number }
  /** How many turns the wrapper's lap makes head to foot. */
  readonly lapTurns: number
}

/** The measure of a vitola: lit and part smoked, or whole. */
export function cigarMeasure(vitola: CigarVitola, lit = true): CigarMeasure {
  const size = CIGAR_VITOLA_SIZES[vitola] ?? CIGAR_VITOLA_SIZES[CIGAR_DEFAULT_VITOLA]
  const shown: CigarVitola = CIGAR_VITOLA_SIZES[vitola] ? vitola : CIGAR_DEFAULT_VITOLA
  const length = cigarLength(shown)
  const radius = cigarRadius(shown)
  const ash = lit ? Math.max(ASH_LEAST, Math.min(ASH_MOST, length * SMOKED)) : 0
  const leaf = lit ? length * (1 - SMOKED - BURNED_AWAY) : length
  const head = -(leaf + ash) / 2
  const burn = head + leaf
  const cap = cigarHeadLength(shown)
  const bandFrom = head + Math.max(BAND_FROM_HEAD, cap + 0.6)
  const bandTo = bandFrom + HOUSE_BAND_WIDTH.hive
  const secondFrom = bandTo + HOUSE_BAND_WIDTH.gap
  return {
    vitola: shown,
    lit,
    radius,
    head,
    burn,
    end: burn + ash,
    ash,
    cap,
    pointed: size.taper > 0,
    belly: size.belly,
    band: { from: bandFrom, to: bandTo },
    second: { from: secondFrom, to: secondFrom + HOUSE_BAND_WIDTH.second },
    lapTurns: leaf / LAP_CM_PER_TURN,
  }
}

/** How much room the cigar takes across, over its own gauge: above and
 *  below for the ember's glow (`y`), in front and behind (`z`). The same
 *  lit or whole, so a seat gives a cigar one room either way. */
export const CIGAR_ROOM_ACROSS = Object.freeze({ y: 2.4, z: 1.2 })
/** How much room a lit cigar takes past its length: its ash's glow. */
export const CIGAR_ROOM_LIT = 1

/** The room the cigar takes, centred on its node. Along it: its length,
 *  and a little over when lit (`CIGAR_ROOM_LIT`); whole, exactly the
 *  form's length (cigar-form.ts `cigarLength`), so a holder that gives it
 *  a room that long holds it at true scale. Across: its gauge and the same
 *  room for the glow lit or whole (`CIGAR_ROOM_ACROSS`), so a rest given
 *  a robusto's room holds a robusto at true scale whether it is lit. */
export function cigarExtent(measure: CigarMeasure): { readonly x: number; readonly y: number; readonly z: number } {
  const across = measure.radius * 2
  return {
    x: measure.end - measure.head + (measure.lit ? CIGAR_ROOM_LIT : 0),
    y: across + CIGAR_ROOM_ACROSS.y,
    z: across + CIGAR_ROOM_ACROSS.z,
  }
}

/** The roll's radius at `x` along the body: the form's outline there (a
 *  perfecto drawn in toward both ends, a pointed head tapering), measured
 *  from the very end of the head. Past the leaf it is the leaf's last. */
export function radiusAt(measure: CigarMeasure, x: number): number {
  const along = Math.max(0, Math.min(measure.burn - measure.head, x - measure.head))
  return cigarRadiusAt(measure.vitola, along)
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

/** The body: the form's outline, head first, laid along X from the head.
 *  Lit, it stops open at the burn line (the ash goes on from there); whole,
 *  it runs to its foot and is closed flat there, as a cut foot is. */
export function bodyProfile(measure: CigarMeasure, rings: number = CIGAR_SEGMENTS.high.rings): LatheRing[] {
  const outline = cigarOutline(measure.vitola, {
    steps: 12, rings,
    ...(measure.lit ? { until: measure.burn - measure.head } : {}),
  })
  return outline.map(ring => ({ x: measure.head + ring.x, r: ring.r }))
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

/** How far proud of the roll's own end a whole cigar's foot face lies, in
 *  centimetres: a hair, so it is drawn over it and never through it. */
export const CIGAR_FOOT_PROUD = 0.004

/**
 * THE FACE OF A CUT FOOT: a whole cigar's foot as its own disc, a hair
 * proud of the roll's end (`CIGAR_FOOT_PROUD`) and facing out along +x,
 * its rim the roll's own rim point for point (`rim` displaced as the leaf
 * is, with the same `segments` round), so nothing of the roll shows past
 * it. Its picture is laid flat across it, the foot's disc in the middle of
 * the picture, its rim on the picture's edge (cigar-paint.ts
 * `paintFootFace`). Wound counter-clockwise seen from the foot.
 */
export function footArrays(measure: CigarMeasure, rim: number, segments: number, displace?: LatheDisplace): LatheArrays {
  const around = Math.max(3, Math.floor(segments))
  const x = measure.end + CIGAR_FOOT_PROUD
  const count = around + 1
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), uvs = new Float32Array(count * 2)
  const indices = new Uint32Array(around * 3)
  positions.set([x, 0, 0], 0)
  uvs.set([0.5, 0.5], 0)
  for (let j = 0; j < count; j++) normals.set([1, 0, 0], j * 3)
  for (let j = 0; j < around; j++) {
    const angle = (j / around) * Math.PI * 2
    const r = Math.max(0, displace ? displace(measure.end, angle, rim) : rim)
    positions.set([x, r * Math.cos(angle), r * Math.sin(angle)], (j + 1) * 3)
    const k = rim > 0 ? r / rim : 0
    uvs.set([0.5 + 0.5 * k * Math.cos(angle), 0.5 - 0.5 * k * Math.sin(angle)], (j + 1) * 2)
    indices.set([0, 1 + j, 1 + ((j + 1) % around)], j * 3)
  }
  return { positions, normals, uvs, indices }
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
