// revolucionstyle.com/decor/scene/pages/pages-sheet.ts
//
// HOW THE PAGES LOOK (D-47; on a wide surface the same, in one column, D-49). One rule over all of it: LARGE
// AND PLAIN. The page is read at 1.25rem and up; an icon is a launcher's
// size, four across, its name under it at a control's size; a row is a full
// finger tall. Everything takes the whole surface: nothing of the room shows
// beside it. Colours, type, space and corners are the look's.

import { LOOK, RADIUS, SPACE, TOUCH_MIN_REM, TYPE_FAMILY, elevation, focusRing, lookVar, rem } from '../../look/journal-look.js'
import { PAPER_EDGE, paper } from '../../look/surfaces.js'

export const PAGES_CLASS = 'hc-journal-pages'
/** On the surface while the views are up: the room under them stands unseen. */
export const PAGES_ATTRIBUTE = 'data-journal-pages'

/** The page's own reading sizes, in rem: larger than the desk's, for a hand's distance. */
export const PAGES_TYPE = Object.freeze({ name: 2.125, answer: 1.5, prose: 1.3125, icon: 0.9375, row: 1.125 })

/** On the surface while a picker is up over the views: they are dimmed, and a press on them only puts it away. */
export const CHOOSING_ATTRIBUTE = 'data-journal-choosing'

const HOST = '#hc-journal-scene-host'
const P = `${HOST} .${PAGES_CLASS}`
const v = lookVar
const SAFE_BOTTOM = 'max(env(safe-area-inset-bottom,0px),var(--hc-safe-bottom,0px))'
const SAFE_TOP = 'max(env(safe-area-inset-top,0px),var(--hc-safe-top,0px),var(--hc-inset-top,0px))'
/** How wide the words run on a wide surface. */
const COLUMN = '44rem'
/** The bar over the page while it is written on. */
const BAR = '4rem'
const TOUCH = rem(Math.max(3, TOUCH_MIN_REM))
const serif = (size: number, line: number, weight = 400, italic = false): string =>
  `${italic ? 'italic ' : ''}${weight} ${size}rem/${line} ${TYPE_FAMILY.serif}`
const sans = (size: number, weight = 500): string => `${weight} ${size}rem/1.25 ${TYPE_FAMILY.sans}`

export const PAGES_CSS = `
${HOST}[${PAGES_ATTRIBUTE}]>canvas,${HOST}[${PAGES_ATTRIBUTE}]>.hc-journal-scene-header,${HOST}[${PAGES_ATTRIBUTE}] .hc-journal-scene-reach{visibility:hidden}
${HOST}[${CHOOSING_ATTRIBUTE}] .${PAGES_CLASS}::after{content:"";position:absolute;inset:0;z-index:8;background:color-mix(in srgb,${v('inkLoud')} 28%,transparent)}
${P}{container-type:size;position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;box-sizing:border-box;padding-top:${SAFE_TOP};background-color:${v('plate')};background-image:${paper('sheet')};color:${v('inkPlain')};text-align:start}
${P} *{box-sizing:border-box}
${P} [hidden]{display:none!important}
${P} button{appearance:none;margin:0;border:0;background:none;color:inherit;font:${sans(1)};text-align:start;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
${P} button:focus-visible,${P} textarea:focus-visible{${focusRing(LOOK)};outline-offset:-2px}

${P}-top{flex:none;display:flex;align-items:center;gap:${rem(SPACE.sm)};min-height:4rem;padding:${rem(SPACE.sm)} ${rem(SPACE.md)}}
${P}[data-leave] ${`.${PAGES_CLASS}-top`}{padding-inline-end:4.25rem}
${P}-switch{flex:1 1 auto;display:flex;min-width:0;padding:${rem(SPACE.xs)};border-radius:${RADIUS.pill};background:${v('sunk')}}
${P}-switch button{flex:1 1 0;min-width:0;min-height:2.75rem;padding:0 ${rem(SPACE.xs)};border-radius:${RADIUS.pill};text-align:center;font:${sans(1, 600)};color:${v('inkPlain')}}
${P}-switch button[aria-selected="true"]{background:${v('plate')};color:${v('inkLoud')};box-shadow:${elevation('contact')}}

${P}-body{position:relative;flex:1 1 auto;min-height:0;display:flex}
${P}-view{flex:1 1 auto;min-width:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}


${P}-icon{display:flex;flex-direction:column;align-items:center;gap:${rem(SPACE.sm)};min-width:0;padding:${rem(SPACE.xs)} 0;text-align:center!important}
${P}-icon i{position:relative;display:grid;place-items:center;width:4rem;height:4rem;border-radius:${RADIUS.round};background-color:${v('plate')};background-image:${paper('card')};box-shadow:${PAPER_EDGE},${elevation('rest')};color:${v('inkLoud')}}
${P}-icon svg{display:block;width:2.625rem;height:2.625rem}
${P}-icon span{display:block;max-width:100%;font:${sans(PAGES_TYPE.icon, 600)};color:${v('inkLoud')};overflow-wrap:anywhere;hyphens:auto}
${P}-icon:active i{transform:scale(.95)}
${P}-icon[data-said] i{box-shadow:inset 0 0 0 .125rem ${v('gilt')},${elevation('rest')}}
${P}-icon[data-said] i::after{content:"\\2713";position:absolute;top:-.375rem;inset-inline-end:-.375rem;display:grid;place-items:center;width:1.5rem;height:1.5rem;border-radius:50%;background:${v('accentFill')};color:${v('accentInk')};font:${sans(0.875, 600)}}

${P}-read{padding:${rem(SPACE.sm)} ${rem(SPACE.xl)} ${rem(SPACE.xxxl)} ${rem(SPACE.lg)};cursor:text}
${P}-name{margin:0 0 ${rem(SPACE.xl)};padding-bottom:${rem(SPACE.lg)};border-bottom:${rem(SPACE.hair)} solid ${v('hairline')};font:${serif(PAGES_TYPE.name, 1.12, 600)};color:${v('nameRed')};overflow-wrap:anywhere;text-wrap:balance}
${P}-part{display:block;width:100%;margin:0 0 ${rem(SPACE.lg)};padding:${rem(SPACE.xs)} 0}
${P}-part b{display:block;font:${sans(0.875, 600)};letter-spacing:.06em;color:${v('inkQuiet')}}
${P}-part em{display:block;margin-top:${rem(SPACE.xs)};font:${serif(PAGES_TYPE.answer, 1.25, 400, true)};color:${v('inkLoud')};overflow-wrap:anywhere}
${P}-part+${`.${PAGES_CLASS}-prose`}{margin-top:${rem(SPACE.xxl)}}
${P}-mark{display:flex;align-items:center;justify-content:space-between;gap:${rem(SPACE.lg)};max-width:24rem;padding:${rem(SPACE.xs)} 0}
${P}-mark em{margin:0}
${P}-mark i{flex:none;display:flex;gap:${rem(SPACE.sm)}}
${P}-mark s{width:1rem;height:1rem;border-radius:50%;box-shadow:inset 0 0 0 .125rem ${v('hairline')}}
${P}-mark s[data-on]{background:${v('nameRed')};box-shadow:none}
${P}-picture{display:block;max-width:100%;max-height:26rem;border-radius:${RADIUS.card};box-shadow:${elevation('rest')}}
${P}-prose{margin:0 0 ${rem(SPACE.xl)};font:${serif(PAGES_TYPE.prose, 1.6)};color:${v('inkLoud')};white-space:pre-line;overflow-wrap:anywhere}
${P}-prose:first-of-type::first-letter{float:inline-start;margin:.04em .1em 0 0;font:${serif(3.5, 0.82, 600)};color:${v('nameRed')}}
${P}-invite{margin:0 0 ${rem(SPACE.xl)};font:${serif(1.75, 1.3, 400, true)};color:${v('inkPlain')};text-wrap:pretty}
${P}-ways{display:flex;flex-direction:column;gap:${rem(SPACE.md)}}
${P} ${`.${PAGES_CLASS}-press`}{display:flex;align-items:center;justify-content:center;width:100%;min-height:3.5rem;padding:${rem(SPACE.sm)} ${rem(SPACE.lg)};border-radius:${RADIUS.pill};background:${v('sunk')};color:${v('inkLoud')};font:${sans(PAGES_TYPE.row, 600)};text-align:center}
${P} ${`.${PAGES_CLASS}-press`}[data-main]{background:${v('accentFill')};color:${v('accentInk')}}

${P}-edit{position:absolute;inset:0;z-index:6;background-color:${v('plate')};background-image:${paper('sheet')}}
${P}-edit textarea{position:absolute;inset:${BAR} 0 0;width:100%;height:calc(100% - ${BAR});margin:0;padding:${rem(SPACE.lg)} ${rem(SPACE.xl)} 50vh;border:0;outline:0;resize:none;background:transparent;color:${v('inkLoud')};caret-color:${v('nameRed')};font:${serif(PAGES_TYPE.prose, 1.6)};overflow-y:auto}
${P}-edit:has(>.hc-journal-writing-offers:not([hidden])) textarea{height:calc(55% - ${BAR})}
${P}-edit textarea:focus-visible{box-shadow:none;outline:none}
${P}-edit textarea::placeholder{color:${v('inkQuiet')};font-style:italic}

${P}-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${rem(SPACE.xl)} ${rem(SPACE.sm)};padding:${rem(SPACE.lg)} ${rem(SPACE.md)} ${rem(SPACE.xxxl)};align-content:start}

${P}-list{padding-bottom:0}
${P}-group{margin:0;padding:0 0 ${rem(SPACE.lg)}}
${P}-group>h2{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:${rem(SPACE.md)};margin:0;padding:${rem(SPACE.md)} ${rem(SPACE.lg)};background:${v('sunk')};font:${serif(1.375, 1.2, 600)};color:${v('inkLoud')}}
${P}-group>h2 svg{flex:none;width:2rem;height:2rem}
${P} ${`.${PAGES_CLASS}-row`}{display:flex;align-items:center;gap:${rem(SPACE.md)};width:100%;min-height:3.25rem;padding:${rem(SPACE.sm)} ${rem(SPACE.lg)};border-bottom:${rem(SPACE.hair)} solid ${v('sunk')};font:${sans(PAGES_TYPE.row)};color:${v('inkLoud')}}
${P} ${`.${PAGES_CLASS}-row`} s{flex:none;display:grid;place-items:center;width:1.75rem;height:1.75rem;border:.125rem solid ${v('hairline')};border-radius:${RADIUS.control};text-decoration:none;color:transparent;font:${sans(1.125, 600)}}
${P} ${`.${PAGES_CLASS}-row`}[data-one] s{border-radius:50%}
${P} ${`.${PAGES_CLASS}-row`}[aria-checked="true"] s{border-color:${v('accentFill')};background:${v('accentFill')};color:${v('accentInk')}}
${P} ${`.${PAGES_CLASS}-row`}[data-more]{color:${v('inkPlain')};font-weight:600}
${P}-finish{position:sticky;bottom:0;padding:${rem(SPACE.md)} ${rem(SPACE.lg)};background:${v('plate')};border-top:${rem(SPACE.hair)} solid ${v('sunk')}}

${P}-community{display:flex;flex-direction:column;overflow:hidden}
${P}-strip{flex:none;display:flex;gap:${rem(SPACE.sm)};padding:${rem(SPACE.sm)} ${rem(SPACE.md)} ${rem(SPACE.md)};overflow-x:auto;scrollbar-width:none;border-bottom:${rem(SPACE.hair)} solid ${v('sunk')}}
${P}-strip ${`.${PAGES_CLASS}-icon`}{flex:none;width:5rem}
${P}-everyone{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;zoom:1.2}
${P}-everyone [data-part="close"]{display:none}

${P}-chat{display:flex;flex-direction:column}
${P}-said{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:${rem(SPACE.md)};padding:${rem(SPACE.lg)}}
${P}-said p{margin:0;max-width:85%;padding:${rem(SPACE.md)} ${rem(SPACE.lg)};border-radius:${RADIUS.floating};font:${serif(1.1875, 1.45)};color:${v('inkLoud')};overflow-wrap:anywhere;white-space:pre-line}
${P}-said p[data-by="journal"]{align-self:flex-start;background:${v('sunk')}}
${P}-said p[data-by="you"]{align-self:flex-end;background:${v('accentFill')};color:${v('accentInk')}}
${P}-answers{flex:none;display:flex;flex-wrap:wrap;gap:${rem(SPACE.sm)};max-height:11rem;overflow-y:auto;padding:0 ${rem(SPACE.lg)} ${rem(SPACE.md)}}
${P}-answers button{min-height:2.875rem;padding:0 ${rem(SPACE.lg)};border-radius:${RADIUS.pill};box-shadow:inset 0 0 0 .09375rem ${v('hairline')};font:${sans(1.0625)};color:${v('inkLoud')}}
${P}-answers button[data-quiet]{box-shadow:none;color:${v('inkPlain')}}
${P}-tell{flex:none;display:flex;align-items:flex-end;gap:${rem(SPACE.sm)};margin:0;padding:${rem(SPACE.sm)} ${rem(SPACE.md)} ${rem(SPACE.md)};border-top:${rem(SPACE.hair)} solid ${v('sunk')}}
${P}-tell textarea{flex:1 1 auto;min-width:0;min-height:${TOUCH};max-height:9rem;margin:0;padding:${rem(SPACE.md)} ${rem(SPACE.lg)};border:0;border-radius:${RADIUS.floating};resize:none;background:${v('sunk')};color:${v('inkLoud')};font:${serif(1.1875, 1.3)}}
${P}-tell button{flex:none;min-height:${TOUCH};padding:0 ${rem(SPACE.lg)};border-radius:${RADIUS.pill};background:${v('accentFill')};color:${v('accentInk')};font:${sans(1.0625, 600)}}
${P}-tell button:disabled{opacity:.45}

${P}-top>.${PAGES_CLASS}-press{flex:1 1 auto;min-height:3.25rem}
${P}-entries{padding:${rem(SPACE.sm)} ${rem(SPACE.lg)} ${rem(SPACE.xxxl)}}
${P}-entry{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.md)};min-height:5rem;border-bottom:${rem(SPACE.hair)} solid ${v('hairline')}}
${P}-entry[data-open]{border-inline-start:.25rem solid ${v('nameRed')};padding-inline-start:${rem(SPACE.md)}}
${P} ${`.${PAGES_CLASS}-entry-read`}{flex:1 1 0;min-width:0;min-height:4.5rem;padding:${rem(SPACE.md)} 0}
${P}-entry b{display:block;font:${serif(1.5, 1.2, 600)};color:${v('inkLoud')};overflow-wrap:anywhere}
${P}-entry em{display:block;margin-top:${rem(SPACE.xs)};font:${sans(1)};color:${v('inkPlain')}}
${P}-entry p{flex:1 1 100%;margin:0;padding-top:${rem(SPACE.md)};font:${serif(1.25, 1.35)};color:${v('inkLoud')};overflow-wrap:anywhere}
${P} ${`.${PAGES_CLASS}-entry`}>.${PAGES_CLASS}-press{flex:1 1 0;width:auto;margin-bottom:${rem(SPACE.md)}}
${P} ${`.${PAGES_CLASS}-entry-off`},${P} ${`.${PAGES_CLASS}-photo-off`}{flex:none;display:grid;place-items:center;width:${TOUCH};height:${TOUCH};border-radius:${RADIUS.round};font:${sans(1.75, 400)};color:${v('inkPlain')}}
${P}-note{margin:${rem(SPACE.xl)} 0 0;font:${sans(1)};color:${v('inkPlain')}}
${P}-read>.${PAGES_CLASS}-press{margin-top:${rem(SPACE.xxl)}}
${P}-send{cursor:default}
${P}-send:not(:empty){display:flex;flex-direction:column;gap:${rem(SPACE.md)};margin-top:${rem(SPACE.xxl)}}
${P}-send p{margin:0;font:${serif(1.25, 1.35)};color:${v('inkLoud')};text-wrap:pretty}
${P}-entries>${`.${PAGES_CLASS}-read`}{padding-inline:0;cursor:default}
${P}-photo{position:relative;width:fit-content;max-width:100%}
${P} ${`.${PAGES_CLASS}-photo-off`}{position:absolute;top:${rem(SPACE.md)};inset-inline-end:${rem(SPACE.sm)};background:${v('plate')};color:${v('inkLoud')};box-shadow:${elevation('rest')}}

${P}-tabs{flex:none;display:flex;padding:0 0 ${SAFE_BOTTOM};background:${v('plate')};border-top:${rem(SPACE.hair)} solid ${v('hairline')}}
${P}-tabs button{flex:1 1 0;min-height:3.75rem;text-align:center;font:${sans(1.0625, 600)};color:${v('inkPlain')};border-top:.1875rem solid transparent}
${P}-tabs button[aria-selected="true"]{color:${v('nameRed')};border-top-color:${v('nameRed')}}
${P}[data-editing] ${`.${PAGES_CLASS}-tabs`},${P}[data-editing] ${`.${PAGES_CLASS}-top`}{display:none}
${P} .hc-journal-writing-rail{inset:0 0 auto;width:100%;height:${BAR};flex-direction:row;align-items:center;justify-content:flex-end;padding:0 ${rem(SPACE.md)};border:0;border-bottom:${rem(SPACE.hair)} solid ${v('sunk')}}
${P}[data-leave] .hc-journal-writing-rail{padding-inline-end:4.25rem}
${P} .hc-journal-writing-rail .hc-journal-writing-rail-things{display:none}
${P} .hc-journal-writing-rail .hc-journal-writing-rail-foot{display:flex;flex:1 1 auto;gap:${rem(SPACE.sm)};padding:0;border:0}
${P} .hc-journal-writing-rail .hc-journal-writing-rail-foot button{min-width:3.25rem;border-radius:${RADIUS.pill};font:${sans(PAGES_TYPE.row, 600)}}
${P} .hc-journal-writing-rail .hc-journal-writing-rail-foot .hc-journal-writing-rail-done{margin-inline-start:auto;padding-inline:${rem(SPACE.xl)};font:${sans(PAGES_TYPE.row, 600)}}
${P} .hc-journal-writing-offers button{font:${sans(PAGES_TYPE.row)}}
${HOST}[${PAGES_ATTRIBUTE}] .hc-journal-picker .hc-journal-picker-row .hc-journal-picker-option{min-height:3.25rem;font-size:${PAGES_TYPE.row}rem}
@container (min-width:48rem){
${P}-top{justify-content:center}
${P}[data-leave] ${`.${PAGES_CLASS}-top`}{padding-inline:4.25rem}
${P}-switch{flex:0 1 30rem}
${P}-top>.${PAGES_CLASS}-press{flex:0 1 30rem}
${P}-entries{padding-inline:max(${rem(SPACE.lg)},calc(50% - ${COLUMN}/2))}
${P}-read,${P}-group,${P}-finish{max-width:${COLUMN};margin-inline:auto}
${P}-read{padding:${rem(SPACE.xxl)} ${rem(SPACE.lg)} ${rem(SPACE.xxxl)}}
${P}-grid{grid-template-columns:repeat(6,minmax(0,1fr));max-width:60rem;margin-inline:auto;gap:${rem(SPACE.xxl)} ${rem(SPACE.lg)}}
${P}-grid ${`.${PAGES_CLASS}-icon`} i{width:6rem;height:6rem}
${P}-grid ${`.${PAGES_CLASS}-icon`} svg{width:3.875rem;height:3.875rem}
${P}-grid ${`.${PAGES_CLASS}-icon`} span{font:${sans(PAGES_TYPE.row, 600)}}
${P}-strip{flex-wrap:wrap;justify-content:center}
${P}-said,${P}-answers,${P}-tell{width:100%;max-width:${COLUMN};margin-inline:auto}
${P}-edit textarea{padding-inline:max(${rem(SPACE.xl)},calc(50% - ${COLUMN}/2 + ${rem(SPACE.lg)}))}
${P} .hc-journal-writing-offers{inset-inline-start:max(${rem(SPACE.sm)},calc(50% - ${COLUMN}/2))}
${P}-tabs{justify-content:center}
${P}-tabs button{flex:0 1 15rem}
}
@media (min-width:48rem){
${HOST}[${PAGES_ATTRIBUTE}]>.hc-journal-picker{inset:0!important;margin:auto!important;width:min(34rem,calc(100% - 2rem))!important;height:fit-content;--hc-picker-origin:50% 60%!important}
}
@media (prefers-reduced-motion:no-preference){${P}-icon i{transition:transform 120ms}}
`
