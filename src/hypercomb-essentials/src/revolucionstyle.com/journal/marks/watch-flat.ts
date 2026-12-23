// revolucionstyle.com/journal/marks/watch-flat.ts
//
// THE TIMEPIECE, DRAWN FLAT (W3-R15): the burn time on a page, as the room's
// timepiece shows it (decor/artifacts/timepiece), read through the same clock
// (burn-clock.ts). A brass case and bow; the plate's face, its minute track
// marked every five minutes and longest at every tenth part of the dial's
// span; the burn time in figures in a well under the hub (`readout`, `1:15`);
// the small seconds dial at nine; one minute hand that goes round once in the
// dial's span (two hours, as the timepiece comes), where the clock points it
// (`handTurns`).
//
// TURNED BY HAND. Where the page lets it be changed, the watch is a slider:
// dragged round its face, the burn time moves by the minutes the hand swept,
// in steps of five, and is kept when let go (`turnedMinutes`); the keys move
// it a step or three, or set it back (`keyedMinutes`). Reduced motion keeps
// every state and drops every move (marks-style.ts).
//
// PURE DOM. No IoC, no store, no registration. Every colour is the look's.
// What the burn time is called is handed in by the page.

import { LOOK, MATERIAL_TINT } from '../../decor/look/journal-look.js'
import {
  MINUTES_MOST, handTurns, keyedMinutes, readout, spanMinutes, turnedMinutes, type TimepieceSpan,
} from './burn-clock.js'
import { ensureMarksStyle } from './marks-style.js'

const SVG = 'http://www.w3.org/2000/svg'
const MINUTE_MS = 60_000

/** The picture's frame, and where the hands turn about in it. */
const VIEW = { width: 80, height: 92 } as const
export const WATCH_PIVOT = Object.freeze({ x: 40, y: 54 })
const FACE_RADIUS = 28.5

let drawn = 0

const shape = (doc: Document, tag: string, attrs: Record<string, string | number>): SVGElement => {
  const made = doc.createElementNS(SVG, tag) as SVGElement
  for (const [name, value] of Object.entries(attrs)) made.setAttribute(name, String(value))
  return made
}

/** The watch, drawn: its picture, and how to show another burn time on it. */
export interface WatchFace {
  readonly svg: SVGSVGElement
  /** The minute hand's place now, as a part of a turn from twelve. */
  readonly turn: number
  /** The figures in its well now. */
  readonly figures: string
  set(minutes: number | null): void
}

/** The timepiece's face, flat, showing `minutes` (null: untimed, at nought). */
export function watchFace(minutes: number | null, span: TimepieceSpan = 'two-hours', doc: Document = document): WatchFace {
  ensureMarksStyle(doc)
  const id = `hc-marks-w${++drawn}`
  const brass = MATERIAL_TINT.brass
  const { x: cx, y: cy } = WATCH_PIVOT
  const svg = doc.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', `0 0 ${VIEW.width} ${VIEW.height}`)
  svg.setAttribute('class', 'hc-marks-watch-art')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  const defs = shape(doc, 'defs', {})
  const caseFill = shape(doc, 'radialGradient', { id: `${id}-case`, cx: 0.36, cy: 0.3, r: 0.75 })
  caseFill.append(
    shape(doc, 'stop', { offset: 0, 'stop-color': brass.bright }),
    shape(doc, 'stop', { offset: 0.62, 'stop-color': brass.base }),
    shape(doc, 'stop', { offset: 1, 'stop-color': brass.shade }),
  )
  defs.append(caseFill)
  svg.append(
    defs,
    shape(doc, 'ellipse', { cx: cx + 4, cy: 88.5, rx: 30, ry: 2.6, fill: LOOK.shadow, 'fill-opacity': 0.2 }),
    shape(doc, 'circle', { cx, cy: 8, r: 5.4, fill: 'none', stroke: brass.base, 'stroke-width': 2.6 }),
    shape(doc, 'rect', { x: cx - 5, y: 11.5, width: 10, height: 8, rx: 2, fill: `url(#${id}-case)`, stroke: brass.shade, 'stroke-width': 0.6 }),
    shape(doc, 'circle', { cx, cy, r: 33, fill: `url(#${id}-case)` }),
    shape(doc, 'circle', { cx, cy, r: FACE_RADIUS, class: 'hc-marks-watch-face' }),
    shape(doc, 'circle', { cx, cy, r: 26.4, class: 'hc-marks-watch-chapter' }),
  )
  // The minute track: a tick every five minutes, the longest at each twelfth of the span.
  const total = spanMinutes(span)
  const major = total / 12
  for (let minute = 0; minute < total; minute += 5) {
    const turn = (minute / total) * Math.PI * 2
    const long = minute % major === 0
    const from = long ? 21.5 : 23.6
    svg.append(shape(doc, 'line', {
      x1: cx + Math.sin(turn) * from, y1: cy - Math.cos(turn) * from,
      x2: cx + Math.sin(turn) * 26, y2: cy - Math.cos(turn) * 26,
      class: `hc-marks-watch-tick${long ? ' is-major' : ''}`,
    }))
  }
  // Its numerals at twelve, three and six (nine is the seconds dial's): figures, the same in every language.
  for (const [quarter, at] of [[4, 0], [1, 0.25], [2, 0.5]] as const) {
    const turn = at * Math.PI * 2
    const numeral = shape(doc, 'text', { x: cx + Math.sin(turn) * 17.2, y: cy - Math.cos(turn) * 17.2, class: 'hc-marks-watch-numeral' })
    numeral.textContent = String((total / 4) * quarter)
    svg.append(numeral)
  }
  // The small seconds dial at nine.
  const seconds = { x: cx - 13.5, y: cy }
  svg.append(shape(doc, 'circle', { cx: seconds.x, cy: seconds.y, r: 4.6, class: 'hc-marks-watch-seconds' }))
  const secondHand = shape(doc, 'line', { x1: seconds.x, y1: seconds.y + 1, x2: seconds.x, y2: seconds.y - 3.8, class: 'hc-marks-watch-hand', 'stroke-width': 0.6 })
  // The burn time in figures, in a well under the hub.
  const well = shape(doc, 'rect', { x: cx - 10, y: cy + 5.2, width: 20, height: 8.6, rx: 2, class: 'hc-marks-watch-well' })
  const figures = shape(doc, 'text', { x: cx, y: cy + 9.6, class: 'hc-marks-watch-figures' })
  const minute = shape(doc, 'line', { x1: cx, y1: cy + 3, x2: cx, y2: cy - 25, class: 'hc-marks-watch-hand', 'stroke-width': 1.4 })
  // The hand passes under the well, so the figures always read (the timepiece cuts it there).
  svg.append(
    secondHand, minute, well, figures,
    shape(doc, 'circle', { cx, cy, r: 2, fill: brass.shade }),
    shape(doc, 'path', { d: `M${cx - 18} ${cy - 16}a24 24 0 0 1 20-11`, stroke: LOOK.plate, 'stroke-opacity': 0.55, 'stroke-width': 2.2, fill: 'none', 'stroke-linecap': 'round' }),
  )

  let turn = 0
  let printed = ''
  const set = (at: number | null): void => {
    const whole = Math.max(0, Math.min(MINUTES_MOST, at ?? 0))
    const hands = handTurns(whole * MINUTE_MS, span, true)
    turn = hands.minute
    printed = readout(whole)
    minute.setAttribute('transform', `rotate(${turn * 360} ${cx} ${cy})`)
    secondHand.setAttribute('transform', `rotate(${hands.second * 360} ${seconds.x} ${seconds.y})`)
    figures.textContent = printed
  }
  set(minutes)
  return {
    svg,
    get turn() { return turn },
    get figures() { return printed },
    set,
  }
}

/** The watch as a page lays it out. */
export interface WatchDialOptions {
  /** The burn time it shows; null when untimed. */
  readonly minutes: number | null
  readonly span?: TimepieceSpan
  /** What the slider is called, in the reader's language. */
  readonly label: string
  /** The burn time in words ("75 minutes", "Not timed yet"). */
  wordsOf(minutes: number | null): string
  /** Offered when it may be turned: the burn time it was turned to, null for none. */
  readonly onMinutes?: (minutes: number | null) => void
  /** The key the slider carries (`data-key`), so a page can find and focus it across a redraw. */
  readonly key?: string
  /** Focus the slider after a key moved it; by default this one. */
  readonly focusOn?: () => void
  readonly doc?: Document
}

/** The watch on a page: the dial, and its burn time in words beside it. */
export interface WatchDialHandle {
  /** The slider (or, where it cannot be turned, the still picture). */
  readonly dial: HTMLElement
  /** The burn time in words, for the eye (the slider says it itself). */
  readonly said: HTMLElement
  readonly face: WatchFace
}

/**
 * The watch, turned by dragging round its face or by the keys, and the burn
 * time in words beside it. Where it may not be turned it is a still picture.
 */
export function watchDial(options: WatchDialOptions): WatchDialHandle {
  const doc = options.doc ?? document
  const span = options.span ?? 'two-hours'
  const minutes = options.minutes
  const face = watchFace(minutes, span, doc)
  const said = doc.createElement('span')
  said.className = 'hc-marks-watch-said'
  said.textContent = options.wordsOf(minutes)
  const onMinutes = options.onMinutes
  if (!onMinutes) {
    const still = doc.createElement('span')
    still.className = 'hc-marks-watch is-still'
    still.setAttribute('aria-hidden', 'true')
    still.append(face.svg)
    return { dial: still, said, face }
  }
  const dial = doc.createElement('div')
  dial.className = 'hc-marks-watch'
  if (options.key) dial.dataset['key'] = options.key
  dial.tabIndex = 0
  dial.setAttribute('role', 'slider')
  dial.setAttribute('aria-label', options.label)
  dial.setAttribute('aria-valuemin', '0')
  dial.setAttribute('aria-valuemax', String(MINUTES_MOST))
  dial.setAttribute('aria-valuenow', String(minutes ?? 0))
  dial.setAttribute('aria-valuetext', options.wordsOf(minutes))
  dial.append(face.svg)
  // The slider says its minutes itself; the words beside it are for the eye.
  said.setAttribute('aria-hidden', 'true')
  const focusOn = options.focusOn ?? ((): void => dial.focus())

  dial.addEventListener('keydown', event => {
    const next = keyedMinutes(event.key, minutes)
    if (next === undefined) return
    event.preventDefault()
    if (next !== minutes) onMinutes(next)
    queueMicrotask(focusOn)
  })

  // Turned by dragging round its face: the hand follows, and it is kept when let go.
  let turning: { readonly id: number; last: number; turned: number; at: number | null } | null = null
  const angleOf = (event: PointerEvent): number => {
    const frame = dial.getBoundingClientRect()
    const x = frame.left + frame.width * (WATCH_PIVOT.x / VIEW.width)
    const y = frame.top + frame.height * (WATCH_PIVOT.y / VIEW.height)
    return (Math.atan2(event.clientX - x, y - event.clientY) * 180) / Math.PI
  }
  dial.addEventListener('pointerdown', event => {
    if (event.button !== 0) return
    turning = { id: event.pointerId, last: angleOf(event), turned: 0, at: minutes }
    try { dial.setPointerCapture(event.pointerId) } catch { /* a pointer that cannot be held */ }
    dial.classList.add('is-turning')
  })
  dial.addEventListener('pointermove', event => {
    if (!turning || event.pointerId !== turning.id) return
    const angle = angleOf(event)
    let delta = angle - turning.last
    if (delta > 180) delta -= 360
    if (delta < -180) delta += 360
    turning.last = angle
    turning.turned += delta
    turning.at = turnedMinutes(minutes, turning.turned, span)
    face.set(turning.at)
    said.textContent = options.wordsOf(turning.at)
  })
  const letGo = (event: PointerEvent): void => {
    if (!turning || event.pointerId !== turning.id) return
    const at = turning.at
    turning = null
    dial.classList.remove('is-turning')
    if (at !== minutes) onMinutes(at)
  }
  dial.addEventListener('pointerup', letGo)
  dial.addEventListener('pointercancel', letGo)
  return { dial, said, face }
}
