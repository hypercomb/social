// games/solomon/shell/scene-view.ts
//
// The view of a picture scene: the painted picture contained in the view
// (the bars around it filled with the same picture, dimmed), a glow on the
// spot in reach, and one real button per spot. Arrows, WASD and the touch
// pad move the highlight AND the focus between spots in reading order (a
// roving tabindex); E, Enter, Space or a click choose the spot; a touch held
// for 450 ms only says its name. One polite live line says the spot you
// moved to and every line a spot says. Tab is left to the shell.

import type { MoveInput } from '../places/chamber.js'
import {
  sceneReadingOrder, spotBounds, spotCentroid, type SceneDefinition, type SceneLight, type SceneShape, type SceneSpot,
} from '../places/scene-format.js'
import { SCENE_FLAT_COLOR, ScenePictureCache } from '../art/scene-painters.js'
import { canvasContext } from '../art/island-paint.js'
import type { PlaceSeed } from '../places/place.js'
import { VEIL_ZOOM, type VeilDirection, type VeilLeg, type VeilPicture } from './place-veil.js'

/** The smallest a spot's button may be, in CSS pixels, around its middle. */
export const SPOT_HIT_MIN = 24
/** Holding an arrow repeats after this long, then every SCENE_REPEAT_EVERY. */
export const SCENE_REPEAT_AFTER = 0.4
export const SCENE_REPEAT_EVERY = 0.18
/** A touch held this long shows the spot's name and never enters. */
export const SCENE_HOLD_MS = 450
/** How long a spot's words stay up. */
export const SCENE_SAY_SECONDS = 2.4
/** How long one choice keeps a second from entering. */
export const SCENE_BUSY_SECONDS = 1.5
/** Said by a spot with nothing behind it and no words of its own. */
export const SCENE_NOTHING_YET = 'Nothing waits there yet.'
/** The glow's pulse, and the twinkle on spots that lead somewhere. */
const PULSE_SECONDS = 1.6
const TWINKLE_SECONDS = 6
const TWINKLE_SHOWN = 0.5
/** The pulse dips to this share of full strength. */
const PULSE_LOW = 0.95
/** The glow inside a spot in reach, then its three strokes: width in CSS pixels and strength. */
const GLOW_FILL_ALPHA = 0.22
const GLOW_STROKES: readonly (readonly [number, number])[] = [[9, 0.12], [5, 0.35], [2, 0.9]]
/** Each spot's twinkle starts this many seconds after the one before it. */
const TWINKLE_STAGGER = 1.3
const TWINKLE_ALPHA = 0.85
/** The twinkle's square, in CSS pixels. */
const TWINKLE_PIXELS = 3
/** The name above a spot floats this many CSS pixels clear of it. */
const LABEL_GAP = 6
/** After a touch hold ends, a click this soon belongs to the hold and is ignored. */
const HELD_CLICK_GRACE_MS = 250
/** The dim on the bars around the picture: the picture at 35% brightness. */
const BARS_DIM = 0.65
/** The vista's idle drift: each layer shifts this far on a slow sine, and the near one follows the pointer. */
const DRIFT_SECONDS = 20
const DRIFT_PIXELS = [1, 2, 4] as const
const POINTER_PIXELS = 6
/** The veil's picture of a scene: this many cells across. */
const VEIL_COLUMNS = 64
const SEED_COLUMNS = 24
const SEED_ROWS = 14
const MAX_DPR = 2

export interface SceneViewHooks {
  /** The name of the place seated behind a spot, or null when nothing is. */
  seated(spot: string): string | null
  /** Go into the place seated behind a spot. */
  enter(spot: string): void
  /** Record that a spot was reached. */
  found(spot: string): void
}

export interface SceneViewOptions {
  /** Where painted pictures are kept; one shared cache by default. */
  readonly pictures?: ScenePictureCache
  /** Whether to hold still; by default the participant's reduced-motion setting. */
  readonly stillness?: () => boolean
}

interface Box { readonly left: number; readonly top: number; readonly width: number; readonly height: number }

const SHARED_PICTURES = new ScenePictureCache()

const prefersStillness = (): boolean => {
  try { return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  return node
}

const percent = (value: number): string => `${(value * 100).toFixed(3)}%`

export class SceneView {
  readonly scene: SceneDefinition
  readonly root: HTMLElement
  readonly #hooks: SceneViewHooks
  readonly #pictures: ScenePictureCache
  readonly #still: () => boolean
  readonly #order: readonly number[]
  readonly #backdrop: HTMLCanvasElement
  readonly #frame: HTMLElement
  readonly #picture: HTMLCanvasElement
  readonly #glow: HTMLCanvasElement
  readonly #ring: HTMLElement
  readonly #label: HTMLElement
  readonly #live: HTMLElement
  readonly #buttons: HTMLButtonElement[] = []
  #layers: readonly HTMLCanvasElement[] = []
  #hostSize = { width: 0, height: 0 }
  #frameBox: Box = { left: 0, top: 0, width: 0, height: 0 }
  #hitBoxes: Box[] = []
  #dpr = 1
  #highlighted = -1
  #lastEntered: string | null = null
  #time = 0
  #sayLeft = 0
  #busyLeft = 0
  #held = { next: false, previous: false }
  #repeat = 0
  #holdTimer: ReturnType<typeof setTimeout> | null = null
  #heldSpot = -1
  #graceTimer: ReturnType<typeof setTimeout> | null = null
  #pointer = { x: 0.5, y: 0.5 }
  #drawnStill = false

  constructor(scene: SceneDefinition, hooks: SceneViewHooks, options: SceneViewOptions = {}) {
    this.scene = scene
    this.#hooks = hooks
    this.#pictures = options.pictures ?? SHARED_PICTURES
    this.#still = options.stillness ?? prefersStillness
    this.#order = sceneReadingOrder(scene)
    this.root = element('section', 'sol-scene')
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-label', scene.name)
    this.root.tabIndex = -1
    const style = element('style', 'sol-scene-style')
    style.textContent = SCENE_VIEW_CSS
    this.#backdrop = element('canvas', 'sol-scene-backdrop')
    this.#backdrop.setAttribute('aria-hidden', 'true')
    this.#frame = element('div', 'sol-scene-frame')
    this.#picture = element('canvas', 'sol-scene-picture')
    this.#picture.setAttribute('aria-hidden', 'true')
    this.#glow = element('canvas', 'sol-scene-glow')
    this.#glow.setAttribute('aria-hidden', 'true')
    this.#ring = element('div', 'sol-scene-ring')
    this.#ring.setAttribute('aria-hidden', 'true')
    this.#label = element('div', 'sol-scene-label')
    this.#label.setAttribute('aria-hidden', 'true')
    this.#label.hidden = true
    this.#live = element('p', 'sol-scene-live')
    this.#live.setAttribute('aria-live', 'polite')
    this.#frame.append(this.#picture, this.#glow)
    scene.spots.forEach((spot, index) => {
      const button = element('button', 'sol-scene-spot')
      button.type = 'button'
      button.dataset['spot'] = spot.id
      button.tabIndex = -1
      button.style.zIndex = String(scene.spots.length - index + 1)
      button.addEventListener('pointerenter', () => this.#highlight(index, false))
      button.addEventListener('focus', () => { this.#highlight(index, false); this.#ring.classList.add('is-shown') })
      button.addEventListener('blur', () => this.#ring.classList.remove('is-shown'))
      button.addEventListener('pointerdown', event => this.#pressStart(event, index))
      for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const) button.addEventListener(end, () => { this.#pressEnd(); this.#letHoldGo() })
      button.addEventListener('click', event => {
        event.preventDefault()
        if (this.#heldSpot === index) { this.#heldSpot = -1; return }
        this.#highlight(index, false)
        this.#choose(index)
      })
      this.#buttons.push(button)
      this.#frame.append(button)
    })
    this.#frame.append(this.#ring, this.#label)
    this.root.addEventListener('pointermove', event => {
      const box = this.root.getBoundingClientRect()
      if (box.width && box.height) this.#pointer = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height }
    })
    this.root.append(style, this.#backdrop, this.#frame, this.#live)
    this.#refreshLabels()
    this.#roving()
  }

  mount(host: HTMLElement): void { host.append(this.root) }

  /** The spot in reach, by id. */
  get highlighted(): string | null { return this.scene.spots[this.#highlighted]?.id ?? null }
  get buttons(): readonly HTMLButtonElement[] { return this.#buttons }
  /** What the live line last said. */
  get spoken(): string { return this.#live.textContent ?? '' }
  get labelText(): string { return this.#label.hidden ? '' : this.#label.textContent ?? '' }

  /** Brings a spot into reach, optionally moving focus to its button. */
  highlightSpot(id: string | null, focus: boolean): void {
    const index = id === null ? -1 : this.scene.spots.findIndex(spot => spot.id === id)
    if (index < 0) { this.#highlighted = -1; this.#roving(); this.#hideLabel(); return }
    this.#highlight(index, focus)
  }

  /** Focus on the scene itself, with nothing in reach. */
  focusScene(): void {
    this.#highlighted = -1
    this.#roving()
    this.#hideLabel()
    this.root.focus({ preventScroll: true })
  }

  /** Forget any choice under way: the view is shown or hidden again. */
  settle(): void {
    this.#busyLeft = 0
    this.#held = { next: false, previous: false }
    this.#repeat = 0
    this.#pressEnd()
    this.#refreshLabels()
  }

  /** E or Enter: choose the spot in reach, or bring the first into reach. */
  interact(): void {
    if (this.#highlighted < 0) { this.#highlight(this.#order[0] ?? -1, true); return }
    this.#choose(this.#highlighted)
  }

  /** Space chooses the spot in reach. Every other key is the shell's. */
  key(key: string, down: boolean, repeat: boolean): boolean {
    if (key !== ' ' || !down) return false
    if (!repeat) this.interact()
    return true
  }

  update(dt: number, input: MoveInput): void {
    if (!Number.isFinite(dt) || dt < 0) return
    this.#time += dt
    if (this.#busyLeft > 0) this.#busyLeft = Math.max(0, this.#busyLeft - dt)
    if (this.#sayLeft > 0) {
      this.#sayLeft -= dt
      if (this.#sayLeft <= 0) { this.#sayLeft = 0; this.#placeLabel(this.#highlighted, this.#ariaName(this.#highlighted)) }
    }
    this.#steer(dt, input)
    this.#layout()
    this.#paint()
  }

  /** Lays the view out for a host of this size (CSS pixels); the view reads its own host when not told. */
  layout(width: number, height: number, dpr = 1): void {
    this.#applySize(width, height, dpr)
  }

  /** Where a spot's middle sits, as fractions of the whole view (the picture is letterboxed inside it). */
  anchor(id: string): { readonly x: number; readonly y: number } | null {
    const spot = this.scene.spots.find(candidate => candidate.id === id)
    if (!spot) return null
    const [cx, cy] = spotCentroid(spot.shape)
    const { width, height } = this.#hostSize, frame = this.#frameBox
    if (!width || !height || !frame.width || !frame.height) return { x: cx, y: cy }
    return { x: (frame.left + cx * frame.width) / width, y: (frame.top + cy * frame.height) / height }
  }

  /** The box a spot's button covers, in CSS pixels of the picture frame. */
  hitBox(id: string): Box | null {
    const index = this.scene.spots.findIndex(spot => spot.id === id)
    return this.#hitBoxes[index] ?? null
  }

  leaveLeg(direction: VeilDirection, at?: { readonly x: number; readonly y: number }): VeilLeg {
    const spot = direction === 'in' ? this.#lastEntered : null
    const origin = at ?? (spot ? this.anchor(spot) : null) ?? { x: 0.5, y: 0.5 }
    return { element: this.root, picture: this.#veilPicture(), origin: [origin.x, origin.y], scale: VEIL_ZOOM[direction].leave }
  }

  arriveLeg(direction: VeilDirection): VeilLeg {
    const spot = direction === 'out' ? this.#lastEntered : null
    const origin = (spot ? this.anchor(spot) : null) ?? { x: 0.5, y: 0.5 }
    return { element: this.root, picture: this.#veilPicture(), origin: [origin.x, origin.y], scale: VEIL_ZOOM[direction].arrive }
  }

  /** The picture shrunk to a few cells, or the painter's flat colour without a canvas. */
  seed(): PlaceSeed {
    const flat = (): PlaceSeed => {
      const rgb = new Uint8ClampedArray(SEED_COLUMNS * SEED_ROWS * 3)
      const color = 'paint' in this.scene.picture ? SCENE_FLAT_COLOR[this.scene.picture.paint] : SCENE_FLAT_COLOR.parchment
      for (let i = 0; i < rgb.length; i += 3) { rgb[i] = color[0]; rgb[i + 1] = color[1]; rgb[i + 2] = color[2] }
      return { cols: SEED_COLUMNS, rows: SEED_ROWS, rgb }
    }
    if (!this.#layers.length || typeof document === 'undefined') return flat()
    try {
      const small = document.createElement('canvas')
      small.width = SEED_COLUMNS
      small.height = SEED_ROWS
      const ctx = canvasContext(small)
      if (!ctx) return flat()
      for (const layer of this.#layers) ctx.drawImage(layer, 0, 0, layer.width, layer.height, 0, 0, SEED_COLUMNS, SEED_ROWS)
      const data = ctx.getImageData(0, 0, SEED_COLUMNS, SEED_ROWS).data
      const rgb = new Uint8ClampedArray(SEED_COLUMNS * SEED_ROWS * 3)
      for (let i = 0, j = 0; i < data.length; i += 4, j += 3) { rgb[j] = data[i]!; rgb[j + 1] = data[i + 1]!; rgb[j + 2] = data[i + 2]! }
      return { cols: SEED_COLUMNS, rows: SEED_ROWS, rgb }
    } catch {
      return flat()
    }
  }

  /** Remembers the spot last taken, so coming back out lands on it. */
  rememberEntered(id: string | null): void { this.#lastEntered = id }

  dispose(): void {
    this.#pressEnd()
    if (this.#graceTimer !== null) clearTimeout(this.#graceTimer)
    this.#graceTimer = null
    this.root.remove()
    this.#layers = []
    this.#pictures.forget(this.scene.id)
  }

  // -- input ---------------------------------------------------------------

  #steer(dt: number, input: MoveInput): void {
    const next = input.right || input.down, previous = input.left || input.up
    const step = next && !previous ? 1 : previous && !next ? -1 : 0
    const was = this.#held.next ? 1 : this.#held.previous ? -1 : 0
    this.#held = { next: step === 1, previous: step === -1 }
    if (!step) { this.#repeat = 0; return }
    if (step !== was) { this.#cycle(step); this.#repeat = SCENE_REPEAT_AFTER; return }
    this.#repeat -= dt
    while (this.#repeat <= 0) { this.#cycle(step); this.#repeat += SCENE_REPEAT_EVERY }
  }

  #cycle(step: 1 | -1): void {
    if (!this.#order.length) return
    const at = this.#order.indexOf(this.#highlighted)
    const position = at < 0 ? (step === 1 ? 0 : this.#order.length - 1) : (at + step + this.#order.length) % this.#order.length
    this.#highlight(this.#order[position]!, true)
    this.#live.textContent = this.#ariaName(this.#highlighted)
  }

  #pressStart(event: PointerEvent, index: number): void {
    this.#pressEnd()
    // A new press starts clean: a hold that ended without its click is over.
    this.#heldSpot = -1
    if (event.pointerType !== 'touch') return
    this.#holdTimer = setTimeout(() => {
      this.#holdTimer = null
      this.#heldSpot = index
      this.#highlight(index, false)
      this.#live.textContent = this.#ariaName(index)
    }, SCENE_HOLD_MS)
  }

  #pressEnd(): void {
    if (this.#holdTimer !== null) clearTimeout(this.#holdTimer)
    this.#holdTimer = null
  }

  /** The finger is up: the click a hold makes comes at once, so after a
   *  moment the hold is forgotten whether or not a click came. */
  #letHoldGo(): void {
    if (this.#heldSpot < 0) return
    if (this.#graceTimer !== null) clearTimeout(this.#graceTimer)
    this.#graceTimer = setTimeout(() => { this.#graceTimer = null; this.#heldSpot = -1 }, HELD_CLICK_GRACE_MS)
  }

  #choose(index: number): void {
    const spot = this.scene.spots[index]
    if (!spot || this.#busyLeft > 0) return
    if (this.#hooks.seated(spot.id) !== null) {
      this.#busyLeft = SCENE_BUSY_SECONDS
      this.#lastEntered = spot.id
      this.#hooks.enter(spot.id)
      return
    }
    const words = spot.say ?? SCENE_NOTHING_YET
    this.#sayLeft = SCENE_SAY_SECONDS
    this.#placeLabel(index, words)
    this.#live.textContent = words
    this.#hooks.found(spot.id)
  }

  // -- highlight, labels and focus ------------------------------------------

  #ariaName(index: number): string {
    const spot = this.scene.spots[index]
    if (!spot) return ''
    const seated = this.#hooks.seated(spot.id)
    return seated ? `${spot.name} · ${seated}` : spot.name
  }

  #refreshLabels(): void {
    this.#buttons.forEach((button, index) => button.setAttribute('aria-label', this.#ariaName(index)))
  }

  #highlight(index: number, focus: boolean): void {
    if (!this.scene.spots[index]) return
    const changed = index !== this.#highlighted
    this.#highlighted = index
    this.#roving()
    if (changed || !this.#sayLeft) { this.#sayLeft = 0; this.#placeLabel(index, this.#ariaName(index)) }
    this.#placeRing(index)
    if (focus) this.#buttons[index]?.focus({ preventScroll: true })
  }

  /** One spot button takes Tab focus: the one in reach, else the first in reading order. */
  #roving(): void {
    const keeper = this.#highlighted >= 0 ? this.#highlighted : this.#order[0] ?? -1
    this.#buttons.forEach((button, index) => { button.tabIndex = index === keeper ? 0 : -1 })
  }

  #hideLabel(): void {
    this.#sayLeft = 0
    this.#label.hidden = true
    this.#ring.classList.remove('is-shown')
  }

  #placeLabel(index: number, text: string): void {
    const box = this.#hitBoxes[index]
    if (!text || index < 0) { this.#label.hidden = true; return }
    this.#label.textContent = text
    this.#label.hidden = false
    if (box) {
      this.#label.style.left = `${box.left + box.width / 2}px`
      this.#label.style.top = `${Math.max(0, box.top - LABEL_GAP)}px`
    } else {
      const spot = this.scene.spots[index]!
      const top = spotBounds(spot.shape)[1]
      const [cx] = spotCentroid(spot.shape)
      this.#label.style.left = percent(cx)
      this.#label.style.top = percent(top)
    }
  }

  #placeRing(index: number): void {
    const box = this.#hitBoxes[index], spot = this.scene.spots[index]
    if (!spot) return
    this.#ring.classList.toggle('is-round', 'ellipse' in spot.shape)
    if (box) {
      Object.assign(this.#ring.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` })
    } else {
      const [left, top, right, bottom] = spotBounds(spot.shape)
      Object.assign(this.#ring.style, { left: percent(left), top: percent(top), width: percent(right - left), height: percent(bottom - top) })
    }
  }

  // -- layout and painting ----------------------------------------------------

  #layout(): void {
    const host = this.root.parentElement ?? this.root
    const width = host.clientWidth, height = host.clientHeight
    const dpr = Math.min(MAX_DPR, globalThis.devicePixelRatio || 1)
    if (width !== this.#hostSize.width || height !== this.#hostSize.height || dpr !== this.#dpr) this.#applySize(width, height, dpr)
  }

  #applySize(width: number, height: number, dpr: number): void {
    this.#hostSize = { width, height }
    this.#dpr = dpr
    this.#drawnStill = false
    if (!width || !height) {
      this.#frameBox = { left: 0, top: 0, width: 0, height: 0 }
      this.#hitBoxes = []
      Object.assign(this.#frame.style, { left: '0px', top: '0px', width: '100%', height: '100%' })
      this.scene.spots.forEach((spot, index) => this.#placeButton(index, null, spot.shape))
      return
    }
    const aspect = this.scene.aspect
    const frameWidth = Math.min(width, height * aspect), frameHeight = frameWidth / aspect
    const frame: Box = { left: (width - frameWidth) / 2, top: (height - frameHeight) / 2, width: frameWidth, height: frameHeight }
    this.#frameBox = frame
    Object.assign(this.#frame.style, { left: `${frame.left}px`, top: `${frame.top}px`, width: `${frame.width}px`, height: `${frame.height}px` })
    this.#hitBoxes = this.scene.spots.map(spot => this.#hitBoxOf(spot, frame))
    this.scene.spots.forEach((spot, index) => this.#placeButton(index, this.#hitBoxes[index]!, spot.shape))
    for (const canvas of [this.#picture, this.#glow]) {
      canvas.width = Math.max(1, Math.round(frame.width * dpr))
      canvas.height = Math.max(1, Math.round(frame.height * dpr))
    }
    this.#backdrop.width = Math.max(1, Math.round(width * dpr))
    this.#backdrop.height = Math.max(1, Math.round(height * dpr))
    this.#layers = 'paint' in this.scene.picture
      ? this.#pictures.layers(this.scene.id, this.scene.picture, this.#light, frame.width, frame.height, dpr)
      : []
    this.#paintBackdrop()
    if (this.#highlighted >= 0) { this.#placeRing(this.#highlighted); this.#placeLabel(this.#highlighted, this.#label.textContent ?? '') }
  }

  get #light(): SceneLight { return this.scene.light ?? 'day' }

  /** A spot's button: its shape's box, grown to SPOT_HIT_MIN around its middle where it is smaller. */
  #hitBoxOf(spot: SceneSpot, frame: Box): Box {
    const [left, top, right, bottom] = spotBounds(spot.shape)
    const [cx, cy] = spotCentroid(spot.shape)
    let x = left * frame.width, y = top * frame.height, width = (right - left) * frame.width, height = (bottom - top) * frame.height
    if (width < SPOT_HIT_MIN) { width = SPOT_HIT_MIN; x = cx * frame.width - SPOT_HIT_MIN / 2 }
    if (height < SPOT_HIT_MIN) { height = SPOT_HIT_MIN; y = cy * frame.height - SPOT_HIT_MIN / 2 }
    return { left: x, top: y, width, height }
  }

  #placeButton(index: number, box: Box | null, shape: SceneShape): void {
    const button = this.#buttons[index]!
    const [left, top, right, bottom] = spotBounds(shape)
    if (box) Object.assign(button.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` })
    else Object.assign(button.style, { left: percent(left), top: percent(top), width: percent(right - left), height: percent(bottom - top) })
    // Clip to the shape only when the shape itself is big enough to touch.
    const grown = !!box && (box.width > (right - left) * this.#frameBox.width + 0.5 || box.height > (bottom - top) * this.#frameBox.height + 0.5)
    if (grown) { button.style.clipPath = ''; return }
    if ('ellipse' in shape) { button.style.clipPath = 'ellipse(50% 50% at 50% 50%)'; return }
    const spanX = right - left || 1, spanY = bottom - top || 1
    button.style.clipPath = `polygon(${shape.polygon.map(([x, y]) => `${percent((x - left) / spanX)} ${percent((y - top) / spanY)}`).join(', ')})`
  }

  #paintBackdrop(): void {
    const ctx = canvasContext(this.#backdrop)
    if (!ctx || !this.#layers.length) return
    const { width, height } = this.#backdrop
    const aspect = this.scene.aspect
    const coverWidth = Math.max(width, height * aspect), coverHeight = coverWidth / aspect
    ctx.clearRect(0, 0, width, height)
    for (const layer of this.#layers) ctx.drawImage(layer, (width - coverWidth) / 2, (height - coverHeight) / 2, coverWidth, coverHeight)
    ctx.fillStyle = `rgba(4, 6, 12, ${BARS_DIM})`
    ctx.fillRect(0, 0, width, height)
  }

  #paint(): void {
    if (!this.#frameBox.width) return
    const still = this.#still()
    const picture = canvasContext(this.#picture)
    const animate = !still && this.#layers.length > 1
    if (picture && this.#layers.length && (animate || !this.#drawnStill)) {
      this.#drawPicture(picture, still)
      this.#drawnStill = true
    }
    const glow = canvasContext(this.#glow)
    if (!glow) return
    const { width, height } = this.#glow
    glow.clearRect(0, 0, width, height)
    const spot = this.scene.spots[this.#highlighted]
    if (spot) {
      const pulse = still ? 1 : PULSE_LOW + (1 - PULSE_LOW) * Math.cos((this.#time / PULSE_SECONDS) * Math.PI * 2)
      this.#tracePath(glow, spot.shape, width, height)
      glow.fillStyle = `rgba(255, 236, 170, ${(GLOW_FILL_ALPHA * pulse).toFixed(3)})`
      glow.fill()
      for (const [lineWidth, alpha] of GLOW_STROKES) {
        glow.lineWidth = lineWidth * this.#dpr
        glow.strokeStyle = `rgba(255, 244, 214, ${(alpha * pulse).toFixed(3)})`
        glow.stroke()
      }
    }
    if (still) return
    this.scene.spots.forEach((candidate, index) => {
      if (this.#hooks.seated(candidate.id) === null) return
      const phase = ((this.#time + index * TWINKLE_STAGGER) % TWINKLE_SECONDS) / TWINKLE_SECONDS
      if (phase > TWINKLE_SHOWN / TWINKLE_SECONDS) return
      const [cx, cy] = spotCentroid(candidate.shape)
      const strength = Math.sin((phase / (TWINKLE_SHOWN / TWINKLE_SECONDS)) * Math.PI)
      glow.fillStyle = `rgba(255, 248, 224, ${(TWINKLE_ALPHA * strength).toFixed(3)})`
      const size = TWINKLE_PIXELS * this.#dpr
      glow.fillRect(cx * width - size / 2, cy * height - size / 2, size, size)
    })
  }

  #drawPicture(ctx: CanvasRenderingContext2D, still: boolean): void {
    const { width, height } = this.#picture
    ctx.clearRect(0, 0, width, height)
    if (this.#layers.length === 1 || still) {
      for (const layer of this.#layers) ctx.drawImage(layer, 0, 0, width, height)
      return
    }
    // The vista's three layers drift a little, the near one following the pointer.
    const margin = (DRIFT_PIXELS[2] + POINTER_PIXELS) * this.#dpr
    const wave = Math.sin((this.#time / DRIFT_SECONDS) * Math.PI * 2)
    this.#layers.forEach((layer, index) => {
      const drift = (DRIFT_PIXELS[index] ?? 0) * this.#dpr * wave
      const follow = index === this.#layers.length - 1 ? (0.5 - this.#pointer.x) * POINTER_PIXELS * 2 * this.#dpr : 0
      ctx.drawImage(layer, -margin + drift + follow, -margin * (height / width), width + margin * 2, height + margin * 2 * (height / width))
    })
  }

  #tracePath(ctx: CanvasRenderingContext2D, shape: SceneShape, width: number, height: number): void {
    ctx.beginPath()
    if ('ellipse' in shape) {
      const [cx, cy, rx, ry] = shape.ellipse
      ctx.ellipse(cx * width, cy * height, rx * width, ry * height, 0, 0, Math.PI * 2)
      return
    }
    shape.polygon.forEach(([x, y], index) => (index ? ctx.lineTo(x * width, y * height) : ctx.moveTo(x * width, y * height)))
    ctx.closePath()
  }

  /** The scene as the veil sees it: the dimmed bars and the picture in its frame, shrunk to blocks. */
  #veilPicture(): VeilPicture {
    const { width, height } = this.#hostSize
    const cols = VEIL_COLUMNS, rows = Math.max(1, Math.round(VEIL_COLUMNS * (height && width ? height / width : 1 / this.scene.aspect)))
    const color = 'paint' in this.scene.picture ? SCENE_FLAT_COLOR[this.scene.picture.paint] : SCENE_FLAT_COLOR.parchment
    return {
      cols, rows,
      paint: (ctx, block) => {
        const across = Math.ceil(cols / block), down = Math.ceil(rows / block)
        ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`
        ctx.fillRect(0, 0, across, down)
        if (!this.#layers.length || !width || !height) return
        ctx.imageSmoothingEnabled = true
        if (this.#backdrop.width) ctx.drawImage(this.#backdrop, 0, 0, this.#backdrop.width, this.#backdrop.height, 0, 0, across, down)
        const frame = this.#frameBox
        for (const layer of this.#layers) {
          ctx.drawImage(layer, 0, 0, layer.width, layer.height, (frame.left / width) * across, (frame.top / height) * down, (frame.width / width) * across, (frame.height / height) * down)
        }
      },
    }
  }
}

export const SCENE_VIEW_CSS = `
.sol-scene{position:relative;width:100%;height:100%;overflow:hidden;background:#060a14;outline:none;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.sol-scene-backdrop{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.sol-scene-frame{position:absolute;left:0;top:0;width:100%;height:100%}
.sol-scene-picture,.sol-scene-glow{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.sol-scene .sol-scene-spot{position:absolute;display:block;margin:0;padding:0;border:0;border-radius:0;background:transparent;cursor:pointer;-webkit-tap-highlight-color:transparent;forced-color-adjust:none}
.sol-scene .sol-scene-spot:focus,.sol-scene .sol-scene-spot:focus-visible{outline:none}
.sol-scene-ring{position:absolute;display:none;pointer-events:none;border-radius:2px;outline:2px solid #ffe7a8;outline-offset:2px;z-index:30}
.sol-scene-ring.is-round{border-radius:50%}
.sol-scene-ring.is-shown{display:block}
.sol-scene-label{position:absolute;z-index:31;transform:translate(-50%,-100%);max-width:min(320px,80%);padding:5px 9px;border:1px solid rgba(255,231,168,.35);border-radius:4px;background:rgba(12,16,28,.88);color:#fff4d6;font:600 13px/1.35 system-ui,sans-serif;text-align:center;pointer-events:none}
.sol-scene-label[hidden]{display:none}
.sol-scene-live{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (forced-colors:active){.sol-scene-ring{outline-color:Highlight}.sol-scene-label{border-color:CanvasText}}
`
