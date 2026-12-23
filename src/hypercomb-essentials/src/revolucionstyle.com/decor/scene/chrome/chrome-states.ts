// revolucionstyle.com/decor/scene/chrome/chrome-states.ts
//
// THE FRAME'S STATES (plan 7.7: empty, loading and error states are
// designed). What the surface shows while the scene is not up:
//
//   loading  the desk is being set out. Said only once it has taken a
//            moment (CHROME_LOADING_DELAY_MS), so a quick scene never
//            flashes it; nothing moves for attention while it waits.
//   empty    the scene has nothing to draw: none of the parts the journal is
//            drawn from has loaded here (the registry knows no word the view
//            declares and the tile asks for none it knows). Never a dead
//            end: it says what is missing, the words that try again, and
//            the way back.
//   error    the scene could not be drawn. Alert words beside an icon, what
//            failed and what to do, a way to try again where there is one,
//            the entry read as a page instead (`journal page`, where the
//            scene offers it), and the way back.
//
// A state is one element on the surface; showing another replaces it, and
// showing none takes it away. Every word is asked of chrome-words.ts.
//
// WHAT A SCREEN READER HEARS. The loading and empty states are said through
// one live region the surface keeps for as long as it stands (`said`), not
// through the card: a live region's first words are often not read when the
// region arrives already holding them, so the region is there, empty, from
// the start and only its words change. The loading words are said when they
// are shown, after the same moment; the empty words a beat after the card,
// so a region the surface was made with that very moment is already heard.
// The error is a `role=alert`, read as it arrives. Nothing is `aria-busy`:
// a busy region's changes are held back until it is not busy, and a
// surface that is taken away while loading would never stop being busy.

import { JOURNAL_VIEW } from '../../kit/decor.js'
import { CHROME_LOADING_DELAY_MS } from './chrome-sheet.js'
import { chromeWord, chromeWordAround, type ChromeWordKey } from './chrome-words.js'

/** Why the scene could not be drawn: no way to draw it here, or no WebGL. */
export type SceneFailure = 'renderer' | 'webgl'

/** A state the frame can show while the scene is not up. */
export type SceneState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'empty'; readonly leave: () => void; readonly retry?: () => void }
  | {
    readonly kind: 'error'; readonly why: SceneFailure; readonly leave: () => void; readonly retry?: () => void
    /** Read the entry as a page instead: the flat journal (W3-12 F24). */
    readonly page?: () => void
  }

/** The words a participant types to open the journal again. */
export const OPEN_JOURNAL_COMMAND = JOURNAL_VIEW

/** How long after the empty card its words are said, in milliseconds: long
 *  enough for a live region made with the surface to be heard first. */
export const SAID_AFTER_MS = 150

const STATE_CLASS = 'hc-journal-scene-state'
/** The surface's live region: what the loading and empty states say. */
export const SAID_CLASS = 'hc-journal-scene-said'
const SVG = 'http://www.w3.org/2000/svg'

/** The state on the surface now, if one is shown. */
export const shownState = (host: HTMLElement): HTMLElement | null =>
  host.querySelector<HTMLElement>(`:scope > .${STATE_CLASS}`)

/** The surface's live region, made (empty) the first time it is asked for. */
export function said(host: HTMLElement): HTMLElement {
  let region = host.querySelector<HTMLElement>(`:scope > .${SAID_CLASS}`)
  if (region) return region
  region = document.createElement('p')
  region.className = SAID_CLASS
  region.setAttribute('role', 'status')
  region.setAttribute('aria-live', 'polite')
  region.setAttribute('aria-atomic', 'true')
  host.appendChild(region)
  return region
}

/** The words waiting to be said on each surface, so a newer state stops them. */
const saying = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()

/** Say words in the surface's live region after a while; a later state, or
 *  none, stops them. */
function sayLater(host: HTMLElement, words: string, after: number): void {
  const region = said(host)
  saying.set(host, setTimeout(() => {
    saying.delete(host)
    if (host.isConnected) region.textContent = words
  }, after))
}

/** Show a state on the surface, in place of any shown before; null shows none. */
export function showState(host: HTMLElement, state: SceneState | null): HTMLElement | null {
  shownState(host)?.remove()
  clearTimeout(saying.get(host))
  saying.delete(host)
  said(host).textContent = ''
  if (!state) return null
  const element = stateElement(state)
  host.appendChild(element)
  if (state.kind === 'loading') sayLater(host, spoken(element), CHROME_LOADING_DELAY_MS)
  else if (state.kind === 'empty') sayLater(host, spoken(element), SAID_AFTER_MS)
  return element
}

/** A card's words for the live region: its title, ended as a sentence in its
 *  own script so a reader pauses there, and then its body. */
function spoken(element: HTMLElement): string {
  const [heading = '', ...rest] = [...element.querySelectorAll(`.${STATE_CLASS}-title, .${STATE_CLASS}-body`)]
    .map(part => (part.textContent ?? '').trim())
    .filter(Boolean)
  if (!rest.length) return heading
  const ended = /[.!?。！？।]$/u.test(heading) ? heading
    : /[぀-ヿ一-鿿]/u.test(heading) ? `${heading}。`
      : /[ऀ-ॿ]/u.test(heading) ? `${heading}।` : `${heading}.`
  return [ended, ...rest].join(' ')
}

function stateElement(state: SceneState): HTMLElement {
  const section = document.createElement('section')
  section.className = STATE_CLASS
  section.dataset['state'] = state.kind
  const card = document.createElement('div')
  card.className = `${STATE_CLASS}-card`
  section.appendChild(card)

  if (state.kind === 'loading') {
    card.append(title('journal.chrome.loading.title'), body('journal.chrome.loading.body'))
    return section
  }

  if (state.kind === 'empty') {
    card.append(
      mark(HEXAGON),
      title('journal.chrome.empty.title'),
      body('journal.chrome.empty.body', OPEN_JOURNAL_COMMAND),
      actions(choices(state.leave, state.retry)),
    )
    return section
  }

  section.setAttribute('role', 'alert')
  card.append(
    mark(ALERT),
    title(state.why === 'webgl' ? 'journal.chrome.webgl.title' : 'journal.chrome.renderer.title'),
    body(state.why === 'webgl' ? 'journal.chrome.webgl.body' : 'journal.chrome.renderer.body'),
    actions(choices(state.leave, state.retry, state.page)),
  )
  return section
}

/** The one primary action is the one that may mend it: trying again where
 *  that can help, else reading the entry as a page where that is offered,
 *  else the way back. */
function choices(leave: () => void, retry?: () => void, page?: () => void): HTMLButtonElement[] {
  const first = retry ? 'retry' : page ? 'page' : 'back'
  const out: HTMLButtonElement[] = []
  if (retry) out.push(button('primary', 'journal.chrome.retry', retry))
  if (page) out.push(button(first === 'page' ? 'primary' : 'secondary', 'journal.chrome.page', page))
  out.push(button(first === 'back' ? 'primary' : 'secondary', 'journal.chrome.back', leave))
  return out
}

function title(key: ChromeWordKey): HTMLElement {
  const heading = document.createElement('h2')
  heading.className = `${STATE_CLASS}-title`
  heading.textContent = chromeWord(key)
  return heading
}

/** A paragraph of the state's words; a command in it is set in its own type. */
function body(key: ChromeWordKey, command?: string): HTMLElement {
  const paragraph = document.createElement('p')
  paragraph.className = `${STATE_CLASS}-body`
  if (command === undefined) {
    paragraph.textContent = chromeWord(key)
    return paragraph
  }
  const [before, after] = chromeWordAround(key, 'command')
  const typed = document.createElement('kbd')
  typed.className = `${STATE_CLASS}-command`
  typed.textContent = command
  paragraph.append(before, typed, after)
  return paragraph
}

function actions(buttons: readonly HTMLButtonElement[]): HTMLElement {
  const row = document.createElement('div')
  row.className = `${STATE_CLASS}-actions`
  row.append(...buttons)
  return row
}

function button(weight: 'primary' | 'secondary', key: ChromeWordKey, press: () => void): HTMLButtonElement {
  const pressed = document.createElement('button')
  pressed.type = 'button'
  pressed.className = `${STATE_CLASS}-${weight}`
  pressed.textContent = chromeWord(key)
  pressed.onclick = () => press()
  return pressed
}

// ── marks ─────────────────────────────────────────────────────────────
// Drawn in the colour of the words around them (`currentColor`), so the
// sheet gives them their role and no mark carries a colour of its own.

/** A hexagon, the hive's own shape: the empty state's mark. */
const HEXAGON = ['M12 2.5 20.5 7.25v9.5L12 21.5 3.5 16.75v-9.5Z']
/** A ring with a stroke and a point in it: the error's icon. */
const ALERT = ['M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Z', 'M12 7.5v6', 'M12 16.25v.5']
/** Two strokes crossed: the way out's mark. Its words are its label. */
const CROSS = ['M6.5 6.5l11 11', 'M17.5 6.5l-11 11']

/** The way out's mark, for the close button. */
export const closeMark = (): SVGSVGElement => mark(CROSS, 'hc-journal-scene-close-mark')

/** One step back: an arrow pointing the way the reading came from. */
const ARROW = ['M14.5 6.5l-5.5 5.5 5.5 5.5']

/** The way back's mark, for the same button where it steps one level up
 *  (W3-12 owed 1): an arrow, never the cross, which says "out". */
export const backMark = (): SVGSVGElement => mark(ARROW, 'hc-journal-scene-close-mark')

function mark(paths: readonly string[], className = `${STATE_CLASS}-mark`): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('class', className)
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  for (const d of paths) svg.appendChild(stroke(d))
  return svg
}

/** One stroked path in the mark's colour. */
function stroke(d: string): SVGPathElement {
  const path = document.createElementNS(SVG, 'path')
  path.setAttribute('d', d)
  path.setAttribute('fill', 'none')
  path.setAttribute('stroke', 'currentColor')
  path.setAttribute('stroke-width', '1.75')
  path.setAttribute('stroke-linecap', 'round')
  path.setAttribute('stroke-linejoin', 'round')
  return path
}
