// revolucionstyle.com/decor/artifacts/seal/seal-tag.ts
//
// THE PAPER TAG A SEAL WEARS (W2-DESK, from Milestone 1, W1-MS1.20: eight
// discs in a straight row read as an icon toolbar, each told only by a
// glyph). A slip of card tucked under the seal, its word in the look's label
// type and loudest ink, in the participant's language: the seal is told by
// its word where it lies, as a stationer's box tags what lies in it. The face
// stays the die's alone (seal-decor.ts): no seal's face carries a letter in
// any language.
//
// THE TAG IS THE KIT'S (W3-R03). The slip is the one paper tag every surface
// of the journal wears (kit/parts/tag/), painted by its painter
// (`paintTag`) and laid on the kit's flat quad (`flatQuad`). This file holds
// only what is the seal's own: where the slip lies against its seal, how much
// of it the wax covers, and the seal's measure, which the kit's tag was cut
// to.
//
// THE PAPER IS ALWAYS PAPER (art direction 2.4). Before the kit, a seal's
// slip was a card in the room's own plate: in the evening lounge a dark card
// with pale words. It is now the kit's daylight manila with its word in the
// daylight loud ink in every room, as every other tag is, painted or on a
// page; only its shadow is the room's.
//
// A WORD IS NEVER SMALLER THAN THE LOOK'S SMALLEST TEXT (W2-DESK fix round,
// from its judges: tags at 3 to 7 px are clutter, not words). The word is
// always set at the tag's one size (`SEAL_TAG.font`), never shrunk to fit:
// a word too long for one line is broken onto two (the kit's `tagLines`);
// one that still does not fit is set as wide as it is, and whoever lays the
// slip decides whether there is room for it. Whether that size is 13 px or
// more on the screen is asked twice: by the maker, as the room steps
// (seal-decor.ts), and by the painter when told how big it is drawn
// (`drawn`); where it is not (`SEAL_TAG_FLOOR_PX`), no word is shown.
//
// Painted once for a word and a way of lying, and laid on a flat quad
// (seal-decor.ts `makeSeal`); every colour is the look's.

import { flatQuad } from '../../kit/parts/flat-quad.js'
import { TAG_FLOOR_PX, paintTag, type TagCover, type TagMeasure, type TagPicture } from '../../kit/parts/tag/tag-paint.js'
import { tagBreaks, tagLines } from '../../kit/parts/tag/tag.js'
import type { LatheArrays } from '../../kit/lathe.js'
import type { Look, Tier } from '../../look/journal-look.js'

/** The tag, in the seal's own units (a seal is 2.2 across, its wax about 1
 *  from its middle). */
export const SEAL_TAG = Object.freeze({
  /** Tucked under a seal in the box: where the slip's top edge lies, from
   *  the seal's middle, and how far down the wax reaches over it at the
   *  most (the puddle's edge wanders), so the word is set below that. */
  top: -0.8,
  wax: 1.12,
  /** The word's one size: the look's label type where the desk draws a seal
   *  at full size (19 to 20 px to a unit at 1440 wide, so 13 px and more).
   *  Never smaller. */
  font: 0.68,
  /** A line, in the word's size, and the paper above and below the lines. */
  line: 1.05,
  rise: 0.04,
  /** The paper either side of the word. */
  pad: 0.16,
  /** The widest a tag lies in the box (the box lays its seals this far apart
   *  and more), and beside a seal set out. */
  most: 3.6,
  beside: 4.8,
  /** How far the near end of a tag laid beside its seal runs under the wax,
   *  and where the wax's edge is from the seal's middle. */
  tuck: 0.3,
  rim: 1.04,
  /** Below the seal, clear of it, where a tag unfolds when the seal is
   *  hovered and its tag cannot lie at rest. */
  below: 1.16,
  /** How far it is turned of its own, beside its seal's turn, at the most
   *  (about four degrees); how far a tag in the box lies lower than the
   *  rest, at the most, so a row of them is never one strip; and how far
   *  one beside its seal lies off the seal's middle. */
  turn: 0.07,
  drop: 0.12,
  shift: 0.12,
  /** How much of its seal's turn a tag in the box takes: lying under the
   *  seal it settled flatter than the wax did. */
  follow: 0.25,
  /** The air kept between one slip and the next, at the least: a hairline. */
  air: 0.1,
})

/** How tall a tag in the box is with one line: what the box keeps clear
 *  under it before the next row (daylight-desk.ts, `SHELF_ROW_STEP`). */
export const SEAL_TAG_ONE_LINE = SEAL_TAG.wax + SEAL_TAG.top + SEAL_TAG.font * SEAL_TAG.line + 2 * SEAL_TAG.rise

/** The least a tag's word is shown at on the screen, in CSS pixels: the
 *  look's smallest text. Below it, no word is shown. */
export const SEAL_TAG_FLOOR_PX = TAG_FLOOR_PX

/** The word a tag carries: the seal's name as the scene says it in the
 *  participant's language, or, where nobody has the word yet (the scene
 *  answers the key itself, or nothing), the seal's own English. */
export const sealTagWord = (said: string, key: string, english: string): string =>
  said && said !== key ? said : english

/** How many canvas pixels a seal's unit is painted at on its tag, by tier:
 *  about twice what the widest desk draws a unit at (some 25 px at 1920
 *  wide), so the word stays sharp and the slip weighs little. */
export const SEAL_TAG_PX: Readonly<Record<Tier, number>> = { high: 48, mid: 40, low: 32 }
/** The room its picture keeps round the slip for the slip's own shadow,
 *  in seal units: a little on the right and below (away from the key), a
 *  hair above and to the left. */
export const SEAL_TAG_SHADOW = Object.freeze({ far: 0.14, near: 0.04 })

/** The seal's measure of the kit's tag: its one size, its lines, its paper,
 *  its cut corners. A seal's tag carries no hole: it is tucked, not hung. */
const SEAL_MEASURE: TagMeasure = Object.freeze({
  font: SEAL_TAG.font, line: SEAL_TAG.line, rise: SEAL_TAG.rise, pad: SEAL_TAG.pad,
  corner: 0.12, note: 0.72, mark: 0.085, shadow: SEAL_TAG_SHADOW,
})

/** Where a word of a script that hyphenates may be broken (the kit's tag's rule). */
export const sealTagBreaks = tagBreaks
/** A word in lines no wider than a room (the kit's tag's rule). */
export const sealTagLines = tagLines

// ── its picture ───────────────────────────────────────────────────────

/** How a slip lies against its seal: under it, its top edge tucked under
 *  the wax (in the box); beside it, one end tucked under the wax (set
 *  out); or loose, clear of it (unfolded on a hover). */
export type SealTagLie = 'tucked' | 'left' | 'right' | 'loose'

/** A tag's picture, and its slip's measure (the kit's). */
export type SealTagPicture = TagPicture

/** How a tag is painted: `px` canvas pixels to a seal's unit (`SEAL_TAG_PX`),
 *  how it lies, the widest its word is set to if it can be, the seed its
 *  rough edge wanders by, and how many CSS pixels a seal's unit is drawn
 *  across where it will lie, if that is known. */
export interface SealTagPaint {
  readonly px: number
  readonly lie?: SealTagLie
  readonly most?: number
  readonly seed?: number
  readonly drawn?: number
}

/** What of the slip the wax lies over, as it lies: its top edge (tucked), or
 *  the end that runs under the seal (beside it). */
const coverOf = (lie: SealTagLie): TagCover =>
  lie === 'tucked' ? { top: SEAL_TAG.wax + SEAL_TAG.top }
    : lie === 'left' ? { right: SEAL_TAG.tuck }
      : lie === 'right' ? { left: SEAL_TAG.tuck }
        : {}

/**
 * Paint a seal's tag for a word, lying as `lie` says, no wider than `most`
 * if its word can be set so: the kit's paper tag with no mark, its word in
 * the look's label type in the part of the slip the wax does not cover.
 * Null where there is nothing to paint with, and where it would be drawn too
 * small to read; no slip without its word.
 */
export function paintSealTag(word: string, look: Look, options: SealTagPaint): SealTagPicture | null {
  const { px, lie = 'tucked', most = SEAL_TAG.most, seed = 1, drawn } = options
  return paintTag({ words: word, mark: 'none', cut: 'cut' }, look, {
    px, measure: SEAL_MEASURE, most, cover: coverOf(lie), type: 'label', seed, ...(drawn === undefined ? {} : { drawn }),
  })
}

/** A flat quad facing +Z, `w` by `h`, its picture upright: what a tag is
 *  laid on (the kit's flat quad). */
export const sealTagArrays = (w: number, h: number): LatheArrays => flatQuad(w, h)

/**
 * Where a tag's slip lies from its seal's middle, in the seal's units, as it
 * lies: tucked under the seal, its top edge under the wax (`off` lower);
 * beside it, on the left or the right, its near end under the wax (`off`
 * up or down); loose, clear below it.
 */
export function tagMiddle(lie: SealTagLie, slip: number, tall: number, off = 0): { x: number; y: number } {
  if (lie === 'tucked') return { x: 0, y: SEAL_TAG.top - Math.abs(off) - tall / 2 }
  if (lie === 'loose') return { x: 0, y: -SEAL_TAG.below - tall / 2 }
  const near = SEAL_TAG.rim - SEAL_TAG.tuck
  return { x: lie === 'left' ? -near - slip / 2 : near + slip / 2, y: off }
}
