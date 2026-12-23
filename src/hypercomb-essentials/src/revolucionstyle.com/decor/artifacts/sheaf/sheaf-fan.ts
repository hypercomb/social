// revolucionstyle.com/decor/artifacts/sheaf/sheaf-fan.ts
//
// WHERE EACH SHEET OF THE SHEAF LIES, AND NOTHING ELSE. Pure numbers: no
// library, no page, no store. The sheaf (sheaf-decor.ts) eases every sheet
// toward the pose this answers, so what a spec proves of the poses is what
// the room shows.
//
// THE SHEETS ARE PINNED. Every sheet is punched a little above the middle of
// its foot, and one pin (a brass eyelet, or a leather cord) goes through them
// all; the slip that says how many there are hangs from the same pin, below
// the foot of the stack. A sheet only ever turns about that pin, slides along
// its own length away from it, or rises off the desk toward the viewer. So
// the stack, the riffle under a pointer and the fan are one movement, as they
// are in a hand.
//
//   at rest     squared up, each a little off true (its own seeded wander,
//               enough that the edges below the top one show), the newest
//               on top;
//   riffled     a pointer over it: the top two lift and turn a little, as a
//               thumb lifts the corner of a stack;
//   fanned      pressed: the sheets turn out about the pin like a hand of
//               cards, lying nearly on the desk, each a step further left
//               than the one over it, so the head of every sheet (its day and
//               its cigar) shows past the one over it. The whole hand moves a
//               little to the right as it opens, so it stays in the room the
//               sheaf takes;
//   lifted      the sheet being read is drawn out of the hand: up along its
//               length, far enough that the eyelet shows below its foot, a
//               little to the right of the hand, toward the viewer and over
//               the others, turned nearly true. The hand is one ordered hand:
//               the sheets after the one read lie to its left in order, and a
//               sheet put back goes to the back of the hand, on the left with
//               the others;
//   opening     the lifted sheet pressed again: it goes on up and comes
//               straight, as the scene opens its entry.
//
// Units are the artifact's own (a sheet is 6.4 by 8.4); x to the right, y up,
// z toward the viewer. The desk is the back of the artifact's extent.

/** One sheet, in the artifact's units. */
export const SHEAF_SHEET = Object.freeze({ wide: 6.4, tall: 8.4 })

/** The room the sheaf takes, centred on its node: wide and tall enough for
 *  the whole fan with a sheet lifted out of it and the slip hanging under it,
 *  so a frame that fits it to its place never clips the fan. At rest the
 *  stack takes the middle of it. */
export const SHEAF_EXTENT = Object.freeze({ x: 13.2, y: 12, z: 3.2 })

/** The desk: the back of the extent. */
export const SHEAF_FLOOR = -SHEAF_EXTENT.z / 2

/** Where the middle of the stack lies at rest: a hair above the middle of
 *  the extent, so a sheet drawn up out of the fan and the slip hanging below
 *  the stack both stay inside it. */
export const SHEAF_REST_Y = 0.45

/** How far above a sheet's foot the pin goes through it. */
export const SHEAF_PIN_UP = 0.62

/** The pin, in the artifact's units: the one point every sheet turns about. */
export const SHEAF_PIN = Object.freeze({ x: 0, y: SHEAF_REST_Y - SHEAF_SHEET.tall / 2 + SHEAF_PIN_UP })

/** The slip hung on the pin: how wide and tall it is, and how far below its
 *  top its hole is punched (the hole lies under the eyelet). */
export const SHEAF_SLIP = Object.freeze({ wide: 3.2, tall: 3.0, hole: 0.34 })

/** The most sheets shown, one atlas cell each. */
export const SHEAF_HOLDS = 6

/** How thick a sheet is, and how much air lies between two at rest. */
const SHEET_GAP = 0.05
/** Each sheet's wander off true at rest, at the most: turn (radians),
 *  sideways and along its length (units). Enough that the sheets under the
 *  top one show their edges where the sheaf is drawn small. */
const WANDER_TURN = 0.065
const WANDER_SIDE = 0.16
const WANDER_SLIDE = 0.12
/** The riffle: how far the top two rise and turn. */
const RIFFLE = Object.freeze([{ rise: 0.34, turn: 0.055 }, { rise: 0.17, turn: 0.026 }])
/** The fan: how the sheet on top of the hand is turned (`lean`, a hair to
 *  the left of true), the widest the hand opens past it (radians, end to
 *  end), the most between two neighbours, how far the whole hand lies off
 *  the desk (nearly on it, as a hand of cards laid down does), the air
 *  between two sheets in it, and how far the hand moves right as it opens. */
export const SHEAF_FAN = Object.freeze({ lean: 0.06, spread: 0.8, step: 0.22, rise: 0.12, gap: 0.05, shift: 1.5 })
/** A lifted sheet: drawn up along its length (past the eyelet: its foot
 *  clears the pin), raised over the hand, moved this far right of it, and
 *  turned this way (a hair clockwise of true). */
export const SHEAF_LIFT = Object.freeze({ slide: 1.2, rise: 1.0, side: 1.3, turn: 0 })
/** A sheet being opened: further up and out, straight. */
export const SHEAF_OPEN = Object.freeze({ slide: 1.3, rise: 1.5 })

/** How the sheaf is being handled. */
export interface SheafHandling {
  /** A pointer is over it. */
  readonly riffled: boolean
  /** It has been spread. */
  readonly fanned: boolean
  /** The sheet drawn up out of the fan, by its place from the top; none. */
  readonly lifted: number | null
  /** The sheet whose entry is being opened. */
  readonly opening: number | null
}

export const SHEAF_AT_REST: SheafHandling = Object.freeze({ riffled: false, fanned: false, lifted: null, opening: null })

/** Where one sheet lies: turned about the pin, slid along its length, risen
 *  off the floor, and moved sideways. */
export interface SheetPose {
  /** About the pin, radians, counter-clockwise. */
  readonly turn: number
  /** Along its own length, away from the pin, units. */
  readonly slide: number
  /** Its face's height above the floor, units. */
  readonly rise: number
  /** Sideways, units, before turning. */
  readonly side: number
  /** The whole hand moved right, units, after turning: none at rest. */
  readonly shift: number
}

/** A sheet's own wander at rest, the same every time for the same place in
 *  the stack: a turn, a shift sideways and one along its length. */
export function sheetWander(index: number): { readonly turn: number; readonly side: number; readonly slide: number } {
  // Incommensurate waves: no two neighbours wander alike, and the top sheet
  // (index 0) lies nearly true.
  if (index === 0) return { turn: 0.15 * WANDER_TURN, side: 0, slide: 0 }
  return {
    turn: Math.sin(index * 2.399 + 0.7) * WANDER_TURN,
    side: Math.cos(index * 1.618 + 0.3) * WANDER_SIDE,
    slide: Math.sin(index * 3.17 + 1.1) * WANDER_SLIDE,
  }
}

/** How far apart two neighbours of a hand of `count` turn (the sheet being
 *  read is drawn out of it, so the hand is one fewer). */
export function fanStep(count: number): number {
  return count <= 2 ? SHEAF_FAN.step : Math.min(SHEAF_FAN.step, SHEAF_FAN.spread / (count - 2))
}

/** A sheet's place in the fan, 0 the one being read, the hand after it each
 *  a step to the left: the sheets from the lifted one on, in order, round to
 *  the ones before it, which go to the back. */
export function fanPlace(index: number, count: number, lifted: number | null): number {
  const n = Math.max(1, Math.floor(count))
  const from = lifted !== null && lifted >= 0 && lifted < n ? lifted : 0
  return (((index - from) % n) + n) % n
}

/**
 * Where sheet `index` (0 is the top, the newest when they are shown newest
 * first) of `count` lies while the sheaf is handled so, on a floor `base`
 * units up (the block of sheets not shown lies under them).
 */
export function sheetPose(index: number, count: number, handling: SheafHandling, base = 0): SheetPose {
  const n = Math.max(1, Math.floor(count))
  const i = Math.min(Math.max(0, Math.floor(index)), n - 1)
  if (!handling.fanned) {
    const wander = sheetWander(i)
    let rise = base + (n - 1 - i) * SHEET_GAP + SHEET_GAP
    let turn = wander.turn
    const riffle = handling.riffled ? RIFFLE[i] : undefined
    if (riffle) { rise += riffle.rise; turn += riffle.turn }
    return { turn, slide: wander.slide, rise, side: wander.side, shift: 0 }
  }
  // Fanned: place 0 drawn out (or, with none lifted, on top of the hand
  // nearly true), each place after it a step further left and a sheet lower.
  const place = fanPlace(i, n, handling.lifted)
  const shift = SHEAF_FAN.shift
  const rise = base + SHEAF_FAN.rise + (n - 1 - place) * SHEAF_FAN.gap
  const over = base + SHEAF_FAN.rise + n * SHEAF_FAN.gap
  if (handling.opening === i) return { turn: 0, slide: SHEAF_OPEN.slide, rise: over + SHEAF_OPEN.rise, side: SHEAF_LIFT.side, shift }
  if (handling.lifted === i) return { turn: SHEAF_LIFT.turn, slide: SHEAF_LIFT.slide, rise: over + SHEAF_LIFT.rise, side: SHEAF_LIFT.side, shift }
  const turn = place === 0 ? SHEAF_FAN.lean - fanStep(n) : SHEAF_FAN.lean + (place - 1) * fanStep(n)
  return { turn, slide: 0, rise, side: 0, shift }
}

/** The middle of a sheet lying in a pose, from the pin: where its node is
 *  put once it is turned. */
export function sheetMiddle(pose: SheetPose): { readonly x: number; readonly y: number } {
  const up = SHEAF_SHEET.tall / 2 - SHEAF_PIN_UP + pose.slide
  const c = Math.cos(pose.turn), s = Math.sin(pose.turn)
  return { x: SHEAF_PIN.x + pose.shift + pose.side * c - up * s, y: SHEAF_PIN.y + pose.side * s + up * c }
}

/** The four corners of a sheet lying in a pose, in the artifact's units. */
export function sheetCorners(pose: SheetPose): { readonly x: number; readonly y: number }[] {
  const middle = sheetMiddle(pose)
  const c = Math.cos(pose.turn), s = Math.sin(pose.turn)
  const w = SHEAF_SHEET.wide / 2, h = SHEAF_SHEET.tall / 2
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => ({ x: middle.x + x! * c - y! * s, y: middle.y + x! * s + y! * c }))
}

/** How far the slip hanging on the pin swings off plumb: a little, the same
 *  way every time. */
export const SHEAF_SLIP_TURN = -0.05

/** The four corners of the slip, hanging from the pin (moved `shift` with
 *  the hand), in the artifact's units. */
export function slipCorners(shift = 0): { readonly x: number; readonly y: number }[] {
  const c = Math.cos(SHEAF_SLIP_TURN), s = Math.sin(SHEAF_SLIP_TURN)
  const w = SHEAF_SLIP.wide / 2
  const top = SHEAF_SLIP.hole, bottom = SHEAF_SLIP.hole - SHEAF_SLIP.tall
  return [[-w, top], [w, top], [w, bottom], [-w, bottom]].map(([x, y]) => ({ x: SHEAF_PIN.x + shift + x! * c - y! * s, y: SHEAF_PIN.y + x! * s + y! * c }))
}

/** The middle of the slip, from where its corners lie. */
export function slipMiddle(shift = 0): { readonly x: number; readonly y: number } {
  const corners = slipCorners(shift)
  return { x: corners.reduce((sum, at) => sum + at.x, 0) / 4, y: corners.reduce((sum, at) => sum + at.y, 0) / 4 }
}

/** How the sheaf is handled after a press on sheet `index` (null: on the
 *  pin, the block, the slip, or no part at all), with `count` sheets shown.
 *  `open` is the sheet whose entry the press opens, where it opens one: a
 *  sheet already opening is never opened twice. */
export function pressed(handling: SheafHandling, index: number | null, count: number): { readonly next: SheafHandling; readonly open: number | null } {
  if (count <= 0) return { next: SHEAF_AT_REST, open: null }
  if (handling.opening !== null) return { next: handling, open: null }
  if (!handling.fanned) {
    // Spread, with the top sheet (or the one pressed) drawn up to be read.
    const at = index !== null && index >= 0 && index < count ? index : 0
    return { next: { riffled: false, fanned: true, lifted: at, opening: null }, open: null }
  }
  if (index === null || index < 0 || index >= count) return { next: SHEAF_AT_REST, open: null }
  if (handling.lifted === index) return { next: { ...handling, opening: index }, open: index }
  return { next: { ...handling, lifted: index, opening: null }, open: null }
}

/** The sheet lifted after a step through the fan: the next one under the
 *  one lifted (`by` 1), or the one over it (`by` -1), round from the ends. */
export function stepLifted(handling: SheafHandling, count: number, by: 1 | -1): SheafHandling {
  if (count <= 0) return SHEAF_AT_REST
  const from = handling.fanned && handling.lifted !== null ? handling.lifted : by === 1 ? -1 : 0
  const next = (((from + by) % count) + count) % count
  return { riffled: false, fanned: true, lifted: next, opening: null }
}
