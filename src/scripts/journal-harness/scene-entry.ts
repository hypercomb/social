// scripts/journal-harness/scene-entry.ts
//
// THE ONE FILE THAT IMPORTS THE JOURNAL.
//
// The harness runs the real scene: the journal's own bee, its own stage, its
// own artifacts and layout. Every import of journal source is in this file
// and in no other file of the harness (bundle-journal.spec.ts holds that), so
// when the journal's files move, this is the only file that changes.
//
// It does four things and no more:
//   - installs `window.ioc` before any bee's module runs (import order);
//   - listens in on the stage as the scene makes it: each artifact as it is
//     made (how long it took, the node it hangs from), the stage itself, and
//     the spots the scene's own layout hands out. The scene is not changed;
//   - says what the scene's smoke is, since it is the file that knows the
//     scene;
//   - hands that to the page's harness as a seam (page-harness.ts).
//
// The entry of both bundles (bundle-journal.ts); it runs in the page.

// Before anything else: a bee registers itself as its module loads.
import '../../hypercomb-runtime/src/ioc.web.js'
import * as PIXI from 'pixi.js'
import { NO_EVAL_UNIFORM_TABLE } from '../../hypercomb-essentials/src/presentation/tiles/pixi3d-no-eval.js'

// ── the journal's source: every import of it, and only here ───────────
import { JOURNAL_VIEW, type DecorArtifact } from '../../hypercomb-essentials/src/revolucionstyle.com/decor/kit/decor.js'
import { DecorStage, type DecorSpot } from '../../hypercomb-essentials/src/revolucionstyle.com/decor/stage/decor-stage.js'
// The journal's bees the hive starts with, as the generated startup barrel
// lists them (bundle-journal.ts `startup:`): the registry's bee, each
// artifact's bee, the journal's word. An artifact directory is in the page
// once the generator lists it, with nothing here edited.
import 'startup:revolucionstyle.com/decor/'
// The scene's bee, which the hive loads when the view is entered.
import '../../hypercomb-essentials/src/revolucionstyle.com/decor/scene/journal-scene.drone.js'
// ──────────────────────────────────────────────────────────────────────

import { startHarness, type ArtifactSeen, type StageSeen } from './page-harness.js'
import { isCoveringCloud } from './scene-walk.js'

/** The key the scene's bee registers itself under. */
const SCENE_BEE = '@revolucionstyle.com/JournalSceneDrone'
/** The scene's header, while it is page text behind the canvas. */
const HEADER = '.hc-journal-scene-header'

// WHAT IS SMOKE IN THIS SCENE. The cigar draws two particle clouds: the plume
// (cigar-decor.ts, blend `normal`) and the ember's glow (one particle, blend
// `add`). Only the first is smoke, so a smoke-off still hides only the first
// and V7 measures the plume alone. No artifact names its plume yet, so it is
// told apart by how it is blended: when the cigar says which node (or which
// box) its plume is, this is the line that changes.
const isSmoke = isCoveringCloud
const SMOKE_IS = 'a particle cloud drawn over the scene (blend normal or multiply); a cloud that adds light (add, screen), such as the ember\'s glow, stays'

const stageListeners: ((seen: StageSeen) => void)[] = []
const makeListeners: ((made: ArtifactSeen) => void)[] = []

/** The same artifact, with its making timed and told to whoever listens. */
function timed(artifact: DecorArtifact): DecorArtifact {
  const make = (...args: Parameters<DecorArtifact['make']>): ReturnType<DecorArtifact['make']> => {
    const from = performance.now()
    const made = artifact.make(...args)
    const seen: ArtifactSeen = { name: artifact.name, node: made.node, makeMs: performance.now() - from }
    for (const listener of makeListeners) listener(seen)
    return made
  }
  return Object.create(artifact, { make: { value: make } }) as DecorArtifact
}

// The scene makes its stage through `DecorStage.create`. Stand in front of
// it: the same stage is made from the same artifacts, and the harness hears.
const create = DecorStage.create.bind(DecorStage)
DecorStage.create = async (lib, host, artifacts) => {
  const result = await create(lib, host, artifacts.map(timed))
  if (!result.ok) return result
  const stage = result.stage
  const spots = new Map<string, DecorSpot>()
  const spot = stage.spot.bind(stage)
  stage.spot = (name, at) => { spots.set(name, at); spot(name, at) }
  for (const listener of stageListeners) listener({ stage, host, spots })
  return result
}

startHarness({
  view: JOURNAL_VIEW,
  pulse: async () => {
    const bee = window.ioc.get<{ pulse(grammar: string): Promise<void> }>(SCENE_BEE)
    if (!bee) throw new Error(`the scene's bee is not registered as ${SCENE_BEE}`)
    await bee.pulse('')
  },
  onStage: listener => { stageListeners.push(listener) },
  onMake: listener => { makeListeners.push(listener) },
  header: HEADER,
  noEvalTables: Array.isArray((PIXI as Record<string, unknown>)[NO_EVAL_UNIFORM_TABLE]),
  isSmoke,
  smokeIs: SMOKE_IS,
})
