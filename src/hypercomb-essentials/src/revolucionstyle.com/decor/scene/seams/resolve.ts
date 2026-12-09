// revolucionstyle.com/decor/scene/seams/resolve.ts
//
// SEAM (CT11): find the artifacts a tile asks for. Owner: W1-06.
//
// THE SCENE FINDS ITS ARTIFACTS AS TRAITS, through the grid's own resolver:
// the trait provider every view reaches under core's TRAITS_IOC_KEY
// (commands/trait-read.ts `TraitService`). Nothing here reads the store, a
// layer or a roster: what a tile asks for is the provider's to say, the same
// answer every other view gets (documentation/traits.md).
//
//   words    the view declares the words it wants as traits; a tile may be
//            given more with the `trait` word; each that names a decoration
//            is drawn (kit/decor.ts `decorWords`). A tile that IS a
//            decoration shows itself alone. Which words name a decoration is
//            the registry's to say: it is kept by its own bee
//            (kit/registry.drone.ts) and every artifact offers itself there
//            from its own bee. With no provider in the hive, the view's own
//            words are what the registry answers to (seams/traits.ts), the
//            same list the view's descriptor declares.
//   bring    what is on offer for the words is brought; one that cannot be
//            brought is left out.
//
// WHICH TILE FILLS EACH TRAIT is not asked here. An artifact's code is the
// same wherever it stands; what the filling tile changes is the version it
// is shown with, and that is read in ONE place: the settings reader
// (kit/settings/decor-settings.ts, W1-29), which asks the same provider for
// the trait's resolution (`resolveAt`, through core's `traitFiller`, which is
// exactly what `fillerAt` answers) because it needs the filler's route as
// well as its signature. A second resolution here would only be a second
// answer to drift from it.

import { TRAITS_IOC_KEY, type TraitProvider } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, JOURNAL_VIEW, decorWords, type DecorArtifact, type DecorRegistry } from '../../kit/decor.js'
import { sceneService } from '../scene-host.js'
import { sceneTraits } from './traits.js'

export type SceneRegistry = DecorRegistry
export type SceneArtifact = DecorArtifact

/** The grid's resolver, if the hive has registered it. Each answer is asked
 *  for as it is needed, so a provider that arrives late is used. */
const provider = (): Partial<TraitProvider> | undefined => sceneService<Partial<TraitProvider>>(TRAITS_IOC_KEY)

export interface SceneResolve {
  /** The decorations the tile asks for that the registry can show. */
  words(registry: SceneRegistry | null, segments: readonly string[]): Promise<string[]>
  /** Bring what is on offer for the words. One that cannot be brought is
   *  left out. */
  bring(registry: SceneRegistry | null, words: readonly string[]): Promise<SceneArtifact[]>
  /** Hand over the decoration registry once its bee has registered it,
   *  which may be after the scene's. */
  registry(then: (registry: SceneRegistry) => void): void
}

export const sceneResolve: SceneResolve = {
  async words(registry, segments) {
    const traits = provider()
    const declared = traits?.declaredByView
      ? traits.declaredByView(JOURNAL_VIEW).map(trait => trait.word)
      : sceneTraits.of(registry)
    const given = await traits?.traitsAt?.(segments).catch(() => []) ?? []
    const words = [...declared, ...given.map(trait => trait.word)]
    return decorWords(words, segments.at(-1) ?? '', word => !!registry?.has(word))
  },

  bring: async (registry, words) => await registry?.load(words) ?? [],

  registry: then => { window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, then) },
}
