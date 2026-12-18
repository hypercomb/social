// revolucionstyle.com/decor/artifacts/timepiece/timepiece-clock.ts
//
// WHAT THE TIMEPIECE COUNTS, AS NUMBERS. Pure: no library, no page, no store.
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
