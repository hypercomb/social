// revolucionstyle.com/journal/flat/flat-journal-page.ts
//
// THE FLAT JOURNAL, DRAWN (W2-18): the entry as one sheet of paper on the
// desk, for anyone who cannot or will not use the 3D scene, and for a
// published door's narrow reading. Every choice is a thing handled, never a
// form's control (art direction, section 1, fourth rule):
//
//   THE HEADER   centred on the sheet's axis: the journal's name, the
//                entry's title, the day; the small cigar hangs off the
//                title's left (D-39), in its wrapper's shade and shape,
//                wearing the house's two bands once the cigar is known.
//                Pressed, the drawer of cigars opens.
//   THE BAND     the cigar's name on a narrow paper band under the header;
//                before the cigar is known, a quiet "which cigar was it?"
//                and a dashed edge on the cigar where its band goes. Written
//                by hand, the band itself lies in a well to be written on:
//                the brand across its face, line and vitola under it, wrapper
//                and origin on its back; a wax seal puts it on, and it
//                settles onto the cigar.
//   THE SHEET    the words in the hand, on faint rules. Pressed, the sheet is
//                written on at the same size and leading; the pen lifts while
//                it writes, and is laid down to keep them.
//   THE LINES    one line for each aspect the entry holds: an index tab with
//                its name, and its answers as paper tags. The whole line is
//                pressed to open its drawer (the flavour wheel for flavours);
//                a tag pressed lifts off and flies back to its drawer. A
//                flavour is never taken off here: only the wheel does that.
//   THE MARKS    five ink dabs a rating, pressed into the paper; an unset
//                one is a faint pencil ring. The last dab pressed again lifts
//                it; Backspace clears the row; the arrow keys move it.
//   BURN TIME    a brass pocket watch, turned by dragging round its face or
//                by the arrow keys; the minutes written by hand behind a
//                "write the minutes" press, on a short rule.
//   THE SHELF    every part not on the page yet, as a tag on a wooden ledge.
//
// Everything pressed has its words; every group says what it is; focus is
// kept across a redraw by each control's own key, and nothing is redrawn
// while a press is still under the pointer, so a press is never lost. One
// live region says what was kept, or what failed and what to do. Reduced
// motion keeps every state and drops every move (the stylesheet, and the
// flights here). A reader (a visitor, an entry from before entries had a
// place) sees the same page with nothing to press but the way out.
//
// PURE DOM. No IoC, no store, no EffectBus, no registration. What it shows is
// handed in (`FlatPageView`), what a press asks goes out (`FlatPageActions`),
// and every word is asked of `say`.

import { BAND_TINT, BURN_TINT, LOOK, MATERIAL_TINT, MOTION, deepen, flavourHue, soften } from '../../decor/look/journal-look.js'
import { CIGAR_RECORD_FIELDS, type CigarField, type CigarWords } from '../../cigar/cigar-record.js'
import { JOURNAL_LIMITS } from '../entry/journal-document.js'
import { MINUTES_STEP, typedMinutes, type FlatCigar, type FlatLine, type FlatRating, type FlatShelfItem } from './flat-journal-model.js'
import { ensureFlatJournalStyle } from './flat-journal-style.js'
import { flatWord, type FlatSay } from './flat-journal-words.js'

// ── what the page is handed ────────────────────────────────────────────────

/** What a keep came to, said once in the live region. */
export interface FlatSaid {
  readonly tone: 'none' | 'keeping' | 'kept' | 'failed'
  readonly words: string
  /** The failure can be tried again. */
  readonly again?: boolean
}

/** The sheet as the page draws it. */
export interface FlatSheet {
  /** The journal's name, over the title. */
  readonly name: string
  readonly title: string
  /** The day, as the reader's language writes it. */
  readonly when: string
  readonly cigar: FlatCigar | null
  readonly text: string
  /** False when the words are not on this device yet. */
  readonly wordsHeld: boolean
  readonly lines: readonly FlatLine[]
  /** The marks, when they are on the page. */
  readonly ratings: readonly FlatRating[] | null
  /** The burn time: absent when it is not on the page, null when it is there untimed. */
  readonly minutes?: number | null
  readonly photos: number
  readonly shelf: readonly FlatShelfItem[]
  /** Whether anything on it may be changed here. */
  readonly editable: boolean
  /** A page from before entries had a place: shown as kept, with a note. */
  readonly legacy?: boolean
  /** The band is out to be written on, with these words on it. */
  readonly band?: Partial<CigarWords> | null
}

export type FlatPageView =
  | { readonly kind: 'loading' }
  | { readonly kind: 'none'; readonly canBegin: boolean; readonly beginning?: boolean }
  | { readonly kind: 'unread' }
  | { readonly kind: 'sheet'; readonly sheet: FlatSheet }

/** What a press on the page asks. Left out, the press is not offered. */
export interface FlatPageActions {
  leave(): void
  begin?(): void
  retry?(): void
  write?(text: string): void
  cigar?(from: HTMLElement): void
  /** The band's words, put on (or null: put away). */
  band?(words: CigarWords | null): void
  line?(word: string, from: HTMLElement): void
  takeOff?(word: string, stored: string): void
  rate?(word: string, mark: number | null): void
  minutes?(minutes: number | null): void
  shelf?(key: string, from: HTMLElement): void
  /** Try the keep that failed again. */
  again?(): void
}

export interface FlatPageHandle {
  readonly element: HTMLElement
  /** The surface a drawer opens on: a layer over the page, clear of its edges and of the way out. */
  readonly surface: HTMLElement
  update(view: FlatPageView): void
  say(said: FlatSaid): void
  /** Keep what is under the pen, if anything is: before the page is left. */
  flush(): void
  /** Focus the control with this key, if it is drawn; answers whether it was. */
  focusKey(key: string): boolean
  /** A drawer is out beside the sheet (the shelf steps aside for it), or put away. */
  drawer(out: boolean): void
  /** Whether the participant is writing on the sheet now. */
  readonly writing: boolean
  focus(): void
  dispose(): void
}

// ── drawings ───────────────────────────────────────────────────────────────

const SVG = 'http://www.w3.org/2000/svg'
const MARK = {
  close: ['M6.5 6.5l11 11', 'M17.5 6.5l-11 11'],
  wheel: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z', 'M12 3.5V12l6 6', 'M12 12l-7.4 4.3'],
  tick: ['M5 12.5l4.5 4.5L19 7.5'],
  alert: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z', 'M12 8v4.6', 'M12 16h.01'],
  turn: ['M5 9a7 7 0 0 1 12.4-2.6L19 8', 'M19 4v4h-4', 'M19 15a7 7 0 0 1-12.4 2.6L5 16', 'M5 20v-4h4'],
  pen: ['M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16Z', 'M13.5 6.5l4 4'],
} as const satisfies Record<string, readonly string[]>

/** Ink pressed into the paper: five dabs, none quite round, as a finger and a nib leave them. */
const DABS = [
  'M12.4 3.6c3.1.2 6.3 2.4 7.4 5.6 1.1 3.3-.2 7.2-3.1 9.1-2.8 1.9-7 1.8-9.6-.3C4.5 16 3.4 12.2 4.6 9c1.2-3.3 4.6-5.6 7.8-5.4Z',
  'M11.6 3.9c3.4-.4 7 1.6 8.2 4.8 1.2 3.1.1 7.1-2.6 9.2-2.7 2.2-6.9 2.5-9.8.6-2.8-1.8-4.1-5.6-3.1-8.8 1-3.1 4-5.4 7.3-5.8Z',
  'M12.9 4.1c3 .5 5.8 2.9 6.6 6 .8 3.1-.6 6.7-3.3 8.4-2.8 1.8-6.7 1.6-9.2-.4C4.4 16 3.6 12.3 4.8 9.3c1.3-3 4.9-5.7 8.1-5.2Z',
  'M12 3.7c3.3 0 6.6 2.1 7.6 5.2 1.1 3.2-.4 7.1-3.2 9-2.9 1.9-7 1.9-9.5-.2-2.6-2-3.6-5.9-2.4-8.9C5.7 5.6 8.8 3.6 12 3.7Z',
  'M11.3 4c3.5-.6 7.4 1.2 8.6 4.3 1.3 3.2-.1 7.4-3 9.3-2.8 1.9-6.7 1.7-9.1-.3-2.5-2-3.6-5.6-2.6-8.6 1-3 3.1-4.2 6.1-4.7Z',
] as const
/** A ring pencilled where a dab may go: not quite closed. */
const PENCIL_RING = 'M12.2 4.7c4.1.1 7.2 3.3 7.1 7.4-.1 4-3.4 7.2-7.4 7.1-4-.1-7.2-3.4-7.1-7.4.1-3.9 3.1-6.9 6.8-7.1'

const strokes = (paths: readonly string[], className = 'hc-jflat-mark'): SVGSVGElement => {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', className)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  for (const d of paths) {
    const path = document.createElementNS(SVG, 'path')
    path.setAttribute('d', d)
    svg.append(path)
  }
  return svg
}

const shape = (tag: string, attrs: Record<string, string | number>): SVGElement => {
  const made = document.createElementNS(SVG, tag)
  for (const [name, value] of Object.entries(attrs)) made.setAttribute(name, String(value))
  return made
}

const picture = (viewBox: string, className: string): SVGSVGElement => {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', viewBox)
  svg.setAttribute('class', className)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  return svg
}

/** A gradient of stops, top to bottom (or along `x2`,`y2`), under its own id. */
function gradient(id: string, stops: readonly (readonly [number, string, number?])[], to: { x2: number; y2: number } = { x2: 0, y2: 1 }): SVGElement {
  const made = shape('linearGradient', { id, x1: 0, y1: 0, x2: to.x2, y2: to.y2 })
  for (const [offset, colour, alpha] of stops) made.append(shape('stop', { offset, 'stop-color': colour, 'stop-opacity': alpha ?? 1 }))
  return made
}

/** The wrapper shade a cigar is drawn in: its wrapper's own when the look names it, else a middle shade. */
const leafOf = (wrapper: string | undefined): string => {
  const shades = MATERIAL_TINT.leaf as Readonly<Record<string, string>>
  return (wrapper && shades[wrapper]) || MATERIAL_TINT.leaf.habano
}

/** The vitolas whose head comes to a point. */
const POINTED = /torpedo|belicoso|pyramid|piramide|figurado|perfecto|diadema/

interface CigarDrawn {
  readonly wrapper?: string
  readonly vitola?: string
  /** Wearing the house's two bands (the cigar is known). */
  readonly banded: boolean
  /** A dashed edge where the band goes (the cigar is still to be chosen). */
  readonly dropEdge: boolean
  /** The bands have just been put on: milliseconds since, while they settle. */
  readonly settling?: number
}

let drawings = 0

/**
 * The small cigar, lying with the window at the upper left: its ash and ember
 * at the foot, the roll shaded round with a highlight along its top and the
 * spiral of its wrapper, the head rounded or brought to a point as its vitola
 * is, and the house's two bands near the head in their own printed colours
 * (D-7): the Hypercomb band's dark paper and run of three golds, then the
 * Revolución band. Its contact shadow falls right and down. Decoration only:
 * the title and the band say what it is.
 */
function cigarArt(drawn: CigarDrawn): SVGSVGElement {
  const id = `hc-jflat-c${++drawings}`
  const svg = picture('0 0 120 36', 'hc-jflat-cigar-art')
  const leaf = leafOf(drawn.wrapper)
  const pointed = POINTED.test(String(drawn.vitola ?? ''))
  const defs = shape('defs', {})
  defs.append(
    gradient(`${id}-roll`, [[0, soften(leaf, 0.28)], [0.32, leaf], [0.72, deepen(leaf, 0.12)], [1, deepen(leaf, 0.34)]]),
    gradient(`${id}-gold`, [[0, BAND_TINT.hive.goldPale], [0.5, BAND_TINT.hive.gold], [1, BAND_TINT.hive.goldDeep]]),
    gradient(`${id}-ash`, [[0, BURN_TINT.ash.pale], [0.6, BURN_TINT.ash.mid], [1, BURN_TINT.ash.char]]),
  )
  svg.append(defs)
  const body = pointed
    ? 'M14 11H94C103 11 109.5 14.6 114.5 18 109.5 21.4 103 25 94 25H14Z'
    : 'M14 11H103.5A7 7 0 0 1 103.5 25H14Z'
  svg.append(
    shape('ellipse', { cx: 64, cy: 29.5, rx: 52, ry: 2.6, fill: LOOK.shadow, 'fill-opacity': 0.2 }),
    shape('path', { d: body, fill: `url(#${id}-roll)` }),
  )
  // The wrapper's spiral: where one turn of the leaf laps the last.
  for (let x = 24; x < (pointed ? 92 : 100); x += 11) {
    svg.append(shape('path', { d: `M${x} 11.2l-4.2 13.6`, stroke: deepen(leaf, 0.3), 'stroke-opacity': 0.32, 'stroke-width': 0.6, fill: 'none' }))
  }
  svg.append(shape('rect', { x: 15, y: 12.4, width: pointed ? 78 : 86, height: 2, rx: 1, fill: LOOK.plate, 'fill-opacity': 0.24 }))
  // The cap's pressed rounds at the head.
  svg.append(shape('path', { d: pointed ? 'M100 14.2C104 15.4 107 16.6 109 18' : 'M104.5 12.6A5.4 5.4 0 0 1 104.5 23.4', stroke: deepen(leaf, 0.35), 'stroke-opacity': 0.45, 'stroke-width': 0.6, fill: 'none' }))
  // The foot: a short ash, and the ember where the ash meets the leaf.
  svg.append(
    shape('rect', { x: 3.5, y: 11.4, width: 11.5, height: 13.2, rx: 3, fill: `url(#${id}-ash)` }),
    shape('path', { d: 'M5.5 14.5h7M5 18h8M5.5 21.5h7', stroke: BURN_TINT.ash.char, 'stroke-opacity': 0.25, 'stroke-width': 0.5 }),
    shape('rect', { x: 14, y: 11.4, width: 1.6, height: 13.2, fill: BURN_TINT.ember.glow, 'fill-opacity': 0.85 }),
  )
  const at = pointed ? 74 : 80
  if (drawn.banded) {
    const bands = shape('g', { class: `hc-jflat-cigar-bands${drawn.settling !== undefined ? ' is-settling' : ''}` }) as SVGGElement
    if (drawn.settling !== undefined) bands.style.animationDelay = `-${Math.round(drawn.settling)}ms`
    const hive = BAND_TINT.hive
    const house = BAND_TINT.house
    bands.append(
      // The Hypercomb band: dark paper, gold edges, a gold seal on its face.
      shape('rect', { x: at, y: 10.2, width: 11, height: 15.6, rx: 1.2, fill: hive.paper }),
      shape('rect', { x: at, y: 10.2, width: 11, height: 1.8, fill: `url(#${id}-gold)` }),
      shape('rect', { x: at, y: 24, width: 11, height: 1.8, fill: `url(#${id}-gold)` }),
      shape('circle', { cx: at + 5.5, cy: 18, r: 2.9, fill: `url(#${id}-gold)` }),
      shape('circle', { cx: at + 5.5, cy: 18, r: 1.6, fill: hive.paper, 'fill-opacity': 0.65 }),
      // The Revolución band: white paper, black edges, a yellow star.
      shape('rect', { x: at + 12, y: 10.6, width: 5, height: 14.8, rx: 0.8, fill: house.white }),
      shape('rect', { x: at + 12, y: 10.6, width: 5, height: 1.2, fill: house.black }),
      shape('rect', { x: at + 12, y: 24.2, width: 5, height: 1.2, fill: house.black }),
      shape('path', { d: `M${at + 14.5} 15.6l.75 1.55 1.7.2-1.25 1.15.35 1.7-1.55-.85-1.55.85.35-1.7-1.25-1.15 1.7-.2Z`, fill: house.yellow }),
      // The roll's shade over the bands, so they sit round it.
      shape('rect', { x: at, y: 18, width: 17, height: 8, fill: LOOK.shadow, 'fill-opacity': 0.12 }),
    )
    svg.append(bands)
  } else if (drawn.dropEdge) {
    svg.append(shape('rect', { x: at, y: 9.6, width: 17, height: 16.8, rx: 1.4, fill: 'none', stroke: LOOK.gilt, 'stroke-width': 1, 'stroke-dasharray': '2.2 1.6' }))
  }
  return svg
}

/** A fountain pen: barrel in the sepia ink's own colour, brass clip, ring and nib. */
function penArt(): SVGSVGElement {
  const id = `hc-jflat-p${++drawings}`
  const svg = picture('0 0 132 24', 'hc-jflat-pen-art')
  const sepia = MATERIAL_TINT.ink.sepia
  const brass = MATERIAL_TINT.brass
  const defs = shape('defs', {})
  defs.append(
    gradient(`${id}-barrel`, [[0, soften(sepia, 0.35)], [0.4, sepia], [1, deepen(sepia, 0.4)]]),
    gradient(`${id}-brass`, [[0, brass.bright], [0.55, brass.base], [1, brass.shade]]),
  )
  svg.append(
    defs,
    shape('ellipse', { cx: 70, cy: 20.5, rx: 58, ry: 2, fill: LOOK.shadow, 'fill-opacity': 0.18 }),
    shape('path', { d: 'M20 9.2L5 12l15 2.8Z', fill: `url(#${id}-brass)` }),
    shape('path', { d: 'M8 12h10', stroke: brass.shade, 'stroke-width': 0.5 }),
    shape('rect', { x: 19, y: 8.6, width: 12, height: 6.8, rx: 1.6, fill: deepen(sepia, 0.25) }),
    shape('rect', { x: 30, y: 6.8, width: 70, height: 10.4, rx: 4, fill: `url(#${id}-barrel)` }),
    shape('rect', { x: 98, y: 6.4, width: 2.4, height: 11.2, fill: `url(#${id}-brass)` }),
    shape('rect', { x: 100, y: 6.4, width: 26, height: 11.2, rx: 5, fill: `url(#${id}-barrel)` }),
    shape('rect', { x: 103, y: 4.6, width: 20, height: 2.4, rx: 1.2, fill: `url(#${id}-brass)` }),
    shape('rect', { x: 32, y: 8.4, width: 92, height: 1.4, rx: 0.7, fill: LOOK.plate, 'fill-opacity': 0.22 }),
  )
  return svg
}

/** A wax seal: the house's red pressed thick, the hexagon of the hive in its middle. */
function sealArt(): SVGSVGElement {
  const id = `hc-jflat-s${++drawings}`
  const svg = picture('0 0 48 48', 'hc-jflat-seal-art')
  const wax = LOOK.nameRed
  const defs = shape('defs', {})
  const pool = shape('radialGradient', { id: `${id}-wax`, cx: 0.38, cy: 0.34, r: 0.7 })
  pool.append(shape('stop', { offset: 0, 'stop-color': soften(wax, 0.22) }), shape('stop', { offset: 0.6, 'stop-color': wax }), shape('stop', { offset: 1, 'stop-color': deepen(wax, 0.35) }))
  defs.append(pool)
  svg.append(
    defs,
    shape('path', { d: 'M24.6 3.4c4.2.3 6.6 2.9 9.9 3.6 3.6.8 6.9 3.4 7.5 7.4.5 3.3 3 5.6 2.6 9.5-.4 3.7-2.9 5.9-3.4 9.4-.6 4-4 6.4-7.7 7.4-3.3.9-5.3 3.4-9.2 3.4-3.8 0-6-2.6-9.4-3.5-3.9-1-6.6-3.6-7.3-7.4-.6-3.4-3.1-5.7-2.7-9.5.4-3.6 3-5.8 3.6-9.3.7-3.9 4-6.3 7.7-7.2 3.3-.8 4.6-4.1 8.4-3.8Z', fill: `url(#${id}-wax)` }),
    shape('circle', { cx: 24, cy: 24, r: 13, fill: 'none', stroke: deepen(wax, 0.3), 'stroke-width': 1.4 }),
    shape('path', { d: 'M24 16.5l6.5 3.75v7.5L24 31.5l-6.5-3.75v-7.5Z', fill: 'none', stroke: soften(wax, 0.42), 'stroke-width': 1.6, 'stroke-linejoin': 'round' }),
    shape('ellipse', { cx: 18, cy: 14, rx: 5, ry: 2.4, fill: LOOK.plate, 'fill-opacity': 0.18, transform: 'rotate(-28 18 14)' }),
  )
  return svg
}

/** The crest printed on a band's face: a gilt medallion with the hive's hexagon. */
function crestArt(): SVGSVGElement {
  const svg = picture('0 0 24 24', 'hc-jflat-crest')
  svg.append(
    shape('circle', { cx: 12, cy: 12, r: 10, fill: MATERIAL_TINT.brass.bright, stroke: MATERIAL_TINT.brass.shade, 'stroke-width': 1 }),
    shape('circle', { cx: 12, cy: 12, r: 7.4, fill: 'none', stroke: MATERIAL_TINT.brass.shade, 'stroke-width': 0.6 }),
    shape('path', { d: 'M12 7.6l3.8 2.2v4.4L12 16.4l-3.8-2.2V9.8Z', fill: LOOK.nameRed }),
  )
  return svg
}

/** A pocket watch in brass, its hands at the minutes burned (an hour hand past the first hour). */
function watchArt(minutes: number | null): { readonly svg: SVGSVGElement; set(minutes: number | null): void } {
  const id = `hc-jflat-w${++drawings}`
  const svg = picture('0 0 80 92', 'hc-jflat-watch-art')
  const brass = MATERIAL_TINT.brass
  const defs = shape('defs', {})
  const caseFill = shape('radialGradient', { id: `${id}-case`, cx: 0.36, cy: 0.3, r: 0.75 })
  caseFill.append(shape('stop', { offset: 0, 'stop-color': brass.bright }), shape('stop', { offset: 0.62, 'stop-color': brass.base }), shape('stop', { offset: 1, 'stop-color': brass.shade }))
  defs.append(caseFill)
  svg.append(
    defs,
    shape('ellipse', { cx: 44, cy: 88.5, rx: 30, ry: 2.6, fill: LOOK.shadow, 'fill-opacity': 0.2 }),
    shape('circle', { cx: 40, cy: 8, r: 5.4, fill: 'none', stroke: brass.base, 'stroke-width': 2.6 }),
    shape('rect', { x: 35, y: 11.5, width: 10, height: 8, rx: 2, fill: `url(#${id}-case)`, stroke: brass.shade, 'stroke-width': 0.6 }),
    shape('circle', { cx: 40, cy: 54, r: 33, fill: `url(#${id}-case)` }),
    shape('circle', { cx: 40, cy: 54, r: 28.5, fill: MATERIAL_TINT.paper.sheet, stroke: brass.shade, 'stroke-width': 1.2 }),
  )
  for (let tick = 0; tick < 12; tick++) {
    const turn = (tick * Math.PI) / 6
    const long = tick % 3 === 0
    const from = long ? 21 : 23.5
    svg.append(shape('line', {
      x1: 40 + Math.sin(turn) * from, y1: 54 - Math.cos(turn) * from,
      x2: 40 + Math.sin(turn) * 26, y2: 54 - Math.cos(turn) * 26,
      stroke: long ? LOOK.inkLoud : LOOK.inkQuiet, 'stroke-width': long ? 1.6 : 0.9, 'stroke-linecap': 'round',
    }))
  }
  const hour = shape('line', { x1: 40, y1: 56, x2: 40, y2: 41, stroke: LOOK.inkLoud, 'stroke-width': 2.4, 'stroke-linecap': 'round' })
  const minute = shape('line', { x1: 40, y1: 58, x2: 40, y2: 32, stroke: LOOK.inkLoud, 'stroke-width': 1.3, 'stroke-linecap': 'round' })
  svg.append(
    hour, minute,
    shape('circle', { cx: 40, cy: 54, r: 2, fill: brass.shade }),
    shape('path', { d: 'M22 38a24 24 0 0 1 20-11', stroke: LOOK.plate, 'stroke-opacity': 0.55, 'stroke-width': 2.2, fill: 'none', 'stroke-linecap': 'round' }),
  )
  const set = (at: number | null): void => {
    const m = at ?? 0
    minute.setAttribute('transform', `rotate(${(m % 60) * 6} 40 54)`)
    hour.setAttribute('transform', `rotate(${((m / 60) % 12) * 30} 40 54)`)
  }
  set(minutes)
  return { svg, set }
}

// ── small builders ─────────────────────────────────────────────────────────

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag)
  if (className) made.className = className
  if (text !== undefined) made.textContent = text
  return made
}

const button = (className: string, key: string, text?: string): HTMLButtonElement => {
  const made = el('button', className, text)
  made.type = 'button'
  made.dataset['key'] = key
  return made
}

/** What each of the band's lines is called, said to a screen reader. */
const BAND_WORDS: Readonly<Record<CigarField, string>> = {
  brand: 'journal.flat.band.brand',
  line: 'journal.flat.band.line',
  vitola: 'journal.flat.band.vitola',
  wrapper: 'journal.flat.band.wrapper',
  origin: 'journal.flat.band.origin',
}
/** What goes on each of the band's lines, pencilled faintly where it is written. */
const BAND_HINTS: Readonly<Record<CigarField, string>> = {
  brand: 'journal.flat.band.hint.brand',
  line: 'journal.flat.band.hint.line',
  vitola: 'journal.flat.band.hint.vitola',
  wrapper: 'journal.flat.band.hint.wrapper',
  origin: 'journal.flat.band.hint.origin',
}
/** The band's face (brand, then line and vitola) and its back. */
const BAND_FACE: readonly CigarField[] = ['brand', 'line', 'vitola']
const BAND_BACK: readonly CigarField[] = ['wrapper', 'origin']

let pagesMade = 0

/** The control drawn under a key (`data-key`), whatever the key holds: no selector is made of it. */
export function keyed(root: ParentNode, key: string): HTMLElement | null {
  if (!key) return null
  for (const found of root.querySelectorAll<HTMLElement>('[data-key]')) if (found.dataset['key'] === key) return found
  return null
}

const stillness = (doc: Document): boolean => {
  try { return !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

/** Build the page. Its caller reads the entry, mounts it, and acts on what a press asks. */
export function flatJournalPage(actions: FlatPageActions, say: FlatSay = flatWord): FlatPageHandle {
  const doc = document
  ensureFlatJournalStyle(doc)
  const serial = `hc-jflat-${++pagesMade}`
  let disposed = false
  let view: FlatPageView = { kind: 'loading' }
  let writing = false
  let minutesOpen = false
  let minutesWrong = false
  let bandWrong = false
  /** The band being written: what is on it, which side is up, and the words it was handed. */
  let bandSource: Partial<CigarWords> | null | undefined
  let bandDraft: Partial<Record<CigarField, string>> = {}
  let bandBack = false
  let bandTurned = 0
  const bandInputs = new Map<CigarField, HTMLInputElement>()
  /** The cigar last drawn, and when its bands went on. */
  let lastCigar: string | null | undefined
  let settledAt = 0
  const offs: (() => void)[] = []
  const on = (target: EventTarget, type: string, handler: (event: Event) => void, options?: AddEventListenerOptions): void => {
    target.addEventListener(type, handler, options)
    offs.push(() => target.removeEventListener(type, handler, options))
  }
  /** A listener on a part that is drawn again: it goes with the part, so nothing keeps it. */
  const bind = (target: EventTarget, type: string, handler: (event: Event) => void): void => {
    target.addEventListener(type, handler)
  }
  const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now())

  const root = el('section', 'hc-jflat')
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-label', say('journal.flat.label'))
  root.tabIndex = -1
  root.dataset['key'] = 'page'

  const leave = button('hc-jflat-leave', 'leave')
  leave.setAttribute('aria-label', say('journal.flat.leave'))
  leave.title = say('journal.flat.leave')
  leave.append(strokes(MARK.close))
  on(leave, 'click', () => { finishWriting(); actions.leave() })

  const scroll = el('div', 'hc-jflat-scroll')
  const desk = el('div', 'hc-jflat-desk')
  scroll.append(desk)

  /** Where drawers open: over the page, clear of its edges and of the way out. */
  const drawers = el('div', 'hc-jflat-drawers')

  // The one live region, there and empty from the start, so its words are heard.
  const said = el('p', 'hc-jflat-said')
  said.id = `${serial}-said`
  said.setAttribute('role', 'status')
  said.setAttribute('aria-live', 'polite')
  said.setAttribute('aria-atomic', 'true')
  let lastSaid: FlatSaid = { tone: 'none', words: '' }

  // The box written in: one element for as long as the page stands, so a
  // redraw while writing never loses a letter or the caret.
  const box = el('textarea', 'hc-jflat-box')
  box.id = `${serial}-box`
  box.dataset['key'] = 'box'
  box.setAttribute('aria-label', say('journal.flat.sheet.box'))
  box.maxLength = JOURNAL_LIMITS.text
  box.spellcheck = true
  const grow = (): void => { box.style.height = 'auto'; box.style.height = `${box.scrollHeight}px` }
  on(box, 'input', grow)

  root.append(leave, scroll, drawers)

  // ── a press under the pointer is never redrawn away ──────────────────────
  // Between the pointer going down and the click it makes, the thing pressed
  // must still be there: a redraw asked meanwhile waits for the press to end.
  let pressing = false
  let redrawOwed = false
  const afterPress: (() => void)[] = []
  const settle = (): void => {
    if (disposed) return
    pressing = false
    const owed = afterPress.splice(0)
    for (const run of owed) run()
    if (redrawOwed) { redrawOwed = false; render() }
  }
  on(root, 'pointerdown', () => { pressing = true }, { capture: true })
  const win = doc.defaultView
  if (win) {
    const release = (): void => { if (pressing) setTimeout(settle, 0) }
    on(win, 'pointerup', release)
    on(win, 'pointercancel', release)
  }
  /** Run once the press under way (if any) has ended and its click has landed. */
  const later = (run: () => void): void => {
    const guarded = (): void => { if (!disposed) run() }
    if (pressing) afterPress.push(guarded)
    else setTimeout(guarded, 0)
  }

  const sheetOf = (): FlatSheet | null => (view.kind === 'sheet' ? view.sheet : null)

  /** Stop writing, keeping what was written when it differs from what is kept. */
  function finishWriting(): void {
    if (!writing) return
    writing = false
    const sheet = sheetOf()
    const text = box.value
    if (sheet && text !== sheet.text) actions.write?.(text)
    render()
  }

  on(box, 'keydown', event => {
    const key = (event as KeyboardEvent).key
    if (key === 'Escape') { event.preventDefault(); event.stopPropagation(); finishWriting(); focusKey('sheet') }
  })
  on(box, 'focusout', event => {
    const next = (event as FocusEvent).relatedTarget
    if (next instanceof Node && writingArea?.contains(next)) return
    if (!writing) return
    if (!(next instanceof HTMLElement) || !root.contains(next)) {
      // Focus left the page altogether (another window): nothing is lost, it is kept, and the pen stays up.
      const sheet = sheetOf()
      if (sheet && box.value !== sheet.text) actions.write?.(box.value)
      return
    }
    // Focus is going to another control on the page: let it get there (and its press land), then keep
    // the words and draw the sheet again, and give the focus back to that control as it is drawn now.
    const key = next.dataset['key'] ?? ''
    writing = false
    later(() => {
      const sheet = sheetOf()
      if (sheet && box.value !== sheet.text) actions.write?.(box.value)
      render()
      if (key) focusKey(key)
    })
  })

  let writingArea: HTMLElement | null = null

  function focusKey(key: string): boolean {
    const found = keyed(root, key)
    if (!found) return false
    found.focus()
    return doc.activeElement === found
  }

  /** A tag lifting off the sheet and flying back to its drawer: a picture of it, while the line is drawn without it. */
  function flyAway(tag: HTMLElement): void {
    if (stillness(doc)) return
    const box_ = tag.getBoundingClientRect()
    const frame = root.getBoundingClientRect()
    if (!box_.width) return
    const ghost = tag.cloneNode(true) as HTMLElement
    ghost.removeAttribute('data-key')
    ghost.removeAttribute('id')
    ghost.setAttribute('aria-hidden', 'true')
    ghost.tabIndex = -1
    ghost.classList.add('hc-jflat-ghost')
    ghost.style.left = `${box_.left - frame.left}px`
    ghost.style.top = `${box_.top - frame.top}px`
    ghost.style.width = `${box_.width}px`
    root.append(ghost)
    const gone = (): void => ghost.remove()
    ghost.addEventListener('animationend', gone, { once: true })
    setTimeout(gone, MOTION.depth + 120)
  }

  // ── the parts ────────────────────────────────────────────────────────────

  function header(sheet: FlatSheet): HTMLElement {
    const head = el('header', 'hc-jflat-head')
    head.append(el('p', 'hc-jflat-name', sheet.name))
    const row = el('div', 'hc-jflat-title-row')
    const line = sheet.cigar?.line ?? null
    if (lastCigar !== undefined && line !== null && line !== lastCigar) settledAt = now()
    lastCigar = line
    const since = now() - settledAt
    const art = cigarArt({
      ...(sheet.cigar?.wrapper ? { wrapper: sheet.cigar.wrapper } : {}),
      ...(sheet.cigar?.vitola ? { vitola: sheet.cigar.vitola } : {}),
      banded: !!sheet.cigar,
      dropEdge: !sheet.cigar && sheet.editable,
      ...(settledAt && since < MOTION.depth * 2 ? { settling: since } : {}),
    })
    let slot: HTMLElement
    if (sheet.editable && actions.cigar) {
      slot = button('hc-jflat-cigar', 'cigar')
      slot.setAttribute('aria-label', sheet.cigar
        ? say('journal.flat.cigar.change', { cigar: [sheet.cigar.line, ...sheet.cigar.detail].join(', ') })
        : say('journal.flat.cigar.choose'))
      slot.setAttribute('aria-haspopup', 'dialog')
      const press = slot
      bind(press, 'click', () => actions.cigar?.(press))
    } else {
      slot = el('span', 'hc-jflat-cigar')
    }
    slot.append(art)
    const title = el('h1', 'hc-jflat-title', sheet.title)
    title.id = `${serial}-title`
    const balance = el('span', 'hc-jflat-title-balance')
    balance.setAttribute('aria-hidden', 'true')
    row.append(slot, title, balance)
    head.append(row)
    if (sheet.when && sheet.when !== sheet.title) head.append(el('p', 'hc-jflat-when', sheet.when))
    return head
  }

  /** The cigar's name on its band: a narrow paper ring, its ends cut in a swallowtail, a crest on its face. */
  function bandRing(cigar: FlatCigar): HTMLElement {
    const ring = el('span', 'hc-jflat-band-ring')
    ring.append(crestArt(), el('span', 'hc-jflat-band-name', cigar.line))
    return ring
  }

  function band(sheet: FlatSheet): HTMLElement {
    const cigar = sheet.cigar
    const pressable = sheet.editable && !!actions.cigar
    if (!cigar) {
      if (!pressable) return el('p', 'hc-jflat-band-ask is-plain', say('journal.flat.cigar.none'))
      // Before the cigar is known: a quiet question, and the dashed edge on the cigar where its band goes.
      const ask = button('hc-jflat-band-ask', 'band', say('journal.flat.cigar.title'))
      ask.setAttribute('aria-label', say('journal.flat.cigar.choose'))
      ask.setAttribute('aria-haspopup', 'dialog')
      bind(ask, 'click', () => actions.cigar?.(ask))
      return ask
    }
    const holder = pressable ? button('hc-jflat-band', 'band') : el('div', 'hc-jflat-band')
    holder.append(bandRing(cigar))
    if (cigar.detail.length) holder.append(el('span', 'hc-jflat-band-detail', cigar.detail.join(' · ')))
    if (pressable) {
      holder.setAttribute('aria-label', say('journal.flat.cigar.change', { cigar: [cigar.line, ...cigar.detail].join(', ') }))
      holder.setAttribute('aria-haspopup', 'dialog')
      bind(holder, 'click', () => actions.cigar?.(holder))
    }
    return holder
  }

  /** Read what is written on the band into its draft, before the band is drawn again. */
  function harvestBand(): void {
    for (const [field, input] of bandInputs) bandDraft[field] = input.value
  }

  function bandWords(): Record<string, string> {
    harvestBand()
    const written: Record<string, string> = {}
    for (const field of CIGAR_RECORD_FIELDS) {
      const word = String(bandDraft[field] ?? '').replace(/\s+/g, ' ').trim()
      if (word) written[field] = word
    }
    return written
  }

  /** One line written on the band, on its rule: the hand, no box, its hint pencilled faintly. */
  function bandLine(field: CigarField, className: string): HTMLInputElement {
    const input = el('input', `hc-jflat-band-line ${className}`)
    input.type = 'text'
    input.dataset['key'] = `band-${field}`
    input.value = bandDraft[field] ?? ''
    input.autocomplete = 'off'
    input.maxLength = 80
    input.setAttribute('aria-label', say(BAND_WORDS[field]))
    input.placeholder = say(BAND_HINTS[field])
    if (field === 'brand' && bandWrong) {
      input.setAttribute('aria-invalid', 'true')
      input.setAttribute('aria-describedby', `${serial}-band-wrong`)
    }
    bind(input, 'input', () => { bandDraft[field] = input.value })
    bandInputs.set(field, input)
    return input
  }

  function putBandOn(): void {
    const written = bandWords()
    if (!written['brand']) {
      bandWrong = true
      bandBack = false
      render()
      focusKey('band-brand')
      return
    }
    bandWrong = false
    actions.band?.(written as unknown as CigarWords)
  }

  function putBandAway(): void {
    bandWrong = false
    actions.band?.(null)
  }

  /**
   * The band, out to be written on: a wide paper ribbon in a sunk well, gilt
   * along both edges, a crest on its face. The brand is written across the
   * face, line and vitola on the rule under it; wrapper and origin on its
   * back, turned over by a press. A wax seal puts it on the cigar.
   */
  function bandCard(sheet: FlatSheet): HTMLElement {
    if (sheet.band !== bandSource) {
      bandSource = sheet.band
      bandDraft = { ...(sheet.band ?? {}) }
      bandBack = false
    }
    bandInputs.clear()
    const card = el('form', 'hc-jflat-band-card')
    card.noValidate = true
    const caption = el('p', 'hc-jflat-band-caption', say('journal.flat.band.title'))
    caption.id = `${serial}-band-title`
    card.setAttribute('aria-labelledby', caption.id)
    const well = el('div', 'hc-jflat-band-well')
    const ribbon = el('div', `hc-jflat-band-ribbon${bandBack ? ' is-back' : ''}`)
    const sinceTurn = now() - bandTurned
    if (bandTurned && sinceTurn < MOTION.depth) {
      ribbon.classList.add('is-turning')
      ribbon.style.animationDelay = `-${Math.round(sinceTurn)}ms`
    }
    const face = el('div', 'hc-jflat-band-face')
    const back = el('div', 'hc-jflat-band-face is-back')
    face.hidden = bandBack
    back.hidden = !bandBack
    const crest = el('span', 'hc-jflat-band-crest')
    crest.append(crestArt())
    const pair = el('div', 'hc-jflat-band-pair')
    pair.append(bandLine('line', ''), bandLine('vitola', ''))
    face.append(crest, bandLine('brand', 'is-brand'), pair)
    for (const field of BAND_BACK) back.append(bandLine(field, ''))
    ribbon.append(face, back)
    well.append(ribbon)
    card.append(caption, well)
    if (bandWrong) {
      const wrong = el('p', 'hc-jflat-wrong')
      wrong.id = `${serial}-band-wrong`
      wrong.append(strokes(MARK.alert, 'hc-jflat-mark hc-jflat-sign'), el('span', '', say('journal.flat.band.needs')))
      card.append(wrong)
    }
    const acts = el('div', 'hc-jflat-band-acts')
    const turn = button('hc-jflat-quiet', 'band-turn')
    turn.append(strokes(MARK.turn), el('span', '', say(bandBack ? 'journal.flat.band.turnBack' : 'journal.flat.band.turn')))
    bind(turn, 'click', () => {
      harvestBand()
      bandBack = !bandBack
      bandTurned = now()
      render()
      focusKey(bandBack ? `band-${BAND_BACK[0]}` : `band-${BAND_FACE[0]}`)
    })
    const seal = button('hc-jflat-seal', 'band-keep')
    seal.type = 'submit'
    seal.append(sealArt(), el('span', 'hc-jflat-seal-words', say('journal.flat.band.keep')))
    const cancel = button('hc-jflat-quiet', 'band-cancel', say('journal.flat.band.cancel'))
    bind(cancel, 'click', putBandAway)
    acts.append(turn, seal, cancel)
    card.append(acts)
    bind(card, 'submit', event => { event.preventDefault(); putBandOn() })
    bind(card, 'keydown', event => {
      const key = (event as KeyboardEvent).key
      if (key === 'Enter' && (event.target as HTMLElement | null)?.tagName === 'INPUT') {
        event.preventDefault()
        putBandOn()
        return
      }
      if (key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      putBandAway()
    })
    return card
  }

  function sheetWords(sheet: FlatSheet): HTMLElement {
    const area = el('div', 'hc-jflat-writing')
    writingArea = area
    if (writing && sheet.editable) {
      area.append(box)
      // The pen, lifted while it writes: pressed, it is laid down and the words are kept.
      const down = button('hc-jflat-pen is-lifted', 'pen-down')
      down.append(penArt(), el('span', 'hc-jflat-pen-words', say('journal.flat.sheet.done')))
      bind(down, 'click', () => { finishWriting(); focusKey('sheet') })
      area.append(down)
      return area
    }
    const empty = !sheet.text
    if (sheet.editable && actions.write && sheet.wordsHeld) {
      const press = button(`hc-jflat-words${empty ? ' is-empty' : ''}`, 'sheet', empty ? say('journal.flat.sheet.empty') : sheet.text)
      press.setAttribute('aria-label', say('journal.flat.sheet.write'))
      if (!empty) press.setAttribute('aria-describedby', `${serial}-words`)
      bind(press, 'click', () => startWriting())
      area.append(press)
      if (!empty) {
        const reading = el('span', 'hc-jflat-quiet-words', sheet.text)
        reading.id = `${serial}-words`
        area.append(reading)
      }
      // The pen at rest on the sheet's edge: picked up, it writes (the sheet itself is the press for the keys).
      const rest = el('span', 'hc-jflat-pen is-resting')
      rest.setAttribute('aria-hidden', 'true')
      rest.append(penArt())
      bind(rest, 'click', () => startWriting())
      area.append(rest)
    } else if (!empty) {
      area.append(el('div', 'hc-jflat-words', sheet.text))
    }
    if (!sheet.wordsHeld) area.append(el('p', 'hc-jflat-note', say('journal.flat.sheet.unheld')))
    return area
  }

  function startWriting(): void {
    const sheet = sheetOf()
    if (!sheet || !sheet.editable) return
    writing = true
    box.value = sheet.text
    render()
    box.focus()
    grow()
    const end = box.value.length
    try { box.setSelectionRange(end, end) } catch { /* not every box takes a range */ }
  }

  function lines(sheet: FlatSheet): HTMLElement | null {
    if (!sheet.lines.length) return null
    const list = el('ul', 'hc-jflat-lines')
    for (const line of sheet.lines) {
      const canChange = sheet.editable && !!actions.line
      const item = el('li', `hc-jflat-line${canChange ? ' is-pressable' : ''}`)
      let part: HTMLElement
      if (canChange) {
        part = button('hc-jflat-part', `line-${line.word}`)
        part.setAttribute('aria-label', say(line.wheel ? 'journal.flat.line.wheel' : 'journal.flat.line.change', { part: line.part }))
        part.setAttribute('aria-haspopup', 'dialog')
        if (line.wheel) part.append(strokes(MARK.wheel))
        part.append(el('span', '', line.part))
        // The whole line opens its drawer; a tag on it answers its own press.
        const opener = part
        bind(item, 'click', event => {
          const pressed = (event.target as Element | null)?.closest?.('button')
          if (pressed && pressed !== opener) return
          actions.line?.(line.word, opener)
        })
      } else {
        part = el('div', 'hc-jflat-part', line.part)
      }
      const tags = el('ul', 'hc-jflat-tags')
      tags.setAttribute('aria-label', line.part)
      for (const answer of line.answers) {
        const li = el('li', '')
        // A flavour is the wheel's to let go of: its tag is read, and pressing it opens the wheel.
        const canTake = sheet.editable && !!actions.takeOff && !line.wheel
        const tag = canTake ? button('hc-jflat-tag', `off-${line.word}-${answer.stored}`) : el('span', 'hc-jflat-tag')
        if (answer.family) {
          const hue = el('span', 'hc-jflat-hue')
          hue.style.background = flavourHue(answer.family)
          hue.setAttribute('aria-hidden', 'true')
          tag.append(hue)
        }
        tag.append(el('span', '', answer.label))
        if (canTake) {
          tag.setAttribute('aria-label', say('journal.flat.line.off', { answer: answer.label, part: line.part }))
          bind(tag, 'click', () => {
            flyAway(tag)
            actions.takeOff?.(line.word, answer.stored)
          })
        }
        li.append(tag)
        tags.append(li)
      }
      item.append(part, tags)
      list.append(item)
    }
    return list
  }

  function marks(sheet: FlatSheet): HTMLElement | null {
    const ratings = sheet.ratings
    if (!ratings) return null
    const block = el('div', 'hc-jflat-part-block')
    const title = el('h2', 'hc-jflat-block-title', say('journal.flat.ratings.title'))
    title.id = `${serial}-marks`
    block.setAttribute('role', 'group')
    block.setAttribute('aria-labelledby', title.id)
    const can = sheet.editable && !!actions.rate
    let hintId = ''
    if (can) {
      const hint = el('span', 'hc-jflat-quiet-words', say('journal.flat.ratings.hint'))
      hint.id = hintId = `${serial}-marks-hint`
      block.append(hint)
    }
    const list = el('ul', 'hc-jflat-marks')
    const top = JOURNAL_LIMITS.rating
    for (const rating of ratings) {
      const row = el('li', 'hc-jflat-mark-row')
      const name = el('span', 'hc-jflat-mark-name', rating.label)
      name.id = `${serial}-rating-${rating.word}`
      const dabs = el('div', 'hc-jflat-dabs')
      if (can) {
        dabs.setAttribute('role', 'radiogroup')
        dabs.setAttribute('aria-labelledby', name.id)
        dabs.setAttribute('aria-describedby', hintId)
        bind(dabs, 'keydown', event => {
          const key = (event as KeyboardEvent).key
          if (key !== 'Backspace' && key !== 'Delete') return
          event.preventDefault()
          if (rating.mark !== null) actions.rate?.(rating.word, null)
          queueMicrotask(() => focusKey(`rate-${rating.word}-1`))
        })
      }
      for (let mark = 1; mark <= top; mark++) {
        const inked = rating.mark !== null && mark <= rating.mark
        const art = picture('0 0 24 24', `hc-jflat-dab-art${inked ? ' is-inked' : ''}`)
        art.append(inked
          ? shape('path', { d: DABS[(mark - 1) % DABS.length]!, class: 'hc-jflat-ink' })
          : shape('path', { d: PENCIL_RING, class: 'hc-jflat-pencil', transform: `rotate(${mark * 67} 12 12)` }))
        if (can) {
          const dab = button(`hc-jflat-dab${inked ? ' is-inked' : ''}`, `rate-${rating.word}-${mark}`)
          dab.setAttribute('role', 'radio')
          dab.setAttribute('aria-checked', String(rating.mark === mark))
          dab.setAttribute('aria-label', say('journal.flat.rating.mark', { rating: rating.label, mark, top }))
          dab.tabIndex = (rating.mark ?? 1) === mark ? 0 : -1
          dab.append(art)
          // The last dab pressed again lifts off the paper: the mark is one less.
          bind(dab, 'click', () => actions.rate?.(rating.word, rating.mark === mark ? (mark > 1 ? mark - 1 : null) : mark))
          bind(dab, 'keydown', event => {
            const key = (event as KeyboardEvent).key
            const at = rating.mark ?? 0
            const next = key === 'ArrowRight' || key === 'ArrowUp' ? Math.min(top, at + 1)
              : key === 'ArrowLeft' || key === 'ArrowDown' ? Math.max(1, at - 1)
                : key === 'Home' ? 1 : key === 'End' ? top : 0
            if (!next) return
            event.preventDefault()
            if (next !== at) actions.rate?.(rating.word, next)
            queueMicrotask(() => focusKey(`rate-${rating.word}-${next}`))
          })
          dabs.append(dab)
        } else {
          const dab = el('span', `hc-jflat-dab${inked ? ' is-inked' : ''}`)
          dab.setAttribute('aria-hidden', 'true')
          dab.append(art)
          dabs.append(dab)
        }
      }
      row.append(name, dabs)
      if (!can && rating.mark !== null) row.append(el('span', 'hc-jflat-quiet-words', say('journal.flat.rating.mark', { rating: rating.label, mark: rating.mark, top })))
      list.append(row)
    }
    block.append(title, list)
    return block
  }

  function burn(sheet: FlatSheet): HTMLElement | null {
    if (sheet.minutes === undefined) return null
    const minutes = sheet.minutes
    const block = el('div', 'hc-jflat-part-block')
    const title = el('h2', 'hc-jflat-block-title', say('journal.flat.minutes.title'))
    title.id = `${serial}-minutes`
    block.setAttribute('role', 'group')
    block.setAttribute('aria-labelledby', title.id)
    const row = el('div', 'hc-jflat-minutes')
    const wordsOf = (at: number | null): string => (at === null ? say('journal.flat.minutes.none') : say('journal.flat.minutes.count', { count: at }))
    const can = sheet.editable && !!actions.minutes
    const watch = watchArt(minutes)
    const said_ = el('span', 'hc-jflat-minutes-said', wordsOf(minutes))
    if (can) {
      const dial = el('div', 'hc-jflat-watch')
      dial.dataset['key'] = 'minutes-dial'
      dial.tabIndex = 0
      dial.setAttribute('role', 'slider')
      dial.setAttribute('aria-label', say('journal.flat.minutes.dial'))
      dial.setAttribute('aria-valuemin', '0')
      dial.setAttribute('aria-valuemax', String(JOURNAL_LIMITS.minutes))
      dial.setAttribute('aria-valuenow', String(minutes ?? 0))
      dial.setAttribute('aria-valuetext', wordsOf(minutes))
      dial.append(watch.svg)
      const clamp = (at: number): number | null => (at < 1 ? null : Math.min(JOURNAL_LIMITS.minutes, at))
      bind(dial, 'keydown', event => {
        const key = (event as KeyboardEvent).key
        const at = minutes ?? 0
        const next = key === 'ArrowRight' || key === 'ArrowUp' ? at + MINUTES_STEP
          : key === 'ArrowLeft' || key === 'ArrowDown' ? at - MINUTES_STEP
            : key === 'PageUp' ? at + MINUTES_STEP * 3
              : key === 'PageDown' ? at - MINUTES_STEP * 3
                : key === 'Home' || key === 'Backspace' || key === 'Delete' ? 0 : undefined
        if (next === undefined) return
        event.preventDefault()
        const set = clamp(next)
        if (set !== minutes) actions.minutes?.(set)
        queueMicrotask(() => focusKey('minutes-dial'))
      })
      // Turned by dragging round its face: a whole turn is an hour, the hands follow, and it is kept when let go.
      let turning: { readonly id: number; last: number; turned: number; at: number | null } | null = null
      const angleOf = (event: PointerEvent): number => {
        const frame = dial.getBoundingClientRect()
        const cx = frame.left + frame.width / 2
        const cy = frame.top + frame.height * (54 / 92)
        return (Math.atan2(event.clientX - cx, cy - event.clientY) * 180) / Math.PI
      }
      bind(dial, 'pointerdown', event => {
        const press = event as PointerEvent
        if (press.button !== 0) return
        turning = { id: press.pointerId, last: angleOf(press), turned: 0, at: minutes }
        try { dial.setPointerCapture(press.pointerId) } catch { /* a pointer that cannot be held */ }
        dial.classList.add('is-turning')
      })
      bind(dial, 'pointermove', event => {
        const move = event as PointerEvent
        if (!turning || move.pointerId !== turning.id) return
        const angle = angleOf(move)
        let delta = angle - turning.last
        if (delta > 180) delta -= 360
        if (delta < -180) delta += 360
        turning.last = angle
        turning.turned += delta
        // Thirty degrees is five minutes, as the watch's face is marked.
        turning.at = clamp((minutes ?? 0) + Math.round(turning.turned / 30) * MINUTES_STEP)
        watch.set(turning.at)
        said_.textContent = wordsOf(turning.at)
      })
      const letGo = (event: Event): void => {
        const up = event as PointerEvent
        if (!turning || up.pointerId !== turning.id) return
        const at = turning.at
        turning = null
        dial.classList.remove('is-turning')
        if (at !== minutes) actions.minutes?.(at)
      }
      bind(dial, 'pointerup', letGo)
      bind(dial, 'pointercancel', letGo)
      row.append(dial, said_)
      const write = button('hc-jflat-quiet', 'minutes-write')
      write.setAttribute('aria-expanded', String(minutesOpen))
      write.append(strokes(MARK.pen), el('span', '', say('journal.flat.minutes.write')))
      bind(write, 'click', () => { minutesOpen = !minutesOpen; minutesWrong = false; render(); if (minutesOpen) focusKey('minutes-box') })
      row.append(write)
      // The slider says its minutes itself; the figures beside it are for the eye.
      said_.setAttribute('aria-hidden', 'true')
    } else {
      const still = el('span', 'hc-jflat-watch is-still')
      still.append(watch.svg)
      still.setAttribute('aria-hidden', 'true')
      row.append(still, said_)
    }
    block.append(title, row)
    if (can && minutesOpen) {
      // The minutes written by hand, on a short rule beside the watch: Enter keeps them, Escape puts the line away.
      const written = el('div', 'hc-jflat-rule-row')
      const input = el('input', 'hc-jflat-rule-input')
      input.type = 'text'
      input.inputMode = 'numeric'
      input.dataset['key'] = 'minutes-box'
      input.setAttribute('aria-label', say('journal.flat.minutes.box'))
      input.placeholder = say('journal.flat.minutes.box')
      input.value = minutes === null ? '' : String(minutes)
      written.append(input)
      if (minutesWrong) {
        input.setAttribute('aria-invalid', 'true')
        input.setAttribute('aria-describedby', `${serial}-minutes-wrong`)
        const wrong = el('p', 'hc-jflat-wrong')
        wrong.id = `${serial}-minutes-wrong`
        wrong.append(strokes(MARK.alert, 'hc-jflat-mark hc-jflat-sign'), el('span', '', say('journal.flat.minutes.wrong', { max: JOURNAL_LIMITS.minutes })))
        written.append(wrong)
      }
      bind(input, 'keydown', event => {
        const key = (event as KeyboardEvent).key
        if (key === 'Enter') {
          event.preventDefault()
          const typed = typedMinutes(input.value)
          if (typed === null && input.value.trim()) { minutesWrong = true; render(); focusKey('minutes-box'); return }
          minutesOpen = false
          minutesWrong = false
          actions.minutes?.(typed)
          queueMicrotask(() => focusKey('minutes-dial'))
          return
        }
        if (key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        minutesOpen = false
        minutesWrong = false
        render()
        focusKey('minutes-write')
      })
      block.append(written)
    }
    return block
  }

  function shelf(sheet: FlatSheet): HTMLElement | null {
    if (!sheet.editable || !actions.shelf || !sheet.shelf.length) return null
    const aside = el('aside', 'hc-jflat-shelf')
    const title = el('h2', 'hc-jflat-shelf-title', say('journal.flat.shelf.title'))
    title.id = `${serial}-shelf`
    aside.setAttribute('aria-labelledby', title.id)
    const hint = el('p', 'hc-jflat-shelf-hint', say('journal.flat.shelf.hint'))
    hint.id = `${serial}-shelf-hint`
    const ledge = el('div', 'hc-jflat-ledge')
    const tags = el('ul', 'hc-jflat-shelf-tags')
    for (const item of sheet.shelf) {
      const li = el('li', '')
      const tag = button('hc-jflat-tag', `shelf-${item.key}`)
      tag.setAttribute('aria-describedby', hint.id)
      if (item.key.startsWith('aspect:')) tag.setAttribute('aria-haspopup', 'dialog')
      tag.append(el('span', '', item.label))
      bind(tag, 'click', () => actions.shelf?.(item.key, tag))
      li.append(tag)
      tags.append(li)
    }
    ledge.append(tags)
    aside.append(title, hint, ledge)
    return aside
  }

  function stateCard(heading: string | null, words: string, act?: { key: string; label: string; run: () => void }): HTMLElement {
    const card = el('article', 'hc-jflat-sheet hc-jflat-state')
    if (heading) card.append(el('h2', '', heading))
    card.append(el('p', '', words))
    if (act) {
      const press = button('hc-jflat-quiet', act.key, act.label)
      bind(press, 'click', act.run)
      card.append(press)
    }
    return card
  }

  /**
   * No entry on the tile: a fresh sheet lying on the desk, the cigar without
   * its band and the pen beside it, and a word to press the sheet to begin.
   * The whole sheet is the press; a small wax seal marks where.
   */
  function blankSheet(beginning: boolean): HTMLElement {
    const press = button(`hc-jflat-sheet hc-jflat-blank${beginning ? ' is-beginning' : ''}`, 'begin')
    press.setAttribute('aria-label', say('journal.flat.none.begin'))
    const caption = el('span', 'hc-jflat-blank-said', say(beginning ? 'journal.flat.begin.waiting' : 'journal.flat.none.said'))
    caption.id = `${serial}-blank-said`
    press.setAttribute('aria-describedby', caption.id)
    if (beginning) press.setAttribute('aria-disabled', 'true')
    const things = el('span', 'hc-jflat-blank-things')
    things.setAttribute('aria-hidden', 'true')
    things.append(cigarArt({ banded: false, dropEdge: false }), penArt())
    const seal = el('span', 'hc-jflat-blank-seal')
    seal.setAttribute('aria-hidden', 'true')
    seal.append(sealArt())
    press.append(el('span', 'hc-jflat-blank-title', say('journal.flat.none.title')), things, el('span', 'hc-jflat-blank-rules'), caption, seal)
    bind(press, 'click', () => { if (!beginning) actions.begin?.() })
    return press
  }

  // ── drawing ──────────────────────────────────────────────────────────────

  function render(): void {
    if (disposed) return
    const active = doc.activeElement instanceof HTMLElement && root.contains(doc.activeElement) ? doc.activeElement.dataset['key'] ?? '' : ''
    if (bandInputs.size) harvestBand()
    const parts: HTMLElement[] = []
    writingArea = null
    root.setAttribute('aria-busy', view.kind === 'loading' ? 'true' : 'false')
    if (view.kind === 'loading') {
      parts.push(stateCard(null, say('journal.flat.loading')))
    } else if (view.kind === 'none') {
      parts.push(view.canBegin && actions.begin
        ? blankSheet(view.beginning === true)
        : stateCard(say('journal.flat.none.title'), say('journal.flat.none.reading')))
    } else if (view.kind === 'unread') {
      parts.push(stateCard(null, say('journal.flat.unread.said'), actions.retry ? { key: 'retry', label: say('journal.flat.unread.retry'), run: () => actions.retry?.() } : undefined))
    } else {
      const sheet = view.sheet
      if (!sheet.editable) writing = false
      const paper = el('article', 'hc-jflat-sheet')
      paper.setAttribute('aria-labelledby', `${serial}-title`)
      paper.append(header(sheet))
      if (sheet.legacy) paper.append(el('p', 'hc-jflat-legacy', say('journal.flat.legacy.said')))
      if (sheet.band && sheet.editable) paper.append(bandCard(sheet))
      else { bandInputs.clear(); bandSource = undefined; paper.append(band(sheet)) }
      paper.append(sheetWords(sheet))
      const drawn = [lines(sheet), marks(sheet), burn(sheet)].filter((part): part is HTMLElement => !!part)
      paper.append(...drawn)
      if (sheet.photos > 0) paper.append(el('p', 'hc-jflat-photos', say('journal.flat.photos.count', { count: sheet.photos })))
      if (sheet.legacy && actions.begin) {
        const begin = button('hc-jflat-quiet', 'begin')
        begin.append(strokes(MARK.pen), el('span', '', say('journal.flat.none.begin')))
        bind(begin, 'click', () => actions.begin?.())
        paper.append(begin)
      }
      paper.append(said)
      parts.push(paper)
      const ledge = shelf(sheet)
      if (ledge) parts.push(ledge)
    }
    if (view.kind !== 'sheet') parts.push(said)
    desk.replaceChildren(...parts)
    paintSaid()
    if (active) {
      const back = keyed(root, active)
      if (back && back !== doc.activeElement) back.focus()
      else if (!back) root.focus()
    }
  }

  function paintSaid(): void {
    const { tone, words } = lastSaid
    said.className = `hc-jflat-said${tone === 'failed' ? ' is-failed' : ''}`
    const children: Node[] = []
    if (words) {
      if (tone === 'kept') children.push(strokes(MARK.tick, 'hc-jflat-mark hc-jflat-sign'))
      if (tone === 'failed') children.push(strokes(MARK.alert, 'hc-jflat-mark hc-jflat-sign'))
      children.push(el('span', '', words))
      if (tone === 'failed' && lastSaid.again && actions.again) {
        const again = button('hc-jflat-quiet', 'again', say('journal.flat.state.retry'))
        bind(again, 'click', () => actions.again?.())
        children.push(again)
      }
    }
    said.replaceChildren(...children)
  }

  // Escape steps back one level: the box, the band and the minutes' line
  // answer it themselves; otherwise the page is left. A drawer that is out
  // takes Escape first (the mount closes it).
  on(root, 'keydown', event => {
    if ((event as KeyboardEvent).key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    actions.leave()
  })

  render()

  return {
    element: root,
    surface: drawers,
    get writing() { return writing },
    focusKey,
    drawer(out) {
      root.classList.toggle('has-drawer', out)
    },
    update(next) {
      if (disposed) return
      view = next
      if (next.kind === 'sheet' && !next.sheet.band) bandWrong = false
      if (pressing) { redrawOwed = true; return }
      render()
    },
    say(next) {
      if (disposed) return
      lastSaid = next
      paintSaid()
    },
    flush() {
      if (!writing) return
      const sheet = sheetOf()
      writing = false
      if (sheet && box.value !== sheet.text) actions.write?.(box.value)
    },
    focus() {
      for (const key of ['sheet', 'band', 'cigar', 'begin', 'retry']) if (focusKey(key)) return
      root.focus()
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const off of offs.splice(0)) { try { off() } catch { /* already gone */ } }
      root.remove()
    },
  }
}
