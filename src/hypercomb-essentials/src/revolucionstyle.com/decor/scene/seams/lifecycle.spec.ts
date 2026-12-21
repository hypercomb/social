// revolucionstyle.com/decor/scene/seams/lifecycle.spec.ts
//
// THE LIFECYCLE SEAM (W1-06): how the scene is opened, gone back from and
// left. One case per way in, through the running journal (the
// characterisation world, ../../characterisation/today.test.ts):
//
//   - a site's link asks for the journal tile from a page: the scene walks
//     there, and leaving lands back on the page it was asked from;
//   - the wall's room hands over a child that opens as a journal: leaving
//     steps out to the wall, never back into the room that would hand it over
//     again;
//   - the tile's icon walks and flips the surface itself: back steps one
//     level (an entry back to its journal) and leaves only at the level the
//     scene was entered at;
//   - a published door whose root opens as the journal: no way out at the
//     root, back steps up toward it from below.
//
// Then the seam on its own, against stand-ins: the bus's replay of an ask is
// answered only when it is the ask that woke the scene; a scene that cannot
// go back still never traps; and the arrival the view declares names only
// bees the package registers.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bootToday, type Journal } from '../../characterisation/today.test.js'
import {
  FakeBackGesture, FakeIoc, FakeLineage, FakeModeRegistry, FakeViewMode, World, settle,
} from '../../characterisation/world.test.js'

/** What each place opens as, as the hive's warm index answers it
 *  (`defaultViewWithinSegments`, which the visit engine warms before it says
 *  where a door is mounted): its own mark, else the nearest ancestor's. */
const opensAs = vi.hoisted(() => new Map<string, string>())
vi.mock('../../../../commands/decoration-kind-index.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../../../commands/decoration-kind-index.js')>(),
  defaultViewWithinSegments: (segments: readonly string[]): string => {
    for (let depth = segments.length; depth >= 0; depth--) {
      const view = opensAs.get(segments.slice(0, depth).join('/'))
      if (view) return view
    }
    return ''
  },
}))

const here = dirname(fileURLToPath(import.meta.url))
const ESSENTIALS_SRC = join(here, '..', '..', '..', '..')
const DECOR = join(here, '..', '..')

const JOURNAL = ['cigar-journal']
const ENTRY = [...JOURNAL, 'entry-1']

/** The hive's navigation: a walk the lineage says it made. */
class FakeNavigation {
  readonly walks: string[][] = []
  constructor(readonly lineage: FakeLineage) {}
  goRaw(segments: readonly string[]): void {
    this.walks.push([...segments])
    this.lineage.walk(segments)
  }
}

/** The view arbiter, as far as the scene asks it: keep the surface up
 *  through the next arrival. */
class FakeViewBee {
  held = 0
  holdSurfaceOnce(): void { this.held++ }
}

type Lifecycle = typeof import('./lifecycle.js')['sceneLifecycle']

// ── through the running journal ───────────────────────────────────────

describe('the ways into the journal', () => {
  let world: World
  let journal: Journal
  let navigation: FakeNavigation
  let viewBee: FakeViewBee

  afterEach(() => {
    journal?.close()
    delete document.documentElement.dataset['hypercombMode']
    opensAs.clear()
  })

  async function boot(...tiles: string[][]): Promise<Lifecycle> {
    world = new World()
    for (const tile of tiles) world.hive.tile(tile)
    journal = await bootToday(world)
    navigation = new FakeNavigation(world.lineage)
    viewBee = new FakeViewBee()
    world.ioc.register('@hypercomb.social/Navigation', navigation)
    world.ioc.register('@diamondcoreprocessor.com/ViewBee', viewBee)
    // The same module graph the scene was booted in: the scene's own seam.
    return (await import('./lifecycle.js')).sceneLifecycle
  }

  /** Until the scene has made a stage since `before`. */
  async function opened(before: number): Promise<void> {
    await vi.waitFor(() => { if (world.stages.length === before) throw new Error('the scene is still opening') }, { timeout: 5000, interval: 2 })
    await settle()
  }

  it('the site\'s link: walks to the tile asked for, and leaving lands back on the page it was asked from', async () => {
    await boot([...JOURNAL, 'scroll'], ['revolucion', 'visit'])
    world.lineage.stand(['revolucion', 'visit'])
    world.view.setMode('website')

    journal.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() })
    await opened(0)
    expect(world.view.mode).toBe('journal')
    expect(world.lineage.explorerSegments()).toEqual(JOURNAL)
    expect(world.host).not.toBeNull()

    world.key('Escape')
    await settle()
    expect(world.view.mode).toBe('website')
    expect(world.lineage.explorerSegments()).toEqual(['revolucion', 'visit'])
    expect(world.host).toBeNull()
  })

  // RE-CUT after W1-27: a scene with nothing to show shows the frame's card
  // (scene/chrome/chrome-states.ts) instead of leaving at once; its way back
  // goes back to the page it was asked from, as giving up did.
  it('the site\'s link: a scene with nothing to show still goes back to the page it was asked from', async () => {
    await boot([...JOURNAL, 'scroll'], ['revolucion', 'visit'])
    world.stageWill = 'webgl'
    world.lineage.stand(['revolucion', 'visit'])
    world.view.setMode('website')

    journal.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() })
    const back = (): HTMLButtonElement | undefined => [...(world.host?.querySelectorAll<HTMLButtonElement>('.hc-journal-scene-state button') ?? [])]
      .find(button => button.textContent === 'Back to the hexagons')
    await vi.waitFor(() => { if (!back()) throw new Error('the card is not up yet') }, { timeout: 5000, interval: 2 })
    back()!.click()
    await vi.waitFor(() => { if (world.view.mode !== 'website') throw new Error('the scene has not gone back yet') }, { timeout: 5000, interval: 2 })
    await settle()
    expect(world.view.set).toContain('journal')
    expect(world.view.mode).toBe('website')
    expect(world.lineage.explorerSegments()).toEqual(['revolucion', 'visit'])
    expect(world.host).toBeNull()
  })

  it('the wall\'s room: a child handed over opens as the journal, and leaving steps out to the wall, not back into the room', async () => {
    const CHILD = ['revolucion', 'cigar-journal']
    await boot([...CHILD, 'scroll'])
    world.lineage.stand(CHILD)
    world.view.setMode('revolucion-room')

    // As the room says it (room-view.drone.ts): no stamp.
    journal.emit('view:open-for-tile', { view: 'journal', segments: CHILD })
    await opened(0)
    expect(world.view.mode).toBe('journal')
    expect(world.lineage.explorerSegments()).toEqual(CHILD)

    world.key('Escape')
    await settle()
    expect(world.view.set.at(-1)).toBe('hexagons')
    expect(world.view.mode).toBe('hexagons')
    expect(navigation.walks.at(-1)).toEqual(['revolucion'])
    expect(world.lineage.explorerSegments()).toEqual(['revolucion'])
  })

  it('the tile\'s icon: back steps from an entry to its journal and stays there; only the frame\'s way out leaves', async () => {
    const lifecycle = await boot([...JOURNAL, 'scroll'], ENTRY)
    // The icon dispatcher walks to the tile and flips the surface itself
    // (visual-bee-icons.ts), and owes its own way back.
    navigation.goRaw(JOURNAL)
    world.view.setMode('journal')
    await opened(0)

    // Into an entry, the journal still up.
    world.lineage.walk(ENTRY)
    await settle()
    expect(world.view.mode).toBe('journal')

    world.key('Escape')
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.lineage.explorerSegments()).toEqual(JOURNAL)
    expect(viewBee.held).toBe(1)

    // The back gesture is the same back.
    world.lineage.walk(ENTRY)
    await settle()
    world.back.press('journal')
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.lineage.explorerSegments()).toEqual(JOURNAL)

    // RE-PINNED 2026-12-20 (jwize: "when you're in the journal you're in the
    // journal"): at the level it was entered at, Escape and the back gesture
    // stay; the hive's own tiles are behind the frame's way out alone.
    const entry = world.back.entries.find(registered => registered.owner === 'journal') as { exact?: boolean }
    expect(entry.exact).toBe(true)
    world.key('Escape')
    world.back.press('journal')
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.lineage.explorerSegments()).toEqual(JOURNAL)
    expect(world.host).not.toBeNull()

    lifecycle.leave()
    await settle()
    expect(world.view.mode).toBe('hexagons')
    expect(world.lineage.explorerSegments()).toEqual(JOURNAL)
    expect(world.host).toBeNull()
  })

  it('a door\'s root: no way out at the root of a published door, and back steps up toward it from below', async () => {
    const lifecycle = await boot([...JOURNAL, 'scroll'], ENTRY)
    document.documentElement.dataset['hypercombMode'] = 'visitor'
    opensAs.set(JOURNAL.join('/'), 'journal')
    journal.emit('preview:mode', { active: true, segments: JOURNAL })
    await journal.open(JOURNAL)
    expect(world.view.mode).toBe('journal')

    expect(lifecycle.closable()).toBe(false)
    world.key('Escape')
    lifecycle.close()
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.lineage.explorerSegments()).toEqual(JOURNAL)
    // The back gesture's exact answer there is to do nothing, so the hive's
    // rule for an arrival face never walks the visitor off the page.
    const entry = world.back.entries.find(registered => registered.owner === 'journal') as { exact?: boolean; back(): void }
    expect(entry.exact).toBe(true)
    entry.back()
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(navigation.walks).toEqual([])

    // An entry below the root: a way out, and back steps up to the root.
    world.lineage.walk(ENTRY)
    await settle()
    expect(lifecycle.closable()).toBe(true)
    expect(entry.exact).toBe(false)
    world.key('Escape')
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.lineage.explorerSegments()).toEqual(JOURNAL)
  })

  it('a door\'s root, entered at an entry: back still steps up to the door\'s journal', async () => {
    const lifecycle = await boot([...JOURNAL, 'scroll'], ENTRY)
    document.documentElement.dataset['hypercombMode'] = 'visitor'
    opensAs.set(JOURNAL.join('/'), 'journal')
    journal.emit('preview:mode', { active: true, segments: JOURNAL })
    await journal.open(ENTRY)
    expect(world.view.mode).toBe('journal')
    expect(lifecycle.closable()).toBe(true)

    world.key('Escape')
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(world.lineage.explorerSegments()).toEqual(JOURNAL)
    expect(lifecycle.closable()).toBe(false)
  })

  it('the site\'s link on a door whose root is the site: a way out throughout, and back lands on the site', async () => {
    const SITE = ['revolucion']
    const CHILD = [...SITE, 'cigar-journal']
    const lifecycle = await boot([...CHILD, 'scroll'])
    document.documentElement.dataset['hypercombMode'] = 'visitor'
    opensAs.set(SITE.join('/'), 'website')
    journal.emit('preview:mode', { active: true, segments: SITE })
    world.lineage.stand(SITE)
    world.view.setMode('website')

    journal.emit('view:open-for-tile', { view: 'journal', segments: CHILD, at: Date.now() })
    await opened(0)
    expect(world.view.mode).toBe('journal')
    expect(world.lineage.explorerSegments()).toEqual(CHILD)
    expect(lifecycle.closable()).toBe(true)
    const entry = world.back.entries.find(registered => registered.owner === 'journal') as { exact?: boolean }
    expect(entry.exact).toBe(false)

    world.key('Escape')
    await settle()
    expect(world.view.mode).toBe('website')
    expect(world.lineage.explorerSegments()).toEqual(SITE)
    expect(viewBee.held).toBe(0)
    expect(world.host).toBeNull()
  })
})

// ── the seam on its own ───────────────────────────────────────────────

describe('the lifecycle seam', () => {
  let ioc: FakeIoc
  let view: FakeViewMode
  let lineage: FakeLineage
  let navigation: FakeNavigation
  let back: FakeBackGesture
  let modes: FakeModeRegistry
  let bus: typeof import('@hypercomb/core')['EffectBus']
  let lifecycle: Lifecycle
  let unbind: (() => void) | null = null
  const changes: string[] = []
  const scene = { change: () => { changes.push('change') }, escape: () => { lifecycle.leave() } }

  beforeEach(async () => {
    vi.resetModules()
    Reflect.deleteProperty(globalThis, '__hypercombEffectBus')
    ioc = new FakeIoc()
    view = new FakeViewMode()
    lineage = new FakeLineage()
    navigation = new FakeNavigation(lineage)
    back = new FakeBackGesture()
    modes = new FakeModeRegistry()
    ;(window as unknown as { ioc: unknown }).ioc = ioc.facade
    ioc.register('@hypercomb.social/ViewMode', view)
    ioc.register('@hypercomb.social/Lineage', lineage)
    ioc.register('@hypercomb.social/Navigation', navigation)
    ioc.register('@diamondcoreprocessor.com/BackGesture', back)
    ioc.register('@diamondcoreprocessor.com/ModeRegistry', modes)
    bus = (await import('@hypercomb/core')).EffectBus
    lifecycle = (await import('./lifecycle.js')).sceneLifecycle
    changes.length = 0
    // The first import transforms the contract module, slow on a busy machine.
  }, 60_000)

  afterEach(() => {
    unbind?.()
    unbind = null
    delete document.documentElement.dataset['hypercombMode']
    opensAs.clear()
  })

  const bind = (): void => { unbind = lifecycle.bind(scene) }

  it('answers the ask that woke it: unstamped, replayed while the journal is not up yet', () => {
    lineage.stand(['home'])
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL })
    bind()
    expect(navigation.walks).toEqual([JOURNAL])
    expect(view.mode).toBe('journal')
  })

  it('never answers a replayed ask from earlier: unstamped while the journal is up, or stamped and old', () => {
    lineage.stand(['home'])
    view.setMode('journal')
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL })
    bind()
    expect(navigation.walks).toEqual([])
    unbind?.()

    view.setMode('hexagons')
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() - 60_000 })
    bind()
    expect(navigation.walks).toEqual([])
    expect(view.mode).toBe('hexagons')
  })

  it('answers a stamped, fresh ask replayed as it binds, and ignores an ask for another view', () => {
    lineage.stand(['home'])
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() })
    bind()
    expect(view.mode).toBe('journal')
    expect(lineage.explorerSegments()).toEqual(JOURNAL)

    bus.emit('view:open-for-tile', { view: 'recipe', segments: ['elsewhere'] })
    expect(lineage.explorerSegments()).toEqual(JOURNAL)
  })

  it('an ask while the journal is up follows the walk: under where it was entered, back still steps up to there', () => {
    bind()
    lineage.stand(['home'])
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() })
    bus.emit('view:open-for-tile', { view: 'journal', segments: ENTRY, at: Date.now() })
    expect(lineage.explorerSegments()).toEqual(ENTRY)
    lifecycle.leave()
    expect(view.mode).toBe('journal')
    expect(lineage.explorerSegments()).toEqual(JOURNAL)
    lifecycle.leave()
    expect(view.mode).toBe('hexagons')
    expect(lineage.explorerSegments()).toEqual(['home'])
  })

  it('says where leaving steps to while it steps one level up, and nothing where it leaves (W3-12 owed 1)', () => {
    bind()
    lineage.stand(['home'])
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() })
    expect(lifecycle.stepsTo()).toBeNull()
    bus.emit('view:open-for-tile', { view: 'journal', segments: ENTRY, at: Date.now() })
    expect(lifecycle.stepsTo()).toEqual(JOURNAL)
    lifecycle.leave()
    expect(lineage.explorerSegments()).toEqual(JOURNAL)
    expect(lifecycle.stepsTo()).toBeNull()
  })

  it('an ask while the journal is up for a tile outside where it was entered is a new entrance', () => {
    bind()
    lineage.stand(['home'])
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() })
    bus.emit('view:open-for-tile', { view: 'journal', segments: ['other-journal', 'entry'], at: Date.now() })
    lifecycle.leave()
    expect(view.mode).toBe('hexagons')
    // The way back is still the one the first ask owed.
    expect(lineage.explorerSegments()).toEqual(['home'])
  })

  it('stays where the participant was moved: walked off the entrance, leaving owes nothing', () => {
    bind()
    lineage.stand(['home'])
    view.setMode('website')
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() })
    lineage.walk(['somewhere-else'])
    lifecycle.leave()
    expect(view.mode).toBe('hexagons')
    expect(lineage.explorerSegments()).toEqual(['somewhere-else'])
  })

  it('close leaves from any level; a hive with no navigation still leaves rather than trap', () => {
    bind()
    lineage.stand(ENTRY)
    view.setMode('journal')
    lineage.walk([...ENTRY, 'deeper'])
    lifecycle.close()
    expect(view.mode).toBe('hexagons')

    unbind?.()
    ;(window as unknown as { ioc: unknown }).ioc = { ...ioc.facade, get: (key: string) => key === '@hypercomb.social/Navigation' ? undefined : ioc.get(key) }
    bind()
    lineage.stand(JOURNAL)
    view.setMode('journal')
    lineage.walk(ENTRY)
    lifecycle.leave()
    expect(view.mode).toBe('hexagons')
  })

  it('says the view is up and down to the hive, and gives up to the hexagons saying why', () => {
    bind()
    lifecycle.active(true)
    lifecycle.active(false)
    expect(modes.log).toEqual(['enter view:active journal', 'exit view:active journal'])
    const said: unknown[] = []
    bus.on('activity:log', payload => { said.push(payload) })
    view.setMode('journal')
    lifecycle.giveUp('Nothing here')
    expect(view.mode).toBe('hexagons')
    expect(said).toEqual([{ message: 'Nothing here', icon: 'local_fire_department' }])
  })

  it('a door with no mount said is rooted at its first level', () => {
    document.documentElement.dataset['hypercombMode'] = 'visitor'
    opensAs.set(JOURNAL.join('/'), 'journal')
    bind()
    lineage.stand(JOURNAL)
    view.setMode('journal')
    expect(lifecycle.closable()).toBe(false)
    lifecycle.leave()
    expect(view.mode).toBe('journal')
    lineage.walk(ENTRY)
    expect(lifecycle.closable()).toBe(true)
    lifecycle.leave()
    expect(lineage.explorerSegments()).toEqual(JOURNAL)
    expect(view.mode).toBe('journal')
  })

  it('a door whose root is a site is not sealed by the journal: back from the link\'s tile lands on the site, mount said or not', () => {
    const SITE = ['revolucion']
    const CHILD = [...SITE, 'cigar-journal']
    document.documentElement.dataset['hypercombMode'] = 'visitor'
    opensAs.set(SITE.join('/'), 'website')
    // Unsaid first: the bus replays the last mount to a later listener.
    for (const said of [false, true]) {
      bind()
      if (said) bus.emit('preview:mode', { active: true, segments: SITE })
      lineage.stand(SITE)
      view.setMode('website')
      bus.emit('view:open-for-tile', { view: 'journal', segments: CHILD, at: Date.now() })
      expect(view.mode).toBe('journal')
      expect(lifecycle.closable()).toBe(true)
      expect((back.entries[0] as { exact?: boolean }).exact).toBe(false)

      lifecycle.leave()
      expect(view.mode).toBe('website')
      expect(lineage.explorerSegments()).toEqual(SITE)
      expect(lifecycle.closable()).toBe(true)
      unbind?.()
      unbind = null
    }
  })

  it('a door whose root\'s face is not known yet offers a way out rather than trap', () => {
    document.documentElement.dataset['hypercombMode'] = 'visitor'
    bind()
    bus.emit('preview:mode', { active: true, segments: JOURNAL })
    lineage.stand(JOURNAL)
    view.setMode('journal')
    expect(lifecycle.closable()).toBe(true)
    lifecycle.leave()
    expect(view.mode).toBe('hexagons')
  })

  it('another face is not a way out: the way back stays owed until the hexagons come up', () => {
    bind()
    lineage.stand(['revolucion', 'visit'])
    view.setMode('website')
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() })
    expect(view.mode).toBe('journal')

    // The header toggle flips to the tree, and the tree is left.
    view.setMode('tree')
    expect(lineage.explorerSegments()).toEqual(JOURNAL)
    view.setMode('hexagons')
    expect(view.mode).toBe('website')
    expect(lineage.explorerSegments()).toEqual(['revolucion', 'visit'])

    // Paid once: a later exit owes nothing.
    navigation.walks.length = 0
    lineage.stand(JOURNAL)
    view.setMode('tree')
    view.setMode('hexagons')
    expect(navigation.walks).toEqual([])
    expect(lineage.explorerSegments()).toEqual(JOURNAL)
  })

  it('back from another face to the journal takes the way back up again', () => {
    bind()
    lineage.stand(['revolucion', 'visit'])
    view.setMode('website')
    bus.emit('view:open-for-tile', { view: 'journal', segments: JOURNAL, at: Date.now() })
    view.setMode('tree')
    view.setMode('journal')
    // Into an entry and back: back still steps to where the scene was entered.
    lineage.walk(ENTRY)
    lifecycle.leave()
    expect(view.mode).toBe('journal')
    expect(lineage.explorerSegments()).toEqual(JOURNAL)
    lifecycle.leave()
    expect(view.mode).toBe('website')
    expect(lineage.explorerSegments()).toEqual(['revolucion', 'visit'])
  })

  it('stops listening when unbound: the mode, Escape, the back gesture and the asks', () => {
    bind()
    expect(back.entries.map(entry => entry.owner)).toEqual(['journal'])
    unbind!()
    unbind = null
    expect(back.entries).toEqual([])
    view.setMode('journal')
    expect(changes).toEqual([])
    bus.emit('view:open-for-tile', { view: 'journal', segments: ENTRY, at: Date.now() })
    expect(navigation.walks).toEqual([])
  })
})

// ── the arrival ───────────────────────────────────────────────────────

describe('the arrival the view declares', () => {
  /** Every source file of the package, by path, no spec or test. */
  const sources = (): Map<string, string> => {
    const out = new Map<string, string>()
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) { if (entry.name !== 'node_modules' && entry.name !== 'dist') walk(path); continue }
        if (!entry.name.endsWith('.ts') || /\.(spec|test|d)\.ts$/.test(entry.name) || entry.name === 'essentials-keys.ts') continue
        out.set(path, readFileSync(path, 'utf8'))
      }
    }
    walk(ESSENTIALS_SRC)
    return out
  }

  /** The keys a file registers under, read from its literals. */
  const registeredIn = (source: string): string[] => {
    if (!/\bioc\s*\??\.\s*register\s*(?:<[^>]*>)?\s*\(/.test(source)) return []
    return [...source.matchAll(/['"](@[\w.-]+\/\w+)['"]/g)].map(match => match[1]!)
  }

  it('names only bees the package registers, and none that sleeps', async () => {
    const { sceneLifecycle } = await import('./lifecycle.js')
    const all = [...sources().values()]
    const registered = new Set(all.flatMap(registeredIn))
    for (const key of sceneLifecycle.arrival) expect(registered.has(key), key).toBe(true)
    // A key named anywhere else keeps its bee awake (scripts/passive-queen.ts):
    // the arrival must never be why a sleeping view or effect bee wakes.
    const sleepers = new Set(all
      .filter(source => /readonly\s+(?:renders|wakesOn)\s*(?::[^=]+)?=\s*\[/.test(source))
      .flatMap(registeredIn))
    expect(sleepers.has('@revolucionstyle.com/JournalSceneDrone')).toBe(true)
    expect(sceneLifecycle.arrival.filter(key => sleepers.has(key))).toEqual([])
  })

  it('names every artifact\'s bee, so a door whose root is the journal brings what it offers', async () => {
    const { sceneLifecycle } = await import('./lifecycle.js')
    const artifacts = readdirSync(join(DECOR, 'artifacts'), { withFileTypes: true }).filter(entry => entry.isDirectory())
    expect(artifacts.length).toBeGreaterThan(0)
    for (const artifact of artifacts) {
      // A directory still being made has no bee yet: nothing it offers to bring.
      const path = join(DECOR, 'artifacts', artifact.name, `${artifact.name}.drone.ts`)
      if (!existsSync(path)) continue
      const bee = readFileSync(path, 'utf8')
      const keys = registeredIn(bee)
      expect(keys.some(key => sceneLifecycle.arrival.includes(key)), `${artifact.name}: ${keys.join(', ')}`).toBe(true)
    }
  })

  const queen = readFileSync(join(here, '..', 'journal.queen.ts'), 'utf8')
  const declared = /\barrival\s*:\s*\[([^\]]*)\]/.exec(queen)

  // The descriptor lives with the queen (the Scene steward's), and the word's
  // bee may not import this seam, so the descriptor states the same keys.
  it.skipIf(!declared)('is the list the view\'s descriptor declares', async () => {
    const { sceneLifecycle } = await import('./lifecycle.js')
    const keys = [...declared![1]!.matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1]!)
    expect([...keys].sort()).toEqual([...sceneLifecycle.arrival].sort())
  })
})
