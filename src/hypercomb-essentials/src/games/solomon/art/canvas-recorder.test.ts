// games/solomon/art/canvas-recorder.test.ts
//
// A drawing context with no page behind it, for the art specs: every call
// and every style set is written down, so a spec can ask what was painted
// and in which colours. `installCanvasRecorder` makes every canvas the page
// makes hand out one of these, so the painters' own bakes work too.

import { vi } from 'vitest'

/** One thing done to the context: a method call, or `set:<name>` for a property. */
export interface RecordedCall {
  readonly name: string
  readonly args: readonly unknown[]
}

export interface RecordingContext {
  readonly ctx: CanvasRenderingContext2D
  readonly calls: RecordedCall[]
  /** Every colour set as a fill or stroke style (gradients are not colours). */
  colors(): string[]
  /** How many times a method was called. */
  count(name: string): number
  /** The texts drawn with fillText. */
  texts(): string[]
}

const RETURNS: Record<string, (args: readonly unknown[]) => unknown> = {
  createLinearGradient: () => ({ addColorStop: () => undefined }),
  createRadialGradient: () => ({ addColorStop: () => undefined }),
  createPattern: () => ({}),
  measureText: args => ({ width: String(args[0] ?? '').length * 6 }),
  getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
  isPointInPath: () => false,
  getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  getLineDash: () => [],
}

/** A recording context over a canvas of the given size. */
export function recordingContext(width = 512, height = 384, canvas?: HTMLCanvasElement): RecordingContext {
  const calls: RecordedCall[] = []
  const state: Record<string | symbol, unknown> = {
    canvas: canvas ?? ({ width, height } as unknown as HTMLCanvasElement),
    globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1, font: '10px sans-serif',
    fillStyle: '#000000', strokeStyle: '#000000', textAlign: 'start', textBaseline: 'alphabetic',
  }
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key]
      if (typeof key !== 'string') return undefined
      return (...args: unknown[]) => {
        calls.push({ name: key, args })
        return RETURNS[key]?.(args)
      }
    },
    set(target, key, value) {
      target[key] = value
      if (typeof key === 'string') calls.push({ name: `set:${key}`, args: [value] })
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return {
    ctx,
    calls,
    colors: () => calls
      .filter(c => (c.name === 'set:fillStyle' || c.name === 'set:strokeStyle') && typeof c.args[0] === 'string')
      .map(c => (c.args[0] as string).toLowerCase()),
    count: name => calls.filter(c => c.name === name).length,
    texts: () => calls.filter(c => c.name === 'fillText').map(c => String(c.args[0])),
  }
}

/** What `installCanvasRecorder` hands back: the undo, and every context any
 *  canvas has handed out since. */
export interface CanvasRecorder {
  restore(): void
  readonly made: RecordingContext[]
}

/** Makes every canvas hand out a recording context and a stand-in picture,
 *  and gives the page a `Path2D` if it has none. */
export function installCanvasRecorder(): CanvasRecorder {
  const proto = HTMLCanvasElement.prototype
  const made: RecordingContext[] = []
  const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()
  const getContext = vi.spyOn(proto, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    let ctx = contexts.get(this)
    if (!ctx) {
      const recording = recordingContext(this.width, this.height, this)
      made.push(recording)
      ctx = recording.ctx
      contexts.set(this, ctx)
    }
    return ctx as never
  })
  const toDataURL = vi.spyOn(proto, 'toDataURL').mockImplementation(() => 'data:image/png;base64,AA==')
  const hadPath = 'Path2D' in globalThis
  if (!hadPath) {
    ;(globalThis as Record<string, unknown>)['Path2D'] = class {
      moveTo(): void {} lineTo(): void {} closePath(): void {} rect(): void {} arc(): void {} ellipse(): void {}
      quadraticCurveTo(): void {} bezierCurveTo(): void {} addPath(): void {}
    }
  }
  return {
    made,
    restore: () => {
      getContext.mockRestore()
      toDataURL.mockRestore()
      if (!hadPath) delete (globalThis as Record<string, unknown>)['Path2D']
    },
  }
}
