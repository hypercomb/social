// revolucionstyle.com/decor/scene/seams/chrome.ts
//
// SEAM (CT11): the frame, and what the scene says when it cannot be shown.
// Owner once its stage starts: W1-05.
//
// The frame in daylight (scene/chrome/): a pale warm surface between the
// rails, the room's light washed across it; the journal's header, and under
// it the scene. THE PAGE IS BARE ON PURPOSE (jwize, 2026-12-05): no hint
// line, no panel. What a press does is found by pressing. The header lies
// BEHIND the scene (the canvas is clear where nothing is drawn), so the smoke
// crosses in front of the words and the two read as one picture.
//
// While the scene is being set out the frame says so (after a moment, so a
// quick scene never flashes it), with the way out already on the surface
// when the scene hands it one: a slow or stuck load is never a dead end. It
// can also show, on the surface, that the journal's parts have not loaded
// here, or that the scene could not be drawn: each with what is missing, the
// words that try again and the way back (`state`).

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import { titleForLabel } from '../../../../commands/decoration-kind-index.js'
import { LOOK, type Look } from '../../look/journal-look.js'
import { JOURNAL_FRAME_ID, chromeSheet, paintFrame } from '../chrome/chrome-sheet.js'
import { OPEN_JOURNAL_COMMAND, closeMark, showState, type SceneState } from '../chrome/chrome-states.js'
import { chromeWord } from '../chrome/chrome-words.js'
import { sceneService, sceneSheet } from '../scene-host.js'

/** Why there is no scene: nothing to draw (none of the journal's parts has
 *  loaded here: the registry knows no word the view declares, and the tile
 *  asks for none it knows), no way to draw it here, or no WebGL. */
export type SceneEmpty = 'nothing' | 'renderer' | 'webgl'

export interface SceneChrome {
  /** The surface the stage draws into: the whole viewport between the rails,
   *  in the look given (daylight when none is), behind a transparent canvas.
   *  It says it is loading until `dress` is called. Given the way out, it
   *  shows it at once, so the participant can leave while it loads. */
  frame(look?: Look, leave?: () => void): HTMLElement
  /** The page's own words on the surface: the journal's header above the
   *  scene, and a way out. The header is the tile's name; standing nowhere,
   *  it is the view's. Whatever state was shown goes; a way out `frame`
   *  already showed is kept, and leaves by the `leave` given here. With no
   *  `leave` there is no way out on the surface (the root of a published
   *  door offers none: `sceneLifecycle.closable()`). */
  dress(host: HTMLElement, at: readonly string[], leave?: () => void): void
  /** The header `dress` put on the surface. */
  header(host: HTMLElement): HTMLElement | null
  /** What is said on going back to the hexagons with no scene: what happened
   *  and the words to type next. */
  empty(why: SceneEmpty): string
  /** Show a designed state on the surface (loading, nothing to show, could
   *  not be drawn), in place of any shown before; null takes it away. */
  state(host: HTMLElement, state: SceneState | null): void
}

/** The way out's class: one on the surface, from `frame` or `dress`. */
const CLOSE_CLASS = 'hc-journal-scene-close'

export const sceneChrome: SceneChrome = {
  frame(look = LOOK, leave) {
    const host = document.createElement('div')
    host.id = JOURNAL_FRAME_ID
    host.setAttribute('data-consumes-wheel', '')
    paintFrame(host, look)
    sceneSheet(host, 'chrome', chromeSheet(look))
    showState(host, { kind: 'loading' })
    if (leave) host.appendChild(wayOut(leave))
    document.body.appendChild(host)
    return host
  },

  dress(host, at, leave) {
    showState(host, null)

    const name = at.at(-1) ?? ''
    const view = sceneService<I18nProvider>(I18N_IOC_KEY)?.t('view.journal')
    const header = document.createElement('h1')
    header.className = 'hc-journal-scene-header'
    // A tile with no title of its own is read from its name: cigar-journal
    // is "cigar journal".
    header.textContent = (name && (titleForLabel(name) || name.replace(/[-_]+/g, ' ')))
      || (view && view !== 'view.journal' ? view : chromeWord('journal.chrome.header'))

    const shown = host.querySelector<HTMLButtonElement>(`:scope > .${CLOSE_CLASS}`)
    if (!leave) {
      shown?.remove()
      host.append(header)
    } else if (shown) {
      shown.onclick = () => leave()
      host.insertBefore(header, shown)
    } else host.append(header, wayOut(leave))
  },

  header: host => host.querySelector<HTMLElement>('.hc-journal-scene-header'),

  empty: why => why === 'nothing'
    ? chromeWord('journal.chrome.empty.said', { command: OPEN_JOURNAL_COMMAND })
    : why === 'renderer'
      ? chromeWord('journal.chrome.renderer.said', { command: OPEN_JOURNAL_COMMAND })
      : chromeWord('journal.chrome.webgl.said'),

  state: (host, state) => { showState(host, state) },
}


/** The way out: a round button in the corner, its mark drawn and its words
 *  its label. */
function wayOut(leave: () => void): HTMLButtonElement {
  const close = document.createElement('button')
  close.type = 'button'
  close.className = CLOSE_CLASS
  close.title = chromeWord('journal.chrome.leave')
  close.setAttribute('aria-label', close.title)
  close.appendChild(closeMark())
  close.onclick = () => leave()
  return close
}
