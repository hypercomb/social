// revolucionstyle.com/decor/artifacts/header/header-mirror.ts
//
// THE HEADER, MIRRORED IN THE PAGE FOR ASSISTIVE TOOLS.
//
// The header is painted into the 3D pass so the smoke can cross it
// (header-decor.ts). A picture is nothing to a screen reader, so the same
// words stand in the page as well: a heading and a time, in the surface the
// scene is drawn on, out of sight and in reading order. Nothing is painted
// twice: the page's copy is visually hidden, never transparent text over the
// canvas, so it cannot be seen beside the painted one, selected, or pressed.
//
// The words are the painted header's own (`HeaderSpoken`, header-words.ts),
// so the two never say different things. The frame that hosts the header
// (the scene, through its chrome) calls this with what the header instance
// reports as `spoken`, again whenever that changes, and `unmirrorHeader` when
// it takes the header down (scene/seams/chrome.ts). Nothing here knows of a
// stage or a library: it imports only the words. What it is handed is the
// contract's `DecorSpoken` (kit/decor.ts, version 4), which the header's own
// `HeaderSpoken` is, so any artifact that says what it painted can be
// mirrored the same way.
//
// A TITLE CUT TO BE PAINTED IS SAID WHOLE. A tile's title past the longest
// the header paints is painted cut, with the cut shown (header-words.ts
// `headerTitle`). The frame hands the tile's whole title as `full`, and the
// heading says all of it, but only when it is the title the header painted:
// a `full` that would not be painted as `spoken.title` is someone else's
// title, and the painted words stand.

import type { DecorSpoken } from '../../kit/decor.js'
import { headerOneLine, headerTitle } from './header-words.js'

/** The class the mirror is found by in its surface. */
export const HEADER_MIRROR_CLASS = 'hc-journal-header-mirror'

/** Out of sight, still read: the usual visually-hidden rule. No colour, no
 *  size of type: nothing of it is ever drawn. */
const HIDDEN =
  'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;'
  + 'clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap'

/**
 * Stand the header's words in `host` for assistive tools, or bring the ones
 * already there up to date. Answers the mirror: a `<header>` holding an
 * `<h1>` with the title and, when the entry has a time, a `<time>` with the
 * date. It is put first in the surface, so it is read before the scene.
 * `full` is the tile's whole title, said in place of a title painted cut.
 */
export function mirrorHeader(host: HTMLElement, spoken: DecorSpoken, full?: string): HTMLElement {
  const doc = host.ownerDocument
  let mirror = host.querySelector<HTMLElement>(`:scope > .${HEADER_MIRROR_CLASS}`)
  if (!mirror) {
    mirror = doc.createElement('header')
    mirror.className = HEADER_MIRROR_CLASS
    mirror.style.cssText = HIDDEN
    host.insertBefore(mirror, host.firstChild)
  }
  let heading = mirror.querySelector('h1')
  if (!heading) {
    heading = doc.createElement('h1')
    mirror.append(heading)
  }
  const whole = headerOneLine(full)
  const said = whole && headerTitle(whole) === spoken.title ? whole : spoken.title
  if (heading.textContent !== said) heading.textContent = said
  let time = mirror.querySelector('time')
  if (!spoken.date) time?.remove()
  else {
    if (!time) {
      time = doc.createElement('time')
      mirror.append(time)
    }
    time.dateTime = spoken.datetime ?? ''
    if (time.textContent !== spoken.date) time.textContent = spoken.date
  }
  return mirror
}

/** Take the header's words out of `host`. Nothing there, nothing done. */
export function unmirrorHeader(host: HTMLElement): void {
  host.querySelector(`:scope > .${HEADER_MIRROR_CLASS}`)?.remove()
}
