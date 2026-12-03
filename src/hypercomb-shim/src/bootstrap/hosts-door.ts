// hypercomb-shim/src/bootstrap/hosts-door.ts
//
// HOSTS, THE ONE ITEM THE MINIMAL HOST KEEPS ON THE PAGE.
//
// jwize, 2026-12-01, of what a desktop runs at a host's own address: "it's just
// another operating system that we manage from hosts" · "add hosts as a primary
// install item" · "it should allow you to add a new operating system entrance
// signature root to allow the behaviors to be limited to that install. You
// should be able to follow other domains and use there packages as well. You
// should be able to select the items you want active and save a new root
// signature for the install that you can host on your machine."
//
// A root taken at this address runs alone, and the host console steps aside
// for it (main.ts). Everything that could have said `hosts` after that — the
// command line, the rail's launcher — is chrome of the Angular shell, which
// this host does not carry. So a participant who took a root was left on
// whatever it draws, with the address bar as the only way back to the place
// where roots are managed. This is that way: one quiet word in a corner,
// drawn by the host itself, there on every warm page.
//
// WHAT A PRESS DOES
//
//   • the package running here answers the hosts desk's door (`hosts:open`):
//     the DESK opens, on this page, with nothing reloaded. That is where an
//     install is composed — packages on and off, packages of the domains you
//     follow, what runs saved as a root of its own and sent to your host
//     (documentation/packages-window.md).
//   • nothing answers — a root with no desk in it, or a package that did not
//     come up: the page goes to /hosts, the host's own console, which is drawn
//     before any package code and carries the way to the root screen.
//
// It is the host's, not the package's: a root that limits what runs to three
// behaviours still has it, and a package cannot take it away. It steps aside
// while the desk is up, and it never stands on a managed site door, a
// published website or a sandbox door.

import { EffectBus, isSandboxDoor } from '@hypercomb/core'
import { manageRecord } from './manage-record'

/** The host's own management door (main.ts keeps the console up there). */
export const HOSTS_PATH = '/hosts'

/** The effect the hosts desk opens on (essentials sharing/hosts.drone.ts). */
const DESK_OPEN = 'hosts:open'
/** The effect it reports its state on. */
const DESK_RENDER = 'hosts:render'

/** Does the package running here answer the hosts desk's door? */
export const deskAnswers = (): boolean => {
  try { return EffectBus.listens(DESK_OPEN) } catch { return false }
}

/** Where a press on the door goes — pure. */
export const doorLeadsTo = (answers: boolean): 'desk' | 'console' => answers ? 'desk' : 'console'

/** May the door stand on this page at all? Not on a managed site door (the
 *  owner's card and chat, which follows its publisher's package), not on a
 *  published website and not on a sandbox door (which writes nothing). */
export const doorStandsHere = (): boolean =>
  !manageRecord()
  && (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ !== true
  && !isSandboxDoor()

/** Open the hosts desk of the package running here. False when nothing answers. */
export const openHostsDesk = (): boolean => {
  if (!deskAnswers()) return false
  EffectBus.emit(DESK_OPEN, {})
  return true
}

/** A press on the door: the desk when the package answers, else the host's own
 *  console. `go` is the navigation, handed in so the choice can be tested. */
export const pressHostsDoor = (go: (path: string) => void = path => location.assign(path)): 'desk' | 'console' => {
  if (doorLeadsTo(deskAnswers()) === 'desk' && openHostsDesk()) return 'desk'
  go(HOSTS_PATH)
  return 'console'
}

const TAG = 'hc-shim-hosts-door'

const STYLE = `
:host { all: initial }
:host([hidden]) { display: none }
button {
  position: fixed; left: calc(.75rem + env(safe-area-inset-left, 0px)); bottom: calc(.75rem + env(safe-area-inset-bottom, 0px));
  z-index: 2147482000; padding: .2rem .55rem; border: 0; border-radius: 99px;
  background: rgba(18, 20, 26, .55); color: #c9c6be; font: 13px/1.4 system-ui, sans-serif; letter-spacing: .02em;
  opacity: .6; cursor: pointer; transition: opacity .15s ease;
}
button:hover, button:focus-visible { opacity: 1; color: #f1efe9; }
button:focus-visible { outline: 2px solid #d9a441; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { button { transition: none; } }
`

class HostsDoorElement extends HTMLElement {
  readonly #root = this.attachShadow({ mode: 'open' })
  #stop: (() => void) | null = null

  connectedCallback(): void {
    const style = document.createElement('style')
    style.textContent = STYLE
    // A button, never a link: a link invites a second tab on the same hive, and
    // a second tab is a second writer on one store.
    const door = document.createElement('button')
    door.type = 'button'
    door.textContent = 'hosts'
    door.title = 'Hosts: what runs here, the domains you follow, and the root'
    door.addEventListener('click', () => { pressHostsDoor() })
    this.#root.replaceChildren(style, door)
    // The desk takes the whole page: the door steps aside while it is up.
    try {
      this.#stop = EffectBus.on<{ open?: boolean }>(DESK_RENDER, payload => { this.hidden = payload?.open === true })
    } catch { this.#stop = null }
  }

  disconnectedCallback(): void {
    this.#stop?.()
    this.#stop = null
  }
}

/** Put the door up. Idempotent, and a no-op where it may not stand. */
export const showHostsDoor = (): void => {
  if (!doorStandsHere()) return
  if (!customElements.get(TAG)) customElements.define(TAG, HostsDoorElement)
  if (document.querySelector(TAG)) return
  document.body.append(document.createElement(TAG))
}

/** Take the door down: the host console is up, and it is the same place. */
export const hideHostsDoor = (): void => {
  document.querySelector(TAG)?.remove()
}
