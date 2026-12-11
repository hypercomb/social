// revolucionstyle.com/decor/artifacts/header/header.fixtures.ts
//
// THE WAYS THE HEADER IS SHOWN, for conformance and for a contact sheet: as
// it comes (the journal's own word, no date), with an entry's title and day,
// in the Revolución red, with a title long enough to wrap, with the longest
// title it is handed (the contract's 240), at the shorter measure a phone's
// width asks for, and in the two scripts that test the text engine hardest
// here (right to left, and a language with no spaces between its words).

import type { DecorFixture } from '../../kit/decor.js'
import type { HEADER_SCHEMA } from './header-decor.js'

/** 2026-12-05, half past nine in the evening (UTC): the night the cigar's
 *  look was settled. Whole seconds, as an entry keeps its time. */
export const HEADER_FIXTURE_WHEN = 1_796_506_200

export const headerFixtures: readonly DecorFixture<typeof HEADER_SCHEMA>[] = [
  { name: 'journal' },
  { name: 'entry', props: { title: 'The long afternoon robusto', when: HEADER_FIXTURE_WHEN } },
  { name: 'red ink', props: { title: 'Revolución Maduro No. 4', when: HEADER_FIXTURE_WHEN, ink: 'red' } },
  {
    name: 'long title',
    props: { title: 'A slow Sunday churchill on the terrace, after the rain, with an old friend from Santiago', when: HEADER_FIXTURE_WHEN },
  },
  {
    name: 'longest title',
    props: {
      title: 'An evening of a Revolución Maduro No. 4 on the long porch, after a supper of black beans and rice, with the rain coming in off the hills, '
        + 'the dogs asleep under the bench, and the family telling the old stories again until well past midnight',
      when: HEADER_FIXTURE_WHEN,
    },
  },
  { name: 'narrow', props: { title: 'The long afternoon robusto', when: HEADER_FIXTURE_WHEN, measure: 16 } },
  { name: 'right to left', props: { title: 'سيجار بعد الظهر الطويل', when: HEADER_FIXTURE_WHEN } },
  { name: 'no spaces', props: { title: '長い午後のロブスト、雨上がりのテラスで', when: HEADER_FIXTURE_WHEN } },
]
