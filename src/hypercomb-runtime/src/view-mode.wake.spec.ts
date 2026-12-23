// hypercomb-runtime/src/view-mode.wake.spec.ts — a view asleep until entered
// wakes on the runtime's view mode, the one the minimal host now registers.
//
// Since the carve (c1c9920c8) the cigar journal's scene drone sleeps until its
// view is entered: the build lists it as a sleeper that renders 'journal', and
// the preloader wakes such sleepers when '@hypercomb.social/ViewMode' changes
// to a mode they render (script-preloader.ts #bindViewWake, bound through
// whenReady). Until W1-18 the minimal host registered no ViewMode, so a view
// asleep there could only ever wake through `view:open-for-tile`, and the
// journal's word handed the surface straight back. This is the runtime half of
// the door proof: the service the host imports (hypercomb-shim/src/main.ts)
// wakes the scene's sleeper whichever of the two comes up first, only for its
// own view, and only once. The live half is a locally served minimal host
// opening the scene (W1-18's driver, rerun on the integration build).

// ioc.web first, as every host loads it: window.ioc with whenReady, and the
// bare register()/get() the runtime modules use at module scope.
import './ioc.web'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

// The processor's pass after a wake is not what this spec is about.
vi.mock('@hypercomb/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@hypercomb/core')>()),
  hypercomb: class { act = async (): Promise<void> => undefined },
}))
vi.mock('./store', () => ({ Store: class {} }))

const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise(resolve => setTimeout(resolve, 0))
}

/** The generated sleeper table, read as text: which module sleeps for a view. */
const sleeperFor = (view: string): string | undefined => {
  const table = readFileSync(join(__dirname, '..', '..', 'hypercomb-essentials', 'src', 'sleeping-effects.ts'), 'utf8')
  const line = table.split('\n').find(row => row.includes(`renders: ["${view}"]`))
  return /import\('([^']+)'\)/.exec(line ?? '')?.[1]
}

describe('a view asleep until entered wakes on the runtime view mode', () => {
  it('the journal scene is a sleeper for the journal view', () => {
    expect(sleeperFor('journal')).toBe('./revolucionstyle.com/decor/scene/journal-scene.drone')
  })

  it('wakes once, on its own view, whether the service comes up before or after the preloader binds', async () => {
    const { ScriptPreloader } = await import('./script-preloader')
    const preloader = new ScriptPreloader()
    const scene = vi.fn(async (): Promise<void> => undefined)
    const other = vi.fn(async (): Promise<void> => undefined)

    // The preloader binds first: the host's service is not registered yet.
    preloader.useSleepers([{ renders: ['journal'], load: scene }, { renders: ['cubes'], load: other }])
    await settle()
    expect(scene).not.toHaveBeenCalled()

    // The host's import: the service registers and is followed from here on.
    const { VIEW_MODE_KEY, ViewModeService } = await import('./view-mode')
    const vm = window.ioc.get<InstanceType<typeof ViewModeService>>(VIEW_MODE_KEY)!
    expect(vm).toBeInstanceOf(ViewModeService)
    await settle()
    expect(scene).not.toHaveBeenCalled() // the hexagons wake nothing

    vm.setMode('website')
    await settle()
    expect(scene).not.toHaveBeenCalled() // another view is not the journal's

    vm.setMode('journal')
    await settle()
    expect(scene).toHaveBeenCalledTimes(1)
    expect(other).not.toHaveBeenCalled()

    vm.setMode('hexagons')
    vm.setMode('journal')
    await settle()
    expect(scene).toHaveBeenCalledTimes(1) // woken once; it registers itself from then on
  })
})
