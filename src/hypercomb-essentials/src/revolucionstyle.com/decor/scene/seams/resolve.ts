// revolucionstyle.com/decor/scene/seams/resolve.ts
//
// SEAM (CT11): find the artifacts a tile asks for. Owner once its stage
// starts: W1-06.
//
// Today's lookup. The view declares the words it wants as traits
// (documentation/traits.md), a tile may be given more with the `trait` word,
// and each word that names a decoration is drawn (kit/decor.ts
// `decorWords`). A child tile of that name fills the trait, so the journal's
// children are the scene's parts; a tile that IS a decoration shows itself
// alone. Which words name a decoration is the registry's to say: it is kept
// by its own bee (kit/registry.drone.ts), every artifact offers itself there
// from its own bee, and the scene brings what it shows as it opens.

import { TRAITS_IOC_KEY, type TraitProvider } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, JOURNAL_VIEW, decorWords, type DecorArtifact, type DecorRegistry } from '../../kit/decor.js'
import { sceneService } from '../scene-host.js'

export type SceneRegistry = DecorRegistry
export type SceneArtifact = DecorArtifact

export interface SceneResolve {
  /** Hand over the decoration registry once its bee has registered it,
   *  which may be after the scene's. */
  registry(then: (registry: SceneRegistry) => void): void
  /** The decorations the tile asks for that the registry can show. */
  words(registry: SceneRegistry | null, segments: readonly string[]): Promise<string[]>
  /** Bring what is on offer for the words. One that cannot be brought is
   *  left out. */
  bring(registry: SceneRegistry | null, words: readonly string[]): Promise<SceneArtifact[]>
}

export const sceneResolve: SceneResolve = {
  registry: then => { window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, then) },

  async words(registry, segments) {
    const traits = sceneService<TraitProvider>(TRAITS_IOC_KEY)
    const declared = traits?.declaredByView(JOURNAL_VIEW) ?? []
    const given = await traits?.traitsAt(segments).catch(() => []) ?? []
    const words = [...declared, ...given].map(trait => trait.word)
    return decorWords(words, segments.at(-1) ?? '', word => !!registry?.has(word))
  },

  bring: async (registry, words) => await registry?.load(words) ?? [],
}
