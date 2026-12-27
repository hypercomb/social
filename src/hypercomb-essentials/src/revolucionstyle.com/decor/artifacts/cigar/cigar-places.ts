// revolucionstyle.com/decor/artifacts/cigar/cigar-places.ts
//
// WHERE EACH THING TOLD SHOWS ON THE CIGAR (D-57), for a frame that brings it
// near one word at a time (`DecorInstance.places`): the leaf for its wrapper,
// the bands for who made it, the head for how it was cut, the burn line for
// how it burned and was lit, the smoke for its draw, its strength and its
// flavours, the ash for its minutes. Its shape and its moment are the whole
// of it, turned to be seen from end to end.
//
// Read from its measure and from how it burned, so a long canoe is taken in
// whole and a short ash is not lost in a wide frame. Pure numbers.

import type { DecorPlace } from '../../kit/decor.js'
import { BRAND_WORD, CIGAR_CHOSEN_WORDS } from './cigar-chosen.js'
import { radiusAt, type CigarMeasure } from './cigar-shapes.js'
import type { CigarTold } from './cigar-told.js'

/** The marks told together, as the pages speak of them. */
const MARKS_WORD = 'ratings'

interface Posture { readonly yaw: number; readonly pitch: number }

/** A place on the cigar. One that `fills` is nothing but its surface (the
 *  leaf): a frame may bring it nearer than the roll is thick, so the leaf
 *  is all that is seen and its veins are plain (seen in the app, 2026-12-25:
 *  held to the roll's whole thickness in a low box, the leaf was a brown bar
 *  aslant with nothing of it to look at). */
export interface CigarPlace extends DecorPlace { readonly fills?: boolean }

/** The places on a cigar this measure, burned as `told`, lying at `tilt` in a
 *  room `across` wide and resting as `rest`. `one`: it wears one band (a
 *  maker's), so its leaf begins where that band ends. */
export function cigarPlaces(measure: CigarMeasure, told: Pick<CigarTold, 'run' | 'step' | 'relit' | 'cut'>, tilt: number, across: number, rest: Posture, one = false): Readonly<Record<string, DecorPlace>> {
  const c = Math.cos(tilt), s = Math.sin(tilt)
  /** A point of the roll, `out` of its axis toward the reader and `up` over it. */
  const at = (x: number, up = 0, out = 0): DecorPlace['at'] => ({ x: c * x - s * up, y: s * x + c * up, z: out })
  const { burn, end, second, band, head, lit } = measure
  const r = radiusAt(measure, burn)
  const whole: DecorPlace = { at: at((head + end) / 2 * 0.12), turn: rest, across: across * 0.95 }
  const bands: DecorPlace = { at: at((band.from + second.to) / 2, 0, r * 0.8), turn: { yaw: -0.12, pitch: 0.1 }, across: (second.to - band.from) * 2 }
  // The leaf, face on and level, from just inside the bands: their edge at one side says what is looked at and how large.
  const wide = Math.max(3, Math.min(3.8, (burn - second.to) * 0.8))
  const bare = one ? band.to : second.to
  const leaf: CigarPlace = { at: at(Math.min((bare + burn) / 2, bare - 0.25 + wide / 2), 0, r * 0.8), turn: { yaw: 0, pitch: 0.1 }, across: wide, fills: true }
  // A straight cut shows where it is, a little; a cut is looked into.
  const cut: DecorPlace = { at: at(head + 1), turn: { yaw: told.cut ? -1.02 : -0.55, pitch: 0.14 }, across: told.cut ? 4 : 5 }
  const words: Record<string, DecorPlace> = {
    [CIGAR_CHOSEN_WORDS.wrapper]: leaf, [CIGAR_CHOSEN_WORDS.vitola]: whole, [BRAND_WORD]: bands, [MARKS_WORD]: bands, moment: whole,
  }
  if (!lit) return words
  // The burn, with as much behind it as it ran back or was lit again, and the ash to its end where that is not far.
  const back = Math.max(told.run * 0.92, told.step, told.relit * 0.42)
  const from = burn - back * 0.95 - 1.75, to = Math.min(end + 0.3, burn + 2.7)
  const line: DecorPlace = { at: at((from + to) / 2, 0, r * 0.9), turn: { yaw: 0.2, pitch: 0.12 }, across: to - from }
  const smoke: DecorPlace = { at: at(burn - 1.4, r + 1.1), turn: { yaw: rest.yaw * 0.7, pitch: rest.pitch }, across: 6.6 }
  const ash: DecorPlace = { at: at((burn + end) / 2, 0, r * 0.6), turn: { yaw: 0.72, pitch: 0.14 }, across: Math.max(4.6, (end - burn) * 1.9) }
  return { ...words, cut, burn: line, light: line, draw: smoke, strength: smoke, flavour: smoke, minutes: ash }
}
