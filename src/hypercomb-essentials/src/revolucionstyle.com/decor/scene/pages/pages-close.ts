// revolucionstyle.com/decor/scene/pages/pages-close.ts
//
// THE CLOSE-UP (D-57, jwize 2026-12-24: "if you click we can join the full close
// up view based on all the preferences and story"). The cigar over the pages,
// come forward to fill the surface (pages-smoke.ts `near`), and beside it a
// strip of the same torn paper on its two rollers, wound on one thing told at a
// time (pages-journey.ts). As a line comes to the middle the cigar turns to
// where it shows. It is read by winding the paper (a swipe, the wheel, the
// arrows) or by pressing the next line; the cigar itself is turned by a drag
// and puffs at a press, and neither moves the paper.
//
// ON THE ENTRY BEING WRITTEN the line in the middle opens its picker, as on
// the page, and an answer that comes in stops has its ruler under it.
//
// OVER THE PAGES, NEVER IN THEIR PLACE. They wait under it as they were left,
// out of reach; going back is one press, Escape or Back, and nothing is read
// or drawn again.
//
// LATER THIRDS (D-55) are more steps of this same strip: a step is a key, what
// it says, and what it turns to.
//
// Framework-free DOM; registers nothing.

import { EffectBus } from '@hypercomb/core'
import { reachCalm } from '../reach/reach-calm.js'
import type { JourneyStep } from './pages-journey.js'
import { PAGES_CLASS as C } from './pages-sheet.js'
import type { PagesSmoke, SmokeRoom } from './pages-smoke.js'

/** A step, and how it is drawn. */
export interface CloseStep extends JourneyStep {
  /** What it says; drawn again only when `says` is another. */
  readonly says: string
  inside(): readonly (Node | string)[]
  /** Under its line, kept while the line is said again: the rulers. */
  readonly under?: readonly HTMLElement[]
  /** A press on it when it is the one in the middle. */
  press?(): void
}

export interface PagesCloseAsk {
  readonly root: HTMLElement
  readonly smoke: PagesSmoke
  readonly called: string
  readonly words: { readonly out: string }
  steps(): readonly CloseStep[]
  /** A torn sheet on its rollers, holding what it is given. */
  paper(inside: HTMLElement): HTMLElement
  /** It was closed: by its own way out, or by whoever holds it. */
  closed(): void
}

const make = (tag: string, part: string, attributes: Record<string, string> = {}): HTMLElement => {
  const node = document.createElement(tag)
  node.className = `${C}-${part}`
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  return node
}

interface Drawn { readonly node: HTMLElement; readonly line: HTMLElement; readonly under: HTMLElement; says: string; step: CloseStep }

/** How long a turn of the wheel over the cigar winds one step, in milliseconds. */
const WHEEL_MS = 260
/** Past this much of the paper's height a step is read from its head, not its middle. */
const LONG = 0.8
/** Past this much of the surface's width nothing stands beside the way out. */
const WIDE_OUT = 0.2
/** How long after it is closed a press on the way out of the journal is not one, in milliseconds. */
const SPARE_MS = 420
const KEYS = 'journal-close-up'

export class PagesClose {
  readonly node: HTMLElement
  readonly #ask: PagesCloseAsk
  readonly #reel: HTMLElement
  readonly #paper: HTMLElement
  readonly #out: HTMLElement
  readonly #drawn = new Map<string, Drawn>()
  #order: string[] = []
  #now = ''
  /** The paper is being wound there: what it passes is not turned to. */
  #aim = ''
  #up = true
  /** Something is being chosen over it: what is chosen for is what is faced. */
  #about: string | null = null
  readonly #before: HTMLElement | null
  readonly #under: HTMLElement[]
  readonly #sized: ResizeObserver | null
  #wound = 0

  constructor(ask: PagesCloseAsk) {
    this.#ask = ask
    const { root, smoke } = ask
    this.#before = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement : smoke.opener
    const node = this.node = make('section', 'close', { role: 'dialog', 'aria-modal': 'true', 'aria-label': ask.called })
    node.tabIndex = -1
    const reel = this.#reel = make('div', 'reel', { role: 'list' })
    this.#paper = ask.paper(reel)
    this.#paper.classList.add(`${C}-strip-paper`)
    const out = this.#out = make('button', 'close-out', { type: 'button', 'aria-label': ask.words.out })
    out.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>'
    out.addEventListener('click', event => { event.stopPropagation(); this.close() })
    node.append(this.#paper, out)
    this.#under = [...root.children].filter((one): one is HTMLElement => one instanceof HTMLElement && one !== smoke.node && !one.inert)
    for (const one of this.#under) one.inert = true
    root.append(node)
    EffectBus.emit('keymap:suppress', { reason: KEYS })
    this.draw()
    smoke.near(() => this.#room())

    reel.onscroll = () => this.#wind()
    for (const type of ['scrollend', 'pointerdown'] as const) reel.addEventListener(type, () => { this.#aim = '' }, { passive: true })
    reel.addEventListener('wheel', this.#roll, { passive: false })
    smoke.node.addEventListener('wheel', this.#wheel, { capture: true, passive: true })
    node.addEventListener('keydown', event => this.#key(event))
    this.#sized = globalThis.ResizeObserver ? new ResizeObserver(() => { this.#stay(); smoke.refit() }) : null
    this.#sized?.observe(reel)
    this.#focus()
  }

  get up(): boolean { return this.#up }

  /** What is told changed: the lines say so, the one in the middle staying there. */
  draw(): void {
    const steps = this.#ask.steps()
    const keys = steps.map(one => one.key)
    const was = Math.max(0, this.#order.indexOf(this.#now))
    for (const [key, one] of this.#drawn) if (!keys.includes(key)) { one.node.remove(); this.#drawn.delete(key) }
    steps.forEach((step, at) => {
      const drawn = this.#drawn.get(step.key) ?? this.#step(step)
      drawn.step = step
      if (drawn.says !== step.says) { drawn.says = step.says; drawn.line.replaceChildren(...step.inside()) }
      const under = step.under ?? []
      if (under.length !== drawn.under.children.length || under.some((one, i) => drawn.under.children[i] !== one)) drawn.under.replaceChildren(...under)
      if (this.#reel.children[at] !== drawn.node) this.#reel.insertBefore(drawn.node, this.#reel.children[at] ?? null)
    })
    this.#order = keys
    const kept = keys.includes(this.#now)
    // The one that was read is gone: the one now in its place is read.
    this.#show(kept ? this.#now : keys[Math.min(was, keys.length - 1)]!, !kept)
    this.#stay()
  }

  /** Something is being chosen for a thing over it: the cigar turns to that; null, back to what is read. */
  about(word: string | null): void {
    this.#about = word
    this.node.toggleAttribute('data-under', word !== null)
    this.#face()
  }

  close(still = false): void {
    if (!this.#up) return
    this.#up = false
    const { root, smoke } = this.#ask
    this.#sized?.disconnect()
    smoke.node.removeEventListener('wheel', this.#wheel, { capture: true })
    for (const one of this.#under) one.inert = false
    EffectBus.emit('keymap:unsuppress', { reason: KEYS })
    const held = this.node.contains(document.activeElement) || document.activeElement === document.body
    if (smoke.stands) smoke.near(null)
    if (!still) this.#spare()
    this.node.inert = true
    this.#ask.closed()
    const gone = (): void => this.node.remove()
    if (still || reachCalm() || typeof this.node.animate !== 'function') gone()
    else {
      const away = this.node.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(1.5rem)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' })
      away.addEventListener('finish', gone)
      away.addEventListener('cancel', gone)
    }
    const back = this.#before
    if (held && back?.isConnected) {
      back.focus({ preventScroll: true })
      // What opens it is shown again once the cigar is back in its band.
      if (document.activeElement !== back) setTimeout(() => { if (document.activeElement === document.body && back.isConnected) back.focus({ preventScroll: true }) }, 480)
    }
  }

  /** What leaves the journal lies where this was closed: a second press there is this one's, and leaves nothing. */
  #spare(): void {
    const host = this.#ask.root.parentElement
    const stop = (event: MouseEvent): void => {
      if (!event.detail || !(event.target as Element | null)?.closest?.('.hc-journal-scene-close')) return
      event.preventDefault()
      event.stopPropagation()
    }
    host?.addEventListener('click', stop, { capture: true })
    setTimeout(() => host?.removeEventListener('click', stop, { capture: true }), SPARE_MS)
  }

  // ── the strip of paper ──────────────────────────────────────────────

  #step(step: CloseStep): Drawn {
    const writes = !!step.press
    const node = make('div', 'step', { role: 'listitem', 'data-kind': step.kind, 'data-key': step.key })
    const line = make(writes ? 'button' : 'div', 'step-line', writes ? { type: 'button', 'aria-haspopup': 'dialog' } : {})
    line.tabIndex = -1
    const under = make('div', 'step-under')
    node.append(line, under)
    const drawn: Drawn = { node, line, under, says: '\u0000', step }
    // A press begins by taking the focus, which winds to it: whether it was read before is asked first.
    let read: boolean | null = null
    node.addEventListener('pointerdown', () => { read = this.#now === drawn.step.key }, { capture: true, passive: true })
    node.addEventListener('click', event => {
      event.stopPropagation()
      const was = event.detail && read !== null ? read : this.#now === drawn.step.key
      read = null
      if (!was) { if (this.#now !== drawn.step.key) this.#go(drawn.step.key); return }
      if (line.contains(event.target as Node) && !globalThis.getSelection?.()?.toString()) drawn.step.press?.()
    })
    line.addEventListener('focus', () => { if (this.#now !== drawn.step.key) this.#go(drawn.step.key) })
    this.#drawn.set(step.key, drawn)
    return drawn
  }

  /** The one in the middle is this one. */
  #show(key: string, turns = true): void {
    this.#now = key
    const room = this.#reel.clientHeight
    for (const [each, { node, line, under }] of this.#drawn) {
      node.toggleAttribute('data-long', !!room && node.offsetHeight > room * LONG)
      const on = each === key
      node.toggleAttribute('data-now', on)
      if (on) node.setAttribute('aria-current', 'step')
      else node.removeAttribute('aria-current')
      line.tabIndex = on ? 0 : -1
      under.inert = !on
    }
    const at = this.#order.indexOf(key)
    this.node.toggleAttribute('data-first', at === 0)
    this.node.toggleAttribute('data-last', at === this.#order.length - 1)
    if (turns) this.#face()
  }

  #face(): void {
    if (this.#up) this.#ask.smoke.face(this.#about ?? (this.#drawn.get(this.#now)?.step.word || null))
  }

  /** Where the paper is wound to for a step to be read. */
  #topOf(node: HTMLElement): number {
    const { clientHeight, scrollHeight } = this.#reel
    // One longer than the paper is read from its head.
    const at = node.offsetHeight > clientHeight * LONG ? node.offsetTop - clientHeight * 0.1 : node.offsetTop + node.offsetHeight / 2 - clientHeight / 2
    return Math.max(0, Math.min(scrollHeight - clientHeight, at))
  }

  #go(key: string): void {
    const drawn = this.#drawn.get(key)
    if (!drawn) return
    this.#show(key)
    this.#aim = reachCalm() ? '' : key
    this.#reel.scrollTo?.({ top: this.#topOf(drawn.node), behavior: this.#aim ? 'smooth' : 'instant' })
  }

  /** Drawn again, or another size: what is read stays where it is read. */
  #stay(): void {
    const drawn = this.#drawn.get(this.#now)
    if (!drawn || this.#aim) return
    this.#show(this.#now, false)
    if (drawn.node.hasAttribute('data-long')) return
    this.#reel.scrollTo?.({ top: this.#topOf(drawn.node), behavior: 'instant' })
  }

  /** The paper was wound: whatever lies across its middle is what is read. */
  #wind(): void {
    const { scrollTop, clientHeight } = this.#reel
    this.#paper.style.setProperty('--at', `${-Math.round(scrollTop)}px`)
    if (!clientHeight || !this.#up) return
    const middle = scrollTop + clientHeight / 2
    let near = '', least = Infinity
    for (const key of this.#order) {
      const { node } = this.#drawn.get(key)!
      const off = Math.max(node.offsetTop - middle, middle - node.offsetTop - node.offsetHeight, 0)
      if (off < least) { least = off; near = key }
    }
    if (near === this.#aim) this.#aim = ''
    if (!near || this.#aim || near === this.#now) return
    const held = this.#reel.contains(document.activeElement)
    this.#show(near)
    // The keys go on from what is read.
    if (held) this.#drawn.get(near)!.line.focus({ preventScroll: true })
  }

  /** Wind on, or back. */
  #turn(by: number): void {
    const at = this.#order.indexOf(this.#now)
    const to = this.#order[Math.max(0, Math.min(this.#order.length - 1, at + by))]
    if (!to || to === this.#now) return
    this.#go(to)
    this.#drawn.get(to)!.line.focus({ preventScroll: true })
  }

  readonly #wheel = (event: WheelEvent): void => {
    if (Math.abs(event.deltaY) < 4 || event.timeStamp - this.#wound < WHEEL_MS) return
    this.#wound = event.timeStamp
    this.#turn(event.deltaY > 0 ? 1 : -1)
  }

  /** Over the paper too: a notch is shorter than the way to the next step, and what is snapped would go back. */
  readonly #roll = (event: WheelEvent): void => {
    if (event.ctrlKey) return
    const { node } = this.#drawn.get(this.#now)!
    const { scrollTop, clientHeight } = this.#reel
    // Words longer than the paper are read through before it is wound on.
    if (node.hasAttribute('data-long') && (event.deltaY > 0 ? node.offsetTop + node.offsetHeight > scrollTop + clientHeight * 0.9 + 2 : scrollTop > this.#topOf(node) + 2)) { this.#aim = ''; return }
    event.preventDefault()
    this.#wheel(event)
  }

  // ── keys and focus ──────────────────────────────────────────────────

  #focus(): void {
    const line = this.#drawn.get(this.#now)?.line
    ;(line ?? this.node).focus({ preventScroll: true })
  }

  #key(event: KeyboardEvent): void {
    // Escape is the scene's, and it hears it first.
    if (event.key === 'Escape' || event.defaultPrevented) return
    event.stopPropagation()
    if (event.key === 'Tab') {
      const stops = [...this.node.querySelectorAll<HTMLElement>('button,[tabindex="0"]')].filter(one => one.tabIndex >= 0 && !one.closest('[inert]'))
      const at = stops.indexOf(document.activeElement as HTMLElement)
      const to = stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]
      if (to) { event.preventDefault(); to.focus({ preventScroll: true }) }
      return
    }
    const long = this.#drawn.get(this.#now)?.node.hasAttribute('data-long')
    const by = ({ ArrowDown: 1, ArrowUp: -1, PageDown: 1, PageUp: -1, Home: -this.#order.length, End: this.#order.length } as Record<string, number>)[event.key]
    if (by === undefined || event.altKey || event.ctrlKey || event.metaKey) return
    // Words longer than the paper are read through before it is wound on.
    const { scrollTop, clientHeight, scrollHeight } = this.#reel
    if (long && Math.abs(by) === 1 && (by > 0 ? scrollTop + clientHeight < scrollHeight - 2 : scrollTop > this.#topOf(this.#drawn.get(this.#now)!.node) + 2)) {
      event.preventDefault()
      this.#reel.scrollBy?.({ top: by * clientHeight * 0.6, behavior: reachCalm() ? 'instant' : 'smooth' })
      return
    }
    event.preventDefault()
    this.#turn(by)
  }

  /** The room left beside the paper, for what stands there. */
  #room(): SmokeRoom {
    const { clientWidth, clientHeight } = this.#ask.root
    return roomBeside({ width: clientWidth, height: clientHeight }, boxOf(this.#paper), boxOf(this.#out))
  }
}

const boxOf = (node: HTMLElement): SmokeRoom => ({ x: node.offsetLeft, y: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight })

/** The room a paper lying on a surface leaves, clear of the way out in its corner. Pure. */
export function roomBeside({ width, height }: { readonly width: number; readonly height: number }, paper: SmokeRoom, out: SmokeRoom): SmokeRoom {
  if (!paper.width || !width) return { x: 0, y: 0, width, height: height * 0.55 }
  // Under it on a tall surface, at its side on a wide one.
  if (paper.width > width * 0.7) {
    // Where the way out is much of the surface (larger text) nothing stands beside it.
    const y = out.width > width * WIDE_OUT ? out.y + out.height : 0
    return { x: 0, y, width, height: Math.max(0, paper.y - y) }
  }
  const left = paper.x, right = width - left - paper.width
  return left >= right ? { x: 0, y: 0, width: left, height } : { x: width - right, y: 0, width: right, height }
}
