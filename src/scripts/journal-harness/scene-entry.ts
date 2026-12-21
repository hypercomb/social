// scripts/journal-harness/scene-entry.ts
//
// THE ONE FILE THAT IMPORTS THE JOURNAL.
//
// The harness runs the real scene: the journal's own bee, its own stage, its
// own artifacts and layout. Every import of journal source is in this file
// and in no other file of the harness (bundle-journal.spec.ts holds that), so
// when the journal's files move, this is the only file that changes.
//
// It does six things and no more:
//   - installs `window.ioc` before any bee's module runs (import order);
//   - listens in on the stage as the scene makes it: each artifact as it is
//     made (how long it took, the node it hangs from), the stage itself, and
//     the spots the scene's own layout hands out. The scene is not changed;
//   - says what the scene's smoke is, since it is the file that knows the
//     scene;
//   - for a fixture that asks for one, hands the stage another arrangement
//     of the same room (the full desk, milestone MS1), made by the setting's
//     own code; the scene's own room otherwise;
//   - for a fixture that names a room, stands the journal in it as its
//     `setting` tile would keep it (milestone MS3), adding a room the
//     hive's bees hold back for that page only;
//   - hands that to the page's harness as a seam (page-harness.ts).
//
// The entry of both bundles (bundle-journal.ts); it runs in the page.

// Before anything else: a bee registers itself as its module loads.
import '../../hypercomb-runtime/src/ioc.web.js'
import * as PIXI from 'pixi.js'
import { NO_EVAL_UNIFORM_TABLE } from '../../hypercomb-essentials/src/presentation/tiles/pixi3d-no-eval.js'

// ── the journal's source: every import of it, and only here ───────────
import {
  DECOR_REGISTRY_KEY, DECOR_SHELF, JOURNAL_VIEW, decorRole, type DecorAnchor, type DecorAnchorName, type DecorAnchors, type DecorArtifact,
  type DecorRegistry, type DecorSetting,
} from '../../hypercomb-essentials/src/revolucionstyle.com/decor/kit/decor.js'
import { DecorStage, type DecorSpot, type DecorStageSetup } from '../../hypercomb-essentials/src/revolucionstyle.com/decor/stage/decor-stage.js'
import { daylightDeskSetup } from '../../hypercomb-essentials/src/revolucionstyle.com/decor/settings/daylight-desk/daylight-desk-setup.js'
import { DAYLIGHT_DESK_NAME, isDeskArrangement, type DeskArrangementName } from '../../hypercomb-essentials/src/revolucionstyle.com/decor/settings/daylight-desk/daylight-desk.js'
import { settingChoice } from '../../hypercomb-essentials/src/revolucionstyle.com/decor/settings/pick/setting-choice.js'
import { eveningLounge } from '../../hypercomb-essentials/src/revolucionstyle.com/decor/settings/evening-lounge/rig.js'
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

// THE ARRANGEMENT A FIXTURE ASKS FOR (fixtures.ts `arrangement`, milestone
// MS1: the full desk of owner decision D-27 beside jwize's composition). The
// scene opens its room in the composition and has no word for another
// arrangement yet, so the stage it makes is handed the one asked for here,
// made by the desk's own setup (settings/daylight-desk/), exactly as the
// scene's setting seam makes the composition: the box fitted to how many
// wait in it, and a place only for the roles the arrangement sets out, the
// shelf beside them (scene/seams/setting.ts `arrangedRoom`). Only a stage
// made in the daylight desk is rearranged; any other is left as the scene
// made it, and the page says no arrangement was handed over.
let arrangement: DeskArrangementName | null = null
let arranged: DeskArrangementName | null = null

/** The room as the arrangement sets it out: its places for the roles it
 *  sets out, and the shelf. A setting that names none sets out every role. */
function setOutRoom(setting: DecorStageSetup['setting'] & { readonly setOut?: readonly string[] }): DecorStageSetup['setting'] {
  const out = setting.setOut
  if (!out) return setting
  const anchors: Partial<Record<DecorAnchorName, DecorAnchor>> = {}
  for (const role of out as DecorAnchorName[]) if (setting.anchors[role]) anchors[role] = setting.anchors[role]
  anchors[DECOR_SHELF] = setting.anchors[DECOR_SHELF]
  return Object.freeze({ ...setting, anchors: Object.freeze(anchors) as DecorAnchors })
}

async function rearranged(lib: DecorStageSetup, artifacts: readonly DecorArtifact[]): Promise<DecorStageSetup> {
  arranged = null
  if (!arrangement || lib.setting.name !== DAYLIGHT_DESK_NAME) return lib
  const setup = await daylightDeskSetup(lib.p3d, {
    arrangement,
    tier: lib.tier,
    arrivals: artifacts.map(artifact => ({ name: artifact.name, role: decorRole(artifact) })),
  })
  arranged = arrangement
  return { ...lib, ...setup, setting: setOutRoom(setup.setting) }
}

// THE ROOM A FIXTURE ASKS FOR (fixtures.ts `room`, milestone MS3: every
// setting in the default composition). The journal's room is what its
// `setting` tile keeps, read through the one chooser (settings/pick/
// setting-choice.ts); the stand-in hive has no such tile, so the chooser is
// told to answer the fixture's room, as it answers once a participant has
// chosen it. A room the hive's bees hold back (the evening lounge,
// settings/pick/pick.drone.ts) is added to the registry first, for that
// page only; the page says it was (`roomAdded`). The room the stage was
// then made in is heard as it is made (`roomed`), never assumed.
const HELD_BACK: Readonly<Record<string, DecorSetting>> = Object.freeze({ [eveningLounge.name]: eveningLounge })
let madeIn: string | null = null

async function standIn(name: string): Promise<{ ok: boolean; added: boolean }> {
  const registry = await new Promise<DecorRegistry | undefined>(resolve => {
    const now = window.ioc.get<DecorRegistry>(DECOR_REGISTRY_KEY)
    if (now) { resolve(now); return }
    const timer = setTimeout(() => resolve(undefined), 10_000)
    window.ioc.whenReady<DecorRegistry>(DECOR_REGISTRY_KEY, ready => { clearTimeout(timer); resolve(ready) })
  })
  if (!registry) return { ok: false, added: false }
  let added = false
  if (!registry.setting(name)) {
    const held = HELD_BACK[name]
    if (!held) return { ok: false, added: false }
    registry.addSetting(held)
    added = true
  }
  const chooser = settingChoice as unknown as {
    read(at: readonly string[]): Promise<string>
    known(at: readonly string[]): string | undefined
  }
  chooser.read = async () => name
  chooser.known = () => name
  return { ok: true, added }
}

// The scene makes its stage through `DecorStage.create`. Stand in front of
// it: the same stage is made from the same artifacts, and the harness hears.
const create = DecorStage.create.bind(DecorStage)
DecorStage.create = async (lib, host, artifacts) => {
  madeIn = lib.setting.name
  const result = await create(await rearranged(lib, artifacts), host, artifacts.map(timed))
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
  arrange: name => {
    if (!isDeskArrangement(name)) return false
    arrangement = name
    return true
  },
  arranged: () => arranged,
  room: standIn,
  roomed: () => madeIn,
})
