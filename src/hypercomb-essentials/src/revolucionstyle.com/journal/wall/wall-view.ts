// revolucionstyle.com/journal/wall/wall-view.ts
//
// THE WALL, DRAWN (W1-10, made a table by W1-RICH). A table of entries you
// lift and turn over, not a grid (documentation/journal-art-direction.md,
// section 1: rich interaction, not work UX). The table is a linen-covered
// board in the window's light. Each smoke is a printed card of paper; the
// cards of one cigar (wall-read.ts `wallGroups`) lie in a PILE, slid one over
// the next so each shows its words, and the cigar's BAND is laid across the
// top of the pile: gold foil with a paper cartouche that carries the cigar's
// name and how many smoked it. Until the artifacts give stills, a card's face
// carries its words; a card is never live 3D.
//
//   - Cards are dealt onto the table as they arrive: each slides in from the
//     upper left and settles at its own small turn (the same for every reader
//     of the same row). Only a card not seen before is dealt; a redraw leaves
//     the table as it lies.
//   - Under the pointer (or the focus) a card is lifted out of its pile: it
//     rises, straightens, tilts toward the pointer and its shadow lengthens;
//     let go, it settles back where it lay.
//   - Pressed (a click, a tap, Enter or Space) it turns over and the pile
//     opens under it so its back can be read: where it came from, and, on a
//     row of a pool this reader opened, the offer to lay it face down for
//     every reader of the pool, saying in visible words what that does.
//     Escape or "Turn back" turns it face up again. One card is turned at a
//     time.
//   - HIDE IS LAYING THE CARD FACE DOWN. Hidden, the card stays on the table
//     where it lay, its back up, flat to the cloth, stamped as hidden from
//     your readers, with one press to turn it face up again (the same as the
//     Undo beside what was said). It leaves the table with the next read.
//   - The table is left by Escape or by its Close tab; sources are chosen
//     through the "Choose sources" tab, never a row of chips.
//   - A source that did not answer is named on a slip, with "Try again"; an
//     empty table is one blank card inviting the first entry, with one press
//     to write it.
//   - Reduced motion: nothing is dealt, travels or tilts; a card turning over
//     is a cross-fade, and a lift is its shadow alone.
//
// And as everywhere in the journal: a count is said only above zero; nothing is
// cut silently (a long name wraps, and the part of a card a pile covers holds
// no words); focus is always visible and never lost (a redraw puts it back
// where it was, or on the nearest thing that is still there); anything
// pressed is at least 2.75rem each way; every colour, size, space and time is
// a role of the look (decor/look/journal-look.ts), the band's foil the look's
// brass; every word is a key under `journal.wall.`.
//
// Framework-free and pure DOM: it owns its own listeners and nothing else. It
// reads nothing and registers nothing; wall-mount.ts hands it what to show.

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
} from '../../decor/look/journal-look.js'
import { journalWord } from '../words/journal-words.js'
import type { WallCard, WallGroup } from './wall-read.js'

export const JOURNAL_WALL_STYLE_ID = 'hc-journal-wall-style'
const ROOT = 'hc-journal-wall'

/** What the wall shows. */
export interface WallViewState {
  readonly groups: readonly WallGroup[]
  /** True while a source is still being read, or the sources are not yet known. */
  readonly loading: boolean
  /** No domain is on and no pool was opened for posts: the invitation says how to get some. */
  readonly unsourced: boolean
  /** The cards a Hide is running for, by signature. */
  readonly hiding?: ReadonlySet<string>
  /** One sentence after an act, '' for none. */
  readonly said?: string
  /** The sources that did not answer, as zones. */
  readonly unreached?: readonly string[]
  /** The read failed as a whole. */
  readonly failed?: boolean
  /** The last Hide can be taken back. */
  readonly undoable?: boolean
  /** The card just hidden, by signature: it lies face down in its pile (it
   *  is in `groups`, and counted nowhere) until the next read. */
  readonly facedown?: string
}

export interface WallViewActions {
  close(): void
  /** Hide a row of a pool this device opened. Offered only on such a row. */
  hide?(card: WallCard): void
  /** Take the last Hide back. */
  undo?(): void
  /** Read every source again. */
  retry?(): void
  /** Put the domain shelf up, to choose sources. */
  sources?(): void
  /** Begin an entry: the empty table's invitation. */
  write?(): void
}

export interface WallViewHandle {
  readonly element: HTMLElement
  update(state: WallViewState): void
  dispose(): void
}

type Say = (key: string, params?: Record<string, string | number>) => string

/** The words a participant types, named in the invitation as they are typed: never translated. */
export const WALL_WORDS = Object.freeze({ new: 'journal new', follow: 'follow <domain>', posts: 'journal posts' })

/** A count in words, or '' when there is none to say. Never "0 entries". */
export function wallCountWords(say: Say, key: string, count: number): string {
  return Number.isFinite(count) && count > 0 ? say(key, { count }) : ''
}

/** Who a card is by, in one line: the profile name, else the name a poster typed (said as typed), else where it came from. */
export function wallWriterWords(say: Say, card: WallCard): string {
  const writer = card.writer
  if (writer.name) return say('journal.wall.card.by', { name: writer.name })
  if (writer.typed) return say('journal.wall.card.typed', { name: writer.typed })
  const host = card.hosts[0] ?? writer.host
  return writer.domain ? say('journal.wall.card.from', { host }) : say('journal.wall.card.someone', { host })
}

/** How a card lies on the table: a small turn and a small nudge, the same for every reader of the same row. */
export function wallLie(sig: string): { turn: number; nudge: number } {
  const at = (from: number): number => {
    const value = parseInt(String(sig ?? '').slice(from, from + 4), 16)
    return Number.isFinite(value) ? value / 0xffff * 2 - 1 : 0
  }
  return { turn: Math.round(at(0) * 240) / 100, nudge: Math.round(at(4) * 50) / 100 }
}

const lang = (): string | undefined => (typeof document !== 'undefined' && document.documentElement.lang) || undefined

const dateOf = (seconds: number | undefined): string => {
  if (!Number.isSafeInteger(seconds) || (seconds as number) <= 0) return ''
  try {
    return new Intl.DateTimeFormat(lang(), { dateStyle: 'medium' }).format(new Date((seconds as number) * 1000))
  } catch { return '' }
}

/** Several hosts in one phrase, as the language joins a list. */
const listOf = (items: readonly string[]): string => {
  try { return new Intl.ListFormat(lang(), { style: 'long', type: 'conjunction' }).format(items) } catch { return items.join(', ') }
}

const reducedMotion = (): boolean => {
  try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true } catch { return false }
}

// ── the sheet ─────────────────────────────────────────────────────────

const TILT_DEG = 7
const R = ROOT
const v = (token: LookToken): string => lookVar(token)
/** A colour with what is behind it showing through. */
const veil = (colour: string, percent: number): string => `color-mix(in srgb,${colour} ${percent}%,transparent)`
/** Two colours mixed, `percent` of the first. */
const blend = (one: string, other: string, percent: number): string => `color-mix(in srgb,${one} ${percent}%,${other})`
const PRESS = `font:${fontOf('control')};min-width:${rem(TOUCH_MIN_REM)};min-height:${rem(TOUCH_MIN_REM)};cursor:pointer;`
const ARRIVE = easeCss(EASE.arrive)
const STATE = `${MOTION.state}ms ${ARRIVE}`
const BRASS = MATERIAL_TINT.brass

/** Paper in the window's light: the plate, a little deeper away from it. */
const PAPER = `linear-gradient(160deg,${v('plate')} 0%,${v('plate')} 46%,${blend(v('plate'), v('sunk'), 55)} 100%)`
/** The fibre of the sheet, barely there. */
const FIBRE = `repeating-linear-gradient(112deg,transparent 0 ${rem(0.4375)},${veil(v('sunk'), 40)} ${rem(0.4375)} ${rem(0.5)})`
/** The frame printed inside a card's edge, past a margin of plate. Printed, not a boundary: the card's edge is its paper and its shadow. */
const FRAME = `inset 0 0 0 ${rem(0.3125)} ${v('plate')},inset 0 0 0 ${rem(0.375)} ${v('hairline')}`
/** The frame of a tab that is pressed: gilt, so the press holds its edge on paper. */
const TAB = `inset 0 0 0 ${rem(0.1875)} ${v('plate')},inset 0 0 0 ${rem(0.25)} ${v('gilt')}`
/** A card's back: a printed lattice on the deeper paper. */
const LATTICE = [
  `repeating-linear-gradient(45deg,${veil(v('gilt'), 18)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.625)})`,
  `repeating-linear-gradient(-45deg,${veil(v('gilt'), 18)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.625)})`,
].join(',')
/** The cloth on the table: a fine weave in its own grounds, the window's light upper left. */
const CLOTH = [
  `radial-gradient(120% 90% at 8% 0%,${veil(v('groundLit'), 92)} 0%,transparent 58%)`,
  `radial-gradient(130% 110% at 100% 100%,${veil(v('groundFar'), 95)} 0%,transparent 60%)`,
  `repeating-linear-gradient(0deg,${veil(v('groundFar'), 45)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.1875)})`,
  `repeating-linear-gradient(90deg,${veil(v('groundFar'), 38)} 0 ${rem(0.0625)},transparent ${rem(0.0625)} ${rem(0.25)})`,
].join(',')
/** A cigar band's foil: the look's brass, lit along its top, embossed with fine stripes, rimmed. */
const FOIL = [
  `linear-gradient(180deg,${veil(BRASS.bright, 90)} 0%,transparent 40%,transparent 62%,${veil(BRASS.shade, 75)} 100%)`,
  `repeating-linear-gradient(90deg,transparent 0 ${rem(0.3125)},${veil(BRASS.shade, 26)} ${rem(0.3125)} ${rem(0.375)})`,
  `linear-gradient(180deg,${BRASS.shade} 0 ${rem(0.1875)},transparent ${rem(0.1875)} calc(100% - ${rem(0.1875)}),${BRASS.shade} calc(100% - ${rem(0.1875)}))`,
].join(',')
/** A brass head: a pin through a card into the table. */
const PIN = `radial-gradient(circle at 35% 30%,${BRASS.bright} 0%,${BRASS.base} 55%,${BRASS.shade} 100%)`
/** The cartouche's name: the title's face, a little smaller to sit on a band. */
const BAND_NAME: TypeStyle = { ...TYPE.title, size: 1.25, line: 1.25 }
/** How much of each card's foot holds no words, and how much of it the card after covers. */
const TAIL = 3.25
const TUCK = 2.5

// Small words on a card or a band (its date, its hint, its name on the back,
// the band's counts) are written darker and a little heavier than the
// look's caption: the quiet ink passes by its colour, but thin italic
// strokes on ruled paper read under 4.5 on the still itself.
const SMALL: TypeStyle = { ...TYPE.caption, weight: 500 }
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
.${R}-heading::before{content:'';position:absolute;top:${rem(SPACE.sm)};left:50%;width:${rem(0.625)};height:${rem(0.625)};margin-left:${rem(-0.3125)};
  border-radius:${RADIUS.round};background-image:${PIN};box-shadow:${rem(0.0625)} ${rem(0.125)} ${rem(0.125)} ${veil(v('shadow'), 35)};}
.${R}-title{margin:0;font:${fontOf('header')};color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-lead{margin:${rem(SPACE.xs)} 0 0;font:${fontOf('caption')};color:${v('inkQuiet')};}
.${R}-total{margin:${rem(SPACE.sm)} 0 0;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('inkQuiet')};}
.${R}-total:empty{display:none;}
.${R}-marks{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.sm)};margin-inline-start:auto;padding-top:${rem(SPACE.xs)};}
.${R}-mark,.${R}-press{${PRESS}display:inline-flex;align-items:center;justify-content:center;gap:${rem(SPACE.sm)};padding:0 ${rem(SPACE.lg)};border:0;border-radius:${RADIUS.control};
  background-color:${v('plate')};background-image:${PAPER};box-shadow:${TAB},${elevation('rest')};color:${v('inkLoud')};text-align:center;
  transition:transform ${STATE},box-shadow ${STATE},background-color ${STATE};}
.${R}-mark:hover,.${R}-press:hover{transform:translateY(${rem(-0.125)});box-shadow:${TAB},${elevation('lifted')};}
.${R}-mark:active,.${R}-press:active{transform:none;box-shadow:${TAB},${elevation('contact')};}
.${R}-mark:focus-visible,.${R}-press:focus-visible{${focusRingCased(undefined, elevation('lifted'))};}
.${R}-close::before{content:'\\2715';font-weight:600;}
.${R}-press[aria-disabled="true"]{cursor:progress;color:${v('inkQuiet')};background-color:${v('sunk')};background-image:none;transform:none;box-shadow:${TAB},${elevation('contact')};}
.${R}-notice{max-width:80rem;margin:0 auto ${rem(SPACE.lg)};display:flex;flex-direction:column;align-items:flex-start;gap:${rem(SPACE.sm)};}
.${R}-notice-row{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.xs)} ${rem(SPACE.md)};max-width:100%;
  padding:${rem(SPACE.sm)} ${rem(SPACE.sm)} ${rem(SPACE.sm)} ${rem(SPACE.lg)};border-radius:${RADIUS.control};
  background-color:${v('plate')};background-image:${PAPER};box-shadow:${elevation('rest')};transform:rotate(calc(0.4deg * var(--sway)));}
.${R}-notice-row[hidden]{display:none;}
.${R}-said{margin:0;font:${fontOf('control')};color:${v('inkLoud')};}
.${R}-said:focus-visible{${focusRingCased()};}
.${R}-trouble{margin:0;font:${fontOf('control')};color:${v('alert')};display:flex;align-items:center;gap:${rem(SPACE.sm)};}
.${R}-trouble-icon{flex:none;display:inline-grid;place-items:center;width:${rem(1.375)};height:${rem(1.375)};
  border:${rem(0.125)} solid currentColor;border-radius:${RADIUS.round};font:${fontOf('label')};}
.${R}-primary{${PRESS}padding:0 ${rem(SPACE.lg)};border:0;border-radius:${RADIUS.control};
  background:${v('accentFill')};color:${v('accentInk')};box-shadow:${elevation('rest')};
  transition:box-shadow ${STATE},transform ${MOTION.settle}ms ${ARRIVE};}
.${R}-primary:hover{box-shadow:${elevation('lifted')};transform:translateY(${rem(-0.125)});}
.${R}-primary:active{box-shadow:${elevation('contact')};transform:none;}
.${R}-primary:focus-visible{${focusRingCased(undefined, elevation('lifted'))};}
.${R}-loading{margin:${rem(SPACE.lg)} auto 0;max-width:80rem;font:${fontOf('caption')};color:${v('inkQuiet')};}
.${R}-loading:empty{display:none;}
.${R}-groups{max-width:80rem;margin:0 auto;padding-top:${rem(SPACE.md)};display:flex;flex-wrap:wrap;align-items:flex-start;gap:${rem(SPACE.xxxl)} ${rem(SPACE.xxl)};}
.${R}-group{position:relative;flex:1 1 17rem;min-width:0;max-width:min(100%,22rem);}
.${R}-group-head{position:relative;z-index:30;display:flex;justify-content:center;margin:0 ${rem(-SPACE.md)} ${rem(-1.25)};padding:${rem(SPACE.sm)} ${rem(SPACE.lg)};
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
.${R}-spread{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;--tail:${rem(TAIL)};--tuck:${rem(TUCK)};}
.${R}-place{position:relative;min-width:0;perspective:60rem;}
.${R}-place+.${R}-place{margin-top:calc(-1 * var(--tuck));transition:margin-top ${MOTION.settle}ms ${ARRIVE};}
.${R}-place.is-open+.${R}-place,.${R}-place.is-down+.${R}-place{margin-top:${rem(SPACE.md)};}
.${R}-place:hover,.${R}-place:focus-within{z-index:20;}
.${R}-place.is-open{z-index:21;}
.${R}-card{position:relative;transform-style:preserve-3d;
  transform:translateY(var(--nudge,0rem)) rotate(calc(var(--turn,0deg) * var(--sway)));
  transition:transform ${MOTION.settle}ms ${ARRIVE};}
.${R}-card:not(.is-down):hover,.${R}-card:not(.is-down):focus-within{
  transform:translateY(calc(var(--nudge,0rem) - ${rem(0.5)})) rotate(0deg) rotateX(var(--tilt-x,0deg)) rotateY(var(--tilt-y,0deg));
  transition-duration:${MOTION.state}ms;}
.${R}-card.is-new{animation:${R}-deal ${MOTION.depth}ms ${ARRIVE} backwards;animation-delay:calc(var(--deal,0) * 60ms + 80ms);}
.${R}-group.is-new .${R}-group-head{animation:${R}-band ${MOTION.depth}ms ${ARRIVE} backwards;}
.${R}-card.is-laying{animation:${R}-lay ${MOTION.depth}ms ${ARRIVE} backwards;}
.${R}-leaf{position:relative;transform-style:preserve-3d;transition:transform ${MOTION.depth}ms ${easeCss(EASE.camera)};}
.${R}-card.is-turned .${R}-leaf{transform:rotateY(180deg);}
.${R}-face{position:relative;display:flex;flex-direction:column;min-height:${rem(11.5)};
  backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:${RADIUS.card};
  background-color:${v('plate')};background-image:${FIBRE},${PAPER};box-shadow:${FRAME},${elevation('rest')};transition:box-shadow ${STATE},opacity ${STATE};}
.${R}-back{position:absolute;inset:0;transform:rotateY(180deg);padding:${rem(0.625)};
  background-color:${v('sunk')};background-image:${LATTICE};box-shadow:inset 0 0 0 ${rem(0.0625)} ${veil(v('gilt'), 45)},${elevation('rest')};}
.${R}-card.is-turned .${R}-front{position:absolute;inset:0;}
.${R}-card.is-turned .${R}-back{position:relative;inset:auto;}
.${R}-card:not(.is-down):hover .${R}-face,.${R}-card:not(.is-down):focus-within .${R}-face{box-shadow:${FRAME},${elevation('lifted')};}
.${R}-card:not(.is-down):hover .${R}-back,.${R}-card:not(.is-down):focus-within .${R}-back{box-shadow:inset 0 0 0 ${rem(0.0625)} ${veil(v('gilt'), 45)},${elevation('lifted')};}
.${R}-card:active .${R}-front{box-shadow:${FRAME},${elevation('contact')};}
.${R}-card:not(.is-turned) .${R}-back,.${R}-card.is-turned .${R}-front{pointer-events:none;}
.${R}-front::after{content:'';position:absolute;inset-inline-end:0;bottom:0;width:${rem(1.375)};height:${rem(1.375)};pointer-events:none;
  border-start-start-radius:${RADIUS.card};background:linear-gradient(315deg,${v('ground')} 50%,${v('sunk')} 50%);}
.${R}-front:dir(rtl)::after{background:linear-gradient(45deg,${v('ground')} 50%,${v('sunk')} 50%);}
.${R}-turn{position:relative;display:flex;flex-direction:column;gap:${rem(SPACE.xs)};flex:1;width:100%;min-height:${rem(11.5)};margin:0;
  padding:${rem(SPACE.lg + SPACE.xs)} ${rem(SPACE.lg + SPACE.xs)} var(--tail);text-align:start;background:transparent;border:0;border-radius:${RADIUS.card};
  color:inherit;font:inherit;cursor:pointer;}
.${R}-place:first-child .${R}-turn{padding-top:${rem(SPACE.xl + SPACE.sm)};}
.${R}-place:first-child .${R}-back{padding-top:${rem(SPACE.xl + SPACE.xs)};}
.${R}-turn:focus-visible{${focusRingCased(undefined, elevation('lifted'))};}
.${R}-card-name{display:block;font:${fontOf('lead')};font-weight:600;color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-card-rule{display:block;height:0;margin:${rem(SPACE.xs)} 0;border-top:${rem(SPACE.hair)} solid ${v('hairline')};width:3rem;}
.${R}-card-by{display:block;font:${fontOf('body')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-card-when{display:block;font:${fontOf(SMALL)};color:${v('inkLoud')};}
.${R}-card-when:empty{display:none;}
.${R}-card-hint{position:absolute;inset-inline-start:${rem(SPACE.lg + SPACE.xs)};inset-inline-end:${rem(SPACE.xl + SPACE.sm)};bottom:${rem(SPACE.md)};
  font:${fontOf(SMALL)};color:${v('inkLoud')};opacity:0;transition:opacity ${STATE};}
.${R}-card:hover .${R}-card-hint,.${R}-turn:focus-visible .${R}-card-hint,.${R}-place:last-child .${R}-card-hint{opacity:1;}
@media (hover:none){.${R}-card-hint{opacity:1;}}
.${R}-back-panel{flex:1;display:flex;flex-direction:column;gap:${rem(SPACE.sm)};padding:${rem(SPACE.md)} ${rem(SPACE.lg)};
  border-radius:${RADIUS.control};background-color:${v('plate')};background-image:${PAPER};box-shadow:${FRAME},${elevation('contact')};}
.${R}-back-name{margin:0;font:${fontOf(SMALL)};color:${v('inkLoud')};overflow-wrap:anywhere;}
.${R}-back-where{margin:0;font:${fontOf('body')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-back-note{margin:0;font:${fontOf('caption')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${R}-back-acts{margin-top:auto;padding-top:${rem(SPACE.sm)};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:${rem(SPACE.sm)};}
.${R}-hide::before{content:'\\21B7';font-weight:600;}
.${R}-card.is-down .${R}-face{box-shadow:inset 0 0 0 ${rem(0.0625)} ${veil(v('gilt'), 45)},${elevation('contact')};}
.${R}-card.is-down .${R}-back-panel{align-items:flex-start;}
.${R}-stamp{display:inline-block;max-width:100%;margin:0 0 ${rem(SPACE.xs)};padding:${rem(SPACE.xs)} ${rem(SPACE.md)};
  border:${rem(0.125)} solid ${v('nameRed')};border-radius:${RADIUS.control};background-color:${v('plate')};
  font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('nameRed')};overflow-wrap:anywhere;
  transform:rotate(-3deg);transform-origin:0 50%;}
.${R}-face-up::before{content:'\\21B6';font-weight:600;}
.${R}-note{position:relative;max-width:34rem;margin:${rem(SPACE.xxl)} auto 0;padding:${rem(SPACE.xxl)} ${rem(SPACE.xl)} ${rem(SPACE.xl)};text-align:center;
  border-radius:${RADIUS.card};background-color:${v('plate')};
  background-image:repeating-linear-gradient(180deg,transparent 0 ${rem(1.6875)},${veil(v('hairline'), 45)} ${rem(1.6875)} ${rem(1.75)}),${PAPER};
  background-position:0 ${rem(4.25)},0 0;box-shadow:${FRAME},${elevation('rest')};transform:rotate(calc(-0.8deg * var(--sway)));}
.${R}-note::before{content:'';position:absolute;top:${rem(SPACE.md)};left:50%;width:${rem(0.625)};height:${rem(0.625)};margin-left:${rem(-0.3125)};
  border-radius:${RADIUS.round};background-image:${PIN};box-shadow:${rem(0.0625)} ${rem(0.125)} ${rem(0.125)} ${veil(v('shadow'), 35)};}
.${R}-note-title{margin:0 0 ${rem(SPACE.sm)};font:${fontOf('title')};color:${v('inkLoud')};}
.${R}-note-title::before{content:'\\2712';display:block;margin-bottom:${rem(SPACE.xs)};font:${fontOf('title')};color:${v('inkPlain')};}
.${R}-note-body{margin:0;font:${fontOf('lead')};color:${v('inkPlain')};}
.${R}-note-act{margin:${rem(SPACE.xl)} 0 0;}
@keyframes ${R}-deal{from{opacity:0;transform:translate(${rem(-1.25)},${rem(-2.25)}) rotate(-8deg);}}
@keyframes ${R}-band{from{opacity:0;transform:translateY(${rem(-0.75)}) rotate(-3deg) scaleX(0.94);}}
@keyframes ${R}-lay{from{transform:translateY(${rem(-0.75)}) rotate(0deg);}}
@keyframes ${R}-fade{from{opacity:0;}}
@media (max-width:30rem){
  .${R}{padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.xxl)};--sway:0.5;}
  .${R}-heading{padding:${rem(SPACE.md)} ${rem(SPACE.lg)} ${rem(SPACE.sm)};}
  .${R}-title{font:${fontOf('title')};}
  .${R}-group{flex-basis:100%;}
  .${R}-group-head{margin-inline:${rem(-SPACE.sm)};}
  .${R}-face,.${R}-turn{min-height:${rem(9.5)};}
}
@media (prefers-reduced-motion:reduce){
  .${R}-card,.${R}-card:not(.is-down):hover,.${R}-card:not(.is-down):focus-within{
    transform:translateY(var(--nudge,0rem)) rotate(calc(var(--turn,0deg) * var(--sway)));transition:none;}
  .${R}-card.is-new,.${R}-group.is-new .${R}-group-head,.${R}-card.is-laying{animation:${R}-fade ${MOTION.state}ms linear backwards;animation-delay:0ms;}
  .${R}-place+.${R}-place{transition:none;}
  .${R}-leaf,.${R}-card.is-turned .${R}-leaf,.${R}-back{transform:none;transition:none;}
  .${R}-back{opacity:0;}
  .${R}-card.is-turned .${R}-front{opacity:0;}
  .${R}-card.is-turned .${R}-back{opacity:1;}
  .${R}-primary,.${R}-primary:hover,.${R}-mark:hover,.${R}-press:hover{transform:none;}
}
`

/** Put the wall's sheet in the document once. */
export function ensureWallStyle(doc: Document = document): void {
  if (doc.getElementById(JOURNAL_WALL_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = JOURNAL_WALL_STYLE_ID
  style.textContent = STYLE
  doc.head.appendChild(style)
}

/** The wall's sheet, for a still or a spec to read. */
export const WALL_CSS = STYLE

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

/** Where focus was before a redraw: on a card (which part of it), or on one of the table's own controls. */
interface Held { readonly sig?: string; readonly part: string; readonly order: readonly string[] }

let described = 0

/**
 * The wall as an element. `update` draws it again from what it is handed;
 * `dispose` takes its listeners off. Escape, or the close tab, asks to close.
 */
export function journalWall(actions: WallViewActions, say: Say = journalWord): WallViewHandle {
  ensureWallStyle()
  const root = make('section', ROOT)
  root.setAttribute('style', `${lookVars()};font-size:1rem;`)
  root.setAttribute('aria-label', say('journal.wall.label'))
  root.setAttribute('data-consumes-wheel', '')
  root.tabIndex = -1

  const head = make('header', `${ROOT}-head`)
  const heading = make('div', `${ROOT}-heading`)
  const title = make('h1', `${ROOT}-title`, say('journal.wall.title'))
  const lead = make('p', `${ROOT}-lead`, say('journal.wall.lead'))
  const total = make('p', `${ROOT}-total`)
  heading.append(title, lead, total)
  const marks = make('div', `${ROOT}-marks`)
  if (actions.sources) {
    const sources = button(`${ROOT}-mark ${ROOT}-sources`, say('journal.wall.sources'), 'sources')
    sources.addEventListener('click', () => actions.sources?.())
    marks.append(sources)
  }
  const close = button(`${ROOT}-mark ${ROOT}-close`, say('journal.wall.close'), 'close')
  close.addEventListener('click', () => actions.close())
  marks.append(close)
  head.append(heading, marks)

  // The table's notices: what an act did (and Undo), and what did not answer (and Try again).
  const notice = make('div', `${ROOT}-notice`)
  const saidRow = make('div', `${ROOT}-notice-row`)
  const said = make('p', `${ROOT}-said`)
  said.setAttribute('role', 'status')
  said.tabIndex = -1
  said.dataset['part'] = 'said'
  const undo = button(`${ROOT}-press ${ROOT}-undo`, say('journal.wall.hide.undo'), 'undo')
  undo.addEventListener('click', () => actions.undo?.())
  saidRow.append(said, undo)
  const troubleRow = make('div', `${ROOT}-notice-row`)
  const trouble = make('p', `${ROOT}-trouble`)
  trouble.setAttribute('role', 'alert')
  const icon = make('span', `${ROOT}-trouble-icon`, '!')
  icon.setAttribute('aria-hidden', 'true')
  const troubleText = make('span', `${ROOT}-trouble-text`)
  trouble.append(icon, troubleText)
  const retry = button(`${ROOT}-press ${ROOT}-retry`, say('journal.wall.error.retry'), 'retry')
  retry.addEventListener('click', () => actions.retry?.())
  troubleRow.append(trouble, retry)
  notice.append(saidRow, troubleRow)

  const loading = make('p', `${ROOT}-loading`)
  loading.setAttribute('aria-live', 'polite')
  const body = make('div', `${ROOT}-body`)
  root.append(head, notice, loading, body)

  /** The card a reader has turned over, by signature: one at a time, kept across redraws. */
  let turned: string | null = null
  let hiding: ReadonlySet<string> = new Set<string>()
  /** The card lying face down, and whether it may be turned face up now. */
  let facedown = ''
  let undoable = false
  /** Cards and piles already on the table: only what was not is dealt. */
  const dealt = new Set<string>()
  const banded = new Set<string>()
  /** The card last laid face down, so it is set down once, not at every redraw. */
  let laid = ''

  const cardOf = (sig: string): HTMLElement | null => {
    for (const one of body.querySelectorAll<HTMLElement>(`.${ROOT}-card`)) if (one.dataset['sig'] === sig) return one
    return null
  }
  const partOf = (scope: ParentNode, part: string): HTMLElement | null => scope.querySelector<HTMLElement>(`[data-part="${part}"]`)

  /** Lay a card face up or face down. The face that cannot be seen cannot be reached. */
  const lay = (card: HTMLElement, over: boolean): void => {
    card.classList.toggle('is-turned', over)
    card.parentElement?.classList.toggle('is-open', over && !card.classList.contains('is-down'))
    const front = card.querySelector<HTMLElement>(`.${ROOT}-front`)
    const back = card.querySelector<HTMLElement>(`.${ROOT}-back`)
    front?.toggleAttribute('inert', over)
    front?.setAttribute('aria-hidden', over ? 'true' : 'false')
    back?.toggleAttribute('inert', !over)
    back?.setAttribute('aria-hidden', over ? 'false' : 'true')
  }

  /** Turn a card over (or back), the one turned before laid face up again; focus follows to the face now up. */
  const turn = (sig: string, over: boolean): void => {
    if (over && turned && turned !== sig) {
      const before = cardOf(turned)
      if (before && !before.classList.contains('is-down')) lay(before, false)
    }
    if (over) turned = sig
    else if (turned === sig) turned = null
    const card = cardOf(sig)
    if (!card || card.classList.contains('is-down')) return
    lay(card, over)
    const target = over ? partOf(card, 'hide') ?? partOf(card, 'turn-back') : partOf(card, 'front')
    target?.focus()
  }

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    event.stopPropagation()
    actions.close()
  }
  root.addEventListener('keydown', onKey)

  /** The back of a card face up: where it came from, and on a row of the reader's own pool, Hide with what it does. */
  const backOf = (row: WallCard, panel: HTMLElement): void => {
    panel.append(
      make('p', `${ROOT}-back-name`, row.name),
      make('p', `${ROOT}-back-where`, say('journal.wall.card.where', { hosts: listOf(row.hosts.length ? row.hosts : [row.writer.host]) })),
    )
    const acts = make('div', `${ROOT}-back-acts`)
    if (row.posted && actions.hide) {
      const noteId = `${ROOT}-note-${++described}`
      const note = make('p', `${ROOT}-back-note`, say('journal.wall.card.hide-note', { page: row.hosts[0] ?? row.posted.page }))
      note.id = noteId
      panel.append(note)
      const busy = hiding.has(row.sig)
      const hide = button(`${ROOT}-press ${ROOT}-hide`, say(busy ? 'journal.wall.card.hiding' : 'journal.wall.card.hide'), 'hide')
      hide.setAttribute('aria-describedby', noteId)
      // Busy, it keeps its focus: marked, not disabled, and a second press does nothing.
      if (busy) hide.setAttribute('aria-disabled', 'true')
      hide.addEventListener('click', () => { if (!hiding.has(row.sig)) actions.hide?.(row) })
      acts.append(hide)
    }
    const turnBack = button(`${ROOT}-mark ${ROOT}-turn-back`, say('journal.wall.card.turn-back'), 'turn-back')
    turnBack.addEventListener('click', () => turn(row.sig, false))
    acts.append(turnBack)
    panel.append(acts)
  }

  /** The back of a card laid face down: the stamp that says so, and the press that turns it face up. */
  const downOf = (row: WallCard, panel: HTMLElement): void => {
    const stamp = make('p', `${ROOT}-stamp`, say('journal.wall.card.face-down'))
    const up = button(`${ROOT}-press ${ROOT}-face-up`, say('journal.wall.card.face-up'), 'face-up')
    if (!(undoable && actions.undo)) up.setAttribute('aria-disabled', 'true')
    up.addEventListener('click', () => { if (undoable) actions.undo?.() })
    const acts = make('div', `${ROOT}-back-acts`)
    acts.append(up)
    panel.append(stamp, make('p', `${ROOT}-back-name`, row.name), acts)
  }

  const card = (row: WallCard, deal: number): HTMLLIElement => {
    const place = make('li', `${ROOT}-place`)
    const down = row.sig === facedown
    const lie = wallLie(row.sig)
    const item = make('div', `${ROOT}-card`)
    item.dataset['sig'] = row.sig
    item.style.setProperty('--turn', `${lie.turn}deg`)
    item.style.setProperty('--nudge', `${lie.nudge}rem`)
    if (!dealt.has(row.sig)) {
      item.classList.add('is-new')
      item.style.setProperty('--deal', String(deal))
    }
    if (down) {
      item.classList.add('is-down')
      place.classList.add('is-down')
      if (laid !== row.sig) { laid = row.sig; item.classList.add('is-laying') }
      if (turned === row.sig) turned = null
    }
    const leaf = make('div', `${ROOT}-leaf`)

    // The face: the whole of it is the press that turns the card over.
    const front = make('div', `${ROOT}-face ${ROOT}-front`)
    const press = button(`${ROOT}-turn`, '', 'front')
    press.append(
      make('span', `${ROOT}-card-name`, row.name),
      make('span', `${ROOT}-card-rule`),
      make('span', `${ROOT}-card-by`, wallWriterWords(say, row)),
      make('span', `${ROOT}-card-when`, dateOf(row.when)),
      make('span', `${ROOT}-card-hint`, say('journal.wall.card.turn')),
    )
    press.querySelector(`.${ROOT}-card-rule`)?.setAttribute('aria-hidden', 'true')
    press.addEventListener('click', () => turn(row.sig, true))
    front.append(press)

    const back = make('div', `${ROOT}-face ${ROOT}-back`)
    back.setAttribute('role', 'group')
    back.setAttribute('aria-label', row.name)
    const panel = make('div', `${ROOT}-back-panel`)
    if (down) downOf(row, panel)
    else backOf(row, panel)
    back.append(panel)

    leaf.append(front, back)
    item.append(leaf)
    place.append(item)
    lay(item, down || turned === row.sig)

    // Escape on a turned card turns it back; the table is left only from a card face up.
    item.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !item.classList.contains('is-turned') || item.classList.contains('is-down')) return
      event.preventDefault()
      event.stopPropagation()
      turn(row.sig, false)
    })
    // Under the pointer it tilts toward it; let go, it settles. Never with reduced motion, never for a finger, never face down.
    item.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || reducedMotion() || item.classList.contains('is-down')) return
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
    // The band laid across the top of the pile: the cigar's name and how many smoked it.
    const top = make('header', `${ROOT}-group-head`)
    const tag = make('div', `${ROOT}-tag`)
    const name = make('h2', `${ROOT}-group-name`, one.cigar ? one.label || say('journal.wall.group.unspelled') : say('journal.wall.group.unnamed'))
    if (!one.cigar) name.dataset['unnamed'] = ''
    // A label all in lowercase is set in capitals for the eye; the words themselves are untouched.
    else if (one.folded && one.label) name.dataset['folded'] = ''
    tag.append(name)
    // A card face down is counted nowhere: it is hidden from every reader.
    const up = one.cards.filter(row => row.sig !== facedown)
    const writers = up.length === one.cards.length ? one.writers : new Set(up.map(row => row.writer.key)).size
    const counts = [
      wallCountWords(say, 'journal.wall.count.entries', up.length),
      wallCountWords(say, 'journal.wall.count.writers', writers),
    ].filter(Boolean).join(' · ')
    if (counts) tag.append(make('p', `${ROOT}-counts`, counts))
    top.append(tag)
    const spread = make('ul', `${ROOT}-spread`)
    let deal = 0
    for (const row of one.cards) spread.append(card(row, dealt.has(row.sig) ? 0 : deal++))
    section.append(top, spread)
    return section
  }

  const note = (heading: string, text: string): HTMLElement => {
    const box = make('div', `${ROOT}-note`)
    box.append(make('h2', `${ROOT}-note-title`, heading), make('p', `${ROOT}-note-body`, text))
    if (actions.write) {
      const act = make('p', `${ROOT}-note-act`)
      const write = button(`${ROOT}-primary ${ROOT}-write`, say('journal.wall.empty.write'), 'write')
      write.addEventListener('click', () => actions.write?.())
      act.append(write)
      box.append(act)
    }
    return box
  }

  /** Where focus is now, so a redraw can put it back. */
  const held = (): Held | null => {
    const active = document.activeElement as HTMLElement | null
    if (!active || active === root || !root.contains(active)) return null
    const order = [...body.querySelectorAll<HTMLElement>(`.${ROOT}-card`)].map(one => one.dataset['sig'] ?? '')
    const sig = active.closest<HTMLElement>(`.${ROOT}-card`)?.dataset['sig']
    return { ...(sig ? { sig } : {}), part: active.dataset['part'] ?? '', order }
  }

  /** Can this take focus now? Shown, not inert, not hidden. */
  const reachable = (node: HTMLElement | null): node is HTMLElement =>
    !!node && node.isConnected && !node.closest('[inert]') && !node.closest('[hidden]')

  /** The face of a card that is up now: its back's first press when turned or face down, else its front. */
  const upOf = (card: HTMLElement): HTMLElement | null =>
    card.classList.contains('is-down') ? partOf(card, 'face-up')
      : card.classList.contains('is-turned') ? partOf(card, 'hide') ?? partOf(card, 'turn-back')
        : partOf(card, 'front')

  /**
   * Put focus back after a redraw: on the same part of the same card; else that
   * card's face that is up; else the next card that is still there, else the
   * one before; else the line that says what happened; else the table itself,
   * so Escape still reaches it and a keyboard reader is never stranded.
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
      const card = cardOf(was.sig)
      if (card) {
        if (tryFocus(partOf(card, was.part)) || tryFocus(upOf(card))) return
      } else {
        const at = was.order.indexOf(was.sig)
        const after = was.order.slice(at + 1)
        const before = was.order.slice(0, Math.max(0, at)).reverse()
        for (const sig of [...after, ...before]) {
          const other = cardOf(sig)
          if (other && tryFocus(partOf(other, 'front'))) return
        }
      }
    } else if (was.part && tryFocus(partOf(root, was.part))) return
    if (said.textContent && tryFocus(said)) return
    root.focus()
  }

  const update = (state: WallViewState): void => {
    const groups = state.groups ?? []
    hiding = state.hiding ?? new Set<string>()
    facedown = state.facedown ?? ''
    undoable = state.undoable === true
    if (!facedown) laid = ''
    const count = groups.reduce((sum, one) => sum + one.cards.filter(row => row.sig !== facedown).length, 0)
    const was = held()

    total.textContent = wallCountWords(say, 'journal.wall.count.entries', count)
    said.textContent = state.said ?? ''
    undo.hidden = !(state.undoable && actions.undo)
    saidRow.hidden = !said.textContent && undo.hidden
    const unreached = state.unreached ?? []
    troubleText.textContent = state.failed
      ? say('journal.wall.error.failed')
      : unreached.length ? say('journal.wall.error.unreached', { hosts: listOf(unreached) }) : ''
    troubleRow.hidden = !troubleText.textContent
    retry.hidden = !actions.retry
    loading.textContent = state.loading ? say('journal.wall.loading') : ''
    root.setAttribute('aria-busy', state.loading ? 'true' : 'false')

    const shown = new Set(groups.flatMap(one => one.cards.map(row => row.sig)))
    if (turned && !shown.has(turned)) turned = null
    body.replaceChildren()
    if (shown.size > 0) {
      const list = make('div', `${ROOT}-groups`)
      for (const one of groups) if (one.cards.length) list.append(group(one))
      body.append(list)
      for (const sig of shown) dealt.add(sig)
      for (const one of groups) if (one.cards.length) banded.add(one.cigar || '-')
    } else if (!state.loading && !state.failed && !unreached.length) {
      // Empty only when every source answered: then the table invites the first entry.
      body.append(note(
        say('journal.wall.empty.title'),
        state.unsourced ? say('journal.wall.empty.unsourced', { ...WALL_WORDS }) : say('journal.wall.empty.body'),
      ))
    }
    restore(was)
  }

  return {
    element: root,
    update,
    dispose: () => {
      root.removeEventListener('keydown', onKey)
      root.remove()
    },
  }
}
