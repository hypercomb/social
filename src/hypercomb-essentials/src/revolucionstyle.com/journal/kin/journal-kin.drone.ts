// revolucionstyle.com/journal/kin/journal-kin.drone.ts
//
// THE KINDRED'S ONE BEE (W3-07). It answers `journal:kin`: the wall, the
// room or the journal's queen asks for your kind (kin-mount.ts `askKin`), and
// this bee puts the card case up (kin-mount.ts). It sleeps until it is asked.
//
// AN ASK IS ANSWERED ONCE. The effect is said with replay, so a later
// subscriber would hear an ask long after it was answered; each ask's own
// `at` is answered at most once, as the wall's bee does.
//
// It registers itself and nothing else. What is worked out and drawn is in
// kin-read.ts, kin-entries.ts and kin-view.ts; this file subscribes to the
// one effect it declares and listens to nothing else, so it may sleep.

import { Drone } from '@hypercomb/core'
import { JOURNAL_KIN_EFFECT, JournalKinMount, type KinAsked } from './kin-mount.js'

const DRONE_KEY = '@revolucionstyle.com/JournalKinDrone'

export class JournalKinDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'journal'
  public override description =
    'Your kind: the people on the wall whose smokes share your cigars, flavours and moments, and what people had with each cigar, worked out on this device.'

  readonly wakesOn: readonly string[] = [JOURNAL_KIN_EFFECT]

  protected override deps = {}
  protected override listens: string[] = [JOURNAL_KIN_EFFECT]
  protected override emits: string[] = ['keymap:hold', 'keymap:release']

  /** The case on screen. A spec hands its own in. */
  kin = new JournalKinMount()
  #answered = new Set<number>()

  constructor() {
    super()
    this.onEffect<KinAsked>(JOURNAL_KIN_EFFECT, asked => this.#asked(asked))
  }

  #asked(asked: KinAsked | undefined): void {
    const at = Number(asked?.at)
    if (!Number.isFinite(at) || this.#answered.has(at)) return
    this.#answered.add(at)
    this.kin.open(asked)
  }
}

window.ioc.register(DRONE_KEY, new JournalKinDrone())
