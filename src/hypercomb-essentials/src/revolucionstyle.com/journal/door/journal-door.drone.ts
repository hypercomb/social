// revolucionstyle.com/journal/door/journal-door.drone.ts
//
// The door's one bee (W3-10). It sleeps until the journal's view is entered
// (`renders`, as the scene's own bee does): that is what every door produces
// when it lands in the journal, the minimal host as well as the web shell's
// visitor page, and never anything a door alone says. Waking, it watches only
// on a door (a shell that only reads: door-reads.ts) for the journal
// standing in itself, and lays the door's wall as its face (door-landing.ts),
// a face the visitor can always leave for the room behind it; a card opens
// its entry in the scene, reading only (door-open.ts). Woken in a
// participant's own hive (the journal entered there), it does nothing.
//
// Where a published door says its creation is mounted (`preview:mode`, said
// with replay by the visit engine, sharing/hive-visit.boot.drone.ts) is heard
// too: the door's root is read from it (door-standing.ts), and a shell that
// becomes a door later starts watching then.
//
// It writes nothing, lights nothing and seeds nothing: a door's journal is
// lit by the publisher's own lights (door-standing.ts). It registers itself
// and nothing else; nothing names its key or imports it, so it may sleep.
// (What it emits is the face's and the opening's.)

import { Drone } from '@hypercomb/core'
import { watchJournalDoor } from './door-landing.js'
import { journalReadsOnly, journalVisitorsDesk } from './door-reads.js'

const DRONE_KEY = '@revolucionstyle.com/JournalDoorDrone'

/** What the bee asks, each the live hive's when left out. A spec hands its own in. */
export interface JournalDoorDroneOptions {
  /** Is this shell a door. */
  door?(): boolean
  /** Watch the door; answers the way to stop. */
  watch?(): () => void
}

export class JournalDoorDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'journal'
  public override description =
    'The journal on a published door: the smokes shared on the door are the journal\'s face, a card opens its entry to be read, and nothing is written.'

  /** The view it lays its face over: loaded when the journal is entered, never before. */
  readonly renders: readonly string[] = ['journal']

  protected override deps = {}
  protected override listens: string[] = ['preview:mode']
  protected override emits: string[] = ['view:open-for-tile', 'keymap:hold', 'keymap:release', 'activity:log', 'loader:activate']

  readonly #door: () => boolean
  readonly #watch: () => () => void
  #stop: (() => void) | null = null
  #woke = false

  constructor(options: JournalDoorDroneOptions = {}) {
    super()
    this.#door = options.door ?? (() => journalReadsOnly())
    this.#watch = options.watch ?? (() => watchJournalDoor())
    this.onEffect('preview:mode', () => this.#consider())
    this.#consider()
  }

  /** Watching while this shell is a door, from the first word on; the bee leaving stops it. */
  #consider(): void {
    let door = false
    try { door = this.#door() } catch { door = false }
    if (door) {
      this.#stop ??= this.own(this.#watch())
      // A VISITOR'S DESK IS USED (D-44): the arrival plan brought only what
      // the first view draws, and left the catalog and the journal's own
      // services asleep. A desk the visitor writes on needs them, so the rest
      // of the package is woken once, as an approach wakes it. Never said as
      // the hive's own approach (`reason: 'hive'`), which would bring the
      // shell's chrome up: in the journal you stay in the journal.
      if (!this.#woke && journalVisitorsDesk()) {
        this.#woke = true
        this.emitEffect('loader:activate', { reason: 'journal-desk' })
      }
      return
    }
    this.#stop?.()
    this.#stop = null
  }
}

window.ioc.register(DRONE_KEY, new JournalDoorDrone())
