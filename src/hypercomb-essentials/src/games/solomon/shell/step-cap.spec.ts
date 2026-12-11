// @vitest-environment jsdom
// Every runtime steps its sim on the one fixed clock: whole steps of SIM_DT,
// never more than MAX_STEPS_PER_FRAME in a frame, so a long stall is dropped
// rather than run as a burst.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Engine } from '../engine/engine.js'
import { LabyrinthJourney } from '../places/labyrinth-journey.js'
import { MAX_STEPS_PER_FRAME } from './fixed-step.js'
import { LabyrinthRuntime, type RuntimeShell } from './place-runtimes.js'
import { SolomonOverlay } from './designer-overlay.js'
import type { SolomonTileSurface } from '../hive/tile-surface.js'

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

let time = 0, nextFrame = 0
const pendingFrames = new Map<number, FrameRequestCallback>()
function frame(ms = 50): void {
  time += ms
  const callbacks = [...pendingFrames.values()]
  pendingFrames.clear()
  for (const callback of callbacks) callback(time)
}

beforeEach(() => {
  localStorage.clear()
  time = nextFrame = 0
  pendingFrames.clear()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { pendingFrames.set(++nextFrame, callback); return nextFrame })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pendingFrames.delete(id))
})

afterEach(() => {
  pendingFrames.clear()
  document.body.replaceChildren()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the fixed step in every runtime', () => {
  it('a labyrinth room runs at most the cap a frame, however long the frame', () => {
    const journey = new LabyrinthJourney()
    // Only the journey is asked for here; every other call on the shell is a no-op.
    const shell = new Proxy({ journey: () => journey }, { get: (target, name) => (name in target ? target[name as 'journey'] : () => undefined) }) as unknown as RuntimeShell
    const runtime = new LabyrinthRuntime(document.body.appendChild(document.createElement('div')), shell, () => ({}) as SolomonTileSurface, new Map())
    const update = vi.spyOn(journey, 'update')
    const still = { left: false, right: false, up: false, down: false }
    runtime.update(1, still)
    expect(update).toHaveBeenCalledTimes(MAX_STEPS_PER_FRAME)
    update.mockClear()
    // The stall is dropped, not owed: the next short frame runs as a short frame.
    runtime.update(1 / 60, still)
    expect(update.mock.calls.length).toBeLessThanOrEqual(1)
  })

  /** The designer in a play test, drawing into a context that takes every call and draws nothing. */
  function playTest(): SolomonOverlay {
    const canvasless = (): unknown => new Proxy(function () {}, {
      get: (_target, name) => (name === 'canvas' ? { width: 640, height: 480 } : name === Symbol.toPrimitive ? () => 0 : canvasless()),
      apply: () => canvasless(),
      set: () => true,
    })
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => canvasless() as never)
    const overlay = new SolomonOverlay(() => overlay.unmount())
    overlay.mount()
    overlay.showDesigner()
    frame()
    const test = [...document.querySelectorAll<HTMLButtonElement>('button')].find(candidate => candidate.textContent === '▶ Test')!
    test.click()
    frame()
    return overlay
  }

  it('the designer’s play test waits while its options are open, and starts its clock over after', () => {
    const overlay = playTest()
    const update = vi.spyOn(Engine.prototype, 'update')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.querySelector('.hc-options')).not.toBeNull()
    for (let i = 0; i < 4; i++) frame()
    expect(update).not.toHaveBeenCalled()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true, cancelable: true }))
    expect(document.querySelector('.hc-options')).toBeNull()
    frame()
    frame()
    expect(update.mock.calls.length).toBeGreaterThan(0)
    expect(update.mock.calls.length).toBeLessThanOrEqual(4)
    overlay.unmount()
  })

  it('the designer’s play test runs at most the cap a frame after a stall', () => {
    const overlay = playTest()
    const update = vi.spyOn(Engine.prototype, 'update')
    frame(2000)
    expect(update).toHaveBeenCalledTimes(MAX_STEPS_PER_FRAME)
    overlay.unmount()
  })
})
