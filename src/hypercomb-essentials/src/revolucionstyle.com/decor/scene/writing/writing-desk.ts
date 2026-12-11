// revolucionstyle.com/decor/scene/writing/writing-desk.ts
//
// THE WRITING BOX: how the participant writes on an artifact (plan 9.2,
// W1-22). Apart from the frame and the chrome (seams/chrome.ts): the box
// brings its own sheet.
//
// WHAT YOU TYPE IS WHAT IS PAINTED. The box is two things laid over the
// artifact's page. Underneath, a text area: it takes the keys, the pen, the
// language's input method and the screen reader, and holds the words; its
// own letters are not shown. Over it, the LINES: the words as the artifact
// will paint them, set by the journal's one text engine through the page
// the artifact states (writing-lines.ts), in its hand and its inks, with a
// caret and the selection drawn where the engine put the letters. So a line
// breaks in the box where it will break on the sheet, and the first line is
// in the name's red while it is typed.
//
// NOTHING IS LOST. The words go on to a second page when the first is full;
// the box shows the page the caret is on, and its number under it. PageUp
// and PageDown turn the pages, the arrows walk the engine's lines, Home and
// End go to a line's ends, a press or a drag on the lines puts the caret or
// the selection where it lands, and a second press on the same place soon
// after takes the word. The caret holds still where less motion was asked
// for. When the pen is put down the words are painted on the artifact and
// it is turned to the page the caret was on (in that order: the artifact
// holds the page it is turned to to the pages its words fill), so the words
// just written are the words that show.
//
// EVERY WORD STAYS READABLE WHILE IT IS WRITTEN. Where the page is drawn so
// small that its hand would be smaller than the reader's own reading size
// (one rem: a phone, or a sheet that is a small thing in its room), the
// page is LIFTED off the sheet toward the reader: the same lines, the same
// breaks and the same pages, on a leaf of the sheet's paper brought forward
// and scaled until the hand is a rem, or until the leaf is as wide as the
// screen. It comes forward from where the page lies (at once, where less
// motion was asked for) and goes back when the pen is put down: Escape, a
// press anywhere else. The text area is never set smaller than a rem, so a
// phone does not zoom in on it while it is written in.
//
// One desk per scene: it writes on that scene's stage and goes with it.

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import type { DecorSpot, DecorStage } from '../../stage/decor-stage.js'
import { domMeasurer, type TextMeasurer } from '../../kit/text-layout.js'
import { EASE, LOOK, MATERIAL_TINT, MOTION, RADIUS, SPACE, TYPE, TYPE_FAMILY, easeCss, elevation, fontOf, rgba } from '../../look/journal-look.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { sceneService, sceneSheet } from '../scene-host.js'
import {
  deskTypeset, writingLineAt, writingOffsetAt, writingPieces, writingRowEnd, writingXOf,
  type WritingLine, type WritingPage, type WritingTypeset,
} from './writing-lines.js'
import { en as ENGLISH } from './words/words.json'

/** The scene a desk writes in. */
export interface WritingScene {
  readonly host: HTMLElement
  readonly stage: Pick<DecorStage, 'page' | 'shape' | 'still' | 'write'>
  /** Where an artifact stands on the surface. */
  spot(name: string): DecorSpot | undefined
  /** What is written on an artifact now. */
  written(name: string): string | undefined
  /** Keep an artifact's words on its tile. */
  keep(name: string, text: string): Promise<void>
}

// ── its words ─────────────────────────────────────────────────────────

/** Every key the box says, in its own fragment (words/words.json). */
export const WRITING_KEYS = {
  invite: 'journal.writing.invite',
  called: 'journal.writing.called',
  folio: 'journal.writing.folio',
} as const

const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/** The box's word for a key, in the language the hive is speaking; its own
 *  English where nobody has it. */
export function writingWord(key: string, params?: Record<string, string | number>): string {
  const said = journalWord(key, params)
  if (said !== key) return said
  const english = (ENGLISH as Record<string, string>)[key]
  return english === undefined ? key : fill(english, params)
}

/** The shell's older word for the same thing, asked first so what a
 *  participant reworded there still holds. */
function shellWord(key: string): string | undefined {
  const said = sceneService<I18nProvider>(I18N_IOC_KEY)?.t(key)
  return said && said !== key ? said : undefined
}

/** What an empty page says to whoever is looking at it. */
export function writingInvitation(): string {
  return shellWord('view.journal.scroll.invite') ?? writingWord(WRITING_KEYS.invite)
}

/** What the box is called to a screen reader. */
const writingCalled = (): string => shellWord('view.journal') ?? writingWord(WRITING_KEYS.called)

// ── the desk ──────────────────────────────────────────────────────────

/** Where the box stands on the screen and how the lines are scaled to it. */
interface Seat {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
  /** One line, in px. */
  readonly line: number
  /** The set's lengths to the screen's px, across and down. */
  readonly across: number
  readonly down: number
  /** The page is lifted off the sheet toward the reader. */
  readonly lifted: boolean
}

const LINES_CLASS = 'hc-journal-scene-writing-lines'

/** The page is lifted when its hand would be drawn smaller than this, in
 *  rem: the reader's own reading size. */
const LIFT_UNDER_REM = 1
/** The room kept round the lifted leaf, and the leaf's paper round its
 *  lines, in rem. */
const LIFT_MARGIN_REM = SPACE.xs
const LIFT_PAD_REM = SPACE.sm
/** The room under the lifted lines for the page's number, in lines. */
const LIFT_FOOT_LINES = 0.9
/** The text area's letters are never smaller than this, in rem, so a phone
 *  does not zoom in on it when it takes the pen. */
const TYPE_LEAST_REM = 1
/** A second press this soon after the first (ms), and this near it (rem),
 *  takes the word. A browser does not count presses for a pointer. */
const TWICE_MS = 500
const TWICE_REM = 0.625

/** The reader's reading size: one rem, in px. */
function remPx(): number {
  const size = typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(document.documentElement).fontSize) : NaN
  return Number.isFinite(size) && size > 0 ? size : 16
}

/** How far down the host the reader can see now (a phone's keyboard takes
 *  the rest), in the host's px. */
function seenDown(host: HTMLElement): number {
  const tall = host.clientHeight || innerHeight
  const viewport = globalThis.visualViewport
  if (!viewport) return tall
  const seen = viewport.offsetTop + viewport.height - host.getBoundingClientRect().top
  return seen > 0 ? Math.min(tall, seen) : tall
}

export class WritingDesk {
  readonly #scene: WritingScene
  #box: HTMLTextAreaElement | null = null
  #lines: HTMLDivElement | null = null
  #set: WritingTypeset | null = null
  #seat: Seat | null = null
  #measurer: TextMeasurer | null = null
  /** Where Up and Down aim, across the measure, while they are pressed in a row. */
  #goal: number | null = null
  #soonAsked = false
  /** Where and when the last press on the lines landed. */
  #pressed: { at: number; x: number; y: number } | null = null
  readonly #selection = (): void => { if (this.#box && document.activeElement === this.#box) this.#soon() }
  readonly #viewport = (): void => this.seat()

  constructor(scene: WritingScene) {
    this.#scene = scene
  }

  /** The artifact under the pen, if the pen is down. */
  get holding(): string | undefined {
    return this.#box?.dataset['name']
  }

  /** Whether the pen is down. */
  get open(): boolean {
    return !!this.#box
  }

  /** Let the participant write on an artifact, starting from `opening` or
   *  from what is written on it. */
  write(name: string, opening?: string): void {
    const { host, stage } = this.#scene
    if (this.#box || !stage.page(name)) return
    sceneSheet(host, 'writing', WRITING_CSS)
    const box = document.createElement('textarea')
    box.className = 'hc-journal-scene-writing'
    box.dataset['name'] = name
    box.spellcheck = false
    box.value = opening ?? this.#scene.written(name) ?? ''
    box.placeholder = writingInvitation()
    box.setAttribute('aria-label', writingCalled())
    box.addEventListener('blur', () => { void this.#put(name, box) })
    box.addEventListener('keydown', event => {
      // Keys typed here are words, not the hive's shortcuts.
      if (event.key !== 'Escape') event.stopPropagation()
      if (this.#steer(event)) event.preventDefault()
      else if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') this.#goal = null
      this.#soon()
    })
    for (const type of ['input', 'select', 'keyup', 'focus']) box.addEventListener(type, () => this.#soon())

    const lines = document.createElement('div')
    lines.className = LINES_CLASS
    lines.dataset['name'] = name
    lines.setAttribute('aria-hidden', 'true')
    lines.addEventListener('pointerdown', event => this.#press(event))
    lines.addEventListener('pointermove', event => this.#drag(event))
    lines.addEventListener('pointerup', event => { try { lines.releasePointerCapture(event.pointerId) } catch { /* not captured */ } })

    this.#box = box
    this.#lines = lines
    host.appendChild(box)
    host.appendChild(lines)
    document.addEventListener('selectionchange', this.#selection)
    globalThis.visualViewport?.addEventListener('resize', this.#viewport)
    stage.still(name, true)
    // No words and no invitation under the box: the box shows both itself.
    stage.write(name, '', '')
    this.seat()
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
    this.#render()
  }

  /** Keep the box over the page it writes on, or lifted toward the reader
   *  where the page is drawn too small to read (see the head of this file). */
  seat(): void {
    const box = this.#box, stage = this.#scene.stage, host = this.#scene.host
    const name = box?.dataset['name'] ?? ''
    const spot = this.#scene.spot(name), shape = stage.shape(name), page = stage.page(name)
    if (!box || !spot || !shape || !page) return
    const tall = spot.width * (shape.y / shape.x)
    // The page as it lies on the sheet.
    const lies = {
      left: spot.x - spot.width / 2 + page.left * spot.width,
      top: spot.y - tall / 2 + page.top * tall,
      width: (page.right - page.left) * spot.width,
      height: (page.bottom - page.top) * tall,
    }
    this.#place(box, lies, lies.height / page.lines, page.spacing)
    const set = this.#typeset(box.value)
    let at = lies, line = lies.height / page.lines, lifted = false
    const rem = remPx()
    if (line / TYPE.hand.line < LIFT_UNDER_REM * rem - 1e-6 && set.size > 0 && set.measure > 0) {
      // As large as a rem of hand, or as wide as the host leaves room for.
      const margin = LIFT_MARGIN_REM * rem, pad = LIFT_PAD_REM * rem
      const wide = host.clientWidth || innerWidth
      const scale = Math.min((LIFT_UNDER_REM * rem) / set.size, Math.max(0, wide - 2 * (margin + pad)) / set.measure)
      if (scale > Math.min(lies.width / set.measure, line / set.line)) {
        lifted = true
        line = set.line * scale
        const width = set.measure * scale, height = page.lines * line
        const most = seenDown(host) - margin - pad - line * LIFT_FOOT_LINES - height
        at = { left: (wide - width) / 2, top: Math.max(margin + pad, Math.min(lies.top, most)), width, height }
        this.#place(box, at, line, page.spacing)
      }
    }
    const lines = this.#lines
    if (lines) {
      const was = this.#seat
      lines.style.left = `${at.left}px`
      lines.style.top = `${at.top}px`
      lines.style.width = `${at.width}px`
      lines.style.height = `${at.height}px`
      lines.classList.toggle('lifted', lifted)
      lines.style.setProperty('--hc-writing-pad', `${LIFT_PAD_REM * rem}px`)
      lines.style.setProperty('--hc-writing-foot', `${LIFT_PAD_REM * rem + line * LIFT_FOOT_LINES}px`)
      // Lifted just now: it comes forward from where the page lies.
      if (lifted && !was?.lifted) this.#rise(lines, lies, at)
    }
    this.#seat = { ...at, line, across: at.width / set.measure, down: line / set.line, lifted }
    this.#render()
  }

  /** Stand the text area over the lines, its letters the hand at this line,
   *  never smaller than a rem. */
  #place(box: HTMLTextAreaElement, at: { left: number; top: number; width: number; height: number }, line: number, spacing: number): void {
    box.style.left = `${at.left}px`
    box.style.top = `${at.top}px`
    box.style.width = `${at.width}px`
    box.style.height = `${at.height}px`
    box.style.lineHeight = `${line}px`
    // The look's hand, one line of it to the page's ruling.
    const size = Math.max(line / TYPE.hand.line, TYPE_LEAST_REM * remPx())
    box.style.fontSize = `${size}px`
    box.style.letterSpacing = `${size * spacing}px`
  }

  /** The leaf comes forward from where the page lies to where it is lifted. */
  #rise(lines: HTMLElement, from: { left: number; top: number; width: number }, to: { left: number; top: number; width: number }): void {
    lines.style.transition = 'none'
    lines.style.transform = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`
    void lines.offsetWidth
    lines.style.transition = ''
    lines.style.transform = ''
  }

  /** Put the pen down: what is written is painted and kept. */
  blur(): void {
    this.#box?.blur()
  }

  /** The scene is going: whatever way it is left, what was being written is
   *  kept, and the desk lets go of the box. */
  drop(): void {
    const box = this.#box
    if (box) void this.#scene.keep(box.dataset['name'] ?? '', box.value.replace(/\s+$/, '')).catch(() => undefined)
    this.#letGo()
  }

  /** The pen is down: paint the words on the artifact and keep them on its
   *  tile, turned to the page the caret was on. */
  async #put(name: string, box: HTMLTextAreaElement): Promise<void> {
    if (this.#box !== box) return
    const text = box.value.replace(/\s+$/, '')
    const page = this.#page(name)
    const set = page?.typeset ? page.typeset(text, '') : null
    const on = set ? set.lines[writingLineAt(set, Math.min(this.#focus(box), text.length))]?.page ?? 0 : 0
    this.#letGo()
    box.remove()
    this.#scene.stage.still(name, false)
    // The words first: the artifact holds a page to the pages its words fill,
    // and while the pen was down it held none.
    this.#scene.stage.write(name, text, writingInvitation())
    page?.show?.(on)
    await this.#scene.keep(name, text)
  }

  #letGo(): void {
    document.removeEventListener('selectionchange', this.#selection)
    globalThis.visualViewport?.removeEventListener('resize', this.#viewport)
    this.#pressed = null
    this.#lines?.remove()
    this.#lines = null
    this.#box = null
    this.#set = null
    this.#seat = null
    this.#measurer?.dispose?.()
    this.#measurer = null
  }

  #page(name: string): WritingPage | null {
    return (this.#scene.stage.page(name) as WritingPage | null | undefined) ?? null
  }

  /** The words as the artifact sets them, or as the box sets them where it
   *  does not say how. */
  #typeset(words: string): WritingTypeset {
    const name = this.#box?.dataset['name'] ?? ''
    const page = this.#page(name)
    const invitation = this.#box?.placeholder ?? ''
    if (page?.typeset) return page.typeset(words, invitation)
    const width = parseFloat(this.#box?.style.width ?? '') || 1
    const line = parseFloat(this.#box?.style.lineHeight ?? '') || 1
    this.#measurer ??= domMeasurer(document)
    return deskTypeset(words, invitation, width, line, page ?? { lines: 1, spacing: 0 }, this.#measurer)
  }

  /** Where the selection's moving end is. */
  #focus(box: HTMLTextAreaElement): number {
    return (box.selectionDirection === 'backward' ? box.selectionStart : box.selectionEnd) ?? box.value.length
  }

  /** Show the lines again, once, before the next frame. */
  #soon(): void {
    if (this.#soonAsked) return
    this.#soonAsked = true
    const then = (): void => { this.#soonAsked = false; this.#render() }
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(then)
    else setTimeout(then, 0)
  }

  /** The page the caret is on, as the artifact will paint it, with the caret
   *  and the selection where the engine put the letters. */
  #render(): void {
    const box = this.#box, lines = this.#lines, seat = this.#seat
    if (!box || !lines || !seat) return
    const set = this.#set = this.#typeset(box.value)
    const across = seat.width / set.measure
    const down = seat.line / set.line
    this.#seat = { ...seat, across, down }
    const scale = Math.min(across, down)
    const from = box.selectionStart ?? 0, to = box.selectionEnd ?? 0
    const caret = set.invitation ? 0 : this.#focus(box)
    const here = set.lines[writingLineAt(set, caret)]
    const page = here?.page ?? 0

    lines.style.font = `${set.italic ? 'italic ' : ''}${set.weight} ${set.size * scale}px/${seat.line}px ${set.family}`
    lines.style.letterSpacing = `${set.tracking * scale}px`
    lines.replaceChildren()
    const focused = document.activeElement === box
    for (const line of set.lines) {
      if (line.page !== page) continue
      const row = document.createElement('div')
      row.className = 'row'
      row.dir = line.direction
      row.style.top = `${line.row * seat.line}px`
      row.style.height = `${seat.line}px`
      const caretHere = focused && from === to && line === here
      const pieces = set.invitation ? writingPieces(set, line, 0, 0) : writingPieces(set, line, from, to, caretHere ? caret : undefined)
      let placed = false
      const put = (at: number): void => {
        if (!caretHere || placed || at !== caret) return
        placed = true
        const mark = document.createElement('span')
        mark.className = 'caret'
        row.appendChild(mark)
      }
      for (const piece of pieces) {
        put(piece.start)
        const span = document.createElement('span')
        span.textContent = set.text.slice(piece.start, piece.end)
        span.style.color = piece.ink
        if (piece.selected) span.className = 'chosen'
        row.appendChild(span)
      }
      put(writingRowEnd(set, line))
      // A caret past the end of an empty line, or on a line of nothing.
      if (caretHere && !placed) put(caret)
      lines.appendChild(row)
    }
    if (!set.invitation && set.pages > 1) {
      const folio = document.createElement('div')
      folio.className = 'folio'
      folio.style.top = `${seat.height + seat.line * 0.22}px`
      folio.style.font = fontOf(TYPE.caption, (set.size * scale) / TYPE.hand.size)
      folio.textContent = writingWord(WRITING_KEYS.folio, { page: page + 1, pages: set.pages })
      lines.appendChild(folio)
    }
  }

  /** Move the caret by the engine's lines and pages. True when it did. */
  #steer(event: KeyboardEvent): boolean {
    const box = this.#box
    if (!box || event.altKey || event.metaKey || event.isComposing) return false
    const key = event.key
    const vertical = key === 'ArrowUp' || key === 'ArrowDown' || key === 'PageUp' || key === 'PageDown'
    const ends = (key === 'Home' || key === 'End') && !event.ctrlKey
    if (!(vertical && !event.ctrlKey) && !ends) return false
    const set = this.#set = this.#typeset(box.value)
    if (set.invitation || !set.lines.length) return false
    const focus = this.#focus(box)
    const index = writingLineAt(set, focus)
    const line = set.lines[index]!
    let to: number
    if (ends) {
      this.#goal = null
      // A line that wraps ends before the spaces it hangs past the measure,
      // so the caret stays on it; one that ends at a break ends at the break.
      const stop = writingRowEnd(set, line)
      const wraps = stop === line.end && index < set.lines.length - 1
      to = key === 'Home' ? line.start : wraps ? line.start + line.text.length : stop
    } else {
      const goal = this.#goal ?? writingXOf(set, line, focus)
      this.#goal = goal
      const step = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : key === 'PageUp' ? -set.perPage : set.perPage
      const target = index + step
      if (target < 0) to = 0
      else if (target > set.lines.length - 1) to = box.value.length
      else to = writingOffsetAt(set, set.lines[target] as WritingLine, goal)
    }
    const anchor = box.selectionDirection === 'backward' ? box.selectionEnd ?? to : box.selectionStart ?? to
    if (event.shiftKey) box.setSelectionRange(Math.min(anchor, to), Math.max(anchor, to), to < anchor ? 'backward' : 'forward')
    else box.setSelectionRange(to, to)
    return true
  }

  /** Where in the words a point on the lines falls. */
  #at(event: PointerEvent): number | null {
    const box = this.#box, lines = this.#lines, seat = this.#seat, set = this.#set
    if (!box || !lines || !seat || !set) return null
    if (set.invitation) return 0
    const rect = lines.getBoundingClientRect()
    const shown = set.lines[writingLineAt(set, this.#focus(box))]?.page ?? 0
    const page = set.lines.filter(line => line.page === shown)
    if (!page.length) return box.value.length
    const row = Math.max(0, Math.min(page.length - 1, Math.floor((event.clientY - rect.top) / seat.line)))
    return writingOffsetAt(set, page[row]!, (event.clientX - rect.left) / seat.across)
  }

  #anchor: number | null = null

  /** A press on the lines: the caret goes where it lands; a second press on
   *  the same place soon after takes the word (counted here: a browser says
   *  nothing of a second press of a pointer). The box keeps the pen. */
  #press(event: PointerEvent): void {
    const box = this.#box
    if (!box || (event.pointerType === 'mouse' && event.button !== 0)) return
    event.preventDefault()
    if (document.activeElement !== box) box.focus()
    const at = this.#at(event)
    if (at === null) return
    this.#goal = null
    const now = performance.now(), last = this.#pressed
    const twice = !!last && now - last.at <= TWICE_MS && Math.hypot(event.clientX - last.x, event.clientY - last.y) <= TWICE_REM * remPx()
    this.#pressed = twice ? null : { at: now, x: event.clientX, y: event.clientY }
    if (twice && box.value) {
      const word = /[\p{L}\p{N}\p{M}'’-]/u
      let start = at, end = at
      while (start > 0 && word.test(box.value[start - 1]!)) start--
      while (end < box.value.length && word.test(box.value[end]!)) end++
      box.setSelectionRange(start, end, 'forward')
      this.#anchor = null
    } else if (event.shiftKey) {
      const anchor = box.selectionDirection === 'backward' ? box.selectionEnd ?? at : box.selectionStart ?? at
      box.setSelectionRange(Math.min(anchor, at), Math.max(anchor, at), at < anchor ? 'backward' : 'forward')
      this.#anchor = anchor
    } else {
      box.setSelectionRange(at, at)
      this.#anchor = at
    }
    try { this.#lines?.setPointerCapture(event.pointerId) } catch { /* nothing to capture */ }
    this.#render()
  }

  /** A drag across the lines takes what it passes over. */
  #drag(event: PointerEvent): void {
    const box = this.#box
    if (!box || this.#anchor === null || !event.buttons) {
      if (!event.buttons) this.#anchor = null
      return
    }
    const at = this.#at(event)
    if (at === null) return
    const anchor = this.#anchor
    box.setSelectionRange(Math.min(anchor, at), Math.max(anchor, at), at < anchor ? 'backward' : 'forward')
    this.#render()
  }
}

/** The text area takes the words and shows none of them; the lines over it
 *  show them in the hand, on the paper, in the daylight inks the sheet is
 *  written in (journal-look `HUE_PAPER`). */
const WRITING_CSS = `
#hc-journal-scene-host .hc-journal-scene-writing{position:absolute;z-index:3;margin:0;padding:0;border:0;outline:0;resize:none;overflow:hidden;background:transparent;color:transparent;caret-color:transparent;font-style:italic;font-family:${TYPE_FAMILY.hand};box-sizing:border-box}
#hc-journal-scene-host .hc-journal-scene-writing::placeholder{color:transparent}
#hc-journal-scene-host .hc-journal-scene-writing::selection{color:transparent;background:transparent}
#hc-journal-scene-host .${LINES_CLASS}{position:absolute;z-index:3;margin:0;padding:0;box-sizing:border-box;overflow:visible;cursor:text;touch-action:none;user-select:none;-webkit-user-select:none;color:${LOOK.inkLoud};font-kerning:normal;font-variant-ligatures:common-ligatures;transform-origin:0 0;transition:transform ${MOTION.depth}ms ${easeCss(EASE.arrive)}}
#hc-journal-scene-host .${LINES_CLASS}.lifted::before{content:'';position:absolute;z-index:-1;top:calc(-1 * var(--hc-writing-pad));left:calc(-1 * var(--hc-writing-pad));right:calc(-1 * var(--hc-writing-pad));bottom:calc(-1 * var(--hc-writing-foot));background:${MATERIAL_TINT.paper.sheet};border-radius:${RADIUS.card};box-shadow:${elevation('lifted')}}
#hc-journal-scene-host .${LINES_CLASS} .row{position:absolute;left:0;right:0;white-space:pre;text-align:start}
#hc-journal-scene-host .${LINES_CLASS} .chosen{background:${rgba(LOOK.hairline, 0.32)}}
#hc-journal-scene-host .${LINES_CLASS} .caret{display:inline-block;width:0;height:1.05em;vertical-align:-0.2em;margin-inline-end:-0.125rem;border-inline-start:0.125rem solid ${LOOK.inkLoud};animation:hc-journal-caret 1.06s steps(1) infinite}
#hc-journal-scene-host .${LINES_CLASS} .folio{position:absolute;left:0;right:0;text-align:center;white-space:nowrap;letter-spacing:0;color:${LOOK.inkQuiet}}
@keyframes hc-journal-caret{50%{opacity:0}}
@media (prefers-reduced-motion: reduce){#hc-journal-scene-host .${LINES_CLASS} .caret{animation:none}#hc-journal-scene-host .${LINES_CLASS}{transition:none}}
`
