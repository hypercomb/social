// games/bubble/shell/controls.ts
//
// THE HANDS ON THE BEES. Turns the keyboard, gamepads and the on-screen touch
// buttons into one `PlayerInput` per bee per step.
//
//                 one bee               two bees: yellow     blue
//   move          A D  or  ← →          ← →                  A D
//   jump          Space or K (or ↑, W)  ↑                    W
//   blow          J  (or ↓, S)          ↓                    S
//   run           either Shift          right Shift          left Shift
//   range         L  (or E, /)          /                    E
//
// A one-bee game's own keys are Space or K to jump, J to blow and L to switch
// the shot's range, with a hand on A D or the arrows; every two-bee key works
// too. In a two-bee game Space, K, J and L belong to nobody. The range key does
// something only once a bee holds the reed pipe; the game says so when pressed
// without it. Keys are read by their place on the keyboard (`code`),
// so the clusters work on any layout. Running needs the shoe; without it a
// held Shift does nothing.
//
// A press shorter than a frame must never be lost: a frame can run no step at
// all (fast screens) and a key can go down and up between two frames. So
// every press is LATCHED as well as held, and the latch stays until a step
// reads it. The engine tells a press from a hold itself.
//
// Gamepads are polled once a frame: the first pad is the yellow bee and the
// second the blue one. The shoulder buttons and triggers run; the top face
// button (Y, triangle) switches the range; the button left of start (back,
// select, view) opens the options. Touch buttons drive the yellow bee only,
// and have no run.

import type { PlayerInput, PlayerSlot } from '../engine/types.js'
import { IDLE_INPUT } from '../engine/types.js'

export type BubbleControl = 'left' | 'right' | 'jump' | 'blow' | 'run' | 'range'

/** Keys that work the menu rather than a bee. */
export type BubbleMenuKey = 'enter' | 'space' | 'two' | 'pause' | 'mute' | 'options'

interface Binding {
  readonly slot: PlayerSlot
  readonly control: BubbleControl
}

const CONTROLS: readonly BubbleControl[] = ['left', 'right', 'jump', 'blow', 'run', 'range']

const ONE_BEE = new Map<string, BubbleControl>([
  ['ArrowLeft', 'left'], ['KeyA', 'left'],
  ['ArrowRight', 'right'], ['KeyD', 'right'],
  ['Space', 'jump'], ['KeyK', 'jump'], ['ArrowUp', 'jump'], ['KeyW', 'jump'],
  ['KeyJ', 'blow'], ['ArrowDown', 'blow'], ['KeyS', 'blow'],
  ['ShiftLeft', 'run'], ['ShiftRight', 'run'],
  ['KeyL', 'range'], ['KeyE', 'range'], ['Slash', 'range'],
])

const TWO_BEES = new Map<string, Binding>([
  ['ArrowLeft', { slot: 0, control: 'left' }], ['ArrowRight', { slot: 0, control: 'right' }],
  ['ArrowUp', { slot: 0, control: 'jump' }], ['ArrowDown', { slot: 0, control: 'blow' }],
  // Each bee's Shift sits on its own side of the keyboard.
  ['ShiftRight', { slot: 0, control: 'run' }],
  // Each bee's range key sits by its own hand: / by the arrows, E by W and D.
  ['Slash', { slot: 0, control: 'range' }],
  ['KeyA', { slot: 1, control: 'left' }], ['KeyD', { slot: 1, control: 'right' }],
  ['KeyW', { slot: 1, control: 'jump' }], ['KeyS', { slot: 1, control: 'blow' }],
  ['ShiftLeft', { slot: 1, control: 'run' }],
  ['KeyE', { slot: 1, control: 'range' }],
])

/** Every key a bee answers to in either game, so the page never scrolls on one
 *  (nor opens its quick find on /). */
const GAME_KEYS = new Set<string>([...ONE_BEE.keys(), ...TWO_BEES.keys()])

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

/** The keys that step the difficulty while the title shows, and which way. */
const DIFFICULTY_STEP_KEYS = new Map<string, -1 | 1>([['ArrowLeft', -1], ['KeyA', -1], ['ArrowRight', 1], ['KeyD', 1]])

// Gamepads, in the browser's standard mapping.
const PAD_JUMP = 0
const PAD_BLOW = [1, 2]
/** The top face button (Y, triangle): the shot's range. */
const PAD_RANGE = 3
/** The shoulder buttons and the triggers. */
const PAD_RUN = [4, 5, 6, 7]
/** Back, select or view: the button left of start. */
const PAD_OPTIONS = 8
const PAD_START = 9
const PAD_LEFT = 14
const PAD_RIGHT = 15
/** How far the left stick leans before the bee walks. Past half-way, so a
 *  worn stick resting a little off centre never walks a bee on its own. */
const STICK_LEAN = 0.5

/** Which key this is, by its place on the keyboard. The arrows go by name so
 *  the number pad's arrows count; a synthetic event without a code falls back
 *  to its character. */
function keyIdentity(event: KeyboardEvent): string {
  const key = event.key ?? ''
  if (ARROWS.has(key)) return key
  if (event.code) return event.code
  if (key === ' ' || key === 'Spacebar') return 'Space'
  if (key === '/') return 'Slash'
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`
  if (/^[0-9]$/.test(key)) return `Digit${key}`
  return key
}

/** The menu key this event is, if any. Letters go by the character printed on
 *  the key (P pauses, M mutes on any layout); the code is the fallback for an
 *  event that carries no usable character. */
export function menuKeyOf(event: KeyboardEvent): BubbleMenuKey | null {
  const key = event.key ?? ''
  if (key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter') return 'enter'
  if (key === ' ' || key === 'Spacebar' || event.code === 'Space') return 'space'
  if (key === '2' || event.code === 'Digit2') return 'two'
  if (key === 'Tab' || event.code === 'Tab') return 'options'
  const letter = key.length === 1 ? key.toLowerCase() : ''
  if (letter === 'p' || (!letter && event.code === 'KeyP')) return 'pause'
  if (letter === 'm' || (!letter && event.code === 'KeyM')) return 'mute'
  return null
}

function connectedPads(): Gamepad[] {
  const source = typeof navigator === 'undefined' ? undefined : navigator
  if (!source || typeof source.getGamepads !== 'function') return []
  try {
    return Array.from(source.getGamepads() ?? []).filter((pad): pad is Gamepad => !!pad && pad.connected !== false)
  } catch {
    // A page the gamepad feature is not allowed in throws rather than answers.
    return []
  }
}

function buttonDown(pad: Gamepad, index: number): boolean {
  const button = pad.buttons?.[index]
  return !!button && (button.pressed || button.value > 0.5)
}

function padControls(pad: Gamepad): Set<BubbleControl> {
  const held = new Set<BubbleControl>()
  const lean = pad.axes?.[0] ?? 0
  if (buttonDown(pad, PAD_LEFT) || lean <= -STICK_LEAN) held.add('left')
  if (buttonDown(pad, PAD_RIGHT) || lean >= STICK_LEAN) held.add('right')
  if (buttonDown(pad, PAD_JUMP)) held.add('jump')
  if (PAD_BLOW.some(index => buttonDown(pad, index))) held.add('blow')
  if (PAD_RUN.some(index => buttonDown(pad, index))) held.add('run')
  if (buttonDown(pad, PAD_RANGE)) held.add('range')
  return held
}

function controlOf(target: EventTarget | Element | null | undefined): BubbleControl | null {
  const element = target as Element | null | undefined
  const button = typeof element?.closest === 'function' ? element.closest('[data-control]') : null
  const value = button?.getAttribute('data-control')
  return CONTROLS.find(control => control === value) ?? null
}

function elementAt(x: number, y: number): Element | null {
  try {
    return typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : null
  } catch {
    return null
  }
}

export class BubbleControls {
  #players: 1 | 2 = 1
  /** Keys down now, by identity. Which bee a key drives is decided when it is read. */
  readonly #keys = new Set<string>()
  /** Keys whose press worked the menu: they drive nothing until they come up. */
  readonly #swallowed = new Set<string>()
  readonly #latched: readonly [Set<BubbleControl>, Set<BubbleControl>] = [new Set(), new Set()]
  #presses = 0
  #pads: [Set<BubbleControl>, Set<BubbleControl>] = [new Set(), new Set()]
  readonly #padStart: [boolean, boolean] = [false, false]
  readonly #padOptions: [boolean, boolean] = [false, false]
  /** A pad's options button went down and nobody has asked yet. */
  #optionsAsked = false
  /** While true, the left and right presses also step the difficulty. */
  #stepsOn = false
  /** The latest difficulty step not yet read (0: none). */
  #step: -1 | 0 | 1 = 0
  /** Each pad's d-pad left and right on the last poll, to tell a press. */
  readonly #padSteps: [[boolean, boolean], [boolean, boolean]] = [[false, false], [false, false]]
  /** Fingers on the touch buttons: pointer id → the button under it. */
  readonly #touches = new Map<number, BubbleControl>()
  #touchButtons: HTMLElement[] = []

  get playerCount(): 1 | 2 { return this.#players }

  /** How many presses have been latched for the bees so far: keys, pad
   *  buttons and touch buttons. A held key repeating in is no press. */
  get presses(): number { return this.#presses }

  /** How many bees are playing: it decides who the keys belong to. */
  setPlayerCount(count: number): void {
    this.#players = count === 2 ? 2 : 1
  }

  /** A key went down. True when it is a bee's key (the page must not scroll). */
  keyDown(event: KeyboardEvent): boolean {
    const id = keyIdentity(event)
    if (this.#swallowed.has(id)) return true
    if (!GAME_KEYS.has(id)) return false
    if (!this.#keys.has(id)) {
      this.#keys.add(id)
      // A key already down when the overlay opened repeats in: held, never a press.
      if (!event.repeat) {
        const binding = this.#bindingOf(id)
        if (binding) this.#latch(binding.slot, binding.control)
        this.#noteStep(DIFFICULTY_STEP_KEYS.get(id))
      }
    }
    return true
  }

  /** A key came up. Always honoured, whatever else is held, so no key sticks. */
  keyUp(event: KeyboardEvent): boolean {
    const id = keyIdentity(event)
    const known = GAME_KEYS.has(id) || this.#swallowed.has(id)
    this.#swallowed.delete(id)
    this.#keys.delete(id)
    return known
  }

  /** This press started or continued a game: it must not also blow or jump. */
  swallow(event: KeyboardEvent): void {
    const id = keyIdentity(event)
    this.#swallowed.add(id)
    this.#keys.delete(id)
  }

  /** One bee's controls for one step. Reading spends that bee's latched
   *  presses. `run` and `range` are there only while they are held. */
  read(slot: PlayerSlot): PlayerInput {
    let left = false, right = false, jump = false, blow = false, run = false, range = false
    const take = (control: BubbleControl): void => {
      switch (control) {
        case 'left': left = true; break
        case 'right': right = true; break
        case 'jump': jump = true; break
        case 'blow': blow = true; break
        case 'run': run = true; break
        case 'range': range = true; break
        default: {
          const unhandled: never = control
          void unhandled
        }
      }
    }
    for (const id of this.#keys) {
      const binding = this.#bindingOf(id)
      if (binding?.slot === slot) take(binding.control)
    }
    this.#pads[slot].forEach(take)
    if (slot === 0) this.#touches.forEach(take)
    const latched = this.#latched[slot]
    latched.forEach(take)
    latched.clear()
    if (!run && !range) return left || right || jump || blow ? { left, right, jump, blow } : IDLE_INPUT
    return { left, right, jump, blow, ...(run ? { run } : {}), ...(range ? { range } : {}) }
  }

  /** Read the gamepads (once a frame). Returns the bees whose pad's start
   *  button went down since the last poll. A pad's options button is kept
   *  for takeOptionsPress. */
  pollGamepads(): PlayerSlot[] {
    const pads = connectedPads()
    const started: PlayerSlot[] = []
    for (const slot of [0, 1] as const) {
      const pad = pads[slot]
      const held = pad ? padControls(pad) : new Set<BubbleControl>()
      for (const control of held) if (!this.#pads[slot].has(control)) this.#latch(slot, control)
      this.#pads[slot] = held
      const start = !!pad && buttonDown(pad, PAD_START)
      if (start && !this.#padStart[slot]) started.push(slot)
      this.#padStart[slot] = start
      const options = !!pad && buttonDown(pad, PAD_OPTIONS)
      if (options && !this.#padOptions[slot]) this.#optionsAsked = true
      this.#padOptions[slot] = options
      const left = !!pad && buttonDown(pad, PAD_LEFT)
      const right = !!pad && buttonDown(pad, PAD_RIGHT)
      if (left && !this.#padSteps[slot][0]) this.#noteStep(-1)
      if (right && !this.#padSteps[slot][1]) this.#noteStep(1)
      this.#padSteps[slot] = [left, right]
    }
    return started
  }

  /** Let the left and right presses step the difficulty (the title and a
   *  finished game over), or stop them; stopping forgets a step not yet read. */
  setDifficultySteps(on: boolean): void {
    this.#stepsOn = on === true
    if (!this.#stepsOn) this.#step = 0
  }

  /** The latest difficulty step since the last read, once: -1 left, 1 right, 0 none. */
  takeDifficultyStep(): -1 | 0 | 1 {
    const step = this.#step
    this.#step = 0
    return step
  }

  /** True once for each press of a pad's options button since the last ask. */
  takeOptionsPress(): boolean {
    const asked = this.#optionsAsked
    this.#optionsAsked = false
    return asked
  }

  /** Drive the yellow bee from the touch buttons under `pad` (each carries
   *  `data-control`). A finger may slide from one button to another. Returns
   *  the unbinding. */
  bindTouchPad(pad: HTMLElement): () => void {
    const down = (event: PointerEvent): void => {
      const control = controlOf(event.target)
      if (!control) return
      event.preventDefault()
      const button = (event.target as Element).closest('[data-control]')
      // A mouse held on a button and released off it must still let go.
      try { button?.setPointerCapture?.(event.pointerId) } catch { /* not a live pointer */ }
      this.#touches.set(event.pointerId, control)
      this.#latch(0, control)
      this.#paintTouches()
    }
    const move = (event: PointerEvent): void => {
      const current = this.#touches.get(event.pointerId)
      if (current === undefined) return
      const over = controlOf(elementAt(event.clientX, event.clientY))
      if (!over || over === current) return
      this.#touches.set(event.pointerId, over)
      this.#latch(0, over)
      this.#paintTouches()
    }
    const up = (event: PointerEvent): void => {
      if (this.#touches.delete(event.pointerId)) this.#paintTouches()
    }
    pad.addEventListener('pointerdown', down)
    pad.addEventListener('pointermove', move)
    pad.addEventListener('pointerup', up)
    pad.addEventListener('pointercancel', up)
    pad.addEventListener('lostpointercapture', up)
    this.#touchButtons = Array.from(pad.querySelectorAll<HTMLElement>('[data-control]'))
    return () => {
      pad.removeEventListener('pointerdown', down)
      pad.removeEventListener('pointermove', move)
      pad.removeEventListener('pointerup', up)
      pad.removeEventListener('pointercancel', up)
      pad.removeEventListener('lostpointercapture', up)
      this.#touches.clear()
      this.#paintTouches()
      this.#touchButtons = []
    }
  }

  /** Latch each control `input` holds for that bee's next read, as one
   *  press: a tap in a maze steps the bee once, however short. */
  latchInput(slot: PlayerSlot, input: PlayerInput): void {
    const held = CONTROLS.filter(control => input[control])
    if (!held.length) return
    for (const control of held) this.#latched[slot].add(control)
    this.#presses++
  }

  /** Forget presses not yet read (a game just started, or play resumed). */
  clearLatches(): void {
    this.#latched[0].clear()
    this.#latched[1].clear()
  }

  /** Let go of everything: the window lost focus, so key-ups may never come. */
  releaseAll(): void {
    this.#keys.clear()
    this.#swallowed.clear()
    this.#touches.clear()
    this.#pads = [new Set(), new Set()]
    this.clearLatches()
    this.#paintTouches()
  }

  #noteStep(step: -1 | 1 | undefined): void {
    if (this.#stepsOn && step !== undefined) this.#step = step
  }

  #latch(slot: PlayerSlot, control: BubbleControl): void {
    this.#latched[slot].add(control)
    this.#presses++
  }

  #bindingOf(id: string): Binding | null {
    if (this.#players === 2) return TWO_BEES.get(id) ?? null
    const control = ONE_BEE.get(id)
    return control ? { slot: 0, control } : null
  }

  #paintTouches(): void {
    const active = new Set(this.#touches.values())
    for (const button of this.#touchButtons) {
      const control = controlOf(button)
      button.classList.toggle('bb-down', control !== null && active.has(control))
    }
  }
}
