// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  PlaceVeil, VEIL_FADE_MS, VEIL_IRIS_EDGE, VEIL_MS, VEIL_SWAP, VEIL_ZOOM, veilAlpha, veilBlock, veilGridPicture, veilIrisRadius, veilScale,
  type VeilLeg,
} from './place-veil.js'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
  delete (window as { matchMedia?: unknown }).matchMedia
})

/** A 2D context that records what is asked of it. */
function recordingContext(calls: Array<[string, unknown[]]>): CanvasRenderingContext2D {
  const state: Record<string, unknown> = {}
  return new Proxy(state, {
    get(target, key) {
      if (typeof key !== 'string') return undefined
      if (key in target) return target[key]
      return (...args: unknown[]) => {
        calls.push([key, args])
        if (key === 'createRadialGradient') return { addColorStop: (...stop: unknown[]) => calls.push(['addColorStop', stop]) }
        return undefined
      }
    },
    set(target, key, value) { target[key as string] = value; return true },
  }) as unknown as CanvasRenderingContext2D
}

/** Frames run only when the spec says so. */
function manualFrames(): (at: number) => void {
  let next: FrameRequestCallback | null = null
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { next = callback; return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => { next = null })
  return at => { const callback = next; next = null; callback?.(at) }
}

function stillness(wanted: boolean): void {
  (window as { matchMedia?: unknown }).matchMedia = (query: string) => ({ matches: wanted && query.includes('reduce'), media: query })
}

describe('the veil: the one way into any place', () => {
  it('takes about a second: the old place breaks up, the new one resolves, then the veil lifts', () => {
    expect(VEIL_MS).toBe(1000)
    expect(VEIL_SWAP).toBe(0.4)
    expect(veilBlock(0)).toBe(1)
    expect(veilBlock(0.39)).toBe(6)
    expect(veilBlock(0.41)).toBe(6)
    expect(veilBlock(0.81)).toBe(1)
    expect(veilBlock(1)).toBe(1)
    expect(veilAlpha(0)).toBe(1)
    expect(veilAlpha(0.82)).toBe(1)
    expect(veilAlpha(1)).toBe(0)
  })

  it('zooms into the entrance you took, then settles from the one you arrived by', () => {
    const { leave, arrive } = VEIL_ZOOM.in
    expect(veilScale(0, leave, arrive)).toBe(1)
    expect(veilScale(0.39, leave, arrive)).toBeGreaterThan(2.4)
    expect(veilScale(0.4, leave, arrive)).toBe(arrive)
    expect(veilScale(1, leave, arrive)).toBeCloseTo(1, 6)
    // Coming out, the world shrinks back into its entrance before the outer place pulls back.
    const out = VEIL_ZOOM.out
    expect(veilScale(0.39, out.leave, out.arrive)).toBeLessThan(0.5)
    expect(veilScale(0.55, out.leave, out.arrive)).toBeGreaterThan(1)
    expect(veilScale(0.55, out.leave, out.arrive)).toBeLessThan(out.arrive)
  })

  it('paints a block in the colour most of its cells wear, never their average', () => {
    const stone = [200, 200, 200] as const, air = [20, 40, 80] as const
    const picture = veilGridPicture(4, 4, (col, row) => (row === 0 || col === 0 ? stone : air))
    const filled: Array<[string, number, number]> = []
    const ctx = { fillStyle: '', fillRect: (x: number, y: number) => filled.push([String(ctx.fillStyle), x, y]) } as unknown as CanvasRenderingContext2D
    picture.paint(ctx, 2)
    expect(filled).toHaveLength(4)
    // Top-left block: three stone cells, one air cell — stone. Bottom-right: all air.
    expect(filled[0]![0]).toMatch(/^rgb\(2\d\d, 2\d\d, 2\d\d\)$/)
    expect(filled[3]![0]).toMatch(/^rgb\(\d\d?, \d\d, \d\d\)$/)
    // A tie (two and two) goes to the brighter colour.
    const tied = veilGridPicture(2, 2, col => (col === 0 ? stone : air))
    filled.length = 0
    tied.paint(ctx, 2)
    expect(filled[0]![0]).toMatch(/^rgb\(2\d\d/)
  })

  it('without a canvas the swap simply happens', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const host = document.createElement('div')
    document.body.append(host)
    const veil = new PlaceVeil(host)
    expect(host.querySelector('canvas.sol-veil')).not.toBeNull()
    const order: string[] = []
    const leg = { element: host, picture: null, origin: [0.5, 0.5] as const, scale: 2 }
    veil.play({ leave: leg, arrive: leg, onSwap: () => order.push('swap'), onDone: () => order.push('done') })
    expect(order).toEqual(['swap', 'done'])
    expect(veil.playing).toBe(false)
    expect(host.style.transform).toBe('')
    veil.dispose()
    expect(host.querySelector('canvas.sol-veil')).toBeNull()
  })

  it('closes an iris on the entrance while leaving and opens it again while arriving', () => {
    const width = 800, height = 500, widest = Math.hypot(width, height), smallest = 0.08 * Math.min(width, height)
    expect(veilIrisRadius(0, width, height)).toBeCloseTo(widest, 6)
    expect(veilIrisRadius(VEIL_SWAP, width, height)).toBeCloseTo(smallest, 6)
    expect(veilIrisRadius(0.82, width, height)).toBeCloseTo(widest, 6)
    expect(veilIrisRadius(1, width, height)).toBeCloseTo(widest, 6)
    let last = Infinity
    for (let t = 0; t < VEIL_SWAP; t += 0.02) {
      const radius = veilIrisRadius(t, width, height)
      expect(radius).toBeLessThanOrEqual(last)
      last = radius
    }
    last = 0
    for (let t = VEIL_SWAP; t <= 0.82; t += 0.02) {
      const radius = veilIrisRadius(t, width, height)
      expect(radius).toBeGreaterThanOrEqual(last)
      last = radius
    }
    expect(VEIL_IRIS_EDGE).toBe(0.12)
  })

  it('darkens outside the iris on every leg unless the leg sets iris: false', () => {
    const calls: Array<[string, unknown[]]> = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => recordingContext(calls) as never)
    stillness(false)
    const frame = manualFrames()
    const host = document.createElement('div')
    document.body.append(host)
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, x: 0, y: 0, toJSON: () => ({}) })
    const veil = new PlaceVeil(host)
    const gradients = (): unknown[][] => calls.filter(([name]) => name === 'createRadialGradient').map(([, args]) => args)
    const leg = (iris?: boolean): VeilLeg => ({ element: host, picture: null, origin: [0.25, 0.5], scale: 2, ...(iris === undefined ? {} : { iris }) })
    let swaps = 0
    veil.play({ leave: leg(), arrive: leg(), onSwap: () => swaps++ })
    frame(1)
    frame(1 + VEIL_MS * 0.3)
    const [x, y, inner, , , outer] = gradients().at(-1) as number[]
    expect([x, y]).toEqual([100, 150])
    expect(outer).toBeCloseTo(veilIrisRadius(0.3, 400, 300), 6)
    expect(inner).toBeCloseTo(outer! * 0.88, 6)
    expect(calls.some(([name, args]) => name === 'addColorStop' && args[1] === '#060a14')).toBe(true)
    frame(1 + VEIL_MS)
    expect(swaps).toBe(1)
    calls.length = 0
    veil.play({ leave: leg(false), arrive: leg(false), onSwap: () => swaps++ })
    frame(1)
    frame(1 + VEIL_MS * 0.3)
    frame(1 + VEIL_MS * 0.6)
    expect(gradients()).toEqual([])
    veil.dispose()
  })

  it('under reduced motion, cross-fades the place you leave for 240 ms, whole, and swaps once', () => {
    const calls: Array<[string, unknown[]]> = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => recordingContext(calls) as never)
    stillness(true)
    const frame = manualFrames()
    const host = document.createElement('div')
    document.body.append(host)
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, x: 0, y: 0, toJSON: () => ({}) })
    const veil = new PlaceVeil(host)
    const canvas = host.querySelector('canvas.sol-veil') as HTMLCanvasElement
    const painted: number[] = []
    const picture = { cols: 12, rows: 9, paint: (_ctx: CanvasRenderingContext2D, block: number) => painted.push(block) }
    const order: string[] = []
    veil.play({
      leave: { element: host, picture, origin: [0.5, 0.5], scale: 2.6 },
      arrive: { element: host, picture, origin: [0.5, 0.5], scale: 1.2 },
      onSwap: () => order.push('swap'), onDone: () => order.push('done'),
    })
    expect(VEIL_FADE_MS).toBe(240)
    expect(order).toEqual(['swap'])
    expect(painted).toEqual([1])
    expect(canvas.hidden).toBe(false)
    expect(calls.some(([name]) => name === 'createRadialGradient')).toBe(false)
    frame(10)
    frame(10 + VEIL_FADE_MS / 2)
    expect(Number(canvas.style.opacity)).toBeCloseTo(0.5, 6)
    expect(host.style.transform).toBe('')
    expect(painted).toEqual([1])
    frame(10 + VEIL_FADE_MS)
    expect(order).toEqual(['swap', 'done'])
    expect(canvas.hidden).toBe(true)
    expect(canvas.style.opacity).toBe('')
    veil.dispose()
  })
})
