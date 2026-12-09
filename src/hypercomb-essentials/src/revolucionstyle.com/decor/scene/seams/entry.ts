// revolucionstyle.com/decor/scene/seams/entry.ts
//
// SEAM (CT11): the entry the scene is made for. Owner once its stage
// starts: W1-28, which creates and opens an entry tile here.
//
// Today the entry is the tile the participant stands on, and the scene
// follows them when they walk to another.

import { sceneService } from '../scene-host.js'

type LineageShape = EventTarget & { explorerSegments?: () => readonly string[] }

const LINEAGE = '@hypercomb.social/Lineage'

export interface SceneEntry {
  /** The tile the scene is made for, as segments. */
  at(): string[]
  /** Be told when that changes. Answers the way to stop being told. */
  watch(change: () => void): () => void
}

export const sceneEntry: SceneEntry = {
  at: () => [...(sceneService<LineageShape>(LINEAGE)?.explorerSegments?.() ?? [])],
  watch: change => {
    sceneService<LineageShape>(LINEAGE)?.addEventListener?.('change', change)
    return () => { sceneService<LineageShape>(LINEAGE)?.removeEventListener?.('change', change) }
  },
}
