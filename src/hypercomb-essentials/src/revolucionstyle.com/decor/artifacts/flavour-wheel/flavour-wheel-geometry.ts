// revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel-geometry.ts
//
// THE WHEEL AS NUMBERS: where every flavour of the wheel's own list lies on
// the disc, which one stands at the notch for a turn, and which one a point
// of the page falls on. No library, no page: the lifted face
// (flavour-wheel-face.ts) and the disc in the room (flavour-wheel-decor.ts)
// both stand on what this answers, so the two always agree.
//
// THE WHEEL'S LIST IS THE WHEEL'S (wheel/flavor-data.ts `FLAVOR_CATEGORIES`):
// its families, its flavours and their order. Nothing here keeps a list of
// its own; every flavour takes an equal share of the turn, in the list's
// order, clockwise from twelve, and each family spans its flavours.
//
// ANGLES are degrees clockwise from twelve o'clock, as a clock is read. The
// NOTCH is at three (`NOTCH_AT`): the flavour under it is the one the wheel
// is turned to, and its family is the one the list beside it shows. The
// TURN is how far the disc is turned on its rivet, clockwise.
//
// A POINT OF THE PAGE is read against the disc's own box on the page
// (`sliceAt`). The old wheel subtracted the canvas's corner from a point
// that was already the canvas's own (MS1, W1-MS1.1), so a press landed only
// when the wheel stood at the page's corner. Here a point is always a page
// point (a pointer event's `clientX`/`clientY`) and the box is always the
// disc's `getBoundingClientRect()`: the one subtraction there is to make.

import { FLAVOR_CATEGORIES } from '../../../wheel/flavor-data.js'

/** The face's own units: its picture is this many across, each way. */
export const VIEW = 800
/** The middle of the face, each way. */
export const MIDDLE = VIEW / 2

/** Where each ring of the disc ends, from the middle out, in face units. */
export interface WheelRadii {
  /** The brass rivet the disc turns on; pressed, it sets the wheel down. */
  readonly hub: number
  /** The families' ring: from the hub to here. */
  readonly family: number
  /** The flavours' ring: from the families' to here. */
  readonly flavour: number
  /** The band the families' names run round: from the flavours' to here. */
  readonly rim: number
  /** The paper's edge. */
  readonly paper: number
}

/** The rings as the disc is printed, and as it is lifted wherever it is
 *  shown large enough to write flavours' names on it. */
export const RADII: WheelRadii = Object.freeze({ hub: 78, family: 162, flavour: 326, rim: 372, paper: 390 })

/** The rings of a disc shown small (a phone): no flavour's name can be
 *  written on it at that size, so the flavours' ring gives the families'
 *  band the depth to carry every family's name, in two lines where one is
 *  too long for its share of the rim. */
export const NARROW_RADII: WheelRadii = Object.freeze({ hub: 78, family: 160, flavour: 290, rim: 382, paper: 390 })

/** Where the notch is: three o'clock. */
export const NOTCH_AT = 90

/** How far a slice stands out from the disc, in face units: chosen, and at
 *  the notch (the notch's lift wins where both are worn). */
export const LIFT = Object.freeze({ chosen: 6, notch: 16 })

/** One flavour of the wheel's list, where it lies on the disc unturned. */
export interface WheelSlice {
  /** Its place in the wheel's list. */
  readonly index: number
  /** The flavour's id (what the wheel's service keeps). */
  readonly id: string
  /** Its family's id, and the family's place among the families. */
  readonly family: string
  readonly familyIndex: number
  /** Its middle, unturned, in degrees clockwise from twelve. */
  readonly middle: number
}

/** One family: the run of slices it spans. */
export interface WheelFamily {
  readonly index: number
  readonly id: string
  /** Its first slice, and how many it has. */
  readonly first: number
  readonly count: number
  /** Where it starts and ends, unturned. */
  readonly start: number
  readonly end: number
}

const slicesOf = (): { slices: WheelSlice[]; families: WheelFamily[] } => {
  const slices: WheelSlice[] = []
  const families: WheelFamily[] = []
  const total = FLAVOR_CATEGORIES.reduce((sum, family) => sum + family.flavors.length, 0)
  const step = 360 / Math.max(1, total)
  FLAVOR_CATEGORIES.forEach((family, familyIndex) => {
    const first = slices.length
    for (const flavour of family.flavors) {
      const index = slices.length
      slices.push(Object.freeze({ index, id: flavour.id, family: family.id, familyIndex, middle: (index + 0.5) * step }))
    }
    families.push(Object.freeze({
      index: familyIndex, id: family.id, first, count: family.flavors.length,
      start: first * step, end: (first + family.flavors.length) * step,
    }))
  })
  return { slices, families }
}

const made = slicesOf()

/** Every flavour, in the wheel's order. */
export const SLICES: readonly WheelSlice[] = Object.freeze(made.slices)
/** Every family, in the wheel's order. */
export const FAMILIES: readonly WheelFamily[] = Object.freeze(made.families)
/** How much of the turn one flavour takes, in degrees. */
export const STEP = 360 / Math.max(1, SLICES.length)

/** `value` brought into [0, `whole`). */
export const around = (value: number, whole = 360): number => ((value % whole) + whole) % whole

/** The slice a turn brings under the notch. */
export function notchAt(turn: number): number {
  if (!SLICES.length) return -1
  return Math.min(SLICES.length - 1, Math.floor(around(NOTCH_AT - (Number.isFinite(turn) ? turn : 0)) / STEP))
}

/** The turn that brings a slice's middle under the notch, in [0, 360). */
export function turnFor(index: number): number {
  const at = around(Math.round(Number.isFinite(index) ? index : 0), Math.max(1, SLICES.length))
  return around(NOTCH_AT - (at + 0.5) * STEP)
}

/** The turn that brings the slice `by` places on from the one at the notch
 *  under the notch: +1 is the next flavour of the list, -1 the one before. */
export const stepNotch = (turn: number, by: number): number => turnFor(notchAt(turn) + Math.round(by))

/** The turn that brings a family's middle flavour under the notch. */
export function familyTurn(familyIndex: number): number {
  const family = FAMILIES[around(Math.round(familyIndex), Math.max(1, FAMILIES.length))]
  return family ? turnFor(family.first + Math.floor((family.count - 1) / 2)) : 0
}

/** The turn nearest `from` that shows the same as `to`: a spin goes the
 *  short way round. */
export function nearestTurn(from: number, to: number): number {
  const by = around(to - from + 180) - 180
  return from + by
}

/** The angle of a point of the face, in degrees clockwise from twelve. */
export function angleOf(x: number, y: number): number {
  return around((Math.atan2(x - MIDDLE, MIDDLE - y) * 180) / Math.PI)
}

/** A point of the face at a radius and an angle. */
export function polar(radius: number, angle: number): { x: number; y: number } {
  const a = (angle * Math.PI) / 180
  return { x: MIDDLE + radius * Math.sin(a), y: MIDDLE - radius * Math.cos(a) }
}

/** What lies under a point of the face. */
export type WheelHit =
  | { readonly ring: 'hub' }
  | { readonly ring: 'family'; readonly family: number }
  | { readonly ring: 'flavour'; readonly index: number }
  | { readonly ring: 'rim'; readonly family: number }

/** What lies under a point of the face (face units), the disc turned so. */
export function hitAt(x: number, y: number, turn: number, radii: WheelRadii = RADII): WheelHit | null {
  if (![x, y].every(Number.isFinite)) return null
  const reach = Math.hypot(x - MIDDLE, y - MIDDLE)
  if (reach <= radii.hub) return { ring: 'hub' }
  if (reach > radii.paper) return null
  const index = Math.min(SLICES.length - 1, Math.floor(around(angleOf(x, y) - (Number.isFinite(turn) ? turn : 0)) / STEP))
  const slice = SLICES[index]
  if (!slice) return null
  if (reach <= radii.family) return { ring: 'family', family: slice.familyIndex }
  if (reach <= radii.flavour) return { ring: 'flavour', index }
  return { ring: 'rim', family: slice.familyIndex }
}

/** One slice standing out from the disc: which, and how far. */
export interface LiftedSlice {
  readonly index: number
  readonly lift: number
}

/**
 * What lies under a point of the face where some slices stand out from the
 * disc (the one at the notch, the chosen ones). A lifted slice is drawn over
 * its neighbours and over the families' band, moved outward along its own
 * middle: a point on what is drawn there is that slice, even where the rings
 * left unlifted would call it the band. `lifted` is in drawing order, the
 * topmost first.
 */
export function liftedHitAt(x: number, y: number, turn: number, lifted: readonly LiftedSlice[], radii: WheelRadii = RADII): WheelHit | null {
  if (![x, y].every(Number.isFinite)) return null
  for (const { index, lift } of lifted) {
    const slice = SLICES[index]
    if (!slice || !(lift > 0)) continue
    const by = polar(lift, slice.middle + (Number.isFinite(turn) ? turn : 0))
    const hit = hitAt(x - (by.x - MIDDLE), y - (by.y - MIDDLE), turn, radii)
    if (hit?.ring === 'flavour' && hit.index === index) return hit
  }
  return hitAt(x, y, turn, radii)
}

/** The disc's box on the page, as `getBoundingClientRect()` answers it. */
export interface PageBox {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** A page point (a pointer's `clientX`, `clientY`) as a point of the face. */
export function facePoint(clientX: number, clientY: number, box: PageBox): { x: number; y: number } | null {
  if (!(box.width > 0 && box.height > 0)) return null
  return { x: ((clientX - box.left) * VIEW) / box.width, y: ((clientY - box.top) * VIEW) / box.height }
}

/** What lies under a page point, read against the disc's box on the page,
 *  wherever on the page the disc stands. */
export function sliceAt(clientX: number, clientY: number, box: PageBox, turn: number, radii: WheelRadii = RADII): WheelHit | null {
  const at = facePoint(clientX, clientY, box)
  return at ? hitAt(at.x, at.y, turn, radii) : null
}

/** The outline of a ring's share between two angles, as SVG path data. */
export function wedge(inner: number, outer: number, from: number, to: number): string {
  const r = (value: number): string => String(Math.round(value * 100) / 100)
  const a = polar(outer, from), b = polar(outer, to), c = polar(inner, to), d = polar(inner, from)
  const large = to - from > 180 ? 1 : 0
  if (inner <= 0) return `M${r(MIDDLE)} ${r(MIDDLE)}L${r(a.x)} ${r(a.y)}A${r(outer)} ${r(outer)} 0 ${large} 1 ${r(b.x)} ${r(b.y)}Z`
  return `M${r(a.x)} ${r(a.y)}A${r(outer)} ${r(outer)} 0 ${large} 1 ${r(b.x)} ${r(b.y)}L${r(c.x)} ${r(c.y)}A${r(inner)} ${r(inner)} 0 ${large} 0 ${r(d.x)} ${r(d.y)}Z`
}

/** An arc at a radius between two angles, clockwise, for words to run on. */
export function arc(radius: number, from: number, to: number): string {
  const r = (value: number): string => String(Math.round(value * 100) / 100)
  const a = polar(radius, from), b = polar(radius, to)
  return `M${r(a.x)} ${r(a.y)}A${r(radius)} ${r(radius)} 0 ${to - from > 180 ? 1 : 0} 1 ${r(b.x)} ${r(b.y)}`
}

/** About how wide a line of words is, in ems: a wide letter (one of the
 *  scripts written in squares) an em, any other a little over half. */
export function emsOf(words: string): number {
  let ems = 0
  for (const letter of words) ems += (letter.codePointAt(0) ?? 0) >= 0x2e80 ? 1 : 0.56
  return ems
}

// ── words on the disc ─────────────────────────────────────────────────

/** How far in from the flavours' ring a name's outer end is written: clear
 *  of the foil cap a chosen flavour wears at its outer edge, and its casing. */
export const NAME_IN = 15
/** The foil cap: from this far in from the flavours' ring to its edge. */
export const CAP_IN = 11

/**
 * How large a flavour's name is written along its slice, in face units: as
 * large as fits across the slice where the name's inner end lies (it is
 * written from near the ring's outer edge inward) and along the ring's
 * depth. `across` is how much of the slice's width at that end the letters
 * take: 0.9 for every name, the whole of it (1) for the name at the notch,
 * which stands out over its neighbours and is written larger and bolder.
 */
export function nameSize(words: string, radii: WheelRadii = RADII, across = 0.9, most = 22): number {
  const ems = Math.max(1, emsOf(words))
  const outer = radii.flavour - NAME_IN
  const chord = ((STEP * Math.PI) / 180) * across
  const depth = outer - radii.family - 8
  return Math.max(0, Math.min(most, depth / ems, (chord * outer) / (1 + chord * ems)))
}

/** The size the name at the notch is written at: about 1.15 times the
 *  others', as large as its whole slice allows. */
export const notchNameSize = (words: string, radii: WheelRadii = RADII): number =>
  nameSize(words, radii, 1, nameSize(words, radii) * 1.15)

/** A line of letters about the path it runs on (`dominant-baseline:
 *  central`), in ems: how far its ascenders reach on one side and its
 *  descenders on the other, and how far apart two lines stand. */
const ASCENT = 0.39
const DESCENT = 0.56
const LINE = 1.15
/** The largest a family's name is written round the rim, where the least
 *  the page allows is smaller: small enough that a letter's whole cell (its
 *  em box, wider than its ink) stays clear of the index. */
export const RIM_MOST = 20
/** How far out past the band the index's tip stands, in face units. */
export const INDEX_OUT = 3

/** A family's name round the rim: its lines, their size, and the radius each
 *  line runs at, on the path that runs clockwise (the disc's upper half,
 *  letters' tops outward) and on the one that runs back (the lower half,
 *  tops inward), so a name always reads the right way up. */
export interface RimLayout {
  readonly lines: readonly string[]
  readonly size: number
  readonly clockwise: readonly number[]
  readonly back: readonly number[]
}

/** The words a name written without spaces (Japanese, Chinese) is joined
 *  by, after which its line may break: "and", "with", a middle dot. */
const JOINERS = new Set(['と', '与', '和', '及', '＆', '&', '・'])
const isWide = (letter: string): boolean => (letter.codePointAt(0) ?? 0) >= 0x2e80

/** A line of words split in two where it breaks nearest its middle: at a
 *  space; in a script written without spaces, after the word that joins its
 *  two halves, else between any two of its letters. Null where it is one
 *  word of a script that breaks only at spaces, or too short to split. */
export function splitInTwo(words: string): readonly [string, string] | null {
  const trimmed = words.trim()
  const parts = trimmed.split(/\s+/)
  const cuts: [string, string][] = []
  if (parts.length >= 2) {
    for (let at = 1; at < parts.length; at++) cuts.push([parts.slice(0, at).join(' '), parts.slice(at).join(' ')])
  } else {
    const letters = [...trimmed]
    if (letters.length < 4 || !letters.every(isWide)) return null
    const joined = letters.flatMap((letter, at) => (JOINERS.has(letter) && at > 0 && at < letters.length - 1 ? [at + 1] : []))
    const at = joined.length ? joined : letters.slice(1).map((_, k) => k + 1)
    for (const cut of at) cuts.push([letters.slice(0, cut).join(''), letters.slice(cut).join('')])
  }
  let best: [string, string] | null = null
  let gap = Infinity
  for (const [one, two] of cuts) {
    const longer = Math.max(emsOf(one), emsOf(two))
    if (longer < gap) { gap = longer; best = [one, two] }
  }
  return best
}

/**
 * How a family's name is laid round its share of the band, so that it reads
 * at `least` face units or more: in one line where it fits, in two where one
 * is too long and the band is deep enough, else in one line as large as fits
 * (the face then leaves it off where that is under `least`). The letters keep
 * clear of the slice at the notch, which stands out over the band
 * (`LIFT.notch`), and of the paper's margin, where the brass index is.
 */
export function rimLayout(words: string, family: WheelFamily, radii: WheelRadii, least: number): RimLayout {
  const lo = radii.flavour + LIFT.notch + 4
  const hi = radii.rim - 3
  const depth = Math.max(0, hi - lo)
  const span = ((family.end - family.start - 2) * Math.PI) / 180
  const most = Math.max(RIM_MOST, least * 1.03)
  const box = ASCENT + DESCENT
  const centred = (from: number, to: number): number => (from + to) / 2
  const one = (size: number): RimLayout => ({
    lines: [words], size,
    clockwise: [centred(lo + DESCENT * size, hi - ASCENT * size)],
    back: [centred(lo + ASCENT * size, hi - DESCENT * size)],
  })
  const single = Math.max(0, Math.min(most, depth / box, (span * (lo + depth / 2)) / Math.max(1, emsOf(words))))
  if (single >= least) return one(single)
  const split = splitInTwo(words)
  if (split) {
    const longer = Math.max(emsOf(split[0]), emsOf(split[1]), 1)
    // The innermost a line may run is the shorter arc: sized against it.
    let size = Math.min(most, depth / (box + LINE))
    for (let pass = 0; pass < 3; pass++) size = Math.min(most, depth / (box + LINE), (span * (lo + ASCENT * size)) / longer)
    if (size >= least) {
      const outer = centred(lo + DESCENT * size + LINE * size, hi - ASCENT * size)
      const inner = centred(lo + ASCENT * size, hi - DESCENT * size - LINE * size)
      return {
        lines: split, size,
        // Clockwise, tops outward: the first line is the outer one.
        clockwise: [outer, outer - LINE * size],
        // Back, tops inward: the first line is the inner one, read first.
        back: [inner, inner + LINE * size],
      }
    }
  }
  return one(single)
}
