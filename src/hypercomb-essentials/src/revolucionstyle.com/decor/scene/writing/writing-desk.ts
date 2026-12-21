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
// SET AS THE SHEET SETS IT, DRAWN WHERE THE SHEET PAINTS IT (W3-R19). The
// box keeps no typesetting of its own: the font is the look's spelling of
// the set's hand (`writingFont`), each run of a line stands in a box as wide
// as the set says, after the runs before it, as the sheet's painter lays
// them, and a letter a browser spaces otherwise than a canvas has a box of
// its own. Compared pixel for pixel with the scroll's own painter: the words
// typed are the words painted, letter on letter.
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
// ON THE SHEET, AT ITS SIZE (W2-CT, MS1.12). The lines lie on the page the
// artifact states and nowhere else: clipped to it, with nothing behind them
// (no leaf, no plate, no box: the sheet itself is the paper), in the hand
// the sheet paints in, at the size and the weight it paints them. What is
// typed is where and how it will be painted. The caret is a nib's stroke of
// ink, not the browser's; the text area under the lines is never set smaller
// than a rem, so a phone does not zoom in on it while it is written in.
//
// EVERY WORD STAYS READABLE WHILE IT IS WRITTEN. Where the sheet is drawn so
// small that its hand would be smaller than the look's smallest text
// (journal-look `SMALLEST_TEXT_REM`, 13 px at the reader's rem: a phone, or a
// sheet that is a small thing in its room), the SHEET ITSELF is brought
// toward the reader while it is written on (the stage's `bring`): drawn
// larger, in front of the room, until its hand is that size or its page is
// as wide as the screen leaves room for, and laid where its page is on the
// screen. Nothing is laid over it: no leaf, no plate, no shadow, no second
// sheet; the lines lie on the page of the sheet brought near, clipped to it,
// at the size it is drawn there. The lines come forward with the sheet, in
// the look's time and ease for a step into depth (at once where less motion
// is asked for), and the sheet goes back when the pen is put down. A stage
// that cannot bring a sheet near leaves the lines where the sheet lies.
//
// A TOOL ASKS TO WRITE (contract version 3, `DecorAsk`). A press on the pen
// asks to write and the pen (a `tool`) has no page: the box opens on the
// room's surface (the artifact standing in the `surface` role, else the
// first that has a page), and when it closes the pen is told it is set down
// (`carried(false)`), so it lies down again from its writing posture.
// Anything else with no page that asks opens no box.
//
// One desk per scene: it writes on that scene's stage and goes with it.

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import type { DecorSpot, DecorStage } from '../../stage/decor-stage.js'
import { domMeasurer, type TextMeasurer } from '../../kit/text-layout.js'
import { EASE, LOOK, MOTION, SMALLEST_TEXT_REM, SPACE, TYPE, TYPE_FAMILY, easeCss, fontOf, rgba } from '../../look/journal-look.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { sceneService, sceneSheet } from '../scene-host.js'
import {
  deskTypeset, writingFont, writingLetterBoxes, writingLineAt, writingOffsetAt, writingPieces, writingRowEnd, writingRunsAt, writingXOf,
  type WritingLine, type WritingPage, type WritingTypeset,
} from './writing-lines.js'
import { WritingAids, aidsRailWide, type WritingAid, type WritingAidWords } from './writing-aids.js'
import { en as ENGLISH } from './words/words.json'

/** The scene a desk writes in. */
export interface WritingScene {
  readonly host: HTMLElement
  /** The stage written on. What stands there, where each belongs and how to
   *  tell one it is set down are what a tool's ask to write needs; bringing
   *  a sheet near (and whether less motion is asked for) is what keeps a
   *  small sheet's words readable. */
  readonly stage: Pick<DecorStage, 'page' | 'shape' | 'still' | 'write'> & Partial<Pick<DecorStage, 'names' | 'role' | 'carried' | 'bring' | 'calm'>>
  /** Where an artifact stands on the surface. */
  spot(name: string): DecorSpot | undefined
  /** What is written on an artifact now. */
  written(name: string): string | undefined
  /** Keep an artifact's words on its tile. */
  keep(name: string, text: string): Promise<void>
  /** The things in the room that tell a page something, for the box's rail
   *  and what it offers (writing-aids.ts). Left out, or none: the box stands
   *  alone, on the sheet where it lies. */
  aids?(name: string): readonly WritingAid[]
}

// ── its words ─────────────────────────────────────────────────────────

/** Every key the box says, in its own fragment (words/words.json). */
export const WRITING_KEYS = {
  invite: 'journal.writing.invite',
  called: 'journal.writing.called',
  folio: 'journal.writing.folio',
  rail: 'journal.writing.rail',
  offered: 'journal.writing.offered',
  up: 'journal.writing.line-up',
  down: 'journal.writing.line-down',
  done: 'journal.writing.done',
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
}

const LINES_CLASS = 'hc-journal-scene-writing-lines'

/** The text area's letters are never smaller than this, in rem, so a phone
 *  does not zoom in on it when it takes the pen. */
const TYPE_LEAST_REM = 1
/** A second press this soon after the first (ms), and this near it (rem),
 *  takes the word. A browser does not count presses for a pointer. */
const TWICE_MS = 500
const TWICE_REM = 0.625

/** The room kept round a sheet's page brought near, on every side, in rem. */
const NEAR_MARGIN_REM = SPACE.xs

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

/** A box on the screen, in px. */
interface Box {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/**
 * Where a sheet drawn at `spot` is to be brought so its hand, drawn at
 * `hand` px where it lies, reads at `least` px: scaled until it does, or
 * until its page is as wide as the screen leaves room for, its page kept
 * where it was as far as the screen allows. Answers the sheet's spot and its
 * page there; null where it needs no bringing or cannot grow.
 */
export function nearerSheet(
  spot: DecorSpot,
  shape: { readonly x: number; readonly y: number },
  page: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number },
  hand: number,
  screen: { readonly width: number; readonly seen: number; readonly least: number; readonly margin: number },
): { readonly spot: DecorSpot; readonly page: Box } | null {
  const tall = spot.width * (shape.y / shape.x)
  const lies: Box = {
    left: spot.x - spot.width / 2 + page.left * spot.width,
    top: spot.y - tall / 2 + page.top * tall,
    width: (page.right - page.left) * spot.width,
    height: (page.bottom - page.top) * tall,
  }
  if (!(hand > 0) || !(lies.width > 0) || hand >= screen.least - 1e-6) return null
  const room = screen.width - 2 * screen.margin
  const by = Math.min(screen.least / hand, room / lies.width)
  if (!(by > 1 + 1e-3)) return null
  const width = lies.width * by, height = lies.height * by
  const middle = { x: lies.left + lies.width / 2, y: lies.top + lies.height / 2 }
  const left = Math.max(screen.margin, Math.min(middle.x - width / 2, screen.width - screen.margin - width))
  const top = Math.max(screen.margin, Math.min(middle.y - height / 2, screen.seen - screen.margin - height))
  const across = spot.width * by, down = tall * by
  return {
    page: { left, top, width, height },
    spot: { x: left - page.left * across + across / 2, y: top - page.top * down + down / 2, width: across },
  }
}

/**
 * Where a sheet drawn at `spot` is brought so its page fills the screen
 * (D-45: the text editor is full screen): as large as fits beside the rail
 * (`inset`, at the leading edge) within the margin, its page in the middle of
 * that room, its hand (`hand.drawn` where it lies) never under `hand.least`.
 * Answers the sheet's spot and its page there; null where the
 * sheet has no page to fill it with.
 */
export function fullSheet(
  spot: DecorSpot,
  shape: { readonly x: number; readonly y: number },
  page: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number },
  screen: { readonly width: number; readonly seen: number; readonly margin: number; readonly inset: number },
  hand?: { readonly drawn: number; readonly least: number },
): { readonly spot: DecorSpot; readonly page: Box } | null {
  const tall = spot.width * (shape.y / shape.x)
  const wide = (page.right - page.left) * spot.width, high = (page.bottom - page.top) * tall
  const roomWide = screen.width - screen.inset - 2 * screen.margin, roomHigh = screen.seen - 2 * screen.margin
  if (!(wide > 0) || !(high > 0) || !(roomWide > 0) || !(roomHigh > 0)) return null
  // As large as fits, and never a hand under the smallest text: a page that
  // cannot fit at that hand starts at the room's leading edge and its top.
  const least = hand && hand.drawn > 0 ? hand.least / hand.drawn : 0
  const by = Math.max(Math.min(roomWide / wide, roomHigh / high), least)
  const width = wide * by, height = high * by
  const left = screen.inset + screen.margin + Math.max(0, (roomWide - width) / 2)
  const top = screen.margin + Math.max(0, (roomHigh - height) / 2)
  const across = spot.width * by, down = tall * by
  return {
    page: { left, top, width, height },
    spot: { x: left - page.left * across + across / 2, y: top - page.top * down + down / 2, width: across },
  }
}

/** The room left around a sheet that fills the screen, in rem: the paper's own edge shows past its page. */
export const FULL_MARGIN_REM = 1

export class WritingDesk {
  readonly #scene: WritingScene
  /** The rail and what is offered, while the pen is down and the room has aids. */
  #aids: WritingAids | null = null
  #box: HTMLTextAreaElement | null = null
  /** The tool that asked to write, while the box it asked for is open. */
  #tool: string | null = null
  /** Where the sheet written on was brought near, while it is. */
  #near: DecorSpot | null = null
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
   *  from what is written on it. Asked by a tool (an artifact in the `tool`
   *  role with no page: the pen), the box opens on the room's surface, and
   *  the tool is told it is set down when the box closes. Anything else with
   *  no page opens no box. */
  write(asked: string, opening?: string): void {
    const { host, stage } = this.#scene
    if (this.#box) return
    // A tool asks for the surface's page; anything else with no page, for none.
    const name = stage.page(asked) ? asked : stage.role?.(asked) === 'tool' ? this.#surface() : null
    if (!name) return
    this.#tool = name === asked ? null : asked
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
    const aids = this.#scene.aids?.(name) ?? []
    if (aids.length) {
      const said: WritingAidWords = {
        rail: writingWord(WRITING_KEYS.rail), offered: writingWord(WRITING_KEYS.offered),
        up: writingWord(WRITING_KEYS.up), down: writingWord(WRITING_KEYS.down), done: writingWord(WRITING_KEYS.done),
      }
      this.#aids = new WritingAids(host, box, aids, said, () => box.blur())
    }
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

  /** Keep the box on the page it writes on: where the page lies on the
   *  sheet, as large as the sheet is drawn, the sheet brought near where it
   *  is drawn too small to read (see the head of this file). */
  seat(): void {
    const box = this.#box, stage = this.#scene.stage, host = this.#scene.host
    const name = box?.dataset['name'] ?? ''
    const spot = this.#scene.spot(name), shape = stage.shape(name), page = stage.page(name)
    if (!box || !spot || !shape || !page) return
    const tall = spot.width * (shape.y / shape.x)
    // The page as it lies on the sheet.
    const lies: Box = {
      left: spot.x - spot.width / 2 + page.left * spot.width,
      top: spot.y - tall / 2 + page.top * tall,
      width: (page.right - page.left) * spot.width,
      height: (page.bottom - page.top) * tall,
    }
    let at = lies, line = lies.height / page.lines
    this.#place(box, at, line, page.spacing)
    let set = this.#typeset(box.value)
    // The hand as the sheet draws it where it lies; too small, the sheet is
    // brought near, where the stage can bring it.
    const rem = remPx()
    const hand = set.size * Math.min(lies.width / set.measure, line / set.line)
    const screenWide = host.clientWidth || innerWidth
    // With the rail up the editor is the whole screen: the sheet fills it.
    const railWide = aidsRailWide(screenWide, rem)
    this.#aids?.stand(railWide)
    const near = stage.bring && this.#aids
      ? fullSheet(spot, shape, page, { width: screenWide, seen: seenDown(host), margin: FULL_MARGIN_REM * rem, inset: railWide }, { drawn: hand, least: SMALLEST_TEXT_REM * rem })
      : stage.bring
      ? nearerSheet(spot, shape, page, hand, {
        width: host.clientWidth || innerWidth,
        seen: seenDown(host),
        least: SMALLEST_TEXT_REM * rem,
        margin: NEAR_MARGIN_REM * rem,
      })
      : null
    const was = this.#near
    if (near) {
      at = near.page
      line = at.height / page.lines
      this.#place(box, at, line, page.spacing)
      set = this.#typeset(box.value)
      // Already near (the surface moved): there at once, with the lines.
      stage.bring!(name, near.spot, !!was)
      this.#near = near.spot
    } else if (was) {
      stage.bring?.(name, null, true)
      this.#near = null
    }
    const lines = this.#lines
    if (lines) {
      lines.style.left = `${at.left}px`
      lines.style.top = `${at.top}px`
      lines.style.width = `${at.width}px`
      lines.style.height = `${at.height}px`
      // Brought near just now: the lines come with the sheet, from where its
      // page lay, in the stage's time and ease.
      if (near && !was && !stage.calm) this.#rise(lines, lies, at)
    }
    this.#seat = { ...at, line, across: at.width / set.measure, down: line / set.line }
    this.#render()
  }

  /** The lines come forward from where the page lay to where it is brought,
   *  as the sheet does (CSS: `transition` on the lines, the look's depth). */
  #rise(lines: HTMLElement, from: Box, to: Box): void {
    lines.style.transition = 'none'
    lines.style.transform = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`
    void lines.offsetWidth
    lines.style.transition = ''
    lines.style.transform = ''
  }

  /** The sheet written on goes back to where it stands, if it was brought near. */
  #sendBack(name: string, now: boolean): void {
    if (!this.#near) return
    this.#near = null
    this.#scene.stage.bring?.(name, null, now)
  }

  /** The room's surface: what a tool's ask to write opens the box on. The
   *  artifact standing in the `surface` role, else the first with a page. */
  #surface(): string | null {
    const stage = this.#scene.stage
    const names = stage.names ?? []
    const paged = names.filter(name => !!stage.page(name))
    return paged.find(name => stage.role?.(name) === 'surface') ?? paged[0] ?? null
  }

  /** The tool that asked for the box is set down again. */
  #setTool(): void {
    const tool = this.#tool
    this.#tool = null
    if (tool) this.#scene.stage.carried?.(tool, false)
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
    this.#sendBack(box?.dataset['name'] ?? '', true)
    this.#setTool()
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
    // Brought near to be written on, it goes back with its words.
    this.#sendBack(name, false)
    this.#setTool()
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
    this.#aids?.drop()
    this.#aids = null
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

    // The hand in the look's own spelling (writing-lines.ts `writingFont`), in
    // the family the set names, one line of it to the page's ruling.
    lines.style.font = writingFont(set, scale)
    lines.style.fontFamily = set.family
    lines.style.lineHeight = `${seat.line}px`
    lines.style.letterSpacing = `${set.tracking * scale}px`
    // As heavy as the page paints it: its pen over each letter, at this size.
    const pen = set.stroke ? set.stroke(scale) * scale : 0
    lines.style.setProperty('--hc-writing-pen', `${Number.isFinite(pen) && pen > 0 ? pen : 0}px`)
    lines.replaceChildren()
    // The page's own room: what is set lies in it and is clipped to it.
    const leaf = document.createElement('div')
    leaf.className = 'leaf'
    lines.appendChild(leaf)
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
      // Each run stands where the sheet's painter puts it: after the runs
      // before it, as wide as the set says (writingRunsAt), whatever the
      // browser would make of the run before it.
      const stretches = writingRunsAt(set, line)
      let holder: HTMLElement = row
      let holding = -1
      let placed = false
      const put = (at: number): void => {
        if (!caretHere || placed || at !== caret) return
        placed = true
        const mark = document.createElement('span')
        mark.className = 'caret'
        holder.appendChild(mark)
      }
      for (const piece of pieces) {
        const index = stretches.findIndex(stretch => piece.start >= stretch.start && piece.start < stretch.end)
        if (index >= 0 && index !== holding) {
          holding = index
          holder = document.createElement('span')
          holder.className = 'run'
          holder.style.display = 'inline-block'
          holder.style.width = `${stretches[index]!.width * scale}px`
          row.appendChild(holder)
        }
        put(piece.start)
        const span = document.createElement('span')
        span.style.color = piece.ink
        if (piece.selected) span.className = 'chosen'
        // Letters a browser spaces otherwise than the canvas, each where the
        // sheet paints it (writing-lines.ts `writingLetterBoxes`).
        const boxes = holding >= 0 ? writingLetterBoxes(set, stretches[holding]!, piece.start, piece.end) : null
        if (!boxes) span.textContent = set.text.slice(piece.start, piece.end)
        else for (const box of boxes) {
          const letter = document.createElement('span')
          letter.className = 'letter'
          letter.style.display = 'inline-block'
          letter.style.width = `${box.width * scale}px`
          // A full-width stop alone in its box is not at a line's end: kept as wide as it is set.
          letter.style.setProperty('text-spacing-trim', 'space-all')
          letter.textContent = set.text.slice(box.start, box.end)
          span.appendChild(letter)
        }
        holder.appendChild(span)
      }
      put(writingRowEnd(set, line))
      // A caret past the end of an empty line, or on a line of nothing.
      if (caretHere && !placed) put(caret)
      leaf.appendChild(row)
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
 *  show them in the sheet's hand, on the sheet itself, in the daylight inks
 *  the sheet is written in (journal-look `HUE_PAPER`): nothing behind them,
 *  clipped to the page, and as heavy as the page paints them. The caret is a
 *  nib's stroke: a hairline of ink with the nib's point under it, held still
 *  where less motion was asked for. It is the box's focus mark: the box
 *  takes no ring, not even the one a frame hands every focused thing (the
 *  reach's, scene/reach/reach-sheet.ts), since a ring round the page is the
 *  browser's box over the sheet (MS1.12). While the box has focus, and only
 *  then, the caret or the chosen words show where it is. Brought near with
 *  the sheet, the lines travel as the sheet does: the look's depth, its
 *  arriving ease, and not at all where less motion was asked for. */
const WRITING_CSS = `
#hc-journal-scene-host .hc-journal-scene-writing{position:absolute;z-index:3;margin:0;padding:0;border:0;outline:0;resize:none;overflow:hidden;background:transparent;color:transparent;caret-color:transparent;font-style:italic;font-family:${TYPE_FAMILY.hand};box-sizing:border-box}
#hc-journal-scene-host textarea.hc-journal-scene-writing:focus-visible{outline:0}
#hc-journal-scene-host .hc-journal-scene-writing::placeholder{color:transparent}
#hc-journal-scene-host .hc-journal-scene-writing::selection{color:transparent;background:transparent}
#hc-journal-scene-host .${LINES_CLASS}{position:absolute;z-index:3;margin:0;padding:0;box-sizing:border-box;overflow:visible;background:transparent;cursor:text;touch-action:none;user-select:none;-webkit-user-select:none;color:${LOOK.inkLoud};font-kerning:normal;font-variant-ligatures:common-ligatures;transform-origin:0 0;transition:transform ${MOTION.depth}ms ${easeCss(EASE.arrive)}}
#hc-journal-scene-host .${LINES_CLASS} .leaf{position:absolute;inset:0;clip-path:inset(0 -1em);-webkit-text-stroke-width:var(--hc-writing-pen,0px)}
#hc-journal-scene-host .${LINES_CLASS} .row{position:absolute;left:0;right:0;white-space:pre;text-align:start}
#hc-journal-scene-host .${LINES_CLASS} .chosen{background:${rgba(LOOK.hairline, 0.32)}}
#hc-journal-scene-host .${LINES_CLASS} .caret{position:relative;display:inline-block;width:0;height:1em;vertical-align:-0.18em;margin-inline-end:-0.0625em;border-inline-start:0.0625em solid ${LOOK.inkLoud};animation:hc-journal-caret 1.06s steps(1) infinite}
#hc-journal-scene-host .${LINES_CLASS} .caret::after{content:'';position:absolute;bottom:-0.1em;inset-inline-start:-0.16em;width:0.26em;height:0.26em;background:${LOOK.inkLoud};clip-path:polygon(50% 100%,0 0,100% 0)}
#hc-journal-scene-host .${LINES_CLASS} .folio{position:absolute;left:0;right:0;text-align:center;white-space:nowrap;letter-spacing:0;color:${LOOK.inkQuiet}}
@keyframes hc-journal-caret{50%{opacity:0}}
@media (prefers-reduced-motion: reduce){#hc-journal-scene-host .${LINES_CLASS} .caret{animation:none}#hc-journal-scene-host .${LINES_CLASS}{transition:none}}
`
