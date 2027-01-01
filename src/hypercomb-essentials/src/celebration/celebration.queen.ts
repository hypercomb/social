// celebration/celebration.queen.ts
//
// THE WORD `celebration`, and what every hive is told about the view: its
// name in the views list, the mark a tile with a celebration wears, and the
// pools its pages are left in when their keeper publishes.
//
// The view's drone sleeps until its view is asked for; this bee is awake on
// every hive, which is why the registrations are here and not there.
//
// Typed with a tile selected, or standing in one, the word opens that tile as
// its celebration. A tile that holds none opens on the sheet one is begun on.

import { EffectBus, QueenBee, get } from '@hypercomb/core'
import type { VisualBeeRegistry } from '../commands/visual-bee-registry.js'
import { registerPoolContribution } from '../pools/pool-contributions.js'
import { VIEW_SPAWN_EFFECT, type ViewSpawn } from '../presentation/tiles/view-spawn.js'
import { ENABLEMENT_CHANGED, readGlobalOnKinds, seedCohortOn } from '../sharing/behavior-enablement.js'
import { CELEBRATION_KIND, CELEBRATION_SLOT, CELEBRATION_VIEW } from './celebration-document.js'
import { CELEBRATION_PAGE_MEANINGS } from './celebration-kinds.js'
import { celebrationContribution, celebrationPageContribution } from './celebration-pool.js'
import { celebrationTarget } from './celebration-view-state.js'
import { beginNetwork } from './celebration-network.js'
import { CELEBRATION_WORDS, say } from './celebration-words.js'

const QUEEN_KEY = '@diamondcoreprocessor.com/CelebrationQueenBee'

type ViewModeShape = { mode?: string }
type LineageShape = { explorerSegments?: () => readonly string[] }
type SelectionShape = { selected?: Iterable<string> }

const live = <T>(key: string): T | undefined => {
  try { return get<T>(key) } catch { return undefined }
}

export class CelebrationQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'celebration'
  override description = CELEBRATION_WORDS['slash.celebration']
  override descriptionKey = 'slash.celebration'
  override examples = [
    { input: '/celebration', result: 'Opens the one selected tile, or the tile you are standing in, as a celebration of life' },
    { input: '/celebration network', result: 'Makes the tile a network: a list of the celebrations families keep on hosts of their own' },
  ]

  protected async execute(args = ''): Promise<void> {
    const here = (live<LineageShape>('@hypercomb.social/Lineage')?.explorerSegments?.() ?? [])
      .map(part => String(part ?? '').trim()).filter(Boolean)
    const selected = live<SelectionShape>('@diamondcoreprocessor.com/SelectionService')?.selected ?? []
    const segments = celebrationTarget(selected, here)
    if (!segments.length) {
      EffectBus.emit('activity:log', { message: say('celebration.word.root'), icon: 'view_carousel' })
      return
    }
    if (args.trim().toLowerCase() === 'network') await beginNetwork(segments)
    const at = Date.now()
    const mode = String(live<ViewModeShape>('@hypercomb.social/ViewMode')?.mode ?? '').trim()
    // Where they stood and what was up, said before the view takes over; never said again from inside it.
    if (mode !== CELEBRATION_VIEW) {
      const spawn: ViewSpawn & { at: number } = { view: CELEBRATION_VIEW, mode, segments: here, at }
      EffectBus.emit(VIEW_SPAWN_EFFECT, spawn)
    }
    // Emitted, not transient: the view's drone sleeps until this names it, and hears it through the replay when it wakes.
    EffectBus.emit('view:open-for-tile', { view: CELEBRATION_VIEW, segments, at })
  }
}

// The mark is on for a hive that has not chosen otherwise.
const CELEBRATION_COHORT = 'celebration'
const lightOnce = (): void => {
  if (!readGlobalOnKinds()) return
  seedCohortOn(CELEBRATION_COHORT, [CELEBRATION_KIND])
}
lightOnce()
EffectBus.on(ENABLEMENT_CHANGED, lightOnce)

// What lit tiles leave when their keeper publishes: the celebration itself, so the people who follow them
// can find it and keep a copy, and each page in the pool its template names.
registerPoolContribution(celebrationContribution())
for (const meaning of CELEBRATION_PAGE_MEANINGS) registerPoolContribution(celebrationPageContribution(meaning))

window.ioc.register(QUEEN_KEY, new CelebrationQueenBee())

window.ioc.whenReady<VisualBeeRegistry>('@diamondcoreprocessor.com/VisualBeeRegistry', registry => registry.register({
  view: CELEBRATION_VIEW,
  slashCommand: '/celebration',
  iconName: 'view_carousel',
  toggleIcon: 'view_carousel',
  behavior: 'render',
  // One tile, one celebration: the toggle shows on the tile that holds it and nowhere else.
  scope: 'node',
  // The slot is what lights the toggle. A page's tile holds the same slot, and opens the celebration it belongs to.
  slot: CELEBRATION_SLOT,
  decorationKind: CELEBRATION_KIND,
  labelKey: 'view.celebration',
  descriptionKey: 'view.celebration.description',
  queenKey: QUEEN_KEY,
  opensOnTileClick: true,
  // Marking a tile is the whole install: the view opens on the sheet a celebration is begun on.
  attachable: true,
  adoptable: true,
  pheromones: ['platform:desktop', 'platform:mobile'],
}))
