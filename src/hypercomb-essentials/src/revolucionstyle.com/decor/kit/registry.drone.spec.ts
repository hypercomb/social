// revolucionstyle.com/decor/kit/registry.drone.spec.ts
//
// THE DECORATION REGISTRY'S BEE. It keeps the one registry under its key and
// declares the journal's two layer slots, `page` and the settings slot
// `decor`, whichever of it and the slot registry loads first; it registers
// itself and does nothing when pulsed; and it stays AWAKE. Awake is proven
// two ways: by the build's own judges (scripts/passive-queen.ts, the rules
// scripts/prepare.ts applies), and by the barrels prepare.ts generated, which
// list it, and each artifact's bee, at startup and none of the artifacts'
// code.
//
// THE HAND-OFF. The scene no longer makes the registry, so it may be up
// before the registry's bee is, or before any artifact has offered itself.
// Either way it waits, and opens once the words are there; it never sends the
// participant back to the hexagons for a bee that is only late. Those cases
// run the real scene in the characterisation world (../characterisation).

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// The characterisation's boot, for its warm-up alone: importing it warms the
// runner with everything the scene brings, once, before this file's first
// case (today.test.ts `warmToday`), so the first hand-off case does not pay
// for that inside its own time.
import '../characterisation/today.test.js'
import { FakeResizeObserver, TestBlob, World, settle } from '../characterisation/world.test.js'
import { DECOR_REGISTRY_KEY, DecorRegistry } from './decor.js'

// The scene asks for the 3D library when it opens. Nothing here draws, so the
// library is a token handed on to the stage stand-in.
vi.mock('@pixi/3d', () => ({ lentToTheStage: true }))

const here = dirname(fileURLToPath(import.meta.url))
const ESSENTIALS_SRC = join(here, '..', '..', '..')
const BEE_KEY = '@revolucionstyle.com/DecorRegistryDrone'
const SLOT_REGISTRY_KEY = '@diamondcoreprocessor.com/LayerSlotRegistry'
/** The two slots the bee declares, in the order it declares them. */
const SLOTS = [{ slot: 'page', triggers: [] }, { slot: 'decor', triggers: [] }]

/** The hive's IoC as far as a bee asks of it: the first registration of a
 *  key wins, and `whenReady` waits for a key that is not there yet. */
function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    services,
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      const ready = waiting.get(key) ?? []
      waiting.delete(key)
      for (const then of ready) then(value)
    },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

/** The slot registry, as far as the bee asks of it. */
const slotsStandIn = () => {
  const slots: { slot: string; triggers: readonly string[] }[] = []
  return { slots, register: (slot: { slot: string; triggers: readonly string[] }) => { slots.push(slot) } }
}

describe('the decoration registry\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('keeps one registry under the registry\'s key', async () => {
    await import('./registry.drone.js')
    const registry = ioc.get(DECOR_REGISTRY_KEY) as DecorRegistry
    expect(registry).toBeDefined()
    expect(typeof registry.offer).toBe('function')
    expect(typeof registry.load).toBe('function')
    expect(registry.names()).toEqual([])
  })

  it('declares the page slot and the settings slot, neither with a trigger, when the slot registry is already there', async () => {
    const slots = slotsStandIn()
    ioc.register(SLOT_REGISTRY_KEY, slots)
    await import('./registry.drone.js')
    expect(slots.slots).toEqual(SLOTS)
  })

  it('declares the page slot and the settings slot, neither with a trigger, when the slot registry comes later', async () => {
    await import('./registry.drone.js')
    const slots = slotsStandIn()
    ioc.register(SLOT_REGISTRY_KEY, slots)
    expect(slots.slots).toEqual(SLOTS)
  })

  it('declares the settings slot the contract names', async () => {
    const slots = slotsStandIn()
    ioc.register(SLOT_REGISTRY_KEY, slots)
    await import('./registry.drone.js')
    const { DECOR_SETTINGS_SLOT_DECLARATION } = await import('./decor.js')
    expect(slots.slots).toContain(DECOR_SETTINGS_SLOT_DECLARATION)
  })

  it('takes offers made before it loaded: an artifact\'s bee waits for it', async () => {
    ioc.whenReady(DECOR_REGISTRY_KEY, value => {
      ;(value as DecorRegistry).offer({ name: 'ashtray', role: 'prop', load: async () => ({ name: 'ashtray', label: 'an ashtray', make: () => { throw new Error('not made here') } }) })
    })
    await import('./registry.drone.js')
    const registry = ioc.get(DECOR_REGISTRY_KEY) as DecorRegistry
    expect(registry.has('ashtray')).toBe(true)
    expect((await registry.load(['ashtray'])).map(artifact => artifact.name)).toEqual(['ashtray'])
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./registry.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.DecorRegistryDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the hand-off to the scene', () => {
  const JOURNAL = ['cigar-journal']
  const TRAITS = ['cigar', 'scroll', 'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']
  const SCENE_KEY = '@revolucionstyle.com/JournalSceneDrone'

  let world: World
  let scene: { pulse(grammar: string): Promise<void>; markDisposed(): void } | undefined
  let logged: unknown[]
  let unwatch: (() => void) | undefined

  /** The world the characterisation specs drive the scene in, with the
   *  stage's maker stood in for. Nothing of the journal is loaded yet. */
  async function start(): Promise<void> {
    vi.resetModules()
    Reflect.deleteProperty(globalThis, '__hypercombEffectBus')
    vi.stubGlobal('Blob', TestBlob)
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    world = new World()
    world.hive.tile([...JOURNAL, 'scroll'])
    world.install()
    const core = await import('@hypercomb/core')
    await import('@pixi/3d')
    world.ioc.register(core.TRAITS_IOC_KEY, world.traits)
    logged = []
    unwatch = core.EffectBus.on('activity:log', payload => { logged.push(payload) })
    const stage = await import('../stage/decor-stage.js')
    vi.spyOn(stage.DecorStage, 'create').mockImplementation(
      async (_lib, host, artifacts) => world.makeStage(host, artifacts) as never,
    )
  }

  /** Each artifact's bee, in the barrel's order. */
  const artifactBees = async (): Promise<void> => {
    await import('../artifacts/cigar/cigar.drone.js')
    await import('../artifacts/scroll/scroll.drone.js')
    await import('../artifacts/seal/seal.drone.js')
  }

  /** The scene's bee loaded and pulsed, as the hive pulses every bee, then
   *  the journal chosen on the journal's tile. The word's bee comes first:
   *  it is awake at startup and registers the view whose traits the scene
   *  asks for, which the scene's bee no longer does itself. */
  async function openScene(): Promise<void> {
    await import('../scene/word/journal-word.drone.js')
    await import('../scene/journal-scene.drone.js')
    scene = world.ioc.get(SCENE_KEY)
    if (!scene) throw new Error('the scene did not register itself')
    await scene.pulse('')
    world.lineage.stand(JOURNAL)
    world.view.setMode('journal')
    await settle()
  }

  /** Still in the journal, nothing made, nothing said yet: the scene's frame
   *  stands, waiting (W1-27: the scene waits framed, and says why only after a
   *  moment), and no stage has been made in it. */
  const waiting = (): void => {
    expect(world.view.mode).toBe('journal')
    expect(world.stages).toHaveLength(0)
    expect(world.host).not.toBeNull()
    expect(logged).toEqual([])
  }

  /** Until a stage stands with every word the view asks for. */
  const opened = async (): Promise<void> => {
    await vi.waitFor(() => { expect(world.stage.asked).toEqual(TRAITS) }, { timeout: 5000, interval: 2 })
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.stage.asked).toEqual(TRAITS)
    expect(world.stage.disposed).toBe(false)
    expect(world.host).not.toBeNull()
    for (const earlier of world.stages.slice(0, -1)) expect(earlier.disposed).toBe(true)
    expect(logged).toEqual([])
  }

  afterEach(() => {
    scene?.markDisposed()
    scene = undefined
    unwatch?.()
    unwatch = undefined
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    world.uninstall()
    Reflect.deleteProperty(window, 'ioc')
  })

  it('a scene that is up before the registry\'s bee waits for it, and opens once it is here', async () => {
    await start()
    // The order the startup barrel loads them in: the artifacts' bees, the
    // scene, and the registry's bee last.
    await artifactBees()
    await openScene()
    waiting()

    await import('./registry.drone.js')
    await opened()
    expect(world.stages).toHaveLength(1)
  })

  it('a scene whose registry has nothing on offer yet waits for the words, and opens with all of them', async () => {
    await start()
    await import('./registry.drone.js')
    await openScene()
    waiting()

    await artifactBees()
    await opened()
  })

  // The web shell does not run the startup bees in the barrel's order: it
  // starts each as its own import resolves. Whatever order the artifacts'
  // bees run in, the view asks for today's ten words in today's order, and
  // the stage stands them in it (scene/seams/traits.ts ranks them by role).
  /** Each artifact's bee in the reverse of the barrel's order. */
  const artifactBeesReversed = async (): Promise<void> => {
    await import('../artifacts/seal/seal.drone.js')
    await import('../artifacts/scroll/scroll.drone.js')
    await import('../artifacts/cigar/cigar.drone.js')
  }

  it('asks for the words in today\'s order when the artifacts\' bees run in the reverse order', async () => {
    await start()
    await import('./registry.drone.js')
    await artifactBeesReversed()
    await openScene()
    await opened()
    expect(world.stages).toHaveLength(1)
    expect(world.visuals.get('journal')?.traits).toEqual(TRAITS)
  })

  it('asks for the words in today\'s order when the artifacts\' bees run in the reverse order before the registry\'s', async () => {
    await start()
    await artifactBeesReversed()
    await openScene()
    waiting()

    await import('./registry.drone.js')
    await opened()
    expect(world.stages).toHaveLength(1)
    expect(world.visuals.get('journal')?.traits).toEqual(TRAITS)
  })
})

describe('awake from startup', () => {
  it('is never judged asleep by the build', async () => {
    const classifier = pathToFileURL(join(ESSENTIALS_SRC, '..', 'scripts', 'passive-queen.ts')).href
    type Verdict = { sleeps?: boolean; passive?: boolean }
    type Judge = (file: string, source: string, others: ReadonlyMap<string, string>) => Verdict
    // Loaded at run time: the build's own classifier lives outside this package's rootDir.
    const { effectSleeper, passiveQueen, viewSleeper } =
      await import(/* @vite-ignore */ classifier) as { effectSleeper: Judge; passiveQueen: Judge; viewSleeper: Judge }
    const file = 'revolucionstyle.com/decor/kit/registry.drone.ts'
    const source = readFileSync(join(here, 'registry.drone.ts'), 'utf8')
    expect(passiveQueen(file, source, new Map())).toMatchObject({ passive: false })
    expect(viewSleeper(file, source, new Map())).toMatchObject({ sleeps: false })
    expect(effectSleeper(file, source, new Map())).toMatchObject({ sleeps: false })
  }, 60_000)   // the classifier is loaded inside the test, slow on a busy machine

  it('is in the startup barrel with every artifact\'s bee, and none of the artifacts\' code is', () => {
    const startup = readFileSync(join(ESSENTIALS_SRC, 'side-effects.ts'), 'utf8')
    const sleeping = readFileSync(join(ESSENTIALS_SRC, 'sleeping-effects.ts'), 'utf8')
    const decor = (rest: string): string => `./revolucionstyle.com/decor/${rest}`
    // Every artifact directory, read from the tree, so a new one needs no
    // edit here: its bee is started once the generator lists it.
    const artifacts = readdirSync(join(here, '..', 'artifacts'), { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => `artifacts/${entry.name}/${entry.name}.drone`)
    expect(artifacts).toEqual(expect.arrayContaining(['cigar', 'scroll', 'seal'].map(word => `artifacts/${word}/${word}.drone`)))
    const bees = ['kit/registry.drone', ...artifacts]
    for (const bee of bees) {
      expect(startup, bee).toContain(`'${decor(bee)}'`)
      expect(sleeping, bee).not.toContain(decor(bee))
    }
    // The startup barrel names the artifacts' directory only for their bees.
    const named = [...startup.matchAll(/'\.\/revolucionstyle\.com\/decor\/artifacts\/[^']+'/g)].map(m => m[0])
    expect(named.sort()).toEqual(bees.slice(1).map(bee => `'${decor(bee)}'`).sort())
  })
})
