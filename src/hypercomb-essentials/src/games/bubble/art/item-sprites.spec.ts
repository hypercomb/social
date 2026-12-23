// games/bubble/art/item-sprites.spec.ts

import { describe, expect, it } from 'vitest'
import { FLOOD_LENGTH, FLOOD_SPACING, HUSHBELL_ROUNDS, ITEM_BLINK, ITEM_FAMILY, POWER_UP_KINDS, TREAT_VALUES } from '../engine/constants.js'
import type { FloodState, ItemEffect, ItemState, KeepsakeKind, PassiveKind, PowerUpKind, ProjectileKind, ProjectileState, TreatKind } from '../engine/types.js'
import { DEALT_POWER_UPS, GEM_KINDS, PASSIVE_KINDS } from '../engine/types.js'
import { BEE_TEXT_COLORS, HUSHBELL_COLOURS, PASSIVE_DISC, POWER_GOLD, SCENE_INK } from './palette.js'
import {
  drawCompassLock, drawFlood, drawItem, drawItemEffectIcon, drawPassiveIcon, drawPowerIcon, drawProjectile, drawTreatIcon,
  drawWaggleCompass, FAMILY_RIM_COLOURS, powerFamilyOf, PRIZE_DRAW_SCALE, prizeDrawScale, TREAT_FILLS,
} from './item-sprites.js'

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

/** Every treat and power-up there is: a kind left out does not compile. */
const EVERY_TREAT: Readonly<Record<TreatKind, true>> = {
  berry: true, pear: true, honeycomb: true, 'honey-jar': true, sunflower: true, 'royal-jelly': true, 'golden-pollen': true,
  'crown-cake': true, 'honey-drop': true, amber: true, 'dew-pearl': true, 'leaf-emerald': true, 'sky-sapphire': true,
  'golden-comb': true,
  'clover-bun': true, 'meadow-hamper': true, 'cherry-tart': true, 'apple-crate': true, 'comb-square': true, 'honey-barrel': true,
  'lily-cake': true, 'lotus-platter': true, 'fig-bun': true, 'fig-basket': true, 'moon-biscuit': true, 'moon-tower': true,
  'raindrop-candy': true, 'thunder-jar': true, 'royal-tart': true, 'royal-feast': true,
  acorn: true, hazelnut: true, rosehip: true, fig: true, plum: true, peach: true, 'amber-honey': true, 'star-blossom': true,
  'charm-coral': true, 'charm-saffron': true, 'charm-jade': true, 'charm-azure': true, 'charm-violet': true,
}
const EVERY_POWER: Readonly<Record<PowerUpKind, true>> = {
  nectar: true, shoe: true, wings: true, umbrella: true, clover: true, mint: true, thistle: true, rose: true,
  'wax-shield': true, 'thunder-flower': true, dandelion: true, 'swarm-call': true, 'pollen-burst': true,
  'waggle-compass': true, 'reed-pipe': true,
}
const TREATS = Object.keys(EVERY_TREAT) as TreatKind[]
const POWERS = Object.keys(EVERY_POWER) as PowerUpKind[]
/** The kinds there were before the perks and the gems: their drawings are pinned. */
const FIRST_TREATS: readonly TreatKind[] = [
  'berry', 'pear', 'honeycomb', 'honey-jar', 'sunflower', 'royal-jelly', 'golden-pollen', 'crown-cake', 'honey-drop',
]
const FIRST_POWERS: readonly PowerUpKind[] = ['nectar', 'clover', 'mint', 'wax-shield', 'thunder-flower', 'dandelion']
/** The perks found since, and the gem room's gems. */
const NEW_POWERS: readonly PowerUpKind[] = ['shoe', 'wings', 'umbrella', 'thistle', 'rose']
const PROJECTILES: readonly ProjectileKind[] = ['stinger', 'bee-stinger', 'spark', 'scale']

function treat(kind: TreatKind, over: Partial<ItemState> = {}): ItemState {
  return {
    id: 4, kind: 'treat', treat: kind, power: null, value: 500, body: { x: 60, y: 80, w: 16, h: 16 }, vy: 0,
    grounded: true, age: 1, life: 10, floating: false, shielded: false,
    keepsake: null, passive: null, row: null, source: 'drop', large: false, ...over,
  }
}

function power(kind: PowerUpKind, over: Partial<ItemState> = {}): ItemState {
  return { ...treat('berry', over), kind: 'power', treat: null, power: kind, ...over }
}

function projectile(kind: ProjectileKind, over: Partial<ProjectileState> = {}): ProjectileState {
  return {
    id: 5, kind, body: { x: 90, y: 50, w: 12, h: 12 }, vx: 150, vy: 0, age: 0.3, owner: -1, chainId: 0, spent: false, aim: null,
    ...over,
  }
}

function flood(trail: { x: number; y: number }[], over: Partial<FloodState> = {}): FloodState {
  return {
    id: 7, owner: 0, chainId: 1, direction: 1, head: trail[0] ?? { x: 0, y: 0 }, falling: false, trail, age: 1,
    life: 5, spent: false, ...over,
  }
}

const FLAT = Array.from({ length: FLOOD_LENGTH }, (_, i) => ({ x: 200 - i * FLOOD_SPACING, y: 160 }))
const CORNER = [
  ...Array.from({ length: 5 }, (_, i) => ({ x: 120, y: 160 - i * FLOOD_SPACING })),
  ...Array.from({ length: FLOOD_LENGTH - 5 }, (_, i) => ({ x: 112 - i * FLOOD_SPACING, y: 120 })),
]
const TRAILS: Readonly<Record<string, { x: number; y: number }[]>> = {
  'one point': [{ x: 50, y: 60 }],
  'two points': [{ x: 50, y: 60 }, { x: 50, y: 52 }],
  'the same point twice': [{ x: 50, y: 60 }, { x: 50, y: 60 }],
  flat: FLAT,
  corner: CORNER,
}

function everyItem(): ItemState[] {
  return [...TREATS.map(kind => treat(kind)), ...POWERS.map(kind => power(kind))]
}

function drawsItem(item: ItemState, time = 1): Recording {
  const rec = recording()
  drawItem(rec.ctx, item, time)
  return rec
}

describe('drawItem', () => {
  it('draws every treat and power-up at every age, floating or not, without a glitch', () => {
    const failures: string[] = []
    for (const base of everyItem()) {
      for (const age of [0, 0.05, 0.18, 0.23, 0.3, 1, 7.4, 9.2, 9.95, 10, 12]) {
        for (const floating of [false, true]) {
          for (const time of TIMES) {
            const item = { ...base, age, floating }
            const label = `${item.treat ?? item.power} age ${age}${floating ? ' floating' : ''} t ${time}`
            const rec = attempt(label, failures, ctx => drawItem(ctx, item, time))
            if (item.life - age >= ITEM_BLINK && paints(rec) === 0) failures.push(`${label}: drew nothing`)
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('copes with odd boxes', () => {
    const failures: string[] = []
    for (const base of everyItem()) {
      for (const body of [{ x: 0, y: 0, w: 0, h: 0 }, { x: -8, y: -8, w: 32, h: 32 }]) {
        attempt(`${base.treat ?? base.power} ${JSON.stringify(body)}`, failures, ctx => drawItem(ctx, { ...base, body }, 2))
      }
    }
    expectNoFailures(failures)
  })

  it('gives every treat and power-up its own look', () => {
    const looks = everyItem().map(item => JSON.stringify(drawsItem(item).calls))
    expect(new Set(looks).size).toBe(looks.length)
  })

  it('blinks in its last seconds, faster at the very end, and never before', () => {
    const shown = (remaining: number): boolean => paints(drawsItem(treat('pear', { age: 10 - remaining, life: 10 }))) > 0
    for (let remaining = ITEM_BLINK + 0.05; remaining < 9; remaining += 0.25) expect(shown(remaining), `${remaining}`).toBe(true)
    const changes = (from: number, to: number): number => {
      let count = 0
      let last = shown(from)
      for (let r = from; r > to; r -= 0.01) {
        const now = shown(r)
        if (now !== last) count++
        last = now
      }
      return count
    }
    expect(changes(ITEM_BLINK, 1)).toBeGreaterThan(4)
    expect(changes(1, 0) / 1).toBeGreaterThan(changes(2, 1))
  })

  it('pops in small and settles at full size', () => {
    // Re-pinned (§1.153): full size is now the larger prize, PRIZE_DRAW_SCALE.
    const scaleOf = (age: number): number => drawsItem(treat('berry', { age })).calls.find(call => call.name === 'scale')?.args[0] as number
    expect(scaleOf(0)).toBeLessThan(0.6)
    expect(scaleOf(0.18)).toBeGreaterThan(1)
    expect(scaleOf(1)).toBe(PRIZE_DRAW_SCALE)
  })

  it('bobs a power-up, and a floating treat, but not a treat on the ground', () => {
    const places = (item: ItemState): Set<string> =>
      new Set([0.1, 0.3, 0.5, 0.7].map(time => JSON.stringify(drawsItem(item, time).calls.find(call => call.name === 'translate')?.args)))
    expect(places(power('clover')).size).toBeGreaterThan(1)
    expect(places(treat('pear', { floating: true })).size).toBeGreaterThan(1)
    expect(places(treat('pear')).size).toBe(1)
  })

  it('stays cheap enough for a screen full of treats', () => {
    for (const item of everyItem()) {
      const rec = drawsItem(item)
      expect(paints(rec), item.treat ?? item.power ?? '').toBeLessThan(60)
      expect(rec.calls.length, item.treat ?? item.power ?? '').toBeLessThan(420)
    }
  })
})

describe('drawItem for a shielded defeat\'s drop', () => {
  const WASH = 'rgba(255, 236, 160, 0.55)'
  const EDGE = '#ffc93a'
  const plainLook = (item: ItemState): string => JSON.stringify(drawsItem({ ...item, shielded: false }).calls)
  const look = (item: ItemState): string => JSON.stringify(drawsItem(item).calls)
  /** Where the wax halo starts in the calls (its wash), or -1. */
  const washAt = (calls: readonly Call[]): number => calls.findIndex(call => call.name === 'set fillStyle' && call.args[0] === WASH)
  /** The halo: how far out its corner is drawn, and the alpha it is drawn at. */
  const haloOf = (item: ItemState): { radius: number; alpha: number } => {
    const rec = drawsItem(item)
    const at = washAt(rec.calls)
    expect(at).toBeGreaterThan(0)
    const alpha = rec.calls.slice(0, at).reverse().find(call => call.name === 'set globalAlpha')!.args[0] as number
    const corner = rec.calls.slice(0, at).reverse().find(call => call.name === 'moveTo')!
    return { radius: Math.hypot(corner.args[0] as number, corner.args[1] as number), alpha }
  }

  it('glints wax-gold as it lands: a hexagon of wax light behind it, a twinkle over it, treats and power-ups alike', () => {
    const edged = (calls: readonly Call[]): boolean => calls.some(call => call.name === 'set strokeStyle' && call.args[0] === EDGE)
    for (const base of everyItem()) {
      for (const age of [0.1, 0.45, 0.8]) {
        const label = `${base.treat ?? base.power} age ${age}`
        const calls = drawsItem({ ...base, age, shielded: true }).calls
        const plain = drawsItem({ ...base, age }).calls
        // Placed just as a plain drop is placed...
        const placed = plain.findIndex(call => call.name === 'scale') + 1
        expect(calls.slice(0, placed), label).toEqual(plain.slice(0, placed))
        // ...then the halo behind it, one saved block, washed and edged in wax gold...
        expect(calls[placed].name, label).toBe('save')
        const haloEnd = calls.findIndex((call, i) => i > placed && call.name === 'restore')
        const halo = calls.slice(placed, haloEnd + 1)
        expect(washAt(halo), label).toBeGreaterThan(0)
        expect(edged(halo), label).toBe(true)
        expect(halo.filter(call => DRAW_CALLS.has(call.name)).map(call => call.name), label).toEqual(['fill', 'stroke'])
        // ...then the drop itself, exactly as it draws plain...
        const own = plain.slice(placed, -1)
        expect(calls.slice(haloEnd + 1, haloEnd + 1 + own.length), label).toEqual(own)
        // ...and last a twinkle over it, edged in wax gold.
        const over = calls.slice(haloEnd + 1 + own.length)
        expect(over.at(-1), label).toEqual({ name: 'restore', args: [] })
        expect(edged(over), label).toBe(true)
        expect(over.filter(call => DRAW_CALLS.has(call.name)).map(call => call.name), label).toEqual(['stroke', 'fill'])
      }
    }
  })

  it('opens the halo out from the drop and fades it, and is gone by the time the drop has settled', () => {
    const at = (age: number): { radius: number; alpha: number } => haloOf(treat('honeycomb', { age, shielded: true }))
    expect(at(0).alpha).toBe(1)
    expect(at(0.3).radius).toBeGreaterThan(at(0.05).radius)
    expect(at(0.7).radius).toBeGreaterThan(at(0.3).radius)
    expect(at(0.3).alpha).toBeLessThan(at(0.05).alpha)
    expect(at(0.7).alpha).toBeLessThan(at(0.3).alpha)
    for (const age of [0.9, 1, 3, 9.5]) {
      expect(look(treat('honeycomb', { age, shielded: true })), `age ${age}`).toBe(plainLook(treat('honeycomb', { age })))
      expect(look(power('rose', { age, shielded: true })), `age ${age}`).toBe(plainLook(power('rose', { age })))
    }
  })

  it('never glints a plain drop, or one with an age that is not an age, and draws plain drops exactly as before', () => {
    for (const base of everyItem()) {
      for (const age of [0, 0.2, 0.6]) {
        const label = `${base.treat ?? base.power} age ${age}`
        expect(washAt(drawsItem({ ...base, age }).calls), label).toBe(-1)
        expect(look({ ...base, age, shielded: true }), label).not.toBe(look({ ...base, age }))
      }
      for (const age of [-0.5, Number.NaN]) {
        expect(look({ ...base, age, shielded: true }), `${base.treat ?? base.power} age ${age}`).toBe(plainLook({ ...base, age }))
      }
    }
  })

  it('glints every treat and power-up, at every moment of it, without a glitch, and stays cheap', () => {
    const failures: string[] = []
    for (const base of everyItem()) {
      for (const age of [0, 0.01, 0.18, 0.3, 0.45, 0.89, 0.9]) {
        for (const floating of [false, true]) {
          for (const time of TIMES) {
            const item = { ...base, age, floating, shielded: true }
            const label = `${item.treat ?? item.power} age ${age}${floating ? ' floating' : ''} t ${time}`
            const rec = attempt(label, failures, ctx => drawItem(ctx, item, time))
            if (paints(rec) === 0) failures.push(`${label}: drew nothing`)
          }
        }
      }
      for (const body of [{ x: 0, y: 0, w: 0, h: 0 }, { x: -8, y: -8, w: 32, h: 32 }]) {
        attempt(`${base.treat ?? base.power} ${JSON.stringify(body)}`, failures, ctx => drawItem(ctx, { ...base, body, age: 0.2, shielded: true }, 2))
      }
      const rec = drawsItem({ ...base, age: 0.3, shielded: true })
      expect(paints(rec), base.treat ?? base.power ?? '').toBeLessThan(66)
      expect(rec.calls.length, base.treat ?? base.power ?? '').toBeLessThan(460)
    }
    expectNoFailures(failures)
  })
})

describe('drawTreatIcon and drawPowerIcon', () => {
  it('draw every treat and power-up at every size', () => {
    const failures: string[] = []
    for (const size of [6, 12, 16, 40]) {
      for (const kind of TREATS) {
        const rec = attempt(`treat ${kind} ${size}`, failures, ctx => drawTreatIcon(ctx, kind, 30, 30, size))
        if (paints(rec) === 0) failures.push(`treat ${kind} ${size}: drew nothing`)
      }
      for (const kind of POWERS) {
        const rec = attempt(`power ${kind} ${size}`, failures, ctx => drawPowerIcon(ctx, kind, 30, 30, size))
        if (paints(rec) === 0) failures.push(`power ${kind} ${size}: drew nothing`)
      }
    }
    expectNoFailures(failures)
  })

  it('draw nothing for a size that is not a size', () => {
    for (const size of [0, -16, Number.NaN]) {
      const treatRec = recording()
      drawTreatIcon(treatRec.ctx, 'pear', 10, 10, size)
      expect(treatRec.calls).toEqual([])
      const powerRec = recording()
      drawPowerIcon(powerRec.ctx, 'mint', 10, 10, size)
      expect(powerRec.calls).toEqual([])
    }
  })
})

describe('drawProjectile', () => {
  it('draws every projectile, flying any way, without a glitch', () => {
    const failures: string[] = []
    for (const kind of PROJECTILES) {
      for (const [vx, vy] of [[150, 0], [-150, 0], [0, 0], [0, 200], [-80, -120]] as const) {
        for (const age of [0, 0.2, 3.7]) {
          for (const id of [0, 5, 4321]) {
            for (const time of TIMES) {
              const label = `${kind} v ${vx},${vy} age ${age} id ${id} t ${time}`
              const rec = attempt(label, failures, ctx => drawProjectile(ctx, projectile(kind, { vx, vy, age, id }), time))
              if (paints(rec) === 0) failures.push(`${label}: drew nothing`)
            }
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('points a stinger the way it flies, a hornet\'s and a bee\'s', () => {
    for (const kind of ['stinger', 'bee-stinger'] as const) {
      const turn = (vx: number, vy: number): number => {
        const rec = recording()
        drawProjectile(rec.ctx, projectile(kind, { vx, vy }), 1)
        return rec.calls.find(call => call.name === 'rotate')?.args[0] as number
      }
      expect(turn(150, 0), kind).toBeCloseTo(0)
      expect(turn(-150, 0), kind).toBeCloseTo(Math.PI)
      expect(turn(0, 150), kind).toBeCloseTo(Math.PI / 2)
    }
  })

  it('draws a bee\'s stinger as a dark dart with a short amber trail behind it, not as a hornet\'s', () => {
    const look = (kind: ProjectileKind, time = 1): Recording => {
      const rec = recording()
      drawProjectile(rec.ctx, projectile(kind, { vx: 280 }), time)
      return rec
    }
    const rec = look('bee-stinger')
    const fills = rec.calls.filter(call => call.name === 'set fillStyle').map(call => call.args[0])
    expect(fills).toEqual(expect.arrayContaining(['#24150b', 'rgba(255, 178, 30, 0.55)']))
    // The trail runs back from the dart, against the way it flies, and only a short way.
    const tail = Math.min(...rec.calls.filter(call => call.name === 'lineTo').map(call => call.args[0] as number))
    expect(tail).toBeLessThan(-10)
    expect(tail).toBeGreaterThan(-20)
    // Its point leads: nothing is drawn far ahead of the body's middle.
    const ahead = Math.max(...rec.calls.filter(call => call.name === 'moveTo' || call.name === 'lineTo').map(call => call.args[0] as number))
    expect(ahead).toBeLessThanOrEqual(8)
    expect(JSON.stringify(look('bee-stinger').calls)).not.toBe(JSON.stringify(look('stinger').calls))
    // The trail flickers as it flies.
    expect(JSON.stringify(look('bee-stinger', 1).calls)).not.toBe(JSON.stringify(look('bee-stinger', 1.05).calls))
  })

  it('crackles a spark and tumbles a scale', () => {
    const look = (state: ProjectileState, time: number): string => {
      const rec = recording()
      drawProjectile(rec.ctx, state, time)
      return JSON.stringify(rec.calls)
    }
    expect(look(projectile('spark'), 1)).not.toBe(look(projectile('spark'), 1.06))
    expect(look(projectile('scale', { age: 0.1 }), 1)).not.toBe(look(projectile('scale', { age: 0.2 }), 1))
  })
})

describe('drawFlood', () => {
  it('draws every shape of flood as it flows and drains, without a glitch', () => {
    const failures: string[] = []
    for (const [name, trail] of Object.entries(TRAILS)) {
      for (const life of [6, 1, 0.5, 0, -1]) {
        for (const falling of [false, true]) {
          for (const time of TIMES) {
            const label = `${name} life ${life}${falling ? ' falling' : ''} t ${time}`
            const rec = attempt(label, failures, ctx => drawFlood(ctx, flood(trail, { life, falling }), time))
            if (paints(rec) === 0) failures.push(`${label}: drew nothing`)
          }
        }
      }
    }
    expectNoFailures(failures)
  })

  it('draws nothing before it has a trail', () => {
    const rec = recording()
    drawFlood(rec.ctx, flood([]), 1)
    expect(rec.calls).toEqual([])
  })

  it('thins as it drains away', () => {
    const widest = (life: number): number => {
      const rec = recording()
      drawFlood(rec.ctx, flood(FLAT, { life }), 1)
      return Math.max(...rec.calls.filter(call => call.name === 'set lineWidth').map(call => call.args[0] as number))
    }
    expect(widest(0.2)).toBeLessThan(widest(5))
  })

  it('flows: the honey moves along it as time passes', () => {
    const at = (time: number): string => {
      const rec = recording()
      drawFlood(rec.ctx, flood(FLAT), time)
      return JSON.stringify(rec.calls)
    }
    expect(at(1)).not.toBe(at(1.1))
  })
})

// ── the treats and power-ups that were here before the perks and gems ────

/** Folds text into a running checksum (FNV-1a, 32 bits): pins a look without keeping it. */
function fold(hash: number, text: string): number {
  let h = hash
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

describe('the first treats and power-ups', () => {
  it('keep their pictures inside the frame a prize is drawn in, and their icons', () => {
    // The frame (the first translate and scale) is the larger prize's; what
    // is drawn inside it is pinned. Re-pinned for §1.192's brighter colours
    // (TREAT_FILLS): the shapes are as before, the treats' colours are new.
    const inside = (calls: readonly Call[]): Call[] => {
      const out = [...calls]
      for (const name of ['translate', 'scale']) {
        const at = out.findIndex(call => call.name === name)
        if (at >= 0) out.splice(at, 1)
      }
      return out
    }
    let hash = 2166136261
    for (const kind of FIRST_TREATS) {
      for (const age of [0, 0.2, 1, 9.95]) {
        for (const floating of [false, true]) {
          for (const time of [0, 1.234]) hash = fold(hash, JSON.stringify(inside(drawsItem(treat(kind, { age, floating }), time).calls)))
        }
      }
    }
    for (const kind of FIRST_TREATS) {
      const rec = recording()
      drawTreatIcon(rec.ctx, kind, 30, 30, 12)
      hash = fold(hash, JSON.stringify(rec.calls))
    }
    for (const kind of FIRST_POWERS) {
      const rec = recording()
      drawPowerIcon(rec.ctx, kind, 30, 30, 12)
      hash = fold(hash, JSON.stringify(rec.calls))
    }
    expect(hash.toString(16).padStart(8, '0')).toBe('bf945f1c')
  })
})

describe('the perks and the gems', () => {
  const icon = (draw: (ctx: CanvasRenderingContext2D) => void): string => {
    const rec = recording()
    draw(rec.ctx)
    return JSON.stringify(rec.calls)
  }

  it('lists every power-up and every treat', () => {
    expect(POWERS).toHaveLength(POWER_UP_KINDS.length + DEALT_POWER_UPS.length)
    expect(TREATS).toHaveLength(Object.keys(TREAT_VALUES).length)
    for (const gem of GEM_KINDS) expect(TREATS).toContain(gem)
  })

  it('draws each new perk as its own picture, not as the nectar bell', () => {
    const nectar = icon(ctx => drawPowerIcon(ctx, 'nectar', 30, 30, 16))
    const looks = NEW_POWERS.map(kind => icon(ctx => drawPowerIcon(ctx, kind, 30, 30, 16)))
    for (const [i, look] of looks.entries()) expect(look, NEW_POWERS[i]).not.toBe(nectar)
    expect(new Set(looks).size).toBe(looks.length)
  })

  it('draws each gem as its own picture, not as a honey drop', () => {
    const drop = icon(ctx => drawTreatIcon(ctx, 'honey-drop', 30, 30, 16))
    const looks = GEM_KINDS.map(kind => icon(ctx => drawTreatIcon(ctx, kind, 30, 30, 16)))
    for (const [i, look] of looks.entries()) expect(look, GEM_KINDS[i]).not.toBe(drop)
    expect(new Set(looks).size).toBe(looks.length)
  })

  it('draws a gem dropped in a gem room, floating, and blinking out at the end', () => {
    const failures: string[] = []
    for (const gem of GEM_KINDS) {
      for (const age of [0, 0.2, 3, 9.95]) {
        for (const time of TIMES) {
          const item = treat(gem, { floating: true, age, value: 1000 })
          const rec = attempt(`${gem} age ${age} t ${time}`, failures, ctx => drawItem(ctx, item, time))
          if (item.life - age >= ITEM_BLINK && paints(rec) === 0) failures.push(`${gem} age ${age}: drew nothing`)
        }
      }
    }
    expectNoFailures(failures)
  })
})

// ── wave 3: prizes drawn larger, the hushbell, stages, the compass, the reed ──

/** The fill colour of every fill, in order. */
function fills(rec: Recording): string[] {
  const out: string[] = []
  let style = ''
  for (const call of rec.calls) {
    if (call.name === 'set fillStyle') style = String(call.args[0])
    else if (call.name === 'fill') out.push(style)
  }
  return out
}

/** The stroke colour of every stroke, in order. */
function strokes(rec: Recording): string[] {
  const out: string[] = []
  let style = ''
  for (const call of rec.calls) {
    if (call.name === 'set strokeStyle') style = String(call.args[0])
    else if (call.name === 'stroke') out.push(style)
  }
  return out
}

function texts(rec: Recording): string[] {
  return rec.calls.filter(call => call.name === 'fillText').map(call => String(call.args[0]))
}

function passive(rounds: number, over: Partial<ItemState> = {}): ItemState {
  return { ...treat('berry'), kind: 'passive', treat: null, passive: { kind: 'hushbell', rounds }, value: 0, source: 'dealt', ...over }
}

function keepsakeItem(kind: KeepsakeKind, over: Partial<ItemState> = {}): ItemState {
  return { ...treat('berry'), kind: 'keepsake', treat: null, keepsake: kind, source: 'keepsake', ...over }
}

describe('prizes drawn larger than their bodies (§1.153)', () => {
  it('grows a grounded item up from its bottom centre, so its drawn bottom stays on the ground', () => {
    const item = treat('pear', { grounded: true })
    const rec = drawsItem(item)
    const translate = rec.calls.find(call => call.name === 'translate')?.args as number[]
    const scale = rec.calls.find(call => call.name === 'scale')?.args as number[]
    expect(scale[0]).toBe(PRIZE_DRAW_SCALE)
    expect(translate[0]).toBe(item.body.x + item.body.w / 2)
    // The drawing is 16 units scaled: its bottom is the translate plus half of it.
    expect(translate[1] + 8 * scale[1]).toBeCloseTo(item.body.y + item.body.h, 9)
  })

  it('grows a floating or falling item around its middle', () => {
    for (const over of [{ grounded: false }, { grounded: true, floating: true }]) {
      const item = treat('pear', over)
      const rec = drawsItem(item, 0)
      const translate = rec.calls.find(call => call.name === 'translate')?.args as number[]
      const bob = item.floating ? Math.sin(item.id * 0.8) * 1.4 : 0
      expect(translate[1]).toBeCloseTo(item.body.y + item.body.h / 2 + bob, 9)
      expect(rec.calls.find(call => call.name === 'scale')?.args[0]).toBe(PRIZE_DRAW_SCALE)
    }
  })

  it('never bobs a grounded power-up down into the ground', () => {
    const item = power('clover', { grounded: true })
    for (let time = 0; time < 3; time += 0.05) {
      const translate = drawsItem(item, time).calls.find(call => call.name === 'translate')?.args as number[]
      expect(translate[1] + 8 * PRIZE_DRAW_SCALE).toBeLessThanOrEqual(item.body.y + item.body.h + 1e-9)
    }
  })

  it('draws the large item at the larger of its own scale and PRIZE_DRAW_SCALE, never the product', () => {
    const large = treat('meadow-hamper', { large: true, body: { x: 40, y: 60, w: 32, h: 32 } })
    expect(prizeDrawScale(large)).toBe(PRIZE_DRAW_SCALE)
    expect(drawsItem(large).calls.find(call => call.name === 'scale')?.args[0]).toBe(2 * PRIZE_DRAW_SCALE)
    // A large item that carries its climb grows past the prize scale once its own is larger.
    const climbed = { ...large, climb: 10 } as ItemState
    expect(prizeDrawScale(climbed)).toBeCloseTo(1.5, 9)
    expect(prizeDrawScale({ ...large, climb: 2 } as ItemState)).toBe(PRIZE_DRAW_SCALE)
    expect(prizeDrawScale(treat('pear'))).toBe(PRIZE_DRAW_SCALE)
  })
})

describe('the hushbell (§1.108)', () => {
  it('draws the bell at 1, 3 and 5 rounds as 1, 3 and 5 bells in its colour on the night disc, with no pips', () => {
    for (const [i, rounds] of HUSHBELL_ROUNDS.entries()) {
      const rec = drawsItem(passive(rounds))
      const painted = fills(rec)
      expect(painted[0]).toBe(PASSIVE_DISC)
      expect(painted.filter(colour => colour === HUSHBELL_COLOURS[i]), `${rounds}`).toHaveLength(rounds)
      // The only circle is the disc: no rim pips.
      for (const call of rec.calls.filter(c => c.name === 'arc')) expect(call.args[2] as number).toBeGreaterThan(7)
    }
  })

  it('sways the stalk and lets a "z" rise now and then', () => {
    const rotations = new Set([0, 0.3, 0.6, 0.9].map(time => JSON.stringify(drawsItem(passive(3), time).calls.find(c => c.name === 'rotate')?.args)))
    expect(rotations.size).toBeGreaterThan(1)
    expect(texts(drawsItem(passive(3), 0.4))).toEqual(['z'])
  })

  it('draws the shelf icon for every passive: its bells, `roundsLeft` lit and the rest dim, with no stem', () => {
    const every: Readonly<Record<PassiveKind, true>> = { hushbell: true }
    expect(Object.keys(every)).toEqual([...PASSIVE_KINDS])
    for (const kind of PASSIVE_KINDS) {
      for (const [rounds, left] of [[5, 2], [3, 3], [1, 1], [5, 0]]) {
        const rec = recording()
        drawPassiveIcon(rec.ctx, kind, rounds, left, 30, 30, 12, 1)
        const colour = HUSHBELL_COLOURS[HUSHBELL_ROUNDS.lastIndexOf(rounds)]
        expect(fills(rec).filter(c => c === colour)).toHaveLength(rounds)
        const dims = rec.calls.filter(c => c.name === 'set globalAlpha' && (c.args[0] as number) < 0.5)
        expect(dims, `${rounds} ${left}`).toHaveLength(rounds - left)
        expect(fills(rec)).not.toContain('#4fb83c')
      }
    }
  })

  it('draws three dusk bells for the hushbell row\'s icon', () => {
    const rec = recording()
    drawItemEffectIcon(rec.ctx, 'hushbell', 30, 30, 16, 1)
    expect(fills(rec).filter(c => c === HUSHBELL_COLOURS[1])).toHaveLength(3)
  })
})

describe('the would-stage glint and the compass (§1.127, §1.134)', () => {
  it('marks a staged perk that would rise with two gold chevrons and its numeral, and draws as before at 0', () => {
    const item = power('clover')
    const plain = recording()
    drawItem(plain.ctx, item, 1)
    const zero = recording()
    drawItem(zero.ctx, item, 1, 0)
    expect(JSON.stringify(zero.calls)).toBe(JSON.stringify(plain.calls))
    expect(texts(plain)).toEqual([])
    for (const [stage, numeral] of [[2, 'II'], [3, 'III']] as const) {
      const rec = recording()
      drawItem(rec.ctx, item, 1, stage)
      expect(texts(rec)).toEqual([numeral])
      expect(fills(rec).filter(c => c === POWER_GOLD).length - fills(plain).filter(c => c === POWER_GOLD).length).toBe(2)
    }
  })

  it('draws the waggle compass at all four sizes, its needle waggling', () => {
    const failures: string[] = []
    for (const size of [8, 12, 16, 32]) {
      const rec = attempt(`compass ${size}`, failures, ctx => drawPowerIcon(ctx, 'waggle-compass', 30, 30, size))
      expect(paints(rec)).toBeGreaterThan(6)
    }
    expectNoFailures(failures)
    const needle = (time: number): unknown => {
      const rec = recording()
      rec.ctx.save()
      drawWaggleCompass(rec.ctx, time)
      rec.ctx.restore()
      return rec.calls.find(c => c.name === 'rotate')?.args[0]
    }
    expect(needle(0.125)).toBeCloseTo(0.35, 9)
    expect(needle(0.375)).toBeCloseTo(-0.35, 9)
  })

  it('locks on with four corner brackets in the holder\'s colour over ink', () => {
    for (const slot of [0, 1] as const) {
      const rec = recording()
      drawCompassLock(rec.ctx, 50, 60, 20, 18, slot, 1)
      expect(strokes(rec)).toEqual([SCENE_INK, BEE_TEXT_COLORS[slot]])
      expect(rec.calls.filter(c => c.name === 'moveTo')).toHaveLength(4)
      expect(paints(rec)).toBe(2)
      expect(rec.depth).toBe(0)
    }
    const none = recording()
    drawCompassLock(none.ctx, Number.NaN, 0, 10, 10, 0, 1)
    expect(paints(none)).toBe(0)
  })
})

describe('the reed pipe, the strike items and the family plates (§1.151, §1.182, §1.183)', () => {
  it('draws the reed at all four sizes, unlike every other power-up', () => {
    const failures: string[] = []
    const look = (kind: PowerUpKind): string => {
      const rec = recording()
      drawPowerIcon(rec.ctx, kind, 30, 30, 16)
      return JSON.stringify(rec.calls)
    }
    for (const size of [8, 12, 16, 32]) attempt(`reed ${size}`, failures, ctx => drawPowerIcon(ctx, 'reed-pipe', 30, 30, size))
    expectNoFailures(failures)
    const reed = look('reed-pipe')
    for (const kind of POWERS) if (kind !== 'reed-pipe') expect(look(kind), kind).not.toBe(reed)
  })

  it('sits every special item on a hex plate rimmed in its family\'s colour, and a treat on none', () => {
    for (const kind of POWERS) {
      const rim = FAMILY_RIM_COLOURS[powerFamilyOf(kind)]
      expect(strokes(drawsItem(power(kind)))[0], kind).toBe(rim)
    }
    for (const [kind, family] of Object.entries(ITEM_FAMILY)) expect(powerFamilyOf(kind as PowerUpKind)).toBe(family)
    expect(powerFamilyOf('reed-pipe')).toBe('weapon')
    expect(powerFamilyOf('waggle-compass')).toBe('weapon')
    const rims = Object.values(FAMILY_RIM_COLOURS)
    expect(new Set(rims).size).toBe(rims.length)
    for (const kind of TREATS) expect(strokes(drawsItem(treat(kind)))).not.toContain(FAMILY_RIM_COLOURS.strike)
  })
})

describe('the new treats: the golden comb, the ladders\' looks, the trophies and the charms', () => {
  it('draws each as its own picture, never the plain stand-in disc', () => {
    const NEW: readonly TreatKind[] = TREATS.filter(kind => !FIRST_TREATS.includes(kind) && !GEM_KINDS.includes(kind))
    expect(NEW).toHaveLength(30)
    const looks = NEW.map(kind => {
      const rec = recording()
      drawTreatIcon(rec.ctx, kind, 30, 30, 16)
      // A stand-in was one circle and a highlight: three paints.
      expect(paints(rec), kind).toBeGreaterThan(3)
      return JSON.stringify(rec.calls)
    })
    expect(new Set(looks).size).toBe(looks.length)
  })
})

describe('keepsakes on the ground', () => {
  it('draws a keepsake on its glint ring, bobbing slowly, and never blinks it out', () => {
    const item = keepsakeItem('wax-seal', { life: 10 })
    for (const age of [8.1, 9, 9.5, 9.9, 9.95, 12]) expect(paints(drawsItem({ ...item, age })), `${age}`).toBeGreaterThan(3)
    const places = new Set([0.1, 0.6, 1.1].map(time => JSON.stringify(drawsItem(item, time).calls.find(c => c.name === 'translate')?.args)))
    expect(places.size).toBeGreaterThan(1)
  })
})

describe('drawItemEffectIcon', () => {
  const EVERY_EFFECT: Readonly<Record<ItemEffect, true>> = {
    ...EVERY_POWER, 'high-jump': true, hushbell: true, 'extra-bee': true, 'keepsake-hint': true,
  }
  it('draws an icon of its own for every effect, without a glitch', () => {
    const failures: string[] = []
    const looks = new Set<string>()
    for (const effect of Object.keys(EVERY_EFFECT) as ItemEffect[]) {
      for (const size of [10, 16, 24]) {
        const rec = attempt(`${effect} ${size}`, failures, ctx => drawItemEffectIcon(ctx, effect, 30, 30, size, 1.5))
        if (paints(rec) === 0) failures.push(`${effect} ${size}: drew nothing`)
        if (size === 16) looks.add(JSON.stringify(rec.calls))
      }
    }
    expectNoFailures(failures)
    expect(looks.size).toBe(Object.keys(EVERY_EFFECT).length)
  })

  it('draws the keepsake hint as a map with a dotted path, and nothing at no size', () => {
    const rec = recording()
    drawItemEffectIcon(rec.ctx, 'keepsake-hint', 30, 30, 16, 0)
    expect(rec.calls.some(c => c.name === 'setLineDash' && (c.args[0] as number[]).length > 0)).toBe(true)
    const none = recording()
    drawItemEffectIcon(none.ctx, 'high-jump', 30, 30, 0, 0)
    expect(none.calls).toEqual([])
  })
})

describe('the orb spider\'s web', () => {
  it('draws a ball wound with a spiral strand and two loose threads trailing behind it', () => {
    const failures: string[] = []
    for (const [vx, vy] of [[120, 0], [-80, 60], [0, -150], [0, 0]]) {
      attempt(`web ${vx} ${vy}`, failures, ctx => drawProjectile(ctx, projectile('web', { vx, vy, age: Number.NaN }), 1))
    }
    expectNoFailures(failures)
    const rec = recording()
    drawProjectile(rec.ctx, projectile('web', { vx: 120, vy: 0 }), 1)
    // Two threads, the ball, the spiral.
    expect(strokes(rec)).toHaveLength(3)
    expect(rec.calls.filter(c => c.name === 'lineTo').length).toBeGreaterThan(20)
    const thread = rec.calls.find(c => c.name === 'quadraticCurveTo')?.args as number[]
    expect(thread[2]).toBeLessThan(0)
  })
})

// ── the treats' colours (§1.192) and the families' rims (§1.183) ─────────
// CIELAB ΔE76, and Machado 2009 severity-1 simulations of protan, deutan and
// tritan sight, as the hushbell's colours were picked (§1.108).

type Sight = 'normal' | 'protan' | 'deutan' | 'tritan'
const SIGHTS: readonly Sight[] = ['normal', 'protan', 'deutan', 'tritan']
const SIGHT_MATRICES: Readonly<Record<Sight, readonly (readonly number[])[]>> = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
}

function labOf(hex: string, sight: Sight): readonly [number, number, number] {
  const channel = (at: number): number => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const rgb = [channel(1), channel(3), channel(5)]
  const [r, g, b] = SIGHT_MATRICES[sight].map(row => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])))
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047)
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b)
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

function deltaE(a: string, b: string, sight: Sight): number {
  const p = labOf(a, sight)
  const q = labOf(b, sight)
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}

/** The closest two colours come under any of the four sights. */
function nearest(a: string, b: string): number {
  return Math.min(...SIGHTS.map(sight => deltaE(a, b, sight)))
}

const CHARMS: readonly TreatKind[] = ['charm-coral', 'charm-saffron', 'charm-jade', 'charm-azure', 'charm-violet']

describe('the treats\' colours and the families\' rims', () => {
  it('draws every treat in its own main colour', () => {
    expect(Object.keys(TREAT_FILLS).sort()).toEqual([...TREATS].sort())
    for (const kind of TREATS) {
      const rec = recording()
      drawTreatIcon(rec.ctx, kind, 30, 30, 12)
      expect([...fills(rec), ...strokes(rec)], kind).toContain(TREAT_FILLS[kind])
    }
  })

  it('gives every treat a bright main colour, no two alike', () => {
    const failures: string[] = []
    for (const kind of TREATS) {
      const [l, a, b] = labOf(TREAT_FILLS[kind], 'normal')
      const chroma = Math.hypot(a, b)
      if (!((l >= 55 && chroma >= 35) || (l >= 85 && chroma >= 12))) failures.push(`${kind} L* ${l.toFixed(1)} C* ${chroma.toFixed(1)}`)
    }
    for (let i = 0; i < TREATS.length; i++) {
      for (let j = i + 1; j < TREATS.length; j++) {
        const d = deltaE(TREAT_FILLS[TREATS[i]], TREAT_FILLS[TREATS[j]], 'normal')
        if (d < 10) failures.push(`${TREATS[i]} and ${TREATS[j]} ΔE ${d.toFixed(1)}`)
      }
    }
    expectNoFailures(failures)
  })

  it('keeps every treat ΔE 20 from each hushbell colour under every sight', () => {
    const failures: string[] = []
    for (const kind of TREATS) {
      for (const bell of HUSHBELL_COLOURS) {
        const d = nearest(TREAT_FILLS[kind], bell)
        if (d < 20) failures.push(`${kind} and ${bell} ΔE ${d.toFixed(1)}`)
      }
    }
    expectNoFailures(failures)
  })

  it('keeps the five charms ΔE 20 apart under every sight', () => {
    const failures: string[] = []
    for (let i = 0; i < CHARMS.length; i++) {
      for (let j = i + 1; j < CHARMS.length; j++) {
        const d = nearest(TREAT_FILLS[CHARMS[i]], TREAT_FILLS[CHARMS[j]])
        if (d < 20) failures.push(`${CHARMS[i]} and ${CHARMS[j]} ΔE ${d.toFixed(1)}`)
      }
    }
    expectNoFailures(failures)
  })

  it('keeps the family rims ΔE 20 apart, and 20 from each hushbell colour, under every sight', () => {
    const failures: string[] = []
    const rims = Object.entries(FAMILY_RIM_COLOURS)
    for (let i = 0; i < rims.length; i++) {
      for (let j = i + 1; j < rims.length; j++) {
        const d = nearest(rims[i][1], rims[j][1])
        if (d < 20) failures.push(`${rims[i][0]} and ${rims[j][0]} ΔE ${d.toFixed(1)}`)
      }
      for (const bell of HUSHBELL_COLOURS) {
        const d = nearest(rims[i][1], bell)
        if (d < 20) failures.push(`${rims[i][0]} and ${bell} ΔE ${d.toFixed(1)}`)
      }
    }
    expectNoFailures(failures)
  })

  it('draws the reed pipe in a green clear of the hushbell colours under every sight', () => {
    const rec = recording()
    drawPowerIcon(rec.ctx, 'reed-pipe', 30, 30, 12)
    const reed = fills(rec).find(colour => /^#[0-9a-f]{6}$/.test(colour)) ?? ''
    const [, a] = labOf(reed, 'normal')
    expect(a).toBeLessThan(-20)
    for (const bell of HUSHBELL_COLOURS) expect(nearest(reed, bell), bell).toBeGreaterThanOrEqual(20)
  })
})
