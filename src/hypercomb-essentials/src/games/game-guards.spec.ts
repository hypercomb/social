// @vitest-environment jsdom
// The shared game guards: the keymap held while a game is up, and every key,
// paste, drop and wheel kept from the hive behind it, in one order.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { installGameGuards, type GameGuardHooks } from './game-guards.js'

let uninstall: (() => void) | null = null
let root: HTMLElement
let bubbled: Event[]
const onBubble = (event: Event): void => { bubbled.push(event) }

function install(overrides: Partial<GameGuardHooks> = {}): GameGuardHooks & { keys: [string, boolean][]; blurs: number } {
  const keys: [string, boolean][] = []
  const hooks = {
    reason: 'test-game',
    root,
    panelHolds: () => false,
    yieldTo: () => false,
    onKey: (event: KeyboardEvent, down: boolean) => { keys.push([event.key, down]); return true },
    onBlur: () => { hooks.blurs++ },
    keys,
    blurs: 0,
    ...overrides,
  }
  uninstall = installGameGuards(hooks)
  return hooks
}

function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = window): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}

/** A drag event jsdom can carry: it has no DragEvent, so the transfer is attached by hand. */
function drag(type: string, target: EventTarget): { event: Event; transfer: { dropEffect: string } } {
  const event = new Event(type, { bubbles: true, cancelable: true })
  const transfer = { dropEffect: 'copy' }
  Object.defineProperty(event, 'dataTransfer', { value: transfer })
  target.dispatchEvent(event)
  return { event, transfer }
}

beforeEach(() => {
  root = document.createElement('div')
  document.body.append(root)
  bubbled = []
  for (const type of ['keydown', 'keyup', 'paste', 'dragover', 'drop', 'dragenter', 'dragleave']) window.addEventListener(type, onBubble)
})

afterEach(() => {
  uninstall?.()
  uninstall = null
  for (const type of ['keydown', 'keyup', 'paste', 'dragover', 'drop', 'dragenter', 'dragleave']) window.removeEventListener(type, onBubble)
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('the game guards', () => {
  it('hold the keymap for their reason while installed, and let it go once on uninstall', () => {
    const emitted: [string, unknown][] = []
    vi.spyOn(EffectBus, 'emitTransient').mockImplementation((effect: string, payload: unknown) => { emitted.push([effect, payload]) })
    install()
    expect(emitted).toEqual([['keymap:hold', { reason: 'test-game' }]])
    uninstall!()
    uninstall!()
    expect(emitted).toEqual([['keymap:hold', { reason: 'test-game' }], ['keymap:release', { reason: 'test-game' }]])
  })

  it('blur the focused field when they go up, and mark the root as consuming the wheel', () => {
    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    expect(document.activeElement).toBe(field)
    install()
    expect(document.activeElement).not.toBe(field)
    expect(root.hasAttribute('data-consumes-wheel')).toBe(true)
    uninstall!()
    uninstall = null
    expect(root.hasAttribute('data-consumes-wheel')).toBe(false)
  })

  it('stop a game key from every hive listener and prevent what the browser would do with it', () => {
    const hooks = install()
    const event = press('z')
    expect(hooks.keys).toEqual([['z', true]])
    expect(bubbled).toHaveLength(0)
    expect(event.defaultPrevented).toBe(true)
  })

  it('keep a key the game does not use from the hive, but leave its browser default', () => {
    install({ onKey: () => false })
    const event = press('q')
    expect(bubbled).toHaveLength(0)
    expect(event.defaultPrevented).toBe(false)
  })

  it('stop Ctrl+K before any hive listener hears it, without preventing the browser, and never hand it to the game', () => {
    const hooks = install()
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const event = press('k', init)
      expect(event.defaultPrevented).toBe(false)
    }
    expect(bubbled).toHaveLength(0)
    expect(hooks.keys).toEqual([])
  })

  it('let a key typed into a text field reach the field', () => {
    const hooks = install()
    const field = document.createElement('input')
    root.append(field)
    field.focus()
    const event = press('z', {}, field)
    expect(hooks.keys).toEqual([])
    expect(bubbled).toHaveLength(1)
    expect(event.defaultPrevented).toBe(false)
  })

  it('send Escape to the game even from a text field', () => {
    const hooks = install({ onKey: (event: KeyboardEvent, down: boolean) => { hooks.keys.push([event.key, down]) } })
    const field = document.createElement('input')
    root.append(field)
    field.focus()
    const event = press('Escape', {}, field)
    expect(hooks.keys).toEqual([['Escape', true]])
    expect(event.defaultPrevented).toBe(true)
    expect(bubbled).toHaveLength(0)
  })

  it('ask an open panel first: it hears every key, Escape included, and nothing beneath does', () => {
    const hooks = install({ panelHolds: () => true, onKey: (event: KeyboardEvent, down: boolean) => { hooks.keys.push([event.key, down]); return false } })
    press('Escape')
    press('ArrowRight')
    expect(hooks.keys).toEqual([['Escape', true], ['ArrowRight', true]])
    expect(bubbled).toHaveLength(0)
  })

  it('stop a Ctrl, Meta or Alt chord over an open panel, never prevent it, and never hand it to the panel', () => {
    const hooks = install({ panelHolds: () => true, onKey: (event: KeyboardEvent, down: boolean) => { if (down) hooks.keys.push([event.key, down]); return true } })
    const print = press('p', { ctrlKey: true })
    const reload = press('r', { metaKey: true })
    const alt = press('x', { altKey: true })
    expect(hooks.keys).toEqual([])
    expect([print.defaultPrevented, reload.defaultPrevented, alt.defaultPrevented]).toEqual([false, false, false])
    expect(bubbled).toHaveLength(0)
  })

  it('keep a Space or Enter let go over an open panel from pressing its focused button a second time', () => {
    install({ panelHolds: () => true })
    const space = new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true })
    window.dispatchEvent(space)
    const enter = new KeyboardEvent('keyup', { key: 'Enter', bubbles: true, cancelable: true })
    window.dispatchEvent(enter)
    const arrow = new KeyboardEvent('keyup', { key: 'ArrowLeft', bubbles: true, cancelable: true })
    window.dispatchEvent(arrow)
    expect([space.defaultPrevented, enter.defaultPrevented, arrow.defaultPrevented]).toEqual([true, true, false])
    expect(bubbled).toHaveLength(0)
  })

  it('let a key go to the game first, even in a text field, so no key sticks', () => {
    const hooks = install()
    const field = document.createElement('input')
    root.append(field)
    field.focus()
    field.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
    expect(hooks.keys).toEqual([['ArrowLeft', false]])
    expect(bubbled).toHaveLength(1)
    field.blur()
    const up = new KeyboardEvent('keyup', { key: 'ArrowLeft', bubbles: true, cancelable: true })
    window.dispatchEvent(up)
    expect(bubbled).toHaveLength(1)
    expect(up.defaultPrevented).toBe(true)
  })

  it('stop a paste, and let it into a text field', () => {
    install()
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    window.dispatchEvent(paste)
    expect(paste.defaultPrevented).toBe(true)
    expect(bubbled).toHaveLength(0)
    const field = document.createElement('textarea')
    root.append(field)
    field.focus()
    const typed = new Event('paste', { bubbles: true, cancelable: true })
    field.dispatchEvent(typed)
    expect(typed.defaultPrevented).toBe(false)
    expect(bubbled).toHaveLength(1)
  })

  it('refuse a drag over the game with no drop effect, and let a drop into a text field', () => {
    install()
    const over = drag('dragover', root)
    expect(over.event.defaultPrevented).toBe(true)
    expect(over.transfer.dropEffect).toBe('none')
    const dropped = drag('drop', root)
    expect(dropped.event.defaultPrevented).toBe(true)
    const left = drag('dragleave', root)
    expect(left.event.defaultPrevented).toBe(false)
    expect(bubbled).toHaveLength(0)
    const field = document.createElement('input')
    root.append(field)
    const into = drag('drop', field)
    expect(into.event.defaultPrevented).toBe(false)
    expect(into.transfer.dropEffect).toBe('copy')
    expect(bubbled).toHaveLength(1)
  })

  it('keep the wheel on the root from the page, and let it scroll an open panel', () => {
    let panel = false
    install({ panelHolds: () => panel })
    const outer = vi.fn()
    document.addEventListener('wheel', outer)
    const turn = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 })
    root.dispatchEvent(turn)
    expect(turn.defaultPrevented).toBe(true)
    panel = true
    const scroll = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 })
    root.dispatchEvent(scroll)
    expect(scroll.defaultPrevented).toBe(false)
    expect(outer).not.toHaveBeenCalled()
    document.removeEventListener('wheel', outer)
  })

  it('touch nothing while another surface has the keys', () => {
    let yielding = true
    const hooks = install({ yieldTo: () => yielding })
    const key = press('z')
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    window.dispatchEvent(paste)
    const over = drag('dragover', root)
    expect(hooks.keys).toEqual([])
    expect(key.defaultPrevented).toBe(false)
    expect(paste.defaultPrevented).toBe(false)
    expect(over.transfer.dropEffect).toBe('copy')
    expect(bubbled).toHaveLength(3)
    yielding = false
    press('z')
    expect(hooks.keys).toEqual([['z', true]])
  })

  it('let go of every held key when the window loses focus, and take every listener away on uninstall', () => {
    const hooks = install()
    window.dispatchEvent(new Event('blur'))
    expect(hooks.blurs).toBe(1)
    uninstall!()
    uninstall = null
    window.dispatchEvent(new Event('blur'))
    press('z')
    expect(hooks.blurs).toBe(1)
    expect(hooks.keys).toEqual([])
    expect(bubbled).toHaveLength(1)
  })
})
