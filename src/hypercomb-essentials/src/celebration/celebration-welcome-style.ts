// celebration/celebration-welcome-style.ts
//
// How the welcome looks (celebration-welcome.ts): the look's own colours and
// faces, the words large and alone, and one button's width at the foot. On a
// narrow page the words stand under the drawing; on a wide one beside it.
//
// Sizes are in rem, and no corner is rounder than 4px. Their picture stands
// in the middle of a round of writing, so it is round.

import { TYPE_FAMILY, lookVar as v } from '../revolucionstyle.com/decor/look/journal-look.js'

const STYLE_ID = 'hc-celebration-welcome-styles'
const P = '.hc-cel-wel'
const part = (token: Parameters<typeof v>[0], share: number): string => `color-mix(in srgb,${v(token)} ${share}%,transparent)`

const CSS = `
.hc-cel-frame ${P}-root{position:absolute;inset:0;z-index:10;overflow:hidden;display:flex;flex-direction:column}
${P}-light,${P}-drawn{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
${P}-light{background:radial-gradient(120% 75% at 50% 32%,${v('groundLit')},${v('ground')} 62%,${v('groundFar')})}
${P}-light+${P}-light{opacity:0}
${P}-scroll{position:relative;flex:1 1 auto;min-height:0;overflow:hidden auto;scroll-snap-type:y mandatory;overscroll-behavior:contain;scrollbar-width:none}
${P}-scroll::-webkit-scrollbar{display:none}
.hc-cel-frame ${P}-scroll:focus-visible{outline-offset:-4px}
${P}-step{min-height:100%;height:100%;display:flex;align-items:flex-end;scroll-snap-align:start;scroll-snap-stop:always;color:${v('inkLoud')}}
${P}-copy{width:100%;max-height:100%;overflow:auto;padding:0.75rem 1.25rem 1rem;scrollbar-width:none}
${P}-step:not([data-now]) ${P}-copy{pointer-events:none}
${P}-title{margin:0;max-width:24rem;font:400 1.9375rem/1.16 ${TYPE_FAMILY.serif};letter-spacing:-0.01em;text-wrap:balance;overflow-wrap:anywhere}
${P}-words{margin:0.75rem 0 0;max-width:32rem;font:400 1.0625rem/1.5 ${TYPE_FAMILY.serif};color:${v('inkPlain')};text-wrap:pretty}
${P}-many{margin:0.75rem 0 0;font-size:0.9375rem;color:${v('inkPlain')}}
${P}-many:empty{display:none}
${P}-hint{margin:0.125rem 0 0;font-size:0.9375rem;color:${v('inkQuiet')}}
.hc-cel-frame ${P}-on{display:block;min-height:2.75rem;margin-top:0.5rem;font-weight:600;color:${v('inkLoud')};text-decoration:underline;text-decoration-color:${v('gilt')};text-decoration-thickness:1px;text-underline-offset:0.35rem}
.hc-cel-frame ${P}-line{display:block;width:100%;min-height:2.75rem;border-top:1px solid ${part('hairline', 45)};font-weight:600}
${P}-words+${P}-line{margin-top:0.75rem}
${P}-people{list-style:none;margin:1rem 0 0;padding:0}
.hc-cel-frame ${P}-person{width:100%;min-height:3.25rem;padding:0.5rem 0;display:flex;flex-direction:column;justify-content:center;border-top:1px solid ${part('hairline', 45)}}
${P}-person b{font:400 1.3125rem/1.3 ${TYPE_FAMILY.serif}}
${P}-person small{font-size:0.875rem;line-height:1.4;color:${v('inkQuiet')};display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden}
@media (hover:hover){.hc-cel-frame ${P}-person:hover b{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:0.25rem;text-decoration-color:${v('gilt')}}}
${P}-foot{position:relative;flex:0 0 auto;display:flex;flex-direction:column;gap:0.5rem;padding:0.5rem 1.25rem max(1rem,env(safe-area-inset-bottom,0px));color:${v('inkLoud')}}
.hc-cel-frame ${P}-way{width:100%;min-height:3.25rem;padding:0.5rem 1rem;border-radius:4px;text-align:center;font-weight:600;border:1px solid ${v('gilt')}}
.hc-cel-frame ${P}-way[data-main]{background:${v('accentFill')};border-color:${v('accentFill')};color:${v('accentInk')}}
.hc-cel-frame ${P}-way:active{transform:translateY(1px)}
${P}-face{position:absolute;left:0;top:0;width:7.25rem;height:7.25rem;display:grid;place-items:center;overflow:hidden;border-radius:50%;opacity:0;pointer-events:none;
  font:400 4rem/1 ${TYPE_FAMILY.serif};color:${v('gilt')};transition:opacity .6s}
${P}-face img{width:100%;height:100%;object-fit:cover}
${P}-read{min-height:7rem;overflow:auto}
${P}-read blockquote{margin:0;max-width:34rem;font:400 1.25rem/1.45 ${TYPE_FAMILY.serif};white-space:pre-line;overflow-wrap:anywhere}
${P}-by{margin:0.5rem 0 0;font-size:0.9375rem;color:${v('inkQuiet')}}
@media (max-height:36rem){${P}-title{font-size:1.5rem}${P}-words{font-size:0.9375rem;margin-top:0.5rem}}
@media (min-width:52rem){
  ${P}-step{align-items:center}
  ${P}-copy{width:40%;padding:2rem 1rem 2rem 4rem}
  [dir="rtl"] ${P}-copy{padding:2rem 4rem 2rem 1rem}
  ${P}-title{font-size:clamp(2.25rem,3.6vw,3.5rem);line-height:1.1;letter-spacing:-0.02em}
  ${P}-words{margin-top:1.25rem;font-size:1.25rem}
  ${P}-foot{width:40%;padding:0 1rem 2.5rem 4rem}
  [dir="rtl"] ${P}-foot{padding:0 4rem 2.5rem 1rem}
  ${P}-light{background:radial-gradient(75% 90% at 70% 50%,${v('groundLit')},${v('ground')} 62%,${v('groundFar')})}
  [dir="rtl"] ${P}-light{background:radial-gradient(75% 90% at 30% 50%,${v('groundLit')},${v('ground')} 62%,${v('groundFar')})}
  ${P}-read blockquote{font-size:1.625rem}
}
`

/** Put the styles in the document once. */
export function ensureWelcomeStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  doc.head.append(style)
}
