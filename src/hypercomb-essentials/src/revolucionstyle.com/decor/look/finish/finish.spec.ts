// revolucionstyle.com/decor/look/finish/finish.spec.ts
//
// The finish is on at the top tier alone, and only where the page lends an
// extended library that builds on the room's own; everywhere else the room
// is left exactly as its rig made it. It runs on the developed picture, it
// cannot take more of a point's light than it states, and a device that does
// not hold its frames loses it for good. The 3D library and its extras are
// stood in for by small classes that keep what they were made with; the last
// block holds the finish to the library as installed (@pixi/3d 0.1.0 and its
// extras), so what the stand-ins assume of it is the library's own word.

import { beforeAll, describe, expect, it } from 'vitest'
import type { DecorStageRig, DecorStageSetup } from '../../stage/decor-stage.js'
import { WORLD_PER_METRE } from '../../stage/stage-room.js'
import { TIERS } from '../journal-look.js'
import {
  FINISH_OCCLUSION, FINISH_TIER, FINISH_WATCH, Finish, finishFloor, finishOf, finishedSetup, holdsFrames,
  type FinishExtras, type FinishOptions, type FinishState,
} from './finish.js'

// ── a stand-in library ────────────────────────────────────────────────

class PostEffect {
  enabled = true
  destroyed = 0
  destroy(): void { this.destroyed++ }
}
class SsaoEffect extends PostEffect {
  constructor(readonly options: Record<string, unknown>) { super() }
}
/** An effect of another copy of the library: the same shape, another family. */
class ForeignEffect {
  enabled = true
  constructor(readonly options: Record<string, unknown>) {}
  destroy(): void {}
}

const p3d = { PostEffect } as unknown as FinishOptions['p3d']
const extras = { SsaoEffect } as unknown as FinishExtras

/** A view as the finish reads one: its pass list is copied when it is set, as the library's is. */
class View {
  destroyed = false
  onRender: ((renderer: unknown) => void) | null = null
  sets = 0
  #passes: readonly unknown[] = []
  get passes(): readonly unknown[] { return this.#passes }
  set passes(value: readonly unknown[]) { this.#passes = value.slice(); this.sets++ }
  /** One frame of this view, as the library begins it. */
  frame(): void { this.onRender?.('renderer') }
}
const view = (): View & import('@pixi/3d').View3D => new View() as unknown as View & import('@pixi/3d').View3D

/** A lender that answers when told to. */
function lender<T>(): { lend: () => Promise<T>; asked: number; answer(value: T): void; fail(error: unknown): void } {
  let answer!: (value: T) => void
  let fail!: (error: unknown) => void
  const promise = new Promise<T>((resolve, reject) => { answer = resolve; fail = reject })
  const made = { asked: 0, lend: () => { made.asked++; return promise }, answer, fail }
  return made
}

const lends = (given: FinishExtras = extras) => (): Promise<FinishExtras | undefined> => Promise.resolve(given)

/** A finish that is on, and the clock its watch reads. */
async function onFinish(options: Partial<FinishOptions> = {}): Promise<{ finish: Finish; room: ReturnType<typeof view>; clock: { at: number }; frames(gap: number, forMs: number): void }> {
  const clock = { at: 1000 }
  const finish = new Finish({ p3d, extras: lends(), now: () => clock.at, ...options })
  const room = finish.dress(view())
  await finish.settled
  return {
    finish, room, clock,
    frames(gap, forMs) {
      for (let spent = 0; spent < forMs; spent += gap) { clock.at += gap; room.frame() }
    },
  }
}

const passOf = (room: View): SsaoEffect => room.passes[room.passes.length - 1] as SsaoEffect

// ── the tier ──────────────────────────────────────────────────────────

describe('the finish and the tier', () => {
  it('is on at the top tier, which is the look\'s last', () => {
    expect(FINISH_TIER).toBe(TIERS[TIERS.length - 1])
    expect(FINISH_TIER).toBe('high')
  })

  it('below the top tier asks nothing of the page and leaves the room as it came', async () => {
    for (const tier of TIERS.filter(tier => tier !== FINISH_TIER)) {
      const asked = lender<FinishExtras | undefined>()
      const finish = new Finish({ p3d, tier, extras: asked.lend })
      const room = view()
      const heard = (): void => {}
      room.onRender = heard
      expect(finish.dress(room)).toBe(room)
      expect(await finish.settled).toBe('tier')
      expect(finish.state).toBe('tier')
      expect(asked.asked).toBe(0)
      expect(room.sets).toBe(0)
      expect(room.passes).toEqual([])
      expect(room.onRender).toBe(heard)
    }
  })

  it('a setup that names no tier is the top tier, as the stage reads it', async () => {
    const finish = new Finish({ p3d, extras: lends() })
    expect(finish.state).toBe('waiting')
    expect(await finish.settled).toBe('on')
  })
})

// ── the page ──────────────────────────────────────────────────────────

describe('the finish and what the page lends', () => {
  it('waits for the extended library, then lays one pass over every room that waited and every room after', async () => {
    const asked = lender<FinishExtras | undefined>()
    const finish = new Finish({ p3d, extras: asked.lend })
    const states: FinishState[] = []
    finish.addEventListener('change', () => states.push(finish.state))
    const first = finish.dress(view())
    expect(finish.state).toBe('waiting')
    expect(first.passes).toEqual([])
    await Promise.resolve()
    expect(asked.asked).toBe(1)
    asked.answer(extras)
    expect(await finish.settled).toBe('on')
    expect(states).toEqual(['on'])
    expect(first.passes).toHaveLength(1)
    const pass = passOf(first)
    expect(pass).toBeInstanceOf(SsaoEffect)
    expect(pass.options).toEqual({ ...FINISH_OCCLUSION })
    const second = finish.dress(view())
    expect(second.passes).toEqual([pass])
    expect(asked.asked).toBe(1)
  })

  it('keeps what the rig laid over a room, and comes after it', async () => {
    const finish = new Finish({ p3d, extras: lends() })
    await finish.settled
    const own = { name: 'the rig\'s own pass' }
    const room = view()
    room.passes = [own as never]
    finish.dress(room)
    expect(room.passes[0]).toBe(own)
    expect(room.passes[1]).toBeInstanceOf(SsaoEffect)
    finish.dress(room)
    expect(room.passes).toHaveLength(2)
  })

  it('is plain where the page lends nothing, where lending fails, and where the lender throws', async () => {
    const ways: (() => Promise<FinishExtras | undefined>)[] = [
      () => Promise.resolve(undefined),
      () => Promise.reject(new Error('no such atom')),
      () => { throw new Error('no lender') },
    ]
    for (const way of ways) {
      const finish = new Finish({ p3d, extras: way })
      const room = finish.dress(view())
      expect(await finish.settled).toBe('extras')
      expect(room.passes).toEqual([])
      expect(room.sets).toBe(0)
      expect(finish.dress(view()).passes).toEqual([])
    }
  })

  it('is plain where the extras build on another copy of the 3D library', async () => {
    const foreign = { SsaoEffect: ForeignEffect } as unknown as FinishExtras
    const finish = new Finish({ p3d, extras: lends(foreign) })
    const room = finish.dress(view())
    expect(await finish.settled).toBe('extras')
    expect(room.passes).toEqual([])
  })

  it('is plain, and says so once, where the effect cannot be made', async () => {
    class Broken extends PostEffect { constructor() { super(); throw new Error('no shader') } }
    const warned: unknown[][] = []
    const warn = console.warn
    console.warn = (...said: unknown[]) => { warned.push(said) }
    try {
      const finish = new Finish({ p3d, extras: lends({ SsaoEffect: Broken } as unknown as FinishExtras) })
      const room = finish.dress(view())
      expect(await finish.settled).toBe('extras')
      expect(room.passes).toEqual([])
    } finally { console.warn = warn }
    expect(warned).toHaveLength(1)
  })

  it('does not dress a room that was taken down while it waited', async () => {
    const asked = lender<FinishExtras | undefined>()
    const finish = new Finish({ p3d, extras: asked.lend })
    const gone = finish.dress(view())
    const kept = finish.dress(view())
    gone.destroyed = true
    asked.answer(extras)
    await finish.settled
    expect(gone.sets).toBe(0)
    expect(kept.passes).toHaveLength(1)
  })
})

// ── what it may do to the picture ─────────────────────────────────────

describe('the finish and the picture', () => {
  it('runs on the developed picture alone, so the room under it is the plain room', () => {
    expect(FINISH_OCCLUSION.stage).toBe('afterToneMapping')
  })

  it('reads the depth alone, so the canvas keeps its multisampling', () => {
    expect(FINISH_OCCLUSION.sceneNormals).toBe(false)
  })

  it('leaves a wholly shut-in point three tenths of what it showed, or more', () => {
    expect(finishFloor()).toBeGreaterThanOrEqual(0.3 - 1e-9)
    expect(finishFloor({ intensity: 0.5, power: 2 })).toBeCloseTo(0.25)
    expect(finishFloor({ intensity: 1.4, power: 1 })).toBe(0)
    expect(FINISH_OCCLUSION.intensity).toBeLessThanOrEqual(1)
  })

  it('reaches under a centimetre of desk, no further back than three, and not into a shallow hollow', () => {
    const metres = FINISH_OCCLUSION.radius / WORLD_PER_METRE
    expect(metres).toBeGreaterThan(0.006)
    expect(metres).toBeLessThan(0.012)
    expect(FINISH_OCCLUSION.maxDistance / WORLD_PER_METRE).toBeLessThan(0.03)
    expect(FINISH_OCCLUSION.bias).toBeLessThan(FINISH_OCCLUSION.radius / 5)
    expect(FINISH_OCCLUSION.bias / WORLD_PER_METRE).toBeGreaterThan(0.0005)
    expect(FINISH_OCCLUSION.maxDistance).toBeGreaterThan(FINISH_OCCLUSION.radius)
  })

  it('is worked at one texel a CSS pixel, whatever the screen', () => {
    expect(FINISH_OCCLUSION.resolution).toBe(1)
  })
})

// ── the frames ────────────────────────────────────────────────────────

describe('the finish and the frames', () => {
  it('holds a run whose middle frame is within the budget', () => {
    expect(holdsFrames([], 22)).toBe(true)
    expect(holdsFrames([16, 17, 16, 90, 17], 22)).toBe(true)
    expect(holdsFrames([16, 33, 34, 33, 17], 22)).toBe(false)
    expect(holdsFrames([20, 20, 20], 22)).toBe(true)
    expect(holdsFrames([33.3, 33.4], 22)).toBe(false)
  })

  it('stays on a device that holds its frames, span after span', async () => {
    const { finish, room, frames } = await onFinish()
    frames(16.7, FINISH_WATCH.settle + FINISH_WATCH.span * 6)
    expect(finish.state).toBe('on')
    expect(passOf(room).enabled).toBe(true)
  })

  it('is let go, for good, on a device that does not', async () => {
    const { finish, room, frames } = await onFinish()
    const states: FinishState[] = []
    finish.addEventListener('change', () => states.push(finish.state))
    frames(40, FINISH_WATCH.settle + FINISH_WATCH.span + 80)
    expect(finish.state).toBe('frames')
    expect(states).toEqual(['frames'])
    expect(passOf(room).enabled).toBe(false)
    const later = view()
    finish.dress(later)
    expect(later.passes).toEqual([])
    frames(8, FINISH_WATCH.span * 3)
    expect(finish.state).toBe('frames')
    expect(passOf(room).enabled).toBe(false)
  })

  it('passes over the frames its own shaders are made on', async () => {
    const { finish, frames } = await onFinish()
    frames(300, FINISH_WATCH.settle)
    frames(16.7, FINISH_WATCH.span * 2)
    expect(finish.state).toBe('on')
  })

  it('does not take a pause for a frame', async () => {
    const { finish, clock, room, frames } = await onFinish()
    frames(16.7, FINISH_WATCH.settle + 100)
    for (let pauses = 0; pauses < 40; pauses++) {
      clock.at += FINISH_WATCH.pause
      room.frame()
      frames(16.7, 50)
    }
    expect(finish.state).toBe('on')
  })

  it('hears every room it dressed, and whatever heard the room before', async () => {
    const { finish, clock } = await onFinish()
    const heardWith: unknown[] = []
    const still = view()
    still.onRender = function (this: unknown, renderer: unknown) { heardWith.push(this, renderer) }
    finish.dress(still)
    for (let spent = 0; spent < FINISH_WATCH.settle + FINISH_WATCH.span + 80; spent += 40) { clock.at += 40; still.frame() }
    expect(heardWith.slice(0, 2)).toEqual([still, 'renderer'])
    expect(finish.state).toBe('frames')
  })

  it('hears a room once, however often it is dressed', async () => {
    const { finish, room, frames } = await onFinish()
    finish.dress(room)
    finish.dress(room)
    expect(room.passes).toHaveLength(1)
    // Heard twice a frame, every other gap would be nothing and the middle gap with it.
    frames(40, FINISH_WATCH.settle + FINISH_WATCH.span + 80)
    expect(finish.state).toBe('frames')
  })

  it('unwatched, stays as it is whatever the frames', async () => {
    const { finish, room, frames } = await onFinish({ watch: false })
    expect(finish.watching).toBe(false)
    frames(200, FINISH_WATCH.settle + FINISH_WATCH.span * 3)
    expect(finish.state).toBe('on')
    expect(passOf(room).enabled).toBe(true)
  })

  it('starts its judging over when the watch is set', async () => {
    const { finish, frames } = await onFinish()
    frames(40, FINISH_WATCH.settle + FINISH_WATCH.span - 200)
    finish.watching = false
    frames(40, FINISH_WATCH.span)
    finish.watching = true
    frames(16.7, FINISH_WATCH.span + 100)
    expect(finish.state).toBe('on')
  })
})

// ── the rig, the setup, letting go ────────────────────────────────────

describe('the finish over a rig', () => {
  const madeRig = () => {
    const made: ReturnType<typeof view>[] = []
    const lamped: unknown[] = []
    const rig = {
      canvas: (lit: { name: string }) => ({ backgroundAlpha: 0, said: lit.name }),
      view: (_lit: { name: string }) => { const room = view(); made.push(room); return room },
      lamps: (lit: { name: string }, room: import('@pixi/3d').View3D) => { lamped.push(lit, room) },
    }
    return { rig, made, lamped }
  }

  it('gives back the same canvas and lamps, and dresses every room the rig makes', async () => {
    const { rig, made, lamped } = madeRig()
    const finish = new Finish({ p3d, extras: lends() })
    const dressed = finish.rig(rig)
    await finish.settled
    const lit = { name: 'daylight-desk' }
    expect(dressed.canvas(lit)).toEqual({ backgroundAlpha: 0, said: 'daylight-desk' })
    const shown = dressed.view(lit)
    const still = dressed.view(lit)
    expect(made).toEqual([shown, still])
    expect(shown.passes).toHaveLength(1)
    expect(still.passes).toEqual(shown.passes)
    dressed.lamps(lit, shown)
    expect(lamped).toEqual([lit, shown])
    expect(finishOf(dressed)).toBe(finish)
    expect(finishOf(rig)).toBeNull()
  })

  it('finishes a setup: everything it held, its rig dressed at its own tier', async () => {
    const { rig } = madeRig()
    const setup = { p3d, rig, setting: { name: 'daylight-desk' }, framing: 'page' }
    const top = finishedSetup(setup, { extras: lends() })
    expect(top.setting).toBe(setup.setting)
    expect(top.framing).toBe('page')
    expect(top.rig).not.toBe(rig)
    const finish = finishOf(top.rig)!
    expect(await finish.settled).toBe('on')
    expect(top.rig.view({ name: 'x' }).passes).toHaveLength(1)

    const asked = lender<FinishExtras | undefined>()
    const low = finishedSetup({ ...setup, tier: 'low' as const }, { extras: asked.lend })
    expect(finishOf(low.rig)!.state).toBe('tier')
    expect(low.rig.view({ name: 'x' }).passes).toEqual([])
    expect(asked.asked).toBe(0)
    expect(low.tier).toBe('low')
  })

  it('takes the stage\'s own setup and rig, and gives back what the stage takes', () => {
    const finishes = (setup: DecorStageSetup): DecorStageSetup => finishedSetup(setup, { extras: lends() })
    const dresses = (finish: Finish, rig: DecorStageRig): DecorStageRig => finish.rig(rig)
    expect([typeof finishes, typeof dresses]).toEqual(['function', 'function'])
  })

  it('let go, comes off every room and dresses none again', async () => {
    const finish = new Finish({ p3d, extras: lends() })
    const room = finish.dress(view())
    await finish.settled
    const pass = passOf(room)
    const states: FinishState[] = []
    finish.addEventListener('change', () => states.push(finish.state))
    finish.dispose()
    finish.dispose()
    expect(states).toEqual(['gone'])
    expect(pass.enabled).toBe(false)
    expect(pass.destroyed).toBe(1)
    const later = view()
    finish.dress(later)
    expect(later.passes).toEqual([])
    expect(later.onRender).toBeNull()
  })

  it('let go while it waited, makes nothing when the library comes', async () => {
    const asked = lender<FinishExtras | undefined>()
    const finish = new Finish({ p3d, extras: asked.lend })
    const room = finish.dress(view())
    finish.dispose()
    asked.answer(extras)
    expect(await finish.settled).toBe('gone')
    expect(room.passes).toEqual([])
    expect(room.sets).toBe(0)
  })
})

// ── the library it is made with ───────────────────────────────────────
//
// What every guarantee above rests on is the library's, not the finish's:
// that the occlusion it is handed runs on the developed picture, reads the
// depth alone, takes no more of a point than `finishFloor` says, and is a
// post effect of the 3D library the room is drawn with. Each is asked of the
// installed library, and each option is shown to be read (the other way, it
// answers otherwise), so a library that ignored or renamed one fails here.

describe('the finish and the library it is made with', () => {
  // Loaded cold, Pixi, `@pixi/3d` and the extras take seconds (presentation/
  // tiles/pixi3d-lender.spec.ts): loaded once, with time to spare.
  let real: typeof import('@pixi/3d')
  let realExtras: typeof import('@pixi/3d/extras')
  beforeAll(async () => {
    [, real, realExtras] = await Promise.all([import('pixi.js'), import('@pixi/3d'), import('@pixi/3d/extras')])
  }, 60_000)

  it('makes of the occlusion a post effect of the room\'s library, on the developed picture, from the depth alone', () => {
    const made = new realExtras.SsaoEffect({ ...FINISH_OCCLUSION })
    try {
      expect(made).toBeInstanceOf(real.PostEffect)
      expect(made.stage).toBe(FINISH_OCCLUSION.stage)
      expect(made.requiredOutputs).toBeUndefined()
      expect(made.intensity).toBeCloseTo(FINISH_OCCLUSION.intensity, 6)
      expect(made.power).toBe(FINISH_OCCLUSION.power)
      expect(made.radius).toBeCloseTo(FINISH_OCCLUSION.radius, 6)
      expect(made.maxDistance).toBeCloseTo(FINISH_OCCLUSION.maxDistance, 6)
      expect(made.bias).toBeCloseTo(FINISH_OCCLUSION.bias, 6)
      expect(made.samples).toBe(FINISH_OCCLUSION.samples)
      expect(made.enabled).toBe(true)
      expect(finishFloor({ intensity: made.intensity, power: made.power })).toBeGreaterThanOrEqual(0.3 - 1e-6)
    } finally { made.destroy() }
  })

  it('is heard on the stage and the normals it names: left to the library, they come out otherwise', () => {
    const { stage: _stage, ...unstaged } = FINISH_OCCLUSION
    const before = new realExtras.SsaoEffect(unstaged)
    const normals = new realExtras.SsaoEffect({ ...FINISH_OCCLUSION, sceneNormals: true })
    try {
      expect(before.stage).not.toBe(FINISH_OCCLUSION.stage)
      expect(normals.requiredOutputs?.length).toBe(1)
    } finally { before.destroy(); normals.destroy() }
  })

  it('is on with the library lent, and lays its pass over a room of it after the room\'s own', async () => {
    const finish = new Finish({ p3d: real, extras: () => Promise.resolve(realExtras), watch: false })
    const room = new real.View3D({})
    const own = new realExtras.SsaoEffect({ ...FINISH_OCCLUSION, stage: 'beforeToneMapping' })
    try {
      room.passes = [own]
      expect(finish.dress(room)).toBe(room)
      expect(await finish.settled).toBe('on')
      expect(room.passes).toHaveLength(2)
      expect(room.passes[0]).toBe(own)
      const pass = room.passes[1]!
      expect(pass).toBeInstanceOf(realExtras.SsaoEffect)
      expect(pass).toBeInstanceOf(real.PostEffect)
      expect(typeof room.onRender).toBe('function')
      finish.dispose()
      expect(pass.enabled).toBe(false)
      expect(finish.state).toBe('gone')
    } finally { room.destroy(); own.destroy() }
  })

  it('is on with the library loaded here, lazily, when none is lent: one copy of the 3D library', async () => {
    const finish = new Finish({ p3d: real, watch: false })
    const room = finish.dress(new real.View3D({}))
    try {
      expect(await finish.settled).toBe('on')
      expect(room.passes[0]).toBeInstanceOf(real.PostEffect)
    } finally { finish.dispose(); room.destroy() }
  })
})
