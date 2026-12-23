// revolucionstyle.com/journal/marks/burn-clock.ts
//
// THE BURN TIME, ONCE (W3-R15). What the timepiece counts, as numbers, and
// how a page turns a watch to a burn time. The timepiece in the room
// (decor/artifacts/timepiece) and the flat journal's watch read and set the
// entry's minutes through this one clock, so one entry reads the same
// wherever it is opened. It was the timepiece's own (timepiece-clock.ts); it
// moved here so a page may read it without importing an artifact, and the
// timepiece keeps a re-export of it, unchanged.
//
// A STOPWATCH, NOT A CLOCK. It counts the minutes a cigar burned. Pressed, it
// runs; pressed again, it stops and the minutes it shows are the burn time.
// Pressed again it runs on from there (a smoke set down and taken up again);
// set back, it reads nought.
//
// ONE NUMBER WHILE IT RUNS. Running, the timepiece holds only the moment it
// would have been started to show what it shows now (`started`, in
// milliseconds of its clock): run on from a reading of twelve minutes, it
// holds now less twelve minutes. So what it shows is always `now - started`.
// Stopped, it holds nothing, and what it shows is the burn time the entry
// holds. A run is the room's, never the tile's (timepiece-decor.ts).
//
// THE ENTRY HOLDS WHOLE MINUTES (CT3, journal/entry/journal-document.ts
// `minutes`: one to a day). ONE RULE FOR THE FACE AND THE STOP: the face
// shows the whole minutes run (a part of a minute is not yet a minute), and a
// stop keeps exactly what the face showed, never less than one. A run left a
// day or more is stale: it is no burn time, and it keeps nothing.
//
// TURNED ON A PAGE. Where there is no room, the same watch is turned by hand:
// the minute hand goes round once in the dial's span, so a drag round the
// face moves the burn time by the minutes it swept, in steps of five
// (`turnedMinutes`); the keys move it a step, or three (`keyedMinutes`); and
// a number written is a burn time only when it is one (`typedMinutes`).
//
// Pure: no library, no page, no store.

/** The word the entry's burn time is read and written under, through the
 *  scene's draft (kit/scene.ts `DecorDraft`): the entry's own `minutes`. */
export const TIMEPIECE_MINUTES_WORD = 'minutes'

/** The most it counts: a day, as the entry keeps it (`JOURNAL_LIMITS.minutes`). */
export const MINUTES_MOST = 24 * 60

const MINUTE_MS = 60_000

/** The dials it can wear: the minute hand goes round once an hour or once
 *  in two hours. Two hours is the length of a long smoke. */
export const TIMEPIECE_SPANS = ['two-hours', 'hour'] as const
export type TimepieceSpan = (typeof TIMEPIECE_SPANS)[number]

/** How many minutes one turn of the minute hand is. */
export const spanMinutes = (span: TimepieceSpan): number => (span === 'hour' ? 60 : 120)

/** How long it has run, in milliseconds: from `started` to `now`, never
 *  below nought and never past a day. Nought when it is not running. */
export function elapsedMs(started: number, now: number): number {
  if (!(Number.isFinite(started) && started > 0 && Number.isFinite(now))) return 0
  return Math.max(0, Math.min(MINUTES_MOST * MINUTE_MS, now - started))
}

/** Whether a run held from `started` is stale at `now`: left running a day
 *  or more, it is no smoke's burn time. */
export const isStale = (started: number, now: number): boolean =>
  Number.isFinite(started) && started > 0 && Number.isFinite(now) && now - started >= MINUTES_MOST * MINUTE_MS

/** The burn time a stop keeps: the whole minutes the face shows
 *  (`shownMinutes`), from one to a day. */
export const burnMinutes = (ms: number): number =>
  Math.min(MINUTES_MOST, Math.max(1, shownMinutes(Number.isFinite(ms) ? ms : 0)))

/** A burn time the entry can hold: a whole number of minutes from one to a day. */
export const isBurnMinutes = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MINUTES_MOST

/** The burn time an entry holds, from what its draft holds under the word:
 *  the last of them that is one. Nought when there is none. */
export function readingOf(values: readonly unknown[] | undefined): number {
  const held = values ?? []
  for (let at = held.length - 1; at >= 0; at--) if (isBurnMinutes(held[at])) return held[at] as number
  return 0
}

/** What to hold to run on from a reading, at `now`. */
export const startedFor = (reading: number, now: number): number =>
  Math.max(1, now - Math.max(0, Math.min(MINUTES_MOST, reading)) * MINUTE_MS)

/** Where the hands point, each as a part of a turn from twelve, clockwise:
 *  the minute hand over the dial's span (a part of a minute too, so it
 *  creeps), and the small seconds hand once a minute, in fifths of a second
 *  as a watch's beat moves it, or in whole seconds where less motion is asked. */
export function handTurns(ms: number, span: TimepieceSpan, calm = false): { readonly minute: number; readonly second: number } {
  const whole = Math.max(0, Number.isFinite(ms) ? ms : 0)
  const turn = spanMinutes(span) * MINUTE_MS
  const beat = calm ? 1000 : 200
  const seconds = Math.floor((whole % MINUTE_MS) / beat) * beat
  return { minute: (whole % turn) / turn, second: seconds / MINUTE_MS }
}

/** A time as the face prints it: hours and two figures of minutes, `1:07`.
 *  Figures and a colon, the same in every language. */
export function readout(minutes: number): string {
  const whole = Math.max(0, Math.min(MINUTES_MOST, Math.floor(Number.isFinite(minutes) ? minutes : 0)))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** The whole minutes shown at `ms`: a part of a minute is not yet one. */
export function shownMinutes(ms: number): number {
  return Math.floor(Math.max(0, Number.isFinite(ms) ? ms : 0) / MINUTE_MS)
}

/** The id a burn time is offered under, so an entry keeps the number and
 *  not the words of one language (CT6): `burn-75`. */
export const burnId = (minutes: number): string => `burn-${Math.round(minutes)}`

/** The minutes an answer offered by the timepiece stands for, or nought: the
 *  number in its id. A burn time chosen on the sheet IS the entry's minutes:
 *  what a frame reads back from the timepiece's line keeps it there
 *  (`minutesOfAnswers`), never as a second answer beside them. */
export function burnMinutesOf(id: unknown): number {
  const found = typeof id === 'string' ? /^burn-(\d{1,4})$/.exec(id) : null
  const minutes = found ? Number(found[1]) : 0
  return isBurnMinutes(minutes) ? minutes : 0
}

/** The minutes a list of the timepiece's answers stands for: the last one
 *  that names a burn time, or nought. */
export function minutesOfAnswers(values: readonly unknown[] | undefined): number {
  const held = values ?? []
  for (let at = held.length - 1; at >= 0; at--) {
    const minutes = burnMinutesOf(held[at])
    if (minutes) return minutes
  }
  return 0
}

// ── turned on a page ──────────────────────────────────────────────────

/** How far one key press, or one notch of a drag, moves the burn time. */
export const MINUTES_STEP = 5

/** A burn time a page may set: whole minutes from one to a day, or null for
 *  none (below one is untimed). */
export function minutesWithin(minutes: number | null | undefined): number | null {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return null
  const whole = Math.round(minutes)
  return whole < 1 ? null : Math.min(MINUTES_MOST, whole)
}

/** What a key does to a watch reading `at` (null: untimed): the next burn
 *  time, null for none, or undefined for a key that does nothing to it. An
 *  arrow up or right is a step more, down or left a step less; Page Up and
 *  Page Down three steps; Home, Backspace and Delete set it back to none. */
export function keyedMinutes(key: string, at: number | null | undefined): number | null | undefined {
  const from = typeof at === 'number' && Number.isFinite(at) ? at : 0
  switch (key) {
    case 'ArrowRight': case 'ArrowUp': return minutesWithin(from + MINUTES_STEP)
    case 'ArrowLeft': case 'ArrowDown': return minutesWithin(from - MINUTES_STEP)
    case 'PageUp': return minutesWithin(from + MINUTES_STEP * 3)
    case 'PageDown': return minutesWithin(from - MINUTES_STEP * 3)
    case 'Home': case 'Backspace': case 'Delete': return null
    default: return undefined
  }
}

/** The degrees the minute hand sweeps in one step, on a dial of this span. */
export const stepDegrees = (span: TimepieceSpan): number => (360 * MINUTES_STEP) / spanMinutes(span)

/** The burn time a drag leaves, from `at` (null: untimed), having swept the
 *  minute hand `degrees` clockwise (less than nought: back): whole steps. */
export function turnedMinutes(at: number | null | undefined, degrees: number, span: TimepieceSpan): number | null {
  const from = typeof at === 'number' && Number.isFinite(at) ? at : 0
  const steps = Math.round((Number.isFinite(degrees) ? degrees : 0) / stepDegrees(span))
  return minutesWithin(from + steps * MINUTES_STEP)
}

/** A number written for the burn time, as minutes; null for nothing, or for
 *  anything a burn time cannot be. */
export function typedMinutes(text: string): number | null {
  const digits = String(text ?? '').trim()
  if (!/^\d{1,4}$/.test(digits)) return null
  const minutes = Number(digits)
  return isBurnMinutes(minutes) ? minutes : null
}
