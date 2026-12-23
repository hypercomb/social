// revolucionstyle.com/decor/artifacts/cutter/cutter-pose.ts
//
// HOW THE CUTTER SHOWS WHAT IS BEING DONE WITH IT (rubric V8: it shows it can
// be picked up at rest, and hover and press show within 130 ms). Motion is
// how state is shown, and nothing loops: a cutter at rest is still.
//
//   rest     it lies on the desk, touching it: a contact shadow, close in
//   hover    under the pointer it rises toward the hand and tips its top edge
//            up a little; its shadow lengthens and falls further from the
//            key, within the state time (130 ms)
//   carried  picked up: higher, tipped further, its shadow soft under it,
//            over the settle time (220 ms). It does not grow: the stage holds
//            what it carries larger already.
//   snip     pressed, its two arms come in and the blades cross in the hole
//            within the state time, hold a moment, and part again over the
//            settle time: the cut it is about to be asked about
//   the cap  once the page says how the cigar was cut, what was cut off
//            drops into the hole as the blades part again, over the settle
//            time, and lies there
//
// With less motion asked for nothing travels: a press is not shown as a
// snip, a pose is taken at once, and a cap is simply there.
//
// Pure numbers: no library, no page. The maker (cutter-decor.ts) stands its
// parts by what this answers.

import { EASE, MOTION, easeAt } from '../../look/journal-look.js'

/** What the hand is doing with the cutter. */
export type CutterHand = 'rest' | 'hover' | 'carried'

/** How the cutter stands, in its own units (centimetres). */
export interface CutterPose {
  /** How far it stands off the desk, toward the viewer. */
  readonly lift: number
  /** How far its top edge is tipped toward the viewer, in radians. */
  readonly tip: number
  /** How large it is held, against its size at rest. */
  readonly grow: number
  /** Its shadow, from touching (0) to lifted (1). */
  readonly shadow: number
}

export const CUTTER_POSES: Readonly<Record<CutterHand, CutterPose>> = Object.freeze({
  rest: Object.freeze({ lift: 0, tip: 0, grow: 1, shadow: 0 }),
  hover: Object.freeze({ lift: 0.45, tip: 0.12, grow: 1.03, shadow: 0.45 }),
  carried: Object.freeze({ lift: 1.1, tip: 0.2, grow: 1, shadow: 1 }),
})

/** How long a change to `to` takes, in seconds: the state time into a hover
 *  and back from one, the settle time to be carried or set down. */
export function handSpan(from: CutterHand, to: CutterHand, calm: boolean): number {
  if (calm) return 0
  return (from === 'carried' || to === 'carried' ? MOTION.settle : MOTION.state) / 1000
}

/** A move from one pose to another, begun at `start` and taking `span`. */
export interface CutterMove {
  readonly from: CutterPose
  readonly to: CutterPose
  readonly start: number
  readonly span: number
}

const between = (a: number, b: number, t: number): number => a + (b - a) * t

/** Where a move stands at `time`. Arrivals ease out. */
export function poseAt(move: CutterMove, time: number): CutterPose {
  if (move.span <= 0 || time >= move.start + move.span) return move.to
  const t = easeAt(EASE.arrive, Math.max(0, (time - move.start) / move.span))
  return {
    lift: between(move.from.lift, move.to.lift, t),
    tip: between(move.from.tip, move.to.tip, t),
    grow: between(move.from.grow, move.to.grow, t),
    shadow: between(move.from.shadow, move.to.shadow, t),
  }
}

// ── the snip ──────────────────────────────────────────────────────────

/** The blades come in within the state time, hold, and part over the
 *  settle time. */
export const SNIP_IN = MOTION.state / 1000
export const SNIP_HOLD = 0.06
export const SNIP_OUT = MOTION.settle / 1000
/** The whole snip, from the press to the blades standing open again. */
export const SNIP_SPAN = SNIP_IN + SNIP_HOLD + SNIP_OUT

/** How far shut the blades are (0 open, 1 crossed in the middle), `since`
 *  seconds after a press. With less motion asked for a press is not shown. */
export function snipAt(since: number, calm: boolean): number {
  if (calm || !(since >= 0)) return 0
  if (since < SNIP_IN) return easeAt(EASE.arrive, since / SNIP_IN)
  if (since < SNIP_IN + SNIP_HOLD) return 1
  const back = (since - SNIP_IN - SNIP_HOLD) / SNIP_OUT
  return back >= 1 ? 0 : 1 - easeAt(EASE.arrive, back)
}

// ── the cap ───────────────────────────────────────────────────────────

/** How high a cap drops from, in centimetres above where it comes to lie. */
export const CAP_DROP = 0.5

/** How far a cap has come (0 not yet, 1 lying in the hole), `since` seconds
 *  after the snip that cut it began: it falls as the blades part, over the
 *  settle time. With less motion asked for it is simply there. */
export function capAt(since: number, calm: boolean): number {
  if (calm) return 1
  if (!(since >= 0)) return 0
  const t = (since - SNIP_IN - SNIP_HOLD) / SNIP_OUT
  return t <= 0 ? 0 : t >= 1 ? 1 : easeAt(EASE.arrive, t)
}
