// revolucionstyle.com/decor/scene/seams/chrome.ts
//
// SEAM (CT11): the frame, and what the scene says when it cannot be shown.
// Owner once its stage starts: W1-05.
//
// Today's dark frame. THE PAGE IS BARE ON PURPOSE (jwize, 2026-12-05): the
// journal's header, and under it the scene. Nothing else — no hint line, no
// panel. What a press does is found by pressing. The header lies BEHIND the
// scene (the canvas is clear where nothing is drawn), so the smoke crosses in
// front of the words and the two read as one picture.

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import { titleForLabel } from '../../../../commands/decoration-kind-index.js'
import { sceneService, sceneSheet } from '../scene-host.js'

/** Why there is no scene: nothing to show, no way to draw it here, or no
 *  WebGL to draw it with. */
export type SceneEmpty = 'nothing' | 'renderer' | 'webgl'

export interface SceneChrome {
  /** The surface the stage draws into: the whole viewport between the rails,
   *  a dim room behind a transparent canvas. */
  frame(): HTMLElement
  /** The page's own words on the surface: the journal's header above the
   *  scene, and a way out. The header is the tile's name; standing nowhere,
   *  it is the view's. */
  dress(host: HTMLElement, at: readonly string[], leave: () => void): void
  /** The header `dress` put on the surface. */
  header(host: HTMLElement): HTMLElement | null
  /** What is said on going back to the hexagons with no scene. */
  empty(why: SceneEmpty): string
}

export const sceneChrome: SceneChrome = {
  frame() {
    const host = document.createElement('div')
    host.id = 'hc-journal-scene-host'
    host.setAttribute('data-consumes-wheel', '')
    host.style.cssText =
      'position:fixed;top:0;bottom:0;' +
      'left:var(--hc-inset-left,0px);right:var(--hc-inset-right,0px);' +
      'z-index:150;overflow:hidden;' +
      'background:radial-gradient(ellipse at 50% 55%,#2a1c12 0%,#120b07 60%,#070403 100%)'
    document.body.appendChild(host)
    return host
  },

  dress(host, at, leave) {
    sceneSheet(host, 'chrome', CHROME_CSS)

    const name = at.at(-1) ?? ''
    const fallback = sceneService<I18nProvider>(I18N_IOC_KEY)?.t('view.journal')
    const header = document.createElement('h1')
    header.className = 'hc-journal-scene-header'
    // A tile with no title of its own is read from its name: cigar-journal
    // is "cigar journal".
    header.textContent = (name && (titleForLabel(name) || name.replace(/[-_]+/g, ' ')))
      || (fallback && fallback !== 'view.journal' ? fallback : 'Journal')

    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'hc-journal-scene-close'
    close.textContent = '×'
    close.title = 'Leave the journal'
    close.setAttribute('aria-label', close.title)
    close.onclick = () => leave()

    host.append(header, close)
  },

  header: host => host.querySelector<HTMLElement>('.hc-journal-scene-header'),

  empty: why => why === 'nothing'
    ? 'Nothing here to show as a journal scene'
    : why === 'renderer'
      ? 'The journal scene could not be drawn here'
      : 'The journal scene needs WebGL, and this browser is not giving it up',
}

/** Brass on espresso, dim until looked for: the lounge's manners. */
const CHROME_CSS = `
#hc-journal-scene-host .hc-journal-scene-close{position:absolute;z-index:5;top:calc(.75rem + env(safe-area-inset-top,0px));right:calc(.75rem + env(safe-area-inset-right,0px));width:2.25rem;height:2.25rem;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(20,12,7,.82);border:1px solid rgba(212,175,55,.45);color:#e8d9ae;cursor:pointer;padding:0;font:1.3rem/1 serif;opacity:.55;transition:opacity .16s ease}
#hc-journal-scene-host .hc-journal-scene-close:hover,#hc-journal-scene-host .hc-journal-scene-close:focus-visible{opacity:1}
#hc-journal-scene-host canvas{z-index:1}
#hc-journal-scene-host .hc-journal-scene-header{position:absolute;z-index:0;top:calc(11% + env(safe-area-inset-top,0px));left:0;margin:0;max-width:92vw;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e8d9ae;font:400 clamp(1.6rem,4.2vw,3.2rem)/1.2 Georgia,"Times New Roman",serif;letter-spacing:.22em;text-transform:uppercase;padding:0 .22em .5em;border-bottom:1px solid rgba(212,175,55,.45);box-sizing:border-box;pointer-events:none;text-shadow:0 2px 18px rgba(0,0,0,.6)}
`
