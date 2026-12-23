// revolucionstyle.com/decor/scene/reach/reach-routes.ts
//
// WHAT A PRESS WITHOUT A POINTER DOES, and in what order the things on the
// desk are reached. Pure: no page, no stage, nothing kept.
//
// A pointer press on an artifact is handed to the artifact (`tap`), which
// decides what it means: the pen poses to write, the cigar draws or drops its
// ash, a seal asks to be set down on the page. A keyboard or an assistive tool
// cannot land on a part of an artifact, so the keys get a route that does what
// a pointer's press does, never a second meaning guessed for it:
//
//   write   it is written on (it has a `page`): the pen goes to it.
//   carry   it is carried about (`portable`) and tells a page something (an
//           `aspect`), and a page stands to tell: the press path of a drag.
//           Picked up, it shows where it can go ("write on the sheet"), and
//           the second press sets it down there, exactly as a drop would.
//   press   anything else a press reaches: the press is handed to the stage
//           at the thing's middle, so the stage hands it to the artifact's
//           own `tap`, and what it does is what a pointer's press does
//           (reach-layer.ts `#pressThrough`).
//   none    a press reaches nothing of it: it is not put in the way of the
//           keys at all.
//
// WHAT A PRESS REACHES is the stage's to say, and today's stage cannot (an
// artifact's `tap` is the stage's own): until it can (`pressable`), every
// thing is taken to take a press but the header, whose words stand in the
// page as a heading (artifacts/header/header-mirror.ts) and which takes none
// (header.spec "takes no press").
//
// ORDER. Things are reached by where they belong in a room (kit/decor.ts
// `DECOR_ROLES`, read in its own order: the header's companion before the
// sheet, the sheet before the seals), and within a role from the top, then
// from the left. The arrow keys move to the nearest thing that way on the
// surface.

import { DECOR_ROLES, type DecorRole } from '../../kit/decor.js'

/** What a press without a pointer does to one artifact. */
export type ReachRoute = 'write' | 'carry' | 'press'

/** What an artifact states that decides its route. */
export interface ReachFacts {
  /** It is written on. */
  readonly page: boolean
  /** It is carried about. */
  readonly portable: boolean
  /** It tells a page something. */
  readonly aspect: boolean
  /** A press reaches it: the stage hands a press on it to the artifact. */
  readonly pressable: boolean
}

/** The route for an artifact, given whether some OTHER artifact on the stage
 *  is a page it could be set down on. Null: a press reaches nothing of it. */
export function reachRoute(facts: ReachFacts, pageElsewhere: boolean): ReachRoute | null {
  if (facts.page) return 'write'
  if (facts.aspect && facts.portable && pageElsewhere) return 'carry'
  return facts.pressable ? 'press' : null
}

/** Whether a press reaches a thing, where the stage cannot say: everything
 *  but the header, which is read and takes no press. */
export const pressableByRole = (role: DecorRole | undefined): boolean => role !== 'header'

/** A thing on the surface, where it is drawn: its middle, in CSS pixels. */
export interface ReachPlace {
  readonly name: string
  readonly role?: DecorRole | undefined
  readonly x: number
  readonly y: number
}

const rank = (role: DecorRole | undefined): number => {
  const at = role ? DECOR_ROLES.indexOf(role) : -1
  return at < 0 ? DECOR_ROLES.length : at
}

/** The things in the order the keys reach them: by role, then from the top,
 *  then from the left. Rows a few pixels apart are one row. */
export function reachOrder<T extends ReachPlace>(places: readonly T[]): T[] {
  return [...places].sort((a, b) =>
    rank(a.role) - rank(b.role)
    || (Math.abs(a.y - b.y) > 4 ? a.y - b.y : 0)
    || a.x - b.x
    || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** A key that moves among the things on the surface. */
export type ReachKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'

export const REACH_KEYS: readonly ReachKey[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']

/**
 * Where a key moves to from `from` (an index into `places`, which are in
 * reach order). Home and End go to the first and the last. An arrow goes to
 * the nearest thing that lies that way, weighing a step across the way
 * twice as heavily as a step along it, so Down from a seal goes to the seal
 * under it before the sheet beside it. With nothing that way it stays.
 */
export function reachStep(places: readonly ReachPlace[], from: number, key: ReachKey): number {
  if (!places.length) return -1
  if (key === 'Home') return 0
  if (key === 'End') return places.length - 1
  const here = places[from]
  if (!here) return 0
  const along = key === 'ArrowLeft' || key === 'ArrowRight' ? 'x' : 'y'
  const across = along === 'x' ? 'y' : 'x'
  const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1
  let best = from, score = Infinity
  places.forEach((place, index) => {
    if (index === from) return
    const ahead = (place[along] - here[along]) * sign
    if (ahead <= 0.5) return
    const aside = Math.abs(place[across] - here[across])
    const weighed = ahead + aside * 2
    if (weighed < score) { score = weighed; best = index }
  })
  return best
}
