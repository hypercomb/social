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
// upper left, lying on a second sheet on the pale desk, ruled faintly where
// the hand writes. Its header is centred on the sheet's axis, the small
// cigar hanging off the title's left. The cigar's name is on a narrow paper
// band with swallowtail ends; written by hand, the band lies in a well to be
// written on, gilt along its edges, and a wax seal puts it on. Each aspect's
// line has a paper index tab; its answers are paper tags with an eyelet,
// resting at a slight turn, lifting and straightening under the pointer and
// flying off when taken back. The marks are ink dabs pressed into the paper,
// an unset one a faint pencilled ring. The burn time is a brass pocket watch.
// The parts not yet on the page wait as tags on a wooden shelf with a grain
// and a lip, the drawer's own wood. Motion shows state; with reduced motion
// every state stays and every move goes (a settling becomes a cross-fade).
//
// Narrow first: one column at 375 wide, the shelf under the sheet. From 64rem
// the shelf stands beside the sheet as a ledge, steps aside while a drawer is
// out, and the sheet keeps the middle of the screen. Every press is at least
// the look's touch size; a field is never under 16px so a phone does not zoom
// into it; every row wraps rather than scrolls sideways; every side is a
// logical one, so a right-to-left language mirrors the page.

import {
  EASE, LOOK, MATERIAL_TINT, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE,
  easeCss, elevation, focusRingCased, fontOf, lookVar, lookVars, rem, rgba, shadow,
} from '../../decor/look/journal-look.js'

export const FLAT_JOURNAL_STYLE_ID = 'hc-jflat-style'

const v = lookVar
const touch = rem(TOUCH_MIN_REM)
const field = 'max(16px,1rem)'
const arrive = easeCss(EASE.arrive)
const wood = MATERIAL_TINT.wood
const paper = MATERIAL_TINT.paper
const brass = MATERIAL_TINT.brass
/** One ruled line of the hand: its size times its leading, so the rules sit under the words. */
const RULE = '2.68125rem'
/** The hand the brand is written in across the band's face: larger than the sheet's. */
const BRAND_HAND = { ...TYPE.hand, size: 1.75, line: 1.5 }
/** The hand of a band's smaller lines. */
const LINE_HAND = { ...TYPE.hand, size: 1.25, line: 1.5 }

/** Paper with fibre in it, lit at the upper left (the key light), a little deeper toward the lower right.
 *  Nothing on it falls below the sheet's floor (`SHEET_FLOOR`, the fibre tint), so the hand stays legible. */
const FIBRE = [
  `radial-gradient(130% 100% at 10% 0%,${rgba(LOOK.lightKey, 0.7)} 0%,transparent 55%)`,
  `radial-gradient(120% 120% at 100% 100%,${rgba(paper.fibre, 0.5)} 0%,transparent 62%)`,
  `repeating-linear-gradient(87deg,transparent 0 0.42rem,${rgba(paper.fibre, 0.2)} 0.42rem 0.47rem,transparent 0.47rem 1.13rem)`,
  `repeating-linear-gradient(-3deg,transparent 0 0.9rem,${rgba(paper.fibre, 0.16)} 0.9rem 0.96rem)`,
  `repeating-linear-gradient(176deg,transparent 0 1.7rem,${rgba(paper.edge, 0.09)} 1.7rem 1.77rem)`,
].join(',')

/** The drawer's wood (decor/kit/picker-panel): honey boards with a walnut grain, lighter where the
 *  window's light falls, deeper toward the front, so the shelf and the drawers read as one cabinet. */
const GRAIN = [
  `linear-gradient(180deg,${rgba(wood.pale, 0.38)} 0%,transparent 35%,transparent 70%,${rgba(wood.walnut, 0.22)} 100%)`,
  `repeating-linear-gradient(1.5deg,transparent 0 0.85rem,${rgba(wood.walnut, 0.12)} 0.85rem 0.95rem,transparent 0.95rem 2.2rem,${rgba(wood.pale, 0.34)} 2.2rem 2.32rem)`,
  `repeating-linear-gradient(-0.8deg,transparent 0 3.1rem,${rgba(wood.walnut, 0.08)} 3.1rem 3.55rem)`,
  `repeating-linear-gradient(0.4deg,transparent 0 0.31rem,${rgba(wood.honey, 0.1)} 0.31rem 0.36rem,transparent 0.36rem 0.73rem)`,
].join(',')

/** Brass, as the look lays it: bright where the light falls, its shade away from it. */
const BRASS = `linear-gradient(180deg,${brass.bright} 0%,${brass.base} 55%,${brass.shade} 100%)`

/** A band's two ends cut in a swallowtail. */
const SWALLOWTAIL = (cut: string): string =>
  `polygon(0 0,100% 0,calc(100% - ${cut}) 50%,100% 100%,0 100%,${cut} 50%)`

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
  border-radius:${RADIUS.control};background-color:${v('plate')};background-image:${FIBRE};box-shadow:${elevation('contact')};}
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
.hc-jflat-cigar-bands{transform-box:fill-box;transform-origin:50% 50%;}
.hc-jflat-cigar-bands.is-settling{animation:hc-jflat-band-on ${MOTION.depth * 2}ms ${arrive} both;}
.hc-jflat-title{grid-column:2;margin:0;min-width:0;max-width:min(30rem,calc(100cqi - 2 * (var(--hc-jflat-cigar-w) + ${rem(SPACE.sm)})));
  font:${fontOf('title')};color:${v('inkLoud')};overflow-wrap:anywhere;text-align:center;}
.hc-jflat-title-balance{grid-column:3;}
.hc-jflat-when{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};}

/* the cigar's band */
.hc-jflat-band{appearance:none;align-self:center;display:inline-flex;flex-direction:column;align-items:center;gap:${rem(SPACE.xs)};min-height:${touch};max-width:100%;
  margin:0;padding:${rem(SPACE.xs)};border:0;border-radius:${RADIUS.control};background:transparent;color:${v('inkLoud')};text-align:center;
  filter:${dropShadow(0.03125, 0.0625, 0.125, 0.16)};transition:transform ${MOTION.settle}ms ${arrive},filter ${MOTION.settle}ms ${arrive};}
button.hc-jflat-band{cursor:pointer;}
button.hc-jflat-band:hover{transform:translateY(-${rem(SPACE.xs)});filter:${dropShadow(0.1875, 0.5, 0.75, 0.26)};}
.hc-jflat-band-ring{display:inline-flex;align-items:center;gap:${rem(SPACE.sm)};max-width:100%;padding:${rem(SPACE.sm)} ${rem(SPACE.xl)};
  clip-path:${SWALLOWTAIL(rem(SPACE.md))};border-radius:0;
  background-color:${v('plate')};background-image:${FIBRE};
  box-shadow:inset 0 ${rem(SPACE.hair * 3)} 0 ${v('gilt')},inset 0 ${rem(SPACE.hair * 5)} 0 ${v('plate')},inset 0 ${rem(SPACE.hair * 6)} 0 ${rgba(brass.base, 0.8)},
    inset 0 -${rem(SPACE.hair * 3)} 0 ${v('gilt')},inset 0 -${rem(SPACE.hair * 5)} 0 ${v('plate')},inset 0 -${rem(SPACE.hair * 6)} 0 ${rgba(brass.base, 0.8)};}
.hc-jflat-band-name{font:${fontOf('lead')};font-weight:600;font-variant-caps:all-small-caps;letter-spacing:0.08em;overflow-wrap:anywhere;}
.hc-jflat-crest{flex:none;display:block;width:1.375rem;height:1.375rem;}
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
.hc-jflat-band-face{display:flex;flex-direction:column;align-items:stretch;gap:${rem(SPACE.xs)};
  padding:${rem(SPACE.md + SPACE.xs)} ${rem(SPACE.xxl)};clip-path:${SWALLOWTAIL(rem(SPACE.xl))};
  background-color:${v('plate')};background-image:${BRASS},${BRASS},${FIBRE};
  background-size:100% ${rem(SPACE.sm)},100% ${rem(SPACE.sm)},auto;background-position:0 0,0 100%,0 0;background-repeat:no-repeat,no-repeat,repeat;}
.hc-jflat-band-crest{align-self:center;display:block;width:2rem;height:2rem;}
.hc-jflat-band-crest > svg{width:100%;height:100%;}
.hc-jflat-band-pair{display:flex;flex-wrap:wrap;gap:0 ${rem(SPACE.md)};}
.hc-jflat-band-pair > *{flex:1 1 8rem;min-width:0;}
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
  background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(${RULE} - ${rem(SPACE.hair)}),${rgba(paper.edge, 0.7)} calc(${RULE} - ${rem(SPACE.hair)}),${rgba(paper.edge, 0.7)} ${RULE});
  background-color:transparent;font:${fontOf('hand')};letter-spacing:0.065em;color:${v('inkLoud')};white-space:pre-wrap;overflow-wrap:anywhere;text-align:start;}
button.hc-jflat-words{appearance:none;border:0;border-radius:${RADIUS.control};cursor:text;}
button.hc-jflat-words:hover{background-color:${rgba(paper.fibre, 0.22)};}
.hc-jflat-words.is-empty{color:${v('inkQuiet')};}
.hc-jflat-box{border:0;border-radius:${RADIUS.control};resize:none;overflow:hidden;font-size:max(16px,${rem(TYPE.hand.size)});outline:none;}
.hc-jflat-pen{appearance:none;align-self:flex-end;display:inline-flex;align-items:center;gap:${rem(SPACE.sm)};min-height:${touch};margin:0;padding:0 ${rem(SPACE.xs)};border:0;border-radius:${RADIUS.control};
  background:transparent;color:${v('inkPlain')};font:${fontOf('caption')};cursor:pointer;}
.hc-jflat-pen-art{display:block;width:6.5rem;height:1.2rem;overflow:visible;transform:rotate(-2deg);transform-origin:20% 50%;
  filter:${dropShadow(0.03125, 0.0625, 0.0625, 0.18)};transition:transform ${MOTION.settle}ms ${arrive},filter ${MOTION.settle}ms ${arrive};}
.hc-jflat-pen.is-resting:hover .hc-jflat-pen-art{transform:translateY(-${rem(SPACE.xs)}) rotate(-5deg);}
.hc-jflat-pen.is-lifted .hc-jflat-pen-art{transform:translateY(-${rem(SPACE.sm)}) rotate(-9deg);filter:${dropShadow(0.25, 0.75, 0.75, 0.3)};}
.hc-jflat-pen.is-lifted:hover .hc-jflat-pen-art,.hc-jflat-pen.is-lifted:focus-visible .hc-jflat-pen-art{transform:translateY(-${rem(SPACE.xs)}) rotate(-5deg);}
.hc-jflat-pen.is-lifted:active .hc-jflat-pen-art{transform:rotate(-2deg);filter:${dropShadow(0.03125, 0.0625, 0.0625, 0.18)};}
.hc-jflat-pen-words{color:${v('inkLoud')};}
.hc-jflat-note{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};overflow-wrap:anywhere;}

/* the aspects' lines: an index tab, and the answers as tags */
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
.hc-jflat-tags > li:nth-child(3n+1),.hc-jflat-shelf-tags > li:nth-child(3n+1){--hc-jflat-tilt:-1.4deg;}
.hc-jflat-tags > li:nth-child(3n+2),.hc-jflat-shelf-tags > li:nth-child(3n+2){--hc-jflat-tilt:1deg;}
.hc-jflat-tags > li:nth-child(3n),.hc-jflat-shelf-tags > li:nth-child(3n){--hc-jflat-tilt:-0.5deg;}
.hc-jflat-tag{appearance:none;position:relative;display:inline-flex;align-items:center;gap:${rem(SPACE.sm)};min-height:${touch};max-width:100%;margin:0;
  padding-block:0;padding-inline:${rem(SPACE.xl)} ${rem(SPACE.md)};border:0;border-start-start-radius:${RADIUS.control};border-end-start-radius:${RADIUS.control};
  border-start-end-radius:${RADIUS.card};border-end-end-radius:${RADIUS.card};
  background:${v('plate')};color:${v('inkLoud')};box-shadow:${elevation('rest')};font:${fontOf('control')};font-size:${field};
  text-align:start;overflow-wrap:anywhere;cursor:pointer;transform:rotate(var(--hc-jflat-tilt,0deg));
  transition:transform ${MOTION.settle}ms ${arrive},box-shadow ${MOTION.settle}ms ${arrive},background ${MOTION.state}ms ${arrive};}
.hc-jflat-tag::before{content:'';position:absolute;inset-inline-start:${rem(SPACE.sm)};top:50%;width:${rem(SPACE.sm)};height:${rem(SPACE.sm)};margin-top:-${rem(SPACE.sm / 2)};
  border-radius:${RADIUS.round};background:${v('ground')};box-shadow:inset 0 0 0 ${rem(SPACE.hair * 2)} ${v('gilt')};}
button.hc-jflat-tag:hover{transform:translateY(-${rem(SPACE.xs)}) rotate(0deg);box-shadow:${elevation('lifted')};}
button.hc-jflat-tag:active{transform:translateY(-${rem(SPACE.sm)}) rotate(4deg) scale(0.98);box-shadow:${elevation('lifted')};}
span.hc-jflat-tag{cursor:inherit;}
.hc-jflat-ghost{position:absolute;z-index:4;margin:0;pointer-events:none;animation:hc-jflat-fly ${MOTION.depth}ms ${arrive} forwards;}
.hc-jflat-hue{flex:none;width:${rem(SPACE.md)};height:${rem(SPACE.md)};border-radius:${RADIUS.round};box-shadow:0 0 0 ${rem(SPACE.hair)} ${v('plate')};}

/* marks: ink dabs pressed into the paper */
.hc-jflat-part-block{display:flex;flex-direction:column;gap:${rem(SPACE.sm)};min-width:0;padding-top:${rem(SPACE.sm)};border-block-start:${rem(SPACE.hair)} solid ${rgba(paper.edge, 0.55)};}
.hc-jflat-block-title{margin:0;font:${fontOf('label')};letter-spacing:0.03em;color:${v('inkLoud')};}
.hc-jflat-marks{display:flex;flex-direction:column;gap:0;margin:0;padding:0;list-style:none;}
.hc-jflat-mark-row{display:flex;flex-wrap:wrap;align-items:center;gap:0 ${rem(SPACE.md)};}
.hc-jflat-mark-name{flex:0 0 9rem;min-width:0;font:${fontOf('control')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.hc-jflat-dabs{display:flex;flex-wrap:nowrap;gap:0;}
.hc-jflat-dab{appearance:none;position:relative;display:inline-flex;align-items:center;justify-content:center;width:${touch};height:${touch};margin:0;padding:0;border:0;border-radius:${RADIUS.round};background:transparent;}
button.hc-jflat-dab{cursor:pointer;}
.hc-jflat-dab-art{display:block;width:1.75rem;height:1.75rem;overflow:visible;transition:transform ${MOTION.state}ms ${arrive};}
.hc-jflat-ink{fill:${v('inkLoud')};filter:${dropShadow(0.03125, 0.0625, 0.0625, 0.3)};}
.hc-jflat-pencil{fill:none;stroke:${v('inkQuiet')};stroke-opacity:0.6;stroke-width:1.1;stroke-linecap:round;}
button.hc-jflat-dab:hover .hc-jflat-dab-art{transform:scale(1.1) rotate(-6deg);}
button.hc-jflat-dab:active .hc-jflat-dab-art{transform:scale(0.9);}

/* burn time: a brass pocket watch */
.hc-jflat-minutes{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.sm)} ${rem(SPACE.lg)};}
.hc-jflat-watch{position:relative;display:inline-block;flex:none;width:5rem;height:5.75rem;border-radius:${RADIUS.card};touch-action:none;cursor:grab;
  transition:transform ${MOTION.settle}ms ${arrive};}
.hc-jflat-watch.is-still{cursor:default;}
.hc-jflat-watch.is-turning{cursor:grabbing;transform:translateY(-${rem(SPACE.xs)});}
.hc-jflat-watch-art{display:block;width:100%;height:100%;overflow:visible;filter:${dropShadow(0.0625, 0.125, 0.25, 0.22)};}
.hc-jflat-minutes-said{min-width:6rem;font:${fontOf('number')};font-size:${rem(TYPE.lead.size)};color:${v('inkLoud')};}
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
.hc-jflat-photos{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};}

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
.hc-jflat-shelf-tags .hc-jflat-tag{box-shadow:${elevation('contact')};}
.hc-jflat-shelf-tags button.hc-jflat-tag:hover{box-shadow:${elevation('lifted')};}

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
.hc-jflat-blank-things .hc-jflat-pen-art{width:8rem;height:1.5rem;transform:rotate(-8deg);}
.hc-jflat-blank-rules{display:block;width:min(100%,26rem);height:calc(${RULE} * 3);
  background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(${RULE} - ${rem(SPACE.hair)}),${rgba(paper.edge, 0.7)} calc(${RULE} - ${rem(SPACE.hair)}),${rgba(paper.edge, 0.7)} ${RULE});}
.hc-jflat-blank-said{max-width:26rem;font:${fontOf('caption')};font-size:${rem(TYPE.lead.size)};color:${v('inkQuiet')};}
.hc-jflat-blank-seal{position:absolute;inset-inline-end:${rem(SPACE.lg)};bottom:${rem(SPACE.lg)};width:3.25rem;height:3.25rem;}
.hc-jflat-blank-seal > svg{display:block;width:100%;height:100%;filter:${dropShadow(0.0625, 0.125, 0.1875, 0.3)};}
.hc-jflat-blank.is-beginning .hc-jflat-blank-seal{animation:hc-jflat-press ${MOTION.depth * 3}ms ${arrive} infinite alternate;}

@keyframes hc-jflat-fly{from{transform:none;opacity:1;}to{transform:translate(2.5rem,-3rem) rotate(9deg) scale(0.86);opacity:0;}}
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
[dir="rtl"] .hc-jflat-cigar-art,.hc-jflat:dir(rtl) .hc-jflat-cigar-art,[dir="rtl"] .hc-jflat-pen-art,.hc-jflat:dir(rtl) .hc-jflat-pen-art{scale:-1 1;transform-origin:50% 50%;}
[dir="rtl"] .hc-jflat-sheet::before,.hc-jflat:dir(rtl) .hc-jflat-sheet::before{scale:-1 1;}
@media (prefers-reduced-motion:reduce){
  .hc-jflat *{transition:none !important;}
  .hc-jflat-tag,button.hc-jflat-tag:hover,button.hc-jflat-tag:active,button.hc-jflat-band:hover,button.hc-jflat-cigar:hover,.hc-jflat-leave:hover,
  .hc-jflat-part,.hc-jflat-line.is-pressable:hover .hc-jflat-part,button.hc-jflat-dab:hover .hc-jflat-dab-art,button.hc-jflat-dab:active .hc-jflat-dab-art,
  .hc-jflat-seal:hover .hc-jflat-seal-art,.hc-jflat-seal:active .hc-jflat-seal-art,.hc-jflat-blank:hover,.hc-jflat-watch.is-turning,
  .hc-jflat-pen.is-resting:hover .hc-jflat-pen-art,.hc-jflat-pen.is-lifted .hc-jflat-pen-art,.hc-jflat-pen.is-lifted:hover .hc-jflat-pen-art,
  .hc-jflat.has-drawer .hc-jflat-shelf{transform:none !important;}
  .hc-jflat-cigar-bands.is-settling,.hc-jflat-band-ribbon.is-turning{animation-name:hc-jflat-fade !important;}
  .hc-jflat-blank.is-beginning .hc-jflat-blank-seal,.hc-jflat-ghost{animation:none !important;}
  .hc-jflat-ghost{display:none;}
}
`
}

/** Inject the page's one stylesheet into a document, once. */
export function ensureFlatJournalStyle(doc: Document = document): void {
  if (doc.getElementById(FLAT_JOURNAL_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = FLAT_JOURNAL_STYLE_ID
  style.textContent = flatJournalStyle()
  ;(doc.head ?? doc.documentElement).appendChild(style)
}
