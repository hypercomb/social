// revolucionstyle.com/decor/characterisation/today.test.ts
//
// THE ONE FILE THAT NAMES WHERE THE JOURNAL LIVES TODAY (W0-10a).
//
// The characterisation specs beside this file pin what the journal scene does
// before the carve moves it. They reach the journal's code ONLY through this
// file, so a step that moves the drone, the queen, the stage or the contract
// changes the paths here and nothing in the specs. Each later step that does
// must say so.
//
// What it does, for every spec: a fresh module graph (so each test has its own
// scene, queen, registry and effect bus), the world's stand-ins registered
// where the scene looks for them, the 3D library and the stage's maker stood
// in for, and the scene's bee pulsed once, as the hive pulses every bee when
// it starts. What comes back is a handle on the running journal.
//
// Nothing here reaches into an artifact: what the scene shows is whatever the
// scene asks the stage for, and the artifacts are brought by whatever the
// scene's module brings. A carve that registers each artifact from its own
// bee adds those bees' imports to `importScene` below, and nothing else.
//
// Not a test: vitest collects *.spec.ts only; the `.test.ts` suffix keeps it
// out of the barrels, the build and the ratchets (see world.test.ts).

import { beforeAll, vi } from 'vitest'
import type { FakeStage } from './world.test.js'
import { FakeResizeObserver, TestBlob, World, settle } from './world.test.js'

// The scene asks for the 3D library when it opens. Nothing here draws, so the
// library is a token handed on to the stage stand-in.
vi.mock('@pixi/3d', () => ({ lentToTheStage: true }))

// ── today's paths ─────────────────────────────────────────────────────

/** The scene's bee, where it registers itself. */
const SCENE_KEY = '@revolucionstyle.com/JournalSceneDrone'
/** Everything that registers the journal at startup: the registry's bee
 *  (the registry and the page slot), each artifact's bee (its word, its role
 *  and the way to bring it), the word's bee (itself, the queen and the view
 *  descriptor) and the scene's bee (itself). Carve step 2 (W0-10b) split the
 *  one module into these; step 3 (W0-10c) gave the word its own bee. */
const importScene = async (): Promise<void> => {
  await import('../kit/registry.drone.js')
  await import('../artifacts/cigar/cigar.drone.js')
  await import('../artifacts/scroll/scroll.drone.js')
  await import('../artifacts/seal/seal.drone.js')
  await import('../scene/word/journal-word.drone.js')
  await import('../scene/journal-scene.drone.js')
}
/** The stage the scene makes, whose maker the stand-in replaces. */
const importStage = () => import('../stage/decor-stage.js')
/** The artifact contract: the registry key, the view's word and mark, and
 *  the rule a decision is written into a page by. */
const importContract = () => import('../kit/decor.js')
/** The queen, for the key she is registered under. */
const importQueen = () => import('../scene/journal.queen.js')
/** The flavour wheel's families, which the flavour seal offers. */
const importFlavours = () => import('../../wheel/flavor-data.js')

// ── the handle ────────────────────────────────────────────────────────

export interface SceneBee {
  pulse(grammar: string): Promise<void>
  markDisposed(): void
}

export interface QueenWord {
  readonly command: string
  readonly options?: readonly string[]
  invoke(args: string): Promise<void>
}

export interface ArtifactSeen {
  readonly name: string
  readonly label: string
  readonly hint?: string
  readonly aspect?: { readonly part: string; readonly names?: boolean }
}

export interface RegistrySeen extends EventTarget {
  has(name: string): boolean
  load(names?: readonly string[]): Promise<readonly ArtifactSeen[]>
  add(artifact: { name: string; label: string; make: () => never }): void
}

export interface Emitted { readonly effect: string; readonly payload: unknown }

export interface Journal {
  readonly world: World
  readonly scene: SceneBee
  readonly queen: QueenWord
  /** The artifact registry, as the scene registered it. */
  readonly registry: RegistrySeen
  /** What was emitted on the effect bus the scene uses, in order. */
  readonly emitted: readonly Emitted[]
  /** The view's word and mark, as the contract names them, and the traits
   *  its descriptor declares to the hive. */
  readonly view: { readonly word: string; readonly kind: string; readonly traits: readonly string[] }
  /** Today's rule for writing an aspect's decision into a page. */
  readonly writeAspect: (words: string, part: string, decision: string, names?: boolean) => string
  /** What the flavour seal offers, family by family. */
  readonly flavours: readonly { readonly label: string; readonly flavors: readonly { readonly label: string }[] }[]
  /** Open the scene on a tile, as the queen's word does, and let it settle.
   *  Answers the stage it made (none when the scene gave up). */
  open(segments: readonly string[]): Promise<FakeStage>
  /** Emit on the scene's effect bus. */
  emit(effect: string, payload: unknown): void
  /** Dispose the scene and put the world back. */
  close(): void
}

const WATCHED = ['activity:log', 'decorations:changed', 'toast:show']

/**
 * Bring every module a boot brings, and each artifact's own code, into the
 * test runner once, before a file's first case, so that case does not pay for
 * it inside its own time.
 *
 * Why: the runner transforms a module the first time it is imported and keeps
 * the transform across `vi.resetModules()`, so the first boot in a file costs
 * seconds and every later one a few milliseconds. On a busy machine those
 * seconds ran the first case past its five-second budget. Warming changes
 * nothing a case sees: it boots a journal in a world of its own, brings what
 * is on offer, and puts everything back as it found it (the world, the mocks,
 * the hive's IoC and the effect bus), and the next boot starts from a fresh
 * module graph and effect bus as always. Nothing is asserted here.
 *
 * It runs by itself: importing this file registers it below as a `beforeAll`
 * of the importing file, so the characterisation specs, which a later step may
 * change only in their import paths, are not edited for it.
 */
export async function warmToday(): Promise<void> {
  const ioc = Object.getOwnPropertyDescriptor(window, 'ioc')
  const bus = Object.getOwnPropertyDescriptor(globalThis, '__hypercombEffectBus')
  const journal = await bootToday(new World())
  try {
    await journal.registry.load()
  } finally {
    journal.close()
    putBack(window, 'ioc', ioc)
    putBack(globalThis, '__hypercombEffectBus', bus)
  }
}

const putBack = (on: object, key: string, was: PropertyDescriptor | undefined): void => {
  if (was) Object.defineProperty(on, key, was)
  else Reflect.deleteProperty(on, key)
}

// Every file that boots imports this one: warm the runner once, before its
// first case, outside any case's own time.
beforeAll(warmToday, 60_000)

/**
 * Boot today's journal in the world given. `before` runs once the world's
 * services are registered and before the journal's modules are imported (to
 * register what only some tests have: a catalog, an i18n, an on-list).
 */
export async function bootToday(world: World, before?: (keys: { traitsKey: string; i18nKey: string }) => void): Promise<Journal> {
  vi.resetModules()
  // The effect bus is one per page (core keeps it on globalThis). Each test
  // gets its own, so nothing one test emitted is replayed into the next.
  Reflect.deleteProperty(globalThis, '__hypercombEffectBus')
  vi.stubGlobal('Blob', TestBlob)
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  world.install()

  const core = await import('@hypercomb/core')
  // The scene imports the library when it opens; bring the stand-in into this
  // module graph now, so opening never waits on the module runner.
  await import('@pixi/3d')
  world.ioc.register(core.TRAITS_IOC_KEY, world.traits)
  before?.({ traitsKey: core.TRAITS_IOC_KEY, i18nKey: core.I18N_IOC_KEY })

  const emitted: Emitted[] = []
  const unwatch = WATCHED.map(effect => core.EffectBus.on(effect, payload => { emitted.push({ effect, payload }) }))

  const stageModule = await importStage()
  vi.spyOn(stageModule.DecorStage, 'create').mockImplementation(
    async (_lib, host, artifacts) => world.makeStage(host, artifacts) as never,
  )

  await importScene()
  const contract = await importContract()
  const queenModule = await importQueen()
  const flavours = await importFlavours()

  const scene = world.ioc.get<SceneBee>(SCENE_KEY)
  const queen = world.ioc.get<QueenWord>(queenModule.JOURNAL_QUEEN_KEY)
  const registry = world.ioc.get<RegistrySeen>(contract.DECOR_REGISTRY_KEY)
  if (!scene || !queen || !registry) throw new Error('the journal did not register itself')

  // The hive pulses every bee when it starts: the scene binds then.
  await scene.pulse('')

  const declared = world.visuals.get(contract.JOURNAL_VIEW)?.traits ?? []

  return {
    world,
    scene,
    queen,
    registry,
    emitted,
    view: {
      word: contract.JOURNAL_VIEW,
      kind: contract.JOURNAL_KIND,
      traits: declared.map(trait => typeof trait === 'string' ? trait : trait.word),
    },
    writeAspect: contract.writeAspect,
    flavours: flavours.FLAVOR_CATEGORIES,
    async open(segments) {
      const before = world.stages.length
      const was = world.view.mode
      world.lineage.stand(segments)
      world.view.setMode(contract.JOURNAL_VIEW)
      // Until a stage is up, or the scene has given up and gone back.
      if (was !== contract.JOURNAL_VIEW) {
        await vi.waitFor(() => {
          if (world.stages.length === before && world.view.mode === contract.JOURNAL_VIEW) throw new Error('the scene is still opening')
        }, { timeout: 5000, interval: 2 })
      }
      await settle()
      return world.stages.at(-1) as FakeStage
    },
    emit(effect, payload) {
      core.EffectBus.emit(effect, payload)
    },
    close() {
      scene.markDisposed()
      for (const off of unwatch) off()
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
      world.uninstall()
    },
  }
}
