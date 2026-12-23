// revolucionstyle.com/decor/artifacts/timepiece/timepiece-clock.ts
//
// WHAT THE TIMEPIECE COUNTS, AS NUMBERS: the journal's one burn clock
// (journal/marks/burn-clock.ts, W3-R15). The clock moved there so the flat
// journal's watch reads the very same numbers without importing this
// artifact; the timepiece reads them through this file, by the names it
// always had, and nothing here is its own any more. A timepiece swapped in by
// its signature (D-38) reads the same clock.
//
// Pure: no library, no page, no store.

export {
  MINUTES_MOST,
  TIMEPIECE_MINUTES_WORD,
  TIMEPIECE_SPANS,
  burnId,
  burnMinutes,
  burnMinutesOf,
  elapsedMs,
  handTurns,
  isBurnMinutes,
  isStale,
  minutesOfAnswers,
  readingOf,
  readout,
  shownMinutes,
  spanMinutes,
  startedFor,
  type TimepieceSpan,
} from '../../../journal/marks/burn-clock.js'
