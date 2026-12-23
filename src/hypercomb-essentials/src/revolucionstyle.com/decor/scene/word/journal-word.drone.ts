// revolucionstyle.com/decor/scene/word/journal-word.drone.ts
//
// THE JOURNAL'S WORD, WIRED AT STARTUP. The scene's bee sleeps until the view
// is entered (../journal-scene.drone.ts), so the word and the view the hive
// lists cannot wait for it: the command line must know `journal` and the hive
// must know the view, its mark and its traits before anyone opens it. This
// bee registers both, and itself, and does nothing when pulsed. A word is
// wired by the behaviour it belongs to, never by itself.
//
// Its own directory, so each directory of the scene has one bee that
// registers: the scene's bee in ../, this one here.
//
// Small on purpose: it brings the queen (her word and the view's descriptor)
// and nothing of the scene, the stage or any artifact.

import { Drone } from '@hypercomb/core'
import type { VisualBeeRegistry } from '../../../../commands/visual-bee-registry.js'
import { JOURNAL_QUEEN_KEY, JournalQueenBee, journalView } from '../journal.queen.js'

export class JournalWordDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override description =
    'The journal\'s word — registers the journal word and the journal view the hive lists; the scene itself loads when the view is entered.'

  protected override sense = (): boolean => false
}

window.ioc.register('@revolucionstyle.com/JournalWordDrone', new JournalWordDrone())
window.ioc.register(JOURNAL_QUEEN_KEY, new JournalQueenBee())
window.ioc.whenReady<VisualBeeRegistry>(
  '@diamondcoreprocessor.com/VisualBeeRegistry',
  registry => registry.register(journalView),
)
