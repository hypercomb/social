// revolucionstyle.com/decor/scene/pages/screen/screen-timeline.ts
//
// THE SMOKE'S TIMELINE ON THE JOURNAL SCREEN, worked out with no page in
// sight (jwize 2026-12-25: "a timeline so we can pan across the cigar from
// left to right"; "that is kind of what dictates the position and time. The
// three parts is just for convenience").
//
//   THE RAIL lies in the strip under the viewport, where the key lay, so a
//   phone gains no height. Time runs along it from the foot (the light, 0)
//   to the head (the last of the smoke, 1); from the right where reading
//   runs that way.
//
//   A TICK FOR EACH POINT TOLD, a third told as a line over its stretch. The
//   three thirds are always there as two quiet notches: three ready-made
//   stretches of the same rail, never a second thing.
//
//   A PLACE IS `t`, 0 to 1; NULL IS THE WHOLE SMOKE, at rest. A hand that
//   drags moves the place at once (the viewport pans with it). The place is
//   SETTLED when the hand has lain still for 120 ms, or let go, or a key or a
//   tap put it there: only then is anything that costs told (a burn is a
//   rebuild of the cigar). One `timelineNext(state, event)` holds all of it,
//   the shape screen-highlight.ts has.
//
// Every number is data (screen-rules.json `timeline`; the snap and the most
// ticks are the timeline's own, journal/timeline/timeline.json).
//
// Pure.

import { POINTS_MOST, POINT_SNAP, pointsSmoked } from '../../../../journal/timeline/smoke-points.js'
import DATA from '../../../../journal/timeline/timeline.json'
import RULES from './screen-rules.json'

/** A point of the smoke's timeline, as the screen is handed it (journal/timeline `SmokePoint` is one). */
export interface ScreenPoint {
  readonly id: string
  readonly from: number
  readonly to: number
  readonly at: number
  /** Its heading as written, without its colon. */
  readonly said: string
  /** Its id where it is one of the thirds. */
  readonly third: string | null
  readonly head?: number
}

/** What an entry tells at one place of its smoke, as it is shown (pages-told-at.ts `toldAt`, with each answer as the page writes it). Keyed by the thing a line is of. */
export interface ScreenToldAt {
  /** Each thing whose answers at this place are not the whole smoke's own line: a point's answers; none, for a thing only points tell that none has told yet. */
  readonly answers: ReadonlyMap<string, readonly string[]>
  /** Each thing a point told, to the id of the point whose answer stands. */
  readonly since: ReadonlyMap<string, string>
  /** The things the point in view changed. */
  readonly changed: ReadonlySet<string>
  /** The id of the point in view; null, none yet. */
  readonly inView: string | null
}

/** An entry's timeline, as the screen is handed it. */
export interface ScreenTimeline {
  /** The points it tells, in the order smoked (journal/timeline `pointsTold`). */
  readonly points: readonly ScreenPoint[]
  /** Its burn time in minutes, where that is known (told, or a clock running); null: a place between points is said in percent. */
  readonly minutes?: number | null
  /** What a place is turned to minutes by (journal/timeline `pointsTotal`). */
  readonly total?: number
  /** What it tells at a place, 0 to 1. Without it the rows stay the whole smoke's. */
  told?(t: number): ScreenToldAt
}

const unit = (value: number): number => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0)

/** How long a hand lies still before the place is settled, in milliseconds. */
export const TIMELINE_SETTLE: number = RULES.timeline.settle
/** How near a tick a place let go is taken to be on it, as a part of the rail. */
export const TIMELINE_SNAP: number = POINT_SNAP
/** Where the three ready-made stretches meet, along the rail. */
export const RAIL_THIRDS: readonly number[] = Object.freeze((DATA.thirds.to as readonly number[]).slice(0, -1).map(unit))

// ── the rail and the place ──────────────────────────────────────────────

/** The rail, in pixels: where it starts and how wide it is. */
export interface RailBox { readonly x: number; readonly width: number }

/** The place a pixel of the rail is: 0 at the foot end, which is at the right where reading runs from there. */
export function railT(x: number, rail: RailBox, rtl = false): number {
  if (!(rail.width > 0)) return 0
  return unit((rtl ? rail.x + rail.width - x : x - rail.x) / rail.width)
}

/** The pixel a place is at on the rail. */
export const railX = (t: number, rail: RailBox, rtl = false): number =>
  rtl ? rail.x + (1 - unit(t)) * rail.width : rail.x + unit(t) * rail.width

/** Whether a pixel is off the rail's foot end by `off` pixels or more: a hand that lets go there gives the place up. */
export const railOff = (x: number, rail: RailBox, rtl = false, off = 0): boolean =>
  rtl ? x >= rail.x + rail.width + off : x <= rail.x - off

/** One mark on the rail: every point that lands at one place. */
export interface RailTick {
  /** Where a jump to it lands, and where it is drawn. */
  readonly at: number
  /** The points that land there, in the order smoked. */
  readonly ids: readonly string[]
  /** A third: drawn as a line over its stretch, `from` to `to`. Null: a tick. */
  readonly stretch: { readonly from: number; readonly to: number } | null
}

const SAME = 1e-6

/**
 * The rail's marks: the points told, at most `most` of them (the first in
 * the order smoked), one mark for each place a jump lands, foot to head. Two
 * points that land together are one mark.
 */
export function railTicks(points: readonly ScreenPoint[], most: number = POINTS_MOST): RailTick[] {
  const out: { at: number; ids: string[]; stretch: { from: number; to: number } | null }[] = []
  for (const point of pointsSmoked(points).slice(0, Math.max(0, most))) {
    const at = unit(point.at)
    const there = out.find(one => Math.abs(one.at - at) <= SAME)
    const stretch = point.third !== null && point.to > point.from ? { from: unit(point.from), to: unit(point.to) } : null
    if (there) { if (!there.ids.includes(point.id)) there.ids.push(point.id); there.stretch ??= stretch }
    else out.push({ at, ids: [point.id], stretch })
  }
  return out.sort((a, b) => a.at - b.at)
}

/** The places a step lands on, foot to head: each once. */
export const railStops = (ticks: readonly RailTick[]): number[] => ticks.map(one => one.at)

/** The marks that are drawn on a rail so wide: one closer to the one before it than `least` pixels is not drawn again (it is still a stop). A third's line is always drawn. */
export function railDrawn(ticks: readonly RailTick[], width: number, least: number): RailTick[] {
  let last = -Infinity
  return ticks.filter(one => {
    if (one.stretch) return true
    const x = one.at * width
    if (x - last < least) return false
    last = x
    return true
  })
}

/**
 * The points each drawn mark stands for, in the order of `drawn`: its own,
 * and those of every mark left out after it for want of room (`railDrawn`).
 * A mark left out is still a stop, and what is kept there is shown on the
 * tick drawn before it, which is the one that took its room.
 */
export function railHeld(ticks: readonly RailTick[], drawn: readonly RailTick[]): string[][] {
  const out = drawn.map(one => [...one.ids])
  const nth = new Map(drawn.map((one, at) => [one, at] as const))
  let last = -1
  for (const tick of ticks) {
    const at = nth.get(tick)
    if (at !== undefined) { if (!tick.stretch) last = at; continue }
    const stands = out[last]
    if (stands) for (const id of tick.ids) if (!stands.includes(id)) stands.push(id)
  }
  return out
}

/** A place let go: on the nearest stop where one is within the snap, else where it is. */
export function railSnap(t: number, stops: readonly number[], within: number = TIMELINE_SNAP): number {
  const at = unit(t)
  let best = at, near = within
  for (const stop of stops) {
    const far = Math.abs(stop - at)
    if (far <= near) { near = far; best = stop }
  }
  return best
}

/**
 * The stop before or after a place. From the whole smoke (null) a step on
 * goes to the first stop and a step back stays; a step back from the first
 * stop, or from before it, is the whole smoke again; a step on from the last
 * stays there. None is skipped and none is repeated.
 */
export function railStep(at: number | null, stops: readonly number[], by: -1 | 1): number | null {
  if (!stops.length) return at
  if (at === null) return by > 0 ? stops[0]! : null
  if (by > 0) return stops.find(stop => stop > at + SAME) ?? at
  const before = stops.filter(stop => stop < at - SAME)
  return before.length ? before[before.length - 1]! : null
}

/** A small move of the place, 5 percent of the smoke: from the whole smoke it starts at the light. */
export const railFine = (at: number | null, by: -1 | 1, fine: number = RULES.timeline.fine): number =>
  unit(Math.round(((at ?? 0) + by * fine) * 1e6) / 1e6)

/** A place as the burn is told at: rounded to so many steps, so places near each other share one shape of the cigar. */
export const railBurn = (t: number, steps: number = RULES.timeline.burnSteps): number =>
  steps > 0 ? unit(Math.round(unit(t) * steps) / steps) : unit(t)

/** The point in view at a place: the last, in the order smoked, to have started by then. Null: none yet (the light). */
export function pointInView<P extends ScreenPoint>(points: readonly P[], t: number): P | null {
  const started = pointsSmoked(points.filter(one => one.from <= t + SAME))
  return started.length ? started[started.length - 1]! : null
}

/** Whether a place is on a tick: as near as makes no difference to the eye. */
export const railOn = (t: number, stop: number, within: number = RULES.timeline.on): boolean => Math.abs(t - stop) <= within

// ── keys ────────────────────────────────────────────────────────────────

/** What a key asks of the rail. */
export type RailMove =
  /** To the point before or the next. */
  | { readonly step: -1 | 1 }
  /** A small move back or on. */
  | { readonly fine: -1 | 1 }
  /** To the whole smoke, or to the last point. */
  | { readonly end: 'rest' | 'last' }

/**
 * What a key asks of the rail, as a slider: left and right go to the point
 * before and after (mirrored where reading runs from the right); with Shift,
 * and Page Up and Page Down, a small move; Home is the whole smoke, End the
 * last point. Null for any other key.
 */
export function railKey(key: string, shift = false, rtl = false): RailMove | null {
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const by = (key === 'ArrowRight') !== rtl ? 1 : -1
    return shift ? { fine: by } : { step: by }
  }
  if (key === 'PageUp') return { fine: 1 }
  if (key === 'PageDown') return { fine: -1 }
  if (key === 'Home') return { end: 'rest' }
  if (key === 'End') return { end: 'last' }
  return null
}

/** Where a key's move takes the place. */
export function railMoved(at: number | null, move: RailMove, stops: readonly number[]): number | null {
  if ('step' in move) return railStep(at, stops, move.step)
  if ('fine' in move) return railFine(at, move.fine)
  if (move.end === 'rest') return null
  return stops.length ? stops[stops.length - 1]! : at
}

// ── the place, and when it is settled ───────────────────────────────────

export interface TimelineState {
  /** The place in view; null, the whole smoke. */
  readonly at: number | null
  /** A hand is on the rail. */
  readonly dragging: boolean
  /** The place lies still: what costs may be told. */
  readonly settled: boolean
}

export type TimelineEvent =
  /** A hand came down on the rail. */
  | { readonly type: 'down'; readonly t: number }
  /** It moved. */
  | { readonly type: 'move'; readonly t: number }
  /** It has lain still long enough. */
  | { readonly type: 'rest' }
  /** It let go: at a place, or off the foot end (null), which gives the place up. */
  | { readonly type: 'up'; readonly t: number | null }
  /** It was taken away (the browser took the gesture): the place stays where it is. */
  | { readonly type: 'cancel' }
  /** A key, a tap on a block, or whoever holds the screen names a place; null, the whole smoke. */
  | { readonly type: 'go'; readonly t: number | null }

/** At rest: the whole smoke. */
export const TIMELINE_REST: TimelineState = Object.freeze({ at: null, dragging: false, settled: true })

const placed = (t: number | null): number | null => (t === null || !Number.isFinite(t) ? null : unit(t))

/** The next state. The very state given comes back where nothing changed. */
export function timelineNext(state: TimelineState, event: TimelineEvent): TimelineState {
  const to = (next: TimelineState): TimelineState =>
    next.at === state.at && next.dragging === state.dragging && next.settled === state.settled ? state : Object.freeze(next)
  switch (event.type) {
    case 'down': return to({ at: unit(event.t), dragging: true, settled: false })
    case 'move': return state.dragging ? to({ at: unit(event.t), dragging: true, settled: unit(event.t) === state.at && state.settled }) : state
    case 'rest': return state.dragging ? to({ ...state, settled: true }) : state
    case 'up': return state.dragging ? to({ at: placed(event.t), dragging: false, settled: true }) : state
    case 'cancel': return state.dragging ? to({ at: state.at, dragging: false, settled: true }) : state
    case 'go': return to({ at: placed(event.t), dragging: false, settled: true })
  }
}
