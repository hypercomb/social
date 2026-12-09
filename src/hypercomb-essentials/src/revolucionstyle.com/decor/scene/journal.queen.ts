// /journal — the journal as a scene.
//
//   /journal         open or close the scene on the tile you stand on
//   /journal new     start an entry (answered by the package that makes entries)
//   /journal posts   the entries posted (answered by the posts package)
//   /journal wall    the wall of stills (answered by the wall package)
//   /journal here    make this tile open as a journal scene
//   /journal remove  take that off this tile
//   /journal off     back to the hexagons
//
// Each sub-word is a thin emitter (CT9, sub-words.ts): the queen emits
// `journal:<word>` and the package that owns it answers. `here`, `remove`
// and `off` are still answered here, as before. Nothing answers `new`,
// `posts` or `wall` yet, so until something does each still does what any
// other word after `journal` has always done: it opens or closes the scene.
// The line offers only the forms it offered before (`options`); the package
// that answers a sub-word asks the Scene steward to stop it falling through
// and to offer it.
//
// The scene shows the decorations the tile asks for (journal-scene.drone.ts).
// What it asks for are traits: the view's own, which are every word the
// decoration registry answers to (seams/traits.ts), and any the tile has been
// given with the `trait` word. A child tile named for a trait fills it.

import { QueenBee, EffectBus } from '@hypercomb/core'
import type { VisualBeeRegistry } from '../../../commands/visual-bee-registry.js'
import { listDecorations, removeDecorationAndWait, replaceDecoration } from '../../../commands/decoration-manifest.js'
import { ENABLEMENT_CHANGED, readGlobalOnKinds, seedCohortOn } from '../../../sharing/behavior-enablement.js'
import { DECOR_REGISTRY_KEY, JOURNAL_COHORT, JOURNAL_KIND, JOURNAL_VIEW, type DecorRegistry } from '../kit/decor.js'
import { sceneService } from './scene-host.js'
import { sceneTraits } from './seams/traits.js'
import { journalSubWordAt, journalSubWord, journalSubWordEffect, type JournalSubWordAsked } from './sub-words.js'

const HEXAGONS = 'hexagons'
const ICON = 'local_fire_department'

type ViewModeShape = { mode: string; setMode(next: string): void }
type LineageShape = { explorerSegments?: () => readonly string[] }

export class JournalQueenBee extends QueenBee {
  readonly namespace = 'revolucionstyle.com'
  readonly command = 'journal'
  // PROTOTYPE STAGE — still being played into shape; concealed until
  // /prototypes opens the workshop shelf.
  override slashPrototype = true
  override descriptionKey = 'slash.journal'
  override description = 'The journal as a scene — its decorations in three dimensions, to turn, draw on and knock the ash from'
  // The forms the line offers: the ones it offered before the sub-words came.
  // A sub-word joins them when the package that answers it arrives.
  override options = ['here', 'remove', 'off']
  override examples = [
    { input: '/journal', result: 'Opens or closes the journal scene on this tile' },
    { input: '/journal here', result: 'Makes this tile open as a journal scene' },
    { input: '/journal remove', result: 'Takes the journal scene off this tile' },
  ]

  protected async execute(args: string): Promise<void> {
    const [verb = ''] = args.trim().toLowerCase().split(/\s+/, 1)
    const segments = [...(sceneService<LineageShape>('@hypercomb.social/Lineage')?.explorerSegments?.() ?? [])]

    // Say which sub-word was asked for, for whatever answers it.
    const word = journalSubWord(verb)
    if (word) {
      const asked: JournalSubWordAsked = { word, segments, rest: args.trim().replace(/^\S+\s*/, ''), at: journalSubWordAt() }
      EffectBus.emit(journalSubWordEffect(word), asked)
    }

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
    // `new`, `posts` and `wall` are said above and, with nothing answering
    // them yet, go on as any other word does: the scene opens or closes.

    const vm = sceneService<ViewModeShape>('@hypercomb.social/ViewMode')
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
 *  The word's own bee registers this and the queen (word/journal-word.drone.ts):
 *  a word is wired by the behaviour it belongs to, never by itself. */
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
  // What the scene asks for: every word the decoration registry answers to,
  // read each time it is asked, so an artifact registered later is asked for
  // too. Each has the view's own version, so a tile with no children still
  // shows them; a child of that name replaces it.
  get traits() {
    return sceneTraits.of(sceneService<DecorRegistry>(DECOR_REGISTRY_KEY))
  },
  // Nothing to author first: the scene is drawn from the tile's traits.
  attachable: true,
  scope: 'node',
  pheromones: ['platform:desktop', 'platform:mobile'],
}
