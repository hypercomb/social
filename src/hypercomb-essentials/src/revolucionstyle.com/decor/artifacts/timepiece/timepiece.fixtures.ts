// revolucionstyle.com/decor/artifacts/timepiece/timepiece.fixtures.ts
//
// THE WAYS THE TIMEPIECE IS SHOWN, for conformance and for a contact sheet:
// as it comes (the two-hour dial) and on the hour dial, so both dials are
// shown. Its one setting is its dial. Whether it runs is no prop (a run is
// the room's, timepiece-decor.ts `RUNS`) and its burn time is the entry's,
// so no fixture holds a moment of the wall clock: each is the same picture
// whatever day it is taken on.

import type { DecorFixture } from '../../kit/decor.js'
import type { TIMEPIECE_SCHEMA } from './timepiece-decor.js'

export const timepieceFixtures: readonly DecorFixture<typeof TIMEPIECE_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'the hour dial', props: { span: 'hour' } },
  { name: 'the hour dial, a moment on', props: { span: 'hour' }, at: 0.5 },
]
