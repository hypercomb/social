// revolucionstyle.com/decor/scene/seams/resolve.spec.ts
//
// THE RESOLVE SEAM (W1-06): the scene finds its artifacts as traits, through
// the grid's own resolver (the trait provider under TRAITS_IOC_KEY), and no
// code of the journal's views walks the store privately.
//
//   - the words: the view's declared traits and the tile's given ones, each
//     drawn when the registry answers to it; a tile that IS a decoration
//     shows itself alone; with no provider in the hive, the view's own words
//     are what the registry answers to, in role order;
//   - the filler: which tile fills each trait is read in one place, the
//     settings reader (kit/settings/decor-settings.ts, W1-29), never a second
//     resolution here;
//   - bringing: what is on offer for the words, through the registry, each
//     stood on the tile (W2-00, D-38): hosted, so the code and the settings
//     the tile names decide what stands and a change on the tile repaints it
//     (the order, the refusals and the swap are held in
//     kit/trait-code/trait-code.spec.ts).

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { TraitSpec } from '@hypercomb/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DecorRole } from '../../kit/decor.js'
import { FakeIoc } from '../../characterisation/world.test.js'

const here = dirname(fileURLToPath(import.meta.url))
const DECOR = join(here, '..', '..')
const TRAITS_KEY = '@hypercomb/Traits'
const REGISTRY_KEY = '@revolucionstyle.com/DecorRegistry'

type Resolve = typeof import('./resolve.js')['sceneResolve']
type Registry = Parameters<Resolve['words']>[0]

/** A registry answering to some words, each in a role. */
function registryOf(words: Record<string, DecorRole>): NonNullable<Registry> {
  const loaded: string[][] = []
  return {
    loaded,
    has: (word: string) => word in words,
    names: () => Object.keys(words),
    roleOf: (word: string) => words[word],
    load: async (names?: readonly string[]) => {
      loaded.push([...(names ?? [])])
      return (names ?? []).filter(name => name in words).map(name => ({ name }))
    },
  } as unknown as NonNullable<Registry>
}

/** The grid's resolver, as far as the scene asks it. */
class FakeProvider {
  readonly asked: string[] = []
  constructor(
    readonly declared: string[],
    readonly given: Record<string, string[]> = {},
  ) {}
  declaredByView(view: string): TraitSpec[] {
    this.asked.push(`declared ${view}`)
    return this.declared.map(word => ({ word, own: true }))
  }
  async traitsAt(segments: readonly string[]): Promise<TraitSpec[]> {
    this.asked.push(`traits ${segments.join('/')}`)
    return (this.given[segments.join('/')] ?? []).map(word => ({ word, own: true }))
  }
}

describe('the resolve seam', () => {
  let ioc: FakeIoc
  let resolve: Resolve

  beforeEach(async () => {
    vi.resetModules()
    ioc = new FakeIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc.facade
    resolve = (await import('./resolve.js')).sceneResolve
    // The first import transforms the contract module, slow on a busy machine.
  }, 60_000)

  afterEach(() => { vi.restoreAllMocks() })

  describe('the words', () => {
    const registry = registryOf({ cigar: 'beside-header', scroll: 'surface', humidor: 'seal', flavour: 'seal' })

    it('are the view\'s declared traits and the tile\'s given ones that the registry answers to', async () => {
      const provider = new FakeProvider(['cigar', 'scroll', 'unknown'], { 'cigar-journal': ['flavour', 'Scroll', 'nothing'] })
      ioc.register(TRAITS_KEY, provider)
      expect(await resolve.words(registry, ['cigar-journal'])).toEqual(['cigar', 'scroll', 'flavour'])
      expect(provider.asked).toEqual(['declared journal', 'traits cigar-journal'])
    })

    it('a tile that IS a decoration shows itself alone', async () => {
      ioc.register(TRAITS_KEY, new FakeProvider(['cigar', 'scroll']))
      expect(await resolve.words(registry, ['cigar-journal', 'Humidor'])).toEqual(['humidor'])
    })

    it('a given trait that cannot be read leaves the declared ones', async () => {
      const provider = new FakeProvider(['cigar', 'scroll'])
      provider.traitsAt = async () => { throw new Error('unreadable') }
      ioc.register(TRAITS_KEY, provider)
      expect(await resolve.words(registry, ['cigar-journal'])).toEqual(['cigar', 'scroll'])
    })

    it('with no provider in the hive, are what the registry answers to, in role order', async () => {
      const unordered = registryOf({ humidor: 'seal', scroll: 'surface', cigar: 'beside-header' })
      expect(await resolve.words(unordered, ['cigar-journal'])).toEqual(['cigar', 'scroll', 'humidor'])
      expect(await resolve.words(null, ['cigar-journal'])).toEqual([])
    })
  })

  describe('the filler', () => {
    it('is read in one place, the settings reader, through the same provider: never a second resolution here', async () => {
      // The seam answers which artifacts; which tile fills each is the
      // settings reader's to read (it needs the filler's route too).
      expect(Object.keys(resolve).sort()).toEqual(['bring', 'registry', 'words'])
      const settings = readFileSync(join(DECOR, 'kit', 'settings', 'decor-settings.ts'), 'utf8')
      expect(settings).toMatch(/\bresolveAt\s*\(/)
      expect(settings).toMatch(/\btraitFiller\s*\(/)
      expect(settings).toMatch(/TRAITS_IOC_KEY/)
    })
  })

  describe('bringing', () => {
    it('brings what is on offer for the words through the registry, and nothing without one', async () => {
      const registry = registryOf({ cigar: 'beside-header', scroll: 'surface' })
      expect((await resolve.bring(registry, ['cigar', 'scroll'])).map(artifact => artifact.name)).toEqual(['cigar', 'scroll'])
      expect((registry as unknown as { loaded: string[][] }).loaded).toEqual([['cigar', 'scroll']])
      expect(await resolve.bring(null, ['cigar'])).toEqual([])
    })

    it('stands each on the tile, hosted; with nothing on the tile the package\'s artifact stands', async () => {
      const { standingOf, traitHostOf } = await import('../../kit/trait-code/trait-host.js')
      const registry = registryOf({ cigar: 'beside-header', scroll: 'surface' })
      const brought = await resolve.bring(registry, ['cigar', 'scroll'], ['cigar-journal'])
      expect(brought.map(artifact => !!traitHostOf(artifact))).toEqual([true, true])
      expect(brought.map(artifact => traitHostOf(artifact)?.word)).toEqual(['cigar', 'scroll'])
      // No settings reader can be asked here, so nothing on the tile: the
      // registry's own artifact stands behind each.
      expect(brought.map(artifact => standingOf(artifact))).toEqual([{ name: 'cigar' }, { name: 'scroll' }])
    })

    it('on the tile it is told, or else where the words were last asked about', async () => {
      const { traitHosting } = await import('../../kit/trait-code/trait-host.js')
      const host = vi.spyOn(traitHosting, 'hostAll')
      const registry = registryOf({ cigar: 'beside-header' })
      await resolve.words(registry, ['cigar-journal', 'entry'])
      await resolve.bring(registry, ['cigar'])
      await resolve.bring(registry, ['cigar'], ['another-journal'])
      expect(host.mock.calls.map(call => call[2])).toEqual([['cigar-journal', 'entry'], ['another-journal']])
      expect(host.mock.calls.map(call => call[0])).toEqual([registry, registry])
    })

    it('hands over the registry once its bee registers it, however late', () => {
      const seen: unknown[] = []
      resolve.registry(registry => { seen.push(registry) })
      expect(seen).toEqual([])
      const registry = registryOf({ cigar: 'beside-header' })
      ioc.register(REGISTRY_KEY, registry)
      expect(seen).toEqual([registry])
    })
  })
})

// ── no private walk of the store ──────────────────────────────────────

describe('the journal\'s views read through the grid\'s resolver', () => {
  /** A source file's code, comments taken out. */
  const code = (path: string): string =>
    readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

  /** Every source file under the journal's decor, no spec, test or barrel. */
  const decorSources = (): string[] => {
    const out: string[] = []
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) { walk(path); continue }
        if (!entry.name.endsWith('.ts') || /\.(spec|test|d)\.ts$/.test(entry.name) || entry.name === 'index.ts') continue
        out.push(path)
      }
    }
    walk(DECOR)
    return out
  }

  /** What walking the store privately looks like: the origin's file system,
   *  a level's roster, a search of the hive, or the trait resolver's own
   *  insides in place of asking it. */
  const PRIVATE_WALK: [string, RegExp][] = [
    ['the origin\'s file system', /navigator\s*\.\s*storage|\bgetDirectory\s*\(|\bgetDirectoryHandle\s*\(|\bgetFileHandle\s*\(/],
    ['a level\'s roster', /\blevelRoster\s*\(/],
    ['a search of the hive', /HiveSearchService/],
    ['the resolver\'s insides', /\b(?:resolveTraitsAt|traitFillsAt|traitWantsAt|resolveTrait)\s*\(/],
  ]

  it('no view of the journal walks the store privately', () => {
    const files = decorSources()
    // The reading saw the scene and the seams it judges.
    expect(files.map(path => relative(DECOR, path).replace(/\\/g, '/'))).toEqual(expect.arrayContaining([
      'scene/journal-scene.drone.ts', 'scene/seams/resolve.ts', 'scene/seams/lifecycle.ts',
    ]))
    const found: string[] = []
    for (const path of files) {
      const text = code(path)
      for (const [what, pattern] of PRIVATE_WALK) {
        if (pattern.test(text)) found.push(`${relative(DECOR, path).replace(/\\/g, '/')}: ${what}`)
      }
    }
    expect(found).toEqual([])
  })

  it('the scene, its resolving and its lifecycle reach no store, history or roster at all: only the trait provider', () => {
    const strict = ['scene/journal-scene.drone.ts', 'scene/seams/resolve.ts', 'scene/seams/lifecycle.ts']
    for (const file of strict) {
      const text = code(join(DECOR, file))
      expect(text, file).not.toMatch(/@hypercomb\.social\/Store|HistoryService|LayerCommitter|\bchildNamesAt\b|\bheadAt\b|commands\/trait-read/)
      for (const [what, pattern] of PRIVATE_WALK) expect(pattern.test(text), `${file}: ${what}`).toBe(false)
    }
    // What a tile asks for, and what fills it, is asked of the provider.
    expect(code(join(DECOR, 'scene/seams/resolve.ts'))).toMatch(/sceneService<.*>\(TRAITS_IOC_KEY\)/)
  })
})
