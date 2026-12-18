// revolucionstyle.com/journal/wall/door/door-face-view.ts
//
// THE WALL AS A DOOR'S FACE, DRAWN (W2-22). What a visitor sees at a published
// door of the journal: a table of prints, not a grid and not a form
// (documentation/journal-art-direction.md section 1, "rich interaction, not
// work UX"). It is the wall's own language (../wall-view.ts) with the one
// difference a door asks for: every card is the entry's STILL (kit/still.ts,
// W2-15), printed on photographic paper with a white margin and a caption
// written along its foot, the way a print is pinned on a pinboard.
//
//   - The prints of one cigar lie in a PILE under the cigar's band (brass foil,
//     a paper cartouche with the cigar's name and how many smoked it): each
//     print shows the top of its picture, where the still carries the entry's
//     title, and the last lies whole. A print under another wears its day on a
//     paper slip at the foot of what shows of it, in the page's words, so
//     the day reads at any size, never in the still's small print. Groups
//     are the wall's own (`wallGroups`): by cigar record signature, the rows
//     that name none last.
//   - Cards are dealt onto the table as they arrive, each from the upper left
//     to its own small turn (`wallLie`, the same for every reader of the row).
//   - Under the pointer, or the focus, a print lifts out of its pile whole: it
//     rises, straightens, tilts toward the pointer, its shadow lengthens. Let
//     go, it settles back where it lay.
//   - Pressed (click, tap, Enter, Space) it turns over and the pile opens under
//     it. Its back is the reverse of a print: the writer's name signed in the
//     hand, the entry and its cigar, the day in a gilt postmark, every place it
//     was offered; the whole back is pressed to turn it face up again, "Turn
//     back" a quiet hint in its corner, and "Open the entry" a tab, only when
//     the door can open entries. Escape turns it face up. One at a time. The
//     back is as tall as what it says.
//   - A still is asked for only when its print comes near the window
//     (`want`); door-face.ts asks a few at a time.
//   - Until a print's picture arrives the print carries the entry's words in
//     the picture's place. A print with no picture at all, or whose picture
//     never comes, is a card in its own right: shorter, on the deeper paper,
//     its name and day, the cigar written by hand, a pressed pen mark.
//   - An empty table is one pinned card. Where the door can begin an entry, the
//     card is pressed as a whole to begin one; where it cannot, it invites
//     nothing it cannot do, and says to come back. A count is said only above
//     zero. A zone that did not answer is a pinned note sealed in wax, pressed
//     as a whole to try again, and then the table is not called empty.
//   - Reduced motion: nothing is dealt, travels or tilts; turning over is a
//     cross-fade and a lift is its shadow alone.
//
// Read only: a visitor has no Hide, no sources and no shelf. Focus is always
// visible and never lost on a redraw; anything pressed is at least 2.75rem
// each way; every colour, size, space and time is a role of the look
// (decor/look/journal-look.ts); every word is a key under `journal.`.
//
// Framework-free and pure DOM: it owns its own listeners and nothing else. It
// reads nothing and registers nothing; door-face.ts hands it what to show.

import {
  EASE,
  MATERIAL_TINT,
  MOTION,
  RADIUS,
  SPACE,
  TOUCH_MIN_REM,
  TYPE,
  easeCss,
  elevation,
  focusRing,
  focusRingCased,
  fontOf,
  lookVar,
  lookVars,
  rem,
  type LookToken,
  type TypeStyle,
} from '../../../decor/look/journal-look.js'
import { journalWord } from '../../words/journal-words.js'
import type { WallCard, WallGroup } from '../wall-read.js'
import { wallCountWords, wallLie, wallWriterWords } from '../wall-view.js'
import { journalDoorTally } from './door-face-read.js'

export const JOURNAL_DOOR_STYLE_ID = 'hc-journal-door-style'
const ROOT = 'hc-journal-door'

/** What the door's wall shows. */
export interface JournalDoorViewState {
  readonly groups: readonly WallGroup[]
  /** The zone the door reads, '' when it is not known. */
  readonly zone: string
  /** True while the zone is being read. */
  readonly loading: boolean
  /** The zones that did not answer. */
  readonly unreached?: readonly string[]
  /** The read failed as a whole. */
  readonly failed?: boolean
  /** The pictures known so far, by cover signature: an object URL each. */
  readonly pictures?: ReadonlyMap<string, string>
}

export interface JournalDoorViewActions {
  /** Leave the wall. Absent on a door whose face it is: there is nowhere to go back to. */
  close?(): void
  /** Read the zone again. */
  retry?(): void
  /** Open an entry where it can be read (the read-only scene). Offered only when given. */
  open?(card: WallCard): void
  /** Begin an entry: the empty table's one press. Offered only when given. */
  write?(): void
  /** A print with a cover came near the window: its still is wanted. */
  want?(card: WallCard): void
}

export interface JournalDoorViewHandle {
  readonly element: HTMLElement
  update(state: JournalDoorViewState): void
  /** A cover's picture arrived: every print naming it shows it, in place. */
  picture(cover: string, url: string): void
  /** A cover's picture did not come: every print naming it lies as a card of words. */
  missing(cover: string): void
  dispose(): void
}

type Say = (key: string, params?: Record<string, string | number>) => string

const lang = (): string | undefined => (typeof document !== 'undefined' && document.documentElement.lang) || undefined

const dateOf = (seconds: number | undefined, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string => {
  if (!Number.isSafeInteger(seconds) || (seconds as number) <= 0) return ''
  try {
    return new Intl.DateTimeFormat(lang(), options).format(new Date((seconds as number) * 1000))
  } catch { return '' }
}

const listOf = (items: readonly string[]): string => {
  try { return new Intl.ListFormat(lang(), { style: 'long', type: 'conjunction' }).format(items) } catch { return items.join(', ') }
}

const reducedMotion = (): boolean => {
  try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true } catch { return false }
}

/** The words a door's wall says in its head: its lead, and its tally above zero only. */
export function journalDoorHeadWords(say: Say, zone: string, groups: readonly WallGroup[]): { lead: string; total: string } {
  const tally = journalDoorTally(groups)
  const total = [
    wallCountWords(say, 'journal.wall.count.entries', tally.entries),
    wallCountWords(say, 'journal.wall.door.count.cigars', tally.cigars),
  ].filter(Boolean).join(' · ')
  return { lead: zone ? say('journal.wall.door.lead', { zone }) : say('journal.wall.door.lead-here'), total }
}

// ── the sheet ─────────────────────────────────────────────────────────

const TILT_DEG = 7
const R = ROOT
const v = (token: LookToken): string => lookVar(token)
const veil = (colour: string, percent: number): string => `color-mix(in srgb,${colour} ${percent}%,transparent)`
const blend = (one: string, other: string, percent: number): string => `color-mix(in srgb,${one} ${percent}%,${other})`
const PRESS = `font:${fontOf('control')};min-width:${rem(TOUCH_MIN_REM)};min-height:${rem(TOUCH_MIN_REM)};cursor:pointer;`
const ARRIVE = easeCss(EASE.arrive)
const STATE = `${MOTION.state}ms ${ARRIVE}`
const BRASS = MATERIAL_TINT.brass

/** Paper in the window's light: the plate, a little deeper away from it. */
const PAPER = `linear-gradient(160deg,${v('plate')} 0%,${v('plate')} 46%,${blend(v('plate'), v('sunk'), 55)} 100%)`
/** The deeper paper of a card that is only words: the well, lit along its top. */
const PAPER_DEEP = `linear-gradient(170deg,${blend(v('plate'), v('sunk'), 35)} 0%,${v('sunk')} 70%)`
/** The fibre of the paper, barely there. */
const FIBRE = `repeating-linear-gradient(112deg,transparent 0 ${rem(0.4375)},${veil(v('sunk'), 40)} ${rem(0.4375)} ${rem(0.5)})`
/** A frame printed inside a paper's edge. Printed, never a boundary. */
const FRAME = `inset 0 0 0 ${rem(0.3125)} ${v('plate')},inset 0 0 0 ${rem(0.375)} ${v('hairline')}`
/** A tab that is pressed: gilt, so the press holds its edge on paper. */
const TAB = `inset 0 0 0 ${rem(0.1875)} ${v('plate')},inset 0 0 0 ${rem(0.25)} ${v('gilt')}`
/** A print's back: a printed lattice on the deeper paper. */
const LATTICE = [
  `repeating-linear-gradient(45deg,${veil(v('gilt'), 18)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.625)})`,
  `repeating-linear-gradient(-45deg,${veil(v('gilt'), 18)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.625)})`,
].join(',')
/** The cloth on the table, the window's light upper left. */
const CLOTH = [
  `radial-gradient(120% 90% at 8% 0%,${veil(v('groundLit'), 92)} 0%,transparent 58%)`,
  `radial-gradient(130% 110% at 100% 100%,${veil(v('groundFar'), 95)} 0%,transparent 60%)`,
  `repeating-linear-gradient(0deg,${veil(v('groundFar'), 45)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.1875)})`,
  `repeating-linear-gradient(90deg,${veil(v('groundFar'), 38)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.25)})`,
].join(',')
/** A cigar band's foil: the look's brass, lit along its top, embossed, rimmed. */
const FOIL = [
  `linear-gradient(180deg,${veil(BRASS.bright, 90)} 0%,transparent 40%,transparent 62%,${veil(BRASS.shade, 75)} 100%)`,
  `repeating-linear-gradient(90deg,transparent 0 ${rem(0.3125)},${veil(BRASS.shade, 26)} ${rem(0.3125)} ${rem(0.375)})`,
  `linear-gradient(180deg,${BRASS.shade} 0 ${rem(0.1875)},transparent ${rem(0.1875)} calc(100% - ${rem(0.1875)}),${BRASS.shade} calc(100% - ${rem(0.1875)}))`,
].join(',')
/** A brass head: a pin through paper into the table. */
const PIN = `radial-gradient(circle at 35% 30%,${BRASS.bright} 0%,${BRASS.base} 55%,${BRASS.shade} 100%)`
/** A drop of the stamp's wax, lit upper left. */
const WAX = `radial-gradient(circle at 34% 30%,${blend(v('nameRed'), v('plate'), 72)} 0%,${v('nameRed')} 48%,${blend(v('nameRed'), v('shadow'), 70)} 100%)`
/** The gloss of a print's picture: the window's light across it, faint. */
const GLOSS = `linear-gradient(160deg,${veil(v('groundLit'), 22)} 0%,transparent 38%)`
/** A postmark's rings: gilt, paper, gilt. */
const POSTMARK = `inset 0 0 0 ${rem(0.125)} ${v('gilt')},inset 0 0 0 ${rem(0.3125)} ${v('plate')},inset 0 0 0 ${rem(0.375)} ${v('gilt')}`
const BAND_NAME: TypeStyle = { ...TYPE.title, size: 1.25, line: 1.25 }
/** Small words on paper: the quiet ink passes by its colour, but thin italic strokes read heavier on a print. */
const SMALL: TypeStyle = { ...TYPE.caption, weight: 500 }
/** A name signed on the back of a print, or a cigar written on a card: the hand, smaller than the sheet's. */
const SIGNED: TypeStyle = { ...TYPE.hand, size: 1.125, line: 1.5, tracking: 0.03 }
/** The day stamped in a postmark. */
const STAMPED: TypeStyle = { ...TYPE.caption, italic: false, weight: 600, line: 1.25 }
/** The lead's line, rem: the pitch of the ruled card, so every rule lies under a line of its words. */
const LEAD_LINE = TYPE.lead.size * TYPE.lead.line
/** The white margin of a print around its picture, and its foot where the caption is written. */
const MARGIN = 0.5
const FOOT = 2.75
/** How much of a print in a pile shows above the next: its margin and the top third of its picture, where the still carries the title. */
const SHOWN = 0.38
/** The height of the slip that writes a piled print's day, rem. It lies at the foot of the part that shows, at the end of the line, under
 *  where any still sets its title and day (kit/still.ts: the header, a rule, the day, all above a quarter of the picture's height).
 *  On the right in every language: the still is a picture, never mirrored, and its right is where it leaves paper bare. */
const DAY_H = 1.5
/** Room left under the slip for the next print's small turn, rem. A piled print is never nudged, so this is all the slack there is. */
const DAY_SLACK = 0.75
const PLACE_W = 17
/** The least height of a card that is only words. */
const WORDS_H = 11

const STYLE = `
.${R}{position:absolute;inset:0;overflow:auto;box-sizing:border-box;
  background-color:${v('ground')};background-image:${CLOTH};
  color:${v('inkPlain')};font:${fontOf('body')};
  padding:${rem(SPACE.xl)} ${rem(SPACE.xl)} ${rem(SPACE.xxxl)};--sway:1;}
.${R} *{box-sizing:border-box;}
.${R}:focus-visible{${focusRing()};outline-offset:${rem(-SPACE.xs)};}
.${R}-head{display:flex;flex-wrap:wrap;align-items:flex-start;gap:${rem(SPACE.md)} ${rem(SPACE.lg)};max-width:80rem;margin:0 auto ${rem(SPACE.xl)};}
.${R}-heading{position:relative;flex:0 1 34rem;min-width:0;padding:${rem(SPACE.lg)} ${rem(SPACE.xl)} ${rem(SPACE.md)};
  border-radius:${RADIUS.card};background-color:${v('plate')};background-image:${FIBRE},${PAPER};box-shadow:${FRAME},${elevation('rest')};
  transform:rotate(calc(-0.7deg * var(--sway)));}
.${R}-heading::before,.${R}-note::before,.${R}-slip::before{content:'';position:absolute;top:${rem(SPACE.sm)};left:50%;width:${rem(0.625)};height:${rem(0.625)};margin-left:${rem(-0.3125)};
  border-radius:${RADIUS.round};background-image:${PIN};box-shadow:${rem(0.0625)} ${rem(0.125)} ${rem(0.125)} ${veil(v('shadow'), 35)};}
.${R}-title{margin:0;font:${fontOf('header')};color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-lead{margin:${rem(SPACE.xs)} 0 0;font:${fontOf(SMALL)};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-total{margin:${rem(SPACE.sm)} 0 0;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('inkPlain')};}
.${R}-total:empty{display:none;}
.${R}-marks{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.sm)};margin-inline-start:auto;padding-top:${rem(SPACE.xs)};}
.${R}-mark{${PRESS}display:inline-flex;align-items:center;justify-content:center;gap:${rem(SPACE.sm)};padding:0 ${rem(SPACE.lg)};border:0;border-radius:${RADIUS.control};
  background-color:${v('plate')};background-image:${PAPER};box-shadow:${TAB},${elevation('rest')};color:${v('inkLoud')};text-align:center;
  transition:transform ${STATE},box-shadow ${STATE};}
.${R}-mark:hover{transform:translateY(${rem(-0.125)});box-shadow:${TAB},${elevation('lifted')};}
.${R}-mark:active{transform:none;box-shadow:${TAB},${elevation('contact')};}
.${R}-mark:focus-visible{${focusRingCased(undefined, elevation('lifted'))};}
.${R}-close::before{content:'\\2715';font-weight:600;}
.${R}-notice{max-width:80rem;margin:0 auto ${rem(SPACE.lg)};display:flex;justify-content:center;}
.${R}-notice[hidden]{display:none;}
.${R}-pressable{cursor:pointer;transition:transform ${MOTION.settle}ms ${ARRIVE},box-shadow ${STATE};}
.${R}-pressable:hover,.${R}-pressable:focus-within{transform:translateY(${rem(-0.25)}) rotate(calc(var(--lean,0deg) * var(--sway)));box-shadow:${FRAME},${elevation('lifted')};transition-duration:${MOTION.state}ms;}
.${R}-pressable:active{transform:rotate(calc(var(--lean,0deg) * var(--sway)));box-shadow:${FRAME},${elevation('contact')};}
.${R}-slip{--lean:0.5deg;position:relative;max-width:34rem;padding:${rem(SPACE.xl)} ${rem(SPACE.xl)} ${rem(SPACE.sm)};text-align:center;
  border-radius:${RADIUS.card};background-color:${v('plate')};background-image:${FIBRE},${PAPER};box-shadow:${FRAME},${elevation('rest')};
  transform:rotate(calc(var(--lean) * var(--sway)));}
.${R}-trouble{margin:0;display:flex;align-items:flex-start;justify-content:center;gap:${rem(SPACE.md)};text-align:start;
  font:${fontOf('lead')};color:${v('inkLoud')};}
.${R}-trouble-text{overflow-wrap:anywhere;}
.${R}-wax{flex:none;width:${rem(1.25)};height:${rem(1.25)};margin-top:${rem(0.25)};border-radius:${RADIUS.round};background-image:${WAX};
  box-shadow:${rem(0.0625)} ${rem(0.125)} ${rem(0.1875)} ${veil(v('shadow'), 40)},inset 0 0 0 ${rem(0.1875)} ${veil(v('nameRed'), 60)};}
.${R}-quiet{${PRESS}display:inline-flex;align-items:center;justify-content:center;margin:${rem(SPACE.xs)} 0 0;padding:0 ${rem(SPACE.md)};
  border:0;border-radius:${RADIUS.control};background:transparent;font:${fontOf(SMALL)};color:${v('inkPlain')};
  text-decoration:underline ${rem(SPACE.hair)} ${v('hairline')};text-underline-offset:${rem(0.25)};}
.${R}-quiet:focus-visible{${focusRingCased()};}
.${R}-loading{margin:${rem(SPACE.lg)} auto 0;max-width:80rem;font:${fontOf(SMALL)};color:${v('inkPlain')};}
.${R}-loading:empty{display:none;}
.${R}-groups{max-width:80rem;margin:0 auto;padding-top:${rem(SPACE.md)};display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:center;gap:${rem(SPACE.xxxl)} ${rem(SPACE.xxl)};}
.${R}-group{position:relative;flex:0 1 ${rem(PLACE_W)};min-width:0;}
.${R}-band{position:relative;z-index:30;display:flex;justify-content:center;margin:0 ${rem(-SPACE.md)} ${rem(-1)};padding:${rem(SPACE.sm)} ${rem(SPACE.lg)};
  border-radius:${RADIUS.card};background-color:${BRASS.base};background-image:${FOIL};box-shadow:${elevation('rest')};
  transform:rotate(calc(-1deg * var(--sway)));transform-origin:50% 50%;}
.${R}-tag{display:flex;flex-direction:column;align-items:center;gap:${rem(SPACE.xs / 2)};max-width:100%;min-width:60%;
  padding:${rem(SPACE.sm)} ${rem(SPACE.lg)};border-radius:${rem(1.25)};text-align:center;
  background-color:${v('plate')};background-image:${PAPER};
  box-shadow:inset 0 0 0 ${rem(0.1875)} ${v('plate')},inset 0 0 0 ${rem(0.25)} ${v('gilt')},${rem(0.0625)} ${rem(0.125)} ${rem(0.25)} ${veil(v('shadow'), 30)};}
.${R}-group-name{margin:0;font:${fontOf(BAND_NAME)};color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-group-name[data-unnamed]{font-style:italic;color:${v('inkPlain')};}
.${R}-group-name[data-folded]{text-transform:capitalize;}
.${R}-counts{margin:0;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('inkPlain')};}
.${R}-pile{list-style:none;margin:0;padding:${rem(SPACE.sm)} 0 0;display:flex;flex-direction:column;container-type:inline-size;}
.${R}-place{position:relative;min-width:0;perspective:60rem;}
.${R}-place:not(:last-child){height:${rem(8)};height:calc(${rem(MARGIN)} + (100cqi - ${rem(2 * MARGIN)}) * 1.25 * ${SHOWN});}
.${R}-place.is-open{height:auto;margin-bottom:${rem(SPACE.md)};}
.${R}-place:hover,.${R}-place:focus-within{z-index:20;}
.${R}-place.is-open{z-index:21;}
.${R}-card{position:relative;transform-style:preserve-3d;
  transform:translateY(var(--nudge,0rem)) rotate(calc(var(--turn,0deg) * var(--sway)));
  transition:transform ${MOTION.settle}ms ${ARRIVE};}
.${R}-card:hover,.${R}-card:focus-within{
  transform:translateY(calc(var(--nudge,0rem) - ${rem(0.5)})) rotate(0deg) rotateX(var(--tilt-x,0deg)) rotateY(var(--tilt-y,0deg));
  transition-duration:${MOTION.state}ms;}
.${R}-card.is-new{animation:${R}-deal ${MOTION.depth}ms ${ARRIVE} backwards;animation-delay:calc(var(--deal,0) * 60ms + 80ms);}
.${R}-group.is-new .${R}-band{animation:${R}-band ${MOTION.depth}ms ${ARRIVE} backwards;}
.${R}-leaf{position:relative;transform-style:preserve-3d;transition:transform ${MOTION.depth}ms ${easeCss(EASE.camera)};}
.${R}-card.is-turned .${R}-leaf{transform:rotateY(180deg);}
.${R}-face{position:relative;display:flex;flex-direction:column;backface-visibility:hidden;-webkit-backface-visibility:hidden;
  border-radius:${RADIUS.card};transition:box-shadow ${STATE},opacity ${STATE};}
.${R}-front{background-color:${v('plate')};background-image:${PAPER};box-shadow:${elevation('rest')};}
.${R}-back{position:absolute;inset:0;overflow:hidden;transform:rotateY(180deg);padding:${rem(0.625)};cursor:pointer;
  background-color:${v('sunk')};background-image:${LATTICE};box-shadow:inset 0 0 0 ${rem(0.0625)} ${veil(v('gilt'), 45)},${elevation('rest')};}
.${R}-card.is-turned .${R}-back{position:relative;inset:auto;}
.${R}-card.is-turned .${R}-front{position:absolute;inset:0 0 auto 0;}
.${R}-card:hover .${R}-front,.${R}-card:focus-within .${R}-front{box-shadow:${elevation('lifted')};}
.${R}-card:hover .${R}-back,.${R}-card:focus-within .${R}-back{box-shadow:inset 0 0 0 ${rem(0.0625)} ${veil(v('gilt'), 45)},${elevation('lifted')};}
.${R}-card:active .${R}-front,.${R}-card:active .${R}-back{box-shadow:${elevation('contact')};}
.${R}-card:not(.is-turned) .${R}-back,.${R}-card.is-turned .${R}-front{pointer-events:none;}
.${R}-turn{position:relative;display:flex;flex-direction:column;width:100%;margin:0;padding:${rem(MARGIN)} ${rem(MARGIN)} 0;
  text-align:start;background:transparent;border:0;border-radius:${RADIUS.card};color:inherit;font:inherit;cursor:pointer;}
.${R}-turn:focus-visible{${focusRingCased(undefined, elevation('lifted'))};}
.${R}-print{position:relative;display:block;width:100%;aspect-ratio:4/5;overflow:hidden;
  background-color:${v('plate')};background-image:${FIBRE},${PAPER};box-shadow:inset 0 0 0 ${rem(0.0625)} ${veil(v('hairline'), 60)};}
.${R}-words{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;gap:${rem(SPACE.xs)};
  padding:${rem(SPACE.xl)} ${rem(SPACE.lg)};text-align:center;box-shadow:${FRAME};}
.${R}-words-name{display:block;font:${fontOf('title')};color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-words-rule{display:block;height:0;width:3rem;margin:${rem(SPACE.xs)} 0;border-top:${rem(SPACE.hair)} solid ${v('hairline')};}
.${R}-words-when{display:block;font:${fontOf(SMALL)};color:${v('inkLoud')};}
.${R}-words-cigar{display:block;margin-top:${rem(SPACE.xs)};font:${fontOf(SIGNED)};letter-spacing:${SIGNED.tracking ?? 0}em;color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-words-cigar[data-folded]{text-transform:capitalize;}
.${R}-words-mark{display:none;margin-top:${rem(SPACE.sm)};width:${rem(2.75)};height:${rem(2.75)};border-radius:${RADIUS.round};
  place-items:center;font:${fontOf('title')};color:${v('inkPlain')};
  box-shadow:inset ${rem(0.0625)} ${rem(0.0625)} ${rem(0.125)} ${veil(v('shadow'), 30)},inset ${rem(-0.0625)} ${rem(-0.0625)} ${rem(0.125)} ${veil(v('plate'), 90)};}
.${R}-words-when:empty,.${R}-words-cigar:empty{display:none;}
.${R}-print.is-words{aspect-ratio:auto;min-height:${rem(WORDS_H)};background-color:${v('sunk')};background-image:${FIBRE},${PAPER_DEEP};}
.${R}-print.is-words .${R}-words{position:relative;inset:auto;min-height:${rem(WORDS_H)};justify-content:center;padding:${rem(SPACE.lg)};}
.${R}-print.is-words .${R}-words-mark{display:grid;}
.${R}-place:not(:last-child):not(.is-open) .${R}-print.is-words .${R}-words{justify-content:flex-start;}
.${R}-picture{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity ${MOTION.settle}ms ${ARRIVE};}
.${R}-print.has-picture .${R}-picture{opacity:1;}
.${R}-print.has-picture .${R}-words{visibility:hidden;}
.${R}-print.has-picture::after{content:'';position:absolute;inset:0;pointer-events:none;background-image:${GLOSS};}
.${R}-print-day{position:absolute;z-index:1;right:${rem(SPACE.sm)};top:${rem(5)};top:calc((100cqi - ${rem(2 * MARGIN)}) * 1.25 * ${SHOWN} - ${rem(DAY_H + DAY_SLACK)});display:none;
  height:${rem(DAY_H)};max-width:calc(100% - ${rem(SPACE.lg)});padding:0 ${rem(SPACE.sm)};border-radius:${RADIUS.control};
  background-color:${v('plate')};box-shadow:inset 0 0 0 ${rem(SPACE.hair)} ${veil(v('hairline'), 70)},${elevation('contact')};
  font:${fontOf(SMALL)};line-height:${rem(DAY_H)};color:${v('inkLoud')};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transform:rotate(calc(-1deg * var(--sway)));transition:opacity ${STATE};}
.${R}-card:hover .${R}-print-day,.${R}-card:focus-within .${R}-print-day{opacity:0;}
.${R}-place:not(:last-child):not(.is-open) .${R}-print.has-picture .${R}-print-day{display:block;}
.${R}-caption{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 ${rem(SPACE.sm)};min-height:${rem(FOOT)};
  padding:${rem(SPACE.xs)} ${rem(SPACE.xs)};}
.${R}-by{font:${fontOf(SMALL)};color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-by bdi,.${R}-back bdi{unicode-bidi:isolate;}
.${R}-hint{font:${fontOf(SMALL)};color:${v('inkPlain')};opacity:0;transition:opacity ${STATE};}
.${R}-card:hover .${R}-hint,.${R}-turn:focus-visible .${R}-hint{opacity:1;}
@media (hover:none){.${R}-hint{opacity:1;}}
.${R}-hidden{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;}
.${R}-back-panel{display:flex;flex-direction:column;align-items:center;gap:${rem(SPACE.xs)};padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.xs)};text-align:center;
  border-radius:${RADIUS.control};background-color:${v('plate')};background-image:${FIBRE},${PAPER};box-shadow:${FRAME},${elevation('contact')};}
.${R}-back-sign{margin:0;font:${fontOf(SIGNED)};letter-spacing:${SIGNED.tracking ?? 0}em;color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-back-name{margin:${rem(SPACE.xs)} 0 0;font:${fontOf('lead')};font-weight:600;color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-back-cigar{margin:0;font:${fontOf(SMALL)};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-back-cigar[data-folded]{text-transform:capitalize;}
.${R}-back-cigar:empty{display:none;}
.${R}-postmark{display:grid;place-items:center;align-content:center;gap:${rem(0.125)};width:${rem(7.5)};height:${rem(7.5)};margin:${rem(SPACE.sm)} 0 ${rem(SPACE.xs)};
  padding:${rem(SPACE.md)};border-radius:${RADIUS.round};box-shadow:${POSTMARK};transform:rotate(calc(-9deg * var(--sway)));}
.${R}-postmark:empty{display:none;}
.${R}-postmark-day{font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('inkLoud')};}
.${R}-postmark-date{font:${fontOf(STAMPED)};color:${v('inkLoud')};}
.${R}-postmark-year{font:${fontOf('label')};letter-spacing:0.12rem;color:${v('inkLoud')};}
.${R}-back-where{margin:0;font:${fontOf(SMALL)};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-back-acts{align-self:stretch;margin-top:${rem(SPACE.xs)};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 ${rem(SPACE.sm)};}
.${R}-back-acts .${R}-quiet{margin:0 0 0 auto;}
.${R}-tab{${PRESS}display:inline-flex;align-items:center;justify-content:center;padding:0 ${rem(SPACE.md)};border:0;border-radius:${RADIUS.control};
  background-color:${v('plate')};background-image:${PAPER};box-shadow:${TAB},${elevation('contact')};color:${v('inkLoud')};
  transition:transform ${STATE},box-shadow ${STATE};}
.${R}-tab:hover{transform:translateY(${rem(-0.125)});box-shadow:${TAB},${elevation('rest')};}
.${R}-tab:focus-visible{${focusRingCased(undefined, elevation('rest'))};}
.${R}-note{--lean:-0.8deg;position:relative;max-width:34rem;margin:${rem(SPACE.xxl)} auto 0;padding:${rem(SPACE.xxl)} ${rem(SPACE.xl)} ${rem(SPACE.xl)};text-align:center;
  border-radius:${RADIUS.card};background-color:${v('plate')};background-image:${FIBRE},${PAPER};
  box-shadow:${FRAME},${elevation('rest')};transform:rotate(calc(var(--lean) * var(--sway)));}
.${R}-note.${R}-pressable{padding-bottom:${rem(SPACE.md)};}
.${R}-note::before{top:${rem(SPACE.md)};}
.${R}-note-title{margin:0 0 ${rem(SPACE.sm)};font:${fontOf('title')};color:${v('inkLoud')};}
.${R}-note-title::before{content:'\\2712';display:block;margin-bottom:${rem(SPACE.xs)};font:${fontOf('title')};color:${v('inkPlain')};}
.${R}-note-body{margin:0;font:${fontOf('lead')};color:${v('inkPlain')};overflow-wrap:anywhere;
  background-image:repeating-linear-gradient(180deg,transparent 0 calc(${rem(LEAD_LINE)} - ${rem(SPACE.hair)}),${veil(v('hairline'), 55)} calc(${rem(LEAD_LINE)} - ${rem(SPACE.hair)}) ${rem(LEAD_LINE)});}
.${R}-note .${R}-quiet{margin-top:${rem(SPACE.md)};}
@keyframes ${R}-deal{from{opacity:0;transform:translate(${rem(-1.25)},${rem(-2.25)}) rotate(-8deg);}}
@keyframes ${R}-band{from{opacity:0;transform:translateY(${rem(-0.75)}) rotate(-3deg) scaleX(0.94);}}
@keyframes ${R}-fade{from{opacity:0;}}
@media (max-width:30rem){
  .${R}{padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.xxl)};--sway:0.5;}
  .${R}-heading{padding:${rem(SPACE.md)} ${rem(SPACE.lg)} ${rem(SPACE.sm)};}
  .${R}-title{font:${fontOf('title')};}
  .${R}-group{flex:1 1 100%;max-width:20rem;}
  .${R}-band{margin-inline:${rem(-SPACE.sm)};}
  .${R}-slip,.${R}-note{padding-inline:${rem(SPACE.lg)};}
}
@media (prefers-reduced-motion:reduce){
  .${R}-card,.${R}-card:hover,.${R}-card:focus-within{
    transform:translateY(var(--nudge,0rem)) rotate(calc(var(--turn,0deg) * var(--sway)));transition:none;}
  .${R}-card.is-new,.${R}-group.is-new .${R}-band{animation:${R}-fade ${MOTION.state}ms linear backwards;animation-delay:0ms;}
  .${R}-leaf,.${R}-card.is-turned .${R}-leaf,.${R}-back{transform:none;transition:none;}
  .${R}-back{opacity:0;}
  .${R}-card.is-turned .${R}-front{opacity:0;}
  .${R}-card.is-turned .${R}-back{opacity:1;}
  .${R}-picture{transition:opacity ${MOTION.state}ms linear;}
  .${R}-pressable,.${R}-pressable:hover,.${R}-pressable:focus-within,.${R}-pressable:active{transform:rotate(calc(var(--lean,0deg) * var(--sway)));transition:box-shadow ${STATE};}
  .${R}-mark:hover,.${R}-tab:hover{transform:none;}
}
`

/** Put the door wall's sheet in the document once. */
export function ensureJournalDoorStyle(doc: Document = document): void {
  if (doc.getElementById(JOURNAL_DOOR_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = JOURNAL_DOOR_STYLE_ID
  style.textContent = STYLE
  doc.head.appendChild(style)
}

/** The door wall's sheet, for a still or a spec to read. */
export const JOURNAL_DOOR_CSS = STYLE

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

/** A thing pressed as a whole: a click anywhere on it does `act`, except on a press of its own inside it. */
const pressable = (box: HTMLElement, act: () => void, except?: string): void => {
  box.classList.add(`${ROOT}-pressable`)
  box.addEventListener('click', event => {
    const target = event.target as Element | null
    if (except && target?.closest?.(except)) return
    act()
  })
}

interface Held { readonly sig?: string; readonly part: string; readonly order: readonly string[] }

/**
 * The door's wall as an element. `update` draws it again from what it is
 * handed; `picture` shows a cover that arrived, in place; `missing` lays the
 * prints of a cover that did not come as cards of words; `dispose` takes its
 * listeners off.
 */
export function journalDoorWall(actions: JournalDoorViewActions = {}, say: Say = journalWord): JournalDoorViewHandle {
  ensureJournalDoorStyle()
  const root = make('section', ROOT)
  root.setAttribute('style', `${lookVars()};font-size:1rem;`)
  root.setAttribute('aria-label', say('journal.wall.label'))
  root.setAttribute('data-consumes-wheel', '')
  root.tabIndex = -1

  const head = make('header', `${ROOT}-head`)
  const heading = make('div', `${ROOT}-heading`)
  const title = make('h1', `${ROOT}-title`, say('journal.wall.door.title'))
  const lead = make('p', `${ROOT}-lead`)
  const total = make('p', `${ROOT}-total`)
  heading.append(title, lead, total)
  head.append(heading)
  if (actions.close) {
    const marks = make('div', `${ROOT}-marks`)
    const close = button(`${ROOT}-mark ${ROOT}-close`, say('journal.wall.close'), 'close')
    close.addEventListener('click', () => actions.close?.())
    marks.append(close)
    head.append(marks)
  }

  // What did not answer: a note pinned to the table, sealed in wax, pressed as a whole to try again.
  const notice = make('div', `${ROOT}-notice`)
  const slip = make('div', `${ROOT}-slip`)
  const trouble = make('p', `${ROOT}-trouble`)
  trouble.setAttribute('role', 'alert')
  const wax = make('span', `${ROOT}-wax`)
  wax.setAttribute('aria-hidden', 'true')
  const troubleText = make('span', `${ROOT}-trouble-text`)
  trouble.append(wax, troubleText)
  slip.append(trouble)
  if (actions.retry) {
    slip.append(button(`${ROOT}-quiet ${ROOT}-retry`, say('journal.wall.error.retry'), 'retry'))
    pressable(slip, () => actions.retry?.())
  }
  notice.append(slip)

  const loading = make('p', `${ROOT}-loading`)
  loading.setAttribute('aria-live', 'polite')
  const body = make('div', `${ROOT}-body`)
  root.append(head, notice, loading, body)

  let turned: string | null = null
  let pictures: ReadonlyMap<string, string> = new Map()
  const missed = new Set<string>()
  const dealt = new Set<string>()
  const banded = new Set<string>()

  // A print's still is wanted when it comes near the window. With no watcher to ask, every print is near.
  let watcher: IntersectionObserver | null = null
  const watched = new WeakMap<Element, WallCard>()
  const watch = (prints: readonly (readonly [HTMLElement, WallCard])[]): void => {
    if (!actions.want) return
    const wanting = prints.filter(([, row]) => row.cover && !pictures.has(row.cover))
    if (typeof IntersectionObserver !== 'function') {
      for (const [, row] of wanting) actions.want(row)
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
    for (const [print, row] of wanting) {
      watched.set(print, row)
      watcher.observe(print)
    }
  }

  const cardOf = (sig: string): HTMLElement | null => {
    for (const one of body.querySelectorAll<HTMLElement>(`.${ROOT}-card`)) if (one.dataset['sig'] === sig) return one
    return null
  }
  const partOf = (scope: ParentNode, part: string): HTMLElement | null => scope.querySelector<HTMLElement>(`[data-part="${part}"]`)

  /** Lay a print face up or face down. The face that cannot be seen cannot be reached. */
  const lay = (card: HTMLElement, over: boolean): void => {
    card.classList.toggle('is-turned', over)
    card.parentElement?.classList.toggle('is-open', over)
    const front = card.querySelector<HTMLElement>(`.${ROOT}-front`)
    const back = card.querySelector<HTMLElement>(`.${ROOT}-back`)
    front?.toggleAttribute('inert', over)
    front?.setAttribute('aria-hidden', over ? 'true' : 'false')
    back?.toggleAttribute('inert', !over)
    back?.setAttribute('aria-hidden', over ? 'false' : 'true')
  }

  /** Turn a print over (or back); the one turned before goes face up; focus follows to the face now up. */
  const turn = (sig: string, over: boolean): void => {
    if (over && turned && turned !== sig) {
      const before = cardOf(turned)
      if (before) lay(before, false)
    }
    if (over) turned = sig
    else if (turned === sig) turned = null
    const card = cardOf(sig)
    if (!card) return
    lay(card, over)
    const target = over ? partOf(card, 'open') ?? partOf(card, 'turn-back') : partOf(card, 'front')
    target?.focus()
  }

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || !actions.close) return
    event.preventDefault()
    event.stopPropagation()
    actions.close()
  }
  root.addEventListener('keydown', onKey)

  /** Show a picture in a print once it has loaded; a picture that will not load leaves the words. */
  const show = (print: HTMLElement, url: string): void => {
    const img = print.querySelector<HTMLImageElement>(`.${ROOT}-picture`)
    if (!img || img.dataset['src'] === url) return
    img.dataset['src'] = url
    print.classList.remove('is-words')
    img.onload = () => { if (img.dataset['src'] === url) print.classList.add('has-picture') }
    img.onerror = () => {
      if (img.dataset['src'] !== url) return
      print.classList.remove('has-picture')
      print.classList.add('is-words')
    }
    img.src = url
    if (img.complete && img.naturalWidth > 0) print.classList.add('has-picture')
  }

  /** The day on the back, as a postmark: the weekday, the day and month, the year. */
  const postmark = (when: number | undefined): HTMLElement => {
    const mark = make('span', `${ROOT}-postmark`)
    const day = dateOf(when, { weekday: 'long' })
    const date = dateOf(when, { day: 'numeric', month: 'long' })
    const year = dateOf(when, { year: 'numeric' })
    if (!day && !date && !year) return mark
    mark.setAttribute('aria-label', dateOf(when, { dateStyle: 'full' }))
    for (const [part, text] of [['day', day], ['date', date], ['year', year]] as const) {
      if (!text) continue
      const line = make('span', `${ROOT}-postmark-${part}`, text)
      line.setAttribute('aria-hidden', 'true')
      mark.append(line)
    }
    return mark
  }

  const prints: [HTMLElement, WallCard][] = []

  const card = (row: WallCard, deal: number, cigar: { said: string; folded: boolean }, piled: boolean): HTMLLIElement => {
    const place = make('li', `${ROOT}-place`)
    const lie = wallLie(row.sig)
    const item = make('div', `${ROOT}-card`)
    item.dataset['sig'] = row.sig
    item.style.setProperty('--turn', `${lie.turn}deg`)
    // A print alone lies a little high or low; a print in a pile lies square to the others, so what shows of each is exact.
    if (!piled) item.style.setProperty('--nudge', `${lie.nudge}rem`)
    if (!dealt.has(row.sig)) {
      item.classList.add('is-new')
      item.style.setProperty('--deal', String(deal))
    }
    const leaf = make('div', `${ROOT}-leaf`)
    const when = dateOf(row.when)
    const by = wallWriterWords(say, row)

    // The face: the whole print is the press that turns it over.
    const front = make('div', `${ROOT}-face ${ROOT}-front`)
    const press = button(`${ROOT}-turn`, '', 'front')
    press.append(make('span', `${ROOT}-hidden`, row.name))
    const print = make('span', `${ROOT}-print`)
    print.setAttribute('aria-hidden', 'true')
    if (row.cover) print.dataset['cover'] = row.cover
    if (!row.cover || missed.has(row.cover)) print.classList.add('is-words')
    const words = make('span', `${ROOT}-words`)
    const written = make('span', `${ROOT}-words-cigar`, cigar.said)
    if (cigar.folded) written.dataset['folded'] = ''
    const mark = make('span', `${ROOT}-words-mark`, '✒')
    words.append(make('span', `${ROOT}-words-name`, row.name), make('span', `${ROOT}-words-rule`), make('span', `${ROOT}-words-when`, when), written, mark)
    const img = make('img', `${ROOT}-picture`)
    img.alt = ''
    img.decoding = 'async'
    img.draggable = false
    const slipDay = make('span', `${ROOT}-print-day`)
    if (when) slipDay.append(make('bdi', '', when))
    print.append(words, img, slipDay)
    const caption = make('span', `${ROOT}-caption`)
    // Who and when, each isolated: a name or a date never reorders the other in a right-to-left language.
    const said = make('span', `${ROOT}-by`)
    said.append(make('bdi', '', by))
    if (when) said.append(' · ', make('bdi', '', when))
    caption.append(said, make('span', `${ROOT}-hint`, say('journal.wall.card.turn')))
    press.append(print, caption)
    press.addEventListener('click', () => turn(row.sig, true))
    front.append(press)
    const known = row.cover ? pictures.get(row.cover) : undefined
    if (known) show(print, known)
    prints.push([print, row])

    // The back: the reverse of a print, pressed as a whole to turn it face up.
    const back = make('div', `${ROOT}-face ${ROOT}-back`)
    back.setAttribute('role', 'group')
    back.setAttribute('aria-label', row.name)
    const panel = make('div', `${ROOT}-back-panel`)
    const sign = make('p', `${ROOT}-back-sign`)
    sign.append(make('bdi', '', by))
    const cigarLine = make('p', `${ROOT}-back-cigar`, cigar.said)
    if (cigar.folded) cigarLine.dataset['folded'] = ''
    panel.append(
      sign,
      make('p', `${ROOT}-back-name`, row.name),
      cigarLine,
      postmark(row.when),
      make('p', `${ROOT}-back-where`, say('journal.wall.card.where', { hosts: listOf(row.hosts.length ? row.hosts : [row.writer.host]) })),
    )
    const acts = make('div', `${ROOT}-back-acts`)
    if (actions.open) {
      const open = button(`${ROOT}-tab ${ROOT}-open`, say('journal.wall.door.open'), 'open')
      open.addEventListener('click', () => actions.open?.(row))
      acts.append(open)
    }
    acts.append(button(`${ROOT}-quiet ${ROOT}-turn-back`, say('journal.wall.card.turn-back'), 'turn-back'))
    panel.append(acts)
    back.append(panel)
    back.addEventListener('click', event => {
      if ((event.target as Element | null)?.closest?.('[data-part="open"]')) return
      turn(row.sig, false)
    })

    leaf.append(front, back)
    item.append(leaf)
    place.append(item)
    lay(item, turned === row.sig)

    item.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !item.classList.contains('is-turned')) return
      event.preventDefault()
      event.stopPropagation()
      turn(row.sig, false)
    })
    item.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || reducedMotion()) return
      const box = item.getBoundingClientRect()
      if (!box.width || !box.height) return
      const x = (event.clientX - box.left) / box.width - 0.5
      const y = (event.clientY - box.top) / box.height - 0.5
      item.style.setProperty('--tilt-x', `${(-y * TILT_DEG).toFixed(2)}deg`)
      item.style.setProperty('--tilt-y', `${(x * TILT_DEG).toFixed(2)}deg`)
    })
    item.addEventListener('pointerleave', () => {
      item.style.removeProperty('--tilt-x')
      item.style.removeProperty('--tilt-y')
    })
    return place
  }

  const group = (one: WallGroup): HTMLElement => {
    const section = make('section', `${ROOT}-group`)
    const key = one.cigar || '-'
    if (!banded.has(key)) section.classList.add('is-new')
    const band = make('header', `${ROOT}-band`)
    const tag = make('div', `${ROOT}-tag`)
    const name = make('h2', `${ROOT}-group-name`, one.cigar ? one.label || say('journal.wall.group.unspelled') : say('journal.wall.group.unnamed'))
    if (!one.cigar) name.dataset['unnamed'] = ''
    else if (one.folded && one.label) name.dataset['folded'] = ''
    tag.append(name)
    const counts = [
      wallCountWords(say, 'journal.wall.count.entries', one.cards.length),
      wallCountWords(say, 'journal.wall.count.writers', one.writers),
    ].filter(Boolean).join(' · ')
    if (counts) tag.append(make('p', `${ROOT}-counts`, counts))
    band.append(tag)
    section.setAttribute('aria-label', name.textContent ?? '')
    const pile = make('ul', `${ROOT}-pile`)
    let deal = 0
    for (const row of one.cards) {
      // The cigar as this row wrote it, else as its group is labelled: what the back and a card of words say.
      const said = row.cigarSaid || (one.cigar ? one.label : '')
      const folded = row.cigarSaid ? row.cigarFolded === true : one.folded === true
      pile.append(card(row, dealt.has(row.sig) ? 0 : deal++, { said, folded: folded && !!said }, one.cards.length > 1))
    }
    section.append(band, pile)
    return section
  }

  /** The empty table: one pinned card. It begins an entry only where the door can. */
  const note = (zone: string): HTMLElement => {
    const box = make('div', `${ROOT}-note`)
    const can = !!actions.write
    const title = can ? 'journal.wall.door.empty.title' : 'journal.wall.door.quiet.title'
    const words = can
      ? (zone ? say('journal.wall.door.empty.body', { zone }) : say('journal.wall.door.empty.body-here'))
      : (zone ? say('journal.wall.door.quiet.body', { zone }) : say('journal.wall.door.quiet.body-here'))
    box.append(make('h2', `${ROOT}-note-title`, say(title)), make('p', `${ROOT}-note-body`, words))
    if (can) {
      box.append(button(`${ROOT}-quiet ${ROOT}-write`, say('journal.wall.empty.write'), 'write'))
      pressable(box, () => actions.write?.())
    }
    return box
  }

  const held = (): Held | null => {
    const active = document.activeElement as HTMLElement | null
    if (!active || active === root || !root.contains(active)) return null
    const order = [...body.querySelectorAll<HTMLElement>(`.${ROOT}-card`)].map(one => one.dataset['sig'] ?? '')
    const sig = active.closest<HTMLElement>(`.${ROOT}-card`)?.dataset['sig']
    return { ...(sig ? { sig } : {}), part: active.dataset['part'] ?? '', order }
  }

  const reachable = (node: HTMLElement | null): node is HTMLElement =>
    !!node && node.isConnected && !node.closest('[inert]') && !node.closest('[hidden]')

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
      const one = cardOf(was.sig)
      if (one) {
        const up = one.classList.contains('is-turned') ? partOf(one, 'open') ?? partOf(one, 'turn-back') : partOf(one, 'front')
        if (tryFocus(partOf(one, was.part)) || tryFocus(up)) return
      } else {
        const at = was.order.indexOf(was.sig)
        for (const sig of [...was.order.slice(at + 1), ...was.order.slice(0, Math.max(0, at)).reverse()]) {
          const other = cardOf(sig)
          if (other && tryFocus(partOf(other, 'front'))) return
        }
      }
    } else if (was.part && tryFocus(partOf(root, was.part))) return
    root.focus()
  }

  const update = (state: JournalDoorViewState): void => {
    const groups = (state.groups ?? []).filter(one => one.cards.length > 0)
    pictures = state.pictures ?? pictures
    const was = held()
    const words = journalDoorHeadWords(say, state.zone ?? '', groups)
    lead.textContent = words.lead
    total.textContent = words.total
    const unreached = state.unreached ?? []
    troubleText.textContent = state.failed
      ? say('journal.wall.error.failed')
      : unreached.length ? say('journal.wall.error.unreached', { hosts: listOf(unreached) }) : ''
    notice.hidden = state.loading || !troubleText.textContent
    loading.textContent = state.loading ? say('journal.wall.loading') : ''
    root.setAttribute('aria-busy', state.loading ? 'true' : 'false')

    const shown = new Set(groups.flatMap(one => one.cards.map(row => row.sig)))
    if (turned && !shown.has(turned)) turned = null
    watcher?.disconnect()
    prints.length = 0
    body.replaceChildren()
    if (shown.size > 0) {
      const list = make('div', `${ROOT}-groups`)
      for (const one of groups) list.append(group(one))
      body.append(list)
      for (const sig of shown) dealt.add(sig)
      for (const one of groups) banded.add(one.cigar || '-')
    } else if (!state.loading && !state.failed && !unreached.length) {
      // Empty only when the zone answered: then the table says so.
      body.append(note(state.zone ?? ''))
    }
    restore(was)
    watch(prints)
  }

  const picture = (cover: string, url: string): void => {
    if (!cover || !url) return
    const next = new Map(pictures)
    next.set(cover, url)
    pictures = next
    missed.delete(cover)
    for (const print of body.querySelectorAll<HTMLElement>(`.${ROOT}-print`)) {
      if (print.dataset['cover'] === cover) show(print, url)
    }
  }

  const missing = (cover: string): void => {
    if (!cover || pictures.has(cover)) return
    missed.add(cover)
    for (const print of body.querySelectorAll<HTMLElement>(`.${ROOT}-print`)) {
      if (print.dataset['cover'] === cover && !print.classList.contains('has-picture')) print.classList.add('is-words')
    }
  }

  return {
    element: root,
    update,
    picture,
    missing,
    dispose: () => {
      watcher?.disconnect()
      watcher = null
      root.removeEventListener('keydown', onKey)
      root.remove()
    },
  }
}
