// revolucionstyle.com/journal/flat/flat-journal-page.ts
//
// THE FLAT JOURNAL, DRAWN (W2-18): the entry as one sheet of paper on the
// desk, for anyone who cannot or will not use the 3D scene, and for a
// published door's narrow reading. Every choice is a thing handled, never a
// form's control (art direction, section 1, fourth rule):
//
//   THE HEADER   centred on the sheet's axis: the journal's name, the
//                entry's title, the day; the small cigar hangs off the
//                title's left (D-39). Once the cigar is known it is the
//                cigar artifact itself, its still (flat-journal-stills.ts),
//                as the cigar chosen; until its picture comes, where none
//                can be drawn, and wherever no cigar is known, a stand-in
//                cut from the shared parts: the vitola's one outline in its
//                wrapper's leaf (cigar/cigar-form.ts), wearing the house's
//                two bands (the band part's `houseBandsArt`) once the cigar
//                is known, bare before; while the page asks which cigar it
//                was, its dashed edge where the band goes.
//                Pressed, the drawer of cigars opens.
//   THE BAND     the cigar's name on the maker's band (the band part's
//                `makerBandElement`, in the print its maker always lies in:
//                chosen by the maker, as the band written by hand is)
//                under the header; before the cigar is known, a quiet "which
//                cigar was it?" and a dashed edge on the cigar where its band
//                goes. Written by hand, the band itself lies in a well to be
//                written on: the brand across its cartouche, line and vitola
//                under it, wrapper and origin on its back; the wax mark (the
//                wax part's `makeWaxArt`) puts it on, and it settles onto the
//                cigar.
//   THE SHEET    the words in the hand, on faint rules. Pressed, the sheet is
//                written on at the same size and leading; the pen (its still,
//                or until the still comes its mark drawn lying, at the size
//                and in the place the still takes) lifts while it writes,
//                and is laid down to keep them.
//   THE LINES    one line for each aspect the entry holds: an index tab with
//                its name, and its answers as the kit's paper tags (the tag
//                part, tag-page.ts: its cut, its hole, its hang, a flavour's
//                family printed as its rule). The whole line is pressed to
//                open its drawer (the flavour wheel for flavours); a tag
//                pressed lifts off and flies back to its drawer
//                (`flyTagAway`). A flavour is never taken off here: only the
//                wheel does that.
//   THE MARKS    the room's ratings board drawn flat (journal/marks,
//                W3-R15): five brass-ringed holes a rating, the pegs of
//                the mark drawn up. A press sets a mark, a press on the mark
//                held takes it back, the arrow keys move it, Backspace
//                clears it: the board's own model and words.
//   BURN TIME    the room's timepiece drawn flat, read through its own clock
//                (journal/marks): turned by dragging round its face or by
//                the arrow keys; the minutes written by hand behind a
//                "write the minutes" press, on a short rule.
//   THE PRINTS   the entry's photographs, as prints lying on the sheet, each
//                at the turn its signature gives it (the print, not a count);
//                the count is still what a reader hears, and it stays in
//                sight whenever the pile does not hold every picture.
//   THE SHELF    every part not on the page yet, as a tag with a brass
//                eyelet on a wooden ledge, the cabinet's own wood.
//   THE STAMP    at the sheet's foot, the stamp set out on a page
//                (journal/post/stamp-page.ts, W3-R17): the one way the
//                entry is posted from here, by the stamp's own press. The
//                mount hands it in (`stamp`); the page only gives it its
//                place, and only on a sheet that can be changed.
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
// handed in (`FlatPageView`; the artifacts' stills and the prints as image
// URLs), what a press asks goes out (`FlatPageActions`), and every word is
// asked of `say`. Nothing here is drawn twice: the tag, the wax mark, the
// band and the cigar's outline are the kit's and the cigar's own.

import { BURN_TINT, LOOK, MATERIAL_TINT, MOTION, deepen, soften } from '../../decor/look/journal-look.js'
import { CIGAR_DEFAULT_SHADE, cigarFormOf, cigarHeadLength, cigarLength, cigarPath, cigarRadiusAt, shadeOf } from '../../cigar/cigar-form.js'
import { CIGAR_RECORD_FIELDS, type CigarField, type CigarWords } from '../../cigar/cigar-record.js'
import { BAND_ROOT, HOUSE_BAND_WIDTH, bandPrint, houseBandsArt, makerBandElement } from '../../decor/kit/parts/band/band.js'
import { LIE, lie } from '../../decor/kit/parts/lie.js'
import { TAG_WORDS_CLASS, dressTag, flyTagAway, handleTag } from '../../decor/kit/parts/tag/tag-page.js'
import { makeWaxArt } from '../../decor/kit/parts/wax/wax-page.js'
import { JOURNAL_LIMITS } from '../entry/journal-document.js'
import { typedMinutes } from '../marks/burn-clock.js'
import { markRow, marksHint } from '../marks/marks-flat.js'
import { watchDial } from '../marks/watch-flat.js'
import type { FlatCigar, FlatLine, FlatRating, FlatShelfItem } from './flat-journal-model.js'
import type { FlatStillPictures } from './flat-journal-stills.js'
import { ensureFlatJournalStyle } from './flat-journal-style.js'
import { flatWord, type FlatSay } from './flat-journal-words.js'
import { dressFlavourTag } from '../../wheel/flavour-tag.js'
import { WHEEL_GROUND } from '../../wheel/flavour-wheel-hold.js'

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
  /** How many pictures the entry holds: what a reader hears. */
  readonly photos: number
  /** The prints laid on the sheet: those of its pictures held here, each by
   *  its signature (how it lies) and an image URL. */
  readonly prints?: readonly FlatPrint[]
  /** The artifacts' own pictures, where they have been taken. */
  readonly stills?: FlatStillPictures
  readonly shelf: readonly FlatShelfItem[]
  /** Whether anything on it may be changed here. */
  readonly editable: boolean
  /** A page from before entries had a place: shown as kept, with a note. */
  readonly legacy?: boolean
  /** The band is out to be written on, with these words on it. */
  readonly band?: Partial<CigarWords> | null
}

/** One print on the sheet: the picture's signature, and an image URL for it. */
export interface FlatPrint {
  readonly sig: string
  readonly url: string
}

/** The most prints laid on the sheet: a small pile, the count in sight under it when there are more. */
export const FLAT_PRINTS_LAID = 3

export type FlatPageView =
  | { readonly kind: 'loading' }
  | { readonly kind: 'none'; readonly canBegin: boolean; readonly beginning?: boolean; readonly stills?: FlatStillPictures }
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
  /** Set the stamp out at the sheet's foot (journal/post/stamp-page.ts, W3-R17), or take it away (null). It is
   *  shown only on a sheet that can be changed here; the element is the caller's, kept across every redraw. */
  stamp(element: HTMLElement | null): void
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

/** The stand-in's picture: the cigar lies along it, its foot at the left and its head at the right. */
const STAND_IN = Object.freeze({ wide: 120, tall: 36, foot: 3, long: 113, ash: 0.085 })

/**
 * The cigar until its own picture comes, or where none can be drawn, cut
 * from the shared parts and nothing of its own: the vitola's one outline
 * (cigar/cigar-form.ts `cigarPath`, lit, its ash at the foot) in its
 * wrapper's leaf (`shadeOf`, the look's leaf tints), shaded round with the
 * window at the upper left, and the house's two bands near the head as the
 * band part lays them (`houseBandsArt`, at the label's own widths). Its
 * contact shadow falls under it. Decoration only: the title and the band say
 * what it is.
 */
function cigarStandIn(drawn: CigarDrawn): SVGSVGElement {
  const id = `hc-jflat-c${++drawings}`
  const svg = picture(`0 0 ${STAND_IN.wide} ${STAND_IN.tall}`, 'hc-jflat-cigar-art')
  const vitola = cigarFormOf(drawn.vitola).vitola
  const leaf = MATERIAL_TINT.leaf[shadeOf(drawn.wrapper) ?? CIGAR_DEFAULT_SHADE]
  const perInch = STAND_IN.long / cigarLength(vitola, 1)
  const whole = cigarLength(vitola, perInch)
  const ash = whole * STAND_IN.ash
  const yc = STAND_IN.tall / 2 - 1
  const burn = STAND_IN.foot + ash
  const head = STAND_IN.foot + whole
  const unit = perInch / 2.54
  const radiusAt = (fromHead: number): number => cigarRadiusAt(vitola, fromHead, perInch)
  const footR = radiusAt(whole - ash)
  const defs = shape('defs', {})
  defs.append(
    gradient(`${id}-roll`, [[0, soften(leaf, 0.28)], [0.32, leaf], [0.72, deepen(leaf, 0.12)], [1, deepen(leaf, 0.34)]]),
    gradient(`${id}-ash`, [[0, BURN_TINT.ash.pale], [0.6, BURN_TINT.ash.mid], [1, BURN_TINT.ash.char]]),
  )
  svg.append(
    defs,
    shape('ellipse', { cx: STAND_IN.foot + whole / 2, cy: yc + footR + 2.6, rx: whole / 2, ry: 2.2, fill: LOOK.shadow, 'fill-opacity': 0.2 }),
    shape('path', { d: cigarPath(vitola, { x0: burn, yc, perInch }, { until: whole - ash }), fill: `url(#${id}-roll)` }),
    // The window's light along the top of the roll.
    shape('rect', { x: burn + 1.5, y: yc - footR * 0.72, width: Math.max(0, whole - ash - cigarHeadLength(vitola, perInch) - 3), height: Math.max(1, footR * 0.22), rx: 0.8, fill: LOOK.plate, 'fill-opacity': 0.24 }),
    // A short ash at the foot, and the ember where it meets the leaf.
    shape('rect', { x: STAND_IN.foot, y: yc - footR * 0.94, width: ash + 0.6, height: footR * 1.88, rx: Math.min(2.6, footR * 0.4), fill: `url(#${id}-ash)` }),
    shape('rect', { x: burn - 0.4, y: yc - footR, width: 1.4, height: footR * 2, fill: BURN_TINT.ember.glow, 'fill-opacity': 0.85 }),
  )
  // The bands lie a little below the cap, at the label's own widths.
  const wide = (HOUSE_BAND_WIDTH.second + HOUSE_BAND_WIDTH.gap + HOUSE_BAND_WIDTH.hive) * unit
  const fromHead = cigarHeadLength(vitola, perInch) + 0.35 * unit
  const at = head - fromHead - wide
  const r = radiusAt(fromHead + wide / 2)
  if (drawn.banded) {
    const bands = shape('g', { class: `hc-jflat-cigar-bands${drawn.settling !== undefined ? ' is-settling' : ''}` }) as SVGGElement
    if (drawn.settling !== undefined) bands.style.animationDelay = `-${Math.round(drawn.settling)}ms`
    bands.append(houseBandsArt({ x: at, top: yc - r, tall: r * 2, unit, id: `${id}-band` }).node)
    svg.append(bands)
  } else if (drawn.dropEdge) {
    svg.append(shape('rect', { x: at, y: yc - r - 0.8, width: wide, height: r * 2 + 1.6, rx: 1.4, fill: 'none', stroke: LOOK.gilt, 'stroke-width': 1, 'stroke-dasharray': '2.2 1.6' }))
  }
  return svg
}

/** An artifact's own picture, laid on the page: decoration, the page's words say what it is. */
function stillPicture(url: string, className: string): HTMLImageElement {
  const image = document.createElement('img')
  image.className = className
  image.src = url
  image.alt = ''
  image.setAttribute('aria-hidden', 'true')
  image.decoding = 'async'
  image.draggable = false
  return image
}

/**
 * The pen's mark drawn lying, in the place and at the size its picture takes
 * (the still's card, flat-journal-stills.ts `FLAT_STILL_CARD`): the page's
 * own line marks (a nib, its grip, the barrel, the capped end and its clip)
 * with a wash of the same ink, turned as a pen lies on a sheet, its shadow
 * under it. A pencilled outline of where the pen lies, never the pen itself:
 * no material and no colour but the ink the page writes in.
 */
const PEN_LYING = Object.freeze({
  view: '0 0 48 24',
  turn: 'rotate(-8 24 12)',
  body: ['M4.5 12L10 10.1v3.8Z', 'M10 10.2h4.6v3.6H10Z', 'M14.6 9.2H31v5.6H14.6Z', 'M31 8.8h10.4a2.6 3.2 0 0 1 0 6.4H31Z'],
  lines: ['M6.4 12H10', 'M32.6 8.8v6.4', 'M34.2 8.8V7.3h7.6a1.3 1.3 0 0 1 1.3 1.3'],
})

function penLying(): SVGSVGElement {
  const svg = picture(PEN_LYING.view, 'hc-jflat-mark hc-jflat-pen-art is-lying')
  const pen = shape('g', { transform: PEN_LYING.turn })
  pen.append(shape('ellipse', { cx: 24.5, cy: 16.6, rx: 19.5, ry: 1.3, fill: LOOK.shadow, 'fill-opacity': 0.16, stroke: 'none' }))
  for (const d of PEN_LYING.body) pen.append(shape('path', { d, fill: 'currentColor', 'fill-opacity': 0.12 }))
  for (const d of PEN_LYING.lines) pen.append(shape('path', { d }))
  svg.append(pen)
  return svg
}

/** The pen: its own picture where it has been taken, else its mark drawn lying where the picture goes. */
const penPicture = (stills: FlatStillPictures | undefined): Element =>
  stills?.pen ? stillPicture(stills.pen, 'hc-jflat-pen-art is-still') : penLying()

/**
 * The cigar: its own picture where it has been taken and the cigar is known,
 * else the stand-in. Wherever no cigar is known (a blank sheet, a sheet that
 * names none, the page asking which cigar it was) the stand-in stays, bare: a
 * picture would show a band nobody chose. Asking, its dashed edge says where
 * the band goes.
 */
const cigarPicture = (stills: FlatStillPictures | undefined, drawn: CigarDrawn): Element =>
  stills?.cigar && drawn.banded && !drawn.dropEdge ? stillPicture(stills.cigar, 'hc-jflat-cigar-art is-still') : cigarStandIn(drawn)

/** The wax mark that seals: the wax part's own, run round its die. */
const waxMark = (): SVGSVGElement => makeWaxArt({}, { spread: true, className: 'hc-jflat-seal-art' })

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
  // Set aside under the flavour wheel while it is up over the page.
  root.setAttribute(WHEEL_GROUND, '')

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
  /** Where a tag taken back flies off (the tag part's `flyTagAway`): over the page, pressing nothing. */
  const flights = el('div', 'hc-jflat-ghosts')
  flights.setAttribute('aria-hidden', 'true')

  // The one live region, there and empty from the start, so its words are heard.
  const said = el('p', 'hc-jflat-said')
  said.id = `${serial}-said`
  said.setAttribute('role', 'status')
  said.setAttribute('aria-live', 'polite')
  said.setAttribute('aria-atomic', 'true')
  let lastSaid: FlatSaid = { tone: 'none', words: '' }

  // Where the stamp stands (W3-R17): at the sheet's foot, where a letter is sealed. One element for as long as
  // the page stands, so a redraw never loses the card's state or the focus on it.
  const stampAt = el('div', 'hc-jflat-stamp')
  stampAt.dataset['key'] = 'stamp-at'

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

  root.append(leave, scroll, drawers, flights)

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

  // ── the parts ────────────────────────────────────────────────────────────

  function header(sheet: FlatSheet): HTMLElement {
    const head = el('header', 'hc-jflat-head')
    head.append(el('p', 'hc-jflat-name', sheet.name))
    const row = el('div', 'hc-jflat-title-row')
    const line = sheet.cigar?.line ?? null
    if (lastCigar !== undefined && line !== null && line !== lastCigar) settledAt = now()
    lastCigar = line
    const since = now() - settledAt
    const art = cigarPicture(sheet.stills, {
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

  /**
   * The cigar's name on its maker's band (the band part's), in the print its
   * maker always lies in: chosen by the maker, as the band written by hand
   * and the brand drawer choose it, never by the whole line, so a maker's
   * torpedo and robusto lie in one print and a band put on keeps its print.
   */
  function bandRing(cigar: FlatCigar): HTMLElement {
    return makerBandElement(
      { print: bandPrint(cigar.brand ?? cigar.line), tag: 'span', className: 'hc-jflat-band-ring' },
      el('span', `${BAND_ROOT}-name hc-jflat-band-name`, cigar.line),
    )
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
   * The band, out to be written on: the maker's band (the band part's), in a
   * sunk well, in the print of the maker written on it (cream while it is
   * blank). The brand is written across its cartouche, line and vitola on
   * the rule under it; wrapper and origin on its back, turned over by a
   * press. The wax mark puts it on the cigar.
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
    const print = bandPrint(String(bandDraft.brand ?? ''))
    const pair = el('div', 'hc-jflat-band-pair')
    pair.append(bandLine('line', ''), bandLine('vitola', ''))
    const face = makerBandElement({ print, className: 'hc-jflat-band-face' }, bandLine('brand', 'is-brand'), pair)
    const back = makerBandElement({ print, className: 'hc-jflat-band-face is-back' }, ...BAND_BACK.map(field => bandLine(field, '')))
    face.hidden = bandBack
    back.hidden = !bandBack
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
    seal.append(waxMark(), el('span', 'hc-jflat-seal-words', say('journal.flat.band.keep')))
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
      down.append(penPicture(sheet.stills), el('span', 'hc-jflat-pen-words', say('journal.flat.sheet.done')))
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
      rest.append(penPicture(sheet.stills))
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
        // The kit's tag, its words in the loud ink. A flavour is the wheel's own tag (wheel/flavour-tag.ts):
        // the same tag it is shown as on the post page and the wall, its family printed as its rule.
        if (line.wheel) dressFlavourTag(tag, answer.stored)
        else dressTag(tag, { words: answer.label, mark: 'hole' })
        tag.append(el('span', TAG_WORDS_CLASS, answer.label))
        if (canTake) {
          tag.setAttribute('aria-label', say('journal.flat.line.off', { answer: answer.label, part: line.part }))
          handleTag(tag)
          bind(tag, 'click', () => {
            void flyTagAway(tag, flights)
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
      // How to mark, in the board's own words (journal/marks), said once for every row.
      const hint = el('span', 'hc-jflat-quiet-words', marksHint(say))
      hint.id = hintId = `${serial}-marks-hint`
      block.append(hint)
    }
    // The board's rows, drawn flat (journal/marks/marks-flat.ts): the same model and the same words as the room's.
    const list = el('ul', 'hc-jflat-marks')
    for (const rating of ratings) {
      const item = el('li', 'hc-jflat-mark-row')
      const row = markRow({
        word: rating.word,
        name: rating.label,
        mark: rating.mark ?? 0,
        say,
        nameId: `${serial}-rating-${rating.word}`,
        ...(hintId ? { describedBy: hintId } : {}),
        ...(can ? {
          onMark: (next: number) => actions.rate?.(rating.word, next || null),
          keyOf: (mark: number) => `rate-${rating.word}-${mark}`,
          focusOn: (mark: number) => { focusKey(`rate-${rating.word}-${mark}`) },
        } : {}),
      })
      item.append(row.element)
      list.append(item)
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
    // The timepiece drawn flat (journal/marks/watch-flat.ts), read through the room's own clock.
    const watch = watchDial({
      minutes,
      label: say('journal.flat.minutes.dial'),
      wordsOf,
      key: 'minutes-dial',
      focusOn: () => { focusKey('minutes-dial') },
      ...(can ? { onMinutes: (at: number | null) => actions.minutes?.(at) } : {}),
    })
    row.append(watch.dial, watch.said)
    if (can) {
      const write = button('hc-jflat-quiet', 'minutes-write')
      write.setAttribute('aria-expanded', String(minutesOpen))
      write.append(strokes(MARK.pen), el('span', '', say('journal.flat.minutes.write')))
      bind(write, 'click', () => { minutesOpen = !minutesOpen; minutesWrong = false; render(); if (minutesOpen) focusKey('minutes-box') })
      row.append(write)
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
      // Waiting on the wood: the kit's tag with a brass eyelet.
      dressTag(tag, { words: item.label, mark: 'eyelet' })
      tag.append(el('span', TAG_WORDS_CLASS, item.label))
      handleTag(tag)
      bind(tag, 'click', () => actions.shelf?.(item.key, tag))
      li.append(tag)
      tags.append(li)
    }
    ledge.append(tags)
    aside.append(title, hint, ledge)
    return aside
  }

  /**
   * The entry's photographs as prints lying on the sheet, each at the turn
   * its signature gives it (the kit's `lie`, as a print on a table lies), the
   * first on top. What a reader hears is the count, as it always was. Where
   * the pile holds every picture the count is theirs to hear and the eye sees
   * the prints; where it does not (more than a pile holds, or some not held
   * here), the count stays in sight under the pile: nothing is silently cut.
   */
  function prints(sheet: FlatSheet): HTMLElement {
    const count = el('p', 'hc-jflat-photos', say('journal.flat.photos.count', { count: sheet.photos }))
    const laid = (sheet.prints ?? []).slice(0, FLAT_PRINTS_LAID)
    if (!laid.length) return count
    const block = el('div', 'hc-jflat-prints-block')
    const pile = el('div', 'hc-jflat-prints')
    pile.setAttribute('aria-hidden', 'true')
    laid.forEach((one, index) => {
      const print = el('span', 'hc-jflat-print')
      const { turn, nudge } = lie(one.sig, LIE.table)
      print.style.setProperty('--hc-jflat-lie', `${turn}deg`)
      print.style.setProperty('--hc-jflat-nudge', `${nudge}rem`)
      print.style.zIndex = String(laid.length - index)
      print.append(stillPicture(one.url, 'hc-jflat-print-picture'))
      pile.append(print)
    })
    if (laid.length >= sheet.photos) count.classList.add('is-heard')
    block.append(pile, count)
    return block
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
   * its band (the stand-in: no cigar is known) and the pen beside it, and a
   * word to press the sheet to begin.
   * The whole sheet is the press; a small wax seal marks where.
   */
  function blankSheet(beginning: boolean, stills: FlatStillPictures | undefined): HTMLElement {
    const press = button(`hc-jflat-sheet hc-jflat-blank${beginning ? ' is-beginning' : ''}`, 'begin')
    press.setAttribute('aria-label', say('journal.flat.none.begin'))
    const caption = el('span', 'hc-jflat-blank-said', say(beginning ? 'journal.flat.begin.waiting' : 'journal.flat.none.said'))
    caption.id = `${serial}-blank-said`
    press.setAttribute('aria-describedby', caption.id)
    if (beginning) press.setAttribute('aria-disabled', 'true')
    const things = el('span', 'hc-jflat-blank-things')
    things.setAttribute('aria-hidden', 'true')
    things.append(cigarPicture(stills, { banded: false, dropEdge: false }), penPicture(stills))
    const seal = el('span', 'hc-jflat-blank-seal')
    seal.setAttribute('aria-hidden', 'true')
    seal.append(waxMark())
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
        ? blankSheet(view.beginning === true, view.stills)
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
      if (sheet.photos > 0) paper.append(prints(sheet))
      if (sheet.legacy && actions.begin) {
        const begin = button('hc-jflat-quiet', 'begin')
        begin.append(strokes(MARK.pen), el('span', '', say('journal.flat.none.begin')))
        bind(begin, 'click', () => actions.begin?.())
        paper.append(begin)
      }
      paper.append(said)
      // The stamp, at the very foot: the one way the entry is posted from this page (the stamp's own press).
      // After the page's own line, so what a change came to is said first, and the stamp says what it did.
      if (sheet.editable && !sheet.legacy && stampAt.firstChild) paper.append(stampAt)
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
    stamp(element) {
      if (disposed) return
      if (element) { if (stampAt.firstChild !== element) stampAt.replaceChildren(element) } else stampAt.replaceChildren()
      if (pressing) { redrawOwed = true; return }
      render()
    },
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
