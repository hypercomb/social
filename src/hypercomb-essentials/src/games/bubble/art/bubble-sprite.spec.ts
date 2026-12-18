// games/bubble/art/bubble-sprite.spec.ts

import { describe, expect, it } from 'vitest'
import { BUBBLE_FLASH, ESCAPE_ALARM, ESCAPE_TIME, ESCAPE_WARN, GIANT_HORNET_ESCAPE_TIME, LETTER_WORD, POP_TIME } from '../engine/constants.js'
import type { BubbleCargo, BubblePhase, BubbleState } from '../engine/types.js'
import { drawBubble, drawBubbleShell, napMarksOf } from './bubble-sprite.js'
import { SCENE_INK } from './palette.js'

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

const PHASES: readonly BubblePhase[] = ['shot', 'float', 'popping']
const CARGOES: readonly BubbleCargo[] = [
  { type: 'empty' },
  { type: 'enemy', enemyId: 4 },
  ...Array.from({ length: LETTER_WORD.length }, (_, letter) => ({ type: 'letter', letter }) as const),
  { type: 'letter', letter: 99 },
  { type: 'letter', letter: -1 },
  { type: 'special', special: 'stinger' },
  { type: 'special', special: 'honey' },
  { type: 'special', special: 'pollen' },
]
const VELOCITIES: readonly (readonly [number, number])[] = [[0, -30], [360, 0], [-360, 0], [0, 0], [120, -400]]

/** The film tints, as they appear in the gradient's colour stops. */
const HONEY = '255, 186, 36'
const ORANGE = '255, 112, 18'
const RED = '235, 36, 36'
const FLASHING = '255, 128, 226'

function bubble(over: Partial<BubbleState> = {}): BubbleState {
  return {
    id: 3, x: 120, y: 90, vx: 0, vy: -30, phase: 'float', phaseTime: 1, age: 2, life: 14, owner: 0,
    cargo: { type: 'empty' }, trapped: 0, escapeAt: ESCAPE_TIME, chainId: 0, poppedBy: -1, popDelay: 0, shotSpeed: 360,
    shotTime: 0.36, shotAngle: 0, bossShot: false, squash: 0, rising: false, trapHold: 1, ...over,
  }
}

function stopsOf(state: BubbleState): string {
  const rec = recording()
  drawBubble(rec.ctx, state, 1)
  return rec.stops.join(' | ')
}

describe('drawBubble', () => {
  it('draws every phase and cargo, at any speed, without a glitch', () => {
    const failures: string[] = []
    for (const phase of PHASES) {
      for (const cargo of CARGOES) {
        for (const [vx, vy] of VELOCITIES) {
          for (const bossShot of [false, true]) {
            for (const time of [0, 1.234, 77.7, -2.5]) {
              const label = `${phase} ${JSON.stringify(cargo)} v ${vx},${vy}${bossShot ? ' boss' : ''} t ${time}`
              const rec = attempt(label, failures, ctx => drawBubble(ctx, bubble({ phase, cargo, vx, vy, bossShot, age: 0.05 }), time))
              if (paints(rec) === 0) failures.push(`${label}: drew nothing`)
            }
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('draws a trapped pest\'s bubble at every stage of its escape, squashed or not', () => {
    const failures: string[] = []
    for (const trapped of [0, ESCAPE_WARN - 0.01, ESCAPE_WARN + 0.1, ESCAPE_ALARM + 0.1, ESCAPE_TIME, ESCAPE_TIME + 3]) {
      for (const squash of [0, 0.4, 1, 1.7]) {
        for (const phase of ['shot', 'float'] as const) {
          for (const time of TIMES) {
            attempt(`trapped ${trapped} squash ${squash} ${phase} t ${time}`, failures, ctx =>
              drawBubble(ctx, bubble({ cargo: { type: 'enemy', enemyId: 1 }, trapped, squash, phase, age: 9, life: 10 }), time))
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('draws a bubble at every point of its life, and as it bursts', () => {
    const failures: string[] = []
    for (const cargo of CARGOES) {
      for (const age of [0, 0.03, 0.09, 1, 14 - BUBBLE_FLASH, 12, 12.2, 13.5, 13.97, 14, 20]) {
        attempt(`${JSON.stringify(cargo)} age ${age}`, failures, ctx => drawBubble(ctx, bubble({ cargo, age, life: 14 }), 3))
      }
      for (const phaseTime of [0, POP_TIME * 0.3, POP_TIME * 0.7, POP_TIME, POP_TIME * 3]) {
        const rec = attempt(`${JSON.stringify(cargo)} popping ${phaseTime}`, failures, ctx => drawBubble(ctx, bubble({ cargo, phase: 'popping', phaseTime }), 3))
        if (phaseTime < POP_TIME && paints(rec) === 0) failures.push(`${JSON.stringify(cargo)} popping ${phaseTime}: drew nothing`)
      }
    }
    expectNoFailures(failures)
  })

  it('bursts into droplets, with no film left', () => {
    const rec = recording()
    drawBubble(rec.ctx, bubble({ phase: 'popping', phaseTime: POP_TIME * 0.4 }), 1)
    expect(paints(rec)).toBeGreaterThan(0)
    expect(rec.calls.some(call => call.name === 'createRadialGradient')).toBe(false)
  })

  it('makes each film tint once per context, not once per frame', () => {
    const rec = recording()
    for (let i = 0; i < 60; i++) drawBubble(rec.ctx, bubble({ id: i, x: i * 10 }), i / 60)
    expect(rec.calls.filter(call => call.name === 'createRadialGradient')).toHaveLength(1)
    expect(rec.problems).toEqual([])
    expect(rec.depth).toBe(0)
  })

  it('is honey, and darkens to orange, then red, as a trapped pest nears escape', () => {
    const trappedFor = (trapped: number): string => stopsOf(bubble({ cargo: { type: 'enemy', enemyId: 1 }, trapped }))
    expect(stopsOf(bubble())).toContain(HONEY)
    expect(trappedFor(1)).toContain(HONEY)
    expect(trappedFor(ESCAPE_WARN + 0.1)).toContain(ORANGE)
    expect(trappedFor(ESCAPE_ALARM + 0.1)).toContain(RED)
  })

  it('flashes near the end of its life, but never while it holds a pest', () => {
    expect(stopsOf(bubble({ cargo: { type: 'letter', letter: 0 }, age: 12, life: 14 }))).toContain(FLASHING)
    expect(stopsOf(bubble({ cargo: { type: 'letter', letter: 0 }, age: 11.8, life: 14 }))).not.toContain(FLASHING)
    expect(stopsOf(bubble({ age: 2, life: 14 }))).not.toContain(FLASHING)
    expect(stopsOf(bubble({ cargo: { type: 'enemy', enemyId: 1 }, trapped: 1, age: 12, life: 14 }))).not.toContain(FLASHING)
    // On and off: some moments of the last seconds flash and some do not.
    const moments = Array.from({ length: 25 }, (_, i) => stopsOf(bubble({ age: 14 - BUBBLE_FLASH + i * 0.1, life: 14 })).includes(FLASHING))
    expect(moments).toContain(true)
    expect(moments).toContain(false)
  })

  it('trembles when a trapped pest is about to break out', () => {
    const moves = (trapped: number): number => {
      const rec = recording()
      drawBubble(rec.ctx, bubble({ cargo: { type: 'enemy', enemyId: 1 }, trapped }), 1)
      return rec.calls.filter(call => call.name === 'translate').length
    }
    expect(moves(ESCAPE_ALARM + 0.3)).toBeGreaterThan(moves(1))
  })

  it('warns at the same share of a shorter escape: a giant hornet goes orange and red sooner', () => {
    const escapeAt = GIANT_HORNET_ESCAPE_TIME
    const warn = (ESCAPE_WARN / ESCAPE_TIME) * escapeAt
    const alarm = (ESCAPE_ALARM / ESCAPE_TIME) * escapeAt
    expect(alarm).toBeLessThan(ESCAPE_WARN)
    const hornet = (trapped: number): BubbleState => bubble({ cargo: { type: 'enemy', enemyId: 1 }, trapped, escapeAt })
    expect(stopsOf(hornet(warn - 0.1))).toContain(HONEY)
    expect(stopsOf(hornet(warn + 0.1))).toContain(ORANGE)
    expect(stopsOf(hornet(alarm + 0.1))).toContain(RED)
    const moves = (state: BubbleState): number => {
      const rec = recording()
      drawBubble(rec.ctx, state, 1)
      return rec.calls.filter(call => call.name === 'translate').length
    }
    expect(moves(hornet(alarm + 0.1))).toBeGreaterThan(moves(hornet(warn + 0.1)))
  })

  it('reads an escape time that is not a time as the plain one', () => {
    const failures: string[] = []
    for (const escapeAt of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
      for (const trapped of [0, ESCAPE_WARN + 0.1, ESCAPE_ALARM + 0.1, ESCAPE_TIME + 2]) {
        attempt(`escapeAt ${escapeAt} trapped ${trapped}`, failures, ctx =>
          drawBubble(ctx, bubble({ cargo: { type: 'enemy', enemyId: 1 }, trapped, escapeAt }), 1.5))
      }
    }
    expectNoFailures(failures)
    expect(stopsOf(bubble({ cargo: { type: 'enemy', enemyId: 1 }, trapped: ESCAPE_ALARM + 0.1, escapeAt: 0 }))).toContain(RED)
  })

  it('draws the letters of the word as strokes, and anything else as text', () => {
    for (let letter = 0; letter < LETTER_WORD.length; letter++) {
      const rec = recording()
      drawBubble(rec.ctx, bubble({ cargo: { type: 'letter', letter } }), 1)
      expect(rec.calls.some(call => call.name === 'fillText'), `letter ${letter}`).toBe(false)
    }
    const rec = recording()
    drawBubble(rec.ctx, bubble({ cargo: { type: 'letter', letter: 42 } }), 1)
    expect(rec.calls.find(call => call.name === 'fillText')?.args[0]).toBe('?')
  })

  it('gives every cargo its own look', () => {
    // A pest's bubble is left out: the pest inside is drawEnemy's to draw.
    const shown = CARGOES.filter(cargo => cargo.type !== 'enemy' && !(cargo.type === 'letter' && !LETTER_WORD[cargo.letter]))
    const looks = shown.map(cargo => {
      const rec = recording()
      drawBubble(rec.ctx, bubble({ cargo }), 1)
      return JSON.stringify(rec.calls)
    })
    expect(new Set(looks).size).toBe(looks.length)
  })

  it('carries a small amber-and-black stinger in a stinger bubble, and no lightning', () => {
    const rec = recording()
    drawBubble(rec.ctx, bubble({ cargo: { type: 'special', special: 'stinger' } }), 1)
    const fills = rec.calls.filter(call => call.name === 'set fillStyle').map(call => call.args[0])
    expect(fills).toEqual(expect.arrayContaining(['#ffb21e', '#24150b']))
    // The old bolt's yellow is gone.
    expect(fills).not.toContain('#ffe85a')
    // Every point of it stays well inside the bubble.
    const points = rec.calls.filter(call => call.name === 'moveTo' || call.name === 'lineTo' || call.name === 'quadraticCurveTo')
      .flatMap(call => call.args as number[])
    expect(points.length).toBeGreaterThan(8)
    expect(Math.max(...points.map(Math.abs))).toBeLessThan(8)
  })

  it('stays cheap enough for a screen full of bubbles', () => {
    const rec = recording()
    drawBubble(rec.ctx, bubble({ cargo: { type: 'letter', letter: 2 } }), 1)
    expect(paints(rec)).toBeLessThan(30)
    expect(rec.calls.length).toBeLessThan(200)
  })
})

describe('drawBubbleShell', () => {
  it('draws a shell of any real size', () => {
    const failures: string[] = []
    for (const radius of [1, 5, 13, 18.2, 40]) {
      for (const time of TIMES) {
        const rec = attempt(`shell ${radius} t ${time}`, failures, ctx => drawBubbleShell(ctx, 50, 60, radius, time))
        if (paints(rec) === 0) failures.push(`shell ${radius}: drew nothing`)
      }
    }
    expectNoFailures(failures)
  })

  it('draws nothing for a radius that is not a radius', () => {
    for (const radius of [0, -3, Number.NaN]) {
      const rec = recording()
      drawBubbleShell(rec.ctx, 10, 10, radius, 1)
      expect(rec.calls).toEqual([])
    }
  })
})

// ── a plain pest's warnings ──────────────────────────────────────────────

/** Folds text into a running checksum (FNV-1a, 32 bits): pins a look without keeping it. */
function fold(hash: number, text: string): number {
  let h = hash
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

describe('a bubble that escapes at ESCAPE_TIME', () => {
  it('draws exactly as before, at every stage of the escape', () => {
    let hash = 2166136261
    const trappedFor = [0, 3, ESCAPE_WARN - 0.01, ESCAPE_WARN, ESCAPE_WARN + 0.01, ESCAPE_ALARM - 0.01, ESCAPE_ALARM, ESCAPE_ALARM + 0.01, 8.5, ESCAPE_TIME, ESCAPE_TIME + 1]
    for (const trapped of trappedFor) {
      for (const squash of [0, 1]) {
        for (const phase of ['shot', 'float'] as const) {
          for (const time of [0, 1.234]) {
            const rec = recording()
            drawBubble(rec.ctx, bubble({ cargo: { type: 'enemy', enemyId: 1 }, trapped, squash, phase, vx: phase === 'shot' ? 300 : 0 }), time)
            hash = fold(hash, JSON.stringify(rec.calls))
          }
        }
      }
    }
    for (const cargo of CARGOES) {
      for (const phase of PHASES) {
        const rec = recording()
        drawBubble(rec.ctx, bubble({ cargo, phase, age: 12.5, phaseTime: 0.1 }), 2)
        hash = fold(hash, JSON.stringify(rec.calls))
      }
    }
    // Pinned again when the stinger bubble's icon replaced the lightning; every other look is as it was.
    expect(hash.toString(16).padStart(8, '0')).toBe('f3945da1')
  })
})

describe('a hushed bubble (long holds)', () => {
  const pest = (escapeAt: number, trapped: number, over: Partial<BubbleState> = {}): BubbleState =>
    bubble({ cargo: { type: 'enemy', enemyId: 1 }, trapped, escapeAt, ...over })

  it('warns as late as a plain pest: escapeAt 22.5 is honey at 19.4, orange at 19.6, red at 21.6', () => {
    expect(stopsOf(pest(22.5, 19.4))).toContain(HONEY)
    expect(stopsOf(pest(22.5, 19.6))).toContain(ORANGE)
    expect(stopsOf(pest(22.5, 21.4))).toContain(ORANGE)
    expect(stopsOf(pest(22.5, 21.6))).toContain(RED)
  })

  it('an Easy nap of 11.25 goes orange at 8.25, not at 7.5', () => {
    expect(stopsOf(pest(11.25, 7.5))).toContain(HONEY)
    expect(stopsOf(pest(11.25, 8.2))).toContain(HONEY)
    expect(stopsOf(pest(11.25, 8.25))).toContain(ORANGE)
  })

  /** The z's drawn: each through drawSceneText, an outline in SCENE_INK and then the fill. */
  function zs(state: BubbleState): number {
    const rec = recording()
    drawBubble(rec.ctx, state, 1)
    const fills = rec.calls.filter(call => call.name === 'fillText' && call.args[0] === 'z').length
    const strokes = rec.calls.filter(call => call.name === 'strokeText' && call.args[0] === 'z').length
    expect(strokes).toBe(fills)
    const inks = rec.calls.filter((call, i) => call.name === 'strokeText' && call.args[0] === 'z'
      && rec.calls.slice(0, i).reverse().find(earlier => earlier.name === 'set strokeStyle')?.args[0] === SCENE_INK).length
    expect(inks).toBe(strokes)
    return fills
  }

  it('the z clock at trapHold 2.5: 3, then 2 after a third of its orange time, 1 after two thirds, none from orange on', () => {
    const orangeAt = 19.5
    const held = (trapped: number, over: Partial<BubbleState> = {}): BubbleState => pest(22.5, trapped, { trapHold: 2.5, ...over })
    for (const over of [{}, { bossShot: true }]) {
      expect(zs(held(0, over)), 'at 0').toBe(3)
      expect(zs(held(orangeAt / 3 - 0.01, over))).toBe(3)
      expect(zs(held(orangeAt / 3 + 0.01, over))).toBe(2)
      expect(zs(held((2 * orangeAt) / 3 + 0.01, over))).toBe(1)
      expect(zs(held(orangeAt - 0.01, over))).toBe(1)
      expect(zs(held(orangeAt, over))).toBe(0)
      expect(zs(held(21.6, over))).toBe(0)
    }
    expect(napMarksOf(held(0))).toBe(3)
  })

  it('no z at trapHold 1, nor on an empty bubble', () => {
    expect(zs(pest(ESCAPE_TIME, 0, { trapHold: 1 }))).toBe(0)
    expect(zs(bubble({ trapHold: 2.5 }))).toBe(0)
    expect(napMarksOf(bubble({ trapHold: 2.5 }))).toBe(0)
  })
})
