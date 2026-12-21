// revolucionstyle.com/decor/artifacts/ratings/ratings-marks.ts
//
// WHAT THE BOARD MARKS, AND WHERE A MARK IS KEPT: the journal's one model of
// marks (journal/marks/rating-marks.ts, W3-R15). The model moved there so the
// flat journal and the phone's post page read and set marks by the very same
// rules without importing this artifact; the board reads it through this
// file, by the names it always had. Only the board's own word is its own.
//
// IT DOES NOT TAKE THE `burn` OR `draw` WORDS (plan 9.3, W2-03). Those are
// the seals' words; a mark is held under `rating:<word>` (the model's
// `ratingDraftWord`), and the two never meet.
//
// Pure: no library, no page, no store.

export {
  RATINGS_DRAFT_PREFIX,
  draftValues,
  isMark,
  loweredMark,
  markOf,
  pressedMark,
  raisedMark,
  ratingDraftWord,
  ratingOfDraftWord,
  ratingRows,
} from '../../../journal/marks/rating-marks.js'

/** The board's own word: what it is registered and asked for by. Never an
 *  aspect's word, so it supersedes no seal. */
export const RATINGS_WORD = 'ratings'
