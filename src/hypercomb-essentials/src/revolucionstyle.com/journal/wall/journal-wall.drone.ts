// revolucionstyle.com/journal/wall/journal-wall.drone.ts
//
// The wall's one bee (W1-10). It answers `journal wall`: the journal's queen
// says the sub-word as the effect `journal:wall` (decor/scene/sub-words.ts,
// CT9), sent with replay, and this bee sleeps until it is said. Waking, it
// hears the ask that woke it, and puts the wall up (wall-mount.ts).
//
// AN ASK IS ANSWERED ONCE. The replay that wakes this bee is also what a
// later subscriber would hear long after the ask was answered, so each ask's
// own `at` is answered at most once. The tile it was asked on goes with it, so
// an entry the wall invites is begun where the wall was asked for.
//
// It registers itself and nothing else. What the wall reads and draws is in
// wall-read.ts and wall-view.ts; this file subscribes to the one effect it
// declares and listens to nothing else, so it may sleep. (What it emits is the
// wall's: wall-mount.ts says it.)

import { Drone } from '@hypercomb/core'
import { JOURNAL_WALL_COVERS, type JournalSubWordAsked } from '../../decor/scene/sub-words.js'
import { JournalWallMount } from './wall-mount.js'

const DRONE_KEY = '@revolucionstyle.com/JournalWallDrone'

export class JournalWallDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'journal'
  public override description =
    'The journal wall: everyone\'s smokes from the sources you have on, gathered by cigar, with a way to switch a source off and to hide a row from your own pool.'

  readonly wakesOn: readonly string[] = ['journal:wall']

  protected override deps = {}
  protected override listens: string[] = ['journal:wall']
  protected override emits: string[] = [
    'pools:domain-shelf', 'pools:sources-counted', 'pools:sources-nodes', 'keymap:hold', 'keymap:release',
    // Whether the wall is up over the room: the room stands hidden under it.
    JOURNAL_WALL_COVERS,
    // The empty wall's invitation asks the journal's `new` sub-word, as the line would.
    'journal:new',
  ]

  /** The wall on screen. A spec hands its own in. */
  wall = new JournalWallMount()
  #answered = new Set<number>()

  constructor() {
    super()
    this.onEffect<JournalSubWordAsked>('journal:wall', asked => this.#asked(asked))
  }

  #asked(asked: JournalSubWordAsked | undefined): void {
    const at = Number(asked?.at)
    if (!Number.isFinite(at) || this.#answered.has(at)) return
    this.#answered.add(at)
    this.wall.open(Array.isArray(asked?.segments) ? asked.segments : [])
  }
}

window.ioc.register(DRONE_KEY, new JournalWallDrone())
