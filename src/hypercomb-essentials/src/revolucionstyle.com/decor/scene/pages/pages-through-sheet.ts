// revolucionstyle.com/decor/scene/pages/pages-through-sheet.ts
//
// THE BAND, WHILE IT IS SEEN THROUGH THE JOURNAL SCREEN'S VIEWPORT (D-59,
// pages-smoke.ts `through`). The band's node is laid on the viewport's box by
// its own left, top, width and height; these rules are everything else that
// changes while it lies there, and nothing here says where the box is.
//
//   ITS SMOKE FADES AT EVERY EDGE OF THE BOX, never cut: softly at the top,
//   where it rises to; narrowly at the foot and the sides, so the roll lying
//   low in the box is whole. The top's fade and the foot's are parts of the
//   box's height, the same parts the sums keep the roll clear of
//   (pages-through.ts `THROUGH.fade`), so no edge of the roll is ever soft.
//   Where each fade is, in pixels of the band, is said on the band itself
//   (`THROUGH_FADES`, by pages-smoke.ts as it lays it).
//
//   THE LIGHT IT GIVES OFF GOES OUT UNDER THE BOX, where the screen keeps a
//   strip of its own that nothing is read in while the whole cigar is shown:
//   the band lies over that strip as well, and the foot's fade runs to its
//   end (`THROUGH_FADES.to`), so the glow of a fireside moment thins away
//   and never stops on a line (seen in the app before this: it was cut flat
//   a few pixels under the roll, all the way across, and the viewport read
//   as a tinted box). With something shown the strip names it, and the fade
//   ends at the box's own foot again: nothing is drawn under a word. The
//   fade's end travels as the cigar does, where the browser can do it.
//   Nothing of it is ever under the page's words, and no word is over it.
//
//   IT IS SHOWN WHATEVER THE BAND'S OWN RULE SAYS: a surface too short for a
//   band among the pages still has a viewport.
//
//   NO HAND THERE IS ITS OWN: a press, a swipe and the keys are the screen's.
//
//   THE GROUND IS THE SCREEN'S: the band's own light and dusk, which belong
//   to its room among the pages, are not laid there, so the box has no edge
//   to be seen and the only glow is the one the thing itself gives off (seen
//   in the app: laid behind as well, the moment's light was an orange cloud
//   that ended in a line at the box's foot).
//
//   WHILE SOMETHING IS CHOSEN OVER THE SCREEN the pages' own dimming starts
//   under the viewport, so the cigar is seen to answer, still lit; and it
//   comes on softly, so the lit viewport never ends on a line.
//
//   THE WAY OUT OF THE JOURNAL WAITS UNDER IT, as it did under the close-up
//   this replaces: the screen has its own way out, and the journal's lies in
//   the corner of the viewport (seen in the app: it stood over the cigar's
//   head closed in, and over the last picture of a flavour). It is back the
//   moment the band is.

import { JOURNAL_FRAME_ID } from '../chrome/chrome-sheet.js'
import { CHOOSING_ATTRIBUTE, PAGES_CLASS } from './pages-sheet.js'
import { THROUGH } from './pages-through.js'
import { MOTION } from '../../look/journal-look.js'

/** Said of the band while it stands in the screen's viewport. */
export const THROUGH_ATTRIBUTE = 'data-through'
/** Said of it while the viewport is opened to the whole surface: its sides fade over more of it. */
export const THROUGH_WIDE = 'data-through-wide'
/** Said of it while the box is filled with the thing's surface (pages-through.ts `ThroughAim.fills`): its sides are cut clean. */
export const THROUGH_FILLED = 'data-through-filled'
/** What keeps the band's room among the pages meanwhile. */
export const THROUGH_HELD = `${PAGES_CLASS}-held`
/** Said on the pages: how far down the viewport reaches, in pixels. */
export const THROUGH_FOOT = '--hc-through-foot'

const HOST = `#${JOURNAL_FRAME_ID}`
const BAND = `${HOST} .${PAGES_CLASS}-smoke[${THROUGH_ATTRIBUTE}]`
const part = (of: number): string => `${Math.round(of * 1000) / 10}%`
/** Where the band's fades are, said on the band in pixels: how far down the top's ends, where the foot's begins, and where the foot's ends (the last of what is drawn). */
export const THROUGH_FADES = Object.freeze({ top: '--hc-through-top', from: '--hc-through-from', to: '--hc-through-to' })
const FADE = `linear-gradient(transparent,black var(${THROUGH_FADES.top},${part(THROUGH.fade.top)}),black var(${THROUGH_FADES.from},${part(1 - THROUGH.fade.foot)}),transparent var(${THROUGH_FADES.to},100%)),linear-gradient(90deg,transparent,black var(--hc-through-side,1rem),black calc(100% - var(--hc-through-side,1rem)),transparent)`
// The fade's end is a length the browser can travel, where it knows how: registered once for the document. Where it cannot, the end is there at once.
try {
  (globalThis as { CSS?: { registerProperty?(rule: { name: string; syntax: string; inherits: boolean; initialValue: string }): void } }).CSS
    ?.registerProperty?.({ name: THROUGH_FADES.to, syntax: '<length>', inherits: false, initialValue: '0px' })
} catch { /* registered already, or not a browser that registers */ }

export const THROUGH_CSS = `
${HOST} .${THROUGH_HELD}{flex:none;pointer-events:none}
${BAND}{display:block!important;position:absolute;z-index:auto!important;flex:none;margin:0;overflow:hidden;pointer-events:none;-webkit-mask:${FADE};mask:${FADE};-webkit-mask-composite:source-in;mask-composite:intersect;transition:${THROUGH_FADES.to} ${MOTION.depth}ms ease-out}
@media (prefers-reduced-motion:reduce){${BAND}{transition:none}}
${BAND}[${THROUGH_WIDE}]{--hc-through-side:${part(THROUGH.wide)}}
${BAND}[${THROUGH_FILLED}]{--hc-through-side:0px}
${BAND}>canvas{pointer-events:none}
${BAND}::before{display:none}
${HOST}[${CHOOSING_ATTRIBUTE}] .${PAGES_CLASS}:has(.${PAGES_CLASS}-smoke[${THROUGH_ATTRIBUTE}])::after{top:var(${THROUGH_FOOT},0px);-webkit-mask:linear-gradient(transparent,black 3rem);mask:linear-gradient(transparent,black 3rem)}
${HOST}:has(.${PAGES_CLASS}-smoke[${THROUGH_ATTRIBUTE}]) .hc-journal-scene-close{visibility:hidden}
`
