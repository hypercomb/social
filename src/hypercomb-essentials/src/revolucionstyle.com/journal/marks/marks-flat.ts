// revolucionstyle.com/journal/marks/marks-flat.ts
//
// THE RATINGS BOARD, DRAWN FLAT (W3-R15): one row of the board's marks on a
// page, for the flat journal and the phone's post page. The same board the
// room shows (decor/artifacts/ratings), its model shared (rating-marks.ts):
// five brass-ringed holes along a strip of pale maple, a peg in every hole,
// the first four drawn up for a mark of four. The page says which row, which
// mark, and what a press asks; this file draws it and handles it.
//
// HANDLED, NOT FILLED IN. A press on a hole sets that mark; a press on the
// mark the row holds takes it back (`pressedMark`), as on the board. Under
// the pointer the pegs a press would raise lean up and those it would sink
// dip, so what a press will do is seen before it is done. The keys work the
// row (`keyedMark`): arrows a mark more or less, Home and End the first and
// last, Backspace or Delete none. Each hole is a radio of the row's group,
// with its words ("Burn: 4 of 5", the board's), and the group's one stop in
// the tab order is the hole of its mark. Reduced motion keeps every state and
// drops every move (marks-style.ts).
//
// A ROW NOBODY MAY PRESS shows its pegs to the eye and its mark in words to a
// screen reader.
//
// PURE DOM. No IoC, no store, no EffectBus, no registration. Every colour is
// the look's.

import { MATERIAL_TINT, LOOK } from '../../decor/look/journal-look.js'
import { RATING_MARKS, keyedMark, pressedMark } from './rating-marks.js'
import { ensureMarksStyle } from './marks-style.js'
import { markSaying, marksWord, type MarksSay } from './marks-words.js'

const SVG = 'http://www.w3.org/2000/svg'

let drawn = 0

const shape = (doc: Document, tag: string, attrs: Record<string, string | number>): SVGElement => {
  const made = doc.createElementNS(SVG, tag) as SVGElement
  for (const [name, value] of Object.entries(attrs)) made.setAttribute(name, String(value))
  return made
}

/**
 * One hole of the board: its bore, its brass ring, and the turned peg that
 * stands in it, with the short shadow it throws when drawn up. Decoration
 * only: the hole's words say what it is.
 */
export function holeArt(doc: Document = document): SVGSVGElement {
  const id = `hc-marks-h${++drawn}`
  const brass = MATERIAL_TINT.brass
  const svg = doc.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'hc-marks-art')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  const defs = shape(doc, 'defs', {})
  const ring = shape(doc, 'linearGradient', { id: `${id}-ring`, x1: 0, y1: 0, x2: 1, y2: 1 })
  ring.append(
    shape(doc, 'stop', { offset: 0, 'stop-color': brass.bright }),
    shape(doc, 'stop', { offset: 0.55, 'stop-color': brass.base }),
    shape(doc, 'stop', { offset: 1, 'stop-color': brass.shade }),
  )
  const head = shape(doc, 'radialGradient', { id: `${id}-head`, cx: 0.36, cy: 0.32, r: 0.72 })
  head.append(
    shape(doc, 'stop', { offset: 0, 'stop-color': brass.bright }),
    shape(doc, 'stop', { offset: 0.6, 'stop-color': brass.base }),
    shape(doc, 'stop', { offset: 1, 'stop-color': brass.shade }),
  )
  defs.append(ring, head)
  const peg = shape(doc, 'g', { class: 'hc-marks-peg' })
  peg.append(
    shape(doc, 'circle', { cx: 12, cy: 12, r: 4.6, fill: `url(#${id}-head)` }),
    shape(doc, 'circle', { cx: 12, cy: 12, r: 2.6, fill: 'none', stroke: brass.shade, 'stroke-opacity': 0.5, 'stroke-width': 0.5 }),
    shape(doc, 'ellipse', { cx: 10.4, cy: 10.2, rx: 1.6, ry: 0.9, fill: LOOK.plate, 'fill-opacity': 0.5, transform: 'rotate(-30 10.4 10.2)' }),
  )
  svg.append(
    defs,
    shape(doc, 'circle', { cx: 12, cy: 12, r: 6.4, class: 'hc-marks-bore' }),
    shape(doc, 'circle', { cx: 12, cy: 12, r: 7.1, class: 'hc-marks-ring', stroke: `url(#${id}-ring)` }),
    shape(doc, 'ellipse', { cx: 12, cy: 12, rx: 4.8, ry: 4.4, class: 'hc-marks-cast' }),
    peg,
  )
  return svg
}

/** Show `mark` on holes in order: the first `mark` drawn up. */
const raise = (holes: readonly HTMLElement[], mark: number): void => {
  holes.forEach((hole, at) => hole.classList.toggle('is-up', at + 1 <= mark))
}

/**
 * The holes of a row, drawn to be looked at only: no press, no words (the row
 * says them). `small` draws them as a card's figures, below the touch size.
 */
export function markPegs(mark: number, options: { readonly small?: boolean; readonly doc?: Document } = {}): HTMLElement {
  const doc = options.doc ?? document
  ensureMarksStyle(doc)
  const holes = doc.createElement('span')
  holes.className = `hc-marks-holes${options.small ? ' is-small' : ''}`
  holes.setAttribute('aria-hidden', 'true')
  const each: HTMLElement[] = []
  for (let at = 1; at <= RATING_MARKS; at++) {
    const hole = doc.createElement('span')
    hole.className = 'hc-marks-hole'
    hole.append(holeArt(doc))
    each.push(hole)
    holes.append(hole)
  }
  raise(each, mark)
  return holes
}

/** One row of marks, as a page asks for it. */
export interface MarkRowOptions {
  /** The rating word. */
  readonly word: string
  /** What the row is called, in the reader's language (`markName`). */
  readonly name: string
  /** The mark it holds, 0 for none. */
  readonly mark: number
  /** How the page says a word. */
  readonly say?: MarksSay
  /** Offered when the row may be marked: told the next mark, 0 for none. */
  readonly onMark?: (next: number) => void
  /** The key each hole carries (`data-key`), by its mark, so a page can find and focus it across a redraw. */
  readonly keyOf?: (mark: number) => string
  /** Focus the hole of a mark after a key moved it; by default the row's own. */
  readonly focusOn?: (mark: number) => void
  /** The id the row's name is given, for the group to be labelled by. */
  readonly nameId?: string
  /** The id of what explains how to mark. */
  readonly describedBy?: string
  readonly doc?: Document
}

/** A row of marks, drawn. */
export interface MarkRowHandle {
  readonly element: HTMLElement
  /** Its five holes, in order: buttons where it may be marked. */
  readonly holes: readonly HTMLElement[]
  /** The mark it shows now. */
  readonly mark: number
  /** Show another mark, without drawing it again. */
  set(mark: number): void
}

/**
 * One row of the board on a page: its name, its five holes, and (where it
 * cannot be pressed) its mark in words for a screen reader.
 */
export function markRow(options: MarkRowOptions): MarkRowHandle {
  const doc = options.doc ?? document
  ensureMarksStyle(doc)
  const { word, name, say } = options
  const can = !!options.onMark
  let held = Math.max(0, Math.min(RATING_MARKS, Math.round(options.mark) || 0))

  const row = doc.createElement('div')
  row.className = 'hc-marks-row'
  row.dataset['rating'] = word
  const label = doc.createElement('span')
  label.className = 'hc-marks-name'
  label.textContent = name
  if (options.nameId) label.id = options.nameId
  const holesBox = doc.createElement('div')
  holesBox.className = 'hc-marks-holes'
  const holes: HTMLElement[] = []
  const said = doc.createElement('span')
  said.className = 'hc-marks-quiet'

  const focusOn = options.focusOn ?? ((mark: number): void => { holes[Math.max(1, mark) - 1]?.focus() })

  /** Lean the pegs a press on `pressed` would raise, dip those it would sink; none for 0. */
  const preview = (pressed: number): void => {
    const next = pressed ? pressedMark(held, pressed) : held
    holes.forEach((hole, at) => {
      const mark = at + 1
      hole.classList.toggle('is-leaning', !!pressed && mark <= next && mark > held)
      hole.classList.toggle('is-dipping', !!pressed && mark > next && mark <= held)
    })
  }

  const paint = (): void => {
    raise(holes, held)
    if (can) {
      holes.forEach((hole, at) => {
        hole.setAttribute('aria-checked', String(held === at + 1))
        ;(hole as HTMLButtonElement).tabIndex = (held || 1) === at + 1 ? 0 : -1
      })
    } else {
      said.textContent = markSaying(name, held, say)
    }
  }

  if (can) {
    holesBox.setAttribute('role', 'radiogroup')
    if (options.nameId) holesBox.setAttribute('aria-labelledby', options.nameId)
    else holesBox.setAttribute('aria-label', name)
    if (options.describedBy) holesBox.setAttribute('aria-describedby', options.describedBy)
    holesBox.addEventListener('pointerleave', () => preview(0))
  } else {
    holesBox.setAttribute('aria-hidden', 'true')
  }

  for (let mark = 1; mark <= RATING_MARKS; mark++) {
    const hole = can ? doc.createElement('button') : doc.createElement('span')
    hole.className = 'hc-marks-hole'
    hole.append(holeArt(doc))
    if (can) {
      const button = hole as HTMLButtonElement
      button.type = 'button'
      button.setAttribute('role', 'radio')
      button.setAttribute('aria-label', markSaying(name, mark, say))
      button.dataset['rating'] = word
      button.dataset['mark'] = String(mark)
      const key = options.keyOf?.(mark)
      if (key) button.dataset['key'] = key
      button.addEventListener('pointerenter', () => preview(mark))
      button.addEventListener('focus', () => preview(0))
      button.addEventListener('click', () => {
        const next = pressedMark(held, mark)
        preview(0)
        options.onMark?.(next)
      })
      button.addEventListener('keydown', event => {
        const next = keyedMark(event.key, held)
        if (next === undefined) return
        event.preventDefault()
        if (next !== held) options.onMark?.(next)
        queueMicrotask(() => focusOn(next || 1))
      })
    }
    holes.push(hole)
    holesBox.append(hole)
  }

  row.append(label, holesBox)
  if (!can) row.append(said)
  paint()

  return {
    element: row,
    holes,
    get mark() { return held },
    set(mark: number) {
      held = Math.max(0, Math.min(RATING_MARKS, Math.round(mark) || 0))
      paint()
    },
  }
}

/** How to mark a row, said once beside the rows: the board's own words, and the keys. */
export const marksHint = (say?: MarksSay): string =>
  `${marksWord('journal.marks.hint', say)} ${marksWord('journal.marks.keys', say)}`
