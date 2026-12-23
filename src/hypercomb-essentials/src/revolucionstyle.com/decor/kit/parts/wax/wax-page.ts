// revolucionstyle.com/decor/kit/parts/wax/wax-page.ts
//
// THE WAX MARK ON A PAGE (W3-R05). The page form of the one wax mark
// (wax.ts): for the flat sheet's wax check, a posted door's dot, the drawer's
// chosen tick, wherever a page shows that something was sealed. Two ways in:
//
//   makeWaxArt   a drawing of the mark, flat, as wax-paint.ts paints it: the
//                wax lit toward the key, its rim and beads raised, its emblem
//                picked out in the plate; with `spread`, the puddle it ran to
//                round the die's face. Decoration: the page says in words
//                what it means.
//   waxSpot      the declarations that make an element a small drop of wax
//                pressed on something (a chosen card's tick, a posted dot):
//                the look's wax drop (look/surfaces.ts `waxDrop`) in its
//                pressed outline, its ring and its contact shadow. The
//                element's own content (a tick, nothing) is printed on it
//                in the plate.
//
// Every colour is a role of the look through the scene's variable, with the
// daylight value behind it (look/surfaces.ts `role`), so an evening setting
// lights its wax in its own light. No colour is written here.

import { blend, veil } from '../colour-mix.js'
import { TYPE_FAMILY } from '../../../look/journal-look.js'
import { WAX_OUTLINE, len, lift, role, waxDrop, type WaxDrop } from '../../../look/surfaces.js'
import { waxSpreadEdge } from './wax-paint.js'
import {
  WAX_DIE, WAX_FACE, WAX_HEXAGON, WAX_HEXAGON_PATHS, WAX_TICK, waxEmblemOf, waxLetterSize, waxLetters, waxOf,
  type WaxDevice, type WaxMark,
} from './wax.js'

/** The class every drawing of the mark wears. */
export const WAX_CLASS = 'hc-journal-wax'

const SVG = 'http://www.w3.org/2000/svg'

export interface WaxArtOptions {
  /** Draw the puddle it ran to round the die's face. Default false: the
   *  face alone, a round drop. */
  readonly spread?: boolean
  /** How its puddle ran (`waxSeed`). Default 0. */
  readonly seed?: number
  /** A class of the page's own, beside `WAX_CLASS`. */
  readonly className?: string
  /** The document to make it in. Default: the page's. */
  readonly doc?: Document
}

/** The colours of the drawing: the look's roles, mixed. */
const INK = Object.freeze({
  crown: (): string => blend(role('nameRed'), role('lightKey'), 80),
  body: (): string => role('nameRed'),
  edge: (): string => blend(role('nameRed'), role('shadow'), 68),
  shade: (): string => veil(blend(role('nameRed'), role('shadow'), 45), 75),
  light: (): string => veil(blend(role('nameRed'), role('lightKey'), 55), 70),
  ring: (): string => blend(role('nameRed'), role('lightKey'), 70),
  emblem: (): string => role('plate'),
  rimLine: (): string => veil(blend(role('nameRed'), role('shadow'), 50), 50),
  shine: (): string => veil(role('lightKey'), 50),
  clear: (): string => veil(role('lightKey'), 0),
})

let drawn = 0

/** One drawing element, its attributes set, its colours in its style. */
function shape(doc: Document, tag: string, attributes: Readonly<Record<string, string | number>>, style = ''): SVGElement {
  const made = doc.createElementNS(SVG, tag) as SVGElement
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, String(value))
  if (style) made.setAttribute('style', style)
  return made
}

/** The die's marks in one ink, on its square of 100. */
function marks(doc: Document, mark: WaxMark, ink: string, only?: 'ring' | 'emblem'): SVGGElement {
  const group = shape(doc, 'g', {}, `fill:${ink};stroke:${ink};stroke-linecap:round;stroke-linejoin:round`) as SVGGElement
  if (only !== 'emblem' && waxOf(mark).beads) {
    group.append(shape(doc, 'circle', { cx: 50, cy: 50, r: WAX_DIE.rim, 'stroke-width': WAX_DIE.rimLine }, 'fill:none'))
    for (let i = 0; i < WAX_DIE.count; i++) {
      const a = (i / WAX_DIE.count) * Math.PI * 2
      group.append(shape(doc, 'circle', {
        cx: round(50 + Math.cos(a) * WAX_DIE.beads), cy: round(50 + Math.sin(a) * WAX_DIE.beads), r: WAX_DIE.bead,
      }, 'stroke:none'))
    }
  }
  if (only !== 'ring') group.append(...emblem(doc, mark))
  return group
}

const round = (n: number): number => Math.round(n * 100) / 100

/** The device's parts as drawing elements. */
const device = (doc: Document, parts: WaxDevice): SVGElement[] => parts.map(part => 'dot' in part
  ? shape(doc, 'circle', { cx: part.dot[0], cy: part.dot[1], r: part.dot[2] }, 'stroke:none')
  : part.line
    ? shape(doc, 'path', { d: part.path, 'stroke-width': part.line }, 'fill:none')
    : shape(doc, 'path', { d: part.path, 'fill-rule': 'evenodd' }, 'stroke:none'))

/** What the die carries, as drawing elements (wax.ts `waxEmblemOf`). */
function emblem(doc: Document, mark: WaxMark): SVGElement[] {
  switch (waxEmblemOf(mark)) {
    case 'none': return []
    case 'device': return device(doc, waxOf(mark).device!)
    case 'tick': return device(doc, WAX_TICK)
    case 'hexagon': return [
      shape(doc, 'path', { d: WAX_HEXAGON_PATHS.ring, 'fill-rule': 'evenodd', 'data-hexagon': WAX_HEXAGON.outer }, 'stroke:none'),
      shape(doc, 'path', { d: WAX_HEXAGON_PATHS.middle }, 'stroke:none'),
    ]
    case 'initials': {
      const letters = waxLetters(waxOf(mark).initials)
      const size = waxLetterSize(letters)
      const text = shape(doc, 'text', {
        x: 50, y: round(50 + size * 0.04), 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': size, 'font-weight': 600,
      }, `stroke:none;font-family:${TYPE_FAMILY.serif}`)
      text.textContent = letters
      return [text]
    }
  }
}

/**
 * A drawing of a wax mark, 100 across in its own units, sized by the page
 * (its width and height are the page's to set). Decoration: hidden from
 * assistive tools, never focused; the page says what it means in words.
 */
export function makeWaxArt(mark: WaxMark = {}, options: WaxArtOptions = {}): SVGSVGElement {
  const doc = options.doc ?? document
  const id = `${WAX_CLASS}-${++drawn}`
  const svg = shape(doc, 'svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false' }) as SVGSVGElement
  svg.setAttribute('class', options.className ? `${WAX_CLASS} ${options.className}` : WAX_CLASS)
  svg.dataset['emblem'] = waxEmblemOf(mark)
  svg.dataset['pressed'] = waxOf(mark).pressed

  // Lit from the upper left, as the key falls.
  const defs = shape(doc, 'defs', {})
  const lit = shape(doc, 'radialGradient', { id: `${id}-lit`, cx: 0.36, cy: 0.3, r: 0.72 })
  lit.append(
    shape(doc, 'stop', { offset: 0 }, `stop-color:${INK.crown()}`),
    shape(doc, 'stop', { offset: 0.55 }, `stop-color:${INK.body()}`),
    shape(doc, 'stop', { offset: 1 }, `stop-color:${INK.edge()}`),
  )
  defs.append(lit)
  svg.append(defs)

  const r = 48
  const f = options.spread ? r * WAX_FACE : r
  if (options.spread) {
    const edge = waxSpreadEdge(50, 50, r, options.seed ?? 0)
    svg.append(shape(doc, 'path', { d: `M${edge.map(([x, y]) => `${round(x)} ${round(y)}`).join(' L')} Z`, class: `${WAX_CLASS}-spread` }, `fill:url(#${id}-lit)`))
    const rim = round(f + (r - f) * 0.3)
    const width = round((r - f) * 0.3)
    svg.append(
      shape(doc, 'circle', { cx: 51, cy: 51, r: rim, 'stroke-width': width }, `fill:none;stroke:${INK.shade()}`),
      shape(doc, 'circle', { cx: 49, cy: 49, r: rim, 'stroke-width': width }, `fill:none;stroke:${INK.light()}`),
      shape(doc, 'circle', { cx: 50, cy: 50, r: rim, 'stroke-width': round((r - f) * 0.22) }, `fill:none;stroke:${INK.body()}`),
    )
  }
  svg.append(shape(doc, 'circle', { cx: 50, cy: 50, r: round(f), class: `${WAX_CLASS}-face` }, `fill:url(#${id}-lit)`))

  // The die's marks, on its square of 100 laid over the face.
  const k = (f * 2) / 100
  const at = (shift: number): string => `translate(${round(50 - f + shift)} ${round(50 - f + shift)}) scale(${round(k * 1000) / 1000})`
  const layer = (shift: number, group: SVGGElement): SVGGElement => { group.setAttribute('transform', at(shift)); return group }
  svg.append(
    layer(0.9, marks(doc, mark, INK.shade())),
    layer(-0.9, marks(doc, mark, INK.light())),
    layer(0, marks(doc, mark, INK.ring(), 'ring')),
    layer(0, marks(doc, mark, INK.emblem(), 'emblem')),
  )

  // Still soft, the window shines on its crown.
  if (waxOf(mark).pressed === 'fresh') {
    const shine = shape(doc, 'radialGradient', { id: `${id}-shine` })
    shine.append(shape(doc, 'stop', { offset: 0 }, `stop-color:${INK.shine()}`), shape(doc, 'stop', { offset: 1 }, `stop-color:${INK.clear()}`))
    defs.append(shine)
    svg.append(shape(doc, 'circle', { cx: round(50 - f * 0.42), cy: round(50 - f * 0.5), r: round(f * 0.36) }, `fill:url(#${id}-shine)`))
  }
  // The wax's own dark edge where it meets the rim.
  svg.append(shape(doc, 'circle', { cx: 50, cy: 50, r: round(f - 1.2), 'stroke-width': 2 }, `fill:none;stroke:${INK.rimLine()}`))
  return svg
}

/**
 * The declarations that make an element a small drop of wax pressed on
 * something, `size` rem across: the look's wax drop (`kind`) in the pressed
 * outline, ringed where it spread a little, with its contact shadow; its own
 * content in the plate. The page places it; this is what it is made of.
 */
export function waxSpot(size: number, kind: WaxDrop = 'seal'): string {
  return [
    `width:${len(size)}`,
    `height:${len(size)}`,
    `border-radius:${WAX_OUTLINE}`,
    `background-image:${waxDrop(kind)}`,
    `box-shadow:0 0 0 ${len(size / 13)} ${veil(role('nameRed'), 35)},${lift('contact')}`,
    `color:${role('plate')}`,
  ].join(';')
}
