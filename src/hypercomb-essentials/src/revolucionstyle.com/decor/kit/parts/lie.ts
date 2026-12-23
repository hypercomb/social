// revolucionstyle.com/decor/kit/parts/lie.ts
//
// HOW A THING LIES WHERE IT WAS PUT DOWN.
//
// Nothing laid by hand is square to the table. A card dealt into a drawer, a
// card on the wall, a print in a pile and a tag on its string each lie at a
// small turn, and a little off their row. The turn is worked out from what
// the thing IS, so the same answer lies the same way every time it is dealt,
// for every reader, with nothing remembered.
//
// This is the one rule. A surface says only how far its things may turn
// (`LIE`), never how the turn is found.

/** A turn in degrees (clockwise is positive, as CSS counts) and a nudge off
 *  the row in rem. */
export interface Lie {
  readonly turn: number
  readonly nudge: number
}

/** How far a kind of thing may lie from square. */
export interface LieRange {
  /** The least it turns, either way, in degrees. Above 0, nothing lies straight. */
  readonly least: number
  /** The most it turns, either way: never so far that its words are hard to read. */
  readonly most: number
  /** The most it lies off its row, either way, in rem. */
  readonly nudge: number
  /**
   * How its identity is read. A word (an answer, a label, an id) is hashed.
   * A signature is already as mixed as a hash makes it, so its own digits
   * are read (`'digits'`): the first four for the turn, the next four for
   * the nudge. Default: hashed.
   */
  readonly by?: 'hash' | 'digits'
}

/** The ranges the journal's surfaces lie in. */
export const LIE = Object.freeze({
  /** A card dealt into a hand in a drawer: every one turned a little one way
   *  or the other, none of them straight. Named by its word. */
  hand: Object.freeze({ least: 2, most: 4.5, nudge: 0.4 }) as LieRange,
  /** A card or a print laid on a table. Named by its row's signature. */
  table: Object.freeze({ least: 0, most: 2.4, nudge: 0.5, by: 'digits' }) as LieRange,
  /** A card in a small pile: its own turn under the pile's lean. Named by
   *  its row's signature. */
  pile: Object.freeze({ least: 0, most: 1.2, nudge: 0.12, by: 'digits' }) as LieRange,
  /** A tag hanging on its string: it swings, it is never nudged. Named by
   *  its words. */
  tag: Object.freeze({ least: 0, most: 4, nudge: 0 }) as LieRange,
})

/** A number from -1 to 1 out of some bits, in steps of a thousandth. */
const unit = (bits: number): number => ((bits >>> 0) % 2001) / 1000 - 1

/** Four digits of a signature as a number from -1 to 1; 0 where they are
 *  not digits. */
const digits = (sig: string, from: number): number => {
  const value = parseInt(sig.slice(from, from + 4), 16)
  return Number.isFinite(value) ? (value / 0xffff) * 2 - 1 : 0
}

/** The two numbers a thing's identity gives: one for its turn, one for its nudge. */
function ways(key: string, by: LieRange['by']): [number, number] {
  if (by === 'digits') return [digits(key, 0), digits(key, 4)]
  let hash = 2166136261
  for (let i = 0; i < key.length; i++) { hash ^= key.charCodeAt(i); hash = Math.imul(hash, 16777619) }
  return [unit(hash), unit(hash >>> 11)]
}

const hundredth = (value: number): number => Math.round(value * 100) / 100

/** How the thing named `key` lies, within `range`. */
export function lie(key: string, range: LieRange = LIE.hand): Lie {
  const [way, off] = ways(String(key ?? ''), range.by)
  const turn = Math.sign(way || 1) * (range.least + Math.abs(way) * (range.most - range.least))
  // `+ 0`: a thing that does not turn lies at 0, never at a negative zero.
  return { turn: hundredth(turn) + 0, nudge: hundredth(off * range.nudge) + 0 }
}
