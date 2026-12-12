// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MoveInput } from '../places/chamber.js'
import { CHART_ROOM_SCENE, SCENES } from '../places/scenes.js'
import { ScenePictureCache } from '../art/scene-painters.js'
import type { RuntimeShell } from './place-runtimes.js'
import { SceneRuntime, SCENE_NOT_PAINTED } from './scene-runtime.js'
import {
  SCENE_HOLD_MS, SCENE_NOTHING_YET, SCENE_REPEAT_AFTER, SCENE_REPEAT_EVERY, SCENE_VIEW_CSS, SPOT_HIT_MIN,
} from './scene-view.js'

const PLACE = CHART_ROOM_SCENE.id
const SEATED: Record<string, string> = {
  'pin-spine': 'The view from the Spine',
  'pin-whisperwood': 'The hollow grove',
  'pin-wayfarer': 'The wet steps',
  painting: 'A painting of the Saltmere light',
}
const READING = ['painting', 'pin-spine', 'pin-whisperwood', 'pin-wayfarer', 'pin-tidewater']
const NONE: MoveInput = { up: false, down: false, left: false, right: false }
const RIGHT: MoveInput = { ...NONE, right: true }
const LEFT: MoveInput = { ...NONE, left: true }

interface Calls { enter: string[]; found: string[] }

function fakeShell(calls: Calls): RuntimeShell {
  return {
    seat: (_from: string, entrance: string) => (SEATED[entrance] ? { name: SEATED[entrance]!, subtitle: '', levels: 1 } : null),
    enter: (_from: string, entrance: string) => { calls.enter.push(entrance) },
    found: (_from: string, entrance: string) => { calls.found.push(entrance) },
    message: () => {},
    sound: () => {},
  } as unknown as RuntimeShell
}

function open(place = PLACE): { runtime: SceneRuntime; calls: Calls; host: HTMLElement } {
  const calls: Calls = { enter: [], found: [] }
  const host = document.createElement('div')
  document.body.append(host)
  const runtime = new SceneRuntime(host, fakeShell(calls), place, { pictures: new ScenePictureCache(() => null), stillness: () => true })
  runtime.view?.layout(1000, 625)
  return { runtime, calls, host }
}

const focusedSpot = (): string | undefined => (document.activeElement as HTMLElement | null)?.dataset?.['spot']

function press(runtime: SceneRuntime, input: MoveInput): void {
  runtime.update(0.016, input)
  runtime.update(0.016, NONE)
}

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); document.body.replaceChildren() })

describe('a picture scene: every spot is a way in', () => {
  it('is a labelled group of real, named buttons and one polite live line', () => {
    const { runtime, host } = open()
    const section = host.querySelector('section.sol-scene')!
    expect(section.getAttribute('role')).toBe('group')
    expect(section.getAttribute('aria-label')).toBe(CHART_ROOM_SCENE.name)
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('button.sol-scene-spot')]
    expect(buttons.map(button => button.dataset['spot'])).toEqual(CHART_ROOM_SCENE.spots.map(spot => spot.id))
    const spine = buttons.find(button => button.dataset['spot'] === 'pin-spine')!
    const spineName = CHART_ROOM_SCENE.spots.find(spot => spot.id === 'pin-spine')!.name
    expect(spine.getAttribute('aria-label')).toBe(`${spineName} · ${SEATED['pin-spine']}`)
    const tidewater = buttons.find(button => button.dataset['spot'] === 'pin-tidewater')!
    expect(tidewater.getAttribute('aria-label')).toBe(CHART_ROOM_SCENE.spots.find(spot => spot.id === 'pin-tidewater')!.name)
    // A roving tabindex: exactly one spot takes Tab, the first in reading order.
    expect(buttons.filter(button => button.tabIndex === 0).map(button => button.dataset['spot'])).toEqual(['painting'])
    expect(host.querySelectorAll('[aria-live="polite"]')).toHaveLength(1)
    // The view carries its own styles: corners stay small and the focus ring survives forced colours.
    for (const [, value] of SCENE_VIEW_CSS.matchAll(/border-radius:([^;}]+)/g)) {
      expect(value === '50%' || parseFloat(value!) <= 4).toBe(true)
    }
    expect(SCENE_VIEW_CSS).toContain('forced-colors')
    runtime.dispose()
  })

  it('arrows move the highlight and the focus in reading order, wrapping, and left goes back', () => {
    const { runtime } = open()
    runtime.show({ from: 'above', seat: {} as never, arrive: '' } as never)
    const seen: string[] = []
    for (let i = 0; i < READING.length + 1; i++) {
      press(runtime, RIGHT)
      seen.push(runtime.view!.highlighted!)
      expect(focusedSpot()).toBe(runtime.view!.highlighted)
      expect(runtime.view!.buttons.filter(button => button.tabIndex === 0)).toHaveLength(1)
    }
    expect(seen).toEqual([...READING, READING[0]])
    press(runtime, LEFT)
    expect(runtime.view!.highlighted).toBe(READING.at(-1))
    expect(runtime.view!.spoken).toBe(CHART_ROOM_SCENE.spots.find(spot => spot.id === READING.at(-1))!.name)
    runtime.dispose()
  })

  it('a held arrow repeats after 0.4 s, then every 0.18 s', () => {
    const { runtime } = open()
    expect([SCENE_REPEAT_AFTER, SCENE_REPEAT_EVERY]).toEqual([0.4, 0.18])
    runtime.update(0.01, RIGHT)
    expect(runtime.view!.highlighted).toBe(READING[0])
    runtime.update(0.35, RIGHT)
    expect(runtime.view!.highlighted).toBe(READING[0])
    runtime.update(0.06, RIGHT)
    expect(runtime.view!.highlighted).toBe(READING[1])
    runtime.update(0.17, RIGHT)
    expect(runtime.view!.highlighted).toBe(READING[1])
    runtime.update(0.02, RIGHT)
    expect(runtime.view!.highlighted).toBe(READING[2])
    runtime.dispose()
  })

  it('E on a spot with a place behind it goes in exactly once', () => {
    const { runtime, calls } = open()
    runtime.view!.highlightSpot('pin-spine', true)
    runtime.interact()
    runtime.interact()
    expect(runtime.key(' ', true, false)).toBe(true)
    expect(calls.enter).toEqual(['pin-spine'])
    // Shown again, a choice can be made again.
    runtime.hide()
    runtime.show({ from: 'below', via: `${PLACE}/pin-spine` } as never)
    runtime.interact()
    expect(calls.enter).toEqual(['pin-spine', 'pin-spine'])
    runtime.dispose()
  })

  it('a spot with nothing behind it says its words, is found, and never goes in', () => {
    const { runtime, calls } = open()
    const tidewater = CHART_ROOM_SCENE.spots.find(spot => spot.id === 'pin-tidewater')!
    expect(tidewater.say).toBeTruthy()
    runtime.view!.highlightSpot('pin-tidewater', true)
    runtime.interact()
    expect(calls.enter).toEqual([])
    expect(calls.found).toEqual(['pin-tidewater'])
    expect(runtime.view!.spoken).toBe(tidewater.say)
    expect(runtime.view!.labelText).toBe(tidewater.say)
    runtime.update(2.5, NONE)
    expect(runtime.view!.labelText).toBe(tidewater.name)
    // A spot with no words of its own still answers.
    const silent = CHART_ROOM_SCENE.spots.find(spot => !SEATED[spot.id] && !spot.say)
    if (silent) {
      runtime.view!.highlightSpot(silent.id, true)
      runtime.interact()
      expect(runtime.view!.spoken).toBe(SCENE_NOTHING_YET)
    }
    runtime.dispose()
  })

  it('leaves Escape, Tab and every other key to the shell', () => {
    const { runtime } = open()
    for (const key of ['Escape', 'Tab', 'q', 'Enter']) expect(runtime.key(key, true, false)).toBe(false)
    expect(runtime.key(' ', false, false)).toBe(false)
    runtime.dispose()
  })

  it('coming back out lands focus on the spot you took, and the veil zooms from it', () => {
    const { runtime } = open()
    runtime.show({ from: 'below', via: `${PLACE}/pin-wayfarer` } as never)
    expect(runtime.view!.highlighted).toBe('pin-wayfarer')
    expect(focusedSpot()).toBe('pin-wayfarer')
    const anchor = runtime.anchor('pin-wayfarer')!
    expect(runtime.arriveLeg('out')!.origin).toEqual([anchor.x, anchor.y])
    // From above nothing is in reach and the scene itself holds focus.
    runtime.show({ from: 'above', seat: {} as never, arrive: '' } as never)
    expect(runtime.view!.highlighted).toBeNull()
    expect((document.activeElement as HTMLElement).classList.contains('sol-scene')).toBe(true)
    runtime.dispose()
  })

  it('a click goes in; a touch held for 450 ms only says the name', () => {
    vi.useFakeTimers()
    const { runtime, calls } = open()
    const button = (id: string): HTMLButtonElement => runtime.view!.buttons.find(candidate => candidate.dataset['spot'] === id)!
    const down = Object.assign(new Event('pointerdown'), { pointerType: 'touch' })
    button('pin-whisperwood').dispatchEvent(down)
    vi.advanceTimersByTime(SCENE_HOLD_MS)
    button('pin-whisperwood').dispatchEvent(new Event('pointerup'))
    button('pin-whisperwood').click()
    expect(calls.enter).toEqual([])
    expect(runtime.view!.highlighted).toBe('pin-whisperwood')
    expect(runtime.view!.spoken).toContain(SEATED['pin-whisperwood'])
    // A short touch, or a mouse, goes in.
    button('pin-whisperwood').dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch' }))
    vi.advanceTimersByTime(SCENE_HOLD_MS - 200)
    button('pin-whisperwood').dispatchEvent(new Event('pointerup'))
    button('pin-whisperwood').click()
    expect(calls.enter).toEqual(['pin-whisperwood'])
    runtime.dispose()
  })

  it('a hold that ends with no click does not swallow the next tap', () => {
    vi.useFakeTimers()
    const { runtime, calls } = open()
    const button = runtime.view!.buttons.find(candidate => candidate.dataset['spot'] === 'pin-whisperwood')!
    const touch = (): Event => Object.assign(new Event('pointerdown'), { pointerType: 'touch' })
    // Held past the hold, then the finger slides off: no click follows.
    button.dispatchEvent(touch())
    vi.advanceTimersByTime(SCENE_HOLD_MS)
    button.dispatchEvent(new Event('pointercancel'))
    expect(calls.enter).toEqual([])
    // The next short tap goes in, exactly once.
    button.dispatchEvent(touch())
    vi.advanceTimersByTime(100)
    button.dispatchEvent(new Event('pointerup'))
    button.click()
    expect(calls.enter).toEqual(['pin-whisperwood'])
    runtime.dispose()
  })

  it('a hold that ends with no click is forgotten soon after, even with no new press', () => {
    vi.useFakeTimers()
    const { runtime, calls } = open()
    const button = runtime.view!.buttons.find(candidate => candidate.dataset['spot'] === 'pin-wayfarer')!
    button.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch' }))
    vi.advanceTimersByTime(SCENE_HOLD_MS)
    button.dispatchEvent(new Event('pointerup'))
    vi.advanceTimersByTime(1000)
    // A click with no press before it (the keyboard on a focused button).
    button.click()
    expect(calls.enter).toEqual(['pin-wayfarer'])
    runtime.dispose()
  })

  it('lets its painted pictures go when it is disposed', () => {
    const calls: Calls = { enter: [], found: [] }
    const host = document.createElement('div')
    document.body.append(host)
    const pictures = new ScenePictureCache(() => null)
    const forget = vi.spyOn(pictures, 'forget')
    const runtime = new SceneRuntime(host, fakeShell(calls), PLACE, { pictures, stillness: () => true })
    expect(forget).not.toHaveBeenCalled()
    runtime.dispose()
    expect(forget).toHaveBeenCalledWith(PLACE)
  })

  it('after a resume, coming back out zooms from the spot in reach at the save', () => {
    const first = open()
    first.runtime.view!.highlightSpot('pin-wayfarer', false)
    const facts = JSON.parse(JSON.stringify(first.runtime.exportFacts()))
    const second = open()
    second.runtime.restoreFacts(facts)
    // The overlay asks for the arrival leg before it shows the scene.
    const anchor = second.runtime.anchor('pin-wayfarer')!
    expect(second.runtime.arriveLeg('out')!.origin).toEqual([anchor.x, anchor.y])
    first.runtime.dispose()
    second.runtime.dispose()
  })

  it('keeps the spot in reach across a save, and refuses anything else', () => {
    const first = open()
    first.runtime.view!.highlightSpot('pin-tidewater', false)
    const facts = JSON.parse(JSON.stringify(first.runtime.exportFacts()))
    expect(facts).toEqual({ version: 1, focus: 'pin-tidewater' })
    const second = open()
    second.runtime.restoreFacts(facts)
    expect(second.runtime.view!.highlighted).toBe('pin-tidewater')
    for (const junk of [null, 7, [], { version: 2, focus: 'pin-spine' }, { version: 1, focus: 'nowhere' }, { version: 1, focus: 3 }, { version: 1, focus: 'pin-spine', more: 1 }, { version: 1 }]) {
      second.runtime.restoreFacts(junk)
      expect(second.runtime.view!.highlighted).toBe('pin-tidewater')
    }
    second.runtime.restoreFacts({ version: 1, focus: null })
    expect(second.runtime.view!.highlighted).toBeNull()
    first.runtime.dispose()
    second.runtime.dispose()
  })

  it('every spot is at least 24 by 24 CSS pixels to touch on a 375 px phone', () => {
    const { runtime } = open()
    runtime.view!.layout(375, 667)
    for (const spot of CHART_ROOM_SCENE.spots) {
      const box = runtime.view!.hitBox(spot.id)!
      expect(box.width).toBeGreaterThanOrEqual(SPOT_HIT_MIN)
      expect(box.height).toBeGreaterThanOrEqual(SPOT_HIT_MIN)
    }
    expect(SPOT_HIT_MIN).toBe(24)
    // The letterbox: the picture is 375 wide and centred down the view.
    const anchor = runtime.anchor('painting')!
    expect(anchor.y).toBeGreaterThan(0.3)
    runtime.dispose()
  })

  it('no spot covers another on a phone or a short landscape screen, in any built-in scene', () => {
    const overlap = (a: { left: number; top: number; width: number; height: number }, b: typeof a): boolean =>
      a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height
    for (const scene of SCENES) {
      const { runtime } = open(scene.id)
      for (const [width, height] of [[375, 667], [320, 568], [667, 375]] as const) {
        runtime.view!.layout(width, height)
        const boxes = scene.spots.map(spot => ({ id: spot.id, box: runtime.view!.hitBox(spot.id)! }))
        for (const { id, box } of boxes) {
          expect(box.width, `${scene.id}/${id} at ${width}x${height}`).toBeGreaterThanOrEqual(SPOT_HIT_MIN)
          expect(box.height, `${scene.id}/${id} at ${width}x${height}`).toBeGreaterThanOrEqual(SPOT_HIT_MIN)
        }
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            expect(overlap(boxes[i]!.box, boxes[j]!.box), `${scene.id}: ${boxes[i]!.id} and ${boxes[j]!.id} at ${width}x${height}`).toBe(false)
          }
        }
      }
      runtime.dispose()
    }
  })

  it('a scene the game does not hold says so and stays shut', () => {
    const { runtime, host } = open('no-such-scene')
    expect(runtime.prepare({} as never, () => false)).toBe(SCENE_NOT_PAINTED)
    expect(runtime.canResume()).toBe(false)
    expect(host.querySelector('section.sol-scene')).toBeNull()
    expect(runtime.key(' ', true, false)).toBe(false)
    expect(open().runtime.prepare({} as never, () => false)).toBe(true)
  })
})
