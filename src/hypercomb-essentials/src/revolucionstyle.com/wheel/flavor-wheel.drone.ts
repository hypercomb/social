// revolucionstyle.com/wheel/flavor-wheel.drone.ts
//
// THE FLAVOUR WHEEL'S BEE. It is the one place a flavour is chosen: it owns
// the wheel's service (FlavorWheelService, registered below), opens the
// wheel when it is asked to (`wheel:open`), and puts it away when it is told
// to (`wheel:close`) or when the participant sets it down.
//
// WHAT CHANGED (MS1, W1-MS1.1 and W1-MS1.14; W2-13). The wheel no longer
// draws a canvas of its own over a dark veil:
//
//   - The old canvas's presses were read wrong: Pixi's `e.global` is already
//     the canvas's own point, and the bee took the canvas's corner off it
//     again, so a press only landed when the canvas stood at the page's
//     corner. The face it shows now reads every press as a page point
//     against the disc's own box on the page, wherever the disc stands
//     (decor/artifacts/flavour-wheel/flavour-wheel-geometry.ts `sliceAt`).
//   - The dark backdrop is gone. The wheel comes up as a paper disc lifted
//     out of the room, from the flavour artifact it was pressed on, with a
//     warm shadow no stronger than 0.12 and nothing laid over the room. It
//     fits a 375-wide screen.
//   - It is set down by setting it down (the brass rivet in its middle, or a
//     press anywhere off it) or by Escape, and the room is as it was.
//   - Over a PAGE (the post page, the wall, the flat page: a root wearing
//     `WHEEL_GROUND`, wheel/flavour-wheel-hold.ts) it is held over the look's
//     own paper ground (W3-R16): the room's light, laid between the page and
//     the disc, faded in as the disc rises and out as it is set down (at once
//     with less motion), so a page's words never read between the wheel's
//     tags. Light paper, never a dark veil; and never over the room, where
//     what stands behind the wheel are the room's artifacts.
//   - It hears `wheel:open` from the moment it is made, not from its first
//     pulse (W1-23.8): the choices seam asks whether anything listens before
//     it hands the wheel its word, and nothing pulses this bee in the room.
//
// The face is the wheel's own list and service, drawn as a paper disc
// (flavour-wheel-face.ts, beside the artifact that shows the same disc in the
// room). Its code travels in this bee's own bundle (the build inlines a
// relative import, dynamic or not): what waits for the first open is only
// making it, its elements and its listeners, never a second download. (Its
// modules belong beside this bee, under wheel/, so the room's artifact reads
// them from the wheel rather than the wheel reading an artifact's: the move
// is the integrator's, noted with this package.)
//
// Everything it holds while it is up (its keys, the window's size, the
// service's and the language's `change`) is held through the bee's own
// `listen`, so a bee switched off or replaced while the wheel is up leaves
// nothing answering; its `dispose` puts the face and its layer away.

import { Drone, I18N_IOC_KEY } from '@hypercomb/core'
import type { FlavorProfile } from '../journal/journal-entry.js'
import { EASE, LOOK, MOTION, easeCss } from '../decor/look/journal-look.js'
import { FlavorWheelService } from './flavor-wheel.service.js'
import { WHEEL_GROUND } from './flavour-wheel-hold.js'
import type { FlavourWheelFace, WheelFaceBox } from '../decor/artifacts/flavour-wheel/flavour-wheel-face.js'

/** What `wheel:open` may carry: the flavours already said, and where the
 *  press that opened it was (a box on the page), for the disc to rise from. */
export interface WheelOpening {
  readonly profile?: FlavorProfile
  readonly from?: WheelFaceBox
}

/** The layer the lifted wheel stands in, over the room and the shell. */
const LAYER = '75000'

/** How much of a page the paper ground under the wheel covers: the page set
 *  aside, still there under the paper, never gone. */
export const GROUND_OPACITY = 0.94

/** Whether a page stands under the wheel and asks to be set aside under it
 *  (a root wearing `WHEEL_GROUND`, shown now). */
const pageUnder = (): boolean => {
  for (const page of document.querySelectorAll<HTMLElement>(`[${WHEEL_GROUND}]`)) {
    const seen = page as HTMLElement & { checkVisibility?: () => boolean }
    if (typeof seen.checkVisibility === 'function' ? seen.checkVisibility() : !page.closest('[hidden]')) return true
  }
  return false
}

/** Less motion asked for, on this page. */
const calm = (): boolean => {
  try { return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

/** A box on the page, read off an element. */
const boxOf = (element: Element | null | undefined): WheelFaceBox | null => {
  const box = element?.getBoundingClientRect?.()
  return box && box.width > 0 && box.height > 0 ? { left: box.left, top: box.top, width: box.width, height: box.height } : null
}

const isBox = (value: unknown): value is WheelFaceBox => {
  const box = value as Partial<WheelFaceBox> | null
  return !!box && [box.left, box.top, box.width, box.height].every(n => typeof n === 'number' && Number.isFinite(n))
}

export class FlavorWheelDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'revolucionstyle'
  public override description =
    'The flavour wheel: lifts a paper disc out of the room to choose what a cigar tasted of, through the wheel\'s own service.'

  protected override listens = ['wheel:open', 'wheel:close']
  protected override emits: string[] = []

  protected override deps = {
    wheelService: '@revolucionstyle.com/FlavorWheelService',
  }

  /** The layer the face stands in. Made the first time the wheel opens. */
  #host: HTMLDivElement | null = null
  /** The paper ground in it, laid only over a page. */
  #ground: HTMLDivElement | null = null
  #lifted: FlavourWheelFace | null = null
  #bringing: Promise<FlavourWheelFace | null> | null = null
  #shown = false
  /** Where it rose from, to be set back down there. */
  #from: WheelFaceBox | null = null
  /** What had the keys before it rose: they go back there. */
  #before: HTMLElement | null = null
  /** A press that began on the layer, off the disc. */
  #offDisc = false
  #heard = false
  #letGo: (() => void)[] = []

  constructor() {
    super()
    // Heard from the start. The last value the bus keeps is not a request to
    // open: a wheel opened by an earlier page is not opened again by this bee.
    this.onEffect<WheelOpening | undefined>('wheel:open', payload => { if (this.#heard) void this.#open(payload) })
    this.onEffect('wheel:close', () => { if (this.#heard) this.#close() })
    this.#heard = true
  }

  /** It does its work when the wheel is asked for, not on a pulse. */
  protected override sense = (): boolean => false

  /** The lifted face, once it has been brought (null before): what a harness
   *  takes its still from (`face.frame()`), as it takes a stage's from
   *  `stage.debug.frame`. Read only; it is opened and set down by the bus. */
  get face(): FlavourWheelFace | null { return this.#lifted }

  // ── open, close ──────────────────────────────────────────────────

  async #open(payload: WheelOpening | undefined): Promise<void> {
    const service = this.resolve<FlavorWheelService>('wheelService')
    if (!service) return
    service.open(payload?.profile)
    this.#from = isBox(payload?.from) ? payload.from : this.#originOf(service.word)
    if (this.#shown) { this.#lifted?.reopen(); this.#lifted?.fit(); return }
    this.#shown = true
    // The layer is up at once, the face in it as soon as it is brought.
    const layer = this.#layer()
    layer.style.display = 'flex'
    layer.style.pointerEvents = ''
    this.#before = document.activeElement instanceof HTMLElement ? document.activeElement : null

    // Escape sets it down, and goes no further: the room stays as it was.
    const escape = (event: Event): void => {
      const key = event as KeyboardEvent
      if (key.key !== 'Escape' || key.isComposing || !this.#shown) return
      event.preventDefault()
      event.stopImmediatePropagation()
      this.#setDown()
    }
    this.#letGo.push(
      this.listen(window, 'keydown', escape, true),
      this.listen(window, 'resize', () => { this.#lifted?.fit() }),
      // Closed by anyone else (the page it writes to, another bee): it goes too.
      this.listen(service, 'change', () => { if (!service.visible) this.#hide() }),
    )
    // The hive's language changed while it is up: every word on it is read again.
    const words = this.#language()
    if (words) this.#letGo.push(this.listen(words, 'change', () => { this.#lifted?.relabel() }))

    const face = await this.#bring(service)
    if (!face) { this.#hide(); return }
    if (!this.#shown) return
    face.reopen()
    face.fit()
    this.#groundTo(pageUnder())
    face.liftFrom(this.#from)
    try { face.disc.focus({ preventScroll: true }) } catch { /* nothing to focus */ }
  }

  /** `wheel:close`: the wheel is put away by whoever opened it. */
  #close(): void {
    const service = this.resolve<FlavorWheelService>('wheelService')
    if (service?.visible) service.close()
    this.#hide()
  }

  /** The participant set it down: the service is closed, and whoever opened
   *  it hears so (its `change`). */
  #setDown(): void {
    const service = this.resolve<FlavorWheelService>('wheelService')
    if (service?.visible) service.close()
    this.#hide()
  }

  #hide(): void {
    if (!this.#shown) return
    this.#shown = false
    for (const release of this.#letGo.splice(0)) release()
    const host = this.#host
    // Set down, it takes no more presses while it settles: the room has them back at once.
    if (host) host.style.pointerEvents = 'none'
    const face = this.#lifted
    const before = this.#before
    this.#before = null
    this.#groundTo(false)
    const away = (): void => {
      if (this.#shown || !host) return
      host.style.display = 'none'
      if (this.#ground) this.#ground.style.display = 'none'
      if (before?.isConnected) { try { before.focus({ preventScroll: true }) } catch { /* gone */ } }
    }
    const settling = face?.setDownTo(this.#from)
    if (settling) void settling.then(away)
    else away()
  }

  // ── the face ─────────────────────────────────────────────────────

  /** The layer the face stands in, made once: over the room, with nothing
   *  laid over the room. A press on it off the disc sets the wheel down. */
  #layer(): HTMLDivElement {
    if (this.#host) return this.#host
    const host = document.createElement('div')
    host.className = 'hc-flavour-wheel'
    // Centred where it fits, and scrolled from its top where it does not
    // (`safe`): a short screen never cuts off the top of the disc.
    Object.assign(host.style, {
      position: 'fixed', inset: '0', zIndex: LAYER, display: 'none',
      alignItems: 'safe center', justifyContent: 'safe center', overflow: 'auto', padding: '0.5rem', boxSizing: 'border-box',
    })
    host.addEventListener('pointerdown', event => { this.#offDisc = event.target === host })
    host.addEventListener('click', event => {
      if (event.target === host && this.#offDisc) this.#setDown()
      this.#offDisc = false
    })
    // The paper ground: the room's own light, under the face, taking no press
    // (a press on it is a press off the disc, which sets the wheel down).
    const ground = document.createElement('div')
    ground.className = 'hc-flavour-wheel-ground'
    ground.setAttribute('aria-hidden', 'true')
    Object.assign(ground.style, { position: 'fixed', inset: '0', display: 'none', opacity: '0', pointerEvents: 'none', background: LOOK.ground })
    host.append(ground)
    this.#ground = ground
    document.body.append(host)
    this.#host = host
    return host
  }

  /** Lay the paper ground (over a page), or take it up: with the disc's rise
   *  and set-down, at once with less motion. */
  #groundTo(up: boolean): void {
    const ground = this.#ground
    if (!ground || (!up && ground.style.display === 'none')) return
    ground.style.transition = calm() ? 'none' : `opacity ${up ? MOTION.depth : MOTION.settle}ms ${easeCss(EASE.arrive)}`
    if (up && ground.style.display === 'none') {
      ground.style.display = 'block'
      void ground.offsetWidth // laid from nothing, so it fades in
    }
    ground.style.opacity = up ? String(GROUND_OPACITY) : '0'
  }

  /** The face, brought and made once, in its layer. */
  #bring(service: FlavorWheelService): Promise<FlavourWheelFace | null> {
    if (this.#lifted) return Promise.resolve(this.#lifted)
    this.#bringing ??= import('../decor/artifacts/flavour-wheel/flavour-wheel-face.js')
      .then(({ FlavourWheelFace }) => {
        // Shown and fitted at once: drawn once, at the size it is shown at, its fibre laid after the disc is painted.
        const face = new FlavourWheelFace(document, { service, onSetDown: () => this.#setDown(), calm: calm(), shownAtOnce: true })
        this.#layer().append(face.element)
        this.#lifted = face
        return face
      })
      .catch((error: unknown) => {
        console.warn('[flavour wheel] its face could not be brought:', error)
        this.#bringing = null
        return null
      })
    return this.#bringing
  }

  /** The hive's language service, where it is one that says when it changes. */
  #language(): EventTarget | null {
    try {
      const words = window.ioc?.get?.(I18N_IOC_KEY) as unknown
      return words && typeof (words as EventTarget).addEventListener === 'function' ? (words as EventTarget) : null
    } catch { return null }
  }

  /** The bee is switched off or replaced: nothing it put up stays. Its
   *  listeners were let go already (they are held through `listen`). */
  protected override dispose(): void {
    for (const release of this.#letGo.splice(0)) release()
    this.#shown = false
    this.#lifted?.dispose()
    this.#lifted = null
    this.#bringing = null
    this.#host?.remove()
    this.#host = null
    this.#ground = null
  }

  /** Where the wheel rises from: the flavour artifact's handle in the room,
   *  where the room has one up; nowhere (it rises in place) where not. */
  #originOf(word: string): WheelFaceBox | null {
    const safe = word.replace(/["\\]/g, '')
    return boxOf(document.querySelector(`button[data-name="${safe}"]`)) ?? boxOf(document.querySelector(`[data-name="${safe}"]`))
  }
}

// THE BEE WIRES (documentation/atomic-modules-plan.md): a dependency registers
// nothing; its owner bee registers it, under the key `deps` above resolves.
window.ioc.register('@revolucionstyle.com/FlavorWheelService', new FlavorWheelService())

const _flavorWheel = new FlavorWheelDrone()
window.ioc.register('@revolucionstyle.com/FlavorWheelDrone', _flavorWheel)
