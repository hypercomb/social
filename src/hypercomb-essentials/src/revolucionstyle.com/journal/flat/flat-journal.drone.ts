// revolucionstyle.com/journal/flat/flat-journal.drone.ts
//
// The flat journal's one bee (W2-18). It answers `journal page`: the entry on
// the tile it is said on, as a page and not a room, for anyone who cannot or
// will not use the 3D scene (a screen reader, a low tier, a phone, a shell
// with no WebGL) and for a published door's narrow reading. The journal's
// queen says the sub-word as the effect `journal:page` (CT9,
// decor/scene/sub-words.ts), sent with replay; the scene's frame may say it
// too, from the state it shows when it cannot draw. This bee sleeps until it
// is said. Waking, it hears the ask that woke it, and puts the page up
// (flat-journal-mount.ts).
//
// AN ASK IS ANSWERED ONCE. The replay that wakes this bee is also what a later
// subscriber would hear long after the ask was answered, so each ask's own
// `at` is answered at most once.
//
// It registers itself and nothing else. What the page reads and draws is in
// the mount, the model and the page; this file subscribes to the one effect it
// declares, so it may sleep.

import { Drone } from '@hypercomb/core'
import type { JournalSubWordAsked } from '../../decor/scene/sub-words.js'
import { FlatJournalMount } from './flat-journal-mount.js'

const DRONE_KEY = '@revolucionstyle.com/FlatJournalDrone'

/** The effect `journal page` is said as. */
export const FLAT_JOURNAL_EFFECT = 'journal:page'

export class FlatJournalDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'journal'
  public override description =
    'The cigar journal as a page: the entry on a tile, its cigar, its words, its answers, marks and burn time, read and kept without the 3D room.'

  readonly wakesOn: readonly string[] = [FLAT_JOURNAL_EFFECT]

  protected override deps = {}
  protected override listens: string[] = [FLAT_JOURNAL_EFFECT]
  protected override emits: string[] = [
    'keymap:hold', 'keymap:release',
    // "Begin an entry" asks the journal's `new` sub-word, as the line would.
    'journal:new',
    // Flavours are chosen on the flavour wheel, through the choices seam.
    'wheel:open', 'wheel:close',
  ]

  /** The page on screen. A spec hands its own in. */
  page = new FlatJournalMount()
  #answered = new Set<number>()

  constructor() {
    super()
    this.onEffect<Partial<JournalSubWordAsked>>(FLAT_JOURNAL_EFFECT, asked => this.#asked(asked))
  }

  #asked(asked: Partial<JournalSubWordAsked> | undefined): void {
    const at = Number(asked?.at)
    if (!Number.isFinite(at) || this.#answered.has(at)) return
    this.#answered.add(at)
    this.page.open(Array.isArray(asked?.segments) ? asked.segments : [])
  }
}

window.ioc.register(DRONE_KEY, new FlatJournalDrone())
