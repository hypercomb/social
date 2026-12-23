// revolucionstyle.com/decor/scene/reach/reach-sheet.ts
//
// HOW THE ROUTES LOOK. Every colour, size, shadow and time is asked of the
// look (look/journal-look.ts); this file writes none. Sizes are rem; the
// only pixels are where a thing stands, which the layer measures from the
// stage and sets on each part as it lays it out.
//
// What is drawn, and why:
//
//   handle   laid over each thing the keys can reach, clear, so the thing
//            itself is what is seen. Focused by the keys it wears the CASED
//            ring (`focusRingCased`): it lands on leaf, wax, brass and smoke,
//            where bare gilt can vanish. The ring follows the thing's outline
//            as far as its box tells it (`data-outline`): round on a seal,
//            a pill along a cigar or a pen, and on a page the paper round the
//            writing, never the rollers' box. A thing smaller than a finger
//            has a PAD instead: the same handle, at least 2.75rem each way,
//            that takes the touch.
//   lift     a soft shadow under a thing that can be carried, behind the
//            canvas so the thing stands over it: it lengthens when the
//            pointer is over the thing, when the keys are on it, and while it
//            is held, falling right and down, away from the window's light.
//   drop     the dashed gilt edge (`dropEdge`) a place wears while something
//            held can be set down on it, within 130 ms, laid in the paper's
//            margin round the writing, so it frames the words and never
//            strikes one through. On the sheet the edge is the whole signal:
//            a plate cannot get lighter.
//   target   what setting it down there does ("Write on the sheet"), taken by
//            the keys as the second press: a PAPER TAG at the page's foot,
//            hanging over the lower roller clear of the writing, its corner
//            folded, a pen nib before its words, set in the caption's italic
//            like the drawer's own "write your own" card. It stands off the
//            sheet by the lifted elevation's shadow, cast by the tag's own
//            outline: no box, no border. Never wider than three fifths of the
//            place, it wraps its words rather than cover the sheet it offers.
//   acts     what a thing offers to do by name (kit/decor.ts `DecorAct`),
//            hung under it while the keys are on it: the same paper tags,
//            a row of slips laid by hand, each leaning its own way, that
//            lift as the keys come to them. Never seen by a hand that has a
//            pointer to land the press with itself.
//
// FOCUS IS ALWAYS VISIBLE: the writing box the pen opens on the sheet sets
// its own outline to nothing, so the ring is given back to it here, bare,
// because it lands on the sheet (a plate).
//
// LESS MOTION (reach-calm.ts): nothing travels, grows or turns; every change
// is a fade at the state time.

import {
  EASE, ELEVATION, MOTION, RADIUS, SMALLEST_TEXT_REM, SPACE, TOUCH_MIN_REM,
  dropEdge, easeCss, focusRing, focusRingCased, fontOf, lookVar, rem, shadow, type Look,
} from '../../look/journal-look.js'
import { JOURNAL_FRAME_ID } from '../chrome/chrome-sheet.js'

/** The layer over the stage that holds the handles and the drop places. */
export const REACH_CLASS = 'hc-journal-scene-reach'
/** One thing the keys can reach. */
export const HANDLE_CLASS = `${REACH_CLASS}-handle`
/** The layer behind the stage that holds the lift shadows. */
export const LIFTS_CLASS = `${REACH_CLASS}-lifts`
export const LIFT_CLASS = `${REACH_CLASS}-lift`
/** A place something held can be set down on. */
export const DROP_CLASS = `${REACH_CLASS}-drop`
/** The tag on that place. */
export const TARGET_CLASS = `${REACH_CLASS}-target`
/** The tag's words, after its nib. */
export const TARGET_WORDS_CLASS = `${TARGET_CLASS}-words`
/** The acts hung under a thing the keys are on. */
export const ACTS_CLASS = `${REACH_CLASS}-acts`
/** One act: a paper tag. */
export const ACT_CLASS = `${REACH_CLASS}-act`
/** Words for assistive tools only. */
export const QUIET_CLASS = `${REACH_CLASS}-quiet`
/** The writing box the pen opens (scene/writing/), given its ring back. */
const WRITING_CLASS = 'hc-journal-scene-writing'

/** Worn by the surface while what waits lies in named cells (a phone:
 *  narrow/narrow-plan.ts), with the cell's size beside it. Each thing's name
 *  is then always shown, under its cell, not only while it is pointed at. */
export const NAMED_ATTRIBUTE = 'data-journal-named'
export const NAMED_CELL = '--hc-journal-cell'
/** The line a name is set on, of its size. */
export const NAME_LINE = 1.25
/** A name under a cell: the smallest text, upright, on one line. */
const NAME_TYPE = { family: 'sans', size: SMALLEST_TEXT_REM, weight: 500, line: NAME_LINE } as const

const SCOPE = `#${JOURNAL_FRAME_ID}`

/** How far the lifted shadow falls, right and down, in rem: the lifted
 *  elevation's long layer. */
const FALL = ELEVATION.lifted[ELEVATION.lifted.length - 1]!

/** The tag's folded corner, in rem. */
const FOLD = SPACE.md
/** How far the tag reaches up over the page's margin, in rem: the rest of it
 *  hangs below, over the roller. */
const TUCK = SPACE.sm
/** How far the tag leans: a slip laid by hand. */
const LEAN = '-1.5deg'

/** An elevation as shadows cast by a thing's own outline (`filter`), where a
 *  box's shadow would show a box: the same layers, as `drop-shadow` takes
 *  them (it has no spread, so a layer drawn in by its spread is drawn in by
 *  its strength instead). */
function outlineShadow(level: keyof typeof ELEVATION, look: Look): string {
  return ELEVATION[level]
    .map(layer => {
      const strength = layer.spread < 0 ? layer.alpha * 0.6 : layer.alpha
      return `drop-shadow(${rem(layer.x)} ${rem(layer.y)} ${rem(layer.blur)} ${shadow(strength, look)})`
    })
    .join(' ')
}

/** The routes' style sheet, in a look. */
export function reachSheet(look: Look): string {
  const state = `${MOTION.state}ms`
  const settle = `${MOTION.settle}ms`
  const arrive = easeCss(EASE.arrive)
  const touch = rem(TOUCH_MIN_REM)
  const fold = rem(FOLD)
  const lean = `translateX(-50%) rotate(${LEAN})`
  return `
${SCOPE} .${REACH_CLASS}{position:absolute;inset:0;z-index:2;pointer-events:none}
${SCOPE} .${HANDLE_CLASS}{position:absolute;box-sizing:border-box;margin:0;padding:0;border:0;background:none;color:inherit;appearance:none;pointer-events:none;border-radius:${RADIUS.floating};outline:none;transition:box-shadow ${state} ${arrive}}
${SCOPE} .${HANDLE_CLASS}[data-outline="round"]{border-radius:${RADIUS.round}}
${SCOPE} .${HANDLE_CLASS}[data-outline="pill"]{border-radius:${RADIUS.pill}}
${SCOPE} .${HANDLE_CLASS}[data-pad]{pointer-events:auto;cursor:pointer;touch-action:none;-webkit-tap-highlight-color:${shadow(0, look)}}
${SCOPE} .${HANDLE_CLASS}[data-pad][data-portable]{cursor:grab}
${SCOPE} .${HANDLE_CLASS}:focus-visible,${SCOPE} .${HANDLE_CLASS}[data-held]{${focusRingCased(look)}}
${SCOPE} .${HANDLE_CLASS}[data-said]::after{content:attr(data-said);position:absolute;left:50%;bottom:calc(100% + ${rem(SPACE.xs)});transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:14rem;padding:${rem(SPACE.xs)} ${rem(SPACE.sm)};border-radius:${RADIUS.control};background:${lookVar('plate')};color:${lookVar('inkLoud')};font:${fontOf('caption')};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;filter:${outlineShadow('rest', look)};opacity:0;pointer-events:none;transition:opacity ${state} linear}
${SCOPE} .${HANDLE_CLASS}[data-said][data-over]::after{opacity:1}
${SCOPE}[${NAMED_ATTRIBUTE}] .${HANDLE_CLASS}[data-tag]:not([data-route="write"]):not([data-role="header"]):not([data-role="beside-header"])::after,${SCOPE} [${NAMED_ATTRIBUTE}] .${HANDLE_CLASS}[data-tag]:not([data-route="write"]):not([data-role="header"]):not([data-role="beside-header"])::after{content:attr(data-tag);top:max(100%,calc(50% + var(${NAMED_CELL},${touch}) / 2 + ${rem(SPACE.hair)}));bottom:auto;max-width:calc(var(${NAMED_CELL},${touch}) + ${rem(SPACE.xs)});padding:0;border-radius:0;background:none;color:${lookVar('inkLoud')};font:${fontOf(NAME_TYPE)};text-align:center;filter:none;opacity:1}
${SCOPE} .${LIFTS_CLASS}{position:absolute;inset:0;z-index:0;pointer-events:none}
${SCOPE} .${LIFT_CLASS}{position:absolute;border-radius:${RADIUS.round};background:radial-gradient(closest-side,${shadow(FALL.alpha, look)},${shadow(0, look)});opacity:0;transform:translate(${rem(FALL.x / 3)},${rem(FALL.y / 3)}) scale(.92);transition:opacity ${state} ${arrive},transform ${state} ${arrive}}
${SCOPE} .${LIFT_CLASS}[data-up]{opacity:1;transform:translate(${rem(FALL.x)},${rem(FALL.y)}) scale(1.04)}
${SCOPE} .${DROP_CLASS}{position:absolute;box-sizing:border-box;pointer-events:none;${dropEdge(look)};border-radius:${RADIUS.card};opacity:0;transition:opacity ${state} ${arrive}}
${SCOPE} .${DROP_CLASS}[data-lit]{opacity:1}
${SCOPE} .${TARGET_CLASS}{position:absolute;left:50%;top:calc(100% - ${rem(TUCK)});box-sizing:border-box;display:flex;align-items:center;width:max-content;min-width:${touch};min-height:${touch};max-width:60%;margin:0;padding:${rem(SPACE.sm)} calc(${fold} + ${rem(SPACE.xs)}) ${rem(SPACE.sm)} ${rem(SPACE.md)};border:0;border-radius:0;background:none;color:${lookVar('inkLoud')};font:${fontOf('caption')};text-align:start;white-space:normal;overflow-wrap:anywhere;isolation:isolate;filter:${outlineShadow('lifted', look)};transform:${lean};transform-origin:50% 0;pointer-events:none;cursor:pointer;-webkit-tap-highlight-color:${shadow(0, look)};animation:hc-journal-reach-arrive ${settle} ${arrive} both;transition:transform ${state} ${arrive},filter ${state} ${arrive}}
${SCOPE} .${TARGET_CLASS}::before{content:"";position:absolute;inset:0;z-index:-1;background-color:${lookVar('plate')};background-image:linear-gradient(to bottom,${shadow(0, look)} 70%,${shadow(0.05, look)});clip-path:polygon(0 0,calc(100% - ${fold}) 0,100% ${fold},100% 100%,0 100%)}
${SCOPE} .${TARGET_CLASS}::after{content:"";position:absolute;top:0;right:0;width:${fold};height:${fold};background:linear-gradient(to left bottom,${shadow(0, look)} 50%,${shadow(0.22, look)} 50%,${lookVar('sunk')} 62%,${lookVar('plate')})}
${SCOPE} .${TARGET_WORDS_CLASS}::before{content:"\\2712";margin-inline-end:${rem(SPACE.xs)};font-style:normal;color:${lookVar('inkLoud')}}
${SCOPE} .${TARGET_CLASS}[data-pressable]{pointer-events:auto}
${SCOPE} .${TARGET_CLASS}:active{filter:${outlineShadow('contact', look)}}
${SCOPE} .${TARGET_CLASS}:focus{outline:none}
${SCOPE} .${TARGET_CLASS}:focus-visible{${focusRingCased(look)}}
${SCOPE} .${ACTS_CLASS}{position:absolute;display:flex;flex-wrap:wrap;align-items:flex-start;gap:${rem(SPACE.xs)} ${rem(SPACE.sm)};box-sizing:border-box;max-width:min(24rem,90%);padding:${rem(SPACE.xs)} 0;pointer-events:none}
${SCOPE} .${ACTS_CLASS}[hidden]{display:none}
${SCOPE} .${ACT_CLASS}{position:relative;box-sizing:border-box;display:flex;align-items:center;min-width:${touch};min-height:${touch};margin:0;padding:${rem(SPACE.sm)} calc(${fold} + ${rem(SPACE.xs)}) ${rem(SPACE.sm)} ${rem(SPACE.md)};border:0;border-radius:0;background:none;color:${lookVar('inkLoud')};font:${fontOf('caption')};text-align:start;white-space:normal;overflow-wrap:anywhere;isolation:isolate;filter:${outlineShadow('lifted', look)};transform:rotate(${LEAN});pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:${shadow(0, look)};animation:hc-journal-reach-hang ${settle} ${arrive} both;transition:transform ${state} ${arrive},filter ${state} ${arrive}}
${SCOPE} .${ACT_CLASS}:nth-child(even){transform:rotate(1deg)}
${SCOPE} .${ACT_CLASS}::before{content:"";position:absolute;inset:0;z-index:-1;background-color:${lookVar('plate')};background-image:linear-gradient(to bottom,${shadow(0, look)} 70%,${shadow(0.05, look)});clip-path:polygon(0 0,calc(100% - ${fold}) 0,100% ${fold},100% 100%,0 100%)}
${SCOPE} .${ACT_CLASS}::after{content:"";position:absolute;top:0;right:0;width:${fold};height:${fold};background:linear-gradient(to left bottom,${shadow(0, look)} 50%,${shadow(0.22, look)} 50%,${lookVar('sunk')} 62%,${lookVar('plate')})}
${SCOPE} .${ACT_CLASS}:focus{outline:none}
${SCOPE} .${ACT_CLASS}:focus-visible{${focusRingCased(look)};transform:translateY(-${rem(SPACE.xs)}) rotate(0deg)}
${SCOPE} .${ACT_CLASS}:active{filter:${outlineShadow('contact', look)}}
${SCOPE} .${QUIET_CLASS}{position:absolute;width:${rem(SPACE.hair)};height:${rem(SPACE.hair)};margin:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
${SCOPE} .${WRITING_CLASS}:focus-visible{${focusRing(look)}}
@keyframes hc-journal-reach-arrive{from{opacity:0;transform:translateX(-50%) translateY(-${rem(SPACE.sm)}) rotate(-4deg) scale(.94)}to{opacity:1;transform:${lean}}}
@keyframes hc-journal-reach-hang{from{opacity:0;transform:translateY(-${rem(SPACE.sm)}) rotate(-4deg) scale(.94)}to{opacity:1;transform:rotate(${LEAN})}}
@keyframes hc-journal-reach-fade{from{opacity:0}to{opacity:1}}
@media (hover:hover) and (prefers-reduced-motion:no-preference){
${SCOPE} .${TARGET_CLASS}[data-pressable]:hover{transform:translateX(-50%) translateY(-${rem(SPACE.xs)}) rotate(0deg)}
}
@media (prefers-reduced-motion:reduce){
${SCOPE} .${LIFT_CLASS},${SCOPE} .${LIFT_CLASS}[data-up]{transform:translate(${rem(FALL.x)},${rem(FALL.y)});transition:opacity ${state} linear}
${SCOPE} .${TARGET_CLASS}{animation:hc-journal-reach-fade ${state} linear both;transition:filter ${state} linear}
${SCOPE} .${ACT_CLASS},${SCOPE} .${ACT_CLASS}:nth-child(even),${SCOPE} .${ACT_CLASS}:focus-visible{transform:none;animation:hc-journal-reach-fade ${state} linear both;transition:filter ${state} linear}
${SCOPE} .${HANDLE_CLASS},${SCOPE} .${DROP_CLASS}{transition:opacity ${state} linear}
}
`
}
