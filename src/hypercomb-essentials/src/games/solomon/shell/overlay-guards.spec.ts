// @vitest-environment jsdom
// Both overlays keep the hive out while they are up: the keymap held, keys,
// paste, drops and the wheel kept from it, chords left to the browser, a
// typed field left its keys. The designer opened over the adventure has the
// keys to itself, Escape and the right button come back out one step at a
// time, and the designer asks its questions in the overlay.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import type { RoomDef } from '../rooms/labyrinth-rooms.js'
import type { LoadedTileRoom } from '../hive/tile-surface.js'
import { Engine } from '../engine/engine.js'
import { SolomonLabyrinthOverlay } from './overlay.js'
import { SolomonOverlay } from './designer-overlay.js'
import { ChamberRuntime } from './place-runtimes.js'

const native = vi.hoisted(() => ({ create: vi.fn() }))
vi.mock('../hive/tile-surface.js', async importOriginal => {
  const real = await importOriginal<typeof import('../hive/tile-surface.js')>()
  return { ...real, createSolomonTileSurface: native.create }
})
vi.mock('../../audio.js', () => ({
  GameAudio: class {
    muted = true
    unlock(): void {}
    tone(): void {}
    noise(): void {}
    duck(): void {}
    toggleMuted(): boolean { return this.muted = !this.muted }
    startAmbience(): void {}
    stopAmbience(): void {}
    level(): void {}
    output(): null { return null }
    dispose(): void {}
  },
}))

type BackEntry = { owner: string; back: () => void; within?: () => Element | null }

let time = 0, nextFrame = 0
const pendingFrames = new Map<number, FrameRequestCallback>()
const unmounts: (() => void)[] = []
let hive: KeyboardEvent[]
let entries: BackEntry[]
const hear = (event: Event): void => { hive.push(event as KeyboardEvent) }

function frame(): void {
  time += 50
  const callbacks = [...pendingFrames.values()]
  pendingFrames.clear()
  for (const callback of callbacks) callback(time)
}
async function settle(): Promise<void> { for (let i = 0; i < 12; i++) await Promise.resolve() }
function key(type: 'keydown' | 'keyup', value: string, init: KeyboardEventInit = {}, target: EventTarget = window): KeyboardEvent {
  const event = new KeyboardEvent(type, { key: value, bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}
function tap(value: string): void { key('keydown', value); key('keyup', value) }
function button(label: string, scope: ParentNode = document): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(candidate => candidate.textContent?.trim() === label)
  expect(found, `button ${label}`).toBeTruthy()
  return found!
}
function drag(type: string, target: EventTarget): { event: Event; transfer: { dropEffect: string } } {
  const event = new Event(type, { bubbles: true, cancelable: true })
  const transfer = { dropEffect: 'copy' }
  Object.defineProperty(event, 'dataTransfer', { value: transfer })
  target.dispatchEvent(event)
  return { event, transfer }
}
function adventure(): SolomonLabyrinthOverlay {
  const overlay: SolomonLabyrinthOverlay = new SolomonLabyrinthOverlay(() => overlay.unmount())
  overlay.mount()
  unmounts.push(() => { if (overlay.isMounted()) overlay.unmount() })
  frame()
  return overlay
}
function designer(): SolomonOverlay {
  const overlay = new SolomonOverlay(() => overlay.unmount())
  overlay.mount()
  unmounts.push(() => overlay.unmount())
  overlay.showDesigner()
  frame()
  return overlay
}
const menu = (): HTMLElement => document.querySelector<HTMLElement>('.sol-menu')!
const options = (): HTMLElement | null => document.querySelector('.hc-options')
const designerRoot = (): HTMLElement | null => document.querySelector('.sol-overlay')
const ask = (): HTMLElement | null => document.querySelector('.sol-ask')
/** A level as its JSON is pasted: open floor, no walls. */
const pasted = (name: string): string => JSON.stringify({
  name, cols: 20, rows: 13, tiles: Array(260).fill(0), player: { col: 1, row: 11 }, door: { col: 18, row: 11 }, enemies: [], items: [], mirrors: [],
})
/** The canvas is sticky across openings: start from a blank one. */
function freshCanvas(): void {
  button('New').click()
  const question = ask()
  if (question) button('Replace it', question).click()
  expect(ask()).toBeNull()
}
function importLevel(name: string): void {
  button('Import').click()
  ask()!.querySelector('textarea')!.value = pasted(name)
  button('Import', ask()!).click()
}

beforeEach(() => {
  localStorage.clear()
  time = nextFrame = 0
  pendingFrames.clear()
  hive = []
  entries = []
  native.create.mockReset().mockImplementation(() => ({ ensureRoom: async (room: RoomDef): Promise<LoadedTileRoom> => ({ room, level: room.level, roomSegments: [], tiles: [] }) }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { pendingFrames.set(++nextFrame, callback); return nextFrame })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pendingFrames.delete(id))
  vi.stubGlobal('ioc', {
    get: (name: string) => name === '@diamondcoreprocessor.com/BackGesture'
      ? { register: (entry: BackEntry) => { entries.push(entry); return () => { entries = entries.filter(other => other !== entry) } } }
      : undefined,
  })
  // The hive listens on window in the bubble phase: every event, from an
  // element or from window itself, reaches it unless a guard stops it.
  for (const type of ['keydown', 'keyup', 'paste', 'dragover', 'drop']) window.addEventListener(type, hear)
})

afterEach(() => {
  for (const unmount of unmounts.splice(0).reverse()) unmount()
  for (const type of ['keydown', 'keyup', 'paste', 'dragover', 'drop']) window.removeEventListener(type, hear)
  pendingFrames.clear()
  document.body.replaceChildren()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Starts the designer's play test, where its game keys are. */
function playTest(): void {
  button('▶ Test').click()
  frame()
}

describe.each([
  { name: 'the adventure', reason: 'solomon', open: () => { adventure() }, play: () => {}, root: () => document.querySelector<HTMLElement>('.sol-adventure')! },
  { name: 'the designer', reason: 'solomon-designer', open: () => { designer() }, play: playTest, root: () => designerRoot()! },
])('$name keeps the hive out', ({ reason, open, play, root }) => {
  it('holds the keymap while up, and lets it go on closing', () => {
    const emitted: [string, unknown][] = []
    vi.spyOn(EffectBus, 'emitTransient').mockImplementation((effect: string, payload: unknown) => { emitted.push([effect, payload]) })
    open()
    expect(emitted).toContainEqual(['keymap:hold', { reason }])
    for (const unmount of unmounts.splice(0).reverse()) unmount()
    expect(emitted).toContainEqual(['keymap:release', { reason }])
  })

  it('keeps a game key from every hive listener', () => {
    open()
    play()
    const event = key('keydown', 'ArrowLeft', {}, root())
    key('keyup', 'ArrowLeft', {}, root())
    const fromWindow = key('keydown', 'ArrowRight')
    key('keyup', 'ArrowRight')
    expect([event.defaultPrevented, fromWindow.defaultPrevented]).toEqual([true, true])
    expect(hive).toHaveLength(0)
  })

  it('stops F5, F11 and the page keys before the hive hears them, but leaves them to the browser', () => {
    open()
    play()
    for (const value of ['F5', 'F11', 'PageDown', 'PageUp', 'Home', 'q']) {
      const event = key('keydown', value, {}, root())
      key('keyup', value, {}, root())
      expect(event.defaultPrevented, value).toBe(false)
    }
    expect(hive).toHaveLength(0)
  })

  it('stops Ctrl+K and the other chords before the hive hears them, but leaves them to the browser', () => {
    open()
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const event = key('keydown', 'k', init, root())
      key('keyup', 'k', init, root())
      expect(event.defaultPrevented).toBe(false)
    }
    expect(hive).toHaveLength(0)
  })

  it('lets a field being typed into keep its keys and its paste', () => {
    open()
    const field = document.createElement('input')
    root().append(field)
    field.focus()
    const typed = key('keydown', 'z', {}, field)
    expect(typed.defaultPrevented).toBe(false)
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    field.dispatchEvent(paste)
    expect(paste.defaultPrevented).toBe(false)
    expect(hive.map(event => event.type)).toEqual(['keydown', 'paste'])
  })

  it('stops a paste, refuses a drop with no drop effect, and keeps the wheel', () => {
    open()
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    root().dispatchEvent(paste)
    expect(paste.defaultPrevented).toBe(true)
    const over = drag('dragover', root())
    const dropped = drag('drop', root())
    expect([over.event.defaultPrevented, over.transfer.dropEffect, dropped.event.defaultPrevented]).toEqual([true, 'none', true])
    expect(hive).toHaveLength(0)
    expect(root().hasAttribute('data-consumes-wheel')).toBe(true)
    const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 30 })
    root().dispatchEvent(wheel)
    expect(wheel.defaultPrevented).toBe(true)
  })
})

describe('the designer leaves the browser every key it does not use', () => {
  const unused = ['F5', 'F11', 'PageDown', 'PageUp', 'Home', 'End', 'q', 'F1']
  function pressed(value: string): KeyboardEvent {
    const event = key('keydown', value, {}, designerRoot()!)
    key('keyup', value, {}, designerRoot()!)
    return event
  }

  it('on the canvas, where no key is the designer’s', () => {
    designer()
    for (const value of [...unused, 'ArrowLeft', 'z']) expect(pressed(value).defaultPrevented, value).toBe(false)
    expect(hive).toHaveLength(0)
  })

  it('in a play test, where only the game keys are kept from the browser', () => {
    designer()
    playTest()
    for (const value of unused) expect(pressed(value).defaultPrevented, value).toBe(false)
    expect(pressed('ArrowLeft').defaultPrevented).toBe(true)
    expect(hive).toHaveLength(0)
  })

  it('on the walking map, where only the walk and enter keys are kept from the browser', () => {
    const overlay = new SolomonOverlay(() => overlay.unmount())
    overlay.mount()
    unmounts.push(() => overlay.unmount())
    frame()
    for (const value of [...unused, 'c', 'm']) expect(pressed(value).defaultPrevented, value).toBe(false)
    expect(pressed('ArrowRight').defaultPrevented).toBe(true)
    expect(hive).toHaveLength(0)
  })
})

describe('the designer over the adventure', () => {
  it('has the keys to itself: Z and X reach the play test though the adventure’s guards stand beneath', async () => {
    const overlay = adventure()
    overlay.showDesigner()
    await settle()
    frame()
    expect(designerRoot()).not.toBeNull()
    expect(document.querySelector<HTMLElement>('.sol-adventure')!.hidden).toBe(true)
    button('▶ Test').click()
    frame()
    const cast = vi.spyOn(Engine.prototype, 'cast')
    const fireball = vi.spyOn(Engine.prototype, 'fireball')
    for (const value of ['z', 'x']) {
      key('keydown', value, {}, designerRoot()!)
      key('keyup', value, {}, designerRoot()!)
    }
    expect(cast).toHaveBeenCalledTimes(1)
    expect(fireball).toHaveBeenCalledTimes(1)
    expect(hive).toHaveLength(0)
  })

  it('registers its own entry with the back gesture, scoped to its root, and backs out of a play test before closing', async () => {
    const overlay = adventure()
    overlay.showDesigner()
    await settle()
    frame()
    const entry = entries.find(candidate => candidate.owner === 'solomon-designer')
    expect(entry?.within?.()).toBe(designerRoot())
    button('▶ Test').click()
    frame()
    entry!.back()
    expect(designerRoot()).not.toBeNull()
    expect(document.querySelector('.sol-name')?.closest('.sol-hidden')).toBeNull()
    entry!.back()
    expect(designerRoot()).toBeNull()
    expect(entries.some(candidate => candidate.owner === 'solomon-designer')).toBe(false)
    expect(document.querySelector<HTMLElement>('.sol-adventure')!.hidden).toBe(false)
  })
})

describe('the adventure’s back order', () => {
  it('comes back out one step at a time: the look view, the options, the items table, the menu, then opens the menu', () => {
    adventure()
    tap('Tab')
    button('Look at the parts').click()
    expect(document.querySelector('hc-game-look')).not.toBeNull()
    tap('Escape')
    expect(document.querySelector('hc-game-look')).toBeNull()
    expect(options()).not.toBeNull()
    tap('Escape')
    expect(options()).toBeNull()
    expect(menu().hidden).toBe(true)
    tap('i')
    expect(document.querySelector<HTMLElement>('.sol-items')?.hidden).toBe(false)
    tap('Escape')
    expect(document.querySelector<HTMLElement>('.sol-items')?.hidden).not.toBe(false)
    expect(menu().hidden).toBe(true)
    tap('Escape')
    expect(menu().hidden).toBe(false)
    tap('Escape')
    expect(menu().hidden).toBe(true)
  })

  const hidden = (selector: string): boolean => document.querySelector<HTMLElement>(selector)?.hidden !== false
  const slots = (): HTMLElement | null => document.querySelector('.sol-save-panel')
  /** What a person on the island says stands beside them until it is put away: the place's own dialog. */
  const placeDialog = (): HTMLElement | null => document.querySelector('.sol-rpg-bubble.is-live')
  const crumbs = (): number => document.querySelectorAll('.sol-crumb, .sol-crumb-here').length
  function marker(name: string): HTMLButtonElement {
    const found = document.querySelector<HTMLButtonElement>(`.sol-rpg-place[aria-label^="${name},"]`)
    expect(found, `marker ${name}`).toBeTruthy()
    return found!
  }
  function walk(value: string, frames: number): void {
    key('keydown', value)
    for (let i = 0; i < frames; i++) frame()
    key('keyup', value)
  }

  it('closes the save slots before anything beneath, and goes back to the menu they were opened from', async () => {
    adventure()
    await settle()
    walk('ArrowRight', 24)
    marker('Wayfarer Cavern').click()
    frame()
    expect(crumbs()).toBe(2)
    tap('Escape')
    frame()
    expect(crumbs(), 'Escape in a chamber leaves it').toBe(1)
    marker('Wayfarer Cavern').click()
    frame()
    document.querySelector<HTMLButtonElement>('.sol-menu-open')!.click()
    const saves = [...document.querySelectorAll<HTMLButtonElement>('.sol-menu-tile')].find(tile => tile.dataset['name'] === 'Saves')
    expect(saves, 'the Saves tile').toBeTruthy()
    saves!.click()
    expect(slots()).not.toBeNull()
    expect(menu().hidden).toBe(true)
    tap('Escape')
    frame()
    expect(slots()).toBeNull()
    expect(menu().hidden).toBe(false)
    expect(crumbs(), 'the slots closed; the chamber was not left').toBe(2)
    tap('Escape')
    expect(menu().hidden).toBe(true)
    expect(crumbs()).toBe(2)
  })

  it('closes a gain card before the place’s own dialog, the dialog before the menu opens', async () => {
    adventure()
    await settle()
    marker('Mira').click()
    expect(placeDialog()).not.toBeNull()
    button('East, toward sunrise').click()
    expect(hidden('.sol-gain')).toBe(false)
    expect(placeDialog()).not.toBeNull()
    tap('Escape')
    expect(hidden('.sol-gain')).toBe(true)
    expect(placeDialog()).not.toBeNull()
    expect(menu().hidden).toBe(true)
    tap('Escape')
    expect(placeDialog()).toBeNull()
    expect(menu().hidden).toBe(true)
    tap('Escape')
    expect(menu().hidden).toBe(false)
  })

  it('asks the place to step back before leaving it, and leaves it before opening the menu', async () => {
    const stepBack = vi.fn(() => true)
    Object.defineProperty(ChamberRuntime.prototype, 'stepBack', { value: stepBack, configurable: true, writable: true })
    try {
      adventure()
      await settle()
      walk('ArrowRight', 24)
      marker('Wayfarer Cavern').click()
      frame()
      expect(crumbs()).toBe(2)
      tap('Escape')
      frame()
      expect(stepBack).toHaveBeenCalledTimes(1)
      expect(crumbs()).toBe(2)
      expect(menu().hidden).toBe(true)
      stepBack.mockReturnValue(false)
      tap('Escape')
      frame()
      expect(stepBack).toHaveBeenCalledTimes(2)
      expect(crumbs()).toBe(1)
      expect(menu().hidden).toBe(true)
      tap('Escape')
      expect(menu().hidden).toBe(false)
    } finally {
      delete (ChamberRuntime.prototype as { stepBack?: unknown }).stepBack
    }
  })

  it('answers the right button in the same order', () => {
    adventure()
    const entry = entries.find(candidate => candidate.owner === 'solomon-key')!
    tap('Tab')
    entry.back()
    expect(options()).toBeNull()
    expect(menu().hidden).toBe(true)
    entry.back()
    expect(menu().hidden).toBe(false)
  })
})

describe('the designer’s questions', () => {
  it('asks for a level’s JSON in the overlay, never in a browser box, and its field keeps its keys', () => {
    const prompt = vi.spyOn(window, 'prompt')
    designer()
    freshCanvas()
    button('Import').click()
    const dialog = ask()
    expect(dialog?.getAttribute('role')).toBe('dialog')
    const field = dialog!.querySelector('textarea')!
    expect(document.activeElement).toBe(field)
    const typed = key('keydown', 'z', {}, field)
    expect(typed.defaultPrevented).toBe(false)
    field.value = pasted('Brought in')
    button('Import', dialog!).click()
    expect(ask()).toBeNull()
    expect(document.querySelector('.sol-status')?.textContent).toBe('level imported — Save to keep it')
    expect(document.querySelector<HTMLInputElement>('.sol-name')!.value).toBe('Brought in')
    expect(prompt).not.toHaveBeenCalled()
  })

  it('asks before replacing unsaved work; Escape keeps it, the answer replaces it', () => {
    const confirm = vi.spyOn(window, 'confirm')
    designer()
    freshCanvas()
    importLevel('Half built')
    const name = document.querySelector<HTMLInputElement>('.sol-name')!
    expect(name.value).toBe('Half built')
    button('New').click()
    expect(ask()?.textContent).toContain('“Half built” has unsaved changes. Replace it?')
    tap('Escape')
    expect(ask()).toBeNull()
    expect(designerRoot()).not.toBeNull()
    expect(name.value).toBe('Half built')
    button('New').click()
    button('Replace it', ask()!).click()
    expect(ask()).toBeNull()
    expect(name.value).not.toBe('Half built')
    expect(confirm).not.toHaveBeenCalled()
  })

  it('walks a question’s controls with Tab, wrapping, and closes on Escape before the designer does', () => {
    designer()
    freshCanvas()
    button('Import').click()
    const dialog = ask()!
    const controls = [...dialog.querySelectorAll<HTMLElement>('textarea, button')]
    expect(document.activeElement).toBe(controls[0])
    key('keydown', 'Tab')
    expect(document.activeElement).toBe(controls[1])
    key('keydown', 'Tab')
    key('keydown', 'Tab')
    expect(document.activeElement).toBe(controls[0])
    tap('Escape')
    expect(ask()).toBeNull()
    expect(designerRoot()).not.toBeNull()
    tap('Escape')
    expect(designerRoot()).toBeNull()
  })
})
