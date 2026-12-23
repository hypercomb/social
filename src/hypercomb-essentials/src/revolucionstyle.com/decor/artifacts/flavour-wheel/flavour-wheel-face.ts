// revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel-face.ts
//
// THE WHEEL, LIFTED: the face the flavour wheel shows when it is picked up
// (wheel/flavor-wheel.drone.ts brings this module the first time the wheel
// opens). It is the EXISTING wheel's face, not a second wheel: every
// flavour, every family and their order are the wheel's own list, and every
// choice is read from and written to the wheel's own service
// (FlavorWheelService: `isSelected`, `toggle`, `count`). Nothing here keeps a
// selection.
//
// WHAT IT IS (jwize, 2026-12-08/09: light, business-like, rich interaction,
// never work UX). A paper volvelle lifted out of the room: card stock with
// its fibre and its worn edge, printed in each family's hue, turning on a
// domed brass rivet, with an inked index at three o'clock in the paper's
// margin, clear of every word printed on the disc. No dark veil over
// the room, only a warm soft shadow under the card (never above 0.12, and
// falling right and down like every shadow in the room). Beside it, pinned
// under its rim by the index, a brass-edged index card names what stands at
// the notch, and the family's flavours are paper tasting tags fanned out from
// the notch round the rim (stacked and fanned under the disc on a phone):
// each a die-cut label with its eyelet, laid by hand, lifting and tipping
// toward the pointer. A chosen tag is stamped with the foil the disc's
// chosen slices wear and stands up off the desk; the tag at the notch wears
// the index's own pointer. Nothing reads as a list of rows.
//
// It is the wheel of the old site (scripts/intel-build-revolucion-site.ts,
// read, never run), kept to the owner's invariant, each one a NAMED check in
// the click test (scripts/journal-harness/flavour-wheel.click.mjs):
//
//   1. notch     an index at three o'clock, and its selector station
//                beside it: the family and the flavour standing at it
//   2. one list  one list, the family at the notch's, and only its flavours
//   3. toggle    the wheel and the list choose through one toggle
//                (`#choose`, which is the service's `toggle`)
//   4. capture   no pointer capture on a press: the disc takes the pointer
//                only once a drag has gone past the drag reach (6 px)
//   5. states    chosen, at the notch and under the pointer are three
//                different looks, each on its own channel (chosen: the deep
//                tone and the foil cap, the ONE thing on the wheel in foil,
//                cased in ink so it reads on every family; at the notch: the
//                biggest lift, an ink outline and the larger, bolder name;
//                under the pointer: the tone, 9 apart from the one it
//                replaces), so any two can be worn at once; the count is the
//                service's count
//   6. spin      each tick of a scroll wheel turns one flavour, and the
//                notch, the station and the list follow on that tick
//
// HOW IT IS USED: turn the disc (drag, scroll, the arrow keys), press a
// flavour on the disc or its tag, press a family to spin it to the notch,
// press the brass rivet (engraved with the word that sets it down) when
// done. Every gesture has a key (the disc is a slider; the tags are
// checkboxes), every move has a reduced-motion road (a cross-fade, and a turn
// that arrives at once), and every word is written no smaller than the
// look's smallest text: a flavour's name the disc has no room for at its size
// is left off the disc and read on the station and the tags, where every name
// always is. Every family's name is always on the disc: on a small disc the
// flavours' ring gives the band its depth (`NARROW_RADII`) and a long name
// runs in two lines.
//
// EVERY COLOUR IS THE LOOK'S (look/journal-look.ts): the paper is the hues'
// paper with the paper's fibre and edge tints, each family its printed hue,
// the rivet and the station's clip the brass tints (shaded, a dome and an
// edge, never laid flat), the foil the brass's bright tint laid flat and
// cased in the loud ink (the one flat gold on the wheel: the chosen caps,
// and the chosen tags' foil edge), the index, the outlines and the casings
// the loud ink, the shadows the look's shadow. The face
// is always paper: the hues are printed colours and never sit on a dark plate.

import {
  EASE, ELEVATION, LOOK, MATERIAL_TINT, MOTION, RADIUS, SMALLEST_TEXT_REM, SPACE, TOUCH_MIN_REM, TYPE_FAMILY,
  easeAt, easeCss, flavourHue, flavourInk, focusRingCased, fontOf, huePaper, lookVar, lookVars, rem, shadow, soften,
  type ElevationName, type Look,
} from '../../look/journal-look.js'
import {
  FAMILIES, INDEX_OUT, LIFT, MIDDLE, NARROW_RADII, NOTCH_AT, RADII, SLICES, STEP, VIEW, CAP_IN, NAME_IN,
  around, arc, familyTurn, facePoint, angleOf, liftedHitAt, nameSize, nearestTurn, notchAt, notchNameSize, polar,
  rimLayout, stepNotch, turnFor, wedge,
  type LiftedSlice, type PageBox, type RimLayout, type WheelHit, type WheelRadii,
} from './flavour-wheel-geometry.js'
import { FOIL, sliceTones, type SliceTones } from './flavour-wheel-tones.js'
import { TAG_CSS, dressTag, leanTag, setTagAt, setTagChosen, setTagNear, stillTag } from '../../kit/parts/tag/tag-page.js'
import { WHEEL_KEYS, wheelWord, type WheelAsk } from './flavour-wheel-words.js'

export { LIFT } from './flavour-wheel-geometry.js'

/** A box on the page, as `getBoundingClientRect()` answers one. */
export type WheelFaceBox = PageBox

/** The wheel's service, as far as its face asks of it. */
export interface WheelFaceService extends EventTarget {
  readonly count: number
  isSelected(flavour: string): boolean
  toggle(flavour: string): void
  labelOf(stored: unknown): string
  familyLabelOf(family: string): string
}

export interface WheelFaceOptions {
  readonly service: WheelFaceService
  /** Pressing the rivet, or anything that asks the wheel to be set down. */
  readonly onSetDown: () => void
  /** The look; left out, the daylight look. Its paper is always a paper. */
  readonly look?: Look
  /** Less motion asked for: every move is a cross-fade or arrives at once. */
  readonly calm?: boolean
  /** Who is asked for a word; left out, the journal's words. */
  readonly ask?: WheelAsk
  /** The turn it opens at; left out, the first chosen flavour's family, or
   *  the first family. */
  readonly turn?: number
  /** It is shown at once, and fitted then (the wheel's bee): it is drawn
   *  once, at its first `fit`, in the rings for the size it is shown at (never
   *  first at the printed size and again at a phone's), and its paper's fibre
   *  is laid a frame after the disc is first painted, so the disc comes up
   *  first (W3-R16: the make budget on a phone). */
  readonly shownAtOnce?: boolean
}

/** How far a press may wander before it is a drag (the old wheel's 6 px). */
export const DRAG_REACH = 6
/** How much scrolling turns the disc one flavour, in pixels; a tick of a
 *  mouse wheel is about 100, so every tick turns one, and never more. */
export const SCROLL_STEP = 90
/** The strongest any of the face's shadows is (MS1: a warm shadow of at most 0.12). */
export const FACE_SHADOW = 0.12
/** The pixels the smallest text is, at the shell's 16 px rem. */
const SMALLEST_PX = SMALLEST_TEXT_REM * 16
/** The narrow layout (the disc above, its station and tags under it): the
 *  shell's own breakpoint. */
const NARROW_MEDIA = '(max-width:47.99rem)'

// ── the face ─────────────────────────────────────────────────────────

const SVG = 'http://www.w3.org/2000/svg'
let faces = 0

const r2 = (value: number): string => String(Math.round(value * 100) / 100)

/** One of the look's elevations, its geometry kept (every shadow falls right
 *  and down, from the key light), its strength held to the face's cap. */
function capped(level: ElevationName, look: Look): string {
  return ELEVATION[level]
    .map(layer => `${rem(layer.x)} ${rem(layer.y)} ${rem(layer.blur)} ${rem(layer.spread)} ${shadow(Math.min(layer.alpha, FACE_SHADOW), look)}`)
    .join(',')
}

/** The same elevation as a shadow that follows a cut shape (a die-cut tag):
 *  a drop shadow has no spread, so a narrowing spread shortens its blur. */
function cappedDrop(level: ElevationName, look: Look): string {
  return ELEVATION[level]
    .map(layer => `drop-shadow(${rem(layer.x)} ${rem(layer.y)} ${rem(Math.max(0.0625, layer.blur + Math.min(0, layer.spread)))} ${shadow(Math.min(layer.alpha, FACE_SHADOW), look)})`)
    .join(' ')
}

/** The paper's fibre, as a small tile the page draws once and repeats: noise
 *  in the paper's fibre tint, its strength in the alpha. */
function fibreTile(): string {
  const tint = MATERIAL_TINT.paper.fibre
  const channel = (at: number): string => r2(parseInt(tint.slice(at, at + 2), 16) / 255)
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'>`
    + `<filter id='n' x='0' y='0' width='100%' height='100%'>`
    + `<feTurbulence type='fractalNoise' baseFrequency='0.8 0.5' numOctaves='2' seed='11' stitchTiles='stitch'/>`
    + `<feColorMatrix values='0 0 0 0 ${channel(1)} 0 0 0 0 ${channel(3)} 0 0 0 0 ${channel(5)} -2.4 0 0 0 1.4'/>`
    + `</filter><rect width='160' height='160' filter='url(%23n)'/></svg>`
  return `data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/'/g, '%27').replace(/ /g, '%20')}`
}

/** The custom properties a face draws with: the look's roles, the hues'
 *  paper, the paper's and the brass's tints, the foil, the fibre (as
 *  `fibre` says: its tile, or none until it is laid). */
function faceVars(look: Look, fibre: string): string {
  const brass = MATERIAL_TINT.brass
  return [
    lookVars(look),
    `--fw-paper:${huePaper(look)}`,
    `--fw-edge:${MATERIAL_TINT.paper.edge}`,
    `--fw-foil:${FOIL}`,
    `--fw-brass-bright:${brass.bright}`,
    `--fw-brass-base:${brass.base}`,
    `--fw-brass-shade:${brass.shade}`,
    `--fw-brass-shine:${soften(brass.bright, 0.45, look)}`,
    `--fw-fibre:${fibre}`,
  ].join(';')
}

/** The CSS a face is drawn with. Its colours are the look's roles, read
 *  through the custom properties the face sets on itself (`faceVars`). */
function faceCss(look: Look): string {
  const settle = `${MOTION.settle}ms ${easeCss(EASE.arrive)}`
  const state = `${MOTION.state}ms ${easeCss(EASE.arrive)}`
  const lifted = capped('lifted', look)
  const resting = capped('rest', look)
  const brassFace = `linear-gradient(to bottom,var(--fw-brass-bright),var(--fw-brass-base) 55%,var(--fw-brass-shade))`
  const engraved = `0 ${rem(0.0625)} 0 var(--fw-brass-shine)`
  return `${TAG_CSS}
.fw-face{position:relative;display:flex;align-items:stretch;justify-content:center;margin:auto;max-width:100%;color:${lookVar('inkPlain')};font:${fontOf('body')};transform-origin:50% 50%}
.fw-disc{position:relative;z-index:1;flex:0 0 auto;align-self:center;width:min(42rem,calc(100vw - 30rem),calc(100vh - 2rem));aspect-ratio:1;border-radius:50%;box-shadow:${lifted};background:var(--fw-paper);touch-action:none}
.fw-svg{display:block;width:100%;height:100%;border-radius:50%;cursor:grab;outline:none}
.fw-svg:focus-visible{${focusRingCased(look, lifted)}}
.fw-svg.is-turning{cursor:grabbing}
.fw-rivet-button{position:absolute;left:50%;top:50%;width:${r2((RADII.hub * 2 * 100) / VIEW)}%;height:${r2((RADII.hub * 2 * 100) / VIEW)}%;min-width:${rem(TOUCH_MIN_REM)};min-height:${rem(TOUCH_MIN_REM)};transform:translate(-50%,-50%);border:0;border-radius:50%;padding:0;margin:0;background:transparent;color:${lookVar('inkLoud')};cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${rem(0.0625)};transition:transform ${state}}
.fw-rivet-button:hover{transform:translate(-50%,-50%) scale(1.05)}
.fw-rivet-button:active{transform:translate(-50%,-50%) scale(0.96)}
.fw-rivet-button:focus-visible{${focusRingCased(look)}}
.fw-hub{font:${fontOf('number')};font-size:${rem(1.25)};font-weight:600;line-height:1;text-shadow:${engraved}}
.fw-hub-cue{font:${fontOf('label')};letter-spacing:0.02em;line-height:1;white-space:nowrap;text-shadow:${engraved}}
.fw-scope{position:relative;z-index:0;flex:0 0 auto;width:28rem;margin-left:${rem(-1.25)}}
.fw-station{position:absolute;left:0;top:50%;transform:translateY(-50%) rotate(-0.6deg);box-sizing:border-box;width:14.5rem;display:flex;flex-direction:column;gap:${rem(SPACE.xs)};padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.md)} ${rem(2)};background-color:var(--fw-paper);background-image:${brassFace},var(--fw-fibre);background-size:100% ${rem(0.25)},${rem(10)} ${rem(10)};background-repeat:no-repeat,repeat;border:${rem(SPACE.hair)} solid ${lookVar('hairline')};border-radius:${RADIUS.card};box-shadow:${resting}}
.fw-family{display:flex;align-items:center;gap:${rem(SPACE.sm)};font:${fontOf('control')};font-weight:600}
.fw-flavour{font:${fontOf('title')};color:${lookVar('inkLoud')};overflow-wrap:anywhere;hyphens:auto}
.fw-total{margin:${rem(SPACE.xs)} 0 0;font:${fontOf('number')};color:${lookVar('inkPlain')}}
.fw-how{margin:${rem(SPACE.xs)} 0 0;font:${fontOf('caption')};color:${lookVar('inkQuiet')}}
.fw-dot{display:inline-block;flex:0 0 auto;width:${rem(0.75)};height:${rem(0.75)};border-radius:50%;background:var(--hue)}
.fw-list{list-style:none;margin:0;padding:0;position:absolute;inset:0;pointer-events:none}
.fw-list li{position:absolute;left:0;top:0;pointer-events:auto;transform-origin:0 50%;filter:${cappedDrop('contact', look)};transition:transform ${settle},filter ${state}}
.fw-list li.is-chosen,.fw-list li.is-hover,.fw-list li:hover{filter:${cappedDrop('lifted', look)}}
.fw-list li.is-notch::before{content:'';position:absolute;left:${rem(-1)};top:50%;width:${rem(0.875)};height:${rem(1.125)};margin-top:${rem(-0.5625)};background:${lookVar('inkLoud')};clip-path:polygon(0 0,100% 50%,0 100%)}
.fw-list li:focus-within{${focusRingCased(look)}}
.fw-tag{--hc-tag-paper:var(--fw-paper);--hc-tag-stock:none;--hc-tag-fibre:var(--fw-fibre);--hc-tag-fibre-size:${rem(10)} ${rem(10)};--hc-tag-ink:var(--ink-on-paper);--hc-tag-ring:var(--fw-edge);--hc-tag-foil:var(--fw-foil);--hc-tag-shadow:none;flex-direction:row;align-items:center;gap:${rem(SPACE.sm)};min-width:${rem(9)};max-width:${rem(12.5)};user-select:none}
.fw-check{position:absolute;opacity:0;width:1px;height:1px;margin:0;pointer-events:none}
.fw-tag-name{flex:1 1 auto;overflow-wrap:anywhere;hyphens:auto}
.fw-flight{position:fixed;left:0;top:0;width:${rem(0.75)};height:${rem(0.75)};border-radius:50%;background:var(--hue);pointer-events:none;box-shadow:${capped('contact', look)}}
.fw-face.is-calm *,.fw-face.is-calm{transition-duration:0ms!important}
.fw-face.is-calm .fw-tag{--hc-tag-lean-x:0deg;--hc-tag-lean-y:0deg}
@media ${NARROW_MEDIA}{
.fw-face{flex-direction:column;align-items:center}
.fw-disc{width:min(calc(100vw - 1rem),26rem,calc(100vh - 20rem));min-width:min(calc(100vw - 1rem),16rem)}
.fw-scope{width:min(calc(100vw - 1rem),22rem);margin:${rem(-1.5)} 0 0;display:flex;flex-direction:column;align-items:center}
.fw-station{position:relative;left:auto;top:auto;transform:rotate(-0.6deg);width:100%;padding-top:${rem(2)}}
.fw-list{position:relative;inset:auto;display:flex;flex-direction:column;align-items:center;margin-top:${rem(SPACE.md)};pointer-events:auto}
.fw-list li{position:relative;margin-top:${rem(-0.25)};transform:translateX(var(--fan-x,0)) rotate(var(--fan-turn,0deg))}
.fw-tag{min-height:${rem(3)};min-width:${rem(13)};max-width:${rem(17)}}
.fw-list li.is-notch .fw-tag{margin-inline-start:${rem(0.5)}}
}`
}

/** The SVG's own rules: inside the SVG, so a still of it is drawn as shown. */
function discCss(id: string): string {
  const state = `${MOTION.state}ms ${easeCss(EASE.arrive)}`
  const settle = `${MOTION.settle}ms ${easeCss(EASE.arrive)}`
  return `
.fw-paper{fill:var(--fw-paper);stroke:var(--fw-edge);stroke-width:6}
.fw-band{fill:var(--band);stroke:var(--fw-paper);stroke-width:2}
.fw-rim-name{fill:var(--ink);font-family:${TYPE_FAMILY.sans};font-weight:600;dominant-baseline:central;text-anchor:middle;letter-spacing:0.03em;pointer-events:none}
.fw-family-wedge{fill:var(--deep);stroke:var(--fw-paper);stroke-width:2;cursor:pointer}
.fw-slice{transition:transform ${settle}}
.fw-wedge{fill:var(--pale);stroke:var(--fw-paper);stroke-width:1.5;transition:fill ${state},stroke ${state},stroke-width ${state}}
.fw-slice.is-hover .fw-wedge{fill:var(--hover)}
.fw-slice.is-chosen .fw-wedge{fill:var(--deep)}
.fw-slice.is-chosen.is-hover .fw-wedge{fill:var(--deep-hover)}
.fw-slice.is-notch .fw-wedge{stroke:${lookVar('inkLoud')};stroke-width:3}
.fw-cap{fill:none;stroke:none;opacity:0}
.fw-slice.is-chosen .fw-cap{fill:var(--fw-foil);stroke:${lookVar('inkLoud')};stroke-width:2.5;paint-order:stroke;stroke-linejoin:round;opacity:1;transition:opacity ${state}}
.fw-name{fill:var(--ink);font-family:${TYPE_FAMILY.sans};font-weight:500;dominant-baseline:central;pointer-events:none;transition:fill ${state}}
.fw-slice.is-chosen .fw-name{fill:var(--fw-paper)}
.fw-slice.is-notch .fw-name{font-weight:600}
.fw-name.is-unwritten,.fw-rim-name.is-unwritten{display:none}
.fw-fibre{pointer-events:none;mix-blend-mode:multiply;opacity:0.55}
.fw-notch-pointer{fill:${lookVar('inkLoud')};stroke:var(--fw-paper);stroke-width:2;stroke-linejoin:round;paint-order:stroke}
.fw-rivet{fill:url(#${id}-rivet)}
.fw-rivet-rim{fill:none;stroke:var(--fw-brass-shade);stroke-width:4}
.fw-rivet-shine{fill:var(--fw-brass-shine);opacity:0.7;pointer-events:none}
.${id}-hi{stop-color:var(--fw-brass-shine)}
.${id}-bright{stop-color:var(--fw-brass-bright)}
.${id}-base{stop-color:var(--fw-brass-base)}
.${id}-shade{stop-color:var(--fw-brass-shade)}
.is-calm .fw-slice,.is-calm .fw-wedge,.is-calm .fw-cap,.is-calm .fw-name{transition:none}`
}

const el = <K extends keyof HTMLElementTagNameMap>(document: Document, tag: K, className?: string): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag)
  if (className) made.className = className
  return made
}
const svgEl = (document: Document, tag: string, attributes: Record<string, string> = {}): SVGElement => {
  const made = document.createElementNS(SVG, tag) as SVGElement
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value)
  return made
}
const tonesOn = (target: HTMLElement | SVGElement, tones: SliceTones, hue: string): void => {
  target.style.setProperty('--pale', tones.pale)
  target.style.setProperty('--hover', tones.hover)
  target.style.setProperty('--deep', tones.deep)
  target.style.setProperty('--deep-hover', tones.deepHover)
  target.style.setProperty('--ink', tones.ink)
  target.style.setProperty('--band', tones.band)
  target.style.setProperty('--hue', hue)
}

interface SliceParts {
  readonly group: SVGGElement
  readonly name: SVGTextElement
  /** Its name's size, and the larger size it is written at the notch. */
  readonly size: number
  readonly notchSize: number
}

interface RimParts {
  readonly texts: readonly SVGTextElement[]
  readonly paths: readonly SVGTextPathElement[]
  /** Per line: the id of its clockwise path, and of the one running back. */
  readonly ids: readonly (readonly [string, string])[]
  readonly layout: RimLayout
}

/** A press on the disc, from down to up. */
interface Press {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly angle: number
  readonly turn: number
  moved: boolean
  captured: boolean
}

/** One lifted wheel. Made once and shown again and again. */
export class FlavourWheelFace {
  /** The lifted sheet: the disc, its station and its tags. */
  readonly element: HTMLDivElement
  readonly #document: Document
  readonly #service: WheelFaceService
  readonly #onSetDown: () => void
  readonly #ask: WheelAsk
  readonly #look: Look
  readonly #calm: boolean
  readonly #id: string
  readonly #svg: SVGSVGElement
  readonly #disc: HTMLDivElement
  readonly #rot: SVGGElement
  readonly #rimDefs: SVGDefsElement
  readonly #pointer: SVGElement
  #slicesLayer: SVGGElement
  #slices: SliceParts[] = []
  #rims: RimParts[] = []
  readonly #hub: HTMLButtonElement
  readonly #count: HTMLSpanElement
  readonly #cue: HTMLSpanElement
  readonly #scope: HTMLElement
  readonly #station: HTMLDivElement
  readonly #stationDot: HTMLSpanElement
  readonly #stationFamilyName: HTMLSpanElement
  readonly #stationFlavour: HTMLSpanElement
  readonly #list: HTMLUListElement
  readonly #total: HTMLParagraphElement
  readonly #how: HTMLParagraphElement
  readonly #tones: SliceTones[]
  /** The rings it is drawn with now: the printed ones, or a small disc's. */
  #radii: WheelRadii = RADII
  /** Pixels per face unit, as last laid out (a guess before the first). */
  #scale = 0.8
  /** The turn shown now, and the one it is on its way to. */
  #turn = 0
  #target = 0
  #frame = 0
  #from = 0
  #since = 0
  #notch = -1
  #listFamily = -1
  #hover = -1
  #press: Press | null = null
  #scrolled = 0
  #written = 0
  #lifting: Animation | null = null
  #gone = false
  /** Made and not yet shown: what the first `reopen` would draw is already drawn. */
  #fresh = true
  /** Made to be drawn at its first `fit` (`shownAtOnce`), and not drawn yet. */
  #undrawn = false
  /** The fibre's tile, until it is laid (`shownAtOnce`: a frame after the first paint). */
  #fibre: (() => void) | null = null
  readonly #changed = (): void => { this.refresh() }

  constructor(document: Document, options: WheelFaceOptions) {
    this.#document = document
    this.#service = options.service
    this.#onSetDown = options.onSetDown
    this.#ask = options.ask ?? ((key, params) => wheelWord(key, params))
    this.#look = options.look ?? LOOK
    this.#calm = !!options.calm
    this.#tones = FAMILIES.map(family => sliceTones(family.id, this.#look))
    const look = this.#look
    const id = `fw${++faces}`
    this.#id = id

    // ── the sheet ──
    this.element = el(document, 'div', 'fw-face')
    const shownAtOnce = !!options.shownAtOnce
    // The fibre's tile is made once (it is a small SVG of noise), and laid
    // over the paper at once, or a frame after the first paint.
    const fibre = fibreTile()
    const vars = faceVars(look, shownAtOnce ? 'none' : `url("${fibre}")`)
    this.element.setAttribute('style', vars)
    if (this.#calm) this.element.classList.add('is-calm')
    const style = el(document, 'style')
    style.textContent = faceCss(look)
    this.element.append(style)

    // ── the disc ──
    this.#disc = el(document, 'div', 'fw-disc')
    this.#svg = svgEl(document, 'svg', {
      class: 'fw-svg', viewBox: `0 0 ${VIEW} ${VIEW}`, role: 'slider', tabindex: '0',
      'aria-valuemin': '1', 'aria-valuemax': String(SLICES.length),
    }) as SVGSVGElement
    this.#svg.setAttribute('style', vars)
    if (this.#calm) this.#svg.classList.add('is-calm')
    const svgStyle = svgEl(document, 'style')
    svgStyle.textContent = discCss(id)
    const defs = svgEl(document, 'defs')
    // The rivet's dome, lit from the upper left like everything in the room.
    const rivet = svgEl(document, 'radialGradient', { id: `${id}-rivet`, cx: '50%', cy: '50%', r: '50%', fx: '36%', fy: '32%' })
    rivet.append(
      svgEl(document, 'stop', { offset: '0', class: `${id}-hi` }),
      svgEl(document, 'stop', { offset: '0.35', class: `${id}-bright` }),
      svgEl(document, 'stop', { offset: '0.78', class: `${id}-base` }),
      svgEl(document, 'stop', { offset: '1', class: `${id}-shade` }),
    )
    defs.append(rivet)
    this.#rimDefs = svgEl(document, 'defs') as SVGDefsElement
    this.#svg.append(svgStyle, defs, this.#rimDefs)
    // The card, out to its worn edge.
    const card = svgEl(document, 'clipPath', { id: `${id}-card` })
    card.append(svgEl(document, 'circle', { cx: String(MIDDLE), cy: String(MIDDLE), r: String(MIDDLE) }))
    defs.append(card)
    this.#svg.append(svgEl(document, 'circle', { class: 'fw-paper', cx: String(MIDDLE), cy: String(MIDDLE), r: String(MIDDLE - 3) }))
    this.#rot = svgEl(document, 'g', { class: 'fw-rot' }) as SVGGElement
    this.#slicesLayer = svgEl(document, 'g', { class: 'fw-slices' }) as SVGGElement
    this.#svg.append(this.#rot)
    // The card's fibre, over the print as it would be on card stock.
    const grain = svgEl(document, 'image', {
      class: 'fw-fibre', x: '0', y: '0', width: String(VIEW), height: String(VIEW),
      preserveAspectRatio: 'none', 'clip-path': `url(#${id}-card)`,
    })
    const layFibre = (): void => {
      grain.setAttribute('href', fibre)
      for (const target of [this.element, this.#svg]) target.style.setProperty('--fw-fibre', `url("${fibre}")`)
    }
    if (shownAtOnce) this.#fibre = layFibre
    else grain.setAttribute('href', fibre)
    this.#svg.append(grain)
    // The index, at three o'clock, in the paper's margin: standing still
    // while the disc turns, clear of every word printed on the disc.
    this.#pointer = svgEl(document, 'path', { class: 'fw-notch-pointer' })
    this.#svg.append(this.#pointer)
    // The rivet the disc turns on: a domed brass head.
    const shine = polar(RADII.hub * 0.42, 315)
    this.#svg.append(
      svgEl(document, 'circle', { class: 'fw-rivet', cx: String(MIDDLE), cy: String(MIDDLE), r: String(RADII.hub) }),
      svgEl(document, 'circle', { class: 'fw-rivet-rim', cx: String(MIDDLE), cy: String(MIDDLE), r: String(RADII.hub - 2) }),
      svgEl(document, 'ellipse', {
        class: 'fw-rivet-shine', cx: r2(shine.x), cy: r2(shine.y), rx: r2(RADII.hub * 0.22), ry: r2(RADII.hub * 0.12),
        transform: `rotate(-40 ${r2(shine.x)} ${r2(shine.y)})`,
      }),
    )

    // The rivet, pressed, sets the wheel down: its count, and the word
    // engraved under it.
    this.#hub = el(document, 'button', 'fw-rivet-button')
    this.#hub.type = 'button'
    this.#count = el(document, 'span', 'fw-hub')
    this.#cue = el(document, 'span', 'fw-hub-cue')
    this.#hub.append(this.#count, this.#cue)
    this.#disc.append(this.#svg, this.#hub)

    // ── the station and the tags ──
    this.#scope = el(document, 'section', 'fw-scope')
    this.#station = el(document, 'div', 'fw-station')
    this.#station.setAttribute('role', 'group')
    const family = el(document, 'span', 'fw-family')
    this.#stationDot = el(document, 'span', 'fw-dot')
    this.#stationFamilyName = el(document, 'span')
    family.append(this.#stationDot, this.#stationFamilyName)
    this.#stationFlavour = el(document, 'span', 'fw-flavour')
    this.#total = el(document, 'p', 'fw-total')
    this.#total.setAttribute('aria-live', 'polite')
    this.#how = el(document, 'p', 'fw-how')
    this.#station.append(family, this.#stationFlavour, this.#total, this.#how)
    this.#list = el(document, 'ul', 'fw-list')
    this.#list.setAttribute('role', 'group')
    this.#scope.append(this.#station, this.#list)
    this.element.append(this.#disc, this.#scope)

    // ── hands and keys ──
    this.#svg.addEventListener('pointerdown', this.#down)
    this.#svg.addEventListener('pointermove', this.#move)
    this.#svg.addEventListener('pointerup', this.#up)
    this.#svg.addEventListener('pointercancel', this.#cancel)
    this.#svg.addEventListener('lostpointercapture', this.#lost)
    this.#svg.addEventListener('pointerleave', this.#leave)
    this.#svg.addEventListener('wheel', this.#scroll, { passive: false })
    this.#svg.addEventListener('keydown', this.#key)
    this.#hub.addEventListener('click', this.#setDown)
    this.#list.addEventListener('change', this.#listed)
    this.#list.addEventListener('pointermove', this.#tip)
    this.#service.addEventListener('change', this.#changed)

    const opening = options.turn ?? this.#openingTurn()
    this.#turn = this.#target = around(opening)
    this.#words()
    if (shownAtOnce) this.#undrawn = true
    else this.#draw()
  }

  // ── what it reads ──

  /** The turn shown now. */
  get turn(): number { return this.#turn }
  /** The slice at the notch. */
  get notch(): number { return this.#notch }
  /** The disc as it is laid out (its SVG), for a still or a test. */
  get disc(): SVGSVGElement { return this.#svg }
  /** The rivet that sets the wheel down. */
  get hub(): HTMLButtonElement { return this.#hub }
  /** The family's tags beside the disc. */
  get list(): HTMLUListElement { return this.#list }
  /** The rings it is drawn with now. */
  get radii(): WheelRadii { return this.#radii }
  /** How many flavours' names the disc writes at its size now. */
  get written(): number { return this.#written }

  /** Read the service again: what is chosen, how many, and the tags. */
  refresh(): void {
    if (this.#gone) return
    for (const slice of SLICES) {
      this.#slices[slice.index]?.group.classList.toggle('is-chosen', this.#service.isSelected(slice.id))
    }
    this.#lift()
    for (const tag of this.#list.querySelectorAll<HTMLLabelElement>('.fw-tag')) {
      const flavour = tag.dataset['flavour'] ?? ''
      const chosen = this.#service.isSelected(flavour)
      tag.classList.toggle('is-chosen', chosen)
      setTagChosen(tag, chosen)
      tag.parentElement?.classList.toggle('is-chosen', chosen)
      const check = tag.querySelector('input')
      if (check) check.checked = chosen
    }
    const count = this.#service.count
    this.#count.textContent = String(count)
    this.#total.textContent = this.#word(WHEEL_KEYS.chosen, { count })
    this.#hub.setAttribute('aria-label', `${this.#word(WHEEL_KEYS.setDown)}, ${this.#total.textContent}`)
    this.#describeNotch()
  }

  /** Read every word again (the hive's language may have changed since the
   *  face was made): the names on the disc and their sizes, the station, the
   *  tags and the rivet, then lay it out again for its size. */
  relabel(): void {
    if (this.#gone) return
    this.#words()
    this.#draw()
    this.fit()
  }

  /** Lay its words out for the size it is shown at: the rings that write
   *  every family's name (a small disc gives the band the flavours' depth),
   *  a flavour's name on the disc only where it can be written no smaller
   *  than the smallest text the look allows, and the tags round the notch. */
  fit(): void {
    if (this.#gone) return
    const width = this.#svg.getBoundingClientRect().width
    const undrawn = this.#undrawn
    this.#undrawn = false
    if (width > 0) {
      this.#scale = width / VIEW
      const radii = this.#ringsFor(this.#scale)
      if (radii !== this.#radii || undrawn) {
        this.#radii = radii
        this.#draw()
      } else this.#layRims()
      this.#write()
    } else if (undrawn) this.#draw()
    this.#layTags()
    // Drawn and about to be painted: its fibre is laid on the frame after.
    const fibre = this.#fibre
    if (fibre) {
      this.#fibre = null
      const view = this.#document.defaultView
      if (typeof view?.requestAnimationFrame === 'function') view.requestAnimationFrame(() => view.requestAnimationFrame(() => { if (!this.#gone) fibre() }))
      else fibre()
    }
  }

  // ── drawing ──

  /** The static words: the station's, the rivet's, the disc's to a reader. */
  #words(): void {
    this.#station.setAttribute('aria-label', this.#word(WHEEL_KEYS.notch))
    this.#how.textContent = this.#word(WHEEL_KEYS.how)
    this.#cue.textContent = this.#word(WHEEL_KEYS.done)
    this.#cue.setAttribute('aria-hidden', 'true')
    this.#count.setAttribute('aria-hidden', 'true')
    this.#svg.setAttribute('aria-label', this.#word(WHEEL_KEYS.disc))
    this.#svg.setAttribute('aria-description', this.#word(WHEEL_KEYS.keys))
    this.#hub.title = this.#word(WHEEL_KEYS.setDown)
  }

  /** The rings that write the most families' names at `scale`: the printed
   *  rings, unless a small disc's write more. */
  #ringsFor(scale: number): WheelRadii {
    const least = SMALLEST_PX / scale
    const written = (radii: WheelRadii): number => FAMILIES
      .filter(family => rimLayout(this.#service.familyLabelOf(family.id), family, radii, least).size >= least - 1e-6).length
    return written(NARROW_RADII) > written(RADII) ? NARROW_RADII : RADII
  }

  /** Draw the disc's rings, its families' names and its flavours, in the
   *  rings it has now, from the service's words. The SVG itself stays (its
   *  listeners and any pointer it holds); only what turns is drawn again. */
  #draw(): void {
    const document = this.#document
    const radii = this.#radii
    // The index reaches in over the paper's margin to the band's edge.
    const tip = polar(radii.rim + INDEX_OUT, NOTCH_AT).x
    this.#pointer.setAttribute('d', `M${r2(VIEW - 1)} ${r2(MIDDLE - 15)}L${r2(tip)} ${r2(MIDDLE)}L${r2(VIEW - 1)} ${r2(MIDDLE + 15)}Z`)
    const families = svgEl(document, 'g', { class: 'fw-families' })
    const bands = svgEl(document, 'g', { class: 'fw-bands' })
    FAMILIES.forEach((family, index) => {
      const tones = this.#tones[index]!
      const hue = flavourHue(family.id)
      const inner = svgEl(document, 'path', {
        class: 'fw-family-wedge', d: wedge(radii.hub + 2, radii.family, family.start, family.end), 'data-family': family.id,
      })
      tonesOn(inner, tones, hue)
      families.append(inner)
      const band = svgEl(document, 'path', { class: 'fw-band', d: wedge(radii.flavour + 2, radii.rim, family.start, family.end), 'data-family': family.id })
      tonesOn(band, tones, hue)
      bands.append(band)
    })
    const rims = svgEl(document, 'g', { class: 'fw-rims' })
    this.#slicesLayer = svgEl(document, 'g', { class: 'fw-slices' }) as SVGGElement
    this.#slices = []
    for (const slice of SLICES) {
      const tones = this.#tones[slice.familyIndex]!
      const group = svgEl(document, 'g', {
        class: 'fw-slice', 'data-flavour': slice.id, 'data-index': String(slice.index), 'data-family': slice.family,
      }) as SVGGElement
      tonesOn(group, tones, flavourHue(slice.family))
      const from = slice.middle - STEP / 2, to = slice.middle + STEP / 2
      group.append(
        svgEl(document, 'path', { class: 'fw-wedge', d: wedge(radii.family + 2, radii.flavour, from, to) }),
        svgEl(document, 'path', { class: 'fw-cap', d: wedge(radii.flavour - CAP_IN, radii.flavour - 1.5, from + 0.7, to - 0.7) }),
      )
      const words = this.#service.labelOf(slice.id)
      const name = svgEl(document, 'text', { class: 'fw-name' }) as SVGTextElement
      name.textContent = words
      group.append(name)
      this.#slicesLayer.append(group)
      this.#slices.push({ group, name, size: nameSize(words, radii), notchSize: notchNameSize(words, radii) })
    }
    this.#rot.replaceChildren(families, bands, rims, this.#slicesLayer)
    this.#layRims()
    // What the disc wears is worn again on what was drawn.
    const notch = this.#notch
    this.#notch = -1
    this.#listFamily = -1
    this.#hover = -1
    this.#show(this.#turn)
    this.#notchTo(notch >= 0 ? notchAt(this.#target) : notchAt(this.#turn))
    this.refresh()
    this.#write()
  }

  /** Lay every family's name round its share of the band, for the size the
   *  disc is shown at now: one line, or two where one is too long. */
  #layRims(): void {
    const document = this.#document
    const radii = this.#radii
    const least = SMALLEST_PX / this.#scale
    const group = this.#rot.querySelector('.fw-rims')
    if (!group) return
    this.#rimDefs.replaceChildren()
    group.replaceChildren()
    this.#rims = FAMILIES.map((family, index) => {
      const tones = this.#tones[index]!
      const layout = rimLayout(this.#service.familyLabelOf(family.id), family, radii, least)
      const texts: SVGTextElement[] = []
      const paths: SVGTextPathElement[] = []
      const ids: (readonly [string, string])[] = []
      layout.lines.forEach((line, at) => {
        const clockwise = `${this.#id}-rim-${index}-${at}-cw`, back = `${this.#id}-rim-${index}-${at}-ccw`
        const out = layout.clockwise[at]!, home = layout.back[at]!
        this.#rimDefs.append(svgEl(document, 'path', { id: clockwise, d: arc(out, family.start + 1, family.end - 1) }))
        // The same arc run the other way, for a name on the lower half.
        const a = polar(home, family.end - 1), b = polar(home, family.start + 1)
        this.#rimDefs.append(svgEl(document, 'path', {
          id: back, d: `M${r2(a.x)} ${r2(a.y)}A${r2(home)} ${r2(home)} 0 ${family.end - family.start > 182 ? 1 : 0} 0 ${r2(b.x)} ${r2(b.y)}`,
        }))
        const text = svgEl(document, 'text', { class: 'fw-rim-name', 'font-size': r2(layout.size), 'data-family': family.id }) as SVGTextElement
        tonesOn(text, tones, flavourHue(family.id))
        const path = svgEl(document, 'textPath', { href: `#${clockwise}`, startOffset: '50%' }) as SVGTextPathElement
        path.textContent = line
        text.append(path)
        group.append(text)
        texts.push(text)
        paths.push(path)
        ids.push([clockwise, back])
      })
      return { texts, paths, ids, layout }
    })
    this.#show(this.#turn)
    this.#write()
  }

  /** Which names the disc writes at its size: each no smaller than the
   *  smallest text, the one at the notch at its larger size. */
  #write(): void {
    const scale = this.#scale
    this.#written = 0
    this.#slices.forEach((slice, index) => {
      const size = index === this.#notch ? slice.notchSize : slice.size
      const fits = size * scale >= SMALLEST_PX - 1e-6
      slice.name.setAttribute('font-size', r2(size))
      slice.name.classList.toggle('is-unwritten', !fits)
      if (fits) this.#written++
    })
    for (const rim of this.#rims) {
      const fits = rim.layout.size * scale >= SMALLEST_PX - 1e-6
      for (const text of rim.texts) text.classList.toggle('is-unwritten', !fits)
    }
  }

  // ── turning ──

  /** Turn the disc to `turn`: the notch, the station and the tags follow at
   *  once, and the disc itself the short way round (at once, calm). */
  turnTo(turn: number, smoothly = true): void {
    if (this.#gone || !Number.isFinite(turn)) return
    this.#target = nearestTurn(this.#turn, around(turn))
    this.#notchTo(notchAt(this.#target))
    if (!smoothly || this.#calm || typeof requestAnimationFrame !== 'function') {
      this.#stop()
      this.#show(this.#target)
      return
    }
    this.#from = this.#turn
    this.#since = performance.now()
    if (!this.#frame) this.#frame = requestAnimationFrame(this.#step)
  }

  /** Turn by whole flavours: +1 brings the next to the notch. */
  stepBy(by: number): void {
    this.turnTo(stepNotch(this.#target, by))
  }

  readonly #step = (now: number): void => {
    this.#frame = 0
    if (this.#gone) return
    const t = Math.min(1, (now - this.#since) / MOTION.settle)
    const eased = easeAt(EASE.arrive, t)
    this.#show(this.#from + (this.#target - this.#from) * eased)
    if (t < 1) this.#frame = requestAnimationFrame(this.#step)
  }

  #stop(): void {
    if (this.#frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.#frame)
    this.#frame = 0
  }

  /** Draw the disc turned so, and keep every name the right way up. */
  #show(turn: number): void {
    this.#turn = turn
    this.#rot.setAttribute('transform', `rotate(${r2(turn)} ${MIDDLE} ${MIDDLE})`)
    const outer = this.#radii.flavour - NAME_IN
    for (const slice of SLICES) {
      const name = this.#slices[slice.index]?.name
      if (!name) continue
      const seen = around(slice.middle + turn)
      // On the left half a name would hang upside down: it is turned to read
      // from the rim inward, as a name on the right reads from the rim out.
      const flipped = seen > 180
      name.setAttribute('transform', `rotate(${r2(slice.middle + (flipped ? 90 : -90))} ${MIDDLE} ${MIDDLE})`)
      name.setAttribute('x', r2(flipped ? MIDDLE - outer : MIDDLE + outer))
      name.setAttribute('y', String(MIDDLE))
      name.setAttribute('text-anchor', flipped ? 'start' : 'end')
    }
    FAMILIES.forEach((family, index) => {
      const rim = this.#rims[index]
      if (!rim) return
      const seen = around((family.start + family.end) / 2 + turn)
      const lower = seen > 90 && seen < 270
      rim.paths.forEach((path, at) => path.setAttribute('href', `#${rim.ids[at]![lower ? 1 : 0]}`))
    })
  }

  /** The slice at the notch is `index` now: lift it, write its name larger,
   *  tell the station, and show its family's tags. Done the moment the turn
   *  is asked for, so a tick of the scroll wheel is answered on that tick. */
  #notchTo(index: number): void {
    if (index === this.#notch || index < 0) return
    const before = this.#slices[this.#notch]
    before?.group.classList.remove('is-notch')
    this.#notch = index
    const slice = SLICES[index]!
    const parts = this.#slices[index]
    if (!parts) return
    parts.group.classList.add('is-notch')
    // Drawn last, so its outline lies over its neighbours'.
    this.#slicesLayer.append(parts.group)
    this.#lift()
    this.#write()
    if (slice.familyIndex !== this.#listFamily) this.#listOf(slice.familyIndex)
    for (const tag of this.#list.querySelectorAll<HTMLLabelElement>('.fw-tag')) {
      const here = tag.dataset['flavour'] === slice.id
      tag.classList.toggle('is-notch', here)
      setTagAt(tag, here)
      tag.parentElement?.classList.toggle('is-notch', here)
    }
    this.#describeStation()
    this.#svg.setAttribute('aria-valuenow', String(index + 1))
    this.#describeNotch()
    this.#layTags()
  }

  #describeStation(): void {
    const slice = SLICES[this.#notch]
    if (!slice) return
    this.#stationDot.style.setProperty('--hue', flavourHue(slice.family))
    this.#stationFamilyName.textContent = this.#service.familyLabelOf(slice.family)
    this.#stationFamilyName.style.color = flavourInk(slice.family)
    this.#stationFlavour.textContent = this.#service.labelOf(slice.id)
  }

  #describeNotch(): void {
    const slice = SLICES[this.#notch]
    if (!slice) return
    const params = { flavour: this.#service.labelOf(slice.id), family: this.#service.familyLabelOf(slice.family) }
    const key = this.#service.isSelected(slice.id) ? WHEEL_KEYS.atNotchChosen : WHEEL_KEYS.atNotch
    this.#svg.setAttribute('aria-valuetext', this.#word(key, params))
  }

  /** How far a slice stands out now: the notch's lift over the chosen one's. */
  #liftOf(index: number): number {
    const group = this.#slices[index]?.group
    if (!group) return 0
    return index === this.#notch ? LIFT.notch : group.classList.contains('is-chosen') ? LIFT.chosen : 0
  }

  /** Every slice stands out as far as what it wears asks, outward along its own middle. */
  #lift(): void {
    for (const slice of SLICES) {
      const group = this.#slices[slice.index]?.group
      if (!group) continue
      const lift = this.#liftOf(slice.index)
      const out = polar(lift, slice.middle)
      group.style.transform = lift ? `translate(${r2(out.x - MIDDLE)}px,${r2(out.y - MIDDLE)}px)` : ''
    }
  }

  /** The tags of one family: a paper tasting tag for each of its flavours. */
  #listOf(familyIndex: number): void {
    this.#listFamily = familyIndex
    const family = FAMILIES[familyIndex]!
    const tones = this.#tones[familyIndex]!
    const hue = flavourHue(family.id)
    this.#list.setAttribute('aria-label', this.#word(WHEEL_KEYS.list, { family: this.#service.familyLabelOf(family.id) }))
    this.#list.replaceChildren()
    const middle = (family.count - 1) / 2
    for (let at = 0; at < family.count; at++) {
      const slice = SLICES[family.first + at]!
      const item = el(this.#document, 'li')
      const tag = el(this.#document, 'label', 'fw-tag')
      tag.dataset['flavour'] = slice.id
      tag.dataset['index'] = String(slice.index)
      tonesOn(tag, tones, hue)
      tag.style.setProperty('--ink-on-paper', flavourInk(family.id))
      // The kit's paper tag, its string through a brass eyelet (drawn, not a
      // hole punched through: nothing behind the tag reads through it, over a
      // page least of all). Laid down by hand: each a little off straight,
      // never the same way twice in a row; on a phone fanned like cards from
      // a hand.
      dressTag(tag, { words: slice.id, mark: 'eyelet', cut: 'cut' }, { hang: (at % 2 ? 1 : -1) * (1.6 + ((at * 7) % 5) * 0.2) })
      const spread = middle > 0 ? (at - middle) / middle : 0
      item.style.setProperty('--fan-x', `${r2((0.3 - spread * spread * 0.6) * 1.5)}rem`)
      item.style.setProperty('--fan-turn', `${r2(spread * 1.8)}deg`)
      const check = el(this.#document, 'input', 'fw-check')
      check.type = 'checkbox'
      check.value = slice.id
      check.checked = this.#service.isSelected(slice.id)
      const dot = el(this.#document, 'span', 'fw-dot')
      const name = el(this.#document, 'span', 'fw-tag-name')
      name.textContent = this.#service.labelOf(slice.id)
      tag.append(check, dot, name)
      const chosen = check.checked
      const notch = slice.index === this.#notch
      tag.classList.toggle('is-chosen', chosen)
      setTagChosen(tag, chosen)
      item.classList.toggle('is-chosen', chosen)
      tag.classList.toggle('is-notch', notch)
      setTagAt(tag, notch)
      item.classList.toggle('is-notch', notch)
      item.addEventListener('pointerenter', () => { this.#hoverOn(slice.index) })
      item.addEventListener('pointerleave', () => {
        this.#hoverOn(-1)
        stillTag(tag)
      })
      item.append(tag)
      this.#list.append(item)
    }
  }

  /** Whether the station and its tags stand under the disc (a phone). */
  #narrow(): boolean {
    try { return !!this.#document.defaultView?.matchMedia?.(NARROW_MEDIA).matches } catch { return false }
  }

  /**
   * Lay the tags out. Beside a large disc they fan out from the notch round
   * the rim, the way cards spread from a hand: the tag of the flavour at the
   * notch stands in line with the brass index and the station, its family's
   * others above and below it in the wheel's order, each tipped along the
   * arc and a little off straight; when the notch moves on, the fan slides
   * round with it. Under a small disc they stand in a fanned stack (CSS).
   */
  #layTags(): void {
    const items = [...this.#list.children] as HTMLLIElement[]
    if (!items.length) return
    if (this.#narrow()) {
      for (const item of items) item.style.transform = ''
      return
    }
    const disc = this.#disc.getBoundingClientRect()
    const scope = this.#scope.getBoundingClientRect()
    const station = this.#station.getBoundingClientRect()
    if (!(disc.width > 0) || !(scope.height > 0)) return
    const cx = disc.left + disc.width / 2 - scope.left
    const cy = disc.top + disc.height / 2 - scope.top
    // The tags' eyelets lie on a circle round the disc's middle, just past the station.
    const reach = Math.max(disc.width / 2 + 24, station.right - scope.left - cx + 28)
    const gap = 6
    const heights = items.map(item => item.offsetHeight || 44)
    const at = Math.max(0, items.findIndex(item => item.classList.contains('is-notch')))
    const along: number[] = items.map(() => 0)
    for (let k = at + 1; k < items.length; k++) along[k] = along[k - 1]! + (heights[k - 1]! + heights[k]!) / 2 + gap
    for (let k = at - 1; k >= 0; k--) along[k] = along[k + 1]! - (heights[k + 1]! + heights[k]!) / 2 - gap
    items.forEach((item, k) => {
      const theta = NOTCH_AT + (along[k]! / reach) * (180 / Math.PI)
      const a = (theta * Math.PI) / 180
      const x = cx + reach * Math.sin(a)
      const y = cy - reach * Math.cos(a)
      item.style.transform = `translate(${r2(x)}px,${r2(y)}px) translateY(-50%) rotate(${r2((theta - NOTCH_AT) * 0.6)}deg)`
    })
  }

  // ── choosing: one toggle, for the disc, the keys and the tags ──

  /** Choose a flavour, or let it go: the wheel's service's own toggle. */
  #choose(flavour: string, from?: { x: number; y: number }): void {
    const was = this.#service.isSelected(flavour)
    this.#service.toggle(flavour)
    if (!was && this.#service.isSelected(flavour) && from) this.#fly(flavour, from)
  }

  readonly #listed = (event: Event): void => {
    const check = event.target as HTMLInputElement | null
    if (!check || check.type !== 'checkbox') return
    const tag = check.closest('label')
    const box = tag?.getBoundingClientRect()
    this.#choose(check.value, box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : undefined)
    // The box shows what the service holds, whatever the press asked.
    check.checked = this.#service.isSelected(check.value)
  }

  /** A tag under the pointer tips toward it, as a card held up does. */
  readonly #tip = (event: PointerEvent): void => {
    if (this.#calm || event.pointerType === 'touch') return
    const tag = (event.target as Element | null)?.closest?.('.fw-tag') as HTMLElement | null
    if (tag) leanTag(tag, event)
  }

  /** A token of the flavour flies to the rivet: the count is where it went. */
  #fly(flavour: string, from: { x: number; y: number }): void {
    if (this.#calm) return
    const slice = SLICES.find(each => each.id === flavour)
    const hub = this.#hub.getBoundingClientRect()
    if (!slice || !(hub.width > 0) || typeof (this.element as { animate?: unknown }).animate !== 'function') return
    const token = el(this.#document, 'span', 'fw-flight')
    token.style.setProperty('--hue', flavourHue(slice.family))
    this.element.append(token)
    const to = { x: hub.left + hub.width / 2, y: hub.top + hub.height / 2 }
    const flight = token.animate(
      [
        { transform: `translate(${r2(from.x)}px,${r2(from.y)}px) translate(-50%,-50%) scale(1.4)`, opacity: 1 },
        { transform: `translate(${r2(to.x)}px,${r2(to.y)}px) translate(-50%,-50%) scale(0.6)`, opacity: 0.2 },
      ],
      { duration: MOTION.settle + 80, easing: easeCss(EASE.arrive) },
    )
    flight.onfinish = flight.oncancel = () => { token.remove() }
  }

  // ── hands ──

  #box(): PageBox {
    return this.#svg.getBoundingClientRect()
  }

  /** A page point (a pointer's clientX, clientY) as a point of the face,
   *  read through the disc's own matrix on the page (`getScreenCTM`): exact
   *  wherever the disc stands and however it is drawn there, turned, scaled
   *  or letterboxed, as it is while it rises out of the room and while it is
   *  set down (W3-R16: a press in the first moments after it opened landed
   *  beside where it was aimed, read against the box round a turned disc).
   *  Where the page keeps no matrix (no layout), its box. */
  #point(clientX: number, clientY: number): { x: number; y: number } | null {
    const matrix = typeof this.#svg.getScreenCTM === 'function' ? this.#svg.getScreenCTM() : null
    if (matrix) {
      const { a, b, c, d, e, f } = matrix
      const det = a * d - b * c
      if ([a, b, c, d, e, f].every(Number.isFinite) && Math.abs(det) > 1e-9 && Number.isFinite(clientX) && Number.isFinite(clientY)) {
        const x = clientX - e, y = clientY - f
        return { x: (d * x - c * y) / det, y: (a * y - b * x) / det }
      }
    }
    return facePoint(clientX, clientY, this.#box())
  }

  /** What a page point falls on, read against the disc where it stands and
   *  as it is drawn: a slice standing out (at the notch, chosen) is what lies
   *  under the point where it has been moved to, over its neighbours and the
   *  band. */
  hitAt(clientX: number, clientY: number): WheelHit | null {
    const at = this.#point(clientX, clientY)
    if (!at) return null
    const lifted: LiftedSlice[] = []
    if (this.#notch >= 0) lifted.push({ index: this.#notch, lift: this.#liftOf(this.#notch) })
    for (const slice of SLICES) {
      if (slice.index === this.#notch) continue
      const lift = this.#liftOf(slice.index)
      if (lift) lifted.push({ index: slice.index, lift })
    }
    return liftedHitAt(at.x, at.y, this.#turn, lifted, this.#radii)
  }

  #hoverOn(index: number): void {
    if (index === this.#hover) return
    this.#slices[this.#hover]?.group.classList.remove('is-hover')
    for (const tag of this.#list.querySelectorAll<HTMLLabelElement>('.fw-tag.is-hover')) {
      tag.classList.remove('is-hover')
      setTagNear(tag, false)
      tag.parentElement?.classList.remove('is-hover')
    }
    this.#hover = index
    this.#slices[index]?.group.classList.add('is-hover')
    const tag = this.#list.querySelector<HTMLLabelElement>(`.fw-tag[data-index="${index}"]`)
    tag?.classList.add('is-hover')
    if (tag) setTagNear(tag, true)
    tag?.parentElement?.classList.add('is-hover')
  }

  /** Let go of a press that will never end here (its pointer went up
   *  somewhere else, or the wheel was put away): a drag settles. */
  #drop(): void {
    const press = this.#press
    this.#press = null
    this.#svg.classList.remove('is-turning')
    if (press?.captured) {
      try { this.#svg.releasePointerCapture(press.id) } catch { /* already gone */ }
    }
    if (press?.moved && !this.#gone) this.turnTo(turnFor(notchAt(this.#turn)))
  }

  readonly #down = (event: PointerEvent): void => {
    if (event.button !== 0) return
    const press = this.#press
    if (press) {
      // A press is held. A second finger while it turns the disc is left
      // alone; anything else means the held press ended where this disc
      // never heard it (up off the disc, the window lost, the wheel set down
      // mid-press), and this one takes its place.
      if (!event.isPrimary && press.moved && press.id !== event.pointerId) return
      this.#drop()
    }
    const at = this.#point(event.clientX, event.clientY)
    // The pointer is NOT captured here: a press that never moves is a tap,
    // and the slice it lands on is the one under it (invariant 4).
    this.#press = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      angle: at ? angleOf(at.x, at.y) : 0, turn: this.#turn, moved: false, captured: false,
    }
  }

  readonly #move = (event: PointerEvent): void => {
    const press = this.#press
    if (press && press.id === event.pointerId && event.pointerType === 'mouse' && event.buttons === 0) {
      // The button came up off the disc: that press is over.
      this.#drop()
    }
    if (!this.#press || this.#press.id !== event.pointerId) {
      if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
        const hit = this.hitAt(event.clientX, event.clientY)
        this.#hoverOn(hit?.ring === 'flavour' ? hit.index : -1)
      }
      return
    }
    const held = this.#press
    if (!held.moved && Math.hypot(event.clientX - held.x, event.clientY - held.y) < DRAG_REACH) return
    held.moved = true
    if (!held.captured) {
      held.captured = true
      // A drag, past the reach: only now is the pointer taken, so the turn
      // follows it off the disc.
      try { this.#svg.setPointerCapture(event.pointerId) } catch { /* already gone */ }
      this.#svg.classList.add('is-turning')
      this.#hoverOn(-1)
    }
    const at = this.#point(event.clientX, event.clientY)
    if (!at) return
    this.#stop()
    const turn = held.turn + (around(angleOf(at.x, at.y) - held.angle + 180) - 180)
    this.#target = turn
    this.#show(turn)
    this.#notchTo(notchAt(turn))
  }

  readonly #up = (event: PointerEvent): void => {
    const press = this.#press
    if (!press || press.id !== event.pointerId) return
    this.#press = null
    this.#svg.classList.remove('is-turning')
    if (press.moved) {
      // Let go: it settles with the flavour nearest the notch under it.
      this.turnTo(turnFor(notchAt(this.#turn)))
      return
    }
    const hit = this.hitAt(event.clientX, event.clientY)
    if (!hit) return
    if (hit.ring === 'flavour') this.#choose(SLICES[hit.index]!.id, { x: event.clientX, y: event.clientY })
    else if (hit.ring === 'family' || hit.ring === 'rim') this.turnTo(familyTurn(hit.family))
    else if (hit.ring === 'hub') this.#onSetDown()
  }

  readonly #cancel = (event: PointerEvent): void => {
    const press = this.#press
    if (!press || press.id !== event.pointerId) return
    this.#drop()
  }

  /** The browser took the pointer back (the window lost it, the press ended
   *  off the page): a drag settles where it is. */
  readonly #lost = (event: PointerEvent): void => {
    const press = this.#press
    if (!press || press.id !== event.pointerId) return
    press.captured = false
    this.#drop()
  }

  readonly #leave = (): void => {
    if (!this.#press) this.#hoverOn(-1)
  }

  readonly #scroll = (event: WheelEvent): void => {
    event.preventDefault()
    const pixels = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY
    const ticks = Math.abs(pixels) >= SCROLL_STEP || event.deltaMode !== 0
    this.#scrolled = ticks ? pixels : this.#scrolled + pixels
    if (Math.abs(this.#scrolled) < SCROLL_STEP && !ticks) return
    if (!this.#scrolled) return
    const by = Math.sign(this.#scrolled)
    this.#scrolled = 0
    this.stepBy(by)
  }

  readonly #key = (event: KeyboardEvent): void => {
    const family = SLICES[this.#notch]?.familyIndex ?? 0
    switch (event.key) {
      case 'ArrowDown': case 'ArrowRight': this.stepBy(1); break
      case 'ArrowUp': case 'ArrowLeft': this.stepBy(-1); break
      case 'PageDown': this.turnTo(familyTurn(family + 1)); break
      case 'PageUp': this.turnTo(familyTurn(family - 1)); break
      case 'Home': this.turnTo(turnFor(0)); break
      case 'End': this.turnTo(turnFor(SLICES.length - 1)); break
      case 'Enter': case ' ': {
        const slice = SLICES[this.#notch]
        if (slice) this.#choose(slice.id)
        break
      }
      default: return
    }
    event.preventDefault()
  }

  readonly #setDown = (): void => { this.#onSetDown() }

  /** Where it opens: the family of the first flavour chosen, else the first. */
  #openingTurn(): number {
    const chosen = SLICES.find(slice => this.#service.isSelected(slice.id))
    return chosen ? turnFor(chosen.index) : familyTurn(0)
  }

  /** Rise from `from` (the box on the page it was pressed on) to where it
   *  stands: the disc grows out of it, turning a little as a card does when
   *  it is picked up. Calm, or with nowhere to rise from, it fades in. */
  liftFrom(from: WheelFaceBox | null): void {
    const element = this.element
    if (typeof element.animate !== 'function') return
    this.#lifting?.cancel()
    const disc = this.#disc.getBoundingClientRect()
    if (this.#calm || !from || !(disc.width > 0)) {
      this.#lifting = element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MOTION.state, easing: 'linear' })
      return
    }
    const face = element.getBoundingClientRect()
    element.style.transformOrigin = `${r2(disc.left + disc.width / 2 - face.left)}px ${r2(disc.top + disc.height / 2 - face.top)}px`
    this.#lifting = element.animate([{ transform: this.#at(from, disc), opacity: 0.4 }, { transform: 'none', opacity: 1 }], {
      duration: MOTION.depth, easing: easeCss(EASE.arrive),
    })
  }

  /** Go back down onto `to` (or fade, calm): answers when it is down, or
   *  null where the page draws no motion (it is down at once). A press held
   *  when it is set down is let go: the wheel takes the next press afresh. */
  setDownTo(to: WheelFaceBox | null): Promise<void> | null {
    this.#drop()
    const element = this.element
    if (typeof element.animate !== 'function') return null
    this.#lifting?.cancel()
    const disc = this.#disc.getBoundingClientRect()
    const travels = !this.#calm && !!to && disc.width > 0
    const run = element.animate(
      travels ? [{ transform: 'none', opacity: 1 }, { transform: this.#at(to!, disc), opacity: 0.3 }] : [{ opacity: 1 }, { opacity: 0 }],
      { duration: travels ? MOTION.settle : MOTION.state, easing: travels ? easeCss(EASE.arrive) : 'linear', fill: 'forwards' },
    )
    this.#lifting = run
    return run.finished.then(() => { run.cancel() }, () => undefined)
  }

  /** The transform that stands the disc over a box on the page. */
  #at(box: WheelFaceBox, disc: PageBox): string {
    const dx = box.left + box.width / 2 - (disc.left + disc.width / 2)
    const dy = box.top + box.height / 2 - (disc.top + disc.height / 2)
    const scale = Math.max(0.06, Math.min(1, Math.min(box.width, box.height) / disc.width))
    return `translate(${r2(dx)}px,${r2(dy)}px) scale(${r2(scale)}) rotate(-8deg)`
  }

  /** Turn to where a newly opened wheel opens, every word read afresh, and
   *  no press left over from the last time it was up. */
  reopen(): void {
    if (this.#gone) return
    this.#drop()
    this.#scrolled = 0
    const fresh = this.#fresh
    this.#fresh = false
    const turn = around(this.#openingTurn())
    // Every word it says is read afresh.
    this.#words()
    // Made a moment ago for this very opening: the disc is drawn as it opens
    // (or is drawn at the first fit), and is not drawn twice.
    if (fresh && turn === this.#turn) {
      this.#stop()
      if (!this.#undrawn) this.refresh()
      return
    }
    this.#turn = this.#target = turn
    this.#stop()
    if (this.#undrawn) return
    this.#draw()
  }

  #word(key: string, params?: Readonly<Record<string, string | number>>): string {
    return wheelWord(key, params, this.#ask)
  }

  /**
   * A still of the disc as it is shown now (its chosen, its notch, a slice
   * under the pointer), as a PNG data URL: the disc's own SVG, its rules
   * inside it, drawn onto a canvas of the face's size. Null where the page
   * cannot draw one.
   */
  async frame(size = VIEW): Promise<string | null> {
    const document = this.#document
    const view = document.defaultView
    if (!view || typeof view.XMLSerializer !== 'function') return null
    // Drawn on its own, the disc takes the look's tones with it: the face's
    // properties (the look, the paper) are laid on the copy's own root.
    const copy = this.#svg.cloneNode(true) as SVGSVGElement
    copy.setAttribute('style', [this.element.getAttribute('style'), copy.getAttribute('style')].filter(Boolean).join(';'))
    copy.setAttribute('width', String(size))
    copy.setAttribute('height', String(size))
    const text = new view.XMLSerializer().serializeToString(copy)
    const picture = new view.Image()
    picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`
    try { await picture.decode() } catch { return null }
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const pen = canvas.getContext('2d')
    if (!pen) return null
    pen.drawImage(picture, 0, 0, size, size)
    return canvas.toDataURL('image/png')
  }

  /** Let go of everything it holds. A second call does nothing. */
  dispose(): void {
    if (this.#gone) return
    this.#drop()
    this.#gone = true
    this.#stop()
    this.#lifting?.cancel()
    this.#service.removeEventListener('change', this.#changed)
    this.element.remove()
  }
}

export { nameSize } from './flavour-wheel-geometry.js'
