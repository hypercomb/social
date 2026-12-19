// revolucionstyle.com/journal/marks/marks.fixtures.ts
//
// One entry's marks and burn time, as a fixture: what the room, the flat
// journal and the post page must all read the same (W3-R15's proof). The
// marks are held out of the form's order, one of its words is left unmarked,
// and the burn time runs past the first hour, so the rows' order, an unset
// row and the clock's figures are all tested. The words are the default
// form's (journal/offer/post-form.json).

/** An entry's marks and burn time, as the entry holds them. */
export interface MarksFixtureEntry {
  readonly ratings: Readonly<Record<string, number>>
  readonly minutes: number
}

export const MARKS_FIXTURE_ENTRY: MarksFixtureEntry = Object.freeze({
  ratings: Object.freeze({ overall: 4, draw: 3, burn: 5 }),
  minutes: 75,
})
