// hypercomb-shim/src/bootstrap/host-view.ts
//
// THE TWO VIEWS OF A HOST, AND THE SWITCH BETWEEN THEM.
//
// jwize, 2026-12-05, after his phone opened the hive's phone editor from the
// first-visit card: "We need the host mobile with the commmunity not some
// broken version." · "it should also be a minimal build there is no desktop and
// other stuff just the host and the commmunity plus the switch between the
// mobile and desktop views." · "even when I click the mobile the switch comes
// up every refresh."
//
// So the two views are not two packages:
//
//   • MOBILE is the host itself: its own front page (search and the domain's
//     creations, the community) and its hosts setup, drawn by these pinned
//     bytes. No package code runs: main.ts stops before the first dependency.
//   • DESKTOP is the package this browser runs (the built-in `desktop`
//     entrance, or the domain's newest under that name, default-entry.ts).
//
// THE CHOICE IS KEPT, so a refresh never asks again. It is one small document
// in the pool `host:view` ({ v: 1, view }), written through the Store like
// every other durable record — never a browser key. A browser that never chose
// keeps what it ran before: boot does not change what runs.
//
// THE SWITCH is one quiet line at the foot of every page the host draws or
// runs, `mobile · desktop`, the view you are on lit: in the middle of the
// host's own page, in the corner opposite `hosts` over a package. A press keeps the choice
// and starts the page again in that view; desktop on a browser with nothing
// installed opens the desktop entrance first. `?root=mobile` (the `root mobile`
// word) is the same press from the address.

import { isSandboxDoor } from '@hypercomb/core'
import { say as sayInLanguage } from '@hypercomb/runtime/root-screen'
import { manageRecord } from './manage-record'

export type HostView = 'mobile' | 'desktop'

/** The pool the choice is kept in. */
export const HOST_VIEW_POOL = 'host:view'

export const isHostView = (value: unknown): value is HostView => value === 'mobile' || value === 'desktop'

type PoolStore = {
  initialize?: () => Promise<void>
  openPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
  getPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
  getPoolDoc?: (pool: FileSystemDirectoryHandle | undefined, subKey?: string) => Promise<ArrayBuffer | null>
  putPoolDoc?: (pool: FileSystemDirectoryHandle, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }) => Promise<string | null>
}

const store = async (): Promise<PoolStore | undefined> => {
  const found = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.('@hypercomb.social/Store') as PoolStore | undefined
  await found?.initialize?.()
  return found
}

/** The view this browser chose, or null when it never chose. A read never mints the pool. */
export const readHostView = async (): Promise<HostView | null> => {
  try {
    const held = await store()
    const pool = await held?.openPool?.(HOST_VIEW_POOL)
    const bytes = pool ? await held?.getPoolDoc?.(pool) : null
    if (!bytes) return null
    const view = (JSON.parse(new TextDecoder().decode(bytes)) as { view?: unknown } | null)?.view
    return isHostView(view) ? view : null
  } catch { return null }
}

/** Keep the choice. True when it was written. */
export const writeHostView = async (view: HostView): Promise<boolean> => {
  try {
    const held = await store()
    const pool = await held?.getPool?.(HOST_VIEW_POOL)
    if (!pool || !held?.putPoolDoc) return false
    const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, view }))
    return !!(await held.putPoolDoc(pool, bytes.buffer as ArrayBuffer, undefined, { keep: 'current' }))
  } catch { return false }
}

/** Does the host stand alone on this boot, with no package code? Pure. */
export const hostStandsAlone = (view: HostView | null): boolean => view === 'mobile'

/** The view the address asks for (`?root=mobile`, the `root mobile` word), or null. Pure. */
export const viewAskedBy = (search: string): HostView | null => {
  const asked = new URLSearchParams(search).get('root')?.trim().toLowerCase()
  return asked === 'mobile' ? 'mobile' : null
}

/** Set on the document while a host's front page shows its staged presentation (showcase.ts): edge to edge, no switch. */
export const FRONT_ATTRIBUTE = 'data-hc-front'

/** May the switch stand on this page? Not on a managed site door, a published website, a sandbox door, or a
 *  host's front page while it shows its presentation (jwize 2026-12-19: no header or footer, "only for the first page"). */
export const switchStandsHere = (): boolean =>
  !manageRecord()
  && !document.documentElement.hasAttribute(FRONT_ATTRIBUTE)
  && (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ !== true
  && !isSandboxDoor()

const TAG = 'hc-shim-view-switch'

const STYLE = `
:host { all: initial }
:host([hidden]) { display: none }
nav {
  position: fixed; left: 50%; transform: translateX(-50%);
  bottom: calc(.75rem + env(safe-area-inset-bottom, 0px));
  /* Over the host's own page (2147483100) and any package, under the first-visit card (2147483200). */
  z-index: 2147483150;
  display: flex; align-items: center; gap: .15rem; padding: .15rem .3rem; border-radius: 99px;
  background: rgba(18, 20, 26, .62); font: 13px/1.4 system-ui, sans-serif; letter-spacing: .02em;
}
/* Over a package the foot's middle is the package's own (the empty hive's card): the corner opposite hosts. */
nav[data-place="corner"] { left: auto; right: calc(.75rem + env(safe-area-inset-right, 0px)); transform: none; }
button {
  padding: .15rem .5rem; border: 0; border-radius: 99px; background: none; color: #c9c6be;
  font: inherit; opacity: .6; cursor: pointer; transition: opacity .15s ease, color .15s ease;
}
button[aria-pressed="true"] { opacity: 1; color: #d9a441; cursor: default; }
button:hover, button:focus-visible { opacity: 1; }
button:focus-visible { outline: 2px solid #d9a441; outline-offset: 2px; }
span { color: #8d8a83; opacity: .6; }
@media (prefers-reduced-motion: reduce) { button { transition: none; } }
`

/** What a press reaches for, handed in so the switch can be tested. */
export type SwitchPress = (view: HostView) => void

class ViewSwitchElement extends HTMLElement {
  readonly #root = this.attachShadow({ mode: 'open' })
  current: HostView = 'mobile'
  press: SwitchPress = () => {}

  connectedCallback(): void { this.render() }

  render(): void {
    const style = document.createElement('style')
    style.textContent = STYLE
    const nav = document.createElement('nav')
    nav.setAttribute('aria-label', sayInLanguage('host-view.label', 'View'))
    nav.dataset['place'] = this.current === 'desktop' ? 'corner' : 'middle'
    const views: HostView[] = ['mobile', 'desktop']
    views.forEach((view, at) => {
      if (at) {
        const dot = document.createElement('span')
        dot.textContent = '·'
        dot.setAttribute('aria-hidden', 'true')
        nav.append(dot)
      }
      // A button, never a link: a link invites a second tab on the same hive.
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset['view'] = view
      // The words are the visitor's; the press still takes the name (`root mobile`, `root desktop`).
      button.textContent = sayInLanguage(`host-view.${view}`, view)
      button.setAttribute('aria-pressed', String(view === this.current))
      button.addEventListener('click', () => { if (view !== this.current) this.press(view) })
      nav.append(button)
    })
    this.#root.replaceChildren(style, nav)
  }
}

/** Put the switch up, with the view this page is in lit. Idempotent. */
export const showViewSwitch = (current: HostView, press: SwitchPress): void => {
  if (!switchStandsHere()) return
  if (!customElements.get(TAG)) customElements.define(TAG, ViewSwitchElement)
  const existing = document.querySelector(TAG) as ViewSwitchElement | null
  const element = existing ?? (document.createElement(TAG) as ViewSwitchElement)
  element.current = current
  element.press = press
  if (existing) element.render()
  else document.body.append(element)
}

export const hideViewSwitch = (): void => { document.querySelector(TAG)?.remove() }
