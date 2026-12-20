// revolucionstyle.com/journal/wall/wall-table.ts
//
// THE TABLE THE ENTRY CARDS LIE ON (W3-R12): the wall's and a published
// door's, one table drawn once. The door is not the wall written again: it is
// this table with the door's words, its pictures and its one act (open the
// entry), and without the wall's (hide, choose sources). wall-view.ts and
// door/door-face-view.ts each say what to show; everything drawn is here.
//
// A table of entries you lift and turn over, not a grid (documentation/
// journal-art-direction.md, section 1). The table is a linen-covered board in
// the window's light (look/surfaces.ts `CLOTH`). Each smoke is the entry's
// card (wall-card.ts, the kit's card): the cards of one cigar lie in a PILE,
// slid one over the next so each shows its words, under the cigar's BAND
// (the band part's maker's band, its name and counts on the cartouche).
//
//   - Cards are dealt onto the table as they arrive, each from the upper left
//     to its own small turn (the same for every reader of the same row). Only
//     a card not seen before is dealt; a redraw leaves the table as it lies.
//   - Under the pointer a card is picked up (the kit's card: it rises,
//     straightens, tips toward the pointer, its shadow lengthens).
//   - Pressed (a click, a tap, Enter or Space) it turns over and the pile
//     opens under it: its back says who signed it, the cigar, the day in a
//     postmark and where it was offered; the whole back is the press that
//     turns it face up, and Escape does too. One card is turned at a time.
//     What can be done with it hangs from its foot while it is turned, on
//     the kit's paper tags (decor/kit/parts/tag/), tucked under the card
//     with the act written on each, each tag pressed as a whole: open the
//     entry (a door that can), or lay it face down for every reader of a
//     pool this reader opened (the wall), sealed with a drop of wax and
//     saying in visible words what that does.
//   - HIDE IS LAYING THE CARD FACE DOWN: it stays where it lay, back up, flat
//     to the cloth, stamped, with one press to turn it face up again.
//   - Under a band, each card's face prints its day: the band says the cigar
//     (wall-card.ts `banded`).
//   - A cover still sits in the card's window at the still's own shape, whole
//     (decor/kit/still.ts `STILL_CARD`, four wide by five tall), asked for
//     only when its card comes near the window (`want`).
//   - Nothing to show and every source answered: one pinned card of ruled
//     paper inviting the first entry, pressed as a whole where an entry can
//     be begun. A source that did not answer is a pinned slip sealed in wax,
//     pressed as a whole to try again; then the table is never called empty.
//   - Reduced motion: nothing is dealt, travels or tilts; a card turning over
//     is a cross-fade.
//
// A count is said only above zero; nothing is cut (a long name wraps, and the
// part of a card a pile covers holds no words); focus is always visible and
// never lost (a redraw puts it back where it was, or on the nearest thing
// still there); anything pressed is at least 2.75rem each way; every colour
// is a role of the look laid in the look's recipes.
//
// Framework-free DOM: it owns its own listeners and nothing else.

import { CARD_CLASS, cardSheet, leanCards, type PageCard } from '../../decor/kit/parts/card/card.js'
import { makerBandStyle } from '../../decor/kit/parts/band/band.js'
import { veil } from '../../decor/kit/parts/colour-mix.js'
import { TAG_NOTE_CLASS, dressTag, tagDrop, tagSheet } from '../../decor/kit/parts/tag/tag-page.js'
import { makeWaxArt } from '../../decor/kit/parts/wax/wax-page.js'
import {
  EASE, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE,
  easeCss, focusRing, focusRingCased, fontOf, lookVar, lookVars, rem, type LookToken, type TypeStyle,
} from '../../decor/look/journal-look.js'
import { BRASS_HEAD, CLOTH, FIBRE, WAX_OUTLINE, lift, paper, printed, ruled, rulePitch, waxDrop } from '../../decor/look/surfaces.js'
import { ENTRY_CARD, ENTRY_CARD_CSS, entryBand, entryCard, entryCigar, wallCountWords, type WallSay } from './wall-card.js'
import type { WallCard, WallGroup } from './wall-read.js'
import { flavourOf } from '../../wheel/flavor-data.js'
import { flavourTag, flavourWheelMark } from '../../wheel/flavour-tag.js'
import { WHEEL_GROUND } from '../../wheel/flavour-wheel-hold.js'

export const JOURNAL_WALL_STYLE_ID = 'hc-journal-wall-style'

/** What the table shows, every word already said. */
export interface EntryTableState {
  readonly groups: readonly WallGroup[]
  readonly loading: boolean
  readonly lead: string
  /** The head's tally, '' for none. */
  readonly total: string
  /** What did not answer, '' for nothing. */
  readonly trouble: string
  /** The empty table's card; null where the table must not be called empty. `invite: false`: it is not pressed to begin an entry (nothing shows under a filter). */
  readonly note: { readonly title: string; readonly body: string; readonly invite?: boolean } | null
  /** One sentence after an act, '' for none. */
  readonly said?: string
  readonly undoable?: boolean
  readonly hiding?: ReadonlySet<string>
  /** The card lying face down, by signature: counted nowhere. */
  readonly facedown?: string
  /** The pictures known, by cover signature. */
  readonly pictures?: ReadonlyMap<string, string>
  /** The flavours chosen on the wheel as the table's filter, as stored: shown as the wheel's tags under the head. */
  readonly flavours?: readonly string[]
  /** A wheel is there to choose flavours on: only then is the head's small wheel offered. */
  readonly flavourable?: boolean
  /** What the flavour filter says, '' for nothing: read beside its tags. */
  readonly tasted?: string
}

/** What the table can do. Each is offered only where it is given. */
export interface EntryTableActions {
  close?(): void
  sources?(): void
  retry?(): void
  undo?(): void
  write?(): void
  hide?(card: WallCard): void
  open?(card: WallCard): void
  /** Can this card be opened here: where it answers false, `open` is not offered on it. */
  openable?(card: WallCard): boolean
  want?(card: WallCard): void
  /** Open the flavour wheel as the table's filter, rising from the press. */
  flavour?(from: HTMLElement): void
  /** Take one flavour out of the filter. */
  unflavour?(stored: string): void
}

export interface EntryTableHandle {
  readonly element: HTMLElement
  update(state: EntryTableState): void
  picture(cover: string, url: string): void
  missing(cover: string): void
  /** Set the stamp out in the head (journal/post/stamp-page.ts, W3-R17), or take it away (null). The element is the caller's. */
  stamp(element: HTMLElement | null): void
  dispose(): void
}

// ── the sheet ─────────────────────────────────────────────────────────

const R = ENTRY_CARD
const C = CARD_CLASS
const v = (token: LookToken): string => lookVar(token)
const PRESS = `font:${fontOf('control')};min-width:${rem(TOUCH_MIN_REM)};min-height:${rem(TOUCH_MIN_REM)};cursor:pointer;`
const ARRIVE = easeCss(EASE.arrive)
const STATE = `${MOTION.state}ms ${ARRIVE}`
/** A sheet in the window's light, with its fibre. */
const SHEET = `${FIBRE},${paper('sheet')}`
/** The frame printed inside a sheet's edge, past a margin of plate. Printed, not a boundary. */
const FRAME = printed(0.3125)
/** The frame of a tab that is pressed: gilt, so the press holds its edge on paper. */
const TAB = printed(0.1875, 'gilt')
/** A brass head through the paper into the table. */
const PIN = `content:'';position:absolute;top:${rem(SPACE.sm)};left:50%;width:${rem(0.625)};height:${rem(0.625)};margin-left:${rem(-0.3125)};`
  + `border-radius:${RADIUS.round};background-image:${BRASS_HEAD};box-shadow:${rem(0.0625)} ${rem(0.125)} ${rem(0.125)} ${veil(v('shadow'), 35)};`
/** A postmark's rings: gilt, paper, gilt. */
const POSTMARK = `inset 0 0 0 ${rem(0.125)} ${v('gilt')},inset 0 0 0 ${rem(0.3125)} ${v('plate')},inset 0 0 0 ${rem(0.375)} ${v('gilt')}`
/** Small words on paper: written darker and a little heavier than the caption, to hold 4.5 on the still. */
const SMALL: TypeStyle = { ...TYPE.caption, weight: 500 }
/** A name signed on the back: the hand, smaller than the sheet's. */
const SIGNED: TypeStyle = { ...TYPE.hand, size: 1.125, line: 1.5, tracking: 0.03 }
/** The day stamped in a postmark. */
const STAMPED: TypeStyle = { ...TYPE.caption, italic: false, weight: 600, line: 1.25 }
/** How much of each card's foot holds no words, and how much of it the card after covers. */
const TAIL = 3.25
const TUCK = 2.5
/** A cover still's own shape, four wide by five tall (decor/kit/still.ts
 *  `STILL_CARD`, 480 by 600; the spec holds them the same): its window is
 *  cut to it, so the still is shown whole, never sliced. */
export const STILL_SHAPE = '4/5'
/** How wide a still is printed on a card at the most, in rem: a photograph
 *  mounted on the card, the card's own paper round it. */
const STILL_WIDE = 14
/** The small wheel on the head card, across, in rem: a thing to take hold of, never under the touch minimum. */
const TASTE_DISC = 3
/** How far the small wheel leans toward the pointer at the most, in degrees. */
const TASTE_LEAN = 14
/** How far the act tags hanging from a turned card are tucked under its foot. */
const TAG_TUCK = SPACE.md
/** An act, written on its tag in the hand. */
const ACT: TypeStyle = { ...TYPE.hand, size: 1.0625, line: 1.35, tracking: 0.03 }
/** Ruled paper under the invitation's words: a reading's pitch, every rule
 *  under a line. Each rule is laid two hairs deep: the card lies turned a
 *  little, and one hair turned breaks into steps on a screen of one pixel to
 *  the hair. Both hairs are laid a hair up from the foot (`NOTE_RULES_AT`):
 *  laid from the words' top edge, the ruling starts on the rule of the line
 *  above the first, and turned, that rule shows there in dashes. */
const NOTE_PITCH = rulePitch('lead')
const NOTE_RULES_AT = `background-position:0 ${rem(-SPACE.hair)},0 ${rem(-2 * SPACE.hair)};`

const STYLE = `
.${R}{position:absolute;inset:0;overflow:auto;box-sizing:border-box;
  background-color:${v('ground')};background-image:${CLOTH};
  color:${v('inkPlain')};font:${fontOf('body')};
  padding:${rem(SPACE.xl)} ${rem(SPACE.xl)} ${rem(SPACE.xxxl)};--sway:1;}
.${R} *{box-sizing:border-box;}
.${R}:focus-visible{${focusRing()};outline-offset:${rem(-SPACE.xs)};}
.${R}-head{display:flex;flex-wrap:wrap;align-items:flex-start;gap:${rem(SPACE.md)} ${rem(SPACE.lg)};max-width:80rem;margin:0 auto ${rem(SPACE.xl)};}
.${R}-heading{position:relative;flex:0 1 34rem;min-width:0;padding:${rem(SPACE.lg)} ${rem(SPACE.xl)} ${rem(SPACE.md)};
  border-radius:${RADIUS.card};background-color:${v('plate')};background-image:${SHEET};box-shadow:${FRAME},${lift('rest')};
  transform:rotate(calc(-0.7deg * var(--sway)));}
.${R}-heading::before,.${R}-note::before,.${R}-slip::before{${PIN}}
.${R}-title{margin:0;font:${fontOf('header')};color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-lead{margin:${rem(SPACE.xs)} 0 0;font:${fontOf(SMALL)};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-total{margin:${rem(SPACE.sm)} 0 0;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('inkPlain')};}
.${R}-total:empty{display:none;}
.${R}-foot{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.xs)} ${rem(SPACE.md)};margin:${rem(SPACE.sm)} 0 0;}
.${R}-foot>.${R}-total{margin:0;}
.${R}-taste{--hc-flavour-mark:${rem(TASTE_DISC)};appearance:none;display:inline-flex;align-items:center;gap:${rem(SPACE.sm)};min-width:${rem(TOUCH_MIN_REM)};min-height:${rem(TOUCH_MIN_REM)};
  margin:0 ${rem(-SPACE.sm)} 0 auto;padding:${rem(SPACE.xs)} ${rem(SPACE.sm)} ${rem(SPACE.xs)} ${rem(SPACE.xs)};border:0;border-radius:${rem(TASTE_DISC)};background:transparent;
  color:${v('inkPlain')};font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;text-align:start;cursor:pointer;-webkit-tap-highlight-color:transparent;}
.${R}-taste[hidden]{display:none;}
.${R}-taste>.hc-flavour-wheel-mark{transform:perspective(10rem) rotateX(var(--tilt-x,0deg)) rotateY(var(--tilt-y,0deg));transition:transform ${MOTION.settle}ms ${ARRIVE};}
@media (hover:hover){.${R}-taste:hover>.hc-flavour-wheel-mark{transform:perspective(10rem) translateY(${rem(-SPACE.xs)}) rotateX(var(--tilt-x,0deg)) rotateY(var(--tilt-y,0deg)) rotate(-18deg);}}
.${R}-taste:focus-visible>.hc-flavour-wheel-mark{transform:translateY(${rem(-SPACE.xs)}) rotate(-18deg);}
.${R}-taste:active>.hc-flavour-wheel-mark{transform:rotate(-30deg) scale(0.96);transition-duration:${MOTION.state}ms;}

.${R}-taste:focus-visible{${focusRingCased()};}
.${R}-taste-words{overflow-wrap:anywhere;}
/* The stamp stands at the foot of the head, level with the title card's foot; its card turns up over the table as a layer (z above the cards), so a press never moves the table. */
.${R}-posting{position:relative;z-index:40;flex:0 1 26rem;min-width:0;align-self:flex-end;}
.${R}-posting[hidden]{display:none;}
.${R}-marks{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.sm)};margin-inline-start:auto;padding-top:${rem(SPACE.xs)};}
.${R}-mark,.${R}-press{${PRESS}display:inline-flex;align-items:center;justify-content:center;gap:${rem(SPACE.sm)};padding:0 ${rem(SPACE.lg)};border:0;border-radius:${RADIUS.control};
  background-color:${v('plate')};background-image:${paper('sheet')};box-shadow:${TAB},${lift('rest')};color:${v('inkLoud')};text-align:center;
  transition:transform ${STATE},box-shadow ${STATE},background-color ${STATE};}
.${R}-mark:hover,.${R}-press:hover{transform:translateY(${rem(-0.125)});box-shadow:${TAB},${lift('lifted')};}
.${R}-mark:active,.${R}-press:active{transform:none;box-shadow:${TAB},${lift('contact')};}
.${R}-mark:focus-visible,.${R}-press:focus-visible{${focusRingCased(undefined, lift('lifted'))};}
.${R}-close::before{content:'\\2715';font-weight:600;}
.${R}-press[aria-disabled="true"]{cursor:progress;color:${v('inkQuiet')};background-color:${v('sunk')};background-image:none;transform:none;box-shadow:${TAB},${lift('contact')};}
.${R}-quiet{${PRESS}display:inline-flex;align-items:center;justify-content:center;margin:${rem(SPACE.xs)} 0 0;padding:0 ${rem(SPACE.md)};
  border:0;border-radius:${RADIUS.control};background:transparent;font:${fontOf(SMALL)};color:${v('inkPlain')};
  text-decoration:underline ${rem(SPACE.hair)} ${v('hairline')};text-underline-offset:${rem(0.25)};}
.${R}-quiet:focus-visible{${focusRingCased()};}
.${R}-notice{max-width:80rem;margin:0 auto ${rem(SPACE.lg)};display:flex;flex-direction:column;align-items:center;gap:${rem(SPACE.md)};}
.${R}-notice[hidden],.${R}-said-row[hidden],.${R}-slip[hidden]{display:none;}
.${R}-said-row{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.xs)} ${rem(SPACE.md)};max-width:100%;
  padding:${rem(SPACE.sm)} ${rem(SPACE.sm)} ${rem(SPACE.sm)} ${rem(SPACE.lg)};border-radius:${RADIUS.control};
  background-color:${v('plate')};background-image:${paper('sheet')};box-shadow:${lift('rest')};transform:rotate(calc(0.4deg * var(--sway)));}
.${R}-said{margin:0;font:${fontOf('control')};color:${v('inkLoud')};}
.${R}-said:focus-visible{${focusRingCased()};}
.${R}-pressable{cursor:pointer;transition:transform ${MOTION.settle}ms ${ARRIVE},box-shadow ${STATE};}
.${R}-pressable:hover,.${R}-pressable:focus-within{transform:translateY(${rem(-0.25)}) rotate(calc(var(--lean,0deg) * var(--sway)));box-shadow:${FRAME},${lift('lifted')};transition-duration:${MOTION.state}ms;}
.${R}-pressable:active{transform:rotate(calc(var(--lean,0deg) * var(--sway)));box-shadow:${FRAME},${lift('contact')};}
.${R}-slip{--lean:0.5deg;position:relative;max-width:34rem;padding:${rem(SPACE.xl)} ${rem(SPACE.xl)} ${rem(SPACE.sm)};text-align:center;
  border-radius:${RADIUS.card};background-color:${v('plate')};background-image:${SHEET};box-shadow:${FRAME},${lift('rest')};
  transform:rotate(calc(var(--lean) * var(--sway)));}
.${R}-trouble{margin:0;display:flex;align-items:flex-start;justify-content:center;gap:${rem(SPACE.md)};text-align:start;font:${fontOf('lead')};color:${v('inkLoud')};}
.${R}-trouble-text{overflow-wrap:anywhere;}
.${R}-wax{flex:none;width:${rem(1.25)};height:${rem(1.25)};margin-top:${rem(0.25)};border-radius:${WAX_OUTLINE};background-image:${waxDrop('drop')};
  box-shadow:${rem(0.0625)} ${rem(0.125)} ${rem(0.1875)} ${veil(v('shadow'), 40)},inset 0 0 0 ${rem(0.1875)} ${veil(v('nameRed'), 60)};}
.${R}-loading{margin:${rem(SPACE.lg)} auto 0;max-width:80rem;font:${fontOf(SMALL)};color:${v('inkPlain')};}
.${R}-loading:empty{display:none;}
.${R}-groups{max-width:80rem;margin:0 auto;padding-top:${rem(SPACE.md)};display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:center;gap:${rem(SPACE.xxxl)} ${rem(SPACE.xxl)};}
.${R}-group{position:relative;flex:1 1 17rem;min-width:0;max-width:min(100%,22rem);}
.${R}-group-head{z-index:30;margin:0 ${rem(-SPACE.md)} ${rem(-1.25)};transform:rotate(calc(-1deg * var(--sway)));transform-origin:50% 50%;}
.${R}-group-name[data-unnamed]{font-style:italic;}
.${R}-group-name[data-folded]{text-transform:capitalize;}
.${R}-pile{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;--tail:${rem(TAIL)};--tuck:${rem(TUCK)};}
.${R}-place{position:relative;min-width:0;}
.${R}-place+.${R}-place{margin-top:calc(-1 * var(--tuck));transition:margin-top ${MOTION.settle}ms ${ARRIVE};}
.${R}-place.is-open+.${R}-place,.${R}-place.is-down+.${R}-place{margin-top:${rem(SPACE.md)};}
.${R}-place:hover,.${R}-place:focus-within{z-index:20;}
.${R}-place.is-open{z-index:21;}
.${R}-card{position:relative;z-index:1;display:block;width:100%;}
.${R}-card.is-new{animation:${R}-deal ${MOTION.depth}ms ${ARRIVE} backwards;animation-delay:calc(var(--deal,0) * 60ms + 80ms);}
.${R}-group.is-new .${R}-group-head{animation:${R}-band ${MOTION.depth}ms ${ARRIVE} backwards;}
.${R}-card.is-laying{animation:${R}-lay ${MOTION.depth}ms ${ARRIVE} backwards;}
.${R}-pile .${R}-face{display:flex;width:100%;padding-bottom:var(--tail);}
.${R}-place:first-child .${R}-face{padding-top:${rem(SPACE.xl + SPACE.sm)};}
.${R}-place:first-child .${C}-back{padding-top:${rem(SPACE.xl + SPACE.xs)};}
.${R}-face[data-size="full"] .${C}-window{flex:0 0 min(100%,${rem(STILL_WIDE)});width:min(100%,${rem(STILL_WIDE)});height:auto;aspect-ratio:${STILL_SHAPE};
  margin-inline:calc((100% - min(100%,${rem(STILL_WIDE)})) / 2);background-size:cover;background-position:50% 50%;}
.${R}-place.is-words .${C}-window{display:none;}
.${R}-place .${R}-face[data-turns]{padding-bottom:${rem(TAIL)};}
.${R}-hint{position:absolute;inset-inline-start:${rem(SPACE.lg + SPACE.xs)};inset-inline-end:${rem(SPACE.lg)};bottom:${rem(SPACE.md)};
  font:${fontOf(SMALL)};color:${v('inkLoud')};opacity:0;transition:opacity ${STATE};}
.${R}-face:hover .${R}-hint,.${R}-face:focus-visible .${R}-hint,.${R}-place:last-child .${R}-hint{opacity:1;}
@media (hover:none){.${R}-hint{opacity:1;}}
.${R}-card.is-turned .${C}-back{position:relative;inset:auto;min-height:${rem(11.5)};}
.${R}-card.is-turned .${C}-front{position:absolute;inset:0 0 auto 0;}
.${R} .${C}-back{align-items:center;justify-content:center;gap:${rem(SPACE.xs)};padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.md)};text-align:center;}
.${R}-back-sign{font:${fontOf(SIGNED)};letter-spacing:${SIGNED.tracking ?? 0}em;color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-back-sign:empty{display:none;}
.${R}-back-name{font:${fontOf('lead')};font-weight:600;color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-back-cigar{font:${fontOf(SMALL)};font-style:normal;color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-back-cigar:empty{display:none;}
.${R}-postmark{display:grid;place-items:center;align-content:center;gap:${rem(0.125)};width:${rem(7.5)};height:${rem(7.5)};margin:${rem(SPACE.sm)} 0 ${rem(SPACE.xs)};
  padding:${rem(SPACE.md)};border-radius:${RADIUS.round};box-shadow:${POSTMARK};transform:rotate(calc(-9deg * var(--sway)));}
.${R}-postmark:empty{display:none;}
.${R}-postmark-day{font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('inkLoud')};}
.${R}-postmark-date{font:${fontOf(STAMPED)};color:${v('inkLoud')};}
.${R}-postmark-year{font:${fontOf('label')};letter-spacing:0.12rem;color:${v('inkLoud')};}
.${R}-back-where{font:${fontOf(SMALL)};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-back-flavours{display:flex;flex-wrap:wrap;justify-content:center;gap:${rem(SPACE.xs)} ${rem(SPACE.sm)};max-width:100%;margin:${rem(SPACE.xs)} 0 0;}
.${R}-back-flavours .hc-journal-tag{min-height:auto;padding-block:${rem(SPACE.hair * 2)};font:${fontOf(SMALL)};}
.${R}-tasting{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.sm)} ${rem(SPACE.md)};max-width:80rem;margin:${rem(-SPACE.md)} auto ${rem(SPACE.xl)};}
.${R}-tasting[hidden]{display:none;}
.${R}-tasted{margin:0;font:${fontOf(SMALL)};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-tasted:empty{display:none;}
.${R}-tasted-tags{display:flex;flex-wrap:wrap;gap:${rem(SPACE.sm)} ${rem(SPACE.md)};margin:0;padding:0;list-style:none;}

.${R}-back-hint{align-self:flex-end;margin-top:${rem(SPACE.xs)};font:${fontOf(SMALL)};color:${v('inkPlain')};text-decoration:underline ${rem(SPACE.hair)} ${v('hairline')};text-underline-offset:${rem(0.25)};}
.${R}-card.is-down .${R}-back-hint{display:none;}
.${R}-card.is-down .${C}-back{cursor:default;box-shadow:inset 0 0 0 ${rem(SPACE.hair)} ${veil(v('gilt'), 45)},${lift('contact')};}
.${R}-stamp{display:inline-block;max-width:100%;margin:0 0 ${rem(SPACE.xs)};padding:${rem(SPACE.xs)} ${rem(SPACE.md)};
  border:${rem(0.125)} solid ${v('nameRed')};border-radius:${RADIUS.control};background-color:${v('plate')};
  font:${fontOf('label')};font-style:normal;letter-spacing:0.05rem;text-transform:uppercase;color:${v('nameRed')};overflow-wrap:anywhere;transform:rotate(-3deg);}
.${R}-acts{position:relative;z-index:0;display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:flex-end;gap:${rem(SPACE.sm)} ${rem(SPACE.md)};
  margin:${rem(-TAG_TUCK)} ${rem(SPACE.lg)} 0;padding:0;}
.${R}-place:not(.is-open):not(.is-down) .${R}-acts,.${R}-acts:empty{display:none;}
.${R}-act{min-height:${rem(TOUCH_MIN_REM + TAG_TUCK)};max-width:min(100%,18rem);padding-top:${rem(SPACE.xs + TAG_TUCK)};padding-bottom:${rem(SPACE.sm)};cursor:pointer;}
.${R}-act-press{appearance:none;display:block;margin:0;padding:0;border:0;border-radius:0;background:none;color:inherit;font:${fontOf(ACT)};letter-spacing:${ACT.tracking ?? 0}em;text-align:start;overflow-wrap:anywhere;cursor:inherit;}
.${R}-act-press:focus{outline:none;}
.${R}-act-press:focus-visible{${focusRing()};}
.${R}-act:has(.${R}-act-press:focus-visible){${focusRingCased(undefined, lift('lifted'))};}
.${R}-act:has(.${R}-act-press:focus-visible) .${R}-act-press:focus-visible{outline:none;}
@media (hover:hover){.${R}-act:not(:has([aria-disabled="true"])):hover{--hc-tag-rise:-${rem(SPACE.xs)};filter:${tagDrop('lifted')};}}
.${R}-act:not(:has([aria-disabled="true"])):active{--hc-tag-rise:0rem;filter:${tagDrop('contact')};}
.${R}-act:has([aria-disabled="true"]){cursor:default;}
.${R}-act:has([aria-disabled="true"]) .${R}-act-press{color:${v('inkPlain')};}
.${R}-acts-note{display:block;max-width:15rem;margin:0;overflow-wrap:anywhere;}
.${R}-act-hide{padding-inline-end:${rem(SPACE.xxl + SPACE.xs)};}
.${R}-act-wax{position:absolute;z-index:1;inset-inline-end:${rem(SPACE.sm)};bottom:${rem(SPACE.sm)};width:${rem(1.75)};height:${rem(1.75)};pointer-events:none;}
.${R}-note{--lean:-0.8deg;position:relative;max-width:34rem;margin:${rem(SPACE.xxl)} auto 0;padding:${rem(SPACE.xxl)} ${rem(SPACE.xl)} ${rem(SPACE.xl)};text-align:center;
  border-radius:${RADIUS.card};background-color:${v('plate')};background-image:${SHEET};
  box-shadow:${FRAME},${lift('rest')};transform:rotate(calc(var(--lean) * var(--sway)));}

.${R}-note.${R}-pressable{padding-bottom:${rem(SPACE.md)};}
.${R}-note::before{top:${rem(SPACE.md)};}
.${R}-note-title{margin:0 0 ${rem(SPACE.sm)};font:${fontOf('title')};color:${v('inkLoud')};}
.${R}-note-title::before{content:'\\2712';display:block;margin-bottom:${rem(SPACE.xs)};font:${fontOf('title')};color:${v('inkPlain')};}
.${R}-note-body{margin:0;font:${fontOf('lead')};color:${v('inkPlain')};overflow-wrap:anywhere;
  background-image:${ruled(NOTE_PITCH, 'faint')},${ruled(NOTE_PITCH, 'faint')};${NOTE_RULES_AT}}
.${R}-note .${R}-quiet{margin-top:${rem(SPACE.md)};}
@keyframes ${R}-deal{from{opacity:0;transform:translate(${rem(-1.25)},${rem(-2.25)}) rotate(-8deg);}}
@keyframes ${R}-band{from{opacity:0;transform:translateY(${rem(-0.75)}) rotate(-3deg) scaleX(0.94);}}
@keyframes ${R}-lay{from{transform:translateY(${rem(-0.75)});}}
@keyframes ${R}-fade{from{opacity:0;}}
@media (max-width:30rem){
  .${R}{padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.xxl)};--sway:0.5;}
  .${R}-heading{padding:${rem(SPACE.md)} ${rem(SPACE.lg)} ${rem(SPACE.sm)};}
  .${R}-title{font:${fontOf('title')};}
  .${R}-group{flex-basis:100%;}
  .${R}-group-head{margin-inline:${rem(-SPACE.sm)};}
  .${R}-slip,.${R}-note{padding-inline:${rem(SPACE.lg)};}
}
@media (prefers-reduced-motion:reduce){
  .${R}-card.is-new,.${R}-group.is-new .${R}-group-head,.${R}-card.is-laying{animation:${R}-fade ${MOTION.state}ms linear backwards;animation-delay:0ms;}
  .${R}-place+.${R}-place{transition:none;}
  .${R}-pressable,.${R}-pressable:hover,.${R}-pressable:focus-within,.${R}-pressable:active{transform:rotate(calc(var(--lean,0deg) * var(--sway)));transition:box-shadow ${STATE};}
  .${R}-mark:hover,.${R}-press:hover{transform:none;}
  .${R}-taste>.hc-flavour-wheel-mark,.${R}-taste:hover>.hc-flavour-wheel-mark,.${R}-taste:focus-visible>.hc-flavour-wheel-mark,.${R}-taste:active>.hc-flavour-wheel-mark{transform:none;transition:none;}
}
${ENTRY_CARD_CSS}
${makerBandStyle()}
`

/** The table's sheet, for a still or a spec to read: the entry card's and the band part's looks included. */
export const WALL_CSS = STYLE

/** Put the table's sheet in the document once, after the card's and the tag's own (which it dresses further). */
export function ensureWallStyle(doc: Document = document): void {
  if (doc.getElementById(JOURNAL_WALL_STYLE_ID)) return
  cardSheet(doc.head)
  tagSheet(doc)
  const style = doc.createElement('style')
  style.id = JOURNAL_WALL_STYLE_ID
  style.textContent = STYLE
  doc.head.appendChild(style)
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

const button = (className: string, text: string, part: string): HTMLButtonElement => {
  const node = make('button', className, text)
  node.type = 'button'
  node.dataset['part'] = part
  return node
}

/** A thing pressed as a whole: a click anywhere on it does `act`. */
const pressable = (box: HTMLElement, act: () => void): void => {
  box.classList.add(`${R}-pressable`)
  box.addEventListener('click', () => act())
}

/** Whether a node cannot be reached: it or a holder of it is inert or hidden. */
const unreachable = (node: Element | null): boolean => {
  for (let at: Element | null = node; at; at = at.parentElement) {
    if ((at as HTMLElement).inert === true || at.hasAttribute('inert') || at.hasAttribute('hidden')) return true
  }
  return false
}

/** One card on the table, and what it was dealt from. */
interface Laid {
  readonly row: WallCard
  readonly card: PageCard
  readonly place: HTMLLIElement
  readonly acts: HTMLElement
  readonly down: boolean
}

/** Where focus was before a redraw: on a card (which part of it), or on one of the table's own controls. */
interface Held { readonly sig?: string; readonly part: string; readonly order: readonly string[] }

let described = 0

/**
 * The table as an element. `update` draws it again from what it is handed;
 * `picture` lays a cover that arrived on every card that names it, in place;
 * `missing` lays those cards as cards of words; `dispose` takes its
 * listeners off. Escape, or the close mark, asks to close.
 */
export function entryTable(
  head: { readonly title: string; readonly label: string; readonly door?: boolean },
  actions: EntryTableActions,
  say: WallSay,
): EntryTableHandle {
  ensureWallStyle()
  const root = make('section', head.door ? `${R} hc-journal-door` : R)
  root.setAttribute('style', `${lookVars()};font-size:1rem;`)
  root.setAttribute('aria-label', head.label)
  root.setAttribute('data-consumes-wheel', '')
  // Set aside under the flavour wheel while it is up over the table.
  root.setAttribute(WHEEL_GROUND, '')
  root.tabIndex = -1

  const top = make('header', `${R}-head`)
  const heading = make('div', `${R}-heading`)
  const lead = make('p', `${R}-lead`)
  const total = make('p', `${R}-total`)
  heading.append(make('h1', `${R}-title`, head.title), lead)
  // The small wheel, set on the head card's foot beside its tally: the way
  // into the one wheel as the table's flavour filter (W3-R16). Not a button
  // in the head's row: the disc itself is what is taken hold of (lifting and
  // leaning toward the pointer, turning as it is pressed), its words printed
  // beside it on the card; the whole wheel rises out of it.
  let flavourMark: HTMLButtonElement | null = null
  if (actions.flavour) {
    const foot = make('div', `${R}-foot`)
    const mark = button(`${R}-taste`, '', 'flavour')
    const disc = flavourWheelMark(document)
    mark.append(disc, make('span', `${R}-taste-words`, say('journal.wall.flavour.filter')))
    mark.setAttribute('aria-haspopup', 'dialog')
    mark.hidden = true
    mark.addEventListener('click', () => actions.flavour?.(mark))
    mark.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return
      const box = disc.getBoundingClientRect()
      if (!(box.width > 0)) return
      const clamp = (value: number): number => Math.max(-1, Math.min(1, value))
      disc.style.setProperty('--tilt-y', `${(clamp((event.clientX - box.left) / box.width * 2 - 1) * TASTE_LEAN).toFixed(2)}deg`)
      disc.style.setProperty('--tilt-x', `${(-clamp((event.clientY - box.top) / box.height * 2 - 1) * TASTE_LEAN).toFixed(2)}deg`)
    })
    mark.addEventListener('pointerleave', () => { disc.style.removeProperty('--tilt-x'); disc.style.removeProperty('--tilt-y') })
    foot.append(total, mark)
    heading.append(foot)
    flavourMark = mark
  } else heading.append(total)
  top.append(heading)
  // Where the stamp stands while the table is opened on an entry of the participant's own: the one way it is
  // posted or taken back from here (the stamp's own press, W3-R17), naming the entry it posts. Its card turns
  // up as a layer over the table (the stamp's `float`). Empty, it is not there at all.
  const posting = make('div', `${R}-posting`)
  posting.hidden = true
  top.append(posting)
  if (actions.sources || actions.close) {
    const marks = make('div', `${R}-marks`)
    if (actions.sources) {
      const sources = button(`${R}-mark ${R}-sources`, say('journal.wall.sources'), 'sources')
      sources.addEventListener('click', () => actions.sources?.())
      marks.append(sources)
    }
    if (actions.close) {
      const close = button(`${R}-mark ${R}-close`, say('journal.wall.close'), 'close')
      close.addEventListener('click', () => actions.close?.())
      marks.append(close)
    }
    top.append(marks)
  }

  // The table's notices: what an act did (and Undo); what did not answer, a slip sealed in wax, pressed as a whole to try again.
  const notice = make('div', `${R}-notice`)
  const saidRow = make('div', `${R}-said-row`)
  const said = make('p', `${R}-said`)
  said.setAttribute('role', 'status')
  said.tabIndex = -1
  said.dataset['part'] = 'said'
  const undo = button(`${R}-press ${R}-undo`, say('journal.wall.hide.undo'), 'undo')
  undo.addEventListener('click', () => actions.undo?.())
  // Only a table that can take a hiding back has Undo at all (the door has none).
  saidRow.append(said)
  if (actions.undo) saidRow.append(undo)
  const slip = make('div', `${R}-slip`)
  const trouble = make('p', `${R}-trouble`)
  trouble.setAttribute('role', 'alert')
  const wax = make('span', `${R}-wax`)
  wax.setAttribute('aria-hidden', 'true')
  const troubleText = make('span', `${R}-trouble-text`)
  trouble.append(wax, troubleText)
  slip.append(trouble)
  if (actions.retry) {
    slip.append(button(`${R}-quiet ${R}-retry`, say('journal.wall.error.retry'), 'retry'))
    pressable(slip, () => actions.retry?.())
  }
  notice.append(saidRow, slip)

  // The flavours chosen on the wheel, as its own tags: pressing one takes it out of the filter.
  const tasting = make('div', `${R}-tasting`)
  tasting.hidden = true
  const tastedWords = make('p', `${R}-tasted`)
  tastedWords.setAttribute('role', 'status')
  const tastedTags = make('ul', `${R}-tasted-tags`)
  tasting.append(tastedWords, tastedTags)

  const loading = make('p', `${R}-loading`)
  loading.setAttribute('aria-live', 'polite')
  const body = make('div', `${R}-body`)
  root.append(top, tasting, notice, loading, body)

  const drawTasting = (state: EntryTableState): void => {
    const flavours = state.flavours ?? []
    if (flavourMark) flavourMark.hidden = !(state.flavourable || flavours.length)
    tasting.hidden = !flavours.length
    tastedWords.textContent = flavours.length ? state.tasted ?? '' : ''
    tastedTags.replaceChildren(...flavours.map(stored => {
      const item = make('li', '')
      if (!actions.unflavour) { item.append(flavourTag(document, stored, { chosen: true })); return item }
      const tag = flavourTag(document, stored, { as: 'button', chosen: true })
      tag.dataset['part'] = `untaste-${stored}`
      tag.setAttribute('aria-label', say('journal.wall.flavour.off', { value: flavourOf(stored).label }))
      tag.addEventListener('click', () => actions.unflavour?.(stored))
      item.append(tag)
      return item
    }))
  }

  /** The card a reader has turned over, by signature: one at a time, kept across redraws. */
  let turned: string | null = null
  let hiding: ReadonlySet<string> = new Set<string>()
  let facedown = ''
  let undoable = false
  let pictures: ReadonlyMap<string, string> = new Map()
  const missed = new Set<string>()
  /** Cards and piles already on the table: only what was not is dealt. */
  const dealt = new Set<string>()
  const banded = new Set<string>()
  /** The card last laid face down, so it is set down once, not at every redraw. */
  let laidDown = ''
  const laid = new Map<string, Laid>()

  const partOf = (scope: ParentNode, part: string): HTMLElement | null => scope.querySelector<HTMLElement>(`[data-part="${part}"]`)

  /** The face of a card that is up now: face down, its face-up press; turned, its first act, else its back; else its face. */
  const upOf = (one: Laid): HTMLElement | null =>
    one.down ? partOf(one.acts, 'face-up')
      : one.card.turned ? partOf(one.acts, 'hide') ?? partOf(one.acts, 'open') ?? one.card.back
        : one.card.face

  /** Lay a card face up or turned over. Only the side shown, and its acts while it is turned, can be reached. */
  const lay = (one: Laid, over: boolean): void => {
    one.card.turn(over)
    one.place.classList.toggle('is-open', over && !one.down)
    one.acts.toggleAttribute('inert', !(over || one.down))
  }

  /** Turn a card over (or back), the one turned before laid face up; focus follows to the side now up. */
  const turn = (sig: string, over: boolean): void => {
    if (over && turned && turned !== sig) {
      const before = laid.get(turned)
      if (before && !before.down) lay(before, false)
    }
    if (over) turned = sig
    else if (turned === sig) turned = null
    const one = laid.get(sig)
    if (!one || one.down) return
    lay(one, over)
    upOf(one)?.focus()
  }

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || !actions.close) return
    event.preventDefault()
    event.stopPropagation()
    actions.close()
  }
  root.addEventListener('keydown', onKey)
  const stopLeaning = leanCards(root)

  // A card's still is wanted when it comes near the window. With no watcher to ask, every card is near.
  let watcher: IntersectionObserver | null = null
  const watched = new WeakMap<Element, WallCard>()
  const watch = (wanting: readonly Laid[]): void => {
    if (!actions.want || !wanting.length) return
    if (typeof IntersectionObserver !== 'function') {
      for (const one of wanting) actions.want(one.row)
      return
    }
    watcher ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        watcher?.unobserve(entry.target)
        const row = watched.get(entry.target)
        if (row) actions.want?.(row)
      }
    }, { root, rootMargin: '75% 0px' })
    for (const one of wanting) {
      watched.set(one.place, one.row)
      watcher.observe(one.place)
    }
  }

  /**
   * An act on a turned card, on a paper tag hanging from the card's foot (the
   * kit's tag, its eyelet up under the card): the act written on it in the
   * hand, and under that what it does where that must be said. The whole tag
   * is the press. Its button is where the keys stop and what a reader is
   * read; busy or refused it is marked, never disabled, so its focus stays.
   */
  const actTag = (kind: string, words: string, part: string, act: () => void, note?: HTMLElement): { tag: HTMLElement; press: HTMLButtonElement } => {
    const tag = dressTag(make('div', `${R}-act ${R}-act-${kind}`), { words, mark: 'eyelet' })
    const press = button(`${R}-act-press ${R}-${kind}`, words, part)
    tag.append(press)
    if (note) {
      note.classList.add(TAG_NOTE_CLASS)
      press.setAttribute('aria-describedby', note.id)
      tag.append(note)
    }
    tag.addEventListener('click', () => act())
    return { tag, press }
  }

  /** What can be done with a card while it is turned: open it (where the table can), or hide it from the readers of the reader's own pool. */
  const actsOf = (row: WallCard, down: boolean): HTMLElement => {
    const acts = make('div', `${R}-acts`)
    if (down) {
      const { tag, press } = actTag('face-up', say('journal.wall.card.face-up'), 'face-up', () => { if (undoable) actions.undo?.() })
      if (!(undoable && actions.undo)) press.setAttribute('aria-disabled', 'true')
      acts.append(tag)
      return acts
    }
    if (actions.open && actions.openable?.(row) !== false) acts.append(actTag('open', say('journal.wall.door.open'), 'open', () => actions.open?.(row)).tag)
    if (row.posted && actions.hide) {
      const note = make('p', `${R}-acts-note`, say('journal.wall.card.hide-note', { page: row.hosts[0] ?? row.posted.page }))
      note.id = `${R}-note-${++described}`
      const busy = hiding.has(row.sig)
      const { tag, press } = actTag('hide', say(busy ? 'journal.wall.card.hiding' : 'journal.wall.card.hide'), 'hide',
        () => { if (!hiding.has(row.sig)) actions.hide?.(row) }, note)
      // Busy, it keeps its focus: marked, not disabled, and a second press does nothing.
      if (busy) press.setAttribute('aria-disabled', 'true')
      // Sealed: laying a card face down is a thing done to every reader of the pool.
      tag.append(makeWaxArt({}, { className: `${R}-act-wax` }))
      acts.append(tag)
    }
    return acts
  }

  const placeOf = (row: WallCard, group: WallGroup, deal: number, wanting: Laid[]): HTMLLIElement => {
    const down = row.sig === facedown
    const known = row.cover ? pictures.get(row.cover) : undefined
    const card = entryCard(row, {
      say, cigar: entryCigar(row, group), size: 'full', back: true, banded: true,
      // A window only where a still can come: one known, or a table that asks for them (the door). Never an empty box that waits for nothing.
      ...(row.cover && (known || actions.want) ? { picture: known ?? null } : {}),
    })
    const place = make('li', `${R}-place`)
    place.dataset['sig'] = row.sig
    const item = card.element
    item.classList.add(`${R}-card`)
    item.dataset['sig'] = row.sig
    card.face.dataset['part'] = 'front'
    const back = card.back!
    back.dataset['part'] = 'turn-back'
    if (row.cover && !known && missed.has(row.cover)) place.classList.add('is-words')
    if (!dealt.has(row.sig)) {
      item.classList.add('is-new')
      item.style.setProperty('--deal', String(deal))
    }
    if (down) {
      item.classList.add('is-down')
      place.classList.add('is-down')
      if (laidDown !== row.sig) { laidDown = row.sig; item.classList.add('is-laying') }
      if (turned === row.sig) turned = null
      back.prepend(make('span', `${R}-stamp`, say('journal.wall.card.face-down')))
    }
    const acts = actsOf(row, down)
    place.append(item, acts)
    const one: Laid = { row, card, place, acts, down }
    laid.set(row.sig, one)
    lay(one, down || turned === row.sig)
    if (row.cover && !known) wanting.push(one)

    card.face.addEventListener('click', () => turn(row.sig, true))
    // The whole back is the press that turns it face up. Face down, it is turned up as its own press turns it, while that can be
    // done; its face-up press is then the one place the keys stop.
    if (down) back.tabIndex = -1
    back.addEventListener('click', () => { if (!down) turn(row.sig, false); else if (undoable) actions.undo?.() })
    // Escape on a turned card turns it back; the table is left only from a card face up.
    place.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !card.turned || down) return
      event.preventDefault()
      event.stopPropagation()
      turn(row.sig, false)
    })
    return place
  }

  const groupOf = (one: WallGroup, wanting: Laid[]): HTMLElement => {
    const section = make('section', `${R}-group`)
    const key = one.cigar || '-'
    if (!banded.has(key)) section.classList.add('is-new')
    // A card face down is counted nowhere: it is hidden from every reader.
    const up = one.cards.filter(row => row.sig !== facedown)
    const writers = up.length === one.cards.length ? one.writers : new Set(up.map(row => row.writer.key)).size
    const counts = [
      wallCountWords(say, 'journal.wall.count.entries', up.length),
      wallCountWords(say, 'journal.wall.count.writers', writers),
    ].filter(Boolean).join(' · ')
    const band = entryBand(say, one, counts, 'header', `${R}-group-head`)
    section.setAttribute('aria-label', band.querySelector(`.${R}-group-name`)?.textContent ?? '')
    const pile = make('ul', `${R}-pile`)
    let deal = 0
    for (const row of one.cards) pile.append(placeOf(row, one, dealt.has(row.sig) ? 0 : deal++, wanting))
    section.append(band, pile)
    return section
  }

  /** The empty table: one pinned card, pressed as a whole to begin an entry where one can be begun. */
  const noteOf = (words: { readonly title: string; readonly body: string; readonly invite?: boolean }): HTMLElement => {
    const box = make('div', `${R}-note`)
    box.append(make('h2', `${R}-note-title`, words.title), make('p', `${R}-note-body`, words.body))
    if (actions.write && words.invite !== false) {
      box.append(button(`${R}-quiet ${R}-write`, say('journal.wall.empty.write'), 'write'))
      pressable(box, () => actions.write?.())
    }
    return box
  }

  /** Where focus is now, so a redraw can put it back. */
  const held = (): Held | null => {
    const active = document.activeElement as HTMLElement | null
    if (!active || active === root || !root.contains(active)) return null
    const order = [...laid.keys()]
    const sig = active.closest<HTMLElement>(`.${R}-place`)?.querySelector<HTMLElement>(`.${R}-card`)?.dataset['sig']
    return { ...(sig ? { sig } : {}), part: active.dataset['part'] ?? '', order }
  }

  const reachable = (node: HTMLElement | null): node is HTMLElement => !!node && node.isConnected && !unreachable(node)

  /**
   * Put focus back after a redraw: on the same part of the same card; else
   * that card's side that is up; else the next card still there, else the one
   * before; else the line that says what happened; else the table itself, so
   * Escape still reaches it and a keyboard reader is never stranded.
   */
  const restore = (was: Held | null): void => {
    if (!was) return
    const active = document.activeElement as HTMLElement | null
    if (active && active !== root && root.contains(active) && reachable(active)) return
    const tryFocus = (node: HTMLElement | null): boolean => {
      if (!reachable(node)) return false
      node.focus()
      return document.activeElement === node
    }
    if (was.sig) {
      const one = laid.get(was.sig)
      if (one) {
        if (tryFocus(partOf(one.place, was.part)) || tryFocus(upOf(one))) return
      } else {
        const at = was.order.indexOf(was.sig)
        for (const sig of [...was.order.slice(at + 1), ...was.order.slice(0, Math.max(0, at)).reverse()]) {
          const other = laid.get(sig)
          if (other && tryFocus(other.card.face)) return
        }
      }
    } else if (was.part && tryFocus(partOf(root, was.part))) return
    if (said.textContent && tryFocus(said)) return
    root.focus()
  }

  const update = (state: EntryTableState): void => {
    const groups = (state.groups ?? []).filter(one => one.cards.length > 0)
    hiding = state.hiding ?? new Set<string>()
    facedown = state.facedown ?? ''
    undoable = state.undoable === true
    pictures = state.pictures ?? pictures
    if (!facedown) laidDown = ''
    const was = held()

    lead.textContent = state.lead
    total.textContent = state.total
    drawTasting(state)
    said.textContent = state.said ?? ''
    undo.hidden = !(undoable && actions.undo)
    saidRow.hidden = !said.textContent && undo.hidden
    troubleText.textContent = state.trouble
    slip.hidden = !state.trouble
    notice.hidden = saidRow.hidden && slip.hidden
    loading.textContent = state.loading ? say('journal.wall.loading') : ''
    root.setAttribute('aria-busy', state.loading ? 'true' : 'false')

    const shown = new Set(groups.flatMap(one => one.cards.map(row => row.sig)))
    if (turned && !shown.has(turned)) turned = null
    watcher?.disconnect()
    laid.clear()
    body.replaceChildren()
    const wanting: Laid[] = []
    if (shown.size > 0) {
      const list = make('div', `${R}-groups`)
      for (const one of groups) list.append(groupOf(one, wanting))
      body.append(list)
      for (const sig of shown) dealt.add(sig)
      for (const one of groups) banded.add(one.cigar || '-')
    } else if (state.note) {
      body.append(noteOf(state.note))
    }
    restore(was)
    watch(wanting)
  }

  const picture = (cover: string, url: string): void => {
    if (!cover || !url) return
    const next = new Map(pictures)
    next.set(cover, url)
    pictures = next
    missed.delete(cover)
    for (const one of laid.values()) {
      if (one.row.cover !== cover) continue
      one.card.picture(url)
      one.place.classList.remove('is-words')
    }
  }

  const missing = (cover: string): void => {
    if (!cover || pictures.has(cover)) return
    missed.add(cover)
    for (const one of laid.values()) if (one.row.cover === cover) one.place.classList.add('is-words')
  }

  return {
    element: root,
    update,
    picture,
    missing,
    stamp: element => {
      if (element) { if (posting.firstChild !== element) posting.replaceChildren(element) } else posting.replaceChildren()
      posting.hidden = !element
    },
    dispose: () => {
      watcher?.disconnect()
      watcher = null
      stopLeaning()
      root.removeEventListener('keydown', onKey)
      root.remove()
    },
  }
}
