// revolucionstyle.com/decor/scene/writing/writing-aids.ts
//
// THE WRITING BOX'S AIDS (D-45, jwize 2026-12-21: "when you go into the text
// editor it should be full screen and show some icons to the left to click to
// add things ... and intellisense to add those as well so the person who
// wants to live in there can smoothly do everything"; "you click them to add
// items and you order them as you wish").
//
// While the pen is down the sheet fills the screen (writing-desk.ts), and
// beside it stand:
//
//   THE RAIL, down the leading edge: one button for each thing in the room
//   that tells the page something (an aspect, kit/decor.ts `DecorAspect`):
//   its picture and its word. A press goes to that part's line, opening one
//   where the caret is if the page has none, and its answers are offered.
//   At its foot, always in sight: move the line up, move it down, and done;
//   and between them, where the room says its word for it, THIRDS (D-55):
//   the first press writes the three headings a smoke is told in thirds
//   under and goes under the first, each press after goes under the next.
//   What is offered then follows the third the caret is in. A heading the
//   button wrote that still has nothing under it is taken out again when
//   the pen is put down; a heading the person wrote is never touched.
//
//   WHAT IS OFFERED, a list of rows under the line being written (over it
//   where there is no room under; never on it): on a part's
//   line, that part's answers, narrowed by what is typed after the last
//   comma; on a line with no part yet, the parts whose word begins with what
//   is typed (every part the page has not said, on an empty line); on the
//   first line, the cigars. A press on a row writes it; Tab writes the first.
//
// THE WORDS ARE THE ENTRY. Everything here only writes text into the box:
// a part is the line `Part: answer, answer`, as a seal set down on the page
// writes it (kit/decor.ts `writeAspect`), and the order of the lines is the
// order they are written in. Alt+Up and Alt+Down move the caret's line.
//
// NOTHING HERE TAKES THE PEN. The box is put down when it loses the focus
// (writing-desk.ts), so no press on the rail or on a row moves the focus:
// each is held at its press and acts on its click.
//
// ONLY ITS OWN PRESS. A tap that opens the box is followed by the browser's
// click, at the same place, where a button of the rail or a row may by then
// stand. A button acts only on a click whose press began on it.

import { changesInThirds, openThirds, tidyThirds, type ThirdClips } from '../../../journal/thirds/page-thirds.js'
import { pointSpan } from '../../../journal/timeline/smoke-points.js'
import { LOOK, RADIUS, SPACE, TOUCH_MIN_REM, fontOf, lookVar, rem, rgba } from '../../look/journal-look.js'
import { sceneSheet } from '../scene-host.js'

/** One stroke or dot of a small picture, on a square of 100 (kit/decor.ts `DecorGlyphPart`). */
export type WritingGlyphPart =
  | { readonly path: string; readonly line?: number }
  | { readonly dot: readonly [number, number, number] }

/** A thing in the room that tells the page something, as the aids offer it. */
export interface WritingAid {
  /** The artifact's word. */
  readonly name: string
  /** The word its line opens with, in the page's language. */
  readonly part: string
  /** What it is called. */
  readonly label: string
  /** Its decision is the first line (the cigar's name), not a part. */
  readonly names?: boolean
  /** Its small picture, where it has one. */
  readonly glyph?: readonly WritingGlyphPart[]
  /** Its answers, as they read. */
  choices(): Promise<readonly string[]> | readonly string[]
}

/** What the aids say (each with its key, words/words.json). */
export interface WritingAidWords {
  readonly rail: string
  readonly offered: string
  readonly up: string
  readonly down: string
  readonly done: string
  /** The Thirds button's word. Given, the button stands between the arrows and done; left out, there is none. */
  readonly thirds?: string
}

// ── the text, with no page in sight ───────────────────────────────────

const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

const PART = /^\s*([^:：]{1,28})[:：]/

export interface WritingLineContext {
  /** The line's number, and where it starts and ends in the text. */
  readonly index: number
  readonly start: number
  readonly end: number
  readonly line: string
  /** The aid whose part the line opens with, if it does. */
  readonly aid: WritingAid | null
  /** What is typed where an answer would go: after the last comma of a part's line, else the whole line. */
  readonly typed: string
  /** Where `typed` starts in the text. */
  readonly from: number
}

/** The line the caret is on, and what is being typed on it. */
export function writingLineContext(text: string, caret: number, aids: readonly WritingAid[]): WritingLineContext {
  const at = Math.max(0, Math.min(caret, text.length))
  const start = text.lastIndexOf('\n', at - 1) + 1
  const stop = text.indexOf('\n', at)
  const end = stop < 0 ? text.length : stop
  const line = text.slice(start, end)
  const index = text.slice(0, start).split('\n').length - 1
  const opened = PART.exec(line)
  const aid = opened ? aids.find(one => !one.names && fold(one.part) === fold(opened[1]!)) ?? null : null
  if (aid && opened) {
    const head = start + opened[0].length
    const upTo = Math.max(at, head)
    const comma = Math.max(text.lastIndexOf(',', upTo - 1), text.lastIndexOf('，', upTo - 1))
    const from = comma >= head ? comma + 1 : head
    return { index, start, end, line, aid, typed: text.slice(from, upTo).trim(), from }
  }
  return { index, start, end, line, aid: null, typed: line.trim(), from: start }
}

/** One row offered. */
export interface WritingOffer {
  /** What the row reads. */
  readonly label: string
  /** `part`: open that part's line. `answer`: write the answer on the line. `name`: write the cigar on the first line. */
  readonly kind: 'part' | 'answer' | 'name'
  readonly aid: WritingAid
}

/** The most rows offered at once. */
export const WRITING_OFFERS_MOST = 6

/** The parts the page already says. */
const partsSaid = (text: string): Set<string> =>
  new Set(text.split('\n').map(line => fold(PART.exec(line)?.[1] ?? '')).filter(Boolean))

/**
 * What is offered where the caret is. `answers` holds the answers heard so
 * far, by the aid's word: a part whose answers are not heard yet offers none.
 */
export function writingOffers(
  text: string, caret: number, aids: readonly WritingAid[], answers: ReadonlyMap<string, readonly string[]>,
): WritingOffer[] {
  const at = writingLineContext(text, caret, aids)
  const wanted = fold(at.typed)
  const begins = (label: string): boolean => !wanted || fold(label).startsWith(wanted) || fold(label).includes(` ${wanted}`)
  if (at.aid) {
    const aid = at.aid
    // What the line already says is not offered again.
    const on = new Set(at.line.slice(at.line.search(/[:：]/) + 1).split(/[,，]/).map(fold).filter(Boolean))
    return (answers.get(aid.name) ?? [])
      .filter(label => begins(label) && !on.has(fold(label)))
      .slice(0, WRITING_OFFERS_MOST)
      .map(label => ({ label, kind: 'answer' as const, aid }))
  }
  if (/[:：]/.test(at.line)) return []
  const out: WritingOffer[] = []
  const namer = aids.find(one => one.names)
  if (at.index === 0 && namer && wanted) {
    for (const label of answers.get(namer.name) ?? []) {
      if (begins(label) && fold(label) !== wanted) out.push({ label, kind: 'name', aid: namer })
    }
  }
  // What the caret's own point of the smoke says (a third, or any other heading that can be placed): a part one says is still to say at the next.
  const span = pointSpan(text, caret)
  const said = partsSaid(text.slice(span.from, span.to))
  // The first line is the cigar's name: parts are offered from the second on, or on a first line being typed.
  if (at.index > 0 || wanted) {
    for (const aid of aids) {
      if (aid.names || said.has(fold(aid.part))) continue
      // Under a third's heading an empty line offers what changes from third to third; typed, any part is found.
      if (span.point !== null && !wanted && !changesInThirds(aid.name)) continue
      if (!wanted || fold(aid.part).startsWith(wanted)) out.push({ label: `${aid.part}:`, kind: 'part', aid })
    }
  }
  return out.slice(0, WRITING_OFFERS_MOST)
}

/** Text and where the caret stands in it. */
export interface WritingEdit { readonly text: string; readonly caret: number }

/**
 * Go to an aid's line: the caret at its end where the page has it; else the
 * line is opened where the caret is (on the caret's own line where that is
 * blank, under it where it is not). The naming aid's line is the first. On a
 * page told in thirds, the line is the one in the caret's own third.
 */
export function writingOpenPart(text: string, caret: number, aid: WritingAid): WritingEdit {
  if (aid.names) return { text, caret: text.split('\n')[0]!.length }
  const span = pointSpan(text, caret)
  let offset = span.from
  for (const line of text.slice(span.from, span.to).split('\n')) {
    if (fold(PART.exec(line)?.[1] ?? '') === fold(aid.part)) {
      const end = offset + line.length
      // Ready for an answer: a part that says one already gets a comma.
      const ready = /[:：,，]\s*$/.test(line)
      const tail = ready ? (/\s$/.test(line) ? '' : ' ') : ', '
      return { text: text.slice(0, end) + tail + text.slice(end), caret: end + tail.length }
    }
    offset += line.length + 1
  }
  const at = writingLineContext(text, caret, [])
  const opening = `${aid.part}: `
  if (!at.line.trim()) {
    return { text: text.slice(0, at.start) + opening + text.slice(at.end), caret: at.start + opening.length }
  }
  return { text: `${text.slice(0, at.end)}\n${opening}${text.slice(at.end)}`, caret: at.end + 1 + opening.length }
}

/** Write an offered row where the caret is. */
export function writingTake(text: string, caret: number, offer: WritingOffer, aids: readonly WritingAid[]): WritingEdit {
  const at = writingLineContext(text, caret, aids)
  if (offer.kind === 'name') {
    const end = text.indexOf('\n')
    const rest = end < 0 ? '' : text.slice(end)
    return { text: offer.label + rest, caret: offer.label.length }
  }
  if (offer.kind === 'part') {
    const opening = `${offer.aid.part}: `
    return { text: text.slice(0, at.start) + opening + text.slice(at.end), caret: at.start + opening.length }
  }
  // An answer: in place of what was typed for it, one space after the colon or the comma.
  const upTo = Math.max(Math.min(caret, at.end), at.from)
  const lead = text.slice(0, at.from).replace(/[ \t]+$/, '')
  const written = `${lead} ${offer.label}`
  return { text: written + text.slice(upTo), caret: written.length }
}

/** Move the caret's line one up (`by` -1) or one down (+1), the caret going with it. Nothing where there is nowhere to go. */
export function writingMoveLine(text: string, caret: number, by: -1 | 1): WritingEdit {
  const lines = text.split('\n')
  const at = writingLineContext(text, caret, [])
  const to = at.index + by
  if (to < 0 || to >= lines.length) return { text, caret }
  const column = caret - at.start
  const [line] = lines.splice(at.index, 1)
  lines.splice(to, 0, line!)
  const start = lines.slice(0, to).reduce((sum, one) => sum + one.length + 1, 0)
  return { text: lines.join('\n'), caret: start + Math.min(column, line!.length) }
}

// ── on the screen ─────────────────────────────────────────────────────

export const AIDS_RAIL_CLASS = 'hc-journal-writing-rail'
export const AIDS_OFFERS_CLASS = 'hc-journal-writing-offers'
/** How wide the rail stands at most, and at least, in rem. */
export const AIDS_RAIL_REM = 4.75
export const AIDS_RAIL_LEAST_REM = 4
/** How wide the rail stands on a surface `wide` px across, in px: about a
 *  sixth of it, so a phone keeps its width for the page. The sheet is
 *  brought near beside it. */
export const aidsRailWide = (wide: number, remPx: number): number =>
  Math.max(AIDS_RAIL_LEAST_REM * remPx, Math.min(AIDS_RAIL_REM * remPx, wide * 0.17))
const RAIL_WIDE = `var(--hc-writing-rail,${rem(AIDS_RAIL_REM)})`

const SVG = 'http://www.w3.org/2000/svg'

const R = `#hc-journal-scene-host .${AIDS_RAIL_CLASS}`
const O = `#hc-journal-scene-host .${AIDS_OFFERS_CLASS}`
const TOUCH = rem(Math.max(TOUCH_MIN_REM, 3))

export const WRITING_AIDS_CSS = `
${R}{position:absolute;z-index:5;inset-block:0;inset-inline-start:0;box-sizing:border-box;width:${RAIL_WIDE};display:flex;flex-direction:column;align-items:stretch;margin:0;padding:${rem(SPACE.xs)};background:${lookVar('plate')};border-inline-end:${rem(SPACE.hair)} solid ${lookVar('sunk')}}
${R} .${AIDS_RAIL_CLASS}-things{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;align-items:stretch;gap:${rem(SPACE.xs)};overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}
${R} button{flex:none;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${rem(SPACE.hair * 2)};min-height:${TOUCH};margin:0;padding:${rem(SPACE.xs)} 0;border:0;border-radius:${RADIUS.card};background:none;color:${lookVar('inkPlain')};font:${fontOf('caption')};text-align:center;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
${R} button:hover,${R} button:active{background:${lookVar('sunk')};color:${lookVar('inkLoud')}}
${R} button svg{flex:none;width:${rem(2)};height:${rem(2)};border-radius:${RADIUS.round};background:${lookVar('sunk')};color:${lookVar('inkLoud')}}
${R} button span{display:block;max-width:100%;overflow-wrap:anywhere;line-height:1.15}
${R} .${AIDS_RAIL_CLASS}-foot{flex:none;display:grid;grid-template-columns:1fr 1fr;gap:${rem(SPACE.xs)};padding-top:${rem(SPACE.xs)};border-top:${rem(SPACE.hair)} solid ${lookVar('sunk')}}
${R} .${AIDS_RAIL_CLASS}-foot button{font:${fontOf('body')};background:${lookVar('sunk')}}
${R} .${AIDS_RAIL_CLASS}-foot .${AIDS_RAIL_CLASS}-thirds{grid-column:1 / -1;padding-inline:${rem(SPACE.md)}}
${R} .${AIDS_RAIL_CLASS}-foot .${AIDS_RAIL_CLASS}-done{grid-column:1 / -1;background:${lookVar('inkLoud')};color:${lookVar('plate')};font:${fontOf('label')}}
${R} .${AIDS_RAIL_CLASS}-foot .${AIDS_RAIL_CLASS}-done:hover,${R} .${AIDS_RAIL_CLASS}-foot .${AIDS_RAIL_CLASS}-done:active{background:${lookVar('inkPlain')};color:${lookVar('plate')}}
${O}{position:absolute;z-index:5;inset-inline:calc(${RAIL_WIDE} + ${rem(SPACE.sm)}) ${rem(SPACE.sm)};bottom:0;max-width:${rem(24)};box-sizing:border-box;display:flex;flex-direction:column;margin:0;padding:0;max-height:45%;overflow-y:auto;overscroll-behavior:contain;background:${lookVar('plate')};border:${rem(SPACE.hair)} solid ${lookVar('sunk')};border-radius:${RADIUS.card};filter:drop-shadow(0 ${rem(SPACE.xs)} ${rem(SPACE.sm)} ${rgba(LOOK.inkLoud, 0.22)})}
${O}[hidden]{display:none}
${O} button{flex:none;box-sizing:border-box;display:flex;align-items:center;width:100%;min-height:${TOUCH};margin:0;padding:${rem(SPACE.xs)} ${rem(SPACE.lg)};border:0;border-bottom:${rem(SPACE.hair)} solid ${lookVar('sunk')};background:none;color:${lookVar('inkLoud')};font:${fontOf('body')};text-align:start;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
${O} button:first-child,${O} button:hover,${O} button:active{background:${lookVar('sunk')}}
`

export function glyphPicture(glyph: readonly WritingGlyphPart[] | undefined, initial: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 100 100')
  svg.setAttribute('aria-hidden', 'true')
  if (!glyph?.length) {
    const letter = document.createElementNS(SVG, 'text')
    letter.setAttribute('x', '50'); letter.setAttribute('y', '66'); letter.setAttribute('text-anchor', 'middle')
    letter.setAttribute('font-size', '46'); letter.setAttribute('fill', 'currentColor')
    letter.textContent = initial
    svg.appendChild(letter)
    return svg
  }
  for (const part of glyph) {
    if ('dot' in part) {
      const dot = document.createElementNS(SVG, 'circle')
      dot.setAttribute('cx', String(part.dot[0])); dot.setAttribute('cy', String(part.dot[1])); dot.setAttribute('r', String(part.dot[2]))
      dot.setAttribute('fill', 'currentColor')
      svg.appendChild(dot)
      continue
    }
    const path = document.createElementNS(SVG, 'path')
    path.setAttribute('d', part.path)
    if (part.line) {
      path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'currentColor')
      path.setAttribute('stroke-width', String(part.line)); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round')
    } else {
      path.setAttribute('fill', 'currentColor'); path.setAttribute('fill-rule', 'evenodd')
    }
    svg.appendChild(path)
  }
  return svg
}

/** The rail and the offered rows, for one box, while its pen is down. */
export class WritingAids {
  readonly #box: HTMLTextAreaElement
  readonly #aids: readonly WritingAid[]
  readonly #rail: HTMLElement
  readonly #offers: HTMLElement
  readonly #answers = new Map<string, readonly string[]>()
  /** The thirds whose heading the Thirds button wrote while this pen was down. */
  readonly #wrote = new Set<string>()
  /** The words before the button wrote, and as it left them: untouched since, they go back as they were. */
  #pressed: { readonly from: string; readonly to: string } | null = null
  readonly #clips: (() => ThirdClips | undefined) | undefined
  #shown: WritingOffer[] = []
  #gone = false

  /** `clips`: the videos and voice notes the entry keeps, by place, where it
   *  has any: a heading over one is not an empty heading. */
  constructor(
    host: HTMLElement, box: HTMLTextAreaElement, aids: readonly WritingAid[], words: WritingAidWords, done: () => void,
    clips?: () => ThirdClips | undefined,
  ) {
    this.#box = box
    this.#aids = aids
    this.#clips = clips
    sceneSheet(host, 'writing-aids', WRITING_AIDS_CSS)

    const rail = document.createElement('nav')
    rail.className = AIDS_RAIL_CLASS
    rail.setAttribute('aria-label', words.rail)
    const things = document.createElement('div')
    things.className = `${AIDS_RAIL_CLASS}-things`
    rail.appendChild(things)
    for (const aid of aids) {
      things.appendChild(this.#button(aid.part, glyphPicture(aid.glyph, aid.part.trim().charAt(0).toUpperCase()), () => this.#open(aid), aid.label))
    }
    const foot = document.createElement('div')
    foot.className = `${AIDS_RAIL_CLASS}-foot`
    foot.appendChild(this.#button('\u2191', null, () => this.#apply(writingMoveLine(box.value, this.#caret(), -1)), words.up))
    foot.appendChild(this.#button('\u2193', null, () => this.#apply(writingMoveLine(box.value, this.#caret(), 1)), words.down))
    if (words.thirds) {
      const thirds = this.#button(words.thirds, null, () => this.#thirds())
      thirds.classList.add(`${AIDS_RAIL_CLASS}-thirds`)
      foot.appendChild(thirds)
    }
    const finish = this.#button(words.done, null, () => { this.#tidy(); done() }, undefined, false)
    finish.classList.add(`${AIDS_RAIL_CLASS}-done`)
    foot.appendChild(finish)
    rail.appendChild(foot)

    const offers = document.createElement('div')
    offers.className = AIDS_OFFERS_CLASS
    offers.setAttribute('role', 'listbox')
    offers.setAttribute('aria-label', words.offered)
    offers.hidden = true

    this.#rail = rail
    this.#offers = offers
    host.appendChild(rail)
    host.appendChild(offers)

    box.addEventListener('keydown', this.#key, true)
    // Before whoever keeps the words hears the pen is down.
    box.addEventListener('blur', this.#tidy, true)
    for (const type of ['input', 'keyup', 'click', 'focus']) box.addEventListener(type, this.#refresh)
    globalThis.visualViewport?.addEventListener('resize', this.#foot)
    // Every part's answers, asked once; the rows follow as they are heard.
    for (const aid of aids) {
      void Promise.resolve().then(() => aid.choices()).then(heard => {
        if (this.#gone) return
        this.#answers.set(aid.name, [...heard])
        this.#refresh()
      }).catch(() => undefined)
    }
    this.#refresh()
  }

  /** Stand the rail `wide` px across (aidsRailWide), the rows beside it. */
  stand(wide: number): void {
    const said = `${Math.round(wide * 100) / 100}px`
    this.#rail.style.setProperty('--hc-writing-rail', said)
    this.#offers.style.setProperty('--hc-writing-rail', said)
  }

  /** Take the aids away. */
  drop(): void {
    this.#tidy()
    this.#gone = true
    this.#box.removeEventListener('keydown', this.#key, true)
    this.#box.removeEventListener('blur', this.#tidy, true)
    for (const type of ['input', 'keyup', 'click', 'focus']) this.#box.removeEventListener(type, this.#refresh)
    globalThis.visualViewport?.removeEventListener('resize', this.#foot)
    this.#rail.remove()
    this.#offers.remove()
  }

  /** A button that never takes the pen: held at its press, it acts on its
   *  click, and the pen stays down after it unless `keeps` is false. */
  #button(text: string, picture: SVGSVGElement | null, act: () => void, called?: string, keeps = true): HTMLButtonElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.tabIndex = -1
    if (picture) button.appendChild(picture)
    const word = document.createElement('span')
    word.textContent = text
    button.appendChild(word)
    if (called && called !== text) button.setAttribute('aria-label', called)
    // Pressed here: the click that follows is this button's own.
    let pressed = false
    const hold = (event: Event): void => { event.preventDefault(); pressed = true }
    button.addEventListener('pointerdown', hold)
    button.addEventListener('mousedown', hold)
    button.addEventListener('click', event => {
      event.preventDefault()
      if (!pressed) return
      pressed = false
      act()
      if (keeps && !this.#gone) this.#box.focus()
    })
    return button
  }

  #caret(): number {
    return this.#box.selectionEnd ?? this.#box.value.length
  }

  #apply(edit: WritingEdit): void {
    const box = this.#box
    if (edit.text !== box.value) box.value = edit.text
    box.setSelectionRange(edit.caret, edit.caret)
    // The box paints what it holds when it hears it was written in.
    box.dispatchEvent(new Event('input', { bubbles: true }))
    this.#refresh()
  }

  #open(aid: WritingAid): void {
    this.#apply(writingOpenPart(this.#box.value, this.#caret(), aid))
  }

  /** The Thirds button: the headings where there are none yet, then from one to the next. */
  #thirds(): void {
    const from = this.#box.value
    const opened = openThirds(from, this.#caret())
    if (opened.wrote.length) {
      this.#pressed = { from: this.#pressed?.to === from ? this.#pressed.from : from, to: opened.text }
      for (const third of opened.wrote) this.#wrote.add(third)
    }
    this.#apply(opened)
  }

  /** The pen is going down (Done, the box left, the aids taken away): a
   *  heading the button wrote here that still has nothing under it, no words
   *  and no clip, goes again, and words nobody touched since the press are
   *  again exactly what they were. Nobody is told: the words are about to be read. */
  readonly #tidy = (): void => {
    if (this.#gone || !this.#wrote.size) return
    const now = this.#box.value
    const clips = this.#clips?.()
    const kept = [...this.#wrote].some(third => (clips?.[third]?.length ?? 0) > 0)
    const tidied = this.#pressed?.to === now && !kept ? this.#pressed.from : tidyThirds(now, this.#wrote, clips)
    if (tidied !== now) this.#box.value = tidied
    this.#wrote.clear()
    this.#pressed = null
  }

  readonly #refresh = (): void => {
    if (this.#gone) return
    const offered = writingOffers(this.#box.value, this.#caret(), this.#aids, this.#answers)
    this.#shown = offered
    this.#offers.replaceChildren(...offered.map(offer => {
      const row = this.#button(offer.label, null, () => this.#apply(writingTake(this.#box.value, this.#caret(), offer, this.#aids)))
      row.setAttribute('role', 'option')
      return row
    }))
    this.#offers.hidden = !offered.length
    if (offered.length) this.#place()
  }

  /** Stand the rows under the caret's line, or over it where there is no
   *  room under; at the foot of what is seen where no caret is painted. The
   *  box paints its caret a frame after it is written in, so this is asked
   *  again then. */
  #place(again = true): void {
    const offers = this.#offers
    const host = offers.parentElement
    if (!host || this.#gone) return
    const frame = host.getBoundingClientRect()
    const view = globalThis.visualViewport
    const seen = Math.min(frame.bottom, view ? view.offsetTop + view.height : frame.bottom)
    const caret = host.querySelector('.caret')?.getBoundingClientRect()
    const gap = 6
    const style = offers.style
    if (!caret || !(caret.height > 0)) {
      style.top = 'auto'
      style.bottom = `${Math.max(0, frame.bottom - seen) + gap}px`
      style.maxHeight = '45%'
    } else {
      // The whole line's room, not the caret's own height: the rows never lie on the line.
      const line = parseFloat(getComputedStyle(this.#box).lineHeight) || caret.height
      const middle = caret.top + caret.height / 2
      const under = seen - (middle + line / 2) - 2 * gap
      const over = (middle - line / 2) - frame.top - 2 * gap
      const wanted = offers.scrollHeight
      if (under >= Math.min(wanted, 144) || under >= over) {
        style.top = `${middle + line / 2 + gap - frame.top}px`
        style.bottom = 'auto'
        style.maxHeight = `${Math.max(48, under)}px`
      } else {
        style.top = 'auto'
        style.bottom = `${frame.bottom - (middle - line / 2) + gap}px`
        style.maxHeight = `${Math.max(48, over)}px`
      }
    }
    if (again && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(() => { if (!this.#offers.hidden) this.#place(false) }))
  }

  /** Tab writes the first row offered, and never leaves the box (leaving
   *  puts the pen down); Alt+Up and Alt+Down move the caret's line. */
  readonly #key = (event: KeyboardEvent): void => {
    if (event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      event.stopPropagation()
      if (!event.shiftKey && this.#shown.length) this.#apply(writingTake(this.#box.value, this.#caret(), this.#shown[0]!, this.#aids))
      return
    }
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault()
      event.stopImmediatePropagation()
      this.#apply(writingMoveLine(this.#box.value, this.#caret(), event.key === 'ArrowUp' ? -1 : 1))
    }
  }

  /** The keyboard a phone brings up changes what is seen: stand the rows again. */
  readonly #foot = (): void => {
    if (!this.#offers.hidden) this.#place(false)
  }
}
