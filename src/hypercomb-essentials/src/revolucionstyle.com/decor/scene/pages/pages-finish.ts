// revolucionstyle.com/decor/scene/pages/pages-finish.ts
//
// THE ROW A PAGE IS FINISHED ON. Whatever ends a piece of work here (sending
// a page, sharing it, publishing what a visitor sent, inviting people) stands
// in ONE place: along the bottom of the surface, over the bar, as wide as the
// surface, whichever way the page was written. It is never a line somewhere
// in the words, so nobody has to look for it, and nobody takes a page for
// sent that is only kept.
//
// Each leaf has its own end (`JournalPages`); where a leaf has none, the row
// is not there. What is said over the button is where the page stands now.

import { HIVE_APP_ORIGIN } from '../../../../sharing/hive-link.js'
import type { PagesSends } from './journal-pages.js'
import { PAGES_CLASS as C } from './pages-sheet.js'
import { pagesWord as say } from './pages-words.js'

/** An empty end: `send` is the class every end wears. */
export function endNode(): HTMLElement {
  const node = document.createElement('div')
  node.className = `${C}-send`
  node.setAttribute('aria-live', 'polite')
  node.addEventListener('click', event => event.stopPropagation())
  return node
}

/** A line over the buttons. */
export function endLine(text: string): HTMLElement {
  const line = document.createElement('p')
  line.textContent = text
  return line
}

/** A button of an end, the whole row wide. `main`: the one that finishes it. */
export function endPress(text: string, act: () => void, main = false): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = `${C}-press`
  button.textContent = text
  if (main) button.dataset['main'] = ''
  button.addEventListener('click', event => { event.stopPropagation(); act() })
  return button
}

/** Hand somebody an address: the device's own way of sharing where it has one, else copied. False where neither went. */
export async function giveLink(address: string, title: string): Promise<'shared' | 'copied' | 'no'> {
  const url = /^[a-z]+:\/\//i.test(address) ? address : `https://${address}`
  const touch = !!globalThis.matchMedia?.('(pointer: coarse)').matches
  if (touch && typeof navigator.share === 'function') {
    try { await navigator.share({ title, url }); return 'shared' } catch (error) { if ((error as Error)?.name === 'AbortError') return 'no' }
  }
  try { await navigator.clipboard.writeText(url); return 'copied' } catch { return 'no' }
}

/** A button that hands the address over, and says so where it was copied. */
export function linkPress(text: string, copied: string, address: string, title: string, main = false): HTMLButtonElement {
  const button = endPress(text, () => {
    void giveLink(address, title).then(came => { if (came !== 'no') button.textContent = came === 'copied' ? copied : text })
  }, main)
  return button
}

export interface PageEnd {
  readonly node: HTMLElement
  /** The page changed: say again where it stands. */
  look(): void
  /** Ask about sending it now. */
  ask(): void
}

export interface PageEndRoom {
  readonly sends: PagesSends
  here(): boolean
  /** The page has pictures. */
  pictures(): boolean
  /** The first part the page still lacks before it can go, and the way to it. */
  lacks(): { readonly called: string; open(): void } | null
  /** It went. */
  sent(): void
  /** Begin another; absent, there is no way to from here. */
  another?: (() => void) | undefined
}

/** The end of the page being written: what it still needs, then sending it, then that it is sent. */
export function pageEnd(room: PageEndRoom): PageEnd {
  const node = endNode()
  // While it asks or sends, a change on the page does not redraw it.
  // `wants`: it was asked to ask, and that outlives a change that comes before the answer.
  let busy = false, looked = 0, wants = false
  const where = (then: (at: Awaited<ReturnType<PagesSends['at']>>) => void): void => {
    const mine = ++looked
    void room.sends.at().catch(() => null).then(at => { if (room.here() && !busy && mine === looked) then(at) })
  }
  const show = (at: Awaited<ReturnType<PagesSends['at']>>): void => {
    delete node.dataset['asks']
    const lacks = room.lacks()
    if (lacks) { node.replaceChildren(endPress(say('next.part', { part: lacks.called }), lacks.open, true)); return }
    if (!at) { node.replaceChildren(); return }
    const { host, standing } = at
    const line = endLine(standing ? say(`sent.${standing}`, { host }) : say('send.ready', { host }))
    if (standing === 'waiting' || standing === 'seen') {
      line.dataset['done'] = ''
      const link = room.sends.link?.() ?? ''
      node.replaceChildren(line, ...(room.another ? [endPress(say('start.new'), room.another)] : []), ...(link ? [endPress(say('keep'), () => keeps(host, link))] : []))
      return
    }
    node.replaceChildren(line, endPress(standing ? say('send.again') : say('send', { host }), () => ask(host), true))
  }
  /** The way from a guest to a host of their own: offered once the page is sent, never asked for. */
  const keeps = (host: string, link: string): void => {
    busy = true
    const hive = document.createElement('a')
    hive.className = `${C}-press`
    hive.href = HIVE_APP_ORIGIN; hive.target = '_blank'; hive.rel = 'noopener noreferrer'
    hive.textContent = say('keep.open')
    hive.style.textDecoration = 'none'
    node.replaceChildren(endLine(say('keep.hive', { host })), endLine(say('keep.host', { host })), hive,
      linkPress(say('keep.copy'), say('waiting.invited'), link, host), endPress(say('send.back'), again))
  }
  const look = (): void => {
    if (busy) return
    where(at => {
      const now = wants
      wants = false
      if (now && at && at.standing !== 'waiting' && at.standing !== 'seen' && !room.lacks()) ask(at.host)
      else show(at)
    })
  }
  const again = (): void => { busy = false; look() }
  const ask = (host: string): void => {
    busy = true
    node.dataset['asks'] = ''
    const pictures = room.pictures() ? say('send.pictures') : ''
    const yes = endPress(say('send.yes'), () => { void go(host) }, true)
    node.replaceChildren(endLine(say('send.ask', { host })), ...(pictures ? [endLine(pictures)] : []), yes, endPress(say('send.no'), again))
    yes.focus({ preventScroll: true })
  }
  const go = async (host: string): Promise<void> => {
    node.replaceChildren(endLine(say('send.going')))
    const came = await room.sends.send().catch(() => 'unreached' as const)
    if (!room.here()) return
    if (came === 'sent') { again(); room.sent(); return }
    node.replaceChildren(endLine(say(`send.${came}`, { host })), endPress(say('send.back'), again))
  }
  return { node, look, ask: () => { wants = true; look() } }
}
