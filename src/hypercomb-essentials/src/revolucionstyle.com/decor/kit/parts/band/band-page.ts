// revolucionstyle.com/decor/kit/parts/band/band-page.ts
//
// THE BAND ON A PAGE: the same two bands the room paints, as a page draws
// them, so the flat page, the wall, a published door and the phone show the
// band the cigar wears and the band the book keeps, never a third drawing.
//
//   houseBandsArt      the house's two bands round a small cigar drawn on
//                      a page (an SVG group, laid into the page's own
//                      picture): the Hypercomb band with its honeycomb, its
//                      gold edges and the mark (the gold hexagon with the H
//                      cut out of it) facing the reader; a hair below it,
//                      toward the foot, as the cigar wears it
//                      (artifacts/cigar/cigar-shapes.ts `cigarMeasure`:
//                      the second band begins past the first, away from the
//                      head), the Revolución band, white between black edges
//                      and yellow lines, its name running round it. As the
//                      label is printed (D-7): the mark and the name lie as
//                      they lie on the cigar, along the roll.
//   makerBandElement   the maker's band laid across something (the head of
//                      a pile of prints, a name on a sheet): a strip printed
//                      in the maker's print with a gilt rule and gilt
//                      lozenges, and on its crest a paper cartouche that
//                      holds whatever the page puts in it (a heading, a
//                      count). Its look is `makerBandStyle()`.
//
// PRINTED PAPER IS PAPER IN EVERY ROOM: the band's ground, gilt, paper and
// ink are the materials' own tints, the same by day and in the evening; only
// the shadow it throws is the room's. Every colour is the look's.
//
// NOTHING IS CUT: the cartouche grows with what is put in it, and its words
// wrap anywhere before they would overflow.

import { BAND_TINT, EASE, LOOK, MATERIAL_TINT, MOTION, SPACE, TYPE, easeCss, fontOf, type Hex, type TypeStyle } from '../../../look/journal-look.js'
import { len, lift, role } from '../../../look/surfaces.js'
import { veil } from '../colour-mix.js'
import { hexagonCorners } from '../hexagon.js'
import { HOUSE_BAND_WIDTH, HOUSE_NAME } from './band-house.js'
import { BAND_PRINTS, bandInks, isBandPrint, type BandPrint } from './band-maker.js'

// ── the house bands, round a cigar on a page ──────────────────────────

/** Where the house bands go on a small cigar drawn on a page. */
export interface HouseBandsPlace {
  /** Where the two bands begin along the roll, at their foot end: the
   *  roll lies head right, so this is their left edge. The Revolución band
   *  lies from here, then the gap, then the Hypercomb band toward the head,
   *  as the cigar wears them. */
  readonly x: number
  /** The top of the roll at the bands, and its height there (its diameter). */
  readonly top: number
  readonly tall: number
  /** How many of the picture's units to a centimetre along the roll. */
  readonly unit: number
  /** A name no other picture on the page uses, for its gradients. */
  readonly id: string
}

const SVG = 'http://www.w3.org/2000/svg'
const LETTERS = '"Helvetica Neue", Arial, sans-serif'

const svgShape = (tag: string, attributes: Readonly<Record<string, string | number>>): SVGElement => {
  const made = document.createElementNS(SVG, tag)
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, String(value))
  return made
}

const points = (corners: readonly (readonly [number, number])[]): string => corners.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ')

/** A five-pointed star, its points `r` out, at (x, y), its first point toward `toward` (radians). */
function starPoints(x: number, y: number, r: number, toward: number): string {
  const out: [number, number][] = []
  for (let i = 0; i < 10; i++) {
    const a = toward + (i / 10) * Math.PI * 2
    const reach = i % 2 ? r * 0.42 : r
    out.push([x + Math.cos(a) * reach, y + Math.sin(a) * reach])
  }
  return points(out)
}

/**
 * The house's two bands round a small cigar drawn on a page, the roll lying
 * head right with its foot at the left: an SVG group to lay into the page's
 * own picture. Foot to head, from `x`: the Revolución band, the gap, the
 * Hypercomb band (the cigar's own order, D-7). Decoration: it says nothing to a screen reader (the page's
 * words say what the cigar is). Answers the group and how long, along the
 * roll, the two bands take.
 */
export function houseBandsArt(place: HouseBandsPlace): { readonly node: SVGGElement; readonly wide: number } {
  const { x, top, tall, unit, id } = place
  const hive = HOUSE_BAND_WIDTH.hive * unit
  const gap = HOUSE_BAND_WIDTH.gap * unit
  const second = HOUSE_BAND_WIDTH.second * unit
  // Foot to head: the Revolución band from x, the Hypercomb band past the gap.
  const sx = x, hx = x + second + gap
  const proud = tall * 0.04
  const y0 = top - proud, y1 = top + tall + proud, middle = top + tall / 2
  const group = svgShape('g', { 'aria-hidden': 'true', class: 'hc-band-house' }) as SVGGElement
  const defs = svgShape('defs', {})
  const gold = svgShape('linearGradient', { id: `${id}-gold`, x1: 0, y1: 0, x2: 0, y2: 1 })
  for (const [offset, colour] of [[0, BAND_TINT.hive.goldPale], [0.5, BAND_TINT.hive.gold], [1, BAND_TINT.hive.goldDeep]] as const) {
    gold.append(svgShape('stop', { offset, 'stop-color': colour }))
  }
  // The comb pressed into the Hypercomb band, in its deep gold.
  const cell = hive * (21 / 304)
  const comb = svgShape('pattern', { id: `${id}-comb`, patternUnits: 'userSpaceOnUse', width: cell * 3, height: cell * Math.sqrt(3), x: hx, y: middle })
  for (const [cx, cy] of [[cell, 0], [cell * 2.5, cell * Math.sqrt(3) / 2], [cell, cell * Math.sqrt(3)], [-cell / 2, cell * Math.sqrt(3) / 2]] as const) {
    // On the roll the comb lies as the picture is turned: flat top and foot.
    comb.append(svgShape('polygon', {
      points: points(hexagonCorners(cx, cy, cell - cell * 0.07).map(([px, py]) => [cx + (py - cy), cy + (px - cx)] as const)),
      fill: 'none', stroke: BAND_TINT.hive.goldDeep, 'stroke-opacity': 0.42, 'stroke-width': cell * 0.09,
    }))
  }
  // The roll's round: lit along its top where the window is, deeper under.
  const round = svgShape('linearGradient', { id: `${id}-round`, x1: 0, y1: 0, x2: 0, y2: 1 })
  round.append(
    svgShape('stop', { offset: 0, 'stop-color': LOOK.plate, 'stop-opacity': 0.26 }),
    svgShape('stop', { offset: 0.32, 'stop-color': LOOK.plate, 'stop-opacity': 0 }),
    svgShape('stop', { offset: 0.62, 'stop-color': LOOK.shadow, 'stop-opacity': 0 }),
    svgShape('stop', { offset: 1, 'stop-color': LOOK.shadow, 'stop-opacity': 0.34 }),
  )
  defs.append(gold, comb, round)
  group.append(defs)

  // The Hypercomb band: dark paper, its comb, gold edges with a fine rule
  // inside each, and the mark facing the reader.
  const edge = hive * (18 / 304), rule = hive * (3 / 304), ruleAt = hive * (26 / 304)
  const radius = Math.min(hive, tall) * 0.06
  group.append(
    svgShape('rect', { x: hx, y: y0, width: hive, height: y1 - y0, rx: radius, fill: BAND_TINT.hive.paper, class: 'hc-band-house-hive' }),
    svgShape('rect', { x: hx, y: y0, width: hive, height: y1 - y0, rx: radius, fill: `url(#${id}-comb)` }),
  )
  for (const at of [hx, hx + hive - edge]) group.append(svgShape('rect', { x: at, y: y0, width: edge, height: y1 - y0, fill: `url(#${id}-gold)` }))
  for (const at of [hx + ruleAt, hx + hive - ruleAt - rule]) group.append(svgShape('rect', { x: at, y: y0, width: rule, height: y1 - y0, fill: `url(#${id}-gold)` }))
  // The mark: paper round it, a gold ring, the gold hexagon with its H cut
  // out. Laid along the roll as the label lays it (points toward head and foot).
  const cx = hx + hive / 2, r = Math.min(hive * 0.34, tall * 0.4), k = hive / 304
  const turned = (radius_: number): string => points(hexagonCorners(cx, middle, radius_).map(([px, py]) => [cx + (py - middle), middle + (px - cx)] as const))
  const bar = r * 0.2, long = r * 0.92, across = r * 0.72
  group.append(
    svgShape('polygon', { points: turned(r + 12 * k), fill: BAND_TINT.hive.paper }),
    svgShape('polygon', { points: turned(r + 7 * k), fill: 'none', stroke: `url(#${id}-gold)`, 'stroke-width': 3 * k }),
    svgShape('polygon', { points: turned(r - 2 * k), fill: `url(#${id}-gold)` }),
    // The H, turned with the mark: its two bars along the roll, the cross-bar round it.
    svgShape('rect', { x: cx - long / 2, y: middle - across / 2, width: long, height: bar, fill: BAND_TINT.hive.paper }),
    svgShape('rect', { x: cx - long / 2, y: middle + across / 2 - bar, width: long, height: bar, fill: BAND_TINT.hive.paper }),
    svgShape('rect', { x: cx - bar / 2, y: middle - across / 2, width: bar, height: across, fill: BAND_TINT.hive.paper }),
  )

  // The Revolución band: white between black edges, a yellow line inside
  // each, its name running round it between stars.
  const { black, white, yellow } = BAND_TINT.house
  const s = second / 102
  group.append(svgShape('rect', { x: sx, y: y0, width: second, height: y1 - y0, fill: white, class: 'hc-band-house-second' }))
  for (const [from, wide, ink] of [[0, 13, black], [102 - 13, 13, black], [13, 8, yellow], [102 - 21, 8, yellow]] as const) {
    group.append(svgShape('rect', { x: sx + from * s, y: y0, width: wide * s, height: y1 - y0, fill: ink }))
  }
  const name = svgShape('text', {
    x: 0, y: 0, transform: `translate(${(sx + second / 2).toFixed(3)} ${middle.toFixed(3)}) rotate(90)`,
    'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': LETTERS, 'font-weight': 800,
    'font-size': (40 * s).toFixed(3), textLength: (tall * 0.6).toFixed(3), lengthAdjust: 'spacingAndGlyphs', fill: black,
  })
  name.textContent = HOUSE_NAME
  group.append(name)
  for (const side of [-1, 1]) {
    const at = middle + side * tall * 0.43
    group.append(
      svgShape('polygon', { points: starPoints(sx + second / 2, at, 15 * s, Math.PI), fill: black }),
      svgShape('polygon', { points: starPoints(sx + second / 2, at, 10.5 * s, Math.PI), fill: yellow }),
    )
  }
  // The roll's round over both bands, so they sit round it.
  group.append(svgShape('rect', { x, y: y0, width: hive + gap + second, height: y1 - y0, fill: `url(#${id}-round)` }))
  return { node: group, wide: hive + gap + second }
}

// ── the maker's band, across something on a page ──────────────────────

/** The class every part of a page's band is named under. */
export const BAND_ROOT = 'hc-band'

/** The name on a band's cartouche: a title's face, smaller, to sit on a band. */
export const BAND_NAME: TypeStyle = { ...TYPE.title, size: 1.25, line: 1.25 }

/** A gilt lozenge on the strip, as a picture the strip repeats along itself. */
function lozenges(gilt: Hex): string {
  const shape = `<svg xmlns='${SVG}' viewBox='0 0 24 12'><path d='M12 2.4L15.4 6 12 9.6 8.6 6Z' fill='${gilt}'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(shape)}")`
}

/** The cartouche's ends: elliptical, this wide each (rem), and as tall as
 *  the cartouche, so the straight top and foot between them stretch with a
 *  long name and the ends grow with every line. The words are held
 *  `CARTOUCHE_INSET` in from either end; there the ends' curve still stands
 *  sqrt(1 - ((end - inset) / end)^2) = 0.93 of the half-height, so a corner
 *  of the words' box is inside it while the padding above and below is at
 *  least 0.07 of the half-height: a block of words up to twelve rem tall
 *  (seven lines of the name). No glyph touches the gilt rings, where an
 *  ellipse round the same box (border-radius 50%) put its corners on them. */
const CARTOUCHE_END = 2
const CARTOUCHE_INSET = SPACE.lg + SPACE.xs
/** How much strip shows either side of the crest where the band is wide
 *  enough: room for three of its lozenges (each `LOZENGE` along) and a
 *  breath at its end. Where it is not, the words come first: the crest is
 *  never narrower than `CREST_LEAST` (rem), room for a long word of the
 *  name on its own line, never broken. */
const LOZENGE = 1.25
const STRIP_SHOWN = LOZENGE * 3 + SPACE.sm
const CREST_LEAST = 12

/**
 * The look of every page's maker's band, as CSS: one rule per print (the
 * band's `data-print`), the strip, the crest and the cartouche. A page lays
 * it once into its style.
 *
 * Laid as a button (`makerBandElement({ tag: 'button' })`), it is a thing
 * the hand takes up: under the pointer or the keys the strip and the crest
 * rise a little and their shadow lengthens, pressed they settle onto the
 * page, and a gilt ring stands round the crest while the keys are on it.
 * With less motion asked for the state shows at once, without the move.
 */
export function makerBandStyle(): string {
  const R = BAND_ROOT
  const paper = MATERIAL_TINT.paper
  const prints = BAND_PRINTS.map(print => {
    const inks = bandInks(print)
    return `.${R}[data-print="${print}"]{--hc-band-ground:${inks.ground};--hc-band-gilt:${inks.gilt};--hc-band-lit:${inks.lit};--hc-band-deep:${inks.deep};--hc-band-lozenge:${lozenges(inks.gilt)};}`
  }).join('\n')
  const held = `.${R}:is(button)`
  return [
    `.${R}{position:relative;display:flex;justify-content:center;align-items:center;padding:${len(SPACE.xs)} 0;color:${MATERIAL_TINT.ink.sepia};--hc-band-lift:${lift('rest')};--hc-band-rise:0;}`,
    prints,
    // The strip: the print lit from the window, a gilt rule just inside its edge, lozenges along it.
    `.${R}-strip{position:absolute;inset-inline:0;top:50%;height:max(${len(2)},46%);transform:translateY(-50%);translate:0 var(--hc-band-rise);border-radius:${len(SPACE.xs / 2)};`
      + `background-color:var(--hc-band-ground);background-image:var(--hc-band-lozenge),linear-gradient(170deg,${veil(paper.sheet, 14)} 0%,transparent 45%,${veil(LOOK.shadow, 16)} 100%);`
      + `background-repeat:space no-repeat,no-repeat;background-size:${len(LOZENGE)} ${len(LOZENGE / 2)},auto;background-position:center,center;`
      + `box-shadow:inset 0 0 0 ${len(0.1875)} var(--hc-band-ground),inset 0 0 0 ${len(0.25)} var(--hc-band-gilt),var(--hc-band-lift);}`,
    // The crest swelling out of the strip, in the same print, a gilt ring round it; its ends round the cartouche's.
    `.${R}-crest{position:relative;max-width:max(calc(100% - ${len(STRIP_SHOWN * 2)}),min(100%,${len(CREST_LEAST)}));padding:${len(SPACE.xs)} ${len(SPACE.sm)};border-radius:${len(CARTOUCHE_END + SPACE.sm)} / 50%;translate:0 var(--hc-band-rise);`
      + `background-color:var(--hc-band-ground);background-image:linear-gradient(160deg,${veil(paper.sheet, 14)} 0%,transparent 50%,${veil(LOOK.shadow, 18)} 100%);`
      + `box-shadow:inset 0 0 0 ${len(0.125)} var(--hc-band-ground),inset 0 0 0 ${len(0.1875)} var(--hc-band-gilt),var(--hc-band-lift);}`,
    // The cartouche: the paper itself, lightest where the name sits, two gilt rings at its rim, its words held clear of them.
    `.${R}-cartouche{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${len(SPACE.xs / 2)};min-width:${len(7)};min-height:${len(3)};box-sizing:border-box;`
      + `padding:${len(SPACE.sm)} ${len(CARTOUCHE_INSET)};border-radius:${len(CARTOUCHE_END)} / 50%;text-align:center;overflow-wrap:break-word;text-wrap:balance;`
      + `background:radial-gradient(ellipse at 40% 35%,${paper.sheet} 0%,${paper.sheet} 30%,${paper.fibre} 100%);`
      + `box-shadow:inset 0 0 0 ${len(0.125)} var(--hc-band-gilt),inset 0 0 0 ${len(0.25)} ${paper.fibre},inset 0 0 0 ${len(0.3125)} var(--hc-band-gilt);}`,
    `.${R}-name{margin:0;font:${fontOf(BAND_NAME)};letter-spacing:0.02em;color:${MATERIAL_TINT.ink.sepia};}`,
    `.${R}-line{margin:0;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${MATERIAL_TINT.ink.sepia};}`,
    // Laid as a button: a thing taken up, never a control's box.
    `${held}{appearance:none;width:100%;margin:0;border:0;background:none;font:inherit;color:${MATERIAL_TINT.ink.sepia};cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent;}`,
    `${held}:is(:hover,:focus-visible){--hc-band-lift:${lift('lifted')};--hc-band-rise:${len(-0.125)};}`,
    `${held}:active{--hc-band-lift:${lift('contact')};--hc-band-rise:0;}`,
    `${held}:focus-visible .${R}-crest{outline:${len(0.125)} solid ${role('gilt')};outline-offset:${len(0.1875)};}`,
    `@media (prefers-reduced-motion: no-preference){.${R}-strip,.${R}-crest{transition:translate ${MOTION.state}ms ${easeCss(EASE.arrive)},box-shadow ${MOTION.state}ms ${easeCss(EASE.arrive)};}}`,
  ].join('\n')
}

/** How a page's band is made: its print (by the maker's name: `bandPrint`),
 *  the element it is, and a class of the page's own beside the band's. */
export interface MakerBandPage {
  readonly print: BandPrint
  readonly tag?: 'header' | 'div' | 'span' | 'button'
  readonly className?: string
}

/**
 * The maker's band, as a page element: the strip behind, the crest on it,
 * and in its cartouche whatever the page hands in (its heading, its count),
 * in that order. The strip is decoration; what is said is what the page put
 * in the cartouche. A print the band does not come in is cream.
 */
export function makerBandElement(page: MakerBandPage, ...content: Node[]): HTMLElement {
  const R = BAND_ROOT
  const band = document.createElement(page.tag ?? 'div')
  band.className = page.className ? `${R} ${page.className}` : R
  band.dataset['print'] = isBandPrint(page.print) ? page.print : 'cream'
  if (band instanceof HTMLButtonElement) band.type = 'button'
  // Inside a button only phrasing content stands; elsewhere a heading may.
  const inner = page.tag === 'button' || page.tag === 'span' ? 'span' : 'div'
  const strip = document.createElement('span')
  strip.className = `${R}-strip`
  strip.setAttribute('aria-hidden', 'true')
  const crest = document.createElement(inner)
  crest.className = `${R}-crest`
  const cartouche = document.createElement(inner)
  cartouche.className = `${R}-cartouche`
  cartouche.append(...content)
  crest.append(cartouche)
  band.append(strip, crest)
  return band
}
