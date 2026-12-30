// revolucionstyle.com/decor/scene/pages/pages-sheet.ts
//
// HOW THE PAGES LOOK (D-47; on a wide surface the same, in one column, D-49). One rule over all of it: LARGE
// AND PLAIN. The entry itself is the scroll (pages-paper.ts): the hand in its
// inks on torn paper, a thing's title at the left with its answers after it,
// a line each. The page is read at 1.25rem and up; an icon is a launcher's
// size, four across, its name under it at a control's size; a row is a full
// finger tall. Everything takes the whole surface: nothing of the room shows
// beside it. Colours, type, space and corners are the look's.

import { EASE, LOOK, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE_FAMILY, easeCss, elevation, focusRing, lookVar, rem } from '../../look/journal-look.js'
import { PAPER_EDGE, paper, shade } from '../../look/surfaces.js'
import { PAPER_EDGE_WIDE, handFont, pagesPaperCss } from './pages-paper.js'

export const PAGES_CLASS = 'hc-journal-pages'
/** On the surface while the views are up: the room under them stands unseen. */
export const PAGES_ATTRIBUTE = 'data-journal-pages'

/** The page's own reading sizes, in rem: larger than the desk's, for a hand's distance. */
export const PAGES_TYPE = Object.freeze({ hand: 1.3125, handWide: 1.75, name: 1.625, nameWide: 2.25, icon: 0.9375, row: 1.125 })

/** On the surface while a picker is up over the views: they are dimmed, and a press on them only puts it away. */
export const CHOOSING_ATTRIBUTE = 'data-journal-choosing'

const HOST = '#hc-journal-scene-host'
const P = `${HOST} .${PAGES_CLASS}`
const v = lookVar
const SAFE_BOTTOM = 'max(env(safe-area-inset-bottom,0px),var(--hc-safe-bottom,0px))'
const SAFE_TOP = 'max(env(safe-area-inset-top,0px),var(--hc-safe-top,0px),var(--hc-inset-top,0px))'
/** On the surface while the cigar is near, and until it is back in its band. */
export const NEAR_ATTRIBUTE = 'data-journal-near'
/** How wide the words run on a wide surface. */
const COLUMN = '44rem'
/** The bar over the page while it is written on. */
const BAR = '4rem'
const TOUCH = rem(Math.max(3, TOUCH_MIN_REM))
/** What of the cigar's band is seen: all of it but its edges. */
const SMOKE_FADE = 'linear-gradient(transparent,black 1.5rem,black calc(100% - .75rem),transparent),linear-gradient(90deg,transparent,black .75rem,black calc(100% - .75rem),transparent)'
/** Close up, all of it but what would lie under the paper at its side, or past it. */
const BESIDE = 'linear-gradient(90deg,transparent calc(var(--before,-20rem) - 16rem),black calc(var(--before,-20rem) + 1rem),black calc(100% - var(--after,-20rem) - 1rem),transparent calc(100% - var(--after,-20rem) + 16rem))'
const serif = (size: number, line: number, weight = 400, italic = false): string =>
  `${italic ? 'italic ' : ''}${weight} ${size}rem/${line} ${TYPE_FAMILY.serif}`
const sans = (size: number, weight = 500): string => `${weight} ${size}rem/1.25 ${TYPE_FAMILY.sans}`

/** The close-up (pages-close.ts, D-57): the band over the whole surface, and the strip of paper beside what stands there. */
const closeCss = (): string => {
  const near = `${P}[data-near]`, band = `.${PAGES_CLASS}-smoke`, reel = `${P}-reel`
  const picker = `${HOST}[${PAGES_ATTRIBUTE}][${NEAR_ATTRIBUTE}][${NEAR_ATTRIBUTE}]>.hc-journal-picker`
  return `
${P} ${`.${PAGES_CLASS}-near`}{position:absolute;inset:.25rem;z-index:2;pointer-events:none}
${P}-near::before,${P}-near::after{content:"";position:absolute;width:.4375rem;height:.4375rem;color:${v('inkQuiet')}}
${P}-near::before{top:.375rem;inset-inline-end:.625rem;border:solid currentColor;border-width:.125rem;border-block-end:0;border-inline-start:0}
${P}-near::after{top:1rem;inset-inline-end:1.25rem;border:solid currentColor;border-width:.125rem;border-block-start:0;border-inline-end:0}
${P} ${`.${PAGES_CLASS}-short`}{display:none;position:absolute;top:${SAFE_TOP};inset-inline-start:0;z-index:1;place-items:center;width:3.5rem;height:3.5rem;color:${v('inkLoud')}}
${P}-short svg{display:block;width:2.25rem;height:2.25rem}
@container (max-height:34rem){${P} ${`.${PAGES_CLASS}-short`}{display:grid}}
${near} ${`.${PAGES_CLASS}-short`}{visibility:hidden}

${near} ${band}{display:block;position:absolute;inset:0;z-index:5;height:auto;-webkit-mask-image:none;mask-image:none}
${near} ${`.${PAGES_CLASS}-body`}{margin-top:var(--band)}
${P} ${band}::before{content:"";position:absolute;inset:0;opacity:0;pointer-events:none;background:linear-gradient(var(--dusk,transparent),var(--dusk,transparent)),radial-gradient(75% 60% at 50% 34%,var(--lit,transparent),transparent 78%),radial-gradient(130% 100% at 12% 0%,${v('groundLit')} 0%,${v('ground')} 48%,${v('groundFar')} 100%)}
${near}:not([data-far]) ${band}::before{opacity:1}
${P}[data-far] ${band},${P}[data-far] ${band}>canvas{pointer-events:none}
${near} ${band}>canvas{position:relative;touch-action:none;-webkit-mask:${BESIDE};mask:${BESIDE}}
${HOST}[${NEAR_ATTRIBUTE}] .hc-journal-scene-close{visibility:hidden}

${P}-close{position:absolute;inset:0;z-index:6;pointer-events:none;outline:none}
${P} ${`.${PAGES_CLASS}-close-out`}{position:absolute;top:calc(${rem(SPACE.md)} + env(safe-area-inset-top,0px));right:calc(${rem(SPACE.md)} + env(safe-area-inset-right,0px));z-index:1;display:grid;place-items:center;width:${rem(TOUCH_MIN_REM)};height:${rem(TOUCH_MIN_REM)};border:${rem(SPACE.hair)} solid ${v('gilt')};border-radius:${RADIUS.round};background:${v('plate')};color:${v('inkLoud')};box-shadow:${elevation('rest')};pointer-events:auto}
${P}-close-out svg{display:block;width:1.5rem;height:1.5rem}
${P}-close .${PAGES_CLASS}-strip-paper{--torn:2rem;position:absolute;inset-inline:0;bottom:calc(${SAFE_BOTTOM} + .375rem);margin-inline:auto;width:calc(100% - 1rem);max-width:44rem;height:clamp(14rem,37cqh,24rem);min-height:0;pointer-events:auto}
${P}-close .${PAGES_CLASS}-strip-paper::before{filter:drop-shadow(0 .25rem .5rem ${shade(0.18)})}
${reel}{position:relative;flex:1 1 0;min-height:0;overflow:hidden auto;overscroll-behavior:contain;scroll-snap-type:y mandatory;scroll-padding-block:10%;scrollbar-width:none;padding-inline:calc(var(--torn) - .25rem);-webkit-mask:linear-gradient(transparent,black min(2.5rem,12%),black calc(100% - min(2.5rem,12%)),transparent);mask:linear-gradient(transparent,black min(2.5rem,12%),black calc(100% - min(2.5rem,12%)),transparent)}
${reel}::-webkit-scrollbar{display:none}
${reel}::before,${reel}::after{content:"";display:block;height:calc(50% - 2.75rem)}
${P}-step{display:flex;flex-direction:column;justify-content:center;min-height:5rem;scroll-snap-align:center;scroll-snap-stop:always;cursor:pointer}
${P}-step>*{transform-origin:0 50%}
${P}-step[data-long]>*{transform-origin:0 0}
[dir="rtl"] ${P}-step>*{transform-origin:100% 50%}
[dir="rtl"] ${P}-step[data-long]>*{transform-origin:100% 0}
${P}-step[data-long]{scroll-snap-align:start;justify-content:flex-start}
/* What is not read is smaller and quieter, never paler than words are read at. Drawn smaller inside its own box, so the place it is wound to is true. */
${P}-step:not([data-now])>*{transform:scale(.84)}
${P}-step:not([data-now]) :is(em,p,${`.${PAGES_CLASS}-name`}){color:${v('inkPlain')}}
${P}-step[data-now]{cursor:default}
${P} ${`.${PAGES_CLASS}-step-line`}{display:block;width:calc(100% + 2*${rem(SPACE.sm)});margin-inline:${rem(-SPACE.sm)};padding:${rem(SPACE.xs)} ${rem(SPACE.sm)};font:${handFont(1.5, 1.4)};letter-spacing:.015em;color:${v('inkLoud')};overflow-wrap:anywhere;text-align:start;border-radius:${RADIUS.floating}}
${P} button${`.${PAGES_CLASS}-step-line`}{min-height:${TOUCH}}
${P}-step-line:focus{outline:none}
${P}-step-line:focus-visible{${focusRing(LOOK)};outline-offset:0}
${P}-step-line b{font-weight:inherit}
${P}-step-line em{font-style:inherit}
${P}-step-line ${`.${PAGES_CLASS}-name`}{display:block;margin:0;font:${handFont(2, 1.2)}}
${P}-step-line ${`.${PAGES_CLASS}-invite`}{display:block;margin:0;font:${serif(1.5, 1.3, 400, true)}}
${P}-near-note{display:block;margin-top:${rem(SPACE.xs)};font:${sans(1.0625)};letter-spacing:0;color:${v('inkPlain')}}
${P}-step-line ${`.${PAGES_CLASS}-prose`}{font:${handFont(1.5, 1.5)};margin:0 0 ${rem(SPACE.sm)}}
${P}-step-line ${`.${PAGES_CLASS}-mark`}{font-size:1.375rem;line-height:1.3;padding:0}
@media (prefers-reduced-motion:no-preference){
${P} ${band}::before{transition:opacity ${MOTION.depth}ms ${easeCss(EASE.arrive)}}
${P}-step>*{transition:transform ${MOTION.settle}ms ${easeCss(EASE.arrive)}}
${P}-close .${PAGES_CLASS}-strip-paper{animation:hc-journal-close-paper ${MOTION.depth}ms ${easeCss(EASE.arrive)} ${MOTION.state}ms backwards}
${P} ${`.${PAGES_CLASS}-close-out`}{animation:hc-journal-close-in ${MOTION.depth}ms linear backwards}
${P}-close .${PAGES_CLASS}-strip-paper{transition:opacity ${MOTION.settle}ms linear}
}
@keyframes hc-journal-close-paper{from{opacity:0;transform:translateY(2.5rem)}}
@keyframes hc-journal-close-in{from{opacity:0}}
/* Something is being chosen over it: the picker lies where the paper does, and the cigar stays in sight. */
${HOST}[${CHOOSING_ATTRIBUTE}] .${PAGES_CLASS}[data-near]::after{content:none}
${HOST}[${CHOOSING_ATTRIBUTE}] .${PAGES_CLASS}[data-near] ${band}{z-index:5}
${HOST}[${CHOOSING_ATTRIBUTE}] .${PAGES_CLASS}-near{visibility:hidden}
${P}-close[data-under] .${PAGES_CLASS}-strip-paper{opacity:.2}
@media (max-aspect-ratio:1/1){${picker}{top:auto!important;bottom:calc(${SAFE_BOTTOM} + .5rem)!important;height:fit-content;max-height:calc(max(52%,min(88%,26rem)) - ${SAFE_BOTTOM})!important;margin-block:0!important}}
@container (min-aspect-ratio:1/1){
${P}-close .${PAGES_CLASS}-strip-paper{inset-inline:auto max(1rem,3cqw);top:5rem;bottom:calc(${SAFE_BOTTOM} + 1.5rem);height:auto;width:clamp(19rem,34cqw,36rem)}
${P}-step{min-height:6.5rem}
${reel}::before,${reel}::after{height:calc(50% - 3.5rem)}
}
@media (min-aspect-ratio:1/1){${picker}{inset:5rem auto calc(${SAFE_BOTTOM} + 1.5rem)!important;inset-inline-end:max(1rem,3vw)!important;margin:auto 0!important;width:clamp(19rem,34vw,36rem)!important;height:fit-content;max-height:calc(100% - 6.5rem - ${SAFE_BOTTOM})!important}}
@container (min-width:48rem) and (min-height:34rem){
${P} ${`.${PAGES_CLASS}-step-line`}{font:${handFont(1.875, 1.4)}}
${P}-step-line ${`.${PAGES_CLASS}-name`}{font:${handFont(2.5, 1.2)}}
${P}-step-line ${`.${PAGES_CLASS}-prose`}{font:${handFont(1.75, 1.55)}}
}
/* Much larger text: a word is kept whole, and what is pressed beside another keeps clear of it. */
@container (max-width:16rem){
${P} ${`.${PAGES_CLASS}-step-line`},${P}-step-line ${`.${PAGES_CLASS}-prose`}{font-size:min(1.5rem,10.5cqi)}
${P}-step-line ${`.${PAGES_CLASS}-name`}{font-size:min(2rem,12cqi)}
${P}-close .${PAGES_CLASS}-strip-paper{--torn:1.125rem}
${P}-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
${P}-top button,${P}-whose button{flex:0 1 auto;padding:0 .25rem;font-size:.75rem}
${P}-whose button{font-size:.625rem}
${P} ${`.${PAGES_CLASS}-turn`}{width:2rem}
}
@container (min-aspect-ratio:1/1) and (max-height:34rem){${P}-close .${PAGES_CLASS}-strip-paper{top:.5rem;bottom:calc(${SAFE_BOTTOM} + .5rem);inset-inline-end:calc(4rem + env(safe-area-inset-right,0px))}}
@media (min-aspect-ratio:1/1) and (max-height:34rem){${picker}{inset-block:.5rem!important;inset-inline-end:4rem!important;max-height:calc(100% - 1rem)!important}}
`
}

export const PAGES_CSS = `
${HOST}[${PAGES_ATTRIBUTE}]>canvas,${HOST}[${PAGES_ATTRIBUTE}]>.hc-journal-scene-header,${HOST}[${PAGES_ATTRIBUTE}] .hc-journal-scene-reach{visibility:hidden}
${HOST}[${CHOOSING_ATTRIBUTE}] .${PAGES_CLASS}::after{content:"";position:absolute;inset:0;z-index:8;background:color-mix(in srgb,${v('inkLoud')} 28%,transparent)}
${P}{container-type:size;position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;box-sizing:border-box;padding-top:${SAFE_TOP};background-color:${v('plate')};background-image:${paper('sheet')};color:${v('inkPlain')};text-align:start}
${P} *{box-sizing:border-box}
${P} [hidden]{display:none!important}
${P} button{appearance:none;margin:0;border:0;background:none;color:inherit;font:${sans(1)};text-align:start;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
${P} button:focus-visible,${P} textarea:focus-visible{${focusRing(LOOK)};outline-offset:-2px}

${P}-top,${P}-whose{display:flex;justify-content:center;min-width:0}
${P}-top{flex:none;min-height:3.5rem;padding:0 ${rem(SPACE.md)};border-bottom:${rem(SPACE.hair)} solid ${v('hairline')}}
${P}[data-leave] ${`.${PAGES_CLASS}-top`}{padding-inline:4.25rem}
${P}-top button,${P}-whose button{flex:0 1 11rem;min-width:0;min-height:3.5rem;padding:0 ${rem(SPACE.sm)};text-align:center;font:${sans(PAGES_TYPE.row, 600)};color:${v('inkPlain')};border-block:.1875rem solid transparent}
${P}-top button{flex:1 1 auto;max-width:11rem}
${P}-top button[aria-selected="true"]{color:${v('nameRed')};border-bottom-color:${v('nameRed')}}
${P}-foot{flex:none;display:flex;align-items:stretch;justify-content:center;padding:0 ${rem(SPACE.xs)} ${SAFE_BOTTOM};background:${v('plate')};border-top:${rem(SPACE.hair)} solid ${v('hairline')}}
${P}-whose{flex:0 1 34rem}
/* Where a page is finished (pages-finish.ts): along the bottom, each button the whole row wide, the one that finishes it filled. */
${P}-finish{flex:none;background:${v('plate')}}
${P}-finish>${`.${PAGES_CLASS}-send`}{display:flex;flex-direction:column;gap:${rem(SPACE.sm)};max-height:60cqh;overflow:hidden auto;margin:0!important;padding:${rem(SPACE.md)};border-top:${rem(SPACE.hair)} solid ${v('hairline')}}
${P}-finish>${`.${PAGES_CLASS}-send`}:empty{display:none}
${P}-finish>${`.${PAGES_CLASS}-send`} p{width:100%;max-width:${COLUMN};margin:0 auto;font:${serif(1.125, 1.35)};text-align:center}
${P}-finish p[data-done]::before{content:"\\2713";margin-inline-end:.5rem;font-weight:600;color:${v('nameRed')}}
${P}-finish ${`.${PAGES_CLASS}-press`}{flex:none;width:100%;max-width:${COLUMN};min-height:3.25rem;margin:0 auto;padding:${rem(SPACE.sm)} ${rem(SPACE.md)};border:${rem(SPACE.hair)} solid ${v('hairline')};border-radius:.25rem;font:${sans(PAGES_TYPE.row, 600)};text-align:center}
${P}-finish>${`.${PAGES_CLASS}-send`} ${`.${PAGES_CLASS}-press`}[data-main]{border-color:transparent;background:${v('accentFill')};color:${v('accentInk')}}
/* One button at a time is the one to press: while the row has it, the chat's own Send is quiet, and it is away while the row asks. */
${P}:has(${`.${PAGES_CLASS}-finish [data-main]`}) ${`.${PAGES_CLASS}-tell`} button{background:${v('sunk')};color:${v('inkLoud')}}
${P}:has(${`.${PAGES_CLASS}-finish>[data-asks]`}) ${`.${PAGES_CLASS}-tell`}{display:none}
${P}-whose button{flex:1 1 auto;padding:0 ${rem(SPACE.xs)};font:${sans(1, 600)}}
${P}-whose button[aria-selected="true"]{color:${v('nameRed')};border-top-color:${v('nameRed')}}
/* Whom they follow: an icon beside the lists, and a section of its own (JournalPages #follows). */
${P}-whose button[data-icon]{flex:0 0 2.75rem;display:grid;place-items:center;padding:0}
@container (max-width:26rem){${P}-foot:has([data-icon]) ${`.${PAGES_CLASS}-turn`}{width:2.25rem}${P}-whose:has([data-icon]) button:not([data-icon]){min-width:min-content;padding:0 .125rem;font-size:.9375rem}}
@container (max-width:21rem){${P}-whose:has([data-icon]) button:not([data-icon]){font-size:.8125rem}}
${P}-whose button[data-icon]::before{content:"";width:1.5rem;height:1.5rem;background:currentColor;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='9' cy='8' r='3.5'/%3E%3Cpath d='M2.5 20c0-4 2.6-6.5 6.5-6.5s6.5 2.5 6.5 6.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14c2.2.9 3.5 3 3.5 6'/%3E%3C/svg%3E") center/contain no-repeat}
${P}-follow{display:flex;gap:${rem(SPACE.sm)};margin:${rem(SPACE.md)} 0}
${P}-follow input{flex:1 1 auto;min-width:0;min-height:3rem;box-sizing:border-box;padding:0 ${rem(SPACE.md)};border:${rem(SPACE.hair)} solid ${v('hairline')};border-radius:.25rem;background:${v('sunk')};color:${v('inkLoud')};font:${sans(1)}}
${P} ${`.${PAGES_CLASS}-follow`} button,${P} ${`.${PAGES_CLASS}-follow-who`}+button{flex:none;width:auto;min-height:3rem;padding:0 ${rem(SPACE.md)};border:${rem(SPACE.hair)} solid ${v('hairline')};border-radius:.25rem}
${P}-follow-who{flex:1 1 0;min-width:0;padding:${rem(SPACE.md)} 0;overflow-wrap:anywhere}
${P} ${`.${PAGES_CLASS}-follow-who`} b{font:${sans(1.125, 600)};letter-spacing:0}
${P} ${`.${PAGES_CLASS}-follow-who`}+button{font:${sans(1, 500)}}
${P}-follow+${`.${PAGES_CLASS}-note`}{margin:0 0 ${rem(SPACE.md)}}
${P}-follow+${`.${PAGES_CLASS}-note`}:empty{display:none}
${P} ${`.${PAGES_CLASS}-turn`}{flex:none;display:grid;place-items:center;width:3.25rem;min-height:3.5rem;color:${v('inkLoud')}}
${P}-turn::before{content:"";width:.75rem;height:.75rem;border:solid currentColor;border-width:.1875rem .1875rem 0 0;transform:rotate(45deg)}
${P}-turn[data-by="-1"]::before{transform:rotate(-135deg)}
[dir="rtl"] ${P}-turn::before{transform:rotate(-135deg)}
[dir="rtl"] ${P}-turn[data-by="-1"]::before{transform:rotate(45deg)}
${P}-turn:disabled{opacity:.25;cursor:default}

/* The cigar of the entry in sight, over the strip (pages-smoke.ts): its smoke fades at the edges of its band, never cut. */
${P}-smoke,${P}-body{--band:clamp(7.5rem,16cqh,8.5rem)}
${P}-smoke{position:relative;flex:none;height:var(--band);overflow:hidden;-webkit-mask:${SMOKE_FADE};mask:${SMOKE_FADE};-webkit-mask-composite:source-in;mask-composite:intersect}
/* While a picker is up it stands over the dimmed page, still lit, and the picker under it: an answer is seen as it is given. A press on it only puts the picker away. */
${HOST}[${CHOOSING_ATTRIBUTE}] ${`.${PAGES_CLASS}-smoke`}{z-index:9;pointer-events:none}
@media (min-height:40rem){${HOST}:has(${`.${PAGES_CLASS}-smoke[data-up]`})>.hc-journal-picker{top:calc(${SAFE_TOP} + 12.25rem)!important;max-height:calc(100% - ${SAFE_TOP} - 12.75rem - ${SAFE_BOTTOM})!important}}
${P}-smoke>canvas{opacity:0}
${P}-smoke[data-up]>canvas{opacity:1}
${P}[data-editing] ${`.${PAGES_CLASS}-smoke`}{display:none}
@media (pointer:coarse){${P}:has(textarea:focus) ${`.${PAGES_CLASS}-smoke`}{display:none}}
@media (prefers-reduced-motion:no-preference){${P}-smoke>canvas{transition:opacity 400ms}}
${P}-body{position:relative;flex:1 1 auto;min-height:0;display:flex}
${P}-strip{flex:1 1 auto;min-width:0;display:flex;position:relative;overflow:auto hidden;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none}
${P}-strip::-webkit-scrollbar{display:none}
${P}-view{flex:0 0 100%;width:100%;min-width:0;min-height:0;overflow:hidden auto;overscroll-behavior-y:contain;-webkit-overflow-scrolling:touch;scroll-snap-align:start;scroll-snap-stop:always}
${P}-view[data-leaf="add"]{overflow:hidden;display:flex;flex-direction:column}

${P}-lines{display:flex;flex-direction:column}
${P}-lines p{margin:${rem(SPACE.md)} 0;font:${serif(1.25, 1.4)};color:${v('inkPlain')};text-wrap:pretty}
${P}-app{flex:1 1 auto;min-height:0;overflow:hidden auto;overscroll-behavior:auto contain}
${P}-app>${`.${PAGES_CLASS}-lines`}{padding:${rem(SPACE.sm)} ${rem(SPACE.lg)}}

${P}-icon{display:flex;flex-direction:column;align-items:center;gap:${rem(SPACE.sm)};min-width:0;padding:${rem(SPACE.xs)} 0;text-align:center!important}
${P}-icon i{position:relative;display:grid;place-items:center;width:4rem;height:4rem;border-radius:${RADIUS.round};background-color:${v('plate')};background-image:${paper('card')};box-shadow:${PAPER_EDGE},${elevation('rest')};color:${v('inkLoud')}}
${P}-icon svg{display:block;width:2.625rem;height:2.625rem}
${P}-icon span{display:block;max-width:100%;font:${sans(PAGES_TYPE.icon, 600)};color:${v('inkLoud')};overflow-wrap:anywhere;hyphens:auto}
${P}-icon:active i{transform:scale(.95)}
${P}-icon[data-said] i{box-shadow:inset 0 0 0 .125rem ${v('gilt')},${elevation('rest')}}
${P}-icon[data-said] i::after{content:"\\2713";position:absolute;top:-.375rem;inset-inline-end:-.375rem;display:grid;place-items:center;width:1.5rem;height:1.5rem;border-radius:50%;background:${v('accentFill')};color:${v('accentInk')};font:${sans(0.875, 600)}}

${pagesPaperCss(P, PAGES_CLASS)}
${P}-read{padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.xxxl)};cursor:text}
${P}-name{margin:0 0 ${rem(SPACE.md)};font:${handFont(PAGES_TYPE.name, 1.3)};letter-spacing:.03em;color:${v('nameRed')};overflow-wrap:anywhere;text-wrap:balance}
${P} ${`.${PAGES_CLASS}-part`}{display:block;width:100%;margin:0;padding:0;font:${handFont(PAGES_TYPE.hand)};letter-spacing:.03em;color:${v('inkLoud')};overflow-wrap:anywhere}
@media (pointer:coarse){${P} button${`.${PAGES_CLASS}-part`}{min-height:${TOUCH}}}
${P}-part b{font-weight:inherit}
${P}-part em{font-style:inherit}
${P}-part+${`.${PAGES_CLASS}-prose`},${P}-prose+${`.${PAGES_CLASS}-part`}{margin-top:${rem(SPACE.xl)}}
${P}-mark{display:flex;align-items:center;justify-content:space-between;gap:${rem(SPACE.lg)};max-width:24rem;padding:${rem(SPACE.xs)} 0}
${P}-mark i{flex:none;display:flex;gap:${rem(SPACE.sm)}}
${P}-mark s{width:1rem;height:1rem;border-radius:50%;box-shadow:inset 0 0 0 .125rem ${v('hairline')}}
${P}-mark s[data-on]{background:${v('nameRed')};box-shadow:none}
${P}-picture{display:block;max-width:100%;max-height:26rem;border-radius:${RADIUS.card};box-shadow:${elevation('rest')}}
${P}-prose{margin:0 0 ${rem(SPACE.lg)};font:${handFont(PAGES_TYPE.hand)};letter-spacing:.03em;color:${v('inkLoud')};white-space:pre-line;overflow-wrap:anywhere}
${P}-invite{margin:0 0 ${rem(SPACE.xl)};font:${serif(1.75, 1.3, 400, true)};color:${v('inkPlain')};text-wrap:pretty}
${P} ${`.${PAGES_CLASS}-press`}{display:block;width:100%;min-height:2.875rem;padding:${rem(SPACE.md)} 0;border-bottom:${rem(SPACE.hair)} solid ${v('sunk')};font:${sans(PAGES_TYPE.row, 500)};color:${v('inkLoud')};overflow-wrap:anywhere}
${P} ${`.${PAGES_CLASS}-press`}[data-main]{font-weight:600;color:${v('nameRed')}}
${P} ${`.${PAGES_CLASS}-press`}[data-quiet]{color:${v('inkPlain')}}
@media (hover:hover){${P} ${`.${PAGES_CLASS}-press`}:hover{border-bottom-color:currentColor}}
${P} ${`.${PAGES_CLASS}-press`}:disabled{opacity:.45}

${P}-edit{position:absolute;inset:0;z-index:6;display:flex;flex-direction:column;background:${v('groundFar')}}
${P}-pen{position:relative;flex:1 1 auto;min-height:0}
${P}-put{flex:none;padding:${rem(SPACE.sm)} ${rem(SPACE.md)} max(${rem(SPACE.sm)},${SAFE_BOTTOM});background:${v('plate')};border-top:${rem(SPACE.hair)} solid ${v('hairline')}}
${P}-put button{display:block;width:100%;max-width:${COLUMN};min-height:3.25rem;margin:0 auto;border-radius:.25rem;background:${v('accentFill')};color:${v('accentInk')};font:${sans(PAGES_TYPE.row, 600)};text-align:center}
${P}-leaf{position:absolute!important;inset:${BAR} 0 0;margin-inline:auto}
${P}-inks{position:absolute;inset:0;overflow:hidden;pointer-events:none}
${P}-inks>div,${P}-edit textarea{margin:0;padding:${rem(SPACE.lg)} calc(${PAPER_EDGE_WIDE} + ${rem(SPACE.sm)}) var(--under,50vh);border:0;font:${handFont(PAGES_TYPE.hand)};letter-spacing:.03em;white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;tab-size:4;text-align:start}
${P}-inks>div{color:${v('inkLoud')}}
/* iOS sets a text box's words 3px further in, and no style can take that away. */
@supports (-webkit-touch-callout:none){${P}-inks>div{padding-inline:calc(${PAPER_EDGE_WIDE} + ${rem(SPACE.sm)} + 3px)}}
${P}-edit textarea{position:absolute;inset:0;width:100%;height:100%;outline:0;resize:none;background:transparent;color:transparent;caret-color:${v('nameRed')};overflow-y:auto;scrollbar-width:none}
${P}-edit textarea::-webkit-scrollbar{display:none}
${P}-edit textarea::selection{color:transparent;background:color-mix(in srgb,${v('gilt')} 35%,transparent)}
${P}-edit textarea:focus-visible{box-shadow:none;outline:none}
${P}-edit textarea::placeholder{color:${v('inkQuiet')};font-style:italic}

${P}-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${rem(SPACE.xl)} ${rem(SPACE.sm)};padding:${rem(SPACE.lg)} ${rem(SPACE.md)} ${rem(SPACE.xxxl)};align-content:start}

${P}-chat{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
${P}-said{position:relative;flex:1 1 auto;min-height:0;overflow:hidden auto;overscroll-behavior:auto contain;padding:${rem(SPACE.lg)}}
${P}-log p{margin:0 0 ${rem(SPACE.md)};font:${serif(1.25, 1.45)};color:${v('inkLoud')};overflow-wrap:anywhere;white-space:pre-line}
${P}-log p[data-by="you"]{font:${handFont(PAGES_TYPE.hand, 1.4)};color:${v('nameRed')};text-align:end}
${P}-tell{flex:none;display:flex;align-items:flex-end;gap:${rem(SPACE.sm)};margin:0;padding:${rem(SPACE.sm)} ${rem(SPACE.md)} ${rem(SPACE.md)};border-top:${rem(SPACE.hair)} solid ${v('sunk')}}
${P}-tell textarea{flex:1 1 auto;min-width:0;min-height:${TOUCH};max-height:9rem;margin:0;padding:${rem(SPACE.md)} ${rem(SPACE.lg)};border:0;border-radius:${RADIUS.floating};resize:none;background:${v('sunk')};color:${v('inkLoud')};font:${serif(1.1875, 1.3)}}
${P}-tell button{flex:none;min-height:${TOUCH};padding:0 ${rem(SPACE.lg)};border-radius:${RADIUS.pill};background:${v('accentFill')};color:${v('accentInk')};font:${sans(1.0625, 600)}}
${P}-tell button:disabled{opacity:.45}

${P}-entries:not(:has(>.${PAGES_CLASS}-sheet)){padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.xxxl)}}
${P}-entry{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.md)};min-height:5rem;border-bottom:${rem(SPACE.hair)} solid ${v('hairline')}}
${P}-entry[data-open]{border-inline-start:.25rem solid ${v('nameRed')};padding-inline-start:${rem(SPACE.md)}}
${P} ${`.${PAGES_CLASS}-entry-read`}{flex:1 1 0;min-width:0;min-height:4.5rem;padding:${rem(SPACE.md)} 0}
${P}-entry b{display:block;font:${serif(1.5, 1.2, 600)};color:${v('inkLoud')};overflow-wrap:anywhere}
${P}-entry em{display:block;margin-top:${rem(SPACE.xs)};font:${sans(1)};color:${v('inkPlain')}}
${P}-entry p{flex:1 1 100%;margin:0;padding-top:${rem(SPACE.md)};font:${serif(1.25, 1.35)};color:${v('inkLoud')};overflow-wrap:anywhere}
${P} ${`.${PAGES_CLASS}-photo-off`}{flex:none;display:grid;place-items:center;width:${TOUCH};height:${TOUCH};border-radius:${RADIUS.round};font:${sans(1.75, 400)};color:${v('inkPlain')}}
${P}-note{margin:${rem(SPACE.lg)} 0 0;font:${sans(1)};color:${v('inkPlain')}}
${P}-send{cursor:default}
${P}-send:not(:empty){margin-top:${rem(SPACE.lg)}}
${P}-send p{margin:${rem(SPACE.md)} 0;font:${serif(1.25, 1.35)};color:${v('inkLoud')};text-wrap:pretty}
${P}-read[data-still],${P}-entries ${`.${PAGES_CLASS}-read`}{cursor:default}
${P}-photo{position:relative;width:fit-content;max-width:100%}
${P} ${`.${PAGES_CLASS}-photo-off`}{position:absolute;top:${rem(SPACE.md)};inset-inline-end:${rem(SPACE.sm)};background:${v('plate')};color:${v('inkLoud')};box-shadow:${elevation('rest')}}

${P}[data-editing] ${`.${PAGES_CLASS}-foot`},${P}[data-editing] ${`.${PAGES_CLASS}-finish`},${P}[data-editing] ${`.${PAGES_CLASS}-top`}{display:none}
${P} .hc-journal-writing-rail{inset:0 0 auto;width:100%;height:${BAR};flex-direction:row;align-items:center;justify-content:flex-end;padding:0 ${rem(SPACE.md)};border:0;border-bottom:${rem(SPACE.hair)} solid ${v('sunk')}}
${P}[data-leave] .hc-journal-writing-rail{padding-inline-end:4.25rem}
${P} .hc-journal-writing-rail .hc-journal-writing-rail-things{display:none}
${P} .hc-journal-writing-rail .hc-journal-writing-rail-foot{display:flex;flex:1 1 auto;gap:${rem(SPACE.sm)};padding:0;border:0}
${P} .hc-journal-writing-rail .hc-journal-writing-rail-foot button{min-width:3.25rem;border-radius:${RADIUS.pill};font:${sans(PAGES_TYPE.row, 600)}}
${P} .hc-journal-writing-offers button{font:${sans(PAGES_TYPE.row)}}
${HOST}[${PAGES_ATTRIBUTE}] .hc-journal-picker .hc-journal-picker-row .hc-journal-picker-option{min-height:3.25rem;font-size:${PAGES_TYPE.row}rem}
/* The row that chooses the cigar's own band is a row like the answers: as tall, its words as large. */
${HOST}[${PAGES_ATTRIBUTE}] .hc-journal-picker .hc-journal-band-pick{min-height:3.25rem;font-size:${PAGES_TYPE.row}rem}
@container (min-width:48rem){
${P}-smoke,${P}-body{--band:clamp(8.5rem,22cqh,12rem)}
${P}-entries:not(:has(>.${PAGES_CLASS}-sheet)){padding-inline:max(${rem(SPACE.lg)},calc(50% - ${COLUMN}/2))}
${P}-app>${`.${PAGES_CLASS}-lines`}{width:100%;max-width:60rem;margin-inline:auto}
${P}-log,${P}-said>${`.${PAGES_CLASS}-lines`}{width:100%;max-width:${COLUMN};margin-inline:auto}
${P}-log p[data-by="you"]{font:${handFont(PAGES_TYPE.name, 1.4)}}
${P}-name{font:${handFont(PAGES_TYPE.nameWide, 1.3)}}
${P} ${`.${PAGES_CLASS}-part`},${P}-prose,${P}-inks>div,${P}-edit textarea{font:${handFont(PAGES_TYPE.handWide)}}
${P}-grid{grid-template-columns:repeat(6,minmax(0,1fr));max-width:60rem;margin-inline:auto;gap:${rem(SPACE.xxl)} ${rem(SPACE.lg)}}
${P}-grid ${`.${PAGES_CLASS}-icon`} i{width:6rem;height:6rem}
${P}-grid ${`.${PAGES_CLASS}-icon`} svg{width:3.875rem;height:3.875rem}
${P}-grid ${`.${PAGES_CLASS}-icon`} span{font:${sans(PAGES_TYPE.row, 600)}}
${P}-tell{width:100%;max-width:${COLUMN};margin-inline:auto}
${P} .hc-journal-writing-offers{inset-inline-start:max(${rem(SPACE.sm)},calc(50% - ${COLUMN}/2))}
}
@container (max-height:34rem){${P}-smoke,${P}-body{--band:0px}${P}-smoke{display:none}}
${closeCss()}@media (min-width:48rem){
${HOST}[${PAGES_ATTRIBUTE}]>.hc-journal-picker{inset:0!important;margin:auto!important;width:min(34rem,calc(100% - 2rem))!important;height:fit-content;--hc-picker-origin:50% 60%!important}
@media (min-height:40rem){${HOST}[${PAGES_ATTRIBUTE}]:has(${`.${PAGES_CLASS}-smoke[data-up]`})>.hc-journal-picker{top:calc(${SAFE_TOP} + 15.5rem)!important;max-height:calc(100% - ${SAFE_TOP} - 16.5rem)!important}}
}
@media (prefers-reduced-motion:no-preference){${P}-icon i{transition:transform 120ms}}
`
