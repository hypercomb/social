// revolucionstyle.com/decor/scene/pages/screen/screen-reading.ts
//
// THE HANDS OF READING (journal-screen.md section 4, and the ruling of
// 2026-12-24), worked out with no page in sight.
//
//   THE PAGE ONLY SCROLLS. Where the text is in one column the scroll is the
//   browser's own and nothing here takes it over, reads it, or ties anything
//   to it.
//
//   KEYS. Up and down go line by line; Page Up and Page Down turn the page;
//   Home and End go to the ends; Escape leaves. Left and right go to the
//   entry before and the next one on the page, and step through the told
//   things in the viewport: both mirrored where reading runs from the right.
//
//   A WHEEL OVER THE CIGAR OR THE ANSWERS, where everything told is in sight
//   at once (two columns and three), goes one line for each 96 px turned and
//   at most one in 160 ms.
//
//   A SIDEWAYS SWIPE is far enough, mostly sideways, and quick. On the
//   viewport it steps through the told things; on the words it goes to
//   another entry.
//
// Pure.

import RULES from './screen-rules.json'

/** A move a key asks for. */
export type KeyMove =
  | { readonly step: -1 | 1 }
  | { readonly page: -1 | 1 }
  | { readonly end: 'first' | 'last' }
  /** Sideways: to the entry before or the next on the page, to the told thing before or the next in the viewport. */
  | { readonly side: -1 | 1 }
  | { readonly leave: true }

const MOVES: Readonly<Record<string, KeyMove>> = {
  ArrowDown: { step: 1 }, ArrowUp: { step: -1 }, PageDown: { page: 1 }, PageUp: { page: -1 },
  Home: { end: 'first' }, End: { end: 'last' }, Escape: { leave: true },
}

/** What a key asks for; null for a key that is not the screen's. */
export function keyMove(key: string, rtl = false): KeyMove | null {
  if (key === 'ArrowLeft' || key === 'ArrowRight') return { side: (key === 'ArrowRight') !== rtl ? 1 : -1 }
  return MOVES[key] ?? null
}

/** What a wheel has turned so far, kept between its events. */
export interface WheelHeld { turned: number; last: number }

export const wheelHeld = (): WheelHeld => ({ turned: 0, last: -Infinity })

/**
 * One event of a wheel turned over the cigar or the answers: the lines it
 * moves, -1, 0 or 1. One line for each 96 px turned, and at most one in
 * 160 ms; turning the other way starts the count again.
 */
export function wheelStep(held: WheelHeld, delta: number, time: number): -1 | 0 | 1 {
  if (!delta) return 0
  if (Math.sign(delta) !== Math.sign(held.turned)) held.turned = 0
  held.turned += delta
  if (Math.abs(held.turned) < RULES.wheel.notch || time - held.last < RULES.wheel.apart) return 0
  const by = held.turned > 0 ? 1 : -1
  held.turned = 0
  held.last = time
  return by
}

/**
 * A finger's travel, read as a sideways swipe: 1 for on (toward where
 * reading goes), -1 for back, 0 for no swipe. Far enough, at least twice as
 * far across as down, and within 600 ms.
 */
export function swipeSide(dx: number, dy: number, ms: number, rtl = false): -1 | 0 | 1 {
  if (Math.abs(dx) < RULES.swipe.far || Math.abs(dx) < RULES.swipe.ratio * Math.abs(dy) || ms > RULES.swipe.within) return 0
  // The finger pulls the next one in from where reading is headed.
  return (dx < 0) !== rtl ? 1 : -1
}

/**
 * Where a room's scroll rests so a line is in sight: `line` in the scrolled
 * content's own pixels, `long` the content's height, `room` the height in
 * sight, `now` where it rests already, `edge` the room kept clear at each
 * end. It holds still while the line is in sight, and moves just enough
 * when it is not; a line taller than the room is read from its head.
 */
export function sightFor(line: { readonly top: number; readonly height: number }, long: number, room: number, now = 0, edge = 0): number {
  const most = long - room
  if (most <= 0) return 0
  const head = line.top - edge, foot = line.top + line.height + edge - room
  const to = foot > head ? head : Math.max(foot, Math.min(head, now))
  return Math.max(0, Math.min(most, to))
}
