// games/bubble/art/bee-sprite.spec.ts

import { describe, expect, it } from 'vitest'
import { BLOW_POSE_TIME, DEATH_TIME, WING_TIME_OF } from '../engine/constants.js'
import type { PlayerSlot, PlayerState, StagedPerk } from '../engine/types.js'
import { defaultBeeSettings, noPowers, noSkills, plainPerkStages, STAGED_PERKS } from '../engine/types.js'
import { drawBee, drawBeeIcon, STAGE_CHIP_COLOURS } from './bee-sprite.js'
import { BEE_TEXT_COLORS, POWER_GOLD, SCENE_INK } from './palette.js'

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

function bee(over: Partial<PlayerState> = {}, slot: PlayerSlot = 0): PlayerState {
  return {
    slot, body: { x: 40, y: 60, w: 22, h: 26 }, vx: 0, vy: 0, facing: 1, grounded: true, coyote: 0, jumpBuffer: 0,
    phase: 'playing', phaseTime: 1, invulnerable: 0, shield: 0, blowCooldown: 0, blowBuffer: 0, blowPose: 0,
    heldJump: false, heldBlow: false, powers: noPowers(), settings: defaultBeeSettings(), jumpHeld: -1, running: false, flying: false, gliding: false, rainStun: 0, score: 0, lives: 3,
    letters: [false, false, false, false, false], nextExtraLife: 30000, stride: 0, carry: null,
    skills: noSkills(), strideCounted: 0, perkQueue: [], webbed: 0, perkSources: {}, shieldNext: null, shieldFrom: null,
    wing: 1, wingCapacity: WING_TIME_OF[1], honeyScore: 0, perkStages: plainPerkStages(), compass: null, rangeStop: 0, heldRange: false, trophyStep: 0, flourishRest: 0, ...over,
  }
}

/** Everything a bee can be caught doing. */
const SITUATIONS: Readonly<Record<string, Partial<PlayerState>>> = {
  standing: {},
  'walking a': { vx: 90, stride: 3 },
  'walking b': { vx: 90, stride: 9.5 },
  'walking c': { vx: -90, stride: 14.2 },
  'walked far': { vx: 90, stride: 98765.4 },
  'walked backwards': { stride: -7 },
  rising: { vy: -220, grounded: false },
  falling: { vy: 180, grounded: false },
  'falling fast': { vy: 900, grounded: false },
  hovering: { vy: 0, grounded: false },
  blowing: { blowPose: BLOW_POSE_TIME },
  'blowing, nearly done': { blowPose: 0.01 },
  'blowing in the air': { blowPose: BLOW_POSE_TIME / 2, vy: -100, grounded: false },
  'blowing, long pose': { blowPose: BLOW_POSE_TIME * 4 },
  'invulnerable, on': { invulnerable: 1.04 },
  'invulnerable, off': { invulnerable: 1.1 },
  shielded: { shield: 6 },
  'shield running out': { shield: 1.2 },
  'shield, last blink': { shield: 0.03 },
  'shielded and invulnerable': { shield: 3, invulnerable: 2.01 },
  'odd box': { body: { x: 0, y: 0, w: 0, h: 0 } },
  'big box': { body: { x: -20, y: -30, w: 44, h: 52 } },
  'dying, start': { phase: 'dying', phaseTime: 0 },
  'dying, rising': { phase: 'dying', phaseTime: DEATH_TIME * 0.2 },
  'dying, tumbling': { phase: 'dying', phaseTime: DEATH_TIME * 0.5 },
  'dying, fading': { phase: 'dying', phaseTime: DEATH_TIME * 0.9 },
  'dying, overdue': { phase: 'dying', phaseTime: DEATH_TIME + 0.5 },
  'carried, start': { phase: 'carried', phaseTime: 0, carry: { fromX: 40, fromY: 60, toX: 30, toY: 400 } },
  'carried, along': { phase: 'carried', phaseTime: 1.7, carry: { fromX: 40, fromY: 60, toX: 30, toY: 400 } },
  'carried, no route': { phase: 'carried', phaseTime: 0.5 },
}

describe('drawBee', () => {
  it('draws every situation, for both bees and both ways round, without a glitch', () => {
    const failures: string[] = []
    for (const [name, over] of Object.entries(SITUATIONS)) {
      for (const slot of [0, 1] as const) {
        for (const facing of [1, -1] as const) {
          for (const time of TIMES) {
            const rec = attempt(`${name} slot ${slot} facing ${facing} t ${time}`, failures, ctx => drawBee(ctx, bee({ facing, ...over }, slot), time))
            if (paints(rec) === 0 && !name.startsWith('invulnerable')) failures.push(`${name} slot ${slot}: drew nothing`)
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('draws nothing at all for a bee that is out', () => {
    for (const over of [{}, { invulnerable: 2 }, { shield: 4 }, { blowPose: 0.1 }, { phaseTime: 0.3 }]) {
      for (const slot of [0, 1] as const) {
        const rec = recording()
        drawBee(rec.ctx, bee({ phase: 'out', ...over }, slot), 1.5)
        expect(rec.calls).toEqual([])
      }
    }
  })

  it('wraps a carried bee in its own bubble', () => {
    const carried = recording()
    drawBee(carried.ctx, bee({ phase: 'carried', phaseTime: 1 }), 1)
    expect(carried.calls.some(call => call.name === 'createRadialGradient')).toBe(true)
    const playing = recording()
    drawBee(playing.ctx, bee(), 1)
    expect(playing.calls.some(call => call.name === 'createRadialGradient')).toBe(false)
  })

  it('mirrors a bee that faces left', () => {
    const mirrored = (facing: 1 | -1): boolean => {
      const rec = recording()
      drawBee(rec.ctx, bee({ facing }), 1)
      return rec.calls.some(call => call.name === 'scale' && (call.args[0] as number) < 0)
    }
    expect(mirrored(-1)).toBe(true)
    expect(mirrored(1)).toBe(false)
  })

  it('blinks while invulnerable and stays solid otherwise', () => {
    const faded = (invulnerable: number): boolean => {
      const rec = recording()
      drawBee(rec.ctx, bee({ invulnerable }), 1)
      return rec.calls.some(call => call.name === 'set globalAlpha' && (call.args[0] as number) < 0.5)
    }
    const frames = Array.from({ length: 24 }, (_, i) => faded(0.5 + i / 48))
    expect(frames).toContain(true)
    expect(frames).toContain(false)
    expect(faded(0)).toBe(false)
  })

  it('moves: walking, rising, falling and blowing are drawn differently', () => {
    const shape = (over: Partial<PlayerState>): string => {
      const rec = recording()
      drawBee(rec.ctx, bee(over), 1)
      return JSON.stringify(rec.calls)
    }
    const looks = [
      shape({}), shape({ vx: 90, stride: 4.5 }), shape({ vx: 90, stride: 9 }), shape({ vy: -200, grounded: false }),
      shape({ vy: 200, grounded: false }), shape({ blowPose: BLOW_POSE_TIME }), shape({ shield: 5 }),
    ]
    expect(new Set(looks).size).toBe(looks.length)
  })

  it('tells the two bees apart by colour', () => {
    const colours = (slot: PlayerSlot): string => {
      const rec = recording()
      drawBee(rec.ctx, bee({}, slot), 1)
      return rec.calls.filter(call => call.name === 'set fillStyle').map(call => String(call.args[0])).join()
    }
    expect(colours(0)).not.toBe(colours(1))
  })

  it('tumbles while dying and is still drawn at every moment of it', () => {
    const failures: string[] = []
    for (let t = 0; t <= DEATH_TIME + 0.2; t += 0.05) {
      const rec = attempt(`dying ${t.toFixed(2)}`, failures, ctx => drawBee(ctx, bee({ phase: 'dying', phaseTime: t }), t))
      if (paints(rec) === 0) failures.push(`dying ${t.toFixed(2)}: drew nothing`)
      if (!rec.calls.some(call => call.name === 'rotate')) failures.push(`dying ${t.toFixed(2)}: did not tumble`)
    }
    expectNoFailures(failures)
  })

  it('stays cheap enough for a full playfield', () => {
    const rec = recording()
    drawBee(rec.ctx, bee({ stride: 5, shield: 4 }), 1)
    expect(paints(rec)).toBeLessThan(90)
    expect(rec.calls.length).toBeLessThan(700)
  })
})

/** A short checksum of a draw list (FNV-1a, 32 bits), to pin a look without keeping it. */
function checksum(text: string): string {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

/** Every plain situation drawn, both bees, both ways round, at every moment, as one text. */
function plainDrawing(): string {
  const parts: string[] = []
  for (const over of Object.values(SITUATIONS)) {
    for (const slot of [0, 1] as const) {
      for (const facing of [1, -1] as const) {
        for (const time of TIMES) {
          const rec = recording()
          drawBee(rec.ctx, bee({ facing, ...over }, slot), time)
          parts.push(JSON.stringify(rec.calls))
        }
      }
    }
  }
  return parts.join('\n')
}

describe('drawBee with the new moves and perks', () => {
  const shape = (over: Partial<PlayerState>, time = 1): string => {
    const rec = recording()
    drawBee(rec.ctx, bee(over), time)
    return JSON.stringify(rec.calls)
  }
  const withPerk = (perk: 'shoe' | 'wings' | 'umbrella', on = true): Partial<PlayerState> => {
    const settings = defaultBeeSettings()
    settings.switches[perk] = on
    return { powers: { ...noPowers(), [perk]: true }, settings }
  }

  it('draws a plain bee exactly as before: no flag set and no perk held changes nothing', () => {
    expect(checksum(plainDrawing())).toBe('4084488f')
  })

  it('draws every new move and perk, both bees, both ways round, without a glitch', () => {
    const moves: Readonly<Record<string, Partial<PlayerState>>> = {
      running: { running: true, vx: 134, stride: 6 },
      'running in the air': { running: true, vx: 134, vy: -120, grounded: false },
      'running, standing still': { running: true },
      flying: { flying: true, vy: -90, grounded: false },
      'flying and blowing': { flying: true, vy: -90, grounded: false, blowPose: BLOW_POSE_TIME },
      gliding: { gliding: true, vy: 52, grounded: false },
      'gliding, shielded': { gliding: true, vy: 52, grounded: false, shield: 4 },
      shoe: withPerk('shoe'),
      'shoe, running': { ...withPerk('shoe'), running: true, vx: 134, stride: 3 },
      'shoe, carried': { ...withPerk('shoe'), phase: 'carried', phaseTime: 0.5 },
      'shoe, dying': { ...withPerk('shoe'), phase: 'dying', phaseTime: 0.4 },
    }
    const failures: string[] = []
    for (const [name, over] of Object.entries(moves)) {
      for (const slot of [0, 1] as const) {
        for (const facing of [1, -1] as const) {
          for (const time of TIMES) {
            const rec = attempt(`${name} slot ${slot} facing ${facing} t ${time}`, failures, ctx => drawBee(ctx, bee({ facing, ...over }, slot), time))
            if (paints(rec) === 0) failures.push(`${name} slot ${slot}: drew nothing`)
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('leans a running bee forward with lines of speed, only while it moves', () => {
    const walking = shape({ vx: 134, stride: 6 })
    const running = shape({ running: true, vx: 134, stride: 6 })
    expect(running).not.toBe(walking)
    expect(shape({ running: true, vx: 134, vy: -120, grounded: false })).not.toBe(shape({ vx: 134, vy: -120, grounded: false }))
    expect(shape({ running: true })).toBe(shape({}))
    const lean = (over: Partial<PlayerState>): number => {
      const rec = recording()
      drawBee(rec.ctx, bee(over), 1)
      return rec.calls.find(call => call.name === 'rotate')?.args[0] as number
    }
    expect(lean({ running: true, vx: 134, stride: 6 })).toBeGreaterThan(lean({ vx: 134, stride: 6 }))
  })

  it('beats big wings while it flies', () => {
    const wingLengths = (over: Partial<PlayerState>, time = 1): number[] => {
      const rec = recording()
      drawBee(rec.ctx, bee(over), time)
      // A wing's tip is the end point of its first curve, straight out along it.
      return rec.calls.filter(call => call.name === 'bezierCurveTo' && call.args[4] === 0 && (call.args[5] as number) < 0).map(call => -(call.args[5] as number))
    }
    const flying = { flying: true, vy: -90, grounded: false }
    const plain = wingLengths({ vy: -90, grounded: false })
    const big = wingLengths(flying)
    expect(big).toHaveLength(plain.length)
    big.forEach((length, i) => expect(length).toBeGreaterThan(plain[i] * 1.3))
    const turns = (time: number): string => JSON.stringify(recordingOf(flying, time).calls.filter(call => call.name === 'rotate'))
    expect(turns(1)).not.toBe(turns(1.07))
  })

  it('opens the petal parasol over a gliding bee', () => {
    const pink = (over: Partial<PlayerState>): boolean =>
      recordingOf(over, 1).calls.some(call => call.name === 'set fillStyle' && call.args[0] === '#ff8fc8')
    expect(pink({ gliding: true, vy: 52, grounded: false })).toBe(true)
    expect(pink({ vy: 52, grounded: false })).toBe(false)
    expect(pink({ flying: true, vy: -90, grounded: false })).toBe(false)
    expect(shape({ gliding: true, vy: 52, grounded: false })).not.toBe(shape({ flying: true, vy: -90, grounded: false }))
  })

  it('puts red clogs on a bee holding the shoe, unless the shoe is switched off', () => {
    const red = (over: Partial<PlayerState>): boolean =>
      recordingOf(over, 1).calls.some(call => call.name === 'set fillStyle' && call.args[0] === '#d8342c')
    expect(red(withPerk('shoe'))).toBe(true)
    expect(red({ ...withPerk('shoe'), phase: 'carried', phaseTime: 0.5 })).toBe(true)
    expect(red(withPerk('shoe', false))).toBe(false)
    expect(red({})).toBe(false)
    expect(red(withPerk('wings'))).toBe(false)
    // Holding wings or the umbrella changes nothing until the bee flies or glides.
    expect(shape(withPerk('wings'))).toBe(shape({}))
    expect(shape(withPerk('umbrella'))).toBe(shape({}))
  })

  it('stays cheap enough with every perk showing at once', () => {
    const rec = recordingOf({ ...withPerk('shoe'), gliding: true, vy: 52, grounded: false, running: true, vx: 134, shield: 4 }, 1)
    expect(paints(rec)).toBeLessThan(90)
    expect(rec.calls.length).toBeLessThan(700)
  })
})

function recordingOf(over: Partial<PlayerState>, time: number): Recording {
  const rec = recording()
  drawBee(rec.ctx, bee(over), time)
  return rec
}

describe('drawBee as it shoots its stinger', () => {
  const drawing = (over: Partial<PlayerState>, flick?: number, slot: PlayerSlot = 0, time = 1): Recording => {
    const rec = recording()
    drawBee(rec.ctx, bee(over, slot), time, flick)
    return rec
  }
  const shape = (over: Partial<PlayerState>, flick?: number): string => JSON.stringify(drawing(over, flick).calls)
  /** The turn given to the stinger just before it is drawn (0 when it is not turned). */
  const stingerTurn = (rec: Recording): number => {
    const at = rec.calls.findIndex(call => call.name === 'moveTo' && call.args[0] === -9.4 && call.args[1] === -12.4)
    expect(at).toBeGreaterThan(0)
    for (let i = at - 1; i >= Math.max(0, at - 4); i--) if (rec.calls[i].name === 'rotate') return rec.calls[i].args[0] as number
    return 0
  }
  /** The body's lean: the turn about the body's middle, 11 up (0 when it stands straight). */
  const lean = (rec: Recording): number => {
    const calls = rec.calls
    const about = (call: { name: string; args: readonly unknown[] } | undefined, y: number): boolean =>
      call?.name === 'translate' && call.args[0] === 0 && call.args[1] === y
    for (let i = 1; i < calls.length - 1; i++) {
      if (calls[i].name === 'rotate' && about(calls[i - 1], -11) && about(calls[i + 1], 11)) return calls[i].args[0] as number
    }
    return 0
  }
  const PLAYING: Readonly<Record<string, Partial<PlayerState>>> = {
    standing: {},
    walking: { vx: 90, stride: 3 },
    running: { running: true, vx: 134, stride: 6 },
    rising: { vy: -220, grounded: false },
    falling: { vy: 180, grounded: false },
    blowing: { blowPose: BLOW_POSE_TIME },
    flying: { flying: true, vy: -90, grounded: false },
    gliding: { gliding: true, vy: 52, grounded: false },
    shielded: { shield: 6 },
  }

  it('flicks its tail as it fires: tipped nose-down, the stinger swung up, both bees, both ways round', () => {
    for (const [name, over] of Object.entries(PLAYING)) {
      for (const slot of [0, 1] as const) {
        for (const facing of [1, -1] as const) {
          const label = `${name} slot ${slot} facing ${facing}`
          const plain = drawing({ facing, ...over }, undefined, slot)
          const flicked = drawing({ facing, ...over }, 1, slot)
          expect(JSON.stringify(flicked.calls), label).not.toBe(JSON.stringify(plain.calls))
          expect(stingerTurn(plain), label).toBe(0)
          expect(stingerTurn(flicked), label).toBeGreaterThan(0.5)
          expect(lean(flicked), label).toBeGreaterThan(lean(plain) + 0.1)
        }
      }
    }
  })

  it('eases the flick back to rest, and never flicks past a full one', () => {
    const turn = (flick: number): number => stingerTurn(drawing({}, flick))
    expect(turn(0.5)).toBeGreaterThan(0)
    expect(turn(0.5)).toBeLessThan(turn(1))
    expect(turn(0.1)).toBeLessThan(turn(0.5))
    // Pushed out along itself too, the farther the fuller the flick: the last
    // move before the stinger is drawn shifts it back by more.
    const shift = (flick: number): number => {
      const calls = drawing({}, flick).calls
      const at = calls.findIndex(call => call.name === 'moveTo' && call.args[0] === -9.4 && call.args[1] === -12.4)
      for (let i = at - 1; i >= Math.max(0, at - 4); i--) if (calls[i].name === 'translate') return calls[i].args[0] as number
      return Number.NaN
    }
    expect(shift(0.5) - shift(1)).toBeGreaterThan(1)
    expect(shift(0.1) - shift(0.5)).toBeGreaterThan(1)
    expect(shape({}, 0.5)).not.toBe(shape({}, 1))
    expect(shape({}, 5)).toBe(shape({}, 1))
    expect(shape({}, Number.POSITIVE_INFINITY)).toBe(shape({}, 1))
  })

  it('draws exactly as before with no flick, whatever the bee is doing, and never flicks a bee out of play', () => {
    for (const [name, over] of Object.entries(SITUATIONS)) {
      for (const facing of [1, -1] as const) {
        for (const time of [0, 1.234]) {
          const label = `${name} facing ${facing} t ${time}`
          const plain = JSON.stringify(drawing({ facing, ...over }, undefined, 0, time).calls)
          for (const flick of [0, -1, Number.NaN, Number.NEGATIVE_INFINITY]) {
            expect(JSON.stringify(drawing({ facing, ...over }, flick, 0, time).calls), `${label} flick ${flick}`).toBe(plain)
          }
          // Tumbling, riding a bubble home or out: the tail stays as it is.
          if (over.phase !== undefined && over.phase !== 'playing') {
            expect(JSON.stringify(drawing({ facing, ...over }, 1, 0, time).calls), `${label} flick 1`).toBe(plain)
          }
        }
      }
    }
    const out = drawing({ phase: 'out' }, 1)
    expect(out.calls).toEqual([])
  })

  it('draws every flick, every situation, both bees, without a glitch', () => {
    const failures: string[] = []
    for (const [name, over] of Object.entries({ ...SITUATIONS, ...PLAYING })) {
      for (const slot of [0, 1] as const) {
        for (const facing of [1, -1] as const) {
          for (const flick of [1, 0.37, 0.01, 9]) {
            const rec = attempt(`${name} slot ${slot} facing ${facing} flick ${flick}`, failures, ctx => drawBee(ctx, bee({ facing, ...over }, slot), 1.234, flick))
            if (paints(rec) === 0 && !name.startsWith('invulnerable')) failures.push(`${name} slot ${slot} flick ${flick}: drew nothing`)
          }
        }
      }
    }
    expectNoFailures(failures)
  })
})

describe('drawBee as it beats a pest in its wax shield', () => {
  const HALO = '#ffc93a'
  const WARM_WAX = 'rgba(255, 214, 92, 0.5)'
  const drawing = (over: Partial<PlayerState>, flare?: number, slot: PlayerSlot = 0, time = 1): Recording => {
    const rec = recording()
    drawBee(rec.ctx, bee(over, slot), time, 0, flare)
    return rec
  }
  const shape = (over: Partial<PlayerState>, flare?: number): string => JSON.stringify(drawing(over, flare).calls)
  const set = (rec: Recording, property: string, value: unknown): number =>
    rec.calls.findIndex(call => call.name === `set ${property}` && call.args[0] === value)
  /** The halo: how far out it is drawn, and the alpha it is drawn at. */
  const haloOf = (rec: Recording): { radius: number; alpha: number } => {
    const at = set(rec, 'strokeStyle', HALO)
    expect(at).toBeGreaterThan(0)
    let radius = Number.NaN
    let alpha = Number.NaN
    for (let i = at - 1; i >= 0 && (Number.isNaN(radius) || Number.isNaN(alpha)); i--) {
      const call = rec.calls[i]
      if (Number.isNaN(radius) && call.name === 'moveTo') radius = Math.hypot(call.args[0] as number, call.args[1] as number)
      if (Number.isNaN(alpha) && call.name === 'set globalAlpha') alpha = call.args[0] as number
    }
    return { radius, alpha }
  }
  const SHIELDED: Readonly<Record<string, Partial<PlayerState>>> = {
    shielded: { shield: 6 },
    'shield running out': { shield: 1.2 },
    'shielded and invulnerable': { shield: 3, invulnerable: 2.01 },
    'flying, shielded': { flying: true, vy: -90, grounded: false, shield: 4 },
    'gliding, shielded': { gliding: true, vy: 52, grounded: false, shield: 4 },
  }

  it('flares a shield that is up: warmer wax, the whole rim lit and a wax-gold halo, both bees, both ways round', () => {
    for (const [name, over] of Object.entries(SHIELDED)) {
      for (const slot of [0, 1] as const) {
        for (const facing of [1, -1] as const) {
          const label = `${name} slot ${slot} facing ${facing}`
          const plain = drawing({ facing, ...over }, undefined, slot)
          const flared = drawing({ facing, ...over }, 1, slot)
          expect(JSON.stringify(flared.calls), label).not.toBe(JSON.stringify(plain.calls))
          expect(set(plain, 'strokeStyle', HALO), label).toBe(-1)
          expect(set(plain, 'fillStyle', WARM_WAX), label).toBe(-1)
          expect(set(flared, 'strokeStyle', HALO), label).toBeGreaterThan(0)
          expect(set(flared, 'fillStyle', WARM_WAX), label).toBeGreaterThan(0)
          // The halo goes round the outside of the shield.
          expect(haloOf(flared).radius, label).toBeGreaterThan(17)
        }
      }
    }
  })

  it('fades the flare with its amount, its halo swelling out as it fades, and never flares past a full one', () => {
    const at = (flare: number): { radius: number; alpha: number } => haloOf(drawing({ shield: 6 }, flare))
    expect(at(1).alpha).toBe(1)
    expect(at(0.5).alpha).toBeCloseTo(0.5, 9)
    expect(at(0.1).alpha).toBeLessThan(at(0.5).alpha)
    expect(at(0.5).radius).toBeGreaterThan(at(1).radius)
    expect(at(0.1).radius).toBeGreaterThan(at(0.5).radius)
    // A bee that is fading in after a respawn flares faintly too.
    expect(haloOf(drawing({ shield: 3, invulnerable: 1.1 }, 1)).alpha).toBeCloseTo(0.3, 9)
    expect(shape({ shield: 6 }, 5)).toBe(shape({ shield: 6 }, 1))
    expect(shape({ shield: 6 }, Number.POSITIVE_INFINITY)).toBe(shape({ shield: 6 }, 1))
  })

  it('draws exactly as before with no flare, and never flares a shield that is not up or a bee out of play', () => {
    for (const [name, over] of Object.entries(SITUATIONS)) {
      for (const facing of [1, -1] as const) {
        for (const time of [0, 1.234]) {
          const label = `${name} facing ${facing} t ${time}`
          const plain = JSON.stringify(drawing({ facing, ...over }, undefined, 0, time).calls)
          for (const flare of [0, -1, Number.NaN, Number.NEGATIVE_INFINITY]) {
            expect(JSON.stringify(drawing({ facing, ...over }, flare, 0, time).calls), `${label} flare ${flare}`).toBe(plain)
          }
          const showing = (over.shield ?? 0) > 0 && (over.phase === undefined || over.phase === 'playing')
          if (!showing) expect(JSON.stringify(drawing({ facing, ...over }, 1, 0, time).calls), `${label} flare 1`).toBe(plain)
        }
      }
    }
    // A shield blinking off in its last moments shows no flare either.
    expect(shape({ shield: 1.15 }, 1)).toBe(shape({ shield: 1.15 }))
    expect(drawing({ phase: 'out', shield: 6 }, 1).calls).toEqual([])
  })

  it('draws every flare, every situation, both bees, without a glitch, and stays cheap', () => {
    const failures: string[] = []
    for (const [name, over] of Object.entries({ ...SITUATIONS, ...SHIELDED })) {
      for (const slot of [0, 1] as const) {
        for (const facing of [1, -1] as const) {
          for (const flare of [1, 0.37, 0.01, 9]) {
            const rec = attempt(`${name} slot ${slot} facing ${facing} flare ${flare}`, failures, ctx => drawBee(ctx, bee({ facing, ...over }, slot), 1.234, 0.5, flare))
            if (paints(rec) === 0 && !name.startsWith('invulnerable')) failures.push(`${name} slot ${slot} flare ${flare}: drew nothing`)
          }
        }
      }
    }
    expectNoFailures(failures)
    const busiest = drawing({ gliding: true, vy: 52, grounded: false, running: true, vx: 134, shield: 4 }, 1)
    expect(paints(busiest)).toBeLessThan(90)
    expect(busiest.calls.length).toBeLessThan(700)
  })
})

describe('drawBeeIcon', () => {
  it('draws both bees at every size', () => {
    const failures: string[] = []
    for (const slot of [0, 1] as const) {
      for (const size of [4, 10, 18, 64]) {
        const rec = attempt(`icon ${slot} size ${size}`, failures, ctx => drawBeeIcon(ctx, slot, 30, 20, size))
        if (paints(rec) === 0) failures.push(`icon ${slot} size ${size}: drew nothing`)
      }
    }
    expectNoFailures(failures)
  })

  it('draws nothing for a size that is not a size', () => {
    for (const size of [0, -4, Number.NaN]) {
      const rec = recording()
      drawBeeIcon(rec.ctx, 0, 10, 10, size)
      expect(rec.calls).toEqual([])
    }
  })
})

// ── wave 3: the wing bar, the stage ring, the flourish ───────────────────

/** A bee holding `perks`, all switched on, each at its stage. */
function holding(stages: Partial<Record<StagedPerk, number>>, over: Partial<PlayerState> = {}, slot: PlayerSlot = 0): PlayerState {
  const settings = defaultBeeSettings()
  const powers = noPowers()
  const perkStages = plainPerkStages()
  for (const [perk, stage] of Object.entries(stages) as [StagedPerk, number][]) {
    settings.switches[perk] = true
    ;(powers as Record<string, boolean>)[perk] = true
    perkStages[perk] = stage
  }
  return bee({ powers, settings, perkStages, ...over }, slot)
}

/** The fillRects drawn, with the fill colour and alpha they were drawn in. */
function rects(rec: Recording): { x: number; y: number; w: number; h: number; colour: string; alpha: number }[] {
  const out: { x: number; y: number; w: number; h: number; colour: string; alpha: number }[] = []
  let colour = ''
  const alphas: number[] = [1]
  for (const call of rec.calls) {
    if (call.name === 'save') alphas.push(alphas[alphas.length - 1])
    else if (call.name === 'restore') alphas.pop()
    else if (call.name === 'set globalAlpha') alphas[alphas.length - 1] = call.args[0] as number
    else if (call.name === 'set fillStyle') colour = String(call.args[0])
    else if (call.name === 'fillRect') {
      const [x, y, w, h] = call.args as number[]
      out.push({ x, y, w, h, colour, alpha: alphas[alphas.length - 1] })
    }
  }
  return out
}

function drawn(player: PlayerState, time = 1): Recording {
  const rec = recording()
  drawBee(rec.ctx, player, time)
  return rec
}

describe('the wing bar (§1.59)', () => {
  it('shows a half-full bar: a 10-wide fill on a 20 × 3 track, its bottom 12 over the body', () => {
    const player = holding({ wings: 1 }, { wing: 0.5 })
    const [track, fill] = rects(drawn(player))
    expect(track).toMatchObject({ x: 41, y: 45, w: 20, h: 3, colour: SCENE_INK, alpha: 0.6 })
    expect(fill).toMatchObject({ x: 41, y: 45, w: 10, h: 3, colour: BEE_TEXT_COLORS[0] })
    expect(track.y + track.h).toBe(player.body.y - 12)
    expect(rects(drawn(holding({ wings: 1 }, { wing: 0.5 }, 1)))[1].colour).toBe(BEE_TEXT_COLORS[1])
  })

  it('shows no bar when full, without wings, with wings off, carried or dying', () => {
    const off = holding({ wings: 1 }, { wing: 0.5 })
    off.settings.switches.wings = false
    for (const player of [
      holding({ wings: 1 }, { wing: 1 }),
      bee({ wing: 0.5 }),
      off,
      holding({ wings: 1 }, { wing: 0.5, phase: 'carried', carry: { fromX: 40, fromY: 60, toX: 30, toY: 400 } }),
      holding({ wings: 1 }, { wing: 0.5, phase: 'dying', phaseTime: 0.2 }),
    ]) expect(rects(drawn(player))).toEqual([])
  })

  it('keeps the bar clear of the open parasol\'s canopy while gliding', () => {
    const [track] = rects(drawn(holding({ wings: 1, umbrella: 1 }, { wing: 0.4, gliding: true, grounded: false })))
    // The canopy reaches 10.6 over the body's top.
    expect(track.y + track.h).toBeLessThanOrEqual(60 - 10.6)
  })

  it('holds the bar\'s top at 0 near the top of the playfield, never flipping it under the bee', () => {
    const [track] = rects(drawn(holding({ wings: 1 }, { wing: 0.5, body: { x: 40, y: 5, w: 22, h: 26 } })))
    expect(track.y).toBe(0)
    expect(track.y + track.h).toBeLessThan(5)
  })

  it('removes the bar when the tank is empty', () => {
    expect(rects(drawn(holding({}, { wing: 0 })))).toEqual([])
  })

  it('draws the bar 25 wide at wings II and III; at III its fill is gold with a white leading edge', () => {
    for (const stage of [2, 3]) {
      const [track, fill, edge] = rects(drawn(holding({ wings: stage }, { wing: 0.5, wingCapacity: WING_TIME_OF[stage] })))
      expect(track.w, String(stage)).toBeCloseTo(25)
      expect(fill.w).toBeCloseTo(12.5)
      if (stage === 3) {
        expect(fill.colour).toBe(POWER_GOLD)
        expect(edge).toMatchObject({ w: 1, colour: '#ffffff' })
        expect(edge.x).toBeCloseTo(track.x + 12.5 - 1)
      } else expect(fill.colour).toBe(BEE_TEXT_COLORS[0])
    }
  })
})

describe('the stage ring (§1.127, §1.134)', () => {
  /** What the ring adds: the calls after its translate to the shield's centre. */
  const ringPart = (rec: Recording): Call[] => {
    const at = rec.calls.findIndex((c, i) => c.name === 'translate' && c.args[0] === 0 && c.args[1] === -13
      && rec.calls[i + 2]?.name === 'arc' && rec.calls[i + 2].args[2] === 20)
    return at < 0 ? [] : rec.calls.slice(at)
  }

  it('draws no ring with no stage above I and no compass', () => {
    expect(ringPart(drawn(holding({ clover: 1, wings: 1, nectar: 1 })))).toEqual([])
  })

  it('at clover II with a compass: an inked ring in the bee\'s colour and two chips, outside the shield', () => {
    for (const slot of [0, 1] as const) {
      const plain = drawn(holding({ clover: 1 }, {}, slot))
      const rec = drawn(holding({ clover: 2 }, { compass: 'lock' }, slot))
      const ring = ringPart(rec)
      const strokes = ring.filter(c => c.name === 'set strokeStyle').map(c => c.args[0])
      expect(strokes.slice(0, 2)).toEqual([SCENE_INK, BEE_TEXT_COLORS[slot]])
      const chips = ring.filter(c => c.name === 'translate').slice(1)
      expect(chips).toHaveLength(2)
      for (const chip of chips) expect(Math.hypot(chip.args[0] as number, chip.args[1] as number) - 3).toBeGreaterThanOrEqual(17 - 1e-9)
      const fills = ring.filter(c => c.name === 'set fillStyle').map(c => c.args[0])
      expect(fills).toEqual([STAGE_CHIP_COLOURS.clover, '#efe0b8'])
      expect(paints(rec) - paints(plain)).toBeLessThanOrEqual(17)
    }
  })

  it('draws the ring only for a bee in play', () => {
    for (const over of [
      { phase: 'dying' as const, phaseTime: 0.3 },
      { phase: 'carried' as const, phaseTime: 0.3, carry: { fromX: 40, fromY: 60, toX: 30, toY: 400 } },
    ]) expect(ringPart(drawn(holding({ clover: 3 }, { compass: 'lock', ...over })))).toEqual([])
  })

  it('turns the set, rims a stage-III chip in gold with a sparkle, and draws ten chips within 32 paints', () => {
    const every: Partial<Record<StagedPerk, number>> = {}
    for (const perk of STAGED_PERKS) every[perk] = 3
    const rec = drawn(holding(every, { compass: 'lock' }))
    const ring = ringPart(rec)
    expect(ring.filter(c => c.name === 'translate').slice(1)).toHaveLength(10)
    expect(ring.filter(c => DRAW_CALLS.has(c.name)).length).toBeLessThanOrEqual(32)
    expect(ring.filter(c => c.name === 'set strokeStyle' && c.args[0] === POWER_GOLD)).toHaveLength(9)
    const first = (time: number): unknown => ringPart(drawn(holding({ clover: 2 }), time)).filter(c => c.name === 'translate')[1].args
    expect(first(0)).not.toEqual(first(0.6))
    const failures: string[] = []
    for (const time of TIMES) attempt(`ten chips ${time}`, failures, ctx => drawBee(ctx, holding(every, { compass: 'lock' }), time))
    expectNoFailures(failures)
  })

  it('keeps every chip colour its own', () => {
    const colours = Object.values(STAGE_CHIP_COLOURS)
    expect(new Set(colours).size).toBe(STAGED_PERKS.length)
  })
})

describe('drawBee in a flourish (§1.194)', () => {
  it('rims the bee in its family\'s colour and strikes a bold pose, and draws as ever with none', () => {
    const player = bee()
    const plain = JSON.stringify(drawn(player).calls)
    const none = recording()
    drawBee(none.ctx, player, 1, 0, 0, null)
    expect(JSON.stringify(none.calls)).toBe(plain)
    const zero = recording()
    drawBee(zero.ctx, player, 1, 0, 0, { amount: 0, colour: '#ff5c8a' })
    expect(JSON.stringify(zero.calls)).toBe(plain)
    const rec = recording()
    drawBee(rec.ctx, player, 1, 0, 0, { amount: 1, colour: '#ff5c8a' })
    const strokes = rec.calls.filter(c => c.name === 'set strokeStyle').map(c => c.args[0])
    expect(strokes.slice(0, 2)).toEqual([SCENE_INK, '#ff5c8a'])
    expect(rec.problems).toEqual([])
    expect(rec.depth).toBe(0)
  })
})
