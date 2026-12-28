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
// WHAT THE ENTRY TELLS (D-54, cigar-told.ts) is shape here too: how far it
// has burned down (`cigarMeasure`'s `burnt`), how its head was cut
// (`pressCut`, `cutArrays`). The line it burns along, and what follows it, is
// cigar-burn.ts's: here only the ash goes on back under the leaf
// (`coreProfile`), as far as a line may run, so leaf burnt away shows ash and
// never a hole. No line moves the ash, so its end is flat whatever burned.
//
// The cigar lies along its own X axis, the head at -X and the foot at +X,
// centred on its node.

import type { LatheArrays, LatheDisplace, LatheRing } from '../../kit/lathe.js'
import { lathe, ringNoise, seeded } from '../../kit/lathe.js'
import { CIGAR_BANDS_OFF, CIGAR_NUB, CIGAR_SMOKES, type CigarCut } from './cigar-told.js'
import { BURN_PROUD } from './cigar-burn.js'
import { BAND_PAPER, HOUSE_BAND_WIDTH } from '../../kit/parts/band/band.js'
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

/** The least leaf left between the bands and the burn line however long it
 *  burned, and the most of the whole cigar a long smoke takes off. */
const LEAF_LEFT = 1.8
const BURNED_MOST = 0.28

/** Freshly lit (the light of its smoke, `smoked` 0): how much of its length
 *  the flame took, and the first ash it wears; and how much ash each
 *  centimetre burned leaves, until it is as long as ash holds. */
const FRESH = Object.freeze({ gone: 0.15, ash: 0.3, kept: 0.9 })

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
  /** Where its burn line stood when it was lit, and where it stands at the
   *  last of its smoke, along X: the head is where it is all the way, so a
   *  place of the smoke between the two is a place between these. Whole, both
   *  are its foot. */
  readonly lights: number
  readonly ends: number
  /** How much of what can burn its whole smoke burns: what a place of the
   *  smoke is told as a share of (cigar-told.ts `smokedThrough`). */
  readonly smokes: number
  /** Seen at one place of its smoke: how far along X a band may still reach
   *  and be worn (`cigarWears`); one that reaches further has been slid off,
   *  as a smoker does when the burn nears it. Null for the whole smoke, which
   *  wears every band it has. */
  readonly off: number | null
  /** How near the head its burn line and its char may come: the foot's side
   *  of the last band it still wears, or with none left where its head begins
   *  to close. */
  readonly clear: number
}

/** Whether a band that reaches as far as `to` along X is still on the cigar. */
export const cigarWears = (measure: CigarMeasure, to: number): boolean => measure.off === null || to <= measure.off

/** The measure of a vitola: lit and part smoked, or whole. `burnt` is how
 *  much of what can burn a long smoke has taken (0 to 1): the leaf is that
 *  much shorter, its bands and `LEAF_LEFT` of it always there.
 *
 *  AT ONE PLACE OF ITS SMOKE (`smoked`, 0 to 1; null: the whole smoke, as it
 *  always was). 0 is freshly lit: all of its leaf but what the flame took,
 *  and a first ash. 1 is the last of it: ITS NUB, the last inch or so of
 *  leaf (cigar-told.json `smoked.nub`), whatever its minutes: along its
 *  timeline the whole smoke is the whole cigar. Between, the burn line goes
 *  evenly from the one to the other, and the ash grows with what has burned
 *  until it is as long as ash holds. A BAND THE LINE HAS COME NEAR IS OFF
 *  (`off`, `cigarWears`; `smoked.bandsOff`), so the line never meets one;
 *  where the entry says when its band came off (`unbanded`, counted as
 *  `smoked` is), every band is on until then and off from there.
 *  THE HEAD STAYS WHERE THE WHOLE SMOKE'S IS, and the bands with it: only
 *  the foot moves, so nothing of the leaf slides as it burns. `smokes` is
 *  what a place is told as a share of, and is only said again. */
export function cigarMeasure(vitola: CigarVitola, lit = true, burnt = 0, smoked: number | null = null, smokes: number = CIGAR_SMOKES, unbanded: number | null = null): CigarMeasure {
  const size = CIGAR_VITOLA_SIZES[vitola] ?? CIGAR_VITOLA_SIZES[CIGAR_DEFAULT_VITOLA]
  const shown: CigarVitola = CIGAR_VITOLA_SIZES[vitola] ? vitola : CIGAR_DEFAULT_VITOLA
  const length = cigarLength(shown)
  const radius = cigarRadius(shown)
  const most = lit ? Math.max(ASH_LEAST, Math.min(ASH_MOST, length * SMOKED)) : 0
  const cap = cigarHeadLength(shown)
  const banded = Math.max(BAND_FROM_HEAD, cap + 0.6) + HOUSE_BAND_WIDTH.hive + HOUSE_BAND_WIDTH.gap + HOUSE_BAND_WIDTH.second
  const full = length * (1 - SMOKED - BURNED_AWAY)
  const unit = (n: number): number => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0))
  /** The leaf left with so much of what can burn burned. */
  const left = (part: number): number => full - unit(part) * Math.max(0, Math.min(length * BURNED_MOST, full - banded - LEAF_LEFT))
  const whole = lit ? left(burnt) : length
  // The light and the last of its smoke: its leaf at each.
  // The last of it is its nub: the last inch or so of leaf, and on a pointed head never into its taper.
  const fresh = lit ? Math.max(whole, length - FRESH.gone) : length
  const last = lit ? Math.min(whole, Math.max(CIGAR_NUB.least, cap + CIGAR_NUB.pastHead)) : length
  const at = lit && smoked !== null ? unit(smoked) : null
  const leaf = at === null ? whole : fresh + (last - fresh) * at
  // The ash is what burned, less what the air took, until it is as long as ash holds; at the last of it, as long as the whole smoke's.
  const grown = Math.max(1e-6, Math.min(fresh - last, (most - FRESH.ash) / FRESH.kept))
  const ash = at === null ? most : Math.min(most, FRESH.ash + (most - FRESH.ash) * Math.min(1, (fresh - leaf) / grown))
  const head = -(whole + most) / 2
  const burn = head + leaf
  const bandFrom = head + Math.max(BAND_FROM_HEAD, cap + 0.6)
  const bandTo = bandFrom + HOUSE_BAND_WIDTH.hive
  const secondFrom = bandTo + HOUSE_BAND_WIDTH.gap
  const secondTo = secondFrom + HOUSE_BAND_WIDTH.second
  // A smoker slides a band off as the burn nears it: seen at one place of its smoke, one the line has come near is gone.
  // Where the entry says when its band came off, every band is on until then (never nearer the line than a band can be) and off from there.
  const off = at === null ? null : unbanded === null ? burn - CIGAR_BANDS_OFF.near : at >= unbanded ? head : burn - CIGAR_BANDS_OFF.least
  const clear = off === null || secondTo <= off ? secondTo : bandTo <= off ? bandTo : Math.min(burn, head + cap)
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
    second: { from: secondFrom, to: secondTo },
    lapTurns: leaf / LAP_CM_PER_TURN,
    lights: head + fresh,
    ends: head + last,
    smokes: unit(smokes),
    off,
    clear,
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
 *  Lit, it stops open at the burn line (the ash goes on from there), or
 *  `past` it, where leaf may stand proud of the line; whole, it runs to its
 *  foot and is closed flat there, as a cut foot is. */
export function bodyProfile(measure: CigarMeasure, rings: number = CIGAR_SEGMENTS.high.rings, past = 0): LatheRing[] {
  const outline = cigarOutline(measure.vitola, {
    steps: 12, rings,
    ...(measure.lit ? { until: measure.burn - measure.head + past } : {}),
  })
  return outline.map(ring => ({ x: measure.head + ring.x, r: ring.r }))
}

// ── how it was cut ────────────────────────────────────────────────────

/** Each cut: how wide it opens (a radius, in the roll's own), how deep it
 *  goes, in the same. A straight cut leans a little to the side it is seen
 *  from, as a hand's does; a hole is made on that shoulder of the cap. */
const CUTS: Readonly<Record<CigarCut, { readonly open: number; readonly deep: number }>> = Object.freeze({
  'straight': { open: 0.8, deep: 0 },
  'v-cut': { open: 0.72, deep: 0.85 },
  'punch': { open: 0.36, deep: 0.4 },
  'pierce': { open: 0.15, deep: 0.45 },
})
const CUT_LEAN = 0.42
/** Where on the cap a hole is made: this wide, at this angle round. */
const HOLE_AT = { r: 0.68, angle: Math.PI * 0.44 }
/** A hole's dark lip, over the leaf round it, as a part of the radius: wide
 *  enough to cover the leaf's own steps where it is pressed in. */
const HOLE_LIP = 0.12
/** How far proud of the leaf a cut's own shape lies. */
const CUT_PROUD = 0.012

/** Where along the head the roll is first `open` of its radius wide. */
function openingAt(measure: CigarMeasure, open: number): number {
  let near = measure.head, far = measure.head + measure.cap
  for (let i = 0; i < 24; i++) {
    const x = (near + far) / 2
    if (radiusAt(measure, x) < measure.radius * open) near = x
    else far = x
  }
  return far
}

/** The body in finer rings over its head, so a cut has something to press. */
export function cutProfile(measure: CigarMeasure, profile: readonly LatheRing[]): LatheRing[] {
  const fine: LatheRing[] = [profile[0]!]
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1]!, b = profile[i]!
    const parts = a.x < measure.head + measure.cap ? 4 : 1
    for (let k = 1; k < parts; k++) {
      const x = a.x + (b.x - a.x) * (k / parts)
      fine.push({ x, r: radiusAt(measure, x) })
    }
    fine.push(b)
  }
  return fine
}

type Point = readonly [number, number, number]

/** A hole's middle on the cap, the way out of it, and the two ways across. */
function holeAt(measure: CigarMeasure): { at: Point; out: Point; round: Point; along: Point } {
  const x = openingAt(measure, HOLE_AT.r), r = radiusAt(measure, x)
  const slope = (radiusAt(measure, x + 0.02) - radiusAt(measure, x - 0.02)) / 0.04
  const long = Math.hypot(1, slope), c = Math.cos(HOLE_AT.angle), s = Math.sin(HOLE_AT.angle)
  return {
    at: [x, r * c, r * s],
    out: [-slope / long, c / long, s / long],
    round: [0, -s, c],
    along: [1 / long, (slope * c) / long, (slope * s) / long],
  }
}

/** The floor of a flat or a V cut, under a point of the head: its x there. */
function floorAt(measure: CigarMeasure, cut: CigarCut, y: number, z: number): number {
  const { open, deep } = CUTS[cut]
  if (cut === 'straight') return openingAt(measure, open) + CUT_LEAN * z
  return measure.head + 0.04 + deep * measure.radius * (1 - Math.abs(y) / (open * measure.radius))
}

/** Press a cut into a turned head: whatever of it stood in the cut is laid
 *  on the cut's floor, where `cutArrays` covers it. */
export function pressCut(measure: CigarMeasure, cut: CigarCut, arrays: LatheArrays): LatheArrays {
  const { positions: p } = arrays
  const past = measure.head + measure.cap + 0.4
  const { open, deep } = CUTS[cut]
  const hole = cut === 'punch' || cut === 'pierce' ? holeAt(measure) : null
  const wide = (open + (hole ? HOLE_LIP / 2 : 0)) * measure.radius
  const flat = cut === 'straight' ? openingAt(measure, open) : 0
  for (let i = 0; i < p.length; i += 3) {
    if (p[i]! > past) continue
    if (!hole) {
      p[i] = Math.max(p[i]!, cut === 'straight' ? flat + CUT_LEAN * p[i + 2]! : floorAt(measure, cut, p[i + 1]!, 0))
      continue
    }
    const { at, out } = hole
    const dx = p[i]! - at[0], dy = p[i + 1]! - at[1], dz = p[i + 2]! - at[2]
    const up = dx * out[0] + dy * out[1] + dz * out[2]
    if (Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - up * up)) > wide || up < -wide * 2) continue
    const down = -deep * measure.radius - 0.03 - up
    for (let k = 0; k < 3; k++) p[i + k]! += down * out[k]!
  }
  return arrays
}

/**
 * WHAT A CUT OPENS: the filler, on a shape of its own just proud of the leaf.
 * Straight, a flat face; punched or pierced, a round hole, its floor and its
 * dark lip; a V, the wedge's two sides. Its picture is laid flat across it as
 * a cut foot's is (cigar-paint.ts `paintFootFace`).
 */
export function cutArrays(measure: CigarMeasure, cut: CigarCut, segments: number): LatheArrays {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = []
  const point = (x: number, y: number, z: number, n: Point, u: number, v: number): void => {
    positions.push(x, y, z); normals.push(...n); uvs.push(0.5 + 0.5 * u, 0.5 - 0.5 * v)
  }
  const R = measure.radius
  const { open, deep } = CUTS[cut]

  if (cut === 'straight') {
    const long = Math.hypot(1, CUT_LEAN), n: Point = [-1 / long, 0, CUT_LEAN / long]
    point(floorAt(measure, cut, 0, 0) - CUT_PROUD, 0, 0, n, 0, 0)
    for (let j = 0; j <= segments; j++) {
      const angle = (j / segments) * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle)
      let r = R * open
      for (let i = 0; i < 24; i++) r = radiusAt(measure, floorAt(measure, cut, 0, r * s))
      r *= 1.012
      point(floorAt(measure, cut, 0, r * s) - CUT_PROUD, r * c, r * s, n, c, s)
      if (j) indices.push(0, j + 1, j)
    }
  } else if (cut === 'v-cut') {
    // Rows of its floor from the middle to each lip, each as deep across as
    // the head is round there. The lip is where the floor meets the outline.
    const rows = 17, lean = Math.atan2(deep, open)
    let wide = 0, past = open * R
    for (let i = 0; i < 24; i++) {
      const y = (wide + past) / 2
      if (radiusAt(measure, floorAt(measure, cut, y, 0) - CUT_PROUD) > y) wide = y
      else past = y
    }
    for (const side of [-1, 1]) {
      const from = positions.length / 3
      for (let i = 0; i < rows; i++) {
        const y = side * wide * (i / (rows - 1))
        const x = floorAt(measure, cut, y, 0) - CUT_PROUD
        const r = radiusAt(measure, x) * 1.004
        const z = Math.sqrt(Math.max(0, r * r - y * y))
        for (const end of [-z, z]) point(x, y, end, [-Math.cos(lean), -side * Math.sin(lean), 0], y / R, end / R)
        if (!i) continue
        const a = from + (i - 1) * 2
        // Counter-clockwise seen from the head.
        if (side > 0) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
        else indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      }
    }
  } else {
    const { at, out, round, along } = holeAt(measure)
    const wide = open * R, floor = -deep * R
    /** Where the cap's surface is, straight out over a point of the hole. */
    const skin = (a: number, b: number): number => {
      let low = -wide * 1.5, high = wide * 1.5
      for (let i = 0; i < 20; i++) {
        const h = (low + high) / 2
        const q = [0, 1, 2].map(k => at[k]! + round[k]! * a + along[k]! * b + out[k]! * h)
        if (Math.hypot(q[1]!, q[2]!) < (q[0]! < measure.head ? 0 : radiusAt(measure, q[0]!))) low = h
        else high = h
      }
      return low
    }
    // Rings: the floor's middle and rim, the wall's foot and top, the lip.
    const rings = [
      { r: 0, h: () => floor, uv: 0, in: false }, { r: wide, h: () => floor, uv: 0.8, in: false },
      { r: wide, h: () => floor, uv: 0.86, in: true }, { r: wide, h: skin, uv: 0.89, in: true },
      { r: wide, h: skin, uv: 0.89, in: false }, { r: wide + HOLE_LIP * R, h: skin, uv: 0.91, in: false },
    ]
    for (const ring of rings) {
      for (let j = 0; j <= segments; j++) {
        const angle = (j / segments) * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle)
        const a = ring.r * c, b = ring.r * s, h = ring.h(a, b) + (ring.uv > 0.88 ? CUT_PROUD : 0)
        const [x, y, z] = [0, 1, 2].map(k => at[k]! + round[k]! * a + along[k]! * b + out[k]! * h) as [number, number, number]
        const n = [0, 1, 2].map(k => (ring.in ? -round[k]! * c - along[k]! * s : out[k]!)) as unknown as Point
        point(x, y, z, n, ring.uv * c, ring.uv * s)
      }
    }
    for (const ring of [0, 2, 4]) {
      for (let j = 0; j < segments; j++) {
        const a = ring * (segments + 1) + j, b = a + segments + 1
        indices.push(a, b, b + 1, a, b + 1, a + 1)
      }
    }
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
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


/** A lap drawn somewhere else than this file winds it: how far round the
 *  roll (in turns) its edge is at `v` of the leaf's drawn length from the
 *  head, and which way it winds toward the foot. The leaf's own, where it is
 *  worn from its maps (cigar-leaf.ts `lapOf`). */
export interface LeafLap {
  at(v: number): number
  readonly way: 1 | -1
}

/** The body's surface: the leaf's lap is a real step that winds round it,
 *  and the bunch underneath is never perfectly round. */
export function leafSurface(measure: CigarMeasure, vOf: (x: number) => number, drawn: LeafLap | null = null): (x: number, angle: number, r: number) => number {
  const lip = measure.head + measure.cap * 0.6
  return (x, angle, r) => {
    // How far past the lap line this point is, in turns: 0 right on the lip.
    // A leaf worn from its maps has its lap drawn in them: the step is that lap's.
    const turn = drawn
      ? drawn.way * (angle / (Math.PI * 2) - drawn.at(vOf(x)))
      : angle / (Math.PI * 2) - CIGAR_LAP_START - measure.lapTurns * vOf(x)
    const past = turn - Math.floor(turn)
    // Highest at the lip, sinking back to level over most of a turn. Faded
    // out on the head, which has its own rounds of leaf, and at the burn.
    const live = Math.min(1, Math.max(0, (x - lip) / 0.6)) * Math.min(1, Math.max(0, (measure.burn - x) / 0.25))
    const lap = measure.radius * LAP_STEP * (1 - past) ** 1.5 * live
    const bunch = 0.009 * ringNoise(x * 0.7, angle, 3) + 0.004 * ringNoise(x * 2.1, angle, 12)
    return r * (1 + bunch) + lap
  }
}

/** How far off the leaf a band stands, as a part of the roll's radius, over
 *  the lap's own step: as every holder's box is cut to (`thin`: with the
 *  roll, 1.045 of its radius in all), and as it stands in the room, where it
 *  has a real paper's thickness to show (the band part's `BAND_PAPER`). */
export const BAND_LIFT = Object.freeze({ thin: 0.024, raised: BAND_PAPER.lift })

/** A paper band from `from` to `to`: lifted off the leaf by its own
 *  thickness (stiff printed paper, glued end over end), its cut edge
 *  standing off the leaf and rounded over into its face, a soft shoulder
 *  the light catches. `raised`: as thick as it shows in the room. */
export function bandProfile(measure: CigarMeasure, from: number, to: number, raised = false): LatheRing[] {
  const lift = measure.radius * (LAP_STEP + (raised ? BAND_LIFT.raised : BAND_LIFT.thin))
  const shoulder = Math.min(measure.radius * BAND_PAPER.shoulder, (to - from) / 6)
  const at = (x: number): number => radiusAt(measure, x)
  // Up off the leaf, then over: most of the rise in the first of the shoulder.
  const edge = (x: number, into: 1 | -1): LatheRing[] => [
    { x, r: at(x) + measure.radius * 0.002 },
    { x: x + into * shoulder * 0.08, r: at(x) + lift * 0.62 },
    { x: x + into * shoulder * 0.38, r: at(x) + lift * 0.9 },
    { x: x + into * shoulder, r: at(x + into * shoulder) + lift },
  ]
  return [...edge(from, 1), { x: (from + to) / 2, r: at((from + to) / 2) + lift }, ...edge(to, -1).reverse()]
}

/** A band turned, wearing its picture FLAT: `v` runs by how far along the
 *  roll a point is, never by the outline's drawn length, so the print lies
 *  across the band's face unstretched and the cut edge shows the picture's
 *  own edge, its paper. */
export function bandArrays(measure: CigarMeasure, from: number, to: number, segments: number, raised = false): LatheArrays {
  const arrays = lathe(bandProfile(measure, from, to, raised), segments)
  const span = to - from || 1
  for (let i = 0; i < arrays.uvs.length / 2; i++) arrays.uvs[i * 2 + 1] = Math.max(0, Math.min(1, (arrays.positions[i * 3]! - from) / span))
  return arrays
}

/** How narrow the ash is beside its width further on, at `x` past a straight
 *  burn line (under nought: beneath the leaf). */
const ASH_UNDER = 0.955
const ashTuck = (x: number): number => ASH_UNDER + (1 - ASH_UNDER) * Math.max(0, Math.min(1, (x - BURN_PROUD) / 0.55))

/** The ash beneath the leaf, in the ash's own space: from `back` behind a
 *  straight burn line to it, the shape of the leaf that lies over it. What is
 *  seen where one side has burnt back. */
export function coreProfile(measure: CigarMeasure, back: number): LatheRing[] {
  const rings = Math.max(4, Math.ceil(back / 0.09))
  return Array.from({ length: rings + 1 }, (_, i) => {
    const x = -back * (1 - i / rings)
    return { x, r: radiusAt(measure, measure.burn + x) * 1.012 * ASH_UNDER }
  })
}

/** How far down the ash's picture its side runs; the rest is its end face. */
export const ASH_SIDE = 0.68

/** How far round and how long the ash is that a picture of it is painted for,
 *  in centimetres: the near steps of its own, so a cigar a little shorter
 *  or slimmer wears the same picture. */
export interface AshGrain { readonly round: number; readonly long: number }
export const ashGrain = (measure: CigarMeasure): AshGrain => {
  const near = (of: number, step: number): number => Math.max(step, Math.round(of / step) * step)
  return { round: near(radiusAt(measure, measure.burn) * Math.PI * 2, 1), long: near(measure.ash, 0.5) }
}

/**
 * THE ASH, in its own space: from the burn line (0) out to its end. The end
 * is FLAT (2026-12-05): ash keeps the cigar's width all the way and stops at
 * a flat, slightly dished face, the way it stood against the leaf that
 * burned. Never a point, never a dome. As far as leaf may stand proud of the
 * line it is a little narrower (`ashTuck`), so the leaf's broken edge always
 * lies over it and is seen to have a thickness.
 */
export function ashProfile(measure: CigarMeasure, rings = 30): LatheRing[] {
  const out: LatheRing[] = []
  const wide = radiusAt(measure, measure.burn) * 1.012
  const ash = measure.ash
  const step = Math.max(0.06, (ash - 0.05) / rings)
  for (let x = 0; x < ash - 0.05; x += step) out.push({ x, r: wide * ashTuck(x) })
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

/** The ash's surface: cut where it is ringed, lumpy, flaking. Where leaf may
 *  lie over it, it is only ever cut into, never lumped out through the leaf;
 *  beneath the leaf (`x` under nought) it goes on as it began. */
export function ashSurface(measure: CigarMeasure, grooves: readonly CigarAshGroove[]): (x: number, angle: number, r: number) => number {
  return (x, angle, r) => {
    const v = Math.abs(x) / measure.ash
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
    const free = Math.max(0, Math.min(1, (x - BURN_PROUD) / 0.4))
    const rough = lump + flake
    return r * (1 + crumble + (rough > 0 ? rough * free : rough * (0.45 + 0.55 * free)) - Math.min(0.06, cut) * (0.4 + 0.6 * free))
  }
}
