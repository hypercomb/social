// hypercomb-shim/src/bootstrap/view-switch.ts
//
// THE VIEW SWITCH: community · the package · hosts.
//
// jwize, 2026-12-03, on a laptop at his own domain, which showed the front
// page: "my laptop shows the community view not the desktop view" · "Maybe if
// we put a way to change views in the search that might work? or some easy way
// to switch between the two" · "or the hosts view we talked about".
//
// A host's own address has three places, and until now only one word led
// between them (`hosts`, on a warm page, hosts-door.ts):
//
//   community   the host's front page: the search, what this domain shows and
//               the domains this browser follows. It is what a cold host
//               draws, and on a warm one it stands at /hosts.
//   <package>   what runs here — `desktop`, `mobile`, or whatever name the
//               root wears — at the host's bare address. Where nothing runs
//               yet it is the package this domain offers for this device
//               (default-entry.ts), and a press ENTERS it.
//   hosts       where what runs is chosen: the running package's hosts desk
//               when it has one, else the root screen, which the host draws
//               before any package code (runtime root-screen.ts).
//
// The same three words, in the same order, on every page of a host's own
// address. The one you are on is marked and does nothing; the others are one
// press away. On the front page they stand in a line under the search; over a
// running package they are the host's quiet corner, where `hosts` stood alone.
//
// THE SEARCH TAKES THE WORDS TOO. On the front page, a line that is exactly one
// of the words on the switch, then Enter, is a press on it (pressTypedView).
// Anything else typed there is a search, as before.
//
// IT IS THE HOST'S, NOT THE PACKAGE'S: a root that limits what runs to three
// behaviours still has it, and a package cannot take it away. It never stands
// on a managed site door, a published website or a sandbox door (doorStandsHere).
//
// A PRESS TAKES NOTHING BY ITSELF except on a host where nothing runs: there the
// package word enters the domain's own offer, by the same install a first
// visit's default makes — the domain's own package, served by the domain, every
// file checked against its name. Buttons, never links: a link invites a second
// tab on the same hive, and a second tab is a second writer on one store.

import { EffectBus } from '@hypercomb/core'
import { offeredPackages } from '@hypercomb/runtime/host-packages'
import { rootScreenHref } from '@hypercomb/runtime/root-ask'
import { defaultEntryName, enterByHand, offeredAs } from './default-entry'
import { onPhone } from './device'
import { HOSTS_PATH, doorStandsHere, pressHostsDoor } from './hosts-door'
import { hostZone } from './hosts'
import { installedPackageSig, type HostPackage } from './replicate'

/** The three places of a host's own address. */
export type View = 'community' | 'package' | 'hosts'

/** Where the switch stands: in the front page's header, or the corner of a page a package draws. */
export type Place = 'inline' | 'corner'

/** The effect the hosts desk reports its state on (essentials sharing/hosts.drone.ts). */
const DESK_RENDER = 'hosts:render'

/** A name a package wears that can stand as one word on the switch. */
const WORD_RE = /^[a-z][a-z0-9-]{0,39}$/

/** The word shown for a root that runs here under no name this domain offers. */
export const UNNAMED_PACKAGE = 'package'

/** What the package word stands for on this page. */
export type PackageSlot =
  /** A package runs here: the word is its name, and it is the page at the host's bare address. */
  | { readonly state: 'running'; readonly word: string }
  /** Nothing runs here, and this domain offers a package for this device: a press enters it. */
  | { readonly state: 'offered'; readonly word: string; readonly pkg: HostPackage }
  /** Nothing runs here and nothing is offered for this device: there is no package word. */
  | { readonly state: 'none' }

/** The package word — pure. `offers` is what this domain offers by name, newest first. */
export const packageSlot = (q: { installed: string | null; offers: readonly HostPackage[]; phone: boolean }): PackageSlot => {
  if (q.installed) {
    const worn = q.offers.find(offer => offer.packageSig === q.installed)?.label.trim().toLowerCase() ?? ''
    return { state: 'running', word: WORD_RE.test(worn) ? worn : UNNAMED_PACKAGE }
  }
  const name = defaultEntryName(q.phone)
  const pkg = offeredAs(q.offers, name)
  return pkg ? { state: 'offered', word: name, pkg } : { state: 'none' }
}

export type ViewWord = { readonly view: View; readonly word: string; readonly current: boolean; readonly title: string }

/** The words on the switch, in their one order — pure. */
export const viewWords = (place: Place, slot: PackageSlot): ViewWord[] => {
  const onFront = place === 'inline'
  const words: ViewWord[] = [{
    view: 'community', word: 'community', current: onFront,
    title: 'Community: this domain\'s front page — the search, what it shows and the domains you follow',
  }]
  if (slot.state === 'running') {
    words.push({ view: 'package', word: slot.word, current: !onFront, title: `${slot.word}: the package that runs here` })
  } else if (slot.state === 'offered') {
    words.push({ view: 'package', word: slot.word, current: false, title: `${slot.word}: enter the package this domain offers for this device` })
  } else if (!onFront) {
    // A page a package draws, read before the package could be named.
    words.push({ view: 'package', word: UNNAMED_PACKAGE, current: true, title: 'The package that runs here' })
  }
  words.push({ view: 'hosts', word: 'hosts', current: false, title: 'Hosts: choose what runs here — a package by its name, the one before, or a root by its signature' })
  return words
}

/** What a press reaches for, each handed in so the choice can be tested. */
export type PressDeps = {
  readonly go: (path: string) => void
  /** The `hosts` word over a running package (hosts-door.ts pressHostsDoor): its desk, else the root screen. */
  readonly pressHosts: () => 'desk' | 'root'
  /** Enter a package this domain offers (default-entry.ts enterByHand). */
  readonly enter: (pkg: HostPackage, name: string) => unknown
  /** This page's own address asking for the root screen. */
  readonly rootHref: () => string
}

export type PressOutcome = 'stay' | 'community' | 'package' | 'entering' | 'desk' | 'root'

/** A press on one word. The word you are on does nothing. */
export const pressView = (view: View, place: Place, slot: PackageSlot, deps: PressDeps): PressOutcome => {
  if (view === 'community') {
    if (place === 'inline') return 'stay'
    deps.go(HOSTS_PATH)
    return 'community'
  }
  if (view === 'package') {
    if (place === 'corner') return 'stay'
    if (slot.state === 'running') { deps.go('/'); return 'package' }
    if (slot.state === 'offered') { deps.enter(slot.pkg, slot.word); return 'entering' }
    return 'stay'
  }
  // hosts: the desk composes what runs, and only a running package has one. The front page stands before any
  // package code, so from there — and from a root with no desk in it — it is the host's own root screen.
  if (place === 'corner') return deps.pressHosts()
  deps.go(deps.rootHref())
  return 'root'
}

/** What the bootstrap hands the switch once (index.ts): how a taken root's import map is kept for the restart. */
let cacheImportMap: (() => Promise<void>) | undefined
export const setViewSwitchContext = (context: { cacheImportMap?: () => Promise<void> }): void => {
  cacheImportMap = context.cacheImportMap
}

const liveDeps = (): PressDeps => ({
  go: path => location.assign(path),
  pressHosts: () => pressHostsDoor(),
  enter: (pkg, name) => enterByHand(pkg, name, cacheImportMap),
  rootHref: () => rootScreenHref(location.href),
})

/** Read the package word for this page. A domain that cannot be read offers nothing. */
const readSlot = async (): Promise<PackageSlot> => {
  const zone = hostZone(location.host)
  const offers = zone ? await offeredPackages(zone).catch(() => [] as HostPackage[]) : []
  return packageSlot({ installed: installedPackageSig(), offers, phone: onPhone() })
}

const TAG = 'hc-shim-views'

const STYLE = `
:host { all: initial }
:host([hidden]) { display: none }
nav { display: inline-flex; align-items: center; gap: .1rem; font: 13px/1.4 system-ui, sans-serif; letter-spacing: .02em; }
button {
  margin: 0; padding: .2rem .55rem; border: 0; border-radius: 99px; background: transparent;
  color: var(--md-on-surface-var, #c9c6be); font: inherit; letter-spacing: inherit; cursor: pointer;
}
button:hover, button:focus-visible { color: var(--md-on-surface-strong, #f1efe9); }
button:focus-visible { outline: 2px solid var(--md-primary, #d9a441); outline-offset: 2px; }
button[aria-current="page"] { color: var(--md-primary, #d9a441); cursor: default; }
button:disabled { opacity: .55; cursor: default; }
:host([place="inline"]) { display: block; }
:host([place="inline"]) nav { margin: 0 0 .35rem -.55rem; }
:host([place="corner"]) nav {
  position: fixed; left: calc(.75rem + env(safe-area-inset-left, 0px)); bottom: calc(.75rem + env(safe-area-inset-bottom, 0px));
  z-index: 2147482000; padding: .1rem .2rem; border-radius: 99px; background: rgba(18, 20, 26, .55);
  opacity: .6; transition: opacity .15s ease;
}
:host([place="corner"]) nav:hover, :host([place="corner"]) nav:focus-within { opacity: 1; }
@media (prefers-reduced-motion: reduce) { :host([place="corner"]) nav { transition: none; } }
`

/** How long the corner waits for the package's name before it stands with a plain word. */
const NAME_WAIT_MS = 1500

class ViewSwitchElement extends HTMLElement {
  readonly #root = this.attachShadow({ mode: 'open' })
  readonly #nav = document.createElement('nav')
  #slot: PackageSlot = { state: 'none' }
  #entering = false
  #stop: (() => void) | null = null

  get #place(): Place { return this.getAttribute('place') === 'corner' ? 'corner' : 'inline' }

  connectedCallback(): void {
    const style = document.createElement('style')
    style.textContent = STYLE
    this.#nav.setAttribute('aria-label', 'Views')
    this.#root.replaceChildren(style, this.#nav)
    if (this.#place === 'corner') {
      // The desk takes the whole page: the switch steps aside while it is up.
      try {
        this.#stop = EffectBus.on<{ open?: boolean }>(DESK_RENDER, payload => { this.hidden = payload?.open === true })
      } catch { this.#stop = null }
      // Over a package the middle word is its name: wait a moment for it rather than say one word and then another.
      const plain = window.setTimeout(() => this.#paint(), NAME_WAIT_MS)
      void readSlot().then(slot => { window.clearTimeout(plain); this.#slot = slot; this.#paint() })
        .catch(() => { /* the plain words stand */ })
    } else {
      this.#slot = packageSlot({ installed: installedPackageSig(), offers: [], phone: onPhone() })
      this.#paint()
      void readSlot().then(slot => { this.#slot = slot; this.#paint() }).catch(() => { /* what is drawn stands */ })
    }
  }

  disconnectedCallback(): void {
    this.#stop?.()
    this.#stop = null
  }

  /** Press the word a line names, as the front page's search does. False when no word on the switch is that line. */
  pressWord(line: string): boolean {
    const typed = String(line ?? '').trim().toLowerCase()
    const word = viewWords(this.#place, this.#slot).find(entry => entry.word === typed)
    if (!word) return false
    this.#press(word.view)
    return true
  }

  #press(view: View): void {
    if (this.#entering) return
    const outcome = pressView(view, this.#place, this.#slot, liveDeps())
    if (outcome === 'entering') { this.#entering = true; this.#paint() }
  }

  #paint(): void {
    if (!this.isConnected) return
    this.#nav.replaceChildren(...viewWords(this.#place, this.#slot).map(word => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = word.word
      button.title = word.title
      button.dataset['view'] = word.view
      if (word.current) button.setAttribute('aria-current', 'page')
      if (this.#entering) button.disabled = true
      button.addEventListener('click', () => this.#press(word.view))
      return button
    }))
  }
}

const define = (): void => {
  if (!customElements.get(TAG)) customElements.define(TAG, ViewSwitchElement)
}

/**
 * The switch for the front page's header, or null where it may not stand. The
 * page that draws the front page places it (showcase.ts `views`).
 */
export const frontViewSwitch = (): HTMLElement | null => {
  if (!doorStandsHere()) return null
  define()
  const element = document.createElement(TAG)
  element.setAttribute('place', 'inline')
  return element
}

/** A line typed in the front page's search: a press when it is exactly a word on the switch standing there
 *  (`standing` is what frontViewSwitch gave). */
export const pressTypedView = (standing: HTMLElement | null | undefined, line: string): boolean =>
  (standing as ViewSwitchElement | null | undefined)?.pressWord?.(line) === true

/** Put the switch in its corner, over a page a package draws. Idempotent, and a no-op where it may not stand. */
export const showViewCorner = (): void => {
  if (!doorStandsHere()) return
  define()
  if (document.querySelector(`${TAG}[place="corner"]`)) return
  const element = document.createElement(TAG)
  element.setAttribute('place', 'corner')
  document.body.append(element)
}

/** Take the corner down: the front page is up, and it carries the switch itself. */
export const hideViewCorner = (): void => {
  document.querySelector(`${TAG}[place="corner"]`)?.remove()
}
