// revolucionstyle.com/journal/flat/flat-journal-style.ts
//
// THE LOOK OF THE FLAT JOURNAL (flat-journal-page.ts), in the journal's
// daylight tokens (decor/look/journal-look.ts, CT7): the colours are the
// look's roles, set once on the page as custom properties (`lookVars`) and
// read through `lookVar`; a material's tint (the shelf's wood, the paper's
// fibre and edge, the watch's brass) is the look's own; the type is the
// look's (`fontOf`: Source Serif 4 for reading, Inter for controls and
// numbers, the hand for what is written); the space is the look's steps in
// rem; every shadow is the look's (never black); the focus ring is the look's
// cased gilt ring. No colour is written here.
//
// GOOD STATIONERY ON A WELL-KEPT DESK, NOT A FORM (art direction, section 1).
// The entry is a sheet of paper with fibre in it, lit from the window at the
// upper left (the look's sheet stock, look/surfaces.ts `SHEET_FIBRE`), lying
// on a second sheet on the pale desk, ruled faintly where the hand writes.
// Its header is centred on the sheet's axis, the small cigar hanging off the
// title's left. The cigar's name is on the maker's band; written by hand,
// the band lies in a well to be written on, and the wax mark puts it on.
// Each aspect's line has a paper index tab; its answers are the kit's paper
// tags. The marks are the room's ratings board drawn flat and the burn time
// its timepiece (journal/marks/marks-style.ts). The entry's pictures lie on
// the sheet as prints. The parts not yet on the page wait as tags on a
// wooden shelf with a lip, the cabinet's own wood (`woodGrain('shelf')`).
// Motion shows state; with reduced motion every state stays and every move
// goes (a settling becomes a cross-fade).
//
// WHAT IS NOT HERE. The tag's look and manners (its cut, its hole, its hang,
// its lift, its flight) are the tag part's (decor/kit/parts/tag/tag-page.ts
// `TAG_CSS`), the band's the band part's (`makerBandStyle`), each laid once
// into the document beside this sheet. This sheet only places them: their
// size on the page, the room between them.
//
// Narrow first: one column at 375 wide, the shelf under the sheet. From 64rem
// the shelf stands beside the sheet as a ledge, steps aside while a drawer is
// out, and the sheet keeps the middle of the screen. Every press is at least
// the look's touch size; a field is never under 16px so a phone does not zoom
// into it; every row wraps rather than scrolls sideways; every side is a
// logical one, so a right-to-left language mirrors the page.

import { makerBandStyle } from '../../decor/kit/parts/band/band.js'
import { tagSheet } from '../../decor/kit/parts/tag/tag-page.js'
import {
  EASE, LOOK, MATERIAL_TINT, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE,
  easeCss, elevation, focusRingCased, fontOf, lookVar, lookVars, rem, rgba, shadow,
} from '../../decor/look/journal-look.js'
import { PAPER_EDGE, SHEET_FIBRE, lift, paper as paperLit, ruled, rulePitch, woodGrain } from '../../decor/look/surfaces.js'

export const FLAT_JOURNAL_STYLE_ID = 'hc-jflat-style'

const v = lookVar
const touch = rem(TOUCH_MIN_REM)
const field = 'max(16px,1rem)'
const arrive = easeCss(EASE.arrive)
const wood = MATERIAL_TINT.wood
const paper = MATERIAL_TINT.paper
const brass = MATERIAL_TINT.brass
/** One ruled line of the hand: its size times its leading, so the rules sit under the words (look/surfaces.ts). */
const PITCH = rulePitch('hand')
const RULE = rem(PITCH)
/** The sheet ruled for the hand, in the paper's own edge tint. */
const RULED = ruled(PITCH, 'sheet')
/** The hand the brand is written in across the band's face: larger than the sheet's. */
const BRAND_HAND = { ...TYPE.hand, size: 1.75, line: 1.5 }
/** The hand of a band's smaller lines. */
const LINE_HAND = { ...TYPE.hand, size: 1.25, line: 1.5 }

/** The shelf's wood: the cabinet's own, a longer board (look/surfaces.ts), so the shelf and the drawers are one. */
const GRAIN = woodGrain('shelf')

/** Anything opaque, for a mask: only its alpha is read. */
const SOLID = LOOK.inkLoud
/** A lit cigar's still is laid so its head, band and leaf fill its card
 *  (flat-journal-stills.ts `FLAT_STILL_CARD`), the ember near the far edge:
 *  the ash runs off that edge, so from the ember on the card fades. */
const SMOKE_LEAVES = `linear-gradient(90deg,${SOLID} 78%,transparent 98%)`

/** A drop shadow following a shape's own outline (a clipped band, a dab of ink), from the look's elevation. */
const dropShadow = (x: number, y: number, blur: number, alpha: number): string =>
  `drop-shadow(${rem(x)} ${rem(y)} ${rem(blur)} ${shadow(alpha)})`

/** The page's one stylesheet, made from the look. */
export function flatJournalStyle(): string {
  return `
.hc-jflat{${lookVars()};position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;
  background:radial-gradient(120% 90% at 22% 8%,${v('groundLit')} 0%,${v('ground')} 46%,${v('groundFar')} 100%);
  color:${v('inkPlain')};font:${fontOf('body')};-webkit-text-size-adjust:100%;--hc-jflat-cigar-w:3.75rem;}
.hc-jflat *,.hc-jflat *::before,.hc-jflat *::after{box-sizing:border-box;}
.hc-jflat [hidden]{display:none !important;}
.hc-jflat:focus{outline:none;}
.hc-jflat :focus-visible{${focusRingCased()};}
.hc-jflat-quiet-words{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}
.hc-jflat-leave{appearance:none;position:absolute;z-index:3;top:max(${rem(SPACE.sm)},env(safe-area-inset-top,0px));inset-inline-end:max(${rem(SPACE.sm)},env(safe-area-inset-right,0px));
  display:inline-flex;align-items:center;justify-content:center;width:${touch};height:${touch};margin:0;padding:0;border:0;border-radius:${RADIUS.round};
  background:${v('plate')};color:${v('inkLoud')};box-shadow:${elevation('rest')};cursor:pointer;transition:box-shadow ${MOTION.state}ms ${arrive},transform ${MOTION.state}ms ${arrive};}
.hc-jflat-leave:hover{box-shadow:${elevation('lifted')};transform:translateY(-${rem(SPACE.hair * 2)});}
.hc-jflat-scroll{flex:1 1 auto;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;}
.hc-jflat-desk{isolation:isolate;display:grid;grid-template-columns:minmax(0,1fr);gap:${rem(SPACE.xxl)};max-width:46rem;margin:0 auto;
  padding:calc(${rem(SPACE.xxl)} + ${rem(SPACE.md)} + env(safe-area-inset-top,0px)) max(${rem(SPACE.md)},env(safe-area-inset-right,0px)) calc(${rem(SPACE.xxxl)} + env(safe-area-inset-bottom,0px)) max(${rem(SPACE.md)},env(safe-area-inset-left,0px));}
.hc-jflat-drawers{position:absolute;z-index:2;pointer-events:none;
  top:calc(${rem(SPACE.sm * 2)} + ${touch});inset-inline-start:${rem(SPACE.xl)};inset-inline-end:${rem(SPACE.xl)};bottom:${rem(SPACE.xl)};}
.hc-jflat-drawers > *{pointer-events:auto;}

/* the sheet, lying on a second sheet */
.hc-jflat-sheet{position:relative;display:flex;flex-direction:column;gap:${rem(SPACE.xl)};min-width:0;padding:${rem(SPACE.xl)} ${rem(SPACE.md)} ${rem(SPACE.xxl)};
  border-radius:${RADIUS.control};background-color:${v('plate')};background-image:${SHEET_FIBRE};box-shadow:${elevation('contact')};}
.hc-jflat-sheet::before{content:'';position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;
  background-color:${v('plate')};background-image:linear-gradient(${rgba(paper.edge, 0.32)},${rgba(paper.edge, 0.32)});
  box-shadow:${elevation('rest')};transform:translate(${rem(SPACE.sm)},${rem(SPACE.sm + SPACE.xs / 2)}) rotate(0.7deg);}

/* the header: centred on the sheet's axis, the cigar hanging off the title's left */
.hc-jflat-head{container-type:inline-size;display:flex;flex-direction:column;align-items:center;gap:${rem(SPACE.xs)};text-align:center;}
.hc-jflat-name{margin:0;font:${fontOf('label')};letter-spacing:0.06em;text-transform:uppercase;color:${v('nameRed')};}
.hc-jflat-title-row{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;column-gap:${rem(SPACE.sm)};width:100%;}
.hc-jflat-cigar{appearance:none;grid-column:1;justify-self:end;display:inline-flex;align-items:center;justify-content:center;min-width:${touch};min-height:${touch};
  margin:0;padding:0;border:0;border-radius:${RADIUS.control};background:transparent;color:inherit;}
button.hc-jflat-cigar{cursor:pointer;transition:transform ${MOTION.settle}ms ${arrive};}
button.hc-jflat-cigar:hover{transform:translateY(-${rem(SPACE.xs)}) rotate(-2deg);}
.hc-jflat-cigar-art{display:block;width:var(--hc-jflat-cigar-w);height:calc(var(--hc-jflat-cigar-w) * 0.3);overflow:visible;}
.hc-jflat-cigar-art.is-still{height:auto;-webkit-mask-image:${SMOKE_LEAVES};mask-image:${SMOKE_LEAVES};}
.hc-jflat-cigar-bands{transform-box:fill-box;transform-origin:50% 50%;}
.hc-jflat-cigar-bands.is-settling{animation:hc-jflat-band-on ${MOTION.depth * 2}ms ${arrive} both;}
.hc-jflat-title{grid-column:2;margin:0;min-width:0;max-width:min(30rem,calc(100cqi - 2 * (var(--hc-jflat-cigar-w) + ${rem(SPACE.sm)})));
  font:${fontOf('title')};color:${v('inkLoud')};overflow-wrap:anywhere;text-align:center;}
.hc-jflat-title-balance{grid-column:3;}
.hc-jflat-when{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};}

/* the cigar's band: the maker's band (the band part's look), across the sheet under the header */
.hc-jflat-band{appearance:none;align-self:stretch;display:flex;flex-direction:column;align-items:center;gap:${rem(SPACE.xs)};min-height:${touch};max-width:100%;
  margin:0;padding:${rem(SPACE.xs)};border:0;border-radius:${RADIUS.control};background:transparent;color:${v('inkLoud')};text-align:center;
  transition:transform ${MOTION.settle}ms ${arrive};}
button.hc-jflat-band{cursor:pointer;}
button.hc-jflat-band:hover{transform:translateY(-${rem(SPACE.xs)});}
.hc-jflat-band-ring{width:min(100%,30rem);}
.hc-jflat-band-detail{font:${fontOf('caption')};color:${v('inkQuiet')};}
.hc-jflat-band-ask{appearance:none;align-self:center;display:inline-flex;align-items:center;min-height:${touch};margin:0;padding:0 ${rem(SPACE.md)};border:0;border-radius:${RADIUS.control};
  background:transparent;font:${fontOf('caption')};font-size:${rem(TYPE.lead.size)};color:${v('inkQuiet')};cursor:pointer;}
button.hc-jflat-band-ask:hover{color:${v('inkLoud')};}
.hc-jflat-band-ask.is-plain{cursor:default;margin:0;}

/* the band out to be written on */
.hc-jflat-band-card{display:flex;flex-direction:column;align-items:stretch;gap:${rem(SPACE.md)};margin:0;}
.hc-jflat-band-caption{margin:0;text-align:center;font:${fontOf('caption')};color:${v('inkQuiet')};}
.hc-jflat-band-well{padding:${rem(SPACE.lg)} ${rem(SPACE.sm)};border-radius:${RADIUS.card};background:${v('sunk')};
  box-shadow:inset 0 ${rem(SPACE.hair * 2)} ${rem(SPACE.sm)} ${shadow(0.22)},inset 0 -${rem(SPACE.hair)} 0 ${rgba(LOOK.plate, 0.8)};}
.hc-jflat-band-ribbon{filter:${dropShadow(0.1875, 0.4, 0.6, 0.26)};}
.hc-jflat-band-ribbon.is-turning{animation:hc-jflat-turn ${MOTION.depth}ms ${arrive} both;}
.hc-jflat-band-face .hc-band-crest{width:max(calc(100% - 8.5rem),min(calc(100% - 2rem),19rem));max-width:100%;}
.hc-jflat-band-face .hc-band-cartouche{width:100%;align-items:stretch;gap:${rem(SPACE.xs)};}
.hc-jflat-band-pair{display:flex;flex-wrap:wrap;gap:0 ${rem(SPACE.md)};}
.hc-jflat-band-pair > *{flex:1 1 12rem;min-width:0;}
.hc-jflat-band-line{display:block;width:100%;min-width:0;min-height:${touch};margin:0;padding:0 ${rem(SPACE.xs)};border:0;border-radius:0;
  border-block-end:${rem(SPACE.hair * 2)} solid ${rgba(paper.edge, 0.95)};background:transparent;color:${v('inkLoud')};
  font:${fontOf(LINE_HAND)};font-size:max(16px,${rem(LINE_HAND.size)});letter-spacing:0.04em;text-align:center;}
.hc-jflat-band-line.is-brand{font:${fontOf(BRAND_HAND)};}
.hc-jflat-band-line::placeholder{color:${v('inkQuiet')};opacity:1;font-size:0.8em;}
.hc-jflat-band-line[aria-invalid="true"]{border-block-end-color:${v('alert')};border-block-end-width:${rem(SPACE.hair * 3)};}
.hc-jflat-band-acts{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:${rem(SPACE.sm)} ${rem(SPACE.lg)};}
.hc-jflat-seal{appearance:none;display:inline-flex;align-items:center;gap:${rem(SPACE.sm)};min-height:${touch};margin:0;padding:0 ${rem(SPACE.sm)} 0 0;border:0;border-radius:${RADIUS.pill};
  background:transparent;color:${v('inkLoud')};font:${fontOf('control')};font-size:${field};cursor:pointer;}
.hc-jflat-seal-art{flex:none;display:block;width:${touch};height:${touch};filter:${dropShadow(0.0625, 0.125, 0.1875, 0.3)};transition:transform ${MOTION.settle}ms ${arrive},filter ${MOTION.settle}ms ${arrive};}
.hc-jflat-seal:hover .hc-jflat-seal-art{transform:translateY(-${rem(SPACE.xs)}) rotate(-6deg);filter:${dropShadow(0.1875, 0.5, 0.6, 0.32)};}
.hc-jflat-seal:active .hc-jflat-seal-art{transform:scale(0.94);}

/* the words on the sheet, and the pen */
.hc-jflat-writing{position:relative;display:flex;flex-direction:column;gap:${rem(SPACE.sm)};min-width:0;}
.hc-jflat-words,.hc-jflat-box{display:block;width:100%;min-height:calc(${RULE} * 4);margin:0;padding:0 ${rem(SPACE.xs)};
  background-image:${RULED};
  background-color:transparent;font:${fontOf('hand')};letter-spacing:0.065em;color:${v('inkLoud')};white-space:pre-wrap;overflow-wrap:anywhere;text-align:start;}
button.hc-jflat-words{appearance:none;border:0;border-radius:${RADIUS.control};cursor:text;}
button.hc-jflat-words:hover{background-color:${rgba(paper.fibre, 0.22)};}
.hc-jflat-words.is-empty{color:${v('inkQuiet')};}
.hc-jflat-box{border:0;border-radius:${RADIUS.control};resize:none;overflow:hidden;font-size:max(16px,${rem(TYPE.hand.size)});outline:none;}
.hc-jflat-pen{appearance:none;align-self:flex-end;display:inline-flex;align-items:center;gap:${rem(SPACE.sm)};min-height:${touch};margin:0;padding:0 ${rem(SPACE.xs)};border:0;border-radius:${RADIUS.control};
  background:transparent;color:${v('inkPlain')};font:${fontOf('caption')};cursor:pointer;}
.hc-jflat-pen-art{display:block;flex:none;width:7.5rem;height:3.75rem;overflow:visible;transform:rotate(-2deg);transform-origin:20% 50%;
  filter:${dropShadow(0.03125, 0.0625, 0.0625, 0.18)};transition:transform ${MOTION.settle}ms ${arrive},filter ${MOTION.settle}ms ${arrive};}
.hc-jflat-pen.is-resting:hover .hc-jflat-pen-art{transform:translateY(-${rem(SPACE.xs)}) rotate(-5deg);}
.hc-jflat-pen.is-lifted .hc-jflat-pen-art{transform:translateY(-${rem(SPACE.sm)}) rotate(-9deg);filter:${dropShadow(0.25, 0.75, 0.75, 0.3)};}
.hc-jflat-pen.is-lifted:hover .hc-jflat-pen-art,.hc-jflat-pen.is-lifted:focus-visible .hc-jflat-pen-art{transform:translateY(-${rem(SPACE.xs)}) rotate(-5deg);}
.hc-jflat-pen.is-lifted:active .hc-jflat-pen-art{transform:rotate(-2deg);filter:${dropShadow(0.03125, 0.0625, 0.0625, 0.18)};}
.hc-jflat-pen-art.is-still{width:7.5rem;height:auto;}
.hc-jflat-pen-art.is-lying{stroke-width:0.6;}
.hc-jflat-pen-words{color:${v('inkLoud')};}
.hc-jflat-note{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};overflow-wrap:anywhere;}

/* the aspects' lines: an index tab, and the answers as the kit's tags (their look is the tag part's) */
.hc-jflat-lines{display:flex;flex-direction:column;gap:${rem(SPACE.sm)};margin:0;padding:0;list-style:none;}
.hc-jflat-line{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.sm)} ${rem(SPACE.md)};min-width:0;padding:${rem(SPACE.sm)} ${rem(SPACE.xs)};
  border-radius:${RADIUS.card};border-block-start:${rem(SPACE.hair)} solid ${rgba(paper.edge, 0.55)};transition:background-color ${MOTION.state}ms ${arrive};}
.hc-jflat-line.is-pressable{cursor:pointer;}
.hc-jflat-line.is-pressable:hover{background-color:${rgba(paper.fibre, 0.28)};}
.hc-jflat-part{appearance:none;display:inline-flex;align-items:center;gap:${rem(SPACE.xs)};min-height:${touch};margin:0;padding:0 ${rem(SPACE.md)};border:0;
  border-radius:${RADIUS.card} ${RADIUS.card} ${RADIUS.control} ${RADIUS.control};
  background:${v('plate')};color:${v('inkLoud')};font:${fontOf('label')};letter-spacing:0.03em;
  box-shadow:inset 0 ${rem(SPACE.hair * 3)} 0 ${rgba(brass.base, 0.9)},${elevation('contact')};transform:rotate(-0.8deg);cursor:pointer;
  transition:transform ${MOTION.settle}ms ${arrive},box-shadow ${MOTION.settle}ms ${arrive};}
.hc-jflat-line.is-pressable:hover .hc-jflat-part{transform:translateY(-${rem(SPACE.hair * 3)}) rotate(0deg);box-shadow:inset 0 ${rem(SPACE.hair * 3)} 0 ${rgba(brass.base, 0.9)},${elevation('rest')};}
div.hc-jflat-part{cursor:default;}
.hc-jflat-part > svg{width:1.05rem;height:1.05rem;color:${v('inkQuiet')};}
.hc-jflat-tags{display:flex;flex-wrap:wrap;gap:${rem(SPACE.sm)} ${rem(SPACE.md)};margin:0;padding:0;list-style:none;min-width:0;}
.hc-jflat-tags > li{display:flex;min-width:0;}
.hc-jflat-tag{min-height:${touch};max-width:100%;font-size:${field};}
.hc-jflat-ghosts{position:absolute;inset:0;z-index:4;overflow:hidden;pointer-events:none;}

/* marks: the board drawn flat (journal/marks/marks-style.ts draws the rows) */
.hc-jflat-part-block{display:flex;flex-direction:column;gap:${rem(SPACE.sm)};min-width:0;padding-top:${rem(SPACE.sm)};border-block-start:${rem(SPACE.hair)} solid ${rgba(paper.edge, 0.55)};}
.hc-jflat-block-title{margin:0;font:${fontOf('label')};letter-spacing:0.03em;color:${v('inkLoud')};}
.hc-jflat-marks{display:flex;flex-direction:column;gap:0;margin:0;padding:0;list-style:none;}
.hc-jflat-mark-row{display:block;min-width:0;}

/* burn time: the timepiece drawn flat (journal/marks/marks-style.ts draws the watch) */
.hc-jflat-minutes{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.sm)} ${rem(SPACE.lg)};}
.hc-jflat-rule-row{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.sm)};}
.hc-jflat-rule-input{display:block;width:10rem;max-width:100%;min-height:${touch};margin:0;padding:0 ${rem(SPACE.xs)};border:0;border-radius:0;
  border-block-end:${rem(SPACE.hair * 2)} solid ${rgba(paper.edge, 0.95)};background:transparent;color:${v('inkLoud')};
  font:${fontOf(LINE_HAND)};font-size:max(16px,${rem(LINE_HAND.size)});}
.hc-jflat-rule-input::placeholder{color:${v('inkQuiet')};opacity:1;font-size:0.8em;}
.hc-jflat-rule-input[aria-invalid="true"]{border-block-end-color:${v('alert')};}

/* quiet presses: words to press, never a bordered button */
.hc-jflat-quiet{appearance:none;display:inline-flex;align-items:center;gap:${rem(SPACE.xs)};min-height:${touch};margin:0;padding:0 ${rem(SPACE.sm)};border:0;border-radius:${RADIUS.control};
  background:transparent;color:${v('inkPlain')};font:${fontOf('caption')};font-size:${field};cursor:pointer;transition:color ${MOTION.state}ms ${arrive};}
.hc-jflat-quiet:hover{color:${v('inkLoud')};}
.hc-jflat-quiet > svg{width:1.1rem;height:1.1rem;}
.hc-jflat-wrong{display:flex;align-items:flex-start;gap:${rem(SPACE.sm)};margin:0;color:${v('alert')};font:${fontOf('control')};font-weight:600;overflow-wrap:anywhere;}
.hc-jflat-sign{flex:none;width:1.25rem;height:1.25rem;margin-top:0.0625rem;}
.hc-jflat-mark{display:block;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}
.hc-jflat-said{display:flex;align-items:center;flex-wrap:wrap;gap:${rem(SPACE.sm)};min-height:1.4rem;margin:0;font:${fontOf('caption')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.hc-jflat-said.is-failed{color:${v('alert')};font:${fontOf('control')};font-weight:600;}
.hc-jflat-said.is-failed .hc-jflat-quiet{color:${v('inkLoud')};}
.hc-jflat-stamp{display:flex;justify-content:flex-end;margin-top:${rem(SPACE.lg)};min-width:0;}
.hc-jflat-photos{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};}

/* the prints: the entry's pictures lying on the sheet, a small pile, each at its own turn */
.hc-jflat-prints-block{display:flex;flex-direction:column;align-items:center;min-width:0;}
.hc-jflat-prints{display:flex;justify-content:center;align-items:center;padding:${rem(SPACE.sm)} ${rem(SPACE.xl)};}
.hc-jflat-print{position:relative;display:block;flex:none;width:clamp(5.5rem,28vw,8.5rem);aspect-ratio:4 / 5;
  padding:${rem(SPACE.xs + SPACE.hair * 2)} ${rem(SPACE.xs + SPACE.hair * 2)} ${rem(SPACE.lg)};border-radius:${rem(SPACE.hair * 2)};
  background-color:${v('plate')};background-image:${paperLit('sheet')};box-shadow:${PAPER_EDGE},${lift('rest')};
  transform:translateY(var(--hc-jflat-nudge,0rem)) rotate(var(--hc-jflat-lie,0deg));}
.hc-jflat-print + .hc-jflat-print{margin-inline-start:-${rem(SPACE.xxl)};}
.hc-jflat-print-picture{display:block;width:100%;height:100%;object-fit:cover;border-radius:${rem(SPACE.hair)};}
.hc-jflat-photos.is-heard{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}

/* the shelf: a wooden ledge, the drawer's wood */
.hc-jflat-shelf{display:flex;flex-direction:column;gap:${rem(SPACE.sm)};min-width:0;transition:opacity ${MOTION.depth}ms ${arrive},transform ${MOTION.depth}ms ${arrive},visibility 0s linear 0s;}
.hc-jflat-shelf-title{margin:0;font:${fontOf('label')};letter-spacing:0.03em;color:${v('inkLoud')};}
.hc-jflat-shelf-hint{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};}
.hc-jflat-ledge{position:relative;margin-bottom:${rem(SPACE.sm)};padding:${rem(SPACE.md)} ${rem(SPACE.md)} ${rem(SPACE.lg)};border-radius:${RADIUS.control};
  background-color:${wood.honey};background-image:${GRAIN};
  box-shadow:inset 0 ${rem(SPACE.hair)} 0 ${rgba(wood.pale, 0.7)},inset 0 -${rem(SPACE.hair)} 0 ${rgba(wood.walnut, 0.45)},${elevation('rest')};}
.hc-jflat-ledge::after{content:'';position:absolute;inset-inline:0;bottom:-${rem(SPACE.sm)};height:${rem(SPACE.sm)};border-radius:0 0 ${RADIUS.control} ${RADIUS.control};
  background-color:${wood.walnut};background-image:linear-gradient(180deg,${rgba(wood.honey, 0.55)} 0%,transparent 60%),${GRAIN};box-shadow:${elevation('contact')};}
.hc-jflat-shelf-tags{display:flex;flex-wrap:wrap;gap:${rem(SPACE.sm)} ${rem(SPACE.md)};margin:0;padding:0;list-style:none;}
.hc-jflat-shelf-tags > li{display:flex;min-width:0;}

/* states, an old page, and a tile with no entry yet */
.hc-jflat-state{align-items:center;gap:${rem(SPACE.md)};padding:${rem(SPACE.xxl)} ${rem(SPACE.lg)};text-align:center;}
.hc-jflat-state h2{margin:0;font:${fontOf('title')};color:${v('inkLoud')};}
.hc-jflat-state p{margin:0;max-width:30rem;font:${fontOf('body')};color:${v('inkPlain')};}
.hc-jflat-legacy{margin:0;padding:${rem(SPACE.md)};border-radius:${RADIUS.card};background:${v('sunk')};font:${fontOf('caption')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.hc-jflat-blank{appearance:none;align-items:center;justify-content:flex-start;gap:${rem(SPACE.lg)};width:100%;min-height:24rem;margin:0;border:0;
  font:inherit;color:inherit;text-align:center;cursor:pointer;transition:transform ${MOTION.settle}ms ${arrive},box-shadow ${MOTION.settle}ms ${arrive};}
.hc-jflat-blank:hover{transform:translateY(-${rem(SPACE.xs)}) rotate(-0.3deg);box-shadow:${elevation('lifted')};}
.hc-jflat-blank.is-beginning{cursor:progress;}
.hc-jflat-blank-title{font:${fontOf('title')};color:${v('inkLoud')};}
.hc-jflat-blank-things{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:${rem(SPACE.xl)};}
.hc-jflat-blank-things .hc-jflat-cigar-art{width:7.5rem;height:2.25rem;}
.hc-jflat-blank-things .hc-jflat-cigar-art.is-still{width:7.5rem;height:auto;}
.hc-jflat-blank-things .hc-jflat-pen-art{color:${v('inkQuiet')};}
.hc-jflat-blank-rules{display:block;width:min(100%,26rem);height:calc(${RULE} * 3);background-image:${RULED};}
.hc-jflat-blank-said{max-width:26rem;font:${fontOf('caption')};font-size:${rem(TYPE.lead.size)};color:${v('inkQuiet')};}
.hc-jflat-blank-seal{position:absolute;inset-inline-end:${rem(SPACE.lg)};bottom:${rem(SPACE.lg)};width:3.25rem;height:3.25rem;}
.hc-jflat-blank-seal > svg{display:block;width:100%;height:100%;filter:${dropShadow(0.0625, 0.125, 0.1875, 0.3)};}
.hc-jflat-blank.is-beginning .hc-jflat-blank-seal{animation:hc-jflat-press ${MOTION.depth * 3}ms ${arrive} infinite alternate;}


@keyframes hc-jflat-band-on{from{transform:translateY(-0.6rem) scale(1.3,1.15);opacity:0;}to{transform:none;opacity:1;}}
@keyframes hc-jflat-turn{from{transform:perspective(40rem) rotateX(80deg);opacity:0.3;}to{transform:none;opacity:1;}}
@keyframes hc-jflat-press{from{transform:none;}to{transform:translateY(${rem(SPACE.xs)}) scale(0.95);}}
@keyframes hc-jflat-fade{from{opacity:0;}to{opacity:1;}}

@media (min-width:64rem){
  .hc-jflat{--hc-jflat-cigar-w:6.5rem;}
  .hc-jflat-desk{max-width:72rem;grid-template-columns:minmax(0,1fr) minmax(0,44rem) minmax(0,1fr);column-gap:${rem(SPACE.xl)};}
  .hc-jflat-desk > .hc-jflat-sheet{grid-column:2;padding:${rem(SPACE.xxl)} ${rem(SPACE.xxl)} ${rem(SPACE.xxxl)};}
  .hc-jflat-shelf{grid-column:3;align-self:start;position:sticky;top:${rem(SPACE.xxl)};max-width:15rem;}
  .hc-jflat.has-drawer .hc-jflat-shelf{opacity:0;visibility:hidden;transform:translateY(${rem(SPACE.lg)});
    transition:opacity ${MOTION.settle}ms ${arrive},transform ${MOTION.settle}ms ${arrive},visibility 0s linear ${MOTION.settle}ms;}
  .hc-jflat-title{font:${fontOf('header')};}
  .hc-jflat-band-well{padding:${rem(SPACE.xl)} ${rem(SPACE.xl)};}
}
[dir="rtl"] svg.hc-jflat-cigar-art,.hc-jflat:dir(rtl) svg.hc-jflat-cigar-art,[dir="rtl"] svg.hc-jflat-pen-art,.hc-jflat:dir(rtl) svg.hc-jflat-pen-art{scale:-1 1;transform-origin:50% 50%;}
[dir="rtl"] .hc-jflat-sheet::before,.hc-jflat:dir(rtl) .hc-jflat-sheet::before{scale:-1 1;}
@media (prefers-reduced-motion:reduce){
  .hc-jflat *{transition:none !important;}
  button.hc-jflat-band:hover,button.hc-jflat-cigar:hover,.hc-jflat-leave:hover,
  .hc-jflat-part,.hc-jflat-line.is-pressable:hover .hc-jflat-part,.hc-jflat-seal:hover .hc-jflat-seal-art,.hc-jflat-seal:active .hc-jflat-seal-art,.hc-jflat-blank:hover,
  .hc-jflat-pen.is-resting:hover .hc-jflat-pen-art,.hc-jflat-pen.is-lifted .hc-jflat-pen-art,.hc-jflat-pen.is-lifted:hover .hc-jflat-pen-art,
  .hc-jflat.has-drawer .hc-jflat-shelf{transform:none !important;}
  .hc-jflat-cigar-bands.is-settling,.hc-jflat-band-ribbon.is-turning{animation-name:hc-jflat-fade !important;}
  .hc-jflat-blank.is-beginning .hc-jflat-blank-seal{animation:none !important;}
  .hc-jflat-ghosts{display:none;}
}
`
}

/** The band part's sheet, by the name every page that lays it once looks for. */
const BAND_SHEET = 'band'

/** Inject the page's one stylesheet into a document, once, and beside it the
 *  tag part's sheet and the band part's, each once in the document. */
export function ensureFlatJournalStyle(doc: Document = document): void {
  const into = doc.head ?? doc.documentElement
  tagSheet(doc)
  if (!into.querySelector(`style[data-journal-sheet="${BAND_SHEET}"]`)) {
    const band = doc.createElement('style')
    band.dataset['journalSheet'] = BAND_SHEET
    band.textContent = makerBandStyle()
    into.appendChild(band)
  }
  if (doc.getElementById(FLAT_JOURNAL_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = FLAT_JOURNAL_STYLE_ID
  style.textContent = flatJournalStyle()
  into.appendChild(style)
}
