import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EVENING_LOOK, LOOK, MOTION, toNumber } from '../look/journal-look.js'
import { conformDecor, decorRole, type DecorArtifact, type DecorContext, type DecorInstance, type DecorRole } from './decor.js'
import {
  PROGRESSIVE_ORDER, ProgressiveMaking, ROLE_EXTENT, forgetHints, isProgressive, progressive, rememberedHint, wholeOf,
} from './progressive.js'
import type { DecorScene } from './scene.js'

// ── a pretend 3D library ──────────────────────────────────────────────
// The making is lent its library as an artifact is, so a spec lends it one
// that keeps a tree and writes down what was asked of it.

class FakeVector {
  x = 1; y = 1; z = 1
  set(x: number, y = x, z = x): void { this.x = x; this.y = y; this.z = z }
}

class FakeContainer {
  children: FakeContainer[] = []
  parent: FakeContainer | null = null
  visible = true
  destroyed = false
  readonly scale = new FakeVector()
  constructor(options: { parent?: FakeContainer; visible?: boolean } = {}) {
    if (options.visible === false) this.visible = false
    options.parent?.addChild(this)
  }
  addChild<T extends FakeContainer>(child: T): T {
    child.parent?.removeChild(child)
    child.parent = this
    this.children.push(child)
    return child
  }
  removeChild(child: FakeContainer): void {
    this.children = this.children.filter(one => one !== child)
    if (child.parent === this) child.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    if (this.destroyed) throw new Error('destroyed twice')
    this.destroyed = true
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
    this.parent?.removeChild(this)
  }
}

class FakeThing {
  destroyed = false
  constructor(readonly options: Record<string, unknown> = {}) {}
  destroy(): void { this.destroyed = true }
}

class FakeMaterial extends FakeThing {
  alpha: number
  alphaMode: string
  constructor(options: Record<string, unknown>) { super(options); this.alpha = options['alpha'] as number; this.alphaMode = options['alphaMode'] as string }
}

class FakeMesh extends FakeContainer {
  readonly geometry: FakeThing
  readonly material: FakeMaterial
  constructor(options: { geometry: FakeThing; material: FakeMaterial }) {
    super()
    this.geometry = options.geometry
    this.material = options.material
  }
}

const p3d = {
  Container3D: FakeContainer, Mesh3D: FakeMesh, CubeGeometry: FakeThing, PhongMaterial: FakeMaterial,
} as unknown as typeof import('@pixi/3d')

const lent = (scene?: Partial<DecorScene>): DecorContext =>
  ({ pixi: {} as typeof import('pixi.js'), p3d, scene: scene as DecorScene | undefined })

// ── pretend artifacts ─────────────────────────────────────────────────

interface Pretend {
  readonly artifact: DecorArtifact
  readonly made: (DecorInstance & { readonly calls: string[]; extentNow: { x: number; y: number; z: number } })[]
  readonly makes: { props: unknown }[]
}

function pretend(
  name: string, role: DecorRole, extent = { x: 2, y: 1, z: 0.5 }, extra: { throws?: boolean; glass?: number } = {},
): Pretend {
  const made: Pretend['made'] = []
  const makes: Pretend['makes'] = []
  const artifact: DecorArtifact = {
    name, label: name, role,
    schema: { ink: { kind: 'choice', default: 'black', options: ['black', 'brown'] } },
    still: { at: 1 },
    make(_context, props) {
      makes.push({ props })
      if (extra.throws) throw new Error('no paper')
      const calls: string[] = []
      const node = new FakeContainer() as unknown as DecorInstance['node']
      // A see-through part (a contact shadow), if asked for.
      if (extra.glass !== undefined) {
        (node as unknown as FakeContainer).addChild(new FakeMesh({
          geometry: new FakeThing(), material: new FakeMaterial({ alphaMode: 'blend', alpha: extra.glass }),
        }))
      }
      const one = {
        node,
        calls,
        extentNow: { ...extent },
        get extent() { return this.extentNow },
        rest: { yaw: 0.3, pitch: 0.2, sway: 0.05 },
        portable: role === 'tool',
        page: role === 'surface' ? { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 12, spacing: 0.1 } : undefined,
        acts: [{ key: `journal.${name}.act`, label: 'do it', run: () => undefined }],
        places: { [name]: { at: { x: 0, y: 0, z: 0 }, turn: { yaw: 0.1, pitch: 0.2 }, across: 3 } },
        update(seconds: number, time: number) { calls.push(`update ${seconds.toFixed(4)} ${time.toFixed(4)}`) },
        tap() { calls.push('tap'); return 'use' as const },
        hovered(on: boolean) { calls.push(`hovered ${on}`) },
        carried(on: boolean) { calls.push(`carried ${on}`) },
        write(words: string, invitation?: string) { calls.push(`write ${words} ${invitation}`) },
        set(props: Record<string, unknown>) { calls.push(`set ${JSON.stringify(props)}`) },
        dispose() {
          if (calls.includes('dispose')) return
          calls.push('dispose'); (node as unknown as FakeContainer).destroy({ children: true })
        },
      }
      made.push(one)
      return one
    },
  }
  return { artifact, made, makes }
}

const STEP = 1 / 60
/** Step every instance once, as a frame does, `count` times. */
function step(instances: readonly DecorInstance[], count = 1, from = { time: 0 }): void {
  for (let i = 0; i < count; i++) {
    const seconds = from.time === 0 && i === 0 ? 0 : STEP
    from.time += seconds
    for (const one of instances) one.update(seconds, from.time)
  }
}

const veilOf = (instance: DecorInstance): FakeMesh | undefined =>
  (instance.node as unknown as FakeContainer).children.find((child): child is FakeMesh => child instanceof FakeMesh)
const holderOf = (instance: DecorInstance): FakeContainer =>
  (instance.node as unknown as FakeContainer).children.find(child => !(child instanceof FakeMesh))!

beforeEach(() => forgetHints())
afterEach(() => vi.restoreAllMocks())

describe('wrapping', () => {
  it('hands back the same artifact, made progressively', () => {
    const { artifact } = pretend('sheet', 'surface')
    const making = new ProgressiveMaking()
    const wrapped = making.wrap(artifact)
    expect(wrapped.name).toBe('sheet')
    expect(wrapped.role).toBe('surface')
    expect(wrapped.schema).toBe(artifact.schema)
    expect(wrapped.make).not.toBe(artifact.make)
    expect(wholeOf(wrapped)).toBe(artifact)
    expect(wholeOf(artifact)).toBe(artifact)
    expect(isProgressive(wrapped)).toBe(true)
    expect(isProgressive(artifact)).toBe(false)
    expect(wholeOf(making.wrap(wrapped))).toBe(artifact)
  })

  it('keeps its fields as its own, so a copy spread from it keeps them', () => {
    const { artifact } = pretend('room', 'prop')
    const wrapped = new ProgressiveMaking().wrap(artifact)
    const spread = { ...wrapped }
    expect(spread.name).toBe('room')
    expect(spread.label).toBe('room')
    expect(spread.role).toBe('prop')
    expect(spread.schema).toBe(artifact.schema)
    expect(spread.still).toBe(artifact.still)
    expect(spread.make).toBe(wrapped.make)
    // As the scene's room card is: a spread with a make of its own round it.
    const card: DecorArtifact = { ...wrapped, make: (context, props) => wrapped.make(context, props) }
    expect(decorRole(card)).toBe('prop')
    expect(card.name).toBe('room')
  })

  it('orders every role', () => {
    expect([...PROGRESSIVE_ORDER].sort()).toEqual(Object.keys(ROLE_EXTENT).sort())
  })

  it('keeps the contract: a wrapped artifact conforms as its own does', () => {
    const { artifact } = pretend('sheet', 'surface')
    const fixtures = [{ name: 'plain' }, { name: 'brown', props: { ink: 'brown' } }]
    expect(conformDecor(artifact, fixtures, { context: lent() })).toEqual([])
    expect(conformDecor(new ProgressiveMaking().wrap(artifact), fixtures, { context: lent() })).toEqual([])
  })
})

describe('the first frame', () => {
  it('has no places while it is a stand-in, and its own once it is made', () => {
    const sheet = pretend('sheet', 'surface')
    const made = progressive([sheet.artifact]).artifacts[0]!.make(lent())
    expect(made.places).toBeUndefined()
    step([made])
    step([made])
    expect(sheet.makes).toHaveLength(1)
    expect(made.places).toEqual({ sheet: { at: { x: 0, y: 0, z: 0 }, turn: { yaw: 0.1, pitch: 0.2 }, across: 3 } })
  })

  it('passes the artifact\'s own measure on, as it stands each time it is read; a stand-in and an artifact with none tell none', () => {
    const sheet = pretend('sheet', 'surface'), plain = pretend('plain', 'surface')
    const [made, other] = progressive([sheet.artifact, plain.artifact]).artifacts.map(one => one.make(lent())) as [DecorInstance & { readonly measure?: unknown }, DecorInstance & { readonly measure?: unknown }]
    expect(made.measure).toBeUndefined()
    step([made, other])
    step([made, other])
    step([made, other])
    expect(sheet.makes).toHaveLength(1)
    const inner = sheet.made[0] as unknown as { measure?: unknown }
    inner.measure = { head: -6, end: 5, radius: 1 }
    expect(made.measure).toEqual({ head: -6, end: 5, radius: 1 })
    // Read each time, never kept: it changes as the thing does (a cigar burns down).
    inner.measure = { head: -6, end: 3, radius: 1 }
    expect(made.measure).toEqual({ head: -6, end: 3, radius: 1 })
    expect(plain.makes).toHaveLength(1)
    expect(other.measure).toBeUndefined()
  })

  it('is the stand-ins alone: nothing is made until the second step', () => {
    const sheet = pretend('sheet', 'surface')
    const { artifacts } = progressive([sheet.artifact])
    const made = artifacts[0]!.make(lent())
    expect(sheet.makes).toHaveLength(0)
    expect(made.extent).toEqual(ROLE_EXTENT.surface)
    step([made])
    expect(sheet.makes).toHaveLength(0)
    step([made])
    expect(sheet.makes).toHaveLength(1)
  })

  it('draws a stand-in as a half-seen box of the room\'s quiet well colour', () => {
    const { artifacts } = progressive([pretend('sheet', 'surface').artifact])
    const made = artifacts[0]!.make(lent({ look: { ...LOOK, ...EVENING_LOOK } }))
    const veil = veilOf(made)!
    expect(veil.material.options).toMatchObject({ baseColor: toNumber(EVENING_LOOK.sunk), alphaMode: 'blend', alpha: 0.5 })
    expect(veil.scale.x / veil.scale.y).toBeCloseTo(ROLE_EXTENT.surface.x / ROLE_EXTENT.surface.y, 6)
    // With no scene, the base look.
    const bare = progressive([pretend('other', 'surface').artifact]).artifacts[0]!.make(lent())
    expect(veilOf(bare)!.material.options['baseColor']).toBe(toNumber(LOOK.sunk))
  })
})

describe('making in turn', () => {
  it('makes one a step, in the order of their roles, whatever order they came in', () => {
    const seal = pretend('flavour', 'seal'), header = pretend('title', 'header')
    const sheet = pretend('sheet', 'surface'), cigar = pretend('cigar', 'beside-header')
    const { artifacts } = progressive([seal.artifact, sheet.artifact, cigar.artifact, header.artifact])
    const made = artifacts.map(artifact => artifact.make(lent()))
    const clock = { time: 0 }
    const order = (): string[] => [header, sheet, cigar, seal].filter(one => one.makes.length).map(one => one.artifact.name)
    step(made, 1, clock)
    expect(order()).toEqual([])
    step(made, 1, clock)
    expect(order()).toEqual(['title'])
    step(made, 1, clock)
    expect(order()).toEqual(['title', 'sheet'])
    step(made, 1, clock)
    expect(order()).toEqual(['title', 'sheet', 'cigar'])
    step(made, 1, clock)
    expect(order()).toEqual(['title', 'sheet', 'cigar', 'flavour'])
  })

  it('makes perTurn a step', () => {
    const all = ['a', 'b', 'c'].map(name => pretend(name, 'seal'))
    const { artifacts } = progressive(all.map(one => one.artifact), { perTurn: 2 })
    const made = artifacts.map(artifact => artifact.make(lent()))
    const clock = { time: 0 }
    step(made, 2, clock)
    expect(all.map(one => one.makes.length)).toEqual([1, 1, 0])
    step(made, 1, clock)
    expect(all.map(one => one.makes.length)).toEqual([1, 1, 1])
  })

  it('is settled by steps, never by a clock: the same cast stepped the same way is made on the same steps', () => {
    const run = (): string[] => {
      const log: string[] = []
      const all = (['seal', 'header', 'tool'] as const).map((role, i) => pretend(`w${i}`, role))
      const { artifacts } = progressive(all.map(one => one.artifact))
      const made = artifacts.map(artifact => artifact.make(lent()))
      const clock = { time: 0 }
      for (let s = 0; s < 5; s++) {
        step(made, 1, clock)
        log.push(all.map(one => one.makes.length).join(''))
      }
      return log
    }
    expect(run()).toEqual(run())
  })

  it('a cast made after another was stepped is not queued behind it', () => {
    const one = pretend('one', 'seal'), two = pretend('two', 'seal')
    const making = new ProgressiveMaking()
    const shown = [one, two].map(p => making.wrap(p.artifact).make(lent()))
    step(shown, 1)
    // A still: a second cast of the same artifacts, made and stepped at once.
    const before = one.makes.length + two.makes.length
    const cast = [one, two].map(p => making.wrap(p.artifact).make(lent()))
    step(cast, 3)
    expect(one.makes.length + two.makes.length - before).toBe(2)
    // The cast on show still waits for its own steps.
    expect(one.made.length + two.made.length).toBe(2)
  })

  it('a cast closes at the end of the task that made it: a still taken before the first frame is not mixed into it', async () => {
    /** How many of each were made after each step of the cast, stepped alone. */
    const steps = (cast: readonly DecorInstance[], pretends: readonly Pretend[], count: number): string[] => {
      const log: string[] = []
      const clock = { time: 0 }
      const base = pretends.map(one => one.makes.length)
      for (let s = 0; s < count; s++) {
        step(cast, 1, clock)
        log.push(pretends.map((one, i) => one.makes.length - base[i]!).join(''))
      }
      return log
    }
    const kinds = [['header', 'header'], ['sheet', 'surface'], ['cigar', 'beside-header']] as const
    // A lone cast, for the turns a cast is made on.
    const loneOnes = kinds.map(([name, role]) => pretend(name, role))
    const lone = new ProgressiveMaking()
    const alone = steps(loneOnes.map(one => lone.wrap(one.artifact).make(lent())), loneOnes, 4)
    expect(alone).toEqual(['000', '100', '110', '111'])

    // The room on show: cast A, made in one go (as the stage seats it), never stepped.
    const ones = kinds.map(([name, role]) => pretend(name, role))
    const making = new ProgressiveMaking()
    const a = ones.map(one => making.wrap(one.artifact).make(lent()))
    // The stage's create was awaited: the task that made A is over.
    await Promise.resolve()
    // A still: cast B, made and stepped before A's first frame.
    const b = ones.map(one => making.wrap(one.artifact).make(lent()))
    expect(steps(b, ones, 4)).toEqual(alone)
    // A is made on its own turns, as if B had never been.
    expect(steps(a, ones, 4)).toEqual(alone)
  })

  it('hands each thing the frame\'s own time, and the step it was made on', () => {
    const sheet = pretend('sheet', 'surface')
    const made = progressive([sheet.artifact]).artifacts[0]!.make(lent())
    step([made], 3)
    expect(sheet.made[0]!.calls).toEqual([`update ${STEP.toFixed(4)} ${STEP.toFixed(4)}`, `update ${STEP.toFixed(4)} ${(2 * STEP).toFixed(4)}`])
  })

  it('makes the roles asked for at once, as without it', () => {
    const sheet = pretend('sheet', 'surface')
    const made = progressive([sheet.artifact], { atOnce: ['surface'] }).artifacts[0]!.make(lent())
    expect(sheet.makes).toHaveLength(1)
    expect(made).toBe(sheet.made[0])
  })
})

describe('giving way without a jump', () => {
  it('keeps the thing out of sight while the box grows opaque and takes its size, then fades from round it', () => {
    const extent = { x: 1, y: 2, z: 0.2 }
    const sheet = pretend('sheet', 'surface', extent)
    const made = progressive([sheet.artifact]).artifacts[0]!.make(lent())
    const veil = veilOf(made)!
    const holder = holderOf(made)
    const clock = { time: 0 }
    step([made], 2, clock)
    expect(holder.visible).toBe(false)
    expect(veil.material.alpha).toBeCloseTo(0.5, 6)
    expect(made.extent).toEqual(ROLE_EXTENT.surface)

    // Halfway through the veil: more opaque, part of the way to its size.
    step([made], Math.round((MOTION.state / 1000 / 2) * 60), clock)
    expect(holder.visible).toBe(false)
    expect(veil.material.alpha).toBeGreaterThan(0.5)
    expect(veil.material.alpha).toBeLessThan(1)
    expect(made.extent.x).toBeLessThan(ROLE_EXTENT.surface.x)
    expect(made.extent.x).toBeGreaterThan(extent.x)
    // Drawn within the size it says it takes.
    expect(holder.scale.x * extent.y).toBeLessThanOrEqual(made.extent.y + 1e-9)

    // The veil done: the thing is shown, at its own size, inside an opaque box.
    step([made], Math.ceil((MOTION.state / 1000 / 2) * 60) + 1, clock)
    expect(holder.visible).toBe(true)
    expect(made.extent).toEqual(extent)
    expect(holder.scale.x).toBeCloseTo(1, 6)

    // The reveal done: the box is gone and the size is the thing's own, live.
    step([made], Math.ceil((MOTION.settle / 1000) * 60) + 1, clock)
    expect(veilOf(made)).toBeUndefined()
    expect(veil.destroyed).toBe(true)
    sheet.made[0]!.extentNow = { x: 3, y: 2, z: 0.2 }
    expect(made.extent).toEqual({ x: 3, y: 2, z: 0.2 })
  })

  it('never changes the size it says it takes by more than a small step from one frame to the next', () => {
    const sheet = pretend('sheet', 'surface', { x: 1, y: 2, z: 0.2 })
    const made = progressive([sheet.artifact]).artifacts[0]!.make(lent())
    let last = made.extent.x
    let most = 0
    for (let i = 0; i < 60; i++) {
      step([made], 1, { time: i === 0 ? 0 : 1 })
      most = Math.max(most, Math.abs(made.extent.x - last))
      last = made.extent.x
    }
    expect(last).toBe(1)
    expect(most).toBeLessThan((ROLE_EXTENT.surface.x - 1) / 2)
  })

  it('with less motion asked for, the box does not grow: the thing takes its size the moment the box is opaque', () => {
    const sheet = pretend('sheet', 'surface', { x: 1, y: 2, z: 0.2 })
    const made = progressive([sheet.artifact]).artifacts[0]!.make(lent({ calm: true }))
    const clock = { time: 0 }
    step([made], 2 + Math.round((MOTION.state / 1000 / 2) * 60), clock)
    expect(made.extent).toEqual(ROLE_EXTENT.surface)
    step([made], Math.ceil((MOTION.state / 1000 / 2) * 60) + 1, clock)
    expect(made.extent).toEqual({ x: 1, y: 2, z: 0.2 })
    expect(holderOf(made).visible).toBe(true)
  })

  it('fades in what is see-through in the thing as the box fades out, and leaves it as the thing set it', () => {
    const glow = pretend('glow', 'seal')
    const made = progressive([glow.artifact]).artifacts[0]!.make(lent())
    const clock = { time: 0 }
    step([made], 2, clock)
    // The thing: a solid part, a shadow it leaves alone, a glow it sets itself every step.
    const thing = glow.made[0]!
    const solid = new FakeMaterial({ alphaMode: 'opaque', alpha: 1 })
    const shadow = new FakeMaterial({ alphaMode: 'blend', alpha: 0.4 })
    const shine = new FakeMaterial({ alphaMode: 'blend', alpha: 0.8 })
    const root = thing.node as unknown as FakeContainer
    root.addChild(new FakeMesh({ geometry: new FakeThing(), material: solid }))
    const inner = root.addChild(new FakeContainer())
    inner.addChild(new FakeMesh({ geometry: new FakeThing(), material: shadow }))
    inner.addChild(new FakeMesh({ geometry: new FakeThing(), material: shine }))
    const ownUpdate = thing.update.bind(thing)
    ;(thing as { update: DecorInstance['update'] }).update = (seconds, time) => { ownUpdate(seconds, time); shine.alpha = 0.8 }

    // Through the veil: the thing is out of sight, nothing of it is faded.
    step([made], Math.ceil((MOTION.state / 1000) * 60) + 1, clock)
    expect(holderOf(made).visible).toBe(true)
    expect(shadow.alpha).toBeLessThan(0.4)
    expect(shine.alpha).toBeLessThan(0.8)
    expect(solid.alpha).toBe(1)
    // Halfway through the reveal, the see-through part is part of the way in.
    step([made], Math.round((MOTION.settle / 1000 / 2) * 60), clock)
    expect(shadow.alpha).toBeGreaterThan(0)
    expect(shadow.alpha).toBeLessThan(0.4)
    expect(shine.alpha).toBeGreaterThan(0)
    expect(shine.alpha).toBeLessThan(0.8)
    // Whole: as the thing set it, and left alone from then on.
    step([made], Math.ceil((MOTION.settle / 1000) * 60) + 2, clock)
    expect(veilOf(made)).toBeUndefined()
    expect(shadow.alpha).toBeCloseTo(0.4, 9)
    expect(shine.alpha).toBeCloseTo(0.8, 9)
    shadow.alpha = 0.25
    step([made], 3, clock)
    expect(shadow.alpha).toBe(0.25)
  })
})

describe('the guess', () => {
  it('is what the same thing took the last time it was made with the same props', () => {
    const sheet = pretend('sheet', 'surface', { x: 1, y: 2, z: 0.2 })
    const first = progressive([sheet.artifact]).artifacts[0]!.make(lent())
    expect(first.page).toBeUndefined()
    step([first], 2)
    expect(rememberedHint('sheet')).toMatchObject({ extent: { x: 1, y: 2, z: 0.2 }, rest: { yaw: 0.3, pitch: 0.2, sway: 0.05 } })
    const again = progressive([sheet.artifact]).artifacts[0]!.make(lent())
    expect(again.extent).toEqual({ x: 1, y: 2, z: 0.2 })
    expect(again.rest).toEqual({ yaw: 0.3, pitch: 0.2, sway: 0.05 })
    expect(again.page).toMatchObject({ lines: 12 })
    // Other props are another thing.
    expect(progressive([sheet.artifact]).artifacts[0]!.make(lent(), { ink: 'brown' }).extent).toEqual(ROLE_EXTENT.surface)
  })

  it('is the caller\'s hint where nothing is remembered', () => {
    const pen = pretend('pen', 'tool')
    const made = progressive([pen.artifact], { hints: { pen: { extent: { x: 5, y: 0.2, z: 0.2 }, portable: true } } }).artifacts[0]!.make(lent())
    expect(made.extent).toEqual({ x: 5, y: 0.2, z: 0.2 })
    expect(made.portable).toBe(true)
  })
})

describe('what a stand-in is told', () => {
  it('is handed to its thing once it is made, and after that straight through', () => {
    const sheet = pretend('sheet', 'surface')
    const made = progressive([sheet.artifact]).artifacts[0]!.make(lent())
    made.write?.('a long smoke', 'write here')
    made.set?.({ ink: 'brown' })
    made.hovered?.(true)
    made.carried?.(false)
    expect(made.acts).toEqual([])
    expect(made.tap?.(made.node)).toBeUndefined()
    step([made], 2)
    const thing = sheet.made[0]!
    expect(thing.calls.slice(0, 4)).toEqual(['set {"ink":"brown"}', 'write a long smoke write here', 'hovered true', 'carried false'])
    made.write?.('more')
    made.set?.({ ink: 'black' })
    expect(made.tap?.(made.node)).toBe('use')
    expect(made.acts).toBe(thing.acts)
    expect(made.page).toBe(thing.page)
    expect(made.portable).toBe(false)
    expect(thing.calls).toContain('write more undefined')
    expect(thing.calls).toContain('set {"ink":"black"}')
  })

  it('makes its thing with the props it was made with', () => {
    const sheet = pretend('sheet', 'surface')
    const made = progressive([sheet.artifact]).artifacts[0]!.make(lent(), { ink: 'brown' })
    step([made], 2)
    expect(sheet.makes[0]!.props).toEqual({ ink: 'brown' })
  })
})

describe('a thing that cannot be made', () => {
  it('leaves nothing: its stand-in fades away and the making goes on', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const broken = pretend('broken', 'header', undefined, { throws: true }), sheet = pretend('sheet', 'surface')
    const { artifacts, making } = progressive([broken.artifact, sheet.artifact])
    const heard = vi.fn()
    making.addEventListener('change', heard)
    const made = artifacts.map(artifact => artifact.make(lent()))
    step(made, 2)
    expect(console.warn).toHaveBeenCalled()
    expect(heard).toHaveBeenCalledTimes(1)
    expect(making.pending).toBe(1)
    step(made, Math.ceil((MOTION.settle / 1000) * 60) + 2)
    expect(veilOf(made[0]!)).toBeUndefined()
    expect(sheet.makes).toHaveLength(1)
  })

  it('keeps its place empty: no page to write on, not carried, no rest, whatever was guessed', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const broken = pretend('broken', 'surface', undefined, { throws: true })
    const hint = {
      extent: { x: 1, y: 2, z: 0.1 }, portable: true, rest: { yaw: 0.1, pitch: 0.2, sway: 0 },
      page: { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 8, spacing: 0.1 },
    }
    const made = progressive([broken.artifact], { hints: { broken: hint } }).artifacts[0]!.make(lent())
    // Before it is tried, the guess is read.
    expect(made.page).toMatchObject({ lines: 8 })
    expect(made.portable).toBe(true)
    step([made], 2)
    expect(broken.makes).toHaveLength(1)
    expect(made.page).toBeUndefined()
    expect(made.portable).toBe(false)
    expect(made.rest).toBeUndefined()
    expect(made.acts).toEqual([])
  })
})

describe('letting go', () => {
  it('lets go of the stand-in before its thing is made, and the thing is never made', () => {
    const sheet = pretend('sheet', 'surface')
    const { artifacts, making } = progressive([sheet.artifact])
    const made = artifacts[0]!.make(lent())
    const veil = veilOf(made)!
    made.dispose()
    made.dispose()
    expect((made.node as unknown as FakeContainer).destroyed).toBe(true)
    expect(veil.material.destroyed).toBe(true)
    expect(veil.geometry.destroyed).toBe(true)
    step([made], 5)
    expect(sheet.makes).toHaveLength(0)
    expect(making.pending).toBe(0)
  })

  it('lets go of its thing once it is made, each once', () => {
    const sheet = pretend('sheet', 'surface')
    const made = progressive([sheet.artifact]).artifacts[0]!.make(lent())
    step([made], 3)
    expect(() => { made.dispose(); made.dispose() }).not.toThrow()
    expect(sheet.made[0]!.calls.filter(call => call === 'dispose')).toHaveLength(1)
    expect((made.node as unknown as FakeContainer).destroyed).toBe(true)
  })
})

describe('finish and whole', () => {
  it('finish makes everything waiting at once, at its own size, with no box', async () => {
    const all = (['seal', 'header', 'surface'] as const).map((role, i) => pretend(`w${i}`, role, { x: 1, y: 1, z: 1 }))
    const { artifacts, making } = progressive(all.map(one => one.artifact))
    const made = artifacts.map(artifact => artifact.make(lent()))
    expect(making.pending).toBe(3)
    const whole = making.whole()
    making.finish()
    await whole
    expect(making.pending).toBe(0)
    expect(all.map(one => one.makes.length)).toEqual([1, 1, 1])
    for (const one of made) {
      expect(veilOf(one)).toBeUndefined()
      expect(holderOf(one).visible).toBe(true)
      expect(one.extent).toEqual({ x: 1, y: 1, z: 1 })
    }
    await expect(making.whole()).resolves.toBeUndefined()
  })

  it('finish in the middle of making leaves no box anywhere, and everything see-through as its thing set it', async () => {
    const header = pretend('title', 'header', { x: 4, y: 1, z: 0.1 }, { glass: 0.4 })
    const seal = pretend('flavour', 'seal', { x: 1, y: 1, z: 0.3 }, { glass: 0.6 })
    const tool = pretend('pen', 'tool', { x: 3, y: 0.2, z: 0.2 })
    const prop = pretend('ashtray', 'prop', { x: 1, y: 1, z: 0.5 })
    const { artifacts, making } = progressive([header, seal, tool, prop].map(one => one.artifact))
    const made = artifacts.map(artifact => artifact.make(lent()))
    const clock = { time: 0 }
    // Made in the order of their roles: the header (on step 1) and the pen
    // (step 2) through their veils and fading in; the seal (step 3) and the
    // ashtray (step 4) still veiled.
    const veilSteps = Math.ceil((MOTION.state / 1000) * 60) + 1
    step(made, 1 + veilSteps + 1, clock)
    const glass = (one: Pretend): FakeMaterial =>
      ((one.made[0]!.node as unknown as FakeContainer).children[0] as FakeMesh).material
    expect(veilOf(made[0]!)).toBeDefined()
    expect(glass(header).alpha).toBeLessThan(0.4)
    expect(holderOf(made[2]!).visible).toBe(true)
    expect(veilOf(made[2]!)).toBeDefined()
    expect(holderOf(made[1]!).visible).toBe(false)
    expect(holderOf(made[3]!).visible).toBe(false)
    expect(making.pending).toBe(0)
    expect(making.unsettled).toBe(4)
    const shown: string[] = []
    making.addEventListener('shown', event => shown.push((event as CustomEvent<{ name: string }>).detail.name))
    const whole = vi.fn()
    making.addEventListener('whole', whole)

    making.finish()
    await making.whole()
    expect(making.pending).toBe(0)
    expect(making.unsettled).toBe(0)
    expect(whole).toHaveBeenCalledTimes(1)
    for (const [i, one] of made.entries()) {
      expect(veilOf(one)).toBeUndefined()
      expect(holderOf(one).visible).toBe(true)
      expect(holderOf(one).scale.x).toBe(1)
      expect(one.extent).toEqual([header, seal, tool, prop][i]!.made[0]!.extent)
    }
    expect(glass(header).alpha).toBeCloseTo(0.4, 9)
    expect(glass(seal).alpha).toBeCloseTo(0.6, 9)
    // Each still veiled says once that it stands at its own size; the header
    // and the pen had said so at the end of their veils.
    expect(shown.sort()).toEqual(['ashtray', 'flavour'])
    // Steps after change nothing.
    step(made, 3, clock)
    expect(glass(header).alpha).toBeCloseTo(0.4, 9)
  })

  it('says change when a thing is made, shown once it stands at its own size, and whole when no box is left', () => {
    const own = { x: 1, y: 2, z: 0.2 }
    const sheet = pretend('sheet', 'surface', own)
    const { artifacts, making } = progressive([sheet.artifact])
    const heard: { said: string; extent: { x: number; y: number; z: number } }[] = []
    const made = artifacts[0]!.make(lent())
    for (const said of ['change', 'shown', 'whole']) {
      making.addEventListener(said, () => heard.push({ said, extent: { ...made.extent } }))
    }
    const clock = { time: 0 }
    step([made], 2, clock)
    // Made: said, but the size is still the guess.
    expect(heard.map(one => one.said)).toEqual(['change'])
    expect(heard[0]!.extent).toEqual(ROLE_EXTENT.surface)
    let steps = 0
    while (!heard.some(one => one.said === 'shown') && steps++ < 120) step([made], 1, clock)
    const shown = heard.find(one => one.said === 'shown')!
    expect(shown.extent).toEqual(own)
    expect(veilOf(made)).toBeDefined()
    expect(heard.some(one => one.said === 'whole')).toBe(false)
    step([made], Math.ceil((MOTION.settle / 1000) * 60) + 1, clock)
    expect(heard.map(one => one.said)).toEqual(['change', 'shown', 'whole'])
    expect(heard[2]!.extent).toEqual(own)
    expect(veilOf(made)).toBeUndefined()
    step([made], 5, clock)
    expect(heard).toHaveLength(3)
  })

  it('says whole when the last box is gone, not when the last thing is made', () => {
    const { artifacts, making } = progressive([pretend('a', 'seal').artifact, pretend('b', 'tool').artifact])
    const heard = vi.fn()
    making.addEventListener('whole', heard)
    const made = artifacts.map(artifact => artifact.make(lent()))
    step(made, 3)
    expect(making.pending).toBe(0)
    expect(heard).not.toHaveBeenCalled()
    step(made, Math.ceil(((MOTION.state + MOTION.settle) / 1000) * 60) + 2)
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('a still let go after its picture answers whole() but does not say whole again', async () => {
    const one = pretend('a', 'seal')
    const { making, artifacts } = progressive([one.artifact])
    const shown = artifacts[0]!.make(lent())
    making.finish()
    const heard = vi.fn()
    making.addEventListener('whole', heard)
    await Promise.resolve()
    const still = making.wrap(one.artifact).make(lent())
    step([still], 2)
    still.dispose()
    await expect(making.whole()).resolves.toBeUndefined()
    expect(heard).not.toHaveBeenCalled()
    expect(veilOf(shown)).toBeUndefined()
  })
})
