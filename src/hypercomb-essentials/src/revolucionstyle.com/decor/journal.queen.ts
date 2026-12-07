// /journal — the journal as a scene.
//
//   /journal        open or close the scene on the tile you stand on
//   /journal here   make this tile open as a journal scene
//   /journal remove take that off this tile
//   /journal off    back to the hexagons
//
// The scene shows the decorations the tile asks for (journal-scene.drone.ts).
// What it asks for are traits: the view's own (`cigar`), and any the tile has
// been given with the `trait` word. A child tile named for a trait fills it.

import { QueenBee, EffectBus } from '@hypercomb/core'
import type { VisualBeeRegistry } from '../../commands/visual-bee-registry.js'
import { listDecorations, removeDecorationAndWait, replaceDecoration } from '../../commands/decoration-manifest.js'
import { ENABLEMENT_CHANGED, readGlobalOnKinds, seedCohortOn } from '../../sharing/behavior-enablement.js'
import { JOURNAL_COHORT, JOURNAL_KIND, JOURNAL_TRAITS, JOURNAL_VIEW } from './decor.js'

const HEXAGONS = 'hexagons'
const ICON = 'local_fire_department'

type ViewModeShape = { mode: string; setMode(next: string): void }
type LineageShape = { explorerSegments?: () => readonly string[] }

const get = <T,>(key: string): T | undefined =>
  (window as { ioc?: { get?: (k: string) => T } }).ioc?.get?.(key)

export class JournalQueenBee extends QueenBee {
  readonly namespace = 'revolucionstyle.com'
  readonly command = 'journal'
  // PROTOTYPE STAGE — still being played into shape; concealed until
  // /prototypes opens the workshop shelf.
  override slashPrototype = true
  override descriptionKey = 'slash.journal'
  override description = 'The journal as a scene — its decorations in three dimensions, to turn, draw on and knock the ash from'
  override options = ['here', 'remove', 'off']
  override examples = [
    { input: '/journal', result: 'Opens or closes the journal scene on this tile' },
    { input: '/journal here', result: 'Makes this tile open as a journal scene' },
    { input: '/journal remove', result: 'Takes the journal scene off this tile' },
  ]

  protected async execute(args: string): Promise<void> {
    const [verb = ''] = args.trim().toLowerCase().split(/\s+/, 1)
    const segments = [...(get<LineageShape>('@hypercomb.social/Lineage')?.explorerSegments?.() ?? [])]

    if (verb === 'here') {
      await replaceDecoration({
        kind: JOURNAL_KIND,
        appliesTo: segments,
        segments,
        payload: { version: 1 },
        mark: 'persistent',
      })
      EffectBus.emit('activity:log', { message: 'This tile opens as a journal scene now', icon: ICON })
      return
    }
    if (verb === 'remove') {
      const existing = await listDecorations({ kind: JOURNAL_KIND, segments })
      await Promise.all(existing.map(record => removeDecorationAndWait({ sig: record.sig, segments })))
      if (existing.length) EffectBus.emit('activity:log', { message: 'The journal scene is off this tile', icon: ICON })
      return
    }

    const vm = get<ViewModeShape>('@hypercomb.social/ViewMode')
    if (!vm) return
    if (verb === 'off' || verb === 'close') { vm.setMode(HEXAGONS); return }
    vm.setMode(vm.mode === JOURNAL_VIEW ? HEXAGONS : JOURNAL_VIEW)
  }
}

/** A kind nobody has seen is globally off, and a view that is off hands the
 *  surface straight back to the hexagons. Light it once, after the on-list
 *  exists, and never on a hive that opened dark. */
const lightJournalOnce = (): void => {
  if (!readGlobalOnKinds()) return
  seedCohortOn(JOURNAL_COHORT, [JOURNAL_KIND])
}
lightJournalOnce()
EffectBus.on(ENABLEMENT_CHANGED, lightJournalOnce)

/** How the hive knows the view: its word, its mark, and what it asks for.
 *  The scene's bee registers this and the queen (journal-scene.drone.ts): a
 *  word is wired by the behaviour it belongs to, never by itself. */
export const JOURNAL_QUEEN_KEY = '@revolucionstyle.com/JournalQueenBee'

export const journalView: Parameters<VisualBeeRegistry['register']>[0] = {
  view: JOURNAL_VIEW,
  slashCommand: '/journal',
  iconName: ICON,
  toggleIcon: ICON,
  behavior: 'render',
  decorationKind: JOURNAL_KIND,
  labelKey: 'view.journal',
  descriptionKey: 'view.journal.description',
  queenKey: JOURNAL_QUEEN_KEY,
  // What the scene asks for. Each has the view's own version, so a tile
  // with no children still shows them; a child of that name replaces it.
  traits: [...JOURNAL_TRAITS],
  // Nothing to author first: the scene is drawn from the tile's traits.
  attachable: true,
  scope: 'node',
  pheromones: ['platform:desktop', 'platform:mobile'],
}
