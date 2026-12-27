// revolucionstyle.com/decor/scene/pages/pages-paper.ts
//
// THE SCROLL AN ENTRY IS READ AND WRITTEN ON, as a page draws it: the room's
// own scroll with nothing of the room. Its paper is the look's sheet
// (`SHEET_FIBRE`, daylight in every setting, so it carries the daylight inks),
// torn down both sides by the scroll's own recipe (kit/parts/torn-edge.ts)
// and worn toward the tear; a wooden roller with brass ends holds it at its
// head and its foot. The tear is one length that ends where it began, hung
// again and again down the side, however long the entry is.

import { seeded } from '../../kit/lathe.js'
import { TORN_STEPS, tornLoop } from '../../kit/parts/torn-edge.js'
import { LOOK, MATERIAL_TINT, SPACE, TYPE_FAMILY, elevation, lookVar, lookVars, rem } from '../../look/journal-look.js'
import { BRASS_BAR, SHEET_FIBRE, shade, woodGrain } from '../../look/surfaces.js'

/** The hand, `size` rem. */
export const handFont = (size: number, line = 1.65): string => `italic 400 ${size}rem/${line} ${TYPE_FAMILY.hand}`

/** How wide the torn side stands: set on the paper, narrower on a narrow surface. */
export const PAPER_EDGE_WIDE = 'var(--torn)'

// One length of the tear, in the scroll's own pixels.
const WIDE = 96
const TALL = 1200
const TEAR_AT = 14

interface Tear { readonly worn: string; readonly mask: string }

function tear(seed: number, flipped: boolean): Tear {
  const loop = tornLoop(seeded(seed))
  // Past both ends, so a stroke is whole where one length meets the next.
  const points = Array.from({ length: TORN_STEPS + 5 }, (_, i) => {
    const step = i - 2
    const x = TEAR_AT + loop[(step + TORN_STEPS) % TORN_STEPS]!
    return `${x.toFixed(1)} ${((TALL * step) / TORN_STEPS).toFixed(1)}`
  })
  const line = `M${points.join('L')}`
  const top = points[0]!.split(' ')[1]!, foot = points.at(-1)!.split(' ')[1]!
  const sheet = `${line}L${WIDE} ${foot}L${WIDE} ${top}Z`, beside = `${line}L0 ${foot}L0 ${top}Z`
  const picture = (inside: string): string => {
    const turned = flipped ? `<g transform="translate(${WIDE} 0) scale(-1 1)">${inside}</g>` : inside
    return `url("data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDE} ${TALL}" preserveAspectRatio="none">${turned}</svg>`)}")`
  }
  const strokes = (ink: string, of: readonly (readonly [number, number])[]): string =>
    of.map(([wide, alpha]) => `<path d="${line}" stroke="${ink}" stroke-width="${wide}" stroke-opacity="${alpha}"/>`).join('')
  return {
    worn: picture(
      `<defs><clipPath id="s"><path d="${sheet}"/></clipPath><clipPath id="b"><path d="${beside}"/></clipPath></defs>`
      + `<g fill="none" stroke-linejoin="round"><g clip-path="url(#b)">${strokes(LOOK.shadow, [[26, 0.05], [16, 0.07], [7, 0.12]])}</g>`
      // Worn as the scroll's sheet is (scroll-decor.ts `paintPaper`).
      + `<g clip-path="url(#s)">${strokes(MATERIAL_TINT.paper.edge, [[60, 0.3], [26, 0.5], [8, 0.85]])}</g></g>`),
    mask: picture(`<path d="${sheet}"/>`),
  }
}

/** The rules of the scroll. `page`: the views' own selector; `name`: their class. */
export function pagesPaperCss(page: string, name: string): string {
  const left = tear(4417, false), right = tear(733, true)
  const torn = PAPER_EDGE_WIDE
  const sides = `left var(--at) / ${torn} calc(${torn}*${TALL / WIDE}) repeat-y`
  const other = `right var(--at) / ${torn} calc(${torn}*${TALL / WIDE}) repeat-y`
  const paper = `${page} .${name}-paper`
  return `
/* One ground under all of it, the cigar's band as the scroll's sides: it is there while a scroll is what is shown. */
${page}::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:0;background:linear-gradient(${lookVar('plate')} 3.5rem,transparent 26rem),radial-gradient(120% 90% at 8% 0%,${lookVar('groundLit')} 0%,${lookVar('ground')} 45%,${lookVar('groundFar')} 100%)}
${page}:has(.${name}-view:not([inert])>.${name}-sheet)::before{opacity:1}
@media (prefers-reduced-motion:no-preference){${page}::before{transition:opacity 260ms}}
${paper}{${lookVars(LOOK)};--torn:2rem;--at:0px;position:relative;isolation:isolate;width:100%;max-width:52rem;color:${lookVar('inkLoud')}}
${paper}::before,${paper}::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none}
${paper}::before{background:${SHEET_FIBRE},${MATERIAL_TINT.paper.sheet};mask:${left.mask} ${sides},${right.mask} ${other},linear-gradient(black,black) center / calc(100% - 2*${torn} + 2px) 100% no-repeat}
${paper}::after{background:${left.worn} ${sides},${right.worn} ${other}}
${page}-sheet{display:flex;flex-direction:column;min-height:100%;margin-inline:auto}
${page}-sheet>.${name}-read{flex:1 1 auto;padding-inline:calc(${torn} + ${rem(SPACE.sm)})}
${page}-roller{position:relative;z-index:1;flex:none;display:block;height:1.375rem;margin-inline:.625rem;border-radius:.25rem;background:linear-gradient(180deg,transparent 0 45%,${shade(0.42)} 100%),${woodGrain('shelf')},${MATERIAL_TINT.wood.honey};box-shadow:${elevation('rest')}}
${page}-roller::before,${page}-roller::after{content:"";position:absolute;inset-block:-.125rem;width:.75rem;border-radius:.25rem;background:${BRASS_BAR}}
${page}-roller::before{left:-.5rem}
${page}-roller::after{right:-.5rem}
@container (min-width:48rem){${paper}{--torn:4rem}}
`
}
