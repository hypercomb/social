// @vitest-environment jsdom
//
// The living world's pictures: every word a member may carry has a drawing,
// the lists that say what moves and what gives light agree with the drawings,
// and the hour and the weather leave the canvas as they found it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ACTIVITIES, PROP_LOOKS, WEATHERS, type Activity } from '../places/living-world.js'
import { installCanvasRecorder, recordingContext, type CanvasRecorder, type RecordedCall, type RecordingContext } from './canvas-recorder.test.js'
import type { IslandCamera } from './island-paint.js'
import { LIVE_ACTIVITIES, LIVE_PROPS, PROP_LIGHT, drawDial, drawProp, drawTool, paintSky, type PropState, type Sky, type SkyLight } from './living-paint.js'

const FRAMES = [0, 1, 2, 3] as const
const FACINGS = ['up', 'down', 'left', 'right'] as const
/** Activities with nothing in the hands. A new activity needs a tool or a line here. */
const EMPTY_HANDED: readonly Activity[] = ['idle', 'walking']
const PAINTS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'drawImage'])

let recorder: CanvasRecorder
beforeEach(() => { recorder = installCanvasRecorder() })
afterEach(() => { recorder.restore(); vi.restoreAllMocks() })

const paints = (calls: readonly RecordedCall[]): number => calls.filter(call => PAINTS.has(call.name)).length

/** A coordinate that is not a number draws nothing and says nothing, so look for it. */
function expectFinite(calls: readonly RecordedCall[], what: string): void {
  for (const call of calls) for (const arg of call.args) {
    if (typeof arg === 'number') expect(Number.isFinite(arg), `${what}: ${call.name}(${call.args.join(', ')})`).toBe(true)
    if (typeof arg === 'string') expect(arg, `${what}: ${call.name}`).not.toMatch(/NaN|undefined|Infinity/)
  }
}

function expectBalanced(drawn: RecordingContext, what: string): void {
  let depth = 0
  for (const call of drawn.calls) {
    if (call.name === 'save') depth++
    if (call.name === 'restore') depth--
    expect(depth, what).toBeGreaterThanOrEqual(0)
  }
  expect(depth, what).toBe(0)
}

/** The prop's own strokes, without its shadow and its outline: the first
 *  sheet the painter asks for is the one the figure is drawn on. */
function propCalls(look: typeof PROP_LOOKS[number], state: PropState): RecordedCall[] {
  recorder.restore()
  recorder = installCanvasRecorder()
  drawProp(recordingContext(72, 72).ctx, look, state)
  return recorder.made[0]!.calls
}

function tool(doing: Activity, facing: typeof FACINGS[number], frame: number): RecordingContext {
  const drawn = recordingContext(128, 96)
  drawTool(drawn.ctx, doing, facing, frame)
  return drawn
}

describe('what a place builds', () => {
  it.each(PROP_LOOKS)('draws the %s, lit and unlit, on every frame', look => {
    for (const lit of [false, true]) for (const frame of FRAMES) {
      const calls = propCalls(look, { lit, frame })
      const what = `${look} lit=${lit} frame=${frame}`
      expect(calls.filter(call => call.name === 'fill' || call.name === 'stroke').length, what).toBeGreaterThan(0)
      expectFinite(calls, what)
    }
  })

  it('redraws exactly the looks whose picture changes with the lamp or the frame', () => {
    const changing = PROP_LOOKS.filter(look => {
      const pictures = [false, true].flatMap(lit => FRAMES.map(frame => JSON.stringify(propCalls(look, { lit, frame }))))
      return new Set(pictures).size > 1
    })
    expect([...LIVE_PROPS].sort()).toEqual([...changing].sort())
  })

  it('gives light only from looks that exist, each with a real reach', () => {
    for (const [look, radius] of Object.entries(PROP_LIGHT)) {
      expect(PROP_LOOKS, look).toContain(look)
      expect(Number.isFinite(radius) && radius > 0, look).toBe(true)
    }
  })
})

describe('what people carry', () => {
  it.each(ACTIVITIES)('draws the tool for %s, facing every way, on every frame', doing => {
    for (const facing of FACINGS) for (const frame of FRAMES) {
      const drawn = tool(doing, facing, frame), what = `${doing} ${facing} ${frame}`
      if (EMPTY_HANDED.includes(doing)) expect(paints(drawn.calls), what).toBe(0)
      else expect(paints(drawn.calls), what).toBeGreaterThan(0)
      expectFinite(drawn.calls, what)
      expectBalanced(drawn, what)
    }
  })

  it('redraws exactly the activities whose tool moves', () => {
    const moving = ACTIVITIES.filter(doing => new Set(FRAMES.map(frame => JSON.stringify(tool(doing, 'right', frame).calls))).size > 1)
    expect([...LIVE_ACTIVITIES].sort()).toEqual([...moving].sort())
  })
})

const CAMERA: IslandCamera = { x: 40, y: 30, width: 480, height: 320, tile: 32, dpr: 2 }
const LIGHTS: readonly SkyLight[] = [
  { x: 5, y: 5, radius: 4.6, flicker: true }, { x: 9, y: 4, radius: 3, cool: true }, { x: 400, y: 400, radius: 3 },
]
const HOURS = [['noon', 12, 0], ['dusk', 19, 0.5], ['deep night', 0, 1]] as const

function sky(over: Partial<Sky>): RecordingContext {
  const drawn = recordingContext(960, 640)
  paintSky(drawn.ctx, CAMERA, { dark: 0, hour: 12, weather: 'clear', time: 7.3, lights: [], ...over })
  return drawn
}

describe('the hour and the weather', () => {
  for (const weather of WEATHERS) for (const [name, hour, dark] of HOURS) {
    it(`lays ${weather} over ${name} and leaves the canvas as it was`, () => {
      for (const lights of [[], LIGHTS]) for (const meadow of [undefined, () => true]) {
        const drawn = sky({ weather, hour, dark, lights, ...(meadow ? { meadow } : {}) })
        expect(drawn.ctx.globalAlpha).toBe(1)
        expect(drawn.ctx.globalCompositeOperation).toBe('source-over')
        expect(drawn.calls.filter(call => call.name === 'setTransform').at(-1)!.args).toEqual([1, 0, 0, 1, 0, 0])
        expectBalanced(drawn, `${weather} ${name}`)
        expectFinite(drawn.calls, `${weather} ${name}`)
        if (dark || weather !== 'clear') expect(paints(drawn.calls)).toBeGreaterThan(0)
      }
      for (const sheet of recorder.made) expectFinite(sheet.calls, `${weather} ${name} night sheet`)
    })
  }

  it('only clears the canvas on a clear day', () => {
    const drawn = sky({ lights: LIGHTS, meadow: () => true })
    expect(drawn.calls.map(call => call.name)).toEqual(['setTransform', 'clearRect', 'setTransform', 'setTransform'])
    expect(recorder.made).toHaveLength(0)
  })

  it('cuts each light in view out of the night, and none that is out of view', () => {
    sky({ dark: 1, hour: 0, lights: LIGHTS })
    expect(recorder.made[0]!.count('createRadialGradient')).toBe(2)
  })

  it('lets fireflies out over open ground on a clear night only', () => {
    const glows = (over: Partial<Sky>): number => sky({ dark: 1, hour: 0, ...over }).count('createRadialGradient')
    expect(glows({ meadow: () => true })).toBeGreaterThan(0)
    expect(glows({ meadow: () => false })).toBe(0)
    expect(glows({ meadow: () => true, weather: 'rain' })).toBe(0)
  })
})

describe('the dial', () => {
  it.each(WEATHERS)('shows every hour of a %s day', weather => {
    for (let hour = 0; hour < 24; hour++) for (const dark of [0, 0.5, 1]) {
      const drawn = recordingContext(48, 48), what = `${weather} ${hour} dark=${dark}`
      drawDial(drawn.ctx, hour, dark, weather)
      expect(paints(drawn.calls), what).toBeGreaterThan(0)
      expectFinite(drawn.calls, what)
      expectBalanced(drawn, what)
    }
  })
})

describe('a page whose canvases have no drawing context', () => {
  it.each([
    ['gives none', (): null => null],
    ['throws', (): null => { throw new Error('not implemented') }],
  ] as const)('draws what it can when asking for one %s', (_what, answer) => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(answer as never)
    for (const look of PROP_LOOKS) expect(() => drawProp(recordingContext(72, 72).ctx, look, { lit: true, frame: 1 }), look).not.toThrow()
    for (const doing of ACTIVITIES) expect(() => tool(doing, 'left', 1), doing).not.toThrow()
    for (const weather of WEATHERS) {
      expect(() => sky({ weather, dark: 1, hour: 0, lights: LIGHTS, meadow: () => true }), weather).not.toThrow()
      expect(() => drawDial(recordingContext(48, 48).ctx, 0, 1, weather), weather).not.toThrow()
    }
  })
})
