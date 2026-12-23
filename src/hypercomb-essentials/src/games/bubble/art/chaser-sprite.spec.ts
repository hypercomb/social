// games/bubble/art/chaser-sprite.spec.ts

import { describe, expect, it } from 'vitest'
import type { ChaserState } from '../engine/types.js'
import { drawChaser } from './chaser-sprite.js'

// ── a recording stand-in for the 2D context ──────────────────────────────
// It keeps every call and notes what a real context would reject or a player
// would see as a glitch: a number that is not finite, a negative radius, a
// colour stop outside 0..1, a colour with NaN in it, a restore with no save,
// or state changed outside the sprite's own save and restore. (It lives in
// each spec, not in a shared file: every non-spec file in the folder is
// re-exported by the generated barrel.)

interface Call {
  readonly name: string
  readonly args: readonly unknown[]
}

interface Recording {
  ctx: CanvasRenderingContext2D
  readonly calls: Call[]
  readonly problems: string[]
  /** Every colour given to a gradient stop. */
  readonly stops: string[]
  depth: number
}

const RADIUS_ARGS: Readonly<Record<string, readonly number[]>> = {
  arc: [2], ellipse: [2, 3], arcTo: [4], createRadialGradient: [2, 5],
}
const STATE_CALLS = new Set(['translate', 'rotate', 'scale', 'transform', 'setTransform', 'resetTransform', 'clip', 'setLineDash'])
const DRAW_CALLS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'drawImage'])
const BAD_TEXT = /NaN|undefined|Infinity/

function recording(): Recording {
  const state: Record<string, unknown> = {
    globalAlpha: 1, lineWidth: 1, fillStyle: '#000000', strokeStyle: '#000000', lineCap: 'butt', lineJoin: 'miter',
    miterLimit: 10, lineDashOffset: 0, font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
    globalCompositeOperation: 'source-over',
  }
  const saved: Record<string, unknown>[] = []
  const rec: Recording = { ctx: null as unknown as CanvasRenderingContext2D, calls: [], problems: [], stops: [], depth: 0 }
  const gradient = {
    addColorStop(offset: number, colour: string): void {
      if (!(offset >= 0 && offset <= 1)) rec.problems.push(`colour stop at ${offset}`)
      if (BAD_TEXT.test(colour)) rec.problems.push(`colour stop ${colour}`)
      rec.stops.push(colour)
    },
  }
  const answers: Readonly<Record<string, (...args: unknown[]) => unknown>> = {
    save: () => {
      saved.push({ ...state })
      rec.depth++
    },
    restore: () => {
      const top = saved.pop()
      if (!top) {
        rec.problems.push('restore with no save')
        return
      }
      Object.assign(state, top)
      rec.depth--
    },
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
    measureText: (text: unknown) => ({ width: String(text).length * 6 }),
    getLineDash: () => [],
  }
  rec.ctx = new Proxy({}, {
    get(_target, key) {
      if (typeof key !== 'string') return undefined
      if (key in state) return state[key]
      return (...args: unknown[]) => {
        rec.calls.push({ name: key, args })
        args.forEach((arg, i) => {
          if (typeof arg === 'number' && !Number.isFinite(arg)) rec.problems.push(`${key} argument ${i} is ${arg}`)
          if (Array.isArray(arg) && arg.some(v => !(typeof v === 'number' && Number.isFinite(v) && v >= 0))) {
            rec.problems.push(`${key} given ${JSON.stringify(arg)}`)
          }
        })
        for (const at of RADIUS_ARGS[key] ?? []) {
          const radius = args[at]
          if (typeof radius === 'number' && radius < 0) rec.problems.push(`${key} radius ${radius}`)
        }
        if (STATE_CALLS.has(key) && rec.depth === 0) rec.problems.push(`${key} outside save and restore`)
        return answers[key]?.(...args)
      }
    },
    set(_target, key, value: unknown) {
      if (typeof key !== 'string') return true
      rec.calls.push({ name: `set ${key}`, args: [value] })
      if (rec.depth === 0) rec.problems.push(`${key} set outside save and restore`)
      if (typeof value === 'number') {
        if (!Number.isFinite(value)) rec.problems.push(`${key} = ${value}`)
        else if (key === 'globalAlpha' && (value < 0 || value > 1)) rec.problems.push(`globalAlpha = ${value}`)
        else if (key === 'lineWidth' && value <= 0) rec.problems.push(`lineWidth = ${value}`)
      }
      if (typeof value === 'string' && BAD_TEXT.test(value)) rec.problems.push(`${key} = ${value}`)
      state[key] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return rec
}

/** Draws once on a fresh recording; anything wrong is added to `failures` under `label`. */
function attempt(label: string, failures: string[], draw: (ctx: CanvasRenderingContext2D) => void): Recording {
  const rec = recording()
  try {
    draw(rec.ctx)
  } catch (error) {
    failures.push(`${label}: threw ${String(error)}`)
    return rec
  }
  for (const problem of rec.problems) failures.push(`${label}: ${problem}`)
  if (rec.depth !== 0) failures.push(`${label}: ${rec.depth} save(s) left open`)
  return rec
}

/** Fills and strokes: what the sprite actually paints. */
function paints(rec: Recording): number {
  return rec.calls.filter(call => DRAW_CALLS.has(call.name)).length
}

function expectNoFailures(failures: readonly string[]): void {
  expect(failures.slice(0, 12), `${failures.length} failure(s)`).toEqual([])
}

/** Moments to draw at, a negative one included: the art must never trust the clock. */
const TIMES = [0, 0.41, 1.234, 7.77, 123.456, -2.5]

function smoke(over: Partial<ChaserState> = {}): ChaserState {
  return { id: 6, x: 200, y: 140, vx: 20, vy: 10, age: 3, speed: 40, presence: 1, leaving: false, ...over }
}

function alphas(state: ChaserState): number[] {
  const rec = recording()
  drawChaser(rec.ctx, state, 1)
  return rec.calls.filter(call => call.name === 'set globalAlpha').map(call => call.args[0] as number)
}

describe('drawChaser', () => {
  it('draws the smoke arriving, chasing and leaving, at any speed, without a glitch', () => {
    const failures: string[] = []
    for (const presence of [0.01, 0.3, 0.75, 1, 1.8]) {
      for (const [vx, vy] of [[20, 10], [-30, -10], [0, 0], [0, 400], [0.5, -0.5]] as const) {
        for (const leaving of [false, true]) {
          for (const id of [0, 6, 99999]) {
            for (const time of TIMES) {
              const label = `presence ${presence} v ${vx},${vy}${leaving ? ' leaving' : ''} id ${id} t ${time}`
              const rec = attempt(label, failures, ctx => drawChaser(ctx, smoke({ presence, vx, vy, leaving, id }), time))
              if (paints(rec) === 0) failures.push(`${label}: drew nothing`)
            }
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('draws nothing when it is not there at all', () => {
    for (const presence of [0, -0.5, Number.NaN]) {
      const rec = recording()
      drawChaser(rec.ctx, smoke({ presence }), 1)
      expect(rec.calls).toEqual([])
    }
  })

  it('fades with its presence, and never past full', () => {
    expect(alphas(smoke({ presence: 0.5 }))[0]).toBeCloseTo(0.5)
    expect(alphas(smoke({ presence: 1 }))[0]).toBe(1)
    expect(alphas(smoke({ presence: 3 }))[0]).toBe(1)
  })

  it('leaves wisps behind it as it moves, and churns as time passes', () => {
    const arcs = (state: ChaserState): number => {
      const rec = recording()
      drawChaser(rec.ctx, state, 1)
      return rec.calls.filter(call => call.name === 'arc').length
    }
    expect(arcs(smoke({ vx: 30, vy: 0 }))).toBeGreaterThan(arcs(smoke({ vx: 0, vy: 0 })))
    const at = (time: number): string => {
      const rec = recording()
      drawChaser(rec.ctx, smoke(), time)
      return JSON.stringify(rec.calls)
    }
    expect(at(1)).not.toBe(at(1.2))
  })

  it('watches where it is going', () => {
    const look = (vx: number): string => {
      const rec = recording()
      drawChaser(rec.ctx, smoke({ vx, vy: 0 }), 1)
      return JSON.stringify(rec.calls.filter(call => call.name === 'ellipse'))
    }
    expect(look(30)).not.toBe(look(-30))
  })

  it('stays cheap enough to draw every frame', () => {
    const rec = recording()
    drawChaser(rec.ctx, smoke(), 1)
    expect(paints(rec)).toBeLessThan(30)
    expect(rec.calls.length).toBeLessThan(160)
  })
})
