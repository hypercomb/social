// games/bubble/shell/controls.spec.ts

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { PlayerInput } from '../engine/types.js'
import { BubbleControls, menuKeyOf } from './controls.js'
import { buildBubblePage, type BubblePage } from './page.js'

const NONE: PlayerInput = { left: false, right: false, jump: false, blow: false }

function key(type: 'keydown' | 'keyup', init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init })
}
const down = (controls: BubbleControls, init: KeyboardEventInit): boolean => controls.keyDown(key('keydown', init))
const up = (controls: BubbleControls, init: KeyboardEventInit): boolean => controls.keyUp(key('keyup', init))
const only = (input: Partial<PlayerInput>): PlayerInput => ({ ...NONE, ...input })

/** Hold a key, read both bees, let it go. */
function heldBy(controls: BubbleControls, init: KeyboardEventInit): [PlayerInput, PlayerInput] {
  down(controls, init)
  const read: [PlayerInput, PlayerInput] = [{ ...controls.read(0) }, { ...controls.read(1) }]
  up(controls, init)
  controls.read(0)
  controls.read(1)
  return read
}

describe('the keyboard', () => {
  it('gives every key to the yellow bee in a one-bee game', () => {
    const controls = new BubbleControls()
    const cases: [KeyboardEventInit, Partial<PlayerInput>][] = [
      [{ key: 'ArrowLeft', code: 'ArrowLeft' }, { left: true }],
      [{ key: 'ArrowRight', code: 'ArrowRight' }, { right: true }],
      [{ key: 'ArrowUp', code: 'ArrowUp' }, { jump: true }],
      [{ key: 'ArrowDown', code: 'ArrowDown' }, { blow: true }],
      [{ key: 'a', code: 'KeyA' }, { left: true }],
      [{ key: 'd', code: 'KeyD' }, { right: true }],
      [{ key: 'w', code: 'KeyW' }, { jump: true }],
      [{ key: 's', code: 'KeyS' }, { blow: true }],
      [{ key: ' ', code: 'Space' }, { jump: true }],
      [{ key: 'k', code: 'KeyK' }, { jump: true }],
      [{ key: 'j', code: 'KeyJ' }, { blow: true }],
    ]
    for (const [init, expected] of cases) {
      expect(heldBy(controls, init), init.code).toEqual([only(expected), NONE])
    }
  })

  it('splits the keys in a two-bee game: arrows for yellow, A D W S for blue', () => {
    const controls = new BubbleControls()
    controls.setPlayerCount(2)
    expect(controls.playerCount).toBe(2)
    const cases: [KeyboardEventInit, PlayerInput, PlayerInput][] = [
      [{ key: 'ArrowLeft', code: 'ArrowLeft' }, only({ left: true }), NONE],
      [{ key: 'ArrowRight', code: 'ArrowRight' }, only({ right: true }), NONE],
      [{ key: 'ArrowUp', code: 'ArrowUp' }, only({ jump: true }), NONE],
      [{ key: 'ArrowDown', code: 'ArrowDown' }, only({ blow: true }), NONE],
      [{ key: 'a', code: 'KeyA' }, NONE, only({ left: true })],
      [{ key: 'd', code: 'KeyD' }, NONE, only({ right: true })],
      [{ key: 'w', code: 'KeyW' }, NONE, only({ jump: true })],
      [{ key: 's', code: 'KeyS' }, NONE, only({ blow: true })],
      // The one-bee extras belong to nobody when two bees share the keyboard.
      [{ key: ' ', code: 'Space' }, NONE, NONE],
      [{ key: 'k', code: 'KeyK' }, NONE, NONE],
      [{ key: 'j', code: 'KeyJ' }, NONE, NONE],
    ]
    for (const [init, yellow, blue] of cases) expect(heldBy(controls, init), init.code).toEqual([yellow, blue])
  })

  it('reads a key by its place, and by its character when an event has no code', () => {
    const controls = new BubbleControls()
    // The W key's place prints Z on a French keyboard: it is still the jump key.
    expect(heldBy(controls, { key: 'z', code: 'KeyW' })).toEqual([only({ jump: true }), NONE])
    expect(heldBy(controls, { key: 'D' })).toEqual([only({ right: true }), NONE])
    expect(heldBy(controls, { key: ' ' })).toEqual([only({ jump: true }), NONE])
    expect(heldBy(controls, { key: 'j' })).toEqual([only({ blow: true }), NONE])
    expect(heldBy(controls, { key: 'k' })).toEqual([only({ jump: true }), NONE])
    // The number pad's arrows go by name.
    expect(heldBy(controls, { key: 'ArrowLeft', code: 'Numpad4' })).toEqual([only({ left: true }), NONE])
  })

  it('says which keys are its own, so the page does not scroll on them', () => {
    const controls = new BubbleControls()
    expect(down(controls, { key: 'ArrowDown', code: 'ArrowDown' })).toBe(true)
    expect(down(controls, { key: 'q', code: 'KeyQ' })).toBe(false)
    expect(down(controls, { key: 'Enter', code: 'Enter' })).toBe(false)
    expect(up(controls, { key: 'ArrowDown', code: 'ArrowDown' })).toBe(true)
  })

  it('runs on either Shift in a one-bee game', () => {
    const controls = new BubbleControls()
    for (const code of ['ShiftLeft', 'ShiftRight']) {
      expect(heldBy(controls, { key: 'Shift', code, shiftKey: true }), code).toEqual([{ ...NONE, run: true }, NONE])
    }
  })

  it('runs each bee on the Shift on its own side in a two-bee game', () => {
    const controls = new BubbleControls()
    controls.setPlayerCount(2)
    expect(heldBy(controls, { key: 'Shift', code: 'ShiftRight', shiftKey: true })).toEqual([{ ...NONE, run: true }, NONE])
    expect(heldBy(controls, { key: 'Shift', code: 'ShiftLeft', shiftKey: true })).toEqual([NONE, { ...NONE, run: true }])
  })

  it('keeps a held Shift with the other keys, and reads run only while it is held', () => {
    const controls = new BubbleControls()
    down(controls, { key: 'Shift', code: 'ShiftLeft', shiftKey: true })
    down(controls, { key: 'D', code: 'KeyD', shiftKey: true })
    expect(controls.read(0)).toEqual({ ...NONE, right: true, run: true })
    expect(controls.read(0)).toEqual({ ...NONE, right: true, run: true })
    up(controls, { key: 'Shift', code: 'ShiftLeft' })
    const walking = controls.read(0)
    expect(walking).toEqual(only({ right: true }))
    expect('run' in walking).toBe(false)
    up(controls, { key: 'd', code: 'KeyD' })
    expect(controls.read(0)).toEqual(NONE)
    // A quick tap of Shift still reaches one step, as every press does.
    down(controls, { key: 'Shift', code: 'ShiftRight' })
    up(controls, { key: 'Shift', code: 'ShiftRight' })
    expect(controls.read(0)).toEqual({ ...NONE, run: true })
    expect(controls.read(0)).toEqual(NONE)
  })

  it('says Shift is its own key, so the page does nothing with it', () => {
    const controls = new BubbleControls()
    expect(down(controls, { key: 'Shift', code: 'ShiftLeft' })).toBe(true)
    expect(up(controls, { key: 'Shift', code: 'ShiftLeft' })).toBe(true)
  })

  it('decides who a held key drives when it is read, so a game of two takes over held keys', () => {
    const controls = new BubbleControls()
    down(controls, { key: 'a', code: 'KeyA' })
    expect(controls.read(0).left).toBe(true)
    controls.setPlayerCount(2)
    expect(controls.read(0).left).toBe(false)
    expect(controls.read(1).left).toBe(true)
  })
})

describe('a press shorter than a frame', () => {
  it('still counts once: it is latched until a step reads it', () => {
    const controls = new BubbleControls()
    down(controls, { key: 'ArrowUp', code: 'ArrowUp' })
    up(controls, { key: 'ArrowUp', code: 'ArrowUp' })
    expect(controls.read(0)).toEqual(only({ jump: true }))
    expect(controls.read(0)).toEqual(NONE)
  })

  it('waits for its own bee: reading the other bee does not spend it', () => {
    const controls = new BubbleControls()
    controls.setPlayerCount(2)
    down(controls, { key: 's', code: 'KeyS' })
    up(controls, { key: 's', code: 'KeyS' })
    expect(controls.read(0)).toEqual(NONE)
    expect(controls.read(1)).toEqual(only({ blow: true }))
    expect(controls.read(1)).toEqual(NONE)
  })

  it('is not made again by the keyboard repeating a held key', () => {
    const controls = new BubbleControls()
    down(controls, { key: 'ArrowDown', code: 'ArrowDown' })
    expect(controls.read(0).blow).toBe(true)
    down(controls, { key: 'ArrowDown', code: 'ArrowDown', repeat: true })
    up(controls, { key: 'ArrowDown', code: 'ArrowDown' })
    expect(controls.read(0)).toEqual(NONE)
  })

  it('is forgotten on request (a game starting, play resuming)', () => {
    const controls = new BubbleControls()
    down(controls, { key: 'j', code: 'KeyJ' })
    up(controls, { key: 'j', code: 'KeyJ' })
    controls.clearLatches()
    expect(controls.read(0)).toEqual(NONE)
  })

  it('no longer answers the retired Z and X', () => {
    const controls = new BubbleControls()
    expect(heldBy(controls, { key: 'z', code: 'KeyZ' })).toEqual([NONE, NONE])
    expect(heldBy(controls, { key: 'x', code: 'KeyX' })).toEqual([NONE, NONE])
  })

  it('a held key keeps reading true on every step', () => {
    const controls = new BubbleControls()
    down(controls, { key: 'ArrowRight', code: 'ArrowRight' })
    for (let step = 0; step < 4; step++) expect(controls.read(0).right).toBe(true)
  })

  it('is counted, once each: a key repeating in, or one that is no bee\'s, is no press', () => {
    const controls = new BubbleControls()
    expect(controls.presses).toBe(0)
    down(controls, { key: 'ArrowLeft', code: 'ArrowLeft', repeat: true })
    down(controls, { key: 'q', code: 'KeyQ' })
    expect(controls.presses).toBe(0)
    down(controls, { key: 'ArrowUp', code: 'ArrowUp' })
    down(controls, { key: 'ArrowUp', code: 'ArrowUp', repeat: true })
    up(controls, { key: 'ArrowUp', code: 'ArrowUp' })
    controls.read(0)
    controls.clearLatches()
    expect(controls.presses).toBe(1)
    down(controls, { key: 'ArrowUp', code: 'ArrowUp' })
    expect(controls.presses).toBe(2)
  })
})

describe('an input latched whole (a tap in a maze)', () => {
  it('holds every control it carries for exactly one read of its own bee', () => {
    const controls = new BubbleControls()
    controls.setPlayerCount(2)
    controls.latchInput(1, only({ jump: true, right: true }))
    expect(controls.read(0)).toEqual(NONE)
    expect(controls.read(1)).toEqual(only({ jump: true, right: true }))
    expect(controls.read(1)).toEqual(NONE)
  })

  it('counts one press for a tap, and none for an empty input', () => {
    const controls = new BubbleControls()
    controls.latchInput(0, NONE)
    expect(controls.presses).toBe(0)
    expect(controls.read(0)).toEqual(NONE)
    controls.latchInput(0, only({ blow: true, left: true }))
    expect(controls.presses).toBe(1)
  })

  it('is forgotten with the other latches', () => {
    const controls = new BubbleControls()
    controls.latchInput(0, only({ left: true }))
    controls.clearLatches()
    expect(controls.read(0)).toEqual(NONE)
  })
})

describe('a press that worked the menu', () => {
  it('drives no bee until it comes up, repeats included', () => {
    const controls = new BubbleControls()
    const space = { key: ' ', code: 'Space' }
    controls.swallow(key('keydown', space))
    expect(down(controls, { ...space, repeat: true })).toBe(true)
    expect(controls.read(0)).toEqual(NONE)
    expect(up(controls, space)).toBe(true)
    down(controls, space)
    expect(controls.read(0).jump).toBe(true)
  })
})

describe('menu keys', () => {
  it('opens the options on Tab, with Shift too', () => {
    expect(menuKeyOf(key('keydown', { key: 'Tab', code: 'Tab' }))).toBe('options')
    expect(menuKeyOf(key('keydown', { key: 'Tab', code: 'Tab', shiftKey: true }))).toBe('options')
    expect(menuKeyOf(key('keydown', { key: 'Tab' }))).toBe('options')
    expect(menuKeyOf(key('keydown', { key: 'Shift', code: 'ShiftLeft' }))).toBeNull()
  })

  it('knows Enter, Space, 2, P and M', () => {
    expect(menuKeyOf(key('keydown', { key: 'Enter', code: 'Enter' }))).toBe('enter')
    expect(menuKeyOf(key('keydown', { key: 'Enter', code: 'NumpadEnter' }))).toBe('enter')
    expect(menuKeyOf(key('keydown', { key: ' ', code: 'Space' }))).toBe('space')
    expect(menuKeyOf(key('keydown', { key: '2', code: 'Digit2' }))).toBe('two')
    expect(menuKeyOf(key('keydown', { key: '2', code: 'Numpad2' }))).toBe('two')
    expect(menuKeyOf(key('keydown', { key: 'é', code: 'Digit2' }))).toBe('two')
    expect(menuKeyOf(key('keydown', { key: 'p', code: 'KeyP' }))).toBe('pause')
    expect(menuKeyOf(key('keydown', { key: 'P', code: 'KeyP' }))).toBe('pause')
    expect(menuKeyOf(key('keydown', { key: 'm', code: 'KeyM' }))).toBe('mute')
    expect(menuKeyOf(key('keydown', { key: 'Unidentified', code: 'KeyM' }))).toBe('mute')
  })

  it('leaves the bees their keys', () => {
    for (const init of [{ key: 'ArrowUp' }, { key: 'a', code: 'KeyA' }, { key: 'j', code: 'KeyJ' }, { key: 'ArrowDown', code: 'Numpad2' }]) {
      expect(menuKeyOf(key('keydown', init)), init.key).toBeNull()
    }
  })
})

describe('gamepads', () => {
  let pads: (Gamepad | null)[] = []

  function pad(index: number, pressed: readonly number[] = [], axes: readonly number[] = [0, 0]): Gamepad {
    const buttons = Array.from({ length: 17 }, (_, button) => ({
      pressed: pressed.includes(button), touched: pressed.includes(button), value: pressed.includes(button) ? 1 : 0,
    }))
    return { index, id: `pad ${index}`, connected: true, mapping: 'standard', timestamp: 0, axes, buttons } as unknown as Gamepad
  }

  beforeEach(() => {
    pads = []
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, writable: true, value: () => pads })
  })
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'getGamepads')
  })

  it('moves with the d-pad or the left stick, jumps on the bottom button, blows on the right or left one', () => {
    const controls = new BubbleControls()
    const cases: [Gamepad, Partial<PlayerInput>][] = [
      [pad(0, [14]), { left: true }],
      [pad(0, [15]), { right: true }],
      [pad(0, [], [-0.9, 0]), { left: true }],
      [pad(0, [], [0.8, 0]), { right: true }],
      [pad(0, [], [0.3, 0]), {}],
      [pad(0, [0]), { jump: true }],
      [pad(0, [1]), { blow: true }],
      [pad(0, [2]), { blow: true }],
    ]
    for (const [gamepad, expected] of cases) {
      pads = [gamepad]
      controls.pollGamepads()
      expect(controls.read(0)).toEqual(only(expected))
      pads = []
      controls.pollGamepads()
      controls.read(0)
    }
  })

  it('runs on the shoulder buttons and the triggers, with the other controls', () => {
    const controls = new BubbleControls()
    for (const button of [4, 5, 6, 7]) {
      pads = [pad(0, [button, 15])]
      controls.pollGamepads()
      expect(controls.read(0), `button ${button}`).toEqual({ ...NONE, right: true, run: true })
      pads = []
      controls.pollGamepads()
      controls.read(0)
    }
    // The options and start buttons drive no bee.
    pads = [pad(0, [8, 9])]
    controls.pollGamepads()
    expect(controls.read(0)).toEqual(NONE)
  })

  it('asks for the options once per press of a pad\'s options button, from either pad', () => {
    const controls = new BubbleControls()
    expect(controls.takeOptionsPress()).toBe(false)
    pads = [pad(0, [8]), pad(1)]
    expect(controls.pollGamepads()).toEqual([])
    expect(controls.takeOptionsPress()).toBe(true)
    expect(controls.takeOptionsPress()).toBe(false)
    // Held down, it asks no more.
    controls.pollGamepads()
    expect(controls.takeOptionsPress()).toBe(false)
    pads = [pad(0), pad(1, [8])]
    controls.pollGamepads()
    expect(controls.takeOptionsPress()).toBe(true)
    // It moves no bee and counts as no press.
    expect(controls.read(0)).toEqual(NONE)
    expect(controls.read(1)).toEqual(NONE)
    expect(controls.presses).toBe(0)
  })

  it('gives the first pad to the yellow bee and the second to the blue one, skipping empty places', () => {
    const controls = new BubbleControls()
    controls.setPlayerCount(2)
    pads = [null, pad(1, [15]), null, pad(3, [0])]
    controls.pollGamepads()
    expect(controls.read(0)).toEqual(only({ right: true }))
    expect(controls.read(1)).toEqual(only({ jump: true }))
  })

  it('latches a button seen down by one poll and up by the next, before any step', () => {
    const controls = new BubbleControls()
    pads = [pad(0, [1])]
    controls.pollGamepads()
    pads = [pad(0, [])]
    controls.pollGamepads()
    expect(controls.read(0)).toEqual(only({ blow: true }))
    expect(controls.read(0)).toEqual(NONE)
  })

  it('reports a start button once per press, for the pad that pressed it', () => {
    const controls = new BubbleControls()
    pads = [pad(0, [9]), pad(1)]
    expect(controls.pollGamepads()).toEqual([0])
    expect(controls.pollGamepads()).toEqual([])
    pads = [pad(0), pad(1, [9])]
    expect(controls.pollGamepads()).toEqual([1])
    pads = [pad(0, [9]), pad(1)]
    expect(controls.pollGamepads()).toEqual([0])
  })

  it('counts a button as one press for as long as it stays down', () => {
    const controls = new BubbleControls()
    pads = [pad(0, [0])]
    controls.pollGamepads()
    controls.pollGamepads()
    expect(controls.presses).toBe(1)
    pads = [pad(0, [0, 15])]
    controls.pollGamepads()
    expect(controls.presses).toBe(2)
  })

  it('steps the difficulty once per d-pad press while the steps are on', () => {
    const controls = new BubbleControls()
    controls.setDifficultySteps(true)
    pads = [pad(0, [14])]
    controls.pollGamepads()
    expect(controls.takeDifficultyStep()).toBe(-1)
    controls.pollGamepads()
    expect(controls.takeDifficultyStep()).toBe(0)
    pads = [pad(0, [])]
    controls.pollGamepads()
    pads = [pad(0, [15])]
    controls.pollGamepads()
    expect(controls.takeDifficultyStep()).toBe(1)
    expect(controls.takeDifficultyStep()).toBe(0)
  })

  it('does without gamepads where the browser has none or refuses', () => {
    const controls = new BubbleControls()
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, writable: true, value: () => { throw new Error('not allowed') } })
    expect(controls.pollGamepads()).toEqual([])
    Reflect.deleteProperty(navigator, 'getGamepads')
    expect(controls.pollGamepads()).toEqual([])
    expect(controls.read(0)).toEqual(NONE)
  })
})

describe('touch buttons', () => {
  let page: BubblePage
  let controls: BubbleControls
  let unbind: () => void

  const button = (control: string): HTMLButtonElement =>
    page.touchPad.querySelector<HTMLButtonElement>(`[data-control="${control}"]`)!
  const pointer = (type: string, target: Element, pointerId: number, at: { x?: number; y?: number } = {}): PointerEvent => {
    const event = new PointerEvent(type, { bubbles: true, cancelable: true, pointerId, clientX: at.x ?? 0, clientY: at.y ?? 0 })
    target.dispatchEvent(event)
    return event
  }

  beforeEach(() => {
    page = buildBubblePage()
    document.body.appendChild(page.root)
    controls = new BubbleControls()
    unbind = controls.bindTouchPad(page.touchPad)
  })
  afterEach(() => {
    unbind()
    page.remove()
    Reflect.deleteProperty(document, 'elementFromPoint')
  })

  it('has a button for each of the yellow bee\'s controls, and none to run', () => {
    const controlsShown = Array.from(page.touchPad.querySelectorAll('[data-control]')).map(node => node.getAttribute('data-control'))
    expect(controlsShown).toEqual(expect.arrayContaining(['blow', 'jump', 'left', 'right']))
    expect(controlsShown).not.toContain('run')
  })

  it('holds a control while a finger is down, and lights the button', () => {
    const event = pointer('pointerdown', button('left'), 1)
    expect(event.defaultPrevented).toBe(true)
    expect(controls.read(0)).toEqual(only({ left: true }))
    expect(controls.read(0)).toEqual(only({ left: true }))
    expect(controls.read(1)).toEqual(NONE)
    expect(button('left').classList.contains('bb-down')).toBe(true)
    pointer('pointerup', button('left'), 1)
    expect(controls.read(0)).toEqual(NONE)
    expect(button('left').classList.contains('bb-down')).toBe(false)
  })

  it('counts a tap shorter than a frame', () => {
    pointer('pointerdown', button('blow'), 2)
    pointer('pointerup', button('blow'), 2)
    expect(controls.read(0)).toEqual(only({ blow: true }))
    expect(controls.read(0)).toEqual(NONE)
  })

  it('takes two fingers at once: walk and jump', () => {
    pointer('pointerdown', button('right'), 1)
    pointer('pointerdown', button('jump'), 2)
    expect(controls.read(0)).toEqual(only({ right: true, jump: true }))
    pointer('pointercancel', button('jump'), 2)
    expect(controls.read(0)).toEqual(only({ right: true }))
  })

  it('follows a finger that slides from one button to the next', () => {
    pointer('pointerdown', button('left'), 7)
    controls.read(0)
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => button('right') })
    pointer('pointermove', button('left'), 7, { x: 80, y: 10 })
    expect(controls.read(0)).toEqual(only({ right: true }))
    expect(button('right').classList.contains('bb-down')).toBe(true)
    expect(button('left').classList.contains('bb-down')).toBe(false)
  })

  it('counts a finger pressing a button, and one sliding onto the next', () => {
    pointer('pointerdown', button('left'), 4)
    expect(controls.presses).toBe(1)
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => button('right') })
    pointer('pointermove', button('left'), 4, { x: 80, y: 10 })
    pointer('pointermove', button('left'), 4, { x: 82, y: 10 })
    expect(controls.presses).toBe(2)
  })

  it('lets go of everything on unbinding, and listens no more', () => {
    pointer('pointerdown', button('left'), 1)
    unbind()
    controls.read(0)
    expect(controls.read(0)).toEqual(NONE)
    pointer('pointerdown', button('jump'), 3)
    expect(controls.read(0)).toEqual(NONE)
  })
})

describe('letting go of everything', () => {
  it('releases held keys, so nothing sticks when the window loses focus', () => {
    const controls = new BubbleControls()
    down(controls, { key: 'ArrowLeft', code: 'ArrowLeft' })
    down(controls, { key: 'j', code: 'KeyJ' })
    controls.releaseAll()
    expect(controls.read(0)).toEqual(NONE)
  })
})

describe('the difficulty steps', () => {
  it('steps left on the left arrow or A and right on the right arrow or D, each press once', () => {
    const controls = new BubbleControls()
    controls.setDifficultySteps(true)
    const cases: [KeyboardEventInit, -1 | 1][] = [
      [{ key: 'ArrowLeft', code: 'ArrowLeft' }, -1],
      [{ key: 'a', code: 'KeyA' }, -1],
      [{ key: 'ArrowRight', code: 'ArrowRight' }, 1],
      [{ key: 'd', code: 'KeyD' }, 1],
    ]
    for (const [init, step] of cases) {
      down(controls, init)
      down(controls, { ...init, repeat: true })
      expect(controls.takeDifficultyStep(), init.code).toBe(step)
      expect(controls.takeDifficultyStep(), init.code).toBe(0)
      up(controls, init)
    }
  })

  it('notes no step while they are off, and turning them off drops one waiting', () => {
    const controls = new BubbleControls()
    down(controls, { key: 'ArrowLeft', code: 'ArrowLeft' })
    up(controls, { key: 'ArrowLeft', code: 'ArrowLeft' })
    controls.setDifficultySteps(true)
    expect(controls.takeDifficultyStep()).toBe(0)
    down(controls, { key: 'ArrowRight', code: 'ArrowRight' })
    up(controls, { key: 'ArrowRight', code: 'ArrowRight' })
    controls.setDifficultySteps(false)
    controls.setDifficultySteps(true)
    expect(controls.takeDifficultyStep()).toBe(0)
  })
})

describe('the range key', () => {
  const RANGE = only({ range: true })

  /** Press a key and let it go before any step reads: what each bee reads, twice. */
  function tapped(controls: BubbleControls, init: KeyboardEventInit): [PlayerInput, PlayerInput, PlayerInput, PlayerInput] {
    down(controls, init)
    up(controls, init)
    return [{ ...controls.read(0) }, { ...controls.read(1) }, { ...controls.read(0) }, { ...controls.read(1) }]
  }

  it('gives the yellow bee its range on L, E and / in a one-bee game, once a press, and only while held', () => {
    const controls = new BubbleControls()
    for (const init of [{ key: 'l', code: 'KeyL' }, { key: 'e', code: 'KeyE' }, { key: '/', code: 'Slash' }, { key: '/' }]) {
      expect(tapped(controls, init), init.key).toEqual([RANGE, NONE, NONE, NONE])
      expect(heldBy(controls, init), init.key).toEqual([RANGE, NONE])
      // A held key repeating in is no second press.
      down(controls, init)
      down(controls, { ...init, repeat: true })
      expect(controls.read(0).range).toBe(true)
      up(controls, init)
      expect('range' in controls.read(0)).toBe(false)
    }
  })

  it('gives / to the yellow bee and E to the blue one in a two-bee game, and L to nobody', () => {
    const controls = new BubbleControls()
    controls.setPlayerCount(2)
    expect(tapped(controls, { key: '/', code: 'Slash' })).toEqual([RANGE, NONE, NONE, NONE])
    expect(tapped(controls, { key: 'e', code: 'KeyE' })).toEqual([NONE, RANGE, NONE, NONE])
    expect(tapped(controls, { key: 'l', code: 'KeyL' })).toEqual([NONE, NONE, NONE, NONE])
  })

  it('keeps the page from doing anything with each range key, in either game', () => {
    for (const count of [1, 2]) {
      const controls = new BubbleControls()
      controls.setPlayerCount(count)
      for (const init of [{ key: 'l', code: 'KeyL' }, { key: 'e', code: 'KeyE' }, { key: '/', code: 'Slash' }]) {
        expect(down(controls, init), `${count} ${init.code}`).toBe(true)
        expect(up(controls, init), `${count} ${init.code}`).toBe(true)
      }
    }
  })

  it('reads range with the other controls, and run beside it', () => {
    const controls = new BubbleControls()
    down(controls, { key: 'Shift', code: 'ShiftLeft' })
    down(controls, { key: 'd', code: 'KeyD' })
    down(controls, { key: 'l', code: 'KeyL' })
    expect(controls.read(0)).toEqual({ ...NONE, right: true, run: true, range: true })
    up(controls, { key: 'Shift', code: 'ShiftLeft' })
    expect(controls.read(0)).toEqual({ ...NONE, right: true, range: true })
  })

  it('latches range carried by a whole input, for one read', () => {
    const controls = new BubbleControls()
    controls.latchInput(0, RANGE)
    expect(controls.presses).toBe(1)
    expect(controls.read(0)).toEqual(RANGE)
    expect(controls.read(0)).toEqual(NONE)
  })

  describe('on a gamepad', () => {
    let pads: (Gamepad | null)[] = []
    const pad = (index: number, pressed: readonly number[] = []): Gamepad => ({
      index, id: `pad ${index}`, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0],
      buttons: Array.from({ length: 17 }, (_, button) => ({ pressed: pressed.includes(button), touched: false, value: pressed.includes(button) ? 1 : 0 })),
    }) as unknown as Gamepad

    beforeEach(() => {
      pads = []
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, writable: true, value: () => pads })
    })
    afterEach(() => {
      Reflect.deleteProperty(navigator, 'getGamepads')
    })

    it('gives range on button 3 to that pad\'s bee, once a press', () => {
      const controls = new BubbleControls()
      controls.setPlayerCount(2)
      pads = [pad(0, [3]), pad(1)]
      controls.pollGamepads()
      expect(controls.presses).toBe(1)
      expect(controls.read(0)).toEqual(RANGE)
      expect(controls.read(1)).toEqual(NONE)
      controls.pollGamepads()
      expect(controls.presses).toBe(1)
      pads = [pad(0), pad(1, [3])]
      controls.pollGamepads()
      expect(controls.read(0)).toEqual(NONE)
      expect(controls.read(1)).toEqual(RANGE)
    })
  })

  it('gives range to the yellow bee from a touch button marked range', () => {
    const controls = new BubbleControls()
    const pad = document.createElement('div')
    const button = document.createElement('button')
    button.setAttribute('data-control', 'range')
    pad.appendChild(button)
    document.body.appendChild(pad)
    const unbind = controls.bindTouchPad(pad)
    try {
      const press = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 4 })
      button.dispatchEvent(press)
      expect(press.defaultPrevented).toBe(true)
      expect(controls.read(0)).toEqual(RANGE)
      expect(controls.read(1)).toEqual(NONE)
      button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 4 }))
      expect(controls.read(0)).toEqual(NONE)
    } finally {
      unbind()
      pad.remove()
    }
  })
})
