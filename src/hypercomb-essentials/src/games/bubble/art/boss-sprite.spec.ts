// games/bubble/art/boss-sprite.spec.ts

import { describe, expect, it } from 'vitest'
import { BOSS_BOXES, BOSS_DYING_TIME, BOSS_HP_OF, BOSS_TELEGRAPH } from '../engine/constants.js'
import type { BossMove, BossPhase, BossState } from '../engine/types.js'
import { BOSS_KINDS } from '../rounds/round-format.js'
import type { BossKind } from '../rounds/round-format.js'
import { hornetCurlOf } from './boss-air-sprites.js'
import { drawBoss, posedBoss } from './boss-sprite.js'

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

const PHASES: readonly BossPhase[] = ['entering', 'flying', 'telegraph', 'dying']
const PHASE_TIMES: Readonly<Record<BossPhase, readonly number[]>> = {
  entering: [0, 1.5, 4],
  flying: [0, 2.2],
  active: [0],
  telegraph: [0, BOSS_TELEGRAPH * 0.2, BOSS_TELEGRAPH * 0.6, BOSS_TELEGRAPH, BOSS_TELEGRAPH + 0.5],
  dying: [0, BOSS_DYING_TIME * 0.3, BOSS_DYING_TIME * 0.7, BOSS_DYING_TIME * 0.95, BOSS_DYING_TIME, BOSS_DYING_TIME + 1],
}

function boss(over: Partial<BossState> = {}): BossState {
  return {
    body: { x: 200, y: 120, w: 64, h: 52 }, vx: 70, vy: 40, hp: 40, maxHp: 40, phase: 'flying', phaseTime: 1,
    stormTimer: 2, spawnTimer: 5, flash: 0, facing: 1, defeated: false,
    kind: 'wax-moth', move: 'fly', moveTime: 0, cooldown: 0, grounded: false, parts: [], trail: [], strike: null,
    anchor: { x: 232, y: 0 }, target: { x: 232, y: 146 }, stage: 1, wandering: false, ...over,
  }
}

function fills(over: Partial<BossState>, time = 1): string[] {
  const rec = recording()
  drawBoss(rec.ctx, boss(over), time)
  return rec.calls.filter(call => call.name === 'set fillStyle').map(call => String(call.args[0]))
}

describe('drawBoss', () => {
  it('draws every phase, both ways round, flashing or not, without a glitch', () => {
    const failures: string[] = []
    for (const phase of PHASES) {
      for (const phaseTime of PHASE_TIMES[phase]) {
        for (const facing of [1, -1] as const) {
          for (const flash of [0, 0.08]) {
            for (const hp of [40, 1, 0]) {
              for (const time of TIMES) {
                const label = `${phase} ${phaseTime} facing ${facing} flash ${flash} hp ${hp} t ${time}`
                const rec = attempt(label, failures, ctx => drawBoss(ctx, boss({ phase, phaseTime, facing, flash, hp, defeated: hp === 0 }), time))
                if (paints(rec) === 0) failures.push(`${label}: drew nothing`)
              }
            }
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('copes with odd boxes', () => {
    const failures: string[] = []
    for (const body of [{ x: 0, y: 0, w: 0, h: 0 }, { x: -100, y: -100, w: 128, h: 104 }, { x: 10, y: 10, w: 32, h: 26 }]) {
      for (const phase of PHASES) attempt(`${phase} ${JSON.stringify(body)}`, failures, ctx => drawBoss(ctx, boss({ body, phase }), 2))
    }
    expectNoFailures(failures)
  })

  it('beats its wings', () => {
    const at = (time: number): string => JSON.stringify(recordingOf(boss(), time).calls)
    expect(at(0)).not.toBe(at(0.3))
  })

  it('flashes white when hit', () => {
    const flashing = fills({ flash: 0.1 })
    expect(flashing).toContain('#ffffff')
    expect(flashing.join()).not.toBe(fills({}).join())
  })

  it('shudders harder as its storm builds, and its eye-spots turn red', () => {
    // At this moment the shudder is at its widest, so its size is the whole amount.
    const time = Math.PI / 2 / 71
    const shudder = (phaseTime: number): number => {
      const rec = recordingOf(boss({ phase: 'telegraph', phaseTime }), time)
      return rec.calls.filter(call => call.name === 'translate')[2]?.args[0] as number
    }
    expect(shudder(BOSS_TELEGRAPH)).toBeGreaterThan(shudder(0) + 0.5)
    expect(fills({ phase: 'telegraph', phaseTime: BOSS_TELEGRAPH * 0.8 })).toContain('#ff5a2a')
    expect(fills({ phase: 'flying' })).not.toContain('#ff5a2a')
  })

  it('falls apart and fades away as it dies', () => {
    const lowestAlpha = (phaseTime: number): number => {
      const rec = recordingOf(boss({ phase: 'dying', phaseTime }), 1)
      return Math.min(1, ...rec.calls.filter(call => call.name === 'set globalAlpha').map(call => call.args[0] as number))
    }
    expect(lowestAlpha(0)).toBe(1)
    expect(lowestAlpha(BOSS_DYING_TIME * 0.5)).toBeLessThan(1)
    expect(lowestAlpha(BOSS_DYING_TIME)).toBe(0)
  })

  it('stays cheap enough to draw every frame', () => {
    const rec = recordingOf(boss({ phase: 'telegraph', phaseTime: BOSS_TELEGRAPH }), 1)
    expect(paints(rec)).toBeLessThan(220)
    expect(rec.calls.length).toBeLessThan(2400)
  })
})

function recordingOf(state: BossState, time: number): Recording {
  const rec = recording()
  drawBoss(rec.ctx, state, time)
  return rec
}

// ── every boss ───────────────────────────────────────────────────────────

const EVERY_MOVE: readonly BossMove[] = [
  'walk', 'aim', 'charge', 'rest', 'hop', 'crawl', 'climb', 'fly', 'call', 'wait', 'tongue', 'leap', 'slash',
  'drop', 'hang', 'drift', 'puff', 'rain', 'bolt', 'dive', 'rally', 'volley',
]
const WORLD_BOSSES = BOSS_KINDS.filter(kind => kind !== 'wax-moth')

/** A world boss of `kind` at its own box size, with a strike box and two segments to draw. */
function worldBoss(kind: BossKind, over: Partial<BossState> = {}): BossState {
  const size = BOSS_BOXES[kind]
  return boss({
    kind, body: { x: 200, y: 200, ...size }, phase: 'active', move: 'walk', hp: BOSS_HP_OF[kind], maxHp: BOSS_HP_OF[kind],
    grounded: true, strike: { x: 200 + size.w, y: 210, w: 60, h: 8 },
    parts: kind === 'caterpillar' ? [{ x: 180, y: 204, w: 16, h: 16 }, { x: 168, y: 204, w: 16, h: 16 }] : [],
    anchor: { x: 230, y: 0 }, target: { x: 300, y: 380 }, ...over,
  })
}

describe('drawBoss for every boss', () => {
  it('draws every kind in every move and stage, both ways round, flashing, arriving and dying, without a glitch', () => {
    const failures: string[] = []
    for (const kind of WORLD_BOSSES) {
      for (const move of EVERY_MOVE) {
        for (const stage of [1, 2, 3]) {
          for (const facing of [1, -1] as const) {
            for (const [phase, phaseTime] of [['entering', 0.3], ['active', 1], ['dying', BOSS_DYING_TIME * 0.5], ['dying', BOSS_DYING_TIME]] as const) {
              for (const flash of [0, 0.08]) {
                for (const time of [0, 1.234, -2.5]) {
                  const label = `${kind} ${move} stage ${stage} facing ${facing} ${phase} ${phaseTime} flash ${flash} t ${time}`
                  const rec = attempt(label, failures, ctx => drawBoss(ctx, worldBoss(kind, { move, stage, facing, phase, phaseTime, flash }), time))
                  if (paints(rec) === 0) failures.push(`${label}: drew nothing`)
                  if (paints(rec) >= 220) failures.push(`${label}: ${paints(rec)} paints`)
                }
              }
            }
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('draws a world boss differently from the wax moth, and each kind differently from the others', () => {
    const looks = new Set<string>()
    for (const kind of BOSS_KINDS) {
      const rec = recordingOf(kind === 'wax-moth' ? boss() : worldBoss(kind), 1)
      looks.add(rec.calls.filter(call => call.name === 'set fillStyle').map(call => String(call.args[0])).join())
    }
    expect(looks.size).toBe(BOSS_KINDS.length)
  })

  it('flashes every world boss white when hit', () => {
    for (const kind of WORLD_BOSSES) {
      const flashing = new Set(fills({ ...worldBoss(kind), flash: 0.1 }))
      // Every fill is white during the flash, but for the see-through silk, wings and weather.
      const solid = [...flashing].filter(colour => !colour.startsWith('rgba'))
      expect(solid, kind).toEqual(['#ffffff'])
      expect(fills(worldBoss(kind))).not.toContain('#ffffff'.repeat(2))
    }
  })

  it('fades a world boss away as it dies', () => {
    for (const kind of WORLD_BOSSES) {
      const lowest = (phaseTime: number): number => {
        const rec = recordingOf(worldBoss(kind, { phase: 'dying', phaseTime }), 1)
        return Math.min(1, ...rec.calls.filter(call => call.name === 'set globalAlpha').map(call => call.args[0] as number))
      }
      expect(lowest(BOSS_DYING_TIME * 0.5), kind).toBeLessThan(1)
      expect(lowest(BOSS_DYING_TIME), kind).toBe(0)
    }
  })

  it('mirrors a world boss by its facing', () => {
    for (const kind of WORLD_BOSSES) {
      const scales = (facing: 1 | -1): number[] => recordingOf(worldBoss(kind, { facing }), 1).calls
        .filter(call => call.name === 'scale').map(call => call.args[0] as number)
      expect(scales(1).some(x => x > 0), kind).toBe(true)
      expect(scales(-1).some(x => x < 0), kind).toBe(true)
    }
  })

  it('draws the frog\'s tongue, the mantis\'s slash and the cloud\'s bolt only in their moves, along the strike', () => {
    for (const [kind, move] of [['bullfrog', 'tongue'], ['mantis', 'slash'], ['storm-cloud', 'bolt']] as const) {
      const reaching = (state: BossState): boolean => recordingOf(state, 1).calls
        .some(call => (call.name === 'rect' || call.name === 'arc' || call.name === 'moveTo' || call.name === 'lineTo' || call.name === 'translate') && Number(call.args[0]) >= 260)
      expect(reaching(worldBoss(kind, { move })), kind).toBe(true)
      expect(reaching(worldBoss(kind, { move: 'walk' })), kind).toBe(false)
    }
  })

  it('hangs the orb spider from its silk on the lid', () => {
    const rec = recordingOf(worldBoss('orb-spider', { anchor: { x: 230, y: 0 } }), 1)
    expect(rec.calls.some(call => call.name === 'moveTo' && call.args[0] === 230 && call.args[1] === 0)).toBe(true)
  })

  it('draws the caterpillar\'s segments tail first, before its head', () => {
    const rec = recordingOf(worldBoss('caterpillar'), 1)
    const arcs = rec.calls.filter(call => call.name === 'arc').map(call => call.args[0] as number)
    // The tail (x 176) comes before the nearer segment (x 188), and both before the head's frame.
    expect(arcs.indexOf(176)).toBeGreaterThanOrEqual(0)
    expect(arcs.indexOf(176)).toBeLessThan(arcs.indexOf(188))
    const firstTranslate = rec.calls.findIndex(call => call.name === 'translate')
    expect(rec.calls.findIndex(call => call.name === 'arc' && call.args[0] === 188)).toBeLessThan(firstTranslate)
  })
})

describe('the Japanese hornet\'s volley', () => {
  it('curls its abdomen forward through the whole volley, its warning, from the first moment to the last', () => {
    for (const moveTime of [0, 0.01, 0.3, 0.6]) {
      expect(hornetCurlOf(worldBoss('japanese-hornet', { move: 'volley', moveTime }))).toBeGreaterThan(0.5)
    }
    for (const move of ['fly', 'dive', 'call', 'rally', 'aim'] as const) {
      expect(hornetCurlOf(worldBoss('japanese-hornet', { move }))).toBe(0)
    }
    const rotations = (move: BossMove): number[] => recordingOf(worldBoss('japanese-hornet', { move }), 0).calls
      .filter(call => call.name === 'rotate').map(call => call.args[0] as number)
    expect(rotations('volley')).toContain(hornetCurlOf(worldBoss('japanese-hornet', { move: 'volley' })))
    expect(rotations('fly')).not.toContain(hornetCurlOf(worldBoss('japanese-hornet', { move: 'volley' })))
  })
})

describe('posedBoss', () => {
  it('poses every boss alive, full, facing right, at its own box size, inside x >= 0', () => {
    for (const kind of BOSS_KINDS) {
      for (const time of [0, 2, 5.5, -1, Number.NaN]) {
        const posed = posedBoss(kind, time)
        expect(posed.kind).toBe(kind)
        expect(posed.body.w).toBe(BOSS_BOXES[kind].w)
        expect(posed.body.h).toBe(BOSS_BOXES[kind].h)
        expect(posed.body.y).toBe(0)
        expect(posed.hp).toBe(BOSS_HP_OF[kind])
        expect(posed.maxHp).toBe(BOSS_HP_OF[kind])
        expect(posed.phase).not.toBe('dying')
        expect(posed.defeated).toBe(false)
        expect(posed.facing).toBe(1)
        // A clock before the start, or none, shows the calm move.
        if (!(time >= 0)) expect(posed.move).toBe(posedBoss(kind, 0).move)
        for (const part of posed.parts) expect(part.x).toBeGreaterThanOrEqual(0)
        const failures: string[] = []
        attempt(`${kind} posed at ${time}`, failures, ctx => drawBoss(ctx, posed, 1))
        expectNoFailures(failures)
      }
    }
    expect(posedBoss('caterpillar', 0).parts.length).toBeGreaterThan(0)
  })

  it('cycles through its calm moves on the clock, the same way for the same time', () => {
    expect(posedBoss('bullfrog', 0).move).toBe('wait')
    expect(posedBoss('bullfrog', 2).move).toBe('aim')
    expect(posedBoss('bullfrog', 3.3).move).toBe('wait')
    expect(posedBoss('japanese-hornet', 2)).toEqual(posedBoss('japanese-hornet', 2))
  })
})
