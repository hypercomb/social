// revolucionstyle.com/journal/marks/marks-style.ts
//
// THE LOOK OF THE MARKS AND THE WATCH ON A PAGE (marks-flat.ts,
// watch-flat.ts): the ratings board and the timepiece of the room, drawn
// flat. Every colour is the look's (decor/look/journal-look.ts): the roles
// through `lookVar`, which the page sets on its root (`lookVars`), and the
// materials' own tints, the board's pale maple and its brass. No colour is
// written here.
//
// THE BOARD, FLAT. Each row is a strip of the board's pale maple with a line
// of brass stringing along it; five holes bored in it, each ringed in brass;
// a turned brass peg in every hole. A mark of four is the first four pegs
// drawn up, each throwing its short shadow away from the window (right and
// down); the others sit low in their holes. Under the pointer the pegs a
// press would raise lean up a little and those it would sink dip, so what a
// press will do is seen before it is done, as on the board. Every hole is
// the look's touch size.
//
// THE WATCH, FLAT. A brass case and bow, the plate's face with its minute
// track, the burn time in figures in a well under the hub, the small seconds
// dial at nine: the timepiece's face. It is turned by dragging round it.
//
// Motion shows state; with reduced motion every state stays and every move
// goes. Every side is a logical one.

import {
  EASE, MATERIAL_TINT, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE,
  easeCss, fontOf, lookVar, rem, rgba, shadow,
} from '../../decor/look/journal-look.js'
import { woodGrain } from '../../decor/look/surfaces.js'

export const MARKS_STYLE_ID = 'hc-marks-style'

const v = lookVar
const touch = rem(TOUCH_MIN_REM)
const arrive = easeCss(EASE.arrive)
const wood = MATERIAL_TINT.wood
const brass = MATERIAL_TINT.brass

/** The board's pale maple: the look's one wood grain (surfaces.ts
 *  `woodGrain`, its longer board's cut) laid over the pale of the wood
 *  rather than its honey. No grain of its own is drawn here (D-40, units
 *  2.12). */
const MAPLE = `${woodGrain('shelf')},linear-gradient(${wood.pale},${wood.pale})`

/** A drop shadow following a shape's own outline, from the look's shadow colour. */
const dropShadow = (x: number, y: number, blur: number, alpha: number): string =>
  `drop-shadow(${rem(x)} ${rem(y)} ${rem(blur)} ${shadow(alpha)})`

/** The one stylesheet the marks and the watch are drawn with, made from the look. */
export function marksStyle(): string {
  return `
.hc-marks-row{display:flex;flex-wrap:wrap;align-items:center;gap:0 ${rem(SPACE.md)};min-width:0;}
.hc-marks-name{flex:0 0 9rem;min-width:0;font:${fontOf('control')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.hc-marks-holes{display:inline-flex;flex-wrap:nowrap;align-items:center;gap:0;padding:0 ${rem(SPACE.xs)};border-radius:${RADIUS.control};
  background:${MAPLE};box-shadow:inset 0 ${rem(SPACE.hair)} 0 ${rgba(brass.bright, 0.55)},inset 0 -${rem(SPACE.hair * 2)} 0 ${rgba(brass.shade, 0.45)},0 ${rem(SPACE.hair)} ${rem(SPACE.xs)} ${shadow(0.16)};}
.hc-marks-holes.is-small{padding:0 ${rem(SPACE.hair * 2)};}
.hc-marks-hole{appearance:none;position:relative;display:inline-flex;align-items:center;justify-content:center;width:${touch};height:${touch};margin:0;padding:0;
  border:0;border-radius:${RADIUS.round};background:transparent;color:inherit;}
.hc-marks-holes.is-small .hc-marks-hole{width:1.25rem;height:1.25rem;}
button.hc-marks-hole{cursor:pointer;touch-action:manipulation;}
.hc-marks-art{display:block;width:1.75rem;height:1.75rem;overflow:visible;}
.hc-marks-holes.is-small .hc-marks-art{width:1.05rem;height:1.05rem;}
.hc-marks-bore{fill:${wood.walnut};fill-opacity:0.55;}
.hc-marks-ring{fill:none;stroke-width:1.5;}
.hc-marks-peg,.hc-marks-cast{transform-box:fill-box;transform-origin:50% 50%;transition:transform ${MOTION.state}ms ${arrive},opacity ${MOTION.state}ms ${arrive};}
.hc-marks-peg{transform:scale(0.62);opacity:0.5;}
.hc-marks-cast{fill:${v('shadow')};opacity:0;transform:scale(0.7);}
.hc-marks-hole.is-up .hc-marks-peg{transform:translate(-0.06rem,-0.09rem) scale(1);opacity:1;filter:${dropShadow(0.03125, 0.0625, 0.0625, 0.22)};}
.hc-marks-hole.is-up .hc-marks-cast{opacity:0.24;transform:translate(0.09rem,0.12rem) scale(1);}
.hc-marks-hole.is-leaning .hc-marks-peg{transform:translate(-0.03rem,-0.05rem) scale(0.86);opacity:0.85;}
.hc-marks-hole.is-up.is-dipping .hc-marks-peg{transform:scale(0.8);opacity:0.75;}
button.hc-marks-hole:active .hc-marks-peg{transform:scale(0.66);}
.hc-marks-said{font:${fontOf('caption')};color:${v('inkPlain')};}
.hc-marks-quiet{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}

.hc-marks-watch{position:relative;display:inline-block;flex:none;width:5rem;height:5.75rem;border-radius:${RADIUS.card};touch-action:none;cursor:grab;
  transition:transform ${MOTION.state}ms ${arrive};}
.hc-marks-watch.is-still{cursor:default;}
.hc-marks-watch.is-turning{cursor:grabbing;transform:translateY(-${rem(SPACE.xs)});}
.hc-marks-watch-art{display:block;width:100%;height:100%;overflow:visible;filter:${dropShadow(0.0625, 0.125, 0.25, 0.22)};}
.hc-marks-watch-figures{font:${fontOf('number')};font-size:7px;font-weight:600;fill:${v('inkLoud')};text-anchor:middle;dominant-baseline:central;}
.hc-marks-watch-numeral{font:${fontOf('number')};font-size:4.6px;fill:${v('inkPlain')};text-anchor:middle;dominant-baseline:central;}
.hc-marks-watch-face{fill:${v('plate')};stroke:${brass.shade};stroke-width:1.2;}
.hc-marks-watch-chapter{fill:none;stroke:${v('hairline')};stroke-width:0.5;}
.hc-marks-watch-well{fill:${v('sunk')};}
.hc-marks-watch-seconds{fill:${v('sunk')};stroke:${v('gilt')};stroke-width:0.6;}
.hc-marks-watch-tick{stroke:${v('inkQuiet')};stroke-width:0.8;stroke-linecap:round;}
.hc-marks-watch-tick.is-major{stroke:${v('inkLoud')};stroke-width:1.4;}
.hc-marks-watch-hand{stroke:${v('inkLoud')};stroke-linecap:round;}
.hc-marks-watch-said{min-width:6rem;font:${fontOf('number')};font-size:${rem(TYPE.lead.size)};color:${v('inkLoud')};}

@media (prefers-reduced-motion:reduce){
  .hc-marks-peg,.hc-marks-cast,.hc-marks-watch{transition:opacity ${MOTION.state}ms linear !important;}
  .hc-marks-hole:not(.is-up) .hc-marks-peg{transform:scale(0.62) !important;}
  .hc-marks-hole.is-up .hc-marks-peg{transform:translate(-0.06rem,-0.09rem) scale(1) !important;}
  .hc-marks-watch.is-turning{transform:none !important;}
}
`
}

/** Inject the stylesheet into a document, once. */
export function ensureMarksStyle(doc: Document = document): void {
  if (doc.getElementById(MARKS_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = MARKS_STYLE_ID
  style.textContent = marksStyle()
  ;(doc.head ?? doc.documentElement).appendChild(style)
}
