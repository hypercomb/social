// revolucionstyle.com/decor/scene/reach/reach-layer.spec.ts
//
// The routes over a stage, on a page with no renderer: a stage that says
// where things stand (a cigar that draws when it is tapped, the sheet, a
// small seal and a seal of fair size, and a pen when asked for), takes a
// press on its canvas as the real stage does (decor-stage.ts `#down`/`#up`:
// it captures the pointer, and a press that did not travel is handed to the
// thing under it, whose `tap` answers), and records the asks and drops it
// hands on.

import { EffectBus } from '@hypercomb/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DecorAsk } from '../../kit/decor.js'
import { sceneReach } from '../seams/reach.js'
import { EVENING_LOOK, LOOK, lookVars } from '../../look/journal-look.js'
import { reachLastInput } from './reach-escape.js'
import { KEYS_POINTER_ID, REACH_KEYMAP_REASON, openReach, surfaceLook, type ReachRegistry, type ReachStage } from './reach-layer.js'
import { ACTS_CLASS, ACT_CLASS, DROP_CLASS, HANDLE_CLASS, LIFT_CLASS, REACH_CLASS, TARGET_CLASS } from './reach-sheet.js'

type Spot = { x: number; y: number; width: number }

interface Made {
  host: HTMLElement
  canvas: HTMLCanvasElement
  stage: ReachStage & { calm?: boolean }
  spots: Record<string, Spot>
  asks: [string, DecorAsk][]
  drops: [string, string | null, { x: number; y: number }][]
  /** Every thing the stage handed a press to, by its `tap`. */
  taps: string[]
}

const SPOTS: Record<string, Spot> = {
  cigar: { x: 200, y: 100, width: 200 },
  scroll: { x: 200, y: 300, width: 150 },
  burn: { x: 400, y: 250, width: 30 },
  band: { x: 400, y: 330, width: 60 },
  pen: { x: 400, y: 420, width: 120 },
}
const SHAPES: Record<string, { x: number; y: number }> = {
  cigar: { x: 4, y: 1 }, scroll: { x: 3, y: 4 }, burn: { x: 1, y: 1 }, band: { x: 1, y: 1 }, pen: { x: 6, y: 1 },
}
const ASPECT = { part: 'burn', label: 'Burn' }
const NAMED: Record<string, ReturnType<ReachRegistry['named']>> = {
  cigar: { label: 'Cigar', role: 'beside-header' },
  scroll: { label: 'Sheet', role: 'surface' },
  burn: { label: 'Burn', aspect: ASPECT, role: 'seal' },
  band: { label: 'Band', aspect: { ...ASPECT, part: 'band' }, role: 'seal' },
  pen: { label: 'Pen', role: 'tool', depth: 'pen' },
  header: { label: 'Header', role: 'header' },
}
/** What each thing's `tap` answers: the cigar draws and asks nothing, the
 *  pen asks to write, a seal asks to be used. */
const TAPS: Record<string, DecorAsk | undefined> = { cigar: undefined, pen: 'write', burn: 'use', band: 'use', scroll: 'write' }
const registry: ReachRegistry = { named: name => NAMED[name] }

function made(extra: { calm?: boolean; names?: string[] } = {}): Made {
  const host = document.createElement('div')
  host.id = 'hc-journal-scene-host'
  const canvas = document.createElement('canvas')
  host.appendChild(canvas)
  document.body.appendChild(host)
  const asks: Made['asks'] = [], drops: Made['drops'] = [], taps: string[] = []
  const spots: Record<string, Spot> = { ...SPOTS }
  const { names = ['cigar', 'scroll', 'burn', 'band'], ...rest } = extra
  const stage: Made['stage'] = {
    ...rest,
    names,
    shape: name => SHAPES[name] ?? null,
    page: name => (name === 'scroll' ? { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9 } : null),
    portable: name => name === 'burn' || name === 'band' || name === 'pen',
    spotOf: name => spots[name] ?? null,
    onAsk: (name, ask) => { asks.push([name, ask]) },
    onDrop: (carried, onto, at) => { drops.push([carried, onto, at]) },
  }
  // The stage's own hands, as decor-stage.ts has them.
  let press: { x: number; y: number } | null = null
  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId)
    press = { x: event.clientX, y: event.clientY }
  })
  canvas.addEventListener('pointerup', event => {
    const was = press
    press = null
    if (!was || Math.hypot(event.clientX - was.x, event.clientY - was.y) >= 6 || event.button !== 0) return
    const under = names.find(name => {
      const spot = spots[name], shape = SHAPES[name]
      if (!spot || !shape) return false
      const tall = spot.width * (shape.y / shape.x)
      return Math.abs(event.clientX - spot.x) <= spot.width / 2 && Math.abs(event.clientY - spot.y) <= tall / 2
    })
    if (!under) return
    taps.push(under)
    const ask = TAPS[under]
    if (ask) stage.onAsk?.(under, ask)
  })
  return { host, canvas, stage, spots, asks, drops, taps }
}

const handle = (host: HTMLElement, name: string): HTMLButtonElement =>
  host.querySelector<HTMLButtonElement>(`.${HANDLE_CLASS}[data-name="${name}"]`)!

const boxOf = (element: HTMLElement): string[] =>
  [element.style.left, element.style.top, element.style.width, element.style.height]

/** A press the keys made: a click with no pointer behind it. */
const pressByKeys = (element: HTMLElement): void => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))
}

const key = (element: EventTarget, name: string): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  element.dispatchEvent(event)
  return event
}

const pointer = (target: EventTarget, type: string, x: number, y: number, more: PointerEventInit = {}): PointerEvent => {
  const event = new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', button: 0, ...more })
  target.dispatchEvent(event)
  return event
}

/** A browser's capture: it refuses a pointer that is not down (a hand's are
 *  1 to 9 here), as Chrome does with "No active pointer with the given id". */
const captured: number[] = []
const realCapture = Object.getOwnPropertyDescriptor(Element.prototype, 'setPointerCapture')

let close: (() => void) | null = null

beforeEach(() => {
  vi.stubGlobal('ioc', { get: () => undefined })
  captured.length = 0
  Object.defineProperty(Element.prototype, 'setPointerCapture', {
    configurable: true, writable: true,
    value(id: number) {
      if (id > 9) throw new DOMException('No active pointer with the given id is found.', 'NotFoundError')
      captured.push(id)
    },
  })
})
afterEach(() => {
  close?.()
  close = null
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.replaceChildren()
  if (realCapture) Object.defineProperty(Element.prototype, 'setPointerCapture', realCapture)
  else Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
})

describe('the routes laid over the stage', () => {
  it('lays a handle over each thing a press reaches, in the order a room keeps', () => {
    const { host, stage } = made()
    close = openReach({ host, stage, registry })
    const names = [...host.querySelectorAll<HTMLElement>(`.${HANDLE_CLASS}`)].map(one => one.dataset['name'])
    // The cigar is pressed as a pointer would press it, so it is in the keys' way, first.
    expect(names).toEqual(['cigar', 'scroll', 'burn', 'band'])
    expect(handle(host, 'cigar').dataset['route']).toBe('press')
    expect(handle(host, 'cigar').getAttribute('aria-label')).toBe('Cigar')
    expect(handle(host, 'scroll').dataset['route']).toBe('write')
    expect(handle(host, 'burn').dataset['route']).toBe('carry')
    expect(handle(host, 'burn').getAttribute('aria-label')).toBe('Burn')
    const layer = host.querySelector(`.${REACH_CLASS}`)!
    expect(layer.getAttribute('role')).toBe('group')
    expect(layer.getAttribute('aria-label')).toBe('On the desk')
    // A drop place round the sheet's written part, in its margin (0.75rem at
    // 16px), kept within the sheet: (140, 220, 120, 160) grown by 12.
    const edge = host.querySelector<HTMLElement>(`.${DROP_CLASS}[data-name="scroll"]`)!
    expect(boxOf(edge)).toEqual(['128px', '208px', '144px', '184px'])
  })

  it('leaves the header out of the keys\' way: it is read, and takes no press', () => {
    const { host, stage } = made({ names: ['header', 'scroll'] })
    close = openReach({ host, stage, registry })
    expect(handle(host, 'header')).toBeNull()
    expect(handle(host, 'scroll')).not.toBeNull()
  })

  it('takes the stage\'s word on what a press reaches, where the stage can say', () => {
    const { host, stage } = made({ names: ['header', 'cigar', 'scroll'] })
    stage.pressable = name => name === 'header'
    close = openReach({ host, stage, registry })
    expect(handle(host, 'header')?.dataset['route']).toBe('press')
    expect(handle(host, 'cigar')).toBeNull()
  })

  it('rings each thing along its outline: a seal round, the cigar a pill, the sheet round its writing', () => {
    const { host, stage } = made()
    close = openReach({ host, stage, registry })
    const sheet = handle(host, 'scroll')
    // On the page's margin, never the whole box with its rollers.
    expect(boxOf(sheet)).toEqual(['128px', '208px', '144px', '184px'])
    expect(sheet.dataset['outline']).toBe('card')
    expect(sheet.dataset['pad']).toBeUndefined()
    expect(handle(host, 'cigar').dataset['outline']).toBe('pill')
    expect(boxOf(handle(host, 'cigar'))).toEqual(['100px', '75px', '200px', '50px'])
    expect(handle(host, 'band').dataset['outline']).toBe('round')
  })

  it('lays a pad a finger wide over a thing smaller than a finger', () => {
    const { host, stage } = made()
    close = openReach({ host, stage, registry })
    const seal = handle(host, 'burn')
    // 2.75rem at 16px is 44px, about the seal's middle (400, 250).
    expect(boxOf(seal)).toEqual(['378px', '228px', '44px', '44px'])
    expect(seal.dataset['pad']).toBe('')
    expect(seal.dataset['outline']).toBe('round')
    expect(handle(host, 'band').dataset['pad']).toBeUndefined()
  })

  it('takes the pen to the sheet when the keys press it', () => {
    const { host, stage, asks } = made()
    close = openReach({ host, stage, registry })
    pressByKeys(handle(host, 'scroll'))
    expect(asks).toEqual([['scroll', 'write']])
  })

  it('presses the cigar as a pointer would: the stage hands the press to its own tap', () => {
    const { host, canvas, stage, asks, taps } = made()
    close = openReach({ host, stage, registry })
    const heard: [string, number, number, boolean][] = []
    for (const type of ['pointerdown', 'pointerup'] as const) {
      canvas.addEventListener(type, event => { heard.push([type, event.clientX, event.clientY, event.pointerId === KEYS_POINTER_ID]) })
    }
    const cigar = handle(host, 'cigar')
    cigar.focus()
    pressByKeys(cigar)
    // A press with no travel, at the cigar's middle, under a pointer no hand uses.
    expect(heard).toEqual([['pointerdown', 200, 100, true], ['pointerup', 200, 100, true]])
    // The stage could capture it (a browser refuses a pointer that is not
    // down), handed it to the cigar's tap, and the cigar asked nothing.
    expect(taps).toEqual(['cigar'])
    expect(asks).toEqual([])
    // Lent for the press, the capture is the canvas's own again after.
    expect(Object.getOwnPropertyDescriptor(canvas, 'setPointerCapture')).toBeUndefined()
    expect(() => canvas.setPointerCapture(KEYS_POINTER_ID)).toThrow()
    // The keys stay where they were, and the press is still the keys'.
    expect(document.activeElement).toBe(cigar)
    expect(reachLastInput()).toBe('keys')
  })

  it('asks what the pen\'s own tap answers when the keys press it, never a meaning of its own', () => {
    const { host, stage, asks, taps } = made({ names: ['cigar', 'scroll', 'burn', 'band', 'pen'] })
    close = openReach({ host, stage, registry })
    expect(handle(host, 'pen').dataset['route']).toBe('press')
    pressByKeys(handle(host, 'pen'))
    expect(taps).toEqual(['pen'])
    expect(asks).toEqual([['pen', 'write']])
  })

  it('asks a stage that can press a thing by name, instead of pressing its canvas', () => {
    const { host, stage, taps } = made()
    const pressed: string[] = []
    stage.press = name => { pressed.push(name) }
    close = openReach({ host, stage, registry })
    pressByKeys(handle(host, 'cigar'))
    expect(pressed).toEqual(['cigar'])
    expect(taps).toEqual([])
  })

  it('takes no pointer press itself: that has already gone to the stage', () => {
    const { host, stage, asks, taps } = made()
    close = openReach({ host, stage, registry })
    handle(host, 'scroll').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    handle(host, 'cigar').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    expect(asks).toEqual([])
    expect(taps).toEqual([])
  })

  it('picks a seal up, lights the sheet, and sets it down there on the second press, as a drop', () => {
    const { host, stage, asks, drops } = made()
    close = openReach({ host, stage, registry })
    const seal = handle(host, 'burn')
    seal.focus()
    pressByKeys(seal)
    expect(asks).toEqual([])
    const edge = host.querySelector<HTMLElement>(`.${DROP_CLASS}[data-name="scroll"]`)!
    expect(edge.dataset['lit']).toBe('')
    const target = edge.querySelector<HTMLButtonElement>(`.${TARGET_CLASS}`)!
    expect(target.textContent).toBe('Write on the sheet')
    expect(target.getAttribute('aria-label')).toBe('Write “Burn” on the sheet')
    expect(document.activeElement).toBe(target)
    expect(seal.dataset['held']).toBe('')
    expect(host.querySelector('[role="status"]')!.textContent).toContain('“Burn”')
    expect(host.querySelector<HTMLElement>(`.${LIFT_CLASS}[data-name="burn"]`)!.dataset['up']).toBe('')

    pressByKeys(target)
    // Not laid out here, it is set down on the middle of the sheet's written part.
    expect(drops).toEqual([['burn', 'scroll', { x: 200, y: 300 }]])
    expect(edge.dataset['lit']).toBeUndefined()
    expect(edge.querySelector(`.${TARGET_CLASS}`)).toBeNull()
    expect(seal.dataset['held']).toBeUndefined()
    expect(document.activeElement).toBe(seal)
  })

  it('puts a held seal back on Escape, and the scene does not step back under it', () => {
    const { host, stage, drops } = made()
    close = openReach({ host, stage, registry })
    // The scene's lifecycle listens after the reach was read, as in the hive.
    const lifecycle = vi.fn()
    window.addEventListener('keydown', lifecycle, true)
    try {
      const seal = handle(host, 'burn')
      seal.focus()
      pressByKeys(seal)
      const escape = key(document.activeElement!, 'Escape')
      expect(escape.defaultPrevented).toBe(true)
      expect(lifecycle).not.toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }))
      expect(drops).toEqual([])
      expect(document.activeElement).toBe(seal)
      expect(host.querySelector(`.${DROP_CLASS}[data-lit]`)).toBeNull()
      expect(host.querySelector('[role="status"]')!.textContent).toBe('“Burn” is back in its place.')

      // With nothing held, Escape is the scene's, as it always was.
      key(seal, 'Escape')
      expect(lifecycle).toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }))
    } finally {
      window.removeEventListener('keydown', lifecycle, true)
    }
  })

  it('puts a held seal back when the keys go anywhere but a place it can go', () => {
    const { host, stage } = made()
    close = openReach({ host, stage, registry })
    const seal = handle(host, 'burn')
    seal.focus()
    pressByKeys(seal)
    handle(host, 'band').focus()
    expect(host.querySelector(`.${DROP_CLASS}[data-lit]`)).toBeNull()
    expect(seal.dataset['held']).toBeUndefined()
  })

  it('moves among the things with the arrow keys, Home and End', () => {
    const { host, stage } = made()
    close = openReach({ host, stage, registry })
    handle(host, 'scroll').focus()
    expect(key(handle(host, 'scroll'), 'ArrowRight').defaultPrevented).toBe(true)
    // The seal more nearly level with the sheet, then the one above it.
    expect(document.activeElement).toBe(handle(host, 'band'))
    key(document.activeElement!, 'ArrowUp')
    expect(document.activeElement).toBe(handle(host, 'burn'))
    key(document.activeElement!, 'ArrowLeft')
    expect(document.activeElement).toBe(handle(host, 'scroll'))
    key(document.activeElement!, 'ArrowUp')
    expect(document.activeElement).toBe(handle(host, 'cigar'))
    key(document.activeElement!, 'End')
    expect(document.activeElement).toBe(handle(host, 'band'))
    key(document.activeElement!, 'Home')
    expect(document.activeElement).toBe(handle(host, 'cigar'))
  })

  it('holds the hive\'s shortcuts while the keys are on the desk, and lets them go after', () => {
    const { host, stage } = made()
    const emit = vi.spyOn(EffectBus, 'emit')
    close = openReach({ host, stage, registry })
    handle(host, 'scroll').focus()
    expect(emit).toHaveBeenCalledWith('keymap:suppress', { reason: REACH_KEYMAP_REASON })
    handle(host, 'burn').focus()
    expect(emit.mock.calls.filter(([name]) => name === 'keymap:suppress')).toHaveLength(1)
    ;(document.activeElement as HTMLElement).blur()
    expect(emit).toHaveBeenCalledWith('keymap:unsuppress', { reason: REACH_KEYMAP_REASON })
  })

  it('gives the keys back to the sheet when the pen it opened is put down', async () => {
    const { host, stage, asks } = made()
    close = openReach({ host, stage, registry })
    const sheet = handle(host, 'scroll')
    sheet.focus()
    pressByKeys(sheet)
    expect(asks).toEqual([['scroll', 'write']])
    // The scene opens the pen on the sheet, and the keys go to it.
    const box = document.createElement('textarea')
    box.className = 'hc-journal-scene-writing'
    host.appendChild(box)
    box.focus()
    // Escape puts the pen down: the box goes, and the keys with it.
    key(box, 'Escape')
    box.blur()
    box.remove()
    await new Promise(resolve => setTimeout(resolve, 5))
    expect(document.activeElement).toBe(sheet)
  })

  it('lets the keys leave by Tab past the way out after a press, and never rings them back to it (MS3, N1)', async () => {
    const { host, stage } = made()
    close = openReach({ host, stage, registry })
    // The frame's way out, after the desk.
    const out = document.createElement('button')
    out.className = 'hc-journal-scene-close'
    host.appendChild(out)
    const burn = handle(host, 'burn')
    burn.focus()
    pressByKeys(burn)
    // The keys go on to the way out, still there, and past it, off the page.
    out.focus()
    out.blur()
    await new Promise(resolve => setTimeout(resolve, 5))
    expect(document.activeElement).not.toBe(burn)
    expect(out.isConnected).toBe(true)
    // Coming round again, the sheet and the cigar are reached, as before the press.
    for (const name of ['cigar', 'scroll']) {
      const one = handle(host, name)
      expect(one.hidden, name).toBe(false)
      one.focus()
      expect(document.activeElement, name).toBe(one)
    }
  })

  it('does not follow a hand that pressed elsewhere', async () => {
    const { host, stage } = made()
    close = openReach({ host, stage, registry })
    const sheet = handle(host, 'scroll')
    sheet.focus()
    pressByKeys(sheet)
    const box = document.createElement('textarea')
    host.appendChild(box)
    box.focus()
    pointer(window, 'pointerdown', 10, 10, { pointerType: 'mouse' })
    box.blur()
    box.remove()
    await new Promise(resolve => setTimeout(resolve, 5))
    expect(document.activeElement).not.toBe(sheet)
  })
})

describe('where things stand, followed', () => {
  it('moves a pad and a ring with their thing when a hand lets go, though the surface kept its size', () => {
    const { host, canvas, stage, spots } = made()
    close = openReach({ host, stage, registry })
    expect(boxOf(handle(host, 'burn'))).toEqual(['378px', '228px', '44px', '44px'])
    // The room moves the seal (it steps back, the layout settles).
    spots['burn'] = { x: 300, y: 450, width: 30 }
    pointer(canvas, 'pointerdown', 10, 10)
    pointer(canvas, 'pointerup', 10, 10)
    expect(boxOf(handle(host, 'burn'))).toEqual(['278px', '428px', '44px', '44px'])
  })

  it('reads where things stand on every frame it is up, and stops when it goes', async () => {
    const { host, stage, spots } = made()
    close = openReach({ host, stage, registry })
    spots['band'] = { x: 100, y: 500, width: 60 }
    await new Promise(resolve => setTimeout(resolve, 60))
    expect(boxOf(handle(host, 'band'))).toEqual(['70px', '470px', '60px', '60px'])
    close()
    close = null
  })

  it('calls off its next measure with the scheduler that took it, and no other', () => {
    const frames: number[] = []
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => { frames.push(frames.length + 41); return frames.at(-1)! }))
    const cancelFrame = vi.fn()
    vi.stubGlobal('cancelAnimationFrame', cancelFrame)
    const clear = vi.spyOn(globalThis, 'clearTimeout')
    const { host, stage } = made()
    close = openReach({ host, stage, registry })
    close()
    close = null
    expect(cancelFrame).toHaveBeenCalledWith(frames.at(-1))
    expect(clear).not.toHaveBeenCalledWith(frames.at(-1))
  })
})

describe('the look it wears', () => {
  it('wears the look the frame painted on the surface, and the base look where it says none', () => {
    const host = document.createElement('div')
    expect(surfaceLook(host)).toEqual(LOOK)
    host.style.cssText = lookVars({ ...LOOK, ...EVENING_LOOK })
    expect(surfaceLook(host).gilt).toBe(EVENING_LOOK.gilt)
    expect(surfaceLook(host).plate).toBe(EVENING_LOOK.plate)
  })

  it('stays away from a stand-in stage that cannot say where things are', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const release = openReach({ host, stage: { names: ['scroll'] } as never, registry })
    expect(host.children).toHaveLength(0)
    release()
  })
})

describe('a finger on a small thing', () => {
  it('hands a touch on a pad to the stage at the thing\'s own middle, moved as the finger moves', () => {
    const { host, stage, canvas } = made()
    close = openReach({ host, stage, registry })
    const heard: [string, number, number][] = []
    for (const type of ['pointerdown', 'pointermove', 'pointerup'] as const) {
      canvas.addEventListener(type, event => { heard.push([type, event.clientX, event.clientY]) })
    }
    const pad = handle(host, 'burn')
    pointer(pad, 'pointerdown', 382, 232)
    pointer(pad, 'pointermove', 392, 262)
    pointer(canvas, 'pointermove', 402, 292)
    pointer(pad, 'pointerup', 402, 292)
    // Landed 18px left of and above the seal's middle (400, 250): every event moved by that.
    expect(heard).toEqual([
      ['pointerdown', 400, 250],
      ['pointermove', 410, 280],
      ['pointermove', 420, 310],
      ['pointerup', 420, 310],
    ])
    // Once up, nothing more is moved.
    pointer(canvas, 'pointermove', 100, 100)
    expect(heard.at(-1)).toEqual(['pointermove', 100, 100])
  })

  it('keeps the late mouse press from a finger on the stage, and lets the keys go at once instead', () => {
    const { host, stage, canvas } = made()
    close = openReach({ host, stage, registry })
    const box = document.createElement('textarea')
    host.appendChild(box)
    box.focus()
    const touch = pointer(canvas, 'pointerdown', 10, 10)
    expect(touch.defaultPrevented).toBe(true)
    expect(document.activeElement).not.toBe(box)
    pointer(canvas, 'pointerup', 10, 10)
    // A mouse is left to the browser, as before.
    box.focus()
    const mouse = pointer(canvas, 'pointerdown', 10, 10, { pointerType: 'mouse' })
    expect(mouse.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(box)
  })

  it('lights the sheet while a seal is dragged, and not for the keys', () => {
    const { host, stage, canvas } = made()
    close = openReach({ host, stage, registry })
    const edge = host.querySelector<HTMLElement>(`.${DROP_CLASS}[data-name="scroll"]`)!
    pointer(canvas, 'pointerdown', 400, 330)
    expect(edge.dataset['lit']).toBeUndefined()
    pointer(canvas, 'pointermove', 380, 330)
    expect(edge.dataset['lit']).toBe('')
    const target = edge.querySelector<HTMLButtonElement>(`.${TARGET_CLASS}`)!
    expect(target.tabIndex).toBe(-1)
    expect(target.dataset['pressable']).toBeUndefined()
    expect(host.querySelector<HTMLElement>(`.${LIFT_CLASS}[data-name="band"]`)!.dataset['up']).toBe('')
    pointer(canvas, 'pointerup', 300, 300)
    expect(edge.dataset['lit']).toBeUndefined()
  })

  it('lights nothing while the pen is dragged: a drop there does nothing with it', () => {
    const { host, stage, canvas } = made({ names: ['cigar', 'scroll', 'burn', 'band', 'pen'] })
    close = openReach({ host, stage, registry })
    const edge = host.querySelector<HTMLElement>(`.${DROP_CLASS}[data-name="scroll"]`)!
    pointer(canvas, 'pointerdown', 400, 420)
    pointer(canvas, 'pointermove', 300, 380)
    pointer(canvas, 'pointermove', 220, 320)
    expect(edge.dataset['lit']).toBeUndefined()
    expect(edge.querySelector(`.${TARGET_CLASS}`)).toBeNull()
    // It still lifts: it is carried.
    expect(host.querySelector<HTMLElement>(`.${LIFT_CLASS}[data-name="pen"]`)!.dataset['up']).toBe('')
    pointer(canvas, 'pointerup', 220, 320)
  })

  it('lifts a seal\'s shadow while the mouse is over it', () => {
    const { host, stage, canvas } = made()
    close = openReach({ host, stage, registry })
    const lift = host.querySelector<HTMLElement>(`.${LIFT_CLASS}[data-name="band"]`)!
    pointer(canvas, 'pointermove', 400, 330, { pointerType: 'mouse', buttons: 0 })
    expect(lift.dataset['up']).toBe('')
    pointer(canvas, 'pointermove', 100, 100, { pointerType: 'mouse', buttons: 0 })
    expect(lift.dataset['up']).toBeUndefined()
  })
})

describe('less motion', () => {
  it('tells a stage that can be told to be calm, and again when the setting changes', () => {
    let heard: (() => void) | null = null
    const list = { matches: true, addEventListener: (_: string, fn: () => void) => { heard = fn }, removeEventListener: vi.fn() }
    vi.stubGlobal('matchMedia', (query: string) => (query === '(prefers-reduced-motion: reduce)' ? list : { matches: false }))
    const { host, stage } = made({ calm: false })
    close = openReach({ host, stage, registry })
    const layer = host.querySelector<HTMLElement>(`.${REACH_CLASS}`)!
    expect(stage.calm).toBe(true)
    expect(layer.dataset['calm']).toBe('held')
    list.matches = false
    heard!()
    expect(stage.calm).toBe(false)
    expect(layer.dataset['calm']).toBeUndefined()
    close()
    close = null
    expect(list.removeEventListener).toHaveBeenCalled()
  })

  it('leaves a stage that cannot be told as it is, and says the smoke is not held', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const { host, stage } = made()
    close = openReach({ host, stage, registry })
    expect('calm' in stage).toBe(false)
    // The gap cannot pass quietly: the layer says the 3D pass was not told.
    expect(host.querySelector<HTMLElement>(`.${REACH_CLASS}`)!.dataset['calm']).toBe('unheld')
  })

  it('never sets a calm a stage only reads out, nor overwrites a calm it calls', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const { host, stage } = made()
    Object.defineProperty(stage, 'calm', { get: () => false, configurable: true })
    expect(() => { close = openReach({ host, stage, registry }) }).not.toThrow()
    expect(host.querySelector<HTMLElement>(`.${REACH_CLASS}`)!.dataset['calm']).toBe('unheld')
  })
})

describe('the seam', () => {
  it('offers the routes and takes them away whole', () => {
    const { host, stage } = made()
    const emit = vi.spyOn(EffectBus, 'emit')
    const release = sceneReach.offer({ host, stage: stage as never })
    expect(host.querySelector(`.${REACH_CLASS}`)).not.toBeNull()
    handle(host, 'scroll').focus()
    release()
    expect(host.querySelector(`.${REACH_CLASS}`)).toBeNull()
    expect(host.querySelector(`.${LIFT_CLASS}`)).toBeNull()
    expect(emit).toHaveBeenCalledWith('keymap:unsuppress', { reason: REACH_KEYMAP_REASON })
    // No longer asked about Escape.
    const lifecycle = vi.fn()
    window.addEventListener('keydown', lifecycle, true)
    key(document.body, 'Escape')
    window.removeEventListener('keydown', lifecycle, true)
    expect(lifecycle).toHaveBeenCalled()
  })

  it('leaves nothing behind when an offer fails as it lays itself out', () => {
    const { host, stage } = made()
    const broken = { ...stage, spotOf: (): never => { throw new Error('lost the room') } }
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const nothing = sceneReach.offer({ host, stage: broken as never })
    expect(warned).toHaveBeenCalledWith(expect.stringContaining('could not be laid'), expect.any(Error))
    expect(host.querySelector(`.${REACH_CLASS}`)).toBeNull()
    expect(host.querySelector(`.${LIFT_CLASS}`)).toBeNull()
    nothing()
  })

  it('leaves nothing behind when an offer fails after it began to listen', () => {
    const { host, stage, canvas } = made()
    // The surface cannot be watched for its size: the last thing the layer lays.
    vi.stubGlobal('ResizeObserver', class { constructor() { throw new Error('no sizes here') } })
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const emit = vi.spyOn(EffectBus, 'emit')
    const nothing = sceneReach.offer({ host, stage: stage as never })
    expect(warned).toHaveBeenCalledWith(expect.stringContaining('could not be laid'), expect.any(Error))
    expect(host.querySelector(`.${REACH_CLASS}`)).toBeNull()
    expect(host.querySelector(`.${LIFT_CLASS}`)).toBeNull()
    // Its Escape listener went with it, and so did its hands.
    const lifecycle = vi.fn()
    window.addEventListener('keydown', lifecycle, true)
    key(document.body, 'Escape')
    window.removeEventListener('keydown', lifecycle, true)
    expect(lifecycle).toHaveBeenCalled()
    const box = document.createElement('textarea')
    host.appendChild(box)
    box.focus()
    expect(pointer(canvas, 'pointerdown', 10, 10).defaultPrevented).toBe(false)
    expect(emit).not.toHaveBeenCalledWith('keymap:suppress', expect.anything())
    nothing()
  })
})

describe('what a thing offers to do by name (F1: the stamp\'s reach, by the keys)', () => {
  /** A stamp whose card offers its reaches, as stamp-decor.ts `acts` does. */
  const stampActs = () => {
    const state = { open: false, reach: 'me' }
    const done: string[] = []
    const acts = () => [
      { key: 'journal.stamp.act.open', label: 'Turn the card up', ready: () => !state.open },
      ...['circle', 'published'].map(reach => ({
        key: `journal.stamp.act.choose.${reach}`, label: `Choose ${reach}`, ready: () => state.open && state.reach !== reach,
      })),
      { key: 'journal.stamp.act.post', label: 'Press the stamp', ready: () => state.open },
    ]
    const run = (key: string): DecorAsk | undefined => {
      done.push(key)
      if (key.endsWith('.open')) state.open = true
      else if (key.includes('.choose.')) state.reach = key.slice(key.lastIndexOf('.') + 1)
      else if (key.endsWith('.post')) return 'use'
      return undefined
    }
    return { state, done, acts, run }
  }

  const tags = (host: HTMLElement, name: string): HTMLButtonElement[] =>
    [...host.querySelectorAll<HTMLButtonElement>(`.${ACTS_CLASS}[data-name="${name}"] .${ACT_CLASS}`)]

  it('hangs the acts a thing can do now under it while the keys are on it, the next stops after it, in its own words', () => {
    const { host, stage } = made({ names: ['cigar', 'scroll'] })
    const stamp = stampActs()
    stage.acts = name => (name === 'cigar' ? stamp.acts() : [])
    stage.act = vi.fn((name: string, key: string) => (name === 'cigar' ? stamp.run(key) : null))
    close = openReach({ host, stage, registry })
    const group = host.querySelector<HTMLElement>(`.${ACTS_CLASS}[data-name="cigar"]`)!
    // Nothing hangs while the keys are elsewhere.
    expect(group.hidden).toBe(true)
    expect(tags(host, 'cigar')).toEqual([])
    // The group follows its thing's handle, so Tab reaches it next.
    expect(handle(host, 'cigar').nextElementSibling).toBe(group)
    expect(group.getAttribute('aria-label')).toBe('Cigar')

    handle(host, 'cigar').focus()
    expect(group.hidden).toBe(false)
    expect(tags(host, 'cigar').map(tag => tag.textContent)).toEqual(['Turn the card up'])
    // Under the thing: its box is (100, 75, 200, 50).
    expect(group.style.left).toBe('100px')
    expect(group.style.top).toBe('125px')

    // Done by the keys: the card turns up, and what can be done now hangs.
    tags(host, 'cigar')[0]!.focus()
    tags(host, 'cigar')[0]!.click()
    expect(stage.act).toHaveBeenCalledWith('cigar', 'journal.stamp.act.open')
    expect(tags(host, 'cigar').map(tag => tag.textContent)).toEqual(['Choose circle', 'Choose published', 'Press the stamp'])
    // The act that went away gave the keys back to the thing.
    expect(document.activeElement).toBe(handle(host, 'cigar'))

    // Choose published: the keys stay on the tags, which change.
    const published = tags(host, 'cigar').find(tag => tag.dataset['act']?.endsWith('published'))!
    published.focus()
    published.click()
    expect(stamp.state.reach).toBe('published')
    expect(tags(host, 'cigar').map(tag => tag.textContent)).toEqual(['Choose circle', 'Press the stamp'])
    expect(document.activeElement).toBe(handle(host, 'cigar'))

    // The keys leave the desk: nothing hangs.
    const elsewhere = document.createElement('button')
    document.body.appendChild(elsewhere)
    elsewhere.focus()
    expect(group.hidden).toBe(true)
  })

  it('an act that asks something of the frame is asked as the press it stands for would', () => {
    const { host, stage } = made({ names: ['cigar', 'scroll'] })
    const stamp = stampActs()
    stamp.state.open = true
    stage.acts = name => (name === 'cigar' ? stamp.acts() : [])
    stage.act = vi.fn((_name: string, key: string) => stamp.run(key))
    close = openReach({ host, stage, registry })
    handle(host, 'cigar').focus()
    const post = tags(host, 'cigar').find(tag => tag.dataset['act']?.endsWith('.post'))!
    post.click()
    expect(stamp.done).toEqual(['journal.stamp.act.post'])
    // The act stands where it was: it can still be done.
    expect(tags(host, 'cigar').some(tag => tag.dataset['act']?.endsWith('.post'))).toBe(true)
  })

  it('a stage that cannot say what a thing does by name hangs nothing', () => {
    const { host, stage } = made({ names: ['cigar', 'scroll'] })
    close = openReach({ host, stage, registry })
    handle(host, 'cigar').focus()
    expect(host.querySelector<HTMLElement>(`.${ACTS_CLASS}[data-name="cigar"]`)!.hidden).toBe(true)
  })
})
