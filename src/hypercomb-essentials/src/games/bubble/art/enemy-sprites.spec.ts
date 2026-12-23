// games/bubble/art/enemy-sprites.spec.ts

import { describe, expect, it } from 'vitest'
import {
  ENTER_TIME, ESCAPE_ALARM, ESCAPE_TIME, ESCAPE_WARN, GIANT_HORNET_ESCAPE_TIME, GIANT_HORNET_HEIGHT, GIANT_HORNET_WIDTH,
} from '../engine/constants.js'
import type { EnemyAction, EnemyPhase, EnemyState } from '../engine/types.js'
import type { EnemyKind } from '../rounds/round-format.js'
import { ENEMY_KINDS } from '../rounds/round-format.js'
import { drawEnemy, drawEnemyPortrait } from './enemy-sprites.js'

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

/** Every kind of pest there is. */
const KINDS: readonly EnemyKind[] = ENEMY_KINDS
/** The kinds there were before the giant hornet: their drawings are pinned. */
const FIRST_KINDS: readonly EnemyKind[] = ['ant', 'beetle', 'hopper', 'hornet', 'wasp', 'moth', 'spider']
const PHASES: readonly EnemyPhase[] = ['entering', 'active', 'trapped', 'stunned', 'defeated']
const ACTIONS: readonly EnemyAction[] = ['walk', 'jump', 'fall', 'aim', 'charge', 'rest', 'wait', 'hop', 'fly', 'drop', 'hang', 'climb', 'crawl']
const PHASE_TIMES: Readonly<Record<EnemyPhase, readonly number[]>> = {
  entering: [0, ENTER_TIME / 2, ENTER_TIME + 0.3],
  active: [0, 2.5],
  trapped: [0, ESCAPE_WARN - 0.1, ESCAPE_WARN + 0.1, ESCAPE_ALARM + 0.4, ESCAPE_TIME + 1],
  stunned: [0, 1.5],
  defeated: [0, 0.35, 1.4],
}

function pest(kind: EnemyKind, over: Partial<EnemyState> = {}): EnemyState {
  return {
    id: 7, kind, body: { x: 100, y: 80, w: 24, h: 24 }, vx: 40, vy: 0, facing: 1, grounded: true, phase: 'active',
    phaseTime: 1, action: 'walk', actionTime: 0.5, angry: false, cooldown: 0, home: { x: 100, y: 80 },
    anchor: { x: 112, y: 20 }, wave: 0.3, bubbleId: -1, chain: 0, defeatedBy: -1, shielded: false, stun: 0, stunChain: 0, minion: false,
    powered: false, defeatCause: 'other', ...over,
  }
}

describe('drawEnemy', () => {
  it('draws every kind in every phase and action, both ways round, calm and angry, without a glitch', () => {
    const failures: string[] = []
    for (const kind of KINDS) {
      for (const phase of PHASES) {
        for (const action of ACTIONS) {
          for (const facing of [1, -1] as const) {
            for (const angry of [false, true]) {
              for (const phaseTime of PHASE_TIMES[phase]) {
                for (const time of [0, 1.234, 77.7, -2.5]) {
                  const label = `${kind} ${phase} ${action} facing ${facing}${angry ? ' angry' : ''} phase ${phaseTime} t ${time}`
                  const enemy = pest(kind, { phase, action, facing, angry, phaseTime, actionTime: phaseTime % 1, vy: phaseTime > 1 ? 90 : -90 })
                  const rec = attempt(label, failures, ctx => drawEnemy(ctx, enemy, time))
                  if (paints(rec) === 0) failures.push(`${label}: drew nothing`)
                }
              }
            }
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('copes with odd boxes and motion', () => {
    const failures: string[] = []
    for (const kind of KINDS) {
      for (const over of [
        { body: { x: 0, y: 0, w: 0, h: 0 } }, { body: { x: -50, y: -50, w: 48, h: 48 } }, { vx: 0, vy: 0 },
        { vx: -900, vy: 900, grounded: false }, { anchor: { x: 112, y: 500 } }, { wave: -12.5 }, { id: 123456 },
      ] as const) {
        for (const phase of PHASES) {
          attempt(`${kind} ${phase} ${JSON.stringify(over)}`, failures, ctx => drawEnemy(ctx, pest(kind, { phase, ...over }), 3.3))
        }
      }
    }
    expectNoFailures(failures)
  })

  it('gives every phase its own look', () => {
    for (const kind of KINDS) {
      const looks = PHASES.map(phase => {
        const rec = recording()
        drawEnemy(rec.ctx, pest(kind, { phase, phaseTime: 0.5 }), 2)
        return JSON.stringify(rec.calls)
      })
      expect(new Set(looks).size, kind).toBe(PHASES.length)
    }
  })

  it('flushes an angry pest a different colour', () => {
    for (const kind of KINDS) {
      const fills = (angry: boolean): string => {
        const rec = recording()
        drawEnemy(rec.ctx, pest(kind, { angry }), 2)
        return rec.calls.filter(call => call.name === 'set fillStyle').map(call => String(call.args[0])).join()
      }
      expect(fills(true), kind).not.toBe(fills(false))
    }
  })

  it('curls a trapped pest up small, and turns a defeated one upside down', () => {
    for (const kind of KINDS) {
      const trapped = recording()
      drawEnemy(trapped.ctx, pest(kind, { phase: 'trapped', phaseTime: 2 }), 2)
      expect(trapped.calls.some(call => call.name === 'scale' && call.args[0] === 0.62 && call.args[1] === 0.62), kind).toBe(true)
      const defeated = recording()
      drawEnemy(defeated.ctx, pest(kind, { phase: 'defeated', phaseTime: 0.5 }), 2)
      expect(defeated.calls.some(call => call.name === 'scale' && call.args[0] === 1 && call.args[1] === -1), kind).toBe(true)
    }
  })

  it('hangs the spider from its anchor by a thread, except while trapped or defeated', () => {
    const anchor = { x: 140, y: 12 }
    const threadFrom = (phase: EnemyPhase): boolean => {
      const rec = recording()
      drawEnemy(rec.ctx, pest('spider', { phase, anchor, action: 'hang' }), 1)
      return rec.calls.some(call => call.name === 'moveTo' && call.args[0] === anchor.x && call.args[1] === anchor.y)
    }
    expect(threadFrom('active')).toBe(true)
    expect(threadFrom('stunned')).toBe(true)
    expect(threadFrom('entering')).toBe(true)
    expect(threadFrom('trapped')).toBe(false)
    expect(threadFrom('defeated')).toBe(false)
  })

  it('shudders while it aims', () => {
    for (const kind of ['beetle', 'hornet'] as const) {
      // The first move puts the pest in place; while aiming, the second is the shudder.
      const shudder = (time: number): readonly unknown[] | undefined => {
        const rec = recording()
        drawEnemy(rec.ctx, pest(kind, { action: 'aim' }), time)
        return rec.calls.filter(call => call.name === 'translate')[1]?.args
      }
      const a = shudder(1)
      const b = shudder(1.01)
      expect(a, kind).toBeDefined()
      expect(a, kind).not.toEqual(b)
      expect(Math.abs(a?.[0] as number), kind).toBeLessThanOrEqual(0.8)
    }
  })

  it('shows a resting pest winded, with a bead of sweat', () => {
    for (const kind of ['beetle', 'hornet'] as const) {
      const fills = (action: EnemyAction): string[] => {
        const rec = recording()
        drawEnemy(rec.ctx, pest(kind, { action }), 1)
        return rec.calls.filter(call => call.name === 'set fillStyle').map(call => String(call.args[0]))
      }
      expect(fills('rest'), kind).toContain('#8fd4ff')
      expect(fills('walk'), kind).not.toContain('#8fd4ff')
    }
  })

  it('stays cheap enough for a full playfield', () => {
    for (const kind of KINDS) {
      const rec = recording()
      drawEnemy(rec.ctx, pest(kind, { angry: true }), 1)
      expect(paints(rec), kind).toBeLessThan(140)
      expect(rec.calls.length, kind).toBeLessThan(1100)
    }
  })
})

describe('drawEnemyPortrait', () => {
  it('draws every kind at every size', () => {
    const failures: string[] = []
    for (const kind of KINDS) {
      for (const size of [8, 24, 60]) {
        for (const time of TIMES) {
          const rec = attempt(`${kind} ${size} t ${time}`, failures, ctx => drawEnemyPortrait(ctx, kind, 50, 40, size, time))
          if (paints(rec) === 0) failures.push(`${kind} ${size}: drew nothing`)
        }
      }
    }
    expectNoFailures(failures)
  })

  it('draws nothing for a size that is not a size, or a kind it does not know', () => {
    for (const size of [0, -24, Number.NaN]) {
      const rec = recording()
      drawEnemyPortrait(rec.ctx, 'ant', 10, 10, size, 1)
      expect(rec.calls).toEqual([])
    }
    const rec = recording()
    drawEnemyPortrait(rec.ctx, 'dragon' as EnemyKind, 10, 10, 24, 1)
    expect(rec.calls).toEqual([])
  })
})

// ── the pests that were here before the giant hornet ─────────────────────

/** Folds text into a running checksum (FNV-1a, 32 bits): pins a look without keeping it. */
function fold(hash: number, text: string): number {
  let h = hash
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

describe('the seven first pests', () => {
  it('keep the field guide artwork stable, trapped warnings included', () => {
    let hash = 2166136261
    for (const kind of FIRST_KINDS) {
      for (const phase of PHASES) {
        for (const action of ACTIONS) {
          for (const facing of [1, -1] as const) {
            for (const angry of [false, true]) {
              for (const phaseTime of PHASE_TIMES[phase]) {
                const rec = recording()
                drawEnemy(rec.ctx, pest(kind, { phase, action, facing, angry, phaseTime, actionTime: phaseTime % 1, vy: phaseTime > 1 ? 90 : -90 }), 1.234)
                hash = fold(hash, JSON.stringify(rec.calls))
              }
            }
          }
        }
      }
      for (const size of [8, 24]) {
        const rec = recording()
        drawEnemyPortrait(rec.ctx, kind, 50, 40, size, 0.41)
        hash = fold(hash, JSON.stringify(rec.calls))
      }
    }
    expect(hash.toString(16).padStart(8, '0')).toBe('c47e93e0')
  })
})

describe('the giant hornet', () => {
  const giant = (over: Partial<EnemyState> = {}): EnemyState => pest('giant-hornet', {
    body: { x: 100, y: 80, w: GIANT_HORNET_WIDTH, h: GIANT_HORNET_HEIGHT }, action: 'fly', grounded: false, vx: 30, vy: -20, ...over,
  })
  const calls = (enemy: EnemyState, time = 1): string => {
    const rec = recording()
    drawEnemy(rec.ctx, enemy, time)
    return JSON.stringify(rec.calls)
  }

  it('is a pest kind of its own, drawn unlike the hornet', () => {
    expect(KINDS).toContain('giant-hornet')
    for (const phase of PHASES) {
      const hornet = calls(pest('hornet', { phase, action: 'fly', grounded: false }))
      const giantHornet = calls(pest('giant-hornet', { phase, action: 'fly', grounded: false }))
      expect(giantHornet, phase).not.toBe(hornet)
    }
  })

  it('fills its bigger box at the box height, never stretched to its width', () => {
    const rec = recording()
    drawEnemy(rec.ctx, giant(), 1)
    const scale = rec.calls.find(call => call.name === 'scale')?.args
    expect(scale).toEqual([GIANT_HORNET_HEIGHT / 24, GIANT_HORNET_HEIGHT / 24])
    expect(GIANT_HORNET_WIDTH).toBeGreaterThan(24)
    // Any other pest in the same box still fills it both ways.
    const other = recording()
    drawEnemy(other.ctx, pest('wasp', { body: { x: 100, y: 80, w: GIANT_HORNET_WIDTH, h: GIANT_HORNET_HEIGHT } }), 1)
    expect(other.calls.find(call => call.name === 'scale')?.args).toEqual([GIANT_HORNET_WIDTH / 24, GIANT_HORNET_HEIGHT / 24])
  })

  it('beats its wings as it flies, and folds them in a bubble', () => {
    const wingTurns = (enemy: EnemyState, time: number): number[] => {
      const rec = recording()
      drawEnemy(rec.ctx, enemy, time)
      return rec.calls.filter(call => call.name === 'rotate').map(call => call.args[0] as number)
    }
    // The near wing is drawn last: its turn is the last one made.
    const nearWing = (enemy: EnemyState, time: number): number | undefined => wingTurns(enemy, time).at(-1)
    expect(nearWing(giant(), 1)).not.toBe(nearWing(giant(), 1.06))
    const trapped = giant({ phase: 'trapped', phaseTime: 1 })
    expect(nearWing(trapped, 1)).toBe(nearWing(trapped, 1.06))
    expect(nearWing(trapped, 1)).toBeLessThan(nearWing(giant(), 1) ?? 0)
  })

  it('struggles in its bubble at the same share of its shorter escape time', () => {
    const warn = (ESCAPE_WARN / ESCAPE_TIME) * GIANT_HORNET_ESCAPE_TIME
    const alarm = (ESCAPE_ALARM / ESCAPE_TIME) * GIANT_HORNET_ESCAPE_TIME
    const trapped = (kind: EnemyKind, phaseTime: number): string => calls(pest(kind, { phase: 'trapped', phaseTime }), 2)
    // Calm early on; struggling once past its own warning, while a plain hornet stays calm then.
    expect(trapped('giant-hornet', warn + 0.2)).not.toBe(trapped('giant-hornet', 0.5))
    expect(trapped('giant-hornet', alarm + 0.2)).not.toBe(trapped('giant-hornet', warn + 0.2))
    expect(trapped('hornet', warn + 0.2)).toBe(trapped('hornet', 0.5))
  })

  it('stands for its portrait, flying, at every size', () => {
    const failures: string[] = []
    for (const size of [8, 24, 60]) {
      for (const time of TIMES) {
        const rec = attempt(`giant hornet portrait ${size} t ${time}`, failures, ctx => drawEnemyPortrait(ctx, 'giant-hornet', 50, 40, size, time))
        if (paints(rec) === 0) failures.push(`giant hornet portrait ${size}: drew nothing`)
      }
    }
    expectNoFailures(failures)
  })
})

describe('a hushed pest in its bubble (long holds)', () => {
  /** The bubble's struggle: the turn drawEnemy gives a trapped pest, which
   *  is sin(time * (5 + urgency * 11) + id) * (0.1 + urgency * 0.22). */
  const wiggleOf = (urgency: number, time: number, id: number): number =>
    Math.sin(time * (5 + urgency * 11) + id) * (0.1 + urgency * 0.22)

  function urgencyAt(phaseTime: number, escape: number): number {
    const time = 1.3
    const enemy = pest('ant', { phase: 'trapped', phaseTime })
    const rec = recording()
    drawEnemy(rec.ctx, enemy, time, escape)
    const turns = rec.calls.filter(call => call.name === 'rotate').map(call => call.args[0] as number)
    const found = [0, 0.5, 1].filter(urgency => turns.some(turn => Math.abs(turn - wiggleOf(urgency, time, enemy.id)) < 1e-12))
    expect(found, `phaseTime ${phaseTime}`).toHaveLength(1)
    return found[0]
  }

  it('with escape 22.5, its urgency is 0 at 19.4, 0.5 at 19.6 and 1 at 21.6 (the shared warning)', () => {
    expect([urgencyAt(19.4, 22.5), urgencyAt(19.6, 22.5), urgencyAt(21.4, 22.5), urgencyAt(21.6, 22.5)]).toEqual([0, 0.5, 0.5, 1])
    // A plain pest's stays as it was: 0.5 from ESCAPE_WARN, 1 from ESCAPE_ALARM.
    expect([urgencyAt(ESCAPE_WARN - 0.1, ESCAPE_TIME), urgencyAt(ESCAPE_WARN + 0.1, ESCAPE_TIME), urgencyAt(ESCAPE_ALARM + 0.1, ESCAPE_TIME)])
      .toEqual([0, 0.5, 1])
  })
})
