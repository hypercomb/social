// revolucionstyle.com/decor/artifacts/seal/seal-pose.ts
//
// HOW A SEAL SHOWS WHAT IS BEING DONE WITH IT (rubric V8: every draggable
// shows it at rest, and hover and press show within 130 ms). Motion is how
// state is shown, and nothing loops: a seal at rest is still.
//
//   rest     it lies on the shelf, touching it: a contact shadow, close in
//   hover    under the pointer it rises off the shelf toward the hand, tips
//            its top edge up a little and grows a touch; its shadow
//            lengthens half way to its carried length and falls further
//            from the key, within the state time (130 ms)
//   carried  picked up: higher, tipped further, its shadow soft under it,
//            over the settle time (220 ms). It does not grow: the stage
//            already holds what it carries larger (decor-stage.ts #place),
//            and the two would stack.
//   press    it sinks into the shelf within the state time and comes back
//            over the settle time, as wax gives under a thumb
//
// With less motion asked for nothing travels: every change is shown at once.
//
// Pure numbers: no library, no page. The maker (seal-decor.ts) stands its
// parts by what this answers.

import { EASE, MOTION, easeAt } from '../../look/journal-look.js'

/** What the hand is doing with a seal. */
export type SealHand = 'rest' | 'hover' | 'carried'

/** How a seal stands, in its own units (its face is about 2 across). */
export interface SealPose {
  /** How far it stands off the shelf, toward the viewer. */
  readonly lift: number
  /** How far its top edge is tipped toward the viewer, in radians. */
  readonly tip: number
  /** How large it is held, against its size at rest. */
  readonly grow: number
  /** Its shadow, from touching (0) to lifted (1). */
  readonly shadow: number
}

export const SEAL_POSES: Readonly<Record<SealHand, SealPose>> = Object.freeze({
  rest: Object.freeze({ lift: 0, tip: 0, grow: 1, shadow: 0 }),
  hover: Object.freeze({ lift: 0.2, tip: 0.16, grow: 1.05, shadow: 0.5 }),
  carried: Object.freeze({ lift: 0.5, tip: 0.26, grow: 1, shadow: 1 }),
})

/** How long a change to `to` takes, in seconds: the state time into a
 *  hover and back from one, the settle time to be carried or set down. */
export function handSpan(from: SealHand, to: SealHand, calm: boolean): number {
  if (calm) return 0
  return (from === 'carried' || to === 'carried' ? MOTION.settle : MOTION.state) / 1000
}

/** How deep a press sinks it: what it is held at, smallest. */
export const PRESS_DEPTH = 0.08
/** A press goes down within the state time and comes back over the settle time. */
export const PRESS_DOWN = MOTION.state / 1000
export const PRESS_UP = MOTION.settle / 1000

/** How far into a press a seal is (0 none, 1 all the way down), `since`
 *  seconds after it. With less motion asked for a press is not shown. */
export function pressAt(since: number, calm: boolean): number {
  if (calm || !(since >= 0)) return 0
  if (since < PRESS_DOWN) return easeAt(EASE.arrive, since / PRESS_DOWN)
  const back = (since - PRESS_DOWN) / PRESS_UP
  return back >= 1 ? 0 : 1 - easeAt(EASE.arrive, back)
}

/** A move from one pose to another, begun at `start` and taking `span`. */
export interface SealMove {
  readonly from: SealPose
  readonly to: SealPose
  readonly start: number
  readonly span: number
}

const between = (a: number, b: number, t: number): number => a + (b - a) * t

/** Where a move stands at `time`. Arrivals ease out. */
export function poseAt(move: SealMove, time: number): SealPose {
  if (move.span <= 0 || time >= move.start + move.span) return move.to
  const t = easeAt(EASE.arrive, Math.max(0, (time - move.start) / move.span))
  return {
    lift: between(move.from.lift, move.to.lift, t),
    tip: between(move.from.tip, move.to.tip, t),
    grow: between(move.from.grow, move.to.grow, t),
    shadow: between(move.from.shadow, move.to.shadow, t),
  }
}
